import { AsyncLocalStorage } from 'async_hooks'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
export const SUBBOT_ASSETS_DIR = path.resolve(__dirname, '..', 'src', 'subbot-assets')

export const botContext = new AsyncLocalStorage()

export const FREE_ALLOWED_KEYS = Object.freeze(['banner', 'botname'])
export const PREMIUM_ALLOWED_KEYS = Object.freeze([
    'botname',
    'packname',
    'author',
    'wm',
    'moneda',
    'avatar',
    'banner',
    'textbot',
    'etiqueta',
    'welcome',
    'bye'
])

export const FREE_BOTNAME_MAX_LEN = 32
export const PREMIUM_BOTNAME_MAX_LEN = 60
export const PREMIUM_TEXT_MAX_LEN = 60
export const PREMIUM_LONG_TEXT_MAX_LEN = 80
export const FREE_IMAGE_COOLDOWN_MS = 180_000

/**
 * Variables configurables por cada subbot.
 * Estos son los nombres exactos en `global` que se van a interceptar.
 */
const CUSTOMIZABLE_GLOBALS = [
    'botname',
    'packname',
    'author',
    'wm',
    'moneda',
    'avatar',
    'banner',
    'textbot',
    'etiqueta',
    'welcome',
    'bye'
]

function stripDevice(jid = '') {
    if (!jid) return ''
    const str = String(jid)
    let raw = str.split('@')[0]
    raw = raw.split(':')[0]
    if (str.endsWith('@lid')) return `${raw}@lid`
    if (str.endsWith('@g.us') || str.endsWith('@newsletter') || str.endsWith('@broadcast')) return str
    return `${raw}@s.whatsapp.net`
}

function jidDigits(jid = '') {
    return String(jid || '').split('@')[0].split(':')[0].replace(/\D/g, '')
}

/**
 * Resuelve de forma determinista el JID clave, número, tipo y tier (main/premium/free) de un socket.
 */
export function getSubbotIdentity(conn) {
    const raw = conn?.user?.jid || conn?.user?.id || conn?._sessionJid || ''
    let myJid = ''
    if (raw) {
        try {
            myJid = stripDevice(conn?.decodeJid?.(raw) || raw)
        } catch {
            myJid = stripDevice(raw)
        }
    }

    const botNum = conn?._sessionPhone || jidDigits(myJid || conn?.user?.id || '')
    if (!myJid && botNum) {
        myJid = `${botNum}@s.whatsapp.net`
    }

    const mainConn = global.conn
    const mainRaw = mainConn?.user?.jid || mainConn?.user?.id || ''
    const mainNum = jidDigits(mainRaw)
    const isMainBot = Boolean(
        (conn && mainConn && conn === mainConn) ||
        (myJid && mainRaw && stripDevice(mainRaw) === myJid) ||
        (botNum && mainNum && botNum === mainNum)
    )

    let isPremium = false
    if (!isMainBot && botNum) {
        const premNums = Object.keys(global.db?.data?.premiumSubbots || {})
        isPremium = premNums.some(
            (pn) => pn && (pn === botNum || botNum.endsWith(pn) || pn.endsWith(botNum))
        )
    }

    const tier = isMainBot ? 'main' : (isPremium ? 'premium' : 'free')
    return {
        myJid,
        botNum,
        isMainBot,
        isPremium,
        tier
    }
}

/**
 * Busca la entrada cruda en `global.db.data.subbots` tolerando variantes de JID/dígitos.
 */
export function getRawSubbotConfig(conn) {
    const table = global.db?.data?.subbots
    if (!table || typeof table !== 'object') return {}

    const { myJid, botNum } = getSubbotIdentity(conn)
    if (myJid && table[myJid] && typeof table[myJid] === 'object') {
        return table[myJid]
    }
    if (botNum) {
        const altPn = `${botNum}@s.whatsapp.net`
        if (table[altPn] && typeof table[altPn] === 'object') return table[altPn]
        for (const [k, v] of Object.entries(table)) {
            if (v && typeof v === 'object' && jidDigits(k) === botNum) {
                return v
            }
        }
    }
    return {}
}

/**
 * Devuelve la configuración efectiva filtrada según el tier actual del socket (Free vs Premium/Main).
 */
