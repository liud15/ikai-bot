/**
 * lib/vidssave.js — Scraper completo para https://es.vidssave.com/home/
 *
 * Características:
 * - Reverse engineering de la API interna de Vidssave (2026).
 * - Descifrado AES-CBC con ZeroPadding de payloads cifrados.
 * - Soporte para todas las calidades de video (1080p, 720p, 480p, 360p, 240p) y audio (MP3).
 * - Resolución asíncrona mediante Server-Sent Events (SSE).
 * - Descarga directa con headers y verificación de buffer.
 */

import axios from 'axios'
import crypto from 'crypto'
import {
  downloadToDiskWithHeaders,
  resolveMediaReturn,
  SCRAPER_UA,
  extractYoutubeId,
} from './yt-scrapers.js'

const USER_AGENT = SCRAPER_UA
const BASE_URL = 'https://api.vidssave.com'
const SITE_DOMAIN = 'es.vidssave.com'
const API_DOMAIN = 'api-ak.vidssave.com'
const API_AUTH = '4c9b7d21'
const SSE_AUTH = '20250901majwlqo'

// Claves AES extraídas del cliente Next.js de Vidssave
const AES_KEYS = [
  '4c9b7d2e'.repeat(3).concat('4c9b7d21'), // 32 bytes (AES-256)
  'rz18efAXUbdiaO7k'                         // 16 bytes (AES-128)
]

/**
 * Descifra el payload AES-CBC con ZeroPadding proveniente de la API de Vidssave.
 * @param {string} cipherTextBase64
 * @returns {any}
 */
export function decryptVidsSaveAES(cipherTextBase64) {
  if (!cipherTextBase64 || typeof cipherTextBase64 !== 'string') return cipherTextBase64
  const trimmed = cipherTextBase64.trim()
  if (trimmed.length === 0 || trimmed.length % 4 !== 0) return trimmed

  let cipherBuf
  try {
    cipherBuf = Buffer.from(trimmed, 'base64')
  } catch {
    return trimmed
  }

  for (const keyStr of AES_KEYS) {
    try {
      const keyBuf = Buffer.from(keyStr, 'utf8')
      const ivBuf = Buffer.from(keyStr.slice(0, 16), 'utf8')
      const algorithm = keyBuf.length === 32 ? 'aes-256-cbc' : 'aes-128-cbc'
      const decipher = crypto.createDecipheriv(algorithm, keyBuf, ivBuf)
      decipher.setAutoPadding(false)

      let decrypted = Buffer.concat([decipher.update(cipherBuf), decipher.final()])
      let end = decrypted.length
      while (end > 0 && decrypted[end - 1] === 0) end--

      const text = decrypted.subarray(0, end).toString('utf8')
      if (text) {
        try {
          return JSON.parse(text)
        } catch {
          return text
        }
      }
    } catch {
      // Intentar con la siguiente clave
    }
  }

  throw new Error('No se pudo descifrar la respuesta de Vidssave con las claves conocidas')
}

const sleep = (ms, signal = null) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new Error('Vidssave: cancelado'))
  const timer = setTimeout(() => {
    if (signal) signal.removeEventListener('abort', onAbort)
    resolve()
  }, ms)
  if (timer.unref) timer.unref()
  const onAbort = () => {
    clearTimeout(timer)
    reject(new Error('Vidssave: cancelado'))
  }
  if (signal) signal.addEventListener('abort', onAbort, { once: true })
})

export class VidsSave {
  constructor() {
    this.baseUrl = BASE_URL
    this.siteDomain = SITE_DOMAIN
    this.apiDomain = API_DOMAIN
    this.auth = API_AUTH
    this.headers = {
      'User-Agent': USER_AGENT,
      'Accept': 'application/json, text/plain, */*',
      'Content-Type': 'application/x-www-form-urlencoded',
      'Referer': `https://${this.siteDomain}/home/`,
      'Origin': `https://${this.siteDomain}`
    }
  }

