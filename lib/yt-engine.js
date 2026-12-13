/**
 * lib/yt-engine.js — Orquestador de búsqueda, resolución y Fast Race de YouTube.
 *
 * Módulo hoja-arriba sobre ./yt-scrapers.js para que los plugins puedan
 * recargarse en caliente (hot-reload) con los scrapers propios sin esperar un
 * reinicio del proceso cuando lib/ytdl.js ya está en caché ESM.
 */

import fsPromises from 'node:fs/promises'
import os from 'node:os'
import v8 from 'node:v8'
import { isRateOverlimitError } from './media-queue.js'
import { vidssaveScraper } from './vidssave.js'
import { loadertoScraper } from './loaderto.js'
import {
  SCRAPER_UA,
  extractYoutubeId,
  toYoutubeUrl,
  isYoutubeUrl,
  normalizeVideoQuality,
  getFfmpegBin,
  validateMediaBuffer,
  validateMediaFile,
  httpGetBigHeaders,
  fetchBufferWithHeaders,
  downloadToDiskWithHeaders,
  resolveMediaReturn,
  downloadByEtaCloud,
  downloadByCnvCx,
  downloadByNotube,
  downloadByClipto,
  requestYtDlV3,
  getYtDlV3Headers,
  mapQualityToYtDlV3Mode,
  downloadByYtDlV3,
  downloadByInnerTubeDirect,
  searchInnerTube,
  searchMp3Juice,
  transcodeAudioFile,
  ensureMp3File,
  transcodeAudioBufferToMp3,
  muxVideoAudioBuffers,
  muxVideoAudioFiles,
} from './yt-scrapers.js'

export {
  SCRAPER_UA,
  extractYoutubeId,
  toYoutubeUrl,
  isYoutubeUrl,
  normalizeVideoQuality,
  getFfmpegBin,
  validateMediaBuffer,
  validateMediaFile,
  httpGetBigHeaders,
  fetchBufferWithHeaders,
  downloadToDiskWithHeaders,
  resolveMediaReturn,
  downloadByEtaCloud,
  downloadByCnvCx,
  downloadByNotube,
  downloadByClipto,
  requestYtDlV3,
  getYtDlV3Headers,
  mapQualityToYtDlV3Mode,
  downloadByYtDlV3,
  downloadByInnerTubeDirect,
  searchInnerTube,
  searchMp3Juice,
  transcodeAudioFile,
  ensureMp3File,
  transcodeAudioBufferToMp3,
  muxVideoAudioBuffers,
  muxVideoAudioFiles,
}
export const getFfmpegPath = getFfmpegBin

/**
 * Intenta una lista de funciones en orden y retorna el primer resultado válido.
 * Los primeros `raceCount` proveedores se ejecutan en paralelo; el resto secuencial.
 */
export async function tryAll(attempts, raceCount = 2) {
  const failures = []

  if (raceCount > 1 && attempts.length >= raceCount) {
    const racers = attempts.slice(0, raceCount)
    const remaining = attempts.slice(raceCount)

    try {
      const result = await Promise.any(
        racers.map(async (entry, index) => {
          const name =
            typeof entry === 'function'
              ? entry.providerName || entry.name || `método-${index + 1}`
              : String(entry?.name || `método-${index + 1}`)
          const run = typeof entry === 'function' ? entry : entry?.run
          if (typeof run !== 'function') throw new Error(`${name}: sin función run()`)

          const startedAt = Date.now()
          console.log(`[ytdl] ⚡ Race: intentando ${name}...`)
          const res = await run()
          if (!res) throw new Error(`${name}: sin resultado`)
          console.log(`[ytdl] ✅ ${name} ganó la carrera en ${Date.now() - startedAt} ms`)
          return res
        })
      )
      return result
    } catch (aggError) {
      const errors = aggError?.errors || []
      racers.forEach((entry, i) => {
        const name = typeof entry === 'function'
          ? entry.providerName || entry.name || `método-${i + 1}`
          : String(entry?.name || `método-${i + 1}`)
        failures.push({
          name,
          message: String(errors[i]?.message || errors[i] || 'falló en race'),
        })
      })
      console.warn(
        `[ytdl] Race de ${raceCount} proveedores falló (${failures.map(f => `${f.name}: ${f.message}`).join(' | ')}), continuando secuencial...`
      )

      for (let index = 0; index < remaining.length; index++) {
        const entry = remaining[index]
        const name =
          typeof entry === 'function'
            ? entry.providerName || entry.name || `método-${raceCount + index + 1}`
            : String(entry?.name || `método-${raceCount + index + 1}`)
        const run = typeof entry === 'function' ? entry : entry?.run

        if (typeof run !== 'function') {
          failures.push({ name, message: 'sin función run()' })
          continue
        }

        const startedAt = Date.now()
        try {
          console.log(`[ytdl] Intentando ${name}...`)
          const result = await run()
          if (!result) throw new Error('El proveedor no devolvió un resultado.')
          console.log(`[ytdl] ${name} respondió en ${Date.now() - startedAt} ms.`)
          return result
        } catch (error) {
          const elapsedMs = Date.now() - startedAt
          const message = error?.name === 'AbortError'
            ? `timeout después de ${elapsedMs} ms`
            : String(error?.message || 'Error desconocido')
          failures.push({ name, message, elapsedMs })
          console.warn(`[ytdl] Falló ${name} en ${elapsedMs} ms: ${message}`)
        }
      }
    }
  } else {
    for (let index = 0; index < attempts.length; index++) {
      const entry = attempts[index]
      const name =
        typeof entry === 'function'
          ? entry.providerName || entry.name || `método-${index + 1}`
          : String(entry?.name || `método-${index + 1}`)
      const run = typeof entry === 'function' ? entry : entry?.run

      if (typeof run !== 'function') {
        failures.push({ name, message: 'sin función run()' })
        continue
      }

      const startedAt = Date.now()
      try {
        console.log(`[ytdl] Intentando ${name}...`)
        const result = await run()
        if (!result) throw new Error('El proveedor no devolvió un resultado.')
        console.log(`[ytdl] ${name} respondió en ${Date.now() - startedAt} ms.`)
        return result
      } catch (error) {
        const elapsedMs = Date.now() - startedAt
        const isAbort = error?.name === 'AbortError' || /aborted/i.test(String(error?.message || ''))
        const message = isAbort
          ? `timeout después de ${elapsedMs} ms`
          : String(error?.message || 'Error desconocido')
        failures.push({ name, code: error?.code, message, elapsedMs })
        console.warn(`[ytdl] Falló ${name} en ${elapsedMs} ms: ${message}`)
      }
    }
  }

  const summary = failures.map(item => `${item.name}: ${item.message}`).join(' | ')
  const error = new Error('Todos los métodos de descarga fallaron. Inténtalo más tarde o con otro enlace.')
  error.failures = failures
  console.warn(`[ytdl] Fallo total de descarga: ${summary}`)
  throw error
}

