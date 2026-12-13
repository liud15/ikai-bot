import { randomBytes } from 'crypto'
import fs from 'fs'
import path from 'path'
import sharp from 'sharp'
import {
  generateMessageIDV2,
  generateWAMessage,
  generateWAMessageFromContent,
  jidNormalizedUser,
  prepareWAMessageMedia,
  proto,
} from 'baileys'
import { enqueueTextSend } from './media-queue.js'
import { getRealJid } from '../src/lib/family-utils.js'
import { filterEligibleGroupBots, computeGroupBotDecision } from './group-routing.js'

const SILENT_BAILEYS_LOGGER = {
  level: 'silent',
  child: () => SILENT_BAILEYS_LOGGER,
  trace() {},
  debug() {},
  info() {},
  warn() {},
  error() {},
}

// Hora oficial por defecto del bot (Perú / Colombia / Ecuador UTC-5)
export const BOT_TZ_OFFSET_HOURS = -5
export const BOT_TZ_OFFSET_MS = BOT_TZ_OFFSET_HOURS * 3600 * 1000

export const MESES_ES = [
  'Enero', 'Febrero', 'Marzo', 'Abril', 'Mayo', 'Junio',
  'Julio', 'Agosto', 'Septiembre', 'Octubre', 'Noviembre', 'Diciembre',
]

export const EMOJIS_MES = ['❄️', '💘', '🍀', '🌸', '🌻', '☀️', '🏖️', '🌊', '🍂', '🎃', '🍁', '🎄']

/**
 * Devuelve componentes de fecha/hora en la zona horaria del bot (UTC-5),
 * independiente de la zona horaria del servidor (ej. contenedores Linux en UTC).
 */
export function getLocalNowParts(nowMs = Date.now()) {
  const shifted = new Date(nowMs + BOT_TZ_OFFSET_MS)
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  }
}

/**
 * Construye un Date exacto a partir de fecha/hora en la zona del bot (UTC-5).
 */
export function makeZonedDate(year, month, day, hour = 0, minute = 0, second = 0) {
  return new Date(Date.UTC(year, month - 1, day, hour, minute, second) - BOT_TZ_OFFSET_MS)
}

export function isLeapYear(year) {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export function daysInMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

export function formatZonedDateTime(date) {
  const parts = getLocalNowParts(date.getTime())
  const dd = String(parts.day).padStart(2, '0')
  const mm = String(parts.month).padStart(2, '0')
  const hh = String(parts.hour).padStart(2, '0')
  const mi = String(parts.minute).padStart(2, '0')
  return `${dd}/${mm}/${parts.year} ${hh}:${mi}`
}

/**
 * Parsea fechas de cumpleaños "DD/MM" o "DD/MM/AAAA".
 */
export function parseBirthdayString(str, nowMs = Date.now()) {
  const clean = String(str || '').trim().replace(/-/g, '/')
  const match = clean.match(/^(\d{1,2})\/(\d{1,2})(?:\/(\d{4}))?$/)
  if (!match) return null

  const day = parseInt(match[1], 10)
  const month = parseInt(match[2], 10)
  const year = match[3] ? parseInt(match[3], 10) : null
  const { year: curYear } = getLocalNowParts(nowMs)

  if (month < 1 || month > 12) return null
  const refYear = year ?? 2024 // Permite 29/02 si aún no se especifica año
  if (day < 1 || day > daysInMonth(refYear, month)) return null
  if (year !== null && (year < 1900 || year > curYear)) return null

  return { day, month, year }
}

/**
 * Calcula días faltantes (0 = hoy) y edad en zona UTC-5.
 */
export function getNextBirthdayInfo(birthday, nowMs = Date.now()) {
  if (!birthday || !birthday.day || !birthday.month) return null
  const nowParts = getLocalNowParts(nowMs)
  const todayMidnightUtc = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day)

  let targetYear = nowParts.year
  const resolveDay = (yr) => (birthday.month === 2 && birthday.day === 29 && !isLeapYear(yr) ? 28 : birthday.day)

  let targetDay = resolveDay(targetYear)
  let targetMidnightUtc = Date.UTC(targetYear, birthday.month - 1, targetDay)

  if (targetMidnightUtc < todayMidnightUtc) {
    targetYear += 1
    targetDay = resolveDay(targetYear)
    targetMidnightUtc = Date.UTC(targetYear, birthday.month - 1, targetDay)
  }

  const daysUntil = Math.round((targetMidnightUtc - todayMidnightUtc) / 86_400_000)

  let currentAge = null
  let turningAge = null
  if (Number.isFinite(birthday.year)) {
    turningAge = targetYear - birthday.year
    const passedThisYear =
      nowParts.month > birthday.month ||
      (nowParts.month === birthday.month && nowParts.day >= birthday.day)
    currentAge = (nowParts.year - birthday.year) - (passedThisYear ? 0 : 1)
  }

  // Horario ideal para el evento nativo de cumpleaños en UTC-5:
  // Si es hoy y ya pasaron las 09:00 AM, se programa unos minutos adelante para que WhatsApp lo acepte.
  let startDate
  let endDate
  if (daysUntil === 0) {
    const nineAm = makeZonedDate(targetYear, birthday.month, targetDay, 9, 0)
    const endOfDay = makeZonedDate(targetYear, birthday.month, targetDay, 23, 59)
    if (nineAm.getTime() > nowMs + 60_000) {
      startDate = nineAm
      endDate = endOfDay
    } else if (nowMs + 10 * 60_000 < endOfDay.getTime()) {
      const rounded = Math.ceil((nowMs + 5 * 60_000) / 60_000) * 60_000
      startDate = new Date(rounded)
      endDate = endOfDay
    } else {
      startDate = new Date(Math.ceil((nowMs + 2 * 60_000) / 60_000) * 60_000)
      endDate = new Date(startDate.getTime() + 2 * 3600_000)
    }
  } else {
    startDate = makeZonedDate(targetYear, birthday.month, targetDay, 9, 0)
    endDate = makeZonedDate(targetYear, birthday.month, targetDay, 23, 59)
  }

  return {
    day: targetDay,
    month: birthday.month,
    targetYear,
    daysUntil,
    currentAge,
    turningAge,
    startDate,
    endDate,
  }
}

