// ═══════════════════════════════════════════════════════════════════════════════
// 🏁 CARRERA GLOBAL MULTIBOT — Rediseño Rich + Animación en Vivo + Replay HTML5
//    Comandos: .carrera <emoji> <apuesta> | .carrera ya | .carrera stats | .race
//    Comparte sala en vivo entre bot principal y sub-bots en el mismo proceso Node
// ═══════════════════════════════════════════════════════════════════════════════

import { generateWAMessageFromContent } from 'baileys'
import { proto } from '../../lib/simple.js'
import { patchBaileysForBotMetadata, buildUnifiedPayload } from '../../lib/meta-ai-html.js'
import {
  BOT_JID,
  VERIFICATION_SIG_V47,
  VERIFICATION_CERTS_V47,
  VERIFICATION_SIG_V1,
  VERIFICATION_CERTS_V1,
  makeUUID,
} from '../../lib/vansnowi-features.js'

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

// ─── CONFIGURACIÓN ─────────────────────────────────────────────────────────────
const STATE_KEY = '__IKAI_CARRERA_GLOBAL_MULTIBOT_V4__'
const COOLDOWN_CREAR = 60_000
const MIN_APUESTA = 50
const MAX_APUESTA = 500_000
const MAX_JUGADORES = 20
const EMOJIS_VALIDOS = ['🚗', '🚕', '🚙', '🏎️', '🚓', '🚚']
const META_DISTANCIA = 15
const TRACK_BAR_LEN = 14
const TIEMPO_ESPERA_UNION = 45_000
const DELAY_ANIMACION = 1_200
const DELAY_ENTRE_GRUPOS = 90
const PRECIO_GANANCIA = 2.5
const MIN_CARRILES = 2
const DEFAULT_BOT_FBID = '867051314767696'
const DEFAULT_BLOKS_VER =
  'b2283ed77b26a6c0456f43d90a7d192ee508374aa31695e4774216ea5bb0700a85f4b064167acdc3275b48d195da42ba2f458fd15fc8445e69c2a874c2834406'

const VEHICLE_COLORS = {
  '🚗': '#ff3b5c',
  '🚕': '#facc15',
  '🚙': '#38bdf8',
  '🏎️': '#ff1e42',
  '🚓': '#60a5fa',
  '🚚': '#34d399',
}

const LANE_PALETTE = [
  '#ff2e55', '#00e5ff', '#facc15', '#22c55e',
  '#a855f7', '#fb923c', '#38bdf8', '#f472b6',
]

const RACE_SCALES = [
  [1e27, 'mil Q'],
  [1e24, 'Q'],
  [1e21, 'mil T'],
  [1e18, 'T'],
  [1e15, 'mil B'],
  [1e12, 'B'],
  [1e9, 'mil M'],
]

// Emblema vectorial de carrera (bandera a cuadros + acento dorado) fundido al #1c232b de WhatsApp
const RACE_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 256 256">
  <defs>
    <clipPath id="flagClip">
      <path d="M78 60 C114 46 150 74 190 58 L190 134 C150 150 114 122 78 136 Z"/>
    </clipPath>
  </defs>
  <rect width="256" height="256" fill="#1c232b"/>
  <path d="M40 202 C95 190 155 190 216 202 L206 214 C150 204 100 204 50 214 Z" fill="#ff1e42"/>
  <path d="M58 188 C104 180 152 180 198 188 L192 195 C148 189 108 189 64 195 Z" fill="#facc15"/>
  <rect x="64" y="54" width="12" height="142" rx="6" fill="#e2e8f0"/>
  <circle cx="70" cy="48" r="9" fill="#facc15"/>
  <g clip-path="url(#flagClip)">
    <rect x="76" y="42" width="118" height="114" fill="#ffffff"/>
    <rect x="78" y="42" width="28" height="38" fill="#0f172a"/>
    <rect x="134" y="42" width="28" height="38" fill="#0f172a"/>
    <rect x="106" y="80" width="28" height="28" fill="#0f172a"/>
    <rect x="162" y="80" width="28" height="28" fill="#0f172a"/>
    <rect x="78" y="108" width="28" height="44" fill="#0f172a"/>
    <rect x="134" y="108" width="28" height="44" fill="#0f172a"/>
  </g>
  <path d="M78 60 C114 46 150 74 190 58 L190 134 C150 150 114 122 78 136 Z" fill="none" stroke="#e2e8f0" stroke-width="3" stroke-linejoin="round"/>
</svg>`

let cachedRaceLogoBuf = null

/*
 * Estado verdaderamente compartido entre bot principal, sub-bots y hot-reloads.
 */
if (!global[STATE_KEY] || typeof global[STATE_KEY] !== 'object') {
  global[STATE_KEY] = {
    carrera: null,
    cooldownCreacion: new Map(),
    creationLock: false,
  }
}

const estado = global[STATE_KEY]
if (!(estado.cooldownCreacion instanceof Map)) estado.cooldownCreacion = new Map()
if (typeof estado.creationLock !== 'boolean') estado.creationLock = false

// ─── UTILIDADES NUMÉRICAS Y TEXTO ──────────────────────────────────────────────
function normalizeCoins(value) {
  if (typeof value === 'bigint') {
    return value >= 0n ? Number(value) : 0
  }
  const n = Number(value)
  return Number.isFinite(n) && n >= 0 ? Math.floor(n) : 0
}

function isNonNegativeFinite(value) {
  const n = Number(value)
  return Number.isFinite(n) && n >= 0
}

function formatCoins(value) {
  const num = Number(value) || 0
  const abs = Math.abs(num)
  for (const [divisor, suffix] of RACE_SCALES) {
    if (abs >= divisor) {
      const scaled = (num / divisor).toFixed(2).replace(/\.?0+$/, '')
      return `${scaled} ${suffix}`
    }
  }
  try {
    return Math.round(num).toLocaleString('es-ES')
  } catch {
    return String(Math.round(num))
  }
}

function clipLine(str, maxLen) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`
}

function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]))
}

function safeInlineJson(obj) {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/&/g, '\\u0026')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029')
}

// ─── IDENTIDAD Y CONEXIONES ────────────────────────────────────────────────────
function normalizeJid(value) {
  if (!value) return ''
  return String(value).trim().replace(/:\d+(?=@)/, '')
}

function getBotId(conn) {
  return normalizeJid(conn?.user?.jid || conn?.user?.id || 'bot-desconocido')
}

function getMessageContextInfo(message) {
  if (!message || typeof message !== 'object') return null
  for (const content of Object.values(message)) {
    if (content?.contextInfo) return content.contextInfo
  }
  return null
}

function getIdentity(m) {
  const contextInfo = getMessageContextInfo(m?.message)
  const aliases = [
    m?.sender,
    m?.participant,
    m?.key?.participant,
    m?.key?.participantAlt,
    m?.key?.remoteJidAlt,
    contextInfo?.participant,
    contextInfo?.participantAlt,
    contextInfo?.remoteJidAlt,
  ]
    .map(normalizeJid)
    .filter(Boolean)

  const uniqueAliases = [...new Set(aliases)]
  const phoneJid = uniqueAliases.find((jid) => jid.endsWith('@s.whatsapp.net'))
  const lidJid = uniqueAliases.find((jid) => jid.endsWith('@lid'))
  const key = phoneJid || lidJid || uniqueAliases[0] || normalizeJid(m?.sender)

  return {
    key,
    aliases: uniqueAliases.length ? uniqueAliases : [key].filter(Boolean),
    dataUserId: normalizeJid(m?.sender) || key,
  }
}

function identityMatches(player, identity) {
  if (!player || !identity) return false
  const playerAliases = Array.isArray(player.aliases)
    ? player.aliases
    : [player.playerKey, player.dataUserId].map(normalizeJid).filter(Boolean)

  const incoming = new Set(
    [identity.key, ...identity.aliases].map(normalizeJid).filter(Boolean)
  )
  return playerAliases.some((alias) => incoming.has(normalizeJid(alias)))
}

function findPlayerEntry(carrera, identity) {
  if (!carrera || !identity) return null
  for (const [playerKey, player] of Object.entries(carrera.jugadores)) {
    if (identityMatches(player, identity)) {
      return { playerKey, player }
    }
  }
  return null
}

function isSocketOpen(conn) {
  const readyState = conn?.ws?.socket?.readyState ?? conn?.ws?.readyState
  return (readyState === undefined || readyState === 1) && typeof conn?.sendMessage === 'function'
}

function getAllConnections() {
  const candidates = []
  if (global.conn) candidates.push(global.conn)
  if (Array.isArray(global.conns)) candidates.push(...global.conns)

  const unique = []
  const seen = new Set()
  for (const conn of candidates) {
    if (!conn || seen.has(conn)) continue
    seen.add(conn)
    unique.push(conn)
  }
  return unique
}

function getRoomConnections(room) {
  const candidates = [
    room?.ownerConn,
    room?.lastConn,
    ...(room?.connections instanceof Set ? [...room.connections] : []),
    ...getAllConnections(),
  ]

  const unique = []
  const seen = new Set()
  for (const conn of candidates) {
    if (!conn || seen.has(conn) || !isSocketOpen(conn)) continue
    seen.add(conn)
    unique.push(conn)
  }
  return unique
}

function resolveQuoteParticipant(conn, m, jid) {
  const botJid = conn?.user?.id ? String(conn.user.id).replace(/:\d+(?=@)/, '') : ''
  if (botJid && /@s\.whatsapp\.net$/i.test(botJid)) return botJid
  return m?.key?.participant || m?.sender || m?.key?.remoteJid || jid || ''
}

