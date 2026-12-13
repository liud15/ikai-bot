import { smsg } from './lib/simple.js'
import { format } from 'util'
import { fileURLToPath } from 'url'
import path, { join } from 'path'
import { unwatchFile, watchFile, existsSync, readFileSync, statSync } from 'fs'
import chalk from 'chalk'
const _printFilePath = join(path.dirname(fileURLToPath(import.meta.url)), './lib/print.js')
const getPrintFileVer = () => {
    try { return Math.floor(statSync(_printFilePath).mtimeMs || 0) } catch { return Date.now() }
}
let printMessage = (await import(`./lib/print.js?v=${getPrintFileVer()}`)).default
unwatchFile(_printFilePath)
watchFile(_printFilePath, async () => {
    console.log(chalk.magenta("Se actualizo 'lib/print.js' (recargando módulo)"))
    try {
        const fresh = await import(`./lib/print.js?v=${getPrintFileVer()}`)
        if (typeof fresh?.default === 'function') printMessage = fresh.default
    } catch (e) {
        console.error('[handler] Error recargando lib/print.js:', e?.message || e)
    }
})
import downloadSemaphore from './lib/download-semaphore.js'
import { botContext, getEffectiveSubbotConfig } from './lib/bot-context.js'
import { isSocketHealthy } from './lib/connection-guard.js'
import { recordDiagCounter } from './lib/diag-logger.js'
import {
    cleanupExpiredPrimaryBot,
    computeGroupBotDecision,
    coordinateGroupAction,
    evictRemovedParticipantsFromCache,
    filterEligibleGroupBots,
    isBotAllowedByAntiLag,
    waitForPrimaryOrTakeover,
} from './lib/group-routing.js'
const isNumber = x => typeof x === 'number' && !isNaN(x)
const delay = ms => isNumber(ms) && new Promise(resolve => setTimeout(function () {
    clearTimeout(this)
    resolve()
}, ms))

function stripDevice(jid = '') {
    if (!jid) return ''
    const str = String(jid)
    let raw = str.split('@')[0]
    raw = raw.split(':')[0]
    if (str.endsWith('@lid')) return raw + '@lid'
    if (str.endsWith('@g.us') || str.endsWith('@newsletter') || str.endsWith('@broadcast')) return str
    return raw + '@s.whatsapp.net'
}

function isChannelChat(chatJid = '', senderJid = '', isGroup = false) {
    if (isGroup) return false
    const c = String(chatJid || '')
    const s = String(senderJid || '')
    if (c.endsWith('@g.us')) return false
    if (c.endsWith('@newsletter') || s.endsWith('@newsletter')) return true
    const cBase = c.split('@')[0].split(':')[0]
    const sBase = s.split('@')[0].split(':')[0]
    return /^120363\d{10,}$/.test(cBase) || /^120363\d{10,}$/.test(sBase)
}

global.getJidNum = (jid = '') => {
    if (!jid) return ''
    const str = String(jid)
    let raw = str.split('@')[0]
    raw = raw.split(':')[0]
    return raw
}

function getSocketJid(conn) {
    const raw = conn?.user?.jid || conn?.user?.id || ''
    if (!raw) return ''

    try {
        return stripDevice(conn?.decodeJid?.(raw) || raw)
    } catch {
        return stripDevice(raw)
    }
}

function isSocketOpen(conn) {
    const readyState =
        conn?.ws?.socket?.readyState ??
        conn?.ws?.readyState

    return readyState === 1
}

function isBotAlive(conn) {
    return isSocketHealthy(conn, {
        mainConn: global.conn,
        stoppedState: global.stopped,
        staleThresholdMs: 120_000,
        peerBots: [global.conn, ...(global.conns || [])],
        staleMainUpsertMs: 5 * 60_000,
    })
}

function getBotIdentities(conn) {
    if (!conn) return { knownIds: new Set(), knownPhones: new Set() }
    if (conn._cachedIdentities && (Date.now() - conn._cachedIdentities.timestamp < 120_000)) {
        return conn._cachedIdentities
    }

    const knownIds = new Set()
    const knownPhones = new Set()

    const rawId = conn.user?.id || conn._sessionJid || ''
    const rawLid = conn.user?.lid || conn.authState?.creds?.me?.lid || conn._sessionLid || ''
    const rawJid = conn.user?.jid || ''
    const rawPhone = conn._sessionPhone || ''

    for (const val of [rawId, rawLid, rawJid, rawPhone]) {
        if (!val) continue
        const clean = stripDevice(val)
        knownIds.add(clean)
        const digits = clean.split('@')[0].replace(/\D/g, '')
        if (digits) {
            knownPhones.add(digits)
            knownIds.add(`${digits}@s.whatsapp.net`)
            knownIds.add(`${digits}@lid`)
        }
    }

    const identities = { knownIds, knownPhones, timestamp: Date.now() }
    conn._cachedIdentities = identities
    return identities
}

function isBotInGroup(conn, participants) {
    if (!conn || !Array.isArray(participants) || participants.length === 0) return false

    const { knownIds, knownPhones } = getBotIdentities(conn)
    const lidmap = global.db?.data?.lidmap || {}

    return participants.some(p => {
        if (!p) return false
        const pId = stripDevice(p.id || '')
        const pLid = stripDevice(p.lid || '')
        const pPhone = stripDevice(p.phoneNumber || '')

        // Coincidencia directa por JID o LID conocido
        if (pId && knownIds.has(pId)) return true
        if (pLid && knownIds.has(pLid)) return true

        // Coincidencia por teléfono directo
        const phoneDigits = (pPhone || pId).split('@')[0].replace(/\D/g, '')
        if (phoneDigits && knownPhones.has(phoneDigits)) return true

        // Coincidencia O(1) vía lidmap (si el participante es un LID y mapea al teléfono del bot)
        if (pId.endsWith('@lid')) {
            const lidKey = pId.split('@')[0]
            const mapped = lidmap[lidKey] || lidmap[pId]
            if (mapped) {
                const mappedPhone = stripDevice(String(mapped)).split('@')[0].replace(/\D/g, '')
                if (knownPhones.has(mappedPhone)) return true
            }
        }

        return false
    })
}

function getMessageContextInfo(message = {}) {
    if (!message || typeof message !== 'object') return null

    for (const content of Object.values(message)) {
        if (content?.contextInfo) return content.contextInfo
    }

    return null
}

function getAlternateJid(m) {
    const contextInfo = getMessageContextInfo(m?.message)

    return (
        m?.key?.participantAlt ||
        m?.key?.remoteJidAlt ||
        contextInfo?.participantAlt ||
        contextInfo?.remoteJidAlt ||
        null
    )
}

function cloneRegex(regex) {
    return new RegExp(
        regex.source,
        regex.flags.replace(/[gy]/g, '')
    )
}

// ── Cache de RegExp para matchPrefix ──────────────────────────────────────
// FIX PERF: Antes se creaba `new RegExp` en CADA llamada — se ejecuta por plugin
// (304 plugins) por mensaje → ~300 allocs de RegExp por mensaje bajo carga.
// Ahora: memoizamos por prefijo (los prefijos son estáticos en runtime).
const _prefixRegexCache = new Map()
const _PREFIX_REGEX_CACHE_MAX = 64

function getPrefixRegex(prefix) {
    if (prefix instanceof RegExp) return cloneRegex(prefix)
    const key = String(prefix)
    let regex = _prefixRegexCache.get(key)
    if (!regex) {
        if (_prefixRegexCache.size >= _PREFIX_REGEX_CACHE_MAX) {
            // Evitar crecimiento ilimitado: limpiar todo si excede
            _prefixRegexCache.clear()
        }
        regex = new RegExp(`^${escapeRegExp(key)}`)
        _prefixRegexCache.set(key, regex)
    }
    // cloneRegex para evitar estado lastIndex de flags 'g'/'y' compartido
    return cloneRegex(regex)
}

function matchPrefix(prefix, text = '') {
    const regex = getPrefixRegex(prefix)
    return [regex.exec(text), regex]
}

function commandMatches(rule, command = '') {
    if (rule instanceof RegExp) {
        return cloneRegex(rule).test(command)
    }

    if (Array.isArray(rule)) {
        return rule.some(item =>
            item instanceof RegExp
                ? cloneRegex(item).test(command)
                : item === command
        )
    }

    return typeof rule === 'string'
        ? rule === command
        : false
}

