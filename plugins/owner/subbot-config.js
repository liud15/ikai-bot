/**
 * ╔══════════════════════════════════════════════════════════════════════════╗
 * ║                         subbot-config.js                                 ║
 * ║  Personalización aislada de Sub-Bots (Free vs Premium)                   ║
 * ║                                                                          ║
 * ║  🆓 FREE:    1 imagen única (todos los menús + welcome/bye) + botname    ║
 * ║  ⭐ PREMIUM: Imágenes por sección (banner/welcome/bye/avatar), moneda,   ║
 * ║              stickers (packname/author), wm, etiqueta y textbot propios  ║
 * ╚══════════════════════════════════════════════════════════════════════════╝
 */

import axios from 'axios'
import FormData from 'form-data'
import { fileTypeFromBuffer } from 'file-type'
import crypto from 'crypto'
import net from 'net'
import {
    FREE_BOTNAME_MAX_LEN,
    FREE_IMAGE_COOLDOWN_MS,
    PREMIUM_ALLOWED_KEYS,
    PREMIUM_BOTNAME_MAX_LEN,
    PREMIUM_LONG_TEXT_MAX_LEN,
    PREMIUM_TEXT_MAX_LEN,
    deleteLocalSubbotAsset,
    getEffectiveSubbotConfig,
    getSubbotIdentity,
    loadSubbotAssetBuffer,
    resolveSubbotCustomImage,
    saveLocalSubbotAsset,
} from '../../lib/bot-context.js'
import { invalidateMenuImageCache } from '../../lib/menu-ui.js'

const MAX_IMAGE_BYTES = 8 * 1024 * 1024
const ALLOWED_IMAGE_EXTS = new Set(['jpg', 'jpeg', 'png', 'webp'])
const freeUploadCooldowns = new Map()

const OPTION_ALIASES = {
    // Imagen principal (menús + fallback welcome/bye; en Free es la imagen única)
    imagen: 'banner',
    img: 'banner',
    foto: 'banner',
    portada: 'banner',
    menu: 'banner',
    banner: 'banner',

    // Imágenes separadas (solo Premium / Principal)
    welcome: 'welcome',
    bienvenida: 'welcome',
    bv: 'welcome',
    bye: 'bye',
    despedida: 'bye',
    adios: 'bye',
    avatar: 'avatar',
    perfil: 'avatar',
    pfp: 'avatar',

    // Identidad y textos
    botname: 'botname',
    nombre: 'botname',
    name: 'botname',
    textbot: 'textbot',
    footer: 'textbot',
    pie: 'textbot',
    moneda: 'moneda',
    coin: 'moneda',
    coins: 'moneda',
    packname: 'packname',
    pack: 'packname',
    author: 'author',
    autor: 'author',
    wm: 'wm',
    watermark: 'wm',
    marca: 'wm',
    etiqueta: 'etiqueta',
    tag: 'etiqueta',
}

const IMAGE_KEYS = new Set(['banner', 'welcome', 'bye', 'avatar'])
const PREMIUM_ONLY_KEYS = new Set(['welcome', 'bye', 'avatar', 'moneda', 'packname', 'author', 'wm', 'etiqueta', 'textbot'])
const INFO_ALIASES = new Set(['info', 'estado', 'status', 'ayuda', 'help', 'panel', 'planes', 'tier'])
const PREVIEW_ALIASES = new Set(['ver', 'preview', 'vista', 'mi'])
const RESET_ALIASES = new Set(['reset', 'restaurar', 'borrar', 'limpiar'])

const TEXT_MAX_LENGTHS = {
    botname: (isPremOrMain) => (isPremOrMain ? PREMIUM_BOTNAME_MAX_LEN : FREE_BOTNAME_MAX_LEN),
    textbot: () => PREMIUM_LONG_TEXT_MAX_LEN,
    moneda: () => 24,
    packname: () => PREMIUM_TEXT_MAX_LEN,
    author: () => 40,
    wm: () => PREMIUM_TEXT_MAX_LEN,
    etiqueta: () => 32,
}

function stripDevice(jid = '') {
    return String(jid || '').replace(/:\d+(?=@)/, '')
}

