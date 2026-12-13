import fs from 'fs'
import path from 'path'
import { botTmpDir } from '../../lib/tmp.js'
import {
    checkFfmpegCapabilities,
    createOwnerCallLink,
    disableOwnerVoip,
    downloadVoipMediaFromUrl,
    enableOwnerVoip,
    getVoipOwnerStatusSnapshot,
    hangupOwnerActiveCalls,
    inviteGuestsToActiveCall,
    isBotSelfJid,
    isMainBotSocket,
    joinExistingOwnerCallLink,
    parseVoipSelectionArgs,
    placeOwnerGroupCall,
    placeOwnerTestCall,
    removeGuestsFromActiveCall,
    resolveGuestSelection,
    startOwnerCallLinkStream,
    stripJidDevice
} from '../../lib/voip-owner.js'

const TEMP_MAX_BYTES = 25 * 1024 * 1024

function formatLastSummary(summary) {
    if (!summary) return 'Ninguna todavía'
    return `${summary.direction === 'incoming' ? 'Entrante' : 'Saliente'} (${summary.isVideo ? 'video' : 'voz'}) · ${summary.reachedActive ? 'Active' : summary.lastStatus} · ${summary.activeDurationSec}s · ${summary.endReasonText}`
}

async function extractQuotedMediaFile(m, { acceptAudio = true, acceptVideo = false } = {}) {
    const target = m.quoted || m
    const mtype = target?.mtype || ''
    const isAudio = mtype === 'audioMessage' || mtype === 'pttMessage'
    const isVideo = mtype === 'videoMessage'

    if ((acceptAudio && isAudio) || (acceptVideo && isVideo)) {
        if (typeof target.download !== 'function') return { filePath: null, tmpPaths: [], sourceLabel: null }
        const buffer = await target.download()
        if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
            throw new Error('No se pudo descargar el archivo multimedia citado.')
        }
        if (buffer.length > TEMP_MAX_BYTES) {
            throw new Error('El archivo citado supera el límite de 25 MB para pruebas VoIP.')
        }
        const ext = isVideo ? 'mp4' : 'ogg'
        const filePath = path.join(botTmpDir, `voip_test_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${ext}`)
        await fs.promises.writeFile(filePath, buffer)
        return {
            filePath,
            tmpPaths: [filePath],
            sourceLabel: isVideo ? 'Video citado' : 'Audio citado'
        }
    }

    return { filePath: null, tmpPaths: [], sourceLabel: null }
}

async function resolveMediaSource(m, restArg, { acceptAudio = true, acceptVideo = false } = {}) {
    const urlMatch = String(restArg || '').match(/(https?:\/\/\S+)/i)
    if (urlMatch) {
        const mediaUrl = urlMatch[1]
        const remainingArg = String(restArg || '').replace(mediaUrl, '').trim()
        const downloaded = await downloadVoipMediaFromUrl(mediaUrl, {
            tmpDir: botTmpDir,
            maxBytes: TEMP_MAX_BYTES,
            defaultExt: acceptVideo ? 'mp4' : 'ogg'
        })
        const mb = (downloaded.bytes / (1024 * 1024)).toFixed(2)
        return {
            filePath: downloaded.filePath,
            tmpPaths: [downloaded.filePath],
            targetArg: remainingArg,
            sourceLabel: `Enlace descargado (${mb} MB)`
        }
    }

    const quoted = await extractQuotedMediaFile(m, { acceptAudio, acceptVideo })
    return {
        ...quoted,
        targetArg: restArg
    }
}

function cleanupPaths(paths = []) {
    for (const p of paths) {
        if (!p) continue
        try { if (fs.existsSync(p)) fs.unlinkSync(p) } catch {}
    }
}

function formatMention(jid) {
    const clean = stripJidDevice(jid)
    const user = clean.split('@')[0]
    return user ? `@${user}` : clean
}

function formatVideoPlanNote(videoPlan) {
    if (!videoPlan || !videoPlan.width || !videoPlan.height) return ''
    const cropNote = videoPlan.crop ? ', sin franjas negras' : ''
    const fpsNote = videoPlan.fps ? ` · ${videoPlan.fps}fps` : ''
    return ` · ${videoPlan.width}×${videoPlan.height} ${videoPlan.orientationLabel || ''}${fpsNote}${cropNote}`.trimEnd()
}

