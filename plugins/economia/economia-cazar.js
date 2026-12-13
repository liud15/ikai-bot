// ═══════════════════════════════════════════════════════════════════
// CAZA RPG — Bestiario Táctico en WhatsApp
// Comandos: .cazar [nombre], .hunt, .cazarhtml, .cazartest
// Formato visual: Tarjeta Nativa con Cabecera ProductImage (estilo Welcome)
// Créditos: IKAIBOT-MD By Liu
// ═══════════════════════════════════════════════════════════════════

import path from 'path'
import { fileURLToPath } from 'url'
import { getRankLabel } from '../../lib/levelRanks.js'
import { loadCachedJson } from '../../lib/static-data-cache.js'
import { fetchCardImageBuffer, sendProductCard } from '../../lib/product-card.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ANIMALES_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'rpg_animales.json')

const SEP = '──────── • ◈ • ────────'

// ─── Configuración de Tiers & Balance ──────────────────────────────
const CREATURE_COOLDOWN = 30 * 60 * 1000 // 30 minutos por criatura
const SESSION_WINDOW    = 30 * 60 * 1000 // ventana de sesión: 30 minutos
const SESSION_MAX       = 3              // máximo de cazas por ventana

const TIER_BADGE = {
  Común:  '🟢 Común',
  Mágico: '🔵 Mágico',
  Épico:  '🟣 Épico',
  Mítico: '🟡 Mítico',
}

const TIER_DANGER_BONUS = {
  Común:  0.20,
  Mágico: 0.22,
  Épico:  0.10,
  Mítico: 0.05,
}

const TIER_XP = {
  Común:  { min: 15,  max: 30  },
  Mágico: { min: 35,  max: 60  },
  Épico:  { min: 65,  max: 100 },
  Mítico: { min: 120, max: 200 },
}

const TIER_DAMAGE = {
  Común:  { min: 50,  max: 120 },
  Mágico: { min: 100, max: 200 },
  Épico:  { min: 180, max: 300 },
  Mítico: { min: 280, max: 450 },
}

const TIER_ESCAPE_CHANCE = {
  Común:  0.65,
  Mágico: 0.50,
  Épico:  0.35,
  Mítico: 0.20,
}

