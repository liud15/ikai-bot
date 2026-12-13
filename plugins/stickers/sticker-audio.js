/*
 * Name   : Audio Sticker (Stickers con audio / sonido)
 * Type   : Plugin ESM
 * Desc   : Creación de stickers HD (animados hasta 35s y estáticos) con audio integrado hasta 90s
 * Comandos: #as, #asticker, #audiosticker
 */

import {
	MAX_ANIM_DURATION,
	MAX_AUDIO_DURATION,
	MAX_DURATION,
	MAX_WEBP_BYTES,
	STRICT_COMPAT_WEBP_BYTES,
	SESSION_SECONDS,
	getFfmpegBin,
	ensurePatched,
	detectMediaInfo,
	downloadBuffer
} from '../../lib/audio-sticker-proto.js'
import {
	isWebpAnimated,
	getWebpDimensions,
	getAnimatedWebpStats,
	probeMediaInfo,
	parseAudioStickerArgs,
	resolveCropDecision
} from '../../lib/audio-sticker-webp.js'
import { buildStickerWithExif } from '../../lib/audio-sticker-media.js'
import {
	extractWaveformFromAudioFile,
	buildAudioMessageFromBuffer,
	sendCombinedAudioSticker
} from '../../lib/audio-sticker-sender.js'

if (!globalThis.__audioStickerSessions) {
	globalThis.__audioStickerSessions = new Map()
}
const sessions = globalThis.__audioStickerSessions

function getSessionKey(m) {
	return `${m.chat}:${m.sender}`
}

function clearUserSession(key) {
	const existing = sessions.get(key)
	if (existing?.timer) clearTimeout(existing.timer)
	sessions.delete(key)
}

function startStickerSession({ m, client, send, stickerBuffer, isAnimated, packname, author, usedPrefix, command, cropLabel = null }) {
	const key = getSessionKey(m)
	clearUserSession(key)

	const timer = setTimeout(() => {
		if (sessions.has(key)) {
			sessions.delete(key)
			if (m?.isGroup && client?.sendMessage) {
				client.sendMessage(m.chat, {
					text: `⏰ *SESIÓN DE STICKER CON AUDIO EXPIRADA*\n> _El tiempo de espera de ${SESSION_SECONDS} segundos ha terminado. Envía de nuevo tu imagen o video si deseas crear un Audio Sticker._`
				}, { quoted: m }).catch(() => {})
			}
		}
	}, SESSION_SECONDS * 1000)

	sessions.set(key, {
		stickerBuffer,
		isAnimated,
		packname,
		author,
		expiresAt: Date.now() + SESSION_SECONDS * 1000,
		processing: false,
		timer
	})

	const dims = getWebpDimensions(stickerBuffer)
	const kb = Math.round(stickerBuffer.length / 1024)
	const animStats = isAnimated ? getAnimatedWebpStats(stickerBuffer) : { avgFps: 0 }
	const fpsTag = isAnimated && animStats.avgFps > 0 ? ` · ${animStats.avgFps} FPS` : ''
	const framingLine = cropLabel ? `│ ◦ *Encuadre* : \`${cropLabel}\`\n` : ''

	return send(
		`✧ ─── ୨୧ ─── ✧\n` +
		`✦ *SESIÓN DE STICKER CON AUDIO ACTIVA* ✦\n` +
		`> _Tu sticker HD ha sido preparado y guardado temporalmente._\n\n` +
		`╭─「 *DETALLES* 」\n` +
		`│ ◦ *Pack* : *${packname}*\n` +
		`│ ◦ *Autor* : *${author}*\n` +
		`│ ◦ *Tipo* : \`${isAnimated ? 'Sticker Animado (HD)' : 'Sticker Estático (HD)'}\`\n` +
		`│ ◦ *Calidad* : \`${dims.width}×${dims.height} px · ${kb} KB${fpsTag}\`\n` +
		framingLine +
		`│ ◦ *Duración Máx Audio* : \`${MAX_AUDIO_DURATION} Segundos\`\n` +
		`│ ◦ *Tiempo de espera* : \`${SESSION_SECONDS} Segundos\`\n` +
		`╰───────────────\n\n` +
		`╭─「 *SIGUIENTE PASO* 」\n` +
		`│ 1. Envía un *Audio (MP3 / Nota de voz / Video)* a este chat.\n` +
		`│ 2. O *responde a un audio existente* con \`${usedPrefix}${command}\`\n` +
		`│ 3. Escribe \`${usedPrefix}${command} cancelar\` para anular la sesión.\n` +
		`╰───────────────\n` +
		`✧ ─── ୨୧ ─── ✧`
	)
}

