/**
 * vansnowi-features.js — Features portadas del fork vanSnowi/baileys
 * 
 * Agrega métodos de alto nivel al socket de Baileys sin modificar
 * la dependencia @whiskeysockets/baileys.
 * 
 * Features:
 *  - conn.richMenu()          → Menús ricos con botones quick-reply y carruseles (Meta AI UI)
 *  - conn.sendHtml()          → Renderizado de HTML nativo en WhatsApp (FOAHtmlPrimitive)
 *  - conn.sendToRecipientOnly() → Envío solo al destinatario (sin aparecer en tu lado)
 *  - conn.sendToMainDevice()  → Envío solo al dispositivo principal del destinatario
 *  - conn.sendToMyDevices()   → Envío solo a tus propios dispositivos
 * 
 * @module lib/vansnowi-features
 * @see https://github.com/vanSnowi/baileys
 */

import { randomBytes } from 'crypto'
import { patchBaileysForChatTheme, setChatTheme, CHAT_THEME_IDS } from './chat-theme.js'
import { bindSpoilerInteractiveFeatures } from './spoiler-interactive.js'

// ══════════════════════════════════════════════════════════════════════════════
// CONSTANTES DE VERIFICACIÓN (centralizadas desde slot-native.js y richtest.js)
// ══════════════════════════════════════════════════════════════════════════════

const BOT_JID = '867051314767696@bot'

// Firma V4.7-beta4 (para FOAHtmlPrimitive / sendHtml)
const VERIFICATION_SIG_V47 = Buffer.from(
    'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YYWpmg==',
    'base64'
)
const VERIFICATION_CERTS_V47 = [
    Buffer.from('TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFN/pR5ai/7cEmAXF6S6ox8yj1uUNuxOimHQmwNiYpx5ddvf6uSpbCef5v3UrroH/H+4Erynk0ZHB6mEdWa3jqnWYGxvwPRv62CX+7ONv6PvhZ7/M597sY8c+myldk4kytqR0PcZUBBz0DwxiEjKHK4C6NaHTiA4VsgiA8QtkCZiTF12HE+jIP1arA7aeCZRkqC7Sj6f2WLdtlklL+wqVcGQuLTzlyWCwWWkMFEGe8ctP5yJyK7zTQwHeVLoH3gLy/J50Z7nbImSOkRUGAXlRhGH191+zJkHixqbU68hnOKPleS+kqDqr1Qe2OTSjSTZF08ryjW4paxMYj7n2YcpcFbE4VOuneOqXsqpY7uLe+uuKRhQy2EEUQbmq3DABvoprkQE1xvpdoblx/xJB/33KGG6MxWzW4jWVFXp6mSy/QMVvhePzeISaoy0aj17TVvWhmKlcuIYveWqoIrqkRu0RwPEb0DS+rjgdviBOJDnD/17kz+ZTk14wnu6W1PcEeR/7uZ2DJhQpfeMnhmlSSrLHUbtQB8/3L/TY5HosLV9gRDdKG6PQYrvJ74cScJkqbdkjQIvu8ZZj8x0SPzZa/gXFQwcKJ8w7cHwQmyoo8pbgo0DkyDWOYFi6JZEEy0BM8pemfkScyGN/SDTVbFXx7H0yxb7KkwsZ9U68m7FLgBjFgngfcJwd2PxW66bu2/ZLi3fGKeCNqLkf/RlSKAyZjpMSFqM5YGB1M7qIg0kV0oWaC0OfRQ4MUnGJaIU3iR7CsHFxguPOSZ0rb3RV2X2aLqReBtdVaTUZsSnfTUrnPtohdlJLMnwPFS0kXRi1VFAhB8IZxcYdI7', 'base64'),
    Buffer.from('TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFufXY5FIZqFU48jcDjwwnEMZBeyimgJfOSOiUQKqw+9Ls9xriu36jBeSgZVRPs81Y7gMa1udhxkJisCv/nDANdJlyYxV9tAblGTtJodV2Z60zPvUHZ+5XnYvsxAgkML2fOVyOt9sr6vTiWg0uN79WnTIdFjqDTq95qSn1XAF8Vv1aobYRnT0uqjpkirjVJHdVT1wG1m4K4QRsNGWrKtGRkMjxUvU3GnILGK9KL9RNztXz0Pw56LORLY5pLCQLlhncBxBbM+4T7hmJkiWlNIyzEmzPFP/peRUoZVejZwP/CT7gD2yhfgv0RdQefB7EzdKUlrcgwBeImZxX2At6zOa8wWZzIp3cNmcIM/xwq9neuZOcbbEdcDwGVe7rJzPJ5jV0meeo1xH3aaIEzLLnxpMFvfLD1SfNUptuBxg26GrU/Z5SGGU2duNuKbKK5/wzCnbWTakoAbDNXJ3xJeNi6l+vgYTkFwgvmHg9CE9Vu30O+66p8xXgUqR5sc40fYaYK8uWn2uKSPqTW8AM39cPyW6RmdGFvrFWd0KlyBxWpcihYeMOBsLWgJHslMsYhDQIE4gAM/BqriSQiIVCssUvz/awYu//0On1MOZmGMakWWL5NqQ3Ht1C6hpsFP4W1/hKQK68P/RHDQMDJAYoz0o99MzZFdslzBOlK/8L3JZma08cyu+59VKulpAIi1xye/kbA6K7tQCBVBk0QK/wdRB98Gm4bkXLhdq9GiRwIuCKxwBFnobQ0tggbJnIvain7uD6tRoiHaQ8tGjTZq4BMcwaXikWZk/NlGwYqbyZJu0iJtZp+GmmvhuzYze0kJzLcVO0lgxEqiuHBT2j/AsNXohZBTWXjULV6ZGW5dma1Pd/IGPUpy4Zo9jy1IiTyC8nPMb8P188nLnpX8Kwz6OCqs0wT2GKNUClY7AA4MgjkhTlO8UevtppivmKEW3RCdtPOriqRaFSO8TKZXNqQF8nPdX75pEwJZtx73ljruTtY0zcDUGuo07PJ3QcHtEZuSOxINMbjMhPp8lkNJxdn2tuYVjzMEhSKNXaHwLCM0ZZotxKGaT4DyxcSc6j/zMahn9ftCtQJX1lLWG1qqD2J846TSPVrhgBjh7SShh9FOdn4CA==', 'base64')
]

