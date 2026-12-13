/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                      lib/ghost.js                                ║
 * ║  Módulo profesional de Mensajes Fantasma (Send Private Relay)    ║
 * ║  Basado en el motor criptográfico SPR (NIXCODE) para entrega     ║
 * ║  selectiva y cifrado E2EE efímero en grupos de WhatsApp.         ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import {
    generateMessageIDV2,
    generateWAMessageContent,
    getContentType,
    jidDecode,
    prepareWAMessageMedia,
    proto
} from 'baileys'
import sPR from './sPR.js'

const PROTOBUF_KEYS = new Set([
    'conversation', 'extendedTextMessage', 'imageMessage', 'videoMessage',
    'ptvMessage', 'audioMessage', 'stickerMessage', 'documentMessage',
    'documentWithCaptionMessage', 'contactMessage', 'contactsArrayMessage',
    'locationMessage', 'liveLocationMessage', 'pollCreationMessage',
    'pollCreationMessageV2', 'pollCreationMessageV3', 'viewOnceMessage',
    'viewOnceMessageV2', 'viewOnceMessageV2Extension', 'ephemeralMessage',
    'interactiveMessage', 'groupInviteMessage', 'eventMessage'
])

const WRAPPER_KEYS = [
    'viewOnceMessageV2',
    'viewOnceMessage',
    'viewOnceMessageV2Extension',
    'ephemeralMessage',
    'documentWithCaptionMessage'
]

/**
 * Extrae el identificador base de usuario (sin dominio ni sufijo :device).
 * @param {string} jid
 * @returns {string}
 */
function extractUserBase(jid) {
    if (!jid || typeof jid !== 'string') return ''
    return jidDecode(jid)?.user || jid.split('@')[0].split(':')[0]
}

/**
 * Verifica si alguno de los destinatarios coincide con la cuenta propia del socket.
 * @param {import('@whiskeysockets/baileys').WASocket} sock
 * @param {string[]} targets
 * @returns {boolean}
 */
export function isOwnSocketTarget(sock, targets = []) {
    const ownUsers = new Set(
        [
            sock?.user?.id,
            sock?.user?.jid,
            sock?.user?.lid,
            sock?.authState?.creds?.me?.id,
            sock?.authState?.creds?.me?.lid
        ]
            .map(extractUserBase)
            .filter(Boolean)
    )
    if (ownUsers.size === 0) return false
    return targets.some(t => ownUsers.has(extractUserBase(t)))
}

/**
 * Normaliza cualquier JID para evitar inconsistencias de formato.
 * @param {import('@whiskeysockets/baileys').WASocket} sock
 * @param {string} jid
 * @returns {string}
 */
export function normalizeJid(sock, jid) {
    if (!jid || typeof jid !== 'string') return ''
    if (typeof sock?.decodeJid === 'function') {
        return sock.decodeJid(jid)
    }
    return jid.replace(/:[0-9]+@/, '@')
}

/**
 * Obtiene el nodo interior real de un mensaje protobuf (desenvolviendo wrappers transparentes).
 * @param {object} msgObj
 * @returns {{ container: object, innerKey: string|undefined, innerNode: any }}
 */
function unwrapInnerContainer(msgObj) {
    let container = msgObj
    for (let depth = 0; depth < 4 && container && typeof container === 'object'; depth++) {
        const wrapper = WRAPPER_KEYS.find(k => container[k]?.message)
        if (!wrapper) break
        container = container[wrapper].message
    }
    const innerKey = container ? (getContentType(container) || Object.keys(container).find(k => PROTOBUF_KEYS.has(k))) : undefined
    return {
        container,
        innerKey,
        innerNode: innerKey ? container[innerKey] : undefined
    }
}

/**
 * Fusiona contextInfo y menciones sobre un objeto protobuf sin romper wrappers viewOnce.
 * @param {object} msgObj
 * @param {object} [contextInfo]
 * @param {string[]} [mentions]
 * @returns {object}
 */
