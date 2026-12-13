// ═══════════════════════════════════════════════════════════════════
// 🌐 MENU HTML INTERACTIVO NEXT-GEN — Meta AI Rich Response
//  Integración completa de imágenes de los menús de IKAI-BOT
//  Comandos: #htmlmenu, #menutest, #menuhtml, #generalmenu, #viko
// ═══════════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'
import { loadSubbotAssetBuffer, resolveSubbotCustomImage } from '../../lib/bot-context.js'
import fetch from 'node-fetch'

// ── Certificados y firma criptográfica de Meta AI ─────────────────
const SIG = Buffer.from(
  'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YYWpmg==',
  'base64'
)
const CERTS = [
  Buffer.from(
    'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFN/pR5ai/7cEmAXF6S6ox8yj1uUNuxOimHQmwNiYpx5ddvf6uSpbCef5v3UrroH/H+4Erynk0ZHB6mEdWa3jqnWYGxvwPRv62CX+7ONv6PvhZ7/M597sY8c+myldk4kytqR0PcZUBBz0DwxiEjKHK4C6NaHTiA4VsgiA8QtkCZiTF12HE+jIP1arA7aeCZRkqC7Sj6f2WLdtlklL+wqVcGQuLTzlyWCwWWkMFEGe8ctP5yJyK7zTQwHeVLoH3gLy/J50Z7nbImSOkRUGAXlRhGH191+zJkHixqbU68hnOKPleS+kqDqr1Qe2OTSjSTZF08ryjW4paxMYj7n2YcpcFbE4VOuneOqXsqpY7uLe+uuKRhQy2EEUQbmq3DABvoprkQE1xvpdoblx/xJB/33KGG6MxWzW4jWVFXp6mSy/QMVvhePzeISaoy0aj17TVvWhmKlcuIYveWqoIrqkRu0RwPEb0DS+rjgdviBOJDnD/17kz+ZTk14wnu6W1PcEeR/7uZ2DJhQpfeMnhmlSSrLHUbtQB8/3L/TY5HosLV9gRDdKG6PQYrvJ74cScJkqbdkjQIvu8ZZj8x0SPzZa/gXFQwcKJ8w7cHwQmyoo8pbgo0DkyDWOYFi6JZEEy0BM8pemfkScyGN/SDTVbFXx7H0yxb7KkwsZ9U68m7FLgBjFgngfcJwd2PxW66bu2/ZLi3fGKeCNqLkf/RlSKAyZjpMSFqM5YGB1M7qIg0kV0oWaC0OfRQ4MUnGJaIU3iR7CsHFxguPOSZ0rb3RV2X2aLqReBtdVaTUZsSnfTUrnPtohdlJLMnwPFS0kXRi1VFAhB8IZxcYdI7',
    'base64'
  ),
  Buffer.from(
    'TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGGmbxUUtHjf2ZtTYDKVhgvZDASidlcno8lmrWCAGd9s72cPkdwfUN6ngvQ0n4stAaSSw9/H0d12w3b3dioqmYYVB9fxtwOSWQ3I0HEwXc0nsmpo4jALXq0/XM/YqxdbSiQNd1XqVJ2X9RwUwCycLkKlWRx5O9QDYvtYqloDB1cRqWqbHTnhPH6hX01ix41BZ9f1hFdgQHTHfn6T+uJA7+SvjAFs2DqdgDzirCVil+X3x9/PJlfpWTPTywqDH6JRRtwdITuVXj7Iz1dcMe5jogkGsNqKKSk5eRObZpBFS3zCKlsM23Tf1mRpQMt5oeKL4UXYUfcEU5c0eYuBovsNWfyFx0RDobVvFDub36NsNArHyaMQo99sSU/GhXLKHjnVtFSr8GmNMPGt3ZOz6nK4EOH8BzqJ4v4muJtx3AZKqkZFmXUgxu7CUQiJPGHh813b65yWsfWvImUSpNbnk1xAaGvv7GmroEIQmyAfBN2qBHavpytJXECuQ/huSBgzV01CVABBrbHD8aLzmvXEPF5LDgs9TAuRDy+CfPxhBX44H2Fi1rzRIcREtxZHMC2tzYt9WV5og9S6MfIE1iWt3uYtsJbsJJFtf1cX49fyDYhMWv2yPrLLWD9bLxO4Rdcj0wZfbNr4tpzQvrjVk5db1oi5mdw1iLFvRCJhNNA9657DiQi7HJzWFnvPkiQFdoFDzrOHu1+PF6BCY+ea5k2jRnzUvV2ZpQ44PIILAAYdLo4u6VKdh/9alQtbcal6lGW+eLvD5Z1nEaF7f0NtbT+ULIXBb7aoXiCGDgKorPsJRE+LeaBJ//UnV0TXADOaxeEcMndZF0GjfkzZsXXgHNXXetGsUwVteBljCsum0SMZZdhTm0xj9SbK2uxOB93AmZMLY9N3bs8Q2istedqinvEqgLYAztaQslMKVuNKC62PKtwL4sAOg/+gJaVPytuCMqSwJ0psCbgxuoYZ9IZIU3efjXTINNcP+2ZMkBBxLRsMX9bZP0BBhUrvQS7EvoM20l5PPsGTfm4shkVGYU+IWIAOwKW0T/eFW8ePeUvZdNorQCwcQbvJLT0hrQEIBferxe1hL9fnlA7M4tA+V0X1imkFhhCOvkkhbCiDDA==',
    'base64'
  )
]

const BOT_JID = '867051314767696@bot'