function escapeRegExp(value = '') {
    return String(value).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function normalizeAuthJid(value) {
    const raw = Array.isArray(value) ? value[0] : value
    if (!raw) return null
    const text = stripDevice(String(raw).trim())
    if (!text) return null
    if (text.endsWith('@lid') || text.endsWith('@s.whatsapp.net')) return text
    const number = text.replace(/[^0-9]/g, '')
    return number ? `${number}@s.whatsapp.net` : null
}

/**
 * Determina qué plugins pueden ejecutarse cuando el chat está desactivado
 * por `#banchat`, `#bot off` o `#bot off all`.
 * Incluso si el remitente es ROwner/Owner, los comandos normales (como `#rw`)
 * permanecen silenciados y solo se permiten controles de reactivación o diagnóstico.
 */
export function isPluginAllowedWhenChatDisabled(name = '', {
    isROwner = false,
    isOwner = false,
    isAdmin = false,
    isGlobalBotOff = false,
    forBeforeHook = false
} = {}) {
    if (name.endsWith('grupo-unbanchat.js')) {
        return isGlobalBotOff ? Boolean(isROwner) : Boolean(isAdmin || isROwner)
    }
    if (forBeforeHook && name.endsWith('owner-bangroup.js')) {
        return true
    }
    if (!isROwner) return false
    return (
        name.endsWith('owner-exec.js') ||
        name.endsWith('owner-exec2.js') ||
        name.endsWith('owner-diagnose.js') ||
        name.endsWith('owner-bangroup.js') ||
        name.endsWith('grupo-delete.js')
    )
}

function normalizeAuthList(list = []) {
    return [...new Set(list.map(normalizeAuthJid).filter(Boolean))]
}

// Utilidades de LID internas con caché ultra-rápido en memoria
// FIX LEAK: Mapas sin límite crecían indefinidamente con usuarios únicos.
// Ahora son LRU con tope (8k entradas ≈ uso realista de 200 grupos).
const _lidToPnCache = new Map()
const _pnToLidCache = new Map()
const _pnToLidMissCache = new Map()
const _LID_CACHE_MAX = 8000
const _LID_MISS_TTL_MS = 120_000
const _LID_INDEX_TTL_MS = 10 * 60 * 1000
let _pnToLidDbIndex = null
let _pnToLidDbIndexAt = 0
let _pnToLidDbIndexTimer = null

function _lidCacheSet(map, key, value) {
    if (map.size >= _LID_CACHE_MAX) {
        const oldest = map.keys().next().value
        if (oldest !== undefined) map.delete(oldest)
    }
    map.set(key, value)
}

function _lookupPnInLidmapIndex(target) {
    const lidmap = global.db?.data?.lidmap
    if (!lidmap || typeof lidmap !== 'object') return null

    const now = Date.now()
    if (!_pnToLidDbIndex || (now - _pnToLidDbIndexAt) > _LID_INDEX_TTL_MS) {
        const index = new Map()
        for (const lid in lidmap) {
            const mapped = lidmap[lid]
            if (!mapped) continue
            const cleanPn = stripDevice(mapped)
            if (cleanPn && !index.has(cleanPn)) {
                index.set(cleanPn, stripDevice(lid))
            }
        }
        _pnToLidDbIndex = index
        _pnToLidDbIndexAt = now
    }

    if (_pnToLidDbIndexTimer) clearTimeout(_pnToLidDbIndexTimer)
    _pnToLidDbIndexTimer = setTimeout(() => {
        _pnToLidDbIndex = null
        _pnToLidDbIndexAt = 0
        _pnToLidDbIndexTimer = null
    }, _LID_INDEX_TTL_MS)
    _pnToLidDbIndexTimer.unref?.()

    return _pnToLidDbIndex.get(target) || null
}

async function getPnForLid(lid, conn) {
    if (!lid?.endsWith('@lid')) return null
    const cleanLid = stripDevice(lid)
    if (_lidToPnCache.has(cleanLid)) return _lidToPnCache.get(cleanLid)

    // 1. Verificar primero en nuestra base de datos (lidmap guardado)
    const lidKey = cleanLid.split('@')[0];
    const mapped = global.db?.data?.lidmap?.[lidKey] || global.db?.data?.lidmap?.[cleanLid];
    if (mapped) {
        const normalized = stripDevice(String(mapped));
        const res = normalized.includes('@') ? normalized : `${normalized.replace(/[^0-9]/g, '')}@s.whatsapp.net`;
        _lidCacheSet(_lidToPnCache, cleanLid, res)
        _lidCacheSet(_pnToLidCache, stripDevice(res), cleanLid)
        return res;
    }

    // 2. Fallback a Signal Repository de Baileys
    const mapping = conn?.signalRepository?.lidMapping
    if (!mapping?.getPNForLID) return null

    try {
        const pn = await mapping.getPNForLID(cleanLid)
        if (!pn) return null

        const normalized = stripDevice(String(pn))
        const res = normalized.includes('@') ? normalized : `${normalized.replace(/[^0-9]/g, '')}@s.whatsapp.net`
        _lidCacheSet(_lidToPnCache, cleanLid, res)
        _lidCacheSet(_pnToLidCache, stripDevice(res), cleanLid)
        return res
    } catch {
        return null
    }
}

async function areJidsSameUserLid(jid1, jid2, conn) {
    if (!jid1 || !jid2) return false

    const first = stripDevice(jid1)
    const second = stripDevice(jid2)

    if (first === second) return true

    const lid = first.endsWith('@lid')
        ? first
        : second.endsWith('@lid')
            ? second
            : null

    const pn = first.endsWith('@s.whatsapp.net')
        ? first
        : second.endsWith('@s.whatsapp.net')
            ? second
            : null

    if (!lid || !pn) return false

    const resolvedPn = await getPnForLid(lid, conn)
    return Boolean(resolvedPn && stripDevice(resolvedPn) === pn)
}

export async function findParticipant(participants, jid, conn) {
    if (!Array.isArray(participants) || !jid) return null

    const target = stripDevice(jid)

    // 1. Búsqueda directa por JID, LID o número de teléfono
    let participant = participants.find(entry =>
        entry && (
            stripDevice(entry.id || '') === target ||
            stripDevice(entry.lid || '') === target ||
            stripDevice(entry.phoneNumber || '') === target
        )
    )

    if (participant) return participant

    // 2. Optimización crítica: si el target es el bot actual, usar su propio LID sin escanear BD
    if (conn && (target === stripDevice(conn.user?.jid || conn.user?.id || conn._sessionJid || ''))) {
        const myLid = stripDevice(conn.user?.lid || conn.authState?.creds?.me?.lid || conn._sessionLid || '')
        if (myLid) {
            participant = participants.find(entry =>
                entry && (
                    stripDevice(entry.id || '') === myLid ||
                    stripDevice(entry.lid || '') === myLid
                )
            )
            if (participant) return participant
        }
    }

    // 3. Si el target es un LID, resolver su número (PN) y buscar en los participantes
    if (target.endsWith('@lid')) {
        const pn = await getPnForLid(target, conn)
        if (pn) {
            const cleanPn = stripDevice(pn)
            participant = participants.find(entry =>
                entry && (
                    stripDevice(entry.id || '') === cleanPn ||
                    stripDevice(entry.phoneNumber || '') === cleanPn
                )
            )
        }
    } else if (target.endsWith('@s.whatsapp.net')) {
        // 4. Si el target es un PN, resolver su LID sin escaneo O(N) por mensaje
        let lidMatch = _pnToLidCache.get(target)
        if (!lidMatch) {
            const missAt = _pnToLidMissCache.get(target)
            if (!missAt || (Date.now() - missAt) >= _LID_MISS_TTL_MS) {
                const mapping = conn?.signalRepository?.lidMapping
                if (mapping?.getLIDForPN) {
                    try {
                        const mappedLid = await mapping.getLIDForPN(target)
                        if (mappedLid) {
                            const normLid = stripDevice(String(mappedLid))
                            lidMatch = normLid.includes('@') ? normLid : `${normLid}@lid`
                        }
                    } catch {}
                }

                if (!lidMatch && global.db?.data?.lidmap) {
                    const indexedLid = _lookupPnInLidmapIndex(target)
                    if (indexedLid) {
                        lidMatch = indexedLid.includes('@') ? indexedLid : `${indexedLid}@lid`
                    }
                }

                if (lidMatch) {
                    _pnToLidMissCache.delete(target)
                    _lidCacheSet(_pnToLidCache, target, lidMatch)
                    _lidCacheSet(_lidToPnCache, lidMatch, target)
                } else {
                    _lidCacheSet(_pnToLidMissCache, target, Date.now())
                }
            }
        }
        if (lidMatch) {
            participant = participants.find(entry =>
                entry && (
                    stripDevice(entry.id || '') === lidMatch ||
                    stripDevice(entry.lid || '') === lidMatch
                )
            )
        }
    }

    return participant || null
}

function getMessageTimestampMs(rawMessage) {
    if (!rawMessage) return 0
    const rawTs = rawMessage.messageTimestamp || rawMessage.timestamp || (rawMessage.message && rawMessage.message.messageTimestamp)
    if (!rawTs) return 0
    if (typeof rawTs === 'number') return rawTs > 1e11 ? rawTs : rawTs * 1000
    if (typeof rawTs === 'bigint') {
        const n = Number(rawTs)
        return n > 1e11 ? n : n * 1000
    }
    if (typeof rawTs === 'object') {
        const n = typeof rawTs.toNumber === 'function' ? rawTs.toNumber() : (Number(rawTs.low) || 0)
        return n > 1e11 ? n : n * 1000
    }
    const n = Number(rawTs)
    if (!isNaN(n) && n > 0) return n > 1e11 ? n : n * 1000
    return 0
}

export async function handler(chatUpdate) {
    this.msgqueque = this.msgqueque || []
    this.uptime = this.uptime || Date.now()
    if (!chatUpdate)
        return
    const messages = chatUpdate?.messages
    if (!Array.isArray(messages) || messages.length === 0)
        return

    const diagNum = (this?.user?.jid || this?.user?.id || this?._sessionPhone || 'unknown').split('@')[0].split(':')[0]
    const diagTag = this === global.conn ? 'MAIN' : `SUB +${diagNum}`

    // LRU: Marcar chats como accedidos para que el GC del store no los purgue
    if (this._chatLastAccess) {
        const now = Date.now()
        for (const msg of messages) {
            const chatId = msg?.key?.remoteJid
            if (chatId) this._chatLastAccess.set(chatId, now)
        }
    }

    // ── FILTRO 1: Descartar sincronización histórica ('append') ────────────
    // En Baileys, 'append' representa mensajes del historial que WhatsApp sincroniza
    // al conectar o reconectar. NUNCA deben disparar comandos ni plugins ni groupMetadata().
    if (chatUpdate.type && chatUpdate.type !== 'notify') {
        return
    }

    // ── FILTRO 2: Descartar mensajes previos al arranque y mensajes caducados ─
    // Solo responder a mensajes pedidos DESPUÉS del primer segundo de encendido/conexión.
    const botBootTime = this._connectionStartTime || this._connectedAt || this.uptime || global.startTime || Date.now()
    const minAllowedTime = botBootTime + 1000 // 1s después de encendido
    const now = Date.now()

    const validMessages = messages.filter(rawMessage => {
        if (!rawMessage) return false
        if (rawMessage.messageStubType === 2 || (!rawMessage.message && !rawMessage.messageStubType)) {
            recordDiagCounter(diagTag, 'rawNoMessage', 1)
        }
        const msgTimeMs = getMessageTimestampMs(rawMessage)

        // Si no tiene timestamp válido detectable, descartarlo estrictamente para evitar backlog histórico
        if (!msgTimeMs || isNaN(msgTimeMs) || msgTimeMs <= 0) {
            recordDiagCounter(diagTag, 'droppedPreBoot', 1)
            return false
        }

        // Descartar si el mensaje fue enviado antes del arranque / primer segundo de conexión
        if (msgTimeMs < minAllowedTime) {
            recordDiagCounter(diagTag, 'droppedPreBoot', 1)
            return false
        }

        // Descartar si el mensaje tiene más de 60 segundos de antigüedad (backlog retrasado)
        if ((now - msgTimeMs) > 60_000) {
            recordDiagCounter(diagTag, 'droppedStale', 1)
            return false
        }

        return true
    })

    if (validMessages.length === 0) {
        return
    }

    recordDiagCounter(diagTag, 'handled', validMessages.length)
    await this.pushMessage(validMessages).catch(console.error)

    global.db.data.subbots = global.db.data.subbots || {}
    const mySettings = getEffectiveSubbotConfig(this)

    await botContext.run(mySettings, async () => {
        // FIX CRÍTICO: Procesamiento concurrente de mensajes.
        // Cada mensaje válido se procesa en paralelo sin bloquear a los demás.
        await Promise.allSettled(
            validMessages.map(rawMessage =>
                processMessage.call(this, rawMessage, chatUpdate)
                    .catch(pluginError => {
                        console.error(
                            'Error crítico ejecutando proceso de mensaje:',
                            pluginError?.stack || pluginError
                        )
                    })
            )
        )
    })
}

async function processMessage(rawMessage, chatUpdate) {
    const conn = this

    /*
     * Debe declararse fuera del try porque también se utiliza en finally.
     * Las variables const/let declaradas dentro de try no existen en finally.
     */
    const botJid = getSocketJid(this)
    let _allowPrivateROwner = false

    let m = rawMessage
    if (!m)
        return;
    if (global.db.data == null)
        await global.loadDatabase()
    try {
        m = smsg(this, m) || m
        if (!m)
            return

        // Filtro de seguridad individual: ignorar mensajes sin timestamp, pre-arranque o caducados (>60s)
        const rawTsMs = getMessageTimestampMs(rawMessage) || getMessageTimestampMs(m)
        if (!rawTsMs || isNaN(rawTsMs) || rawTsMs <= 0) return
        const botBootTime = conn._connectionStartTime || conn._connectedAt || conn.uptime || global.startTime || Date.now()
        if (rawTsMs < (botBootTime + 1000) || (Date.now() - rawTsMs) > 60_000) {
            return
        }

        // Registrar membresía de grupo observada en tiempo real para failover determinista
        if (m.isGroup && m.chat) {
            this._knownGroups ??= new Set()
            if (this._knownGroups.size > 3000) this._knownGroups.clear()
            this._knownGroups.add(m.chat)
        }

        // ── Ignorar mensajes dentro de canales de WhatsApp ──────────────
        // Los canales (@newsletter) son de solo lectura para el bot.
        // Cualquier comando enviado ahí (ej: .menu) es silenciado.
        // FIX: Auto-react en canales desactivado para subbots (solo bot principal),
        //      probabilidad reducida al 10%, delay exponencial humano (10-60s).
        //      Esto evita que WhatsApp detecte patrones de automatización y banee los números.
        const _isChannelMsg = isChannelChat(m.chat, m.sender, m.isGroup)
        if (_isChannelMsg) {
            try {
                if (m.chat && m.chat.endsWith('@newsletter')) {
                    if (!global.autoReactChannelsLoaded) {
                        try {
                            const _file = join(process.cwd(), 'autoreact-channels.json')
                            if (existsSync(_file)) {
                                const _data = JSON.parse(readFileSync(_file, 'utf-8'))
                                global.autoReactChannels = Array.isArray(_data) ? _data : []
                            } else {
                                global.autoReactChannels = []
                            }
                        } catch { 
                            global.autoReactChannels = [] 
                        } finally {
                            global.autoReactChannelsLoaded = true;
                        }
                    }
                    const _autoReact = global.autoReactChannels

                    // FIX: Solo el bot principal reacciona en canales (subbots se saltan) y nunca bajo timelock
                    const _isMainBot = this === global.conn
                    const _canReact = _isMainBot && isBotAlive(this) && !(this._reachoutLockedUntil > Date.now())
                    if (_canReact && _autoReact.includes(m.chat) && !m.message?.reactionMessage && m.key?.id) {
                        // FIX: Solo reaccionar al 10% de posts (evita patrón detectable)
                        if (Math.random() < 0.10) {
                            // Obtener server_id — si no lo encontramos de forma confiable, NO reaccionar
                            const _serverId = m.key?.server_id || m.key?.serverId
                                || rawMessage?.messageServerID || rawMessage?.messageServerIdFull
                                || m?.messageServerID || m?.messageServerIdFull

                            if (_serverId) {
                                const _emojis = ['❤️', '🔥', '👏', '😍', '🫶', '💯', '🎉', '⭐', '👍', '💖', '🥰', '✨', '💜', '🙌']
                                const _emoji = _emojis[Math.floor(Math.random() * _emojis.length)]
                                // FIX: Delay exponencial (más humano) — mínimo 10s, promedio ~25s, máximo ~60s
                                const _delay = 10000 + Math.floor(-Math.log(Math.random()) * 15000)
                                const _chat = m.chat
                                const _conn = this
                                setTimeout(() => {
                                    if (typeof _conn.newsletterReactMessage === 'function') {
                                        _conn.newsletterReactMessage(_chat, _serverId, _emoji).catch(() => {})
                                    }
                                }, Math.min(_delay, 60000))
                            }
                        }
                    }
                }
            } catch (e) { console.log(`[AutoReact] 💥 ${e?.message}`) }
            return
        }
        // ─────────────────────────────────────────────────────────────────

        if (!botJid) return

        // El bot ahora manejará a los usuarios mediante sus LIDs de manera nativa 
        // para no perder la información de la base de datos (economy, logros, etc).
        // --- MIGRACIÓN AUTOMÁTICA DE DATOS (NÚMERO -> LID) ---
        // Si el usuario tenía su economía en su número real, la pasamos a su nuevo LID
        if (m.sender && (m.sender.endsWith('@lid') || (m.sender.endsWith('@s.whatsapp.net') && m.sender.split('@')[0].length >= 15))) {
            try {
                let realJid = null

                // En Baileys v7 los alternativos pueden llegar en MessageKey
                // o dentro de contextInfo, según el tipo de mensaje.
                const alternateJid = getAlternateJid(m)
                if (alternateJid?.endsWith('@s.whatsapp.net')) {
                    realJid = stripDevice(alternateJid)
                }
                
                // Intentar extraer el número real de los participantes del grupo
                if (!realJid && m.isGroup) {
                    const groupMeta = (this.chats?.[m.chat] || {}).metadata; // || await this.groupMetadata(m.chat).catch(_ => null); // Evitamos async pesados aquí
                    if (groupMeta && groupMeta.participants) {
                        const p = groupMeta.participants.find(p => p.id === m.sender || p.id === m.sender.replace('@s.whatsapp.net', '@lid'));
                        if (p && p.phoneNumber) {
                            realJid = p.phoneNumber.includes('@') ? p.phoneNumber : p.phoneNumber + '@s.whatsapp.net';
                        }
                    }
                }
                
                // Si encontramos su número real, migramos la DB
                if (realJid) {
                    const oldUser = global.db.data.users[realJid];
                    const currentUser = global.db.data.users[m.sender];
                    
                    if (oldUser && oldUser.exp > 0) {
                        // Si el usuario viejo tiene experiencia y el nuevo no (o tiene menos), transferimos
                        if (!currentUser || (currentUser.exp || 0) < oldUser.exp) {
                            global.db.data.users[m.sender] = {
                                ...oldUser,
                                jidViejo: realJid, // Marca de migración
                                name: oldUser.name || await this.getName(m.sender)
                            };
                        }
                    }
                }
            } catch (e) {
                console.error("Error en migración LID:", e);
            }
        }
        // --- FIN MIGRACIÓN ---

        m.exp = 0
        m.coin = false
        try {
            let user = global.db.data.users[m.sender]
            if (!user || typeof user !== 'object') {
                user = global.db.data.users[m.sender] = {}
            }
            if (user) {
                if (typeof user.name === 'object' || user.name === '[object Object]') {
                    user.name = typeof m.name === 'string' ? m.name : (await m.name || m.pushName || '');
                }
                if (!isNumber(user.exp))
                    user.exp = 0
                if (!isNumber(user.coin))
                    user.coin = 10
                if (!isNumber(user.joincount))
                    user.joincount = 1
                if (!isNumber(user.diamond))
                    user.diamond = 3
                if (!isNumber(user.lastadventure))
                    user.lastadventure = 0
                if (!isNumber(user.lastclaim))
                    user.lastclaim = 0
                if (!isNumber(user.health))
                    user.health = 100
                if (!isNumber(user.crime))
                    user.crime = 0
                if (!isNumber(user.lastcofre))
                    user.lastcofre = 0
                if (!isNumber(user.lastdiamantes))
                    user.lastdiamantes = 0
                if (!isNumber(user.lastpago))
                    user.lastpago = 0
                if (!isNumber(user.lastcode))
                    user.lastcode = 0
                if (!isNumber(user.lastcodereg))
                    user.lastcodereg = 0
                if (!isNumber(user.lastduel))
                    user.lastduel = 0
                if (!isNumber(user.lastmining))
                    user.lastmining = 0
                if (!('muto' in user))
                    user.muto = false
                if (!('premium' in user))
                    user.premium = false
                if (!user.premium)
                    user.premiumTime = 0
                if (!('registered' in user))
                    user.registered = false
                if (!('genre' in user))
                    user.genre = ''
                if (!('birth' in user))
                    user.birth = ''
                if (!('marry' in user))
                    user.marry = ''
                if (!('description' in user))
                    user.description = ''
                if (!('packstickers' in user))
                    user.packstickers = null
                if (!user.registered) {
                    if (!('name' in user))
                        user.name = typeof m.name === 'string' ? m.name : (await m.name || m.pushName || '');
                    if (!('wa_username' in user))
                        user.wa_username = ''
                    if (!isNumber(user.age))
                        user.age = -1
                    if (!isNumber(user.regTime))
                        user.regTime = -1
                }
                if (!isNumber(user.afk))
                    user.afk = -1
                if (!('afkReason' in user))
                    user.afkReason = ''
                if (!('role' in user))
                    user.role = 'Nuv'
                if (!('banned' in user))
                    user.banned = false
                if (!('useDocument' in user))
                    user.useDocument = false
                if (!isNumber(user.level))
                    user.level = 0
                if (!isNumber(user.bank))
                    user.bank = 0
                if (!isNumber(user.bankLimit))
                    user.bankLimit = 5000
                if (!isNumber(user.bankInterestTime))
                    user.bankInterestTime = Date.now()
                if (!isNumber(user.warn))
                    user.warn = 0
            } else
                global.db.data.users[m.sender] = {
                    exp: 0,
                    coin: 10,
                    joincount: 1,
                    diamond: 3,
                    lastadventure: 0,
                    health: 100,
                    lastclaim: 0,
                    lastcofre: 0,
                    lastdiamantes: 0,
                    lastcode: 0,
                    lastduel: 0,
                    lastpago: 0,
                    lastmining: 0,
                    lastcodereg: 0,
                    muto: false,
                    registered: false,
                    genre: '',
                    birth: '',
                    marry: '',
                    description: '',
                    packstickers: null,
                    name: typeof m.name === 'string' ? m.name : (await m.name || m.pushName || ''),
                    wa_username: '',
                    age: -1,
                    regTime: -1,
                    afk: -1,
                    afkReason: '',
                    banned: false,
                    useDocument: false,
                    bank: 0,
                    bankLimit: 5000,
                    bankInterestTime: Date.now(),
                    level: 0,
                    role: 'Nuv',
                    premium: false,
                    premiumTime: 0,
                }
            let chat = global.db.data.chats[m.chat]
            if (!chat || typeof chat !== 'object') {
                chat = global.db.data.chats[m.chat] = {}
            }
            if (chat) {
                if (!('isBanned' in chat))
                    chat.isBanned = false
                if (!('sAutoresponder' in chat))
                    chat.sAutoresponder = ''
                if (!('welcome' in chat))
                    chat.welcome = true
                if (!('autolevelup' in chat))
                    chat.autolevelup = false
                if (!('autoAceptar' in chat))
                    chat.autoAceptar = false
                if (!('autosticker' in chat))
                    chat.autosticker = false
                if (!('autoRechazar' in chat))
                    chat.autoRechazar = false
                if (!('autoresponder' in chat))
                    chat.autoresponder = false
                if (!('detect' in chat))
                    chat.detect = true
                if (!('antiBot' in chat))
                    chat.antiBot = false
                if (!('antiBot2' in chat))
                    chat.antiBot2 = false
                if (!('modoadmin' in chat))
                    chat.modoadmin = false
                if (!('antiLink' in chat))
                    chat.antiLink = false
                if (!('reaction' in chat))
                    chat.reaction = false
                if (!('sreact' in chat) || typeof chat.sreact !== 'object')
                    chat.sreact = {}
                if (!('nsfw' in chat))
                    chat.nsfw = false
                if (!('antifake' in chat))
                    chat.antifake = false
                if (!('delete' in chat))
                    chat.delete = false
                if (!isNumber(chat.expired))
                    chat.expired = 0
                if (!('antiLag' in chat))
                    chat.antiLag = false
                if (!('per' in chat))
                    chat.per = []
            } else
                global.db.data.chats[m.chat] = {
                    isBanned: false,
                    sAutoresponder: '',
                    welcome: true,
                    autolevelup: false,
                    autoresponder: false,
                    delete: false,
                    autoAceptar: false,
                    autoRechazar: false,
                    detect: true,
                    antiBot: false,
                    antiBot2: false,
                    modoadmin: false,
                    antiLink: false,
                    antifake: false,
                    reaction: false,
                    nsfw: false,
                    expired: 0,
                    antiLag: false,
                    per: [],
                }
            let settings = global.db.data.settings[botJid]
            if (!settings || typeof settings !== 'object') {
                settings = global.db.data.settings[botJid] = {}
            }
            if (settings) {
                if (!('self' in settings)) settings.self = false
                if (!('restrict' in settings)) settings.restrict = true
                if (!('jadibotmd' in settings)) settings.jadibotmd = true
                if (!('antiPrivate' in settings)) settings.antiPrivate = false
                if (!('welcome' in settings)) settings.welcome = ""
                if (!('bye' in settings)) settings.bye = ""
                if (!('botName' in settings)) settings.botName = ""
                if (!('autoread' in settings)) settings.autoread = false
                if (!('logo' in settings)) settings.logo = { banner: '', welcome: '' }
            } else global.db.data.settings[botJid] = {
                self: false,
                restrict: true,
                jadibotmd: true,
                antiPrivate: false,
                autoread: false,
                status: 0,
                botName: "",
                welcome: "",
                bye: "",
                logo: { banner: '', welcome: '' },
            }
        } catch (e) {
            console.error(e)
        }
        // Guard: durante reconexión/vinculación, el bot puede no estar listo.
        // FIX P0: Antes, si global.conn (bot principal) se reconectaba, mainBot era ""
        // y TODOS los sub-bots dejaban de procesar mensajes. Ahora cada bot verifica
        // su propio JID, y mainBot usa fallback vacío solo para antiLag.
        if (!botJid) return // Solo bloquear si ESTE bot no tiene JID
        const mainBot = getSocketJid(global.conn) || botJid // Fallback: si el principal no está listo, usar este bot

        const chat = global.db.data.chats[m.chat] || {}
        const myIdentities = getBotIdentities(this)

        if (!isBotAllowedByAntiLag(botJid, mainBot, chat, myIdentities)) {
            // Log SOLO una vez por grupo (no spam) — usar un Set global para tracking
            const _antiLagLogged = global._antiLagLoggedGroups ??= new Set()
            const _logKey = `${botJid}:${m.chat}`
            if (!_antiLagLogged.has(_logKey)) {
                console.log(`[antiLag] Bot ${botJid} bloqueado en ${m.chat} — no está en lista 'per'. Usa .addbot para agregarlo.`)
                _antiLagLogged.add(_logKey)
                // Limpiar el set cada 30min para no crecer indefinidamente
                if (_antiLagLogged.size > 200) _antiLagLogged.clear()
            }
            return
        }

        if (m.isBaileys) return
        // FIX: Filtrar mensajes vacíos (fallos de descifrado / ecos de protocolo)
        // Llegan como Conversation de 0 bytes de cualquier sender (incluidos subbots)
        // Preserva: reacciones (2B), media, stubs de grupo, mensajes con texto real
        if (!m.text && !m.messageStubType && 
            !m.message?.imageMessage && !m.message?.videoMessage && 
            !m.message?.documentMessage && !m.message?.audioMessage && 
            !m.message?.stickerMessage && !m.message?.reactionMessage &&
            !m.message?.contactMessage && !m.message?.contactsArrayMessage &&
            !m.message?.locationMessage && !m.message?.liveLocationMessage &&
            !m.message?.listResponseMessage && !m.message?.buttonsResponseMessage &&
            !m.message?.templateButtonReplyMessage && !m.message?.pollCreationMessage &&
            !m.message?.pollUpdateMessage && !m.message?.stickerPackMessage &&
            !m.message?.viewOnceMessage && !m.message?.viewOnceMessageV2 &&
            !m.message?.viewOnceMessageV2Extension && !m.message?.ephemeralMessage) return
        if (opts['nyimak']) return
        if (!m.fromMe && opts['self']) return
        if (opts['swonly'] && m.chat !== 'status@broadcast') return
        if ((opts['pconly'] || global.db.data.settings?.[botJid]?.pconly) && m.chat.endsWith('@g.us')) return
        if ((opts['gconly'] || global.db.data.settings?.[botJid]?.gconly) && !m.chat.endsWith('@g.us') && !isChannelChat(m.chat, m.sender, m.isGroup) && m.chat !== 'status@broadcast' && !m.chat.endsWith('@broadcast')) return

        if (typeof m.text !== 'string') m.text = ''

        // ── Auto-React en grupos configurados ────────────────────────────
        // FIX: Solo bot principal, 15% probabilidad, delay exponencial humano.
        // Antes: TODOS los bots reaccionaban a CADA mensaje → patrón de spam.
        try {
            // Cargar desde archivo JSON si global está vacío
            if (!global.autoReactChannels || global.autoReactChannels.length === 0) {
                try {
                    const _file = join(process.cwd(), 'autoreact-channels.json')
                    if (existsSync(_file)) {
                        const _data = JSON.parse(readFileSync(_file, 'utf-8'))
                        global.autoReactChannels = Array.isArray(_data) ? _data : []
                    }
                } catch {}
            }
            const _arChannels = global.autoReactChannels
            // FIX: Solo el bot principal reacciona + solo 15% de mensajes + respetar timelock/estado sano
            const _isMainBot = this === global.conn
            const _isChatMutedAutoReact = Boolean(chat?.isBanned || (m.isGroup && global.db?.data?.settings?.['__global__']?.botOff))
            const _canGroupReact = _isMainBot && (m.isGroup || isChannelChat(m.chat, m.sender, m.isGroup)) && !_isChatMutedAutoReact && isBotAlive(this) && !(this._reachoutLockedUntil > Date.now())
            if (_canGroupReact && _arChannels.includes(m.chat) && !m.fromMe && !m.message?.reactionMessage && !m.messageStubType && m.key) {
                if (Math.random() < 0.15) {
                    const _arEmojis = ['❤️', '🔥', '👏', '😍', '🫶', '💯', '🎉', '⭐', '👍', '💖', '🥰', '✨', '💜', '🙌']
                    const _arEmoji = _arEmojis[Math.floor(Math.random() * _arEmojis.length)]
                    // FIX: Delay exponencial (más humano) — 10-45s en vez de 2-15s
                    const _arDelay = 10000 + Math.floor(-Math.log(Math.random()) * 12000)
                    const _arConn = this
                    const _arKey = { ...m.key }
                    setTimeout(() => {
                        _arConn.sendMessage(m.chat, { react: { text: _arEmoji, key: _arKey } }).catch(() => {})
                    }, Math.min(_arDelay, 45000))
                }
            }
        } catch {}
        // ─────────────────────────────────────────────────────────────────

        let _user = global.db.data && global.db.data.users && global.db.data.users[m.sender]

        // --- Detección de owner/mods/prems compatible con LID ---
        // Cache LID: evita lookups repetidos al Signal Repository (5 min TTL)
        const _lidCacheMap = global._lidResolveCache ??= new Map()
        const _LID_CACHE_TTL = 300_000 // 5 minutos
        async function _areJidsSameCached(jid1, jid2, conn) {
            const key = `${jid1}|${jid2}`
            const cached = _lidCacheMap.get(key)
            if (cached && Date.now() - cached.ts < _LID_CACHE_TTL) return cached.val
            const result = await areJidsSameUserLid(jid1, jid2, conn)
            _lidCacheMap.set(key, { val: result, ts: Date.now() })
            // Limpiar cache si crece demasiado (> 500 entradas)
            if (_lidCacheMap.size > 500) {
                const now = Date.now()
                for (const [k, v] of _lidCacheMap) {
                    if (now - v.ts > _LID_CACHE_TTL) _lidCacheMap.delete(k)
                }
            }
            return result
        }

        const senderJid = stripDevice(m.sender)
        const ownerJids = normalizeAuthList(global.owner)
        let isROwner = ownerJids.includes(senderJid)
        if (!isROwner && m.sender.endsWith('@lid')) {
            for (const oj of ownerJids) {
                if (await _areJidsSameCached(m.sender, oj, this)) { isROwner = true; break }
            }
        }
        const isOwner = isROwner || m.fromMe
        let isMods = isROwner
        if (!isMods) {
            const modJids = normalizeAuthList(global.mods)
            isMods = modJids.includes(senderJid)
            if (!isMods && m.sender.endsWith('@lid')) {
                for (const mj of modJids) {
                    if (await _areJidsSameCached(m.sender, mj, this)) { isMods = true; break }
                }
            }
        }
        let isPrems = isROwner
        if (!isPrems) {
            const premJids = normalizeAuthList(global.prems)
            isPrems = premJids.includes(senderJid) || _user?.premium == true
            if (!isPrems && m.sender.endsWith('@lid')) {
                for (const pj of premJids) {
                    if (await _areJidsSameCached(m.sender, pj, this)) { isPrems = true; break }
                }
            }
        }

        // ── Anti-Privado Estricto: Bot Principal y Sub-Bots silenciosos en privado ───
        // Bloquea TODOS los comandos, hooks (before/all), reacciones y respuestas en chats
        // privados tanto en el Bot Principal como en todos los Sub-Bots.
        // Única excepción permitida: creador real (isROwner).
        const _isPrivateChat = !m.isGroup && !m.chat.endsWith('@g.us') && !isChannelChat(m.chat, m.sender, m.isGroup) && m.chat !== 'status@broadcast' && !m.chat.endsWith('@broadcast')
        if (_isPrivateChat && !isROwner) {
            return // ← Silencio total en privado para usuarios, mods, prems y fromMe no-ROwner
        }
        if (_isPrivateChat && isROwner) _allowPrivateROwner = true

        // ── Throttle SOLO para comandos (no conversación normal) ────────
        // FIX CRÍTICO: Antes se activaba con CUALQUIER texto (incluyendo "hola",
        // "jaja", etc.). Si un usuario escribía un mensaje normal y luego un comando
        // dentro de 1.5s, el comando era destruido silenciosamente.
        // Ahora: solo se activa si el texto empieza con un prefijo de comando.
        const _prefix = conn.prefix ? conn.prefix : global.prefix
        const _prefArr = Array.isArray(_prefix) ? _prefix : [_prefix]
        const _looksLikeCmd = _prefArr.some(p =>
            (p instanceof RegExp ? p : new RegExp(`^${escapeRegExp(String(p))}`)).test(m.text || '')
        )
        if (_looksLikeCmd && !(isMods || isPrems)) {
            const _throttleMap = global._cmdThrottle ??= new Map()
            const _throttleKey = `${m.sender}:${botJid}`
            const _lastCmd = _throttleMap.get(_throttleKey) || 0
            const _cooldown = 600 // 600ms suficiente para evitar doble click accidental sin destruir comandos
            if (Date.now() - _lastCmd < _cooldown) return // ← Solo descarta comandos con doble click
            _throttleMap.set(_throttleKey, Date.now())
            // GC: limpiar entradas antiguas cada 1000 comandos
            if (_throttleMap.size > 1000) {
                const now = Date.now()
                for (const [k, v] of _throttleMap) {
                    if (now - v > 60000) _throttleMap.delete(k)
                }
            }
        }

        // ── Sistema de XP diferenciado ─────────────────────────────────
        // Cooldown anti-spam: solo otorgar XP una vez cada 30 segundos por usuario
        const _xpNow = Date.now()
        const _xpUser = global.db.data.users[m.sender]
        const _lastXp = (_xpUser && _xpUser._lastXpAt) || 0
        const _xpCooldown = 30_000 // 30 segundos

        if (_xpNow - _lastXp >= _xpCooldown) {
            // Detectar si el mensaje usa un prefijo de comando (es un comando del bot)
            const _prefix = conn.prefix ? conn.prefix : global.prefix
            const _prefixArr = Array.isArray(_prefix) ? _prefix : [_prefix]
            const _isCmd = _prefixArr.some(prefix =>
                (prefix instanceof RegExp || typeof prefix === 'string') &&
                Boolean(matchPrefix(prefix, m.text)[0])
            )

            if (_isCmd) {
                // Comando del bot → XP alto: 25–60
                m.exp += Math.floor(Math.random() * 36) + 25
            } else {
                // Mensaje normal → XP moderado: 8–20
                m.exp += Math.floor(Math.random() * 13) + 8
            }

            // Registrar timestamp del último XP ganado
            if (_xpUser) _xpUser._lastXpAt = _xpNow
        }

        let usedPrefix

        // --- Resolución de participantes compatible con LID (Baileys v7) ---
        // FIX: cache-first → espera corta SOLO si es un comando potencial sin caché
        // Evita falsos positivos en multi-bot / modoadmin cuando el grupo aún no está cacheado
        let groupMetadata = { participants: [] }
        if (m.isGroup) {
            // 1) NodeCache (TTL 4h, más fresco)
            groupMetadata = global.groupMetadataCache?.get(m.chat) || null
            // 2) Si está vacío, disparar refresh; solo esperar (máx 2.5s) cuando parece un comando
            if (!groupMetadata || !Array.isArray(groupMetadata.participants) || groupMetadata.participants.length === 0) {
                groupMetadata = conn.chats?.[m.chat]?.metadata || global.conn?.chats?.[m.chat]?.metadata || null
                if ((!groupMetadata || !Array.isArray(groupMetadata.participants) || groupMetadata.participants.length === 0) && isSocketOpen(this)) {
                    global.pendingGroupMetadata ??= new Map()
                    if (!global.pendingGroupMetadata.has(m.chat)) {
                        const fetchPromise = this.groupMetadata(m.chat).then(meta => {
                            if (meta) {
                                global.groupMetadataCache?.set(m.chat, meta)
                                if (conn.chats?.[m.chat]) conn.chats[m.chat].metadata = meta
                            }
                            return meta
                        }).catch(() => null).finally(() => {
                            global.pendingGroupMetadata.delete(m.chat)
                        })
                        global.pendingGroupMetadata.set(m.chat, fetchPromise)
                    }
                    if (_looksLikeCmd) {
                        const pending = global.pendingGroupMetadata.get(m.chat)
                        if (pending) {
                            const fetched = await Promise.race([
                                pending,
                                new Promise(resolve => setTimeout(() => resolve(null), 2500))
                            ])
                            if (fetched && Array.isArray(fetched.participants)) {
                                groupMetadata = fetched
                            }
                        }
                    }
                }
            }
            groupMetadata ??= { participants: [] }
        }
        const participants = Array.isArray(groupMetadata.participants) ? groupMetadata.participants : []
        
        // Buscar participante del sender y del bot usando resolución LID-aware
        const user = (m.isGroup ? await findParticipant(participants, m.sender, this) : null) || {}
        const bot = (m.isGroup ? await findParticipant(participants, botJid, this) : null) || {}

        // ── Auto-registro con username de WhatsApp (Baileys v7) ─────────
        // El campo `username` (el @ de WA) es único, limpio y estable.
        // Si el usuario no está registrado y tiene username, se registra
        // automáticamente sin necesidad de usar .name manualmente.
        {
            const dbUser = global.db.data.users[m.sender]
            if (dbUser) {
                // Guardar el username de WA en una categoria propia siempre que exista
                if (user?.username && dbUser.wa_username !== user.username) {
                    dbUser.wa_username = user.username
                }
                // Fuentes de nombre, en orden de prioridad:
                // 1) username del participante (único, limpio, sin emojis)
                // 2) notify del participante (nombre de perfil WA)
                // 3) pushName del mensaje (puede tener emojis/caracteres raros)
                const autoName = user?.username || user?.notify || m.pushName || ''
                if (autoName && autoName.length >= 2) {
                    // Sanitizar: solo letras, números, espacios y acentos
                    const clean = autoName.replace(/[^\w\sáéíóúÁÉÍÓÚñÑüÜ.\-]/gi, '').trim()
                    if (clean.length >= 2) {
                        // Actualizar nombre si cambió
                        if (dbUser.name !== clean.substring(0, 20)) {
                            dbUser.name = clean.substring(0, 20)
                        }
                        if (!dbUser.registered) {
                            dbUser.registered = true
                            dbUser.regTime = Date.now()
                            dbUser.age = -1 // sin edad, la puede poner después
                        }
                    }
                }
            }
        }
        // ─────────────────────────────────────────────────────────────────

        const isRAdmin = user?.admin === "superadmin"
        let isAdmin = isRAdmin || user?.admin === "admin" || false
        let isBotAdmin = !!bot?.admin || false

        const ___dirname = path.join(path.dirname(fileURLToPath(import.meta.url)), './plugins')
        const _isGlobalBotOff = Boolean(global.db.data.settings?.['__global__']?.botOff)
        const _isChatDisabled = Boolean(chat?.isBanned || (m.isGroup && _isGlobalBotOff))
        const _SILENT_ALL_WHEN_DISABLED = new Set([
            'owner/owner-grouplogs.js',
            'owner/jadibot-serbot.js',
            'core/main-allfake.js',
        ])
        
        // --- EVALUACIÓN ASÍNCRONA NO-BLOQUEANTE (Fire and Forget para .all) ---
        // NOTA: plugin.before NO se ejecuta aquí. Se ejecuta en el bucle
        // principal de comandos (~L818) donde su valor de retorno sí importa
        // (puede detener el procesamiento con `continue`).
        const claimGroupAction = (actionOpts = {}) => {
            if (!m?.isGroup) return Promise.resolve(true)
            const allBots = m._allAliveBots || (m._allAliveBots = [global.conn, ...(global.conns || [])].filter(isBotAlive))
            return coordinateGroupAction({
                m,
                conn: this,
                participants,
                groupMetadata,
                chatData: global.db?.data?.chats?.[m.chat] || chat || {},
                allBots,
                mainBot: global.conn,
                isBotAlive,
                isBotInGroup,
                getSocketJid,
                getBotIdentities,
                lidmap: global.db?.data?.lidmap || {},
                ...actionOpts,
            }).then((res) => Boolean(res?.shouldProceed))
        }

        const passivePromises = [];
        for (let name in global.plugins) {
            let plugin = global.plugins[name]
            if (!plugin || plugin.disabled) continue
            if (_isChatDisabled && !_SILENT_ALL_WHEN_DISABLED.has(name)) continue
            const __filename = join(___dirname, name)
            
            if (typeof plugin.all === 'function') {
                passivePromises.push(
                    plugin.all.call(this, m, {
                        conn: this, participants, groupMetadata, user, bot,
                        isROwner, isOwner, isRAdmin, isAdmin, isBotAdmin,
                        isPrems, chatUpdate, claimGroupAction, __dirname: ___dirname, __filename
                    }).catch(e => console.error(`[Plugin:all error en ${name}]:`, e))
                );
            }
        }
        
        if (passivePromises.length > 0) {
            await Promise.allSettled(passivePromises);
        }
        // --------------------------------------------------------------------------------

        for (let name in global.plugins) {
            let plugin = global.plugins[name]
            if (!plugin)
                continue
            if (plugin.disabled)
                continue
            if (_isChatDisabled && !isPluginAllowedWhenChatDisabled(name, {
                isROwner,
                isOwner,
                isAdmin,
                isGlobalBotOff: _isGlobalBotOff,
                forBeforeHook: true
            })) {
                continue
            }
            const __filename = join(___dirname, name)

            if (!opts['restrict'])
                if (plugin.tags && plugin.tags.includes('admin')) {
                    continue
                }
            const _prefix = plugin.customPrefix
                ? plugin.customPrefix
                : conn.prefix
                    ? conn.prefix
                    : global.prefix

            const prefixCandidates = Array.isArray(_prefix)
                ? _prefix
                : [_prefix]

            const match = prefixCandidates
                .filter(prefix => prefix instanceof RegExp || typeof prefix === 'string')
                .map(prefix => matchPrefix(prefix, m.text))
                .find(([result]) => result) || [null, null]
            if (typeof plugin.before === 'function') {
                if (await plugin.before.call(this, m, {
                    match,
                    conn: this,
                    participants,
                    groupMetadata,
                    user,
                    bot,
                    isROwner,
                    isOwner,
                    isRAdmin,
                    isAdmin,
                    isBotAdmin,
                    isPrems,
                    chatUpdate,
                    claimGroupAction,
                    __dirname: ___dirname,
                    __filename
                }))
                    continue
            }
            if (typeof plugin !== 'function')
                continue
            if (_isChatDisabled && !isPluginAllowedWhenChatDisabled(name, {
                isROwner,
                isOwner,
                isAdmin,
                isGlobalBotOff: _isGlobalBotOff,
                forBeforeHook: false
            })) {
                continue
            }
            if ((usedPrefix = (match[0] || '')[0])) {
                let noPrefix = m.text.replace(usedPrefix, '')
                let [command, ...args] = noPrefix.trim().split` `.filter(v => v)
                args = args || []
                let _args = noPrefix.trim().split` `.slice(1)
                let text = _args.join` `
                command = (command || '').toLowerCase()
                let fail = plugin.fail || global.dfail
                const isAccept = commandMatches(
                    plugin.command,
                    command
                )

                global.comando = command

                const messageId = String(m.id || m.key?.id || '')
                // FIX CRÍTICO: Solo filtrar ecos PROPIOS del bot (m.fromMe).
                // Antes: filtraba TODOS los IDs tipo BAE5/B24E, incluyendo mensajes
                // legítimos de usuarios con WhatsApp Plus/GB/Fouad/YO que generan
                // IDs con estos prefijos → usuarios permanentemente ignorados.
                if (m.fromMe && (
                    messageId.startsWith('NJX-') ||
                    (messageId.startsWith('BAE5') && messageId.length === 16) ||
                    (messageId.startsWith('B24E') && messageId.length === 20)
                )) return

                if (!isAccept) {
                    continue
                }
                m.plugin = name

                // Validar silencio de chat y modoadmin ANTES de entrar en routing/failover o reclamar _cmdExecMap,
                // para que un silencio o skip silencioso nunca bloquee ni envenene a otros bots elegibles.
                let currentChatData = global.db.data.chats[m.chat];
                const _isMutedNow = Boolean(currentChatData?.isBanned || (m.isGroup && _isGlobalBotOff))
                if (_isMutedNow && !isPluginAllowedWhenChatDisabled(name, {
                    isROwner,
                    isOwner,
                    isAdmin,
                    isGlobalBotOff: _isGlobalBotOff,
                    forBeforeHook: false
                })) {
                    return
                }

                const adminMode = currentChatData?.modoadmin === true
                if (adminMode && m.isGroup && !isAdmin && !isOwner && !isROwner) {
                    // Doble comprobación LID-aware antes de descartar por modoadmin (evita falsos negativos en subbots)
                    let confirmedAdmin = false
                    try {
                        let freshMeta = global.groupMetadataCache?.get(m.chat)
                        if (!freshMeta || !Array.isArray(freshMeta.participants) || freshMeta.participants.length === 0) {
                            freshMeta = await Promise.race([
                                this.groupMetadata(m.chat),
                                new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000))
                            ]).catch(() => null)
                            if (freshMeta) global.groupMetadataCache?.set(m.chat, freshMeta)
                        }
                        if (freshMeta?.participants) {
                            const p = await findParticipant(freshMeta.participants, m.sender, this)
                            confirmedAdmin = p?.admin === 'admin' || p?.admin === 'superadmin'
                        }
                    } catch {}
                    if (!confirmedAdmin) {
                        continue
                    }
                    isAdmin = true
                }

                // ── DEDUPLICACIÓN GLOBAL DE COMANDOS ENTRE TODOS LOS BOTS ──
                // Si este mensaje ya fue tomado o respondido por otro bot (o este mismo socket),
                // no procesar el comando nuevamente para evitar respuestas dobles / spam.
                const cmdMsgKey = `${m.chat}:${m.key?.id}`
                const _cmdExecMap = global._executedCommands ??= new Map()
                const _now = Date.now()
                if (_cmdExecMap.has(cmdMsgKey)) {
                    const prev = _cmdExecMap.get(cmdMsgKey)
                    if (_now - prev.time < 15 * 60 * 1000) { // 15 minutos TTL
                        return
                    }
                }

                // ── GESTIÓN INTELIGENTE DE BOT RESPONDEDOR EN GRUPOS ──
                // Excluye bots bloqueados por antiLag, bots en reachoutTimeLock y cachés sucios,
                // y aplica failover determinista si el bot prioritario no reclama el comando (~900ms).
                if (m.isGroup) {
                    cleanupExpiredPrimaryBot(currentChatData, _now)
                    const allActiveBots = [global.conn, ...(global.conns || [])].filter(isBotAlive)

                    const eligibleBots = m._eligibleBotsInGroup || (m._eligibleBotsInGroup = filterEligibleGroupBots({
                        allBots: allActiveBots,
                        currentBot: this,
                        chatId: m.chat,
                        participants,
                        chatData: currentChatData,
                        mainBot: global.conn,
                        isBotAlive,
                        isBotInGroup,
                        getSocketJid,
                        getBotIdentities,
                        now: _now,
                    }))

                    const decision = computeGroupBotDecision({
                        currentBot: this,
                        eligibleBots,
                        chatData: currentChatData,
                        mainBot: global.conn,
                        getSocketJid,
                    })

                    if (decision.role === 'secondary') {
                        const primaryBotConn = decision.orderedBots?.[0]
                        const primaryBootTimeMs = Number(primaryBotConn?._connectionStartTime || primaryBotConn?._connectedAt || 0)
                        const takeover = await waitForPrimaryOrTakeover({
                            cmdExecMap: _cmdExecMap,
                            cmdMsgKey,
                            rank: decision.rank,
                            manualPrimary: decision.manualPrimary,
                            hasVerifiedParticipants: participants.length > 0,
                            primaryBootTimeMs,
                            msgTimeMs: rawTsMs,
                        })
                        if (!takeover.shouldProceed) {
                            break
                        }
                        if (takeover.tookOver) {
                            console.log(`[MultiBot:Failover] ${botJid} tomó el relevo para '${command}' en ${m.chat}`)
                        }
                    }
                }

                // Comprobación atómica post-espera y reclamo inmediato del comando
                const _claimedAfterWait = _cmdExecMap.get(cmdMsgKey)
                if (_claimedAfterWait && (Date.now() - _claimedAfterWait.time < 15 * 60 * 1000)) {
                    return
                }
                _cmdExecMap.set(cmdMsgKey, { bot: botJid, cmd: command, time: Date.now() })
                if (_cmdExecMap.size > 2000) {
                    for (const [k, v] of _cmdExecMap) {
                        if (_now - v.time > 15 * 60 * 1000) _cmdExecMap.delete(k)
                    }
                }

                if (m.chat in global.db.data.chats || m.sender in global.db.data.users) {
                    let chat = global.db.data.chats[m.chat]
                    let user = global.db.data.users[m.sender]
                    
                    // ── CHECK user.banned CON AUTO-EXPIRACIÓN ──────────────────────
                    // FIX RAÍZ: _antispam.js y _antitoxic.js ponen user.banned = true
                    // y usan setTimeout() para desbanear. PERO el setTimeout se pierde
                    // si el bot se reinicia → el usuario queda baneado PARA SIEMPRE.
                    //
                    // Síntoma: "en ciertos grupos solo responde al owner" — en realidad
                    // los USUARIOS están baneados globalmente, no el grupo. Parece per-grupo
                    // porque diferentes usuarios están baneados en diferentes grupos.
                    //
                    // Fix: Auto-expiración de 5 minutos para bans sin bannedUntil explícito.
                    // Solo los bans manuales del owner (con bannedUntil = Infinity) persisten.
                    if (user.banned && !isROwner) {
                        const now = Date.now()
                        
                        // Auto-expiración de bans: si no tiene bannedUntil o expiró
                        const bannedAt = user.bannedAt || 0
                        const bannedUntil = user.bannedUntil || (bannedAt ? bannedAt + (2 * 60 * 1000) : 0)
                        
                        if (now > bannedUntil || !bannedUntil) {
                            // Ban expirado o huérfano (post-reinicio) → auto-desbanear inmediatamente
                            user.banned = false
                            user.bannedReason = ''
                            user.antispam = 0
                            user.bannedAt = 0
                            user.bannedUntil = 0
                            console.log(`[user.banned] Auto-desbaneado ${m.sender} (ban expirado/huérfano liberado)`)
                            // Continuar procesando el comando normalmente
                        } else {
                            // Ban activo y no expirado:
                            // Cooldown de 15 segundos para el mensaje de advertencia (evita flood sin silenciar para siempre)
                            const lastWarn = user._lastBanWarn || 0
                            if (now - lastWarn > 15_000 && m.text) {
                                user._lastBanWarn = now
                                const remainSec = Math.ceil((bannedUntil - now) / 1000)
                                m.reply(`《✦》Estas baneado/a, no puedes usar comandos en este bot!\n\n${user.bannedReason ? `✰ *Motivo:* ${user.bannedReason}` : '✰ *Motivo:* Sin Especificar'}\n✰ *Expira en:* ${remainSec > 0 ? `${remainSec} segundos` : 'pronto'}\n\n> ✧ Si consideras que es un error, contacta a un moderador.`)
                            }
                            return
                        }
                    } else {
                        // Usuario NO baneado → resetear antispam para que nunca quede bloqueado
                        if (user.antispam) user.antispam = 0
                    }

                    // El check de banned / isBanned de grupo y usuario ya se realizó 
                    // en las líneas superiores (L955-966) correctamente, por lo que
                    // se elimina el bloque redundante que causaba shadowing.
                }

                // ── 🎮 BLOQUEO DE JUEGOS Y APUESTAS POR GRUPO ───────────────────────────
                if (m.isGroup) {
                    const _chatGames = global.db.data.chats[m.chat]
                    const _usedPrefix = usedPrefix || '.'

                    const BETTING_CMDS = new Set([
                        'bj', 'blackjack', '21',
                        'slot', 'slots', 'tragamonedas',
                        'coinflip', 'flipbet', 'cfbet', 'caracruz', 'cc',
                        'ruleta', 'roulette', 'rlt',
                        'crash', 'crsh',
                        'mines', 'minas', 'mine', 'buscaminas', 'minesweeper',
                        'plinko', 'plk',
                        'dados', 'dice',
                        'highlow', 'hl', 'hol', 'mayormenor', 'mayoromenor',
                        'towers', 'tower', 'torre', 'torres',
                        'carrera', 'race',
                        'duelo', 'ppt', 'rps', 'piedrapapeltijera',
                        'robar', 'rob'
                    ])

                    const isGameTag = plugin.tags && (plugin.tags.includes('juegos') || plugin.tags.includes('game'))
                    const isBettingCmd = BETTING_CMDS.has(command) || (plugin.tags && plugin.tags.includes('apuestas'))

                    // .games off → bloquea TODOS los juegos del tag 'juegos' o apuestas
                    if (_chatGames && _chatGames.games === false && (isGameTag || isBettingCmd)) {
                        conn.reply(m.chat,
                            `《✧》 Los *Juegos* están desactivados en este grupo.\n\n> ✦ Un *administrador* puede activarlos con:\n> » *${_usedPrefix}games on*`,
                            m)
                        break
                    }

                    // .apuestas off → bloquea solo los juegos de apuesta
                    if (_chatGames && _chatGames.apuestas === false && isBettingCmd) {
                        conn.reply(m.chat,
                            `《✧》 Las *Apuestas* están desactivadas en este grupo.\n\n> ✦ Un *administrador* puede activarlas con:\n> » *${_usedPrefix}apuestas on*\n> ✦ Los juegos sin apuesta siguen disponibles.`,
                            m)
                        break
                    }
                }
                // ────────────────────────────────────────────────────────────────────────
                if (plugin.rowner && plugin.owner && !(isROwner || isOwner)) {
                    await fail('owner', m, usedPrefix, command, this)
                    continue
                }
                if (plugin.rowner && !isROwner) {
                    await fail('rowner', m, usedPrefix, command, this)
                    continue
                }
                if (plugin.owner && !isOwner) {
                    await fail('owner', m, usedPrefix, command, this)
                    continue
                }
                if (plugin.mods && !isMods) {
                    await fail('mods', m, usedPrefix, command, this)
                    continue
                }
                if (plugin.premium && !isPrems) {
                    await fail('premium', m, usedPrefix, command, this)
                    continue
                }
                if (plugin.group && !m.isGroup) {
                    await fail('group', m, usedPrefix, command, this)
                    continue
                } else if (plugin.botAdmin && !isBotAdmin) {
                    let realBotAdmin = false;
                    try {
                        // FIX: Cache primero, API solo como fallback con timeout
                        let freshMeta = global.groupMetadataCache?.get(m.chat)
                        if (!freshMeta) {
                            freshMeta = await Promise.race([
                                this.groupMetadata(m.chat),
                                new Promise((_, rej) => setTimeout(() => rej('timeout'), 5000))
                            ]).catch(() => null)
                            if (freshMeta) global.groupMetadataCache?.set(m.chat, freshMeta)
                        }
                        if (freshMeta) {
                            const botJidRaw = this.user?.jid || this.user?.id || '';
                            const botParticipant = await findParticipant(freshMeta.participants, botJidRaw, this);
                            realBotAdmin = botParticipant?.admin === 'admin' || botParticipant?.admin === 'superadmin';
                        }
                    } catch (e) {
                        console.error('[handler] Error en doble comprobación botAdmin:', e?.message);
                    }

                    if (!realBotAdmin) {
                        await fail('botAdmin', m, usedPrefix, command, this)
                        continue
                    }
                    isBotAdmin = true; 
                } else if (plugin.admin && !isAdmin) {
                    // Doble comprobación para admin de usuario (vital para grupos LID o cachés sucios)
                    let realUserAdmin = false;
                    try {
                        // FIX: Cache primero, API solo como fallback con timeout
                        let freshMeta = global.groupMetadataCache?.get(m.chat)
                        if (!freshMeta) {
                            freshMeta = await Promise.race([
                                this.groupMetadata(m.chat),
                                new Promise((_, rej) => setTimeout(() => rej('timeout'), 5000))
                            ]).catch(() => null)
                            if (freshMeta) global.groupMetadataCache?.set(m.chat, freshMeta)
                        }
                        if (freshMeta) {
                            const userParticipant = await findParticipant(freshMeta.participants, m.sender, this);
                            realUserAdmin = userParticipant?.admin === 'admin' || userParticipant?.admin === 'superadmin';
                        }
                    } catch (e) {
                        console.error('[handler] Error en doble comprobación isAdmin:', e?.message);
                    }

                    if (!realUserAdmin && !isOwner) {
                        await fail('admin', m, usedPrefix, command, this)
                        continue
                    }
                    isAdmin = true;
                }
                if (plugin.private && m.isGroup) {
                    await fail('private', m, usedPrefix, command, this)
                    continue
                }
                if (plugin.register == true && _user.registered == false) {
                    await fail('unreg', m, usedPrefix, command, this)
                    continue
                }
                m.isCommand = true
                let xp = 'exp' in plugin ? parseInt(plugin.exp) : 17
                if (xp > 200)
                    m.reply('chirrido -_-')
                else
                    m.exp += xp
                if (!isPrems && plugin.coin && global.db.data.users[m.sender].coin < plugin.coin * 1) {
                    conn.reply(m.chat, `❮✦❯ Se agotaron tus ${moneda}`, m)
                    continue
                }
                if (plugin.level > _user.level) {
                    conn.reply(m.chat, `❮✦❯ Se requiere el nivel: *${plugin.level}*\n\n• Tu nivel actual es: *${_user.level}*\n\n• Usa este comando para subir de nivel:\n*${usedPrefix}levelup*`, m)
                    continue
                }
                let extra = {
                    match,
                    usedPrefix,
                    noPrefix,
                    _args,
                    args,
                    command,
                    text,
                    conn: this,
                    participants,
                    groupMetadata,
                    user,
                    bot,
                    isROwner,
                    isOwner,
                    isRAdmin,
                    isAdmin,
                    isBotAdmin,
                    isPrems,
                    chatUpdate,
                    __dirname: ___dirname,
                    __filename
                }
                // ──────────────────────────────────────────────────────────────
                // FIX: Reacciones/presencia eliminadas para ahorrar cuota WA
                // Antes: 5 msgs de protocolo por comando → ahora 0
                // Se mantiene react ❌ en error (ver catch abajo)
                // ──────────────────────────────────────────────────────────────
                // ── Semáforo de descargas + Límite por tier ──────────────────
                const _isMainBot = this === global.conn
                // Detectar descarga por nombre de archivo O por tags del plugin
                const _pluginTags = plugin.tags || []
                const _isDownloadByName = name.startsWith('descargas-') ||
                    name === 'ai-musica.js' ||
                    name.startsWith('Spotify') ||
                    name.startsWith('buscador-pin')
                const _isDownloadByTag = _pluginTags.some(
                    t => ['descargas', 'downloader', 'download'].includes(t)
                )
                const _isDownload = _isDownloadByName || _isDownloadByTag
                const _isHeavyDownload = _isDownload && (
                    name.includes('video2') ||
                    name.includes('mediafire') ||
                    name.includes('apk') ||
                    name.includes('anime') ||
                    name.includes('drive') ||
                    name.includes('pelisplus') ||
                    name.includes('tioanime') ||
                    name.includes('jkanime') ||
                    name.includes('hentaila') ||
                    name.includes('bilibili') ||
                    name.includes('mega') ||
                    name.includes('playlist') ||
                    name.includes('streamtape') ||
                    name.includes('mp4upload') ||
                    name.includes('lexmangas') ||
                    name.includes('krakenfiles') ||
                    name.includes('musica')
                )

                let _releaseSlot = null
                try {
                    // Adquirir slot del semáforo para descargas
                    if (_isDownload && !(isMods || isPrems)) {
                        _releaseSlot = downloadSemaphore.acquire(
                            botJid, m.sender, _isMainBot, _isHeavyDownload
                        )
                    }

                    await plugin.call(this, m, extra)

                    if (!isPrems && !m.isCommandError)
                        // FIX: Sanitizar a número positivo — evita strings/NaN en la economía
                        m.coin = Number.isFinite(+m.coin) && +m.coin > 0 ? +m.coin
                            : (Number.isFinite(+plugin.coin) && +plugin.coin > 0 ? +plugin.coin : false)
                } catch (e) {
                    // Si el error es del semáforo (cooldown/límite), notificar sin ❌
                    if (e?.name === 'DownloadLimitError') {
                        m.reply(e.message)
                    } else {
                        m.error = e
                        console.error(e)
                        try { await this.sendMessage(m.chat, { react: { text: '❌', key: m.key } }) } catch (_) {}
                        if (e) {
                            // FIX SEGURIDAD: Antes se enviaba `format(e)` completo al chat,
                            // exponiendo rutas de archivo, credenciales y stack traces internos.
                            // Ahora: mensaje genérico al usuario, detalle completo solo al owner.
                            console.error(`[PluginError:${name}]`, e)
                            let _detail = e?.message || String(e || 'Error desconocido')
                            if (global.APIKeys) {
                                for (let key of Object.values(global.APIKeys)) {
                                    if (key) _detail = _detail.split(key).join('Administrador')
                                }
                            }
                            // Recortar cualquier detalle sensible a 300 caracteres
                            if (_detail.length > 300) _detail = _detail.slice(0, 297) + '...'
                            m.reply(`❮✦❯ Error al ejecutar el comando.\n\n• ${String(_detail).replace(/\n+/g, ' ').slice(0, 300)}`, null, {
                                contextInfo: {
                                    forwardingScore: 999,
                                    isForwarded: true,
                                    forwardedNewsletterMessageInfo: {
                                        newsletterJid: '120363336746372135@newsletter',
                                        newsletterName: 'Archive\'s Anime ²| 🦐🕸️',
                                        serverMessageId: -1
                                    }
                                }
                            });
                            // Hilo al owner con cooldown para evitar ráfagas automáticas de DM que dispare alertas anti-spam
                            if (global.owner?.length && !(this._reachoutLockedUntil > Date.now())) {
                                try {
                                    const rawOwner = Array.isArray(global.owner[0]) ? global.owner[0][0] : global.owner[0]
                                    const ownerDigits = String(rawOwner || '').split('@')[0].split(':')[0].replace(/\D/g, '')
                                    if (ownerDigits) {
                                        const errDmMap = global._ownerErrorDmCooldown ??= new Map()
                                        const dmKey = `${botJid}:${name}`
                                        const dmNow = Date.now()
                                        const lastPluginDm = errDmMap.get(dmKey) || 0
                                        const lastGlobalDm = errDmMap.get('__global__') || 0
                                        if ((dmNow - lastPluginDm > 15 * 60 * 1000) && (dmNow - lastGlobalDm > 60 * 1000)) {
                                            errDmMap.set(dmKey, dmNow)
                                            errDmMap.set('__global__', dmNow)
                                            if (errDmMap.size > 500) errDmMap.clear()
                                            this.sendMessage(`${ownerDigits}@s.whatsapp.net`, `⚠️ [Error de comando]\nBot: ${botJid}\nChat: ${m.chat}\nPlugin: ${name}\nError: ${format(e).slice(0, 1500)}`).catch(() => {})
                                        }
                                    }
                                } catch (_) {}
                            }
                        }
                    }
                } finally {
                    // Liberar slot del semáforo
                    if (_releaseSlot) {
                        try { _releaseSlot() } catch (_) {}
                    }
                    if (typeof plugin.after === 'function') {
                        try {
                            await plugin.after.call(this, m, extra)
                        } catch (e) {
                            console.error(e)
                        }
                    }
                    if (m.coin)
                        // FIX: usar `this` — antes `conn` global enviaba el aviso desde el bot
                        // principal aunque el comando lo hubiera ejecutado un subbot.
                        this.reply(m.chat, `❮✦❯ Utilizaste ${+m.coin} ${moneda}`, m)
                }
                break
            }
        }
    } catch (e) {
        console.error(e)
    } finally {
        if (opts['queque'] && m.text) {
            const quequeIndex = this.msgqueque.indexOf(m.id || m.key.id)
            if (quequeIndex !== -1)
                this.msgqueque.splice(quequeIndex, 1)
        }
        const _isChannelFinally = isChannelChat(m?.chat, m?.sender, m?.isGroup)
        const _isStatusFinally = m?.chat === 'status@broadcast' || String(m?.chat || '').endsWith('@broadcast')
        const _isPrivateBlockedFinally = Boolean(m?.chat && !m?.isGroup && !String(m.chat).endsWith('@g.us') && !_isChannelFinally && !_isStatusFinally && !_allowPrivateROwner)
        let user, stats = global.db.data.stats ||= {}
        if (m && !_isChannelFinally && !_isStatusFinally && !_isPrivateBlockedFinally) {
            let utente = global.db.data.users[m.sender]
            if (utente && utente.muto == true) {
                let bang = m.key.id
                let cancellazzione = m.key.participant
                // FIX: usar `this` (el socket que procesó el mensaje) — antes usaba `conn`
                // global, y con subbots el borrado salía del bot equivocado.
                await this.sendMessage(m.chat, { delete: { remoteJid: m.chat, fromMe: false, id: bang, participant: cancellazzione } }).catch(() => {})
            }
            if (m.sender && (user = global.db.data.users[m.sender])) {
                // FIX CRÍTICO: Validación numérica antes de persistir.
                // Antes: `user.exp += m.exp` y `user.coin -= m.coin * 1` podían producir NaN
                // (user.exp undefined, m.coin string no numérico, etc.) y el NaN se guardaba
                // en la base de datos destruyendo la economía del usuario permanentemente.
                const _expGain = Number.isFinite(+m.exp) ? +m.exp : 0
                const _coinCost = Number.isFinite(+m.coin) && +m.coin > 0 ? +m.coin : 0
                user.exp = (Number.isFinite(+user.exp) ? +user.exp : 0) + _expGain
                user.coin = (Number.isFinite(+user.coin) ? +user.coin : 0) - _coinCost
            }

            let stat
            if (m.plugin) {
                let now = +new Date
                if (m.plugin in stats) {
                    stat = stats[m.plugin]
                    if (!isNumber(stat.total))
                        stat.total = 1
                    if (!isNumber(stat.success))
                        stat.success = m.error != null ? 0 : 1
                    if (!isNumber(stat.last))
                        stat.last = now
                    if (!isNumber(stat.lastSuccess))
                        stat.lastSuccess = m.error != null ? 0 : now
                } else
                    stat = stats[m.plugin] = {
                        total: 1,
                        success: m.error != null ? 0 : 1,
                        last: now,
                        lastSuccess: m.error != null ? 0 : now
                    }
                stat.total += 1
                stat.last = now
                if (m.error == null) {
                    stat.success += 1
                    stat.lastSuccess = now
                }
            }
        }
        try {
            if (!opts['noprint']) await printMessage(m, this)
        } catch (e) {
            console.log(m, m.quoted, e)
        }
        if (!_isChannelFinally && !_isStatusFinally && !_isPrivateBlockedFinally) {
            const settingsREAD =
                botJid
                    ? global.db.data.settings?.[botJid] || {}
                    : {}

            const isReachoutLocked = this._reachoutLockedUntil > Date.now()
            if (
                (opts['autoread'] || settingsREAD.autoread) &&
                m?.key &&
                !isReachoutLocked
            ) {
                await this.readMessages([m.key]).catch(() => {})
            }

            const chatData = db.data.chats?.[m.chat]
            const _isMutedReaction = Boolean(chatData?.isBanned || (m.isGroup && global.db.data.settings?.['__global__']?.botOff))
            // FIX: Regex corregida — se eliminó |a|s que coincidía con CUALQUIER palabra.
            // FIX: Solo bot principal en grupos + 20% probabilidad para no spamear reacciones + respetar timelock.
            if (m.isGroup && !_isMutedReaction && !isReachoutLocked && chatData?.reaction && this === global.conn && Math.random() < 0.20 && m.text?.match(/(ción|dad|aje|oso|izar|mente|tion|age|ous|ify)/gi)) {
                const pickRandom = list => list[Math.floor(Math.random() * list.length)]
                let emot = pickRandom(["🍟", "😃", "😄", "😁", "😆", "🍓", "😅", "😂", "🤣", "🥲", "☺️", "😊", "😇", "🙂", "🙃", "😉", "😌", "😍", "🥰", "😘", "😗", "😙", "🌺", "🌸", "😚", "😋", "😛", "😝", "😜", "🤪", "🤨", "🌟", "🤓", "😎", "🥸", "🤩", "🥳", "😏", "💫", "😞", "😔", "😟", "😕", "🙁", "☹️", "😣", "😖", "😫", "😩", "🥺", "😢", "😭", "😤", "😠", "😡", "🤬", "🤯", "😳", "🥵", "🥶", "😶‍🌫️", "😱", "😨", "😰", "😥", "😓", "🤗", "🤔", "🫣", "🤭", "🤖", "🍭", "🤫", "🫠", "🤥", "😶", "📇", "😐", "💧", "😑", "🫨", "😬", "🙄", "😯", "😦", "😧", "😮", "😲", "🥱", "😴", "🤤", "😪", "😮‍💨", "😵", "😵‍💫", "🤐", "🥴", "🤢", "🤮", "🤧", "😷", "🤒", "🤕", "🤑", "🤠", "😈", "👿", "👺", "🧿", "🌩", "👻", "😺", "😸", "😹", "😻", "😼", "😽", "🙀", "😿", "😾", "🫶", "👍", "✌️", "🙏", "🫵", "🤏", "🤌", "☝️", "🖕", "🙏", "🫵", "🫂", "🐱", "🤹‍♀️", "🤹‍♂️", "🗿", "✨", "⚡", "🔥", "🌈", "🩷", "❤️", "🧡", "💛", "💚", "🩵", "💙", "💜", "🖤", "🩶", "🤍", "🤎", "💔", "❤️‍🔥", "❤️‍🩹", "❣️", "💕", "💞", "💓", "💗", "💖", "💘", "💝", "🚩", "👊", "⚡️", "💋", "🫰", "💅", "👑", "🐣", "🐤", "🐈"])
                if (!m.fromMe) return this.sendMessage(m.chat, { react: { text: emot, key: m.key } })
            }
        }
    }
}

