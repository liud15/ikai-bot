/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║                          grupo-setlabel.js                               ║
 * ║  Cambia o elimina la etiqueta/insignia de miembro del bot en un grupo    ║
 * ║  o en todos los grupos donde ESTE bot sea administrador (`all` / `--all`) ║
 * ║  (ProtocolMessage type 30: GROUP_MEMBER_LABEL_CHANGE + showAdminBadge)   ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */

import { getSubbotIdentity } from '../../lib/bot-context.js'
import { extractParticipantIds, jidDigits, stripDevice } from '../../lib/group-routing.js'

const MAX_LABEL_LEN = 30
const MAX_ALL_BATCH = 60
const ALL_MODE_COOLDOWN_MS = 180_000 // 3 minutos entre sincronizaciones masivas por bot
const ALL_STEP_DELAY_MS = 1800
const ALL_STEP_JITTER_MS = 800
const GROUP_FETCH_TIMEOUT_MS = 15_000

const DELETE_KEYWORDS = new Set(['off', 'quitar', 'borrar', 'eliminar', 'reset', 'clear', 'ninguno', 'none'])
const HIDE_BADGE_FLAGS = new Set(['--nobadge', '-nobadge', '--noadmin', '-noadmin', '--sinadmin', '-sinadmin', '--hidebadge'])
const SHOW_BADGE_FLAGS = new Set(['--badge', '-badge', '--admin', '-admin', '--showbadge'])
const ALL_FLAGS = new Set(['--all', '-all', '--todos', '-todos'])
const FORCE_FLAGS = new Set(['--force', '-force', '--forzar', '-forzar'])
const TRAILING_ALL_KEYWORDS = new Set(['all', 'todos'])

// WhatsApp exige texto plano (letras Unicode, números, espacios y puntuación simple),
// rechazando emojis, arrobas, barras y enlaces en las etiquetas de grupo.
const ALLOWED_LABEL_REGEX = /^[\p{L}\p{M}\p{N}\s.,_:'"!()-]+$/u
const EMOJI_OR_SYMBOL_REGEX = /[\p{Extended_Pictographic}✓✔☑✅❌]/u
const FORBIDDEN_TOKEN_REGEX = /(https?:\/\/|www\.|[@/\\])/i

const activeAllJobs = new Set()
const allModeCooldowns = new Map()
const appliedLabelCache = new Map() // `${botKey}:${groupJid}` -> `${label}|${badge ? 1 : 0}`

let cachedBailPromise = null
async function getBaileysProto() {
    if (!cachedBailPromise) {
        cachedBailPromise = import('baileys')
            .then((mod) => ({ ...mod, ...(mod.default || {}) })?.proto || null)
            .catch(() => null)
    }
    return cachedBailPromise
}

function sleep(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms))
}

function formatMsShort(ms) {
    const sec = Math.max(1, Math.ceil(ms / 1000))
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return m > 0 ? `${m}m ${s}s` : `${s}s`
}

function isSocketConnected(conn) {
    if (!conn || conn._isClosed || conn._disconnected) return false
    const ready = conn?.ws?.socket?.readyState ?? conn?.ws?.readyState
    // Si el mock en tests no define ws, considerarlo activo; en Baileys real exigir OPEN (1)
    if (ready !== undefined && ready !== 1) return false
    return Boolean(conn.user)
}

/**
 * Parsea texto del usuario, flags de insignia (`--nobadge`), alcance (`all` / `--all`),
 * `--force` e intención de borrado (`off`).
 */
export function parseMemberLabelInput(rawText = '') {
    const tokens = String(rawText || '').trim().split(/\s+/).filter(Boolean)
    let showAdminBadge = true
    let isAll = false
    let force = false
    const cleanTokens = []

    for (const token of tokens) {
        const lower = token.toLowerCase()
        if (HIDE_BADGE_FLAGS.has(lower)) {
            showAdminBadge = false
            continue
        }
        if (SHOW_BADGE_FLAGS.has(lower)) {
            showAdminBadge = true
            continue
        }
        if (ALL_FLAGS.has(lower)) {
            isAll = true
            continue
        }
        if (FORCE_FLAGS.has(lower)) {
            force = true
            continue
        }
        cleanTokens.push(token)
    }

    // Soportar ".setlabel Liu all" o ".setlabel all" (sin etiqueta todavía)
    if (!isAll && cleanTokens.length > 0) {
        const lastLower = cleanTokens[cleanTokens.length - 1].toLowerCase()
        if (TRAILING_ALL_KEYWORDS.has(lastLower)) {
            cleanTokens.pop()
            isAll = true
        }
    }

    const label = cleanTokens.join(' ').replace(/\s+/g, ' ').trim()
    const isDelete = Boolean(label) && DELETE_KEYWORDS.has(label.toLowerCase())

    return {
        label: isDelete ? '' : label,
        isDelete,
        showAdminBadge: isDelete ? false : showAdminBadge,
        isAll,
        force
    }
}

