import fs from 'fs'
import path from 'path'
import net from 'net'
import dns from 'dns/promises'
import { execFile, spawn } from 'node:child_process'
import { promisify } from 'node:util'
import { createRequire } from 'node:module'
import { PassThrough, Readable } from 'node:stream'
import { probeMediaInfo } from './audio-sticker-webp.js'

const execFileAsync = promisify(execFile)
const require = createRequire(import.meta.url)

const VOIP_SAMPLE_RATE = 16_000
const VOIP_FRAME_SAMPLES = 960 // 60 ms @ 16 kHz
const MAX_DEBUG_EVENTS = 25
const DEFAULT_CALL_SETUP_TIMEOUT_MS = 35_000
const DEFAULT_OUTGOING_SETUP_TIMEOUT_MS = 45_000
const DEFAULT_MAX_DOWNLOAD_BYTES = 25 * 1024 * 1024
const DEFAULT_STREAM_MAX_MS = 10 * 60_000
const DEFAULT_VIDEO_FPS = 24
const ALLOWED_VIDEO_FPS = [15, 18, 20, 24, 25, 30]
const DEFAULT_VIDEO_BITRATE = 900_000
const HIGH_FPS_VIDEO_BITRATE = 1_100_000

/**
 * Normaliza los FPS solicitados a un divisor limpio de 90 kHz soportado por WhatsApp VoIP (default 24 fps).
 */
export function resolveVoipFps(requestedFps = DEFAULT_VIDEO_FPS) {
    if (requestedFps === null || requestedFps === undefined || requestedFps === '') {
        return DEFAULT_VIDEO_FPS
    }
    const n = Number(requestedFps)
    if (!Number.isFinite(n) || n <= 0) return DEFAULT_VIDEO_FPS
    let best = ALLOWED_VIDEO_FPS[0]
    let bestDiff = Math.abs(n - best)
    for (const candidate of ALLOWED_VIDEO_FPS) {
        const diff = Math.abs(n - candidate)
        if (diff < bestDiff) {
            best = candidate
            bestDiff = diff
        }
    }
    return best
}

const globalVoipState = (globalThis.__ikaiOwnerVoipState ||= {
    enabled: false,
    notifyJid: null,
    socket: null,
    manager: null,
    activeMeta: null,
    pendingCallLink: null,
    lastSummary: null,
    lastError: null,
    initPromise: null,
    ffmpegChecked: false,
    ffmpegPath: null,
    ffmpegAvailable: false,
    hasLibx264: null
})

/**
 * Normaliza un JID quitando el sufijo de dispositivo (`:XX`), manteniendo el dominio real.
 */
export function stripJidDevice(jid = '') {
    if (!jid || typeof jid !== 'string') return ''
    const trimmed = jid.trim()
    if (!trimmed) return ''
    if (!trimmed.includes('@')) {
        const digits = trimmed.replace(/\D/g, '')
        return digits ? `${digits}@s.whatsapp.net` : ''
    }
    const [userPart, domain] = trimmed.split('@')
    if (!userPart || !domain) return ''
    const cleanUser = userPart.split(':')[0]
    if (domain === 'lid') return `${cleanUser}@lid`
    if (domain === 'g.us' || domain === 'newsletter' || domain === 'broadcast') return `${cleanUser}@${domain}`
    if (domain === 's.whatsapp.net' || domain === 'c.us' || domain === 'hosted') return `${cleanUser}@s.whatsapp.net`
    return `${cleanUser}@${domain}`
}

/**
 * Preserva o restaura el sufijo `:device` en `authState.creds.me.lid` usando el dispositivo
 * de `creds.me.id`. En Baileys `sock.user` apunta al mismo objeto que `creds.me`; si alguna
 * rutina limpia `sock.user.lid`, `baileys-voip` (`ownLid`) queda con device 0 y falla el match
 * de participante local en Call Links y llamadas grupales (`group_device_is_local`).
 */
export function ensureSocketDeviceLid(sock) {
    const me = sock?.authState?.creds?.me || sock?.user
    if (!me || typeof me !== 'object') return ''
    const rawPn = String(me.id || sock?.user?.id || '').trim()
    const rawLid = String(me.lid || sock?.user?.lid || sock?._sessionLid || '').trim()
    if (!rawLid) return ''
    const lidUser = rawLid.split('@')[0].split(':')[0].replace(/\D/g, '')
    if (!lidUser) return rawLid
    const existingLidDevice = rawLid.match(/:(\d+)@lid$/i)?.[1]
    const pnDevice = rawPn.match(/:(\d+)@/)?.[1]
    if ((!existingLidDevice || existingLidDevice === '0') && pnDevice && pnDevice !== '0') {
        const restored = `${lidUser}:${pnDevice}@lid`
        me.lid = restored
        if (sock?.authState?.creds?.me && sock.authState.creds.me !== me) {
            sock.authState.creds.me.lid = restored
        }
        if (sock?.user && sock.user !== me) {
            sock.user.lid = restored
        }
        return restored
    }
    return me.lid || rawLid
}

/**
 * Comprueba si `candidateJid` coincide con alguno de los JID propios del socket del bot.
 */
export function isBotSelfJid(sock, candidateJid) {
    const clean = stripJidDevice(candidateJid)
    if (!clean) return false
    const botIds = [
        sock?.user?.id,
        sock?.user?.lid,
        sock?._sessionLid,
        sock?.authState?.creds?.me?.id,
        sock?.authState?.creds?.me?.lid
    ]
        .map(stripJidDevice)
        .filter(Boolean)
    return botIds.includes(clean)
}

export function buildJidAliasSets(initialJids = []) {
    const sets = { pns: new Set(), lids: new Set(), all: new Set() }
    addJidsToSets(sets, initialJids)
    return sets
}

export function addJidsToSets(sets, jids) {
    const list = Array.isArray(jids) ? jids : [jids]
    for (const raw of list) {
        const normalized = stripJidDevice(raw)
        if (!normalized) continue
        sets.all.add(normalized)
        if (normalized.endsWith('@lid')) sets.lids.add(normalized)
        else sets.pns.add(normalized)
    }
    return sets
}

/**
 * Extrae todos los PN y LID configurados para el Owner en `global.owner`.
 */
export function getConfiguredOwnerIds() {
    const sets = buildJidAliasSets()
    const rawList = Array.isArray(global.owner) ? global.owner : []
    for (const entry of rawList) {
        const raw = Array.isArray(entry) ? entry[0] : entry
        if (!raw || typeof raw !== 'string') continue
        addJidsToSets(sets, raw)
    }
    return sets
}

/**
 * Comprueba si el socket pertenece al Bot Principal y no a un Sub-Bot.
 */
export function isMainBotSocket(sock) {
    if (!sock) return false
    if (sock._isSubBot === true || sock.isSubBot === true) return false
    if (global.conn && sock !== global.conn) return false
    return true
}

/**
 * Comprueba si alguno de los JID candidatos coincide (directo o vía LID/PN) con `allowedSets`.
 */
export async function matchesAnyJidInSets(sock, candidateJids, allowedSets) {
    if (!allowedSets?.all?.size) return false
    const list = (Array.isArray(candidateJids) ? candidateJids : [candidateJids])
        .map(stripJidDevice)
        .filter(Boolean)

    if (!list.length) return false

    const { pns, lids, all } = allowedSets
    for (const jid of list) {
        if (all.has(jid)) return true
    }

    const lidMapping = sock?.signalRepository?.lidMapping
    const lidmapDb = global.db?.data?.lidmap
    for (const jid of list) {
        if (jid.endsWith('@lid')) {
            const dbMapped = stripJidDevice(lidmapDb?.[jid] || lidmapDb?.[jid.split('@')[0]])
            if (dbMapped && all.has(dbMapped)) return true
            if (lidMapping?.getPNForLID) {
                try {
                    const mappedPn = stripJidDevice(await lidMapping.getPNForLID(jid))
                    if (mappedPn && (pns.has(mappedPn) || all.has(mappedPn))) return true
                } catch {}
            }
        } else if (jid.endsWith('@s.whatsapp.net')) {
            if (lidMapping?.getLIDForPN) {
                try {
                    const mappedLid = stripJidDevice(await lidMapping.getLIDForPN(jid))
                    if (mappedLid && (lids.has(mappedLid) || all.has(mappedLid))) return true
                } catch {}
            }
        }
        if (typeof sock?.areJidsSame === 'function') {
            for (const allowedJid of all) {
                try {
                    if (await sock.areJidsSame(jid, allowedJid)) return true
                } catch {}
            }
        }
    }

    return false
}

/**
 * Verifica si alguno de los JID candidatos corresponde al Owner configurado (PN o LID).
 */
export async function isOwnerJid(sock, candidateJids) {
    return await matchesAnyJidInSets(sock, candidateJids, getConfiguredOwnerIds())
}

/**
 * Resuelve alias PN/LID y deduplica invitados seleccionados desde menciones, cita o números.
 */
export async function resolveGuestSelection(sock, guestJids = [], { groupParticipants = [], excludeOwner = false } = {}) {
    const list = Array.isArray(guestJids) ? guestJids : [guestJids]
    const participantRows = Array.isArray(groupParticipants) ? groupParticipants : []
    const lidMapping = sock?.signalRepository?.lidMapping
    const lidmapDb = global.db?.data?.lidmap

    const participantIndex = new Map()
    for (const p of participantRows) {
        if (!p || typeof p !== 'object') continue
        const pIds = [p.id, p.jid, p.lid, p.phoneNumber].map(stripJidDevice).filter(Boolean)
        for (const k of pIds) participantIndex.set(k, pIds)
    }

    const guestSets = buildJidAliasSets()
    const canonicalJids = []
    const seenAliases = new Set()

    for (const raw of list) {
        const clean = stripJidDevice(raw)
        if (!clean || clean.endsWith('@g.us') || clean.endsWith('@newsletter') || clean.endsWith('@broadcast')) continue
        if (isBotSelfJid(sock, clean)) continue

        const aliases = new Set([clean])
        const rowAliases = participantIndex.get(clean)
        if (rowAliases) {
            for (const a of rowAliases) aliases.add(a)
        }

        for (const a of [...aliases]) {
            if (a.endsWith('@lid')) {
                const dbPn = stripJidDevice(lidmapDb?.[a] || lidmapDb?.[a.split('@')[0]])
                if (dbPn) aliases.add(dbPn)
                if (lidMapping?.getPNForLID) {
                    try {
                        const pn = stripJidDevice(await lidMapping.getPNForLID(a))
                        if (pn) aliases.add(pn)
                    } catch {}
                }
            } else if (a.endsWith('@s.whatsapp.net')) {
                if (lidMapping?.getLIDForPN) {
                    try {
                        const lid = stripJidDevice(await lidMapping.getLIDForPN(a))
                        if (lid) aliases.add(lid)
                    } catch {}
                }
                if (lidmapDb) {
                    for (const [k, v] of Object.entries(lidmapDb)) {
                        if (stripJidDevice(v) === a && k.includes('@lid')) {
                            aliases.add(stripJidDevice(k))
                        }
                    }
                }
            }
        }

        const aliasArr = [...aliases].filter(a => !isBotSelfJid(sock, a))
        if (!aliasArr.length) continue
        if (excludeOwner && await isOwnerJid(sock, aliasArr)) continue
        if (aliasArr.some(a => seenAliases.has(a))) continue

        for (const a of aliasArr) {
            seenAliases.add(a)
            addJidsToSets(guestSets, a)
        }
        const preferred = aliasArr.find(a => a.endsWith('@lid')) || aliasArr[0]
        canonicalJids.push(preferred)
    }

    return { canonicalJids, guestSets }
}

