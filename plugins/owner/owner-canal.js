/**
 * owner-canal.js — Publicar en Canales de WhatsApp (Newsletters)
 * ─────────────────────────────────────────────────────────────────
 * Flujo de media (imagen/video/audio/documento/sticker):
 *   1. El owner responde a un media con .canal post (o lo envía con caption)
 *   2. El bot descarga el media con q.download()
 *   3. Envía directo vía conn.sendMessage() — lib/simple.js detecta
 *      @newsletter y bypasea el anti-ban (composing/delay) que no aplica
 *   4. Baileys sube al CDN de WA y genera mediaKey/directPath/cifrado
 *      vía encodeNewsletterMessage (sPR.js) en formato plaintext
 *
 * Configurar en settings.js:
 *   global.canalesJid = [
 *     '120363aaa@newsletter',
 *     '120363bbb@newsletter',
 *   ]
 *
 * Comandos (solo rowner):
 *   .canal               → Ayuda + canales configurados
 *   .canal list          → Lista canales suscritos
 *   .canal post          → Publica en TODOS los canales
 *   .canal post #1       → Solo canal #1
 *   .canal post #1,3     → Canales #1 y #3
 *   .canal post all      → Todos
 *   .canal post <jid>    → JID directo
 * ─────────────────────────────────────────────────────────────────
 */

import { fileTypeFromBuffer } from 'file-type'
import FormData from 'form-data'
import fetch from 'node-fetch'
import axios from 'axios'
import crypto from 'crypto'

// ── Helpers ──────────────────────────────────────────────────────

const isNewsletterJid = jid => typeof jid === 'string' && jid.endsWith('@newsletter')

/** Lista de newsletters suscritas */
async function getSubscribedNewsletters(conn) {
    try {
        if (typeof conn.getSubscribedNewsletters === 'function') {
            return await conn.getSubscribedNewsletters()
        }
        if (conn.store?.newsletters) return Object.values(conn.store.newsletters)
        return []
    } catch { return [] }
}

/**
 * Descarga el buffer del mensaje con media.
 * Soporta dos modos:
 *   1. El usuario ENVÍA el video con ".canal post" como caption → lee m directamente
 *   2. El usuario CITA un video y escribe ".canal post"         → lee m.quoted
 *
 * El mimetype NO está disponible en mensajes citados (WhatsApp lo omite
 * del contextInfo.quotedMessage), así que lo inferimos desde el mtype.
 *
 * Soporta: image, video, audio, document, sticker
 */
async function getMediaInfo(m) {
    // Modo 1: el comando tiene media adjunta directamente (más confiable)
    if (m.mtype && /video|image|audio|document|sticker/.test(m.mtype)) {
        const mime = (m.msg || m).mimetype || inferMime(m.mtype)
        return { q: m, mime, isQuoted: false }
    }

    // Modo 2: hay un mensaje citado con media
    const q = m.quoted
    if (q && q.mtype && /video|image|audio|document|sticker/.test(q.mtype)) {
        const mime = (q.msg || q).mimetype || inferMime(q.mtype)
        return { q, mime, isQuoted: true }
    }

    return null
}

/** Infiere un mime razonable desde el mtype de Baileys */
function inferMime(mtype) {
    if (!mtype) return ''
    if (mtype.includes('video')) return 'video/mp4'
    if (mtype.includes('image')) return 'image/jpeg'
    if (mtype.includes('audio')) return 'audio/mp4'
    if (mtype.includes('sticker')) return 'image/webp'
    if (mtype.includes('document')) return 'application/octet-stream'
    return 'application/octet-stream'
}

/**
 * Sube un buffer a https://files.evogb.win/
 * Endpoint: POST https://evogb.win/api/upload
 * Respuesta: { success: true, url: "https://evogb.win/aB3dEf.mp4" }
 */
