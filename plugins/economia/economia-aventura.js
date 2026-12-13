// ═══════════════════════════════════════════════════════════════════
// AVENTURA RPG — Exploración de Biomas & IA Dungeon Master
// Comandos: .aventura, .adventure, .adv [1-100 | nombre]
// Formato visual: Tarjeta Nativa con Cabecera ProductImage (estilo Welcome)
// Créditos: IKAIBOT-MD By Liu
// ═══════════════════════════════════════════════════════════════════

import path from 'path'
import { fileURLToPath } from 'url'
import OpenAI from 'openai'
import { loadCachedJson } from '../../lib/static-data-cache.js'
import { fetchCardImageBuffer, sendProductCard } from '../../lib/product-card.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const LUGARES_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'rpg_lugares.json')

const COOLDOWN_MS = 15 * 60 * 1000 // 15 minutos
const SEP = '──────── • ◈ • ────────'

// ── Configuración NVIDIA NIM (Singleton perezoso) ─────────────────
const NVIDIA_BASE_URL = 'https://integrate.api.nvidia.com/v1'
const NVIDIA_MODEL = 'nvidia/nemotron-3-ultra-550b-a55b'

let _openaiClient = null
let _openaiClientKey = ''

function getOpenAiClient() {
  const apiKey = (global.nvidiaApiKey || process.env.NVIDIA_API_KEY || '').trim()
  if (!apiKey) return null
  if (!_openaiClient || _openaiClientKey !== apiKey) {
    _openaiClient = new OpenAI({ apiKey, baseURL: NVIDIA_BASE_URL })
    _openaiClientKey = apiKey
  }
  return _openaiClient
}

const DM_SYSTEM_PROMPT = `Eres el Dungeon Master (Narrador) de un juego estilo RPG en WhatsApp.
REGLAS:
1. Recibirás las estadísticas de lo que acaba de ocurrirle al jugador (Lugar, Bioma, Resultado).
2. Escribe una narración breve, inmersiva y épica (máximo 260 caracteres) describiendo la escena de acción.
3. Mantén la narración en SEGUNDA PERSONA ("Te adentraste...", "Cruzaste el umbral...").
4. No incluyas cifras numéricas exactas en el texto, solo describe la acción.
5. Sin saludos, introducciones ni comillas envolventes. Responde únicamente con la narrativa.`

async function getNemotronNarration(contextText, defaultText) {
  const client = getOpenAiClient()
  if (!client) return defaultText
  let timer = null
  try {
    const timeoutPromise = new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('Timeout Nemotron')), 3500)
    })

    const completion = await Promise.race([
      client.chat.completions.create({
        model: NVIDIA_MODEL,
        messages: [
          { role: 'system', content: DM_SYSTEM_PROMPT },
          { role: 'user', content: `Genera una micro-narrativa para esto: ${contextText}` },
        ],
        temperature: 0.9,
        top_p: 0.95,
        max_tokens: 130,
        stream: false,
      }),
      timeoutPromise,
    ])

    clearTimeout(timer)
    const reply = completion.choices?.[0]?.message?.content?.trim()
    return reply ? reply.replace(/^["«]|["»]$/g, '') : defaultText
  } catch (_) {
    if (timer) clearTimeout(timer)
    return defaultText
  }
}

function getLugaresList() {
  try {
    return loadCachedJson(LUGARES_PATH)
  } catch (e) {
    console.error('[aventura] Error leyendo rpg_lugares.json:', e)
    return null
  }
}

// ── Clasificación de Biomas y Bonificadores ───────────────────────
const HIGH_REWARD_BIOMES = new Set([
  'Dominios de Calamidades y Raids',
  'Reinos Celestiales y Entre Mundos',
  'Mazmorras y Torres de Babel',
  'Horizontes Celestes y Alta Magia',
  'Noches Encantadas y Sinfonías Lumínicas',
])

const SAFE_HAVEN_BIOMES = new Set([
  'Capitales y Gremios',
  'Agricultura Fantástica y Alquimia',
  'Flora Sublime y Jardines de Maná',
  'Arquitectura Élfica y Acústica',
])

