// ── Wrapper robusto para groupMetadata con reintentos ─────────────────────────
const _delay = ms => new Promise(resolve => setTimeout(resolve, ms))
async function getGroupMetadataWithRetry(conn, chatId, retries = 3) {
    for (let i = 0; i < retries; i++) {
        try {
            // Verificar que el WebSocket esté abierto (readyState === 1)
            const wsReady = conn?.ws?.socket?.readyState ?? conn?.ws?.readyState
            if (wsReady !== 1) {
                await _delay(1000 * (i + 1))
                continue
            }
            return await conn.groupMetadata(chatId)
        } catch (e) {
            if (i === retries - 1) return null
            await _delay(1000 * (i + 1))
        }
    }
    return null
}

const boundSockets = new WeakSet()

const DEFAULT_MAX_ACTIVE_GROUP_METADATA = 60
const DEFAULT_MAX_NON_GROUP_CHATS = 180
const DEFAULT_STORE_STALE_MS = 20 * 60 * 1000 // 20 minutos sin actividad
const STORE_GC_INTERVAL_MS = 5 * 60 * 1000 // 5 minutos

function stripHeavyChatBuffers(chatsMap) {
    if (!chatsMap || typeof chatsMap !== 'object') return 0
    let stripped = 0
    for (const k of Object.keys(chatsMap)) {
        const entry = chatsMap[k]
        if (entry && typeof entry === 'object' && ('metadata' in entry || 'messages' in entry)) {
            delete entry.metadata
            delete entry.messages
            stripped++
        }
    }
    return stripped
}

/**
 * Ejecuta una pasada de limpieza LRU+TTL sobre `conn.chats`:
 * - Mantiene `.metadata` y `.messages` solo en los `maxActiveGroupMetadata` grupos más activos dentro de `staleMs`.
 * - Mantiene `{ id, subject, isChats }` en grupos antiguos liberando arrays de participantes y buffers de mensajes.
 * - Limita chats/contactos no grupales a `maxNonGroupChats` y purga entradas inactivas > `staleMs`.
 */
export function runStoreGc(conn, {
    maxActiveGroupMetadata = DEFAULT_MAX_ACTIVE_GROUP_METADATA,
    maxNonGroupChats = DEFAULT_MAX_NON_GROUP_CHATS,
    staleMs = DEFAULT_STORE_STALE_MS,
    now = Date.now(),
} = {}) {
    if (!conn?.chats) return { strippedGroups: 0, deletedOthers: 0, remainingChats: 0 }

    const chatKeys = Object.keys(conn.chats)
    const groupEntries = []
    const otherEntries = []

    for (const k of chatKeys) {
        const lastAccess = conn._chatLastAccess?.get(k) || 0
        if (k.endsWith('@g.us')) {
            groupEntries.push({ k, lastAccess })
        } else {
            otherEntries.push({ k, lastAccess })
        }
    }

    // 1) Grupos: conservar metadata/messages solo en los N más recientemente activos y no obsoletos
    groupEntries.sort((a, b) => b.lastAccess - a.lastAccess)
    let strippedGroups = 0
    for (let i = 0; i < groupEntries.length; i++) {
        const { k, lastAccess } = groupEntries[i]
        const entry = conn.chats[k]
        if (!entry || typeof entry !== 'object') continue
        const isActive = i < maxActiveGroupMetadata && lastAccess > 0 && (now - lastAccess <= staleMs)
        if (!isActive && ('metadata' in entry || 'messages' in entry)) {
            delete entry.metadata
            delete entry.messages
            strippedGroups++
        }
    }

    // 2) No-grupos (DMs / contactos / @lid): purgar expirados (> staleMs) o exceso sobre maxNonGroupChats (más antiguos primero)
    otherEntries.sort((a, b) => a.lastAccess - b.lastAccess)
    let remainingOther = otherEntries.length
    let deletedOthers = 0
    for (let i = 0; i < otherEntries.length; i++) {
        const { k, lastAccess } = otherEntries[i]
        const isStale = lastAccess === 0 || (now - lastAccess > staleMs)
        if (remainingOther > maxNonGroupChats || isStale) {
            const entry = conn.chats[k]
            if (entry && typeof entry === 'object') {
                delete entry.metadata
                delete entry.messages
            }
            delete conn.chats[k]
            conn._chatLastAccess?.delete(k)
            remainingOther--
            deletedOthers++
        }
    }

    // 3) Limpiar huérfanos en _chatLastAccess
    if (conn._chatLastAccess) {
        for (const k of conn._chatLastAccess.keys()) {
            if (!(k in conn.chats)) conn._chatLastAccess.delete(k)
        }
    }

    return {
        strippedGroups,
        deletedOthers,
        remainingChats: Object.keys(conn.chats).length,
    }
}

