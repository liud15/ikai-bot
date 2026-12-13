/**
 * lib/yt-scrapers.js — Scrapers propios y conectores resilientes de YouTube para IKAI Bot
 *
 * Incluye:
 *  1. EtaCloud / y2mate.gs & ytmp3.gl (+ Cloudflare worker backup)
 *  2. cnv.cx v2 / iframe.y2meta-uk.com (scraper propio con túnel autenticado)
 *  3. noTube (notube.lol — balanceo s40..s80 MP3/MP4/MP4HD)
 *  4. Clipto (clipto.com — audio directo y mux MP4+M4A HD)
 *  5. yt-dl-v3 (app.raylais.cc.cd con x-api-key en consulta y descarga)
 *  6. InnerTube Direct (ANDROID_VR / ANDROID / IOS + mux ffmpeg cualquier resolución)
 *  7. Búsqueda resiliente (InnerTube POST /search, /results con maxHeaderSize=128KB, mp3juice)
 *  8. Conversión segura de audio/video (ffmpeg-static) y validación de buffers
 */

import fs from 'node:fs'
import fsPromises from 'node:fs/promises'
import https from 'node:https'
import http from 'node:http'
import path from 'node:path'
import zlib from 'node:zlib'
import { tmpdir } from 'node:os'
import { randomUUID } from 'node:crypto'
import { spawn } from 'node:child_process'
import { createRequire } from 'node:module'
import axios from 'axios'
import { fetch as undiciFetch, Agent as UndiciAgent } from 'undici'
import { tmpPathFor } from './tmp.js'

const require = createRequire(import.meta.url)

// Dedicated HTTP/1.1 connection pool so settings.js's global.fetch (node-fetch) never breaks Web Streams
const YTDL_HTTP_AGENT = new UndiciAgent({
  connections: 24,
  pipelining: 1,
  keepAliveTimeout: 30_000,
  keepAliveMaxTimeout: 60_000,
})

const SAFE_HTTP_FETCH = undiciFetch || globalThis.fetch

export function safeHttpFetch(input, init = {}) {
  return SAFE_HTTP_FETCH(input, {
    ...init,
    dispatcher: init?.dispatcher || YTDL_HTTP_AGENT,
  })
}

export const SCRAPER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'

const MAX_HEADER_SIZE = 131072
const YT_ID_REGEX =
  /(?:youtu\.be\/|youtube\.com\/(?:watch\?v=|shorts\/|embed\/|live\/)|youtube\.com\/watch\?.*?[?&]v=)([a-zA-Z0-9_-]{11})/

export const YT_DL_V3_API = process.env.YT_DL_V3_API || 'https://app.raylais.cc.cd/api/dl/yt'
export const YT_DL_V3_KEY = (global.raylaisKey || process.env.YT_DL_V3_KEY || process.env.RAYLAIS_API_KEY || '').trim()

// ─── Utilidades compartidas ───────────────────────────────────────────────────

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

export function extractYoutubeId(value) {
  const clean = String(value || '').trim()
  const match = clean.match(YT_ID_REGEX)
  if (match?.[1]) return match[1]
  if (/^[a-zA-Z0-9_-]{11}$/.test(clean)) return clean
  return null
}

export function toYoutubeUrl(value) {
  const id = extractYoutubeId(value)
  return id ? `https://www.youtube.com/watch?v=${id}` : value
}

export function isYoutubeUrl(text) {
  return /(?:youtube\.com|youtu\.be)/i.test(String(text))
}

export function normalizeVideoQuality(quality = '720') {
  const num = parseInt(String(quality || '').replace(/[^\d]/g, ''), 10)
  if (Number.isFinite(num) && num > 0) return String(num)
  return '720'
}

export function getFfmpegBin() {
  if (process.env.FFMPEG_PATH && fs.existsSync(process.env.FFMPEG_PATH)) {
    return process.env.FFMPEG_PATH
  }
  try {
    const ffmpegStatic = require('ffmpeg-static')
    if (ffmpegStatic && fs.existsSync(ffmpegStatic)) return ffmpegStatic
  } catch {}
  const localCandidate = path.join(
    process.cwd(),
    'node_modules',
    'ffmpeg-static',
    process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
  )
  try {
    if (fs.existsSync(localCandidate)) return localCandidate
  } catch {}
  return 'ffmpeg'
}

export function runFfmpegArgs(args, timeoutMs = 120_000) {
  const bin = getFfmpegBin()
  return new Promise((resolve, reject) => {
    const child = spawn(bin, args, { stdio: ['ignore', 'ignore', 'pipe'] })
    let stderr = ''
    const timer = setTimeout(() => {
      try { child.kill('SIGKILL') } catch {}
      reject(new Error(`ffmpeg agotó el tiempo (${Math.round(timeoutMs / 1000)}s)`))
    }, timeoutMs)
    if (timer.unref) timer.unref()

    child.stderr.on('data', (chunk) => {
      if (stderr.length < 4000) stderr += chunk.toString()
    })
    child.on('error', (err) => {
      clearTimeout(timer)
      reject(err)
    })
    child.on('close', (code) => {
      clearTimeout(timer)
      if (code === 0) return resolve()
      reject(new Error(`ffmpeg código ${code}: ${stderr.slice(-300).trim()}`))
    })
  })
}

/**
 * Convierte cualquier audio/media local a MP3 u OGG Opus válido usando ffmpeg-static.
 */
export async function transcodeAudioFile(inputPath, outputPath, target = 'mp3') {
  const args =
    target === 'ogg'
      ? ['-y', '-i', inputPath, '-vn', '-c:a', 'libopus', '-b:a', '128k', '-vbr', 'on', '-compression_level', '10', '-f', 'ogg', outputPath]
      : ['-y', '-i', inputPath, '-vn', '-c:a', 'libmp3lame', '-b:a', '192k', '-f', 'mp3', outputPath]
  await runFfmpegArgs(args, 120_000)
  const st = await fsPromises.stat(outputPath).catch(() => null)
  if (!st || st.size < 1024) {
    throw new Error(`ffmpeg generó un archivo ${target} vacío o corrupto`)
  }
  return outputPath
}

/**
 * Si el archivo en disco no es .mp3, lo convierte a .mp3 en outputDir y elimina el original.
 */
export async function ensureMp3File(inputPath, outputDir, currentExt = '.mp3') {
  if (String(currentExt).toLowerCase() === '.mp3') return { path: inputPath, converted: false }
  await fsPromises.mkdir(outputDir, { recursive: true })
  const mp3Out = path.join(outputDir, `${Date.now()}_${randomUUID().slice(0, 8)}.mp3`)
  try {
    await transcodeAudioFile(inputPath, mp3Out, 'mp3')
    await fsPromises.unlink(inputPath).catch(() => {})
    return { path: mp3Out, converted: true }
  } catch {
    await fsPromises.unlink(mp3Out).catch(() => {})
    return { path: inputPath, converted: false }
  }
}

