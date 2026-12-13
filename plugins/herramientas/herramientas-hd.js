import axios from 'axios'
import FormData from 'form-data'
import sharp from 'sharp'
import { fileTypeFromBuffer } from 'file-type'

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║                 UPSCALE / MEJORADOR HD MULTI-MOTOR                       ║
// ║  1. iLoveIMG AI     (iloveimg.com/upscale-image — 2x/4x rápido)          ║
// ║  2. ImgLarger AI    (get1.imglarger.com — super-resolución 2x/4x)        ║
// ║  3. Finegrain AI    (HuggingFace Gradio — restauración por difusión)     ║
// ║  4. Sharp Lanczos3+ (respaldo local de emergencia si todo falla)         ║
// ╚══════════════════════════════════════════════════════════════════════════╝

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
const MAX_INPUT_PIXELS = 40_000_000
const MAX_REMOTE_SIDE = 2048
const MAX_WA_IMAGE_BYTES = 8 * 1024 * 1024

function formatKB(bytes) {
  if (!bytes) return '0 KB'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${(bytes / 1024).toFixed(1)} KB`
}

/**
 * Normaliza la imagen de entrada (corrige orientación EXIF, convierte WebP/formatos
 * poco compatibles a PNG/JPEG limpio y limita dimensiones excesivas para APIs remotas).
 */
async function prepareInputImage(rawBuffer) {
  const inputSharp = sharp(rawBuffer, { limitInputPixels: MAX_INPUT_PIXELS })
  const rawMeta = await inputSharp.metadata()
  if (!rawMeta?.width || !rawMeta?.height) {
    throw new Error('El archivo no es una imagen válida o está corrupto.')
  }

  let pipeline = sharp(rawBuffer, { limitInputPixels: MAX_INPUT_PIXELS }).rotate()
  const rotatedMeta = await pipeline.metadata()
  const origW = rotatedMeta.width || rawMeta.width
  const origH = rotatedMeta.height || rawMeta.height

  const maxSide = Math.max(origW, origH)
  if (maxSide > MAX_REMOTE_SIDE) {
    pipeline = pipeline.resize({
      width: MAX_REMOTE_SIDE,
      height: MAX_REMOTE_SIDE,
      fit: 'inside',
      withoutEnlargement: true,
    })
  }

  const preservePng = Boolean(rawMeta.hasAlpha)
  const cleanBuffer = preservePng
    ? await pipeline.png({ compressionLevel: 8 }).toBuffer()
    : await pipeline.jpeg({ quality: 94, mozjpeg: true }).toBuffer()

  const cleanMeta = await sharp(cleanBuffer, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()
  return {
    buffer: cleanBuffer,
    origWidth: origW,
    origHeight: origH,
    workWidth: cleanMeta.width,
    workHeight: cleanMeta.height,
    ext: preservePng ? 'png' : 'jpg',
    mime: preservePng ? 'image/png' : 'image/jpeg',
  }
}

/**
 * Valida que el buffer devuelto por un motor sea una imagen real y calcula su metadata.
 */
async function validateUpscaledBuffer(buf, minWidth = 0) {
  if (!Buffer.isBuffer(buf) || buf.length < 1000) {
    throw new Error('Respuesta vacía o demasiado pequeña')
  }
  const meta = await sharp(buf, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()
  if (!meta?.width || !meta?.height) {
    throw new Error('Buffer devuelto no decodifica como imagen')
  }
  if (minWidth > 0 && meta.width < minWidth) {
    throw new Error(`El motor devolvió resolución menor (${meta.width}x${meta.height})`)
  }
  return meta
}

// ── Motor 1: iLoveIMG AI (web scraper sin API key) ──────────────────────────
async function upscaleWithILoveImg(prep, requestedScale) {
  const pageRes = await axios.get('https://www.iloveimg.com/upscale-image', {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8' },
    timeout: 15_000,
  })
  const html = typeof pageRes.data === 'string' ? pageRes.data : ''
  const token = html.match(/"token"\s*:\s*"(eyJ[^"]+)"/)?.[1]
  const taskId = html.match(/ilovepdfConfig\.taskId\s*=\s*'([^']+)'/)?.[1]
    || html.match(/"taskId"\s*:\s*"([^"]+)"/)?.[1]
  const serversMatch = html.match(/"servers"\s*:\s*(\[[^\]]+\])/)?.[1]

  if (!token || !taskId) {
    throw new Error('iLoveIMG: no se pudo extraer token/taskId de sesión')
  }

  let servers = ['api1g']
  try {
    const parsed = serversMatch ? JSON.parse(serversMatch) : []
    if (Array.isArray(parsed) && parsed.length) servers = parsed
  } catch {}

  const shuffled = [...new Set(servers)].sort(() => Math.random() - 0.5)
  const candidateHosts = shuffled
    .slice(0, 2)
    .map(s => (s.includes('.') ? s : `${s}.iloveimg.com`))

  const authHeaders = {
    Authorization: `Bearer ${token}`,
    'User-Agent': UA,
    Origin: 'https://www.iloveimg.com',
    Referer: 'https://www.iloveimg.com/',
  }

  const filename = `image.${prep.ext}`
  let server = candidateHosts[0]
  let serverFilename = null
  let lastUpErr = null

  for (const host of candidateHosts) {
    try {
      const upForm = new FormData()
      upForm.append('name', filename)
      upForm.append('chunk', '0')
      upForm.append('chunks', '1')
      upForm.append('task', taskId)
      upForm.append('preview', '1')
      upForm.append('pdfinfo', '0')
      upForm.append('pdfforms', '0')
      upForm.append('pdfresetforms', '0')
      upForm.append('v', 'web.0')
      upForm.append('file', prep.buffer, { filename, contentType: prep.mime })

      const upRes = await axios.post(`https://${host}/v1/upload`, upForm, {
        headers: { ...upForm.getHeaders(), ...authHeaders },
        maxBodyLength: Infinity,
        timeout: 25_000,
      })
      if (upRes.data?.server_filename) {
        server = host
        serverFilename = upRes.data.server_filename
        break
      }
    } catch (e) {
      lastUpErr = e
    }
  }

  if (!serverFilename) {
    throw lastUpErr || new Error('iLoveIMG: fallo al subir la imagen al nodo')
  }

  // Intentar escala pedida (4x -> si el servidor rechaza por tamaño, reintentar 2x)
  const scaleAttempts = requestedScale === 4 && Math.max(prep.workWidth, prep.workHeight) > 900
    ? [2]
    : requestedScale === 4
      ? [4, 2]
      : [2]

  let usedScale = scaleAttempts[0]
  let procOk = false
  let lastProcErr = null

  for (const sc of scaleAttempts) {
    try {
      const procForm = new FormData()
      procForm.append('task', taskId)
      procForm.append('tool', 'upscaleimage')
      procForm.append('packaged_filename', 'upscaled')
      procForm.append('files[0][server_filename]', serverFilename)
      procForm.append('files[0][filename]', filename)
      procForm.append('multiplier', String(sc))
      procForm.append('v', 'web.0')

      const procRes = await axios.post(`https://${server}/v1/process`, procForm, {
        headers: { ...procForm.getHeaders(), ...authHeaders },
        timeout: 65_000,
      })
      if (procRes.data?.status === 'TaskSuccess' || procRes.status === 200) {
        usedScale = sc
        procOk = true
        break
      }
    } catch (e) {
      lastProcErr = e
    }
  }

  if (!procOk) {
    throw lastProcErr || new Error('iLoveIMG: el procesamiento falló')
  }

  const dlRes = await axios.get(`https://${server}/v1/download/${taskId}`, {
    headers: authHeaders,
    responseType: 'arraybuffer',
    timeout: 35_000,
  })
  const outBuf = Buffer.from(dlRes.data)
  const outMeta = await validateUpscaledBuffer(outBuf, prep.workWidth)
  return { buffer: outBuf, meta: outMeta, engine: `iLoveIMG AI (${usedScale}x)` }
}

