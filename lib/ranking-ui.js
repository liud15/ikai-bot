// ══════════════════════════════════════════════════════════════
//  UTILIDADES COMPARTIDAS DE RANKING (GLOBAL Y GRUPO)
//  Categorías, formateo numérico, resolución LID/PN y envío
//  de Rich Response Tables de 2 columnas con menciones nativas.
// ══════════════════════════════════════════════════════════════

import { proto } from './simple.js'

const numberFormatter = new Intl.NumberFormat('es-ES')

// Escala de sufijos para cantidades grandes.
// Nomenclatura: mil (10³), M (10⁶), mil M (10⁹), B (10¹²),
//               mil B (10¹⁵), T (10¹⁸), mil T (10²¹), Q (10²⁴), mil Q (10²⁷)
const _SCALES = [
  [1e27, 'mil Q'],
  [1e24, 'Q'],
  [1e21, 'mil T'],
  [1e18, 'T'],
  [1e15, 'mil B'],
  [1e12, 'B'],
  [1e9,  'mil M'],
  [1e6,  'M'],
  [1e3,  'mil']
]

export const MEDALS = ['🥇', '🥈', '🥉']
export const CLEAN_FLAGS = new Set(['clean', 'normal', 'limpio', 'sinmencion'])

export function formatNumber(value) {
  const num = Number(value) || 0
  const abs = Math.abs(num)
  for (const [divisor, suffix] of _SCALES) {
    if (abs >= divisor) {
      const formatted = (num / divisor).toFixed(1).replace(/\.0$/, '')
      return `${formatted} ${suffix}`
    }
  }
  return numberFormatter.format(num)
}

