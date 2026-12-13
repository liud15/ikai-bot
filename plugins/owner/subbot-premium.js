/*
 * ════════════════════════════════════════════════════════════
 * "    SISTEMA DE SUB-BOTS PREMIUM — IkaiBot-MD             "
 * "    Gestión de cupos premium para subbots                 "
 * ════════════════════════════════════════════════════════════
 */

'use strict'

function normalizeNum(input = '') {
  return String(input).replace(/[^0-9]/g, '')
}

const handler = async (m, { conn, text, args, usedPrefix, command }) => {
  // ── Inicializar almacenamiento de subbots premium ──
  global.db.data.premiumSubbots = global.db.data.premiumSubbots || {}

  const sub = (args[0] || '').toLowerCase()
  const rawNum = args.slice(1).join(' ')
  const phone = normalizeNum(rawNum)

  // ── Menú de ayuda ──
  if (!sub || !['add', 'del', 'remove', 'list', 'check', 'info'].includes(sub)) {
    const totalPremium = Object.keys(global.db.data.premiumSubbots).length
    const maxFree = global.subbotFreeSlots || 45

    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      ` ⭐ \`\`\`SISTEMA SUB-BOTS PREMIUM\`\`\` ⭐\n\n` +
      `> ⊹ Gestiona los cupos premium\n` +
      `> ⊹ para tus sub-bots.\n` +
      `>\n` +
      `> ◈ *COMANDOS*\n` +
      `> ▸ \`${usedPrefix}${command} add <número>\`\n` +
      `>    _Registra un subbot premium_\n` +
      `> ▸ \`${usedPrefix}${command} del <número>\`\n` +
      `>    _Remueve el estatus premium_\n` +
      `> ▸ \`${usedPrefix}${command} list\`\n` +
      `>    _Lista todos los premium_\n` +
      `> ▸ \`${usedPrefix}${command} check <número>\`\n` +
      `>    _Verifica si un número es premium_\n` +
      `>\n` +
      `> 📊 *Estadísticas*\n` +
      `> ▸ Cupos Free: *${maxFree}*\n` +
      `> ▸ Premium activos: *${totalPremium}*\n\n` +
      `> ˖⁺ _Ejemplo: ${usedPrefix}${command} add 51XXXXXXXXX_ ⁺˖\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // ── ADD: Registrar subbot premium ──
  if (sub === 'add') {
    if (!phone || phone.length < 7) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `⚠ *Debes especificar un número válido.*\n\n` +
        `> Ejemplo: \`${usedPrefix}${command} add 51XXXXXXXXX\`\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    const bannedPrefixes = Array.isArray(global.bannedSubbotPrefixes) && global.bannedSubbotPrefixes.length > 0
      ? global.bannedSubbotPrefixes
      : ['212', '966', '967', '223', '249']

    if (bannedPrefixes.some(p => phone.startsWith(p))) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `⚠ *No se permite registrar Sub-Bots con prefijos bloqueados (${bannedPrefixes.map(p => '+' + p).join(', ')}).*\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    if (global.db.data.premiumSubbots[phone]) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `⚠ El número *+${phone}* ya está registrado como Sub-Bot Premium.\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    global.db.data.premiumSubbots[phone] = {
      addedAt: Date.now(),
      addedBy: m.sender,
    }

    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      ` ⭐ *SUB-BOT PREMIUM REGISTRADO* ⭐\n\n` +
      `> ⊹ Número: *+${phone}*\n` +
      `> ⊹ Estado: ✅ Premium activo\n` +
      `> ⊹ Registrado: ${new Date().toLocaleString('es-PE', { timeZone: 'America/Lima' })}\n\n` +
      `> ˖⁺ _Este número puede crear sub-bots\n` +
      `> sin restricción de cupos free._ ⁺˖\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // ── DEL / REMOVE: Quitar estatus premium ──
  if (sub === 'del' || sub === 'remove') {
    if (!phone || phone.length < 7) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `⚠ *Debes especificar un número válido.*\n\n` +
        `> Ejemplo: \`${usedPrefix}${command} del 51XXXXXXXXX\`\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    // Buscar coincidencia flexible (por si el número tiene/no tiene código de país)
    const matchKey = Object.keys(global.db.data.premiumSubbots).find(
      (k) => k === phone || k.endsWith(phone) || phone.endsWith(k)
    )

    if (!matchKey) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `⚠ El número *+${phone}* no está registrado como Premium.\n\n` +
        `> Usa \`${usedPrefix}${command} list\` para ver los premium activos.\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    delete global.db.data.premiumSubbots[matchKey]

    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      ` 🗑 *PREMIUM REMOVIDO* 🗑\n\n` +
      `> ⊹ Número: *+${matchKey}*\n` +
      `> ⊹ Estado: ❌ Ya no es premium\n\n` +
      `> ˖⁺ _El subbot ahora ocupa un cupo free._ ⁺˖\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // ── LIST: Listar todos los premium ──
  if (sub === 'list') {
    const entries = Object.entries(global.db.data.premiumSubbots)

    if (entries.length === 0) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `⭐ *SUB-BOTS PREMIUM*\n\n` +
        `> ⊹ No hay subbots premium registrados.\n` +
        `> ⊹ Usa \`${usedPrefix}${command} add <número>\`\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    const listText = entries
      .map(([num, data], i) => {
        const fecha = data.addedAt
          ? new Date(data.addedAt).toLocaleDateString('es-PE', { timeZone: 'America/Lima' })
          : 'Desconocida'
        // Verificar si está activo en global.conns
        const isActive = global.conns?.some(
          (c) => c._sessionPhone === num ||
                 (c?.user?.id || '').split(':')[0] === num
        )
        const estado = isActive ? '🟢 Conectado' : '⚪ Desconectado'
        return `> ${i + 1}. @${num}\n>    ${estado} | Desde: ${fecha}`
      })
      .join('\n\n')

    const mentions = entries.map(([num]) => `${num}@s.whatsapp.net`)

    await conn.sendMessage(
      m.chat,
      {
        text:
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
          `⭐ *SUB-BOTS PREMIUM* ⭐\n\n` +
          `> Total: *${entries.length}* premium(s)\n\n` +
          listText + `\n\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        mentions,
      },
      { quoted: m }
    )
    return
  }

  // ── CHECK / INFO: Verificar si un número es premium ──
  if (sub === 'check' || sub === 'info') {
    if (!phone || phone.length < 7) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `⚠ *Debes especificar un número.*\n\n` +
        `> Ejemplo: \`${usedPrefix}${command} check 51XXXXXXXXX\`\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    const matchKey = Object.keys(global.db.data.premiumSubbots).find(
      (k) => k === phone || k.endsWith(phone) || phone.endsWith(k)
    )

    if (matchKey) {
      const data = global.db.data.premiumSubbots[matchKey]
      const fecha = data.addedAt
        ? new Date(data.addedAt).toLocaleString('es-PE', { timeZone: 'America/Lima' })
        : 'Desconocida'
      const isActive = global.conns?.some(
        (c) => c._sessionPhone === matchKey ||
               (c?.user?.id || '').split(':')[0] === matchKey
      )

      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        ` ⭐ *VERIFICACIÓN PREMIUM* ⭐\n\n` +
        `> ⊹ Número: *+${matchKey}*\n` +
        `> ⊹ Tier: ⭐ *PREMIUM*\n` +
        `> ⊹ Estado: ${isActive ? '🟢 Conectado' : '⚪ Desconectado'}\n` +
        `> ⊹ Registrado: ${fecha}\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    } else {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        ` 🔍 *VERIFICACIÓN PREMIUM* 🔍\n\n` +
        `> ⊹ Número: *+${phone}*\n` +
        `> ⊹ Tier: 🆓 *FREE*\n` +
        `> ⊹ No tiene estatus premium.\n\n` +
        `> ˖⁺ _Usa \`${usedPrefix}${command} add ${phone}\`\n` +
        `> para hacerlo premium._ ⁺˖\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }
  }
}

handler.help    = ['sbpremium add <número>', 'sbpremium del <número>', 'sbpremium list', 'sbpremium check <número>']
handler.tags    = ['owner']
handler.command = /^(sbpremium|subbotpremium|premiumbot|premiumbots)$/i
handler.rowner  = true  // Solo el owner principal puede gestionar premium

export default handler
