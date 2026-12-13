// Temp files are centralized outside the project folder.
// Default: /tmp/ikai-bot on Linux, OS temp/ikai-bot on Windows.
process.env['NODE_TLS_REJECT_UNAUTHORIZED'] = '1'

import './scripts/patch-baileys.js'
import { botTmpDir, botMediaDir, formatBytes, getPathSpace, tmpIsRam } from './lib/tmp.js'
import './settings.js'
import { setupGlobalGetters } from './lib/bot-context.js'

setupGlobalGetters()
import { setupMaster, fork } from 'cluster'
import { watchFile, unwatchFile } from 'fs'
import cfonts from 'cfonts'
import {createRequire} from 'module'
import {fileURLToPath, pathToFileURL} from 'url'
import {platform} from 'process'
import * as ws from 'ws'
import fs, {readdirSync, statSync, unlinkSync, existsSync, mkdirSync, readFileSync, rmSync, watch} from 'fs'
// FIX I/O: versiones asíncronas para operaciones en caliente (clearTmp, purge de sesiones)
import {readdir, stat, unlink, mkdir, readFile, rm} from 'fs/promises'
import yargs from 'yargs';
import {spawn} from 'child_process'
import lodash from 'lodash'
import { ikaiJadiBot } from './plugins/owner/jadibot-serbot.js';
import chalk from 'chalk'
import syntaxerror from 'syntax-error'
import {format} from 'util'
import boxen from 'boxen'
import P from 'pino'
import pino from 'pino'
import Pino from 'pino'
import path, { join, dirname } from 'path'
import {Boom} from '@hapi/boom'
import {makeWASocket, protoType, serialize} from './lib/simple.js'
import {Low, JSONFile} from 'lowdb'
import { SQLiteAdapter } from './lib/sqlite-adapter.js'
import {mongoDB, mongoDBV2} from './lib/mongoDB.js'
import store from './lib/store.js'
import { recordInspectorMessage, cloneMessageShell } from './lib/message-inspector.js'
import { bindCallHandler } from './lib/baileys-features.js'
import { syncVoipOwnerSocket } from './lib/voip-owner.js'
import { ensureWebSubbotServer } from './lib/web-subbot.js'
import { startBirthdayEventScheduler } from './lib/event-utils.js'
import {
    buildParticipantStubMessage,
    evictRemovedParticipantsFromCache,
    extractParticipantIds,
    resolveParticipantJid,
} from './lib/group-routing.js'
import {
    createBaileysDiagLogger,
    markDiagBotStatus,
    recordDiagCounter,
    recordThrottledError,
    registerDiagBot,
    registerDiagStateProvider,
    startDiagReporter,
} from './lib/diag-logger.js'
import {
    fetchSafeWaVersion,
    shouldAllowHistorySync,
    trackSocketActivity,
    checkWatchdogSocketHealth,
    createSignalKeyCache,
    createBoundedCache,
    createSocketUserDevicesCache,
    classifyDisconnectReason,
    cleanCloseSocket,
    createDebouncedCredsSaver,
} from './lib/connection-guard.js'
import { pruneAllBotSessionsAsync } from './lib/session-cleaner.js'
try {
    const { default: sharp } = await import('sharp')
    sharp?.cache?.({ memory: 16, files: 0, items: 20 })
    sharp?.concurrency?.(1)
} catch {}
// Cache de mensajes recientes (sustituye makeInMemoryStore removido en Baileys v7)
// Guarda los últimos 500 mensajes para responder correctamente a los Retry Requests
// y evitar el bucle de burbujas vacías en grupos.
const msgCache = new Map()
const MSG_CACHE_MAX = 400
const {proto, ALL_WA_PATCH_NAMES} = await import('baileys')
import pkg from 'google-libphonenumber'
const { PhoneNumberUtil } = pkg
const phoneUtil = PhoneNumberUtil.getInstance()
const {DisconnectReason, useMultiFileAuthState, fetchLatestBaileysVersion, fetchLatestWaWebVersion, makeCacheableSignalKeyStore, jidNormalizedUser, Browsers} = await import('baileys')
import readline, { createInterface } from 'readline'
import NodeCache from 'node-cache'
import qrcode from 'qrcode'
const {CONNECTING} = ws
const {chain} = lodash
const PORT = process.env.PORT || process.env.SERVER_PORT || 3000

//const yuw = dirname(fileURLToPath(import.meta.url))
//let require = createRequire(megu)
let { say } = cfonts

console.log(chalk.bold.redBright(`\n✦ Iniciando Ikai ✦\n`))

say('IkaiBot-MD', {
font: 'block',
align: 'center',
colors: ['magentaBright']
})

say(`By Liu`, {
font: 'console',
align: 'center',
colors: ['blueBright']
})

protoType()
serialize()

global.__filename = function filename(pathURL = import.meta.url, rmPrefix = platform !== 'win32') {
return rmPrefix ? /file:\/\/\//.test(pathURL) ? fileURLToPath(pathURL) : pathURL : pathToFileURL(pathURL).toString();
}; global.__dirname = function dirname(pathURL) {
return path.dirname(global.__filename(pathURL, true))
}; global.__require = function require(dir = import.meta.url) {
return createRequire(dir)
}

global.API = (name, path = '/', query = {}, apikeyqueryname) => (name in global.APIs ? global.APIs[name] : name) + path + (query || apikeyqueryname ? '?' + new URLSearchParams(Object.entries({...query, ...(apikeyqueryname ? {[apikeyqueryname]: global.APIKeys[name in global.APIs ? global.APIs[name] : name]} : {})})) : '');

global.timestamp = {start: new Date}

const __dirname = global.__dirname(import.meta.url)
global.rutaJadiBot = join(__dirname, './JadiBots')
const BOT_TMP_DIR = botTmpDir
try {
const tmpSpace = getPathSpace(BOT_TMP_DIR)
const cwdSpace = getPathSpace(__dirname)
  console.log(`[Temp/RAM]  ${BOT_TMP_DIR} libre: ${formatBytes(tmpSpace.freeBytes)} / ${formatBytes(tmpSpace.totalBytes)} ${tmpIsRam ? '⚡ (tmpfs RAM)' : '💾 (disco)'}`)
  try {
    const mediaSpace = getPathSpace(botMediaDir)
    console.log(`[Temp/DISK] ${botMediaDir} libre: ${formatBytes(mediaSpace.freeBytes)} / ${formatBytes(mediaSpace.totalBytes)} 💾 (videos/media)`)
  } catch (_) {}
console.log(`[Disk] ${__dirname} libre: ${formatBytes(cwdSpace.freeBytes)} / ${formatBytes(cwdSpace.totalBytes)}`)
} catch (err) {
console.error('[Temp] No se pudo leer el espacio disponible:', err.message)
}

global.opts = new Object(yargs(process.argv.slice(2)).exitProcess(false).parse())
global.prefix = new RegExp('^[#/!.]')
// global.opts['db'] = process.env['db']

// Base de datos: SQLite Reforzado (prioridad estándar) → Cloud (si URL) → JSON (solo si --db json)
const _sqlitePath = './src/database/database.sqlite'
const _jsonPath = './src/database/database.json'
let _dbAdapter
if (/https?:\/\//.test(opts['db'] || '')) {
    _dbAdapter = new cloudDBAdapter(opts['db'])
    console.log(chalk.bold.cyan('📦 Base de datos: Cloud (URL remota)'))
} else if (opts['db'] === 'json') {
    _dbAdapter = new JSONFile(_jsonPath)
    console.log(chalk.bold.yellow('📦 Base de datos: JSON (forzado por flag --db json)'))
} else {
    _dbAdapter = new SQLiteAdapter(_sqlitePath, { maxBackups: 7, backupIntervalHours: 6 })
    console.log(chalk.bold.green('📦 Base de datos: SQLite Reforzado (database.sqlite con guardado atómico, proxy profundo y auto-recuperación)'))
}
global.db = new Low(_dbAdapter)
global.dbAdapter = _dbAdapter