export const CATEGORIES = {
  xp: {
    label: 'TOP EXPERIENCIA',
    emoji: '✨',
    col: 'XP',
    key: (u) => Number(u.exp || 0),
    fmt: (v) => formatNumber(v)
  },
  level: {
    label: 'TOP NIVELES',
    emoji: '📊',
    col: 'Nivel',
    key: (u) => Number(u.level || 0),
    fmt: (v) => `Nv. ${formatNumber(v)}`
  },
  coins: {
    label: 'TOP MILLONARIOS',
    emoji: '🪙',
    col: 'Coins',
    key: (u) => Number(u.coin || u.money || 0) + Number(u.bank || 0),
    fmt: (v) => formatNumber(v)
  },
  diamantes: {
    label: 'TOP DIAMANTES',
    emoji: '💎',
    col: 'Diamantes',
    key: (u) => Number(u.diamond || u.limit || 0),
    fmt: (v) => formatNumber(v)
  },
  salud: {
    label: 'TOP SALUD',
    emoji: '❤️',
    col: 'Salud',
    key: (u) => Number(u.health || 0),
    fmt: (v) => `${formatNumber(v)}/1000`
  },
  banco: {
    label: 'TOP BANQUEROS',
    emoji: '🏦',
    col: 'En Banco',
    key: (u) => Number(u.bank || 0),
    fmt: (v) => formatNumber(v)
  },
  racha: {
    label: 'TOP RACHA DIARIA',
    emoji: '🔥',
    col: 'Racha',
    key: (u) => Number(u.dailyStreak || 0),
    fmt: (v) => `${formatNumber(v)} días`
  },
  comandos: {
    label: 'TOP ACTIVOS',
    emoji: '⌨️',
    col: 'Comandos',
    key: (u) => Number(u.commands || 0),
    fmt: (v) => formatNumber(v)
  },
  carreras: {
    label: 'TOP PILOTOS',
    emoji: '🏎️',
    col: 'Victorias',
    key: (u) => Number((u.carrera || {}).victorias || 0),
    fmt: (v) => formatNumber(v)
  },
  apuestas: {
    label: 'TOP APOSTADORES',
    emoji: '🎰',
    col: 'Partidas',
    key: (u) => {
      const slots = Number((u.slots || {}).juegos || 0)
      const ruleta = Number((u.ruleta || {}).juegos || 0)
      const dados = Number((u.dados || {}).juegos || 0)
      const carrera = Number((u.carrera || {}).juegos || 0)
      return slots + ruleta + dados + carrera
    },
    fmt: (v) => formatNumber(v)
  },
  ganancias: {
    label: 'TOP GANANCIAS',
    emoji: '💰',
    col: 'Ganancias',
    key: (u) => {
      const slots = Number((u.slots || {}).gananciasTotal || 0)
      const ruleta = Number((u.ruleta || {}).gananciasTotal || 0)
      const dados = Number((u.dados || {}).gananciasTotal || 0)
      const carrera = Number((u.carrera || {}).gananciasTotal || 0)
      return slots + ruleta + dados + carrera
    },
    fmt: (v) => formatNumber(v)
  },
  mineros: {
    label: 'TOP MINEROS',
    emoji: '⛏️',
    col: 'Minerales',
    key: (u) => {
      const inventory = u.inventory || {}
      return Object.values(inventory).reduce(
        (total, amount) => total + Number(amount || 0),
        0
      )
    },
    fmt: (v) => formatNumber(v)
  },
  ppt: {
    label: 'TOP PPT',
    emoji: '✊',
    col: 'Victorias PPT',
    key: (u) => Number(u._pptWins || 0),
    fmt: (v) => formatNumber(v)
  },
  crime: {
    label: 'TOP CRIMINALES',
    emoji: '🔫',
    col: 'Crímenes',
    key: (u) => Number(u.crime || 0),
    fmt: (v) => formatNumber(v)
  },
  racha_ppt: {
    label: 'TOP RACHA PPT',
    emoji: '🏅',
    col: 'Racha PPT',
    key: (u) => Number(u._pptBestStreak || 0),
    fmt: (v) => `${formatNumber(v)} seguidas`
  },
  banco_lim: {
    label: 'TOP LÍMITE BANCO',
    emoji: '🏧',
    col: 'Límite',
    key: (u) => Number(u.bankLimit || 0),
    fmt: (v) => formatNumber(v)
  },
  gacha: {
    label: 'TOP GACHA',
    emoji: '🎴',
    col: 'Personajes',
    key: (u) => Number(u?._gachaCount || 0),
    fmt: (v) => formatNumber(v)
  }
}

export const FILTER_NONZERO = [
  'salud',
  'banco',
  'racha',
  'comandos',
  'carreras',
  'apuestas',
  'ganancias',
  'mineros',
  'ppt',
  'crime',
  'racha_ppt',
  'banco_lim',
  'gacha'
]

export function normalizeBareJid(jid) {
  if (!jid) return ''
  const raw = String(jid).trim()
  const at = raw.indexOf('@')
  if (at === -1) {
    const digits = raw.replace(/\D/g, '')
    return digits ? `${digits}@s.whatsapp.net` : ''
  }
  const user = raw.slice(0, at).split(':')[0]
  const server = raw.slice(at + 1)
  return user && server ? `${user}@${server}` : ''
}

/**
 * Obtiene participantes y metadata del grupo con fallback a `conn.groupMetadata`.
 */
export async function resolveGroupContext(conn, chatJid, participants, groupMetadata) {
  let activeParticipants = Array.isArray(participants) ? participants : []
  let activeMeta = groupMetadata

  if (!activeParticipants.length && chatJid?.endsWith?.('@g.us')) {
    try {
      const freshMeta = await conn.groupMetadata(chatJid)
      if (freshMeta?.participants?.length) {
        activeMeta = freshMeta
        activeParticipants = freshMeta.participants
      }
    } catch {
      // Continuar sin metadata si WhatsApp no responde.
    }
  }

  return { activeParticipants, activeMeta }
}

/**
 * Construye un índice bidireccional entre participantes del grupo y `lidmap`
 * para resolver menciones LID/PN de miembros presentes en el grupo.
 */