async function consumeSessionWithAudio(m, client, send, react, session, audioNode, audioInfo) {
	const key = getSessionKey(m)
	session.processing = true
	await react('⏳')

	try {
		const audioBuf = await downloadBuffer(audioNode, audioInfo, client)
		if (!audioBuf || !audioBuf.length) throw new Error('No se pudo descargar el archivo de audio o video.')

		const ext =
			audioInfo.kind === 'video'
				? 'mp4'
				: /ogg|opus/i.test(audioInfo.mime)
					? 'ogg'
					: /mp4|m4a|aac/i.test(audioInfo.mime)
						? 'm4a'
						: 'mp3'

		const audioMsg = await buildAudioMessageFromBuffer(client, audioBuf, ext, audioInfo.seconds)

		await sendCombinedAudioSticker(
			client,
			m.chat,
			session.stickerBuffer,
			session.isAnimated,
			audioMsg
		)

		clearUserSession(key)
		await react('✅')
	} catch (err) {
		session.processing = false
		console.error('[AUDIOSTICKER SESSION ERROR]', err)
		await react('❌')
		await send(`❌ Error al vincular el audio al sticker: ${err?.message || String(err)}`)
	}
}

const handler = async (m, extra = {}) => {
	const { sock, conn, text, reply, usedPrefix = '.', command = 'as' } = extra
	const client = sock || conn || m.conn || global.conn || global.sock
	const send = reply || (t => client.sendMessage(m.chat, { text: t }, { quoted: m }))
	const react = async (emoji) => {
		if (client?.sendMessage) {
			await client.sendMessage(m.chat, { react: { text: emoji, key: m.key } }).catch(() => {})
		}
	}

	const key = getSessionKey(m)
	const activeSession = sessions.get(key)
	const rawText = String(text || '').trim()

	if (/^(batal|cancel|cancelar|stop)$/i.test(rawText)) {
		if (!activeSession) return send('⚠️ No tienes ninguna sesión de Sticker con Audio activa.')
		clearUserSession(key)
		await react('✅')
		return send('✅ La sesión de Sticker con Audio fue cancelada correctamente.')
	}

	const rawQuotedMsg = m.msg?.contextInfo?.quotedMessage || m.message?.extendedTextMessage?.contextInfo?.quotedMessage
	const ownInfo = detectMediaInfo(m)
	const quoted = m.quoted
	const quotedInfo = detectMediaInfo(quoted, rawQuotedMsg)

	const hasOwnVisual = ownInfo.kind === 'video' || ownInfo.kind === 'image' || ownInfo.kind === 'webp'
	const hasQuotedVisual = quotedInfo.kind === 'video' || quotedInfo.kind === 'image' || quotedInfo.kind === 'webp'
	const hasOwnAudio = ownInfo.kind === 'audio'
	const hasQuotedAudio = quotedInfo.kind === 'audio'

	if (activeSession && !activeSession.processing && (hasOwnAudio || hasQuotedAudio) && !hasOwnVisual && !hasQuotedVisual) {
		const targetAudioNode = hasOwnAudio ? m : quoted
		const targetAudioInfo = hasOwnAudio ? ownInfo : quotedInfo
		return await consumeSessionWithAudio(m, client, send, react, activeSession, targetAudioNode, targetAudioInfo)
	}

	if (!hasOwnVisual && !hasQuotedVisual && !hasOwnAudio && !hasQuotedAudio) {
		if (activeSession) {
			const remSec = Math.max(1, Math.ceil((activeSession.expiresAt - Date.now()) / 1000))
			return send(
				`⏳ *SESIÓN EN CURSO (${remSec} SEGUNDOS RESTANTES)*\n\n` +
				`Envía un *Audio MP3 / Nota de voz* o responde a uno con \`${usedPrefix}${command}\`.\n` +
				`Escribe \`${usedPrefix}${command} cancelar\` si deseas anularla.`
			)
		}

		return send(
			`✧ ─── ୨୧ ─── ✧\n` +
			`✦ *CREADOR DE STICKERS CON AUDIO (HD)* ✦\n` +
			`> _Crea stickers en máxima calidad con sonido o nota de voz integrado._\n` +
			`> _Videos verticales → recorte automático a cuadrado \`1:1\` en alta definición._\n\n` +
			`╭─「 *MODO 1: VÍDEO DIRECTO* 」\n` +
			`│ ◦ Envía o responde a un *Vídeo* con \`${usedPrefix}${command}\`\n` +
			`│   _(Animación optimizada hasta *${MAX_ANIM_DURATION}s*, audio hasta *${MAX_AUDIO_DURATION}s*)_\n` +
			`╰───────────────\n\n` +
			`╭─「 *MODO 2: FOTO / STICKER + AUDIO* 」\n` +
			`│ 1. Envía o responde a una *Foto/Sticker* con \`${usedPrefix}${command}\`\n` +
			`│ 2. El bot abrirá una sesión de *${SESSION_SECONDS} segundos*\n` +
			`│ 3. Envía o responde con tu *Audio MP3 o Nota de voz* (máx *${MAX_AUDIO_DURATION}s*)\n` +
			`╰───────────────\n\n` +
			`╭─「 *MODO 3: DIRECTO (EN UN SOLO PASO)* 」\n` +
			`│ ◦ Responde con una *Foto a un Audio* (o con un *Audio a una Foto*) usando \`${usedPrefix}${command}\`\n` +
			`╰───────────────\n\n` +
			`╭─「 *ENCUADRE, FLUJO Y FIRMA* 」\n` +
			`│ ◦ \`-arriba\` / \`-abajo\` → ajustar zona del recorte cuadrado\n` +
			`│ ◦ \`-nocrop\` / \`-crop\` → mantener bordes o forzar \`1:1\`\n` +
			`│ ◦ \`-fluido\` / \`-hd\` / \`-30fps\` → priorizar FPS o nitidez (hasta \`900 KB\`)\n` +
			`│ ◦ \`-500kb\` → modo estricto compatible para packs/favoritos\n` +
			`│ ◦ \`${usedPrefix}${command} MiPack | MiAutor\` → personalizar firma\n` +
			`╰───────────────\n` +
			`✧ ─── ୨୧ ─── ✧`
		)
	}

	if (!hasOwnVisual && !hasQuotedVisual && (hasOwnAudio || hasQuotedAudio)) {
		return send(
			`⚠️ *FALTA LA IMAGEN O STICKER*\n\n` +
			`Por favor envía o responde primero a una *Foto, Video o Sticker* con el comando \`${usedPrefix}${command}\`, luego podrás enviarle este audio.`
		)
	}

	await react('⏳')

	try {
		await ensurePatched()

		const parsedArgs = parseAudioStickerArgs(rawText)
		const metaText = parsedArgs.cleanText
		const [customPack, customAuth] = metaText.includes('|')
			? metaText.split('|').map(s => s.trim())
			: [metaText, '']

		const userStickers = global.db?.data?.users?.[m.sender]
		const packname =
			customPack ||
			userStickers?.text1 ||
			global.packsticker ||
			global.packname ||
			global.stickpack ||
			'IkaiBot-MD'

		const author =
			customAuth ||
			userStickers?.text2 ||
			global.packsticker2 ||
			global.author ||
			global.stickauth ||
			m.pushName ||
			'By Liu'

		const visualNode = hasOwnVisual ? m : quoted
		const visualInfo = hasOwnVisual ? ownInfo : quotedInfo
		const isVideo = visualInfo.kind === 'video'
		const videoSeconds = visualInfo.seconds || 0

		if (isVideo && videoSeconds > MAX_AUDIO_DURATION) {
			await react('❌')
			return send(`⚠️ El video dura *${Math.round(videoSeconds)}s* y supera el máximo de *${MAX_AUDIO_DURATION} segundos* (animación hasta ${MAX_ANIM_DURATION}s).`)
		}

		const visualData = await downloadBuffer(visualNode, visualInfo, client)
		if (!visualData || !visualData.length) {
			throw new Error('No se pudo descargar la imagen o el video.')
		}

		let buildInfo = null
		const buildOpts = {
			cropMode: parsedArgs.cropMode,
			cropGravity: parsedArgs.cropGravity,
			priorityMode: parsedArgs.priorityMode,
			maxBytes: parsedArgs.maxBytes,
			targetFps: parsedArgs.targetFps,
			forceCfr: parsedArgs.forceCfr,
			onInfo: (info) => {
				buildInfo = info
			}
		}

		const targetEmbeddedAudio = visualInfo.embeddedAudio || visualNode?.audioMessage || visualNode?.msg?.audioMessage || quoted?.audioMessage || null
		const hasPairedAudio = (hasOwnVisual && hasQuotedAudio) || (hasOwnAudio && hasQuotedVisual)

		if (hasPairedAudio && !(visualInfo.hasAudio && targetEmbeddedAudio) && !targetEmbeddedAudio) {
			const audioSrcNode = hasOwnAudio ? m : quoted
			const audioSrcInfo = hasOwnAudio ? ownInfo : quotedInfo
			const [stickerBuffer, audioMsg] = await Promise.all([
				buildStickerWithExif(visualData, visualInfo.kind, packname, author, videoSeconds, buildOpts),
				(async () => {
					const audioBuf = await downloadBuffer(audioSrcNode, audioSrcInfo, client)
					if (!audioBuf || !audioBuf.length) throw new Error('No se pudo descargar el audio citado.')
					const ext = /ogg|opus/i.test(audioSrcInfo.mime) ? 'ogg' : /mp4|m4a|aac/i.test(audioSrcInfo.mime) ? 'm4a' : 'mp3'
					return await buildAudioMessageFromBuffer(client, audioBuf, ext, audioSrcInfo.seconds)
				})()
			])
			const isAnimated = isVideo || isWebpAnimated(stickerBuffer)
			await sendCombinedAudioSticker(client, m.chat, stickerBuffer, isAnimated, audioMsg)
			clearUserSession(key)
			await react('✅')
			return
		}

		if (isVideo && !targetEmbeddedAudio) {
			const [stickerRes, audioRes] = await Promise.allSettled([
				buildStickerWithExif(visualData, visualInfo.kind, packname, author, videoSeconds, buildOpts),
				buildAudioMessageFromBuffer(client, visualData, 'mp4', videoSeconds)
			])
			if (stickerRes.status === 'rejected') throw stickerRes.reason
			const stickerBuffer = stickerRes.value
			const cropLabel = buildInfo?.cropDecision?.label || null

			if (buildInfo?.meta?.hasAudio !== false && audioRes.status === 'fulfilled') {
				await sendCombinedAudioSticker(client, m.chat, stickerBuffer, true, audioRes.value)
				clearUserSession(key)
				await react('✅')
				return
			}

			await react('⏳')
			return await startStickerSession({
				m,
				client,
				send,
				stickerBuffer,
				isAnimated: true,
				packname,
				author,
				usedPrefix,
				command,
				cropLabel
			})
		}

		const stickerBuffer = await buildStickerWithExif(visualData, visualInfo.kind, packname, author, videoSeconds, buildOpts)
		const isAnimated = isVideo || isWebpAnimated(stickerBuffer)
		const cropLabel = buildInfo?.cropDecision?.label || null

		if ((visualInfo.hasAudio && targetEmbeddedAudio) || targetEmbeddedAudio) {
			const audioBuf = await downloadBuffer(
				visualNode,
				{ mediaObj: targetEmbeddedAudio, dlType: 'audio', mime: targetEmbeddedAudio.mimetype || 'audio/ogg', embeddedAudio: true },
				client
			)
			if (!audioBuf || !audioBuf.length) throw new Error('No se pudo extraer el audio del sticker.')
			const ext = /ogg|opus/i.test(targetEmbeddedAudio.mimetype) ? 'ogg' : 'mp3'
			const audioMsg = await buildAudioMessageFromBuffer(client, audioBuf, ext, targetEmbeddedAudio.seconds || 5)
			await sendCombinedAudioSticker(client, m.chat, stickerBuffer, isAnimated, audioMsg)
			clearUserSession(key)
			await react('✅')
			return
		}

		return await startStickerSession({
			m,
			client,
			send,
			stickerBuffer,
			isAnimated,
			packname,
			author,
			usedPrefix,
			command,
			cropLabel
		})
	} catch (e) {
		console.error('[AUDIOSTICKER ERROR]', e)
		await react('❌')
		await send(`❌ Error al procesar el sticker con audio: ${e?.message || String(e)}`)
	}
}

