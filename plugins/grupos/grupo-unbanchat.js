// ╔═════════════════════════════════════════════════════════════╗
// ║              grupo-unbanchat.js (Comando bot)               ║
// ║  Activar o desactivar el bot por grupo o en todos los       ║
// ║  grupos en modo silencio total (sin avisos molestos).       ║
// ╚═════════════════════════════════════════════════════════════╝

let handler = async (m, { conn, args, usedPrefix, command, isAdmin, isOwner, isROwner }) => {
    const cmdLower = String(command || '').toLowerCase()
    const cleanArgs = (args || []).map(a => String(a || '').toLowerCase().trim()).filter(Boolean)

    const isGlobalArg = cleanArgs.some(a => ['all', 'global', 'todos', 'todo'].includes(a))
    const isGlobal = cmdLower === 'banchatall' || cmdLower === 'unbanchatall' || isGlobalArg
    // CRÍTICO Multi-SubBot: `isOwner` incluye `m.fromMe` de CUALQUIER SubBot conectado.
    // Solo `isROwner` (creador real) puede ver/cambiar el estado global; en grupo solo `isAdmin || isROwner`.
    const canToggleGlobal = Boolean(isROwner)
    const canToggleGroup = Boolean(isAdmin || isROwner)

    if (isGlobal && !canToggleGlobal) {
        return m.reply('《✧》 Solo el *Owner principal* puede activar o desactivar el bot en *todos los grupos*.')
    }
    if (!isGlobal && !m.isGroup) {
        return m.reply(`《✧》 Este comando funciona dentro de un grupo.${canToggleGlobal ? `\n> ✦ Si eres Owner puedes usar *${usedPrefix}bot off all* para todos los grupos.` : ''}`)
    }
    if (!isGlobal && !canToggleGroup) {
        return m.reply('《✧》 Solo los *administradores* del grupo pueden usar este comando.')
    }

    const botSettings = global.db.data.settings[conn.user?.jid || conn.user?.id || ''] || {}
    const namebot = botSettings.namebot || botSettings.botName || global.namebot || global.botname || 'IkaiBot'

    let action = cleanArgs.find(a => !['all', 'global', 'todos', 'todo'].includes(a)) || ''
    if (cmdLower === 'banchat' || cmdLower === 'banchatall') action = 'off'
    if (cmdLower === 'unbanchat' || cmdLower === 'unbanchatall') action = 'on'

    const isOffAction = ['off', 'desactivar', 'disable', '0'].includes(action)
    const isOnAction = ['on', 'activar', 'enable', '1'].includes(action)

    // ── Modo global: aplica a TODOS los grupos (Main + Sub-Bots) ───────────
    if (isGlobal) {
        global.db.data.settings = global.db.data.settings || {}
        if (!global.db.data.settings['__global__']) {
            global.db.data.settings['__global__'] = {}
        }
        const gSet = global.db.data.settings['__global__']
        const globalOff = Boolean(gSet.botOff)

        if (isOffAction) {
            if (globalOff) return m.reply(`《✧》 *${namebot}* ya estaba *desactivado* en todos los grupos.`)
            gSet.botOff = true
            gSet.botOffByROwner = true
            gSet.botOffBy = m.sender || ''
            gSet.botOffAt = Date.now()
            console.log(`[BotMute] GLOBAL OFF activado por ROwner ${m.sender} (${cmdLower})`)
            return m.reply(
                `《✧》 Has *Desactivado* a *${namebot}* en *todos los grupos*.\n\n` +
                `> ✐ *Estado Global ›* ✗ Desactivado (silencio total)\n` +
                `> ✦ No responderá avisos en ningún grupo.\n` +
                `> ✦ Para reactivar usa: *${usedPrefix}bot on all*`
            )
        }

        if (isOnAction) {
            if (!globalOff) return m.reply(`《✧》 *${namebot}* ya estaba *activado* globalmente.`)
            gSet.botOff = false
            gSet.botOffByROwner = false
            delete gSet.botOffBy
            delete gSet.botOffAt
            console.log(`[BotMute] GLOBAL ON activado por ROwner ${m.sender} (${cmdLower})`)
            return m.reply(
                `《✧》 Has *Activado* a *${namebot}* en *todos los grupos*.\n\n` +
                `> ✐ *Estado Global ›* ✓ Activado`
            )
        }

        return m.reply(
            `*✿ Estado Global de ${namebot} (｡•́‿•̀｡)*\n\n` +
            `✐ *Global ›* ${globalOff ? '✗ Desactivado (todos los grupos)' : '✓ Activado'}\n\n` +
            `✎ *Puedes cambiarlo con:*\n` +
            `> ● _Activar todos ›_ *${usedPrefix}bot on all*\n` +
            `> ● _Desactivar todos ›_ *${usedPrefix}bot off all*`
        )
    }

    // ── Modo por grupo (chat.isBanned) ─────────────────────────────────────
    let chat = global.db.data.chats[m.chat]
    if (!chat) {
        global.db.data.chats[m.chat] = {}
        chat = global.db.data.chats[m.chat]
    }

    const estado = chat.isBanned ? 1 : 0

    if (isOffAction) {
        if (estado) return m.reply(`《✧》 El bot *${namebot}* ya estaba *desactivado* en este grupo.`)
        chat.isBanned = true
        console.log(`[BotMute] Grupo ${m.chat} desactivado por ${m.sender} (ROwner=${Boolean(isROwner)}, Admin=${Boolean(isAdmin)}, cmd=${cmdLower})`)
        return m.reply(
            `《✧》 Has *Desactivado* a *${namebot}* en este grupo.\n\n` +
            `> ✐ *Actual ›* ✗ Desactivado (silencio total)\n` +
            `> ✦ Para volver a activarlo usa: *${usedPrefix}bot on*`
        )
    }

    if (isOnAction) {
        if (!estado) return m.reply(`《✧》 *${namebot}* ya estaba *activado* en este grupo.`)
        chat.isBanned = false
        console.log(`[BotMute] Grupo ${m.chat} activado por ${m.sender} (ROwner=${Boolean(isROwner)}, Admin=${Boolean(isAdmin)}, cmd=${cmdLower})`)
        return m.reply(
            `《✧》 Has *Activado* a *${namebot}* en este grupo.\n\n` +
            `> ✐ *Actual ›* ✓ Activado`
        )
    }

    const globalOff = Boolean(global.db.data.settings?.['__global__']?.botOff)
    return m.reply(
        `*✿ Estado de ${namebot} (｡•́‿•̀｡)*\n\n` +
        `✐ *En este grupo ›* ${estado ? '✗ Desactivado' : '✓ Activado'}\n` +
        (canToggleGlobal ? `✐ *Global (todos) ›* ${globalOff ? '✗ Desactivado' : '✓ Activado'}\n` : '') +
        `\n✎ *Puedes cambiarlo con:*\n` +
        `> ● _Activar ›_ *${usedPrefix}bot on*\n` +
        `> ● _Desactivar ›_ *${usedPrefix}bot off*` +
        (canToggleGlobal ? `\n> ● _Desactivar todos ›_ *${usedPrefix}bot off all*\n> ● _Activar todos ›_ *${usedPrefix}bot on all*` : '')
    )
}

handler.help    = ['bot on / off', 'bot on / off all', 'unbanchat', 'banchat']
handler.tags    = ['grupo']
handler.command = ['bot', 'unbanchat', 'banchat', 'banchatall', 'unbanchatall']

export default handler