const HABITATS = {
  1: 'Bosque Lunar', 2: 'Pantano de las Esporas', 3: 'Ramas del Árbol de la Tormenta',
  4: 'Campos Volcánicos', 5: 'Cimas de la Montaña Estelar', 6: 'Bosque Encantado',
  7: 'Prado Tóxico', 8: 'Playas de Granito', 9: 'Lago de las Ilusiones',
  10: 'Río Místico', 11: 'Campos de Batalla Abandonados', 12: 'Cavernas del Subsuelo',
  13: 'Bosque Muerto bajo la Luna Roja', 14: 'Ruinas de la Jungla Antigua', 15: 'Cuevas Bioluminiscentes',
  16: 'Cielos de Tormenta Perpetua', 17: 'Cementerio Abandonado', 18: 'Pantano de Ruinas Industriales',
  19: 'Tierras Baldías del Norte', 20: 'Biblioteca de las Sombras', 21: 'Bosque de Árboles Milenarios',
  22: 'Dunas del Desierto Ardiente', 23: 'Cielos de Nubes de Tormenta', 24: 'Tundra Helada del Norte',
  25: 'Ruinas de la Civilización Perdida', 26: 'Jungla Prehistórica', 27: 'Sabana en Llamas',
  28: 'Lagos Subterráneos', 29: 'Tundra Ártica bajo el Trueno', 30: 'Dunas del Desierto Profundo',
  31: 'Tierras Corrompidas', 32: 'Corazón Tectónico', 33: 'Volcán en Erupción Activa',
  34: 'Templo Sagrado en Llamas', 35: 'Reino Devastado', 36: 'Profundidades Insondables',
  37: 'Puertas del Inframundo', 38: 'Bosque Petrificado', 39: 'Vacío del Espacio Cósmico',
  40: 'Castillo Celestial Flotante', 44: 'Fosas Oscuras del Océano', 45: 'Claro del Bosque de Plata',
  46: 'Pantano Carmesí', 47: 'Océano Abierto Nocturno', 48: 'Dunas Doradas al Crepúsculo',
  49: 'Dimensión del Vacío Absoluto', 50: 'Océano Primordial', 51: 'Jardín Maldito',
  52: 'Cimas del Eterno Relámpago', 53: 'Callejones del Mercado Mágico', 54: 'Huertos de Cristal',
  55: 'Aguas Termales Volcánicas', 56: 'Archivos de la Academia Arcana', 57: 'Grutas de Cuarzo Resonante',
  58: 'Jardines de Ceniza Azul', 59: 'Estepas de Tornados Esmeralda', 60: 'Jungla del Tiempo Suspendido',
  61: 'Bosque de Niebla Violeta', 62: 'Desierto de Espejismos de Cristal', 63: 'Cuenca del Río Oscuro',
  64: 'Picos Nevados Carmesí', 65: 'Cañón de Fallas Tectónicas', 66: 'Catedral Gótica en Ruinas',
  67: 'Epicentro del Bosque Oscuro', 68: 'Fosas Abisales Continentales', 69: 'Altar Flotante del Sol Negro',
  70: 'Puente de Estrellas Fugaces', 71: 'Llanuras de Escarcha Eterna', 72: 'Archipiélago Tempestuoso',
  73: 'Altar Bajo Relámpagos', 74: 'Montaña de los Cinco Elementos', 75: 'Horizonte de Sucesos Distorsionado',
  76: 'Laberinto de Piedra Cambiante', 77: 'Orillas del Río del Inframundo', 78: 'Santuario de Memorias Líquidas',
  79: 'Pradera Polar bajo la Aurora', 80: 'Bosque Primordial de Niebla Dorada', 81: 'Bosque Nuboso de Medianoche',
  82: 'Archivo Desértico Enterrado', 83: 'Catedral de Hielo Submarina', 84: 'Cañón Oceánico de Cristal Sonoro',
  85: 'Campo de Huesos al Atardecer', 86: 'Pantano Boreal Invertido', 87: 'Bosque de Bambú Tormentoso',
  88: 'Poza Termal del Santuario', 89: 'Pradera Alta del Bosque Antiguo', 90: 'Selva Hundida Monzónica',
  91: 'Fosa Hadal de Gravedad Imposible', 92: 'Forja Volcánica Subterránea', 93: 'Salar Blanco de Espejismos',
  94: 'Sabana del Observatorio Estelar', 95: 'Zanja Sagrada del Río Profundo', 96: 'Red Subterránea de Raíces',
  97: 'Bambusal de la Montaña Fantasma', 98: 'Observatorio Submarino de Mareas', 99: 'Pirámide Selvática del Vacío',
  100: 'Grieta Dimensional Microscópica',
}

const CAZAR_USUARIO_MSGS = [
  (nombre) => `Apuntaste tu arco hacia *${nombre}*... pero justo antes de disparar te miró fijamente y bajaste el arma avergonzado.`,
  (nombre) => `Intentaste cazar a *${nombre}*, pero se dio la vuelta y preguntó "¿qué haces?". Te retiraste en silencio.`,
  (nombre) => `*${nombre}* detectó tu presencia antes de que pudieras acercarte, sacó el teléfono, te grabó y lo subió al grupo.`,
  (nombre) => `Te adentraste en el bosque buscando a *${nombre}*... pero resulta que *${nombre}* ya estaba allí cazando. Ahora eres la presa.`,
  (nombre) => `Fallaste cada flecha, tropezaste con una raíz y *${nombre}* te tomó una foto desde arriba. La caza terminó antes de empezar.`,
  (nombre) => `El sistema táctico detectó que *${nombre}* supera el nivel de peligro permitido. Cacería abortada por seguridad.`,
  (nombre) => `Te ocultaste tras un arbusto esperando a *${nombre}*... pero te vio de inmediato y preguntó si necesitabas ayuda.`,
  (nombre) => `Desenfundaste tu arma frente a *${nombre}*... y *${nombre}* sacó una de mayor calibre. Guardaste la tuya y pediste disculpas.`,
]

function getAnimalesList() {
  try {
    return loadCachedJson(ANIMALES_PATH)
  } catch (e) {
    console.error('[cazar] Error leyendo rpg_animales.json:', e)
    return null
  }
}

