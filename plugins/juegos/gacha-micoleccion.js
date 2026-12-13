import path from 'path'
import { fileURLToPath } from 'url'
import sharp from 'sharp'
import fetch from 'node-fetch'
import { resolveJid } from '../../src/lib/family-utils.js'
import { isSameUser, getUserDisplayName } from '../../src/lib/gacha-utils.js'
import { loadCachedJson } from '../../lib/static-data-cache.js'
import { sendInteractiveCarousel } from '../../lib/menu-ui.js?v=2'
import {
  resolveGroupContext,
  buildMemberLookup,
  resolveMemberIdentity
} from '../../lib/ranking-ui.js?v=2'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CHARACTERS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json')

const CARDS_PER_PAGE = 10
const IMAGE_FETCH_TIMEOUT_MS = 4500
const COLLAGE_MODES = new Set(['collage', 'grid', 'imagen', 'img'])

const RARITY_TIERS = [
  { min: 7000, label: '🌟 Legendario', stars: 5 },
  { min: 4000, label: '💎 Épico', stars: 4 },
  { min: 2000, label: '💜 Raro', stars: 3 },
  { min: 1000, label: '💙 Poco Común', stars: 2 },
  { min: 0, label: '💚 Común', stars: 1 }
]

function getCharRarity(value) {
  const num = Number(value) || 0
  return RARITY_TIERS.find((t) => num >= t.min) || RARITY_TIERS[RARITY_TIERS.length - 1]
}

function escapeXml(unsafe) {
  if (typeof unsafe !== 'string') return String(unsafe ?? '')
  return unsafe.replace(/[<>&'"]/g, (c) => ({
    '<': '&lt;',
    '>': '&gt;',
    '&': '&amp;',
    "'": '&apos;',
    '"': '&quot;'
  }[c]))
}

function truncateText(text, maxLen = 60) {
  const chars = [...String(text || '').trim()]
  return chars.length > maxLen ? chars.slice(0, maxLen - 1).join('') + '…' : chars.join('')
}

function parseColeccionArgs(args = []) {
  let page = 1
  let collageMode = false

  for (const raw of Array.isArray(args) ? args : []) {
    const token = String(raw || '').trim().toLowerCase()
    if (!token || token.startsWith('@')) continue
    if (COLLAGE_MODES.has(token)) {
      collageMode = true
    } else if (/^\d+$/.test(token)) {
      const n = Number.parseInt(token, 10)
      if (n >= 1) page = n
    }
  }

  return { page, collageMode }
}

async function buildFallbackCardImage(charName, stars) {
  const safeName = escapeXml(truncateText(charName, 20))
  const starRow = '★'.repeat(stars)
  const svg = `<svg width="480" height="640" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" stop-color="#11111b"/>
        <stop offset="100%" stop-color="#1e1e2e"/>
      </linearGradient>
    </defs>
    <rect width="480" height="640" rx="28" fill="url(#bg)"/>
    <circle cx="240" cy="240" r="78" fill="#313244" stroke="#cba6f7" stroke-width="4"/>
    <text x="240" y="255" font-family="Arial, sans-serif" font-weight="bold" font-size="42" fill="#cba6f7" text-anchor="middle">🎴</text>
    <text x="240" y="385" font-family="Arial, sans-serif" font-weight="bold" font-size="26" fill="#cdd6f4" text-anchor="middle">${safeName}</text>
    <text x="240" y="425" font-family="Arial, sans-serif" font-size="24" fill="#f9e2af" text-anchor="middle">${starRow}</text>
    <text x="240" y="485" font-family="Arial, sans-serif" font-size="18" fill="#a6adc8" text-anchor="middle">IMAGEN NO DISPONIBLE</text>
  </svg>`
  return sharp(Buffer.from(svg)).jpeg({ quality: 88 }).toBuffer()
}

/**
 * Descarga y normaliza a JPEG la imagen de un personaje probando sus URLs candidatas.
 */
async function loadCharacterCardImage(char) {
  const candidates = Array.isArray(char?.img)
    ? char.img.filter(Boolean)
    : char?.img
      ? [char.img]
      : []

  for (const url of candidates) {
    try {
      const res = await fetch(url, {
        headers: { Accept: 'image/*,*/*;q=0.8' },
        signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS)
      })
      if (!res.ok) continue
      const ct = String(res.headers.get('content-type') || '').toLowerCase()
      if (ct && !ct.startsWith('image/') && !ct.includes('octet-stream')) continue

      const rawBuf = Buffer.from(await res.arrayBuffer())
      if (rawBuf.length < 512) continue

      return await sharp(rawBuf)
        .rotate()
        .resize(720, 960, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toBuffer()
    } catch {
      // Probar siguiente imagen candidata del personaje.
    }
  }

  const { stars } = getCharRarity(char?.value)
  return buildFallbackCardImage(char?.name || 'Personaje', stars)
}