/**
 * Extrae flags (`todos`) y números explícitos de texto libre sin confundir `@<lid>` ni URLs.
 */
export function parseVoipSelectionArgs(rawText = '') {
    const str = String(rawText || '').trim()
    if (!str) {
        return { allowAll: false, phoneJids: [], cleanText: '', wantsVoice: false, wantsVideo: false, wantsFill: false, fillMode: 'auto', fps: null }
    }

    const withoutUrls = str.replace(/https?:\/\/\S+/gi, ' ')
    // Remover @menciones numéricas antes de detectar teléfonos sueltos para no confundir @lid con PN
    let withoutMentions = withoutUrls.replace(/@\d+/g, ' ')
    // Unificar formatos tipo "+51 987 654 321" o "+51 987654321" sin mezclar dos números contiguos
    withoutMentions = withoutMentions
        .replace(/(^|[\s,;])(\+\d{1,3})((?:[\s-]\d{2,4}){2,4})(?=$|[\s,;])/g, (_m, sep, cc, rest) => `${sep}${cc}${rest.replace(/[\s-]+/g, '')}`)
        .replace(/(^|[\s,;])(\+\d{1,3})[\s-](\d{6,12})(?=$|[\s,;])/g, '$1$2$3')
    const fpsMatch = withoutMentions.match(/(?:^|\s)(15|18|20|24|25|30)\s*fps(?=\s|$)/i)
    const fps = fpsMatch ? resolveVoipFps(Number(fpsMatch[1])) : null
    withoutMentions = withoutMentions.replace(/(?:^|\s)(?:15|18|20|24|25|30)\s*fps(?=\s|$)/gi, ' ')

    const allowAll = /(?:^|\s)(?:todos|todas|all|grupo_completo)(?=\s|$)/i.test(withoutMentions)
    const wantsVoice = /(?:^|\s)(?:voz|audio)(?=\s|$)/i.test(withoutMentions)
    const wantsVideo = /(?:^|\s)video(?=\s|$)/i.test(withoutMentions)
    const wantsFill = /(?:^|\s)(?:full|llenar|lleno|fill|pantalla|9:16)(?=\s|$)/i.test(withoutMentions)

    const phoneJids = []
    const leftoverTokens = []
    for (const token of withoutMentions.split(/[\s,;]+/)) {
        const t = token.trim()
        if (!t) continue
        if (/^(?:todos|todas|all|grupo_completo|voz|audio|video|full|llenar|lleno|fill|pantalla|9:16)$/i.test(t)) continue
        const digitsOnly = t.replace(/[^\d+]/g, '')
        const pureDigits = digitsOnly.replace(/\D/g, '')
        if (/^\+?\d{7,15}$/.test(digitsOnly) && pureDigits.length >= 7 && pureDigits.length <= 15 && !/^[a-z]/i.test(t)) {
            phoneJids.push(`${pureDigits}@s.whatsapp.net`)
        } else {
            leftoverTokens.push(t)
        }
    }

    return {
        allowAll,
        phoneJids: [...new Set(phoneJids)],
        cleanText: leftoverTokens.join(' ').trim(),
        wantsVoice,
        wantsVideo,
        wantsFill,
        fillMode: wantsFill ? 'full' : 'auto',
        fps
    }
}

/**
 * Verifica si un evento/oferta de llamada proviene del Owner (1:1).
 */
export async function isOwnerCaller(sock, offer) {
    if (!offer || offer.isGroup) return false
    return await isOwnerJid(sock, [offer.callerPn, offer.caller, offer.from])
}

/**
 * Indica de forma síncrona si el modo VoIP de pruebas está activo sobre `sock`.
 * Utilizado por `AntiCall` para no rechazar en paralelo una llamada que gestionará `CallManager`.
 */
export function isVoipOwnerActive(sock) {
    return Boolean(
        globalVoipState.enabled &&
        globalVoipState.manager &&
        (!sock || globalVoipState.socket === sock)
    )
}

function isExecutableBinary(filePath) {
    try {
        if (!filePath || !fs.existsSync(filePath)) return false
        const st = fs.statSync(filePath)
        return st.isFile() && st.size > 100_000
    } catch {
        return false
    }
}

/**
 * Resuelve el binario `ffmpeg` moderno disponible (`FFMPEG_PATH`, `ffmpeg-static`, sistema en `PATH`
 * y solo como último recurso `@ffmpeg-installer`) sin sobrescribir `FFMPEG_PATH` con binarios antiguos.
 */
export async function resolveFfmpegBinary() {
    if (isExecutableBinary(process.env.FFMPEG_PATH)) {
        globalVoipState.ffmpegPath = process.env.FFMPEG_PATH
        return process.env.FFMPEG_PATH
    }

    const exe = process.platform === 'win32' ? 'ffmpeg.exe' : 'ffmpeg'
    const platformKey = `${process.platform}-${process.arch}`

    // 1. Preferir ffmpeg-static (6.x) si el binario existe completo en disco
    const staticCandidates = [path.join(process.cwd(), 'node_modules', 'ffmpeg-static', exe)]
    try {
        const mod = await import('ffmpeg-static')
        const resolved = typeof mod?.default === 'string' ? mod.default : null
        if (resolved) staticCandidates.unshift(resolved)
    } catch {}

    for (const candidate of staticCandidates) {
        if (isExecutableBinary(candidate)) {
            process.env.FFMPEG_PATH = candidate
            globalVoipState.ffmpegPath = candidate
            return candidate
        }
    }

    // 2. Preferir FFmpeg del sistema (/usr/bin/ffmpeg, /usr/local/bin/ffmpeg o en PATH) antes que 4.x legacy
    const systemCandidates = process.platform === 'win32'
        ? ['ffmpeg']
        : ['/usr/bin/ffmpeg', '/usr/local/bin/ffmpeg', 'ffmpeg']
    for (const sysBin of systemCandidates) {
        if (sysBin !== 'ffmpeg' && !isExecutableBinary(sysBin)) continue
        try {
            await execFileAsync(sysBin, ['-version'], { timeout: 4000 })
            globalVoipState.ffmpegPath = sysBin
            return sysBin
        } catch {}
    }

    // 3. Último recurso: @ffmpeg-installer (ej. 4.1.0); solo se exporta FFMPEG_PATH porque PATH no tiene ffmpeg
    const installerCandidates = [
        path.join(process.cwd(), 'node_modules', '@ffmpeg-installer', platformKey, exe)
    ]
    try {
        const mod = await import('@ffmpeg-installer/ffmpeg')
        const resolved = mod?.path || mod?.default?.path
        if (resolved) installerCandidates.unshift(resolved)
    } catch {}

    for (const candidate of installerCandidates) {
        if (isExecutableBinary(candidate)) {
            process.env.FFMPEG_PATH = candidate
            globalVoipState.ffmpegPath = candidate
            return candidate
        }
    }

    globalVoipState.ffmpegPath = 'ffmpeg'
    return 'ffmpeg'
}

/**
 * Comprueba de forma cacheada si el binario `ffmpeg` encontrado soporta `libx264`.
 */
export async function checkFfmpegCapabilities() {
    const bin = await resolveFfmpegBinary()
    if (globalVoipState.ffmpegChecked && globalVoipState.ffmpegPath === bin) {
        return {
            ffmpegPath: bin,
            hasBinary: Boolean(globalVoipState.ffmpegAvailable),
            hasLibx264: Boolean(globalVoipState.hasLibx264)
        }
    }
    globalVoipState.ffmpegChecked = true
    try {
        const { stdout } = await execFileAsync(bin, ['-hide_banner', '-encoders'], { timeout: 6000 })
        globalVoipState.ffmpegAvailable = true
        globalVoipState.hasLibx264 = /libx264/i.test(stdout)
    } catch {
        globalVoipState.ffmpegAvailable = false
        globalVoipState.hasLibx264 = false
    }
    return {
        ffmpegPath: bin,
        hasBinary: Boolean(globalVoipState.ffmpegAvailable),
        hasLibx264: Boolean(globalVoipState.hasLibx264)
    }
}

/**
 * Verifica si `node-datachannel` carga su binding nativo en el sistema actual.
 */
export async function checkNodeDatachannelReady() {
    try {
        const mod = await import('node-datachannel')
        return Boolean(mod?.PeerConnection || mod?.default?.PeerConnection)
    } catch {
        return false
    }
}

/**
 * Genera un stream PCM `s16le`, mono, 16 kHz con un tono de confirmación suave (no requiere FFmpeg).
 */
export function createTestTonePcmStream({ durationSec = 12 } = {}) {
    const totalSamples = Math.max(VOIP_FRAME_SAMPLES, Math.floor(durationSec * VOIP_SAMPLE_RATE))
    // Acorde suave descendente/ascendente por bloques de 0.35s para verificar latencia y claridad
    const notesHz = [523.25, 659.25, 783.99, 659.25, 523.25, 0]
    const noteSamples = Math.floor(VOIP_SAMPLE_RATE * 0.35)
    let cursor = 0

    return new Readable({
        read() {
            if (cursor >= totalSamples) {
                this.push(null)
                return
            }
            const chunkSamples = Math.min(VOIP_FRAME_SAMPLES, totalSamples - cursor)
            const buf = Buffer.allocUnsafe(chunkSamples * 2)
            for (let i = 0; i < chunkSamples; i++) {
                const idx = cursor + i
                const noteIdx = Math.floor(idx / noteSamples) % notesHz.length
                const freq = notesHz[noteIdx]
                if (!freq) {
                    buf.writeInt16LE(0, i * 2)
                    continue
                }
                const localIdx = idx % noteSamples
                const fadeIn = Math.min(1, localIdx / 320)
                const fadeOut = Math.min(1, (noteSamples - localIdx) / 480)
                const env = Math.min(fadeIn, fadeOut) * 0.28
                const sample = Math.round(Math.sin((2 * Math.PI * freq * idx) / VOIP_SAMPLE_RATE) * 32767 * env)
                buf.writeInt16LE(sample, i * 2)
            }
            cursor += chunkSamples
            this.push(buf)
        }
    })
}