export function sanitizeFileName(name = 'youtube') {
  return String(name)
    .normalize('NFKD')
    .replace(/[^\w\s.-]/g, '')
    .replace(/\s+/g, '_')
    .replace(/_+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 90)
    .toLowerCase() || 'youtube'
}

export function formatDurationSeconds(seconds) {
  const total = Math.max(0, Math.round(Number(seconds || 0)))
  if (!Number.isFinite(total) || total <= 0) return 'N/A'
  const hrs = Math.floor(total / 3600)
  const mins = Math.floor((total % 3600) / 60)
  const secs = total % 60
  if (hrs > 0) {
    return `${hrs}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
  }
  return `${mins}:${String(secs).padStart(2, '0')}`
}

export function formatViews(views) {
  const value = Number(views || 0)
  if (!value) return 'N/A'
  if (value >= 1e9) return `${(value / 1e9).toFixed(1)}B`
  if (value >= 1e6) return `${(value / 1e6).toFixed(1)}M`
  if (value >= 1e3) return `${(value / 1e3).toFixed(1)}K`
  return value.toString()
}

const YOUTUBE_HEADERS = {
  'accept-language': 'es-ES,es;q=0.9,en;q=0.8',
  'user-agent': SCRAPER_UA,
}

function cleanTitle(value) {
  return String(value || '')
    .replace(/\\u0026/g, '&')
    .replace(/&amp;/g, '&')
    .replace(/\s+/g, ' ')
    .trim()
}

function textFromRuns(value) {
  if (!value) return ''
  if (typeof value.simpleText === 'string') return value.simpleText
  if (Array.isArray(value.runs)) return value.runs.map(r => r?.text || '').join('')
  return ''
}

function parseYoutubeInitialData(html) {
  const patterns = [
    /var ytInitialData = (\{[\s\S]*?\});<\/script>/,
    /window\["ytInitialData"\]\s*=\s*(\{[\s\S]*?\});/,
  ]
  for (const p of patterns) {
    const m = html.match(p)
    if (!m?.[1]) continue
    try { return JSON.parse(m[1]) } catch {}
  }
  return null
}

function walk(node, callback) {
  if (!node || typeof node !== 'object') return
  callback(node)
  if (Array.isArray(node)) { for (const x of node) walk(x, callback); return }
  for (const v of Object.values(node)) walk(v, callback)
}

function videoFromRenderer(renderer) {
  const id = renderer?.videoId
  if (!id) return null
  const title = cleanTitle(textFromRuns(renderer.title))
  if (!title) return null
  const author = textFromRuns(renderer.ownerText) || textFromRuns(renderer.longBylineText) || 'Desconocido'
  const duration = renderer.lengthText?.simpleText ||
    renderer.thumbnailOverlays?.find(o => o?.thumbnailOverlayTimeStatusRenderer)?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText || 'N/A'
  const viewRaw = renderer.viewCountText?.simpleText || textFromRuns(renderer.shortViewCountText) || ''
  const views = Number(viewRaw.replace(/[^\d]/g, '') || 0)
  const ago = textFromRuns(renderer.publishedTimeText) || 'N/A'
  const thumbs = renderer.thumbnail?.thumbnails || []
  const thumbnail = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
  return { id, title, url: `https://youtu.be/${id}`, thumbnail, duration, views, ago, author: cleanTitle(author) }
}

async function fetchInnerTubeVideoMeta(id) {
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 4500)
  if (timer.unref) timer.unref()
  try {
    const res = await fetch('https://www.youtube.com/youtubei/v1/player?prettyPrint=false', {
      method: 'POST',
      headers: {
        ...YOUTUBE_HEADERS,
        'Content-Type': 'application/json',
        'X-YouTube-Client-Name': '1',
        'X-YouTube-Client-Version': '2.20250101.00.00',
      },
      body: JSON.stringify({
        videoId: id,
        context: {
          client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'PE' },
        },
      }),
      signal: controller.signal,
    })
    if (!res.ok) return null
    const data = await res.json()
    const vd = data?.videoDetails
    if (!vd) return null
    const durationSeconds = Number(vd.lengthSeconds || 0)
    const views = Number(vd.viewCount || 0)
    return {
      title: vd.title ? cleanTitle(vd.title) : null,
      author: vd.author ? cleanTitle(vd.author) : null,
      durationSeconds: Number.isFinite(durationSeconds) ? durationSeconds : 0,
      duration: formatDurationSeconds(durationSeconds),
      views: Number.isFinite(views) ? views : 0,
    }
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

async function getOembedInfo(id) {
  const url = `https://youtu.be/${id}`
  const fallbackThumb = `https://i.ytimg.com/vi/${id}/mqdefault.jpg`
  const oembedPromise = (async () => {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 4500)
    if (timer.unref) timer.unref()
    try {
      const res = await fetch(`https://www.youtube.com/oembed?url=${encodeURIComponent(url)}&format=json`, {
        headers: YOUTUBE_HEADERS,
        signal: controller.signal,
      })
      if (!res.ok) return null
      return await res.json()
    } catch {
      return null
    } finally {
      clearTimeout(timer)
    }
  })()

  const [oembedRes, playerRes] = await Promise.allSettled([oembedPromise, fetchInnerTubeVideoMeta(id)])
  const oembed = oembedRes.status === 'fulfilled' ? oembedRes.value : null
  const details = playerRes.status === 'fulfilled' ? playerRes.value : null

  return {
    id,
    title: details?.title || cleanTitle(oembed?.title || `YouTube ${id}`),
    url,
    thumbnail: oembed?.thumbnail_url || fallbackThumb,
    durationSeconds: details?.durationSeconds || 0,
    duration: details?.duration || 'N/A',
    views: details?.views || 0,
    ago: 'N/A',
    author: details?.author || cleanTitle(oembed?.author_name || 'Desconocido'),
  }
}

