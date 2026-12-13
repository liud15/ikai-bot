import { WAMessageStubType, prepareWAMessageMedia } from 'baileys'
import fetch from 'node-fetch'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { sendGhostToGroup } from '../../lib/ghost.js'
import { loadSubbotAssetBuffer, resolveSubbotCustomImage } from '../../lib/bot-context.js'
import { extractParticipantIds, jidDigits, stripDevice } from '../../lib/group-routing.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PERFIL_PATH = join(__dirname, '..', '..', 'src', 'perfil.png')

const CHANNEL_URL =
  'https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I'

const GROUP_URL =
  'https://chat.whatsapp.com/CaHM4x2m0hhEwbQRWUyEAu'

const RT25_ADDITIONAL_NODES = [
  {
    tag: 'biz',
    attrs: {},
    content: [
      {
        tag: 'interactive',
        attrs: {
          type: 'native_flow',
          v: '1',
        },
        content: [
          {
            tag: 'native_flow',
            attrs: {
              v: '9',
              name: 'mixed',
            },
          },
        ],
      },
    ],
  },
]

// ── Parsea el parámetro de stub en Baileys v7 ─────────────────────────────
export function parseStubParam(raw) {
  if (!raw) return null

  if (typeof raw === 'object') {
    let jid = raw.phoneNumber || raw.id || raw.lid || null
    if (jid && !jid.includes('@')) jid += '@s.whatsapp.net'
    return jid
  }

  if (typeof raw === 'string') {
    try {
      const obj = JSON.parse(raw)
      if (obj && typeof obj === 'object') {
        let jid = obj.phoneNumber || obj.id || obj.lid || null
        if (jid && !jid.includes('@')) jid += '@s.whatsapp.net'
        return jid
      }
    } catch {
      // No es JSON, es un JID directo
    }
    return raw.includes('@') ? raw : null
  }

  return null
}

/**
 * Extrae todas las variantes de JID (id, lid, phoneNumber) de m.messageStubParameters[0].
 */
export function extractStubCandidateJids(raw) {
  if (!raw) return []

  if (typeof raw === 'object') {
    return extractParticipantIds(raw).map(stripDevice).filter(Boolean)
  }

  if (typeof raw === 'string') {
    try {
      const obj = JSON.parse(raw)
      if (obj && typeof obj === 'object') {
        return extractParticipantIds(obj).map(stripDevice).filter(Boolean)
      }
    } catch {}
    const clean = stripDevice(raw.trim())
    return clean.includes('@') ? [clean] : []
  }

  return []
}

function jidToPhone(jid = '') {
  return jidDigits(jid)
}

function getBotIdentities(conn) {
  if (!conn) return { knownIds: new Set(), knownPhones: new Set() }
  if (conn._cachedIdentities && (Date.now() - conn._cachedIdentities.timestamp < 120_000)) {
    return conn._cachedIdentities
  }

  const knownIds = new Set()
  const knownPhones = new Set()

  const rawId = conn.user?.id || conn._sessionJid || ''
  const rawLid = conn.user?.lid || conn.authState?.creds?.me?.lid || conn._sessionLid || ''
  const rawJid = conn.user?.jid || ''
  const rawPhone = conn._sessionPhone || ''

  for (const val of [rawId, rawLid, rawJid, rawPhone]) {
    if (!val) continue
    const clean = stripDevice(val)
    knownIds.add(clean)
    const digits = clean.split('@')[0].replace(/\D/g, '')
    if (digits) {
      knownPhones.add(digits)
      knownIds.add(`${digits}@s.whatsapp.net`)
      knownIds.add(`${digits}@lid`)
    }
  }

  const identities = { knownIds, knownPhones, timestamp: Date.now() }
  conn._cachedIdentities = identities
  return identities
}

function isBotIdentity(conn, participantOrJid) {
  if (!conn || !participantOrJid) return false
  const { knownIds, knownPhones } = getBotIdentities(conn)
  const lidmap = global.db?.data?.lidmap || {}

  const candidates = typeof participantOrJid === 'string'
    ? [participantOrJid]
    : extractParticipantIds(participantOrJid)

  for (const cand of candidates) {
    const clean = stripDevice(cand)
    if (!clean) continue
    if (knownIds.has(clean)) return true
    const digits = clean.split('@')[0].replace(/\D/g, '')
    if (digits && knownPhones.has(digits)) return true
    if (clean.endsWith('@lid')) {
      const lidKey = clean.split('@')[0]
      const mapped = lidmap[lidKey] || lidmap[clean]
      if (mapped) {
        const mappedPhone = stripDevice(String(mapped)).split('@')[0].replace(/\D/g, '')
        if (mappedPhone && knownPhones.has(mappedPhone)) return true
      }
    }
  }
  return false
}