function msToTime(duration) {
  const seconds = Math.max(0, Math.floor((duration / 1000) % 60))
  const minutes = Math.max(0, Math.floor((duration / (1000 * 60)) % 60))
  return `${minutes}m ${seconds < 10 ? '0' : ''}${seconds}s`
}

function buildHealthBar(hp, max = 1000) {
  const pct = Math.max(0, Math.min(1, hp / max))
  const filled = Math.round(pct * 10)
  return '▰'.repeat(filled) + '▱'.repeat(10 - filled)
}

function buildHuntCardCopy({
  animal,
  habitat,
  efectivoPeligro,
  outcomeType,
  damageTaken,
  coinsGained,
  xpGained,
  user,
  hospitalBill,
  fainted,
  rango,
  userTag,
  sesionUsada,
  moneda,
}) {
  const tierLabel = TIER_BADGE[animal.tier] || animal.tier
  const dangerPct = Math.round(efectivoPeligro * 100)

  let bannerTitle = `🏹 ${animal.nombre}`
  let outcomeHeading = '🎯 *CAZA PERFECTA*'
  let story = animal.mensajes?.exito || 'Ejecución limpia: abatiste al objetivo antes de que reaccionara.'

  if (outcomeType === 'perfect') {
    bannerTitle = `🎯 ${animal.nombre} · Caza Perfecta`
  } else if (outcomeType === 'bloody') {
    bannerTitle = `⚔️ ${animal.nombre} · Presa Abatida`
    outcomeHeading = '⚔️ *VICTORIA EN COMBATE*'
    story = animal.mensajes?.derrota || 'El enfrentamiento dejó heridas graves, pero aseguraste la presa.'
  } else {
    bannerTitle = `💨 ${animal.nombre} · Objetivo Evadido`
    outcomeHeading = '💨 *OBJETIVO EVADIDO*'
    story = animal.mensajes?.escape || 'La presa contraatacó y logró escapar hacia la espesura.'
  }

  const lines = [
    `${outcomeHeading} — ${userTag}`,
    `🧭 *Hábitat:* ${habitat} · ${tierLabel}`,
    `⚠️ *Peligro:* ${dangerPct}% · *Incursiones:* ${sesionUsada}/${SESSION_MAX} · *Rango:* ${rango}`,
    '',
    `> _"${story}"_`,
    SEP,
  ]

  if (outcomeType === 'perfect') {
    lines.push(`▢ *Botín:* +${coinsGained.toLocaleString()} ${moneda} · +${xpGained.toLocaleString()} XP`)
  } else if (outcomeType === 'bloody') {
    lines.push(`▢ *Botín:* +${coinsGained.toLocaleString()} ${moneda} · +${xpGained.toLocaleString()} XP`)
    lines.push(`▢ *Daño recibido:* -${damageTaken} HP`)
  } else {
    lines.push(`▢ *Daño recibido:* -${damageTaken} HP _(Sin recompensa)_`)
  }

  if (fainted) {
    lines.push(`▢ *Emergencia médica:* -${hospitalBill.toLocaleString()} ${moneda} _(Salud restaurada)_`)
  }

  lines.push(`▢ *Salud:* ${buildHealthBar(user.health)} *${user.health}/1000 HP*`)
  lines.push(`▢ *Saldo:* ${user.coin.toLocaleString()} ${moneda} · ${user.exp.toLocaleString()} XP`)

  return {
    title: bannerTitle,
    bodyText: lines.join('\n'),
    footerText: `© ${global.botname || 'IkaiBot-MD By Liu'} • Bestiario #${animal.id}`,
  }
}

