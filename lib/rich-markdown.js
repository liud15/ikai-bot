import { createHash } from 'crypto'
import { promises as fs } from 'fs'
import { tmpdir } from 'os'
import { join } from 'path'
import sharp from 'sharp'
import * as BaileysModule from 'baileys'
import { proto } from './simple.js'
import {
    BOT_JID,
    VERIFICATION_SIG_V1,
    VERIFICATION_CERTS_V1,
    makeUUID
} from './vansnowi-features.js'
import { patchBaileysForBotMetadata } from './meta-ai-html.js'
import uploadToEvogb from './uploadImage.js'

const Baileys = BaileysModule.default ? { ...BaileysModule, ...BaileysModule.default } : BaileysModule
const getUrlFromDirectPath = typeof Baileys.getUrlFromDirectPath === 'function'
    ? Baileys.getUrlFromDirectPath
    : (directPath) => `https://mmg.whatsapp.net${directPath}`

export const RICH_SUB = {
    GRID_IMAGE: 1,
    TEXT: 2,
    INLINE_IMAGE: 3,
    TABLE: 4,
    CODE: 5,
    DYNAMIC: 6,
    MAP: 7,
    LATEX: 8,
    CONTENT_ITEMS: 9
}

export const CODE_HL = {
    DEFAULT: 0,
    KEYWORD: 1,
    METHOD: 2,
    STRING: 3,
    NUMBER: 4,
    COMMENT: 5
}

const MAX_LATEX_CACHE = 200
const MAX_SUBMESSAGES_PER_MSG = 14
const MAX_TEXT_CHARS_PER_MSG = 3500
const MAX_IMAGE_WIDTH_PX = 860
const LATEX_FETCH_TIMEOUT_MS = 9000

const latexRenderCache = new Map()
const latexUrlCache = new Map()

// ══════════════════════════════════════════════════════════════════════════════
// CONVERSIÓN UNICODE PARA FÓRMULAS EN PROSA Y FALLBACK
// ══════════════════════════════════════════════════════════════════════════════

const SUPERSCRIPT_MAP = {
    '0': '⁰', '1': '¹', '2': '²', '3': '³', '4': '⁴', '5': '⁵', '6': '⁶', '7': '⁷', '8': '⁸', '9': '⁹',
    '+': '⁺', '-': '⁻', '=': '⁼', '(': '⁽', ')': '⁾',
    'a': 'ᵃ', 'b': 'ᵇ', 'c': 'ᶜ', 'd': 'ᵈ', 'e': 'ᵉ', 'f': 'ᶠ', 'g': 'ᵍ', 'h': 'ʰ', 'i': 'ⁱ', 'j': 'ʲ',
    'k': 'ᵏ', 'l': 'ˡ', 'm': 'ᵐ', 'n': 'ⁿ', 'o': 'ᵒ', 'p': 'ᵖ', 'r': 'ʳ', 's': 'ˢ', 't': 'ᵗ', 'u': 'ᵘ',
    'v': 'ᵛ', 'w': 'ʷ', 'x': 'ˣ', 'y': 'ʸ', 'z': 'ᶻ',
    'A': 'ᴬ', 'B': 'ᴮ', 'D': 'ᴰ', 'E': 'ᴱ', 'G': 'ᴳ', 'H': 'ᴴ', 'I': 'ᴵ', 'J': 'ᴶ', 'K': 'ᴷ', 'L': 'ᴸ',
    'M': 'ᴹ', 'N': 'ᴺ', 'O': 'ᴼ', 'P': 'ᴾ', 'R': 'ᴿ', 'T': 'ᵀ', 'U': 'ᵁ', 'V': 'ⱽ', 'W': 'ᵂ'
}

const SUBSCRIPT_MAP = {
    '0': '₀', '1': '₁', '2': '₂', '3': '₃', '4': '₄', '5': '₅', '6': '₆', '7': '₇', '8': '₈', '9': '₉',
    '+': '₊', '-': '₋', '=': '₌', '(': '₍', ')': '₎',
    'a': 'ₐ', 'e': 'ₑ', 'h': 'ₕ', 'i': 'ᵢ', 'j': 'ⱼ', 'k': 'ₖ', 'l': 'ₗ', 'm': 'ₘ', 'n': 'ₙ', 'o': 'ₒ',
    'p': 'ₚ', 'r': 'ᵣ', 's': 'ₛ', 't': 'ₜ', 'u': 'ᵤ', 'v': 'ᵥ', 'x': 'ₓ'
}

