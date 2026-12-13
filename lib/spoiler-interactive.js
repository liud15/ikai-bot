import fs from 'fs'
import { AsyncLocalStorage } from 'node:async_hooks'
import { fileTypeFromBuffer } from 'file-type'
import { tmpPath } from './tmp.js'
import { decodeJid as _decodeJid } from './utils.js'
import { enqueueMediaUpload, enqueueTextSend } from './media-queue.js'

const pendingInteractivePatchStorage = new AsyncLocalStorage()

const SPOILER_CONTAINER_KEYS = [
    'spoilerMessage',
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'ephemeralMessage',
    'documentWithCaptionMessage',
    'deviceSentMessage',
    'botForwardedMessage'
]

const INNER_LEAF_CONTAINER_KEYS = [
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension',
    'ephemeralMessage',
    'documentWithCaptionMessage'
]

function cloneShallowMessage(obj) {
    if (!obj || typeof obj !== 'object') return obj
    return { ...obj }
}

/**
 * Unwraps nested wrapper containers (spoilerMessage, viewOnceMessage, ephemeralMessage, etc.)
 * without mutating the original message.
 */
export function unwrapSpoilerContainer(message) {
    let current = message
    for (let i = 0; i < 6 && current && typeof current === 'object'; i++) {
        let next = null
        for (const key of SPOILER_CONTAINER_KEYS) {
            if (current[key]?.message) {
                next = current[key].message
                break
            }
        }
        if (!next) break
        current = next
    }
    return current
}

/**
 * Injects `contextInfo` updates onto the deepest concrete message payload inside wrappers.
 * Returns a new shallow-cloned structure without mutating caller inputs.
 */
export function injectContextInfoIntoMessage(message, contextPatch = {}) {
    if (!message || typeof message !== 'object' || !contextPatch || typeof contextPatch !== 'object') {
        return message
    }

    const walk = (node, depth = 0) => {
        if (!node || typeof node !== 'object' || depth > 6) return node
        for (const key of SPOILER_CONTAINER_KEYS) {
            if (node[key]?.message) {
                return {
                    ...node,
                    [key]: {
                        ...node[key],
                        message: walk(node[key].message, depth + 1)
                    }
                }
            }
        }

        const cloned = cloneShallowMessage(node)
        if (typeof cloned.conversation === 'string') {
            cloned.extendedTextMessage = {
                text: cloned.conversation,
                contextInfo: { ...contextPatch }
            }
            delete cloned.conversation
            return cloned
        }

        const payloadKey = Object.keys(cloned).find(k => k !== 'messageContextInfo')
        if (payloadKey && cloned[payloadKey] && typeof cloned[payloadKey] === 'object') {
            cloned[payloadKey] = {
                ...cloned[payloadKey],
                contextInfo: {
                    ...(cloned[payloadKey].contextInfo || {}),
                    ...contextPatch
                }
            }
        }
        return cloned
    }

    return walk(message, 0)
}

/**
 * Marks the concrete leaf message with `contextInfo.isSpoiler = true` and wraps it inside
 * `{ spoilerMessage: { message } }`, hoisting outer `messageContextInfo` so `FutureProofMessage`
 * stays schema-valid.
 */
export function wrapMessageWithSpoiler(messageObj, { isSpoiler = true } = {}) {
    if (!messageObj || typeof messageObj !== 'object') return messageObj

    const withFlag = injectContextInfoIntoMessage(messageObj, { isSpoiler: Boolean(isSpoiler) })

    // Avoid double-wrapping if already wrapped in spoilerMessage at top level
    if (withFlag.spoilerMessage?.message) {
        return withFlag
    }

    // If caller wrapped a single card/interactive with viewOnceMessage, strip redundant viewOnce when spoiler=true
    let innerPayload = withFlag
    if (innerPayload.viewOnceMessage?.message && !innerPayload.extendedTextMessage && !innerPayload.imageMessage && !innerPayload.videoMessage) {
        const outerCtx = innerPayload.messageContextInfo
        const voMsg = innerPayload.viewOnceMessage.message
        innerPayload = {
            ...voMsg,
            ...(outerCtx || voMsg.messageContextInfo
                ? { messageContextInfo: { ...(outerCtx || {}), ...(voMsg.messageContextInfo || {}) } }
                : {})
        }
    }

    const outerMsgCtx = innerPayload.messageContextInfo
    let cleanInner = innerPayload
    if (outerMsgCtx) {
        const { messageContextInfo: _omitted, ...rest } = innerPayload
        cleanInner = rest
    }

    // Also inspect inner wrappers if any remain (preserving leaf contextInfo.isSpoiler)
    let cursor = cleanInner
    for (let i = 0; i < 4 && cursor && typeof cursor === 'object'; i++) {
        const nextWrap = INNER_LEAF_CONTAINER_KEYS.find(k => cursor[k]?.message)
        if (nextWrap) {
            cursor = cursor[nextWrap].message
            continue
        }
        break
    }

    return {
        spoilerMessage: {
            message: cleanInner
        },
        ...(outerMsgCtx ? { messageContextInfo: outerMsgCtx } : {})
    }
}