/**
 * Genera frames crudos `yuv420p` animados (barras de color) para probar videollamadas sin filtros lavfi.
 */
export function createTestPatternYuvStream({ width = 320, height = 240, fps = DEFAULT_VIDEO_FPS, durationSec = 12 } = {}) {
    const safeFps = resolveVoipFps(fps)
    const ySize = width * height
    const uvWidth = Math.floor(width / 2)
    const uvHeight = Math.floor(height / 2)
    const uvSize = uvWidth * uvHeight
    const frameBytes = ySize + uvSize * 2
    const totalFrames = Math.max(safeFps, Math.floor(durationSec * safeFps))
    const palette = [
        [235, 128, 128], // Blanco
        [210, 16, 146],  // Amarillo
        [170, 166, 16],  // Cian
        [145, 54, 34],   // Verde
        [106, 202, 222], // Magenta
        [81, 90, 240],   // Rojo
        [41, 240, 110],  // Azul
        [24, 128, 128]   // Gris oscuro
    ]
    let frameIndex = 0

    return new Readable({
        read() {
            if (frameIndex >= totalFrames) {
                this.push(null)
                return
            }
            const frame = Buffer.allocUnsafe(frameBytes)
            const shift = Math.floor((frameIndex * 6) % width)
            const colWidth = Math.max(1, Math.floor(width / palette.length))

            for (let y = 0; y < height; y++) {
                const rowOff = y * width
                for (let x = 0; x < width; x++) {
                    const bar = Math.floor(((x + shift) % width) / colWidth) % palette.length
                    frame[rowOff + x] = palette[bar][0]
                }
            }
            for (let y = 0; y < uvHeight; y++) {
                const uvRowOff = y * uvWidth
                for (let x = 0; x < uvWidth; x++) {
                    const bar = Math.floor((((x * 2) + shift) % width) / colWidth) % palette.length
                    frame[ySize + uvRowOff + x] = palette[bar][1]
                    frame[ySize + uvSize + uvRowOff + x] = palette[bar][2]
                }
            }
            frameIndex++
            this.push(frame)
        }
    })
}

/**
 * Calcula dimensiones pares óptimas respetando la orientación y proporción real del video
 * para evitar franjas negras innecesarias dentro de llamadas VoIP (H.264 Level 3.1).
 */
export function computeVoipVideoGeometry(srcWidth, srcHeight, { sar = 1, fillMode = 'auto', crop = null } = {}) {
    const normalizedMode = fillMode === 'full' ? 'full' : 'auto'
    if (normalizedMode === 'full') {
        return {
            width: 480,
            height: 854,
            orientation: 'vertical',
            orientationLabel: 'Vertical 9:16 (pantalla completa)'
        }
    }

    const rawW = Number(crop?.w || srcWidth || 0)
    const rawH = Number(crop?.h || srcHeight || 0)
    const effSar = Number(sar) > 0 && Number(sar) < 10 ? Number(sar) : 1
    const effW = crop ? rawW : rawW * effSar
    const effH = rawH

    if (!(effW > 0 && effH > 0)) {
        return {
            width: 640,
            height: 360,
            orientation: 'landscape',
            orientationLabel: 'Horizontal'
        }
    }

    const isPortrait = effH > effW * 1.03
    const isSquare = !isPortrait && effW <= effH * 1.03
    const maxW = isPortrait ? 540 : (isSquare ? 540 : 854)
    const maxH = isPortrait ? 854 : (isSquare ? 540 : 480)
    const scale = Math.min(maxW / effW, maxH / effH, 2.0)

    const even = n => Math.max(16, Math.round(n / 2) * 2)
    const capW = maxW - (maxW % 2)
    const capH = maxH - (maxH % 2)

    let targetH = Math.min(capH, even(effH * scale))
    let targetW = even((targetH * effW) / effH)
    if (targetW > capW) {
        targetW = capW
        targetH = Math.min(capH, even((targetW * effH) / effW))
    }
    targetW = Math.min(capW, Math.max(16, targetW))
    targetH = Math.min(capH, Math.max(16, targetH))

    const orientation = targetH > targetW ? 'vertical' : (targetW > targetH ? 'landscape' : 'square')
    const orientationLabel = orientation === 'vertical'
        ? 'Vertical'
        : orientation === 'square'
            ? 'Cuadrado 1:1'
            : 'Horizontal'

    return { width: targetW, height: targetH, orientation, orientationLabel }
}

/**
 * Interpreta la salida de `cropdetect` de FFmpeg aceptando solo bordes negros simétricos reales.
 */
export function parseSymmetricCropDetectOutput(stderrText, srcWidth, srcHeight) {
    if (!stderrText || !(srcWidth > 0 && srcHeight > 0)) return null
    const matches = [...String(stderrText).matchAll(/\bcrop=(\d+):(\d+):(\d+):(\d+)\b/g)]
    if (!matches.length) return null
    const last = matches[matches.length - 1]
    const rawW = Number(last[1])
    const rawH = Number(last[2])
    const rawX = Number(last[3])
    const rawY = Number(last[4])
    if (!(rawW >= 120 && rawH >= 120 && rawW <= srcWidth && rawH <= srcHeight)) return null

    const trimW = srcWidth - rawW
    const trimH = srcHeight - rawH
    const rightGap = srcWidth - rawX - rawW
    const bottomGap = srcHeight - rawY - rawH

    const hValid = trimW >= 24 && Math.abs(rawX - rightGap) <= Math.max(16, srcWidth * 0.08)
    const vValid = trimH >= 24 && Math.abs(rawY - bottomGap) <= Math.max(16, srcHeight * 0.08)
    if (!hValid && !vValid) return null
    // Evitar recortes asimétricos si un lado excede el umbral
    if ((trimW >= 24 && !hValid) || (trimH >= 24 && !vValid)) return null

    const w = hValid ? Math.max(120, rawW - (rawW % 2)) : (srcWidth - (srcWidth % 2))
    const h = vValid ? Math.max(120, rawH - (rawH % 2)) : (srcHeight - (srcHeight % 2))
    const x = hValid ? rawX : 0
    const y = vValid ? rawY : 0

    if ((w * h) / (srcWidth * srcHeight) < 0.30) return null
    return { w, h, x, y }
}

async function detectBakedVideoCrop(ffmpegBin, filePath, { width, height, durationSec = 0 } = {}, execFn = execFileAsync) {
    if (!ffmpegBin || !filePath || !(width > 0 && height > 0)) return null
    const seekSec = durationSec > 2.5
        ? Math.min(durationSec * 0.35, 3).toFixed(2)
        : (durationSec > 0.9 ? (durationSec * 0.2).toFixed(2) : '0')
    try {
        const res = await execFn(ffmpegBin, [
            '-hide_banner',
            '-ss', String(seekSec),
            '-i', filePath,
            '-frames:v', '6',
            '-vf', 'cropdetect=24:2:0',
            '-f', 'null',
            '-'
        ], { timeout: 3500, maxBuffer: 2 * 1024 * 1024 }).catch(err => err)
        const stderr = `${res?.stdout || ''}\n${res?.stderr || ''}`
        return parseSymmetricCropDetectOutput(stderr, width, height)
    } catch {
        return null
    }
}

/**
 * Sondea resolución, rotación real, bordes negros incrustados y pista de audio de un video VoIP.
 */
export async function resolveVoipVideoPlan(videoInput, { fillMode = 'auto', fps = DEFAULT_VIDEO_FPS, probeFn = probeMediaInfo, cropFn = detectBakedVideoCrop } = {}) {
    if (!videoInput) return null
    const effectiveFps = resolveVoipFps(fps)
    const ffmpegBin = await resolveFfmpegBinary()
    let meta = { width: 0, height: 0, sar: 1, durationSec: 0, hasAudio: null }
    try {
        if (fs.existsSync(videoInput)) {
            const probed = await probeFn(ffmpegBin, videoInput)
            if (probed && typeof probed === 'object') meta = probed
        }
    } catch {}

    let crop = null
    if (meta.width > 0 && meta.height > 0 && fs.existsSync(videoInput)) {
        crop = await cropFn(ffmpegBin, videoInput, meta).catch(() => null)
    }

    const geometry = computeVoipVideoGeometry(meta.width, meta.height, {
        sar: meta.sar,
        fillMode,
        crop
    })

    const needsCustomRaw = Boolean(crop || fillMode === 'full')
    const bitrate = effectiveFps >= 24 ? HIGH_FPS_VIDEO_BITRATE : DEFAULT_VIDEO_BITRATE
    return {
        ffmpegBin,
        sourceWidth: Number(meta.width || 0),
        sourceHeight: Number(meta.height || 0),
        hasAudio: meta.hasAudio !== false,
        crop,
        fillMode: fillMode === 'full' ? 'full' : 'auto',
        width: geometry.width,
        height: geometry.height,
        fps: effectiveFps,
        bitrate,
        orientation: geometry.orientation,
        orientationLabel: geometry.orientationLabel,
        needsCustomRaw
    }
}

function createCroppedVoipRawStream(ffmpegBin, filePath, { width, height, fps = DEFAULT_VIDEO_FPS, loop = false, crop = null, fillMode = 'auto' } = {}) {
    const filters = []
    if (crop?.w && crop?.h) {
        filters.push(`crop=${crop.w}:${crop.h}:${crop.x || 0}:${crop.y || 0}`)
    }
    if (fillMode === 'full') {
        filters.push(`scale=${width}:${height}:force_original_aspect_ratio=increase`, `crop=${width}:${height}`)
    } else {
        filters.push(`scale=${width}:${height}:force_original_aspect_ratio=decrease`, `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2`)
    }
    filters.push(`fps=${fps}`, 'format=yuv420p')

    const ff = spawn(ffmpegBin || 'ffmpeg', [
        '-hide_banner',
        '-loglevel', 'error',
        ...(loop ? ['-stream_loop', '-1'] : []),
        '-i', filePath,
        '-an',
        '-vf', filters.join(','),
        '-f', 'rawvideo',
        '-pix_fmt', 'yuv420p',
        'pipe:1'
    ], { stdio: ['ignore', 'pipe', 'pipe'] })

    const output = new PassThrough()
    ff.stdout.pipe(output, { end: false })
    ff.once('error', err => output.destroy(err))
    ff.once('close', (code, signal) => {
        if (code === 0) output.end()
        else if (!output.destroyed) output.destroy(new Error(`FFmpeg video pipeline exited with ${code ?? signal}`))
    })
    output.once('close', () => {
        if (ff.exitCode === null) {
            try { ff.kill('SIGKILL') } catch {}
        }
    })
    return output
}

