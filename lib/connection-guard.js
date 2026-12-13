'use strict'

import { DisconnectReason, proto } from 'baileys'
import NodeCache from 'node-cache'

const DEFAULT_VERSION_TTL_MS = 6 * 60 * 60 * 1000 // 6 horas

let _cachedVersion = null
let _cachedVersionSource = null
let _cachedVersionAt = 0
let _inFlightVersion = null

/**
 * Crea un NodeCache de larga duración (por defecto 30 min) para makeCacheableSignalKeyStore.
 * Reduce lecturas repetidas a disco en Sessions/JadiBots después de los primeros 5 minutos.
 */
export function createSignalKeyCache(ttlSeconds = 30 * 60) {
    return new NodeCache({
        stdTTL: ttlSeconds,
        checkperiod: 600,
        useClones: false,
        deleteOnExpire: true,
    })
}

/**
 * Detecta respuestas vacías de keep-alive (<iq type="result" />) para no
 * confundir un simple pong con actividad real de mensajes o notificaciones WA.
 */
export function isKeepAlivePongFrame(frame) {
    if (!frame || frame instanceof Uint8Array) return false
    if (frame.tag !== 'iq') return false
    const attrs = frame.attrs || {}
    if (attrs.type !== 'result') return false
    const hasContent = Array.isArray(frame.content)
        ? frame.content.length > 0
        : Boolean(frame.content)
    return !hasContent
}

/**
 * Obtiene la revisión más reciente de WhatsApp Web / Baileys con caché compartida y timeout.
 * Evita que bot principal + N subbots disparen peticiones HTTP simultáneas en el arranque.
 */
export async function fetchSafeWaVersion({
    fetchLatestWaWebVersion,
    fetchLatestBaileysVersion,
    fallbackVersion = [2, 3000, 1057620564],
    forceRefresh = false,
    ttlMs = DEFAULT_VERSION_TTL_MS,
    timeoutMs = 8000,
} = {}) {
    const now = Date.now()
    if (!forceRefresh && _cachedVersion && (now - _cachedVersionAt) < ttlMs) {
        return { version: _cachedVersion, isLatest: true, source: _cachedVersionSource || 'cache' }
    }

    if (_inFlightVersion) {
        return _inFlightVersion
    }

    const withTimeout = (promise, ms) => Promise.race([
        promise,
        new Promise((_, reject) => setTimeout(() => reject(new Error('version fetch timeout')), ms)),
    ])

    _inFlightVersion = (async () => {
        const isValidVer = (v) =>
            Array.isArray(v) && v.length === 3 && v.every(n => typeof n === 'number' && Number.isFinite(n) && n >= 0)

        if (typeof fetchLatestWaWebVersion === 'function') {
            try {
                const res = await withTimeout(fetchLatestWaWebVersion({}), timeoutMs)
                if (res?.isLatest && isValidVer(res.version)) {
                    _cachedVersion = res.version
                    _cachedVersionSource = 'wa-web'
                    _cachedVersionAt = Date.now()
                    return { version: _cachedVersion, isLatest: true, source: 'wa-web' }
                }
            } catch {}
        }

        if (typeof fetchLatestBaileysVersion === 'function') {
            try {
                const res = await withTimeout(fetchLatestBaileysVersion({}), timeoutMs)
                if (res?.isLatest && isValidVer(res.version)) {
                    _cachedVersion = res.version
                    _cachedVersionSource = 'baileys'
                    _cachedVersionAt = Date.now()
                    return { version: _cachedVersion, isLatest: true, source: 'baileys' }
                }
                if (isValidVer(res?.version)) {
                    _cachedVersion = res.version
                    _cachedVersionSource = 'baileys-default'
                    _cachedVersionAt = Date.now()
                    return { version: _cachedVersion, isLatest: false, source: 'baileys-default' }
                }
            } catch {}
        }

        return {
            version: _cachedVersion || fallbackVersion,
            isLatest: false,
            source: _cachedVersion ? 'stale-cache' : 'fallback',
        }
    })()

    try {
        return await _inFlightVersion
    } finally {
        _inFlightVersion = null
    }
}

/**
 * Permite sincronización ligera necesaria para WhatsApp Multi-Device:
 * INITIAL_BOOTSTRAP, RECENT, PUSH_NAME, NON_BLOCKING_DATA y INITIAL_STATUS_V3.
 * Bloquea FULL (historial completo masivo) y ON_DEMAND para proteger RAM y ancho de banda.
 */
