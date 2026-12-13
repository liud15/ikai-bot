import { prepareWAMessageMedia, proto, normalizeMessageContent, getContentType } from 'baileys'
import { uploadMediaBufferToNewsletterCDN } from './simple.js'
import { resolveOfficialChannelInfo } from './menu-ui.js'
import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import {
	execFileAsync,
	MAX_AUDIO_DURATION,
	MAX_AUDIO_BYTES,
	FFMPEG_MAX_BUFFER,
	getStickerTmpPath,
	getFfmpegBin,
	cacheRecentAudioSticker,
	ensurePatched
} from './audio-sticker-proto.js'
import {
	getWebpDimensions,
	getAnimatedWebpStats,
	probeMediaDuration
} from './audio-sticker-webp.js'

function parseFfmpegDuration(stderrText) {
	const matches = [...String(stderrText || '').matchAll(/time=(\d+):(\d+):(\d+(?:\.\d+)?)/g)]
	if (!matches.length) return 0
	const last = matches[matches.length - 1]
	const sec = Number(last[1]) * 3600 + Number(last[2]) * 60 + Number(last[3])
	return Number.isFinite(sec) ? sec : 0
}

function generateWaveform(seedBuf, length = 64) {
	const wf = Buffer.alloc(length)
	for (let i = 0; i < length; i++) {
		const b = seedBuf && seedBuf.length ? seedBuf[(i * 19 + 7) % seedBuf.length] : i * 11
		wf[i] = 18 + (b % 76)
	}
	return wf
}

async function extractWaveformFromAudioFile(ffmpegBin, audioPath, length = 64) {
	try {
		const { stdout } = await execFileAsync(ffmpegBin, [
			'-y',
			'-i', audioPath,
			'-ac', '1',
			'-ar', '8000',
			'-f', 's16le',
			'pipe:1'
		], {
			encoding: 'buffer',
			timeout: 10_000,
			maxBuffer: 8 * 1024 * 1024
		})

		const pcm = Buffer.isBuffer(stdout) ? stdout : Buffer.from(stdout || [])
		const sampleCount = Math.floor(pcm.length / 2)
		if (sampleCount < length) return null

		const rawBars = new Float64Array(length)
		for (let i = 0; i < length; i++) {
			const start = Math.floor((i * sampleCount) / length)
			const end = Math.max(start + 1, Math.floor(((i + 1) * sampleCount) / length))
			let sumSq = 0
			for (let s = start; s < end; s++) {
				const sample = pcm.readInt16LE(s * 2)
				sumSq += sample * sample
			}
			rawBars[i] = Math.sqrt(sumSq / (end - start))
		}

		const sorted = Array.from(rawBars).sort((a, b) => a - b)
		const refPeak = sorted[Math.min(length - 1, Math.floor(length * 0.94))] || sorted[length - 1] || 1
		const normDiv = refPeak > 1 ? refPeak : 1

		const wf = Buffer.alloc(length)
		for (let i = 0; i < length; i++) {
			const scaled = Math.round((rawBars[i] / normDiv) * 84) + 12
			wf[i] = Math.max(8, Math.min(98, scaled))
		}
		return wf
	} catch (_) {
		return null
	}
}

