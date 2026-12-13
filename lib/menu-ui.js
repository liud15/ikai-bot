// ═══════════════════════════════════════════════════════════════════════════
//  lib/menu-ui.js — Motor UI unificado Native Flow para los 9 menús del bot
//  Reutiliza los formatos validados de plugins/core/prueba.js:
//   • single_select multi-sección con highlight_label y header (Modo 2)
//   • quick_reply de acción inmediata + cta_copy de plantillas (Modo 1/4)
//   • bottom_sheet híbrido opcional con in_thread_buttons_limit (Modo 4)
//   • carouselMessage horizontal HSCROLL_CARDS opcional (Modo 8)
//   • Promoción del canal oficial vía cta_url (PROMOTION) + forwardedNewsletterMessageInfo
//     SIN incluir enlaces visibles en el texto del mensaje.
// ═══════════════════════════════════════════════════════════════════════════

import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { enqueueMediaUpload, enqueueTextSend } from './media-queue.js'
import { loadSubbotAssetBuffer, resolveSubbotCustomImage } from './bot-context.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = join(__dirname, '..')

const _B = await import('baileys')
const _Bail = _B.default ? { ..._B, ..._B.default } : { ..._B }
const generateWAMessageFromContent = _Bail.generateWAMessageFromContent
const prepareWAMessageMedia = _Bail.prepareWAMessageMedia
const proto = _Bail.proto

export const OFFICIAL_CHANNEL_CODE = '0029VbBUt994inot0N9At03V'
export const OFFICIAL_CHANNEL_URL = `https://whatsapp.com/channel/${OFFICIAL_CHANNEL_CODE}`
export const OFFICIAL_CHANNEL_CTA = '📢 Canal Oficial • Ikai'

const IMAGE_CACHE_TTL_MS = 30 * 60 * 1000
const IMAGE_CACHE_MAX = 24
const FAILED_URL_TTL_MS = 15 * 60 * 1000
const imageBufferCache = new Map()
const failedImageUrlUntil = new Map()

const NEWSLETTER_TTL_MS = 6 * 60 * 60 * 1000
const NEWSLETTER_RETRY_TTL_MS = 5 * 60 * 1000
let cachedNewsletter = { expiresAt: 0, info: null, inflight: null }

const LOCAL_BANNER_FALLBACKS = [
  join(ROOT_DIR, 'src', 'catalogo.jpg'),
  join(ROOT_DIR, 'src', 'a2ui_thumb.jpg'),
]

/**
 * Formatea una duración en ms como "XXh YYm ZZs".
 */
export function formatMenuUptime(ms) {
  const h = Number.isNaN(ms) ? '--' : Math.floor(ms / 3600000) % 24
  const m = Number.isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60
  const s = Number.isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60
  return [h, 'h ', m, 'm ', s, 's'].map(v => v.toString().padStart(2, '0')).join('')
}

/**
 * Construye los nodos `<biz>`/`<bot>` necesarios para renderizado Native Flow.
 */
export function buildMenuNativeFlowNodes(jid) {
  const privacyModeTs = (Math.floor(Date.now() / 1000) - 77_980_457).toString()
  const bizNode = {
    tag: 'biz',
    attrs: {
      actual_actors: '2',
      host_storage: '2',
      privacy_mode_ts: privacyModeTs,
    },
    content: [
      {
        tag: 'interactive',
        attrs: { type: 'native_flow', v: '1' },
        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }],
      },
      { tag: 'quality_control', attrs: { source_type: 'third_party' } },
    ],
  }
  const isGroup = String(jid || '').endsWith('@g.us')
  return isGroup ? [bizNode] : [{ tag: 'bot', attrs: { biz_bot: '1' } }, bizNode]
}

/**
 * Resuelve y cachea en memoria el `@newsletter` JID oficial desde el código de invitación.
 * Si falla o no está disponible, retorna null sin bloquear el envío del menú.
 */