  /**
   * Puntuación de calidad para ordenar las opciones disponibles
   */
  getQualityScore(qualityStr) {
    if (!qualityStr) return 0
    const q = String(qualityStr).toUpperCase()
    if (q.includes('720')) return 100
    if (q.includes('1080')) return 90
    if (q.includes('480')) return 70
    if (q.includes('360')) return 60
    if (q.includes('240')) return 40
    if (q.includes('144')) return 20
    return 10
  }

  /**
   * Consulta los metadatos y recursos del video en Vidssave
   * @param {string} url - URL del video de YouTube u otra plataforma
   */
  async getResources(url, { signal = null } = {}) {
    const rawUrl = String(url).trim()
    const ytId = extractYoutubeId(rawUrl)
    const candidates = ytId
      ? [
          `https://www.youtube.com/watch?v=${ytId}`,
          `https://youtu.be/${ytId}`,
          rawUrl
        ]
      : [rawUrl]

    const uniqueCandidates = [...new Set(candidates)]
    let lastError = null

    for (const targetUrl of uniqueCandidates) {
      if (signal?.aborted) throw new Error('Vidssave: cancelado')
      const attempts = [
        { base: this.baseUrl, host: this.siteDomain, path: '/api/contentsite_api/media/parse', origin: 'source' },
        { base: this.baseUrl, host: this.siteDomain, path: '/api/contentsite_api/media/parse', origin: 'cache' },
        { base: 'https://test-api.vidssave.com', host: this.siteDomain, path: '/vapi/contentsite_api/media/parse', origin: 'source' },
        { base: this.baseUrl, host: 'vidssave.com', path: '/api/contentsite_api/media/parse', origin: 'source' },
      ]

      for (const opt of attempts) {
        if (signal?.aborted) throw new Error('Vidssave: cancelado')
        try {
          const payload = new URLSearchParams({
            hostname: opt.host,
            auth: this.auth,
            domain: this.apiDomain,
            origin: opt.origin,
            link: targetUrl
          })

          const res = await axios.post(`${opt.base}${opt.path}`, payload.toString(), {
            headers: {
              ...this.headers,
              Referer: `https://${opt.host}/home/`,
              Origin: `https://${opt.host}`,
            },
            timeout: 20_000,
            signal,
          })

          if (res.data && res.data.status === 1) {
            let data = res.data.data
            if (typeof data === 'string') {
              data = decryptVidsSaveAES(data)
            }
            if (data && typeof data === 'object') {
              return data
            }
          }

          const msg = res.data?.msg || res.data?.message || 'analyze failed'
          lastError = new Error(`Vidssave: ${msg}`)
        } catch (err) {
          if (signal?.aborted) throw err
          lastError = err
        }
      }
    }

    throw lastError || new Error('Vidssave: analyze failed en todos los intentos')
  }