// Firma V1.0 (para richMenu / rich submessages sin HTML)
const VERIFICATION_SIG_V1 = Buffer.from(
    'TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0Yc9Clc0yiwDPrQ==',
    'base64'
)
const VERIFICATION_CERTS_V1 = [
    Buffer.from('TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGHqGzoJAbfrR1ugAHYWHZ2DhU+YDxrpwvwqWYWQ7q7hGd+62x5txTe3Q5G7a6qMotVPeA0QBNee7PpQWQg1584nKJ8LrR+bq6cmyuiZTdoa5nSQ3XmVvKZ/LtMn51xNVOrILRCALdwxJhrWSsMNS0rtTSffitB697FYsh6qpKe7ew5+WO54oMo8QHHVUVoZoVlsxyCr/EgR4ODCETDFQT+mr0Mv8NhG6jq1ZsxTNgDpPOXGYml7gwda4+hvD+8DgXvocq/6Qhgin9rH5AoAHkLiCuGmMP30JCpphF8sJ/gxMIhyksIirBbnu5BZmV+A8aKODdUfM2iCiP4qJ9d96IxWVow4fh6KjhqkzwVLm7YCKyiVtraXdufAIbi9r/l2zVAZeQ9MZQFC2XCVMHNa+p9y2ckuWsg4NlwvY87MPWrXyOQ19Vn3TSPtOnATth6THHgO6oK3sX5K2N3Pq5oAorpfuDsnqMXYnhaPGN/Wu+/uTnIa90+udkHNNQ874ibwldAq+c/dYILmMtPCruRVqQsTbvRyUDJtQMpw3JqpfFlxPfoV08CLXR0ay73W12eG6czirMty27igoAtdmMaMRXWkSHzcUn2yU7RYmQ9lUZo0E45cmkLppNduq8GzGBIc5OLt0A21aTE9D+HdxQVkK15aJ8T/OdDMVUuMdXsEQgKLQsTye/aRx/j4pQGU3z3cvzyRkdYd6XnYEIx+F24u1otgicirbsm1HvZNhYyJfuDsspW/E91PI2fLWQHz5OhZrJqgFnNcmY9Up9uFfp1udfk83S6kJqCtY3dDqJDoMaQy01mrX+9itaLN4H8FXOOYqzLaHdmIOAui6ObP', 'base64'),
    Buffer.from('TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFufXY5FIZqFU48jcDjwwnEMZBeyimgJfOSOiUQKqw+9Ls9xriu36jBeSgZVRPs81Y7gMa1udhxkJisCv/nDANdJlyYxV9tAblGTtJodV2Z60zPvUHZ+5XnYvsxAgkML2fOVyOt9sr6vTiWg0uN79WnTIdFjqDTq95qSn1XAF8Vv1aobYRnT0uqjpkirjVJHdVT1wG1m4K4QRsNGWrKtGRkMjxUvU3GnILGK9KL9RNztXz0Pw56LORLY5pLCQLlhncBxBbM+4T7hmJkiWlNIyzEmzPFP/peRUoZVejZwP/CT7gD2yhfgv0RdQefB7EzdKUlrcgwBeImZxX2At6zOa8wWZzIp3cNmcIM/xwq9neuZOcbbEdcDwGVe7rJzPJ5jV0meeo1xH3aaIEzLLnxpMFvfLD1SfNUptuBxg26GrU/Z5SGGU2duNuKbKK5/wzCnbWTakoAbDNXJ3xJeNi6l+vgYTkFwgvmHg9CE9Vu30O+66p8xXgUqR5sc40fYaYK8uWn2uKSPqTW8AM39cPyW6RmdGFvrFWd0KlyBxWpcihYeMOBsLWgJHslMsYhDQIE4gAM/BqriSQiIVCssUvz/awYu//0On1MOZmGMakWWL5NqQ3Ht1C6hpsFP4W1/hKQK68P/RHDQMDJAYoz0o99MzZFdslzBOlK/8L3JZma08cyu+59VKulpAIi1xye/kbA6K7tQCBVBk0QK/wdRB98Gm4bkXLhdq9GiRwIuCKxwBFnobQ0tggbJnIvain7uD6tRoiHaQ8tGjTZq4BMcwaXikWZk/NlGwYqbyZJu0iJtZp+GmmvhuzYze0kJzLcVO0lgxEqiuHBT2j/AsNXohZBTWXjULV6ZGW5dma1Pd/IGPUpy4Zo9jy1IiTyC8nPMb8P188nLnpX8Kwz6OCqs0wT2GKNUClY7AA4MgjkhTlO8UevtppivmKEW3RCdtPOriqRaFSO8TKZXNqQF8nPdX75pEwJZtx73ljruTtY0zcDUGuo07PJ3QcHtEZuSOxINMbjMhPp8lkNJxdn2tuYVjzMEhSKNXaHwLCM0ZZotxKGaT4DyxcSc6j/zMahn9ftCtQJX1lLWG1qqD2J846TSPVrhgBjh7SShh9FOdn4CA==', 'base64')
]