// ── Motor 2: ImgLarger AI (super-resolución 2x / 4x sin API key) ────────────
async function upscaleWithImgLarger(prep, requestedScale) {
  const maxSide = Math.max(prep.workWidth, prep.workHeight)
  const scaleRadio = requestedScale === 4 && maxSide <= 900 ? '4' : '2'

  const form = new FormData()
  form.append('myfile', prep.buffer, { filename: `image.${prep.ext}`, contentType: prep.mime })
  form.append('scaleRadio', scaleRadio)

  const headers = {
    'User-Agent': UA,
    Origin: 'https://imglarger.com',
    Referer: 'https://imglarger.com/',
  }

  const upRes = await axios.post('https://get1.imglarger.com/api/UpscalerNew/UploadNew', form, {
    headers: { ...form.getHeaders(), ...headers },
    maxBodyLength: Infinity,
    timeout: 20_000,
  })

  const code = upRes.data?.data?.code
  if (upRes.data?.code !== 200 || !code) {
    throw new Error(`ImgLarger: subida rechazada (${upRes.data?.msg || upRes.status})`)
  }

  for (let i = 0; i < 24; i++) {
    await new Promise((r) => setTimeout(r, 1500))
    const poll = await axios.post(
      'https://get1.imglarger.com/api/UpscalerNew/CheckStatusNew',
      { code, scaleRadio: Number(scaleRadio) },
      { headers: { ...headers, 'Content-Type': 'application/json' }, timeout: 15_000 },
    )
    const status = poll.data?.data?.status
    if (status === 'success' && poll.data?.data?.downloadUrls?.[0]) {
      const imgRes = await axios.get(poll.data.data.downloadUrls[0], {
        responseType: 'arraybuffer',
        timeout: 30_000,
      })
      const outBuf = Buffer.from(imgRes.data)
      const outMeta = await validateUpscaledBuffer(outBuf, prep.workWidth)
      return { buffer: outBuf, meta: outMeta, engine: `ImgLarger AI (${scaleRadio}x)` }
    }
    if (status === 'failed' || (poll.data?.code && poll.data.code !== 200)) {
      throw new Error(`ImgLarger: tarea falló (${status || poll.data?.msg || 'unknown'})`)
    }
  }
  throw new Error('ImgLarger: tiempo de espera agotado en cola')
}

