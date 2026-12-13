// ═══════════════════════════════════════════════════════════════
// 🤖 RICHTEST ⭔ Explorador completo de AIRichResponseMessage
//
//  Usa botForwardedMessage + richResponseMessage para renderizar
//  contenido rico con el motor de Meta AI en WhatsApp.
//
//  ⚠️ HTML NO ES SOPORTADO ⭔ messageText acepta solo texto
//     plano con formato WhatsApp Markdown. Las etiquetas HTML
//     se muestran como caracteres literales.
//
//  COMANDOS:
//  .rt1  → Demo texto enriquecido
//  .rt2  → Demo tablas
//  .rt3  → Demo código multi-lenguaje
//  .rt5  → Demo mixto (texto + tabla + código)
//  .rt7  → Showcase completo (tipos funcionales)
//  .rt8  → Demo tabla dinámica con info del bot
//  .rt9  → Rich + botMetadata + verification (verificado)
//  .rt10  → Bienvenida IKAIBOT (español, verificado)
//  .rt11  → Guía de formatos Markdown (español, verificado)
//  .rt12  → Estado del sistema en tiempo real (español, verificado)
//  .rt13  → SHOWCASE completo (español, verificado)
//  .rt14  → 🧪 TEST HTML: demuestra que HTML NO se renderiza
//  .rt16  → 🎯 Test ContentItems / Carousel (tipo 9)
//  .rt18  → 🎞️ Test Dynamic / GIF (tipo 6)
//  .rt19  → 🖼️ Test InlineImage (tipo 3)
// ═══════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'
import fetch from 'node-fetch'

const _B    = await import('baileys')
const _Bail = _B.default ? { ..._B, ..._B.default } : { ..._B }
const prepareWAMessageMedia = _Bail.prepareWAMessageMedia ?? (async () => ({}))

// ═══════════════════════════════════════════════════════════════
// 📐 ENUMS (extraídos del proto para referencia rápida)
// ═══════════════════════════════════════════════════════════════

const SUB = {
    GRID_IMAGE:    1, // AI_RICH_RESPONSE_GRID_IMAGE
    TEXT:          2, // AI_RICH_RESPONSE_TEXT
    INLINE_IMAGE:  3, // AI_RICH_RESPONSE_INLINE_IMAGE
    TABLE:         4, // AI_RICH_RESPONSE_TABLE
    CODE:          5, // AI_RICH_RESPONSE_CODE
    DYNAMIC:       6, // AI_RICH_RESPONSE_DYNAMIC
    MAP:           7, // AI_RICH_RESPONSE_MAP
    LATEX:         8, // AI_RICH_RESPONSE_LATEX
    CONTENT_ITEMS: 9, // AI_RICH_RESPONSE_CONTENT_ITEMS
}

const HL = {
    DEFAULT: 0,       // texto normal
    KEYWORD: 1,       // const, let, if, return...
    METHOD:  2,       // nombres de funciones
    STRING:  3,       // "strings"
    NUMBER:  4,       // 42, 3.14...
    COMMENT: 5        // // comentarios
}

// ═══════════════════════════════════════════════════════════════
// 📐 SENDER VERIFICADO: Rich Response con botMetadata completo
//    Reutilizable para rt9, rt10, rt11, rt12...
//    Genera unifiedResponse dinámicamente desde los textos
// ═══════════════════════════════════════════════════════════════

// Firma y certificados estáticos (estructura de verificación)
const VERIFICATION_SIG = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0Yc9Clc0yiwDPrQ==", 'base64')
const VERIFICATION_CERTS = [
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGHqGzoJAbfrR1ugAHYWHZ2DhU+YDxrpwvwqWYWQ7q7hGd+62x5txTe3Q5G7a6qMotVPeA0QBNee7PpQWQg1584nKJ8LrR+bq6cmyuiZTdoa5nSQ3XmVvKZ/LtMn51xNVOrILRCALdwxJhrWSsMNS0rtTSffitB697FYsh6qpKe7ew5+WO54oMo8QHHVUVoZoVlsxyCr/EgR4ODCETDFQT+mr0Mv8NhG6jq1ZsxTNgDpPOXGYml7gwda4+hvD+8DgXvocq/6Qhgin9rH5AoAHkLiCuGmMP30JCpphF8sJ/gxMIhyksIirBbnu5BZmV+A8aKODdUfM2iCiP4qJ9d96IxWVow4fh6KjhqkzwVLm7YCKyiVtraXdufAIbi9r/l2zVAZeQ9MZQFC2XCVMHNa+p9y2ckuWsg4NlwvY87MPWrXyOQ19Vn3TSPtOnATth6THHgO6oK3sX5K2N3Pq5oAorpfuDsnqMXYnhaPGN/Wu+/uTnIa90+udkHNNQ874ibwldAq+c/dYILmMtPCruRVqQsTbvRyUDJtQMpw3JqpfFlxPfoV08CLXR0ay73W12eG6czirMty27igoAtdmMaMRXWkSHzcUn2yU7RYmQ9lUZo0E45cmkLppNduq8GzGBIc5OLt0A21aTE9D+HdxQVkK15aJ8T/OdDMVUuMdXsEQgKLQsTye/aRx/j4pQGU3z3cvzyRkdYd6XnYEIx+F24u1otgicirbsm1HvZNhYyJfuDsspW/E91PI2fLWQHz5OhZrJqgFnNcmY9Up9uFfp1udfk83S6kJqCtY3dDqJDoMaQy01mrX+9itaLN4H8FXOOYqzLaHdmIOAui6ObP", 'base64'),
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFufXY5FIZqFU48jcDjwwnEMZBeyimgJfOSOiUQKqw+9Ls9xriu36jBeSgZVRPs81Y7gMa1udhxkJisCv/nDANdJlyYxV9tAblGTtJodV2Z60zPvUHZ+5XnYvsxAgkML2fOVyOt9sr6vTiWg0uN79WnTIdFjqDTq95qSn1XAF8Vv1aobYRnT0uqjpkirjVJHdVT1wG1m4K4QRsNGWrKtGRkMjxUvU3GnILGK9KL9RNztXz0Pw56LORLY5pLCQLlhncBxBbM+4T7hmJkiWlNIyzEmzPFP/peRUoZVejZwP/CT7gD2yhfgv0RdQefB7EzdKUlrcgwBeImZxX2At6zOa8wWZzIp3cNmcIM/xwq9neuZOcbbEdcDwGVe7rJzPJ5jV0meeo1xH3aaIEzLLnxpMFvfLD1SfNUptuBxg26GrU/Z5SGGU2duNuKbKK5/wzCnbWTakoAbDNXJ3xJeNi6l+vgYTkFwgvmHg9CE9Vu30O+66p8xXgUqR5sc40fYaYK8uWn2uKSPqTW8AM39cPyW6RmdGFvrFWd0KlyBxWpcihYeMOBsLWgJHslMsYhDQIE4gAM/BqriSQiIVCssUvz/awYu//0On1MOZmGMakWWL5NqQ3Ht1C6hpsFP4W1/hKQK68P/RHDQMDJAYoz0o99MzZFdslzBOlK/8L3JZma08cyu+59VKulpAIi1xye/kbA6K7tQCBVBk0QK/wdRB98Gm4bkXLhdq9GiRwIuCKxwBFnobQ0tggbJnIvain7uD6tRoiHaQ8tGjTZq4BMcwaXikWZk/NlGwYqbyZJu0iJtZp+GmmvhuzYze0kJzLcVO0lgxEqiuHBT2j/AsNXohZBTWXjULV6ZGW5dma1Pd/IGPUpy4Zo9jy1IiTyC8nPMb8P188nLnpX8Kwz6OCqs0wT2GKNUClY7AA4MgjkhTlO8UevtppivmKEW3RCdtPOriqRaFSO8TKZXNqQF8nPdX75pEwJZtx73ljruTtY0zcDUGuo07PJ3QcHtEZuSOxINMbjMhPp8lkNJxdn2tuYVjzMEhSKNXaHwLCM0ZZotxKGaT4DyxcSc6j/zMahn9ftCtQJX1lLWG1qqD2J846TSPVrhgBjh7SShh9FOdn4CA==", 'base64')
]

