// ═══════════════════════════════════════════════════════════════
// 📦 STICKER PACK CREATOR — Crea stickerPackMessage nativo (Sin API externa)
//
//  Busca stickers directamente en la API interna de Sticker.ly,
//  descarga WebP en paralelo acotado, crea ZIP bundle, encripta con
//  HKDF "Sticker Pack", sube al CDN y envía stickerPackMessage nativo.
//
//  .packly <búsqueda>       → Busca y envía hasta 3 packs nativos
//  .packly <búsqueda> <n°>  → Envía un pack específico de los resultados
// ═══════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'
import sharp from 'sharp'
import crypto from 'crypto'
import fs from 'fs/promises'
import os from 'os'
import path from 'path'
import { zip } from 'fflate'

import {
  encryptedStream,
  getMediaKeys,
  generateMessageIDV2,
  MEDIA_PATH_MAP,
  MEDIA_HKDF_KEY_MAPPING
} from 'baileys'

// ══════════════════════════════════════════════════════════════
// 🔑 REGISTRAR MEDIA TYPES PARA STICKER PACK
// ══════════════════════════════════════════════════════════════

if (!MEDIA_PATH_MAP['sticker-pack']) {
  MEDIA_PATH_MAP['sticker-pack'] = '/mms/sticker-pack'
}
if (!MEDIA_PATH_MAP['sticker-pack-thumbnail']) {
  MEDIA_PATH_MAP['sticker-pack-thumbnail'] = '/mms/thumbnail-sticker-pack'
}
if (!MEDIA_HKDF_KEY_MAPPING['sticker-pack']) {
  MEDIA_HKDF_KEY_MAPPING['sticker-pack'] = 'Sticker Pack'
}
if (!MEDIA_HKDF_KEY_MAPPING['sticker-pack-thumbnail']) {
  MEDIA_HKDF_KEY_MAPPING['sticker-pack-thumbnail'] = 'Sticker Pack Thumbnail'
}

const MAX_PACKS_PER_REQUEST = 3
const MAX_STICKERS_PER_PACK = 30
const MIN_STICKERS_PER_PACK = 3
const STICKER_CONCURRENCY = 6
const SEARCH_TIMEOUT_MS = 15000
const STICKER_TIMEOUT_MS = 12000
const QUERY_CACHE_TTL_MS = 10 * 60 * 1000
const MAX_QUERY_CACHE = 80
const OFFSET_CACHE_TTL_MS = 30 * 60 * 1000
const MAX_OFFSET_CACHE = 300
const STATIC_SKIP_MAX_BYTES = 250 * 1024
const ANIMATED_SKIP_MAX_BYTES = 650 * 1024

// ══════════════════════════════════════════════════════════════
// 🔍 BÚSQUEDA DIRECTA EN STICKER.LY (SIN API EXTERNA)
// ══════════════════════════════════════════════════════════════

const queryCache = new Map()
const searchCache = new Map()

function pruneTimedMap(map, maxEntries, ttlMs, now = Date.now()) {
  for (const [key, entry] of map) {
    if (!entry || now - entry.ts > ttlMs) {
      map.delete(key)
    }
  }
  while (map.size > maxEntries) {
    const oldestKey = map.keys().next().value
    if (oldestKey === undefined) break
    map.delete(oldestKey)
  }
}