/**
 * Valida reglas de WhatsApp para MemberLabel (longitud <= 30 y sin emojis/enlaces/símbolos).
 */
export function validateMemberLabel(label = '') {
    const clean = String(label || '').trim()
    if (!clean) {
        return { ok: false, reason: 'empty' }
    }
    if (Array.from(clean).length > MAX_LABEL_LEN) {
        return { ok: false, reason: 'length' }
    }
    if (FORBIDDEN_TOKEN_REGEX.test(clean) || EMOJI_OR_SYMBOL_REGEX.test(clean) || !ALLOWED_LABEL_REGEX.test(clean)) {
        return { ok: false, reason: 'chars' }
    }
    return { ok: true, label: clean }
}

/**
 * Construye el ProtocolMessage GROUP_MEMBER_LABEL_CHANGE (type 30) con showAdminBadge
 * y los additionalNodes requeridos por WhatsApp (<meta appdata="member_tag"/>).
 */
export async function buildMemberLabelProtocol(
    label = '',
    { showAdminBadge = true, isDelete = false, timestamp } = {}
) {
    const proto = await getBaileysProto()
    const msgType = proto?.Message?.ProtocolMessage?.Type?.GROUP_MEMBER_LABEL_CHANGE ?? 30
    const labelTs = Number.isFinite(timestamp) ? Math.floor(timestamp) : Math.floor(Date.now() / 1000)

    const rawPayload = {
        protocolMessage: {
            type: msgType,
            memberLabel: {
                label: isDelete ? '' : Array.from(String(label || '')).slice(0, MAX_LABEL_LEN).join(''),
                labelTimestamp: labelTs,
                showAdminBadge: isDelete ? false : Boolean(showAdminBadge)
            }
        }
    }

    const message = typeof proto?.Message?.fromObject === 'function'
        ? proto.Message.fromObject(rawPayload)
        : rawPayload

    const additionalNodes = [{
        tag: 'meta',
        attrs: {
            tag_reason: isDelete ? 'user_delete' : 'user_update',
            appdata: 'member_tag'
        },
        content: undefined
    }]

    return { message, rawPayload, additionalNodes }
}

async function dispatchMemberLabel(conn, chatJid, label, opts) {
    const { message, additionalNodes } = await buildMemberLabelProtocol(label, opts)

    // Baileys 7.1.1: updateMemberLabel() omite showAdminBadge y sendMessage() rechaza protocolMessage crudo;
    // relayMessage() envía el Protobuf completo junto al nodo <meta appdata="member_tag"/>.
    if (typeof conn?.relayMessage === 'function') {
        return conn.relayMessage(chatJid, message, { additionalNodes })
    }
    if (typeof conn?.sendMessage === 'function') {
        return conn.sendMessage(chatJid, message, { additionalNodes })
    }
    throw new Error('Socket sin método relayMessage disponible')
}

async function resolveSenderDigits(conn, m) {
    const senderRaw = m.sender || ''
    const senderClean = stripDevice(senderRaw)
    let senderNum = senderClean.endsWith('@lid') ? '' : jidDigits(senderClean)

    if (senderClean.endsWith('@lid')) {
        const lidKey = senderClean.split('@')[0]
        const mapped = global.db?.data?.lidmap?.[senderClean] || global.db?.data?.lidmap?.[lidKey]
        if (mapped) {
            senderNum = jidDigits(mapped)
        } else if (conn?.signalRepository?.lidMapping?.getPNForLID) {
            try {
                const pn = await conn.signalRepository.lidMapping.getPNForLID(senderClean)
                if (pn) senderNum = jidDigits(pn)
            } catch {}
        }
    }

    return { senderClean, senderNum }
}

