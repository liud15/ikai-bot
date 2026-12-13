import fs from 'fs'
import path from 'path'
import crypto from 'crypto'
import { downloadContentFromMessage, downloadMediaMessage } from 'baileys'
import { sticker } from '../../lib/sticker.js'

// Directorio persistente para almacenar los stickers de reacciones
const SREACT_DIR = path.resolve('./src/sreact')
if (!fs.existsSync(SREACT_DIR)) {
    try {
        fs.mkdirSync(SREACT_DIR, { recursive: true })
    } catch (e) {
        console.error('[sreact] Error creando directorio:', e.message)
    }
}

// Mapa en memoria para evitar spam de reacciones consecutivas
const cooldownMap = new Map()

// Cache en memoria para stickers ya preparados en esta sesión
const memoryMediaMap = new Map()

// ── Límites de memoria (FIX LEAK) ────────────────────────────────────────────
// memoryMediaMap solo recibía .set() y NUNCA se purgaba: crecía una entrada por
// cada sticker único configurado durante toda la vida del proceso.
const MEMORY_MEDIA_MAX = 200
const COOLDOWN_MAX = 500
const COOLDOWN_MS = 3000
// Tope de reacciones configuradas: el hook `before` corre en CADA mensaje y
// recorre todas las entradas, así que un número ilimitado degrada el bot entero.
const MAX_REACTIONS = 200

function setMemoryMedia(hash, value) {
    if (memoryMediaMap.size >= MEMORY_MEDIA_MAX) {
        const oldest = memoryMediaMap.keys().next().value
        if (oldest !== undefined) memoryMediaMap.delete(oldest)
    }
    memoryMediaMap.set(hash, value)
}

const SILENT_LOGGER = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {}, trace: () => {}, child: () => SILENT_LOGGER }

/** Convierte Buffer/Uint8Array/serializaciones JSON a Buffer real para Baileys y caché */
function toBuf(value) {
    if (!value) return null
    if (Buffer.isBuffer(value)) return value
    if (value instanceof Uint8Array) return Buffer.from(value)
    if (value?.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data)
    if (Array.isArray(value)) return Buffer.from(value)
    if (typeof value === 'string') return Buffer.from(value, 'base64')
    if (typeof value === 'object') {
        const keys = Object.keys(value)
        if (keys.length > 0 && keys.every(k => /^\d+$/.test(k))) {
            const arr = new Uint8Array(keys.length)
            for (let i = 0; i < keys.length; i++) arr[i] = Number(value[i] ?? 0)
            return Buffer.from(arr)
        }
    }
    return null
}

function toInt(value) {
    if (value == null) return undefined
    const n = typeof value?.toNumber === 'function'
        ? value.toNumber()
        : (typeof value === 'object' && 'low' in value ? Number(value.low) : Number(value))
    return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined
}

function unwrapMessageContainer(msg) {
    let cur = msg
    for (let i = 0; i < 6 && cur && typeof cur === 'object'; i++) {
        const next =
            cur.ephemeralMessage?.message ||
            cur.viewOnceMessage?.message ||
            cur.viewOnceMessageV2?.message ||
            cur.viewOnceMessageV2Extension?.message ||
            cur.documentWithCaptionMessage?.message ||
            cur.editedMessage?.message ||
            cur.associatedChildMessage?.message ||
            cur.audioStickerMessage?.message ||
            cur.futureProofMessage?.message
        if (!next) break
        cur = next
    }
    return cur || {}
}