// ─── ESTADO GLOBAL ─────────────────────────────────────────────────────────────
function getActiveRace() {
  const carrera = estado.carrera
  if (!carrera || carrera.finalizada) return null
  return carrera
}

async function waitForCreationLock() {
  while (estado.creationLock) {
    await sleep(25)
  }
}

async function getOrCreateRace(identity) {
  await waitForCreationLock()
  estado.creationLock = true

  try {
    const existingRace = getActiveRace()
    if (existingRace) {
      return {
        carrera: existingRace,
        created: false,
        cooldownRemaining: 0,
      }
    }

    const cooldownKey = identity.key || identity.dataUserId
    const now = Date.now()

    if (estado.cooldownCreacion.size > 50) {
      for (const [k, ts] of estado.cooldownCreacion) {
        if (now - ts >= COOLDOWN_CREAR) estado.cooldownCreacion.delete(k)
      }
    }

    const lastCreation = estado.cooldownCreacion.get(cooldownKey) || 0
    const cooldownRemaining = COOLDOWN_CREAR - (now - lastCreation)

    if (cooldownRemaining > 0) {
      return {
        carrera: null,
        created: false,
        cooldownRemaining,
      }
    }

    estado.cooldownCreacion.set(cooldownKey, now)

    return {
      carrera: createRace(cooldownKey),
      created: true,
      cooldownRemaining: 0,
    }
  } finally {
    estado.creationLock = false
  }
}

function getGroupName(conn, chatId, groupMetadata) {
  return (
    groupMetadata?.subject ||
    conn?.chats?.[chatId]?.metadata?.subject ||
    conn?.chats?.[chatId]?.name ||
    'Grupo'
  )
}

function ensureUserData(userId, pushName = '') {
  if (!global.db?.data?.users || typeof global.db.data.users !== 'object') {
    if (global.db?.data) global.db.data.users = {}
  }
  const usersMap = global.db?.data?.users || {}
  let user = usersMap[userId]

  if (!user || typeof user !== 'object') {
    user = usersMap[userId] = {}
  }

  user.coin = normalizeCoins(user.coin)

  if (!user.carrera || typeof user.carrera !== 'object') {
    user.carrera = {}
  }
  for (const statKey of ['juegos', 'victorias', 'perdidas', 'gananciasTotal', 'perdidasTotal']) {
    if (!isNonNegativeFinite(user.carrera[statKey])) {
      user.carrera[statKey] = 0
    } else {
      user.carrera[statKey] = Math.floor(Number(user.carrera[statKey]))
    }
  }

  if (!user.name && pushName) {
    user.name = pushName
  }

  return user
}

function countRealPlayers(carrera) {
  return Object.values(carrera.jugadores).filter((p) => !p.esBot).length
}

function countDistinctGroups(carrera) {
  return carrera.salas.size
}

function countDistinctBots(carrera) {
  const bots = new Set()
  for (const player of Object.values(carrera.jugadores)) {
    if (!player.esBot && player.botId) bots.add(player.botId)
  }
  return bots.size
}

function getRemainingSeconds(carrera) {
  return Math.max(0, Math.ceil((carrera.startsAt - Date.now()) / 1000))
}

function raceCode(carrera) {
  return String(carrera.id || '').slice(-6).toUpperCase()
}