global.DATABASE = global.db 
global.loadDatabase = async function loadDatabase() {
if (global.db.READ) {
    return new Promise((resolve) => {
      const intervalId = setInterval(() => {
        if (!global.db.READ) {
          clearInterval(intervalId)
          resolve(global.db.data == null ? global.loadDatabase() : global.db.data)
        }
      }, 1000)
    })
}
if (global.db.data !== null) return
global.db.READ = true
let readFailed = false
await global.db.read().catch(async err => {
    console.error('❌ Error crítico al cargar la base de datos:', err)
    readFailed = true
})
global.db.READ = null

// Si read() falló y existe un archivo de base de datos previo en disco (>1MB),
// activar MODO PROTECCIÓN para evitar sobrescribir con un objeto vacío
if (readFailed || !global.db.data) {
    if (fs.existsSync(_sqlitePath) && fs.statSync(_sqlitePath).size > 1024 * 1024) {
        global.db._safetyReadOnly = true
        console.error(chalk.bold.bgRed.white(
            '\n🚨 [SAFETY LOCK ACTIVADO] No se pudieron cargar los datos desde disco.\n' +
            '   Para proteger tu base de datos de 69+ MB, las escrituras automáticas han sido BLOQUEADAS.\n' +
            '   Usa el backup en src/database/database.sqlite.bak o src/database/backups/ para restaurar.\n'
        ))
    }
}

global.db.data = {
users: {},
chats: {},
stats: {},
msgs: {},
sticker: {},
settings: {},
lidmap: {},
subbots: {},
premiumSubbots: {},
restrictedSubbots: {},
stickerPacks: {},
sreact: {},
...(global.db.data || {}),
}
global.db.chain = chain(global.db.data)

// ── Saneamiento e Integridad de Base de Datos al Iniciar ─────────────
// 1. Usuarios: Auto-desbanear usuarios con bans huérfanos/expirados (elimina bloqueos tras reinicio)
try {
    let unbannedCount = 0
    const now = Date.now()
    const users = global.db.data.users || {}
    for (const [userId, user] of Object.entries(users)) {
        if (!user) continue
        if (user.banned) {
            const bannedUntil = user.bannedUntil || 0
            if (!bannedUntil || now > bannedUntil) {
                user.banned = false
                user.bannedAt = 0
                user.bannedUntil = 0
                user.bannedReason = ''
                user.antispam = 0
                unbannedCount++
            }
        }
        if (user.antispam && !user.banned) user.antispam = 0
        for (const k of Object.keys(user)) {
            if (k.startsWith('_spam_')) delete user[k]
        }
    }
    if (unbannedCount > 0) {
        console.log(chalk.bold.green(`[DB Integrity] Liberados ${unbannedCount} usuario(s) con bans huérfanos/expirados.`))
    }
} catch (e) {
    console.error('[DB Integrity] Error al sanear usuarios:', e.message)
}

// 2. Grupos: Limpiar primaryBot heredados del bug de asignación automática
try {
    let cleanedPrimary = 0
    const chats = global.db.data.chats || {}
    for (const [chatId, chat] of Object.entries(chats)) {
        if (!chat?.primaryBot) continue
        // Preservar SOLO si fue configurado manualmente por un admin con .setprimary
        if (!chat.primaryBotManual) {
            delete chat.primaryBot
            if (chat._primaryBotTs) delete chat._primaryBotTs
            cleanedPrimary++
        }
    }
    if (cleanedPrimary > 0) {
        console.log(chalk.bold.yellow(`[DB Integrity] Limpiados ${cleanedPrimary} grupo(s) con primaryBot automático heredado.`))
    }
} catch (e) {
    console.error('[DB Integrity] Error al sanear grupos:', e.message)
}

// 3. Saneamiento global de botOff y auditoría de grupos silenciados / primaryBotManual
try {
    const settings = global.db.data.settings || {}
    const gSet = settings['__global__']
    if (gSet?.botOff && !gSet.botOffByROwner) {
        gSet.botOff = false
        delete gSet.botOffBy
        delete gSet.botOffAt
        console.log(chalk.bold.yellow('[DB Integrity] __global__.botOff sin firma ROwner desactivado automáticamente.'))
    }

    const allChats = Object.entries(global.db.data.chats || {})
    const bannedChats = allChats.filter(([, c]) => Boolean(c?.isBanned)).map(([id]) => id)
    const manualPrimaryChats = allChats
        .filter(([, c]) => Boolean(c?.primaryBot && c?.primaryBotManual))
        .map(([id, c]) => `${id}->${c.primaryBot}`)

    console.log(chalk.bold.cyan(
        `[DB Integrity] botOff=${Boolean(gSet?.botOff)} (byROwner=${Boolean(gSet?.botOffByROwner)}), bannedChats=${bannedChats.length}, manualPrimary=${manualPrimaryChats.length}, self=${Boolean(opts['self'])}, nyimak=${Boolean(opts['nyimak'])}`
    ))
    if (bannedChats.length > 0) {
        console.log(chalk.yellow(`[DB Integrity] Grupos isBanned=true (primeros 10): ${bannedChats.slice(0, 10).join(', ')}`))
    }
    if (manualPrimaryChats.length > 0) {
        console.log(chalk.cyan(`[DB Integrity] Grupos primaryBotManual (primeros 10): ${manualPrimaryChats.slice(0, 10).join(', ')}`))
    }
} catch (e) {
    console.error('[DB Integrity] Error al auditar botOff/chats:', e.message)
}
}
await loadDatabase()

// Fix 1: useMultiFileAuthState solo retorna { state, saveCreds } en Baileys v7+
const initialAuth = await useMultiFileAuthState(global.sessions)
let currentAuthState = initialAuth.state
let currentRawSaveCreds = initialAuth.saveCreds
let currentSaveCreds = createDebouncedCredsSaver(currentRawSaveCreds, { delayMs: 800 })
// Fix 2: msgRetryCounterMap eliminado en Baileys v7 — solo usar msgRetryCounterCache
// VPS: 5.96 GiB RAM libre → TTL extendido a 3h (menos GC pressure)
const msgRetryCounterCache = new NodeCache({ stdTTL: 30 * 60, checkperiod: 300, useClones: false })
global.msgRetryCounterCache = msgRetryCounterCache // EXPUESTO PARA SUBBOTS
const waVersionInfo = await fetchSafeWaVersion({ fetchLatestWaWebVersion, fetchLatestBaileysVersion })
const { version } = waVersionInfo
console.log(chalk.cyan(`[WA Version] Usando v${version.join('.')} (fuente: ${waVersionInfo.source})`))
let phoneNumber = global.botNumber

const methodCodeQR = process.argv.includes("qr")
const methodCode = !!phoneNumber || process.argv.includes("code")
// Fix 3: mobile API eliminada en Baileys v7 (@deprecated) — variable removida
const colores = chalk.bgMagenta.white
const opcionQR = chalk.bold.green
const opcionTexto = chalk.bold.cyan
const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
const question = (texto) => new Promise((resolver) => rl.question(texto, resolver))

let opcion
if (methodCodeQR) {
opcion = '1'
}
if (!methodCodeQR && !methodCode && !fs.existsSync(`./${sessions}/creds.json`)) {
do {
opcion = await question(colores('⌨ Como quieres iniciar el juego:\n') + opcionQR('1. Con código QR\n') + opcionTexto('2. Con código de texto de 8 dígitos\n--> '))

if (!/^[1-2]$/.test(opcion)) {
console.log(chalk.bold.redBright(`✦ No se permiten numeros que no sean 1 o 2, tampoco letras o símbolos especiales.`))
}} while (opcion !== '1' && opcion !== '2' || fs.existsSync(`./${sessions}/creds.json`))
} 

if ((opcion === '2' || methodCode) && !fs.existsSync(`./${sessions}/creds.json`)) {
  opcion = '2'
  if (!phoneNumber) {
    do {
      phoneNumber = await question(chalk.bgBlack(chalk.bold.greenBright(`✦ Por favor, Ingrese el número de WhatsApp.\n${chalk.bold.yellowBright(`✏  Ejemplo: 50581xxxxxx`)}\n${chalk.bold.magentaBright('---> ')}`)))
      phoneNumber = phoneNumber.replace(/\D/g,'')
      if (!phoneNumber.startsWith('+')) {
        phoneNumber = `+${phoneNumber}`
      }
    } while (!await isValidPhoneNumber(phoneNumber))
  }
}
rl.close()

console.info = () => {} 
console.debug = () => {} 

// Cache LRU+TTL acotado (máx 600 grupos, TTL 1 hora) compartido entre main y subbots
const groupMetadataCache = createBoundedCache({
    ttlMs: 60 * 60 * 1000,
    maxKeys: 600,
    pruneIntervalMs: 10 * 60 * 1000,
})
global.groupMetadataCache = groupMetadataCache // expuesto para handler.js
// Flag para registrar los listeners de caché solo UNA vez (evita duplicados en reconexiones)
// NOTA: Flag eliminado — se usa bindGroupCache() en cada socket nuevo.

let mainSignalCache = createSignalKeyCache(30 * 60)
const mainUserDevicesCache = createSocketUserDevicesCache(() => global.conn || { authState: currentAuthState })

const connectionOptions = {
    version,
    logger: createBaileysDiagLogger('MAIN'),
    browser: Browsers.ubuntu('Chrome'),
    printQRInTerminal: false,
    auth: {
        creds: currentAuthState.creds,
        keys: makeCacheableSignalKeyStore(currentAuthState.keys, Pino({ level: 'fatal' }).child({ level: 'fatal' }), mainSignalCache)
    },
    connectTimeoutMs: 60_000,
    defaultQueryTimeoutMs: 30_000,      // FIX: previene queries colgadas (antes: undefined = infinito)
    shouldIgnoreJid: (jid) => jid?.endsWith('@broadcast') || false,
    syncFullHistory: false,
    shouldSyncHistoryMessage: shouldAllowHistorySync,
    appStateMacVerification: { patch: false, snapshot: false },
    fireInitQueries: true,
    generateHighQualityLinkPreview: false,
    enableAutoSessionRecreation: true,
    markOnlineOnConnect: true,
    maxMsgRetryCount: 2,                // FIX: reduce retries (default 5 causa bucles en 200 grupos)
    msgRetryCounterCache,               // FIX: conecta el cache de retries (antes: no conectado → retries duplicados)
    recentMessageCache: { maxMessages: 512, ttlMs: 300_000 }, // Baileys 7.2+: mantiene límite 512 / 5 min
    userDevicesCache: mainUserDevicesCache, // caché LRU+TTL global compartida entre bots con aislamiento propio
    keepAliveIntervalMs: 25_000,        // FIX: igual al cliente oficial de WA Web (~25s). Menor = más tráfico sospechoso
    cachedGroupMetadata: async (jid) => groupMetadataCache.get(jid), // FIX: evita groupMetadata() directo al enviar msgs
    getMessage: async (key) => {        // FIX: conecta msgCache para evitar burbujas vacías
        const cacheKey = getMessageCacheKey(key)
        const cached = msgCache.get(cacheKey)
            || msgCache.get(`${key?.remoteJid || ''}:${key?.id || ''}`)
        if (!cached?.message) return undefined
        // Baileys 7.0.2 (GHSA-mchp-4q3r-rw7m): no devolver mensajes recibidos cuando se solicita fromMe (retry)
        if (key?.fromMe === true && cached?.key?.fromMe === false) return undefined
        return cached.message
    }
}

global.conn = makeWASocket(connectionOptions);
global.conn._signalCache = mainSignalCache
global.conn._userDevicesCache = mainUserDevicesCache
store.bind(global.conn);

// ── Cache de mensajes para Retry Requests (burbujas vacías) ──────────────
// Funciones reutilizables para registrar/re-registrar el listener en cada socket.
function getMessageCacheKey(key = {}) {
    return [
        key.remoteJidAlt || key.remoteJid || '',
        key.participantAlt || key.participant || '',
        key.id || ''
    ].join(':')
}

global._msgCache = msgCache
global._recentEventPayloads = global._recentEventPayloads || []