// ══════════════════════════════════════════════════════════════════════════════
// UTILIDADES INTERNAS
// ══════════════════════════════════════════════════════════════════════════════

function makeUUID() {
    return [8, 4, 4, 4, 12].map(n =>
        Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    ).join('-')
}

function makeToolCallId() {
    return randomBytes(8).toString('hex')
}

/**
 * Logger silencioso compatible con pino (tiene .child()).
 * Baileys internamente llama logger.child() en generateWAMessage.
 */
const silentLogger = {
    debug: () => {}, info: () => {}, warn: () => {}, error: () => {},
    trace: () => {}, fatal: () => {}, level: 'silent',
    child: () => silentLogger
}

/**
 * Construye el Buffer de unifiedResponse para contenido HTML interactivo (GenAIaeacdsnwHtmlPrimitive).
 * Usa la arquitectura de embedded_screens + FOAIDNixelButtonSheets para renderizado directo en WebView de WhatsApp.
 * @param {string} htmlPayload - Código HTML crudo
 * @param {string} [footerText] - Título de la pestaña en el bottom sheet
 * @param {string} [buttonTitle] - Título del botón de acción en la burbuja de chat
 * @returns {Buffer}
 */
function buildHtmlUnifiedData(htmlPayload, footerText, buttonTitle = 'CLICK AQUÍ PARA ABRIR') {
    const id = makeUUID();
    return Buffer.from(JSON.stringify({
        response_id: id,
        sections: [
            {
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIBotProgressStatusPrimitive',
                        title: buttonTitle || 'CLICK AQUÍ PARA ABRIR',
                        is_in_progress: true
                    }
                }
            }
        ],
        embedded_screens: [
            {
                title: 'Preview',
                content: [
                    {
                        __typename: 'FOAIDNixelButtonSheets',
                        tabs: [
                            {
                                id: `tab_${Date.now()}`,
                                tab_header: footerText || 'Vista Interactiva',
                                sections: [
                                    {
                                        __typename: 'GenAIUnifiedResponseSection',
                                        view_model: {
                                            __typename: 'GenAISingleLayoutViewModel',
                                            primitive: {
                                                __typename: 'GenAIaeacdsnwHtmlPrimitive',
                                                payload: htmlPayload,
                                                url: 'https://whatsapp.com',
                                                trusted_sources: ['example.com']
                                            }
                                        }
                                    }
                                ],
                                step_entries: []
                            }
                        ]
                    }
                ]
            }
        ]
    }));
}

