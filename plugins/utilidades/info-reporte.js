let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *REPORTE VACÍO* ⚠️\n\n ⌲ Por favor, ingrese el error que desea reportar.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
    if (text.length < 10) return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *REPORTE CORTO* ⚠️\n\n ⌲ Especifique bien el error.\n   ▸ Mínimo 10 caracteres.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
    if (text.length > 1000) return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *REPORTE LARGO* ⚠️\n\n ⌲ El reporte es demasiado largo.\n   ▸ Máximo 1000 caracteres.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)

    // ── Resolver número real (evitar que muestre el LID) ──────────
    let phoneNumber = m.sender.split('@')[0]

    // Si es un LID, intentar resolverlo al número real
    if (m.sender.endsWith('@lid')) {
        let resolved = null

        // 1. Buscar en lidmap de la base de datos
        const lidKey = m.sender.split('@')[0]
        const mapped = global.db?.data?.lidmap?.[lidKey] || global.db?.data?.lidmap?.[m.sender]
        if (mapped) {
            resolved = String(mapped).replace(/[^0-9]/g, '')
        }

        // 2. Buscar en Signal Repository de Baileys
        if (!resolved) {
            try {
                const mapping = conn?.signalRepository?.lidMapping
                if (mapping?.getPNForLID) {
                    const pn = await mapping.getPNForLID(m.sender)
                    if (pn) resolved = String(pn).replace(/[^0-9@]/g, '').split('@')[0]
                }
            } catch {}
        }

        // 3. Buscar en los participantes del grupo (si es grupo)
        if (!resolved && m.isGroup) {
            try {
                const meta = global.groupMetadataCache?.get(m.chat) ||
                             conn.chats?.[m.chat]?.metadata ||
                             await conn.groupMetadata(m.chat)
                const participant = meta?.participants?.find(p => {
                    const pJid = p.id || p.jid || ''
                    return pJid === m.sender ||
                           p.lid === m.sender ||
                           p.lidJid === m.sender
                })
                if (participant) {
                    // Usar el JID normal del participante si no es LID
                    const pId = participant.id || participant.jid || ''
                    if (pId && !pId.endsWith('@lid')) {
                        resolved = pId.split('@')[0]
                    }
                }
            } catch {}
        }

        if (resolved && resolved.length >= 7) {
            phoneNumber = resolved
        }
    }

    // Detectar contexto: grupo o privado
    const chatType = m.isGroup ? '👥 Grupo' : '👤 Privado'
    let groupName = ''
    if (m.isGroup) {
        try {
            const meta = global.groupMetadataCache?.get(m.chat) ||
                         conn.chats?.[m.chat]?.metadata
            groupName = meta?.subject || 'Desconocido'
        } catch { groupName = 'Desconocido' }
    }

    // Detectar tier del bot
    const isMainBot = conn === global.conn
    const botPhone = (conn.user?.id || '').split(':')[0]
    const premiumList = global.db?.data?.premiumSubbots || {}
    let botTier = '🌟 Principal'
    if (!isMainBot) {
        const isPrem = Object.keys(premiumList).some(pn => {
            const num = pn.replace(/[^0-9]/g, '')
            return num === botPhone || botPhone.endsWith(num) || num.endsWith(botPhone)
        })
        botTier = isPrem ? '⭐ Premium' : '🆓 Free'
    }

    const teks = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                 ` ✖️ *REPORTE DE ERROR* ✖️\n\n` +
                 ` ⌲ *Número:*\n   ▸ Wa.me/${phoneNumber}\n\n` +
                 ` ⌲ *Usuario:*\n   ▸ ${m.pushName || 'Anónimo'}\n\n` +
                 ` ⌲ *Desde:*\n   ▸ ${chatType}${groupName ? ` — ${groupName}` : ''}\n\n` +
                 ` ⌲ *Bot:*\n   ▸ ${botTier}\n\n` +
                 ` ⌲ *Mensaje:*\n   ▸ ${text}\n` +
                 `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    await conn.reply(`${suittag}@s.whatsapp.net`, m.quoted ? teks + '\n\n> 💬 *Citado:* ' + m.quoted.text : teks, m, { mentions: conn.parseMention(teks) })

    m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✅ *REPORTE ENVIADO* ✅\n\n` +
        ` ⌲ El reporte se envió a mi creador.\n` +
        `   ▸ Cualquier informe falso puede ocasionar baneo.\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
}
handler.help = ['reportar']
handler.tags = ['info']
handler.command = ['reporte', 'report', 'reportar', 'bug', 'error']

handler.group = true

export default handler