async function scrapeYoutubeResultsList(query, limit = 10) {
  const searchUrl = `https://www.youtube.com/results?search_query=${encodeURIComponent(query)}`
  const res = await httpGetBigHeaders(searchUrl, YOUTUBE_HEADERS, 12_000)
  if (!res.ok) throw new Error(`YouTube respondió ${res.status}.`)
  const html = res.text()
  const initialData = parseYoutubeInitialData(html)
  if (!initialData) throw new Error('No pude leer resultados de YouTube.')

  const videos = []
  walk(initialData, node => {
    if (videos.length >= limit) return
    if (node?.videoRenderer) {
      const info = videoFromRenderer(node.videoRenderer)
      if (info && !videos.some(v => v.id === info.id)) videos.push(info)
    }
  })
  if (!videos.length) throw new Error('YouTube HTML: sin resultados')
  return videos
}

export async function searchYouTube(query) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Escribe el nombre o link del video.')

  const id = extractYoutubeId(text)
  if (id) return getOembedInfo(id)

  const videos = await searchYoutubeList(text, 10)
  return videos.find(v => !/^\s*(mix|playlist)\s*$/i.test(v.title)) || videos[0]
}

export async function searchYoutubeList(query, limit = 10) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Búsqueda vacía')

  const requireList = async (fn) => {
    const list = await fn()
    if (!Array.isArray(list) || !list.length) throw new Error('Sin resultados')
    return list
  }

  try {
    return await Promise.any([
      requireList(() => searchInnerTube(text, limit)),
      requireList(() => scrapeYoutubeResultsList(text, limit)),
    ])
  } catch (aggErr) {
    try {
      return await requireList(() => searchMp3Juice(text, limit))
    } catch (mp3Err) {
      throw mp3Err || aggErr?.errors?.[0] || new Error('No se encontraron resultados en YouTube')
    }
  }
}

export async function resolveYoutubeInfo(query) {
  const text = String(query || '').trim()
  const id = extractYoutubeId(text)
  if (id) {
    try { return await getOembedInfo(id) } catch {}
  }
  const list = await searchYoutubeList(text, 5)
  const first = list.find(v => !/^\s*(mix|playlist)\s*$/i.test(v.title)) || list[0]
  if (!first) throw new Error('No se encontró el video en YouTube.')
  return first
}

// ─── Weighted Round Robin con Puntuación + Control Dinámico de RAM ──────────

const DEFAULT_PROVIDER_PRIORS = {
  audio: {
    VidsSave:   { baseWeight: 90, latencyMs: 4200 },
    'cnv.cx':   { baseWeight: 88, latencyMs: 4400 },
    EtaCloud:   { baseWeight: 86, latencyMs: 4600 },
    'Loader.to': { baseWeight: 66, latencyMs: 11200 },
    InnerTube:  { baseWeight: 58, latencyMs: 11500 },
    'yt-dl-v3': { baseWeight: 40, latencyMs: 16000 },
    Clipto:     { baseWeight: 28, latencyMs: 15000 },
    noTube:     { baseWeight: 22, latencyMs: 14000 },
    'youtubei.js': { baseWeight: 52, latencyMs: 12000 },
    'yt-dlp':   { baseWeight: 48, latencyMs: 15000 },
    'youtube-dl-exec': { baseWeight: 44, latencyMs: 16000 },
    '@distube/ytdl-core': { baseWeight: 32, latencyMs: 18000 },
  },
  video: {
    VidsSave:   { baseWeight: 92, latencyMs: 11000 },
    'cnv.cx':   { baseWeight: 88, latencyMs: 11300 },
    'Loader.to': { baseWeight: 74, latencyMs: 12000 },
    EtaCloud:   { baseWeight: 72, latencyMs: 12300 },
    InnerTube:  { baseWeight: 58, latencyMs: 11500 },
    'yt-dl-v3': { baseWeight: 38, latencyMs: 18000 },
    Clipto:     { baseWeight: 26, latencyMs: 15000 },
    noTube:     { baseWeight: 22, latencyMs: 14000 },
    'youtubei.js': { baseWeight: 50, latencyMs: 14000 },
    'yt-dlp':   { baseWeight: 48, latencyMs: 18000 },
    'youtube-dl-exec': { baseWeight: 44, latencyMs: 19000 },
    '@distube/ytdl-core': { baseWeight: 30, latencyMs: 20000 },
  },
}