function parseTimeToken(str) {
  const m = String(str || '').trim().match(/^(\d{1,2})(?::(\d{2}))?\s*(am|pm)?$/i)
  if (!m) return null
  let hour = parseInt(m[1], 10)
  const minute = m[2] ? parseInt(m[2], 10) : 0
  const ampm = m[3] ? m[3].toLowerCase() : null

  if (minute < 0 || minute > 59) return null
  if (ampm) {
    if (hour < 1 || hour > 12) return null
    if (ampm === 'pm' && hour !== 12) hour += 12
    if (ampm === 'am' && hour === 12) hour = 0
  } else if (hour < 0 || hour > 23) {
    return null
  }
  return { hour, minute }
}

/**
 * Parsea fechas/horas en español para `#evento`:
 *   - "en 30m", "en 2h", "en 3d"
 *   - "hoy 21:00", "mañana 20:30", "hoy 9pm"
 *   - "15/12 20:00", "15/12/2026 19:30", "15/12" (default 19:00)
 *   - Rangos de duración opcionales: "+3h", "19:00-22:00"
 */
export function parseEventDateTimeInput(rawInput, nowMs = Date.now()) {
  let str = String(rawInput || '').trim().replace(/\s+/g, ' ')
  if (!str) {
    // Sin fecha explícita → hoy en 1 hora (para eventos rápidos)
    const start = new Date(Math.ceil((nowMs + 3600_000) / 60_000) * 60_000)
    return { startDate: start, endDate: new Date(start.getTime() + 3 * 3600_000) }
  }

  // Duración opcional "+2h" / "+90m" al final
  let durationMs = 3 * 3600_000
  const durMatch = str.match(/\s+\+(\d{1,3})\s*(m|min|h|hr|d)$/i)
  if (durMatch) {
    const val = parseInt(durMatch[1], 10)
    const unit = durMatch[2].toLowerCase()
    if (unit.startsWith('m')) durationMs = val * 60_000
    else if (unit.startsWith('h')) durationMs = val * 3600_000
    else if (unit.startsWith('d')) durationMs = val * 86_400_000
    str = str.slice(0, durMatch.index).trim()
  }

  // Rango explícito de horas ej: "hoy 19:00 - 22:00", "mañana 7pm-10pm" (evita confundir "15-12" como rango)
  let endTimeOverride = null
  const rangeMatch = str.match(/(\d{1,2}(?::\d{2}\s*(?:am|pm)?|\s*(?:am|pm)))\s*-\s*(\d{1,2}(?::\d{2})?\s*(?:am|pm)?)$/i)
  if (rangeMatch) {
    const startT = parseTimeToken(rangeMatch[1])
    const endT = parseTimeToken(rangeMatch[2])
    if (startT && endT) {
      endTimeOverride = endT
      str = `${str.slice(0, rangeMatch.index)}${rangeMatch[1]}`.trim()
    }
  }

  // Formato relativo: "en 2h", "en 30m", "en 3d"
  const relMatch = str.match(/^en\s+(\d{1,3})\s*(m|min|minutos?|h|hr|horas?|d|dias?|días?)$/i)
  if (relMatch) {
    const val = parseInt(relMatch[1], 10)
    if (!Number.isFinite(val) || val < 1) return { error: 'La duración relativa debe ser mayor a 0.' }
    const u = relMatch[2].toLowerCase()
    const offsetMs = u.startsWith('m')
      ? val * 60_000
      : u.startsWith('h')
        ? val * 3600_000
        : val * 86_400_000
    if (offsetMs > 366 * 86_400_000) return { error: 'La fecha no puede superar 1 año.' }
    const startDate = new Date(Math.ceil((nowMs + offsetMs) / 60_000) * 60_000)
    return { startDate, endDate: new Date(startDate.getTime() + durationMs) }
  }

  const nowParts = getLocalNowParts(nowMs)
  let year = nowParts.year
  let month = nowParts.month
  let day = nowParts.day
  let hasExplicitDate = false
  let timePart = str

  const relDayMatch = str.match(/^(hoy|mañana|manana|pasado\s+mañana|pasado\s+manana)\b(.*)$/i)
  if (relDayMatch) {
    hasExplicitDate = true
    const kw = relDayMatch[1].toLowerCase()
    const addDays = kw.startsWith('pasado') ? 2 : (kw === 'hoy' ? 0 : 1)
    const shifted = getLocalNowParts(nowMs + addDays * 86_400_000)
    year = shifted.year
    month = shifted.month
    day = shifted.day
    timePart = relDayMatch[2].trim()
  } else {
    // Buscar fecha explícita DD/MM[/YYYY] (en inicio o final)
    const dateStartMatch = str.match(/^(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{4}))?(?:\s+(.*))?$/)
    const dateEndMatch = !dateStartMatch && str.match(/^(.*?)\s+(\d{1,2})[\/\-](\d{1,2})(?:[\/\-](\d{4}))?$/)
    if (dateStartMatch) {
      hasExplicitDate = true
      day = parseInt(dateStartMatch[1], 10)
      month = parseInt(dateStartMatch[2], 10)
      year = dateStartMatch[3] ? parseInt(dateStartMatch[3], 10) : nowParts.year
      timePart = (dateStartMatch[4] || '').trim()
    } else if (dateEndMatch) {
      hasExplicitDate = true
      day = parseInt(dateEndMatch[2], 10)
      month = parseInt(dateEndMatch[3], 10)
      year = dateEndMatch[4] ? parseInt(dateEndMatch[4], 10) : nowParts.year
      timePart = (dateEndMatch[1] || '').trim()
    }

    if (hasExplicitDate) {
      if (month < 1 || month > 12 || day < 1 || day > daysInMonth(year, month)) {
        return { error: `Fecha inválida: *${String(day).padStart(2, '0')}/${String(month).padStart(2, '0')}/${year}*.` }
      }
      if (!dateStartMatch?.[3] && !dateEndMatch?.[4]) {
        // Si no especificó año y la fecha ya pasó este año, pasar al próximo año
        const candidateMidnight = Date.UTC(year, month - 1, day)
        const todayMidnight = Date.UTC(nowParts.year, nowParts.month - 1, nowParts.day)
        if (candidateMidnight < todayMidnight) {
          year += 1
        }
      }
    }
  }

  let hour = 19
  let minute = 0
  let hasExplicitTime = false
  if (timePart) {
    const cleanedTime = timePart.replace(/^a\s+las\s+/i, '').trim()
    const parsedT = parseTimeToken(cleanedTime)
    if (!parsedT) {
      return {
        error: `No entendí la fecha/hora *"${rawInput}"*.\n> Ejemplos válidos: *hoy 21:00*, *mañana 8pm*, *15/12 20:30*, *en 2h*`,
      }
    }
    hasExplicitTime = true
    hour = parsedT.hour
    minute = parsedT.minute
  } else if (!hasExplicitDate) {
    return {
      error: `No entendí la fecha/hora *"${rawInput}"*.\n> Ejemplos válidos: *hoy 21:00*, *mañana 8pm*, *15/12 20:30*, *en 2h*`,
    }
  }

  let startDate = makeZonedDate(year, month, day, hour, minute)
  if (!hasExplicitDate && hasExplicitTime && startDate.getTime() <= nowMs + 60_000) {
    // Ej: dijo solo "09:00" y ya son las 19:00 → mañana a las 09:00
    const tomorrow = getLocalNowParts(nowMs + 86_400_000)
    year = tomorrow.year
    month = tomorrow.month
    day = tomorrow.day
    startDate = makeZonedDate(year, month, day, hour, minute)
  } else if (hasExplicitDate && !hasExplicitTime && startDate.getTime() <= nowMs + 60_000) {
    // Dijo "hoy" o la fecha de hoy sin hora tras las 19:00 → programar en +5 min hoy
    const eod = makeZonedDate(year, month, day, 23, 55)
    if (nowMs + 5 * 60_000 <= eod.getTime()) {
      startDate = new Date(Math.ceil((nowMs + 5 * 60_000) / 60_000) * 60_000)
    } else {
      return { error: 'Esa fecha/hora ya quedó en el pasado. Indica una hora futura (ej. *mañana 20:00*).' }
    }
  }

  if (startDate.getTime() <= nowMs + 30_000) {
    return { error: 'La fecha/hora del evento debe estar en el futuro (al menos 1 minuto desde ahora).' }
  }
  if (startDate.getTime() > nowMs + 366 * 86_400_000) {
    return { error: 'La fecha del evento no puede estar a más de 1 año.' }
  }

  let endDate = new Date(startDate.getTime() + durationMs)
  if (endTimeOverride) {
    endDate = makeZonedDate(year, month, day, endTimeOverride.hour, endTimeOverride.minute)
    if (endDate.getTime() <= startDate.getTime()) {
      endDate = new Date(endDate.getTime() + 86_400_000)
    }
  }

  return { startDate, endDate }
}

