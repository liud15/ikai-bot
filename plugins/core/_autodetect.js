// ═════════════════════════════════════════════════════════════════════════════
// DETECTOR DE CAMBIOS DE GRUPO — Compatible con Baileys 7.0.0-rc14
// ═════════════════════════════════════════════════════════════════════════════

import { coordinateGroupAction, isUserJid, stripDevice } from '../../lib/group-routing.js'

const BaileysRaw = await import('baileys')
const BaileysModule = BaileysRaw.default
    ? { ...BaileysRaw, ...BaileysRaw.default }
    : { ...BaileysRaw }

const WAMessageStubType =
    BaileysModule.WAMessageStubType ||
    BaileysModule.proto?.WebMessageInfo?.StubType ||
    {}

const DEFAULT_GROUP_IMAGE =
    'https://files.catbox.moe/xr2m6u.jpg'

function asString(value) {
    return typeof value === 'string'
        ? value.trim()
        : ''
}

// ── Parsea stub parameters de Baileys v7 ─────────────────────────────────
// Baileys v7 envía los participantes como JSON stringificado:
//   '{"id":"206034597613621@lid","phoneNumber":"51903109659","admin":null}'
// Esta función extrae el JID real (phoneNumber → @s.whatsapp.net, o id como fallback)
function parseStubParam(raw) {
    if (!raw || typeof raw !== 'string') return raw || ''
    try {
        const obj = JSON.parse(raw)
        if (obj && typeof obj === 'object') {
            // Preferir phoneNumber (número real) sobre id (que suele ser LID)
            let jid = obj.phoneNumber || obj.id || null
            if (jid && !jid.includes('@')) jid += '@s.whatsapp.net'
            return jid || ''
        }
    } catch {
        // No es JSON → es un JID directo (formato antiguo de Baileys)
    }
    return raw
}

// Resuelve un LID (@lid) a número de teléfono (@s.whatsapp.net)
// Busca en: 1) participantes del grupo, 2) db.lidmap
function resolveLidToPhone(jid, groupMetadata) {
    if (!jid) return ''
    const cleanJid = stripDevice(jid)
    if (!cleanJid.endsWith('@lid')) return cleanJid

    // 1) Buscar en participantes del grupo actual
    if (Array.isArray(groupMetadata?.participants)) {
        const participant = groupMetadata.participants.find(p =>
            p && (
                stripDevice(p.id || '') === cleanJid ||
                stripDevice(p.lid || '') === cleanJid
            )
        )
        if (participant?.phoneNumber) {
            const pn = participant.phoneNumber
            return stripDevice(pn.includes('@') ? pn : pn + '@s.whatsapp.net')
        }
        // Si el participant tiene id con @s.whatsapp.net, usar ese
        if (participant?.id?.endsWith('@s.whatsapp.net')) {
            return stripDevice(participant.id)
        }
    }

    // 2) Buscar en lidmap de la base de datos
    const lidKey = cleanJid.split('@')[0]
    const pn = global.db?.data?.lidmap?.[cleanJid] || global.db?.data?.lidmap?.[lidKey]
    if (pn) return stripDevice(pn.includes('@') ? pn : pn + '@s.whatsapp.net')

    return cleanJid // Retornar el LID si no se pudo resolver
}

function getStubParameters(m) {
    return Array.isArray(m?.messageStubParameters)
        ? m.messageStubParameters
            .map(parseStubParam)  // Parsear JSON de Baileys v7
            .filter(Boolean)
        : []
}

function getTargetJids(parameters = []) {
    return parameters.filter(isUserJid)
}

function getActorJid(m) {
    const chatJid = stripDevice(asString(m?.chat))
    const rawCandidates = [
        asString(m?.key?.participantAlt),
        asString(m?.key?.participant),
        asString(m?.participant),
        asString(m?.sender),
    ]
    const candidates = rawCandidates.filter(cand => {
        if (!isUserJid(cand)) return false
        return !chatJid || stripDevice(cand) !== chatJid
    })
    if (candidates.length === 0) return ''

    // Preferir JID numérico real (@s.whatsapp.net) sobre @lid cuando ambos estén presentes
    const pnCandidate = candidates.find(cand => cand.endsWith('@s.whatsapp.net'))
    return pnCandidate || candidates[0]
}

// mentionTag con resolución LID → número de teléfono
function mentionTag(jid, groupMetadata, fallback = 'Usuario') {
    if (!isUserJid(jid)) return fallback

    // Si es LID, intentar resolver a número de teléfono
    const resolved = resolveLidToPhone(jid, groupMetadata)
    const user = resolved.split('@')[0].split(':')[0]

    return user ? `@${user}` : fallback
}

