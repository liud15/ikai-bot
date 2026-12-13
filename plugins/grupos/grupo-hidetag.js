import { decodeJid as fallbackDecodeJid } from '../../lib/utils.js'
import { ensurePatched, detectMediaInfo, downloadBuffer } from '../../lib/audio-sticker-proto.js'
import { isWebpAnimated } from '../../lib/audio-sticker-webp.js'
import {
  buildAudioMessageFromBuffer,
  sendCombinedAudioSticker as staticSendCombinedAudioSticker
} from '../../lib/audio-sticker-sender.js'

const MODULE_TAG = Date.now()
let senderModulePromise = null

async function getAudioStickerSender() {
  if (staticSendCombinedAudioSticker?.supportsContextOptions) {
    const mod = await import('../../lib/audio-sticker-sender.js')
    return {
      prepareForwardedAudioMessage: mod.prepareForwardedAudioMessage,
      sendCombinedAudioSticker: staticSendCombinedAudioSticker
    }
  }
  if (!senderModulePromise) {
    senderModulePromise = import(`../../lib/audio-sticker-sender.js?v=${MODULE_TAG}`).catch(() => ({
      buildAudioMessageFromBuffer,
      sendCombinedAudioSticker: staticSendCombinedAudioSticker
    }))
  }
  return senderModulePromise
}

const MEDIA_FALLBACK_TEXT = '📢 Aviso general'

/**
 * Resolves group name and participant list from handler context/cache first,
 * hitting the WhatsApp metadata API only when cache data is incomplete.
 */
export async function resolveGroupContext(conn, m, initialMeta = null, initialParticipants = []) {
  const cachedMeta =
    initialMeta?.subject ? initialMeta :
    conn?.chats?.[m.chat]?.metadata ||
    global.groupMetadataCache?.get?.(m.chat) ||
    global.conn?.chats?.[m.chat]?.metadata ||
    initialMeta ||
    null

  let participantsList =
    Array.isArray(initialParticipants) && initialParticipants.length > 0
      ? initialParticipants
      : (Array.isArray(cachedMeta?.participants) ? cachedMeta.participants : [])

  let subject =
    cachedMeta?.subject ||
    conn?.chats?.[m.chat]?.subject ||
    conn?.chats?.[m.chat]?.name ||
    ''

  if ((participantsList.length === 0 || !subject) && typeof conn?.groupMetadata === 'function') {
    try {
      const freshMeta = await conn.groupMetadata(m.chat)
      if (freshMeta) {
        global.groupMetadataCache?.set?.(m.chat, freshMeta)
        if (!subject && freshMeta.subject) subject = freshMeta.subject
        if (participantsList.length === 0 && Array.isArray(freshMeta.participants)) {
          participantsList = freshMeta.participants
        }
      }
    } catch (_) {}
  }

  if (!subject && typeof conn?.getName === 'function') {
    try {
      const candidate = await conn.getName(m.chat)
      if (candidate && !candidate.endsWith('@g.us')) subject = candidate
    } catch (_) {}
  }

  const groupName = String(subject || 'Grupo').replace(/\s+/g, ' ').trim() || 'Grupo'
  return { participants: participantsList, groupName }
}

/**
 * Builds a deduplicated array of mention JIDs from group participants and explicit mentions.
 */
export function collectMentionJids(participants = [], extraMentions = [], decodeFn = null) {
  const decode = (raw) => {
    if (!raw || typeof raw !== 'string') return ''
    const decoded = (typeof decodeFn === 'function' ? decodeFn(raw) : '') || fallbackDecodeJid(raw)
    return decoded && decoded.includes('@') ? decoded : ''
  }

  const unique = new Set()
  for (const p of participants) {
    const jid = decode(p?.id || p?.jid || p?.lid)
    if (jid) unique.add(jid)
  }
  for (const extra of extraMentions) {
    const jid = decode(extra)
    if (jid) unique.add(jid)
  }
  return Array.from(unique)
}

/**
 * Constructs a lightweight fake quoted message displaying the group name
 * so hidetag announcements visually stand out from normal messages.
 */
