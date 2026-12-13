import fs from 'node:fs/promises'
import {
	execFileAsync,
	MAX_WEBP_BYTES,
	STRICT_COMPAT_WEBP_BYTES,
	FFPROBE_TIMEOUT_MS,
	FFMPEG_TIMEOUT_MS,
	FFMPEG_MAX_BUFFER,
	getFfprobeBin
} from './audio-sticker-proto.js'

function buildExifPayload(packname, author) {
	const json = {
		'sticker-pack-id': 'com.ikai.audiosticker',
		'sticker-pack-name': String(packname ?? ''),
		'sticker-pack-publisher': String(author ?? ''),
		emojis: ['🔊']
	}
	const exifAttr = Buffer.from([
		0x49, 0x49, 0x2a, 0x00, 0x08, 0x00, 0x00, 0x00,
		0x01, 0x00, 0x41, 0x57, 0x07, 0x00, 0x00, 0x00,
		0x00, 0x00, 0x16, 0x00, 0x00, 0x00
	])
	const jsonBuff = Buffer.from(JSON.stringify(json), 'utf-8')
	const exif = Buffer.concat([exifAttr, jsonBuff])
	exif.writeUIntLE(jsonBuff.length, 14, 4)
	return exif
}

function injectExifRiffFallback(webpBuffer, exifData) {
	if (
		!Buffer.isBuffer(webpBuffer) ||
		webpBuffer.length < 16 ||
		webpBuffer.toString('ascii', 0, 4) !== 'RIFF' ||
		webpBuffer.toString('ascii', 8, 12) !== 'WEBP'
	) {
		return webpBuffer
	}

	const chunks = []
	let offset = 12
	let hasVp8x = false
	let isAnim = false

	while (offset + 8 <= webpBuffer.length) {
		const id = webpBuffer.toString('ascii', offset, offset + 4)
		const size = webpBuffer.readUInt32LE(offset + 4)
		const padded = size + (size % 2)
		const end = Math.min(webpBuffer.length, offset + 8 + padded)
		const rawChunk = Buffer.from(webpBuffer.subarray(offset, end))

		if (id === 'VP8X') hasVp8x = true
		if (id === 'ANIM' || id === 'ANMF') isAnim = true
		if (id !== 'EXIF') chunks.push({ id, rawChunk })

		offset = end
	}

	if (!hasVp8x) {
		const { width, height } = getWebpDimensions(webpBuffer)
		const vp8x = Buffer.alloc(18)
		vp8x.write('VP8X', 0, 4, 'ascii')
		vp8x.writeUInt32LE(10, 4)
		const hasEmbeddedAlpha = webpBuffer.includes(Buffer.from('ALPH'))
		vp8x[8] = 0x08 | (isAnim ? 0x02 : 0x00) | (hasEmbeddedAlpha ? 0x10 : 0x00)
		vp8x.writeUIntLE(Math.max(0, width - 1), 12, 3)
		vp8x.writeUIntLE(Math.max(0, height - 1), 15, 3)
		chunks.unshift({ id: 'VP8X', rawChunk: vp8x })
	} else {
		const vp8xEntry = chunks.find(c => c.id === 'VP8X')
		if (vp8xEntry && vp8xEntry.rawChunk.length >= 18) {
			vp8xEntry.rawChunk[8] |= 0x08
			if (isAnim) vp8xEntry.rawChunk[8] |= 0x02
			if (webpBuffer.includes(Buffer.from('ALPH'))) vp8xEntry.rawChunk[8] |= 0x10
		}
	}

	const padByte = exifData.length % 2 === 1 ? Buffer.from([0x00]) : Buffer.alloc(0)
	const exifHeader = Buffer.alloc(8)
	exifHeader.write('EXIF', 0, 4, 'ascii')
	exifHeader.writeUInt32LE(exifData.length, 4)
	chunks.push({ id: 'EXIF', rawChunk: Buffer.concat([exifHeader, exifData, padByte]) })

	const body = Buffer.concat(chunks.map(c => c.rawChunk))
	const header = Buffer.alloc(12)
	header.write('RIFF', 0, 4, 'ascii')
	header.writeUInt32LE(body.length + 4, 4)
	header.write('WEBP', 8, 4, 'ascii')

	return Buffer.concat([header, body])
}