function formatMsShort(ms) {
    const sec = Math.max(1, Math.ceil(ms / 1000))
    const m = Math.floor(sec / 60)
    const s = sec % 60
    return m > 0 ? `${m}m ${s}s` : `${s}s`
}

export function sanitizeTextValue(raw = '', maxLen = 60) {
    const clean = String(raw || '')
        .replace(/[\r\n\t]+/g, ' ')
        .replace(/\s{2,}/g, ' ')
        .trim()
    return clean.slice(0, maxLen).trim()
}

function isPrivateOrLocalHostname(hostname = '') {
    const host = String(hostname || '').toLowerCase().replace(/^\[|\]$/g, '')
    if (!host) return true
    if (host === 'localhost' || host.endsWith('.local') || host.endsWith('.internal')) return true
    if (host === '::1' || host.startsWith('fc') || host.startsWith('fd') || host.startsWith('fe80')) return true

    if (net.isIPv4(host)) {
        const parts = host.split('.').map(Number)
        if (parts[0] === 10 || parts[0] === 127 || parts[0] === 0) return true
        if (parts[0] === 169 && parts[1] === 254) return true
        if (parts[0] === 192 && parts[1] === 168) return true
        if (parts[0] === 172 && parts[1] >= 16 && parts[1] <= 31) return true
    }
    return false
}

export async function validateExternalImageUrl(rawUrl, fetchImpl = fetch) {
    let parsed
    try {
        parsed = new URL(String(rawUrl || '').trim())
    } catch {
        throw new Error('La URL no tiene un formato válido.')
    }

    if (!['http:', 'https:'].includes(parsed.protocol)) {
        throw new Error('Solo se permiten enlaces HTTP o HTTPS.')
    }
    if (isPrivateOrLocalHostname(parsed.hostname)) {
        throw new Error('Host no permitido por seguridad.')
    }

    const res = await fetchImpl(parsed.href, {
        method: 'GET',
        redirect: 'follow',
        signal: AbortSignal.timeout(10000),
    })

    if (!res.ok) {
        throw new Error(`El enlace respondió con estado HTTP ${res.status}.`)
    }

    const lenHeader = Number(res.headers?.get?.('content-length') || 0)
    if (lenHeader > MAX_IMAGE_BYTES) {
        throw new Error('La imagen supera el límite de 8 MB.')
    }

    const ct = String(res.headers?.get?.('content-type') || '').toLowerCase()
    const buf = Buffer.from(await res.arrayBuffer())
    if (!buf.length || buf.length > MAX_IMAGE_BYTES) {
        throw new Error('La imagen descargada está vacía o supera 8 MB.')
    }

    const ft = await fileTypeFromBuffer(buf).catch(() => null)
    const isValidImg = Boolean(
        (ft && ALLOWED_IMAGE_EXTS.has(ft.ext)) ||
        (!ft && ct.startsWith('image/') && !ct.includes('svg'))
    )
    if (!isValidImg) {
        throw new Error('El enlace no apunta a una imagen válida (solo JPG, PNG o WebP).')
    }

    return parsed.href
}

async function uploadToEvogb(buffer, ext, mime) {
    const filename = `${crypto.randomBytes(6).toString('hex')}.${ext}`
    const form = new FormData()
    form.append('file', buffer, { filename, contentType: mime })
    form.append('urlMode', 'default')
    form.append('author', global.botname || 'IkaiBot')

    const res = await axios.post('https://evogb.win/api/upload', form, {
        headers: { ...form.getHeaders() },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        timeout: 25000,
    })

    const data = res.data
    if (!data?.success || !data?.url) {
        throw new Error('evogb.win no devolvió URL')
    }
    return String(data.url).trim()
}

async function uploadToCatbox(buffer, ext, mime) {
    const form = new FormData()
    form.append('reqtype', 'fileupload')
    form.append('fileToUpload', buffer, {
        filename: `${crypto.randomBytes(6).toString('hex')}.${ext}`,
        contentType: mime,
    })

    const res = await axios.post('https://catbox.moe/user/api.php', form, {
        headers: { ...form.getHeaders() },
        maxBodyLength: Infinity,
        maxContentLength: Infinity,
        timeout: 25000,
    })

    const text = String(res.data || '').trim()
    if (!/^https?:\/\//i.test(text)) {
        throw new Error(`Catbox devolvió respuesta inesperada: ${text.slice(0, 80)}`)
    }
    return text
}