  /**
   * Resuelve el enlace de descarga directa a partir del token de recurso
   * @param {string} resourceContent
   * @param {number} maxAttempts
   */
  async resolveDownloadLink(resourceContent, maxAttempts = 18, { signal = null } = {}) {
    if (!resourceContent) return null
    if (signal?.aborted) throw new Error('Vidssave: cancelado')

    const downloadPayload = new URLSearchParams({
      hostname: this.siteDomain,
      auth: this.auth,
      domain: this.apiDomain,
      request: resourceContent,
      no_encrypt: '1'
    })

    const res = await axios.post(`${this.baseUrl}/api/contentsite_api/media/download`, downloadPayload.toString(), {
      headers: this.headers,
      timeout: 20_000,
      signal,
    })

    let dlData = res.data
    if (!dlData || dlData.status !== 1) {
      throw new Error('Vidssave: error al iniciar la descarga del recurso.')
    }

    if (typeof dlData.data === 'string') {
      dlData = { ...dlData, data: decryptVidsSaveAES(dlData.data) }
    }

    const taskId = dlData?.data?.task_id
    if (!taskId) {
      throw new Error('Vidssave: no se obtuvo task_id para la conversión.')
    }

    // Consulta del progreso mediante SSE (EventSource / HTTP stream)
    const sseUrl = `${this.baseUrl}/sse/contentsite_api/media/download_query?auth=${SSE_AUTH}&domain=${this.apiDomain}&task_id=${encodeURIComponent(taskId)}&download_domain=vidssave.com&origin=content_site`

    for (let i = 0; i < maxAttempts; i++) {
      if (signal?.aborted) throw new Error('Vidssave: cancelado')
      try {
        const sseRes = await axios.get(sseUrl, {
          headers: {
            'User-Agent': USER_AGENT,
            'Accept': 'text/event-stream',
            'Referer': `https://${this.siteDomain}/home/`
          },
          responseType: 'text',
          timeout: 12_000,
          signal,
        })

        const rawText = String(sseRes.data || '')
        for (const line of rawText.split('\n')) {
          if (line.includes('data:')) {
            let parsed = null
            try {
              const jsonStr = line.replace('data:', '').replace('event: success', '').trim()
              parsed = JSON.parse(jsonStr)
            } catch {
              continue
            }
            if (parsed?.download_link) {
              return parsed.download_link
            }
            if (parsed?.status === 'failed' || parsed?.status === 'error') {
              throw new Error(`Vidssave reportó fallo en la conversión (${parsed.msg || parsed.status}).`)
            }
          }
        }
      } catch (pollErr) {
        if (signal?.aborted) throw pollErr
        if (pollErr.message.includes('reportó fallo')) throw pollErr
      }

      await sleep(1000, signal)
    }

    throw new Error('Vidssave: tiempo de espera agotado al resolver enlace.')
  }

  /**
   * Scrapea un enlace y retorna la información completa con los enlaces de video y audio resueltos.
   * @param {string} url
   * @param {'both'|'video'|'audio'} mode
   * @param {string} preferredQuality - ej: '720', '360', '1080'
   */
  async scrape(url, mode = 'both', preferredQuality = '720') {
    const data = await this.getResources(url)
    const { title, thumbnail, duration, resources = [] } = data

    const videoResources = resources.filter(r => r.type === 'video')
    videoResources.sort((a, b) => {
      // Si coincide con la calidad preferida, darle máxima prioridad
      const aMatches = preferredQuality && String(a.quality).includes(preferredQuality)
      const bMatches = preferredQuality && String(b.quality).includes(preferredQuality)
      if (aMatches && !bMatches) return -1
      if (!aMatches && bMatches) return 1
      return this.getQualityScore(b.quality) - this.getQualityScore(a.quality)
    })

    const audioResource = resources.find(r => r.type === 'audio' && (r.quality.includes('128') || r.quality.includes('256'))) ||
      resources.find(r => r.type === 'audio')

    const selectedVideo = videoResources[0]

    const [videoUrl, audioUrl] = await Promise.all([
      (mode !== 'audio' && selectedVideo) ? this.resolveDownloadLink(selectedVideo.resource_content) : Promise.resolve(null),
      (mode !== 'video' && audioResource) ? this.resolveDownloadLink(audioResource.resource_content) : Promise.resolve(null)
    ])

    return {
      status: true,
      title: title || 'Sin título',
      thumbnail: thumbnail || null,
      duration: duration || 0,
      allResources: resources.map(r => ({
        type: r.type,
        quality: r.quality,
        format: r.format,
        size: r.size
      })),
      medias: {
        video: {
          available: Boolean(videoUrl),
          quality: selectedVideo?.quality || null,
          size: selectedVideo?.size || 0,
          format: selectedVideo?.format || 'mp4',
          url: videoUrl
        },
        audio: {
          available: Boolean(audioUrl),
          quality: audioResource?.quality || '128kbps',
          format: audioResource?.format || 'mp3',
          url: audioUrl
        }
      }
    }
  }

  async _fetchResourceDisk(resource, mode, { signal = null } = {}) {
    const dlUrl = await this.resolveDownloadLink(resource.resource_content, 18, { signal })
    if (!dlUrl) throw new Error('Vidssave: sin URL resuelta')

    return downloadToDiskWithHeaders(dlUrl, {
      headers: {
        'Referer': `https://${this.siteDomain}/home/`,
      },
      timeoutMs: mode === 'audio' ? 90_000 : 120_000,
      ext: mode === 'audio' ? '.tmp_aud' : '.mp4',
      estimatedMB: mode === 'audio' ? 8 : 35,
      mode,
      signal,
    })
  }