export async function resolveOfficialChannelInfo(conn) {
  const now = Date.now()
  if (now < cachedNewsletter.expiresAt) {
    return cachedNewsletter.info
  }
  if (cachedNewsletter.inflight) {
    return cachedNewsletter.inflight
  }
  if (typeof conn?.newsletterMetadata !== 'function') {
    cachedNewsletter = { expiresAt: now + NEWSLETTER_RETRY_TTL_MS, info: null, inflight: null }
    return null
  }

  let timer = null
  const lookupPromise = (async () => {
    try {
      const meta = await Promise.race([
        conn.newsletterMetadata('invite', OFFICIAL_CHANNEL_CODE),
        new Promise((_, reject) => {
          timer = setTimeout(() => reject(new Error('timeout')), 1800)
        }),
      ])
      const jid = meta?.id || meta?.jid || ''
      if (typeof jid === 'string' && jid.endsWith('@newsletter')) {
        const name =
          meta?.thread_metadata?.name?.text ||
          meta?.name ||
          `${global.botname || 'IKAI BOT MD'} • Canal Oficial`
        const info = { newsletterJid: jid, newsletterName: String(name) }
        cachedNewsletter = { expiresAt: Date.now() + NEWSLETTER_TTL_MS, info, inflight: null }
        return info
      }
    } catch {} finally {
      if (timer) clearTimeout(timer)
    }
    cachedNewsletter = { expiresAt: Date.now() + NEWSLETTER_RETRY_TTL_MS, info: null, inflight: null }
    return null
  })()

  cachedNewsletter.inflight = lookupPromise
  return lookupPromise
}

function readLocalFallbackBanner() {
  for (const filePath of LOCAL_BANNER_FALLBACKS) {
    try {
      const buf = readFileSync(filePath)
      if (buf?.length) return buf
    } catch {}
  }
  if (Buffer.isBuffer(global.icons) && global.icons.length > 0) {
    return global.icons
  }
  return null
}

export function invalidateMenuImageCache(url) {
  if (!url) {
    imageBufferCache.clear()
    failedImageUrlUntil.clear()
    return
  }
  imageBufferCache.delete(url)
  failedImageUrlUntil.delete(url)
}

/**
 * Descarga (con caché LRU de 30 min y timeout corto) o recupera un banner local.
 */
export async function getCachedMenuImageBuffer(urlCandidates = [], { preferFirst = false } = {}) {
  const list = Array.isArray(urlCandidates) ? urlCandidates.filter(Boolean) : []
  if (list.length > 0) {
    const startIdx = preferFirst ? 0 : Math.floor(Math.random() * list.length)
    const maxAttempts = preferFirst ? Math.min(list.length, 3) : Math.min(list.length, 2)
    for (let offset = 0; offset < maxAttempts; offset++) {
      const url = list[(startIdx + offset) % list.length]
      if (String(url).startsWith('local://')) {
        const localBuf = loadSubbotAssetBuffer(url)
        if (localBuf) return localBuf
        continue
      }
      const failedUntil = failedImageUrlUntil.get(url) || 0
      if (Date.now() < failedUntil) continue
      const cached = imageBufferCache.get(url)
      if (cached && Date.now() - cached.at < IMAGE_CACHE_TTL_MS) {
        return cached.buf
      }
      try {
        const res = await fetch(url, { signal: AbortSignal.timeout(3500) })
        if (res.ok) {
          const ct = String(res.headers.get('content-type') || '').toLowerCase()
          if (!ct || ct.startsWith('image/')) {
            const buf = Buffer.from(await res.arrayBuffer())
            if (buf.length > 512) {
              if (imageBufferCache.size >= IMAGE_CACHE_MAX) {
                const oldestKey = imageBufferCache.keys().next().value
                if (oldestKey !== undefined) imageBufferCache.delete(oldestKey)
              }
              imageBufferCache.set(url, { buf, at: Date.now() })
              return buf
            }
          }
        }
      } catch {}
      failedImageUrlUntil.set(url, Date.now() + FAILED_URL_TTL_MS)
    }
  }
  return readLocalFallbackBanner()
}

/**
 * Crea el botón `cta_url` promocional hacia el canal oficial (sin link visible en texto).
 */
export function buildChannelPromoButton(displayText = OFFICIAL_CHANNEL_CTA) {
  return {
    name: 'cta_url',
    params: {
      display_text: displayText,
      url: OFFICIAL_CHANNEL_URL,
      merchant_url: OFFICIAL_CHANNEL_URL,
      consented_users_url: OFFICIAL_CHANNEL_URL,
      icon: 'PROMOTION',
    },
  }
}

