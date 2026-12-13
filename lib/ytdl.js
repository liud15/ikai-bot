/**
 * lib/ytdl.js — Motor de descargas de YouTube para IKAI Bot
 *
 * Fast Race (scrapers propios + conectores activos en paralelo):
 *   1. EtaCloud / y2mate.gs (scraper propio con clave dinámica)
 *   2. cnv.cx v2            (scraper propio via iframe.y2meta-uk.com)
 *   3. yt-dl-v3             (app.raylais.cc.cd con x-api-key)
 *   4. InnerTube Direct     (ANDROID / IOS / ANDROID_VR + mux ffmpeg)
 *   5. VidsSave             (AES-CBC + SSE + fallback multi-calidad)
 *   6. Loader.to            (SaveNow CDN con fail-fast)
 *
 * Cadena secundaria:
 *   clipto.com → youtubei.js → yt-dlp → youtube-dl-exec → @distube/ytdl-core
 */

import axios from 'axios'
import fs from 'node:fs'
import fsPromises from 'node:fs/promises'
import path from 'node:path'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'

import { vidssaveScraper } from './vidssave.js'
import { loadertoScraper } from './loaderto.js'
import { tmpPathFor } from './tmp.js'
import {
  SCRAPER_UA,
  extractYoutubeId,
  toYoutubeUrl,
  isYoutubeUrl,
  normalizeVideoQuality,
  getFfmpegBin,
  runFfmpegArgs,
  safeHttpFetch,
  writeChunkStreamToDisk,
  validateMediaBuffer,
  fetchBufferWithHeaders,
  downloadByEtaCloud,
  downloadByCnvCx,
  downloadByNotube,
  downloadByClipto,
  downloadByYtDlV3,
  downloadByInnerTubeDirect,
  searchInnerTube,
  searchMp3Juice,
  transcodeAudioFile,
  ensureMp3File,
  transcodeAudioBufferToMp3,
  muxVideoAudioBuffers,
  muxVideoAudioFiles,
  resolveMediaReturn,
} from './yt-scrapers.js'
import {
  tryAll,
  runSecondaryWeightedPool,
  sanitizeFileName,
  formatDurationSeconds,
  formatViews,
  searchYouTube,
  searchYoutubeList,
  resolveYoutubeInfo,
  downloadYouTubeFast,
  downloadYouTubeWithFallback,
  downloadYouTubeToFile,
  getYtMemoryBudget,
  getYtWrrMetrics,
  buildYoutubeCaption,
  compressThumbnailBufferToBase64,
  fetchThumbnailFromUrlBase64,
  fetchYoutubeThumbnailBase64,
} from './yt-engine.js'

export { vidssaveScraper } from './vidssave.js'
export { loadertoScraper } from './loaderto.js'
export {
  extractYoutubeId,
  toYoutubeUrl,
  isYoutubeUrl,
  validateMediaBuffer,
  downloadByEtaCloud,
  downloadByCnvCx,
  downloadByNotube,
  downloadByClipto,
  downloadByYtDlV3,
  downloadByInnerTubeDirect,
  searchInnerTube,
  searchMp3Juice,
  transcodeAudioFile,
  ensureMp3File,
  tryAll,
  runSecondaryWeightedPool,
  sanitizeFileName,
  formatDurationSeconds,
  formatViews,
  searchYouTube,
  searchYoutubeList,
  resolveYoutubeInfo,
  downloadYouTubeFast,
  downloadYouTubeWithFallback,
  downloadYouTubeToFile,
  getYtMemoryBudget,
  getYtWrrMetrics,
  buildYoutubeCaption,
  compressThumbnailBufferToBase64,
  fetchThumbnailFromUrlBase64,
  fetchYoutubeThumbnailBase64,
}
export const getFfmpegPath = getFfmpegBin

// ─── Constantes ───────────────────────────────────────────────────────────────

const USER_AGENT = SCRAPER_UA
const DEFAULT_TIMEOUT = 120_000

/**
 * Busca video usando yt-search (biblioteca npm) como método alternativo.
 */
export async function searchYtSearch(query) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Búsqueda vacía')
  if (isYoutubeUrl(text)) return { url: text, title: null, thumbnail: null }
  const mod = await import('yt-search')
  const ytSearch = mod.default || mod
  const found = await ytSearch(text)
  const video = found?.videos?.[0]
  if (!video?.url) throw new Error('yt-search: sin resultados')
  return {
    url: video.url,
    title: video.title || null,
    thumbnail: video.thumbnail || null,
    duration: video.timestamp || null,
    views: video.views || 0,
    ago: video.ago || 'N/A',
    author: video.author?.name || 'Desconocido',
    id: video.videoId || extractYoutubeId(video.url),
  }
}

/**
 * Busca video usando DVYER API como método alternativo.
 */
export async function searchDvyer(query) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Búsqueda vacía')
  if (isYoutubeUrl(text)) return { url: text, title: null, thumbnail: null }
  
  const results = await dvyerGet('/ytsearch', { q: text })
  if (!results || !results.length) throw new Error('DVYER search: sin resultados')
  
  const video = results[0]
  if (!video?.url) throw new Error('DVYER search: sin URL de video')
  
  let duration = 'N/A'
  if (video.duration_seconds) {
    const secs = Number(video.duration_seconds)
    const h = Math.floor(secs / 3600)
    const m = Math.floor((secs % 3600) / 60)
    const s = secs % 60
    duration = h > 0 ? `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}` : `${m}:${s.toString().padStart(2, '0')}`
  }

  return {
    url: video.url,
    title: video.title || null,
    thumbnail: video.thumbnail || video.image || null,
    duration,
    views: video.views || 0,
    ago: video.upload_date || video.ago || 'N/A',
    author: video.channel || video.author?.name || video.author || 'Desconocido',
    id: video.video_id || video.videoId || extractYoutubeId(video.url),
  }
}

/**
 * Obtiene la API Key activa para EvoGB.
 */
export function getEvogbKey() {
  return (process.env.EVOGB_KEY || global.evogbKey || global.evogb || '').trim()
}

/**
 * Busca video usando EVOGB API como método principal/alternativo.
 */
export async function searchEvogb(query) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Búsqueda vacía')
  if (isYoutubeUrl(text)) return { url: text, title: null, thumbnail: null }
  
  const results = await evogbGet('/search/yt', { query: text })
  if (!results || !results.length) throw new Error('EVOGB search: sin resultados')
  
  const video = results[0]
  if (!video?.url) throw new Error('EVOGB search: sin URL de video')
  
  return {
    url: video.url,
    title: video.title || null,
    thumbnail: video.banner || video.thumbnail || video.image || null,
    duration: video.duration || video.timestamp || null,
    views: video.views || 0,
    ago: video.uploaded || video.ago || 'N/A',
    author: video.autor || video.author || 'Desconocido',
    id: extractYoutubeId(video.url),
  }
}