function captureIncomingEventDebug(msg) {
    const mObj = msg?.message
    if (!mObj || typeof mObj !== 'object') return
    const keys = Object.keys(mObj)
    const contentKeys = keys.filter((k) => k !== 'senderKeyDistributionMessage' && k !== 'messageContextInfo')
    const assoc = mObj.messageContextInfo?.messageAssociation || null
    const isEventRelated =
        Boolean(mObj.eventMessage) ||
        Boolean(mObj.eventCoverImage) ||
        Boolean(mObj.associatedChildMessage) ||
        assoc?.associationType === 3 ||
        contentKeys.length === 0

    // Capturar también citas a eventos en .crm/.cod aunque vengan vacías
    const quotedCI = Object.values(mObj).find((v) => v && typeof v === 'object' && v.contextInfo?.quotedMessage)?.contextInfo
    if (quotedCI?.quotedMessage && Object.keys(quotedCI.quotedMessage).filter((k) => k !== 'messageContextInfo').length === 0) {
        console.log('[EventCapture/EmptyQuote]', msg.key?.remoteJid, 'stanzaId:', quotedCI.stanzaId, 'rawQuotedKeys:', Object.keys(quotedCI.quotedMessage))
    }

    if (!isEventRelated) return
    const summary = {
        ts: Date.now(),
        chat: msg.key?.remoteJid || '',
        id: msg.key?.id || '',
        fromMe: Boolean(msg.key?.fromMe),
        participant: msg.key?.participant || '',
        keys,
        assoc: assoc
            ? {
                  associationType: assoc.associationType,
                  parentMessageKey: assoc.parentMessageKey,
                  messageIndex: assoc.messageIndex,
              }
            : null,
        hasEventCoverImage: Boolean(mObj.eventCoverImage),
        eventCoverInnerKeys: mObj.eventCoverImage?.message ? Object.keys(mObj.eventCoverImage.message) : null,
        hasAssociatedChild: Boolean(mObj.associatedChildMessage),
        associatedChildInnerKeys: mObj.associatedChildMessage?.message ? Object.keys(mObj.associatedChildMessage.message) : null,
        hasImageDirect: Boolean(mObj.imageMessage),
        eventName: mObj.eventMessage?.name || null,
    }
    global._recentEventPayloads.push(summary)
    if (global._recentEventPayloads.length > 30) global._recentEventPayloads.shift()
    console.log('[EventCapture]', JSON.stringify(summary))
}

function cacheMessagesUpsert({ messages = [] }) {
    for (const msg of messages) {
        if (!msg?.key?.id) continue
        captureIncomingEventDebug(msg)
        const msgForCache = msg.message ? { ...msg, message: cloneMessageShell(msg.message) } : msg
        recordInspectorMessage(msgForCache, global.conn)
        const cacheKey = getMessageCacheKey(msg.key)
        msgCache.set(cacheKey, msgForCache)
        if (msg.key.remoteJid && msg.key.id) {
            msgCache.set(`${msg.key.remoteJid}:${msg.key.id}`, msgForCache)
        }
        if (msg.key.remoteJid && msg.key.remoteJidAlt && msg.key.remoteJid !== msg.key.remoteJidAlt) {
            msgCache.set(`${msg.key.remoteJidAlt}:${msg.key.id}`, msgForCache)
        }
        while (msgCache.size > MSG_CACHE_MAX) {
            const oldest = msgCache.keys().next().value
            if (oldest !== undefined) msgCache.delete(oldest)
            else break
        }
    }
}

let lastSilentRecoveryAt = 0
let consecutiveSilentRecoveries = 0

function bindMessageCache(sock) {
    trackSocketActivity(sock, { diagTag: 'MAIN', recordDiagCounter, recordThrottledError })
    registerDiagBot('MAIN')
    registerDiagStateProvider('MAIN', () => {
        const s = global.conn
        const now = Date.now()
        const wsState = s?.ws?.socket?.readyState ?? s?.ws?.readyState ?? 'none'
        const refTs = s?._lastUpsertAt || s?._connectedAt || 0
        const upAgeSec = refTs ? Math.max(0, Math.round((now - refTs) / 1000)) : undefined
        const reachoutSec = s?._reachoutLockedUntil > now ? Math.round((s._reachoutLockedUntil - now) / 1000) : 0
        const limit15hMin = global._reconnectLimitUntil > now ? Math.ceil((global._reconnectLimitUntil - now) / 60_000) : 0
        return {
            wsState,
            upAgeSec,
            buffering: Boolean(s?.ev?.isBuffering?.()),
            reconnecting: Boolean(reconnecting || global._mainBotReconnecting),
            wdPaused: consecutiveSilentRecoveries >= MAIN_MAX_SILENT_RECOVERIES,
            wdAttempts: consecutiveSilentRecoveries,
            reachoutSec,
            limit15hMin,
        }
    })
    sock.ev.on('messages.upsert', (upsert) => {
        const ts = Date.now()
        sock._lastFrameAt = ts
        sock._lastPongAt = ts
        const count = Array.isArray(upsert?.messages) ? upsert.messages.length : 0
        if (count > 0) {
            consecutiveSilentRecoveries = 0
            sock._silentWarned = false
            sock._silentDeafSince = 0
            recordDiagCounter('MAIN', upsert?.type === 'notify' ? 'upsertNotify' : 'upsertAppend', count)
        }
        cacheMessagesUpsert(upsert)
    })
}

bindMessageCache(global.conn)

// ── Cache de metadatos de grupos reutilizable ────────────────────────────
// FIX: Cola con rate-limit para evitar rate-overlimit con 200+ grupos
const pendingGroupMetadata = new Set()
const refreshQueue = []
let refreshProcessing = false

async function refreshGroupMetadata(sock, jid) {
    if (!jid || pendingGroupMetadata.has(jid)) return
    pendingGroupMetadata.add(jid)
    refreshQueue.push({ sock, jid })
    processRefreshQueue()
}

async function processRefreshQueue() {
    if (refreshProcessing || refreshQueue.length === 0) return
    refreshProcessing = true

    while (refreshQueue.length > 0) {
        const { sock, jid } = refreshQueue.shift()
        try {
            if (!sock?.ws?.socket || sock.ws.socket.readyState !== 1) {
                pendingGroupMetadata.delete(jid)
                continue
            }
            const metadata = await sock.groupMetadata(jid)
            if (metadata) {
                metadata._lastRefresh = Date.now()
                groupMetadataCache.set(jid, metadata)
            }
        } catch (error) {
            // Solo loguear si NO es rate-overlimit (ya sabemos que pasa)
            if (!/rate-overlimit/i.test(error?.message)) {
                console.error(`[GroupCache] ${jid}:`, error?.message || error)
            }
        } finally {
            pendingGroupMetadata.delete(jid)
        }
        // Pausa de 3s entre cada refresh para no disparar rate-limit
        if (refreshQueue.length > 0) {
            await new Promise(r => setTimeout(r, 3000))
        }
    }

    refreshProcessing = false
}

function bindGroupCache(sock) {
    sock.ev.on('groups.upsert', groups => {
        const now = Date.now()
        for (const metadata of groups || []) {
            if (metadata?.id) {
                metadata._lastRefresh = now
                groupMetadataCache.set(metadata.id, metadata)
            }
        }
    })
    sock.ev.on('groups.update', updates => {
        // FIX: groups.update trae datos parciales (subject, desc, etc.)
        // Mergeamos directamente al cache SIN hacer API call
        for (const update of updates || []) {
            if (!update?.id) continue
            const existing = groupMetadataCache.get(update.id)
            if (existing) {
                // Merge parcial: solo actualizar los campos que cambiaron
                if (update.subject) existing.subject = update.subject
                if (update.desc) existing.desc = update.desc
                if (update.announce !== undefined) existing.announce = update.announce
                if (update.restrict !== undefined) existing.restrict = update.restrict
                global.groupMetadataCache?.set(update.id, existing)
            }
            // Si no está en cache, no hacemos API call — se cargará lazy en handler.js
        }
    })

    sock.ev.on('group-participants.update', async (update) => {
        if (update?.id) {
            sock._knownGroups ??= new Set()
            sock._knownGroups.add(update.id)
        }
        if (update?.action === 'remove' && update?.id && update?.participants?.length) {
            evictRemovedParticipantsFromCache(global.groupMetadataCache, update.id, update.participants)
        }
        // Participantes SÍ necesitan refresh (promote/demote/add/remove)
        // pero van por la cola con rate-limit compartido entre bots
        if (update?.id) {
            const refreshMap = global._groupMetaRefreshAt ??= new Map()
            if (refreshMap.size > 1000) refreshMap.clear()
            const now = Date.now()
            if (now - (refreshMap.get(update.id) || 0) >= 20_000) {
                refreshMap.set(update.id, now)
                void refreshGroupMetadata(sock, update.id)
            }
        }

        // Limpieza proactiva de primaryBot: si el bot primario sale del grupo,
        // limpiar la config inmediatamente para que los demás bots respondan
        if (update?.action === 'remove' && update?.id && update?.participants?.length) {
            try {
                const chat = global.db?.data?.chats?.[update.id]
                if (chat?.primaryBot) {
                    const primaryNorm = chat.primaryBot.replace(/:(\d+)(?=@)/, '')
                    const primaryDigits = primaryNorm.split('@')[0].replace(/\D/g, '')
                    let removed = false
                    for (const pid of update.participants) {
                        for (const cand of extractParticipantIds(pid)) {
                            const pNorm = cand.replace(/:(\d+)(?=@)/, '')
                            const pDigits = pNorm.split('@')[0].replace(/\D/g, '')
                            if (pNorm === primaryNorm || (primaryDigits && pDigits === primaryDigits)) {
                                delete chat.primaryBot
                                delete chat._primaryBotTs
                                console.log(`[primaryBot] Bot primario ${cand} salió del grupo ${update.id} - config limpiada`)
                                removed = true
                                break
                            }
                        }
                        if (removed) break
                    }
                }
            } catch (e) {
                console.error('[primaryBot] Error en limpieza proactiva:', e.message)
            }
        }

        // Sintetizar mensajes falsos con messageStubType para compatibilidad con plugins como _welcome.js
        try {
            if (update?.id && update?.participants && update?.action && global.conn?.handler) {
                const { WAMessageStubType } = await import('baileys');
                let stubType;
                switch (update.action) {
                    case 'add': stubType = WAMessageStubType.GROUP_PARTICIPANT_ADD; break;
                    case 'remove': stubType = WAMessageStubType.GROUP_PARTICIPANT_REMOVE; break;
                    case 'promote': stubType = WAMessageStubType.GROUP_PARTICIPANT_PROMOTE; break;
                    case 'demote': stubType = WAMessageStubType.GROUP_PARTICIPANT_DEMOTE; break;
                }
                
                if (stubType) {
                    const connectedAt = global.conn?._connectionStartTime || 0
                    const isPostBoot = connectedAt > 0 && (Date.now() - connectedAt >= 8000)
                    const stubTs = Math.floor(Date.now() / 1000)
                    for (const participant of update.participants) {
                        const participantLabel = resolveParticipantJid(participant) || String(participant || '')
                        console.log(`[Participantes] ${update.action.toUpperCase()} - ${participantLabel} en ${update.id}`);
                        if (!isPostBoot) continue
                        const fakeMsg = buildParticipantStubMessage({
                            groupId: update.id,
                            stubType,
                            participant,
                            author: update.author,
                            authorPn: update.authorPn,
                            conn: sock,
                            timestamp: stubTs,
                        });
                        await global.conn.handler({ messages: [fakeMsg], type: 'notify' }).catch((err) => {
                            console.error('[Welcome/Stub] Error en handler:', err?.message || err)
                        });
                    }
                }
            }
        } catch (e) {
            console.error('[Welcome/Stub] Error generando fake stub:', e.message);
        }
    })
}