export function shouldAllowHistorySync(msgOrNotification) {
    const syncType = msgOrNotification?.syncType
    const HST = proto?.HistorySync?.HistorySyncType
    if (!HST || syncType === undefined || syncType === null) return false
    return syncType !== HST.FULL && syncType !== HST.ON_DEMAND
}

/**
 * Registra actividad real del socket WhatsApp diferenciando latidos de transporte
 * (ping/pong) de tramas reales (mensajes, notificaciones, recibos).
 */
const KNOWN_STANZA_TAGS = new Set([
    'iq',
    'message',
    'call',
    'receipt',
    'notification',
    'ack',
    'presence',
    'chatstate',
    'ib',
    'stream:error',
    'failure',
    'success',
    'xmlstreamend',
    'status',
])

export function trackSocketActivity(sock, {
    diagTag = '',
    recordDiagCounter: onDiagCounter = null,
    recordThrottledError: onDiagWarn = null,
} = {}) {
    if (!sock || sock._activityTracked) return sock
    sock._activityTracked = true

    const now = Date.now()
    if (!sock._connectedAt) sock._connectedAt = now
    if (!sock._lastFrameAt) sock._lastFrameAt = now
    if (!sock._lastPongAt) sock._lastPongAt = now
    if (!sock._lastRealStanzaAt) sock._lastRealStanzaAt = now

    const touchTransport = () => {
        const ts = Date.now()
        sock._lastFrameAt = ts
        sock._lastPongAt = ts
    }

    const onFrame = (frame) => {
        const ts = Date.now()
        sock._lastFrameAt = ts
        sock._lastPongAt = ts
        if (frame && !(frame instanceof Uint8Array)) {
            if (!isKeepAlivePongFrame(frame)) {
                sock._lastRealStanzaAt = ts
            }
            const tag = frame.tag
            if (tag === 'message') {
                const from = frame.attrs?.from || ''
                if (!from.endsWith('@broadcast')) {
                    sock._lastCbMessageAt = ts
                    sock._cbMsgCount = (sock._cbMsgCount || 0) + 1
                    if (diagTag && typeof onDiagCounter === 'function') {
                        onDiagCounter(diagTag, 'cbMsg', 1)
                    }
                }
            } else if (tag === 'status') {
                if (diagTag && typeof onDiagCounter === 'function') {
                    onDiagCounter(diagTag, 'statusStanza', 1)
                }
                const hasNativeStatusHandler = (sock.ws?.listenerCount?.('CB:status') || 0) > 0
                if (!hasNativeStatusHandler && frame.attrs?.id && frame.attrs?.from && typeof sock.sendMessageAck === 'function') {
                    sock.sendMessageAck(frame).catch(() => {})
                }
            } else if (tag && !KNOWN_STANZA_TAGS.has(tag) && typeof onDiagWarn === 'function') {
                onDiagWarn(
                    diagTag || 'SOCKET',
                    'UnhandledStanza',
                    `tag=${tag} id=${frame.attrs?.id || '-'} type=${frame.attrs?.type || '-'}`,
                    { cooldownMs: 60_000 }
                )
            }
        }
    }

    const touchReal = () => {
        const ts = Date.now()
        sock._lastFrameAt = ts
        sock._lastRealStanzaAt = ts
    }

    const onMessagesUpsert = (upsert) => {
        const ts = Date.now()
        sock._lastFrameAt = ts
        sock._lastRealStanzaAt = ts
        const count = Array.isArray(upsert?.messages) ? upsert.messages.length : 0
        if (count > 0) {
            sock._lastUpsertAt = ts
            sock._silentDeafSince = 0
            sock._upsertCount = (sock._upsertCount || 0) + count
        }
        if (upsert?.type === 'notify') {
            sock._lastNotifyAt = ts
        } else {
            sock._lastAppendAt = ts
        }
    }

    const onWsOpen = () => {
        const ts = Date.now()
        sock._connectedAt = ts
        sock._connectionStartTime = sock._connectionStartTime || ts
        sock._lastFrameAt = ts
        sock._lastPongAt = ts
        sock._lastRealStanzaAt = ts
        sock._lastProbeAt = 0
        sock._silentDeafSince = 0
        sock._isClosed = false
    }

    const onWsClose = () => {
        const ts = Date.now()
        sock._isClosed = true
        sock._closedAt = sock._closedAt || ts
        sock._lastFrameAt = sock._lastFrameAt || 0
    }

    const detachCallbacks = []

    const ws = sock.ws
    if (ws && typeof ws.on === 'function') {
        ws.on('frame', onFrame)
        ws.on('pong', touchTransport)
        ws.on('message', touchTransport)
        ws.on('open', onWsOpen)
        ws.on('close', onWsClose)
        detachCallbacks.push(() => {
            try { ws.off?.('frame', onFrame) } catch {}
            try { ws.off?.('pong', touchTransport) } catch {}
            try { ws.off?.('message', touchTransport) } catch {}
            try { ws.off?.('open', onWsOpen) } catch {}
            try { ws.off?.('close', onWsClose) } catch {}
        })
    }

    if (sock.ev && typeof sock.ev.on === 'function') {
        const onConnUpdate = (update) => {
            if (!update) return
            if (update.connection === 'open') {
                const ts = Date.now()
                sock._connectedAt = ts
                sock._connectionStartTime = ts
                sock._lastFrameAt = ts
                sock._lastPongAt = ts
                sock._lastRealStanzaAt = ts
                sock._lastProbeAt = 0
                sock._silentDeafSince = 0
                sock._isClosed = false
            } else if (update.connection === 'close') {
                const ts = Date.now()
                sock._isClosed = true
                sock._closedAt = ts
                sock._lastCloseAt = ts
                const err = update.lastDisconnect?.error
                const reason = err?.output?.statusCode ?? err?.output?.payload?.statusCode
                if (reason) sock._lastCloseCode = reason
                if (err?.message) sock._lastCloseReason = String(err.message).slice(0, 140)
            }
            if (update.reachoutTimeLock) {
                const lock = update.reachoutTimeLock
                if (lock.isActive) {
                    const endsAt = lock.timeEnforcementEnds instanceof Date
                        ? lock.timeEnforcementEnds.getTime()
                        : Number(lock.timeEnforcementEnds) || (Date.now() + 120_000)
                    sock._reachoutLockedUntil = Math.max(sock._reachoutLockedUntil || 0, endsAt)
                } else {
                    sock._reachoutLockedUntil = 0
                }
            }
        }
        sock.ev.on('connection.update', onConnUpdate)
        sock.ev.on('messages.upsert', onMessagesUpsert)
        sock.ev.on('groups.update', touchReal)
        sock.ev.on('group-participants.update', touchReal)
        sock._activityConnListener = onConnUpdate
        detachCallbacks.push(() => {
            try { sock.ev.off?.('connection.update', onConnUpdate) } catch {}
            try { sock.ev.off?.('messages.upsert', onMessagesUpsert) } catch {}
            try { sock.ev.off?.('groups.update', touchReal) } catch {}
            try { sock.ev.off?.('group-participants.update', touchReal) } catch {}
        })
    }

    sock._activityDetach = () => {
        for (const fn of detachCallbacks) fn()
    }

    return sock
}

