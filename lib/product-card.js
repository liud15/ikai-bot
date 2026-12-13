import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import fetch from 'node-fetch'
import sharp from 'sharp'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ROOT_DIR = path.join(__dirname, '..')

const _B = await import('baileys')
const _Bail = _B.default ? { ..._B, ..._B.default } : { ..._B }
const prepareWAMessageMedia = _Bail.prepareWAMessageMedia ?? (async () => ({}))

const MAX_IMAGE_CACHE = 60
const cardImageCache = new Map()

export const DEFAULT_PRODUCT_GROUP_URL = 'https://chat.whatsapp.com/CaHM4x2m0hhEwbQRWUyEAu'

const DEFAULT_FALLBACK_FILES = [
  path.join(ROOT_DIR, 'src', 'a2ui_thumb.jpg'),
  path.join(ROOT_DIR, 'src', 'perfil.png'),
]

/**
 * Construye los nodos `<biz>` / `<bot>` requeridos para NativeFlow + ProductCard.
 */
export function buildBizNativeFlowNodes(isGroup = true) {
  const bizNode = {
    tag: 'biz',
    attrs: {},
    content: [
      {
        tag: 'interactive',
        attrs: { type: 'native_flow', v: '1' },
        content: [
          {
            tag: 'native_flow',
            attrs: { v: '9', name: 'mixed' },
          },
        ],
      },
    ],
  }
  return isGroup ? [bizNode] : [{ tag: 'bot', attrs: { biz_bot: '1' } }, bizNode]
}