async function convertToOggOpus(buffer, ext = 'mp3', hintSeconds = 0) {
	const ffmpegBin = getFfmpegBin()
	const tmpId = randomBytes(6).toString('hex')
	const inPath = getStickerTmpPath(`ptt_in_${tmpId}.${ext}`)
	const outPath = getStickerTmpPath(`ptt_out_${tmpId}.ogg`)

	const runOpus = async (kbps) => {
		const { stderr } = await execFileAsync(ffmpegBin, [
			'-y',
			'-i', inPath,
			'-vn', '-sn', '-dn',
			'-map', '0:a:0',
			'-t', String(MAX_AUDIO_DURATION),
			'-af', 'aresample=48000:async=1:first_pts=0',
			'-c:a', 'libopus',
			'-b:a', kbps,
			'-vbr', 'on',
			'-compression_level', '10',
			'-ac', '1',
			'-ar', '48000',
			'-application', 'audio',
			'-avoid_negative_ts', 'make_zero',
			'-f', 'ogg',
			outPath
		], { timeout: 60_000, maxBuffer: FFMPEG_MAX_BUFFER })
		const oggBuffer = await fs.readFile(outPath)
		const realSeconds = parseFfmpegDuration(stderr)
		return { oggBuffer, realSeconds }
	}

	try {
		await fs.writeFile(inPath, buffer)
		const probedSec = await probeMediaDuration(ffmpegBin, inPath)
		const effectiveSec = probedSec > 0 ? probedSec : hintSeconds
		const initialBitrate = effectiveSec > 55 ? '36k' : effectiveSec > 30 ? '48k' : '64k'

		let { oggBuffer, realSeconds } = await runOpus(initialBitrate)
		if (oggBuffer && oggBuffer.length > MAX_AUDIO_BYTES) {
			({ oggBuffer, realSeconds } = await runOpus('28k'))
		}
		if (oggBuffer && oggBuffer.length > MAX_AUDIO_BYTES) {
			({ oggBuffer, realSeconds } = await runOpus('22k'))
		}
		if (!oggBuffer || oggBuffer.length < 200) {
			throw new Error('El archivo de audio generado está vacío o es demasiado corto.')
		}
		const realWaveform = await extractWaveformFromAudioFile(ffmpegBin, outPath, 64)
		return {
			oggBuffer,
			realSeconds,
			waveform: realWaveform || generateWaveform(oggBuffer)
		}
	} finally {
		await fs.unlink(inPath).catch(() => {})
		await fs.unlink(outPath).catch(() => {})
	}
}

async function buildAudioMessageFromBuffer(client, buffer, ext, fallbackSeconds = 0, opts = {}) {
	const { oggBuffer, realSeconds, waveform: extractedWf } = await convertToOggOpus(buffer, ext, fallbackSeconds)

	const chosenSec = realSeconds > 0 ? realSeconds : fallbackSeconds > 0 ? fallbackSeconds : 5
	const finalSeconds = Math.max(1, Math.min(MAX_AUDIO_DURATION, Math.round(chosenSec)))
	const waveform = extractedWf || generateWaveform(oggBuffer)

	if (typeof opts?.jid === 'string' && opts.jid.endsWith('@newsletter')) {
		const up = await uploadMediaBufferToNewsletterCDN(client, oggBuffer, 'audio')
		return proto.Message.AudioMessage.fromObject({
			url: up.mediaUrl,
			directPath: up.directPath,
			fileSha256: up.fileSha256,
			fileLength: up.fileLength,
			mimetype: 'audio/ogg; codecs=opus',
			ptt: true,
			seconds: finalSeconds,
			waveform
		})
	}

	const { audioMessage } = await prepareWAMessageMedia(
		{ audio: oggBuffer, mimetype: 'audio/ogg; codecs=opus', ptt: true },
		{ upload: client.waUploadToServer }
	)

	audioMessage.seconds = finalSeconds
	audioMessage.ptt = true
	audioMessage.mimetype = 'audio/ogg; codecs=opus'
	if (!audioMessage.waveform || !audioMessage.waveform.length) {
		audioMessage.waveform = waveform
	}

	return audioMessage
}

function toBinaryBuffer(val) {
	if (!val) return null
	if (Buffer.isBuffer(val)) return val
	if (val instanceof Uint8Array || Array.isArray(val)) return Buffer.from(val)
	if (typeof val === 'object' && Array.isArray(val.data)) return Buffer.from(val.data)
	if (typeof val === 'string') return Buffer.from(val, 'base64')
	return null
}

/**
 * Re-uploads an existing audio sticker track cleanly, skipping FFmpeg transcode
 * when the downloaded buffer is already a valid Ogg/Opus bitstream.
 */
