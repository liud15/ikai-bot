import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { proto, generateWAMessageFromContent } from 'baileys';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Cache en memoria del HTML de Mario 3 para respuesta instantánea
let cachedMario3Html = null;

/**
 * Marca de forma idempotente `proto.BotMetadata` (en `protococktail@3` / Baileys >=7.2.0
 * `botGroupMetadata` [Tag 35] y `botRenderingConfigMetadata` [Tag 36] ya son nativos).
 * Se conserva la exportación por compatibilidad con plugins y generadores existentes.
 *
 * @param {object} targetProto - Objeto proto de baileys
 */
export function patchBaileysForBotMetadata(targetProto) {
    const BM = targetProto?.BotMetadata;
    if (!BM || BM._hasBotMetadataPatch) return;
    BM._hasBotMetadataPatch = true;
}

// Aplicar parche automáticamente al cargar el módulo
patchBaileysForBotMetadata(proto);

/**
 * Obtiene el código HTML de Super Mario Bros 3 desde el archivo asset.
 * @returns {string} Código HTML completo del juego
 */
export function getMario3Html() {
    if (!cachedMario3Html) {
        const filePath = path.join(__dirname, '../src/assets/mario3.html');
        if (fs.existsSync(filePath)) {
            cachedMario3Html = fs.readFileSync(filePath, 'utf8');
        } else {
            throw new Error(`Archivo mario3.html no encontrado en: ${filePath}`);
        }
    }
    return cachedMario3Html;
}

/**
 * Construye la estructura JSON de respuesta unificada (Unified Response)
 * que WhatsApp Meta AI utiliza para renderizar vistas web interactivas (WebView).
 *
 * @param {object} params
 * @param {string} [params.id] - Identificador único de respuesta
 * @param {string} [params.buttonText] - Texto del botón en la burbuja de chat
 * @param {string} [params.tabHeader] - Título en la pestaña del bottom sheet
 * @param {string} params.htmlPayload - Código HTML, CSS y JS a renderizar
 * @param {string} [params.url] - URL base
 * @param {string[]} [params.trustedSources] - Fuentes confiables
 * @returns {object} Objeto listo para ser serializado como Buffer JSON
 */
