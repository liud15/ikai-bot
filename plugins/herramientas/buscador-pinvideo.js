/*
 * Name   : PinVideo Search (Buscador y descargador de videos de Pinterest)
 * Type   : Plugin ESM
 * Desc   : Scrapers propios de Pinterest Videos (V_720P MP4 directo + remux CMAF/HLS -> MP4 + enlaces directos)
 * Comandos: #pinvideo, #pinterestvideo, #pinvid, #pvideo
 */

import axios from 'axios'
import { tmpPath } from '../../lib/tmp.js'
import { randomBytes } from 'node:crypto'
import { execFile } from 'node:child_process'
import { promisify } from 'node:util'
import fs from 'node:fs/promises'
import { existsSync } from 'node:fs'
import path from 'node:path'
import os from 'node:os'

const execFileAsync = promisify(execFile)

const MOBILE_UA = 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'
const DESKTOP_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36'
const SESSION_TTL_MS = 12 * 60 * 1000
const DEFAULT_VIDEO_LIMIT = 8
const MAX_VIDEO_LIMIT = 10
const MAX_VIDEO_BYTES = 45 * 1024 * 1024
const MAX_RAW_DOWNLOAD_BYTES = 75 * 1024 * 1024
const HTTP_TIMEOUT_MS = 12_000
const FFMPEG_TIMEOUT_MS = 35_000
const FFMPEG_NORM_TIMEOUT_MS = 75_000
const PINTEREST_DOMAINS = ['www.pinterest.com', 'es.pinterest.com']

const sessionCache = globalThis.__pinVideoSessionCache || new Map()
globalThis.__pinVideoSessionCache = sessionCache

function getTempFile(filename) {
	try {
		return tmpPath(filename)
	} catch (_) {
		return path.join(os.tmpdir(), filename)
	}
}

function getFfmpegBin() {
	if (process.env.FFMPEG_PATH && existsSync(process.env.FFMPEG_PATH)) return process.env.FFMPEG_PATH
	const candidates = [
		path.join(process.cwd(), 'node_modules', 'ffmpeg-static', process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'),
		'/usr/bin/ffmpeg',
		'/usr/local/bin/ffmpeg'
	]
	for (const p of candidates) {
		if (existsSync(p)) return p
	}
	return 'ffmpeg'
}

function formatDuration(sec) {
	const total = Math.max(0, Math.round(Number(sec) || 0))
	if (!total) return 'N/D'
	const m = Math.floor(total / 60)
	const s = total % 60
	return m > 0 ? `${m}:${String(s).padStart(2, '0')}` : `${s}s`
}

function parsePinVideoArgs(rawText = '') {
	let limit = DEFAULT_VIDEO_LIMIT
	const flagRegex = /(?:^|\s)(?:--?(?:limit|max|cant(?:idad)?)=?(\d{1,2})|-([1-9]|10))(?=\s|$)/gi
	const cleaned = String(rawText || '')
		.replace(flagRegex, (_, n1, n2) => {
			const val = Number(n1 || n2 || 0)
			if (val >= 1 && val <= MAX_VIDEO_LIMIT) limit = val
			return ' '
		})
		.replace(/\s{2,}/g, ' ')
		.trim()

	const urlMatch = cleaned.match(/https?:\/\/(?:[a-z0-9-]+\.)?(?:pinterest\.[a-z.]+|pin\.it)\/[^\s]+/i)
	return {
		limit,
		query: cleaned,
		directUrl: urlMatch ? urlMatch[0].replace(/[),.;]+$/, '') : null
	}
}