/**
 * Construye las secciones multi-nivel para `single_select` (estilo Modo 2 de prueba.js).
 */
export function buildMenuSelectorSections(prefix, { includeMain = true, includeCarousel = true } = {}) {
  const popularRows = []
  if (includeMain) {
    popularRows.push({
      header: '🏠 Inicio',
      title: 'Menú Principal',
      description: 'Resumen del sistema, stats y portada general',
      id: `${prefix}menu`,
    })
  }
  popularRows.push(
    {
      header: 'Menú 2',
      title: '📥 Descargas',
      description: 'TikTok, YouTube MP3/MP4, Spotify, MEGA y Anime',
      id: `${prefix}menu2`,
    },
    {
      header: 'Menú 3',
      title: '🤖 IA & Sub-Bots',
      description: 'ChatGPT, Gemini, Claude, música IA y Sub-Bots',
      id: `${prefix}menu3`,
    },
    {
      header: 'Menú 4',
      title: '🌸 Gacha Anime',
      description: 'Roll de waifus, claim, harem, trades y top',
      id: `${prefix}menu4`,
    },
    {
      header: 'Menú 5',
      title: '💰 Economía & RPG',
      description: 'Perfil, banco, trabajos, mazmorras y familia',
      id: `${prefix}menu5`,
    }
  )

  const funToolsRows = [
    {
      header: 'Menú 6',
      title: '🎮 Juegos & Casino',
      description: 'Blackjack, Crash, Minas, Wordle y duelos',
      id: `${prefix}menu6`,
    },
    {
      header: 'Menú 7',
      title: '🎭 Interacciones & Fun',
      description: 'Roleplay anime, reacciones, frases y epígrafes',
      id: `${prefix}menu7`,
    },
    {
      header: 'Menú 8',
      title: '🔍 Búsquedas & Tools',
      description: 'Stickers con audio, Pinterest, HD IA y utilidades',
      id: `${prefix}menu8`,
    },
    {
      header: 'Menú 9',
      title: '⚙️ Grupos & Config',
      description: 'Moderación, protecciones anti-spam y ajustes',
      id: `${prefix}menu9`,
    },
  ]

  const expressRows = [
    {
      header: '⚡ Principiantes',
      title: '📖 Guía Rápida de Uso',
      description: 'Aprende los mejores trucos del bot en 5 segundos',
      id: `${prefix}guia`,
    },
    {
      header: '🤖 Conectar',
      title: 'Vincular Sub-Bot',
      description: 'Conecta tu propio número gratis por código',
      id: `${prefix}code`,
    },
  ]
  if (includeCarousel) {
    expressRows.push({
      header: '🎠 Interactivo',
      title: 'Menú en Tarjetas (Carrusel)',
      description: 'Desliza horizontalmente las categorías del bot',
      id: `${prefix}menu carrusel`,
    })
  }
  expressRows.push({
    header: '📡 Sistema',
    title: 'Estado / Ping',
    description: 'Comprueba la latencia y respuesta actual del bot',
    id: `${prefix}ping`,
  })

  return [
    {
      title: '⟡ CATEGORÍAS PRINCIPALES ⟡',
      highlight_label: 'Popular',
      rows: popularRows,
    },
    {
      title: '⟡ OCIO, TOOLS & GRUPOS ⟡',
      highlight_label: 'Completo',
      rows: funToolsRows,
    },
    {
      title: '⟡ ACCESOS EXPRESS ⟡',
      highlight_label: 'Rápido',
      rows: expressRows,
    },
  ]
}

function buildBottomSheetParams(listTitle, buttonTitle, totalActionButtons, inThreadLimit = 2) {
  const divider_indices = []
  for (let i = 1; i <= totalActionButtons; i++) divider_indices.push(i)
  return JSON.stringify({
    bottom_sheet: {
      in_thread_buttons_limit: inThreadLimit,
      divider_indices,
      list_title: listTitle,
      button_title: buttonTitle,
    },
  })
}