/**
 * Extracts raw audio input and metadata from any `audioFooter` input form:
 * - Buffer
 * - string (URL / file path)
 * - { url } / { stream }
 * - { audio, mimetype?, ptt?, seconds?, waveform?, ... }
 */
export function extractAudioFooterSpec(audioFooter) {
    if (audioFooter === undefined || audioFooter === null || audioFooter === false) {
        return null
    }
    if (Buffer.isBuffer(audioFooter)) {
        return { audioInput: audioFooter, audioOptions: {} }
    }
    if (typeof audioFooter === 'string') {
        const trimmed = audioFooter.trim()
        if (!trimmed) return null
        return { audioInput: { url: trimmed }, audioOptions: {} }
    }
    if (typeof audioFooter === 'object') {
        if ('audio' in audioFooter && audioFooter.audio != null) {
            const { audio, ...audioOptions } = audioFooter
            const normalizedAudio = typeof audio === 'string' ? { url: audio.trim() } : audio
            return { audioInput: normalizedAudio, audioOptions }
        }
        if ('url' in audioFooter || 'stream' in audioFooter) {
            const mediaObj = 'stream' in audioFooter ? { stream: audioFooter.stream } : { url: audioFooter.url }
            const { url: _u, stream: _s, ...audioOptions } = audioFooter
            return { audioInput: mediaObj, audioOptions }
        }
    }
    throw new TypeError('audioFooter inválido: usa Buffer, URL/ruta, { url }, { stream } o { audio, ... }.')
}

/**
 * Offloads a Buffer media field (for `image`, `video`, or `audioFooter`) onto a temp stream
 * inside a single queue/retry attempt and returns cleanup paths.
 */
export async function offloadBufferMediaToStream(mediaValue, tmpFiles = []) {
    if (!mediaValue) return mediaValue
    if (Buffer.isBuffer(mediaValue)) {
        const tPath = tmpPath(`offload_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`)
        await fs.promises.writeFile(tPath, mediaValue)
        tmpFiles.push(tPath)
        return { stream: fs.createReadStream(tPath) }
    }
    if (typeof mediaValue === 'object' && Buffer.isBuffer(mediaValue.audio)) {
        const { audio, ...rest } = mediaValue
        let detectedMime = rest.mimetype
        if (!detectedMime) {
            try {
                const ft = await fileTypeFromBuffer(audio)
                if (ft?.mime) {
                    detectedMime = ft.mime === 'audio/ogg' ? 'audio/ogg; codecs=opus' : ft.mime
                }
            } catch (_) {}
        }
        const tPath = tmpPath(`offload_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`)
        await fs.promises.writeFile(tPath, audio)
        tmpFiles.push(tPath)
        return {
            audio: { stream: fs.createReadStream(tPath) },
            ...rest,
            ...(detectedMime ? { mimetype: detectedMime } : {})
        }
    }
    return mediaValue
}

export async function detectAudioMimeIfBuffer(audioInput, fallbackMime) {
    if (fallbackMime) return fallbackMime
    if (!Buffer.isBuffer(audioInput)) return undefined
    try {
        const ft = await fileTypeFromBuffer(audioInput)
        if (!ft?.mime) return undefined
        return ft.mime === 'audio/ogg' ? 'audio/ogg; codecs=opus' : ft.mime
    } catch (_) {
        return undefined
    }
}

export function unlinkTempFilesSafe(tmpFiles = []) {
    for (const file of tmpFiles) {
        try {
            fs.unlink(file, () => {})
        } catch (_) {}
    }
}

/**
 * Prepares `audioFooter` via `prepareWAMessageMedia({ audio })` and returns the inner `AudioMessage`.
 */