/**
 * Parsea la configuración de recordatorio de un evento (`-rec <valor>`).
 * Ejemplos válidos: `15m`, `30m`, `1h`, `2h`, `1d`, `off`, `sin`.
 */
export function parseReminderOffset(raw) {
  const clean = String(raw || '').trim().toLowerCase()
  if (!clean) {
    return { hasReminder: true, reminderOffsetSec: 3600, label: '1 hora antes' }
  }
  if (/^(?:off|no|none|sin|ninguno|disable|0|false)$/i.test(clean)) {
    return { hasReminder: false, reminderOffsetSec: 0, label: 'Sin recordatorio' }
  }

  const normalized = clean
    .replace(/\s+/g, '')
    .replace(/(?:minutos?|mins?)$/i, 'm')
    .replace(/(?:horas?|hrs?)$/i, 'h')
    .replace(/(?:d[ií]as?|days?)$/i, 'd')

  const match = normalized.match(/^(\d{1,4})([mhd])?$/i)
  if (!match) {
    return {
      error: `Recordatorio inválido (*"${raw}"*).\n> Ejemplos: *15m*, *30m*, *1h*, *2h*, *1d* o *off*`,
    }
  }

  const num = parseInt(match[1], 10)
  const unit = (match[2] || 'm').toLowerCase()
  let sec = num * 60
  let label = `${num} min antes`

  if (unit === 'h') {
    sec = num * 3600
    label = num === 1 ? '1 hora antes' : `${num} horas antes`
  } else if (unit === 'd') {
    sec = num * 86400
    label = num === 1 ? '1 día antes' : `${num} días antes`
  }

  if (sec < 60 || sec > 7 * 86400) {
    return { error: 'El recordatorio debe estar entre *1m* y *7d* (o *off* para desactivarlo).' }
  }

  return { hasReminder: true, reminderOffsetSec: sec, label }
}

/**
 * Extrae flags opcionales compartidos entre `#evento`, `#eventocumple` y `#cumple evento`:
 * `-video`, `-audio`, `-sininvitados`, `-rec <tiempo|off>`, `-sinrecordatorio`,
 * `-fondo <url|ikai>`, `-sinfondo`.
 */
export function extractEventFlags(rawText) {
  let cleanText = String(rawText || '')
  let callType = null
  let extraGuestsAllowed = true
  let hasReminder = true
  let reminderOffsetSec = 3600
  let reminderLabel = '1 hora antes'
  let reminderError = null
  let coverUrl = ''
  let disableCover = false

  if (/(?:^|\s)--?(?:video|llamadavideo)(?=\s|$|\|)/i.test(cleanText)) {
    callType = 'video'
    cleanText = cleanText.replace(/(?:^|\s)--?(?:video|llamadavideo)(?=\s|$|\|)/gi, ' ')
  } else if (/(?:^|\s)--?(?:audio|llamadaaudio)(?=\s|$|\|)/i.test(cleanText)) {
    callType = 'audio'
    cleanText = cleanText.replace(/(?:^|\s)--?(?:audio|llamadaaudio)(?=\s|$|\|)/gi, ' ')
  }

  if (/(?:^|\s)--?(?:sininvitados|noguests|noinvitados)(?=\s|$|\|)/i.test(cleanText)) {
    extraGuestsAllowed = false
    cleanText = cleanText.replace(/(?:^|\s)--?(?:sininvitados|noguests|noinvitados)(?=\s|$|\|)/gi, ' ')
  }

  if (/(?:^|\s)--?(?:sinrecordatorio|noreminder|sinrec)(?=\s|$|\|)/i.test(cleanText)) {
    hasReminder = false
    reminderOffsetSec = 0
    reminderLabel = 'Sin recordatorio'
    cleanText = cleanText.replace(/(?:^|\s)--?(?:sinrecordatorio|noreminder|sinrec)(?=\s|$|\|)/gi, ' ')
  } else {
    const recRe = /(?:^|\s)--?(?:rec|recordatorio|reminder)(?:=|\s+)([^\s|]+(?:\s+(?:min(?:utos?)?|horas?|hrs?|d[ií]as?))?)/i
    const recMatch = cleanText.match(recRe)
    if (recMatch) {
      const parsed = parseReminderOffset(recMatch[1])
      if (parsed.error) {
        reminderError = parsed.error
      } else {
        hasReminder = parsed.hasReminder
        reminderOffsetSec = parsed.reminderOffsetSec
        reminderLabel = parsed.label
      }
      cleanText = cleanText.replace(recRe, ' ')
    }
  }

  if (/(?:^|\s)--?(?:sinfondo|nofondo|nocover|sinportada)(?=\s|$|\|)/i.test(cleanText)) {
    disableCover = true
    cleanText = cleanText.replace(/(?:^|\s)--?(?:sinfondo|nofondo|nocover|sinportada)(?=\s|$|\|)/gi, ' ')
  } else {
    const coverRe = /(?:^|\s)--?(?:fondo|portada|cover|img|imagen)(?:=|\s+)([^\s|]+)/i
    const coverMatch = cleanText.match(coverRe)
    if (coverMatch) {
      const candidate = String(coverMatch[1] || '').trim()
      if (/^(?:off|no|none|sin|ninguno)$/i.test(candidate)) {
        disableCover = true
      } else {
        coverUrl = candidate
      }
      cleanText = cleanText.replace(coverRe, ' ')
    }
  }

  cleanText = cleanText.replace(/\s+/g, ' ').trim()

  return {
    cleanText,
    callType,
    extraGuestsAllowed,
    hasReminder,
    reminderOffsetSec,
    reminderLabel,
    reminderError,
    coverUrl,
    disableCover,
  }
}

