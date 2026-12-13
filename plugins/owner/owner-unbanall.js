// ╔═════════════════════════════════════════════════════════════╗
// ║        owner-unbanall.js (Desbanear todos)                  ║
// ║  Desbanea a TODOS los usuarios baneados del bot             ║
// ╚═════════════════════════════════════════════════════════════╝

let handler = async (m, { conn, args, usedPrefix, command }) => {
    const users = global.db.data.users
    let count = 0
    const unbanned = []

    for (const [jid, user] of Object.entries(users)) {
        if (user.banned) {
            user.banned = false
            user.bannedReason = ''
            user.antispam = 0
            user.bannedAt = 0
            user.bannedUntil = 0
            count++
            unbanned.push(`  ▸ @${jid.split('@')[0]}`)
        }
    }

    if (count === 0) {
        return m.reply('✅ No hay usuarios baneados actualmente.')
    }

    const list = unbanned.length > 20
        ? unbanned.slice(0, 20).join('\n') + `\n  ... y ${unbanned.length - 20} más`
        : unbanned.join('\n')

    const mentions = unbanned.slice(0, 20)
        .map(line => line.match(/@(\d+)/)?.[1])
        .filter(Boolean)
        .map(n => n + '@s.whatsapp.net')

    await conn.reply(m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `✅ *DESBANEO MASIVO*\n\n` +
        `⌲ Usuarios desbaneados: *${count}*\n\n` +
        `${list}\n\n` +
        `> ✧ Todos pueden volver a usar comandos.\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m, { mentions }
    )
}

handler.help = ['unbanall']
handler.tags = ['owner']
handler.command = /^(unbanall|desbanearall|desbaneartodos)$/i
handler.rowner = true

export default handler