const MAX_CONCURRENT_STREAM_WORKERS = 14
let activeStreamDownloads = 0
let lastGcRunAt = 0

function clampNum(val, min, max) {
  return Math.max(min, Math.min(max, val))
}

function classifyProviderFailure(error) {
  const msg = String(error?.message || error || '').toLowerCase()
  if (/turnstile|captcha|anti-bot|login_required|http 401|http 403|enotfound|no_formats|sin video compatible/.test(msg)) {
    return 'anti_bot'
  }
  if (/timeout|etimedout|econnreset|econnrefused|econnaborted|socket hang up|http 5\d\d/.test(msg)) {
    return 'network'
  }
  return 'generic'
}

export function isAbortOrCancelError(error) {
  const msg = String(error?.message || error || '').toLowerCase()
  return (
    error?.name === 'AbortError' ||
    error?.code === 'ABORT_ERR' ||
    msg === 'descarga cancelada' ||
    msg.endsWith(': cancelado') ||
    msg.includes('aborted by winner')
  )
}

export function maybeRunYtGc(force = false) {
  if (typeof global.gc !== 'function') return false
  const now = Date.now()
  if (now - lastGcRunAt < 15_000) return false
  const mem = process.memoryUsage()
  const rssMB = mem.rss / 1048576
  const abMB = (mem.arrayBuffers || 0) / 1048576
  if (!force && rssMB < 2200 && abMB < 180) return false
  lastGcRunAt = now
  try {
    global.gc()
    return true
  } catch {
    return false
  }
}

export function getYtMemoryBudget(mode = 'audio') {
  const mem = process.memoryUsage()
  const heapLimit = v8.getHeapStatistics()?.heap_size_limit || 4 * 1024 * 1024 * 1024
  const heapRatio = clampNum(mem.heapUsed / heapLimit, 0, 1)
  const rssMB = Math.round(mem.rss / 1048576)
  const heapUsedMB = Math.round(mem.heapUsed / 1048576)
  const arrayBuffersMB = Math.round((mem.arrayBuffers || 0) / 1048576)
  const sysFreeMB = Math.round(os.freemem() / 1048576)

  let tier = 'balanced'
  if (
    heapRatio >= 0.68 ||
    rssMB >= 2850 ||
    arrayBuffersMB >= 450 ||
    sysFreeMB < 450 ||
    activeStreamDownloads >= (mode === 'audio' ? 8 : 4)
  ) {
    tier = 'constrained'
  } else if (
    heapRatio < 0.42 &&
    rssMB < 2100 &&
    arrayBuffersMB < 200 &&
    sysFreeMB >= 900 &&
    activeStreamDownloads < (mode === 'audio' ? 4 : 2)
  ) {
    tier = 'abundant'
  }

  let hedgeWidth = 1
  let hedgeDelayMs = 0
  if (tier === 'abundant') {
    hedgeWidth = 2
    hedgeDelayMs = mode === 'audio' ? 1200 : 2600
  } else if (tier === 'balanced') {
    hedgeWidth = mode === 'audio' ? 2 : 1
    hedgeDelayMs = mode === 'audio' ? 2200 : 0
  }

  return {
    tier,
    hedgeWidth,
    hedgeDelayMs,
    providerDeadlineMs: tier === 'constrained'
      ? (mode === 'audio' ? 40_000 : 65_000)
      : (mode === 'audio' ? 45_000 : 75_000),
    heapRatio: Number(heapRatio.toFixed(3)),
    heapUsedMB,
    rssMB,
    arrayBuffersMB,
    sysFreeMB,
    activeStreamDownloads,
  }
}

export class WeightedRoundRobinPool {
  constructor(mode = 'audio', priors = DEFAULT_PROVIDER_PRIORS[mode] || {}) {
    this.mode = mode
    this.priors = priors
    this.states = new Map()
  }

  _getOrCreate(name) {
    if (!this.states.has(name)) {
      const prior = this.priors[name] || { baseWeight: 50, latencyMs: this.mode === 'audio' ? 8000 : 14000 }
      this.states.set(name, {
        name,
        baseWeight: prior.baseWeight,
        emaLatencyMs: prior.latencyMs,
        emaSuccess: clampNum(prior.baseWeight / 100, 0.25, 0.96),
        currentWeight: 0,
        consecutiveFailures: 0,
        cooldownUntil: 0,
        activeInFlight: 0,
        totalOk: 0,
        totalFail: 0,
        lastLatencyMs: 0,
        lastError: null,
        lastSuccessAt: 0,
      })
    }
    return this.states.get(name)
  }

  computeEffectiveScore(name) {
    const rec = this._getOrCreate(name)
    const refMs = this.mode === 'audio' ? 4200 : 10500
    const latencyFactor = clampNum(refMs / Math.max(800, rec.emaLatencyMs), 0.30, 1.45)
    const reliabilityFactor = 0.20 + 0.80 * rec.emaSuccess
    const loadPenalty = 1 / (1 + 0.35 * rec.activeInFlight)
    const streakPenalty = Math.pow(0.72, Math.min(rec.consecutiveFailures, 5))
    return Math.round(clampNum(rec.baseWeight * reliabilityFactor * latencyFactor * loadPenalty * streakPenalty, 5, 130))
  }

  recordStart(name) {
    const rec = this._getOrCreate(name)
    rec.activeInFlight++
  }

  recordCancel(name) {
    const rec = this._getOrCreate(name)
    if (rec.activeInFlight > 0) rec.activeInFlight--
  }

