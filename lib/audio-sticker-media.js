import { randomBytes } from 'node:crypto'
import fs from 'node:fs/promises'
import {
	execFileAsync,
	MAX_ANIM_DURATION,
	MAX_AUDIO_DURATION,
	MAX_WEBP_BYTES,
	WEBP_EXIF_RESERVE,
	FFMPEG_TIMEOUT_MS,
	FFMPEG_MAX_BUFFER,
	getStickerTmpPath,
	getFfmpegBin,
	getFfmpegFrameSyncOption
} from './audio-sticker-proto.js'
import {
	buildExifPayload,
	addStickerExif,
	isWebpAnimated,
	probeMediaInfo,
	resolveCropDecision,
	needsVideoColorSanitization,
	detectFfmpegSanitizableError,
	formatFfmpegError,
	sanitizeVideoFileForFfmpeg
} from './audio-sticker-webp.js'

function resolveDenoiseFilter(denoise = 'light') {
	if (denoise === 'strong') return 'hqdn3d=1.8:1.4:3.2:2.6'
	if (denoise === 'light') return 'hqdn3d=1.2:0.9:2.2:1.8'
	return null
}

function isStandard8BitYuv420(pixFmt) {
	return /^(yuv420p|yuvj420p|yuva420p|nv12)$/i.test(String(pixFmt || ''))
}

function buildVideoFilterGraph({
	size,
	fps,
	meta,
	cropSquare,
	cropGravity = 'center',
	denoise = 'light',
	useVfr = false,
	safeMode = false
}) {
	const filters = [`fps=${fps}`]
	if (safeMode || (meta?.pixFmt && !isStandard8BitYuv420(meta.pixFmt))) {
		filters.push('format=yuv420p')
	}
	const scaleFlags = safeMode ? 'bilinear' : 'lanczos+accurate_rnd+full_chroma_int'
	const needsSarFix = meta?.sar && Math.abs(meta.sar - 1) > 0.02
	if (needsSarFix) {
		filters.push(`scale=trunc(iw*sar/2)*2:trunc(ih/2)*2:flags=${scaleFlags}`, 'setsar=1')
	}

	const hqFilter = safeMode ? null : resolveDenoiseFilter(denoise)
	const decimateFilter = (!safeMode && useVfr) ? 'mpdecimate=max=5:hi=448:lo=192:frac=0.20' : null

	if (cropSquare) {
		const sideExpr = 'min(iw\\,ih)'
		const xExpr = `(iw-${sideExpr})/2`
		let yExpr = `(ih-${sideExpr})/2`
		if (cropGravity === 'top') yExpr = '0'
		else if (cropGravity === 'bottom') yExpr = `(ih-${sideExpr})`

		filters.push(
			`crop=w=${sideExpr}:h=${sideExpr}:x=${xExpr}:y=${yExpr}`,
			`scale=${size}:${size}:flags=${scaleFlags}`
		)
		if (hqFilter) filters.push(hqFilter)
		if (decimateFilter) filters.push(decimateFilter)
		filters.push('setsar=1', 'format=yuv420p')
	} else {
		filters.push(`scale=${size}:${size}:force_original_aspect_ratio=decrease:flags=${scaleFlags}`)
		if (hqFilter) filters.push(hqFilter)
		if (decimateFilter) filters.push(decimateFilter)
		filters.push(
			'format=rgba',
			`pad=${size}:${size}:(ow-iw)/2:(oh-ih)/2:color=#00000000`,
			'format=yuva420p',
			'setsar=1'
		)
	}

	return filters.join(',')
}