function attachContextAndMentions(msgObj, contextInfo, mentions) {
    if (!msgObj || typeof msgObj !== 'object') return msgObj
    const cleanMentions = Array.isArray(mentions) ? [...new Set(mentions.filter(Boolean))] : []
    const hasCtx = contextInfo && typeof contextInfo === 'object' && Object.keys(contextInfo).length > 0
    if (!hasCtx && cleanMentions.length === 0) return msgObj

    const { container, innerKey } = unwrapInnerContainer(msgObj)
    if (!container || !innerKey) return msgObj

    if (innerKey === 'conversation' && typeof container.conversation === 'string') {
        container.extendedTextMessage = { text: container.conversation }
        delete container.conversation
    }

    const activeKey = innerKey === 'conversation' ? 'extendedTextMessage' : innerKey
    const node = container[activeKey]
    if (!node || typeof node !== 'object') return msgObj

    const mergedMentions = [
        ...(Array.isArray(node.contextInfo?.mentionedJid) ? node.contextInfo.mentionedJid : []),
        ...(Array.isArray(contextInfo?.mentionedJid) ? contextInfo.mentionedJid : []),
        ...cleanMentions
    ]
    const dedupMentions = [...new Set(mergedMentions.filter(Boolean))]

    node.contextInfo = {
        ...(node.contextInfo || {}),
        ...(hasCtx ? contextInfo : {}),
        ...(dedupMentions.length > 0 ? { mentionedJid: dedupMentions } : {})
    }

    return msgObj
}

/**
 * Envuelve un mensaje media compatible en viewOnceMessageV2 conservando su contextInfo interno.
 * @param {object} msgObj
 * @param {boolean} wantViewOnce
 * @returns {object}
 */
function applyViewOnceWrapper(msgObj, wantViewOnce) {
    if (!wantViewOnce || !msgObj || typeof msgObj !== 'object') return msgObj
    if (msgObj.viewOnceMessage || msgObj.viewOnceMessageV2 || msgObj.viewOnceMessageV2Extension) {
        return msgObj
    }
    const { innerKey, innerNode } = unwrapInnerContainer(msgObj)
    if (!innerKey || !['imageMessage', 'videoMessage', 'audioMessage'].includes(innerKey)) {
        return msgObj
    }
    if (innerNode && typeof innerNode === 'object') {
        innerNode.viewOnce = true
    }
    return {
        viewOnceMessageV2: {
            message: msgObj
        }
    }
}

/**
 * Convierte un contenido de mensaje genérico, multimedia o protobuf avanzado a WAMessageContent.
 * Soporta texto, imagen, video, PTV, GIF, audio/PTT, sticker, documento, ubicación, contactos,
 * encuestas y reenvíos, además de viewOnce y contextInfo (citas y menciones).
 * @param {import('@whiskeysockets/baileys').WASocket} sock
 * @param {string|object} content
 * @param {object} [formatOptions={}]
 * @returns {Promise<object>} Objeto compatible con Baileys
 */
