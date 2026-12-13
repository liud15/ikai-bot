import { randomBytes, createCipheriv, createHmac, createHash } from 'crypto'
import { promises as fsPromises } from 'fs'
import os from 'os'
import path from 'path'
import * as BaileysModule from 'baileys'
import { patchBaileysForBotMetadata } from './meta-ai-html.js'
import { VERIFICATION_SIG_V1, VERIFICATION_CERTS_V1, BOT_JID } from './vansnowi-features.js'

const Baileys = BaileysModule.default
    ? { ...BaileysModule, ...BaileysModule.default }
    : BaileysModule

const {
    proto,
    generateWAMessageFromContent,
    downloadContentFromMessage,
    prepareWAMessageMedia,
    encryptedStream,
    getMediaKeys,
    MEDIA_PATH_MAP,
    MEDIA_HKDF_KEY_MAPPING,
    extractMessageContent,
    normalizeMessageContent,
    getContentType,
    jidNormalizedUser,
    areJidsSameUser,
    generateMessageIDV2
} = Baileys

if (MEDIA_PATH_MAP && !MEDIA_PATH_MAP['sticker-pack']) {
    MEDIA_PATH_MAP['sticker-pack'] = '/mms/sticker-pack'
}
if (MEDIA_PATH_MAP && !MEDIA_PATH_MAP['sticker-pack-thumbnail']) {
    MEDIA_PATH_MAP['sticker-pack-thumbnail'] = '/mms/thumbnail-sticker-pack'
}
if (MEDIA_HKDF_KEY_MAPPING && !MEDIA_HKDF_KEY_MAPPING['sticker-pack']) {
    MEDIA_HKDF_KEY_MAPPING['sticker-pack'] = 'Sticker Pack'
}
if (MEDIA_HKDF_KEY_MAPPING && !MEDIA_HKDF_KEY_MAPPING['sticker-pack-thumbnail']) {
    MEDIA_HKDF_KEY_MAPPING['sticker-pack-thumbnail'] = 'Sticker Pack Thumbnail'
}

const MAX_INSPECTOR_CACHE = 600

// Metadatos no-contenido que nunca identifican por sí solos el tipo principal del mensaje
export const META_ENVELOPE_KEYS = new Set([
    'senderKeyDistributionMessage',
    'messageContextInfo',
    'undefined'
])

// Envoltorios transparentes / contenedores conocidos de WhatsApp Baileys v7
export const WRAPPER_CONTAINERS = [
    'ephemeralMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'documentWithCaptionMessage',
    'editedMessage',
    'associatedChildMessage',
    'deviceSentMessage',
    'groupStatusMessage',
    'groupStatusMessageV2',
    'botForwardedMessage',
    'eventCoverImage',
    'audioStickerMessage',
    'audioStickerPackMessage',
    'futureProofMessage'
]

// Tipos de nodo sin el sufijo *Message pero válidos como cuerpo de mensaje proto.Message
export const KNOWN_NON_MESSAGE_SUFFIX_TYPES = new Set([
    'conversation',
    'eventCoverImage',
    'statusAddYours',
    'call',
    'chat'
])

// Getters enumerables añadidos por lib/simple.js en m.quoted que NO forman parte de proto.Message
const SIMPLE_JS_QUOTED_NOISE = new Set([
    'mtype',
    'mediaMessage',
    'mediaType',
    'id',
    'chat',
    'isBaileys',
    'sender',
    'fromMe',
    'text',
    'mentionedJid',
    'name',
    'vM',
    'fakeObj',
    'download',
    'getQuotedObj',
    'quoted',
    'react',
    'reply',
    'copy',
    'forward',
    'copyNForward',
    'delete',
    '_text',
    'msg',
    'undefined'
])

const MEDIA_SHORT_MAP = {
    imageMessage: 'image',
    videoMessage: 'video',
    audioMessage: 'audio',
    stickerMessage: 'sticker',
    documentMessage: 'document',
    ptvMessage: 'video'
}

function getInspectorStore() {
    if (!global._inspectorMsgCache) {
        global._inspectorMsgCache = {
            records: new Map(),     // `${normChat}::${id}` -> InspectorRecord
            byId: new Map(),        // id -> Set<recordKey>
            byParentId: new Map()   // parentId -> Set<recordKey>
        }
    }
    return global._inspectorMsgCache
}

export function makeUUID() {
    if (typeof globalThis.crypto?.randomUUID === 'function') {
        return globalThis.crypto.randomUUID()
    }
    return [8, 4, 4, 4, 12].map(n =>
        Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    ).join('-')
}

function safeNormalizeJid(jid) {
    if (!jid || typeof jid !== 'string') return ''
    try {
        if (typeof jidNormalizedUser === 'function') {
            return jidNormalizedUser(jid)
        }
    } catch (_) {}
    return jid.replace(/:\d+(?=@)/, '')
}

function safeDecodeJid(conn, jid) {
    if (!jid || typeof jid !== 'string') return ''
    try {
        if (typeof conn?.decodeJid === 'function') {
            return conn.decodeJid(jid) || jid
        }
    } catch (_) {}
    return safeNormalizeJid(jid)
}

/**
 * Copia superficial segura de un objeto proto.Message para evitar que mutaciones
 * posteriores (ej. `delete message.messageContextInfo` en pushMessage) destruyan
 * campos críticos del caché del inspector.
 */
export function cloneMessageShell(message) {
    if (!message || typeof message !== 'object') return message
    const copy = {}
    for (const key of Object.keys(message)) {
        if (key === 'undefined') continue
        const val = message[key]
        if (key === 'messageContextInfo' && val && typeof val === 'object') {
            copy[key] = { ...val }
        } else {
            copy[key] = val
        }
    }
    return copy
}

/**
 * Registra un mensaje (entrante o saliente) en el caché unificado del inspector
 * sin duplicar entradas múltiples en el límite de evicción y enlazando hijos asociados
 * (como eventCoverImage para eventos).
 */