function buildAnimatedProfiles(animSec, maxSrcFps = 30, options = {}) {
	const targetLimit = Number(options.targetLimit) || (MAX_WEBP_BYTES - WEBP_EXIF_RESERVE)
	const priorityMode = options.priorityMode || 'balanced'
	const explicitFps = Number(options.targetFps || 0)
	const forceCfr = Boolean(options.forceCfr)
	const budgetKBps = Math.max(10, (targetLimit / 1024) / Math.max(1, animSec))
	const capFps = (target) => {
		if (explicitFps >= 6) return Math.max(6, Math.min(target, explicitFps))
		return Math.max(6, Math.min(target, maxSrcFps))
	}
	const wantVfr = (defaultOn) => !forceCfr && Boolean(defaultOn)

	const raw = []
	if (explicitFps >= 6) {
		raw.push(
			[512, explicitFps, 80, 5, 'light', 160, wantVfr(animSec >= 4)],
			[512, explicitFps, 68, 5, 'light', 180, wantVfr(animSec >= 3.5)],
			[512, explicitFps, 56, 5, 'strong', 200, wantVfr(true)],
			[448, explicitFps, 64, 5, 'light', 190, wantVfr(true)],
			[448, explicitFps, 52, 5, 'strong', 220, wantVfr(true)],
			[384, explicitFps, 54, 5, 'strong', 220, wantVfr(true)],
			[320, Math.min(explicitFps, 24), 46, 5, 'strong', 240, wantVfr(true)]
		)
	}

	if (budgetKBps >= 200) {
		if (animSec <= 3.5 && maxSrcFps >= 42) {
			raw.push([512, capFps(48), 76, 5, 'light', 150, false])
		}
		raw.push(
			[512, capFps(30), 84, 5, 'light', 140, false],
			[512, capFps(30), 74, 5, 'light', 160, wantVfr(animSec > 2.8)],
			[512, capFps(30), 64, 5, 'light', 180, wantVfr(animSec > 2.5)],
			[512, capFps(24), 72, 5, 'light', 180, wantVfr(animSec > 2.5)],
			[448, capFps(30), 68, 5, 'light', 180, wantVfr(true)],
			[448, capFps(24), 60, 5, 'strong', 200, wantVfr(true)],
			[384, capFps(24), 56, 5, 'strong', 220, wantVfr(true)],
			[320, capFps(20), 48, 5, 'strong', 240, wantVfr(true)]
		)
	} else if (budgetKBps >= 100) {
		if (priorityMode === 'quality') {
			raw.push(
				[512, capFps(24), 80, 5, 'light', 160, wantVfr(true)],
				[512, capFps(22), 70, 5, 'light', 180, wantVfr(true)],
				[512, capFps(18), 64, 5, 'light', 190, wantVfr(true)],
				[448, capFps(20), 64, 5, 'strong', 200, wantVfr(true)],
				[448, capFps(16), 56, 5, 'strong', 220, wantVfr(true)],
				[384, capFps(16), 52, 5, 'strong', 220, wantVfr(true)],
				[320, capFps(14), 44, 5, 'strong', 240, wantVfr(true)]
			)
		} else {
			raw.push(
				[512, capFps(30), 76, 5, 'light', 170, wantVfr(true)],
				[512, capFps(30), 66, 5, 'light', 190, wantVfr(true)],
				[512, capFps(24), 70, 5, 'light', 180, wantVfr(true)],
				[448, capFps(28), 66, 5, 'light', 190, wantVfr(true)],
				[448, capFps(24), 58, 5, 'strong', 210, wantVfr(true)],
				[512, capFps(20), 56, 5, 'strong', 210, wantVfr(true)],
				[384, capFps(24), 56, 5, 'strong', 220, wantVfr(true)],
				[384, capFps(18), 50, 5, 'strong', 220, wantVfr(true)],
				[320, capFps(18), 46, 5, 'strong', 240, wantVfr(true)],
				[256, capFps(14), 38, 4, 'strong', 250, wantVfr(true)]
			)
		}
	} else if (budgetKBps >= 52) {
		if (priorityMode === 'fluid') {
			raw.push(
				[448, capFps(24), 66, 5, 'light', 200, wantVfr(true)],
				[448, capFps(24), 54, 5, 'strong', 220, wantVfr(true)],
				[384, capFps(24), 56, 5, 'strong', 220, wantVfr(true)],
				[384, capFps(20), 48, 5, 'strong', 230, wantVfr(true)],
				[320, capFps(20), 46, 5, 'strong', 240, wantVfr(true)],
				[288, capFps(16), 38, 4, 'strong', 250, wantVfr(true)],
				[256, capFps(14), 34, 4, 'strong', 260, wantVfr(true)]
			)
		} else if (priorityMode === 'quality') {
			raw.push(
				[512, capFps(18), 70, 5, 'light', 190, wantVfr(true)],
				[512, capFps(16), 60, 5, 'strong', 210, wantVfr(true)],
				[448, capFps(16), 58, 5, 'strong', 220, wantVfr(true)],
				[384, capFps(15), 50, 5, 'strong', 230, wantVfr(true)],
				[320, capFps(12), 42, 4, 'strong', 240, wantVfr(true)],
				[256, capFps(10), 34, 4, 'strong', 250, wantVfr(true)]
			)
		} else {
			raw.push(
				[512, capFps(24), 68, 5, 'light', 200, wantVfr(true)],
				[512, capFps(20), 60, 5, 'strong', 210, wantVfr(true)],
				[448, capFps(22), 62, 5, 'strong', 210, wantVfr(true)],
				[448, capFps(18), 54, 5, 'strong', 220, wantVfr(true)],
				[384, capFps(20), 54, 5, 'strong', 220, wantVfr(true)],
				[384, capFps(16), 46, 5, 'strong', 230, wantVfr(true)],
				[320, capFps(16), 44, 5, 'strong', 240, wantVfr(true)],
				[288, capFps(14), 38, 4, 'strong', 250, wantVfr(true)],
				[256, capFps(12), 32, 4, 'strong', 260, wantVfr(true)]
			)
		}
	} else if (budgetKBps >= 32) {
		raw.push(
			[448, capFps(18), 58, 5, 'strong', 220, wantVfr(true)],
			[384, capFps(18), 54, 5, 'strong', 230, wantVfr(true)],
			[384, capFps(15), 48, 5, 'strong', 240, wantVfr(true)],
			[320, capFps(16), 46, 5, 'strong', 240, wantVfr(true)],
			[320, capFps(13), 40, 4, 'strong', 250, wantVfr(true)],
			[288, capFps(12), 36, 4, 'strong', 260, wantVfr(true)],
			[256, capFps(11), 32, 4, 'strong', 260, wantVfr(true)],
			[224, capFps(10), 26, 4, 'strong', 280, wantVfr(true)]
		)
	} else {
		raw.push(
			[384, capFps(15), 48, 5, 'strong', 240, wantVfr(true)],
			[320, capFps(15), 44, 5, 'strong', 250, wantVfr(true)],
			[320, capFps(12), 38, 4, 'strong', 260, wantVfr(true)],
			[288, capFps(12), 34, 4, 'strong', 260, wantVfr(true)],
			[256, capFps(11), 30, 4, 'strong', 270, wantVfr(true)],
			[224, capFps(10), 26, 4, 'strong', 280, wantVfr(true)],
			[192, capFps(8), 22, 4, 'strong', 280, wantVfr(true)]
		)
	}

	const seen = new Set()
	const deduped = []
	for (const p of raw) {
		const key = `${p[0]}:${p[1]}:${p[2]}:${p[6] ? 1 : 0}`
		if (!seen.has(key)) {
			seen.add(key)
			deduped.push({
				size: p[0],
				fps: p[1],
				qv: p[2],
				comp: p[3],
				denoise: p[4] || 'light',
				cr: p[5] ?? 180,
				useVfr: Boolean(p[6])
			})
		}
	}
	return deduped
}