/**
 * Busca múltiples videos usando EVOGB API y devuelve la lista completa mapeada.
 */
export async function searchEvogbList(query) {
  return searchYoutubeList(query, 10)
}

// ─── EVOGB API ────────────────────────────────────────────────────────────────

const EVOGB_BASE = 'https://api.evogb.org'
const EVOGB_TIMEOUT = 45_000

async function evogbGet(endpoint, params = {}) {
  const primaryKey = getEvogbKey()
  const candidateKeys = [primaryKey].filter((k, i, a) => k && a.indexOf(k) === i)
  if (!candidateKeys.length) throw new Error('EVOGB API key no configurada')

  let lastError = null

  for (const currentKey of candidateKeys) {
    const url = new URL(`${EVOGB_BASE}${endpoint}`)
    for (const [k, v] of Object.entries(params)) {
      if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
    }
    url.searchParams.set('key', currentKey)
    url.searchParams.set('apikey', currentKey)

    const c = new AbortController()
    const t = setTimeout(() => c.abort(), EVOGB_TIMEOUT)
    t.unref?.()

    try {
      const res = await fetch(url.toString(), {
        headers: {
          accept: 'application/json, */*',
          authorization: `Bearer ${currentKey}`,
          'x-api-key': currentKey
        },
        signal: c.signal,
      })

      if (!res.ok) {
        if (res.status === 401 && candidateKeys.length > 1) {
          lastError = new Error(`EVOGB HTTP 401 con key ${currentKey}`)
          continue
        }
        throw new Error(`EVOGB HTTP ${res.status}`)
      }

      const json = await res.json()

      if (json && typeof json === 'object') {
        if (json.ok === false || json.success === false || json.status === false) {
          if ((json.code === 401 || /key/i.test(json.message || '')) && candidateKeys.length > 1) {
            lastError = new Error(String(json.error || json.message || 'EVOGB error de clave'))
            continue
          }
          throw new Error(String(json.error || json.message || 'EVOGB error'))
        }

        return json.data ?? json.result ?? json.results ?? json.response ?? json
      }

      return json
    } catch (error) {
      if (error?.name === 'AbortError' || error?.code === 'ABORT_ERR') {
        throw new Error(
          `EVOGB agotó el tiempo de espera (${EVOGB_TIMEOUT / 1000}s).`,
          { cause: error }
        )
      }
      lastError = error
    } finally {
      clearTimeout(t)
    }
  }

  throw lastError || new Error('EVOGB no pudo completar la solicitud')
}

/**
 * Descarga audio de YouTube usando EVOGB.
 */
export async function downloadByEvogbAudio(videoUrl) {
  const data = await evogbGet('/dl/ytmp3', { url: videoUrl })
  const dlUrl = data?.dl || data?.download?.url || data?.download || data?.link || (data?.url && !isYoutubeUrl(data.url) ? data.url : null)
  if (!dlUrl) throw new Error('EVOGB audio: sin URL de descarga')
  const buf = await fetchBuffer(dlUrl)
  return { buffer: buf, mime: 'audio/mpeg', ext: '.mp3', source: 'evogb' }
}

/**
 * Descarga video de YouTube usando EVOGB.
 */
export async function downloadByEvogbVideo(videoUrl, quality = '480') {
  const data = await evogbGet('/dl/ytmp4', { url: videoUrl, quality })
  const dlUrl = data?.dl || data?.download?.url || data?.download || data?.link || (data?.url && !isYoutubeUrl(data.url) ? data.url : null)
  if (!dlUrl) throw new Error('EVOGB video: sin URL de descarga')
  const buf = await fetchBuffer(dlUrl)
  return { buffer: buf, mime: 'video/mp4', ext: '.mp4', source: 'evogb' }
}

// ─── DVYER API ────────────────────────────────────────────────────────────────

const DVYER_BASE = 'https://dv-yer-api.online'
const getDvyerKey = () => (global.dvyerKey || process.env.DVYER_API_KEY || '').trim()
const DVYER_TIMEOUT = 45_000

async function dvyerGet(endpoint, params = {}) {
  const dvyerKey = getDvyerKey()
  if (!dvyerKey) throw new Error('DVYER API key no configurada')
  const url = new URL(`${DVYER_BASE}${endpoint}`)
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') url.searchParams.set(k, String(v))
  }
  url.searchParams.set('apikey', dvyerKey)
  url.searchParams.set('key', dvyerKey)

  const c = new AbortController()
  const t = setTimeout(() => c.abort(), DVYER_TIMEOUT)
  t.unref?.()

  try {
    const res = await fetch(url.toString(), {
      headers: { accept: 'application/json, */*', authorization: `Bearer ${dvyerKey}`, 'x-api-key': dvyerKey, apikey: dvyerKey },
      signal: c.signal,
    })

    if (!res.ok) throw new Error(`DVYER HTTP ${res.status}`)

    const json = await res.json()

    if (json && typeof json === 'object') {
      if (json.ok === false || json.success === false) {
        throw new Error(String(json.error || json.message || 'DVYER error'))
      }

      return json.data ?? json.result ?? json.results ?? json.response ?? json
    }

    return json
  } catch (error) {
    if (
      error?.name === 'AbortError' ||
      error?.code === 'ABORT_ERR'
    ) {
      throw new Error(
        `DVYER agotó el tiempo de espera (${DVYER_TIMEOUT / 1000}s).`,
        { cause: error }
      )
    }

    throw error
  } finally {
    clearTimeout(t)
  }
}

async function downloadByDvyerAudio(videoUrl) {
  const data = await dvyerGet('/ytmp3', { url: videoUrl })
  const dlUrl = data?.download || data?.url || data?.link || data?.dl
  if (!dlUrl) throw new Error('DVYER audio: sin URL')
  const buf = await fetchBuffer(dlUrl)
  return { buffer: buf, mime: 'audio/mpeg', ext: '.mp3', source: 'dvyer' }
}

