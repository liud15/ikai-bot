'use strict'

import { existsSync } from 'fs'
import { readdir, readFile, rm, stat, unlink } from 'fs/promises'
import path from 'path'

const DEFAULT_MAX_DEVICE_LIST_AGE_MS = 7 * 24 * 60 * 60 * 1000 // 7 días
const DEFAULT_MAX_DEVICE_LIST_FILES = 800
const DEFAULT_MIN_RECENT_PROTECT_MS = 2 * 60 * 60 * 1000 // 2 horas de gracia para archivos recién escritos
const DEFAULT_MAX_SENDER_KEY_MEMORY_AGE_MS = 7 * 24 * 60 * 60 * 1000 // 7 días
const DEFAULT_MAX_SENDER_KEY_AGE_MS = 30 * 24 * 60 * 60 * 1000 // 30 días
const DEFAULT_MAX_SESSION_AGE_MS = 30 * 24 * 60 * 60 * 1000 // 30 días
const DEFAULT_MAX_MESSAGE_SECRET_AGE_MS = 14 * 24 * 60 * 60 * 1000 // 14 días (secretos de Baileys 7.2+)
const DEFAULT_MAX_MESSAGE_SECRET_FILES = 1500 // Tope suave por sesión para evitar crecimiento sin fin
const DEFAULT_MAX_IDENTITY_KEY_AGE_MS = 60 * 24 * 60 * 60 * 1000 // 60 días
const DEFAULT_BANNED_PREFIXES = ['212', '966', '967', '223', '249']

const yieldLoop = () => new Promise(resolve => setImmediate(resolve))

/**
 * Clasifica un archivo dentro de Sessions/ o JadiBots/<num>/ sin tocar llaves críticas.
 * IMPORTANTE: comprobar `sender-key-memory-` antes que `sender-key-`.
 */
export function classifySessionFile(filename = '') {
  if (!filename || typeof filename !== 'string') return 'other'
  if (filename === 'creds.json' || filename === 'msg_sent.flag') return 'creds'
  if (filename.startsWith('app-state-sync-')) return 'appState'
  if (filename.startsWith('tctoken-')) return 'tcToken'
  if (filename.startsWith('lid-mapping-')) return 'lidMapping'
  if (filename.startsWith('pre-key-')) return 'preKey'
  if (filename.startsWith('device-list-')) return 'deviceList'
  if (filename.startsWith('message-secret-')) return 'messageSecret'
  if (filename.startsWith('sender-key-memory-')) return 'senderKeyMemory'
  if (filename.startsWith('sender-key-')) return 'senderKey'
  if (filename.startsWith('session-')) return 'session'
  if (filename.startsWith('identity-key-')) return 'identityKey'
  return 'other'
}

function isProtectedCoreCategory(cat) {
  return cat === 'creds' || cat === 'appState' || cat === 'tcToken' || cat === 'lidMapping' || cat === 'other'
}

/**
 * Obtiene los identificadores numéricos propios desde creds.json (PN y LID)
 * para evitar borrar device-list-* o identity-key-* de la propia cuenta.
 */
async function extractOwnIdsFromCreds(sessionDir) {
  const ownIds = new Set()
  try {
    const raw = await readFile(path.join(sessionDir, 'creds.json'), 'utf8')
    const creds = JSON.parse(raw)
    for (const candidate of [creds?.me?.id, creds?.me?.lid]) {
      if (!candidate || typeof candidate !== 'string') continue
      const user = candidate.split('@')[0].split(':')[0].replace(/\D/g, '')
      if (user) ownIds.add(user)
    }
  } catch {}
  return ownIds
}

function matchesOwnId(filename, ownIds) {
  if (!ownIds || ownIds.size === 0) return false
  for (const id of ownIds) {
    if (filename.includes(id)) return true
  }
  return false
}

/**
 * Recopila estadísticas de archivos y tamaños en una carpeta de sesión de manera asíncrona.
 */
