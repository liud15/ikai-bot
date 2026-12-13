import axios from 'axios'
import FormData from 'form-data'
import sharp from 'sharp'

// ╔══════════════════════════════════════════════════════════════════════════╗
// ║               ELIMINADOR DE FONDO (REMOVEBG) MULTI-MOTOR                 ║
// ║  1. iLoveIMG AI     (iloveimg.com/remove-background — rápido PNG RGBA)   ║
// ║  2. BRIA RMBG-1.4   (HuggingFace Gradio estable — PNG transparente)      ║
// ║  3. BRIA RMBG-2.0   (HuggingFace Gradio ZeroGPU — respaldo SOTA)         ║
// ╚══════════════════════════════════════════════════════════════════════════╝

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/134.0.0.0 Safari/537.36'
const MAX_INPUT_PIXELS = 40_000_000
const MAX_REMOTE_SIDE = 2048

function formatKB(bytes) {
  if (!bytes) return '0 KB'
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
  return `${(bytes / 1024).toFixed(1)} KB`
}

/**
 * Normaliza entrada (orientación EXIF, WebP -> PNG/JPEG limpio, tope 2048px).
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

  if (Math.max(origW, origH) > MAX_REMOTE_SIDE) {
    pipeline = pipeline.resize({
      width: MAX_REMOTE_SIDE,
      height: MAX_REMOTE_SIDE,
      fit: 'inside',
      withoutEnlargement: true,
    })
  }

  const usePng = Boolean(rawMeta.hasAlpha)
  const cleanBuffer = usePng
    ? await pipeline.png({ compressionLevel: 8 }).toBuffer()
    : await pipeline.jpeg({ quality: 94, mozjpeg: true }).toBuffer()

  return {
    buffer: cleanBuffer,
    origWidth: origW,
    origHeight: origH,
    ext: usePng ? 'png' : 'jpg',
    mime: usePng ? 'image/png' : 'image/jpeg',
  }
}

/**
 * Valida que el resultado sea una imagen decodificable con canal alfa (transparencia)
 * y garantiza formato PNG limpio.
 */
async function validateCutoutPng(rawOut, engineName) {
  if (!Buffer.isBuffer(rawOut) || rawOut.length < 1000) {
    throw new Error(`${engineName}: respuesta vacía o demasiado pequeña`)
  }
  const meta = await sharp(rawOut, { limitInputPixels: MAX_INPUT_PIXELS }).metadata()
  if (!meta?.width || !meta?.height) {
    throw new Error(`${engineName}: respuesta corrupta`)
  }
  if (!meta.hasAlpha) {
    throw new Error(`${engineName}: salida sin canal alfa transparente`)
  }
  const pngBuffer = meta.format === 'png'
    ? rawOut
    : await sharp(rawOut, { limitInputPixels: MAX_INPUT_PIXELS }).png({ compressionLevel: 8 }).toBuffer()

  return { buffer: pngBuffer, meta }
}

// ── Motor 1: iLoveIMG Remove Background AI (sin API key) ────────────────────
async function removeWithILoveImg(prep) {
  const pageRes = await axios.get('https://www.iloveimg.com/remove-background', {
    headers: { 'User-Agent': UA, 'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8' },
    timeout: 15_000,
  })
  const html = typeof pageRes.data === 'string' ? pageRes.data : ''
  const token = html.match(/"token"\s*:\s*"(eyJ[^"]+)"/)?.[1]
  const taskId = html.match(/ilovepdfConfig\.taskId\s*=\s*['"]([^'"]+)['"]/)?.[1]
    || html.match(/"taskId"\s*:\s*['"]([^'"]+)['"]/)?.[1]
  const serversMatch = html.match(/"servers"\s*:\s*(\[[^\]]+\])/)?.[1]

  if (!token || !taskId) {
    throw new Error('iLoveIMG: no se pudo obtener sesión')
  }

  let servers = ['api4g', 'api5g', 'api6g']
  try {
    const parsed = serversMatch ? JSON.parse(serversMatch) : []
    if (Array.isArray(parsed) && parsed.length) servers = parsed
  } catch {}

  const candidateHosts = [...new Set(servers)]
    .sort(() => Math.random() - 0.5)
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
    throw lastUpErr || new Error('iLoveIMG: fallo al subir la imagen')
  }

  const procForm = new FormData()
  procForm.append('task', taskId)
  procForm.append('tool', 'removebackgroundimage')
  procForm.append('packaged_filename', 'removebg')
  procForm.append('files[0][server_filename]', serverFilename)
  procForm.append('files[0][filename]', filename)
  procForm.append('v', 'web.0')

  const procRes = await axios.post(`https://${server}/v1/process`, procForm, {
    headers: { ...procForm.getHeaders(), ...authHeaders },
    timeout: 60_000,
  })
  if (procRes.data?.status !== 'TaskSuccess' && procRes.status !== 200) {
    throw new Error('iLoveIMG: fallo al segmentar el fondo')
  }

  const dlRes = await axios.get(`https://${server}/v1/download/${taskId}`, {
    headers: authHeaders,
    responseType: 'arraybuffer',
    timeout: 35_000,
  })

  const validated = await validateCutoutPng(Buffer.from(dlRes.data), 'iLoveIMG AI')
  return { ...validated, engine: 'iLoveIMG AI' }
}

