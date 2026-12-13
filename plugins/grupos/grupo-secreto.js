/**
 * grupo-secreto.js — Mensajes privados dentro de un grupo
 * 
 * Envía un mensaje en el grupo que SOLO podrán ver los usuarios
 * mencionados. Los demás verán "Esperando mensaje..." o nada.
 * 
 * Construye los mensajes protobuf directamente y usa relayMessage
 * con la opción `participant` para cifrar solo para el target.
 * 
 * Uso:
 *   #secreto @usuario1 @usuario2 Hola, esto es privado
 *   #secreto @usuario (respondiendo a un mensaje)
 * 
 * @module plugins/grupos/grupo-secreto
 */

import { generateWAMessageFromContent, prepareWAMessageMedia } from 'baileys'
import { sendGhostToGroup } from '../../lib/ghost.js'

var handler = async (m, { conn, text, participants, usedPrefix, command }) => {

    // ── Validar que se mencionó al menos a un usuario ──────────────────
    const mentioned = m.mentionedJid?.filter(j => j !== conn.user.jid) || []

    if (mentioned.length === 0) {
        return conn.reply(m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🔒 \`\`\`MENSAJE SECRETO\`\`\` 🔒\n\n` +
            ` ⌲ *Uso:* ${usedPrefix + command} @usuario mensaje\n` +
            ` ⌲ *Multi:* ${usedPrefix + command} @user1 @user2 texto\n` +
            ` ⌲ *Media:* Responde a una imagen/video/sticker\n\n` +
            `> ✧ Solo los mencionados podrán ver el mensaje ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
    }

    // ── Verificar que los mencionados están en el grupo ─────────────────
    const participantJids = participants.map(p => conn.decodeJid(p.id))
    const invalidUsers = mentioned.filter(j => !participantJids.includes(j))

    if (invalidUsers.length > 0) {
        const names = invalidUsers.map(j => `@${j.split('@')[0]}`).join(', ')
        return conn.reply(m.chat,
            `❌ Los siguientes usuarios no están en el grupo: ${names}`,
            m, { mentions: invalidUsers })
    }

    // ── Extraer el texto del mensaje (quitando las menciones) ──────────
    let msgText = text || ''
    for (const jid of mentioned) {
        const num = jid.split('@')[0]
        msgText = msgText.replace(new RegExp(`@${num}\\s*`, 'g'), '').trim()
    }

    // ── Construir el contenido del mensaje (protobuf directo) ──────────
    let messageContent = null
    const quoted = m.quoted

    try {
        if (quoted) {
            const mime = (quoted.msg || quoted).mimetype || ''
            const isMedia = /image|video|sticker|audio/.test(mime)

            if (isMedia) {
                const media = await quoted.download?.()
                if (!media) return conn.reply(m.chat, '❌ No se pudo descargar el contenido multimedia.', m)

                if (quoted.mtype === 'imageMessage') {
                    const uploaded = await prepareWAMessageMedia(
                        { image: media },
                        { upload: conn.waUploadToServer }
                    )
                    messageContent = {
                        imageMessage: {
                            ...uploaded.imageMessage,
                            caption: msgText || ''
                        }
                    }
                } else if (quoted.mtype === 'videoMessage') {
                    const uploaded = await prepareWAMessageMedia(
                        { video: media },
                        { upload: conn.waUploadToServer }
                    )
                    messageContent = {
                        videoMessage: {
                            ...uploaded.videoMessage,
                            caption: msgText || '',
                            mimetype: 'video/mp4'
                        }
                    }
                } else if (quoted.mtype === 'stickerMessage') {
                    const uploaded = await prepareWAMessageMedia(
                        { sticker: media },
                        { upload: conn.waUploadToServer }
                    )
                    messageContent = {
                        stickerMessage: uploaded.stickerMessage
                    }
                } else if (quoted.mtype === 'audioMessage') {
                    const uploaded = await prepareWAMessageMedia(
                        { audio: media },
                        { upload: conn.waUploadToServer }
                    )
                    messageContent = {
                        audioMessage: {
                            ...uploaded.audioMessage,
                            mimetype: 'audio/mp4'
                        }
                    }
                }
            } else {
                // Texto citado
                const quotedText = quoted.text || quoted.caption || ''
                messageContent = {
                    extendedTextMessage: { text: msgText || quotedText || '(mensaje secreto)' }
                }
            }
        } else {
            if (!msgText) {
                return conn.reply(m.chat, '❌ Debes escribir un mensaje o responder a uno.', m)
            }
            messageContent = {
                extendedTextMessage: { text: msgText }
            }
        }
    } catch (buildErr) {
        return conn.reply(m.chat,
            `❌ Error preparando el mensaje.\n⚙️ *Debug:* ${(buildErr?.message || buildErr).toString().substring(0, 200)}`, m)
    }

    if (!messageContent) {
        return conn.reply(m.chat, '❌ No se pudo construir el mensaje.', m)
    }

    // ── Enviar a través del motor sPR (Send Private Relay) ─────────
    try {
        const targetsToInclude = [...new Set([...mentioned, m.sender])]
        const result = await sendGhostToGroup(conn, m.chat, targetsToInclude, messageContent, {
            mode: "include",
            hideDecryptFail: true
        })

        if (result.success) {
            const names = mentioned.map(j => `@${j.split('@')[0]}`).join(', ')
            await conn.reply(m.chat,
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🔒 \`\`\`MENSAJE SECRETO\`\`\` 🔒\n\n` +
                ` ⌲ *Estado:* Enviado ✅\n` +
                ` ⌲ *Para:* ${names}\n` +
                ` ⌲ *Destinatarios:* ${mentioned.length}\n` +
                `\n> ✧ Solo los destinatarios pueden ver el contenido ✧\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                m, { mentions: mentioned })
        } else {
            await conn.reply(m.chat, '❌ No se pudo entregar el mensaje secreto.', m)
        }
    } catch (sendErr) {
        const errMsg = (sendErr?.message || String(sendErr)).substring(0, 200)
        console.error('[secreto] Error en sendGhostToGroup:', errMsg)
        await conn.reply(m.chat,
            `❌ Error al enviar el mensaje secreto: ${errMsg}`, m)
    }
}

handler.help = ['secreto @usuario <mensaje>']
handler.tags = ['grupo']
handler.command = ['secreto', 'privado', 'secretmsg', 'smsg']
handler.group = true
handler.admin = false

export default handler