export async function formatGhostContent(sock, content, formatOptions = {}) {
    if (!content) {
        throw new Error('El contenido del mensaje no puede estar vacío.')
    }

    const extraCtx = formatOptions.contextInfo
    const extraMentions = formatOptions.mentions
    const wantViewOnce = Boolean(formatOptions.viewOnce || (typeof content === 'object' && content.viewOnce))

    // Si ya viene como un mensaje WAMessage completo (tiene propiedad .message)
    if (content.message && typeof content.message === 'object') {
        const cloned = proto.Message.toObject(proto.Message.fromObject(content.message))
        attachContextAndMentions(cloned, extraCtx, extraMentions)
        return applyViewOnceWrapper(cloned, wantViewOnce)
    }

    // Si es un texto plano
    if (typeof content === 'string') {
        const msgObj = {
            extendedTextMessage: {
                text: content
            }
        }
        attachContextAndMentions(msgObj, extraCtx, extraMentions)
        return msgObj
    }

    // Si ya es un protobuf directo (contiene alguna de las claves estándar o detectadas por Baileys)
    const detectedProtoKey = getContentType(content)
    const hasProtobufKey = Boolean(
        (detectedProtoKey && PROTOBUF_KEYS.has(detectedProtoKey)) ||
        Object.keys(content).some(key => PROTOBUF_KEYS.has(key))
    )
    if (hasProtobufKey) {
        attachContextAndMentions(content, extraCtx, extraMentions)
        return applyViewOnceWrapper(content, wantViewOnce)
    }

    // Objetos de alto nivel Baileys (document, location, contacts, poll, forward, media o text)
    const hasRichBaileysKey = Boolean(
        content.document ||
        content.location ||
        content.contacts ||
        content.poll ||
        content.forward
    )

    if (hasRichBaileysKey) {
        const buildInput = { ...content }
        delete buildInput.viewOnce
        const built = await generateWAMessageContent(buildInput, {
            upload: sock?.waUploadToServer,
            jid: formatOptions.jid || '',
            mediaCache: sock?.mediaCache,
            getUrlInfo: sock?.getUrlInfo
        })
        const plainProto = proto.Message.toObject(built)
        attachContextAndMentions(plainProto, extraCtx || content.contextInfo, extraMentions || content.mentions)
        return applyViewOnceWrapper(plainProto, wantViewOnce)
    }

    // Si es un objeto de alto nivel de texto: { text: '...', mentions: [...] }
    if (typeof content.text === 'string') {
        const mentions = Array.isArray(content.mentions) ? content.mentions : []
        const msgObj = {
            extendedTextMessage: {
                text: content.text
            }
        }
        attachContextAndMentions(msgObj, extraCtx || content.contextInfo, [...mentions, ...(extraMentions || [])])
        return msgObj
    }

    // Si es multimedia de alto nivel: { image | video | audio | sticker, ... }
    if (content.image || content.video || content.audio || content.sticker) {
        const mediaType = content.image ? 'image' : (content.video ? 'video' : (content.audio ? 'audio' : 'sticker'))
        const mediaInput = {
            [mediaType]: content[mediaType],
            ...(content.mimetype ? { mimetype: content.mimetype } : {}),
            ...(content.fileName ? { fileName: content.fileName } : {}),
            ...(typeof content.gifPlayback === 'boolean' ? { gifPlayback: content.gifPlayback } : {}),
            ...(typeof content.ptv === 'boolean' ? { ptv: content.ptv } : {}),
            ...(typeof content.ptt === 'boolean' ? { ptt: content.ptt } : {}),
            ...(Number(content.seconds) > 0 ? { seconds: Number(content.seconds) } : {}),
            ...(content.waveform ? { waveform: content.waveform } : {}),
            ...(typeof content.isAnimated === 'boolean' ? { isAnimated: content.isAnimated } : {})
        }

        const uploaded = await prepareWAMessageMedia(mediaInput, {
            upload: sock.waUploadToServer,
            jid: formatOptions.jid,
            mediaCache: sock?.mediaCache
        })

        const messageKey = uploaded.ptvMessage ? 'ptvMessage' : `${mediaType}Message`
        const messagePayload = { ...uploaded[messageKey] }

        if (content.caption && messageKey !== 'ptvMessage' && messageKey !== 'stickerMessage' && messageKey !== 'audioMessage') {
            messagePayload.caption = content.caption
        }
        if (content.mimetype && !messagePayload.mimetype) {
            messagePayload.mimetype = content.mimetype
        }

        const resultObj = { [messageKey]: messagePayload }
        attachContextAndMentions(
            resultObj,
            extraCtx || content.contextInfo,
            [...(Array.isArray(content.mentions) ? content.mentions : []), ...(extraMentions || [])]
        )
        return applyViewOnceWrapper(resultObj, wantViewOnce)
    }

    // Fallback: tratar como extendedTextMessage
    const fallbackObj = {
        extendedTextMessage: {
            text: String(content)
        }
    }
    attachContextAndMentions(fallbackObj, extraCtx, extraMentions)
    return fallbackObj
}

/**
 * Envía un mensaje selectivo / fantasma en un grupo o chat usando el motor sPR (Send Private Relay).
 *
 * @param {import('@whiskeysockets/baileys').WASocket} sock - Instancia de conexión Baileys
 * @param {string} jid - JID del grupo (@g.us) o chat
 * @param {string[]|string} targets - JID(s) de los usuarios objetivo a incluir o excluir
 * @param {string|object} msg - Contenido del mensaje (texto o multimedia)
 * @param {object} [options={}] - Opciones adicionales (mode, deviceMode, targetMe, viewOnce, contextInfo, etc.)
 * @returns {Promise<{ messageId: string, success: boolean, sentUsers: string[], totalRecipients: number, deliveryDevices: number|null, addressingMode: string|null }>}
 */
export async function sendGhostToGroup(sock, jid, targets, msg, options = {}) {
    if (!sock?.user?.id && !sock?.authState?.creds?.me?.id) {
        throw new Error('Socket no conectado o sin sesión iniciada.')
    }

    const rawTargets = Array.isArray(targets) ? targets : [targets]
    const normalizedTargets = [...new Set(
        rawTargets.filter(Boolean).map(t => normalizeJid(sock, String(t)))
    )]

    const mode = options.mode || 'include'
    if (!normalizedTargets.length && mode === 'include') {
        throw new Error('La lista de destinatarios (targets) no puede estar vacía.')
    }

    const formattedContent = await formatGhostContent(sock, msg, {
        jid,
        viewOnce: options.viewOnce,
        contextInfo: options.contextInfo,
        mentions: options.mentions
    })

    const resolvedTargetMe = typeof options.targetMe === 'boolean'
        ? options.targetMe
        : (mode === 'include' && isOwnSocketTarget(sock, normalizedTargets))

    let deliveryMeta = null
    const messageId = await sPR(sock, jid, formattedContent, {
        mode,
        target: normalizedTargets,
        hideDecryptFail: options.hideDecryptFail !== false,
        deviceMode: options.deviceMode || 'all',
        ...options,
        targetMe: resolvedTargetMe,
        onDeliveryMeta: (meta) => {
            deliveryMeta = meta
            if (typeof options.onDeliveryMeta === 'function') {
                options.onDeliveryMeta(meta)
            }
        }
    })

    const result = {
        messageId,
        success: Boolean(messageId),
        sentUsers: normalizedTargets,
        totalRecipients: normalizedTargets.length,
        deliveryDevices: deliveryMeta?.recipientDevices ?? null,
        addressingMode: deliveryMeta?.addressingMode ?? null
    }

    result.toString = () => messageId
    result.valueOf = () => messageId

    return result
}

