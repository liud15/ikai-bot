import { areJidsSameUser } from 'baileys'
import { getRankLabel } from '../../lib/levelRanks.js'
import { extractParticipantIds, isUserJid, jidDigits, stripDevice } from '../../lib/group-routing.js'
import { getRealJid, resolveJid } from '../../src/lib/family-utils.js'

const ROB_COOLDOWN_MS = 60 * 60 * 1000         // 1 hora entre intentos por ladrón
const TARGET_SHIELD_MS = 60 * 60 * 1000        // 1 hora de inmunidad por víctima
const MIN_HEALTH_TO_ROB = 200
const MAX_HEALTH = 1000
const MIN_TARGET_WALLET = 100
const MAX_ROB_LOOT = 50_000                    // Tope máximo por robo para evitar inflación
const MAX_HOSPITAL_BILL = 100_000              // Tope máximo de multa hospitalaria por desmayo
const HOSPITAL_PENALTY_RATE = 0.15

function normalizeCoins(val) {
    const num = Number(val)
    if (!Number.isFinite(num) || num <= 0) return 0
    return Math.floor(num)
}

function normalizeHealth(val, fallback = MAX_HEALTH) {
    const num = Number(val)
    if (!Number.isFinite(num)) return fallback
    return Math.max(0, Math.min(MAX_HEALTH, Math.floor(num)))
}

function formatCoins(amount) {
    return normalizeCoins(amount).toLocaleString('es-ES')
}

function formatRemainingTime(ms) {
    const totalSec = Math.max(1, Math.ceil(ms / 1000))
    const hours = Math.floor(totalSec / 3600)
    const minutes = Math.floor((totalSec % 3600) / 60)
    const seconds = totalSec % 60
    if (hours > 0) return `${hours}h ${minutes}m`
    if (minutes > 0) return `${minutes}m ${seconds}s`
    return `${seconds}s`
}

function addJidVariants(setIds, setDigits, rawJid) {
    if (!rawJid || typeof rawJid !== 'string') return
    const stripped = stripDevice(rawJid)
    if (stripped) setIds.add(stripped)
    const real = getRealJid(rawJid)
    if (real) setIds.add(real)
    const d = jidDigits(rawJid)
    if (d.length >= 6) setDigits.add(d)
}

function expandFromParticipants(setIds, setDigits, participants = []) {
    if (!Array.isArray(participants) || participants.length === 0) return
    for (const p of participants) {
        const pIds = extractParticipantIds(p)
        const matches = pIds.some(id => {
            const s = stripDevice(id)
            const d = jidDigits(id)
            return setIds.has(s) || setIds.has(id) || (d.length >= 6 && setDigits.has(d))
        })
        if (matches) {
            for (const id of pIds) addJidVariants(setIds, setDigits, id)
        }
    }
}

function expandFromLidMap(setIds, setDigits) {
    const lidmap = global.db?.data?.lidmap
    if (!lidmap || typeof lidmap !== 'object') return
    for (const [lidKey, pnVal] of Object.entries(lidmap)) {
        const lidClean = stripDevice(lidKey)
        const pnClean = stripDevice(pnVal)
        const lidD = jidDigits(lidClean)
        const pnD = jidDigits(pnClean)
        const hit =
            setIds.has(lidClean) ||
            setIds.has(pnClean) ||
            (lidD.length >= 6 && setDigits.has(lidD)) ||
            (pnD.length >= 6 && setDigits.has(pnD))
        if (hit) {
            addJidVariants(setIds, setDigits, lidClean)
            addJidVariants(setIds, setDigits, pnClean)
        }
    }
}

async function buildAliasSet(rawJid, m, conn, participants = []) {
    const ids = new Set()
    const digits = new Set()
    if (!rawJid) return { ids, digits }

    addJidVariants(ids, digits, rawJid)

    try {
        if (typeof conn?.decodeJid === 'function') {
            const decoded = conn.decodeJid(rawJid)
            if (decoded) addJidVariants(ids, digits, decoded)
        }
    } catch (_) {}

    try {
        const resolved = await resolveJid(rawJid, m)
        if (resolved) addJidVariants(ids, digits, resolved)
    } catch (_) {}

    // Resolver PN <-> LID vía signalRepository si aplica
    try {
        const repo = conn?.signalRepository?.lidMapping || global.conn?.signalRepository?.lidMapping
        const stripped = stripDevice(rawJid)
        if (repo && stripped.endsWith('@lid') && typeof repo.getPNForLID === 'function') {
            const pn = await repo.getPNForLID(stripped).catch(() => null)
            if (pn) addJidVariants(ids, digits, pn)
        } else if (repo && stripped.endsWith('@s.whatsapp.net') && typeof repo.getLIDForPN === 'function') {
            const lid = await repo.getLIDForPN(stripped).catch(() => null)
            if (lid) addJidVariants(ids, digits, lid)
        }
    } catch (_) {}

    expandFromParticipants(ids, digits, participants)
    expandFromLidMap(ids, digits)

    return { ids, digits }
}