bindGroupCache(global.conn)
bindCallHandler(global.conn)
syncVoipOwnerSocket(global.conn).catch(() => {})

// ── Watchdog real de salud del socket principal (sin tráficos extra ni falsos Pongs) ─
trackSocketActivity(global.conn, { diagTag: 'MAIN', recordDiagCounter, recordThrottledError })
global.conn._isClosed = false
global._mainBotReconnecting = false
global._fatalMainStop = false

const MAIN_SILENT_UPSERT_MS = 6 * 60_000
const MAIN_SILENT_COOLDOWN_MS = 12 * 60_000
const MAIN_SILENT_EXTENDED_COOLDOWN_MS = 25 * 60_000
const MAIN_MAX_SILENT_RECOVERIES = 2

function startMainWatchdog() {
    if (global._mainWatchdogInterval) clearInterval(global._mainWatchdogInterval)
    global._mainWatchdogInterval = setInterval(async () => {
        if (global._fatalMainStop || reconnecting) return
        const sock = global.conn
        if (!sock) return

        // Si el usuario aún no empareja la sesión por primera vez, esperar pacientemente
        if (!connectionOpenedOnce && !sock.authState?.creds?.registered) return

        const health = await checkWatchdogSocketHealth(sock, {
            closedGraceMs: 20_000,
            connectingGraceMs: 45_000,
            connectingStuckMs: 90_000,
            staleFrameMs: 95_000,
            staleRealStanzaMs: 6 * 60_000,
            staleUpsertMs: MAIN_SILENT_UPSERT_MS,
            probeCooldownMs: 3 * 60_000,
            probeTimeoutMs: 10_000,
            isConnectingState: global.stopped === 'connecting',
        })

        if (health.status === 'dead') {
            if (global.stopped !== 'connecting') {
                console.log(chalk.yellowBright('\n[Watchdog MAIN] Socket principal caído/sin sesión activa. Activando reconexión...'))
                await scheduleReconnect('Watchdog: socket cerrado')
            }
            return
        }

        if (health.status === 'connecting_stuck') {
            console.log(chalk.yellowBright('\n[Watchdog MAIN] Conexión atascada en connecting >90s. Reintentando...'))
            await cleanCloseSocket(sock)
            await scheduleReconnect('Watchdog: connecting atascado')
            return
        }

        if (health.status === 'buffer_flushed') {
            console.log(chalk.cyan('\n[Watchdog MAIN] Event buffer desbloqueado automáticamente (ev.flush).'))
            return
        }

        if (health.status === 'zombie_transport' || health.status === 'zombie_probe_failed') {
            const kind = health.status === 'zombie_transport' ? 'sin tramas WS' : `sin tramas reales WA + ping fallido (${health.error || 'timeout'})`
            console.log(chalk.yellowBright(
                `\n[Watchdog MAIN] Socket zombi detectado (${kind}, silencio=${Math.round((health.silenceMs || 0) / 1000)}s). Reiniciando socket...`
            ))
            await cleanCloseSocket(sock)
            await scheduleReconnect('Watchdog: socket sin respuesta')
            return
        }

        if (health.status === 'silent_no_messages') {
            const now = Date.now()
            const subbotSawTraffic = (global.conns || []).some(
                c => c && c !== sock && !c._isClosed && (c._lastUpsertAt || 0) > (sock._lastUpsertAt || sock._connectedAt || 0)
            )
            const expectsTraffic = !health.hadAnyUpsert
                || subbotSawTraffic
                || (global.groupMetadataCache?.size || 0) >= 3
                || Object.keys(global.db?.data?.chats || {}).length >= 5
            if (!expectsTraffic) return

            sock._silentDeafSince = sock._silentDeafSince || now
            if (sock._reachoutLockedUntil > now) {
                recordThrottledError('MAIN', 'WatchdogReachout', `MAIN silencioso bajo reachoutTimeLock (${Math.ceil((sock._reachoutLockedUntil - now) / 60_000)}m restantes)`, { cooldownMs: 5 * 60_000 })
                return
            }

            if (consecutiveSilentRecoveries >= MAIN_MAX_SILENT_RECOVERIES) {
                if (!subbotSawTraffic) {
                    if (!sock._silentWarned) {
                        sock._silentWarned = true
                        console.log(chalk.yellow(
                            `\n[Watchdog MAIN] Sin mensajes entrantes tras ${consecutiveSilentRecoveries} reconexiones; pausando auto-reconexión por silencio hasta recibir actividad.`
                        ))
                    }
                    return
                }
                if (lastSilentRecoveryAt && (now - lastSilentRecoveryAt) < MAIN_SILENT_EXTENDED_COOLDOWN_MS) {
                    if (!sock._silentWarned) {
                        sock._silentWarned = true
                        const nextMin = Math.max(1, Math.ceil((MAIN_SILENT_EXTENDED_COOLDOWN_MS - (now - lastSilentRecoveryAt)) / 60_000))
                        console.log(chalk.yellow(
                            `\n[Watchdog MAIN] Sin mensajes tras ${consecutiveSilentRecoveries} reconexiones pero subbots activos; próximo reintento extendido en ~${nextMin}m.`
                        ))
                    }
                    return
                }
            } else if (lastSilentRecoveryAt && (now - lastSilentRecoveryAt) < MAIN_SILENT_COOLDOWN_MS) {
                return
            }

            lastSilentRecoveryAt = now
            sock._silentWarned = false
            consecutiveSilentRecoveries++
            console.log(chalk.yellowBright(
                `\n[Watchdog MAIN] Sin mensajes entrantes durante ${Math.round((health.silenceMs || 0) / 1000)}s (ping OK=${health.latencyMs}ms, cbMsg=${sock._cbMsgCount || 0}, intento ${consecutiveSilentRecoveries}). Forzando reconexión...`
            ))
            await cleanCloseSocket(sock)
            await scheduleReconnect('Watchdog: sin mensajes entrantes')
        }
    }, 30_000)
}
startMainWatchdog()
// ─────────────────────────────────────────────────────────────────────────



global.conn.isInit = false;
global.conn.well = false;
//global.conn.logger.info(`✦  H E C H O\n`)

if (!opts['test']) {
    // SQLite: write cada 3min en background asíncrono para cero impacto en latencia
    // JSON:   write cada 2min (7MB stringify, ~200-400ms)
    let _dbWritePending = false
    const _isSQLite = _dbAdapter instanceof SQLiteAdapter
    const DB_INTERVAL = _isSQLite ? 3 * 60 * 1000 : 2 * 60 * 1000
    if (global.db) setInterval(async () => {
        if (!global.db.data || _dbWritePending || global.db._safetyReadOnly) return
        _dbWritePending = true
        try { await global.db.write() }
        catch (e) { console.error('[DB] write error:', e.message) }
        finally { _dbWritePending = false }
    }, DB_INTERVAL)
    // ── Graceful Shutdown Robusto para Servidor (apagar/reiniciar) ──
    let isShuttingDown = false
    async function gracefulShutdown(signal) {
        if (isShuttingDown) return
        isShuttingDown = true
        global._fatalMainStop = true
        if (global._mainWatchdogInterval) {
            clearInterval(global._mainWatchdogInterval)
            global._mainWatchdogInterval = null
        }
        console.log(chalk.bold.yellow(`\n[Shutdown] Recibida señal ${signal}. Cerrando ordenadamente...`))
        
        // 1. Flush de credenciales pendientes
        try {
            console.log('[Shutdown] Guardando credenciales pendientes...')
            if (typeof currentSaveCreds?.flush === 'function') await currentSaveCreds.flush()
            else if (currentSaveCreds) await currentSaveCreds()
            for (const sock of (global.conns || [])) {
                if (typeof sock?.flushCreds === 'function') {
                    await sock.flushCreds()
                }
            }
        } catch (e) {
            console.error('[Shutdown] Error guardando creds:', e.message)
        }

        // 2. Guardar base de datos
        try {
            console.log('[Shutdown] Sincronizando base de datos...')
            if (global.db?.data && !global.db._safetyReadOnly) await global.db.write()
            if (_dbAdapter?.close) _dbAdapter.close(global.db?.data)
        } catch (e) {
            console.error('[Shutdown] Error guardando DB:', e.message)
        }

        // 3. Cierre limpio de WebSockets para avisar a WhatsApp
        try {
            console.log('[Shutdown] Cerrando conexiones WebSocket...')
            const allSockets = [global.conn, ...(global.conns || [])]
            for (const sock of allSockets) {
                await cleanCloseSocket(sock)
            }
        } catch (_) {}

        console.log(chalk.bold.green('[Shutdown] Servidor cerrado limpiamente. Sesiones protegidas.'))
        process.exit(0)
    }

    for (const sig of ['SIGTERM', 'SIGINT', 'SIGHUP']) {
        process.on(sig, () => gracefulShutdown(sig))
    }
}