export async function transcodeAudioBufferToMp3(buffer, ext = '.m4a') {
  const dir = path.join(tmpdir(), `ikai-aud-${Date.now()}-${randomUUID()}`)
  await fsPromises.mkdir(dir, { recursive: true })
  const safeExt = ext.startsWith('.') ? ext : `.${ext}`
  const inFile = path.join(dir, `in${safeExt}`)
  const outFile = path.join(dir, 'out.mp3')
  try {
    await fsPromises.writeFile(inFile, buffer)
    await transcodeAudioFile(inFile, outFile, 'mp3')
    return await fsPromises.readFile(outFile)
  } finally {
    await fsPromises.rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

export async function muxVideoAudioFiles(videoFilePath, audioFilePath, outputPath = null) {
  const targetOut = outputPath || tmpPathFor(60, `ikai-mux-${Date.now()}-${randomUUID().slice(0, 8)}.mp4`)
  await fsPromises.mkdir(path.dirname(targetOut), { recursive: true })
  await runFfmpegArgs(
    ['-y', '-i', videoFilePath, '-i', audioFilePath, '-c:v', 'copy', '-c:a', 'copy', '-movflags', '+faststart', targetOut],
    120_000
  )
  const st = await fsPromises.stat(targetOut).catch(() => null)
  if (!st || st.size < 25_000) {
    await fsPromises.unlink(targetOut).catch(() => {})
    throw new Error('ffmpeg mux generó MP4 vacío')
  }
  return targetOut
}

export async function muxVideoAudioBuffers(videoBuffer, audioBuffer) {
  const dir = path.join(tmpdir(), `ikai-mux-${Date.now()}-${randomUUID()}`)
  await fsPromises.mkdir(dir, { recursive: true })
  const vFile = path.join(dir, 'v.mp4')
  const aFile = path.join(dir, 'a.m4a')
  const outFile = path.join(dir, 'out.mp4')
  try {
    await Promise.all([
      fsPromises.writeFile(vFile, videoBuffer),
      fsPromises.writeFile(aFile, audioBuffer),
    ])
    await muxVideoAudioFiles(vFile, aFile, outFile)
    return await fsPromises.readFile(outFile)
  } finally {
    await fsPromises.rm(dir, { recursive: true, force: true }).catch(() => {})
  }
}

export async function resolveMediaReturn(filePath, { returnPathOnly = false, mime, ext, source, title = '', quality } = {}) {
  if (returnPathOnly) {
    return {
      filePath,
      mime,
      ext,
      source,
      ...(title ? { title } : {}),
      ...(quality ? { quality } : {}),
    }
  }
  try {
    const buffer = await fsPromises.readFile(filePath)
    return {
      buffer,
      mime,
      ext,
      source,
      ...(title ? { title } : {}),
      ...(quality ? { quality } : {}),
    }
  } finally {
    await fsPromises.unlink(filePath).catch(() => {})
  }
}

function assertValidHeadChunk(headChunk, mode = 'video', { finalCheck = false } = {}) {
  if (!headChunk || headChunk.length === 0) {
    if (finalCheck) throw new Error('Archivo descargado vacío')
    return
  }
  const headPreview = headChunk.subarray(0, 512).toString('utf8').trimStart().toLowerCase()
  if (
    headPreview.startsWith('<!doctype') ||
    headPreview.startsWith('<html') ||
    headPreview.startsWith('<head') ||
    headPreview.startsWith('<?xml') ||
    headPreview.startsWith('{"error"') ||
    headPreview.startsWith('{"status":false') ||
    headPreview.startsWith('{"success":false')
  ) {
    const err = new Error('El proveedor devolvió una página de error HTML/XML/JSON en lugar del archivo multimedia')
    err.noRetry = true
    throw err
  }
  if (mode === 'video' && headChunk.length >= 64) {
    const magic = headChunk.subarray(0, 64).toString('hex')
    const ascii = headChunk.subarray(0, 64).toString('ascii')
    if (magic.startsWith('1a45dfa3')) {
      const err = new Error('El proveedor devolvió formato WebM/MKV incompatible con el reproductor de WhatsApp')
      err.noRetry = true
      throw err
    }
    if (!magic.includes('66747970') && !ascii.includes('ftyp')) {
      const err = new Error('El archivo no contiene un encabezado MP4 válido (ftyp)')
      err.noRetry = true
      throw err
    }
  }
}

export function validateMediaBuffer(buf, mode = 'video') {
  if (!buf || !Buffer.isBuffer(buf) || buf.length === 0) {
    throw new Error('Buffer vacío o inválido')
  }

  const headPreview = buf.subarray(0, 512).toString('utf8').trimStart().toLowerCase()
  if (
    headPreview.startsWith('<!doctype') ||
    headPreview.startsWith('<html') ||
    headPreview.startsWith('<head') ||
    headPreview.startsWith('<?xml') ||
    headPreview.startsWith('{"error"') ||
    headPreview.startsWith('{"status":false') ||
    headPreview.startsWith('{"success":false')
  ) {
    throw new Error('El proveedor devolvió una página de error HTML/XML/JSON en lugar del archivo multimedia')
  }

  if (mode === 'video') {
    if (buf.length < 25_000) {
      throw new Error('Archivo de video sospechosamente pequeño (<25KB)')
    }
    const magic = buf.subarray(0, 64).toString('hex')
    const ascii = buf.subarray(0, 64).toString('ascii')
    if (magic.startsWith('1a45dfa3')) {
      throw new Error('El proveedor devolvió formato WebM/MKV incompatible con el reproductor de WhatsApp')
    }
    if (!magic.includes('66747970') && !ascii.includes('ftyp')) {
      throw new Error('El archivo no contiene un encabezado MP4 válido (ftyp)')
    }
  } else if (buf.length < 4096) {
    throw new Error('Archivo de audio sospechosamente pequeño (<4KB)')
  }

  return true
}

export async function validateMediaFile(filePath, mode = 'video') {
  const st = await fsPromises.stat(filePath).catch(() => null)
  const size = st?.size || 0
  if (!size || (mode === 'video' ? size < 25_000 : size < 4096)) {
    throw new Error('El archivo descargado está vacío o es demasiado pequeño')
  }
  const fh = await fsPromises.open(filePath, 'r')
  try {
    const head = Buffer.alloc(Math.min(512, size))
    await fh.read(head, 0, head.length, 0)
    const preview = head.toString('utf8').trimStart().toLowerCase()
    if (
      preview.startsWith('<!doctype') ||
      preview.startsWith('<html') ||
      preview.startsWith('<head') ||
      preview.startsWith('<?xml') ||
      preview.startsWith('{"error"') ||
      preview.startsWith('{"status":false') ||
      preview.startsWith('{"success":false')
    ) {
      throw new Error('El archivo descargado contiene una página de error HTML/XML/JSON')
    }
    if (mode === 'video') {
      const magic = head.subarray(0, 64).toString('hex')
      const ascii = head.subarray(0, 64).toString('ascii')
      if (magic.startsWith('1a45dfa3')) {
        throw new Error('Formato WebM/MKV incompatible con WhatsApp')
      }
      if (!magic.includes('66747970') && !ascii.includes('ftyp')) {
        throw new Error('Encabezado MP4 inválido (sin ftyp)')
      }
    }
  } finally {
    await fh.close().catch(() => {})
  }
  return size
}

/**
 * Petición HTTPS/HTTP GET tolerante a cabeceras grandes (>16KB de YouTube) con redirecciones.
 */
export function httpGetBigHeaders(url, headers = {}, timeoutMs = 15_000, redirectsLeft = 5) {
  return new Promise((resolve, reject) => {
    let settled = false
    const done = (fn, val) => {
      if (settled) return
      settled = true
      fn(val)
    }

    let parsed
    try {
      parsed = new URL(url)
    } catch (e) {
      return done(reject, e)
    }

    const client = parsed.protocol === 'http:' ? http : https
    const req = client.request(
      parsed,
      {
        method: 'GET',
        maxHeaderSize: MAX_HEADER_SIZE,
        headers: {
          'User-Agent': SCRAPER_UA,
          'Accept-Encoding': 'gzip, deflate, br',
          ...headers,
        },
        timeout: timeoutMs,
      },
      (res) => {
        const status = res.statusCode || 0
        if (status >= 300 && status < 400 && res.headers.location && redirectsLeft > 0) {
          res.resume()
          const nextUrl = new URL(res.headers.location, parsed).toString()
          return httpGetBigHeaders(nextUrl, headers, timeoutMs, redirectsLeft - 1)
            .then((v) => done(resolve, v))
            .catch((e) => done(reject, e))
        }

        const chunks = []
        res.on('data', (c) => chunks.push(c))
        res.on('end', () => {
          let raw = Buffer.concat(chunks)
          const enc = String(res.headers['content-encoding'] || '').toLowerCase()
          try {
            if (enc.includes('br')) raw = zlib.brotliDecompressSync(raw)
            else if (enc.includes('gzip')) raw = zlib.gunzipSync(raw)
            else if (enc.includes('deflate')) raw = zlib.inflateSync(raw)
          } catch {}
          done(resolve, {
            ok: status >= 200 && status < 300,
            status,
            headers: res.headers,
            url: parsed.toString(),
            buffer: raw,
            text: () => raw.toString('utf8'),
          })
        })
        res.on('error', (e) => done(reject, e))
      }
    )

    req.on('timeout', () => {
      req.destroy(new Error(`Timeout GET después de ${timeoutMs}ms`))
    })
    req.on('error', (e) => done(reject, e))
    req.end()
  })
}

async function* iterateBodyChunks(body) {
  if (!body) return
  if (typeof body.getReader === 'function') {
    const reader = body.getReader()
    try {
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        if (value && value.byteLength > 0) yield value
      }
    } finally {
      try { reader.releaseLock() } catch {}
    }
    return
  }
  for await (const chunk of body) {
    if (chunk && chunk.length > 0) yield chunk
  }
}

export async function writeChunkStreamToDisk(iterable, filePath, { maxBytes, mode, onAbort }) {
  await fsPromises.mkdir(path.dirname(filePath), { recursive: true })
  const ws = fs.createWriteStream(filePath)
  let totalBytes = 0
  let headBuf = Buffer.alloc(0)
  let headerValidated = false

  const closeStreamSafe = () => new Promise((resolve) => {
    if (ws.destroyed) return resolve()
    ws.once('close', resolve)
    ws.end()
  })

  try {
    for await (const rawChunk of iterable) {
      const bufChunk = Buffer.isBuffer(rawChunk) ? rawChunk : Buffer.from(rawChunk)
      totalBytes += bufChunk.length
      if (totalBytes > maxBytes) {
        const szErr = new Error(`Descarga superó ${Math.round(maxBytes / (1024 * 1024))} MB`)
        szErr.noRetry = true
        throw szErr
      }

      if (!headerValidated) {
        headBuf = headBuf.length === 0 ? bufChunk : Buffer.concat([headBuf, bufChunk])
        if (headBuf.length >= 64) {
          assertValidHeadChunk(headBuf, mode)
          headerValidated = true
        }
      }

      if (!ws.write(bufChunk)) {
        await new Promise((resolve, reject) => {
          const onDrain = () => { cleanup(); resolve() }
          const onErr = (e) => { cleanup(); reject(e) }
          const cleanup = () => {
            ws.off('drain', onDrain)
            ws.off('error', onErr)
          }
          ws.on('drain', onDrain)
          ws.on('error', onErr)
        })
      }
    }

    await closeStreamSafe()
    if (!headerValidated && headBuf.length > 0) {
      assertValidHeadChunk(headBuf, mode, { finalCheck: true })
    }
    const minBytes = mode === 'video' ? 25_000 : mode === 'audio' ? 4096 : 1500
    if (totalBytes < minBytes) {
      throw new Error(
        mode === 'video'
          ? 'Archivo de video sospechosamente pequeño (<25KB)'
          : mode === 'audio'
            ? 'Archivo de audio sospechosamente pequeño (<4KB)'
            : 'Buffer descargado demasiado pequeño'
      )
    }
    return { filePath, size: totalBytes, headBytes: headBuf.subarray(0, 64) }
  } catch (err) {
    try { ws.destroy() } catch {}
    await fsPromises.unlink(filePath).catch(() => {})
    if (typeof onAbort === 'function') onAbort()
    throw err
  }
}

/**
 * Streams a media URL directly to a temporary disk file without keeping multi-MB buffers in JS heap.
 */
export async function downloadToDiskWithHeaders(
  url,
  { headers = {}, timeoutMs = 120_000, maxBytes = 125 * 1024 * 1024, signal = null, ext = '.tmp', estimatedMB = 25, mode = 'raw' } = {}
) {
  if (signal?.aborted) {
    throw new Error('Descarga cancelada')
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  if (timer.unref) timer.unref()

  const onParentAbort = () => controller.abort()
  if (signal) {
    signal.addEventListener('abort', onParentAbort, { once: true })
  }

  const filePath = tmpPathFor(estimatedMB, `yt_${Date.now()}_${randomUUID().slice(0, 8)}${ext.startsWith('.') ? ext : `.${ext}`}`)
  const reqHeaders = { 'User-Agent': SCRAPER_UA, Accept: '*/*', ...headers }

  try {
    const res = await SAFE_HTTP_FETCH(url, {
      dispatcher: YTDL_HTTP_AGENT,
      signal: controller.signal,
      headers: reqHeaders,
      redirect: 'follow',
    })
    if (!res.ok) {
      const httpErr = new Error(`HTTP ${res.status}`)
      httpErr.noRetry = res.status >= 400
      throw httpErr
    }

    const ct = String(res.headers.get('content-type') || '').toLowerCase()
    if (ct.includes('text/html') || ct.includes('application/xml') || ct.includes('text/xml')) {
      res.body?.cancel?.().catch(() => {})
      const ctErr = new Error(`El servidor devolvió ${ct} en lugar de media`)
      ctErr.noRetry = true
      throw ctErr
    }

    const cl = parseInt(res.headers.get('content-length') || '0', 10)
    if (cl > 0 && cl > maxBytes) {
      res.body?.cancel?.().catch(() => {})
      const szErr = new Error(`Archivo excede el máximo de ${Math.round(maxBytes / (1024 * 1024))} MB`)
      szErr.noRetry = true
      throw szErr
    }

    return await writeChunkStreamToDisk(iterateBodyChunks(res.body), filePath, {
      maxBytes,
      mode,
      onAbort: () => controller.abort(),
    })
  } catch (err) {
    await fsPromises.unlink(filePath).catch(() => {})
    if (signal?.aborted) {
      throw new Error('Descarga cancelada')
    }
    if (err?.name === 'AbortError' || err?.code === 'ABORT_ERR') {
      throw new Error(`Descarga agotó el tiempo de espera (${Math.round(timeoutMs / 1000)}s)`)
    }
    if (err?.noRetry) throw err

    const fallbackPath = tmpPathFor(estimatedMB, `yt_${Date.now()}_${randomUUID().slice(0, 8)}${ext.startsWith('.') ? ext : `.${ext}`}`)
    try {
      const res = await axios.get(url, {
        responseType: 'stream',
        maxRedirects: 8,
        maxContentLength: maxBytes,
        timeout: timeoutMs,
        signal: controller.signal,
        headers: reqHeaders,
        validateStatus: (s) => s >= 200 && s < 400,
      })
      const ct = String(res.headers?.['content-type'] || '').toLowerCase()
      if (ct.includes('text/html') || ct.includes('application/xml') || ct.includes('text/xml')) {
        res.data?.destroy?.()
        throw new Error(`El servidor devolvió ${ct}`)
      }
      const cl = parseInt(res.headers?.['content-length'] || '0', 10)
      if (cl > 0 && cl > maxBytes) {
        res.data?.destroy?.()
        throw new Error(`Archivo excede el máximo de ${Math.round(maxBytes / (1024 * 1024))} MB`)
      }
      return await writeChunkStreamToDisk(res.data, fallbackPath, {
        maxBytes,
        mode,
        onAbort: () => res.data?.destroy?.(),
      })
    } catch {
      await fsPromises.unlink(fallbackPath).catch(() => {})
      throw err
    }
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onParentAbort)
  }
}

export async function fetchBufferWithHeaders(
  url,
  { headers = {}, timeoutMs = 120_000, maxBytes = 125 * 1024 * 1024, signal = null } = {}
) {
  if (signal?.aborted) {
    throw new Error('Descarga cancelada')
  }

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeoutMs)
  if (timer.unref) timer.unref()

  const onParentAbort = () => controller.abort()
  if (signal) {
    signal.addEventListener('abort', onParentAbort, { once: true })
  }

  const reqHeaders = { 'User-Agent': SCRAPER_UA, Accept: '*/*', ...headers }

  try {
    const res = await SAFE_HTTP_FETCH(url, {
      dispatcher: YTDL_HTTP_AGENT,
      signal: controller.signal,
      headers: reqHeaders,
      redirect: 'follow',
    })
    if (!res.ok) {
      const httpErr = new Error(`HTTP ${res.status}`)
      httpErr.noRetry = res.status >= 400
      throw httpErr
    }

    const ct = String(res.headers.get('content-type') || '').toLowerCase()
    if (ct.includes('text/html') || ct.includes('application/xml') || ct.includes('text/xml')) {
      res.body?.cancel?.().catch(() => {})
      const ctErr = new Error(`El servidor devolvió ${ct} en lugar de media`)
      ctErr.noRetry = true
      throw ctErr
    }

    const cl = parseInt(res.headers.get('content-length') || '0', 10)
    if (cl > 0 && cl > maxBytes) {
      res.body?.cancel?.().catch(() => {})
      const szErr = new Error(`Archivo excede el máximo de ${Math.round(maxBytes / (1024 * 1024))} MB`)
      szErr.noRetry = true
      throw szErr
    }

    const chunks = []
    let totalBytes = 0
    for await (const value of iterateBodyChunks(res.body)) {
      totalBytes += value.byteLength
      if (totalBytes > maxBytes) {
        controller.abort()
        throw new Error(`Descarga superó ${Math.round(maxBytes / (1024 * 1024))} MB`)
      }
      chunks.push(Buffer.isBuffer(value) ? value : Buffer.from(value))
    }
    const buf = Buffer.concat(chunks, totalBytes)
    if (buf.length < 1500) throw new Error('Buffer descargado demasiado pequeño')
    return buf
  } catch (err) {
    if (signal?.aborted) {
      throw new Error('Descarga cancelada')
    }
    if (err?.name === 'AbortError' || err?.code === 'ABORT_ERR') {
      throw new Error(`Descarga agotó el tiempo de espera (${Math.round(timeoutMs / 1000)}s)`)
    }
    if (err?.noRetry) throw err
    try {
      const res = await axios.get(url, {
        responseType: 'arraybuffer',
        maxRedirects: 8,
        maxContentLength: maxBytes,
        timeout: timeoutMs,
        signal: controller.signal,
        headers: reqHeaders,
        validateStatus: (s) => s >= 200 && s < 400,
      })
      const ct = String(res.headers?.['content-type'] || '').toLowerCase()
      if (ct.includes('text/html') || ct.includes('application/xml') || ct.includes('text/xml')) {
        throw new Error(`El servidor devolvió ${ct}`)
      }
      const buf = Buffer.isBuffer(res.data) ? res.data : Buffer.from(res.data)
      if (buf.length < 1500) throw new Error('Buffer descargado demasiado pequeño')
      return buf
    } catch {
      throw err
    }
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onParentAbort)
  }
}