/**
 * Reúne todos los identificadores PN y LID conocidos para THIS socket (`conn`).
 */
export async function getSocketIdentityKeys(conn) {
    const rawIds = [
        conn?.user?.id,
        conn?.user?.jid,
        conn?.user?.lid,
        conn?.authState?.creds?.me?.id,
        conn?.authState?.creds?.me?.lid,
        conn?._sessionJid,
        conn?._sessionLid,
        conn?._sessionPhone ? `${conn._sessionPhone}@s.whatsapp.net` : ''
    ].filter(Boolean)

    const exactIds = new Set()
    const pnDigits = new Set()
    const lidUsers = new Set()

    const addId = (val) => {
        const clean = stripDevice(val)
        if (!clean) return
        exactIds.add(clean)
        const d = jidDigits(clean)
        if (clean.endsWith('@lid')) {
            if (d) lidUsers.add(d)
        } else if (d.length >= 7) {
            pnDigits.add(d)
        }
    }

    for (const id of rawIds) addId(id)

    // Si conocemos el PN pero aún no el LID del bot en memoria, consultar caché / signalRepository
    for (const d of [...pnDigits]) {
        const pnJid = `${d}@s.whatsapp.net`
        const cachedLid = global.db?.data?.lidmap?.[pnJid]
        if (cachedLid) addId(cachedLid)
        if (lidUsers.size === 0 && conn?.signalRepository?.lidMapping?.getLIDForPN) {
            try {
                const lid = await conn.signalRepository.lidMapping.getLIDForPN(pnJid)
                if (lid) addId(lid)
            } catch {}
        }
    }

    const identity = getSubbotIdentity(conn)
    if (identity?.botNum) pnDigits.add(identity.botNum)

    return {
        botKey: identity?.botNum || identity?.myJid || [...pnDigits][0] || 'bot',
        exactIds,
        pnDigits,
        lidUsers
    }
}

function isParticipantAdminMatchingBot(participant, botKeys) {
    if (!participant || (participant.admin !== 'admin' && participant.admin !== 'superadmin')) {
        return false
    }
    const candidates = extractParticipantIds(participant)
    for (const raw of candidates) {
        const clean = stripDevice(raw)
        if (!clean) continue
        if (botKeys.exactIds.has(clean)) return true
        const d = jidDigits(clean)
        if (clean.endsWith('@lid')) {
            if (d && botKeys.lidUsers.has(d)) return true
            const mappedPn = global.db?.data?.lidmap?.[clean] || global.db?.data?.lidmap?.[d]
            if (mappedPn && botKeys.pnDigits.has(jidDigits(mappedPn))) return true
        } else if (d && botKeys.pnDigits.has(d)) {
            return true
        }
    }
    return false
}

/**
 * Obtiene los grupos de ESTE socket y filtra únicamente aquellos donde el bot es admin/superadmin.
 */
export async function getAdminGroupsForSocket(conn) {
    const botKeys = await getSocketIdentityKeys(conn)
    let rawGroups = null

    if (typeof conn?.groupFetchAllParticipating === 'function') {
        rawGroups = await Promise.race([
            conn.groupFetchAllParticipating(),
            new Promise((_, reject) =>
                setTimeout(() => reject(new Error('Tiempo de espera agotado obteniendo grupos')), GROUP_FETCH_TIMEOUT_MS)
            )
        ])
    } else if (conn?.chats && typeof conn.chats === 'object') {
        rawGroups = conn.chats
    }

    const entries = rawGroups ? Object.values(rawGroups) : []
    const participatingGroups = entries.filter(
        (g) => g && typeof g.id === 'string' && g.id.endsWith('@g.us') && !g.isCommunity
    )

    const adminGroups = participatingGroups.filter((g) =>
        Array.isArray(g.participants) && g.participants.some((p) => isParticipantAdminMatchingBot(p, botKeys))
    )

    return {
        botKeys,
        totalParticipating: participatingGroups.length,
        adminGroups
    }
}

/**
 * Sincroniza la etiqueta en lote sobre los grupos donde el bot es admin, con pausas anti-ban.
 */
