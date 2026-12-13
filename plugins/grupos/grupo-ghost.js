/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║                           grupo-ghost.js                                 ║
 * ║  Sistema Avanzado de Mensajes Fantasma en Grupo (Targeted Ghost Relay)  ║
 * ║  Motor criptográfico sPR + Baileys 7.1.1 (LID/PN nativo)                ║
 * ║                                                                          ║
 * ║  Modos: @mención | citar | -ex (todos menos X) | -admins | -owner | -yo ║
 * ║  Privacidad: -ciego | -1v (ver una vez) | -ptv | -t 30s (autodestruye)  ║
 * ║  Dispositivos: -movil | -web | Cita: -q | Encuesta: -poll | Dual: ||    ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */

import { downloadContentFromMessage, getContentType, normalizeMessageContent, proto } from 'baileys'
import { sendGhostToGroup, sendPolymorphicGhost, normalizeJid } from '../../lib/ghost.js'
import { extractParticipantIds, jidDigits, stripDevice } from '../../lib/group-routing.js'
import { downloadViewOnceBuffer, unwrapViewOncePayload } from '../../lib/viewonce.js'

const MIN_TTL_SECONDS = 3
const MAX_TTL_SECONDS = 600
const MAX_POLL_OPTIONS = 12

const BOOL_FLAGS = {
    '-ex': { key: 'mode', value: 'exclude' },
    '--ex': { key: 'mode', value: 'exclude' },
    '-exclude': { key: 'mode', value: 'exclude' },
    '--exclude': { key: 'mode', value: 'exclude' },
    '-menos': { key: 'mode', value: 'exclude' },
    '-admins': { key: 'audience', value: 'admins' },
    '--admins': { key: 'audience', value: 'admins' },
    '-admin': { key: 'audience', value: 'admins' },
    '@admins': { key: 'audience', value: 'admins' },
    '-staff': { key: 'audience', value: 'admins' },
    '-owner': { key: 'audience', value: 'owner' },
    '--owner': { key: 'audience', value: 'owner' },
    '-creador': { key: 'audience', value: 'owner' },
    '-yo': { key: 'audience', value: 'self' },
    '--yo': { key: 'audience', value: 'self' },
    '-me': { key: 'audience', value: 'self' },
    '-nota': { key: 'audience', value: 'self' },
    '-ciego': { key: 'blind', value: true },
    '--ciego': { key: 'blind', value: true },
    '-blind': { key: 'blind', value: true },
    '-1v': { key: 'viewOnce', value: true },
    '--1v': { key: 'viewOnce', value: true },
    '-vo': { key: 'viewOnce', value: true },
    '-viewonce': { key: 'viewOnce', value: true },
    '-ptv': { key: 'ptv', value: true },
    '--ptv': { key: 'ptv', value: true },
    '-q': { key: 'forceQuote', value: true },
    '--q': { key: 'forceQuote', value: true },
    '-cita': { key: 'forceQuote', value: true },
    '-keep': { key: 'keepCommand', value: true },
    '--keep': { key: 'keepCommand', value: true },
    '-ver': { key: 'keepCommand', value: true },
    '-movil': { key: 'deviceMode', value: 'primary' },
    '-cel': { key: 'deviceMode', value: 'primary' },
    '-primary': { key: 'deviceMode', value: 'primary' },
    '-web': { key: 'deviceMode', value: 'secondary' },
    '-pc': { key: 'deviceMode', value: 'secondary' },
    '-secondary': { key: 'deviceMode', value: 'secondary' },
    '-poll': { key: 'pollMode', value: true },
    '--poll': { key: 'pollMode', value: true },
    '-encuesta': { key: 'pollMode', value: true },
    '-help': { key: 'help', value: true },
    '--help': { key: 'help', value: true },
    '-ayuda': { key: 'help', value: true },
    '-h': { key: 'help', value: true }
}

const VALUE_TTL_KEYS = new Set(['-t', '--t', '-ttl', '--ttl'])