async function downloadByDvyerVideo(videoUrl, quality = '720') {
  const data = await dvyerGet('/ytmp4', { url: videoUrl, quality })
  const dlUrl = data?.download || data?.url || data?.link || data?.dl
  if (!dlUrl) throw new Error('DVYER video: sin URL')
  const buf = await fetchBuffer(dlUrl)
  return { buffer: buf, mime: 'video/mp4', ext: '.mp4', source: 'dvyer' }
}

// ─── Mancos API (SkyUltraPlus) ────────────────────────────────────────────────

const getMancosKey = () => (global.mancosKey || process.env.MANCOS_API_KEY || '').trim()
const MANCOS_BASE = 'https://mancos-api.skyultraweb.com'

export async function downloadByMancosVideo(videoUrl, quality = '360') {
  const mancosKey = getMancosKey()
  if (!mancosKey) throw new Error('Mancos API key no configurada')
  const url = toYoutubeUrl(videoUrl)
  if (!url) throw new Error('Mancos API: URL de YouTube inválida')

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 35_000)
  timer.unref?.()

  try {
    const res = await fetch(`${MANCOS_BASE}/youtube-mp4`, {
      method: 'POST',
      headers: {
        apikey: mancosKey,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({
        url,
        quality: String(quality).replace('p', ''),
      }),
      signal: controller.signal,
    })

    if (!res.ok) throw new Error(`Mancos API: HTTP ${res.status}`)
    const data = await res.json()
    if (!data?.status) {
      throw new Error(data?.message || 'Mancos API devolvió status false')
    }

    const dlUrl = data?.result?.media || data?.result?.url || data?.result?.download
    if (!dlUrl || typeof dlUrl !== 'string' || !dlUrl.startsWith('http')) {
      throw new Error('Mancos API no devolvió una URL directa de video (media)')
    }

    const buf = await fetchBuffer(dlUrl)
    validateMediaBuffer(buf, 'video')
    return {
      buffer: buf,
      mime: 'video/mp4',
      ext: '.mp4',
      source: 'mancos-api',
      title: data?.result?.title,
      thumbnail: data?.result?.thumbnail || data?.result?.cover,
    }
  } catch (err) {
    if (err?.name === 'AbortError') {
      throw new Error('Mancos API agotó el tiempo de espera (35s)')
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

// ─── OrbitX Space API (api.orbitxspace.com) ──────────────────────────────────

const ORBITX_BASE = 'https://api.orbitxspace.com'
const ORBITX_TIMEOUT = 45_000

export function getOrbitxKey() {
  return (process.env.ORBITX_API_KEY || global.orbitxKey || global.orbitx || '').trim()
}

/**
 * Descarga de YouTube (audio o video) usando OrbitX Space API.
 * Endpoint: POST https://api.orbitxspace.com/youtube
 * Parámetros: url (string), type ('audio' | 'video'), quality (opcional)
 */
export async function downloadByOrbitx(videoUrl, mode = 'audio', quality = undefined) {
  const url = toYoutubeUrl(videoUrl)
  if (!url) throw new Error('OrbitX: URL de YouTube inválida')

  const apiKey = getOrbitxKey()
  if (!apiKey) throw new Error('OrbitX API key no configurada')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), ORBITX_TIMEOUT)
  if (timer.unref) timer.unref()

  const payload = {
    url,
    type: mode === 'audio' ? 'audio' : 'video',
  }
  if (quality && quality !== 'default') {
    payload.quality = String(quality).replace('p', '')
  }

  try {
    const res = await fetch(`${ORBITX_BASE}/youtube`, {
      method: 'POST',
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify(payload),
      signal: controller.signal,
    })

    if (!res.ok) throw new Error(`OrbitX HTTP ${res.status}`)

    const data = await res.json()
    if (!data || data.status === false) {
      throw new Error(data?.message || 'OrbitX devolvió status false')
    }

    // Buscar enlace directo de descarga en data.result
    let dlUrl =
      data?.result?.media ||
      data?.result?.download ||
      data?.result?.url ||
      data?.result?.link ||
      data?.media ||
      data?.download ||
      data?.url

    // Si data.result trae opciones de audio/video con url directa
    if (!dlUrl && data?.result?.options) {
      const optionsList = mode === 'audio' ? data.result.options.audio : data.result.options.video
      if (Array.isArray(optionsList) && optionsList.length > 0) {
        const qStr = quality ? String(quality).replace('p', '') : null
        const match = qStr
          ? optionsList.find(o => o?.url && (o?.format === qStr || o?.quality === qStr || String(o?.formatStr || '').includes(qStr)))
          : null
        const candidate = match || optionsList.find(o => o?.url)
        if (candidate?.url) dlUrl = candidate.url
      }
    }

    if (!dlUrl || typeof dlUrl !== 'string' || !dlUrl.startsWith('http')) {
      throw new Error('OrbitX no devolvió una URL directa de descarga (media)')
    }

    const buf = await fetchBuffer(dlUrl)
    validateMediaBuffer(buf, mode)

    const isAudio = mode === 'audio'
    return {
      buffer: buf,
      mime: isAudio ? 'audio/mpeg' : 'video/mp4',
      ext: isAudio ? '.mp3' : '.mp4',
      source: 'orbitx',
      title: data?.result?.title,
      thumbnail: data?.result?.cover || data?.result?.thumbnail,
      quality: data?.result?.quality || quality,
    }
  } catch (err) {
    if (err?.name === 'AbortError' || err?.code === 'ABORT_ERR') {
      throw new Error(`OrbitX agotó el tiempo de espera (${ORBITX_TIMEOUT / 1000}s)`)
    }
    throw err
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Descarga audio (MP3) de YouTube usando OrbitX Space API.
 */
export async function downloadByOrbitxAudio(videoUrl, quality = 'mp3') {
  return downloadByOrbitx(videoUrl, 'audio', quality)
}

/**
 * Descarga video (MP4) de YouTube usando OrbitX Space API.
 */
export async function downloadByOrbitxVideo(videoUrl, quality = '720') {
  return downloadByOrbitx(videoUrl, 'video', quality)
}

/**
 * Busca videos usando OrbitX Space API (search/youtube).
 */
export async function searchOrbitx(query) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Búsqueda vacía')
  if (isYoutubeUrl(text)) return { url: text, title: null, thumbnail: null }

  const apiKey = getOrbitxKey()
  if (!apiKey) throw new Error('OrbitX API key no configurada')
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20_000)
  if (timer.unref) timer.unref()

  try {
    const res = await fetch(`${ORBITX_BASE}/search/youtube`, {
      method: 'POST',
      headers: {
        apikey: apiKey,
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
        'User-Agent': USER_AGENT,
      },
      body: JSON.stringify({ q: text }),
      signal: controller.signal,
    })

    if (!res.ok) throw new Error(`OrbitX search HTTP ${res.status}`)
    const data = await res.json()
    if (!data?.status || !data?.result) throw new Error(data?.message || 'Sin resultados en OrbitX')

    const items = data.result.items || data.result.results || (Array.isArray(data.result) ? data.result : [])
    if (!items.length) throw new Error('OrbitX search: sin resultados')

    const first = items[0]
    const vUrl = first.url || (first.video_id ? `https://www.youtube.com/watch?v=${first.video_id}` : null)
    if (!vUrl) throw new Error('OrbitX search: sin URL')

    return {
      url: vUrl,
      title: first.title || null,
      thumbnail: first.thumbnail || (first.video_id ? `https://i.ytimg.com/vi/${first.video_id}/hqdefault.jpg` : null),
      duration: first.duration || null,
      views: first.views || 0,
      ago: first.ago || first.uploaded || 'N/A',
      author: typeof first.author === 'object' ? (first.author?.name || 'Desconocido') : (first.author || 'Desconocido'),
      id: first.video_id || extractYoutubeId(vUrl),
    }
  } finally {
    clearTimeout(timer)
  }
}

// ─── cnv.cx / clipto.com ──────────────────────────────────────────────────────

async function downloadByCnv(videoUrl, mode = 'audio', quality = '720') {
  return downloadByCnvCx(videoUrl, mode, quality)
}

// ─── clipto.com (implementado en lib/yt-scrapers.js y re-exportado) ────────────

// ─── VidsSave (es.vidssave.com) ────────────────────────────────────────────────

export async function downloadByVidsSave(videoUrl, mode = 'audio', quality = '720', options = {}) {
  if (mode === 'audio') {
    return vidssaveScraper.downloadAudio(videoUrl, options)
  }
  return vidssaveScraper.downloadVideo(videoUrl, quality, options)
}

// ─── Loader.to / SaveNow CDN ──────────────────────────────────────────────────

export async function downloadByLoaderTo(videoUrl, mode = 'audio', quality = '720', options = {}) {
  if (mode === 'audio') {
    return loadertoScraper.downloadAudio(videoUrl, options)
  }
  return loadertoScraper.downloadVideo(videoUrl, quality, options)
}

// ─── @distube/ytdl-core (v5+) ─────────────────────────────────────────────────

let ytdlCoreInstancePromise = null

async function getYtdlClient() {
  if (ytdlCoreInstancePromise) return ytdlCoreInstancePromise
  ytdlCoreInstancePromise = (async () => {
    const mod = await import('@distube/ytdl-core')
    const { Ytdl, chooseFormat, Quality, parseVideoId } = mod
    if (typeof Ytdl !== 'function') {
      throw new Error('ytdl-core: export Ytdl no disponible')
    }
    // Uses undici directly so settings.js's global.fetch (node-fetch) does not break Web Streams.
    const client = new Ytdl({
      fetch: safeHttpFetch,
      timeoutMs: 25_000,
    })
    return { client, chooseFormat, Quality, parseVideoId }
  })().catch((err) => {
    ytdlCoreInstancePromise = null
    throw err
  })
  return ytdlCoreInstancePromise
}

async function downloadYtdlFormatToDisk(client, info, format, { ext = '.tmp', mode = 'raw', maxBytes = 100 * 1024 * 1024, estimatedMB = 25, signal = null } = {}) {
  if (signal?.aborted) {
    throw new Error('Descarga cancelada')
  }
  const stream = client.download(info, {
    format,
    highWaterMark: 1 << 20,
    ...(signal ? { signal } : {}),
  })
  const outPath = tmpPathFor(estimatedMB, `ytdlcore_${Date.now()}_${randomUUID().slice(0, 6)}${ext.startsWith('.') ? ext : `.${ext}`}`)
  return await writeChunkStreamToDisk(stream, outPath, {
    maxBytes,
    mode,
    onAbort: () => {
      try { stream.destroy() } catch {}
    },
  })
}

export async function downloadByYtdlCoreAudio(videoUrl, { signal = null, returnPathOnly = false } = {}) {
  const { client, chooseFormat, Quality, parseVideoId } = await getYtdlClient()
  const videoId = parseVideoId?.(videoUrl) || extractYoutubeId(videoUrl)
  if (!videoId) throw new Error('ytdl-core: URL inválida')

  const info = await client.getInfo(videoId, signal ? { signal } : {})
  if (info?.videoDetails?.isLive) {
    throw new Error('ytdl-core: transmisiones en vivo no soportadas')
  }

  const format = chooseFormat(info.formats || [], {
    quality: Quality.HighestAudio,
    filter: [
      { hasAudio: true, hasVideo: false, container: 'mp4', isLive: false },
      { hasAudio: true, hasVideo: false, isLive: false },
      { hasAudio: true, isLive: false },
    ],
  })

  const rawExt = format.container === 'webm' ? '.webm' : '.m4a'
  const rawDl = await downloadYtdlFormatToDisk(client, info, format, {
    ext: rawExt,
    mode: 'audio',
    maxBytes: 75 * 1024 * 1024,
    estimatedMB: 8,
    signal,
  })

  let rawFile = rawDl.filePath
  const title = info?.videoDetails?.title || ''
  try {
    const mp3Out = tmpPathFor(8, `ytdlcore_${Date.now()}_${randomUUID().slice(0, 6)}.mp3`)
    try {
      await transcodeAudioFile(rawFile, mp3Out, 'mp3')
      return await resolveMediaReturn(mp3Out, {
        returnPathOnly,
        mime: 'audio/mpeg',
        ext: '.mp3',
        source: '@distube/ytdl-core',
        title,
      })
    } catch (transErr) {
      await fsPromises.unlink(mp3Out).catch(() => {})
      if (signal?.aborted) throw transErr
      const keepPath = rawFile
      rawFile = null
      return await resolveMediaReturn(keepPath, {
        returnPathOnly,
        mime: rawExt === '.webm' ? 'audio/webm' : 'audio/mp4',
        ext: rawExt,
        source: '@distube/ytdl-core',
        title,
      })
    }
  } finally {
    if (rawFile) await fsPromises.unlink(rawFile).catch(() => {})
  }
}

export async function downloadByYtdlCoreVideo(videoUrl, quality = '720', { signal = null, returnPathOnly = false } = {}) {
  const { client, chooseFormat, Quality, parseVideoId } = await getYtdlClient()
  const videoId = parseVideoId?.(videoUrl) || extractYoutubeId(videoUrl)
  if (!videoId) throw new Error('ytdl-core: URL inválida')

  const info = await client.getInfo(videoId, signal ? { signal } : {})
  if (info?.videoDetails?.isLive) {
    throw new Error('ytdl-core: transmisiones en vivo no soportadas')
  }

  const targetH = parseInt(normalizeVideoQuality(quality), 10) || 720
  const maxStreamBytes = 95 * 1024 * 1024
  const formats = (info?.formats || []).filter((f) => f && !f.isDrm && !f.isOtf && !f.isHLS && !f.isLive)
  const title = info?.videoDetails?.title || ''

  const progPick = formats
    .filter((f) => f.hasVideo && f.hasAudio && f.container === 'mp4')
    .sort((a, b) => {
      const ah = Number(a.height || 0), bh = Number(b.height || 0)
      const aS = ah <= targetH ? ah + 10000 : 10000 - ah
      const bS = bh <= targetH ? bh + 10000 : 10000 - bh
      return bS - aS
    })[0]
  const progH = Number(progPick?.height || 0)

  if (progPick && progH >= targetH) {
    try {
      const dl = await downloadYtdlFormatToDisk(client, info, progPick, {
        ext: '.mp4',
        mode: 'video',
        maxBytes: 120 * 1024 * 1024,
        estimatedMB: 35,
        signal,
      })
      return await resolveMediaReturn(dl.filePath, {
        returnPathOnly,
        mime: 'video/mp4',
        ext: '.mp4',
        source: '@distube/ytdl-core',
        title,
        quality: progH ? `${progH}p` : undefined,
      })
    } catch (err) {
      if (signal?.aborted) throw err
    }
  }

  const avcVideos = formats.filter((f) => {
    const codec = String(f.videoCodec || f.codecs || '')
    const h = Number(f.height || 0)
    const cl = Number(f.contentLength || 0)
    return f.hasVideo && !f.hasAudio && f.container === 'mp4' && /^avc1/i.test(codec) && h > 0 && (!cl || cl < maxStreamBytes)
  })

  const videoPick =
    avcVideos
      .filter((f) => Number(f.height || 0) <= targetH)
      .sort((a, b) => Number(b.height || 0) - Number(a.height || 0) || Number(b.bitrate || 0) - Number(a.bitrate || 0))[0] ||
    avcVideos.sort((a, b) => Number(a.height || 0) - Number(b.height || 0))[0]

  let audioPick = null
  try {
    audioPick = chooseFormat(formats, {
      quality: Quality.HighestAudio,
      filter: [
        { hasAudio: true, hasVideo: false, container: 'mp4' },
        { hasAudio: true, hasVideo: false },
      ],
    })
  } catch {}

  if (videoPick && audioPick) {
    let vPath = null
    let aPath = null
    const aExt = audioPick.container === 'webm' ? '.webm' : '.m4a'
    try {
      const [vDl, aDl] = await Promise.all([
        downloadYtdlFormatToDisk(client, info, videoPick, {
          ext: '.mp4',
          mode: 'video',
          maxBytes: maxStreamBytes,
          estimatedMB: 45,
          signal,
        }),
        downloadYtdlFormatToDisk(client, info, audioPick, {
          ext: aExt,
          mode: 'audio',
          maxBytes: 45 * 1024 * 1024,
          estimatedMB: 8,
          signal,
        }),
      ])
      vPath = vDl.filePath
      aPath = aDl.filePath

      let muxedPath = null
      if (aExt === '.m4a') {
        muxedPath = await muxVideoAudioFiles(vPath, aPath)
      } else {
        muxedPath = tmpPathFor(60, `ytdlcore-mux-${Date.now()}_${randomUUID().slice(0, 6)}.mp4`)
        await fsPromises.mkdir(path.dirname(muxedPath), { recursive: true })
        try {
          await runFfmpegArgs(
            ['-y', '-i', vPath, '-i', aPath, '-c:v', 'copy', '-c:a', 'aac', '-b:a', '128k', '-movflags', '+faststart', muxedPath],
            120_000
          )
        } catch (muxErr) {
          await fsPromises.unlink(muxedPath).catch(() => {})
          throw muxErr
        }
      }

      return await resolveMediaReturn(muxedPath, {
        returnPathOnly,
        mime: 'video/mp4',
        ext: '.mp4',
        source: '@distube/ytdl-core',
        title,
        quality: videoPick.height ? `${videoPick.height}p` : undefined,
      })
    } catch (err) {
      if (signal?.aborted || !progPick) throw err
    } finally {
      if (vPath) await fsPromises.unlink(vPath).catch(() => {})
      if (aPath) await fsPromises.unlink(aPath).catch(() => {})
    }
  }

  if (!progPick) throw new Error('ytdl-core: sin formato MP4 compatible')

  const dl = await downloadYtdlFormatToDisk(client, info, progPick, {
    ext: '.mp4',
    mode: 'video',
    maxBytes: 120 * 1024 * 1024,
    estimatedMB: 35,
    signal,
  })
  return await resolveMediaReturn(dl.filePath, {
    returnPathOnly,
    mime: 'video/mp4',
    ext: '.mp4',
    source: '@distube/ytdl-core',
    title,
    quality: progH ? `${progH}p` : undefined,
  })
}

// ─── play-dl ─────────────────────────────────────────────────────────────────

async function getPlayDl() {
  const mod = await import('play-dl')
  return mod.default || mod
}

async function downloadByPlayDlAudio(videoUrl) {
  const play = await getPlayDl()
  const streamData = await play.stream(videoUrl, { quality: 2 }) // 2 = audio
  const stream = streamData.stream
  const chunks = []
  
  return new Promise((resolve, reject) => {
    let timer = null
    const resetTimer = () => {
      clearTimeout(timer)
      timer = setTimeout(() => { stream.destroy(new Error('play-dl: stream congelado (10s sin datos)')) }, 10_000)
    }
    resetTimer()

    stream.on('data', c => {
      chunks.push(Buffer.isBuffer(c) ? c : Buffer.from(c))
      resetTimer()
    })
    
    stream.on('error', e => { clearTimeout(timer); reject(e) })
    stream.on('end', () => {
      clearTimeout(timer)
      const buffer = Buffer.concat(chunks)
      if (buffer.length < 5000) return reject(new Error('play-dl: audio muy pequeño'))
      resolve({ buffer, mime: 'audio/mp4', ext: '.m4a', source: 'play-dl' })
    })
  })
}

// ─── youtube-dl-exec ─────────────────────────────────────────────────────────

async function getYoutubeDlExec() {
  const mod = await import('youtube-dl-exec')
  return mod.default || mod
}

async function downloadByYoutubeDlExec(videoUrl, mode = 'audio') {
  const youtubedl = await getYoutubeDlExec()
  const dir = path.join(tmpdir(), `ikai-ytdl-exec-${Date.now()}-${randomUUID()}`)
  await fsPromises.mkdir(dir, { recursive: true })
  const output = path.join(dir, '%(title).90B.%(ext)s')

  const args = {
    noWarnings: true,
    noCheckCertificates: true,
    userAgent: USER_AGENT,
    extractorArgs: 'youtube:player_client=android,ios,mweb',
    forceOverwrites: true,
    noPart: true,
    retries: 3,
    fragmentRetries: 3,
    output: output
  }

  if (mode === 'audio') {
    args.extractAudio = true
    args.audioFormat = 'mp3'
    args.audioQuality = '128K'
  } else {
    args.format = 'bestvideo[height<=480][ext=mp4]+bestaudio[ext=m4a]/best[height<=480][ext=mp4]/best[height<=480]'
    args.mergeOutputFormat = 'mp4'
  }

  try {
    await youtubedl(videoUrl, args)
    const files = await fsPromises.readdir(dir)
    const file = files.find(n => !n.endsWith('.part') && !n.endsWith('.ytdl'))
    if (!file) throw new Error('youtube-dl-exec no generó archivo')
    const buffer = await fsPromises.readFile(path.join(dir, file))
    const ext = path.extname(file) || (mode === 'audio' ? '.mp3' : '.mp4')
    return { buffer, mime: mode === 'audio' ? 'audio/mpeg' : 'video/mp4', ext, source: 'youtube-dl-exec' }
  } finally {
    await fsPromises.rm(dir, { force: true, recursive: true }).catch(() => {})
  }
}

// ─── youtubei.js (InnerTube API) ─────────────────────────────────────────────

const _innertubeClients = new Map()
async function getInnertube(clientTypeKey = 'ANDROID_VR') {
  if (_innertubeClients.has(clientTypeKey)) return _innertubeClients.get(clientTypeKey)
  const { Innertube, ClientType } = await import('youtubei.js')
  const mappedType = ClientType?.[clientTypeKey] || clientTypeKey
  const instance = await Innertube.create({
    client_type: mappedType,
    cache: undefined,
    generate_session_locally: true,
    retrieve_player: false,
  })
  _innertubeClients.set(clientTypeKey, instance)
  return instance
}

async function downloadByYoutubeIAudio(videoUrl) {
  const id = extractYoutubeId(videoUrl)
  if (!id) throw new Error('youtubei: URL inválida')

  let lastErr = null
  for (const clientKey of ['ANDROID_VR', 'IOS', 'ANDROID']) {
    try {
      const yt = await getInnertube(clientKey)
      const info = await yt.getBasicInfo(id)
      const ps = info.playability_status?.status
      if (ps && ps !== 'OK') throw new Error(`youtubei ${clientKey}: ${ps}`)

      const sd = info.streaming_data || {}
      const adaptive = (sd.adaptive_formats || []).filter((f) => f?.url)
      const muxed = (sd.formats || []).filter((f) => f?.url)

      const audioFmt =
        adaptive
          .filter((f) => /^audio\/mp4/i.test(String(f.mime_type || '')))
          .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0] ||
        adaptive
          .filter((f) => /^audio\//i.test(String(f.mime_type || '')) || f.has_audio)
          .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0]

      if (audioFmt?.url) {
        const rawBuf = await fetchBufferWithHeaders(audioFmt.url, { timeoutMs: 60_000 })
        const isWebm = /webm|opus/i.test(String(audioFmt.mime_type || ''))
        try {
          const mp3Buf = await transcodeAudioBufferToMp3(rawBuf, isWebm ? '.webm' : '.m4a')
          validateMediaBuffer(mp3Buf, 'audio')
          return { buffer: mp3Buf, mime: 'audio/mpeg', ext: '.mp3', source: `youtubei-${clientKey.toLowerCase()}` }
        } catch {
          if (!isWebm) {
            validateMediaBuffer(rawBuf, 'audio')
            return { buffer: rawBuf, mime: 'audio/mp4', ext: '.m4a', source: `youtubei-${clientKey.toLowerCase()}` }
          }
        }
      }

      const muxSrc = muxed.find((f) => /video\/mp4/i.test(String(f.mime_type || '')) && (!f.content_length || Number(f.content_length) <= 65 * 1024 * 1024))
      if (!muxSrc?.url) throw new Error(`youtubei ${clientKey}: sin stream de audio con URL directa`)
      const muxBuf = await fetchBufferWithHeaders(muxSrc.url, { timeoutMs: 90_000, maxBytes: 70 * 1024 * 1024 })
      const mp3Buf = await transcodeAudioBufferToMp3(muxBuf, '.mp4')
      validateMediaBuffer(mp3Buf, 'audio')
      return { buffer: mp3Buf, mime: 'audio/mpeg', ext: '.mp3', source: `youtubei-${clientKey.toLowerCase()}` }
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr || new Error('youtubei audio falló')
}

async function downloadByYoutubeIVideo(videoUrl, quality = '720') {
  const id = extractYoutubeId(videoUrl)
  if (!id) throw new Error('youtubei: URL inválida')
  const targetH = parseInt(normalizeVideoQuality(quality), 10) || 720

  let lastErr = null
  for (const clientKey of ['ANDROID_VR', 'IOS', 'ANDROID']) {
    try {
      const yt = await getInnertube(clientKey)
      const info = await yt.getBasicInfo(id)
      const ps = info.playability_status?.status
      if (ps && ps !== 'OK') throw new Error(`youtubei ${clientKey}: ${ps}`)

      const sd = info.streaming_data || {}
      const muxed = (sd.formats || []).filter((f) => f?.url)
      const adaptive = (sd.adaptive_formats || []).filter((f) => f?.url)

      const progPick = muxed
        .filter((f) => /video\/mp4/i.test(String(f.mime_type || '')))
        .sort((a, b) => {
          const ah = Number(a.height || 0), bh = Number(b.height || 0)
          const aScore = ah <= targetH ? ah + 10000 : 10000 - ah
          const bScore = bh <= targetH ? bh + 10000 : 10000 - bh
          return bScore - aScore
        })[0]
      const progH = Number(progPick?.height || 0)

      if (progPick?.url && progH >= targetH) {
        try {
          const buf = await fetchBufferWithHeaders(progPick.url, { timeoutMs: 90_000 })
          validateMediaBuffer(buf, 'video')
          return { buffer: buf, mime: 'video/mp4', ext: '.mp4', source: `youtubei-${clientKey.toLowerCase()}`, quality: `${progH}p` }
        } catch {}
      }

      const audioFmt = adaptive
        .filter((f) => /^audio\/mp4/i.test(String(f.mime_type || '')) && Number(f.content_length || 0) < 40 * 1024 * 1024)
        .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0]
      const avcVideos = adaptive.filter((f) => {
        const mime = String(f.mime_type || '')
        const h = Number(f.height || 0)
        const cl = Number(f.content_length || 0)
        return /video\/mp4/i.test(mime) && /avc1/i.test(mime) && h > 0 && (!cl || cl < 90 * 1024 * 1024)
      })
      const videoFmt =
        avcVideos
          .filter((f) => Number(f.height || 0) <= targetH)
          .sort((a, b) => Number(b.height || 0) - Number(a.height || 0) || Number(b.bitrate || 0) - Number(a.bitrate || 0))[0] ||
        avcVideos.sort((a, b) => Number(a.height || 0) - Number(b.height || 0))[0]

      if (videoFmt?.url && audioFmt?.url) {
        try {
          const [vBuf, aBuf] = await Promise.all([
            fetchBufferWithHeaders(videoFmt.url, { timeoutMs: 30_000, maxBytes: 90 * 1024 * 1024 }),
            fetchBufferWithHeaders(audioFmt.url, { timeoutMs: 25_000, maxBytes: 45 * 1024 * 1024 }),
          ])
          const muxedBuf = await muxVideoAudioBuffers(vBuf, aBuf)
          validateMediaBuffer(muxedBuf, 'video')
          return { buffer: muxedBuf, mime: 'video/mp4', ext: '.mp4', source: `youtubei-${clientKey.toLowerCase()}`, quality: `${videoFmt.height}p` }
        } catch {}
      }

      if (!progPick?.url) throw new Error(`youtubei ${clientKey}: sin formato MP4 con URL directa`)
      const buf = await fetchBufferWithHeaders(progPick.url, { timeoutMs: 120_000 })
      validateMediaBuffer(buf, 'video')
      return { buffer: buf, mime: 'video/mp4', ext: '.mp4', source: `youtubei-${clientKey.toLowerCase()}`, quality: progH ? `${progH}p` : '360p' }
    } catch (err) {
      lastErr = err
    }
  }
  throw lastErr || new Error('youtubei video falló')
}

// ─── yt-dlp (binario) ─────────────────────────────────────────────────────────

function getYtDlpPath() {
  const exe = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp'
  const candidates = [
    process.env.YTDLP_PATH,
    path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin', exe),
    path.join(process.cwd(), 'bin', exe),
    path.join(process.cwd(), exe),
    '/usr/local/bin/yt-dlp', '/usr/bin/yt-dlp', '/bin/yt-dlp',
  ].filter(Boolean)
  for (const f of candidates) {
    try {
      if (f && fs.existsSync(f) && fs.statSync(f).size > 1024) return f
    } catch { }
  }
  return exe
}

function runProcess(command, args, timeoutMs = 180_000) {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    const timer = setTimeout(() => { child.kill('SIGKILL'); reject(new Error(`${command} tardó demasiado.`)) }, timeoutMs)
    child.stderr.on('data', c => { stderr += c.toString() })
    child.on('error', e => { clearTimeout(timer); reject(e) })
    child.on('close', code => {
      clearTimeout(timer)
      if (code === 0) return resolve()
      reject(new Error(stderr || `${command} terminó con código ${code}`))
    })
  })
}

