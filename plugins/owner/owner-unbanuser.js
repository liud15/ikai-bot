let handler = async (m, { conn, text, command, usedPrefix }) => {
    let who
    // Extraer el usuario a desbanear (por mención, respondiendo a un mensaje o escribiendo el número)
    if (m.isGroup) {
        who = m.mentionedJid[0] ? m.mentionedJid[0] : m.quoted ? m.quoted.sender : text ? text.replace(/[^0-9]/g, '') + '@s.whatsapp.net' : false
    } else {
        who = text ? text.replace(/[^0-9]/g, '') + '@s.whatsapp.net' : m.chat
    }

    if (!who) return m.reply(`⚠️ Etiqueta a un usuario, responde a su mensaje o escribe su número para desbanearlo.\n\n*Ejemplo:*\n${usedPrefix + command} @usuario`)

    let users = global.db.data.users

    // Verificar si el usuario existe en la base de datos
    if (!users[who]) return m.reply(`❌ Este usuario no está registrado en la base de datos del bot.`)

    // Desbanear
    users[who].banned = false
    users[who].bannedReason = ''
    users[who].antispam = 0 
    
    m.reply(`✅ *ÉXITO*\n\nEl usuario ha sido desbaneado correctamente.\nYa puede volver a usar los comandos del bot.`)
}

handler.help = ['unbanuser @user']
handler.tags = ['owner']
handler.command = /^unbanuser|desbanear$/i
handler.rowner = true // Solo el owner principal puede usarlo (puedes cambiar a handler.admin = true si quieres que admins lo usen)

export default handler
