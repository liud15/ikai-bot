// ╔═════════════════════════════════════════════════════════════╗
// ║           owner-bangroup.js (Vetar grupos)                  ║
// ║  El bot principal y todos los subbots se salen del grupo    ║
// ║  y nunca responderán en los grupos vetados.                 ║
// ╚═════════════════════════════════════════════════════════════╝

import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))
const BANNED_FILE = join(__dirname, '..', '..', 'banned-groups.json')

/**
 * Lee la lista de grupos vetados desde el archivo JSON.
 * @returns {string[]} Array de JIDs vetados
 */
function loadBannedGroups() {
    try {
        if (existsSync(BANNED_FILE)) {
            const data = JSON.parse(readFileSync(BANNED_FILE, 'utf-8'))
            return Array.isArray(data.groups) ? data.groups : []
        }
    } catch { /* archivo corrupto → empezar limpio */ }
    return []
}

/**
 * Guarda la lista de grupos vetados al archivo JSON.
 * @param {string[]} list
 */
function saveBannedGroups(list) {
    writeFileSync(BANNED_FILE, JSON.stringify({
        _comentario: 'Grupos vetados: el bot principal y subbots se salen automáticamente y no responden aquí.',
        groups: list
    }, null, 2), 'utf-8')
}

// ────────────────────── Asegura que global.bannedGroups exista ──────────────────────
if (!global.bannedGroups) {
    global.bannedGroups = new Set(loadBannedGroups())
}

// ────────────────────── Función auxiliar: sacar a TODOS los bots ──────────────────────
async function leaveAllBots(groupJid) {
    const allConns = [global.conn, ...(global.conns || [])].filter(c => {
        const rs = c?.ws?.socket?.readyState ?? c?.ws?.readyState
        return c?.user && rs === 1
    })

    const results = []

    for (const c of allConns) {
        try {
            await c.groupLeave(groupJid)
            const num = String(c.user?.jid || c.user?.id).split('@')[0].split(':')[0]
            results.push(`  ✓ @${num} salió del grupo`)
        } catch (e) {
            const num = String(c.user?.jid || c.user?.id).split('@')[0].split(':')[0]
            results.push(`  ✗ @${num} no pudo salir (${e.message || 'error'})`)
        }
    }
    return results
}