function createRace(creatorId) {
  const now = Date.now()
  const carrera = {
    id: `${now.toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    creatorId,
    jugadores: {},
    salas: new Map(),
    enCurso: false,
    iniciando: false,
    finalizada: false,
    liquidada: false,
    createdAt: now,
    startsAt: now + TIEMPO_ESPERA_UNION,
    timeoutId: null,
  }

  estado.carrera = carrera
  carrera.timeoutId = setTimeout(() => {
    iniciarCarrera(carrera.id).catch((err) => {
      console.error('[carrera-global-multibot] Error iniciando carrera:', err)
    })
  }, TIEMPO_ESPERA_UNION)

  return carrera
}

function releaseRace(carrera) {
  if (carrera?.timeoutId) {
    clearTimeout(carrera.timeoutId)
    carrera.timeoutId = null
  }
  if (carrera) carrera.finalizada = true
  if (estado.carrera?.id === carrera?.id) {
    estado.carrera = null
  }
}

// ─── SALAS MULTIBOT Y MENSAJES EN VIVO ─────────────────────────────────────────
function registerRoom(carrera, conn, chatId, m, groupMetadata) {
  const roomId = chatId
  let room = carrera.salas.get(roomId)

  if (!room) {
    room = {
      id: roomId,
      chatId,
      groupName: getGroupName(conn, chatId, groupMetadata),
      connections: new Set(),
      lastConn: conn,
      lastMessage: m,
      lobbyKey: null,
      lobbyOwnerConn: null,
      raceKey: null,
      raceOwnerConn: null,
    }
    carrera.salas.set(roomId, room)
  }

  if (!(room.connections instanceof Set)) room.connections = new Set()
  room.connections.add(conn)
  room.lastConn = conn
  room.lastMessage = m
  room.groupName = getGroupName(conn, chatId, groupMetadata)
  return room
}

async function editTextMessage(conn, chatId, key, text) {
  if (!conn || !key || !isSocketOpen(conn)) return false

  try {
    await conn.sendMessage(chatId, { text, edit: key })
    return true
  } catch {
    if (typeof conn.relayMessage !== 'function') return false
    try {
      await conn.relayMessage(
        chatId,
        {
          protocolMessage: {
            key,
            type: 14,
            editedMessage: { conversation: text },
            timestampMs: Date.now(),
          },
        },
        { additionalAttributes: { edit: '1' } }
      )
      return true
    } catch {
      return false
    }
  }
}

async function sendTextMessage(room, text) {
  const connections = getRoomConnections(room)
  let lastError = null

  for (const conn of connections) {
    try {
      const options = room.lastMessage ? { quoted: room.lastMessage } : {}
      const sent = await conn.sendMessage(room.chatId, { text }, options)
      room.connections.add(conn)
      room.lastConn = conn
      return { key: sent?.key || null, conn }
    } catch (error) {
      lastError = error
    }
  }

  throw lastError || new Error(`No hay una conexión disponible para ${room.chatId}.`)
}

async function editOrSend(room, keyProperty, ownerProperty, text) {
  const currentKey = room[keyProperty]
  const ownerConn = room[ownerProperty]

  if (currentKey && ownerConn && await editTextMessage(ownerConn, room.chatId, currentKey, text)) {
    return
  }

  try {
    const sent = await sendTextMessage(room, text)
    room[keyProperty] = sent.key
    room[ownerProperty] = sent.conn
  } catch (error) {
    console.error(`[carrera-global-multibot] No se pudo enviar en ${room.chatId}:`, error?.message || error)
  }
}

async function broadcastRaceText(carrera, phase, text) {
  const keyProperty = phase === 'race' ? 'raceKey' : 'lobbyKey'
  const ownerProperty = phase === 'race' ? 'raceOwnerConn' : 'lobbyOwnerConn'

  for (const room of carrera.salas.values()) {
    await editOrSend(room, keyProperty, ownerProperty, text)
    if (DELAY_ENTRE_GRUPOS > 0) await sleep(DELAY_ENTRE_GRUPOS)
  }
}

// ─── EMBLEMA VECTORIAL Y MENSAJERÍA RICH ──────────────────────────────────────
/**
 * Genera y cachea una miniatura JPEG vectorial (256x256, 4:4:4) de la bandera de carrera
 * integrada al tono #1c232b de la tarjeta citada de WhatsApp.
 */
export async function getRaceLogoThumbBuf() {
  if (Buffer.isBuffer(cachedRaceLogoBuf) && cachedRaceLogoBuf.length >= 100) {
    return cachedRaceLogoBuf
  }
  try {
    const sharpMod = (await import('sharp')).default
    const buf = await sharpMod(Buffer.from(RACE_LOGO_SVG, 'utf8'))
      .resize(256, 256, { kernel: 'lanczos3' })
      .jpeg({ quality: 96, chromaSubsampling: '4:4:4' })
      .toBuffer()
    if (Buffer.isBuffer(buf) && buf.length >= 100) {
      cachedRaceLogoBuf = buf
      return buf
    }
  } catch {}
  return null
}

/**
 * Envía una tarjeta nativa inline Rich (botForwardedMessage -> richResponseMessage)
 * con soporte para Markdown (#, ==highlight==) y tablas nativas (SUB.TABLE).
 */
export function buildNativeRichCard({
  submessages = [],
  botName = 'IKAI BOT',
  disclaimer = '',
  quoted = null,
} = {}) {
  patchBaileysForBotMetadata(proto)
  const quotedCtx = quoted?.key?.id
    ? {
        stanzaId: quoted.key.id,
        participant: quoted.key.participant || quoted.key.remoteJid || '',
        quotedMessage: quoted.message || {},
      }
    : {}

  return {
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: disclaimer || `🏁 Gran Premio · ${clipLine(botName, 22)}`,
        botResponseId: `race-ui-${makeUUID()}`,
        verificationMetadata: {
          proofs: [
            {
              version: 1,
              useCase: 1,
              signature: VERIFICATION_SIG_V1,
              certificateChain: VERIFICATION_CERTS_V1,
            },
          ],
        },
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          messageType: 1,
          submessages,
          contextInfo: {
            ...quotedCtx,
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: BOT_JID },
            forwardOrigin: 1,
          },
        },
      },
    },
  }
}

async function sendRichNative(conn, jid, submessages, { quoted = null, disclaimer = '', fallbackText = '' } = {}) {
  try {
    const rawMsg = buildNativeRichCard({
      submessages,
      botName: global.botname || 'IKAI BOT',
      disclaimer,
      quoted,
    })
    const msg = generateWAMessageFromContent(jid, rawMsg, { userJid: conn?.user?.id })
    return await conn.relayMessage(jid, msg.message, { messageId: msg.key.id })
  } catch (err) {
    if (fallbackText) {
      return await conn.reply(jid, fallbackText, quoted || undefined)
    }
    throw err
  }
}

/**
 * Construye el HTML5 animado en WebView (Night F1 Telemetry Circuit) reproduciendo
 * exactamente los keyframes reales de la carrera multijugador calculados por el servidor.
 */
export function buildRaceAnimationHtml({
  code,
  pilots,
  frames,
  winnerKey,
  totalPot,
  multiplier = PRECIO_GANANCIA,
}) {
  const safeData = safeInlineJson({
    code,
    pilots,
    frames,
    winnerKey,
    totalPot,
    multiplier,
    metaDist: META_DISTANCIA,
  })

  const canvasHeight = Math.max(168, Math.min(480, pilots.length * 46 + 44))
  const winnerPilot = pilots.find((p) => p.key === winnerKey) || pilots[0] || {}

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; user-select: none; -webkit-tap-highlight-color: transparent; }
  html, body { background: #0a0c12; color: #f1f5f9; font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; min-height: 100vh; }
  .gp-wrap { max-width: 480px; margin: 0 auto; padding: 12px 12px 26px; }
  .gp-hdr {
    display: flex; align-items: center; justify-content: space-between; gap: 10px;
    background: linear-gradient(135deg, #161b26 0%, #0f131c 100%);
    border: 1px solid rgba(255,255,255,0.09); border-radius: 16px; padding: 12px 14px; margin-bottom: 10px;
  }
  .gp-brand { display: flex; align-items: center; gap: 9px; }
  .gp-flag {
    width: 34px; height: 34px; border-radius: 10px; display: flex; align-items: center; justify-content: center;
    background: linear-gradient(135deg, #ff1e42, #b91c1c); font-size: 18px; box-shadow: 0 4px 14px rgba(255,30,66,0.35);
  }
  .gp-title { font-size: 15px; font-weight: 800; letter-spacing: 0.3px; color: #fff; }
  .gp-sub { font-size: 11px; color: #94a3b8; margin-top: 1px; }
  .gp-status {
    font-size: 11px; font-weight: 800; padding: 5px 10px; border-radius: 999px;
    background: rgba(250, 204, 21, 0.14); color: #facc15; border: 1px solid rgba(250,204,21,0.3);
    white-space: nowrap; font-variant-numeric: tabular-nums;
  }
  .gp-status.live { background: rgba(34, 197, 94, 0.16); color: #4ade80; border-color: rgba(34, 197, 94, 0.35); }
  .gp-status.done { background: rgba(255, 30, 66, 0.18); color: #ff6b81; border-color: rgba(255, 30, 66, 0.38); }
  .gp-hud {
    display: grid; grid-template-columns: repeat(3, 1fr); gap: 8px; margin-bottom: 10px;
  }
  .gp-stat {
    background: #131722; border: 1px solid rgba(255,255,255,0.07); border-radius: 12px; padding: 8px 10px; text-align: center;
  }
  .gp-stat-lbl { font-size: 10px; color: #94a3b8; text-transform: uppercase; letter-spacing: 0.7px; }
  .gp-stat-val { font-size: 14px; font-weight: 800; color: #f8fafc; margin-top: 2px; font-variant-numeric: tabular-nums; }
  .gp-track-box {
    background: #10141d; border: 1.5px solid #242c3d; border-radius: 16px; overflow: hidden;
    box-shadow: 0 12px 28px rgba(0,0,0,0.55); margin-bottom: 10px;
  }
  .gp-lights-bar {
    display: flex; align-items: center; justify-content: space-between;
    padding: 7px 12px; background: #171c28; border-bottom: 1px solid rgba(255,255,255,0.07);
  }
  .gp-lights { display: flex; gap: 6px; align-items: center; }
  .gp-bulb {
    width: 11px; height: 11px; border-radius: 50%; background: #2d3446; border: 1px solid #090b10; transition: all 0.15s;
  }
  .gp-bulb.red { background: #ff2442; box-shadow: 0 0 10px #ff2442; }
  .gp-bulb.green { background: #22c55e; box-shadow: 0 0 10px #22c55e; }
  .gp-ticker { font-size: 11.5px; font-weight: 700; color: #cbd5e1; white-space: nowrap; overflow: hidden; text-overflow: ellipsis; max-width: 245px; }
  .gp-canvas-scroll { max-height: 360px; overflow-y: auto; }
  canvas { display: block; width: 100%; height: auto; }
  .gp-controls {
    display: grid; grid-template-columns: 1fr 1fr 84px; gap: 8px; margin-bottom: 10px;
  }
  .gp-btn {
    height: 38px; border-radius: 10px; border: 1px solid rgba(255,255,255,0.12);
    background: #191f2e; color: #f8fafc; font-size: 12.5px; font-weight: 700; cursor: pointer;
    display: flex; align-items: center; justify-content: center; gap: 5px;
  }
  .gp-btn:active { transform: scale(0.97); }
  .gp-btn.primary { background: #ff1e42; border-color: #ff1e42; color: #fff; }
  .gp-podium {
    display: none; background: linear-gradient(135deg, rgba(250,204,21,0.14), rgba(255,30,66,0.12));
    border: 1px solid rgba(250,204,21,0.35); border-radius: 14px; padding: 11px 13px; margin-bottom: 10px;
  }
  .gp-podium.show { display: block; animation: popIn 0.35s ease; }
  @keyframes popIn { from { opacity: 0; transform: translateY(6px); } to { opacity: 1; transform: translateY(0); } }
  .gp-podium-top { font-size: 13.5px; font-weight: 800; color: #fde047; margin-bottom: 3px; }
  .gp-podium-sub { font-size: 12px; color: #e2e8f0; }
  .gp-board {
    background: #131722; border: 1px solid rgba(255,255,255,0.08); border-radius: 14px; padding: 10px 12px;
  }
  .gp-board-hdr { font-size: 11px; font-weight: 800; color: #94a3b8; letter-spacing: 0.7px; text-transform: uppercase; margin-bottom: 8px; }
  .gp-row {
    display: grid; grid-template-columns: 26px 24px 1fr auto; align-items: center; gap: 8px;
    padding: 6px 0; border-top: 1px solid rgba(255,255,255,0.06); font-size: 12.5px;
  }
  .gp-row:first-of-type { border-top: 0; }
  .gp-rank { font-weight: 800; color: #cbd5e1; text-align: center; }
  .gp-name { font-weight: 700; color: #f8fafc; overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  .gp-name small { display: block; font-size: 10px; font-weight: 500; color: #94a3b8; }
  .gp-pct { font-weight: 800; font-size: 12px; color: #38bdf8; font-variant-numeric: tabular-nums; text-align: right; }
</style>
</head>
<body>
<div class="gp-wrap">
  <div class="gp-hdr">
    <div class="gp-brand">
      <div class="gp-flag">🏁</div>
      <div>
        <div class="gp-title">GRAN PREMIO #${escapeHtml(code)}</div>
        <div class="gp-sub">${pilots.length} pilotos • Premio x${multiplier}</div>
      </div>
    </div>
    <div class="gp-status" id="gpStatus">SEMÁFORO</div>
  </div>

  <div class="gp-hud">
    <div class="gp-stat"><div class="gp-stat-lbl">Vuelta</div><div class="gp-stat-val" id="hudFrame">0/${frames.length}</div></div>
    <div class="gp-stat"><div class="gp-stat-lbl">Líder</div><div class="gp-stat-val" id="hudLeader">—</div></div>
    <div class="gp-stat"><div class="gp-stat-lbl">Bote</div><div class="gp-stat-val">${escapeHtml(formatCoins(totalPot))} 🪙</div></div>
  </div>

  <div class="gp-track-box">
    <div class="gp-lights-bar">
      <div class="gp-lights" id="gpLights">
        <span class="gp-bulb red"></span><span class="gp-bulb"></span><span class="gp-bulb"></span>
      </div>
      <div class="gp-ticker" id="gpTicker">Preparando parrilla de salida...</div>
    </div>
    <div class="gp-canvas-scroll">
      <canvas id="gpCanvas" width="440" height="${canvasHeight}"></canvas>
    </div>
  </div>

  <div class="gp-controls">
    <button type="button" class="gp-btn primary" id="btnReplay">↺ Repetir</button>
    <button type="button" class="gp-btn" id="btnToggle">⏸ Pausar</button>
    <button type="button" class="gp-btn" id="btnSpeed">1x</button>
  </div>

  <div class="gp-podium" id="gpPodium">
    <div class="gp-podium-top">🏆 GANADOR: ${escapeHtml(winnerPilot.emoji || '🏎️')} ${escapeHtml(winnerPilot.name || 'Piloto')}</div>
    <div class="gp-podium-sub">${winnerPilot.prize > 0 ? `Premio acreditado: +${escapeHtml(formatCoins(winnerPilot.prize))} coins` : 'El Bot oficial ganó esta ronda'}</div>
  </div>

  <div class="gp-board">
    <div class="gp-board-hdr">Clasificación en Vivo</div>
    <div id="gpLeaderboard"></div>
  </div>
</div>

<script>
(function(){
  var DATA = ${safeData};
  var cv = document.getElementById('gpCanvas');
  var ctx = cv.getContext('2d');
  var statusEl = document.getElementById('gpStatus');
  var tickerEl = document.getElementById('gpTicker');
  var hudFrame = document.getElementById('hudFrame');
  var hudLeader = document.getElementById('hudLeader');
  var podiumEl = document.getElementById('gpPodium');
  var lbEl = document.getElementById('gpLeaderboard');
  var bulbs = document.getElementById('gpLights').children;
  var btnReplay = document.getElementById('btnReplay');
  var btnToggle = document.getElementById('btnToggle');
  var btnSpeed = document.getElementById('btnSpeed');

  var W = cv.width, H = cv.height;
  var PAD_TOP = 22, PAD_BOT = 22, LANE_H = (H - PAD_TOP - PAD_BOT) / Math.max(1, DATA.pilots.length);
  var START_X = 40, FINISH_X = W - 36;
  var totalFrames = Math.max(1, DATA.frames.length);

  var state = { phase: 'lights', t: 0, cursor: 0, speed: 1, paused: false, lastTs: 0 };
  var confetti = [];

  function spawnConfetti() {
    confetti = [];
    var cols = ['#ff2e55','#facc15','#22c55e','#38bdf8','#ffffff'];
    for (var i = 0; i < 42; i++) {
      confetti.push({
        x: FINISH_X - 30 + (Math.random() - 0.5) * 80,
        y: Math.random() * H,
        vx: (Math.random() - 0.5) * 3.4,
        vy: -1.5 - Math.random() * 2.5,
        c: cols[i % cols.length],
        s: 3 + Math.random() * 4
      });
    }
  }

  function setBulbs(mode) {
    for (var i = 0; i < bulbs.length; i++) {
      bulbs[i].className = 'gp-bulb' + (mode === 'green' ? ' green' : (i <= mode ? ' red' : ''));
    }
  }

  function drawCurb(y, h) {
    var seg = 18;
    for (var x = 0; x < W; x += seg) {
      ctx.fillStyle = (Math.floor(x / seg) % 2 === 0) ? '#ef4444' : '#f8fafc';
      ctx.fillRect(x, y, seg, h);
    }
  }

  function drawTrack(scrollOff) {
    ctx.fillStyle = '#0d1118';
    ctx.fillRect(0, 0, W, H);
    drawCurb(PAD_TOP - 6, 6);
    drawCurb(H - PAD_BOT, 6);

    for (var i = 0; i < DATA.pilots.length; i++) {
      var y = PAD_TOP + i * LANE_H;
      ctx.fillStyle = (i % 2 === 0) ? '#151b26' : '#19202d';
      ctx.fillRect(0, y, W, LANE_H);
      if (i < DATA.pilots.length - 1) {
        ctx.strokeStyle = 'rgba(255,255,255,0.22)';
        ctx.lineWidth = 1.5;
        ctx.setLineDash([12, 12]);
        ctx.lineDashOffset = -scrollOff;
        ctx.beginPath();
        ctx.moveTo(0, y + LANE_H);
        ctx.lineTo(W, y + LANE_H);
        ctx.stroke();
        ctx.setLineDash([]);
      }
      ctx.fillStyle = 'rgba(148,163,184,0.35)';
      ctx.font = 'bold 10px sans-serif';
      ctx.fillText('#' + (i + 1), 8, y + LANE_H * 0.58);
    }

    ctx.strokeStyle = 'rgba(255,255,255,0.28)';
    ctx.lineWidth = 2;
    ctx.setLineDash([4, 4]);
    ctx.beginPath(); ctx.moveTo(START_X, PAD_TOP); ctx.lineTo(START_X, H - PAD_BOT); ctx.stroke();
    ctx.setLineDash([]);

    var sq = 6;
    for (var ry = PAD_TOP; ry < H - PAD_BOT; ry += sq) {
      for (var cx = 0; cx < 2; cx++) {
        ctx.fillStyle = ((Math.floor((ry - PAD_TOP) / sq) + cx) % 2 === 0) ? '#fff' : '#0f172a';
        ctx.fillRect(FINISH_X + cx * sq, ry, sq, Math.min(sq, H - PAD_BOT - ry));
      }
    }
  }

  function drawCar(pilot, idx, pct, isBoost, isWinner) {
    var y = PAD_TOP + idx * LANE_H + LANE_H * 0.5;
    var x = START_X + (FINISH_X - START_X - 18) * (pct / 100);
    var col = pilot.color || '#38bdf8';

    if (isBoost || isWinner) {
      ctx.fillStyle = isWinner ? '#facc15' : '#fb923c';
      for (var f = 0; f < 3; f++) {
        var fl = 6 + Math.random() * 11;
        ctx.beginPath();
        ctx.moveTo(x - 14, y - 3 + f * 3);
        ctx.lineTo(x - 14 - fl, y - 1 + f * 3);
        ctx.lineTo(x - 14, y + 1 + f * 3);
        ctx.fill();
      }
    }

    ctx.fillStyle = 'rgba(0,0,0,0.45)';
    ctx.fillRect(x - 15, y + 8, 30, 5);
    ctx.fillStyle = col;
    ctx.fillRect(x - 15, y - 7, 28, 14);
    ctx.fillRect(x + 11, y - 4, 8, 8);
    ctx.fillStyle = '#0f172a';
    ctx.fillRect(x - 5, y - 5, 11, 10);
    ctx.fillStyle = '#93c5fd';
    ctx.fillRect(x + 2, y - 4, 5, 8);
    ctx.fillStyle = '#020617';
    ctx.fillRect(x - 12, y - 9, 7, 3);
    ctx.fillRect(x - 12, y + 6, 7, 3);
    ctx.fillRect(x + 5, y - 9, 7, 3);
    ctx.fillRect(x + 5, y + 6, 7, 3);

    ctx.fillStyle = isWinner ? '#fde047' : '#f1f5f9';
    ctx.font = 'bold 10px sans-serif';
    ctx.fillText(pilot.shortName, Math.min(x + 22, W - 92), y + 4);
  }

  function renderLeaderboard(curPositions, isDone) {
    var list = DATA.pilots.map(function(p) {
      return { p: p, pct: curPositions[p.key] || 0 };
    }).sort(function(a, b) {
      if (isDone && a.p.key === DATA.winnerKey) return -1;
      if (isDone && b.p.key === DATA.winnerKey) return 1;
      return b.pct - a.pct;
    });
    if (list[0]) hudLeader.textContent = list[0].p.emoji + ' ' + list[0].p.shortName;

    var medals = ['🥇', '🥈', '🥉'];
    var html = '';
    for (var i = 0; i < list.length; i++) {
      var item = list[i], p = item.p;
      var rk = medals[i] || ((i + 1) + '°');
      var reward = isDone && p.key === DATA.winnerKey && p.prize > 0 ? ' • +' + p.prizeFmt + ' 🪙' : '';
      html += '<div class="gp-row">' +
        '<div class="gp-rank">' + rk + '</div>' +
        '<div>' + p.emoji + '</div>' +
        '<div class="gp-name">' + p.nameEsc + '<small>' + p.metaEsc + reward + '</small></div>' +
        '<div class="gp-pct">' + Math.round(item.pct) + '%</div>' +
      '</div>';
    }
    lbEl.innerHTML = html;
  }

  function restart() {
    state.phase = 'lights';
    state.t = 0;
    state.cursor = 0;
    state.paused = false;
    state.lastTs = 0;
    btnToggle.textContent = '⏸ Pausar';
    podiumEl.className = 'gp-podium';
    statusEl.className = 'gp-status';
    statusEl.textContent = 'SEMÁFORO';
    tickerEl.textContent = 'Semáforo en rojo... ¡Listos!';
    setBulbs(0);
    confetti = [];
  }

  function loop(ts) {
    if (!state.lastTs) state.lastTs = ts;
    var dt = Math.min(0.05, (ts - state.lastTs) / 1000) * (state.paused ? 0 : state.speed);
    state.lastTs = ts;

    var curPositions = {};
    var curEvents = {};
    var isDone = false;

    if (state.phase === 'lights') {
      state.t += dt;
      if (state.t < 0.45) setBulbs(0);
      else if (state.t < 0.9) setBulbs(1);
      else if (state.t < 1.35) setBulbs(2);
      else {
        setBulbs('green');
        state.phase = 'race';
        state.cursor = 0;
        statusEl.className = 'gp-status live';
        statusEl.textContent = 'EN VIVO';
        tickerEl.textContent = '🟢 ¡SALIDA LIMPIA! Aceleran a fondo';
      }
      for (var i = 0; i < DATA.pilots.length; i++) curPositions[DATA.pilots[i].key] = 0;
      hudFrame.textContent = '0/' + totalFrames;
      drawTrack(0);
    } else if (state.phase === 'race') {
      state.cursor += dt * 1.85;
      var fIdx = Math.min(totalFrames - 1, Math.floor(state.cursor));
      var nextIdx = Math.min(totalFrames - 1, fIdx + 1);
      var alpha = state.cursor - Math.floor(state.cursor);
      var frA = DATA.frames[fIdx] || DATA.frames[0];
      var frB = DATA.frames[nextIdx] || frA;
      curEvents = (frB && frB.events) || {};

      for (var j = 0; j < DATA.pilots.length; j++) {
        var k = DATA.pilots[j].key;
        var a = (frA && frA.pct && frA.pct[k]) || 0;
        var b = (frB && frB.pct && frB.pct[k]) || a;
        curPositions[k] = a + (b - a) * alpha;
      }

      hudFrame.textContent = Math.min(totalFrames, fIdx + 1) + '/' + totalFrames;
      if (frB && frB.headline) tickerEl.textContent = frB.headline;
      drawTrack(state.cursor * 48);

      if (state.cursor >= totalFrames - 1) {
        state.phase = 'done';
        isDone = true;
        statusEl.className = 'gp-status done';
        statusEl.textContent = 'FINALIZADA';
        tickerEl.textContent = '🏁 ¡Foto finish! Carrera completada';
        podiumEl.className = 'gp-podium show';
        spawnConfetti();
      }
    } else {
      isDone = true;
      var lastFr = DATA.frames[totalFrames - 1] || {};
      curPositions = lastFr.pct || {};
      curEvents = lastFr.events || {};
      hudFrame.textContent = totalFrames + '/' + totalFrames;
      drawTrack(totalFrames * 48);
    }

    for (var pIdx = 0; pIdx < DATA.pilots.length; pIdx++) {
      var pilot = DATA.pilots[pIdx];
      var pct = curPositions[pilot.key] || 0;
      var evTxt = curEvents[pilot.key] || '';
      drawCar(pilot, pIdx, pct, evTxt.indexOf('NITRO') !== -1, isDone && pilot.key === DATA.winnerKey);
    }

    for (var cIdx = 0; cIdx < confetti.length; cIdx++) {
      var cf = confetti[cIdx];
      cf.x += cf.vx; cf.y += cf.vy; cf.vy += 0.14;
      ctx.fillStyle = cf.c;
      ctx.fillRect(cf.x, cf.y, cf.s, cf.s);
    }

    renderLeaderboard(curPositions, isDone);
    requestAnimationFrame(loop);
  }

  btnReplay.onclick = restart;
  btnToggle.onclick = function() {
    state.paused = !state.paused;
    btnToggle.textContent = state.paused ? '▶ Seguir' : '⏸ Pausar';
  };
  btnSpeed.onclick = function() {
    state.speed = state.speed === 1 ? 2 : 1;
    btnSpeed.textContent = state.speed + 'x';
  };

  restart();
  requestAnimationFrame(loop);
})();
</script>
</body>
</html>`
}

/**
 * Construye el mensaje Rich interactivo (FOAIDNixelButtonSheets) con vista previa limpia
 * del podio + logo vectorial de carreras, evitando la cabecera de Meta AI.
 */
export function buildRaceRichMessage({
  code,
  pilots = [],
  winner = {},
  quoteThumbBuf = null,
  subtitle = '',
  htmlPayload = '',
  botName = 'IKAI BOT',
  participantJid = '',
  quotedMessageFallback = null,
  stanzaIdFallback = '',
} = {}) {
  patchBaileysForBotMetadata(proto)

  const responseId = `race-${makeUUID()}`
  const totalPot = pilots.reduce((acc, p) => acc + normalizeCoins(p.apuesta || 0), 0)
  const prizeTxt = winner?.prize > 0 ? `+${formatCoins(winner.prize)} 🪙` : 'Bot Oficial'
  const quoteCaption = [
    `🏁 Gran Premio #${code} • Finalizada`,
    `🏆 ${winner?.emoji || '🏎️'} ${clipLine(winner?.name || 'Ganador', 28)} (${prizeTxt})`,
    `👥 ${pilots.length} pilotos • 💰 Bote ${formatCoins(totalPot)} 🪙`,
  ].join('\n')

  const unifiedObj = buildUnifiedPayload({
    id: responseId,
    buttonText: `🏎️ VER ANIMACIÓN DE CARRERA (${pilots.length})`,
    tabHeader: `🏁 Gran Premio #${code}`,
    htmlPayload,
  })
  const unifiedBuffer = Buffer.from(JSON.stringify(unifiedObj), 'utf8')

  const disclaimerText = `🏁 Gran Premio · ${clipLine(botName, 22)}`
  const useLogoQuote = Buffer.isBuffer(quoteThumbBuf) && quoteThumbBuf.length >= 100
  const quoteStanzaId = useLogoQuote ? `RACE-${Date.now()}` : (stanzaIdFallback || `RACE-${Date.now()}`)
  const quotedMsg = useLogoQuote
    ? {
        imageMessage: {
          mimetype: 'image/jpeg',
          width: 256,
          height: 256,
          caption: quoteCaption,
          jpegThumbnail: quoteThumbBuf,
        },
      }
    : (quotedMessageFallback || { conversation: quoteCaption })

  const sharedQuoteContext = {
    stanzaId: quoteStanzaId,
    participant: participantJid,
    quotedMessage: quotedMsg,
  }

  return {
    messageContextInfo: {
      threadId: [],
      deviceListMetadata: {
        senderKeyIndexes: [],
        recipientKeyIndexes: [],
      },
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: disclaimerText,
        capabilityMetadata: {
          capabilities: new Array(50).fill(0),
        },
        richResponseSourcesMetadata: {
          sources: [
            {
              provider: 0,
              sourceQuery: `Gran Premio #${code}`,
              citationNumber: 1,
              sourceTitle: `🏁 Gran Premio #${code}`,
            },
          ],
        },
        botResponseId: responseId,
        verificationMetadata: {
          proofs: [
            {
              version: 1,
              useCase: 1,
              signature: VERIFICATION_SIG_V47,
              certificateChain: VERIFICATION_CERTS_V47,
            },
          ],
        },
        botMessageOriginMetadata: { origins: [] },
        botGroupMetadata: {
          participantsMetadata: [{ botFbid: DEFAULT_BOT_FBID }],
        },
        botRenderingConfigMetadata: {
          bloksVersioningId: DEFAULT_BLOKS_VER,
          pixelDensity: 1.7000000476837158,
        },
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          submessages: [
            {
              messageType: 2,
              messageText: subtitle,
            },
          ],
          messageType: 1,
          unifiedResponse: { data: unifiedBuffer },
          contextInfo: {
            ...sharedQuoteContext,
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: BOT_JID },
            expiration: 0,
            forwardOrigin: 4,
            quotedType: 0,
            botMessageSharingInfo: {
              botEntryPointOrigin: 0,
              forwardScore: 1,
            },
          },
        },
      },
    },
  }
}