const LATEX_SYMBOLS = [
    ['\\Longleftrightarrow', '⇔'], ['\\iff', '⇔'],
    ['\\Longrightarrow', '⇒'], ['\\Rightarrow', '⇒'], ['\\implies', '⇒'],
    ['\\Leftarrow', '⇐'], ['\\longrightarrow', '→'], ['\\rightarrow', '→'], ['\\to', '→'],
    ['\\leftarrow', '←'], ['\\leftrightarrow', '↔'], ['\\mapsto', '↦'],
    ['\\varepsilon', 'ε'], ['\\vartheta', 'ϑ'], ['\\varphi', 'φ'],
    ['\\alpha', 'α'], ['\\beta', 'β'], ['\\gamma', 'γ'], ['\\delta', 'δ'], ['\\epsilon', 'ε'],
    ['\\zeta', 'ζ'], ['\\eta', 'η'], ['\\theta', 'θ'], ['\\iota', 'ι'], ['\\kappa', 'κ'],
    ['\\lambda', 'λ'], ['\\mu', 'μ'], ['\\nu', 'ν'], ['\\xi', 'ξ'], ['\\pi', 'π'],
    ['\\rho', 'ρ'], ['\\sigma', 'σ'], ['\\tau', 'τ'], ['\\upsilon', 'υ'], ['\\phi', 'φ'],
    ['\\chi', 'χ'], ['\\psi', 'ψ'], ['\\omega', 'ω'],
    ['\\Gamma', 'Γ'], ['\\Delta', 'Δ'], ['\\Theta', 'Θ'], ['\\Lambda', 'Λ'], ['\\Xi', 'Ξ'],
    ['\\Pi', 'Π'], ['\\Sigma', 'Σ'], ['\\Phi', 'Φ'], ['\\Psi', 'Ψ'], ['\\Omega', 'Ω'],
    ['\\mathbb{R}', 'ℝ'], ['\\mathbb{N}', 'ℕ'], ['\\mathbb{Z}', 'ℤ'], ['\\mathbb{Q}', 'ℚ'], ['\\mathbb{C}', 'ℂ'],
    ['\\partial', '∂'], ['\\nabla', '∇'], ['\\infty', '∞'], ['\\sum', '∑'], ['\\prod', '∏'],
    ['\\iiint', '∭'], ['\\iint', '∬'], ['\\oint', '∮'], ['\\int', '∫'],
    ['\\pm', '±'], ['\\mp', '∓'], ['\\cdot', '·'], ['\\times', '×'], ['\\div', '÷'],
    ['\\neq', '≠'], ['\\ne', '≠'], ['\\leq', '≤'], ['\\le', '≤'], ['\\geq', '≥'], ['\\ge', '≥'],
    ['\\approx', '≈'], ['\\equiv', '≡'], ['\\propto', '∝'], ['\\sim', '∼'],
    ['\\forall', '∀'], ['\\exists', '∃'], ['\\notin', '∉'], ['\\in', '∈'],
    ['\\subseteq', '⊆'], ['\\subset', '⊂'], ['\\cup', '∪'], ['\\cap', '∩'], ['\\emptyset', '∅'],
    ['\\perp', '⊥'], ['\\parallel', '∥'], ['\\angle', '∠'], ['\\degree', '°'],
    ['\\ldots', '…'], ['\\cdots', '⋯'], ['\\dots', '…'],
    ['\\,', ' '], ['\\;', ' '], ['\\:', ' '], ['\\!', ''], ['\\quad', '  '], ['\\qquad', '    ']
]

function mapScriptChars(str, table, fallbackPrefix) {
    const clean = str.trim()
    if (!clean) return ''
    let mapped = ''
    for (const ch of clean) {
        if (table[ch]) {
            mapped += table[ch]
        } else {
            return `${fallbackPrefix}${clean.length > 1 ? `(${clean})` : clean}`
        }
    }
    return mapped
}

/**
 * Lee un argumento entre llaves balanced `{...}` a partir de un índice.
 */
function readBraceGroup(str, startIdx) {
    if (str[startIdx] !== '{') return null
    let depth = 0
    for (let i = startIdx; i < str.length; i++) {
        if (str[i] === '{' && str[i - 1] !== '\\') depth++
        else if (str[i] === '}' && str[i - 1] !== '\\') {
            depth--
            if (depth === 0) {
                return {
                    content: str.slice(startIdx + 1, i),
                    nextIdx: i + 1
                }
            }
        }
    }
    return null
}

function replaceFractions(input) {
    let out = input
    const cmdPattern = /\\(?:d|t|c)?frac\s*\{/g
    let guard = 0
    while (guard++ < 30) {
        cmdPattern.lastIndex = 0
        const m = cmdPattern.exec(out)
        if (!m) break
        const numGroup = readBraceGroup(out, m.index + m[0].length - 1)
        if (!numGroup) break
        let restIdx = numGroup.nextIdx
        while (restIdx < out.length && /\s/.test(out[restIdx])) restIdx++
        const denGroup = readBraceGroup(out, restIdx)
        if (!denGroup) break

        const num = numGroup.content.trim()
        const den = denGroup.content.trim()
        const needsNumParens = /[+\-*/=]/.test(num) && !/^\([^)]*\)$/.test(num)
        const needsDenParens = /[+\-*/=]/.test(den) && !/^\([^)]*\)$/.test(den)
        const formatted = `${needsNumParens ? `(${num})` : num}/${needsDenParens ? `(${den})` : den}`
        out = out.slice(0, m.index) + formatted + out.slice(denGroup.nextIdx)
    }
    return out
}

function replaceRoots(input) {
    let out = input
    const cmdPattern = /\\sqrt(?:\[([^\]]+)\])?\s*\{/g
    let guard = 0
    while (guard++ < 20) {
        cmdPattern.lastIndex = 0
        const m = cmdPattern.exec(out)
        if (!m) break
        const argGroup = readBraceGroup(out, m.index + m[0].length - 1)
        if (!argGroup) break
        const rootIdx = m[1] ? mapScriptChars(m[1], SUPERSCRIPT_MAP, '') : ''
        const inner = argGroup.content.trim()
        const formatted = inner.length <= 2 ? `${rootIdx}√${inner}` : `${rootIdx}√(${inner})`
        out = out.slice(0, m.index) + formatted + out.slice(argGroup.nextIdx)
    }
    return out
}

/**
 * Convierte una expresión LaTeX en Unicode legible para prosa o fallback plano.
 */