async function downloadByYtDlp(videoUrl, mode = 'audio', { returnPathOnly = false } = {}) {
  const dir = path.join(tmpdir(), `ikai-ytdlp-${Date.now()}-${randomUUID()}`)
  await fsPromises.mkdir(dir, { recursive: true })
  const output = path.join(dir, 'output.%(ext)s')
  const cookies = (() => {
    const f = process.env.YOUTUBE_COOKIES || process.env.YT_COOKIES
    return f && fs.existsSync(f) ? f : null
  })()

  const ffmpeg = getFfmpegPath()
  const hasFfmpeg = Boolean(ffmpeg && (fs.existsSync(ffmpeg) || ffmpeg === 'ffmpeg'))

  const commonArgs = [
    '--no-warnings',
    '--no-check-certificates',
    '--user-agent', USER_AGENT,
    '--force-overwrites',
    '--no-part',
    '--retries', '3',
    '--fragment-retries', '3',
    '--extractor-args', 'youtube:player_client=android,ios,mweb'
  ]
  if (cookies) commonArgs.push('--cookies', cookies)
  if (hasFfmpeg && fs.existsSync(ffmpeg)) commonArgs.push('--ffmpeg-location', ffmpeg)

  const formatArg = hasFfmpeg
    ? 'bestvideo[height<=720][vcodec^=avc1][ext=mp4]+bestaudio[acodec^=mp4a][ext=m4a]/bestvideo[height<=720][ext=mp4]+bestaudio[ext=m4a]/best[height<=720][ext=mp4]/best'
    : 'best[ext=mp4][vcodec^=avc1][acodec^=mp4a]/18/best[ext=mp4]/best'

  const args = mode === 'audio'
    ? [...commonArgs, '-x', '--audio-format', 'mp3', '--audio-quality', '128K', '-o', output, videoUrl]
    : [...commonArgs,
        '-f', formatArg,
        '--merge-output-format', 'mp4', '-o', output, videoUrl]

  try {
    await runProcess(getYtDlpPath(), args, 240_000)
    const files = await fsPromises.readdir(dir)
    const validFiles = files.filter(n => !n.endsWith('.part') && !n.endsWith('.ytdl'))
    if (!validFiles.length) throw new Error('yt-dlp no generó archivo')

    const merged = validFiles.find(n => !/\.f\d+\./.test(n) && (n.endsWith('.mp4') || n.endsWith('.mp3') || n.endsWith('.m4a')))
    const file = merged || validFiles[0]

    if (mode === 'video' && /\.f\d+\./.test(file)) {
      throw new Error('yt-dlp: los streams no se pudieron fusionar (falta ffmpeg o stream incompleto)')
    }

    const srcFile = path.join(dir, file)
    const ext = path.extname(file) || (mode === 'audio' ? '.mp3' : '.mp4')
    const mime = mode === 'audio' ? 'audio/mpeg' : 'video/mp4'
    if (returnPathOnly) {
      const destFile = tmpPathFor(mode === 'video' ? 35 : 8, `ytdlp_${Date.now()}_${randomUUID().slice(0, 6)}${ext}`)
      await fsPromises.mkdir(path.dirname(destFile), { recursive: true })
      await fsPromises.copyFile(srcFile, destFile)
      return { filePath: destFile, mime, ext, source: 'yt-dlp' }
    }
    const buffer = await fsPromises.readFile(srcFile)
    return { buffer, mime, ext, source: 'yt-dlp' }
  } finally {
    await fsPromises.rm(dir, { force: true, recursive: true }).catch(() => { })
  }
}

