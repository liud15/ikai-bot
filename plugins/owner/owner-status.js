import { sendStatus } from '../../lib/baileys-features.js'

const handler = async (m, { conn, text, usedPrefix, command }) => {
    // Only owner can publish statuses
    const isMedia = m.quoted?.mediaMessage || m.mediaMessage
    const hasText = text?.trim()

    if (!isMedia && !hasText) {
        return m.reply(
            `✏️ *Uso:*\n` +
            `> ▸ ${usedPrefix + command} <texto> — Publicar estado de texto\n` +
            `> ▸ Responde a una imagen/video con ${usedPrefix + command} — Publicar estado con media\n` +
            `> ▸ Responde a una imagen/video con ${usedPrefix + command} <caption> — Media con texto`
        )
    }

    try {
        await conn.sendPresenceUpdate('composing', m.chat)
        let content = {}

        if (isMedia) {
            const mediaType = m.quoted?.mediaType || m.mediaType || ''
            const buffer = await (m.quoted || m).download()

            if (!buffer || buffer.length === 0) {
                return m.reply('❌ No se pudo descargar el media.')
            }

            if (/image/i.test(mediaType)) {
                content = { image: buffer, caption: hasText || '' }
            } else if (/video/i.test(mediaType)) {
                content = { video: buffer, caption: hasText || '' }
            } else if (/audio/i.test(mediaType)) {
                content = { audio: buffer, mimetype: 'audio/mp4', ptt: true }
            } else {
                content = { image: buffer, caption: hasText || '' }
            }
        } else {
            content = {
                text: hasText,
                font: 0,
                backgroundColor: '#1b2838'
            }
        }

        await sendStatus(conn, content)
        await m.reply('✅ Estado publicado correctamente.')
    } catch (e) {
        console.error('[owner-status]', e)
        await m.reply(`❌ Error al publicar estado: ${e.message}`)
    }
}

handler.command = ['estado', 'status', 'miestado']
handler.tags = ['owner']
handler.help = ['estado <texto>', 'estado (responder a media)']
handler.owner = true

export default handler