async function mapWithConcurrency(items, concurrency, worker) {
  const results = new Array(items.length)
  let nextIndex = 0
  const workerCount = Math.min(concurrency, items.length)

  async function runWorker() {
    while (nextIndex < items.length) {
      const idx = nextIndex++
      try {
        results[idx] = { status: 'fulfilled', value: await worker(items[idx], idx) }
      } catch (reason) {
        results[idx] = { status: 'rejected', reason }
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => runWorker()))
  return results
}

async function searchPacksDirect(query) {
  const normalizedQuery = String(query || '').trim().toLowerCase()
  const now = Date.now()
  pruneTimedMap(queryCache, MAX_QUERY_CACHE, QUERY_CACHE_TTL_MS, now)

  const cached = queryCache.get(normalizedQuery)
  if (cached && now - cached.ts <= QUERY_CACHE_TTL_MS) {
    return cached.packs
  }

  const response = await fetch('https://api.sticker.ly/v4/stickerPack/smartSearch', {
    method: 'POST',
    signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
    headers: {
      'User-Agent': 'androidapp.stickerly/3.25.2 (220333QAG; U; Android 30; ms-MY; id;)',
      'Content-Type': 'application/json',
      'Accept-Encoding': 'gzip',
      'x-duid': Buffer.from(now.toString()).toString('base64')
    },
    body: JSON.stringify({
      keyword: query,
      enabledKeywordSearch: true,
      filter: {
        extendSearchResult: true,
        sortBy: 'RECOMMENDED',
        languages: ['ALL'],
        minStickerCount: MIN_STICKERS_PER_PACK,
        searchBy: 'ALL',
        stickerType: 'ALL'
      }
    })
  })

  if (!response.ok) throw new Error(`Sticker.ly HTTP error: ${response.status}`)

  const json = await response.json()
  const allPacks = json?.result?.stickerPacks || []

  // Filtrar paquetes válidos y gratuitos con al menos 3 stickers
  const mapped = allPacks
    .filter(pack =>
      !pack.isPaid &&
      Array.isArray(pack?.resourceFiles) &&
      pack.resourceFiles.length >= MIN_STICKERS_PER_PACK
    )
    .map(pack => {
      const prefix = pack.resourceUrlPrefix || ''
      const stickers = pack.resourceFiles.map(file => ({
        imageUrl: file.startsWith('http') ? file : prefix + file
      }))

      return {
        packId: pack.packId,
        name: pack.name || 'Sticker Pack',
        authorName: pack.authorName || '',
        stickerCount: stickers.length,
        stickers,
        trayUrl: pack.trayIconUrl
          ? (pack.trayIconUrl.startsWith('http') ? pack.trayIconUrl : prefix + pack.trayIconUrl)
          : null
      }
    })

  if (mapped.length > 0) {
    queryCache.set(normalizedQuery, { packs: mapped, ts: Date.now() })
    pruneTimedMap(queryCache, MAX_QUERY_CACHE, QUERY_CACHE_TTL_MS)
  }

  return mapped
}

async function fetchCoverBuffer(trayUrl) {
  if (!trayUrl) return null
  try {
    const res = await fetch(trayUrl, { signal: AbortSignal.timeout(8000) })
    if (!res.ok) return null
    const buffer = Buffer.from(await res.arrayBuffer())
    const meta = await sharp(buffer, { page: 0 }).metadata()
    if (!meta?.format) return null
    return buffer
  } catch {
    return null
  }
}

async function downloadAndConvert(imageUrl) {
  const res = await fetch(imageUrl, { signal: AbortSignal.timeout(STICKER_TIMEOUT_MS) })
  if (!res.ok) throw new Error(`HTTP ${res.status}`)

  const buffer = Buffer.from(await res.arrayBuffer())
  const meta = await sharp(buffer).metadata()
  if (!meta?.format) throw new Error('Archivo no es una imagen válida')

  const isAnimated = (meta.pages || 1) > 1
  const isNativeSize = meta.width === 512 && meta.height === 512
  const skipLimit = isAnimated ? ANIMATED_SKIP_MAX_BYTES : STATIC_SKIP_MAX_BYTES

  // Si Sticker.ly ya envía WebP 512x512 dentro del umbral de peso, evitar re-codificar
  if (meta.format === 'webp' && isNativeSize && buffer.length <= skipLimit) {
    return { buffer, isAnimated }
  }

  const quality = isAnimated ? 75 : 85
  let pipeline = sharp(buffer, { animated: isAnimated })
  if (!isNativeSize) {
    pipeline = pipeline.resize(512, 512, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 }
    })
  }
  const finalBuffer = await pipeline.webp({ quality }).toBuffer()

  return { buffer: finalBuffer, isAnimated }
}