function extractVideoHashKey(url = '') {
	const m = String(url).match(/\/([a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{2}\/[a-f0-9]{16,32})/i)
	return m ? m[1].toLowerCase() : ''
}

function normalizeCandidateFromVideoList(videoList, meta = {}) {
	if (!videoList || typeof videoList !== 'object') return null

	const entries = Object.entries(videoList).filter(([, v]) => v && typeof v.url === 'string' && /^https?:\/\//i.test(v.url))
	if (!entries.length) return null

	const mp4Priority = ['V_720P', 'V_EXP7', 'V_480P', 'V_360P', 'V_EXP5', 'V_EXP4', 'V_EXP3']
	let mp4Url = null
	let mp4Meta = null
	for (const k of mp4Priority) {
		const v = videoList[k]
		if (v?.url && /\.mp4(?:\?|$)/i.test(v.url)) {
			mp4Url = v.url
			mp4Meta = v
			break
		}
	}
	if (!mp4Url) {
		const anyMp4 = entries.find(([, v]) => /\.mp4(?:\?|$)/i.test(v.url))
		if (anyMp4) {
			mp4Url = anyMp4[1].url
			mp4Meta = anyMp4[1]
		}
	}

	const hlsPriority = ['V_HLSV4', 'V_HLSV3_MOBILE', 'V_HLSV3_WEB']
	let hlsUrl = null
	let hlsMeta = null
	for (const k of hlsPriority) {
		const v = videoList[k]
		if (v?.url && /\.m3u8(?:\?|$)/i.test(v.url)) {
			hlsUrl = v.url
			hlsMeta = v
			break
		}
	}
	if (!hlsUrl) {
		const anyHls = entries.find(([k, v]) => !/AV1/i.test(k) && /\.m3u8(?:\?|$)/i.test(v.url)) || entries.find(([, v]) => /\.m3u8(?:\?|$)/i.test(v.url))
		if (anyHls) {
			hlsUrl = anyHls[1].url
			hlsMeta = anyHls[1]
		}
	}

	if (!mp4Url && !hlsUrl) return null

	const ref = mp4Meta || hlsMeta || {}
	const durationMs = Number(ref.duration || meta.durationMs || 0)
	const id = String(meta.id || ref.id || '')
	const cleanTitle = String(meta.title || meta.description || '')
		.replace(/\s+/g, ' ')
		.trim()

	return {
		id,
		hashKey: extractVideoHashKey(mp4Url || hlsUrl),
		title: cleanTitle || meta.fallbackTitle || 'Video de Pinterest',
		author: String(meta.author || 'Pinterest').trim(),
		pinUrl: meta.pinUrl || (id ? `https://www.pinterest.com/pin/${id}/` : ''),
		mp4Url,
		hlsUrl,
		width: Number(ref.width || 0),
		height: Number(ref.height || 0),
		durationSec: durationMs > 0 ? Math.round(durationMs / 1000) : 0,
		thumbnail: ref.thumbnail || meta.thumbnail || null,
		source: meta.source || 'pinterest'
	}
}

function extractVideoFromPinObject(item, fallbackTitle = 'Video de Pinterest', source = 'pinterest') {
	if (!item || typeof item !== 'object') return null

	const pinner = item.pinner || item.origin_pinner || {}
	const author = pinner.full_name || pinner.username || item.domain || 'Pinterest'
	const title = item.title || item.grid_title || item.description || item.seo_alt_text || ''
	const pinId = item.id ? String(item.id) : ''
	const pinUrl = pinId ? `https://www.pinterest.com/pin/${pinId}/` : ''
	const thumb =
		item.images?.orig?.url ||
		item.images?.['736x']?.url ||
		item.images?.['474x']?.url ||
		null

	if (item.videos?.video_list) {
		const cand = normalizeCandidateFromVideoList(item.videos.video_list, {
			id: pinId,
			title,
			description: item.description,
			author,
			pinUrl,
			thumbnail: thumb,
			fallbackTitle,
			source
		})
		if (cand) return cand
	}

	const pages = Array.isArray(item.story_pin_data?.pages) ? item.story_pin_data.pages : []
	for (const pg of pages) {
		const blocks = Array.isArray(pg?.blocks) ? pg.blocks : []
		for (const b of blocks) {
			const vlist = b?.video?.video_list
			if (vlist) {
				const cand = normalizeCandidateFromVideoList(vlist, {
					id: pinId,
					title,
					description: item.description,
					author,
					pinUrl,
					thumbnail: thumb,
					fallbackTitle,
					source
				})
				if (cand) return cand
			}
		}
	}

	return null
}

async function getPinterestSession(domain = 'www.pinterest.com', forceRefresh = false) {
	const now = Date.now()
	const cached = sessionCache.get(domain)
	if (!forceRefresh && cached && now < cached.expiresAt) {
		return cached
	}

	const res = await axios.get(`https://${domain}/search/videos/?q=video`, {
		headers: {
			'User-Agent': MOBILE_UA,
			'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
			Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8'
		},
		timeout: HTTP_TIMEOUT_MS
	})

	const setCookies = Array.isArray(res.headers?.['set-cookie']) ? res.headers['set-cookie'] : []
	const cookieHeader = setCookies.map(c => c.split(';')[0]).filter(Boolean).join('; ')
	const csrfToken = cookieHeader.match(/csrftoken=([^;]+)/)?.[1] || ''
	if (!cookieHeader || !csrfToken) {
		throw new Error(`No se pudo obtener sesión CSRF de ${domain}`)
	}

	const session = {
		domain,
		cookieHeader,
		csrfToken,
		expiresAt: now + SESSION_TTL_MS
	}
	sessionCache.set(domain, session)
	return session
}

async function queryBaseSearchResource({ domain = 'www.pinterest.com', query, scope = 'videos', bookmark = null }) {
	const sourceUrl = `/search/${scope}/?q=${encodeURIComponent(query)}`
	const options = {
		query,
		scope,
		rs: 'typed',
		appliedProductFilters: '---',
		auto_correction_disabled: false
	}
	if (bookmark) options.bookmarks = [bookmark]

	const requestOnce = async (forceRefresh) => {
		const sess = await getPinterestSession(domain, forceRefresh)
		const res = await axios.get(`https://${domain}/resource/BaseSearchResource/get/`, {
			params: {
				source_url: sourceUrl,
				data: JSON.stringify({ options, context: {} }),
				_: Date.now()
			},
			headers: {
				'User-Agent': MOBILE_UA,
				'X-Requested-With': 'XMLHttpRequest',
				'X-CSRFToken': sess.csrfToken,
				'X-Pinterest-AppState': 'active',
				'X-Pinterest-Source-Url': sourceUrl,
				'X-Pinterest-PWS-Handler': 'www/search/[scope].js',
				Referer: `https://${domain}${sourceUrl}`,
				Cookie: sess.cookieHeader,
				Accept: 'application/json, text/javascript, */*; q=0.01'
			},
			timeout: HTTP_TIMEOUT_MS
		})
		const rr = res.data?.resource_response
		const items = Array.isArray(rr?.data?.results) ? rr.data.results : []
		const nextBookmark = Array.isArray(rr?.bookmark) ? rr.bookmark[0] : (typeof rr?.bookmark === 'string' ? rr.bookmark : null)
		return { items, nextBookmark: nextBookmark && nextBookmark !== '-end-' ? nextBookmark : null }
	}

	try {
		return await requestOnce(false)
	} catch (err) {
		const st = err?.response?.status
		if (st === 401 || st === 403) {
			sessionCache.delete(domain)
			return await requestOnce(true)
		}
		throw err
	}
}

function appendUniqueCandidates(dest, seenKeys, rawItems, fallbackTitle, source) {
	for (const item of rawItems) {
		const cand = extractVideoFromPinObject(item, fallbackTitle, source)
		if (!cand) continue
		const dedupKey = cand.hashKey || cand.id || cand.mp4Url || cand.hlsUrl
		if (!dedupKey || seenKeys.has(dedupKey)) continue
		seenKeys.add(dedupKey)
		dest.push(cand)
	}
}

async function scrapeOwnPinterestVideos(query, targetCount = DEFAULT_VIDEO_LIMIT) {
	const results = []
	const seen = new Set()
	const desiredPool = Math.min(25, Math.max(targetCount * 2, 12))

	for (const domain of PINTEREST_DOMAINS) {
		try {
			const page1 = await queryBaseSearchResource({ domain, query, scope: 'videos' })
			appendUniqueCandidates(results, seen, page1.items, query, `${domain}:videos`)

			if (results.length < desiredPool && page1.nextBookmark) {
				try {
					const page2 = await queryBaseSearchResource({ domain, query, scope: 'videos', bookmark: page1.nextBookmark })
					appendUniqueCandidates(results, seen, page2.items, query, `${domain}:videos:p2`)
				} catch (_) {}
			}

			if (results.length < targetCount) {
				try {
					const pinsPage = await queryBaseSearchResource({ domain, query, scope: 'pins' })
					appendUniqueCandidates(results, seen, pinsPage.items, query, `${domain}:pins`)
				} catch (_) {}
			}

			if (results.length >= targetCount) break
		} catch (err) {
			console.warn(`[PinVideo Scraper ${domain}] Fallo:`, err?.response?.status || err?.message)
		}
	}

	return results
}

async function scrapeSiputzxFallback(query) {
	const res = await axios.get('https://api.siputzx.my.id/api/s/pinterest', {
		params: { query, type: 'video' },
		headers: { 'User-Agent': DESKTOP_UA },
		timeout: HTTP_TIMEOUT_MS
	})
	const list = Array.isArray(res.data?.data) ? res.data.data : []
	return list
		.map((item) => {
			const videoUrl = item?.video_url
			if (!videoUrl || !/^https?:\/\//i.test(videoUrl)) return null
			const id = String(item?.id || '')
			return {
				id,
				hashKey: extractVideoHashKey(videoUrl),
				title: String(item?.grid_title || item?.description || query).replace(/\s+/g, ' ').trim(),
				author: item?.pinner?.full_name || item?.pinner?.username || 'Pinterest',
				pinUrl: item?.pin || (id ? `https://www.pinterest.com/pin/${id}/` : ''),
				mp4Url: /\.mp4(?:\?|$)/i.test(videoUrl) ? videoUrl : null,
				hlsUrl: /\.m3u8(?:\?|$)/i.test(videoUrl) ? videoUrl : null,
				width: 0,
				height: 0,
				durationSec: 0,
				thumbnail: item?.image_url || null,
				source: 'siputzx-fallback'
			}
		})
		.filter(Boolean)
}

function collectVideoListsRecursive(node, seen = new Set(), out = []) {
	if (!node || typeof node !== 'object' || seen.has(node)) return out
	seen.add(node)
	if (node.video_list && typeof node.video_list === 'object') {
		out.push(node.video_list)
	}
	if (Array.isArray(node)) {
		for (const el of node) collectVideoListsRecursive(el, seen, out)
	} else {
		for (const val of Object.values(node)) collectVideoListsRecursive(val, seen, out)
	}
	return out
}

async function resolveDirectPinterestUrl(rawUrl) {
	let finalUrl = rawUrl
	try {
		const r = await axios.get(rawUrl, {
			headers: { 'User-Agent': MOBILE_UA, Accept: 'text/html,application/xhtml+xml' },
			maxRedirects: 6,
			timeout: HTTP_TIMEOUT_MS
		})
		finalUrl = r.request?.res?.responseUrl || finalUrl
		const html = String(r.data || '')
		const pinTitle = html.match(/property=["']og:title["'][^>]+content=["']([^"']+)["']/i)?.[1]
			|| html.match(/<title[^>]*>([^<]+)<\/title>/i)?.[1]
			|| 'Video de Pinterest'

		const scriptJsonLists = []
		for (const m of html.matchAll(/<script[^>]*type=["']application\/json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
			try {
				const parsed = JSON.parse(m[1])
				collectVideoListsRecursive(parsed, new Set(), scriptJsonLists)
			} catch (_) {}
		}
		for (const vl of scriptJsonLists) {
			const cand = normalizeCandidateFromVideoList(vl, { title: pinTitle, pinUrl: finalUrl, source: 'direct-html' })
			if (cand) return [cand]
		}

		const unescaped = html.replace(/\\\//g, '/')
		const directMp4 = unescaped.match(/https?:\/\/v1?\.pinimg\.com\/videos\/[^"'\s\\]+\.mp4(?:\?[^"'\s\\]*)?/i)?.[0] || null
		const directHls = unescaped.match(/https?:\/\/v1?\.pinimg\.com\/videos\/[^"'\s\\]+\.m3u8(?:\?[^"'\s\\]*)?/i)?.[0] || null
		if (directMp4 || directHls) {
			return [{
				id: finalUrl.match(/\/pin\/([^/?#]+)/i)?.[1] || '',
				hashKey: extractVideoHashKey(directMp4 || directHls),
				title: pinTitle.trim(),
				author: 'Pinterest',
				pinUrl: finalUrl,
				mp4Url: directMp4,
				hlsUrl: directHls,
				width: 0,
				height: 0,
				durationSec: 0,
				source: 'direct-regex'
			}]
		}

		const numId = finalUrl.match(/\/pin\/(\d{6,25})/i)?.[1]
		if (numId) {
			try {
				const sess = await getPinterestSession('www.pinterest.com')
				const pr = await axios.get('https://www.pinterest.com/resource/PinResource/get/', {
					params: {
						source_url: `/pin/${numId}/`,
						data: JSON.stringify({ options: { id: numId, field_set_key: 'unauth_react_main_pin' }, context: {} })
					},
					headers: {
						'User-Agent': MOBILE_UA,
						'X-Requested-With': 'XMLHttpRequest',
						'X-CSRFToken': sess.csrfToken,
						'X-Pinterest-AppState': 'active',
						'X-Pinterest-Source-Url': `/pin/${numId}/`,
						Cookie: sess.cookieHeader,
						Accept: 'application/json'
					},
					timeout: HTTP_TIMEOUT_MS
				})
				const pinObj = pr.data?.resource_response?.data
				const cand = extractVideoFromPinObject(pinObj, pinTitle, 'pin-resource')
				if (cand) return [cand]
			} catch (_) {}
		}
	} catch (_) {}

	try {
		const ytdlpMod = await import('youtube-dl-exec')
		const ytdlp = ytdlpMod.default || ytdlpMod
		const info = await ytdlp(finalUrl, {
			dumpSingleJson: true,
			noWarnings: true,
			noCheckCertificates: true,
			userAgent: MOBILE_UA
		}, { timeout: 15_000 })
		const formats = Array.isArray(info?.formats) ? info.formats : []
		const mp4Fmt = formats
			.filter(f => f?.url && f.ext === 'mp4' && f.vcodec && f.vcodec !== 'none' && !/^av01/i.test(f.vcodec))
			.sort((a, b) => (b.height || 0) - (a.height || 0))[0]
		const bestUrl = mp4Fmt?.url || info?.url
		if (bestUrl) {
			return [{
				id: String(info?.id || ''),
				hashKey: extractVideoHashKey(bestUrl),
				title: String(info?.title || 'Video de Pinterest').trim(),
				author: String(info?.uploader || 'Pinterest').trim(),
				pinUrl: finalUrl,
				mp4Url: /\.mp4(?:\?|$)/i.test(bestUrl) ? bestUrl : null,
				hlsUrl: /\.m3u8(?:\?|$)/i.test(bestUrl) ? bestUrl : null,
				width: Number(mp4Fmt?.width || info?.width || 0),
				height: Number(mp4Fmt?.height || info?.height || 0),
				durationSec: Math.round(Number(info?.duration || 0)),
				source: 'yt-dlp'
			}]
		}
	} catch (_) {}

	return []
}

async function downloadMp4ToFile(url, destPath) {
	if (!url) return false
	try {
		const res = await axios.get(url, {
			responseType: 'arraybuffer',
			headers: { 'User-Agent': DESKTOP_UA },
			timeout: 22_000,
			maxContentLength: MAX_RAW_DOWNLOAD_BYTES,
			maxBodyLength: MAX_RAW_DOWNLOAD_BYTES
		})
		const ctype = String(res.headers?.['content-type'] || '')
		const buf = Buffer.from(res.data)
		if (
			res.status >= 200 &&
			res.status < 300 &&
			(!ctype || /video|octet-stream/i.test(ctype)) &&
			buf.length > 1024 &&
			buf.length <= MAX_RAW_DOWNLOAD_BYTES
		) {
			await fs.writeFile(destPath, buf)
			return true
		}
	} catch (_) {}
	return false
}

async function probeVideoStream(filePath) {
	const ffmpegBin = getFfmpegBin()
	let stderr = ''
	try {
		const res = await execFileAsync(ffmpegBin, ['-i', filePath], { timeout: 10_000 })
		stderr = res.stderr || ''
	} catch (err) {
		stderr = err?.stderr || ''
	}

	const hasVideo = /Stream #0:\d+[^:]*: Video:/i.test(stderr)
	const hasAudio = /Stream #0:\d+[^:]*: Audio:/i.test(stderr)
	const durMatch = stderr.match(/Duration:\s*(\d+):(\d+):(\d+(?:\.\d+)?)/)
	const seconds = durMatch
		? Math.max(0, Math.round(Number(durMatch[1]) * 3600 + Number(durMatch[2]) * 60 + Number(durMatch[3])))
		: 0
	const videoLine = stderr.match(/Stream #0:\d+[^:]*: Video:[^\n]+/)?.[0] || ''
	const dimMatch = videoLine.match(/,\s*(\d{2,5})x(\d{2,5})(?=[\s,\[])/)
	const width = dimMatch ? Number(dimMatch[1]) : 0
	const height = dimMatch ? Number(dimMatch[2]) : 0

	return { hasVideo, hasAudio, seconds, width, height }
}

async function extractThumbnailBase64(filePath, seconds = 0) {
	const ffmpegBin = getFfmpegBin()
	const thumbPath = getTempFile(`pinvid_th_${randomBytes(6).toString('hex')}.jpg`)
	const seekPoints = seconds >= 2 ? ['00:00:01.0', '00:00:00.0'] : ['00:00:00.2', '00:00:00.0']

	try {
		for (const ss of seekPoints) {
			try {
				await execFileAsync(
					ffmpegBin,
					['-y', '-ss', ss, '-i', filePath, '-vframes', '1', '-vf', 'scale=160:-2', '-q:v', '5', thumbPath],
					{ timeout: 10_000 }
				)
				const jpg = await fs.readFile(thumbPath)
				if (jpg.length > 64) {
					return jpg.toString('base64')
				}
			} catch (_) {}
		}
	} finally {
		await fs.unlink(thumbPath).catch(() => {})
	}
	return null
}

async function normalizeMp4ForWhatsApp(inputPath, metaFallback = {}) {
	const ffmpegBin = getFfmpegBin()
	const probe = await probeVideoStream(inputPath)
	if (!probe.hasVideo) return null

	const outPath = getTempFile(`pinvid_norm_${randomBytes(6).toString('hex')}.mp4`)
	const vfScale =
		"scale='if(gte(iw,ih),min(1280,iw),min(720,iw))':'if(gte(iw,ih),min(720,ih),min(1280,ih))'" +
		':force_original_aspect_ratio=decrease:force_divisible_by=2,fps=fps=min(source_fps\\,30),setsar=1,format=yuv420p'

	const runEncode = async (includeAudioMode) => {
		const args = ['-y', '-i', inputPath]
		if (includeAudioMode === 'anullsrc') {
			args.push('-f', 'lavfi', '-i', 'anullsrc=channel_layout=stereo:sample_rate=44100')
		}
		args.push('-map', '0:v:0')
		if (includeAudioMode === 'copy_to_aac') {
			args.push('-map', '0:a:0')
		} else if (includeAudioMode === 'anullsrc') {
			args.push('-map', '1:a:0')
		}
		args.push(
			'-sn', '-dn',
			'-vf', vfScale,
			'-c:v', 'libx264',
			'-preset', 'superfast',
			'-crf', '25',
			'-maxrate', '2000k',
			'-bufsize', '4000k',
			'-profile:v', 'main',
			'-level:v', '3.1',
			'-pix_fmt', 'yuv420p',
			'-brand', 'mp42'
		)
		if (includeAudioMode === 'none') {
			args.push('-an')
		} else {
			args.push('-c:a', 'aac', '-profile:a', 'aac_low', '-b:a', '96k', '-ar', '44100', '-ac', '2')
			if (includeAudioMode === 'anullsrc') {
				args.push('-shortest')
			}
		}
		args.push('-movflags', '+faststart', '-threads', '2', outPath)
		await execFileAsync(ffmpegBin, args, { timeout: FFMPEG_NORM_TIMEOUT_MS })
	}

	try {
		if (probe.hasAudio) {
			await runEncode('copy_to_aac')
		} else {
			try {
				await runEncode('anullsrc')
			} catch (_) {
				await runEncode('none')
			}
		}

		const mp4Buf = await fs.readFile(outPath)
		if (mp4Buf.length <= 1024 || mp4Buf.length > MAX_VIDEO_BYTES) {
			return null
		}

		const outProbe = await probeVideoStream(outPath)
		const seconds = outProbe.seconds || probe.seconds || Number(metaFallback.durationSec || 0) || 1
		const jpegThumbnail = await extractThumbnailBase64(outPath, seconds)

		return {
			buffer: mp4Buf,
			width: outProbe.width || probe.width || Number(metaFallback.width || 0),
			height: outProbe.height || probe.height || Number(metaFallback.height || 0),
			seconds,
			jpegThumbnail
		}
	} catch (err) {
		console.warn('[PinVideo Normalize Error]', err?.message)
		return null
	} finally {
		await fs.unlink(outPath).catch(() => {})
	}
}

async function remuxHlsToRawFile(hlsUrl, outPath) {
	const ffmpegBin = getFfmpegBin()
	const tmpId = randomBytes(6).toString('hex')
	const vPath = getTempFile(`pinvid_v_${tmpId}.cmfv`)
	const aPath = getTempFile(`pinvid_a_${tmpId}.cmfa`)

	try {
		const masterRes = await axios.get(hlsUrl, {
			headers: { 'User-Agent': MOBILE_UA },
			timeout: 8000
		})
		const masterText = String(masterRes.data || '')
		const baseUrl = hlsUrl.slice(0, hlsUrl.lastIndexOf('/') + 1)

		let vPlaylistUrl = hlsUrl
		let aPlaylistUrl = null

		if (/#EXT-X-STREAM-INF/i.test(masterText)) {
			const streams = [...masterText.matchAll(/#EXT-X-STREAM-INF:([^\n]+)\r?\n([^\s#\r\n]+)/g)]
				.map(m => {
					const attrs = m[1]
					const bw = Number(attrs.match(/BANDWIDTH=(\d+)/i)?.[1] || 0)
					const resMatch = attrs.match(/RESOLUTION=(\d+)x(\d+)/i)
					const codecs = attrs.match(/CODECS="([^"]+)"/i)?.[1] || ''
					const w = Number(resMatch?.[1] || 0)
					const h = Number(resMatch?.[2] || 0)
					const minDim = w && h ? Math.min(w, h) : 0
					const maxDim = Math.max(w, h)
					return { bw, minDim, maxDim, codecs, uri: m[2] }
				})
				.filter(s => s.uri)

			const h264Streams = streams.filter(s => !/^av01/i.test(s.codecs) && !/av01/i.test(s.codecs))
			const pool = h264Streams.length ? h264Streams : streams
			const preferred = pool
				.filter(s => (s.minDim <= 720 && s.maxDim <= 1280) || s.minDim === 0)
				.sort((a, b) => b.bw - a.bw)[0] || pool.sort((a, b) => a.bw - b.bw)[0]

			if (preferred) {
				vPlaylistUrl = new URL(preferred.uri, baseUrl).href
			}
			const audioUri = masterText.match(/#EXT-X-MEDIA:TYPE=AUDIO[^\n]*URI="([^"]+)"/i)?.[1]
			if (audioUri) {
				aPlaylistUrl = new URL(audioUri, baseUrl).href
			}
		}

		// Ruta rápida (2 GETs en paralelo para CMAF .cmfv + .cmfa)
		const [vPlRes, aPlRes] = await Promise.all([
			axios.get(vPlaylistUrl, { headers: { 'User-Agent': MOBILE_UA }, timeout: 8000 }),
			aPlaylistUrl ? axios.get(aPlaylistUrl, { headers: { 'User-Agent': MOBILE_UA }, timeout: 8000 }).catch(() => null) : Promise.resolve(null)
		])

		const vFileUri = String(vPlRes.data || '').match(/#EXT-X-MAP:URI="([^"]+)"/i)?.[1]
		const aFileUri = aPlRes ? String(aPlRes.data || '').match(/#EXT-X-MAP:URI="([^"]+)"/i)?.[1] : null

		if (vFileUri) {
			const vMediaUrl = new URL(vFileUri, vPlaylistUrl.slice(0, vPlaylistUrl.lastIndexOf('/') + 1)).href
			const aMediaUrl = aFileUri && aPlaylistUrl ? new URL(aFileUri, aPlaylistUrl.slice(0, aPlaylistUrl.lastIndexOf('/') + 1)).href : null

			const [vBin, aBin] = await Promise.all([
				axios.get(vMediaUrl, { responseType: 'arraybuffer', headers: { 'User-Agent': MOBILE_UA }, timeout: 18_000 }),
				aMediaUrl ? axios.get(aMediaUrl, { responseType: 'arraybuffer', headers: { 'User-Agent': MOBILE_UA }, timeout: 18_000 }).catch(() => null) : Promise.resolve(null)
			])

			await fs.writeFile(vPath, Buffer.from(vBin.data))
			const ffArgs = ['-y', '-i', vPath]
			if (aBin?.data && aBin.data.byteLength > 256) {
				await fs.writeFile(aPath, Buffer.from(aBin.data))
				ffArgs.push('-i', aPath, '-c', 'copy', '-map', '0:v:0', '-map', '1:a:0', '-shortest')
			} else {
				ffArgs.push('-c', 'copy')
			}
			ffArgs.push('-movflags', '+faststart', outPath)

			await execFileAsync(ffmpegBin, ffArgs, { timeout: FFMPEG_TIMEOUT_MS })
			const st = await fs.stat(outPath).catch(() => null)
			return !!(st && st.size > 1024 && st.size <= MAX_RAW_DOWNLOAD_BYTES)
		}

		// Respaldo estándar FFmpeg HLS directo (segmentos .ts)
		await execFileAsync(ffmpegBin, [
			'-y',
			'-user_agent', MOBILE_UA,
			'-i', vPlaylistUrl,
			'-c', 'copy',
			'-bsf:a', 'aac_adtstoasc',
			'-movflags', '+faststart',
			outPath
		], { timeout: FFMPEG_TIMEOUT_MS })

		const st = await fs.stat(outPath).catch(() => null)
		return !!(st && st.size > 1024 && st.size <= MAX_RAW_DOWNLOAD_BYTES)
	} catch (err) {
		console.warn('[PinVideo HLS Remux Error]', err?.message)
		return false
	} finally {
		await fs.unlink(vPath).catch(() => {})
		await fs.unlink(aPath).catch(() => {})
	}
}

async function remuxHlsToMp4Buffer(hlsUrl, metaFallback = {}) {
	const rawPath = getTempFile(`pinvid_hlsraw_${randomBytes(6).toString('hex')}.mp4`)
	try {
		const ok = await remuxHlsToRawFile(hlsUrl, rawPath)
		if (!ok) return null
		const norm = await normalizeMp4ForWhatsApp(rawPath, metaFallback)
		return norm ? norm.buffer : null
	} finally {
		await fs.unlink(rawPath).catch(() => {})
	}
}

async function resolveReadyVideo(candidate) {
	if (!candidate) return null

	const rawPath = getTempFile(`pinvid_raw_${randomBytes(6).toString('hex')}.mp4`)
	try {
		if (candidate.mp4Url) {
			const downloaded = await downloadMp4ToFile(candidate.mp4Url, rawPath)
			if (downloaded) {
				const norm = await normalizeMp4ForWhatsApp(rawPath, candidate)
				if (norm) {
					return {
						...candidate,
						media: norm.buffer,
						width: norm.width || candidate.width,
						height: norm.height || candidate.height,
						durationSec: norm.seconds || candidate.durationSec,
						jpegThumbnail: norm.jpegThumbnail,
						sizeBytes: norm.buffer.length
					}
				}
			}
		}

		if (candidate.hlsUrl) {
			const remuxed = await remuxHlsToRawFile(candidate.hlsUrl, rawPath)
			if (remuxed) {
				const norm = await normalizeMp4ForWhatsApp(rawPath, candidate)
				if (norm) {
					return {
						...candidate,
						media: norm.buffer,
						width: norm.width || candidate.width,
						height: norm.height || candidate.height,
						durationSec: norm.seconds || candidate.durationSec,
						jpegThumbnail: norm.jpegThumbnail,
						sizeBytes: norm.buffer.length
					}
				}
			}
		}
	} finally {
		await fs.unlink(rawPath).catch(() => {})
	}

	return null
}

async function resolveReadyVideos(candidates, targetCount) {
	const ready = []
	const batchSize = 3

	for (let i = 0; i < candidates.length && ready.length < targetCount; i += batchSize) {
		const batch = candidates.slice(i, i + batchSize)
		const settled = await Promise.allSettled(batch.map(resolveReadyVideo))
		for (const r of settled) {
			if (r.status === 'fulfilled' && r.value) {
				ready.push(r.value)
				if (ready.length >= targetCount) break
			}
		}
	}
	return ready
}

function buildVideoCaption(item, index, total, query) {
	const metaLine = [
		item.author ? `✦ *Autor:* ${item.author}` : '',
		item.durationSec > 0 ? `⏱️ ${formatDuration(item.durationSec)}` : ''
	].filter(Boolean).join(' · ')

	const lines = [
		'*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
		' ✦ ```PINTEREST VIDEO```',
		'',
		`> ⊹ *Video:* ${index + 1}/${total}`,
		`> ⊹ *Título:* ${item.title.slice(0, 90) || query}`
	]
	if (metaLine) lines.push(`> ⊹ ${metaLine}`)
	if (item.pinUrl) lines.push(`> ⊹ *Pin:* ${item.pinUrl}`)
	lines.push('*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*')
	return lines.join('\n')
}

function buildVideoMessagePayload(item, index, total, query, albumKey = null) {
	const payload = {
		video: item.media,
		mimetype: 'video/mp4',
		caption: buildVideoCaption(item, index, total, query)
	}
	if (item.width > 0 && item.height > 0) {
		payload.width = item.width
		payload.height = item.height
	}
	if (item.durationSec > 0) {
		payload.seconds = item.durationSec
	}
	if (item.jpegThumbnail) {
		payload.jpegThumbnail = item.jpegThumbnail
	}
	if (albumKey) {
		payload.albumParentKey = albumKey
	}
	return payload
}

let handler = async (m, { conn, text, usedPrefix, command }) => {
	const parsed = parsePinVideoArgs(text)
	if (!parsed.query) {
		return conn.reply(
			m.chat,
			`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`USO INCORRECTO\`\`\`\n\n` +
			`> ⊹ Por favor, ingresa lo que deseas buscar en Pinterest Video o pega un enlace de Pin.\n\n` +
			`> ⊹ *Ejemplos:*\n` +
			`> ▸ \`${usedPrefix + command} Anime edits\`\n` +
			`> ▸ \`${usedPrefix + command} -5 Gojo edit\`\n` +
			`> ▸ \`${usedPrefix + command} https://pin.it/...\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
			m
		)
	}

	const query = parsed.query
	await m.react('⏳')
	await conn.reply(
		m.chat,
		`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`BUSCANDO EN PINTEREST\`\`\`\n\n` +
		`> ⊹ ${parsed.directUrl ? 'Extrayendo video del Pin...' : `Descargando videos de *${query}*...`}\n\n` +
		`> ˖⁺ _Espere un momento por favor._ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
		m
	)

	try {
		let candidates = []

		if (parsed.directUrl) {
			candidates = await resolveDirectPinterestUrl(parsed.directUrl)
		} else {
			candidates = await scrapeOwnPinterestVideos(query, parsed.limit)
			if (candidates.length === 0) {
				console.log(`[PinVideo] Scrapers propios vacíos para "${query}", probando respaldo Siputzx...`)
				candidates = await scrapeSiputzxFallback(query).catch(() => [])
			}
		}

		if (!candidates.length) {
			await m.react('😕')
			return conn.reply(
				m.chat,
				`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n> ⊹ No se encontraron videos descargables para tu búsqueda.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
				m
			)
		}

		const videos = await resolveReadyVideos(candidates, parsed.limit)
		if (!videos.length) {
			await m.react('😕')
			return conn.reply(
				m.chat,
				`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`SIN VIDEOS VÁLIDOS\`\`\`\n\n> ⊹ Los resultados encontrados superan el límite de peso o no están disponibles en MP4.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
				m
			)
		}

		if (videos.length === 1) {
			await conn.sendMessage(
				m.chat,
				buildVideoMessagePayload(videos[0], 0, 1, query),
				{ quoted: m }
			)
			await m.react('✅')
			return
		}

		let albumMessage = null
		try {
			albumMessage = await conn.sendMessage(
				m.chat,
				{
					album: {
						expectedImageCount: 0,
						expectedVideoCount: videos.length
					}
				},
				{ quoted: m }
			)
		} catch (albumErr) {
			console.warn('[PinVideo] Fallback sin álbum:', albumErr?.message)
		}

		let sentCount = 0
		for (let i = 0; i < videos.length; i++) {
			const msgPayload = buildVideoMessagePayload(videos[i], i, videos.length, query, albumMessage?.key || null)
			try {
				await conn.sendMessage(
					m.chat,
					msgPayload,
					albumMessage?.key ? {} : { quoted: m }
				)
				sentCount++
				if (i + 1 < videos.length) {
					await new Promise(r => setTimeout(r, 250))
				}
			} catch (sendErr) {
				console.warn(`[PinVideo] Error enviando video ${i + 1}:`, sendErr?.message)
			}
		}

		if (sentCount === 0) {
			throw new Error('No se pudo enviar ninguno de los videos resueltos.')
		}

		await m.react('✅')
	} catch (error) {
		console.error('[PinVideo ERROR]', error)
		await m.react('❌')
		return conn.reply(
			m.chat,
			`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR DE BÚSQUEDA\`\`\`\n\n> ⊹ Ocurrió un error al buscar o descargar los videos: ${error?.message || 'Error desconocido'}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
			m
		)
	}
}

handler.help = ['pinvideo']
handler.tags = ['descargas', 'herramientas']
handler.command = ['pinvideo', 'pinterestvideo', 'pinvid', 'pvideo']

export {
	parsePinVideoArgs,
	extractVideoFromPinObject,
	scrapeOwnPinterestVideos,
	remuxHlsToMp4Buffer,
	resolveReadyVideos,
	resolveDirectPinterestUrl
}
handler.group = true

export default handler

handler.coin = 2
