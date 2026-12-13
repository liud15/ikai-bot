// ══════════════════════════════════════════════════════════════
//  RANKING DEL GRUPO — solo muestra miembros del grupo actual
//  Comandos: gtop | granking | grank | gleaderboard
//  Compatible con LID (Baileys v7)
//  Usa Rich Response Table (2 columnas + menciones nativas)
// ══════════════════════════════════════════════════════════════

import {
  CATEGORIES,
  parseRankingInput,
  resolveGroupContext,
  buildMemberLookup,
  collectRankedEntries,
  sendRichRankingTable
} from '../../lib/ranking-ui.js?v=2'

const DEFAULT_LIMIT = 10
const MAX_LIMIT = 30

// ══════════════════════════════════════════════════════════════
// 🎮 HANDLER
// ══════════════════════════════════════════════════════════════

let handler = async (m, { conn, text, usedPrefix, participants, groupMetadata }) => {
  const parsed = parseRankingInput(text, {
    defaultLimit: DEFAULT_LIMIT,
    maxLimit: MAX_LIMIT,
    defaultCoinsOnNumberOnly: false
  })

  if (parsed.action === 'help') {
    const list = Object.entries(CATEGORIES)
      .map(
        ([key, category]) =>
          `  • *${usedPrefix}gtop ${key}* — ${category.emoji} ${category.label}`
      )
      .join('\n')

    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 🏆 *RANKING DEL GRUPO* 🏆\n\n` +
      `${list}\n\n` +
      `> ✧ Ejemplo: *${usedPrefix}gtop coins* o *${usedPrefix}gtop coins 20* ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  if (parsed.action !== 'rank') {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *CATEGORÍA INVÁLIDA* ❌\n\n` +
      ` ⌲ Opciones: ${Object.keys(CATEGORIES).join(', ')}\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const { categoryKey, limit, mention } = parsed
  const category = CATEGORIES[categoryKey]
  const allUsers = global.db.data.users || {}

  const { activeParticipants, activeMeta } = await resolveGroupContext(
    conn,
    m.chat,
    participants,
    groupMetadata
  )
  const lidmap = global.db.data.lidmap || {}
  const lookup = buildMemberLookup(activeParticipants, lidmap, activeMeta)
  const entries = collectRankedEntries(allUsers, categoryKey, lookup, {
    onlyGroup: true,
    chatId: m.chat,
    allChats: global.db.data.chats
  })

  if (!entries.length) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 𓭲 *RANKING VACÍO* 𓭲\n\n` +
      ` ⌲ Ningún miembro de este grupo\n` +
      `    tiene datos en esta categoría.\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  await sendRichRankingTable(
    conn,
    m.chat,
    category,
    categoryKey,
    entries,
    m.sender,
    m,
    lookup,
    {
      limit,
      mention,
      scopeLabel: 'Ranking del Grupo',
      positionLabel: 'Tu posición en el grupo'
    }
  )
}

handler.help = [
  'gtop [xp|level|coins|diamantes|salud|banco|racha|comandos|carreras|apuestas|ganancias|mineros|ppt|crime|racha_ppt|banco_lim|gacha]'
]
handler.tags = ['economy']
handler.command = ['gtop', 'granking', 'grank', 'gleaderboard']
handler.group = true

export default handler