async function addStickerExif(webpBuffer, packname, author) {
	const exifData = buildExifPayload(packname, author)
	// Preservar flags VP8X originales (en especial bit Alpha 0x10 en animaciones, que node-webpmux limpia)
	if (isWebpAnimated(webpBuffer)) {
		return injectExifRiffFallback(webpBuffer, exifData)
	}
	const hadAlphaFlag = Buffer.isBuffer(webpBuffer) && webpBuffer.length >= 21 && webpBuffer.toString('ascii', 12, 16) === 'VP8X' && (webpBuffer[20] & 0x10) !== 0
	try {
		const webpMod = await import('node-webpmux')
		const WebpImage = webpMod.default?.Image || webpMod.Image || webpMod.default
		if (WebpImage) {
			const img = new WebpImage()
			await img.load(webpBuffer)
			img.exif = exifData
			const saved = await img.save(null)
			if (hadAlphaFlag && Buffer.isBuffer(saved) && saved.length >= 21 && saved.toString('ascii', 12, 16) === 'VP8X') {
				saved[20] |= 0x10
			}
			return saved
		}
	} catch (_) {}
	return injectExifRiffFallback(webpBuffer, exifData)
}

function isWebpAnimated(buf) {
	if (!Buffer.isBuffer(buf) || buf.length < 22) return false
	if (buf.toString('ascii', 12, 16) === 'VP8X' && (buf[20] & 0x02) !== 0) return true
	return buf.includes(Buffer.from('ANIM'))
}

function getWebpDimensions(buf) {
	if (!Buffer.isBuffer(buf) || buf.length < 24 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
		return { width: 512, height: 512 }
	}
	const chunkId = buf.toString('ascii', 12, 16)
	if (chunkId === 'VP8X' && buf.length >= 30) {
		const w = buf.readUIntLE(24, 3) + 1
		const h = buf.readUIntLE(27, 3) + 1
		if (w > 0 && h > 0 && w <= 2048 && h <= 2048) return { width: w, height: h }
	}
	if (chunkId === 'VP8 ' && buf.length >= 30 && buf[23] === 0x9d && buf[24] === 0x01 && buf[25] === 0x2a) {
		const w = buf.readUInt16LE(26) & 0x3fff
		const h = buf.readUInt16LE(28) & 0x3fff
		if (w > 0 && h > 0 && w <= 2048 && h <= 2048) return { width: w, height: h }
	}
	if (chunkId === 'VP8L' && buf.length >= 25 && buf[20] === 0x2f) {
		const b1 = buf[21]
		const b2 = buf[22]
		const b3 = buf[23]
		const b4 = buf[24]
		const w = (b1 | ((b2 & 0x3f) << 8)) + 1
		const h = (((b2 >> 6) | (b3 << 2) | ((b4 & 0x0f) << 10))) + 1
		if (w > 0 && h > 0 && w <= 2048 && h <= 2048) return { width: w, height: h }
	}
	return { width: 512, height: 512 }
}

function getAnimatedWebpStats(buf) {
	if (!Buffer.isBuffer(buf) || buf.length < 24 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') {
		return { frames: 0, totalMs: 0, avgFps: 0 }
	}
	let offset = 12
	let frames = 0
	let totalMs = 0
	while (offset + 8 <= buf.length) {
		const id = buf.toString('ascii', offset, offset + 4)
		const size = buf.readUInt32LE(offset + 4)
		const padded = size + (size % 2)
		const nextOffset = offset + 8 + padded
		if (id === 'ANMF' && size >= 16 && offset + 24 <= buf.length) {
			frames++
			const delayMs = buf.readUIntLE(offset + 20, 3)
			totalMs += delayMs > 0 ? delayMs : 40
		}
		if (nextOffset <= offset) break
		offset = nextOffset
	}
	const avgFps = frames > 0 && totalMs > 0 ? Math.round((frames * 1000) / totalMs) : 0
	return { frames, totalMs, avgFps }
}