export async function inspectSessionDirStats(sessionDir) {
  const counts = {
    creds: 0,
    appState: 0,
    tcToken: 0,
    lidMapping: 0,
    preKey: 0,
    deviceList: 0,
    messageSecret: 0,
    senderKeyMemory: 0,
    senderKey: 0,
    session: 0,
    identityKey: 0,
    other: 0,
  }
  let totalFiles = 0
  let totalBytes = 0

  if (!sessionDir || !existsSync(sessionDir)) {
    return { totalFiles, totalBytes, counts }
  }

  const files = await readdir(sessionDir)
  let scanned = 0
  for (const file of files) {
    if (++scanned % 200 === 0) await yieldLoop()
    const fullPath = path.join(sessionDir, file)
    try {
      const st = await stat(fullPath)
      if (!st.isFile()) continue
      totalFiles++
      totalBytes += st.size || 0
      const cat = classifySessionFile(file)
      counts[cat] = (counts[cat] || 0) + 1
    } catch {}
  }

  return { totalFiles, totalBytes, counts }
}

/**
 * Inspecciona el resumen de archivos de Sessions/ (MAIN) y todas las carpetas en JadiBots/.
 */
export async function inspectAllBotSessionStats({ sessionsDir, jadiBotDir = null } = {}) {
  const mainStats = await inspectSessionDirStats(sessionsDir)
  const subbots = []

  if (jadiBotDir && existsSync(jadiBotDir)) {
    const dirs = await readdir(jadiBotDir, { withFileTypes: true }).catch(() => [])
    for (const d of dirs) {
      if (!d.isDirectory()) continue
      const stats = await inspectSessionDirStats(path.join(jadiBotDir, d.name))
      subbots.push({ name: d.name, ...stats })
    }
  }

  return { main: mainStats, subbots }
}

/**
 * Limpia de forma segura una carpeta de sesión (MAIN o SUB):
 * 1) Elimina archivos corruptos/truncados (< 5 bytes) excepto archivos core.
 * 2) Poda archivos efímeros u obsoletos según antigüedad sin tocar jamás
 *    `creds.json`, `pre-key-*` válidos, `app-state-*`, `tctoken-*` ni `lid-mapping-*`.
 * 3) Aplica un tope suave a `device-list-*` (mantiene los N más recientes).
 */
