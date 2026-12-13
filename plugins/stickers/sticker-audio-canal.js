/*
 * Name   : Audio Sticker Canal (Publicación de stickers con audio en WhatsApp Channels)
 * Type   : Plugin ESM
 * Desc   : Creación y publicación de stickers con audio (estáticos o animados) en canales de WhatsApp
 * Comandos: #ascanal, #astickercanal, #canalas, #canalsticker, #cas, #aschannel
 */

import { attachNewsletterHelpers } from '../../lib/simple.js'
import {
	ensurePatched,
	buildStickerWithExif,
	buildAudioMessageFromBuffer,
	sendCombinedAudioSticker,
	detectMediaInfo,
	downloadBuffer,
	isWebpAnimated,
	MAX_ANIM_DURATION,
	MAX_AUDIO_DURATION,
	MAX_DURATION,
	SESSION_SECONDS
} from './sticker-audio.js'

if (!globalThis.__audioStickerCanalSessions) {
	globalThis.__audioStickerCanalSessions = new Map()
}
const sessions = globalThis.__audioStickerCanalSessions

const isNewsletterJid = (jid) => typeof jid === 'string' && jid.endsWith('@newsletter')
const normalizeRole = (role) => String(role || '').trim().toUpperCase()
const isAdminRole = (role) => {
	const r = normalizeRole(role)
	return r === 'OWNER' || r === 'ADMIN'
}
const isAuthDeniedMessage = (msg) =>
	/not[\s_-]*allowed|not[\s_-]*authorized|unauthorized|forbidden|\b401\b|\b403\b/i.test(String(msg || ''))
const isNotFoundMessage = (msg) =>
	/not[\s_-]*found|does not exist|no encontrado|\b404\b/i.test(String(msg || ''))

function getSettingsChannels() {
	const list = [
		...(Array.isArray(global.canalesJid) ? global.canalesJid : []),
		...(global.canalJid && !global.canalesJid?.includes(global.canalJid) ? [global.canalJid] : [])
	].filter(isNewsletterJid)
	return Array.from(new Set(list))
}

function getAllfakeChannels() {
	const list = (Array.isArray(global.canalIdM) ? global.canalIdM : []).filter(isNewsletterJid)
	return Array.from(new Set(list))
}

function getAllfakeNameMap() {
	const map = new Map()
	const ids = Array.isArray(global.canalIdM) ? global.canalIdM : []
	const names = Array.isArray(global.canalNombreM) ? global.canalNombreM : []
	ids.forEach((jid, idx) => {
		if (isNewsletterJid(jid) && names[idx]) {
			map.set(jid, String(names[idx]).trim())
		}
	})
	return map
}

function getBotPhoneLabel(bot) {
	const raw = bot?.user?.id || bot?.authState?.creds?.me?.id || ''
	const num = String(raw).split('@')[0].split(':')[0].replace(/\D/g, '')
	return num ? `+${num}` : 'desconocido'
}

async function fetchSubscribedState(conn) {
	try {
		attachNewsletterHelpers(conn)
		if (typeof conn?.newsletterSubscribed === 'function') {
			const list = await conn.newsletterSubscribed()
			return { ok: true, list: Array.isArray(list) ? list : [] }
		}
		if (typeof conn?.getSubscribedNewsletters === 'function') {
			const list = await conn.getSubscribedNewsletters()
			return { ok: true, list: Array.isArray(list) ? list : [] }
		}
	} catch (e) {
		const fallback = conn?.store?.newsletters ? Object.values(conn.store.newsletters) : []
		return { ok: false, list: fallback, error: e?.message || String(e) }
	}
	const fallback = conn?.store?.newsletters ? Object.values(conn.store.newsletters) : []
	return { ok: false, list: fallback, error: 'Método newsletterSubscribed no disponible' }
}

