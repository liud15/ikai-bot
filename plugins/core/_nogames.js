// ╔══════════════════════════════════════════════════════════════════════════╗
// ║        _nogames.js (Comandos games, apuestas, gameslist)                ║
// ║  Activar o desactivar juegos y apuestas con estética de IkaiBot MD      ║
// ╚══════════════════════════════════════════════════════════════════════════╝

let handler = async (m, { conn, command, args, usedPrefix, isOwner, isAdmin }) => {
    if (!m.isGroup && !isOwner) {
        return m.reply('《✧》 Este comando solo funciona en grupos.')
    }

    if (!isAdmin && !isOwner) {
        return m.reply('《✧》 Solo los *administradores* del grupo pueden usar este comando.')
    }

    let chat = global.db.data.chats[m.chat]
    if (!chat) {
        global.db.data.chats[m.chat] = {}
        chat = global.db.data.chats[m.chat]
    }

    const cmd = command.toLowerCase()
    const arg = (args[0] || '').toLowerCase()
    const enable = arg === 'on' || arg === 'activar' || arg === 'enable' || arg === '1'
    const disable = arg === 'off' || arg === 'desactivar' || arg === 'disable' || arg === '0'

    // ── .gameslist | .estadojuegos — Muestra estado general ─────────────────
    if (cmd === 'gameslist' || cmd === 'gamesstatus' || cmd === 'estadojuegos') {
        return m.reply(
            `*✿ Estado del Sistema de Juegos (｡•́‿•̀｡)*\n\n` +
            `✐ *Juegos en general ›* ${chat.games === false ? '✗ Desactivados' : '✓ Activados'}\n` +
            `✐ *Juegos de apuesta ›* ${chat.apuestas === false ? '✗ Desactivadas' : '✓ Activadas'}\n\n` +
            `✎ *Puedes cambiarlos con:*\n` +
            `> ● _Todos los juegos ›_ *${usedPrefix}games on / off*\n` +
            `> ● _Solo apuestas ›_ *${usedPrefix}apuestas on / off*`
        )
    }

    // ── .games | .juegos ────────────────────────────────────────────────────
    if (cmd === 'games' || cmd === 'juegos') {
        const estado = chat.games === false ? 1 : 0 // 1 = Desactivado, 0 = Activado

        if (disable) {
            if (estado) return m.reply('《✧》 Los *Juegos* ya estaban *desactivados* en este grupo.')
            chat.games = false
            return m.reply(`《✧》 Has *Desactivado* los *Juegos* en este grupo.\n\n> ✐ *Actual ›* ✗ Desactivados\n> ✦ Para volver a activarlos usa:\n> » *${usedPrefix}games on*`)
        }

        if (enable) {
            if (!estado) return m.reply('《✧》 Los *Juegos* ya estaban *activados* en este grupo.')
            chat.games = true
            return m.reply(`《✧》 Has *Activado* los *Juegos* en este grupo.\n\n> ✐ *Actual ›* ✓ Activados`)
        }

        return m.reply(
            `*✿ Estado de Juegos (｡•́‿•̀｡)*\n\n` +
            `✐ *Actual ›* ${estado ? '✗ Desactivados' : '✓ Activados'}\n\n` +
            `✎ *Puedes cambiarlo con:*\n` +
            `> ● _Activar ›_ *${usedPrefix}games on*\n` +
            `> ● _Desactivar ›_ *${usedPrefix}games off*`
        )
    }

    // ── .apuestas | .betting | .gamble ──────────────────────────────────────
    if (cmd === 'apuestas' || cmd === 'betting' || cmd === 'gamble') {
        const estado = chat.apuestas === false ? 1 : 0 // 1 = Desactivada, 0 = Activada

        if (disable) {
            if (estado) return m.reply('《✧》 Las *Apuestas* ya estaban *desactivadas* en este grupo.')
            chat.apuestas = false
            return m.reply(`《✧》 Has *Desactivado* las *Apuestas* en este grupo.\n\n> ✐ *Actual ›* ✗ Desactivadas\n> ✦ Para volver a activarlas usa:\n> » *${usedPrefix}apuestas on*\n> ✦ Los juegos sin apuesta siguen disponibles.`)
        }

        if (enable) {
            if (!estado) return m.reply('《✧》 Las *Apuestas* ya estaban *activadas* en este grupo.')
            chat.apuestas = true
            return m.reply(`《✧》 Has *Activado* las *Apuestas* en este grupo.\n\n> ✐ *Actual ›* ✓ Activadas`)
        }

        return m.reply(
            `*✿ Estado de Apuestas (｡•́‿•̀｡)*\n\n` +
            `✐ *Actual ›* ${estado ? '✗ Desactivadas' : '✓ Activadas'}\n\n` +
            `✎ *Puedes cambiarlo con:*\n` +
            `> ● _Activar ›_ *${usedPrefix}apuestas on*\n` +
            `> ● _Desactivar ›_ *${usedPrefix}apuestas off*`
        )
    }
}

handler.help    = ['games <on|off>', 'apuestas <on|off>', 'gameslist']
handler.tags    = ['grupo']
handler.command = ['games', 'juegos', 'apuestas', 'betting', 'gamble', 'gameslist', 'gamesstatus', 'estadojuegos']
handler.group   = true
handler.admin   = true

export default handler