  recordSuccess(name, elapsedMs) {
    const rec = this._getOrCreate(name)
    if (rec.activeInFlight > 0) rec.activeInFlight--
    rec.consecutiveFailures = 0
    rec.cooldownUntil = 0
    rec.lastError = null
    rec.totalOk++
    rec.lastLatencyMs = Math.max(100, Math.round(elapsedMs || 1000))
    rec.lastSuccessAt = Date.now()
    rec.emaLatencyMs = 0.65 * rec.emaLatencyMs + 0.35 * rec.lastLatencyMs
    rec.emaSuccess = clampNum(0.70 * rec.emaSuccess + 0.30 * 1.0, 0.05, 1.0)
  }

  recordFailure(name, error, elapsedMs = 0) {
    const rec = this._getOrCreate(name)
    if (rec.activeInFlight > 0) rec.activeInFlight--
    if (isAbortOrCancelError(error)) return

    rec.consecutiveFailures++
    rec.totalFail++
    rec.lastError = String(error?.message || error || 'Error desconocido').slice(0, 140)
    rec.emaSuccess = clampNum(0.70 * rec.emaSuccess, 0.04, 1.0)
    if (elapsedMs > 500) {
      rec.emaLatencyMs = 0.80 * rec.emaLatencyMs + 0.20 * Math.min(elapsedMs, 45_000)
    }

    const kind = classifyProviderFailure(error)
    let cooldownMs = 10_000 * Math.min(4, rec.consecutiveFailures)
    if (kind === 'anti_bot') {
      cooldownMs = 120_000 * Math.min(4, Math.pow(2, rec.consecutiveFailures - 1))
    } else if (kind === 'network') {
      cooldownMs = 20_000 * Math.min(6, Math.pow(2, rec.consecutiveFailures - 1))
    }
    rec.cooldownUntil = Date.now() + cooldownMs
  }

  /**
   * Produces a provider order using Nginx-style Smooth Weighted Round Robin for the
   * lead slot, followed by score-sorted fallbacks and any cooldown-deferred providers.
   */
  schedule(candidateNames = [], { preferredProvider = null } = {}) {
    const names = [...new Set(candidateNames.filter(Boolean))]
    if (!names.length) return []

    const now = Date.now()
    const healthy = []
    const cooled = []

    for (const name of names) {
      const rec = this._getOrCreate(name)
      const score = this.computeEffectiveScore(name)
      if (now >= rec.cooldownUntil) {
        healthy.push({ name, score, rec })
      } else {
        cooled.push({ name, score, rec })
      }
    }

    const ordered = []
    if (healthy.length > 0) {
      // Single Smooth Weighted Round Robin step to select and rotate the primary provider
      let totalWeight = 0
      let lead = healthy[0]
      for (const item of healthy) {
        item.rec.currentWeight += item.score
        totalWeight += item.score
        if (item.rec.currentWeight > lead.rec.currentWeight) {
          lead = item
        }
      }
      lead.rec.currentWeight -= totalWeight

      const backups = healthy
        .filter((item) => item.name !== lead.name)
        .sort((a, b) => b.score - a.score || b.rec.currentWeight - a.rec.currentWeight)

      ordered.push(lead, ...backups)
    }

    if (cooled.length > 0) {
      cooled.sort((a, b) => a.rec.cooldownUntil - b.rec.cooldownUntil || b.score - a.score)
      ordered.push(...cooled)
    }

    if (preferredProvider) {
      const idx = ordered.findIndex((item) => item.name.toLowerCase() === String(preferredProvider).toLowerCase())
      if (idx > 0) {
        const [picked] = ordered.splice(idx, 1)
        ordered.unshift(picked)
      }
    }

    return ordered.map((item) => ({
      name: item.name,
      score: item.score,
      inCooldown: now < item.rec.cooldownUntil,
    }))
  }

  getSnapshot() {
    const now = Date.now()
    const out = {}
    for (const [name, rec] of this.states.entries()) {
      out[name] = {
        score: this.computeEffectiveScore(name),
        emaLatencyMs: Math.round(rec.emaLatencyMs),
        emaSuccess: Number(rec.emaSuccess.toFixed(2)),
        activeInFlight: rec.activeInFlight,
        inCooldownSec: rec.cooldownUntil > now ? Math.ceil((rec.cooldownUntil - now) / 1000) : 0,
        totalOk: rec.totalOk,
        totalFail: rec.totalFail,
      }
    }
    return out
  }
}

const wrrPools = {
  audio: new WeightedRoundRobinPool('audio', DEFAULT_PROVIDER_PRIORS.audio),
  video: new WeightedRoundRobinPool('video', DEFAULT_PROVIDER_PRIORS.video),
}

export function getYtWrrMetrics() {
  return {
    memory: getYtMemoryBudget('video'),
    audio: wrrPools.audio.getSnapshot(),
    video: wrrPools.video.getSnapshot(),
  }
}

function sleepAbortable(ms, signal = null) {
  if (ms <= 0) return Promise.resolve()
  return new Promise((resolve) => {
    if (signal?.aborted) return resolve()
    const timer = setTimeout(() => {
      if (signal) signal.removeEventListener('abort', onAbort)
      resolve()
    }, ms)
    if (timer.unref) timer.unref()
    const onAbort = () => {
      clearTimeout(timer)
      resolve()
    }
    if (signal) signal.addEventListener('abort', onAbort, { once: true })
  })
}