// Firma y certificados V4.7-beta4 (estructura de verificación para FOAHtmlPrimitive)
const VERIFICATION_SIG_V47 = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YYWpmg==", 'base64')
const VERIFICATION_CERTS_V47 = [
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFN/pR5ai/7cEmAXF6S6ox8yj1uUNuxOimHQmwNiYpx5ddvf6uSpbCef5v3UrroH/H+4Erynk0ZHB6mEdWa3jqnWYGxvwPRv62CX+7ONv6PvhZ7/M597sY8c+myldk4kytqR0PcZUBBz0DwxiEjKHK4C6NaHTiA4VsgiA8QtkCZiTF12HE+jIP1arA7aeCZRkqC7Sj6f2WLdtlklL+wqVcGQuLTzlyWCwWWkMFEGe8ctP5yJyK7zTQwHeVLoH3gLy/J50Z7nbImSOkRUGAXlRhGH191+zJkHixqbU68hnOKPleS+kqDqr1Qe2OTSjSTZF08ryjW4paxMYj7n2YcpcFbE4VOuneOqXsqpY7uLe+uuKRhQy2EEUQbmq3DABvoprkQE1xvpdoblx/xJB/33KGG6MxWzW4jWVFXp6mSy/QMVvhePzeISaoy0aj17TVvWhmKlcuIYveWqoIrqkRu0RwPEb0DS+rjgdviBOJDnD/17kz+ZTk14wnu6W1PcEeR/7uZ2DJhQpfeMnhmlSSrLHUbtQB8/3L/TY5HosLV9gRDdKG6PQYrvJ74cScJkqbdkjQIvu8ZZj8x0SPzZa/gXFQwcKJ8w7cHwQmyoo8pbgo0DkyDWOYFi6JZEEy0BM8pemfkScyGN/SDTVbFXx7H0yxb7KkwsZ9U68m7FLgBjFgngfcJwd2PxW66bu2/ZLi3fGKeCNqLkf/RlSKAyZjpMSFqM5YGB1M7qIg0kV0oWaC0OfRQ4MUnGJaIU3iR7CsHFxguPOSZ0rb3RV2X2aLqReBtdVaTUZsSnfTUrnPtohdlJLMnwPFS0kXRi1VFAhB8IZxcYdI7", 'base64'),
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGGmbxUUtHjf2ZtTYDKVhgvZDASidlcno8lmrWCAGd9s72cPkdwfUN6ngvQ0n4stAaSSw9/H0d12w3b3dioqmYYVB9fxtwOSWQ3I0HEwXc0nsmpo4jALXq0/XM/YqxdbSiQNd1XqVJ2X9RwUwCycLkKlWRx5O9QDYvtYqloDB1cRqWqbHTnhPH6hX01ix41BZ9f1hFdgQHTHfn6T+uJA7+SvjAFs2DqdgDzirCVil+X3x9/PJlfpWTPTywqDH6JRRtwdITuVXj7Iz1dcMe5jogkGsNqKKSk5eRObZpBFS3zCKlsM23Tf1mRpQMt5oeKL4UXYUfcEU5c0eYuBovsNWfyFx0RDobVvFDub36NsNArHyaMQo99sSU/GhXLKHjnVtFSr8GmNMPGt3ZOz6nK4EOH8BzqJ4v4muJtx3AZKqkZFmXUgxu7CUQiJPGHh813b65yWsfWvImUSpNbnk1xAaGvv7GmroEIQmyAfBN2qBHavpytJXECuQ/huSBgzV01CVABBrbHD8aLzmvXEPF5LDgs9TAuRDy+CfPxhBX44H2Fi1rzRIcREtxZHMC2tzYt9WV5og9S6MfIE1iWt3uYtsJbsJJFtf1cX49fyDYhMWv2yPrLLWD9bLxO4Rdcj0wZfbNr4tpzQvrjVk5db1oi5mdw1iLFvRCJhNNA9657DiQi7HJzWFnvPkiQFdoFDzrOHu1+PF6BCY+ea5k2jRnzUvV2ZpQ44PIILAAYdLo4u6VKdh/9alQtbcal6lGW+eLvD5Z1nEaF7f0NtbT+ULIXBb7aoXiCGDgKorPsJRE+LeaBJ//UnV0TXADOaxeEcMndZF0GjfkzZsXXgHNXXetGsUwVteBljCsum0SMZZdhTm0xj9SbK2uxOB93AmZMLY9N3bs8Q2istedqinvEqgLYAztaQslMKVuNKC62PKtwL4sAOg/+gJaVPytuCMqSwJ0psCbgxuoYZ9IZIU3efjXTINNcP+2ZMkBBxLRsMX9bZP0BBhUrvQS7EvoM20l5PPsGTfm4shkVGYU+IWIAOwKW0T/eFW8ePeUvZdNorQCwcQbvJLT0hrQEIBferxe1hL9fnlA7M4tA+V0X1imkFhhCOvkkhbCiDDA==", 'base64')
]

function makeUUID() {
    return [8,4,4,4,12].map(n =>
        Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    ).join('-')
}

/**
 * Genera el unifiedResponse.data a partir de los textos de los submessages
 * Replica la estructura GenAI de Meta AI
 */
function buildUnifiedData(texts) {
    const sections = texts.map(t => ({
        view_model: {
            primitive: {
                text: t,
                __typename: "GenAIMarkdownTextUXPrimitive"
            },
            __typename: "GenAISingleLayoutViewModel"
        }
    }))
    const obj = { response_id: makeUUID(), sections }
    return Buffer.from(JSON.stringify(obj))
}

/**
 * Genera el unifiedResponse.data para HTML interactivo (FOAHtmlPrimitive)
 * Usa FOAHtmlPrimitiveDemoDONOTUSE + GenAIMetadataTextPrimitive
 * @param {string} htmlPayload - Código HTML/CSS/JS completo
 * @param {string} footerText - Texto del footer informativo
 */
function buildHtmlUnifiedData(htmlPayload, footerText) {
    const sections = [
        {
            view_model: {
                __typename: "GenAISingleLayoutViewModel",
                primitive: {
                    __typename: "FOAHtmlPrimitiveDemoDONOTUSE",
                    trusted_sources: [],
                    payload: htmlPayload
                }
            }
        }
    ]
    if (footerText) {
        sections.push({
            view_model: {
                primitive: {
                    text: footerText,
                    __typename: "GenAIMetadataTextPrimitive"
                },
                __typename: "GenAISingleLayoutViewModel"
            }
        })
    }
    const obj = { response_id: makeUUID(), sections }
    return Buffer.from(JSON.stringify(obj))
}

/**
 * Envía un richResponseMessage con HTML interactivo (FOAHtmlPrimitive)
 * Usa verificación V4.7-beta4 y unifiedResponse con payload HTML
 * @param {object} conn - Conexión de Baileys
 * @param {string} jid - Chat destino
 * @param {string} htmlPayload - HTML/CSS/JS completo a renderizar
 * @param {object} m - Mensaje original (para contextInfo dinámico)
 * @param {string} [disclaimer] - Texto del disclaimer del bot
 * @param {string} [footerText] - Texto informativo debajo del HTML
 */
async function sendRichHtml(conn, jid, htmlPayload, m, disclaimer = "🎯 FRUIT BONANZA", footerText = "") {
    const unifiedBuf = buildHtmlUnifiedData(htmlPayload, footerText)

    const innerMessage = proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1, // AI_RICH_RESPONSE_TYPE_STANDARD
            unifiedResponse: { data: unifiedBuf },
            contextInfo: {
                stanzaId: m.key?.id || '',
                participant: m.key?.participant || m.key?.remoteJid || '',
                quotedMessage: m.message || {},
                forwardingScore: 1,
                isForwarded: true,
                forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
                forwardOrigin: 4, // META_AI
                quotedType: 0    // EXPLICIT
            }
        }
    })

    const fullMessage = proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: disclaimer,
                botResponseId: makeUUID(),
                verificationMetadata: {
                    proofs: [{
                        version: 1,
                        useCase: 1, // WA_BOT_MSG
                        signature: VERIFICATION_SIG_V47,
                        certificateChain: VERIFICATION_CERTS_V47
                    }]
                }
            }
        },
        botForwardedMessage: {
            message: innerMessage,
            contextInfo: {
                participant: m.key?.participant || m.key?.remoteJid || '',
                stanzaId: m.key?.id || '',
                quotedMessage: m.message || {}
            }
        }
    })

    await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}
/**
 * Envía un richResponseMessage completo con botMetadata + verificationMetadata
 * @param {object} conn - Conexión de Baileys
 * @param {string} jid - Chat destino
 * @param {Array<string|object>} items - Array mixto: strings → TEXT, objetos → submessage directo (table/code/etc)
 * @param {object} m - Mensaje original (para contextInfo dinámico)
 * @param {string} [disclaimer] - Texto del disclaimer (default: "Submitted By IKAIBOT")
 */
async function sendRichVerified(conn, jid, items, m, disclaimer = "Submitted By IKAIBOT") {
    // Construir submessages: strings → TEXT, objetos → tal cual
    const submessages = items.map(item =>
        typeof item === 'string'
            ? { messageType: SUB.TEXT, messageText: item }
            : item
    )
    // unifiedResponse solo con los textos (tabla/código tienen su propio render)
    const textOnly = items.filter(i => typeof i === 'string')
    const unifiedBuf = buildUnifiedData(textOnly)

    const innerMessage = proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1,
            submessages,
            unifiedResponse: { data: unifiedBuf },
            contextInfo: {
                stanzaId: m.key?.id || '',
                participant: m.key?.participant || m.key?.remoteJid || '',
                quotedMessage: m.message || {},
                forwardingScore: 1,
                isForwarded: true,
                forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
                forwardOrigin: 4,
                quotedType: 0
            }
        }
    })

    const fullMessage = proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: disclaimer,
                botResponseId: makeUUID(),
                verificationMetadata: {
                    proofs: [{
                        version: 1,
                        useCase: 1,
                        signature: VERIFICATION_SIG,
                        certificateChain: VERIFICATION_CERTS
                    }]
                }
            }
        },
        botForwardedMessage: {
            message: innerMessage,
            contextInfo: {
                participant: m.key?.participant || m.key?.remoteJid || '',
                stanzaId: m.key?.id || '',
                quotedMessage: m.message || {}
            }
        }
    })

    await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}

// ═══════════════════════════════════════════════════════════════
// 📦 HELPERS: Builders para cada tipo de submessage
// ═══════════════════════════════════════════════════════════════

/** Texto enriquecido */
function text(messageText) {
    return { messageType: SUB.TEXT, messageText }
}

/** Bloque de código con syntax highlighting granular */
function code(lang, blocks) {
    return {
        messageType: SUB.CODE,
        codeMetadata: {
            codeLanguage: lang,
            codeBlocks: blocks
        }
    }
}

/** Shortcut: código sin highlighting granular */
function codeSimple(lang, content) {
    return code(lang, [{ highlightType: HL.DEFAULT, codeContent: content }])
}

/** Tabla con título, headers y filas */
function table(title, headers, rows) {
    return {
        messageType: SUB.TABLE,
        tableMetadata: {
            title,
            rows: [
                { items: headers, isHeading: true },
                ...rows.map(items => ({ items, isHeading: false }))
            ]
        }
    }
}

/** Mapa con centro, delta y anotaciones (EXPERIMENTAL) */
function map(center, delta, annotations, showInfoList = true) {
    return {
        messageType: SUB.MAP,
        mapMetadata: {
            centerLatitude: center[0],
            centerLongitude: center[1],
            latitudeDelta: delta[0],
            longitudeDelta: delta[1],
            annotations: annotations.map((a, i) => ({
                annotationNumber: i + 1,
                latitude: a.lat,
                longitude: a.lng,
                title: a.title,
                body: a.body || ''
            })),
            showInfoList
        }
    }
}

/** LaTeX con expresiones matemáticas (requiere URLs de render CDN) */
function latex(plainText, expressions) {
    return {
        messageType: SUB.LATEX,
        latexMetadata: {
            text: plainText,
            expressions: expressions.map(e => ({
                latexExpression: e.expr,
                url: e.url || '',
                width: e.width || 0,
                height: e.height || 0,
                fontHeight: e.fontHeight || 0,
                imageTopPadding: 0,
                imageLeadingPadding: 0,
                imageBottomPadding: 0,
                imageTrailingPadding: 0
            }))
        }
    }
}

/** Imagen inline con texto y alineación */
function inlineImage(imageUrl, imageText, alignment = 0, tapLinkUrl = '') {
    return {
        messageType: SUB.INLINE_IMAGE,
        imageMetadata: {
            imageUrl: {
                imagePreviewUrl: imageUrl,
                imageHighResUrl: imageUrl,
                sourceUrl: tapLinkUrl || imageUrl
            },
            imageText: imageText || '',
            alignment,
            tapLinkUrl
        }
    }
}

