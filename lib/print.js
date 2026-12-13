import { WAMessageStubType } from 'baileys'
import chalk from 'chalk'
import { watchFile, unwatchFile } from 'fs'

const CHANNEL_CACHE_TTL_MS = 30 * 60 * 1000
const CHANNEL_NEG_CACHE_TTL_MS = 5 * 60 * 1000
const CHANNEL_QUERY_COOLDOWN_MS = 1500
const CHANNEL_LOOKUP_TIMEOUT_MS = 600
const MAX_CHANNEL_CACHE = 500

function getChannelCacheState() {
  if (!globalThis.__ikaiChannelPrintCache) {
    globalThis.__ikaiChannelPrintCache = {
      names: new Map(),
      inFlight: new Map(),
      lastQueryAt: 0
    }
  }
  return globalThis.__ikaiChannelPrintCache
}

function formatBytes(bytes) {
  if (!bytes || bytes <= 0) return '0 B'
  const sizes = ['B', 'KB', 'MB', 'GB']
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1024)), sizes.length - 1)
  return `${(bytes / Math.pow(1024, i)).toFixed(1)} ${sizes[i]}`
}

function formatDuration(sec = 0) {
  const s = Math.floor(sec || 0)
  const m = Math.floor(s / 60)
  const rem = s % 60
  return `${m.toString().padStart(2, '0')}:${rem.toString().padStart(2, '0')}`
}

function getFileSize(m) {
  try {
    if (m.msg?.fileLength) {
      return Number(m.msg.fileLength.low || m.msg.fileLength) || 0
    }
    if (m.msg?.vcard) return m.msg.vcard.length
    if (m.text) return m.text.length
  } catch {}
  return 0
}

export function classifyConsoleChat(m = {}) {
  const chatJid = String(m?.chat || m?.key?.remoteJid || '')
  const senderJid = String(m?.sender || '')
  const isGroup = Boolean(m?.isGroup || chatJid.endsWith('@g.us'))
  if (isGroup) return 'group'

  const chatBase = chatJid.split('@')[0].split(':')[0]
  const senderBase = senderJid.split('@')[0].split(':')[0]
  const isChannel =
    /@newsletter$/i.test(chatJid) ||
    /@newsletter$/i.test(senderJid) ||
    /^120363\d{10,}$/.test(chatBase) ||
    /^120363\d{10,}$/.test(senderBase)
  if (isChannel) return 'channel'

  if (chatJid === 'status@broadcast' || chatJid.endsWith('@broadcast')) {
    return 'status'
  }
  return 'private'
}

export function formatSenderLabel(jid = '') {
  const str = String(jid || '')
  if (!str) return 'Desconocido'
  const base = str.split('@')[0].split(':')[0]
  if (str.endsWith('@s.whatsapp.net')) return '+' + base
  if (str.endsWith('@newsletter') || /^120363\d{10,}$/.test(base)) return `Canal ${base}`
  if (str.endsWith('@lid')) return `${base} (LID)`
  if (str === 'status@broadcast' || str.endsWith('@broadcast')) return 'Estado'
  return base || str
}

function isValidChannelTitle(name = '', chanBase = '') {
  const s = String(name || '').trim()
  if (!s || s === '.' || s === 'WhatsApp' || s === '[object Object]') return false
  if (/^120363\d+$/.test(s)) return false
  if (chanBase && s === chanBase) return false
  return true
}

function cacheChannelName(channelJid, name, ok = true) {
  const state = getChannelCacheState()
  if (state.names.size >= MAX_CHANNEL_CACHE && !state.names.has(channelJid)) {
    const oldest = state.names.keys().next().value
    if (oldest !== undefined) state.names.delete(oldest)
  }
  state.names.set(channelJid, {
    name: name || '',
    ts: Date.now(),
    ttl: ok ? CHANNEL_CACHE_TTL_MS : CHANNEL_NEG_CACHE_TTL_MS
  })
}