function buildZip(files) {
  const input = {}
  for (const [name, buffer] of Object.entries(files)) {
    input[name] = [new Uint8Array(buffer), { level: 0 }]
  }
  return new Promise((resolve, reject) => {
    zip(input, (error, data) => {
      if (error) return reject(error)
      resolve(Buffer.from(data))
    })
  })
}

async function encryptWithExistingMediaKey(buffer, mediaType, mediaKey) {
  const { cipherKey, iv, macKey } = await getMediaKeys(mediaKey, mediaType)
  const aes = crypto.createCipheriv('aes-256-cbc', cipherKey, iv)
  const ciphertext = Buffer.concat([aes.update(buffer), aes.final()])
  const mac = crypto.createHmac('sha256', macKey).update(iv).update(ciphertext).digest().subarray(0, 10)
  const encPayload = Buffer.concat([ciphertext, mac])

  const encFilePath = path.join(os.tmpdir(), `${mediaType}_${crypto.randomUUID()}-enc`)
  await fs.writeFile(encFilePath, encPayload)

  return {
    encFilePath,
    mediaKey,
    fileSha256: crypto.createHash('sha256').update(buffer).digest(),
    fileEncSha256: crypto.createHash('sha256').update(encPayload).digest(),
    fileLength: buffer.length
  }
}

async function encryptAndUpload(conn, buffer, mediaType, { mediaKey = null, timeoutMs = 120000 } = {}) {
  let encFilePath = null
  try {
    const encrypted = mediaKey
      ? await encryptWithExistingMediaKey(buffer, mediaType, mediaKey)
      : await encryptedStream(buffer, mediaType)
    encFilePath = encrypted.encFilePath

    const result = await conn.waUploadToServer(encrypted.encFilePath, {
      fileEncSha256B64: encrypted.fileEncSha256.toString('base64'),
      mediaType,
      timeoutMs
    })

    if (!result?.directPath) {
      throw new Error(`Subida CDN (${mediaType}) sin directPath`)
    }

    return {
      fileSha256: encrypted.fileSha256,
      fileEncSha256: encrypted.fileEncSha256,
      mediaKey: encrypted.mediaKey,
      fileLength: encrypted.fileLength,
      directPath: result.directPath
    }
  } finally {
    if (encFilePath) await fs.unlink(encFilePath).catch(() => {})
  }
}