/** Grid de imágenes (galería) */
function gridImage(gridUrl, imageUrls) {
    return {
        messageType: SUB.GRID_IMAGE,
        gridImageMetadata: {
            gridImageUrl: {
                imagePreviewUrl: gridUrl,
                imageHighResUrl: gridUrl,
                sourceUrl: gridUrl
            },
            imageUrls: imageUrls.map(url => ({
                imagePreviewUrl: url,
                imageHighResUrl: url,
                sourceUrl: url
            }))
        }
    }
}

/** Contenido dinámico (imagen/GIF animado) */
function dynamic(url, type = 2, version = 1, loopCount = 0) {
    // type: 1 = IMAGE, 2 = GIF
    return {
        messageType: SUB.DYNAMIC,
        dynamicMetadata: {
            type,
            version,
            url,
            loopCount
        }
    }
}

/** Content Items / Carousel (Reels) */
function contentItems(items, contentType = 0) {
    // contentType: 0 = DEFAULT, 1 = CAROUSEL
    return {
        messageType: SUB.CONTENT_ITEMS,
        contentItemsMetadata: {
            contentType,
            itemsMetadata: items.map(item => ({
                reelItem: {
                    title: item.title || '',
                    profileIconUrl: item.profileIcon || '',
                    thumbnailUrl: item.thumbnail || '',
                    videoUrl: item.video || ''
                }
            }))
        }
    }
}

// ═══════════════════════════════════════════════════════════════
// 📐 SENDER: Envía un richResponseMessage completo
// ═══════════════════════════════════════════════════════════════

async function sendRich(conn, jid, submessages, quoted) {
    const innerMessage = proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1, // AI_RICH_RESPONSE_TYPE_STANDARD
            submessages,
            contextInfo: {
                ...(quoted?.key?.id ? {
                    stanzaId: quoted.key.id,
                    participant: quoted.key.participant || quoted.key.remoteJid,
                    quotedMessage: quoted.message
                } : {}),
                forwardingScore: 1,
                isForwarded: true,
                forwardedAiBotMessageInfo: {
                    botJid: "867051314767696@bot"
                },
                forwardOrigin: 1
            }
        }
    })

    const fullMessage = proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2
        },
        botForwardedMessage: {
            message: innerMessage
        }
    })

    await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}

// ═══════════════════════════════════════════════════════════════
// 🎯 HANDLER
// ═══════════════════════════════════════════════════════════════

