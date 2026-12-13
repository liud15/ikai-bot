import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { cleanOwnerJid, isSameUser, getUserDisplayName } from '../../src/lib/gacha-utils.js'
import { loadCachedJson } from '../../lib/static-data-cache.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CHARACTERS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json')

let handler = async (m, { conn }) => {
    const chat = global.db.data.chats[m.chat]
    if (!chat.gacha) chat.gacha = { claimed: {}, activeRolls: {} }
    if (!chat.gacha.claimed) chat.gacha.claimed = {}

    // Leer personajes
    let characters
    try {
        characters = loadCachedJson(CHARACTERS_PATH)
    } catch (e) {
        return m.reply('❌ Error al leer la base de datos de personajes.')
    }

    // Agrupar personajes por dueño y calcular valor total
    const haremData = {}
    for (const [charId, data] of Object.entries(chat.gacha.claimed)) {
        const ownerKey = cleanOwnerJid(data.owner)
        if (!ownerKey) continue
        if (!haremData[ownerKey]) {
            haremData[ownerKey] = { count: 0, totalValue: 0, rawJid: data.owner }
        }
        const char = characters.find(c => String(c.id) === charId)
        haremData[ownerKey].count++
        haremData[ownerKey].totalValue += parseInt(char?.value) || 0
    }

    if (Object.keys(haremData).length === 0) {
        return m.reply('📭 Nadie ha reclamado personajes en este grupo aún.\nUsa *#rw* para empezar.')
    }

    // Ordenar por valor total (mayor a menor)
    const sorted = Object.entries(haremData)
        .sort(([, a], [, b]) => b.totalValue - a.totalValue)
        .slice(0, 15)

    const medals = ['👑', '🥈', '🥉']

    let ranking = sorted.map(([userId, data], i) => {
        const name = getUserDisplayName(conn, data.rawJid)
        const medal = medals[i] || `${i + 1}.`
        return ` ⌲ *${medal} ${name}*\n` +
               `   ▸ 🎴 Personajes: ${data.count}\n` +
               `   ▸ 💰 Valor total: ${data.totalValue.toLocaleString()}`
    }).join('\n\n')

    const totalChars = Object.keys(chat.gacha.claimed).length
    const totalAvailable = characters.length

    let txt = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` 🌸 \`\`\`TOP HAREM\`\`\` 🌸\n\n` +
    ` ⌲ *Total reclamado:* ${totalChars}/${totalAvailable}\n\n` +
    `${ranking}\n\n` +
    `> ✧ Sigue coleccionando con #rw ✧\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    await conn.reply(m.chat, txt, m)
}

handler.help = ['topharem']
handler.tags = ['gacha']
handler.command = ['topharem', 'topwaifu', 'rankwaifu', 'rankharem']
handler.group = true

export default handler