function isBotAlive(conn) {
  if (!conn?.user) return false
  const readyState = conn?.ws?.socket?.readyState ?? conn?.ws?.readyState
  if (readyState !== 1) return false
  if (conn._isClosed || conn._disconnected) return false
  if (conn === global.conn && global.stopped === 'close') return false
  return true
}

function isBotInGroup(conn, participants) {
  if (!conn || !Array.isArray(participants) || participants.length === 0) return false
  return participants.some(p => isBotIdentity(conn, p))
}

/**
 * Calcula los destinatarios visibles para bienvenida/despedida:
 * exclusivamente el usuario afectado (si aplica/disponible) y todos los administradores del grupo.
 */
export function resolveWelcomeAudience({
  conn,
  participants = [],
  userCandidates = [],
  mentionJid = '',
}) {
  const adminTargets = []
  const userTargets = []
  const seenKeys = new Set()
  const normalizedCandidates = [...userCandidates, mentionJid]
    .filter(Boolean)
    .map(stripDevice)
  const userKeys = new Set()

  for (const c of normalizedCandidates) {
    userKeys.add(c)
    const d = jidDigits(c)
    if (d) userKeys.add(d)
    const u = c.split('@')[0]
    if (u) userKeys.add(u)
  }

  let matchedUserInParticipants = false

  for (const p of Array.isArray(participants) ? participants : []) {
    if (!p) continue
    const ids = extractParticipantIds(p).map(stripDevice).filter(Boolean)
    if (ids.length === 0) continue

    const sendJid = stripDevice(p.id || p.jid || p.lid || p.phoneNumber || ids[0])
    const isSelfBot = isBotIdentity(conn, p)
    const isTargetUser = ids.some(id => userKeys.has(id) || userKeys.has(jidDigits(id)) || userKeys.has(id.split('@')[0]))
    const isAdmin = typeof p === 'object' && (p.admin === 'admin' || p.admin === 'superadmin')

    if (isTargetUser) {
      matchedUserInParticipants = true
      if (!isSelfBot && !seenKeys.has(sendJid)) {
        seenKeys.add(sendJid)
        userTargets.push(sendJid)
      }
    }

    if (isAdmin && !isSelfBot && !seenKeys.has(sendJid)) {
      seenKeys.add(sendJid)
      adminTargets.push(sendJid)
    }
  }

  // Si el usuario aún no aparece en participants (ej. acaba de salir en remove/leave o metadata en caché)
  if (!matchedUserInParticipants) {
    const preferred =
      normalizedCandidates.find(j => j.endsWith('@lid') && !isBotIdentity(conn, j)) ||
      normalizedCandidates.find(j => !isBotIdentity(conn, j))

    if (preferred && !seenKeys.has(preferred)) {
      seenKeys.add(preferred)
      userTargets.push(preferred)
    }
  }

  // Combinar manteniendo primero al usuario y luego a los admins sin duplicados
  const combinedTargets = [...new Set([...userTargets, ...adminTargets])]
  return {
    combinedTargets,
    userTargets,
    adminTargets,
  }
}