async function getCollageThumb(url) {
  const maskSvg = '<svg width="220" height="320" xmlns="http://www.w3.org/2000/svg"><rect width="220" height="320" rx="20" ry="20" fill="white"/></svg>'
  try {
    if (!url) throw new Error('No URL')
    const res = await fetch(url, { signal: AbortSignal.timeout(IMAGE_FETCH_TIMEOUT_MS) })
    if (!res.ok) throw new Error(`HTTP ${res.status}`)
    const buffer = Buffer.from(await res.arrayBuffer())
    return await sharp(buffer)
      .resize(220, 320, { fit: 'cover' })
      .ensureAlpha()
      .composite([{ input: Buffer.from(maskSvg), blend: 'dest-in' }])
      .png()
      .toBuffer()
  } catch {
    const fallbackSvg = `<svg width="220" height="320" xmlns="http://www.w3.org/2000/svg">
      <rect width="220" height="320" rx="20" ry="20" fill="#313244"/>
      <circle cx="110" cy="140" r="40" fill="#45475a"/>
      <text x="110" y="220" font-family="Arial, sans-serif" font-weight="bold" font-size="20" fill="#a6adc8" text-anchor="middle">SIN IMAGEN</text>
    </svg>`
    return sharp(Buffer.from(fallbackSvg)).png().toBuffer()
  }
}