export function buildUnifiedPayload({
    id = `html-${Date.now()}`,
    buttonText = 'CLICK AQUÍ PARA ABRIR',
    tabHeader = 'Vista Interactiva',
    htmlPayload = '<h1>Hola Mundo</h1>',
    url = 'https://whatsapp.com',
    trustedSources = ['example.com']
} = {}) {
    return {
        response_id: id,
        sections: [
            {
                __typename: 'GenAIUnifiedResponseSection',
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIBotProgressStatusPrimitive',
                        title: buttonText,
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
                                tab_header: tabHeader,
                                sections: [
                                    {
                                        __typename: 'GenAIUnifiedResponseSection',
                                        view_model: {
                                            __typename: 'GenAISingleLayoutViewModel',
                                            primitive: {
                                                __typename: 'GenAIaeacdsnwHtmlPrimitive',
                                                payload: htmlPayload,
                                                url,
                                                trusted_sources: trustedSources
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
    };
}

/**
 * Construye el payload completo de mensaje WhatsApp con botForwardedMessage,
 * botMetadata y richResponseMessage para renderizado HTML nativo vía Meta AI.
 *
 * @param {object} params
 * @param {string} [params.id] - ID de respuesta
 * @param {string} [params.title] - Título en fuentes y citaciones
 * @param {string} [params.subtitle] - Texto mostrado en la burbuja de WhatsApp
 * @param {string} [params.buttonText] - Texto del botón de acción
 * @param {string} [params.tabHeader] - Encabezado en el WebView
 * @param {string} params.htmlPayload - Código HTML/CSS/JS ejecutable
 * @param {string} [params.botFbid] - FBID de la persona Meta AI
 * @param {string} [params.sourceTitle] - Título de la fuente citada
 * @returns {object} Estructura de mensaje compatible con proto.Message
 */
export function buildMetaAiHtmlMessage({
    id = `meta-ai-${Date.now()}`,
    title = 'Contenido Interactivo',
    subtitle = '🍄 Super Mario Bros. 3 🎮',
    buttonText = 'CLICK AQUI Jugar Mario Bros. 3',
    tabHeader = '🍄 Super Mario Bros. 3',
    htmlPayload = '',
    botFbid = '867051314767696',
    sourceTitle = 'Super Mario Bros. 3'
} = {}) {
    // Asegurar que el parche de BotMetadata esté activo
    patchBaileysForBotMetadata(proto);

    const unifiedObj = buildUnifiedPayload({
        id,
        buttonText,
        tabHeader,
        htmlPayload
    });

    const unifiedBuffer = Buffer.from(JSON.stringify(unifiedObj), 'utf8');

    return {
        messageContextInfo: {
            threadId: [],
            deviceListMetadata: {
                senderKeyIndexes: [],
                recipientKeyIndexes: []
            },
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: 'Meta AI',
                capabilityMetadata: {
                    capabilities: new Array(50).fill(0)
                },
                richResponseSourcesMetadata: {
                    sources: [
                        {
                            provider: 0,
                            sourceQuery: '',
                            citationNumber: 1,
                            sourceTitle: sourceTitle || title
                        }
                    ]
                },
                botResponseId: id,
                verificationMetadata: {
                    proofs: [
                        {
                            certificateChain: [Buffer.alloc(0), Buffer.alloc(0)],
                            version: 1,
                            useCase: 1,
                            signature: Buffer.alloc(0)
                        }
                    ]
                },
                botMessageOriginMetadata: {
                    origins: []
                },
                botGroupMetadata: {
                    participantsMetadata: [
                        {
                            botFbid: botFbid
                        }
                    ]
                },
                botRenderingConfigMetadata: {
                    bloksVersioningId: 'b2283ed77b26a6c0456f43d90a7d192ee508374aa31695e4774216ea5bb0700a85f4b064167acdc3275b48d195da42ba2f458fd15fc8445e69c2a874c2834406',
                    pixelDensity: 1.7000000476837158
                }
            }
        },
        botForwardedMessage: {
            message: {
                richResponseMessage: {
                    submessages: [
                        {
                            messageType: 2,
                            messageText: subtitle
                        }
                    ],
                    messageType: 1,
                    unifiedResponse: {
                        data: unifiedBuffer
                    },
                    contextInfo: {
                        stanzaId: `MARIO3-${Date.now()}`,
                        participant: '13135550002@s.whatsapp.net',
                        quotedMessage: {
                            contactMessage: {
                                displayName: `WhatsApp Business 🔵\nContacto: Meta AI:\n${title}`,
                                vcard: 'BEGIN:VCARD\nVERSION:3.0\nN;CHARSET=UTF-8:;Meta AI;;;;\nFN;CHARSET=UTF-8:Meta AI\nTEL;waid=13135550002:+1 313 555 0002\nEND:VCARD'
                            }
                        },
                        remoteJid: 'status@broadcast',
                        forwardingScore: 1,
                        isForwarded: true,
                        expiration: 0,
                        forwardOrigin: 4,
                        botMessageSharingInfo: {
                            botEntryPointOrigin: 0,
                            forwardScore: 1
                        }
                    }
                }
            }
        }
    };
}

/**
 * Envía un mensaje con renderizado HTML interactivo (WebView nativo) a través de Baileys.
 *
 * @param {object} conn - Instancia de conexión Baileys
 * @param {string} jid - Destino (usuario o grupo)
 * @param {object} options - Opciones de contenido
 * @param {object} [relayOpts] - Opciones adicionales para relayMessage
 * @returns {Promise<any>}
 */
export async function sendMetaAiHtml(conn, jid, options = {}, relayOpts = {}) {
    const rawMsg = buildMetaAiHtmlMessage(options);
    const msg = generateWAMessageFromContent(jid, rawMsg, {
        userJid: conn.user?.id,
        ...relayOpts
    });

    return await conn.relayMessage(jid, msg.message, {
        messageId: msg.key.id,
        ...relayOpts
    });
}

/**
 * Envía el juego interactivo Super Mario Bros 3 listo para jugar dentro de WhatsApp.
 *
 * @param {object} conn - Conexión de Baileys
 * @param {string} jid - JID del chat
 * @param {object} [customOpts] - Sobrescrituras opcionales de títulos o textos
 * @returns {Promise<any>}
 */
export async function sendMario3(conn, jid, customOpts = {}) {
    const htmlPayload = getMario3Html();
    const id = `mario3-${Date.now()}`;

    return await sendMetaAiHtml(conn, jid, {
        id,
        title: 'Super Mario Bros. 3',
        subtitle: '🍄 Super Mario Bros. 3 🎮',
        buttonText: 'CLICK AQUI Jugar Mario Bros. 3',
        tabHeader: '🍄 Super Mario Bros. 3',
        htmlPayload,
        sourceTitle: 'Super Mario Bros. 3',
        ...customOpts
    });
}

export default {
    patchBaileysForBotMetadata,
    getMario3Html,
    buildUnifiedPayload,
    buildMetaAiHtmlMessage,
    sendMetaAiHtml,
    sendMario3
};