export async function prepareAudioFooterMessage(audioFooter, { prepareWAMessageMedia, upload, jid, logger, options } = {}) {
    const spec = extractAudioFooterSpec(audioFooter)
    if (!spec) return null
    if (typeof prepareWAMessageMedia !== 'function') {
        throw new Error('prepareAudioFooterMessage: falta prepareWAMessageMedia.')
    }

    const tmpFiles = []
    try {
        const mimetype = await detectAudioMimeIfBuffer(spec.audioInput, spec.audioOptions.mimetype)
        const mediaStreamOrRef = Buffer.isBuffer(spec.audioInput)
            ? await offloadBufferMediaToStream(spec.audioInput, tmpFiles)
            : spec.audioInput

        const prepared = await prepareWAMessageMedia(
            {
                audio: mediaStreamOrRef,
                ...spec.audioOptions,
                ...(mimetype ? { mimetype } : {})
            },
            {
                upload,
                ...(jid ? { jid } : {}),
                ...(logger ? { logger } : {}),
                ...(options ? { options } : {})
            }
        )

        if (!prepared?.audioMessage) {
            throw new Error('prepareAudioFooterMessage: Baileys no devolvió audioMessage.')
        }
        return prepared.audioMessage
    } finally {
        unlinkTempFilesSafe(tmpFiles)
    }
}

/**
 * Builds an InteractiveMessage `footer` supporting plain `text` or `audioFooter`.
 * Note: WhatsApp clients ignore `audioMessage` when `footer.text` is non-empty,
 * matching `@itsliaaa/baileys` which emits `{ audioMessage, hasMediaAttachment: true }` alone.
 */
export async function buildInteractiveFooter(
    { footer = '', audioFooter = null } = {},
    mediaDeps = {},
    { fallbackText = '' } = {}
) {
    const explicitFooter = footer !== undefined && footer !== null ? String(footer) : ''
    if (!audioFooter) {
        return { text: explicitFooter || String(fallbackText || '') }
    }

    const audioMessage = await prepareAudioFooterMessage(audioFooter, mediaDeps)
    return {
        audioMessage,
        hasMediaAttachment: true
    }
}

/**
 * Normalizes both IKAI-style (`{ name, params }`), raw (`{ name, buttonParamsJson }`),
 * Baileys 7.2 `{ type }`, and `@itsliaaa/baileys`-style shorthand Native Flow buttons.
 */