async function sendShowcaseCollage(conn, m, { userChars, topChars, userNameRaw, mentions = [] }) {
  const userName = escapeXml(truncateText(userNameRaw, 18))
  const charImages = await Promise.all(
    topChars.map((c) => getCollageThumb(Array.isArray(c.img) ? c.img[0] : c.img))
  )

  const width = 1040
  const height = 550
  const baseSvg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <defs>
      <linearGradient id="bg" x1="0%" y1="0%" x2="100%" y2="100%">
        <stop offset="0%" style="stop-color:#11111b;stop-opacity:1" />
        <stop offset="100%" style="stop-color:#1e1e2e;stop-opacity:1" />
      </linearGradient>
    </defs>
    <rect width="100%" height="100%" rx="30" ry="30" fill="url(#bg)" />
    <circle cx="1040" cy="0" r="400" fill="#f5c2e7" opacity="0.05" />
    <circle cx="0" cy="550" r="300" fill="#b4befe" opacity="0.05" />
  </svg>`

  let overlaySvg = `<svg width="${width}" height="${height}" xmlns="http://www.w3.org/2000/svg">
    <text x="520" y="80" font-family="Arial, sans-serif" font-weight="bold" font-size="45" fill="#cdd6f4" text-anchor="middle">SHOWCASE DE ${userName.toUpperCase()}</text>
    <text x="520" y="115" font-family="Arial, sans-serif" font-size="22" fill="#a6adc8" text-anchor="middle">Tus Personajes Más Valiosos</text>`

  const xOffsets = [40, 280, 520, 760]
  const imageY = 140

  topChars.forEach((char, i) => {
    const x = xOffsets[i]
    const charName = escapeXml(truncateText(char.name, 15))
    const { stars: starCount } = getCharRarity(char.value)
    let starsSvg = ''
    const starWidth = 20
    const spacing = 5
    const totalWidth = (starCount * starWidth) + ((starCount - 1) * spacing)
    let currentX = x + 110 - (totalWidth / 2)
    const starY = imageY + 365

    for (let j = 0; j < starCount; j++) {
      starsSvg += `<polygon points="10,1 12.5,7.5 19,7.5 14,12 16,18.5 10,15 4,18.5 6,12 1,7.5 7.5,7.5" fill="#f9e2af" transform="translate(${currentX}, ${starY})"/>`
      currentX += starWidth + spacing
    }

    overlaySvg += `
      <rect x="${x - 4}" y="${imageY - 4}" width="228" height="328" rx="24" ry="24" fill="none" stroke="#cba6f7" stroke-width="4" opacity="0.6"/>
      <text x="${x + 110}" y="${imageY + 355}" font-family="Arial, sans-serif" font-weight="bold" font-size="22" fill="#cdd6f4" text-anchor="middle">${charName}</text>
      ${starsSvg}`
  })

  overlaySvg += `</svg>`

  const finalImageBuffer = await sharp(Buffer.from(baseSvg))
    .composite([
      ...charImages.map((img, i) => ({ input: img, top: imageY, left: xOffsets[i] })),
      { input: Buffer.from(overlaySvg), top: 0, left: 0 }
    ])
    .png()
    .toBuffer()

  return conn.sendMessage(
    m.chat,
    {
      image: finalImageBuffer,
      mentions,
      caption:
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🌸 \`\`\`COLECCIÓN PREMIUM\`\`\` 🌸\n\n` +
        ` ⌲ *👤 Usuario:* ${userNameRaw}\n` +
        ` ⌲ *📊 Total en Harem:* ${userChars.length} personajes\n\n` +
        `> ✧ Presumiendo a tus mejores waifus/husbandos. ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    },
    { quoted: m }
  )
}

function buildCharCarouselCards({
  pageChars,
  charBuffers,
  startIdx,
  totalChars,
  currentPage,
  totalPages,
  prefix,
  isSelf
}) {
  const nextPage = currentPage < totalPages ? currentPage + 1 : 1
  return pageChars.map((char, idx) => {
    const rank = startIdx + idx + 1
    const val = Number.parseInt(char.value, 10) || 0
    const { label: rarityLabel, stars } = getCharRarity(val)
    const starText = '⭐'.repeat(stars)
    const favMark = char.claimData?.fav ? '⭐ ' : ''

    const bodyLines = [
      `▸ *Puesto:* #${rank} de ${totalChars}`,
      `▸ *Rareza:* ${rarityLabel} (${starText})`,
      `▸ *Valor:* 💰 ${val.toLocaleString('es-ES')}`,
      char.claimData?.fav ? `▸ *Estado:* ⭐ Favorito` : `▸ *ID:* ${char.id}`
    ]
    if (char.claimData?.claimMsg) {
      bodyLines.push(`▸ *Cita:* _"${truncateText(char.claimData.claimMsg, 45)}"_`)
    }

    const thirdButton = isSelf
      ? totalPages > 1 && idx === pageChars.length - 1
        ? { name: 'quick_reply', params: { display_text: `➡️ Pág. ${nextPage}`, id: `${prefix}micoleccion ${nextPage}` } }
        : char.claimData?.fav
          ? { name: 'quick_reply', params: { display_text: '📋 Ver Harem', id: `${prefix}harem` } }
          : { name: 'quick_reply', params: { display_text: '⭐ Favorito', id: `${prefix}fav ${char.id}` } }
      : { name: 'quick_reply', params: { display_text: '🎲 Tirar (#rw)', id: `${prefix}rw` } }

    return {
      title: `${favMark}${truncateText(char.name || 'Personaje', 36)}`,
      subtitle: truncateText(`${char.source || 'Anime'} • ID ${char.id}`, 45),
      body: bodyLines.join('\n'),
      footer: `Tarjeta ${idx + 1}/${pageChars.length} • Pág. ${currentPage}/${totalPages}`,
      imageBuffer: charBuffers[idx],
      allowFallbackMedia: false,
      buttons: [
        { name: 'quick_reply', params: { display_text: '📋 Ficha', id: `${prefix}charinfo ${char.id}` } },
        { name: 'quick_reply', params: { display_text: '🖼️ Más fotos', id: `${prefix}wimage ${char.id}` } },
        thirdButton
      ]
    }
  })
}

