import { areJidsSameUser } from 'baileys'

/**
 * Anti-Subbots: Impide que ciertos subbots operen en grupos donde
 * está el bot principal.
 * 
 * El OWNER controla qué subbots tienen la restricción activa
 * mediante: .antisubbot add/del/list <número>
 * 
 * Los subbots restringidos se salen automáticamente de grupos
 * donde está el bot principal.
 */

// ── handler.before: revisa en cada mensaje ────────────────────────
let handler = m => m
handler.before = async function (m, { participants, conn }) {
    if (!m.isGroup) return
    
    const chat = global.db.data.chats[m.chat]
    if (!chat?.antiBot2) return

    // Solo aplica a subbots, no al bot principal
    const mainBotJid = global.conn?.user?.jid || global.conn?.user?.id
    if (!mainBotJid) return
    if (areJidsSameUser(mainBotJid, conn.user?.jid || conn.user?.id)) return

    // Verificar si ESTE subbot está en la lista de restringidos
    const subbotNum = (conn.user?.id || '').split(':')[0]
    const restrictedList = global.db.data.restrictedSubbots || {}
    const isRestricted = Object.keys(restrictedList).some(num => 
        num === subbotNum || subbotNum.endsWith(num) || num.endsWith(subbotNum)
    )

    // Si no está en la lista de restringidos, puede operar normalmente
    if (!isRestricted) return

    // Verificar si el bot principal está en este grupo
    const isBotPresent = participants.some(p => areJidsSameUser(mainBotJid, p.id))
    if (!isBotPresent) return

    // El subbot está restringido Y el bot principal está aquí → salir
    setTimeout(async () => {
        try {
            await conn.reply(
                m.chat,
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ⚠️ *ANTI-SUBBOT ACTIVO* ⚠️\n\n` +
                ` ⌲ Este sub-bot tiene restricción activa.\n` +
                `   ▸ No puede operar en grupos donde\n` +
                `   ▸ está el bot principal.\n\n` +
                ` ˖⁺ _Saliendo del grupo..._ ⁺˖\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                m
            )
            await conn.groupLeave(m.chat)
        } catch (e) {
            console.error('[AntiSubbot] Error al salir del grupo:', e.message)
        }
    }, 5000)
}

// ── Comando: .antisubbot add/del/list ─────────────────────────────
handler.handler = async (m, { conn, args, usedPrefix, command }) => {
    const sub = (args[0] || '').toLowerCase()
    const number = (args[1] || '').replace(/[^0-9]/g, '')

    global.db.data.restrictedSubbots = global.db.data.restrictedSubbots || {}
    const list = global.db.data.restrictedSubbots

    if (sub === 'add') {
        if (!number) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ⚠️ *FALTA NÚMERO* ⚠️\n\n` +
                ` ⌲ Uso: ${usedPrefix}${command} add <número>\n` +
                `   ▸ Ejemplo: ${usedPrefix}${command} add 51987654321\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }
        list[number] = { addedAt: Date.now(), addedBy: m.sender }
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ✅ *SUBBOT RESTRINGIDO* ✅\n\n` +
            ` ⌲ Número: *+${number}*\n` +
            `   ▸ No podrá operar en grupos donde\n` +
            `   ▸ esté el bot principal.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    if (sub === 'del' || sub === 'remove' || sub === 'quitar') {
        if (!number) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ⚠️ *FALTA NÚMERO* ⚠️\n\n` +
                ` ⌲ Uso: ${usedPrefix}${command} del <número>\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }
        const found = Object.keys(list).find(n => 
            n === number || n.endsWith(number) || number.endsWith(n)
        )
        if (found) {
            delete list[found]
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ✅ *RESTRICCIÓN ELIMINADA* ✅\n\n` +
                ` ⌲ Número: *+${found}*\n` +
                `   ▸ Ahora puede operar normalmente.\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *NO ENCONTRADO* ❌\n\n` +
            ` ⌲ El número *+${number}* no está en la lista.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    if (sub === 'list' || sub === 'lista') {
        const entries = Object.keys(list)
        if (entries.length === 0) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 📋 *SUBBOTS RESTRINGIDOS* 📋\n\n` +
                ` ⌲ No hay subbots restringidos.\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }
        const lines = entries.map((n, i) => `   ${i + 1}. +${n}`).join('\n')
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 📋 *SUBBOTS RESTRINGIDOS* 📋\n\n` +
            `${lines}\n\n` +
            ` ⌲ Total: *${entries.length}* subbot(s)\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // Menú de ayuda
    m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🛡️ *ANTI-SUBBOTS* 🛡️\n\n` +
        ` ⌲ Controla qué subbots no pueden\n` +
        `   operar en grupos del bot principal.\n\n` +
        ` ◈ *OPCIONES*\n` +
        `   ▸ ${usedPrefix}${command} add <número>\n` +
        `   ▸ ${usedPrefix}${command} del <número>\n` +
        `   ▸ ${usedPrefix}${command} list\n\n` +
        ` ˖⁺ _Ejemplo: ${usedPrefix}${command} add 51987654321_ ⁺˖\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
}
handler.help = ['antisubbot']
handler.tags = ['owner']
handler.command = ['antisubbot', 'antisubbots']
handler.rowner = true

export default handler