export function normalizeNativeFlowButton(button, index = 0, NativeFlowButton = null) {
    if (!button || typeof button !== 'object') {
        throw new TypeError(`Botón inválido en la posición ${index}.`)
    }

    let rawButton = null

    if (button.name === '') {
        rawButton = { name: '', buttonParamsJson: '' }
    } else if (typeof button.name === 'string') {
        const params = button.params ?? button.buttonParams ?? {}
        rawButton = {
            name: button.name,
            buttonParamsJson:
                typeof button.buttonParamsJson === 'string'
                    ? button.buttonParamsJson
                    : typeof params === 'string'
                        ? params
                        : JSON.stringify(params)
        }
    } else if (typeof button.type === 'string') {
        const text = button.text ?? button.displayText ?? ''
        switch (button.type) {
            case 'quick_reply':
                rawButton = {
                    name: 'quick_reply',
                    buttonParamsJson: JSON.stringify({
                        display_text: String(text || button.id || ''),
                        id: String(button.id ?? text ?? ''),
                        ...(button.icon ? { icon: button.icon } : {})
                    })
                }
                break
            case 'cta_url':
                rawButton = {
                    name: 'cta_url',
                    buttonParamsJson: JSON.stringify({
                        display_text: String(text || button.url || ''),
                        url: String(button.url || ''),
                        merchant_url: String(button.merchantUrl || button.merchant_url || button.url || ''),
                        ...(button.useWebview ? { webview_presentation: 'full' } : {}),
                        ...(button.icon ? { icon: button.icon } : {})
                    })
                }
                break
            case 'cta_call':
                rawButton = {
                    name: 'cta_call',
                    buttonParamsJson: JSON.stringify({
                        display_text: String(text || button.phoneNumber || button.call || ''),
                        phone_number: String(button.phoneNumber ?? button.call ?? ''),
                        ...(button.icon ? { icon: button.icon } : {})
                    })
                }
                break
            case 'cta_copy':
                rawButton = {
                    name: 'cta_copy',
                    buttonParamsJson: JSON.stringify({
                        display_text: String(text || button.code || button.copy || ''),
                        id: String(button.id ?? button.code ?? button.copy ?? ''),
                        copy_code: String(button.code ?? button.copy ?? ''),
                        ...(button.icon ? { icon: button.icon } : {})
                    })
                }
                break
            case 'single_select':
                rawButton = {
                    name: 'single_select',
                    buttonParamsJson: JSON.stringify({
                        title: String(button.title || text || 'Seleccionar'),
                        ...(button.highlightLabel ? { highlight_label: button.highlightLabel } : {}),
                        sections: button.sections || [],
                        ...(button.icon ? { icon: button.icon } : {})
                    })
                }
                break
            case 'send_location':
                rawButton = {
                    name: 'send_location',
                    buttonParamsJson: JSON.stringify({
                        ...(button.icon ? { icon: button.icon } : {})
                    })
                }
                break
            default:
                throw new TypeError(`Tipo de botón no soportado en la posición ${index}: ${button.type}`)
        }
    } else if (Array.isArray(button.sections)) {
        rawButton = {
            name: 'single_select',
            buttonParamsJson: JSON.stringify({
                title: String(button.text || button.title || 'Seleccionar'),
                ...(button.highlightLabel ? { highlight_label: button.highlightLabel } : {}),
                sections: button.sections,
                ...(button.icon ? { icon: button.icon } : {})
            })
        }
    } else if (button.copy !== undefined && button.copy !== null) {
        rawButton = {
            name: 'cta_copy',
            buttonParamsJson: JSON.stringify({
                display_text: String(button.text || button.copy),
                id: String(button.id ?? button.copy),
                copy_code: String(button.copy),
                ...(button.icon ? { icon: button.icon } : {})
            })
        }
    } else if (typeof button.url === 'string' && button.url.length > 0) {
        rawButton = {
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({
                display_text: String(button.text || button.url),
                url: button.url,
                merchant_url: String(button.merchantUrl || button.merchant_url || button.url),
                ...(button.useWebview ? { webview_presentation: 'full' } : {}),
                ...(button.icon ? { icon: button.icon } : {})
            })
        }
    } else if (button.call !== undefined && button.call !== null) {
        rawButton = {
            name: 'cta_call',
            buttonParamsJson: JSON.stringify({
                display_text: String(button.text || button.call),
                phone_number: String(button.call),
                ...(button.icon ? { icon: button.icon } : {})
            })
        }
    } else if (button.id !== undefined || button.text !== undefined) {
        rawButton = {
            name: 'quick_reply',
            buttonParamsJson: JSON.stringify({
                display_text: String(button.text ?? button.id ?? ''),
                id: String(button.id ?? button.text ?? ''),
                ...(button.icon ? { icon: button.icon } : {})
            })
        }
    }

    if (!rawButton) {
        throw new TypeError(`Botón inválido en la posición ${index}.`)
    }

    return typeof NativeFlowButton?.create === 'function'
        ? NativeFlowButton.create(rawButton)
        : rawButton
}

/**
 * Detects `@itsliaaa/baileys`-style Native Flow / audioFooter content passed to `conn.sendMessage`
 * while avoiding collision with legacy Baileys `{ buttonId, buttonText }` buttons.
 */
export function hasNativeFlowOrAudioFooterContent(content) {
    if (!content || typeof content !== 'object' || content.interactive || content.replyButtons || content.template) {
        return false
    }
    if (content.audioFooter) return true
    if (Array.isArray(content.nativeFlow)) return true
    if (
        Array.isArray(content.buttons) &&
        content.buttons.length > 0 &&
        !content.buttons.some(btn => btn && (btn.buttonId !== undefined || btn.buttonText !== undefined))
    ) {
        return true
    }
    return false
}

/**
 * Builds and relays a Baileys 7.2 `{ interactive: { ..., audioFooter }, spoiler? }` message.
 */
