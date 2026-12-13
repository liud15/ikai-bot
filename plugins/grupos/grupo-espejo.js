/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                      grupo-espejo.js                             ║
 * ║  Demostración de Mensajes Polimórficos / Camaleónicos en Grupo   ║
 * ║  Envía un ÚNICO mensaje al grupo (con el mismo messageId), pero   ║
 * ║  CADA PARTICIPANTE VE SU PROPIA FOTO DE PERFIL en su pantalla.   ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import fetch from 'node-fetch'
import { sendPolymorphicGhost } from '../../lib/ghost.js'

const DEFAULT_AVATAR = 'https://files.catbox.moe/xr2m6u.jpg'

var handler = async (m, { conn, participants, usedPrefix, command, isBotAdmin }) => {
    // ── 1. Determinar participantes destinatarios ──────────────────────
    const mentioned = m.mentionedJid?.filter(j => j !== conn.user.jid) || []
    const allMembers = participants.map(p => conn.decodeJid(p.id)).filter(j => j !== conn.user.jid)

    let targetUsers = []

    if (mentioned.length > 0) {
        // Si mencionó a usuarios específicos, incluirlos a ellos + el emisor
        targetUsers = [...new Set([...mentioned, m.sender])]
    } else {
        // Si no mencionó a nadie, incluir al emisor + hasta 5 miembros del grupo para la prueba
        const otherMembers = allMembers.filter(j => j !== m.sender)
        const sampleMembers = otherMembers.slice(0, 5)
        targetUsers = [m.sender, ...sampleMembers]
    }

    if (targetUsers.length === 0) {
        return m.reply('❌ No se encontraron participantes válidos en el grupo.')
    }

    // Confirmación inicial
    await m.react('⏳')

    // ── 2. Preparar el contenido personalizado por participante ─────────
    const variations = []

    for (const userJid of targetUsers) {
        const cleanNumber = userJid.split('@')[0].split(':')[0]
        const userName = conn.getName(userJid) || `@${cleanNumber}`

        // Obtener la foto de perfil del participante
        let ppUrl = null
        try {
            ppUrl = await conn.profilePictureUrl(userJid, 'image')
        } catch {
            ppUrl = DEFAULT_AVATAR
        }

        // Descargar el buffer de la foto
        let imageBuffer = null
        try {
            const res = await fetch(ppUrl || DEFAULT_AVATAR)
            if (res.ok) {
                imageBuffer = await res.buffer()
            }
        } catch (e) {
            console.warn(`[Espejo] Error descargando foto de ${userJid}:`, e.message)
        }

        const caption =
            `*₊˚ ✧ ‿︵‿୨ 🪞 ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🪞 \`\`\`ESPEJO POLIMÓRFICO\`\`\` 🪞\n\n` +
            ` ⌲ *Hola:* ${userName}\n` +
            ` ⌲ *Tu JID:* @${cleanNumber}\n` +
            ` ⌲ *Reflejo:* Esta es *TU* foto de perfil.\n\n` +
            `> ✧ Mismo mensaje en el grupo, pero cada persona ve su propia foto ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ 🪞 ୧‿︵‿ ✧ ˚₊*`

        variations.push({
            targets: [userJid],
            content: imageBuffer ? {
                image: imageBuffer,
                caption,
                mentions: [userJid]
            } : {
                text: caption,
                mentions: [userJid]
            }
        })
    }

    // ── 3. Enviar el mensaje polimórfico unificado ──────────────────────
    try {
        const result = await sendPolymorphicGhost(conn, m.chat, variations)

        // Reacción de éxito
        await m.react('🪞')

        // Si el bot es admin, borrar el comando invocador para máxima sorpresa
        if (isBotAdmin) {
            try {
                await conn.sendMessage(m.chat, { delete: m.key })
            } catch {}
        }

        console.log(`[Espejo] Mensaje polimórfico enviado con éxito. ID: ${result.messageId}, Variaciones: ${result.variationsSent}`)

    } catch (err) {
        console.error('[Espejo] Error enviando mensaje polimórfico:', err)
        m.reply(`❌ Error al ejecutar el espejo polimórfico: ${err.message || err}`)
    }
}

handler.help = ['espejo', 'camaleon', 'mirror']
handler.tags = ['grupo', 'owner']
handler.command = ['espejo', 'camaleon', 'mirror', 'chameleon']
handler.group = true
handler.owner = true
handler.admin = false

export default handler
