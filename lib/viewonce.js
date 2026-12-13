import fs from 'node:fs'
import fsp from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import {
  downloadContentFromMessage,
  extractMessageContent,
  getContentType,
  proto,
} from 'baileys'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')

export const DEFAULT_VIEWONCE_SAVE_DIR = path.join(ROOT_DIR, 'VerUnaVezGuardados')
export const MAX_VIEWONCE_BYTES = 80 * 1024 * 1024

export const VIEW_ONCE_WRAPPERS = new Set([
  'viewOnceMessage',
  'viewOnceMessageV2',
  'viewOnceMessageV2Extension',
])

export const TRANSPARENT_WRAPPERS = new Set([
  'ephemeralMessage',
  'documentWithCaptionMessage',
  'editedMessage',
  'associatedChildMessage',
  'groupStatusMessage',
  'groupStatusMessageV2',
])

const MEDIA_SPECS = {
  imageMessage: { kind: 'image', dlType: 'image', defaultMime: 'image/jpeg' },
  videoMessage: { kind: 'video', dlType: 'video', defaultMime: 'video/mp4' },
  audioMessage: { kind: 'audio', dlType: 'audio', defaultMime: 'audio/ogg; codecs=opus' },
}

const IGNORED_META_KEYS = new Set([
  'senderKeyDistributionMessage',
  'messageContextInfo',
])

