import {
  MESES_ES,
  collectGroupBirthdays,
  extractEventFlags,
  findUserBirthdayRecord,
  parseBirthdayString,
  parseEventDateTimeInput,
  resolveEventCoverBuffer,
  runAutoBirthdaySweep,
  sendBirthdayEventForMember,
  sendNativeWhatsAppEvent,
} from '../../lib/event-utils.js'

function sendUsageHelp(m, usedPrefix) {
  return m.reply(
    `╭─〔 📅 *EVENTOS NATIVOS DE WHATSAPP* 〕─╮\n` +
    `│\n` +
    `│ *1. Evento libre en el grupo:*\n` +
    `│ › \`${usedPrefix}evento Título | fecha y hora | descripción | lugar | fondo URL\`\n` +
    `│ › Ej: \`${usedPrefix}evento Noche de cine | hoy 21:00 | Traigan snacks | Discord\`\n` +
    `│ › Ej: \`${usedPrefix}evento Torneo | 15/12 19:00-22:00 | 5vs5 | Sala 1\`\n` +
    `│ › Ej: \`${usedPrefix}evento Charla | en 2h | Opciones: -video -rec 30m\`\n` +
    `│\n` +
    `│ *2. Personalización (igual que WhatsApp):*\n` +
    `│ › 🖼️ *Fondo/Portada:* Responde o envía una imagen con el comando, usa \`-fondo <url|ikai>\` o pásala como 5.º campo\n` +
    `│ › 🔔 *Recordatorio:* \`-rec 15m\` · \`30m\` · \`1h\` · \`2h\` · \`1d\` o \`-sinrecordatorio\` *(defecto: 1h antes)*\n` +
    `│ › 📞 *Llamada:* \`-video\` / \`-audio\` · 👥 \`-sininvitados\`\n` +
    `│\n` +
    `│ *3. Evento de cumpleaños (🎂):*\n` +
    `│ › \`${usedPrefix}eventocumple @usuario\` *(portada automática + #cumple)*\n` +
    `│ › \`${usedPrefix}eventocumple @usuario 15/08 ¡A celebrar! -rec 2h\`\n` +
    `│ › \`${usedPrefix}eventocumple yo\` · \`${usedPrefix}eventocumple proximo\` · \`-sinfondo\`\n` +
    `│\n` +
    `│ *4. Cumpleaños automáticos y lista:*\n` +
    `│ › \`${usedPrefix}autocumples on\` / \`off\` / \`dias <0-7>\` *(admins)*\n` +
    `│ › \`${usedPrefix}proximoscumples\` *(cumpleaños del grupo)*\n` +
    `╰──────────────────────────────────────╯`
  )
}