async function getChannelRoleInfo(mainBot, jid, subsState = null) {
	attachNewsletterHelpers(mainBot)
	const botPhone = getBotPhoneLabel(mainBot)
	const nameMap = getAllfakeNameMap()
	let knownName = nameMap.get(jid) || null

	const subs = subsState || await fetchSubscribedState(mainBot)
	const subList = Array.isArray(subs?.list) ? subs.list : []
	const subMatch = subList.find((c) => (c?.id || c?.jid) === jid)

	if (subMatch) {
		knownName = subMatch.thread_metadata?.name?.text || subMatch.name || knownName
		const subRole = normalizeRole(subMatch.viewer_metadata?.role || subMatch.role)
		if (subRole) {
			const admin = isAdminRole(subRole)
			return {
				botPhone,
				jid,
				name: knownName,
				role: subRole,
				isAdmin: admin,
				definitive: true,
				ok: true,
				reason: admin ? null : `El bot solo es seguidor (${subRole}); necesita ser ADMIN u OWNER.`
			}
		}
	}

	let metaErrMsg = ''
	if (typeof mainBot?.newsletterMetadata === 'function') {
		try {
			const meta = await mainBot.newsletterMetadata('JID', jid)
			knownName = meta?.thread_metadata?.name?.text || meta?.name || knownName
			const metaRole = normalizeRole(meta?.viewer_metadata?.role)
			if (metaRole) {
				const admin = isAdminRole(metaRole)
				return {
					botPhone,
					jid,
					name: knownName,
					role: metaRole,
					isAdmin: admin,
					definitive: true,
					ok: true,
					reason: admin ? null : `El bot solo es seguidor (${metaRole}); necesita ser ADMIN u OWNER.`
				}
			}
		} catch (e) {
			metaErrMsg = e?.message || String(e)
		}
	}

	let capErrMsg = ''
	if (typeof mainBot?.newsletterAdminCapabilities === 'function') {
		try {
			const caps = await mainBot.newsletterAdminCapabilities(jid)
			if (Array.isArray(caps)) {
				return {
					botPhone,
					jid,
					name: knownName,
					role: 'ADMIN',
					isAdmin: true,
					definitive: true,
					ok: true,
					reason: null
				}
			}
		} catch (e) {
			capErrMsg = e?.message || String(e)
		}
	}

	if (!knownName && typeof mainBot?.newsletterMetadata === 'function') {
		try {
			const pubMeta = await mainBot.newsletterMetadata('JID', jid, { fetchViewerMetadata: false })
			knownName = pubMeta?.thread_metadata?.name?.text || pubMeta?.name || knownName
		} catch (_) {}
	}

	const combinedErr = [metaErrMsg, capErrMsg].filter(Boolean).join(' | ')

	if (isNotFoundMessage(combinedErr)) {
		return {
			botPhone,
			jid,
			name: knownName,
			role: 'NO_ENCONTRADO',
			isAdmin: false,
			definitive: true,
			ok: true,
			reason: 'Canal no encontrado (JID incorrecto o canal inexistente).'
		}
	}

	if (subs?.ok && !subMatch) {
		return {
			botPhone,
			jid,
			name: knownName,
			role: 'NO_SUSCRITO',
			isAdmin: false,
			definitive: true,
			ok: true,
			reason: `El bot ${botPhone} no sigue este canal ni es Administrador/Owner.`
		}
	}

	if (isAuthDeniedMessage(combinedErr)) {
		const globalMexBlocked = !subs?.ok && isAuthDeniedMessage(subs?.error)
		return {
			botPhone,
			jid,
			name: knownName,
			role: 'SIN_PERMISOS',
			isAdmin: globalMexBlocked ? null : false,
			definitive: !globalMexBlocked,
			ok: !globalMexBlocked,
			reason: `El bot ${botPhone} no tiene rol de Administrador/Owner en este canal.`
		}
	}

	return {
		botPhone,
		jid,
		name: knownName,
		role: 'DESCONOCIDO',
		isAdmin: null,
		definitive: false,
		ok: false,
		rawError: combinedErr || 'No se pudo consultar el rol',
		reason: 'No se pudo verificar el rol en este momento.'
	}
}

function formatRoleLabel(info) {
	const role = normalizeRole(info?.role)
	if (role === 'OWNER') return 'OWNER (Propietario)'
	if (role === 'ADMIN') return 'ADMIN (Administrador)'
	if (role === 'SUBSCRIBER' || role === 'GUEST') return `Solo seguidor (${role} — no es admin)`
	if (role === 'NO_SUSCRITO') return 'No suscrito (no sigue el canal ni es admin)'
	if (role === 'SIN_PERMISOS') return 'Sin permisos (no es admin del canal)'
	if (role === 'NO_ENCONTRADO') return 'Canal no encontrado'
	return `No verificable${info?.rawError ? ` (${info.rawError})` : ''}`
}

async function resolveTargetChannels(mainBot, rawArg, subsState = null) {
	attachNewsletterHelpers(mainBot)
	const subs = subsState || await fetchSubscribedState(mainBot)
	const settingsCfg = getSettingsChannels()
	const adminSubs = (subs.list || []).filter((c) => isAdminRole(c.role))
	const adminSubJids = adminSubs.map((c) => c.id || c.jid).filter(isNewsletterJid)
	const allfakeCfg = getAllfakeChannels()

	const targetStr = (rawArg || '').trim()

	if (!targetStr || targetStr.toLowerCase() === 'all' || targetStr.toLowerCase() === 'todos') {
		if (settingsCfg.length) {
			return { targets: settingsCfg, label: 'Canales configurados (settings.js)', subs }
		}
		if (adminSubJids.length) {
			return { targets: adminSubJids, label: 'Canales donde el bot es Admin', subs }
		}

		// Última comprobación: por si alguno de global.canalIdM sí tiene admin aunque no salió en subscribed
		const allfakeAdmin = []
		for (const jid of allfakeCfg) {
			const info = await getChannelRoleInfo(mainBot, jid, subs)
			if (info.isAdmin === true) allfakeAdmin.push(jid)
		}
		if (allfakeAdmin.length) {
			return { targets: allfakeAdmin, label: 'Canales verificados con Admin', subs }
		}

		return {
			targets: [],
			error: 'NO_ADMIN_CHANNELS',
			subs,
			settingsCfg,
			allfakeCfg
		}
	}

	if (targetStr.startsWith('#')) {
		const indexPool = settingsCfg.length
			? settingsCfg
			: adminSubJids.length
				? adminSubJids
				: allfakeCfg
		const indices = targetStr
			.split(',')
			.map((s) => parseInt(s.replace('#', '').trim(), 10) - 1)
			.filter((i) => !isNaN(i) && i >= 0 && i < indexPool.length)
		if (indices.length) {
			const selected = indices.map((i) => indexPool[i])
			return { targets: selected, label: indices.map((i) => `#${i + 1}`).join(', '), subs }
		}
		return {
			targets: [],
			error: `Índice de canal no válido. Hay ${indexPool.length} canal(es) disponibles.`,
			subs
		}
	}

	if (isNewsletterJid(targetStr)) {
		return { targets: [targetStr], label: targetStr, subs }
	}

	const urlMatch = targetStr.match(/whatsapp\.com\/channel\/([a-zA-Z0-9_-]+)/i)
	if (urlMatch) {
		const inviteCode = urlMatch[1]
		try {
			if (typeof mainBot.newsletterMetadata === 'function') {
				let meta = null
				try {
					meta = await mainBot.newsletterMetadata('INVITE', inviteCode)
				} catch (firstErr) {
					if (isAuthDeniedMessage(firstErr?.message)) {
						meta = await mainBot.newsletterMetadata('INVITE', inviteCode, { fetchViewerMetadata: false })
					} else {
						throw firstErr
					}
				}
				const jid = meta?.id || meta?.jid
				const chName = meta?.thread_metadata?.name?.text || meta?.name || jid
				if (jid && isNewsletterJid(jid)) {
					return { targets: [jid], label: chName, subs }
				}
			}
		} catch (e) {
			return { targets: [], error: `No se pudo resolver el enlace del canal: ${e.message || e}`, subs }
		}
	}

	const fallbackPool = settingsCfg.length ? settingsCfg : adminSubJids
	if (fallbackPool.length) {
		return { targets: [fallbackPool[0]], label: 'Canal Principal (#1)', restArg: targetStr, subs }
	}

	return {
		targets: [],
		error: 'NO_ADMIN_CHANNELS',
		subs,
		settingsCfg,
		allfakeCfg
	}
}