async function isMainBotOrSystemTarget({ rawTarget, targetAliases, m, conn, participants }) {
    if (!rawTarget || !isUserJid(rawTarget)) return { blocked: true, reason: 'system' }
    if (rawTarget.endsWith('@bot')) return { blocked: true, reason: 'system' }
    if (jidDigits(rawTarget) === '0') return { blocked: true, reason: 'system' }

    const mainConn = global.conn || conn
    const botIds = new Set()
    const botDigits = new Set()

    for (const sock of [mainConn, conn === mainConn ? conn : null].filter(Boolean)) {
        addJidVariants(botIds, botDigits, sock?.user?.id)
        addJidVariants(botIds, botDigits, sock?.user?.jid)
        addJidVariants(botIds, botDigits, sock?.user?.lid)
        addJidVariants(botIds, botDigits, sock?.authState?.creds?.me?.id)
        addJidVariants(botIds, botDigits, sock?.authState?.creds?.me?.lid)
    }

    // Resolver también el LID del Bot Principal si solo teníamos su PN
    try {
        const repo = mainConn?.signalRepository?.lidMapping || conn?.signalRepository?.lidMapping
        if (repo && typeof repo.getLIDForPN === 'function') {
            for (const id of [...botIds]) {
                if (id.endsWith('@s.whatsapp.net')) {
                    const lid = await repo.getLIDForPN(id).catch(() => null)
                    if (lid) addJidVariants(botIds, botDigits, lid)
                }
            }
        }
    } catch (_) {}

    expandFromParticipants(botIds, botDigits, participants)
    expandFromLidMap(botIds, botDigits)

    for (const id of targetAliases.ids) {
        if (botIds.has(id)) return { blocked: true, reason: 'main_bot' }
        for (const bId of botIds) {
            try {
                if (areJidsSameUser(id, bId)) return { blocked: true, reason: 'main_bot' }
            } catch (_) {}
        }
    }
    for (const d of targetAliases.digits) {
        if (botDigits.has(d)) return { blocked: true, reason: 'main_bot' }
    }

    // Si respondieron directamente a un mensaje automático generado por el bot actual (sin mención explícita)
    if (m.quoted && !m.mentionedJid?.length && (m.quoted.isBaileys || m.quoted.fromMe)) {
        const curIds = new Set()
        const curDigits = new Set()
        addJidVariants(curIds, curDigits, conn?.user?.id)
        addJidVariants(curIds, curDigits, conn?.user?.jid)
        addJidVariants(curIds, curDigits, conn?.user?.lid)
        for (const id of targetAliases.ids) {
            if (curIds.has(id)) return { blocked: true, reason: 'bot_reply' }
        }
    }

    return { blocked: false }
}

function aliasesIntersect(a, b) {
    for (const id of a.ids) {
        if (b.ids.has(id)) return true
        for (const bid of b.ids) {
            try {
                if (areJidsSameUser(id, bid)) return true
            } catch (_) {}
        }
    }
    for (const d of a.digits) {
        if (b.digits.has(d)) return true
    }
    return false
}

function findExistingUserKey(users, aliases, preferredKey = null) {
    if (!users || typeof users !== 'object') return null

    const candidates = []
    if (preferredKey && users[preferredKey]) candidates.push(preferredKey)
    for (const id of aliases.ids) {
        if (users[id] && !candidates.includes(id)) candidates.push(id)
    }

    if (candidates.length === 0) return null
    if (candidates.length === 1) return candidates[0]

    // Preferir la entrada con progreso real si existen alias PN/LID sin fusionar
    candidates.sort((kA, kB) => {
        const uA = users[kA] || {}
        const uB = users[kB] || {}
        const scoreA = (uA.registered ? 100 : 0) + normalizeCoins(uA.coin) + normalizeCoins(uA.bank) + (Number(uA.exp) || 0)
        const scoreB = (uB.registered ? 100 : 0) + normalizeCoins(uB.coin) + normalizeCoins(uB.bank) + (Number(uB.exp) || 0)
        return scoreB - scoreA
    })
    return candidates[0]
}