async function sendRaceRichAnimation(conn, jid, params) {
  const rawMsg = buildRaceRichMessage(params)
  const msg = generateWAMessageFromContent(jid, rawMsg, { userJid: conn?.user?.id })
  return await conn.relayMessage(jid, msg.message, { messageId: msg.key.id })
}

// ─── FORMATO DE LOBBY Y PISTA EN VIVO ──────────────────────────────────────────
function buildLobbyText(carrera) {
  const players = Object.values(carrera.jugadores).filter((p) => !p.esBot)
  const list = players.length
    ? players
        .map(
          (p) =>
            `> ${p.emoji} *${p.nombre}* — _${formatCoins(p.apuesta)} 🪙_\n` +
            `>   └ ${p.grupoNombre} · ${p.botNombre}`
        )
        .join('\n')
    : '_Esperando pilotos..._ ⏳'

  return [
    `🏁 *GRAN PREMIO GLOBAL #${raceCode(carrera)}* 🏁`,
    `━━━━━━━━━━━━━━━━━━━━━━━`,
    `⏱️ *Salida en:* ${getRemainingSeconds(carrera)}s  |  🏆 *Premio:* x${PRECIO_GANANCIA}`,
    `👥 *Pilotos:* ${players.length}/${MAX_JUGADORES}  |  🌍 *Salas:* ${countDistinctGroups(carrera)}  |  🤖 *Bots:* ${countDistinctBots(carrera)}`,
    ``,
    `*PARRILLA DE SALIDA:*`,
    list,
    ``,
    `📌 *Únete:* \`.carrera <emoji> <apuesta>\``,
    `⚡ *Arrancar ya:* \`.carrera ya\``,
    `🚗 *Vehículos:* ${EMOJIS_VALIDOS.join(' ')}`,
    `━━━━━━━━━━━━━━━━━━━━━━━`,
  ].join('\n')
}

