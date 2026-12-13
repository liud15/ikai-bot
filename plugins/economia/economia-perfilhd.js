// ══════════════════════════════════════════════════════════════
//  PERFIL HD PREMIUM — Tarjeta de usuario estilo anime RPG
//  Comandos: perfilhd | phd | miperfil
//  Nota: Sharp/librsvg no soporta emojis de color → se usan
//        formas SVG como iconos y stripEmoji() en textos.
// ══════════════════════════════════════════════════════════════

import sharp from 'sharp'
import fetch from 'node-fetch'
import { getLevelRank } from '../../lib/levelRanks.js'

// ── Helpers ────────────────────────────────────────────────
function escapeXml(value) {
  return String(value ?? '').replace(/[<>&'"]/g, (c) => ({
    '<': '&lt;', '>': '&gt;', '&': '&amp;',
    "'": '&apos;', '"': '&quot;'
  })[c])
}

// Elimina todos los emojis y caracteres no soportados por librsvg
function stripEmoji(str) {
  return String(str || '')
    .replace(/[\u{1F000}-\u{1FFFF}]/gu, '')
    .replace(/[\u{2600}-\u{27BF}]/gu, '')
    .replace(/[\u{FE00}-\u{FEFF}]/gu, '')
    .replace(/[\u{1F300}-\u{1F9FF}]/gu, '')
    .replace(/[\u{200D}]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
}

function truncate(str, max) {
  const chars = [...String(str || '')]
  if (chars.length <= max) return chars.join('')
  return chars.slice(0, max - 1).join('') + '...'
}

function getInitials(name) {
  const parts = stripEmoji(String(name || '')).trim().split(/\s+/).filter(Boolean)
  if (!parts.length) return '?'
  if (parts.length === 1) return [...parts[0]].slice(0, 2).join('').toUpperCase()
  return ([...parts[0]][0] + [...parts.at(-1)][0]).toUpperCase()
}

const numberFormatter = new Intl.NumberFormat('es-ES')
function formatNumber(value) {
  const num = Number(value) || 0
  const abs = Math.abs(num)
  if (abs >= 1_000_000_000) return `${(num / 1_000_000_000).toFixed(1).replace(/\.0$/, '')} mil M`
  if (abs >= 1_000_000)     return `${(num / 1_000_000).toFixed(1).replace(/\.0$/, '')} M`
  if (abs >= 1_000)         return `${(num / 1_000).toFixed(1).replace(/\.0$/, '')} mil`
  return numberFormatter.format(num)
}

// Anillo de medalla según nivel
function getMedalColor(level) {
  if (level >= 496) return { ring: '#FFD700', glow: '#FFF5A0', dark: '#9D6200' }
  if (level >= 300) return { ring: '#E879F9', glow: '#F3ABFF', dark: '#7C3AED' }
  if (level >= 200) return { ring: '#38BDF8', glow: '#BAE6FD', dark: '#0369A1' }
  if (level >= 100) return { ring: '#F97316', glow: '#FED7AA', dark: '#9A3412' }
  if (level >= 50)  return { ring: '#A3E635', glow: '#D9F99D', dark: '#3F6212' }
  return              { ring: '#94A3B8', glow: '#CBD5E1', dark: '#475569' }
}

function healthColor(hp) {
  if (hp >= 700) return '#4ADE80'
  if (hp >= 400) return '#FACC15'
  if (hp >= 200) return '#FB923C'
  return '#F87171'
}

// Descarga y recorta avatar en círculo
async function fetchCircularAvatar(url, size, initials) {
  const half = size / 2
  const circleMask = `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${half}" cy="${half}" r="${half}" fill="white"/></svg>`
  const fallback = `
    <svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="fb" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#7C3AED"/>
          <stop offset="100%" stop-color="#2563EB"/>
        </linearGradient>
      </defs>
      <circle cx="${half}" cy="${half}" r="${half}" fill="url(#fb)"/>
      <text x="${half}" y="${half + size * 0.12}" text-anchor="middle"
        font-family="DejaVu Sans, Arial, sans-serif" font-size="${size * 0.35}" font-weight="800"
        fill="#ffffff">${escapeXml(initials)}</text>
    </svg>`

  try {
    if (!url) throw new Error('no url')
    const ctrl = new AbortController()
    const t = setTimeout(() => ctrl.abort(), 6000)
    let res
    try { res = await fetch(url, { signal: ctrl.signal }) }
    finally { clearTimeout(t) }
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buf = Buffer.from(await res.arrayBuffer())
    return await sharp(buf)
      .resize(size, size, { fit: 'cover', position: 'attention' })
      .ensureAlpha()
      .composite([{ input: Buffer.from(circleMask), blend: 'dest-in' }])
      .png()
      .toBuffer()
  } catch {
    return sharp(Buffer.from(fallback)).png().toBuffer()
  }
}

// ── Iconos SVG para stat cards (sin emojis) ───────────────
// Devuelve un fragmento SVG posicionado en (cx, cy)
function statIcon(type, cx, cy, color) {
  const r = 9
  switch (type) {
    case 'coin':
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.85"/>
              <text x="${cx}" y="${cy + 4}" text-anchor="middle"
                font-family="DejaVu Sans, Arial, sans-serif" font-size="10" font-weight="900"
                fill="#06101E">$</text>`
    case 'bank':
      // columnas de banco
      return `<rect x="${cx-8}" y="${cy-8}" width="5" height="12" rx="2" fill="${color}" opacity="0.9"/>
              <rect x="${cx-2}" y="${cy-10}" width="5" height="14" rx="2" fill="${color}"/>
              <rect x="${cx+4}" y="${cy-6}" width="5" height="10" rx="2" fill="${color}" opacity="0.75"/>
              <rect x="${cx-9}" y="${cy+4}" width="19" height="3" rx="1" fill="${color}"/>`
    case 'diamond':
      return `<polygon points="${cx},${cy-10} ${cx+8},${cy-2} ${cx},${cy+10} ${cx-8},${cy-2}"
                fill="${color}" opacity="0.9"/>
              <polygon points="${cx},${cy-10} ${cx+8},${cy-2} ${cx},${cy-1}"
                fill="#ffffff" opacity="0.3"/>`
    case 'total':
      // doble moneda
      return `<circle cx="${cx-3}" cy="${cy}" r="${r}" fill="${color}" opacity="0.6"/>
              <circle cx="${cx+3}" cy="${cy}" r="${r}" fill="${color}" opacity="0.9"/>
              <text x="${cx+3}" y="${cy+4}" text-anchor="middle"
                font-family="DejaVu Sans, Arial, sans-serif" font-size="10" font-weight="900"
                fill="#06101E">$</text>`
    case 'health':
      // corazon simple con path
      return `<path d="M${cx},${cy+8} C${cx-12},${cy-2} ${cx-12},${cy-12} ${cx},${cy-4}
                       C${cx+12},${cy-12} ${cx+12},${cy-2} ${cx},${cy+8}Z"
                fill="${color}" opacity="0.9"/>`
    case 'streak':
      // llama: triangulo + ondas
      return `<ellipse cx="${cx}" cy="${cy+2}" rx="7" ry="9" fill="${color}" opacity="0.8"/>
              <ellipse cx="${cx}" cy="${cy-2}" rx="4" ry="6" fill="#FFF7ED" opacity="0.5"/>`
    case 'crime':
      // circulo con X (prohibido)
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.85"/>
              <line x1="${cx-5}" y1="${cy-5}" x2="${cx+5}" y2="${cy+5}"
                stroke="#06101E" stroke-width="2.5" stroke-linecap="round"/>
              <line x1="${cx+5}" y1="${cy-5}" x2="${cx-5}" y2="${cy+5}"
                stroke="#06101E" stroke-width="2.5" stroke-linecap="round"/>`
    case 'commands':
      // "> _" estilo terminal
      return `<rect x="${cx-10}" y="${cy-9}" width="20" height="18" rx="4"
                fill="${color}" opacity="0.2" stroke="${color}" stroke-width="1.2"/>
              <text x="${cx-2}" y="${cy+4}" text-anchor="middle"
                font-family="DejaVu Sans, Arial, sans-serif" font-size="9" font-weight="900"
                fill="${color}">&gt;_</text>`
    case 'ppt':
      // puño: rect redondeado
      return `<rect x="${cx-8}" y="${cy-7}" width="16" height="14" rx="5"
                fill="${color}" opacity="0.85"/>
              <rect x="${cx-6}" y="${cy-11}" width="4" height="7" rx="2"
                fill="${color}"/>
              <rect x="${cx-1}" y="${cy-12}" width="4" height="8" rx="2"
                fill="${color}"/>
              <rect x="${cx+4}" y="${cy-10}" width="4" height="7" rx="2"
                fill="${color}"/>`
    case 'race':
      // bandera a cuadros simplificada
      return `<rect x="${cx-9}" y="${cy-10}" width="18" height="16" rx="2"
                fill="${color}" opacity="0.85"/>
              <rect x="${cx-9}" y="${cy-10}" width="6" height="5" rx="1" fill="#06101E" opacity="0.5"/>
              <rect x="${cx-3}" y="${cy-5}" width="6" height="5" rx="1" fill="#06101E" opacity="0.5"/>
              <rect x="${cx+3}" y="${cy-10}" width="6" height="5" rx="1" fill="#06101E" opacity="0.5"/>`
    case 'games':
      // ruleta / circulo con puntos
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="none"
                stroke="${color}" stroke-width="2.5" opacity="0.9"/>
              <circle cx="${cx}" cy="${cy-7}" r="2" fill="${color}"/>
              <circle cx="${cx+6}" cy="${cy+4}" r="2" fill="${color}"/>
              <circle cx="${cx-6}" cy="${cy+4}" r="2" fill="${color}"/>
              <circle cx="${cx}" cy="${cy}" r="3" fill="${color}"/>`
    case 'banklim':
      // rect con linea de techo
      return `<rect x="${cx-9}" y="${cy-4}" width="18" height="12" rx="3"
                fill="${color}" opacity="0.2" stroke="${color}" stroke-width="1.5"/>
              <rect x="${cx-9}" y="${cy-9}" width="18" height="5" rx="2"
                fill="${color}" opacity="0.85"/>
              <line x1="${cx-5}" y1="${cy-9}" x2="${cx-5}" y2="${cy-14}"
                stroke="${color}" stroke-width="2" stroke-linecap="round"/>
              <line x1="${cx+5}" y1="${cy-9}" x2="${cx+5}" y2="${cy-14}"
                stroke="${color}" stroke-width="2" stroke-linecap="round"/>`
    default:
      return `<circle cx="${cx}" cy="${cy}" r="${r}" fill="${color}" opacity="0.8"/>`
  }
}

// ── Handler ───────────────────────────────────────────────
let handler = async (m, { conn, text }) => {
  const who = m.mentionedJid?.[0] ?? (m.fromMe ? conn.user.jid : m.sender)
  const user = global.db.data.users[who]

  if (!user) return m.reply('❌ El usuario no está en la base de datos.')

  await m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` 👤 *PERFIL HD* 👤\n\n` +
    ` ⌲ Generando tarjeta de perfil...\n` +
    `    Espera un momento ✨\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )

  // ── Datos básicos ──────────────────────────────────────
  let nameRaw
  try { nameRaw = conn.getName(who) || '' } catch { nameRaw = '' }
  if (!nameRaw) nameRaw = user.name?.trim() || who.split('@')[0]
  // Limpiar emojis del nombre para el SVG
  nameRaw = truncate(stripEmoji(nameRaw) || who.split('@')[0], 18)

  const level     = Number(user.level  || 0)
  const exp       = Number(user.exp    || 0)
  const coin      = Number(user.coin   || user.money || 0)
  const bank      = Number(user.bank   || 0)
  const diamond   = Number(user.diamond || 0)
  const health    = Math.min(1000, Number(user.health || 0))
  const streak    = Number(user.dailyStreak || 0)
  const commands  = Number(user.commands   || 0)
  const crime     = Number(user.crime      || 0)
  const bankLimit = Number(user.bankLimit  || 0)
  const isPremium = !!user.premium
  const totalCoins = coin + bank

  // ── Rango por nivel ────────────────────────────────────
  const rankData  = getLevelRank(level)
  // stripEmoji para quitar el emoji del título del rango
  const rankTitle = truncate(stripEmoji(rankData.title), 26)
  const role      = truncate(stripEmoji(user.role || 'Novato'), 20)

  // ── XP ────────────────────────────────────────────────
  const maxExp    = level * 1000 + 500
  const expPct    = maxExp > 0 ? Math.min(100, Math.max(0, (exp / maxExp) * 100)) : 0

  // ── Avatar ────────────────────────────────────────────
  let ppUrl = user.customPP || ''
  if (!ppUrl) {
    try { ppUrl = await conn.profilePictureUrl(who, 'image') }
    catch { ppUrl = '' }
  }

  const AVATAR_SIZE = 220
  const medal      = getMedalColor(level)
  const initials   = getInitials(nameRaw)
  const avatarBuf  = await fetchCircularAvatar(ppUrl, AVATAR_SIZE, initials)

  // ── Stats de juegos ───────────────────────────────────
  const pptWins    = Number(user._pptWins || 0)
  const raceWins   = Number((user.carrera || {}).victorias || 0)
  const totalGames =
    Number((user.slots   || {}).juegos || 0) +
    Number((user.ruleta  || {}).juegos || 0) +
    Number((user.dados   || {}).juegos || 0) +
    Number((user.carrera || {}).juegos || 0)

  // ── Paleta de colores según tier ─────────────────────
  let accentA, accentB, accentC
  if (level >= 496) {
    accentA = '#FFD700'; accentB = '#FF9F43'; accentC = '#FFF5A0'
  } else if (level >= 300) {
    accentA = '#E879F9'; accentB = '#8B5CF6'; accentC = '#F3ABFF'
  } else if (level >= 200) {
    accentA = '#38BDF8'; accentB = '#6366F1'; accentC = '#BAE6FD'
  } else if (level >= 100) {
    accentA = '#FB923C'; accentB = '#EF4444'; accentC = '#FED7AA'
  } else if (level >= 50) {
    accentA = '#4ADE80'; accentB = '#06B6D4'; accentC = '#D9F99D'
  } else {
    accentA = '#89b4fa'; accentB = '#cba6f7'; accentC = '#cdd6f4'
  }

  const hpColor   = healthColor(health)
  const hpPct     = (health / 1000) * 100
  const W = 960
  const H = 580

  const AVX   = 50
  const AVY   = (H - AVATAR_SIZE) / 2
  const AVHALF = AVATAR_SIZE / 2
  const AVCX  = AVX + AVHALF
  const AVCY  = AVY + AVHALF
  const PX    = AVX + AVATAR_SIZE + 44
  const PW    = W - PX - 36

  const hpFill  = Math.max(4, Math.round(PW * hpPct / 100))
  const expFill = Math.max(4, Math.round(PW * expPct / 100))

  // ── Definición de stat cards ──────────────────────────
  const statsRow1 = [
    { type: 'coin',    label: 'CARTERA',    value: formatNumber(coin),      color: '#FBBF24' },
    { type: 'bank',    label: 'BANCO',      value: formatNumber(bank),      color: '#4ADE80' },
    { type: 'diamond', label: 'DIAMANTES',  value: formatNumber(diamond),   color: '#93C5FD' },
    { type: 'total',   label: 'TOTAL',      value: formatNumber(totalCoins), color: accentA  },
  ]
  const statsRow2 = [
    { type: 'health',   label: 'SALUD',     value: `${health}/1000`,        color: hpColor   },
    { type: 'streak',   label: 'RACHA',     value: `${streak} dias`,         color: '#FB923C' },
    { type: 'crime',    label: 'CRIMENES',  value: formatNumber(crime),     color: '#F87171' },
    { type: 'commands', label: 'CMDS',      value: formatNumber(commands),  color: '#C084FC' },
  ]
  const statsRow3 = [
    { type: 'ppt',     label: 'PPT WINS',  value: formatNumber(pptWins),   color: '#38BDF8' },
    { type: 'race',    label: 'CARRERAS',  value: `${raceWins} wins`,       color: '#FB923C' },
    { type: 'games',   label: 'PARTIDAS',  value: formatNumber(totalGames), color: '#A78BFA' },
    { type: 'banklim', label: 'LIM.BANCO', value: formatNumber(bankLimit),  color: '#4ADE80' },
  ]

  function renderStatRow(stats, rowY) {
    const cardW = Math.floor(PW / 4) - 8
    return stats.map(({ type, label, value, color }, i) => {
      const cardX = PX + i * (cardW + 8)
      const iconCX = cardX + cardW / 2
      const iconCY = rowY + 22
      return `
      <rect x="${cardX}" y="${rowY}" width="${cardW}" height="72" rx="14"
        fill="url(#glassCard)" stroke="${color}" stroke-opacity="0.22" stroke-width="1.2"
        filter="url(#shadow)"/>
      ${statIcon(type, iconCX, iconCY, color)}
      <text x="${iconCX}" y="${rowY + 50}"
        text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="15" font-weight="900" fill="${color}">${escapeXml(value)}</text>
      <text x="${iconCX}" y="${rowY + 65}"
        text-anchor="middle" font-family="DejaVu Sans, Arial, sans-serif"
        font-size="10" font-weight="700" fill="#64748B" letter-spacing="1">${escapeXml(label)}</text>`
    }).join('')
  }

  // ── SVG principal ─────────────────────────────────────
  const svg = `<svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
  <defs>
    <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%"   stop-color="#0F0C29"/>
      <stop offset="50%"  stop-color="#141430"/>
      <stop offset="100%" stop-color="#08051A"/>
    </linearGradient>
    <linearGradient id="accent" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%"   stop-color="${accentA}"/>
      <stop offset="100%" stop-color="${accentB}"/>
    </linearGradient>
    <linearGradient id="accentV" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%"   stop-color="${accentA}" stop-opacity="0.55"/>
      <stop offset="100%" stop-color="${accentB}" stop-opacity="0.04"/>
    </linearGradient>
    <linearGradient id="xpBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%"   stop-color="${accentA}"/>
      <stop offset="100%" stop-color="${accentC}"/>
    </linearGradient>
    <linearGradient id="hpBar" x1="0%" y1="0%" x2="100%" y2="0%">
      <stop offset="0%"   stop-color="${hpColor}"/>
      <stop offset="100%" stop-color="${hpColor}88"/>
    </linearGradient>
    <linearGradient id="glassCard" x1="0%" y1="0%" x2="0%" y2="100%">
      <stop offset="0%"   stop-color="#ffffff" stop-opacity="0.07"/>
      <stop offset="100%" stop-color="#ffffff" stop-opacity="0.02"/>
    </linearGradient>
    <radialGradient id="avatarAura" cx="50%" cy="50%" r="50%">
      <stop offset="0%"   stop-color="${accentA}" stop-opacity="0.35"/>
      <stop offset="100%" stop-color="${accentA}" stop-opacity="0"/>
    </radialGradient>
    <linearGradient id="medalRing" x1="0%" y1="0%" x2="100%" y2="100%">
      <stop offset="0%"   stop-color="${medal.glow}"/>
      <stop offset="50%"  stop-color="${medal.ring}"/>
      <stop offset="100%" stop-color="${medal.dark}"/>
    </linearGradient>
    <pattern id="grid" width="46" height="46" patternUnits="userSpaceOnUse">
      <path d="M 46 0 L 0 0 0 46" fill="none"
        stroke="#ffffff" stroke-opacity="0.03" stroke-width="1"/>
    </pattern>
    <filter id="glow" x="-60%" y="-60%" width="220%" height="220%">
      <feGaussianBlur stdDeviation="6" result="blur"/>
      <feMerge><feMergeNode in="blur"/><feMergeNode in="SourceGraphic"/></feMerge>
    </filter>
    <filter id="glowBig" x="-100%" y="-100%" width="300%" height="300%">
      <feGaussianBlur stdDeviation="22"/>
    </filter>
    <filter id="shadow" x="-20%" y="-20%" width="140%" height="140%">
      <feDropShadow dx="0" dy="6" stdDeviation="10"
        flood-color="#000" flood-opacity="0.5"/>
    </filter>
  </defs>

  <!-- Fondo -->
  <rect width="${W}" height="${H}" rx="32" fill="url(#bg)"/>
  <rect width="${W}" height="${H}" rx="32" fill="url(#grid)"/>

  <!-- Auras decorativas -->
  <circle cx="900" cy="60"   r="260" fill="${accentB}" opacity="0.06" filter="url(#glowBig)"/>
  <circle cx="60"  cy="${H}" r="200" fill="${accentA}" opacity="0.06" filter="url(#glowBig)"/>
  <circle cx="${AVCX}" cy="${AVCY}" r="${AVHALF + 50}"
    fill="url(#avatarAura)" filter="url(#glowBig)"/>

  <!-- Panel izquierdo -->
  <rect x="30" y="24" width="${AVATAR_SIZE + 40}" height="${H - 48}"
    rx="22" fill="url(#accentV)"
    stroke="${accentA}" stroke-opacity="0.18" stroke-width="1.2"/>

  <!-- Badge PREMIUM -->
  ${isPremium ? `
  <rect x="${AVX + 14}" y="${AVY - 32}" width="90" height="22" rx="11"
    fill="${accentA}" filter="url(#glow)"/>
  <text x="${AVX + 59}" y="${AVY - 16}" text-anchor="middle"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="10"
    font-weight="900" fill="#06101E" letter-spacing="1.4">* PREMIUM *</text>
  ` : ''}

  <!-- Anillo de medalla -->
  <circle cx="${AVCX}" cy="${AVCY}" r="${AVHALF + 13}"
    fill="url(#medalRing)" filter="url(#glow)"/>
  <circle cx="${AVCX}" cy="${AVCY}" r="${AVHALF + 6}" fill="#0F0C29"/>

  <!-- Badge de nivel -->
  <rect x="${AVCX - 32}" y="${AVCY + AVHALF - 2}" width="64" height="26" rx="13"
    fill="${accentA}" filter="url(#shadow)"/>
  <text x="${AVCX}" y="${AVCY + AVHALF + 15}" text-anchor="middle"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="13"
    font-weight="900" fill="#06101E">Nv. ${level}</text>

  <!-- Tier label debajo del nivel (sin emoji) -->
  <text x="${AVCX}" y="${AVCY + AVHALF + 48}" text-anchor="middle"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="11"
    font-weight="700" fill="${accentA}" letter-spacing="0.5">${escapeXml(truncate(rankData.title, 16))}</text>

  <!-- ── Contenido derecho ────────────────────────────── -->

  <!-- Nombre -->
  <text x="${PX}" y="68"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="38" font-weight="900"
    fill="${accentC}" filter="url(#glow)">${escapeXml(nameRaw)}</text>

  <!-- Rango + nivel (texto limpio, sin emoji) -->
  <text x="${PX}" y="100"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="16" font-weight="700"
    fill="${accentA}" letter-spacing="0.4">${escapeXml(rankTitle)}</text>

  <!-- Badge de role -->
  <rect x="${PX}" y="112" width="${Math.min(PW, role.length * 9 + 24)}" height="24"
    rx="12" fill="${accentA}" opacity="0.15"
    stroke="${accentA}" stroke-opacity="0.4" stroke-width="1.2"/>
  <text x="${PX + 12}" y="129"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="11" font-weight="800"
    fill="${accentA}" letter-spacing="1">${escapeXml(role.toUpperCase())}</text>

  <!-- Separador -->
  <rect x="${PX}" y="148" width="${PW}" height="3" rx="1.5"
    fill="url(#accent)" opacity="0.6"/>

  <!-- Stat cards fila 1 -->
  ${renderStatRow(statsRow1, 162)}

  <!-- Stat cards fila 2 -->
  ${renderStatRow(statsRow2, 246)}

  <!-- Stat cards fila 3 -->
  ${renderStatRow(statsRow3, 330)}

  <!-- Barra de Salud -->
  <text x="${PX}" y="428"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="11" font-weight="700"
    fill="#64748B" letter-spacing="1.2">SALUD</text>
  <text x="${PX + PW}" y="428" text-anchor="end"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="11" font-weight="700"
    fill="${hpColor}">${health}/1000</text>
  <rect x="${PX}" y="434" width="${PW}" height="10" rx="5" fill="#1E293B"/>
  <rect x="${PX}" y="434" width="${hpFill}" height="10" rx="5"
    fill="url(#hpBar)" filter="url(#glow)"/>
  <circle cx="${PX + hpFill}" cy="439" r="6" fill="${hpColor}" filter="url(#glow)"/>

  <!-- Barra de XP -->
  <text x="${PX}" y="462"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="11" font-weight="700"
    fill="#64748B" letter-spacing="1.2">EXPERIENCIA</text>
  <text x="${PX + PW}" y="462" text-anchor="end"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="11" font-weight="700"
    fill="${accentA}">${formatNumber(exp)} / ${formatNumber(maxExp)} XP · ${Math.round(expPct)}%</text>
  <rect x="${PX}" y="468" width="${PW}" height="10" rx="5" fill="#1E293B"/>
  <rect x="${PX}" y="468" width="${expFill}" height="10" rx="5"
    fill="url(#xpBar)" filter="url(#glow)"/>
  <circle cx="${PX + expFill}" cy="473" r="6" fill="${accentA}" filter="url(#glow)"/>

  <!-- Footer -->
  <rect x="30" y="${H - 48}" width="${W - 60}" height="1.5" rx="1"
    fill="url(#accent)" opacity="0.2"/>
  <text x="${PX}" y="${H - 20}"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="12" font-weight="700"
    fill="#334155" letter-spacing="1">PERFIL · ${escapeXml(nameRaw.toUpperCase())}</text>
  <text x="${W - 36}" y="${H - 20}" text-anchor="end"
    font-family="DejaVu Sans, Arial, sans-serif" font-size="12" font-weight="700"
    fill="#334155">BOT IKAI</text>

  <!-- Borde exterior -->
  <rect x="1.5" y="1.5" width="${W - 3}" height="${H - 3}" rx="31"
    fill="none" stroke="${accentA}" stroke-opacity="0.18" stroke-width="2"/>
</svg>`

  // ── Composición final ─────────────────────────────────
  const finalImage = await sharp(Buffer.from(svg))
    .composite([{
      input: avatarBuf,
      left: Math.round(AVX),
      top:  Math.round(AVY)
    }])
    .png({ compressionLevel: 9, adaptiveFiltering: true })
    .toBuffer()

  // Caption del mensaje — aquí SÍ podemos usar emojis (es texto WhatsApp)
  const rankLabel = `${rankData.emoji} ${rankData.title}`
  await conn.sendMessage(
    m.chat,
    {
      image: finalImage,
      caption:
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 👤 *${nameRaw}*\n\n` +
        ` ⌲ Nivel: *${level}* · ${rankLabel}\n` +
        ` ⌲ Exp: *${formatNumber(exp)}* XP\n` +
        ` ⌲ Total: *${formatNumber(totalCoins)}* coins\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    },
    { quoted: m }
  )
}

handler.help = ['perfilhd [@usuario]']
handler.tags = ['economia']
handler.command = ['perfilhd', 'phd', 'miperfil']
handler.group = true

export default handler
