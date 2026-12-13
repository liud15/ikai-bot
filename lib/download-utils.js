/**
 * ── Utilidades compartidas para plugins de descarga ──────────────────────────
 *
 * Módulo centralizado con funciones reutilizables:
 *   1. preValidateUrl()  → Verifica Content-Length via HEAD antes de descargar
 *   2. streamToDisk()    → Descarga con pipeline() directo a disco (0 RAM)
 *   3. bufferToDisk()    → Escribe un buffer existente a disco y libera referencia
 *   4. cleanupFile()     → Elimina archivo temporal de forma segura
 *   5. resolveMediaKey() → Determina si enviar como video/audio/image/document
 *
 * Límites globales unificados:
 *   • MEDIA_MAX_BYTES:    120 MB  (videos/audio como media de WhatsApp)
 *   • DOCUMENT_MAX_BYTES: 2 GB    (cualquier archivo como documento)
 *   • MEDIA_THRESHOLD:    99 MB   (>99MB → enviar como documento automáticamente)
 */

import { createWriteStream, existsSync, mkdirSync, unlinkSync, statSync } from 'fs'
import { readFile, writeFile, unlink } from 'fs/promises'
import { pipeline } from 'stream/promises'
import { randomBytes } from 'crypto'
import { execFile } from 'child_process'
import { promisify } from 'util'
import path from 'path'
import { tmpdir } from 'os'
import { botTmpDir, botMediaDir, tmpPathFor } from './tmp.js'
import { getFfmpegBin } from './yt-scrapers.js'
import { compressThumbnailBufferToBase64 } from './yt-engine.js'

const execFileAsync = promisify(execFile)

// ── Límites globales de descarga ────────────────────────────────────────────
export const LIMITS = {
  /** Máximo para enviar como media nativa de WhatsApp (video/audio/imagen) */
  MEDIA_MAX_BYTES: 120 * 1024 * 1024,           // 120 MB
  /** Máximo para enviar como documento (archivos generales) */
  DOCUMENT_MAX_BYTES: 2 * 1024 * 1024 * 1024,   // 2 GB
  /** Umbral: si supera esto, se envía como documento en vez de media */
  MEDIA_THRESHOLD: 99 * 1024 * 1024,            // 99 MB
}

const DEFAULT_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

// Asegurar que las carpetas temporales existan
if (!existsSync(botTmpDir)) mkdirSync(botTmpDir, { recursive: true })
if (!existsSync(botMediaDir)) mkdirSync(botMediaDir, { recursive: true })

/**
 * Genera un nombre temporal único para evitar colisiones entre descargas simultáneas.
 * @param {string} [ext='.tmp'] - Extensión del archivo
 * @returns {string} Nombre tipo 'a1b2c3d4e5f6.tmp'
 */
function tmpName(ext = '.tmp') {
  return randomBytes(8).toString('hex') + ext
}

/**
 * Formatea bytes a cadena legible (ej: "1.5 GB", "340 MB")
 */
export function fmtSize(bytes) {
  if (!bytes || bytes <= 0) return 'desconocido'
  if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
  if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
  if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB'
  return bytes + ' B'
}

// ═══════════════════════════════════════════════════════════════════════════════
// 1. VALIDACIÓN PREVIA POR HTTP HEAD
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Realiza un HTTP HEAD para verificar Content-Length antes de descargar.
 * Si el HEAD falla (algunos CDN lo rechazan), retorna ok=true para no bloquear.
 *
 * @param {string} url         - URL a verificar
 * @param {number} maxBytes    - Tamaño máximo permitido en bytes
 * @param {object} [opts]      - Opciones adicionales
 * @param {number} [opts.timeout=10000]    - Timeout en ms
 * @param {object} [opts.headers={}]       - Headers adicionales
 * @returns {Promise<{ok: boolean, size: number, contentType: string, error?: string}>}
 */
export async function preValidateUrl(url, maxBytes, { timeout = 10000, headers = {} } = {}) {
  try {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeout)
    const fetch = (await import('node-fetch')).default
    const res = await fetch(url, {
      method: 'HEAD',
      signal: controller.signal,
      headers: { 'User-Agent': DEFAULT_UA, ...headers },
      redirect: 'follow',
    })
    clearTimeout(timer)

    const contentLength = parseInt(res.headers.get('content-length') || '0')
    const contentType = res.headers.get('content-type') || ''

    if (contentLength > 0 && contentLength > maxBytes) {
      return {
        ok: false,
        size: contentLength,
        contentType,
        error: `El archivo pesa *${fmtSize(contentLength)}* y supera el límite de *${fmtSize(maxBytes)}*.`,
      }
    }

    return { ok: true, size: contentLength, contentType }
  } catch {
    // HEAD falló (CDN lo rechazó, timeout, etc.) → dejar pasar
    return { ok: true, size: 0, contentType: '' }
  }
}

