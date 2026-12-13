import {
  CATEGORIES,
  parseRankingInput,
  resolveGroupContext,
  buildMemberLookup,
  collectRankedEntries,
  sendRichRankingTable
} from '../../lib/ranking-ui.js?v=2'

const DEFAULT_TOP_LIMIT = 10
const MAX_TOP_LIMIT = 50

export function parseRankingArgs(rawText) {
  const { action, categoryKey, limit, mention } = parseRankingInput(rawText, {
    defaultLimit: DEFAULT_TOP_LIMIT,
    maxLimit: MAX_TOP_LIMIT,
    defaultCoinsOnNumberOnly: true
  })
  return { action, categoryKey, limit, mention }
}

// ══════════════════════════════════════════════════════════════
// 🎮 HANDLER
// ══════════════════════════════════════════════════════════════

let handler = async (m, { conn, text, usedPrefix, participants, groupMetadata }) => {
  const parsed = parseRankingArgs(text)

  if (parsed.action === 'help') {
    const list = Object.entries(CATEGORIES)
      .map(
        ([key, category]) =>
          `  • *${usedPrefix}top ${key} [1-50]* — ${category.emoji} ${category.label}`
      )
      .join('\n')

    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 🏆 *RANKING GLOBAL* 🏆\n\n` +
      `${list}\n\n` +
      `> ✧ Ejemplos: *${usedPrefix}top coins* o *${usedPrefix}top coins 50* (máx. 50) ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  if (parsed.action !== 'rank') {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *CATEGORÍA INVÁLIDA* ❌\n\n` +
      ` ⌲ Opciones: ${Object.keys(CATEGORIES).join(', ')}\n` +
      ` ⌲ Ejemplo: *${usedPrefix}top coins 50*\n` +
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
    onlyGroup: false,
    chatId: m.chat,
    allChats: global.db.data.chats
  })

  if (!entries.length) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 𓭲 *RANKING VACÍO* 𓭲\n\n` +
      ` ⌲ No hay usuarios con datos\n` +
      `    en esta categoría todavía.\n` +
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
      scopeLabel: 'Ranking Global',
      positionLabel: 'Tu posición global'
    }
  )
}

handler.help = [
  'top <categoría> [1-50] (ej: top coins 50)'
]
handler.tags = ['economy']
handler.command = ['top', 'ranking', 'rank', 'leaderboard']
handler.group = true

export default handler