// ── Motores 2 y 3: HuggingFace Gradio (BRIA RMBG-1.4 / RMBG-2.0) ────────────
async function removeWithGradioRmbg(prep, { engineName, baseUrl, endpointPath }) {
  const uf = new FormData()
  uf.append('files', prep.buffer, { filename: `image.${prep.ext}`, contentType: prep.mime })

  const uRes = await axios.post(`${baseUrl}/gradio_api/upload`, uf, {
    headers: { ...uf.getHeaders(), 'User-Agent': UA },
    maxBodyLength: Infinity,
    timeout: 20_000,
  })
  const uploadedPath = uRes.data?.[0]
  if (!uploadedPath) throw new Error(`${engineName}: error en subida`)

  const fileData = {
    path: uploadedPath,
    orig_name: `image.${prep.ext}`,
    mime_type: prep.mime,
    meta: { _type: 'gradio.FileData' },
  }

  const callRes = await axios.post(
    `${baseUrl}/gradio_api/call${endpointPath}`,
    { data: [fileData] },
    { headers: { 'User-Agent': UA }, timeout: 20_000 },
  )
  const eventId = callRes.data?.event_id
  if (!eventId) throw new Error(`${engineName}: no devolvió event_id`)

  const sseRes = await axios.get(`${baseUrl}/gradio_api/call${endpointPath}/${eventId}`, {
    headers: { 'User-Agent': UA },
    timeout: 60_000,
  })

  const rawSse = String(sseRes.data || '')
  const blocks = rawSse.split(/\r?\n\r?\n/)
  let pngUrl = null
  let errMsg = null

  for (const block of blocks) {
    const ev = block.match(/^event:\s*(.+)$/m)?.[1]?.trim()
    const dataLine = block.match(/^data:\s*(.+)$/m)?.[1]?.trim()
    if (ev === 'error') {
      errMsg = dataLine || 'Gradio error'
    } else if (ev === 'complete' && dataLine) {
      try {
        const parsed = JSON.parse(dataLine)
        // [ Imageslider [before, after], FileData(no_bg_image.png) ]
        pngUrl = parsed?.[1]?.url || parsed?.[0]?.url || null
      } catch {}
    }
  }

  if (!pngUrl) {
    throw new Error(`${engineName}: sin PNG transparente${errMsg ? ` (${errMsg})` : ''}`)
  }

  const dlRes = await axios.get(pngUrl, {
    headers: { 'User-Agent': UA },
    responseType: 'arraybuffer',
    timeout: 30_000,
  })
  const validated = await validateCutoutPng(Buffer.from(dlRes.data), engineName)
  return { ...validated, engine: engineName }
}

/**
 * Ejecuta la cascada de eliminación de fondo garantizando un PNG RGBA transparente válido.
 */
export async function removeBackgroundBuffer(rawBuffer) {
  const prep = await prepareInputImage(rawBuffer)
  const engines = [
    {
      name: 'iLoveIMG AI',
      run: () => removeWithILoveImg(prep),
    },
    {
      name: 'BRIA RMBG-1.4',
      run: () => removeWithGradioRmbg(prep, {
        engineName: 'BRIA RMBG-1.4 AI',
        baseUrl: 'https://briaai-bria-rmbg-1-4.hf.space',
        endpointPath: '/run',
      }),
    },
    {
      name: 'BRIA RMBG-2.0',
      run: () => removeWithGradioRmbg(prep, {
        engineName: 'BRIA RMBG-2.0 AI',
        baseUrl: 'https://briaai-bria-rmbg-2-0.hf.space',
        endpointPath: '/image',
      }),
    },
  ]

  let result = null
  const errors = []

  for (const engine of engines) {
    try {
      result = await engine.run()
      if (result?.buffer?.length) break
    } catch (e) {
      errors.push(`${engine.name}: ${e.message}`)
      console.warn(`[removebg] ${engine.name} falló: ${e.message}`)
    }
  }

  if (!result?.buffer) {
    throw new Error(errors.join(' | ') || 'Todos los motores fallaron')
  }

  return {
    buffer: result.buffer,
    engine: result.engine,
    width: result.meta.width,
    height: result.meta.height,
  }
}