export async function sendInteractiveObjectWithAudioFooter(
    conn,
    jid,
    content,
    sendOptions = {},
    { proto, buildInteractiveMessage, prepareWAMessageMedia, generateWAMessageFromContent, getBizNodeForMessage } = {}
) {
    if (typeof buildInteractiveMessage !== 'function') {
        throw new Error('sendInteractiveObjectWithAudioFooter: falta buildInteractiveMessage en Baileys.')
    }

    const { audioFooter, ...interactiveRest } = content.interactive || {}
    const tmpFiles = []
    try {
        let preparedHeader = interactiveRest.header
        if (preparedHeader && typeof preparedHeader === 'object') {
            preparedHeader = { ...preparedHeader }
            if (Buffer.isBuffer(preparedHeader.image)) {
                preparedHeader.image = await offloadBufferMediaToStream(preparedHeader.image, tmpFiles)
            }
            if (Buffer.isBuffer(preparedHeader.video)) {
                preparedHeader.video = await offloadBufferMediaToStream(preparedHeader.video, tmpFiles)
            }
            if (Buffer.isBuffer(preparedHeader.document)) {
                preparedHeader.document = await offloadBufferMediaToStream(preparedHeader.document, tmpFiles)
            }
        }

        const footerObj = await buildInteractiveFooter(
            { footer: interactiveRest.footer || '', audioFooter },
            { prepareWAMessageMedia, upload: conn.waUploadToServer, jid, options: sendOptions }
        )

        const interactiveObj = await buildInteractiveMessage(
            {
                ...interactiveRest,
                ...(preparedHeader ? { header: preparedHeader } : {}),
                footer: ''
            },
            media => prepareWAMessageMedia(media, { upload: conn.waUploadToServer, jid, ...sendOptions }),
            conn.logger
        )
        interactiveObj.footer = proto?.Message?.InteractiveMessage?.Footer?.create
            ? proto.Message.InteractiveMessage.Footer.create(footerObj)
            : footerObj

        let payload = { interactiveMessage: interactiveObj }
        if (content.spoiler || sendOptions?.spoiler) {
            payload = wrapMessageWithSpoiler(payload)
        }

        const userJid = conn.user?.jid || conn.decodeJid?.(conn.user?.id) || conn.user?.id
        const { spoiler: _sp, recipientJids, ...genOpts } = sendOptions || {}
        const generated = await generateWAMessageFromContent(jid, payload, {
            userJid,
            quoted: genOpts.quoted,
            upload: conn.waUploadToServer,
            ...genOpts
        })

        const bizNode = typeof getBizNodeForMessage === 'function' ? getBizNodeForMessage(generated.message) : undefined
        const isGroup = String(jid).endsWith('@g.us')
        const additionalNodes = bizNode
            ? (isGroup ? [bizNode] : [{ tag: 'bot', attrs: { biz_bot: '1' } }, bizNode])
            : undefined

        await conn.relayMessage(jid, generated.message, {
            messageId: generated.key.id,
            ...(audioFooter && !genOpts.viewOnce ? { noViewOnce: true } : {}),
            ...(additionalNodes ? { additionalNodes } : {}),
            ...(recipientJids ? { recipientJids } : {})
        })
        return generated
    } finally {
        unlinkTempFilesSafe(tmpFiles)
    }
}

function buildQuotePatchFromRelayOpt(conn, jid, quotedMsg, { normalizeMessageContent, getContentType } = {}) {
    if (!quotedMsg || !quotedMsg.key?.id) return null
    const rawQuotedPayload = quotedMsg.message || quotedMsg.msg?.message || (quotedMsg.mtype ? { [quotedMsg.mtype]: quotedMsg.msg } : null)
    let cleanQuotedMessage = null
    if (rawQuotedPayload && typeof normalizeMessageContent === 'function' && typeof getContentType === 'function') {
        const normalized = normalizeMessageContent(rawQuotedPayload) || rawQuotedPayload
        const qType = getContentType(normalized)
        if (qType && normalized[qType] && typeof normalized[qType] === 'object') {
            const { contextInfo: _nestedCtx, ...qInner } = normalized[qType]
            cleanQuotedMessage = { [qType]: qInner }
        } else {
            cleanQuotedMessage = normalized
        }
    }

    const isQuotedFromMe = Boolean(quotedMsg.key?.fromMe ?? quotedMsg.fromMe)
    const targetIsLid = typeof jid === 'string' && jid.endsWith('@lid')
    const meFallback = (targetIsLid && conn.user?.lid) ? conn.user.lid : (conn.user?.id || conn.user?.jid || '')
    const rawParticipant = isQuotedFromMe
        ? (quotedMsg.sender || quotedMsg.key?.participant || meFallback)
        : (quotedMsg.sender || quotedMsg.key?.participant || quotedMsg.participant || quotedMsg.key?.remoteJid || '')
    const decodedParticipant = _decodeJid(rawParticipant) || rawParticipant
    const quotedRemoteJid = quotedMsg.key?.remoteJid || quotedMsg.chat

    return {
        stanzaId: quotedMsg.key.id,
        ...(decodedParticipant ? { participant: decodedParticipant } : {}),
        ...(cleanQuotedMessage ? { quotedMessage: cleanQuotedMessage } : {}),
        ...(quotedRemoteJid && quotedRemoteJid !== jid ? { remoteJid: quotedRemoteJid } : {})
    }
}