// ═══════════════════════════════════════════════════════════════════════
// 📸 Obtener imagen para el mensaje: personalizada del subbot o del usuario
// ═══════════════════════════════════════════════════════════════════════
async function getUserImageBuffer(conn, userJid, isGoodbye = false) {
  // 1) Imagen personalizada exclusiva de este subbot (Free: imagen única; Premium: welcome/bye/banner/avatar)
  try {
    const customImg = resolveSubbotCustomImage(conn, isGoodbye ? 'bye' : 'welcome')
    if (customImg) {
      if (customImg.startsWith('local://')) {
        const localBuf = loadSubbotAssetBuffer(customImg)
        if (localBuf) return localBuf
      } else if (/^https?:\/\//i.test(customImg)) {
        const res = await fetch(customImg, { timeout: 10000 })
        if (res.ok) {
          return Buffer.from(await res.arrayBuffer())
        }
      }
    }
  } catch (e) {
    console.error('[welcome] Error cargando imagen personalizada de subbot:', e.message)
  }

  // 2) Foto de perfil del usuario que entra/sale
  try {
    const ppUrl = await conn.profilePictureUrl(userJid, 'image')
    if (ppUrl) {
      const res = await fetch(ppUrl, { timeout: 10000 })
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer())
      }
    }
  } catch {
    // No tiene foto de perfil o error al obtenerla
  }

  // 3) Avatar global o configurado en settings.js
  try {
    const customAvatar = global.avatar
    if (customAvatar && typeof customAvatar === 'string' && customAvatar.startsWith('http')) {
      const res = await fetch(customAvatar, { timeout: 10000 })
      if (res.ok) {
        return Buffer.from(await res.arrayBuffer())
      }
    }
  } catch {}

  try {
    return readFileSync(PERFIL_PATH)
  } catch {
    try {
      const res = await fetch('https://i.imgur.com/8RKXAIV.jpeg', { timeout: 10000 })
      return Buffer.from(await res.arrayBuffer())
    } catch {
      return null
    }
  }
}

export function buildRT25InteractiveContent({
  imgMsg,
  bodyText,
  footerText = '_© IKAI BOT MD By Liu_',
  mentionedJid = [],
  quotedKey = {},
  quotedMessage = {},
  isGoodbye = false,
  botName = 'IKAI BOT',
}) {
  return {
    interactiveMessage: {
      header: {
        hasMediaAttachment: true,
        productMessage: {
          product: {
            productImage: {
              url: imgMsg.url,
              mimetype: imgMsg.mimetype || 'image/jpeg',
              fileSha256: imgMsg.fileSha256,
              fileLength: String(imgMsg.fileLength),
              height: imgMsg.height || 500,
              width: imgMsg.width || 500,
              mediaKey: imgMsg.mediaKey,
              fileEncSha256: imgMsg.fileEncSha256,
              directPath: imgMsg.directPath,
              mediaKeyTimestamp: String(imgMsg.mediaKeyTimestamp || Math.floor(Date.now() / 1000)),
              jpegThumbnail: imgMsg.jpegThumbnail || '',
            },
            title: isGoodbye ? '👋 Hasta pronto' : `✨ ${botName} ✨`,
            description: '',
            currencyCode: '',
            retailerId: '',
            url: GROUP_URL,
            productImageCount: 1,
          },
          businessOwnerJid: '0@s.whatsapp.net',
        },
      },
      body: {
        text: bodyText,
      },
      footer: {
        text: footerText,
      },
      nativeFlowMessage: {
        buttons: [
          {
            name: 'single_select',
            buttonParamsJson: '{"has_multiple_buttons":true}',
          },
          {
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({
              display_text: '👥 Grupo',
              url: GROUP_URL,
              merchant_url: GROUP_URL,
              icon: 'REVIEW',
            }),
          },
          {
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({
              display_text: '📢 Canal',
              url: CHANNEL_URL,
              merchant_url: CHANNEL_URL,
              icon: 'REVIEW',
            }),
          },
          {
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({
              display_text: '📋 Menú Principal',
              id: '.menu',
            }),
          },
        ],
        messageParamsJson: JSON.stringify({
          bottom_sheet: {
            in_thread_buttons_limit: 1,
            divider_indices: [1, 2, 3],
            list_title: 'Opciones',
            button_title: 'Ver más',
          },
        }),
      },
      contextInfo: {
        mentionedJid,
        ...(quotedKey?.id ? {
          stanzaId: quotedKey.id,
          participant: quotedKey?.participant || quotedKey?.remoteJid || '',
          quotedMessage: quotedMessage || {},
        } : {}),
      },
    },
  }
}

/**
 * Ejecuta el envío fantasma intentando primero con `primaryTargets` y,
 * si es despedida y falla por un ex-miembro, reintenta solo con `fallbackAdminTargets`.
 */
