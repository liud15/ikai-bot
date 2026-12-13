import path from 'path'
import { fileURLToPath } from 'url'
import { loadCachedJson } from '../../lib/static-data-cache.js'
import {
  DEFAULT_PRODUCT_GROUP_URL,
  fetchCardImageBuffer,
  sendProductCard,
} from '../../lib/product-card.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CHARACTERS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json')

const COOLDOWN_RW = 20 * 60 * 1000 // 20 minutos
const ROLL_EXPIRY = 60 * 1000 // 1 minuto para reclamar antes de que expire
const SEP = '──────── • ◈ • ────────'

let handler = async (m, { conn, usedPrefix }) => {
  const user = global.db.data.users[m.sender]
  const chat = global.db.data.chats[m.chat]
  const pfx = usedPrefix || '#'

  // Inicializar gacha del chat si no existe
  if (!chat.gacha) chat.gacha = { claimed: {}, activeRolls: {} }
  if (!chat.gacha.claimed) chat.gacha.claimed = {}

  // Migración: convertir activeRoll (viejo) a activeRolls (nuevo)
  if (chat.gacha.activeRoll && !chat.gacha.activeRolls) {
    chat.gacha.activeRolls = {}
    if (chat.gacha.activeRoll.userId) {
      chat.gacha.activeRolls[chat.gacha.activeRoll.userId] = {
        charId: chat.gacha.activeRoll.charId,
        timestamp: chat.gacha.activeRoll.timestamp,
      }
    }
    delete chat.gacha.activeRoll
  }
  if (!chat.gacha.activeRolls) chat.gacha.activeRolls = {}

  // Limpiar tiradas expiradas de otros usuarios (mantenimiento)
  const now = Date.now()
  for (const uid of Object.keys(chat.gacha.activeRolls)) {
    if (now - chat.gacha.activeRolls[uid].timestamp > ROLL_EXPIRY) {
      delete chat.gacha.activeRolls[uid]
    }
  }

  // Cooldown
  if (!user.lastRw) user.lastRw = 0
  const diff = now - user.lastRw
  if (diff < COOLDOWN_RW) {
    const remaining = COOLDOWN_RW - diff
    const mins = Math.floor(remaining / 60000)
    const secs = Math.floor((remaining % 60000) / 1000)
    return m.reply(`⏳ Debes esperar *${mins}m ${secs}s* para hacer otra tirada.`)
  }

  // Verificar si el usuario ya tiene una tirada activa sin reclamar
  if (chat.gacha.activeRolls[m.sender]) {
    const existingRoll = chat.gacha.activeRolls[m.sender]
    if (now - existingRoll.timestamp <= ROLL_EXPIRY) {
      return m.reply(`⚠️ Ya tienes una tirada activa sin reclamar.\nUsa *${pfx}claim* para reclamarla o espera a que expire.`)
    } else {
      delete chat.gacha.activeRolls[m.sender]
    }
  }

  // Leer characters.json
  let characters
  try {
    characters = loadCachedJson(CHARACTERS_PATH)
  } catch (e) {
    console.error('[gacha-rw] Error al leer characters.json:', e.message)
    return m.reply(`❌ Error al leer la base de datos de personajes.\n${e.message}`)
  }

  // Filtrar personajes libres (no reclamados en este grupo) y que tengan imagen
  const claimedIds = Object.keys(chat.gacha.claimed)

  // También excluir personajes que están en tiradas activas de otros usuarios (evitar duplicados)
  const activeCharIds = Object.values(chat.gacha.activeRolls).map((r) => r.charId)

  const available = characters.filter((c) => {
    const hasImg = c.img && Array.isArray(c.img) && c.img.length > 0
    const notClaimed = !claimedIds.includes(String(c.id))
    const notInActiveRoll = !activeCharIds.includes(String(c.id))
    return hasImg && notClaimed && notInActiveRoll
  })

  if (available.length === 0) {
    return m.reply('😱 ¡No quedan personajes disponibles en este grupo! Todos han sido reclamados.')
  }

  // Seleccionar personaje aleatorio y ordenar sus imágenes intentando primero una al azar
  const char = available[Math.floor(Math.random() * available.length)]
  const randomImg = char.img[Math.floor(Math.random() * char.img.length)]
  const orderedImgs = [randomImg, ...char.img.filter((img) => img !== randomImg)]

  // Determinar rareza visual según valor
  const value = parseInt(char.value, 10) || 0
  let rarity
  if (value >= 7000) rarity = '⍟ LEGENDARIO ⍟'
  else if (value >= 4000) rarity = '✯ ÉPICO ✯'
  else if (value >= 2000) rarity = '✦ RARO ✦'
  else if (value >= 1000) rarity = '✧ POCO COMÚN ✧'
  else rarity = '⋄ COMÚN ⋄'

  // Guardar tirada activa POR USUARIO (no sobreescribe la de otros)
  chat.gacha.activeRolls[m.sender] = {
    charId: String(char.id),
    timestamp: now,
  }

  // Actualizar cooldown
  user.lastRw = now

  const senderNum = String(m.sender || '').split('@')[0].split(':')[0].replace(/\D/g, '')
  const mentionJid = m.sender.includes('@lid') ? `${senderNum}@lid` : `${senderNum}@s.whatsapp.net`
  const userTag = senderNum ? `@${senderNum}` : (m.pushName || 'Jugador')

  const bodyText =
    `🌸 *TIRADA GACHA* — ${userTag}\n\n` +
    ` ⌲ *Personaje:* ${char.name}\n` +
    ` ⌲ *Anime:* ${char.source}\n` +
    ` ⌲ *Género:* ${char.gender}\n` +
    ` ⌲ *Rareza:* ${rarity}\n` +
    ` ⌲ *Valor:* ${char.value}\n` +
    ` ⌲ *ID:* #${char.id}\n\n` +
    `${SEP}\n` +
    `> ✧ Tienes *1 minuto* para reclamarlo usando *${pfx}claim* (o *${pfx}c*). ✧`

  const imageBuffer = await fetchCardImageBuffer(orderedImgs, { preserveAspect: true })

  await sendProductCard(conn, m.chat, {
    imageBuffer,
    title: `🌸 ${char.name} · ${rarity}`,
    bodyText,
    footerText: `© ${global.botname || 'IkaiBot-MD By Liu'} • Gacha #${char.id}`,
    buttons: [
      { text: '💖 Reclamar', id: `${pfx}claim` },
      { text: '🎴 Mi Harem', id: `${pfx}harem` },
    ],
    listTitle: 'Gacha RPG',
    buttonTitle: 'Opciones',
    productUrl: DEFAULT_PRODUCT_GROUP_URL,
    groupButtonText: '👥 Grupo',
    mentionedJid: [mentionJid],
    quoted: m,
  })
}

handler.help = ['rw']
handler.tags = ['gacha']
handler.command = ['rw', 'roll', 'tirada', 'gacha']
handler.group = true

export default handler