export async function pruneSessionDirAsync(sessionDir, options = {}) {
  const result = {
    scanned: 0,
    deleted: 0,
    corruptDeleted: 0,
    byCategory: {
      deviceList: 0,
      messageSecret: 0,
      senderKeyMemory: 0,
      senderKey: 0,
      session: 0,
      identityKey: 0,
      preKey: 0,
    },
  }

  if (!sessionDir || !existsSync(sessionDir)) return result

  const now = typeof options.now === 'number' ? options.now : Date.now()
  const maxDeviceListAgeMs = options.maxDeviceListAgeMs ?? DEFAULT_MAX_DEVICE_LIST_AGE_MS
  const maxDeviceListFiles = options.maxDeviceListFiles ?? DEFAULT_MAX_DEVICE_LIST_FILES
  const maxMessageSecretAgeMs = options.maxMessageSecretAgeMs ?? DEFAULT_MAX_MESSAGE_SECRET_AGE_MS
  const maxMessageSecretFiles = options.maxMessageSecretFiles ?? DEFAULT_MAX_MESSAGE_SECRET_FILES
  const minRecentProtectMs = options.minRecentProtectMs ?? DEFAULT_MIN_RECENT_PROTECT_MS
  const maxSenderKeyMemoryAgeMs = options.maxSenderKeyMemoryAgeMs ?? DEFAULT_MAX_SENDER_KEY_MEMORY_AGE_MS
  const maxSenderKeyAgeMs = options.maxSenderKeyAgeMs ?? DEFAULT_MAX_SENDER_KEY_AGE_MS
  const maxSessionAgeMs = options.maxSessionAgeMs ?? DEFAULT_MAX_SESSION_AGE_MS
  const maxIdentityKeyAgeMs = options.maxIdentityKeyAgeMs ?? DEFAULT_MAX_IDENTITY_KEY_AGE_MS

  const ownIds = await extractOwnIdsFromCreds(sessionDir)
  const files = await readdir(sessionDir)
  const survivingDeviceLists = []
  const survivingMessageSecrets = []

  const deleteEntry = async (fullPath, category, isCorrupt = false) => {
    try {
      await unlink(fullPath)
      result.deleted++
      if (isCorrupt) result.corruptDeleted++
      if (category && category in result.byCategory) {
        result.byCategory[category]++
      }
      return true
    } catch (err) {
      if (err?.code === 'ENOENT') return false
      return false
    }
  }

  for (const file of files) {
    if (++result.scanned % 120 === 0) await yieldLoop()
    const category = classifySessionFile(file)
    if (isProtectedCoreCategory(category)) continue

    const fullPath = path.join(sessionDir, file)
    let st
    try {
      st = await stat(fullPath)
    } catch (err) {
      if (err?.code === 'ENOENT') continue
      await deleteEntry(fullPath, category, true)
      continue
    }

    if (!st.isFile()) continue

    const ageMs = Math.max(0, now - (st.mtimeMs || now))

    // Baileys 7.1.0 escribe vía *.tmp + rename(): nunca borrar .tmp recién creados mid-write
    if (file.endsWith('.tmp')) {
      if (ageMs > minRecentProtectMs) {
        await deleteEntry(fullPath, category, false)
      }
      continue
    }

    // 1. Corruptos / 0 bytes / truncados (< 5 bytes). Nota: ["0"] válido ocupa exactamente 5 bytes.
    if (st.size < 5) {
      if (ageMs < 60_000) continue
      await deleteEntry(fullPath, category, true)
      continue
    }

    // Nunca borrar pre-keys válidos >= 5 bytes
    if (category === 'preKey') continue

    const isOwn = matchesOwnId(file, ownIds)

    if (category === 'deviceList') {
      if (!isOwn && ageMs > maxDeviceListAgeMs) {
        await deleteEntry(fullPath, 'deviceList', false)
      } else if (!isOwn) {
        survivingDeviceLists.push({ fullPath, mtimeMs: st.mtimeMs || 0 })
      }
      continue
    }

    if (category === 'messageSecret') {
      if (ageMs > maxMessageSecretAgeMs) {
        await deleteEntry(fullPath, 'messageSecret', false)
      } else {
        survivingMessageSecrets.push({ fullPath, mtimeMs: st.mtimeMs || 0 })
      }
      continue
    }

    if (category === 'senderKeyMemory' && ageMs > maxSenderKeyMemoryAgeMs) {
      await deleteEntry(fullPath, 'senderKeyMemory', false)
      continue
    }

    if (category === 'senderKey' && ageMs > maxSenderKeyAgeMs) {
      await deleteEntry(fullPath, 'senderKey', false)
      continue
    }

    if (category === 'session' && ageMs > maxSessionAgeMs) {
      await deleteEntry(fullPath, 'session', false)
      continue
    }

    if (category === 'identityKey' && !isOwn && ageMs > maxIdentityKeyAgeMs) {
      await deleteEntry(fullPath, 'identityKey', false)
    }
  }

  // 2. Tope suave de device-list-*: conservar los maxDeviceListFiles más recientes
  if (survivingDeviceLists.length > maxDeviceListFiles) {
    survivingDeviceLists.sort((a, b) => a.mtimeMs - b.mtimeMs)
    const excessCount = survivingDeviceLists.length - maxDeviceListFiles
    for (let i = 0; i < excessCount; i++) {
      if (i > 0 && i % 100 === 0) await yieldLoop()
      const item = survivingDeviceLists[i]
      if ((now - item.mtimeMs) < minRecentProtectMs) break
      await deleteEntry(item.fullPath, 'deviceList', false)
    }
  }

  // 3. Tope suave de message-secret-*: conservar los maxMessageSecretFiles más recientes
  if (survivingMessageSecrets.length > maxMessageSecretFiles) {
    survivingMessageSecrets.sort((a, b) => a.mtimeMs - b.mtimeMs)
    const excessCount = survivingMessageSecrets.length - maxMessageSecretFiles
    for (let i = 0; i < excessCount; i++) {
      if (i > 0 && i % 100 === 0) await yieldLoop()
      const item = survivingMessageSecrets[i]
      if ((now - item.mtimeMs) < minRecentProtectMs) break
      await deleteEntry(item.fullPath, 'messageSecret', false)
    }
  }

  return result
}

