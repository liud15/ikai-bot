/*
 * """"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
 * "           SISTEMA DE SUB-BOTS  IkaiBot-MD                  "
 * "a"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
 */

'use strict'

import {
  useMultiFileAuthState,
  DisconnectReason,
  makeCacheableSignalKeyStore,
  fetchLatestBaileysVersion,
  fetchLatestWaWebVersion,
  jidDecode,
  Browsers,
} from 'baileys'
import qrcode    from 'qrcode'
import NodeCache from 'node-cache'
import fs        from 'fs'
import path      from 'path'
import pino      from 'pino'
import chalk     from 'chalk'
import { fileURLToPath } from 'url'
import { makeWASocket } from '../../lib/simple.js'
import { recordInspectorMessage, cloneMessageShell } from '../../lib/message-inspector.js'
import { ensureWebSubbotServer } from '../../lib/web-subbot.js'
import { runStoreGc } from '../../lib/store.js'
import { buildParticipantStubMessage, evictRemovedParticipantsFromCache } from '../../lib/group-routing.js'
import { createBaileysDiagLogger, markDiagBotStatus, recordDiagCounter, recordThrottledError, registerDiagBot } from '../../lib/diag-logger.js'
import {
  fetchSafeWaVersion,
  shouldAllowHistorySync,
  trackSocketActivity,
  checkWatchdogSocketHealth,
  createSignalKeyCache,
  createSocketUserDevicesCache,
  classifyDisconnectReason,
  cleanCloseSocket,
  createDebouncedCredsSaver,
} from '../../lib/connection-guard.js'

//  Constantes de configuración 
const COOLDOWN_MS      = 90_000   // Tiempo mínimo entre vinculaciones (90 s)
const SB_BASE_DELAY    = 10_000   // Delay base de backoff (10 s — más conservador para evitar spam)
const SB_MAX_DELAY     = 300_000  // Delay máximo de backoff (5 min — reduce presión en la conexión)
const SB_MAX_RETRIES   = 10       // Máximo de reintentos con backoff antes de limpiar (10 intentos)
const WATCHDOG_INTERVAL= 90_000   // Intervalo del watchdog (90 s con sonda activa tras inactividad prolongada)
const MSG_STORE_LIMIT  = 50       // FIX: 50 es suficiente para retry requests, ahorra ~8MB x 40 subbots
const QR_MAX           = 3        // Máx. QRs antes de cancelar sesión
const QR_TTL_MS        = 44_000   // Tiempo de vida de cada QR (44 s)
const CODE_TTL_MS      = 300_000  // Tiempo antes de cancelar código sin usar (5 min) [legacy]
const LINK_TIMEOUT_MS  = 600_000  // Watchdog total de vinculación (10 min)  patrón bot referencia
const CODE_DELETE_MS   = 120_000  // Borrar mensaje de código tras 2 min

//  Textos de instrucciones 
const INSTRUCCIONES_QR =
  `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
  `*┊ 🎀 ${global.botname || 'IkaiBot-MD By Liu'} 🎀 ┊*\n` +
  `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
  `*\`[ 🌸 Conexión modo QR 🌸 ]\`*\n\n` +
  `> ˖⁺ _Sigue las *instrucciones*_ ⁺˖\n\n` +
  `*⬺* Click en los *3 puntos* (⋮)\n` +
  `*⬺* Toque *Dispositivos vinculados*\n` +
  `*⬺* Selecciona *Vincular un dispositivo*\n` +
  `*⬺* Escanea el código *QR*\n\n` +
  `> *Nota:* \`✿ Recuerda que no es recomendable usar tu cuenta principal ✿\``

const INSTRUCCIONES_CODE =
  `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
  `*┊ 🎀 ${global.botname || 'IkaiBot-MD By Liu'} 🎀 ┊*\n` +
  `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
  `*\`[ 🌸 Conexión modo Código 🌸 ]\`*\n\n` +
  `> ˖⁺ _Sigue las *instrucciones*_ ⁺˖\n\n` +
  `*⬺* Click en los *3 puntos* (⋮)\n` +
  `*⬺* Toque *Dispositivos vinculados*\n` +
  `*⬺* Selecciona *Vincular un dispositivo*\n` +
  `*⬺* Toque *Vincular con el número de teléfono*\n\n` +
  `> *Nota:* \`✿ Este Código solo funciona en el número que lo solicitó ✿\``

//  Rutas de sesiones 
const __filename    = fileURLToPath(import.meta.url)
const __dirname     = path.dirname(__filename)
const SESSIONS_ROOT = path.resolve(process.cwd(), global.jadi || 'JadiBots')

//  Estado global 
if (!Array.isArray(global.conns)) global.conns = []

//  Solicitudes de número pendientes (flujo interactivo) 
// Cuando el usuario usa !code sin argumento y no se puede resolver su LID,
// el bot le pregunta su número y espera la respuesta en este Map.
// Clave: m.sender (JID del usuario)  Valor: { command, m, conn, timer }
const pendingPhoneRequests = new Map()
const PENDING_TTL_MS = 120_000  // 2 minutos para responder

//  Utilidades de JID 

/**
 * Normaliza un JID quitando el sufijo de dispositivo multi-device.
 * Tolerante a @lid vs @s.whatsapp.net.
 * Ej: "123:5@s.whatsapp.net"   "123@s.whatsapp.net"
 */
function normalizeSubbotJid(jid = '') {
  if (!jid) return ''
  return String(jid).replace(/:\d+@/, '@')
}

/**
 * Decodifica un JID con sufijo de dispositivo y retorna el JID canónico.
 */
function decodeJid(jid) {
  if (!jid) return jid
  if (/:\d+@/gi.test(jid)) {
    const decoded = jidDecode(jid) || {}
    return (decoded.user && decoded.server)
      ? `${decoded.user}@${decoded.server}`
      : jid
  }
  return jid
}

/**
 * Verifica si un JID parece un LID de WhatsApp en lugar de un número telefónico real.
 *
 * WA usa el formato "NNNNNNNN:device@s.whatsapp.net" para JIDs normales.
 * Cuando envía un LID disfrazado como PN, el número base (sin :device) tiene
 * muchos más dígitos que un teléfono real E.164.
 *
 * IMPORTANTE: siempre se debe quitar el sufijo :device antes de comparar.
 *
 * @param {string} jid           - JID completo, p.ej. "191611979972779:0@s.whatsapp.net"
 * @param {string} expectedPhone - Número esperado (puro), p.ej. "51919655112"
 */
function isLidJid(jid = '', expectedPhone = '') {
  // Quitar dominio (@...) y sufijo de dispositivo (:N)
  const raw = jid.split('@')[0]          // "191611979972779:0"  o  "51919655112:19"
  const num = raw.split(':')[0]          // "191611979972779"    o  "51919655112"
  if (!num) return false

  // Si tenemos el teléfono esperado y el número base coincide   NO es un LID
  if (expectedPhone && num === expectedPhone) return false

  // Si tenemos el teléfono esperado y NO coincide   probablemente es un LID
  if (expectedPhone && num !== expectedPhone) return true

  // Heurística: los LIDs tienen 14+ dígitos (p.ej. 191611979972779 = 15 dígitos)
  // Los teléfonos E.164 tienen como máximo 15 dígitos, pero con código de país
  // los números reales raramente superan 13. Los LIDs de WA son típicamente 15.
  if (num.length >= 14) return true
  return false
}

/**
 * Extrae solo los dígitos del nombre de una carpeta de sesión.
 * Funciona tanto con números normales como con JIDs @lid.
 */
function subbotPhoneNumber(basename) {
  return basename.replace(/@.*$/, '').replace(/\D/g, '')
}

/**
 * Normaliza un número de teléfono a formato internacional sin prefijos '+'.
 * Aplica correcciones para Colombia, México y Argentina.
 */
function normalizePhone(input = '') {
  let s = String(input).replace(/\D/g, '')
  if (!s) return ''
  // Quitar ceros a la izquierda
  if (s.startsWith('0')) s = s.replace(/^0+/, '')
  // Colombia: número local de 10 dígitos comenzando en 3
  if (s.length === 10 && s.startsWith('3')) s = '57' + s
  // México: agregar '1' tras '52' si no está presente
  if (s.startsWith('52') && !s.startsWith('521') && s.length >= 12) {
    s = '521' + s.slice(2)
  }
  // Argentina: agregar '9' tras '54' si no está presente
  if (s.startsWith('54') && !s.startsWith('549') && s.length >= 11) {
    s = '549' + s.slice(2)
  }
  return s
}

//  Tiempo formateado 

function msToTime(duration) {
  const seconds = Math.floor((duration / 1000) % 60)
  const minutes = Math.floor((duration / (1000 * 60)) % 60)
  const hours = Math.floor((duration / (1000 * 60 * 60)) % 24)
  return `${hours > 0 ? hours + 'h ' : ''}${minutes > 0 ? minutes + 'm ' : ''}${seconds}s`
}

/**
 * Resuelve un LID de WhatsApp al número de teléfono real (PN) usando el LID map
 * del socket del bot principal. Si falla o no hay mapeo, retorna null.
 *
 * Maneja los dos formatos en que WA puede enviar un LID:
 *   - "163273534083308@lid"           (formato correcto)
 *   - "163273534083308@s.whatsapp.net" (LID disfrazado con dominio PN  caso frecuente)
 *   - "163273534083308"               (solo el número)
 *
 * @param {object} botConn  - Socket del bot principal (global.conn)
 * @param {string} lidOrJid - JID o número que puede ser un LID
 * @returns {Promise<string|null>} Número de teléfono real (ej: "51919655112") o null
 */
async function resolvePNFromLID(botConn, lidOrJid) {
  try {
    if (!botConn?.signalRepository?.lidMapping) return null

    const raw = String(lidOrJid || '')
    let lidJid

    if (raw.includes('@')) {
      const domain = raw.split('@')[1] || ''
      const num    = raw.split('@')[0].split(':')[0]  // sin device

      if (domain === 'lid' || domain === 'hosted.lid') {
        // Ya es un JID LID correcto
        lidJid = raw
      } else if (domain === 's.whatsapp.net' && num.length >= 14) {
        // LID disfrazado con dominio @s.whatsapp.net (caso común en Baileys v7)
        // handler.js lo detecta como LID cuando tiene 15+ dígitos
        lidJid = `${num}@lid`
      } else {
        return null  // JID PN normal, no es un LID
      }
    } else {
      // Solo número sin @domain  asumir @lid
      const num = raw.split(':')[0].replace(/\D/g, '')
      if (!num || num.length < 14) return null
      lidJid = `${num}@lid`
    }

    const result = await botConn.signalRepository.lidMapping.getPNForLID(lidJid)
    if (!result) return null
    // getPNForLID retorna JID tipo "51919655112:0@s.whatsapp.net"
    return result.split('@')[0].split(':')[0] || null
  } catch {
    return null
  }
}


