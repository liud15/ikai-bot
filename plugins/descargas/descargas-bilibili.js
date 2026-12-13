import axios from 'axios'
import { LIMITS, streamToDisk, cleanupFileSync, resolveMediaKey, getFileSize } from '../../lib/download-utils.js'

/**
 * ═══════════════════════════════════════════════════════════════
 *  BILIBILI DOWNLOADER — Ingeniería Anti-WAF 412
 * ═══════════════════════════════════════════════════════════════
 *
 *  Bilibili tiene un firewall (WAF) que bloquea con error 412
 *  cualquier petición a bilibili.com desde IPs de datacenter.
 *
 *  SOLUCIÓN: Este plugin NUNCA toca bilibili.com directamente.
 *  Solo usa rutas de api.bilibili.com que NO tienen el WAF:
 *    1. /x/player/pagelist  → obtener CID (sin WAF)
 *    2. /x/player/playurl   → obtener URL del .mp4 (sin WAF)
 *
 *  Para enlaces cortos (b23.tv), extrae el BVID del header
 *  Location del redirect 302, sin seguir el redirect.
 * ═══════════════════════════════════════════════════════════════
 */

// ── Extraer BVID de cualquier formato de URL de Bilibili ──
async function extractBVID(url) {
    // Caso 1: Ya tiene el BVID en la URL (bilibili.com/video/BVxxx, m.bilibili.com, etc.)
    const directMatch = url.match(/(BV[a-zA-Z0-9]{10,})/)
    if (directMatch) return directMatch[1]

    // Caso 2: Es un enlace corto b23.tv — extraer BVID del redirect 302 SIN seguirlo
    if (url.includes('b23.tv')) {
        try {
            await axios.head(url, { maxRedirects: 0 })
        } catch (e) {
            const location = e.response?.headers?.location || ''
            const m = location.match(/(BV[a-zA-Z0-9]{10,})/)
            if (m) return m[1]
        }
        // Fallback: GET con maxRedirects:0
        try {
            await axios.get(url, { maxRedirects: 0 })
        } catch (e) {
            const location = e.response?.headers?.location || ''
            const m = location.match(/(BV[a-zA-Z0-9]{10,})/)
            if (m) return m[1]
        }
    }

    return null
}

// ── Obtener CID del video usando pagelist (ruta sin WAF) ──
async function getCID(bvid) {
    const res = await axios.get(`https://api.bilibili.com/x/player/pagelist?bvid=${bvid}`, {
        timeout: 15000,
        headers: { 'User-Agent': 'Mozilla/5.0' }
    })
    if (res.data.code !== 0 || !res.data.data?.[0]) {
        throw new Error('Video no encontrado o privado (code: ' + res.data.code + ')')
    }
    return res.data.data[0].cid
}

// ── Obtener URL de descarga usando playurl (ruta sin WAF) ──
async function getPlayURL(bvid, cid) {
    const res = await axios.get(
        `https://api.bilibili.com/x/player/playurl?bvid=${bvid}&cid=${cid}&qn=32&fnval=1`,
        {
            timeout: 15000,
            headers: {
                'User-Agent': 'Mozilla/5.0',
                'Referer': 'https://www.bilibili.com'
            }
        }
    )
    if (res.data.code !== 0 || !res.data.data?.durl?.[0]) {
        throw new Error('No se pudo obtener la URL del video (code: ' + res.data.code + ')')
    }
    return res.data.data.durl[0].url
}

// ── Descargar el video a Buffer (requiere Referer obligatorio) ──
async function downloadVideo(dlUrl) {
    return streamToDisk(dlUrl, {
        headers: {
            'Referer': 'https://www.bilibili.com',
            'User-Agent': 'Mozilla/5.0'
        },
        maxBytes: LIMITS.MEDIA_MAX_BYTES,
        ext: '.mp4'
    })
}

// ══════════════════════════════════════════════════════════════
//  HANDLER PRINCIPAL
// ══════════════════════════════════════════════════════════════

let handler = async (m, { conn, args, usedPrefix, command }) => {
    if (!args[0]) {
        return conn.reply(m.chat, [
            '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
            ' ✦ ```USO INCORRECTO```',
            '',
            '> ⊹ Envía un enlace de Bilibili para descargar el video.',
            '',
            '> ⊹ *Formatos aceptados:*',
            `> ▸ \`${usedPrefix + command} https://b23.tv/xxxxx\``,
            `> ▸ \`${usedPrefix + command} https://bilibili.com/video/BVxxxxx\``,
            `> ▸ \`${usedPrefix + command} https://m.bilibili.com/video/BVxxxxx\``,
            '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*'
        ].join('\n'), m)
    }

    const url = args[0]

    try {
        await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } })

        // ── PASO 1: Extraer BVID ──
        const bvid = await extractBVID(url)
        if (!bvid) {
            throw new Error('No se pudo identificar el video. Asegúrate de enviar un enlace válido de Bilibili (b23.tv o bilibili.com/video/BVxxx).')
        }

        // ── PASO 2: Obtener CID (pagelist — sin WAF) ──
        const cid = await getCID(bvid)

        // ── PASO 3: Obtener URL del MP4 (playurl — sin WAF) ──
        const dlUrl = await getPlayURL(bvid, cid)

        // ── PASO 4: Descargar video ──
        let tmpPath;
        try {
            tmpPath = await downloadVideo(dlUrl)

            // ── PASO 5: Enviar a WhatsApp ──
            await conn.sendMessage(m.chat, {
                video: { url: tmpPath },
                caption: [
                    '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
                    ' ✦ ```BILIBILI DOWNLOADER```',
                    '',
                    `> ⊹ *Video:* ${bvid}`,
                    '> ⊹ *Calidad:* 480p (estándar)',
                    '',
                    '> ˖⁺ _Descargado exitosamente ✅_ ⁺˖',
                    '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*'
                ].join('\n')
            }, { quoted: m })

            await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } })
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath)
        }

    } catch (error) {
        await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } })

        let errorMsg = error.message || 'Error desconocido'

        // Mensajes de error amigables según el tipo de fallo
        if (errorMsg.includes('412')) {
            errorMsg = 'Bilibili bloqueó la petición (Error 412). Este video podría tener restricción regional.'
        } else if (errorMsg.includes('403')) {
            errorMsg = 'El servidor de Bilibili rechazó la descarga (Error 403).'
        } else if (errorMsg.includes('timeout') || errorMsg.includes('ETIMEDOUT')) {
            errorMsg = 'La descarga tardó demasiado. El video podría ser muy pesado o el servidor de Bilibili está lento.'
        }

        conn.reply(m.chat, [
            '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
            ' ✦ ```ERROR DE DESCARGA```',
            '',
            '> ⊹ ' + errorMsg,
            '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*'
        ].join('\n'), m)
    }
}

handler.help = ['bilibili <url>']
handler.tags = ['descargas']
handler.command = /^(bilibili|bili|b23)$/i
handler.group = true
handler.coin = 2

export default handler
