/**
 * descargas-video.js — Plugin unificado de descargas de video desde YouTube
 * Comandos: mp4, playvideo, ytmp4, ytvid, video2, video2hd, video2doc, youtubemp4,
 *           loaderto, loader, ytloader, vidssave, vids, ytvids
 *
 * Usa Weighted Round Robin con puntuación dinámica + stream directo a disco
 * en lib/yt-engine.js para máxima velocidad sin saturar RAM.
 */

import path from 'path'
import { tmpPath } from '../../lib/tmp.js'
import {
  LIMITS,
  cleanupFileSync,
  getFileSize,
  probeVideoMetadata,
  buildVideoMediaPayload,
} from '../../lib/download-utils.js'
import {
  resolveYoutubeInfo,
  downloadYouTubeToFile,
  buildYoutubeCaption,
  sanitizeFileName,
  formatDurationSeconds,
  fetchYoutubeThumbnailBase64,
  ensureMp3File,
  isYoutubeRateOverlimit,
  sendYoutubeMediaQueued,
  maybeRunYtGc,
} from '../../lib/yt-engine.js'
import { downloadYouTube as legacyDownloadYouTube } from '../../lib/ytdl.js'

const DOC_ONLY_CMDS = new Set(['ytmp4', 'video2doc'])
const LOADER_HINT_CMDS = new Set(['loaderto', 'loader', 'ytloader'])
const VIDSSAVE_HINT_CMDS = new Set(['vidssave', 'vids', 'ytvids'])

function parseVideoRequest(command, rawText = '') {
  let query = String(rawText || '').trim()
  let quality = command === 'video2hd' ? '1080' : command === 'youtubemp4' ? '360' : '720'
  let asDocument = DOC_ONLY_CMDS.has(command)
  let mode = 'video'
  let preferredProvider = null

  if (LOADER_HINT_CMDS.has(command)) preferredProvider = 'Loader.to'
  if (VIDSSAVE_HINT_CMDS.has(command)) preferredProvider = 'VidsSave'

  // Compatibilidad con sintaxis tipo `loaderto mp3 <url>` / `vidssave 1080p <url>`
  if (preferredProvider) {
    const parts = query.split(/\s+/)
    if (/^(?:mp3|audio)$/i.test(parts[0]) && parts.length > 1) {
      mode = 'audio'
      query = parts.slice(1).join(' ').trim()
    } else if (/^(?:2160|1440|1080|720|480|360|240)p?$/i.test(parts[0]) && parts.length > 1) {
      quality = parts[0].replace(/p$/i, '')
      query = parts.slice(1).join(' ').trim()
    }
  }

  if (/(?:^|\s)--(?:fast|360p?)(?:\s|$)/i.test(query)) {
    quality = '360'
    query = query.replace(/(?:^|\s)--(?:fast|360p?)(?:\s|$)/gi, ' ').trim()
  } else if (/(?:^|\s)--(?:best|1080p?|hd)(?:\s|$)/i.test(query)) {
    quality = '1080'
    query = query.replace(/(?:^|\s)--(?:best|1080p?|hd)(?:\s|$)/gi, ' ').trim()
  } else if (/(?:^|\s)--(?:medium|720p?)(?:\s|$)/i.test(query)) {
    quality = '720'
    query = query.replace(/(?:^|\s)--(?:medium|720p?)(?:\s|$)/gi, ' ').trim()
  }

  if (/(?:^|\s)--doc(?:ument)?(?:\s|$)/i.test(query)) {
    asDocument = true
    query = query.replace(/(?:^|\s)--doc(?:ument)?(?:\s|$)/gi, ' ').trim()
  }
  if (/(?:^|\s)--(?:mp3|audio)(?:\s|$)/i.test(query)) {
    mode = 'audio'
    query = query.replace(/(?:^|\s)--(?:mp3|audio)(?:\s|$)/gi, ' ').trim()
  }

  return {
    query: query || String(rawText || '').trim(),
    quality,
    asDocument,
    mode,
    preferredProvider,
  }
}