function estimateCandidateBytes(refBytes, refProfile, cand) {
	const sizeFactor = Math.pow(cand.size / refProfile.size, 1.55)
	const fpsFactor = cand.fps / refProfile.fps
	const qDiff = refProfile.qv - cand.qv
	const qFactor = Math.max(0.32, Math.min(1.45, Math.exp(-0.0155 * qDiff)))
	const vfrBonus = cand.useVfr && !refProfile.useVfr ? 0.90 : !cand.useVfr && refProfile.useVfr ? 1.11 : 1.0
	return refBytes * sizeFactor * fpsFactor * qFactor * vfrBonus
}

function pickNextOvershootCandidate(profiles, startIdx, refProfile, refBytes, targetLimit) {
	if (startIdx >= profiles.length) return -1
	for (let i = startIdx; i < profiles.length; i++) {
		const cand = profiles[i]
		const estimatedBytes = estimateCandidateBytes(refBytes, refProfile, cand)
		if (estimatedBytes <= targetLimit * 1.06) {
			return i
		}
	}
	return profiles.length - 1
}

function buildSameFpsQualityFallback(prof, measuredBytes, targetLimit, forceCfr = false) {
	if (!prof || measuredBytes <= targetLimit) return null
	const ratio = (targetLimit * 0.94) / measuredBytes
	const idealQ = Math.round(prof.qv + Math.log(Math.max(0.25, ratio)) / 0.0155)
	if (idealQ < 44 || idealQ > prof.qv - 4 || prof.qv - idealQ > 28) return null
	return {
		...prof,
		qv: idealQ,
		denoise: 'strong',
		cr: Math.max(prof.cr || 180, 220),
		useVfr: forceCfr ? false : true
	}
}