export function recordInspectorMessage(rawMsg, conn = null) {
    if (!rawMsg || typeof rawMsg !== 'object') return false
    const key = rawMsg.key || {}
    const msgId = key.id
    const message = rawMsg.message
    if (!msgId || !message || typeof message !== 'object') return false

    const store = getInspectorStore()
    const rawRemote = key.remoteJid || ''
    const normRemote = safeNormalizeJid(rawRemote) || rawRemote || 'unknown'
    const recordKey = `${normRemote}::${msgId}`

    const chatIds = new Set()
    for (const candidate of [
        rawRemote,
        normRemote,
        key.remoteJidAlt,
        safeNormalizeJid(key.remoteJidAlt || ''),
        safeDecodeJid(conn, rawRemote),
        safeDecodeJid(conn, key.remoteJidAlt || '')
    ]) {
        if (candidate && typeof candidate === 'string') {
            chatIds.add(candidate)
        }
    }

    const assoc = message?.messageContextInfo?.messageAssociation
    const parentId = assoc?.parentMessageKey?.id || ''

    const clonedMsg = cloneMessageShell(message)
    const record = {
        recordKey,
        key: {
            remoteJid: rawRemote,
            remoteJidAlt: key.remoteJidAlt || '',
            id: msgId,
            fromMe: Boolean(key.fromMe),
            participant: key.participant || '',
            participantAlt: key.participantAlt || ''
        },
        chatIds,
        message: clonedMsg,
        messageTimestamp: Number(rawMsg.messageTimestamp || Date.now()),
        parentId,
        associationType: assoc?.associationType ?? null
    }

    // Reinsertar al final para comportamiento LRU
    if (store.records.has(recordKey)) {
        store.records.delete(recordKey)
    }
    store.records.set(recordKey, record)

    let idSet = store.byId.get(msgId)
    if (!idSet) {
        idSet = new Set()
        store.byId.set(msgId, idSet)
    }
    idSet.add(recordKey)

    if (parentId) {
        let childSet = store.byParentId.get(parentId)
        if (!childSet) {
            childSet = new Set()
            store.byParentId.set(parentId, childSet)
        }
        childSet.add(recordKey)
    }

    while (store.records.size > MAX_INSPECTOR_CACHE) {
        const oldestKey = store.records.keys().next().value
        if (!oldestKey) break
        const evicted = store.records.get(oldestKey)
        store.records.delete(oldestKey)
        if (evicted?.key?.id) {
            const s = store.byId.get(evicted.key.id)
            if (s) {
                s.delete(oldestKey)
                if (s.size === 0) store.byId.delete(evicted.key.id)
            }
        }
        if (evicted?.parentId) {
            const p = store.byParentId.get(evicted.parentId)
            if (p) {
                p.delete(oldestKey)
                if (p.size === 0) store.byParentId.delete(evicted.parentId)
            }
        }
    }
    return true
}

function isSameConversation(candidateJids, entryChatJids, targetParticipant = '') {
    if (!candidateJids || candidateJids.size === 0) return false
    for (const c of candidateJids) {
        if (entryChatJids.has(c)) return true
    }
    // Para grupos, exigir coincidencia explícita del @g.us (nunca mezclar grupos distintos)
    const isGroupTarget = [...candidateJids].some(j => j.endsWith('@g.us'))
    if (isGroupTarget) return false

    // En chats privados LID <-> PN, permitir coincidencia con participante citado si comparte usuario
    if (targetParticipant) {
        const pNorm = safeNormalizeJid(targetParticipant)
        if (entryChatJids.has(pNorm) || entryChatJids.has(targetParticipant)) return true
    }
    return false
}

async function buildChatCandidateSet(conn, m) {
    const set = new Set()
    const rawList = [
        m?.chat,
        m?.key?.remoteJid,
        m?.key?.remoteJidAlt,
        m?.quoted?.chat
    ]
    for (const jid of rawList) {
        if (!jid || typeof jid !== 'string') continue
        set.add(jid)
        set.add(safeNormalizeJid(jid))
        const dec = safeDecodeJid(conn, jid)
        if (dec) set.add(dec)
        try {
            if (jid.endsWith('@lid') && conn?.signalRepository?.lidMapping?.getPNForLID) {
                const pn = await conn.signalRepository.lidMapping.getPNForLID(jid).catch(() => null)
                if (pn) set.add(safeNormalizeJid(pn))
            } else if (jid.endsWith('@s.whatsapp.net') && conn?.signalRepository?.lidMapping?.getLIDForPN) {
                const lid = await conn.signalRepository.lidMapping.getLIDForPN(jid).catch(() => null)
                if (lid) set.add(safeNormalizeJid(lid))
            }
        } catch (_) {}
    }
    set.delete('')
    return set
}

/**
 * Busca el mensaje original en todos los stores locales respetando estrictamente
 * el aislamiento de conversación (evitando fugas entre grupos distintos).
 */
export async function lookupInspectorMessage(conn, m, targetId, targetParticipant = '') {
    if (!targetId) return null
    const chatCandidates = await buildChatCandidateSet(conn, m)
    const store = getInspectorStore()

    // 1. Caché unificado del inspector (clave directa y por ID aislado por chat)
    for (const chat of chatCandidates) {
        const direct = store.records.get(`${chat}::${targetId}`)
        if (direct?.message && isMeaningfulMessageObj(direct.message)) {
            return { message: direct.message, key: direct.key, source: 'inspectorCache' }
        }
    }
    const idKeys = store.byId.get(targetId)
    if (idKeys) {
        for (const rk of idKeys) {
            const rec = store.records.get(rk)
            if (!rec?.message) continue
            if (isSameConversation(chatCandidates, rec.chatIds, targetParticipant) && isMeaningfulMessageObj(rec.message)) {
                return { message: rec.message, key: rec.key, source: 'inspectorCache' }
            }
        }
    }

    // 2. global._msgCache (aislado al chat actual y aliases válidos)
    if (global._msgCache) {
        for (const chat of chatCandidates) {
            for (const cKey of [
                `${chat}:${targetId}`,
                targetParticipant ? `${chat}:${safeNormalizeJid(targetParticipant)}:${targetId}` : '',
                `${chat}:${targetParticipant}:${targetId}`
            ]) {
                if (!cKey) continue
                const entry = global._msgCache.get(cKey)
                if (entry?.message && isMeaningfulMessageObj(entry.message)) {
                    return { message: entry.message, key: entry.key, source: 'globalMsgCache' }
                }
            }
        }
        // Revisión por values solo dentro de la misma conversación
        for (const entry of global._msgCache.values()) {
            if (entry?.key?.id !== targetId || !entry?.message) continue
            const entryChats = new Set([
                entry.key.remoteJid,
                safeNormalizeJid(entry.key.remoteJid || ''),
                entry.key.remoteJidAlt,
                safeNormalizeJid(entry.key.remoteJidAlt || '')
            ].filter(Boolean))
            if (isSameConversation(chatCandidates, entryChats, targetParticipant) && isMeaningfulMessageObj(entry.message)) {
                return { message: entry.message, key: entry.key, source: 'globalMsgCache' }
            }
        }
    }

    // 3. Store propio de SubBot (conn._msgStore)
    if (conn?._msgStore instanceof Map) {
        for (const chat of chatCandidates) {
            const entry = conn._msgStore.get(`${chat}:${targetId}`)
            if (entry?.message && isMeaningfulMessageObj(entry.message)) {
                return { message: entry.message, key: { remoteJid: chat, id: targetId, fromMe: entry.fromMe }, source: 'subbotStore' }
            }
        }
    }

    // 4. Store legado en conn.chats[chat].messages / conn.loadMessage
    for (const chat of chatCandidates) {
        const chatMsg = conn?.chats?.[chat]?.messages?.[targetId]
        if (chatMsg?.message && isMeaningfulMessageObj(chatMsg.message)) {
            return { message: chatMsg.message, key: chatMsg.key, source: 'chatsStore' }
        }
    }
    if (typeof conn?.loadMessage === 'function') {
        try {
            const loaded = await conn.loadMessage(targetId)
            if (loaded?.message && isMeaningfulMessageObj(loaded.message)) {
                const entryChats = new Set([
                    loaded.key?.remoteJid,
                    safeNormalizeJid(loaded.key?.remoteJid || '')
                ].filter(Boolean))
                if (entryChats.size === 0 || isSameConversation(chatCandidates, entryChats, targetParticipant)) {
                    return { message: loaded.message, key: loaded.key, source: 'loadMessage' }
                }
            }
        } catch (_) {}
    }

    return null
}