// ─── Handler Principal ─────────────────────────────────────────────
let handler = async (m, { conn, usedPrefix, text }) => {
  if (!global.db?.data?.users) return
  if (!global.db.data.users[m.sender]) {
    global.db.data.users[m.sender] = { health: 1000, coin: 0, exp: 0 }
  }
  const user = global.db.data.users[m.sender]
  const moneda = global.moneda || 'Coins'
  const pfx = usedPrefix || '.'

  // Respuesta rápida si menciona a un usuario
  if (m.mentionedJid && m.mentionedJid.length > 0) {
    const mencionado = m.mentionedJid[0]
    const nombre = '@' + mencionado.split('@')[0]
    const msgFn = CAZAR_USUARIO_MSGS[Math.floor(Math.random() * CAZAR_USUARIO_MSGS.length)]
    return conn.sendMessage(
      m.chat,
      {
        text: msgFn(nombre),
        mentions: [mencionado],
      },
      { quoted: m }
    )
  }

  const animales = getAnimalesList()
  if (!animales) {
    return m.reply('No se pudo cargar el catálogo del bestiario en este momento.')
  }

  // Sanitización de propiedades del jugador
  user.health = Number.isFinite(user.health) ? user.health : 1000
  user.coin   = Number.isFinite(user.coin) ? user.coin : 0
  user.exp    = Number.isFinite(user.exp) ? user.exp : 0
  if (!user.cazaCooldowns || typeof user.cazaCooldowns !== 'object') user.cazaCooldowns = {}
  if (!user.cazaSesion || typeof user.cazaSesion !== 'object') user.cazaSesion = { inicio: 0, contador: 0 }

  // Reinicio de ventana de sesión de 30 minutos
  if (Date.now() - user.cazaSesion.inicio >= SESSION_WINDOW) {
    user.cazaSesion = { inicio: Date.now(), contador: 0 }
  }

  const estaEnCooldown = (animalId) => {
    const ultimo = user.cazaCooldowns[animalId] || 0
    return (Date.now() - ultimo) < CREATURE_COOLDOWN
  }

  const tiempoRestante = (animalId) => {
    const ultimo = user.cazaCooldowns[animalId] || 0
    return msToTime(CREATURE_COOLDOWN - (Date.now() - ultimo))
  }

  // Verificación de límite de sesión
  if (user.cazaSesion.contador >= SESSION_MAX) {
    const tiempoSesion = msToTime(SESSION_WINDOW - (Date.now() - user.cazaSesion.inicio))
    return m.reply(
      `*LÍMITE DE CACERÍA ALCANZADO*\n\n` +
      `▸ Has completado *${SESSION_MAX}/${SESSION_MAX}* incursiones en esta ventana.\n` +
      `▸ Recarga de energía en: *${tiempoSesion}*\n\n` +
      `> Consulta objetivos disponibles con *${pfx}bestiario*`
    )
  }

  // Verificación de salud mínima
  if (user.health < 500) {
    return m.reply(
      `*SALUD INSUFICIENTE PARA INCURSIÓN*\n\n` +
      `▸ Vitalidad actual: *${user.health} / 1000 HP*\n` +
      `▸ Se requiere un mínimo de *500 HP* para entrar al territorio de caza.\n\n` +
      `> Restaura tus puntos de salud con *${pfx}heal*`
    )
  }

  // ─── Selección de la criatura ────────────────────────────────────
  let animal

  if (text && text.trim().length > 0) {
    const busqueda = text.trim().toLowerCase()
    const encontrado = animales.find((a) => a.nombre.toLowerCase().includes(busqueda))

    if (!encontrado) {
      return m.reply(
        `*OBJETIVO NO REGISTRADO*\n\n` +
        `▸ No existe ninguna criatura coincidente con: *${text.trim()}*\n\n` +
        `> Revisa la lista de especies con *${pfx}bestiario*`
      )
    }

    if (estaEnCooldown(encontrado.id)) {
      const tr = tiempoRestante(encontrado.id)
      return m.reply(
        `*ESPECIE EN REPOSO*\n\n` +
        `▸ *${encontrado.nombre}* fue cazada recientemente.\n` +
        `▸ Regresará a su hábitat en: *${tr}*\n\n` +
        `> Intenta rastrear otra criatura mientras tanto.`
      )
    }

    animal = encontrado
  } else {
    // Distribución de probabilidad por Tier (40% Común | 35% Mágico | 20% Épico | 5% Mítico)
    const porTier = (t) => animales.filter((a) => a.tier === t && !estaEnCooldown(a.id))
    const r = Math.random()
    let pool
    if (r > 0.95) pool = porTier('Mítico')
    else if (r > 0.75) pool = porTier('Épico')
    else if (r > 0.40) pool = porTier('Mágico')
    else pool = porTier('Común')

    if (!pool || pool.length === 0) {
      pool = animales.filter((a) => !estaEnCooldown(a.id))
    }

    if (!pool || pool.length === 0) {
      const proxima = Object.entries(user.cazaCooldowns)
        .map(([id, ts]) => ({ id: parseInt(id, 10), restante: CREATURE_COOLDOWN - (Date.now() - ts) }))
        .filter((x) => x.restante > 0)
        .sort((a, b) => a.restante - b.restante)[0]
      const tiempoProx = proxima ? msToTime(proxima.restante) : '0m 00s'
      return m.reply(
        `*SECTOR DESPEJADO*\n\n` +
        `▸ Todas las criaturas del bestiario se encuentran en enfriamiento.\n` +
        `▸ Próxima reaparición en: *${tiempoProx}*`
      )
    }

    animal = pool[Math.floor(Math.random() * pool.length)]
  }

  // Actualizar estado de sesión y cooldown
  user.cazaCooldowns[animal.id] = Date.now()
  user.cazaSesion.contador += 1

  const habitat = HABITATS[animal.id] || 'Bosque Misterioso'
  const efectivoPeligro = Math.min(1, animal.peligro + (TIER_DANGER_BONUS[animal.tier] || 0))
  const rango = getRankLabel(user.level || 1)
  const userNum = String(m.sender || '').split('@')[0].split(':')[0]
  const userTag = userNum ? `@${userNum}` : (m.pushName || 'Cazador')

  let outcomeType = 'perfect'
  let damageTaken = 0
  let coinsGained = 0
  let xpGained = 0
  let hospitalBill = 0
  let fainted = false

  if (Math.random() < efectivoPeligro) {
    const dmgRange = TIER_DAMAGE[animal.tier] || { min: 50, max: 120 }
    damageTaken = Math.floor(Math.random() * (dmgRange.max - dmgRange.min + 1)) + dmgRange.min
    user.health -= damageTaken

    const escapeChance = TIER_ESCAPE_CHANCE[animal.tier] ?? 0.5
    if (Math.random() < escapeChance) {
      outcomeType = 'escape'
    } else {
      outcomeType = 'bloody'
      coinsGained = Math.floor(Math.random() * (animal.recompensaMax - animal.recompensaMin + 1)) + animal.recompensaMin
      user.coin += coinsGained
      const xpRange2 = TIER_XP[animal.tier] || { min: 15, max: 30 }
      xpGained = Math.floor(Math.random() * ((xpRange2.max - xpRange2.min) / 2 + 1)) + xpRange2.min
      user.exp += xpGained
    }

    if (user.health <= 0) {
      fainted = true
      user.health = 1000
      hospitalBill = Math.floor(user.coin * 0.15)
      user.coin = Math.max(0, user.coin - hospitalBill)
    }
  } else {
    outcomeType = 'perfect'
    coinsGained = Math.floor(Math.random() * (animal.recompensaMax - animal.recompensaMin + 1)) + animal.recompensaMin
    user.coin += coinsGained
    const xpRangeT = TIER_XP[animal.tier] || { min: 15, max: 30 }
    xpGained = Math.floor(Math.random() * (xpRangeT.max - xpRangeT.min + 1)) + xpRangeT.min
    user.exp += xpGained
  }

  const imageBuffer = await fetchCardImageBuffer(animal.foto, { width: 1200, height: 800 })
  const card = buildHuntCardCopy({
    animal,
    habitat,
    efectivoPeligro,
    outcomeType,
    damageTaken,
    coinsGained,
    xpGained,
    user,
    hospitalBill,
    fainted,
    rango,
    userTag,
    sesionUsada: user.cazaSesion.contador,
    moneda,
  })

  const buttons = [
    { text: '🏹 Cazar otra vez', id: `${pfx}cazar` },
    { text: '📖 Ver Bestiario', id: `${pfx}bestiario` },
    user.health < 500
      ? { text: '❤️ Curar Salud', id: `${pfx}heal` }
      : { text: '🎒 Perfil RPG', id: `${pfx}perfil` },
  ]

  await sendProductCard(conn, m.chat, {
    imageBuffer,
    title: card.title,
    bodyText: card.bodyText,
    footerText: card.footerText,
    buttons,
    listTitle: 'Caza RPG',
    buttonTitle: 'Opciones',
    mentionedJid: [m.sender],
    quoted: m,
  })
}

handler.help = ['cazar [nombre]', 'hunt']
handler.tags = ['economy']
handler.command = ['cazar', 'hunt', 'cazarhtml', 'cazartest']
handler.group = true

export default handler