const HIGH_DIAMOND_BIOMES = new Set([
  'Dominios de Calamidades y Raids',
  'Reinos Celestiales y Entre Mundos',
  'Vestigios del Antiguo Mundo',
  'Horizontes Celestes y Alta Magia',
  'Geología Imposible y Santuarios',
  'Noches Encantadas y Sinfonías Lumínicas',
])

const LETHAL_AMBUSH_BIOMES = new Set([
  'Dominios de Calamidades y Raids',
  'Mazmorras y Torres de Babel',
])

function msToTime(duration) {
  const totalSeconds = Math.max(0, Math.floor(duration / 1000))
  const minutes = Math.floor(totalSeconds / 60)
  const seconds = totalSeconds % 60
  return `${minutes}m ${seconds < 10 ? '0' : ''}${seconds}s`
}

function buildHealthBar(hp, max = 1000) {
  const pct = Math.max(0, Math.min(1, hp / max))
  const filled = Math.round(pct * 10)
  return '▰'.repeat(filled) + '▱'.repeat(10 - filled)
}

function buildAdventureCardCopy({
  lugar,
  userTag,
  user,
  outcomeType,
  dynamicStory,
  coinsGained,
  expGained,
  healthLoss,
  diamondDropped,
  fainted,
  hospitalBill,
  moneda,
}) {
  let bannerTitle = `🧭 ${lugar.nombre}`
  let outcomeHeading = '✨ *EXPEDICIÓN EXITOSA*'

  if (diamondDropped) {
    bannerTitle = `💎 ¡Reliquia Hallada! · ${lugar.nombre}`
    outcomeHeading = '💎 *¡HALLAZGO LEGENDARIO!*'
  } else if (outcomeType === 'victory') {
    bannerTitle = `⚔️ ${lugar.nombre} · Victoria`
    outcomeHeading = '⚔️ *MISIÓN CUMPLIDA*'
  } else if (outcomeType === 'minor_loss') {
    bannerTitle = `🩸 ${lugar.nombre} · Victoria Pírrica`
    outcomeHeading = '🩸 *COMBATE SUFRIDO*'
  } else {
    bannerTitle = `💀 ${lugar.nombre} · Emboscada`
    outcomeHeading = '💀 *EMBOSCADA LETAL*'
  }

  const lines = [
    `${outcomeHeading} — ${userTag}`,
    `🗺️ *Sector:* #${lugar.id} · ${lugar.bioma}`,
    '',
    `> _"${dynamicStory}"_`,
    SEP,
  ]

  if (outcomeType === 'victory') {
    lines.push(`▢ *Botín:* +${coinsGained.toLocaleString()} ${moneda} · +${expGained.toLocaleString()} XP`)
    if (diamondDropped) {
      lines.push(`▢ *Reliquia:* +1 Diamante 💎 _(Total: ${user.diamond.toLocaleString()})_`)
    }
  } else if (outcomeType === 'minor_loss') {
    lines.push(`▢ *Botín rescatado:* +${coinsGained.toLocaleString()} ${moneda}`)
    lines.push(`▢ *Daño recibido:* -${healthLoss} HP`)
  } else {
    lines.push(`▢ *Daño crítico:* -${healthLoss} HP`)
    if (fainted) {
      lines.push(`▢ *Evacuación médica:* -${hospitalBill.toLocaleString()} ${moneda} _(Salud restaurada)_`)
    }
  }

  lines.push(`▢ *Salud:* ${buildHealthBar(user.health)} *${user.health}/1000 HP*`)
  lines.push(`▢ *Saldo:* ${user.coin.toLocaleString()} ${moneda} · ${user.exp.toLocaleString()} XP`)

  return {
    title: bannerTitle,
    bodyText: lines.join('\n'),
    footerText: `© ${global.botname || 'IkaiBot-MD By Liu'} • Atlas RPG #${lugar.id}`,
  }
}