async function sendGhostWithTargetRetry(conn, chatId, { primaryTargets, fallbackAdminTargets, isGoodbye }, payload, extraOpts = {}) {
  try {
    return await sendGhostToGroup(conn, chatId, primaryTargets, payload, {
      mode: 'include',
      hideDecryptFail: true,
      targetMe: false,
      ...extraOpts,
    })
  } catch (err) {
    if (isGoodbye && Array.isArray(fallbackAdminTargets) && fallbackAdminTargets.length > 0 && fallbackAdminTargets.length < primaryTargets.length) {
      return await sendGhostToGroup(conn, chatId, fallbackAdminTargets, payload, {
        mode: 'include',
        hideDecryptFail: true,
        targetMe: false,
        ...extraOpts,
      })
    }
    throw err
  }
}

// ═══════════════════════════════════════════════════════════════════════
// 🎯 Enviar mensaje RT25 fantasma: interactiveMessage + productImage + NativeFlow
// ═══════════════════════════════════════════════════════════════════════
async function sendRT25Welcome(conn, chatId, {
  imageBuffer,
  bodyText,
  footerText = '_© IKAI BOT MD By Liu_',
  mentionedJid = [],
  quotedKey = {},
  quotedMessage = {},
  isGoodbye = false,
  ghostTargets = [],
  adminTargets = [],
}) {
  const sendPlan = {
    primaryTargets: ghostTargets,
    fallbackAdminTargets: adminTargets,
    isGoodbye,
  }

  if (!imageBuffer) {
    return sendGhostWithTargetRetry(conn, chatId, sendPlan, {
      text: bodyText,
      mentions: mentionedJid,
    })
  }

  const prepared = await prepareWAMessageMedia(
    { image: imageBuffer },
    { upload: conn.waUploadToServer }
  )
  const imgMsg = prepared?.imageMessage

  if (!imgMsg) {
    return sendGhostWithTargetRetry(conn, chatId, sendPlan, {
      text: bodyText,
      mentions: mentionedJid,
    })
  }

  const interactivePayload = buildRT25InteractiveContent({
    imgMsg,
    bodyText,
    footerText,
    mentionedJid,
    quotedKey,
    quotedMessage,
    isGoodbye,
    botName: global.botname || 'IKAI BOT',
  })

  return sendGhostWithTargetRetry(conn, chatId, sendPlan, interactivePayload, {
    additionalNodes: RT25_ADDITIONAL_NODES,
  })
}

// ── Pool de mensajes de bienvenida ────────────────────────────────────────
const SEP = '──────── • ◈ • ────────'

const WELCOME_MSGS = [
  (user, group, members, botName) => [
    `✨ *¡Bienvenid@!* ${user}`,
    ``,
    `Gracias por unirte a *${group}*`,
    ``,
    `Soy *${botName}*, tu asistente automático de WhatsApp. Estoy aquí para ayudarte con múltiples funciones.`,
    ``,
    `⭔ *Miembros :* ${members}`,
    `⭔ *Usuario :* ${user}`,
    SEP,
    `> 💡 _Escribe *.menu* para ver mis comandos._`,
  ].join('\n'),

  (user, group, members, botName) => [
    `✨ *¡Saludos!* ${user}`,
    ``,
    `Es un placer integrarte a *${group}*`,
    ``,
    `Soy *${botName}*, tu asistente automático. Te invitamos a participar de forma activa y respetuosa.`,
    ``,
    `⭔ *Miembros :* ${members}`,
    `⭔ *Usuario :* ${user}`,
    SEP,
    `> 💡 _Escribe *.menu* para ver mis comandos._`,
  ].join('\n'),

  (user, group, members, botName) => [
    `✨ *¡Qué tal!* ${user}`,
    ``,
    `Nos alegra recibirte en *${group}*`,
    ``,
    `Soy *${botName}* y estoy aquí para ayudarte. Siéntete libre de aportar y compartir con la comunidad.`,
    ``,
    `⭔ *Miembros :* ${members}`,
    `⭔ *Usuario :* ${user}`,
    SEP,
    `> 💡 _Escribe *.menu* para ver mis comandos._`,
  ].join('\n'),
]