// ── Motor 3: Finegrain AI Enhancer (HuggingFace Gradio) ─────────────────────
async function upscaleWithFinegrain(prep, requestedScale) {
  const base = 'https://finegrain-finegrain-image-enhancer.hf.space'
  const factor = requestedScale === 4 && Math.max(prep.workWidth, prep.workHeight) <= 700 ? 4 : 2

  const uf = new FormData()
  uf.append('files', prep.buffer, { filename: `image.${prep.ext}`, contentType: prep.mime })
  const uRes = await axios.post(`${base}/gradio_api/upload`, uf, {
    headers: { ...uf.getHeaders(), 'User-Agent': UA },
    maxBodyLength: Infinity,
    timeout: 20_000,
  })
  const uploadedPath = uRes.data?.[0]
  if (!uploadedPath) throw new Error('Finegrain: fallo al subir imagen')

  const callRes = await axios.post(
    `${base}/gradio_api/call/process`,
    {
      data: [
        {
          path: uploadedPath,
          orig_name: `image.${prep.ext}`,
          mime_type: prep.mime,
          meta: { _type: 'gradio.FileData' },
        },
        'high resolution, sharp natural details',
        'blurry, noise, artifacts, low quality, distortion',
        42,
        factor,
        0.85,
        1.0,
        6,
        112,
        144,
        0.22,
        12,
        'DDIM',
      ],
    },
    { headers: { 'User-Agent': UA }, timeout: 20_000 },
  )

  const eventId = callRes.data?.event_id
  if (!eventId) throw new Error('Finegrain: no devolvió event_id')

  const sseRes = await axios.get(`${base}/gradio_api/call/process/${eventId}`, {
    headers: { 'User-Agent': UA },
    timeout: 65_000,
  })

  const rawSse = String(sseRes.data || '')
  const blocks = rawSse.split(/\r?\n\r?\n/)
  let resultUrl = null
  let errMsg = null

  for (const block of blocks) {
    const ev = block.match(/^event:\s*(.+)$/m)?.[1]?.trim()
    const dataLine = block.match(/^data:\s*(.+)$/m)?.[1]?.trim()
    if (ev === 'error') {
      errMsg = dataLine || 'Gradio error'
    } else if (ev === 'complete' && dataLine) {
      try {
        const parsed = JSON.parse(dataLine)
        const pair = parsed?.[0]
        resultUrl = pair?.[1]?.url || pair?.[0]?.url || null
      } catch {}
    }
  }

  if (!resultUrl) {
    throw new Error(`Finegrain: sin URL de salida${errMsg ? ` (${errMsg})` : ''}`)
  }

  const dlRes = await axios.get(resultUrl, {
    headers: { 'User-Agent': UA },
    responseType: 'arraybuffer',
    timeout: 30_000,
  })
  const rawOut = Buffer.from(dlRes.data)
  // Gradio suele devolver .webp; convertir a PNG/JPEG compatible con WhatsApp photo
  const converted = prep.ext === 'png'
    ? await sharp(rawOut, { limitInputPixels: MAX_INPUT_PIXELS }).png({ compressionLevel: 8 }).toBuffer()
    : await sharp(rawOut, { limitInputPixels: MAX_INPUT_PIXELS }).jpeg({ quality: 94, mozjpeg: true }).toBuffer()
  const outMeta = await validateUpscaledBuffer(converted, prep.workWidth)
  return { buffer: converted, meta: outMeta, engine: `Finegrain AI (${factor}x)` }
}