export function buildMemberLookup(participants, lidmap, groupMetadata) {
  const lidToPhone = {}
  const phoneToLid = {}

  for (const [rawKey, rawVal] of Object.entries(lidmap || {})) {
    const k = normalizeBareJid(rawKey)
    const v = normalizeBareJid(rawVal)
    if (k.endsWith('@lid') && v) {
      const pnDigits = v.split('@')[0]
      if (pnDigits) {
        lidToPhone[k] = `${pnDigits}@s.whatsapp.net`
        phoneToLid[pnDigits] = k
      }
    }
  }

  const byKey = new Map()
  const members = []

  for (const p of Array.isArray(participants) ? participants : []) {
    if (!p) continue
    const pid = normalizeBareJid(p.id)
    const plid = normalizeBareJid(p.lid) || (pid.endsWith('@lid') ? pid : '')
    const pphone =
      normalizeBareJid(p.phoneNumber) ||
      (pid.endsWith('@s.whatsapp.net') ? pid : '')

    if (plid && pphone) {
      const pnDigits = pphone.split('@')[0]
      lidToPhone[plid] = pphone
      if (pnDigits) phoneToLid[pnDigits] = plid
    }

    const mappedLid = !plid && pphone ? phoneToLid[pphone.split('@')[0]] || '' : plid
    const mappedPhone = !pphone && plid ? lidToPhone[plid] || '' : pphone
    const canonical = pid || mappedLid || mappedPhone
    if (!canonical) continue

    const record = {
      canonical,
      groupJid: pid || mappedLid || mappedPhone,
      lidJid: mappedLid,
      phoneJid: mappedPhone
    }
    members.push(record)

    for (const alias of [canonical, pid, mappedLid, mappedPhone]) {
      if (alias && !byKey.has(alias)) byKey.set(alias, record)
    }
    const pnDigits = mappedPhone ? mappedPhone.split('@')[0] : ''
    if (pnDigits && !byKey.has(pnDigits)) byKey.set(pnDigits, record)
  }

  const preferLid =
    groupMetadata?.addressingMode === 'lid' ||
    members.some((m) => m.groupJid.endsWith('@lid'))

  const findRecord = (rawJid) => {
    const bare = normalizeBareJid(rawJid)
    if (!bare) return null
    if (byKey.has(bare)) return byKey.get(bare)

    const userPart = bare.split('@')[0]
    if (bare.endsWith('@lid') && lidToPhone[bare]) {
      const pn = lidToPhone[bare]
      if (byKey.has(pn)) return byKey.get(pn)
    }
    if (!bare.endsWith('@lid') && phoneToLid[userPart]) {
      const lid = phoneToLid[userPart]
      if (byKey.has(lid)) return byKey.get(lid)
    }
    if (byKey.has(userPart)) return byKey.get(userPart)
    return null
  }

  return { preferLid, lidToPhone, findRecord }
}

function buildTagText(jid) {
  const digits = String(jid || '').split('@')[0].replace(/\D/g, '')
  return digits ? `@${digits}` : `@${String(jid || '').split('@')[0]}`
}

export function resolveMemberIdentity(conn, entryJid, user, lookup) {
  const bareEntry = normalizeBareJid(entryJid)
  const record = lookup.findRecord(bareEntry)

  const lidJid =
    record?.lidJid || (bareEntry.endsWith('@lid') ? bareEntry : '')
  const phoneJid =
    record?.phoneJid ||
    (bareEntry.endsWith('@s.whatsapp.net') ? bareEntry : '') ||
    (lidJid && lookup.lidToPhone[lidJid]) ||
    ''

  const mentionJid =
    record?.groupJid ||
    (lookup.preferLid ? lidJid || phoneJid || bareEntry : phoneJid || lidJid || bareEntry)

  let displayName = user?.name?.trim() || ''
  if (!displayName) {
    for (const candidate of [mentionJid, phoneJid, bareEntry]) {
      if (!candidate) continue
      try {
        displayName = conn.getName(candidate) || ''
      } catch {
        displayName = ''
      }
      if (displayName) break
    }
  }
  if (!displayName && phoneJid) {
    displayName = `+${phoneJid.split('@')[0]}`
  }
  if (!displayName) {
    displayName = bareEntry.split('@')[0]
  }

  return {
    inGroup: Boolean(record),
    canonicalKey: record?.canonical || bareEntry,
    mentionJid,
    tagText: buildTagText(mentionJid),
    displayName
  }
}