export function getEffectiveSubbotConfig(conn) {
    const { tier, isMainBot } = getSubbotIdentity(conn)
    const raw = getRawSubbotConfig(conn)
    if (!raw || typeof raw !== 'object') return {}

    if (tier === 'premium' || isMainBot) {
        const effective = {}
        for (const key of PREMIUM_ALLOWED_KEYS) {
            if (typeof raw[key] === 'string' && raw[key].trim()) {
                effective[key] = raw[key].trim()
            }
        }
        return effective
    }

    // Tier FREE: solo botname (acotado) e imagen única compartida en banner
    const effective = {}
    const singleImg = [raw.banner, raw.avatar, raw.welcome, raw.bye].find(
        (v) => typeof v === 'string' && v.trim()
    )
    if (singleImg) {
        effective.banner = singleImg.trim()
    }
    if (typeof raw.botname === 'string' && raw.botname.trim()) {
        effective.botname = raw.botname.trim().slice(0, FREE_BOTNAME_MAX_LEN)
    }
    return effective
}

/**
 * Resuelve únicamente la imagen personalizada del socket actual para menús/welcome/bye/avatar.
 * Retorna cadena vacía si ese bot no configuró ninguna imagen propia.
 */
export function resolveSubbotCustomImage(conn, slot = 'menu') {
    const { tier, isMainBot } = getSubbotIdentity(conn)
    const cfg = getEffectiveSubbotConfig(conn)
    const normSlot = String(slot || 'menu').toLowerCase()

    if (tier === 'free') {
        return cfg.banner || ''
    }

    if (normSlot === 'welcome') {
        return cfg.welcome || cfg.banner || cfg.avatar || ''
    }
    if (normSlot === 'bye') {
        return cfg.bye || cfg.welcome || cfg.banner || cfg.avatar || ''
    }
    if (normSlot === 'avatar') {
        return cfg.avatar || cfg.banner || ''
    }
    if (isMainBot && !cfg.banner && !cfg.avatar) {
        return ''
    }
    return cfg.banner || cfg.avatar || ''
}

/**
 * Construye una referencia local segura y lee su Buffer desde src/subbot-assets/.
 */
export function resolveLocalSubbotAssetPath(ref = '') {
    const str = String(ref || '').trim()
    if (!str.startsWith('local://')) return null
    const fileName = path.basename(str.slice('local://'.length))
    if (!fileName || fileName === '.' || fileName === '..') return null
    return path.join(SUBBOT_ASSETS_DIR, fileName)
}

export function loadSubbotAssetBuffer(ref = '') {
    const targetPath = resolveLocalSubbotAssetPath(ref)
    if (!targetPath) return null
    try {
        if (!fs.existsSync(targetPath)) return null
        const buf = fs.readFileSync(targetPath)
        return Buffer.isBuffer(buf) && buf.length > 0 ? buf : null
    } catch {
        return null
    }
}

export function saveLocalSubbotAsset(botNum, slot, buffer, ext = 'jpg') {
    fs.mkdirSync(SUBBOT_ASSETS_DIR, { recursive: true })
    const safeBot = String(botNum || 'bot').replace(/\D/g, '') || 'bot'
    const safeSlot = String(slot || 'banner').replace(/[^a-z0-9_-]/gi, '') || 'banner'
    const safeExt = String(ext || 'jpg').replace(/[^a-z0-9]/gi, '').toLowerCase() || 'jpg'
    const fileName = `${safeBot}_${safeSlot}_${Date.now()}.${safeExt}`
    const fullPath = path.join(SUBBOT_ASSETS_DIR, fileName)
    fs.writeFileSync(fullPath, buffer)
    return `local://${fileName}`
}

export function deleteLocalSubbotAsset(ref = '') {
    const targetPath = resolveLocalSubbotAssetPath(ref)
    if (!targetPath) return false
    try {
        if (fs.existsSync(targetPath)) {
            fs.unlinkSync(targetPath)
            return true
        }
    } catch {}
    return false
}

/**
 * Reemplaza las variables estáticas de `global` con getters
 * que leen del contexto asíncrono del subbot activo.
 */
export function setupGlobalGetters() {
    const originalValues = {}

    for (const key of CUSTOMIZABLE_GLOBALS) {
        if (key in global) {
            originalValues[key] = global[key]
        }

        Object.defineProperty(global, key, {
            get: () => {
                const store = botContext.getStore()
                if (store && store[key]) {
                    return store[key]
                }
                return originalValues[key]
            },
            set: (val) => {
                originalValues[key] = val
            },
            configurable: true,
            enumerable: true
        })
    }

    // Vincular packsticker / packsticker2 a packname / author cuando el subbot los personaliza
    for (const [aliasKey, storeKey] of [['packsticker', 'packname'], ['packsticker2', 'author']]) {
        if (aliasKey in global) {
            originalValues[aliasKey] = global[aliasKey]
        }
        Object.defineProperty(global, aliasKey, {
            get: () => {
                const store = botContext.getStore()
                if (store && store[storeKey]) {
                    return store[storeKey]
                }
                return originalValues[aliasKey]
            },
            set: (val) => {
                originalValues[aliasKey] = val
            },
            configurable: true,
            enumerable: true
        })
    }
}