async function encodeWebpWithFfmpeg(ffmpegBin, {
	inPath,
	outPath,
	vf,
	maxAnimSec = MAX_ANIM_DURATION,
	qv = 75,
	comp = 5,
	useVfr = false,
	seekSec = null,
	sampleDur = null,
	tolerantInput = false,
	reinitFilterZero = false,
	forceInputColor = false,
	execFn = execFileAsync
}) {
	const args = ['-y']
	if (tolerantInput) {
		args.push('-fflags', '+genpts+igndts+discardcorrupt', '-err_detect', 'ignore_err')
	}
	if (reinitFilterZero) {
		args.push('-reinit_filter', '0')
	}
	if (forceInputColor) {
		args.push('-colorspace', 'bt709', '-color_primaries', 'bt709', '-color_trc', 'bt709', '-color_range', 'tv')
	}
	if (seekSec !== null && sampleDur !== null) {
		args.push('-ss', seekSec.toFixed(2), '-t', sampleDur.toFixed(2), '-i', inPath)
	} else {
		args.push('-i', inPath, '-t', String(maxAnimSec))
	}
	const frameSyncOption = await getFfmpegFrameSyncOption(ffmpegBin, execFn)
	// Nota: no usar -cr_threshold (>0) porque limpia bloques 16x16 a negro (0,0,0,0) y provoca recuadros/líneas negras
	args.push(
		'-vf', vf,
		'-c:v', 'libwebp',
		'-lossless', '0',
		'-compression_level', String(comp),
		'-q:v', String(qv),
		'-loop', '0',
		'-preset', 'picture',
		'-an',
		frameSyncOption, useVfr ? 'vfr' : 'cfr',
		outPath
	)
	await execFn(ffmpegBin, args, { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: FFMPEG_MAX_BUFFER })
	return await fs.readFile(outPath)
}