function patchInteractiveFooterOnMessage(message, footerObj, proto) {
    if (!message || typeof message !== 'object' || !footerObj) return message
    const FooterProto = proto?.Message?.InteractiveMessage?.Footer
    const footerVal = typeof FooterProto?.create === 'function' ? FooterProto.create(footerObj) : footerObj

    const applyToInteractive = (node) => {
        if (!node || typeof node !== 'object') return node
        if (node.spoilerMessage?.message) {
            return { ...node, spoilerMessage: { ...node.spoilerMessage, message: applyToInteractive(node.spoilerMessage.message) } }
        }
        if (node.viewOnceMessage?.message) {
            return { ...node, viewOnceMessage: { ...node.viewOnceMessage, message: applyToInteractive(node.viewOnceMessage.message) } }
        }
        if (node.interactiveMessage) {
            return {
                ...node,
                interactiveMessage: {
                    ...node.interactiveMessage,
                    footer: footerVal
                }
            }
        }
        return node
    }

    return applyToInteractive(message)
}

async function sendNativeButtonsWithFeatures(
    conn,
    proto,
    baileys,
    jid,
    {
        text = '',
        title = '',
        subtitle = '',
        footer = '',
        audioFooter = null,
        buttons = [],
        image = null,
        video = null,
        mentions = [],
        spoiler = false
    } = {},
    quoted = null,
    options = {}
) {
    if (!jid) {
        throw new TypeError('sendNativeButtons: falta el JID de destino.')
    }

    const rawOptions = options && typeof options === 'object' ? { ...options } : {}
    const effectiveAudioFooter = audioFooter ?? rawOptions.audioFooter ?? null
    const isSpoiler = Boolean(spoiler || rawOptions.spoiler)

    if (!Array.isArray(buttons) || (buttons.length === 0 && !effectiveAudioFooter)) {
        throw new TypeError('sendNativeButtons: debes proporcionar al menos un botón o audioFooter.')
    }

    const userJid = conn.user?.jid || conn.decodeJid?.(conn.user?.id) || conn.user?.id
    if (!userJid) {
        throw new Error('sendNativeButtons: el socket todavía no tiene un usuario conectado.')
    }

    const { prepareWAMessageMedia, generateWAMessageFromContent } = baileys
    const NativeFlowButton = proto?.Message?.InteractiveMessage?.NativeFlowMessage?.NativeFlowButton
    const nativeButtons = buttons.map((button, index) => normalizeNativeFlowButton(button, index, NativeFlowButton))

    const queueOptions = {
        label: 'sendButtons',
        minGapMs: 2_000,
        maxRetries: 2,
        ...(rawOptions.mediaQueue || {})
    }
    const extraContextInfo = rawOptions.contextInfo && typeof rawOptions.contextInfo === 'object'
        ? rawOptions.contextInfo
        : null

    delete rawOptions.mediaQueue
    delete rawOptions.audioFooter
    delete rawOptions.spoiler
    delete rawOptions.contextInfo

    const sendTask = async () => {
        const tmpFiles = []
        try {
            let preparedMedia = {}
            let hasMediaAttachment = false

            if (image) {
                const imgInput = Buffer.isBuffer(image) ? await offloadBufferMediaToStream(image, tmpFiles) : image
                preparedMedia = await prepareWAMessageMedia(
                    { image: imgInput },
                    { upload: conn.waUploadToServer, jid }
                )
                hasMediaAttachment = true
            } else if (video) {
                const vidInput = Buffer.isBuffer(video) ? await offloadBufferMediaToStream(video, tmpFiles) : video
                preparedMedia = await prepareWAMessageMedia(
                    { video: vidInput },
                    { upload: conn.waUploadToServer, jid }
                )
                hasMediaAttachment = true
            }

            const footerObj = await buildInteractiveFooter(
                { footer, audioFooter: effectiveAudioFooter },
                { prepareWAMessageMedia, upload: conn.waUploadToServer, jid, options: rawOptions }
            )

            const interactiveMessage = proto.Message.InteractiveMessage.create({
                header: proto.Message.InteractiveMessage.Header.create({
                    title: String(title || ''),
                    subtitle: String(subtitle || ''),
                    hasMediaAttachment,
                    ...preparedMedia
                }),
                body: proto.Message.InteractiveMessage.Body.create({
                    text: String(text || '')
                }),
                footer: proto.Message.InteractiveMessage.Footer.create(footerObj),
                nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                    buttons: nativeButtons,
                    messageParamsJson: '{}',
                    messageVersion: 1
                }),
                contextInfo: {
                    ...(extraContextInfo || {}),
                    mentionedJid: Array.isArray(mentions) ? mentions : (extraContextInfo?.mentionedJid || []),
                    ...(isSpoiler ? { isSpoiler: true } : {})
                }
            })

            const rawPayload = isSpoiler ? wrapMessageWithSpoiler({ interactiveMessage }) : { interactiveMessage }
            const generated = await generateWAMessageFromContent(
                jid,
                rawPayload,
                {
                    userJid,
                    quoted,
                    upload: conn.waUploadToServer,
                    ...rawOptions
                }
            )

            if (!generated?.message || !generated?.key?.id) {
                throw new Error('sendNativeButtons: Baileys no generó un mensaje válido.')
            }

            const privacyModeTs = (Math.floor(Date.now() / 1000) - 77_980_457).toString()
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
            const isGroup = String(jid).endsWith('@g.us')
            const additionalNodes = isGroup ? [bizNode] : [botNode, bizNode]

            await conn.relayMessage(
                jid,
                generated.message,
                {
                    messageId: generated.key.id,
                    ...(effectiveAudioFooter && !rawOptions.viewOnce ? { noViewOnce: true } : {}),
                    ...(rawOptions.noViewOnce ? { noViewOnce: true } : {}),
                    additionalNodes,
                    ...(rawOptions.recipientJids ? { recipientJids: rawOptions.recipientJids } : {})
                }
            )

            console.log('[sendButtons] Native Flow enviado:', {
                jid,
                messageId: generated.key.id,
                buttons: nativeButtons.length,
                hasAudioFooter: Boolean(effectiveAudioFooter),
                isSpoiler,
                isGroup,
                additionalNodes: additionalNodes.map(node => node.tag)
            })

            return generated
        } finally {
            unlinkTempFilesSafe(tmpFiles)
        }
    }

    if (image || video || effectiveAudioFooter) {
        return enqueueMediaUpload(conn, jid, sendTask, queueOptions)
    }

    return enqueueTextSend(
        conn,
        jid,
        sendTask,
        {
            ...queueOptions,
            minGapMs: 800,
            maxRetries: 1
        }
    )
}