async function resolveChannelName(m, conn, channelJid, chanBase) {
  const chatMeta = conn?.chats?.[channelJid]
  const directCandidates = [
    chatMeta?.thread_metadata?.name?.text,
    chatMeta?.name,
    chatMeta?.subject,
    m?.pushName
  ]
  for (const cand of directCandidates) {
    if (isValidChannelTitle(cand, chanBase)) {
      const clean = String(cand).trim()
      if (conn?.chats && channelJid) {
        conn.chats[channelJid] = { ...(conn.chats[channelJid] || { id: channelJid }), name: clean }
      }
      cacheChannelName(channelJid, clean, true)
      return clean
    }
  }

  const state = getChannelCacheState()
  const cached = state.names.get(channelJid)
  if (cached && (Date.now() - cached.ts) < (cached.ttl || CHANNEL_CACHE_TTL_MS)) {
    return cached.name || ''
  }

  if (
    !channelJid.endsWith('@newsletter') ||
    typeof conn?.newsletterMetadata !== 'function' ||
    conn?._reachoutLockedUntil > Date.now()
  ) {
    return ''
  }

  let lookupPromise = state.inFlight.get(channelJid)
  if (!lookupPromise) {
    if ((Date.now() - state.lastQueryAt) < CHANNEL_QUERY_COOLDOWN_MS) {
      return ''
    }
    state.lastQueryAt = Date.now()
    lookupPromise = Promise.resolve()
      .then(() => conn.newsletterMetadata('jid', channelJid))
      .then((meta) => {
        const resolved =
          meta?.thread_metadata?.name?.text ||
          meta?.name ||
          meta?.subject ||
          ''
        if (isValidChannelTitle(resolved, chanBase)) {
          const clean = String(resolved).trim()
          cacheChannelName(channelJid, clean, true)
          if (conn?.chats) {
            conn.chats[channelJid] = { ...(conn.chats[channelJid] || { id: channelJid }), name: clean }
          }
          return clean
        }
        cacheChannelName(channelJid, '', false)
        return ''
      })
      .catch(() => {
        cacheChannelName(channelJid, '', false)
        return ''
      })
      .finally(() => {
        state.inFlight.delete(channelJid)
      })
    state.inFlight.set(channelJid, lookupPromise)
  }

  return await Promise.race([
    lookupPromise,
    new Promise((resolve) => setTimeout(() => resolve(''), CHANNEL_LOOKUP_TIMEOUT_MS))
  ])
}

