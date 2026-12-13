// ─────────────────────────────────────────────────────────
//  economia-inventario.js
//  Muestra el inventario del usuario y permite usar ítems.
//
//  Comandos:
//    !inventario  /  !inv       — ver inventario
//    !usar <item> [cantidad]    — usar un ítem del inventario
// ─────────────────────────────────────────────────────────

const MAX_HEALTH = 1000

// Definición de lo que hace cada ítem al usarse
const USABLES = {
  pocion: {
    label:   'Poción de Salud',
    symbol:  '✦',
    use(user, qty) {
      const antes    = user.health
      const curado   = Math.min(qty * 200, MAX_HEALTH - user.health)
      user.health    = Math.min(MAX_HEALTH, user.health + qty * 200)
      return {
        ok: curado > 0,
        msg: curado > 0
          ? `▸ Salud : *${antes.toLocaleString()}* → *${user.health.toLocaleString()}/${MAX_HEALTH.toLocaleString()}* (+${curado.toLocaleString()} HP)`
          : `▸ Estado : Salud al máximo (*${user.health.toLocaleString()}/${MAX_HEALTH.toLocaleString()}*). No se consumió.`
      }
    }
  },
  pocion_s: {
    label:   'Poción Superior',
    symbol:  '⋆',
    use(user, qty) {
      const antes    = user.health
      const curado   = Math.min(qty * 1000, MAX_HEALTH - user.health)
      user.health    = Math.min(MAX_HEALTH, user.health + qty * 1000)
      return {
        ok: curado > 0,
        msg: curado > 0
          ? `▸ Salud : *${antes.toLocaleString()}* → *${user.health.toLocaleString()}/${MAX_HEALTH.toLocaleString()}* (+${curado.toLocaleString()} HP)`
          : `▸ Estado : Salud al máximo (*${user.health.toLocaleString()}/${MAX_HEALTH.toLocaleString()}*). No se consumió.`
      }
    }
  },
}

function ensureUser(user) {
  user.health    = Number.isFinite(user.health)  ? user.health    : MAX_HEALTH
  user.inventory = user.inventory && typeof user.inventory === 'object' ? user.inventory : {}
}

function buildInvText(user) {
  const inv = user.inventory || {}
  const lines = Object.entries(inv).filter(([, qty]) => qty > 0)
  if (lines.length === 0) return '   _Tu inventario está vacío..._'
  return lines.map(([key, qty]) => {
    const item = USABLES[key]
    const label = item ? item.label : key
    const sym = item ? item.symbol : '▸'
    return `   ${sym} *${key}* · ×${qty.toLocaleString()} (${label})`
  }).join('\n')
}

let handler = async (m, { conn, command, text, usedPrefix }) => {
  const user = global.db.data.users[m.sender]
  if (!user) return m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ❌ *SIN REGISTRO* ❌\n\n` +
    ` ⌲ No cuentas con datos registrados\n` +
    `    en el sistema económico actual.\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )
  ensureUser(user)

  // ── VER INVENTARIO ─────────────────────────────────────
  if (/^(inventario|inv|mochila|bag)$/i.test(command)) {
    const invText = buildInvText(user)
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 🎒 *TU INVENTARIO* 🎒\n\n` +
      `${invText}\n\n` +
      ` ◈ *Cómo usar ítems:*\n` +
      `   ▸ *${usedPrefix}usar <item> [cant.]*\n` +
      `   ▸ Ejemplo: *${usedPrefix}usar pocion 2*\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // ── USAR ÍTEM ──────────────────────────────────────────
  const parts    = (text || '').trim().split(/\s+/)
  const itemKey  = (parts[0] || '').toLowerCase()
  const qty      = Math.max(1, Math.floor(Number(parts[1]) || 1))

  if (!itemKey) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *FALTA ESPECIFICAR ÍTEM* ❌\n\n` +
      ` ⌲ Debes indicar el ítem a consumir.\n\n` +
      `   ▸ Ejemplo : *${usedPrefix}usar pocion*\n` +
      `   ▸ Mochila : *${usedPrefix}inventario*\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // Verificar que el ítem es usable
  const usable = USABLES[itemKey]
  if (!usable) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *ÍTEM NO DISPONIBLE* ❌\n\n` +
      ` ⌲ El ítem *${itemKey}* no existe o\n` +
      `    no es un consumible usable.\n\n` +
      `   ▸ Ver ítems : *${usedPrefix}inventario*\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // Verificar que tiene el ítem en inventario
  const enInventario = user.inventory[itemKey] || 0
  if (enInventario < qty) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ❌ *CANTIDAD INSUFICIENTE* ❌\n\n` +
      ` ⌲ No dispones de suficientes unidades\n` +
      `    del ítem solicitado en tu mochila.\n\n` +
      `   ▸ Tienes    : *${enInventario.toLocaleString()}*\n` +
      `   ▸ Necesitas : *${qty.toLocaleString()}*\n\n` +
      `> ✧ Cómpralos usando *${usedPrefix}shop* ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // Aplicar el efecto
  const result = usable.use(user, qty)

  if (result.ok) {
    // Solo consumir si realmente tuvo efecto
    user.inventory[itemKey] = enInventario - qty
    if (user.inventory[itemKey] <= 0) delete user.inventory[itemKey]
  }

  const quedan = user.inventory[itemKey] || 0

  await m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ✨ *${usable.label.toUpperCase()}* ✨\n\n` +
    ` ⌲ Consumido : *×${(result.ok ? qty : 0).toLocaleString()}*\n` +
    ` ${result.msg}\n\n` +
    `   ▸ En mochila : *${quedan.toLocaleString()} ${itemKey}(s)*\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )
}

handler.help    = ['inventario', 'usar <item> [cantidad]']
handler.tags    = ['economy']
handler.command = ['inventario', 'inv', 'mochila', 'bag', 'usar', 'use']


handler.group = true

export default handler
