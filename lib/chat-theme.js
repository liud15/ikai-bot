import { promises as fsPromises } from 'fs'
import { randomBytes } from 'crypto'
import protobuf from 'protobufjs/minimal.js'
import {
    proto,
    encryptedStream,
    encodeWAMessage,
    encodeSignedDeviceIdentity,
    generateMessageIDV2,
    generateParticipantHashV2,
    isJidGroup,
    isLidUser,
    isHostedLidUser,
    isHostedPnUser,
    jidDecode,
    jidEncode,
    areJidsSameUser,
    MEDIA_HKDF_KEY_MAPPING,
    MEDIA_PATH_MAP,
} from 'baileys'
import { getMessageReportingToken } from 'baileys/lib/Utils/reporting-utils.js'

/**
 * Enumeración oficial de ProtocolMessage.Type para temas de chat.
 */
export const CHAT_THEME_PROTOCOL_TYPE = 34
export const CHAT_THEME_MEDIA_KEY = 'chat-wallpaper-image'
export const CHAT_THEME_MEDIA_PATH = '/mms/chat-wallpaper-image'

/**
 * Identificadores oficiales de temas preestablecidos de WhatsApp.
 */
export const CHAT_THEME_IDS = [
    'Default-Blue@Minimal',
    'Default-Blue@Tonal@Minimal',
    'Emerald@Minimal',
    'Emerald@Tonal@Minimal',
    'Pink@Minimal',
    'Red@Minimal',
    'Royal-Blue@Minimal',
    'Tyrian-Purple@Minimal',
    'WhatsApp-Green@Minimal',
]

const COLOR_ALIASES = {
    'default': 'Default-Blue@Minimal',
    'default-blue': 'Default-Blue@Minimal',
    'default-blue@tonal': 'Default-Blue@Tonal@Minimal',
    'azul': 'Default-Blue@Minimal',
    'azul@tonal': 'Default-Blue@Tonal@Minimal',
    'blue': 'Default-Blue@Minimal',
    'blue@tonal': 'Default-Blue@Tonal@Minimal',
    'emerald': 'Emerald@Minimal',
    'esmeralda': 'Emerald@Minimal',
    'emerald@tonal': 'Emerald@Tonal@Minimal',
    'esmeralda@tonal': 'Emerald@Tonal@Minimal',
    'pink': 'Pink@Minimal',
    'rosa': 'Pink@Minimal',
    'rosado': 'Pink@Minimal',
    'red': 'Red@Minimal',
    'rojo': 'Red@Minimal',
    'royal': 'Royal-Blue@Minimal',
    'royal-blue': 'Royal-Blue@Minimal',
    'azulreal': 'Royal-Blue@Minimal',
    'tyrian': 'Tyrian-Purple@Minimal',
    'tyrian-purple': 'Tyrian-Purple@Minimal',
    'purple': 'Tyrian-Purple@Minimal',
    'morado': 'Tyrian-Purple@Minimal',
    'purpura': 'Tyrian-Purple@Minimal',
    'green': 'WhatsApp-Green@Minimal',
    'verde': 'WhatsApp-Green@Minimal',
    'whatsapp': 'WhatsApp-Green@Minimal',
    'whatsapp-green': 'WhatsApp-Green@Minimal',
}

/**
 * Normaliza un nombre/alias de tema de WhatsApp al ID oficial exacto.
 * Ej: 'Emerald@Tonal' -> 'Emerald@Tonal@Minimal', 'rojo' -> 'Red@Minimal'.
 *
 * @param {string} input
 * @returns {string|undefined}
 */
export function resolveColorSchemeId(input) {
    if (input == null) return undefined
    const raw = String(input).trim()
    if (!raw) return undefined

    const lower = raw.toLowerCase()
    const exactPreset = CHAT_THEME_IDS.find((id) => id.toLowerCase() === lower)
    if (exactPreset) return exactPreset

    if (COLOR_ALIASES[lower]) return COLOR_ALIASES[lower]

    const atIdx = lower.indexOf('@')
    if (atIdx > 0) {
        const base = lower.slice(0, atIdx)
        const rest = lower.slice(atIdx + 1)
        const baseOfficial = COLOR_ALIASES[base]?.split('@')[0]
        if (baseOfficial) {
            if (rest === 'minimal') return `${baseOfficial}@Minimal`
            if (rest === 'tonal' || rest === 'tonal@minimal') {
                const tonalCandidate = `${baseOfficial}@Tonal@Minimal`
                if (CHAT_THEME_IDS.includes(tonalCandidate)) return tonalCandidate
                return `${baseOfficial}@Minimal`
            }
        }
    }

    return raw
}