/**
 * Envía un ping IQ activo (`w:p`) con timeout acotado para comprobar si un socket
 * silencioso sigue respondiendo en el servidor de WhatsApp.
 */
export async function probeSocketHealth(sock, { timeoutMs = 10_000 } = {}) {
    if (!sock || typeof sock.query !== 'function') {
        return { ok: false, error: 'query_unavailable' }
    }
    const readyState = sock?.ws?.socket?.readyState ?? sock?.ws?.readyState
    if (readyState !== 1) {
        return { ok: false, error: `ws_state_${readyState}` }
    }
    const startedAt = Date.now()
    let timer = null
    try {
        await Promise.race([
            sock.query({
                tag: 'iq',
                attrs: {
                    id: sock.generateMessageTag?.() || `probe_${startedAt}`,
                    to: 's.whatsapp.net',
                    type: 'get',
                    xmlns: 'w:p',
                },
                content: [{ tag: 'ping', attrs: {} }],
            }, timeoutMs),
            new Promise((_, reject) => {
                timer = setTimeout(() => reject(new Error('probe timeout')), timeoutMs)
            }),
        ])
        return { ok: true, latencyMs: Date.now() - startedAt }
    } catch (err) {
        return { ok: false, error: err?.message || String(err || 'probe_failed') }
    } finally {
        if (timer) clearTimeout(timer)
    }
}

/**
 * Evaluación compartida del Watchdog para bot principal y sub-bots:
 * - Detecta socket cerrado/muerto
 * - Destraba event-buffer si quedó congelado en isBuffering()
 * - Detecta socket sin tramas de transporte
 * - Sondea activamente sockets con >N minutos sin tramas reales no-ping o sin mensajes antes de reiniciarlos
 */