function parseRatioString(val) {
	if (!val || typeof val !== 'string') return 0
	const parts = val.split(/[:/]/).map(Number)
	if (parts.length === 2 && parts[0] > 0 && parts[1] > 0) {
		return parts[0] / parts[1]
	}
	const num = Number(val)
	return Number.isFinite(num) && num > 0 ? num : 0
}

function parseAudioStickerArgs(rawText = '') {
	let cropMode = 'auto'
	let cropGravity = 'center'
	let cropExplicit = false
	let priorityMode = 'balanced'
	let maxBytes = MAX_WEBP_BYTES
	let targetFps = 0
	let forceCfr = false

	const flagRegex = /(?:^|\s)(--?(?:arriba|top|centro|center|abajo|bottom|nocrop|completo|full|sinrecorte|crop|cuadrado|square|fluido|fluid|smooth|hd|calidad|quality|500kb|compat|compacto|900kb|cfr|fps=\d{1,2}|fps\d{1,2}|\d{1,2}fps))(?=\s|$)/gi
	const cleanText = String(rawText || '')
		.replace(flagRegex, (_, rawFlag) => {
			const f = rawFlag.toLowerCase().replace(/^--+/, '-')
			if (f === '-nocrop' || f === '-completo' || f === '-full' || f === '-sinrecorte') {
				cropMode = 'nocrop'
				cropExplicit = true
			} else if (f === '-crop' || f === '-cuadrado' || f === '-square') {
				cropMode = 'crop'
				cropExplicit = true
			} else if (f === '-arriba' || f === '-top') {
				cropGravity = 'top'
			} else if (f === '-abajo' || f === '-bottom') {
				cropGravity = 'bottom'
			} else if (f === '-centro' || f === '-center') {
				cropGravity = 'center'
			} else if (f === '-fluido' || f === '-fluid' || f === '-smooth') {
				priorityMode = 'fluid'
			} else if (f === '-hd' || f === '-calidad' || f === '-quality') {
				priorityMode = 'quality'
			} else if (f === '-500kb' || f === '-compat' || f === '-compacto') {
				maxBytes = STRICT_COMPAT_WEBP_BYTES
			} else if (f === '-900kb') {
				maxBytes = MAX_WEBP_BYTES
			} else if (f === '-cfr') {
				forceCfr = true
			} else {
				const fpsMatch = f.match(/^-fps=?(\d{1,2})$|^-(?:(\d{1,2})fps)$/)
				if (fpsMatch) {
					const parsed = Number(fpsMatch[1] || fpsMatch[2] || 0)
					if (parsed >= 6 && parsed <= 60) targetFps = parsed
				}
			}
			return ' '
		})
		.replace(/\s{2,}/g, ' ')
		.trim()

	return {
		cropMode,
		cropGravity,
		cropExplicit,
		priorityMode,
		maxBytes,
		targetFps,
		forceCfr,
		cleanText
	}
}

function parseMediaTotalDuration(stderrText) {
	const m = String(stderrText || '').match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/i)
	if (!m) return 0
	const sec = Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3])
	return Number.isFinite(sec) ? sec : 0
}

function normalizeColorTag(value) {
	const raw = String(value || '').trim().toLowerCase()
	return raw || null
}