let handler = async (m, { conn, participants, groupMetadata, usedPrefix, command }) => {
    const curr = global.moneda || 'IkaiCoins'
    const partList = Array.isArray(participants) && participants.length
        ? participants
        : (groupMetadata?.participants || [])

    const mentioned = Array.isArray(await m.mentionedJid) ? await m.mentionedJid : []
    const rawTarget = m.isGroup
        ? (mentioned[0] || (m.quoted ? m.quoted.sender : ''))
        : m.chat

    if (!rawTarget) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🥷 *SISTEMA DE ROBOS* 🥷\n\n` +
            ` ⌲ Etiqueta a alguien para intentar robarle.\n\n` +
            `> ✧ Ejemplo: *${usedPrefix + command} @usuario* ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    const senderAliases = await buildAliasSet(m.sender, m, conn, partList)
    const targetAliases = await buildAliasSet(rawTarget, m, conn, partList)

    // 1. Bloquear robo al Bot Principal, cuentas de sistema o respuestas automáticas del bot
    const botCheck = await isMainBotOrSystemTarget({
        rawTarget,
        targetAliases,
        m,
        conn,
        participants: partList
    })
    if (botCheck.blocked) {
        if (botCheck.reason === 'system') {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ❌ *OBJETIVO INVÁLIDO* ❌\n\n` +
                ` ⌲ No puedes robarle a un sistema o entidad no jugadora.\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🛡️ *BÓVEDA PRINCIPAL PROTEGIDA* 🛡️\n\n` +
            ` ⌲ No puedes robarle al *${global.namebot || 'Bot Principal'}*.\n` +
            `    Sus sistemas de seguridad bloquearon tu intento.\n\n` +
            `> ✧ Intenta con otro miembro del grupo ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // 2. Evitar auto-robo (incluyendo alias LID <-> PN propios)
    if (aliasesIntersect(senderAliases, targetAliases)) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *ACCIÓN INVÁLIDA* ❌\n\n` +
            ` ⌲ No puedes robarte a ti mismo.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    const users = global.db?.data?.users
    if (!users) return

    const senderKey = findExistingUserKey(users, senderAliases, m.sender) || m.sender
    if (!users[senderKey] || typeof users[senderKey] !== 'object') {
        users[senderKey] = {}
    }
    const user = users[senderKey]

    user.coin = normalizeCoins(user.coin)
    user.health = normalizeHealth(user.health, MAX_HEALTH)
    user.exp = Number.isFinite(Number(user.exp)) ? Math.max(0, Math.floor(Number(user.exp))) : 0
    user.crime = Number.isFinite(Number(user.crime)) ? Math.max(0, Math.floor(Number(user.crime))) : 0
    user.lastrob = Number.isFinite(Number(user.lastrob)) ? Number(user.lastrob) : 0

    // Resolver JID visible y mención para WhatsApp sin inflar la DB con objetivos fantasma
    const mentionJid = stripDevice(rawTarget)
    const displayTag = mentionJid.split('@')[0]

    const targetKey = findExistingUserKey(users, targetAliases, getRealJid(rawTarget))
    const target = targetKey && typeof users[targetKey] === 'object' ? users[targetKey] : null

    const now = Date.now()

    // 3. Cooldown del ladrón
    const timeSinceLastRob = now - user.lastrob
    if (timeSinceLastRob >= 0 && timeSinceLastRob < ROB_COOLDOWN_MS) {
        const timeRemaining = formatRemainingTime(ROB_COOLDOWN_MS - timeSinceLastRob)
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⏱️ *PRÓFUGO DE LA JUSTICIA* ⏱️\n\n` +
            ` ⌲ Aún te está buscando la policía.\n` +
            `    Espera *${timeRemaining}* antes de volver a robar.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // 4. Salud mínima
    if (user.health < MIN_HEALTH_TO_ROB) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❤️‍🩹 *MALA SALUD* ❤️‍🩹\n\n` +
            ` ⌲ Tu salud está muy baja (*${user.health.toLocaleString('es-ES')} / ${MAX_HEALTH}*).\n` +
            `    Necesitas al menos *${MIN_HEALTH_TO_ROB} HP* para asaltar.\n\n` +
            `> ✧ Usa *${usedPrefix}heal* o pociones ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // 5. Validar fondos reales de la víctima (sin tocar su banco ni crear usuario fantasma)
    const targetWallet = target ? normalizeCoins(target.coin) : 0
    if (!target || targetWallet < MIN_TARGET_WALLET) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *OBJETIVO POBRE* ⚠️\n\n` +
            ` ⌲ No seas abusivo, *@${displayTag}* tiene menos de *${MIN_TARGET_WALLET} ${curr}* en su wallet.\n` +
            `    No vale la pena el riesgo.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            null,
            { mentions: [mentionJid] }
        )
    }
    target.coin = targetWallet
    target.lastrobbed = Number.isFinite(Number(target.lastrobbed)) ? Number(target.lastrobbed) : 0

    // 6. Cooldown de inmunidad de la víctima
    const timeSinceTargetRobbed = now - target.lastrobbed
    if (timeSinceTargetRobbed >= 0 && timeSinceTargetRobbed < TARGET_SHIELD_MS) {
        const timeRemainingTarget = formatRemainingTime(TARGET_SHIELD_MS - timeSinceTargetRobbed)
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🛡️ *VÍCTIMA PROTEGIDA* 🛡️\n\n` +
            ` ⌲ *@${displayTag}* ya sufrió un intento de robo reciente.\n` +
            `    Estará alerta por *${timeRemainingTarget}*.\n\n` +
            `> ✧ Intenta con alguien más ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            null,
            { mentions: [mentionJid] }
        )
    }

    // 7. Bloquear tiempos antes de calcular resultado
    user.lastrob = now
    target.lastrobbed = now
    user.crime += 1

    const chance = Math.random()

    if (chance > 0.5) {
        // ÉXITO: Entre 5% y 10% de la wallet, limitado estrictamente a MAX_ROB_LOOT
        const stealRate = (Math.floor(Math.random() * 6) + 5) / 100
        let stolenAmount = Math.floor(target.coin * stealRate)
        if (stolenAmount < 1) stolenAmount = 1
        stolenAmount = Math.min(stolenAmount, target.coin, MAX_ROB_LOOT)

        target.coin = Math.max(0, target.coin - stolenAmount)
        user.coin = normalizeCoins(user.coin + stolenAmount)

        const xpRob = Math.floor(Math.random() * 21) + 30
        user.exp += xpRob
        const rango = getRankLabel(user.level || 1)

        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🥷 *ROBO EXITOSO* 🥷\n\n` +
            ` ⌲ Lograste robar *${formatCoins(stolenAmount)} ${curr}* a *@${displayTag}*.\n\n` +
            `   ▸ Tu wallet: *${formatCoins(user.coin)} ${curr}*\n` +
            `   ▸ XP: *+${xpRob} XP*\n` +
            `   ▸ Rango: *${rango}*\n\n` +
            `> 💡 _Guarda tus ${curr} en *${usedPrefix}banco* para evitar robos._\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            null,
            { mentions: [mentionJid] }
        )
    }

    // FRACASO: Pierde salud; si llega a 0, multa hospitalaria acotada
    const healthLoss = Math.floor(Math.random() * 101) + 150
    user.health -= healthLoss

    let replyMsg =
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 👮‍♂️ *TE ATRAPARON* 👮‍♂️\n\n` +
        ` ⌲ Intentaste robar a *@${displayTag}* pero la policía te alcanzó.\n` +
        `    Perdiste en la pelea.\n\n` +
        `   ▸ Salud restada: *-${healthLoss}* (${user.health > 0 ? user.health : 0}/${MAX_HEALTH})`

    if (user.health <= 0) {
        user.health = MAX_HEALTH
        const rawBill = Math.floor(user.coin * HOSPITAL_PENALTY_RATE)
        const hospitalBill = Math.min(rawBill, user.coin, MAX_HOSPITAL_BILL)
        user.coin = Math.max(0, user.coin - hospitalBill)

        if (hospitalBill > 0) {
            replyMsg += `\n\n 🚑 *DESMAYADO*: Quedaste inconsciente y la ambulancia te llevó.\n   ▸ Costos médicos: *-${formatCoins(hospitalBill)} ${curr}*.\n   ▸ Salud restaurada: *${MAX_HEALTH}*.`
        } else {
            replyMsg += `\n\n 🚑 *DESMAYADO*: Quedaste inconsciente y la ambulancia te llevó.\n   ▸ Tu wallet estaba vacía y te atendieron gratis.\n   ▸ Salud restaurada: *${MAX_HEALTH}*.`
        }
    }

    replyMsg += `\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    return m.reply(replyMsg, null, { mentions: [mentionJid] })
}

handler.help = ['robar @user', 'rob @user']
handler.tags = ['economy']
handler.command = ['robar', 'rob']
handler.group = true

export default handler