/**
 * Binds `spoiler: true` and `audioFooter` support onto `conn.sendButtons`, `conn.sendA2UI`,
 * `conn.sendMessage`, and `conn.relayMessage` without modifying large legacy socket wrappers.
 */
export function bindSpoilerInteractiveFeatures(conn, proto, baileys = {}) {
    if (!conn || conn.__spoilerInteractiveBound) return conn

    const prevRelayMessage = conn.relayMessage.bind(conn)
    conn.relayMessage = async function (jid, message, opts = {}) {
        let workingMessage = message
        let workingOpts = opts && typeof opts === 'object' ? { ...opts } : {}

        const patchCtx = pendingInteractivePatchStorage.getStore()
        if (patchCtx) {
            if (patchCtx.footerObj) {
                workingMessage = patchInteractiveFooterOnMessage(workingMessage, patchCtx.footerObj, proto)
            }
            if (patchCtx.isSpoiler) {
                workingMessage = wrapMessageWithSpoiler(workingMessage)
            }
        }

        if (workingOpts.spoiler) {
            workingMessage = wrapMessageWithSpoiler(workingMessage)
            const { spoiler: _sp, ...rest } = workingOpts
            workingOpts = rest
        }

        if (workingOpts.quote && workingMessage?.spoilerMessage?.message) {
            const quotePatch = buildQuotePatchFromRelayOpt(this, jid, workingOpts.quote, baileys)
            if (quotePatch) {
                workingMessage = injectContextInfoIntoMessage(workingMessage, quotePatch)
            }
            const { quote: _q, ...rest } = workingOpts
            workingOpts = rest
        }

        return prevRelayMessage(jid, workingMessage, workingOpts)
    }

    Object.defineProperty(conn, 'sendButtons', {
        async value(jid, content = {}, quoted = null, options = {}) {
            return sendNativeButtonsWithFeatures(this, proto, baileys, jid, content, quoted, options)
        },
        enumerable: true,
        configurable: true
    })

    if (typeof conn.sendA2UI === 'function') {
        const prevSendA2UI = conn.sendA2UI.bind(conn)
        Object.defineProperty(conn, 'sendA2UI', {
            async value(jid, content = {}, quoted = null, options = {}) {
                const { audioFooter = null, spoiler = false, buttons, ...restContent } = content || {}
                const rawOpts = options && typeof options === 'object' ? { ...options } : {}
                const effectiveAudioFooter = audioFooter ?? rawOpts.audioFooter ?? null
                const isSpoiler = Boolean(spoiler || rawOpts.spoiler)
                delete rawOpts.audioFooter
                delete rawOpts.spoiler

                const normalizedButtons = Array.isArray(buttons)
                    ? buttons.map((btn, idx) => normalizeNativeFlowButton(btn, idx))
                    : buttons

                const cleanedContent = {
                    ...restContent,
                    ...(normalizedButtons !== undefined ? { buttons: normalizedButtons } : {})
                }

                if (!effectiveAudioFooter && !isSpoiler) {
                    return prevSendA2UI(jid, cleanedContent, quoted, rawOpts)
                }

                const runA2UI = async () => {
                    let footerObj = null
                    if (effectiveAudioFooter) {
                        footerObj = await buildInteractiveFooter(
                            { footer: cleanedContent.footer || '', audioFooter: effectiveAudioFooter },
                            {
                                prepareWAMessageMedia: baileys.prepareWAMessageMedia,
                                upload: this.waUploadToServer,
                                jid,
                                options: rawOpts
                            }
                        )
                    }
                    return pendingInteractivePatchStorage.run(
                        { footerObj, isSpoiler },
                        () => prevSendA2UI(jid, cleanedContent, quoted, rawOpts)
                    )
                }

                if (effectiveAudioFooter) {
                    return enqueueMediaUpload(this, jid, runA2UI, { label: 'sendA2UI:audioFooter', maxRetries: 2 })
                }
                return runA2UI()
            },
            enumerable: true,
            configurable: true
        })
    }

    const prevSendMessage = conn.sendMessage.bind(conn)
    conn.sendMessage = async function (jid, content = {}, sendOptions = {}) {
        if (hasNativeFlowOrAudioFooterContent(content)) {
            const normalizedMentions = content.mentions || content.contextInfo?.mentionedJid || []
            const extraOpts = {
                ...sendOptions,
                ...(content.contextInfo ? { contextInfo: content.contextInfo } : {}),
                ...(content.spoiler !== undefined ? { spoiler: Boolean(content.spoiler) } : {})
            }
            delete extraOpts.quoted
            return this.sendButtons(
                jid,
                {
                    text: content.caption ?? content.text ?? content.body ?? '',
                    title: content.title ?? '',
                    subtitle: content.subtitle ?? '',
                    footer: content.footer ?? '',
                    audioFooter: content.audioFooter ?? null,
                    buttons: content.nativeFlow || content.buttons || [],
                    image: content.image ?? null,
                    video: content.video ?? null,
                    mentions: normalizedMentions
                },
                sendOptions?.quoted || null,
                extraOpts
            )
        }

        if (content?.interactive?.audioFooter && typeof baileys?.buildInteractiveMessage === 'function') {
            return enqueueMediaUpload(
                this,
                jid,
                () => sendInteractiveObjectWithAudioFooter(
                    this,
                    jid,
                    content,
                    sendOptions,
                    {
                        proto,
                        buildInteractiveMessage: baileys.buildInteractiveMessage,
                        prepareWAMessageMedia: baileys.prepareWAMessageMedia,
                        generateWAMessageFromContent: baileys.generateWAMessageFromContent,
                        getBizNodeForMessage: baileys.getBizNodeForMessage
                    }
                ),
                {
                    label: 'sendMessage:interactiveAudioFooter',
                    maxRetries: 2
                }
            )
        }

        return prevSendMessage(jid, content, sendOptions)
    }

    conn.__spoilerInteractiveBound = true
    return conn
}