function parseWebpMeta(buf) {
    const meta = { isAnimated: false, width: 512, height: 512 }
    if (!Buffer.isBuffer(buf) || buf.length < 20) return meta
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return meta
    let offset = 12
    while (offset + 8 <= buf.length) {
        const chunkId = buf.toString('ascii', offset, offset + 4)
        const chunkSize = buf.readUInt32LE(offset + 4)
        if (chunkId === 'ANIM' || chunkId === 'ANMF') {
            meta.isAnimated = true
        } else if (chunkId === 'VP8X' && offset + 18 <= buf.length) {
            if (buf[offset + 8] & 0x02) meta.isAnimated = true
            meta.width = 1 + buf.readUIntLE(offset + 12, 3)
            meta.height = 1 + buf.readUIntLE(offset + 15, 3)
        } else if (chunkId === 'VP8 ' && offset + 18 <= buf.length && buf[offset + 11] === 0x9d && buf[offset + 12] === 0x01 && buf[offset + 13] === 0x2a) {
            meta.width = buf.readUInt16LE(offset + 14) & 0x3fff
            meta.height = buf.readUInt16LE(offset + 16) & 0x3fff
        } else if (chunkId === 'VP8L' && offset + 13 <= buf.length && buf[offset + 8] === 0x2f) {
            const bits = buf.readUInt32LE(offset + 9)
            meta.width = (bits & 0x3fff) + 1
            meta.height = ((bits >> 14) & 0x3fff) + 1
        }
        offset += 8 + chunkSize + (chunkSize % 2)
    }
    return meta
}

function normalizeDownloadableMedia(mediaObj) {
    if (!mediaObj || typeof mediaObj !== 'object') return null
    const copy = { ...mediaObj }
    if (copy.mediaKey) copy.mediaKey = toBuf(copy.mediaKey)
    if (copy.fileSha256) copy.fileSha256 = toBuf(copy.fileSha256)
    if (copy.fileEncSha256) copy.fileEncSha256 = toBuf(copy.fileEncSha256)
    if (copy.waveform) copy.waveform = toBuf(copy.waveform)
    return copy
}

function extractQuotedStickerAndAudio(q, m) {
    const rawQuoted = m?.msg?.contextInfo?.quotedMessage || m?.message?.extendedTextMessage?.contextInfo?.quotedMessage || null
    const rawCont = unwrapMessageContainer(rawQuoted || {})
    const cont = q?.message ? unwrapMessageContainer(q.message) : rawCont

    const directMsg = (q?.msg && typeof q.msg === 'object' && !Array.isArray(q.msg)) ? q.msg : null
    const qFlatSticker = (q && (q.mtype === 'stickerMessage' || q.mtype === 'audioStickerMessage'))
        ? {
            url: q.url,
            directPath: q.directPath,
            mediaKey: q.mediaKey,
            fileSha256: q.fileSha256,
            fileEncSha256: q.fileEncSha256,
            fileLength: q.fileLength,
            mimetype: q.mimetype,
            width: q.width,
            height: q.height,
            isAnimated: q.isAnimated,
            isLottie: q.isLottie,
            audioMessage: q.audioMessage
        }
        : null

    const stickerNode =
        (directMsg && (directMsg.url || directMsg.directPath || directMsg.mediaKey || /webp/i.test(directMsg.mimetype || '')) ? directMsg : null) ||
        cont?.stickerMessage ||
        rawCont?.stickerMessage ||
        qFlatSticker

    let audioNode =
        stickerNode?.audioMessage ||
        q?.audioMessage ||
        directMsg?.audioMessage ||
        q?.message?.stickerMessage?.audioMessage ||
        q?.message?.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
        q?.message?.audioStickerMessage?.message?.audioMessage ||
        cont?.stickerMessage?.audioMessage ||
        cont?.audioMessage ||
        rawQuoted?.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
        rawQuoted?.audioStickerMessage?.message?.audioMessage ||
        rawQuoted?.stickerMessage?.audioMessage ||
        rawCont?.stickerMessage?.audioMessage ||
        rawCont?.audioMessage ||
        null

    const quotedId = q?.id || q?.key?.id || m?.msg?.contextInfo?.stanzaId
    if (!audioNode && quotedId && globalThis.__recentAudioStickers?.has(quotedId)) {
        const cached = globalThis.__recentAudioStickers.get(quotedId)
        audioNode = cached?.audioMessage || cached?.embeddedAudio || null
    }

    const validAudio = (audioNode && (audioNode.url || audioNode.directPath || audioNode.mediaKey || audioNode.mimetype))
        ? normalizeDownloadableMedia(audioNode)
        : null

    return {
        stickerNode: normalizeDownloadableMedia(stickerNode),
        audioNode: validAudio
    }
}

