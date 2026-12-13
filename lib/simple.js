import path from 'path'
import { toAudio } from './converter.js'
import {
    decodeJid as _decodeJid, toTimeString as _toTimeString,
    capitalize as _capitalize, capitalizeV2 as _capitalizeV2,
    isNumber as _isNumber, getRandom as _getRandom,
    toArrayBuffer as _toArrayBuffer, toArrayBufferV2 as _toArrayBufferV2,
    arrayBufferToBuffer as _arrayBufferToBuffer, getFileType as _getFileType,
    resolveLidToRealJid as _resolveLidToRealJid
} from './utils.js'
import chalk from 'chalk'
import fetch from 'node-fetch'
import PhoneNumber from 'awesome-phonenumber'
import fs from 'fs'
import util from 'util'
import { fileTypeFromBuffer } from 'file-type'
import { format } from 'util'
import { fileURLToPath } from 'url'
import store from './store.js'
import { tmpPath } from './tmp.js'
import Jimp from 'jimp'
import { randomBytes } from 'crypto'

const __dirname = path.dirname(fileURLToPath(import.meta.url))

// ======================================================================
// COLA MULTICARRIL DE ENVÍO — protección contra rate-overlimit (429)
// Módulo externo: ./media-queue.js
// ======================================================================
import {
    MediaQueueManager,
    isRateOverlimitError,
    enqueueMediaUpload,
    enqueueTextSend,
    hasMediaPayload,
    classifyJid,
    getManagerForSocket
} from './media-queue.js'

// ======================================================================
// FEATURES PORTADAS DE vanSnowi/baileys (richMenu, sendHtml, envío selectivo)
// ======================================================================
import { bindVansnoFeatures } from './vansnowi-features.js'
import { sendGhostToGroup, sendPolymorphicGhost } from './ghost.js'
import { patchBaileysForBloksWidget, A2UIBuilder } from './a2ui.js'
import { sendMetaAiHtml, sendMario3, buildMetaAiHtmlMessage } from './meta-ai-html.js'
import { recordInspectorMessage } from './message-inspector.js'
import protobuf from 'protobufjs/minimal.js'

export { isRateOverlimitError, sendGhostToGroup, sendPolymorphicGhost, A2UIBuilder, sendMetaAiHtml, sendMario3, buildMetaAiHtmlMessage }


// ======================================================================
// 🛡️ SISTEMA ULTRA BLINDADO DE EXTRACCIÓN DE BAILEYS
// ======================================================================
const BaileysRaw = await import('baileys');

// 1. Fusión de Capas: Juntamos la raíz y el "default" en un solo objeto masivo.
const BaileysModule = BaileysRaw.default ? { ...BaileysRaw, ...BaileysRaw.default } : { ...BaileysRaw };

// ✅ FIX: alias directo para evitar "baileys is not defined"
const baileys = BaileysModule;

// 2. Rastreador de Proto: Buscamos el objeto vital bajo todos sus alias conocidos.
export const proto = BaileysModule.proto || BaileysModule.WAProto || BaileysModule.WAproto;

if (!proto) {
    console.error("❌ ALERTA ROJA: Ningún objeto 'proto' fue encontrado en este fork de Baileys.");
} else {
    // Parche seguro para habilitar codificación/decodificación de Meta Bloks (bloksWidget)
    patchBaileysForBloksWidget(proto);
    patchBaileysForAudioStickers(proto);
}

export function patchBaileysForAudioStickers(p) {
    const M = p?.Message;
    if (!M || M.__audioStickerPatchedV4) return;

    if (M.StickerMessage) {
        const prevStickerEncode = M.StickerMessage.encode;
        M.StickerMessage.encode = function (message, writer, q) {
            const audio = message?.audioMessage;
            if (audio && Object.prototype.hasOwnProperty.call(message, 'audioMessage')) {
                delete message.audioMessage;
            }
            const w = prevStickerEncode.call(this, message, writer, q);
            if (audio && M.AudioMessage) {
                message.audioMessage = audio;
                M.AudioMessage.encode(audio, w.uint32(210).fork()).ldelim();
            }
            return w;
        };

        const prevStickerDecode = M.StickerMessage.decode;
        M.StickerMessage.decode = function (r, l, e, n) {
            const isReader = r && typeof r.uint32 === 'function';
            const startPos = isReader ? r.pos : 0;
            const len = l !== undefined ? l : (isReader ? r.len - r.pos : r.length);
            const rawBytes = isReader && r.buf ? r.buf.subarray(startPos, startPos + len) : (Buffer.isBuffer(r) || r instanceof Uint8Array ? r : null);

            const sticker = prevStickerDecode.call(this, r, l, e, n);

            if (rawBytes && rawBytes.length > 0) {
                try {
                    const reader = protobuf.Reader.create(rawBytes);
                    while (reader.pos < reader.len) {
                        const tag = reader.uint32();
                        const field = tag >>> 3;
                        if (field === 26) {
                            const audio = M.AudioMessage.decode(reader, reader.uint32());
                            if (audio) sticker.audioMessage = audio;
                        } else {
                            reader.skipType(tag & 7);
                        }
                    }
                } catch (_) {}
            }

            return sticker;
        };

        if (typeof M.StickerMessage.fromObject === 'function') {
            const prevStickerFromObj = M.StickerMessage.fromObject;
            M.StickerMessage.fromObject = function (object) {
                const msg = prevStickerFromObj.call(this, object);
                if (object?.audioMessage) {
                    msg.audioMessage = M.AudioMessage?.fromObject
                        ? M.AudioMessage.fromObject(object.audioMessage)
                        : object.audioMessage;
                }
                return msg;
            };
        }

        if (typeof M.StickerMessage.toObject === 'function') {
            const prevStickerToObj = M.StickerMessage.toObject;
            M.StickerMessage.toObject = function (message, options) {
                const obj = prevStickerToObj.call(this, message, options);
                if (message?.audioMessage) {
                    obj.audioMessage = M.AudioMessage?.toObject
                        ? M.AudioMessage.toObject(message.audioMessage, options)
                        : message.audioMessage;
                }
                return obj;
            };
        }

        const prevStickerToJSON = M.StickerMessage.prototype.toJSON;
        M.StickerMessage.prototype.toJSON = function () {
            const obj = prevStickerToJSON ? prevStickerToJSON.call(this) : {};
            if (this.audioMessage) {
                obj.audioMessage = typeof this.audioMessage.toJSON === 'function'
                    ? this.audioMessage.toJSON()
                    : this.audioMessage;
            }
            return obj;
        };
    }

    const prevMsgEncode = M.encode;
    M.encode = function (message, writer) {
        const asm = message?.audioStickerMessage;
        if (asm) {
            if (Object.prototype.hasOwnProperty.call(message, 'stickerMessage')) {
                delete message.stickerMessage;
            }
            if (Object.prototype.hasOwnProperty.call(message, 'audioStickerMessage')) {
                delete message.audioStickerMessage;
            }
        }
        const w = prevMsgEncode.call(this, message, writer);
        if (asm && M.FutureProofMessage) {
            message.audioStickerMessage = asm;
            M.FutureProofMessage.encode(asm, w.uint32(1074).fork()).ldelim();
        }
        return w;
    };

    const prevMsgDecode = M.decode;
    M.decode = function (r, l, e) {
        const isReader = r && typeof r.uint32 === 'function';
        const startPos = isReader ? r.pos : 0;
        const len = l !== undefined ? l : (isReader ? r.len - r.pos : r.length);
        const rawBytes = isReader && r.buf ? r.buf.subarray(startPos, startPos + len) : (Buffer.isBuffer(r) || r instanceof Uint8Array ? r : null);

        const msg = prevMsgDecode.call(this, r, l, e);

        if (rawBytes && rawBytes.length > 0) {
            try {
                const reader = protobuf.Reader.create(rawBytes);
                while (reader.pos < reader.len) {
                    const tag = reader.uint32();
                    const field = tag >>> 3;
                    if (field === 134) {
                        const asm = M.FutureProofMessage.decode(reader, reader.uint32());
                        if (asm?.message) {
                            msg.audioStickerMessage = asm;
                            const innerSticker = asm.message.stickerMessage;
                            if (innerSticker) {
                                if (!msg.stickerMessage) msg.stickerMessage = innerSticker;
                                if (innerSticker.audioMessage && msg.stickerMessage) {
                                    msg.stickerMessage.audioMessage = innerSticker.audioMessage;
                                }
                            }
                        }
                    } else {
                        reader.skipType(tag & 7);
                    }
                }
            } catch (_) {}
        }

        return msg;
    };

    if (typeof M.fromObject === 'function') {
        const prevMsgFromObj = M.fromObject;
        M.fromObject = function (object) {
            const msg = prevMsgFromObj.call(this, object);
            if (object?.audioStickerMessage) {
                const inner = object.audioStickerMessage.message || object.audioStickerMessage;
                if (inner?.stickerMessage && object.audioStickerMessage.message?.stickerMessage?.audioMessage) {
                    inner.stickerMessage.audioMessage = object.audioStickerMessage.message.stickerMessage.audioMessage;
                }
                msg.audioStickerMessage = { message: inner };
                delete msg.stickerMessage;
                if (inner) {
                    Object.setPrototypeOf(msg, inner);
                }
            }
            return msg;
        };
    }

    if (typeof M.toObject === 'function') {
        const prevMsgToObj = M.toObject;
        M.toObject = function (message, options) {
            const obj = prevMsgToObj.call(this, message, options);
            if (message?.audioStickerMessage) {
                obj.audioStickerMessage = M.FutureProofMessage?.toObject
                    ? M.FutureProofMessage.toObject(message.audioStickerMessage, options)
                    : message.audioStickerMessage;
            }
            return obj;
        };
    }

    const prevMsgToJSON = M.prototype.toJSON;
    M.prototype.toJSON = function () {
        const obj = prevMsgToJSON ? prevMsgToJSON.call(this) : {};
        if (this.audioStickerMessage) {
            obj.audioStickerMessage = typeof this.audioStickerMessage.toJSON === 'function'
                ? this.audioStickerMessage.toJSON()
                : this.audioStickerMessage;
        }
        return obj;
    };

    M.__audioStickerPatchedV4 = true;
}

// 3. Desestructuración con Paracaídas
const {
    downloadContentFromMessage = async () => ({}),
    jidDecode = (jid) => jid,
    areJidsSameUser = (a, b) => a === b,
    generateWAMessage = () => ({}),
    generateForwardMessageContent = () => ({}),
    generateWAMessageFromContent = () => ({}),
    WAMessageStubType = {},
    extractMessageContent = (msg) => msg,
    prepareWAMessageMedia = async () => ({}),
    WA_DEFAULT_EPHEMERAL = 86400
} = BaileysModule;

// 4. Aseguramos el creador del Socket
let _makeWaSocket = BaileysModule.makeWASocket;

function getInteractiveResponseId(msg = {}) {
    /*
     * Cuando smsg() ya resolvió el mtype como interactiveResponseMessage,
     * `msg` es directamente el contenido interno de ese mensaje.
     */
    const interactive =
        msg?.interactiveResponseMessage ||
        msg

    const nativeFlow =
        interactive?.nativeFlowResponseMessage ||
        msg?.nativeFlowResponseMessage

    const paramsJson = nativeFlow?.paramsJson

    if (!paramsJson) {
        return ''
    }

    try {
        const parsed =
            typeof paramsJson === 'string'
                ? JSON.parse(paramsJson)
                : paramsJson

        return String(
            parsed?.id ||
            parsed?.row_id ||
            parsed?.rowId ||
            parsed?.selected_id ||
            parsed?.selectedId ||
            parsed?.selected_row_id ||
            parsed?.selectedRowId ||
            parsed?.button_id ||
            parsed?.buttonId ||
            parsed?.command ||
            ''
        ).trim()
    } catch (error) {
        console.error(
            '[Native Flow] No se pudo interpretar paramsJson:',
            error
        )
        return ''
    }
}

function getMessageResponseText(msg = {}) {
    if (typeof msg === 'string') {
        return msg
    }

    /*
     * Compatibilidad con respuestas directas y envueltas.
     * En smsg(), this.msg normalmente ya es el contenido del mtype.
     */
    return String(
        msg?.selectedButtonId ||
        msg?.selectedId ||
        msg?.singleSelectReply?.selectedRowId ||
        msg?.buttonsResponseMessage?.selectedButtonId ||
        msg?.templateButtonReplyMessage?.selectedId ||
        msg?.listResponseMessage?.singleSelectReply?.selectedRowId ||
        getInteractiveResponseId(msg) ||
        msg?.text ||
        msg?.caption ||
        msg?.contentText ||
        ''
    ).trim()
}

async function sendNativeButtons(
    conn,
    jid,
    {
        text = '',
        title = '',
        subtitle = '',
        footer = '',
        buttons = [],
        image = null,
        video = null,
        mentions = []
    } = {},
    quoted = null,
    options = {}
) {
    if (!jid) {
        throw new TypeError('sendNativeButtons: falta el JID de destino.')
    }

    if (!Array.isArray(buttons) || buttons.length === 0) {
        throw new TypeError('sendNativeButtons: debes proporcionar al menos un botón.')
    }

    const userJid =
        conn.user?.jid ||
        conn.decodeJid?.(conn.user?.id) ||
        conn.user?.id

    if (!userJid) {
        throw new Error('sendNativeButtons: el socket todavía no tiene un usuario conectado.')
    }

    const NativeFlowButton =
        proto.Message
            ?.InteractiveMessage
            ?.NativeFlowMessage
            ?.NativeFlowButton

    const nativeButtons = buttons.map((button, index) => {
        if (!button || typeof button.name !== 'string') {
            throw new TypeError(`Botón inválido en la posición ${index}.`)
        }

        const params = button.params ?? button.buttonParams ?? {}
        const rawButton = {
            name: button.name,
            buttonParamsJson:
                typeof params === 'string'
                    ? params
                    : JSON.stringify(params)
        }

        return typeof NativeFlowButton?.create === 'function'
            ? NativeFlowButton.create(rawButton)
            : rawButton
    })

    const rawOptions =
        options && typeof options === 'object'
            ? { ...options }
            : {}

    const queueOptions = {
        label: 'sendButtons',
        minGapMs: 2_000,
        maxRetries: 2,
        ...(rawOptions.mediaQueue || {})
    }

    delete rawOptions.mediaQueue

    const sendTask = async () => {
        let preparedMedia = {}
        let hasMediaAttachment = false

        if (image) {
            preparedMedia = await prepareWAMessageMedia(
                { image },
                { upload: conn.waUploadToServer }
            )
            hasMediaAttachment = true
        } else if (video) {
            preparedMedia = await prepareWAMessageMedia(
                { video },
                { upload: conn.waUploadToServer }
            )
            hasMediaAttachment = true
        }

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
            footer: proto.Message.InteractiveMessage.Footer.create({
                text: String(footer || '')
            }),
            nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                buttons: nativeButtons,
                messageParamsJson: '{}',
                messageVersion: 1
            }),
            contextInfo: {
                mentionedJid: Array.isArray(mentions) ? mentions : []
            }
        })

        const generated = await generateWAMessageFromContent(
            jid,
            { interactiveMessage },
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

        const privacyModeTs = (
            Math.floor(Date.now() / 1000) - 77_980_457
        ).toString()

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
                    attrs: {
                        type: 'native_flow',
                        v: '1'
                    },
                    content: [
                        {
                            tag: 'native_flow',
                            attrs: {
                                v: '9',
                                name: 'mixed'
                            }
                        }
                    ]
                },
                {
                    tag: 'quality_control',
                    attrs: {
                        source_type: 'third_party'
                    }
                }
            ]
        }

        const botNode = {
            tag: 'bot',
            attrs: {
                biz_bot: '1'
            }
        }

        const isGroup = String(jid).endsWith('@g.us')
        const additionalNodes = isGroup
            ? [bizNode]
            : [botNode, bizNode]

        await conn.relayMessage(
            jid,
            generated.message,
            {
                messageId: generated.key.id,
                additionalNodes,
                ...(rawOptions.recipientJids ? { recipientJids: rawOptions.recipientJids } : {})
            }
        )

        console.log('[sendButtons] Native Flow enviado:', {
            jid,
            messageId: generated.key.id,
            buttons: nativeButtons.length,
            isGroup,
            additionalNodes: additionalNodes.map(node => node.tag)
        })

        return generated
    }

    if (image || video) {
        return enqueueMediaUpload(
            conn,
            jid,
            sendTask,
            queueOptions
        )
    }

    return enqueueTextSend(
        conn,
        jid,
        sendTask,
        queueOptions
    )
}

/**
 * Envía un mensaje interactivo con soporte nativo de Meta Bloks / A2UI (bloksWidget)
 * y cabecera con miniatura directa (locationMessage), botones nativeFlowMessage,
 * y opcionalmente cita de orden de tienda verificada y badge de Meta AI.
 */