/**
 * Normaliza un buffer de imagen a JPEG 16:9 (1200x675) apto para portada de evento.
 */
export async function normalizeEventCoverBuffer(rawBuffer) {
  if (!rawBuffer || !Buffer.isBuffer(rawBuffer) || rawBuffer.length === 0) return null
  try {
    return await sharp(rawBuffer)
      .rotate()
      .resize(1200, 675, { fit: 'cover', position: 'attention' })
      .jpeg({ quality: 86 })
      .toBuffer()
  } catch {
    return null
  }
}

/**
 * Genera una portada 16:9 (1200x675) para eventos de cumpleaños u ocasiones Ikai.
 * Usa únicamente primitivos SVG + foto circular del usuario (si existe) para evitar
 * problemas de fuentes faltantes en servidores Linux mínimos.
 */
export async function generateEventCoverBanner({ avatarBuffer = null, theme = 'birthday' } = {}) {
  const width = 1200
  const height = 675

  const palette =
    theme === 'ikai'
      ? { bg1: '#140920', bg2: '#351042', accent1: '#ff2e7a', accent2: '#ffd166', ring: '#ff66a3' }
      : { bg1: '#1b0926', bg2: '#42114b', accent1: '#ff3d8b', accent2: '#ffd166', ring: '#ffd166' }

  const decorSvg = Buffer.from(`
    <svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bgGrad" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${palette.bg1}"/>
          <stop offset="55%" stop-color="${palette.bg2}"/>
          <stop offset="100%" stop-color="#12071b"/>
        </linearGradient>
        <radialGradient id="glowCenter" cx="50%" cy="50%" r="48%">
          <stop offset="0%" stop-color="${palette.accent1}" stop-opacity="0.42"/>
          <stop offset="60%" stop-color="${palette.accent2}" stop-opacity="0.14"/>
          <stop offset="100%" stop-color="${palette.bg1}" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="ribbon" x1="0" y1="0" x2="1" y2="0">
          <stop offset="0%" stop-color="${palette.accent1}"/>
          <stop offset="50%" stop-color="${palette.accent2}"/>
          <stop offset="100%" stop-color="${palette.accent1}"/>
        </linearGradient>
      </defs>

      <rect width="${width}" height="${height}" fill="url(#bgGrad)"/>
      <rect width="${width}" height="${height}" fill="url(#glowCenter)"/>

      <!-- Ondas y acentos decorativos -->
      <path d="M0 545 Q 300 470 600 545 T 1200 535 L 1200 675 L 0 675 Z" fill="${palette.accent1}" fill-opacity="0.14"/>
      <path d="M0 120 Q 320 55 640 125 T 1200 105 L 1200 0 L 0 0 Z" fill="${palette.accent2}" fill-opacity="0.09"/>
      <rect x="0" y="0" width="${width}" height="8" fill="url(#ribbon)"/>
      <rect x="0" y="${height - 8}" width="${width}" height="8" fill="url(#ribbon)"/>

      <!-- Confeti geométrico (sin texto para máxima compatibilidad en VPS) -->
      <circle cx="140" cy="145" r="14" fill="${palette.accent2}" fill-opacity="0.85"/>
      <circle cx="230" cy="495" r="10" fill="${palette.accent1}" fill-opacity="0.8"/>
      <circle cx="965" cy="140" r="12" fill="${palette.accent1}" fill-opacity="0.8"/>
      <circle cx="1060" cy="465" r="15" fill="${palette.accent2}" fill-opacity="0.85"/>
      <circle cx="885" cy="540" r="9" fill="#ffffff" fill-opacity="0.45"/>
      <circle cx="315" cy="115" r="8" fill="#ffffff" fill-opacity="0.5"/>
      <rect x="175" y="290" width="24" height="24" rx="5" transform="rotate(24 187 302)" fill="${palette.accent2}" fill-opacity="0.65"/>
      <rect x="1010" y="275" width="22" height="22" rx="5" transform="rotate(-18 1021 286)" fill="${palette.accent1}" fill-opacity="0.7"/>
      <polygon points="405,155 415,180 442,182 421,199 428,225 405,210 382,225 389,199 368,182 395,180" fill="${palette.accent2}" fill-opacity="0.72"/>
      <polygon points="810,165 818,185 840,187 823,201 829,222 810,210 791,222 797,201 780,187 802,185" fill="${palette.accent1}" fill-opacity="0.75"/>
      <polygon points="945,355 952,371 970,373 956,385 961,402 945,392 929,402 934,385 920,373 938,371" fill="${palette.accent2}" fill-opacity="0.65"/>
      <polygon points="245,375 251,389 266,390 254,400 258,415 245,406 232,415 236,400 224,390 239,389" fill="#ffffff" fill-opacity="0.5"/>
    </svg>
  `)

  try {
    let baseImg = sharp(decorSvg).resize(width, height)

    if (avatarBuffer && Buffer.isBuffer(avatarBuffer) && avatarBuffer.length > 0) {
      const size = 320
      const ringSize = size + 24

      // Fondo bokeh difuminado derivado del avatar para integrar los colores
      const blurredBg = await sharp(avatarBuffer)
        .rotate()
        .resize(width, height, { fit: 'cover' })
        .blur(26)
        .modulate({ brightness: 0.42, saturation: 1.25 })
        .toBuffer()

      const circleMask = Buffer.from(
        `<svg width="${size}" height="${size}" xmlns="http://www.w3.org/2000/svg"><circle cx="${size / 2}" cy="${size / 2}" r="${size / 2}" fill="#fff"/></svg>`
      )
      const circularAvatar = await sharp(avatarBuffer)
        .rotate()
        .resize(size, size, { fit: 'cover' })
        .composite([{ input: circleMask, blend: 'dest-in' }])
        .png()
        .toBuffer()

      const ringOverlay = Buffer.from(`
        <svg width="${ringSize}" height="${ringSize}" xmlns="http://www.w3.org/2000/svg">
          <defs>
            <linearGradient id="ringGrad" x1="0" y1="0" x2="1" y2="1">
              <stop offset="0%" stop-color="${palette.accent2}"/>
              <stop offset="50%" stop-color="${palette.accent1}"/>
              <stop offset="100%" stop-color="${palette.accent2}"/>
            </linearGradient>
          </defs>
          <circle cx="${ringSize / 2}" cy="${ringSize / 2}" r="${ringSize / 2 - 4}" fill="none" stroke="url(#ringGrad)" stroke-width="8"/>
        </svg>
      `)

      const decorOverlay = await sharp(decorSvg)
        .resize(width, height)
        .ensureAlpha(0.55)
        .png()
        .toBuffer()

      return await sharp(blurredBg)
        .composite([
          { input: decorOverlay, top: 0, left: 0 },
          { input: ringOverlay, top: Math.round((height - ringSize) / 2), left: Math.round((width - ringSize) / 2) },
          { input: circularAvatar, top: Math.round((height - size) / 2), left: Math.round((width - size) / 2) },
        ])
        .jpeg({ quality: 86 })
        .toBuffer()
    }

    if (theme === 'birthday') {
      // Silueta vectorial de pastel festivo cuando no hay foto de perfil pública
      const cakeBadge = Buffer.from(`
        <svg width="360" height="360" viewBox="0 0 360 360" xmlns="http://www.w3.org/2000/svg">
          <circle cx="180" cy="180" r="162" fill="#ffffff" fill-opacity="0.06" stroke="${palette.accent2}" stroke-width="5" stroke-opacity="0.75"/>
          <circle cx="180" cy="180" r="144" fill="#180824" fill-opacity="0.55"/>
          <!-- Velas -->
          <rect x="138" y="96" width="14" height="44" rx="4" fill="#ffffff"/>
          <rect x="173" y="84" width="14" height="56" rx="4" fill="${palette.accent2}"/>
          <rect x="208" y="96" width="14" height="44" rx="4" fill="#ffffff"/>
          <ellipse cx="145" cy="84" rx="7" ry="11" fill="#ffd166"/>
          <ellipse cx="180" cy="72" rx="8" ry="12" fill="#ff7b00"/>
          <ellipse cx="215" cy="84" rx="7" ry="11" fill="#ffd166"/>
          <!-- Pastel -->
          <rect x="108" y="138" width="144" height="42" rx="14" fill="${palette.accent1}"/>
          <rect x="92" y="176" width="176" height="62" rx="16" fill="#ff6aa8"/>
          <path d="M92 192 Q 114 212 136 192 T 180 192 T 224 192 T 268 192 L 268 176 L 92 176 Z" fill="#fff5f9"/>
          <rect x="78" y="238" width="204" height="14" rx="7" fill="${palette.accent2}"/>
        </svg>
      `)
      baseImg = baseImg.composite([
        { input: await sharp(cakeBadge).png().toBuffer(), top: Math.round((height - 360) / 2), left: Math.round((width - 360) / 2) },
      ])
    }

    return await baseImg.jpeg({ quality: 86 }).toBuffer()
  } catch {
    return null
  }
}

