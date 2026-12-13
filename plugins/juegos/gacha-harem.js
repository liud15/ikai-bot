import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { resolveJid } from '../../src/lib/family-utils.js'
import { isSameUser, getUserDisplayName } from '../../src/lib/gacha-utils.js'
import { loadCachedJson } from '../../lib/static-data-cache.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CHARACTERS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json')

const ITEMS_PER_PAGE = 10

let handler = async (m, { conn, args }) => {
    const chat = global.db.data.chats[m.chat]

    if (!chat.gacha) chat.gacha = { claimed: {}, activeRolls: {} }
    if (!chat.gacha.claimed) chat.gacha.claimed = {}

    // Auto-migrar owners LID → PN si hay lidmap disponible

    // Determinar de quién ver el harem
    const rawTargetUser = m.mentionedJid && m.mentionedJid[0] ? m.mentionedJid[0] : m.sender
    const resolvedUser = await resolveJid(rawTargetUser, m) || rawTargetUser
    const userName = getUserDisplayName(conn, rawTargetUser)

    const resolvedSender = await resolveJid(m.sender, m) || m.sender
    const isSelf = isSameUser(resolvedUser, resolvedSender)

    // Leer personajes
    let characters
    try {
        characters = loadCachedJson(CHARACTERS_PATH)
    } catch (e) {
        return m.reply('❌ Error al leer la base de datos de personajes.')
    }

    // Filtrar personajes del usuario en este grupo
    const userChars = []
    for (const [charId, data] of Object.entries(chat.gacha.claimed)) {
        if (isSameUser(data.owner, resolvedUser)) {
            const char = characters.find(c => String(c.id) === charId)
            if (char) {
                userChars.push({ ...char, claimData: data })
            }
        }
    }

    if (userChars.length === 0) {
        return m.reply(isSelf
            ? '📭 No tienes personajes en tu harem de este grupo.\nUsa *#rw* para hacer una tirada.'
            : `📭 *${userName}* no tiene personajes en su harem de este grupo.`)
    }

    // Paginación
    const page = parseInt(args[0]) || 1
    const totalPages = Math.ceil(userChars.length / ITEMS_PER_PAGE)
    const currentPage = Math.min(Math.max(1, page), totalPages)
    const start = (currentPage - 1) * ITEMS_PER_PAGE
    const pageChars = userChars.slice(start, start + ITEMS_PER_PAGE)

    // Calcular valor total
    const totalValue = userChars.reduce((sum, c) => sum + (parseInt(c.value) || 0), 0)

    // Encontrar favorito
    const favChar = userChars.find(c => c.claimData.fav)

    let list = pageChars.map((c, i) => {
        const idx = start + i + 1
        const fav = c.claimData.fav ? ' ⭐' : ''
        const msg = c.claimData.claimMsg ? ` 💬` : ''
        return ` ⌲ *${idx}. ${c.name}* [ID:${c.id}]${fav}${msg}\n` +
               `   ▸ ${c.source} (💰${c.value})`
    }).join('\n\n')

    let txt = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` 🌸 \`\`\`HAREM DE ${userName.toUpperCase()}\`\`\` 🌸\n\n` +
    ` ⌲ *📊 Personajes:* ${userChars.length}\n` +
    ` ⌲ *💰 Valor total:* ${totalValue.toLocaleString()}\n` +
    `${favChar ? ` ⌲ *⭐ Favorito:* ${favChar.name}\n` : ''}\n` +
    ` ─── *Página ${currentPage}/${totalPages}* ───\n\n` +
    `${list}\n\n` +
    `> ✧${totalPages > 1 ? ` Usa #harem ${currentPage < totalPages ? currentPage + 1 : 1} para ver más` : ' Tu colección de personajes.'} ✧\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    await conn.reply(m.chat, txt, m)
}

handler.help = ['harem [@usuario] [página]']
handler.tags = ['gacha']
handler.command = ['harem', 'myharem', 'coleccion']
handler.group = true

export default handler