// ── Pool de mensajes de despedida ─────────────────────────────────────────
const GOODBYE_MSGS = [
  (user, group, members) => [
    `👋 *Hasta pronto,* ${user}`,
    ``,
    `El usuario ha abandonado *${group}*.`,
    ``,
    `⭔ *Miembros actuales :* ${members}`,
    SEP,
    `Agradecemos el tiempo compartido y te deseamos mucho éxito.`,
  ].join('\n'),

  (user, group, members) => [
    `👋 *Despedida de* ${user}`,
    ``,
    `El usuario ha salido de *${group}*.`,
    ``,
    `⭔ *Miembros actuales :* ${members}`,
    SEP,
    `Las puertas de nuestra comunidad siempre estarán abiertas. ¡Que te vaya bien!`,
  ].join('\n'),

  (user, group, members) => [
    `👋 *Adiós,* ${user}`,
    ``,
    `El usuario se ha retirado de *${group}*.`,
    ``,
    `⭔ *Miembros actuales :* ${members}`,
    SEP,
    `Fue un placer contar con tu participación. ¡Hasta la próxima!`,
  ].join('\n'),
]

const pick = arr => arr[Math.floor(Math.random() * arr.length)]

export async function before(m, { conn, participants, groupMetadata }) {
  if (!m.messageStubType || !m.isGroup) return true

  const isAdd = m.messageStubType === WAMessageStubType.GROUP_PARTICIPANT_ADD
  const isRemove =
    m.messageStubType === WAMessageStubType.GROUP_PARTICIPANT_REMOVE ||
    m.messageStubType === WAMessageStubType.GROUP_PARTICIPANT_LEAVE

  if (!isAdd && !isRemove) return true

  let chat = global.db.data.chats?.[m.chat]
  if (!chat || !chat.welcome) return true

  const readyState =
    conn?.ws?.socket?.readyState ??
    conn?.ws?.readyState

  if (
    typeof readyState === 'number' &&
    readyState !== 1
  ) return true

  // ── Elección determinista de bot activo en el grupo ─────────────────────
  const rawBotId = conn.user?.id || conn.user?.jid || ''
  const decodedBotId = conn.decodeJid ? conn.decodeJid(rawBotId) : rawBotId
  const botJid = stripDevice(decodedBotId)
  const botNum = botJid.split('@')[0].split(':')[0].replace(/\D/g, '')

  const allActiveBots = [global.conn, ...(global.conns || [])].filter(isBotAlive)

  const activeBotsInGroup = allActiveBots.filter(c => {
    if (c === conn) return true
    if (participants && participants.length > 0) {
      return isBotInGroup(c, participants)
    }
    return false
  })

  if (chat.primaryBot) {
    const targetPrimary = stripDevice(chat.primaryBot)
    const targetNum = targetPrimary.split('@')[0].split(':')[0].replace(/\D/g, '')
    const primaryConn = activeBotsInGroup.find(c => {
      const cRaw = c.user?.id || c.user?.jid || ''
      const cJid = stripDevice(c?.decodeJid ? c.decodeJid(cRaw) : cRaw)
      const cNum = cJid.split('@')[0].split(':')[0].replace(/\D/g, '')
      return cNum === targetNum || cJid === targetPrimary
    })

    if (primaryConn) {
      if (botNum !== targetNum && botJid !== targetPrimary) return true
    } else {
      const failoverBot = activeBotsInGroup[0]
      if (failoverBot && conn !== failoverBot) return true
    }
  } else if (activeBotsInGroup.length > 1) {
    const mainBot = global.conn
    const isMainBotInGroup = activeBotsInGroup.includes(mainBot) && isBotAlive(mainBot)
    if (isMainBotInGroup) {
      if (conn !== mainBot) return true
    } else {
      const sortedSubbots = activeBotsInGroup
        .filter(c => c !== mainBot)
        .sort((a, b) => {
          const aId = a.user?.id || ''
          const bId = b.user?.id || ''
          return aId.localeCompare(bId)
        })
      const elected = sortedSubbots[0]
      if (elected && conn !== elected) return true
    }
  }

  if (!m.messageStubParameters || !m.messageStubParameters[0]) return true

  let who = parseStubParam(m.messageStubParameters[0])
  if (!who) return true

  const stubCandidates = extractStubCandidateJids(m.messageStubParameters[0])

  // ── Prevenir duplicados (Cooldown de 10 segundos) ───────────────────────
  global.welcomeCache = global.welcomeCache || new Set()
  const actionType = isAdd ? 'add' : 'remove'
  const eventKey = `${m.chat}_${who}_${actionType}`
  if (global.welcomeCache.has(eventKey)) return true
  global.welcomeCache.add(eventKey)
  setTimeout(() => global.welcomeCache.delete(eventKey), 10000).unref?.()

  // ── Metadata del grupo (priorizando argumentos/caché antes que API) ────
  let freshMeta = groupMetadata || global.groupMetadataCache?.get(m.chat) || conn.chats?.[m.chat]?.metadata
  if (!freshMeta || !Array.isArray(freshMeta.participants) || freshMeta.participants.length === 0) {
    if (typeof conn.groupMetadata === 'function') {
      try {
        freshMeta = await conn.groupMetadata(m.chat)
        if (freshMeta) {
          global.groupMetadataCache?.set(m.chat, freshMeta)
          if (conn.chats?.[m.chat]) conn.chats[m.chat].metadata = freshMeta
        }
      } catch {
        // Si da forbidden o rate-limit, seguimos con los participantes disponibles
      }
    }
  }

  const effectiveParticipants =
    Array.isArray(freshMeta?.participants) && freshMeta.participants.length > 0
      ? freshMeta.participants
      : (Array.isArray(participants) ? participants : [])

  // ── Resolver LID → PN para mención legible (@teléfono) ─────────────────
  if (who.endsWith('@lid')) {
    const cleanWho = stripDevice(who)
    const p = effectiveParticipants.find(pp => {
      if (!pp) return false
      return stripDevice(pp.id || '') === cleanWho || stripDevice(pp.lid || '') === cleanWho
    })
    if (p?.phoneNumber) {
      who = p.phoneNumber.includes('@') ? p.phoneNumber : p.phoneNumber + '@s.whatsapp.net'
    } else if (p?.id?.endsWith('@s.whatsapp.net')) {
      who = p.id
    } else {
      const lidKey = cleanWho.split('@')[0]
      const pn = global.db?.data?.lidmap?.[cleanWho] || global.db?.data?.lidmap?.[lidKey]
      if (pn) who = pn.includes('@') ? pn : pn + '@s.whatsapp.net'
    }
  }

  const cleanPhone = jidToPhone(who)
  const taguser = `@${cleanPhone}`
  const mentionJid = who.includes('@lid') ? `${cleanPhone}@lid` : `${cleanPhone}@s.whatsapp.net`

  const groupName = freshMeta?.subject || 'el grupo'
  const members = effectiveParticipants.length > 0 ? effectiveParticipants.length : '?'

  // ── Calcular destinatarios exclusivos: usuario afectado + admins ────────
  let { combinedTargets, adminTargets } = resolveWelcomeAudience({
    conn,
    participants: effectiveParticipants,
    userCandidates: [who, ...stubCandidates],
    mentionJid,
  })

  if (combinedTargets.length === 0) {
    console.log(`[welcome] Sin destinatarios válidos (usuario/admins) en ${m.chat}; envío omitido para proteger privacidad.`)
    return true
  }

  const isGoodbye = !isAdd
  const activeBotName = global.botname || 'IKAI BOT'
  const texto = isAdd
    ? pick(WELCOME_MSGS)(taguser, groupName, members, activeBotName)
    : pick(GOODBYE_MSGS)(taguser, groupName, members)

  try {
    const imageBuffer = await getUserImageBuffer(conn, who, isGoodbye)

    await sendRT25Welcome(conn, m.chat, {
      imageBuffer,
      bodyText: texto,
      footerText: `_© ${global.botname || 'IKAI BOT MD By Liu'}_`,
      mentionedJid: [mentionJid],
      isGoodbye,
      ghostTargets: combinedTargets,
      adminTargets,
    })
  } catch (e) {
    console.log(`[welcome] No se pudo enviar mensaje RT25 fantasma: ${e?.message || e}`)
    // Fallback fantasma de texto plano: nunca público al resto del grupo
    try {
      await sendGhostWithTargetRetry(conn, m.chat, {
        primaryTargets: combinedTargets,
        fallbackAdminTargets: adminTargets,
        isGoodbye,
      }, {
        text: texto,
        mentions: [mentionJid],
      })
    } catch (fallbackErr) {
      console.log(`[welcome] Fallback fantasma también falló: ${fallbackErr?.message || fallbackErr}`)
    }
  }

  return true
}
