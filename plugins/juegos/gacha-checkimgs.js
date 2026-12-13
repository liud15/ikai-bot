/**
 * ═══════════════════════════════════════════════════════════════════════
 *  gacha-checkimgs.js — Revisión de links caídos + mejora automática HD
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Comandos disponibles (owner y gachaAdmins):
 *   #checkimgs [ultra|nohd|keepmal|force] [n=20] → Revisa y mejora hasta 20 personajes
 *   #checkimgs <ID> [ultra|nohd|keepmal|force]   → Inicia el bloque desde ese ID
 *   #checkimgs status                            → Estado actual y pendientes HD/sin foto
 *   #checkimgs reset                             → Reinicia el cursor al primer personaje
 *   #checkimgs stop                              → Detiene el bloque en curso guardando progreso
 *
 * ═══════════════════════════════════════════════════════════════════════
 */

import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { loadCachedJson, invalidateJsonCache } from '../../lib/static-data-cache.js'
import { isSameUser } from '../../src/lib/gacha-utils.js'
import {
  sleep,
  isValidImageUrl,
  isLowResMalUrl,
  enrichCharacterImages,
} from '../../lib/gacha-image-hd.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CHARS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json')
const STATE_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'checkimgs-state.json')

const MAX_BLOCK_SIZE = 20
const DEFAULT_BLOCK_SIZE = 20
const BLOCK_CONCURRENCY = 2
const MAX_IMAGES_PER_CHAR = 10
const HTTP_TIMEOUT_MS = 7000
const MIN_IMAGE_BYTES = 120
const HOST_MIN_INTERVAL_MS = 120
const CHECK_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36'

let activeJob = null
const hostChainMap = new Map()

function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath)
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true })
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8')
  fs.renameSync(tmpPath, filePath)
}

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'))
      return {
        lastIndexChecked: Math.max(0, parseInt(parsed?.lastIndexChecked, 10) || 0),
        totalHdUpgraded: Math.max(0, parseInt(parsed?.totalHdUpgraded, 10) || 0),
        totalRemoved: Math.max(0, parseInt(parsed?.totalRemoved, 10) || 0),
        lastRunAt: parsed?.lastRunAt || null,
      }
    }
  } catch {}
  return { lastIndexChecked: 0, totalHdUpgraded: 0, totalRemoved: 0, lastRunAt: null }
}

function saveState(state) {
  writeJsonAtomic(STATE_PATH, state)
}

function normalizeImageList(imgField) {
  if (Array.isArray(imgField)) return imgField.filter((u) => typeof u === 'string' && u.trim())
  if (typeof imgField === 'string' && imgField.trim()) return [imgField.trim()]
  return []
}

function arraysEqual(a, b) {
  if (a.length !== b.length) return false
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return false
  }
  return true
}

function scheduleHostTask(url, fn) {
  let host = 'default'
  try {
    host = new URL(url).hostname.toLowerCase()
  } catch {}
  const prev = hostChainMap.get(host) || Promise.resolve()
  const run = prev
    .catch(() => {})
    .then(async () => {
      try {
        return await fn()
      } finally {
        await sleep(HOST_MIN_INTERVAL_MS)
      }
    })
  const tail = run.catch(() => {})
  hostChainMap.set(host, tail)
  return run.finally(() => {
    if (hostChainMap.get(host) === tail) {
      hostChainMap.delete(host)
    }
  })
}

/**
 * Valida la firma binaria real (magic bytes) para evitar páginas HTML/texto disfrazadas con 200 OK.
 */