async function loadVoipDeps(injectedDeps) {
    if (injectedDeps) return injectedDeps
    await resolveFfmpegBinary()
    const mod = await import('baileys-voip')
    return mod
}

function formatEndReason(endReason) {
    if (!endReason) return 'desconocido'
    if (endReason.by === 'local') return 'colgado por el bot (local)'
    if (endReason.by === 'peer') return `colgado por tu teléfono (${endReason.reason || 'normal'})`
    if (endReason.by === 'media') return `error de medios (${endReason.reason}${endReason.detail ? `: ${endReason.detail}` : ''})`
    if (endReason.by === 'connection') return 'socket WhatsApp desconectado'
    return JSON.stringify(endReason)
}

function buildCallSummaryText(summary) {
    const dirLabel = summary.direction === 'incoming'
        ? 'Entrante (tú → bot)'
        : summary.isGroupCall
            ? `Saliente grupal (${summary.allowAllGuests ? 'grupo completo' : `${(summary.invitedCount || 0) + 1} participantes`})`
            : 'Saliente (bot → tú)'
    const lines = [
        `📞 *Reporte de prueba VoIP*`,
        `• Dirección: ${dirLabel}`,
        `• Tipo: ${summary.isVideo ? 'Video' : 'Voz'}`,
        `• Call ID: \`${summary.id}\``,
        `• Estado alcanzado: *${summary.reachedActive ? 'Conectada (Active)' : summary.lastStatus}*`,
        `• Duración activa: ${summary.activeDurationSec}s (total ${summary.totalDurationSec}s)`,
        `• Motivo de cierre: ${summary.endReasonText}`
    ]

    if (summary.stats) {
        lines.push(
            `• RTP recibidos: ${summary.stats.rtpReceived} | Audio decod.: ${summary.stats.audioFramesDecoded} | RX bytes: ${summary.rxAudioBytes}`
        )
        if (summary.isVideo) {
            lines.push(
                `• Video RTP: ${summary.stats.videoRtpReceived} | Units RX: ${summary.stats.videoAccessUnitsCompleted} | TX drops: ${summary.stats.videoFramesDropped}`
            )
        }
        if (summary.stats.srtpUnprotectFailed > 0) {
            lines.push(`• SRTP fallidos: ${summary.stats.srtpUnprotectFailed}`)
        }
    }

    if (summary.error) {
        lines.push(`• Error: ${summary.error}`)
    }

    if (summary.debugEvents?.length) {
        const preview = summary.debugEvents.slice(-8).map(e => e.type).join(' → ')
        lines.push(`• Eventos del motor: ${preview}`)
    }

    return lines.join('\n')
}

async function safeSendText(sock, jid, text) {
    if (!sock || !jid) return
    try {
        await sock.sendMessage(jid, { text })
    } catch (e) {
        console.error('[VoIP/Owner] No se pudo enviar notificación:', e?.message || e)
    }
}

function isPrivateIpAddress(ip) {
    if (!ip) return true
    const clean = ip.replace(/^\[|\]$/g, '').toLowerCase()
    if (clean === '::1' || clean === '::' || clean.startsWith('fc') || clean.startsWith('fd') || clean.startsWith('fe80:')) {
        return true
    }
    const v4Mapped = clean.startsWith('::ffff:') ? clean.slice(7) : clean
    if (!net.isIPv4(v4Mapped)) return !net.isIPv6(clean)
    const parts = v4Mapped.split('.').map(Number)
    const [a, b] = parts
    if (a === 10 || a === 127 || a === 0) return true
    if (a === 169 && b === 254) return true
    if (a === 172 && b >= 16 && b <= 31) return true
    if (a === 192 && b === 168) return true
    if (a === 100 && b >= 64 && b <= 127) return true
    return false
}

/**
 * Valida que una URL sea pública HTTP/HTTPS (sin apuntar a localhost ni redes privadas).
 */
export async function assertSafePublicMediaUrl(rawUrl, { dnsLookup = dns.lookup } = {}) {
    let parsed
    try {
        parsed = new URL(String(rawUrl || '').trim())
    } catch {
        throw new Error('URL inválida.')
    }
    if (!['https:', 'http:'].includes(parsed.protocol)) {
        throw new Error('Solo se permiten URLs http:// o https://.')
    }
    const hostname = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase()
    if (!hostname || hostname === 'localhost' || hostname.endsWith('.local') || hostname.endsWith('.internal')) {
        throw new Error('Hostname bloqueado por seguridad.')
    }
    if (net.isIP(hostname)) {
        if (isPrivateIpAddress(hostname)) throw new Error('IP privada/local bloqueada por seguridad.')
        return parsed.toString()
    }
    const resolved = await dnsLookup(hostname, { all: true })
    if (!Array.isArray(resolved) || resolved.length === 0) {
        throw new Error('No se pudo resolver el host del enlace.')
    }
    for (const addr of resolved) {
        if (isPrivateIpAddress(addr.address)) {
            throw new Error('El host resuelve a una IP privada/local bloqueada.')
        }
    }
    return parsed.toString()
}

/**
 * Descarga un archivo multimedia desde una URL pública validando redirecciones y límite de peso.
 */
export async function downloadVoipMediaFromUrl(rawUrl, {
    tmpDir,
    maxBytes = DEFAULT_MAX_DOWNLOAD_BYTES,
    defaultExt = 'mp4',
    fetchFn = fetch,
    dnsLookup = dns.lookup
} = {}) {
    let currentUrl = await assertSafePublicMediaUrl(rawUrl, { dnsLookup })
    let response = null

    for (let hop = 0; hop < 4; hop++) {
        response = await fetchFn(currentUrl, {
            method: 'GET',
            redirect: 'manual',
            signal: AbortSignal.timeout(45_000),
            headers: { 'User-Agent': 'IkaiBot-VoIP/1.0' }
        })
        if (response.status >= 300 && response.status < 400) {
            const loc = response.headers.get('location')
            if (!loc) throw new Error('Redirección HTTP sin destino.')
            const nextUrl = new URL(loc, currentUrl).toString()
            currentUrl = await assertSafePublicMediaUrl(nextUrl, { dnsLookup })
            continue
        }
        break
    }

    if (!response || !response.ok) {
        throw new Error(`No se pudo descargar el enlace (HTTP ${response?.status || 'sin respuesta'}).`)
    }

    const contentLength = Number(response.headers.get('content-length') || 0)
    if (contentLength > maxBytes) {
        throw new Error(`El archivo remoto supera el límite de ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`)
    }

    const contentType = String(response.headers.get('content-type') || '').toLowerCase()
    if (contentType.includes('text/html') || contentType.includes('application/json')) {
        throw new Error('El enlace devolvió una página/JSON en lugar de un archivo multimedia directo.')
    }

    const chunks = []
    let received = 0
    if (response.body && typeof response.body[Symbol.asyncIterator] === 'function') {
        for await (const chunk of response.body) {
            const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
            received += buf.length
            if (received > maxBytes) {
                throw new Error(`El archivo supera el límite de ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`)
            }
            chunks.push(buf)
        }
    } else {
        const ab = await response.arrayBuffer()
        received = ab.byteLength
        if (received > maxBytes) {
            throw new Error(`El archivo supera el límite de ${(maxBytes / (1024 * 1024)).toFixed(0)} MB.`)
        }
        chunks.push(Buffer.from(ab))
    }

    if (received === 0) {
        throw new Error('El enlace devolvió un archivo vacío.')
    }

    const mimeExt = contentType.includes('webm')
        ? 'webm'
        : contentType.includes('quicktime')
            ? 'mov'
            : contentType.includes('mpeg')
                ? 'mp3'
                : contentType.includes('ogg')
                    ? 'ogg'
                    : defaultExt
    const targetDir = tmpDir || path.join(process.cwd(), 'tmp')
    await fs.promises.mkdir(targetDir, { recursive: true })
    const filePath = path.join(targetDir, `voip_url_${Date.now()}_${Math.random().toString(36).slice(2, 7)}.${mimeExt}`)
    await fs.promises.writeFile(filePath, Buffer.concat(chunks))
    return { filePath, bytes: received, contentType, url: currentUrl }
}

function cleanupTempFiles(paths = []) {
    for (const p of paths) {
        if (!p) continue
        try {
            if (fs.existsSync(p)) fs.unlinkSync(p)
        } catch {}
    }
}

function createGuestAccessControl({ guestSets = null, canonicalJids = [], allowAllGuests = false } = {}) {
    return {
        allowAllGuests: Boolean(allowAllGuests),
        guestSets: guestSets || buildJidAliasSets(),
        canonicalJids: [...new Set((canonicalJids || []).map(stripJidDevice).filter(Boolean))],
        pendingAutoInvite: new Set((canonicalJids || []).map(stripJidDevice).filter(Boolean)),
        inviteInFlight: false
    }
}

async function isGuestCandidateConnectedInCall(sock, call, targetJid) {
    const participants = Array.isArray(call?.participants) ? call.participants : []
    if (!participants.length) return false
    const targetSets = buildJidAliasSets([targetJid])
    for (const p of participants) {
        if (!p || (p.state && p.state !== 'connected')) continue
        const candidates = [p.jid, p.pn].filter(Boolean)
        if (candidates.length && await matchesAnyJidInSets(sock, candidates, targetSets)) {
            return true
        }
    }
    return false
}

async function flushAutoInvitesForCall(sock, call, guestAccess) {
    if (!call || !guestAccess?.pendingAutoInvite?.size || guestAccess.inviteInFlight) return
    if (typeof call.invite !== 'function' || call.status !== 'active') return
    guestAccess.inviteInFlight = true
    try {
        const pending = [...guestAccess.pendingAutoInvite]
        for (const jid of pending) {
            guestAccess.pendingAutoInvite.delete(jid)
            if (call.status === 'ended' || isBotSelfJid(sock, jid)) continue
            if (await isGuestCandidateConnectedInCall(sock, call, jid)) continue
            try {
                await call.invite(jid)
                console.log(`[VoIP/Owner] [${call.id}] Invitación enviada a ${jid}`)
            } catch (err) {
                const msg = err?.message || String(err)
                if (!/already belongs/i.test(msg)) {
                    console.warn(`[VoIP/Owner] [${call.id}] No se pudo timbrar a ${jid}: ${msg}`)
                }
            }
        }
    } finally {
        guestAccess.inviteInFlight = false
    }
}