/**
 * Construye el Buffer de unifiedResponse para richMenu (botones quick-reply + carrusel).
 * @param {object} opts - Opciones del menú
 * @returns {Buffer}
 */
function buildRichMenuUnifiedData(opts = {}) {
    const { header, body, footer } = opts
    const sections = []

    // Sección de texto del body (título del menú)
    if (body?.title) {
        sections.push({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAITextPrimitive',
                    text: body.title
                }
            }
        })
    }

    // Modo Carrusel
    if (body?.carousel && Array.isArray(body?.cards)) {
        for (const card of body.cards) {
            const cardButtons = (card.buttons || []).map((btn, i) => ({
                title: typeof btn === 'string' ? btn : btn.title || `Opción ${i + 1}`,
                tool_call_id: makeToolCallId(),
                ...(card.toast ? { toast: card.toast } : {})
            }))

            sections.push({
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIToolCallButtonsPrimitive',
                        title: card.title || '',
                        buttons: cardButtons
                    }
                }
            })
        }
    }
    // Modo Botones normales
    else if (Array.isArray(body?.buttons)) {
        const buttons = body.buttons.map((btn, i) => ({
            title: typeof btn === 'string' ? btn : btn.title || `Opción ${i + 1}`,
            tool_call_id: makeToolCallId(),
            ...(body.toast ? { toast: body.toast } : {})
        }))

        sections.push({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAIToolCallButtonsPrimitive',
                    title: '',
                    buttons
                }
            }
        })
    }

    // Footer con URL
    if (footer?.text && footer?.url) {
        sections.push({
            view_model: {
                __typename: 'GenAISingleLayoutViewModel',
                primitive: {
                    __typename: 'GenAILinkPrimitive',
                    text: footer.text,
                    url: footer.url
                }
            }
        })
    } else if (footer?.text) {
        sections.push({
            view_model: {
                primitive: {
                    text: footer.text,
                    __typename: 'GenAIMetadataTextPrimitive'
                },
                __typename: 'GenAISingleLayoutViewModel'
            }
        })
    }

    return Buffer.from(JSON.stringify({ response_id: makeUUID(), sections }))
}

/**
 * Envuelve un innerMessage en la estructura completa de botForwardedMessage
 * con verificación y metadatos.
 * @param {object} proto - El objeto proto de Baileys
 * @param {object} innerMessage - El mensaje interno (richResponseMessage)
 * @param {object} m - El mensaje original (para contextInfo de quoted)
 * @param {string} disclaimer - Texto de disclaimer
 * @param {Buffer} sig - Firma de verificación
 * @param {Buffer[]} certs - Certificados de verificación
 * @returns {object} El mensaje completo listo para relayMessage
 */