let _sweepInFlight = null

/**
 * Ejecuta la limpieza segura sobre la sesión principal y todos los sub-bots en JadiBots/.
 * Protegido contra ejecuciones simultáneas.
 */
export async function pruneAllBotSessionsAsync({
  sessionsDir,
  jadiBotDir = null,
  bannedPrefixes = DEFAULT_BANNED_PREFIXES,
  labelSuffix = '',
  logger = console,
  ...pruneOptions
} = {}) {
  if (_sweepInFlight) return _sweepInFlight

  _sweepInFlight = (async () => {
    const startedAt = Date.now()
    const summary = {
      main: null,
      subbots: {},
      totalScanned: 0,
      totalDeleted: 0,
      corruptDeleted: 0,
      bannedRemoved: 0,
      byCategory: {
        deviceList: 0,
        messageSecret: 0,
        senderKeyMemory: 0,
        senderKey: 0,
        session: 0,
        identityKey: 0,
        preKey: 0,
      },
      durationMs: 0,
    }

    const accumulate = (res) => {
      if (!res) return
      summary.totalScanned += res.scanned || 0
      summary.totalDeleted += res.deleted || 0
      summary.corruptDeleted += res.corruptDeleted || 0
      for (const k of Object.keys(summary.byCategory)) {
        summary.byCategory[k] += res.byCategory?.[k] || 0
      }
    }

    try {
      if (sessionsDir && existsSync(sessionsDir)) {
        const res = await pruneSessionDirAsync(sessionsDir, pruneOptions)
        summary.main = res
        accumulate(res)
        if (res.deleted > 0 && logger?.log) {
          logger.log(
            `[SessionClean] Bot principal${labelSuffix}: ${res.deleted} obsoletos/corruptos eliminados ` +
            `(device-list=${res.byCategory.deviceList}, msg-secret=${res.byCategory.messageSecret}, sk-mem=${res.byCategory.senderKeyMemory}, session=${res.byCategory.session}, corrupt=${res.corruptDeleted}).`
          )
        }
      }

      if (jadiBotDir && existsSync(jadiBotDir)) {
        const banned = Array.isArray(bannedPrefixes) && bannedPrefixes.length > 0
          ? bannedPrefixes
          : DEFAULT_BANNED_PREFIXES
        const dirs = await readdir(jadiBotDir, { withFileTypes: true }).catch(() => [])
        let subDeletedTotal = 0

        for (const d of dirs) {
          if (!d.isDirectory()) continue
          const subDir = path.join(jadiBotDir, d.name)
          const cleanNum = d.name.replace(/\D/g, '')
          if (banned.some(p => cleanNum.startsWith(p))) {
            try {
              await rm(subDir, { recursive: true, force: true })
              summary.bannedRemoved++
            } catch {}
            continue
          }
          const res = await pruneSessionDirAsync(subDir, pruneOptions)
          summary.subbots[d.name] = res
          accumulate(res)
          subDeletedTotal += res.deleted
        }

        if (subDeletedTotal > 0 && logger?.log) {
          logger.log(`[SessionClean] SubBots${labelSuffix}: ${subDeletedTotal} archivos obsoletos/corruptos eliminados.`)
        }
      }
    } catch (err) {
      logger?.error?.('[SessionClean] Error durante limpieza:', err?.message || err)
    }

    summary.durationMs = Date.now() - startedAt
    return summary
  })()

  try {
    return await _sweepInFlight
  } finally {
    _sweepInFlight = null
  }
}