function attachWaitingRoomGuard(sock, call, guestAccess) {
    if (!call || typeof call.on !== 'function') return
    call.on('waitingRoom', async room => {
        if (!room?.isAdmin || !Array.isArray(room.users)) return
        for (const waitingUser of room.users) {
            const jid = waitingUser?.jid
            if (!jid) continue
            const candidates = [waitingUser.jid, waitingUser.pn].filter(Boolean)
            try {
                const allowed =
                    await isOwnerJid(sock, candidates) ||
                    Boolean(guestAccess?.allowAllGuests) ||
                    await matchesAnyJidInSets(sock, candidates, guestAccess?.guestSets)
                if (allowed) {
                    await call.admit?.(jid)
                } else {
                    await call.deny?.(jid)
                }
            } catch {}
        }
    })
}

function attachMediaAndTelemetry(deps, call, {
    direction,
    isVideo,
    isGroupCall = false,
    linkUrl = null,
    guestAccess = null,
    notifyJid,
    sock,
    audioInput,
    videoInput,
    videoPlan = null,
    fillMode = 'auto',
    fps = DEFAULT_VIDEO_FPS,
    loopMedia = false,
    maxDurationMs = 0,
    tmpPaths = [],
    timeoutMs = DEFAULT_CALL_SETUP_TIMEOUT_MS
}) {
    const effectiveFps = resolveVoipFps(videoPlan?.fps ?? fps)
    const startedAt = Date.now()
    let activeAt = null
    let lastStatus = call.status || 'connecting'
    let reachedActive = lastStatus === deps.CallStatus.Active
    let rxAudioBytes = 0
    let rxVideoBytes = 0
    let endedHandled = false
    let maxDurationTimer = null
    let currentAudioRes = null
    let audioLoopDisabled = false
    const debugEvents = []
    const effectiveGuestAccess = guestAccess || createGuestAccessControl()

    const player = deps.createAudioPlayer()
    player.on('error', err => {
        console.error('[VoIP/Owner] AudioPlayer error:', err?.message || err)
    })

    let videoPlayer = null
    if (isVideo && deps.createVideoPlayer) {
        videoPlayer = deps.createVideoPlayer()
        videoPlayer.on('error', err => {
            console.error('[VoIP/Owner] VideoPlayer error:', err?.message || err)
        })
    }

    const meta = {
        id: call.id,
        call,
        direction,
        isVideo,
        isGroupCall: Boolean(isGroupCall),
        linkUrl,
        guestAccess: effectiveGuestAccess,
        notifyJid,
        startedAt,
        debugEvents,
        get status() {
            return call.status
        }
    }
    globalVoipState.activeMeta = meta

    call.on('debug', event => {
        if (!event) return
        debugEvents.push({ ts: Date.now() - startedAt, type: event.type || String(event) })
        if (debugEvents.length > MAX_DEBUG_EVENTS) debugEvents.shift()
        if (/failed|timedout|stalled|silent/i.test(String(event.type || ''))) {
            console.warn(`[VoIP/Owner] [${call.id}] engine:${event.type}`, event)
        }
    })

    call.on('error', err => {
        console.error(`[VoIP/Owner] [${call.id}] Call error:`, err?.message || err)
    })

    call.on('stateChange', (_from, to) => {
        lastStatus = to?.status || call.status
        if (lastStatus === deps.CallStatus.Active && !activeAt) {
            activeAt = Date.now()
            reachedActive = true
        }
    })

    try {
        const audioRx = call.receiver?.subscribe?.()
        audioRx?.on?.('data', chunk => {
            rxAudioBytes += chunk?.length || 0
        })
        audioRx?.on?.('error', () => {})
        if (isVideo) {
            const videoRx = call.receiver?.video?.()
            videoRx?.on?.('data', chunk => {
                rxVideoBytes += chunk?.length || 0
            })
            videoRx?.on?.('error', () => {})
        }
    } catch {}

    const setupAbort = new AbortController()
    let endedResolve = null
    const earlyEndedPromise = new Promise(resolve => {
        endedResolve = resolve
    })

    if (maxDurationMs > 0) {
        maxDurationTimer = setTimeout(() => {
            if (!endedHandled) {
                console.log(`[VoIP/Owner] [${call.id}] Límite de duración alcanzado (${Math.round(maxDurationMs / 1000)}s); colgando.`)
                void call.hangup().catch(() => {})
            }
        }, maxDurationMs)
        maxDurationTimer.unref?.()
    }

    const playAudioOnce = () => {
        if (endedHandled || call.status !== deps.CallStatus.Active) return
        const res = audioInput && !audioLoopDisabled
            ? deps.createAudioResource(audioInput, { inputType: deps.StreamType.Arbitrary })
            : deps.createAudioResource(createTestTonePcmStream({ durationSec: 12 }), {
                inputType: deps.StreamType.Raw
            })
        currentAudioRes = res
        player.play(res)
    }

    if (loopMedia) {
        player.on('stateChange', (_oldState, newState) => {
            if (endedHandled || newState?.status !== 'idle') return
            if (call.status !== deps.CallStatus.Active) return
            // Si el MP4 no tenía pista de audio o falló rápido, no reintentar FFmpeg en bucle sobre ese archivo
            if (audioInput && !audioLoopDisabled && (currentAudioRes?.error || (currentAudioRes?.playbackDuration || 0) < 400)) {
                audioLoopDisabled = true
                return
            }
            playAudioOnce()
        })
    }

    const finalize = async (err = null) => {
        endedResolve?.('ended')
        if (!setupAbort.signal.aborted) {
            setupAbort.abort(new Error('Call ended before becoming active'))
        }
        if (maxDurationTimer) {
            clearTimeout(maxDurationTimer)
            maxDurationTimer = null
        }
        if (endedHandled) return
        endedHandled = true

        try { player.stop() } catch {}
        try { videoPlayer?.stop?.() } catch {}
        cleanupTempFiles(tmpPaths)

        if (globalVoipState.activeMeta?.id === call.id) {
            globalVoipState.activeMeta = null
        }

        let stats = null
        try { stats = call.stats() } catch {}
        const endedAt = Date.now()
        const summary = {
            id: call.id,
            direction,
            isVideo,
            isGroupCall: Boolean(meta.isGroupCall || call.isGroup),
            invitedCount: effectiveGuestAccess.canonicalJids.length,
            allowAllGuests: Boolean(effectiveGuestAccess.allowAllGuests),
            lastStatus: call.status || lastStatus,
            reachedActive,
            activeDurationSec: activeAt ? ((endedAt - activeAt) / 1000).toFixed(1) : '0.0',
            totalDurationSec: ((endedAt - startedAt) / 1000).toFixed(1),
            endReasonText: formatEndReason(call.state?.endReason),
            stats,
            rxAudioBytes,
            rxVideoBytes,
            debugEvents: [...debugEvents],
            error: err ? (err.message || String(err)) : null
        }
        globalVoipState.lastSummary = summary

        const targetNotify = notifyJid || globalVoipState.notifyJid
        if (targetNotify && sock) {
            await safeSendText(sock, targetNotify, buildCallSummaryText(summary))
        }
    }

    call.once('ended', () => {
        void finalize()
    })

    const startPlayback = async () => {
        const setupTimer = setTimeout(() => {
            if (!setupAbort.signal.aborted) {
                setupAbort.abort(new Error(`Timeout esperando estado Active (${timeoutMs} ms)`))
            }
        }, timeoutMs)

        let raceOutcome = null
        try {
            raceOutcome = await Promise.race([
                deps.entersState(call, deps.CallStatus.Active, setupAbort.signal).then(() => 'active'),
                earlyEndedPromise
            ])
        } catch (err) {
            if (endedHandled || call.status === deps.CallStatus.Ended) {
                return
            }
            throw err
        } finally {
            clearTimeout(setupTimer)
        }
        if (raceOutcome !== 'active' || endedHandled || call.status === deps.CallStatus.Ended) {
            return
        }
        if (!activeAt) activeAt = Date.now()
        reachedActive = true

        if (effectiveGuestAccess.pendingAutoInvite.size > 0) {
            void flushAutoInvitesForCall(sock, call, effectiveGuestAccess).catch(() => {})
        }

        if (isVideo && call.videoEnabled === false && typeof call.startVideo === 'function') {
            await call.startVideo({ fps: effectiveFps }).catch(() => {})
        }

        call.subscribe(player)
        playAudioOnce()

        if (isVideo && videoPlayer) {
            call.subscribe(videoPlayer)
            let videoRes
            if (videoInput) {
                const plan = videoPlan || await resolveVoipVideoPlan(videoInput, { fillMode, fps: effectiveFps })
                console.log(`[VoIP/Owner] [${call.id}] Video stream: ${plan.width}x${plan.height} @ ${plan.fps}fps (${plan.orientationLabel})${plan.crop ? ` [autocrop ${plan.crop.w}x${plan.crop.h}]` : ''}`)
                if (plan.needsCustomRaw) {
                    const rawStream = createCroppedVoipRawStream(plan.ffmpegBin, videoInput, {
                        width: plan.width,
                        height: plan.height,
                        fps: plan.fps,
                        loop: loopMedia,
                        crop: plan.crop,
                        fillMode: plan.fillMode
                    })
                    videoRes = deps.createVideoResource(rawStream, {
                        width: plan.width,
                        height: plan.height,
                        fps: plan.fps,
                        bitrate: plan.bitrate,
                        inputType: deps.VideoStreamType.Raw
                    })
                } else {
                    videoRes = deps.createVideoResource(videoInput, {
                        width: plan.width,
                        height: plan.height,
                        fps: plan.fps,
                        bitrate: plan.bitrate,
                        ...(loopMedia ? { inputArgs: ['-stream_loop', '-1'] } : {})
                    })
                }
            } else {
                const testOpts = {
                    width: 320,
                    height: 240,
                    fps: effectiveFps,
                    inputType: deps.VideoStreamType.Raw
                }
                videoRes = deps.createVideoResource(
                    createTestPatternYuvStream({ width: 320, height: 240, fps: effectiveFps, durationSec: loopMedia ? 120 : 12 }),
                    testOpts
                )
            }
            videoPlayer.play(videoRes)
        }
    }

    startPlayback().catch(async err => {
        console.error(`[VoIP/Owner] [${call.id}] Falló negociación/media:`, err?.message || err)
        await call.hangup().catch(() => {})
        await finalize(err)
    })

    return meta
}