let handler = async (m, { conn, text, command, usedPrefix }) => {
  if (!text) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ✦ \`\`\`USO INCORRECTO\`\`\`\n\n` +
      `> ⊹ Ingresa el nombre o link del video.\n\n` +
      `> ⊹ *Comandos:*\n` +
      `> ▸ \`${usedPrefix}mp4 <título|link>\` · \`${usedPrefix}playvideo <título|link>\`\n` +
      `> ▸ \`${usedPrefix}ytmp4 <título|link>\` _(como documento)_\n\n` +
      `> ⊹ *Opciones:* \`--fast\` (360p) · \`--medium\` (720p) · \`--hd\` (1080p) · \`--doc\`\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const cleanupPaths = []
  let hadLargeFile = false

  try {
    try { await m.react('⏳') } catch {}

    const req = parseVideoRequest(command, text)
    const video = await resolveYoutubeInfo(req.query)

    const [dlRes, jpegThumbnail] = await Promise.all([
      downloadYouTubeToFile(video.url, req.mode, req.quality, legacyDownloadYouTube, {
        preferredProvider: req.preferredProvider,
      }),
      fetchYoutubeThumbnailBase64(video.id),
    ])

    let mediaPath = dlRes.filePath
    cleanupPaths.push(mediaPath)

    if (req.mode === 'audio') {
      const rawExt = (dlRes.ext || path.extname(mediaPath) || '.mp3').toLowerCase()
      if (rawExt !== '.mp3') {
        const mp3Res = await ensureMp3File(mediaPath, tmpPath('ikaibot_tmp'), rawExt)
        mediaPath = mp3Res.path
        cleanupPaths.push(mediaPath)
      }
      const sizeBytes = getFileSize(mediaPath)
      if (sizeBytes > LIMITS.DOCUMENT_MAX_BYTES) {
        throw new Error(`El archivo pesa ${(sizeBytes / 1048576).toFixed(1)} MB y supera el límite permitido.`)
      }
      const sizeMB = (sizeBytes / (1024 * 1024)).toFixed(2)
      const caption = buildYoutubeCaption(video, { mode: 'audio', sizeMB })
      const fileName = sanitizeFileName(video.title || 'audio') + '.mp3'
      await sendYoutubeMediaQueued(
        conn,
        m.chat,
        {
          audio: { url: mediaPath },
          mimetype: 'audio/mpeg',
          fileName,
          caption,
          ...(jpegThumbnail ? { jpegThumbnail } : {}),
          contextInfo: { isForwarded: true, forwardingScore: 1 },
        },
        m,
        'descargas-video:audio'
      )
      try { await m.react('✅') } catch {}
      return
    }

    const fileSizeBytes = getFileSize(mediaPath)
    if (fileSizeBytes > 25 * 1024 * 1024) hadLargeFile = true

    if (fileSizeBytes > LIMITS.DOCUMENT_MAX_BYTES) {
      const sizeMB = (fileSizeBytes / (1024 * 1024)).toFixed(2)
      try { await m.react('❌') } catch {}
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`ARCHIVO MUY GRANDE\`\`\`\n\n` +
        `> ⊹ El video pesa *${sizeMB} MB* y supera el\n` +
        `> ⊹ límite máximo para documentos.\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    const probedMeta = await probeVideoMetadata(mediaPath)
    if (probedMeta.seconds > 0 && (!video.duration || video.duration === 'N/A')) {
      video.duration = formatDurationSeconds(probedMeta.seconds)
    }

    const sizeMB = (fileSizeBytes / (1024 * 1024)).toFixed(2)
    const qualityLabel = dlRes.quality || `${req.quality}p`
    const caption = buildYoutubeCaption(video, { mode: 'video', sizeMB, quality: qualityLabel })
    const fileName = sanitizeFileName(video.title || 'video') + '.mp4'
    const exceedsVideoLimit = fileSizeBytes > LIMITS.MEDIA_MAX_BYTES

    const buildDocPayload = async (thumbHint = jpegThumbnail) => {
      const metaPayload = await buildVideoMediaPayload(mediaPath, { jpegThumbnail: thumbHint }, { meta: probedMeta })
      return {
        document: { url: mediaPath },
        mimetype: 'video/mp4',
        fileName,
        caption,
        ...(metaPayload.jpegThumbnail ? { jpegThumbnail: metaPayload.jpegThumbnail } : {}),
        contextInfo: { isForwarded: true, forwardingScore: 1 },
      }
    }

    if (req.asDocument || exceedsVideoLimit) {
      if (exceedsVideoLimit && !req.asDocument) {
        await m.reply(
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ARCHIVO GRANDE\`\`\`\n\n> ⊹ El video pesa *${sizeMB} MB* y supera los 120 MB.\n> ▸ Se enviará como documento.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
      }
      await sendYoutubeMediaQueued(conn, m.chat, await buildDocPayload(), m, 'descargas-video:document')
    } else {
      const videoPayload = await buildVideoMediaPayload(
        mediaPath,
        {
          video: { url: mediaPath },
          mimetype: 'video/mp4',
          caption,
          jpegThumbnail,
          contextInfo: { isForwarded: true, forwardingScore: 1 },
        },
        { meta: probedMeta }
      )
      try {
        await sendYoutubeMediaQueued(conn, m.chat, videoPayload, m, 'descargas-video:video')
      } catch (sendErr) {
        if (isYoutubeRateOverlimit(sendErr)) throw sendErr
        console.warn('[descargas-video] Falló envío como video, reintentando como documento:', sendErr?.message || sendErr)
        await m.reply(
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`REINTENTANDO\`\`\`\n\n> ⊹ Falló como video, enviando como documento...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        await sendYoutubeMediaQueued(
          conn,
          m.chat,
          await buildDocPayload(videoPayload.jpegThumbnail),
          m,
          'descargas-video:document-retry'
        )
      }
    }

    try { await m.react('✅') } catch {}
  } catch (e) {
    try { await m.react('❌') } catch {}
    console.error('[descargas-video] Error:', e)

    if (isYoutubeRateOverlimit(e)) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`LÍMITE DE WHATSAPP\`\`\`\n\n> ⊹ WhatsApp limitó temporalmente las subidas multimedia.\n\n> ˖⁺ _La descarga no falló por el video; espera unos minutos y reintenta_ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR GENERAL\`\`\`\n\n> ⊹ No se pudo descargar el video:\n> ▸ \`${e.message}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  } finally {
    for (const f of cleanupPaths) cleanupFileSync(f)
    if (hadLargeFile) maybeRunYtGc(false)
  }
}

handler.help = [
  'mp4 <título|link>',
  'playvideo <título|link>',
  'ytmp4 <título|link>',
  'ytvid <título|link>',
  'video2 <título|link>',
  'video2hd <título|link>',
  'video2doc <título|link>',
  'youtubemp4 <título|link>',
]
handler.tags = ['downloader']
handler.command = [
  'mp4',
  'playvideo',
  'ytmp4',
  'ytvid',
  'video2',
  'video2hd',
  'video2doc',
  'youtubemp4',
  'loaderto',
  'loader',
  'ytloader',
  'vidssave',
  'vids',
  'ytvids',
]
handler.daftar = true
handler.group = true

export default handler
