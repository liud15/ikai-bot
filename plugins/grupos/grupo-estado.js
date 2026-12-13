import { generateWAMessageFromContent, prepareWAMessageMedia } from 'baileys'

let handler = async (m, { conn, text, usedPrefix, command }) => {
    const isMedia = m.quoted?.mediaMessage || m.mediaMessage
    const hasText = text?.trim() || ''

    if (!hasText && !isMedia) {
        return m.reply(`*⚠️ Escribe un texto o responde a una imagen/video.*\n\nEjemplos:\n*${usedPrefix + command} ¡Hola grupo!*\n*(Responde a una imagen con ${usedPrefix + command} <texto>)*`)
    }

    try {
        let innerMessage = {}

        if (isMedia) {
            // Descargar el contenido multimedia
            const buffer = await (m.quoted || m).download()
            if (!buffer) return m.reply("❌ *Error al descargar el archivo multimedia.*")

            const mediaType = m.quoted?.mediaType || m.mediaType || ''
            
            let typeObj = {}
            if (/image/i.test(mediaType)) {
                typeObj = { image: buffer }
            } else if (/video/i.test(mediaType)) {
                typeObj = { video: buffer }
            } else {
                return m.reply("❌ *Solo se admiten imágenes, videos o texto plano.*")
            }

            // Subir a los servidores de WA usando prepareWAMessageMedia
            const mediaObj = await prepareWAMessageMedia(typeObj, { 
                upload: conn.waUploadToServer 
            })
            
            // Extraer el nodo y agregar el texto/contexto
            const type = Object.keys(mediaObj)[0] // 'imageMessage' o 'videoMessage'
            innerMessage[type] = {
                ...mediaObj[type],
                caption: hasText,
                contextInfo: {
                    isGroupStatus: true,
                    remoteJid: m.chat
                }
            }
        } else {
            // Mensaje de texto simple
            innerMessage = {
                extendedTextMessage: {
                    text: hasText,
                    contextInfo: {
                        isGroupStatus: true,
                        remoteJid: m.chat
                    }
                }
            }
        }

        // Creamos el payload del mensaje indicando que es un estado de grupo
        // Se encapsula en groupStatusMessageV2
        const content = {
            groupStatusMessageV2: {
                message: innerMessage
            }
        }

        // Generamos el mensaje formateado usando Baileys
        const msg = await generateWAMessageFromContent(m.chat, content, { 
            userJid: conn.user.id 
        })

        // Lo enviamos mediante relayMessage directamente al JID del grupo
        await conn.relayMessage(m.chat, msg.message, { 
            messageId: msg.key.id 
        })
        
        m.reply("✅ *Estado de grupo enviado exitosamente.*")
    } catch (e) {
        console.error(e)
        m.reply("❌ *Hubo un error al intentar subir el estado del grupo.*\n\nDetalles en consola.")
    }
}

handler.help = ['grupoestado <texto>', 'gstatus <texto>']
handler.tags = ['grupo']
handler.command = /^(grupoestado|gstatus|estadogrupo)$/i
handler.admin = true
handler.group = true

export default handler