function wireManagerEvents(sock, manager, deps) {
    manager.on('error', err => {
        globalVoipState.lastError = err?.message || String(err)
        console.error('[VoIP/Owner] CallManager error:', err?.message || err)
    })

    manager.on('incoming', async offer => {
        try {
            const allowed = await isOwnerCaller(sock, offer)
            if (!allowed) {
                console.log(`[VoIP/Owner] Llamada rechazada (no es Owner): ${offer.callerPn || offer.caller || offer.from}`)
                await offer.reject().catch(() => {})
                if (global.db?.data?.settings?.antiCall !== false && offer.from) {
                    await safeSendText(sock, offer.from, '⚠️ *Las llamadas están desactivadas en este bot.*\nUsa comandos de texto para interactuar.')
                }
                return
            }

            if (manager.active.size >= 1) {
                console.log(`[VoIP/Owner] Ya hay una llamada activa; rechazando oferta extra ${offer.id}`)
                await offer.reject().catch(() => {})
                return
            }

            const callerNotify = globalVoipState.notifyJid || stripJidDevice(offer.callerPn || offer.caller || offer.from)
            console.log(`[VoIP/Owner] Aceptando llamada de prueba del Owner (${offer.isVideo ? 'video' : 'voz'}) [${offer.id}]`)
            const call = await offer.accept({
                video: Boolean(offer.isVideo),
                ...(offer.isVideo ? { fps: DEFAULT_VIDEO_FPS } : {})
            })
            attachMediaAndTelemetry(deps, call, {
                direction: 'incoming',
                isVideo: Boolean(offer.isVideo),
                fps: DEFAULT_VIDEO_FPS,
                notifyJid: callerNotify,
                sock,
                timeoutMs: DEFAULT_CALL_SETUP_TIMEOUT_MS
            })
        } catch (err) {
            globalVoipState.lastError = err?.message || String(err)
            console.error('[VoIP/Owner] Error al manejar llamada entrante:', err?.message || err)
            try { await offer.reject() } catch {}
        }
    })
}

/**
 * Activa el gestor VoIP exclusivo del Owner sobre el socket principal.
 */
export async function enableOwnerVoip(sock, { notifyJid = null, deps = null } = {}) {
    if (!isMainBotSocket(sock)) {
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }

    if (notifyJid) {
        globalVoipState.notifyJid = stripJidDevice(notifyJid) || notifyJid
    }

    ensureSocketDeviceLid(sock)

    if (globalVoipState.enabled && globalVoipState.manager && globalVoipState.socket === sock) {
        return globalVoipState.manager
    }

    if (globalVoipState.initPromise) {
        return await globalVoipState.initPromise
    }

    const startTask = (async () => {
        if (globalVoipState.manager && globalVoipState.socket !== sock) {
            await destroyVoipOwner(globalVoipState.socket).catch(() => {})
        }

        const loadedDeps = await loadVoipDeps(deps)
        ensureSocketDeviceLid(sock)
        const dialRelay = loadedDeps.createNodeDatachannelDialer
            ? loadedDeps.createNodeDatachannelDialer({ timeoutMs: 12_000 })
            : undefined
        const manager = loadedDeps.createCallManager(sock, dialRelay ? { dialRelay } : {})
        wireManagerEvents(sock, manager, loadedDeps)

        globalVoipState.enabled = true
        globalVoipState.socket = sock
        globalVoipState.manager = manager
        globalVoipState.deps = loadedDeps
        globalVoipState.lastError = null

        sock._voipOwnerCleanup = async () => {
            await destroyVoipOwner(sock, { preserveEnabledFlag: true })
        }

        return manager
    })()

    globalVoipState.initPromise = startTask
    try {
        return await startTask
    } finally {
        if (globalVoipState.initPromise === startTask) {
            globalVoipState.initPromise = null
        }
    }
}

/**
 * Desactiva completamente el modo VoIP, cuelga cualquier llamada activa y libera el socket.
 */
export async function disableOwnerVoip(sock = globalVoipState.socket) {
    globalVoipState.enabled = false
    globalVoipState.notifyJid = null
    return await destroyVoipOwner(sock, { preserveEnabledFlag: false })
}

/**
 * Destruye el `CallManager` asociado a `sock` al reconectar o apagar el socket.
 */
export async function destroyVoipOwner(sock = globalVoipState.socket, { preserveEnabledFlag = false } = {}) {
    if (!preserveEnabledFlag) {
        globalVoipState.enabled = false
    }
    const manager = globalVoipState.manager
    if (sock && globalVoipState.socket && sock !== globalVoipState.socket) return
    globalVoipState.manager = null
    globalVoipState.socket = null
    globalVoipState.activeMeta = null
    globalVoipState.pendingCallLink = null
    if (sock) sock._voipOwnerCleanup = null
    if (manager) {
        try {
            await Promise.race([
                manager.destroy(),
                new Promise(resolve => setTimeout(resolve, 3000))
            ])
        } catch (e) {
            console.error('[VoIP/Owner] Error al destruir CallManager:', e?.message || e)
        }
    }
}

/**
 * Re-enlaza el `CallManager` tras una reconexión en caliente de `global.conn` si estaba encendido.
 */
export async function syncVoipOwnerSocket(sock) {
    if (!globalVoipState.enabled || !isMainBotSocket(sock)) return null
    return await enableOwnerVoip(sock, {
        notifyJid: globalVoipState.notifyJid,
        deps: globalVoipState.deps || null
    })
}

/**
 * Resuelve el destino permitido para una llamada saliente: únicamente el Owner.
 */
export async function resolveOwnerCallTarget(sock, { senderJid, targetArg = '' } = {}) {
    const cleanArg = String(targetArg || '').trim()
    if (!cleanArg) {
        const selfTarget = stripJidDevice(senderJid)
        if (await isOwnerJid(sock, selfTarget)) return selfTarget
        const { lids, pns } = getConfiguredOwnerIds()
        return lids.values().next().value || pns.values().next().value || selfTarget
    }

    const candidate = cleanArg.includes('@')
        ? stripJidDevice(cleanArg)
        : stripJidDevice(cleanArg.replace(/\D/g, ''))

    if (!candidate || candidate.endsWith('@g.us')) {
        throw new Error('En este modo mínimo solo puedes realizar llamadas de prueba hacia tu propio número de Owner.')
    }
    if (!(await isOwnerJid(sock, candidate))) {
        throw new Error('Destino denegado: en el modo mínimo de pruebas solo se permite llamar al Owner configurado.')
    }
    return candidate
}

/**
 * Inicia una llamada saliente de prueba hacia el Owner.
 */
export async function placeOwnerTestCall(sock, {
    senderJid,
    notifyJid,
    targetArg = '',
    video = false,
    fillMode = 'auto',
    fps = DEFAULT_VIDEO_FPS,
    audioInput = null,
    videoInput = null,
    tmpPaths = [],
    deps = null
} = {}) {
    if (!isMainBotSocket(sock)) {
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }

    const manager = await enableOwnerVoip(sock, { notifyJid: notifyJid || senderJid, deps })
    const loadedDeps = globalVoipState.deps || deps

    if (manager.active.size >= 1 || globalVoipState.pendingCallLink) {
        cleanupTempFiles(tmpPaths)
        throw new Error('Ya hay una llamada activa o en preparación. Usa *.voip colgar* primero.')
    }

    const effectiveFps = resolveVoipFps(fps)
    const videoPlan = video && videoInput ? await resolveVoipVideoPlan(videoInput, { fillMode, fps: effectiveFps }) : null
    const effectiveAudioInput = audioInput || (video && videoInput && videoPlan?.hasAudio !== false ? videoInput : null)
    const targetJid = await resolveOwnerCallTarget(sock, { senderJid, targetArg })
    const call = await manager.place(targetJid, {
        video: Boolean(video),
        ...(video ? { fps: effectiveFps } : {})
    })
    const meta = attachMediaAndTelemetry(loadedDeps, call, {
        direction: 'outgoing',
        isVideo: Boolean(video),
        notifyJid: notifyJid || senderJid,
        sock,
        audioInput: effectiveAudioInput,
        videoInput,
        videoPlan,
        fillMode,
        fps: effectiveFps,
        loopMedia: false,
        tmpPaths,
        timeoutMs: DEFAULT_OUTGOING_SETUP_TIMEOUT_MS
    })

    return { targetJid, call, meta, videoPlan }
}

/**
 * Inicia una llamada grupal (voz o video) timbrando directamente al Owner y a los invitados
 * seleccionados, o a todo el grupo si `allowAllGroup = true`.
 */
export async function placeOwnerGroupCall(sock, {
    senderJid,
    notifyJid,
    groupJid = null,
    guestJids = [],
    allowAllGroup = false,
    groupParticipants = [],
    video = false,
    fillMode = 'auto',
    fps = DEFAULT_VIDEO_FPS,
    audioInput = null,
    videoInput = null,
    loopMedia = false,
    maxDurationMs = DEFAULT_STREAM_MAX_MS,
    tmpPaths = [],
    deps = null
} = {}) {
    if (!isMainBotSocket(sock)) {
        cleanupTempFiles(tmpPaths)
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }

    const manager = await enableOwnerVoip(sock, { notifyJid: notifyJid || senderJid, deps })
    const loadedDeps = globalVoipState.deps || deps

    if (manager.active.size >= 1 || globalVoipState.pendingCallLink) {
        cleanupTempFiles(tmpPaths)
        throw new Error('Ya hay una llamada activa o en preparación. Usa *.voip colgar* primero.')
    }

    const cleanGroupJid = groupJid && String(groupJid).endsWith('@g.us') ? String(groupJid) : null
    if (allowAllGroup && !cleanGroupJid) {
        cleanupTempFiles(tmpPaths)
        throw new Error('La opción "todos" solo puede usarse dentro de un grupo.')
    }

    const effectiveFps = resolveVoipFps(fps)
    const videoPlan = video && videoInput ? await resolveVoipVideoPlan(videoInput, { fillMode, fps: effectiveFps }) : null
    const effectiveAudioInput = audioInput || (video && videoInput && videoPlan?.hasAudio !== false ? videoInput : null)
    let guestSelection = { canonicalJids: [], guestSets: buildJidAliasSets() }
    let targets = []
    let call

    try {
        if (allowAllGroup) {
            if (typeof manager.placeGroupCall !== 'function') {
                throw new Error('La versión actual de baileys-voip no soporta llamadas grupales.')
            }
            call = await manager.placeGroupCall(cleanGroupJid, {
                video: Boolean(video),
                ...(video ? { fps: effectiveFps } : {})
            })
        } else {
            const ownerTarget = await resolveOwnerCallTarget(sock, { senderJid, targetArg: '' })
            guestSelection = await resolveGuestSelection(sock, guestJids, { groupParticipants, excludeOwner: false })
            const combined = await resolveGuestSelection(
                sock,
                [ownerTarget, ...guestSelection.canonicalJids],
                { groupParticipants, excludeOwner: false }
            )
            targets = combined.canonicalJids
            if (!targets.length) {
                throw new Error('No se encontró ningún destinatario válido para la llamada grupal.')
            }
            if (targets.length > 32) {
                throw new Error('WhatsApp permite máximo 32 participantes en una llamada grupal.')
            }
            if (targets.length === 1 && !cleanGroupJid) {
                call = await manager.place(targets[0], {
                    video: Boolean(video),
                    ...(video ? { fps: effectiveFps } : {})
                })
            } else if (typeof manager.placeGroupCall === 'function') {
                const groupOpts = {
                    video: Boolean(video),
                    ...(video ? { fps: effectiveFps } : {}),
                    ...(cleanGroupJid ? { group: cleanGroupJid } : {})
                }
                call = await manager.placeGroupCall(targets, groupOpts)
            } else {
                call = await manager.place(targets[0], {
                    video: Boolean(video),
                    ...(video ? { fps: effectiveFps } : {})
                })
            }
        }
    } catch (err) {
        cleanupTempFiles(tmpPaths)
        throw err
    }

    const guestAccess = createGuestAccessControl({
        guestSets: guestSelection.guestSets,
        canonicalJids: guestSelection.canonicalJids,
        allowAllGuests: allowAllGroup
    })
    // Los invitados iniciales ya fueron timbrados por placeGroupCall
    guestAccess.pendingAutoInvite.clear()

    attachWaitingRoomGuard(sock, call, guestAccess)

    const meta = attachMediaAndTelemetry(loadedDeps, call, {
        direction: 'outgoing',
        isVideo: Boolean(video),
        isGroupCall: allowAllGroup || targets.length > 1 || Boolean(cleanGroupJid),
        guestAccess,
        notifyJid: notifyJid || senderJid,
        sock,
        audioInput: effectiveAudioInput,
        videoInput,
        videoPlan,
        fillMode,
        fps: effectiveFps,
        loopMedia: Boolean(loopMedia),
        maxDurationMs,
        tmpPaths,
        timeoutMs: DEFAULT_OUTGOING_SETUP_TIMEOUT_MS
    })

    return {
        call,
        meta,
        targets,
        groupJid: cleanGroupJid,
        allowAllGroup,
        guestSelection,
        videoPlan
    }
}