async function runWeightedRace(attempts, {
  mode = 'audio',
  returnPathOnly = false,
  preferredProvider = null,
  pool = wrrPools[mode === 'video' ? 'video' : 'audio'],
} = {}) {
  const byName = new Map()
  const candidateNames = []
  attempts.forEach((entry, index) => {
    const name = typeof entry === 'function'
      ? entry.providerName || entry.name || `método-${index + 1}`
      : String(entry?.name || `método-${index + 1}`)
    const run = typeof entry === 'function' ? entry : entry?.run
    if (typeof run === 'function' && !byName.has(name)) {
      byName.set(name, run)
      candidateNames.push(name)
    }
  })

  if (!candidateNames.length) {
    throw new Error('No hay proveedores de descarga disponibles')
  }

  const budget = getYtMemoryBudget(mode)
  const scheduled = pool.schedule(candidateNames, { preferredProvider })
  const effectiveHedge = Math.min(
    budget.hedgeWidth,
    scheduled.length,
    Math.max(1, MAX_CONCURRENT_STREAM_WORKERS - activeStreamDownloads)
  )

  const orderTag = scheduled
    .slice(0, 6)
    .map((s) => `${s.name}(${s.score}${s.inCooldown ? '❄' : ''})`)
    .join(', ')
  console.log(
    `[yt-wrr] 🎯 ${mode} | RAM=${budget.tier} (heap=${Math.round(budget.heapRatio * 100)}%, rss=${budget.rssMB}MB, libre=${budget.sysFreeMB}MB) | hedge=${effectiveHedge} (${budget.hedgeDelayMs}ms) | orden: ${orderTag}`
  )

  const raceController = new AbortController()
  const raceSignal = raceController.signal
  const failures = []
  let nextIdx = 0
  let settled = false
  let winnerResult = null
  let resolveWinner
  let rejectAll

  // Wake hook allows an immediate fallback launch if lead worker fails before hedgeDelayMs
  let wakeStaggeredWaiter = null

  const runSingleProvider = async (spec) => {
    const run = byName.get(spec.name)
    const startedAt = Date.now()
    pool.recordStart(spec.name)
    activeStreamDownloads++
    let timer = null
    let onAbort = null

    try {
      const deadlinePromise = new Promise((_, reject) => {
        if (raceSignal.aborted) {
          return reject(new Error(`${spec.name}: cancelado`))
        }
        onAbort = () => reject(new Error(`${spec.name}: cancelado`))
        raceSignal.addEventListener('abort', onAbort, { once: true })
        timer = setTimeout(
          () => reject(new Error(`${spec.name}: timeout después de ${Math.round(budget.providerDeadlineMs / 1000)}s`)),
          budget.providerDeadlineMs
        )
        if (timer.unref) timer.unref()
      })

      const runPromise = Promise.resolve(run(raceSignal, { returnPathOnly }))
      // Evitar unhandled rejection si el ganador ya abortó y runPromise rechaza después
      runPromise.catch(() => {})

      const res = await Promise.race([
        runPromise,
        deadlinePromise,
      ])

      if (settled || raceSignal.aborted) {
        if (res?.filePath) fsPromises.unlink(res.filePath).catch(() => {})
        res && (res.buffer = null)
        pool.recordCancel(spec.name)
        return null
      }

      if (!res || (!res.filePath && !res.buffer)) {
        throw new Error(`${spec.name}: sin media válido`)
      }

      if (res.filePath) {
        await validateMediaFile(res.filePath, mode)
        if (!returnPathOnly && !res.buffer) {
          res.buffer = await fsPromises.readFile(res.filePath)
          await fsPromises.unlink(res.filePath).catch(() => {})
          delete res.filePath
        }
      } else {
        validateMediaBuffer(res.buffer, mode)
      }

      if (settled || raceSignal.aborted) {
        if (res?.filePath) fsPromises.unlink(res.filePath).catch(() => {})
        res.buffer = null
        pool.recordCancel(spec.name)
        return null
      }

      const elapsedMs = Date.now() - startedAt
      pool.recordSuccess(spec.name, elapsedMs)
      const nextScore = pool.computeEffectiveScore(spec.name)
      console.log(`[yt-wrr] ✅ ${spec.name} (${res.source || spec.name}) completó ${mode} en ${elapsedMs} ms (score=${nextScore})`)
      return res
    } catch (err) {
      const elapsedMs = Date.now() - startedAt
      if (settled || isAbortOrCancelError(err)) {
        pool.recordCancel(spec.name)
      } else {
        pool.recordFailure(spec.name, err, elapsedMs)
        const msg = String(err?.message || err || 'Error desconocido')
        failures.push({ name: spec.name, message: msg, elapsedMs })
        console.warn(`[yt-wrr] ⚠️ ${spec.name} falló (${elapsedMs} ms, score=${pool.computeEffectiveScore(spec.name)}): ${msg}`)
      }
      return null
    } finally {
      if (timer) clearTimeout(timer)
      if (onAbort) raceSignal.removeEventListener('abort', onAbort)
      if (activeStreamDownloads > 0) activeStreamDownloads--
    }
  }

  const workerLoop = async (slotIndex) => {
    if (slotIndex > 0 && budget.hedgeDelayMs > 0 && !settled) {
      await new Promise((resolve) => {
        if (settled || raceSignal.aborted) return resolve()
        const t = setTimeout(() => {
          if (wakeStaggeredWaiter === wake) wakeStaggeredWaiter = null
          resolve()
        }, budget.hedgeDelayMs)
        if (t.unref) t.unref()
        const wake = () => {
          clearTimeout(t)
          resolve()
        }
        wakeStaggeredWaiter = wake
      })
    }

    while (!settled && !raceSignal.aborted) {
      const idx = nextIdx++
      if (idx >= scheduled.length) break
      const spec = scheduled[idx]
      const res = await runSingleProvider(spec)
      if (res && !settled) {
        settled = true
        winnerResult = res
        raceController.abort()
        if (wakeStaggeredWaiter) wakeStaggeredWaiter()
        resolveWinner(res)
        return
      }
      // If slot 0 failed early before staggered hedge timer fired, wake worker 1 immediately
      if (slotIndex === 0 && wakeStaggeredWaiter) {
        const w = wakeStaggeredWaiter
        wakeStaggeredWaiter = null
        w()
      }
    }
  }

  try {
    return await new Promise((resolve, reject) => {
      resolveWinner = resolve
      rejectAll = reject

      const slots = Array.from({ length: effectiveHedge }, (_, slotIdx) => workerLoop(slotIdx))
      Promise.allSettled(slots).then(() => {
        if (!settled) {
          const summary = failures.map((f) => `${f.name}: ${f.message}`).join(' | ') || 'sin respuesta'
          const outErr = new Error(summary)
          outErr.fastReasons = summary
          outErr.failures = failures
          rejectAll(outErr)
        }
      })
    })
  } finally {
    if (!winnerResult) raceController.abort()
    maybeRunYtGc(false)
  }
}