export function findSenderRankIndex(rankedEntries, senderJid, lookup) {
  const bareSender = normalizeBareJid(senderJid)
  const exact = rankedEntries.findIndex(([j]) => normalizeBareJid(j) === bareSender)
  if (exact !== -1) return exact

  const senderRec = lookup.findRecord(bareSender)
  if (senderRec) {
    const recIdx = rankedEntries.findIndex(
      ([j]) => lookup.findRecord(j)?.canonical === senderRec.canonical
    )
    if (recIdx !== -1) return recIdx
  }

  const senderPhone =
    lookup.lidToPhone[bareSender]?.split('@')[0] || bareSender.split('@')[0]
  if (!senderPhone) return -1

  return rankedEntries.findIndex(([j]) => {
    const bareEntry = normalizeBareJid(j)
    const entryPhone =
      lookup.lidToPhone[bareEntry]?.split('@')[0] || bareEntry.split('@')[0]
    return entryPhone && entryPhone === senderPhone
  })
}

export function parseRankingInput(rawText, {
  defaultLimit = 10,
  maxLimit = 30,
  defaultCoinsOnNumberOnly = false
} = {}) {
  const input = String(rawText || '').trim().toLowerCase()
  const tokens = input.split(/\s+/).filter(Boolean)
  if (!tokens.length || tokens.includes('help') || tokens.includes('ayuda')) {
    return { action: 'help', categoryKey: null, limit: defaultLimit, mention: true, invalidToken: null }
  }

  let categoryKey = null
  let limitToken = null
  let mention = true

  for (const token of tokens) {
    if (/^\d+$/.test(token) && limitToken === null) {
      limitToken = token
    } else if (CATEGORIES[token] && categoryKey === null) {
      categoryKey = token
    } else if (CLEAN_FLAGS.has(token)) {
      mention = false
    } else {
      return { action: 'invalid', categoryKey: null, limit: defaultLimit, mention: true, invalidToken: token }
    }
  }

  if (!categoryKey && limitToken !== null && defaultCoinsOnNumberOnly) {
    categoryKey = 'coins'
  }
  if (!categoryKey) {
    return { action: 'invalid', categoryKey: null, limit: defaultLimit, mention: true, invalidToken: tokens[0] }
  }

  const parsedNum = Number.parseInt(limitToken, 10)
  const limit = Number.isFinite(parsedNum) && parsedNum >= 1
    ? Math.min(parsedNum, maxLimit)
    : defaultLimit

  return { action: 'rank', categoryKey, limit, mention, invalidToken: null }
}

function resolveCanonicalUserKey(rawJid, user, lookup, viejoAliasMap) {
  const record = lookup.findRecord(rawJid)
  const bareJid = normalizeBareJid(rawJid)
  const canonical =
    record?.canonical ||
    (bareJid.endsWith('@lid') && lookup.lidToPhone[bareJid]) ||
    viejoAliasMap.get(bareJid) ||
    (user?.jidViejo ? normalizeBareJid(user.jidViejo) : '') ||
    bareJid
  return { record, bareJid, canonical }
}

