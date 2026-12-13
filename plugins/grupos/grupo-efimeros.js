import { setDisappearing, DISAPPEARING_DURATIONS } from '../../lib/baileys-features.js'

const handler = async (m, { conn, text, usedPrefix, command, isAdmin, isBotAdmin }) => {
    if (!m.isGroup) return m.reply('❌ Este comando solo funciona en grupos.')
    if (!isAdmin) return m.reply('❌ Solo los administradores pueden usar este comando.')
    if (!isBotAdmin) return m.reply('❌ El bot debe ser administrador para cambiar esta configuración.')

    const arg = (text || '').trim().toLowerCase()
    const validOptions = Object.keys(DISAPPEARING_DURATIONS)

    if (!arg || !validOptions.includes(arg)) {
        return m.reply(
            `⏱️ *Mensajes Efímeros*\n\n` +
            `Configura la duración de los mensajes temporales en este grupo.\n\n` +
            `▸ ${usedPrefix + command} 24h — Desaparecen en 24 horas\n` +
            `▸ ${usedPrefix + command} 7d — Desaparecen en 7 días\n` +
            `▸ ${usedPrefix + command} 90d — Desaparecen en 90 días\n` +
            `▸ ${usedPrefix + command} off — Desactivar mensajes efímeros`
        )
    }

    try {
        await setDisappearing(conn, m.chat, arg)

        const labels = {
            '24h': '24 horas',
            '7d': '7 días',
            '90d': '90 días',
            'off': 'desactivados'
        }

        await m.reply(
            arg === 'off'
                ? '✅ Mensajes efímeros *desactivados* en este grupo.'
                : `✅ Mensajes efímeros configurados a *${labels[arg]}* en este grupo.`
        )
    } catch (e) {
        console.error('[grupo-efimeros]', e)
        await m.reply(`❌ Error al configurar: ${e.message}`)
    }
}

handler.command = ['efimeros', 'efimero', 'disappearing', 'temporal']
handler.tags = ['group']
handler.help = ['efimeros 24h/7d/90d/off']
handler.group = true
handler.admin = true
handler.botAdmin = true

export default handler