export async function downloadYouTubeFast(videoUrl, mode = 'audio', quality = '720', {
  extraAttempts = [],
  skipCustom = false,
  returnPathOnly = false,
  preferredProvider = null,
} = {}) {
  const url = toYoutubeUrl(videoUrl)
  if (!url) throw new Error('URL de YouTube inválida')

  const customScrapers = skipCustom
    ? []
    : (mode === 'audio'
        ? [
            { name: 'VidsSave', run: (sig, opts) => vidssaveScraper.downloadAudio(url, { signal: sig, ...opts }) },
            { name: 'cnv.cx', run: (sig, opts) => downloadByCnvCx(url, 'audio', '720', { signal: sig, ...opts }) },
            { name: 'EtaCloud', run: (sig, opts) => downloadByEtaCloud(url, 'audio', { signal: sig, ...opts }) },
            { name: 'Loader.to', run: (sig, opts) => loadertoScraper.downloadAudio(url, { signal: sig, ...opts }) },
            { name: 'InnerTube', run: (sig, opts) => downloadByInnerTubeDirect(url, 'audio', '720', { signal: sig, ...opts }) },
            { name: 'yt-dl-v3', run: (sig, opts) => downloadByYtDlV3(url, 'audio', '720', { signal: sig, ...opts }) },
            { name: 'Clipto', run: (sig, opts) => downloadByClipto(url, 'audio', '720', { signal: sig, ...opts }) },
            { name: 'noTube', run: (sig, opts) => downloadByNotube(url, 'audio', '720', { signal: sig, ...opts }) },
          ]
        : [
            { name: 'VidsSave', run: (sig, opts) => vidssaveScraper.downloadVideo(url, quality, { signal: sig, ...opts }) },
            { name: 'cnv.cx', run: (sig, opts) => downloadByCnvCx(url, 'video', quality, { signal: sig, ...opts }) },
            { name: 'Loader.to', run: (sig, opts) => loadertoScraper.downloadVideo(url, quality, { signal: sig, ...opts }) },
            { name: 'EtaCloud', run: (sig, opts) => downloadByEtaCloud(url, 'video', { signal: sig, ...opts }) },
            { name: 'InnerTube', run: (sig, opts) => downloadByInnerTubeDirect(url, 'video', quality, { signal: sig, ...opts }) },
            { name: 'yt-dl-v3', run: (sig, opts) => downloadByYtDlV3(url, 'video', quality, { signal: sig, ...opts }) },
            { name: 'Clipto', run: (sig, opts) => downloadByClipto(url, 'video', quality, { signal: sig, ...opts }) },
            { name: 'noTube', run: (sig, opts) => downloadByNotube(url, 'video', quality, { signal: sig, ...opts }) },
          ])

  const fastScrapers = [...customScrapers, ...extraAttempts]
  if (!fastScrapers.length) throw new Error('No hay scrapers rápidos configurados')

  return runWeightedRace(fastScrapers, {
    mode,
    returnPathOnly,
    preferredProvider,
  })
}

/**
 * Descarga usando primero el Weighted Round Robin sobre scrapers propios (incluyendo VidsSave/Loader.to)
 * y cayendo a `fallbackFn` (motores nativos locales en lib/ytdl.js) si todos los rápidos fallan.
 */
export async function downloadYouTubeWithFallback(videoUrl, mode = 'audio', quality = '720', fallbackFn = null, options = {}) {
  const url = toYoutubeUrl(videoUrl)
  if (!url) throw new Error('URL de YouTube inválida')

  try {
    return await downloadYouTubeFast(url, mode, quality, options)
  } catch (fastErr) {
    console.warn(`[yt-wrr] Fast pool falló (${fastErr.message}), activando motores nativos de respaldo...`)
    if (typeof fallbackFn === 'function') {
      const res = await fallbackFn(url, mode, quality, {
        skipCustomFast: true,
        returnPathOnly: Boolean(options?.returnPathOnly),
      })
      return res
    }
    throw fastErr
  }
}

/**
 * Descarga garantizando ruta temporal en disco (0 Buffer bloat para plugins #play / #mp4).
 */
export async function downloadYouTubeToFile(videoUrl, mode = 'audio', quality = '720', fallbackFn = null, options = {}) {
  const res = await downloadYouTubeWithFallback(videoUrl, mode, quality, fallbackFn, {
    ...options,
    returnPathOnly: true,
  })
  if (res?.filePath) return res
  if (res?.buffer) {
    const { bufferToDisk } = await import('./download-utils.js')
    const ext = res.ext || (mode === 'audio' ? '.mp3' : '.mp4')
    const filePath = await bufferToDisk(res.buffer, ext)
    res.buffer = null
    return { ...res, filePath }
  }
  throw new Error('El motor no devolvió un archivo válido.')
}

export async function runSecondaryWeightedPool(attempts, mode = 'audio', { returnPathOnly = false } = {}) {
  return runWeightedRace(attempts, {
    mode,
    returnPathOnly,
    pool: wrrPools[mode === 'video' ? 'video' : 'audio'],
  })
}