let handler = async (m, { conn, args, usedPrefix, participants, groupMetadata }) => {
  const chat = global.db.data.chats[m.chat]
  if (!chat?.gacha?.claimed) {
    return m.reply('❌ No hay datos de gacha en este grupo.')
  }

  const prefix = usedPrefix || '#'
  const { page, collageMode } = parseColeccionArgs(args)

  const rawTargetUser = m.mentionedJid?.[0] || m.sender
  const resolvedTarget = (await resolveJid(rawTargetUser, m)) || rawTargetUser
  const resolvedSender = (await resolveJid(m.sender, m)) || m.sender
  const isSelf = isSameUser(resolvedTarget, resolvedSender)

  const { activeParticipants, activeMeta } = await resolveGroupContext(
    conn,
    m.chat,
    participants,
    groupMetadata
  )
  const lookup = buildMemberLookup(activeParticipants, global.db.data.lidmap || {}, activeMeta)
  const targetUserObj = global.db.data.users?.[rawTargetUser] || global.db.data.users?.[resolvedTarget] || {}
  const ownerIdentity = resolveMemberIdentity(conn, rawTargetUser, targetUserObj, lookup)
  const userNameRaw = getUserDisplayName(conn, rawTargetUser)

  let characters
  try {
    characters = loadCachedJson(CHARACTERS_PATH)
  } catch {
    return m.reply('❌ Error al leer la base de datos de personajes.')
  }

  const userChars = []
  for (const [charId, data] of Object.entries(chat.gacha.claimed)) {
    const ownerMatches =
      isSameUser(data?.owner, resolvedTarget) ||
      isSameUser(data?.owner, rawTargetUser) ||
      (ownerIdentity.inGroup && lookup.findRecord(data?.owner)?.canonical === ownerIdentity.canonicalKey)
    if (ownerMatches) {
      const char = characters.find((c) => String(c.id) === String(charId))
      if (char) {
        userChars.push({ ...char, claimData: data })
      }
    }
  }

  if (!userChars.length) {
    return m.reply(
      isSelf
        ? '📭 No tienes personajes en tu colección de este grupo. ¡Usa *#rw* para reclamar uno!'
        : `📭 *${userNameRaw}* no tiene personajes en su colección de este grupo.`
    )
  }

  userChars.sort((a, b) => (Number.parseInt(b.value, 10) || 0) - (Number.parseInt(a.value, 10) || 0))
  const totalValue = userChars.reduce((sum, c) => sum + (Number.parseInt(c.value, 10) || 0), 0)
  const favChar = userChars.find((c) => c.claimData?.fav)

  const totalPages = Math.ceil(userChars.length / CARDS_PER_PAGE)
  const currentPage = Math.min(Math.max(1, page), totalPages)
  const startIdx = (currentPage - 1) * CARDS_PER_PAGE
  const pageChars = userChars.slice(startIdx, startIdx + CARDS_PER_PAGE)
  const mentions = ownerIdentity.mentionJid ? [ownerIdentity.mentionJid] : []

  if (collageMode) {
    await m.react?.('⏳')
    return sendShowcaseCollage(conn, m, {
      userChars,
      topChars: pageChars.slice(0, 4),
      userNameRaw,
      mentions
    })
  }

  await m.react?.('⏳')

  const charBuffers = await Promise.all(pageChars.map((c) => loadCharacterCardImage(c)))
  const cards = buildCharCarouselCards({
    pageChars,
    charBuffers,
    startIdx,
    totalChars: userChars.length,
    currentPage,
    totalPages,
    prefix,
    isSelf
  })

  const ownerTag = ownerIdentity.tagText || userNameRaw
  const bodyLines = [
    `🌸 *COLECCIÓN DE ${ownerTag}* 🌸`,
    `▸ *Total en Harem:* ${userChars.length} personajes`,
    `▸ *Valor Total:* 💰 ${totalValue.toLocaleString('es-ES')}`,
    ...(favChar ? [`▸ *Favorito:* ⭐ ${favChar.name}`] : []),
    `▸ *Mostrando:* #${startIdx + 1}–#${startIdx + pageChars.length} (Pág. ${currentPage}/${totalPages})`
  ]
  if (totalPages > 1) {
    const nextPage = currentPage < totalPages ? currentPage + 1 : 1
    bodyLines.push(`> Desliza las tarjetas o usa *${prefix}micoleccion ${nextPage}* para ver más.`)
  } else {
    bodyLines.push(`> Desliza las tarjetas de izquierda a derecha para explorar.`)
  }

  try {
    await sendInteractiveCarousel({
      conn,
      m,
      bodyText: bodyLines.join('\n'),
      footerText: `${global.botname || 'IKAI BOT MD'} • Colección Gacha`,
      cards,
      mentions,
      includeChannelInfo: false,
      queueLabel: 'gacha-coleccion-carousel'
    })
    await m.react?.('🌸')
  } catch (err) {
    console.warn('[gacha-micoleccion] Falló carrusel, enviando showcase collage:', err?.message || err)
    await sendShowcaseCollage(conn, m, {
      userChars,
      topChars: pageChars.slice(0, 4),
      userNameRaw,
      mentions
    })
  }
}

handler.help = [
  'micoleccion [@usuario] [página]',
  'micoleccion collage'
]
handler.tags = ['gacha']
handler.command = ['micoleccion', 'showcase', 'coleccionhd']
handler.group = true

export default handler