async function fetchImageBufferWithTimeout(url, timeoutMs = 4500) {
  if (!url || !/^https?:\/\//i.test(String(url))) return null
  const ctrl = new AbortController()
  const timer = setTimeout(() => ctrl.abort(), timeoutMs)
  try {
    const res = await fetch(String(url), { signal: ctrl.signal })
    if (!res.ok) return null
    const ctype = String(res.headers.get('content-type') || '').toLowerCase()
    if (ctype && !ctype.startsWith('image/') && !ctype.includes('octet-stream')) return null
    const arr = await res.arrayBuffer()
    if (!arr || arr.byteLength === 0 || arr.byteLength > 10 * 1024 * 1024) return null
    return Buffer.from(arr)
  } catch {
    return null
  } finally {
    clearTimeout(timer)
  }
}

/**
 * Resuelve la imagen de portada (`fondo`) de un evento nativo desde:
 * 1) Imagen citada o adjunta en el mensaje (`m` / `m.quoted`),
 * 2) URL explícita o preset `ikai`,
 * 3) Portada automática de cumpleaños (foto de perfil del cumpleañero + banner Ikai).
 */
export async function resolveEventCoverBuffer(
  conn,
  { m = null, coverUrl = '', candidateJids = [], isBirthday = false, disableCover = false } = {}
) {
  if (disableCover) return null

  const cleanCoverRef = String(coverUrl || '').trim()
  if (/^(?:off|no|none|sin|ninguno)$/i.test(cleanCoverRef)) return null

  // 1. Imagen adjunta o citada directamente
  if (m) {
    const candidates = [m.quoted, m].filter(Boolean)
    for (const msgObj of candidates) {
      const mtype = String(msgObj.mtype || '')
      const hasImage =
        /image/i.test(mtype) ||
        Boolean(msgObj.msg?.mimetype?.startsWith('image/')) ||
        Boolean(msgObj.message?.imageMessage) ||
        Boolean(msgObj.message?.viewOnceMessage?.message?.imageMessage) ||
        Boolean(msgObj.message?.viewOnceMessageV2?.message?.imageMessage)
      if (hasImage && typeof msgObj.download === 'function') {
        try {
          const buf = await msgObj.download()
          const norm = await normalizeEventCoverBuffer(buf)
          if (norm) return norm
        } catch {}
      }
    }
  }

  // 2. Preset "ikai" o archivo local / URL explícita
  if (cleanCoverRef) {
    if (/^ikai$/i.test(cleanCoverRef)) {
      const thumbPath = path.join(process.cwd(), 'src', 'a2ui_thumb.jpg')
      try {
        if (fs.existsSync(thumbPath)) {
          const norm = await normalizeEventCoverBuffer(await fs.promises.readFile(thumbPath))
          if (norm) return norm
        }
      } catch {}
      return await generateEventCoverBanner({ theme: 'ikai' })
    }
    const fetched = await fetchImageBufferWithTimeout(cleanCoverRef, 5000)
    const norm = await normalizeEventCoverBuffer(fetched)
    if (norm) return norm
  }

  // 3. Portada automática de cumpleaños (con avatar de WhatsApp si es accesible)
  if (isBirthday) {
    let avatarBuffer = null
    if (conn && typeof conn.profilePictureUrl === 'function') {
      const jids = [...new Set((candidateJids || []).filter(Boolean))]
      for (const jid of jids) {
        try {
          const ppUrl = await Promise.race([
            conn.profilePictureUrl(jid, 'image'),
            new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000)),
          ])
          if (ppUrl) {
            const rawPp = await fetchImageBufferWithTimeout(ppUrl, 3500)
            if (rawPp) {
              avatarBuffer = rawPp
              break
            }
          }
        } catch {}
      }
    }
    return await generateEventCoverBanner({ avatarBuffer, theme: 'birthday' })
  }

  return null
}

