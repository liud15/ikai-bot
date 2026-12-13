/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                       owner-owner.js                             ║
 * ║  Envía la tarjeta de contacto del Owner usando X-WA-LID y su     ║
 * ║  nombre de usuario público, protegiendo su número telefónico.    ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import { generateWAMessageFromContent, jidDecode, proto } from 'baileys'

const JID_LIKE_RE = /\b\d{5,}@(?:s\.whatsapp\.net|lid|g\.us|broadcast|newsletter)\b/gi
const PHONE_SEQ_RE = /(?:\+?\d[\d\s\-().]{5,}\d)/g

/**
 * Determina si una cadena es esencialmente un número telefónico o JID.
 */
function looksLikePhoneOrJid(value = '') {
    const str = String(value || '').trim()
    if (!str) return true
    if (/@(?:s\.whatsapp\.net|lid|g\.us|broadcast|newsletter)/i.test(str)) return true
    const digits = str.replace(/\D/g, '')
    const nonDigitVisible = str.replace(/[\d\s+\-().@]/g, '')
    return digits.length >= 7 && nonDigitVisible.length === 0
}

/**
 * Sanitiza un nombre visible para asegurar que nunca filtre teléfonos ni JIDs.
 */
export function sanitizeOwnerName(rawName, fallbackName = '') {
    const cleanFallback = String(fallbackName || '').trim()
    const safeFallback = cleanFallback && !looksLikePhoneOrJid(cleanFallback)
        ? cleanFallback
        : 'Owner del Bot'

    const raw = String(rawName || '').replace(/\s+/g, ' ').trim()
    if (!raw || looksLikePhoneOrJid(raw)) {
        return safeFallback
    }

    const stripped = raw
        .replace(JID_LIKE_RE, '')
        .replace(PHONE_SEQ_RE, (match) => (match.replace(/\D/g, '').length >= 7 ? '' : match))
        .replace(/\s{2,}/g, ' ')
        .replace(/^[\s\-:|,/]+|[\s\-:|,/]+$/g, '')
        .trim()

    if (!stripped || looksLikePhoneOrJid(stripped)) {
        return safeFallback
    }
    return stripped
}

/**
 * Construye una vCard privada vinculada por X-WA-LID sin campos TEL/waid.
 */
export function buildLidVCard(displayName, lidDigits) {
    const safeFn = String(displayName || 'Owner del Bot').replace(/[\r\n]+/g, ' ').trim()
    const safeN = safeFn.replace(/;/g, ' ')
    const cleanLid = String(lidDigits || '').replace(/\D/g, '')
    return `BEGIN:VCARD\nVERSION:3.0\nN:;${safeN};;;\nFN:${safeFn}\nX-WA-LID:${cleanLid}\nEND:VCARD`
}

async function resolveLidDigitsForEntry(rawId, conn) {
    const str = String(rawId || '').trim()
    if (!str) return ''

    const decoded = str.includes('@') ? jidDecode(str) : null
    if (str.endsWith('@lid') || decoded?.server === 'lid') {
        return (decoded?.user || str.split('@')[0].split(':')[0]).replace(/\D/g, '')
    }

    const pnDigits = (decoded?.user || str.split('@')[0].split(':')[0]).replace(/\D/g, '')
    if (!pnDigits) return ''

    const pnJid = `${pnDigits}@s.whatsapp.net`
    try {
        const fromSignal = await conn?.signalRepository?.lidMapping?.getLIDForPN?.(pnJid)
        if (fromSignal) {
            const dec = jidDecode(String(fromSignal))
            const lidDigits = (dec?.user || String(fromSignal).split('@')[0].split(':')[0]).replace(/\D/g, '')
            if (lidDigits) return lidDigits
        }
    } catch {}

    try {
        const mapped = global.db?.data?.lidmap?.[pnDigits]
        if (mapped) {
            const dec = jidDecode(String(mapped))
            const lidDigits = (dec?.user || String(mapped).split('@')[0].split(':')[0]).replace(/\D/g, '')
            if (lidDigits) return lidDigits
        }
    } catch {}

    return ''
}

async function resolveDisplayName(rawName, lidDigits, fallbackName, conn) {
    if (rawName && !looksLikePhoneOrJid(rawName)) {
        return sanitizeOwnerName(rawName, fallbackName)
    }

    if (lidDigits) {
        const lidJid = `${lidDigits}@lid`
        const localCached =
            global.db?.data?.users?.[lidJid]?.name ||
            conn?.chats?.[lidJid]?.name ||
            conn?.chats?.[lidJid]?.vname ||
            ''

        if (localCached && !looksLikePhoneOrJid(localCached)) {
            return sanitizeOwnerName(localCached, fallbackName)
        }

        if (typeof conn?.getName === 'function') {
            try {
                const lookedUp = await conn.getName(lidJid)
                if (lookedUp && !looksLikePhoneOrJid(lookedUp)) {
                    return sanitizeOwnerName(lookedUp, fallbackName)
                }
            } catch {}
        }
    }

    return sanitizeOwnerName('', fallbackName)
}