async function verifyTargetPermissions(mainBot, targets, subsState) {
	const infos = []
	for (const jid of targets) {
		const info = await getChannelRoleInfo(mainBot, jid, subsState)
		infos.push(info)
	}
	const allowed = infos.filter((i) => i.isAdmin === true || i.definitive === false).map((i) => i.jid)
	const denied = infos.filter((i) => i.definitive === true && i.isAdmin === false)
	return { infos, allowed, denied }
}

function formatDeniedMessage({ botPhone, denied, subs, usedPrefix, command }) {
	const adminSubs = (subs?.list || []).filter((c) => isAdminRole(c.role))
	let msg = `✧ ─── ୨୧ ─── ✧\n` +
		`🚫 *EL BOT NO ES ADMIN EN EL CANAL*\n` +
		`🤖 *Bot Principal:* \`${botPhone}\`\n\n`

	denied.forEach((d) => {
		const chLabel = d.name ? `*${d.name}* (\`${d.jid}\`)` : `\`${d.jid}\``
		msg += `❌ ${chLabel}\n   ↳ ${formatRoleLabel(d)}\n`
	})

	if (adminSubs.length) {
		msg += `\n✅ *Canales donde \`${botPhone}\` sí es Admin:*\n`
		adminSubs.slice(0, 5).forEach((c, idx) => {
			msg += `  ${idx + 1}. *${c.name}* (\`${c.id}\`) — *${normalizeRole(c.role)}*\n`
		})
	} else {
		msg += `\n> 💡 _Agrega el número \`${botPhone}\` como administrador del canal en WhatsApp o especifica un enlace donde sí sea admin:_\n` +
			`> \`${usedPrefix}${command} https://whatsapp.com/channel/TU_ENLACE\`\n`
	}

	msg += `✧ ─── ୨୧ ─── ✧`
	return msg
}

function formatNoAdminChannelsHelp({ mainBot, resolved, usedPrefix, command }) {
	const botPhone = getBotPhoneLabel(mainBot)
	const subsList = resolved?.subs?.list || []
	const allfake = resolved?.allfakeCfg || []
	const nameMap = getAllfakeNameMap()

	let msg = `✧ ─── ୨୧ ─── ✧\n` +
		`🚫 *SIN CANALES CON PERMISOS DE ADMIN*\n` +
		`🤖 *Bot Principal:* \`${botPhone}\`\n\n` +
		`• \`settings.js\` (\`global.canalesJid\`): *Vacío*\n` +
		`• Canales detectados como Admin/Owner: *0*\n`

	if (subsList.length) {
		msg += `\n📡 *Canales que sigue el bot (sin permiso para publicar):*\n`
		subsList.slice(0, 5).forEach((c, i) => {
			msg += `  ${i + 1}. *${c.name}* (\`${c.id}\`) — *${normalizeRole(c.role) || 'SEGUIDOR'}*\n`
		})
	} else if (allfake.length) {
		msg += `\n⚠️ *Canales de respaldo en \`main-allfake.js\` (no son admin):*\n`
		allfake.slice(0, 4).forEach((jid, i) => {
			const n = nameMap.get(jid)
			msg += `  ${i + 1}. ${n ? `*${n}* ` : ''}\`${jid}\`\n`
		})
	}

	msg += `\n╭─「 *CÓMO USARLO* 」\n` +
		`│ 1. Haz al bot \`${botPhone}\` *Admin* en tu canal.\n` +
		`│ 2. O envía directo indicando el enlace:\n` +
		`│    \`${usedPrefix}${command} https://whatsapp.com/channel/TU_ENLACE\`\n` +
		`│ 3. O agrega el JID en \`settings.js\` → \`global.canalesJid\`\n` +
		`│ 4. Verifica permisos con \`${usedPrefix}${command} check\`\n` +
		`╰───────────────\n` +
		`✧ ─── ୨୧ ─── ✧`
	return msg
}