export function latexToUnicode(expr = '') {
    let s = String(expr || '').trim()
    if (!s) return ''

    s = s.replace(/\\left\s*/g, '').replace(/\\right\s*/g, '')
    s = s.replace(/\\(?:text|mathrm|mathbf|mathit|operatorname|boldsymbol|mathcal|displaystyle)\{([^{}]*)\}/g, '$1')
    s = replaceFractions(s)
    s = replaceRoots(s)

    for (const [token, unicode] of LATEX_SYMBOLS) {
        if (s.includes(token)) {
            s = s.split(token).join(unicode)
        }
    }

    s = s.replace(/\\(?:sin|cos|tan|cot|sec|csc|sinh|cosh|tanh|ln|log|exp|lim|sup|inf|max|min|det|dim|ker|arg|deg|mod)\b/g, m => m.slice(1))
    s = s.replace(/\\begin\{[^{}]+\}|\\end\{[^{}]+\}/g, '')
    s = s.replace(/\\\\/g, '\n')

    // Superíndices y subíndices con llaves o token simple
    s = s.replace(/\^\{([^{}]+)\}/g, (_, inner) => mapScriptChars(inner, SUPERSCRIPT_MAP, '^'))
    s = s.replace(/\^([a-zA-Z0-9+\-=()])/g, (_, ch) => SUPERSCRIPT_MAP[ch] || `^${ch}`)
    s = s.replace(/_\{([^{}]+)\}/g, (_, inner) => mapScriptChars(inner, SUBSCRIPT_MAP, '_'))
    s = s.replace(/_([a-zA-Z0-9+\-=()])/g, (_, ch) => SUBSCRIPT_MAP[ch] || `_${ch}`)

    s = s.replace(/\\([{}_#$%&])/g, '$1')
    s = s.replace(/[ \t]{2,}/g, ' ')
    return s.trim()
}

// ══════════════════════════════════════════════════════════════════════════════
// RENDERER LATEX -> SVG -> PNG + UPLOAD WHATSAPP MMG / CDN
// ══════════════════════════════════════════════════════════════════════════════

function setBoundedCache(map, key, val) {
    if (map.size >= MAX_LATEX_CACHE) {
        const oldestKey = map.keys().next().value
        if (oldestKey !== undefined) map.delete(oldestKey)
    }
    map.set(key, val)
}

function normalizeLatexExpr(expr = '') {
    return String(expr || '')
        .replace(/^\$\$([\s\S]*)\$\$$/, '$1')
        .replace(/^\\\[([\s\S]*)\\\]$/, '$1')
        .replace(/^\$([\s\S]*)\$$/, '$1')
        .replace(/^\\\(([\s\S]*)\\\)$/, '$1')
        .trim()
}

function parseSvgViewBox(svg) {
    const vbMatch = svg.match(/viewBox=["']\s*([-0-9.eE]+)[,\s]+([-0-9.eE]+)[,\s]+([-0-9.eE]+)[,\s]+([-0-9.eE]+)\s*["']/i)
    if (vbMatch) {
        const x = Number(vbMatch[1]) || 0
        const y = Number(vbMatch[2]) || 0
        const w = Number(vbMatch[3]) || 0
        const h = Number(vbMatch[4]) || 0
        if (w > 0 && h > 0) return { x, y, w, h }
    }
    const wMatch = svg.match(/\bwidth=["']([0-9.]+)/i)
    const hMatch = svg.match(/\bheight=["']([0-9.]+)/i)
    const w = Number(wMatch?.[1]) || 120
    const h = Number(hMatch?.[1]) || 40
    return { x: 0, y: 0, w, h }
}

/**
 * Envuelve el SVG de CodeCogs en una tarjeta oscura elegante (compatible en modo claro y oscuro)
 * y re-colorea trazos/textos a blanco nítido `#F1F5F9`.
 */
function styleLatexSvgForWhatsApp(rawSvg) {
    const { x, y, w, h } = parseSvgViewBox(rawSvg)
    const innerContent = rawSvg
        .replace(/^[\s\S]*?<svg[^>]*>/i, '')
        .replace(/<\/svg>\s*$/i, '')
        .replace(/\bfill=(["'])currentColor\1/gi, 'fill="#F1F5F9"')
        .replace(/\bstroke=(["'])currentColor\1/gi, 'stroke="#F1F5F9"')

    const padX = Math.max(18, Math.min(34, w * 0.16))
    const padY = Math.max(12, Math.min(22, h * 0.24))
    const totalW = +(w + padX * 2).toFixed(2)
    const totalH = +(h + padY * 2).toFixed(2)
    const radius = +(Math.min(14, Math.max(8, totalH * 0.18))).toFixed(2)

    const targetScale = totalW > 0 ? Math.min(3.4, Math.max(2.0, 420 / totalW)) : 2.5
    const outW = Math.round(totalW * targetScale)
    const outH = Math.round(totalH * targetScale)

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${totalW} ${totalH}" width="${outW}" height="${outH}">
  <rect x="0.75" y="0.75" width="${(totalW - 1.5).toFixed(2)}" height="${(totalH - 1.5).toFixed(2)}" rx="${radius}" ry="${radius}" fill="#162026" fill-opacity="0.96" stroke="#2A3942" stroke-width="1.1"/>
  <g transform="translate(${(padX - x).toFixed(2)}, ${(padY - y).toFixed(2)})" fill="#F1F5F9" color="#F1F5F9">
    ${innerContent}
  </g>
</svg>`
}

async function fetchWithTimeout(url, timeoutMs = LATEX_FETCH_TIMEOUT_MS) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
        return await fetch(url, {
            signal: controller.signal,
            headers: { 'User-Agent': 'IkaiBot-MD/2.0' }
        })
    } finally {
        clearTimeout(timer)
    }
}

/**
 * Renderiza una expresión LaTeX a Buffer PNG nítido en memoria usando CodeCogs SVG + sharp.
 * @param {string} rawExpr
 * @returns {Promise<{ buffer: Buffer, width: number, height: number, fontHeight: number }>}
 */
export async function renderLatexToPng(rawExpr) {
    const expr = normalizeLatexExpr(rawExpr)
    if (!expr) throw new Error('Expresión LaTeX vacía')

    const cached = latexRenderCache.get(expr)
    if (cached) return cached

    // 1. Primario: SVG vectorial desde CodeCogs + estilizado y rasterización con sharp
    try {
        const svgUrl = `https://latex.codecogs.com/svg.image?${encodeURIComponent(expr)}`
        const res = await fetchWithTimeout(svgUrl)
        if (res.ok) {
            const svgText = await res.text()
            if (svgText.includes('<svg') && (svgText.includes('<path') || svgText.includes('<use') || svgText.includes('<rect'))) {
                const styledSvg = styleLatexSvgForWhatsApp(svgText)
                const rendered = await sharp(Buffer.from(styledSvg), { density: 220 })
                    .resize({ width: MAX_IMAGE_WIDTH_PX, fit: 'inside', withoutEnlargement: true })
                    .png({ compressionLevel: 8 })
                    .toBuffer({ resolveWithObject: true })

                const result = {
                    buffer: rendered.data,
                    width: rendered.info.width,
                    height: rendered.info.height,
                    fontHeight: Math.round(Math.min(83.333333, Math.max(28, rendered.info.height * 0.42)) * 1000) / 1000
                }
                setBoundedCache(latexRenderCache, expr, result)
                return result
            }
        }
    } catch (_) {
        // Fallback abajo a PNG directo
    }

    // 2. Fallback: PNG directo de CodeCogs montado sobre cápsula oscura con sharp
    const pngUrl = `https://latex.codecogs.com/png.image?${encodeURIComponent(`\\dpi{220}\\color{White}${expr}`)}`
    const pngRes = await fetchWithTimeout(pngUrl)
    if (!pngRes.ok) {
        throw new Error(`CodeCogs PNG HTTP ${pngRes.status}`)
    }
    const rawBuf = Buffer.from(await pngRes.arrayBuffer())
    const meta = await sharp(rawBuf).metadata()
    const w = Math.min(MAX_IMAGE_WIDTH_PX - 40, meta.width || 280)
    const h = meta.height || 80
    const padX = 24
    const padY = 14
    const bgW = w + padX * 2
    const bgH = h + padY * 2
    const bgSvg = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${bgW}" height="${bgH}">
            <rect x="1" y="1" width="${bgW - 2}" height="${bgH - 2}" rx="12" ry="12" fill="#162026" stroke="#2A3942" stroke-width="1.2"/>
        </svg>`
    )

    const resizedFormula = meta.width > MAX_IMAGE_WIDTH_PX - 40
        ? await sharp(rawBuf).resize({ width: MAX_IMAGE_WIDTH_PX - 40, fit: 'inside' }).png().toBuffer()
        : rawBuf

    const composited = await sharp(bgSvg)
        .composite([{ input: resizedFormula, gravity: 'center' }])
        .png({ compressionLevel: 8 })
        .toBuffer({ resolveWithObject: true })

    const result = {
        buffer: composited.data,
        width: composited.info.width,
        height: composited.info.height,
        fontHeight: Math.round(Math.min(83.333333, Math.max(28, composited.info.height * 0.42)) * 1000) / 1000
    }
    setBoundedCache(latexRenderCache, expr, result)
    return result
}

async function uploadBufferToWhatsAppMmg(buffer, waUploadToServer) {
    const sha256B64 = createHash('sha256').update(buffer).digest('base64')
    const tmpPath = join(tmpdir(), `ikai_latex_${Date.now()}_${Math.random().toString(36).slice(2, 8)}.png`)
    await fs.writeFile(tmpPath, buffer)
    try {
        // 'product-catalog-image' sube sin cifrado a mmg.whatsapp.net (usado por Baileys business.js)
        let uploaded
        try {
            uploaded = await waUploadToServer(tmpPath, {
                mediaType: 'product-catalog-image',
                fileEncSha256B64: sha256B64,
                timeoutMs: 25_000
            })
        } catch (_) {
            uploaded = await waUploadToServer(tmpPath, {
                mediaType: 'image',
                fileEncSha256B64: sha256B64,
                timeoutMs: 25_000
            })
        }
        const url = uploaded?.mediaUrl || (uploaded?.directPath ? getUrlFromDirectPath(uploaded.directPath) : '')
        if (!url) throw new Error('WhatsApp CDN no devolvió URL de imagen')
        return url
    } finally {
        await fs.unlink(tmpPath).catch(() => {})
    }
}

/**
 * Renderiza y sube una fórmula LaTeX a WhatsApp CDN (`mmg.whatsapp.net`) o fallback CDN público.
 */
export async function resolveLatexExpressionMedia(conn, rawExpr) {
    const expr = normalizeLatexExpr(rawExpr)
    const botKey = String(conn?.user?.id || conn?.user?.jid || 'default').split(':')[0]
    const cacheKey = `${botKey}::${expr}`
    const cachedUrlEntry = latexUrlCache.get(cacheKey)
    if (cachedUrlEntry) return cachedUrlEntry

    const { buffer, width, height, fontHeight } = await renderLatexToPng(expr)

    let url = ''
    if (typeof conn?.waUploadToServer === 'function') {
        try {
            url = await uploadBufferToWhatsAppMmg(buffer, conn.waUploadToServer)
        } catch (_) {}
    }

    if (!url) {
        try {
            url = await uploadToEvogb(buffer)
        } catch (_) {}
    }

    if (!url) {
        url = `https://latex.codecogs.com/png.image?${encodeURIComponent(`\\dpi{220}\\color{White}${expr}`)}`
    }

    const entry = { latexExpression: expr, url, width, height, fontHeight }
    setBoundedCache(latexUrlCache, cacheKey, entry)
    return entry
}

// ══════════════════════════════════════════════════════════════════════════════
// TOKENIZER MULTI-LENGUAJE PARA BLOQUES DE CÓDIGO
// ══════════════════════════════════════════════════════════════════════════════

const LANG_KEYWORDS = {
    js: new Set(['import', 'export', 'from', 'default', 'as', 'const', 'let', 'var', 'function', 'class', 'extends', 'new', 'return', 'if', 'else', 'for', 'while', 'do', 'switch', 'case', 'break', 'continue', 'try', 'catch', 'finally', 'throw', 'async', 'await', 'yield', 'typeof', 'instanceof', 'in', 'of', 'true', 'false', 'null', 'undefined', 'this', 'super']),
    py: new Set(['import', 'from', 'as', 'def', 'class', 'return', 'if', 'elif', 'else', 'for', 'while', 'break', 'continue', 'try', 'except', 'finally', 'raise', 'with', 'yield', 'lambda', 'pass', 'True', 'False', 'None', 'and', 'or', 'not', 'in', 'is', 'async', 'await', 'self', 'print']),
    sql: new Set(['SELECT', 'FROM', 'WHERE', 'INSERT', 'INTO', 'VALUES', 'UPDATE', 'SET', 'DELETE', 'CREATE', 'TABLE', 'ALTER', 'DROP', 'JOIN', 'LEFT', 'RIGHT', 'INNER', 'ON', 'AS', 'ORDER', 'BY', 'GROUP', 'HAVING', 'LIMIT', 'AND', 'OR', 'NOT', 'NULL', 'PRIMARY', 'KEY']),
    sh: new Set(['if', 'then', 'else', 'elif', 'fi', 'for', 'do', 'done', 'while', 'case', 'esac', 'function', 'return', 'export', 'local', 'echo', 'cd', 'exit', 'true', 'false'])
}

const LANG_ALIAS = {
    javascript: 'js', js: 'js', typescript: 'js', ts: 'js', jsx: 'js', tsx: 'js', java: 'js', c: 'js', cpp: 'js', 'c++': 'js', csharp: 'js', cs: 'js', go: 'js', rust: 'js', rs: 'js', php: 'js',
    python: 'py', py: 'py',
    sql: 'sql', postgres: 'sql', mysql: 'sql', sqlite: 'sql',
    bash: 'sh', sh: 'sh', shell: 'sh', zsh: 'sh', powershell: 'sh', ps1: 'sh'
}

export function tokenizeCode(codeStr = '', language = 'text') {
    const langKey = LANG_ALIAS[String(language || '').toLowerCase()] || null
    const keywords = langKey ? LANG_KEYWORDS[langKey] : null
    const lines = String(codeStr || '').split('\n')
    const blocks = []

    const pushMerged = (highlightType, codeContent) => {
        if (!codeContent) return
        const prev = blocks[blocks.length - 1]
        if (prev && prev.highlightType === highlightType) {
            prev.codeContent += codeContent
        } else {
            blocks.push({ highlightType, codeContent })
        }
    }

    const tokenRe = /(\/\/.*$|--\s.*$|#.*$)|("(?:[^"\\]|\\.)*"|'(?:[^'\\]|\\.)*'|`(?:[^`\\]|\\.)*`)|(\b\d+(?:\.\d+)?\b)|(\b[a-zA-Z_$][\w$]*\b)|(\s+|[^\s\w$"'`]+)/g

    for (let li = 0; li < lines.length; li++) {
        const line = lines[li]
        const nl = li === lines.length - 1 ? '' : '\n'
        const trimmed = line.trim()

        if (!trimmed) {
            pushMerged(CODE_HL.DEFAULT, line + nl)
            continue
        }

        if (trimmed.startsWith('//') || (langKey === 'py' && trimmed.startsWith('#')) || (langKey === 'sh' && trimmed.startsWith('#')) || (langKey === 'sql' && trimmed.startsWith('--'))) {
            pushMerged(CODE_HL.COMMENT, line + nl)
            continue
        }

        tokenRe.lastIndex = 0
        let match
        let cursor = 0
        while ((match = tokenRe.exec(line)) !== null) {
            if (match.index > cursor) {
                pushMerged(CODE_HL.DEFAULT, line.slice(cursor, match.index))
            }
            const val = match[0]
            if (match[1]) {
                pushMerged(CODE_HL.COMMENT, val)
            } else if (match[2]) {
                pushMerged(CODE_HL.STRING, val)
            } else if (match[3]) {
                pushMerged(CODE_HL.NUMBER, val)
            } else if (match[4]) {
                const lookup = langKey === 'sql' ? val.toUpperCase() : val
                const nextChar = line[match.index + val.length]
                if (keywords?.has(lookup)) {
                    pushMerged(CODE_HL.KEYWORD, val)
                } else if (nextChar === '(') {
                    pushMerged(CODE_HL.METHOD, val)
                } else {
                    pushMerged(CODE_HL.DEFAULT, val)
                }
            } else {
                pushMerged(CODE_HL.DEFAULT, val)
            }
            cursor = tokenRe.lastIndex
        }
        if (cursor < line.length) {
            pushMerged(CODE_HL.DEFAULT, line.slice(cursor))
        }
        if (nl) pushMerged(CODE_HL.DEFAULT, nl)
    }

    return blocks.length ? blocks : [{ highlightType: CODE_HL.DEFAULT, codeContent: String(codeStr || '') }]
}

// ══════════════════════════════════════════════════════════════════════════════
// PARSER MARKDOWN + LATEX -> BLOQUES ESTRUCTURADOS
// ══════════════════════════════════════════════════════════════════════════════

const COMPLEX_INLINE_LATEX_RE = /\\(?:d?frac|tfrac|cfrac|int|iint|iiint|oint|sum|prod|lim|binom|begin\{|sqrt\{|matrix|pmatrix|bmatrix|cases|aligned|partial|stackrel)/

function isLikelyCurrencyRange(textSegment, openDollarIdx, closeDollarIdx) {
    const inside = textSegment.slice(openDollarIdx + 1, closeDollarIdx)
    const afterOpen = textSegment[openDollarIdx + 1]
    const beforeClose = textSegment[closeDollarIdx - 1]
    if (!inside || !inside.trim()) return true
    if (/\s/.test(afterOpen) || /\s/.test(beforeClose)) return true
    if (/\n/.test(inside)) return true
    if (/^\d[\d.,]*$/.test(inside.trim())) return true
    if (/\d\s+\S/.test(inside) && !/[=+\-*/^_\\<>]|^[a-zA-Z]/.test(inside)) return true
    return false
}

/**
 * Reemplaza $inline$ o \(inline\) en un fragmento de prosa:
 * expresiones simples -> Unicode fluido; expresiones complejas -> tokens @@LATEX_BLOCK_i@@ para submessages.
 */
function processInlineLatexInProse(prose, promotedLatex) {
    const inlineCodes = []
    let work = String(prose || '').replace(/`([^`\n]+)`/g, (full) => {
        const key = `@@INLINECODE_${inlineCodes.length}@@`
        inlineCodes.push(full)
        return key
    })

    const promoteOrUnicode = (exprRaw) => {
        const clean = normalizeLatexExpr(exprRaw)
        if (!clean) return ''
        if (COMPLEX_INLINE_LATEX_RE.test(clean)) {
            const idx = promotedLatex.length
            promotedLatex.push(clean)
            return `\n@@PROMOTED_LATEX_${idx}@@\n`
        }
        return latexToUnicode(clean)
    }

    // Inline \( ... \)
    work = work.replace(/\\\((.+?)\\\)/gs, (_, inner) => promoteOrUnicode(inner))

    // Inline $...$ (evitando $$...$$ y precios como $100 y $200)
    let out = ''
    let i = 0
    while (i < work.length) {
        if (work[i] === '$' && work[i - 1] !== '\\' && work[i + 1] !== '$') {
            let end = -1
            for (let j = i + 1; j < work.length; j++) {
                if (work[j] === '\n') break
                if (work[j] === '$' && work[j - 1] !== '\\' && work[j + 1] !== '$') {
                    end = j
                    break
                }
            }
            if (end !== -1 && !isLikelyCurrencyRange(work, i, end)) {
                const rawExpr = work.slice(i + 1, end)
                out += promoteOrUnicode(rawExpr)
                i = end + 1
                continue
            }
        }
        out += work[i]
        i++
    }

    return out.replace(/@@INLINECODE_(\d+)@@/g, (_, idx) => inlineCodes[Number(idx)] ?? '')
}

function splitProseAndTables(segmentText) {
    const lines = segmentText.split('\n')
    const blocks = []
    let proseLines = []

    const flushProse = () => {
        const joined = proseLines.join('\n').trim()
        if (joined) blocks.push({ type: 'text', text: joined })
        proseLines = []
    }

    const isTableSep = (line) => /^\s*\|?(?:\s*:?-{2,}:?\s*\|)+\s*(?::?-{2,}:?\s*)?\|?\s*$/.test(line)
    const parseTableRow = (line) => {
        let trimmed = line.trim()
        if (trimmed.startsWith('|')) trimmed = trimmed.slice(1)
        if (trimmed.endsWith('|')) trimmed = trimmed.slice(0, -1)
        return trimmed.split('|').map(cell => processInlineLatexInCell(cell.trim()))
    }

    let i = 0
    while (i < lines.length) {
        const cur = lines[i]
        const next = lines[i + 1]
        if (cur && next && cur.includes('|') && isTableSep(next)) {
            const headers = parseTableRow(cur)
            if (headers.length >= 2) {
                let tableTitle = 'Tabla'
                if (proseLines.length > 0) {
                    const lastLine = proseLines[proseLines.length - 1].trim()
                    const headingMatch = lastLine.match(/^(?:#{1,6}\s+|\*\*)([^*#\n]{2,50}?)(?:\*\*)?:?$/)
                    if (headingMatch) {
                        tableTitle = headingMatch[1].replace(/[:\s]+$/, '').trim()
                        proseLines.pop()
                    }
                }
                flushProse()
                const rows = []
                i += 2
                while (i < lines.length && lines[i].includes('|') && lines[i].trim()) {
                    const row = parseTableRow(lines[i])
                    while (row.length < headers.length) row.push('')
                    rows.push(row.slice(0, headers.length))
                    i++
                }
                blocks.push({ type: 'table', title: tableTitle, headers, rows })
                continue
            }
        }
        proseLines.push(cur)
        i++
    }

    flushProse()
    return blocks
}

function processInlineLatexInCell(cellText) {
    return String(cellText || '')
        .replace(/\\\((.+?)\\\)/g, (_, inner) => latexToUnicode(inner))
        .replace(/\$([^$\n]+)\$/g, (_, inner) => latexToUnicode(inner))
        .replace(/\*\*(.+?)\*\*/g, '$1')
        .trim()
}

function splitPromotedLatexMarkers(text, promotedLatex) {
    const parts = text.split(/(@@PROMOTED_LATEX_\d+@@)/g)
    const out = []
    for (const part of parts) {
        const m = part.match(/^@@PROMOTED_LATEX_(\d+)@@$/)
        if (m) {
            const expr = promotedLatex[Number(m[1])]
            if (expr) {
                out.push({ type: 'latex', expr, fallbackText: latexToUnicode(expr) })
            }
        } else if (part.trim()) {
            out.push(...splitProseAndTables(part))
        }
    }
    return out
}

/**
 * Parsea respuesta Markdown con código, tablas y fórmulas LaTeX en bloques ordenados.
 * @param {string} markdown
 * @returns {Array<{ type: 'text'|'latex'|'table'|'code', [k: string]: any }>}
 */
export function parseMarkdownToBlocks(markdown = '') {
    const raw = String(markdown || '').replace(/\r\n?/g, '\n').trim()
    if (!raw) return []

    // 1. Aislar bloques ```lang ... ``` para no alterar código como LaTeX o tablas
    const codeTokens = []
    const withCodeTokens = raw.replace(/```([a-zA-Z0-9_+#.-]*)[ \t]*\n([\s\S]*?)```/g, (_, lang, code) => {
        const key = `@@CODE_BLOCK_${codeTokens.length}@@`
        codeTokens.push({ language: (lang || 'text').toLowerCase(), code: code.replace(/\n$/, '') })
        return `\n${key}\n`
    })

    // 2. Extraer bloques LaTeX de pantalla: $$...$$, \[...\], \begin{eq/align/cases/matrix}...
    const displayLatex = []
    const storeDisplay = (exprRaw) => {
        const clean = normalizeLatexExpr(exprRaw)
        if (!clean) return ''
        const key = `@@DISPLAY_LATEX_${displayLatex.length}@@`
        displayLatex.push(clean)
        return `\n${key}\n`
    }

    let stage = withCodeTokens
        .replace(/\$\$([\s\S]+?)\$\$/g, (_, body) => storeDisplay(body))
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, body) => storeDisplay(body))
        .replace(/\\begin\{(equation\*?|align\*?|aligned|gather\*?|multline\*?|cases|pmatrix|bmatrix|vmatrix|matrix)\}([\s\S]+?)\\end\{\1\}/g, full => storeDisplay(full))

    // 3. Separar por código y display LaTeX, procesando prosa (inline math + tablas) en el medio
    const tokenSplit = stage.split(/(@@CODE_BLOCK_\d+@@|@@DISPLAY_LATEX_\d+@@)/g)
    const blocks = []

    for (const piece of tokenSplit) {
        if (!piece) continue
        const codeMatch = piece.match(/^@@CODE_BLOCK_(\d+)@@$/)
        if (codeMatch) {
            const c = codeTokens[Number(codeMatch[1])]
            if (c) blocks.push({ type: 'code', language: c.language, code: c.code })
            continue
        }

        const latexMatch = piece.match(/^@@DISPLAY_LATEX_(\d+)@@$/)
        if (latexMatch) {
            const expr = displayLatex[Number(latexMatch[1])]
            if (expr) {
                blocks.push({ type: 'latex', expr, fallbackText: latexToUnicode(expr) })
            }
            continue
        }

        const promotedLatex = []
        const proseWithInlineHandled = processInlineLatexInProse(piece, promotedLatex)
        blocks.push(...splitPromotedLatexMarkers(proseWithInlineHandled, promotedLatex))
    }

    // Consolidar bloques de texto adyacentes si quedaron separados por espacios
    const merged = []
    for (const blk of blocks) {
        const prev = merged[merged.length - 1]
        if (blk.type === 'text' && prev?.type === 'text') {
            prev.text = `${prev.text}\n\n${blk.text}`.trim()
        } else {
            merged.push(blk)
        }
    }
    return merged
}

/**
 * Convierte texto Markdown + LaTeX a formato plano compatible con WhatsApp clásico (fallback).
 */
export function markdownToWhatsAppFallback(markdown = '') {
    const blocks = parseMarkdownToBlocks(markdown)
    if (!blocks.length) return String(markdown || '')

    return blocks.map(blk => {
        if (blk.type === 'latex') {
            return `📐 *${blk.fallbackText || blk.expr}*`
        }
        if (blk.type === 'code') {
            return `\`\`\`\n${blk.code}\n\`\`\``
        }
        if (blk.type === 'table') {
            const head = blk.title && blk.title !== 'Tabla' ? `*${blk.title}*\n` : ''
            const rows = [blk.headers, ...blk.rows].map(r => `│ ${r.join(' │ ')} │`)
            return `${head}${rows.join('\n')}`
        }
        return String(blk.text || '')
            .replace(/^#{1,6}\s+(.+)$/gm, '*$1*')
            .replace(/\*\*(.+?)\*\*/g, '*$1*')
            .replace(/==(.+?)==/g, '*$1*')
            .replace(/~~(.+?)~~/g, '~$1~')
    }).join('\n\n').trim()
}

// ══════════════════════════════════════════════════════════════════════════════
// CONSTRUCCIÓN DE PAYLOAD `botForwardedMessage -> richResponseMessage` Y ENVÍO
// ══════════════════════════════════════════════════════════════════════════════

function chunkRichBlocks(blocks) {
    const chunks = []
    let current = []
    let charCount = 0

    for (const blk of blocks) {
        const blkLen = blk.type === 'text'
            ? blk.text.length
            : blk.type === 'code'
                ? blk.code.length + 60
                : blk.type === 'table'
                    ? JSON.stringify(blk.rows).length + 60
                    : (blk.expr?.length || 40) + 80

        if (current.length > 0 && (current.length >= MAX_SUBMESSAGES_PER_MSG || charCount + blkLen > MAX_TEXT_CHARS_PER_MSG)) {
            chunks.push(current)
            current = []
            charCount = 0
        }

        if (blk.type === 'text' && blk.text.length > MAX_TEXT_CHARS_PER_MSG) {
            const paragraphs = blk.text.split('\n\n')
            let acc = ''
            for (const p of paragraphs) {
                if (acc && acc.length + p.length + 2 > MAX_TEXT_CHARS_PER_MSG) {
                    current.push({ type: 'text', text: acc.trim() })
                    chunks.push(current)
                    current = []
                    charCount = 0
                    acc = p
                } else {
                    acc = acc ? `${acc}\n\n${p}` : p
                }
            }
            if (acc.trim()) {
                current.push({ type: 'text', text: acc.trim() })
                charCount += acc.length
            }
            continue
        }

        current.push(blk)
        charCount += blkLen
    }

    if (current.length > 0) chunks.push(current)
    return chunks
}

function buildUnifiedSectionsForChunk(submessages) {
    const sections = []
    let latexEntityIdx = 0

    for (const sm of submessages) {
        if (sm.messageType === RICH_SUB.TEXT && sm.messageText) {
            sections.push({
                view_model: {
                    __typename: 'GenAISingleLayoutViewModel',
                    primitive: {
                        __typename: 'GenAIMarkdownTextUXPrimitive',
                        text: sm.messageText
                    }
                }
            })
        } else if (sm.messageType === RICH_SUB.LATEX && sm.latexMetadata?.expressions?.length) {
            const inlineEntities = []
            const tags = []
            for (const expr of sm.latexMetadata.expressions) {
                const key = `LATEX_${latexEntityIdx++}`
                const fallback = latexToUnicode(expr.latexExpression) || 'formula'
                tags.push(`{{${key}}}${fallback}{{/${key}}}`)
                if (expr.url) {
                    inlineEntities.push({
                        __typename: 'GenAITextInlineEntity',
                        key,
                        metadata: {
                            __typename: 'GenAILatexItem',
                            latex_expression: expr.latexExpression,
                            font_height: expr.fontHeight || 48,
                            padding: 8,
                            latex_image: {
                                __typename: 'GenAIMediaItem',
                                mime_type: 'image/png',
                                url: expr.url,
                                url_fallback: expr.url,
                                width: expr.width || 400,
                                height: expr.height || 120,
                                expiration_timestamp_ms: Date.now() + 30 * 86400_000
                            }
                        }
                    })
                }
            }

            if (inlineEntities.length) {
                sections.push({
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIMarkdownTextUXPrimitive',
                            text: tags.join('\n'),
                            inline_entities: inlineEntities
                        }
                    }
                })
            } else if (sm.latexMetadata.text) {
                sections.push({
                    view_model: {
                        __typename: 'GenAISingleLayoutViewModel',
                        primitive: {
                            __typename: 'GenAIMarkdownTextUXPrimitive',
                            text: `📐 \`${sm.latexMetadata.text}\``
                        }
                    }
                })
            }
        }
    }

    return sections
}

/**
 * Construye el proto.Message completo para un chunk de bloques ricos ya resueltos.
 */
export function buildRichMarkdownProtoMessage(submessages, {
    quoted = null,
    disclaimer = 'IkaiBot ✦ IA',
    mentions = [],
    botJid = BOT_JID
} = {}) {
    patchBaileysForBotMetadata(proto)

    const unifiedSections = buildUnifiedSectionsForChunk(submessages)
    const unifiedBuf = unifiedSections.length
        ? Buffer.from(JSON.stringify({ response_id: makeUUID(), sections: unifiedSections }))
        : null

    const quotedCtx = quoted?.key?.id
        ? {
            stanzaId: quoted.key.id,
            participant: quoted.key.participant || quoted.sender || quoted.key.remoteJid || '',
            quotedMessage: quoted.message || {}
        }
        : {}

    const innerMessage = proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1,
            submessages,
            ...(unifiedBuf ? { unifiedResponse: { data: unifiedBuf } } : {}),
            contextInfo: {
                ...quotedCtx,
                ...(Array.isArray(mentions) && mentions.length ? { mentionedJid: mentions } : {}),
                forwardingScore: 1,
                isForwarded: true,
                forwardedAiBotMessageInfo: { botJid },
                forwardOrigin: 4,
                quotedType: 0
            }
        }
    })

    return proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: disclaimer,
                botResponseId: makeUUID(),
                verificationMetadata: {
                    proofs: [{
                        version: 1,
                        useCase: 1,
                        signature: VERIFICATION_SIG_V1,
                        certificateChain: VERIFICATION_CERTS_V1
                    }]
                }
            }
        },
        botForwardedMessage: {
            message: innerMessage,
            contextInfo: quotedCtx
        }
    })
}

/**
 * Resuelve fórmulas LaTeX únicas de un conjunto de bloques y construye submessages.
 */
async function resolveLatexMediaMap(conn, blocks) {
    const uniqueExprs = [...new Set(blocks.filter(b => b.type === 'latex').map(b => normalizeLatexExpr(b.expr)).filter(Boolean))]
    const mediaByExpr = new Map()

    if (uniqueExprs.length > 0) {
        await Promise.all(uniqueExprs.map(async (expr) => {
            try {
                const media = await resolveLatexExpressionMedia(conn, expr)
                mediaByExpr.set(expr, media)
            } catch (_) {
                mediaByExpr.set(expr, null)
            }
        }))
    }
    return mediaByExpr
}

function buildSubmessagesForBlocks(blocks, mediaByExpr = new Map()) {
    const submessages = []
    for (const blk of blocks) {
        if (blk.type === 'text') {
            submessages.push({ messageType: RICH_SUB.TEXT, messageText: blk.text })
        } else if (blk.type === 'code') {
            submessages.push({
                messageType: RICH_SUB.CODE,
                codeMetadata: {
                    codeLanguage: blk.language || 'text',
                    codeBlocks: tokenizeCode(blk.code, blk.language)
                }
            })
        } else if (blk.type === 'table') {
            submessages.push({
                messageType: RICH_SUB.TABLE,
                tableMetadata: {
                    title: blk.title || 'Tabla',
                    rows: [
                        { items: blk.headers.map(String), isHeading: true },
                        ...blk.rows.map(r => ({ items: r.map(String), isHeading: false }))
                    ]
                }
            })
        } else if (blk.type === 'latex') {
            const norm = normalizeLatexExpr(blk.expr)
            const media = mediaByExpr.get(norm)
            const fallback = blk.fallbackText || latexToUnicode(blk.expr)
            if (media?.url) {
                submessages.push({
                    messageType: RICH_SUB.LATEX,
                    latexMetadata: {
                        text: fallback,
                        expressions: [{
                            latexExpression: media.latexExpression,
                            url: media.url,
                            width: media.width,
                            height: media.height,
                            fontHeight: media.fontHeight,
                            imageTopPadding: 8,
                            imageLeadingPadding: 0,
                            imageBottomPadding: 8,
                            imageTrailingPadding: 0
                        }]
                    }
                })
            } else {
                submessages.push({
                    messageType: RICH_SUB.TEXT,
                    messageText: `> 📐 \`${fallback}\``
                })
            }
        }
    }
    return submessages
}

export async function resolveBlocksToSubmessages(conn, blocks) {
    const mediaByExpr = await resolveLatexMediaMap(conn, blocks)
    return buildSubmessagesForBlocks(blocks, mediaByExpr)
}

/**
 * Envía una respuesta Markdown + LaTeX renderizada de forma nativa como richResponseMessage (Meta AI UI).
 * Si falla el envío enriquecido, cae limpiamente a texto plano formateado.
 */
export async function sendRichMarkdown(conn, jid, markdownText, {
    quoted = null,
    disclaimer = `${global.botname || 'IkaiBot'} ✦ IA`,
    mentions = [],
    fallbackEditKey = null
} = {}) {
    const blocks = parseMarkdownToBlocks(markdownText)
    if (!blocks.length) return { mode: 'empty', count: 0 }

    const chunks = chunkRichBlocks(blocks)
    const mediaByExpr = await resolveLatexMediaMap(conn, blocks)
    const subChunks = chunks.map(chunk => buildSubmessagesForBlocks(chunk, mediaByExpr))

    try {
        for (let i = 0; i < subChunks.length; i++) {
            const msg = buildRichMarkdownProtoMessage(subChunks[i], {
                quoted: i === 0 ? quoted : null,
                disclaimer,
                mentions: i === 0 ? mentions : []
            })
            await conn.relayMessage(jid, msg, { additionalNodes: [] })
        }

        if (fallbackEditKey) {
            await conn.sendMessage(jid, { delete: fallbackEditKey }).catch(() => {})
        }
        return { mode: 'rich', count: subChunks.length }
    } catch (richErr) {
        const plain = markdownToWhatsAppFallback(markdownText)
        const parts = []
        for (let i = 0; i < plain.length; i += MAX_TEXT_CHARS_PER_MSG) {
            parts.push(plain.slice(i, i + MAX_TEXT_CHARS_PER_MSG))
        }
        if (parts.length) {
            if (fallbackEditKey) {
                try {
                    await conn.sendMessage(jid, { text: parts[0], edit: fallbackEditKey })
                } catch {
                    await conn.sendMessage(jid, { text: parts[0] }, quoted ? { quoted } : {})
                }
            } else {
                await conn.sendMessage(jid, { text: parts[0] }, quoted ? { quoted } : {})
            }
            for (let i = 1; i < parts.length; i++) {
                await conn.sendMessage(jid, { text: parts[i] }, quoted ? { quoted } : {})
            }
        }
        return { mode: 'fallback', count: parts.length, error: richErr?.message }
    }
}