async function handleBirthdayEvent({ m, conn, text, usedPrefix, participants }) {
  const flags = extractEventFlags(text)
  if (flags.reminderError) {
    return m.reply(`《✧》 ${flags.reminderError}`)
  }

  const cleanTokens = String(flags.cleanText || '')
    .replace(/@\d+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .split(/\s+/)
    .filter(Boolean)

  // Detectar fecha inline opcional (ej: "15/08" o "15/08/2002")
  let inlineBirthday = null
  const remainingWords = []
  for (const tok of cleanTokens) {
    if (!inlineBirthday && /^\d{1,2}[\/\-]\d{1,2}(?:[\/\-]\d{4})?$/.test(tok)) {
      const parsed = parseBirthdayString(tok)
      if (parsed) {
        inlineBirthday = parsed
        continue
      }
    }
    remainingWords.push(tok)
  }

  const firstWord = (remainingWords[0] || '').toLowerCase()
  const mentioned = (Array.isArray(m.mentionedJid) && m.mentionedJid[0]) || m.quoted?.sender || null

  // Submodo "proximo": tomar el cumpleaños más cercano registrado entre los miembros del grupo
  if (!mentioned && ['proximo', 'próximo', 'siguiente', 'next'].includes(firstWord)) {
    const groupBirthdays = await collectGroupBirthdays(participants, conn)
    if (groupBirthdays.length === 0) {
      return m.reply(
        `《✧》 Ningún participante de este grupo ha registrado su cumpleaños todavía.\n` +
        `> ✦ Pueden registrarlo con *${usedPrefix}cumple DD/MM*`
      )
    }
    const nearest = groupBirthdays[0]
    const customDesc = remainingWords.slice(1).join(' ').trim()
    const { info, eventName, hasCoverImage } = await sendBirthdayEventForMember(conn, m.chat, nearest, {
      customDescription: customDesc,
      callType: flags.callType,
      extraGuestsAllowed: flags.extraGuestsAllowed,
      hasReminder: flags.hasReminder,
      reminderOffsetSec: flags.reminderOffsetSec,
      coverUrl: flags.coverUrl,
      disableCover: flags.disableCover,
      quoted: m,
    })

    const chat = (global.db.data.chats[m.chat] = global.db.data.chats[m.chat] || {})
    chat._sentBirthdayEvents = chat._sentBirthdayEvents || {}
    chat._sentBirthdayEvents[nearest.digits || nearest.matchedJid] = info.targetYear

    await m.react('🎂').catch(() => {})
    return m.reply(
      `🎂 Evento nativo creado: *${eventName}*\n` +
      `> 📅 ${String(info.day).padStart(2, '0')} de ${MESES_ES[info.month - 1]} (${info.daysUntil === 0 ? 'hoy' : `en ${info.daysUntil} día(s)`}) · 🔔 ${flags.reminderLabel}${hasCoverImage ? ' · 🖼️ Con portada' : ''}`
    )
  }

  const isSelfShortcut = !mentioned && ['yo', 'mio', 'mío', 'me'].includes(firstWord)
  const targetRaw = mentioned || (isSelfShortcut || inlineBirthday ? m.sender : null)
  if (!targetRaw) {
    return m.reply(
      `🎂 *Crear evento nativo de cumpleaños*\n\n` +
      `• Menciona o responde a alguien: *${usedPrefix}eventocumple @usuario*\n` +
      `• Con fecha directa: *${usedPrefix}eventocumple @usuario 15/08 ¡Fiesta!*\n` +
      `• Tu propio cumple: *${usedPrefix}eventocumple yo*\n` +
      `• Próximo del grupo: *${usedPrefix}eventocumple proximo*\n` +
      `• Opciones: responde a una imagen, usa *-fondo <url>* / *-sinfondo* o *-rec 30m*`
    )
  }

  const record = await findUserBirthdayRecord(targetRaw, { participants, conn })
  const customDescription = (isSelfShortcut ? remainingWords.slice(1) : remainingWords).join(' ').trim()

  if (inlineBirthday) {
    record.birthday = inlineBirthday
  }

  if (!record?.birthday) {
    return m.reply(
      `《✧》 *@${record?.digits || targetRaw.split('@')[0]}* aún no registró su cumpleaños.\n\n` +
      `> ✦ Puede guardarlo con *${usedPrefix}cumple DD/MM*\n` +
      `> ✦ O créalo directo pasando la fecha: *${usedPrefix}eventocumple @usuario 15/08*`,
      null,
      { mentions: [targetRaw] }
    )
  }

  const { info, eventName, hasCoverImage } = await sendBirthdayEventForMember(conn, m.chat, record, {
    customDescription,
    callType: flags.callType,
    extraGuestsAllowed: flags.extraGuestsAllowed,
    hasReminder: flags.hasReminder,
    reminderOffsetSec: flags.reminderOffsetSec,
    coverUrl: flags.coverUrl,
    disableCover: flags.disableCover,
    quoted: m,
  })

  const chat = (global.db.data.chats[m.chat] = global.db.data.chats[m.chat] || {})
  chat._sentBirthdayEvents = chat._sentBirthdayEvents || {}
  if (info.daysUntil <= 7) {
    chat._sentBirthdayEvents[record.digits || record.matchedJid] = info.targetYear
  }

  await m.react('🎂').catch(() => {})
  return m.reply(
    `🎂 Evento nativo creado: *${eventName}*\n` +
    `> 📅 ${String(info.day).padStart(2, '0')} de ${MESES_ES[info.month - 1]} (${info.daysUntil === 0 ? '¡hoy!' : `en ${info.daysUntil} día(s)`}) · 🔔 ${flags.reminderLabel}${hasCoverImage ? ' · 🖼️ Con portada' : ''}`,
    null,
    { mentions: [record.mentionJid] }
  )
}

async function handleAutoBirthdayConfig({ m, args, usedPrefix, command, isAdmin, isROwner }) {
  if (!isAdmin && !isROwner) {
    return m.reply('《✧》 Solo los *administradores* del grupo pueden configurar los eventos automáticos de cumpleaños.')
  }

  const chat = (global.db.data.chats[m.chat] = global.db.data.chats[m.chat] || {})
  const sub = String(args[0] || '').toLowerCase().trim()

  if (!sub || sub === 'estado' || sub === 'status') {
    const enabled = Boolean(chat.autoBirthdayEvent)
    const days = Number(chat.autoBirthdayDays || 0)
    return m.reply(
      `🎂 *Eventos Automáticos de Cumpleaños*\n\n` +
      `▸ *Estado:* ${enabled ? '✓ Activado' : '✗ Desactivado'}\n` +
      `▸ *Anticipación:* ${days === 0 ? 'El mismo día' : `${days} día(s) antes`}\n\n` +
      `✎ *Opciones:*\n` +
      `• *${usedPrefix + command} on* — Activar en este grupo\n` +
      `• *${usedPrefix + command} off* — Desactivar\n` +
      `• *${usedPrefix + command} dias 1* — Crear evento 1 día antes (0 a 7)`
    )
  }

  if (['on', 'activar', 'enable', '1'].includes(sub) && !args[1]) {
    chat.autoBirthdayEvent = true
    if (chat.autoBirthdayDays === undefined) chat.autoBirthdayDays = 0
    await m.react('🎂').catch(() => {})
    await m.reply(
      `✓ *Eventos automáticos de cumpleaños activados* en este grupo.\n` +
      `> ✦ El bot creará automáticamente un evento nativo de WhatsApp ${chat.autoBirthdayDays === 0 ? 'el día del cumpleaños' : `${chat.autoBirthdayDays} día(s) antes`} para miembros registrados con *${usedPrefix}cumple*.`
    )
    // Revisar de inmediato si alguien cumple hoy o dentro de la ventana
    runAutoBirthdaySweep().catch(() => {})
    return
  }

  if (['off', 'desactivar', 'disable', '0'].includes(sub) && !args[1]) {
    chat.autoBirthdayEvent = false
    await m.react('✅').catch(() => {})
    return m.reply(`✗ *Eventos automáticos de cumpleaños desactivados* en este grupo.`)
  }

  if (['dias', 'días', 'days', 'antes'].includes(sub)) {
    const val = parseInt(args[1], 10)
    if (isNaN(val) || val < 0 || val > 7) {
      return m.reply(`《✧》 Indica un número de días entre *0* (mismo día) y *7*.\n> Ejemplo: *${usedPrefix + command} dias 1*`)
    }
    chat.autoBirthdayDays = val
    chat.autoBirthdayEvent = true
    await m.react('📅').catch(() => {})
    await m.reply(
      `✓ Configurado: eventos automáticos activados con *${val === 0 ? 'creación el mismo día' : `${val} día(s) de anticipación`}*.`
    )
    runAutoBirthdaySweep().catch(() => {})
    return
  }

  return m.reply(`《✧》 Opción no reconocida. Usa *${usedPrefix + command} on*, *off* o *dias <0-7>*.`)
}

let handler = async (m, { conn, args, text, usedPrefix, command, participants, isAdmin, isROwner }) => {
  const cmdLower = String(command || '').toLowerCase()

  // 1. Configuración automática de cumpleaños
  if (/^(autocumples|eventocumples?auto)$/i.test(cmdLower)) {
    return handleAutoBirthdayConfig({ m, args, usedPrefix, command, isAdmin, isROwner })
  }

  // 2. Atajos de eventos de cumpleaños (`#eventocumple`, `#cumpleevento`, `#evento cumple ...`)
  const arg0 = String(args?.[0] || '').toLowerCase()
  if (/^(eventocumple|cumpleevento|birthdayevent)$/i.test(cmdLower) || arg0 === 'cumple' || arg0 === 'cumpleaños' || arg0 === 'birthday') {
    const strippedArgs = arg0 === 'cumple' || arg0 === 'cumpleaños' || arg0 === 'birthday' ? args.slice(1) : args
    const strippedText =
      arg0 === 'cumple' || arg0 === 'cumpleaños' || arg0 === 'birthday'
        ? String(text || '').replace(/^\s*(?:cumpleaños|cumple|birthday)\s*/i, '')
        : text
    if (String(strippedArgs[0] || '').toLowerCase() === 'auto') {
      return handleAutoBirthdayConfig({
        m,
        args: strippedArgs.slice(1),
        usedPrefix,
        command: `${cmdLower} cumple auto`,
        isAdmin,
        isROwner,
      })
    }
    return handleBirthdayEvent({ m, conn, text: strippedText, usedPrefix, participants })
  }

  // 3. Ayuda si no pasaron texto
  if (!text || !text.trim()) {
    return sendUsageHelp(m, usedPrefix)
  }

  const flags = extractEventFlags(text)
  if (flags.reminderError) {
    return m.reply(`《✧》 ${flags.reminderError}`)
  }

  const parts = flags.cleanText.split('|').map((p) => p.trim())
  const title = parts[0] || ''
  if (!title) {
    return sendUsageHelp(m, usedPrefix)
  }

  const parsedDate = parseEventDateTimeInput(parts[1] || '')
  if (parsedDate.error) {
    return m.reply(`《✧》 ${parsedDate.error}`)
  }

  const description = parts[2] || ''
  const locationName = parts[3] || ''
  const pipeCoverRef = parts[4] || ''

  const coverBuffer = await resolveEventCoverBuffer(conn, {
    m,
    coverUrl: flags.coverUrl || pipeCoverRef,
    isBirthday: false,
    disableCover: flags.disableCover,
  })

  await sendNativeWhatsAppEvent(
    conn,
    m.chat,
    {
      name: title,
      description,
      startDate: parsedDate.startDate,
      endDate: parsedDate.endDate,
      locationName,
      extraGuestsAllowed: flags.extraGuestsAllowed,
      callType: flags.callType,
      hasReminder: flags.hasReminder,
      reminderOffsetSec: flags.reminderOffsetSec,
      coverBuffer,
    },
    { quoted: m }
  )

  await m.react('📅').catch(() => {})
}

handler.help = [
  'evento <título | fecha hora | descripción | lugar | fondo>',
  'eventocumple <@usuario | yo | proximo>',
  'autocumples <on|off|dias>',
]
handler.tags = ['grupo']
handler.command = /^(evento|crearevento|newevent|addevento|eventocumple|cumpleevento|birthdayevent|autocumples|eventocumplesauto)$/i
handler.group = true

export default handler