// ── Motor 4: Respaldo local Sharp Lanczos3 + Micro-nitidez ──────────────────
async function upscaleWithSharpFallback(prep, requestedScale) {
  const maxDim = Math.max(prep.workWidth, prep.workHeight)
  const targetFactor = requestedScale === 4 && maxDim <= 800 ? 4 : 2
  const maxAllowed = 3200
  const targetW = Math.min(maxAllowed, Math.round(prep.workWidth * targetFactor))
  const targetH = Math.min(maxAllowed, Math.round(prep.workHeight * targetFactor))

  let pipeline = sharp(prep.buffer, { limitInputPixels: MAX_INPUT_PIXELS })
    .resize(targetW, targetH, { kernel: sharp.kernel.lanczos3, fit: 'inside' })
    .sharpen({ sigma: 1.0, m1: 0.7, m2: 1.8 })

  const outBuf = prep.ext === 'png'
    ? await pipeline.png({ compressionLevel: 8 }).toBuffer()
    : await pipeline.jpeg({ quality: 94, mozjpeg: true }).toBuffer()

  const outMeta = await validateUpscaledBuffer(outBuf)
  return { buffer: outBuf, meta: outMeta, engine: 'Sharp Lanczos3+ (Local)' }
}

/**
 * Ejecuta la cascada de motores y ajusta el formato final para entrega segura en WhatsApp.
 */
export async function enhanceImageBuffer(rawBuffer, { scale = 'auto' } = {}) {
  const prep = await prepareInputImage(rawBuffer)
  const maxDim = Math.max(prep.workWidth, prep.workHeight)
  const desiredScale = scale === 4 || scale === '4'
    ? 4
    : scale === 2 || scale === '2'
      ? 2
      : (maxDim <= 512 ? 4 : 2)

  const engines = [
    { name: 'iLoveIMG', run: () => upscaleWithILoveImg(prep, desiredScale) },
    { name: 'ImgLarger', run: () => upscaleWithImgLarger(prep, desiredScale) },
    { name: 'Finegrain', run: () => upscaleWithFinegrain(prep, desiredScale) },
    { name: 'SharpLocal', run: () => upscaleWithSharpFallback(prep, desiredScale) },
  ]

  let result = null
  const errors = []

  for (const engine of engines) {
    try {
      result = await engine.run()
      if (result?.buffer?.length) break
    } catch (e) {
      errors.push(`${engine.name}: ${e.message}`)
      console.warn(`[hd] ${engine.name} falló: ${e.message}`)
    }
  }

  if (!result?.buffer) {
    throw new Error(errors.join(' | ') || 'Todos los motores fallaron')
  }

  let finalBuf = result.buffer
  let finalMeta = result.meta

  // Garantizar peso seguro para WhatsApp sin perder resolución HD
  if (finalBuf.length > MAX_WA_IMAGE_BYTES) {
    finalBuf = await sharp(finalBuf, { limitInputPixels: MAX_INPUT_PIXELS })
      .jpeg({ quality: 93, mozjpeg: true })
      .toBuffer()
    finalMeta = await sharp(finalBuf, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()
  }

  const ft = await fileTypeFromBuffer(finalBuf).catch(() => null)
  const mimetype = ft?.mime || (finalMeta.format === 'png' ? 'image/png' : 'image/jpeg')

  return {
    buffer: finalBuf,
    mimetype,
    engine: result.engine,
    origWidth: prep.origWidth,
    origHeight: prep.origHeight,
    outWidth: finalMeta.width,
    outHeight: finalMeta.height,
  }
}

function extractUrlFromText(text = '') {
  const m = String(text || '').match(/https?:\/\/\S+/i)
  return m ? m[0].replace(/[),.;]+$/, '') : null
}

