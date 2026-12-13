/**
 * Baileys v7 Feature Wrappers
 * Módulo centralizado para features de Baileys v7 no aprovechadas.
 * Se integra con el socket via bind() o llamadas directas desde plugins.
 */

import { isVoipOwnerActive } from './voip-owner.js'

// ── Call Handling ────────────────────────────────────────────────────────────

const callHandlerBound = new WeakSet()

/**
 * Bind auto-reject call handler to a socket.
 * Rejects all incoming voice/video calls automatically.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {object} [options]
 * @param {boolean} [options.enabled=true] - Whether to auto-reject
 * @param {Function} [options.onCall] - Optional callback(callInfo) for logging
 */
export function bindCallHandler(conn, options = {}) {
    if (!conn?.ev || callHandlerBound.has(conn)) return
    callHandlerBound.add(conn)

    conn.ev.on('call', async (calls) => {
        // Cuando el Owner activó el modo VoIP de pruebas, CallManager gestiona la oferta
        // (acepta al Owner y rechaza al resto) para evitar doble rechazo/carrera.
        if (isVoipOwnerActive(conn)) return

        const enabled = global.db?.data?.settings?.antiCall !== false
        if (!enabled && !options.enabled) return

        for (const call of calls) {
            if (call.status !== 'offer') continue

            try {
                await conn.rejectCall(call.id, call.from)
                console.log(`[AntiCall] Llamada rechazada de ${call.from} (${call.isVideo ? 'video' : 'voz'})`)

                if (options.onCall) {
                    options.onCall(call)
                }

                // Notify caller
                try {
                    await conn.sendMessage(call.from, {
                        text: '⚠️ *Las llamadas están desactivadas en este bot.*\nUsa comandos de texto para interactuar.'
                    })
                } catch {}
            } catch (e) {
                console.error('[AntiCall] Error al rechazar llamada:', e.message)
            }
        }
    })
}

// ── Status / Stories ────────────────────────────────────────────────────────

/**
 * Publish a status/story update.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {object} content - Message content (text, image, video, etc.)
 * @param {object} [options]
 * @param {string[]} [options.statusJidList] - JIDs that can see the status
 * @param {string} [options.backgroundColor] - For text statuses
 * @param {number} [options.font] - Font type for text statuses (0-5)
 */
export async function sendStatus(conn, content, options = {}) {
    if (!conn?.sendMessage) {
        throw new Error('sendStatus: socket no válido')
    }

    const statusJidList = options.statusJidList || undefined
    const sendOptions = {
        statusJidList,
        backgroundColor: options.backgroundColor,
        font: options.font,
        ...options
    }

    // Clean non-sendMessage options
    delete sendOptions.statusJidList
    delete sendOptions.backgroundColor  
    delete sendOptions.font

    return await conn.sendMessage('status@broadcast', content, {
        statusJidList,
        backgroundColor: options.backgroundColor,
        font: options.font,
        ...sendOptions
    })
}

/**
 * Mark a status as viewed.
 * @param {import('@whiskeysockets/baileys').WASocket} conn  
 * @param {object} msgKey - The message key of the status to view
 * @param {string} senderJid - JID of the status sender
 */
export async function viewStatus(conn, msgKey, senderJid) {
    return await conn.readMessages([{
        remoteJid: 'status@broadcast',
        id: msgKey.id,
        participant: senderJid
    }])
}

// ── Message Edit ────────────────────────────────────────────────────────────

/**
 * Edit an already-sent message.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Chat JID
 * @param {object} oldKey - Key of the message to edit (must be fromMe)
 * @param {string} newText - New text content
 */
export async function editMessage(conn, jid, oldKey, newText) {
    if (!oldKey?.id) {
        throw new Error('editMessage: se requiere la key del mensaje original')
    }

    return await conn.sendMessage(jid, {
        edit: oldKey,
        text: newText
    })
}

// ── Labels (Business) ───────────────────────────────────────────────────────

/**
 * Add a label to a chat (WhatsApp Business).
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Chat JID
 * @param {string} labelId - Label ID to add
 */
export async function addChatLabel(conn, jid, labelId) {
    return await conn.chatModify({
        addChatLabel: { labelId: String(labelId) }
    }, jid)
}

/**
 * Remove a label from a chat (WhatsApp Business).
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Chat JID
 * @param {string} labelId - Label ID to remove
 */
export async function removeChatLabel(conn, jid, labelId) {
    return await conn.chatModify({
        removeChatLabel: { labelId: String(labelId) }
    }, jid)
}

// ── Disappearing Messages ───────────────────────────────────────────────────

/** Duration presets for disappearing messages */
export const DISAPPEARING_DURATIONS = {
    '24h': 86400,
    '7d': 604800,
    '90d': 7776000,
    'off': 0
}

/**
 * Set disappearing messages for a chat.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Chat JID
 * @param {number|string} duration - Duration in seconds, or preset key ('24h', '7d', '90d', 'off')
 */