async function videoBufferToAnimatedWebp(buffer, hintSeconds = 0, options = {}) {
	const ffmpegBin = getFfmpegBin()
	const tmpId = randomBytes(6).toString('hex')
	const inPath = getStickerTmpPath(`as_vid_${tmpId}.mp4`)
	const cleanBasePath = getStickerTmpPath(`as_clean_${tmpId}`)
	const outPath = getStickerTmpPath(`as_out_${tmpId}.webp`)
	const effectiveMaxBytes = Number(options.maxBytes) > 0 ? Number(options.maxBytes) : MAX_WEBP_BYTES
	const exifReserve = Number(options.exifReserve) > 0 ? Number(options.exifReserve) : WEBP_EXIF_RESERVE
	const targetLimit = Math.max(120 * 1024, effectiveMaxBytes - exifReserve)
	const cropMode = options.cropMode || 'auto'
	const cropGravity = options.cropGravity || 'center'
	const priorityMode = options.priorityMode || 'balanced'
	const explicitFps = Number(options.targetFps || 0)
	const forceCfr = Boolean(options.forceCfr)

	let activeInPath = inPath
	let sanitizedPath = null
	let sanitizeAttempted = false
	let preferSafeMode = false

	const ensureSanitizedInput = async (meta) => {
		if (sanitizeAttempted) return Boolean(sanitizedPath)
		sanitizeAttempted = true
		const res = await sanitizeVideoFileForFfmpeg(ffmpegBin, inPath, cleanBasePath, meta).catch(() => null)
		if (res?.sanitized && res.path && res.path !== inPath) {
			sanitizedPath = res.path
			activeInPath = res.path
			return true
		}
		return false
	}

	const runEncodePass = async (prof, meta, cropSquare, seekSec, sampleDur, modeOpts = {}) => {
		const useSafe = Boolean(modeOpts.safeMode)
		const vf = buildVideoFilterGraph({
			size: prof.size,
			fps: prof.fps,
			meta,
			cropSquare,
			cropGravity,
			denoise: prof.denoise || 'light',
			useVfr: useSafe ? false : prof.useVfr,
			safeMode: useSafe
		})
		const out = await encodeWebpWithFfmpeg(ffmpegBin, {
			inPath: activeInPath,
			outPath,
			vf,
			maxAnimSec: MAX_ANIM_DURATION,
			qv: prof.qv,
			comp: seekSec !== null ? 1 : (prof.comp ?? 5),
			useVfr: useSafe ? false : prof.useVfr,
			seekSec,
			sampleDur,
			tolerantInput: Boolean(modeOpts.tolerantInput),
			reinitFilterZero: Boolean(modeOpts.reinitFilterZero),
			forceInputColor: Boolean(modeOpts.forceInputColor)
		})
		if (!out || out.length < 32) {
			throw new Error('Output file is empty')
		}
		return out
	}

	const encodeAttempt = async (prof, meta, cropSquare, seekSec = null, sampleDur = null) => {
		let lastErr = null
		try {
			return await runEncodePass(prof, meta, cropSquare, seekSec, sampleDur, {
				safeMode: preferSafeMode,
				tolerantInput: preferSafeMode
			})
		} catch (err) {
			lastErr = err
		}

		const diag = detectFfmpegSanitizableError(lastErr)
		if (!sanitizeAttempted && diag.shouldRetry) {
			const didSanitize = await ensureSanitizedInput(meta)
			if (didSanitize) {
				try {
					return await runEncodePass(prof, meta, cropSquare, seekSec, sampleDur, {
						safeMode: preferSafeMode,
						tolerantInput: true
					})
				} catch (err2) {
					lastErr = err2
				}
			}
		}

		const fallbackLadder = [
			{ safeMode: true, tolerantInput: true, reinitFilterZero: false, forceInputColor: false },
			{ safeMode: true, tolerantInput: true, reinitFilterZero: true, forceInputColor: true }
		]
		for (const step of fallbackLadder) {
			try {
				const recovered = await runEncodePass(prof, meta, cropSquare, seekSec, sampleDur, step)
				preferSafeMode = true
				return recovered
			} catch (stepErr) {
				lastErr = stepErr
			}
		}

		const cleanErr = new Error(formatFfmpegError(lastErr))
		cleanErr.cause = lastErr
		throw cleanErr
	}

	try {
		await fs.writeFile(inPath, buffer)
		const meta = options._probedMeta || await probeMediaInfo(ffmpegBin, inPath)
		const srcSec = meta.durationSec > 0 ? meta.durationSec : hintSeconds
		if (srcSec > MAX_AUDIO_DURATION) {
			throw new Error(`El video dura ${Math.round(srcSec)}s y supera el máximo permitido (${MAX_AUDIO_DURATION}s).`)
		}
		if (needsVideoColorSanitization(meta)) {
			await ensureSanitizedInput(meta)
		}
		const animSec = srcSec > 0 ? Math.min(srcSec, MAX_ANIM_DURATION) : 14
		const cropDecision = resolveCropDecision(meta, cropMode)
		const { cropSquare } = cropDecision
		if (typeof options.onInfo === 'function') {
			options.onInfo({ meta, cropDecision })
		}
		const maxSrcFps = meta.fps > 1 ? Math.min(60, Math.max(8, Math.round(meta.fps))) : 30
		const profiles = buildAnimatedProfiles(animSec, maxSrcFps, {
			targetLimit,
			priorityMode,
			targetFps: explicitFps,
			forceCfr
		})

		let idx = 0
		if (srcSec >= 4.5 && profiles.length > 1) {
			try {
				const sampleDur = Math.min(1.5, Math.max(0.85, animSec * 0.18))
				const ss = Math.max(0, Math.min(animSec - sampleDur - 0.1, animSec * 0.35))
				const probeBuf = await encodeAttempt(profiles[0], meta, cropSquare, ss, sampleDur)
				if (probeBuf && probeBuf.length > 512) {
					const estBytes = (probeBuf.length / sampleDur) * animSec
					if (estBytes > targetLimit * 1.06) {
						const jumped = pickNextOvershootCandidate(profiles, 1, profiles[0], estBytes, targetLimit)
						if (jumped > 0) idx = jumped
					}
				}
			} catch (_) {}
		}

		let smallest = null
		let bestValid = null
		let currentProf = profiles[idx]
		let passes = 0
		const maxPasses = 4
		const triedKeys = new Set()
		let triedUpgrade = false

		while (currentProf && passes < maxPasses) {
			const profKey = `${currentProf.size}:${currentProf.fps}:${currentProf.qv}:${currentProf.useVfr ? 1 : 0}`
			if (triedKeys.has(profKey)) break
			triedKeys.add(profKey)
			passes++

			const webp = await encodeAttempt(currentProf, meta, cropSquare)
			if (!smallest || webp.length < smallest.length) smallest = webp

			if (webp.length <= targetLimit) {
				if (
					!bestValid ||
					currentProf.fps > bestValid.prof.fps ||
					(currentProf.fps === bestValid.prof.fps && currentProf.size >= bestValid.prof.size && webp.length >= bestValid.buf.length)
				) {
					bestValid = { buf: webp, prof: currentProf }
				}

				const ceilingFps = explicitFps >= 6 ? explicitFps : Math.min(36, maxSrcFps)
				const canBoostFps = currentProf.fps < ceilingFps && currentProf.size >= 384
				const canBoostSize = currentProf.size < 512 && animSec <= 12
				const canBoostQv = currentProf.qv < 78
				if (passes === 1 && !triedUpgrade && webp.length <= targetLimit * 0.56 && (canBoostFps || canBoostSize || canBoostQv)) {
					triedUpgrade = true
					const boostedFps = canBoostFps ? Math.min(ceilingFps, Math.max(currentProf.fps + 6, Math.round(currentProf.fps * 1.35))) : currentProf.fps
					const boostedSize = canBoostSize && webp.length <= targetLimit * 0.44 ? 512 : currentProf.size
					const boostedQv = Math.min(84, currentProf.qv + 6)
					const upgradeCand = {
						...currentProf,
						size: boostedSize,
						fps: boostedFps,
						qv: boostedQv
					}
					if (estimateCandidateBytes(webp.length, currentProf, upgradeCand) <= targetLimit * 1.08) {
						currentProf = upgradeCand
						continue
					}
				}
				return bestValid.buf
			}

			if (bestValid) return bestValid.buf

			const sameFpsCand = buildSameFpsQualityFallback(currentProf, webp.length, targetLimit, forceCfr)
			if (sameFpsCand) {
				const candKey = `${sameFpsCand.size}:${sameFpsCand.fps}:${sameFpsCand.qv}:${sameFpsCand.useVfr ? 1 : 0}`
				if (!triedKeys.has(candKey)) {
					currentProf = sameFpsCand
					continue
				}
			}

			const nextIdx = pickNextOvershootCandidate(profiles, idx + 1, currentProf, webp.length, targetLimit)
			if (nextIdx <= idx || nextIdx < 0) break
			idx = nextIdx
			currentProf = profiles[idx]
		}

		if (bestValid) return bestValid.buf

		if (smallest && smallest.length > targetLimit) {
			const emergencyProfiles = [
				{ size: 224, fps: 10, qv: 26, comp: 5, denoise: 'strong', cr: 260, useVfr: !forceCfr },
				{ size: 192, fps: 8, qv: 20, comp: 5, denoise: 'strong', cr: 280, useVfr: !forceCfr }
			]
			for (const ep of emergencyProfiles) {
				const lastResort = await encodeAttempt(ep, meta, cropSquare)
				if (!smallest || lastResort.length < smallest.length) smallest = lastResort
				if (smallest.length <= targetLimit) break
			}
		}
		return smallest
	} finally {
		await fs.unlink(inPath).catch(() => {})
		if (sanitizedPath && sanitizedPath !== inPath) {
			await fs.unlink(sanitizedPath).catch(() => {})
		}
		await fs.unlink(outPath).catch(() => {})
	}
}