global.dfail = (type, m, usedPrefix, command, conn) => {

    let edadaleatoria = ['10', '28', '20', '40', '18', '21', '15', '11', '9', '17', '25'].getRandom()
    let user2 = m.pushName || 'Anónimo'
    let verifyaleatorio = ['registrar', 'reg', 'verificar', 'verify', 'register'].getRandom()

    const msg = {
        rowner: `Comando disponible solo para el creador del bot.`,
        owner: `Comando disponible solo para desarrolladores del bot.`,
        mods: `Comamdo disponible solo para desarradores del bot.`,
        premium: `Comando disponible solo para los usuarios premium.`,
        group: `Comando disposable solo en grupos.`,
        private: `Comando disponible solo al chat privado del bot.`,
        admin: `Comando disponible solo para admins.`,
        botAdmin: `Nesesito ser admin del grupo.`,
        unreg: `No estas registrado, registrate usando:\n> » #${verifyaleatorio} ${user2}.${edadaleatoria}`,
        restrict: `Esta caracteristica está desactivada.`
    }[type];
    if (msg) {
        return m.reply(msg, null, {
            contextInfo: {
                forwardingScore: 999,
                isForwarded: true,
                forwardedNewsletterMessageInfo: {
                    newsletterJid: '120363336746372135@newsletter',
                    newsletterName: 'Archive\'s Anime ²| 🦐🕸️',
                    serverMessageId: -1
                }
            }
        }).then(_ => m.react('✖️'));
    }
}

let file = global.__filename(import.meta.url, true)
unwatchFile(file)
watchFile(file, async () => {
    unwatchFile(file)
    console.log(chalk.magenta("Se actualizo 'handler.js'"))
    globalThis.__sharedHandlerNonce = Date.now()
    if (typeof global.reloadHandler === 'function') {
        try { await global.reloadHandler(false) } catch (_) {}
    }

    if (global.conns && global.conns.length > 0) {
        const users = [...new Set(
            global.conns.filter(conn => {
                const readyState =
                    conn?.ws?.socket?.readyState ??
                    conn?.ws?.readyState

                return conn?.user && readyState === 1
            })
        )]
        for (const userr of users) {
            if (typeof userr?.subreloadHandler === 'function') {
                try { userr.subreloadHandler(false) } catch (_) {}
            }
        }
    }
});