async function createAndSendPack(conn, jid, { name, publisher, description, stickersData, coverBuffer }) {
  const packId = crypto.randomUUID()
  const trayIconFileName = `${packId}.png`
  const zipFiles = {}
  const stickerMeta = []

  for (let i = 0; i < stickersData.length; i++) {
    const { buffer: buf, isAnimated } = stickersData[i]
    const hash = crypto.createHash('sha256').update(buf).digest('base64url')
    const fileName = `${String(i).padStart(2, '0')}_${hash}.webp`

    zipFiles[fileName] = buf
    stickerMeta.push({
      fileName,
      emojis: [],
      isAnimated: Boolean(isAnimated),
      isLottie: false,
      mimetype: 'image/webp',
      accessibilityLabel: ''
    })
  }

  // Agregar trayIcon (PNG 96x96) y generar thumbnail (WebP 252x252) desde el primer frame
  const traySource = coverBuffer || stickersData[0].buffer
  const [trayPng, thumbBuf] = await Promise.all([
    sharp(traySource, { page: 0 })
      .resize(96, 96, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .png()
      .toBuffer(),
    sharp(traySource, { page: 0 })
      .resize(252, 252, { fit: 'contain', background: { r: 0, g: 0, b: 0, alpha: 0 } })
      .webp({ quality: 80 })
      .toBuffer()
  ])

  zipFiles[trayIconFileName] = trayPng
  const imageDataHash = crypto.createHash('sha256').update(trayPng).digest('hex')

  const zipBuffer = await buildZip(zipFiles)

  const uploaded = await encryptAndUpload(conn, zipBuffer, 'sticker-pack')
  // La miniatura debe cifrarse con la misma mediaKey del pack (StickerPackMessage solo tiene 1 mediaKey)
  const thumbResult = await encryptAndUpload(conn, thumbBuf, 'sticker-pack-thumbnail', {
    mediaKey: uploaded.mediaKey
  }).catch(err => {
    console.log('[packly] Thumbnail falló (se enviará sin miniatura):', err.message)
    return null
  })

  const packObj = {
    stickerPackId: packId,
    name: String(name),
    publisher: String(publisher),
    packDescription: String(description || `Total: ${stickerMeta.length} stickers`),
    stickerPackOrigin: 1, // THIRD_PARTY

    fileSha256: uploaded.fileSha256,
    fileEncSha256: uploaded.fileEncSha256,
    mediaKey: uploaded.mediaKey,
    mediaKeyTimestamp: Math.floor(Date.now() / 1000),
    directPath: uploaded.directPath,
    fileLength: uploaded.fileLength,
    stickerPackSize: zipBuffer.length,
    imageDataHash,

    ...(thumbResult?.directPath
      ? {
          thumbnailDirectPath: thumbResult.directPath,
          thumbnailSha256: thumbResult.fileSha256,
          thumbnailEncSha256: thumbResult.fileEncSha256,
          thumbnailWidth: 252,
          thumbnailHeight: 252
        }
      : {}),

    trayIconFileName,
    stickers: stickerMeta
  }

  const stickerPackMsg = proto.Message.StickerPackMessage.fromObject(packObj)
  const message = proto.Message.create({
    stickerPackMessage: stickerPackMsg,
    messageContextInfo: {
      messageSecret: crypto.randomBytes(32)
    }
  })

  const msgId = typeof generateMessageIDV2 === 'function'
    ? generateMessageIDV2(conn.user?.id)
    : crypto.randomBytes(12).toString('hex').toUpperCase()

  await conn.relayMessage(jid, message, { messageId: msgId })
  console.log(`[packly] ✅ Pack "${name}" enviado (${stickerMeta.length} stickers)`)

  return { packId, stickerCount: stickerMeta.length }
}

// ══════════════════════════════════════════════════════════════
// 🎮 HANDLER
// ══════════════════════════════════════════════════════════════

let handler = async (m, { conn, text, usedPrefix, command }) => {
  try {
    const rawText = String(text || '').trim()
    if (!rawText) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`STICKER PACK CREATOR\`\`\`\n\n` +
        `> ⊹ *Uso:*\n` +
        `> ▸ \`${usedPrefix + command} <búsqueda>\`\n` +
        `> ▸ \`${usedPrefix + command} <búsqueda> <n°>\`\n\n` +
        `> ⊹ *Ejemplo:*\n` +
        `> ▸ \`${usedPrefix + command} anime\`\n` +
        `> ▸ \`${usedPrefix + command} gatos 2\`\n\n` +
        `> ˖⁺ _Busca en Sticker.ly y envía hasta ${MAX_PACKS_PER_REQUEST} paquetes nativos._ ⁺˖\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    // Separar si el usuario especificó un número de pack al final
    const args = rawText.split(/\s+/)
    let specificIndex = null
    if (args.length > 1 && /^\d+$/.test(args[args.length - 1])) {
      specificIndex = parseInt(args.pop(), 10) - 1
    }
    const query = args.join(' ').trim()
    if (!query) {
      return m.reply(`> ⊹ Ingresa una búsqueda válida después del comando.`)
    }

    await conn.sendMessage(m.chat, { react: { text: '🔍', key: m.key } }).catch(() => {})

    // 1. Buscar packs directamente en Sticker.ly (con caché temporal)
    const packs = await searchPacksDirect(query)
    if (!packs.length) {
      await conn.sendMessage(m.chat, { react: { text: '', key: m.key } }).catch(() => {})
      return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n> ⊹ No se encontraron packs para: *${query}*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    let packsToSend = []
    if (specificIndex !== null) {
      if (specificIndex < 0 || specificIndex >= packs.length) {
        await conn.sendMessage(m.chat, { react: { text: '', key: m.key } }).catch(() => {})
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`NÚMERO INVÁLIDO\`\`\`\n\n> ⊹ Solo hay *${packs.length}* resultados disponibles para *${query}*.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
      }
      packsToSend = [packs[specificIndex]]
    } else {
      // Rotar resultados por usuario para no repetir siempre los mismos 3 packs
      const now = Date.now()
      pruneTimedMap(searchCache, MAX_OFFSET_CACHE, OFFSET_CACHE_TTL_MS, now)
      const cacheKey = `${query.toLowerCase()}-${m.sender}`
      let offset = searchCache.get(cacheKey)?.offset || 0
      if (offset >= packs.length) offset = 0
      packsToSend = packs.slice(offset, offset + MAX_PACKS_PER_REQUEST)
      const nextOffset = offset + packsToSend.length >= packs.length ? 0 : offset + packsToSend.length
      searchCache.set(cacheKey, { offset: nextOffset, ts: now })
    }

    await conn.sendMessage(m.chat, {
      text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`DESCARGANDO PACKS\`\`\`\n\n> ⊹ *Enviando ${packsToSend.length} pack(s) de:* ${query}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    }, { quoted: m })

    // 2. Descargar stickers en paralelo acotado y enviar cada pack (máx. 3)
    let sentCount = 0
    let lastError = null

    for (let idx = 0; idx < packsToSend.length; idx++) {
      const p = packsToSend[idx]
      try {
        await conn.sendMessage(m.chat, { react: { text: '📦', key: m.key } }).catch(() => {})
        const stickers = (p.stickers || []).slice(0, MAX_STICKERS_PER_PACK)
        if (stickers.length < MIN_STICKERS_PER_PACK) continue

        const [coverBuffer, results] = await Promise.all([
          p.trayUrl && p.trayUrl !== stickers[0]?.imageUrl ? fetchCoverBuffer(p.trayUrl) : Promise.resolve(null),
          mapWithConcurrency(stickers, STICKER_CONCURRENCY, s => downloadAndConvert(s.imageUrl))
        ])

        const stickersData = []
        for (let i = 0; i < results.length; i++) {
          if (results[i].status === 'fulfilled') {
            stickersData.push(results[i].value)
          } else {
            console.log(`[packly] Sticker ${i + 1} de "${p.name}" falló:`, results[i].reason?.message || results[i].reason)
          }
        }

        if (stickersData.length < MIN_STICKERS_PER_PACK) continue

        // 3. Crear y enviar pack nativo
        await createAndSendPack(conn, m.chat, {
          name: p.name,
          publisher: p.authorName
            ? `${p.authorName} • ${global.botname || 'IKAIBOT'}`
            : `StickerPack from ${global.botname || 'IKAIBOT By Liu'}`,
          description: `Total: ${stickersData.length} stickers`,
          stickersData,
          coverBuffer: coverBuffer || stickersData[0].buffer
        })

        sentCount++
        if (idx < packsToSend.length - 1) {
          await new Promise(resolve => setTimeout(resolve, 400))
        }
      } catch (err) {
        lastError = err
        console.error(`[packly] ❌ Error con pack ${p.name}:`, err)
      }
    }

    if (sentCount === 0) {
      await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`NO SE PUDO ENVIAR\`\`\`\n\n` +
        `> ⊹ Ningún pack pudo procesarse correctamente.\n` +
        (lastError?.message ? `> ▸ \`${lastError.message}\`\n` : '') +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }).catch(() => {})
  } catch (err) {
    console.error('[packly] ❌ Error:', err)
    await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
    await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR GENERAL\`\`\`\n\n> ⊹ Ocurrió un error:\n> ▸ \`${err.message || err}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
  }
}

handler.help = ['packly <búsqueda>']
handler.tags = ['tools']
handler.command = ['packly', 'createpack', 'mkpack']
handler.limit = true

handler.group = true

export default handler