async function imageBufferToWebp(buffer, options = {}) {
	const effectiveMaxBytes = Number(options.maxBytes) > 0 ? Number(options.maxBytes) : MAX_WEBP_BYTES
	const exifReserve = Number(options.exifReserve) > 0 ? Number(options.exifReserve) : WEBP_EXIF_RESERVE
	const targetLimit = Math.max(80 * 1024, effectiveMaxBytes - exifReserve)
	const cropMode = options.cropMode || 'auto'
	const cropGravity = options.cropGravity || 'center'
	const shouldCropImg = cropMode === 'crop' || (cropMode !== 'nocrop' && cropGravity !== 'center')
	const sharpPosition = cropGravity === 'top' ? 'top' : cropGravity === 'bottom' ? 'bottom' : 'centre'
	const sharpFit = shouldCropImg ? 'cover' : 'contain'

	try {
		const sharp = (await import('sharp')).default
		const meta = await sharp(buffer, { animated: true }).metadata().catch(() => ({}))
		const pages = Number(meta?.pages || 1)
		const isAnimImg = pages > 1
		const attempts = isAnimImg
			? [[512, 88], [512, 76], [512, 64], [448, 58], [384, 50], [320, 42]]
			: [[512, 95], [512, 86], [512, 74]]
		let smallest = null
		for (const [size, q] of attempts) {
			const resizeOpts = {
				fit: sharpFit,
				position: sharpPosition,
				kernel: sharp.kernel.lanczos3,
				background: { r: 0, g: 0, b: 0, alpha: 0 }
			}
			const out = await sharp(buffer, { animated: isAnimImg })
				.rotate()
				.resize(size, size, resizeOpts)
				.webp({
					quality: q,
					alphaQuality: 92,
					effort: 5,
					smartSubsample: true,
					minSize: isAnimImg && pages <= 48
				})
				.toBuffer()
			if (!smallest || out.length < smallest.length) smallest = out
			if (out.length <= targetLimit) return out
		}
		if (isAnimImg && smallest && smallest.length > targetLimit) {
			return await videoBufferToAnimatedWebp(buffer, 0, {
				...options,
				cropMode: shouldCropImg ? 'crop' : 'nocrop',
				cropGravity,
				maxBytes: effectiveMaxBytes,
				exifReserve
			})
		}
		return smallest
	} catch (_) {
		const ffmpegBin = getFfmpegBin()
		const tmpId = randomBytes(6).toString('hex')
		const inPath = getStickerTmpPath(`as_img_${tmpId}.jpg`)
		const outPath = getStickerTmpPath(`as_img_out_${tmpId}.webp`)
		try {
			await fs.writeFile(inPath, buffer)
			let vf
			let safeVf
			if (shouldCropImg) {
				const sideExpr = 'min(iw\\,ih)'
				const yExpr = cropGravity === 'top' ? '0' : cropGravity === 'bottom' ? `(ih-${sideExpr})` : `(ih-${sideExpr})/2`
				vf = `crop=w=${sideExpr}:h=${sideExpr}:x=(iw-${sideExpr})/2:y=${yExpr},scale=512:512:flags=lanczos+accurate_rnd+full_chroma_int,setsar=1,format=rgba`
				safeVf = `crop=w=${sideExpr}:h=${sideExpr}:x=(iw-${sideExpr})/2:y=${yExpr},scale=512:512:flags=bilinear,setsar=1,format=rgba`
			} else {
				vf = 'scale=512:512:force_original_aspect_ratio=decrease:flags=lanczos+accurate_rnd+full_chroma_int,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,format=yuva420p,setsar=1'
				safeVf = 'scale=512:512:force_original_aspect_ratio=decrease:flags=bilinear,format=rgba,pad=512:512:(ow-iw)/2:(oh-ih)/2:color=#00000000,format=yuva420p,setsar=1'
			}
			try {
				await execFileAsync(ffmpegBin, [
					'-y',
					'-i', inPath,
					'-vf', vf,
					'-c:v', 'libwebp',
					'-lossless', '0',
					'-compression_level', '6',
					'-q:v', '92',
					'-an',
					outPath
				], { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: FFMPEG_MAX_BUFFER })
			} catch (_) {
				try {
					await execFileAsync(ffmpegBin, [
						'-y',
						'-fflags', '+genpts+igndts+discardcorrupt',
						'-err_detect', 'ignore_err',
						'-colorspace', 'bt709',
						'-color_primaries', 'bt709',
						'-color_trc', 'bt709',
						'-i', inPath,
						'-vf', safeVf,
						'-c:v', 'libwebp',
						'-lossless', '0',
						'-compression_level', '5',
						'-q:v', '88',
						'-an',
						outPath
					], { timeout: FFMPEG_TIMEOUT_MS, maxBuffer: FFMPEG_MAX_BUFFER })
				} catch (err2) {
					const cleanErr = new Error(formatFfmpegError(err2))
					cleanErr.cause = err2
					throw cleanErr
				}
			}
			return await fs.readFile(outPath)
		} finally {
			await fs.unlink(inPath).catch(() => {})
			await fs.unlink(outPath).catch(() => {})
		}
	}
}