function wrapInBotForwarded(proto, innerMessage, m, disclaimer, sig, certs) {
    return proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: disclaimer,
                botResponseId: makeUUID(),
                capabilityMetadata: {
                    capabilities: new Array(50).fill(0)
                },
                richResponseSourcesMetadata: {
                    sources: [
                        {
                            provider: 0,
                            sourceQuery: '',
                            citationNumber: 1,
                            sourceTitle: disclaimer || 'Meta AI'
                        }
                    ]
                },
                botGroupMetadata: {
                    participantsMetadata: [
                        {
                            botFbid: '867051314767696'
                        }
                    ]
                },
                botRenderingConfigMetadata: {
                    bloksVersioningId: 'b2283ed77b26a6c0456f43d90a7d192ee508374aa31695e4774216ea5bb0700a85f4b064167acdc3275b48d195da42ba2f458fd15fc8445e69c2a874c2834406',
                    pixelDensity: 1.7000000476837158
                },
                verificationMetadata: {
                    proofs: [{
                        version: 1,
                        useCase: 1, // WA_BOT_MSG
                        signature: sig,
                        certificateChain: certs
                    }]
                }
            }
        },
        botForwardedMessage: {
            message: innerMessage,
            contextInfo: {
                participant: m?.key?.participant || m?.key?.remoteJid || '',
                stanzaId: m?.key?.id || '',
                quotedMessage: m?.message || {}
            }
        }
    })
}

/**
 * Construye el innerMessage (richResponseMessage) con la unifiedResponse.
 * @param {object} proto - El objeto proto de Baileys
 * @param {Buffer} unifiedBuf - Buffer de la unifiedResponse
 * @param {object} m - El mensaje original (para contextInfo)
 * @returns {object}
 */
function buildRichResponseInner(proto, unifiedBuf, m) {
    return proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1, // AI_RICH_RESPONSE_TYPE_STANDARD
            unifiedResponse: { data: unifiedBuf },
            contextInfo: {
                stanzaId: m?.key?.id || '',
                participant: m?.key?.participant || m?.key?.remoteJid || '',
                quotedMessage: m?.message || {},
                forwardingScore: 1,
                isForwarded: true,
                forwardedAiBotMessageInfo: { botJid: BOT_JID },
                forwardOrigin: 4, // META_AI
                quotedType: 0     // EXPLICIT
            }
        }
    })
}


// ══════════════════════════════════════════════════════════════════════════════
// FASE 1: richMenu y sendHtml
// ══════════════════════════════════════════════════════════════════════════════

/**
 * conn.sendHtml(jid, html, options?) — Renderiza HTML nativo en WhatsApp.
 * 
 * Reemplaza la necesidad de construir manualmente el protobuf de
 * botForwardedMessage → richResponseMessage → FOAHtmlPrimitiveDemoDONOTUSE.
 * 
 * @param {object} conn - Socket de Baileys
 * @param {object} proto - Objeto proto
 * @param {string} jid - JID del chat destino
 * @param {string} html - Código HTML crudo
 * @param {object} [opts={}] - Opciones
 * @param {string} [opts.footer] - Texto del footer
 * @param {string} [opts.disclaimer] - Texto de disclaimer (default: 'IkaiBot')
 * @param {object} [opts.quoted] - Mensaje a citar (m)
 */
async function _sendHtml(conn, proto, jid, html, opts = {}) {
    const {
        footer = '',
        disclaimer = global.botname || 'IkaiBot By Liu',
        buttonText = 'CLICK AQUÍ PARA ABRIR',
        quoted = null
    } = opts

    const m = quoted || { key: { remoteJid: jid }, message: {} }
    const unifiedBuf = buildHtmlUnifiedData(html, footer, buttonText)
    const innerMessage = buildRichResponseInner(proto, unifiedBuf, m)
    const fullMessage = wrapInBotForwarded(
        proto, innerMessage, m, disclaimer,
        VERIFICATION_SIG_V47, VERIFICATION_CERTS_V47
    )

    await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}