export function buildGroupFakeQuote(chatJid, groupName, refId = '') {
  const safeName = String(groupName || 'Grupo').replace(/\s+/g, ' ').trim() || 'Grupo'
  return {
    key: {
      fromMe: false,
      participant: '0@s.whatsapp.net',
      remoteJid: chatJid,
      id: `IKAI-TAG-${refId || Date.now().toString(36)}`
    },
    message: {
      conversation: `📢 ${safeName}`
    }
  }
}

/**
 * Maps downloaded media buffers and metadata into a Baileys sendMessage payload.
 */
export function buildMediaPayload(mediaType, mediaNode = {}, buffer, caption = '', mentions = []) {
  const cleanCaption = String(caption || '').trim()
  switch (mediaType) {
    case 'imageMessage':
      return {
        image: buffer,
        ...(cleanCaption ? { caption: cleanCaption } : {}),
        mentions
      }
    case 'videoMessage':
      return {
        video: buffer,
        mimetype: mediaNode?.mimetype || 'video/mp4',
        ...(mediaNode?.gifPlayback ? { gifPlayback: true } : {}),
        ...(cleanCaption ? { caption: cleanCaption } : {}),
        mentions
      }
    case 'audioMessage':
      return {
        audio: buffer,
        mimetype: mediaNode?.mimetype || 'audio/mp4',
        ptt: Boolean(mediaNode?.ptt),
        ...(Number(mediaNode?.seconds) > 0 ? { seconds: Number(mediaNode.seconds) } : {}),
        fileName: 'Hidetag.mp3',
        mentions
      }
    case 'stickerMessage':
      return {
        sticker: buffer,
        mentions
      }
    case 'documentMessage':
      return {
        document: buffer,
        mimetype: mediaNode?.mimetype || 'application/octet-stream',
        fileName: mediaNode?.fileName || 'archivo',
        ...(cleanCaption ? { caption: cleanCaption } : {}),
        mentions
      }
    default:
      return null
  }
}

async function downloadStickerSafely(node, info, conn) {
  let buf = await downloadBuffer(node, info, conn).catch(() => null)
  if ((!Buffer.isBuffer(buf) || buf.length === 0) && typeof node?.download === 'function') {
    buf = await node.download().catch(() => null)
  }
  return Buffer.isBuffer(buf) && buf.length > 0 ? buf : null
}

/**
 * Downloads and re-sends an audio sticker preserving its embedded Opus track,
 * animation state, group mentions, and fake group-name quote.
 */
async function trySendAudioStickerHidetag({ conn, m, targetNode, mediaInfo, mentions, fakeQuote }) {
  await ensurePatched()

  const embedded = mediaInfo.embeddedAudio
  const [stickerBuffer, audioBuffer] = await Promise.all([
    downloadStickerSafely(targetNode, mediaInfo, conn),
    downloadBuffer(
      targetNode,
      {
        mediaObj: embedded,
        dlType: 'audio',
        mime: embedded?.mimetype || 'audio/ogg',
        embeddedAudio: true
      },
      conn
    ).catch(() => null)
  ])

  if (!stickerBuffer) {
    return { sent: false, fallbackStickerBuffer: null }
  }

  if (!Buffer.isBuffer(audioBuffer) || audioBuffer.length === 0) {
    return { sent: false, fallbackStickerBuffer: stickerBuffer }
  }

  const senderMod = await getAudioStickerSender()
  const audioMsg = typeof senderMod.prepareForwardedAudioMessage === 'function'
    ? await senderMod.prepareForwardedAudioMessage(conn, audioBuffer, embedded)
    : await senderMod.buildAudioMessageFromBuffer(
        conn,
        audioBuffer,
        /ogg|opus/i.test(embedded?.mimetype || '') ? 'ogg' : 'mp3',
        embedded?.seconds || 5
      )
  const isAnimated = Boolean(mediaInfo.isAnimated || isWebpAnimated(stickerBuffer))

  await senderMod.sendCombinedAudioSticker(conn, m.chat, stickerBuffer, isAnimated, audioMsg, {
    mentions,
    quoted: fakeQuote,
    skipChannelForward: true
  })

  return { sent: true, fallbackStickerBuffer: stickerBuffer }
}

