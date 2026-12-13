import {
	proto,
	downloadMediaMessage,
	downloadContentFromMessage
} from 'baileys'
import { tmpPath } from './tmp.js'
import protobuf from 'protobufjs/minimal.js'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import { existsSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const execFileAsync = promisify(execFile)
const MAX_ANIM_DURATION = 35
const MAX_AUDIO_DURATION = 90
const MAX_DURATION = MAX_ANIM_DURATION
const MAX_WEBP_BYTES = 900 * 1024
const STRICT_COMPAT_WEBP_BYTES = 500 * 1024
const WEBP_EXIF_RESERVE = 2048
const MAX_AUDIO_BYTES = 450 * 1024
const SESSION_SECONDS = 60
const FFMPEG_TIMEOUT_MS = 90_000
const FFPROBE_TIMEOUT_MS = 15_000
const FFMPEG_MAX_BUFFER = 16 * 1024 * 1024

if (!globalThis.__audioStickerSessions) {
	globalThis.__audioStickerSessions = new Map()
}
const sessions = globalThis.__audioStickerSessions

function getStickerTmpPath(filename) {
	try {
		return tmpPath(filename)
	} catch (_) {
		return path.join(os.tmpdir(), filename)
	}
}

function getFfmpegBin() {
	if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
	const candidatePaths = [
		path.join(process.cwd(), 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'),
		'/usr/bin/ffmpeg',
		'/usr/local/bin/ffmpeg'
	]
	for (const p of candidatePaths) {
		if (existsSync(p)) return p
	}
	return 'ffmpeg'
}

const ffmpegFrameSyncCache = new Map()

/**
 * Devuelve `-fps_mode` en FFmpeg >= 5.1 y `-vsync` en versiones anteriores (4.x),
 * evitando fallos de `Unrecognized option 'fps_mode'`.
 */
async function getFfmpegFrameSyncOption(ffmpegBin = getFfmpegBin(), execFn = execFileAsync) {
	const cacheKey = execFn === execFileAsync ? String(ffmpegBin || 'ffmpeg') : null
	if (cacheKey && ffmpegFrameSyncCache.has(cacheKey)) {
		return ffmpegFrameSyncCache.get(cacheKey)
	}

	let option = '-fps_mode'
	try {
		const res = await execFn(ffmpegBin, ['-version'], { timeout: 4000, maxBuffer: 1024 * 1024 })
		const firstLine = String(res?.stdout || '').split('\n')[0] || ''
		const verMatch = firstLine.match(/ffmpeg version (?:n)?(\d+)\.(\d+)/i)
		if (verMatch) {
			const major = Number(verMatch[1])
			const minor = Number(verMatch[2])
			option = major > 5 || (major === 5 && minor >= 1) ? '-fps_mode' : '-vsync'
		} else if (/ffmpeg version (?:git-)?(201\d|2020|2021)-/i.test(firstLine)) {
			option = '-vsync'
		} else if (/ffmpeg version/i.test(firstLine)) {
			const helpRes = await execFn(ffmpegBin, ['-hide_banner', '-h', 'full'], {
				timeout: 5000,
				maxBuffer: 8 * 1024 * 1024
			}).catch(() => null)
			const helpTxt = String(helpRes?.stdout || '')
			if (helpTxt && /-vsync\b/.test(helpTxt) && !/-fps_mode\b/.test(helpTxt)) {
				option = '-vsync'
			}
		}
	} catch {}

	if (cacheKey) ffmpegFrameSyncCache.set(cacheKey, option)
	return option
}

function getFfprobeBin(ffmpegBin) {
	if (process.env.FFPROBE_PATH && existsSync(process.env.FFPROBE_PATH)) return process.env.FFPROBE_PATH
	const isWin = process.platform === 'win32'
	const exeName = isWin ? 'ffprobe.exe' : 'ffprobe'
	const candidates = []
	if (ffmpegBin && path.isAbsolute(ffmpegBin)) {
		candidates.push(path.join(path.dirname(ffmpegBin), exeName))
	}
	candidates.push('/usr/bin/ffprobe', '/usr/local/bin/ffprobe')
	for (const p of candidates) {
		if (existsSync(p)) return p
	}
	return null
}

function patchProtoInstance(p) {
	const M = p?.Message
	if (!M || M.__audioStickerPatchedV5) return

	if (M.StickerMessage) {
		const prevStickerEncode = M.StickerMessage.encode
		M.StickerMessage.encode = function (message, writer, q) {
			const audio = message?.audioMessage
			if (audio && Object.prototype.hasOwnProperty.call(message, 'audioMessage')) {
				delete message.audioMessage
			}
			const w = prevStickerEncode.call(this, message, writer, q)
			if (audio && M.AudioMessage) {
				message.audioMessage = audio
				M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim()
			}
			return w
		}

		const prevStickerDecode = M.StickerMessage.decode
		M.StickerMessage.decode = function (r, l, e, n) {
			const isReader = r && typeof r.uint32 === 'function'
			const startPos = isReader ? r.pos : 0
			const len = l !== undefined ? l : (isReader ? r.len - r.pos : r.length)
			const rawBytes = isReader && r.buf ? r.buf.subarray(startPos, startPos + len) : (Buffer.isBuffer(r) || r instanceof Uint8Array ? r : null)

			const sticker = prevStickerDecode.call(this, r, l, e, n)

			if (rawBytes && rawBytes.length > 0 && M.AudioMessage) {
				try {
					const reader = protobuf.Reader.create(rawBytes)
					while (reader.pos < reader.len) {
						const tag = reader.uint32()
						const field = tag >>> 3
						if (field === 26) {
							const audio = M.AudioMessage.decode(reader, reader.uint32())
							if (audio) sticker.audioMessage = audio
						} else {
							reader.skipType(tag & 7)
						}
					}
				} catch (_) {}
			}

			return sticker
		}

		if (typeof M.StickerMessage.fromObject === 'function') {
			const prevStickerFromObj = M.StickerMessage.fromObject
			M.StickerMessage.fromObject = function (object) {
				const msg = prevStickerFromObj.call(this, object)
				if (object?.audioMessage) {
					msg.audioMessage = M.AudioMessage?.fromObject
						? M.AudioMessage.fromObject(object.audioMessage)
						: object.audioMessage
				}
				return msg
			}
		}

		if (typeof M.StickerMessage.toObject === 'function') {
			const prevStickerToObj = M.StickerMessage.toObject
			M.StickerMessage.toObject = function (message, options) {
				const obj = prevStickerToObj.call(this, message, options)
				if (message?.audioMessage) {
					obj.audioMessage = M.AudioMessage?.toObject
						? M.AudioMessage.toObject(message.audioMessage, options)
						: message.audioMessage
				}
				return obj
			}
		}

		const prevStickerToJSON = M.StickerMessage.prototype.toJSON
		M.StickerMessage.prototype.toJSON = function () {
			const obj = prevStickerToJSON ? prevStickerToJSON.call(this) : {}
			if (this.audioMessage) {
				obj.audioMessage = typeof this.audioMessage.toJSON === 'function'
					? this.audioMessage.toJSON()
					: this.audioMessage
			}
			return obj
		}
	}

	const prevMsgEncode = M.encode
	M.encode = function (message, writer) {
		const asm = message?.audioStickerMessage
		if (asm) {
			if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) {
				delete message.stickerMessage
			}
			if (Object.prototype.hasOwnProperty.call(message, 'audioStickerMessage')) {
				delete message.audioStickerMessage
			}
		}
		const w = prevMsgEncode.call(this, message, writer)
		if (asm && M.FutureProofMessage) {
			message.audioStickerMessage = asm
			M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim()
		}
		return w
	}

	const prevMsgDecode = M.decode
	M.decode = function (r, l, e) {
		const isReader = r && typeof r.uint32 === 'function'
		const startPos = isReader ? r.pos : 0
		const len = l !== undefined ? l : (isReader ? r.len - r.pos : r.length)
		const rawBytes = isReader && r.buf ? r.buf.subarray(startPos, startPos + len) : (Buffer.isBuffer(r) || r instanceof Uint8Array ? r : null)

		const msg = prevMsgDecode.call(this, r, l, e)

		if (rawBytes && rawBytes.length > 0) {
			try {
				const reader = protobuf.Reader.create(rawBytes)
				while (reader.pos < reader.len) {
					const tag = reader.uint32()
					const field = tag >>> 3
					if (field === 134) {
						const asm = M.FutureProofMessage.decode(reader, reader.uint32())
						if (asm?.message) {
							msg.audioStickerMessage = asm
							const innerSticker = asm.message.stickerMessage
							if (innerSticker) {
								if (!msg.stickerMessage) msg.stickerMessage = innerSticker
								if (innerSticker.audioMessage && msg.stickerMessage) {
									msg.stickerMessage.audioMessage = innerSticker.audioMessage
								}
							}
						}
					} else {
						reader.skipType(tag & 7)
					}
				}
			} catch (_) {}
		}

		return msg
	}

	if (typeof M.fromObject === 'function') {
		const prevMsgFromObj = M.fromObject
		M.fromObject = function (object) {
			const msg = prevMsgFromObj.call(this, object)
			if (object?.audioStickerMessage) {
				const inner = object.audioStickerMessage.message || object.audioStickerMessage
				if (inner?.stickerMessage && object.audioStickerMessage.message?.stickerMessage?.audioMessage) {
					inner.stickerMessage.audioMessage = object.audioStickerMessage.message.stickerMessage.audioMessage
				}
				msg.audioStickerMessage = { message: inner }
				delete msg.stickerMessage
				if (inner) {
					Object.setPrototypeOf(msg, inner)
				}
			}
			return msg
		}
	}

	if (typeof M.toObject === 'function') {
		const prevMsgToObj = M.toObject
		M.toObject = function (message, options) {
			const obj = prevMsgToObj.call(this, message, options)
			if (message?.audioStickerMessage) {
				obj.audioStickerMessage = M.FutureProofMessage?.toObject
					? M.FutureProofMessage.toObject(message.audioStickerMessage, options)
					: message.audioStickerMessage
			}
			return obj
		}
	}

	const prevMsgToJSON = M.prototype.toJSON
	M.prototype.toJSON = function () {
		const obj = prevMsgToJSON ? prevMsgToJSON.call(this) : {}
		if (this.audioStickerMessage) {
			obj.audioStickerMessage = typeof this.audioStickerMessage.toJSON === 'function'
				? this.audioStickerMessage.toJSON()
				: this.audioStickerMessage
		}
		return obj
	}

	M.__audioStickerPatchedV5 = true
}

async function ensurePatched() {
	patchProtoInstance(proto)
	for (const pkg of ['baileys', '@whiskeysockets/baileys']) {
		try {
			const mod = await import(pkg)
			if (mod?.proto) patchProtoInstance(mod.proto)
			if (mod?.default?.proto) patchProtoInstance(mod.default.proto)
		} catch (_) {}
	}
}

// Parchear inmediatamente al cargar
ensurePatched().catch(() => {})

function unwrapMessageContainer(raw) {
	let cur = raw
	for (let i = 0; i < 8 && cur; i++) {
		const next =
			cur.ephemeralMessage?.message ||
			cur.viewOnceMessageV2?.message ||
			cur.viewOnceMessageV2Extension?.message ||
			cur.viewOnceMessage?.message ||
			cur.documentWithCaptionMessage?.message ||
			cur.editedMessage?.message ||
			cur.audioStickerMessage?.message ||
			cur.futureProofMessage?.message
		if (!next) break
		cur = next
	}
	return cur || {}
}

function extractAudioMessageFromSticker(node, mediaObj, container, rawMsg = null) {
	if (!node && !mediaObj && !container && !rawMsg) return null
	const cont = container || unwrapMessageContainer(node?.message || node?.fakeObj?.message || {})
	const direct = node?.msg && typeof node.msg === 'object' ? node.msg : null

	let audio =
		mediaObj?.audioMessage ||
		node?.audioMessage ||
		cont?.stickerMessage?.audioMessage ||
		cont?.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
		cont?.audioStickerMessage?.message?.audioMessage ||
		cont?.audioMessage ||
		direct?.audioMessage ||
		node?.message?.stickerMessage?.audioMessage ||
		node?.message?.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
		node?.fakeObj?.message?.stickerMessage?.audioMessage ||
		node?.vM?.message?.stickerMessage?.audioMessage ||
		null

	if (!audio && rawMsg) {
		const rawCont = unwrapMessageContainer(rawMsg?.message || rawMsg)
		audio =
			rawCont?.stickerMessage?.audioMessage ||
			rawCont?.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
			rawCont?.audioStickerMessage?.message?.audioMessage ||
			rawCont?.audioMessage ||
			null
	}

	const id = node?.id || node?.key?.id || node?.stanzaId
	if (!audio && id && globalThis.__recentAudioStickers?.has(id)) {
		const cached = globalThis.__recentAudioStickers.get(id)
		audio = cached?.audioMessage || cached?.embeddedAudio || null
	}

	if (audio && (audio.url || audio.directPath || audio.mediaKey || audio.mimetype)) {
		return audio
	}
	return null
}

function toMediaBuffer(value) {
	if (!value) return null
	if (Buffer.isBuffer(value)) return value
	if (value instanceof Uint8Array) return Buffer.from(value)
	if (value?.type === 'Buffer' && Array.isArray(value.data)) return Buffer.from(value.data)
	if (Array.isArray(value)) return Buffer.from(value)
	if (typeof value === 'string') return Buffer.from(value, 'base64')
	if (typeof value === 'object') {
		const keys = Object.keys(value)
		if (keys.length > 0 && keys.every(k => /^\d+$/.test(k))) {
			const arr = new Uint8Array(keys.length)
			for (let i = 0; i < keys.length; i++) arr[i] = Number(value[i] ?? 0)
			return Buffer.from(arr)
		}
	}
	return null
}

function normalizeMediaObject(mediaObj) {
	if (!mediaObj || typeof mediaObj !== 'object') return null
	const copy = { ...mediaObj }
	if (copy.mediaKey) copy.mediaKey = toMediaBuffer(copy.mediaKey) || copy.mediaKey
	if (copy.fileSha256) copy.fileSha256 = toMediaBuffer(copy.fileSha256) || copy.fileSha256
	if (copy.fileEncSha256) copy.fileEncSha256 = toMediaBuffer(copy.fileEncSha256) || copy.fileEncSha256
	if (copy.waveform) copy.waveform = toMediaBuffer(copy.waveform) || copy.waveform
	return copy
}

function cacheRecentAudioSticker(msgId, audioMessage, seconds = 0) {
	if (!msgId || !audioMessage) return
	if (!globalThis.__recentAudioStickers) globalThis.__recentAudioStickers = new Map()
	globalThis.__recentAudioStickers.set(msgId, {
		embeddedAudio: audioMessage,
		audioMessage,
		seconds: audioMessage.seconds || seconds || 0,
		time: Date.now()
	})
	if (globalThis.__recentAudioStickers.size > 200) {
		const oldestKey = globalThis.__recentAudioStickers.keys().next().value
		if (oldestKey !== undefined) globalThis.__recentAudioStickers.delete(oldestKey)
	}
}

function detectMediaInfo(node, rawMsg = null) {
	if (!node) return { kind: null, mime: '', seconds: 0, mediaObj: null, dlType: null, hasAudio: false, embeddedAudio: null }

	const container = unwrapMessageContainer(node.message || node.fakeObj?.message || {})
	const mtype =
		node.mtype ||
		node.type ||
		Object.keys(container).find(k =>
			/imageMessage|videoMessage|stickerMessage|audioMessage|documentMessage/i.test(k)
		) ||
		''

	const directMsg =
		node.msg && typeof node.msg === 'object' && (node.msg.mediaKey || node.msg.url || node.msg.directPath || node.msg.mimetype)
			? node.msg
			: null

	const mediaObj =
		directMsg ||
		container[mtype] ||
		container.videoMessage ||
		container.imageMessage ||
		container.stickerMessage ||
		container.audioMessage ||
		container.documentMessage ||
		(node.mediaKey || node.url || node.directPath ? node : null)

	const mime = String(node.mimetype || mediaObj?.mimetype || '').toLowerCase()
	const seconds = Number(mediaObj?.seconds || node.seconds || node.msg?.seconds || 0)

	if (/video/i.test(mime) || /videoMessage/i.test(mtype)) {
		const dlType = /documentMessage/i.test(mtype) ? 'document' : 'video'
		return { kind: 'video', mime: mime || 'video/mp4', seconds, mediaObj, dlType, hasAudio: false, embeddedAudio: null }
	}
	if (/webp/i.test(mime) || /stickerMessage/i.test(mtype)) {
		const isAnim = Boolean(mediaObj?.isAnimated ?? node.isAnimated)
		const embeddedAudio = extractAudioMessageFromSticker(node, mediaObj, container, rawMsg)

		if (embeddedAudio) {
			const msgId = node?.id || node?.key?.id || node?.stanzaId
			cacheRecentAudioSticker(msgId, embeddedAudio, seconds)
		}

		return {
			kind: 'webp',
			mime: 'image/webp',
			seconds: embeddedAudio?.seconds || seconds,
			isAnimated: isAnim,
			mediaObj,
			dlType: 'sticker',
			hasAudio: Boolean(embeddedAudio),
			embeddedAudio
		}
	}
	if (/image/i.test(mime) || /imageMessage/i.test(mtype)) {
		const dlType = /documentMessage/i.test(mtype) ? 'document' : 'image'
		return { kind: 'image', mime: mime || 'image/jpeg', seconds: 0, mediaObj, dlType, hasAudio: false, embeddedAudio: null }
	}
	if (/audio|ogg|opus|mpeg|mp3|wav|m4a|aac/i.test(mime) || /audioMessage/i.test(mtype)) {
		const dlType = /documentMessage/i.test(mtype) ? 'document' : 'audio'
		return { kind: 'audio', mime: mime || 'audio/mpeg', seconds, mediaObj, dlType, hasAudio: true, embeddedAudio: null }
	}
	return { kind: null, mime: '', seconds: 0, mediaObj: null, dlType: null, hasAudio: false, embeddedAudio: null }
}

async function downloadBuffer(node, info, client) {
	if (!node) return null

	const normMediaObj = normalizeMediaObject(info?.mediaObj)

	// 1. Descarga directa por stream Baileys del mediaObj específico si existe
	if (normMediaObj && info?.dlType && (normMediaObj.mediaKey || normMediaObj.directPath || normMediaObj.url)) {
		if (!normMediaObj.mediaKey && (normMediaObj.url || normMediaObj.directPath)) {
			try {
				const rawUrl = normMediaObj.url || `https://mmg.whatsapp.net${normMediaObj.directPath}`
				const resp = await fetch(rawUrl)
				if (resp.ok) {
					const arr = await resp.arrayBuffer()
					const buf = Buffer.from(arr)
					if (buf.length) return buf
				}
			} catch (_) {}
		}
		try {
			const stream = await downloadContentFromMessage(normMediaObj, info.dlType)
			const chunks = []
			for await (const chunk of stream) {
				chunks.push(chunk)
			}
			const buf = Buffer.concat(chunks)
			if (buf.length) return buf
		} catch (_) {}
		if (normMediaObj.directPath && normMediaObj.url) {
			try {
				const stream = await downloadContentFromMessage({ ...normMediaObj, directPath: undefined }, info.dlType)
				const chunks = []
				for await (const chunk of stream) {
					chunks.push(chunk)
				}
				const buf = Buffer.concat(chunks)
				if (buf.length) return buf
			} catch (_) {}
		}
	}

	// 2. Si se pidió un mediaObj sintético específico (ej: embeddedAudio en un sticker)
	if (normMediaObj && info?.dlType) {
		try {
			const synthetic = {
				key: node.key || { remoteJid: node.chat || 'status@broadcast', id: '0' },
				message: { [`${info.dlType}Message`]: normMediaObj }
			}
			const buf = await downloadMediaMessage(
				synthetic,
				'buffer',
				{},
				{
					logger: { info: () => {}, error: () => {}, warn: () => {} },
					reuploadRequest: client?.updateMediaMessage
				}
			)
			if (buf?.length) return buf
		} catch (_) {}
	}

	// 3. Método nativo del mensaje (si no es un audio extraído de un sticker)
	if (!info?.embeddedAudio && typeof node.download === 'function') {
		try {
			const buf = await node.download()
			if (buf?.length) return buf
		} catch (_) {}
	}

	// 4. Fallback a downloadMediaMessage directo del nodo
	if (!info?.embeddedAudio && (node.fakeObj?.message || node.message)) {
		try {
			const msgObj = node.fakeObj?.message ? node.fakeObj : node
			const buf = await downloadMediaMessage(
				msgObj,
				'buffer',
				{},
				{
					logger: { info: () => {}, error: () => {}, warn: () => {} },
					reuploadRequest: client?.updateMediaMessage
				}
			)
			if (buf?.length) return buf
		} catch (_) {}
	}

	return null
}

export {
	execFileAsync,
	MAX_ANIM_DURATION,
	MAX_AUDIO_DURATION,
	MAX_DURATION,
	MAX_WEBP_BYTES,
	STRICT_COMPAT_WEBP_BYTES,
	WEBP_EXIF_RESERVE,
	MAX_AUDIO_BYTES,
	SESSION_SECONDS,
	FFMPEG_TIMEOUT_MS,
	FFPROBE_TIMEOUT_MS,
	FFMPEG_MAX_BUFFER,
	getStickerTmpPath,
	getFfmpegBin,
	getFfmpegFrameSyncOption,
	getFfprobeBin,
	toMediaBuffer,
	normalizeMediaObject,
	cacheRecentAudioSticker,
	ensurePatched,
	detectMediaInfo,
	downloadBuffer
}