async function publishAudioStickerToChannel(mainBot, jid, stickerBuffer, isAnimated, audioMsg, subsState = null) {
	try {
		await sendCombinedAudioSticker(mainBot, jid, stickerBuffer, isAnimated, audioMsg)
		return { ok: true, jid }
	} catch (err) {
		const msg = err?.message || String(err)
		let friendly = msg
		if (isAuthDeniedMessage(msg)) {
			const info = await getChannelRoleInfo(mainBot, jid, subsState)
			console.error('[AUDIOSTICKER CANAL AUTH]', { jid, ...info, rawError: msg })
			const channelLabel = info.name ? ` (*${info.name}*)` : ''
			const ackTag = msg.includes('401') ? 'ACK 401' : msg.includes('403') ? 'ACK 403' : 'Sin permisos'
			friendly = `Sin permisos (${ackTag}) — El bot ${info.botPhone} en el canal${channelLabel}: *${formatRoleLabel(info)}*`
		} else if (isNotFoundMessage(msg)) {
			friendly = 'Canal no encontrado (JID incorrecto o bot no suscrito)'
		} else if (msg.includes('rate-overlimit') || msg.includes('429')) {
			friendly = 'Límite de tasa alcanzado. Espera un momento antes de publicar nuevamente.'
		}
		return { ok: false, jid, error: friendly }
	}
}

async function publishBatchToChannels({ mainBot, targets, stickerBuffer, isAnimated, audioMsg, subsState = null }) {
	const results = []
	for (const jid of targets) {
		const res = await publishAudioStickerToChannel(mainBot, jid, stickerBuffer, isAnimated, audioMsg, subsState)
		results.push(res)
		if (targets.length > 1) {
			await new Promise((r) => setTimeout(r, 1500))
		}
	}
	return results
}

function formatPublishReport(totalTargets, results, skippedNonAdmin = []) {
	const exitosos = results.filter((r) => r.ok)
	const fallidos = results.filter((r) => !r.ok)

	let reporte = `✧ ─── ୨୧ ─── ✧\n` +
		`📢 *STICKER CON AUDIO PUBLICADO EN CANAL*\n\n` +
		`✅ *Exitosos:* ${exitosos.length}/${totalTargets}\n`

	if (exitosos.length) {
		exitosos.forEach((r, i) => {
			reporte += `  ${i + 1}. \`${r.jid}\`\n`
		})
	}

	if (fallidos.length) {
		reporte += `\n❌ *Fallidos:* ${fallidos.length}\n`
		fallidos.forEach((r) => {
			reporte += `  • \`${r.jid}\`\n    ↳ ${r.error}\n`
		})
	}

	if (skippedNonAdmin.length) {
		reporte += `\n⏭️ *Omitidos (bot no es admin):* ${skippedNonAdmin.length}\n`
		skippedNonAdmin.forEach((d) => {
			const label = d.name ? `*${d.name}* (\`${d.jid}\`)` : `\`${d.jid}\``
			reporte += `  • ${label} — ${formatRoleLabel(d)}\n`
		})
	}

	reporte += `✧ ─── ୨୧ ─── ✧`
	return { reporte, hasSuccess: exitosos.length > 0 }
}

function getSessionKey(m) {
	return `${m.chat}:${m.sender}`
}

function clearUserSession(key) {
	const existing = sessions.get(key)
	if (existing?.timer) clearTimeout(existing.timer)
	sessions.delete(key)
}

function startChannelSession({ m, client, send, stickerBuffer, isAnimated, packname, author, targets, skippedNonAdmin = [], label, subsState, usedPrefix, command }) {
	const key = getSessionKey(m)
	clearUserSession(key)

	const timer = setTimeout(() => {
		if (sessions.has(key)) {
			sessions.delete(key)
			if (client?.sendMessage) {
				client.sendMessage(m.chat, {
					text: `⏰ *SESIÓN DE STICKER CON AUDIO PARA CANAL EXPIRADA*\n> _El tiempo de espera de ${SESSION_SECONDS} segundos ha terminado._`
				}, { quoted: m }).catch(() => {})
			}
		}
	}, SESSION_SECONDS * 1000)

	sessions.set(key, {
		stickerBuffer,
		isAnimated,
		packname,
		author,
		targets,
		skippedNonAdmin,
		subsState,
		label,
		expiresAt: Date.now() + SESSION_SECONDS * 1000,
		processing: false,
		timer
	})

	let omitNote = ''
	if (skippedNonAdmin.length) {
		omitNote = `\n⚠️ *Omitidos (sin admin):* ${skippedNonAdmin.map((d) => `\`${d.jid}\``).join(', ')}\n`
	}

	return send(
		`✧ ─── ୨୧ ─── ✧\n` +
		`📢 *SESIÓN DE STICKER CON AUDIO PARA CANAL* 📢\n` +
		`> _Tu sticker ha sido preparado. Ahora envía el audio para publicarlo en el canal._\n\n` +
		`╭─「 *CONFIGURACIÓN* 」\n` +
		`│ ◦ *Canal(es)* : *${label}* (${targets.length})\n` +
		`│ ◦ *Pack* : *${packname}*\n` +
		`│ ◦ *Autor* : *${author}*\n` +
		`│ ◦ *Tipo* : \`${isAnimated ? 'Sticker Animado (GIF HD)' : 'Sticker Estático (HD)'}\`\n` +
		`│ ◦ *Duración Máx Audio* : \`${MAX_AUDIO_DURATION}s\`\n` +
		`│ ◦ *Tiempo de espera* : \`${SESSION_SECONDS}s\`\n` +
		`╰───────────────\n` +
		omitNote + `\n` +
		`╭─「 *SIGUIENTE PASO* 」\n` +
		`│ 1. Envía un *Audio / Nota de voz / Video* a este chat.\n` +
		`│ 2. O *responde a un audio existente* con \`${usedPrefix}${command}\`\n` +
		`│ 3. Escribe \`${usedPrefix}${command} cancelar\` para anular la sesión.\n` +
		`╰───────────────\n` +
		`✧ ─── ୨୧ ─── ✧`
	)
}