/**
 * Busca mensajes hijos asociados a un mensaje padre (ej. portada `eventCoverImage` de un evento).
 */
export async function lookupAssociatedChildren(conn, m, parentId) {
    if (!parentId) return []
    const store = getInspectorStore()
    const chatCandidates = await buildChatCandidateSet(conn, m)
    const results = []
    const childKeys = store.byParentId.get(parentId)
    if (childKeys) {
        for (const rk of childKeys) {
            const rec = store.records.get(rk)
            if (!rec?.message) continue
            if (isSameConversation(chatCandidates, rec.chatIds)) {
                results.push(rec)
            }
        }
    }
    return results
}

export function isLong(obj) {
    if (!obj || typeof obj !== 'object') return false
    return (
        'low' in obj &&
        'high' in obj &&
        typeof obj.low === 'number' &&
        typeof obj.high === 'number' &&
        ('unsigned' in obj || obj.constructor?.name === 'Long')
    )
}

function decodeLong(obj) {
    if (typeof obj.toNumber === 'function') {
        try {
            const n = obj.toNumber()
            if (Number.isSafeInteger(n)) return n
        } catch (_) {}
    }
    const u = Boolean(obj.unsigned)
    const low = obj.low >>> 0
    const high = u ? (obj.high >>> 0) : (obj.high | 0)
    const big = (BigInt(high) << 32n) + BigInt(low)
    if (big <= BigInt(Number.MAX_SAFE_INTEGER) && big >= BigInt(Number.MIN_SAFE_INTEGER)) {
        return Number(big)
    }
    return big.toString()
}

function reviveByteLike(val) {
    if (!val) return null
    if (Buffer.isBuffer(val)) return val
    if (val instanceof Uint8Array) {
        return Buffer.from(val.buffer, val.byteOffset, val.byteLength)
    }
    if (typeof val === 'object' && val.type === 'Buffer' && Array.isArray(val.data)) {
        return Buffer.from(val.data)
    }
    if (typeof val === 'object' && !Array.isArray(val)) {
        const keys = Object.keys(val)
        if (
            keys.length >= 4 &&
            keys[0] === '0' &&
            keys.every((k, idx) => k === String(idx) && Number.isInteger(val[k]) && val[k] >= 0 && val[k] <= 255)
        ) {
            return Buffer.from(keys.map(k => val[k]))
        }
    }
    return null
}

/**
 * Verifica si un objeto de proto.Message tiene al menos un campo de contenido real
 * más allá de `senderKeyDistributionMessage`, `messageContextInfo` o `"undefined"`.
 */
export function isMeaningfulMessageObj(obj) {
    if (!obj || typeof obj !== 'object') return false
    const keys = Object.keys(obj).filter(k => !META_ENVELOPE_KEYS.has(k) && obj[k] !== undefined && obj[k] !== null)
    if (keys.length > 0) return true
    // Un mensaje solo con messageContextInfo.botMetadata o messageAssociation sigue siendo inspeccionable
    const mci = obj.messageContextInfo
    if (mci && (mci.botMetadata || mci.messageAssociation)) return true
    return false
}

/**
 * Convierte cualquier instancia Protobuf / Baileys en un objeto JS plano limpio:
 * - Usa Set de ancestros activos (sin corromper referencias compartidas)
 * - Preserva Buffers y Uint8Arrays como Buffer reales
 * - Decodifica Protobuf Longs con precisión
 * - Nunca propaga claves `"undefined"` ni valores `undefined`
 */
export function protobufToPlain(obj, ancestors = new WeakSet(), { isRoot = true } = {}) {
    if (obj === null || obj === undefined) return obj
    if (typeof obj !== 'object') return obj

    const asBuf = reviveByteLike(obj)
    if (asBuf) return asBuf
    if (isLong(obj)) return decodeLong(obj)

    if (ancestors.has(obj)) return undefined
    ancestors.add(obj)

    try {
        if (Array.isArray(obj)) {
            return obj.map(item => protobufToPlain(item, ancestors, { isRoot: false })).filter(v => v !== undefined)
        }

        const out = {}
        const keys = Object.keys(obj)
        for (const key of keys) {
            if (!key || key === 'undefined' || key.startsWith('$')) continue
            let val
            try {
                val = obj[key]
            } catch (_) {
                continue
            }
            if (val === undefined || val === null || typeof val === 'function') continue
            const converted = protobufToPlain(val, ancestors, { isRoot: false })
            if (converted !== undefined) {
                out[key] = converted
            }
        }

        if (isRoot && 'undefined' in out) {
            delete out['undefined']
        }
        return out
    } finally {
        ancestors.delete(obj)
    }
}

/**
 * Determina el primer contenido real (excluyendo messageContextInfo / senderKeyDistributionMessage)
 * dando soporte también a tipos sin sufijo *Message como `eventCoverImage` o `call`.
 */
export function pickPrimaryMessageKey(msgObj) {
    if (!msgObj || typeof msgObj !== 'object') return ''
    const keys = Object.keys(msgObj).filter(k => !META_ENVELOPE_KEYS.has(k) && msgObj[k] != null)
    if (keys.length === 0) {
        if (msgObj.messageContextInfo?.botMetadata) return 'messageContextInfo'
        return ''
    }
    if (typeof getContentType === 'function') {
        const byBaileys = getContentType(msgObj)
        if (byBaileys && byBaileys !== 'undefined' && msgObj[byBaileys] != null) return byBaileys
    }
    return (
        keys.find(k => KNOWN_NON_MESSAGE_SUFFIX_TYPES.has(k) || k.endsWith('Message')) ||
        keys[0]
    )
}

function getQuotedContextFromParent(m) {
    const parentMsg = m?.message || {}
    const outerKey = pickPrimaryMessageKey(parentMsg)
    if (outerKey && parentMsg[outerKey]?.contextInfo) {
        return parentMsg[outerKey].contextInfo
    }
    if (typeof normalizeMessageContent === 'function') {
        const norm = normalizeMessageContent(parentMsg)
        const normKey = pickPrimaryMessageKey(norm)
        if (normKey && norm?.[normKey]?.contextInfo) {
            return norm[normKey].contextInfo
        }
    }
    for (const val of Object.values(parentMsg)) {
        if (val && typeof val === 'object' && val.contextInfo?.stanzaId) {
            return val.contextInfo
        }
    }
    return m?.msg?.contextInfo || null
}