// ── Reconexión automática infinita con backoff exponencial ─────────────────
let reconnectAttempts = 0
let consecutiveBadSession = 0
let stableOpenTimer = null
let appStateResyncTimer = null
let lastAppStateResyncAt = 0
let restart515Timestamps = []
let reconnecting = false
const BASE_DELAY_MS = 6000    // 6s mínimo entre reconexiones
const MAX_DELAY_MS = 180000   // 3 minutos máximo

function getBackoffDelay(attempt) {
  const exponential = Math.min(BASE_DELAY_MS * Math.pow(1.8, attempt), MAX_DELAY_MS)
  const jitter = exponential * 0.2 * (Math.random() - 0.5) // ±10% jitter
  return Math.round(exponential + jitter)
}

async function scheduleReconnect(label, options = {}) {
  if (global._fatalMainStop) return
  if (reconnecting) {
    console.log(`[Reconexión] Ya existe un intento activo: ${label}`)
    return
  }

  // 515 (Reinicio requerido) es un reinicio normal de stream en Baileys, con guardia anti-ráfaga
  let isRestartRequired = Boolean(options?.fast || label === 'Reinicio requerido')
  if (isRestartRequired) {
    const now = Date.now()
    restart515Timestamps = restart515Timestamps.filter(t => (now - t) < 60_000)
    restart515Timestamps.push(now)
    if (restart515Timestamps.length > 5) {
      isRestartRequired = false
      console.log(chalk.yellow('[Reconexión] Ráfaga de 515 detectada — aplicando backoff protector.'))
    }
  }

  if (!isRestartRequired) {
    const MAX_RECONNECTS_PER_HOUR = 15
    const now = Date.now()
    global._reconnectTimestamps = (global._reconnectTimestamps || []).filter(t => now - t < 3600000)
    if (global._reconnectTimestamps.length >= MAX_RECONNECTS_PER_HOUR) {
      global._reconnectLimitUntil = global._reconnectTimestamps[0] + 3600000
      const nextAllowed = Math.ceil((global._reconnectLimitUntil - now) / 60000)
      console.log(chalk.bold.redBright(
        `\n⛔ LÍMITE DE RECONEXIONES: ${MAX_RECONNECTS_PER_HOUR} en la última hora.\n` +
        `   Próximo intento permitido en ~${nextAllowed} minutos.\n` +
        `   Esto evita que WhatsApp banee la cuenta por reconexiones frecuentes.`
      ))
      return
    }
    global._reconnectLimitUntil = 0
    global._reconnectTimestamps.push(now)
  }

  reconnecting = true
  global._mainBotReconnecting = true
  if (global.conn) global.conn._reconnecting = true
  try {
    const delay = isRestartRequired ? 1500 : getBackoffDelay(reconnectAttempts)
    if (!isRestartRequired) reconnectAttempts++
    console.log(chalk.bold.yellowBright(`\n⏳ ${label} — Reconexión #${reconnectAttempts}, esperando ${(delay / 1000).toFixed(1)}s...`))
    await new Promise(r => setTimeout(r, delay))
    if (global._fatalMainStop) return

    // Persistir credenciales en memoria antes de recargar estado desde disco
    if (typeof currentSaveCreds?.flush === 'function') {
      await Promise.race([
        currentSaveCreds.flush().catch(() => {}),
        new Promise(r => setTimeout(r, 4000)),
      ])
    }

    // Re-leer creds del disco y actualizar versión WA antes de reconectar (patrón oficial Baileys)
    try {
      const fresh = await useMultiFileAuthState(global.sessions)
      const latestVer = await fetchSafeWaVersion({ fetchLatestWaWebVersion, fetchLatestBaileysVersion })
      currentAuthState = fresh.state
      currentRawSaveCreds = fresh.saveCreds
      currentSaveCreds = createDebouncedCredsSaver(() => currentRawSaveCreds(), { delayMs: 800 })
      try { mainSignalCache?.close?.() } catch {}
      mainSignalCache = createSignalKeyCache(30 * 60)
      connectionOptions.version = latestVer.version
      connectionOptions.auth = {
        creds: currentAuthState.creds,
        keys: makeCacheableSignalKeyStore(currentAuthState.keys, Pino({ level: 'fatal' }).child({ level: 'fatal' }), mainSignalCache)
      }
    } catch (e) {
      console.error('[Reconexión] No se pudieron re-leer las credenciales:', e.message)
    }
    await global.reloadHandler(true).catch(console.error)
  } catch (error) {
    console.error('[Reconexión]', error)
  } finally {
    reconnecting = false
    global._mainBotReconnecting = false
    if (global.conn) global.conn._reconnecting = false
  }
}
// ───────────────────────────────────────────────────────────────────────────

let connectionOpenedOnce = false
let pairingCodeRequested = false
let pairingCompleted = false