function parseScaleArg(text = '') {
  if (/\b4x?\b/i.test(text)) return 4
  if (/\b2x?\b/i.test(text)) return 2
  return 'auto'
}

// ── Handler principal ────────────────────────────────────────────────────────
async function handler(m, { conn, usedPrefix, command, text }) {
  const q = m.quoted ? m.quoted : m
  const qMsg = q.msg || q
  const mime = qMsg.mimetype || q.mediaType || ''
  const urlArg = extractUrlFromText(text)

  const isSupportedMime = /^image\/(jpe?g|png|webp)/i.test(mime)
    || (mime === 'application/octet-stream' && /\.(jpe?g|png|webp)$/i.test(qMsg.fileName || ''))

  if (!isSupportedMime && !urlArg) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ✨ *MEJORADOR HD / REMINI* ✨\n\n` +
      ` ⌲ *Uso:* Envía o responde a una *imagen* (o sticker estático) con:\n` +
      `   ▸ \`${usedPrefix + command}\` *(escala automática)*\n` +
      `   ▸ \`${usedPrefix + command} 4x\` *(máxima ampliación)*\n` +
      `   ▸ \`${usedPrefix + command} <url>\` *(desde enlace)*\n\n` +
      `> ✧ Soporta JPG, PNG, WebP estático y documentos de imagen ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    )
  }

  if (mime === 'image/webp' && q.isAnimated) {
    return m.reply('❌ Los stickers animados no son compatibles. Envía una imagen o un sticker estático.')
  }

  await conn.sendMessage(m.chat, { react: { text: '🔍', key: m.key } }).catch(() => {})

  try {
    let imgBuffer
    if (isSupportedMime) {
      imgBuffer = await q.download()
    } else if (urlArg) {
      const dl = await axios.get(urlArg, {
        headers: { 'User-Agent': UA },
        responseType: 'arraybuffer',
        maxContentLength: 20 * 1024 * 1024,
        timeout: 20_000,
      })
      imgBuffer = Buffer.from(dl.data)
    }

    if (!Buffer.isBuffer(imgBuffer) || imgBuffer.length < 100) {
      throw new Error('No se pudo descargar la imagen original.')
    }

    await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})

    const scale = parseScaleArg(text)
    const res = await enhanceImageBuffer(imgBuffer, { scale })

    console.log(
      `[hd] ${res.engine}: ${res.origWidth}x${res.origHeight} → ${res.outWidth}x${res.outHeight} (${formatKB(res.buffer.length)})`,
    )

    const caption =
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ✨ *IMAGEN MEJORADA A HD* ✨\n\n` +
      ` ⌲ *Resolución:* ${res.origWidth}×${res.origHeight} ➜ *${res.outWidth}×${res.outHeight}*\n` +
      ` ⌲ *Tamaño:* ${formatKB(res.buffer.length)}\n` +
      ` ⌲ *Motor:* ${res.engine}\n` +
      `> ⪛✰ ${global.wm || 'IKAI-BOT By Liu'} ✰⪜\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    await conn.sendMessage(
      m.chat,
      {
        image: res.buffer,
        caption,
        mimetype: res.mimetype,
      },
      { quoted: m },
    )

    await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})
  } catch (e) {
    console.error('[hd] Error:', e.message)
    await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
    await m.reply(`❌ *Error al mejorar la imagen:*\n_${e.message}_`)
  }
}

handler.help = ['hd [2x|4x]', 'remini [2x|4x]', 'upscale [2x|4x]']
handler.tags = ['ai']
handler.command = ['upscale', 'hd', 'remini', 'mejorar']
handler.limit = true

handler.group = true

export default handler
