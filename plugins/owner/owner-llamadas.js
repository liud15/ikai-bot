const handler = async (m, { conn, text, usedPrefix, command }) => {
    const db = global.db.data
    if (!db.settings) db.settings = {}

    const arg = (text || '').trim().toLowerCase()

    if (!arg || !['on', 'off', 'estado'].includes(arg)) {
        const current = db.settings.antiCall !== false ? '✅ Activado' : '❌ Desactivado'
        return m.reply(
            `📞 *Anti-Llamadas*\n\n` +
            `Estado actual: ${current}\n\n` +
            `> ▸ ${usedPrefix + command} on — Activar rechazo automático\n` +
            `> ▸ ${usedPrefix + command} off — Desactivar\n` +
            `> ▸ ${usedPrefix + command} estado — Ver estado actual`
        )
    }

    if (arg === 'estado') {
        const current = db.settings.antiCall !== false ? '✅ Activado' : '❌ Desactivado'
        return m.reply(`📞 Anti-Llamadas: ${current}`)
    }

    db.settings.antiCall = arg === 'on'
    await m.reply(
        arg === 'on'
            ? '✅ *Anti-Llamadas activado.*\nTodas las llamadas entrantes serán rechazadas automáticamente.'
            : '❌ *Anti-Llamadas desactivado.*\nLas llamadas ya no serán rechazadas.'
    )
}

handler.command = ['antillamadas', 'anticall', 'antillamada']
handler.tags = ['owner']
handler.help = ['antillamadas on/off']
handler.owner = true

export default handler