async function connectionUpdate(update) {
const sock = this
if (sock !== global.conn || sock._intentionalClose) return
const {connection, lastDisconnect, isNewLogin, qr, reachoutTimeLock} = update;
if (connection) global.stopped = connection;
if (connection === 'connecting') sock._connectingSince = Date.now();

if (reachoutTimeLock?.isActive) {
  const untilStr = reachoutTimeLock.timeEnforcementEnds
    ? new Date(reachoutTimeLock.timeEnforcementEnds).toLocaleTimeString()
    : 'pronto'
  console.log(chalk.bold.redBright(`\n⚠️ [Anti-Ban MAIN] Restricción temporal detectada (reachoutTimeLock hasta ${untilStr}). Pausando acciones automáticas no esenciales.`))
}

if (isNewLogin) sock.isInit = true;

if (
    qr &&
    opcion === '2' &&
    !sock.authState?.creds?.registered &&
    !pairingCodeRequested &&
    !pairingCompleted
) {
    pairingCodeRequested = true

    const cleanNumber = String(phoneNumber || '').replace(/\D/g, '')

    try {
        console.log(chalk.bold.cyan('\n⏳ Solicitando código de vinculación...'))
        const code = await sock.requestPairingCode(cleanNumber)
        const formattedCode = code?.match(/.{1,4}/g)?.join('-') || code

        console.log(
            chalk.bold.white(chalk.bgMagenta('✧ CÓDIGO DE VINCULACIÓN ✧')),
            chalk.bold.white(formattedCode)
        )
    } catch (error) {
        pairingCodeRequested = false
        console.error('[Vinculación] No se pudo solicitar el código:', {
            statusCode: error?.output?.statusCode,
            message: error?.message || error
        })
    }
}
const code = lastDisconnect?.error?.output?.statusCode || lastDisconnect?.error?.output?.payload?.statusCode;
if (code && code !== DisconnectReason.loggedOut && global.conn?.ws?.socket == null) {
    global.timestamp.connect = new Date;
}
if (global.db.data == null) loadDatabase();
// rc13: printQRInTerminal está deprecado — renderizar QR manualmente desde connection.update
if (update.qr) {
 if (opcion == '1' || methodCodeQR) {
  console.log(chalk.bold.yellow(`\n➐ CÓDIGO QR — Expira en 45 segundos. Escánealo con WhatsApp:`))
  // Generar QR en terminal (método manual requerido por Baileys v7 rc13)
  try {
   const qrString = await qrcode.toString(update.qr, { type: 'terminal', small: true })
   console.log(qrString)
  } catch {
   // fallback: imprimir el string raw si qrcode falla
   console.log(chalk.bold.cyan(update.qr))
  }
 }
}
if (connection == 'open') {
  const openNow = Date.now()
  sock._lastFrameAt = openNow
  sock._lastPongAt = openNow
  sock._connectedAt = openNow
  sock._connectionStartTime = openNow
  sock.uptime = openNow
  sock._isClosed = false
  sock._connectingSince = 0
  global._mainBotReconnecting = false
  global._fatalMainStop = false
  const mainLid = sock?.user?.lid || sock?.authState?.creds?.me?.lid || ''
  const mainPn = sock?.user?.id || sock?.authState?.creds?.me?.id || ''
  if (mainLid && mainPn) {
    const cleanLid = mainLid.split('@')[0].split(':')[0].replace(/\D/g, '')
    const cleanPn = mainPn.split('@')[0].split(':')[0].replace(/\D/g, '')
    sock._sessionLid = `${cleanLid}@lid`
    const lidDeviceMatch = String(mainLid).match(/:(\d+)@lid$/i)
    const pnDeviceMatch = String(mainPn).match(/:(\d+)@/i)
    const deviceSuffix = lidDeviceMatch?.[1] || pnDeviceMatch?.[1] || ''
    if (deviceSuffix && deviceSuffix !== '0' && (!lidDeviceMatch || lidDeviceMatch[1] === '0') && sock.authState?.creds?.me) {
      sock.authState.creds.me.lid = `${cleanLid}:${deviceSuffix}@lid`
    }
    if (global.db?.data) {
      if (!global.db.data.lidmap) global.db.data.lidmap = {}
      global.db.data.lidmap[cleanLid] = `${cleanPn}@s.whatsapp.net`
      global.db.data.lidmap[`${cleanLid}@lid`] = `${cleanPn}@s.whatsapp.net`
    }
  }
  connectionOpenedOnce = true
  pairingCompleted = true
  pairingCodeRequested = false
  if (reconnectAttempts > 0)
    console.log(chalk.bold.green(`\n✅ Reconexión exitosa (intentos acumulados: ${reconnectAttempts}).`))
  console.log(chalk.bold.green('\n IkaiBot-MD By Liu Conectada con éxito ✓'))
  markDiagBotStatus('MAIN', 'active', 'open')

  // Solo resetear contadores de fallo si la conexión permanece estable >=30s
  if (stableOpenTimer) clearTimeout(stableOpenTimer)
  stableOpenTimer = setTimeout(() => {
    if (sock === global.conn && !sock._isClosed) {
      reconnectAttempts = 0
      consecutiveBadSession = 0
    }
  }, 30_000)

  // Resincronizar suavemente App State 15s después de abrir para mantener Dispositivos Vinculados al día
  if (appStateResyncTimer) clearTimeout(appStateResyncTimer)
  appStateResyncTimer = setTimeout(() => {
    if (
      sock === global.conn &&
      !sock._isClosed &&
      sock.authState?.creds?.registered &&
      !(sock._reachoutLockedUntil > Date.now()) &&
      (Date.now() - lastAppStateResyncAt > 10 * 60 * 1000) &&
      typeof sock.resyncAppState === 'function' &&
      Array.isArray(ALL_WA_PATCH_NAMES) &&
      ALL_WA_PATCH_NAMES.length > 0
    ) {
      lastAppStateResyncAt = Date.now()
      sock.resyncAppState(ALL_WA_PATCH_NAMES, false).catch(() => {})
    }
  }, 15_000)

  startSubbots()
}
if (connection === 'close') {
  if (stableOpenTimer) { clearTimeout(stableOpenTimer); stableOpenTimer = null }
  if (appStateResyncTimer) { clearTimeout(appStateResyncTimer); appStateResyncTimer = null }
  sock._isClosed = true
  sock._closedAt = Date.now()
  sock._lastFrameAt = 0
  sock._lastPongAt = 0
  sock._connectedAt = 0
  // Purga la cola multicarril si el socket muere para evitar leaks
  import('./lib/media-queue.js')
      .then(m => m.getManagerForSocket(sock).flush())
      .catch(e => console.error('[MediaQueue] Error al purgar cola:', e.message));

  const rawErr = lastDisconnect?.error
  const reason = rawErr?.output?.statusCode
    ?? rawErr?.output?.payload?.statusCode
    ?? (rawErr ? new Boom(rawErr)?.output?.statusCode : undefined)

  const decision = classifyDisconnectReason(reason, {
    pairingCompleted: pairingCompleted || Boolean(sock?.authState?.creds?.registered || sock?.authState?.creds?.account),
    consecutiveBadSession,
    maxBadSessionRetries: 3,
  })

  if (decision.action === 'stop') {
    global._fatalMainStop = true
    markDiagBotStatus('MAIN', 'stopped', `${reason || decision.key}`)
    if (decision.key === 'pairing_closed_428') {
      global._fatalMainStop = false
      pairingCodeRequested = false
      console.error(chalk.bold.red('\n❌ La conexión se cerró antes de solicitar el código.'))
      console.log(chalk.yellow('No se reconectará automáticamente durante la vinculación.'))
      return
    }
    if (decision.key === 'rejected_405') {
      pairingCodeRequested = false
      console.error(chalk.bold.redBright('\n❌ WhatsApp rechazó la sesión/registro con código 405. Auto-reconexión detenida por seguridad.'))
      return
    }
    if (decision.key === 'forbidden_403') {
      console.log(chalk.bold.redBright(`\n⛔ CONEXIÓN BLOQUEADA / EN SOPORTE (403). Auto-reconexión detenida para proteger el número.`))
      return
    }
    if (decision.key === 'connectionReplaced_440') {
      console.log(chalk.bold.yellowBright(`\n╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ✗\n┆ ⚠︎ CONEXIÓN REEMPLAZADA (440), SE HA ABIERTO OTRA NUEVA SESION, POR FAVOR, CIERRA LA SESIÓN ACTUAL PRIMERO.\n╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ✗`))
      return
    }
    if (decision.key === 'loggedOut_401') {
      console.log(chalk.bold.redBright(`\n⚠︎ SESIÓN CERRADA EN EL TELÉFONO (401). BORRE LA CARPETA ${global.sessions} Y VUELVA A VINCULAR ⚠︎`))
      return
    }
    if (decision.key === 'suspended_419') {
      console.log(chalk.bold.redBright(`\n⚠︎ SESIÓN SUSPENDIDA (419), BORRE LA CARPETA ${global.sessions} Y REINICIE EL SERVIDOR ⚠︎`))
      return
    }
    if (decision.key === 'badSession_exhausted_500') {
      console.log(chalk.bold.redBright(`\n⚠︎ ERROR DE SESIÓN PERSISTENTE (500 x${consecutiveBadSession}). Reconexión pausada para evitar riesgo de soporte; revisa o renueva ${global.sessions}.`))
      return
    }
    console.log(chalk.bold.redBright(`\n⛔ Desconexión terminal (${reason || decision.key}). Auto-reconexión detenida.`))
    return
  }

  if (decision.countBadSession) {
    consecutiveBadSession++
    markDiagBotStatus('MAIN', 'reconnecting', `500 (${consecutiveBadSession}/3)`)
    console.log(chalk.bold.yellowBright(`\n⚠︎ Error de stream/sesión 500 (${consecutiveBadSession}/3). Reintentando conexión con backoff...`))
    await scheduleReconnect(`Error de stream 500`)
  } else if (decision.key === 'restartRequired_515') {
    markDiagBotStatus('MAIN', 'reconnecting', '515')
    console.log(chalk.bold.cyanBright(`\n╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ✓\n┆ ✧ CONECTANDO AL SERVIDOR...\n╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ✓`))
    await scheduleReconnect('Reinicio requerido', { fast: true })
  } else if (decision.key === 'connectionClosed_428') {
    markDiagBotStatus('MAIN', 'reconnecting', '428')
    console.log(chalk.bold.magentaBright(`\n╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ☹\n┆ ⚠︎ CONEXION CERRADA, RECONECTANDO....\n╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ☹`))
    await scheduleReconnect('Conexión cerrada')
  } else if (decision.key === 'connectionLost_408') {
    markDiagBotStatus('MAIN', 'reconnecting', `${reason || 408}`)
    console.log(chalk.bold.blueBright(`\n╭┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ☂\n┆ ⚠︎ CONEXIÓN PERDIDA / TIMEOUT (${reason || 408}), RECONECTANDO....\n╰┄┄┄┄┄┄┄┄┄┄┄┄┄┄ • • • ┄┄┄┄┄┄┄┄┄┄┄┄┄┄ ☂`))
    await scheduleReconnect('Conexión perdida')
  } else {
    markDiagBotStatus('MAIN', 'reconnecting', `${reason || 'desconexion'}`)
    console.log(chalk.bold.yellowBright(`\n⚠︎ Desconexión (${reason || 'sin código'} >> ${connection}). Reconectando con backoff...`))
    await scheduleReconnect(`Desconexión (${reason || 'sin código'})`)
  }
}
}
process.on('uncaughtException', console.error)
process.on('unhandledRejection', reason => {
    const msg = reason?.message || reason?.output?.payload?.message || String(reason || '')
    const silenced = [
        'Connection Closed',
        'rate-overlimit',
        'Timed Out',
        'Connection was lost',
        'QR refs attempts ended',
        'Stream Errored',
    ]
    const matched = silenced.find(s => msg.includes(s))
    if (matched) {
        recordThrottledError('Unhandled', matched, msg)
        return
    }
    console.error('[unhandledRejection]', reason)
})

let isInit = true;
let handler = await import('./handler.js')
let lastMainHandlerNonce = 0
global.reloadHandler = async function(restatConn) {
try {
const nonce = globalThis.__sharedHandlerNonce || 0
if (nonce !== lastMainHandlerNonce) {
const Handler = await import(`./handler.js?update=${nonce}`).catch(console.error);
if (Object.keys(Handler || {}).length) {
handler = Handler
lastMainHandlerNonce = nonce
}
}
} catch (e) {
console.error(e);
}
if (restatConn) {
// Fix 6: segundo argumento {chats} eliminado — conn.chats ya no existe en Baileys v7
await cleanCloseSocket(global.conn)
global.conn = makeWASocket(connectionOptions)
global.conn._signalCache = mainSignalCache
global.conn._userDevicesCache = mainUserDevicesCache
const restartNow = Date.now()
global.conn._lastFrameAt = restartNow
global.conn._lastPongAt = restartNow
global.conn._connectedAt = restartNow
global.conn._connectionStartTime = restartNow
global.conn._isClosed = false
global.conn.flushCreds = () => currentSaveCreds?.flush?.()
store.bind(global.conn)
bindMessageCache(global.conn)
bindGroupCache(global.conn)
bindCallHandler(global.conn)
syncVoipOwnerSocket(global.conn).catch(() => {})
isInit = true
}
if (!isInit) {
// FIX: referencias explícitas a global.conn — `conn` desnudo resolvía por
// globalThis y es frágil si el orden de ejecución cambia.
global.conn.ev.off('messages.upsert', global.conn.handler)
global.conn.ev.off('connection.update', global.conn.connectionUpdate)
global.conn.ev.off('creds.update', global.conn.credsUpdate)
}

global.conn.handler = handler.handler.bind(global.conn)
global.conn.connectionUpdate = connectionUpdate.bind(global.conn)
global.conn.credsUpdate = currentSaveCreds

// Fix 7: bloque conn.chats eliminado — código muerto en Baileys v7
// conn.chats ya no es un objeto iterable; es manejado internamente por el store

global.conn.ev.on('messages.upsert', global.conn.handler)
global.conn.ev.on('connection.update', global.conn.connectionUpdate)
global.conn.ev.on('creds.update', global.conn.credsUpdate)
isInit = false
return true
};