async function compressOversizedWebp(buffer, options = {}) {
	const effectiveMaxBytes = Number(options.maxBytes) > 0 ? Number(options.maxBytes) : MAX_WEBP_BYTES
	const exifReserve = Number(options.exifReserve) > 0 ? Number(options.exifReserve) : WEBP_EXIF_RESERVE
	const targetLimit = Math.max(80 * 1024, effectiveMaxBytes - exifReserve)
	const cropMode = options.cropMode || 'auto'
	const cropGravity = options.cropGravity || 'center'
	const shouldCrop = cropMode === 'crop' || (cropMode !== 'nocrop' && cropGravity !== 'center')
	if (!shouldCrop && (!Buffer.isBuffer(buffer) || buffer.length <= targetLimit)) return buffer
	try {
		const sharp = (await import('sharp')).default
		const isAnim = isWebpAnimated(buffer)
		const sharpPosition = cropGravity === 'top' ? 'top' : cropGravity === 'bottom' ? 'bottom' : 'centre'
		const steps = shouldCrop
			? [[512, 86], [512, 72], [448, 60], [384, 50], [320, 42], [256, 34]]
			: [[512, 74], [448, 62], [384, 52], [320, 42], [256, 34], [224, 28]]
		let smallest = buffer
		for (const [size, q] of steps) {
			const out = await sharp(buffer, { animated: isAnim })
				.resize(size, size, {
					fit: shouldCrop ? 'cover' : 'contain',
					position: sharpPosition,
					kernel: sharp.kernel.lanczos3,
					background: { r: 0, g: 0, b: 0, alpha: 0 }
				})
				.webp({ quality: q, effort: 5, smartSubsample: true })
				.toBuffer()
			if (out.length < smallest.length || shouldCrop && smallest === buffer) smallest = out
			if (out.length <= targetLimit) return out
		}
		return smallest
	} catch (_) {
		return buffer
	}
}