export async function applyMemberLabelToAllAdminGroups({
    conn,
    label,
    showAdminBadge = true,
    isDelete = false,
    force = false,
    delayMs = ALL_STEP_DELAY_MS,
    jitterMs = ALL_STEP_JITTER_MS,
    maxBatch = MAX_ALL_BATCH,
    prefetchedAdminGroups = null,
    prefetchedTotalParticipating = null,
    prefetchedBotKey = null,
    nowFn = () => Date.now(),
    sleepFn = sleep,
} = {}) {
    let botKey = prefetchedBotKey
    let totalParticipating = prefetchedTotalParticipating
    let adminGroups = prefetchedAdminGroups

    if (!Array.isArray(adminGroups) || !botKey) {
        const fetched = await getAdminGroupsForSocket(conn)
        botKey = fetched.botKeys.botKey
        totalParticipating = fetched.totalParticipating
        adminGroups = fetched.adminGroups
    } else if (totalParticipating === null || totalParticipating === undefined) {
        totalParticipating = adminGroups.length
    }
    const signature = `${isDelete ? '' : label}|${showAdminBadge ? 1 : 0}`

    const pending = []
    let skippedSynced = 0

    for (const g of adminGroups) {
        const cacheKey = `${botKey}:${g.id}`
        if (!force && appliedLabelCache.get(cacheKey) === signature) {
            skippedSynced++
            continue
        }
        pending.push(g)
    }

    const truncatedRemaining = Math.max(0, pending.length - maxBatch)
    const queue = pending.slice(0, maxBatch)

    let updated = 0
    let failed = 0
    let stoppedReason = null

    for (let i = 0; i < queue.length; i++) {
        if (!isSocketConnected(conn)) {
            stoppedReason = 'disconnect'
            break
        }

        const grp = queue[i]
        try {
            await dispatchMemberLabel(conn, grp.id, label, {
                showAdminBadge,
                isDelete,
                timestamp: Math.floor(nowFn() / 1000)
            })
            appliedLabelCache.set(`${botKey}:${grp.id}`, signature)
            updated++
        } catch (err) {
            failed++
            const errMsg = String(err?.message || err || '')
            if (/429|rate|over.?limit|too.?many|blocked|throttl/i.test(errMsg)) {
                stoppedReason = 'ratelimit'
                break
            }
        }

        if (i < queue.length - 1 && delayMs > 0) {
            const jitter = jitterMs > 0 ? Math.floor(Math.random() * jitterMs) : 0
            await sleepFn(delayMs + jitter)
        }
    }

    return {
        botKey,
        totalParticipating,
        totalAdminGroups: adminGroups.length,
        queuedCount: queue.length,
        skippedSynced,
        truncatedRemaining,
        updated,
        failed,
        stoppedReason
    }
}

async function checkGroupAdminWithFallback(conn, m, isAdminProp) {
    if (isAdminProp) return true
    try {
        let meta = global.groupMetadataCache?.get(m.chat)
        if (!meta?.participants?.length && typeof conn?.groupMetadata === 'function') {
            meta = await Promise.race([
                conn.groupMetadata(m.chat),
                new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), 5000))
            ]).catch(() => null)
            if (meta) global.groupMetadataCache?.set(m.chat, meta)
        }
        if (!Array.isArray(meta?.participants)) return false

        const { senderClean, senderNum } = await resolveSenderDigits(conn, m)
        return meta.participants.some((p) => {
            if (!p || (p.admin !== 'admin' && p.admin !== 'superadmin')) return false
            return extractParticipantIds(p).some((id) => {
                const clean = stripDevice(id)
                if (senderClean && clean === senderClean) return true
                return Boolean(senderNum && !clean.endsWith('@lid') && jidDigits(clean) === senderNum)
            })
        })
    } catch {
        return false
    }
}