// ── Galería de Imágenes Oficiales de los Menús del Bot ────────────
const MENU_GALLERY = [
  { id: '1', title: 'Ikai Golden Hour', url: 'https://files.evogb.win/88rsKC.jpg' },
  { id: '2', title: 'Ikai Night Cafe', url: 'https://files.evogb.win/Yf13in.jpg' },
  { id: '3', title: 'Ikai Campus Bench', url: 'https://files.evogb.win/3SBBq1.jpg' },
  { id: '4', title: 'Ikai Sakura Walk', url: 'https://files.evogb.win/1N6GFQ.jpg' },
  { id: '5', title: 'Ikai Dusk Train', url: 'https://files.evogb.win/iOCbSc.jpg' },
  { id: '6', title: 'Ikai Library Study', url: 'https://files.evogb.win/HnEgPh.jpg' },
  { id: '7', title: 'Ikai Rooftop Breeze', url: 'https://files.evogb.win/AGUFp1.jpg' }
]

// ── Metadatos de Categorías con Portadas Específicas ──────────────
const CATEGORY_META = {
  descargas: {
    id: 'descargas',
    name: 'Descargas',
    emoji: '📥',
    desc: 'YouTube, TikTok, Spotify, MEGA y Mediafire',
    imgUrl: 'https://files.evogb.win/2blbTd.jpg' // Menú 2
  },
  ai: {
    id: 'ai',
    name: 'IA & Bots',
    emoji: '🤖',
    desc: 'Chat IA, Gemini, generación de arte y voz',
    imgUrl: 'https://files.evogb.win/TPzWim.jpg' // Menú 3
  },
  gacha: {
    id: 'gacha',
    name: 'Gacha & Anime',
    emoji: '🌸',
    desc: 'Roll waifus, colecciones, trade y personajes',
    imgUrl: 'https://files.evogb.win/IzOWNV.jpg' // Menú 4
  },
  economia: {
    id: 'economia',
    name: 'Economía & RPG',
    emoji: '🪙',
    desc: 'Perfil, banco, inventario, trabajo y apuestas',
    imgUrl: 'https://files.evogb.win/rCNikx.jpg' // Menú 5
  },
  juegos: {
    id: 'juegos',
    name: 'Juegos HTML5',
    emoji: '🎮',
    desc: 'Flappy, Arkanoid, minijuegos y arcade',
    imgUrl: 'https://files.evogb.win/4BRKyu.jpg' // Menú 6
  },
  herramientas: {
    id: 'herramientas',
    name: 'Herramientas',
    emoji: '🛠️',
    desc: 'Buscadores, utilidades de red y conversor',
    imgUrl: 'https://files.evogb.win/bJGiVX.jpg' // Menú 8
  },
  stickers: {
    id: 'stickers',
    name: 'Stickers & Fun',
    emoji: '🎨',
    desc: 'Creador de stickers, texto animado y edición',
    imgUrl: 'https://files.evogb.win/NMVIb4.jpg' // Menú 7
  },
  grupos: {
    id: 'grupos',
    name: 'Grupos & Admin',
    emoji: '👥',
    desc: 'Moderación, antilink, bienvenidas y ajustes',
    imgUrl: 'https://files.evogb.win/DUSQ3r.jpg' // Menú 9
  },
  owner: {
    id: 'owner',
    name: 'Owner & Dev',
    emoji: '👑',
    desc: 'Comandos exclusivos de administración',
    imgUrl: 'https://files.evogb.win/88rsKC.jpg' // Menú 1
  },
  general: {
    id: 'general',
    name: 'General & Core',
    emoji: '✨',
    desc: 'Menús principales, información y soporte',
    imgUrl: 'https://files.evogb.win/iOCbSc.jpg' // Menú 1
  }
}

// ── Cache de imágenes Base64 en memoria (0ms latencia) ───────────
const imageB64Cache = new Map()

async function getBase64Image(url) {
  if (!url) return ''
  if (imageB64Cache.has(url)) return imageB64Cache.get(url)

  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(6000) })
    if (res.ok) {
      const buf = Buffer.from(await res.arrayBuffer())
      const mime = res.headers.get('content-type') || 'image/jpeg'
      const b64 = `data:${mime};base64,` + buf.toString('base64')
      imageB64Cache.set(url, b64)
      return b64
    }
  } catch (_) {}
  return ''
}

function makeUUID() {
  return [8, 4, 4, 4, 12]
    .map(n => Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join(''))
    .join('-')
}