async function uploadToEvogb(buffer, mime) {
    const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') || 'mp4'
    const filename = crypto.randomBytes(6).toString('hex') + '.' + ext

    const form = new FormData()
    form.append('file', buffer, { filename, contentType: mime })

    const res = await axios.post('https://evogb.win/api/upload', form, {
        headers: { ...form.getHeaders() },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        timeout: 120000
    })

    const data = res.data
    if (!data?.success || !data?.url) {
        throw new Error('evogb.win no devolvió URL: ' + JSON.stringify(data))
    }
    return data.url  // ej: "https://evogb.win/aB3dEf.mp4"
}

/**
 * Fallback: sube a file.io (100MB, caduca en 1 día).
 */
async function uploadToFileIO(buffer, mime) {
    const ext = mime.split('/')[1]?.replace('jpeg', 'jpg') || 'bin'
    const filename = crypto.randomBytes(6).toString('hex') + '.' + ext

    const form = new FormData()
    form.append('file', buffer, { filename, contentType: mime })

    const res = await axios.post('https://file.io/?expires=1d', form, {
        headers: { ...form.getHeaders() },
        maxBodyLength: Infinity,
        timeout: 60000
    })

    if (!res.data?.success) throw new Error('file.io falló: ' + JSON.stringify(res.data))
    return res.data.link
}

/**
 * Sube el buffer a un CDN público y devuelve la URL.
 * Usa EvoGB (files.evogb.win) primero, con fallback a file.io.
 */
async function uploadToPublicCDN(buffer, mime) {
    const errores = []

    try {
        console.log('[canal] Subiendo a EvoGB CDN...')
        const url = await uploadToEvogb(buffer, mime)
        console.log('[canal] EvoGB OK:', url)
        return url
    } catch (e) {
        errores.push('EvoGB: ' + e.message)
        console.log('[canal] EvoGB falló, intentando file.io...')
    }

    try {
        const url = await uploadToFileIO(buffer, mime)
        console.log('[canal] file.io OK:', url)
        return url
    } catch (e) {
        errores.push('file.io: ' + e.message)
    }

    throw new Error('Todos los CDN fallaron:\n' + errores.join('\n'))
}

/**
 * Publica en un canal de WhatsApp.
 *
 * Usa conn.sendMessage con el JID @newsletter.
 * La capa de lib/simple.js detecta @newsletter y bypasea el anti-ban
 * (sendPresenceUpdate / delay) que no aplica a canales.
 * El relay va por sPR.js → encodeNewsletterMessage → plaintext node.
 *
 * Para media: Baileys sube el archivo al CDN de WA y genera los campos
 * mediaKey + directPath + fileEncSha256. NO se necesita subir a un CDN
 * externo — el CDN de WhatsApp es el correcto para newsletters.
 */
async function publicarEnCanal(conn, jid, payload) {
    try {
        const result = await conn.sendMessage(jid, payload)
        return { ok: true, msgId: result?.key?.id }
    } catch (e) {
        const err = e.message || String(e)

        // Diagnóstico específico para errores comunes de newsletters
        if (err.includes('not-authorized') || err.includes('403')) {
            return { ok: false, error: 'Sin permisos (el bot no es admin del canal)' }
        }
        if (err.includes('not-found') || err.includes('404')) {
            return { ok: false, error: 'Canal no encontrado (JID incorrecto o el bot no está suscrito)' }
        }
        if (err.includes('rate-overlimit') || err.includes('429')) {
            return { ok: false, error: 'Rate limit — espera unos minutos antes de volver a publicar' }
        }
        if (err.includes('media-upload') || err.includes('upload')) {
            return { ok: false, error: 'Error al subir media al CDN de WhatsApp. Intenta con un archivo más pequeño.' }
        }
        return { ok: false, error: err.slice(0, 150) }
    }
}

// ── Handler principal ─────────────────────────────────────────────

