import { existsSync } from 'fs'
import { stat } from 'fs/promises'
import path from 'path'
import { getDiagSnapshot } from '../../lib/diag-logger.js'
import { inspectAllBotSessionStats, pruneAllBotSessionsAsync } from '../../lib/session-cleaner.js'

function formatRelAge(ts, now) {
  if (!ts || ts <= 0) return 'nunca'
  const diffSec = Math.max(0, Math.floor((now - ts) / 1000))
  if (diffSec < 60) return `${diffSec}s`
  const min = Math.floor(diffSec / 60)
  if (min < 60) return `${min}m`
  const hr = Math.floor(min / 60)
  if (hr < 24) return `${hr}h${min % 60}m`
  return `${Math.floor(hr / 24)}d`
}

function formatSizeMb(bytes = 0) {
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`
}

function getReadyStateLabel(sock, meta) {
  if (!sock) {
    const st = meta?.status
    if (st === 'reconnecting') return '🟠 RECON'
    if (st === 'stopped' || st === 'closed') return '⛔ STOP'
    return '🔴 OFF'
  }
  if (sock._reconnecting) return '🟠 RECON'
  if (sock._fatalStop || (global._fatalMainStop && sock === global.conn)) return '⛔ STOP'
  const rs = sock?.ws?.socket?.readyState ?? sock?.ws?.readyState
  if (rs === 1 && sock.user && !sock._isClosed) return '🟢 OPEN'
  if (rs === 0) return '🟡 CON'
  if (rs === 2 || rs === 3 || sock._isClosed) return '🔴 CLOSE'
  return `⚪ ${rs !== undefined ? rs : '?'}`
}

function extractPhoneDigits(sock, fallback = '') {
  const raw = sock?._sessionPhone || sock?.user?.jid || sock?.user?.id || sock?.authState?.creds?.me?.id || fallback
  return String(raw || '').split('@')[0].split(':')[0].replace(/\D/g, '')
}

let handler = async (m, { args, usedPrefix, command }) => {
  const sessionsDir = path.resolve(process.cwd(), global.sessions || 'Sessions')
  const jadiBotDir = global.ikaiJadibts
    ? path.resolve(process.cwd(), global.rutaJadiBot || global.jadi || 'JadiBots')
    : null

  const rawArg = String(args[0] || '').trim().toLowerCase()
  const isCleanCmd = command.toLowerCase() === 'clearsessions' || /^(clean|limpiar|purge|prune)$/i.test(rawArg)
  const isSessionsCmd = command.toLowerCase() === 'sessionstats' || /^(sessions?|sesiones|archivos|files)$/i.test(rawArg)

  if (isCleanCmd) {
    await m.reply('🧹 Iniciando limpieza segura de archivos obsoletos y corruptos en `Sessions/` y `JadiBots/` (sin tocar `creds.json`, `pre-key-*`, `app-state-*` ni `lid-mapping-*`)...')
    const summary = await pruneAllBotSessionsAsync({
      sessionsDir,
      jadiBotDir,
      bannedPrefixes: global.bannedSubbotPrefixes,
      labelSuffix: ' (manual)',
      logger: console,
    })

    const subCount = Object.keys(summary.subbots || {}).length
    const c = summary.byCategory || {}
    const report =
      `🧹 *LIMPIEZA SEGURA DE SESIONES COMPLETADA*\n\n` +
      `• *Escaneados:* ${summary.totalScanned} archivos (MAIN + ${subCount} sub-bots)\n` +
      `• *Eliminados:* ${summary.totalDeleted} archivos (${summary.durationMs} ms)\n` +
      `  ▸ \`device-list-*\`: ${c.deviceList || 0}\n` +
      `  ▸ \`message-secret-*\`: ${c.messageSecret || 0}\n` +
      `  ▸ \`sender-key-memory-*\`: ${c.senderKeyMemory || 0}\n` +
      `  ▸ \`session-*\` (>30d / corruptos): ${c.session || 0}\n` +
      `  ▸ \`sender-key-*\` (>30d / corruptos): ${c.senderKey || 0}\n` +
      `  ▸ \`identity-key-*\` (>60d / corruptos): ${c.identityKey || 0}\n` +
      `  ▸ Corruptos (< 5 bytes): ${summary.corruptDeleted || 0}\n` +
      (summary.bannedRemoved > 0 ? `  ▸ Carpetas sub-bot bloqueadas: ${summary.bannedRemoved}\n` : '') +
      `\n✅ Intactos: \`creds.json\`, \`pre-key-*\` válidos, \`app-state-*\`, \`tctoken-*\`, \`lid-mapping-*\`.`

    return m.reply(report)
  }

  if (isSessionsCmd) {
    await m.reply('📂 Inspeccionando archivos de sesiones de forma asíncrona...')
    const stats = await inspectAllBotSessionStats({ sessionsDir, jadiBotDir })
    const mc = stats.main.counts
    const topSubs = [...stats.subbots]
      .sort((a, b) => b.totalFiles - a.totalFiles)
      .slice(0, 12)

    let totalAllFiles = stats.main.totalFiles
    let totalAllBytes = stats.main.totalBytes
    for (const s of stats.subbots) {
      totalAllFiles += s.totalFiles
      totalAllBytes += s.totalBytes
    }

    let text =
      `📂 *ESTADÍSTICAS DE SESIONES EN DISCO*\n\n` +
      `*Total global:* ${totalAllFiles} archivos (${formatSizeMb(totalAllBytes)}) entre MAIN + ${stats.subbots.length} sub-bots\n\n` +
      `*MAIN (${global.sessions || 'Sessions'}):* ${stats.main.totalFiles} archivos (${formatSizeMb(stats.main.totalBytes)})\n` +
      `  ▸ device-list: ${mc.deviceList} | lid-mapping: ${mc.lidMapping}\n` +
      `  ▸ pre-key: ${mc.preKey} | session: ${mc.session}\n` +
      `  ▸ sender-key: ${mc.senderKey} | sk-mem: ${mc.senderKeyMemory} | msg-secret: ${mc.messageSecret || 0}\n` +
      `  ▸ identity-key: ${mc.identityKey} | app-state: ${mc.appState}\n\n`

    if (topSubs.length > 0) {
      text += `*Top Sub-Bots por cantidad de archivos:*\n`
      for (const s of topSubs) {
        const sc = s.counts
        text += `  ▸ +${s.name}: *${s.totalFiles}* (${formatSizeMb(s.totalBytes)}) — dev:${sc.deviceList}, lid:${sc.lidMapping}, pre:${sc.preKey}, sess:${sc.session}\n`
      }
    }

    text += `\n💡 Para podar obsoletos de forma segura usa: *${usedPrefix}diagbots clean*`
    return m.reply(text)
  }

  // Modo principal: salud por bot en tiempo real
  const now = Date.now()
  const snap = getDiagSnapshot()
  const mem = process.memoryUsage()
  let sqliteMb = 'N/A'
  try {
    const dbPath = path.resolve(process.cwd(), 'src/database/database.sqlite')
    if (existsSync(dbPath)) {
      const st = await stat(dbPath)
      sqliteMb = formatSizeMb(st.size)
    }
  } catch {}

  const sockByTag = new Map()
  if (global.conn) sockByTag.set('MAIN', global.conn)
  for (const s of (global.conns || [])) {
    if (!s) continue
    const num = extractPhoneDigits(s)
    if (num) sockByTag.set(`SUB +${num}`, s)
  }

  const allTags = new Set(['MAIN', ...snap.bots, ...Object.keys(snap.botMeta || {}), ...sockByTag.keys()])
  const sortedTags = Array.from(allTags).sort((a, b) => {
    if (a === 'MAIN') return -1
    if (b === 'MAIN') return 1
    return a.localeCompare(b)
  })

  let openCount = 0
  let silentCount = 0
  let stoppedCount = 0
  const lines = []

  for (const tag of sortedTags) {
    const sock = sockByTag.get(tag) || null
    const meta = snap.botMeta?.[tag] || null
    const stateLabel = getReadyStateLabel(sock, meta)
    const isOpen = stateLabel === '🟢 OPEN'
    if (isOpen) openCount++
    else if (stateLabel === '⛔ STOP' || stateLabel === '🔴 CLOSE' || stateLabel === '🔴 OFF') stoppedCount++

    const notifyAgeMs = sock?._lastNotifyAt ? (now - sock._lastNotifyAt) : Infinity
    if (isOpen && notifyAgeMs > 5 * 60 * 1000) silentCount++

    const totals = meta?.totals || {}
    const lastNotify = sock?._lastNotifyAt ? formatRelAge(sock._lastNotifyAt, now) : 'nunca'
    const lastReal = sock?._lastRealStanzaAt ? formatRelAge(sock._lastRealStanzaAt, now) : 'nunca'
    const lastFrame = sock?._lastFrameAt ? formatRelAge(sock._lastFrameAt, now) : 'nunca'
    const bufferingFlag = (typeof sock?.ev?.isBuffering === 'function' && sock.ev.isBuffering()) ? ' ⚠️BUF' : ''
    const lockFlag = (sock?._reachoutLockedUntil && sock._reachoutLockedUntil > now) ? ' 🔒TIMELOCK' : ''
    const closeInfo = sock?._lastCloseCode
      ? ` | cierre:${sock._lastCloseCode}`
      : (meta?.status === 'stopped' && meta?.detail ? ` | ${meta.detail}` : '')

    const numLabel = tag === 'MAIN'
      ? `MAIN (+${extractPhoneDigits(sock, '?')})`
      : tag

    lines.push(
      `${stateLabel} *${numLabel}*${bufferingFlag}${lockFlag}\n` +
      `   noti:${lastNotify} | wa:${lastReal} | ws:${lastFrame} | ok:${totals.handled || 0} dec:${totals.decryptErr || 0} rec:${totals.reconnects || 0}${closeInfo}`
    )
  }

  let out =
    `📊 *DIAGNÓSTICO DE BOTS Y CONSOLA*\n\n` +
    `• *Uptime:* ${formatRelAge(snap.startedAt, now)} | *Ventana #:* ${snap.ticks}\n` +
    `• *RAM:* RSS ${(mem.rss / 1024 / 1024).toFixed(0)} MB | Heap ${(mem.heapUsed / 1024 / 1024).toFixed(0)}/${(mem.heapTotal / 1024 / 1024).toFixed(0)} MB\n` +
    `• *SQLite:* ${sqliteMb}\n` +
    `• *Resumen:* ${openCount} OPEN | ${silentCount} mudos (>5m sin notify) | ${stoppedCount} detenidos\n\n` +
    lines.join('\n') +
    `\n\n💡 Subcomandos: *${usedPrefix}diagbots sessions* · *${usedPrefix}diagbots clean*`

  if (out.length > 3900) {
    out = out.slice(0, 3850) + '\n...\n💡 Usa `' + usedPrefix + 'diagbots sessions` o `' + usedPrefix + 'diagbots clean`'
  }

  return m.reply(out)
}

handler.help = ['diagbots', 'diagbots sessions', 'diagbots clean']
handler.tags = ['owner']
handler.command = /^(diagbots|estadobots|botsdiag|sessionstats|clearsessions)$/i
handler.owner = true

export default handler