function launchCallLinkStreamBackground({
    sock,
    manager,
    loadedDeps,
    linkUrl,
    video = true,
    fillMode = 'auto',
    fps = DEFAULT_VIDEO_FPS,
    audioInput = null,
    videoInput = null,
    videoPlan = null,
    guestAccess = null,
    notifyJid = null,
    maxDurationMs = DEFAULT_STREAM_MAX_MS,
    tmpPaths = []
}) {
    const effectiveFps = resolveVoipFps(videoPlan?.fps ?? fps)
    const sharedAccess = guestAccess || createGuestAccessControl()
    globalVoipState.pendingCallLink = {
        linkUrl,
        startedAt: Date.now(),
        guestAccess: sharedAccess
    }
    const effectiveAudioInput = audioInput || (video && videoInput && videoPlan?.hasAudio !== false ? videoInput : null)

    const joinPromise = (async () => {
        try {
            console.log(`[VoIP/Owner] Uniendo al Call Link: ${linkUrl} (video=${Boolean(video)}, fps=${effectiveFps})`)
            const call = await manager.joinCallLink(linkUrl, { video: Boolean(video), fps: effectiveFps })
            if (globalVoipState.pendingCallLink?.linkUrl === linkUrl) {
                globalVoipState.pendingCallLink = null
            }
            console.log(`[VoIP/Owner] Call Link listo [${call.id}] status=${call.status}`)

            attachWaitingRoomGuard(sock, call, sharedAccess)

            const meta = attachMediaAndTelemetry(loadedDeps, call, {
                direction: 'outgoing',
                isVideo: Boolean(video),
                isGroupCall: true,
                linkUrl,
                guestAccess: sharedAccess,
                notifyJid,
                sock,
                audioInput: effectiveAudioInput,
                videoInput,
                videoPlan,
                fillMode,
                fps: effectiveFps,
                loopMedia: true,
                maxDurationMs,
                tmpPaths,
                timeoutMs: DEFAULT_OUTGOING_SETUP_TIMEOUT_MS
            })
            return { call, meta }
        } catch (err) {
            if (globalVoipState.pendingCallLink?.linkUrl === linkUrl) {
                globalVoipState.pendingCallLink = null
            }
            cleanupTempFiles(tmpPaths)
            const msg = err?.message || String(err)
            globalVoipState.lastError = msg
            console.error(`[VoIP/Owner] Falló unión al Call Link (${linkUrl}):`, msg)
            if (notifyJid && sock) {
                const isAdmissionEnd = /before admission|ended/i.test(msg)
                const hint = isAdmissionEnd
                    ? '\n\n💡 *Tip:* WhatsApp suele cerrar un Call Link si el bot entra solo sin que nadie haya abierto la sala primero. Puedes:\n' +
                      '1️⃣ Abrir tú una llamada/enlace en tu WhatsApp y enviarme `.voip unirse <url_llamada> <url_video>`\n' +
                      '2️⃣ O usar `.voip video <url_video>` para que te llame directo 1:1.'
                    : ''
                await safeSendText(sock, notifyJid, `❌ *La transmisión en Call Link falló:* ${msg}${hint}`)
            }
            return null
        }
    })()

    return joinPromise
}

/**
 * Crea un enlace de videollamada, entrega el link inmediatamente vía `onLinkCreated` para que el
 * Owner e invitados seleccionados puedan entrar sin interbloqueo, y en segundo plano une al Bot.
 */
export async function startOwnerCallLinkStream(sock, {
    notifyJid = null,
    video = true,
    fillMode = 'auto',
    fps = DEFAULT_VIDEO_FPS,
    audioInput = null,
    videoInput = null,
    guestJids = [],
    allowAllGuests = false,
    groupParticipants = [],
    tmpPaths = [],
    maxDurationMs = DEFAULT_STREAM_MAX_MS,
    onLinkCreated = null,
    deps = null
} = {}) {
    if (!isMainBotSocket(sock)) {
        cleanupTempFiles(tmpPaths)
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }

    const manager = await enableOwnerVoip(sock, { notifyJid, deps })
    const loadedDeps = globalVoipState.deps || deps

    if (manager.active.size >= 1 || globalVoipState.pendingCallLink) {
        cleanupTempFiles(tmpPaths)
        throw new Error('Ya hay una llamada activa o en preparación. Usa *.voip colgar* primero.')
    }

    const effectiveFps = resolveVoipFps(fps)
    const videoPlan = video && videoInput ? await resolveVoipVideoPlan(videoInput, { fillMode, fps: effectiveFps }) : null
    const guestSelection = await resolveGuestSelection(sock, guestJids, { groupParticipants, excludeOwner: true })
    const guestAccess = createGuestAccessControl({
        guestSets: guestSelection.guestSets,
        canonicalJids: guestSelection.canonicalJids,
        allowAllGuests
    })

    let link
    try {
        link = await manager.createCallLink(video ? 'video' : 'audio')
        console.log(`[VoIP/Owner] Call Link creado: ${link?.url}`)
    } catch (err) {
        cleanupTempFiles(tmpPaths)
        throw err
    }

    globalVoipState.pendingCallLink = {
        linkUrl: link.url,
        startedAt: Date.now(),
        guestAccess
    }

    if (typeof onLinkCreated === 'function') {
        try {
            await onLinkCreated(link, { guestSelection, allowAllGuests: Boolean(allowAllGuests), videoPlan })
        } catch (err) {
            globalVoipState.pendingCallLink = null
            cleanupTempFiles(tmpPaths)
            throw err
        }
    }

    const joinPromise = launchCallLinkStreamBackground({
        sock,
        manager,
        loadedDeps,
        linkUrl: link.url,
        video,
        fillMode,
        fps: effectiveFps,
        audioInput,
        videoInput,
        videoPlan,
        guestAccess,
        notifyJid,
        maxDurationMs,
        tmpPaths
    })

    return { link, joinPromise, guestSelection, allowAllGuests: Boolean(allowAllGuests), videoPlan }
}

/**
 * Une al Bot Principal a un Call Link de WhatsApp ya abierto y transmite en bucle el video/audio.
 */
export async function joinExistingOwnerCallLink(sock, {
    callLinkUrl,
    notifyJid = null,
    video = true,
    fillMode = 'auto',
    fps = DEFAULT_VIDEO_FPS,
    audioInput = null,
    videoInput = null,
    guestJids = [],
    allowAllGuests = false,
    groupParticipants = [],
    tmpPaths = [],
    maxDurationMs = DEFAULT_STREAM_MAX_MS,
    deps = null
} = {}) {
    if (!isMainBotSocket(sock)) {
        cleanupTempFiles(tmpPaths)
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }
    const cleanUrl = String(callLinkUrl || '').trim()
    if (!/^https:\/\/(?:call(?:\.[a-z0-9.-]+)?\.whatsapp\.com|web\.whatsapp\.com\/call)\/(?:voice|audio|video)\//i.test(cleanUrl)) {
        cleanupTempFiles(tmpPaths)
        throw new Error('Enlace de llamada WhatsApp inválido (debe ser https://call.whatsapp.com/video/... o /voice/...).')
    }

    const manager = await enableOwnerVoip(sock, { notifyJid, deps })
    const loadedDeps = globalVoipState.deps || deps

    if (manager.active.size >= 1 || globalVoipState.pendingCallLink) {
        cleanupTempFiles(tmpPaths)
        throw new Error('Ya hay una llamada activa o en preparación. Usa *.voip colgar* primero.')
    }

    const effectiveFps = resolveVoipFps(fps)
    const videoPlan = video && videoInput ? await resolveVoipVideoPlan(videoInput, { fillMode, fps: effectiveFps }) : null
    const guestSelection = await resolveGuestSelection(sock, guestJids, { groupParticipants, excludeOwner: true })
    const guestAccess = createGuestAccessControl({
        guestSets: guestSelection.guestSets,
        canonicalJids: guestSelection.canonicalJids,
        allowAllGuests
    })

    let preview = null
    if (typeof manager.previewCallLink === 'function') {
        preview = await manager.previewCallLink(cleanUrl).catch(() => null)
    }

    const joinPromise = launchCallLinkStreamBackground({
        sock,
        manager,
        loadedDeps,
        linkUrl: cleanUrl,
        video,
        fillMode,
        fps: effectiveFps,
        audioInput,
        videoInput,
        videoPlan,
        guestAccess,
        notifyJid,
        maxDurationMs,
        tmpPaths
    })

    return { url: cleanUrl, preview, joinPromise, guestSelection, allowAllGuests: Boolean(allowAllGuests), videoPlan }
}

/**
 * Invita, admite en sala de espera o autoriza nuevos participantes sobre la llamada o sala en curso.
 */