/**
 * Envía un mensaje polimórfico / camaleónico en un grupo.
 * Un solo mensaje en el grupo (compartiendo el mismo messageId), pero con
 * contenido diferente para cada participante o subconjunto seleccionado.
 *
 * @param {import('@whiskeysockets/baileys').WASocket} sock
 * @param {string} group - JID del grupo (@g.us)
 * @param {Array<{ targets: string[]|string, content: string|object, mode?: 'include'|'exclude', targetMe?: boolean }>} variations
 * @param {object} [options={}] - Opciones adicionales
 * @returns {Promise<{ messageId: string, success: boolean, variationsSent: number, totalVariations: number, deliveryDevices: number, errors: Array }>}
 */
export async function sendPolymorphicGhost(sock, group, variations, options = {}) {
    if (!sock?.user?.id && !sock?.authState?.creds?.me?.id) {
        throw new Error('Socket no conectado o sin sesión iniciada.')
    }

    if (!group || !group.endsWith('@g.us')) {
        throw new Error('sendPolymorphicGhost solo es compatible con grupos (@g.us).')
    }

    if (!Array.isArray(variations) || variations.length === 0) {
        throw new Error('Debe proporcionar al menos una variación de destinatario y contenido.')
    }

    const me = sock.user?.id || sock.authState?.creds?.me?.id
    let messageId = options.messageId
    if (!messageId) {
        if (typeof generateMessageIDV2 === 'function' && me) {
            messageId = generateMessageIDV2(me)
        } else {
            messageId = '3EB0' + Math.random().toString(36).substring(2, 14).toUpperCase()
        }
    }

    let variationsSent = 0
    let totalDeliveryDevices = 0
    let addressingMode = null
    const errors = []

    for (const item of variations) {
        const raw = item.targets || item.target || []
        const rawTargets = Array.isArray(raw) ? raw : [raw]
        const normalizedTargets = [...new Set(
            rawTargets.filter(Boolean).map(t => normalizeJid(sock, String(t)))
        )]

        const itemMode = item.mode || options.mode || 'include'
        if (normalizedTargets.length === 0 && itemMode === 'include') continue

        const formatted = await formatGhostContent(sock, item.content || item.message, {
            jid: group,
            viewOnce: item.viewOnce ?? options.viewOnce,
            contextInfo: item.contextInfo ?? options.contextInfo,
            mentions: item.mentions
        })

        const itemTargetMe = typeof item.targetMe === 'boolean'
            ? item.targetMe
            : (typeof options.targetMe === 'boolean'
                ? options.targetMe
                : (itemMode === 'include' && isOwnSocketTarget(sock, normalizedTargets)))

        let deliveryMeta = null
        try {
            await sPR(sock, group, formatted, {
                mode: itemMode,
                target: normalizedTargets,
                messageId,
                hideDecryptFail: true,
                deviceMode: item.deviceMode || options.deviceMode || 'all',
                ...options,
                targetMe: itemTargetMe,
                onDeliveryMeta: (meta) => {
                    deliveryMeta = meta
                }
            })
            variationsSent++
            totalDeliveryDevices += deliveryMeta?.recipientDevices || 0
            if (!addressingMode && deliveryMeta?.addressingMode) {
                addressingMode = deliveryMeta.addressingMode
            }
        } catch (err) {
            console.error(`[PolymorphicGhost] Error en variación [${normalizedTargets.join(', ')}]:`, err.message)
            errors.push({ targets: normalizedTargets, mode: itemMode, error: err.message })
        }
    }

    const result = {
        messageId,
        success: variationsSent > 0,
        variationsSent,
        totalVariations: variations.length,
        deliveryDevices: totalDeliveryDevices,
        addressingMode,
        errors
    }

    result.toString = () => messageId
    result.valueOf = () => messageId

    return result
}

export { sPR }
