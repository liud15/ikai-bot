// Cooldown por grupo: 5 minutos entre cada uso del comando top/top10
const COOLDOWN_TOP = 5 * 60 * 1000 // 5 minutos
const _topCooldowns = new Map() // chatId → timestamp último uso

let handler = async (m, { conn, text, participants, command }) => {
    if (!text) return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🏆 *SISTEMA DE TOPS* 🏆\n\n` +
        ` ⌲ Debes ingresar el tema para el top.\n\n` +
        `   ▸ Ejemplo: *${command} gays*\n` +
        `   ▸ Ejemplo: *${command} millonarios*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )

    // ── Cooldown por grupo ──────────────────────────────────────────
    const now = Date.now()
    const lastUsed = _topCooldowns.get(m.chat) || 0
    const diff = now - lastUsed

    if (diff < COOLDOWN_TOP) {
        const remaining = COOLDOWN_TOP - diff
        const mins = Math.floor(remaining / 60000)
        const secs = Math.floor((remaining % 60000) / 1000)
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⏳ *TIEMPO DE ESPERA* ⏳\n\n` +
            ` ⌲ Este comando tiene cooldown de grupo.\n` +
            `   ▸ Esperen *${mins}m ${secs}s* para usarlo otra vez.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // Registrar uso
    _topCooldowns.set(m.chat, now)

    // GC: limpiar cooldowns antiguos cada cierto tiempo
    if (_topCooldowns.size > 500) {
        for (const [k, v] of _topCooldowns) {
            if (now - v > COOLDOWN_TOP) _topCooldowns.delete(k)
        }
    }

    let users = participants.map(u => conn.decodeJid(u.id))
    
    // Excluir al bot de la lista si es posible
    let botJid = conn.user.jid
    users = users.filter(u => u !== botJid)

    // Barajar aleatoriamente la lista de participantes
    let shuffled = users.sort(() => 0.5 - Math.random())
    
    // Seleccionar los primeros 10 o menos si el grupo es pequeño
    let topCount = Math.min(10, shuffled.length)
    let top = shuffled.slice(0, topCount)
    
    let txt = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
              ` 🏆 *TOP ${topCount} ${text.toUpperCase()}* 🏆\n\n`
    
    for (let i = 0; i < top.length; i++) {
        txt += ` ⌲ *${i + 1}.* @${top[i].split('@')[0]}\n`
    }
    
    txt += `\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    
    await conn.sendMessage(m.chat, { text: txt, mentions: top }, { quoted: m })
}

handler.help = ['top <texto>']
handler.tags = ['fun']
handler.command = ['top', 'top10']
handler.group = true

export default handler