export async function inviteGuestsToActiveCall(sock, {
    guestJids = [],
    allowAllGuests = false,
    groupParticipants = []
} = {}) {
    if (!isMainBotSocket(sock)) {
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }

    const pending = globalVoipState.pendingCallLink
    const meta = globalVoipState.activeMeta
    const manager = globalVoipState.manager
    const activeCall = meta?.call || (manager?.active?.size ? [...manager.active.values()][0] : null)

    if (!activeCall && !pending) {
        throw new Error('No hay ninguna llamada o sala VoIP activa en este momento.')
    }

    const guestSelection = await resolveGuestSelection(sock, guestJids, { groupParticipants, excludeOwner: false })
    if (!allowAllGuests && guestSelection.canonicalJids.length === 0) {
        throw new Error('Indica, cita o menciona al menos un usuario válido para invitar.')
    }

    const sharedAccess = meta?.guestAccess || pending?.guestAccess || createGuestAccessControl()
    if (meta && !meta.guestAccess) meta.guestAccess = sharedAccess
    if (pending && !pending.guestAccess) pending.guestAccess = sharedAccess

    if (allowAllGuests) {
        sharedAccess.allowAllGuests = true
    }
    addJidsToSets(sharedAccess.guestSets, [...guestSelection.guestSets.all])
    for (const jid of guestSelection.canonicalJids) {
        if (!sharedAccess.canonicalJids.includes(jid)) {
            sharedAccess.canonicalJids.push(jid)
        }
    }

    if (!activeCall) {
        for (const jid of guestSelection.canonicalJids) {
            sharedAccess.pendingAutoInvite.add(jid)
        }
        return {
            mode: 'pending_link',
            linkUrl: pending?.linkUrl || null,
            canonicalJids: guestSelection.canonicalJids,
            allowAllGuests: sharedAccess.allowAllGuests,
            admitted: [],
            invited: [],
            alreadyInCall: [],
            queuedForActive: [...guestSelection.canonicalJids],
            errors: []
        }
    }

    const admitted = []
    const invited = []
    const alreadyInCall = []
    const queuedForActive = []
    const errors = []

    // 1. Admitir inmediatamente si ya están esperando en la sala de espera
    const waitingUsers = Array.isArray(activeCall.waitingRoom?.users) ? activeCall.waitingRoom.users : []
    for (const wu of waitingUsers) {
        if (!wu?.jid) continue
        const candidates = [wu.jid, wu.pn].filter(Boolean)
        const matches = allowAllGuests || await matchesAnyJidInSets(sock, candidates, guestSelection.guestSets)
        if (!matches) continue
        try {
            await activeCall.admit?.(wu.jid)
            admitted.push(wu.jid)
        } catch (err) {
            errors.push({ jid: wu.jid, reason: err?.message || String(err) })
        }
    }

    // 2. Timbrar o invitar directamente a los seleccionados que aún no estén dentro
    for (const jid of guestSelection.canonicalJids) {
        if (await matchesAnyJidInSets(sock, [jid], buildJidAliasSets(admitted))) continue
        if (await isGuestCandidateConnectedInCall(sock, activeCall, jid)) {
            alreadyInCall.push(jid)
            continue
        }
        if (activeCall.status !== 'active' && typeof activeCall.invite === 'function' && activeCall.kind !== 'direct') {
            sharedAccess.pendingAutoInvite.add(jid)
            queuedForActive.push(jid)
            continue
        }
        if (typeof activeCall.invite === 'function') {
            try {
                await activeCall.invite(jid)
                invited.push(jid)
            } catch (err) {
                const msg = err?.message || String(err)
                if (/already belongs/i.test(msg)) {
                    alreadyInCall.push(jid)
                } else if (/no connected invite roster|connecting|waiting|not active/i.test(msg)) {
                    sharedAccess.pendingAutoInvite.add(jid)
                    queuedForActive.push(jid)
                } else {
                    errors.push({ jid, reason: msg })
                }
            }
        } else {
            queuedForActive.push(jid)
        }
    }

    return {
        mode: 'active_call',
        callId: activeCall.id,
        callStatus: activeCall.status,
        linkUrl: meta?.linkUrl || null,
        canonicalJids: guestSelection.canonicalJids,
        allowAllGuests: sharedAccess.allowAllGuests,
        admitted,
        invited,
        alreadyInCall,
        queuedForActive,
        errors
    }
}

/**
 * Revoca el permiso de invitados en la llamada o sala actual y deniega si están en sala de espera.
 */
export async function removeGuestsFromActiveCall(sock, {
    guestJids = [],
    clearAll = false,
    groupParticipants = []
} = {}) {
    if (!isMainBotSocket(sock)) {
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }
    const pending = globalVoipState.pendingCallLink
    const meta = globalVoipState.activeMeta
    const activeCall = meta?.call || null
    const sharedAccess = meta?.guestAccess || pending?.guestAccess

    if (!sharedAccess) {
        throw new Error('No hay ninguna llamada o sala VoIP activa en este momento.')
    }

    const denied = []
    if (clearAll) {
        sharedAccess.allowAllGuests = false
        sharedAccess.guestSets = buildJidAliasSets()
        sharedAccess.canonicalJids = []
        sharedAccess.pendingAutoInvite.clear()
        const waitingUsers = Array.isArray(activeCall?.waitingRoom?.users) ? activeCall.waitingRoom.users : []
        for (const wu of waitingUsers) {
            if (!wu?.jid || await isOwnerJid(sock, [wu.jid, wu.pn].filter(Boolean))) continue
            try {
                await activeCall.deny?.(wu.jid)
                denied.push(wu.jid)
            } catch {}
        }
        return { clearedAll: true, removedJids: [], denied }
    }

    const removal = await resolveGuestSelection(sock, guestJids, { groupParticipants, excludeOwner: true })
    if (!removal.canonicalJids.length) {
        throw new Error('Indica o menciona al menos un invitado para quitarlo.')
    }

    const remainingCanonical = []
    for (const jid of sharedAccess.canonicalJids) {
        if (await matchesAnyJidInSets(sock, [jid], removal.guestSets)) {
            sharedAccess.pendingAutoInvite.delete(jid)
        } else {
            remainingCanonical.push(jid)
        }
    }
    sharedAccess.canonicalJids = remainingCanonical

    const rebuilt = await resolveGuestSelection(sock, remainingCanonical, { groupParticipants, excludeOwner: true })
    sharedAccess.guestSets = rebuilt.guestSets

    const waitingUsers = Array.isArray(activeCall?.waitingRoom?.users) ? activeCall.waitingRoom.users : []
    for (const wu of waitingUsers) {
        if (!wu?.jid) continue
        if (await matchesAnyJidInSets(sock, [wu.jid, wu.pn].filter(Boolean), removal.guestSets)) {
            try {
                await activeCall.deny?.(wu.jid)
                denied.push(wu.jid)
            } catch {}
        }
    }

    return { clearedAll: false, removedJids: removal.canonicalJids, denied }
}

/**
 * Genera un Call Link de WhatsApp para probar unión desde el teléfono del Owner.
 */
export async function createOwnerCallLink(sock, { notifyJid = null, video = false, deps = null } = {}) {
    if (!isMainBotSocket(sock)) {
        throw new Error('El módulo VoIP experimental solo puede ejecutarse desde el Bot Principal.')
    }
    const manager = await enableOwnerVoip(sock, { notifyJid, deps })
    return await manager.createCallLink(video ? 'video' : 'audio')
}

/**
 * Cuelga cualquier llamada activa en curso.
 */
export async function hangupOwnerActiveCalls() {
    globalVoipState.pendingCallLink = null
    const manager = globalVoipState.manager
    if (!manager || manager.active.size === 0) return 0
    const activeCalls = [...manager.active.values()]
    await Promise.allSettled(activeCalls.map(call => call.hangup()))
    return activeCalls.length
}

/**
 * Devuelve una instantánea segura del estado VoIP actual para diagnósticos del Owner.
 */
export async function getVoipOwnerStatusSnapshot(sock) {
    const ffmpeg = await checkFfmpegCapabilities()
    const datachannelOk = await checkNodeDatachannelReady()
    const manager = globalVoipState.manager
    const activeMeta = globalVoipState.activeMeta
    const pendingCallLink = globalVoipState.pendingCallLink
    const activeCall = activeMeta?.call || null
    const guestAccess = activeMeta?.guestAccess || pendingCallLink?.guestAccess || null
    const owners = getConfiguredOwnerIds()
    const connectedParticipants = Array.isArray(activeCall?.participants)
        ? activeCall.participants.filter(p => !p.state || p.state === 'connected').map(p => p.jid)
        : []

    return {
        enabled: Boolean(globalVoipState.enabled && manager),
        isMainBot: isMainBotSocket(sock),
        activeCallsCount: manager?.active?.size || 0,
        ringingCallsCount: manager?.ringing?.size || 0,
        activeCallId: activeCall?.id || null,
        activeCallStatus: activeCall?.status || null,
        pendingLinkUrl: pendingCallLink?.linkUrl || activeMeta?.linkUrl || null,
        allowAllGuests: Boolean(guestAccess?.allowAllGuests),
        invitedJids: [...(guestAccess?.canonicalJids || [])],
        connectedParticipants,
        ffmpegPath: ffmpeg.hasBinary ? ffmpeg.ffmpegPath : null,
        hasFfmpegBinary: ffmpeg.hasBinary,
        hasLibx264: ffmpeg.hasLibx264,
        nodeDatachannelReady: datachannelOk,
        ownersCount: owners.all.size,
        lastSummary: globalVoipState.lastSummary,
        lastError: globalVoipState.lastError,
        notifyJid: globalVoipState.notifyJid
    }
}

export default {
    stripJidDevice,
    ensureSocketDeviceLid,
    isBotSelfJid,
    buildJidAliasSets,
    addJidsToSets,
    matchesAnyJidInSets,
    getConfiguredOwnerIds,
    isMainBotSocket,
    isOwnerJid,
    isOwnerCaller,
    isVoipOwnerActive,
    resolveGuestSelection,
    parseVoipSelectionArgs,
    resolveVoipFps,
    resolveFfmpegBinary,
    checkFfmpegCapabilities,
    checkNodeDatachannelReady,
    createTestTonePcmStream,
    createTestPatternYuvStream,
    computeVoipVideoGeometry,
    parseSymmetricCropDetectOutput,
    resolveVoipVideoPlan,
    enableOwnerVoip,
    disableOwnerVoip,
    destroyVoipOwner,
    syncVoipOwnerSocket,
    resolveOwnerCallTarget,
    placeOwnerTestCall,
    placeOwnerGroupCall,
    startOwnerCallLinkStream,
    joinExistingOwnerCallLink,
    inviteGuestsToActiveCall,
    removeGuestsFromActiveCall,
    createOwnerCallLink,
    hangupOwnerActiveCalls,
    getVoipOwnerStatusSnapshot
}