function reconstructFromSimpleQuotedFallback(qObj) {
    if (!qObj || typeof qObj !== 'object') return null

    // Si vM.message tiene contenido real, preferirlo antes que getters
    if (qObj.vM?.message && isMeaningfulMessageObj(qObj.vM.message)) {
        return qObj.vM.message
    }

    let realType = (typeof qObj.mtype === 'string' && qObj.mtype && qObj.mtype !== 'undefined')
        ? qObj.mtype
        : (typeof qObj.mediaType === 'string' && qObj.mediaType && qObj.mediaType !== 'undefined' ? qObj.mediaType : '')

    if (!realType) {
        if (qObj.url || qObj.directPath || qObj.mediaKey) {
            if (qObj.fileName) realType = 'documentMessage'
            else if (qObj.isAnimated !== undefined || qObj.stickerSentTs !== undefined) realType = 'stickerMessage'
            else if (qObj.seconds !== undefined && qObj.ptt !== undefined) realType = 'audioMessage'
            else if (qObj.seconds !== undefined || qObj.gifPlayback !== undefined) realType = 'videoMessage'
            else realType = 'imageMessage'
        } else if (typeof qObj.name === 'string' && qObj.startTime !== undefined) {
            realType = 'eventMessage'
        } else if (qObj.nativeFlowMessage || qObj.interactiveMessage) {
            realType = 'interactiveMessage'
        } else if (typeof qObj.text === 'string' && qObj.text.length > 0) {
            realType = 'extendedTextMessage'
        }
    }

    if (!realType || realType === 'undefined') return null

    const cleanInner = {}
    for (const key of Object.keys(qObj)) {
        if (SIMPLE_JS_QUOTED_NOISE.has(key)) continue
        const val = qObj[key]
        if (val !== undefined && typeof val !== 'function') {
            cleanInner[key] = val
        }
    }

    if (realType === 'conversation') {
        return { conversation: typeof qObj.text === 'string' ? qObj.text : (cleanInner.text || '') }
    }
    if (realType === 'extendedTextMessage' && !cleanInner.text && typeof qObj.text === 'string') {
        cleanInner.text = qObj.text
    }

    if (Object.keys(cleanInner).length === 0) return null
    return { [realType]: cleanInner }
}

/**
 * Extrae el mensaje citado más completo disponible:
 * 1) Prefiere caché completo (mismo chat, sin fugas) porque WA recorta citas de bot/eventos/interactivos
 * 2) Usa contextInfo.quotedMessage directo del mensaje padre
 * 3) Usa m.quoted.vM.message
 * 4) Reconstruye de m.quoted eliminando getters de lib/simple.js
 */
export async function extractInspectableQuoted(m, conn = null) {
    if (!m?.quoted) {
        return { ok: false, reason: 'no_quoted' }
    }

    const activeConn = conn || m.conn || global.conn
    const ci = getQuotedContextFromParent(m)
    const stanzaId = m.quoted.id || ci?.stanzaId || ''
    const participant = m.quoted.sender || ci?.participant || ''

    const cached = await lookupInspectorMessage(activeConn, m, stanzaId, participant)
    const ciQuoted = ci?.quotedMessage && isMeaningfulMessageObj(ci.quotedMessage)
        ? ci.quotedMessage
        : null
    const vmMessage = m.quoted?.vM?.message && isMeaningfulMessageObj(m.quoted.vM.message)
        ? m.quoted.vM.message
        : null

    let rawMessage = null
    let source = 'none'
    let isTruncatedQuote = false

    if (cached?.message) {
        rawMessage = cached.message
        source = cached.source
    } else if (ciQuoted) {
        rawMessage = ciQuoted
        source = 'contextQuoted'
    } else if (vmMessage) {
        rawMessage = vmMessage
        source = 'vM'
    } else {
        const reconstructed = reconstructFromSimpleQuotedFallback(m.quoted)
        if (reconstructed && isMeaningfulMessageObj(reconstructed)) {
            rawMessage = reconstructed
            source = 'mQuotedReconstructed'
        }
    }

    if (!rawMessage) {
        isTruncatedQuote = Boolean(ci?.quotedMessage || stanzaId)
        return {
            ok: false,
            reason: isTruncatedQuote ? 'empty_quoted_stub' : 'unreadable_quoted',
            isTruncatedQuote,
            stanzaId,
            participant,
            rawQuotedKeys: ci?.quotedMessage ? Object.keys(ci.quotedMessage) : []
        }
    }

    const plainMsg = protobufToPlain(rawMessage)
    if (!plainMsg || !isMeaningfulMessageObj(plainMsg)) {
        return {
            ok: false,
            reason: 'empty_plain_message',
            isTruncatedQuote: true,
            stanzaId,
            participant,
            rawQuotedKeys: Object.keys(rawMessage || {})
        }
    }

    // Heurística: si solo llegó quotedMessage sin caché y la media quedó sin mediaKey/directPath
    if (source !== 'inspectorCache' && source !== 'globalMsgCache' && source !== 'subbotStore') {
        const primary = pickPrimaryMessageKey(plainMsg)
        const inner = plainMsg[primary]
        if (MEDIA_SHORT_MAP[primary] && inner && !inner.url && !inner.directPath && !inner.mediaKey) {
            isTruncatedQuote = true
        }
    }

    const associatedChildren = stanzaId
        ? await lookupAssociatedChildren(activeConn, m, stanzaId)
        : []

    const classification = classifyMessageStructure(plainMsg, associatedChildren)

    return {
        ok: true,
        source,
        stanzaId,
        participant,
        cachedKey: cached?.key || null,
        isTruncatedQuote,
        rawMessage,
        plainMsg,
        associatedChildren,
        classification
    }
}

function collectMediaNodesRecursive(obj, path = '', acc = []) {
    if (!obj || typeof obj !== 'object' || Buffer.isBuffer(obj)) return acc
    if (Array.isArray(obj)) {
        obj.forEach((item, idx) => collectMediaNodesRecursive(item, `${path}[${idx}]`, acc))
        return acc
    }
    for (const [k, v] of Object.entries(obj)) {
        if (!v || typeof v !== 'object' || Buffer.isBuffer(v)) continue
        const nextPath = path ? `${path}.${k}` : k
        if (MEDIA_SHORT_MAP[k] && (v.url || v.directPath || v.mediaKey || v.jpegThumbnail || v.mimetype || v.fileSha256)) {
            acc.push({
                path: nextPath,
                fieldKey: k,
                mediaType: MEDIA_SHORT_MAP[k],
                hasDownloadKeys: Boolean((v.url || v.directPath) && v.mediaKey)
            })
        }
        if (k === 'productImage' && (v.url || v.directPath || v.mediaKey)) {
            acc.push({
                path: nextPath,
                fieldKey: 'productImage',
                mediaType: 'image',
                hasDownloadKeys: Boolean((v.url || v.directPath) && v.mediaKey)
            })
        }
        if (k === 'stickerPackMessage' && (v.directPath || v.mediaKey || v.fileSha256)) {
            acc.push({
                path: nextPath,
                fieldKey: 'stickerPackMessage',
                mediaType: 'sticker-pack',
                hasDownloadKeys: Boolean(v.directPath && v.mediaKey)
            })
        }
        collectMediaNodesRecursive(v, nextPath, acc)
    }
    return acc
}

/**
 * Desenvuelve capas transparentes y clasifica todos los tipos y capacidades del mensaje.
 */