/**
 * Resuelve claves candidatas de usuario (LID, PN, lidmap y participantes de grupo)
 * para encontrar su registro de cumpleaños y nombre visible.
 */
export async function findUserBirthdayRecord(rawJid, { participants = [], conn = null } = {}) {
  if (!rawJid) return null
  const users = global.db?.data?.users || {}
  const lidmap = global.db?.data?.lidmap || {}
  const stripDev = (j) => {
    const s = String(j || '')
    const [u, d] = s.split('@')
    return d ? `${u.split(':')[0]}@${d}` : s
  }

  const base = stripDev(rawJid)
  const candidates = new Set([base, getRealJid(base)].filter(Boolean))

  if (lidmap[base]) candidates.add(stripDev(lidmap[base]))

  // Buscar coincidencia en participantes (id / lid / phoneNumber)
  let matchedParticipant = null
  const baseDigits = base.split('@')[0].replace(/\D/g, '')
  for (const p of participants || []) {
    if (!p) continue
    const ids = [p.id, p.lid, p.phoneNumber].filter(Boolean).map(stripDev)
    if (ids.some((id) => id === base || (baseDigits && id.split('@')[0].replace(/\D/g, '') === baseDigits))) {
      matchedParticipant = p
      for (const id of ids) candidates.add(id)
      break
    }
  }

  // Fallback signalRepository si aún no encontramos birthday
  if (base.endsWith('@lid') && conn?.signalRepository?.lidMapping?.getPNForLID) {
    try {
      const pn = await conn.signalRepository.lidMapping.getPNForLID(base)
      if (pn) candidates.add(`${String(pn).split('@')[0].split(':')[0]}@s.whatsapp.net`)
    } catch {}
  }

  let matchedJid = null
  let userObj = null
  for (const cand of candidates) {
    if (users[cand]?.birthday) {
      matchedJid = cand
      userObj = users[cand]
      break
    }
    if (!userObj && users[cand]) {
      matchedJid = cand
      userObj = users[cand]
    }
  }

  const digits = (baseDigits || String(matchedJid || base).split('@')[0]).replace(/\D/g, '')
  let name = userObj?.name || matchedParticipant?.notify || matchedParticipant?.username || ''
  if (!name && conn?.getName) {
    try {
      const n = String(await conn.getName(base) || '').trim()
      if (n && n !== digits && !/^\+?\d+$/.test(n)) name = n
    } catch {}
  }
  if (!name) name = userObj?.wa_username || digits || 'Usuario'

  return {
    queryJid: base,
    matchedJid: matchedJid || base,
    mentionJid: base,
    digits,
    name: String(name).replace(/[\r\n]+/g, ' ').trim(),
    birthday: userObj?.birthday || null,
    candidateJids: Array.from(candidates),
  }
}

/**
 * Envía el child message de portada del evento (`EVENT_COVER_IMAGE = 3`)
 * sin fallar la creación del evento si algún cliente/servidor lo rechaza.
 */
async function attachEventCoverImage(conn, chatId, eventKey, coverBuffer, userJid) {
  if (
    !coverBuffer ||
    !Buffer.isBuffer(coverBuffer) ||
    coverBuffer.length === 0 ||
    !eventKey?.id ||
    typeof conn?.waUploadToServer !== 'function' ||
    typeof conn?.relayMessage !== 'function'
  ) {
    return false
  }

  try {
    const media = await prepareWAMessageMedia(
      { image: coverBuffer },
      { upload: conn.waUploadToServer, logger: SILENT_BAILEYS_LOGGER }
    )
    if (!media?.imageMessage) return false

    const assocType = proto.MessageAssociation?.AssociationType?.EVENT_COVER_IMAGE ?? 3
    const groupMeta = global.groupMetadataCache?.get?.(chatId) || conn.chats?.[chatId]?.metadata
    const addressingMode = groupMeta?.addressingMode || 'lid'
    const ownLid = conn.user?.lid || conn.authState?.creds?.me?.lid || ''
    const ownPn = conn.user?.jid || userJid || conn.user?.id || ''
    const rawSender = addressingMode === 'lid' && ownLid ? ownLid : ownPn
    const senderParticipant = rawSender ? jidNormalizedUser(rawSender) : ''

    const parentMessageKey = {
      remoteJid: eventKey.remoteJid || chatId,
      fromMe: true,
      id: eventKey.id,
      ...(String(chatId).endsWith('@g.us') && senderParticipant ? { participant: senderParticipant } : {}),
    }

    const coverMsgId =
      typeof generateMessageIDV2 === 'function'
        ? generateMessageIDV2(userJid || conn.user?.id)
        : `${eventKey.id}CVR`

    const childMsg = generateWAMessageFromContent(
      chatId,
      {
        imageMessage: media.imageMessage,
        messageContextInfo: {
          messageSecret: randomBytes(32),
          messageAssociation: {
            associationType: assocType,
            parentMessageKey,
          },
        },
      },
      {
        userJid: userJid || conn.user?.id || '',
        messageId: coverMsgId,
      }
    )

    // Preservar messageContextInfo.messageAssociation tras generateWAMessageFromContent
    if (childMsg?.message) {
      childMsg.message.messageContextInfo = {
        ...(childMsg.message.messageContextInfo || {}),
        messageSecret: childMsg.message.messageContextInfo?.messageSecret || randomBytes(32),
        messageAssociation: {
          associationType: assocType,
          parentMessageKey,
        },
      }
    }

    await conn.relayMessage(chatId, childMsg.message, { messageId: childMsg.key.id })
    console.log(`[Eventos] Portada enviada (${coverBuffer.length}B) id=${childMsg.key.id} parent=${parentMessageKey.id}`)
    return true
  } catch (err) {
    console.warn(`[Eventos] No se pudo adjuntar portada (${err?.message || err})`)
    return false
  }
}