export function hasValidImageMagic(buf) {
  if (!buf || buf.length < 4) return false
  // JPEG (FF D8 FF)
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return true
  // BMP (BM)
  if (buf[0] === 0x42 && buf[1] === 0x4d) return true
  // TIFF (II*\0 o MM\0*)
  if (
    (buf[0] === 0x49 && buf[1] === 0x49 && buf[2] === 0x2a && buf[3] === 0x00) ||
    (buf[0] === 0x4d && buf[1] === 0x4d && buf[2] === 0x00 && buf[3] === 0x2a)
  ) {
    return true
  }
  if (buf.length < 6) return false
  // GIF87a / GIF89a
  if (
    buf[0] === 0x47 &&
    buf[1] === 0x49 &&
    buf[2] === 0x46 &&
    buf[3] === 0x38 &&
    (buf[4] === 0x37 || buf[4] === 0x39) &&
    buf[5] === 0x61
  ) {
    return true
  }
  if (buf.length < 8) return false
  // PNG
  if (
    buf[0] === 0x89 &&
    buf[1] === 0x50 &&
    buf[2] === 0x4e &&
    buf[3] === 0x47 &&
    buf[4] === 0x0d &&
    buf[5] === 0x0a &&
    buf[6] === 0x1a &&
    buf[7] === 0x0a
  ) {
    return true
  }
  if (buf.length < 12) return false
  // WebP (RIFF....WEBP)
  if (
    buf[0] === 0x52 && buf[1] === 0x49 && buf[2] === 0x46 && buf[3] === 0x46 &&
    buf[8] === 0x57 && buf[9] === 0x45 && buf[10] === 0x42 && buf[11] === 0x50
  ) {
    return true
  }
  // AVIF / HEIC / HEIF (....ftyp)
  if (buf[4] === 0x66 && buf[5] === 0x74 && buf[6] === 0x79 && buf[7] === 0x70) {
    return true
  }
  return false
}

async function readPrefixBytes(res, maxBytes = 64) {
  const body = res?.body
  if (body && typeof body.getReader === 'function') {
    const reader = body.getReader()
    const chunks = []
    let total = 0
    try {
      while (total < maxBytes) {
        const { done, value } = await reader.read()
        if (done || !value) break
        chunks.push(Buffer.from(value))
        total += value.length
      }
    } finally {
      reader.cancel().catch(() => {})
    }
    return Buffer.concat(chunks).subarray(0, maxBytes)
  }
  if (typeof res?.arrayBuffer === 'function') {
    const ab = await res.arrayBuffer()
    return Buffer.from(ab).subarray(0, maxBytes)
  }
  return Buffer.alloc(0)
}

async function probeImageOnce(url, useRange, timeoutMs, fetchFn) {
  const headers = {
    'User-Agent': CHECK_UA,
    'Accept': 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
  }
  if (useRange) headers.Range = 'bytes=0-511'

  try {
    const res = await fetchFn(url, {
      method: 'GET',
      headers,
      signal: AbortSignal.timeout(timeoutMs),
    })

    if (useRange && [400, 403, 405, 416, 501].includes(res.status)) {
      res.body?.cancel?.().catch(() => {})
      return probeImageOnce(url, false, timeoutMs, fetchFn)
    }

    if ([429, 500, 502, 503, 504].includes(res.status)) {
      res.body?.cancel?.().catch(() => {})
      return { alive: false, retryable: true }
    }

    if (!res.ok) {
      res.body?.cancel?.().catch(() => {})
      return { alive: false, retryable: false }
    }

    const rawCt = (res.headers?.get('content-type') || '').toLowerCase()
    const ct = rawCt.split(';')[0].trim()
    const isAllowedCt =
      !ct ||
      (ct.startsWith('image/') && ct !== 'image/svg+xml') ||
      ct === 'application/octet-stream' ||
      ct === 'binary/octet-stream'
    if (!isAllowedCt) {
      res.body?.cancel?.().catch(() => {})
      return { alive: false, retryable: false }
    }

    const crMatch = (res.headers?.get('content-range') || '').match(/\/(\d+)\s*$/)
    const clHeader = res.headers?.get('content-length')
    const declaredTotal = crMatch
      ? Number(crMatch[1])
      : (res.status === 200 && clHeader !== null && /^\d+$/.test(clHeader.trim()) ? Number(clHeader.trim()) : null)
    if (declaredTotal !== null && declaredTotal < MIN_IMAGE_BYTES) {
      res.body?.cancel?.().catch(() => {})
      return { alive: false, retryable: false }
    }

    const prefix = await readPrefixBytes(res, 64)
    if (prefix.length < 12 || !hasValidImageMagic(prefix)) {
      return { alive: false, retryable: false }
    }

    return { alive: true, retryable: false }
  } catch {
    return { alive: false, retryable: true }
  }
}

