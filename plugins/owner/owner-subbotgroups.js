function jidToPhone(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
}

let handler = async (m, { conn, args, usedPrefix, command }) => {
    // Check if there are active subbots
    if (!global.conns || global.conns.length === 0) {
        return m.reply('No hay subbots activos en este momento.')
    }

    await m.reply('⏳ Obteniendo información de los grupos de todos los subbots...')

    let msg = `*👥 GRUPOS DE SUBBOTS 👥*\n\n`
    let totalGroups = 0
    let activeSubbots = 0

    // Iterate through all active connections
    for (let i = 0; i < global.conns.length; i++) {
        let subbot = global.conns[i]
        
        // Ensure the subbot socket is active
        if (!subbot || !subbot.user || !subbot.ws || subbot.ws.socket.readyState !== 1) continue
        
        activeSubbots++
        let subbotJid = subbot._sessionJid || subbot.user.jid || subbot.user.id
        let subbotNum = jidToPhone(subbotJid)
        
        try {
            // Fetch all participating groups
            let groups = await subbot.groupFetchAllParticipating()
            let groupArray = Object.values(groups)
            totalGroups += groupArray.length
            
            msg += `🤖 *Subbot:* @${subbotNum}\n`
            msg += `📊 *Cantidad de grupos:* ${groupArray.length}\n`
            
            if (groupArray.length > 0) {
                // List the first 15 groups to avoid making the message excessively long
                let limit = Math.min(groupArray.length, 15)
                for (let j = 0; j < limit; j++) {
                    msg += `  - ${groupArray[j].subject}\n`
                }
                if (groupArray.length > 15) {
                    msg += `  ... y ${groupArray.length - 15} grupos más.\n`
                }
            }
            msg += `\n`
            // FIX: pausa anti rate-limit entre cada sub-bot
            if (i < global.conns.length - 1) await new Promise(r => setTimeout(r, 5000))
        } catch (e) {
            msg += `🤖 *Subbot:* @${subbotNum}\n⚠️ (Error al obtener sus grupos)\n\n`
        }
    }
    
    if (activeSubbots === 0) {
        return m.reply('No hay subbots conectados de forma activa.')
    }
    
    msg += `*📊 TOTAL:* ${activeSubbots} Subbot(s) en ${totalGroups} Grupos en total.`

    // Send the message parsing mentions properly
    let mentions = msg.match(/@\d+/g) || []
    mentions = mentions.map(v => v.replace('@', '') + '@s.whatsapp.net')
    
    await conn.reply(m.chat, msg, m, { mentions })
}

handler.command = ['subbotgroups', 'grupossubbots', 'subbotsgrupos', 'botsgrupos']
handler.rowner = true // Solo para el owner

export default handler