async function consumeSessionWithAudioForChannel(m, client, send, react, session, audioNode, audioInfo) {
	session.processing = true
	const key = getSessionKey(m)
	const mainBot = global.conn || client
	attachNewsletterHelpers(mainBot)

	try {
		await react('🕒')
		await send(`⏳ Procesando audio y publicando en el canal (*${session.label}*)...`)

		const audioBuf = await downloadBuffer(audioNode, audioInfo, client)
		if (!audioBuf || !audioBuf.length) {
			throw new Error('No se pudo descargar el archivo de audio recibido.')
		}

		const ext = /ogg|opus/i.test(audioInfo.mime)
			? 'ogg'
			: /mp4|m4a|aac/i.test(audioInfo.mime)
				? 'm4a'
				: 'mp3'

		const audioMsg = await buildAudioMessageFromBuffer(mainBot, audioBuf, ext, audioInfo.seconds, { jid: session.targets[0] })
		const results = await publishBatchToChannels({
			mainBot,
			targets: session.targets,
			stickerBuffer: session.stickerBuffer,
			isAnimated: session.isAnimated,
			audioMsg,
			subsState: session.subsState
		})

		clearUserSession(key)
		const { reporte, hasSuccess } = formatPublishReport(session.targets.length, results, session.skippedNonAdmin)
		await react(hasSuccess ? '✅' : '❌')
		return send(reporte)
	} catch (e) {
		console.error('[AUDIOSTICKER CANAL ERROR]', e)
		clearUserSession(key)
		await react('❌')
		return send(`❌ Error al publicar sticker con audio en canal: ${e?.message || String(e)}`)
	}
}

