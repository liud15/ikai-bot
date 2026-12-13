/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                      grupo-fakemsg.js                            ║
 * ║  Adaptación del fakemsg de Nixel al framework IKAI BOT.          ║
 * ║  Usa las extensiones de relayMessage (editKey, revoke, string).  ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import { resolveLidToRealJid, decodeJid } from '../../lib/utils.js'

const sleep = (ms) => new Promise(resolve => setTimeout(resolve, ms))

function extractMsgId(res) {
    if (!res) return ''
    if (typeof res === 'string') return res
    return res.key?.id || res.id || ''
}

function jidDigits(jid) {
    return String(jid || '').replace(/@.*/, '').split(':')[0].replace(/[^0-9]/g, '')
}

function findParticipantByJid(participants, targetJid) {
    if (!Array.isArray(participants) || !targetJid) return null
    const cleanTarget = decodeJid(targetJid) || String(targetJid)
    const targetDigits = jidDigits(cleanTarget)
    return participants.find(p => {
        if (!p) return false
        const ids = [p.id, p.lid, p.phoneNumber].filter(Boolean)
        return ids.some(raw => {
            const clean = decodeJid(raw) || String(raw)
            return clean === cleanTarget || (targetDigits && jidDigits(clean) === targetDigits)
        })
    }) || null
}

async function resolveTargetOwnerStatus(quotedSender, m, conn, participants) {
    const ownerNums = new Set(
        (global.owner || [])
            .map(o => String(Array.isArray(o) ? o[0] : o || '').replace(/[^0-9]/g, ''))
            .filter(Boolean)
    )
    const cleanNum = jidDigits(quotedSender)
    if (cleanNum && ownerNums.has(cleanNum)) {
        return { isTargetOwner: true, displayNum: cleanNum }
    }

    if (quotedSender && quotedSender.endsWith('@lid')) {
        const participant = findParticipantByJid(participants, quotedSender)
        const pDigits = jidDigits(participant?.phoneNumber)
        if (pDigits && ownerNums.has(pDigits)) {
            return { isTargetOwner: true, displayNum: pDigits }
        }
        try {
            const resolvedPn = await resolveLidToRealJid(quotedSender, m.chat, conn)
            const resolvedDigits = jidDigits(resolvedPn)
            if (resolvedDigits && ownerNums.has(resolvedDigits)) {
                return { isTargetOwner: true, displayNum: resolvedDigits }
            }
        } catch {}
    }

    return { isTargetOwner: false, displayNum: cleanNum }
}

async function checkQuotedFromBot(quotedSender, mQuoted, m, conn) {
    if (mQuoted?.fromMe) return true
    const botJids = [
        conn?.user?.id,
        conn?.user?.jid,
        conn?.user?.lid,
        conn?.authState?.creds?.me?.id,
        conn?.authState?.creds?.me?.lid,
    ].filter(Boolean)

    const cleanQuoted = decodeJid(quotedSender) || quotedSender
    const quotedDigits = jidDigits(cleanQuoted)
    for (const bj of botJids) {
        const cleanBot = decodeJid(bj) || String(bj)
        if (cleanQuoted && cleanQuoted === cleanBot) return true
        if (quotedDigits && quotedDigits === jidDigits(cleanBot)) return true
    }

    if (cleanQuoted && cleanQuoted.endsWith('@lid')) {
        try {
            const resolvedPn = await resolveLidToRealJid(cleanQuoted, m.chat, conn)
            const resolvedDigits = jidDigits(resolvedPn)
            if (resolvedDigits && botJids.some(bj => jidDigits(bj) === resolvedDigits)) {
                return true
            }
        } catch {}
    }
    return false
}

function collectFakeMentions(cleanText, m, participants, groupMetadata, conn) {
    const preferLid = groupMetadata?.addressingMode === 'lid'
    const rawTokens = cleanText.match(/@(\d{5,20})/g) || []
    const tokensSet = new Set(rawTokens.map(t => t.slice(1)))
    const resolved = new Set()

    for (const jid of (m.mentionedJid || [])) {
        const d = jidDigits(jid)
        if (d && tokensSet.has(d)) {
            resolved.add(decodeJid(jid) || jid)
        }
    }

    for (const digits of tokensSet) {
        const participant = Array.isArray(participants)
            ? participants.find(p =>
                [p?.id, p?.lid, p?.phoneNumber].some(val => val && jidDigits(val) === digits)
            )
            : null
        if (participant) {
            const chosen = preferLid
                ? (participant.lid || participant.id)
                : (participant.id || participant.lid)
            if (chosen) {
                resolved.add(decodeJid(chosen) || chosen)
                continue
            }
        }
        const hasExisting = Array.from(resolved).some(r => jidDigits(r) === digits)
        if (!hasExisting && typeof conn.parseMention === 'function') {
            for (const parsed of conn.parseMention(`@${digits}`)) {
                resolved.add(decodeJid(parsed) || parsed)
            }
        }
    }

    return Array.from(resolved)
}

