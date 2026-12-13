// ══════════════════════════════════════════════════════
//   _autolevelup.js
//   Detecta automáticamente cuando un usuario puede
//   subir de nivel tras cada mensaje y lo notifica.
//   Compatible con LID (Baileys v7)
// ══════════════════════════════════════════════════════

import { canLevelUp, xpRange, findLevel } from '../../lib/levelling.js'
import { getRankLabel, getLevelRank } from '../../lib/levelRanks.js'

let handler = m => m

handler.before = async function (m, { conn, claimGroupAction }) {
    // Solo en grupos con autolevelup activado
    if (!m.isGroup || m.fromMe || m.isBaileys) return
    const chat = global.db.data.chats?.[m.chat]
    if (!chat?.autolevelup) return

    const user = global.db.data.users[m.sender]
    if (!user) return

    user.level = typeof user.level === 'number' && !isNaN(user.level) ? Math.max(0, user.level) : 0
    user.exp   = typeof user.exp === 'number' && !isNaN(user.exp) ? Math.max(0, user.exp) : 0

    // Verificar si puede subir de nivel
    if (!canLevelUp(user.level, user.exp, global.multiplier)) return
    if (claimGroupAction && !(await claimGroupAction({ scope: 'autolevelup' }))) return

    const before = user.level

    // Subir todos los niveles posibles de forma directa
    const targetLevel = findLevel(user.exp, global.multiplier)
    const nuevoNivel = Number.isFinite(targetLevel)
        ? Math.max(before, targetLevel)
        : (targetLevel === Infinity ? 1000000 : before)

    user.level = nuevoNivel

    const nivelesSub = user.level - before
    if (nivelesSub <= 0) return

    const rankAnterior = getRankLabel(before)
    const rankNuevo    = getRankLabel(user.level)
    const rankData     = getLevelRank(user.level)

    // ── Recompensas por subida de nivel ──────────────────
    // Base: monedas y XP proporcionales al nivel alcanzado
    const monedas = Math.floor((Math.random() * 15 + 10) * user.level * 0.5)
    const diamantes = user.level % 10 === 0 ? Math.floor(user.level / 10) : 0
    const xpBonus   = Math.floor((Math.random() * 20 + 10) * nivelesSub)

    user.coin = (user.coin || 0) + monedas
    user.exp  = (user.exp  || 0) + xpBonus
    if (diamantes > 0) user.diamond = (user.diamond || 0) + diamantes

    // XP necesario para siguiente nivel
    const { xp: xpNext } = xpRange(user.level, global.multiplier)

    // Detectar cambio de rango (título nuevo)
    const rankAnteriorData = getLevelRank(before)
    const cambioRango = rankAnteriorData.title !== rankData.title

    // ── Mensaje de felicitación ───────────────────────────
    let msg =
        `✦ *¡SUBISTE DE NIVEL!* ✦\n\n` +
        `👤 *${m.pushName || 'Usuario'}*\n` +
        `━━━━━━━━━━━━━━━━\n` +
        `📉 Nivel anterior » *${before}*\n` +
        `   ${rankAnterior}\n` +
        `📈 Nivel actual   » *${user.level}*\n` +
        `   ${rankNuevo}\n` +
        `━━━━━━━━━━━━━━━━\n` +
        `🎁 *Recompensas:*\n` +
        `  🪙 +${monedas.toLocaleString()} coins\n` +
        `  ✨ +${xpBonus.toLocaleString()} XP bonus`

    if (diamantes > 0) {
        msg += `\n  💎 +${diamantes} diamantes _(cada 10 niveles)_`
    }

    if (cambioRango) {
        msg += `\n━━━━━━━━━━━━━━━━\n` +
               `🏅 *¡Nuevo rango desbloqueado!*\n` +
               `  ${rankData.emoji} *${rankData.title}*`
    }

    msg += `\n━━━━━━━━━━━━━━━━\n` +
           `📊 Próximo nivel: *${xpNext.toLocaleString()} XP* necesarios\n\n` +
           `> _Sigue usando comandos para subir más rápido._`

    await m.reply(msg)
}

export default handler