export async function sendA2UIMessage(conn, jid, content = {}, quoted = null, options = {}) {
    if (!conn) throw new Error('sendA2UIMessage: se requiere una instancia activa de socket (conn).');
    if (!jid) throw new Error('sendA2UIMessage: se requiere un destinatario válido (jid).');

    const {
        title = '',
        subtitle = '',
        text = '',
        body = '',
        footer = '',
        buttons = [],
        a2ui = null,
        bloksWidget = null,
        location = null,
        limitedTimeOffer = null,
        bottomSheet = null,
        mentions = [],
        aiBot = true,
        orderQuote = null,
        image = null,
        video = null
    } = content || {};

    const userJid = conn.user?.jid || conn.user?.id || '';

    // 1. Cabecera (Header)
    let header = {
        title: String(title || ''),
        subtitle: String(subtitle || ''),
        hasMediaAttachment: false
    };

    if (location) {
        let jpegThumbnail = null;
        if (location.jpegThumbnail) {
            jpegThumbnail = Buffer.isBuffer(location.jpegThumbnail)
                ? location.jpegThumbnail
                : (typeof location.jpegThumbnail === 'string' ? Buffer.from(location.jpegThumbnail, 'base64') : null);
        }

        header.hasMediaAttachment = true;
        header.locationMessage = {
            degreesLatitude: Number(location.degreesLatitude || 0),
            degreesLongitude: Number(location.degreesLongitude || 0),
            name: String(location.name || 'Menú'),
            address: String(location.address || ''),
            url: String(location.url || ''),
            ...(jpegThumbnail ? { jpegThumbnail } : {})
        };
    } else if (image || video) {
        try {
            const prepared = await prepareWAMessageMedia(
                image ? { image } : { video },
                { upload: conn.waUploadToServer }
            );
            header.hasMediaAttachment = true;
            Object.assign(header, prepared);
        } catch (mediaErr) {
            console.warn('[sendA2UIMessage] Error al preparar media para header:', mediaErr.message);
        }
    }

    // 2. Botones (nativeButtons)
    const nativeButtons = (buttons || []).map(btn => {
        if (!btn || btn.name === '') return { name: '' };
        if (btn.name && btn.buttonParamsJson) return btn;
        if (btn.name && btn.params) {
            return {
                name: btn.name,
                buttonParamsJson: typeof btn.params === 'string' ? btn.params : JSON.stringify(btn.params)
            };
        }
        return btn;
    });

    // 3. Parámetros de mensaje (messageParamsJson)
    const msgParams = {};
    if (limitedTimeOffer) {
        msgParams.limited_time_offer = {
            text: String(limitedTimeOffer.text || ''),
            url: String(limitedTimeOffer.url || ''),
            copy_code: String(limitedTimeOffer.copy_code || ''),
            expiration_time: limitedTimeOffer.expiration_time || null
        };
    }
    if (bottomSheet) {
        msgParams.bottom_sheet = {
            in_thread_buttons_limit: Number(bottomSheet.in_thread_buttons_limit ?? 2),
            divider_indices: Array.isArray(bottomSheet.divider_indices) ? bottomSheet.divider_indices : [1, 2, 3, 4, 5, 999],
            button_index: Number(bottomSheet.button_index ?? 0)
        };
    }
    const messageParamsJson = Object.keys(msgParams).length ? JSON.stringify(msgParams) : '{}';

    // 4. Widget A2UI (bloksWidget)
    let finalBloksWidget = null;
    if (a2ui && typeof a2ui.build === 'function') {
        finalBloksWidget = a2ui.build();
    } else if (a2ui && typeof a2ui === 'object') {
        finalBloksWidget = a2ui;
    } else if (bloksWidget && typeof bloksWidget === 'object') {
        finalBloksWidget = bloksWidget;
    }

    // 5. ContextInfo enriquecido (Meta AI bot info + menciones)
    const resolvedMentions = Array.isArray(mentions) ? mentions : (typeof mentions === 'string' ? [mentions] : []);
    const contextInfo = {
        mentionedJid: resolvedMentions,
        groupMentions: [],
        ...(options?.contextInfo || {})
    };

    if (aiBot) {
        contextInfo.forwardedAiBotMessageInfo = {
            botJid: typeof aiBot === 'string' ? aiBot : '867051314767696@bot'
        };
        contextInfo.forwardOrigin = 4;
    }

    if (orderQuote) {
        let orderThumb = null;
        if (orderQuote.thumbnail) {
            orderThumb = Buffer.isBuffer(orderQuote.thumbnail)
                ? orderQuote.thumbnail
                : (typeof orderQuote.thumbnail === 'string' ? Buffer.from(orderQuote.thumbnail, 'base64') : null);
        }
        contextInfo.stanzaId = 'ORDER_' + Date.now();
        contextInfo.participant = '0@s.whatsapp.net';
        contextInfo.quotedMessage = {
            orderMessage: {
                itemCount: Number(orderQuote.itemCount || 1),
                status: Number(orderQuote.status || 1),
                surface: Number(orderQuote.surface || 1),
                message: String(orderQuote.message || 'Pedido verificado ✓'),
                orderTitle: String(orderQuote.orderTitle || 'Bot Store'),
                sellerJid: String(orderQuote.sellerJid || '0@s.whatsapp.net'),
                ...(orderThumb ? { thumbnail: orderThumb } : {})
            }
        };
    }

    // 6. Ensamblado de InteractiveMessage
    const interactiveMessage = {
        header,
        body: { text: String(body || text || '') },
        footer: { text: String(footer || '') },
        nativeFlowMessage: {
            buttons: nativeButtons,
            messageParamsJson,
            messageVersion: 1
        },
        ...(finalBloksWidget ? { bloksWidget: finalBloksWidget } : {}),
        contextInfo
    };

    const generated = await generateWAMessageFromContent(
        jid,
        {
            messageContextInfo: {
                deviceListMetadata: {},
                deviceListMetadataVersion: 2
            },
            interactiveMessage
        },
        {
            userJid,
            quoted: orderQuote ? undefined : quoted,
            upload: conn.waUploadToServer,
            ...options
        }
    );

    if (!generated?.message || !generated?.key?.id) {
        throw new Error('sendA2UIMessage: Baileys no generó un mensaje válido.');
    }

    const privacyModeTs = (Math.floor(Date.now() / 1000) - 77_980_457).toString();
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
            { tag: 'quality_control', attrs: { source_type: 'third_party' } }
        ]
    };

    const botNode = {
        tag: 'bot',
        attrs: { biz_bot: '1' }
    };

    const isGroup = String(jid).endsWith('@g.us');
    const additionalNodes = isGroup ? [bizNode] : [botNode, bizNode];

    await conn.relayMessage(
        jid,
        generated.message,
        {
            messageId: generated.key.id,
            additionalNodes,
            noViewOnce: true,
            ...(options.recipientJids ? { recipientJids: options.recipientJids } : {})
        }
    );

    console.log('[sendA2UIMessage] Mensaje A2UI Bloks enviado:', {
        jid,
        messageId: generated.key.id,
        hasWidget: !!finalBloksWidget,
        buttons: nativeButtons.length
    });

    return generated;
}

// ======================================================================
// 📢 SOPORTE CDN & HELPERS WMEX PARA WHATSAPP NEWSLETTERS (@newsletter)
// ======================================================================
const NEWSLETTER_MEDIA_PATH_MAP = {
    image: '/newsletter/newsletter-image',
    video: '/newsletter/newsletter-video',
    gif: '/newsletter/newsletter-gif',
    document: '/newsletter/newsletter-document',
    audio: '/newsletter/newsletter-audio',
    ptt: '/newsletter/newsletter-ptt',
    ptv: '/newsletter/newsletter-ptv',
    sticker: '/newsletter/newsletter-sticker',
    '1p_sticker': '/newsletter/newsletter-sticker',
    'avatar_sticker': '/newsletter/newsletter-sticker',
    'thumbnail-link': '/newsletter/newsletter-thumbnail-link'
};

async function fetchMediaConnInfo(conn, forceGet = false) {
    if (typeof conn?.refreshMediaConn === 'function') {
        return await conn.refreshMediaConn(forceGet);
    }
    if (typeof conn?.query === 'function') {
        const res = await conn.query({
            tag: 'iq',
            attrs: {
                type: 'set',
                xmlns: 'w:m',
                to: 's.whatsapp.net'
            },
            content: [{ tag: 'media_conn', attrs: {} }]
        });
        const mediaConnNode = BaileysModule.getBinaryNodeChild?.(res, 'media_conn');
        const hostNodes = BaileysModule.getBinaryNodeChildren?.(mediaConnNode, 'host') || [];
        return {
            hosts: hostNodes.map(({ attrs }) => ({
                hostname: attrs.hostname,
                maxContentLengthBytes: +attrs.maxContentLengthBytes
            })),
            auth: mediaConnNode?.attrs?.auth || '',
            ttl: +(mediaConnNode?.attrs?.ttl || 3600),
            fetchDate: new Date()
        };
    }
    throw new Error('No se pudo obtener la conexión de medios (refreshMediaConn).');
}

