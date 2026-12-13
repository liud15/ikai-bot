/**
 * lib/loaderto.js — Scraper y motor de descargas para Loader.to / SaveNow
 *
 * Características:
 * - Conversión y streaming de alta velocidad a través de SaveNow CDN.
 * - Soporte para resoluciones de video: 360p, 480p, 720p, 1080p, 1440p, 4K.
 * - Soporte para audio de alta fidelidad: MP3, M4A, AAC, FLAC, OPUS.
 * - Polling asíncrono con control de timeout inteligente.
 * - Validación de encabezado de contenedor MP4 (ftyp) para compatibilidad con WhatsApp.
 */

import axios from 'axios'
import {
  downloadToDiskWithHeaders,
  resolveMediaReturn,
  SCRAPER_UA,
} from './yt-scrapers.js'

const USER_AGENT = SCRAPER_UA
const LOADER_BASE = 'https://loader.to/ajax'

const sleep = (ms, signal = null) => new Promise((resolve, reject) => {
  if (signal?.aborted) return reject(new Error('Loader.to: cancelado'))
  const timer = setTimeout(() => {
    if (signal) signal.removeEventListener('abort', onAbort)
    resolve()
  }, ms)
  if (timer.unref) timer.unref()
  const onAbort = () => {
    clearTimeout(timer)
    reject(new Error('Loader.to: cancelado'))
  }
  if (signal) signal.addEventListener('abort', onAbort, { once: true })
})

export class LoaderTo {
  constructor() {
    this.headers = {
      'User-Agent': USER_AGENT,
      'Referer': 'https://loader.to/es67/',
      'Origin': 'https://loader.to',
      'Accept': 'application/json, text/javascript, */*; q=0.01'
    }
  }

  /**
   * Normaliza la resolución solicitada al formato que espera loader.to
   * @param {string|number} quality
   */
  mapVideoFormat(quality = '720') {
    const q = String(quality).replace(/[^\d]/g, '')
    if (q === '1080') return '1080'
    if (q === '480') return '480'
    if (q === '360') return '360'
    if (q === '1440' || q === '2k') return '1440'
    if (q === '2160' || q === '4k') return '4k'
    return '720' // 720p default óptimo
  }

  /**
   * Inicia el proceso de descarga en la API de Loader.to
   * @param {string} url
   * @param {string} format - ej: '720', '360', '1080', 'mp3'
   */
  async init(url, format = '720', { signal = null } = {}) {
    const cleanUrl = String(url).trim()
    const endpoint = `${LOADER_BASE}/download.php?format=${encodeURIComponent(format)}&url=${encodeURIComponent(cleanUrl)}`

    const res = await axios.get(endpoint, {
      headers: this.headers,
      timeout: 20_000,
      signal,
    })

    if (!res.data || !res.data.success) {
      throw new Error(res.data?.text || res.data?.message || 'Loader.to: error al inicializar descarga')
    }

    const id = res.data.id
    const progressUrl = res.data.progress_url || `https://lto2.affadaffa.com/api/progress?id=${id}`

    return {
      id,
      progressUrl,
      title: res.data.title || res.data.info?.title || 'YouTube Video',
      thumbnail: res.data.thumbnail_url || res.data.info?.image || null,
      format: res.data.format || format
    }
  }

  /**
   * Realiza polling del endpoint de progreso hasta obtener la URL directa de descarga
   * @param {string} progressUrl
   * @param {number} maxPolls
   */
  async pollProgress(progressUrl, maxPolls = 28, { signal = null } = {}) {
    if (!progressUrl) throw new Error('Loader.to: progressUrl no especificada')

    for (let i = 0; i < maxPolls; i++) {
      if (signal?.aborted) throw new Error('Loader.to: cancelado')
      const waitMs = i < 3 ? 650 : (i < 7 ? 1000 : 1500)
      await sleep(waitMs, signal)
      if (signal?.aborted) throw new Error('Loader.to: cancelado')

      try {
        const res = await axios.get(progressUrl, {
          headers: {
            'User-Agent': USER_AGENT,
            'Accept': 'application/json, text/plain, */*'
          },
          timeout: 10_000,
          signal,
        })

        const data = res.data
        if (data && data.success === 1 && data.download_url) {
          return data.download_url
        }

        // Fallar rápido cuando SaveNow rechaza o termina sin URL de descarga
        const statusMsg = String(data?.text || data?.message || '')
        if (
          data &&
          (
            /error|failed|unable to prepare|unavailable|private|copyright/i.test(statusMsg) ||
            (Number(data.progress) >= 1000 && !data.download_url)
          )
        ) {
          throw new Error(`Loader.to falló: ${statusMsg || 'conversión abortada'}`)
        }
      } catch (err) {
        if (signal?.aborted) throw new Error('Loader.to: cancelado')
        if (err.message?.includes('falló:')) throw err
      }
    }

    throw new Error('Loader.to: tiempo de espera agotado al convertir el video')
  }

  /**
   * Scrapea la información y resuelve el enlace directo
   * @param {string} url
   * @param {string} format
   */
  async scrape(url, format = '720', { signal = null } = {}) {
    const initData = await this.init(url, format, { signal })
    const downloadUrl = await this.pollProgress(initData.progressUrl, 28, { signal })

    return {
      status: true,
      title: initData.title,
      thumbnail: initData.thumbnail,
      format: initData.format,
      downloadUrl
    }
  }

  /**
   * Descarga video MP4 mediante stream directo a disco (0 RAM bloat).
   * @param {string} url
   * @param {string} quality
   */
  async downloadVideo(url, quality = '720', { signal = null, returnPathOnly = false } = {}) {
    const fmt = this.mapVideoFormat(quality)
    const scraped = await this.scrape(url, fmt, { signal })

    const dl = await downloadToDiskWithHeaders(scraped.downloadUrl, {
      timeoutMs: 180_000,
      ext: '.mp4',
      estimatedMB: 35,
      mode: 'video',
      signal,
    })

    const res = await resolveMediaReturn(dl.filePath, {
      returnPathOnly,
      mime: 'video/mp4',
      ext: '.mp4',
      source: 'loader.to',
      title: scraped.title,
      quality: `${fmt}p`,
    })
    return { ...res, thumbnail: scraped.thumbnail }
  }

  /**
   * Descarga audio MP3 mediante stream directo a disco (0 RAM bloat).
   * @param {string} url
   */
  async downloadAudio(url, { signal = null, returnPathOnly = false } = {}) {
    const scraped = await this.scrape(url, 'mp3', { signal })

    const dl = await downloadToDiskWithHeaders(scraped.downloadUrl, {
      timeoutMs: 120_000,
      ext: '.mp3',
      estimatedMB: 8,
      mode: 'audio',
      signal,
    })

    const res = await resolveMediaReturn(dl.filePath, {
      returnPathOnly,
      mime: 'audio/mpeg',
      ext: '.mp3',
      source: 'loader.to',
      title: scraped.title,
    })
    return { ...res, thumbnail: scraped.thumbnail }
  }
}

export const loadertoScraper = new LoaderTo()
