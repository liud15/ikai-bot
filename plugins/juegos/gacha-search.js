import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { searchCharacters, getUserDisplayName } from '../../src/lib/gacha-utils.js'
import { loadCachedJson } from '../../lib/static-data-cache.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CHARACTERS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json')

let handler = async (m, { conn, text }) => {
    if (!text || text.trim().length < 2) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🌸 \`\`\`BÚSQUEDA\`\`\` 🌸\n\n` +
        ` ⌲ *Uso:*\n` +
        `   ▸ \`#searchchar <nombre>\`\n` +
        ` ⌲ *Ejemplos:*\n` +
        `   ▸ \`#searchchar Mikasa\`\n` +
        `   ▸ \`#searchchar Zero Two\`\n\n` +
        `> ✧ Busca por nombre, apodo, anime/source o similitud (90%). ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    const query = text.trim()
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

    // Búsqueda con fuzzy matching (90% similitud)
    const results = searchCharacters(characters, query, 0.9, 10)

    if (results.length === 0) {
        return m.reply(`❌ No se encontraron personajes con "*${query}*".

💡 Intenta con otro nombre, apodo o anime.`)
    }

    let list = results.map((r, i) => {
        const c = r.char
        const claimed = chat.gacha.claimed[String(c.id)]
        let status = '🟢 Libre'
        if (claimed) {
            const ownerName = getUserDisplayName(conn, claimed.owner)
            status = `🔴 Reclamado por *${ownerName}*`
        }
        const hasImg = c.img && c.img.length > 0 ? '🖼️' : '❌'
        const fuzzyTag = r.method === 'fuzzy' ? ` 🔮${Math.round(r.similarity * 100)}%` : ''
        return ` ⌲ *${i + 1}. ${c.name} [ID:${c.id}]*${fuzzyTag}\n` +
               `   ▸ 📺 ${c.source} | ${c.gender === 'Mujer' ? '♀️' : c.gender === 'Hombre' ? '♂️' : '⚧️'} | 💰 ${c.value} | ${hasImg}\n` +
               `   ▸ ${status}`
    }).join('\n\n')

    let txt = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` 🌸 \`\`\`RESULTADOS BÚSQUEDA\`\`\` 🌸\n\n` +
    ` ⌲ *Búsqueda:* "${query}"\n` +
    ` ⌲ *Resultados:* ${results.length}\n\n` +
    `${list}\n\n` +
    `> ✧ Usa #charinfo <ID o nombre> para más detalles ✧\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    await conn.reply(m.chat, txt, m)
}

handler.help = ['searchchar <nombre>']
handler.tags = ['gacha']
handler.command = ['searchchar', 'buscarchar', 'searchwaifu', 'buscarwaifu', 'buscar']


handler.group = true

export default handler

handler.coin = 2;