// ──────────────────────────── Comando principal ────────────────────────────
let handler = async (m, { conn, args, usedPrefix, command }) => {
    const sub = (args[0] || '').toLowerCase()

    // ── SIN ARGUMENTO → Mostrar la lista actual ──
    if (!sub || sub === 'list' || sub === 'lista') {
        const list = [...global.bannedGroups]
        if (list.length === 0) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🚫 \`\`\`GRUPOS VETADOS\`\`\` 🚫\n\n` +
                `> ✧ No hay grupos vetados actualmente.\n` +
                `> ✧ Usa: *${usedPrefix}${command} add <JID>*\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        let texto = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n`
        texto += ` 🚫 \`\`\`GRUPOS VETADOS\`\`\` 🚫\n\n`
        for (let i = 0; i < list.length; i++) {
            texto += ` ⌲ *${i + 1}.* ${list[i]}\n`
        }
        texto += `\n> ✧ Total: *${list.length}* grupo(s) vetado(s)\n`
        texto += `> ✧ *${usedPrefix}${command} add <JID>* — Agregar\n`
        texto += `> ✧ *${usedPrefix}${command} del <JID>* — Quitar\n`
        texto += `> ✧ *${usedPrefix}${command} leave <JID>* — Sacar bots ya\n`
        texto += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        return m.reply(texto)
    }

    // ── ADD: Agregar grupo a la lista ──
    if (sub === 'add' || sub === 'agregar') {
        let groupJid = args[1]

        // Si no se pasa JID y el mensaje está en un grupo, usar el grupo actual
        if (!groupJid && m.isGroup) {
            groupJid = m.chat
        }

        if (!groupJid || !groupJid.endsWith('@g.us')) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🚫 \`\`\`USO INCORRECTO\`\`\` 🚫\n\n` +
                ` ⌲ *Uso:* ${usedPrefix}${command} add <JID>\n` +
                `   ▸ Ejemplo: *${usedPrefix}${command} add 120363427959433285@g.us*\n\n` +
                `> ✧ También puedes usarlo dentro del grupo sin poner JID.\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        if (global.bannedGroups.has(groupJid)) {
            return m.reply(`> ✧ El grupo *${groupJid}* ya está en la lista de vetados.`)
        }

        global.bannedGroups.add(groupJid)
        saveBannedGroups([...global.bannedGroups])

        // Intentar sacar a todos los bots del grupo inmediatamente
        const results = await leaveAllBots(groupJid)
        const mentions = results.join('\n').match(/@\d+/g) || []
        const mentionJids = mentions.map(v => v.replace('@', '') + '@s.whatsapp.net')

        return conn.reply(m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🚫 \`\`\`GRUPO VETADO\`\`\` 🚫\n\n` +
            ` ⌲ *Grupo:* ${groupJid}\n` +
            ` ⌲ *Estado:* ✓ Agregado a la lista negra\n\n` +
            ` ⌲ *Resultados de salida:*\n${results.join('\n')}\n\n` +
            `> ✧ Ningún bot responderá en ese grupo nunca más.\n` +
            `> ✧ Para quitar: *${usedPrefix}${command} del ${groupJid}*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m, { mentions: mentionJids }
        )
    }

    // ── DEL / REMOVE: Quitar grupo de la lista ──
    if (sub === 'del' || sub === 'remove' || sub === 'quitar') {
        let groupJid = args[1]

        if (!groupJid && m.isGroup) {
            groupJid = m.chat
        }

        if (!groupJid || !groupJid.endsWith('@g.us')) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🚫 \`\`\`USO INCORRECTO\`\`\` 🚫\n\n` +
                ` ⌲ *Uso:* ${usedPrefix}${command} del <JID>\n` +
                `   ▸ Ejemplo: *${usedPrefix}${command} del 120363427959433285@g.us*\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        if (!global.bannedGroups.has(groupJid)) {
            return m.reply(`> ✧ El grupo *${groupJid}* no está en la lista de vetados.`)
        }

        global.bannedGroups.delete(groupJid)
        saveBannedGroups([...global.bannedGroups])

        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ✅ \`\`\`GRUPO DESVETADO\`\`\` ✅\n\n` +
            ` ⌲ *Grupo:* ${groupJid}\n` +
            ` ⌲ *Estado:* ✓ Removido de la lista negra\n\n` +
            `> ✧ Los bots podrán volver a responder allí.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // ── LEAVE: Forzar salida de todos los bots de un grupo sin añadirlo a la lista ──
    if (sub === 'leave' || sub === 'salir') {
        let groupJid = args[1]

        if (!groupJid && m.isGroup) {
            groupJid = m.chat
        }

        if (!groupJid || !groupJid.endsWith('@g.us')) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🚫 \`\`\`USO INCORRECTO\`\`\` 🚫\n\n` +
                ` ⌲ *Uso:* ${usedPrefix}${command} leave <JID>\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        const results = await leaveAllBots(groupJid)
        const mentions = results.join('\n').match(/@\d+/g) || []
        const mentionJids = mentions.map(v => v.replace('@', '') + '@s.whatsapp.net')

        return conn.reply(m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🚪 \`\`\`SALIDA FORZADA\`\`\` 🚪\n\n` +
            ` ⌲ *Grupo:* ${groupJid}\n\n` +
            ` ⌲ *Resultados:*\n${results.join('\n')}\n\n` +
            `> ✧ Para vetarlo permanentemente: *${usedPrefix}${command} add ${groupJid}*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m, { mentions: mentionJids }
        )
    }

    // ── Subcomando no reconocido ──
    return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🚫 \`\`\`VETAR GRUPOS\`\`\` 🚫\n\n` +
        ` ⌲ *Subcomandos:*\n` +
        `   ▸ *${usedPrefix}${command} list* — Ver grupos vetados\n` +
        `   ▸ *${usedPrefix}${command} add <JID>* — Vetar grupo\n` +
        `   ▸ *${usedPrefix}${command} del <JID>* — Desvetar grupo\n` +
        `   ▸ *${usedPrefix}${command} leave <JID>* — Solo salir (sin vetar)\n\n` +
        `> ✧ Al vetar, el bot principal y todos los subbots se salen\n` +
        `> ✧ automáticamente y nunca responderán allí.\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
}

handler.help = ['bangroup add/del/list/leave <JID>']
handler.tags = ['owner']
handler.command = ['bangroup', 'vetargrupo', 'bannedgroups', 'grupoban']
handler.rowner = true

// ────────────────────── BEFORE: Interceptar TODOS los mensajes ──────────────────────
// Si el mensaje viene de un grupo vetado, el bot se sale y no procesa nada.

// Cooldown: evita que el bot intente salir del mismo grupo repetidamente
const _leaveCooldown = new Map()
const COOLDOWN_MS = 60_000 // 60 segundos entre intentos por grupo

handler.before = async function (m, { conn }) {
    // Solo interceptar si es un grupo
    if (!m.isGroup) return false

    // ═══ IMPORTANTE: Ignorar stubs del sistema (GROUP_PARTICIPANT_REMOVE, etc.) ═══
    // Estos eventos se generan cuando alguien sale/es removido del grupo.
    // Si no los ignoramos, se crea un bucle infinito:
    //   bot sale → stub REMOVE → before se dispara → intenta salir de nuevo → ...
    if (m.messageStubType) return false

    // Ignorar mensajes sin contenido real (ecos de protocolo, reacciones, etc.)
    if (!m.text && !m.message?.imageMessage && !m.message?.videoMessage &&
        !m.message?.documentMessage && !m.message?.audioMessage &&
        !m.message?.stickerMessage && !m.message?.contactMessage &&
        !m.message?.locationMessage && !m.message?.pollCreationMessage) {
        return false
    }

    if (!global.bannedGroups || global.bannedGroups.size === 0) return false

    // Cargar la lista si no existe en memoria (por si se reinició)
    if (!(global.bannedGroups instanceof Set)) {
        global.bannedGroups = new Set(loadBannedGroups())
    }

    if (!global.bannedGroups.has(m.chat)) return false

    // ═══ Este grupo está vetado ═══

    // Verificar cooldown para no intentar salir repetidamente
    const cooldownKey = `${conn.user?.jid || conn.user?.id}_${m.chat}`
    const lastAttempt = _leaveCooldown.get(cooldownKey) || 0
    const now = Date.now()

    if (now - lastAttempt < COOLDOWN_MS) {
        // Ya intentamos salir recientemente, solo bloquear el procesamiento
        return true
    }

    _leaveCooldown.set(cooldownKey, now)

    // Intentar salir silenciosamente
    try {
        await conn.groupLeave(m.chat)
    } catch {
        // Puede que ya no estemos en el grupo, ignorar
    }

    // Retornar true para que el handler detenga el procesamiento de
    // cualquier otro plugin para este mensaje
    return true
}

export default handler