function getGroupParticipantsFallback(m, participants) {
    if (Array.isArray(participants) && participants.length) return participants
    if (m?.isGroup && m?.chat) {
        return global.groupMetadataCache?.get?.(m.chat)?.participants || []
    }
    return []
}

async function resolveSelectedGuests(m, conn, rawText, {
    participants = [],
    quotedUsedAsMedia = false,
    allowQuotedFallback = true,
    excludeOwner = false
} = {}) {
    const parsed = parseVoipSelectionArgs(rawText)
    const rawCandidates = [
        ...(Array.isArray(m?.mentionedJid) ? m.mentionedJid : []),
        ...parsed.phoneJids
    ]

    if (
        allowQuotedFallback &&
        !quotedUsedAsMedia &&
        !rawCandidates.length &&
        m?.quoted?.sender &&
        !isBotSelfJid(conn, m.quoted.sender)
    ) {
        rawCandidates.push(m.quoted.sender)
    }

    const groupParticipants = getGroupParticipantsFallback(m, participants)
    const selection = await resolveGuestSelection(conn, rawCandidates, {
        groupParticipants,
        excludeOwner
    })

    return {
        ...parsed,
        groupParticipants,
        guestJids: selection.canonicalJids,
        guestSets: selection.guestSets
    }
}

async function replyWithMentions(conn, m, text, mentionJids = []) {
    const mentions = [...new Set((mentionJids || []).map(stripJidDevice).filter(Boolean))]
    if (mentions.length && typeof conn?.reply === 'function') {
        return await conn.reply(m.chat, text, m, { mentions })
    }
    if (mentions.length && typeof conn?.sendMessage === 'function') {
        return await conn.sendMessage(m.chat, { text, mentions }, { quoted: m })
    }
    return await m.reply(text)
}

