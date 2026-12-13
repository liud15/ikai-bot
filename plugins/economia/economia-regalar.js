// ---------------------------------------------------------
//  economia-regalar.js
//  Permite regalar ítems del inventario a otro usuario.
//  También permite regalar coins o diamantes.
//
//  Comandos:
//    !regalar @usuario pocion [cantidad]
//    !regalar @usuario coins 500
//    !regalar @usuario diamantes 3
// ---------------------------------------------------------

import { getRealJid } from '../../src/lib/family-utils.js'

// Ítems que se pueden regalar (deben existir en el inventario)
const GIFTABLE_ITEMS = new Set(['pocion', 'pocion_s'])

const COOLDOWN_MS = 5 * 60 * 1000 // 5 minutos entre regalos

function ensureUser(user) {
  user.coin      = Number.isFinite(user.coin)      ? user.coin      : 0
  user.diamond   = Number.isFinite(user.diamond)   ? user.diamond   : 0
  user.inventory = user.inventory && typeof user.inventory === 'object' ? user.inventory : {}
  user.lastgift  = Number.isFinite(user.lastgift)  ? user.lastgift  : 0
}

function msToText(ms) {
  const m = Math.floor(ms / 60000)
  const s = Math.floor((ms % 60000) / 1000)
  return `${m}m ${s}s`
}

