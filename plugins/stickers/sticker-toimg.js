/**
 * sticker-toimg.js — Convierte stickers (estáticos, animados o con audio) a imagen o video MP4.
 *
 * Comandos imagen: #toimg, #topng, #toimagen, #jpg
 * Comandos video:  #tovideo, #tovid, #tomp4, #togif, #stovideo, #stickertovideo
 */

import fs from 'node:fs/promises'
import path from 'node:path'
import { randomBytes } from 'node:crypto'
import sharp from 'sharp'
import { tmpPath } from '../../lib/tmp.js'
import {
  MAX_AUDIO_DURATION,
  execFileAsync,
  getFfmpegBin,
  ensurePatched,
  detectMediaInfo,
  downloadBuffer,
} from '../../lib/audio-sticker-proto.js'
import { isWebpAnimated, probeMediaDuration } from '../../lib/audio-sticker-webp.js'

const VIDEO_COMMANDS = new Set(['tovideo', 'tovid', 'tomp4', 'togif', 'stovideo', 'stickertovideo'])
const MAX_EXTRACT_FRAMES = 450
const FRAME_BATCH_SIZE = 8

function inferAudioExt(audioBuffer, mime = '') {
  if (Buffer.isBuffer(audioBuffer) && audioBuffer.length >= 12) {
    const head4 = audioBuffer.subarray(0, 4).toString('ascii')
    if (head4 === 'OggS') return 'ogg'
    if (head4 === 'fLaC') return 'flac'
    if (head4 === 'RIFF' && audioBuffer.subarray(8, 12).toString('ascii') === 'WAVE') return 'wav'
    if (audioBuffer.subarray(4, 8).toString('ascii') === 'ftyp') return 'm4a'
    if (audioBuffer.subarray(0, 3).toString('ascii') === 'ID3') return 'mp3'
    if (audioBuffer[0] === 0xff && (audioBuffer[1] & 0xe0) === 0xe0) return 'mp3'
  }
  const m = String(mime || '').toLowerCase()
  if (/ogg|opus/.test(m)) return 'ogg'
  if (/mp4|m4a|aac/.test(m)) return 'm4a'
  if (/wav/.test(m)) return 'wav'
  return 'mp3'
}

function isLottiePayload(buffer, info, quotedNode) {
  if (quotedNode?.isLottie || info?.mediaObj?.isLottie) return true
  if (!Buffer.isBuffer(buffer) || buffer.length < 16) return false
  const head4 = buffer.subarray(0, 4).toString('ascii')
  if (head4 === 'RIFF') return false
  const textHead = buffer.subarray(0, 32).toString('utf8').trimStart()
  return textHead.startsWith('{') || (buffer[0] === 0x1f && buffer[1] === 0x8b)
}