async function updateLobbyMessages(carrera) {
  if (!carrera || carrera.enCurso || carrera.finalizada) return
  await broadcastRaceText(carrera, 'lobby', buildLobbyText(carrera))
}

function renderProgressBar(distanceTravelled) {
  const clamped = Math.max(0, Math.min(META_DISTANCIA, distanceTravelled))
  const filled = Math.round((clamped / META_DISTANCIA) * TRACK_BAR_LEN)
  return `\`[${'█'.repeat(filled)}${'░'.repeat(TRACK_BAR_LEN - filled)}]\` 🏁`
}

function renderRankedRaceBoard(carrera, positions, events = {}) {
  const medals = ['🥇', '🥈', '🥉']
  const ordered = Object.entries(carrera.jugadores).sort(([kA, pA], [kB, pB]) => {
    if (pA.gano && !pB.gano) return -1
    if (!pA.gano && pB.gano) return 1
    return (positions[kB] || 0) - (positions[kA] || 0)
  })

  return ordered
    .map(([playerKey, player], idx) => {
      const dist = positions[playerKey] || 0
      const pct = Math.min(100, Math.round((dist / META_DISTANCIA) * 100))
      const medal = medals[idx] || `*${idx + 1}°*`
      const tag = events[playerKey] ? `  ${events[playerKey]}` : ''
      return `${medal} ${player.emoji} *${player.nombre}* _(${pct}%)_${tag}\n   ${renderProgressBar(dist)}`
    })
    .join('\n')
}