/**
 * Verifica vía GET real (nunca confía en HEAD) que la URL responda 2xx/206, Content-Type de imagen
 * y firma binaria (magic bytes) válida, evitando falsos positivos como Catbox 200 HEAD / Evogb HTML.
 */
export async function checkImageAlive(url, timeoutMs = HTTP_TIMEOUT_MS, fetchFn = globalThis.fetch) {
  if (!isValidImageUrl(url)) return false

  const first = await scheduleHostTask(url, () => probeImageOnce(url, true, timeoutMs, fetchFn))
  if (first.alive) return true
  if (!first.retryable) return false

  await sleep(450)
  const second = await scheduleHostTask(url, () => probeImageOnce(url, true, timeoutMs, fetchFn))
  return second.alive
}

/**
 * Parsea subcomandos y banderas respetando un bloque máximo de 20 personajes.
 */
export function parseCheckArgs(rawText) {
  const raw = String(rawText || '').trim()
  const lower = raw.toLowerCase()

  const action = /^(reset|reiniciar)$/i.test(lower)
    ? 'reset'
    : /^(status|estado|stats)$/i.test(lower)
      ? 'status'
      : /^(stop|cancel|detener)$/i.test(lower)
        ? 'stop'
        : /^(help|ayuda)$/i.test(lower)
          ? 'help'
          : 'run'

  const mode = /\b(fast|nohd|checkonly|sinhd)\b/i.test(raw)
    ? 'nohd'
    : /\b(ultra|pixiv|max)\b/i.test(raw)
      ? 'ultra'
      : 'hd'

  const keepMal = /\bkeepmal\b/i.test(raw)
  const force = /\bforce\b/i.test(raw)

  const idMatch = raw.match(/\bid\s*=\s*(\d+)/i) || raw.match(/^(\d+)(?:\s|$)/)
  const targetId = idMatch ? idMatch[1] : null

  const batchMatch = raw.match(/\b(?:batch|limit|n|max)\s*=\s*(\d+)/i)
  const requestedLimit = batchMatch ? parseInt(batchMatch[1], 10) : DEFAULT_BLOCK_SIZE
  const blockSize = Math.min(Math.max(requestedLimit || DEFAULT_BLOCK_SIZE, 1), MAX_BLOCK_SIZE)

  return { action, mode, keepMal, force, targetId, blockSize }
}

/**
 * Revisa un personaje: elimina URLs caídas/inválidas y, si quedó vacío o solo tiene
 * miniaturas chicas de MAL (o `force`), busca e inyecta imágenes HD verificadas.
 */
export async function processSingleCharacter(
  char,
  { mode = 'hd', keepMal = false, force = false, aliveFn = checkImageAlive, enrichFn = enrichCharacterImages } = {}
) {
  const originalImgs = [...new Set(normalizeImageList(char.img))]
  const aliveChecks = await Promise.all(originalImgs.map((url) => aliveFn(url)))
  const validExisting = originalImgs.filter((_, idx) => aliveChecks[idx])
  const removedCount = Math.max(0, originalImgs.length - validExisting.length)

  const existingHd = validExisting.filter((u) => !isLowResMalUrl(u))
  const existingMal = validExisting.filter((u) => isLowResMalUrl(u))

  const needsHd =
    mode !== 'nohd' &&
    (validExisting.length === 0 || existingHd.length === 0 || (force && existingHd.length < 3))

  let finalImgs = [...validExisting]
  let hdUpgraded = false
  let didRemoteLookup = false

  if (needsHd) {
    didRemoteLookup = true
    const enriched = await enrichFn(
      {
        id: char.id,
        malId: char.malId,
        name: char.name,
        nativeName: char.nativeName || '',
        source: char.source || '',
        altSources: Array.isArray(char.altSources) ? char.altSources : [],
        img: validExisting[0] || originalImgs.find(isLowResMalUrl) || '',
      },
      { mode, keepMal, maxImages: 3 }
    ).catch(() => ({ images: [] }))

    const candidateNew = [...new Set((enriched?.images || []).filter(isValidImageUrl))]
      .filter((u) => !validExisting.includes(u))

    const candidateChecks = candidateNew.length > 0
      ? await Promise.all(candidateNew.map((url) => aliveFn(url)))
      : []
    const aliveNew = candidateNew.filter((_, idx) => candidateChecks[idx])
    const newHd = aliveNew.filter((u) => !isLowResMalUrl(u))
    const newFallback = aliveNew.filter((u) => isLowResMalUrl(u))

    if (newHd.length > 0 || existingHd.length > 0) {
      const merged = [...new Set([...existingHd, ...newHd])]
      if (keepMal) {
        merged.push(...existingMal, ...newFallback)
      }
      finalImgs = [...new Set(merged)].slice(0, MAX_IMAGES_PER_CHAR)
      hdUpgraded = newHd.length > 0
    } else if (validExisting.length === 0 && newFallback.length > 0) {
      finalImgs = [...new Set(newFallback)].slice(0, MAX_IMAGES_PER_CHAR)
    }
  }

  const changed = !Array.isArray(char.img) || !arraysEqual(originalImgs, finalImgs)
  if (changed) {
    char.img = finalImgs
  }

  return {
    changed,
    removedCount,
    hdUpgraded,
    didRemoteLookup,
    isEmpty: finalImgs.length === 0,
    finalCount: finalImgs.length,
  }
}