function toNativeFlowButtons(buttons) {
  const NativeFlowButton = proto.Message?.InteractiveMessage?.NativeFlowMessage?.NativeFlowButton
  return buttons.map((btn) => {
    const rawParams = btn.buttonParamsJson ?? btn.params ?? {}
    const rawButton = {
      name: btn.name,
      buttonParamsJson: typeof rawParams === 'string' ? rawParams : JSON.stringify(rawParams),
    }
    return typeof NativeFlowButton?.create === 'function'
      ? NativeFlowButton.create(rawButton)
      : rawButton
  })
}

function buildMenuContextInfo({ m, mentions = [], channelInfo = null }) {
  const ctx = {
    mentionedJid: Array.isArray(mentions) ? mentions.filter(Boolean) : [],
    groupMentions: [],
  }
  if (channelInfo?.newsletterJid) {
    ctx.isForwarded = true
    ctx.forwardingScore = 1
    ctx.forwardedNewsletterMessageInfo = {
      newsletterJid: channelInfo.newsletterJid,
      newsletterName: channelInfo.newsletterName,
      serverMessageId: 100,
    }
  }
  if (m?.key?.id && m?.message) {
    ctx.stanzaId = m.key.id
    ctx.participant = m.key.participant || m.sender || m.chat
    ctx.quotedMessage = m.message
  }
  return ctx
}

/**
 * Envía cualquiera de los 9 menús con cabecera visual, botones Native Flow mejorados,
 * promoción limpia del canal oficial (sin link visible) y fallbacks seguros.
 */
export async function sendMenuPanel({
  conn,
  m,
  prefix = '#',
  menuNumber = 1,
  title = 'IKAI BOT MD',
  subtitle = 'Explora todas las funciones',
  text = '',
  footer = '',
  imageUrls = [],
  mentions = [],
  quickAction = null,
  copyAction = null,
  extraQuickActions = [],
  layoutMode = 'list',
}) {
  if (!conn || !m?.chat) return null

  const selectorTitle = menuNumber === 1 ? '✦ Explorar Menús ✦' : '✦ Cambiar Categoría ✦'
  const isMain = menuNumber === 1

  let rawButtons
  let messageParamsJson = '{}'

  if (layoutMode === 'sheet') {
    const sheetActions = [
      quickAction || {
        name: 'quick_reply',
        params: {
          display_text: isMain ? '🤖 Crear Sub-Bot' : '🏠 Menú Principal',
          id: isMain ? `${prefix}code` : `${prefix}menu`,
        },
      },
      buildChannelPromoButton(OFFICIAL_CHANNEL_CTA),
      ...extraQuickActions,
      ...(copyAction ? [copyAction] : []),
      {
        name: 'quick_reply',
        params: {
          display_text: '📖 Guía Rápida',
          id: `${prefix}guia`,
        },
      },
    ]
    rawButtons = [
      { name: 'single_select', buttonParamsJson: '{"has_multiple_buttons":true}' },
      ...sheetActions,
    ]
    messageParamsJson = buildBottomSheetParams(
      `✨ ${title}`,
      '⚡ Más Acciones y Atajos',
      sheetActions.length,
      2
    )
  } else {
    rawButtons = [
      {
        name: 'single_select',
        params: {
          title: selectorTitle,
          sections: buildMenuSelectorSections(prefix, {
            includeMain: !isMain,
            includeCarousel: true,
          }),
        },
      },
      ...(quickAction ? [quickAction] : []),
      ...extraQuickActions,
      ...(copyAction ? [copyAction] : []),
      buildChannelPromoButton(OFFICIAL_CHANNEL_CTA),
    ]
  }

  const nativeButtons = toNativeFlowButtons(rawButtons)
  const userJid = conn.user?.jid || conn.decodeJid?.(conn.user?.id) || conn.user?.id
  const additionalNodes = buildMenuNativeFlowNodes(m.chat)
  const quotedObj = m?.message ? m : null
  const finalFooter = footer || `${global.textbot || global.botname || 'IKAI BOT MD'} • Usa el botón para seguir nuestro canal`

  const customBanner = resolveSubbotCustomImage(conn, 'menu')
  const candidateImages = customBanner
    ? [customBanner, ...(Array.isArray(imageUrls) ? imageUrls : [])]
    : imageUrls

  const [imageBuffer, channelInfo] = await Promise.all([
    getCachedMenuImageBuffer(candidateImages, { preferFirst: Boolean(customBanner) }),
    resolveOfficialChannelInfo(conn),
  ])

  const contextInfo = buildMenuContextInfo({ m, mentions, channelInfo })

  const dispatchInteractive = async (withMedia) => {
    const taskFn = async () => {
      let headerMedia = {}
      let hasMediaAttachment = false
      if (withMedia && imageBuffer) {
        const prepared = await prepareWAMessageMedia(
          { image: imageBuffer },
          { upload: conn.waUploadToServer }
        )
        if (prepared?.imageMessage) {
          headerMedia = { imageMessage: prepared.imageMessage }
          hasMediaAttachment = true
        }
      }

      const interactiveMessage = proto.Message.InteractiveMessage.create({
        header: proto.Message.InteractiveMessage.Header.create({
          title: String(title),
          subtitle: String(subtitle),
          hasMediaAttachment,
          ...headerMedia,
        }),
        body: proto.Message.InteractiveMessage.Body.create({
          text: String(text),
        }),
        footer: proto.Message.InteractiveMessage.Footer.create({
          text: String(finalFooter),
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
          buttons: nativeButtons,
          messageParamsJson,
          messageVersion: 1,
        }),
        contextInfo,
      })

      const generated = await generateWAMessageFromContent(
        m.chat,
        { interactiveMessage },
        { userJid, quoted: quotedObj, upload: conn.waUploadToServer }
      )
      if (!generated?.message || !generated?.key?.id) {
        throw new Error('sendMenuPanel: no se pudo generar el mensaje interactivo')
      }

      await conn.relayMessage(m.chat, generated.message, {
        messageId: generated.key.id,
        additionalNodes,
      })
      return generated
    }

    if (withMedia && imageBuffer) {
      return enqueueMediaUpload(conn, m.chat, taskFn, {
        label: `menu${menuNumber}`,
        minGapMs: 1200,
        maxRetries: 0,
      })
    }
    return enqueueTextSend(conn, m.chat, taskFn, {
      label: `menu${menuNumber}-text`,
      minGapMs: 800,
      maxRetries: 2,
    })
  }

  try {
    return await dispatchInteractive(true)
  } catch (mediaErr) {
    console.warn(`[menu-ui] Menú ${menuNumber} falló con media, reintentando sin media:`, mediaErr?.message || mediaErr)
    try {
      return await dispatchInteractive(false)
    } catch (interactiveErr) {
      console.error(`[menu-ui] Menú ${menuNumber} falló en Native Flow:`, interactiveErr?.message || interactiveErr)
      return conn.reply(m.chat, text, m)
    }
  }
}