function buildStartText(carrera, positions) {
  const pot = Object.values(carrera.jugadores).reduce((acc, p) => acc + normalizeCoins(p.apuesta || 0), 0)
  return [
    `🚦 *GRAN PREMIO #${raceCode(carrera)} — ¡LUZ VERDE!* 🟢`,
    `━━━━━━━━━━━━━━━━━━━━━━━`,
    `🌍 *Salas:* ${countDistinctGroups(carrera)}  |  🤖 *Bots:* ${countDistinctBots(carrera)}  |  💰 *Bote:* ${formatCoins(pot)} 🪙`,
    ``,
    renderRankedRaceBoard(carrera, positions),
    ``,
    `_¡Arrancan los motores! Actualizando posiciones en vivo..._`,
  ].join('\n')
}

function buildProgressText(carrera, positions, frame, events, headline = '') {
  const pot = Object.values(carrera.jugadores).reduce((acc, p) => acc + normalizeCoins(p.apuesta || 0), 0)
  return [
    `🏎️ *GRAN PREMIO #${raceCode(carrera)} — EN VIVO* 🔴`,
    `━━━━━━━━━━━━━━━━━━━━━━━`,
    renderRankedRaceBoard(carrera, positions, events),
    `━━━━━━━━━━━━━━━━━━━━━━━`,
    headline ? `📢 ${headline}` : `⏱️ Vuelta *${frame}*  |  💰 Bote: *${formatCoins(pot)} 🪙*`,
  ].join('\n')
}

// ─── APUESTAS Y ESTADÍSTICAS ───────────────────────────────────────────────────
function refundPlayer(player) {
  if (!player || player.esBot || player.reembolsado) return
  const user = ensureUserData(player.dataUserId, player.nombre)
  user.coin = normalizeCoins(user.coin) + normalizeCoins(player.apuesta)
  player.reembolsado = true
}

function refundAllPlayers(carrera) {
  for (const player of Object.values(carrera.jugadores)) {
    refundPlayer(player)
  }
}

function settleRace(carrera, winnerKey) {
  const winner = carrera.jugadores[winnerKey]
  if (!winner) throw new Error('No existe el ganador de la carrera.')

  let resultText = `> 🏆 *¡GANÓ ${winner.nombre} CON ${winner.emoji}!*\n`

  for (const [playerKey, player] of Object.entries(carrera.jugadores)) {
    if (player.esBot) {
      if (playerKey === winnerKey) {
        resultText += '> 🤖 El Bot oficial ganó la partida.\n'
      }
      continue
    }

    const user = ensureUserData(player.dataUserId, player.nombre)
    user.carrera.juegos += 1

    if (playerKey === winnerKey) {
      const prize = Math.floor(player.apuesta * PRECIO_GANANCIA)
      user.coin = normalizeCoins(user.coin) + prize
      user.carrera.victorias += 1
      user.carrera.gananciasTotal = normalizeCoins(user.carrera.gananciasTotal) + prize
      player.gano = true
      player.premio = prize
      resultText += `> 💰 *${player.nombre}* recibe *+${formatCoins(prize)} coins*.\n`
    } else {
      user.carrera.perdidas += 1
      user.carrera.perdidasTotal = normalizeCoins(user.carrera.perdidasTotal) + player.apuesta
    }
  }

  carrera.liquidada = true
  return resultText
}

// ─── MOTOR DE SIMULACIÓN Y CARRERA ─────────────────────────────────────────────
/**
 * Simula paso a paso o en bucle en vivo registrando keyframes para el replay Rich HTML5.
 */
async function iniciarCarrera(raceId) {
  const carrera = getActiveRace()
  if (!carrera || carrera.id !== raceId || carrera.enCurso || carrera.iniciando) return

  carrera.iniciando = true
  if (carrera.timeoutId) {
    clearTimeout(carrera.timeoutId)
    carrera.timeoutId = null
  }

  const realPlayers = countRealPlayers(carrera)
  if (realPlayers === 0) {
    estado.cooldownCreacion.delete(carrera.creatorId)
    await broadcastRaceText(carrera, 'lobby', '🚫 *Carrera global cancelada.* No hubo participantes.')
    releaseRace(carrera)
    return
  }

  carrera.enCurso = true

  if (realPlayers < MIN_CARRILES) {
    const usedEmojis = new Set(Object.values(carrera.jugadores).map((p) => p.emoji))
    const available = EMOJIS_VALIDOS.filter((e) => !usedEmojis.has(e))
    const botEmoji = available[Math.floor(Math.random() * available.length)] || '🚓'
    const botKey = `bot_${carrera.id}`

    carrera.jugadores[botKey] = {
      playerKey: botKey,
      dataUserId: botKey,
      aliases: [botKey],
      emoji: botEmoji,
      apuesta: 0,
      nombre: '🤖 Bot Rival',
      grupoNombre: 'Paddock AI',
      botId: 'sistema',
      botNombre: 'Sistema',
      gano: false,
      esBot: true,
      premio: 0,
    }
  }

  const positions = {}
  for (const playerKey of Object.keys(carrera.jugadores)) {
    positions[playerKey] = 0
  }

  for (const room of carrera.salas.values()) {
    room.raceKey = room.lobbyKey
    room.raceOwnerConn = room.lobbyOwnerConn
  }

  const keyframes = []
  let winnerKey = null
  let prevLeaderKey = null
  let frame = 0

  await broadcastRaceText(carrera, 'race', buildStartText(carrera, positions))

  try {
    while (!winnerKey && frame < 60) {
      await sleep(DELAY_ANIMACION)
      frame += 1

      const arrivals = []
      const events = {}

      for (const playerKey of Object.keys(carrera.jugadores)) {
        if (positions[playerKey] >= META_DISTANCIA) continue
        const advance = Math.floor(Math.random() * 3) + 1
        positions[playerKey] = Math.min(META_DISTANCIA, positions[playerKey] + advance)

        if (advance === 3) events[playerKey] = '⚡ _NITRO_'
        else if (positions[playerKey] >= META_DISTANCIA - 2) events[playerKey] = '💨 _SPRINT_'

        if (positions[playerKey] >= META_DISTANCIA) {
          arrivals.push(playerKey)
        }
      }

      const sortedLeader = Object.keys(carrera.jugadores).sort((a, b) => positions[b] - positions[a])[0]
      let headline = `⏱️ Vuelta ${frame}`
      if (prevLeaderKey && sortedLeader !== prevLeaderKey) {
        const lPlayer = carrera.jugadores[sortedLeader]
        events[sortedLeader] = '🔥 _ADELANTA!_'
        headline = `🔥 ¡${lPlayer.emoji} ${lPlayer.nombre} toma el liderato!`
      } else if (events[sortedLeader]?.includes('NITRO')) {
        const lPlayer = carrera.jugadores[sortedLeader]
        headline = `⚡ ¡${lPlayer.emoji} ${lPlayer.nombre} activa Nitro!`
      }
      prevLeaderKey = sortedLeader

      if (arrivals.length > 0) {
        winnerKey = arrivals[Math.floor(Math.random() * arrivals.length)]
        carrera.jugadores[winnerKey].gano = true
        events[winnerKey] = '🏁 _¡META!_'
        headline = `🏆 ¡${carrera.jugadores[winnerKey].emoji} ${carrera.jugadores[winnerKey].nombre} cruza la meta!`
      }

      const pctSnapshot = {}
      for (const k of Object.keys(carrera.jugadores)) {
        pctSnapshot[k] = Math.round((positions[k] / META_DISTANCIA) * 100)
      }
      keyframes.push({ frame, pct: pctSnapshot, events: { ...events }, headline })

      if (winnerKey) break

      await broadcastRaceText(
        carrera,
        'race',
        buildProgressText(carrera, positions, frame, events, headline)
      )
    }

    if (!winnerKey) {
      const candidates = Object.keys(carrera.jugadores)
      winnerKey = candidates[Math.floor(Math.random() * candidates.length)]
      positions[winnerKey] = META_DISTANCIA
      carrera.jugadores[winnerKey].gano = true
      const pctSnapshot = {}
      for (const k of candidates) pctSnapshot[k] = Math.round((positions[k] / META_DISTANCIA) * 100)
      keyframes.push({ frame: frame + 1, pct: pctSnapshot, events: { [winnerKey]: '🏁 _¡META!_' }, headline: '🏆 ¡Foto finish!' })
    }

    const resultText = settleRace(carrera, winnerKey)
    const code = raceCode(carrera)

    const finalText = [
      `🏁 *GRAN PREMIO #${code} — FINALIZADA* 🏆`,
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      renderRankedRaceBoard(carrera, positions, { [winnerKey]: '🏆 _CAMPEÓN_' }),
      `━━━━━━━━━━━━━━━━━━━━━━━`,
      resultText.trim(),
      `\n🎬 _Abre la tarjeta Rich abajo para ver la animación completa en vivo._`,
    ].join('\n')

    await broadcastRaceText(carrera, 'race', finalText)

    const pilotsMeta = Object.entries(carrera.jugadores).map(([key, p], idx) => ({
      key,
      name: p.nombre,
      nameEsc: escapeHtml(p.nombre),
      shortName: clipLine(p.nombre, 14),
      emoji: p.emoji,
      color: VEHICLE_COLORS[p.emoji] || LANE_PALETTE[idx % LANE_PALETTE.length],
      apuesta: normalizeCoins(p.apuesta || 0),
      prize: normalizeCoins(p.premio || 0),
      prizeFmt: formatCoins(p.premio || 0),
      metaEsc: escapeHtml(p.esBot ? 'IA Oficial' : `${p.grupoNombre} · ${formatCoins(p.apuesta)} 🪙`),
    }))

    const totalPot = pilotsMeta.reduce((acc, p) => acc + p.apuesta, 0)
    const winnerMeta = pilotsMeta.find((p) => p.key === winnerKey) || pilotsMeta[0]
    const htmlPayload = buildRaceAnimationHtml({
      code,
      pilots: pilotsMeta,
      frames: keyframes,
      winnerKey,
      totalPot,
      multiplier: PRECIO_GANANCIA,
    })
    const quoteThumbBuf = await getRaceLogoThumbBuf()

    for (const room of carrera.salas.values()) {
      const conns = getRoomConnections(room)
      const conn = conns[0]
      if (!conn) continue
      try {
        await sendRaceRichAnimation(conn, room.chatId, {
          code,
          pilots: pilotsMeta,
          winner: winnerMeta,
          quoteThumbBuf,
          subtitle: `${finalText}`,
          htmlPayload,
          botName: global.botname || 'IKAI BOT',
          participantJid: quoteThumbBuf
            ? resolveQuoteParticipant(conn, room.lastMessage, room.chatId)
            : (room.lastMessage?.key?.participant || room.lastMessage?.sender || room.chatId),
          quotedMessageFallback: room.lastMessage?.message || null,
          stanzaIdFallback: room.lastMessage?.key?.id || '',
        })
      } catch (richErr) {
        console.warn(`[carrera-global-multibot] Replay Rich falló en ${room.chatId}:`, richErr?.message || richErr)
      }
      if (DELAY_ENTRE_GRUPOS > 0) await sleep(DELAY_ENTRE_GRUPOS)
    }
  } catch (error) {
    console.error('[carrera-global-multibot] Error durante la carrera:', error)
    estado.cooldownCreacion.delete(carrera.creatorId)
    if (!carrera.liquidada) refundAllPlayers(carrera)
    await broadcastRaceText(carrera, 'race', '💥 *La carrera falló y todas las apuestas fueron reembolsadas.*')
  } finally {
    releaseRace(carrera)
  }
}