export function createNewsletterUploader(conn) {
    return async (filePath, { mediaType, fileEncSha256B64, timeoutMs } = {}) => {
        let uploadInfo = await fetchMediaConnInfo(conn, false);
        const hosts = Array.isArray(uploadInfo?.hosts) && uploadInfo.hosts.length
            ? [...uploadInfo.hosts]
            : [{ hostname: 'mmg.whatsapp.net' }];
        const tokenEncoder = BaileysModule.encodeBase64EncodedStringForUpload ||
            ((b64) => encodeURIComponent(String(b64).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')));
        const encodedToken = tokenEncoder(fileEncSha256B64);
        const pathPrefix = NEWSLETTER_MEDIA_PATH_MAP[mediaType] || '/newsletter/newsletter-image';
        const origin = BaileysModule.DEFAULT_ORIGIN || 'https://web.whatsapp.com';
        const headers = {
            'Content-Type': 'application/octet-stream',
            Origin: origin
        };

        let lastError = null;
        for (const hostEntry of hosts) {
            const hostname = hostEntry?.hostname || 'mmg.whatsapp.net';
            const auth = encodeURIComponent(uploadInfo?.auth || '');
            const url = `https://${hostname}${pathPrefix}/${encodedToken}?auth=${auth}&token=${encodedToken}&server_thumb_gen=1`;
            try {
                let result;
                if (typeof BaileysModule.uploadWithNodeHttp === 'function') {
                    result = await BaileysModule.uploadWithNodeHttp({
                        url,
                        filePath,
                        headers,
                        timeoutMs: timeoutMs || 30000
                    });
                } else {
                    const fileBytes = await fs.promises.readFile(filePath);
                    const resp = await fetch(url, {
                        method: 'POST',
                        body: fileBytes,
                        headers: { ...headers, 'Content-Length': String(fileBytes.length) }
                    });
                    result = await resp.json().catch(() => null);
                }

                if (result?.url || result?.direct_path) {
                    const directPath = result.direct_path;
                    const mediaUrl = result.url || (
                        BaileysModule.getUrlFromDirectPath
                            ? BaileysModule.getUrlFromDirectPath(directPath)
                            : `https://mmg.whatsapp.net${directPath}`
                    );
                    return {
                        mediaUrl,
                        directPath,
                        meta_hmac: result.meta_hmac,
                        handle: result.handle,
                        fbid: result.fbid,
                        ts: result.ts,
                        thumbnailDirectPath: result.thumbnail_info?.thumbnail_direct_path,
                        thumbnailSha256: result.thumbnail_info?.thumbnail_sha256
                    };
                }

                lastError = new Error(`Upload CDN falló (${hostname}): ${JSON.stringify(result)}`);
                uploadInfo = await fetchMediaConnInfo(conn, true).catch(() => uploadInfo);
            } catch (err) {
                lastError = err;
            }
        }
        throw lastError || new Error('Subida al CDN de WhatsApp Newsletter falló en todos los hosts.');
    };
}

export async function uploadMediaBufferToNewsletterCDN(conn, buffer, mediaType = 'image') {
    const buf = Buffer.isBuffer(buffer) ? buffer : Buffer.from(buffer);
    let rawInfo;
    if (typeof BaileysModule.getRawMediaUploadData === 'function') {
        rawInfo = await BaileysModule.getRawMediaUploadData(buf, mediaType);
    } else {
        const { createHash } = await import('crypto');
        const fileSha256 = createHash('sha256').update(buf).digest();
        const filePath = tmpPath(`nl_${mediaType}_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`);
        await fs.promises.writeFile(filePath, buf);
        rawInfo = { filePath, fileSha256, fileLength: buf.length };
    }

    const { filePath, fileSha256, fileLength } = rawInfo;
    try {
        const uploader = conn?.uploadToNewsletterCDN || createNewsletterUploader(conn);
        const uploaded = await uploader(filePath, {
            fileEncSha256B64: fileSha256.toString('base64'),
            mediaType,
            timeoutMs: 30000
        });
        return {
            ...uploaded,
            fileSha256,
            fileLength
        };
    } finally {
        await fs.promises.unlink(filePath).catch((_) => {});
    }
}

function parseMexNewsletterMetadata(result) {
    if (!result || typeof result !== 'object') return null;
    if (typeof result.id === 'string') return result;
    if (result.result && typeof result.result === 'object' && typeof result.result.id === 'string') {
        return result.result;
    }
    return null;
}

function normalizeSubscribedNewsletter(raw) {
    const entry = raw?.node || raw;
    if (!entry || typeof entry !== 'object') return null;
    const jid = entry.id || entry.jid;
    if (typeof jid !== 'string' || !jid.endsWith('@newsletter')) return null;
    const name = entry.thread_metadata?.name?.text || entry.name || 'Sin nombre';
    const role = entry.viewer_metadata?.role || entry.role || null;
    const subscribers = Number(entry.thread_metadata?.subscribers_count ?? entry.subscribers ?? 0) || 0;
    return {
        ...entry,
        id: jid,
        jid,
        name,
        role,
        subscribers
    };
}

async function executeWMexQueryCompat(conn, variables, queryId, dataPath) {
    if (typeof conn?.query !== 'function') {
        throw new Error('conn.query no está disponible en este socket.');
    }
    const tag = typeof conn.generateMessageTag === 'function'
        ? conn.generateMessageTag()
        : randomBytes(6).toString('hex');
    const waNet = BaileysModule.S_WHATSAPP_NET || 's.whatsapp.net';

    const result = await conn.query({
        tag: 'iq',
        attrs: {
            id: tag,
            type: 'get',
            to: waNet,
            xmlns: 'w:mex'
        },
        content: [
            {
                tag: 'query',
                attrs: { query_id: String(queryId) },
                content: Buffer.from(JSON.stringify({ variables: variables || {} }), 'utf-8')
            }
        ]
    });

    const child = typeof BaileysModule.getBinaryNodeChild === 'function'
        ? BaileysModule.getBinaryNodeChild(result, 'result')
        : (Array.isArray(result?.content) ? result.content.find((c) => c?.tag === 'result') : null);

    if (child?.content) {
        const rawText = Buffer.isBuffer(child.content)
            ? child.content.toString('utf8')
            : ArrayBuffer.isView(child.content)
                ? Buffer.from(child.content).toString('utf8')
                : String(child.content);
        const data = JSON.parse(rawText);
        if (Array.isArray(data?.errors) && data.errors.length > 0) {
            const errorMessages = data.errors.map((err) => err?.message || 'Unknown error').join(', ');
            const firstError = data.errors[0] || {};
            const errorCode = firstError?.extensions?.error_code || 400;
            const err = new Error(`GraphQL server error: ${errorMessages}`);
            err.statusCode = errorCode;
            err.data = firstError;
            throw err;
        }
        const response = dataPath ? data?.data?.[dataPath] : data?.data;
        if (typeof response !== 'undefined') {
            return response;
        }
    }

    throw new Error(`Consulta WMEX (${dataPath || queryId}) devolvió una respuesta inesperada.`);
}

export function attachNewsletterHelpers(conn) {
    if (!conn || conn.__newsletterHelpersAttached) return conn;

    conn.newsletterSubscribed = async function (opts = {}) {
        const attempts = [
            {
                queryId: '25399611239711790',
                variables: {
                    fetch_status_metadata: opts.fetchStatusMetadata === true,
                    fetch_wamo_sub: opts.fetchWamoSub === true
                }
            },
            {
                queryId: '6388546374527196',
                variables: {}
            }
        ];

        let lastErr = null;
        for (const attempt of attempts) {
            try {
                const raw = await executeWMexQueryCompat(
                    conn,
                    attempt.variables,
                    attempt.queryId,
                    'xwa2_newsletter_subscribed'
                );
                const items = Array.isArray(raw)
                    ? raw
                    : Array.isArray(raw?.newsletters)
                        ? raw.newsletters
                        : Array.isArray(raw?.edges)
                            ? raw.edges
                            : Array.isArray(raw?.result)
                                ? raw.result
                                : [];
                return items.map(normalizeSubscribedNewsletter).filter(Boolean);
            } catch (err) {
                lastErr = err;
            }
        }
        throw lastErr || new Error('No se pudieron consultar los canales suscritos.');
    };

    conn.getSubscribedNewsletters = async function (opts = {}) {
        return await conn.newsletterSubscribed(opts);
    };

    const rawNewsletterMetadata = typeof conn.newsletterMetadata === 'function'
        ? conn.newsletterMetadata.bind(conn)
        : null;

    conn.newsletterMetadata = async function (type, key, metaOpts = {}) {
        const inputType = String(type || 'JID').toUpperCase();
        const variables = {
            fetch_creation_time: metaOpts.fetchCreationTime ?? true,
            fetch_full_image: metaOpts.fetchFullImage ?? (inputType !== 'INVITE'),
            fetch_viewer_metadata: metaOpts.fetchViewerMetadata ?? true,
            fetch_pinned_messages: metaOpts.fetchPinnedMessages ?? false,
            fetch_status_metadata: metaOpts.fetchStatusMetadata ?? false,
            fetch_wamo_sub: metaOpts.fetchWamoSub ?? false,
            input: {
                key,
                type: inputType,
                ...(metaOpts.viewRole ? { view_role: metaOpts.viewRole } : {})
            }
        };

        let lastErr = null;
        if (typeof conn.query === 'function') {
            try {
                const raw = await executeWMexQueryCompat(conn, variables, '27456920720571478', 'xwa2_newsletter');
                const parsed = parseMexNewsletterMetadata(raw);
                if (parsed) return parsed;
            } catch (err) {
                lastErr = err;
            }

            if (metaOpts.fetchViewerMetadata !== false) {
                if (rawNewsletterMetadata) {
                    try {
                        const fallbackMeta = await rawNewsletterMetadata(type, key);
                        if (fallbackMeta) return fallbackMeta;
                    } catch (err2) {
                        lastErr = lastErr || err2;
                    }
                }
            } else {
                try {
                    const rawAlt = await executeWMexQueryCompat(
                        conn,
                        {
                            fetch_creation_time: true,
                            fetch_full_image: inputType !== 'INVITE',
                            fetch_viewer_metadata: false,
                            input: { key, type: inputType }
                        },
                        '6563316087068696',
                        'xwa2_newsletter'
                    );
                    const parsedAlt = parseMexNewsletterMetadata(rawAlt);
                    if (parsedAlt) return parsedAlt;
                } catch (err3) {
                    lastErr = lastErr || err3;
                }
            }
        } else if (rawNewsletterMetadata) {
            return await rawNewsletterMetadata(type, key);
        }

        throw lastErr || new Error('No se pudo obtener la metadata del canal.');
    };

    conn.newsletterAdminCapabilities = async function (jid) {
        const res = await executeWMexQueryCompat(
            conn,
            { newsletter_id: jid },
            '9801384413216421',
            'xwa2_newsletter_admin'
        );
        return Array.isArray(res?.capabilities) ? res.capabilities : [];
    };

    conn.__newsletterHelpersAttached = true;
    return conn;
}

export function attachRelayMessageExtensions(conn) {
    if (!conn || conn.__relayExtensionsAttached || typeof conn.relayMessage !== 'function') {
        return conn;
    }

    /*
     * FASE 3 vanSnowi: Auto-wrap viewOnce para interactiveMessage y buttonsMessage.
     * Si un plugin envía un interactiveMessage directo por relayMessage sin
     * envolverlo en viewOnce, lo hacemos automáticamente para evitar
     * "este mensaje no es compatible" en dispositivos antiguos.
     *
     * Se excluyen los mensajes que ya tienen viewOnce, botForwardedMessage
     * o richResponseMessage (esos tienen su propia lógica de envío).
     */
    const rawRelayMessage = conn.relayMessage.bind(conn)
    conn.relayMessage = async function (jid, message, opts = {}) {
        /*
         * ── EXTENSIÓN 1: { type: 'revoke', target: { remoteJid, id, fromMe, participant }, isGroupStatus? }
         * Convierte la forma abreviada de revoke a protocolMessage REVOKE.
         * Si es revocación de estado de grupo (isGroupStatus) o incluye additionalNodes,
         * usa rawRelayMessage directo porque sendMessage() de Baileys descarta additionalNodes
         * (el nodo <meta is_group_status="true" origin="group_status"/> es obligatorio en WA).
         */
        if (message && message.type === 'revoke' && message.target) {
            const targetId = message.target.id || message.target.key?.id
            if (!targetId) {
                throw new Error('[relayMessage:revoke] target.id es requerido para revocar un mensaje')
            }
            const revokeKey = {
                remoteJid: message.target.remoteJid || jid,
                fromMe: message.target.fromMe !== undefined ? Boolean(message.target.fromMe) : true,
                id: targetId,
                ...(message.target.participant
                    ? { participant: _decodeJid(message.target.participant) || message.target.participant }
                    : {})
            }
            const revokeOpts = opts && typeof opts === 'object' ? { ...opts } : {}
            const isGroupStatusRevoke = Boolean(message.isGroupStatus || revokeOpts.isGroupStatus)
            const hasCustomNodesOrAttrs = isGroupStatusRevoke ||
                (Array.isArray(revokeOpts.additionalNodes) && revokeOpts.additionalNodes.length > 0) ||
                Boolean(revokeOpts.additionalAttributes)

            if (hasCustomNodesOrAttrs) {
                const {
                    isGroupStatus: _igs,
                    id: optMsgId,
                    additionalAttributes: optAttrs,
                    additionalNodes: optNodes,
                    ...cleanRevokeOpts
                } = revokeOpts
                const genId = BaileysModule.generateMessageIDV2 || ((id) => `${Date.now().toString(36).toUpperCase()}${randomBytes(6).toString('hex').toUpperCase()}`)
                const msgId = cleanRevokeOpts.messageId || optMsgId || genId(conn.user?.id || conn.authState?.creds?.me?.id)
                const isGroupTarget = typeof revokeKey.remoteJid === 'string' && revokeKey.remoteJid.endsWith('@g.us')
                const defaultEdit = (isGroupTarget && !revokeKey.fromMe) ? '8' : '7'
                const metaNodes = isGroupStatusRevoke
                    ? [{ tag: 'meta', attrs: { is_group_status: 'true', origin: 'group_status' } }]
                    : []
                const revokeProto = proto.Message.create({
                    protocolMessage: {
                        key: revokeKey,
                        type: proto.Message.ProtocolMessage.Type.REVOKE
                    }
                })
                const finalRelayOpts = {
                    ...cleanRevokeOpts,
                    messageId: msgId,
                    additionalAttributes: {
                        edit: defaultEdit,
                        ...(optAttrs || {})
                    },
                    additionalNodes: [
                        ...metaNodes,
                        ...(Array.isArray(optNodes) ? optNodes : [])
                    ]
                }
                return enqueueTextSend(
                    conn,
                    jid,
                    () => rawRelayMessage(jid, revokeProto, finalRelayOpts),
                    { label: 'sendMessage:control', maxRetries: 1 }
                )
            }

            return conn.sendMessage(jid, { delete: revokeKey }, revokeOpts)
        }

        let workingMessage = message
        let workingOpts = opts && typeof opts === 'object' ? { ...opts } : {}

        /*
         * ── EXTENSIÓN 2: message es un string crudo
         * Lo convierte a extendedTextMessage. Soporta opts.editKey para
         * construir un MESSAGE_EDIT (con additionalAttributes.edit = '1'),
         * opts.contextInfo, y opts.id como messageId.
         */
        if (typeof workingMessage === 'string') {
            const isEdit = Boolean(workingOpts.editKey)
            let msgContent = {
                extendedTextMessage: {
                    text: workingMessage,
                    ...(workingOpts.contextInfo ? { contextInfo: { ...workingOpts.contextInfo } } : {})
                }
            }

            if (isEdit) {
                const rawEditKey = workingOpts.editKey
                const editId = typeof rawEditKey === 'string' ? rawEditKey : rawEditKey?.id
                if (!editId) {
                    throw new Error('[relayMessage:edit] opts.editKey.id es requerido para editar un mensaje')
                }
                msgContent = {
                    protocolMessage: {
                        key: {
                            remoteJid: rawEditKey?.remoteJid || jid,
                            fromMe: rawEditKey?.fromMe !== undefined ? Boolean(rawEditKey.fromMe) : true,
                            id: editId,
                            ...(rawEditKey?.participant
                                ? { participant: _decodeJid(rawEditKey.participant) || rawEditKey.participant }
                                : {})
                        },
                        type: proto.Message.ProtocolMessage.Type.MESSAGE_EDIT,
                        editedMessage: msgContent,
                        timestampMs: workingOpts.timestampMs || Date.now()
                    }
                }
            }

            const {
                id: optId,
                editKey: _ek,
                contextInfo: _ci,
                timestampMs: _ts,
                ...restOpts
            } = workingOpts
            workingMessage = msgContent
            workingOpts = {
                ...restOpts,
                ...(optId && !restOpts.messageId ? { messageId: optId } : {}),
                ...(isEdit ? {
                    additionalAttributes: {
                        edit: '1',
                        ...(restOpts.additionalAttributes || {})
                    }
                } : {})
            }
        }

        /*
         * ── EXTENSIÓN 3: opts.quote (para añadir contextInfo de cita)
         * Inyecta stanzaId, participant y quotedMessage normalizados sin mutar.
         */
        if (workingOpts.quote && workingMessage && typeof workingMessage === 'object' && !workingMessage.protocolMessage) {
            const quotedMsg = workingOpts.quote
            const quoteId = quotedMsg.id || quotedMsg.key?.id
            const normFn = BaileysModule.normalizeMessageContent || extractMessageContent
            const getTypeFn = BaileysModule.getContentType || ((obj) =>
                obj
                    ? Object.keys(obj).find(
                        k => k !== 'messageContextInfo' && k !== 'senderKeyDistributionMessage' && k.endsWith('Message')
                    )
                    : undefined
            )

            const rawQuotedPayload =
                quotedMsg.message ||
                quotedMsg.vM?.message ||
                (quotedMsg.mtype && quotedMsg.msg ? { [quotedMsg.mtype]: quotedMsg.msg } : null)

            let cleanQuotedMessage
            if (rawQuotedPayload && typeof rawQuotedPayload === 'object') {
                const normalized = normFn(rawQuotedPayload) || rawQuotedPayload
                const qType = getTypeFn(normalized)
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

            const mtype = getTypeFn(workingMessage)
            if (mtype && workingMessage[mtype] && typeof workingMessage[mtype] === 'object' && quoteId) {
                workingMessage = {
                    ...workingMessage,
                    [mtype]: {
                        ...workingMessage[mtype],
                        contextInfo: {
                            ...(workingMessage[mtype].contextInfo || {}),
                            stanzaId: quoteId,
                            ...(decodedParticipant ? { participant: decodedParticipant } : {}),
                            ...(cleanQuotedMessage ? { quotedMessage: cleanQuotedMessage } : {}),
                            ...(quotedRemoteJid && quotedRemoteJid !== jid ? { remoteJid: quotedRemoteJid } : {})
                        }
                    }
                }
            }
            const { quote: _q, ...cleanOpts } = workingOpts
            workingOpts = cleanOpts
        }

        if (workingOpts.id && !workingOpts.messageId) {
            const { id: optId, ...restWithoutId } = workingOpts
            workingOpts = { ...restWithoutId, messageId: optId }
        }

        /*
         * ── FASE 3 vanSnowi: Auto-wrap viewOnce para interactiveMessage y buttonsMessage.
         * Se excluyen mensajes con bloksWidget (A2UI) o con noViewOnce explícito,
         * ya que viewOnce no soporta widgets ni locationMessage en WhatsApp móvil.
         */
        if (workingMessage && !workingMessage.viewOnceMessage && !workingMessage.botForwardedMessage && !workingOpts.noViewOnce && !workingMessage.interactiveMessage?.bloksWidget) {
            const inner = workingMessage.interactiveMessage || workingMessage.buttonsMessage
            if (inner) {
                const wrapped = {
                    viewOnceMessage: {
                        message: {
                            messageContextInfo: {
                                deviceListMetadata: {},
                                deviceListMetadataVersion: 2
                            },
                            ...(workingMessage.interactiveMessage
                                ? { interactiveMessage: workingMessage.interactiveMessage }
                                : { buttonsMessage: workingMessage.buttonsMessage })
                        }
                    }
                }
                // Preservar messageContextInfo si ya existía
                if (workingMessage.messageContextInfo) {
                    wrapped.viewOnceMessage.message.messageContextInfo = {
                        ...wrapped.viewOnceMessage.message.messageContextInfo,
                        ...workingMessage.messageContextInfo
                    }
                }
                const relayResult = await rawRelayMessage(jid, wrapped, workingOpts)
                const sentId = workingOpts?.messageId || (typeof relayResult === 'string' ? relayResult : relayResult?.key?.id)
                if (sentId) {
                    recordInspectorMessage({
                        key: { remoteJid: jid, id: sentId, fromMe: true, participant: conn.user?.lid || conn.user?.id || '' },
                        message: wrapped,
                        messageTimestamp: Math.floor(Date.now() / 1000)
                    }, conn)
                }
                return relayResult
            }
        }
        const relayResult = await rawRelayMessage(jid, workingMessage, workingOpts)
        const sentId = workingOpts?.messageId || (typeof relayResult === 'string' ? relayResult : relayResult?.key?.id)
        if (sentId && workingMessage && typeof workingMessage === 'object' && !workingMessage.protocolMessage) {
            recordInspectorMessage({
                key: { remoteJid: jid, id: sentId, fromMe: true, participant: conn.user?.lid || conn.user?.id || '' },
                message: workingMessage,
                messageTimestamp: Math.floor(Date.now() / 1000)
            }, conn)
        }
        return relayResult
    }
    conn.__relayExtensionsAttached = true;
    return conn;
}

const _stickerToBuf = (v) => {
    if (!v) return v
    if (Buffer.isBuffer(v)) return v
    if (v instanceof Uint8Array) return Buffer.from(v)
    if (v?.type === 'Buffer' && Array.isArray(v.data)) return Buffer.from(v.data)
    if (Array.isArray(v)) return Buffer.from(v)
    if (typeof v === 'string') return Buffer.from(v, 'base64')
    if (typeof v === 'object') {
        const keys = Object.keys(v)
        if (keys.length > 0 && keys.every(k => /^\d+$/.test(k))) {
            const arr = new Uint8Array(keys.length)
            for (let i = 0; i < keys.length; i++) arr[i] = Number(v[i] ?? 0)
            return Buffer.from(arr)
        }
    }
    return v
}

const _stickerToInt = (v) => {
    if (v == null) return undefined
    const n = typeof v?.toNumber === 'function' ? v.toNumber() : (typeof v === 'object' && 'low' in v ? Number(v.low) : Number(v))
    return Number.isFinite(n) && n > 0 ? Math.round(n) : undefined
}

async function _resolveStickerMediaBuffer(input) {
    if (!input) return null
    if (Buffer.isBuffer(input)) return input
    if (input instanceof Uint8Array) return Buffer.from(input)
    if (typeof input === 'string') {
        if (/^https?:\/\//i.test(input)) {
            const res = await fetch(input)
            return Buffer.from(await res.arrayBuffer())
        }
        if (fs.existsSync(input)) {
            return await fs.promises.readFile(input)
        }
    }
    return null
}

function _parseWebpMeta(buf) {
    const meta = { isAnimated: false, width: 512, height: 512 }
    if (!Buffer.isBuffer(buf) || buf.length < 20) return meta
    if (buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WEBP') return meta
    let offset = 12
    while (offset + 8 <= buf.length) {
        const chunkId = buf.toString('ascii', offset, offset + 4)
        const chunkSize = buf.readUInt32LE(offset + 4)
        if (chunkId === 'ANIM' || chunkId === 'ANMF') {
            meta.isAnimated = true
        } else if (chunkId === 'VP8X' && offset + 18 <= buf.length) {
            if (buf[offset + 8] & 0x02) meta.isAnimated = true
            meta.width = 1 + buf.readUIntLE(offset + 12, 3)
            meta.height = 1 + buf.readUIntLE(offset + 15, 3)
        } else if (chunkId === 'VP8 ' && offset + 18 <= buf.length && buf[offset + 11] === 0x9d && buf[offset + 12] === 0x01 && buf[offset + 13] === 0x2a) {
            meta.width = buf.readUInt16LE(offset + 14) & 0x3fff
            meta.height = buf.readUInt16LE(offset + 16) & 0x3fff
        } else if (chunkId === 'VP8L' && offset + 13 <= buf.length && buf[offset + 8] === 0x2f) {
            const bits = buf.readUInt32LE(offset + 9)
            meta.width = (bits & 0x3fff) + 1
            meta.height = ((bits >> 14) & 0x3fff) + 1
        }
        offset += 8 + chunkSize + (chunkSize % 2)
    }
    return meta
}

function _normalizeStickerAudioMessage(a) {
    if (!a || typeof a !== 'object') return null
    if (!(a.url && (a.fileSha256 || a.mediaKey))) return null
    const { seconds, ptt, mimetype, waveform, fileLength, mediaKeyTimestamp, ...restAudio } = a
    const sec = _stickerToInt(seconds)
    const fLen = _stickerToInt(fileLength)
    const mkt = _stickerToInt(mediaKeyTimestamp)
    return {
        ...restAudio,
        mimetype: mimetype || 'audio/ogg; codecs=opus',
        ptt: ptt !== undefined ? Boolean(ptt) : true,
        ...(sec ? { seconds: sec } : {}),
        ...(fLen ? { fileLength: fLen } : {}),
        ...(mkt ? { mediaKeyTimestamp: mkt } : {}),
        fileSha256: _stickerToBuf(a.fileSha256),
        fileEncSha256: _stickerToBuf(a.fileEncSha256),
        mediaKey: _stickerToBuf(a.mediaKey),
        ...(waveform ? { waveform: _stickerToBuf(waveform) } : {})
    }
}

function _buildStickerAudioWaveform(buf) {
    const wf = new Uint8Array(64)
    if (!Buffer.isBuffer(buf) || !buf.length) return wf
    const step = Math.max(1, Math.floor(buf.length / 64))
    for (let i = 0; i < 64; i++) {
        let sum = 0
        const start = i * step
        const end = Math.min(buf.length, start + step)
        for (let j = start; j < end; j++) sum += Math.abs(buf[j] - 128)
        wf[i] = Math.min(99, Math.max(8, Math.round((sum / Math.max(1, end - start)) * 1.4)))
    }
    return wf
}

/**
 * Envía una reacción con sticker (normal o sticker con audio) usando STICKER_ANNOTATION (associationType: 11).
 */
export async function dispatchStickerReaction(conn, jid, targetKey, sticker, options = {}) {
    if (!conn || typeof conn.relayMessage !== 'function') {
        throw new Error('[sendStickerReaction] Socket inválido')
    }
    const key = targetKey?.key || targetKey?.vM?.key || targetKey
    if (!key || typeof key !== 'object') {
        throw new Error('[sendStickerReaction] Clave de mensaje objetivo inválida')
    }

    const targetJid = conn.decodeJid?.(key.remoteJid || jid) || jid
    const isGroup = typeof targetJid === 'string' && targetJid.endsWith('@g.us')
    const parentKey = {
        remoteJid: targetJid,
        fromMe: Boolean(key.fromMe),
        id: key.id || key.stanzaId
    }

    if (isGroup) {
        const rawParticipant = key.participant || key.sender || targetKey?.sender
        if (rawParticipant) {
            parentKey.participant = conn.decodeJid?.(rawParticipant) || rawParticipant
        }
    }

    const {
        audio: optAudio,
        audioFile: optAudioFile,
        audioMessage: optAudioMessage,
        isAnimated: optIsAnimated,
        width: optWidth,
        height: optHeight,
        seconds: optSeconds,
        ptt: optPtt,
        waveform: optWaveform,
        mimetype: optAudioMime,
        file: optStickerFile,
        ...relayOptions
    } = (options && typeof options === 'object' ? options : {})

    const isPlainStickerObj = sticker && typeof sticker === 'object' && !Buffer.isBuffer(sticker) && !(sticker instanceof Uint8Array)
    const raw = isPlainStickerObj
        ? (sticker.audioStickerMessage?.message?.stickerMessage || sticker.stickerMessage || sticker)
        : null
    const rawAudio = isPlainStickerObj
        ? (raw?.audioMessage || sticker.audioStickerMessage?.message?.audioMessage || sticker.audioMessage || optAudioMessage || null)
        : (optAudioMessage || null)
    const normalizedCachedAudio = _normalizeStickerAudioMessage(rawAudio)

    const explicitStickerInput = (Buffer.isBuffer(sticker) || sticker instanceof Uint8Array || typeof sticker === 'string')
        ? sticker
        : (isPlainStickerObj ? (sticker.sticker || sticker.file || optStickerFile || null) : null)
    const explicitAudioInput = optAudio || optAudioFile || (isPlainStickerObj ? (sticker.audio || sticker.audioFile || null) : null)

    let stickerMessage = null

    if (raw?.url && (raw.fileSha256 || raw.mediaKey)) {
        const hasUnresolvedAudio = Boolean(rawAudio && !normalizedCachedAudio)
        if (!hasUnresolvedAudio || !explicitStickerInput) {
            stickerMessage = {
                ...raw,
                fileSha256: _stickerToBuf(raw.fileSha256),
                fileEncSha256: _stickerToBuf(raw.fileEncSha256),
                mediaKey: _stickerToBuf(raw.mediaKey),
                ...(raw.firstFrameSidecar ? { firstFrameSidecar: _stickerToBuf(raw.firstFrameSidecar) } : {}),
                ...(raw.pngThumbnail ? { pngThumbnail: _stickerToBuf(raw.pngThumbnail) } : {})
            }
            if (normalizedCachedAudio) {
                stickerMessage.audioMessage = normalizedCachedAudio
            } else {
                delete stickerMessage.audioMessage
            }
        }
    }

    if (!stickerMessage) {
        const buffer = await _resolveStickerMediaBuffer(explicitStickerInput)
        if (!buffer) {
            throw new Error('[sendStickerReaction] No se pudo obtener el buffer del sticker')
        }

        const webpMeta = _parseWebpMeta(buffer)
        const isAnim = Boolean(optIsAnimated ?? (isPlainStickerObj ? sticker.isAnimated : undefined) ?? webpMeta.isAnimated)
        const prep = await prepareWAMessageMedia(
            { sticker: buffer, ...(isAnim ? { isAnimated: true } : {}) },
            { upload: conn.waUploadToServer }
        )
        stickerMessage = prep?.stickerMessage
        if (stickerMessage) {
            stickerMessage.width = Number(optWidth ?? (isPlainStickerObj ? sticker.width : 0)) || stickerMessage.width || webpMeta.width || 512
            stickerMessage.height = Number(optHeight ?? (isPlainStickerObj ? sticker.height : 0)) || stickerMessage.height || webpMeta.height || 512
            stickerMessage.isAnimated = isAnim
        }

        if (stickerMessage && explicitAudioInput) {
            const audioBuffer = await _resolveStickerMediaBuffer(explicitAudioInput)
            if (audioBuffer && audioBuffer.length > 0) {
                const audioMime = optAudioMime || (isPlainStickerObj ? sticker.mimetype : null) || 'audio/ogg; codecs=opus'
                const audioPtt = optPtt !== undefined ? Boolean(optPtt) : (isPlainStickerObj && sticker.ptt !== undefined ? Boolean(sticker.ptt) : true)
                const audioPrep = await prepareWAMessageMedia(
                    { audio: audioBuffer, mimetype: audioMime, ptt: audioPtt },
                    { upload: conn.waUploadToServer }
                )
                if (audioPrep?.audioMessage) {
                    const secVal = Number(optSeconds ?? (isPlainStickerObj ? sticker.seconds : 0))
                    if (Number.isFinite(secVal) && secVal > 0) {
                        audioPrep.audioMessage.seconds = Math.max(1, Math.round(secVal))
                    } else if (!audioPrep.audioMessage.seconds) {
                        audioPrep.audioMessage.seconds = 2
                    }
                    audioPrep.audioMessage.ptt = audioPtt
                    audioPrep.audioMessage.mimetype = audioMime
                    const wfInput = optWaveform || (isPlainStickerObj ? sticker.waveform : null)
                    if (wfInput) {
                        audioPrep.audioMessage.waveform = _stickerToBuf(wfInput)
                    } else if (!audioPrep.audioMessage.waveform || !audioPrep.audioMessage.waveform.length) {
                        audioPrep.audioMessage.waveform = _buildStickerAudioWaveform(audioBuffer)
                    }
                    stickerMessage.audioMessage = audioPrep.audioMessage
                }
            }
        } else if (stickerMessage && normalizedCachedAudio) {
            stickerMessage.audioMessage = normalizedCachedAudio
        }
    }

    if (!stickerMessage) {
        throw new Error('[sendStickerReaction] No se pudo generar stickerMessage')
    }

    const assocType = proto.MessageAssociation?.AssociationType?.STICKER_ANNOTATION || 11
    if (stickerMessage.audioMessage) {
        patchBaileysForAudioStickers(proto)
        const prepared = { stickerMessage }
        const messagePayload = {
            __proto__: prepared,
            audioStickerMessage: { message: prepared },
            messageContextInfo: {
                messageSecret: randomBytes(32),
                messageAssociation: {
                    associationType: assocType,
                    parentMessageKey: parentKey
                }
            }
        }
        try {
            return await conn.relayMessage(targetJid, messagePayload, relayOptions)
        } catch (err) {
            if (/ACK error (400|479)/i.test(err?.message || '')) {
                return await conn.relayMessage(targetJid, {
                    stickerMessage,
                    messageContextInfo: {
                        messageSecret: randomBytes(32),
                        messageAssociation: {
                            associationType: assocType,
                            parentMessageKey: parentKey
                        }
                    }
                }, relayOptions)
            }
            throw err
        }
    }

    const messagePayload = {
        stickerMessage,
        messageContextInfo: {
            messageAssociation: {
                associationType: assocType,
                parentMessageKey: parentKey
            }
        }
    }

    return await conn.relayMessage(targetJid, messagePayload, relayOptions)
}

export function makeWASocket(connectionOptions, options = {}) {

    /**
     * @type {import("baileys").WASocket}
     */
    const conn = _makeWaSocket(connectionOptions);

    if (typeof conn?.sendMessage !== 'function') {
        throw new Error('Baileys no proporcionó conn.sendMessage().')
    }

    conn.uploadToNewsletterCDN = createNewsletterUploader(conn);
    attachNewsletterHelpers(conn);
    attachRelayMessageExtensions(conn);

    /*
     * Guardamos la implementación original antes de envolverla.
     * Así todos los plugins —incluidos los que no fueron modificados— pasan
     * por una cola por socket cuando envían multimedia.
     */
    const rawSendMessage = conn.sendMessage.bind(conn)

    conn.sendMessage = async function (
        jid,
        content = {},
        sendOptions = {}
    ) {
        /*
         * ── FIX NEWSLETTER MEDIA ─────────────────────────────────────────
         * Los JIDs @newsletter NO usan cifrado E2EE Signal (usan plaintext
         * via encodeNewsletterMessage en sPR.js). Sin embargo, la subida de
         * archivos multimedia al CDN de WhatsApp sí es necesaria.
         *
         * Problema: la cola de medios aplica sendPresenceUpdate('composing')
         * que falla en newsletters, y algunos forks de Baileys tienen bugs
         * al cifrar/descifrar medios para newsletters.
         *
         * Solución: para newsletters con media, saltamos la cola de anti-ban
         * (composing/delay) que no aplica, y enviamos directo al raw sender.
         * El pipeline de Baileys ya maneja encodeNewsletterMessage internamente.
         */
        const isNewsletter = typeof jid === 'string' && jid.endsWith('@newsletter')
        const cacheSentResult = (res) => {
            if (res?.key?.id && res?.message) {
                recordInspectorMessage(res, conn)
            }
            return res
        }

        if (isNewsletter && hasMediaPayload(content)) {
            const mediaKeys = ['image', 'video', 'audio', 'document', 'sticker'];
            const savedBuffers = {};
            for (const key of mediaKeys) {
                if (content[key] && Buffer.isBuffer(content[key])) {
                    savedBuffers[key] = content[key];
                    delete content[key];
                }
            }

            return enqueueMediaUpload(
                conn,
                jid,
                async () => {
                    let tmpFiles = [];
                    const attemptContent = { ...content };
                    for (const [key, buf] of Object.entries(savedBuffers)) {
                        const tPath = tmpPath(`offload_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`);
                        await fs.promises.writeFile(tPath, buf);
                        attemptContent[key] = { stream: fs.createReadStream(tPath) };
                        tmpFiles.push(tPath);
                    }
                    try {
                        return cacheSentResult(await rawSendMessage(jid, attemptContent, sendOptions));
                    } finally {
                        for (const f of tmpFiles) {
                            fs.unlink(f, () => {});
                        }
                    }
                },
                {
                    label: 'sendMessage:newsletter',
                    maxRetries: 3
                }
            )
        }

        // Multimedia → cola de medios (carril según JID)
        if (hasMediaPayload(content)) {
            // FIX RETRY: El buffer se convertía en stream FUERA de la tarea encolada
            // y el `finally` borraba los temporales tras el primer intento → los
            // reintentos del semáforo subían desde un stream ya destruido (fallaban
            // siempre). Ahora el offload ocurre DENTRO de cada intento, con los
            // buffers originales capturados antes de encolar.
            const mediaKeys = ['image', 'video', 'audio', 'document', 'sticker'];
            const savedBuffers = {};
            for (const key of mediaKeys) {
                if (content[key] && Buffer.isBuffer(content[key])) {
                    savedBuffers[key] = content[key];
                    delete content[key];
                }
            }

            return enqueueMediaUpload(
                conn,
                jid,
                async () => {
                    let tmpFiles = [];
                    for (const [key, buf] of Object.entries(savedBuffers)) {
                        const tPath = tmpPath(`offload_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`);
                        await fs.promises.writeFile(tPath, buf);
                        content[key] = { stream: fs.createReadStream(tPath) };
                        tmpFiles.push(tPath);
                    }
                    try {
                        // FIX ANTI-BAN: Simular que el usuario está preparando un archivo.
                        // Para video/documento pesado el delay largo es innecesario ya que
                        // la propia subida al CDN de WhatsApp toma varios segundos.
                        // Delay reducido: video/document → 0-200ms | resto → 400-900ms
                        try { await conn.sendPresenceUpdate('composing', jid) } catch (e) {}
                        const _isHeavyMedia = content?.video || content?.document
                        await new Promise(r => setTimeout(r, _isHeavyMedia
                            ? Math.floor(Math.random() * 200)
                            : 400 + Math.floor(Math.random() * 500)))
                        return cacheSentResult(await rawSendMessage(jid, content, sendOptions));
                    } finally {
                        // Limpiamos los temporales una vez Baileys terminó la subida o falló
                        for (const f of tmpFiles) {
                            fs.unlink(f, () => {});
                        }
                        for (const key of Object.keys(savedBuffers)) {
                            delete content[key];
                        }
                    }
                },
                {
                    label: 'sendMessage:auto',
                    maxRetries: 2
                }
            )
        }

        // Reacciones, deletes, edits y otros mensajes de control -> cola de texto
        // En versiones anteriores iban directo sin cola, lo que causaba el 429
        // cuando los plugins hacían "react + texto + react_final" muy rápido.
        if (content?.edit || content?.delete || content?.react || content?.pollUpdates) {
            return enqueueTextSend(
                conn,
                jid,
                async () => cacheSentResult(await rawSendMessage(jid, content, sendOptions)),
                {
                    label: 'sendMessage:control',
                    maxRetries: 1
                }
            )
        }

        // Texto plano -> cola de texto (carril liviano, alta concurrencia)
        if (content?.text != null) {
            return enqueueTextSend(
                conn,
                jid,
                async () => cacheSentResult(await rawSendMessage(jid, content, sendOptions)),
                {
                    label: 'sendMessage:text',
                    maxRetries: 1
                }
            )
        }

        // Cualquier otro tipo de mensaje (contactos, ubicación, etc) -> cola de texto
        // Evitamos completamente el rawSendMessage directo para erradicar el 429.
        return enqueueTextSend(
            conn,
            jid,
            async () => cacheSentResult(await rawSendMessage(jid, content, sendOptions)),
            {
                label: 'sendMessage:fallback',
                maxRetries: 1
            }
        )
    }

    const sock = Object.defineProperties(conn, {
        chats: {
            value: {
                ...(options.chats || {})
            },
            writable: true,
        },
        decodeJid: {
            value(jid) {
                if (!jid || typeof jid !== "string")
                    return (!nullish(jid) && jid) || null;
                return jid.decodeJid();
            },
        },
        logger: {
            get() {
                return {
                    info(...args) {
                        console.log(
                            chalk.bold.bgRgb(51, 204, 51)("INFO "),
                            `[${chalk.rgb(255, 255, 255)(new Date().toUTCString())}]:`,
                            chalk.cyan(format(...args)),
                        );
                    },
                    error(...args) {
                        console.log(
                            chalk.bold.bgRgb(247, 38, 33)("ERROR "),
                            `[${chalk.rgb(255, 255, 255)(new Date().toUTCString())}]:`,
                            chalk.rgb(255, 38, 0)(format(...args)),
                        );
                    },
                    warn(...args) {
                        console.log(
                            chalk.bold.bgRgb(255, 153, 0)("WARNING "),
                            `[${chalk.rgb(255, 255, 255)(new Date().toUTCString())}]:`,
                            chalk.redBright(format(...args)),
                        );
                    },
                    trace(...args) {
                        console.log(
                            chalk.grey("TRACE "),
                            `[${chalk.rgb(255, 255, 255)(new Date().toUTCString())}]:`,
                            chalk.white(format(...args)),
                        );
                    },
                    debug(...args) {
                        console.log(
                            chalk.bold.bgRgb(66, 167, 245)("DEBUG "),
                            `[${chalk.rgb(255, 255, 255)(new Date().toUTCString())}]:`,
                            chalk.white(format(...args)),
                        );
                    },
                };
            },
            enumerable: true,
        },
        enqueueMediaUpload: {
            value(jid, task, options = {}) {
                return enqueueMediaUpload(this, jid, task, options)
            },
            enumerable: false,
            configurable: true
        },
        isRateOverlimit: {
            value(error) {
                return isRateOverlimitError(error)
            },
            enumerable: false,
            configurable: true
        },
        /**
         * Envía un mensaje fantasma dirigido en grupo (Targeted Group Relay).
         * Solo visible para los dispositivos de los usuarios especificados en targets.
         */
        sendGhostToGroup: {
            async value(group, targets, msg, options = {}) {
                return sendGhostToGroup(this, group, targets, msg, options)
            },
            enumerable: true,
            configurable: true
        },
        /**
         * Envía un mensaje polimórfico en grupo (un mismo mensaje con diferente contenido por participante).
         */
        sendPolymorphicGhost: {
            async value(group, variations, options = {}) {
                return sendPolymorphicGhost(this, group, variations, options)
            },
            enumerable: true,
            configurable: true
        },
        /**
         * Obtiene estadísticas de la cola multicarril.
         * Útil para monitoreo y diagnóstico en tiempo real.
         * @returns {{ lanes, semaphore, counters, blockedUntil }}
         */
        getMediaQueueStats: {
            value() {
                const manager = getManagerForSocket(this)
                return manager.getStats()
            },
            enumerable: false,
            configurable: true
        },
        /**
         * Función de conveniencia drop-in para reemplazar conn.sendMessage.
         * Rutea automáticamente al carril correcto según el tipo de JID y contenido.
         * Uso: conn.enviarMensajeOptimizado(jid, content, options)
         */
        enviarMensajeOptimizado: {
            async value(jid, content = {}, sendOptions = {}) {
                return conn.sendMessage(jid, content, sendOptions)
            },
            enumerable: false,
            configurable: true
        },
        sendMessageQueued: {
            async value(jid, content = {}, sendOptions = {}, queueOptions = {}) {
                // Reacciones, deletes, edits y otros mensajes de control -> directo (sin cola)
                if (content?.edit || content?.delete || content?.react || content?.pollUpdates) {
                    return rawSendMessage(jid, content, sendOptions)
                }

                if (!hasMediaPayload(content)) {
                    return enqueueTextSend(
                        this,
                        jid,
                        () => rawSendMessage(jid, content, sendOptions),
                        { label: 'sendMessageQueued:text', maxRetries: 1, ...queueOptions }
                    )
                }

                return enqueueMediaUpload(
                    this,
                    jid,
                    () => rawSendMessage(jid, content, sendOptions),
                    {
                        label: 'sendMessageQueued',
                        maxRetries: 2,
                        ...queueOptions
                    }
                )
            },
            enumerable: false,
            configurable: true
        },
        sendButtons: {
            async value(jid, content = {}, quoted = null, options = {}) {
                return sendNativeButtons(this, jid, content, quoted, options);
            },
            enumerable: true,
            configurable: true
        },
        sendA2UI: {
            async value(jid, content = {}, quoted = null, options = {}) {
                return sendA2UIMessage(this, jid, content, quoted, options);
            },
            enumerable: true,
            configurable: true
        },
        sendSylph: {
            async value(jid, text = '', buffer, title, body, url, quoted, options) {
                if (buffer) try { (type = await conn.getFile(buffer), buffer = type.data) } catch { buffer = buffer }
                let prep = generateWAMessageFromContent(jid, { extendedTextMessage: { text: text, contextInfo: { externalAdReply: { title: title, body: body, thumbnail: buffer, sourceUrl: url }, mentionedJid: await conn.parseMention(text, jid) } } }, { quoted: quoted })
                return conn.relayMessage(jid, prep.message, { messageId: prep.key.id })
            }
        },
        sendSylphy: {
            async value(jid, medias, options = {}) {
                if (typeof jid !== "string") {
                    throw new TypeError(`jid must be string, received: ${jid} (${jid?.constructor?.name})`);
                }
                for (const media of medias) {
                    if (!media.type || (media.type !== "image" && media.type !== "video")) {
                        throw new TypeError(`media.type must be "image" or "video", received: ${media.type} (${media.type?.constructor?.name})`);
                    }
                    if (!media.data || (!media.data.url && !Buffer.isBuffer(media.data))) {
                        throw new TypeError(`media.data must be object with url or buffer, received: ${media.data} (${media.data?.constructor?.name})`);
                    }
                }
                if (medias.length < 2) {
                    throw new RangeError("Minimum 2 media");
                }
                const delay = !isNaN(options.delay) ? options.delay : 500;
                delete options.delay;
                const album = baileys.generateWAMessageFromContent(
                    jid,
                    {
                        messageContextInfo: {},
                        albumMessage: {
                            expectedImageCount: medias.filter(media => media.type === "image").length,
                            expectedVideoCount: medias.filter(media => media.type === "video").length,
                            ...(options.quoted
                                ? {
                                    contextInfo: {
                                        remoteJid: options.quoted.key.remoteJid,
                                        fromMe: options.quoted.key.fromMe,
                                        stanzaId: options.quoted.key.id,
                                        participant: options.quoted.key.participant || options.quoted.key.remoteJid,
                                        quotedMessage: options.quoted.message,
                                    },
                                }
                                : {}),
                        },
                    },
                    {}
                );
                await conn.relayMessage(album.key.remoteJid, album.message, { messageId: album.key.id });
                for (let i = 0; i < medias.length; i++) {
                    const { type, data, caption } = medias[i];
                    const message = await generateWAMessage(
                        album.key.remoteJid,
                        { [type]: data, caption: caption || "" },
                        { upload: conn.waUploadToServer }
                    );
                    message.message.messageContextInfo = {
                        messageAssociation: { associationType: 1, parentMessageKey: album.key },
                    };
                    await conn.relayMessage(message.key.remoteJid, message.message, { messageId: message.key.id });
                    await baileys.delay(delay);
                }
                return album
            }
        },
        sendNyanCat: {
            async value(jid, text = "", buffer, title, body, url, quoted, options) {
                if (buffer) {
                    try {
                        ((type = await conn.getFile(buffer)), (buffer = type.data));
                    } catch {
                        buffer = buffer;
                    }
                }
                const prep = generateWAMessageFromContent(
                    jid, {
                    extendedTextMessage: {
                        text: text,
                        contextInfo: {
                            externalAdReply: {
                                title: title,
                                body: body,
                                thumbnail: buffer,
                                sourceUrl: url,
                            },
                            mentionedJid: await conn.parseMention(text, jid),
                        },
                    },
                }, {
                    quoted: quoted
                },
                );
                return conn.relayMessage(jid, prep.message, {
                    messageId: prep.key.id
                });
            },
        },
        sendPayment: {
            async value(jid, amount, text, quoted, options) {
                conn.relayMessage(
                    jid, {
                    requestPaymentMessage: {
                        currencyCodeIso4217: "PEN",
                        amount1000: amount,
                        requestFrom: null,
                        noteMessage: {
                            extendedTextMessage: {
                                text: text,
                                contextInfo: {
                                    externalAdReply: {
                                        showAdAttribution: true,
                                    },
                                    mentionedJid: await conn.parseMention(text, jid),
                                },
                            },
                        },
                    },
                }, {},
                );
            },
        },
        getFile: {
            /**
             * getBuffer hehe
             * @param {fs.PathLike} PATH
             * @param {Boolean} saveToFile
             */
            async value(PATH, saveToFile = false) {
                let res;
                let filename;
                const data = Buffer.isBuffer(PATH) ?
                    PATH :
                    PATH instanceof ArrayBuffer ?
                        PATH.toBuffer() :
                        /^data:.*?\/.*?;base64,/i.test(PATH) ?
                            Buffer.from(PATH.split`,`[1], "base64") :
                            /^https?:\/\//.test(PATH) ?
                                Buffer.from(await (res = await fetch(PATH)).arrayBuffer()) :
                                fs.existsSync(PATH) ?
                                    ((filename = PATH), fs.readFileSync(PATH)) :
                                    typeof PATH === "string" ?
                                        PATH :
                                        Buffer.alloc(0);
                if (!Buffer.isBuffer(data))
                    throw new TypeError("Result is not a buffer");
                const type = (await fileTypeFromBuffer(data)) || {
                    mime: "application/octet-stream",
                    ext: ".bin",
                };
                if (data && saveToFile && !filename) {
                    filename = tmpPath(new Date() * 1 + "." + type.ext);
                    // Garantizar que el directorio tmp existe antes de escribir
                    const tmpDir = path.dirname(filename);
                    if (!fs.existsSync(tmpDir)) fs.mkdirSync(tmpDir, { recursive: true });
                    await fs.promises.writeFile(filename, data);
                }
                return {
                    res,
                    filename,
                    ...type,
                    data,
                    deleteFile() {
                        return filename && fs.promises.unlink(filename);
                    },
                };
            },
            enumerable: true,
        },

        waitEvent: {
            /**
             * waitEvent
             * @param {String} eventName
             * @param {Boolean} is
             * @param {Number} maxTries
             */
            value(eventName, is = () => true, maxTries = 25) {
                // Idk why this exist?
                return new Promise((resolve, reject) => {
                    let tries = 0;
                    const on = (...args) => {
                        if (++tries > maxTries) {
                            conn.ev.off(eventName, on);  // FIX: limpiar listener antes de reject
                            reject("Max tries reached");
                        } else if (is()) {
                            conn.ev.off(eventName, on);
                            resolve(...args);
                        }
                    };
                    conn.ev.on(eventName, on);
                });
            },
        },
        relayWAMessage: {
            async value(pesanfull) {
                if (pesanfull.message.audioMessage) {
                    await conn.sendPresenceUpdate("recording", pesanfull.key.remoteJid);
                } else {
                    await conn.sendPresenceUpdate("composing", pesanfull.key.remoteJid);
                }
                const mekirim = await conn.relayMessage(
                    pesanfull.key.remoteJid,
                    pesanfull.message, {
                    messageId: pesanfull.key.id
                },
                );
                conn.ev.emit("messages.upsert", {
                    messages: [pesanfull],
                    type: "append",
                });
                return mekirim;
            },
        },
        sendFile: {
            /**
             * Send Media/File with Automatic Type Specifier
             * @param {String} jid
             * @param {String|Buffer} path
             * @param {String} filename
             * @param {String} caption
             * @param {import("baileys").proto.WebMessageInfo} quoted
             * @param {Boolean} ptt
             * @param {Object} options
             */
            async value(
                jid,
                path,
                filename = "",
                caption = "",
                quoted,
                ptt = false,
                options = {},
            ) {
                const type = await conn.getFile(path, true);
                let {
                    res,
                    data: file,
                    filename: pathFile
                } = type;
                if (res && res.status !== 200) {
                    try {
                        const parsed = JSON.parse(file.toString())
                        if (parsed) throw { json: parsed }
                    } catch (e) {
                        if (e.json) throw e.json;
                    }
                }
                const opt = {};
                if (quoted) opt.quoted = quoted;
                if (!type) options.asDocument = true;
                let mtype = "";
                let mimetype = options.mimetype || type.mime;
                let convert;
                if (
                    /webp/.test(type.mime) ||
                    (/image/.test(type.mime) && options.asSticker)
                )
                    mtype = "sticker";
                else if (
                    /image/.test(type.mime) ||
                    (/webp/.test(type.mime) && options.asImage)
                )
                    mtype = "image";
                else if (/video/.test(type.mime)) mtype = "video";
                else if (/audio/.test(type.mime)) {
                    ((convert = await toAudio(file, type.ext)),
                        (file = convert.data),
                        (pathFile = convert.filename),
                        (mtype = "audio"),
                        (mimetype = options.mimetype || "audio/ogg; codecs=opus"));
                } else mtype = "document";
                if (options.asDocument) mtype = "document";

                delete options.asSticker;
                delete options.asLocation;
                delete options.asVideo;
                delete options.asDocument;
                delete options.asImage;

                // Para archivos grandes: liberar el buffer de RAM después de
                // escribirlo a disco — evita tener 2-3 copias de 1 GB en memoria.
                const fileSizeMB = file ? file.length / (1024 * 1024) : 0;
                const isLargeFile = fileSizeMB > 50;
                if (isLargeFile && pathFile) {
                    file = null; // liberar buffer — Baileys leerá desde pathFile
                    if (global.gc) try { global.gc() } catch (_) {} // sugerir GC si --expose-gc
                }

                // ── Proteger archivo temporal contra clearTmp() ──────────────
                const activePath = pathFile
                    ? (await import('path')).default.resolve(pathFile)
                    : null;
                if (activePath) {
                    global.activeMediaFiles ??= new Set();
                    global.activeMediaFiles.add(activePath);
                }

                const message = {
                    ...options,
                    caption,
                    ptt,
                    [mtype]: {
                        url: pathFile
                    },
                    mimetype,
                    fileName: filename || pathFile.split("/").pop(),
                };
                /**
                 * @type {import("baileys").proto.WebMessageInfo}
                 */
                let m;

                try {
                    if (pathFile) {
                        const exists = fs.existsSync(pathFile)
                        if (!exists) {
                            throw new Error(
                                `El archivo temporal desapareció antes del envío: ${pathFile}`
                            )
                        }
                    }

                    /*
                     * Nunca se cambia una sesión de sub-bot por global.conn.
                     * Cada socket conserva su propia cola y su propia identidad.
                     */
                    const activeConn = conn
                    const readyState =
                        activeConn?.ws?.socket?.readyState ??
                        activeConn?.ws?.readyState

                    if (
                        typeof readyState === 'number' &&
                        readyState !== 1
                    ) {
                        throw new Error(
                            'El socket se cerró antes de iniciar la subida multimedia.'
                        )
                    }

                    console.log(
                        `[sendFile] Encolando ${mtype} de ` +
                        `${fileSizeMB.toFixed(2)} MB para ${jid}.`
                    )

                    const sendOptions = {
                        ...opt,
                        ...options
                    }

                    if (typeof activeConn.sendMessageQueued === 'function') {
                        m = await activeConn.sendMessageQueued(
                            jid,
                            message,
                            sendOptions,
                            {
                                label: `sendFile:${mtype}`,
                                maxRetries: 2
                            }
                        )
                    } else {
                        m = await activeConn.sendMessage(
                            jid,
                            message,
                            sendOptions
                        )
                    }
                } finally {
                    if (activePath) {
                        global.activeMediaFiles?.delete(activePath)
                    }
                }

                file = null; // releasing the memory
                return m;
            },
            enumerable: true,
        },

        sendContact: {
            /**
             * Send Contact
             * @param {String} jid
             * @param {String[][]|String[]} data
             * @param {import("baileys").proto.WebMessageInfo} quoted
             * @param {Object} options
             */
            async value(jid, data, quoted, options) {
                if (!Array.isArray(data[0]) && typeof data[0] === "string")
                    data = [data];
                const contacts = [];
                for (let [number, name] of data) {
                    number = number.replace(/[^0-9]/g, "");
                    const njid = number + "@s.whatsapp.net";
                    const biz =
                        (await conn.getBusinessProfile(njid).catch((_) => null)) || {};
                    const vcard = `
BEGIN:VCARD
VERSION:3.0
N:;${name.replace(/\n/g, "\\n")};;;
FN:${name.replace(/\n/g, "\\n")}
TEL;type=CELL;type=VOICE;waid=${number}:${PhoneNumber("+" + number).getNumber("international")}${biz.description
                            ? `
X-WA-BIZ-NAME:${(conn.chats[njid]?.vname || conn.getName(njid) || name).replace(/\n/, "\\n")}
X-WA-BIZ-DESCRIPTION:${biz.description.replace(/\n/g, "\\n")}
`.trim()
                            : ""
                        }
END:VCARD
        `.trim();
                    contacts.push({
                        vcard,
                        displayName: name
                    });
                }
                return await conn.sendMessage(
                    jid, {
                    ...options,
                    contacts: {
                        ...options,
                        displayName: (contacts.length >= 2 ?
                            `${contacts.length} kontak` :
                            contacts[0].displayName) || null,
                        contacts,
                    },
                }, {
                    quoted,
                    ...options
                },
                );
            },
            enumerable: true,
        },
        reply: {
            /**
             * Reply to a message
             * @param {String} jid
             * @param {String|Buffer} text
             * @param {import("baileys").proto.WebMessageInfo} quoted
             * @param {Object} options
             */
            value(jid, text = "", quoted, options) {
                if (typeof text === 'string' && (text.includes('USO INCORRECTO') || text.includes('Uso incorrecto') || text.includes('uso incorrecto') || text.startsWith('⚠️') || text.startsWith('❌'))) {
                    if (quoted) quoted.isCommandError = true;
                    options = options || {};
                    options.contextInfo = {
                        ...(options.contextInfo || {}),
                        forwardingScore: 999,
                        isForwarded: true,
                        forwardedNewsletterMessageInfo: {
                            newsletterJid: '120363336746372135@newsletter',
                            newsletterName: 'Archive\'s Anime ²| 🦐🕸️',
                            serverMessageId: -1
                        }
                    };
                }
                return Buffer.isBuffer(text) ?
                    conn.sendFile(jid, text, "file", "", quoted, false, options) :
                    conn.sendMessage(jid, {
                        ...options,
                        text
                    }, {
                        quoted,
                        ...options
                    });
            },
        },

        /**
         * Send nativeFlowMessage
         * By: https://github.com/GataNina-Li
         */

        sendButtonMessages: {
            async value(jid, messages, quoted, options) {
                messages.length > 1 ?
                    await conn.sendCarousel(jid, messages, quoted, options) :
                    await conn.sendNCarousel(jid, ...messages[0], quoted, options);
            },
        },

        /**
         * Send nativeFlowMessage
         */

        sendNCarousel: {
            async value(
                jid,
                text = "",
                footer = "",
                buffer,
                buttons,
                copy,
                urls,
                list,
                quoted,
                options,
            ) {
                let img, video;
                if (buffer) {
                    if (/^https?:\/\//i.test(buffer)) {
                        try {
                            const response = await fetch(buffer);
                            const contentType = response.headers.get("content-type");
                            if (/^image\//i.test(contentType)) {
                                img = await prepareWAMessageMedia({
                                    image: {
                                        url: buffer,
                                    },
                                }, {
                                    upload: conn.waUploadToServer,
                                    ...options,
                                },);
                            } else if (/^video\//i.test(contentType)) {
                                video = await prepareWAMessageMedia({
                                    video: {
                                        url: buffer,
                                    },
                                }, {
                                    upload: conn.waUploadToServer,
                                    ...options,
                                },);
                            } else {
                                console.error("Incompatible MIME type:", contentType);
                            }
                        } catch (error) {
                            console.error("Failed to get MIME type:", error);
                        }
                    } else {
                        try {
                            const type = await conn.getFile(buffer);
                            if (/^image\//i.test(type.mime)) {
                                img = await prepareWAMessageMedia({
                                    image: /^https?:\/\//i.test(buffer) ?
                                        {
                                            url: buffer,
                                        } :
                                        type && type?.data,
                                }, {
                                    upload: conn.waUploadToServer,
                                    ...options,
                                },);
                            } else if (/^video\//i.test(type.mime)) {
                                video = await prepareWAMessageMedia({
                                    video: /^https?:\/\//i.test(buffer) ?
                                        {
                                            url: buffer,
                                        } :
                                        type && type?.data,
                                }, {
                                    upload: conn.waUploadToServer,
                                    ...options,
                                },);
                            }
                        } catch (error) {
                            console.error("Failed to get file type:", error);
                        }
                    }
                }
                const dynamicButtons = buttons.map((btn) => ({
                    name: "quick_reply",
                    buttonParamsJson: JSON.stringify({
                        display_text: btn[0],
                        id: btn[1],
                    }),
                }));
                dynamicButtons.push(
                    copy && (typeof copy === "string" || typeof copy === "number") ?
                        {
                            name: "cta_copy",
                            buttonParamsJson: JSON.stringify({
                                display_text: "Copy",
                                copy_code: copy,
                            }),
                        } :
                        null,
                );
                urls?.forEach((url) => {
                    dynamicButtons.push({
                        name: "cta_url",
                        buttonParamsJson: JSON.stringify({
                            display_text: url[0],
                            url: url[1],
                            merchant_url: url[1],
                        }),
                    });
                });
                list?.forEach((lister) => {
                    dynamicButtons.push({
                        name: "single_select",
                        buttonParamsJson: JSON.stringify({
                            title: lister[0],
                            sections: lister[1],
                        }),
                    });
                });
                const interactiveMessage = {
                    body: {
                        text: text || "",
                    },
                    footer: {
                        text: footer || wm,
                    },
                    header: {
                        hasMediaAttachment: img?.imageMessage || video?.videoMessage ? true : false,
                        imageMessage: img?.imageMessage || null,
                        videoMessage: video?.videoMessage || null,
                    },
                    nativeFlowMessage: {
                        buttons: dynamicButtons.filter(Boolean),
                        messageParamsJson: "",
                    },
                    // Fix: cachear parseMention (antes se llamaba 3 veces)
                    ...await (async () => {
                        const _mentions = typeof text === "string" ? await conn.parseMention(text || "@0", jid) : [];
                        return Object.assign({
                            mentions: _mentions,
                            contextInfo: {
                                mentionedJid: _mentions,
                                groupMentions: [],
                                mentions: _mentions,
                            },
                        }, {
                            ...(options || {}),
                            ...(conn.temareply?.contextInfo && {
                                contextInfo: {
                                    ...(options?.contextInfo || {}),
                                    ...conn.temareply?.contextInfo,
                                    externalAdReply: {
                                        ...(options?.contextInfo?.externalAdReply || {}),
                                        ...conn.temareply?.contextInfo?.externalAdReply,
                                    },
                                },
                            }),
                        });
                    })(),
                };
                const messageContent = proto.Message.create({
                    viewOnceMessage: {
                        message: {
                            messageContextInfo: {
                                deviceListMetadata: {},
                                deviceListMetadataVersion: 2,
                            },
                            interactiveMessage,
                        },
                    },
                });
                const msgs = await generateWAMessageFromContent(jid, messageContent, {
                    userJid: conn.user.jid,
                    quoted: quoted,
                    upload: conn.waUploadToServer,
                    ephemeralExpiration: WA_DEFAULT_EPHEMERAL,
                });
                await conn.relayMessage(jid, msgs.message, {
                    messageId: msgs.key.id,
                });
            },
        },
        /**
         * Send carouselMessage
         */
        sendCarousel: {
            async value(
                jid,
                text = "",
                footer = "",
                text2 = "",
                messages,
                quoted,
                options,
            ) {
                if (messages.length > 1) {
                    const cards = await Promise.all(
                        messages.map(
                            async ([
                                text = "",
                                footer = "",
                                buffer,
                                buttons,
                                copy,
                                urls,
                                list,
                            ]) => {
                                let img, video;
                                if (/^https?:\/\//i.test(buffer)) {
                                    try {
                                        const response = await fetch(buffer);
                                        const contentType = response.headers.get("content-type");
                                        if (/^image\//i.test(contentType)) {
                                            img = await prepareWAMessageMedia({
                                                image: {
                                                    url: buffer,
                                                },
                                            }, {
                                                upload: conn.waUploadToServer,
                                                ...options,
                                            },);
                                        } else if (/^video\//i.test(contentType)) {
                                            video = await prepareWAMessageMedia({
                                                video: {
                                                    url: buffer,
                                                },
                                            }, {
                                                upload: conn.waUploadToServer,
                                                ...options,
                                            },);
                                        } else {
                                            console.error("Incompatible MIME types:", contentType);
                                        }
                                    } catch (error) {
                                        console.error("Failed to get MIME type:", error);
                                    }
                                } else {
                                    try {
                                        const type = await conn.getFile(buffer);
                                        if (/^image\//i.test(type.mime)) {
                                            img = await prepareWAMessageMedia({
                                                image: /^https?:\/\//i.test(buffer) ?
                                                    {
                                                        url: buffer,
                                                    } :
                                                    type && type?.data,
                                            }, {
                                                upload: conn.waUploadToServer,
                                                ...options,
                                            },);
                                        } else if (/^video\//i.test(type.mime)) {
                                            video = await prepareWAMessageMedia({
                                                video: /^https?:\/\//i.test(buffer) ?
                                                    {
                                                        url: buffer,
                                                    } :
                                                    type && type?.data,
                                            }, {
                                                upload: conn.waUploadToServer,
                                                ...options,
                                            },);
                                        }
                                    } catch (error) {
                                        console.error("Failed to get file type:", error);
                                    }
                                }
                                const dynamicButtons = buttons.map((btn) => ({
                                    name: "quick_reply",
                                    buttonParamsJson: JSON.stringify({
                                        display_text: btn[0],
                                        id: btn[1],
                                    }),
                                }));
                                /*dynamicButtons.push(
              (copy && (typeof copy === 'string' || typeof copy === 'number')) && {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                  display_text: 'Copy',
                  copy_code: copy
                })
              });*/
                                copy = Array.isArray(copy) ? copy : [copy];
                                copy.map((copy) => {
                                    dynamicButtons.push({
                                        name: "cta_copy",
                                        buttonParamsJson: JSON.stringify({
                                            display_text: "Copy",
                                            copy_code: copy[0],
                                        }),
                                    });
                                });
                                urls?.forEach((url) => {
                                    dynamicButtons.push({
                                        name: "cta_url",
                                        buttonParamsJson: JSON.stringify({
                                            display_text: url[0],
                                            url: url[1],
                                            merchant_url: url[1],
                                        }),
                                    });
                                });

                                list?.forEach((lister) => {
                                    dynamicButtons.push({
                                        name: "single_select",
                                        buttonParamsJson: JSON.stringify({
                                            title: lister[0],
                                            sections: lister[1],
                                        }),
                                    });
                                });

                                /*list?.forEach(lister => {
    dynamicButtons.push({
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
            title: lister[0],
            sections: [{
            title: lister[1],
                rows: [{
                    header: lister[2],
                    title: lister[3],
                    description: lister[4], 
                    id: lister[5]
                }]
            }]
        })
    });
});*/

                                return {
                                    body: proto.Message.InteractiveMessage.Body.create({
                                        text: text || "",
                                    }),
                                    footer: proto.Message.InteractiveMessage.Footer.create({
                                        text: footer || wm,
                                    }),
                                    header: proto.Message.InteractiveMessage.Header.create({
                                        title: text2,
                                        subtitle: text || "",
                                        hasMediaAttachment: img?.imageMessage || video?.videoMessage ? true : false,
                                        imageMessage: img?.imageMessage || null,
                                        videoMessage: video?.videoMessage || null,
                                    }),
                                    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                                        buttons: dynamicButtons.filter(Boolean),
                                        messageParamsJson: "",
                                    },),
                                    // Fix: cachear parseMention en card (antes se llamaba 3 veces)
                                    ...await (async () => {
                                        const _mentions = typeof text === "string" ? await conn.parseMention(text || "@0", jid) : [];
                                        return Object.assign({
                                            mentions: _mentions,
                                            contextInfo: {
                                                mentionedJid: _mentions,
                                                groupMentions: [],
                                                mentions: _mentions,
                                            },
                                        }, {
                                            ...(options || {}),
                                            ...(conn.temareply?.contextInfo && {
                                                contextInfo: {
                                                    ...(options?.contextInfo || {}),
                                                    ...conn.temareply?.contextInfo,
                                                    externalAdReply: {
                                                        ...(options?.contextInfo?.externalAdReply || {}),
                                                        ...conn.temareply?.contextInfo?.externalAdReply,
                                                    },
                                                },
                                            }),
                                        });
                                    })(),
                                };
                            },
                        ),
                    );
                    const interactiveMessage = proto.Message.InteractiveMessage.create({
                        body: proto.Message.InteractiveMessage.Body.create({
                            text: text || "",
                        }),
                        footer: proto.Message.InteractiveMessage.Footer.create({
                            text: footer || wm,
                        }),
                        header: proto.Message.InteractiveMessage.Header.create({
                            title: text || "",
                            subtitle: text || "",
                            hasMediaAttachment: false,
                        }),
                        carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.create({
                            cards,
                        }),
                        // Fix: cachear parseMention en carousel wrapper (antes se llamaba 2 veces)
                        ...await (async () => {
                            const _mentions = typeof text === "string" ? await conn.parseMention(text || "@0", jid) : [];
                            return Object.assign({
                                mentions: _mentions,
                                contextInfo: {
                                    mentionedJid: _mentions,
                                },
                            }, {
                                ...(options || {}),
                                ...(conn.temareply?.contextInfo && {
                                    contextInfo: {
                                        ...(options?.contextInfo || {}),
                                        ...conn.temareply?.contextInfo,
                                        externalAdReply: {
                                            ...(options?.contextInfo?.externalAdReply || {}),
                                            ...conn.temareply?.contextInfo?.externalAdReply,
                                        },
                                    },
                                }),
                            });
                        })(),
                    });
                    const messageContent = proto.Message.create({
                        viewOnceMessage: {
                            message: {
                                messageContextInfo: {
                                    deviceListMetadata: {},
                                    deviceListMetadataVersion: 2,
                                },
                                interactiveMessage,
                            },
                        },
                    });
                    const msgs = await generateWAMessageFromContent(jid, messageContent, {
                        userJid: conn.user.jid,
                        quoted: quoted,
                        upload: conn.waUploadToServer,
                        ephemeralExpiration: WA_DEFAULT_EPHEMERAL,
                    });
                    await conn.relayMessage(jid, msgs.message, {
                        messageId: msgs.key.id,
                    });
                } else {
                    await conn.sendNCarousel(jid, ...messages[0], quoted, options);
                }
            },
        },

        // sendButton: {
        /**
         * send Button
         * @param {String} jid
         * @param {String} text
         * @param {String} footer
         * @param {Buffer} buffer
         * @param {String[] | String[][]} buttons
         * @param {import("baileys").proto.WebMessageInfo} quoted
         * @param {Object} options
         */
        /*   async value(jid, text = '', footer = '', buffer, buttons, quoted, options) {
            let type;
            if (Array.isArray(buffer)) (options = quoted, quoted = buttons, buttons = buffer, buffer = null);
            else if (buffer) {
              try {
                (type = await conn.getFile(buffer), buffer = type.data);
              } catch {
                buffer = null;
              }
            }
            if (!Array.isArray(buttons[0]) && typeof buttons[0] === 'string') buttons = [buttons];
            if (!options) options = {};
            const message = {
              ...options,
              [buffer ? 'caption' : 'text']: text || '',
              footer,
              buttons: buttons.map((btn) => ({
                buttonId: !nullish(btn[1]) && btn[1] || !nullish(btn[0]) && btn[0] || '',
                buttonText: {
                  displayText: !nullish(btn[0]) && btn[0] || !nullish(btn[1]) && btn[1] || '',
                },
              })),
              ...(buffer ?
                            options.asLocation && /image/.test(type.mime) ? {
                              location: {
                                ...options,
                                jpegThumbnail: buffer,
                              },
                            } : {
                              [/video/.test(type.mime) ? 'video' : /image/.test(type.mime) ? 'image' : 'document']: buffer,
                            } : {}),
            };

            return await conn.sendMessage(jid, message, {
              quoted,
              upload: conn.waUploadToServer,
              ...options,
            });
          },
          enumerable: true,
        },*/
        //-- new
        sendButton: {
            async value(
                jid,
                text = "",
                footer = "",
                buffer,
                buttons,
                copy,
                urls,
                quoted,
                options,
            ) {
                let img, video;

                if (/^https?:\/\//i.test(buffer)) {
                    try {
                        // Obtener el tipo MIME de la URL
                        const response = await fetch(buffer);
                        const contentType = response.headers.get("content-type");
                        if (/^image\//i.test(contentType)) {
                            img = await prepareWAMessageMedia({
                                image: {
                                    url: buffer
                                }
                            }, {
                                upload: conn.waUploadToServer
                            },);
                        } else if (/^video\//i.test(contentType)) {
                            video = await prepareWAMessageMedia({
                                video: {
                                    url: buffer
                                }
                            }, {
                                upload: conn.waUploadToServer
                            },);
                        } else {
                            console.error("Tipo MIME no compatible:", contentType);
                        }
                    } catch (error) {
                        console.error("Error al obtener el tipo MIME:", error);
                    }
                } else {
                    try {
                        const type = await conn.getFile(buffer);
                        if (/^image\//i.test(type.mime)) {
                            img = await prepareWAMessageMedia({
                                image: {
                                    url: buffer
                                }
                            }, {
                                upload: conn.waUploadToServer
                            },);
                        } else if (/^video\//i.test(type.mime)) {
                            video = await prepareWAMessageMedia({
                                video: {
                                    url: buffer
                                }
                            }, {
                                upload: conn.waUploadToServer
                            },);
                        }
                    } catch (error) {
                        console.error("Error al obtener el tipo de archivo:", error);
                    }
                }

                const dynamicButtons = buttons.map((btn) => ({
                    name: "quick_reply",
                    buttonParamsJson: JSON.stringify({
                        display_text: btn[0],
                        id: btn[1],
                    }),
                }));

                if (copy && (typeof copy === "string" || typeof copy === "number")) {
                    // Añadir botón de copiar
                    dynamicButtons.push({
                        name: "cta_copy",
                        buttonParamsJson: JSON.stringify({
                            display_text: "Copy",
                            copy_code: copy,
                        }),
                    });
                }

                // Añadir botones de URL
                if (urls && Array.isArray(urls)) {
                    urls.forEach((url) => {
                        dynamicButtons.push({
                            name: "cta_url",
                            buttonParamsJson: JSON.stringify({
                                display_text: url[0],
                                url: url[1],
                                merchant_url: url[1],
                            }),
                        });
                    });
                }

                const interactiveMessage = {
                    body: {
                        text: text
                    },
                    footer: {
                        text: footer
                    },
                    header: {
                        hasMediaAttachment: false,
                        imageMessage: img ? img.imageMessage : null,
                        videoMessage: video ? video.videoMessage : null,
                    },
                    nativeFlowMessage: {
                        buttons: dynamicButtons,
                        messageParamsJson: "",
                    },
                };

                let msgL = generateWAMessageFromContent(
                    jid, {
                    viewOnceMessage: {
                        message: {
                            interactiveMessage,
                        },
                    },
                }, {
                    userJid: conn.user.jid,
                    quoted
                },
                );

                return await conn.relayMessage(jid, msgL.message, {
                    messageId: msgL.key.id,
                    ...options,
                });
            },
        },

        sendList: {
            async value(
                jid,
                title,
                text,
                buttonText,
                listSections,
                quoted,
                options = {},
            ) {
                const sections = [...listSections];

                const message = {
                    interactiveMessage: {
                        header: {
                            title: title
                        },
                        body: {
                            text: text
                        },
                        nativeFlowMessage: {
                            buttons: [{
                                name: "single_select",
                                buttonParamsJson: JSON.stringify({
                                    title: buttonText,
                                    sections,
                                }),
                            },],
                            messageParamsJson: "",
                        },
                    },
                };
                await conn.relayMessage(jid, {
                    viewOnceMessage: {
                        message
                    }
                }, {});
            },
        },

        sendEvent: {
            async value(jid, text, des, loc, link, quoted) {
                // 🛡️ BLINDADO: Intenta usar la estructura nativa del fork (ej. sauruslord)
                try {
                    return await conn.sendMessage(jid, {
                        eventMessage: {
                            isCanceled: false,
                            name: text,
                            description: des,
                            location: {
                                degreesLatitude: 0,
                                degreesLongitude: 0,
                                name: loc
                            },
                            joinLink: link,
                            startTime: String(Math.floor(Date.now() / 1000)), // Tiempo actual
                            endTime: String(Math.floor(Date.now() / 1000) + 7200), // +2 horas
                            extraGuestsAllowed: false
                        }
                    }, { quoted: quoted || null });
                } catch (error) {
                    console.error("⚠️ Este fork de Baileys rechazó la creación nativa del Evento. Ignorando fallo:", error.message);
                    return null;
                }
            },
            enumerable: true,
        },

        sendPoll: {
            async value(jid, name = "", optiPoll, options) {
                if (!Array.isArray(optiPoll[0]) && typeof optiPoll[0] === "string")
                    optiPoll = [optiPoll];
                if (!options) options = {};
                const pollMessage = {
                    name: name,
                    options: optiPoll.map((btn) => ({
                        optionName: (!nullish(btn[0]) && btn[0]) || "",
                    })),
                    selectableOptionsCount: 1,
                };
                return conn.relayMessage(
                    jid, {
                    pollCreationMessage: pollMessage
                }, {
                    ...options
                },
                );
            },
        },
        sendHydrated: {
            /**
             * Legacy sendHydrated — migrado a Native Flow Buttons.
             * Mantiene la misma firma para retrocompatibilidad.
             * Los templateButtons antiguos (urlButton, callButton, quickReplyButton)
             * ya no funcionan en WhatsApp — se convierten a Native Flow.
             */
            async value(
                jid,
                text = "",
                footer = "",
                buffer,
                url,
                urlText,
                call,
                callText,
                buttons,
                quoted,
                options,
            ) {
                // Rearrange args if buffer is actually a string (URL/text)
                if (
                    buffer &&
                    !Buffer.isBuffer(buffer) &&
                    (typeof buffer === "string" || Array.isArray(buffer))
                ) {
                    options = quoted;
                    quoted = buttons;
                    buttons = callText;
                    callText = call;
                    call = urlText;
                    urlText = url;
                    url = buffer;
                    buffer = null;
                }
                if (!options) options = {};

                // Build Native Flow buttons from legacy params
                const nativeButtons = [];
                if (buttons && buttons.length) {
                    const btnArr = Array.isArray(buttons[0]) ? buttons : [buttons];
                    for (const [displayText, id] of btnArr) {
                        nativeButtons.push({
                            name: 'quick_reply',
                            buttonParamsJson: JSON.stringify({
                                display_text: displayText || id || '',
                                id: id || displayText || ''
                            })
                        });
                    }
                }
                if (url) {
                    const urls = Array.isArray(url) ? url : [url];
                    const texts = Array.isArray(urlText) ? urlText : [urlText];
                    for (let i = 0; i < urls.length; i++) {
                        if (urls[i]) {
                            nativeButtons.push({
                                name: 'cta_url',
                                buttonParamsJson: JSON.stringify({
                                    display_text: texts[i] || urls[i] || 'Link',
                                    url: urls[i],
                                    merchant_url: urls[i]
                                })
                            });
                        }
                    }
                }

                // Resolve media buffer if provided
                let mediaOpts = {};
                if (buffer) {
                    try {
                        const file = await conn.getFile(buffer);
                        buffer = file.data;
                        if (/image/i.test(file.mime)) mediaOpts = { image: buffer };
                        else if (/video/i.test(file.mime)) mediaOpts = { video: buffer };
                    } catch { /* ignore media errors */ }
                }

                return conn.sendButtons(jid, {
                    text: text || '',
                    footer: footer || '',
                    buttons: nativeButtons,
                    ...mediaOpts
                }, quoted, options);
            },
            enumerable: true,
        },
        sendHydrated2: {
            /**
             * Legacy sendHydrated2 — migrado a Native Flow Buttons.
             * Soporta 2 URLs. Redirige a sendHydrated que ya usa Native Flow.
             */
            async value(
                jid,
                text = "",
                footer = "",
                buffer,
                url,
                urlText,
                url2,
                urlText2,
                buttons,
                quoted,
                options,
            ) {
                // Merge both URLs into a single array
                const allUrls = [
                    ...(url ? (Array.isArray(url) ? url : [url]) : []),
                    ...(url2 ? (Array.isArray(url2) ? url2 : [url2]) : [])
                ];
                const allUrlTexts = [
                    ...(urlText ? (Array.isArray(urlText) ? urlText : [urlText]) : []),
                    ...(urlText2 ? (Array.isArray(urlText2) ? urlText2 : [urlText2]) : [])
                ];
                return conn.sendHydrated(
                    jid, text, footer, buffer,
                    allUrls, allUrlTexts,
                    null, null, // call/callText not used in v2
                    buttons, quoted, options
                );
            },
            enumerable: true,
        },
        sendMetaAiHtml: {
            /**
             * Envía contenido HTML interactivo renderizado nativamente por el WebView de Meta AI.
             * @param {String} jid
             * @param {Object} options
             * @param {Object} relayOpts
             * @returns {Promise<any>}
             */
            async value(jid, options = {}, relayOpts = {}) {
                return sendMetaAiHtml(conn, jid, options, relayOpts);
            },
            enumerable: true,
        },
        sendMario3: {
            /**
             * Clona y envía el juego interactivo Super Mario Bros 3 dentro de WhatsApp.
             * @param {String} jid
             * @param {Object} customOpts
             * @returns {Promise<any>}
             */
            async value(jid, customOpts = {}) {
                return sendMario3(conn, jid, customOpts);
            },
            enumerable: true,
        },
        cMod: {
            /**
             * cMod
             * @param {String} jid
             * @param {import("baileys").proto.WebMessageInfo} message
             * @param {String} text
             * @param {String} sender
             * @param {*} options
             * @returns
             */
            value(jid, message, text = "", sender = conn.user.jid, options = {}) {
                if (options.mentions && !Array.isArray(options.mentions))
                    options.mentions = [options.mentions];
                const copy = message.toJSON();
                delete copy.message.messageContextInfo;
                delete copy.message.senderKeyDistributionMessage;
                const mtype = Object.keys(copy.message)[0];
                const msg = copy.message;
                const content = msg[mtype];
                if (typeof content === "string") msg[mtype] = text || content;
                else if (content.caption) content.caption = text || content.caption;
                else if (content.text) content.text = text || content.text;
                if (typeof content !== "string") {
                    msg[mtype] = {
                        ...content,
                        ...options
                    };
                    msg[mtype].contextInfo = {
                        ...(content.contextInfo || {}),
                        mentionedJid: options.mentions || content.contextInfo?.mentionedJid || [],
                    };
                }
                if (copy.participant)
                    sender = copy.participant = sender || copy.participant;
                else if (copy.key.participant)
                    sender = copy.key.participant = sender || copy.key.participant;
                if (copy.key.remoteJid.includes("@s.whatsapp.net"))
                    sender = sender || copy.key.remoteJid;
                else if (copy.key.remoteJid.includes("@broadcast"))
                    sender = sender || copy.key.remoteJid;
                copy.key.remoteJid = jid;
                copy.key.fromMe = areJidsSameUser(sender, conn.user.id) || false;
                return proto.WebMessageInfo.create(copy);
            },
            enumerable: true,
        },
        copyNForward: {
            /**
             * Exact Copy Forward
             * @param {String} jid
             * @param {import("baileys").proto.WebMessageInfo} message
             * @param {Boolean|Number} forwardingScore
             * @param {Object} options
             */
            async value(jid, message, forwardingScore = true, options = {}) {
                let vtype;
                if (options.readViewOnce && message.message.viewOnceMessage?.message) {
                    vtype = Object.keys(message.message.viewOnceMessage.message)[0];
                    delete message.message.viewOnceMessage.message[vtype].viewOnce;
                    message.message = proto.Message.create(
                        JSON.parse(JSON.stringify(message.message.viewOnceMessage.message)),
                    );
                    message.message[vtype].contextInfo =
                        message.message.viewOnceMessage.contextInfo;
                }
                const mtype = Object.keys(message.message)[0];
                let m = generateForwardMessageContent(message, !!forwardingScore);
                const ctype = Object.keys(m)[0];
                if (
                    forwardingScore &&
                    typeof forwardingScore === "number" &&
                    forwardingScore > 1
                )
                    m[ctype].contextInfo.forwardingScore += forwardingScore;
                m[ctype].contextInfo = {
                    ...(message.message[mtype].contextInfo || {}),
                    ...(m[ctype].contextInfo || {}),
                };
                m = generateWAMessageFromContent(jid, m, {
                    ...options,
                    userJid: conn.user.jid,
                });
                await conn.relayMessage(jid, m.message, {
                    messageId: m.key.id,
                    additionalAttributes: {
                        ...options
                    },
                });
                return m;
            },
            enumerable: true,
        },
        fakeReply: {
            /**
             * Fake Replies
             * @param {String} jid
             * @param {String|Object} text
             * @param {String} fakeJid
             * @param {String} fakeText
             * @param {String} fakeGroupJid
             * @param {String} options
             */
            value(
                jid,
                text = "",
                fakeJid = this.user.jid,
                fakeText = "",
                fakeGroupJid,
                options,
            ) {
                return conn.reply(jid, text, {
                    key: {
                        fromMe: areJidsSameUser(fakeJid, conn.user.id),
                        participant: fakeJid,
                        ...(fakeGroupJid ? {
                            remoteJid: fakeGroupJid
                        } : {}),
                    },
                    message: {
                        conversation: fakeText
                    },
                    ...options,
                });
            },
        },
        downloadM: {
            /**
             * Download media message
             * @param {Object} m
             * @param {String} type
             * @param {fs.PathLike | fs.promises.FileHandle} saveToFile
             * @return {Promise<fs.PathLike | fs.promises.FileHandle | Buffer>}
             */
            async value(m, type, saveToFile) {
                let filename;
                if (!m || !(m.url || m.directPath)) return Buffer.alloc(0);
                const stream = await downloadContentFromMessage(m, type);

                // FIX: Streaming directo a disco cuando se necesita archivo
                // Evita acumular todos los chunks en RAM (ahorra GB con 41 sesiones)
                if (saveToFile) {
                    const { pipeline } = await import('stream/promises')
                    const tmpFile = tmpPath(`dl_${Date.now()}_${Math.random().toString(36).slice(2)}.tmp`)
                    await pipeline(stream, fs.createWriteStream(tmpFile))
                    return tmpFile
                }

                // Solo acumular en RAM si no se guarda a disco
                const chunks = [];
                for await (const chunk of stream) {
                    chunks.push(chunk);
                }
                return Buffer.concat(chunks);
            },
            enumerable: true,
        },
        /*parseMention: {
            async value(text = "", groupChatId = null) {
                try {
                    const esNumeroValido = (numero) => {
                        const len = numero.length;
                        if (len < 8 || len > 15) return false;
                        const codigosValidos = ["521", "1", "7", "20", "27", "30", "31", "32", "33", "34", "36", "39", "40", "41", "43", "44", "45", "46", "47", "48", "49", "51", "52", "53", "54", "55", "56", "57", "58", "60", "61", "62", "63", "64", "65", "66", "81", "82", "84", "86", "90", "91", "92", "93", "94", "95", "98", "211", "212", "213", "216", "218", "220", "221", "222", "223", "224", "225", "226", "227", "228", "229", "230", "231", "232", "233", "234", "235", "236", "237", "238", "239", "240", "241", "242", "243", "244", "245", "246", "248", "249", "250", "251", "252", "253", "254", "255", "256", "257", "258", "260", "261", "262", "263", "264", "265", "266", "267", "268", "269", "290", "291", "297", "298", "299", "350", "351", "352", "353", "354", "355", "356", "357", "358", "359", "370", "371", "372", "373", "374", "375", "376", "377", "378", "379", "380", "381", "382", "383", "385", "386", "387", "389", "420", "421", "423", "500", "501", "502", "503", "504", "505", "506", "507", "508", "509", "590", "591", "592", "593", "594", "595", "596", "597", "598", "599", "670", "672", "673", "674", "675", "676", "677", "678", "679", "680", "681", "682", "683", "685", "686", "687", "688", "689", "690", "691", "692", "850", "852", "853", "855", "856", "880", "886", "960", "961", "962", "963", "964", "965", "966", "967", "968", "970", "971", "972", "973", "974", "975", "976", "977", "978", "979", "992", "993", "994", "995", "996", "998"];
                        const valido = codigosValidos.some(codigo => numero.startsWith(codigo));
                        if (!valido) return false;
                        const numeroLimpio = numero.replace(/^(\d+)/, '').replace('@', '');
                        if (!/^\d+$/.test(numeroLimpio)) return false;
                        return true;
                    };
                    const resolveLidFromCache = async (jid, groupChatId) => {
                        if (!jid || !jid.toString().endsWith('@lid')) {
                            return jid?.includes('@') ? jid : `${jid}@s.whatsapp.net`;
                        }
                        if (!groupChatId?.endsWith('@g.us')) {
                            return jid;
                        }
                        const lidKey = jid.split('@')[0];
                        if (global.lidResolver) {
                            const userInfo = global.lidResolver.getUserInfo(lidKey);
                            if (userInfo && userInfo.jid && !userInfo.jid.endsWith('@lid') && !userInfo.notFound && !userInfo.error) {
                                return userInfo.jid;
                            }
                            try {
                                const resolvedJid = await global.lidResolver.resolveLid(jid, groupChatId, 2);
                                if (resolvedJid && !resolvedJid.endsWith('@lid')) {
                                    return resolvedJid;
                                }
                            } catch (error) {
                                console.log(`[parseMention] Error resolviendo ${jid}:`, error.message);
                            }
                        }
                        if (typeof String.prototype.resolveLidToRealJid === 'function') {
                            try {
                                const resolved = await String.prototype.resolveLidToRealJid.call(
                                    jid, 
                                    groupChatId, 
                                    conn || this, 
                                    2, 
                                    1000
                                );
                                if (resolved && !resolved.endsWith('@lid')) {
                                    return resolved;
                                }
                            } catch (error) {
                                console.log(`[parseMention] Error en fallback para ${jid}:`, error.message);
                            }
                        }
                        return jid;
                    };
                    const mencionesEncontradas = text.match(/@(\d{5,20})/g) || [];
                    const mentions = [];
                    for (const m of mencionesEncontradas) {
                        const numero = m.substring(1);
                        if (esNumeroValido(numero)) {
                            mentions.push(`${numero}@s.whatsapp.net`);
                        } else {
                            const lidJid = `${numero}@lid`;
                            const resolved = await resolveLidFromCache(lidJid, groupChatId);
                            mentions.push(resolved);
                        }
                    }
                    return [...new Set(mentions.filter(mention => mention && mention.length > 0))];
                } catch (error) {
                    console.error('[ERROR] En parseMention:', error.stack || error);
                    return [];
                }
            },
            enumerable: true,
        },*/
        parseMention: {
            value(text = "") {
                try {
                    const raw = text.match(/@(\d{5,20})/g) || []
                    const ids = raw.map(m => m.substring(1))
                    const validJids = []

                    for (const numero of ids) {
                        const len = numero.length
                        if (len >= 8 && len <= 15) {
                            validJids.push(`${numero}@s.whatsapp.net`)
                        } else if (len > 15 && len <= 20) {
                            validJids.push(`${numero}@lid`)
                        }
                    }
                    return [...new Set(validJids)]
                } catch (error) {
                    console.error("[parseMention] Error:", error)
                    return []
                }
            },
            enumerable: true,
        },
        getName: {
            /**
             * Get name from jid
             * @param {String} jid
             * @param {Boolean} withoutContact
             */
            value(jid = "", withoutContact = false) {
                try {
                    if (
                        !jid ||
                        typeof jid !== "string" ||
                        jid.includes("No SenderKeyRecord")
                    )
                        return "";
                    jid = conn.decodeJid(jid);
                    withoutContact = conn.withoutContact || withoutContact;
                    let v;
                    if (jid.endsWith("@g.us")) {
                        return new Promise(async (resolve) => {
                            try {
                                v = conn.chats[jid] || {};
                                if (!(v.name || v.subject))
                                    v = global.groupMetadataCache?.get(jid) || await conn?.groupMetadata(jid).catch(() => ({}));
                                resolve(
                                    v.name ||
                                    v.subject ||
                                    PhoneNumber(
                                        "+" + jid.replace("@s.whatsapp.net", ""),
                                    ).getNumber("international"),
                                );
                            } catch (e) {
                                resolve("");
                            }
                        });
                    } else {
                        v =
                            jid === "0@s.whatsapp.net" ?
                                {
                                    jid,
                                    vname: "WhatsApp"
                                } :
                                areJidsSameUser(jid, conn.user.id) ?
                                    conn.user :
                                    conn.chats[jid] || {};
                        return (
                            (withoutContact ? "" : v.name) ||
                            v.subject ||
                            v.vname ||
                            v.notify ||
                            v.verifiedName ||
                            PhoneNumber("+" + jid.replace("@s.whatsapp.net", "")).getNumber(
                                "international",
                            )
                        );
                    }
                } catch (error) {
                    return "";
                }
            },
        },
        loadMessage: {
            /**
             *
             * @param {String} messageID
             * @returns {import("baileys").proto.WebMessageInfo}
             */
            value(messageID) {
                return Object.entries(conn.chats)
                    .filter(([_, {
                        messages
                    }]) => typeof messages === "object")
                    .find(([_, {
                        messages
                    }]) =>
                        Object.entries(messages).find(
                            ([k, v]) => k === messageID || v.key?.id === messageID,
                        ),
                    )?.[1].messages?.[messageID];
            },
            enumerable: true,
        },
        sendStickerReaction: {
            /**
             * Reacciona a un mensaje con un sticker normal o sticker con audio (STICKER_ANNOTATION / associationType: 11)
             * @param {String} jid - Chat donde se enviará la reacción
             * @param {Object} targetKey - Clave del mensaje objetivo ({ remoteJid, id, fromMe, participant }) o mensaje 'm'
             * @param {Object|Buffer|String} sticker - stickerMessage, audioStickerMessage, { sticker, audio }, Buffer, ruta o URL
             * @param {Object} options - Opciones adicionales para media de audio/sticker o relayMessage
             */
            async value(jid, targetKey, sticker, options = {}) {
                return dispatchStickerReaction(conn, jid, targetKey, sticker, options)
            },
            enumerable: true
        },
        sendGroupV4Invite: {
            /**
             * sendGroupV4Invite
             * @param {String} jid
             * @param {*} participant
             * @param {String} inviteCode
             * @param {Number} inviteExpiration
             * @param {String} groupName
             * @param {String} caption
             * @param {Buffer} jpegThumbnail
             * @param {*} options
             */
            async value(
                jid,
                participant,
                inviteCode,
                inviteExpiration,
                groupName = "unknown subject",
                caption = "Invitation to join my WhatsApp group",
                jpegThumbnail,
                options = {},
            ) {
                const msg = proto.Message.create({
                    groupInviteMessage: proto.GroupInviteMessage.create({
                        inviteCode,
                        inviteExpiration: parseInt(inviteExpiration) ||
                            +new Date(new Date() + 3 * 86400000),
                        groupJid: jid,
                        groupName: (groupName ? groupName : await conn.getName(jid)) || null,
                        jpegThumbnail: Buffer.isBuffer(jpegThumbnail) ?
                            jpegThumbnail :
                            null,
                        caption,
                    }),
                });
                const message = generateWAMessageFromContent(participant, msg, options);
                await conn.relayMessage(participant, message.message, {
                    messageId: message.key.id,
                    additionalAttributes: {
                        ...options
                    },
                });
                return message;
            },
            enumerable: true,
        },
        processMessageStubType: {
            /**
             * to process MessageStubType
             * @param {import("baileys").proto.WebMessageInfo} m
             */
            async value(m) {
                if (!m.messageStubType) return;
                const chat = conn.decodeJid(
                    m.key.remoteJid ||
                    m.message?.senderKeyDistributionMessage?.groupId ||
                    "",
                );
                if (!chat || chat === "status@broadcast") return;
                const emitGroupUpdate = (update) => {
                    conn.ev.emit("groups.update", [{
                        id: chat,
                        ...update
                    }]);
                };
                switch (m.messageStubType) {
                    case WAMessageStubType.REVOKE:
                    case WAMessageStubType.GROUP_CHANGE_INVITE_LINK:
                        emitGroupUpdate({
                            revoke: m.messageStubParameters?.[0]
                        });
                        break;
                    case WAMessageStubType.GROUP_CHANGE_ICON:
                        emitGroupUpdate({
                            icon: m.messageStubParameters?.[0]
                        });
                        break;
                    default: {
                        try {
                            const raw = m.messageStubParameters?.[0];
                            if (raw && typeof raw === 'string' && raw.includes('@lid')) {
                                const data = JSON.parse(raw);
                                if (data?.id?.endsWith('@lid') && data?.phoneNumber?.endsWith('@s.whatsapp.net')) {
                                    global.db.data.lidmap = global.db.data.lidmap || {};
                                    global.db.data.lidmap[data.id] = data.phoneNumber;
                                }
                            }
                        } catch (e) {}
                        break;
                    }
                }
                const isGroup = chat.endsWith("@g.us");
                if (!isGroup) return;
                let chats = conn.chats[chat];
                if (!chats) chats = conn.chats[chat] = {
                    id: chat
                };
                chats.isChats = true;
                // FIX: cache-first — evita query directa a WA en cada evento de grupo
                let metadata = global.groupMetadataCache?.get(chat)
                if (!metadata) {
                    metadata = await conn.groupMetadata(chat).catch((_) => null);
                    if (metadata) global.groupMetadataCache?.set(chat, metadata);
                }
                if (!metadata) return;
                chats.subject = metadata.subject;
                chats.metadata = metadata;
            },
        },
        insertAllGroup: {
            async value() {
                const groups =
                    (await conn.groupFetchAllParticipating().catch((_) => null)) || {};
                for (const group in groups) {
                    conn.chats[group] = {
                        ...(conn.chats[group] || {}),
                        id: group,
                        subject: groups[group].subject,
                        isChats: true,
                        metadata: groups[group],
                    };
                    // FIX: poblar groupMetadataCache para evitar queries futuras
                    if (global.groupMetadataCache) global.groupMetadataCache.set(group, groups[group]);
                }
                return conn.chats;
            },
        },
        pushMessage: {
            /**
             * pushMessage
             * @param {import("baileys").proto.WebMessageInfo[]} m
             */
            async value(m) {
                if (!m) return;
                if (!Array.isArray(m)) m = [m];
                for (const message of m) {
                    try {
                        // if (!(message instanceof proto.WebMessageInfo)) continue // https://github.com/adiwajshing/Baileys/pull/696/commits/6a2cb5a4139d8eb0a75c4c4ea7ed52adc0aec20f
                        if (!message) continue;
                        if (
                            message.messageStubType &&
                            message.messageStubType != WAMessageStubType.CIPHERTEXT
                        )
                            conn.processMessageStubType(message).catch(console.error);
                        const _mtype = Object.keys(message.message || {});
                        const mtype =
                            (!["senderKeyDistributionMessage", "messageContextInfo"].includes(
                                _mtype[0],
                            ) &&
                                _mtype[0]) ||
                            (_mtype.length >= 3 &&
                                _mtype[1] !== "messageContextInfo" &&
                                _mtype[1]) ||
                            _mtype[_mtype.length - 1];
                        const chat = conn.decodeJid(
                            message.key.remoteJid ||
                            message.message?.senderKeyDistributionMessage?.groupId ||
                            "",
                        );
                        if (message.message?.[mtype]?.contextInfo?.quotedMessage) {
                            /**
                             * @type {import("baileys").proto.IContextInfo}
                             */
                            const context = message.message[mtype].contextInfo;
                            let participant = conn.decodeJid(context.participant);
                            const remoteJid = conn.decodeJid(
                                context.remoteJid || participant,
                            );
                            /**
                             * @type {import("baileys").proto.IMessage}
                             *
                             */
                            const quoted = message.message[mtype].contextInfo.quotedMessage;
                            if (remoteJid && remoteJid !== "status@broadcast" && quoted) {
                                const qKeys = Object.keys(quoted);
                                let qMtype = qKeys.find(k => !["senderKeyDistributionMessage", "messageContextInfo"].includes(k)) || qKeys[0];
                                if ((qMtype === 'audioStickerMessage' || qMtype === 'futureProofMessage') && quoted[qMtype]?.message?.stickerMessage) {
                                    const innerSticker = quoted[qMtype].message.stickerMessage;
                                    const innerAudio = quoted[qMtype].message.audioMessage || innerSticker.audioMessage;
                                    if (innerAudio && !innerSticker.audioMessage) innerSticker.audioMessage = innerAudio;
                                    quoted.stickerMessage = innerSticker;
                                    delete quoted[qMtype];
                                    qMtype = 'stickerMessage';
                                }
                                if (qMtype == "conversation") {
                                    quoted.extendedTextMessage = {
                                        text: quoted[qMtype]
                                    };
                                    delete quoted.conversation;
                                    qMtype = "extendedTextMessage";
                                }
                                if (typeof quoted[qMtype] !== 'object' || quoted[qMtype] === null) {
                                    quoted[qMtype] = {};
                                }
                                if (!quoted[qMtype].contextInfo)
                                    quoted[qMtype].contextInfo = {};
                                quoted[qMtype].contextInfo.mentionedJid =
                                    context.mentionedJid ||
                                    quoted[qMtype].contextInfo.mentionedJid || [];
                                const isGroup = remoteJid.endsWith("g.us");
                                if (isGroup && !participant) participant = remoteJid;
                                const qParsed = JSON.parse(JSON.stringify(quoted));
                                if (quoted?.stickerMessage?.audioMessage && qParsed?.stickerMessage && !qParsed.stickerMessage.audioMessage) {
                                    qParsed.stickerMessage.audioMessage = quoted.stickerMessage.audioMessage;
                                }
                                const qM = {
                                    key: {
                                        remoteJid,
                                        fromMe: areJidsSameUser(conn.user.jid, remoteJid),
                                        id: context.stanzaId,
                                        participant,
                                    },
                                    message: qParsed,
                                    ...(isGroup ? {
                                        participant
                                    } : {}),
                                };
                                let qChats = conn.chats[participant];
                                if (!qChats)
                                    qChats = conn.chats[participant] = {
                                        id: participant,
                                        isChats: !isGroup,
                                    };
                                conn._chatLastAccess?.set(participant, Date.now());
                                if (!qChats.messages) qChats.messages = {};
                                if (!qChats.messages[context.stanzaId] && !qM.key.fromMe)
                                    qChats.messages[context.stanzaId] = qM;
                                let qChatsMessages;
                                if (
                                    (qChatsMessages = Object.entries(qChats.messages)).length > 6
                                )
                                    qChats.messages = Object.fromEntries(
                                        qChatsMessages.slice(-3),
                                    ); // maybe avoid memory leak
                            }
                        }
                        if (!chat || chat === "status@broadcast") continue;
                        conn._chatLastAccess?.set(chat, Date.now());
                        const isGroup = chat.endsWith("@g.us");
                        let chats = conn.chats[chat];
                        if (!chats) {
                            // FIX: No llamar insertAllGroup (descarga TODOS los grupos)
                            // Solo cargar este grupo específico desde el cache global
                            if (isGroup) {
                                const cached = global.groupMetadataCache?.get(chat)
                                if (cached) {
                                    conn.chats[chat] = { id: chat, subject: cached.subject, isChats: true }
                                }
                            }
                            chats = conn.chats[chat] = {
                                id: chat,
                                isChats: true,
                                ...(conn.chats[chat] || {}),
                            };
                        }
                        let metadata;
                        let sender;
                        if (isGroup) {
                            if (!chats.subject || !chats.metadata) {
                                // FIX: cache-first — evita query directa a WA en cada pushMessage
                                metadata = global.groupMetadataCache?.get(chat) ||
                                    (await conn.groupMetadata(chat).catch((_) => ({}))) || {};
                                if (metadata?.subject) global.groupMetadataCache?.set(chat, metadata);
                                if (!chats.subject) chats.subject = metadata.subject || "";
                                if (!chats.metadata) chats.metadata = metadata;
                            }
                            sender = conn.decodeJid(
                                (message.key?.fromMe && conn.user.id) ||
                                message.participant ||
                                message.key?.participant ||
                                chat ||
                                "",
                            );
                            if (sender !== chat) {
                                let chats = conn.chats[sender];
                                if (!chats) chats = conn.chats[sender] = {
                                    id: sender
                                };
                                if (!chats.name)
                                    chats.name = message.pushName || chats.name || "";
                            }
                        } else if (!chats.name)
                            chats.name = message.pushName || chats.name || "";
                        if (
                            ["senderKeyDistributionMessage", "messageContextInfo"].includes(
                                mtype,
                            )
                        )
                            continue;
                        chats.isChats = true;
                        if (!chats.messages) chats.messages = {};
                        const fromMe =
                            message.key.fromMe ||
                            areJidsSameUser(sender || chat, conn.user.id);
                        if (
                            !["protocolMessage"].includes(mtype) &&
                            !fromMe &&
                            message.messageStubType != WAMessageStubType.CIPHERTEXT &&
                            message.message
                        ) {
                            delete message.message.messageContextInfo;
                            delete message.message.senderKeyDistributionMessage;
                            chats.messages[message.key.id] = {
                                key: message.key ? { ...message.key } : undefined,
                                messageTimestamp: message.messageTimestamp,
                                pushName: message.pushName,
                                participant: message.participant,
                                broadcast: message.broadcast,
                                message: { ...message.message },
                            };
                            let chatsMessages;
                            if ((chatsMessages = Object.entries(chats.messages)).length > 6)
                                chats.messages = Object.fromEntries(
                                    chatsMessages.slice(-3),
                                );
                        }
                    } catch (e) {
                        console.error(e);
                    }
                }
            },
        },
        serializeM: {
            /**
             * Serialize Message, so it easier to manipulate
             * @param {import("baileys").proto.WebMessageInfo} m
             */
            value(m) {
                return smsg(conn, m);
            },
        },
        ...(typeof conn.chatRead !== "function" ?
            {
                chatRead: {
                    /**
                     * Read message
                     * @param {String} jid
                     * @param {String|undefined|null} participant
                     * @param {String} messageID
                     */
                    value(jid, participant = conn.user.jid, messageID) {
                        return conn.sendReadReceipt(jid, participant, [messageID]);
                    },
                    enumerable: true,
                },
            } :
            {}),
        ...(typeof conn.setStatus !== "function" ?
            {
                setStatus: {
                    /**
                     * setStatus bot
                     * @param {String} status
                     */
                    value(status) {
                        return conn.query({
                            tag: "iq",
                            attrs: {
                                to: S_WHATSAPP_NET,
                                type: "set",
                                xmlns: "status",
                            },
                            content: [{
                                tag: "status",
                                attrs: {},
                                content: Buffer.from(status, "utf-8"),
                            },],
                        });
                    },
                    enumerable: true,
                },
            } :
            {}),
        // ── Baileys v7 Feature Methods ──────────────────────────────────────
        editMessage: {
            /**
             * Edit an already-sent message.
             * @param {string} jid - Chat JID
             * @param {object} oldKey - Key of the message to edit
             * @param {string} newText - New text
             */
            async value(jid, oldKey, newText) {
                if (!oldKey?.id) throw new Error('editMessage: key requerida');
                return await conn.sendMessage(jid, { edit: oldKey, text: newText });
            },
            enumerable: true,
        },
        sendStatusUpdate: {
            /**
             * Publish a status/story update to status@broadcast.
             * @param {object} content - Message content
             * @param {object} options - statusJidList, backgroundColor, font, etc.
             */
            async value(content, options = {}) {
                return await conn.sendMessage('status@broadcast', content, {
                    statusJidList: options.statusJidList,
                    backgroundColor: options.backgroundColor,
                    font: options.font,
                    ...options
                });
            },
            enumerable: true,
        },
        sendStatusMention: {
            /**
             * Publish a status with notifiable mentions (statusMentionMessage).
             * Mentioned users receive a notification in their chat:
             * "Te mencionaron en un estado".
             *
             * @param {object} content - { text } | { image: Buffer, caption } | { video: Buffer, caption }
             * @param {string[]} mentionJids - JIDs to mention and notify
             * @param {object} [options] - backgroundColor, font, statusJidList
             */
            async value(content, mentionJids = [], options = {}) {
                const { sendStatusMention: _sendSM } = await import('./baileys-features.js');
                return await _sendSM(conn, content, mentionJids, options);
            },
            enumerable: true,
        },
        setDisappearing: {
            /**
             * Set disappearing messages for a chat.
             * @param {string} jid - Chat JID
             * @param {number} duration - Duration in seconds (0 = off)
             */
            async value(jid, duration) {
                const seconds = Number(duration) || 0;
                return await conn.sendMessage(jid, {
                    disappearingMessagesInChat: seconds === 0 ? false : seconds
                });
            },
            enumerable: true,
        },
        addChatLabel: {
            /**
             * Add a label to a chat (WhatsApp Business).
             * @param {string} jid - Chat JID
             * @param {string} labelId - Label ID
             */
            async value(jid, labelId) {
                return await conn.chatModify({ addChatLabel: { labelId: String(labelId) } }, jid);
            },
            enumerable: true,
        },
        removeChatLabel: {
            /**
             * Remove a label from a chat (WhatsApp Business).
             * @param {string} jid - Chat JID
             * @param {string} labelId - Label ID
             */
            async value(jid, labelId) {
                return await conn.chatModify({ removeChatLabel: { labelId: String(labelId) } }, jid);
            },
            enumerable: true,
        },
        // ────────────────────────────────────────────────────────────────────
    });
    if (sock.user?.id) sock.user.jid = sock.decodeJid(sock.user.id);
    store.bind(sock);

    // ── vanSnowi features: richMenu, sendHtml, envío selectivo ────────────
    bindVansnoFeatures(sock, proto, BaileysModule)

    return sock;
}
/**
 * Serialize Message
 * @param {ReturnType<typeof makeWASocket>} conn
 * @param {import("baileys").proto.WebMessageInfo} m
 * @param {Boolean} hasParent
 */
export function smsg(conn, m, hasParent) {
    if (!m) return m;
    const M = proto.WebMessageInfo;
    try {
        m = M.create(m);
        m.conn = conn;

        if (m?.key?.id && m?.message) {
            try {
                const rawAudio = m.message?.stickerMessage?.audioMessage ||
                    m.message?.audioStickerMessage?.message?.stickerMessage?.audioMessage ||
                    m.message?.audioStickerMessage?.message?.audioMessage;
                if (rawAudio) {
                    if (!globalThis.__recentAudioStickers) globalThis.__recentAudioStickers = new Map();
                    globalThis.__recentAudioStickers.set(m.key.id, {
                        embeddedAudio: rawAudio,
                        audioMessage: rawAudio,
                        time: Date.now()
                    });
                    if (globalThis.__recentAudioStickers.size > 200) {
                        const oldest = globalThis.__recentAudioStickers.keys().next().value;
                        globalThis.__recentAudioStickers.delete(oldest);
                    }
                }
            } catch (_) {}
        }

        let protocolMessageKey;
        if (m.message) {
            if (m.mtype == "protocolMessage" && m.msg?.key) {
                protocolMessageKey = m.msg.key;
                if (protocolMessageKey.remoteJid === "status@broadcast") {
                    protocolMessageKey.remoteJid = m.chat || "";
                }
                if (
                    !protocolMessageKey.participant ||
                    protocolMessageKey.participant === "status_me"
                ) {
                    protocolMessageKey.participant =
                        typeof m.sender === "string" ? m.sender : "";
                }
                const decodedParticipant =
                    conn?.decodeJid?.(protocolMessageKey.participant) || "";
                protocolMessageKey.fromMe =
                    decodedParticipant === (conn?.user?.id || "");
                if (
                    !protocolMessageKey.fromMe &&
                    protocolMessageKey.remoteJid === (conn?.user?.id || "")
                ) {
                    protocolMessageKey.remoteJid =
                        typeof m.sender === "string" ? m.sender : "";
                }
            }
            if (m.quoted && !m.quoted.mediaMessage) {
                delete m.quoted.download;
            }
        }
        if (!m.mediaMessage) {
            delete m.download;
        }
        if (protocolMessageKey && m.mtype == "protocolMessage") {
            try {
                conn.ev.emit("message.delete", protocolMessageKey);
            } catch (e) {
                console.error("Error al emitir message.delete:", e);
            }
        }
        return m;
    } catch (e) {
        console.error("Error en smsg:", e);
        return m;
    }
}

// https://github.com/Nurutomo/wabot-aq/issues/490
// Fix 2025 - @BrunoSobrino - LID Resolved
export function serialize() {
    const MediaType = ["imageMessage", "videoMessage", "audioMessage", "stickerMessage", "documentMessage"];
    const safeEndsWith = (str, suffix) =>
        typeof str === "string" && str.endsWith(suffix);
    const safeDecodeJid = (jid, conn) => {
        try {
            if (!jid || typeof jid !== "string") return "";
            return conn?.decodeJid?.(jid) || jid;
        } catch (e) {
            console.error("Error en safeDecodeJid:", e);
            return "";
        }
    };
    const safeSplit = (str, separator) =>
        typeof str === "string" ? str.split(separator) : [];
    const normalizeMentionedJid = (value) => {
        if (!value) return [];
        const list = Array.isArray(value) ? value : [value];
        return [...new Set(list.map((user) => {
            if (!user) return "";
            if (typeof user === "string") return user;
            if (typeof user === "number") return `${user}@s.whatsapp.net`;
            if (typeof user !== "object") return "";
            if (user.user && user.server) return `${user.user}@${user.server}`;
            return user.jid || user.id || user.lid || user.phoneNumber || user.participant || user.sender || "";
        }).filter((jid) => typeof jid === "string" && jid.includes("@")))];
    };

    return Object.defineProperties(proto.WebMessageInfo.prototype, {
        conn: {
            value: undefined,
            enumerable: false,
            writable: true,
        },
        id: {
            get() {
                try {
                    return this.key?.id || "";
                } catch (e) {
                    console.error("Error en id getter:", e);
                    return "";
                }
            },
            enumerable: true,
        },
        isBaileys: {
            get() {
                try {
                    const userId = this.conn?.user?.id || "";
                    const sender = this.sender || "";
                    const messageId = this.id || "";
                    const isFromBot = this?.fromMe === true || areJidsSameUser(userId, sender);
                    if (!isFromBot) return false;
                    const baileysStarts = ['NJX-', 'Lyru-', 'META-', 'EvoGlobalBot-', 'FizzxyTheGreat-', 'BAE5', '3EB0', 'B24E', '8SCO', 'SUKI', 'MYSTIC-'];
                    const hasKnownPrefix = baileysStarts.some(prefix => messageId.startsWith(prefix));
                    const isSukiPattern = /^SUKI[A-F0-9]+$/.test(messageId);
                    const isMysticPattern = /^MYSTIC[A-F0-9]+$/.test(messageId);
                    return isMysticPattern || isSukiPattern || hasKnownPrefix || false;
                } catch (e) {
                    console.error("Error en isBaileys getter:", e);
                    return false;
                }
            },
            enumerable: true,
        },
        isStickerReaction: {
            get() {
                try {
                    const isStickerLike = this.mtype === 'stickerMessage' ||
                        (this.mtype === 'audioStickerMessage' && Boolean(this.message?.audioStickerMessage?.message?.stickerMessage || this.message?.stickerMessage));
                    return isStickerLike &&
                        this.message?.messageContextInfo?.messageAssociation?.associationType === 11;
                } catch (e) {
                    return false;
                }
            },
            enumerable: true,
        },
        chat: {
            get() {
                try {
                    const senderKeyDistributionMessage =
                        this.message?.senderKeyDistributionMessage?.groupId;
                    const rawJid =
                        this.key?.remoteJid ||
                        (senderKeyDistributionMessage &&
                            senderKeyDistributionMessage !== "status@broadcast") ||
                        "";
                    return safeDecodeJid(rawJid, this.conn);
                } catch (e) {
                    console.error("Error en chat getter:", e);
                    return "";
                }
            },
            enumerable: true,
        },
        isGroup: {
            get() {
                try {
                    return safeEndsWith(this.chat, "@g.us");
                } catch (e) {
                    console.error("Error en isGroup getter:", e);
                    return false;
                }
            },
            enumerable: true,
        },
        sender: {
            get() {
                try {
                    return this.conn?.decodeJid(this.key?.fromMe && this.conn?.user.id || this.participant || this.key.participant || this.chat || '');
                } catch (e) {
                    console.error("Error en sender getter:", e);
                    return "";
                }
            },
            enumerable: true,
        },
        fromMe: {
            get() {
                try {
                    const userId = this.conn?.user?.jid || "";
                    const sender = this.sender || "";
                    return this.key?.fromMe || areJidsSameUser(userId, sender) || false;
                } catch (e) {
                    console.error("Error en fromMe getter:", e);
                    return false;
                }
            },
            enumerable: true,
        },
        mtype: {
            get() {
                try {
                    if (!this.message) return "";
                    const type = Object.keys(this.message);

                    if (
                        !["senderKeyDistributionMessage", "messageContextInfo"].includes(
                            type[0],
                        )
                    ) {
                        return type[0];
                    }

                    if (type.length >= 3 && type[1] !== "messageContextInfo") {
                        return type[1];
                    }

                    return type[type.length - 1];
                } catch (e) {
                    console.error("Error en mtype getter:", e);
                    return "";
                }
            },
            enumerable: true,
        },
        msg: {
            get() {
                try {
                    if (!this.message) return null;
                    return this.message[this.mtype] || null;
                } catch (e) {
                    console.error("Error en msg getter:", e);
                    return null;
                }
            },
            enumerable: true,
        },
        mediaMessage: {
            get() {
                try {
                    if (!this.message) return null;

                    const unwrappedAsm = (this.mtype === 'audioStickerMessage' && (this.message?.stickerMessage || this.msg?.message?.stickerMessage))
                        ? { stickerMessage: this.message?.stickerMessage || this.msg?.message?.stickerMessage }
                        : null;
                    const Message = unwrappedAsm ||
                        (this.msg?.url || this.msg?.directPath ?
                            {
                                [this.mtype]: this.msg
                            } :
                            extractMessageContent(this.message)) || null;
                    if (!Message) return null;

                    const mtype = Object.keys(Message)[0];
                    return MediaType.includes(mtype) ? Message : null;
                } catch (e) {
                    console.error("Error en mediaMessage getter:", e);
                    return null;
                }
            },
            enumerable: true,
        },
        mediaType: {
            get() {
                try {
                    const message = this.mediaMessage;
                    if (!message) return null;
                    return Object.keys(message)[0];
                } catch (e) {
                    console.error("Error en mediaType getter:", e);
                    return null;
                }
            },
            enumerable: true,
        },
        quoted: {
            get() {
                try {
                    const self = this;
                    const msg = self.msg;
                    const contextInfo = msg?.contextInfo;
                    const quoted = contextInfo?.quotedMessage;

                    if (!msg || !contextInfo || !quoted) return null;

                    const qKeys = Object.keys(quoted);
                    let type = qKeys.find(k => !["senderKeyDistributionMessage", "messageContextInfo"].includes(k)) || qKeys[0];
                    let q = quoted[type];
                    if ((type === 'audioStickerMessage' || type === 'futureProofMessage') && q?.message?.stickerMessage) {
                        const innerAudio = q.message.stickerMessage.audioMessage || q.message.audioMessage;
                        q = q.message.stickerMessage;
                        if (innerAudio && !q.audioMessage) q.audioMessage = innerAudio;
                        type = 'stickerMessage';
                    }
                    const text = typeof q === "string" ? q : q?.text || "";

                    const parsed = JSON.parse(
                        JSON.stringify(typeof q === "string" ? {
                            text: q
                        } : q || {}),
                    );
                    if (q?.audioMessage && !parsed.audioMessage) {
                        parsed.audioMessage = q.audioMessage;
                    }
                    if (!parsed.audioMessage && contextInfo?.stanzaId && globalThis.__recentAudioStickers?.has(contextInfo.stanzaId)) {
                        const cached = globalThis.__recentAudioStickers.get(contextInfo.stanzaId);
                        parsed.audioMessage = cached?.audioMessage || cached?.embeddedAudio || null;
                    }

                    return Object.defineProperties(parsed, {
                        mtype: {
                            get() {
                                return type;
                            },
                            enumerable: true,
                        },
                        mediaMessage: {
                            get() {
                                const Message =
                                    (q?.url || q?.directPath ?
                                        {
                                            [type]: q
                                        } :
                                        extractMessageContent(quoted)) || null;
                                if (!Message) return null;
                                const mtype = Object.keys(Message)[0];
                                return MediaType.includes(mtype) ? Message : null;
                            },
                            enumerable: true,
                        },
                        mediaType: {
                            get() {
                                const message = this.mediaMessage;
                                if (!message) return null;
                                return Object.keys(message)[0];
                            },
                            enumerable: true,
                        },
                        id: {
                            get() {
                                return contextInfo.stanzaId || "";
                            },
                            enumerable: true,
                        },
                        chat: {
                            get() {
                                return contextInfo.remoteJid || self.chat || "";
                            },
                            enumerable: true,
                        },
                        isBaileys: {
                            get() {
                                const userId = self.conn?.user?.id || "";
                                const sender = this.sender || "";
                                const messageId = this.id || "";
                                const isFromBot = this?.fromMe === true || areJidsSameUser(userId, sender);
                                if (!isFromBot) return false;
                                const baileysStarts = ['NJX-', 'Lyru-', 'META-', 'EvoGlobalBot-', 'FizzxyTheGreat-', 'BAE5', '3EB0', 'B24E', '8SCO', 'SUKI', 'MYSTIC-'];
                                const hasKnownPrefix = baileysStarts.some(prefix => messageId.startsWith(prefix));
                                const isSukiPattern = /^SUKI[A-F0-9]+$/.test(messageId);
                                const isMysticPattern = /^MYSTIC[A-F0-9]+$/.test(messageId);
                                return isMysticPattern || isSukiPattern || hasKnownPrefix || false;
                            },
                            enumerable: true,
                        },
                        sender: {
                            get() {
                                try {
                                    const rawParticipant = contextInfo.participant;
                                    if (!rawParticipant) {
                                        const isFromMe =
                                            this.key?.fromMe ||
                                            areJidsSameUser(this.chat, self.conn?.user?.id || "");
                                        return isFromMe ?
                                            safeDecodeJid(self.conn?.user?.id, self.conn) :
                                            this.chat;
                                    }
                                    const parsedJid = safeDecodeJid(rawParticipant, self.conn);
                                    
                                    // Mantener el LID nativamente para preservar base de datos
                                    return parsedJid;
                                } catch (e) {
                                    console.error("Error en quoted sender getter:", e);
                                    return "";
                                }
                            },
                            enumerable: true,
                        },
                        fromMe: {
                            get() {
                                const sender = this.sender || "";
                                const userJid = self.conn?.user?.jid || self.conn?.user?.id || "";
                                const userLid = self.conn?.user?.lid || self.conn?.authState?.creds?.me?.lid || "";
                                if (!sender) return false;
                                return areJidsSameUser(sender, userJid) || Boolean(userLid && areJidsSameUser(sender, userLid));
                            },
                            enumerable: true,
                        },
                        text: {
                            get() {
                                return (
                                    text ||
                                    this.caption ||
                                    this.contentText ||
                                    this.selectedDisplayText ||
                                    ""
                                );
                            },
                            enumerable: true,
                        },
                        mentionedJid: {
                            get() {
                                const mentioned = q?.contextInfo?.mentionedJid || self.getQuotedObj()?.mentionedJid || [];
                                return normalizeMentionedJid(mentioned);
                            },
                            enumerable: true,
                        },
                        name: {
                            get() {
                                const sender = this.sender;
                                return sender ? self.conn?.getName?.(sender) : null;
                            },
                            enumerable: true,
                        },
                        vM: {
                            get() {
                                return proto.WebMessageInfo.create({
                                    key: {
                                        fromMe: this.fromMe,
                                        remoteJid: this.chat,
                                        id: this.id,
                                    },
                                    message: quoted,
                                    ...(self.isGroup ? {
                                        participant: this.sender
                                    } : {}),
                                });
                            },
                            enumerable: true,
                        },
                        fakeObj: {
                            get() {
                                return this.vM;
                            },
                            enumerable: true,
                        },
                        download: {
                            value(saveToFile = false) {
                                const mtype = this.mediaType;
                                return self.conn?.downloadM?.(
                                    this.mediaMessage?.[mtype],
                                    mtype?.replace(/message/i, ""),
                                    saveToFile,
                                );
                            },
                            enumerable: true,
                            configurable: true,
                        },
                        reply: {
                            value(text, chatId, options) {
                                return self.conn?.reply?.(
                                    chatId ? chatId : this.chat,
                                    text,
                                    this.vM,
                                    options,
                                );
                            },
                            enumerable: true,
                        },
                        copy: {
                            value() {
                                const M = proto.WebMessageInfo;
                                return smsg(self.conn, M.create(M.toObject(this.vM)));
                            },
                            enumerable: true,
                        },
                        forward: {
                            value(jid, force = false, options) {
                                return self.conn?.sendMessage?.(
                                    jid, {
                                    forward: this.vM,
                                    force,
                                    ...options,
                                }, {
                                    ...options
                                },
                                );
                            },
                            enumerable: true,
                        },
                        copyNForward: {
                            value(jid, forceForward = false, options) {
                                return self.conn?.copyNForward?.(
                                    jid,
                                    this.vM,
                                    forceForward,
                                    options,
                                );
                            },
                            enumerable: true,
                        },
                        cMod: {
                            value(jid, text = "", sender = this.sender, options = {}) {
                                return self.conn?.cMod?.(jid, this.vM, text, sender, options);
                            },
                            enumerable: true,
                        },
                        delete: {
                            value() {
                                return self.conn?.sendMessage?.(this.chat, {
                                    delete: this.vM.key,
                                });
                            },
                            enumerable: true,
                        },
                        react: {
                            value(text) {
                                return self.conn?.sendMessage?.(this.chat, {
                                    react: {
                                        text,
                                        key: this.vM.key
                                    }
                                });
                            },
                            enumerable: true,
                        },
                        reactSticker: {
                            value(sticker, options = {}) {
                                return self.conn?.sendStickerReaction?.(this.chat, this.vM.key, sticker, options);
                            },
                            enumerable: true,
                        },
                    },
                    );
                } catch (e) {
                    console.error("Error en quoted getter:", e);
                    return null;
                }
            },
            enumerable: true,
        },
        _text: {
            value: null,
            writable: true,
            enumerable: true,
        },
        text: {
            get() {
                try {
                    if (
                        typeof this._text === "string" &&
                        this._text.length > 0
                    ) {
                        return this._text;
                    }

                    return getMessageResponseText(this.msg);
                } catch (e) {
                    console.error("Error en text getter:", e);
                    return "";
                }
            },
            set(str) {
                this._text = str;
            },
            enumerable: true,
        },
        mentionedJid: {
            get() {
                try {
                    const mentioned = this.msg?.contextInfo?.mentionedJid || [];
                    return normalizeMentionedJid(mentioned);
                } catch (e) {
                    console.error("Error en mentionedJid getter:", e);
                    return [];
                }
            },
            enumerable: true,
        },
        name: {
            get() {
                try {
                    if (!nullish(this.pushName) && this.pushName) return this.pushName;
                    const sender = this.sender;
                    return sender ? this.conn?.getName?.(sender) : "";
                } catch (e) {
                    console.error("Error en name getter:", e);
                    return "";
                }
            },
            enumerable: true,
        },
        download: {
            value(saveToFile = false) {
                try {
                    const mtype = this.mediaType;
                    return this.conn?.downloadM?.(
                        this.mediaMessage?.[mtype],
                        mtype?.replace(/message/i, ""),
                        saveToFile,
                    );
                } catch (e) {
                    console.error("Error en download:", e);
                    return Promise.reject(e);
                }
            },
            enumerable: true,
            configurable: true,
        },
        reply: {
            value(text, chatId, options) {
                try {
                    if (typeof text === 'string' && (text.includes('USO INCORRECTO') || text.includes('Uso incorrecto') || text.includes('uso incorrecto') || text.startsWith('⚠️') || text.startsWith('❌'))) {
                        this.isCommandError = true;
                        options = options || {};
                        options.contextInfo = {
                            ...(options.contextInfo || {}),
                            forwardingScore: 999,
                            isForwarded: true,
                            forwardedNewsletterMessageInfo: {
                                newsletterJid: '120363336746372135@newsletter',
                                newsletterName: 'Archive\'s Anime ²| 🦐🕸️',
                                serverMessageId: -1
                            }
                        };
                    }
                    return this.conn?.reply?.(
                        chatId ? chatId : this.chat,
                        text,
                        this,
                        options,
                    );
                } catch (e) {
                    console.error("Error en reply:", e);
                    return Promise.reject(e);
                }
            },
            enumerable: true,
        },
        copy: {
            value() {
                try {
                    const M = proto.WebMessageInfo;
                    return smsg(this.conn, M.create(M.toObject(this)));
                } catch (e) {
                    console.error("Error en copy:", e);
                    return null;
                }
            },
            enumerable: true,
        },
        forward: {
            value(jid, force = false, options = {}) {
                try {
                    return this.conn?.sendMessage?.(
                        jid, {
                        forward: this,
                        force,
                        ...options,
                    }, {
                        ...options
                    },
                    );
                } catch (e) {
                    console.error("Error en forward:", e);
                    return Promise.reject(e);
                }
            },
            enumerable: true,
        },
        copyNForward: {
            value(jid, forceForward = false, options = {}) {
                try {
                    return this.conn?.copyNForward?.(jid, this, forceForward, options);
                } catch (e) {
                    console.error("Error en copyNForward:", e);
                    return Promise.reject(e);
                }
            },
            enumerable: true,
        },
        cMod: {
            value(jid, text = "", sender = this.sender, options = {}) {
                try {
                    return this.conn?.cMod?.(jid, this, text, sender, options);
                } catch (e) {
                    console.error("Error en cMod:", e);
                    return Promise.reject(e);
                }
            },
            enumerable: true,
        },
        getQuotedObj: {
            value() {
                try {
                    if (!this.quoted?.id) return null;
                    const q = proto.WebMessageInfo.create(
                        this.conn?.loadMessage?.(this.quoted.id) || this.quoted.vM || {},
                    );
                    return smsg(this.conn, q);
                } catch (e) {
                    console.error("Error en getQuotedObj:", e);
                    return null;
                }
            },
            enumerable: true,
        },
        getQuotedMessage: {
            get() {
                return this.getQuotedObj;
            },
            enumerable: true,
        },
        delete: {
            value() {
                try {
                    return this.conn?.sendMessage?.(this.chat, {
                        delete: this.key
                    });
                } catch (e) {
                    console.error("Error en delete:", e);
                    return Promise.reject(e);
                }
            },
            enumerable: true,
        },
        react: {
            value(text) {
                return this.conn?.sendMessage(this.chat, {
                    react: {
                        text,
                        key: this.key
                    }
                })
            },
            enumerable: true
        },
        reactSticker: {
            value(sticker, options = {}) {
                return this.conn?.sendStickerReaction?.(this.chat, this.key, sticker, options)
            },
            enumerable: true
        }
    });
}

export function logic(check, inp, out) {
    if (inp.length !== out.length)
        throw new Error("Input and Output must have same length");
    for (const i in inp)
        if (util.isDeepStrictEqual(check, inp[i])) return out[i];
    return null;
}

export function protoType() {
    Buffer.prototype.toArrayBuffer = function toArrayBufferV2() {
        return _toArrayBuffer(this);
    };
    Buffer.prototype.toArrayBufferV2 = function toArrayBuffer() {
        return _toArrayBufferV2(this);
    };
    ArrayBuffer.prototype.toBuffer = function toBuffer() {
        return _arrayBufferToBuffer(this);
    };
    Uint8Array.prototype.getFileType =
        ArrayBuffer.prototype.getFileType =
        Buffer.prototype.getFileType =
        async function getFileType() {
            return await _getFileType(this);
        };
    /**
     * @returns {Boolean}
     */
    String.prototype.isNumber = Number.prototype.isNumber = function isNumber() {
        return _isNumber(this);
    };
    /**
     * @return {String}
     */
    String.prototype.capitalize = function capitalize() {
        return _capitalize(this.toString());
    };
    /**
     * @return {String}
     */
    String.prototype.capitalizeV2 = function capitalizeV2() {
        return _capitalizeV2(this.toString());
    };

    String.prototype.resolveLidToRealJid = async function (groupChatId, conn) {
        return _resolveLidToRealJid(this.toString(), groupChatId, conn);
    };

    String.prototype.decodeJid = function decodeJid() {
        return _decodeJid(this.toString());
    };
    /**
     * number must be milliseconds
     * @return {string}
     */
    Number.prototype.toTimeString = function toTimeString() {
        return _toTimeString(this);
    };
    Number.prototype.getRandom =
        String.prototype.getRandom =
        Array.prototype.getRandom =
        function getRandom() { return _getRandom(this); };
}

function isNumber() {
    return _isNumber(this);
}

function getRandom() {
    return _getRandom(this);
}

/**
 * @deprecated use the operator ?? instead
 * - (null || undefined) ?? 'idk'
 * @link https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/Nullish_coalescing_operator
 */
function nullish(args) {
    return !(args !== null && args !== undefined);
}