async function prepareForwardedAudioMessage(client, audioBuf, embeddedAudio = {}) {
	if (
		Buffer.isBuffer(audioBuf) &&
		audioBuf.length > 16 &&
		audioBuf.subarray(0, 4).toString('ascii') === 'OggS'
	) {
		const finalSeconds = Math.max(
			1,
			Math.min(MAX_AUDIO_DURATION, Math.round(Number(embeddedAudio?.seconds) || 5))
		)
		const { audioMessage } = await prepareWAMessageMedia(
			{ audio: audioBuf, mimetype: 'audio/ogg; codecs=opus', ptt: true },
			{ upload: client.waUploadToServer }
		)
		audioMessage.seconds = finalSeconds
		audioMessage.ptt = true
		audioMessage.mimetype = 'audio/ogg; codecs=opus'
		const existingWaveform = toBinaryBuffer(embeddedAudio?.waveform)
		if (existingWaveform && existingWaveform.length > 0) {
			audioMessage.waveform = existingWaveform
		} else if (!audioMessage.waveform || !audioMessage.waveform.length) {
			audioMessage.waveform = generateWaveform(audioBuf)
		}
		return audioMessage
	}

	const mime = String(embeddedAudio?.mimetype || '')
	const ext = /ogg|opus/i.test(mime) ? 'ogg' : /mp4|m4a|aac/i.test(mime) ? 'm4a' : 'mp3'
	return await buildAudioMessageFromBuffer(client, audioBuf, ext, embeddedAudio?.seconds || 5)
}

function attachStickerContextInfo(stickerMsg, { chat = '', quoted = null, mentions = [] } = {}) {
	if (!stickerMsg) return
	const nextCtx = stickerMsg.contextInfo
		? (typeof proto.ContextInfo?.toObject === 'function'
			? proto.ContextInfo.toObject(stickerMsg.contextInfo)
			: { ...stickerMsg.contextInfo })
		: {}

	if (Array.isArray(mentions) && mentions.length > 0) {
		nextCtx.mentionedJid = mentions
	}

	if (quoted?.key && quoted?.message) {
		const quoteId = quoted.key.id || quoted.id
		const rawParticipant = quoted.key.participant || quoted.participant || quoted.sender || quoted.key.remoteJid
		const quoteRemote = quoted.key.remoteJid || quoted.chat
		const normalized = normalizeMessageContent(quoted.message) || quoted.message
		const qType = getContentType(normalized)
		let cleanQuoted = normalized
		if (qType && normalized[qType] && typeof normalized[qType] === 'object') {
			const { contextInfo: _drop, ...inner } = normalized[qType]
			cleanQuoted = { [qType]: inner }
		}
		if (quoteId) nextCtx.stanzaId = quoteId
		if (rawParticipant) nextCtx.participant = rawParticipant
		if (cleanQuoted) nextCtx.quotedMessage = cleanQuoted
		if (quoteRemote && chat && quoteRemote !== chat) nextCtx.remoteJid = quoteRemote
	}

	if (Object.keys(nextCtx).length > 0) {
		stickerMsg.contextInfo = typeof proto.ContextInfo?.fromObject === 'function'
			? proto.ContextInfo.fromObject(nextCtx)
			: nextCtx
	}
}

/**
 * Adjunta el contexto de reenviado del canal oficial a un StickerMessage.
 */
async function attachOfficialChannelContext(client, stickerMsg) {
	if (!stickerMsg) return
	const channelInfo = await resolveOfficialChannelInfo(client).catch(() => null)
	if (!channelInfo?.newsletterJid) return
	const prevCtx = stickerMsg.contextInfo
		? (typeof proto.ContextInfo?.toObject === 'function'
			? proto.ContextInfo.toObject(stickerMsg.contextInfo)
			: { ...stickerMsg.contextInfo })
		: {}
	const nextCtx = {
		...prevCtx,
		isForwarded: true,
		forwardingScore: 1,
		forwardedNewsletterMessageInfo: {
			newsletterJid: channelInfo.newsletterJid,
			newsletterName: channelInfo.newsletterName,
			serverMessageId: 100
		}
	}
	stickerMsg.contextInfo = typeof proto.ContextInfo?.fromObject === 'function'
		? proto.ContextInfo.fromObject(nextCtx)
		: nextCtx
}