/**
 * Sube una imagen validada intentando evogb -> catbox -> almacenamiento local persistente.
 */
async function storeSubbotImageBuffer({ buffer, botNum, slot, uploaderOverrides = null }) {
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error('No se pudo leer el archivo de imagen.')
    }
    if (buffer.length > MAX_IMAGE_BYTES) {
        throw new Error('La imagen supera el tamaño máximo permitido de 8 MB.')
    }

    const ft = await fileTypeFromBuffer(buffer).catch(() => null)
    if (!ft || !ALLOWED_IMAGE_EXTS.has(ft.ext)) {
        throw new Error('Formato no soportado. Envía una imagen JPG, PNG o WebP.')
    }

    const tryEvogb = uploaderOverrides?.evogb || uploadToEvogb
    const tryCatbox = uploaderOverrides?.catbox || uploadToCatbox

    try {
        const url = await tryEvogb(buffer, ft.ext, ft.mime)
        if (/^https?:\/\//i.test(url)) return { ref: url, storage: 'evogb' }
    } catch {}

    try {
        const url = await tryCatbox(buffer, ft.ext, ft.mime)
        if (/^https?:\/\//i.test(url)) return { ref: url, storage: 'catbox' }
    } catch {}

    const localRef = saveLocalSubbotAsset(botNum, slot, buffer, ft.ext)
    return { ref: localRef, storage: 'local' }
}

function cleanupReplacedAsset(oldVal) {
    if (!oldVal) return
    invalidateMenuImageCache(oldVal)
    if (String(oldVal).startsWith('local://')) {
        deleteLocalSubbotAsset(oldVal)
    }
}

export function buildSubbotConfigDashboard({
    tier,
    effectiveCfg = {},
    rawCfg = {},
    usedPrefix = '#',
    command = 'setbot',
    botNum = '',
}) {
    const cmd = `${usedPrefix}${command}`
    const isPrem = tier === 'premium'
    const isMain = tier === 'main'
    const isPremOrMain = isPrem || isMain

    const tierBadge = isMain
        ? '🌟 *BOT PRINCIPAL*'
        : (isPrem ? '⭐ *SUB-BOT PREMIUM*' : '🆓 *SUB-BOT FREE*')

    const activeImg = effectiveCfg.banner || effectiveCfg.welcome || effectiveCfg.avatar || ''
    const imgStatus = activeImg
        ? (activeImg.startsWith('local://') ? '✅ Personalizada (almacenamiento local)' : '✅ Personalizada')
        : '⚪ Por defecto del sistema'

    const activeName = effectiveCfg.botname || global.botname || 'IkaiBot-MD By Liu'

    const lines = [
        `*₊˚ ✧ ‿︵‿୨ ⚙️ ୧‿︵‿ ✧ ˚₊*`,
        ` ⚙️ \`\`\`PANEL PERSONALIZAR BOT\`\`\``,
        ``,
        ` ◈ *Estado actual:* ${tierBadge}`,
        ...(botNum ? [` ◈ *Número:* +${botNum}`] : []),
        ` ◈ *Nombre activo:* ${activeName}`,
        ` ◈ *Imagen Menús/Welcome:* ${imgStatus}`,
    ]

    if (isPremOrMain) {
        lines.push(
            ` ◈ *Welcome/Bye separados:* ${rawCfg.welcome || rawCfg.bye ? '✅ Activos' : '📎 Usan tu imagen/portada'}`,
            ` ◈ *Moneda:* ${effectiveCfg.moneda || global.moneda || 'IkaiCoins'}`,
            ` ◈ *Stickers:* ${(effectiveCfg.packname || 'Sistema')} | ${(effectiveCfg.author || 'Sistema')}`,
        )
    }

    lines.push(
        ``,
        ` 🆓 *INCLUIDO EN SUB-BOT FREE:*`,
        `  ✅ \`${cmd} imagen\` *(o responde a una foto)*`,
        `     ↳ Coloca **1 imagen única** en *todos tus menús* y *welcome/bye*`,
        `  ✅ \`${cmd} botname <nombre>\` *(máx. ${FREE_BOTNAME_MAX_LEN} chars)*`,
        `  ✅ \`${cmd} ver\` — Previsualizar tu imagen y ajustes`,
        `  ✅ \`${cmd} reset [opción]\` — Restaurar al original`,
        ``,
        ` ⭐ *EXCLUSIVO SUB-BOT PREMIUM:*`,
        `  ${isPremOrMain ? '✅' : '🔒'} \`${cmd} welcome\` / \`bye\` / \`avatar\` *(imágenes independientes)*`,
        `  ${isPremOrMain ? '✅' : '🔒'} \`${cmd} moneda <nombre>\` *(moneda propia en RPG/Economía)*`,
        `  ${isPremOrMain ? '✅' : '🔒'} \`${cmd} packname\` / \`author\` *(créditos de tus stickers)*`,
        `  ${isPremOrMain ? '✅' : '🔒'} \`${cmd} wm\` / \`textbot\` / \`etiqueta\` *(pie y marca propia)*`,
        `  ${isPremOrMain ? '✅' : '🔒'} \`${cmd} botname\` extendido *(hasta ${PREMIUM_BOTNAME_MAX_LEN} chars)* + sin espera entre fotos`,
    )

    if (!isPremOrMain) {
        lines.push(
            ``,
            `> 💡 *Tip rápido:* Responde a cualquier imagen con \`${cmd}\` o \`${cmd} imagen\` para ponerla en tus menús y bienvenidas al instante.`,
            `> ⭐ _¿Quieres funciones Premium? Contacta al owner del bot._`,
        )
    } else {
        lines.push(
            ``,
            `> ✧ _Los cambios aplican al instante y **solo** dentro de este bot._ ✧`,
        )
    }

    lines.push(`*₊˚ ✧ ‿︵‿୨ ⚙️ ୧‿︵‿ ✧ ˚₊*`)
    return lines.join('\n')
}

function buildPremiumLockedReply({ canonicalOption, usedPrefix, command }) {
    const cmd = `${usedPrefix}${command}`
    const extraHint = ['welcome', 'bye', 'avatar'].includes(canonicalOption)
        ? `\n> 🆓 *Alternativa en Free:* Usa \`${cmd} imagen\` (respondiendo a una foto o con URL) para aplicar **una misma imagen** a todos tus menús y welcome/despedidas.\n`
        : ''

    return (
        `*₊˚ ✧ ‿︵‿୨ ⭐ ୧‿︵‿ ✧ ˚₊*\n\n` +
        ` 🔒 *OPCIÓN EXCLUSIVA PREMIUM*\n\n` +
        `> ⊹ La opción *${canonicalOption}* solo está disponible para *Sub-Bots Premium*.\n` +
        extraHint +
        `\n *En tu plan Free puedes personalizar:*\n` +
        `  ▸ \`${cmd} imagen\` *(menús #1–9, carrusel, A2UI/HTML y welcome)*\n` +
        `  ▸ \`${cmd} botname <nombre>\` *(hasta ${FREE_BOTNAME_MAX_LEN} caracteres)*\n` +
        `  ▸ \`${cmd} ver\` · \`${cmd} reset\`\n\n` +
        `> ⭐ _Pide al owner activar Premium para tu número si deseas desbloquearla._\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ⭐ ୧‿︵‿ ✧ ˚₊*`
    )
}

async function resolveSenderDigits(conn, m) {
    const senderRaw = m.sender || ''
    const senderClean = stripDevice(senderRaw)
    let senderNum = senderClean.split('@')[0].replace(/\D/g, '')

    if (senderClean.endsWith('@lid')) {
        const lidKey = senderClean.split('@')[0]
        const mapped = global.db?.data?.lidmap?.[senderClean] || global.db?.data?.lidmap?.[lidKey]
        if (mapped) {
            senderNum = String(mapped).split('@')[0].split(':')[0].replace(/\D/g, '')
        } else if (conn?.signalRepository?.lidMapping?.getPNForLID) {
            try {
                const pn = await conn.signalRepository.lidMapping.getPNForLID(senderClean)
                if (pn) senderNum = String(pn).split('@')[0].split(':')[0].replace(/\D/g, '')
            } catch {}
        }
    }

    return { senderClean, senderNum }
}

const handler = async (m, { conn, text, usedPrefix = '#', command = 'setbot', isOwner, isROwner }) => {
    const identity = getSubbotIdentity(conn)
    const { myJid, botNum, isMainBot, tier } = identity
    const isPremOrMain = tier === 'premium' || isMainBot

    const { senderClean, senderNum } = await resolveSenderDigits(conn, m)

    const ownerList = (global.owner || []).map((o) => {
        const val = Array.isArray(o) ? o[0] : o
        return stripDevice(String(val || '').trim())
    })

    const isGlobalOwner = Boolean(
        isROwner ||
        isOwner ||
        m.fromMe ||
        ownerList.some((o) => {
            if (!o) return false
            const oDigits = o.split('@')[0].replace(/\D/g, '')
            return senderClean === o || (oDigits && senderNum && senderNum === oDigits)
        })
    )

    const isBotHost = Boolean(
        m.fromMe ||
        (senderNum && botNum && senderNum === botNum) ||
        (senderClean && myJid && senderClean === myJid)
    )

    if (!isGlobalOwner && !isBotHost) {
        return m.reply(
            isMainBot
                ? '❌ *Solo el dueño principal puede configurar este bot.*'
                : '❌ *Este comando solo puede usarlo el dueño de este Sub-Bot (o el creador principal).*'
        )
    }

    global.db.data.subbots = global.db.data.subbots || {}
    global.db.data.subbots[myJid] = global.db.data.subbots[myJid] || {}
    const subbotStore = global.db.data.subbots[myJid]

    const q = m.quoted ? m.quoted : m
    const mime = (q.msg || q).mimetype || q.mediaType || ''
    const hasImageAttachment = /^image\//i.test(mime) || /image/i.test(String(q.mtype || ''))

    const rawText = String(text || '').trim()
    const parts = rawText ? rawText.split(/\s+/) : []
    const rawOpt = (parts[0] || '').toLowerCase()
    let value = parts.slice(1).join(' ').trim()

    // Si envió o citó una imagen sin escribir palabra alguna, asumir configuración de imagen principal
    let optionToken = rawOpt
    if (!optionToken && hasImageAttachment) {
        optionToken = 'imagen'
    }

    if (!optionToken || INFO_ALIASES.has(optionToken)) {
        const effectiveCfg = getEffectiveSubbotConfig(conn)
        const dashboard = buildSubbotConfigDashboard({
            tier,
            effectiveCfg,
            rawCfg: subbotStore,
            usedPrefix,
            command,
            botNum,
        })
        return m.reply(dashboard)
    }

    // Vista previa de imagen + resumen actual
    if (PREVIEW_ALIASES.has(optionToken)) {
        const effectiveCfg = getEffectiveSubbotConfig(conn)
        const previewRef = resolveSubbotCustomImage(conn, 'menu')
        const summary = buildSubbotConfigDashboard({
            tier,
            effectiveCfg,
            rawCfg: subbotStore,
            usedPrefix,
            command,
            botNum,
        })

        if (!previewRef) {
            return m.reply(`ℹ️ Este bot todavía no tiene imagen personalizada.\n\n${summary}`)
        }

        try {
            if (previewRef.startsWith('local://')) {
                const buf = loadSubbotAssetBuffer(previewRef)
                if (buf) {
                    return await conn.sendMessage(m.chat, { image: buf, caption: summary }, { quoted: m })
                }
            } else if (/^https?:\/\//i.test(previewRef)) {
                return await conn.sendMessage(m.chat, { image: { url: previewRef }, caption: summary }, { quoted: m })
            }
        } catch {}
        return m.reply(summary)
    }

    // Restablecimiento de opciones
    if (RESET_ALIASES.has(optionToken)) {
        const rawTarget = (parts[1] || '').toLowerCase()
        const targetCanonical = OPTION_ALIASES[rawTarget] || rawTarget

        if (rawTarget) {
            if (!PREMIUM_ALLOWED_KEYS.includes(targetCanonical)) {
                return m.reply(`❌ Opción no válida para restaurar: *${rawTarget}*`)
            }
            if (!isPremOrMain && PREMIUM_ONLY_KEYS.has(targetCanonical)) {
                return m.reply(buildPremiumLockedReply({ canonicalOption: targetCanonical, usedPrefix, command }))
            }
            cleanupReplacedAsset(subbotStore[targetCanonical])
            delete subbotStore[targetCanonical]
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*\n\n` +
                ` ✦ \`\`\`CONFIGURACIÓN RESTABLECIDA\`\`\`\n\n` +
                `> ⊹ Se restauró *${rawTarget}* al valor por defecto.\n` +
                `> ⊹ Aplica inmediatamente solo en este bot.\n\n` +
                `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        const keysToReset = isPremOrMain ? PREMIUM_ALLOWED_KEYS : ['banner', 'botname']
        for (const k of keysToReset) {
            cleanupReplacedAsset(subbotStore[k])
            delete subbotStore[k]
        }
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*\n\n` +
            ` ✦ \`\`\`CONFIGURACIÓN RESTAURADA\`\`\`\n\n` +
            `> ⊹ Se restablecieron tus ajustes personalizados (${isPremOrMain ? 'Premium' : 'Free'}).\n` +
            `> ⊹ Ahora usas la apariencia predeterminada del sistema.\n\n` +
            `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    const canonical = OPTION_ALIASES[optionToken]
    if (!canonical) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ⚠️ ୧‿︵‿ ✧ ˚₊*\n\n` +
            ` ✦ \`\`\`OPCIÓN DESCONOCIDA\`\`\`\n\n` +
            `> ⊹ No reconozco: *${optionToken}*\n` +
            `> ⊹ Usa \`${usedPrefix}${command}\` para ver tus opciones ${isPremOrMain ? 'Premium' : 'Free'}.\n\n` +
            `*₊˚ ✧ ‿︵‿୨ ⚠️ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // Bloqueo claro de funciones exclusivas Premium para Sub-Bots Free
    if (!isPremOrMain && PREMIUM_ONLY_KEYS.has(canonical)) {
        return m.reply(buildPremiumLockedReply({ canonicalOption: optionToken, usedPrefix, command }))
    }

    // ── Opciones de IMAGEN ──
    if (IMAGE_KEYS.has(canonical)) {
        if (hasImageAttachment) {
            if (!isPremOrMain) {
                const lastUp = freeUploadCooldowns.get(myJid) || 0
                const waitMs = FREE_IMAGE_COOLDOWN_MS - (Date.now() - lastUp)
                if (waitMs > 0) {
                    return m.reply(
                        `⏳ En el plan *🆓 Free* debes esperar *${formatMsShort(waitMs)}* para subir otra imagen (o pasa a *⭐ Premium* para cambios ilimitados).`
                    )
                }
            }

            try { await m.react('⏳') } catch {}

            try {
                const imgBuffer = await q.download?.()
                const { ref, storage } = await storeSubbotImageBuffer({
                    buffer: imgBuffer,
                    botNum: botNum || myJid,
                    slot: canonical,
                })

                const oldVal = subbotStore[canonical]
                subbotStore[canonical] = ref
                if (oldVal && oldVal !== ref) cleanupReplacedAsset(oldVal)
                invalidateMenuImageCache(ref)

                if (!isPremOrMain) {
                    freeUploadCooldowns.set(myJid, Date.now())
                }

                try { await m.react('✅') } catch {}

                const scopeText = canonical === 'banner'
                    ? (isPremOrMain
                        ? 'en todos tus *menús* (#menu–#menu9, carrusel, HTML/A2UI) y como respaldo en *welcome*'
                        : 'en *todos tus menús* (#menu–#menu9, carrusel, HTML/A2UI) y en *welcome/despedidas*')
                    : `en *${canonical}*`

                return m.reply(
                    `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*\n\n` +
                    ` 🖼️ \`\`\`IMAGEN ACTUALIZADA\`\`\` 🖼️\n\n` +
                    `> ⊹ *Estado:* Guardada (${storage})\n` +
                    `> ⊹ *Aplicación:* ${scopeText}\n` +
                    `> ⊹ *Aislamiento:* Solo visible dentro de este bot\n\n` +
                    `> 💡 _Prueba ahora \`${usedPrefix}menu\` para ver tu nueva portada._\n\n` +
                    `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*`
                )
            } catch (err) {
                console.error('[subbot-config] Error guardando imagen:', err?.message || err)
                try { await m.react('❌') } catch {}
                return m.reply(`❌ No se pudo guardar la imagen: ${err?.message || err}`)
            }
        }

        if (value && /^https?:\/\//i.test(value)) {
            try { await m.react('⏳') } catch {}
            try {
                const validUrl = await validateExternalImageUrl(value)
                const oldVal = subbotStore[canonical]
                subbotStore[canonical] = validUrl
                if (oldVal && oldVal !== validUrl) cleanupReplacedAsset(oldVal)
                invalidateMenuImageCache(validUrl)

                try { await m.react('✅') } catch {}
                return m.reply(
                    `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*\n\n` +
                    ` 🖼️ \`\`\`URL DE IMAGEN GUARDADA\`\`\` 🖼️\n\n` +
                    `> ⊹ *Sección:* ${canonical === 'banner' ? 'Menús y Welcome' : canonical}\n` +
                    `> ⊹ *Enlace:* ${validUrl}\n` +
                    `> ⊹ *Aislamiento:* Solo dentro de este bot\n\n` +
                    `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*`
                )
            } catch (err) {
                try { await m.react('❌') } catch {}
                return m.reply(`❌ Enlace inválido para imagen: ${err?.message || err}`)
            }
        }

        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ 🖼️ ୧‿︵‿ ✧ ˚₊*\n\n` +
            ` ✦ \`\`\`CONFIGURAR ${optionToken.toUpperCase()}\`\`\`\n\n` +
            `> ⊹ Puedes configurar tu imagen de tres formas:\n` +
            `> 1. Responde a una imagen con: \`${usedPrefix}${command} ${optionToken}\`\n` +
            `> 2. Envía una foto con caption: \`${usedPrefix}${command} ${optionToken}\`\n` +
            `> 3. Pasa un enlace directo: \`${usedPrefix}${command} ${optionToken} https://...\`\n\n` +
            `*₊˚ ✧ ‿︵‿୨ 🖼️ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // ── Opciones de TEXTO ──
    if (!value) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ✏️ ୧‿︵‿ ✧ ˚₊*\n\n` +
            `> ⊹ Debes escribir el nuevo texto para *${canonical}*.\n` +
            `> ▸ Ejemplo: \`${usedPrefix}${command} ${canonical} MiBot Personal\`\n\n` +
            `*₊˚ ✧ ‿︵‿୨ ✏️ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    const maxLenFn = TEXT_MAX_LENGTHS[canonical] || (() => PREMIUM_TEXT_MAX_LEN)
    const maxLen = maxLenFn(isPremOrMain)
    const sanitized = sanitizeTextValue(value, maxLen)
    if (!sanitized) {
        return m.reply('❌ El texto proporcionado no es válido.')
    }

    subbotStore[canonical] = sanitized
    const truncatedNotice = value.trim().length > maxLen
        ? `\n> ℹ️ _Recortado al límite de ${maxLen} caracteres de tu plan._`
        : ''

    return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*\n\n` +
        ` ✦ \`\`\`TEXTO ACTUALIZADO\`\`\`\n\n` +
        `> ⊹ *Opción:* ${canonical}\n` +
        `> ⊹ *Valor:* ${sanitized}${truncatedNotice}\n` +
        `> ⊹ *Aislamiento:* Aplica al instante solo en este bot\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ✅ ୧‿︵‿ ✧ ˚₊*`
    )
}

handler.help = [
    'setbot',
    'setbot imagen',
    'setbot botname <nombre>',
    'setbot ver',
    'setbot reset'
]
handler.tags = ['owner']
handler.command = /^(setbot|sbconfig|subbotconfig|configbot|setsubbot|personalizar)$/i
handler.group = false

export default handler
export { freeUploadCooldowns, storeSubbotImageBuffer }