function getCandidateImageUrls(url) {
  const clean = String(url || '').trim()
  if (!clean || !/^https?:\/\//i.test(clean)) return []
  if (clean.includes('pinimg.com') && clean.includes('/originals/')) {
    return [clean.replace('/originals/', '/736x/'), clean]
  }
  return [clean]
}

async function normalizeCardJpeg(rawBuf, { width = 1200, height = 675, preserveAspect = false } = {}) {
  if (!rawBuf || !Buffer.isBuffer(rawBuf) || rawBuf.length === 0) return null
  try {
    const pipeline = sharp(rawBuf).rotate()
    if (preserveAspect) {
      return await pipeline
        .resize(width, width, { fit: 'inside', withoutEnlargement: true })
        .jpeg({ quality: 88 })
        .toBuffer()
    }
    return await pipeline
      .resize(width, height, { fit: 'cover', position: 'attention' })
      .jpeg({ quality: 86 })
      .toBuffer()
  } catch {
    return null
  }
}

function setLruCache(key, buf) {
  if (cardImageCache.has(key)) cardImageCache.delete(key)
  if (cardImageCache.size >= MAX_IMAGE_CACHE) {
    const oldest = cardImageCache.keys().next().value
    if (oldest !== undefined) cardImageCache.delete(oldest)
  }
  cardImageCache.set(key, buf)
}

/**
 * Descarga y normaliza una imagen (o lista de URLs con fallback) a JPEG para
 * tarjetas `productMessage` (mismo formato visual del welcome), con caché LRU.
 */
export async function fetchCardImageBuffer(
  imageInput,
  {
    width = 1200,
    height = 675,
    preserveAspect = false,
    timeoutMs = 5000,
    fallbackFiles = DEFAULT_FALLBACK_FILES,
  } = {}
) {
  const rawInputs = Array.isArray(imageInput) ? imageInput : [imageInput]
  const candidates = []
  const seen = new Set()
  for (const item of rawInputs) {
    for (const u of getCandidateImageUrls(item)) {
      if (!seen.has(u)) {
        seen.add(u)
        candidates.push(u)
      }
    }
  }

  const modeKey = preserveAspect ? `aspect:${width}` : `${width}x${height}`

  for (const tryUrl of candidates) {
    const cacheKey = `${modeKey}:${tryUrl}`
    if (cardImageCache.has(cacheKey)) {
      const hit = cardImageCache.get(cacheKey)
      setLruCache(cacheKey, hit)
      return hit
    }
  }

  for (const tryUrl of candidates) {
    try {
      const res = await fetch(tryUrl, {
        signal: AbortSignal.timeout(timeoutMs),
        headers: {
          Accept: 'image/jpeg,image/png,image/webp,image/*',
          'User-Agent': 'Mozilla/5.0 (compatible; IkaiBot/1.0)',
        },
      })
      if (!res.ok) continue
      const ctype = String(res.headers.get('content-type') || '').toLowerCase()
      if (ctype && !ctype.startsWith('image/') && !ctype.includes('octet-stream')) continue
      const buf = Buffer.from(await res.arrayBuffer())
      if (buf.length === 0 || buf.length > 8 * 1024 * 1024) continue
      const norm = await normalizeCardJpeg(buf, { width, height, preserveAspect })
      if (norm) {
        setLruCache(`${modeKey}:${tryUrl}`, norm)
        return norm
      }
    } catch {}
  }

  // Fallback a recurso local si las URLs fallaron o no existen
  const fbKey = `${modeKey}:local-fallback`
  if (cardImageCache.has(fbKey)) return cardImageCache.get(fbKey)
  for (const filePath of fallbackFiles) {
    try {
      if (filePath && fs.existsSync(filePath)) {
        const raw = await fs.promises.readFile(filePath)
        const norm = await normalizeCardJpeg(raw, { width, height, preserveAspect })
        if (norm) {
          setLruCache(fbKey, norm)
          return norm
        }
      }
    } catch {}
  }

  return null
}

/**
 * Envía una tarjeta interactiva estilo `_welcome.js` (`interactiveMessage` +
 * `header.productMessage` + `body` + `footer` + botones rápidos).
 * Si falla el envío interactivo, cae limpiamente a imagen estándar o texto.
 */
export async function sendProductCard(
  conn,
  chatId,
  {
    imageBuffer = null,
    title = '',
    bodyText = '',
    footerText = '',
    buttons = [],
    listTitle = 'Opciones',
    buttonTitle = 'Ver más',
    productUrl = DEFAULT_PRODUCT_GROUP_URL,
    groupButtonText = '👥 Grupo',
    mentionedJid = [],
    quoted = null,
  } = {}
) {
  if (!conn || !chatId) throw new Error('Conexión o chat inválido para enviar tarjeta.')

  const mentions = Array.isArray(mentionedJid) ? mentionedJid.filter(Boolean) : []
  const quoteOpts = quoted?.key?.id ? { quoted } : {}

  const sendFallback = async () => {
    if (imageBuffer && Buffer.isBuffer(imageBuffer) && typeof conn.sendMessage === 'function') {
      try {
        return await conn.sendMessage(
          chatId,
          { image: imageBuffer, caption: bodyText, mentions },
          quoteOpts
        )
      } catch {}
    }
    return await conn.sendMessage(chatId, { text: bodyText, mentions }, quoteOpts)
  }

  if (!imageBuffer || !Buffer.isBuffer(imageBuffer) || typeof conn.relayMessage !== 'function' || typeof conn.waUploadToServer !== 'function') {
    return await sendFallback()
  }

  try {
    const prepared = await prepareWAMessageMedia(
      { image: imageBuffer },
      { upload: conn.waUploadToServer }
    )
    const imgMsg = prepared?.imageMessage
    if (!imgMsg) {
      return await sendFallback()
    }

    const cleanTitle = String(title || global.botname || 'IKAI BOT').trim().slice(0, 65)
    const cleanProductUrl = String(productUrl || '').trim()
    const safeButtons = Array.isArray(buttons)
      ? buttons
          .filter((b) => b && (b.displayText || b.text) && b.id)
          .slice(0, 4)
      : []

    const ctaButtons = cleanProductUrl
      ? [
          {
            name: 'cta_url',
            buttonParamsJson: JSON.stringify({
              display_text: String(groupButtonText || '👥 Grupo').slice(0, 40),
              url: cleanProductUrl,
              merchant_url: cleanProductUrl,
              icon: 'REVIEW',
            }),
          },
        ]
      : []

    const actionButtons = [
      ...ctaButtons,
      ...safeButtons.map((b) => ({
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
          display_text: String(b.displayText || b.text).slice(0, 40),
          id: String(b.id),
        }),
      })),
    ]

    const nativeButtons = actionButtons.length > 0
      ? [
          ...(actionButtons.length > 1
            ? [{ name: 'single_select', buttonParamsJson: '{"has_multiple_buttons":true}' }]
            : []),
          ...actionButtons,
        ]
      : []

    const contextInfo = {
      ...(quoted?.key?.id && quoted?.message
        ? {
            stanzaId: quoted.key.id,
            participant: quoted.key.participant || quoted.sender || chatId,
            quotedMessage: quoted.message,
          }
        : {}),
      mentionedJid: mentions,
    }

    const payload = {
      interactiveMessage: {
        header: {
          hasMediaAttachment: true,
          productMessage: {
            product: {
              productImage: {
                url: imgMsg.url,
                mimetype: imgMsg.mimetype || 'image/jpeg',
                fileSha256: imgMsg.fileSha256,
                fileLength: String(imgMsg.fileLength),
                height: imgMsg.height || 675,
                width: imgMsg.width || 1200,
                mediaKey: imgMsg.mediaKey,
                fileEncSha256: imgMsg.fileEncSha256,
                directPath: imgMsg.directPath,
                mediaKeyTimestamp: String(imgMsg.mediaKeyTimestamp || Math.floor(Date.now() / 1000)),
                jpegThumbnail: imgMsg.jpegThumbnail || '',
              },
              title: cleanTitle,
              description: '',
              currencyCode: '',
              retailerId: '',
              url: cleanProductUrl,
              productImageCount: 1,
            },
            businessOwnerJid: '0@s.whatsapp.net',
          },
        },
        body: {
          text: String(bodyText || ''),
        },
        ...(footerText ? { footer: { text: String(footerText) } } : {}),
        ...(nativeButtons.length > 0
          ? {
              nativeFlowMessage: {
                buttons: nativeButtons,
                ...(actionButtons.length > 1
                  ? {
                      messageParamsJson: JSON.stringify({
                        bottom_sheet: {
                          in_thread_buttons_limit: 1,
                          divider_indices: actionButtons.map((_, idx) => idx + 1),
                          list_title: listTitle,
                          button_title: buttonTitle,
                        },
                      }),
                    }
                  : {}),
              },
            }
          : {}),
        contextInfo,
      },
    }

    const isGroup = String(chatId || '').endsWith('@g.us')
    return await conn.relayMessage(chatId, payload, {
      additionalNodes: buildBizNativeFlowNodes(isGroup),
    })
  } catch (err) {
    console.warn(`[product-card] Falló tarjeta productMessage, usando fallback: ${err?.message || err}`)
    return await sendFallback()
  }
}