function collectGachaEntries(allUsers, lookup, { onlyGroup = false, chatId = '', allChats = null } = {}, viejoAliasMap) {
  const chatsToScan = onlyGroup
    ? [allChats?.[chatId]].filter(Boolean)
    : Object.values(allChats || {})

  const byCanonical = new Map()
  for (const chat of chatsToScan) {
    const claimed = chat?.gacha?.claimed
    if (!claimed || typeof claimed !== 'object') continue

    for (const data of Object.values(claimed)) {
      if (!data || !data.owner) continue
      const bareOwner = normalizeBareJid(data.owner)
      const ownerUser = allUsers?.[data.owner] || allUsers?.[bareOwner]
      const { record, bareJid, canonical } = resolveCanonicalUserKey(
        data.owner,
        ownerUser,
        lookup,
        viejoAliasMap
      )
      if ((onlyGroup && !record) || !canonical) continue

      const candidateUser =
        ownerUser ||
        allUsers?.[record?.groupJid] ||
        allUsers?.[canonical] ||
        allUsers?.[record?.phoneJid] ||
        allUsers?.[record?.lidJid]

      let bucket = byCanonical.get(canonical)
      if (!bucket) {
        const repJid = record?.groupJid || (allUsers?.[data.owner] ? data.owner : bareJid)
        const userObj = allUsers?.[repJid] || candidateUser || {}
        bucket = { repJid, userObj, count: 0 }
        byCanonical.set(canonical, bucket)
      } else if (!bucket.userObj?.name && candidateUser?.name) {
        bucket.userObj = candidateUser
      }
      bucket.count += 1
    }
  }

  const entries = Array.from(byCanonical.values()).map(({ repJid, userObj, count }) => [
    repJid,
    { ...userObj, _gachaCount: count }
  ])
  entries.sort((a, b) => Number(b[1]._gachaCount || 0) - Number(a[1]._gachaCount || 0))
  return entries
}

/**
 * Filtra, deduplica migraciones PN ↔ LID y ordena usuarios descendentemente.
 */
export function collectRankedEntries(allUsers, categoryKey, lookup, options = {}) {
  const { onlyGroup = false } = options
  const viejoAliasMap = new Map()
  for (const [jid, user] of Object.entries(allUsers || {})) {
    if (user && typeof user === 'object' && user.jidViejo) {
      const bare = normalizeBareJid(jid)
      const oldBare = normalizeBareJid(user.jidViejo)
      if (bare && oldBare) viejoAliasMap.set(bare, oldBare)
    }
  }

  if (categoryKey === 'gacha') {
    return collectGachaEntries(allUsers, lookup, options, viejoAliasMap)
  }

  const category = CATEGORIES[categoryKey]
  const filterNonZero = FILTER_NONZERO.includes(categoryKey)
  const dedupByMember = new Map()

  for (const [jid, user] of Object.entries(allUsers || {})) {
    if (!user || typeof user !== 'object') continue
    const { record, canonical } = resolveCanonicalUserKey(jid, user, lookup, viejoAliasMap)
    if (onlyGroup && !record) continue

    const score = Number(category.key(user)) || 0
    if (filterNonZero && score <= 0) continue

    if (!canonical) continue
    const prev = dedupByMember.get(canonical)
    if (!prev || score > (Number(category.key(prev[1])) || 0)) {
      dedupByMember.set(canonical, [jid, user])
    }
  }

  const entries = Array.from(dedupByMember.values())
  entries.sort((a, b) => category.key(b[1]) - category.key(a[1]))
  return entries
}

/**
 * Envía una tabla nativa de 2 columnas (`Usuario` | `<métrica>`) con menciones
 * para los miembros del grupo actual y fallback en texto plano si falla relay.
 */