// ─── Scraper Propio 1: EtaCloud / y2mate.gs / ytmp3.gl (+ Worker CF) ──────────

const ETACLOUD_API = 'https://eta.etacloud.org'
const ETA_WORKER_FALLBACK = 'https://fancy-sea-5d3d.holy-breeze-fec5.workers.dev/?m=i'
const ETA_SITES = ['https://y2mate.gs/', 'https://ytmp3.gl/', 'https://y2mate.nu/', 'https://ytmp3.la/']
let _etaSitesCache = { entries: null, expiresAt: 0 }

function extractEtaKeyFromHtml(html) {
  const src = String(html || '')
  const revMatch = src.match(/atob\(\s*['"]([^'"]+)['"]\s*\.split\(\s*['"]{2}\s*\)\.reverse\(\)\.join\(\s*['"]{2}\s*\)\s*\)/)
  if (revMatch?.[1]) {
    return Buffer.from(revMatch[1].split('').reverse().join(''), 'base64').toString('utf8').trim()
  }
  const decMatch = src.match(/decodeKey\(['"]([^'"]+)['"]\)/)
  if (decMatch?.[1]) {
    return Buffer.from(decMatch[1].split('').reverse().join(''), 'base64').toString('utf8').trim()
  }
  return ''
}

async function resolveSingleEtaSite(siteUrl, signal = null) {
  const home = await axios.get(siteUrl, {
    headers: { 'User-Agent': SCRAPER_UA },
    timeout: 6_500,
    signal,
  })
  const origin = (() => {
    try { return new URL(home.request?.res?.responseUrl || siteUrl).origin } catch { return new URL(siteUrl).origin }
  })()
  const apiKey = extractEtaKeyFromHtml(home.data)
  if (!apiKey) throw new Error(`EtaCloud: sin apiKey en ${siteUrl}`)
  let workerUrl = ETA_WORKER_FALLBACK
  const jsMatch = String(home.data || '').match(/<script[^>]*src=["']?([^"'\s>]+(?:y2mate|ytmp3)[^"'\s>]*\.js)/i)
  if (jsMatch?.[1]) {
    try {
      const jsRes = await axios.get(new URL(jsMatch[1], origin).href, {
        headers: { 'User-Agent': SCRAPER_UA, Referer: `${origin}/` },
        timeout: 5_000,
        signal,
      })
      const wMatch = String(jsRes.data || '').match(/atob\(["']([^"']+)["']\)\s*\+\s*["']&k=/)
      if (wMatch?.[1]) {
        const decoded = Buffer.from(wMatch[1], 'base64').toString('utf8').trim()
        if (/^https?:\/\//i.test(decoded)) workerUrl = decoded
      }
    } catch {}
  }
  return {
    apiKey,
    origin,
    host: new URL(origin).hostname,
    workerUrl,
  }
}

async function getEtaCloudSites(forceRefresh = false, signal = null) {
  const now = Date.now()
  if (!forceRefresh && Array.isArray(_etaSitesCache.entries) && _etaSitesCache.entries.length && now < _etaSitesCache.expiresAt) {
    return _etaSitesCache.entries
  }

  const resolved = []
  const candidates = forceRefresh ? ETA_SITES : ETA_SITES.slice(0, 2)
  for (const siteUrl of candidates) {
    if (signal?.aborted) break
    try {
      const entry = await resolveSingleEtaSite(siteUrl, signal)
      if (entry && !resolved.some((e) => e.origin === entry.origin)) {
        resolved.push(entry)
        // Return immediately on first active site unless forceRefresh needs fallbacks
        if (!forceRefresh) break
      }
    } catch {}
  }

  if (!resolved.length) {
    for (const siteUrl of ETA_SITES.slice(2)) {
      if (signal?.aborted) break
      try {
        const entry = await resolveSingleEtaSite(siteUrl, signal)
        if (entry) {
          resolved.push(entry)
          break
        }
      } catch {}
    }
  }

  if (!resolved.length) throw new Error('EtaCloud: no se pudo extraer ninguna clave activa')
  _etaSitesCache = { entries: resolved, expiresAt: now + 600_000 }
  return resolved
}

async function pollEtaProgressUrl(progressUrl, initialData, hdrs, signal) {
  let title = initialData?.title || ''
  let downloadURL = initialData?.downloadURL || ''
  if (!progressUrl) return { title, downloadURL }

  for (let i = 0; i < 18; i++) {
    if (signal?.aborted) throw new Error('EtaCloud: cancelado')
    await sleep(i < 4 ? 1000 : 1800)
    const progRes = await axios.get(`${progressUrl}&_=${Date.now()}`, {
      headers: hdrs,
      timeout: 12_000,
      signal,
    })
    const p = progRes.data || {}
    if (Number(p.error) > 0) throw new Error(`EtaCloud progress error ${p.error}`)
    if (p.title) title = p.title
    if (p.downloadURL) downloadURL = p.downloadURL
    if (Number(p.progress) >= 3 || p.status === 'download') break
  }
  return { title, downloadURL }
}

async function fetchEtaFinalFile(baseDl, vid, format, host, hdrs, mode, signal) {
  const candidates = [`${baseDl}&v=${vid}&f=${format}&r=${host}`, baseDl]
  const ext = mode === 'audio' ? '.mp3' : '.mp4'
  let lastErr = null
  for (const dl of candidates) {
    try {
      return await downloadToDiskWithHeaders(dl, {
        headers: hdrs,
        timeoutMs: 120_000,
        ext,
        estimatedMB: mode === 'audio' ? 8 : 35,
        mode,
        signal,
      })
    } catch (err) {
      if (signal?.aborted) throw err
      lastErr = err
    }
  }
  throw lastErr || new Error('EtaCloud: falló la descarga del enlace final')
}

async function tryEtaSiteDirect(site, vid, format, mode, signal, returnPathOnly) {
  const hdrs = { 'User-Agent': SCRAPER_UA, Origin: site.origin, Referer: `${site.origin}/` }
  const auth = await axios.get(
    `${ETACLOUD_API}/api/v1/auth?api_key=${encodeURIComponent(site.apiKey)}&_=${Date.now()}`,
    { headers: hdrs, timeout: 10_000, signal }
  )
  const authErr = Number(auth.data?.err ?? auth.data?.error ?? 0)
  if (authErr > 0 || !auth.data?.key) {
    throw new Error(`EtaCloud auth error: ${JSON.stringify(auth.data)}`)
  }

  const tokenKey = auth.data.key
  const init = await axios.get(`${ETACLOUD_API}/api/v1/init?_=${Date.now()}`, {
    headers: { ...hdrs, Authorization: `Bearer ${tokenKey}` },
    timeout: 10_000,
    signal,
  })
  if (Number(init.data?.error) > 0 || !init.data?.convertURL) {
    throw new Error(`EtaCloud init error: ${JSON.stringify(init.data)}`)
  }

  let convertUrl = init.data.convertURL
  let convData = null
  let wasRedirected = false
  for (let hop = 0; hop < 3; hop++) {
    if (convertUrl.includes('&v=')) convertUrl = convertUrl.split('&v=')[0]
    const convRes = await axios.get(`${convertUrl}&v=${vid}&f=${format}&_=${Date.now()}`, {
      headers: hdrs,
      timeout: 25_000,
      signal,
    })
    convData = convRes.data
    if (Number(convData?.error) > 0) throw new Error(`EtaCloud convert error ${convData.error}`)
    if (convData?.redirect === 1 && convData?.redirectURL) {
      convertUrl = convData.redirectURL
      wasRedirected = true
      continue
    }
    break
  }

  let title = convData?.title || ''
  let baseDl = convData?.downloadURL || ''
  const needsProgress = convData?.progressURL && convData?.status !== 'download' && Number(convData?.progress) !== 3 && !wasRedirected
  if (needsProgress) {
    const polled = await pollEtaProgressUrl(convData.progressURL, convData, hdrs, signal)
    title = polled.title || title
    baseDl = polled.downloadURL || baseDl
  }
  if (!baseDl) throw new Error('EtaCloud: no se recibió URL de descarga')

  const mime = mode === 'audio' ? 'audio/mpeg' : 'video/mp4'
  const ext = mode === 'audio' ? '.mp3' : '.mp4'
  try {
    const dl = await fetchEtaFinalFile(baseDl, vid, format, site.host, hdrs, mode, signal)
    return resolveMediaReturn(dl.filePath, { returnPathOnly, mime, ext, source: `${site.host}/etacloud`, title })
  } catch (err) {
    if (signal?.aborted) throw err
    if (wasRedirected && convData?.progressURL) {
      const polled = await pollEtaProgressUrl(convData.progressURL, convData, hdrs, signal).catch(() => null)
      const retryDl = polled?.downloadURL || baseDl
      const dl = await fetchEtaFinalFile(retryDl, vid, format, site.host, hdrs, mode, signal)
      return resolveMediaReturn(dl.filePath, { returnPathOnly, mime, ext, source: `${site.host}/etacloud`, title: polled?.title || title })
    }
    throw err
  }
}

async function tryEtaWorkerFallback(site, vid, format, mode, signal, returnPathOnly) {
  const hdrs = { 'User-Agent': SCRAPER_UA, Origin: site.origin, Referer: `${site.origin}/` }
  const sep = site.workerUrl.includes('?') ? '&' : '?'
  const workerRes = await axios.get(
    `${site.workerUrl}${sep}k=${encodeURIComponent(site.apiKey)}&v=${vid}&f=${format}&_=${Date.now()}`,
    { headers: hdrs, timeout: 25_000, signal }
  )
  const wData = workerRes.data
  if (!wData || Number(wData.error) > 0) {
    throw new Error(`EtaCloud worker error ${wData?.error || 'invalid'}`)
  }

  let title = wData.title || ''
  let baseDl = wData.downloadURL || ''
  if (wData.status === 'progress' && wData.progressURL) {
    const polled = await pollEtaProgressUrl(wData.progressURL, wData, hdrs, signal)
    title = polled.title || title
    baseDl = polled.downloadURL || baseDl
  }
  if (!baseDl) throw new Error('EtaCloud worker: sin downloadURL')

  const dl = await fetchEtaFinalFile(baseDl, vid, format, site.host, hdrs, mode, signal)
  return resolveMediaReturn(dl.filePath, {
    returnPathOnly,
    mime: mode === 'audio' ? 'audio/mpeg' : 'video/mp4',
    ext: mode === 'audio' ? '.mp3' : '.mp4',
    source: `${site.host}/worker`,
    title,
  })
}

export async function downloadByEtaCloud(videoUrl, mode = 'audio', { signal = null, returnPathOnly = false } = {}) {
  const vid = extractYoutubeId(videoUrl)
  if (!vid) throw new Error('EtaCloud: URL de YouTube inválida')
  const format = mode === 'audio' ? 'mp3' : 'mp4'

  let sites = await getEtaCloudSites(false, signal)
  let lastErr = null

  for (let pass = 0; pass < 2; pass++) {
    for (const site of sites) {
      if (signal?.aborted) throw new Error('EtaCloud: cancelado')
      try {
        return await tryEtaSiteDirect(site, vid, format, mode, signal, returnPathOnly)
      } catch (err) {
        if (signal?.aborted) throw err
        lastErr = err
      }
      try {
        return await tryEtaWorkerFallback(site, vid, format, mode, signal, returnPathOnly)
      } catch (err) {
        if (signal?.aborted) throw err
        lastErr = err
      }
    }
    if (pass === 0) {
      sites = await getEtaCloudSites(true, signal)
    }
  }
  throw lastErr || new Error('EtaCloud falló')
}

// ─── Scraper Propio 2: cnv.cx v2 (iframe.y2meta-uk.com) ───────────────────────

const CNV_BASE = 'https://cnv.cx'
const CNV_ORIGIN = 'https://iframe.y2meta-uk.com'
const CNV_HEADERS = {
  Origin: CNV_ORIGIN,
  Referer: `${CNV_ORIGIN}/`,
  'User-Agent': SCRAPER_UA,
}

async function fetchCnvKey(videoUrl, signal = null) {
  const res = await axios.get(`${CNV_BASE}/v2/sanity/key?link=${encodeURIComponent(videoUrl)}`, {
    headers: { ...CNV_HEADERS, Accept: 'application/json, */*' },
    timeout: 12_000,
    signal,
  })
  if (!res.data?.key) throw new Error('cnv.cx: key inválida')
  return String(res.data.key)
}

export async function downloadByCnvCx(videoUrl, mode = 'audio', quality = '720', { signal = null, returnPathOnly = false } = {}) {
  const cleanUrl = toYoutubeUrl(videoUrl)
  if (!extractYoutubeId(cleanUrl)) throw new Error('cnv.cx: URL de YouTube inválida')

  const reqQ = normalizeVideoQuality(quality)
  const videoQualities =
    mode === 'audio'
      ? ['480']
      : [...new Set([reqQ === '1080' ? '1080' : reqQ === '360' ? '360' : reqQ === '480' ? '480' : '720', '480', '360'])]

  let key = await fetchCnvKey(cleanUrl, signal)
  let lastErr = null
  const deadlineAt = Date.now() + 65_000

  for (const vq of videoQualities) {
    if (signal?.aborted) throw new Error('cnv.cx: cancelado')
    const remainingMs = deadlineAt - Date.now()
    if (remainingMs < 5_000) break
    try {
      const type = mode === 'audio' ? 'mp3' : 'mp4'
      const payload = new URLSearchParams({
        link: cleanUrl,
        format: type,
        audioBitrate: '128',
        videoQuality: vq,
        filenameStyle: 'pretty',
        vCodec: 'h264',
      }).toString()

      const conv = await axios.post(`${CNV_BASE}/v2/converter`, payload, {
        headers: {
          ...CNV_HEADERS,
          key,
          'Content-Type': 'application/x-www-form-urlencoded',
          Accept: '*/*',
        },
        timeout: Math.min(25_000, remainingMs),
        signal,
        validateStatus: () => true,
      })

      if (conv.status === 401 || conv.status === 403 || conv.status === 400) {
        key = await fetchCnvKey(cleanUrl, signal)
        throw new Error(`cnv.cx converter HTTP ${conv.status}`)
      }
      if (conv.status >= 400 || !conv.data?.url) {
        throw new Error(conv.data?.message || conv.data?.error || `cnv.cx HTTP ${conv.status}`)
      }

      const dlRemainingMs = deadlineAt - Date.now()
      if (dlRemainingMs < 4_000) throw new Error('cnv.cx: tiempo agotado antes de descargar')
      const ext = mode === 'audio' ? '.mp3' : '.mp4'
      const dl = await downloadToDiskWithHeaders(conv.data.url, {
        headers: CNV_HEADERS,
        timeoutMs: Math.min(45_000, dlRemainingMs),
        ext,
        estimatedMB: mode === 'audio' ? 6 : 35,
        mode,
        signal,
      })
      return resolveMediaReturn(dl.filePath, {
        returnPathOnly,
        mime: mode === 'audio' ? 'audio/mpeg' : 'video/mp4',
        ext,
        source: 'cnv.cx',
        quality: mode === 'video' ? `${vq}p` : '128kbps',
      })
    } catch (err) {
      if (signal?.aborted) throw err
      lastErr = err
    }
  }

  throw lastErr || new Error('cnv.cx falló')
}

// ─── Scraper Propio 3: noTube (notube.lol) ────────────────────────────────────

const NOTUBE_SERVERS = [64, 52, 70, 45, 58, 72, 41, 61, 68, 75, 48, 80]
let _notubeServerCache = { server: null, expiresAt: 0 }

async function pickNotubeServer(signal = null) {
  const now = Date.now()
  if (_notubeServerCache.server && now < _notubeServerCache.expiresAt) {
    return _notubeServerCache.server
  }
  const pool = [...NOTUBE_SERVERS].sort(() => Math.random() - 0.5).slice(0, 4)
  try {
    const s = await Promise.any(
      pool.map(async (candidate) => {
        const res = await axios.get(`https://s${candidate}.notube.lol/weight.php`, {
          timeout: 4_000,
          signal,
          headers: { 'User-Agent': SCRAPER_UA, Origin: 'https://notube.lol', Referer: 'https://notube.lol/' },
        })
        if (res.status !== 200) throw new Error(`HTTP ${res.status}`)
        return candidate
      })
    )
    _notubeServerCache = { server: s, expiresAt: now + 300_000 }
    return s
  } catch {
    return 64
  }
}

async function runNotubeFormat(serverId, cleanUrl, format, mode, signal, returnPathOnly = false) {
  const hdrs = {
    'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
    Origin: 'https://notube.lol',
    Referer: 'https://notube.lol/fr/youtube-app-477',
    'User-Agent': SCRAPER_UA,
  }

  const rwRes = await axios.post(
    `https://s${serverId}.notube.lol/recover_weight.php`,
    new URLSearchParams({ url: cleanUrl, format, lang: 'fr', subscribed: 'false' }).toString(),
    { timeout: 15_000, signal, headers: hdrs }
  )
  const rw = typeof rwRes.data === 'string' ? JSON.parse(rwRes.data) : rwRes.data
  if (!rw?.token) throw new Error('noTube: sin token en recover_weight')
  if (rw.VevoUSA === '1' || rw.VideoDuration === '1') {
    throw new Error('noTube: video restringido por región o duración')
  }

  const rfTimeout = format === 'mp4hd' ? 18_000 : 28_000
  const rfRes = await axios.post(
    `https://s${serverId}.notube.lol/recover_file.php`,
    new URLSearchParams({
      url: cleanUrl,
      format,
      name_mp4: rw.name_mp4 || 'video.mp4',
      lang: 'fr',
      token: rw.token,
      subscribed: 'false',
      playlist: 'false',
      adblock: 'false',
    }).toString(),
    { timeout: rfTimeout, signal, headers: hdrs }
  )
  const rawRf = String(rfRes.data || '')
  if (/cf-turnstile|turnstileCallback|<script|<!doctype|<html/i.test(rawRf)) {
    _notubeServerCache = { server: null, expiresAt: 0 }
    const capErr = new Error('noTube: el nodo solicitó verificación anti-bot (Turnstile)')
    capErr.noRetry = true
    throw capErr
  }
  const rf = typeof rfRes.data === 'string'
    ? (() => { try { return JSON.parse(rfRes.data) } catch { return { retour: rfRes.data } } })()
    : rfRes.data
  if (rf?.retour && rf.retour !== 'OK') {
    throw new Error(`noTube recover_file: ${String(rf.retour).slice(0, 120)}`)
  }

  const token = rf?.token || rw.token
  const pageUrls = [
    `https://notube.lol/fr/download?token=${encodeURIComponent(token)}`,
    `https://notube.net/en/download?token=${encodeURIComponent(token)}`,
  ]
  let cdnUrl = null
  let refPage = pageUrls[0]
  for (const pageUrl of pageUrls) {
    if (signal?.aborted) throw new Error('noTube: cancelado')
    try {
      const pageRes = await axios.get(pageUrl, {
        timeout: 14_000,
        signal,
        headers: { 'User-Agent': SCRAPER_UA, Referer: 'https://notube.lol/' },
        validateStatus: () => true,
      })
      if (pageRes.status !== 200) continue
      const links = [...String(pageRes.data || '').matchAll(/href=["'](https?:\/\/[^"']+)["']/gi)]
        .map((m) => m[1].replace(/&amp;/g, '&'))
        .filter((u) => /notube\.lol\/download\.php\?token=/i.test(u))
      if (links[0]) {
        cdnUrl = links[0]
        refPage = pageUrl
        break
      }
    } catch {}
  }

  if (!cdnUrl) throw new Error('noTube: no se encontró enlace de descarga en página final')

  const ext = mode === 'audio' ? '.mp3' : '.mp4'
  const dl = await downloadToDiskWithHeaders(cdnUrl, {
    headers: { Referer: refPage },
    timeoutMs: 90_000,
    ext,
    estimatedMB: mode === 'audio' ? 8 : 35,
    mode,
    signal,
  })
  const decodedTitle = rw.titre_mp4 ? decodeURIComponent(String(rw.titre_mp4).replace(/\+/g, ' ')) : ''
  return resolveMediaReturn(dl.filePath, {
    returnPathOnly,
    mime: mode === 'audio' ? 'audio/mpeg' : 'video/mp4',
    ext,
    source: 'notube.lol',
    title: decodedTitle,
    quality: mode === 'audio' ? (format === 'mp3hd' ? '320kbps' : '128kbps') : (format === 'mp4hd' ? '720p' : '360p'),
  })
}

export async function downloadByNotube(videoUrl, mode = 'audio', quality = '720', { signal = null, returnPathOnly = false } = {}) {
  const cleanUrl = toYoutubeUrl(videoUrl)
  if (!extractYoutubeId(cleanUrl)) throw new Error('noTube: URL de YouTube inválida')

  const reqH = parseInt(normalizeVideoQuality(quality), 10) || 720
  const formats = mode === 'audio'
    ? ['mp3']
    : (reqH >= 720 ? ['mp4hd', 'mp4'] : ['mp4'])

  let lastErr = null
  for (const format of formats) {
    if (signal?.aborted) throw new Error('noTube: cancelado')
    const serverId = await pickNotubeServer(signal)
    try {
      return await runNotubeFormat(serverId, cleanUrl, format, mode, signal, returnPathOnly)
    } catch (err) {
      if (signal?.aborted || err?.noRetry) throw err
      if (/HTTP 5\d\d|ECONNRESET|ETIMEDOUT|timeout|ECONNABORTED/i.test(String(err?.message || ''))) {
        _notubeServerCache = { server: null, expiresAt: 0 }
      }
      lastErr = err
    }
  }
  throw lastErr || new Error('noTube falló')
}

// ─── Scraper Propio 4: Clipto (clipto.com) ─────────────────────────────────────

function getCliptoCleanHeaders() {
  return {
    'content-type': 'application/json',
    origin: 'https://www.clipto.com',
    referer: 'https://www.clipto.com/es/media-downloader/youtube-downloader',
    accept: 'application/json, text/plain, */*',
    'user-agent': SCRAPER_UA,
  }
}

export async function downloadByClipto(videoUrl, mode = 'audio', quality = '720', { signal = null, returnPathOnly = false } = {}) {
  const cleanUrl = toYoutubeUrl(videoUrl)
  if (!extractYoutubeId(cleanUrl)) throw new Error('Clipto: URL de YT inválida')

  let data = null
  let apiErr = null
  for (let attempt = 0; attempt < 2; attempt++) {
    if (signal?.aborted) throw new Error('Clipto: cancelado')
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), 16_000)
    if (timer.unref) timer.unref()
    const onParentAbort = () => controller.abort()
    if (signal) signal.addEventListener('abort', onParentAbort, { once: true })
    try {
      const res = await SAFE_HTTP_FETCH('https://www.clipto.com/api/youtube', {
        dispatcher: YTDL_HTTP_AGENT,
        method: 'POST',
        headers: getCliptoCleanHeaders(),
        body: JSON.stringify({ url: cleanUrl }),
        signal: controller.signal,
      })
      if (!res.ok) throw new Error(`Clipto: HTTP ${res.status}`)
      data = await res.json()
      if (!data?.success || !Array.isArray(data.medias)) throw new Error('Clipto: respuesta inválida')
      break
    } catch (err) {
      apiErr = err
      if (signal?.aborted || attempt === 1) throw err
      await sleep(400)
    } finally {
      clearTimeout(timer)
      if (signal) signal.removeEventListener('abort', onParentAbort)
    }
  }
  if (!data?.medias?.length) throw apiErr || new Error('Clipto: sin medias')

  const reqH = parseInt(normalizeVideoQuality(quality), 10) || 720
  const audioCandidates = data.medias
    .filter((m) => m?.url && (m.type === 'audio' || /audio/i.test(String(m.mimeType || ''))) && !/mp4a.*mp4|video/i.test(String(m.type || '')))
    .sort((a, b) => {
      const aPref = /^(mp3|m4a)$/i.test(String(a.ext || a.extension || '')) ? 1 : 0
      const bPref = /^(mp3|m4a)$/i.test(String(b.ext || b.extension || '')) ? 1 : 0
      if (aPref !== bPref) return bPref - aPref
      return Number(b.bitrate || String(b.quality || '').match(/\d+/)?.[0] || 0) - Number(a.bitrate || String(a.quality || '').match(/\d+/)?.[0] || 0)
    })

  if (mode === 'audio') {
    if (!audioCandidates.length) throw new Error('Clipto: sin pistas de audio')
    let lastErr = null
    for (const media of audioCandidates.slice(0, 3)) {
      if (signal?.aborted) throw new Error('Clipto: cancelado')
      let rawFile = null
      try {
        const rawExt = String(media.ext || media.extension || (String(media.mimeType || '').includes('webm') ? 'webm' : 'm4a')).replace(/^\./, '').toLowerCase()
        const dl = await downloadToDiskWithHeaders(media.url, { timeoutMs: 75_000, ext: `.${rawExt}`, estimatedMB: 8, mode: 'audio', signal })
        rawFile = dl.filePath
        if (rawExt === 'webm' || rawExt === 'opus') {
          const mp3Out = tmpPathFor(8, `clip-${Date.now()}-${randomUUID().slice(0, 6)}.mp3`)
          await transcodeAudioFile(rawFile, mp3Out, 'mp3')
          await validateMediaFile(mp3Out, 'audio')
          return resolveMediaReturn(mp3Out, { returnPathOnly, mime: 'audio/mpeg', ext: '.mp3', source: 'clipto.com', title: data.title })
        }
        const ext = `.${rawExt === 'mp3' ? 'mp3' : 'm4a'}`
        const picked = rawFile
        rawFile = null
        return resolveMediaReturn(picked, { returnPathOnly, mime: ext === '.mp3' ? 'audio/mpeg' : 'audio/mp4', ext, source: 'clipto.com', title: data.title })
      } catch (err) {
        if (signal?.aborted) throw err
        lastErr = err
      } finally {
        if (rawFile) await fsPromises.unlink(rawFile).catch(() => {})
      }
    }
    throw lastErr || new Error('Clipto: falló audio')
  }

  const m4aAudio = audioCandidates.find((a) => /^(m4a|mp4)$/i.test(String(a.ext || a.extension || '')) || /audio\/mp4/i.test(String(a.mimeType || ''))) || audioCandidates[0]
  const adaptiveVideos = data.medias
    .filter((m) => {
      if (!m?.url || m.type !== 'video' || Boolean(m.audioQuality) || m.is_audio) return false
      const codecStr = String(m.codecs || m.mimeType || m.quality || '').toLowerCase()
      const extStr = String(m.ext || m.extension || '').toLowerCase()
      if (/webm|vp9|vp09|av01|av1|opus/.test(codecStr) || extStr === 'webm') return false
      const h = Number(m.height || String(m.quality || '').match(/\d+/)?.[0] || 0)
      return h > 0 && h <= Math.max(reqH, 360) && (!m.contentLength || Number(m.contentLength) <= 85 * 1024 * 1024)
    })
    .sort((a, b) => {
      const ah = Number(a.height || String(a.quality || '').match(/\d+/)?.[0] || 0)
      const bh = Number(b.height || String(b.quality || '').match(/\d+/)?.[0] || 0)
      return bh - ah || Number(b.bitrate || 0) - Number(a.bitrate || 0)
    })

  if (adaptiveVideos.length && m4aAudio?.url) {
    const vPick = adaptiveVideos[0]
    if (!signal?.aborted) {
      let vPath = null
      let aPath = null
      try {
        const [vRes, aRes] = await Promise.all([
          downloadToDiskWithHeaders(vPick.url, { timeoutMs: 30_000, maxBytes: 90 * 1024 * 1024, ext: '.mp4', estimatedMB: 45, mode: 'video', signal }),
          downloadToDiskWithHeaders(m4aAudio.url, { timeoutMs: 25_000, maxBytes: 40 * 1024 * 1024, ext: '.m4a', estimatedMB: 8, mode: 'audio', signal }),
        ])
        vPath = vRes.filePath
        aPath = aRes.filePath
        const muxedPath = await muxVideoAudioFiles(vPath, aPath)
        const h = Number(vPick.height || String(vPick.quality || '').match(/\d+/)?.[0] || reqH)
        return resolveMediaReturn(muxedPath, { returnPathOnly, mime: 'video/mp4', ext: '.mp4', source: 'clipto.com', title: data.title, quality: `${h}p` })
      } catch (err) {
        if (signal?.aborted) throw err
      } finally {
        if (vPath) await fsPromises.unlink(vPath).catch(() => {})
        if (aPath) await fsPromises.unlink(aPath).catch(() => {})
      }
    }
  }

  const progCandidates = data.medias
    .filter((m) => m?.url && m.type === 'video' && Boolean(m.audioQuality) && !/webm|opus|vp9|av01/i.test(String(m.mimeType || '')))
    .sort((a, b) => {
      const ah = Number(a.height || String(a.quality || '').match(/\d+/)?.[0] || 0)
      const bh = Number(b.height || String(b.quality || '').match(/\d+/)?.[0] || 0)
      const aS = ah <= reqH ? ah + 10000 : 10000 - ah
      const bS = bh <= reqH ? bh + 10000 : 10000 - bh
      return bS - aS
    })

  if (!progCandidates.length) throw new Error('Clipto: sin video compatible disponible')
  let lastErr = null
  for (const media of progCandidates.slice(0, 2)) {
    if (signal?.aborted) throw new Error('Clipto: cancelado')
    try {
      const dl = await downloadToDiskWithHeaders(media.url, { timeoutMs: 90_000, ext: '.mp4', estimatedMB: 30, mode: 'video', signal })
      const h = Number(media.height || String(media.quality || '').match(/\d+/)?.[0] || 360)
      return resolveMediaReturn(dl.filePath, { returnPathOnly, mime: 'video/mp4', ext: '.mp4', source: 'clipto.com', title: data.title, quality: `${h}p` })
    } catch (err) {
      if (signal?.aborted) throw err
      lastErr = err
    }
  }
  throw lastErr || new Error('Clipto: falló la descarga de candidatos')
}

// ─── Scraper 3: yt-dl-v3 (app.raylais.cc.cd con x-api-key en descarga) ────────

export function getYtDlV3Headers() {
  return {
    'x-api-key': YT_DL_V3_KEY,
    'User-Agent': SCRAPER_UA,
  }
}

export function mapQualityToYtDlV3Mode(quality = '720', explicitMode = null) {
  if (explicitMode && ['fast', 'medium', 'best'].includes(explicitMode)) return explicitMode
  const q = parseInt(normalizeVideoQuality(quality), 10)
  if (q >= 1080) return 'best'
  if (q <= 360) return 'fast'
  return 'medium'
}

export async function requestYtDlV3(
  videoUrl,
  { format = 'mp4', mode = 'medium', timeout = 90_000, signal = null } = {}
) {
  if (!YT_DL_V3_KEY) throw new Error('[yt-dl-v3] API key no configurada')
  const cleanUrl = toYoutubeUrl(videoUrl)
  const apiUrl = new URL(YT_DL_V3_API)
  apiUrl.searchParams.set('url', cleanUrl)
  apiUrl.searchParams.set('format', format)
  apiUrl.searchParams.set('mode', mode)

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  if (timer.unref) timer.unref()
  const onParentAbort = () => controller.abort()
  if (signal) {
    if (signal.aborted) controller.abort()
    else signal.addEventListener('abort', onParentAbort, { once: true })
  }

  let resData
  try {
    const res = await SAFE_HTTP_FETCH(apiUrl.toString(), {
      dispatcher: YTDL_HTTP_AGENT,
      method: 'GET',
      headers: getYtDlV3Headers(),
      signal: controller.signal,
    })
    const rawText = await res.text()
    try {
      resData = JSON.parse(rawText)
    } catch {
      throw new Error(`yt-dl-v3 respuesta inválida (HTTP ${res.status}): ${rawText.slice(0, 120)}`)
    }
    if (!res.ok || !resData?.success) {
      const err = resData?.error || {}
      const code = err.code || `HTTP_${res.status}`
      const apiErr = new Error(`[yt-dl-v3 ${code}] ${err.message || `HTTP ${res.status}`}`)
      apiErr.code = code
      apiErr.status = res.status
      throw apiErr
    }
  } catch (err) {
    if (signal?.aborted) throw new Error('[yt-dl-v3] Cancelado')
    if (err?.name === 'AbortError') {
      throw new Error(`[yt-dl-v3] Timeout después de ${Math.round(timeout / 1000)}s`)
    }
    throw err
  } finally {
    clearTimeout(timer)
    if (signal) signal.removeEventListener('abort', onParentAbort)
  }

  if (!resData?.url) throw new Error('[yt-dl-v3] La API no devolvió URL de descarga')
  return resData
}

export async function downloadByYtDlV3(videoUrl, mode = 'audio', quality = '720', { signal = null, returnPathOnly = false } = {}) {
  const format = mode === 'audio' ? 'mp3' : 'mp4'
  const apiMode = mode === 'audio' ? 'medium' : mapQualityToYtDlV3Mode(quality)
  const apiTimeout = mode === 'audio' ? 22_000 : 38_000
  const resData = await requestYtDlV3(videoUrl, { format, mode: apiMode, timeout: apiTimeout, signal })

  const ext = mode === 'audio' ? '.mp3' : '.mp4'
  const dl = await downloadToDiskWithHeaders(resData.url, {
    headers: getYtDlV3Headers(),
    timeoutMs: 120_000,
    ext,
    estimatedMB: mode === 'audio' ? 8 : 35,
    mode,
    signal,
  })

  return resolveMediaReturn(dl.filePath, {
    returnPathOnly,
    mime: mode === 'audio' ? 'audio/mpeg' : 'video/mp4',
    ext,
    source: 'yt-dl-v3',
    quality: resData.quality || (mode === 'audio' ? '192kbps' : `${normalizeVideoQuality(quality)}p`),
  })
}

// ─── Scraper Propio 4: InnerTube Direct Multi-Client (/youtubei/v1/player) ────

const INNERTUBE_CLIENTS = [
  {
    name: 'ANDROID',
    clientId: '3',
    ua: 'com.google.android.youtube/20.10.38 (Linux; U; Android 15) gzip',
    ctx: { clientName: 'ANDROID', clientVersion: '20.10.38', androidSdkVersion: 35, osName: 'Android', osVersion: '15', hl: 'es', gl: 'PE' },
  },
  {
    name: 'IOS',
    clientId: '5',
    ua: 'com.google.ios.youtube/20.10.4 (iPhone16,2; U; CPU iOS 18_3_1 like Mac OS X; es_PE)',
    ctx: { clientName: 'IOS', clientVersion: '20.10.4', deviceMake: 'Apple', deviceModel: 'iPhone16,2', osName: 'iPhone', osVersion: '18.3.1.22D72', hl: 'es', gl: 'PE' },
  },
  {
    name: 'ANDROID_VR',
    clientId: '28',
    ua: 'com.google.android.apps.youtube.vr.oculus/1.62.27 (Linux; U; Android 12L; Quest 3) gzip',
    ctx: { clientName: 'ANDROID_VR', clientVersion: '1.62.27', androidSdkVersion: 32, osName: 'Android', osVersion: '12L', deviceMake: 'Oculus', deviceModel: 'Quest 3', hl: 'es', gl: 'PE' },
  },
]
const _innertubeClientCooldown = new Map()

async function fetchInnerTubeClientStreams(client, videoId, signal = null) {
  const res = await axios.post(
    'https://www.youtube.com/youtubei/v1/player?prettyPrint=false',
    {
      videoId,
      context: { client: client.ctx },
      contentCheckOk: true,
      racyCheckOk: true,
    },
    {
      headers: {
        'Content-Type': 'application/json',
        'User-Agent': client.ua,
        'X-YouTube-Client-Name': client.clientId,
        'X-YouTube-Client-Version': client.ctx.clientVersion,
      },
      timeout: 10_000,
      signal,
      validateStatus: () => true,
    }
  )
  if (res.status !== 200 || !res.data) {
    throw new Error(`InnerTube ${client.name} HTTP ${res.status}`)
  }
  const ps = res.data.playabilityStatus
  if (ps?.status && ps.status !== 'OK') {
    throw new Error(`InnerTube ${client.name}: ${ps.status}${ps.reason ? ` (${ps.reason})` : ''}`)
  }
  const sd = res.data.streamingData || {}
  const muxed = (sd.formats || []).filter((f) => f?.url)
  const adaptive = (sd.adaptiveFormats || []).filter((f) => f?.url)
  if (!muxed.length && !adaptive.length) {
    throw new Error(`InnerTube ${client.name}: sin URLs directas`)
  }
  return { muxed, adaptive, details: res.data.videoDetails || {} }
}

async function downloadFromInnerTubeClient(client, videoId, mode, quality, signal = null, returnPathOnly = false) {
  const { muxed, adaptive, details } = await fetchInnerTubeClientStreams(client, videoId, signal)
  const clientHeaders = { 'User-Agent': client.ua }

  if (mode === 'audio') {
    const audioPick =
      adaptive
        .filter((f) => /^audio\/mp4/i.test(String(f.mimeType || '')))
        .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0] ||
      adaptive
        .filter((f) => /^audio\//i.test(String(f.mimeType || '')))
        .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0]

    if (audioPick?.url) {
      let rawFile = null
      try {
        const rawExt = /webm|opus/i.test(String(audioPick.mimeType || '')) ? '.webm' : '.m4a'
        const dl = await downloadToDiskWithHeaders(audioPick.url, { headers: clientHeaders, timeoutMs: 60_000, ext: rawExt, estimatedMB: 8, mode: 'audio', signal })
        rawFile = dl.filePath
        const mp3Out = tmpPathFor(8, `it-${Date.now()}-${randomUUID().slice(0, 6)}.mp3`)
        try {
          await transcodeAudioFile(rawFile, mp3Out, 'mp3')
          await validateMediaFile(mp3Out, 'audio')
          return resolveMediaReturn(mp3Out, { returnPathOnly, mime: 'audio/mpeg', ext: '.mp3', source: `innertube-${client.name.toLowerCase()}`, title: details.title })
        } catch {
          await fsPromises.unlink(mp3Out).catch(() => {})
          const kept = rawFile
          rawFile = null
          return resolveMediaReturn(kept, { returnPathOnly, mime: rawExt === '.m4a' ? 'audio/mp4' : 'audio/webm', ext: rawExt, source: `innertube-${client.name.toLowerCase()}`, title: details.title })
        }
      } catch (err) {
        if (signal?.aborted) throw err
      } finally {
        if (rawFile) await fsPromises.unlink(rawFile).catch(() => {})
      }
    }

    const muxAudioSource = muxed.find((f) => /video\/mp4/i.test(String(f.mimeType || '')) && (!f.contentLength || Number(f.contentLength) <= 65 * 1024 * 1024))
    if (!muxAudioSource?.url) throw new Error(`InnerTube ${client.name}: sin stream de audio válido`)
    let muxFile = null
    try {
      const dl = await downloadToDiskWithHeaders(muxAudioSource.url, { headers: clientHeaders, timeoutMs: 90_000, maxBytes: 70 * 1024 * 1024, ext: '.mp4', estimatedMB: 25, mode: 'video', signal })
      muxFile = dl.filePath
      const mp3Out = tmpPathFor(8, `it-${Date.now()}-${randomUUID().slice(0, 6)}.mp3`)
      await transcodeAudioFile(muxFile, mp3Out, 'mp3')
      await validateMediaFile(mp3Out, 'audio')
      return resolveMediaReturn(mp3Out, { returnPathOnly, mime: 'audio/mpeg', ext: '.mp3', source: `innertube-${client.name.toLowerCase()}`, title: details.title })
    } finally {
      if (muxFile) await fsPromises.unlink(muxFile).catch(() => {})
    }
  }

  const targetH = parseInt(normalizeVideoQuality(quality), 10) || 720
  const maxStreamBytes = 90 * 1024 * 1024

  const progPick = muxed
    .filter((f) => /video\/mp4/i.test(String(f.mimeType || '')))
    .sort((a, b) => {
      const ah = Number(a.height || 0), bh = Number(b.height || 0)
      const aScore = ah <= targetH ? ah + 10000 : 10000 - ah
      const bScore = bh <= targetH ? bh + 10000 : 10000 - bh
      return bScore - aScore
    })[0]
  const progH = Number(progPick?.height || 0)

  if (progPick?.url && progH >= targetH) {
    try {
      const dl = await downloadToDiskWithHeaders(progPick.url, { headers: clientHeaders, timeoutMs: 90_000, ext: '.mp4', estimatedMB: 35, mode: 'video', signal })
      return resolveMediaReturn(dl.filePath, { returnPathOnly, mime: 'video/mp4', ext: '.mp4', source: `innertube-${client.name.toLowerCase()}`, title: details.title, quality: `${progH}p` })
    } catch (err) {
      if (signal?.aborted) throw err
    }
  }

  const audioPick = adaptive
    .filter((f) => /^audio\/mp4/i.test(String(f.mimeType || '')) && Number(f.contentLength || 0) < 40 * 1024 * 1024)
    .sort((a, b) => Number(b.bitrate || 0) - Number(a.bitrate || 0))[0]
  const avcVideos = adaptive.filter((f) => {
    const mime = String(f.mimeType || '')
    const h = Number(f.height || 0)
    const cl = Number(f.contentLength || 0)
    return /video\/mp4/i.test(mime) && /avc1/i.test(mime) && h > 0 && (!cl || cl < maxStreamBytes)
  })
  const videoPick =
    avcVideos
      .filter((f) => Number(f.height || 0) <= targetH)
      .sort((a, b) => Number(b.height || 0) - Number(a.height || 0) || Number(b.bitrate || 0) - Number(a.bitrate || 0))[0] ||
    avcVideos.sort((a, b) => Number(a.height || 0) - Number(b.height || 0))[0]

  if (videoPick?.url && audioPick?.url) {
    let vPath = null
    let aPath = null
    try {
      const [vRes, aRes] = await Promise.all([
        downloadToDiskWithHeaders(videoPick.url, { headers: clientHeaders, timeoutMs: 30_000, maxBytes: maxStreamBytes, ext: '.mp4', estimatedMB: 45, mode: 'video', signal }),
        downloadToDiskWithHeaders(audioPick.url, { headers: clientHeaders, timeoutMs: 25_000, maxBytes: 45 * 1024 * 1024, ext: '.m4a', estimatedMB: 8, mode: 'audio', signal }),
      ])
      vPath = vRes.filePath
      aPath = aRes.filePath
      const muxedPath = await muxVideoAudioFiles(vPath, aPath)
      return resolveMediaReturn(muxedPath, { returnPathOnly, mime: 'video/mp4', ext: '.mp4', source: `innertube-${client.name.toLowerCase()}`, title: details.title, quality: `${videoPick.height}p` })
    } catch (err) {
      if (signal?.aborted) throw err
    } finally {
      if (vPath) await fsPromises.unlink(vPath).catch(() => {})
      if (aPath) await fsPromises.unlink(aPath).catch(() => {})
    }
  }

  if (!progPick?.url) throw new Error(`InnerTube ${client.name}: sin formato MP4 progresivo`)

  const dl = await downloadToDiskWithHeaders(progPick.url, { headers: clientHeaders, timeoutMs: 120_000, ext: '.mp4', estimatedMB: 35, mode: 'video', signal })
  return resolveMediaReturn(dl.filePath, {
    returnPathOnly,
    mime: 'video/mp4',
    ext: '.mp4',
    source: `innertube-${client.name.toLowerCase()}`,
    title: details.title,
    quality: progH ? `${progH}p` : '360p',
  })
}

export async function downloadByInnerTubeDirect(videoUrl, mode = 'audio', quality = '720', { signal = null, returnPathOnly = false } = {}) {
  const vid = extractYoutubeId(videoUrl)
  if (!vid) throw new Error('InnerTube: URL de YouTube inválida')

  const now = Date.now()
  const activeClients = INNERTUBE_CLIENTS.filter((c) => (now >= (_innertubeClientCooldown.get(c.name) || 0)))
  const orderedClients = activeClients.length ? activeClients : INNERTUBE_CLIENTS

  let lastErr = null
  for (const client of orderedClients) {
    if (signal?.aborted) throw new Error('InnerTube: cancelado')
    try {
      const res = await downloadFromInnerTubeClient(client, vid, mode, quality, signal, returnPathOnly)
      _innertubeClientCooldown.delete(client.name)
      return res
    } catch (err) {
      if (signal?.aborted) throw err
      if (/LOGIN_REQUIRED|HTTP 403/i.test(String(err?.message || ''))) {
        _innertubeClientCooldown.set(client.name, Date.now() + 180_000)
      }
      lastErr = err
    }
  }
  throw lastErr || new Error('InnerTube falló en todos los clientes')
}

// ─── Búsqueda propia resiliente (sin depender de EVOGB/OrbitX) ────────────────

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
  if (Array.isArray(value.runs)) return value.runs.map((r) => r?.text || '').join('')
  return ''
}

function walkNode(node, callback) {
  if (!node || typeof node !== 'object') return
  callback(node)
  if (Array.isArray(node)) {
    for (const x of node) walkNode(x, callback)
    return
  }
  for (const v of Object.values(node)) walkNode(v, callback)
}

function mapVideoRenderer(renderer) {
  const id = renderer?.videoId
  if (!id) return null
  const title = cleanTitle(textFromRuns(renderer.title))
  if (!title) return null
  const author =
    textFromRuns(renderer.ownerText) ||
    textFromRuns(renderer.longBylineText) ||
    textFromRuns(renderer.shortBylineText) ||
    'Desconocido'
  const duration =
    renderer.lengthText?.simpleText ||
    renderer.thumbnailOverlays?.find((o) => o?.thumbnailOverlayTimeStatusRenderer)
      ?.thumbnailOverlayTimeStatusRenderer?.text?.simpleText ||
    'N/A'
  const viewRaw = renderer.viewCountText?.simpleText || textFromRuns(renderer.shortViewCountText) || ''
  const views = Number(viewRaw.replace(/[^\d]/g, '') || 0)
  const ago = textFromRuns(renderer.publishedTimeText) || 'N/A'
  const thumbs = renderer.thumbnail?.thumbnails || []
  const thumbnail = thumbs[thumbs.length - 1]?.url || `https://i.ytimg.com/vi/${id}/hqdefault.jpg`
  return {
    id,
    title,
    url: `https://youtu.be/${id}`,
    thumbnail,
    duration,
    views,
    ago,
    author: cleanTitle(author),
  }
}

export async function searchInnerTube(query, limit = 10) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Búsqueda vacía')

  const res = await axios.post(
    'https://www.youtube.com/youtubei/v1/search?prettyPrint=false',
    {
      context: {
        client: { clientName: 'WEB', clientVersion: '2.20250101.00.00', hl: 'es', gl: 'PE' },
      },
      query: text,
    },
    {
      headers: {
        'User-Agent': SCRAPER_UA,
        'Content-Type': 'application/json',
        'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
      },
      timeout: 12_000,
    }
  )

  const videos = []
  walkNode(res.data, (node) => {
    if (videos.length >= limit) return
    if (node?.videoRenderer) {
      const info = mapVideoRenderer(node.videoRenderer)
      if (info && !videos.some((v) => v.id === info.id)) videos.push(info)
    }
  })

  if (!videos.length) throw new Error('InnerTube search: sin resultados')
  return videos
}

export async function searchMp3Juice(query, limit = 10) {
  const text = String(query || '').trim()
  if (!text) throw new Error('Búsqueda vacía')
  const res = await axios.get(`https://wwd.mp3juice.blog/search.php?q=${encodeURIComponent(text)}`, {
    headers: { 'User-Agent': SCRAPER_UA, Accept: 'application/json' },
    timeout: 10_000,
  })
  const items = Array.isArray(res.data?.items) ? res.data.items : []
  const videos = items
    .filter((v) => v?.id && /^[a-zA-Z0-9_-]{11}$/.test(String(v.id)))
    .slice(0, limit)
    .map((v) => ({
      id: v.id,
      title: cleanTitle(v.title || `YouTube ${v.id}`),
      url: `https://youtu.be/${v.id}`,
      thumbnail: `https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`,
      duration: v.duration || 'N/A',
      views: 0,
      ago: 'N/A',
      author: cleanTitle(v.channelTitle || 'Desconocido'),
    }))
  if (!videos.length) throw new Error('mp3juice search: sin resultados')
  return videos
}