async function downloadMediaObjectBuffer(mediaObj, dlType, q, conn) {
    if (!mediaObj) return null
    const norm = normalizeDownloadableMedia(mediaObj)

    if (norm?.mediaKey && (norm.url || norm.directPath)) {
        try {
            const stream = await downloadContentFromMessage(norm, dlType)
            const chunks = []
            for await (const chunk of stream) chunks.push(chunk)
            const buf = Buffer.concat(chunks)
            if (buf.length > 0) return buf
        } catch (_) {}
        if (norm.directPath && norm.url) {
            try {
                const stream = await downloadContentFromMessage({ ...norm, directPath: undefined }, dlType)
                const chunks = []
                for await (const chunk of stream) chunks.push(chunk)
                const buf = Buffer.concat(chunks)
                if (buf.length > 0) return buf
            } catch (_) {}
        }
    }

    if (norm && (norm.url || norm.directPath || norm.mediaKey)) {
        try {
            const synthetic = {
                key: q?.key || { remoteJid: q?.chat || 'status@broadcast', id: q?.id || '0' },
                message: { [`${dlType}Message`]: norm }
            }
            const buf = await downloadMediaMessage(
                synthetic,
                'buffer',
                {},
                { logger: SILENT_LOGGER, reuploadRequest: conn?.updateMediaMessage }
            )
            if (buf?.length > 0) return buf
        } catch (_) {}
    }

    if (!norm?.mediaKey && (norm?.url || norm?.directPath)) {
        try {
            const rawUrl = norm.url || `https://mmg.whatsapp.net${norm.directPath}`
            const resp = await fetch(rawUrl)
            if (resp.ok) {
                const buf = Buffer.from(await resp.arrayBuffer())
                if (buf.length > 0) return buf
            }
        } catch (_) {}
    }

    return null
}

function isHashReferencedElsewhere(hash, ignoreChat, ignoreWord) {
    const chats = global.db?.data?.chats
    if (!chats || typeof chats !== 'object') return false
    for (const [chatId, chatObj] of Object.entries(chats)) {
        const map = chatObj?.sreact
        if (!map || typeof map !== 'object') continue
        for (const [word, entry] of Object.entries(map)) {
            if (chatId === ignoreChat && word === ignoreWord) continue
            if (entry?.hash === hash) return true
        }
    }
    return false
}

// FIX PERF: el hook `before` corre en CADA mensaje. Antes compilaba una RegExp
// por cada reacción configurada en cada mensaje. La detección ahora usa un
// único `text.includes(palabra)` por entrada, que es exactamente equivalente a
// la unión (regex con límites) OR (includes) del código original, pero sin
// compilar expresiones regulares.