function escapeHtml(s) {
  return String(s || '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]))
}

function safeJson(obj) {
  return JSON.stringify(obj).replace(/<\//g, '<\\/')
}

function normalizeTag(tag) {
  const t = String(tag || '').trim().toLowerCase()
  if (!t) return 'general'
  if (['descargas', 'descarga', 'download', 'downloader', 'dl'].includes(t)) return 'descargas'
  if (['ai', 'ia', 'openai', 'gemini'].includes(t)) return 'ai'
  if (['gacha', 'anime', 'manga'].includes(t)) return 'gacha'
  if (['economia', 'economy', 'rpg', 'eco'].includes(t)) return 'economia'
  if (['juegos', 'juego', 'game', 'games', 'fun'].includes(t)) return 'juegos'
  if (['herramientas', 'tools', 'tool', 'utilidades', 'utils', 'search', 'buscadores'].includes(t)) return 'herramientas'
  if (['stickers', 'sticker', 's'].includes(t)) return 'stickers'
  if (['grupos', 'grupo', 'group', 'admin', 'admins'].includes(t)) return 'grupos'
  if (['owner', 'creador', 'host', 'bot', 'dev'].includes(t)) return 'owner'
  return 'general'
}

// ── Comandos predeterminados de respaldo ──────────────────────────
const FALLBACK_COMMANDS = {
  descargas: [
    { n: 'play', d: 'Descargar audio de YouTube en MP3' },
    { n: 'ytvid', d: 'Descargar video de YouTube en MP4' },
    { n: 'tiktok', d: 'Descargar videos de TikTok sin marca de agua' },
    { n: 'instagram', d: 'Descargar reels, stories o fotos de Instagram' },
    { n: 'facebook', d: 'Descargar videos públicos de Facebook' },
    { n: 'spotify', d: 'Descargar canciones y pistas de Spotify' },
    { n: 'mediafire', d: 'Descargar archivos directos de MediaFire' },
    { n: 'mega', d: 'Descargar archivos de enlaces MEGA' }
  ],
  ai: [
    { n: 'ia', d: 'Conversar libremente con Inteligencia Artificial' },
    { n: 'dalle', d: 'Generar imágenes y arte digital mediante IA' },
    { n: 'gemini', d: 'Consultas avanzadas con Google Gemini' },
    { n: 'aimusica', d: 'Generar canciones y pistas instrumentales con IA' },
    { n: 'voiceai', d: 'Texto a voz con personajes famosos' }
  ],
  gacha: [
    { n: 'roll', d: 'Tirar ruleta para obtener una waifu o husbando' },
    { n: 'harem', d: 'Ver tu colección de personajes reclamados' },
    { n: 'trade', d: 'Intercambiar personajes con otros jugadores' },
    { n: 'claim', d: 'Casarte o reclamar un personaje en adopción' }
  ],
  economia: [
    { n: 'perfil', d: 'Ver nivel, XP, rango, balance y estadísticas' },
    { n: 'banco', d: 'Depositar o retirar monedas seguras' },
    { n: 'work', d: 'Trabajar y ganar salario diario' },
    { n: 'rob', d: 'Intentar robar monedas a otros usuarios' },
    { n: 'top', d: 'Tabla de clasificación global y millonarios' }
  ],
  juegos: [
    { n: 'flappy', d: 'Juego interactivo Flappy Bird en WhatsApp' },
    { n: 'solar', d: 'Explorador 3D interactivo del Sistema Solar' },
    { n: 'snake', d: 'Clásico juego de la serpiente' },
    { n: 'arkanoid', d: 'Rompebloques arcade interactivo' },
    { n: 'ppt', d: 'Piedra, papel o tijera con apuestas' }
  ],
  herramientas: [
    { n: 'calc', d: 'Calculadora matemática científica' },
    { n: 'traducir', d: 'Traducir texto a cualquier idioma' },
    { n: 'clima', d: 'Consultar pronóstico meteorológico mundial' },
    { n: 'qrcode', d: 'Generar códigos QR personalizados' },
    { n: 'ping', d: 'Medir velocidad de respuesta y latencia' }
  ],
  stickers: [
    { n: 's', d: 'Convertir imagen o video corto a sticker' },
    { n: 'wm', d: 'Editar autor y paquete de un sticker' },
    { n: 'emojimix', d: 'Fusionar dos emojis en un sticker' },
    { n: 'attp', d: 'Crear sticker animado con texto' }
  ],
  grupos: [
    { n: 'tagall', d: 'Mencionar a todos los miembros del grupo' },
    { n: 'kick', d: 'Expulsar a un usuario del grupo (admin)' },
    { n: 'antilink', d: 'Activar o desactivar filtro anti-enlaces' },
    { n: 'mute', d: 'Silenciar el grupo temporalmente' },
    { n: 'link', d: 'Obtener el enlace de invitación oficial' }
  ],
  owner: [
    { n: 'reiniciar', d: 'Reiniciar el bot de forma segura' },
    { n: 'backup', d: 'Generar copia de seguridad de la base de datos' },
    { n: 'setprefix', d: 'Modificar los prefijos activos del bot' },
    { n: 'block', d: 'Bloquear a un usuario malintencionado' }
  ],
  general: [
    { n: 'menu', d: 'Abrir el menú principal clásico' },
    { n: 'htmlmenu', d: 'Abrir este menú web interactivo con portadas' },
    { n: 'info', d: 'Información y estado del bot' },
    { n: 'ping', d: 'Verificar latencia de respuesta' }
  ]
}

// ── Agrupar Comandos Dinámicamente ────────────────────────────────
function collectCategories(isOwner, filterCategory = '') {
  const categorized = {}
  for (const key of Object.keys(CATEGORY_META)) {
    if (key === 'owner' && !isOwner) continue
    categorized[key] = []
  }

  if (global.plugins && typeof global.plugins === 'object') {
    for (const [, plugin] of Object.entries(global.plugins)) {
      if (!plugin || plugin.disabled) continue
      if ((plugin.owner || plugin.rowner) && !isOwner) continue

      const tags = Array.isArray(plugin.tags) ? plugin.tags : ['general']
      const helps = Array.isArray(plugin.help) ? plugin.help : []

      if (!helps.length && plugin.command) {
        const cmdStr = Array.isArray(plugin.command)
          ? plugin.command[0]
          : typeof plugin.command === 'string'
          ? plugin.command.split(',')[0]
          : ''
        if (cmdStr && typeof cmdStr === 'string') helps.push(cmdStr)
      }

      for (const rawTag of tags) {
        const catKey = normalizeTag(rawTag)
        if (catKey === 'owner' && !isOwner) continue
        if (!categorized[catKey]) categorized[catKey] = []

        for (const h of helps) {
          const rawName = String(h).trim().split(' ')[0].replace(/^[\^#./!]/, '')
          if (!rawName) continue
          if (!categorized[catKey].some(item => item.n === rawName)) {
            categorized[catKey].push({
              n: rawName,
              d: plugin.desc || plugin.description || 'Ejecutar comando del bot'
            })
          }
        }
      }
    }
  }

  for (const [key, cmds] of Object.entries(FALLBACK_COMMANDS)) {
    if (key === 'owner' && !isOwner) continue
    if (!categorized[key] || categorized[key].length === 0) {
      categorized[key] = [...cmds]
    }
  }

  const normFilter = normalizeTag(filterCategory)
  if (filterCategory && categorized[normFilter]) {
    const single = {}
    single[normFilter] = categorized[normFilter]
    return single
  }

  return categorized
}

// ── Constructor de la Vista Web HTML Enriquecida ──────────────────
function buildMenuHtml({ botName, userName, userRank, prefix, categoriesData, stats, heroImgB64, galleryImages }) {
  const catsJson = safeJson(categoriesData)
  const prefixJson = safeJson(prefix)
  const galleryJson = safeJson(galleryImages)
  const botNameHtml = escapeHtml(String(botName || 'IKAI BOT').toUpperCase())
  const userNameHtml = escapeHtml(userName || 'Usuario')
  const userRankHtml = escapeHtml(userRank || 'Miembro')

  return `<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8"/>
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no"/>
<style>
*{margin:0;padding:0;box-sizing:border-box;-webkit-tap-highlight-color:transparent;user-select:none}
html,body{background:#06070a;color:#f3f4f6;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;min-height:100vh}
body{display:flex;justify-content:center;align-items:flex-start;padding:10px 8px 30px}
.app{width:100%;max-width:440px;position:relative;z-index:1}

/* Glow Background */
.glow-bg{position:fixed;inset:0;z-index:-1;overflow:hidden;pointer-events:none;background:#050608}
.glow-orb{position:absolute;border-radius:50%;filter:blur(80px);opacity:.35;animation:orbFloat 16s ease-in-out infinite}
.orb1{width:320px;height:320px;background:radial-gradient(circle,#6366f1,#312e81);top:-100px;left:-60px}
.orb2{width:280px;height:280px;background:radial-gradient(circle,#ec4899,#831843);top:220px;right:-80px;animation-delay:-4s}
.orb3{width:260px;height:260px;background:radial-gradient(circle,#06b6d4,#164e63);bottom:-80px;left:20px;animation-delay:-8s}
@keyframes orbFloat{0%,100%{transform:translate(0,0) scale(1)}33%{transform:translate(25px,-35px) scale(1.1)}66%{transform:translate(-20px,25px) scale(.92)}}
@keyframes inUp{from{opacity:0;transform:translateY(16px)}to{opacity:1;transform:translateY(0)}}
@keyframes shimmer{0%{transform:translateX(-100%)}100%{transform:translateX(200%)}}

/* Hero Card */
.hero-card{position:relative;border-radius:22px;overflow:hidden;background:#10121a;border:1px solid rgba(255,255,255,.1);box-shadow:0 16px 40px rgba(0,0,0,.6);animation:inUp .5s ease-out both}
.hero-media{position:relative;width:100%;height:165px;overflow:hidden;background:#0a0b10}
.hero-img{width:100%;height:100%;object-fit:cover;object-position:center 20%;transition:opacity .35s ease,transform .5s ease;display:block}
.hero-overlay{position:absolute;inset:0;background:linear-gradient(180deg,rgba(6,7,10,0.15) 0%,rgba(6,7,10,0.65) 60%,#0e1017 100%)}
.hero-content{padding:0 16px 14px;position:relative;margin-top:-38px;z-index:2}
.hero-top-row{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:8px}
.hero-badges{display:flex;gap:6px;flex-wrap:wrap}
.badge{display:inline-flex;align-items:center;gap:5px;font-size:10px;font-weight:700;padding:4px 9px;border-radius:20px;backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);letter-spacing:.3px}
.badge-verified{background:rgba(16,185,129,.15);border:1px solid rgba(16,185,129,.4);color:#34d399}
.badge-verified .dot{width:5px;height:5px;border-radius:50%;background:#34d399;box-shadow:0 0 6px #34d399}
.badge-tier{background:rgba(99,102,241,.15);border:1px solid rgba(99,102,241,.35);color:#a5b4fc}
.hero-title{font-size:22px;font-weight:900;letter-spacing:-.5px;color:#fff;line-height:1.1}
.gradient-text{background:linear-gradient(135deg,#a5b4fc 0%,#f472b6 50%,#38bdf8 100%);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.hero-desc{font-size:11.5px;color:#94a3b8;margin-top:4px}
.hero-desc b{color:#f1f5f9}

/* Gallery Wallpaper Strip */
.gallery-strip{margin-top:12px;padding-top:10px;border-top:1px solid rgba(255,255,255,.07);display:flex;align-items:center;gap:8px}
.gallery-lbl{font-size:10px;font-weight:700;color:#64748b;text-transform:uppercase;letter-spacing:.6px;white-space:nowrap}
.gallery-scroll{display:flex;gap:6px;overflow-x:auto;scrollbar-width:none;-ms-overflow-style:none;padding:2px}
.gallery-scroll::-webkit-scrollbar{display:none}
.gallery-thumb{width:32px;height:32px;border-radius:9px;overflow:hidden;border:1.5px solid rgba(255,255,255,.12);cursor:pointer;flex-shrink:0;transition:.2s;background:#181924}
.gallery-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.gallery-thumb.active,.gallery-thumb:active{border-color:#38bdf8;box-shadow:0 0 10px rgba(56,189,248,.5);transform:scale(1.1)}

/* Controls & Search */
.control-card{margin-top:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.07);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-radius:18px;padding:12px;animation:inUp .55s ease-out both}
.search-box{position:relative;display:flex;align-items:center;background:rgba(255,255,255,.05);border:1px solid rgba(255,255,255,.09);border-radius:13px;padding:9px 12px;transition:.25s}
.search-box:focus-within{border-color:rgba(165,180,252,.5);background:rgba(255,255,255,.08);box-shadow:0 0 14px rgba(99,102,241,.2)}
.search-box svg{width:16px;height:16px;stroke:#64748b;margin-right:8px;flex-shrink:0}
.search-box input{flex:1;background:transparent;border:none;outline:none;color:#fff;font-size:13px;font-family:inherit}
.search-box input::placeholder{color:#64748b}
.search-clear{background:none;border:none;color:#94a3b8;font-size:14px;cursor:pointer;padding:0 4px;display:none}

.chips{display:flex;gap:6px;overflow-x:auto;padding:10px 2px 2px;scrollbar-width:none;-ms-overflow-style:none}
.chips::-webkit-scrollbar{display:none}
.chip{white-space:nowrap;font-size:11px;font-weight:600;padding:6px 11px;border-radius:20px;background:rgba(255,255,255,.04);border:1px solid rgba(255,255,255,.07);color:#94a3b8;cursor:pointer;transition:.2s}
.chip.active,.chip:active{background:linear-gradient(135deg,#6366f1,#8b5cf6);color:#fff;border-color:transparent;box-shadow:0 4px 12px rgba(99,102,241,.3)}

/* Stats Row */
.stats-grid{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;margin-top:10px}
.stat-pill{background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.06);border-radius:11px;padding:7px 4px;text-align:center}
.stat-pill strong{display:block;font-size:14.5px;font-weight:800;color:#f8fafc}
.stat-pill span{font-size:8.5px;color:#64748b;text-transform:uppercase;letter-spacing:.5px;font-weight:700}

/* Command Cards */
.grid{display:flex;flex-direction:column;gap:10px;margin-top:12px}
.card{position:relative;background:linear-gradient(180deg,rgba(255,255,255,.04),rgba(255,255,255,.015));border:1px solid rgba(255,255,255,.07);backdrop-filter:blur(20px);-webkit-backdrop-filter:blur(20px);border-radius:18px;overflow:hidden;transition:border-color .3s,box-shadow .3s;animation:inUp .6s ease-out both}
.card.open{border-color:rgba(165,180,252,.35);box-shadow:0 12px 32px rgba(0,0,0,.65)}
.card-head{display:flex;align-items:center;gap:12px;padding:12px 14px;cursor:pointer}
.card-head:active{background:rgba(255,255,255,.03)}
.card-thumb{width:44px;height:44px;border-radius:13px;overflow:hidden;border:1px solid rgba(255,255,255,.1);box-shadow:0 4px 12px rgba(0,0,0,.4);flex-shrink:0;position:relative;background:#181924}
.card-thumb img{width:100%;height:100%;object-fit:cover;display:block}
.card-thumb .fallback-icon{position:absolute;inset:0;display:grid;place-items:center;font-size:20px}
.card-info{flex:1;min-width:0}
.card-info h3{font-size:14.5px;font-weight:700;color:#f8fafc;letter-spacing:-.2px;display:flex;align-items:center;gap:6px}
.card-info p{font-size:11px;color:#64748b;margin-top:2px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.card-arrow{width:26px;height:26px;border-radius:50%;background:rgba(255,255,255,.05);display:grid;place-items:center;color:#94a3b8;transition:.35s cubic-bezier(.175,.885,.32,1.275);flex-shrink:0}
.card.open .card-arrow{transform:rotate(90deg);color:#fff;background:rgba(99,102,241,.25)}

/* Category Expanded Banner */
.card-body{max-height:0;overflow:hidden;transition:max-height .45s cubic-bezier(.175,.885,.32,1.1);opacity:0}
.card.open .card-body{max-height:3000px;opacity:1}
.card-body-inner{padding:0 12px 14px;display:flex;flex-direction:column;gap:7px}

.cat-banner{position:relative;width:100%;height:85px;border-radius:12px;overflow:hidden;margin-bottom:6px;border:1px solid rgba(255,255,255,.08)}
.cat-banner img{width:100%;height:100%;object-fit:cover;display:block}
.cat-banner-overlay{position:absolute;inset:0;background:linear-gradient(180deg,transparent 0%,rgba(10,12,18,.85) 100%);display:flex;align-items:flex-end;padding:8px 12px}
.cat-banner-txt{font-size:11px;font-weight:700;color:#f8fafc;text-shadow:0 2px 4px rgba(0,0,0,.8);letter-spacing:.3px}

/* Command Item */
.cmd-row{display:flex;align-items:center;gap:10px;background:rgba(255,255,255,.03);border:1px solid rgba(255,255,255,.05);border-radius:12px;padding:9px 12px;cursor:pointer;transition:.2s}
.cmd-row:active{transform:scale(.98);background:rgba(255,255,255,.07)}
.cmd-icon{width:28px;height:28px;border-radius:8px;background:rgba(255,255,255,.04);display:grid;place-items:center;color:#94a3b8;flex-shrink:0}
.cmd-icon svg{width:13px;height:13px;stroke:currentColor}
.cmd-txt{flex:1;min-width:0}
.cmd-txt b{display:block;font-size:12px;font-weight:700;color:#fff;font-family:ui-monospace,SFMono-Regular,Menlo,monospace}
.cmd-txt small{display:block;font-size:10px;color:#64748b;margin-top:1px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.cmd-action{width:24px;height:24px;border-radius:50%;background:rgba(255,255,255,.04);display:grid;place-items:center;color:#64748b;flex-shrink:0;transition:.2s}
.cmd-action svg{width:12px;height:12px;stroke:currentColor}
.cmd-row.copied{border-color:rgba(16,185,129,.5);background:rgba(16,185,129,.1)}
.cmd-row.copied .cmd-action{color:#10b981;background:rgba(16,185,129,.2)}

/* Toast Pill */
#toast{position:fixed;left:50%;bottom:20px;transform:translateX(-50%) translateY(30px);background:rgba(15,17,23,.96);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);border:1px solid rgba(255,255,255,.15);color:#fff;padding:9px 18px;border-radius:30px;font-size:12px;font-weight:600;opacity:0;pointer-events:none;transition:.35s cubic-bezier(.175,.885,.32,1.275);z-index:99;box-shadow:0 12px 30px rgba(0,0,0,.8);display:flex;align-items:center;gap:8px}
#toast.show{opacity:1;transform:translateX(-50%) translateY(0)}
.empty-notice{text-align:center;padding:24px;color:#64748b;font-size:13px;display:none}
</style>
</head>
<body>
<div class="glow-bg"><div class="glow-orb orb1"></div><div class="glow-orb orb2"></div><div class="glow-orb orb3"></div></div>
<div class="app">
  <!-- Hero Card -->
  <div class="hero-card">
    <div class="hero-media">
      <img id="heroImg" src="${heroImgB64}" alt="Hero Banner" class="hero-img"/>
      <div class="hero-overlay"></div>
    </div>
    <div class="hero-content">
      <div class="hero-top-row">
        <div class="hero-badges">
          <span class="badge badge-verified"><span class="dot"></span>Verificado</span>
          <span class="badge badge-tier">${userRankHtml}</span>
        </div>
      </div>
      <h1 class="hero-title">${botNameHtml} <span class="gradient-text">MENU</span></h1>
      <p class="hero-desc">Bienvenido, <b>${userNameHtml}</b> • Toca un comando para copiar</p>
      
      <!-- Selector de Portadas Interactivas -->
      <div class="gallery-strip">
        <span class="gallery-lbl">🎨 Portadas:</span>
        <div class="gallery-scroll" id="galleryScroll"></div>
      </div>
    </div>
  </div>

  <!-- Search & Category Filters -->
  <div class="control-card">
    <div class="search-box">
      <svg viewBox="0 0 24 24" fill="none" stroke-width="2"><circle cx="11" cy="11" r="7"/><path d="m21 21-4.3-4.3"/></svg>
      <input id="q" placeholder="Buscar comando o categoría..." autocomplete="off"/>
      <button id="qClear" class="search-clear">✕</button>
    </div>
    <div class="chips" id="chips">
      <div class="chip active" data-cat="all">⚡ Todos</div>
    </div>
    <div class="stats-grid">
      <div class="stat-pill"><strong>${stats.categories}</strong><span>Categorías</span></div>
      <div class="stat-pill"><strong>${stats.commands}</strong><span>Comandos</span></div>
      <div class="stat-pill"><strong>${stats.latency}ms</strong><span>Latencia</span></div>
    </div>
  </div>

  <!-- Command Grid -->
  <div class="grid" id="grid"></div>
  <div class="empty-notice" id="emptyNotice">No se encontraron comandos coincidentes 🔍</div>
</div>

<div id="toast"><span id="toastIcon">📋</span><span id="toastMsg">Copiado</span></div>

<script>
(function(){
  var cats = ${catsJson};
  var PREFIX = ${prefixJson};
  var gallery = ${galleryJson};
  var grid = document.getElementById('grid');
  var q = document.getElementById('q');
  var qClear = document.getElementById('qClear');
  var chips = document.getElementById('chips');
  var galleryScroll = document.getElementById('galleryScroll');
  var heroImg = document.getElementById('heroImg');
  var toast = document.getElementById('toast');
  var toastMsg = document.getElementById('toastMsg');
  var emptyNotice = document.getElementById('emptyNotice');
  var tToast = null;
  var currentCat = 'all';

  var audioCtx = null;
  function playClick() {
    try {
      if (!audioCtx) audioCtx = new (window.AudioContext || window.webkitAudioContext)();
      var osc = audioCtx.createOscillator();
      var gain = audioCtx.createGain();
      osc.type = 'sine';
      osc.frequency.setValueAtTime(850, audioCtx.currentTime);
      osc.frequency.exponentialRampToValueAtTime(320, audioCtx.currentTime + 0.035);
      gain.gain.setValueAtTime(0.08, audioCtx.currentTime);
      gain.gain.linearRampToValueAtTime(0, audioCtx.currentTime + 0.035);
      osc.connect(gain);
      gain.connect(audioCtx.destination);
      osc.start();
      osc.stop(audioCtx.currentTime + 0.035);
    } catch(e){}
    try { if (navigator.vibrate) navigator.vibrate(15); } catch(e){}
  }

  function esc(s) {
    return String(s || '').replace(/[&<>"']/g, function(c) {
      return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];
    });
  }

  function pop(m) {
    toastMsg.textContent = m;
    toast.classList.add('show');
    clearTimeout(tToast);
    tToast = setTimeout(function(){ toast.classList.remove('show'); }, 2000);
  }

  function copyText(txt) {
    playClick();
    if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(txt).catch(function(){ fallbackCopy(txt); });
    } else {
      fallbackCopy(txt);
    }
  }

  function fallbackCopy(txt) {
    var ta = document.createElement('textarea');
    ta.value = txt;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    try { document.execCommand('copy'); } catch(e){}
    document.body.removeChild(ta);
  }

  // Populate Gallery Thumbnails
  gallery.forEach(function(g, idx) {
    var thumb = document.createElement('div');
    thumb.className = 'gallery-thumb' + (idx === 0 ? ' active' : '');
    thumb.innerHTML = '<img src="' + esc(g.url) + '" alt="' + esc(g.title) + '" onerror="this.parentElement.style.display=\\'none\\'"/>';
    thumb.addEventListener('click', function() {
      playClick();
      galleryScroll.querySelectorAll('.gallery-thumb').forEach(function(el){ el.classList.remove('active'); });
      thumb.classList.add('active');
      heroImg.style.opacity = '0.3';
      setTimeout(function() {
        heroImg.src = g.url;
        heroImg.style.opacity = '1';
      }, 150);
      pop('Portada: ' + g.title);
    });
    galleryScroll.appendChild(thumb);
  });

  var ARROW_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2.5"><path d="m9 18 6-6-6-6"/></svg>';
  var CMD_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="2"><polyline points="4 17 10 11 4 5"/><line x1="12" y1="19" x2="20" y2="19"/></svg>';
  var CHECK_SVG = '<svg viewBox="0 0 24 24" fill="none" stroke-width="3"><polyline points="20 6 9 17 4 12"/></svg>';

  // Build chips
  cats.forEach(function(c) {
    var chip = document.createElement('div');
    chip.className = 'chip';
    chip.setAttribute('data-cat', c.id);
    chip.textContent = c.emoji + ' ' + c.name;
    chip.addEventListener('click', function() {
      playClick();
      chips.querySelectorAll('.chip').forEach(function(el){ el.classList.remove('active'); });
      chip.classList.add('active');
      currentCat = c.id;
      filterAll();
    });
    chips.appendChild(chip);
  });

  // Build cards
  cats.forEach(function(c) {
    var card = document.createElement('div');
    card.className = 'card';
    card.setAttribute('data-cat-id', c.id);

    var cmdsHtml = '';
    c.cmds.forEach(function(cm) {
      cmdsHtml += '<div class="cmd-row" data-cmd="' + esc(cm.n) + '" data-search="' + esc((cm.n + ' ' + cm.d).toLowerCase()) + '">' +
        '<div class="cmd-icon">' + CMD_SVG + '</div>' +
        '<div class="cmd-txt"><b>' + esc(PREFIX + cm.n) + '</b><small>' + esc(cm.d) + '</small></div>' +
        '<div class="cmd-action">' + ARROW_SVG + '</div>' +
      '</div>';
    });

    var bannerHtml = c.imgUrl
      ? '<div class="cat-banner"><img src="' + esc(c.imgUrl) + '" alt="' + esc(c.name) + '" onerror="this.parentElement.style.display=\\'none\\'"/><div class="cat-banner-overlay"><span class="cat-banner-txt">' + esc(c.emoji + ' ' + c.name.toUpperCase()) + '</span></div></div>'
      : '';

    card.innerHTML = '<div class="card-head">' +
      '<div class="card-thumb">' +
        (c.imgUrl ? '<img src="' + esc(c.imgUrl) + '" alt="' + esc(c.name) + '" onerror="this.style.display=\\'none\\'"/>' : '') +
        '<span class="fallback-icon">' + esc(c.emoji) + '</span>' +
      '</div>' +
      '<div class="card-info"><h3>' + esc(c.name) + '</h3><p>' + esc(c.desc) + '</p></div>' +
      '<div class="card-arrow">' + ARROW_SVG + '</div>' +
    '</div>' +
    '<div class="card-body"><div class="card-body-inner">' + bannerHtml + cmdsHtml + '</div></div>';

    card.querySelector('.card-head').addEventListener('click', function() {
      playClick();
      var wasOpen = card.classList.contains('open');
      grid.querySelectorAll('.card').forEach(function(el){ el.classList.remove('open'); });
      if (!wasOpen) card.classList.add('open');
    });

    card.querySelectorAll('.cmd-row').forEach(function(row) {
      row.addEventListener('click', function(e) {
        e.stopPropagation();
        var cmd = PREFIX + row.getAttribute('data-cmd');
        copyText(cmd);
        row.classList.add('copied');
        var act = row.querySelector('.cmd-action');
        var oldIcon = act.innerHTML;
        act.innerHTML = CHECK_SVG;
        setTimeout(function(){
          row.classList.remove('copied');
          act.innerHTML = oldIcon;
        }, 900);
        pop('Copiado: ' + cmd);
      });
    });

    grid.appendChild(card);
  });

  function filterAll() {
    var qv = q.value.toLowerCase().trim();
    qClear.style.display = qv ? 'block' : 'none';
    var cards = grid.querySelectorAll('.card');
    var visibleCount = 0;

    cards.forEach(function(card) {
      var catId = card.getAttribute('data-cat-id');
      var matchesCat = (currentCat === 'all' || currentCat === catId);
      
      if (!matchesCat) {
        card.style.display = 'none';
        return;
      }

      var rows = card.querySelectorAll('.cmd-row');
      var matchingRows = 0;

      rows.forEach(function(row) {
        var str = row.getAttribute('data-search') || '';
        var matchRow = !qv || str.indexOf(qv) !== -1;
        row.style.display = matchRow ? 'flex' : 'none';
        if (matchRow) matchingRows++;
      });

      var matchesSearch = !qv || (card.textContent.toLowerCase().indexOf(qv) !== -1) || matchingRows > 0;

      if (matchesSearch && (matchingRows > 0 || !qv)) {
        card.style.display = '';
        visibleCount++;
        if (qv && matchingRows > 0) {
          card.classList.add('open');
        }
      } else {
        card.style.display = 'none';
      }
    });

    emptyNotice.style.display = visibleCount === 0 ? 'block' : 'none';
  }

  q.addEventListener('input', filterAll);
  qClear.addEventListener('click', function() {
    q.value = '';
    filterAll();
  });
})();
</script>
</body>
</html>`
}

// ── Transmisión de Mensaje Rich Response ──────────────────────────
async function sendHtmlMenu(conn, jid, html, m, fallbackText, botResponseId) {
  const sections = [
    {
      view_model: {
        __typename: 'GenAISingleLayoutViewModel',
        primitive: {
          __typename: 'GenAIaeacdsnwHtmlPrimitive',
          trusted_sources: ['nijuxi'],
          payload: html
        }
      }
    },
    {
      view_model: {
        __typename: 'GenAISingleLayoutViewModel',
        primitive: {
          __typename: 'GenAIMetadataTextPrimitive',
          text: fallbackText
        }
      }
    }
  ]

  const unifiedBuf = Buffer.from(
    JSON.stringify({
      response_id: botResponseId,
      sections
    })
  )

  const innerMessage = proto.Message.fromObject({
    richResponseMessage: {
      messageType: 1,
      submessages: [
        {
          messageType: 2,
          messageText: fallbackText
        }
      ],
      unifiedResponse: { data: unifiedBuf },
      contextInfo: {
        stanzaId: m.key?.id || '',
        participant: m.key?.participant || m.key?.remoteJid || '',
        quotedMessage: m.message || {},
        forwardingScore: 1,
        isForwarded: true,
        forwardedAiBotMessageInfo: { botJid: BOT_JID },
        forwardOrigin: 4,
        quotedType: 0
      }
    }
  })

  const fullMessage = proto.Message.fromObject({
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: `${global.botname || 'IKAI BOT'} • Menú Web`,
        botResponseId,
        verificationMetadata: {
          proofs: [{ version: 1, useCase: 1, signature: SIG, certificateChain: CERTS }]
        }
      }
    },
    botForwardedMessage: {
      message: innerMessage,
      contextInfo: {
        participant: m.key?.participant || m.key?.remoteJid || '',
        stanzaId: m.key?.id || '',
        quotedMessage: m.message || {}
      }
    }
  })

  return await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}

// ── Handler Principal del Plugin ──────────────────────────────────
let handler = async (m, { conn, args, usedPrefix }) => {
  const t0 = Date.now()
  const prefix = usedPrefix || global.prefix || '#'
  const filterCategory = (args[0] || '').trim().toLowerCase()

  // Permisos y rango
  const senderNum = (m.sender || '').split('@')[0].split(':')[0].replace(/\D/g, '')
  const ownerList = Array.isArray(global.owner)
    ? global.owner.map(o => (Array.isArray(o) ? o[0] : o)).filter(Boolean)
    : []
  const isOwner = m.isOwner || ownerList.some(o => senderNum === o.replace(/\D/g, ''))

  let userRank = '👤 Usuario'
  if (isOwner) userRank = '👑 Creador'
  else if (global.db?.data?.users?.[m.sender]?.premium) userRank = '⭐ VIP'

  const userName = conn.getName ? conn.getName(m.sender) : (m.pushName || 'Usuario')
  const botName = global.botname || 'IKAI BOT-MD'

  // Agrupar categorías
  const categoriesRaw = collectCategories(isOwner, filterCategory)
  const categoriesList = Object.entries(categoriesRaw).map(([key, cmds]) => {
    const meta = CATEGORY_META[key] || { id: key, name: key.toUpperCase(), emoji: '📌', desc: 'Comandos', imgUrl: '' }
    return {
      id: meta.id,
      name: meta.name,
      emoji: meta.emoji,
      desc: meta.desc,
      imgUrl: meta.imgUrl,
      cmds: cmds.sort((a, b) => a.n.localeCompare(b.n, 'es'))
    }
  })

  const totalCommands = categoriesList.reduce((acc, cat) => acc + cat.cmds.length, 0)
  const latency = Math.max(1, Date.now() - t0)

  // Selección de imagen Hero: primero imagen personalizada del Sub-Bot, luego categoría o galería
  const customHero = resolveSubbotCustomImage(conn, 'menu')
  let targetHeroUrl = ''
  const normFilter = normalizeTag(filterCategory)
  if (customHero) {
    targetHeroUrl = customHero
  } else if (filterCategory && CATEGORY_META[normFilter]?.imgUrl) {
    targetHeroUrl = CATEGORY_META[normFilter].imgUrl
  } else {
    const randomPick = MENU_GALLERY[Math.floor(Math.random() * MENU_GALLERY.length)]
    targetHeroUrl = randomPick?.url || global.banner || MENU_GALLERY[0].url
  }

  // Pre-carga en Base64 para el Hero (garantiza renderizado instantáneo en el WebView)
  let heroImgB64 = null
  if (targetHeroUrl.startsWith('local://')) {
    const localBuf = loadSubbotAssetBuffer(targetHeroUrl)
    if (localBuf) {
      heroImgB64 = `data:image/jpeg;base64,${localBuf.toString('base64')}`
    }
  } else {
    heroImgB64 = await getBase64Image(targetHeroUrl)
  }
  if (!heroImgB64 && customHero) {
    const fallbackUrl = CATEGORY_META[normFilter]?.imgUrl || MENU_GALLERY[0].url
    heroImgB64 = await getBase64Image(fallbackUrl)
    targetHeroUrl = fallbackUrl
  }
  if (!heroImgB64 && targetHeroUrl && !targetHeroUrl.startsWith('local://')) {
    heroImgB64 = targetHeroUrl
  }

  const stats = {
    categories: categoriesList.length,
    commands: totalCommands,
    latency
  }

  const html = buildMenuHtml({
    botName,
    userName,
    userRank,
    prefix,
    categoriesData: categoriesList,
    stats,
    heroImgB64,
    galleryImages: MENU_GALLERY
  })

  const botResponseId = 'ikai-menu-' + makeUUID()

  // Resumen textual para fallback en WhatsApp Web
  const fallbackSummary = `╭───❖ *${botName}* ❖───
│ 👤 *Usuario:* ${userName} (${userRank})
│ ⚡ *Comandos:* ${totalCommands}
│ 📁 *Categorías:* ${categoriesList.length}
│ ⏱️ *Latencia:* ${latency}ms
╰──────────────────────────

💡 *Toca descargar en el siguiente mensaje para abrir el Menú Web Interactivo con portadas e imágenes.*`

  try {
    await m.reply(fallbackSummary)
    await sendHtmlMenu(conn, m.chat, html, m, `${botName} • Menú con Imágenes`, botResponseId)
  } catch (err) {
    console.error('[menu-html-test.js] Error al enviar menú HTML enriquecido:', err)
    const textMenu = categoriesList.map(c => `*${c.emoji} ${c.name}* (${c.cmds.length})\n` + c.cmds.slice(0, 10).map(x => `  • \`${prefix}${x.n}\` - ${x.d}`).join('\n')).join('\n\n')
    await conn.reply(m.chat, `⚠️ *Aviso:* Tu cliente no soportó la vista web enriquecida.\n\n${textMenu}`, m)
  }
}

handler.help = ['htmlmenu', 'menutest [categoria]']
handler.tags = ['main', 'herramientas']
handler.command = /^(htmlmenu|menutest|menuhtml|generalmenu|viko)$/i

handler.group = true

export default handler