function extractUrlFromText(text = '') {
  const m = String(text || '').match(/https?:\/\/\S+/i)
  return m ? m[0].replace(/[),.;]+$/, '') : null
}

function parseOutputMode(text = '') {
  const lower = String(text || '').toLowerCase()
  if (/(^|\s)(-?s|sticker)(\s|$)/i.test(lower)) return 'sticker'
  if (/(^|\s)(-?doc|documento|png)(\s|$)/i.test(lower)) return 'document'
  return 'image'
}

// ── Handler principal ────────────────────────────────────────────────────────
let handler = async (m, { conn, usedPrefix, command, text }) => {
  const q = m.quoted ? m.quoted : m
  const qMsg = q.msg || q
  const mime = qMsg.mimetype || q.mediaType || ''
  const urlArg = extractUrlFromText(text)

  const isSupportedMime = /^image\/(jpe?g|png|webp)/i.test(mime)
    || (mime === 'application/octet-stream' && /\.(jpe?g|png|webp)$/i.test(qMsg.fileName || ''))

  if (!isSupportedMime && !urlArg) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ✂️ *QUITAR FONDO (REMOVEBG)* ✂️\n\n` +
      ` ⌲ *Uso:* Envía o responde a una *imagen* o sticker estático con:\n` +
      `   ▸ \`${usedPrefix + command}\` *(vista previa rápida)*\n` +
      `   ▸ \`${usedPrefix + command} doc\` *(PNG transparente sin compresión)*\n` +
      `   ▸ \`${usedPrefix + command} sticker\` *(convertir directo a sticker)*\n` +
      `   ▸ \`${usedPrefix + command} <url>\` *(desde enlace)*\n\n` +
      `> ✧ Soporta JPG, PNG, WebP estático y documentos de imagen ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    )
  }

  if (mime === 'image/webp' && q.isAnimated) {
    return m.reply('❌ Los stickers animados no son compatibles. Envía una imagen o sticker estático.')
  }

  await conn.sendMessage(m.chat, { react: { text: '✂️', key: m.key } }).catch(() => {})

  try {
    let media
    if (isSupportedMime) {
      media = await q.download()
    } else if (urlArg) {
      const dl = await axios.get(urlArg, {
        headers: { 'User-Agent': UA },
        responseType: 'arraybuffer',
        maxContentLength: 20 * 1024 * 1024,
        timeout: 20_000,
      })
      media = Buffer.from(dl.data)
    }

    if (!Buffer.isBuffer(media) || media.length < 100) {
      throw new Error('No se pudo descargar la imagen original.')
    }

    await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})

    const res = await removeBackgroundBuffer(media)
    const mode = parseOutputMode(text)

    console.log(`[removebg] ${res.engine}: ${res.width}x${res.height} PNG (${formatKB(res.buffer.length)}) modo=${mode}`)

    const caption =
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ✨ *FONDO ELIMINADO CON ÉXITO* ✨\n\n` +
      ` ⌲ *Resolución:* ${res.width}×${res.height}\n` +
      ` ⌲ *Tamaño:* ${formatKB(res.buffer.length)}\n` +
      ` ⌲ *Motor:* ${res.engine}\n` +
      `> ✧ Tip: usa \`${usedPrefix + command} doc\` para PNG sin compresión o \`${usedPrefix + command} -s\` para sticker ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    if (mode === 'sticker') {
      const stickerBuf = await sharp(res.buffer, { limitInputPixels: MAX_INPUT_PIXELS })
        .resize(512, 512, {
          fit: 'contain',
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .webp({ quality: 92 })
        .toBuffer()

      await conn.sendMessage(m.chat, { sticker: stickerBuf }, { quoted: m })
    } else if (mode === 'document') {
      await conn.sendMessage(
        m.chat,
        {
          document: res.buffer,
          fileName: 'sin-fondo.png',
          mimetype: 'image/png',
          caption,
        },
        { quoted: m },
      )
    } else {
      await conn.sendMessage(
        m.chat,
        {
          image: res.buffer,
          mimetype: 'image/png',
          caption,
        },
        { quoted: m },
      )
    }

    await conn.sendMessage(m.chat, { react: { text: '✔️', key: m.key } }).catch(() => {})
  } catch (e) {
    console.error('[removebg] Error:', e.message)
    await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
    await m.reply(`❌ *No se pudo eliminar el fondo:*\n_${e.message}_`)
  }
}

handler.help = ['removebg [doc|-s]', 'rmbg [doc|-s]', 'quitarfondo [doc|-s]', 'nobg [doc|-s]', 'photoroom [doc|-s]']
handler.tags = ['tools']
handler.command = ['removebg', 'rmbg', 'quitarfondo', 'nobg', 'removefondo', 'photoroom']
handler.limit = true

handler.group = true

export default handler