async function buildStickerWithExif(buffer, kind, packname, author, hintSeconds = 0, options = {}) {
	const effectiveMaxBytes = Number(options.maxBytes) > 0 ? Number(options.maxBytes) : MAX_WEBP_BYTES
	const exifSize = buildExifPayload(packname, author).length
	const exifReserve = Math.max(WEBP_EXIF_RESERVE, exifSize + 128)
	const buildOpts = { ...options, maxBytes: effectiveMaxBytes, exifReserve }

	let rawWebp = buffer
	if (kind === 'video') {
		rawWebp = await videoBufferToAnimatedWebp(buffer, hintSeconds, buildOpts)
	} else if (kind === 'image') {
		rawWebp = await imageBufferToWebp(buffer, buildOpts)
		if (typeof options.onInfo === 'function') {
			const shouldCropImg = options.cropMode === 'crop' || (options.cropMode !== 'nocrop' && (options.cropGravity || 'center') !== 'center')
			options.onInfo({
				meta: null,
				cropDecision: { cropSquare: shouldCropImg, label: shouldCropImg ? 'Cuadrado 1:1 (imagen recortada)' : 'Original adaptado (imagen)' }
			})
		}
	} else if (kind === 'webp') {
		rawWebp = await compressOversizedWebp(buffer, buildOpts)
		if (typeof options.onInfo === 'function') {
			const shouldCropWebp = options.cropMode === 'crop'
			options.onInfo({
				meta: null,
				cropDecision: { cropSquare: shouldCropWebp, label: shouldCropWebp ? 'Cuadrado 1:1 (sticker recortado)' : 'Sticker existente' }
			})
		}
	}

	let finalWebp = await addStickerExif(rawWebp, packname, author)
	if (finalWebp.length > effectiveMaxBytes && kind === 'video') {
		const overhead = Math.max(exifReserve, finalWebp.length - rawWebp.length + 1024)
		const tightened = await videoBufferToAnimatedWebp(buffer, hintSeconds, {
			...buildOpts,
			exifReserve: overhead
		})
		if (tightened && tightened.length < rawWebp.length) {
			finalWebp = await addStickerExif(tightened, packname, author)
		}
	}
	return finalWebp
}

export {
	buildStickerWithExif,
	buildVideoFilterGraph,
	encodeWebpWithFfmpeg,
	videoBufferToAnimatedWebp
}