/**
 * Resuelve y deduplica owners desde global.owner priorizando identidad @lid
 * y evitando exponer números de teléfono.
 */
export async function resolvePublicOwners({
    ownerConfig = global.owner,
    fallbackContactName = global.ownerContactName || global.etiqueta || 'Owner del Bot',
    conn = null,
} = {}) {
    if (!Array.isArray(ownerConfig) || ownerConfig.length === 0) {
        return []
    }

    const byKey = new Map()

    for (const entry of ownerConfig) {
        const rawId = Array.isArray(entry) ? entry[0] : entry
        const rawName = Array.isArray(entry) ? entry[1] : ''
        const isRoot = Array.isArray(entry) ? Boolean(entry[2]) : false

        if (!String(rawId || '').trim() && !String(rawName || '').trim()) {
            continue
        }

        const lidDigits = await resolveLidDigitsForEntry(rawId, conn)
        const name = await resolveDisplayName(rawName, lidDigits, fallbackContactName, conn)
        const dedupKey = lidDigits ? `lid:${lidDigits}` : `name:${name.toLowerCase()}`

        const existing = byKey.get(dedupKey)
        if (!existing) {
            byKey.set(dedupKey, {
                name,
                lidDigits,
                lidJid: lidDigits ? `${lidDigits}@lid` : '',
                isRoot,
                hasExplicitName: Boolean(rawName && !looksLikePhoneOrJid(rawName)),
            })
        } else {
            if (isRoot) existing.isRoot = true
            if (!existing.hasExplicitName && rawName && !looksLikePhoneOrJid(rawName)) {
                existing.name = name
                existing.hasExplicitName = true
            }
        }
    }

    // Colapsar duplicados por nombre si una entrada con LID y otra sin LID resuelto pertenecen al mismo owner
    const finalByName = new Map()
    for (const item of byKey.values()) {
        const nameKey = item.name.toLowerCase()
        const prev = finalByName.get(nameKey)
        if (!prev) {
            finalByName.set(nameKey, item)
        } else {
            if (!prev.lidDigits && item.lidDigits) {
                prev.lidDigits = item.lidDigits
                prev.lidJid = item.lidJid
            }
            if (item.isRoot) prev.isRoot = true
        }
    }

    return [...finalByName.values()].map(({ name, lidDigits, lidJid, isRoot }) => ({
        name,
        lidDigits,
        lidJid,
        isRoot,
    }))
}

var handler = async (m, { conn }) => {
    const owners = await resolvePublicOwners({
        ownerConfig: global.owner,
        fallbackContactName: global.ownerContactName || global.etiqueta || 'Owner del Bot',
        conn,
    })

    if (owners.length === 0) {
        return m.reply('❌ *No hay información de owner configurada*')
    }

    const userJid = conn?.user?.lid || conn?.user?.id || conn?.user?.jid
    let cardsSent = 0

    for (const owner of owners) {
        if (!owner.lidDigits) continue

        const vcard = buildLidVCard(owner.name, owner.lidDigits)
        const messagePayload = {
            contactMessage: {
                displayName: owner.name,
                vcard,
                ...(m?.key?.id && m?.message ? {
                    contextInfo: {
                        stanzaId: m.key.id,
                        participant: m.sender || m.key?.participant || m.chat,
                        quotedMessage: m.message,
                    },
                } : {}),
            },
            messageContextInfo: {
                threadId: [],
            },
        }

        const builtProto = proto.Message.fromObject(messagePayload)
        const msg = generateWAMessageFromContent(m.chat, builtProto, {
            userJid,
        })

        await conn.relayMessage(m.chat, msg.message || msg, {
            messageId: msg.key?.id,
            additionalNodes: [],
        })
        cardsSent++
    }

    const ownerLabels = owners
        .map((o) => ` ⌲ ${o.isRoot ? '👑' : '🛡️'} *${o.name}*`)
        .join('\n')

    const infoMsg =
        `*₊˚ ✧ ‿︵‿୨ 👑 ୧‿︵‿ ✧ ˚₊*\n\n` +
        ` ✦ \`\`\`OWNER DEL BOT\`\`\`\n\n` +
        `${ownerLabels}\n\n` +
        `> ⊹ Si tienes algún problema o\n` +
        `> ⊹ sugerencia, contacta al creador.\n\n` +
        (cardsSent > 0
            ? `> ˖⁺ _Se ha enviado el contacto por usuario arriba (número protegido)._ ⁺˖\n\n`
            : `> ˖⁺ _Contacto mostrado solo por usuario (número protegido)._ ⁺˖\n\n`) +
        `*₊˚ ✧ ‿︵‿୨ 👑 ୧‿︵‿ ✧ ˚₊*`

    try {
        await m.react('👑')
    } catch {}

    return m.reply(infoMsg)
}

handler.help = ['owner', 'creador']
handler.tags = ['info']
handler.command = ['owner', 'creator', 'creador', 'dueño']
handler.group = false

export default handler
