/**
 * descargas-play.js — Plugin unificado de descargas de audio/MP3 desde YouTube
 * Comandos: play, playaudio, playudio, play2, play2mp3, play2audio, ytmp3
 *
 * Usa Weighted Round Robin con puntuación dinámica + stream directo a disco
 * en lib/yt-engine.js para máxima velocidad sin saturar RAM.
 */

import fs from 'fs'
import path from 'path'
import { tmpPath } from '../../lib/tmp.js'
import { LIMITS, cleanupFileSync, getFileSize } from '../../lib/download-utils.js'
import {
  resolveYoutubeInfo,
  downloadYouTubeToFile,
  buildYoutubeCaption,
  sanitizeFileName,
  fetchYoutubeThumbnailBase64,
  transcodeAudioFile,
  ensureMp3File,
  isYoutubeRateOverlimit,
  sendYoutubeMediaQueued,
  sendYoutubeButtonsPanel,
  maybeRunYtGc,
} from '../../lib/yt-engine.js'
import { downloadYouTube as legacyDownloadYouTube } from '../../lib/ytdl.js'

const VOICE_NOTE_CMDS = new Set(['playaudio', 'playudio', 'play2audio'])
const DOC_DIRECT_CMDS = new Set(['play2mp3', 'ytmp3'])

function parsePlayQuery(command, rawText = '') {
  let query = String(rawText || '').trim()
  let forcePtt = VOICE_NOTE_CMDS.has(command)
  let skipButtonsPanel = DOC_DIRECT_CMDS.has(command)
  let forceDocLimit = DOC_DIRECT_CMDS.has(command)
  let inlineAudio = false

  if (/(?:^|\s)--(?:ptt|voz|voice)(?:\s|$)/i.test(query)) {
    forcePtt = true
    skipButtonsPanel = false
    query = query.replace(/(?:^|\s)--(?:ptt|voz|voice)(?:\s|$)/gi, ' ').trim()
  }
  if (/(?:^|\s)--doc(?:ument)?(?:\s|$)/i.test(query)) {
    forceDocLimit = true
    forcePtt = false
    inlineAudio = false
    query = query.replace(/(?:^|\s)--doc(?:ument)?(?:\s|$)/gi, ' ').trim()
  }
  if (/(?:^|\s)--audio(?:\s|$)/i.test(query)) {
    inlineAudio = true
    skipButtonsPanel = false
    query = query.replace(/(?:^|\s)--audio(?:\s|$)/gi, ' ').trim()
  }

  return {
    query: query || String(rawText || '').trim(),
    isVoiceNote: forcePtt,
    directDocOnly: skipButtonsPanel && !inlineAudio,
    allowLargeDoc: forceDocLimit,
    inlineAudio,
  }
}