let handler = async (m, { conn, text, args, usedPrefix, command }) => {
    // Asegurar estructuras de base de datos
    global.db = global.db || {}
    global.db.data = global.db.data || {}
    global.db.data.chats = global.db.data.chats || {}
    global.db.data.sreact = global.db.data.sreact || {}
    const chat = global.db.data.chats[m.chat] = global.db.data.chats[m.chat] || {}
    chat.sreact = chat.sreact || {}

    const subcmd = (args[0] || '').toLowerCase()

    // ─── 0. SI EL USUARIO SOLO PONE .sreact (GUÍA ESTILO IKAIBOT) ───
    if (!text && !args[0]) {
        return conn.reply(m.chat,
            `𓆩♡𓆪 *REACCIÓN CON STICKER* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Configura un sticker (normal, animado o con audio 🔊) para que el bot reaccione automáticamente a una palabra clave.\n\n` +
            `▸ *Uso :* Responde a un sticker (o sticker con audio) con:\n` +
            `*${usedPrefix + command} <palabra>*\n\n` +
            `▸ *Ejemplo :* *${usedPrefix + command} xd*\n\n` +
            `▸ *Comandos :*\n` +
            `• *${usedPrefix + command} list* ➔ Ver reacciones activas\n` +
            `• *${usedPrefix + command} del <palabra>* ➔ Eliminar una reacción`,
            m
        )
    }

    // ─── 1. LISTAR REACCIONES ACTIVAS ───
    if (subcmd === 'list' || subcmd === 'lista') {
        const allWords = Object.keys(chat.sreact || {})

        if (allWords.length === 0) {
            return conn.reply(m.chat,
                `𓆩♡𓆪 *REACCIONES ACTIVAS* 𓆩♡𓆪\n` +
                `─── ⋆⋅♡⋅⋆ ───\n` +
                `╰┈➤ No hay reacciones con stickers configuradas actualmente.\n\n` +
                `▸ *¿Cómo agregar una?*\n` +
                `Responde a un sticker con: *${usedPrefix + command} <palabra>*\n` +
                `▸ *Ejemplo :* *${usedPrefix + command} xd*`,
                m
            )
        }

        let lista = allWords.map((w, i) => {
            const entry = chat.sreact[w]
            const hasAudio = Boolean(entry?.isAudioSticker || entry?.audioFile || entry?.cachedStickerMessage?.audioMessage)
            return `  ${i + 1}. *${w}*${hasAudio ? ' 🔊' : ''}`
        }).join('\n')

        return conn.reply(m.chat,
            `𓆩♡𓆪 *REACCIONES ACTIVAS* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Palabras que activan stickers automáticamente (🔊 = con audio):\n\n` +
            `${lista}\n\n` +
            `▸ *Total :* ${allWords.length} reacciones configuradas\n` +
            `▸ *Eliminar :* *${usedPrefix + command} del <palabra>*`,
            m
        )
    }

    // ─── 2. ELIMINAR UNA REACCIÓN ───
    if (['del', 'delete', 'borrar', 'eliminar'].includes(subcmd)) {
        const palabra = args.slice(1).join(' ').trim().toLowerCase()
        if (!palabra) {
            return conn.reply(m.chat,
                `𓆩♡𓆪 *ELIMINAR REACCIÓN* 𓆩♡𓆪\n` +
                `─── ⋆⋅♡⋅⋆ ───\n` +
                `╰┈➤ Debes especificar la palabra que deseas eliminar.\n\n` +
                `▸ *Ejemplo :* *${usedPrefix + command} del xd*`,
                m
            )
        }

        const prevEntry = chat.sreact?.[palabra]

        if (!prevEntry) {
            return conn.reply(m.chat,
                `𓆩♡𓆪 *REACCIÓN NO ENCONTRADA* 𓆩♡𓆪\n` +
                `─── ⋆⋅♡⋅⋆ ───\n` +
                `╰┈➤ No existe ninguna reacción registrada para la palabra "*${palabra}*" en este grupo.`,
                m
            )
        }

        delete chat.sreact[palabra]

        if (prevEntry.hash && !isHashReferencedElsewhere(prevEntry.hash, m.chat, palabra)) {
            memoryMediaMap.delete(prevEntry.hash)
            if (prevEntry.file) fs.promises.unlink(prevEntry.file).catch(() => {})
            if (prevEntry.audioFile) fs.promises.unlink(prevEntry.audioFile).catch(() => {})
        }

        return conn.reply(m.chat,
            `𓆩♡𓆪 *REACCIÓN ELIMINADA* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ La reacción automática para "*${palabra}*" ha sido eliminada con éxito.`,
            m
        )
    }

    // ─── 3. GUARDAR NUEVA REACCIÓN (Respondiendo a un sticker, sticker con audio o imagen) ───
    const palabra = text.trim().toLowerCase()
    if (!palabra) {
        return conn.reply(m.chat,
            `𓆩♡𓆪 *PALABRA REQUERIDA* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Debes indicar una palabra clave para vincular el sticker.\n\n` +
            `▸ *Ejemplo :* *${usedPrefix + command} xd*`,
            m
        )
    }

    if (!chat.sreact[palabra] && Object.keys(chat.sreact).length >= MAX_REACTIONS) {
        return conn.reply(m.chat,
            `𓆩♡𓆪 *LÍMITE ALCANZADO* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Este chat alcanzó el máximo de *${MAX_REACTIONS}* reacciones configuradas.\n` +
            `▸ Elimina alguna con *${usedPrefix + command} del <palabra>*`,
            m
        )
    }

    if (!m.quoted) {
        return conn.reply(m.chat,
            `𓆩♡𓆪 *STICKER REQUERIDO* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Debes responder a un sticker (normal o con audio 🔊) para asignarlo a la palabra "*${palabra}*".\n\n` +
            `▸ *Paso 1 :* Responde al sticker deseado.\n` +
            `▸ *Paso 2 :* Escribe: *${usedPrefix + command} ${palabra}*`,
            m
        )
    }

    const q = m.quoted
    const { stickerNode, audioNode } = extractQuotedStickerAndAudio(q, m)
    const mime = (q.msg || q).mimetype || stickerNode?.mimetype || q.mediaType || ''
    const isSticker = /webp/i.test(mime) || q.mtype === 'stickerMessage' || q.mtype === 'audioStickerMessage' || Boolean(stickerNode?.url || stickerNode?.mediaKey || audioNode)
    const isImage = /image/i.test(mime) && !isSticker

    if (!isSticker && !isImage) {
        return conn.reply(m.chat,
            `𓆩♡𓆪 *FORMATO INVÁLIDO* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ El mensaje citado debe ser un sticker (normal o con audio 🔊) o una imagen.\n\n` +
            `▸ Responde a un sticker con: *${usedPrefix + command} ${palabra}*`,
            m
        )
    }

    try {
        let buffer = await q.download?.().catch(() => null)
        if ((!buffer || !buffer.length) && isSticker && stickerNode) {
            buffer = await downloadMediaObjectBuffer(stickerNode, 'sticker', q, conn)
        }
        if (!buffer || !buffer.length) throw new Error('No se pudo descargar el sticker.')

        // Si fue una imagen normal, convertir a WebP sticker
        if (isImage) {
            const packname = global.packsticker || global.botname || 'IkaiBot'
            const authorname = global.packsticker2 || 'By LIU'
            buffer = await sticker(buffer, false, packname, authorname)
        }

        // Si el sticker tiene audio embebido, descargarlo también para guardarlo persistente en disco (.ogg)
        let audioBuffer = null
        if (isSticker && audioNode) {
            audioBuffer = await downloadMediaObjectBuffer(audioNode, 'audio', q, conn)
        }

        // Hash combinado (WebP + Audio si existe) para no colisionar stickers iguales con distinto audio
        const audioIdentity = audioBuffer || toBuf(audioNode?.fileSha256) || toBuf(audioNode?.mediaKey)
        const hashSource = audioIdentity ? Buffer.concat([buffer, audioIdentity]) : buffer
        const hash = crypto.createHash('md5').update(hashSource).digest('hex')
        const filePath = path.join(SREACT_DIR, `${hash}.webp`)
        if (!fs.existsSync(filePath)) {
            await fs.promises.writeFile(filePath, buffer)
        }

        let audioFilePath = null
        let audioMeta = null
        if (audioBuffer && audioBuffer.length > 0) {
            audioFilePath = path.join(SREACT_DIR, `${hash}.ogg`)
            if (!fs.existsSync(audioFilePath)) {
                await fs.promises.writeFile(audioFilePath, audioBuffer)
            }
            const wfBuf = audioNode?.waveform ? toBuf(audioNode.waveform) : null
            audioMeta = {
                seconds: Number(audioNode?.seconds) > 0 ? Math.round(Number(audioNode.seconds)) : 2,
                ptt: audioNode?.ptt !== undefined ? Boolean(audioNode.ptt) : true,
                mimetype: audioNode?.mimetype || 'audio/ogg; codecs=opus',
                ...(wfBuf && wfBuf.length ? { waveform: wfBuf } : {})
            }
        }

        const webpMeta = parseWebpMeta(buffer)
        const isAnimated = Boolean(stickerNode?.isAnimated ?? webpMeta.isAnimated)
        const width = Number(stickerNode?.width) || webpMeta.width || 512
        const height = Number(stickerNode?.height) || webpMeta.height || 512

        // Guardar metadatos rápidos de sticker (+ audioMessage) si estaban en el mensaje original
        const audioLen = toInt(audioNode?.fileLength)
        const audioSec = toInt(audioNode?.seconds)
        const rawAudioCache = (audioNode?.url && (audioNode?.fileSha256 || audioNode?.mediaKey)) ? {
            url: audioNode.url,
            directPath: audioNode.directPath,
            mimetype: audioNode.mimetype || 'audio/ogg; codecs=opus',
            ptt: audioNode.ptt !== undefined ? Boolean(audioNode.ptt) : true,
            ...(audioSec ? { seconds: audioSec } : {}),
            ...(audioLen ? { fileLength: audioLen } : {}),
            fileSha256: toBuf(audioNode.fileSha256),
            fileEncSha256: toBuf(audioNode.fileEncSha256),
            mediaKey: toBuf(audioNode.mediaKey),
            ...(audioMeta?.waveform ? { waveform: audioMeta.waveform } : {})
        } : null

        const rawSticker = (stickerNode?.url && (stickerNode?.fileSha256 || stickerNode?.mediaKey)) ? {
            url: stickerNode.url,
            fileSha256: toBuf(stickerNode.fileSha256),
            fileEncSha256: toBuf(stickerNode.fileEncSha256),
            mediaKey: toBuf(stickerNode.mediaKey),
            mimetype: stickerNode.mimetype || 'image/webp',
            directPath: stickerNode.directPath,
            width,
            height,
            isAnimated,
            isLottie: Boolean(stickerNode.isLottie),
            ...(rawAudioCache ? { audioMessage: rawAudioCache } : {})
        } : null

        const hasAudioSticker = Boolean(audioFilePath || rawAudioCache || audioNode)

        // Si había otra entrada previa distinta en esa misma palabra, limpiar archivos huérfanos si ya no se usan
        const previous = chat.sreact[palabra]
        if (previous?.hash && previous.hash !== hash && !isHashReferencedElsewhere(previous.hash, m.chat, palabra)) {
            memoryMediaMap.delete(previous.hash)
            if (previous.file) fs.promises.unlink(previous.file).catch(() => {})
            if (previous.audioFile) fs.promises.unlink(previous.audioFile).catch(() => {})
        }

        if (rawSticker && (!hasAudioSticker || rawSticker.audioMessage)) {
            setMemoryMedia(hash, rawSticker)
        } else if (audioFilePath && fs.existsSync(filePath) && fs.existsSync(audioFilePath)) {
            setMemoryMedia(hash, {
                file: filePath,
                audioFile: audioFilePath,
                isAnimated,
                width,
                height,
                ...(audioMeta || {})
            })
        }

        const reactionEntry = {
            file: filePath,
            hash,
            width,
            height,
            isAnimated,
            isAudioSticker: hasAudioSticker,
            ...(audioFilePath ? { audioFile: audioFilePath } : {}),
            ...(audioMeta ? { audioMeta } : {}),
            cachedStickerMessage: rawSticker,
            createdAt: Date.now(),
            by: m.sender
        }

        // Guardar SOLO a nivel del chat/grupo para que sea independiente
        chat.sreact[palabra] = reactionEntry

        const tipoLabel = hasAudioSticker ? 'Sticker con audio 🔊' : (isAnimated ? 'Sticker animado' : 'Sticker')
        return conn.reply(m.chat,
            `𓆩♡𓆪 *CONFIGURACIÓN EXITOSA* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ ${tipoLabel} vinculado a la palabra "*${palabra}*" con éxito.\n\n` +
            `▸ *Palabra clave :* *${palabra}*\n` +
            `▸ *Tipo :* ${tipoLabel}${audioMeta?.seconds ? ` (${audioMeta.seconds}s)` : ''}\n` +
            `▸ *Alcance :* Solo este grupo\n\n` +
            `💬 Cada vez que alguien escriba "*${palabra}*" en este grupo, el bot reaccionará a su mensaje con este sticker.`,
            m
        )

    } catch (err) {
        console.error('[sreact] Error al guardar reacción:', err)
        return conn.reply(m.chat,
            `𓆩♡𓆪 *ERROR DE PROCESAMIENTO* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Ocurrió un error al guardar el sticker:\n_${err.message}_`,
            m
        )
    }
}