// ─── fetchBuffer genérico (delegado a yt-scrapers.js) ────────────────────────

async function fetchBuffer(url, timeoutMs = DEFAULT_TIMEOUT, headers = {}) {
  return fetchBufferWithHeaders(url, { headers, timeoutMs })
}

// ─── SVENTY API ───────────────────────────────────────────────────────────────

const SVENTY_BASE = 'https://api.sventy.store'
const SVENTY_TIMEOUT = 90_000

async function downloadBySventyAudio(query) {
  let json
  try {
    const res = await fetch(`${SVENTY_BASE}/api/ytdl?text=${encodeURIComponent(query)}`, {
      headers: { accept: 'application/json, */*' }
    })
    json = await res.json()
  } catch (e) {
    // Fallback a ytdlv2
    const res2 = await fetch(`${SVENTY_BASE}/api/ytdlv2?text=${encodeURIComponent(query)}`, {
      headers: { accept: 'application/json, */*' }
    })
    json = await res2.json()
  }

  if (!(json?.status || json?.success) || !json?.data) {
    throw new Error('Sventy API falló o respuesta inválida')
  }
  
  const dlUrl = json.data.download
  if (!dlUrl) throw new Error('Sventy audio: sin URL de descarga')
  
  const buf = await fetchBuffer(dlUrl)
  return { buffer: buf, mime: 'audio/mpeg', ext: '.mp3', source: 'sventy.store' }
}