export default async function printMessage(m, conn = { user: {} }) {
  if (!m || global.opts?.['noprint']) return

  const mtype = String(m.mtype || '')

  // 1. Ignorar paquetes internos de control / handshakes de WhatsApp (Protocol, SenderKey, etc.)
  if (/protocolMessage|senderKeyDistributionMessage/i.test(mtype)) return

  // 2. Timestamp limpio (HH:MM:SS)
  const dateObj = m.messageTimestamp
    ? new Date(1000 * (m.messageTimestamp.low || m.messageTimestamp))
    : new Date()
  const timeStr = dateObj.toLocaleTimeString('es-ES', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: false
  })

  // 3. Bot que procesa el mensaje (Principal o Sub-Bot)
  const botJid = conn.user?.jid || ''
  const botNum = botJid.split('@')[0].split(':')[0] || 'Desconocido'
  const botName = conn.user?.name || conn.user?.verifiedName || 'Ikai'
  const isSubBot = Boolean(
    conn.isSubBot ||
    (botJid && global.conn?.user?.jid && botJid !== global.conn.user.jid)
  )
  const botTag = isSubBot
    ? chalk.magenta(`[SUB +${botNum}]`)
    : chalk.cyan(`[BOT +${botNum}]`)

  // 4. Tipo y nombre de Chat (Grupo vs Canal vs Estado vs Privado)
  const scope = classifyConsoleChat(m)
  const chatJid = String(m.chat || m.key?.remoteJid || '')
  const senderJid = String(m.sender || '')
  const chanJid = chatJid.endsWith('@newsletter')
    ? chatJid
    : (senderJid.endsWith('@newsletter') ? senderJid : chatJid)
  const chanBase = chanJid.split('@')[0].split(':')[0]

  let chatName = 'Privado'
  let channelName = ''

  if (scope === 'group') {
    chatName =
      conn.chats?.[chatJid]?.subject ||
      conn.chats?.[chatJid]?.name ||
      (typeof conn.getName === 'function' ? await conn.getName(chatJid).catch(() => '') : '') ||
      chatJid.split('@')[0]
    if (chatName.length > 25) chatName = chatName.slice(0, 22) + '...'
  } else if (scope === 'channel') {
    channelName = await resolveChannelName(m, conn, chanJid, chanBase)
    const shortChan = channelName.length > 28 ? channelName.slice(0, 25) + '...' : channelName
    chatName = shortChan ? `Canal: ${shortChan}` : 'Canal'
  } else if (scope === 'status') {
    chatName = 'Estado'
  }

  let scopeTag
  if (scope === 'channel') {
    scopeTag = chalk.yellowBright(`📢 [${chatName}]`)
  } else if (scope === 'group') {
    scopeTag = chalk.blue(`[${chatName}]`)
  } else if (scope === 'status') {
    scopeTag = chalk.gray(`[${chatName}]`)
  } else {
    scopeTag = chalk.greenBright('[Privado]')
  }

  // 5. Usuario / Remitente / Canal
  const senderPhone = formatSenderLabel(senderJid)
  const dbUser = scope === 'channel' ? null : global.db?.data?.users?.[senderJid]
  const rawPushName = m.pushName && m.pushName !== '.' ? m.pushName : null
  const userAlias = scope === 'channel'
    ? (channelName || null)
    : (dbUser?.name || rawPushName || (dbUser?.wa_username ? '@' + dbUser.wa_username : null))

  const displayName = scope === 'channel'
    ? (channelName ? `${channelName} (${chanBase})` : `Canal ${chanBase}`)
    : (userAlias ? `${userAlias} (${senderPhone})` : senderPhone)

  // Badge de rol (solo aplica fuera de canales)
  let roleBadge = ''
  if (scope !== 'channel') {
    const senderDigits = senderJid.split('@')[0].split(':')[0]
    const isOwner = Array.isArray(global.owner) && global.owner.some(([id]) => id && (senderJid.includes(id) || id.includes(senderDigits)))
    const isPrem = (Array.isArray(global.prems) && global.prems.includes(senderDigits)) || Boolean(dbUser?.premium)

    if (isOwner) roleBadge = chalk.yellow(' 👑[Owner]')
    else if (isPrem) roleBadge = chalk.green(' ⭐[Prem]')
  }

  // 6. CASO: COMANDO EJECUTADO
  if (m.isCommand) {
    const cmdText = (m.text || '').split('\n')[0]
    const scopeSuffix =
      scope === 'channel' ? ' (Canal)'
      : scope === 'group' ? ' (Grupo)'
      : scope === 'status' ? ' (Estado)'
      : ' (Privado)'
    console.log(chalk.yellowBright('┌─── ⚡ COMANDO ──────────────────────────────────────────────'))
    console.log(chalk.yellowBright.bold('│  Comando: ') + chalk.greenBright.bold(cmdText))
    console.log(chalk.cyan('│  Usuario: ') + chalk.white(displayName) + roleBadge)
    console.log(chalk.blue('│  Chat:    ') + chalk.white(chatName) + chalk.gray(scopeSuffix))
    console.log(chalk.magenta('│  Bot:     ') + chalk.magentaBright(`+${botNum} ~${botName} `) + chalk.gray(`${isSubBot ? '(SUB)' : '(MAIN)'} · ${timeStr}`))
    console.log(chalk.yellowBright('└─────────────────────────────────────────────────────────────'))
    return
  }

  // 7. CASO: EVENTOS DE GRUPO / CANAL (StubType como usuarios añadidos, salidos, etc.)
  if (m.messageStubType) {
    const stubName = WAMessageStubType?.[m.messageStubType] || `Evento #${m.messageStubType}`
    console.log(
      `${chalk.gray('[' + timeStr + ']')} ${botTag} ${scopeTag} ` +
      `📌 ${chalk.yellowBright('[Evento: ' + stubName + ']')}`
    )
    return
  }

  // 8. CASO: MULTIMEDIA (Sticker, Audio, Imagen, Video, Documento, etc.)
  const size = formatBytes(getFileSize(m))
  let mediaLabel = ''

  if (/sticker/i.test(mtype)) {
    mediaLabel = chalk.yellow(`🎨 [Sticker ${size}]`)
  } else if (/audio/i.test(mtype)) {
    const dur = formatDuration(m.msg?.seconds)
    mediaLabel = m.msg?.ptt
      ? chalk.magenta(`🎙️ [PTT Audio ${dur}]`)
      : chalk.cyan(`🎵 [Audio ${dur}]`)
  } else if (/image/i.test(mtype)) {
    mediaLabel = chalk.green(`📷 [Imagen ${size}]`)
  } else if (/video/i.test(mtype)) {
    mediaLabel = m.msg?.gifPlayback
      ? chalk.yellow(`🎞️ [GIF ${size}]`)
      : chalk.blue(`🎥 [Video ${size}]`)
  } else if (/document/i.test(mtype)) {
    const fileName = m.msg?.fileName || m.msg?.displayName || 'Documento'
    mediaLabel = chalk.cyan(`📄 [Doc: ${fileName} ${size}]`)
  } else if (/contact/i.test(mtype)) {
    const contactName = m.msg?.displayName || 'Contacto'
    mediaLabel = chalk.white(`👤 [Contacto: ${contactName}]`)
  } else if (/location/i.test(mtype)) {
    mediaLabel = chalk.red(`📍 [Ubicación]`)
  } else if (/reaction/i.test(mtype)) {
    const emoji = m.text || m.msg?.text || ''
    mediaLabel = chalk.magenta(`💖 [Reacción: ${emoji}]`)
  } else if (/poll/i.test(mtype)) {
    mediaLabel = chalk.yellow(`📊 [Encuesta]`)
  } else if (/event/i.test(mtype)) {
    mediaLabel = chalk.magenta(`📅 [Evento]`)
  }

  const prefixLine = `${chalk.gray('[' + timeStr + ']')} ${botTag} ${scopeTag}`
  const userTag = scope === 'channel'
    ? (channelName ? chalk.gray(`(${chanBase})`) : chalk.yellow(`ID ${chanBase}`))
    : chalk.green(userAlias || senderPhone)

  if (mediaLabel) {
    let caption = (m.text || '').replace(/\r?\n/g, ' ').trim()
    if (caption.length > 80) caption = caption.slice(0, 77) + '...'
    const captionStr = caption ? chalk.white(`: ${caption}`) : ''
    console.log(`${prefixLine} ${mediaLabel} ${userTag}${captionStr}`)
    return
  }

  // 9. CASO: MENSAJE DE TEXTO NORMAL
  if (typeof m.text === 'string' && m.text.trim()) {
    let textPreview = m.text.replace(/\r?\n/g, ' ').trim()
    if (textPreview.length > 120) {
      textPreview = textPreview.slice(0, 117) + '...'
    }
    console.log(`${prefixLine} ${userTag}: ${chalk.white(textPreview)}`)
  }
}

let file = global.__filename(import.meta.url)
unwatchFile(file)
watchFile(file, () => {
  console.log(chalk.redBright("Update 'lib/print.js'"))
})
