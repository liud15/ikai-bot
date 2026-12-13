// ───────────────────────────────────────────────────
//  user-cumple.js
//  Permite registrar fechas de cumpleaños, consultar próximos
//  del grupo y crear eventos nativos de WhatsApp.
//
//  Comandos:
//    #cumple DD/MM          → registra tu cumpleaños
//    #cumple DD/MM/AAAA     → registra con año (para calcular edad)
//    #cumple ver            → muestra tu cumpleaños guardado
//    #cumple borrar         → elimina tu cumpleaños
//    #cumple @usuario       → ver cumpleaños de alguien (PN o LID)
//    #cumple evento         → crea tu evento nativo de cumpleaños en el grupo
//    #proximoscumples       → lista cumpleaños próximos del grupo
// ───────────────────────────────────────────────────

import {
  EMOJIS_MES,
  MESES_ES,
  collectGroupBirthdays,
  extractEventFlags,
  findUserBirthdayRecord,
  getNextBirthdayInfo,
  parseBirthdayString,
  sendBirthdayEventForMember,
} from '../../lib/event-utils.js'

function formatBirthdayLine(diasFaltan, prefixMention = '') {
  if (diasFaltan === 0) {
    return prefixMention ? `🎉 ¡*Hoy es el cumpleaños* de ${prefixMention}! 🎂` : `🎉 ¡*Hoy es tu cumpleaños!* 🎂🎊`
  }
  if (diasFaltan === 1) {
    return prefixMention ? `🕐 *Mañana* es el cumpleaños de ${prefixMention}!` : `🕐 ¡Mañana es tu cumpleaños!`
  }
  return prefixMention
    ? `📅 Faltan *${diasFaltan} días* para su cumpleaños.`
    : `📅 Faltan *${diasFaltan} días* para tu cumpleaños.`
}