const handler = async (m, { conn, args, usedPrefix, command, participants = [] }) => {
    if (!isMainBotSocket(conn)) {
        return m.reply('⚠️ El módulo VoIP de pruebas solo está habilitado en el *Bot Principal* para proteger la estabilidad de los Sub-Bots.')
    }

    const sub = (args[0] || '').trim().toLowerCase()
    const restArg = args.slice(1).join(' ').trim()
    const ownerNotifyJid = stripJidDevice(m.sender) || m.chat

    if (!sub || sub === 'estado' || sub === 'status' || sub === 'help' || sub === 'ayuda') {
        const snap = await getVoipOwnerStatusSnapshot(conn)
        const accessLabel = snap.allowAllGuests
            ? '🌐 Todos en el grupo'
            : snap.invitedJids.length
                ? `👥 Owner + ${snap.invitedJids.length} invitado(s)`
                : '🔒 Solo Owner'
        const lines = [
            '📞 *VoIP Experimental (Owner + Invitados)*',
            '',
            `• Estado del receptor: ${snap.enabled ? '✅ Activo (auto-respuesta solo Owner)' : '🛑 Apagado (AntiCall normal)'}`,
            `• WebRTC nativo (` + '`node-datachannel`' + `): ${snap.nodeDatachannelReady ? '✅ Listo' : '❌ No disponible'}`,
            `• FFmpeg: ${snap.ffmpegPath ? '✅ ' + snap.ffmpegPath : '❌ No detectado'} ${snap.hasLibx264 ? '(libx264 ✓)' : '(sin libx264)'}`,
            `• Llamadas activas: ${snap.activeCallsCount}${snap.activeCallId ? ` (\`${snap.activeCallId}\` · ${snap.activeCallStatus})` : ''}`,
            `• Acceso sala/llamada actual: ${accessLabel}`,
            `• Última prueba: ${formatLastSummary(snap.lastSummary)}`,
            '',
            '*Comandos disponibles:*',
            `> ▸ ${usedPrefix + command} on / off — Activar o apagar receptor VoIP`,
            `> ▸ ${usedPrefix + command} transmitir <url> [full] [@u1 | todos] — Crea sala de video (auto vertical/horizontal), admite y timbra`,
            `> ▸ ${usedPrefix + command} unirse <call_link> [url] [full] [@u1 | todos] — Une al bot a una sala existente`,
            `> ▸ ${usedPrefix + command} grupo [voz] [url] [full] <@u1 @u2 | todos> — Timbra llamada grupal directa al Owner y elegidos`,
            `> ▸ ${usedPrefix + command} video [url] [full] [@u1 @u2] — Videollamada 1:1 contigo (o grupal si mencionas más)`,
            `> ▸ ${usedPrefix + command} llamar [url] [@u1 @u2] — Llamada de voz contigo (o grupal si mencionas más)`,
            `> ▸ ${usedPrefix + command} invitar <@u1 @u2 | todos> — Invita/admite usuarios a la llamada o sala activa`,
            `> ▸ ${usedPrefix + command} quitar <@u1 | todos> — Quita permiso de invitado en la sala actual`,
            `> ▸ ${usedPrefix + command} invitados — Ver lista de invitados y conectados actuales`,
            `> ▸ ${usedPrefix + command} colgar — Colgar la llamada activa`,
            '',
            '_Tip: Los videos se transmiten a *24 fps* y se adaptan al formato vertical/horizontal sin franjas negras; agrega `full` para recorte 9:16 o `15fps`/`30fps` si quieres cambiar la fluidez._'
        ]
        if (snap.lastError) {
            lines.push('', `⚠️ Último error: ${snap.lastError}`)
        }
        return m.reply(lines.join('\n'))
    }

    if (sub === 'on' || sub === 'activar') {
        await enableOwnerVoip(conn, { notifyJid: ownerNotifyJid })
        return m.reply(
            '✅ *Modo VoIP de pruebas activado (solo Owner).*\n\n' +
            '• Si llamas al bot desde tu número de Owner (voz o video 1:1), contestará automáticamente con audio/patrón de prueba.\n' +
            '• Las llamadas entrantes no autorizadas seguirán siendo rechazadas.\n' +
            `• Para invitar personas en un grupo usa *${usedPrefix + command} transmitir ... @usuarios* o *${usedPrefix + command} grupo @usuarios*.\n\nUsa *${usedPrefix + command} off* al terminar.`
        )
    }

    if (sub === 'off' || sub === 'desactivar') {
        await disableOwnerVoip(conn)
        return m.reply('🛑 *Modo VoIP desactivado.*\nSe cerró el gestor de llamadas y el sistema volvió al AntiCall normal.')
    }

    if (sub === 'colgar' || sub === 'hangup' || sub === 'cortar') {
        const count = await hangupOwnerActiveCalls()
        if (!count) {
            return m.reply('ℹ️ No hay ninguna llamada VoIP activa en este momento.')
        }
        return m.reply(`📴 Se colgaron ${count} llamada(s) activa(s). En un momento recibirás el reporte.`)
    }

    if (sub === 'invitados' || sub === 'guests' || sub === 'lista') {
        const snap = await getVoipOwnerStatusSnapshot(conn)
        if (!snap.activeCallsCount && !snap.pendingLinkUrl) {
            return m.reply('ℹ️ No hay ninguna llamada ni sala VoIP activa en este momento.')
        }
        const mentions = [...new Set([...snap.invitedJids, ...snap.connectedParticipants].map(stripJidDevice).filter(Boolean))]
        const lines = [
            '👥 *Estado de invitados VoIP*',
            snap.activeCallId ? `• Call ID: \`${snap.activeCallId}\` (${snap.activeCallStatus})` : '• Sala Call Link pendiente de ingreso',
            snap.pendingLinkUrl ? `• Enlace: ${snap.pendingLinkUrl}` : null,
            `• Política de sala de espera: ${snap.allowAllGuests ? '🌐 Abierta a todos' : (snap.invitedJids.length ? '🔐 Owner + seleccionados' : '🔒 Solo Owner')}`,
            `• Invitados autorizados (${snap.invitedJids.length}): ${snap.invitedJids.length ? snap.invitedJids.map(formatMention).join(', ') : '_Ninguno adicional_'}`,
            `• Conectados actualmente (${snap.connectedParticipants.length}): ${snap.connectedParticipants.length ? snap.connectedParticipants.map(formatMention).join(', ') : '_Esperando conexión_'}`
        ].filter(Boolean)
        return await replyWithMentions(conn, m, lines.join('\n'), mentions)
    }

    if (sub === 'invitar' || sub === 'invite' || sub === 'agregar' || sub === 'add' || sub === 'admitir') {
        const sel = await resolveSelectedGuests(m, conn, restArg, {
            participants,
            quotedUsedAsMedia: false,
            allowQuotedFallback: true,
            excludeOwner: false
        })
        if (!sel.allowAll && !sel.guestJids.length) {
            return m.reply(
                `❌ Menciona o cita a las personas que quieres invitar/admitir.\n` +
                `Ejemplo: *${usedPrefix + command} invitar @usuario1 @usuario2*\n` +
                `O escribe *${usedPrefix + command} invitar todos* para admitir a cualquiera en sala de espera.`
            )
        }
        const res = await inviteGuestsToActiveCall(conn, {
            guestJids: sel.guestJids,
            allowAllGuests: sel.allowAll,
            groupParticipants: sel.groupParticipants
        })
        const lines = ['📨 *Actualización de invitados VoIP*']
        if (res.allowAllGuests) lines.push('• Acceso en sala de espera: *Abierto a todos*')
        if (res.admitted.length) lines.push(`• Admitidos de sala de espera: ${res.admitted.map(formatMention).join(', ')}`)
        if (res.invited.length) lines.push(`• Timbrando invitación directa: ${res.invited.map(formatMention).join(', ')}`)
        if (res.alreadyInCall.length) lines.push(`• Ya conectados: ${res.alreadyInCall.map(formatMention).join(', ')}`)
        if (res.queuedForActive.length) {
            lines.push(`• Autorizados y en cola al entrar la sala: ${res.queuedForActive.map(formatMention).join(', ')}`)
        }
        if (res.linkUrl) lines.push(`• Enlace de la sala: ${res.linkUrl}`)
        if (res.errors.length) {
            lines.push(`• Avisos: ${res.errors.map(e => `${formatMention(e.jid)} (${e.reason})`).join('; ')}`)
        }
        const mentionList = [
            ...sel.guestJids,
            ...res.admitted,
            ...res.invited,
            ...res.alreadyInCall,
            ...res.queuedForActive,
            ...res.errors.map(e => e.jid)
        ]
        return await replyWithMentions(conn, m, lines.join('\n'), mentionList)
    }

    if (sub === 'quitar' || sub === 'denegar' || sub === 'deny' || sub === 'remover') {
        const sel = await resolveSelectedGuests(m, conn, restArg, {
            participants,
            quotedUsedAsMedia: false,
            allowQuotedFallback: true,
            excludeOwner: true
        })
        if (!sel.allowAll && !sel.guestJids.length) {
            return m.reply(
                `❌ Menciona o cita a quién deseas quitar de la lista permitida.\n` +
                `Ejemplo: *${usedPrefix + command} quitar @usuario* o *${usedPrefix + command} quitar todos*`
            )
        }
        const res = await removeGuestsFromActiveCall(conn, {
            guestJids: sel.guestJids,
            clearAll: sel.allowAll,
            groupParticipants: sel.groupParticipants
        })
        if (res.clearedAll) {
            return m.reply(`🔒 Lista de invitados limpiada (${res.denied.length} rechazados de sala de espera). Ahora solo entra el Owner.`)
        }
        return await replyWithMentions(
            conn,
            m,
            `🔒 Permiso revocado para: ${res.removedJids.map(formatMention).join(', ')}${res.denied.length ? `\n• Denegados en sala de espera: ${res.denied.map(formatMention).join(', ')}` : ''}`,
            [...res.removedJids, ...res.denied]
        )
    }

    if (sub === 'link' || sub === 'enlace') {
        const isVideo = restArg.toLowerCase().includes('video')
        await m.reply(`⏳ Generando enlace de ${isVideo ? 'videollamada' : 'llamada de voz'}...`)
        const link = await createOwnerCallLink(conn, { notifyJid: ownerNotifyJid, video: isVideo })
        return m.reply(
            `🔗 *Enlace de llamada creado (${link.media === 'video' ? 'Video' : 'Voz'})*\n\n` +
            `${link.url}\n\n` +
            `Token: \`${link.token}\`\n` +
            '_Nota: al terminar tus pruebas recuerda usar_ `' + `${usedPrefix + command} off` + '`.'
        )
    }

    if (sub === 'llamar' || sub === 'call' || sub === 'voz' || sub === 'audio') {
        let media = { filePath: null, tmpPaths: [], targetArg: restArg, sourceLabel: null }
        try {
            media = await resolveMediaSource(m, restArg, { acceptAudio: true, acceptVideo: false })
            if (media.filePath) {
                const ff = await checkFfmpegCapabilities()
                if (!ff.hasBinary) {
                    cleanupPaths(media.tmpPaths)
                    return m.reply('❌ No se encontró FFmpeg para convertir ese audio. Prueba sin argumento (usa PCM nativo).')
                }
            }
            const sel = await resolveSelectedGuests(m, conn, media.targetArg, {
                participants,
                quotedUsedAsMedia: Boolean(media.filePath),
                allowQuotedFallback: m.isGroup,
                excludeOwner: true
            })
            const useGroupCall = Boolean((m.isGroup && (sel.guestJids.length || sel.allowAll)) || m.mentionedJid?.length)
            if (useGroupCall) {
                const res = await placeOwnerGroupCall(conn, {
                    senderJid: m.sender,
                    notifyJid: ownerNotifyJid,
                    groupJid: m.isGroup ? m.chat : null,
                    guestJids: sel.guestJids,
                    allowAllGroup: m.isGroup && sel.allowAll,
                    groupParticipants: sel.groupParticipants,
                    video: false,
                    audioInput: media.filePath,
                    tmpPaths: media.tmpPaths
                })
                const targetText = res.allowAllGroup
                    ? 'Todo el grupo'
                    : res.targets.map(formatMention).join(', ')
                return await replyWithMentions(
                    conn,
                    m,
                    `📞 *Llamada grupal de voz iniciada*\n` +
                    `• Participantes timbrados: ${targetText}\n` +
                    `• Call ID: \`${res.call.id}\`\n` +
                    `• Fuente: ${media.filePath ? `${media.sourceLabel} (FFmpeg)` : 'Tono de prueba PCM nativo (16 kHz)'}\n\n` +
                    '_Contesten en sus teléfonos; cuando termine la llamada te enviaré el reporte._',
                    res.targets
                )
            }
            const { targetJid, call } = await placeOwnerTestCall(conn, {
                senderJid: m.sender,
                notifyJid: ownerNotifyJid,
                targetArg: sel.cleanText || media.targetArg,
                video: false,
                audioInput: media.filePath,
                tmpPaths: media.tmpPaths
            })
            return m.reply(
                `📞 *Llamada de voz iniciada*\n` +
                `• Destino: \`${targetJid}\`\n` +
                `• Call ID: \`${call.id}\`\n` +
                `• Fuente: ${media.filePath ? `${media.sourceLabel} (FFmpeg)` : 'Tono de prueba PCM nativo (16 kHz)'}\n\n` +
                '_Contesta en tu teléfono; cuando cuelgues te enviaré el diagnóstico del relay/medios._'
            )
        } catch (err) {
            cleanupPaths(media.tmpPaths)
            throw err
        }
    }

    if (sub === 'video' || sub === 'videollamada') {
        const ff = await checkFfmpegCapabilities()
        if (!ff.hasLibx264) {
            return m.reply(
                '❌ El binario FFmpeg disponible no incluye `libx264`, necesario para enviar video H.264.\n' +
                `Prueba con llamadas de voz (*${usedPrefix + command} llamar*), que funcionan con PCM nativo.`
            )
        }
        let media = { filePath: null, tmpPaths: [], targetArg: restArg, sourceLabel: null }
        try {
            if (/(https?:\/\/\S+)/i.test(restArg)) {
                await m.reply('⏳ Descargando video del enlace e iniciando videollamada...')
            }
            media = await resolveMediaSource(m, restArg, { acceptAudio: false, acceptVideo: true })
            const sel = await resolveSelectedGuests(m, conn, media.targetArg, {
                participants,
                quotedUsedAsMedia: Boolean(media.filePath),
                allowQuotedFallback: m.isGroup,
                excludeOwner: true
            })
            const useGroupCall = Boolean((m.isGroup && (sel.guestJids.length || sel.allowAll)) || m.mentionedJid?.length)
            if (useGroupCall) {
                const res = await placeOwnerGroupCall(conn, {
                    senderJid: m.sender,
                    notifyJid: ownerNotifyJid,
                    groupJid: m.isGroup ? m.chat : null,
                    guestJids: sel.guestJids,
                    allowAllGroup: m.isGroup && sel.allowAll,
                    groupParticipants: sel.groupParticipants,
                    video: true,
                    fillMode: sel.fillMode,
                    ...(sel.fps ? { fps: sel.fps } : {}),
                    videoInput: media.filePath,
                    tmpPaths: media.tmpPaths
                })
                const targetText = res.allowAllGroup
                    ? 'Todo el grupo'
                    : res.targets.map(formatMention).join(', ')
                return await replyWithMentions(
                    conn,
                    m,
                    `📹 *Videollamada grupal iniciada*\n` +
                    `• Participantes timbrados: ${targetText}\n` +
                    `• Call ID: \`${res.call.id}\`\n` +
                    `• Fuente: ${media.filePath ? `${media.sourceLabel} (video${formatVideoPlanNote(res.videoPlan)})` : 'Patrón de barras YUV420p (libx264) + tono de prueba'}\n\n` +
                    '_Contesten en sus teléfonos; al finalizar recibirás el reporte técnico._',
                    res.targets
                )
            }
            const { targetJid, call, videoPlan } = await placeOwnerTestCall(conn, {
                senderJid: m.sender,
                notifyJid: ownerNotifyJid,
                targetArg: sel.cleanText || media.targetArg,
                video: true,
                fillMode: sel.fillMode,
                ...(sel.fps ? { fps: sel.fps } : {}),
                videoInput: media.filePath,
                tmpPaths: media.tmpPaths
            })
            return m.reply(
                `📹 *Videollamada de prueba iniciada*\n` +
                `• Destino: \`${targetJid}\`\n` +
                `• Call ID: \`${call.id}\`\n` +
                `• Fuente: ${media.filePath ? `${media.sourceLabel} (video${formatVideoPlanNote(videoPlan)})` : 'Patrón de barras YUV420p (libx264) + tono de prueba'}\n\n` +
                '_Contesta en tu teléfono; al finalizar recibirás el reporte técnico._'
            )
        } catch (err) {
            cleanupPaths(media.tmpPaths)
            throw err
        }
    }

    if (sub === 'grupo' || sub === 'grupal' || sub === 'group') {
        const quotedType = m.quoted?.mtype || ''
        const hasUrl = /(https?:\/\/\S+)/i.test(restArg)
        const preParsed = parseVoipSelectionArgs(restArg)
        const wantsVideo = preParsed.wantsVideo || quotedType === 'videoMessage' || (hasUrl && !preParsed.wantsVoice)
        if (wantsVideo) {
            const ff = await checkFfmpegCapabilities()
            if (!ff.hasLibx264) {
                return m.reply('❌ El binario FFmpeg disponible no incluye `libx264`, necesario para videollamada grupal.')
            }
        }
        let media = { filePath: null, tmpPaths: [], targetArg: restArg, sourceLabel: null }
        try {
            if (hasUrl) {
                await m.reply(`⏳ Descargando ${wantsVideo ? 'video' : 'audio'} e iniciando llamada grupal...`)
            }
            media = await resolveMediaSource(m, restArg, {
                acceptAudio: !wantsVideo,
                acceptVideo: wantsVideo
            })
            const sel = await resolveSelectedGuests(m, conn, media.targetArg, {
                participants,
                quotedUsedAsMedia: Boolean(media.filePath),
                allowQuotedFallback: true,
                excludeOwner: true
            })
            if (!sel.guestJids.length && !sel.allowAll) {
                cleanupPaths(media.tmpPaths)
                return m.reply(
                    `👥 Indica a quiénes quieres llamar en grupo:\n` +
                    `• *${usedPrefix + command} grupo @usuario1 @usuario2*\n` +
                    `• *${usedPrefix + command} grupo video https://.../video.mp4 @usuario1*\n` +
                    `• *${usedPrefix + command} grupo todos* _(timbra a todo el grupo)_`
                )
            }
            const res = await placeOwnerGroupCall(conn, {
                senderJid: m.sender,
                notifyJid: ownerNotifyJid,
                groupJid: m.isGroup ? m.chat : null,
                guestJids: sel.guestJids,
                allowAllGroup: sel.allowAll,
                groupParticipants: sel.groupParticipants,
                video: wantsVideo,
                fillMode: sel.fillMode,
                ...(wantsVideo && sel.fps ? { fps: sel.fps } : {}),
                audioInput: !wantsVideo ? media.filePath : null,
                videoInput: wantsVideo ? media.filePath : null,
                tmpPaths: media.tmpPaths
            })
            const targetText = res.allowAllGroup
                ? 'Todo el grupo'
                : res.targets.map(formatMention).join(', ')
            return await replyWithMentions(
                conn,
                m,
                `${wantsVideo ? '📹' : '📞'} *Llamada grupal (${wantsVideo ? 'Video' : 'Voz'}) iniciada*\n` +
                `• Participantes timbrados: ${targetText}\n` +
                `• Call ID: \`${res.call.id}\`\n` +
                `• Fuente: ${media.filePath ? `${media.sourceLabel}${formatVideoPlanNote(res.videoPlan)}` : (wantsVideo ? 'Patrón de barras + tono' : 'Tono PCM nativo (16 kHz)')}\n\n` +
                `_También puedes añadir más personas con *${usedPrefix + command} invitar @usuario*._`,
                res.targets
            )
        } catch (err) {
            cleanupPaths(media.tmpPaths)
            throw err
        }
    }

    if (sub === 'transmitir' || sub === 'stream' || sub === 'sala' || sub === 'live') {
        const ff = await checkFfmpegCapabilities()
        if (!ff.hasLibx264) {
            return m.reply('❌ El binario FFmpeg disponible no incluye `libx264`, necesario para transmitir video H.264.')
        }
        let media = { filePath: null, tmpPaths: [], targetArg: restArg, sourceLabel: null }
        try {
            if (/(https?:\/\/\S+)/i.test(restArg)) {
                await m.reply('⏳ Descargando video del enlace y creando enlace de videollamada...')
            } else {
                await m.reply('⏳ Creando enlace de videollamada y preparando transmisión...')
            }
            media = await resolveMediaSource(m, restArg, { acceptAudio: false, acceptVideo: true })
            const sel = await resolveSelectedGuests(m, conn, media.targetArg, {
                participants,
                quotedUsedAsMedia: Boolean(media.filePath),
                allowQuotedFallback: true,
                excludeOwner: true
            })
            const allowAllGuests = Boolean(m.isGroup && sel.allowAll)
            await startOwnerCallLinkStream(conn, {
                notifyJid: ownerNotifyJid,
                video: true,
                fillMode: sel.fillMode,
                ...(sel.fps ? { fps: sel.fps } : {}),
                videoInput: media.filePath,
                guestJids: sel.guestJids,
                allowAllGuests,
                groupParticipants: sel.groupParticipants,
                tmpPaths: media.tmpPaths,
                onLinkCreated: async (link, { guestSelection, videoPlan }) => {
                    const selectedList = guestSelection?.canonicalJids || []
                    const mentionList = [...new Set([m.sender, ...selectedList].map(stripJidDevice).filter(Boolean))]
                    const accessLine = allowAllGuests
                        ? '• Acceso: 🌐 *Todos los del grupo* (auto-admitidos)'
                        : selectedList.length
                            ? `• Invitados permitidos: ${formatMention(m.sender)}, ${selectedList.map(formatMention).join(', ')} _(se admitirán en sala de espera y se les timbrará al abrirse la llamada)_`
                            : '• Acceso: 🔒 *Solo Owner* _(puedes añadir más con `.voip invitar @usuario`)_'
                    await replyWithMentions(
                        conn,
                        m,
                        `📡 *Sala de videollamada creada — entra ahora*\n\n` +
                        `🔗 *Únete aquí:* ${link.url}\n\n` +
                        `• Video preparado: ${media.filePath ? `${media.sourceLabel} (en bucle${formatVideoPlanNote(videoPlan)})` : 'Patrón de barras YUV420p en bucle'}\n` +
                        `${accessLine}\n` +
                        `• El bot ya está conectándose a la sala para esperar el ingreso (máx. 10 min).\n\n` +
                        `_Usa *${usedPrefix + command} invitar @usuario* para añadir más personas o *${usedPrefix + command} colgar* para cerrar._`,
                        mentionList
                    )
                }
            })
            return
        } catch (err) {
            cleanupPaths(media.tmpPaths)
            throw err
        }
    }

    if (sub === 'unirse' || sub === 'join') {
        const callUrlMatch = restArg.match(/https:\/\/(?:call(?:\.[a-z0-9.-]+)?\.whatsapp\.com|web\.whatsapp\.com\/call)\/(?:voice|audio|video)\/\S+/i)
        if (!callUrlMatch) {
            return m.reply(
                `❌ Indica el enlace de llamada WhatsApp primero.\n` +
                `Ejemplo: *${usedPrefix + command} unirse https://call.whatsapp.com/video/XXXX https://files.evogb.win/video.mp4*`
            )
        }
        const callLinkUrl = callUrlMatch[0]
        const videoArg = restArg.replace(callLinkUrl, '').trim()
        const isVideoLink = !/\/(?:voice|audio)\//i.test(callLinkUrl)
        if (isVideoLink) {
            const ff = await checkFfmpegCapabilities()
            if (!ff.hasLibx264) {
                return m.reply('❌ El binario FFmpeg disponible no incluye `libx264`, necesario para enviar video H.264.')
            }
        }
        let media = { filePath: null, tmpPaths: [], targetArg: videoArg, sourceLabel: null }
        try {
            if (/(https?:\/\/\S+)/i.test(videoArg)) {
                await m.reply('⏳ Descargando video del enlace para transmitirlo al entrar a tu llamada...')
            }
            media = await resolveMediaSource(m, videoArg, { acceptAudio: !isVideoLink, acceptVideo: isVideoLink })
            const sel = await resolveSelectedGuests(m, conn, media.targetArg, {
                participants,
                quotedUsedAsMedia: Boolean(media.filePath),
                allowQuotedFallback: false,
                excludeOwner: true
            })
            const allowAllGuests = Boolean(m.isGroup && sel.allowAll)
            const joinRes = await joinExistingOwnerCallLink(conn, {
                callLinkUrl,
                notifyJid: ownerNotifyJid,
                video: isVideoLink,
                fillMode: sel.fillMode,
                ...(isVideoLink && sel.fps ? { fps: sel.fps } : {}),
                audioInput: !isVideoLink ? media.filePath : null,
                videoInput: isVideoLink ? media.filePath : null,
                guestJids: sel.guestJids,
                allowAllGuests,
                groupParticipants: sel.groupParticipants,
                tmpPaths: media.tmpPaths
            })
            const selectedList = joinRes.guestSelection?.canonicalJids || []
            const accessLine = allowAllGuests
                ? '• Acceso sala de espera: 🌐 *Todos los del grupo*'
                : selectedList.length
                    ? `• Invitados permitidos: ${selectedList.map(formatMention).join(', ')}`
                    : '• Acceso sala de espera: 🔒 *Solo Owner*'
            return await replyWithMentions(
                conn,
                m,
                `📡 *Bot uniéndose a tu enlace de llamada*\n\n` +
                `• Sala: ${callLinkUrl}\n` +
                `• Fuente: ${media.filePath ? `${media.sourceLabel} (en bucle${formatVideoPlanNote(joinRes.videoPlan)})` : (isVideoLink ? 'Patrón de barras YUV420p' : 'Tono PCM nativo')}\n` +
                `${accessLine}\n\n` +
                `_Si hay sala de espera, admite al bot desde tu teléfono. Usa *${usedPrefix + command} colgar* para salir._`,
                selectedList
            )
        } catch (err) {
            cleanupPaths(media.tmpPaths)
            throw err
        }
    }

    return m.reply(
        `❓ Subcomando no reconocido: *${sub}*\n` +
        `Usa *${usedPrefix + command}* para ver las opciones disponibles.`
    )
}

handler.command = ['voip', 'calltest', 'llamadatest', 'pruebavoip']
handler.tags = ['owner']
handler.help = ['voip transmitir <url> [@u1]', 'voip grupo <@u1 @u2 | todos>', 'voip invitar <@u1>', 'voip video [url] [@u1]', 'voip llamar [url]', 'voip on/off', 'voip colgar', 'voip estado']
handler.rowner = true

export default handler