// ─── COMANDOS AUXILIARES (NATIVE RICH CARDS) ──────────────────────────────────
async function showStatus(m, conn) {
  const carrera = getActiveRace()
  if (!carrera) {
    return sendRichNative(
      conn,
      m.chat,
      [
        { messageType: 2, messageText: `# 🏁 Gran Premio Global\n\nNo hay ninguna carrera activa en este momento.\n\n> Usa **.carrera <emoji> <apuesta>** para iniciar una nueva partida compartida.` },
      ],
      { quoted: m, fallbackText: '🏁 No hay una carrera global activa.\n\n> Crea una con: *.carrera 🏎️ 100*' }
    )
  }

  const players = Object.values(carrera.jugadores).filter((p) => !p.esBot)
  const rows = players.map((p) => ({
    items: [p.emoji, clipLine(p.nombre, 16), `${formatCoins(p.apuesta)} 🪙`, clipLine(p.grupoNombre, 14)],
    isHeading: false,
  }))

  const headerMsg = carrera.enCurso
    ? `# 🚦 Carrera #${raceCode(carrera)} en curso\n\n> 🌍 Salas: **${countDistinctGroups(carrera)}** | 🤖 Bots: **${countDistinctBots(carrera)}**`
    : `# 🏁 Parrilla abierta #${raceCode(carrera)}\n\n⏱️ Inicia en **${getRemainingSeconds(carrera)}s** (o usa **.carrera ya**)`

  const submessages = [{ messageType: 2, messageText: headerMsg }]
  if (rows.length > 0) {
    submessages.push({
      messageType: 4,
      tableMetadata: {
        title: `Pilotos inscritos (${players.length}/${MAX_JUGADORES})`,
        rows: [
          { items: ['Auto', 'Piloto', 'Apuesta', 'Grupo'], isHeading: true },
          ...rows,
        ],
      },
    })
  }

  return sendRichNative(conn, m.chat, submessages, {
    quoted: m,
    fallbackText: buildLobbyText(carrera),
  })
}

async function leaveRace(m, conn, identity) {
  const carrera = getActiveRace()
  if (!carrera) return m.reply('🏁 No hay una carrera global activa.')
  if (carrera.enCurso || carrera.iniciando) return m.reply('⚠️ No puedes retirarte porque la carrera ya comenzó.')

  const entry = findPlayerEntry(carrera, identity)
  if (!entry) return m.reply('⚠️ No estás participando en la carrera global.')

  refundPlayer(entry.player)
  delete carrera.jugadores[entry.playerKey]

  if (countRealPlayers(carrera) === 0) {
    estado.cooldownCreacion.delete(carrera.creatorId)
    releaseRace(carrera)
  } else {
    await updateLobbyMessages(carrera)
  }

  return conn.reply(
    m.chat,
    `↩️ *${entry.player.nombre}* salió de la carrera y recuperó *${formatCoins(entry.player.apuesta)} coins*.`,
    m
  )
}

async function showStats(m, conn, dataUserId) {
  const user = ensureUserData(dataUserId, m.pushName)
  const stats = user.carrera
  const winRate = stats.juegos > 0 ? ((stats.victorias / stats.juegos) * 100).toFixed(1) : '0.0'
  const net = stats.gananciasTotal - stats.perdidasTotal
  const name = m.pushName || user.name || 'Piloto'

  const submessages = [
    {
      messageType: 2,
      messageText: `# 📊 Estadísticas de Piloto\n\n==🏎️ ${clipLine(name, 26)}==\n💎 Balance actual: **${formatCoins(user.coin)} coins**`,
    },
    {
      messageType: 4,
      tableMetadata: {
        title: 'Historial en Gran Premio',
        rows: [
          { items: ['Métrica', 'Registro'], isHeading: true },
          { items: ['🏁 Carreras', String(stats.juegos)], isHeading: false },
          { items: ['✅ Victorias', `${stats.victorias} (${winRate}%)`], isHeading: false },
          { items: ['❌ Derrotas', String(stats.perdidas)], isHeading: false },
          { items: ['📈 Ganado', `+${formatCoins(stats.gananciasTotal)} 🪙`], isHeading: false },
          { items: ['📉 Apostado/Perdido', `-${formatCoins(stats.perdidasTotal)} 🪙`], isHeading: false },
          { items: ['💵 Balance Neto', `${net >= 0 ? '+' : ''}${formatCoins(net)} 🪙`], isHeading: false },
        ],
      },
    },
  ]

  const fallback = [
    `📊 *ESTADÍSTICAS DE CARRERA* 📊`,
    `💎 Coins: *${formatCoins(user.coin)}*`,
    `🏁 Carreras: *${stats.juegos}* | ✅ *${stats.victorias}* (${winRate}%) | ❌ *${stats.perdidas}*`,
    `💵 Neto: *${net >= 0 ? '+' : ''}${formatCoins(net)} coins*`,
  ].join('\n')

  return sendRichNative(conn, m.chat, submessages, { quoted: m, fallbackText: fallback })
}

async function showHelp(m, conn, command) {
  const submessages = [
    {
      messageType: 2,
      messageText:
        `# 🏁 Gran Premio Global Multibot\n\n` +
        `Compite en tiempo real entre **todos los grupos y sub-bots** del servidor.\n\n` +
        `> 📌 **Jugar:** \`.${command} <emoji> <apuesta>\`\n` +
        `> ⚡ **Ejemplo:** \`.${command} 🏎️ 100\``,
    },
    {
      messageType: 4,
      tableMetadata: {
        title: 'Reglas & Comandos',
        rows: [
          { items: ['Opción', 'Detalle'], isHeading: true },
          { items: ['🚗 Vehículos', EMOJIS_VALIDOS.join(' ')], isHeading: false },
          { items: ['🪙 Apuestas', `${MIN_APUESTA} — ${formatCoins(MAX_APUESTA)} coins`], isHeading: false },
          { items: ['🏆 Premio', `x${PRECIO_GANANCIA} tu apuesta`], isHeading: false },
          { items: ['⏱️ Espera', `${TIEMPO_ESPERA_UNION / 1000}s (o .${command} ya)`], isHeading: false },
          { items: ['📊 Stats / Sala', `.${command} stats | estado | salir`], isHeading: false },
        ],
      },
    },
  ]

  const fallback =
    `🏁 *GRAN PREMIO GLOBAL MULTIBOT*\n\n` +
    `> *Uso:* .${command} <emoji> <apuesta>\n` +
    `> *Ejemplo:* .${command} 🏎️ 100\n` +
    `> *Vehículos:* ${EMOJIS_VALIDOS.join(' ')}\n` +
    `> *Premio:* x${PRECIO_GANANCIA} (${MIN_APUESTA}–${formatCoins(MAX_APUESTA)} coins)\n` +
    `> *Otros:* .${command} ya | estado | salir | stats`

  return sendRichNative(conn, m.chat, submessages, { quoted: m, fallbackText: fallback })
}