function bind(conn) {
    if (!conn?.ev) {
        throw new TypeError('store.bind requiere un socket válido')
    }
    if (boundSockets.has(conn)) {
        return conn
    }
    boundSockets.add(conn)
    if (!conn.chats) conn.chats = {}
    conn._chatLastAccess ??= new Map()

    const touchAccess = (id) => {
        if (!id) return
        conn._chatLastAccess ??= new Map()
        conn._chatLastAccess.set(id, Date.now())
    }

    const countNonGroupChats = () => {
        let count = 0
        for (const k of Object.keys(conn.chats)) {
            if (!k.endsWith('@g.us')) count++
        }
        return count
    }

    // --- RECOLECTOR DE BASURA LRU (Evita Memory Leak de chats/metadata/contactos) ---
    if (!conn.storeGcInterval) {
        conn.storeGcInterval = setInterval(() => {
            if (!conn.chats) return;
            const res = runStoreGc(conn);
            if (res.strippedGroups > 0 || res.deletedOthers > 0) {
                console.log(`[Store GC] Grupos sin metadata extra: ${res.strippedGroups} | No-grupos purgados: ${res.deletedOthers} | Chats en memoria: ${res.remainingChats}`)
            }
        }, STORE_GC_INTERVAL_MS);
        conn.storeGcInterval.unref?.();

        // Limpiar el interval y liberar buffers pesados si el socket se cierra
        const gcCleanup = (update) => {
            if (update.connection === 'close') {
                if (conn.storeGcInterval) {
                    clearInterval(conn.storeGcInterval);
                    conn.storeGcInterval = null;
                }
                stripHeavyChatBuffers(conn.chats);
                conn.ev.off('connection.update', gcCleanup);
            }
        };
        conn.ev.on('connection.update', gcCleanup);
    }
    // -------------------------------------------------------------
    function updateNameToDb(contacts) {
        if (!contacts) return
        try {
            contacts = contacts.contacts || contacts
            let nonGroupCount = null
            for (const contact of contacts) {
                const id = conn.decodeJid(contact.id)
                if (!id || id === 'status@broadcast') continue
                const isGroup = id.endsWith('@g.us')
                let chats = conn.chats[id]
                if (!chats && !isGroup) {
                    if (nonGroupCount === null) nonGroupCount = countNonGroupChats()
                    if (nonGroupCount >= DEFAULT_MAX_NON_GROUP_CHATS) continue
                    nonGroupCount++
                }
                const nextSubject = contact.subject || contact.name || chats?.subject || ''
                const nextName = contact.notify || contact.name || chats?.name || chats?.notify || ''
                conn.chats[id] = {
                    ...(chats || { id }),
                    id,
                    ...(isGroup
                        ? { subject: nextSubject }
                        : {
                            name: nextName,
                            ...(contact.notify ? { notify: contact.notify } : {}),
                        }),
                }
                touchAccess(id)
            }
        } catch (e) {
            console.error(e)
        }
    }
    conn.ev.on('contacts.upsert', updateNameToDb)
    conn.ev.on('contacts.set', updateNameToDb)
    conn.ev.on('chats.set', async ({ chats }) => {
        try {
            const groups = []
            let nonGroupCount = null
            for (let { id, name, readOnly } of chats) {
                id = conn.decodeJid(id)
                if (!id || id === 'status@broadcast') continue
                const isGroup = id.endsWith('@g.us')
                let chat = conn.chats[id]
                if (!chat && !isGroup) {
                    if (nonGroupCount === null) nonGroupCount = countNonGroupChats()
                    if (nonGroupCount >= DEFAULT_MAX_NON_GROUP_CHATS) continue
                    nonGroupCount++
                }
                if (!chat) chat = conn.chats[id] = { id }
                chat.isChats = !readOnly
                if (name) chat[isGroup ? 'subject' : 'name'] = name
                if (isGroup) groups.push({ id, chat, name })
                // LRU: marcar como accedido
                touchAccess(id)
            }
            // En Baileys v7, los metadatos de grupos se sincronizan de forma lazy y vía groups.upsert.
            // Consultar 200 grupos en bucle al arrancar satura la cuota de consultas con WhatsApp
            // y genera errores 429 (rate-overlimit). Solo sincronizamos el nombre inicial.
            for (const { id, chat, name } of groups) {
                if (name && !chat.subject) chat.subject = name
            }
        } catch (e) {
            console.error(e)
        }
    })
    conn.ev.on('group-participants.update', async function updateParticipantsToDb({ id, participants, action }) {
        if (!id) return
        id = conn.decodeJid(id)
        if (id === 'status@broadcast') return
        if (!(id in conn.chats)) conn.chats[id] = { id }
        let chats = conn.chats[id]
        chats.isChats = true
        touchAccess(id)
        // FIX: No llamar groupMetadata() directamente — index.js ya tiene
        // un handler de `group-participants.update` con cola rate-limited.
        // Solo sincronizamos desde el cache si ya está disponible.
        const cached = global.groupMetadataCache?.get(id)
        if (cached) {
            chats.subject = cached.subject
        }
    })

    conn.ev.on('groups.update', async function groupUpdatePushToDb(groupsUpdates) {
        try {
            for (const update of groupsUpdates) {
                const id = conn.decodeJid(update.id)
                if (!id || id === 'status@broadcast') continue
                const isGroup = id.endsWith('@g.us')
                if (!isGroup) continue
                let chats = conn.chats[id]
                if (!chats) chats = conn.chats[id] = { id }
                chats.isChats = true
                touchAccess(id)
                // FIX: NO hacer API call a groupMetadata() aquí.
                // index.js ya tiene un handler de groups.update que hace merge parcial
                // sin API calls. Hacer API calls aquí causaba rate-overlimit con 200+ grupos.
                const cached = global.groupMetadataCache?.get(id)
                if (update.subject || cached?.subject) chats.subject = update.subject || cached?.subject
            }
        } catch (e) {
            console.error(e)
        }
    })
    conn.ev.on('chats.upsert', function chatsUpsertPushToDb(chatsUpsert) {
        try {
            // Baileys 7: chats.upsert entrega un arreglo Chat[]
            const chatArray = Array.isArray(chatsUpsert) ? chatsUpsert : [chatsUpsert]
            for (const chat of chatArray) {
                const id = chat?.id ? conn.decodeJid(chat.id) : null
                if (!id || id === 'status@broadcast') continue
                const isGroup = id.endsWith('@g.us')
                const prev = conn.chats[id]
                conn.chats[id] = {
                    ...(prev || {}),
                    id,
                    ...(chat.name ? { name: chat.name } : {}),
                    ...(chat.subject ? { subject: chat.subject } : {}),
                    isChats: true,
                }
                touchAccess(id)
                if (isGroup) {
                    const cached = global.groupMetadataCache?.get(id)
                    if (cached && !conn.chats[id].subject && cached.subject) {
                        conn.chats[id].subject = cached.subject
                    }
                }
            }
        } catch (e) {
            console.error(e)
        }
    })

    // ── Eventos Baileys 7 adicionales ────────────────────────────────────
    conn.ev.on('contacts.update', function contactsUpdateToDb(updates) {
        if (!updates) return
        try {
            let nonGroupCount = null
            for (const contact of updates) {
                const id = conn.decodeJid(contact.id)
                if (!id || id === 'status@broadcast') continue
                const isGroup = id.endsWith('@g.us')
                const prev = conn.chats[id]
                if (!prev && !isGroup) {
                    if (nonGroupCount === null) nonGroupCount = countNonGroupChats()
                    if (nonGroupCount >= DEFAULT_MAX_NON_GROUP_CHATS) continue
                    nonGroupCount++
                }
                conn.chats[id] = {
                    ...(prev || { id }),
                    id,
                    name: contact.notify || contact.name || prev?.name || '',
                    ...(contact.notify ? { notify: contact.notify } : {}),
                }
                touchAccess(id)
            }
        } catch (e) {
            console.error(e)
        }
    })

    conn.ev.on('chats.update', function chatsUpdateToDb(updates) {
        if (!updates) return
        try {
            for (const chat of updates) {
                const id = chat?.id ? conn.decodeJid(chat.id) : null
                if (!id || id === 'status@broadcast') continue
                conn.chats[id] = { ...(conn.chats[id] || {}), ...chat, id }
                touchAccess(id)
            }
        } catch (e) {
            console.error(e)
        }
    })

    conn.ev.on('chats.delete', function chatsDeleteFromDb(chatIds) {
        for (const rawId of chatIds || []) {
            const id = conn.decodeJid(rawId)
            if (id) {
                delete conn.chats[id]
                conn._chatLastAccess?.delete(id)
            }
        }
    })

    conn.ev.on('messaging-history.set', function historySetToDb({ chats = [], contacts = [], messages = [], lidPnMappings = [] }) {
        try {
            const MAX_HISTORY_ENTRIES = 150
            let addedCount = 0
            let nonGroupCount = null

            for (const chat of chats) {
                const id = chat?.id ? conn.decodeJid(chat.id) : null
                if (!id || id === 'status@broadcast') continue
                const isGroup = id.endsWith('@g.us')
                const prev = conn.chats[id]
                if (!prev && !isGroup) {
                    if (addedCount >= MAX_HISTORY_ENTRIES) continue
                    if (nonGroupCount === null) nonGroupCount = countNonGroupChats()
                    if (nonGroupCount >= DEFAULT_MAX_NON_GROUP_CHATS) continue
                    nonGroupCount++
                }
                if (!prev) addedCount++
                conn.chats[id] = {
                    ...(prev || {}),
                    id,
                    ...(chat.name ? { name: chat.name } : {}),
                    ...(chat.subject ? { subject: chat.subject } : {}),
                    isChats: true,
                }
                touchAccess(id)
            }
            for (const contact of contacts) {
                const id = conn.decodeJid(contact.id)
                if (!id || id === 'status@broadcast') continue
                const isGroup = id.endsWith('@g.us')
                const prev = conn.chats[id]
                if (!prev && !isGroup) {
                    if (addedCount >= MAX_HISTORY_ENTRIES) continue
                    if (nonGroupCount === null) nonGroupCount = countNonGroupChats()
                    if (nonGroupCount >= DEFAULT_MAX_NON_GROUP_CHATS) continue
                    nonGroupCount++
                }
                if (!prev) addedCount++
                conn.chats[id] = {
                    ...(prev || { id }),
                    id,
                    name: contact.notify || contact.name || prev?.name || ''
                }
                touchAccess(id)
            }
            // Guardar mapeos LID
            if (global.db?.data && Array.isArray(lidPnMappings) && lidPnMappings.length > 0) {
                global.db.data.lidmap = global.db.data.lidmap || {}
                for (const mapping of lidPnMappings) {
                    if (mapping?.lid && mapping?.pn) {
                        global.db.data.lidmap[mapping.lid] = mapping.pn
                        global.db.data.lidmap[mapping.pn] = mapping.lid
                    }
                }
            }
        } catch (e) {
            console.error(e)
        }
    })

    conn.ev.on('lid-mapping.update', function lidMappingUpdateToDb(mapping) {
        if (!mapping?.lid || !mapping?.pn || !global.db?.data) return
        global.db.data.lidmap = global.db.data.lidmap || {}
        global.db.data.lidmap[mapping.lid] = mapping.pn
        global.db.data.lidmap[mapping.pn] = mapping.lid
    })
    // ────────────────────────────────────────────────────────────────────
    // presence.update eliminado — solo inflaba conn.chats sin aportar valor funcional
    return conn
}

export default {
    bind,
}