const handler = async (m, { conn, text, participants, groupMetadata, usedPrefix, command }) => {
  const cleanText = typeof text === 'string' ? text.trim() : ''
  const rawQuotedMsg =
    m.msg?.contextInfo?.quotedMessage ||
    m.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
    m.quoted?.vM?.message ||
    null

  const candidateTarget = m.quoted || (m.mediaType ? m : null)
  const targetRawContainer = candidateTarget === m.quoted ? rawQuotedMsg : m.message
  let detectedInfo = candidateTarget
    ? detectMediaInfo(candidateTarget, targetRawContainer)
    : null
  if (!detectedInfo?.kind && targetRawContainer) {
    detectedInfo = detectMediaInfo(
      { id: candidateTarget?.id, fakeObj: { message: targetRawContainer } },
      targetRawContainer
    )
  }
  const isAudioSticker = Boolean(
    detectedInfo?.kind === 'webp' &&
    detectedInfo?.hasAudio &&
    detectedInfo?.embeddedAudio
  )

  const mediaSource = m.quoted?.mediaType
    ? m.quoted
    : (isAudioSticker ? m.quoted : (m.mediaType ? m : null))
  const quotedText = m.quoted ? String(m.quoted.text || m.quoted.caption || '').trim() : ''
  const bodyText = cleanText || quotedText

  if (!bodyText && !mediaSource) {
    return conn.reply(
      m.chat,
      `❀ Debes enviar un texto o responder a un mensaje/multimedia para hacer un tag.\n\n*Ejemplo:* ${usedPrefix + command} Reunión importante`,
      m
    )
  }

  const { participants: resolvedParticipants, groupName } = await resolveGroupContext(
    conn,
    m,
    groupMetadata,
    participants
  )

  const selfMentions = Array.isArray(await m.mentionedJid) ? await m.mentionedJid : []
  const quotedMentions = !cleanText && m.quoted?.mentionedJid ? m.quoted.mentionedJid : []
  const mentions = collectMentionJids(
    resolvedParticipants,
    [...selfMentions, ...quotedMentions],
    conn.decodeJid?.bind(conn)
  )

  const fakeQuote = buildGroupFakeQuote(m.chat, groupName, m.key?.id)

  if (isAudioSticker && mediaSource) {
    try {
      const res = await trySendAudioStickerHidetag({
        conn,
        m,
        targetNode: mediaSource,
        mediaInfo: detectedInfo,
        mentions,
        fakeQuote
      })
      if (res.sent) return
      if (res.fallbackStickerBuffer) {
        await conn.sendMessage(
          m.chat,
          { sticker: res.fallbackStickerBuffer, mentions },
          { quoted: fakeQuote }
        )
        return
      }
      if (!bodyText) {
        return m.reply('❌ No se pudo descargar el sticker con audio citado (puede haber expirado).')
      }
    } catch (err) {
      console.error('[hidetag] Error enviando sticker con audio:', err?.message || err)
      if (!bodyText) {
        return m.reply('❌ No se pudo enviar el sticker con audio con el tag.')
      }
    }
  }

  if (mediaSource) {
    const mediaType = mediaSource.mediaType
    const mediaNode = mediaSource.mediaMessage?.[mediaType] || mediaSource.msg || {}
    let mediaBuffer = null
    try {
      mediaBuffer = await mediaSource.download?.()
    } catch (_) {}

    if (Buffer.isBuffer(mediaBuffer) && mediaBuffer.length > 0) {
      const payload = buildMediaPayload(mediaType, mediaNode, mediaBuffer, bodyText, mentions)
      if (payload) {
        try {
          await conn.sendMessage(m.chat, payload, { quoted: fakeQuote })
          return
        } catch (err) {
          console.error('[hidetag] Error enviando multimedia:', err?.message || err)
          if (!bodyText) {
            return m.reply('❌ No se pudo enviar el archivo multimedia con el tag.')
          }
        }
      }
    } else if (!bodyText) {
      return m.reply('❌ No se pudo descargar el archivo multimedia citado (puede haber expirado).')
    }
  }

  try {
    await conn.sendMessage(
      m.chat,
      { text: bodyText || MEDIA_FALLBACK_TEXT, mentions },
      { quoted: fakeQuote }
    )
  } catch (err) {
    console.error('[hidetag] Error enviando mensaje:', err?.message || err)
    await m.reply('❌ No se pudo enviar el aviso grupal.')
  }
}

handler.help = ['hidetag']
handler.tags = ['grupo']
handler.command = ['hidetag', 'notificar', 'notify', 'tag']
handler.group = true
handler.admin = true

export default handler