// ═══════════════════════════════════════════════════════════════════════════════
// 2. DESCARGA CON STREAM A DISCO
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Descarga una URL directamente a disco usando pipeline() + createWriteStream().
 * Nunca acumula datos en RAM. Verifica Content-Length en la respuesta GET
 * como segunda barrera (en caso de que HEAD no haya sido ejecutado).
 *
 * @param {string} url            - URL a descargar
 * @param {object} [opts]         - Opciones
 * @param {object} [opts.headers] - Headers HTTP adicionales
 * @param {number} [opts.maxBytes]- Tamaño máximo (default: DOCUMENT_MAX_BYTES)
 * @param {number} [opts.timeout] - Timeout en ms (default: 600000 = 10min)
 * @param {string} [opts.ext]     - Extensión del archivo temporal (default: '.tmp')
 * @param {number} [opts.estimatedMB] - MB estimados para elegir carpeta tmp
 * @returns {Promise<string>} Ruta absoluta del archivo temporal descargado
 */
export async function streamToDisk(url, {
  headers = {},
  maxBytes = LIMITS.DOCUMENT_MAX_BYTES,
  timeout = 600000,
  ext = '.tmp',
  estimatedMB = 100,
} = {}) {
  const filePath = tmpPathFor(estimatedMB, tmpName(ext))

  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), timeout)
  const fetch = (await import('node-fetch')).default

  const res = await fetch(url, {
    headers: { 'User-Agent': DEFAULT_UA, ...headers },
    signal: controller.signal,
    redirect: 'follow',
  })
  clearTimeout(timer)

  if (!res.ok) {
    throw new Error(`HTTP ${res.status}: ${res.statusText}`)
  }

  // Segunda barrera: verificar Content-Length en la respuesta GET
  const contentLength = parseInt(res.headers.get('content-length') || '0')
  if (contentLength > 0 && contentLength > maxBytes) {
    res.body?.destroy?.()
    throw new Error(`El archivo pesa *${fmtSize(contentLength)}* y supera el límite de *${fmtSize(maxBytes)}*.`)
  }

  // Verificar content-type no sea HTML (protección anti-scraping)
  const ct = res.headers.get('content-type') || ''
  if (ct.includes('text/html')) {
    res.body?.destroy?.()
    throw new Error('El servidor retornó HTML en vez del archivo. Puede estar bloqueado.')
  }

  // Stream directo a disco — 0 bytes en RAM
  await pipeline(res.body, createWriteStream(filePath))

  return filePath
}

// ═══════════════════════════════════════════════════════════════════════════════
// 3. BUFFER A DISCO (para cuando la librería retorna un buffer, ej: ytdl)
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Escribe un buffer existente a disco y retorna la ruta temporal.
 * Útil cuando una librería (como ytdl) ya retornó un buffer y necesitamos
 * sacarlo de RAM antes de enviarlo.
 *
 * @param {Buffer} buffer     - El buffer a escribir
 * @param {string} [ext='.tmp'] - Extensión del archivo
 * @returns {Promise<string>} Ruta absoluta del archivo temporal
 */
export async function bufferToDisk(buffer, ext = '.tmp') {
  const sizeMB = buffer.length / (1024 * 1024)
  const filePath = tmpPathFor(sizeMB, tmpName(ext))
  await writeFile(filePath, buffer)
  return filePath
}

// ═══════════════════════════════════════════════════════════════════════════════
// 4. LIMPIEZA DE ARCHIVOS TEMPORALES
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Elimina un archivo temporal de forma segura (async).
 * No lanza errores si el archivo no existe o no se puede borrar.
 *
 * @param {string} filePath - Ruta del archivo a eliminar
 */
export async function cleanupFile(filePath) {
  try {
    if (filePath) await unlink(filePath)
  } catch {}
}

/**
 * Versión síncrona de cleanupFile (para uso en finally).
 * @param {string} filePath
 */
export function cleanupFileSync(filePath) {
  try {
    if (filePath && existsSync(filePath)) unlinkSync(filePath)
  } catch {}
}

// ═══════════════════════════════════════════════════════════════════════════════
// 5. HELPERS
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Determina la clave de media de Baileys según MIME y tamaño.
 * Si el archivo supera MEDIA_THRESHOLD, se envía como documento.
 *
 * @param {string} mime      - Tipo MIME del archivo
 * @param {number} sizeBytes - Tamaño en bytes
 * @returns {'video'|'audio'|'image'|'document'}
 */