export function classifyMessageStructure(plainMsg, associatedChildren = []) {
    const wrappers = []
    let cursor = plainMsg
    let depth = 0

    while (cursor && typeof cursor === 'object' && depth < 8) {
        const key = pickPrimaryMessageKey(cursor)
        if (!key) break

        if (key === 'protocolMessage' && cursor.protocolMessage?.editedMessage) {
            wrappers.push('protocolMessage.editedMessage')
            cursor = cursor.protocolMessage.editedMessage
            depth++
            continue
        }

        const inner = cursor[key]
        if (WRAPPER_CONTAINERS.includes(key) && inner && typeof inner === 'object' && inner.message && typeof inner.message === 'object') {
            wrappers.push(key)
            cursor = inner.message
            depth++
            continue
        }
        break
    }

    const outerType = pickPrimaryMessageKey(plainMsg) || 'unknown'
    const innerType = pickPrimaryMessageKey(cursor) || outerType

    const isBot = Boolean(
        plainMsg.botForwardedMessage ||
        plainMsg.richResponseMessage ||
        cursor?.richResponseMessage ||
        plainMsg.messageContextInfo?.botMetadata
    )
    const isInteractive = Boolean(
        cursor?.interactiveMessage ||
        cursor?.buttonsMessage ||
        cursor?.listMessage ||
        cursor?.templateMessage ||
        cursor?.interactiveResponseMessage ||
        plainMsg.interactiveMessage ||
        plainMsg.buttonsMessage ||
        plainMsg.listMessage ||
        plainMsg.templateMessage
    )
    const isNativeFlow = Boolean(
        cursor?.interactiveMessage?.nativeFlowMessage ||
        cursor?.interactiveMessage?.carouselMessage ||
        plainMsg.interactiveMessage?.nativeFlowMessage
    )
    const isViewOnce = wrappers.some(w => w.startsWith('viewOnce')) || Boolean(
        cursor?.[innerType]?.viewOnce
    )
    const isEphemeral = wrappers.includes('ephemeralMessage')
    const isEvent = Boolean(cursor?.eventMessage || plainMsg.eventMessage)
    const hasEventCover = Boolean(
        plainMsg.eventCoverImage ||
        associatedChildren.some(c => c.associationType === 3 || c.message?.eventCoverImage || c.message?.imageMessage)
    )
    const isPoll = /pollCreationMessage|pollUpdateMessage|pollResultSnapshotMessage/i.test(innerType)
    const isProduct = Boolean(cursor?.productMessage || cursor?.interactiveMessage?.header?.productMessage)
    const isGroupStatus = wrappers.includes('groupStatusMessage') || wrappers.includes('groupStatusMessageV2')
    const mediaNodes = collectMediaNodesRecursive(plainMsg)
    const isMedia = mediaNodes.length > 0

    let fileTag = outerType
    if (wrappers.length > 0 && innerType && innerType !== outerType) {
        const shortWrap = outerType.replace(/Message(V2)?(Extension)?$/, '')
        fileTag = `${shortWrap}_${innerType}`
    }
    fileTag = String(fileTag || 'message').replace(/[^a-zA-Z0-9_-]/g, '_') || 'message'

    return {
        outerType,
        innerType,
        wrappers,
        fileTag,
        flags: {
            isBot,
            isInteractive,
            isNativeFlow,
            isViewOnce,
            isEphemeral,
            isEvent,
            hasEventCover,
            isPoll,
            isProduct,
            isGroupStatus,
            isMedia
        },
        mediaNodes
    }
}

/**
 * Limpia campos transitorios de transporte entrante que rompen la re-emisión
 * o filtran claves efímeras de cifrado, preservando la estructura funcional.
 */
export function cleanPayloadForReplication(plainMsg, { unwrapEditedProtocol = true } = {}) {
    function cloneAndClean(val, keyName = '', parentKey = '') {
        if (val === null || val === undefined) return undefined
        if (Buffer.isBuffer(val)) return Buffer.from(val)
        if (Array.isArray(val)) {
            return val.map(v => cloneAndClean(v, '', keyName)).filter(v => v !== undefined)
        }
        if (typeof val !== 'object') return val

        const out = {}
        for (const [k, v] of Object.entries(val)) {
            if (!k || k === 'undefined' || v === undefined) continue
            if (k === 'senderKeyDistributionMessage') continue
            if (k === 'deviceListMetadata' || k === 'deviceListMetadataVersion' || k === 'messageSecret' || k === 'paddingBytes' || k === 'reportingTokenVersion') {
                continue
            }
            // Limpiar metadata vieja de cita entrante dentro del contextInfo del payload
            if (keyName === 'contextInfo' && (k === 'stanzaId' || k === 'quotedMessage' || k === 'quotedAd' || k === 'disappearingMode' || k === 'participant')) {
                continue
            }
            const cleaned = cloneAndClean(v, k, keyName)
            if (cleaned !== undefined) {
                // Evitar dejar un contextInfo vacío innecesario si no tiene propiedades útiles
                if (k === 'contextInfo' && typeof cleaned === 'object' && !Array.isArray(cleaned) && Object.keys(cleaned).length === 0) {
                    continue
                }
                if (k === 'messageContextInfo' && typeof cleaned === 'object' && !Array.isArray(cleaned) && Object.keys(cleaned).length === 0) {
                    continue
                }
                out[k] = cleaned
            }
        }
        return out
    }

    let working = cloneAndClean(plainMsg) || {}

    if (unwrapEditedProtocol && working.protocolMessage?.editedMessage) {
        working = cloneMessageShell(working.protocolMessage.editedMessage)
    }

    return working
}

/**
 * Detecta y construye los `additionalNodes` exactos requeridos por WhatsApp
 * según el tipo de mensaje y si el destino es grupo o chat privado.
 */
export function detectAdditionalNodes(targetJid, classification, cleanPayload = null) {
    const isGroup = typeof targetJid === 'string' && targetJid.endsWith('@g.us')
    const flags = classification?.flags || {}

    if (flags.isBot || cleanPayload?.botForwardedMessage || cleanPayload?.richResponseMessage) {
        return []
    }

    if (flags.isEvent) {
        return [{ tag: 'meta', attrs: { event_type: 'creation' } }]
    }

    if (flags.isInteractive || flags.isNativeFlow) {
        const privacyModeTs = String(Math.floor(Date.now() / 1000))
        const bizNode = {
            tag: 'biz',
            attrs: {
                actual_actors: '2',
                host_storage: '2',
                privacy_mode_ts: privacyModeTs
            },
            content: [
                {
                    tag: 'interactive',
                    attrs: { type: 'native_flow', v: '1' },
                    content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }]
                },
                {
                    tag: 'quality_control',
                    attrs: { source_type: 'third_party' }
                }
            ]
        }
        const botNode = { tag: 'bot', attrs: { biz_bot: '1' } }
        return isGroup ? [bizNode] : [botNode, bizNode]
    }

    return []
}

async function streamToBuffer(stream) {
    const chunks = []
    for await (const chunk of stream) {
        chunks.push(chunk)
    }
    return Buffer.concat(chunks)
}

/**
 * Recorre el payload limpio y re-sube medios cifrados cuando hace falta
 * (útil cuando los tokens CDN originales caducaron o pertenecen a otro remitente/chat).
 */
