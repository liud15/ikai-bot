let handler = async (m, { conn, args, usedPrefix, command }) => {
    if (!args[0] && !m.mentionedJid?.[0] && !m.quoted) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 💎 \`\`\`RESET DIAMANTES\`\`\` 💎\n\n` +
        `> ⊹ *Uso:* \`${usedPrefix + command} <nombre | @tag | responder> [confirmar]\`\n` +
        `> ⊹ *Ejemplos:*\n` +
        `> ▸ \`${usedPrefix + command} @usuario\`\n` +
        `> ▸ \`${usedPrefix + command} Liu confirmar\`\n\n` +
        `> ˖⁺ _Restablece a 0 los diamantes de un usuario. ¡Solo owner y no se deshace!_ ⁺˖\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    // Detectar si "confirmar/confirm" está al final
    const lastArg = args[args.length - 1]?.toLowerCase()
    const hasConfirm = lastArg === 'confirmar' || lastArg === 'confirm'
    const inputArgs = hasConfirm ? args.slice(0, -1) : args
    
    // Si se mencionó o respondió a alguien, no necesitamos buscar por nombre, a menos que args tenga más cosas, 
    // pero para simplificar, sacamos el texto restante.
    // Ojo: Si hay mención, args incluye el tag.
    
    let targetJid = null
    let targetName = null

    if (m.mentionedJid && m.mentionedJid[0]) {
        targetJid = m.mentionedJid[0]
        let user = global.db.data.users[targetJid]
        targetName = user && user.name ? user.name : targetJid.split('@')[0]
    } else if (m.quoted && m.quoted.sender) {
        targetJid = m.quoted.sender
        let user = global.db.data.users[targetJid]
        targetName = user && user.name ? user.name : targetJid.split('@')[0]
    } else {
        const nameToSearch = inputArgs.join(' ').trim().toLowerCase()
        if (!nameToSearch) return m.reply(`❌ Debes especificar un usuario.`)
        
        for (let jid in global.db.data.users) {
            let user = global.db.data.users[jid]
            let phoneNum = String(jid).split('@')[0]
            
            let matchName = user && user.name && String(user.name).toLowerCase() === nameToSearch
            let matchPhone = phoneNum === nameToSearch
            
            if (matchName || matchPhone) {
                targetJid = jid
                targetName = user && user.name ? user.name : phoneNum
                break
            }
        }
    }

    if (!targetJid) {
        const nameToSearch = inputArgs.join(' ').trim()
        return m.reply(`❌ No se encontró ningún usuario con el nombre registrado o número "*${nameToSearch}*".\n\nAsegúrate de escribir el nombre exacto con el que se registró en el bot.`)
    }

    let user = global.db.data.users[targetJid]
    if (!user) {
        return m.reply(`❌ El usuario "*${targetName}*" no está en la base de datos.`)
    }

    let userDiamonds = Number.isFinite(user.diamond) ? user.diamond : 0

    if (userDiamonds === 0) {
        return m.reply(`⚠️ El usuario "*${targetName}*" ya tiene 0 diamantes.`)
    }

    let promptText = m.mentionedJid && m.mentionedJid[0] ? `@${targetJid.split('@')[0]}` : targetName

    if (!hasConfirm) {
        return m.reply(`⚠️ ¿Estás seguro de restablecer los diamantes de *${targetName}*?\n` +
        `💎 Diamantes actuales: *${userDiamonds}*\n\n` +
        `Escribe *${usedPrefix + command} ${promptText} confirmar* para confirmar.`)
    }

    // Restablecer diamantes
    user.diamond = 0

    await conn.reply(m.chat, `
*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`DIAMANTES RESETEADOS\`\`\`
> \n> ⊹ 👤 *Usuario:* ${targetName}
> ⊹ 📉 *Diamantes perdidos:* ${userDiamonds}
> \n> ⊹ Los diamantes de este usuario han
> ⊹ sido restablecidos a 0 exitosamente.
> \n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*
  `.trim(), m)
}

handler.help = ['resetdiamantes <nombre | @tag> confirmar']
handler.tags = ['owner']
handler.command = ['resetdiamantes', 'resetdiamond']
handler.owner = true // Solo el owner puede usarlo

export default handler