export function resolveMediaKey(mime, sizeBytes) {
  if (!mime || sizeBytes > LIMITS.MEDIA_THRESHOLD) return 'document'
  if (/^video\//i.test(mime)) return 'video'
  if (/^audio\//i.test(mime)) return 'audio'
  if (/^image\//i.test(mime)) return 'image'
  return 'document'
}

/**
 * Obtiene el tamaño de un archivo en disco.
 * @param {string} filePath
 * @returns {number} Tamaño en bytes (0 si no existe)
 */
export function getFileSize(filePath) {
  try {
    return statSync(filePath).size
  } catch {
    return 0
  }
}

/**
 * Construye el mensaje de error estilizado para límite de tamaño excedido.
 * @param {number} sizeBytes  - Tamaño real del archivo
 * @param {number} limitBytes - Límite máximo
 * @returns {string}
 */
export function sizeLimitMessage(sizeBytes, limitBytes) {
  return (
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ✦ \`\`\`ARCHIVO MUY GRANDE\`\`\`\n\n` +
    `> ⊹ *Tamaño:* ${fmtSize(sizeBytes)}\n` +
    `> ⊹ *Límite:* ${fmtSize(limitBytes)}\n\n` +
    `> ˖⁺ _No se puede enviar por WhatsApp._ ⁺˖\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )
}

// ═══════════════════════════════════════════════════════════════════════════════
// 6. METADATOS Y MINIATURAS DE VIDEO PARA WHATSAPP
// ═══════════════════════════════════════════════════════════════════════════════

/**
 * Extrae duración (seconds) y resolución (width, height) de un MP4 en disco usando ffmpeg.
 * Nunca lanza excepciones; devuelve 0 en los campos no detectados.
 */
export async function probeVideoMetadata(filePath) {
  if (!filePath) return { width: 0, height: 0, seconds: 0 }
  const ffmpegBin = getFfmpegBin()
  let stderr = ''
  try {
    const res = await execFileAsync(ffmpegBin, ['-hide_banner', '-i', filePath], {
      timeout: 10_000,
      maxBuffer: 1024 * 1024,
    })
    stderr = res.stderr || ''
  } catch (err) {
    stderr = err?.stderr || ''
  }

  const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
  const seconds = durMatch
    ? Math.max(0, Math.round(Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3])))
    : 0

  const videoLine = stderr.match(/Stream #0:\d+[^:]*: Video:[^\n]+/)?.[0] || ''
  const dimMatch = videoLine.match(/,\s*(\d{2,5})x(\d{2,5})(?=[\s,\[])/)
  let width = dimMatch ? Number(dimMatch[1]) : 0
  let height = dimMatch ? Number(dimMatch[2]) : 0

  const rotMatch = stderr.match(/(?:displaymatrix:\s*rotation of|rotate\s*:)\s*(-?\d+(?:\.\d+)?)/i)
  if (rotMatch && width > 0 && height > 0) {
    const deg = Math.abs(Math.round(Number(rotMatch[1]))) % 180
    if (deg === 90) {
      ;[width, height] = [height, width]
    }
  }

  return { width, height, seconds }
}

/**
 * Extrae un frame del MP4 en disco como JPEG compacto (<= 14 KB) en base64.
 */
export async function extractVideoFrameThumbnailBase64(filePath, seconds = 0) {
  if (!filePath) return undefined
  const ffmpegBin = getFfmpegBin()
  const thumbPath = path.join(tmpdir(), `ikai_vth_${randomBytes(6).toString('hex')}.jpg`)
  const seekPoints = seconds >= 2 ? ['00:00:01.0', '00:00:00.0'] : ['00:00:00.2', '00:00:00.0']

  try {
    for (const ss of seekPoints) {
      try {
        await execFileAsync(
          ffmpegBin,
          ['-y', '-ss', ss, '-i', filePath, '-vframes', '1', '-vf', 'scale=160:-2', '-q:v', '5', thumbPath],
          { timeout: 10_000 }
        )
        const jpg = await readFile(thumbPath)
        const compressed = await compressThumbnailBufferToBase64(jpg)
        if (compressed) return compressed
        if (jpg.length > 64) return jpg.toString('base64')
      } catch {}
    }
  } finally {
    await unlink(thumbPath).catch(() => {})
  }
  return undefined
}

/**
 * Completa width, height, seconds y asegura un jpegThumbnail compacto (<= 14 KB)
 * en un payload `{ video: ... }` antes de pasarlo a Baileys.
 */
export async function buildVideoMediaPayload(filePath, basePayload = {}, { meta = null, allowThumbFallback = true } = {}) {
  const probed = meta || await probeVideoMetadata(filePath)
  const out = { ...basePayload }

  const width = probed.width > 0 ? probed.width : Number(out.width || 0)
  const height = probed.height > 0 ? probed.height : Number(out.height || 0)
  const seconds = probed.seconds > 0 ? probed.seconds : Number(out.seconds || 0)

  if (width > 0 && height > 0) {
    out.width = width
    out.height = height
  }
  if (seconds > 0) {
    out.seconds = seconds
  }

  let thumb = out.jpegThumbnail
  if (thumb) {
    try {
      const thumbBuf = Buffer.isBuffer(thumb)
        ? thumb
        : (typeof thumb === 'string' ? Buffer.from(thumb, 'base64') : null)
      if (thumbBuf && thumbBuf.length > 14 * 1024) {
        thumb = (await compressThumbnailBufferToBase64(thumbBuf)) || thumb
      }
    } catch {}
  } else if (allowThumbFallback) {
    thumb = await extractVideoFrameThumbnailBase64(filePath, seconds)
  }

  if (thumb) {
    out.jpegThumbnail = thumb
  } else {
    delete out.jpegThumbnail
  }

  return out
}