export async function reuploadMediaNodesIfNeeded(conn, payload, { onlyBroken = false } = {}) {
    if (!conn || typeof conn.waUploadToServer !== 'function' || typeof downloadContentFromMessage !== 'function' || typeof prepareWAMessageMedia !== 'function') {
        return { payload, reuploadedCount: 0 }
    }

    let reuploadedCount = 0

    async function walk(obj) {
        if (!obj || typeof obj !== 'object' || Buffer.isBuffer(obj)) return
        if (Array.isArray(obj)) {
            for (const item of obj) await walk(item)
            return
        }

        for (const [k, v] of Object.entries(obj)) {
            if (!v || typeof v !== 'object' || Buffer.isBuffer(v)) continue

            if (k === 'stickerPackMessage' && v.directPath && v.mediaKey && typeof encryptedStream === 'function') {
                if (!onlyBroken) {
                    let packEncPath = null
                    let thumbEncPath = null
                    try {
                        const stream = await downloadContentFromMessage(v, 'sticker-pack')
                        const buffer = await streamToBuffer(stream)
                        if (buffer.length > 0) {
                            const encPack = await encryptedStream(buffer, 'sticker-pack')
                            packEncPath = encPack.encFilePath
                            const packUp = await conn.waUploadToServer(packEncPath, {
                                fileEncSha256B64: encPack.fileEncSha256.toString('base64'),
                                mediaType: 'sticker-pack',
                                timeoutMs: 120000
                            })
                            if (packUp?.directPath) {
                                const nextPack = {
                                    ...v,
                                    directPath: packUp.directPath,
                                    mediaKey: encPack.mediaKey,
                                    fileSha256: encPack.fileSha256,
                                    fileEncSha256: encPack.fileEncSha256,
                                    fileLength: encPack.fileLength ?? v.fileLength,
                                    mediaKeyTimestamp: Math.floor(Date.now() / 1000)
                                }
                                // Si tenía miniatura, re-subirla cifrada con la nueva mediaKey para mantener validez
                                if (v.thumbnailDirectPath && typeof getMediaKeys === 'function') {
                                    try {
                                        const thumbStream = await downloadContentFromMessage(
                                            { directPath: v.thumbnailDirectPath, mediaKey: v.mediaKey },
                                            'sticker-pack-thumbnail'
                                        )
                                        const thumbBuf = await streamToBuffer(thumbStream)
                                        if (thumbBuf.length > 0) {
                                            const { cipherKey, iv, macKey } = await getMediaKeys(encPack.mediaKey, 'sticker-pack-thumbnail')
                                            const aes = createCipheriv('aes-256-cbc', cipherKey, iv)
                                            const ct = Buffer.concat([aes.update(thumbBuf), aes.final()])
                                            const mac = createHmac('sha256', macKey).update(iv).update(ct).digest().subarray(0, 10)
                                            const encThumb = Buffer.concat([ct, mac])
                                            const encThumbSha = createHash('sha256').update(encThumb).digest()
                                            thumbEncPath = path.join(os.tmpdir(), `spthumb_${randomBytes(6).toString('hex')}-enc`)
                                            await fsPromises.writeFile(thumbEncPath, encThumb)
                                            const thumbUp = await conn.waUploadToServer(thumbEncPath, {
                                                fileEncSha256B64: encThumbSha.toString('base64'),
                                                mediaType: 'sticker-pack-thumbnail',
                                                timeoutMs: 60000
                                            })
                                            if (thumbUp?.directPath) {
                                                nextPack.thumbnailDirectPath = thumbUp.directPath
                                                nextPack.thumbnailSha256 = createHash('sha256').update(thumbBuf).digest()
                                                nextPack.thumbnailEncSha256 = encThumbSha
                                            }
                                        }
                                    } catch (_) {
                                        delete nextPack.thumbnailDirectPath
                                        delete nextPack.thumbnailSha256
                                        delete nextPack.thumbnailEncSha256
                                    }
                                }
                                obj[k] = nextPack
                                reuploadedCount++
                            }
                        }
                    } catch (_) {
                        // Conservar nodo original si la descarga CDN falló
                    } finally {
                        if (packEncPath) await fsPromises.unlink(packEncPath).catch(() => {})
                        if (thumbEncPath) await fsPromises.unlink(thumbEncPath).catch(() => {})
                    }
                }
                continue
            }

            const shortType = MEDIA_SHORT_MAP[k] || (k === 'productImage' ? 'image' : null)
            if (shortType && (v.url || v.directPath) && v.mediaKey) {
                if (!onlyBroken) {
                    try {
                        const stream = await downloadContentFromMessage(v, shortType)
                        const buffer = await streamToBuffer(stream)
                        if (buffer.length > 0) {
                            const mediaInput = {
                                [shortType]: buffer,
                                ...(v.mimetype ? { mimetype: v.mimetype } : {}),
                                ...(v.fileName ? { fileName: v.fileName } : {}),
                                ...(shortType === 'audio' && v.ptt !== undefined ? { ptt: Boolean(v.ptt) } : {}),
                                ...(k === 'ptvMessage' ? { ptv: true } : {})
                            }
                            const uploaded = await prepareWAMessageMedia(mediaInput, { upload: conn.waUploadToServer })
                            const upKey = MEDIA_SHORT_MAP[k] ? (k === 'ptvMessage' && uploaded.ptvMessage ? 'ptvMessage' : Object.keys(uploaded)[0]) : Object.keys(uploaded)[0]
                            const upNode = uploaded?.[upKey]
                            if (upNode && typeof upNode === 'object') {
                                obj[k] = {
                                    ...v,
                                    url: upNode.url,
                                    directPath: upNode.directPath,
                                    mediaKey: upNode.mediaKey,
                                    fileSha256: upNode.fileSha256,
                                    fileEncSha256: upNode.fileEncSha256,
                                    fileLength: upNode.fileLength ?? v.fileLength,
                                    mediaKeyTimestamp: upNode.mediaKeyTimestamp ?? String(Math.floor(Date.now() / 1000)),
                                    ...(upNode.jpegThumbnail && !v.jpegThumbnail ? { jpegThumbnail: upNode.jpegThumbnail } : {})
                                }
                                reuploadedCount++
                            }
                        }
                    } catch (_) {
                        // Conservar nodo original si la descarga CDN falló (p. ej. enlace ya vencido)
                    }
                }
            }

            await walk(obj[k])
        }
    }

    const cloned = cleanPayloadForReplication(payload)
    await walk(cloned)
    return { payload: cloned, reuploadedCount }
}

function ensureBotMetadataValid(payload, classification) {
    if (!classification?.flags?.isBot) return payload
    patchBaileysForBotMetadata(proto)
    if (payload.botForwardedMessage) {
        const prevMeta = payload.messageContextInfo?.botMetadata || {}
        const hasProofs = Boolean(prevMeta?.verificationMetadata?.proofs?.length)
        payload.messageContextInfo = {
            ...(payload.messageContextInfo || {}),
            deviceListMetadata: payload.messageContextInfo?.deviceListMetadata || {},
            deviceListMetadataVersion: payload.messageContextInfo?.deviceListMetadataVersion || 2,
            botMetadata: {
                ...prevMeta,
                messageDisclaimerText: prevMeta.messageDisclaimerText || 'IkaiBot-MD',
                botResponseId: prevMeta.botResponseId || makeUUID(),
                ...(hasProofs ? {} : {
                    verificationMetadata: {
                        proofs: [{
                            version: 1,
                            useCase: 1,
                            signature: VERIFICATION_SIG_V1,
                            certificateChain: VERIFICATION_CERTS_V1
                        }]
                    }
                })
            }
        }
        const rich = payload.botForwardedMessage?.message?.richResponseMessage
        if (rich?.contextInfo && !rich.contextInfo.forwardedAiBotMessageInfo) {
            rich.contextInfo.forwardedAiBotMessageInfo = { botJid: BOT_JID }
        }
    }
    return payload
}