/**
 * Envía la vista Carrusel Nativo Horizontal (Modo 8 de prueba.js: HSCROLL_CARDS)
 * del Menú Principal, reutilizando imágenes cacheadas y promocionando el canal.
 */
export async function sendMenuCarousel({
  conn,
  m,
  prefix = '#',
  botTierLabel = '🌟 Bot Principal',
  uptime = '00h 00m 00s',
  totalreg = 0,
  totalCommands = 0,
  name = 'Usuario',
  imageUrls = [],
  mentions = [],
}) {
  if (!conn || !m?.chat) return null

  const customBanner = resolveSubbotCustomImage(conn, 'menu')
  const primaryCandidates = customBanner
    ? [customBanner, ...(Array.isArray(imageUrls) ? imageUrls : [])]
    : imageUrls
  const primaryImg = await getCachedMenuImageBuffer(primaryCandidates, { preferFirst: Boolean(customBanner) })

  const cardSpecs = [
    {
      title: `👑 ${global.botname || 'IKAI BOT MD'}`,
      subtitle: `${botTierLabel} • Portada`,
      body: [
        `¡Hola, *${name}*! 👋`,
        `▸ *Uptime:* ${uptime}`,
        `▸ *Usuarios:* ${totalreg} · *Comandos:* ${totalCommands}`,
        `Desliza para explorar cada categoría.`,
      ].join('\n'),
      footer: 'Tarjeta 1/4 · Canal y Sub-Bot',
      buttons: [
        buildChannelPromoButton(OFFICIAL_CHANNEL_CTA),
        { name: 'quick_reply', params: { display_text: '🤖 Crear Sub-Bot', id: `${prefix}code` } },
        { name: 'quick_reply', params: { display_text: '📋 Vista Lista', id: `${prefix}menu` } },
      ],
    },
    {
      title: '📥 Descargas, IA & Tools',
      subtitle: 'Menús 2, 3 y 8',
      body: [
        `Videos, música MP3, anime/manga en PDF, chat Gemini/Claude, generación de imágenes y stickers con audio.`,
      ].join('\n'),
      footer: 'Tarjeta 2/4 · Multimedia y Utilidades',
      buttons: [
        { name: 'quick_reply', params: { display_text: '📥 Descargas', id: `${prefix}menu2` } },
        { name: 'quick_reply', params: { display_text: '🤖 IA & Bots', id: `${prefix}menu3` } },
        { name: 'quick_reply', params: { display_text: '🔍 Tools & Stickers', id: `${prefix}menu8` } },
      ],
    },
    {
      title: '🌸 Gacha, RPG & Juegos',
      subtitle: 'Menús 4, 5 y 6',
      body: [
        `Colecciona waifus, arma tu harem, sube de nivel, trabaja, haz familia y compite en casino/minijuegos.`,
      ].join('\n'),
      footer: 'Tarjeta 3/4 · Entretenimiento',
      buttons: [
        { name: 'quick_reply', params: { display_text: '🌸 Gacha', id: `${prefix}menu4` } },
        { name: 'quick_reply', params: { display_text: '💰 Economía & RPG', id: `${prefix}menu5` } },
        { name: 'quick_reply', params: { display_text: '🎮 Juegos', id: `${prefix}menu6` } },
      ],
    },
    {
      title: '🎭 Fun, Grupos & Comunidad',
      subtitle: 'Menús 7 y 9 + Canal',
      body: [
        `Roleplay anime, reacciones, moderación completa y protecciones anti-spam. ¡Únete al canal oficial!`,
      ].join('\n'),
      footer: 'Tarjeta 4/4 · Comunidad',
      buttons: [
        { name: 'quick_reply', params: { display_text: '🎭 Interacciones', id: `${prefix}menu7` } },
        { name: 'quick_reply', params: { display_text: '⚙️ Grupos & Config', id: `${prefix}menu9` } },
        buildChannelPromoButton('✨ Unirme al Canal'),
      ],
    },
  ]

  const cards = await Promise.all(
    cardSpecs.map(async (spec, i) => {
      if (customBanner && primaryImg) {
        return { ...spec, imageBuffer: primaryImg, allowFallbackMedia: true }
      }
      const candidate = imageUrls.length > 0 ? [imageUrls[i % imageUrls.length]] : []
      const imageBuffer = (await getCachedMenuImageBuffer(candidate)) || primaryImg
      return { ...spec, imageBuffer, allowFallbackMedia: true }
    })
  )

  return sendInteractiveCarousel({
    conn,
    m,
    bodyText: `✨ *${global.botname || 'IKAI BOT MD'} — Vista Carrusel*\n> Desliza las tarjetas de izquierda a derecha o únete a nuestro canal oficial.`,
    footerText: `${global.botname || 'IKAI BOT MD'} • Usa el selector si prefieres lista`,
    cards,
    mentions,
    includeChannelInfo: true,
    fallbackBanner: primaryImg,
    queueLabel: 'menu-carousel',
  })
}