let handler = async (m, { conn, command }) => {
    const jid = m.chat
    const botName = global.botname || 'IKAIBOT'

    try {
        // ─────────────────────────────────────────────────────
        // .rt1 — Texto enriquecido (múltiples bloques)
        // ─────────────────────────────────────────────────────
        if (command === 'rt1') {
            await sendRich(conn, jid, [
                text("# ✦ Rich Text Demo ✦"),
                text("Este es un mensaje enviado con *richResponseMessage*.\nSoporta **múltiples bloques** de texto que se renderizan secuencialmente."),
                text("### 📋 Características:\n⬢ Títulos con `#`\n⬢ **Negrita** y _cursiva_\n⬢ Listas con viñetas\n⬢ `Código inline`\n⬢ Bloques separados visualmente"),
                text("_Enviado por " + botName + " usando botForwardedMessage_")
            ], m)

            return console.log('[rt1] ✅ Texto enriquecido enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt2 — Tablas
        // ─────────────────────────────────────────────────────
        if (command === 'rt2') {
            await sendRich(conn, jid, [
                text("# 📊 Demo de Tablas"),

                table(
                    "Info del Sistema",
                    ["Campo", "Valor"],
                    [
                        ["Bot", botName],
                        ["Versión", "1.8.2"],
                        ["Runtime", "Node.js 20"],
                        ["Librería", "Baileys 7.0.0"],
                        ["Estado", "✅ Online"],
                        ["Uptime", Math.floor(process.uptime() / 60) + " min"]
                    ]
                ),

                table(
                    "Comparativa de Rendimiento",
                    ["Métrica", "📦 Antes", "📈 Ahora"],
                    [
                        ["Latencia", "250ms", "42ms"],
                        ["Memoria", "512MB", "128MB"],
                        ["Plugins", "15", "45+"],
                        ["Uptime", "85%", "99.9%"]
                    ]
                ),

                text("_Las tablas se renderizan nativamente con el motor de Meta AI_")
            ], m)

            return console.log('[rt2] ✅ Tablas enviadas')
        }

        // ─────────────────────────────────────────────────────
        // .rt3 — Código con syntax highlighting
        // ─────────────────────────────────────────────────────
        if (command === 'rt3') {
            await sendRich(conn, jid, [
                text("# 💡 Demo de Código"),
                text("Bloques de código con *syntax highlighting* real por tokens:"),

                // JavaScript con highlighting granular
                code("javascript", [
                    { highlightType: HL.COMMENT, codeContent: "// Rich Response ⭔ Syntax Highlighting Demo\n" },
                    { highlightType: HL.KEYWORD, codeContent: "const" },
                    { highlightType: HL.DEFAULT, codeContent: " sendRich = " },
                    { highlightType: HL.KEYWORD, codeContent: "async" },
                    { highlightType: HL.DEFAULT, codeContent: " (conn, jid, data) " },
                    { highlightType: HL.KEYWORD, codeContent: "=>" },
                    { highlightType: HL.DEFAULT, codeContent: " {\n  " },
                    { highlightType: HL.KEYWORD, codeContent: "const" },
                    { highlightType: HL.DEFAULT, codeContent: " msg = proto.Message." },
                    { highlightType: HL.METHOD,  codeContent: "fromObject" },
                    { highlightType: HL.DEFAULT, codeContent: "({\n    richResponseMessage: {\n      messageType: " },
                    { highlightType: HL.NUMBER,  codeContent: "1" },
                    { highlightType: HL.DEFAULT, codeContent: ",\n      submessages: data\n    }\n  })\n  " },
                    { highlightType: HL.KEYWORD, codeContent: "await" },
                    { highlightType: HL.DEFAULT, codeContent: " conn." },
                    { highlightType: HL.METHOD,  codeContent: "relayMessage" },
                    { highlightType: HL.DEFAULT, codeContent: "(jid, msg, {})\n}" }
                ]),

                // Python
                code("python", [
                    { highlightType: HL.COMMENT, codeContent: "# Fibonacci con memoización\n" },
                    { highlightType: HL.KEYWORD, codeContent: "from" },
                    { highlightType: HL.DEFAULT, codeContent: " functools " },
                    { highlightType: HL.KEYWORD, codeContent: "import" },
                    { highlightType: HL.DEFAULT, codeContent: " lru_cache\n\n" },
                    { highlightType: HL.DEFAULT, codeContent: "@lru_cache(maxsize=" },
                    { highlightType: HL.NUMBER,  codeContent: "128" },
                    { highlightType: HL.DEFAULT, codeContent: ")\n" },
                    { highlightType: HL.KEYWORD, codeContent: "def" },
                    { highlightType: HL.DEFAULT, codeContent: " " },
                    { highlightType: HL.METHOD,  codeContent: "fib" },
                    { highlightType: HL.DEFAULT, codeContent: "(n):\n    " },
                    { highlightType: HL.KEYWORD, codeContent: "if" },
                    { highlightType: HL.DEFAULT, codeContent: " n <= " },
                    { highlightType: HL.NUMBER,  codeContent: "1" },
                    { highlightType: HL.DEFAULT, codeContent: ":\n        " },
                    { highlightType: HL.KEYWORD, codeContent: "return" },
                    { highlightType: HL.DEFAULT, codeContent: " n\n    " },
                    { highlightType: HL.KEYWORD, codeContent: "return" },
                    { highlightType: HL.DEFAULT, codeContent: " " },
                    { highlightType: HL.METHOD,  codeContent: "fib" },
                    { highlightType: HL.DEFAULT, codeContent: "(n-" },
                    { highlightType: HL.NUMBER,  codeContent: "1" },
                    { highlightType: HL.DEFAULT, codeContent: ") + " },
                    { highlightType: HL.METHOD,  codeContent: "fib" },
                    { highlightType: HL.DEFAULT, codeContent: "(n-" },
                    { highlightType: HL.NUMBER,  codeContent: "2" },
                    { highlightType: HL.DEFAULT, codeContent: ")\n\n" },
                    { highlightType: HL.METHOD,  codeContent: "print" },
                    { highlightType: HL.DEFAULT, codeContent: "(" },
                    { highlightType: HL.METHOD,  codeContent: "fib" },
                    { highlightType: HL.DEFAULT, codeContent: "(" },
                    { highlightType: HL.NUMBER,  codeContent: "50" },
                    { highlightType: HL.DEFAULT, codeContent: "))  " },
                    { highlightType: HL.COMMENT, codeContent: "# 12586269025" },
                ]),

                // SQL
                code("sql", [
                    { highlightType: HL.KEYWORD, codeContent: "SELECT" },
                    { highlightType: HL.DEFAULT, codeContent: " u.name, " },
                    { highlightType: HL.METHOD,  codeContent: "COUNT" },
                    { highlightType: HL.DEFAULT, codeContent: "(o.id) " },
                    { highlightType: HL.KEYWORD, codeContent: "AS" },
                    { highlightType: HL.DEFAULT, codeContent: " total_orders\n" },
                    { highlightType: HL.KEYWORD, codeContent: "FROM" },
                    { highlightType: HL.DEFAULT, codeContent: " users u\n" },
                    { highlightType: HL.KEYWORD, codeContent: "JOIN" },
                    { highlightType: HL.DEFAULT, codeContent: " orders o " },
                    { highlightType: HL.KEYWORD, codeContent: "ON" },
                    { highlightType: HL.DEFAULT, codeContent: " u.id = o.user_id\n" },
                    { highlightType: HL.KEYWORD, codeContent: "WHERE" },
                    { highlightType: HL.DEFAULT, codeContent: " o.status = " },
                    { highlightType: HL.STRING,  codeContent: "'completed'" },
                    { highlightType: HL.DEFAULT, codeContent: "\n" },
                    { highlightType: HL.KEYWORD, codeContent: "GROUP BY" },
                    { highlightType: HL.DEFAULT, codeContent: " u.name\n" },
                    { highlightType: HL.KEYWORD, codeContent: "HAVING" },
                    { highlightType: HL.DEFAULT, codeContent: " total_orders > " },
                    { highlightType: HL.NUMBER,  codeContent: "5" },
                    { highlightType: HL.DEFAULT, codeContent: "\n" },
                    { highlightType: HL.KEYWORD, codeContent: "ORDER BY" },
                    { highlightType: HL.DEFAULT, codeContent: " total_orders " },
                    { highlightType: HL.KEYWORD, codeContent: "DESC" },
                    { highlightType: HL.DEFAULT, codeContent: ";" },
                ]),

                text("*Colores disponibles:*\n`DEFAULT` → normal\n`KEYWORD` → palabras clave\n`METHOD` → funciones\n`STRING` → cadenas\n`NUMBER` → números\n`COMMENT` → comentarios")
            ], m)

            return console.log('[rt3] ✅ Código enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt5 — Mixto: diagnóstico en tiempo real
        // ─────────────────────────────────────────────────────
        if (command === 'rt5') {
            const mem = process.memoryUsage()
            const mb = (b) => (b / 1024 / 1024).toFixed(1) + ' MB'
            const up = process.uptime()
            const h = Math.floor(up / 3600)
            const mn = Math.floor((up % 3600) / 60)
            const s = Math.floor(up % 60)

            await sendRich(conn, jid, [
                text("# 📐 Diagnóstico del Bot"),
                text("Reporte en tiempo real con *datos de `process`*:"),

                table(
                    "Uso de Memoria",
                    ["Métrica", "Valor", "Barra"],
                    [
                        ["RSS",         mb(mem.rss),        bar(mem.rss, 500 * 1024 * 1024)],
                        ["Heap Total",  mb(mem.heapTotal),  bar(mem.heapTotal, 300 * 1024 * 1024)],
                        ["Heap Usado",  mb(mem.heapUsed),   bar(mem.heapUsed, 300 * 1024 * 1024)],
                        ["External",    mb(mem.external),   bar(mem.external, 100 * 1024 * 1024)]
                    ]
                ),

                table(
                    "Info del Proceso",
                    ["Propiedad", "Valor"],
                    [
                        ["Node.js",       process.version],
                        ["PID",           String(process.pid)],
                        ["Uptime",        `${h}h ${mn}m ${s}s`],
                        ["Plataforma",    `${process.platform} (${process.arch})`],
                        ["Plugins",       String(global.plugins ? Object.keys(global.plugins).length : '?')]
                    ]
                ),

                code("json", [
                    { highlightType: HL.DEFAULT, codeContent: "{\n  " },
                    { highlightType: HL.STRING,  codeContent: "\"bot\"" },
                    { highlightType: HL.DEFAULT, codeContent: ": " },
                    { highlightType: HL.STRING,  codeContent: `"${botName}"` },
                    { highlightType: HL.DEFAULT, codeContent: ",\n  " },
                    { highlightType: HL.STRING,  codeContent: "\"uptime\"" },
                    { highlightType: HL.DEFAULT, codeContent: ": " },
                    { highlightType: HL.STRING,  codeContent: `"${h}h ${mn}m ${s}s"` },
                    { highlightType: HL.DEFAULT, codeContent: ",\n  " },
                    { highlightType: HL.STRING,  codeContent: "\"heap_mb\"" },
                    { highlightType: HL.DEFAULT, codeContent: ": " },
                    { highlightType: HL.NUMBER,  codeContent: (mem.heapUsed / 1024 / 1024).toFixed(1) },
                    { highlightType: HL.DEFAULT, codeContent: ",\n  " },
                    { highlightType: HL.STRING,  codeContent: "\"plugins\"" },
                    { highlightType: HL.DEFAULT, codeContent: ": " },
                    { highlightType: HL.NUMBER,  codeContent: String(global.plugins ? Object.keys(global.plugins).length : 0) },
                    { highlightType: HL.DEFAULT, codeContent: ",\n  " },
                    { highlightType: HL.STRING,  codeContent: "\"status\"" },
                    { highlightType: HL.DEFAULT, codeContent: ": " },
                    { highlightType: HL.STRING,  codeContent: "\"online\"" },
                    { highlightType: HL.DEFAULT, codeContent: "\n}" }
                ]),

                text("✅ _Datos capturados a las " + new Date().toLocaleTimeString('es-MX') + "_")
            ], m)

            return console.log('[rt5] ✅ Diagnóstico enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt7 — Showcase (solo tipos funcionales)
        // ─────────────────────────────────────────────────────
        if (command === 'rt7') {
            const mem = process.memoryUsage()
            const mb = (b) => (b / 1024 / 1024).toFixed(1)

            await sendRich(conn, jid, [
                text("# 🎯 Showcase ⭔ Rich Response Message"),
                text("Demostración de todos los tipos *funcionales* de `AIRichResponseMessage` enviados desde Baileys."),

                // TABLA: Estado de tipos
                table(
                    "Tipos Disponibles",
                    ["#", "Tipo", "Estado"],
                    [
                        ["2", "TEXT",   "✅ Funcional"],
                        ["5", "CODE",   "✅ Funcional"],
                        ["4", "TABLE",  "✅ Funcional"],
                        ["7", "MAP",    "⚠️ Requiere bot verificado"],
                        ["8", "LATEX",  "⚠️ Requiere URLs CDN"],
                        ["6", "DYNAMIC","⚠️ Requiere URLs CDN"]
                    ]
                ),

                // TABLA: Datos del bot
                table(
                    "Estado del Bot",
                    ["Propiedad", "Valor"],
                    [
                        ["Bot",      botName],
                        ["Node.js",  process.version],
                        ["Heap",     mb(mem.heapUsed) + " MB"],
                        ["Plugins",  String(global.plugins ? Object.keys(global.plugins).length : '?')],
                        ["Uptime",   Math.floor(process.uptime() / 60) + " min"]
                    ]
                ),

                // C�DIGO: Proto de ejemplo
                code("javascript", [
                    { highlightType: HL.COMMENT, codeContent: "// Cómo se construye este mensaje:\n" },
                    { highlightType: HL.KEYWORD, codeContent: "const" },
                    { highlightType: HL.DEFAULT, codeContent: " msg = proto.Message." },
                    { highlightType: HL.METHOD,  codeContent: "fromObject" },
                    { highlightType: HL.DEFAULT, codeContent: "({\n  botForwardedMessage: {\n    message: {\n      richResponseMessage: {\n        messageType: " },
                    { highlightType: HL.NUMBER,  codeContent: "1" },
                    { highlightType: HL.DEFAULT, codeContent: ",\n        submessages: [\n          { messageType: " },
                    { highlightType: HL.NUMBER,  codeContent: "2" },
                    { highlightType: HL.DEFAULT, codeContent: ", messageText: " },
                    { highlightType: HL.STRING,  codeContent: "\"Hello\"" },
                    { highlightType: HL.DEFAULT, codeContent: " },\n          { messageType: " },
                    { highlightType: HL.NUMBER,  codeContent: "4" },
                    { highlightType: HL.DEFAULT, codeContent: ", tableMetadata: " },
                    { highlightType: HL.STRING,  codeContent: "{...}" },
                    { highlightType: HL.DEFAULT, codeContent: " },\n          { messageType: " },
                    { highlightType: HL.NUMBER,  codeContent: "5" },
                    { highlightType: HL.DEFAULT, codeContent: ", codeMetadata: " },
                    { highlightType: HL.STRING,  codeContent: "{...}" },
                    { highlightType: HL.DEFAULT, codeContent: " }\n        ]\n      }\n    }\n  }\n})" },
                ]),

                text("⬢⭔ _Generado por " + botName + " ⬢ richResponseMessage + botForwardedMessage_ ⭔⬢")
            ], m)

            return console.log('[rt7] ✅ Showcase enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt8 — Estado del bot con tablas dinámicas
        // ─────────────────────────────────────────────────────
        if (command === 'rt8') {
            const up = process.uptime()
            const h = Math.floor(up / 3600)
            const mn = Math.floor((up % 3600) / 60)
            const s = Math.floor(up % 60)
            const mem = process.memoryUsage()
            const mb = (b) => (b / 1024 / 1024).toFixed(1) + ' MB'

            const pluginCount = global.plugins ? Object.keys(global.plugins).length : '?'
            const user = conn.user || {}
            const botNumber = String(user.jid || user.id || '?').split('@')[0]

            await sendRich(conn, jid, [
                text("# 📐 Estado del Bot en Tiempo Real"),

                table(
                    "Identidad",
                    ["Propiedad", "Valor"],
                    [
                        ["Nombre",    botName],
                        ["Número",    botNumber],
                        ["Versión",   "1.8.2"],
                        ["Framework", "Baileys 7.0.0"]
                    ]
                ),

                table(
                    "Runtime",
                    ["Métrica", "Valor"],
                    [
                        ["Uptime",      `${h}h ${mn}m ${s}s`],
                        ["Node.js",     process.version],
                        ["Plataforma",  `${process.platform} (${process.arch})`],
                        ["PID",         String(process.pid)],
                        ["Plugins",     String(pluginCount)]
                    ]
                ),

                table(
                    "Memoria",
                    ["Tipo", "Uso", "Barra"],
                    [
                        ["RSS",          mb(mem.rss),       bar(mem.rss, 500 * 1024 * 1024)],
                        ["Heap Total",   mb(mem.heapTotal), bar(mem.heapTotal, 300 * 1024 * 1024)],
                        ["Heap Usado",   mb(mem.heapUsed),  bar(mem.heapUsed, 300 * 1024 * 1024)],
                        ["External",     mb(mem.external),  bar(mem.external, 100 * 1024 * 1024)]
                    ]
                ),

                text("⏱️ _Datos capturados a las " + new Date().toLocaleTimeString('es-MX') + "_")
            ], m)

            return console.log('[rt8] ✅ Info del bot enviada')
        }

        // ─────────────────────────────────────────────────────
        // .rt9 — Rich Response completo con botMetadata +
        //        verificationMetadata + unifiedResponse
        //        (estructura estilo bot verificado, branded IKAIBOT)
        // ─────────────────────────────────────────────────────
        if (command === 'rt9') {
            // ⭔⭔ Texto markdown que se renderizará como rich response
            const mdText = "# This is a title\n\nThe line above demonstrates a heading using the # prefix.\n\n==Yellow Highlight== demonstrates highlighted text rendered with a marker-like background effect, similar to a highlighted spreadsheet cell.\n"
            const separatorText = "\n\n---"

            // ⭔⭔ Datos del unifiedResponse (base64 del JSON visual model)
            const unifiedData = "eyJyZXNwb25zZV9pZCI6IjJiNjBkNzFhLWYwNTYtNDY5Ni1hZTVjLWJjNjVhYzQzMjk3MCIsInNlY3Rpb25zIjpbeyJ2aWV3X21vZGVsIjp7InByaW1pdGl2ZSI6eyJ0ZXh0IjoiIyBUaGlzIGlzIGEgdGl0bGVcblxuVGhlIGxpbmUgYWJvdmUgZGVtb25zdHJhdGVzIGEgaGVhZGluZyB1c2luZyB0aGUgIyBwcmVmaXguXG5cbj09WWVsbG93IEhpZ2hsaWdodD09IGRlbW9uc3RyYXRlcyBoaWdobGlnaHRlZCB0ZXh0IHJlbmRlcmVkIHdpdGggYSBtYXJrZXItbGlrZSBiYWNrZ3JvdW5kIGVmZmVjdCwgc2ltaWxhciB0byBhIGhpZ2hsaWdodGVkIHNwcmVhZHNoZWV0IGNlbGwuXG4iLCJfX3R5cGVuYW1lIjoiR2VuQUlNYXJrZG93blRleHRVWFByaW1pdGl2ZSJ9LCJfX3R5cGVuYW1lIjoiR2VuQUlTaW5nbGVMYXlvdXRWaWV3TW9kZWwifX0seyJ2aWV3X21vZGVsIjp7InByaW1pdGl2ZSI6eyJ0ZXh0IjoiXG5cbi0tLSIsIl9fdHlwZW5hbWUiOiJHZW5BSU1hcmtkb3duVGV4dFVYUHJpbWl0aXZlIn0sIl9fdHlwZW5hbWUiOiJHZW5BSVNpbmdsZUxheW91dFZpZXdNb2RlbCJ9fV19"

            // ⭔⭔ Firma y cadena de certificados (base64 → Buffer/Uint8Array)
            const sigBuf   = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0Yc9Clc0yiwDPrQ==", 'base64')
            const cert1Buf = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGHqGzoJAbfrR1ugAHYWHZ2DhU+YDxrpwvwqWYWQ7q7hGd+62x5txTe3Q5G7a6qMotVPeA0QBNee7PpQWQg1584nKJ8LrR+bq6cmyuiZTdoa5nSQ3XmVvKZ/LtMn51xNVOrILRCALdwxJhrWSsMNS0rtTSffitB697FYsh6qpKe7ew5+WO54oMo8QHHVUVoZoVlsxyCr/EgR4ODCETDFQT+mr0Mv8NhG6jq1ZsxTNgDpPOXGYml7gwda4+hvD+8DgXvocq/6Qhgin9rH5AoAHkLiCuGmMP30JCpphF8sJ/gxMIhyksIirBbnu5BZmV+A8aKODdUfM2iCiP4qJ9d96IxWVow4fh6KjhqkzwVLm7YCKyiVtraXdufAIbi9r/l2zVAZeQ9MZQFC2XCVMHNa+p9y2ckuWsg4NlwvY87MPWrXyOQ19Vn3TSPtOnATth6THHgO6oK3sX5K2N3Pq5oAorpfuDsnqMXYnhaPGN/Wu+/uTnIa90+udkHNNQ874ibwldAq+c/dYILmMtPCruRVqQsTbvRyUDJtQMpw3JqpfFlxPfoV08CLXR0ay73W12eG6czirMty27igoAtdmMaMRXWkSHzcUn2yU7RYmQ9lUZo0E45cmkLppNduq8GzGBIc5OLt0A21aTE9D+HdxQVkK15aJ8T/OdDMVUuMdXsEQgKLQsTye/aRx/j4pQGU3z3cvzyRkdYd6XnYEIx+F24u1otgicirbsm1HvZNhYyJfuDsspW/E91PI2fLWQHz5OhZrJqgFnNcmY9Up9uFfp1udfk83S6kJqCtY3dDqJDoMaQy01mrX+9itaLN4H8FXOOYqzLaHdmIOAui6ObP", 'base64')
            const cert2Buf = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFufXY5FIZqFU48jcDjwwnEMZBeyimgJfOSOiUQKqw+9Ls9xriu36jBeSgZVRPs81Y7gMa1udhxkJisCv/nDANdJlyYxV9tAblGTtJodV2Z60zPvUHZ+5XnYvsxAgkML2fOVyOt9sr6vTiWg0uN79WnTIdFjqDTq95qSn1XAF8Vv1aobYRnT0uqjpkirjVJHdVT1wG1m4K4QRsNGWrKtGRkMjxUvU3GnILGK9KL9RNztXz0Pw56LORLY5pLCQLlhncBxBbM+4T7hmJkiWlNIyzEmzPFP/peRUoZVejZwP/CT7gD2yhfgv0RdQefB7EzdKUlrcgwBeImZxX2At6zOa8wWZzIp3cNmcIM/xwq9neuZOcbbEdcDwGVe7rJzPJ5jV0meeo1xH3aaIEzLLnxpMFvfLD1SfNUptuBxg26GrU/Z5SGGU2duNuKbKK5/wzCnbWTakoAbDNXJ3xJeNi6l+vgYTkFwgvmHg9CE9Vu30O+66p8xXgUqR5sc40fYaYK8uWn2uKSPqTW8AM39cPyW6RmdGFvrFWd0KlyBxWpcihYeMOBsLWgJHslMsYhDQIE4gAM/BqriSQiIVCssUvz/awYu//0On1MOZmGMakWWL5NqQ3Ht1C6hpsFP4W1/hKQK68P/RHDQMDJAYoz0o99MzZFdslzBOlK/8L3JZma08cyu+59VKulpAIi1xye/kbA6K7tQCBVBk0QK/wdRB98Gm4bkXLhdq9GiRwIuCKxwBFnobQ0tggbJnIvain7uD6tRoiHaQ8tGjTZq4BMcwaXikWZk/NlGwYqbyZJu0iJtZp+GmmvhuzYze0kJzLcVO0lgxEqiuHBT2j/AsNXohZBTWXjULV6ZGW5dma1Pd/IGPUpy4Zo9jy1IiTyC8nPMb8P188nLnpX8Kwz6OCqs0wT2GKNUClY7AA4MgjkhTlO8UevtppivmKEW3RCdtPOriqRaFSO8TKZXNqQF8nPdX75pEwJZtx73ljruTtY0zcDUGuo07PJ3QcHtEZuSOxINMbjMhPp8lkNJxdn2tuYVjzMEhSKNXaHwLCM0ZZotxKGaT4DyxcSc6j/zMahn9ftCtQJX1lLWG1qqD2J846TSPVrhgBjh7SShh9FOdn4CA==", 'base64')
            const unifiedBuf = Buffer.from(unifiedData, 'base64')

            // ⭔⭔ UUID aleatorio para botResponseId
            const uuid = [8,4,4,4,12].map(n =>
                Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
            ).join('-')

            // ⭔⭔ Construir el mensaje inner (richResponseMessage)
            const innerMessage = proto.Message.fromObject({
                richResponseMessage: {
                    messageType: 1, // AI_RICH_RESPONSE_TYPE_STANDARD
                    submessages: [
                        { messageType: SUB.TEXT, messageText: mdText },
                        { messageType: SUB.TEXT, messageText: separatorText }
                    ],
                    unifiedResponse: {
                        data: unifiedBuf
                    },
                    contextInfo: {
                        stanzaId: m.key?.id || '',
                        participant: m.key?.participant || m.key?.remoteJid || '',
                        quotedMessage: m.message || {},
                        forwardingScore: 1,
                        isForwarded: true,
                        forwardedAiBotMessageInfo: {
                            botJid: "867051314767696@bot"
                        },
                        forwardOrigin: 4, // META_AI
                        quotedType: 0     // EXPLICIT
                    }
                }
            })

            // ⭔⭔ Construir el mensaje completo con botMetadata + verification
            const fullMessage = proto.Message.fromObject({
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                    botMetadata: {
                        messageDisclaimerText: "Submitted By IKAIBOT",
                        botResponseId: uuid,
                        verificationMetadata: {
                            proofs: [
                                {
                                    version: 1,
                                    useCase: 1, // WA_BOT_MSG
                                    signature: sigBuf,
                                    certificateChain: [cert1Buf, cert2Buf]
                                }
                            ]
                        }
                    }
                },
                botForwardedMessage: {
                    message: innerMessage,
                    contextInfo: {
                        participant: m.key?.participant || m.key?.remoteJid || '',
                        stanzaId: m.key?.id || '',
                        quotedMessage: m.message || {}
                    }
                }
            })

            await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })

            return console.log('[rt9] ✅ Rich + botMetadata + verification enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt10 — Bienvenida IKAIBOT (español)
        // ─────────────────────────────────────────────────────
        if (command === 'rt10') {
            await sendRichVerified(conn, jid, [
                "# ✦ Bienvenido a IKAIBOT\n\nEste bot utiliza ==respuestas enriquecidas== con formato avanzado de WhatsApp.\n\nGracias al protocolo `richResponseMessage`, los mensajes se renderizan con el motor visual de Meta AI.\n",
                "### 📋 Funciones disponibles:\n⬢ Títulos con formato `#`\n⬢ Texto ==resaltado en amarillo==\n⬢ **Negrita** y _cursiva_\n⬢ `Código inline`\n⬢ Bloques de código con colores\n⬢ Tablas nativas\n⬢ Separadores visuales\n",
                "\n\n---\n\n_Enviado por IKAIBOT ⬢ richResponseMessage + botMetadata_"
            ], m)

            return console.log('[rt10] ✅ Bienvenida enviada')
        }

        // ─────────────────────────────────────────────────────
        // .rt11 — Guía de formatos Markdown (español)
        // ─────────────────────────────────────────────────────
        if (command === 'rt11') {
            await sendRichVerified(conn, jid, [
                "# 📓 Guía de Formato Markdown\n\nEstos son los formatos que puedes usar en los mensajes enriquecidos de IKAIBOT.\n",
                "### ✦️ Encabezados\nUsa `#` para crear títulos. El texto se renderiza en ==negrita y grande==.\n\n### 📈 Resaltado\nEnvuelve texto con `==doble igual==` para obtener ==resaltado amarillo== como este.\n\n### 📐 Estilos de texto\n⬢ **Negrita** → `**texto**`\n⬢ _Cursiva_ → `_texto_`\n⬢ `Código` → `` `código` ``\n⬢ ~~Tachado~~ → `~~texto~~`\n",
                "### 📐 Separadores\nUsa `---` para crear una línea divisoria entre secciones.\n\n### 💡 Consejo\nPuedes combinar formatos: ==**resaltado negrita**== o ==_resaltado cursiva_==.\n",
                "\n\n---"
            ], m)

            return console.log('[rt11] ✅ Guía de formatos enviada')
        }

        // ─────────────────────────────────────────────────────
        // .rt12 — Estado del sistema en tiempo real (español)
        // ─────────────────────────────────────────────────────
        if (command === 'rt12') {
            const up = process.uptime()
            const h = Math.floor(up / 3600)
            const mn = Math.floor((up % 3600) / 60)
            const s = Math.floor(up % 60)
            const mem = process.memoryUsage()
            const heapMB = (mem.heapUsed / 1024 / 1024).toFixed(1)
            const rssMB = (mem.rss / 1024 / 1024).toFixed(1)
            const pluginCount = global.plugins ? Object.keys(global.plugins).length : '?'

            await sendRichVerified(conn, jid, [
                "# 📐 Estado del Sistema\n\nIKAIBOT está ==funcionando correctamente== en este momento.\n",
                `### 📦 Información técnica:\n⬢ **Bot:** ${global.botname || 'IKAIBOT'}\n⬢ **Motor:** Baileys 7.0\n⬢ **Node.js:** ${process.version}\n⬢ **Plataforma:** ${process.platform} (${process.arch})\n⬢ **Protocolo:** richResponseMessage\n⬢ **Verificación:** botMetadata activo\n`,
                `### 📊 Recursos:\n⬢ **Uptime:** ${h}h ${mn}m ${s}s\n⬢ **Memoria RSS:** ${rssMB} MB\n⬢ **Heap usado:** ${heapMB} MB\n⬢ **PID:** ${process.pid}\n⬢ **Plugins cargados:** ${pluginCount}\n`,
                `\n\n---\n\n_⏱️ Datos capturados a las ${new Date().toLocaleTimeString('es-MX')}_`
            ], m)

            return console.log('[rt12] ✅ Estado del sistema enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt13 — SHOWCASE COMPLETO: todos los formatos en un
        //         solo mensaje verificado (texto + tabla + código)
        // ─────────────────────────────────────────────────────
        if (command === 'rt13') {
            await sendRichVerified(conn, jid, [
                // ⭔⭔ Bloque 1: Título y presentación
                "# 🎯 Showcase Completo ⭔ IKAIBOT\n\nEste mensaje demuestra ==todos los formatos== disponibles en un solo `richResponseMessage` verificado.\n",

                // ⭔⭔ Bloque 2: Todos los formatos de texto markdown
                "## ✦️ Formatos de Texto\n\n⬢ **Negrita** → texto en *bold*\n⬢ _Cursiva_ → texto inclinado\n⬢ ~~Tachado~~ → texto eliminado\n⬢ `Código inline` → monoespaciado\n⬢ ==Resaltado amarillo== → highlight\n⬢ **==Negrita resaltada==** → combinación\n",

                // ⭔⭔ Bloque 3: Listas
                "### 📋 Listas con viñetas\n- Primer elemento\n- Segundo elemento\n- Tercer elemento con **negrita**\n\n### 📦 Listas numeradas\n1. Paso uno\n2. Paso dos\n3. Paso tres con ==resaltado==\n",

                // ⭔⭔ Bloque 4: Citas y enlaces
                "### 💡 Citas de bloque\n> Esta es una cita de bloque.\n> Puede tener múltiples líneas.\n> Y soporta **formato** dentro.\n\n### x Enlaces\n[WhatsApp Web](https://web.whatsapp.com) ⭔ enlace clickeable\n[GitHub Baileys](https://github.com/WhiskeySockets/Baileys) ⭔ repositorio\n",

                // ⭔⭔ Bloque 5: Tabla nativa
                table(
                    "Formatos Soportados",
                    ["Formato", "Sintaxis", "Estado"],
                    [
                        ["Negrita",     "**texto**",    "✅"],
                        ["Cursiva",     "_texto_",      "✅"],
                        ["Tachado",     "~~texto~~",    "✅"],
                        ["Código",      "`código`",     "✅"],
                        ["Resaltado",   "==texto==",    "✅"],
                        ["Encabezado",  "# título",     "✅"],
                        ["Cita",        "> texto",      "✅"],
                        ["Separador",   "---",          "✅"],
                        ["Enlace",      "[t](url)",     "✅"],
                        ["Tabla",       "SUB.TABLE",    "✅"],
                        ["Código HL",   "SUB.CODE",     "✅"],
                    ]
                ),

                // ⭔⭔ Bloque 6: Código con syntax highlighting
                code("javascript", [
                    { highlightType: HL.COMMENT, codeContent: "// Ejemplo: enviar mensaje verificado con IKAIBOT\n" },
                    { highlightType: HL.KEYWORD, codeContent: "async function" },
                    { highlightType: HL.DEFAULT, codeContent: " " },
                    { highlightType: HL.METHOD,  codeContent: "enviarMensaje" },
                    { highlightType: HL.DEFAULT, codeContent: "(conn, jid) {\n  " },
                    { highlightType: HL.KEYWORD, codeContent: "const" },
                    { highlightType: HL.DEFAULT, codeContent: " disclaimer = " },
                    { highlightType: HL.STRING,  codeContent: "\"Submitted By IKAIBOT\"" },
                    { highlightType: HL.DEFAULT, codeContent: "\n  " },
                    { highlightType: HL.KEYWORD, codeContent: "const" },
                    { highlightType: HL.DEFAULT, codeContent: " plugins = " },
                    { highlightType: HL.NUMBER,  codeContent: String(global.plugins ? Object.keys(global.plugins).length : 0) },
                    { highlightType: HL.DEFAULT, codeContent: "\n\n  " },
                    { highlightType: HL.KEYWORD, codeContent: "await" },
                    { highlightType: HL.DEFAULT, codeContent: " " },
                    { highlightType: HL.METHOD,  codeContent: "sendRichVerified" },
                    { highlightType: HL.DEFAULT, codeContent: "(conn, jid, [\n    " },
                    { highlightType: HL.STRING,  codeContent: "\"texto\"" },
                    { highlightType: HL.DEFAULT, codeContent: ",\n    " },
                    { highlightType: HL.METHOD,  codeContent: "table" },
                    { highlightType: HL.DEFAULT, codeContent: "(" },
                    { highlightType: HL.STRING,  codeContent: "\"título\"" },
                    { highlightType: HL.DEFAULT, codeContent: ", headers, rows),\n    " },
                    { highlightType: HL.METHOD,  codeContent: "code" },
                    { highlightType: HL.DEFAULT, codeContent: "(" },
                    { highlightType: HL.STRING,  codeContent: "\"js\"" },
                    { highlightType: HL.DEFAULT, codeContent: ", blocks)\n  ])\n}" },
                ]),

                // ⭔⭔ Bloque 7: Separador final
                "\n\n---\n\n_⬢⭔ Generado por IKAIBOT ⬢ richResponseMessage + botMetadata + verification ⭔⬢_"
            ], m)

            return console.log('[rt13] ✅ Showcase completo enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt14 — Test HTML: demuestra que HTML NO se renderiza
        //         (se muestra como texto plano literal)
        // ─────────────────────────────────────────────────────
        if (command === 'rt14') {
            await sendRichVerified(conn, jid, [
                "# 🧪 Test HTML ⭔ ¿Se renderiza HTML?\n\nEste test envía etiquetas HTML reales dentro de `messageText` para verificar si WhatsApp las renderiza o las muestra como texto plano.\n",

                "## 📋 Prueba 1: Etiquetas básicas\n\n<b>Texto en negrita HTML</b>\n<i>Texto en cursiva HTML</i>\n<u>Texto subrayado HTML</u>\n<s>Texto tachado HTML</s>\n<mark>Texto resaltado HTML</mark>\n\n**Comparación:** *negrita markdown* vs <b>negrita html</b>\n",

                "## 📋 Prueba 2: Estructura HTML\n\n<h1>Heading H1</h1>\n<h2>Heading H2</h2>\n<h3>Heading H3</h3>\n<p>Este es un párrafo HTML</p>\n<br>\n<hr>\n<div style=\"color:red;font-size:24px\">Div con estilo CSS</div>\n",

                "## 📋 Prueba 3: Listas HTML\n\n<ul>\n  <li>Elemento 1</li>\n  <li>Elemento 2</li>\n  <li>Elemento 3</li>\n</ul>\n<ol>\n  <li>Primero</li>\n  <li>Segundo</li>\n</ol>\n",

                "## 📋 Prueba 4: Enlaces y multimedia HTML\n\n<a href=\"https://google.com\">Enlace Google</a>\n<img src=\"https://via.placeholder.com/150\" alt=\"Imagen\">\n<video src=\"https://example.com/video.mp4\"></video>\n<iframe src=\"https://example.com\"></iframe>\n",

                "## 📋 Prueba 5: Tablas HTML\n\n<table border=\"1\">\n  <tr><th>Col 1</th><th>Col 2</th></tr>\n  <tr><td>A</td><td>B</td></tr>\n  <tr><td>C</td><td>D</td></tr>\n</table>\n",

                "## 📋 Prueba 6: Scripts y estilos\n\n<script>alert('XSS')</script>\n<style>body{background:red}</style>\n<button onclick=\"alert('click')\">Botón</button>\n<input type=\"text\" value=\"campo\">\n<form action=\"/\"><input type=\"submit\"></form>\n",

                table(
                    "Resultado esperado",
                    ["Prueba", "HTML Renderizado?", "Resultado"],
                    [
                        ["<b>bold</b>",      "❌ NO", "Se ve como texto plano"],
                        ["<h1>titulo</h1>",  "❌ NO", "Se ve como texto plano"],
                        ["<a href>link</a>", "❌ NO", "Se ve como texto plano"],
                        ["<table>",          "❌ NO", "Se ve como texto plano"],
                        ["<script>",         "❌ NO", "Se ve como texto plano"],
                        ["**markdown**",     "✅ SÍ", "Se renderiza correctamente"],
                        ["==resaltado==",    "✅ SÍ", "Se renderiza correctamente"],
                    ]
                ),

                "\n\n---\n\n> ⚠️ **CONCLUSIÓN:** WhatsApp `richResponseMessage` **NO soporta HTML**.\n> El campo `messageText` acepta solo texto plano con formato **WhatsApp Markdown**.\n> Las etiquetas HTML se muestran como caracteres literales.\n\n_Test ejecutado por IKAIBOT_"
            ], m)

            return console.log('[rt14] ✅ Test HTML enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt16 — Test ContentItems / Carousel (tipo 9)
        //         Explora Reels y carruseles
        // ─────────────────────────────────────────────────────
        if (command === 'rt16') {
            await sendRichVerified(conn, jid, [
                "# 🎯 Test Content Items ⭔ Carousel & Reels\n\n⚠️ El tipo `AI_RICH_RESPONSE_CONTENT_ITEMS` (9) permite enviar contenido multimedia estructurado como carruseles y reels.\n",

                // Carousel de ejemplo (DEFAULT)
                contentItems([
                    { title: "🎯 Video Tutorial #1", profileIcon: "https://via.placeholder.com/40", thumbnail: "https://via.placeholder.com/200x350", video: "https://example.com/video1.mp4" },
                    { title: "🎯 Video Tutorial #2", profileIcon: "https://via.placeholder.com/40", thumbnail: "https://via.placeholder.com/200x350", video: "https://example.com/video2.mp4" },
                    { title: "🎯 Video Tutorial #3", profileIcon: "https://via.placeholder.com/40", thumbnail: "https://via.placeholder.com/200x350", video: "https://example.com/video3.mp4" },
                ], 0), // DEFAULT

                // Carousel mode
                contentItems([
                    { title: "📐 Carousel Item A", thumbnail: "https://via.placeholder.com/300x200/FF5733/fff?text=A" },
                    { title: "📐 Carousel Item B", thumbnail: "https://via.placeholder.com/300x200/33FF57/fff?text=B" },
                    { title: "📐 Carousel Item C", thumbnail: "https://via.placeholder.com/300x200/3357FF/fff?text=C" },
                    { title: "📐 Carousel Item D", thumbnail: "https://via.placeholder.com/300x200/FF33F5/fff?text=D" },
                ], 1), // CAROUSEL

                table(
                    "Content Items enviados",
                    ["Tipo", "Items", "ContentType"],
                    [
                        ["Reels (DEFAULT)",    "3 videos", "0"],
                        ["Carousel",           "4 items",  "1"],
                    ]
                ),

                "\n\n---\n\n> **NOTA:** Los Content Items requieren URLs accesibles de thumbnails/videos desde los servidores de Meta. Con URLs externas, el resultado puede variar. Este test verifica la estructura del proto.\n\n_Test ContentItems por IKAIBOT_"
            ], m)

            return console.log('[rt16] ✅ Test ContentItems enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt18 — Test Dynamic / GIF (tipo 6)
        //         Contenido animado dinámico
        // ─────────────────────────────────────────────────────
        if (command === 'rt18') {
            await sendRichVerified(conn, jid, [
                "# 🎞️ Test Dynamic ⭔ Contenido Animado\n\n⚠️ El tipo `AI_RICH_RESPONSE_DYNAMIC` (6) permite enviar imágenes y GIFs animados vía URL.\n",

                // GIF animado
                dynamic("https://media.giphy.com/media/26tn33aiTi1jkl6H6/giphy.gif", 2, 1, 0),

                // Imagen estática como dynamic
                dynamic("https://via.placeholder.com/400x300/4A90D9/fff?text=Dynamic+Image", 1, 1, 0),

                // GIF con loop
                dynamic("https://media.giphy.com/media/JIX9t2j0ZTN9S/giphy.gif", 2, 1, 3),

                table(
                    "Dynamic items enviados",
                    ["#", "Tipo", "URL", "Loop"],
                    [
                        ["1", "GIF (type=2)",   "giphy.com/26tn...", "✅"],
                        ["2", "IMAGE (type=1)", "placeholder 400x300", "⭔"],
                        ["3", "GIF (type=2)",   "giphy.com/JIX9...", "3x"],
                    ]
                ),

                "\n\n---\n\n> **NOTA:** El contenido Dynamic requiere URLs accesibles desde los CDN de Meta. Con URLs externas el resultado puede variar (puede mostrarse vacío o como enlace). Este test verifica que la estructura protobuf se envía correctamente.\n\n_Test Dynamic por IKAIBOT_"
            ], m)

            return console.log('[rt18] ✅ Test Dynamic enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt19 — Test InlineImage (tipo 3)
        //         Imágenes inline con texto y alineación
        // ─────────────────────────────────────────────────────
        if (command === 'rt19') {
            await sendRichVerified(conn, jid, [
                "# 🖼️ Test Inline Image ⭔ Imágenes con Texto\n\n⚠️ El tipo `AI_RICH_RESPONSE_INLINE_IMAGE` (3) permite enviar imágenes con texto descriptivo y diferentes alineaciones.\n",

                // Imagen alineada a la izquierda
                inlineImage(
                    "https://via.placeholder.com/300x200/28a745/fff?text=Left+Aligned",
                    "🖼 Imagen alineada a la izquierda (alignment=0)",
                    0, // LEADING_ALIGNED
                    "https://google.com"
                ),

                // Imagen alineada a la derecha
                inlineImage(
                    "https://via.placeholder.com/300x200/dc3545/fff?text=Right+Aligned",
                    "🖼 Imagen alineada a la derecha (alignment=1)",
                    1, // TRAILING_ALIGNED
                    "https://github.com"
                ),

                // Imagen centrada
                inlineImage(
                    "https://via.placeholder.com/400x250/007bff/fff?text=Center+Aligned",
                    "🖼 Imagen centrada (alignment=2)",
                    2, // CENTER_ALIGNED
                    "https://web.whatsapp.com"
                ),

                table(
                    "Inline Images enviadas",
                    ["#", "Alineación", "tapLinkUrl", "Enum"],
                    [
                        ["1", "Izquierda (Leading)", "google.com", "0"],
                        ["2", "Derecha (Trailing)",  "github.com", "1"],
                        ["3", "Centro (Center)",     "whatsapp.com", "2"],
                    ]
                ),

                "\n\n---\n\n> **NOTA:** Las imágenes inline requieren URLs accesibles desde los servidores de Meta. `tapLinkUrl` permite hacer la imagen clickeable como enlace.\n\n_Test InlineImage por IKAIBOT_"
            ], m)

            return console.log('[rt19] ✅ Test InlineImage enviado')
        }
        // ─────────────────────────────────────────────────────
        // .rt24 — InteractiveMessage con productImage + NativeFlow buttons
        // ─────────────────────────────────────────────────────
        if (command === 'rt24') {
            // Obtener imagen: del mensaje citado, o foto de perfil del bot
            let imageBuffer
            const quoted = m.quoted || m
            const mime = (quoted.msg || quoted)?.mimetype || ''

            if (/image/.test(mime)) {
                // Usar imagen del mensaje citado
                imageBuffer = await quoted.download()
            } else {
                // Intentar foto de perfil del bot
                try {
                    const ppUrl = await conn.profilePictureUrl(conn.user?.jid || conn.user?.id, 'image')
                    const res = await fetch(ppUrl)
                    imageBuffer = Buffer.from(await res.arrayBuffer())
                } catch {
                    // Fallback: imagen pública
                    const res = await fetch('https://i.imgur.com/8RKXAIV.jpeg')
                    imageBuffer = Buffer.from(await res.arrayBuffer())
                }
            }

            // Subir imagen al CDN de WhatsApp
            const prepared = await prepareWAMessageMedia(
                { image: imageBuffer },
                { upload: conn.waUploadToServer }
            )
            const imgMsg = prepared.imageMessage

            const senderNum = m.sender?.split('@')[0] || 'usuario'
            const botVersion = 'v2'
            const botMode = global.opts?.public ? 'Público' : 'Privado'

            await conn.relayMessage(
                jid,
                {
                    interactiveMessage: {
                        header: {
                            hasMediaAttachment: true,
                            productMessage: {
                                product: {
                                    productImage: {
                                        url: imgMsg.url,
                                        mimetype: imgMsg.mimetype || 'image/jpeg',
                                        fileSha256: imgMsg.fileSha256,
                                        fileLength: String(imgMsg.fileLength),
                                        height: imgMsg.height || 500,
                                        width: imgMsg.width || 500,
                                        mediaKey: imgMsg.mediaKey,
                                        fileEncSha256: imgMsg.fileEncSha256,
                                        directPath: imgMsg.directPath,
                                        mediaKeyTimestamp: String(imgMsg.mediaKeyTimestamp || Math.floor(Date.now() / 1000)),
                                        jpegThumbnail: imgMsg.jpegThumbnail || '',
                                    },
                                    title: 'JUST FOR FUN 🚩',
                                    description: '',
                                    currencyCode: '',
                                    retailerId: '',
                                    url: 'https://chat.whatsapp.com/KEJRc9UiNPkACwRXNVbOdO',
                                    productImageCount: 1,
                                },
                                businessOwnerJid: '0@s.whatsapp.net',
                            },
                        },
                        body: {
                            text: '*🌇 Hola buenas tardes* @' + senderNum + '\n\n"Sistema automático *(WhatsApp Bot)* que puede ayudar, buscar y obtener datos/información solo a través de `WhatsApp`.  *×͜×*"\n\n⭔ *Modo :* ' + botMode + '\n⭔ *Database :* RedisDB\n⭔ *CLI :* @bowie/addons\n⭔ *Cliente :* Baileys\n⭔ *Versión :* ' + botVersion + '\n\n🚩 Si encuentras un fallo o algo similar, *contacta con el creador.*',
                        },
                        footer: {
                            text: 'IkaiBot MD',
                        },
                        nativeFlowMessage: {
                            buttons: [
                                {
                                    name: 'single_select',
                                    buttonParamsJson: '{"has_multiple_buttons":true}',
                                },
                                {
                                    name: 'cta_url',
                                    buttonParamsJson: '{"display_text":"Bot Society","url":"https://chat.whatsapp.com/KEJRc9UiNPkACwRXNVbOdO","merchant_url":"https://chat.whatsapp.com/KEJRc9UiNPkACwRXNVbOdO","icon":"REVIEW"}',
                                },
                                {
                                    name: 'cta_url',
                                    buttonParamsJson: '{"display_text":"Official Page","url":"https://chat.whatsapp.com/KHTKOZvAahTKGZ3mNwdYzK","merchant_url":"https://chat.whatsapp.com/KHTKOZvAahTKGZ3mNwdYzK"}',
                                },
                                {
                                    name: 'quick_reply',
                                    buttonParamsJson: '{"display_text":"Bowie Statistics","id":".stats"}',
                                },
                                {
                                    name: 'single_select',
                                    buttonParamsJson: '{"title":"Ver menú disponible","sections":[{"rows":[{"title":"Administrator 🚩","description":"Contiene \"30\" comandos","id":".menu administrator"}]},{"highlight_label":"Más utilizado","rows":[{"title":"Ai 🚩","description":"Contiene \"5\" comandos","id":".menu ai"}]},{"rows":[{"title":"Audio Effects 🚩","description":"Contiene \"13\" comandos","id":".menu audio effects"}]},{"rows":[{"title":"Convert 🚩","description":"Contiene \"10\" comandos","id":".menu convert"}]},{"highlight_label":"Más utilizado","rows":[{"title":"Downloader 🚩","description":"Contiene \"20\" comandos","id":".menu downloader"}]},{"rows":[{"title":"Example 🚩","description":"Contiene \"11\" comandos","id":".menu example"}]},{"rows":[{"title":"Find Messages 🚩","description":"Contiene \"1\" comandos","id":".menu find messages"}]},{"rows":[{"title":"Ie Games 🚩","description":"Contiene \"3\" comandos","id":".menu ie games"}]},{"highlight_label":"Más utilizado","rows":[{"title":"Maker 🚩","description":"Contiene \"14\" comandos","id":".menu maker"}]},{"rows":[{"title":"Misc 🚩","description":"Contiene \"8\" comandos","id":".menu misc"}]},{"rows":[{"title":"Miscs 🚩","description":"Contiene \"1\" comandos","id":".menu miscs"}]},{"rows":[{"title":"Moderator 🚩","description":"Contiene \"2\" comandos","id":".menu moderator"}]},{"rows":[{"title":"Operator 🚩","description":"Contiene \"3\" comandos","id":".menu operator"}]},{"rows":[{"title":"Owner 🚩","description":"Contiene \"28\" comandos","id":".menu owner"}]},{"rows":[{"title":"Payloads 🚩","description":"Contiene \"4\" comandos","id":".menu payloads"}]},{"rows":[{"title":"Photofunia 🚩","description":"Contiene \"33\" comandos","id":".menu photofunia"}]},{"rows":[{"title":"Search 🚩","description":"Contiene \"4\" comandos","id":".menu search"}]},{"rows":[{"title":"Sticker Pack 🚩","description":"Contiene \"3\" comandos","id":".menu sticker pack"}]},{"rows":[{"title":"Storage Packs 🚩","description":"Contiene \"6\" comandos","id":".menu storage packs"}]},{"rows":[{"title":"User Info 🚩","description":"Contiene \"1\" comandos","id":".menu user info"}]},{"rows":[{"title":"Utilities 🚩","description":"Contiene \"11\" comandos","id":".menu utilities"}]}],"icon":"DEFAULT"}',
                                },
                            ],
                            messageParamsJson: '{"bottom_sheet":{"in_thread_buttons_limit":2,"divider_indices":[1,2,3,4,5,999],"list_title":"Selecciona lo que buscas","button_title":"Cmds 🚩"}}',
                        },
                        contextInfo: {
                            stanzaId: m.key?.id || '',
                            participant: m.key?.participant || m.key?.remoteJid || '',
                            quotedMessage: m.message || {},
                            mentionedJid: [m.sender || ''],
                        },
                    },
                },
                {
                    additionalNodes: [
                        {
                            tag: 'biz',
                            attrs: {},
                            content: [
                                {
                                    tag: 'interactive',
                                    attrs: {
                                        type: 'native_flow',
                                        v: '1',
                                    },
                                    content: [
                                        {
                                            tag: 'native_flow',
                                            attrs: {
                                                v: '9',
                                                name: 'mixed',
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            )

            return console.log('[rt24] ✅ InteractiveMessage con productImage dinámica enviado')
        }

        // ─────────────────────────────────────────────────────
        // .rt25 — Bienvenida IKAI BOT (interactiveMessage + productImage)
        // ─────────────────────────────────────────────────────
        if (command === 'rt25') {
            // Obtener imagen: citada, o foto del grupo/bot
            let imageBuffer
            const quoted = m.quoted || m
            const mime = (quoted.msg || quoted)?.mimetype || ''

            if (/image/.test(mime)) {
                imageBuffer = await quoted.download()
            } else {
                try {
                    const ppUrl = await conn.profilePictureUrl(jid, 'image')
                    const res = await fetch(ppUrl)
                    imageBuffer = Buffer.from(await res.arrayBuffer())
                } catch {
                    try {
                        const ppUrl = await conn.profilePictureUrl(conn.user?.jid || conn.user?.id, 'image')
                        const res = await fetch(ppUrl)
                        imageBuffer = Buffer.from(await res.arrayBuffer())
                    } catch {
                        const res = await fetch('https://i.imgur.com/8RKXAIV.jpeg')
                        imageBuffer = Buffer.from(await res.arrayBuffer())
                    }
                }
            }

            const prepared = await prepareWAMessageMedia(
                { image: imageBuffer },
                { upload: conn.waUploadToServer }
            )
            const imgMsg = prepared.imageMessage

            const senderNum = m.sender?.split('@')[0] || 'usuario'
            const groupName = await conn.getName?.(jid) || m.metadata?.subject || 'este grupo'
            let memberCount = '???'
            try { memberCount = (await conn.groupMetadata(jid))?.participants?.length || '???' } catch {}

            await conn.relayMessage(
                jid,
                {
                    interactiveMessage: {
                        header: {
                            hasMediaAttachment: true,
                            productMessage: {
                                product: {
                                    productImage: {
                                        url: imgMsg.url,
                                        mimetype: imgMsg.mimetype || 'image/jpeg',
                                        fileSha256: imgMsg.fileSha256,
                                        fileLength: String(imgMsg.fileLength),
                                        height: imgMsg.height || 500,
                                        width: imgMsg.width || 500,
                                        mediaKey: imgMsg.mediaKey,
                                        fileEncSha256: imgMsg.fileEncSha256,
                                        directPath: imgMsg.directPath,
                                        mediaKeyTimestamp: String(imgMsg.mediaKeyTimestamp || Math.floor(Date.now() / 1000)),
                                        jpegThumbnail: imgMsg.jpegThumbnail || '',
                                    },
                                    title: '✨ IKAI BOT MD By Liu ✨',
                                    description: '',
                                    currencyCode: '',
                                    retailerId: '',
                                    url: '',
                                    productImageCount: 1,
                                },
                                businessOwnerJid: '0@s.whatsapp.net',
                            },
                        },
                        body: {
                            text: '✨ *¡Bienvenid@!* @' + senderNum + '\n\nGracias por unirte a *' + groupName + '*\n\nSoy *IKAI BOT*, tu asistente automático de WhatsApp. Estoy aquí para ayudarte con múltiples funciones.\n\n⭔ *Miembros :* ' + memberCount + '\n⭔ *Versión :* v2',
                        },
                        footer: {
                            text: '_© IKAI BOT MD By Liu_',
                        },
                        nativeFlowMessage: {
                            buttons: [
                                {
                                    name: 'single_select',
                                    buttonParamsJson: '{"has_multiple_buttons":true}',
                                },
                                {
                                    name: 'cta_url',
                                    buttonParamsJson: '{"display_text":"\ud83d\udc65 Grupo","url":"https://chat.whatsapp.com/KEJRc9UiNPkACwRXNVbOdO","merchant_url":"https://chat.whatsapp.com/KEJRc9UiNPkACwRXNVbOdO","icon":"REVIEW"}',
                                },
                                {
                                    name: 'cta_url',
                                    buttonParamsJson: '{"display_text":"\ud83d\udce2 Canal","url":"https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I","merchant_url":"https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I","icon":"REVIEW"}',
                                },
                                {
                                    name: 'quick_reply',
                                    buttonParamsJson: '{"display_text":"\ud83d\udccb Men\u00fa Principal","id":".menu"}',
                                },
                            ],
                            messageParamsJson: '{"bottom_sheet":{"in_thread_buttons_limit":1,"divider_indices":[1,2,3],"list_title":"Opciones","button_title":"Ver m\u00e1s"}}',
                        },
                        contextInfo: {
                            stanzaId: m.key?.id || '',
                            participant: m.key?.participant || m.key?.remoteJid || '',
                            quotedMessage: m.message || {},
                            mentionedJid: [m.sender || ''],
                        },
                    },
                },
                {
                    additionalNodes: [
                        {
                            tag: 'biz',
                            attrs: {},
                            content: [
                                {
                                    tag: 'interactive',
                                    attrs: {
                                        type: 'native_flow',
                                        v: '1',
                                    },
                                    content: [
                                        {
                                            tag: 'native_flow',
                                            attrs: {
                                                v: '9',
                                                name: 'mixed',
                                            },
                                        },
                                    ],
                                },
                            ],
                        },
                    ],
                },
            )

            return console.log('[rt25] ✅ Bienvenida IKAI BOT enviada')
        }
    } catch (e) {
        console.error('[herramientas-richtest] Error:', e)
        m.reply(`❌ Ocurrió un error: ${e.message}`)
    }
}

function renderBar(value, max) {
    const pct = Math.min(value / max, 1)
    const filled = Math.round(pct * 10)
    const empty = 10 - filled
    return '█'.repeat(filled) + '░'.repeat(empty) + ' ' + Math.round(pct * 100) + '%'
}

// ══════════════════════════════════════════════════════════════
// 📌 METADATA
// ══════════════════════════════════════════════════════════════
handler.help = [
    'rt1 → Texto enriquecido (múltiples bloques)',
    'rt2 → Tablas nativas (con headers y múltiples tablas)',
    'rt3 → Código syntax highlighting (JS + Python + SQL)',
    'rt5 → Diagnóstico en tiempo real (tabla + código + barras)',
    'rt7 → Showcase completo (tipos funcionales)',
    'rt8 → Estado del bot con tablas dinámicas + barras de progreso',
    'rt9 → Rich + botMetadata + verification (inglés, original)',
    'rt10 → Bienvenida IKAIBOT (español, verificado)',
    'rt11 → Guía de formatos Markdown (español, verificado)',
    'rt12 → Estado del sistema en tiempo real (español, verificado)',
    'rt13 → SHOWCASE: todos los formatos + tabla + código (español, verificado)',
    'rt14 → 🧪 TEST HTML: demuestra que HTML NO se renderiza (prueba definitiva)',
    'rt16 → 🎠 Test ContentItems: Carousel y Reels (tipo 9)',
    'rt18 → 🎞️ Test Dynamic: imágenes y GIFs animados (tipo 6)',
    'rt19 → 🖼️ Test InlineImage: imágenes con texto y alineación (tipo 3)',
    'rt24 → 🛒 INTERACTIVE: productImage + NativeFlow buttons (interactiveMessage)',
    'rt25 → 🌟 BIENVENIDA IKAI: mensaje de bienvenida con productImage + NativeFlow',
]
handler.tags    = ['testeo']
handler.command = /^(rt[1-35-9]|rt1[0-46-9]|rt2[45])$/i

handler.group = true

export default handler