function parsePixelColorDetails(detailsText) {
	const result = {
		colorRange: null,
		colorSpace: null,
		colorPrimaries: null,
		colorTransfer: null
	}
	const raw = String(detailsText || '').trim()
	if (!raw) return result

	const parts = raw.split(',').map(p => p.trim()).filter(Boolean)
	const skipTokens = new Set(['progressive', 'top first', 'bottom first', 'top coded first', 'bottom coded first', 'left', 'center', 'topleft'])
	for (const part of parts) {
		const lower = part.toLowerCase()
		if (lower === 'tv' || lower === 'mpeg') {
			result.colorRange = 'tv'
			continue
		}
		if (lower === 'pc' || lower === 'jpeg') {
			result.colorRange = 'pc'
			continue
		}
		if (skipTokens.has(lower)) continue
		const subs = lower.split('/').map(s => s.trim()).filter(Boolean)
		if (subs.length > 0 && !result.colorSpace) {
			result.colorSpace = subs[0]
			if (subs[1]) result.colorPrimaries = subs[1]
			if (subs[2]) result.colorTransfer = subs[2]
		}
	}
	return result
}

function parseMediaMetaFromStderr(stderrText) {
	const txt = String(stderrText || '')
	const durationSec = parseMediaTotalDuration(txt)
	let width = 0
	let height = 0
	let sar = 1
	let fps = 0
	let codec = null
	let pixFmt = null
	let colorRange = null
	let colorSpace = null
	let colorPrimaries = null
	let colorTransfer = null

	const videoLineMatch = txt.match(/Stream\s+#[^\n]*Video:[^\n]*/i)
	if (videoLineMatch) {
		const line = videoLineMatch[0]
		const codecMatch = line.match(/Video:\s*([a-z0-9_+-]+)/i)
		if (codecMatch) codec = codecMatch[1].toLowerCase()

		const pixMatch = line.match(/,\s*([a-z0-9_]+)(?:\(([^)]+)\))?,\s*\d{2,5}x\d{2,5}\b/i)
		if (pixMatch) {
			pixFmt = pixMatch[1].toLowerCase()
			if (pixMatch[2]) {
				const parsedColor = parsePixelColorDetails(pixMatch[2])
				colorRange = parsedColor.colorRange
				colorSpace = parsedColor.colorSpace
				colorPrimaries = parsedColor.colorPrimaries
				colorTransfer = parsedColor.colorTransfer
			}
		}

		const dimMatch = line.match(/,\s*(\d{2,5})x(\d{2,5})(?:\s*\[SAR\s+(\d+:\d+))?/i) || line.match(/\b(\d{2,5})x(\d{2,5})\b/)
		if (dimMatch) {
			width = Number(dimMatch[1]) || 0
			height = Number(dimMatch[2]) || 0
			if (dimMatch[3]) {
				const parsedSar = parseRatioString(dimMatch[3])
				if (parsedSar > 0) sar = parsedSar
			}
		}
		const fpsMatch = line.match(/(\d+(?:\.\d+)?)\s*(?:fps|tbr)\b/i)
		if (fpsMatch) {
			const val = Number(fpsMatch[1])
			if (Number.isFinite(val) && val > 0 && val <= 120) fps = val
		}
	}

	const rotMatch = txt.match(/displaymatrix:\s*rotation\s+of\s+(-?\d+(?:\.\d+)?)\s+degrees/i)
		|| txt.match(/rotate\s*:\s*(-?\d+)/i)
	if (rotMatch && width > 0 && height > 0) {
		const deg = Math.abs(Math.round(Number(rotMatch[1]) || 0)) % 360
		if (deg === 90 || deg === 270) {
			const tmp = width
			width = height
			height = tmp
		}
	}

	const hasAudio = videoLineMatch ? /Stream\s+#[^\n]*Audio:/i.test(txt) : null
	return {
		durationSec,
		width,
		height,
		sar,
		fps,
		hasAudio,
		codec,
		pixFmt,
		colorRange,
		colorSpace,
		colorPrimaries,
		colorTransfer
	}
}

async function probeMediaInfo(ffmpegBin, filePath) {
	let meta = {
		durationSec: 0,
		width: 0,
		height: 0,
		sar: 1,
		fps: 0,
		hasAudio: null,
		codec: null,
		pixFmt: null,
		colorRange: null,
		colorSpace: null,
		colorPrimaries: null,
		colorTransfer: null
	}

	const ffprobeBin = getFfprobeBin(ffmpegBin)
	if (ffprobeBin) {
		try {
			const { stdout } = await execFileAsync(ffprobeBin, [
				'-v', 'error',
				'-print_format', 'json',
				'-show_format',
				'-show_streams',
				filePath
			], { timeout: FFPROBE_TIMEOUT_MS, maxBuffer: FFMPEG_MAX_BUFFER })
			const parsed = JSON.parse(String(stdout || '{}'))
			const streams = Array.isArray(parsed.streams) ? parsed.streams : []
			const v = streams.find(s => s.codec_type === 'video')
			meta.hasAudio = streams.some(s => s.codec_type === 'audio')
			meta.durationSec = Number(parsed.format?.duration || v?.duration || 0) || 0

			if (v) {
				meta.codec = normalizeColorTag(v.codec_name)
				meta.pixFmt = normalizeColorTag(v.pix_fmt)
				meta.colorRange = normalizeColorTag(v.color_range)
				meta.colorSpace = normalizeColorTag(v.color_space)
				meta.colorPrimaries = normalizeColorTag(v.color_primaries)
				meta.colorTransfer = normalizeColorTag(v.color_transfer)

				let w = Number(v.width || 0)
				let h = Number(v.height || 0)
				const parsedSar = parseRatioString(v.sample_aspect_ratio)
				if (parsedSar > 0) meta.sar = parsedSar

				const sideRot = Array.isArray(v.side_data_list)
					? v.side_data_list.find(d => typeof d?.rotation === 'number')?.rotation
					: undefined
				const rawRot = sideRot !== undefined ? sideRot : v.tags?.rotate
				if (rawRot !== undefined) {
					const deg = Math.abs(Math.round(Number(rawRot) || 0)) % 360
					if (deg === 90 || deg === 270) {
						const tmp = w
						w = h
						h = tmp
					}
				}
				meta.width = w
				meta.height = h

				const parsedFps = parseRatioString(v.avg_frame_rate) || parseRatioString(v.r_frame_rate)
				if (parsedFps > 0 && parsedFps <= 120) {
					meta.fps = parsedFps
				}
			}
		} catch (_) {}
	}

	if (!meta.width || !meta.height || !meta.durationSec || meta.hasAudio === null || !meta.codec) {
		try {
			await execFileAsync(ffmpegBin, ['-i', filePath], { timeout: FFPROBE_TIMEOUT_MS, maxBuffer: FFMPEG_MAX_BUFFER })
		} catch (err) {
			const fb = parseMediaMetaFromStderr(err?.stderr || err?.message || '')
			if (!meta.durationSec && fb.durationSec) meta.durationSec = fb.durationSec
			if (!meta.width && fb.width) meta.width = fb.width
			if (!meta.height && fb.height) meta.height = fb.height
			if (meta.sar === 1 && fb.sar !== 1) meta.sar = fb.sar
			if (!meta.fps && fb.fps) meta.fps = fb.fps
			if (meta.hasAudio === null && fb.hasAudio !== null) meta.hasAudio = fb.hasAudio
			if (!meta.codec && fb.codec) meta.codec = fb.codec
			if (!meta.pixFmt && fb.pixFmt) meta.pixFmt = fb.pixFmt
			if (!meta.colorRange && fb.colorRange) meta.colorRange = fb.colorRange
			if (!meta.colorSpace && fb.colorSpace) meta.colorSpace = fb.colorSpace
			if (!meta.colorPrimaries && fb.colorPrimaries) meta.colorPrimaries = fb.colorPrimaries
			if (!meta.colorTransfer && fb.colorTransfer) meta.colorTransfer = fb.colorTransfer
		}
	}

	const effectiveWidth = meta.width > 0 ? Math.round(meta.width * (meta.sar || 1)) : 0
	const effectiveHeight = meta.height
	const ratio = effectiveWidth > 0 && effectiveHeight > 0 ? effectiveWidth / effectiveHeight : 1
	const maxMinRatio = effectiveWidth > 0 && effectiveHeight > 0
		? Math.max(effectiveWidth, effectiveHeight) / Math.min(effectiveWidth, effectiveHeight)
		: 1

	return {
		...meta,
		effectiveWidth,
		effectiveHeight,
		aspectRatio: ratio,
		isVertical: effectiveWidth > 0 && effectiveHeight > 0 && (effectiveHeight / effectiveWidth) > 1.03,
		isNearlySquare: effectiveWidth > 0 && effectiveHeight > 0 && maxMinRatio <= 1.03,
		isHorizontal: effectiveWidth > 0 && effectiveHeight > 0 && (effectiveWidth / effectiveHeight) > 1.03
	}
}

async function probeMediaDuration(ffmpegBin, filePath) {
	const info = await probeMediaInfo(ffmpegBin, filePath)
	return info.durationSec || 0
}

function resolveCropDecision(meta, cropMode = 'auto') {
	if (cropMode === 'nocrop') {
		return { cropSquare: false, label: 'Completo (sin recorte)' }
	}
	if (cropMode === 'crop') {
		return { cropSquare: true, label: 'Cuadrado 1:1 (recorte forzado)' }
	}
	if (meta?.isVertical) {
		return { cropSquare: true, label: 'Cuadrado 1:1 (vertical optimizado)' }
	}
	if (meta?.isNearlySquare) {
		return { cropSquare: true, label: 'Cuadrado 1:1 (nativo)' }
	}
	if (meta?.isHorizontal) {
		return { cropSquare: false, label: 'Panorámico (con bordes)' }
	}
	return { cropSquare: false, label: 'Automático' }
}

function needsVideoColorSanitization(meta) {
	if (!meta) return false
	const values = [meta.colorSpace, meta.colorPrimaries, meta.colorTransfer, meta.colorRange]
	return values.some(v => /\breserved\b/i.test(String(v || '')))
}

function detectFfmpegSanitizableError(err) {
	const text = `${err?.stderr || ''}\n${err?.message || ''}`
	const isColorError = /invalid color space|invalid color range|invalid color primaries|invalid color transfer/i.test(text)
	const isEmptyOutput = /nothing was written into output file|could not open encoder before eof|output file is empty/i.test(text)
	const isFilterError = /error reinitializing filters|error while filtering|task finished with error code:\s*-22|impossible to convert between the formats|invalid argument/i.test(text)
	return {
		isColorError,
		isEmptyOutput,
		isFilterError,
		shouldRetry: isColorError || isEmptyOutput || isFilterError || /conversion failed/i.test(text)
	}
}

function formatFfmpegError(err, fallbackMsg = 'Error al procesar el archivo multimedia con FFmpeg.') {
	const raw = String(err?.stderr || err?.message || err || '').trim()
	if (!raw) return fallbackMsg
	const lines = raw
		.split(/\r?\n/)
		.map(l => l.trim())
		.filter(Boolean)
		.filter(l => !/^(Command failed:|ffmpeg version |built with |configuration:|lib[a-z]+\s+\d+|Input #|Metadata:|major_brand|minor_version|compatible_brands|encoder|creation_time|handler_name|vendor_id|Duration:|Stream #|Side data:|displaymatrix:|Stream mapping:|Press \[q\]|frame=\s*\d+\s+fps=)/i.test(l))
	if (!lines.length) return fallbackMsg
	const joined = lines.slice(0, 4).join(' | ')
	return joined.length > 260 ? `${joined.slice(0, 257)}...` : joined
}

function resolveVideoMetadataBsf(codec, meta = null) {
	const normalized = normalizeColorTag(codec)
	const width = Number(meta?.width || 0)
	const height = Number(meta?.height || 0)
	const isHd = width > 1024 || height > 576
	const colorCode = isHd ? 1 : 6
	const colorName = isHd ? 'bt709' : 'smpte170m'
	const isPc = normalizeColorTag(meta?.colorRange) === 'pc'
	const fullRangeFlag = isPc ? 1 : 0
	const rangeName = isPc ? 'pc' : 'tv'

	let bsf = null
	if (normalized === 'h264' || normalized === 'avc' || normalized === 'avc1') {
		bsf = `h264_metadata=colour_primaries=${colorCode}:transfer_characteristics=${colorCode}:matrix_coefficients=${colorCode}:video_full_range_flag=${fullRangeFlag}`
	} else if (normalized === 'hevc' || normalized === 'h265' || normalized === 'hev1' || normalized === 'hvc1') {
		bsf = `hevc_metadata=colour_primaries=${colorCode}:transfer_characteristics=${colorCode}:matrix_coefficients=${colorCode}:video_full_range_flag=${fullRangeFlag}`
	} else if (normalized === 'av1' || normalized === 'av01') {
		bsf = `av1_metadata=color_primaries=${colorCode}:transfer_characteristics=${colorCode}:matrix_coefficients=${colorCode}:color_range=${fullRangeFlag}`
	} else if (normalized === 'vp9') {
		bsf = `vp9_metadata=color_space=${isHd ? 'bt709' : 'smpte170'}:color_range=${rangeName}`
	} else if (normalized === 'mpeg2video') {
		bsf = `mpeg2_metadata=colour_primaries=${colorCode}:transfer_characteristics=${colorCode}:matrix_coefficients=${colorCode}`
	}

	return {
		codec: normalized,
		bsf,
		colorName,
		rangeName
	}
}

async function sanitizeVideoFileForFfmpeg(ffmpegBin, inPath, outBasePath, meta = null) {
	const info = meta?.codec ? meta : await probeMediaInfo(ffmpegBin, inPath)
	const { bsf, colorName, rangeName, codec } = resolveVideoMetadataBsf(info?.codec, info)
	const isMp4CompatibleCodec = !codec || codec === 'h264' || codec === 'hevc' || codec === 'av1' || codec === 'mpeg4'
	const candidates = isMp4CompatibleCodec
		? [`${outBasePath}.mp4`, `${outBasePath}.mkv`]
		: [`${outBasePath}.mkv`]

	for (const candidateOut of candidates) {
		const args = [
			'-y',
			'-fflags', '+genpts+igndts+discardcorrupt',
			'-err_detect', 'ignore_err',
			'-i', inPath,
			'-map', '0:v:0',
			'-an', '-sn', '-dn',
			'-c:v', 'copy'
		]
		if (bsf) args.push('-bsf:v', bsf)
		args.push(
			'-colorspace', colorName,
			'-color_primaries', colorName,
			'-color_trc', colorName,
			'-color_range', rangeName,
			candidateOut
		)
		try {
			await execFileAsync(ffmpegBin, args, { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: FFMPEG_MAX_BUFFER })
			const st = await fs.stat(candidateOut).catch(() => null)
			if (st && st.size > 256) {
				return {
					path: candidateOut,
					sanitized: true,
					usedBsf: bsf,
					colorName,
					rangeName
				}
			}
		} catch (_) {
			await fs.unlink(candidateOut).catch(() => {})
		}
	}

	return {
		path: inPath,
		sanitized: false,
		usedBsf: null,
		colorName,
		rangeName
	}
}

export {
	buildExifPayload,
	injectExifRiffFallback,
	addStickerExif,
	isWebpAnimated,
	getWebpDimensions,
	getAnimatedWebpStats,
	parseAudioStickerArgs,
	parseMediaMetaFromStderr,
	probeMediaInfo,
	probeMediaDuration,
	resolveCropDecision,
	needsVideoColorSanitization,
	detectFfmpegSanitizableError,
	formatFfmpegError,
	resolveVideoMetadataBsf,
	sanitizeVideoFileForFfmpeg
}