export async function sendRichRankingTable(
  conn,
  jid,
  category,
  categoryKey,
  rankedEntries,
  senderJid,
  quoted,
  lookup,
  options = {}
) {
  const {
    limit = 10,
    mention = true,
    scopeLabel = 'Ranking',
    positionLabel = 'Tu posición'
  } = options

  const sliceEntries = rankedEntries.slice(0, limit)
  const myIdx = findSenderRankIndex(rankedEntries, senderJid, lookup)
  const senderRec = lookup.findRecord(senderJid)
  const senderCanonical = senderRec?.canonical || normalizeBareJid(senderJid)
  const mentionedSet = new Set()

  const rows = sliceEntries.map(([entryJid, user], i) => {
    const info = resolveMemberIdentity(conn, entryJid, user, lookup)
    const isMe =
      myIdx !== -1
        ? i === myIdx
        : info.canonicalKey === senderCanonical
    const marker = isMe ? ' ◄ TÚ' : ''
    const posLabel = MEDALS[i] || `#${i + 1}`

    let userCell
    // Solo etiquetamos con @ a miembros del grupo actual: WhatsApp no resuelve
    // nombres de @lid externos y mostraría 15 dígitos crudos en su lugar.
    if (mention && info.inGroup && info.mentionJid) {
      userCell = `${posLabel} ${info.tagText}${marker}`
      mentionedSet.add(info.mentionJid)
    } else {
      const chars = [...info.displayName]
      const shortName =
        chars.length > 14 ? chars.slice(0, 13).join('') + '…' : info.displayName
      userCell = `${posLabel} ${shortName}${marker}`
    }

    const rawVal = Number(category.key(user)) || 0
    return {
      items: [userCell, category.fmt(rawVal)],
      isHeading: false
    }
  })

  let myPosText = ''
  if (myIdx !== -1) {
    const myInfo = resolveMemberIdentity(
      conn,
      senderJid,
      rankedEntries[myIdx][1],
      lookup
    )
    if (mention && myInfo.mentionJid) {
      mentionedSet.add(myInfo.mentionJid)
      myPosText = `📍 ${positionLabel}: ${myInfo.tagText} (*#${myIdx + 1}*)`
    } else {
      myPosText = `📍 ${positionLabel}: *#${myIdx + 1}*`
    }
  }

  const headerText = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ${category.emoji} *${category.label}*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  const footerText = `_${global.botname || 'IKAIBOT By Liu'} • ${scopeLabel}_`
  const mentionedJids = Array.from(mentionedSet)

  const submessages = [
    { messageType: 2, messageText: headerText },
    {
      messageType: 4,
      tableMetadata: {
        title: `Top ${sliceEntries.length} — ${categoryKey.toUpperCase()}`,
        rows: [
          { items: ['Usuario', category.col], isHeading: true },
          ...rows
        ]
      }
    }
  ]

  if (myPosText) {
    submessages.push({ messageType: 2, messageText: myPosText })
  }
  submessages.push({ messageType: 2, messageText: footerText })

  const innerMessage = proto.Message.fromObject({
    richResponseMessage: {
      messageType: 1,
      submessages,
      contextInfo: {
        ...(quoted?.key?.id
          ? {
              stanzaId: quoted.key.id,
              participant: quoted.key.participant || quoted.key.remoteJid,
              quotedMessage: quoted.message
            }
          : {}),
        ...(mention && mentionedJids.length
          ? { mentionedJid: mentionedJids }
          : {}),
        forwardingScore: 1,
        isForwarded: true,
        forwardedAiBotMessageInfo: { botJid: '867051314767696@bot' },
        forwardOrigin: 1
      }
    }
  })

  const fullMessage = proto.Message.fromObject({
    messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
    botForwardedMessage: { message: innerMessage }
  })

  try {
    await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
  } catch {
    const lines = rows.map(
      ({ items: [userCol, valCol] }) => `${userCol} — ${valCol}`
    )
    const fallback = [
      headerText,
      '',
      ...lines,
      ...(myPosText ? ['', myPosText] : []),
      footerText
    ].join('\n')
    await conn.sendMessage(
      jid,
      {
        text: fallback,
        ...(mention && mentionedJids.length ? { mentions: mentionedJids } : {})
      },
      { quoted }
    )
  }
}