async function relayEventCoverChild(conn, targetJid, eventMsgKey, coverRecord, userJid) {
    const coverImg = coverRecord?.message?.imageMessage || coverRecord?.message?.eventCoverImage?.message?.imageMessage
    if (!coverImg?.mediaKey || (!coverImg.url && !coverImg.directPath)) return false

    try {
        const stream = await downloadContentFromMessage(coverImg, 'image')
        const coverBuffer = await streamToBuffer(stream)
        if (!coverBuffer.length) return false

        const uploaded = await prepareWAMessageMedia({ image: coverBuffer }, { upload: conn.waUploadToServer })
        if (!uploaded?.imageMessage) return false

        const assocType = proto.MessageAssociation?.AssociationType?.EVENT_COVER_IMAGE ?? 3
        const parentMessageKey = {
            remoteJid: eventMsgKey.remoteJid || targetJid,
            fromMe: true,
            id: eventMsgKey.id,
            ...(String(targetJid).endsWith('@g.us') && userJid ? { participant: safeNormalizeJid(userJid) } : {})
        }
        const childId = typeof generateMessageIDV2 === 'function'
            ? generateMessageIDV2(userJid || conn.user?.id)
            : `${eventMsgKey.id}CVR`

        const childMsg = generateWAMessageFromContent(
            targetJid,
            {
                imageMessage: uploaded.imageMessage,
                messageContextInfo: {
                    messageSecret: randomBytes(32),
                    messageAssociation: {
                        associationType: assocType,
                        parentMessageKey
                    }
                }
            },
            { userJid, messageId: childId }
        )

        if (childMsg?.message) {
            childMsg.message.messageContextInfo = {
                ...(childMsg.message.messageContextInfo || {}),
                messageSecret: childMsg.message.messageContextInfo?.messageSecret || randomBytes(32),
                messageAssociation: { associationType: assocType, parentMessageKey }
            }
        }

        await conn.relayMessage(targetJid, childMsg.message, { messageId: childMsg.key.id })
        return true
    } catch (_) {
        return false
    }
}

function ensureMessageSecretPresent(payload) {
    if (!payload || typeof payload !== 'object') return payload
    if (
        payload.protocolMessage ||
        payload.reactionMessage ||
        payload.encReactionMessage ||
        payload.pollUpdateMessage
    ) {
        return payload
    }
    if (!payload.messageContextInfo?.messageSecret) {
        payload.messageContextInfo = {
            ...(payload.messageContextInfo || {}),
            messageSecret: randomBytes(32)
        }
    }
    return payload
}

/**
 * Replica el mensaje inspeccionado en el chat destino:
 * 1) Directo via generateWAMessageFromContent + relayMessage + additionalNodes exactos
 * 2) Reintento automático re-subiendo medios al CDN si el relay directo falla
 * 3) Fallback a copyNForward y forward simple si fuera necesario
 */
export async function replicateInspectedMessage(conn, targetJid, inspected, { fallbackVM = null } = {}) {
    const userJid = conn.user?.lid || conn.user?.id || ''
    const classification = inspected.classification
    let cleanPayload = cleanPayloadForReplication(inspected.plainMsg)
    cleanPayload = ensureBotMetadataValid(cleanPayload, classification)
    cleanPayload = ensureMessageSecretPresent(cleanPayload)

    const additionalNodes = detectAdditionalNodes(targetJid, classification, cleanPayload)
    const relayOptsExtras = cleanPayload?.interactiveMessage?.bloksWidget ? { noViewOnce: true } : {}

    const attemptRelay = async (payloadToSend) => {
        const protoPayload = proto.Message.fromObject(payloadToSend)
        const generated = generateWAMessageFromContent(targetJid, protoPayload, { userJid })
        const body = generated?.message || generated
        const msgId = generated?.key?.id || (typeof generateMessageIDV2 === 'function' ? generateMessageIDV2(userJid) : undefined)
        await conn.relayMessage(targetJid, body, {
            ...(msgId ? { messageId: msgId } : {}),
            additionalNodes,
            ...relayOptsExtras
        })
        return { key: generated?.key || { remoteJid: targetJid, id: msgId, fromMe: true } }
    }

    let method = 'direct'
    let sentInfo = null
    let lastError = null

    try {
        sentInfo = await attemptRelay(cleanPayload)
    } catch (e1) {
        lastError = e1
        if (classification.flags.isMedia) {
            try {
                const { payload: reuploadedPayload, reuploadedCount } = await reuploadMediaNodesIfNeeded(conn, cleanPayload)
                if (reuploadedCount > 0) {
                    sentInfo = await attemptRelay(reuploadedPayload)
                    cleanPayload = reuploadedPayload
                    method = 'reupload'
                    lastError = null
                }
            } catch (e2) {
                lastError = e2
            }
        }
    }

    if (!sentInfo && fallbackVM) {
        if (typeof conn.copyNForward === 'function') {
            try {
                await conn.copyNForward(targetJid, fallbackVM, true)
                return { ok: true, method: 'copyNForward', payloadUsed: cleanPayload, coverAttached: false }
            } catch (e3) {
                lastError = e3
            }
        }
        try {
            await conn.sendMessage(targetJid, { forward: fallbackVM, force: true })
            return { ok: true, method: 'forward', payloadUsed: cleanPayload, coverAttached: false }
        } catch (e4) {
            lastError = e4
        }
    }

    if (!sentInfo) {
        return { ok: false, error: lastError?.message || 'Error desconocido al replicar', payloadUsed: cleanPayload }
    }

    let coverAttached = false
    if (classification.flags.isEvent && inspected.associatedChildren?.length > 0 && sentInfo.key?.id) {
        const coverChild = inspected.associatedChildren.find(c =>
            c.associationType === 3 || c.message?.imageMessage || c.message?.eventCoverImage
        )
        if (coverChild) {
            coverAttached = await relayEventCoverChild(conn, targetJid, sentInfo.key, coverChild, conn.user?.id || userJid)
        }
    }

    return { ok: true, method, payloadUsed: cleanPayload, coverAttached }
}

/**
 * Serializa cualquier valor JS (incluyendo Buffers reales y objetos Long)
 * a código JavaScript sintácticamente válido para `=>` / Node.js.
 */
