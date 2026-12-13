// ─────────────────────────────────────────────────────────
//  economia-levelup.js
//  Permite subir de nivel manualmente usando XP acumulada.
//  Solo funciona cuando el autolevelup del grupo está OFF.
//
//  Comandos:
//    !levelup   — sube todos los niveles que el usuario pueda
// ─────────────────────────────────────────────────────────
import { canLevelUp, xpRange, findLevel } from '../../lib/levelling.js'
import { getLevelRank } from '../../lib/levelRanks.js'

let handler = async (m, { conn, usedPrefix }) => {
  const chat = global.db.data.chats[m.chat]
  const user = global.db.data.users[m.sender]
  if (!user) return

  // ── Solo activo cuando autolevelup está DESACTIVADO ──
  if (chat?.autolevelup) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ⚠️ *SUBIDA AUTOMÁTICA* ⚠️\n\n` +
      ` ⌲ El ascenso de nivel automático\n` +
      `    está activado en este grupo.\n\n` +
      `   ▸ Los niveles se otorgan de forma\n` +
      `    automática al participar en el chat.\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  user.level = typeof user.level === 'number' && !isNaN(user.level) ? Math.max(0, user.level) : 0
  user.exp   = typeof user.exp === 'number' && !isNaN(user.exp) ? Math.max(0, user.exp) : 0

  // ── Verificar si puede subir de nivel ───────────────
  if (!canLevelUp(user.level, user.exp, global.multiplier)) {
    const { max } = xpRange(user.level, global.multiplier)
    const falta   = Math.max(0, max - user.exp)
    const rankData = getLevelRank(user.level)
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 🔒 *EXPERIENCIA INSUFICIENTE* 🔒\n\n` +
      ` ⌲ No cuentas con suficiente XP\n` +
      `    para ascender al siguiente nivel.\n\n` +
      `   ▸ Rango actual : *${rankData.title}*\n` +
      `   ▸ Nivel actual : *${user.level.toLocaleString()}*\n` +
      `   ▸ XP acumulada : *${user.exp.toLocaleString()}*\n` +
      `   ▸ Te faltan    : *${falta.toLocaleString()}* XP\n\n` +
      `> ✧ Sigue conversando y participando para ganar la experiencia necesaria ✧\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // ── Subir todos los niveles posibles de forma directa ──
  const before = user.level
  const targetLevel = findLevel(user.exp, global.multiplier)
  const nuevoNivel = Number.isFinite(targetLevel)
    ? Math.max(before, targetLevel)
    : (targetLevel === Infinity ? 1000000 : before)

  if (nuevoNivel <= before) return
  user.level = nuevoNivel

  const rankAnterior = getLevelRank(before)
  const rankNuevo    = getLevelRank(user.level)

  // ── Recompensa cada 5 niveles ────────────────────────
  let recompensaMsg = ''
  const hitos = Math.floor(user.level / 5) - Math.floor(before / 5)
  if (hitos > 0) {
    const factor = Math.min(hitos, 50)
    const monedas = (Math.floor(Math.random() * 4) + 6) * factor   // 6–9 base
    const xpBonus = (Math.floor(Math.random() * 5) + 6) * factor   // 6–10 base
    const curr = typeof moneda !== 'undefined' ? moneda : 'coins'
    user.coin = (user.coin || 0) + monedas
    user.exp  = (user.exp || 0) + xpBonus
    const hitoLabel = hitos > 1 ? `Cada 5 Niveles x${hitos}` : `Cada 5 Niveles`
    recompensaMsg =
      `\n\n ◈ *Bono de Hito (${hitoLabel}):*\n` +
      `   ▸ Monedas : *+${monedas.toLocaleString()}* ${curr}\n` +
      `   ▸ XP Extra  : *+${xpBonus.toLocaleString()}* XP`
  }

  await m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ✨ *¡ASCENSO DE NIVEL!* ✨\n\n` +
    ` ⌲ Nivel anterior : *${before.toLocaleString()}* (${rankAnterior.title})\n` +
    ` ⌲ Nivel actual   : *${user.level.toLocaleString()}* (${rankNuevo.title})\n` +
    `   ▸ XP total     : *${(user.exp || 0).toLocaleString()}*` +
    recompensaMsg +
    `\n\n> ✧ _¡Has alcanzado un nuevo rango de poder!_ ✧\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )
}

handler.help    = ['levelup']
handler.tags    = ['economy']
handler.command = ['levelup', 'subirnivel', 'lvlup']

handler.group = true

export default handler