function escapeRegExp(str = '') {
    return String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

/**
 * Convierte una duración humana ("30", "30s", "2m", "1m30s") a segundos enteros o null si es inválida.
 */
export function parseDurationSeconds(raw = '') {
    const str = String(raw || '').trim().toLowerCase()
    if (!str) return null
    if (/^\d+$/.test(str)) return Number(str)
    const composite = str.match(/^(?:(\d+)m)?(?:(\d+)s?)?$/)
    if (!composite || (!composite[1] && !composite[2])) return null
    const mins = Number(composite[1] || 0)
    const secs = Number(composite[2] || 0)
    return mins * 60 + secs
}

/**
 * Extrae flags reconocidas del encabezado (permitiendo @menciones intercaladas) sin alterar el cuerpo del mensaje.
 */
export function parseGhostArgs(rawText = '') {
    const source = typeof rawText === 'string' ? rawText : ''
    const flags = {
        mode: 'include',
        audience: 'targets',
        blind: false,
        viewOnce: false,
        ptv: false,
        forceQuote: false,
        keepCommand: false,
        deviceMode: 'all',
        pollMode: false,
        help: false,
        ttlSeconds: null,
        invalidTtl: null
    }

    // Tokeniza preservando índices exactos en el string original para no perder saltos de línea del cuerpo
    const tokenRegex = /\S+/g
    const tokens = []
    let match
    while ((match = tokenRegex.exec(source)) !== null) {
        tokens.push({ text: match[0], start: match.index, end: match.index + match[0].length })
    }

    if (tokens.length === 1 && /^(help|ayuda)$/i.test(tokens[0].text)) {
        flags.help = true
        return { flags, remainingText: '' }
    }

    const bodyTokens = []
    let bodyStarted = false

    for (let i = 0; i < tokens.length; i++) {
        const tok = tokens[i]
        const lower = tok.text.toLowerCase()

        if (!bodyStarted) {
            if (BOOL_FLAGS[lower]) {
                const spec = BOOL_FLAGS[lower]
                flags[spec.key] = spec.value
                continue
            }

            const inlineTtl = lower.match(/^(?:-t|--t|-ttl|--ttl)=([^\s]+)$/)
            if (inlineTtl) {
                const secs = parseDurationSeconds(inlineTtl[1])
                if (secs !== null) flags.ttlSeconds = secs
                else flags.invalidTtl = inlineTtl[1]
                continue
            }

            if (VALUE_TTL_KEYS.has(lower)) {
                const nextTok = tokens[i + 1]
                const secs = nextTok ? parseDurationSeconds(nextTok.text) : null
                if (secs !== null) {
                    flags.ttlSeconds = secs
                    i++
                    continue
                }
                if (nextTok) {
                    flags.invalidTtl = nextTok.text
                    i++
                    continue
                }
                flags.invalidTtl = ''
                continue
            }

            // Permitir que @menciones intercaladas entre flags no detengan la lectura de flags posteriores
            if (/^@[0-9]{3,24}$/.test(tok.text)) {
                bodyTokens.push(tok)
                continue
            }

            bodyStarted = true
        }

        // Unir @menciones previas con el resto del texto preservando saltos de línea sin re-incluir flags consumidas
        const prefixMentions = bodyTokens.map(t => t.text).join(' ')
        const bodyTail = source.slice(tok.start)
        const remaining = prefixMentions ? `${prefixMentions} ${bodyTail}` : bodyTail
        return {
            flags,
            remainingText: remaining.trim()
        }
    }

    // Si solo había flags y/o @menciones iniciales
    const rebuilt = bodyTokens.map(t => t.text).join(' ').trim()
    return { flags, remainingText: rebuilt }
}

/**
 * Construye índice rápido de participantes del grupo (Baileys 7.1.1 PN/LID/id).
 */
export function buildParticipantIndex(participants = []) {
    const byKey = new Map()
    const entries = []

    for (const p of Array.isArray(participants) ? participants : []) {
        if (!p) continue
        const rawIds = typeof p === 'string' ? [p] : extractParticipantIds(p)
        if (rawIds.length === 0) continue

        const preferredSendJid = typeof p === 'string'
            ? stripDevice(p)
            : stripDevice(p.id || p.jid || p.lid || p.phoneNumber || rawIds[0])

        const aliasKeys = new Set()
        const tagTokens = new Set()

        for (const id of rawIds) {
            const clean = stripDevice(id)
            const digits = jidDigits(clean)
            if (clean) aliasKeys.add(clean)
            if (digits) {
                aliasKeys.add(digits)
                tagTokens.add(digits)
            }
            const userPart = clean.split('@')[0]
            if (userPart) {
                aliasKeys.add(userPart)
                tagTokens.add(userPart)
            }
        }

        const record = {
            raw: p,
            sendJid: preferredSendJid,
            admin: typeof p === 'object' ? (p.admin || null) : null,
            aliasKeys,
            tagTokens
        }

        entries.push(record)
        for (const key of aliasKeys) {
            if (!byKey.has(key)) byKey.set(key, record)
        }
    }

    return { byKey, entries }
}

/**
 * Identifica todas las claves propias del socket actual (PN, LID, :device).
 */
export function getOwnBotIdentitySet(conn) {
    const own = new Set()
    const candidates = [
        conn?.user?.id,
        conn?.user?.jid,
        conn?.user?.lid,
        conn?.authState?.creds?.me?.id,
        conn?.authState?.creds?.me?.lid
    ].filter(Boolean)

    for (const c of candidates) {
        const clean = stripDevice(String(c))
        const digits = jidDigits(clean)
        const userPart = clean.split('@')[0]
        if (clean) own.add(clean)
        if (digits) own.add(digits)
        if (userPart) own.add(userPart)
    }
    return own
}

export function isOwnBotJid(ownSet, jid) {
    if (!jid || !ownSet?.size) return false
    const clean = stripDevice(String(jid))
    const digits = jidDigits(clean)
    const userPart = clean.split('@')[0]
    return ownSet.has(clean) || (digits && ownSet.has(digits)) || (userPart && ownSet.has(userPart))
}

/**
 * Resuelve un JID candidato contra los participantes actuales del grupo con soporte LID <-> PN.
 */
export async function resolveGroupMember(jid, index, participants, conn) {
    if (!jid) return null
    const clean = stripDevice(String(jid))
    const digits = jidDigits(clean)
    const userPart = clean.split('@')[0]

    const hit = index.byKey.get(clean) || (digits && index.byKey.get(digits)) || (userPart && index.byKey.get(userPart))
    if (hit) return hit

    // Respaldo LID <-> PN usando signalRepository y global.db.data.lidmap sin acoplamiento a handler.js
    const altCandidates = []
    if (clean.endsWith('@lid')) {
        try {
            const pn = await conn?.signalRepository?.lidMapping?.getPNForLID?.(clean)
            if (pn) altCandidates.push(String(pn))
        } catch {}
        try {
            const lidmap = global.db?.data?.lidmap || {}
            for (const [pn, mappedLid] of Object.entries(lidmap)) {
                const mappedUser = stripDevice(String(mappedLid)).split('@')[0]
                if (mappedUser && mappedUser === userPart) {
                    altCandidates.push(`${pn}@s.whatsapp.net`)
                    break
                }
            }
        } catch {}
    } else if (clean.endsWith('@s.whatsapp.net')) {
        try {
            const lid = await conn?.signalRepository?.lidMapping?.getLIDForPN?.(clean)
            if (lid) altCandidates.push(String(lid))
        } catch {}
        try {
            const mapped = global.db?.data?.lidmap?.[digits]
            if (mapped) altCandidates.push(String(mapped).includes('@') ? String(mapped) : `${mapped}@lid`)
        } catch {}
    }

    for (const alt of altCandidates) {
        const altClean = stripDevice(alt)
        const altDigits = jidDigits(altClean)
        const altUser = altClean.split('@')[0]
        const altHit = index.byKey.get(altClean) || (altDigits && index.byKey.get(altDigits)) || (altUser && index.byKey.get(altUser))
        if (altHit) return altHit
    }

    return null
}

/**
 * Elimina del texto las @menciones correspondientes a los targets resueltos,
 * conservando menciones internas que NO formaron parte del target cuando aplica.
 */
export function cleanMentionTokens(text = '', targetRecords = [], rawMentionJids = []) {
    let out = String(text || '')
    const tokens = new Set()

    for (const rec of targetRecords) {
        if (!rec?.tagTokens) continue
        for (const t of rec.tagTokens) {
            if (t) tokens.add(t)
        }
    }
    for (const jid of rawMentionJids) {
        const clean = stripDevice(String(jid || ''))
        const userPart = clean.split('@')[0]
        const digits = jidDigits(clean)
        if (userPart) tokens.add(userPart)
        if (digits) tokens.add(digits)
    }

    for (const token of tokens) {
        out = out.replace(new RegExp(`@${escapeRegExp(token)}\\b[^\\S\\r\\n]*`, 'g'), '')
    }
    return out.replace(/[^\S\r\n]{2,}/g, ' ').trim()
}

function getExtraRemainingMentions(remainingText = '', rawMentions = [], removedJids = new Set(), conn) {
    if (!remainingText || !Array.isArray(rawMentions) || rawMentions.length === 0) return []
    const extra = []
    for (const raw of rawMentions) {
        const clean = normalizeJid(conn, String(raw))
        if (!clean || removedJids.has(clean)) continue
        const userPart = stripDevice(clean).split('@')[0]
        const digits = jidDigits(clean)
        if (
            (userPart && new RegExp(`@${escapeRegExp(userPart)}\\b`).test(remainingText)) ||
            (digits && new RegExp(`@${escapeRegExp(digits)}\\b`).test(remainingText))
        ) {
            extra.push(clean)
        }
    }
    return [...new Set(extra)]
}

/**
 * Construye contextInfo de cita segura compatible con Baileys 7.1.1 sin contextInfo anidados.
 */
function buildQuotedContextInfo(quoted, conn) {
    if (!quoted?.id) return null
    const rawMsg = quoted.fakeObj?.message || quoted.vM?.message
    let quotedMessage = rawMsg ? normalizeMessageContent(rawMsg) : null

    if (quotedMessage) {
        try {
            const msgType = getContentType(quotedMessage)
            if (msgType) {
                const cloned = proto.Message.toObject(proto.Message.fromObject({ [msgType]: quotedMessage[msgType] }))
                if (cloned[msgType] && typeof cloned[msgType] === 'object' && 'contextInfo' in cloned[msgType]) {
                    delete cloned[msgType].contextInfo
                }
                quotedMessage = cloned
            }
        } catch {
            quotedMessage = null
        }
    }

    if (!quotedMessage) {
        const fallback = String(quoted.text || quoted.caption || 'Mensaje citado')
        quotedMessage = { conversation: fallback }
    }

    return {
        stanzaId: quoted.id,
        participant: normalizeJid(conn, quoted.sender || quoted.key?.participant || ''),
        quotedMessage
    }
}

/**
 * Obtiene la fuente de multimedia o mensaje especial desde el propio mensaje o el mensaje citado.
 */
function resolveMediaOrRichSource(m) {
    const ownRaw = normalizeMessageContent(m.message)
    const ownType = ownRaw ? getContentType(ownRaw) : m.mtype
    const ownIsRichMedia = Boolean(
        ownType && ['imageMessage', 'videoMessage', 'ptvMessage', 'audioMessage', 'stickerMessage', 'documentMessage', 'documentWithCaptionMessage'].includes(ownType)
    )
    if (ownIsRichMedia) {
        const unwrapped = unwrapDocumentOrPtv(ownRaw, ownType)
        return {
            sourceType: 'self',
            container: m,
            rawMessage: ownRaw,
            mtype: unwrapped.mtype,
            node: unwrapped.node
        }
    }

    if (!m.quoted) return null
    const quotedRaw = normalizeMessageContent(m.quoted.fakeObj?.message || m.quoted.vM?.message || { [m.quoted.mtype]: m.quoted.msg || m.quoted })
    const qType = (quotedRaw && getContentType(quotedRaw)) || m.quoted.mtype
    const unwrapped = unwrapDocumentOrPtv(quotedRaw, qType)

    return {
        sourceType: 'quoted',
        container: m.quoted,
        rawMessage: quotedRaw,
        mtype: unwrapped.mtype || m.quoted.mtype,
        node: unwrapped.node || m.quoted.msg || m.quoted
    }
}

function unwrapDocumentOrPtv(rawMessage, mtype) {
    if (!rawMessage || !mtype) return { mtype, node: rawMessage?.[mtype] }
    if (mtype === 'documentWithCaptionMessage' && rawMessage.documentWithCaptionMessage?.message?.documentMessage) {
        return {
            mtype: 'documentMessage',
            node: rawMessage.documentWithCaptionMessage.message.documentMessage
        }
    }
    if ((mtype === 'audioStickerMessage' || mtype === 'futureProofMessage') && rawMessage[mtype]?.message?.stickerMessage) {
        return {
            mtype: 'stickerMessage',
            node: rawMessage[mtype].message.stickerMessage
        }
    }
    return { mtype, node: rawMessage[mtype] }
}

async function downloadSourceBuffer(source, wrapperMsg) {
    if (typeof source.container?.download === 'function') {
        try {
            const buf = await source.container.download()
            if (Buffer.isBuffer(buf) && buf.length > 0) return buf
        } catch {}
    }

    if (source.sourceType === 'quoted' && wrapperMsg) {
        const voPayload = unwrapViewOncePayload(source.rawMessage, wrapperMsg)
        if (voPayload?.found) {
            try {
                const dl = await downloadViewOnceBuffer(voPayload, { wrapperNode: wrapperMsg })
                if (Buffer.isBuffer(dl?.buffer) && dl.buffer.length > 0) return dl.buffer
            } catch {}
        }
    }

    const dlMap = {
        imageMessage: 'image',
        videoMessage: 'video',
        ptvMessage: 'video',
        audioMessage: 'audio',
        stickerMessage: 'sticker',
        documentMessage: 'document'
    }
    const dlType = dlMap[source.mtype]
    if (dlType && source.node?.mediaKey) {
        const stream = await downloadContentFromMessage(source.node, dlType)
        const chunks = []
        for await (const chunk of stream) {
            chunks.push(chunk)
        }
        return Buffer.concat(chunks)
    }
    return null
}

/**
 * Construye el contenido de alto nivel listo para lib/ghost.js (texto, media, encuesta, ubicación o contacto).
 */
async function buildPrimaryGhostPayload({ m, cleanBody, bodyMentions, flags, quotedContextInfo }) {
    if (flags.pollMode) {
        const parts = cleanBody.split('|').map(s => s.trim()).filter(Boolean)
        if (parts.length < 3) {
            throw new Error(`Formato de encuesta inválido. Usa:\n*-poll Pregunta | Opción 1 | Opción 2*`)
        }
        const name = parts[0]
        const values = parts.slice(1)
        if (values.length > MAX_POLL_OPTIONS) {
            throw new Error(`WhatsApp solo permite un máximo de ${MAX_POLL_OPTIONS} opciones en una encuesta.`)
        }
        return {
            poll: { name, values, selectableCount: 1 },
            ...(bodyMentions.length > 0 ? { mentions: bodyMentions } : {}),
            ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
        }
    }

    const source = resolveMediaOrRichSource(m)
    const shouldForceQuoteOnly = Boolean(
        flags.forceQuote &&
        source?.sourceType === 'quoted' &&
        cleanBody
    )

    // Si usó -q con texto nuevo citando otro mensaje que NO es media propia del comando, responder con texto + burbuja de cita
    if (shouldForceQuoteOnly && !['imageMessage', 'videoMessage', 'documentMessage'].includes(source.mtype)) {
        return {
            text: cleanBody,
            ...(bodyMentions.length > 0 ? { mentions: bodyMentions } : {}),
            ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
        }
    }

    if (source) {
        const { mtype, node } = source

        if (mtype === 'imageMessage' || mtype === 'videoMessage' || mtype === 'ptvMessage' || mtype === 'audioMessage' || mtype === 'stickerMessage' || mtype === 'documentMessage') {
            const buffer = await downloadSourceBuffer(source, m.quoted)
            if (!buffer || buffer.length === 0) {
                throw new Error('No se pudo descargar el archivo multimedia.')
            }

            if (mtype === 'imageMessage') {
                return {
                    image: buffer,
                    caption: cleanBody || (!flags.forceQuote && node?.caption ? node.caption : ''),
                    mentions: bodyMentions,
                    viewOnce: flags.viewOnce,
                    ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
                }
            }

            if (mtype === 'videoMessage' || mtype === 'ptvMessage') {
                const isPtv = Boolean(flags.ptv || mtype === 'ptvMessage' || node?.ptv)
                return {
                    video: buffer,
                    ptv: isPtv,
                    gifPlayback: !isPtv && Boolean(node?.gifPlayback),
                    mimetype: node?.mimetype || 'video/mp4',
                    caption: isPtv ? '' : (cleanBody || (!flags.forceQuote && node?.caption ? node.caption : '')),
                    mentions: isPtv ? [] : bodyMentions,
                    viewOnce: !isPtv && flags.viewOnce,
                    ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
                }
            }

            if (mtype === 'audioMessage') {
                return {
                    audio: buffer,
                    ptt: Boolean(node?.ptt),
                    mimetype: node?.mimetype || (node?.ptt ? 'audio/ogg; codecs=opus' : 'audio/mp4'),
                    ...(Number(node?.seconds) > 0 ? { seconds: Number(node.seconds) } : {}),
                    ...(node?.waveform ? { waveform: node.waveform } : {}),
                    mentions: bodyMentions,
                    viewOnce: flags.viewOnce,
                    ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
                }
            }

            if (mtype === 'stickerMessage') {
                return {
                    sticker: buffer,
                    isAnimated: Boolean(node?.isAnimated),
                    mentions: bodyMentions,
                    ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
                }
            }

            if (mtype === 'documentMessage') {
                return {
                    document: buffer,
                    fileName: node?.fileName || 'archivo',
                    mimetype: node?.mimetype || 'application/octet-stream',
                    caption: cleanBody || (!flags.forceQuote && node?.caption ? node.caption : ''),
                    mentions: bodyMentions,
                    ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
                }
            }
        }

        if (mtype === 'locationMessage' || mtype === 'liveLocationMessage') {
            return {
                location: {
                    degreesLatitude: node.degreesLatitude,
                    degreesLongitude: node.degreesLongitude,
                    ...(node.name ? { name: node.name } : {}),
                    ...(node.address ? { address: node.address } : {})
                },
                ...(bodyMentions.length > 0 ? { mentions: bodyMentions } : {}),
                ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
            }
        }

        if (mtype === 'contactMessage' && node?.vcard) {
            return {
                contacts: {
                    displayName: node.displayName || 'Contacto',
                    contacts: [{ displayName: node.displayName || 'Contacto', vcard: node.vcard }]
                },
                ...(bodyMentions.length > 0 ? { mentions: bodyMentions } : {}),
                ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
            }
        }

        if (mtype === 'contactsArrayMessage' && Array.isArray(node?.contacts) && node.contacts.length > 0) {
            return {
                contacts: {
                    displayName: node.displayName || 'Contactos',
                    contacts: node.contacts.map(c => ({ displayName: c.displayName || 'Contacto', vcard: c.vcard }))
                },
                ...(bodyMentions.length > 0 ? { mentions: bodyMentions } : {}),
                ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
            }
        }

        if ((mtype === 'pollCreationMessage' || mtype === 'pollCreationMessageV2' || mtype === 'pollCreationMessageV3') && !cleanBody) {
            return {
                poll: {
                    name: node?.name || 'Encuesta',
                    values: (node?.options || []).map(o => o.optionName).filter(Boolean),
                    selectableCount: Number(node?.selectableOptionsCount || 1)
                },
                ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
            }
        }
    }

    const quotedText = m.quoted ? String(m.quoted.text || m.quoted.caption || '').trim() : ''
    const finalText = cleanBody || (!flags.forceQuote ? quotedText : '')
    if (!finalText) {
        return null
    }

    return {
        text: finalText,
        ...(bodyMentions.length > 0 ? { mentions: bodyMentions } : {}),
        ...(quotedContextInfo ? { contextInfo: quotedContextInfo } : {})
    }
}

function buildHelpMessage(usedPrefix, command) {
    const cmd = usedPrefix + command
    return (
        `*₊˚ ✧ ‿︵‿୨ 👻 ୧‿︵‿ ✧ ˚₊*\n` +
        ` 👻 \`\`\`MENSAJE FANTASMA PRO\`\`\` 👻\n\n` +
        ` *Destinatarios:*\n` +
        ` ⌲ ${cmd} @usuario <texto>\n` +
        ` ⌲ *(Cita a alguien)* ${cmd} <texto>\n` +
        ` ⌲ *Todos menos X:* ${cmd} -ex @user <texto>\n` +
        ` ⌲ *Solo admins:* ${cmd} -admins <texto>\n` +
        ` ⌲ *Solo tú (nota):* ${cmd} -yo <texto>\n\n` +
        ` *Sigilo y Extras:*\n` +
        ` ⌲ *-ciego* → Ni tú lo ves tras enviarse\n` +
        ` ⌲ *-1v* → Foto / video / audio Ver una vez\n` +
        ` ⌲ *-ptv* → Convierte video en nota circular\n` +
        ` ⌲ *-t 30s* → Se autodestruye (3s a 10m)\n` +
        ` ⌲ *-q* → Cita el mensaje respondido dentro del ghost\n` +
        ` ⌲ *-movil* / *-web* → Solo teléfono o PC/Web\n` +
        ` ⌲ *-poll* Pregunta | Op 1 | Op 2 → Encuesta secreta\n` +
        ` ⌲ *Dual (||):* ${cmd} @Ana Secreto || Público\n` +
        ` ⌲ *-keep* → No borra tu comando original\n\n` +
        `> ✧ Soporta texto, fotos, videos, audios/PTT, stickers, docs, ubicación y contactos ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ 👻 ୧‿︵‿ ✧ ˚₊*`
    )
}

function scheduleAutoDelete(conn, chatJid, messageId, addressingMode, ttlSeconds) {
    if (!messageId || !ttlSeconds || ttlSeconds <= 0) return
    const preferLid = addressingMode === 'lid'
    const rawParticipant = preferLid
        ? (conn.user?.lid || conn.authState?.creds?.me?.lid || conn.user?.jid || conn.user?.id)
        : (conn.user?.jid || conn.user?.id || conn.authState?.creds?.me?.id)
    const participant = rawParticipant ? normalizeJid(conn, rawParticipant) : undefined

    const key = {
        remoteJid: chatJid,
        fromMe: true,
        id: messageId,
        ...(participant ? { participant } : {})
    }

    const timer = setTimeout(() => {
        conn.sendMessage(chatJid, { delete: key }).catch(() => {})
    }, ttlSeconds * 1000)
    timer.unref?.()
}

var handler = async (m, { conn, text, participants, usedPrefix, command, isBotAdmin }) => {
    const hasOwnMedia = Boolean(
        resolveMediaOrRichSource(m)?.sourceType === 'self'
    )

    if (!text?.trim() && !m.quoted && !hasOwnMedia) {
        return m.reply(buildHelpMessage(usedPrefix, command))
    }

    const { flags, remainingText } = parseGhostArgs(text || '')

    if (flags.help) {
        return m.reply(buildHelpMessage(usedPrefix, command))
    }

    if (flags.invalidTtl !== null) {
        return m.reply(`❌ Duración inválida \`${flags.invalidTtl}\`. Usa por ejemplo \`-t 15s\` o \`-t 2m\` (entre ${MIN_TTL_SECONDS}s y ${MAX_TTL_SECONDS}s).`)
    }

    if (flags.ttlSeconds !== null && (flags.ttlSeconds < MIN_TTL_SECONDS || flags.ttlSeconds > MAX_TTL_SECONDS)) {
        return m.reply(`❌ El tiempo de autodestrucción debe estar entre *${MIN_TTL_SECONDS}s* y *${MAX_TTL_SECONDS}s* (10 minutos).`)
    }

    if (flags.audience === 'self' && flags.blind) {
        return m.reply('❌ No puedes combinar `-yo` y `-ciego` al mismo tiempo: nadie podría ver el mensaje.')
    }

    if (flags.audience === 'self' && flags.mode === 'exclude') {
        return m.reply('❌ No puedes usar `-ex` junto con `-yo`. Usa `-ciego` o menciona a otros usuarios con `-ex`.')
    }

    // ── 1. Asegurar lista de participantes del grupo ────────────────────────
    let groupParticipants = Array.isArray(participants) && participants.length > 0 ? participants : []
    if (groupParticipants.length === 0 && typeof conn.groupMetadata === 'function') {
        try {
            const meta = global.groupMetadataCache?.get?.(m.chat) || await conn.groupMetadata(m.chat)
            if (Array.isArray(meta?.participants)) groupParticipants = meta.participants
        } catch {}
    }

    const participantIndex = buildParticipantIndex(groupParticipants)
    const ownBotIds = getOwnBotIdentitySet(conn)
    const senderRecord = await resolveGroupMember(m.sender, participantIndex, groupParticipants, conn)
    const senderSendJid = senderRecord?.sendJid || normalizeJid(conn, m.sender)
    const senderIsOwnBot = isOwnBotJid(ownBotIds, m.sender)

    // ── 2. Resolver destinatarios según audiencia o menciones/cita ──────────
    const rawMentions = Array.isArray(m.mentionedJid) ? m.mentionedJid.map(j => normalizeJid(conn, j)).filter(Boolean) : []
    const nonBotMentions = rawMentions.filter(j => !isOwnBotJid(ownBotIds, j))

    let resolvedTargets = []
    const removedMentionJids = new Set()

    if (flags.audience === 'self') {
        resolvedTargets = [senderSendJid]
    } else if (flags.audience === 'admins') {
        const adminTargets = participantIndex.entries
            .filter(e => e.admin === 'admin' || e.admin === 'superadmin')
            .map(e => e.sendJid)
            .filter(j => !isOwnBotJid(ownBotIds, j))
        if (adminTargets.length === 0) {
            return m.reply('❌ No se detectaron administradores activos en la metadata de este grupo.')
        }
        resolvedTargets = [...new Set(adminTargets)]
    } else if (flags.audience === 'owner') {
        const superAdmin = participantIndex.entries.find(e => e.admin === 'superadmin')
        if (!superAdmin) {
            return m.reply('❌ No se encontró al creador/superadmin en los participantes de este grupo.')
        }
        resolvedTargets = [superAdmin.sendJid]
    } else if (nonBotMentions.length > 0) {
        const resolvedRecords = []
        for (const jid of nonBotMentions) {
            const rec = await resolveGroupMember(jid, participantIndex, groupParticipants, conn)
            if (rec) {
                resolvedRecords.push(rec)
                resolvedTargets.push(rec.sendJid)
                removedMentionJids.add(jid)
            }
        }
        resolvedTargets = [...new Set(resolvedTargets)]
        if (resolvedTargets.length === 0) {
            return m.reply('❌ Ninguno de los usuarios mencionados pertenece a este grupo.')
        }
        // Limpiar del texto las @menciones que fueron usadas como target
        var targetRecordsForCleaning = resolvedRecords
    } else if (rawMentions.length > 0 && nonBotMentions.length === 0) {
        return m.reply('❌ No puedes enviar un fantasma únicamente al bot actual. Menciona a uno o más miembros del grupo o usa `-admins` / `-yo`.')
    } else if (m.quoted?.sender) {
        if (isOwnBotJid(ownBotIds, m.quoted.sender)) {
            return m.reply('❌ Citaste un mensaje del propio bot. Menciona `@usuario` o usa `-admins` / `-yo` para elegir quién lo verá.')
        }
        const quotedMember = await resolveGroupMember(m.quoted.sender, participantIndex, groupParticipants, conn)
        if (!quotedMember) {
            return m.reply('❌ El autor del mensaje citado ya no pertenece a este grupo.')
        }
        resolvedTargets = [quotedMember.sendJid]
    } else {
        return m.reply(buildHelpMessage(usedPrefix, command))
    }

    // Limpiar tokens de @target del cuerpo solo en modo por menciones (en -admins/-yo/-owner son menciones útiles del cuerpo!)
    const workingText = (flags.audience === 'targets' && removedMentionJids.size > 0)
        ? cleanMentionTokens(remainingText, targetRecordsForCleaning || [], [...removedMentionJids])
        : remainingText

    // ── 3. Validar exclusión y detección de modo Dual (||) ──────────────────
    if (flags.mode === 'exclude') {
        const excludedUserKeys = new Set()
        for (const t of resolvedTargets) {
            const clean = stripDevice(t)
            excludedUserKeys.add(clean)
            excludedUserKeys.add(clean.split('@')[0])
            const rec = participantIndex.byKey.get(clean)
            if (rec) {
                for (const k of rec.aliasKeys) excludedUserKeys.add(k)
            }
        }
        const remainingMembers = participantIndex.entries.filter(e => {
            if (isOwnBotJid(ownBotIds, e.sendJid)) return false
            for (const k of e.aliasKeys) {
                if (excludedUserKeys.has(k)) return false
            }
            return true
        })
        if (remainingMembers.length === 0) {
            return m.reply('❌ Con esa exclusión no quedaría ningún otro miembro del grupo para ver el mensaje.')
        }
    }

    // Modo Dual/Polimórfico cuando existe `||` fuera de `-poll`
    let isDualMode = false
    let leftText = workingText
    let rightText = ''
    if (!flags.pollMode && workingText.includes('||')) {
        const splitIdx = workingText.indexOf('||')
        leftText = workingText.slice(0, splitIdx).trim()
        rightText = workingText.slice(splitIdx + 2).trim()
        if (rightText && (leftText || hasOwnMedia || m.quoted)) {
            isDualMode = true
        }
    }

    const quotedContextInfo = flags.forceQuote ? buildQuotedContextInfo(m.quoted, conn) : null
    const bodyMentions = getExtraRemainingMentions(leftText, rawMentions, removedMentionJids, conn)
    const rightMentions = isDualMode ? getExtraRemainingMentions(rightText, rawMentions, removedMentionJids, conn) : []

    let primaryContent
    try {
        primaryContent = await buildPrimaryGhostPayload({
            m,
            cleanBody: leftText,
            bodyMentions,
            flags,
            quotedContextInfo
        })
    } catch (buildErr) {
        return m.reply(`❌ ${buildErr?.message || buildErr}`)
    }

    if (!primaryContent) {
        return m.reply('❌ Escribe el contenido a enviar, usa `-poll`, o cita/adjunta multimedia.')
    }

    // ── 4. Enviar mediante motor sPR / Polimórfico ──────────────────────────
    const hasHeavyMedia = Boolean(primaryContent.image || primaryContent.video || primaryContent.audio || primaryContent.document || primaryContent.sticker)
    if (hasHeavyMedia) {
        try { await m.react('⏳') } catch {}
    }

    try {
        let sendResult

        if (isDualMode) {
            if (flags.mode === 'exclude') {
                // Excluidos ven la parte derecha (señuelo); resto del grupo ve la parte izquierda
                const senderIncludedWithExcluded = !flags.blind && senderIsOwnBot && resolvedTargets.some(t => stripDevice(t) === stripDevice(senderSendJid))
                sendResult = await sendPolymorphicGhost(
                    conn,
                    m.chat,
                    [
                        {
                            mode: 'exclude',
                            targets: resolvedTargets,
                            content: primaryContent,
                            targetMe: !flags.blind && senderIsOwnBot && !senderIncludedWithExcluded
                        },
                        {
                            mode: 'include',
                            targets: resolvedTargets,
                            content: { text: rightText, ...(rightMentions.length ? { mentions: rightMentions } : {}) },
                            targetMe: senderIncludedWithExcluded
                        }
                    ],
                    { deviceMode: flags.deviceMode }
                )
            } else {
                const secretTargets = flags.blind
                    ? resolvedTargets
                    : [...new Set([...resolvedTargets, senderSendJid])]
                const senderSeesSecret = !flags.blind && senderIsOwnBot

                sendResult = await sendPolymorphicGhost(
                    conn,
                    m.chat,
                    [
                        {
                            mode: 'include',
                            targets: secretTargets,
                            content: primaryContent,
                            targetMe: senderSeesSecret
                        },
                        {
                            mode: 'exclude',
                            targets: secretTargets,
                            content: { text: rightText, ...(rightMentions.length ? { mentions: rightMentions } : {}) },
                            targetMe: false
                        }
                    ],
                    { deviceMode: flags.deviceMode }
                )
            }
        } else if (flags.mode === 'exclude') {
            sendResult = await sendGhostToGroup(conn, m.chat, resolvedTargets, primaryContent, {
                mode: 'exclude',
                hideDecryptFail: true,
                deviceMode: flags.deviceMode,
                targetMe: flags.blind ? false : senderIsOwnBot
            })
        } else {
            const targetsToInclude = flags.blind
                ? resolvedTargets
                : [...new Set([...resolvedTargets, senderSendJid])]

            sendResult = await sendGhostToGroup(conn, m.chat, targetsToInclude, primaryContent, {
                mode: 'include',
                hideDecryptFail: true,
                deviceMode: flags.deviceMode,
                targetMe: flags.blind ? false : senderIsOwnBot
            })
        }

        if (!sendResult?.success || !sendResult?.messageId) {
            return m.reply('❌ No se pudo entregar el mensaje fantasma.')
        }

        if (flags.ttlSeconds) {
            scheduleAutoDelete(conn, m.chat, sendResult.messageId, sendResult.addressingMode, flags.ttlSeconds)
        }

        try {
            await m.react(flags.viewOnce ? '🫧' : (flags.ttlSeconds ? '⏱️' : '👻'))
        } catch {}

        if (isBotAdmin && !flags.keepCommand) {
            try {
                await conn.sendMessage(m.chat, { delete: m.key })
            } catch {}
        }
    } catch (err) {
        console.error('[Ghost] Error al procesar comando:', err)
        try { await m.react('❌') } catch {}
        return m.reply(`❌ No se pudo enviar el mensaje fantasma: ${err?.message || err}`)
    }
}

handler.help = [
    'ghost @usuario <texto>',
    'ghost -ex @user <texto>',
    'ghost -admins <texto>',
    'ghost -1v @usuario',
    'ghost -t 30s @usuario <texto>'
]
handler.tags = ['grupo']
handler.command = ['ghost', 'fantasma', 'susurro', 'whisper']
handler.group = true
handler.admin = false

export default handler