handler.before = async (m, extra = {}) => {
	if (!m || !m.isGroup || m.fromMe) return false
	const key = getSessionKey(m)
	const session = sessions.get(key)
	if (!session || session.processing) return false

	if (Date.now() > session.expiresAt) {
		clearUserSession(key)
		return false
	}

	const bodyText = String(m.text || m.body || '').trim()
	if (/^[./!#]?(as|asticker|audiosticker|stikeraudio|stickeraudio|figurinhasom|saudio)\b/i.test(bodyText)) {
		return false
	}

	const rawQuotedMsg = m.msg?.contextInfo?.quotedMessage || m.message?.extendedTextMessage?.contextInfo?.quotedMessage
	const ownInfo = detectMediaInfo(m)
	const quoted = m.quoted
	const quotedInfo = detectMediaInfo(quoted, rawQuotedMsg)

	const isDirectAudio = ownInfo.kind === 'audio'
	const isReplyToAudio = !bodyText && quotedInfo.kind === 'audio'
	const isAudioSticker = ownInfo.kind === 'webp' && ownInfo.hasAudio

	if (!isDirectAudio && !isReplyToAudio && !isAudioSticker) return false

	session.processing = true

	const client = extra.sock || extra.conn || m.conn || global.conn || global.sock
	const send = extra.reply || (t => client.sendMessage(m.chat, { text: t }, { quoted: m }))
	const react = async (emoji) => {
		if (client?.sendMessage) {
			await client.sendMessage(m.chat, { react: { text: emoji, key: m.key } }).catch(() => {})
		}
	}

	const targetNode = isDirectAudio || isAudioSticker ? m : quoted
	const targetInfo = isDirectAudio || isAudioSticker ? ownInfo : quotedInfo

	if (isAudioSticker) {
		try {
			const newStickerBuf = await downloadBuffer(m, ownInfo, client)
			if (newStickerBuf && newStickerBuf.length) {
				session.stickerBuffer = newStickerBuf
				session.isAnimated = ownInfo.isAnimated
			}
		} catch (_) {}
	}

	const audioMediaObj = isAudioSticker ? ownInfo.embeddedAudio : targetInfo.mediaObj

	await consumeSessionWithAudio(m, client, send, react, session, targetNode, {
		...targetInfo,
		mediaObj: audioMediaObj,
		dlType: 'audio',
		embeddedAudio: isAudioSticker
	})
	return true
}

handler.command = ['as', 'asticker', 'audiosticker', 'stikeraudio', 'stickeraudio', 'figurinhasom', 'saudio']
handler.tags = ['stickers']
handler.help = ['as', 'asticker [pack|author]']
handler.desc = 'Crea stickers HD (recorte automático a cuadrado en videos verticales) con audio hasta 90s'
handler.group = true
handler.register = false

export {
	ensurePatched,
	buildStickerWithExif,
	buildAudioMessageFromBuffer,
	sendCombinedAudioSticker,
	detectMediaInfo,
	downloadBuffer,
	isWebpAnimated,
	getWebpDimensions,
	getAnimatedWebpStats,
	probeMediaInfo,
	parseAudioStickerArgs,
	resolveCropDecision,
	extractWaveformFromAudioFile,
	MAX_ANIM_DURATION,
	MAX_AUDIO_DURATION,
	MAX_DURATION,
	MAX_WEBP_BYTES,
	STRICT_COMPAT_WEBP_BYTES,
	SESSION_SECONDS,
	getFfmpegBin
}

export default handler