// ── Handler Principal ─────────────────────────────────────────────
let handler = async (m, { conn, usedPrefix, text }) => {
  if (!global.db?.data?.users) return
  if (!global.db.data.users[m.sender]) {
    global.db.data.users[m.sender] = { health: 1000, coin: 0, diamond: 0, exp: 0 }
  }
  const user = global.db.data.users[m.sender]
  const moneda = global.moneda || 'Coins'
  const pfx = usedPrefix || '.'

  const lugares = getLugaresList()
  if (!lugares || lugares.length === 0) {
    return m.reply('No se pudo cargar el atlas de regiones en este momento.')
  }

  // Sanitización de estado del jugador
  user.health = Number.isFinite(user.health) ? user.health : 1000
  user.coin = Number.isFinite(user.coin) ? user.coin : 0
  user.diamond = Number.isFinite(user.diamond) ? user.diamond : 0
  user.exp = Number.isFinite(user.exp) ? user.exp : 0
  user.lastadventure = user.lastadventure || 0

  // Verificación de Cooldown (15 min)
  const elapsed = Date.now() - user.lastadventure
  if (elapsed < COOLDOWN_MS) {
    const remaining = msToTime(COOLDOWN_MS - elapsed)
    return m.reply(
      `*EXPEDICIÓN EN ENFRIAMIENTO*\n\n` +
      `▸ Tu grupo acaba de regresar de una incursión.\n` +
      `▸ Tiempo de recuperación: *${remaining}*\n\n` +
      `> Revisa los sectores disponibles con *${pfx}mapa*`
    )
  }

  // Requisito de Salud mínima (800 HP)
  if (user.health < 800) {
    return m.reply(
      `*VITALIDAD INSUFICIENTE*\n\n` +
      `▸ Salud actual: *${user.health} / 1000 HP*\n` +
      `▸ Se requiere un mínimo de *800 HP* para iniciar una expedición.\n\n` +
      `> Restaura tu salud con *${pfx}heal*`
    )
  }

  // Selección de destino (por ID, nombre/bioma o aleatorio)
  let lugar = null
  if (text && text.trim()) {
    const query = text.trim().toLowerCase()
    const idQuery = parseInt(query, 10)
    if (!Number.isNaN(idQuery)) {
      lugar = lugares.find((l) => l.id === idQuery)
    }
    if (!lugar) {
      lugar = lugares.find(
        (l) => l.nombre.toLowerCase().includes(query) || l.bioma.toLowerCase().includes(query)
      )
    }
    if (!lugar) {
      return m.reply(
        `*REGIÓN NO ENCONTRADA*\n\n` +
        `▸ No existe ningún sector coincidente con: *${text.trim()}*\n` +
        `▸ Ingresa un ID del *1 al ${lugares.length}* o consulta *${pfx}mapa*`
      )
    }
  } else {
    lugar = lugares[Math.floor(Math.random() * lugares.length)]
  }

  let userName = 'Explorador'
  try {
    userName = conn.getName ? await conn.getName(m.sender) : (m.pushName || 'Explorador')
  } catch (_) {
    userName = m.pushName || 'Explorador'
  }
  if (!userName || typeof userName !== 'string' || userName.includes('@')) {
    userName = m.pushName || 'Explorador'
  }
  if (!userName || typeof userName !== 'string') userName = 'Explorador'

  const userNum = String(m.sender || '').split('@')[0].split(':')[0]
  const userTag = userNum ? `@${userNum}` : userName

  // Registrar timestamp de aventura
  user.lastadventure = Date.now()

  const rng = Math.random()
  let outcomeType = 'victory'
  let coinsGained = 0
  let expGained = 0
  let healthLoss = 0
  let diamondDropped = false
  let fainted = false
  let hospitalBill = 0
  let contextPrompt = ''
  let defaultStory = ''

  // 1. VICTORIA (60%)
  if (rng >= 0.40) {
    outcomeType = 'victory'
    coinsGained = Math.floor(Math.random() * (2500 - 1000 + 1)) + 1000
    expGained = Math.floor(Math.random() * (500 - 200 + 1)) + 200

    if (HIGH_REWARD_BIOMES.has(lugar.bioma)) {
      coinsGained = Math.floor(coinsGained * 1.3)
      expGained = Math.floor(expGained * 1.4)
    }

    user.coin += coinsGained
    user.exp += expGained

    const diamondThreshold = HIGH_DIAMOND_BIOMES.has(lugar.bioma) ? 0.90 : 0.95
    if (Math.random() > diamondThreshold) {
      user.diamond += 1
      diamondDropped = true
    }

    contextPrompt = `El explorador ${userName} viajó a ${lugar.nombre} (Bioma: ${lugar.bioma}, ${lugar.descripcion}). Superó los peligros de la región de forma impecable y aseguró un gran botín.`
    defaultStory = lugar.mensajes?.exito || 'Superaste las defensas ancestrales del sector y aseguraste sus reliquias intactas.'

  // 2. VICTORIA PÍRRICA (25%)
  } else if (rng >= 0.15) {
    outcomeType = 'minor_loss'
    healthLoss = Math.floor(Math.random() * (300 - 150 + 1)) + 150
    coinsGained = Math.floor(Math.random() * (300 - 100 + 1)) + 100

    if (SAFE_HAVEN_BIOMES.has(lugar.bioma)) {
      healthLoss = Math.floor(healthLoss * 0.75)
    }

    user.health -= healthLoss
    user.coin += coinsGained

    contextPrompt = `El explorador ${userName} viajó a ${lugar.nombre} (Bioma: ${lugar.bioma}, ${lugar.descripcion}). Logró sobrevivir al enfrentamiento sufriendo heridas moderadas y rescatando un botín reducido.`
    defaultStory = lugar.mensajes?.derrota_menor || 'Te abriste paso entre amenazas hostiles sufriendo desgaste físico, pero lograste extraer parte del botín.'

  // 3. EMBOSCADA (15%)
  } else {
    outcomeType = 'ambush'
    healthLoss = Math.floor(Math.random() * (500 - 300 + 1)) + 300

    if (LETHAL_AMBUSH_BIOMES.has(lugar.bioma)) {
      healthLoss = Math.floor(healthLoss * 1.2)
    }

    user.health -= healthLoss

    contextPrompt = `El explorador ${userName} viajó a ${lugar.nombre} (Bioma: ${lugar.bioma}, ${lugar.descripcion}). Sufrió una emboscada repentina por entidades colosales, recibiendo daño severo y viéndose forzado a retirarse sin botín.`
    defaultStory = lugar.mensajes?.emboscada || 'Una anomalía hostil te interceptó por sorpresa causándote heridas críticas antes de tu retirada.'

    if (user.health <= 0) {
      fainted = true
      user.health = 1000
      hospitalBill = Math.floor(user.coin * 0.15)
      user.coin = Math.max(0, user.coin - hospitalBill)
    }
  }

  // Ejecución en paralelo: Narrativa IA Nemotron + descarga/normalización de portada
  const [dynamicStory, imageBuffer] = await Promise.all([
    getNemotronNarration(contextPrompt, defaultStory),
    fetchCardImageBuffer(lugar.foto),
  ])

  const card = buildAdventureCardCopy({
    lugar,
    userTag,
    user,
    outcomeType,
    dynamicStory,
    coinsGained,
    expGained,
    healthLoss,
    diamondDropped,
    fainted,
    hospitalBill,
    moneda,
  })

  const buttons = [
    { text: '🗺️ Ver Mapa', id: `${pfx}mapa` },
    user.health < 800
      ? { text: '❤️ Curar Salud', id: `${pfx}heal` }
      : { text: '🎒 Perfil RPG', id: `${pfx}perfil` },
  ]

  await sendProductCard(conn, m.chat, {
    imageBuffer,
    title: card.title,
    bodyText: card.bodyText,
    footerText: card.footerText,
    buttons,
    listTitle: 'Atlas RPG',
    buttonTitle: 'Opciones',
    mentionedJid: [m.sender],
    quoted: m,
  })
}

handler.help = ['aventura', 'aventura <1-100|lugar>']
handler.tags = ['economy']
handler.command = ['aventura', 'adventure', 'adv']
handler.group = true

export default handler