export async function checkWatchdogSocketHealth(sock, {
    closedGraceMs = 0,
    connectingGraceMs = 45_000,
    connectingStuckMs = 90_000,
    staleFrameMs = 95_000,
    staleRealStanzaMs = 8 * 60_000,
    staleUpsertMs = 0,
    probeCooldownMs = 3 * 60_000,
    probeTimeoutMs = 10_000,
    isConnectingState = false,
} = {}) {
    if (!sock) return { status: 'missing' }
    const now = Date.now()
    const readyState = sock?.ws?.socket?.readyState ?? sock?.ws?.readyState

    if (isConnectingState && sock._connectingSince && (now - sock._connectingSince) > connectingStuckMs) {
        return { status: 'connecting_stuck' }
    }

    const isDead = !sock?.user || readyState === 2 || readyState === 3 || sock._isClosed
    if (isDead) {
        const closedAge = sock._closedAt ? (now - sock._closedAt) : Math.max(closedGraceMs, 30_000)
        if (closedAge >= closedGraceMs) {
            return { status: 'dead', closedAge }
        }
        return { status: 'grace' }
    }

    if (readyState === 1 && sock._connectedAt) {
        const connectedAge = now - sock._connectedAt
        if (connectedAge > connectingGraceMs) {
            const lastReal = sock._lastRealStanzaAt || sock._connectedAt
            const realSilenceMs = now - lastReal
            const lastUpsert = sock._lastUpsertAt || sock._connectedAt
            const upsertSilenceMs = now - lastUpsert

            if (typeof sock.ev?.isBuffering === 'function' && sock.ev.isBuffering()) {
                const canFlush = !sock._lastBufferFlushAt || (now - sock._lastBufferFlushAt) > 30_000
                if (canFlush) {
                    sock._lastBufferFlushAt = now
                    try {
                        if (sock.ev.flush?.()) {
                            if (!(staleUpsertMs > 0 && connectedAge > staleUpsertMs && upsertSilenceMs > staleUpsertMs)) {
                                return { status: 'buffer_flushed' }
                            }
                        }
                    } catch {}
                }
            }

            if (sock._lastFrameAt && (now - sock._lastFrameAt) > staleFrameMs) {
                return { status: 'zombie_transport', silenceMs: now - sock._lastFrameAt }
            }

            const needsRealProbe = realSilenceMs > staleRealStanzaMs &&
                (!sock._lastProbeAt || (now - sock._lastProbeAt) > probeCooldownMs)
            const needsUpsertProbe = staleUpsertMs > 0 &&
                connectedAge > staleUpsertMs &&
                upsertSilenceMs > staleUpsertMs &&
                (!sock._lastUpsertProbeAt || (now - sock._lastUpsertProbeAt) > probeCooldownMs)

            if (needsRealProbe || needsUpsertProbe) {
                if (needsRealProbe) sock._lastProbeAt = now
                if (needsUpsertProbe) sock._lastUpsertProbeAt = now
                const probe = await probeSocketHealth(sock, { timeoutMs: probeTimeoutMs })
                if (!probe.ok) {
                    return {
                        status: 'zombie_probe_failed',
                        silenceMs: Math.max(realSilenceMs, upsertSilenceMs),
                        error: probe.error,
                    }
                }
                sock._lastProbeOkAt = Date.now()
                if (staleUpsertMs > 0 && connectedAge > staleUpsertMs && upsertSilenceMs > staleUpsertMs) {
                    return {
                        status: 'silent_no_messages',
                        silenceMs: upsertSilenceMs,
                        hadAnyUpsert: Boolean(sock._lastUpsertAt),
                        latencyMs: probe.latencyMs,
                    }
                }
                return {
                    status: 'probe_ok_idle',
                    silenceMs: realSilenceMs,
                    latencyMs: probe.latencyMs,
                }
            }
        }
    }

    return { status: 'ok' }
}

/**
 * Verifica si el socket sigue sano para responder comandos.
 * Detecta sockets cerrados, en reconexión o congelados ("half-open") sin actividad WA reciente.
 */