/**
 * Envía un Carrusel Nativo Horizontal genérico (InteractiveMessage.carouselMessage)
 * reutilizable para menús, colecciones gacha y catálogos con tarjetas de imagen.
 */
export async function sendInteractiveCarousel({
  conn,
  m,
  bodyText = '',
  footerText = '',
  cards = [],
  mentions = [],
  includeChannelInfo = true,
  fallbackBanner = null,
  queueLabel = 'interactive-carousel',
}) {
  if (!conn || !m?.chat || !Array.isArray(cards) || !cards.length) return null

  const userJid = conn.user?.jid || conn.decodeJid?.(conn.user?.id) || conn.user?.id
  const additionalNodes = buildMenuNativeFlowNodes(m.chat)
  const quotedObj = m?.message ? m : null
  const channelInfo = includeChannelInfo ? await resolveOfficialChannelInfo(conn) : null

  const taskFn = async () => {
    const uploadedMedia = await Promise.all(
      cards.map(async (spec) => {
        const buf = spec.imageBuffer || fallbackBanner || null
        if (!buf) return null
        try {
          const p = await prepareWAMessageMedia({ image: buf }, { upload: conn.waUploadToServer })
          return p?.imageMessage || null
        } catch {
          return null
        }
      })
    )

    const fallbackMedia = uploadedMedia.find(Boolean) || null
    const protoCards = cards.map((spec, idx) => {
      const imgMsg = uploadedMedia[idx] || (spec.allowFallbackMedia ? fallbackMedia : null)
      return proto.Message.InteractiveMessage.fromObject({
        header: proto.Message.InteractiveMessage.Header.fromObject({
          title: spec.title || '',
          subtitle: spec.subtitle || '',
          hasMediaAttachment: Boolean(imgMsg),
          ...(imgMsg ? { imageMessage: imgMsg } : {}),
        }),
        body: proto.Message.InteractiveMessage.Body.fromObject({
          text: spec.body || '',
        }),
        footer: proto.Message.InteractiveMessage.Footer.fromObject({
          text: spec.footer || '',
        }),
        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
          buttons: toNativeFlowButtons(spec.buttons || []),
          messageVersion: 1,
        }),
      })
    })

    const interactiveMessage =
      protoCards.length === 1
        ? (() => {
            const onlyCard = cards[0] || {}
            const onlyImg = uploadedMedia[0] || null
            const combinedBody = [bodyText, onlyCard.body].filter(Boolean).join('\n\n')
            return proto.Message.InteractiveMessage.fromObject({
              header: proto.Message.InteractiveMessage.Header.fromObject({
                title: onlyCard.title || '',
                subtitle: onlyCard.subtitle || '',
                hasMediaAttachment: Boolean(onlyImg),
                ...(onlyImg ? { imageMessage: onlyImg } : {}),
              }),
              body: proto.Message.InteractiveMessage.Body.fromObject({
                text: combinedBody,
              }),
              footer: proto.Message.InteractiveMessage.Footer.fromObject({
                text: onlyCard.footer || footerText || (global.botname || 'IKAI BOT MD'),
              }),
              nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
                buttons: toNativeFlowButtons(onlyCard.buttons || []),
                messageVersion: 1,
              }),
              contextInfo: buildMenuContextInfo({ m, mentions, channelInfo }),
            })
          })()
        : proto.Message.InteractiveMessage.fromObject({
            header: proto.Message.InteractiveMessage.Header.fromObject({
              hasMediaAttachment: false,
            }),
            body: proto.Message.InteractiveMessage.Body.fromObject({
              text: bodyText,
            }),
            footer: proto.Message.InteractiveMessage.Footer.fromObject({
              text: footerText || (global.botname || 'IKAI BOT MD'),
            }),
            carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({
              cards: protoCards,
              carouselCardType: proto.Message.InteractiveMessage.CarouselMessage.CarouselCardType?.HSCROLL_CARDS ?? 1,
              messageVersion: 1,
            }),
            contextInfo: buildMenuContextInfo({ m, mentions, channelInfo }),
          })

    const generated = await generateWAMessageFromContent(
      m.chat,
      { interactiveMessage },
      { userJid, quoted: quotedObj, upload: conn.waUploadToServer }
    )
    if (!generated?.message || !generated?.key?.id) {
      throw new Error('sendInteractiveCarousel: no se pudo generar el carrusel')
    }

    await conn.relayMessage(m.chat, generated.message, {
      messageId: generated.key.id,
      additionalNodes,
    })
    return generated
  }

  return enqueueMediaUpload(conn, m.chat, taskFn, {
    label: queueLabel,
    minGapMs: 1200,
    maxRetries: 2,
  })
}

export default {
  OFFICIAL_CHANNEL_CODE,
  OFFICIAL_CHANNEL_URL,
  OFFICIAL_CHANNEL_CTA,
  formatMenuUptime,
  buildMenuNativeFlowNodes,
  resolveOfficialChannelInfo,
  invalidateMenuImageCache,
  getCachedMenuImageBuffer,
  buildChannelPromoButton,
  buildMenuSelectorSections,
  sendMenuPanel,
  sendMenuCarousel,
  sendInteractiveCarousel,
}