// ── Handler principal ────────────────────────────────
let handler = async (m, { conn, args, text, usedPrefix, command, participants }) => {
  if (!global.db.data.users[m.sender]) {
    global.db.data.users[m.sender] = {}
  }

  const cmdLower = String(command || '').toLowerCase()
  const arg0 = String(args?.[0] || '').toLowerCase().trim()

  // ── 1. Lista de próximos cumpleaños del grupo (`#proximoscumples`, `#cumples`, `#cumple lista`) ──
  if (
    /^(proximoscumples|próximoscumples|cumples|cumpleanosgrupo|cumpleañosgrupo)$/i.test(cmdLower) ||
    ['lista', 'list', 'proximos', 'próximos', 'grupo', 'top'].includes(arg0)
  ) {
    const upcoming = await collectGroupBirthdays(participants, conn)
    if (upcoming.length === 0) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🎂 *CUMPLEAÑOS DEL GRUPO* 🎂\n\n` +
        ` ⌲ Nadie en este grupo ha registrado su fecha aún.\n` +
        ` ⌲ Regístrate con: *${usedPrefix}cumple DD/MM*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    const shown = upcoming.slice(0, 20)
    const mentions = shown.map((u) => u.mentionJid).filter(Boolean)
    const rows = shown.map((u) => {
      const { day, month, daysUntil, turningAge } = u.info
      const em = EMOJIS_MES[month - 1]
      const fecha = `${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}`
      const tag = u.digits ? `@${u.digits}` : u.name
      const edadStr = turningAge && turningAge > 0 ? ` (${turningAge})` : ''
      const countdown =
        daysUntil === 0
          ? '🎉 *¡HOY!*'
          : daysUntil === 1
            ? '🕐 *Mañana*'
            : `en ${daysUntil}d`
      return `▸ ${em} ${fecha} — ${tag}${edadStr} · _${countdown}_`
    })

    return conn.sendMessage(
      m.chat,
      {
        text:
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` 🎂 *PRÓXIMOS CUMPLEAÑOS* 🎂\n\n` +
          rows.join('\n') +
          (upcoming.length > 20 ? `\n\n_...y ${upcoming.length - 20} más registrados_` : '') +
          `\n\n> 📅 Crea el evento nativo de alguien: *${usedPrefix}eventocumple @usuario*\n` +
          `> ✦ Modo automático: *${usedPrefix}autocumples on*\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        mentions,
      },
      { quoted: m }
    )
  }

  // ── 2. Crear evento nativo rápido desde `#cumple evento [@usuario]` ──
  if (arg0 === 'evento' || arg0 === 'event') {
    const subText = String(text || '').replace(/^\s*(?:evento|event)\s*/i, '')
    const flags = extractEventFlags(subText)
    if (flags.reminderError) {
      return m.reply(`《✧》 ${flags.reminderError}`)
    }
    const rawTarget = (m.mentionedJid && m.mentionedJid[0]) || m.quoted?.sender || m.sender
    const record = await findUserBirthdayRecord(rawTarget, { participants, conn })
    if (!record?.birthday) {
      return m.reply(
        `《✧》 *@${record?.digits || rawTarget.split('@')[0]}* no tiene un cumpleaños guardado.\n` +
        `> ✦ Regístralo primero con *${usedPrefix}cumple DD/MM*`,
        null,
        { mentions: [rawTarget] }
      )
    }
    const { info, eventName, hasCoverImage } = await sendBirthdayEventForMember(conn, m.chat, record, {
      callType: flags.callType,
      extraGuestsAllowed: flags.extraGuestsAllowed,
      hasReminder: flags.hasReminder,
      reminderOffsetSec: flags.reminderOffsetSec,
      coverUrl: flags.coverUrl,
      disableCover: flags.disableCover,
      quoted: m,
    })
    await m.react('🎂').catch(() => {})
    return m.reply(
      `🎂 Evento nativo creado: *${eventName}*\n` +
      `> 📅 ${String(info.day).padStart(2, '0')} de ${MESES_ES[info.month - 1]} (${info.daysUntil === 0 ? '¡hoy!' : `en ${info.daysUntil} día(s)`}) · 🔔 ${flags.reminderLabel}${hasCoverImage ? ' · 🖼️ Con portada' : ''}`,
      null,
      { mentions: [record.mentionJid] }
    )
  }

  // ── 3. Ver cumpleaños de otro usuario (LID-aware) ───────────────
  const mentionedJid = (m.mentionedJid && m.mentionedJid[0]) || null
  if (mentionedJid) {
    const record = await findUserBirthdayRecord(mentionedJid, { participants, conn })
    if (!record?.birthday) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *SIN REGISTRO* ⚠️\n\n ⌲ *${record?.name || 'Ese usuario'}* no tiene ningún cumpleaños registrado en el bot.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }
    const { day, month, year } = record.birthday
    const info = getNextBirthdayInfo(record.birthday)
    const emojiMes = EMOJIS_MES[month - 1]
    const edadStr = info.turningAge && info.daysUntil > 0
      ? ` (cumplirá ${info.turningAge} años)`
      : (info.currentAge !== null ? ` (${info.currentAge} años)` : '')
    const mentionTag = record.digits ? `@${record.digits}` : record.name

    return conn.sendMessage(
      m.chat,
      {
        text:
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ${emojiMes} *CUMPLEAÑOS DE ${record.name.toUpperCase()}* ${emojiMes}\n\n` +
          ` ⌲ *Fecha:* ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}${year ? `/${year}` : ''} (${MESES_ES[month - 1]})${edadStr}\n\n` +
          `   ▸ ${formatBirthdayLine(info.daysUntil, mentionTag)}\n\n` +
          `> 📅 Crear evento nativo: *${usedPrefix}eventocumple @usuario*\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        mentions: [record.mentionJid],
      },
      { quoted: m }
    )
  }

  const user = global.db.data.users[m.sender]

  // ── 4. Ver propio cumpleaños ──────────────────────────
  if (arg0 === 'ver' || arg0 === 'show' || arg0 === 'info') {
    if (!user.birthday) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ⚠️ *SIN REGISTRO* ⚠️\n\n` +
        ` ⌲ No tienes ningún cumpleaños registrado.\n\n` +
        `   ▸ Usa *${usedPrefix}cumple DD/MM* para registrarlo.\n` +
        `   ▸ Ejemplo: *${usedPrefix}cumple 15/03*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }
    const { day, month, year } = user.birthday
    const info = getNextBirthdayInfo(user.birthday)
    const emojiMes = EMOJIS_MES[month - 1]
    const edadStr = info.currentAge !== null ? ` · Edad: ${info.currentAge} años` : ''

    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ${emojiMes} *TU CUMPLEAÑOS* ${emojiMes}\n\n` +
      ` ⌲ *Fecha:* ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}${year ? `/${year}` : ''} (${MESES_ES[month - 1]})${edadStr}\n\n` +
      `   ▸ ${formatBirthdayLine(info.daysUntil)}\n\n` +
      `> 📅 Crear evento en este grupo: *${usedPrefix}cumple evento*\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  // ── 5. Borrar cumpleaños ──────────────────────────────
  if (arg0 === 'borrar' || arg0 === 'delete' || arg0 === 'reset' || arg0 === 'eliminar') {
    if (!user.birthday) {
      return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *ERROR* ⚠️\n\n ⌲ No tienes ningún cumpleaños registrado para eliminar.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }
    delete user.birthday
    await m.react('🗑️').catch(() => {})
    return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🗑️ *CUMPLEAÑOS ELIMINADO* 🗑️\n\n ⌲ Tu fecha de cumpleaños ha sido eliminada de la database.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
  }

  // ── 6. Parsear y registrar nueva fecha ────────────────
  const rawDate = args.join('/')
  const parsed = parseBirthdayString(rawDate)

  if (!parsed) {
    return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 🎂 *REGISTRO DE CUMPLEAÑOS* 🎂\n\n` +
      ` ⌲ Registra tu fecha de cumpleaños en el bot.\n\n` +
      ` ⌲ *Uso:*\n` +
      `   ▸ *${usedPrefix}cumple DD/MM* (Solo día y mes)\n` +
      `   ▸ *${usedPrefix}cumple DD/MM/AAAA* (Con año)\n` +
      `   ▸ *${usedPrefix}cumple ver* (Ver tu cumpleaños)\n` +
      `   ▸ *${usedPrefix}cumple borrar* (Eliminar)\n` +
      `   ▸ *${usedPrefix}cumple @usuario* (Ver de alguien)\n` +
      `   ▸ *${usedPrefix}cumple evento* (Crear evento nativo en el grupo)\n` +
      `   ▸ *${usedPrefix}proximoscumples* (Ver cumpleaños del grupo)\n\n` +
      ` ⌲ *Ejemplos:*\n` +
      `   ▸ ${usedPrefix}cumple 15/03\n` +
      `   ▸ ${usedPrefix}cumple 07/12/2000\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const { day, month, year } = parsed
  user.birthday = { day, month, year }

  const emojiMes = EMOJIS_MES[month - 1]
  const info = getNextBirthdayInfo(user.birthday)
  const edadStr = info.currentAge !== null ? ` (${info.currentAge} años actualmente)` : ''

  await m.react('🎂').catch(() => {})
  await m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ${emojiMes} *CUMPLEAÑOS REGISTRADO* ${emojiMes}\n\n` +
    ` ⌲ *Fecha:* ${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}${year ? `/${year}` : ''} (${MESES_ES[month - 1]})${edadStr}\n\n` +
    `   ▸ ${formatBirthdayLine(info.daysUntil)}\n\n` +
    `> 📅 Puedes crear el evento en WhatsApp con *${usedPrefix}cumple evento*\n` +
    `> ✧ Tu cumpleaños ya aparece en tu *${usedPrefix}perfil* ✧\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )

  // Si el grupo activó autocumples y el cumpleaños cae hoy o dentro de la ventana, crear el evento nativo de inmediato
  const chat = global.db.data.chats?.[m.chat]
  if (m.isGroup && chat?.autoBirthdayEvent) {
    const windowDays = Math.min(7, Math.max(0, Number(chat.autoBirthdayDays || 0)))
    if (info.daysUntil <= windowDays) {
      const record = await findUserBirthdayRecord(m.sender, { participants, conn })
      const memberKey = record.digits || record.matchedJid
      chat._sentBirthdayEvents = chat._sentBirthdayEvents || {}
      if (chat._sentBirthdayEvents[memberKey] !== info.targetYear) {
        chat._sentBirthdayEvents[memberKey] = info.targetYear
        try {
          await sendBirthdayEventForMember(conn, m.chat, record)
        } catch {
          delete chat._sentBirthdayEvents[memberKey]
        }
      }
    }
  }
}

handler.help = [
  'cumple DD/MM',
  'cumple DD/MM/AAAA',
  'cumple ver',
  'cumple borrar',
  'cumple evento',
  'proximoscumples',
]
handler.tags = ['user', 'economy']
handler.command = ['cumple', 'birthday', 'cumpleaños', 'nacimiento', 'cumples', 'proximoscumples', 'próximoscumples']
handler.group = true

export default handler