let handler = async (m, { conn, text, isOwner, isBotAdmin, participants, groupMetadata, usedPrefix, command }) => {
    if (!m.isGroup) {
        return m.reply('🕐 Este comando solo funciona en grupos.')
    }

    if (!m.quoted) {
        return m.reply(`🕐 Debes responder al mensaje de un usuario.\n\n*Ejemplo:* ${usedPrefix + command} Hola a todos`)
    }

    const stanzaId = m.quoted.id || m.quoted.key?.id || m.quoted.vM?.key?.id || ''
    if (!stanzaId) {
        return m.reply('🕐 No se pudo obtener el ID del mensaje citado. Responde a un mensaje válido.')
    }

    if (m.quoted.chat === 'status@broadcast' || (m.quoted.chat && m.quoted.chat !== m.chat)) {
        return m.reply('🕐 El mensaje citado debe pertenecer a este mismo grupo.')
    }

    const cleanText = typeof text === 'string' ? text.trim() : ''
    if (!cleanText) {
        return m.reply(`🕐 Debes escribir un texto.\n\n*Uso:* ${usedPrefix + command} <texto>`)
    }

    if (cleanText.length > 4096) {
        return m.reply('🕐 El texto supera el límite permitido de 4096 caracteres.')
    }

    // Owner ByPass — proteger mensajes de owners (PN y LID)
    const quotedSender = decodeJid(m.quoted.sender || '') || m.quoted.sender || ''
    const { isTargetOwner, displayNum } = await resolveTargetOwnerStatus(quotedSender, m, conn, participants)
    if (isTargetOwner && !isOwner) {
        const mentionTarget = quotedSender ? [quotedSender] : []
        return conn.reply(m.chat, `🕐 @${displayNum} Owner ByPass.`, m, { mentions: mentionTarget })
    }

    const isQuotedFromBot = await checkQuotedFromBot(quotedSender, m.quoted, m, conn)
    const canDeleteCommand = Boolean(m.fromMe || m.key?.fromMe || isBotAdmin)
    const mentionedJid = collectFakeMentions(cleanText, m, participants, groupMetadata, conn)

    let tempId1 = ''
    try {
        // Paso 1: Enviar temporal con isGroupStatus citando m mientras aún existe
        const tempRes = await conn.relayMessage(
            m.chat,
            {
                extendedTextMessage: {
                    text: '',
                    contextInfo: {
                        isGroupStatus: true,
                    },
                },
            },
            {
                quote: m,
            }
        )
        tempId1 = extractMsgId(tempRes)
        if (!tempId1) {
            throw new Error('No se recibió ID para el mensaje temporal inicial.')
        }

        await sleep(350)

        // Paso 2: Editar el temporal con el texto falso usando stanzaId
        const tempRes2 = await conn.relayMessage(m.chat, cleanText, {
            id: stanzaId,
            editKey: {
                remoteJid: m.chat,
                fromMe: true,
                id: tempId1,
            },
            contextInfo: {
                isGroupStatus: false,
                ...(mentionedJid.length ? { mentionedJid } : {}),
            },
        })
        const tempId2 = extractMsgId(tempRes2) || stanzaId

        // Esperar lo suficiente para evitar StatusRevokeDelay / status-revoke-drop en WA
        await sleep(650)

        // Paso 3a: Revocar tempId1 específicamente como estado de grupo (<meta is_group_status="true" origin="group_status"/>)
        await conn.relayMessage(m.chat, {
            type: 'revoke',
            isGroupStatus: true,
            target: {
                remoteJid: m.chat,
                id: tempId1,
                fromMe: true,
            },
        })

        await sleep(250)

        // Paso 3b: Limpieza estándar de respaldo (chat/edit state), tempId2 y comando original
        const cleanupTasks = [
            conn.relayMessage(m.chat, {
                type: 'revoke',
                target: {
                    remoteJid: m.chat,
                    id: tempId1,
                    fromMe: true,
                },
            }),
        ]

        // Evitar destruir el mensaje citado si pertenece al propio bot
        if (tempId2 && tempId2 !== tempId1 && (!isQuotedFromBot || tempId2 !== stanzaId)) {
            cleanupTasks.push(
                conn.relayMessage(m.chat, {
                    type: 'revoke',
                    target: {
                        remoteJid: m.chat,
                        id: tempId2,
                        fromMe: true,
                    },
                })
            )
        }

        if (canDeleteCommand && m.key?.id) {
            const cmdDeleteKey = {
                remoteJid: m.chat,
                fromMe: Boolean(m.fromMe || m.key.fromMe),
                id: m.key.id,
            }
            if (!cmdDeleteKey.fromMe && (m.key.participant || m.sender)) {
                cmdDeleteKey.participant = decodeJid(m.key.participant || m.sender) || m.key.participant || m.sender
            }
            cleanupTasks.push(conn.sendMessage(m.chat, { delete: cmdDeleteKey }))
        }

        const results = await Promise.allSettled(cleanupTasks)
        tempId1 = ''
        for (const r of results) {
            if (r.status === 'rejected') {
                console.warn('[fakemsg] cleanup parcial falló:', r.reason?.message || r.reason)
            }
        }
    } catch (e) {
        if (tempId1) {
            await Promise.allSettled([
                conn.relayMessage(m.chat, {
                    type: 'revoke',
                    isGroupStatus: true,
                    target: {
                        remoteJid: m.chat,
                        id: tempId1,
                        fromMe: true,
                    },
                }),
                conn.relayMessage(m.chat, {
                    type: 'revoke',
                    target: {
                        remoteJid: m.chat,
                        id: tempId1,
                        fromMe: true,
                    },
                }),
            ])
        }
        console.error('[fakemsg]', e)
        await m.reply('Error: ' + (e?.message || e))
    }
}

handler.help = ['fakemsg <texto>']
handler.tags = ['grupo', 'fun', 'owner']
handler.command = ['fakemsg', 'fakeedit', 'fmsg']
handler.group = true
handler.owner = true

export default handler