const handler = async (m, { conn, text, usedPrefix = '#', command = 'botlabel', isAdmin, isBotAdmin, isOwner, isROwner }) => {
    const rawInput = String(text || '').trim()
    const cmd = `${usedPrefix}${command}`

    if (!rawInput) {
        return conn.reply(
            m.chat,
            `*₊˚ ✧ ‿︵‿୨ 🏷️ ୧‿︵‿ ✧ ˚₊*\n\n` +
            ` 🏷️ \`\`\`ETIQUETA DE MIEMBRO EN GRUPO\`\`\`\n\n` +
            `> ⊹ *Solo este grupo:* \`${cmd} <texto>\`\n` +
            `>   ▸ Ejemplo: \`${cmd} Therian Bowie\`\n` +
            `> ⊹ *En todos los grupos donde soy admin:*\n` +
            `>   ▸ \`${cmd} <texto> all\` *(ej. \`${cmd} Liu all\`)*\n` +
            `> ⊹ *Sin insignia de Admin:* agrega \`--nobadge\`\n` +
            `>   ▸ Ejemplo: \`${cmd} Staff --nobadge\`\n` +
            `> ⊹ *Quitar etiqueta:* \`${cmd} off\` *(o \`${cmd} off all\`)*\n\n` +
            `> ℹ️ _Máx. ${MAX_LABEL_LEN} caracteres, sin emojis, enlaces ni @._\n\n` +
            `*₊˚ ✧ ‿︵‿୨ 🏷️ ୧‿︵‿ ✧ ˚₊*`,
            m
        )
    }

    const parsed = parseMemberLabelInput(rawInput)

    // Si escribió solo ".setlabel all" sin texto
    if (parsed.isAll && !parsed.label && !parsed.isDelete) {
        return conn.reply(
            m.chat,
            `🏷️ *Uso del modo global (todos tus grupos donde eres admin):*\n` +
            `> ⊹ Aplicar: \`${cmd} <etiqueta> all\` *(ej. \`${cmd} Liu all\`)*\n` +
            `> ⊹ Sin insignia Admin: \`${cmd} <etiqueta> --nobadge all\`\n` +
            `> ⊹ Quitar en todos: \`${cmd} off all\``,
            m
        )
    }

    // Validación de contenido
    if (!parsed.isDelete) {
        const check = validateMemberLabel(parsed.label)
        if (!check.ok) {
            if (check.reason === 'empty') {
                return conn.reply(
                    m.chat,
                    `🎌 Debes indicar el texto de la etiqueta o usar \`${cmd} off\` para quitarla.`,
                    m
                )
            }
            if (check.reason === 'length') {
                return conn.reply(
                    m.chat,
                    `🎌 El texto de la etiqueta es demasiado largo (${Array.from(parsed.label).length}/${MAX_LABEL_LEN}). WhatsApp permite un máximo de ${MAX_LABEL_LEN} caracteres.`,
                    m
                )
            }
            return conn.reply(
                m.chat,
                `🎌 *Caracteres inválidos:*\nWhatsApp no permite emojis, enlaces, @ ni símbolos especiales en las etiquetas de grupo. Usa solo letras, números, espacios y puntuación básica.\n\n> Ejemplo válido: *Bot Moderador*`,
                m
            )
        }
    }

    // Identidad y permisos del solicitante
    const identity = getSubbotIdentity(conn)
    const { senderClean, senderNum } = await resolveSenderDigits(conn, m)

    const ownerList = (global.owner || []).map((o) => {
        const val = Array.isArray(o) ? o[0] : o
        return stripDevice(String(val || '').trim())
    })
    const isGlobalOwner = Boolean(
        isROwner ||
        isOwner ||
        m.fromMe ||
        ownerList.some((o) => {
            if (!o) return false
            const oDigits = jidDigits(o)
            return senderClean === o || (oDigits && senderNum && senderNum === oDigits)
        })
    )
    const isBotHost = Boolean(
        m.fromMe ||
        (senderNum && identity.botNum && senderNum === identity.botNum) ||
        (senderClean && identity.myJid && senderClean === identity.myJid)
    )

    // ── MODO GLOBAL: .setlabel <texto> all (solo en ESTE bot, solo donde sea ADMIN) ──
    if (parsed.isAll) {
        if (!isGlobalOwner && !isBotHost) {
            return conn.reply(
                m.chat,
                `🔒 *Permiso denegado:* el modo \`all\` aplica la etiqueta a todos los grupos de este bot, por lo que solo puede usarlo el dueño del Sub-Bot o el owner principal.`,
                m
            )
        }

        const lockKey = identity.botNum || identity.myJid || 'bot'
        if (activeAllJobs.has(lockKey)) {
            return conn.reply(
                m.chat,
                `⏳ Ya hay una actualización masiva de etiquetas en curso para este bot. Espera a que finalice.`,
                m
            )
        }

        const lastRun = allModeCooldowns.get(lockKey) || 0
        const waitMs = ALL_MODE_COOLDOWN_MS - (Date.now() - lastRun)
        if (waitMs > 0) {
            return conn.reply(
                m.chat,
                `⏳ Por protección anti-ban, espera *${formatMsShort(waitMs)}* antes de ejecutar nuevamente \`${cmd} ... all\` en este bot.`,
                m
            )
        }

        activeAllJobs.add(lockKey)
        try {
            try { await m.react('⏳') } catch {}

            const { botKeys, totalParticipating, adminGroups } = await getAdminGroupsForSocket(conn)
            if (adminGroups.length === 0) {
                try { await m.react('ℹ️') } catch {}
                return conn.reply(
                    m.chat,
                    `ℹ️ Revisé *${totalParticipating}* grupos de este bot, pero actualmente no es administrador en ninguno.`,
                    m
                )
            }

            const sig = `${parsed.isDelete ? '' : parsed.label}|${parsed.showAdminBadge ? 1 : 0}`
            const toSendCount = parsed.force
                ? Math.min(adminGroups.length, MAX_ALL_BATCH)
                : Math.min(adminGroups.filter((g) => appliedLabelCache.get(`${botKeys.botKey}:${g.id}`) !== sig).length, MAX_ALL_BATCH)

            if (toSendCount === 0) {
                try { await m.react('✅') } catch {}
                return conn.reply(
                    m.chat,
                    `✅ Los *${adminGroups.length}* grupos donde este bot es admin ya tienen esta configuración.\n> ℹ️ _Usa \`${cmd} ${parsed.isDelete ? 'off' : parsed.label} all --force\` si quieres reenviarla._`,
                    m
                )
            }

            const estSeconds = Math.max(2, Math.ceil((toSendCount * (ALL_STEP_DELAY_MS + ALL_STEP_JITTER_MS / 2)) / 1000))
            await conn.reply(
                m.chat,
                `⏳ *Sincronizando etiqueta en grupos donde este bot es admin...*\n` +
                `> 🏷️ *Etiqueta:* ${parsed.isDelete ? '_(Eliminar)_' : `"${parsed.label}"`}\n` +
                `> 🛡️ *Insignia Admin:* ${parsed.showAdminBadge ? 'visible' : 'oculta'}\n` +
                `> 📊 *Grupos objetivo:* ${toSendCount} de ${adminGroups.length} donde es admin (${totalParticipating} totales)\n` +
                `> ⏱️ *Tiempo estimado:* ~${estSeconds}s _(con pausas anti-ban)_`,
                m
            )

            const result = await applyMemberLabelToAllAdminGroups({
                conn,
                label: parsed.label,
                showAdminBadge: parsed.showAdminBadge,
                isDelete: parsed.isDelete,
                force: parsed.force,
                prefetchedAdminGroups: adminGroups,
                prefetchedTotalParticipating: totalParticipating,
                prefetchedBotKey: botKeys.botKey
            })

            if (result.updated > 0) {
                allModeCooldowns.set(lockKey, Date.now())
            }

            try { await m.react(result.failed > 0 || result.stoppedReason ? '⚠️' : '✅') } catch {}

            const extraNotes = []
            if (result.truncatedRemaining > 0) {
                extraNotes.push(`> ⚠️ Se aplicó el límite seguro de *${MAX_ALL_BATCH}* grupos por lote (faltan ${result.truncatedRemaining}; vuelve a ejecutar luego para completar).`)
            }
            if (result.stoppedReason === 'ratelimit') {
                extraNotes.push(`> 🛑 Detenido preventivamente por límite de velocidad de WhatsApp.`)
            } else if (result.stoppedReason === 'disconnect') {
                extraNotes.push(`> 🛑 Detenido porque la sesión del bot se desconectó durante el proceso.`)
            }

            return conn.reply(
                m.chat,
                `*₊˚ ✧ ‿︵‿୨ 🏷️ ୧‿︵‿ ✧ ˚₊*\n\n` +
                ` ✅ \`\`\`ETIQUETA SINCRONIZADA (ALL)\`\`\`\n\n` +
                `> ⊹ *Bot:* +${result.botKey}\n` +
                `> ⊹ *Etiqueta:* ${parsed.isDelete ? '_(Eliminada)_' : `"${parsed.label}"`}\n` +
                `> ⊹ *Insignia Admin:* ${parsed.showAdminBadge ? 'visible (`showAdminBadge: true`)' : 'oculta'}\n` +
                `> ⊹ *Grupos actualizados:* ${result.updated}/${result.queuedCount}\n` +
                `> ⊹ *Omitidos (ya iguales):* ${result.skippedSynced}\n` +
                `> ⊹ *Errores:* ${result.failed}\n` +
                `> ⊹ *Total grupos admin / totales:* ${result.totalAdminGroups} / ${result.totalParticipating}\n` +
                (extraNotes.length ? `\n${extraNotes.join('\n')}\n` : '') +
                `\n*₊˚ ✧ ‿︵‿୨ 🏷️ ୧‿︵‿ ✧ ˚₊*`,
                m
            )
        } catch (e) {
            console.error('[grupo-setlabel] Error en modo all:', e)
            try { await m.react('❌') } catch {}
            return conn.reply(m.chat, `❌ No se pudo completar \`${cmd} all\`: ${e?.message || 'Error desconocido'}`, m)
        } finally {
            activeAllJobs.delete(lockKey)
        }
    }

    // ── MODO INDIVIDUAL (un grupo específico) ──
    if (!m.isGroup) {
        return conn.reply(
            m.chat,
            `🎌 En privado solo puedes usar el modo global:\n> ▸ \`${cmd} <etiqueta> all\` *(ej. \`${cmd} Liu all\`)*\n\nPara cambiarlo solo en un grupo, ejecuta \`${cmd} <etiqueta>\` dentro del grupo.`,
            m
        )
    }

    const canAdminInGroup = isGlobalOwner || isBotHost || (await checkGroupAdminWithFallback(conn, m, isAdmin))
    if (!canAdminInGroup) {
        return conn.reply(m.chat, '🛡️ Este comando solo puede ser usado por administradores del grupo.', m)
    }

    try {
        try { await m.react('⏳') } catch {}

        await dispatchMemberLabel(conn, m.chat, parsed.label, {
            showAdminBadge: parsed.showAdminBadge,
            isDelete: parsed.isDelete
        })

        const botKey = identity.botNum || identity.myJid || 'bot'
        appliedLabelCache.set(`${botKey}:${m.chat}`, `${parsed.isDelete ? '' : parsed.label}|${parsed.showAdminBadge ? 1 : 0}`)

        try { await m.react('✅') } catch {}

        if (parsed.isDelete) {
            return conn.reply(
                m.chat,
                `✅ *¡Etiqueta eliminada!*\nSe quitó mi etiqueta de miembro en este grupo.`,
                m
            )
        }

        const badgeLine = parsed.showAdminBadge
            ? (isBotAdmin === false
                ? `\n> ℹ️ *Insignia Admin:* activada en protocolo _(solo visible si el bot es admin)_`
                : `\n> 🛡️ *Insignia Admin:* visible`)
            : `\n> 🛡️ *Insignia Admin:* oculta (\`--nobadge\`)`

        return conn.reply(
            m.chat,
            `✅ *¡Etiqueta actualizada!*\n` +
            `> 🏷️ *Etiqueta:* "${parsed.label}"` +
            `${badgeLine}`,
            m
        )
    } catch (e) {
        console.error('[grupo-setlabel] Error actualizando memberLabel:', e)
        try { await m.react('❌') } catch {}
        return conn.reply(
            m.chat,
            `❌ No se pudo actualizar la etiqueta en WhatsApp: ${e?.message || 'Error desconocido'}`,
            m
        )
    }
}

handler.help = ['botlabel <texto>', 'setlabel <texto> all', 'botlabel off']
handler.tags = ['grupo']
handler.command = ['botlabel', 'setbotlabel', 'setlabel', 'mietiqueta']
handler.group = false // Permite ejecutar ".setlabel <texto> all" tanto en privado como en grupos

export default handler
export { activeAllJobs, allModeCooldowns, appliedLabelCache }