function uniqueMentions(values = []) {
    return [
        ...new Set(
            values
                .filter(isUserJid)
                .map(stripDevice)
        )
    ]
}

function getStubName(type) {
    return (
        WAMessageStubType?.[type] ||
        `UNKNOWN_STUB_${type}`
    )
}

function logIncompleteStub(m, reason) {
    console.warn('[autodetect] Stub incompleto:', {
        reason,
        chat: m?.chat,
        sender: m?.sender,
        messageStubType: m?.messageStubType,
        messageStubParameters: m?.messageStubParameters,
        type: getStubName(m?.messageStubType)
    })
}

const HANDLED_DETECT_STUBS = new Set([21, 22, 23, 25, 26, 29, 30])

let handler = m => m

handler.before = async function (
    m,
    {
        conn,
        groupMetadata,
        participants,
        claimGroupAction
    }
) {
    const stubType = Number(m?.messageStubType)

    if (
        !Number.isFinite(stubType) ||
        stubType <= 0 ||
        !m?.isGroup ||
        !m?.chat
    ) {
        return
    }

    const chat =
        global.db?.data?.chats?.[m.chat] ||
        {}

    const isConfiguredDetect = Boolean(
        (chat.detect && HANDLED_DETECT_STUBS.has(stubType)) ||
        (chat.detect2 && stubType === 27)
    )
    if (!isConfiguredDetect) {
        if (stubType === 2) return
        return
    }

    const effectiveMetadata =
        Array.isArray(groupMetadata?.participants) && groupMetadata.participants.length > 0
            ? groupMetadata
            : (global.groupMetadataCache?.get?.(m.chat) || conn?.chats?.[m.chat]?.metadata || groupMetadata)

    const parameters = getStubParameters(m)
    const firstParameter = parameters[0] || ''
    const targetJids = getTargetJids(parameters).map(jid => resolveLidToPhone(jid, effectiveMetadata))

    // Validar stubs que requieren participante ANTES de reclamar el evento entre bots
    if ((stubType === 27 || stubType === 29 || stubType === 30) && !targetJids[0]) {
        logIncompleteStub(
            m,
            stubType === 27
                ? 'El evento de ingreso no incluyó participantes.'
                : stubType === 29
                    ? 'El evento de ascenso no incluyó el JID del participante.'
                    : 'El evento de descenso no incluyó el JID del participante.'
        )
        return
    }

    // Coordinación multi-bot: solo el bot elegido del grupo responde al cambio
    const shouldRespond = typeof claimGroupAction === 'function'
        ? await claimGroupAction({ scope: 'autodetect' })
        : Boolean((await coordinateGroupAction({
            m,
            conn,
            participants,
            groupMetadata: effectiveMetadata,
            chatData: chat,
            scope: 'autodetect',
        }))?.shouldProceed)
    if (!shouldRespond) return

    // Resolver actor (quien ejecutó la acción; nunca debe caer al JID del grupo)
    const actorJidRaw = getActorJid(m)
    const actorJid = actorJidRaw ? resolveLidToPhone(actorJidRaw, effectiveMetadata) : ''
    const actorTag = mentionTag(actorJid, effectiveMetadata, 'El sistema')
    const actorMentions = uniqueMentions([actorJid])

    /*
     * Los mensajes stub normalmente no contienen m.message.
     * Por eso se envían sin { quoted: m }.
     */

    if (chat.detect && stubType === 21) {
        const newSubject =
            firstParameter ||
            effectiveMetadata?.subject ||
            'Nombre no disponible'

        const text =
            `${actorTag} ha cambiado el nombre del grupo.\n\n` +
            `> ✦ Ahora el grupo se llama:\n` +
            `> *${newSubject}*.`

        return conn.sendMessage(
            m.chat,
            {
                text,
                mentions: actorMentions
            }
        )
    }

    if (chat.detect && stubType === 22) {
        const pp =
            await conn
                .profilePictureUrl(m.chat, 'image')
                .catch(() => null) ||
            DEFAULT_GROUP_IMAGE

        const caption =
            `Se ha cambiado la imagen del grupo.\n\n` +
            `> ✦ Acción realizada por:\n` +
            `> » ${actorTag}`

        const mediaContent = {
            image: {
                url: pp
            },
            caption,
            mentions: actorMentions
        }

        try {
            if (typeof conn.sendMessageQueued === 'function') {
                return await conn.sendMessageQueued(
                    m.chat,
                    mediaContent,
                    {},
                    {
                        label: 'autodetect:group-photo',
                        minGapMs: 5_000,
                        maxRetries: 0
                    }
                )
            }

            return await conn.sendMessage(
                m.chat,
                mediaContent
            )
        } catch (error) {
            console.warn(
                '[autodetect] No se pudo adjuntar la imagen del grupo:',
                error?.message || error
            )

            return conn.sendMessage(
                m.chat,
                {
                    text: caption,
                    mentions: actorMentions
                }
            )
        }
    }

    if (chat.detect && stubType === 23) {
        const text =
            `El enlace del grupo ha sido restablecido.\n\n` +
            `> ✦ Acción realizada por:\n` +
            `> » ${actorTag}`

        return conn.sendMessage(
            m.chat,
            {
                text,
                mentions: actorMentions
            }
        )
    }

    if (chat.detect && stubType === 25) {
        const adminsOnly =
            firstParameter.toLowerCase() === 'on'

        const text =
            `${actorTag} ha permitido que ` +
            `${adminsOnly ? 'solo los administradores' : 'todos'} ` +
            `puedan configurar el grupo.`

        return conn.sendMessage(
            m.chat,
            {
                text,
                mentions: actorMentions
            }
        )
    }

    if (chat.detect && stubType === 26) {
        const closed =
            firstParameter.toLowerCase() === 'on'

        const text =
            `El grupo ha sido ` +
            `${closed ? '*cerrado 🔒*' : '*abierto 🔓*'} ` +
            `por ${actorTag}.\n\n` +
            `> ✦ Ahora ` +
            `${closed ? '*solo los administradores*' : '*todos*'} ` +
            `pueden enviar mensajes.`

        return conn.sendMessage(
            m.chat,
            {
                text,
                mentions: actorMentions
            }
        )
    }

    if (chat.detect2 && stubType === 27) {
        if (targetJids.length === 0) {
            logIncompleteStub(
                m,
                'El evento de ingreso no incluyó participantes.'
            )
            return
        }

        const subject =
            effectiveMetadata?.subject ||
            'Grupo'

        const joinedTags =
            targetJids
                .map(jid => mentionTag(jid, effectiveMetadata))
                .join(', ')

        const acceptedByLine = actorJid
            ? `\n\n> ◦ ✦ Aceptado por: ${actorTag}`
            : ''

        const text =
            `Ha llegado un nuevo participante al grupo.\n\n` +
            `> ◦ ✐ Grupo: *${subject}*\n\n` +
            `> ◦ ⚘ Bienvenido/a: ${joinedTags}` +
            acceptedByLine

        return conn.sendMessage(
            m.chat,
            {
                text,
                mentions: uniqueMentions([
                    actorJid,
                    ...targetJids
                ])
            }
        )
    }

    if (chat.detect && stubType === 29) {
        const targetJid = targetJids[0]

        if (!targetJid) {
            logIncompleteStub(
                m,
                'El evento de ascenso no incluyó el JID del participante.'
            )
            return
        }

        const text =
            `${mentionTag(targetJid, effectiveMetadata)} ahora es administrador del grupo.\n\n` +
            `> ✦ Acción realizada por:\n` +
            `> » ${actorTag}`

        return conn.sendMessage(
            m.chat,
            {
                text,
                mentions: uniqueMentions([
                    actorJid,
                    targetJid
                ])
            }
        )
    }

    if (chat.detect && stubType === 30) {
        const targetJid = targetJids[0]

        if (!targetJid) {
            logIncompleteStub(
                m,
                'El evento de descenso no incluyó el JID del participante.'
            )
            return
        }

        const text =
            `${mentionTag(targetJid, effectiveMetadata)} dejó de ser administrador del grupo.\n\n` +
            `> ✦ Acción realizada por:\n` +
            `> » ${actorTag}`

        return conn.sendMessage(
            m.chat,
            {
                text,
                mentions: uniqueMentions([
                    actorJid,
                    targetJid
                ])
            }
        )
    }

    /*
     * Stub 2 suele representar contenido ausente o un fallo temporal de
     * descifrado. No debe tratarse como un cambio de configuración del grupo.
     */
    if (stubType === 2) {
        return
    }

    console.log('[autodetect] Stub no manejado:', {
        messageStubType: stubType,
        messageStubParameters: parameters,
        type: getStubName(stubType)
    })
}

export default handler