/**
 * conn.richMenu(jid, options) — Menú rico con botones quick-reply, carrusel y URLs.
 * 
 * Usa la UI premium de Meta AI (botForwardedMessage + richResponseMessage)
 * para renderizar botones con bordes redondeados, toasts y links.
 * 
 * @param {object} conn - Socket de Baileys
 * @param {object} proto - Objeto proto
 * @param {string} jid - JID del chat destino
 * @param {object} opts - Opciones del menú
 * @param {object} [opts.header] - Header con título e imagen
 * @param {string} [opts.header.title] - Título del header
 * @param {object} [opts.header.image] - Imagen del header {url, inline?}
 * @param {object} opts.body - Cuerpo del menú
 * @param {string} [opts.body.title] - Título del body
 * @param {string[]} [opts.body.buttons] - Botones quick-reply (textos)
 * @param {string} [opts.body.toast] - Texto toast al pulsar botón
 * @param {boolean} [opts.body.carousel] - Activar modo carrusel
 * @param {object[]} [opts.body.cards] - Tarjetas del carrusel [{title, buttons, toast}]
 * @param {object} [opts.footer] - Footer {text, url?}
 * @param {string} [opts.disclaimer] - Texto disclaimer (default: 'IkaiBot')
 * @param {object} [opts.quoted] - Mensaje a citar (m)
 */
async function _richMenu(conn, proto, jid, opts = {}) {
    const {
        disclaimer = global.botname || 'IkaiBot By Liu',
        quoted = null
    } = opts

    const m = quoted || { key: { remoteJid: jid }, message: {} }
    const unifiedBuf = buildRichMenuUnifiedData(opts)
    const innerMessage = buildRichResponseInner(proto, unifiedBuf, m)
    const fullMessage = wrapInBotForwarded(
        proto, innerMessage, m, disclaimer,
        VERIFICATION_SIG_V1, VERIFICATION_CERTS_V1
    )

    await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}


// ══════════════════════════════════════════════════════════════════════════════
// FASE 2: Wrappers de envío selectivo
// ══════════════════════════════════════════════════════════════════════════════

/**
 * conn.sendToRecipientOnly(jid, content, options?) — Envía solo al destinatario.
 * El mensaje NO aparece en tus dispositivos propios.
 * Usa la opción participant de relayMessage (ya soportada en rc14).
 */
async function _sendToRecipientOnly(conn, baileys, jid, content, opts = {}) {
    const { generateWAMessage, jidNormalizedUser } = baileys
    const userJid = conn.user?.id
    const msg = await generateWAMessage(jid, content, {
        logger: silentLogger,
        userJid,
        upload: conn.waUploadToServer,
        ...opts
    })
    await conn.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        participant: { jid: jidNormalizedUser(jid) },
        ...opts.relayOptions
    })
    return msg
}

/**
 * conn.sendToMainDevice(jid, content, options?) — Envía solo al dispositivo principal (device 0).
 * Emula la opción isSecret del fork vanSnowi.
 */
async function _sendToMainDevice(conn, baileys, jid, content, opts = {}) {
    const { generateWAMessage, jidDecode, jidEncode } = baileys
    const userJid = conn.user?.id
    const decoded = jidDecode(jid)
    const mainJid = jidEncode(decoded.user, decoded.server, 0)
    const msg = await generateWAMessage(jid, content, {
        logger: silentLogger,
        userJid,
        upload: conn.waUploadToServer,
        ...opts
    })
    await conn.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        participant: { jid: mainJid },
        ...opts.relayOptions
    })
    return msg
}

/**
 * conn.sendToMyDevices(jid, content, options?) — Envía solo a tus propios dispositivos.
 * Emula la opción me del fork vanSnowi. El destinatario NO recibe nada.
 */
async function _sendToMyDevices(conn, baileys, jid, content, opts = {}) {
    const { generateWAMessage, jidNormalizedUser } = baileys
    const userJid = conn.user?.id
    const meJid = jidNormalizedUser(userJid)
    const msg = await generateWAMessage(jid, content, {
        logger: silentLogger,
        userJid,
        upload: conn.waUploadToServer,
        ...opts
    })
    await conn.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        participant: { jid: meJid },
        additionalAttributes: { device_fanout: 'false' },
        ...opts.relayOptions
    })
    return msg
}


// ══════════════════════════════════════════════════════════════════════════════
// BIND — Conecta todos los métodos al socket
// ══════════════════════════════════════════════════════════════════════════════

/**
 * Agrega las features de vanSnowi al socket de Baileys.
 * Llamar después de crear el socket con makeWASocket().
 * 
 * @param {object} conn - Socket de Baileys
 * @param {object} proto - Objeto proto de Baileys
 * @param {object} baileys - Módulo Baileys completo (BaileysModule)
 */