const handler = async (m, { conn, args = [], text = '', usedPrefix, command }) => {
	await ensurePatched()

	// Deduplicación para evitar respuestas simultáneas de subbots en grupos
	const dedupeKey = `ascanal:${m.chat}:${m.id}`
	if (!globalThis.__ascanalDedupe) globalThis.__ascanalDedupe = new Set()
	if (globalThis.__ascanalDedupe.has(dedupeKey)) return
	globalThis.__ascanalDedupe.add(dedupeKey)
	setTimeout(() => globalThis.__ascanalDedupe?.delete(dedupeKey), 6000)

	const mainBot = global.conn || conn
	attachNewsletterHelpers(mainBot)
	const send = (txt) => conn.sendMessage(m.chat, { text: txt }, { quoted: m })
	const react = async (emoji) => {
		if (conn?.sendMessage) {
			await conn.sendMessage(m.chat, { react: { text: emoji, key: m.key } }).catch(() => {})
		}
	}

	const key = getSessionKey(m)

	if (/^(cancelar|cancel)$/i.test(args[0])) {
		if (sessions.has(key)) {
			clearUserSession(key)
			await react('✅')
			return send('✅ *Sesión de Sticker para canal cancelada con éxito.*')
		}
		return send('❍ No tienes ninguna sesión de sticker activa.')
	}

	if (/^(check|info|diagnostico|rol|estado)$/i.test(args[0])) {
		const checkTarget = args[1] || ''
		const subsState = await fetchSubscribedState(mainBot)
		const botPhone = getBotPhoneLabel(mainBot)
		const settingsCfg = getSettingsChannels()
		const allfakeCfg = getAllfakeChannels()

		if (checkTarget) {
			const singleRes = await resolveTargetChannels(mainBot, checkTarget, subsState)
			if (singleRes.error) {
				return send(`❌ ${singleRes.error === 'NO_ADMIN_CHANNELS' ? 'No se encontraron canales con permisos de administrador.' : singleRes.error}`)
			}
			let diag = `✧ ─── ୨୧ ─── ✧\n` +
				`🔍 *VERIFICACIÓN DE CANAL (.ascanal check)*\n` +
				`🤖 *Bot Principal:* \`${botPhone}\`\n\n`
			for (const jid of singleRes.targets) {
				const info = await getChannelRoleInfo(mainBot, jid, subsState)
				diag += `${info.isAdmin ? '✅' : '❌'} *${info.name || 'Canal'}*\n` +
					`   • JID: \`${jid}\`\n` +
					`   • Estado: *${formatRoleLabel(info)}*\n`
			}
			diag += `✧ ─── ୨୧ ─── ✧`
			return send(diag)
		}

		let diag = `✧ ─── ୨୧ ─── ✧\n` +
			`🔍 *DIAGNÓSTICO DE CANALES (.ascanal)*\n` +
			`🤖 *Bot Principal:* \`${botPhone}\`\n` +
			`⚙️ *settings.js (global.canalesJid):* ${settingsCfg.length ? `${settingsCfg.length} configurado(s)` : '⚠️ Vacío'}\n` +
			`📡 *Canales detectados en cuenta:* ${subsState.ok ? subsState.list.length : `⚠️ Error (${subsState.error})`}\n\n`

		const inspected = new Set()
		const orderedChecks = [
			...settingsCfg,
			...subsState.list.map((c) => c.id || c.jid).filter(isNewsletterJid),
			...allfakeCfg
		]

		for (const jid of orderedChecks) {
			if (inspected.has(jid)) continue
			inspected.add(jid)
			const info = await getChannelRoleInfo(mainBot, jid, subsState)
			const origin = settingsCfg.includes(jid)
				? 'settings.js'
				: subsState.list.some((c) => (c.id || c.jid) === jid)
					? 'cuenta WhatsApp'
					: 'main-allfake.js (solo citas)'
			diag += `${info.isAdmin ? '✅' : '❌'} *${info.name || 'Canal'}* _[${origin}]_\n` +
				`   • JID: \`${jid}\`\n` +
				`   • Estado: *${formatRoleLabel(info)}*\n`
		}

		if (!inspected.size) {
			diag += `❍ No hay canales configurados ni suscritos en \`${botPhone}\`.\n`
		}

		diag += `\n> 💡 _Uso directo con enlace:_\n> \`${usedPrefix}${command} https://whatsapp.com/channel/TU_ENLACE\`\n✧ ─── ୨୧ ─── ✧`
		return send(diag)
	}

	let targetArg = ''
	let customText = ''

	const firstWord = (args[0] || '').toLowerCase()
	if (
		firstWord === 'all' ||
		firstWord === 'todos' ||
		firstWord.startsWith('#') ||
		firstWord.endsWith('@newsletter') ||
		firstWord.includes('whatsapp.com/channel/')
	) {
		targetArg = args[0]
		customText = args.slice(1).join(' ').trim()
	} else {
		customText = text.trim()
	}

	const subsState = await fetchSubscribedState(mainBot)
	const resolved = await resolveTargetChannels(mainBot, targetArg, subsState)
	if (resolved.error) {
		if (resolved.error === 'NO_ADMIN_CHANNELS') {
			await react('❌')
			return send(formatNoAdminChannelsHelp({ mainBot, resolved, usedPrefix, command }))
		}
		await react('❌')
		return send(`❌ ${resolved.error}`)
	}

	const permCheck = await verifyTargetPermissions(mainBot, resolved.targets, subsState)
	if (!permCheck.allowed.length && permCheck.denied.length) {
		await react('❌')
		return send(formatDeniedMessage({
			botPhone: getBotPhoneLabel(mainBot),
			denied: permCheck.denied,
			subs: subsState,
			usedPrefix,
			command
		}))
	}

	const targets = permCheck.allowed.length ? permCheck.allowed : resolved.targets
	const skippedNonAdmin = permCheck.denied
	const targetLabel = resolved.label

	let packAuthorStr = customText || resolved.restArg || ''
	let packname = global.packname || 'Ikai-Bot Channel'
	let author = global.author || 'Liu'

	if (packAuthorStr.includes('|')) {
		const parts = packAuthorStr.split('|').map((s) => s.trim())
		if (parts[0]) packname = parts[0]
		if (parts[1]) author = parts[1]
	} else if (packAuthorStr.trim()) {
		packname = packAuthorStr.trim()
	}

	const rawQuotedMsg = m.msg?.contextInfo?.quotedMessage || m.message?.extendedTextMessage?.contextInfo?.quotedMessage
	const quoted = m.quoted
	const ownInfo = detectMediaInfo(m)
	const quotedInfo = detectMediaInfo(quoted, rawQuotedMsg)

	const hasOwnVisual = ownInfo.kind === 'video' || ownInfo.kind === 'image' || ownInfo.kind === 'webp'
	const hasQuotedVisual = quotedInfo.kind === 'video' || quotedInfo.kind === 'image' || quotedInfo.kind === 'webp'
	const hasOwnAudio = ownInfo.kind === 'audio'
	const hasQuotedAudio = quotedInfo.kind === 'audio'

	const isAudioQuotedFromSticker = !hasOwnVisual && !hasQuotedVisual && hasQuotedAudio

	if (isAudioQuotedFromSticker) {
		const session = sessions.get(key)
		if (session) {
			return await consumeSessionWithAudioForChannel(m, conn, send, react, session, quoted, quotedInfo)
		}
	}

	if (!hasOwnVisual && !hasQuotedVisual) {
		const subList = subsState.list || []
		let msg = `✧ ─── ୨୧ ─── ✧\n` +
			`📢 *STICKERS CON AUDIO PARA CANALES*\n\n` +
			`🤖 *Bot Principal:* \`${getBotPhoneLabel(mainBot)}\`\n` +
			`*Destino actual:* ${targetLabel} (${targets.length})\n` +
			`*Canales listos:* ${targets.map((t) => `\`${t}\``).join(', ')}\n\n` +
			`╭─「 *CÓMO PUBLICAR* 」\n` +
			`│ 1. *Sticker con audio o Video:*\n` +
			`│    Envía o responde al media con \`${usedPrefix}${command}\` (animación ≤ ${MAX_ANIM_DURATION}s, audio ≤ ${MAX_AUDIO_DURATION}s)\n` +
			`│ 2. *Imagen + Audio citado:*\n` +
			`│    Envía una foto citando un audio (o viceversa) con \`${usedPrefix}${command}\`\n` +
			`│ 3. *Modo Sesión Guiada:*\n` +
			`│    Responde a una foto/sticker con \`${usedPrefix}${command}\` y luego envía el audio.\n` +
			`│ 4. *Verificar admin:* \`${usedPrefix}${command} check\`\n` +
			`╰───────────────\n`

		if (subList.length) {
			msg += `\n*Canales detectados en el bot (${subList.length}):*\n`
			subList.slice(0, 5).forEach((c, idx) => {
				const roleMark = isAdminRole(c.role) ? '✅' : '👁️'
				msg += `${idx + 1}. ${roleMark} *${c.name || 'Canal'}* — *${normalizeRole(c.role) || 'SEGUIDOR'}* (\`${c.id || c.jid}\`)\n`
			})
		}

		msg += `\n> _Nota: Solo se publica en canales donde el bot principal es Admin u Owner._\n✧ ─── ୨୧ ─── ✧`
		return send(msg)
	}

	try {
		await react('🕒')

		const visualNode = hasOwnVisual ? m : quoted
		const visualInfo = hasOwnVisual ? ownInfo : quotedInfo
		const isVideo = visualInfo.kind === 'video'
		const videoSeconds = visualInfo.seconds || 0

		if (isVideo && videoSeconds > MAX_AUDIO_DURATION) {
			await react('❌')
			return send(`⚠️ El video dura *${Math.round(videoSeconds)}s* y supera el máximo de *${MAX_AUDIO_DURATION} segundos* (animación hasta ${MAX_ANIM_DURATION}s).`)
		}

		const visualData = await downloadBuffer(visualNode, visualInfo, conn)
		if (!visualData || !visualData.length) {
			throw new Error('No se pudo descargar la imagen o el video.')
		}

		const stickerBuffer = await buildStickerWithExif(visualData, visualInfo.kind, packname, author, videoSeconds)
		const isAnimated = isVideo || isWebpAnimated(stickerBuffer)

		const targetEmbeddedAudio = visualInfo.embeddedAudio || visualNode?.audioMessage || visualNode?.msg?.audioMessage || quoted?.audioMessage || null

		if ((visualInfo.hasAudio && targetEmbeddedAudio) || targetEmbeddedAudio) {
			await send(`⏳ Sticker con audio detectado. Publicando en el canal (*${targetLabel}*)...`)
			const audioBuf = await downloadBuffer(
				visualNode,
				{ mediaObj: targetEmbeddedAudio, dlType: 'audio', mime: targetEmbeddedAudio.mimetype || 'audio/ogg', embeddedAudio: true },
				conn
			)
			if (!audioBuf || !audioBuf.length) throw new Error('No se pudo extraer el audio del sticker.')
			const ext = /ogg|opus/i.test(targetEmbeddedAudio.mimetype) ? 'ogg' : 'mp3'
			const audioMsg = await buildAudioMessageFromBuffer(mainBot, audioBuf, ext, targetEmbeddedAudio.seconds || 5, { jid: targets[0] })

			const results = await publishBatchToChannels({ mainBot, targets, stickerBuffer, isAnimated, audioMsg, subsState })
			clearUserSession(key)
			const { reporte, hasSuccess } = formatPublishReport(targets.length, results, skippedNonAdmin)
			await react(hasSuccess ? '✅' : '❌')
			return send(reporte)
		}

		if ((hasOwnVisual && hasQuotedAudio) || (hasOwnAudio && hasQuotedVisual)) {
			await send(`⏳ Procesando y publicando en el canal (*${targetLabel}*)...`)
			const audioSrcNode = hasOwnAudio ? m : quoted
			const audioSrcInfo = hasOwnAudio ? ownInfo : quotedInfo
			const audioBuf = await downloadBuffer(audioSrcNode, audioSrcInfo, conn)
			if (!audioBuf || !audioBuf.length) throw new Error('No se pudo descargar el audio citado.')
			const ext = /ogg|opus/i.test(audioSrcInfo.mime) ? 'ogg' : /mp4|m4a|aac/i.test(audioSrcInfo.mime) ? 'm4a' : 'mp3'
			const audioMsg = await buildAudioMessageFromBuffer(mainBot, audioBuf, ext, audioSrcInfo.seconds, { jid: targets[0] })

			const results = await publishBatchToChannels({ mainBot, targets, stickerBuffer, isAnimated, audioMsg, subsState })
			clearUserSession(key)
			const { reporte, hasSuccess } = formatPublishReport(targets.length, results, skippedNonAdmin)
			await react(hasSuccess ? '✅' : '❌')
			return send(reporte)
		}

		if (isVideo) {
			try {
				await send(`⏳ Extrayendo audio y publicando en el canal (*${targetLabel}*)...`)
				const audioMsg = await buildAudioMessageFromBuffer(mainBot, visualData, 'mp4', videoSeconds, { jid: targets[0] })

				const results = await publishBatchToChannels({ mainBot, targets, stickerBuffer, isAnimated: true, audioMsg, subsState })
				clearUserSession(key)
				const { reporte, hasSuccess } = formatPublishReport(targets.length, results, skippedNonAdmin)
				await react(hasSuccess ? '✅' : '❌')
				return send(reporte)
			} catch (vidErr) {
				console.error('[VIDEO AUDIO EXTRACT FAILED, FALLBACK TO SESSION]', vidErr)
				await react('⏳')
				return await startChannelSession({
					m,
					client: conn,
					send,
					stickerBuffer,
					isAnimated: true,
					packname,
					author,
					targets,
					skippedNonAdmin,
					label: targetLabel,
					subsState,
					usedPrefix,
					command
				})
			}
		}

		return await startChannelSession({
			m,
			client: conn,
			send,
			stickerBuffer,
			isAnimated,
			packname,
			author,
			targets,
			skippedNonAdmin,
			label: targetLabel,
			subsState,
			usedPrefix,
			command
		})
	} catch (e) {
		console.error('[AUDIOSTICKER CANAL ERROR]', e)
		await react('❌')
		await send(`❌ Error al procesar el sticker con audio para canal: ${e?.message || String(e)}`)
	}
}