async function sendCombinedAudioSticker(client, chat, stickerBuffer, isAnimated, audioMsg, options = {}) {
	await ensurePatched()
	const { width, height } = getWebpDimensions(stickerBuffer)
	const animStats = isAnimated ? getAnimatedWebpStats(stickerBuffer) : { frames: 1, avgFps: 0 }

	console.log('[AUDIOSTICKER SEND]', {
		chat,
		webpKB: Math.round(stickerBuffer.length / 1024),
		audioKB: Math.round(Number(audioMsg?.fileLength || 0) / 1024),
		width,
		height,
		isAnimated: Boolean(isAnimated),
		frames: animStats.frames,
		fps: animStats.avgFps
	})

	if (typeof chat === 'string' && chat.endsWith('@newsletter')) {
		const up = await uploadMediaBufferToNewsletterCDN(client, stickerBuffer, 'sticker')
		const makeNewsletterSticker = () => {
			const s = proto.Message.StickerMessage.fromObject({
				url: up.mediaUrl,
				directPath: up.directPath,
				fileSha256: up.fileSha256,
				fileLength: up.fileLength,
				mimetype: 'image/webp',
				width,
				height,
				isAnimated: Boolean(isAnimated),
				stickerSentTs: Date.now()
			})
			s.audioMessage = audioMsg
			return s
		}

		console.log('[AUDIOSTICKER CANAL CDN]', {
			chat,
			stickerPath: up.directPath,
			audioPath: audioMsg?.directPath || null,
			isAnimated: Boolean(isAnimated)
		})

		const prepared1 = { stickerMessage: makeNewsletterSticker() }
		const payloadWithCtx = {
			__proto__: prepared1,
			audioStickerMessage: { message: prepared1 },
			messageContextInfo: { messageSecret: randomBytes(32) }
		}

		try {
			const relayed = await client.relayMessage(chat, payloadWithCtx, {})
			const resolvedId = typeof relayed === 'string' ? relayed : relayed?.key?.id
			cacheRecentAudioSticker(resolvedId, audioMsg, audioMsg?.seconds)
			return relayed
		} catch (err1) {
			const msg1 = err1?.message || String(err1)
			if (!/ACK error (400|479)/i.test(msg1)) throw err1
			console.warn('[AUDIOSTICKER CANAL RETRY 1 - sin messageContextInfo]', msg1)

			const prepared2 = { stickerMessage: makeNewsletterSticker() }
			const payloadNoCtx = {
				__proto__: prepared2,
				audioStickerMessage: { message: prepared2 }
			}
			try {
				const relayed = await client.relayMessage(chat, payloadNoCtx, {})
				const resolvedId = typeof relayed === 'string' ? relayed : relayed?.key?.id
				cacheRecentAudioSticker(resolvedId, audioMsg, audioMsg?.seconds)
				return relayed
			} catch (err2) {
				const msg2 = err2?.message || String(err2)
				if (!/ACK error (400|479)/i.test(msg2)) throw err2
				console.warn('[AUDIOSTICKER CANAL RETRY 2 - stickerMessage directo]', msg2)
				const relayed = await client.relayMessage(chat, { stickerMessage: makeNewsletterSticker() }, {})
				const resolvedId = typeof relayed === 'string' ? relayed : relayed?.key?.id
				cacheRecentAudioSticker(resolvedId, audioMsg, audioMsg?.seconds)
				return relayed
			}
		}
	}

	const prepared = await prepareWAMessageMedia(
		{ sticker: stickerBuffer, isAnimated },
		{ upload: client.waUploadToServer }
	)

	prepared.stickerMessage.width = width
	prepared.stickerMessage.height = height
	prepared.stickerMessage.isAnimated = Boolean(isAnimated)
	prepared.stickerMessage.audioMessage = audioMsg
	if (!options.skipChannelForward && !options.quoted) {
		await attachOfficialChannelContext(client, prepared.stickerMessage)
	}
	attachStickerContextInfo(prepared.stickerMessage, {
		chat,
		quoted: options.quoted || null,
		mentions: options.mentions || []
	})

	const payload = {
		__proto__: prepared,
		audioStickerMessage: { message: prepared },
		messageContextInfo: { messageSecret: randomBytes(32) }
	}

	const relayed = await client.relayMessage(chat, payload, {})
	const resolvedId = typeof relayed === 'string' ? relayed : relayed?.key?.id
	cacheRecentAudioSticker(resolvedId, audioMsg, audioMsg?.seconds)
	return relayed
}
sendCombinedAudioSticker.supportsContextOptions = true

export {
	extractWaveformFromAudioFile,
	buildAudioMessageFromBuffer,
	prepareForwardedAudioMessage,
	attachOfficialChannelContext,
	sendCombinedAudioSticker
}