function escapeConcatPath(filePath) {
  return String(filePath).replace(/\\/g, '/').replace(/'/g, "'\\''")
}

/**
 * Convierte cualquier sticker WebP (estático o animado) a PNG o JPG usando sharp
 * con respaldo directo sobre ffmpeg-static.
 */
export async function webpStickerToImage(webpBuffer, format = 'png') {
  const wantJpg = format === 'jpg' || format === 'jpeg'
  try {
    const pipe = sharp(webpBuffer, { page: 0 })
    if (wantJpg) {
      return await pipe.flatten({ background: '#ffffff' }).jpeg({ quality: 92 }).toBuffer()
    }
    return await pipe.png().toBuffer()
  } catch (sharpErr) {
    const id = `toimg_${Date.now()}_${randomBytes(3).toString('hex')}`
    const inFile = tmpPath(`${id}.webp`)
    const outFile = tmpPath(`${id}.${wantJpg ? 'jpg' : 'png'}`)
    try {
      await fs.writeFile(inFile, webpBuffer)
      await execFileAsync(getFfmpegBin(), ['-y', '-i', inFile, '-vframes', '1', outFile], {
        timeout: 20_000,
        maxBuffer: 8 * 1024 * 1024,
      })
      return await fs.readFile(outFile)
    } catch {
      throw sharpErr
    } finally {
      await fs.unlink(inFile).catch(() => {})
      await fs.unlink(outFile).catch(() => {})
    }
  }
}

/**
 * Convierte un sticker WebP (estático o animado) + pista de audio opcional a MP4 H.264/AAC.
 */
export async function webpStickerToVideoMp4({
  webpBuffer,
  audioBuffer = null,
  audioMime = 'audio/ogg; codecs=opus',
  hintSeconds = 0,
}) {
  const ffmpegBin = getFfmpegBin()
  const workDir = tmpPath(`tovid_${Date.now()}_${randomBytes(4).toString('hex')}`)
  await fs.mkdir(workDir, { recursive: true })

  try {
    const meta = await sharp(webpBuffer, { animated: true }).metadata()
    const totalPages = Math.max(1, Number(meta?.pages) || 1)
    const isAnimated = totalPages > 1

    let audioPath = null
    let targetSec = 0
    if (audioBuffer && audioBuffer.length > 0) {
      const audExt = inferAudioExt(audioBuffer, audioMime)
      audioPath = path.join(workDir, `audio.${audExt}`)
      await fs.writeFile(audioPath, audioBuffer)
      const probed = await probeMediaDuration(ffmpegBin, audioPath)
      const rawSec = probed > 0 ? probed : Number(hintSeconds) || 5
      targetSec = Math.min(MAX_AUDIO_DURATION, Math.max(1, rawSec))
    }

    const outMp4 = path.join(workDir, 'output.mp4')
    const baseVf = 'pad=ceil(iw/2)*2:ceil(ih/2)*2:0:0:black,format=yuv420p'

    if (!isAnimated) {
      if (!audioPath) {
        throw new Error('Este sticker es estático y no contiene audio ni animación.')
      }
      const frame0 = path.join(workDir, 'frame0.png')
      await sharp(webpBuffer, { page: 0 }).flatten({ background: '#000000' }).png({ compressionLevel: 2 }).toFile(frame0)

      await execFileAsync(
        ffmpegBin,
        [
          '-y',
          '-loop', '1',
          '-framerate', '24',
          '-i', frame0,
          '-i', audioPath,
          '-vf', baseVf,
          '-c:v', 'libx264',
          '-preset', 'veryfast',
          '-tune', 'stillimage',
          '-crf', '22',
          '-pix_fmt', 'yuv420p',
          '-c:a', 'aac',
          '-b:a', '128k',
          '-ar', '44100',
          '-ac', '2',
          '-t', (targetSec + 0.1).toFixed(2),
          '-shortest',
          '-movflags', '+faststart',
          outMp4,
        ],
        { timeout: 90_000, maxBuffer: 16 * 1024 * 1024 }
      )

      const mp4Buffer = await fs.readFile(outMp4)
      return { mp4Buffer, isAnimated: false, hasAudio: true, durationSec: targetSec }
    }

    const frameCount = Math.min(totalPages, MAX_EXTRACT_FRAMES)
    const delays = Array.isArray(meta?.delay) ? meta.delay : []
    const framePaths = new Array(frameCount)

    for (let start = 0; start < frameCount; start += FRAME_BATCH_SIZE) {
      const batch = []
      const end = Math.min(frameCount, start + FRAME_BATCH_SIZE)
      for (let i = start; i < end; i++) {
        const fp = path.join(workDir, `f_${String(i).padStart(4, '0')}.png`)
        framePaths[i] = fp
        batch.push(
          sharp(webpBuffer, { page: i })
            .flatten({ background: '#000000' })
            .png({ compressionLevel: 1 })
            .toFile(fp)
        )
      }
      await Promise.all(batch)
    }

    const frameDurs = framePaths.map((_, i) => {
      const ms = Number(delays[i])
      return Math.max(0.02, (Number.isFinite(ms) && ms > 0 ? ms : 40) / 1000)
    })
    const loopSec = Math.max(0.1, frameDurs.reduce((acc, s) => acc + s, 0))
    const desiredVideoSec = audioPath ? targetSec + 0.35 : (loopSec < 1.5 ? 2.0 : loopSec)
    const cycles = Math.max(1, Math.min(120, Math.ceil(desiredVideoSec / loopSec)))

    const concatLines = ['ffconcat version 1.0']
    for (let c = 0; c < cycles; c++) {
      for (let i = 0; i < framePaths.length; i++) {
        concatLines.push(`file '${escapeConcatPath(framePaths[i])}'`)
        concatLines.push(`duration ${frameDurs[i].toFixed(3)}`)
      }
    }
    concatLines.push(`file '${escapeConcatPath(framePaths[framePaths.length - 1])}'`)

    const concatPath = path.join(workDir, 'concat.txt')
    await fs.writeFile(concatPath, concatLines.join('\n'))

    const ffmpegArgs = [
      '-y',
      '-f', 'concat',
      '-safe', '0',
      '-i', concatPath,
      ...(audioPath ? ['-i', audioPath] : []),
      '-vf', `fps=24,${baseVf}`,
      '-c:v', 'libx264',
      '-preset', 'veryfast',
      '-crf', '22',
      '-pix_fmt', 'yuv420p',
      ...(audioPath
        ? ['-c:a', 'aac', '-b:a', '128k', '-ar', '44100', '-ac', '2', '-t', (targetSec + 0.1).toFixed(2), '-shortest']
        : ['-an', '-t', (cycles * loopSec).toFixed(2)]),
      '-movflags', '+faststart',
      outMp4,
    ]

    await execFileAsync(ffmpegBin, ffmpegArgs, {
      timeout: 120_000,
      maxBuffer: 16 * 1024 * 1024,
    })

    const mp4Buffer = await fs.readFile(outMp4)
    return {
      mp4Buffer,
      isAnimated: true,
      hasAudio: Boolean(audioPath),
      durationSec: audioPath ? targetSec : loopSec,
    }
  } finally {
    await fs.rm(workDir, { recursive: true, force: true }).catch(() => {})
  }
}

let handler = async (m, { conn, usedPrefix, command }) => {
  const cmd = String(command || '').toLowerCase()
  const isVideoMode = VIDEO_COMMANDS.has(cmd)
  const q = m.quoted || m

  await ensurePatched()

  const rawQuotedMsg =
    m?.msg?.contextInfo?.quotedMessage ||
    m?.message?.extendedTextMessage?.contextInfo?.quotedMessage ||
    null

  const info = detectMediaInfo(q, rawQuotedMsg)
  const qMime = String(q?.mimetype || q?.msg?.mimetype || info?.mime || '').toLowerCase()
  const qType = String(q?.mtype || q?.mediaType || '').toLowerCase()
  const isSticker = info.kind === 'webp' || /webp/.test(qMime) || /sticker/.test(qType)

  if (!isSticker) {
    return m.reply(
      isVideoMode
        ? `🎬 Responde a un *sticker (con audio o animado)* con *${usedPrefix + command}* para convertirlo en video.`
        : `🖼️ Responde a un *sticker* con *${usedPrefix + command}* para convertirlo en imagen.`
    )
  }

  try { await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }) } catch {}

  try {
    const stickerInfo = info.kind === 'webp' ? info : { ...info, dlType: 'sticker' }
    let stickerBuf = await downloadBuffer(q, stickerInfo, conn)
    if ((!stickerBuf || !stickerBuf.length) && typeof q.download === 'function') {
      stickerBuf = await q.download().catch(() => null)
    }
    if (!stickerBuf || stickerBuf.length < 32) {
      throw new Error('No se pudo descargar el sticker.')
    }
    if (isLottiePayload(stickerBuf, info, q)) {
      throw new Error('Los stickers vectoriales Lottie (.tgs) no se pueden convertir; usa un sticker WebP normal, animado o con audio.')
    }

    if (!isVideoMode) {
      const outFormat = cmd === 'jpg' ? 'jpg' : 'png'
      const imgBuf = await webpStickerToImage(stickerBuf, outFormat)
      if (!imgBuf || imgBuf.length < 100) {
        throw new Error('No se pudo renderizar la imagen del sticker.')
      }

      await conn.sendMessage(
        m.chat,
        {
          image: imgBuf,
          mimetype: outFormat === 'jpg' ? 'image/jpeg' : 'image/png',
          caption: '',
        },
        { quoted: m }
      )

      try { await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }) } catch {}
      return
    }

    // Modo #tovideo / #tovid / #tomp4 / #togif
    const quotedId = q?.id || q?.key?.id || m?.msg?.contextInfo?.stanzaId || ''
    let embeddedAudio = info.embeddedAudio || q?.audioMessage || q?.msg?.audioMessage || null
    if (!embeddedAudio && quotedId && globalThis.__recentAudioStickers?.has(quotedId)) {
      const cached = globalThis.__recentAudioStickers.get(quotedId)
      embeddedAudio = cached?.audioMessage || cached?.embeddedAudio || null
    }

    let audioBuf = null
    if (embeddedAudio) {
      audioBuf = await downloadBuffer(
        q,
        {
          mediaObj: embeddedAudio,
          dlType: 'audio',
          mime: embeddedAudio.mimetype || 'audio/ogg; codecs=opus',
          embeddedAudio: true,
        },
        conn
      )
      if (!audioBuf || !audioBuf.length) {
        throw new Error('Este sticker tiene audio adjunto, pero no se pudo descargar su pista de audio (claves vencidas o no reenviadas).')
      }
    }

    const anim = Boolean(info.isAnimated || isWebpAnimated(stickerBuf))
    if (!audioBuf && !anim) {
      try { await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }) } catch {}
      return m.reply(
        `⚠️ Este sticker es estático y no tiene audio integrado.\n` +
        `> ▸ Usa *${usedPrefix}toimg* para extraerlo como imagen o responde a un *sticker con audio / animado*.`
      )
    }

    const { mp4Buffer, isAnimated, hasAudio, durationSec } = await webpStickerToVideoMp4({
      webpBuffer: stickerBuf,
      audioBuffer: audioBuf,
      audioMime: embeddedAudio?.mimetype || 'audio/ogg; codecs=opus',
      hintSeconds: embeddedAudio?.seconds || info.seconds || 0,
    })

    if (!mp4Buffer || mp4Buffer.length < 1000) {
      throw new Error('No se pudo generar el archivo MP4.')
    }

    const isGifMode = cmd === 'togif' && !hasAudio
    await conn.sendMessage(
      m.chat,
      {
        video: mp4Buffer,
        mimetype: 'video/mp4',
        ...(isGifMode ? { gifPlayback: true } : {}),
        caption: hasAudio
          ? `🎬 *Sticker con audio → Video*\n> ▸ _Duración: ${Math.max(1, Math.round(durationSec))}s · ${isAnimated ? 'Animado' : 'Estático'}_`
          : '',
      },
      { quoted: m }
    )

    try { await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } }) } catch {}
  } catch (e) {
    console.error(`[${command || 'toimg'}] Error:`, e)
    try { await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }) } catch {}
    await m.reply(`❌ *No se pudo convertir el sticker:*\n_${e?.message || String(e)}_`)
  }
}

handler.help = ['toimg (reply a sticker)', 'tovideo (reply a sticker con audio o animado)']
handler.tags = ['sticker']
handler.command = [
  'toimg',
  'topng',
  'toimagen',
  'jpg',
  'tovideo',
  'tovid',
  'tomp4',
  'togif',
  'stovideo',
  'stickertovideo',
]
handler.group = true

export default handler