export function isSocketHealthy(sock, {
    mainConn = null,
    stoppedState = null,
    staleThresholdMs = 120_000,
    connectingGraceMs = 45_000,
    peerBots = null,
    staleMainUpsertMs = 5 * 60_000,
} = {}) {
    if (!sock?.user) return false
    const readyState = sock?.ws?.socket?.readyState ?? sock?.ws?.readyState
    if (readyState !== 1) return false
    if (sock._isClosed || sock._disconnected || sock._intentionalClose || sock._reconnecting) return false
    if (sock._silentDeafSince > 0) return false

    if (mainConn && sock === mainConn) {
        if (stoppedState === 'close' || global._mainBotReconnecting || global._fatalMainStop) return false
    }

    const now = Date.now()
    if (sock._connectedAt && sock._lastFrameAt && (now - sock._connectedAt) > connectingGraceMs) {
        if ((now - sock._lastFrameAt) > staleThresholdMs) {
            return false
        }
    }

    if (mainConn && sock === mainConn && Array.isArray(peerBots) && staleMainUpsertMs > 0 && sock._connectedAt) {
        if ((now - sock._connectedAt) > staleMainUpsertMs) {
            const mainLastUpsert = sock._lastUpsertAt || sock._connectedAt
            if ((now - mainLastUpsert) > staleMainUpsertMs) {
                const peerSawTraffic = peerBots.some((peer) => {
                    if (!peer || peer === sock || !peer.user) return false
                    const peerState = peer?.ws?.socket?.readyState ?? peer?.ws?.readyState
                    if (peerState !== 1 || peer._isClosed || peer._reconnecting || peer._intentionalClose) return false
                    const peerUpsert = peer._lastUpsertAt || 0
                    return peerUpsert > (mainLastUpsert + 60_000) && (now - peerUpsert) < staleMainUpsertMs
                })
                if (peerSawTraffic) {
                    return false
                }
            }
        }
    }

    return true
}

/**
 * Clasifica razones de desconexión de Baileys v7 equilibrando recuperación y protección anti-ban.
 */
export function classifyDisconnectReason(reason, {
    pairingCompleted = true,
    consecutiveBadSession = 0,
    maxBadSessionRetries = 3,
} = {}) {
    if (reason === 428 && !pairingCompleted) {
        return { action: 'stop', fatal: false, cleanSession: false, code: 428, key: 'pairing_closed_428' }
    }

    switch (reason) {
        case DisconnectReason.loggedOut:
        case 401:
            return { action: 'stop', fatal: true, cleanSession: true, code: 401, key: 'loggedOut_401' }

        case DisconnectReason.forbidden:
        case 403:
            return { action: 'stop', fatal: true, cleanSession: true, code: 403, key: 'forbidden_403' }

        case 405:
            return { action: 'stop', fatal: true, cleanSession: true, code: 405, key: 'rejected_405' }

        case DisconnectReason.multideviceMismatch:
        case 411:
            return { action: 'stop', fatal: true, cleanSession: false, code: 411, key: 'multideviceMismatch_411' }

        case 419:
            return { action: 'stop', fatal: true, cleanSession: false, code: 419, key: 'suspended_419' }

        case DisconnectReason.connectionReplaced:
        case 440:
            return { action: 'stop', fatal: false, cleanSession: false, code: 440, key: 'connectionReplaced_440' }

        case DisconnectReason.restartRequired:
        case 515:
            return { action: 'reconnect', fast: true, code: 515, key: 'restartRequired_515' }

        case DisconnectReason.connectionClosed:
        case 428:
            return { action: 'reconnect', fast: false, code: 428, key: 'connectionClosed_428' }

        case DisconnectReason.connectionLost:
        case DisconnectReason.timedOut:
        case 408:
            return { action: 'reconnect', fast: false, code: 408, key: 'connectionLost_408' }

        case DisconnectReason.unavailableService:
        case 503:
            return { action: 'reconnect', fast: false, code: 503, key: 'unavailable_503' }

        case DisconnectReason.badSession:
        case 500:
            if (consecutiveBadSession < maxBadSessionRetries) {
                return {
                    action: 'reconnect',
                    fast: false,
                    countBadSession: true,
                    code: 500,
                    key: 'badSession_transient_500',
                }
            }
            return {
                action: 'stop',
                fatal: true,
                cleanSession: false,
                code: 500,
                key: 'badSession_exhausted_500',
            }

        default:
            return {
                action: 'reconnect',
                fast: false,
                code: reason || 0,
                key: reason ? `unknown_${reason}` : 'unknown_empty',
            }
    }
}

/**
 * Cierra limpiamente un socket de Baileys evitando listeners residuales, keepAlive zombi y doble reconexión.
 */