//  Backoff exponencial con jitter 

const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms))

/**
 * Ejecuta una promesa con un timeout. Si el timeout se alcanza, rechaza con el mensaje dado.
 * Igual al patrón `withTimeout` del otro bot de referencia.
 */
async function withTimeout(promise, timeoutMs, message) {
  let timer = null
  try {
    return await Promise.race([
      promise,
      new Promise((_, reject) => {
        timer = setTimeout(() => reject(new Error(message)), timeoutMs)
      }),
    ])
  } finally {
    if (timer) clearTimeout(timer)
  }
}

/**
 * Verifica si un número de teléfono está registrado en WhatsApp usando el socket
 * del bot principal. Retorna el JID real si existe, null si no.
 */
async function validatePhoneOnWhatsApp(botConn, phone) {
  try {
    const jid = `${phone}@s.whatsapp.net`
    const result = await withTimeout(
      botConn.onWhatsApp(jid),
      15_000,
      'Timeout verificando número en WhatsApp'
    )
    return result?.find(r => r?.exists && r?.jid)?.jid || null
  } catch {
    return null  // Si falla la verificación, continuar sin bloquear
  }
}

function getBackoffDelay(attempt) {
  const exp    = Math.min(SB_BASE_DELAY * Math.pow(2, attempt), SB_MAX_DELAY)
  const jitter = exp * 0.2 * (Math.random() - 0.5) // ±10 % de jitter
  return Math.round(exp + jitter)
}

// ── Prefijos de países bloqueados para Sub-Bots (+7 Rusia, +212 Marruecos, +966 Arabia Saudita, +967 Yemen, +223 Malí, +249 Sudán) ──
const DEFAULT_BANNED_PREFIXES = ['7', '212', '966', '967', '223', '249']

/**
 * Comprueba si un número de teléfono o JID pertenece a un prefijo prohibido (por defecto +7, +212, +966, +967, +223, +249).
 * Ignora LIDs (@lid o secuencias >= 14 dígitos) para no generar falsos positivos con prefijos cortos como +7.
 * Normaliza quitando caracteres no numéricos, ceros iniciales y dominios/dispositivos.
 * @param {string} input - Número de teléfono o JID PN
 * @returns {boolean}
 */
export function isBannedSubbotPrefix(input = '') {
  if (!input) return false
  const raw = String(input).trim()
  if (raw.includes('@lid') || raw.includes('@hosted.lid')) return false
  const base = raw.split('@')[0].split(':')[0]
  const clean = base.replace(/\D/g, '').replace(/^0+/, '')
  if (!clean || clean.length < 7 || clean.length >= 14) return false
  const source = Array.isArray(global.bannedSubbotPrefixes) && global.bannedSubbotPrefixes.length > 0
    ? global.bannedSubbotPrefixes
    : DEFAULT_BANNED_PREFIXES
  const list = source
    .map((p) => String(p || '').replace(/\D/g, '').replace(/^0+/, ''))
    .filter(Boolean)
  return list.some((prefix) => clean.startsWith(prefix))
}

/**
 * Envía el mensaje de "cupos llenos" junto con la vCard del owner.
 * Si fakeFilled === true, disimula mostrando que los cupos están 100% llenos (ej. 45/45),
 * ocultando que el número fue rechazado por prefijo de país.
 *
 * @param {object} targetConn - Socket Baileys para enviar
 * @param {object} m          - Mensaje Baileys de origen
 * @param {boolean} fakeFilled - Forzar visualización de cupos al tope
 */
export function getSubbotSlotSummary() {
  const maxFreeSlots = global.subbotFreeSlots || 45
  let activeFreeSubs = 0
  let activePremiumSubs = 0
  let totalActive = 0

  try {
    const allDirs = fs.existsSync(SESSIONS_ROOT)
      ? fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true })
          .filter((d) => d.isDirectory() && fs.existsSync(path.join(SESSIONS_ROOT, d.name, 'creds.json')))
          .map((d) => d.name)
      : []

    const activeNumbers = new Set(
      (global.conns || [])
        .filter((c) => c?.user?.id)
        .map((c) => c.user.id.split('@')[0].split(':')[0])
    )
    const activeSubs = allDirs.filter((n) => activeNumbers.has(n))
    const premiumNumbers = Object.keys(global.db?.data?.premiumSubbots || {})
    const activePremiumList = activeSubs.filter((n) =>
      premiumNumbers.some((pn) => n === pn || n.endsWith(pn) || pn.endsWith(n))
    )
    activePremiumSubs = activePremiumList.length
    activeFreeSubs = activeSubs.length - activePremiumSubs
    totalActive = activeSubs.length
  } catch {}

  return {
    activeFreeSubs,
    activePremiumSubs,
    maxFreeSlots,
    totalActive,
    remainingFreeSlots: Math.max(0, maxFreeSlots - activeFreeSubs)
  }
}