const handler = async (m, { conn, args, usedPrefix }) => {

    const sub = (args[0] || '').toLowerCase()

    const cfgCanales = [
        ...(Array.isArray(global.canalesJid) ? global.canalesJid : []),
        ...(global.canalJid && !global.canalesJid?.includes(global.canalJid) ? [global.canalJid] : [])
    ].filter(j => isNewsletterJid(j))

    // ── Ayuda ─────────────────────────────────────────────────────
    if (!sub || sub === 'help') {
        let txt = `╔══════════════════════════════╗
║  📢 *PUBLICAR EN CANALES*    ║
╚══════════════════════════════╝

*Canales configurados (${cfgCanales.length}):*`

        if (!cfgCanales.length) {
            txt += `\n› _(ninguno — configura en settings.js)_`
        } else {
            cfgCanales.forEach((jid, i) => { txt += `\n${i + 1}. \`${jid}\`` })
        }

        txt += `

*Comandos:*
› \`${usedPrefix}canal post\` — Publica en *todos*
  _(responde a un video/imagen, o escribe texto)_
› \`${usedPrefix}canal post #1\` — Solo canal #1
› \`${usedPrefix}canal post #1,3\` — Canales #1 y #3
› \`${usedPrefix}canal post all\` — Todos
› \`${usedPrefix}canal post 120363xx@newsletter\` — JID directo
› \`${usedPrefix}canal list\` — Ver canales suscritos

*Configurar en settings.js:*
\`\`\`
global.canalesJid = [
  '120363aaa@newsletter',
  '120363bbb@newsletter',
]\`\`\`
> _Solo el owner puede publicar_`

        return m.reply(txt)
    }

    // ── list ──────────────────────────────────────────────────────
    if (sub === 'list') {
        const suscritos = await getSubscribedNewsletters(conn)
        let txt = `📢 *Canales disponibles*\n\n`

        if (cfgCanales.length) {
            txt += `*⚙️ Configurados (${cfgCanales.length}):*\n`
            cfgCanales.forEach((jid, i) => { txt += `${i + 1}. \`${jid}\`\n` })
            txt += '\n'
        }
        if (suscritos.length) {
            txt += `*📡 Suscritos por Baileys (${suscritos.length}):*\n`
            suscritos.forEach((c, i) => {
                txt += `${i + 1}. *${c.name || 'Sin nombre'}*\n   \`${c.id || c.jid}\`\n`
                if (c.subscribers) txt += `   👥 ${c.subscribers}\n`
                txt += '\n'
            })
        }
        if (!cfgCanales.length && !suscritos.length) {
            txt += `❍ No se encontraron canales.\nConfigura el JID en \`settings.js\`.`
        }
        return m.reply(txt)
    }

    // ── post ──────────────────────────────────────────────────────
    if (sub === 'post') {
        const rawTarget = args[1] || 'all'
        let targets = []

        if (!rawTarget || rawTarget === 'all') {
            targets = [...cfgCanales]
            if (!targets.length) {
                return m.reply(
                    `❍ No hay canales configurados.\n\n` +
                    `Agrega en \`settings.js\`:\n` +
                    `\`\`\`\nglobal.canalesJid = ['120363xxx@newsletter']\`\`\``
                )
            }
        } else if (rawTarget.includes('#')) {
            const indices = rawTarget.split(',')
                .map(s => parseInt(s.replace('#', '').trim()) - 1)
                .filter(i => !isNaN(i) && i >= 0 && i < cfgCanales.length)
            if (!indices.length) {
                return m.reply(`❌ Índices inválidos. Tienes *${cfgCanales.length}* canal(es). Ej: \`#1\` o \`#1,2\``)
            }
            targets = indices.map(i => cfgCanales[i])
        } else if (isNewsletterJid(rawTarget)) {
            targets = [rawTarget]
        } else {
            return m.reply(`❌ Destino inválido.\n• \`all\` — todos\n• \`#1\` / \`#1,3\` — por número\n• \`120363xx@newsletter\` — JID directo`)
        }

        // ── Detectar contenido ────────────────────────────────────
        const mediaInfo = await getMediaInfo(m)
        const captionFromArgs = args.slice(2).join(' ')
        const caption = captionFromArgs ||
            (m.quoted?.text || m.quoted?.caption) || ''

        if (!mediaInfo && !caption.trim()) {
            return m.reply(
                `❍ Debes enviar media o texto:\n\n` +
                `*Opción A — Enviar el media directamente:*\n` +
                `Adjunta la imagen/video/audio y escribe \`${usedPrefix}canal post\` como caption\n\n` +
                `*Opción B — Citar un media:*\n` +
                `Responde a una imagen/video/audio existente con \`${usedPrefix}canal post\`\n\n` +
                `*Tipos soportados:* 📷 Imagen, 🎥 Video, 🎵 Audio, 📄 Documento, 🖼️ Sticker`
            )
        }

        // ── Preparar payload ──────────────────────────────────────
        let payload

        if (mediaInfo) {
            const { q, mime } = mediaInfo
            const isVideo = mime.startsWith('video')
            const isImage = mime.startsWith('image') && !mime.includes('webp')
            const isAudio = mime.startsWith('audio')
            const isSticker = mime.includes('webp')

            // Determinar el tipo de media para el payload
            let mediaType
            if (isVideo) mediaType = 'video'
            else if (isSticker) mediaType = 'sticker'
            else if (isImage) mediaType = 'image'
            else if (isAudio) mediaType = 'audio'
            else mediaType = 'document'

            await m.reply(`⏳ Descargando ${mediaType}...`)

            let buf
            try {
                buf = await q.download()
            } catch (e) {
                console.log('[canal] download() error:', e.message)
            }

            if (!buf || buf.length === 0) {
                return m.reply(
                    `❌ No se pudo descargar el media.\n\n` +
                    `💡 *Usa el método directo:* adjunta el archivo y escribe\n` +
                    `\`${usedPrefix}canal post\` como caption`
                )
            }

            /*
             * Enviamos el buffer directo a conn.sendMessage().
             * lib/simple.js detecta que es @newsletter y bypasea el
             * sendPresenceUpdate/delay anti-ban (no aplica a canales).
             * Baileys sube el media al CDN de WA y genera los campos
             * de cifrado correctos vía encodeNewsletterMessage en sPR.js.
             */
            await m.reply(`📤 Subiendo y publicando en ${targets.length} canal(es)...`)

            payload = {
                [mediaType]: buf,
                mimetype: mime,
                ...(mediaType !== 'sticker' && caption ? { caption } : {}),
                ...(mediaType === 'audio' ? { ptt: false } : {}),
            }
        } else {
            const textoFinal = caption.trim()
            if (!textoFinal) return m.reply(`❍ Escribe el texto a publicar.`)
            payload = { text: textoFinal }
            await m.reply(`📤 Publicando texto en ${targets.length} canal(es)...`)
        }

        // ── Publicar en cada canal ────────────────────────────────
        const resultados = []
        for (const jid of targets) {
            const res = await publicarEnCanal(conn, jid, payload)
            resultados.push({ jid, ...res })
            if (targets.length > 1) await new Promise(r => setTimeout(r, 1500))
        }

        // ── Reporte ───────────────────────────────────────────────
        const exitosos = resultados.filter(r => r.ok)
        const fallidos = resultados.filter(r => !r.ok)

        let reporte = `📊 *Resultado:*\n\n✅ Exitosos: *${exitosos.length}/${targets.length}*\n`
        if (exitosos.length) exitosos.forEach((r, i) => { reporte += `  ${i + 1}. \`${r.jid}\`\n` })
        if (fallidos.length) {
            reporte += `\n❌ Fallidos: *${fallidos.length}*\n`
            fallidos.forEach(r => { reporte += `  • \`${r.jid}\`\n    ↳ ${r.error}\n` })
        }
        return m.reply(reporte)
    }

    m.reply(`❍ Subcomando no reconocido.\nUsa \`${usedPrefix}canal\` para ver la ayuda.`)
}

handler.help = ['canal', 'canal list', 'canal post', 'canal post #1', 'canal post #1,3', 'canal post all']
handler.tags = ['owner']
handler.command = ['canal', 'canalwpp', 'postcanal']
handler.rowner = true
handler.description = 'Publica imágenes/videos/audio/documentos/stickers/texto en canales de WhatsApp'

export default handler