function escapeRegExp(str = '') {
  return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

export function sanitizeViewOnceId(value = '') {
  return String(value || '')
    .replace(/[^a-zA-Z0-9_-]/g, '_')
    .slice(0, 80)
}

export function normalizeMediaLength(value) {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (typeof value === 'bigint') return Number(value)
  if (value && typeof value.toNumber === 'function') return value.toNumber()
  const n = Number(value?.toString?.() ?? value)
  return Number.isFinite(n) ? n : 0
}

/**
 * Checks that a WhatsApp mediaKey is present and non-empty so Baileys never
 * fails with "Cannot derive from empty media key".
 */
export function isNonEmptyMediaKey(mediaKey) {
  if (!mediaKey) return false
  if (typeof mediaKey === 'string') return mediaKey.trim().length > 0
  if (Buffer.isBuffer(mediaKey) || ArrayBuffer.isView(mediaKey)) {
    return mediaKey.byteLength > 0
  }
  if (Array.isArray(mediaKey)) return mediaKey.length > 0
  if (typeof mediaKey === 'object') {
    if (Array.isArray(mediaKey.data)) return mediaKey.data.length > 0
    return Object.keys(mediaKey).length > 0
  }
  return false
}

export function hasValidStreamKeys(node) {
  if (!node || typeof node !== 'object') return false
  return Boolean(isNonEmptyMediaKey(node.mediaKey) && (node.url || node.directPath))
}

/**
 * Walks nested wrapper messages to locate an embedded `contextInfo`.
 */
export function extractContextInfo(rawMsg) {
  if (!rawMsg || typeof rawMsg !== 'object') return null
  let cur = rawMsg
  for (let i = 0; i < 6 && cur && typeof cur === 'object'; i++) {
    const keys = Object.keys(cur).filter(k => !IGNORED_META_KEYS.has(k))
    if (!keys.length) break
    const k = keys[0]
    const inner = cur[k]
    if (inner?.contextInfo) return inner.contextInfo
    if ((VIEW_ONCE_WRAPPERS.has(k) || TRANSPARENT_WRAPPERS.has(k)) && inner?.message) {
      cur = inner.message
      continue
    }
    break
  }
  return null
}

/**
 * Walks nested wrapper messages to locate an embedded contextInfo.quotedMessage.
 */
export function extractQuotedRawMessage(rawMsg) {
  return extractContextInfo(rawMsg)?.quotedMessage || null
}

/**
 * Unwraps viewOnceMessage / viewOnceMessageV2 / viewOnceMessageV2Extension and
 * nested wrappers (ephemeral, edited, etc.) into normalized media metadata.
 */
export function unwrapViewOncePayload(rawMsg, wrapperNode = null) {
  let isViewOnce = Boolean(
    wrapperNode?.msg?.viewOnce === true ||
    wrapperNode?.fakeObj?.key?.isViewOnce === true ||
    wrapperNode?.key?.isViewOnce === true ||
    (wrapperNode?.mtype && VIEW_ONCE_WRAPPERS.has(wrapperNode.mtype))
  )

  let cur = rawMsg && typeof rawMsg === 'object' ? rawMsg : null
  for (let i = 0; i < 6 && cur && typeof cur === 'object'; i++) {
    const keys = Object.keys(cur).filter(k => !IGNORED_META_KEYS.has(k))
    if (!keys.length) break
    const topKey = keys[0]
    if (VIEW_ONCE_WRAPPERS.has(topKey)) {
      isViewOnce = true
      if (cur[topKey]?.message) {
        cur = cur[topKey].message
        continue
      }
    }
    if (TRANSPARENT_WRAPPERS.has(topKey) && cur[topKey]?.message) {
      cur = cur[topKey].message
      continue
    }
    break
  }

  let innerKey = ''
  let innerNode = null
  let extractedConvText = ''
  if (cur && typeof cur === 'object') {
    let extracted = cur
    try {
      extracted = extractMessageContent(cur) || cur
    } catch (_) {}
    const candKey = (typeof getContentType === 'function' ? getContentType(extracted) : '')
      || Object.keys(extracted).find(k => !IGNORED_META_KEYS.has(k))
      || ''
    if (candKey === 'conversation' && typeof extracted.conversation === 'string') {
      innerKey = 'conversation'
      extractedConvText = extracted.conversation
    } else if (candKey && extracted[candKey] && typeof extracted[candKey] === 'object') {
      innerKey = candKey
      innerNode = extracted[candKey]
    }
  }

  if (innerNode?.viewOnce === true) isViewOnce = true

  let specKey = MEDIA_SPECS[innerKey] ? innerKey : ''
  if (!specKey && wrapperNode?.mediaType && MEDIA_SPECS[wrapperNode.mediaType]) {
    specKey = wrapperNode.mediaType
  } else if (!specKey && wrapperNode?.mtype && MEDIA_SPECS[wrapperNode.mtype]) {
    specKey = wrapperNode.mtype
  }

  if (!specKey && (innerKey === 'conversation' || innerKey === 'extendedTextMessage')) {
    const rawText = innerKey === 'conversation'
      ? (extractedConvText || (typeof cur?.conversation === 'string' ? cur.conversation : '') || wrapperNode?.text || '')
      : (innerNode?.text || wrapperNode?.text || '')
    const textContent = String(rawText || '').trim()
    return {
      found: Boolean(textContent),
      isViewOnce,
      kind: textContent ? 'text' : null,
      mediaKeyType: innerKey,
      dlType: null,
      mediaNode: null,
      textContent,
      caption: textContent,
      mimetype: 'text/plain',
      isPtt: false,
      isPtv: false,
      fileLength: 0,
      hasDownloadKeys: false,
    }
  }

  let mediaNode = innerNode
  if ((!hasValidStreamKeys(mediaNode)) && specKey) {
    const wrappedCand = wrapperNode?.mediaMessage?.[specKey] || wrapperNode?.msg || null
    if (wrappedCand && typeof wrappedCand === 'object') {
      if (wrappedCand.viewOnce === true) isViewOnce = true
      if (hasValidStreamKeys(wrappedCand) || !mediaNode) {
        mediaNode = wrappedCand
      }
    }
  }

  const spec = MEDIA_SPECS[specKey] || null
  const found = Boolean(spec && mediaNode && typeof mediaNode === 'object')

  let dlType = spec?.dlType || null
  if (specKey === 'videoMessage' && mediaNode?.ptv) dlType = 'ptv'
  if (specKey === 'audioMessage' && mediaNode?.ptt) dlType = 'ptt'

  return {
    found,
    isViewOnce,
    kind: spec?.kind || null,
    mediaKeyType: spec ? specKey : null,
    dlType,
    mediaNode: found ? mediaNode : null,
    caption: typeof mediaNode?.caption === 'string' ? mediaNode.caption.trim() : '',
    mimetype: mediaNode?.mimetype || spec?.defaultMime || '',
    isPtt: Boolean(mediaNode?.ptt),
    isPtv: Boolean(mediaNode?.ptv),
    fileLength: normalizeMediaLength(mediaNode?.fileLength),
    hasDownloadKeys: Boolean(found && hasValidStreamKeys(mediaNode)),
  }
}

async function consumeMediaStream(stream, maxBytes) {
  const chunks = []
  let total = 0
  for await (const chunk of stream) {
    const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
    total += buf.length
    if (total > maxBytes) {
      const err = new Error('Archivo demasiado grande para descargar.')
      err.code = 'MEDIA_TOO_LARGE'
      throw err
    }
    chunks.push(buf)
  }
  return Buffer.concat(chunks)
}

/**
 * Downloads media bytes from an unwrapped view-once payload, falling back from
 * subtype keys (`ptt`/`ptv`) to base types (`audio`/`video`) and finally
 * `wrapperNode.download()` when direct keys reside on the wrapper.
 */
export async function downloadViewOnceBuffer(payload, {
  wrapperNode = null,
  streamDownloader = downloadContentFromMessage,
  maxBytes = MAX_VIEWONCE_BYTES,
} = {}) {
  if (!payload?.found) {
    return { ok: false, reason: 'not_media' }
  }
  if (payload.fileLength > maxBytes) {
    return { ok: false, reason: 'too_large' }
  }

  if (payload.hasDownloadKeys && payload.mediaNode && payload.dlType) {
    const dlCandidates = [payload.dlType]
    if (payload.dlType === 'ptt') dlCandidates.push('audio')
    if (payload.dlType === 'ptv') dlCandidates.push('video')

    for (const candidateType of dlCandidates) {
      try {
        const stream = await streamDownloader(payload.mediaNode, candidateType)
        const buffer = await consumeMediaStream(stream, maxBytes)
        if (buffer.length > 0) {
          return { ok: true, buffer }
        }
      } catch (err) {
        if (err?.code === 'MEDIA_TOO_LARGE') {
          return { ok: false, reason: 'too_large' }
        }
      }
    }
  }

  // Only invoke wrapperNode.download() when its inner media actually holds a non-empty key
  const wrapperMediaNode = wrapperNode?.mediaMessage?.[payload.mediaKeyType] || wrapperNode?.msg
  if (typeof wrapperNode?.download === 'function' && hasValidStreamKeys(wrapperMediaNode)) {
    try {
      const buf = await wrapperNode.download()
      if (Buffer.isBuffer(buf) && buf.length > 0) {
        if (buf.length > maxBytes) return { ok: false, reason: 'too_large' }
        return { ok: true, buffer: buf }
      }
    } catch (_) {}
  }

  return {
    ok: false,
    reason: payload.hasDownloadKeys ? 'download_failed' : 'missing_keys',
  }
}

function matchesScopedChat(entryKey = {}, chatJid = '') {
  if (!chatJid) return true
  const remote = entryKey?.remoteJid || ''
  const alt = entryKey?.remoteJidAlt || ''
  if (remote === chatJid || alt === chatJid) return true
  const normTarget = String(chatJid).replace(/:\d+(?=@)/, '')
  const normRemote = String(remote).replace(/:\d+(?=@)/, '')
  const normAlt = String(alt).replace(/:\d+(?=@)/, '')
  return Boolean((normRemote && normRemote === normTarget) || (normAlt && normAlt === normTarget))
}

/**
 * Searches memory caches (active socket, peer/main sockets, _msgStore,
 * _msgCache, _inspectorMsgCache, and _antidelete buffer) strictly scoped to `chatJid`.
 */
export function findCachedMessagePayload(conn, chatJid, quotedId, extraSockets = []) {
  if (!quotedId) return null
  const sockets = [...new Set([conn, ...(Array.isArray(extraSockets) ? extraSockets : [])].filter(Boolean))]
  const normChat = chatJid ? String(chatJid).replace(/:\d+(?=@)/, '') : ''
  const rawCandidates = []

  for (const sock of sockets) {
    try {
      const chatEntry = chatJid ? sock.chats?.[chatJid]?.messages?.[quotedId] : null
      if (chatEntry && (!chatEntry.key?.remoteJid || matchesScopedChat(chatEntry.key, chatJid))) {
        rawCandidates.push(chatEntry)
      }
    } catch (_) {}

    if (typeof sock.loadMessage === 'function') {
      try {
        const loaded = sock.loadMessage(quotedId)
        if (loaded && (!chatJid || !loaded.key?.remoteJid || matchesScopedChat(loaded.key, chatJid))) {
          rawCandidates.push(loaded)
        }
      } catch (_) {}
    }

    if (sock._msgStore instanceof Map && chatJid) {
      try {
        const directEntry = sock._msgStore.get(`${chatJid}:${quotedId}`)
          || (normChat && normChat !== chatJid ? sock._msgStore.get(`${normChat}:${quotedId}`) : null)
        if (directEntry?.message) {
          rawCandidates.push({
            key: { remoteJid: chatJid, id: quotedId, fromMe: Boolean(directEntry.fromMe) },
            message: directEntry.message,
          })
        }
      } catch (_) {}
    }
  }

  if (global._msgCache instanceof Map) {
    try {
      const directCached = chatJid
        ? (global._msgCache.get(`${chatJid}:${quotedId}`)
          || (normChat && normChat !== chatJid ? global._msgCache.get(`${normChat}:${quotedId}`) : null))
        : null
      if (directCached?.message && matchesScopedChat(directCached.key, chatJid)) {
        rawCandidates.push(directCached)
      } else {
        for (const cached of global._msgCache.values()) {
          if (cached?.key?.id === quotedId && matchesScopedChat(cached.key, chatJid) && cached.message) {
            rawCandidates.push(cached)
          }
        }
      }
    } catch (_) {}
  }

  const inspectorStore = global._inspectorMsgCache
  if (inspectorStore?.byId instanceof Map && inspectorStore?.records instanceof Map) {
    try {
      const rKeys = inspectorStore.byId.get(quotedId)
      if (rKeys) {
        for (const rKey of rKeys) {
          const rec = inspectorStore.records.get(rKey)
          if (!rec?.message) continue
          const sameChat = !chatJid
            || rec.chatIds?.has(chatJid)
            || (normChat && rec.chatIds?.has(normChat))
            || matchesScopedChat(rec.key, chatJid)
          if (sameChat) {
            rawCandidates.push({ key: rec.key, message: rec.message })
          }
        }
      }
    } catch (_) {}
  }

  if (Array.isArray(global.delete)) {
    for (let i = global.delete.length - 1; i >= 0; i--) {
      const entry = global.delete[i]
      if (entry?.key?.id === quotedId && matchesScopedChat(entry.key, chatJid) && entry?.message) {
        rawCandidates.push(entry)
      }
    }
  }

  let fallbackCandidate = null
  for (const cand of rawCandidates) {
    const rawMsg = cand?.message || cand
    const payload = unwrapViewOncePayload(rawMsg, cand)
    if (payload.found && payload.hasDownloadKeys) {
      return { rawMsg, wrapperNode: cand, payload, source: 'memory-cache' }
    }
    if (payload.found && !fallbackCandidate) {
      fallbackCandidate = { rawMsg, wrapperNode: cand, payload, source: 'memory-cache' }
    }
  }

  return fallbackCandidate
}

function inferMediaFromExt(ext = '') {
  const e = String(ext).toLowerCase()
  if (['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(e)) {
    return {
      kind: 'image',
      mimetype: e === 'png' ? 'image/png' : e === 'webp' ? 'image/webp' : 'image/jpeg',
    }
  }
  if (['mp4', 'webm', 'mov', 'mkv'].includes(e)) {
    return {
      kind: 'video',
      mimetype: e === 'webm' ? 'video/webm' : 'video/mp4',
    }
  }
  if (['ogg', 'opus', 'mp3', 'm4a', 'aac', 'wav'].includes(e)) {
    return {
      kind: 'audio',
      mimetype: e === 'mp3'
        ? 'audio/mpeg'
        : e === 'm4a'
          ? 'audio/mp4'
          : e === 'aac'
            ? 'audio/aac'
            : 'audio/ogg; codecs=opus',
    }
  }
  return null
}

function parseSavedSidecarTxt(txtContent = '') {
  const out = { caption: '', mimetype: '', kind: '' }
  for (const line of String(txtContent || '').split(/\r?\n/)) {
    if (line.startsWith('Texto adjunto:')) {
      const val = line.slice('Texto adjunto:'.length).trim()
      if (val && val !== 'Sin texto') out.caption = val
    } else if (line.startsWith('MIME:')) {
      const val = line.slice('MIME:'.length).trim()
      if (val && val !== 'Desconocido') out.mimetype = val
    } else if (line.startsWith('Tipo:')) {
      const val = line.slice('Tipo:'.length).trim()
      if (/image/i.test(val)) out.kind = 'image'
      else if (/video/i.test(val)) out.kind = 'video'
      else if (/audio/i.test(val)) out.kind = 'audio'
    }
  }
  return out
}

/**
 * Looks up a previously auto-saved View-Once file in `./VerUnaVezGuardados`
 * produced by `plugins/core/_0autoguardar_ver_una_vez.js`.
 */
export async function findSavedViewOnceOnDisk(quotedId, {
  saveDir = DEFAULT_VIEWONCE_SAVE_DIR,
  maxBytes = MAX_VIEWONCE_BYTES,
} = {}) {
  const safeId = sanitizeViewOnceId(quotedId)
  if (safeId.length < 8 || !fs.existsSync(saveDir)) return null

  let entries
  try {
    entries = await fsp.readdir(saveDir)
  } catch {
    return null
  }

  const pattern = new RegExp(`^VerUnaVez_.+_${escapeRegExp(safeId)}\\.([a-z0-9]+)$`, 'i')
  let mediaFile = null
  let txtFile = null
  let matchedExt = ''

  for (const name of entries) {
    const m = name.match(pattern)
    if (!m) continue
    const ext = m[1].toLowerCase()
    if (ext === 'txt') {
      txtFile = name
    } else if (!mediaFile) {
      mediaFile = name
      matchedExt = ext
    }
  }

  if (!mediaFile) return null

  const fullPath = path.join(saveDir, mediaFile)
  try {
    const st = await fsp.stat(fullPath)
    if (!st.isFile() || st.size === 0 || st.size > maxBytes) return null
    const buffer = await fsp.readFile(fullPath)

    const inferred = inferMediaFromExt(matchedExt) || { kind: 'image', mimetype: 'application/octet-stream' }
    let meta = { caption: '', mimetype: '', kind: '' }
    if (txtFile) {
      try {
        const rawTxt = await fsp.readFile(path.join(saveDir, txtFile), 'utf-8')
        meta = parseSavedSidecarTxt(rawTxt)
      } catch (_) {}
    }

    const kind = meta.kind || inferred.kind
    return {
      buffer,
      kind,
      mimetype: meta.mimetype || inferred.mimetype,
      caption: meta.caption,
      isPtt: kind === 'audio',
      isPtv: false,
      isViewOnce: true,
      source: 'disk-archive',
      filePath: fullPath,
    }
  } catch {
    return null
  }
}

const PROTO_BYTES_FIELDS = [
  'mediaKey',
  'fileSha256',
  'fileEncSha256',
  'jpegThumbnail',
  'scansSidecar',
  'midQualityFileSha256',
  'waveform',
  'streamingSidecar',
]

function normalizeProtoBinaryField(val) {
  if (!val) return val
  if (Buffer.isBuffer(val) || ArrayBuffer.isView(val)) return val
  if (typeof val === 'string') return Buffer.from(val, 'base64')
  if (Array.isArray(val)) return Buffer.from(val)
  if (typeof val === 'object') {
    if (Array.isArray(val.data)) return Buffer.from(val.data)
    const keys = Object.keys(val)
    if (keys.length && keys.every(k => /^\d+$/.test(k))) {
      keys.sort((a, b) => Number(a) - Number(b))
      return Buffer.from(keys.map(k => val[k]))
    }
  }
  return val
}

/**
 * Builds an unwrapped protobuf message (stripped of `viewOnce` flags) so
 * oversized View-Once files or transient download failures can be relayed
 * directly via `relayMessage` without loading the media into RAM.
 */
export function buildDirectRelayMessage(payload, { caption = '', mentions = [] } = {}) {
  if (!payload?.found || !payload?.mediaKeyType || !payload?.mediaNode) {
    return null
  }
  const cleanNode = { ...payload.mediaNode }
  for (const field of PROTO_BYTES_FIELDS) {
    if (cleanNode[field] !== undefined) {
      cleanNode[field] = normalizeProtoBinaryField(cleanNode[field])
    }
  }
  delete cleanNode.viewOnce
  if (payload.mediaKeyType === 'videoMessage') {
    cleanNode.ptv = false
  }
  if (caption && (payload.mediaKeyType === 'imageMessage' || payload.mediaKeyType === 'videoMessage')) {
    cleanNode.caption = caption
  }
  cleanNode.contextInfo = {
    forwardingScore: 1,
    isForwarded: true,
    ...(mentions.length ? { mentionedJid: mentions } : {}),
  }
  return proto.Message.create({ [payload.mediaKeyType]: cleanNode })
}

/**
 * Resolves and downloads a quoted View-Once message using a 3-source cascade
 * plus zero-RAM direct relay fallback for oversized files or download errors:
 * 1) Quoted payload itself (media or pure text)
 * 2) In-memory Baileys store / multi-socket / _antidelete cache (scoped by chatJid)
 * 3) Auto-saved files on disk (`./VerUnaVezGuardados`)
 */
export async function resolveViewOnceMedia({
  m,
  conn,
  extraSockets = [],
  saveDir = DEFAULT_VIEWONCE_SAVE_DIR,
  streamDownloader = downloadContentFromMessage,
  fetcher = globalThis.fetch,
  maxBytes = MAX_VIEWONCE_BYTES,
} = {}) {
  const q = m?.quoted
  const ctxInfo = m?.msg?.contextInfo || extractContextInfo(m?.message) || null
  const rawQuoted = q
    ? (ctxInfo?.quotedMessage || q.fakeObj?.message || q.vM?.message || extractQuotedRawMessage(m?.message))
    : (ctxInfo?.quotedMessage || null)

  const quotedId = q?.id || ctxInfo?.stanzaId || ''
  const direct = unwrapViewOncePayload(rawQuoted, q)
  const isKnownViewOnceStub = Boolean(
    direct.isViewOnce ||
    q?.fakeObj?.key?.isViewOnce ||
    ctxInfo?.quotedMessage?.viewOnceMessage ||
    ctxInfo?.quotedMessage?.viewOnceMessageV2 ||
    ctxInfo?.quotedMessage?.viewOnceMessageV2Extension
  )

  if (direct.found && direct.isViewOnce && direct.kind === 'text') {
    return {
      ok: true,
      mode: 'text',
      kind: 'text',
      text: direct.textContent,
      caption: '',
      source: 'quoted',
      sourceLabel: 'Cita directa',
    }
  }

  let relayFallback = null
  let tooLargeEncountered = false

  if (direct.found && direct.isViewOnce) {
    const dl = await downloadViewOnceBuffer(direct, {
      wrapperNode: q,
      streamDownloader,
      maxBytes,
    })
    if (dl.ok) {
      return {
        ok: true,
        mode: 'buffer',
        buffer: dl.buffer,
        kind: direct.kind,
        mimetype: direct.mimetype,
        caption: direct.caption,
        isPtt: direct.isPtt,
        isPtv: direct.isPtv,
        source: 'quoted',
        sourceLabel: 'Cita directa',
      }
    }
    if (dl.reason === 'too_large') tooLargeEncountered = true
    if (direct.hasDownloadKeys && (dl.reason === 'too_large' || dl.reason === 'download_failed')) {
      relayFallback = {
        payload: direct,
        source: 'quoted-relay',
        sourceLabel: dl.reason === 'too_large' ? 'Reenvío directo (+80 MB)' : 'Reenvío directo',
      }
    }
  }

  const cached = findCachedMessagePayload(conn, m?.chat, quotedId, extraSockets)
  if (cached && (cached.payload.isViewOnce || isKnownViewOnceStub)) {
    if (cached.payload.kind === 'text') {
      return {
        ok: true,
        mode: 'text',
        kind: 'text',
        text: cached.payload.textContent,
        caption: '',
        source: cached.source,
        sourceLabel: 'Caché en memoria',
      }
    }
    const dl = await downloadViewOnceBuffer(cached.payload, {
      wrapperNode: cached.wrapperNode,
      streamDownloader,
      maxBytes,
    })
    if (dl.ok) {
      return {
        ok: true,
        mode: 'buffer',
        buffer: dl.buffer,
        kind: cached.payload.kind,
        mimetype: cached.payload.mimetype,
        caption: cached.payload.caption || direct.caption,
        isPtt: cached.payload.isPtt,
        isPtv: cached.payload.isPtv,
        source: cached.source,
        sourceLabel: 'Caché en memoria',
      }
    }
    if (dl.reason === 'too_large') tooLargeEncountered = true
    if (!relayFallback && cached.payload.hasDownloadKeys && (dl.reason === 'too_large' || dl.reason === 'download_failed')) {
      relayFallback = {
        payload: cached.payload,
        source: 'cache-relay',
        sourceLabel: dl.reason === 'too_large' ? 'Reenvío caché (+80 MB)' : 'Reenvío caché',
      }
    }
  }

  const fromDisk = await findSavedViewOnceOnDisk(quotedId, { saveDir, maxBytes })
  if (fromDisk) {
    return {
      ok: true,
      mode: 'buffer',
      buffer: fromDisk.buffer,
      kind: fromDisk.kind,
      mimetype: fromDisk.mimetype,
      caption: fromDisk.caption || direct.caption,
      isPtt: fromDisk.isPtt,
      isPtv: fromDisk.isPtv,
      source: fromDisk.source,
      sourceLabel: 'Respaldo local',
    }
  }

  if (relayFallback) {
    return {
      ok: true,
      mode: 'relay',
      payload: relayFallback.payload,
      kind: relayFallback.payload.kind,
      mimetype: relayFallback.payload.mimetype,
      caption: relayFallback.payload.caption || direct.caption,
      isPtt: relayFallback.payload.isPtt,
      isPtv: relayFallback.payload.isPtv,
      source: relayFallback.source,
      sourceLabel: relayFallback.sourceLabel,
    }
  }

  if (tooLargeEncountered) {
    return { ok: false, reason: 'too_large' }
  }

  if (direct.found && !isKnownViewOnceStub) {
    return { ok: false, reason: 'not_view_once' }
  }

  return {
    ok: false,
    reason: isKnownViewOnceStub ? 'unavailable_on_linked_device' : 'no_view_once_found',
  }
}

export function formatBytesCompact(bytes) {
  const n = normalizeMediaLength(bytes)
  if (!n || n <= 0) return '0 B'
  const units = ['B', 'KB', 'MB', 'GB']
  const idx = Math.min(Math.floor(Math.log(n) / Math.log(1024)), units.length - 1)
  const val = n / Math.pow(1024, idx)
  return `${val.toFixed(idx === 0 ? 0 : 1)} ${units[idx]}`
}