// ─── 4. DETECCIÓN AUTOMÁTICA Y REACCIÓN EN MENSAJES (before hook) ───
handler.before = async function (m, { conn, claimGroupAction }) {
    try {
        if (!m || !m.isGroup || m.isBaileys || !m.text || m.fromMe) return

        // Cargar reacciones SOLO del chat actual
        const chat = global.db.data?.chats?.[m.chat]
        const chatReactions = (chat && typeof chat.sreact === 'object') ? chat.sreact : {}

        const entries = Object.entries(chatReactions)
        if (entries.length === 0) return

        // FIX PERF: salida temprana — la mayoría de mensajes no menciona ninguna
        // palabra clave; un solo scan barato evita compilar/regex por cada entrada.
        const text = m.text.toLowerCase()
        let candidate = null
        for (const [palabra, data] of entries) {
            if (palabra && text.includes(palabra)) {
                candidate = [palabra, data]
                break
            }
        }
        if (!candidate) return

        // FIX LEAK/PERF: cooldownMap.clear() total borraba TODOS los cooldowns
        // activos (permitía spamear de nuevo justo tras la purga). Ahora purge
        // selectiva de entradas vencidas + re-check tras la purga.
        const coolKey = `${m.chat}:${m.sender}:${candidate[0]}`
        const now = Date.now()
        if (now - (cooldownMap.get(coolKey) || 0) < COOLDOWN_MS) return
        if (cooldownMap.size > COOLDOWN_MAX) {
            for (const [k, ts] of cooldownMap) {
                if (now - ts >= COOLDOWN_MS) cooldownMap.delete(k)
            }
            if (cooldownMap.size > COOLDOWN_MAX * 2) cooldownMap.clear()
        }
        if (now - (cooldownMap.get(coolKey) || 0) < COOLDOWN_MS) return
        if (m.isGroup && claimGroupAction && !(await claimGroupAction({ scope: 'sreact' }))) return
        cooldownMap.set(coolKey, now)

        const [, data] = candidate

        const diskFallback = (data.file && fs.existsSync(data.file))
            ? (data.audioFile && fs.existsSync(data.audioFile)
                ? {
                    file: data.file,
                    audioFile: data.audioFile,
                    isAnimated: Boolean(data.isAnimated),
                    width: data.width,
                    height: data.height,
                    ...(data.audioMeta || {})
                }
                : data.file)
            : null

        // Intentar obtener de memoria primero para máxima velocidad y evitar errores de serialización
        let stickerSource = (data.hash && memoryMediaMap.get(data.hash)) || data.cachedStickerMessage

        // Si el sticker guardado lleva audio pero la caché perdió audioMessage, usar respaldo local (.webp + .ogg)
        if (data.isAudioSticker && stickerSource && !stickerSource.audioMessage && !stickerSource.audioFile && diskFallback) {
            stickerSource = diskFallback
        }

        // Si no está en memoria pero el archivo existe en disco
        if (!stickerSource && diskFallback) {
            stickerSource = diskFallback
        }

        if (stickerSource) {
            try {
                await conn.sendStickerReaction(m.chat, m.key, stickerSource)
            } catch (err) {
                // Si falló el cachedStickerMessage por CDN expirado o buffer serializado, reintentar con el archivo local (+ audio si aplica)
                if (diskFallback && stickerSource !== diskFallback) {
                    try {
                        await conn.sendStickerReaction(m.chat, m.key, diskFallback)
                    } catch (e) {
                        console.error('[sreact auto] Error fallback disco:', e.message)
                    }
                } else {
                    console.error('[sreact auto] Error enviando reacción:', err.message)
                }
            }
        }
    } catch (e) {
        // Silenciar errores en hook pasivo
    }
}

handler.help = ['sreact <palabra>', 'sreact list', 'sreact del <palabra>']
handler.tags = ['sticker']
handler.command = ['sreact', 'reacts']
handler.group = true
handler.limit = false

export default handler