let handler = async (m, { conn, text, command, usedPrefix }) => {

  // -- Resolución del destinatario ---------------------
  const rawTargetJid = m.mentionedJid && m.mentionedJid[0]
    ? m.mentionedJid[0]
    : m.quoted?.sender

  // Normalizar LID ? PN usando el mismo patrón que familia
  const targetJid = rawTargetJid ? getRealJid(rawTargetJid) : null
  const senderJid = getRealJid(m.sender)

  if (!targetJid) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 🎁 *REGALO ENTRE JUGADORES* 🎁\n\n` +
      ` ⌲ Uso: *${usedPrefix}regalar @usuario <ítem/coins/diamantes> [cantidad]*\n\n` +
      `   ▸ Ítems regalables: *${[...GIFTABLE_ITEMS].join(', ')}*\n` +
      `   ▸ Coins: *${usedPrefix}regalar @user coins 500*\n` +
      `   ▸ Diamantes: *${usedPrefix}regalar @user diamantes 3*\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  if (targetJid === senderJid) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *ACCIÓN INVÁLIDA* ❌\n\n` +
      ` ⌲ No puedes regalarte a ti mismo.\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const users = global.db.data.users

  if (!users[targetJid]) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *USUARIO NO ENCONTRADO* ❌\n\n` +
      ` ⌲ Ese usuario no tiene datos registrados aún.\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const giver   = users[senderJid] || users[m.sender]
  const receiver = users[targetJid]
  ensureUser(giver)
  ensureUser(receiver)

  // -- Cooldown ----------------------------------------
  const elapsed   = Date.now() - giver.lastgift
  const remaining = COOLDOWN_MS - elapsed
  if (remaining > 0) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ⏳ *TIEMPO DE ESPERA* ⏳\n\n` +
      ` ⌲ Puedes volver a regalar en *${msToText(remaining)}*.\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // -- Parseo del argumento (ítem y cantidad) ----------
  // El texto puede venir con mención integrada, la limpiamos
  const args = (text || '').trim()
    .replace(/@\d+/g, '')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  const rawItem = (args[0] || '').toLowerCase()
  const rawQty  = args[1] || '1'

  if (!rawItem) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❓ *FALTA ÍTEM* ❓\n\n` +
      ` ⌲ Especifica qué quieres regalar.\n\n` +
      `   ▸ Ejemplo: *${usedPrefix}regalar @user pocion 2*\n` +
      `   ▸ Coins: *${usedPrefix}regalar @user coins 300*\n` +
      `   ▸ Diamantes: *${usedPrefix}regalar @user diamantes 3*\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const qty = Math.max(1, Math.floor(Number(rawQty) || 1))

  // -- REGALO DE COINS ---------------------------------
  if (rawItem === 'coins' || rawItem === 'monedas') {
    if (qty < 1) return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ❌ *CANTIDAD INVÁLIDA* ❌\n\n` +
        ` ⌲ La cantidad mínima es 1 coin.\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
    if (giver.coin < qty) {
      return m.reply(
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ❌ *SIN FONDOS* ❌\n\n` +
          ` ⌲ No tienes suficientes coins.\n\n` +
          `   ▸ Tienes: *${giver.coin}*\n` +
          `   ▸ Intentas regalar: *${qty}*\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    giver.coin    -= qty
    receiver.coin += qty
    giver.lastgift = Date.now()

    const targetNum = targetJid.split('@')[0]
    return conn.sendMessage(m.chat, {
      text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🎁 *REGALO ENVIADO* 🎁\n\n` +
            ` ⌲ *${qty.toLocaleString()} coins* ➔ @${targetNum}\n\n` +
            `   ▸ Tu wallet: *${giver.coin.toLocaleString()}*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      mentions: [targetJid, senderJid]
    }, { quoted: m })
  }

  // -- REGALO DE DIAMANTES -----------------------------
  if (rawItem === 'diamantes' || rawItem === 'diamante' || rawItem === 'diamond' || rawItem === 'gems') {
    if (qty < 1) return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ❌ *CANTIDAD INVÁLIDA* ❌\n\n` +
        ` ⌲ La cantidad mínima es 1 diamante.\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
    if (giver.diamond < qty) {
      return m.reply(
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ❌ *SIN FONDOS* ❌\n\n` +
          ` ⌲ No tienes suficientes diamantes.\n\n` +
          `   ▸ Tienes: *${giver.diamond}*\n` +
          `   ▸ Intentas regalar: *${qty}*\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    giver.diamond    -= qty
    receiver.diamond += qty
    giver.lastgift    = Date.now()

    const targetNum = targetJid.split('@')[0]
    return conn.sendMessage(m.chat, {
      text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🎁 *REGALO ENVIADO* 🎁\n\n` +
            ` ⌲ *${qty.toLocaleString()} diamante(s)* ➔ @${targetNum}\n\n` +
            `   ▸ Tus diamantes restantes: *${giver.diamond.toLocaleString()}*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      mentions: [targetJid, senderJid]
    }, { quoted: m })
  }

  // -- REGALO DE ÍTEM ----------------------------------
  if (!GIFTABLE_ITEMS.has(rawItem)) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *ÍTEM INVÁLIDO* ❌\n\n` +
      ` ⌲ *${rawItem}* no es un ítem regalable.\n\n` +
      `   ▸ Ítems disponibles: *${[...GIFTABLE_ITEMS].join(', ')}*\n` +
      `   ▸ Coins: *${usedPrefix}regalar @user coins <cantidad>*\n` +
      `   ▸ Diamantes: *${usedPrefix}regalar @user diamantes <cantidad>*\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const enInventario = giver.inventory[rawItem] || 0
  if (enInventario < qty) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *SIN INVENTARIO* ❌\n\n` +
      ` ⌲ No tienes suficientes *${rawItem}*.\n\n` +
      `   ▸ Tienes: *${enInventario}* | Intentas regalar: *${qty}*\n\n` +
      `> ✧ Cómpralos en *${usedPrefix}shop* ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // Transferir
  giver.inventory[rawItem]    = enInventario - qty
  if (giver.inventory[rawItem] <= 0) delete giver.inventory[rawItem]
  receiver.inventory[rawItem] = (receiver.inventory[rawItem] || 0) + qty
  giver.lastgift              = Date.now()

  // Ítem emoji
  const EMOJIS = { pocion: '🥤', pocion_s: '🧃' }
  const emoji  = EMOJIS[rawItem] || '📦'

  const targetNum2 = targetJid.split('@')[0]
  await conn.sendMessage(m.chat, {
    text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` 🎁 *REGALO ENVIADO* 🎁\n\n` +
          ` ⌲ *${emoji} ${rawItem} ×${qty}* ➔ @${targetNum2}\n\n` +
          `   ▸ Tu inventario: *${giver.inventory[rawItem] || 0} ${rawItem}(s)* restante(s)\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    mentions: [targetJid, senderJid]
  }, { quoted: m })
}

handler.help    = ['regalar @user <item/coins/diamantes> [cantidad]']
handler.tags    = ['economy']
handler.command = ['regalar', 'gift', 'dar']


handler.group = true

export default handler