// ── Arranque ordenado y escalonado para subbots ─────────────────────────────
let startingSubbots = false
async function startSubbots() {
    if (startingSubbots) return
    startingSubbots = true

    try {
        global.rutaJadiBot = join(__dirname, './JadiBots')
        if (!global.ikaiJadibts) return

        if (!existsSync(global.rutaJadiBot)) {
            mkdirSync(global.rutaJadiBot, { recursive: true }) 
            console.log(chalk.bold.cyan(`[JadiBots] Carpeta creada: ${global.rutaJadiBot}`))
        }

        const readRutaJadiBot = readdirSync(global.rutaJadiBot)
        if (readRutaJadiBot.length > 0) {
            const creds = 'creds.json'
            for (const gjbts of readRutaJadiBot) {
                const botPath = join(global.rutaJadiBot, gjbts)
                try {
                    const phoneNum = gjbts.replace(/\D/g, '')
                    // Bloquear y purgar subbots con prefijo no permitido (212, 966, 967, 223 o 249)
                    const bannedPrefixes = Array.isArray(global.bannedSubbotPrefixes) && global.bannedSubbotPrefixes.length > 0
                        ? global.bannedSubbotPrefixes
                        : ['212', '966', '967', '223', '249']
                    if (bannedPrefixes.some(p => phoneNum.startsWith(p))) {
                        console.log(chalk.red(`[JadiBots] ${gjbts}: Prefijo no permitido (${bannedPrefixes.join('/')}), eliminando sesión.`))
                        try { rmSync(botPath, { recursive: true, force: true }) } catch {}
                        continue
                    }

                    // Evitar arrancar subbots que ya tienen instancia activa, conectando o en reconexión
                    const activeLocks = globalThis.__activeSubbotPhones
                    const isAlreadyRunning = (phoneNum && activeLocks?.has(phoneNum)) || (global.conns || []).some(c => {
                        const readyState = c?.ws?.socket?.readyState ?? c?.ws?.readyState
                        return (c._sessionPhone === phoneNum || c.user?.id?.includes(phoneNum)) && (readyState === 1 || readyState === 0 || c._reconnecting)
                    })
                    if (isAlreadyRunning) continue

                    const readBotPath = readdirSync(botPath)
                    if (readBotPath.includes(creds)) {
                        // Validar integridad de creds.json antes de arrancar
                        const credsPath = join(botPath, creds)
                        try {
                            const stats = statSync(credsPath)
                            if (stats.size === 0) {
                                console.log(chalk.red(`[JadiBots] ${gjbts}: creds.json vacío (0 bytes), omitiendo.`))
                                continue
                            }
                            JSON.parse(readFileSync(credsPath, 'utf8'))
                        } catch {
                            console.log(chalk.red(`[JadiBots] ${gjbts}: creds.json no parseable, omitiendo.`))
                            continue
                        }

                        console.log(chalk.bold.cyan(`[JadiBots] Arrancando sub-bot: ${gjbts}`))
                        ikaiJadiBot({ sessionPath: botPath, m: null, conn: global.conn, command: 'qr', fromCommand: false })
                        // Arranque escalonado seguro: 5-8s con jitter para evitar ráfaga de conexiones
                        const staggerDelay = 5000 + Math.floor(Math.random() * 3000)
                        await new Promise(r => setTimeout(r, staggerDelay))
                    }
                } catch (e) {
                    console.error(`[JadiBots] Error arrancando ${gjbts}:`, e.message)
                }
            }
        }
    } finally {
        startingSubbots = false
    }
}

// Fallback: si el bot principal tarda >25s en conectar (ej. esperando QR), arrancar sub-bots de todas formas
setTimeout(() => {
    if (global.conn?.user && (global.conns?.length > 0 || startingSubbots)) return
    console.log(chalk.bold.yellow('[JadiBots] Arrancando sub-bots (modo fallback / esperando conexión principal)...'))
    startSubbots()
}, 25000)

const pluginFolder = global.__dirname(join(__dirname, './plugins/index'))
const pluginFilter = (filename) => /\.js$/.test(filename)
global.plugins = {}

function getFilesRecursive(dir) {
    let results = [];
    if (!existsSync(dir)) return results;
    const list = readdirSync(dir, { withFileTypes: true });
    for (const dirent of list) {
        if (dirent.name === 'node_modules' || dirent.name === '.git') continue;
        const res = join(dir, dirent.name);
        if (dirent.isDirectory()) {
            results = results.concat(getFilesRecursive(res));
        } else {
            results.push(res);
        }
    }
    return results;
}

async function filesInit() {
    const allFiles = getFilesRecursive(pluginFolder).map(f => {
        return f.replace(pluginFolder, '').replace(/^[\\\/]/, '').replace(/\\/g, '/');
    });

    for (const filename of allFiles.filter(pluginFilter)) {
try {
const file = global.__filename(join(pluginFolder, filename))
const module = await import(file)
global.plugins[filename] = module.default || module
} catch (e) {
// FIX: console.error en vez de conn.logger (pino 'silent') — los errores
// de carga de plugins eran invisibles en consola.
console.error(`[PluginLoader] Error cargando '${filename}':`, e)
delete global.plugins[filename]
}}}
filesInit().then((_) => Object.keys(global.plugins)).catch(console.error);

global.reload = async (_ev, filename) => {
if (pluginFilter(filename)) {
const dir = global.__filename(join(pluginFolder, filename), true);
if (filename in global.plugins) {
if (existsSync(dir)) console.log(` updated plugin - '${filename}'`)
else {
console.warn(`deleted plugin - '${filename}'`)
return delete global.plugins[filename]
}} else console.log(`new plugin - '${filename}'`);
// FIX CRASH: readFileSync protegido — si el plugin se elimina entre el evento
// del watcher y la lectura, lanzaba ENOENT como uncaughtException.
let err = null
try {
err = syntaxerror(readFileSync(dir), filename, {
sourceType: 'module',
allowAwaitOutsideFunction: true,
});
} catch (readErr) {
console.error(`error leyendo plugin '${filename}': ${readErr?.message || readErr}`)
return
}
if (err) console.error(`syntax error while loading '${filename}'\n${format(err)}`)
else {
try {
const module = (await import(`${global.__filename(dir)}?update=${Date.now()}`));
global.plugins[filename] = module.default || module;
} catch (e) {
console.error(`error require plugin '${filename}\n${format(e)}'`)
} finally {
global.plugins = Object.fromEntries(Object.entries(global.plugins).sort(([a], [b]) => a.localeCompare(b)))
}}
}}
Object.freeze(global.reload)
watch(pluginFolder, { recursive: true }, global.reload)
await global.reloadHandler()

async function _quickTest() {
const test = await Promise.all([
spawn('ffmpeg'),
spawn('ffprobe'),
spawn('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-filter_complex', 'color', '-frames:v', '1', '-f', 'webp', '-']),
spawn('convert'),
spawn('magick'),
spawn('gm'),
spawn('find', ['--version']),
].map((p) => {
return Promise.race([
new Promise((resolve) => {
p.on('close', (code) => {
resolve(code !== 127);
});
}),
new Promise((resolve) => {
p.on('error', (_) => resolve(false));
})]);
}));
const [ffmpeg, ffprobe, ffmpegWebp, convert, magick, gm, find] = test;
const s = global.support = {ffmpeg, ffprobe, ffmpegWebp, convert, magick, gm, find};
Object.freeze(global.support);
}

// ── Limpieza segura de temporales ───────────────────────────────────────────
// Solo elimina archivos con más de 10 minutos de antigüedad y que no
// estén marcados como activos por sendFile() (global.activeMediaFiles).
// También poda subdirectorios efímeros (perfiles Puppeteer/Chromium, ytdl) y
// temporales antiguos en `mitabot_tmp`, protegiendo `fonts` y `locales`.
const TEMP_MIN_AGE_MS = 10 * 60 * 1000 // 10 minutos
const TEMP_DIR_MIN_AGE_MS = 15 * 60 * 1000 // 15 minutos para subdirectorios efímeros
const MITABOT_TMP_MAX_AGE_MS = 60 * 60 * 1000 // 1 hora para descargas en mitabot_tmp
const PROTECTED_TMP_DIRS = new Set(['fonts', 'locales'])
const TRANSIENT_TMP_DIR_PREFIXES = [
    'puppeteer_dev_chrome_profile-',
    'puppeteer_dev_profile-',
    'ikai-puppeteer-',
    'ikai-ytdl-exec-',
    'ikai-ytdlp-',
    'chrome_',
    '.org.chromium.Chromium.',
    '.com.google.Chrome.',
    'Crashpad',
    'playwright',
    'tmp-',
]
global.activeMediaFiles ??= new Set()

function isTransientTmpDirName(name) {
    return TRANSIENT_TMP_DIR_PREFIXES.some(prefix => name.startsWith(prefix))
}

async function pruneSubdirFiles(subDir, maxAgeMs, now) {
    let removed = 0
    try {
        const entries = await readdir(subDir, { withFileTypes: true })
        for (const entry of entries) {
            const fullPath = path.resolve(join(subDir, entry.name))
            try {
                if (global.activeMediaFiles.has(fullPath)) continue
                const stats = await stat(fullPath)
                if ((now - stats.mtimeMs) < maxAgeMs) continue
                if (entry.isDirectory()) {
                    await rm(fullPath, { recursive: true, force: true })
                    removed++
                } else if (entry.isFile()) {
                    await unlink(fullPath)
                    removed++
                }
            } catch (err) {
                if (err?.code !== 'ENOENT') console.error(`[clearTmp] ${fullPath}:`, err.message)
            }
        }
    } catch (err) {
        if (err?.code !== 'ENOENT') console.error(`[clearTmp] ${subDir}:`, err.message)
    }
    return removed
}

// FIX I/O: async — la versión sync (statSync/unlinkSync en bucle) bloqueaba el
// event loop cada 4 min mientras recorría todos los temporales.
async function clearTmpAsync() {
    const now = Date.now()
    let deletedFiles = 0
    let deletedDirs = 0
    let processed = 0

    const directories = [...new Set([BOT_TMP_DIR, botMediaDir].filter(Boolean).map(d => path.resolve(d)))]

    for (const dir of directories) {
        try {
            await mkdir(dir, { recursive: true }).catch(() => {})
            const entries = await readdir(dir, { withFileTypes: true })
            for (const entry of entries) {
                const filename = entry.name
                const filePath = path.resolve(join(dir, filename))

                if ((++processed % 25) === 0) {
                    await new Promise(r => setImmediate(r))
                }

                try {
                    // No borrar un archivo que está enviándose
                    if (global.activeMediaFiles.has(filePath)) continue

                    if (entry.isDirectory()) {
                        if (PROTECTED_TMP_DIRS.has(filename)) continue
                        if (filename === 'mitabot_tmp') {
                            deletedFiles += await pruneSubdirFiles(filePath, MITABOT_TMP_MAX_AGE_MS, now)
                            continue
                        }
                        if (!isTransientTmpDirName(filename)) continue
                        const stats = await stat(filePath)
                        if ((now - stats.mtimeMs) < TEMP_DIR_MIN_AGE_MS) continue
                        await rm(filePath, { recursive: true, force: true })
                        deletedDirs++
                        continue
                    }

                    if (!entry.isFile()) continue

                    const stats = await stat(filePath)
                    const age = now - stats.mtimeMs
                    if (age < TEMP_MIN_AGE_MS) continue

                    await unlink(filePath)
                    deletedFiles++
                } catch (err) {
                    if (err?.code !== 'ENOENT') console.error(`[clearTmp] ${filePath}:`, err.message)
                }
            }
        } catch (err) {
            console.error('[clearTmp] Error al leer temporal:', err.message)
        }
    }
    return { deletedFiles, deletedDirs, total: deletedFiles + deletedDirs }
}