/**
 * Descarga video de YouTube usando Sventy.
 */
async function downloadBySventyVideo(query) {
  let json
  const c = new AbortController()
  const t = setTimeout(() => c.abort(), SVENTY_TIMEOUT)
  if (t.unref) t.unref()

  try {
    const res = await fetch(`${SVENTY_BASE}/api/ytmp4?text=${encodeURIComponent(query)}`, {
      headers: { accept: 'application/json, */*' },
      signal: c.signal,
    })
    json = await res.json()
  } catch (e) {
    // Fallback a ytdlv2 con type=video
    try {
      const res2 = await fetch(`${SVENTY_BASE}/api/ytdlv2?text=${encodeURIComponent(query)}&type=video`, {
        headers: { accept: 'application/json, */*' },
        signal: c.signal,
      })
      json = await res2.json()
    } catch (e2) {
      clearTimeout(t)
      throw e2
    }
  } finally {
    clearTimeout(t)
  }

  if (!(json?.status || json?.success) || !json?.data) {
    throw new Error('Sventy video API falló o respuesta inválida')
  }

  const dlUrl = json.data.download || json.data.url || json.data.link
  if (!dlUrl) throw new Error('Sventy video: sin URL de descarga')

  const buf = await fetchBuffer(dlUrl)
  return { buffer: buf, mime: 'video/mp4', ext: '.mp4', source: 'sventy.store' }
}