/**
 * Procesa un bloque de máximo `MAX_BLOCK_SIZE` (20) personajes desde `startIndex`.
 */
export async function processCharacterBlock(
  chars,
  startIndex,
  {
    blockSize = DEFAULT_BLOCK_SIZE,
    mode = 'hd',
    keepMal = false,
    force = false,
    shouldStop = () => false,
    aliveFn = checkImageAlive,
    enrichFn = enrichCharacterImages,
  } = {}
) {
  const safeLimit = Math.min(Math.max(blockSize, 1), MAX_BLOCK_SIZE)
  const endIndex = Math.min(chars.length, startIndex + safeLimit)

  let charsChecked = 0
  let imagesRemoved = 0
  let hdUpgradedCount = 0
  let dbModified = false
  const emptyChars = []
  const hdSamples = []

  let cursor = startIndex
  while (cursor < endIndex && !shouldStop()) {
    const sliceEnd = Math.min(endIndex, cursor + BLOCK_CONCURRENCY)
    const batchIndices = []
    for (let idx = cursor; idx < sliceEnd; idx++) {
      batchIndices.push(idx)
    }

    const batchResults = await Promise.all(
      batchIndices.map(async (idx) => {
        const res = await processSingleCharacter(chars[idx], {
          mode,
          keepMal,
          force,
          aliveFn,
          enrichFn,
        })
        return { idx, char: chars[idx], ...res }
      })
    )

    let usedExternalApi = false
    for (const r of batchResults) {
      charsChecked += 1
      imagesRemoved += r.removedCount
      if (r.changed) dbModified = true
      if (r.didRemoteLookup) usedExternalApi = true
      if (r.hdUpgraded) {
        hdUpgradedCount += 1
        if (hdSamples.length < 8) {
          hdSamples.push({ id: r.char.id, name: r.char.name, count: r.finalCount })
        }
      }
      if (r.isEmpty) {
        emptyChars.push({ id: r.char.id, name: r.char.name, source: r.char.source })
      }
    }

    cursor = sliceEnd
    if (usedExternalApi && cursor < endIndex && !shouldStop()) {
      await sleep(180)
    }
  }

  return {
    nextIndex: cursor,
    charsChecked,
    imagesRemoved,
    hdUpgradedCount,
    dbModified,
    emptyChars,
    hdSamples,
    aborted: shouldStop(),
  }
}

function getDbImageStats(chars) {
  let malOnlyCount = 0
  let noImgCount = 0
  let hdReadyCount = 0
  for (const c of chars) {
    const imgs = normalizeImageList(c.img)
    if (imgs.length === 0) noImgCount += 1
    else if (imgs.every(isLowResMalUrl)) malOnlyCount += 1
    else hdReadyCount += 1
  }
  return { total: chars.length, malOnlyCount, noImgCount, hdReadyCount }
}