let handler = async (m, { conn, text, command, usedPrefix }) => {
  if (!text) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ✦ \`\`\`USO INCORRECTO\`\`\`\n\n` +
      `> ⊹ Ingresa el nombre o link de YouTube.\n\n` +
      `> ⊹ *Comandos disponibles:*\n` +
      `> ▸ \`${usedPrefix}play <título|link>\` _(Panel + MP3)_\n` +
      `> ▸ \`${usedPrefix}playaudio <título|link>\` _(Nota de voz)_\n` +
      `> ▸ \`${usedPrefix}ytmp3 <título|link>\` _(Documento MP3 directo)_\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const cleanupPaths = []
  let hadLargeFile = false

  try {
    try { await m.react('⏳') } catch {}

    const { query, isVoiceNote, directDocOnly, allowLargeDoc, inlineAudio } = parsePlayQuery(command, text)
    const video = await resolveYoutubeInfo(query)

    const [result, jpegThumbnail] = await Promise.all([
      downloadYouTubeToFile(video.url, 'audio', '720', legacyDownloadYouTube),
      fetchYoutubeThumbnailBase64(video.id),
    ])

    let mediaPath = result.filePath
    cleanupPaths.push(mediaPath)

    const rawExt = (result.ext || path.extname(mediaPath) || '.mp3').toLowerCase()
    if (!isVoiceNote && rawExt !== '.mp3') {
      const mp3Res = await ensureMp3File(mediaPath, tmpPath('ikaibot_tmp'), rawExt)
      mediaPath = mp3Res.path
      cleanupPaths.push(mediaPath)
      if (mp3Res.converted) {
        result.ext = '.mp3'
        result.mime = 'audio/mpeg'
      }
    }

    const fileSizeBytes = getFileSize(mediaPath)
    if (fileSizeBytes > 20 * 1024 * 1024) hadLargeFile = true
    const maxAllowed = allowLargeDoc ? LIMITS.DOCUMENT_MAX_BYTES : LIMITS.MEDIA_MAX_BYTES
    if (fileSizeBytes > maxAllowed) {
      throw new Error(`Audio pesa ${(fileSizeBytes / 1048576).toFixed(1)} MB y supera el límite permitido`)
    }

    const sizeMB = (fileSizeBytes / (1024 * 1024)).toFixed(2)
    const fileName = sanitizeFileName(video.title || 'audio')
    const finalExt = result.ext || '.mp3'
    const finalMime = result.mime || (finalExt === '.m4a' ? 'audio/mp4' : 'audio/mpeg')

    if (!directDocOnly) {
      await sendYoutubeButtonsPanel(conn, m, video, { mode: 'audio', sizeMB })
    }

    if (isVoiceNote) {
      const tempDir = tmpPath('ikaibot_tmp')
      if (!fs.existsSync(tempDir)) fs.mkdirSync(tempDir, { recursive: true })
      const outputOgg = path.join(tempDir, `${Date.now()}_${Math.random().toString(36).slice(2, 7)}.ogg`)
      cleanupPaths.push(outputOgg)

      try {
        await transcodeAudioFile(mediaPath, outputOgg, 'ogg')
        await sendYoutubeMediaQueued(
          conn,
          m.chat,
          {
            audio: { url: outputOgg },
            mimetype: 'audio/ogg; codecs=opus',
            ptt: true,
          },
          m,
          'descargas-play:ptt',
          2_500
        )
      } catch (err) {
        console.warn('[descargas-play] Error ffmpeg PTT, enviando audio normal:', err?.message || err)
        if (isYoutubeRateOverlimit(err)) throw err
        await sendYoutubeMediaQueued(
          conn,
          m.chat,
          {
            audio: { url: mediaPath },
            mimetype: finalMime,
            ptt: false,
          },
          m,
          'descargas-play:audio-fallback',
          2_500
        )
      }
    } else if (inlineAudio) {
      await sendYoutubeMediaQueued(
        conn,
        m.chat,
        {
          audio: { url: mediaPath },
          mimetype: finalMime,
          ptt: false,
          fileName: `${fileName}${finalExt}`,
        },
        m,
        'descargas-play:audio',
        2_500
      )
    } else {
      const docPayload = {
        document: { url: mediaPath },
        mimetype: finalMime,
        fileName: `${fileName}${finalExt}`,
        ...(jpegThumbnail ? { jpegThumbnail } : {}),
        ...(directDocOnly ? { caption: buildYoutubeCaption(video, { mode: 'audio', sizeMB }) } : {}),
        contextInfo: {
          isForwarded: true,
          forwardingScore: 1,
        },
      }
      await sendYoutubeMediaQueued(conn, m.chat, docPayload, m, 'descargas-play:document', 2_500)
    }

    try { await m.react('✅') } catch {}
  } catch (e) {
    try { await m.react('❌') } catch {}
    console.error('[descargas-play] Error:', e)
    await m.reply(
      isYoutubeRateOverlimit(e)
        ? `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`LÍMITE DE WHATSAPP\`\`\`\n\n> ⊹ El servidor está enviando demasiados audios a la vez.\n> ▸ Por favor, intenta de nuevo en un par de minutos.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        : `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR GENERAL\`\`\`\n\n> ⊹ No se pudo descargar el audio:\n> ▸ \`${e.message}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  } finally {
    for (const f of cleanupPaths) cleanupFileSync(f)
    if (hadLargeFile) maybeRunYtGc(false)
  }
}

handler.help = ['play <título|link>', 'playaudio <título|link>', 'ytmp3 <título|link>']
handler.tags = ['downloader']
handler.command = ['play', 'playaudio', 'playudio', 'play2', 'play2mp3', 'play2audio', 'ytmp3']
handler.daftar = true
handler.group = true

export default handler