/**
 * Envía un evento nativo de WhatsApp (con soporte de recordatorio y foto de portada)
 * respetando la cola anti-429 (`enqueueTextSend`).
 */
export async function sendNativeWhatsAppEvent(
  conn,
  chatId,
  {
    name,
    description = '',
    startDate,
    endDate = null,
    locationName = '',
    extraGuestsAllowed = true,
    callType = null,
    hasReminder = true,
    reminderOffsetSec = 3600,
    coverBuffer = null,
  } = {},
  { quoted = null } = {}
) {
  if (!conn || !chatId) throw new Error('Conexión o chat inválido para crear evento.')
  const cleanName = String(name || '').trim().slice(0, 100)
  if (!cleanName) throw new Error('El evento requiere un título.')
  if (!(startDate instanceof Date) || Number.isNaN(startDate.getTime())) {
    throw new Error('Fecha de inicio inválida para el evento.')
  }

  const roundStart = new Date(Math.floor(startDate.getTime() / 1000) * 1000)
  const roundEnd =
    endDate instanceof Date && !Number.isNaN(endDate.getTime()) && endDate.getTime() > roundStart.getTime()
      ? new Date(Math.floor(endDate.getTime() / 1000) * 1000)
      : undefined

  const basePayload = {
    name: cleanName,
    ...(description ? { description: String(description).trim().slice(0, 2048) } : {}),
    startDate: roundStart,
    ...(roundEnd ? { endDate: roundEnd } : {}),
    extraGuestsAllowed: Boolean(extraGuestsAllowed),
    isCancelled: false,
    isScheduleCall: Boolean(callType),
    ...(callType === 'audio' || callType === 'video' ? { call: callType } : {}),
    ...(locationName
      ? {
          location: {
            degreesLatitude: 0,
            degreesLongitude: 0,
            name: String(locationName).trim().slice(0, 120),
          },
        }
      : {}),
  }

  const safeQuoted = quoted?.key?.id && quoted?.message ? quoted : undefined
  const userJid = conn.user?.jid || conn.user?.id || ''

  const dispatchWithRelay = async (payload) => {
    const fullMsg = await generateWAMessage(
      chatId,
      { event: payload },
      {
        logger: typeof conn.logger?.child === 'function' ? conn.logger : SILENT_BAILEYS_LOGGER,
        userJid,
        getCallLink: typeof conn.createCallLink === 'function' ? conn.createCallLink.bind(conn) : undefined,
        upload: conn.waUploadToServer,
        ...(safeQuoted ? { quoted: safeQuoted } : {}),
      }
    )

    if (fullMsg?.message?.eventMessage) {
      fullMsg.message.eventMessage.hasReminder = Boolean(hasReminder)
      if (hasReminder && Number.isFinite(Number(reminderOffsetSec)) && Number(reminderOffsetSec) >= 0) {
        fullMsg.message.eventMessage.reminderOffsetSec = Math.floor(Number(reminderOffsetSec))
      } else {
        delete fullMsg.message.eventMessage.reminderOffsetSec
      }
    }

    await conn.relayMessage(chatId, fullMsg.message, {
      messageId: fullMsg.key.id,
      additionalNodes: [{ tag: 'meta', attrs: { event_type: 'creation' } }],
    })

    const hasCoverImage = await attachEventCoverImage(conn, chatId, fullMsg.key, coverBuffer, userJid)
    return { ...fullMsg, hasCoverImage }
  }

  return await enqueueTextSend(
    conn,
    chatId,
    async () => {
      if (typeof conn.relayMessage === 'function' && userJid) {
        try {
          return await dispatchWithRelay(basePayload)
        } catch (err) {
          if (basePayload.call) {
            const fallbackPayload = { ...basePayload, isScheduleCall: false }
            delete fallbackPayload.call
            return await dispatchWithRelay(fallbackPayload)
          }
          throw err
        }
      }

      // Fallback para sockets/mocks mínimos que solo exponen `conn.sendMessage`
      try {
        return await conn.sendMessage(
          chatId,
          { event: basePayload },
          safeQuoted ? { quoted: safeQuoted } : {}
        )
      } catch (err) {
        if (basePayload.call) {
          const fallbackPayload = { ...basePayload, isScheduleCall: false }
          delete fallbackPayload.call
          return await conn.sendMessage(
            chatId,
            { event: fallbackPayload },
            safeQuoted ? { quoted: safeQuoted } : {}
          )
        }
        throw err
      }
    },
    { label: 'native-event', minGapMs: 800, maxRetries: 2 }
  )
}

/**
 * Construye y envía el evento nativo de cumpleaños para un participante de grupo,
 * generando automáticamente la portada personalizada (avatar / pastel Ikai) y recordatorio.
 */
export async function sendBirthdayEventForMember(
  conn,
  chatId,
  record,
  {
    customDescription = '',
    locationName = '',
    callType = null,
    extraGuestsAllowed = true,
    quoted = null,
    nowMs = Date.now(),
    hasReminder = true,
    reminderOffsetSec = 3600,
    coverBuffer = undefined,
    coverUrl = '',
    disableCover = false,
  } = {}
) {
  if (!record?.birthday) {
    throw new Error('El usuario no tiene fecha de cumpleaños válida.')
  }
  const info = getNextBirthdayInfo(record.birthday, nowMs)
  if (!info) throw new Error('Fecha de cumpleaños inválida.')

  const emojiMes = EMOJIS_MES[(info.month - 1) % EMOJIS_MES.length] || '🎂'
  const ageLine = info.turningAge && info.turningAge > 0 ? ` (${info.turningAge} años)` : ''
  const dayLabel =
    info.daysUntil === 0
      ? '¡Es HOY!'
      : info.daysUntil === 1
        ? '¡Es mañana!'
        : `Faltan ${info.daysUntil} días`

  const name = `🎂 Cumpleaños de ${record.name}`.slice(0, 100)
  const description = customDescription
    ? String(customDescription).trim()
    : [
        `${emojiMes} ¡Celebramos el cumpleaños de ${record.name}${ageLine}!`,
        `📅 Fecha: ${String(info.day).padStart(2, '0')} de ${MESES_ES[info.month - 1]} (${dayLabel})`,
        ``,
        `Confirma tu asistencia abajo con "Asistiré" 🎉`,
      ].join('\n')

  let resolvedCover = null
  if (Buffer.isBuffer(coverBuffer)) {
    resolvedCover = coverBuffer
  } else if (!disableCover) {
    resolvedCover = await resolveEventCoverBuffer(conn, {
      m: quoted,
      coverUrl,
      candidateJids: record.candidateJids || [record.matchedJid, record.mentionJid, record.queryJid],
      isBirthday: true,
      disableCover,
    })
  }

  const sent = await sendNativeWhatsAppEvent(
    conn,
    chatId,
    {
      name,
      description,
      startDate: info.startDate,
      endDate: info.endDate,
      locationName,
      callType,
      extraGuestsAllowed,
      hasReminder,
      reminderOffsetSec,
      coverBuffer: resolvedCover,
    },
    { quoted }
  )

  return { sent, info, eventName: name, hasCoverImage: Boolean(sent?.hasCoverImage) }
}