  /**
   * Descarga el video probando hasta 3 calidades candidatas (stream directo a disco).
   * @param {string} url
   * @param {string} quality
   */
  async downloadVideo(url, quality = '720', { signal = null, returnPathOnly = false } = {}) {
    const data = await this.getResources(url, { signal })
    const { title, thumbnail, duration, resources = [] } = data
    const videoResources = resources
      .filter(r => r.type === 'video' && r.resource_content)
      .sort((a, b) => {
        const aMatches = quality && String(a.quality).includes(quality)
        const bMatches = quality && String(b.quality).includes(quality)
        if (aMatches && !bMatches) return -1
        if (!aMatches && bMatches) return 1
        return this.getQualityScore(b.quality) - this.getQualityScore(a.quality)
      })

    if (!videoResources.length) throw new Error('Vidssave: no se encontraron calidades de video')

    let lastErr = null
    for (const candidate of videoResources.slice(0, 3)) {
      if (signal?.aborted) throw new Error('Vidssave: cancelado')
      try {
        const dl = await this._fetchResourceDisk(candidate, 'video', { signal })
        const res = await resolveMediaReturn(dl.filePath, {
          returnPathOnly,
          mime: 'video/mp4',
          ext: '.mp4',
          source: 'vidssave.com',
          title: title || 'Sin título',
          quality: candidate.quality || `${quality}p`,
        })
        return { ...res, thumbnail: thumbnail || null, duration: duration || 0 }
      } catch (err) {
        if (signal?.aborted) throw err
        lastErr = err
      }
    }
    throw lastErr || new Error('Vidssave: no se pudo descargar el video')
  }

  /**
   * Descarga el audio directamente desde el enlace resuelto (stream directo a disco).
   * @param {string} url
   */
  async downloadAudio(url, { signal = null, returnPathOnly = false } = {}) {
    const data = await this.getResources(url, { signal })
    const { title, thumbnail, duration, resources = [] } = data
    const audioResources = resources
      .filter(r => r.type === 'audio' && r.resource_content)
      .sort((a, b) => {
        const aPref = /mp3/i.test(String(a.format || '')) || /128|192|256/.test(String(a.quality || '')) ? 1 : 0
        const bPref = /mp3/i.test(String(b.format || '')) || /128|192|256/.test(String(b.quality || '')) ? 1 : 0
        return bPref - aPref
      })

    if (!audioResources.length) throw new Error('Vidssave: no se encontraron pistas de audio')

    let lastErr = null
    for (const candidate of audioResources.slice(0, 2)) {
      if (signal?.aborted) throw new Error('Vidssave: cancelado')
      try {
        const dl = await this._fetchResourceDisk(candidate, 'audio', { signal })
        const magicHex = (dl.headBytes || Buffer.alloc(0)).subarray(0, 12).toString('hex')
        const isWebm = magicHex.startsWith('1a45dfa3')
        const isM4a = !isWebm && (magicHex.includes('66747970') || /m4a/i.test(String(candidate.format || '')))
        const ext = isWebm ? '.webm' : (isM4a ? '.m4a' : '.mp3')
        const mime = isWebm ? 'audio/webm' : (isM4a ? 'audio/mp4' : 'audio/mpeg')
        const res = await resolveMediaReturn(dl.filePath, {
          returnPathOnly,
          mime,
          ext,
          source: 'vidssave.com',
          title: title || 'Sin título',
          quality: candidate.quality || '128kbps',
        })
        return { ...res, thumbnail: thumbnail || null, duration: duration || 0 }
      } catch (err) {
        if (signal?.aborted) throw err
        lastErr = err
      }
    }
    throw lastErr || new Error('Vidssave: no se pudo descargar el audio')
  }
}

export const vidssaveScraper = new VidsSave()