// ── Limpieza SEGURA de sesiones Signal corruptas y archivos efímeros obsoletos ─
// Elimina archivos <5 bytes y poda por antigüedad/tope únicamente archivos
// prescindibles (`device-list-*`, `sender-key-memory-*`, `session-*`/`sender-key-*`
// inactivos >30d, `identity-key-*` >60d), protegiendo `creds.json`, `pre-key-*`,
// `app-state-*`, `tctoken-*` y `lid-mapping-*`.
// ──────────────────────────────────────────────────────────────────────────

async function runCorruptedSessionsSweep(suffix = '') {
  await pruneAllBotSessionsAsync({
    sessionsDir: `./${global.sessions}`,
    jadiBotDir: global.ikaiJadibts ? global.rutaJadiBot : null,
    bannedPrefixes: global.bannedSubbotPrefixes,
    labelSuffix: suffix,
    logger: console,
  })
}

// Ejecutar limpieza inicial de forma no bloqueante 12s tras el arranque para no retrasar handshake ni I/O
setTimeout(() => {
  runCorruptedSessionsSweep('').catch(() => {})
}, 12_000)

// Limpieza periódica: cada 2 horas, re-limpiar sesiones corruptas/obsoletas sin bloquear el event loop
setInterval(() => {
  runCorruptedSessionsSweep(' (periódico)').catch(() => {})
}, 2 * 60 * 60 * 1000) // Cada 2 horas

// ── Filtro de log para errores conocidos de Signal Protocol ───────────────
// Suprime el spam de "Bad MAC", "Over 2000 messages", "Failed to decrypt"
// que llena la consola pero no requiere acción (Baileys ya los maneja).
const _originalConsoleError = console.error
globalThis.__ikaiOriginalConsoleError = _originalConsoleError
const _signalNoisePatterns = [
  'Bad MAC',
  'Over 2000 messages',
  'Failed to decrypt',
  'fillMessageKeys',
  'doDecryptWhisperMessage',
  'decryptWithSessions',
  'session_cipher',
]
console.error = function (...args) {
  const msg = typeof args[0] === 'string' ? args[0] : ''
  const fullMsg = args.map(a => String(a)).join(' ')
  const matched = _signalNoisePatterns.find(p => msg.includes(p) || fullMsg.includes(p))
  if (matched) {
    recordThrottledError('Signal', matched, fullMsg)
    return
  }
  _originalConsoleError.apply(console, args)
}
startDiagReporter(120_000)
if (process.env.IKAI_SKIP_WEB_AUTOSTART !== '1') {
  ensureWebSubbotServer({ getParentConn: () => global.conn })
}

// setIntervals de purgeSession / purgeSessionSB / purgeOldFiles eliminados.
// Razón original: borraban archivos pre-key-* del protocolo Signal cada 10 min,
// desestabilizando la sesión. Ahora purgeCorruptedSessions solo borra session-*.

function redefineConsoleMethod(methodName, filterStrings) {
const originalConsoleMethod = console[methodName]
console[methodName] = function() {
const message = arguments[0]
if (typeof message === 'string' && filterStrings.some(filterString => message.includes(atob(filterString)))) {
arguments[0] = ""
}
originalConsoleMethod.apply(console, arguments)
}}

if (global._clearTmpInterval) clearInterval(global._clearTmpInterval)
function getLinuxMemoryTelemetry() {
    if (process.platform !== 'linux') return ''
    const parts = []
    try {
        const status = readFileSync('/proc/self/status', 'utf8')
        const anonKb = Number(status.match(/^RssAnon:\s+(\d+)\s+kB/m)?.[1] || 0)
        const fileKb = Number(status.match(/^RssFile:\s+(\d+)\s+kB/m)?.[1] || 0)
        const shmemKb = Number(status.match(/^RssShmem:\s+(\d+)\s+kB/m)?.[1] || 0)
        if (anonKb > 0 || fileKb > 0) {
            parts.push(`Anon: ${(anonKb / 1024).toFixed(0)}MB | File: ${((fileKb + shmemKb) / 1024).toFixed(0)}MB`)
        }
    } catch {}

    try {
        const cgCur = existsSync('/sys/fs/cgroup/memory.current')
            ? Number(readFileSync('/sys/fs/cgroup/memory.current', 'utf8').trim())
            : existsSync('/sys/fs/cgroup/memory/memory.usage_in_bytes')
                ? Number(readFileSync('/sys/fs/cgroup/memory/memory.usage_in_bytes', 'utf8').trim())
                : 0
        const statPath = existsSync('/sys/fs/cgroup/memory.stat')
            ? '/sys/fs/cgroup/memory.stat'
            : existsSync('/sys/fs/cgroup/memory/memory.stat')
                ? '/sys/fs/cgroup/memory/memory.stat'
                : ''
        if (cgCur > 0) {
            let cgExtra = ''
            if (statPath) {
                const cstat = readFileSync(statPath, 'utf8')
                const anonB = Number(cstat.match(/^(?:anon|rss)\s+(\d+)/m)?.[1] || 0)
                const fileB = Number(cstat.match(/^(?:file|cache)\s+(\d+)/m)?.[1] || 0)
                if (anonB > 0 || fileB > 0) {
                    cgExtra = ` (anon:${(anonB / 1048576).toFixed(0)}MB cache:${(fileB / 1048576).toFixed(0)}MB)`
                }
            }
            parts.push(`Cgroup: ${(cgCur / 1048576).toFixed(0)}MB${cgExtra}`)
        }
    } catch {}

    return parts.length ? ` | ${parts.join(' | ')}` : ''
}

global._clearTmpInterval = setInterval(async () => {
    if (!global.conn || !global.conn.user) return
    const res = await clearTmpAsync()
    console.log(chalk.bold.cyanBright(`\n╭» ❍ MULTIMEDIA ❍\n│→ TEMPORALES ELIMINADOS (archivos: ${res.deletedFiles} | dirs: ${res.deletedDirs})\n╰― ― ― ― ― ― ― ― ― ― ― ― ― ― ― ― ― ― ― ⌫ ♻`))
}, 1000 * 60 * 4) // 4 min 

// Limpieza inicial diferida para drenar temporales huérfanos acumulados tras reinicio
const _bootClearTmpTimer = setTimeout(() => {
    clearTmpAsync().then((res) => {
        if (res?.total > 0) {
            console.log(chalk.cyan(`[clearTmp] Barrido inicial completado: ${res.deletedFiles} archivos, ${res.deletedDirs} directorios eliminados.`))
        }
    }).catch(() => {})
}, 15_000)
_bootClearTmpTimer.unref?.()

// Forzar Garbage Collection periódica + monitoreo de memoria
if (global._gcInterval) clearInterval(global._gcInterval)
global._gcInterval = setInterval(() => {
    if (global.gc) {
        try {
            const before = process.memoryUsage().heapUsed
            global.gc()
            const freed = before - process.memoryUsage().heapUsed
            if (freed > 10 * 1024 * 1024) { // Solo logear si liberó >10MB
                console.log(chalk.gray(`[GC] Liberados ${(freed / 1024 / 1024).toFixed(1)} MB`))
            }
        } catch (e) {
            console.error('[GC] Error:', e.message)
        }
    }
    // Monitoreo de memoria cada ciclo de GC
    const mem = process.memoryUsage()
    const subCount = Array.isArray(global.conns) ? global.conns.length : 0
    const mainChats = global.conn?.chats ? Object.keys(global.conn.chats).length : 0
    const linuxExtra = getLinuxMemoryTelemetry()
    console.log(chalk.gray(
        `[MEM] RSS: ${(mem.rss / 1048576).toFixed(0)}MB | Heap: ${(mem.heapUsed / 1048576).toFixed(0)}/${(mem.heapTotal / 1048576).toFixed(0)}MB | Ext: ${(mem.external / 1048576).toFixed(0)}MB | AB: ${(mem.arrayBuffers / 1048576).toFixed(0)}MB | Bots: ${subCount} | Chats: ${mainChats}${linuxExtra}`
    ))
}, 1000 * 60 * 3) // Cada 3 minutos

// setIntervals de purgeSession / purgeSessionSB / purgeOldFiles eliminados.
// Razón: borraban archivos pre-key-* del protocolo Signal cada 10 min,
// desestabilizando la sesión y provocando desconexiones frecuentes.

async function ensureYtDlp() {
  const isWin = process.platform === 'win32';
  const fileName = isWin ? 'yt-dlp.exe' : 'yt-dlp';
  const filePath = path.join(process.cwd(), fileName);
  if (existsSync(filePath)) return;

  console.log(chalk.bold.yellow(`\n[ytdl] Descargando ${fileName} automáticamente desde GitHub...`));
  const url = isWin 
    ? 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp.exe'
    : 'https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp';
  
  const https = await import('https');
  return new Promise((resolve, reject) => {
    https.default.get(url, (res) => {
      if (res.statusCode === 302 || res.statusCode === 301) {
        https.default.get(res.headers.location, (res2) => {
          const file = fs.createWriteStream(filePath);
          res2.pipe(file);
          file.on('finish', () => {
            file.close();
            if (!isWin) {
              try { fs.chmodSync(filePath, 0o755); } catch {}
            }
            console.log(chalk.bold.green(`[ytdl] ${fileName} instalado correctamente.`));
            resolve();
          });
        }).on('error', reject);
      } else {
        reject(new Error('Falló descarga, status: ' + res.statusCode));
      }
    }).on('error', reject);
  }).catch(err => console.error(chalk.red('[ytdl] Error descargando yt-dlp: ' + err.message)));
}

_quickTest().then(ensureYtDlp).then(() => console.log(chalk.bold(`✦  H E C H O\n`.trim()))).catch(console.error)
startBirthdayEventScheduler()

async function isValidPhoneNumber(number) {
try {
number = number.replace(/\s+/g, '')
if (number.startsWith('+521')) {
number = number.replace('+521', '+52');
} else if (number.startsWith('+52') && number[4] === '1') {
number = number.replace('+52 1', '+52');
}
const parsedNumber = phoneUtil.parseAndKeepRawInput(number)
return phoneUtil.isValidNumber(parsedNumber)
} catch (error) {
return false
}}