export async function cleanCloseSocket(sock) {
    if (!sock) return
    sock._intentionalClose = true
    sock._isClosed = true

    if (sock.storeGcInterval) {
        clearInterval(sock.storeGcInterval)
        sock.storeGcInterval = null
    }
    const withTimeout = (promise, ms = 3000) => Promise.race([
        Promise.resolve(promise).catch(() => {}),
        new Promise((resolve) => setTimeout(resolve, ms)),
    ])

    try {
        if (typeof sock._voipOwnerCleanup === 'function') {
            await withTimeout(sock._voipOwnerCleanup(), 3000)
        }
    } catch {}

    try { sock._signalCache?.close?.() } catch {}
    try { sock._activityDetach?.() } catch {}
    try { sock.ev?.removeAllListeners?.() } catch {}

    // Liberar metadata/mensajes pesados en conn.chats del socket cerrado sin destruir el objeto
    if (sock.chats && typeof sock.chats === 'object') {
        try {
            for (const jid of Object.keys(sock.chats)) {
                const entry = sock.chats[jid]
                if (entry && typeof entry === 'object') {
                    delete entry.metadata
                    delete entry.messages
                }
                delete sock.chats[jid]
            }
        } catch {}
    }
    try { sock._chatLastAccess?.clear?.() } catch {}
    try { sock._userDevicesCache?.flushAll?.() } catch {}

    try {
        if (typeof sock.end === 'function') {
            await withTimeout(sock.end(undefined), 3000)
        }
    } catch {}

    try {
        const rawWs = sock.ws?.socket
        if (typeof sock.ws?.close === 'function') {
            await withTimeout(sock.ws.close(), 3000)
        } else if (rawWs && rawWs.readyState !== 3) {
            rawWs.close()
        }
    } catch {}
}

/**
 * Serializa y aplica debounce a saveCreds para evitar escrituras simultáneas sobre creds.json,
 * exponiendo flush() para persistir antes de reconectar o apagar el servidor.
 */
export function createDebouncedCredsSaver(saveCreds, { delayMs = 800, sanitizeUpdate = null } = {}) {
    let timer = null
    let writing = Promise.resolve()
    let pending = false
    let cancelled = false

    const runSave = () => {
        if (cancelled || typeof saveCreds !== 'function') return Promise.resolve()
        pending = false
        writing = writing
            .then(() => {
                if (cancelled) return undefined
                return Promise.resolve(saveCreds())
            })
            .catch((e) => {
                if (cancelled && e?.code === 'ENOENT') return undefined
                console.error('[CredsSaver] Error guardando creds:', e?.message || e)
            })
        return writing
    }

    const onUpdate = (update) => {
        if (cancelled) return
        if (typeof sanitizeUpdate === 'function' && update) {
            try { sanitizeUpdate(update) } catch {}
        }
        pending = true
        if (timer) clearTimeout(timer)
        timer = setTimeout(() => {
            timer = null
            void runSave()
        }, delayMs)
    }

    onUpdate.flush = async () => {
        if (timer) {
            clearTimeout(timer)
            timer = null
        }
        if (cancelled) {
            pending = false
            await writing
            return
        }
        if (pending) {
            await runSave()
        } else {
            await writing
        }
    }

    onUpdate.cancel = async () => {
        cancelled = true
        pending = false
        if (timer) {
            clearTimeout(timer)
            timer = null
        }
        await writing.catch(() => {})
    }

    return onUpdate
}

const SHARED_USER_DEVICES_GLOBAL_KEY = '__ikaiSharedUserDevicesState'
const DEFAULT_USER_DEVICES_TTL_MS = 60 * 60 * 1000 // 1 hora
const DEFAULT_USER_DEVICES_MAX_KEYS = 10_000
const USER_DEVICES_PRUNE_INTERVAL_MS = 10 * 60 * 1000

function normalizeDeviceCacheUserKey(key) {
    if (typeof key !== 'string') return ''
    const atIdx = key.indexOf('@')
    const base = atIdx === -1 ? key : key.slice(0, atIdx)
    const colonIdx = base.indexOf(':')
    return colonIdx === -1 ? base : base.slice(0, colonIdx)
}

function getSocketSelfUserKeys(sockOrProvider) {
    let target = sockOrProvider
    if (typeof sockOrProvider === 'function') {
        try { target = sockOrProvider() } catch { target = null }
    }
    const me = target?.user || target?.authState?.creds?.me || target?.creds?.me || target?.me
    const selfKeys = new Set()
    if (me?.id) {
        const pnKey = normalizeDeviceCacheUserKey(String(me.id))
        if (pnKey) selfKeys.add(pnKey)
    }
    if (me?.lid) {
        const lidKey = normalizeDeviceCacheUserKey(String(me.lid))
        if (lidKey) selfKeys.add(lidKey)
    }
    return selfKeys
}

/**
 * Crea una instancia acotada LRU+TTL de store compatible con Baileys PossiblyExtendedCacheStore.
 */