handler.before = async (m, extra = {}) => {
	if (!m || m.fromMe) return false
	const key = getSessionKey(m)
	const session = sessions.get(key)
	if (!session || session.processing) return false

	if (Date.now() > session.expiresAt) {
		clearUserSession(key)
		return false
	}

	const bodyText = String(m.text || m.body || '').trim()
	if (/^[./#!]?(ascanal|astickercanal|canalas|canalsticker|cas|aschannel)\b/i.test(bodyText)) {
		return false
	}

	const rawQuotedMsg = m.msg?.contextInfo?.quotedMessage || m.message?.extendedTextMessage?.contextInfo?.quotedMessage
	const ownInfo = detectMediaInfo(m)
	const quoted = m.quoted
	const quotedInfo = detectMediaInfo(quoted, rawQuotedMsg)

	const isDirectAudio = ownInfo.kind === 'audio'
	const isReplyToAudio = !bodyText && quotedInfo.kind === 'audio'
	const isOwnAudioSticker = ownInfo.kind === 'webp' && ownInfo.hasAudio
	const isQuotedAudioSticker = !bodyText && quotedInfo.kind === 'webp' && quotedInfo.hasAudio

	if (!isDirectAudio && !isReplyToAudio && !isOwnAudioSticker && !isQuotedAudioSticker) return false

	const dedupeBeforeKey = `ascanal-before:${m.chat}:${m.id}`
	if (!globalThis.__ascanalBeforeDedupe) globalThis.__ascanalBeforeDedupe = new Set()
	if (globalThis.__ascanalBeforeDedupe.has(dedupeBeforeKey)) return false
	globalThis.__ascanalBeforeDedupe.add(dedupeBeforeKey)
	setTimeout(() => globalThis.__ascanalBeforeDedupe?.delete(dedupeBeforeKey), 6000)

	session.processing = true

	const client = extra.sock || extra.conn || m.conn || global.conn || global.sock
	const send = extra.reply || ((t) => client.sendMessage(m.chat, { text: t }, { quoted: m }))
	const react = async (emoji) => {
		if (client?.sendMessage) {
			await client.sendMessage(m.chat, { react: { text: emoji, key: m.key } }).catch(() => {})
		}
	}

	const targetNode = isDirectAudio || isOwnAudioSticker ? m : quoted
	const targetInfo = isDirectAudio || isOwnAudioSticker ? ownInfo : quotedInfo

	if (isOwnAudioSticker) {
		try {
			const newStickerBuf = await downloadBuffer(m, ownInfo, client)
			if (newStickerBuf && newStickerBuf.length) {
				session.stickerBuffer = newStickerBuf
				session.isAnimated = ownInfo.isAnimated
			}
		} catch (_) {}
	}

	const audioMediaObj = (isOwnAudioSticker || isQuotedAudioSticker)
		? targetInfo.embeddedAudio
		: targetInfo.mediaObj

	await consumeSessionWithAudioForChannel(m, client, send, react, session, targetNode, {
		...targetInfo,
		mediaObj: audioMediaObj,
		dlType: 'audio'
	})
	return true
}

handler.command = ['ascanal', 'astickercanal', 'canalas', 'canalsticker', 'cas', 'aschannel']
handler.tags = ['stickers', 'owner']
handler.help = ['ascanal [destino] [pack|autor]']
handler.desc = 'Publica stickers HD con audio (estáticos o animados hasta 35s) en canales de WhatsApp'
handler.owner = true
handler.register = false

export default handler