export function isYoutubeRateOverlimit(error) {
  return isRateOverlimitError(error)
}

export async function sendYoutubeMediaQueued(conn, jid, content, quoted, label = 'ytdl', minGapMs = 5_000) {
  const sendOptions = { quoted }
  if (typeof conn?.sendMessageQueued === 'function') {
    return conn.sendMessageQueued(jid, content, sendOptions, {
      label,
      minGapMs,
      maxRetries: 2,
    })
  }
  return conn.sendMessage(jid, content, sendOptions)
}

export async function sendYoutubeButtonsPanel(conn, m, video, { mode = 'audio', sizeMB = '0.00', quality = '' } = {}) {
  const thumbUrl = `https://i.ytimg.com/vi/${video.id}/hqdefault.jpg`
  const titleLabel = mode === 'video' ? 'YOUTUBE VIDEO' : 'YOUTUBE AUDIO'
  const lines = [
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    ` ✦ \`\`\`${titleLabel}\`\`\``,
    ``,
    `> ⊹ *Título:* ${video.title || 'Sin título'}`,
    `> ⊹ *Canal:* ${video.author || 'Desconocido'}`,
    `> ⊹ *Tiempo:* ${video.duration || 'N/A'}`,
    `> ⊹ *Vistas:* ${formatViews(video.views)}`,
    ...(quality ? [`> ⊹ *Calidad:* ${quality}`] : []),
    `> ⊹ *Tamaño:* ${sizeMB} MB`,
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
  ]
  const content = {
    text: lines.join('\n'),
    footer: global.wm || global.botname || 'IKAIBOT-MD By Liu',
    buttons: [
      {
        name: 'cta_url',
        params: {
          display_text: 'Únete al grupo',
          url: 'https://chat.whatsapp.com/CaHM4x2m0hhEwbQRWUyEAu',
          merchant_url: 'https://chat.whatsapp.com/CaHM4x2m0hhEwbQRWUyEAu',
          icon: 'REVIEW',
        },
      },
      {
        name: 'cta_url',
        params: {
          display_text: 'Ver en YouTube',
          url: video.url || `https://youtu.be/${video.id}`,
          merchant_url: video.url || `https://youtu.be/${video.id}`,
        },
      },
    ],
    image: { url: thumbUrl },
  }

  try {
    return await conn.sendButtons(m.chat, content, m)
  } catch (e) {
    console.warn(`[yt-panel] Error enviando panel ${mode}:`, e?.message || e)
    if (isRateOverlimitError(e)) throw e
    return m.reply(buildYoutubeCaption(video, { mode, sizeMB, quality }))
  }
}

export function buildYoutubeCaption(video, extra = {}) {
  const title = String(video.title || 'Sin título').trim()
  const author = String(video.author || 'Desconocido').trim()
  const duration = String(video.duration || 'N/A').trim()
  const views = formatViews(video.views)
  const size = extra.sizeMB ? `${extra.sizeMB} MB` : 'N/A'
  const label = extra.mode === 'video' ? 'YOUTUBE VIDEO' : 'YOUTUBE AUDIO'

  return [
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    ``,
    ` ✦ \`\`\`${label}\`\`\``,
    ``,
    `> ⊹ *Título:* ${title}`,
    `> ⊹ *Canal:* ${author}`,
    `> ⊹ *Tiempo:* ${duration}`,
    `> ⊹ *Vistas:* ${views}`,
    `> ⊹ *Tamaño:* ${size}`,
    ``,
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
  ].join('\n')
}

const THUMB_MAX_BYTES = 14 * 1024

/**
 * Comprime cualquier buffer de imagen (JPEG/PNG/WebP) a un JPEG compacto (<= 14 KB)
 * compatible con la previsualización inline (`jpegThumbnail`) de WhatsApp Android/iOS.
 */
export async function compressThumbnailBufferToBase64(buff, maxBytes = THUMB_MAX_BYTES) {
  if (!buff || buff.length < 32) return undefined
  try {
    const sharp = (await import('sharp')).default
    const passes = [
      { width: 160, quality: 55 },
      { width: 120, quality: 45 },
      { width: 96, quality: 40 },
    ]
    let lastOut = null
    for (const { width, quality } of passes) {
      const out = await sharp(buff)
        .resize({ width, withoutEnlargement: true })
        .jpeg({ quality })
        .toBuffer()
      lastOut = out
      if (out.length <= maxBytes) break
    }
    return lastOut && lastOut.length > 64 ? lastOut.toString('base64') : undefined
  } catch {
    return undefined
  }
}

export async function fetchThumbnailFromUrlBase64(thumbUrl, fallbackUrl = null) {
  const candidates = [thumbUrl, fallbackUrl].filter(Boolean)
  if (!candidates.length) return undefined
  const fetchMod = (await import('node-fetch')).default
  for (const url of candidates) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 8000)
    if (timer.unref) timer.unref()
    try {
      const res = await fetchMod(url, {
        headers: { 'User-Agent': SCRAPER_UA },
        signal: controller.signal,
      })
      if (!res.ok) continue
      const buff = Buffer.from(await res.arrayBuffer())
      const b64 = await compressThumbnailBufferToBase64(buff)
      if (b64) return b64
    } catch {
      // continuar con fallbackUrl si existe
    } finally {
      clearTimeout(timer)
    }
  }
  return undefined
}

export async function fetchYoutubeThumbnailBase64(videoId) {
  if (!videoId) return undefined
  // mqdefault.jpg (320x180) es 16:9 nativo sin franjas negras; hqdefault.jpg queda como respaldo
  return fetchThumbnailFromUrlBase64(
    `https://i.ytimg.com/vi/${videoId}/mqdefault.jpg`,
    `https://i.ytimg.com/vi/${videoId}/hqdefault.jpg`
  )
}