export function createSharedUserDevicesStore({
    ttlMs = DEFAULT_USER_DEVICES_TTL_MS,
    maxKeys = DEFAULT_USER_DEVICES_MAX_KEYS,
    pruneIntervalMs = 0,
} = {}) {
    const map = new Map()
    const stats = { hits: 0, misses: 0, sets: 0, evictions: 0 }

    const pruneExpired = (now = Date.now()) => {
        for (const [k, entry] of map.entries()) {
            if (entry.expiresAt <= now) map.delete(k)
        }
    }

    const evictOverflow = (now = Date.now()) => {
        if (map.size <= maxKeys) return
        pruneExpired(now)
        while (map.size > maxKeys) {
            const oldestKey = map.keys().next().value
            if (oldestKey === undefined) break
            map.delete(oldestKey)
            stats.evictions++
        }
    }

    const get = (key) => {
        if (key === undefined || key === null) return undefined
        const k = String(key)
        const entry = map.get(k)
        if (!entry) {
            stats.misses++
            return undefined
        }
        const now = Date.now()
        if (entry.expiresAt <= now) {
            map.delete(k)
            stats.misses++
            return undefined
        }
        map.delete(k)
        map.set(k, entry)
        stats.hits++
        return entry.value
    }

    const set = (key, value, ttlSeconds) => {
        if (key === undefined || key === null) return false
        const k = String(key)
        if (value === undefined) {
            map.delete(k)
            return true
        }
        const now = Date.now()
        const effectiveTtlMs = (typeof ttlSeconds === 'number' && Number.isFinite(ttlSeconds) && ttlSeconds > 0)
            ? ttlSeconds * 1000
            : ttlMs
        if (map.has(k)) map.delete(k)
        map.set(k, { value, expiresAt: now + effectiveTtlMs })
        stats.sets++
        evictOverflow(now)
        return true
    }

    const del = (key) => {
        if (key === undefined || key === null) return 0
        return map.delete(String(key)) ? 1 : 0
    }

    const mdel = (keys) => {
        const list = Array.isArray(keys) ? keys : [keys]
        let removed = 0
        for (const key of list) {
            if (key !== undefined && key !== null && map.delete(String(key))) removed++
        }
        return removed
    }

    const mget = (keys) => {
        const out = {}
        if (!Array.isArray(keys)) return out
        for (const key of keys) {
            const val = get(key)
            if (val !== undefined) out[String(key)] = val
        }
        return out
    }

    const mset = (entries) => {
        if (!Array.isArray(entries)) return true
        for (const entry of entries) {
            if (!entry || entry.key === undefined || entry.key === null) continue
            const val = entry.value !== undefined ? entry.value : entry.val
            set(entry.key, val, entry.ttl)
        }
        return true
    }

    let pruneTimer = null
    if (typeof pruneIntervalMs === 'number' && pruneIntervalMs > 0) {
        pruneTimer = setInterval(() => {
            try { pruneExpired() } catch {}
        }, pruneIntervalMs)
        pruneTimer.unref?.()
    }

    return {
        get,
        set,
        del,
        mdel,
        mget,
        mset,
        has: (key) => get(key) !== undefined,
        keys: () => Array.from(map.keys()),
        pruneExpired,
        flushAll: () => { map.clear() },
        close: () => {
            if (pruneTimer) {
                clearInterval(pruneTimer)
                pruneTimer = null
            }
            map.clear()
        },
        get size() { return map.size },
        getStats: () => ({ ...stats, size: map.size, maxKeys, ttlMs }),
    }
}

export { createSharedUserDevicesStore as createBoundedCache }

/**
 * Retorna el store global único de dispositivos de usuarios compartido entre bot principal y subbots.
 */
export function getSharedUserDevicesStore(options = {}) {
    let store = globalThis[SHARED_USER_DEVICES_GLOBAL_KEY]
    if (!store) {
        store = createSharedUserDevicesStore(options)
        const timer = setInterval(() => {
            try { store.pruneExpired() } catch {}
        }, USER_DEVICES_PRUNE_INTERVAL_MS)
        timer.unref?.()
        store._pruneTimer = timer
        globalThis[SHARED_USER_DEVICES_GLOBAL_KEY] = store
    }
    return store
}

/**
 * Envuelve el store global compartido de dispositivos aislando las claves propias del socket
 * (`me.id` / `me.lid`) para evitar que `extractDeviceJids` contamine a otros bots conectados.
 */