let handler = async (m, { conn, text, isOwner }) => {
  const botJid = conn?.user?.jid
  const settings = (botJid && global.db?.data?.settings?.[botJid]) || {}
  const gachaAdmins = settings.gachaAdmins || []
  const isGachaAdmin = gachaAdmins.some((jid) => isSameUser(jid, m.sender))

  if (!isOwner && !isGachaAdmin) {
    return m.reply('❌ Solo el *owner* o los *admins de gacha* pueden usar este comando.')
  }

  const parsed = parseCheckArgs(text)
  const state = loadState()

  if (parsed.action === 'help') {
    return m.reply(`╭─⬣「 🖼️ CHECKIMGS + HD 」⬣
│
│ 🔍 *#checkimgs*
│   Revisa y actualiza a HD el siguiente bloque (máx. 20)
│
│ 🆔 *#checkimgs <ID>*
│   Inicia el bloque de 20 a partir de un ID específico
│
│ 🎨 *Modos opcionales:*
│   ▸ \`ultra\` — Prioriza Pixiv/Danbooru + Sharp CDN
│   ▸ \`nohd\` — Solo limpia enlaces caídos sin buscar HD
│   ▸ \`keepmal\` — Conserva también la miniatura MAL
│   ▸ \`force\` — Añade más fotos HD si tiene < 3
│   ▸ \`n=10\` — Reduce el bloque (máximo permitido: 20)
│
│ 📊 *#checkimgs status* | *reset* | *stop*
╰─⬣ Máximo 20 personajes por ejecución ⬣`)
  }

  if (parsed.action === 'stop') {
    if (!activeJob) return m.reply('ℹ️ No hay ninguna revisión activa en este momento.')
    activeJob.stopRequested = true
    return m.reply('🛑 Solicitando detención limpia al terminar el par actual...')
  }

  if (parsed.action === 'reset') {
    if (activeJob) return m.reply('⚠️ Espera o usa *#checkimgs stop* antes de reiniciar el cursor.')
    state.lastIndexChecked = 0
    saveState(state)
    return m.reply('🔄 Progreso reiniciado. El próximo `#checkimgs` empezará desde el primer personaje.')
  }

  let rawChars
  try {
    rawChars = loadCachedJson(CHARS_PATH, { clone: true })
  } catch {
    return m.reply('❌ Error al leer la base de datos de personajes.')
  }

  if (parsed.action === 'status') {
    const stats = getDbImageStats(rawChars)
    const nextChar = rawChars[state.lastIndexChecked]
    const jobText = activeJob
      ? `✅ Activo (${Math.round((Date.now() - activeJob.startTime) / 1000)}s)`
      : '❌ Inactivo'
    return m.reply(`╭─⬣「 📊 ESTADO CHECKIMGS 」⬣
│
│ 🔄 *Proceso:* ${jobText}
│ 📍 *Progreso:* ${Math.min(state.lastIndexChecked, stats.total)}/${stats.total} revisados
│ ⏭️ *Próximo ID:* ${nextChar ? `${nextChar.id} (${nextChar.name})` : 'Fin de la lista'}
│
│ ✨ *Con imágenes HD:* ${stats.hdReadyCount}
│ 📉 *Pendientes (solo MAL):* ${stats.malOnlyCount}
│ ⚠️ *Sin foto:* ${stats.noImgCount}
│
│ 📈 *Acumulado:* ${state.totalHdUpgraded} a HD · ${state.totalRemoved} caídas limpiadas
╰─⬣ Usa #checkimgs para procesar el siguiente bloque (máx. 20) ⬣`)
  }

  if (activeJob) {
    return m.reply('⚠️ Ya hay una revisión de imágenes en curso en el bot. Espera a que termine o usa `#checkimgs stop`.')
  }

  let startIndex = state.lastIndexChecked
  if (parsed.targetId !== null) {
    const foundIdx = rawChars.findIndex((c) => String(c.id) === parsed.targetId)
    if (foundIdx === -1) {
      return m.reply(`❌ No se encontró el personaje con ID ${parsed.targetId}.`)
    }
    startIndex = foundIdx
  }

  if (startIndex >= rawChars.length) {
    return m.reply('✅ Ya se han revisado todos los personajes de la base de datos.\nUsa `#checkimgs reset` para volver a empezar desde el principio.')
  }

  const endPreviewIdx = Math.min(rawChars.length - 1, startIndex + parsed.blockSize - 1)
  await m.react?.('⏳').catch(() => {})
  await m.reply(
    `🔍 Iniciando revisión + mejora HD (*${parsed.mode.toUpperCase()}*)...\n` +
    `📦 Bloque: máx. *${parsed.blockSize}* personajes (ID *${rawChars[startIndex].id}* → *${rawChars[endPreviewIdx].id}*).\n\n` +
    `⏳ Verificando links caídos y actualizando fotos MAL/vacías a HD...`
  )

  activeJob = { startTime: Date.now(), stopRequested: false }
  try {
    const result = await processCharacterBlock(rawChars, startIndex, {
      blockSize: parsed.blockSize,
      mode: parsed.mode,
      keepMal: parsed.keepMal,
      force: parsed.force,
      shouldStop: () => Boolean(activeJob?.stopRequested),
    })

    if (result.dbModified) {
      writeJsonAtomic(CHARS_PATH, rawChars)
      invalidateJsonCache(CHARS_PATH)
    }

    state.lastIndexChecked = parsed.targetId === null
      ? result.nextIndex
      : Math.max(state.lastIndexChecked, result.nextIndex)
    state.totalHdUpgraded += result.hdUpgradedCount
    state.totalRemoved += result.imagesRemoved
    state.lastRunAt = new Date().toISOString()
    saveState(state)

    const elapsed = Math.round((Date.now() - activeJob.startTime) / 1000)
    const nextChar = rawChars[state.lastIndexChecked]
    let msg = `╭─⬣「 🖼️ REVISIÓN + HD COMPLETADA 」⬣\n│\n`
    msg += `│ 📊 *Bloque analizado:* ${result.charsChecked} personajes (${elapsed}s)\n`
    msg += `│ ✨ *Actualizados a HD:* ${result.hdUpgradedCount}\n`
    msg += `│ 🗑️ *Links caídos eliminados:* ${result.imagesRemoved}\n`
    msg += `│ ⚠️ *Sin foto tras revisión:* ${result.emptyChars.length}\n`
    msg += `│ ⏭️ *Próximo ID:* ${nextChar ? `${nextChar.id} (${nextChar.name})` : 'Fin de la lista (#checkimgs reset)'}\n`
    if (result.aborted) msg += `│ 🛑 *Detenido manualmente*\n`
    msg += `│\n`

    if (result.hdSamples.length > 0) {
      msg += `│ *✨ MEJORADOS A HD:*\n`
      for (const s of result.hdSamples) {
        msg += `│ • [ID: ${s.id}] *${s.name}* (${s.count} imgs)\n`
      }
      if (result.hdUpgradedCount > result.hdSamples.length) {
        msg += `│   _...y ${result.hdUpgradedCount - result.hdSamples.length} más_\n`
      }
      msg += `│\n`
    }

    if (result.emptyChars.length > 0) {
      msg += `│ *⚠️ QUEDARON SIN FOTO:*\n`
      for (const c of result.emptyChars) {
        msg += `│ • [ID: ${c.id}] *${c.name}* (${c.source || 'N/A'})\n`
      }
      msg += `│\n`
    }

    msg += `╰─⬣ Usa #checkimgs para el siguiente bloque (máx. 20) ⬣`
    await m.react?.('✅').catch(() => {})
    return m.reply(msg)
  } catch (err) {
    await m.react?.('❌').catch(() => {})
    return m.reply(`❌ Error en revisión/HD: ${err?.message || err}`)
  } finally {
    activeJob = null
  }
}

handler.help = ['checkimgs [ID|ultra|nohd|n=20]', 'checkimgs status', 'checkimgs reset', 'checkimgs stop']
handler.tags = ['gacha']
handler.command = ['checkimgs', 'checkfotos', 'checkimages']
handler.owner = false

handler.group = true

export default handler