async function startEarlyRace(m, identity, isAdmin = false) {
  const carrera = getActiveRace()
  if (!carrera) return m.reply('🏁 No hay ninguna carrera abierta para iniciar.')
  if (carrera.enCurso || carrera.iniciando) return m.reply(`⚠️ La carrera *#${raceCode(carrera)}* ya está en marcha.`)
  if (countRealPlayers(carrera) === 0) return m.reply('⚠️ Aún no hay pilotos inscritos.')

  const isCreator = normalizeJid(carrera.creatorId) === normalizeJid(identity.key)
  const isParticipant = Boolean(findPlayerEntry(carrera, identity))
  if (!isCreator && !isAdmin && !isParticipant) {
    return m.reply('⚠️ Solo quien creó la carrera, un piloto inscrito o un admin puede arrancarla.')
  }

  iniciarCarrera(carrera.id).catch((err) => {
    console.error('[carrera-global-multibot] Error en inicio manual:', err)
  })
}

function parseBetAndEmoji(input, currentCoins) {
  const trimmed = String(input || '').trim()
  if (!trimmed) return { emoji: '', betRaw: '' }

  const parts = trimmed.split(/\s+/).filter(Boolean)
  let rawEmoji = ''
  let rawBet = ''

  if (parts.length === 1) {
    const m1 = trimmed.match(/^([^\d\s]+)\s*(\d+|all|todo)$/i)
    const m2 = trimmed.match(/^(\d+|all|todo)\s*([^\d\s]+)$/i)
    if (m1) {
      rawEmoji = m1[1].trim()
      rawBet = m1[2].trim()
    } else if (m2) {
      rawBet = m2[1].trim()
      rawEmoji = m2[2].trim()
    } else {
      rawEmoji = trimmed
    }
  } else if (/^(\d+|all|todo)$/i.test(parts[0])) {
    rawBet = parts[0]
    rawEmoji = parts[1]
  } else {
    rawEmoji = parts[0]
    rawBet = parts[1]
  }

  if (/^(all|todo)$/i.test(rawBet)) {
    const cap = Math.min(normalizeCoins(currentCoins), MAX_APUESTA)
    rawBet = String(Math.floor(cap))
  }

  return { emoji: rawEmoji, betRaw: rawBet }
}

// ─── HANDLER PRINCIPAL ─────────────────────────────────────────────────────────
let handler = async (m, { conn, text, command, groupMetadata, isAdmin, isROwner }) => {
  const chatId = m.chat
  const identity = getIdentity(m)
  const dataUserId = identity.dataUserId || normalizeJid(m.sender)
  const input = String(text || '').trim()
  const lowerInput = input.toLowerCase()

  const user = ensureUserData(dataUserId, m.pushName)

  if (lowerInput === 'stats' || lowerInput === 'estadisticas') {
    return showStats(m, conn, dataUserId)
  }
  if (!input || lowerInput === 'ayuda' || lowerInput === 'reglas' || lowerInput === 'help') {
    return showHelp(m, conn, command)
  }
  if (lowerInput === 'estado' || lowerInput === 'status' || lowerInput === 'global') {
    return showStatus(m, conn)
  }
  if (lowerInput === 'salir' || lowerInput === 'leave') {
    return leaveRace(m, conn, identity)
  }
  if (lowerInput === 'ya' || lowerInput === 'start' || lowerInput === 'iniciar') {
    return startEarlyRace(m, identity, Boolean(isAdmin || isROwner))
  }

  const { emoji: parsedEmoji, betRaw: betText } = parseBetAndEmoji(input, user.coin)
  const normalizedInputEmoji = (parsedEmoji || '').replace(/[\uFE0F\u200D]/g, '')
  const validEmojisNormalized = EMOJIS_VALIDOS.map((e) => e.replace(/[\uFE0F\u200D]/g, ''))
  const emojiIndex = validEmojisNormalized.indexOf(normalizedInputEmoji)
  const selectedEmoji = emojiIndex !== -1 ? EMOJIS_VALIDOS[emojiIndex] : parsedEmoji

  if (!selectedEmoji || emojiIndex === -1) {
    const active = getActiveRace()
    const activeText = active && !active.enCurso
      ? `\n🌍 Hay una carrera activa con *${countRealPlayers(active)} piloto(s)*.`
      : ''

    return conn.reply(
      m.chat,
      [
        `🚫 *Vehículo no válido*`,
        `> *Usa:* .${command} <emoji> <apuesta>`,
        `> *Ejemplo:* .${command} 🏎️ 100`,
        `*Vehículos:* ${EMOJIS_VALIDOS.join(' ')}`,
        `*Límites:* ${MIN_APUESTA} — ${formatCoins(MAX_APUESTA)} coins (🏆 x${PRECIO_GANANCIA})${activeText}`,
      ].join('\n'),
      m
    )
  }

  if (!betText || !/^\d+$/.test(betText)) {
    return m.reply('❌ *La apuesta debe ser un número entero válido (o "todo").*')
  }

  const bet = Number(betText)
  if (!Number.isSafeInteger(bet) || bet < MIN_APUESTA || bet > MAX_APUESTA) {
    return m.reply(`❌ *Apuesta inválida*\n\n> Mínimo: ${MIN_APUESTA}\n> Máximo: ${formatCoins(MAX_APUESTA)}`)
  }

  if (normalizeCoins(user.coin) < bet) {
    return m.reply(
      `❌ *Fondos insuficientes*\n\n` +
      `> Tienes: ${formatCoins(user.coin)} coins\n` +
      `> Necesitas: ${formatCoins(bet)} coins`
    )
  }

  let carrera = getActiveRace()
  let justCreated = false

  if (!carrera) {
    const creation = await getOrCreateRace(identity)
    carrera = creation.carrera
    justCreated = creation.created

    if (!carrera && creation.cooldownRemaining > 0) {
      const minutes = Math.floor(creation.cooldownRemaining / 60_000)
      const seconds = Math.floor((creation.cooldownRemaining % 60_000) / 1_000)
      return m.reply(
        `⏳ *Cooldown de creación*\n\n` +
        `> Espera *${minutes}m ${seconds}s* antes de abrir otra carrera.\n` +
        `> _Si alguien ya abrió una partida, únete sin cooldown._`
      )
    }
  }

  if (carrera.enCurso || carrera.iniciando) {
    return m.reply(`⚠️ La carrera global *#${raceCode(carrera)}* ya comenzó.`)
  }

  const existingPlayer = findPlayerEntry(carrera, identity)
  if (existingPlayer) {
    return m.reply(`⚠️ Ya estás participando con ${existingPlayer.player.emoji}, aunque uses otro bot.`)
  }

  if (countRealPlayers(carrera) >= MAX_JUGADORES) {
    return m.reply(`🚫 La carrera global alcanzó el máximo de *${MAX_JUGADORES} pilotos*.`)
  }

  // Re-validación atómica al registrar (soporta saldos arbitrariamente grandes sin fallar con isSafeInteger)
  const currentCoins = normalizeCoins(user.coin)
  if (currentCoins < bet) {
    return m.reply(
      `❌ *Fondos insuficientes*\n\n` +
      `> Tienes: ${formatCoins(currentCoins)} coins\n` +
      `> Necesitas: ${formatCoins(bet)} coins`
    )
  }
  user.coin = Math.max(0, currentCoins - bet)

  const room = registerRoom(carrera, conn, chatId, m, groupMetadata)
  const name = m.pushName || user.name || dataUserId.split('@')[0]
  let playerKey = identity.key || dataUserId
  if (carrera.jugadores[playerKey]) {
    playerKey = `${playerKey}::${Date.now()}::${Math.random().toString(36).slice(2, 6)}`
  }

  const botId = getBotId(conn)
  carrera.jugadores[playerKey] = {
    playerKey,
    dataUserId,
    aliases: [...new Set([playerKey, dataUserId, ...identity.aliases].map(normalizeJid).filter(Boolean))],
    emoji: selectedEmoji,
    apuesta: bet,
    nombre: name,
    grupoId: chatId,
    grupoNombre: room.groupName,
    botId,
    botNombre: botId === getBotId(global.conn) ? 'Bot principal' : `Sub-bot ${botId.split('@')[0]}`,
    gano: false,
    esBot: false,
    reembolsado: false,
    premio: 0,
  }

  try {
    await updateLobbyMessages(carrera)

    if (!justCreated) {
      await conn.reply(
        m.chat,
        `✅ *${name}* se unió al Gran Premio *#${raceCode(carrera)}* con ${selectedEmoji} (*${formatCoins(bet)} 🪙*).`,
        m
      )
    }
  } catch (error) {
    refundPlayer(carrera.jugadores[playerKey])
    delete carrera.jugadores[playerKey]
    if (countRealPlayers(carrera) === 0) {
      estado.cooldownCreacion.delete(carrera.creatorId)
      releaseRace(carrera)
    }
    throw error
  }

  if (countRealPlayers(carrera) >= MAX_JUGADORES) {
    carrera.startsAt = Date.now() + 1_500
    if (carrera.timeoutId) clearTimeout(carrera.timeoutId)
    carrera.timeoutId = setTimeout(() => {
      iniciarCarrera(carrera.id).catch((err) => {
        console.error('[carrera-global-multibot] Error en inicio anticipado:', err)
      })
    }, 1_500)
    await updateLobbyMessages(carrera)
  }
}

handler.help = [
  'carrera <emoji> <apuesta>',
  'carrera ya',
  'carrera estado',
  'carrera salir',
  'carrera stats',
]
handler.tags = ['juegos', 'carreras', 'apuestas']
handler.command = ['carrera', 'carreras', 'race']
handler.group = true

export default handler