export function bindVansnoFeatures(conn, proto, baileys) {
    // ── Fase 1: richMenu y sendHtml ──────────────────────────────────────
    
    /**
     * Renderiza HTML nativo en WhatsApp usando FOAHtmlPrimitive.
     * @param {string} jid - JID del chat
     * @param {string} html - Código HTML crudo
     * @param {object} [opts] - {footer?, disclaimer?, quoted?}
     */
    conn.sendHtml = function (jid, html, opts = {}) {
        return _sendHtml(this, proto, jid, html, opts)
    }

    /**
     * Menú rico con botones quick-reply, carrusel y URLs (UI Meta AI).
     * @param {string} jid - JID del chat
     * @param {object} opts - {header?, body, footer?, disclaimer?, quoted?}
     */
    conn.richMenu = function (jid, opts = {}) {
        return _richMenu(this, proto, jid, opts)
    }

    /**
     * Envía Markdown enriquecido (títulos, negritas, tablas, código) y fórmulas LaTeX
     * renderizadas nativamente estilo Meta AI (`botForwardedMessage -> richResponseMessage`).
     * @param {string} jid - JID del chat
     * @param {string} markdownText - Contenido Markdown / LaTeX
     * @param {object} [opts] - { quoted?, disclaimer?, mentions?, fallbackEditKey? }
     */
    conn.sendRichMarkdown = async function (jid, markdownText, opts = {}) {
        const { sendRichMarkdown } = await import('./rich-markdown.js')
        return sendRichMarkdown(this, jid, markdownText, opts)
    }

    conn.sendMarkdown = conn.sendRichMarkdown

    // ── Fase 2: Wrappers de envío selectivo ──────────────────────────────

    /**
     * Envía solo al destinatario. No aparece en tus dispositivos.
     * @param {string} jid - JID del destinatario
     * @param {object} content - Contenido del mensaje
     * @param {object} [opts] - Opciones de generateWAMessage
     */
    conn.sendToRecipientOnly = function (jid, content, opts = {}) {
        return _sendToRecipientOnly(this, baileys, jid, content, opts)
    }

    /**
     * Envía solo al dispositivo principal del destinatario (device 0).
     * @param {string} jid - JID del destinatario
     * @param {object} content - Contenido del mensaje
     * @param {object} [opts] - Opciones de generateWAMessage
     */
    conn.sendToMainDevice = function (jid, content, opts = {}) {
        return _sendToMainDevice(this, baileys, jid, content, opts)
    }

    /**
     * Envía solo a tus propios dispositivos. El destinatario NO recibe nada.
     * @param {string} jid - JID del chat (para contexto)
     * @param {object} content - Contenido del mensaje
     * @param {object} [opts] - Opciones de generateWAMessage
     */
    conn.sendToMyDevices = function (jid, content, opts = {}) {
        return _sendToMyDevices(this, baileys, jid, content, opts)
    }

    // ── Temas y fondos de chat (CHAT_THEME_SETTING) ──────────────────────
    patchBaileysForChatTheme(proto)

    conn.setTheme = function (jid, opts = {}) {
        return setChatTheme(this, jid, opts)
    }

    conn.setChatTheme = function (jid, themeOrOpts = {}, extraOpts = {}) {
        const opts = typeof themeOrOpts === 'string'
            ? { ...extraOpts, color: themeOrOpts }
            : { ...(themeOrOpts || {}), ...extraOpts }
        return setChatTheme(this, jid, opts)
    }

    conn.clearChatTheme = function (jid) {
        return setChatTheme(this, jid, { clear: true })
    }

    // ── Mensajes con spoiler y audioFooter en tarjetas interactivas ──────
    bindSpoilerInteractiveFeatures(conn, proto, baileys)

    // Log silenciado — aparecía por cada subbot que se conectaba
}

// Exportar constantes para que plugins puedan reusar si necesitan
export {
    BOT_JID,
    VERIFICATION_SIG_V47,
    VERIFICATION_CERTS_V47,
    VERIFICATION_SIG_V1,
    VERIFICATION_CERTS_V1,
    makeUUID,
    buildHtmlUnifiedData,
    buildRichMenuUnifiedData,
    wrapInBotForwarded,
    buildRichResponseInner,
    setChatTheme,
    CHAT_THEME_IDS
}