/**
 * Recopila los cumpleaños de los miembros presentes en un grupo ordenados por cercanía.
 */
export async function collectGroupBirthdays(participants = [], conn = null, nowMs = Date.now()) {
  const seenDigits = new Set()
  const list = []

  for (const p of participants || []) {
    const rawJid = p?.id || p?.lid || p?.phoneNumber
    if (!rawJid) continue
    const record = await findUserBirthdayRecord(rawJid, { participants, conn })
    if (!record?.birthday) continue
    const dedupKey = record.digits || record.matchedJid
    if (seenDigits.has(dedupKey)) continue
    seenDigits.add(dedupKey)

    const info = getNextBirthdayInfo(record.birthday, nowMs)
    if (!info) continue
    list.push({ ...record, info })
  }

  list.sort((a, b) => a.info.daysUntil - b.info.daysUntil || a.name.localeCompare(b.name))
  return list
}

function isBotSocketAlive(c) {
  const rs = c?.ws?.socket?.readyState ?? c?.ws?.readyState
  return Boolean(c?.user && (c.user.jid || c.user.id) && (rs === undefined || rs === 1))
}

function isBotInParticipants(conn, participants = []) {
  const myJid = String(conn?.user?.jid || conn?.user?.id || '').split('@')[0].split(':')[0]
  if (!myJid) return false
  return participants.some((p) => {
    const ids = [p?.id, p?.lid, p?.phoneNumber].filter(Boolean).map((x) => String(x).split('@')[0].split(':')[0])
    return ids.includes(myJid)
  })
}

function resolveGroupResponderSocket(chatId, participants, chatData) {
  const allBots = [global.conn, ...(global.conns || [])].filter(isBotSocketAlive)
  if (allBots.length === 0) return null
  const getSocketJid = (c) => c?.user?.jid || c?.user?.id || ''
  const eligible = filterEligibleGroupBots({
    allBots,
    currentBot: global.conn,
    chatId,
    participants,
    chatData,
    mainBot: global.conn,
    isBotAlive: isBotSocketAlive,
    isBotInGroup: isBotInParticipants,
    getSocketJid,
  })
  if (eligible.length === 0) return null
  const decision = computeGroupBotDecision({
    currentBot: eligible[0],
    eligibleBots: eligible,
    chatData,
    mainBot: global.conn,
    getSocketJid,
  })
  return decision.orderedBots?.[0] || eligible[0]
}

/**
 * Revisa periódicamente los grupos con `autoBirthdayEvent: true` y crea
 * automáticamente el evento nativo de WhatsApp una sola vez por cumpleaños/año.
 */
export async function runAutoBirthdaySweep(nowMs = Date.now()) {
  if (global._autoBirthdaySweepRunning) return 0
  global._autoBirthdaySweepRunning = true
  let createdCount = 0

  try {
    const dbData = global.db?.data
    if (!dbData?.chats) return 0
    if (dbData.settings?.['__global__']?.botOff) return 0

    const allBots = [global.conn, ...(global.conns || [])].filter(isBotSocketAlive)
    if (allBots.length === 0) return 0

    for (const [chatId, chat] of Object.entries(dbData.chats)) {
      if (!chatId.endsWith('@g.us')) continue
      if (!chat || chat.isBanned || !chat.autoBirthdayEvent) continue

      const windowDays = Math.min(7, Math.max(0, Number(chat.autoBirthdayDays || 0)))
      let meta = global.groupMetadataCache?.get(chatId) || null
      if (!meta?.participants?.length) {
        const candBot = allBots.find((b) => b.chats?.[chatId]?.metadata?.participants?.length) || global.conn
        meta = candBot?.chats?.[chatId]?.metadata || null
        if (!meta?.participants?.length && isBotSocketAlive(candBot)) {
          try {
            meta = await Promise.race([
              candBot.groupMetadata(chatId),
              new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 3000)),
            ])
            if (meta) global.groupMetadataCache?.set(chatId, meta)
          } catch {}
        }
      }

      const participants = Array.isArray(meta?.participants) ? meta.participants : []
      if (participants.length === 0) continue

      const responder = resolveGroupResponderSocket(chatId, participants, chat)
      if (!responder) continue

      const birthdays = await collectGroupBirthdays(participants, responder, nowMs)
      chat._sentBirthdayEvents = chat._sentBirthdayEvents || {}

      for (const entry of birthdays) {
        if (entry.info.daysUntil > windowDays) continue
        const memberKey = entry.digits || entry.matchedJid
        if (chat._sentBirthdayEvents[memberKey] === entry.info.targetYear) continue

        // Marcar antes de enviar para evitar carreras si tarda la red
        chat._sentBirthdayEvents[memberKey] = entry.info.targetYear
        try {
          await sendBirthdayEventForMember(responder, chatId, entry, { nowMs })
          createdCount++
          console.log(`[AutoCumples] Evento nativo creado para ${entry.name} (${memberKey}) en ${chatId}`)
        } catch (err) {
          delete chat._sentBirthdayEvents[memberKey]
          console.error(`[AutoCumples] Error enviando evento de ${entry.name} en ${chatId}:`, err?.message || err)
        }
      }
    }
  } finally {
    global._autoBirthdaySweepRunning = false
  }

  return createdCount
}

export function startBirthdayEventScheduler() {
  if (global._birthdayEventTimerStarted) return
  global._birthdayEventTimerStarted = true

  // Primera revisión 45s tras conectar el bot, luego cada 30 minutos
  const initialTimer = setTimeout(() => {
    runAutoBirthdaySweep().catch((e) => console.error('[AutoCumples] Error en sweep inicial:', e?.message || e))
  }, 45_000)
  initialTimer.unref?.()

  const interval = setInterval(() => {
    runAutoBirthdaySweep().catch((e) => console.error('[AutoCumples] Error en sweep periódico:', e?.message || e))
  }, 30 * 60 * 1000)
  interval.unref?.()
}