export function createSocketUserDevicesCache(sockOrProvider = null, options = {}) {
    const shared = options.store || getSharedUserDevicesStore(options)
    const defaultTtlMs = typeof options.ttlMs === 'number' && options.ttlMs > 0
        ? options.ttlMs
        : DEFAULT_USER_DEVICES_TTL_MS
    const selfCache = new Map()
    const MAX_SELF_ENTRIES = 50

    const getSelf = (key) => {
        const k = String(key)
        const entry = selfCache.get(k)
        if (!entry) return undefined
        if (entry.expiresAt <= Date.now()) {
            selfCache.delete(k)
            return undefined
        }
        return entry.value
    }

    const setSelf = (key, value, ttlSeconds) => {
        const k = String(key)
        if (value === undefined) {
            selfCache.delete(k)
            return true
        }
        const effectiveTtlMs = (typeof ttlSeconds === 'number' && Number.isFinite(ttlSeconds) && ttlSeconds > 0)
            ? ttlSeconds * 1000
            : defaultTtlMs
        if (selfCache.has(k)) selfCache.delete(k)
        selfCache.set(k, { value, expiresAt: Date.now() + effectiveTtlMs })
        while (selfCache.size > MAX_SELF_ENTRIES) {
            const oldest = selfCache.keys().next().value
            if (oldest === undefined) break
            selfCache.delete(oldest)
        }
        return true
    }

    const isSelfKey = (key, selfKeys) => {
        if (typeof key !== 'string' || !selfKeys.size) return false
        const norm = normalizeDeviceCacheUserKey(key)
        return Boolean(norm && selfKeys.has(norm))
    }

    return {
        get(key) {
            if (key === undefined || key === null) return undefined
            const selfKeys = getSocketSelfUserKeys(sockOrProvider)
            if (isSelfKey(String(key), selfKeys)) return getSelf(key)
            return shared.get(key)
        },
        set(key, value, ttlSeconds) {
            if (key === undefined || key === null) return false
            const selfKeys = getSocketSelfUserKeys(sockOrProvider)
            if (isSelfKey(String(key), selfKeys)) return setSelf(key, value, ttlSeconds)
            return shared.set(key, value, ttlSeconds)
        },
        del(key) {
            if (key === undefined || key === null) return 0
            const selfKeys = getSocketSelfUserKeys(sockOrProvider)
            if (isSelfKey(String(key), selfKeys)) {
                const removedSelf = selfCache.delete(String(key)) ? 1 : 0
                shared.del(key)
                return removedSelf
            }
            return shared.del(key)
        },
        mdel(keys) {
            const list = Array.isArray(keys) ? keys : [keys]
            const selfKeys = getSocketSelfUserKeys(sockOrProvider)
            let removed = 0
            const peerKeys = []
            for (const key of list) {
                if (key === undefined || key === null) continue
                const k = String(key)
                if (isSelfKey(k, selfKeys)) {
                    if (selfCache.delete(k)) removed++
                    peerKeys.push(k) // también invalida el entry compartido si existiera
                } else {
                    peerKeys.push(k)
                }
            }
            if (peerKeys.length) {
                const sharedRemoved = shared.mdel(peerKeys)
                if (!removed) removed = sharedRemoved
            }
            return removed
        },
        mget(keys) {
            const out = {}
            if (!Array.isArray(keys)) return out
            const selfKeys = getSocketSelfUserKeys(sockOrProvider)
            const peerKeys = []
            for (const key of keys) {
                if (key === undefined || key === null) continue
                const k = String(key)
                if (isSelfKey(k, selfKeys)) {
                    const val = getSelf(k)
                    if (val !== undefined) out[k] = val
                } else {
                    peerKeys.push(k)
                }
            }
            if (peerKeys.length) {
                const peerRes = shared.mget(peerKeys)
                for (const k of Object.keys(peerRes)) {
                    out[k] = peerRes[k]
                }
            }
            return out
        },
        mset(entries) {
            if (!Array.isArray(entries)) return true
            const selfKeys = getSocketSelfUserKeys(sockOrProvider)
            const peerEntries = []
            for (const entry of entries) {
                if (!entry || entry.key === undefined || entry.key === null) continue
                const k = String(entry.key)
                const val = entry.value !== undefined ? entry.value : entry.val
                if (isSelfKey(k, selfKeys)) {
                    setSelf(k, val, entry.ttl)
                } else {
                    peerEntries.push(entry)
                }
            }
            if (peerEntries.length) shared.mset(peerEntries)
            return true
        },
        // flushAll/close del socket jamás limpian el store compartido de otros bots
        flushAll() {
            selfCache.clear()
        },
        close() {
            selfCache.clear()
        },
        getSharedStats() {
            return shared.getStats()
        },
    }
}