async function sendNoSlotsMessage(targetConn, m, fakeFilled = false) {
  const sock = targetConn || global.conn
  if (!sock || !m?.chat) return

  const { maxFreeSlots, activeFreeSubs, activePremiumSubs: premiumCount } = getSubbotSlotSummary()
  const ownerNum = (global.owner?.find?.(o => o?.[0] && !o[0].includes('@') && /^\d{7,}$/.test(o[0])))?.[0] || ''
  const ownerName = global.ownerContactName || 'Owner'

  const displayFreeSubs = fakeFilled ? maxFreeSlots : activeFreeSubs

  const vcard = ownerNum ? (
    'BEGIN:VCARD\n' +
    'VERSION:3.0\n' +
    `FN:${ownerName} - ${global.botname || 'IkaiBot By Liu'}\n` +
    `ORG:${global.botname || 'IkaiBot-MD By Liu'};\n` +
    `TEL;type=CELL;type=VOICE;waid=${ownerNum}:+${ownerNum}\n` +
    `NOTE:Contacta para ser Sub-Bot Premium de ${global.botname || 'IkaiBot-MD By Liu'}\n` +
    'END:VCARD'
  ) : ''

  await sock.sendMessage(
    m.chat,
    {
      text:
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `🌸 *¡Los cupos gratuitos están llenos!* 🌸\n\n` +
        `> ⊹ Sub-Bots Free activos: *${displayFreeSubs}/${maxFreeSlots}*\n` +
        `> ⊹ Sub-Bots Premium: *${premiumCount}*\n\n` +
        `> ˖⁺ _Para obtener un cupo *Premium*,\n` +
        `> contacta al owner del bot:_ ⁺˖\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    },
    { quoted: m }
  ).catch(() => {})

  if (vcard) {
    await sock.sendMessage(
      m.chat,
      {
        contacts: {
          displayName: `${ownerName}`,
          contacts: [{ vcard }],
        },
      },
      { quoted: m }
    ).catch(() => {})
  }
}

// ────────────────────────────────────────────────────────────────────────────
// ──         FUNCIÓN PRINCIPAL: ikaiJadiBot                                 ──
// ────────────────────────────────────────────────────────────────────────────

/**
 * Inicia una instancia de Sub-Bot con soporte para QR y código de emparejamiento.
 *
 * @param {object} options
 * @param {string}  options.sessionPath       Ruta absoluta de la carpeta de sesión
 * @param {object}  options.m                 Mensaje de Baileys que disparó el comando
 * @param {object}  options.conn              Socket del bot principal
 * @param {string}  options.command           'qr' | 'code'
 * @param {boolean} options.fromCommand       true si viene de un comando del usuario
 */
export async function ikaiJadiBot({
  sessionPath,
  m,
  conn,
  command,
  fromCommand = false,
  webCallbacks = null,
}) {
  const isCode    = command === 'code'
  const botLabel  = path.basename(sessionPath)
  const phoneNum  = subbotPhoneNumber(botLabel)
  let webErrorReported = false
  const reportWebError = (msg) => {
    if (webErrorReported || typeof webCallbacks?.onError !== 'function') return
    webErrorReported = true
    try { webCallbacks.onError(String(msg || 'No se pudo completar la vinculación.')) } catch {}
  }

  // Bloqueo temprano si el sessionPath tiene un prefijo prohibido (212, 966 o 223)
  if (isBannedSubbotPrefix(phoneNum)) {
    console.log(chalk.red(`[SubBot] Bloqueado inicio de sub-bot con prefijo no permitido: +${phoneNum}`))
    try { fs.rmSync(sessionPath, { recursive: true, force: true }) } catch {}
    reportWebError('Los cupos gratuitos están llenos temporalmente.')
    if (fromCommand && m) {
      await sendNoSlotsMessage(conn || global.conn, m, true)
    }
    return
  }

  // Guardia por número para evitar dos instancias compitiendo (error 440) durante reconexión
  if (!globalThis.__activeSubbotPhones) globalThis.__activeSubbotPhones = new Map()
  const activeLocks = globalThis.__activeSubbotPhones
  if (phoneNum && activeLocks.has(phoneNum)) {
    const existingLock = activeLocks.get(phoneNum)
    const alreadyConnected = typeof existingLock === 'object'
      ? Boolean(existingLock?.isConnected?.())
      : true
    if (!alreadyConnected && typeof existingLock?.abortPending === 'function') {
      console.log(chalk.yellow(`[SubBot +${phoneNum}] Reiniciando vinculación pendiente anterior para nueva solicitud (${command})...`))
      try { await existingLock.abortPending() } catch {}
    } else {
      console.log(chalk.gray(`[SubBot +${phoneNum}] Ya existe una instancia activa/reconectando — omitiendo arranque duplicado.`))
      reportWebError('Este número ya está en proceso de vinculación o conectado.')
      if (fromCommand && m?.chat) {
        const replyConn = (conn && conn.user?.id && !conn._isClosed) ? conn : (global.conn || conn)
        await replyConn?.sendMessage?.(
          m.chat,
          { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠ *VINCULACIÓN EN CURSO* ⚠\n\n> ⊹ El número *+${phoneNum}* ya tiene un proceso activo o conectado.\n> ⊹ Espera un momento o detén la sesión antes de reintentar.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` },
          { quoted: m }
        ).catch(() => {})
      }
      return
    }
  }
  const instanceToken = Symbol(`subbot:${phoneNum || Date.now()}`)
  const releaseInstanceLock = () => {
    const current = activeLocks.get(phoneNum)
    if (phoneNum && (current === instanceToken || current?.token === instanceToken)) {
      activeLocks.delete(phoneNum)
    }
  }

  //  Asegurar que la carpeta de sesión existe 
  fs.mkdirSync(sessionPath, { recursive: true })

  //  Flags de estado (patrón del bot de referencia) 
  // Previenen doble-envío de mensajes y condiciones de carrera en los event handlers.
  let finished  = false  // El proceso de vinculación terminó (exitosa o fallida)
  let connected = false  // El sub-bot se conectó exitosamente
  let codeSent  = false  // El código de pairing ya fue enviado al usuario
  let errorSent = false  // Un mensaje de error ya fue enviado al usuario

  // Watchdogs (se asignan más abajo)
  let credentialWatchdog = null  // Timeout para recibir el código de WA (2 min)
  let linkingWatchdog    = null  // Timeout total para completar el pairing (10 min)

  /** Limpia todos los timers y marca el proceso como terminado */
  function finishProcess() {
    finished = true
    if (credentialWatchdog) { clearTimeout(credentialWatchdog); credentialWatchdog = null }
    if (linkingWatchdog)    { clearTimeout(linkingWatchdog);    linkingWatchdog    = null }
  }

  /** Limpia la sesión en disco si el pairing falló sin llegar a conectar */
  async function cleanFailedSession() {
    if (connected) return  // No limpiar si ya estaba conectado
    await saveCreds_debounced?.cancel?.().catch(() => {})
    try { fs.rmSync(sessionPath, { recursive: true, force: true }) } catch {}
    console.log(chalk.gray(`[SubBot +${phoneNum}] Sesión fallida limpiada: ${sessionPath}`))
  }

  //  Estado de sesión de Baileys 
  let state, saveCreds
  try {
    ;({ state, saveCreds } = await useMultiFileAuthState(sessionPath))
  } catch (err) {
    releaseInstanceLock()
    throw err
  }
  let saveCredsRef = saveCreds
  const { version }          = await fetchSafeWaVersion({ fetchLatestWaWebVersion, fetchLatestBaileysVersion })

  //  Store de mensajes en memoria (para getMessage + reintentos) 
  const msgStore = new Map()

  function storeMessage(key, message) {
    const safeMessage = message ? cloneMessageShell(message) : message
    const storeKey = `${key.remoteJid}:${key.id}`
    msgStore.set(storeKey, { message: safeMessage, fromMe: Boolean(key.fromMe) })
    if (msgStore.size > MSG_STORE_LIMIT) {
      msgStore.delete(msgStore.keys().next().value)
    }
  }

  //  Cache de metadatos de grupos: se usa el global para ahorrar RAM (reduce carga de GC con 40 subbots) 
  const groupCache = global.groupMetadataCache

  //  Cache compartido de reintentos de mensajes: usar el de index.js 
  const msgRetryCounterCache = global.msgRetryCounterCache || new NodeCache({ stdTTL: 3600, checkperiod: 600 })

  //  Guardar credenciales con debounce serializado (evita escrituras en ráfaga y race conditions) 
  // FIX LID: interceptar creds.update  cuando WA retorna el LID como me.id,
  // corregirlo con el número real del sessionPath antes de persistir.
  // NOTA: me.id puede incluir sufijo :device (ej. "191611979972779:0@s.whatsapp.net")
  //       isLidJid ya maneja esto quitando el :device antes de comparar.
  const saveCreds_debounced = createDebouncedCredsSaver(() => saveCredsRef(), {
    delayMs: 2000,
    sanitizeUpdate: (update) => {
      if (update && typeof update === 'object' && update.me?.id) {
        const domain = (update.me.id.split('@')[1] || '')
        // Solo parchear si el dominio es @s.whatsapp.net (LID disfrazado)
        // Los @lid reales NO deberían llegar aquí como me.id, pero por si acaso
        if (domain === 's.whatsapp.net' && phoneNum && isLidJid(update.me.id, phoneNum)) {
          const badNum = update.me.id.split('@')[0].split(':')[0]
          console.log(chalk.yellow(
            `[SubBot +${phoneNum}] a me.id parece LID (${badNum})   corrigiendo a ${phoneNum}@s.whatsapp.net`
          ))
          update.me = { ...update.me, id: `${phoneNum}@s.whatsapp.net` }
        }
      }
    },
  })

  //  Opciones de conexión 
  const diagBotTag = `SUB +${phoneNum}`
  registerDiagBot(diagBotTag)
  let subSignalCache = createSignalKeyCache(30 * 60)
  const subUserDevicesCache = createSocketUserDevicesCache(() => sock || { authState: state })
  const connectionOptions = {
    version,
    logger: createBaileysDiagLogger(diagBotTag),
    printQRInTerminal: false,
    browser: Browsers.ubuntu('Chrome'),
    auth: {
      creds: state.creds,
      keys : makeCacheableSignalKeyStore(state.keys, pino({ level: 'silent' }), subSignalCache),
    },
    shouldIgnoreJid: (jid) => jid?.endsWith('@broadcast') || false,
    markOnlineOnConnect  : false,
    generateHighQualityLinkPreview: false,
    syncFullHistory      : false,
    shouldSyncHistoryMessage: shouldAllowHistorySync,
    appStateMacVerification: { patch: false, snapshot: false },
    fireInitQueries      : false,
    enableAutoSessionRecreation: true,
    maxMsgRetryCount     : 2,
    keepAliveIntervalMs  : 30_000,   // FIX: 30s en vez de 10s  5 subbots  10s = 30 pings/min   rate-limit
    defaultQueryTimeoutMs: 15_000,   // evita bloqueos largos en grupos grandes (ultra-baileys)
    msgRetryCounterCache,
    recentMessageCache   : { maxMessages: 256, ttlMs: 300_000 }, // Baileys 7.2+: limita caché de reintentos por subbot (5 min)
    userDevicesCache     : subUserDevicesCache,
    cachedGroupMetadata  : async (jid) => {
      // Usamos el caché global directamente. Como es el mismo objeto, 
      // todos los subbots comparten la memoria (reduce RAM brutalmente).
      return global.groupMetadataCache?.get?.(jid) || undefined;
    },
    getMessage: async (key) => {
      const storeKey = `${key.remoteJid}:${key.id}`
      const entry = msgStore.get(storeKey)
      if (!entry?.message) return undefined  // FIX: undefined = "no tengo este mensaje" (correcto)
      // Baileys 7.0.2 (GHSA-mchp-4q3r-rw7m): no devolver mensajes recibidos cuando se solicita fromMe (retry)
      if (key?.fromMe === true && entry.fromMe === false) return undefined
      return entry.message
      // ANTES: { conversation: '' } = "aquí está, es vacío"   Baileys lo enviaba como bubble en blanco
    },
  }

  //  Crear socket 
  let sock = makeWASocket(connectionOptions)
  sock._msgStore = msgStore
  sock._signalCache = subSignalCache
  sock._userDevicesCache = subUserDevicesCache
  sock._chatLastAccess = new Map()
  trackSocketActivity(sock, { diagTag: diagBotTag, recordDiagCounter, recordThrottledError })
  sock._isClosed = false
  const getParentConn = () => {
    if (conn && conn !== global.conn && conn?.user?.id && !conn._isClosed) {
      return conn
    }
    return (global.conn || conn)
  }
  const sendReplyMessage = async (content, { quote = true } = {}) => {
    if (!m?.chat) return null
    const senderConn = getParentConn()
    if (!senderConn?.sendMessage) throw new Error('Sin conexión activa para responder en WhatsApp')
    if (quote) {
      try {
        return await senderConn.sendMessage(m.chat, content, { quoted: m })
      } catch (quoteErr) {
        console.warn(`[SubBot +${phoneNum}] Reintentando envío sin quoted (${quoteErr?.message || quoteErr})`)
      }
    }
    return await senderConn.sendMessage(m.chat, content)
  }
  sock.flushCreds = () => saveCreds_debounced.flush()
  sock.subreloadHandler = (restart) => reloadHandler(restart)

  //  Estado de reconexión (por instancia, sin estado global compartido) 
  let reconnectAttempts = 0
  let consecutiveBadSession = 0
  let stableOpenTimer   = null
  let isReconnecting    = false
  let fatalStopped      = false
  let restart515Times   = []
  let watchdogTimer     = null

  //  Anti-spam QR (contador por instancia) 
  let qrCount  = 0
  let qrDeleteTimer = null

  //  Mensajes enviados (para borrar QR/código después) 
  let txtQRMsg   = null
  let txtCodeMsg = null
  let codeMsg    = null

  if (phoneNum) {
    activeLocks.set(phoneNum, {
      token: instanceToken,
      isConnected: () => Boolean(connected || sock?.authState?.creds?.registered || sock?.authState?.creds?.account),
      abortPending: async () => {
        if (connected) return
        finishProcess()
        await endSession(true, 'reemplazado por nueva solicitud')
      },
    })
  }

  //  Limpiar sub-bot de global.conns 
  function removeFromConns() {
    const idx = global.conns.findIndex((c) => c === sock)
    if (idx >= 0) global.conns.splice(idx, 1)
  }

  //  Cerrar instancia limpiamente 
  async function endSession(deleteSession = false, stopReason = '') {
    fatalStopped = true
    markDiagBotStatus(diagBotTag, deleteSession ? 'closed' : 'stopped', stopReason || 'sesion detenida')
    if (!connected && stopReason) {
      reportWebError(`Sesión detenida (${stopReason}).`)
    }
    releaseInstanceLock()
    if (qrDeleteTimer) { clearTimeout(qrDeleteTimer); qrDeleteTimer = null }
    if (stableOpenTimer) { clearTimeout(stableOpenTimer); stableOpenTimer = null }
    // Detener watchdog
    if (watchdogTimer) { clearInterval(watchdogTimer); watchdogTimer = null }
    // Persistir creds pendientes antes de cerrar (a menos que se borre sesión)
    if (deleteSession) {
      await saveCreds_debounced.cancel?.().catch(() => {})
    } else {
      await saveCreds_debounced.flush().catch(() => {})
    }
    // FIX: Flush media queue pendiente
    try { const { getManagerForSocket } = await import('../../lib/media-queue.js'); getManagerForSocket(sock)?.flush?.() } catch {}
    // Cerrar socket limpiamente (detiene keepAliveReq interno, SignalRepo y listeners)
    await cleanCloseSocket(sock)
    try { subSignalCache?.close?.() } catch {}
    sock?._chatLastAccess?.clear?.()
    // Limpiar de global.conns
    removeFromConns()
    // Borrar carpeta de sesión (opcional, en caso de sesión inválida)
    if (deleteSession) {
      await saveCreds_debounced.cancel?.().catch(() => {})
      try { fs.rmSync(sessionPath, { recursive: true, force: true }) }
      catch (e) { console.error(chalk.red(`[SubBot +${phoneNum}] No se pudo borrar sesión: ${e.message}`)) }
    }
  }

  //  Reconectar con backoff exponencial 
  async function scheduleReconnect(label = 'Desconexión', isRestartRequired = false) {
    if (fatalStopped || global._fatalMainStop || sock?._intentionalClose) return
    if (isReconnecting) {
      console.log(chalk.gray(`[SubBot +${phoneNum}] Reconexión ya en progreso — ignorando señal duplicada`))
      return
    }
    // Anti-bucle 515: si ocurren >5 reinicios internos en 60s, tratarlo como reconexión normal con backoff
    let effectiveFast = isRestartRequired
    if (isRestartRequired) {
      const now = Date.now()
      restart515Times = restart515Times.filter(t => (now - t) < 60_000)
      restart515Times.push(now)
      if (restart515Times.length > 5) {
        effectiveFast = false
        console.log(chalk.yellow(`[SubBot +${phoneNum}] Ráfaga de 515 detectada — aplicando backoff protector.`))
      }
    }

    if (!effectiveFast && reconnectAttempts >= SB_MAX_RETRIES) {
      console.log(chalk.red(
        `\n[SubBot +${phoneNum}] Máximo de ${SB_MAX_RETRIES} reintentos alcanzado. Limpiando sesión.`))
      // FIX SPAM: NO enviar DM al número del subbot — solo notificar en el chat original
      try {
        if (fromCommand && m?.chat) {
          await getParentConn().sendMessage(
            m.chat,
            { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠ *DESCONECTADO* ⚠\n\n> ⊹ Sub-Bot +${phoneNum}\n> ⊹ Intentos agotados.\n> ⊹ Vuelve a conectarte.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` },
            { quoted: m }
          )
        }
      } catch {}
      await endSession(false, 'max reintentos agotados')
      return
    }

    isReconnecting = true
    if (sock) sock._reconnecting = true
    markDiagBotStatus(diagBotTag, 'reconnecting', label)
    try {
      const delayMs = effectiveFast ? (1500 + Math.floor(Math.random() * 1500)) : getBackoffDelay(reconnectAttempts)
      if (!effectiveFast) reconnectAttempts++

      console.log(chalk.yellowBright(
        `\n[SubBot +${phoneNum}] ${label} ${effectiveFast ? '(Reinicio interno Baileys, no consume intentos)' : `Reconexión #${reconnectAttempts}`}, esperando ${(delayMs / 1000).toFixed(1)}s...`
      ))

      await new Promise((r) => setTimeout(r, delayMs))
      if (fatalStopped || global._fatalMainStop || sock?._intentionalClose) return

      // Flush creds actuales y re-leer desde disco antes de reconectar (patrón oficial Baileys)
      await saveCreds_debounced.flush().catch(() => {})
      try {
        const fresh = await useMultiFileAuthState(sessionPath)
        saveCredsRef = fresh.saveCreds
        const latestVer = await fetchSafeWaVersion({ fetchLatestWaWebVersion, fetchLatestBaileysVersion })
        try { subSignalCache?.close?.() } catch {}
        subSignalCache = createSignalKeyCache(30 * 60)
        connectionOptions.version = latestVer.version
        connectionOptions.auth = {
          creds: fresh.state.creds,
          keys : makeCacheableSignalKeyStore(fresh.state.keys, pino({ level: 'silent' }), subSignalCache),
        }
        console.log(chalk.gray(`[SubBot +${phoneNum}] Credenciales re-leídas correctamente.`))
      } catch (e) {
        console.error(`[SubBot +${phoneNum}] No se pudieron re-leer las credenciales: ${e.message}`)
      }

      await reloadHandler(true).catch(console.error)
    } finally {
      isReconnecting = false
      if (sock) sock._reconnecting = false
    }
  }

  //  Manejador de actualizaciones de conexión 
  async function connectionUpdate(update) {
    const { connection, lastDisconnect, isNewLogin, qr } = update

    if (isNewLogin) sock.isInit = false

    //  Modo QR 
    if (qr && !isCode) {
      qrCount++
      if (qrCount > QR_MAX) {
        console.log(chalk.red(`[SubBot +${phoneNum}] QR ignorado ${QR_MAX} veces. Cancelando sesión.`))
        reportWebError('El código QR expiró tras 3 intentos sin escanearse.')
        try {
          if (m?.chat) {
            await sendReplyMessage({
              text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠ *TIEMPO AGOTADO* ⚠\n\n> ⊹ El QR expiró.\n> ⊹ Intenta nuevamente.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            })
          }
        } catch (e) {
          console.error(`[SubBot +${phoneNum}] Error avisando expiración de QR:`, e?.message || e)
        }
        await endSession(false, 'qr expirado')
        return
      }

      try {
        if (typeof webCallbacks?.onQR === 'function') {
          const qrDataUrl = await qrcode.toDataURL(qr, { scale: 8, margin: 2 })
          webCallbacks.onQR({
            qr,
            qrDataUrl,
            phone: phoneNum,
            attempt: qrCount,
            maxAttempts: QR_MAX,
            ttlMs: QR_TTL_MS,
          })
        }
      } catch (e) {
        console.error(`[SubBot +${phoneNum}] Error generando QR para web:`, e?.message || e)
      }

      if (m?.chat) {
        // Borrar QR anterior y cancelar temporizador previo antes de enviar el nuevo
        if (qrDeleteTimer) {
          clearTimeout(qrDeleteTimer)
          qrDeleteTimer = null
        }
        if (txtQRMsg?.key) {
          try { await getParentConn().sendMessage(m.chat, { delete: txtQRMsg.key }) } catch {}
          txtQRMsg = null
        }
        try {
          const qrBuffer = await qrcode.toBuffer(qr, { scale: 8, margin: 2 })
          const sentQrMsg = await sendReplyMessage({
            image  : qrBuffer,
            caption: `${INSTRUCCIONES_QR}\n\n_QR ${qrCount}/${QR_MAX}  expira en 45 segundos_`,
          })
          txtQRMsg = sentQrMsg
          const sentQrKey = sentQrMsg?.key
          console.log(chalk.cyan(`[SubBot +${phoneNum}] QR ${qrCount}/${QR_MAX} enviado a ${m.chat}`))
          // Auto-borrar tras 44 s usando la key exacta de este envío
          if (sentQrKey) {
            qrDeleteTimer = setTimeout(async () => {
              qrDeleteTimer = null
              try { await getParentConn().sendMessage(m.chat, { delete: sentQrKey }) } catch {}
            }, QR_TTL_MS)
          }
        } catch (e) {
          console.error(`[SubBot +${phoneNum}] Error enviando QR:`, e?.message || e)
          try {
            await sendReplyMessage({
              text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠ *ERROR AL ENVIAR QR* ⚠\n\n> ⊹ Sub-Bot +${phoneNum}\n> ⊹ Motivo: ${e?.message || 'error al enviar imagen'}\n> ⊹ También puedes usar *${m?.prefix || '#'}code* o el portal web.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            })
          } catch {}
        }
      }
      return
    }

    //  Modo Código de emparejamiento 
    if (qr && isCode) {
      if (codeSent || finished) {
        console.log(chalk.gray(`[SubBot +${phoneNum}] Pairing ignorado  ya procesado`))
        return
      }
      codeSent = true

      // FIX LID: resolver el número real ANTES de llamar requestPairingCode
      let pairingNumber = phoneNum || m?.sender?.replace?.(/\D/g, '') || ''
      if (pairingNumber && isLidJid(`${pairingNumber}@s.whatsapp.net`, pairingNumber)) {
        const resolved = await resolvePNFromLID(conn, pairingNumber)
        if (resolved) {
          console.log(chalk.green(`[SubBot] LID ${pairingNumber}   PN real ${resolved}`))
          pairingNumber = resolved
        }
      }
      pairingNumber = pairingNumber.replace(/\D/g, '')

      // Bloqueo si el pairingNumber tiene un prefijo bloqueado (212, 966 o 223)
      if (isBannedSubbotPrefix(pairingNumber) || isBannedSubbotPrefix(phoneNum)) {
        console.log(chalk.red(`[SubBot] Bloqueado pairing para prefijo no permitido: +${pairingNumber || phoneNum}`))
        reportWebError('Los cupos gratuitos están llenos temporalmente.')
        if (m?.chat) {
          await sendNoSlotsMessage(getParentConn(), m, true)
        }
        await cleanFailedSession()
        finishProcess()
        await endSession(true)
        return
      }

      //  Solicitar código con timeout + 2 reintentos (patrón del bot referencia) 
      let lastError = 'sin respuesta de WhatsApp'
      let secret    = null

      for (let attempt = 1; attempt <= 2; attempt++) {
        if (finished || connected || secret) break
        try {
          // Esperar a que el socket exponga requestPairingCode (hasta 30s)
          const pollStart = Date.now()
          while (!sock.requestPairingCode && Date.now() - pollStart < 30_000) {
            await delay(250)
          }
          if (!sock.requestPairingCode) throw new Error('Socket no expuso requestPairingCode')

          // Pequeño delay para estabilizar la conexión WS antes de pedir el código
          await delay(attempt === 1 ? 3_500 : 5_000)

          const raw = await withTimeout(
            sock.requestPairingCode(pairingNumber),
            35_000,
            'WhatsApp tardó demasiado en entregar el código'
          )
          // Formatear XXXX-XXXX
          secret = raw?.match(/.{1,4}/g)?.join('-') || String(raw || '')
          if (!secret || secret.length < 4) throw new Error('Código vacío o inválido')
        } catch (e) {
          lastError = e.message
          console.log(chalk.yellow(`[SubBot +${phoneNum}] requestPairingCode intento ${attempt}/2 falló: ${e.message}`))
          secret = null
        }
      }

      if (!secret) {
        // Ambos intentos fallaron
        errorSent = true
        reportWebError(`No se pudo obtener el código de WhatsApp (${lastError}).`)
        if (m?.chat) {
          try {
            await getParentConn().sendMessage(
              m.chat,
              { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠ *ERROR DE CÓDIGO* ⚠\n\n> ⊹ Sub-Bot +${pairingNumber}\n> ⊹ Motivo: ${lastError}\n> ⊹ Intenta nuevamente.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` },
              { quoted: m }
            )
          } catch {}
        }
        await cleanFailedSession()
        finishProcess()
        await endSession(false)
        return
      }

      const copyCode = String(secret).replace(/-/g, '')
      try {
        webCallbacks?.onCode?.({ code: secret, copyCode, phone: pairingNumber })
      } catch {}

      //  Enviar código al usuario con botón para copiar 
      if (m?.chat) {

        const pairingPanel = {
          title: 'Código de vinculación',
          subtitle: 'Sub-Bot +' + pairingNumber,
          text:
            INSTRUCCIONES_CODE +
            '\n\n*Tu código:*\n*' +
            secret +
            '*\n\nPulsa el botón para copiarlo.',
          footer: 'Este mensaje se eliminará en 2 minutos',
          buttons: [
            {
              name: 'cta_copy',
              params: {
                display_text: 'Copiar código',
                copy_code: copyCode
              }
            }
          ]
        }

        try {
          txtCodeMsg = await getParentConn().sendButtons(
            m.chat,
            pairingPanel,
            m
          )
          codeMsg = null
        } catch (buttonError) {
          console.error(
            '[SubBot] Error enviando botón de copia:',
            buttonError
          )

          txtCodeMsg = await getParentConn().sendMessage(
            m.chat,
            {
              text:
                INSTRUCCIONES_CODE +
                '\n\n*Tu código:*\n*' +
                secret +
                '*\n\nCódigo para copiar: ' +
                copyCode
            },
            { quoted: m }
          ).catch(() => null)

          codeMsg = null
        }
      }
      console.log(`[SubBot +${phoneNum}] Código enviado para PN ${pairingNumber}: ${secret}`)

      // Auto-borrar mensajes de código tras 2 minutos
      setTimeout(async () => {
        if (txtCodeMsg?.key) try { await getParentConn().sendMessage(m.chat, { delete: txtCodeMsg.key }) } catch {}
        if (codeMsg?.key)    try { await getParentConn().sendMessage(m.chat, { delete: codeMsg.key }) } catch {}
      }, CODE_DELETE_MS)

      //  Watchdog 1: código entregado pero no escaneado en 10 min 
      linkingWatchdog = setTimeout(async () => {
        if (finished || connected) return
        if (!errorSent) {
          errorSent = true
          reportWebError('El código expiró después de 10 minutos sin vincularse.')
          if (m?.chat) {
            try {
              await getParentConn().sendMessage(
                m.chat,
                { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠ *TIEMPO AGOTADO* ⚠\n\n> ⊹ Sub-Bot +${pairingNumber}\n> ⊹ El código expiró.\n> ⊹ Intenta nuevamente.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` },
                { quoted: m }
              )
            } catch {}
          }
        }
        await cleanFailedSession()
        finishProcess()
        await endSession(false)
      }, LINK_TIMEOUT_MS)
      return
    }

    //  Conexión abierta 
    if (connection === 'open') {
      connected = true
      finishProcess()

      // Verificar si el dispositivo conectado tiene prefijo bloqueado (+7, +212, +966, +967, +223, +249)
      const rawConnectedJid = sock?.user?.id || sock?.authState?.creds?.me?.id || ''
      let connectedPhone = rawConnectedJid.split('@')[0].split(':')[0].replace(/\D/g, '')
      if (connectedPhone && (rawConnectedJid.includes('@lid') || isLidJid(rawConnectedJid))) {
        const resolved = await resolvePNFromLID(getParentConn(), rawConnectedJid)
        if (resolved) connectedPhone = resolved
      }

      if (isBannedSubbotPrefix(phoneNum) || isBannedSubbotPrefix(connectedPhone)) {
        console.log(chalk.red(
          `\n[SubBot +${phoneNum}] Conexión denegada por prefijo bloqueado (+${connectedPhone || phoneNum}). Eliminando sesión y disimulando cupos llenos.`
        ))
        reportWebError('Los cupos gratuitos están llenos temporalmente.')
        if (fromCommand && m?.chat) {
          try {
            await sendNoSlotsMessage(getParentConn(), m, true)
          } catch {}
        }
        await endSession(true)
        return
      }

      if (reconnectAttempts > 0) {
        console.log(chalk.green(
          `\n[SubBot +${phoneNum}] Reconexión exitosa (intentos acumulados: ${reconnectAttempts}).`
        ))
      }
      if (stableOpenTimer) clearTimeout(stableOpenTimer)
      stableOpenTimer = setTimeout(() => {
        if (!fatalStopped && !sock._isClosed) {
          reconnectAttempts = 0
          consecutiveBadSession = 0
        }
      }, 20_000)
      sock.isInit       = true
      sock.uptime       = Date.now()

      //  FIX LID: corregir sock.user.id si es un LID 
      // sock.user.id puede venir como "191611979972779:0@s.whatsapp.net" (LID disfrazado)
      // o como "51919655112:19@s.whatsapp.net" (PN real con device  NO tocar).
      // isLidJid ya maneja el :device correctamente.
      const rawJid = sock?.user?.id || sock?.authState?.creds?.me?.id || ''
      if (rawJid && phoneNum && isLidJid(rawJid, phoneNum)) {
        const correctedJid = `${phoneNum}@s.whatsapp.net`
        console.log(chalk.yellow(
          `[SubBot +${phoneNum}] a sock.user.id era LID (${rawJid.split('@')[0].split(':')[0]})   usando ${correctedJid}`
        ))
        try { if (sock.user) sock.user.id = correctedJid } catch {}
        try { await saveCredsRef() } catch {}
      }

      // Guardar mapeo de LID del subbot para resolución en grupos
      const detectedLid = sock?.user?.lid || sock?.authState?.creds?.me?.lid || (rawJid && isLidJid(rawJid, phoneNum) ? rawJid : '')
      if (detectedLid) {
        const cleanLid = detectedLid.split('@')[0].split(':')[0].replace(/\D/g, '')
        sock._sessionLid = `${cleanLid}@lid`
        if (sock.user) sock.user.lid = `${cleanLid}@lid`
        if (global.db?.data) {
          if (!global.db.data.lidmap) global.db.data.lidmap = {}
          global.db.data.lidmap[cleanLid] = `${phoneNum}@s.whatsapp.net`
          global.db.data.lidmap[`${cleanLid}@lid`] = `${phoneNum}@s.whatsapp.net`
        }
      }

      //  Registrar en global.conns (deduplicado, tolerante a @lid) 
      // Usar phoneNum como clave de deduplicación (más confiable que el JID)
      sock._sessionPhone = phoneNum
      sock._sessionJid   = `${phoneNum}@s.whatsapp.net`

      const existingIdx = global.conns.findIndex(
        (c) => c._sessionPhone === phoneNum ||
               normalizeSubbotJid(c?.user?.jid || '') === normalizeSubbotJid(sock?.user?.jid || '')
      )
      if (existingIdx >= 0) {
        global.conns[existingIdx] = sock   // reemplazar instancia vieja
      } else {
        global.conns.push(sock)
      }

      const userName = sock?.authState?.creds?.me?.name || 'Anónimo'
      console.log(chalk.cyanBright(`╭ ── ─ ─ ─ ─ ─ ─ ─ ─ ─ ╮\n> ⊹ ◈ SUB-BOT ACTIVO ◈\n> ⊹> ⊹ ${userName}\n> ⊹> ⊹ +${phoneNum}\n╰ ── ─ ─ ─ ─ ─ ─ ─ ─ ─ ╯`))

      //  Mensaje de bienvenida (solo una vez, usando flag en disco) 
      const sentFlagFile  = path.join(sessionPath, 'msg_sent.flag')
      const alreadySent   = fs.existsSync(sentFlagFile)
      const senderNum     = m?.sender?.replace(/\D/g, '') || ''

      // Determinar tier del subbot
      const _premiumNums = Object.keys(global.db?.data?.premiumSubbots || {})
      const _isPremiumBot = _premiumNums.some(
        (pn) => pn === phoneNum || phoneNum.endsWith(pn) || pn.endsWith(phoneNum)
      )
      const tierLabel = _isPremiumBot ? '⭐ Premium' : '🆓 Free'
      try {
        webCallbacks?.onConnected?.({
          phone: phoneNum,
          jid: sock._sessionJid,
          name: userName,
          tier: tierLabel
        })
      } catch {}

      if (fromCommand && m?.chat && !alreadySent) {
        try {
          await getParentConn().sendMessage(
            m.chat,
            {
              text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ◈ *SUB-BOT ACTIVO* ◈\n\n> ⊹ @${senderNum}\n> ⊹ Ya eres parte de la\n    familia de Sub-Bots.\n> ⊹ Tier: *${tierLabel}*\n\n> ⊹ Leyendo mensajes...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
              mentions: [m.sender],
            },
            { quoted: m }
          )
          fs.writeFileSync(sentFlagFile, '1', 'utf8')
        } catch (e) {
          console.error(`[SubBot +${phoneNum}] Error enviando bienvenida:`, e.message)
        }
      }
      // FIX SPAM: Auto-label eliminado — groupFetchAllParticipating() + relayMessage()
      // en todos los grupos genera tráfico API masivo que contribuye al ban.
      // Si necesitas labels, hazlo manualmente con un comando.


    }

    //  Conexión cerrada 
    if (connection === 'close') {
      if (qrDeleteTimer) { clearTimeout(qrDeleteTimer); qrDeleteTimer = null }
    if (stableOpenTimer) { clearTimeout(stableOpenTimer); stableOpenTimer = null }
      if (sock._intentionalClose || fatalStopped) return

      const rawErr = lastDisconnect?.error
      const reason = rawErr?.output?.statusCode
                  ?? rawErr?.output?.payload?.statusCode
                  ?? (rawErr ? new Boom(rawErr)?.output?.statusCode : undefined)
                  ?? 0

      console.log(chalk.gray(`[SubBot +${phoneNum}] Conexión cerrada. Razón: ${reason}`))

      const hasAccountCreds = Boolean(sock?.authState?.creds?.registered || sock?.authState?.creds?.account)
      if (!connected && !hasAccountCreds && isCode && codeSent && reason !== 515 && reason !== DisconnectReason.restartRequired) {
        console.log(chalk.gray(`[SubBot +${phoneNum}] Vinculación por código expirada (${reason || 'sin código'}). Deteniendo sin reconectar.`))
        reportWebError('La vinculación expiró o fue cancelada en WhatsApp.')
        await cleanFailedSession()
        finishProcess()
        await endSession(false, 'pairing expirado')
        return
      }

      const decision = classifyDisconnectReason(reason, {
        pairingCompleted: connected || hasAccountCreds,
        consecutiveBadSession,
        maxBadSessionRetries: 3,
      })

      if (decision.action === 'stop') {
        const stopMsg = String(reason || decision.key || 'detenido')
        if (!connected) {
          reportWebError(`Conexión detenida por WhatsApp (${stopMsg}).`)
        }
        if (decision.cleanSession) {
          console.log(chalk.magentaBright(
            `\n[SubBot +${phoneNum}] Sesión cerrada/bloqueada (${reason || decision.key}). Limpiando sin reconectar.`))
          await endSession(true, stopMsg)
        } else {
          console.log(chalk.magentaBright(
            `\n[SubBot +${phoneNum}] Sesión detenida (${reason || decision.key}) — auto-reconexión desactivada.`))
          await endSession(false, stopMsg)
        }
        return
      }

      if (decision.countBadSession) {
        consecutiveBadSession++
        console.log(chalk.magentaBright(`\n[SubBot +${phoneNum}] Error interno/stream 500 (${consecutiveBadSession}/3). Reconectando con backoff.`))
        await scheduleReconnect('Error de servidor WA (500)')
      } else if (decision.fast) {
        console.log(chalk.magentaBright(`\n[SubBot +${phoneNum}] Reinicio automático requerido (515).`))
        await scheduleReconnect('Reinicio requerido', true)
      } else {
        console.log(chalk.magentaBright(`\n[SubBot +${phoneNum}] Desconexión (${reason || 'sin código'}). Reconectando...`))
        await scheduleReconnect(`Desconexión (${reason || 'sin código'})`)
      }
    }
  }

  //  Handler de mensajes 
  let handlerModule = null
  let bootTime      = Date.now()
  let botReady      = false

  async function ensureSharedHandler() {
    try {
      const nonce = globalThis.__sharedHandlerNonce || 0
      if (!globalThis.__sharedHandler || (nonce && globalThis.__sharedHandlerLoadedNonce !== nonce)) {
        const importPath = nonce ? `../../handler.js?update=${nonce}` : '../../handler.js'
        globalThis.__sharedHandler = await import(importPath).catch(console.error)
        globalThis.__sharedHandlerLoadedNonce = nonce
      }
      const fresh = globalThis.__sharedHandler
      if (fresh && Object.keys(fresh).length) handlerModule = fresh
    } catch (e) {
      console.error('[SubBot] Error recargando handler:', e.message)
    }
    return handlerModule
  }

  //  Cargar / recargar el handler principal 
  async function reloadHandler(restartConn = false) {
    await ensureSharedHandler()

    if (restartConn) {
      await sock.flushCreds?.().catch(() => {})
      await cleanCloseSocket(sock)

      sock = makeWASocket(connectionOptions)
      sock._msgStore = msgStore
      sock._signalCache = subSignalCache
      sock._userDevicesCache = subUserDevicesCache
      sock._chatLastAccess = new Map()
      trackSocketActivity(sock, { diagTag: diagBotTag, recordDiagCounter, recordThrottledError })
      sock._isClosed = false
      sock.flushCreds = () => saveCreds_debounced.flush()
      sock.subreloadHandler = (restart) => reloadHandler(restart)
      botReady = false
      bootTime = Date.now()
      attachListeners()
      return true
    }

    // Si no se reinicia la conexión, solo re-registrar listeners
    if (sock._handler) sock.ev.off('messages.upsert', sock._handler)
    if (sock._connectionUpdate) sock.ev.off('connection.update', sock._connectionUpdate)
    if (sock._credsListener) sock.ev.off('creds.update', sock._credsListener)

    attachListeners()
    return true
  }

  //  Adjuntar listeners al socket activo 
  function attachListeners() {
    sock.ev.off('messages.upsert',   sock._handler          || (() => {}))
    sock.ev.off('connection.update', sock._connectionUpdate || (() => {}))
    sock.ev.off('creds.update',      sock._credsListener    || (() => {}))

    sock._handler = async ({ messages, type }) => {
      sock._lastPongAt = Date.now()
      const msgCount = Array.isArray(messages) ? messages.length : 0
      if (msgCount > 0) {
        sock._silentDeafSince = 0
        recordDiagCounter(diagBotTag, type === 'notify' ? 'upsertNotify' : 'upsertAppend', msgCount)
      }
      if (!botReady || type !== 'notify') return
      const now = Date.now()
      for (const raw of messages) {
        // Guardar mensaje en el store en memoria antes de cualquier unwrapping destructivo
        if (raw?.message && raw?.key?.id) {
          storeMessage(raw.key, raw.message)
          recordInspectorMessage({ ...raw, message: cloneMessageShell(raw.message) }, sock)
        }
        try {
          if (raw?.key?.remoteJid === 'status@broadcast') continue
          if (!raw?.message) {
            recordDiagCounter(diagBotTag, 'rawNoMessage', 1)
            continue
          }

          // Extraer timestamp de manera robusta (Number, BigInt, Long de protobuf)
          const rawTs = raw.messageTimestamp
          let msgTimeMs = 0
          if (rawTs) {
            if (typeof rawTs === 'number') msgTimeMs = rawTs > 1e11 ? rawTs : rawTs * 1000
            else if (typeof rawTs === 'bigint') { const n = Number(rawTs); msgTimeMs = n > 1e11 ? n : n * 1000 }
            else if (typeof rawTs === 'object') {
              const n = typeof rawTs.toNumber === 'function' ? rawTs.toNumber() : (Number(rawTs.low) || 0)
              msgTimeMs = n > 1e11 ? n : n * 1000
            } else {
              const n = Number(rawTs)
              if (!isNaN(n) && n > 0) msgTimeMs = n > 1e11 ? n : n * 1000
            }
          }

          // Descartar mensajes sin timestamp detectable (evita sincronización de mensajes pasados)
          if (!msgTimeMs || isNaN(msgTimeMs) || msgTimeMs <= 0) continue

          // Ignorar mensajes anteriores al arranque (solo responder pedidos tras el 1er segundo de encendido)
          if (msgTimeMs < (bootTime + 1000)) continue
          // Ignorar mensajes con más de 60 segundos de retraso
          if ((now - msgTimeMs) > 60_000) continue

          // Desenvolver mensajes efímeros
          if (raw.message?.ephemeralMessage) {
            raw.message = raw.message.ephemeralMessage.message
          }
          if (typeof handlerModule?.handler === 'function') {
            // handler.js espera el chatUpdate completo {messages, type},
            // no el mensaje individual. Reconstruimos el objeto.
            handlerModule.handler.call(sock, { messages: [raw], type: 'notify' }).catch(
              (err) => console.error('[SubBot] Handler error:', err?.message || err)
            )
          }
        } catch (e) {
          console.error('[SubBot] messages.upsert error:', e.message)
        }
      }
    }

    sock._connectionUpdate = async (update) => {
      if (sock._intentionalClose || fatalStopped) return
      if (update.reachoutTimeLock?.isActive) {
        console.log(chalk.red(`[SubBot +${phoneNum}] ⚠️ Restricción temporal detectada (reachoutTimeLock).`))
      }
      if (update.connection === 'open') {
        const ts = Date.now()
        sock._lastFrameAt = ts
        sock._lastPongAt = ts
        sock._connectedAt = ts
        sock._connectionStartTime = ts
        sock._isClosed = false
        botReady = true
        bootTime = ts
        markDiagBotStatus(diagBotTag, 'active', 'open')
      } else if (update.connection === 'close') {
        sock._lastFrameAt = 0
        sock._lastPongAt = 0
        sock._isClosed = true
      }
      await connectionUpdate(update)
    }

    sock._saveCreds = saveCreds_debounced

    // FIX: Mover listeners de grupos a attachListeners para evitar duplicados
    sock.ev.off('groups.update', sock._groupsUpdateHandler || (() => {}))
    sock.ev.off('group-participants.update', sock._groupParticipantsHandler || (() => {}))
    
    sock._groupsUpdateHandler = async ([event]) => {
        if (!event?.id) return
        const existing = groupCache.get(event.id)
        if (existing) {
            if (event.subject) existing.subject = event.subject
            if (event.desc) existing.desc = event.desc
            if (event.announce !== undefined) existing.announce = event.announce
            if (event.restrict !== undefined) existing.restrict = event.restrict
            groupCache.set(event.id, existing)
        }
    }
    
    sock._groupParticipantsHandler = async (event) => {
        if (!event?.id) return
        if (!sock._knownGroups) sock._knownGroups = new Set()
        sock._knownGroups.add(event.id)
        if (event.action === 'remove' && event.participants?.length) {
            evictRemovedParticipantsFromCache(groupCache, event.id, event.participants)
        }
        // Rate-limit compartido entre todos los bots: evita 15 API calls simultáneas para el mismo grupo
        const cached = groupCache.get(event.id)
        if (!global._groupMetaRefreshAt) global._groupMetaRefreshAt = new Map()
        const refreshMap = global._groupMetaRefreshAt
        const now = Date.now()
        if (refreshMap.size > 1000) refreshMap.clear()
        const lastGlobalRefresh = Math.max(cached?._lastRefresh || 0, refreshMap.get(event.id) || 0)
        if (now - lastGlobalRefresh >= 25_000) {
            refreshMap.set(event.id, now)
            setTimeout(async () => {
                try {
                    const meta = await sock.groupMetadata(event.id)
                    if (meta) {
                        meta._lastRefresh = Date.now()
                        groupCache.set(event.id, meta)
                    }
                } catch {}
            }, 5000)
        }
        
        try {
            if (event.participants && event.action) {
                const { WAMessageStubType } = await import('baileys')
                let stubType
                switch (event.action) {
                    case 'add': stubType = WAMessageStubType.GROUP_PARTICIPANT_ADD; break
                    case 'remove': stubType = WAMessageStubType.GROUP_PARTICIPANT_REMOVE; break
                    case 'promote': stubType = WAMessageStubType.GROUP_PARTICIPANT_PROMOTE; break
                    case 'demote': stubType = WAMessageStubType.GROUP_PARTICIPANT_DEMOTE; break
                }
                if (stubType && (Date.now() - bootTime >= 8000)) {
                    const activeHandler = await ensureSharedHandler()
                    const stubTs = Math.floor(Date.now() / 1000)
                    for (const participant of event.participants) {
                        const fakeMessage = buildParticipantStubMessage({
                            groupId: event.id,
                            stubType,
                            participant,
                            author: event.author,
                            authorPn: event.authorPn,
                            conn: sock,
                            timestamp: stubTs,
                        })
                        if (activeHandler?.handler) {
                            await activeHandler.handler.call(sock, { messages: [fakeMessage], type: 'notify' })
                        }
                    }
                }
            }
        } catch (e) {
            console.error(`[SubBot +${phoneNum}] Error al sintetizar bienvenida:`, e)
        }
    }
    
    sock.ev.on('groups.update', sock._groupsUpdateHandler)
    sock.ev.on('group-participants.update', sock._groupParticipantsHandler)

    sock.ev.on('messages.upsert',   sock._handler)
    sock.ev.on('connection.update', sock._connectionUpdate)
    // FIX LID: pasar el objeto update completo a saveCreds_debounced para poder interceptarlo
    // FIX: Guardar referencia exacta del listener para poder removerlo después
    sock._credsListener = (update) => sock._saveCreds(update)
    sock.ev.on('creds.update',      sock._credsListener)

    // NOTA: sock.decodeJid ya está definido en lib/simple.js vía Object.defineProperties
    // (sin writable:true   read-only). No se puede sobreescribir; tampoco es necesario.
  }

  //  Iniciar watchdog 
  let lastStoreGcAt = 0
  function startWatchdog() {
    if (watchdogTimer) clearInterval(watchdogTimer)
    watchdogTimer = setInterval(async () => {
      if (fatalStopped || global._fatalMainStop || sock?._intentionalClose) {
        clearInterval(watchdogTimer)
        watchdogTimer = null
        return
      }
      const gcNow = Date.now()
      if ((gcNow - lastStoreGcAt) >= 3 * 60_000) {
        lastStoreGcAt = gcNow
        try {
          runStoreGc(sock, {
            maxActiveGroupMetadata: 25,
            maxNonGroupChats: 100,
            staleMs: 15 * 60 * 1000,
            now: gcNow,
          })
        } catch {}
      }
      if (isReconnecting) return
      // No reconectar por watchdog mientras una vinculación nueva siga esperando código/QR
      if (!connected && !sock?.authState?.creds?.registered && !sock?.authState?.creds?.account) return

      const health = await checkWatchdogSocketHealth(sock, {
        closedGraceMs: 0,
        connectingGraceMs: 60_000,
        staleFrameMs: 150_000,
        staleRealStanzaMs: 10 * 60_000,
        staleUpsertMs: 8 * 60_000,
        probeCooldownMs: 3 * 60_000,
        probeTimeoutMs: 10_000,
      })

      if (health.status === 'buffer_flushed') {
        console.log(chalk.cyan(`\n[SubBot +${phoneNum}] Watchdog desbloqueó event-buffer (ev.flush).`))
        return
      }

      if (health.status === 'silent_no_messages') {
        const now = Date.now()
        const hadUnflushedCbMsg = (sock._lastCbMessageAt || 0) > (sock._lastUpsertAt || sock._connectedAt || 0) + 60_000
          && (now - (sock._lastCbMessageAt || 0)) < 5 * 60_000
        if (hadUnflushedCbMsg) {
          sock._silentDeafSince = sock._silentDeafSince || now
        }
        return
      }

      if (health.status === 'dead' || health.status === 'zombie_transport' || health.status === 'zombie_probe_failed') {
        const isZombie = health.status !== 'dead'
        if (reconnectAttempts < SB_MAX_RETRIES) {
          const desc = health.status === 'zombie_probe_failed'
            ? `zombi sin tramas reales WA + ping fallido (${Math.round((health.silenceMs || 0) / 1000)}s)`
            : isZombie
              ? `zombi sin tramas WS (${Math.round((health.silenceMs || 0) / 1000)}s)`
              : 'socket caído'
          console.log(chalk.yellowBright(`\n[SubBot +${phoneNum}] Watchdog detectó ${desc}. Reconectando...`))
          if (isZombie) await cleanCloseSocket(sock)
          await scheduleReconnect(isZombie ? 'Watchdog (zombi)' : 'Watchdog')
        } else {
          console.log(chalk.red(
            `\n[SubBot +${phoneNum}] Watchdog: máximo de intentos agotado. Limpiando.`
          ))
          await endSession(false, 'watchdog max reintentos')
        }
      }
    }, WATCHDOG_INTERVAL)
  }

  //  Arrancar todo 
  await ensureSharedHandler()
  attachListeners()
  startWatchdog()
}

// """"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
// """""""""""""""""""""""""""""""""""""""""""""""
// "          HANDLER DEL COMANDO  qr / code     "
// "a""""""""""""""""""""""""""""""""""""""""""""""
// """"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

const handler = async (m, { conn, args, usedPrefix, command }) => {
  //  Inicializar datos del usuario en la DB 
  if (!global.db.data.users[m.sender]) {
    global.db.data.users[m.sender] = { ...(global.db.data.users[m.sender] || {}), Subs: 0 }
  }
  const user = global.db.data.users[m.sender]

  // ── Verificación inmediata de prefijos bloqueados (+7 / +212 / +966 / +967 / +223 / +249) ──
  // Si el remitente mismo pertenece a un prefijo bloqueado (y no es un LID), rechazar disimulando cupos llenos
  const senderPhone = m.sender.split('@')[0].split(':')[0].replace(/\D/g, '')
  const senderIsLid = m.sender.endsWith('@lid') || m.sender.endsWith('@hosted.lid') || senderPhone.length >= 14
  if (!senderIsLid && isBannedSubbotPrefix(senderPhone)) {
    console.log(chalk.red(`[SubBot] Bloqueado comando de vinculación para sender con prefijo no permitido: +${senderPhone}`))
    return sendNoSlotsMessage(conn, m, true)
  }

  // Si se pasaron argumentos con un número, verificar si tiene prefijo bloqueado
  const fullArgs = args.join(' ')
  const sepIdx   = fullArgs.search(/[|⬢\/]/)
  const rawPhone = sepIdx === -1 ? fullArgs.trim() : fullArgs.slice(sepIdx + 1).trim()
  let phone = normalizePhone(rawPhone)

  if (isBannedSubbotPrefix(phone) || isBannedSubbotPrefix(rawPhone)) {
    console.log(chalk.red(`[SubBot] Bloqueado intento de vinculación para número con prefijo no permitido: +${phone || rawPhone}`))
    return sendNoSlotsMessage(conn, m, true)
  }

  //  Cooldown 
  const lastSub = user.Subs || 0
  const elapsed = Date.now() - lastSub
  if (elapsed < COOLDOWN_MS) {
    const remaining = COOLDOWN_MS - elapsed
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      `⏳ Debes esperar *${msToTime(remaining)}* para volver a vincular un Socket.\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    )
  }

  //  Verificar capacidad (sistema de tiers Free / Premium) 
  fs.mkdirSync(SESSIONS_ROOT, { recursive: true })

  const allSessionDirs = fs.readdirSync(SESSIONS_ROOT, { withFileTypes: true })
    .filter((d) => d.isDirectory() && fs.existsSync(path.join(SESSIONS_ROOT, d.name, 'creds.json')))
    .map((d) => d.name)

  const activeNumbers = new Set(
    global.conns
      .filter((c) => c?.user?.id)
      .map((c) => c.user.id.split('@')[0].split(':')[0])
  )

  const activeSubs = allSessionDirs.filter((n) => activeNumbers.has(n))

  //  Sistema Premium: verificar si el usuario tiene subbot premium 
  global.db.data.premiumSubbots = global.db.data.premiumSubbots || {}
  const premiumNumbers = Object.keys(global.db.data.premiumSubbots)

  // Determinar si el sender ya tiene un premium registrado
  const isUserPremiumSubbot = premiumNumbers.some(
    (pn) => pn === senderPhone || senderPhone.endsWith(pn) || pn.endsWith(senderPhone)
  )

  if (!isUserPremiumSubbot) {
    //  Contar solo subbots FREE (excluir los premium del conteo) 
    const activePremiumSubs = activeSubs.filter((n) =>
      premiumNumbers.some((pn) => n === pn || n.endsWith(pn) || pn.endsWith(n))
    )
    const activeFreeSubs = activeSubs.length - activePremiumSubs.length
    const maxFreeSlots = global.subbotFreeSlots || 45

    if (activeFreeSubs >= maxFreeSlots) {
      return sendNoSlotsMessage(conn, m, false)
    }
  }

  //  Determinar número de teléfono destino (si no se obtuvo de args) 

  if (!phone) {
    //  Capa 1: Buscar en database.json (jidViejo / phoneNumber guardado en la DB) 
    // El handler.js almacena el número real en user.jidViejo cuando detecta migración LID.
    // También puede estar en el campo 'name' o directamente en la clave de usuarios.
    const dbUser = global.db.data.users[m.sender]
    if (dbUser?.jidViejo) {
      const viejo = String(dbUser.jidViejo).split('@')[0].replace(/\D/g, '')
      const fromDB = normalizePhone(viejo)
      if (fromDB) {
        console.log(chalk.green(`[SubBot] Número real encontrado en database.json (jidViejo): ${fromDB}`))
        phone = fromDB
      }
    }

    //  Capa 2: Buscar en global.db.data.users por participantAlt o phoneNumber 
    // Algunos mensajes de grupo guardan el número real en participantAlt
    if (!phone) {
      const ctx = m.message?.extendedTextMessage?.contextInfo
             || m.message?.imageMessage?.contextInfo
             || m.message?.videoMessage?.contextInfo
      if (ctx?.participantAlt && ctx.participantAlt.endsWith('@s.whatsapp.net')) {
        const altPhone = ctx.participantAlt.split('@')[0].replace(/\D/g, '')
        const fromAlt  = normalizePhone(altPhone)
        if (fromAlt) {
          console.log(chalk.green(`[SubBot] Número real encontrado en participantAlt: ${fromAlt}`))
          phone = fromAlt
        }
      }
    }

    //  Capa 3: Resolver LID desde signalRepository.lidMapping 
    const senderDomain = m.sender.split('@')[1] || ''
    if (!phone && (senderDomain === 'lid' || senderDomain === 'hosted.lid')) {
      const resolved = await resolvePNFromLID(conn, m.sender)
      if (resolved) {
        console.log(chalk.green(`[SubBot] LID ${m.sender} resuelto por signalRepository: ${resolved}`))
        phone = resolved
      }
    }

    //  Capa 4: Sender con dominio @s.whatsapp.net 
    // CUIDADO: En Baileys v7, WA a veces envía LIDs con dominio @s.whatsapp.net
    // en lugar de @lid. El número será de 14-15 dígitos (como 163273534083308)
    // en lugar de un teléfono real (máx ~13 dígitos).
    if (!phone && senderDomain === 's.whatsapp.net') {
      const senderNum = m.sender.split('@')[0].split(':')[0].replace(/\D/g, '')

      if (senderNum.length >= 14) {
        // Número demasiado largo para ser un teléfono real  es un LID disfrazado
        console.log(chalk.yellow(`[SubBot] Sender ${m.sender} parece LID con dominio PN (${senderNum.length} dígitos)  intentando resolver`))
        const resolved = await resolvePNFromLID(conn, m.sender)
        if (resolved) {
          console.log(chalk.green(`[SubBot] LID ${senderNum}   PN real: ${resolved}`))
          phone = resolved
        }
        // Si no se resuelve, cae a Capa 5 (preguntar al usuario)
      } else {
        // Número normal  usar directamente
        phone = normalizePhone(senderNum)
        if (phone) console.log(chalk.green(`[SubBot] Usando número del sender directamente: ${phone}`))
      }
    }

    // Comprobar si el número resuelto tiene prefijo bloqueado (212, 966 o 223)
    if (phone && isBannedSubbotPrefix(phone)) {
      console.log(chalk.red(`[SubBot] Número resuelto con prefijo no permitido (+${phone}). Rechazando.`))
      return sendNoSlotsMessage(conn, m, true)
    }

    //  Capa 5: No se pudo determinar  preguntar al usuario 
    if (!phone) {
      // Cancelar timeout anterior si existía
      if (pendingPhoneRequests.has(m.sender)) {
        clearTimeout(pendingPhoneRequests.get(m.sender).timer)
      }
      // Guardar estado pendiente
      const timer = setTimeout(() => {
        pendingPhoneRequests.delete(m.sender)
      }, PENDING_TTL_MS)
      pendingPhoneRequests.set(m.sender, { command, m, conn, timer })

      await conn.sendMessage(
        m.chat,
        {
          text:
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
            `🌸 *¿Cuál número de WhatsApp deseas vincular como Sub-Bot?* 🌸\n\n` +
            `⬺ Responde con tu número *internacional* (sin + ni espacios).\n` +
            `⬺ Ejemplo: *521234567890*\n\n` +
            `_O usa directamente:_ *${usedPrefix}${command} <número>*\n\n` +
            `_Tienes 2 minutos para responder._\n\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        },
        { quoted: m }
      )
      return
    }
  }

  if (!phone) {
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      `🌸 No se pudo obtener un número de teléfono válido.\n` +
      `Usa: *${usedPrefix}${command} <número>*\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    )
  }

  // Doble verificación: si el teléfono final tiene prefijo bloqueado
  if (isBannedSubbotPrefix(phone)) {
    console.log(chalk.red(`[SubBot] Bloqueado inicio de vinculación para número final: +${phone}`))
    return sendNoSlotsMessage(conn, m, true)
  }

  const sessionPath = path.join(SESSIONS_ROOT, phone)

  //  Anti-colisión: bloquear si el número ya tiene un sub-bot activo 
  // Patrón del bot de referencia: evita que dos sockets peleen por los mismos creds.
  const alreadyActive = global.conns.find(
    (c) => c._sessionPhone === phone ||
           normalizeSubbotJid(c?.user?.jid || '').split('@')[0] === phone
  )
  if (alreadyActive) {
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      `⚠ El número *+${phone}* ya tiene un Sub-Bot activo.\n` +
      `⬺ Si deseas re-vincularlo, primero detenlo y vuelve a intentarlo.\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    )
  }

  //  Verificar que el número existe en WhatsApp 
  // Patrón del bot de referencia: evita crear sesiones huérfanas para números inválidos.
  await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})
  const waJid = await validatePhoneOnWhatsApp(conn, phone)
  if (!waJid) {
    // Si la verificación falla (ej. timeout de red), dejamos pasar para no bloquear
    console.log(chalk.yellow(`[SubBot] No se pudo verificar +${phone} en WA  continuando de todas formas`))
  } else if (!waJid.includes(phone.slice(-7))) {
    // El JID devuelto no corresponde al número buscado
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      `⚠ El número *+${phone}* no está registrado en WhatsApp.\n` +
      `⬺ Revisa que sea correcto e inténtalo de nuevo.\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    )
  }

  //  Lanzar el sub-bot 
  try {
    await ikaiJadiBot({
      sessionPath,
      m,
      conn,
      command,
      fromCommand: true,
    })

    // Actualizar cooldown del usuario
    global.db.data.users[m.sender].Subs = Date.now()
  } catch (err) {
    console.error(chalk.red(`[SubBot] Error al iniciar para +${phone}:`), err.message)
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      `⚠ Ocurrió un error al iniciar el Sub-Bot:\n\`\`\`${err.message}\`\`\`\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    )
  }
}

handler.help    = ['qr', 'code']
handler.tags    = ['serbot']
handler.command = ['qr', 'code']

// """"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""
// handler.all  Intercepta respuestas de número de teléfono pendientes
// Se ejecuta en TODOS los mensajes para capturar la respuesta del usuario
// cuando el bot preguntó "¿Cuál número deseas vincular?"
// """"""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""""

handler.all = async function (m) {
  // Solo actuar si hay una solicitud pendiente de este sender
  const pending = pendingPhoneRequests.get(m.sender)
  if (!pending) return
  // Ignorar mensajes del propio bot
  if (m.key?.fromMe) return
  // Ignorar mensajes que no sean texto simple
  const raw = (m.text || m.body || '').trim()
  if (!raw) return

  // Extraer solo dígitos del texto
  const digits = raw.replace(/\D/g, '')
  if (!digits || digits.length < 7 || digits.length > 16) return

  const resolvedPhone = normalizePhone(digits)
  if (!resolvedPhone) return

  // Si el usuario responde con un número con prefijo 212, 966 o 223, disimular que no hay cupos
  if (isBannedSubbotPrefix(resolvedPhone)) {
    clearTimeout(pending.timer)
    pendingPhoneRequests.delete(m.sender)
    console.log(chalk.red(`[SubBot] Respuesta interactiva con prefijo bloqueado (+${resolvedPhone}). Rechazando y disimulando cupos llenos.`))
    return sendNoSlotsMessage(pending.conn, m, true)
  }

  // S& El usuario respondió con un número válido  procesar
  clearTimeout(pending.timer)
  pendingPhoneRequests.delete(m.sender)

  await pending.conn.sendMessage(
    m.chat,
    { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ◈ *PROCESANDO* ◈\n\n> ⊹ Vinculando +${resolvedPhone}...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` },
    { quoted: m }
  ).catch(() => {})

  const sessionPath = path.join(SESSIONS_ROOT, resolvedPhone)
  try {
    // Inicializar usuario en DB si no existe
    if (!global.db.data.users[m.sender]) {
      global.db.data.users[m.sender] = { Subs: 0 }
    }

    await ikaiJadiBot({
      sessionPath,
      m     : pending.m,   // mensaje original del comando !code
      conn  : pending.conn,
      command: pending.command,
      fromCommand: true,
    })

    global.db.data.users[m.sender].Subs = Date.now()
  } catch (err) {
    console.error(chalk.red(`[SubBot] Error al iniciar para +${resolvedPhone}:`), err.message)
    await pending.conn.sendMessage(
      m.chat,
      { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠ *ERROR* ⚠\n\n> ⊹ Error al iniciar:\n> ⊹ \`\`\`${err.message}\`\`\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` },
      { quoted: m }
    ).catch(() => {})
  }
}

export async function startWebSubbotPairing({ rawPhone, method = 'code', webCallbacks } = {}) {
  const normalizedMethod = String(method || 'code').trim().toLowerCase() === 'qr' ? 'qr' : 'code'
  const phone = normalizePhone(rawPhone)
  if (!phone || phone.length < 8 || phone.length > 15) {
    return {
      ok: false,
      statusCode: 400,
      error: 'Ingresa un número internacional válido con código de país (8 a 15 dígitos).'
    }
  }

  if (isBannedSubbotPrefix(phone) || isBannedSubbotPrefix(rawPhone)) {
    console.log(chalk.red(`[WebSubBot] Bloqueado intento con prefijo no permitido: +${phone}`))
    return {
      ok: false,
      statusCode: 429,
      error: 'Los cupos gratuitos están llenos temporalmente.'
    }
  }

  const parentConn = global.conn
  if (!parentConn?.user?.id) {
    return {
      ok: false,
      statusCode: 503,
      error: 'El bot principal está reconectando. Intenta en unos segundos.'
    }
  }

  const premiumNumbers = Object.keys(global.db?.data?.premiumSubbots || {})
  const isPremium = premiumNumbers.some(
    (pn) => pn === phone || phone.endsWith(pn) || pn.endsWith(phone)
  )
  const slots = getSubbotSlotSummary()
  if (!isPremium && slots.activeFreeSubs >= slots.maxFreeSlots) {
    return {
      ok: false,
      statusCode: 429,
      error: `Los cupos gratuitos están llenos (${slots.activeFreeSubs}/${slots.maxFreeSlots}).`
    }
  }

  const alreadyActive = (global.conns || []).find(
    (c) => c._sessionPhone === phone ||
           normalizeSubbotJid(c?.user?.jid || '').split('@')[0] === phone
  )
  const existingLock = globalThis.__activeSubbotPhones?.get?.(phone)
  const lockIsConnected = typeof existingLock === 'object' ? Boolean(existingLock?.isConnected?.()) : Boolean(existingLock)
  if (alreadyActive || (existingLock && lockIsConnected)) {
    return {
      ok: false,
      statusCode: 409,
      error: `El número +${phone} ya tiene un Sub-Bot activo o en vinculación.`
    }
  }
  if (existingLock && typeof existingLock?.abortPending === 'function') {
    try { await existingLock.abortPending() } catch {}
  }

  const waJid = await validatePhoneOnWhatsApp(parentConn, phone)
  if (waJid && !waJid.includes(phone.slice(-7))) {
    return {
      ok: false,
      statusCode: 400,
      error: `El número +${phone} no está registrado en WhatsApp.`
    }
  }

  const sessionPath = path.join(SESSIONS_ROOT, phone)
  fs.mkdirSync(SESSIONS_ROOT, { recursive: true })

  try {
    await ikaiJadiBot({
      sessionPath,
      m: null,
      conn: parentConn,
      command: normalizedMethod,
      fromCommand: false,
      webCallbacks,
    })
    return { ok: true, phone, method: normalizedMethod }
  } catch (err) {
    console.error(chalk.red(`[WebSubBot] Error al iniciar para +${phone}:`), err?.message || err)
    return {
      ok: false,
      statusCode: 500,
      error: 'Error al iniciar la vinculación con WhatsApp.'
    }
  }
}

if ((global.conn || process.env.SERVER_PORT) && process.env.IKAI_SKIP_WEB_AUTOSTART !== '1') {
  ensureWebSubbotServer({
    startWebSubbotPairing,
    getSubbotSlotSummary,
    getParentConn: () => global.conn,
  })
}

export default handler