/**
 * Convierte un color hexadecimal ("#RRGGBB" o "#AARRGGBB") o entero ARGB a uint32 ARGB.
 *
 * @param {number|string|null|undefined} color
 * @returns {number|undefined}
 */
export function parseArgbColor(color) {
    if (color == null || color === '') return undefined
    if (typeof color === 'number' && Number.isFinite(color)) {
        return color >>> 0
    }
    const clean = String(color).trim().replace(/^#|^0x/i, '')
    if (/^[0-9a-f]{6}$/i.test(clean)) {
        return parseInt(`ff${clean}`, 16) >>> 0
    }
    if (/^[0-9a-f]{8}$/i.test(clean)) {
        return parseInt(clean, 16) >>> 0
    }
    throw new Error(`Color ARGB inválido: "${color}". Usa formato #RRGGBB, #AARRGGBB o entero ARGB.`)
}

/**
 * Normaliza `dimLevel` al rango flotante [0, 1].
 * Si se recibe un porcentaje > 1 y <= 100 (ej. 30), lo convierte a 0.30.
 *
 * @param {number|string|null|undefined} value
 * @returns {number}
 */
export function normalizeDimLevel(value) {
    if (value == null || value === '') return 0
    const num = Number(value)
    if (!Number.isFinite(num) || num <= 0) return 0
    if (num > 1 && num <= 100) return Math.min(1, num / 100)
    return Math.min(1, num)
}

function toBytes(value) {
    if (value == null) return undefined
    if (Buffer.isBuffer(value) || value instanceof Uint8Array) return value
    if (typeof value === 'string') return Buffer.from(value, 'base64')
    if (value instanceof ArrayBuffer) return new Uint8Array(value)
    return undefined
}

function encodeChatThemeSetting(setting, w) {
    if (!w) w = protobuf.Writer.create()
    if (setting.settingTimestampMs != null) {
        w.uint32(8).int64(setting.settingTimestampMs) // Tag 1, wire 0 (int64)
    }
    if (setting.clearTheme != null) {
        w.uint32(16).bool(Boolean(setting.clearTheme)) // Tag 2, wire 0 (bool)
    }
    if (setting.colorSchemeId != null) {
        w.uint32(26).string(String(setting.colorSchemeId)) // Tag 3, wire 2 (string)
    }

    if (setting.defaultWallpaper != null) {
        const dw = setting.defaultWallpaper
        const sub = w.uint32(82).fork() // Tag 10, wire 2 (ChatDefaultWallpaper)
        if (dw.isDoodleEnabled != null) sub.uint32(8).bool(Boolean(dw.isDoodleEnabled))
        sub.ldelim()
    } else if (setting.solidColor != null) {
        const sc = setting.solidColor
        const sub = w.uint32(90).fork() // Tag 11, wire 2 (ChatSolidColorWallpaper)
        if (sc.backgroundLightArgb != null) sub.uint32(13).fixed32(sc.backgroundLightArgb >>> 0)
        if (sc.backgroundDarkArgb != null) sub.uint32(21).fixed32(sc.backgroundDarkArgb >>> 0)
        if (sc.isDoodleEnabled != null) sub.uint32(24).bool(Boolean(sc.isDoodleEnabled))
        if (sc.doodleLightArgb != null) sub.uint32(37).fixed32(sc.doodleLightArgb >>> 0)
        if (sc.doodleDarkArgb != null) sub.uint32(45).fixed32(sc.doodleDarkArgb >>> 0)
        sub.ldelim()
    } else if (setting.stockImage != null) {
        const si = setting.stockImage
        const sub = w.uint32(98).fork() // Tag 12, wire 2 (ChatStockImageWallpaper)
        if (si.stockImageId != null) sub.uint32(10).string(String(si.stockImageId))
        if (si.dimLevel != null) sub.uint32(21).float(Number(si.dimLevel))
        sub.ldelim()
    } else if (setting.customImage != null) {
        const ci = setting.customImage
        const sub = w.uint32(106).fork() // Tag 13, wire 2 (ChatCustomImageWallpaper)
        if (ci.directPath != null) sub.uint32(10).string(String(ci.directPath))
        const mediaKey = toBytes(ci.mediaKey)
        if (mediaKey != null) sub.uint32(18).bytes(mediaKey)
        const fileEncSha256 = toBytes(ci.fileEncSha256)
        if (fileEncSha256 != null) sub.uint32(26).bytes(fileEncSha256)
        const fileSha256 = toBytes(ci.fileSha256)
        if (fileSha256 != null) sub.uint32(34).bytes(fileSha256)
        if (ci.dimLevel != null) sub.uint32(45).float(Number(ci.dimLevel))
        sub.ldelim()
    } else if (setting.animatedWallpaper != null) {
        const aw = setting.animatedWallpaper
        const sub = w.uint32(114).fork() // Tag 14, wire 2 (ChatAnimatedWallpaper)
        if (aw.animatedWallpaperId != null) sub.uint32(10).string(String(aw.animatedWallpaperId))
        if (aw.dimLevel != null) sub.uint32(21).float(Number(aw.dimLevel))
        sub.ldelim()
    }

    return w
}

function decodeChatThemeSetting(buf) {
    const r = protobuf.Reader.create(buf)
    const res = {}
    while (r.pos < r.len) {
        const tag = r.uint32()
        switch (tag >>> 3) {
            case 1: res.settingTimestampMs = r.int64(); break
            case 2: res.clearTheme = r.bool(); break
            case 3: res.colorSchemeId = r.string(); break
            case 10: {
                const end = r.uint32() + r.pos
                const dw = {}
                while (r.pos < end) {
                    const st = r.uint32()
                    if ((st >>> 3) === 1) dw.isDoodleEnabled = r.bool()
                    else r.skipType(st & 7)
                }
                res.defaultWallpaper = dw
                break
            }
            case 11: {
                const end = r.uint32() + r.pos
                const sc = {}
                while (r.pos < end) {
                    const st = r.uint32()
                    switch (st >>> 3) {
                        case 1: sc.backgroundLightArgb = r.fixed32(); break
                        case 2: sc.backgroundDarkArgb = r.fixed32(); break
                        case 3: sc.isDoodleEnabled = r.bool(); break
                        case 4: sc.doodleLightArgb = r.fixed32(); break
                        case 5: sc.doodleDarkArgb = r.fixed32(); break
                        default: r.skipType(st & 7); break
                    }
                }
                res.solidColor = sc
                break
            }
            case 12: {
                const end = r.uint32() + r.pos
                const si = {}
                while (r.pos < end) {
                    const st = r.uint32()
                    switch (st >>> 3) {
                        case 1: si.stockImageId = r.string(); break
                        case 2: si.dimLevel = r.float(); break
                        default: r.skipType(st & 7); break
                    }
                }
                res.stockImage = si
                break
            }
            case 13: {
                const end = r.uint32() + r.pos
                const ci = {}
                while (r.pos < end) {
                    const st = r.uint32()
                    switch (st >>> 3) {
                        case 1: ci.directPath = r.string(); break
                        case 2: ci.mediaKey = r.bytes(); break
                        case 3: ci.fileEncSha256 = r.bytes(); break
                        case 4: ci.fileSha256 = r.bytes(); break
                        case 5: ci.dimLevel = r.float(); break
                        default: r.skipType(st & 7); break
                    }
                }
                res.customImage = ci
                break
            }
            case 14: {
                const end = r.uint32() + r.pos
                const aw = {}
                while (r.pos < end) {
                    const st = r.uint32()
                    switch (st >>> 3) {
                        case 1: aw.animatedWallpaperId = r.string(); break
                        case 2: aw.dimLevel = r.float(); break
                        default: r.skipType(st & 7); break
                    }
                }
                res.animatedWallpaper = aw
                break
            }
            default:
                r.skipType(tag & 7)
                break
        }
    }
    return res
}

function getReaderSliceBeforeDecode(r, l) {
    if (!r) return null
    if (r instanceof Uint8Array) {
        return l === undefined ? r : r.subarray(0, l)
    }
    if (r.buf && typeof r.pos === 'number') {
        const end = l === undefined ? r.len : r.pos + l
        return r.buf.subarray(r.pos, end)
    }
    return null
}

/**
 * Parchea de forma segura e idempotente `ProtocolMessage` y los mapas HKDF/MMS
 * de Baileys para soportar `CHAT_THEME_SETTING = 34`, `chatThemeSetting` (Tag 30)
 * y fondos `Chat Wallpaper` (`/mms/chat-wallpaper-image`).
 *
 * @param {object} [targetProto=proto]
 */
export function patchBaileysForChatTheme(targetProto = proto) {
    if (MEDIA_HKDF_KEY_MAPPING && !MEDIA_HKDF_KEY_MAPPING[CHAT_THEME_MEDIA_KEY]) {
        MEDIA_HKDF_KEY_MAPPING[CHAT_THEME_MEDIA_KEY] = 'Chat Wallpaper'
    }
    if (MEDIA_PATH_MAP && !MEDIA_PATH_MAP[CHAT_THEME_MEDIA_KEY]) {
        MEDIA_PATH_MAP[CHAT_THEME_MEDIA_KEY] = CHAT_THEME_MEDIA_PATH
    }

    const PM = targetProto?.Message?.ProtocolMessage
    if (!PM || PM._hasChatThemePatch) return

    let hasNativeChatTheme = Object.prototype.hasOwnProperty.call(PM.prototype || {}, 'chatThemeSetting')
    if (!hasNativeChatTheme && typeof PM.encode === 'function') {
        try {
            const probe = PM.encode({
                type: PM.Type?.CHAT_THEME_SETTING ?? CHAT_THEME_PROTOCOL_TYPE,
                chatThemeSetting: { colorSchemeId: 'Emerald@Minimal' },
            }).finish()
            // Tag 30 (`uint32(242)`) solo aparece si ProtocolMessage ya incluye chatThemeSetting nativo
            const r = protobuf.Reader.create(probe)
            while (r.pos < r.len) {
                const tag = r.uint32()
                if ((tag >>> 3) === 30) {
                    hasNativeChatTheme = true
                    break
                }
                r.skipType(tag & 7)
            }
        } catch {}
    }

    if (PM.Type && typeof PM.Type === 'object' && PM.Type.CHAT_THEME_SETTING == null) {
        PM.Type[PM.Type.CHAT_THEME_SETTING = CHAT_THEME_PROTOCOL_TYPE] = 'CHAT_THEME_SETTING'
    }

    if (hasNativeChatTheme) {
        PM._hasChatThemePatch = true
        return
    }

    if (!Object.prototype.hasOwnProperty.call(PM.prototype, 'chatThemeSetting')) {
        PM.prototype.chatThemeSetting = null
    }

    const origEncode = PM.encode
    const origDecode = PM.decode
    const origFromObject = PM.fromObject
    const origToObject = PM.toObject

    PM.encode = function encode(m, w) {
        if (!w) w = protobuf.Writer.create()
        w = origEncode.call(this, m, w)
        if (m?.chatThemeSetting != null) {
            // Tag 30, wire type 2 (Length-delimited) -> (30 << 3) | 2 = 242
            const sub = w.uint32(242).fork()
            encodeChatThemeSetting(m.chatThemeSetting, sub)
            sub.ldelim()
        }
        return w
    }

    PM.decode = function decode(r, l, e) {
        const rawSlice = getReaderSliceBeforeDecode(r, l)
        const msg = origDecode.call(this, r, l, e)
        if (rawSlice && rawSlice.length > 0) {
            try {
                const reader = protobuf.Reader.create(rawSlice)
                while (reader.pos < reader.len) {
                    const tag = reader.uint32()
                    if (tag === e) break
                    if ((tag >>> 3) === 30) {
                        const subLen = reader.uint32()
                        const subBuf = rawSlice.subarray(reader.pos, reader.pos + subLen)
                        reader.pos += subLen
                        msg.chatThemeSetting = decodeChatThemeSetting(subBuf)
                    } else {
                        reader.skipType(tag & 7)
                    }
                }
            } catch {
                // Silencioso si llega un payload desconocido
            }
        }
        return msg
    }

    PM.fromObject = function fromObject(d) {
        const normalized = d && d.type === 'CHAT_THEME_SETTING'
            ? { ...d, type: CHAT_THEME_PROTOCOL_TYPE }
            : d
        const msg = origFromObject.call(this, normalized)
        if (d?.chatThemeSetting != null && typeof d.chatThemeSetting === 'object') {
            msg.chatThemeSetting = d.chatThemeSetting
        }
        return msg
    }

    PM.toObject = function toObject(m, o) {
        const obj = origToObject.call(this, m, o)
        if (m?.chatThemeSetting != null) {
            obj.chatThemeSetting = { ...m.chatThemeSetting }
        }
        return obj
    }

    PM._hasChatThemePatch = true
}

patchBaileysForChatTheme(proto)

async function normalizeImageBufferForTheme(buf) {
    const isJpeg = buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff
    if (isJpeg && buf.length <= 4 * 1024 * 1024) return buf
    try {
        const { default: sharp } = await import('sharp')
        return await sharp(buf)
            .rotate()
            .resize({ width: 1440, height: 2560, fit: 'inside', withoutEnlargement: true })
            .jpeg({ quality: 88 })
            .toBuffer()
    } catch {
        return buf
    }
}

async function resolveMediaInput(background) {
    if (Buffer.isBuffer(background) || background instanceof Uint8Array) {
        return normalizeImageBufferForTheme(Buffer.from(background))
    }
    if (typeof background === 'string') {
        const trimmed = background.trim()
        if (!trimmed) throw new Error('Ruta/URL de fondo vacía.')
        return { url: trimmed }
    }
    if (background && typeof background === 'object' && !ArrayBuffer.isView(background)) {
        if (Buffer.isBuffer(background.buffer) || background.buffer instanceof Uint8Array) {
            return normalizeImageBufferForTheme(Buffer.from(background.buffer))
        }
        if (background.path) return { url: String(background.path) }
        if (background.url) return { url: String(background.url) }
    }
    throw new Error('Formato de imagen de fondo inválido. Se esperaba Buffer, { path } o { url }.')
}

/**
 * Cifra con "WhatsApp Chat Wallpaper Keys" y sube la imagen a `/mms/chat-wallpaper-image`.
 *
 * @param {object} conn - Socket Baileys conectado
 * @param {Buffer|Uint8Array|string|{path?:string,url?:string,buffer?:Buffer}} background
 * @param {number} [dimLevel=0]
 */
export async function uploadCustomWallpaper(conn, background, dimLevel = 0) {
    if (typeof conn?.waUploadToServer !== 'function') {
        throw new Error('El socket actual no expone waUploadToServer para subir el fondo.')
    }

    if (background && typeof background === 'object' && !Buffer.isBuffer(background) && !ArrayBuffer.isView(background) && background.directPath && background.mediaKey) {
        return {
            directPath: background.directPath,
            mediaKey: toBytes(background.mediaKey),
            fileEncSha256: toBytes(background.fileEncSha256),
            fileSha256: toBytes(background.fileSha256),
            dimLevel: normalizeDimLevel(dimLevel != null ? dimLevel : background.dimLevel),
        }
    }

    patchBaileysForChatTheme(proto)

    const mediaInput = await resolveMediaInput(background)
    const { mediaKey, encFilePath, originalFilePath, fileEncSha256, fileSha256 } = await encryptedStream(
        mediaInput,
        CHAT_THEME_MEDIA_KEY,
        { logger: conn.logger }
    )

    try {
        const uploaded = await conn.waUploadToServer(encFilePath, {
            fileEncSha256B64: fileEncSha256.toString('base64'),
            mediaType: CHAT_THEME_MEDIA_KEY,
            timeoutMs: 30_000,
        })
        if (!uploaded?.directPath) {
            throw new Error('WhatsApp no devolvió directPath al subir el fondo de tema.')
        }
        return {
            directPath: uploaded.directPath,
            mediaKey,
            fileEncSha256,
            fileSha256,
            dimLevel: normalizeDimLevel(dimLevel),
        }
    } finally {
        await fsPromises.unlink(encFilePath).catch(() => {})
        if (originalFilePath) {
            await fsPromises.unlink(originalFilePath).catch(() => {})
        }
    }
}

/**
 * Envía el `ProtocolMessage` (`CHAT_THEME_SETTING = 34`) con los atributos exactos que exige WhatsApp:
 * `<message type="media">` y `<enc ... mediatype="chat_theme">`, usando las primitivas públicas del socket Baileys.
 *
 * @param {object} conn
 * @param {string} jid
 * @param {object} messageContent
 * @param {object} [relayOpts]
 * @returns {Promise<string>} messageId
 */
export async function sendChatThemeStanza(conn, jid, messageContent, relayOpts = {}) {
    const canBuildRawStanza =
        typeof conn?.sendNode === 'function' &&
        conn?.signalRepository &&
        conn?.authState?.keys &&
        conn?.authState?.creds?.me?.id &&
        typeof conn?.createParticipantNodes === 'function' &&
        typeof conn?.getUSyncDevices === 'function' &&
        typeof conn?.assertSessions === 'function'

    if (!canBuildRawStanza) {
        return conn.relayMessage(jid, messageContent, {
            additionalAttributes: { type: 'media', ...(relayOpts.additionalAttributes || {}) },
            ...relayOpts,
        })
    }

    const { authState, signalRepository } = conn
    const meId = authState.creds.me.id
    const meLid = authState.creds.me?.lid
    const msgId = relayOpts.messageId || generateMessageIDV2(meId)
    const isGroup = isJidGroup(jid)
    const isLid = isLidUser(jid)
    const extraAttrs = { mediatype: 'chat_theme' }

    const runInTx = typeof authState.keys.transaction === 'function'
        ? (fn) => authState.keys.transaction(fn, meId)
        : (fn) => fn()

    await runInTx(async () => {
        const binaryNodeContent = []
        let shouldIncludeDeviceIdentity = false
        const additionalAttributes = {
            type: 'media',
            ...(relayOpts.additionalAttributes || {}),
        }

        if (isGroup) {
            let groupData = relayOpts.useCachedGroupMetadata !== false
                ? global.groupMetadataCache?.get?.(jid)
                : undefined
            if (!groupData || !Array.isArray(groupData.participants) || !groupData.participants.length) {
                groupData = typeof conn.groupMetadata === 'function' ? await conn.groupMetadata(jid) : groupData
            }
            const participantsList = Array.isArray(groupData?.participants)
                ? groupData.participants.map((p) => (typeof p === 'string' ? p : p.id)).filter(Boolean)
                : []

            const senderKeyMemRes = await authState.keys.get('sender-key-memory', [jid]).catch(() => ({}))
            const senderKeyMap = { ...(senderKeyMemRes?.[jid] || {}) }

            if (groupData?.ephemeralDuration && groupData.ephemeralDuration > 0) {
                additionalAttributes.expiration = groupData.ephemeralDuration.toString()
            }

            const devices = await conn.getUSyncDevices(participantsList, true, false)
            const groupAddressingMode = groupData?.addressingMode || 'lid'
            additionalAttributes.addressing_mode = groupAddressingMode

            const groupSenderIdentity = groupAddressingMode === 'lid' && meLid ? meLid : meId
            const encodedBytes = encodeWAMessage(messageContent)
            const { ciphertext, senderKeyDistributionMessage } = await signalRepository.encryptGroupMessage({
                group: jid,
                data: encodedBytes,
                meId: groupSenderIdentity,
            })

            const senderKeyRecipients = []
            for (const device of devices) {
                const deviceJid = device.jid
                if (!senderKeyMap[deviceJid] &&
                    !isHostedLidUser(deviceJid) &&
                    !isHostedPnUser(deviceJid) &&
                    device.device !== 99) {
                    senderKeyRecipients.push(deviceJid)
                    senderKeyMap[deviceJid] = true
                }
            }

            if (senderKeyRecipients.length) {
                await conn.assertSessions(senderKeyRecipients, false)
                const senderKeyMsg = {
                    senderKeyDistributionMessage: {
                        axolotlSenderKeyDistributionMessage: senderKeyDistributionMessage,
                        groupId: jid,
                    },
                }
                const skdmRes = await conn.createParticipantNodes(senderKeyRecipients, senderKeyMsg, extraAttrs)
                shouldIncludeDeviceIdentity = shouldIncludeDeviceIdentity || Boolean(skdmRes.shouldIncludeDeviceIdentity)
                if (skdmRes.nodes?.length) {
                    binaryNodeContent.push({ tag: 'participants', attrs: {}, content: skdmRes.nodes })
                }
            }

            binaryNodeContent.push({
                tag: 'enc',
                attrs: { v: '2', type: 'skmsg', mediatype: 'chat_theme' },
                content: ciphertext,
            })

            await authState.keys.set({ 'sender-key-memory': { [jid]: senderKeyMap } }).catch(() => {})
        } else {
            const decodedTarget = jidDecode(jid) || {}
            const ownId = isLid && meLid ? meLid : meId
            const decodedOwn = jidDecode(ownId) || {}
            const senderIdentity = decodedOwn.user
                ? jidEncode(decodedOwn.user, isLid && meLid ? 'lid' : 's.whatsapp.net', undefined)
                : ownId

            const devices = await conn.getUSyncDevices([senderIdentity, jid], true, false)
            const mePnUser = jidDecode(meId)?.user
            const meLidUser = meLid ? jidDecode(meLid)?.user : null
            const meRecipients = []
            const otherRecipients = []

            for (const { user, jid: deviceJid } of devices) {
                if (deviceJid === meId || (meLid && deviceJid === meLid)) continue
                const isMe = user === mePnUser || (meLidUser && user === meLidUser)
                if (isMe) meRecipients.push(deviceJid)
                else otherRecipients.push(deviceJid)
            }

            const allRecipients = [...meRecipients, ...otherRecipients]
            if (!allRecipients.length && decodedTarget.user) {
                otherRecipients.push(jidEncode(decodedTarget.user, isLid ? 'lid' : 's.whatsapp.net', 0))
            }

            const finalRecipients = [...meRecipients, ...otherRecipients]
            await conn.assertSessions(finalRecipients, false)

            const meMsg = {
                deviceSentMessage: {
                    destinationJid: jid,
                    message: messageContent,
                },
                messageContextInfo: messageContent.messageContextInfo,
            }

            const [meNodesRes, otherNodesRes] = await Promise.all([
                conn.createParticipantNodes(meRecipients, meMsg, extraAttrs),
                conn.createParticipantNodes(otherRecipients, messageContent, extraAttrs, meMsg),
            ])
            shouldIncludeDeviceIdentity = Boolean(meNodesRes.shouldIncludeDeviceIdentity || otherNodesRes.shouldIncludeDeviceIdentity)
            const allNodes = [...(meNodesRes.nodes || []), ...(otherNodesRes.nodes || [])]
            if (allNodes.length) {
                binaryNodeContent.push({ tag: 'participants', attrs: {}, content: allNodes })
            }
            if (finalRecipients.length) {
                additionalAttributes.phash = generateParticipantHashV2(finalRecipients)
            }
        }

        if (shouldIncludeDeviceIdentity && authState.creds?.account) {
            binaryNodeContent.push({
                tag: 'device-identity',
                attrs: {},
                content: encodeSignedDeviceIdentity(authState.creds.account, true),
            })
        }

        try {
            const unpaddedBytes = proto.Message.encode(messageContent).finish()
            const reportingNode = await getMessageReportingToken(unpaddedBytes, messageContent, {
                id: msgId,
                fromMe: true,
                remoteJid: jid,
            })
            if (reportingNode) {
                binaryNodeContent.push(reportingNode)
            }
        } catch {
            // Token de reporte opcional
        }

        if (Array.isArray(relayOpts.additionalNodes) && relayOpts.additionalNodes.length) {
            binaryNodeContent.push(...relayOpts.additionalNodes)
        }

        const stanza = {
            tag: 'message',
            attrs: {
                id: msgId,
                to: jid,
                ...additionalAttributes,
                type: 'media',
            },
            content: binaryNodeContent,
        }

        await conn.sendNode(stanza)

        if (conn.messageRetryManager?.addRecentMessage) {
            conn.messageRetryManager.addRecentMessage(jid, msgId, messageContent)
        }
    })

    return msgId
}

/**
 * Construye y envía `ProtocolMessage.Type.CHAT_THEME_SETTING` (34) a un chat o grupo.
 *
 * Compatible con:
 *   await conn.setTheme(jid, { color: 'Red@Minimal', background: buffer, dimLevel: 0 })
 *   await conn.setTheme(jid, 'Emerald@Minimal')
 *   await conn.setTheme(jid, { clear: true })
 *
 * @param {object} conn
 * @param {string} jid
 * @param {object|string|null} [options={}]
 */
export async function setChatTheme(conn, jid, options = {}) {
    if (!conn || (typeof conn.sendNode !== 'function' && typeof conn.relayMessage !== 'function')) {
        throw new Error('Socket inválido: falta sendNode/relayMessage.')
    }
    if (!jid) {
        throw new Error('Se requiere el JID del chat o grupo destino.')
    }

    patchBaileysForChatTheme(proto)

    const opts = options === null
        ? { clear: true }
        : typeof options === 'string'
            ? { color: options }
            : { ...options }

    const chatThemeSetting = {
        settingTimestampMs: opts.settingTimestampMs || Date.now(),
    }

    if (opts.clear || opts.clearTheme) {
        chatThemeSetting.clearTheme = true
    } else {
        const colorSchemeId = resolveColorSchemeId(opts.color ?? opts.colorSchemeId ?? opts.theme)
        if (colorSchemeId) {
            chatThemeSetting.colorSchemeId = colorSchemeId
        }

        if (opts.background != null) {
            chatThemeSetting.customImage = await uploadCustomWallpaper(
                conn,
                opts.background,
                opts.dimLevel ?? 0
            )
        } else if (opts.customImage != null) {
            chatThemeSetting.customImage = await uploadCustomWallpaper(
                conn,
                opts.customImage,
                opts.dimLevel ?? opts.customImage.dimLevel ?? 0
            )
        } else if (opts.solidColor != null) {
            if (typeof opts.solidColor === 'string' || typeof opts.solidColor === 'number') {
                const argb = parseArgbColor(opts.solidColor)
                chatThemeSetting.solidColor = {
                    backgroundLightArgb: argb,
                    backgroundDarkArgb: argb,
                    isDoodleEnabled: opts.isDoodleEnabled === true,
                }
            } else {
                const sc = opts.solidColor
                const light = parseArgbColor(sc.lightArgb ?? sc.backgroundLightArgb)
                const dark = parseArgbColor(sc.darkArgb ?? sc.backgroundDarkArgb) ?? light
                chatThemeSetting.solidColor = {
                    backgroundLightArgb: light,
                    backgroundDarkArgb: dark,
                    isDoodleEnabled: sc.isDoodleEnabled === true,
                    ...(sc.doodleLightArgb != null ? { doodleLightArgb: parseArgbColor(sc.doodleLightArgb) } : {}),
                    ...(sc.doodleDarkArgb != null ? { doodleDarkArgb: parseArgbColor(sc.doodleDarkArgb) } : {}),
                }
            }
        } else if (opts.stockImage != null) {
            const si = typeof opts.stockImage === 'string'
                ? { stockImageId: opts.stockImage }
                : opts.stockImage
            chatThemeSetting.stockImage = {
                stockImageId: String(si.stockImageId ?? si.id),
                dimLevel: normalizeDimLevel(si.dimLevel ?? opts.dimLevel ?? 0),
            }
        } else if (opts.animatedWallpaper != null) {
            const aw = typeof opts.animatedWallpaper === 'string'
                ? { animatedWallpaperId: opts.animatedWallpaper }
                : opts.animatedWallpaper
            chatThemeSetting.animatedWallpaper = {
                animatedWallpaperId: String(aw.animatedWallpaperId ?? aw.id),
                dimLevel: normalizeDimLevel(aw.dimLevel ?? opts.dimLevel ?? 0),
            }
        } else if (opts.defaultWallpaper) {
            chatThemeSetting.defaultWallpaper = typeof opts.defaultWallpaper === 'object'
                ? opts.defaultWallpaper
                : {}
        }

        if (!chatThemeSetting.colorSchemeId &&
            !chatThemeSetting.customImage &&
            !chatThemeSetting.solidColor &&
            !chatThemeSetting.stockImage &&
            !chatThemeSetting.animatedWallpaper &&
            !chatThemeSetting.defaultWallpaper) {
            throw new Error('Debes indicar al menos color, background, solidColor, stockImage, animatedWallpaper o clear: true.')
        }
    }

    const messageContent = {
        protocolMessage: {
            type: CHAT_THEME_PROTOCOL_TYPE,
            chatThemeSetting,
        },
        messageContextInfo: {
            messageSecret: randomBytes(32),
        },
    }

    const messageId = await sendChatThemeStanza(conn, jid, messageContent, opts.relayOpts || {})
    return {
        messageId,
        chatThemeSetting,
    }
}