export async function setDisappearing(conn, jid, duration) {
    const seconds = typeof duration === 'string'
        ? (DISAPPEARING_DURATIONS[duration] ?? 0)
        : Number(duration) || 0

    return await conn.sendMessage(jid, {
        disappearingMessagesInChat: seconds === 0 ? false : seconds
    })
}

// ── Newsletter Admin ────────────────────────────────────────────────────────

/**
 * Mute a newsletter/channel.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Newsletter JID
 */
export async function newsletterMute(conn, jid) {
    if (typeof conn.newsletterMute === 'function') {
        return await conn.newsletterMute(jid)
    }
    throw new Error('newsletterMute no disponible en este fork de Baileys')
}

/**
 * Unmute a newsletter/channel.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Newsletter JID
 */
export async function newsletterUnmute(conn, jid) {
    if (typeof conn.newsletterUnmute === 'function') {
        return await conn.newsletterUnmute(jid)
    }
    throw new Error('newsletterUnmute no disponible en este fork de Baileys')
}

/**
 * Follow a newsletter/channel.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Newsletter JID
 */
export async function newsletterFollow(conn, jid) {
    if (typeof conn.newsletterFollow === 'function') {
        return await conn.newsletterFollow(jid)
    }
    throw new Error('newsletterFollow no disponible en este fork de Baileys')
}

/**
 * Unfollow a newsletter/channel.
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {string} jid - Newsletter JID
 */
export async function newsletterUnfollow(conn, jid) {
    if (typeof conn.newsletterUnfollow === 'function') {
        return await conn.newsletterUnfollow(jid)
    }
    throw new Error('newsletterUnfollow no disponible en este fork de Baileys')
}

// ── Ghost Messages (Targeted Group Relay) ──────────────────────────────────
export { sendGhostToGroup, formatGhostContent } from './ghost.js'

// ── Status Mentions (Notifiable) ────────────────────────────────────────────

/**
 * Publica un estado/historia con mención directa a usuarios.
 * A diferencia de sendStatus(), esto genera una NOTIFICACIÓN en el chat
 * privado de cada usuario mencionado informándole que fue mencionado
 * en el estado del bot (via statusMentionMessage en el protocolo).
 *
 * Inspirado en el soporte nativo de statusMentionMessage de @itsliaaa/baileys.
 *
 * @param {import('@whiskeysockets/baileys').WASocket} conn
 * @param {object} content - Contenido del estado: { text }, { image: Buffer, caption }, { video: Buffer, caption }
 * @param {string[]} mentionJids - Lista de JIDs que recibirán la notificación de mención
 * @param {object} [options]
 * @param {string} [options.backgroundColor] - Color de fondo para estados de texto (hex, ej: '#FF5733')
 * @param {number} [options.font] - Tipo de fuente para estados de texto (0-5)
 * @param {string[]} [options.statusJidList] - JIDs adicionales que pueden ver el estado
 *
 * @example
 * // Texto con mención
 * await sendStatusMention(conn, { text: '🏆 Felicidades @user!' }, ['51999999999@s.whatsapp.net'])
 *
 * // Imagen con mención
 * await sendStatusMention(conn, { image: buffer, caption: '¡@user ganó!' }, ['51999999999@s.whatsapp.net'])
 */
export async function sendStatusMention(conn, content, mentionJids = [], options = {}) {
    if (!conn?.sendMessage) {
        throw new Error('sendStatusMention: socket no válido')
    }

    if (!Array.isArray(mentionJids) || mentionJids.length === 0) {
        throw new Error('sendStatusMention: se requiere al menos un JID para mencionar')
    }

    // Normalizar JIDs (asegurar formato correcto)
    const jids = mentionJids.map(j => {
        if (typeof conn.decodeJid === 'function') {
            return conn.decodeJid(j) || j
        }
        return j
    }).filter(Boolean)

    // Construir la lista de visibilidad: los mencionados + cualquier JID adicional
    const statusJidList = [
        ...new Set([
            ...jids,
            ...(options.statusJidList || [])
        ])
    ]

    // Inyectar contextInfo con mentionedJid + statusMentionMessage
    // statusMentionMessage es el payload del protocolo que dispara la
    // notificación "Te mencionaron en un estado" en el chat del usuario
    const contextInfo = {
        mentionedJid: jids,
        statusMentionMessage: {
            // Apuntar al primer mencionado como destinatario principal
            // WhatsApp envía la notificación a todos los mentionedJid
            remoteJid: jids[0]
        }
    }

    // Combinar contextInfo con el contenido
    const enhancedContent = { ...content }

    // Inyectar contextInfo según el tipo de contenido
    if (enhancedContent.text != null) {
        enhancedContent.contextInfo = {
            ...(enhancedContent.contextInfo || {}),
            ...contextInfo
        }
    } else if (enhancedContent.image || enhancedContent.video) {
        // Para media, contextInfo va en el nivel del contenido
        enhancedContent.contextInfo = {
            ...(enhancedContent.contextInfo || {}),
            ...contextInfo
        }
    }

    return await conn.sendMessage('status@broadcast', enhancedContent, {
        statusJidList,
        backgroundColor: options.backgroundColor,
        font: options.font,
    })
}