// ─── FUNCIÓN PRINCIPAL ────────────────────────────────────────────────────────

/**
 * Descarga audio o video de YouTube con Fast Race (scrapers propios + conectores activos)
 * y fallback secuencial a motores nativos.
 *
 * @param {string} videoUrl - URL de YouTube ya resuelta
 * @param {'audio'|'video'} mode
 * @param {string} [quality='720']
 * @param {object} [options={}]
 * @returns {Promise<{buffer: Buffer, mime: string, ext: string, source: string}>}
 */
export async function downloadYouTube(videoUrl, mode = 'audio', quality = '720', options = {}) {
  const url = toYoutubeUrl(videoUrl)
  if (!url) throw new Error('URL de YouTube inválida')

  const returnPathOnly = Boolean(options?.returnPathOnly)
  const preferredProvider = options?.preferredProvider || null

  if (!options?.skipCustomFast) {
    try {
      return await downloadYouTubeFast(url, mode, quality, {
        returnPathOnly,
        preferredProvider,
      })
    } catch (e) {
      console.warn(`[yt-wrr] Fast pool falló (${e?.message || 'timeout'}), continuando con motor secundario...`)
    }
  }

  const rawAttempts = mode === 'audio'
    ? [
        { name: 'youtubei.js', run: () => downloadByYoutubeIAudio(url) },
        { name: 'yt-dlp', run: (_sig, opts) => downloadByYtDlp(url, 'audio', opts) },
        { name: 'youtube-dl-exec', run: () => downloadByYoutubeDlExec(url, 'audio') },
        { name: '@distube/ytdl-core', run: (_sig, opts) => downloadByYtdlCoreAudio(url, { signal: _sig, returnPathOnly: Boolean(opts?.returnPathOnly) }) },
      ]
    : [
        { name: 'youtubei.js', run: () => downloadByYoutubeIVideo(url, quality) },
        { name: 'yt-dlp', run: (_sig, opts) => downloadByYtDlp(url, 'video', opts) },
        { name: 'youtube-dl-exec', run: () => downloadByYoutubeDlExec(url, 'video') },
        { name: '@distube/ytdl-core', run: (_sig, opts) => downloadByYtdlCoreVideo(url, quality, { signal: _sig, returnPathOnly: Boolean(opts?.returnPathOnly) }) },
      ]

  const secondaryAttempts = rawAttempts.map(att => ({
    name: att.name,
    run: async (_sig, opts) => {
      const res = await att.run(_sig, { returnPathOnly: Boolean(opts?.returnPathOnly) })
      if (!res || (!res.buffer && !res.filePath)) throw new Error(`${att.name}: sin media`)
      return res
    }
  }))

  try {
    return await runSecondaryWeightedPool(secondaryAttempts, mode, { returnPathOnly })
  } catch (secErr) {
    const error = new Error('Todos los métodos de descarga fallaron. Inténtalo más tarde o con otro enlace.')
    error.failures = secErr?.failures || []
    throw error
  }
}