export function serializeToJS(value, indent = 0, { inlineBufferAsBase64 = true } = {}) {
    const pad = '  '.repeat(indent)
    const childPad = '  '.repeat(indent + 1)

    if (value === null) return 'null'
    if (value === undefined) return 'undefined'
    if (typeof value === 'string') return JSON.stringify(value)
    if (typeof value === 'number' || typeof value === 'boolean') return String(value)
    if (typeof value === 'bigint') return `BigInt(${JSON.stringify(value.toString())})`

    if (Buffer.isBuffer(value)) {
        if (!inlineBufferAsBase64) {
            return `Buffer.alloc(${value.length}) /* ${value.length} bytes */`
        }
        if (value.length === 0) return 'Buffer.alloc(0)'
        return `Buffer.from(${JSON.stringify(value.toString('base64'))}, "base64")`
    }

    if (isLong(value)) {
        const decoded = decodeLong(value)
        return typeof decoded === 'string' ? JSON.stringify(decoded) : String(decoded)
    }

    if (Array.isArray(value)) {
        if (value.length === 0) return '[]'
        const items = value.map(item => `${childPad}${serializeToJS(item, indent + 1, { inlineBufferAsBase64 })}`)
        return `[\n${items.join(',\n')}\n${pad}]`
    }

    if (typeof value === 'object') {
        const entries = Object.entries(value).filter(([k, v]) => k !== 'undefined' && v !== undefined && typeof v !== 'function')
        if (entries.length === 0) return '{}'
        const lines = entries.map(([k, v]) => {
            const safeKey = /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(k) ? k : JSON.stringify(k)
            return `${childPad}${safeKey}: ${serializeToJS(v, indent + 1, { inlineBufferAsBase64 })}`
        })
        return `{\n${lines.join(',\n')}\n${pad}}`
    }

    return JSON.stringify(String(value))
}

/**
 * Genera el script JS autónomo completo (compatible con `=>` / eval y standalone)
 * con soporte para botForwardedMessage (parche BotMetadata), native_flow, eventos y viewOnce.
 */
export function generateExecutableCode(plainMsg, classification, { targetVar = 'm.chat', compactComments = false } = {}) {
    const cleanPayload = ensureMessageSecretPresent(cleanPayloadForReplication(plainMsg))
    const flags = classification?.flags || {}
    const hasBot = flags.isBot
    const hasInteractive = flags.isInteractive || flags.isNativeFlow
    const hasEvent = flags.isEvent

    let code = `(async () => {\n`
    if (!compactComments) {
        code += `// ═══════════════════════════════════════════════════\n`
        code += `// Tipo: ${classification.outerType}${classification.innerType !== classification.outerType ? ` -> ${classification.innerType}` : ''}\n`
        if (classification.wrappers.length) {
            code += `// Wrappers: ${classification.wrappers.join(' -> ')}\n`
        }
        code += `// Compatible con => (exec) en IkaiBot-MD\n`
        code += `// ═══════════════════════════════════════════════════\n`
    }

    code += `const _bail = await import('baileys')\n`
    code += `const _bmod = { ..._bail, ...(_bail.default || {}) }\n`
    code += `const { proto, generateWAMessageFromContent } = _bmod\n`

    if (hasBot) {
        code += `try {\n`
        code += `  const { patchBaileysForBotMetadata } = await import('./lib/meta-ai-html.js')\n`
        code += `  patchBaileysForBotMetadata(proto)\n`
        code += `} catch (_) {}\n`
    }

    code += `\nconst messagePayload = ${serializeToJS(cleanPayload, 0, { inlineBufferAsBase64: true })}\n\n`
    code += `const builtProto = proto.Message.fromObject(messagePayload)\n`
    code += `const msg = generateWAMessageFromContent(${targetVar}, builtProto, {\n`
    code += `  userJid: conn.user?.lid || conn.user?.id\n`
    code += `})\n\n`

    if (hasInteractive && !hasBot) {
        code += `const isGroup = String(${targetVar}).endsWith('@g.us')\n`
        code += `const privacyModeTs = String(Math.floor(Date.now() / 1000))\n`
        code += `const bizNode = {\n`
        code += `  tag: 'biz',\n`
        code += `  attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: privacyModeTs },\n`
        code += `  content: [\n`
        code += `    { tag: 'interactive', attrs: { type: 'native_flow', v: '1' }, content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] },\n`
        code += `    { tag: 'quality_control', attrs: { source_type: 'third_party' } }\n`
        code += `  ]\n`
        code += `}\n`
        code += `const additionalNodes = isGroup ? [bizNode] : [{ tag: 'bot', attrs: { biz_bot: '1' } }, bizNode]\n\n`
    } else if (hasEvent) {
        code += `const additionalNodes = [{ tag: 'meta', attrs: { event_type: 'creation' } }]\n\n`
    } else {
        code += `const additionalNodes = []\n\n`
    }

    code += `await conn.relayMessage(${targetVar}, msg.message || msg, {\n`
    code += `  messageId: msg.key?.id,\n`
    if (cleanPayload?.interactiveMessage?.bloksWidget) {
        code += `  noViewOnce: true,\n`
    }
    code += `  additionalNodes\n`
    code += `})\n`
    code += `})()\n`

    return code
}

/**
 * Convierte un payload inspeccionado en JSON limpio y legible para `.cod2`:
 * - Decodifica `Long` a número/string
 * - Formatea `Buffer` mostrando tamaño, base64 y, si es `unifiedResponse.data`, el JSON UTF-8 decodificado!
 */
export function buildInspectableJsonString(plainMsg, metadata = {}) {
    function transform(val, keyName = '') {
        if (val === null || val === undefined) return val
        if (Buffer.isBuffer(val)) {
            const info = {
                __type: 'Buffer',
                bytes: val.length
            }
            if (keyName === 'data' || val.length <= 8192) {
                const asUtf8 = val.toString('utf8')
                if (asUtf8.trim().startsWith('{') || asUtf8.trim().startsWith('[')) {
                    try {
                        info.decodedJson = JSON.parse(asUtf8)
                    } catch (_) {}
                }
            }
            if (val.length <= 512) {
                info.base64 = val.toString('base64')
            } else {
                info.base64Preview = val.subarray(0, 120).toString('base64') + `... (+${val.length - 120} bytes)`
            }
            return info
        }
        if (isLong(val)) return decodeLong(val)
        if (Array.isArray(val)) return val.map(v => transform(v, keyName))
        if (typeof val === 'object') {
            const res = {}
            for (const [k, v] of Object.entries(val)) {
                if (k === 'undefined' || v === undefined) continue
                res[k] = transform(v, k)
            }
            return res
        }
        return val
    }

    const doc = {
        ...(Object.keys(metadata).length > 0 ? { _inspectorMeta: metadata } : {}),
        message: transform(plainMsg)
    }
    return JSON.stringify(doc, null, 2)
}

/**
 * Divide texto largo en fragmentos seguros para WhatsApp respetando saltos de línea.
 */
export function splitTextSafely(text, maxChars = 3600) {
    const str = String(text || '')
    if (str.length <= maxChars) return [str]
    const chunks = []
    let idx = 0
    while (idx < str.length) {
        let end = Math.min(idx + maxChars, str.length)
        if (end < str.length) {
            const lastNl = str.lastIndexOf('\n', end)
            if (lastNl > idx + Math.floor(maxChars * 0.5)) {
                end = lastNl + 1
            }
        }
        chunks.push(str.slice(idx, end))
        idx = end
    }
    return chunks
}
