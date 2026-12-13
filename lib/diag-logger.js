'use strict'

import chalk from 'chalk'

const MAX_BUCKETS = 200
const DEFAULT_COOLDOWN_MS = 60_000
const STARTUP_ALWAYS_LOG_TICKS = 5
const PERIODIC_HEARTBEAT_TICKS = 5

const NOISE_PATTERNS = [
  { key: 'BadMAC', re: /bad\s*mac/i },
  { key: 'Over2000', re: /over\s*2000\s*messages/i },
  { key: 'NoSession', re: /no\s*session\s*record/i },
  { key: 'FailedDecrypt', re: /failed\s*to\s*decrypt|decryptWithSessions|doDecryptWhisperMessage|fillMessageKeys|session_cipher/i },
  { key: 'SenderKey', re: /sender\s*key/i },
  { key: 'RateOverlimit', re: /rate-overlimit|too\s*many\s*requests|\b429\b/i },
  { key: 'ReachoutLock', re: /reachout|463/i },
  { key: 'SmaxInvalid', re: /smax_invalid|\b479\b/i },
  { key: 'BufferTimeout', re: /buffer\s*timeout\s*reached/i },
  { key: 'TimedOut', re: /timed\s*out/i },
  { key: 'ConnectionClosed', re: /connection\s*closed|connection\s*was\s*lost/i },
  { key: 'StreamErrored', re: /stream\s*errored/i },
]

function createEmptyCounters() {
  return {
    upsertNotify: 0,
    upsertAppend: 0,
    cbMsg: 0,
    statusStanza: 0,
    rawNoMessage: 0,
    droppedPreBoot: 0,
    droppedStale: 0,
    handled: 0,
    decryptErr: 0,
    rateOverlimit: 0,
    warnErr: 0,
  }
}

function getState() {
  if (!globalThis.__ikaiDiagState) {
    globalThis.__ikaiDiagState = {
      startedAt: Date.now(),
      ticks: 0,
      bots: new Set(),
      botMeta: new Map(), // botTag -> { status, detail, registeredAt, updatedAt, stoppedAt, totals }
      stateProviders: new Map(), // botTag -> () => diagnostic snapshot
      lastLogAt: new Map(),
      suppressed: new Map(),
      counters: new Map(), // botTag -> window counters
    }
  }
  if (!globalThis.__ikaiDiagState.botMeta) {
    globalThis.__ikaiDiagState.botMeta = new Map()
  }
  if (!globalThis.__ikaiDiagState.stateProviders) {
    globalThis.__ikaiDiagState.stateProviders = new Map()
  }
  return globalThis.__ikaiDiagState
}

export function registerDiagStateProvider(botTag = 'MAIN', provider = null) {
  if (!botTag) return
  const state = getState()
  if (typeof provider === 'function') {
    state.stateProviders.set(botTag, provider)
  } else {
    state.stateProviders.delete(botTag)
  }
}

function ensureBotMeta(botTag = 'UNKNOWN') {
  const state = getState()
  if (state.botMeta.size >= MAX_BUCKETS && !state.botMeta.has(botTag)) {
    const oldest = state.botMeta.keys().next().value
    if (oldest !== undefined) state.botMeta.delete(oldest)
  }
  let meta = state.botMeta.get(botTag)
  if (!meta) {
    const now = Date.now()
    meta = {
      status: 'connecting',
      detail: '',
      registeredAt: now,
      updatedAt: now,
      stoppedAt: 0,
      totals: {
        ...createEmptyCounters(),
        reconnects: 0,
      },
    }
    state.botMeta.set(botTag, meta)
  }
  return meta
}

export function registerDiagBot(botTag = 'MAIN') {
  if (!botTag) return
  const state = getState()
  if (state.bots.size < MAX_BUCKETS) state.bots.add(botTag)
  ensureBotMeta(botTag)
}

export function unregisterDiagBot(botTag = '') {
  if (!botTag) return
  const state = getState()
  state.bots.delete(botTag)
  state.counters.delete(botTag)
  const meta = state.botMeta.get(botTag)
  if (meta) {
    meta.status = 'closed'
    meta.updatedAt = Date.now()
    meta.stoppedAt = meta.updatedAt
  }
}

export function markDiagBotStatus(botTag = 'MAIN', status = 'active', detail = '') {
  if (!botTag) return
  const state = getState()
  const meta = ensureBotMeta(botTag)
  const now = Date.now()
  if (status === 'reconnecting' && meta.status !== 'reconnecting') {
    meta.totals.reconnects = (meta.totals.reconnects || 0) + 1
  }
  meta.status = status
  meta.detail = String(detail || '')
  meta.updatedAt = now
  if (status === 'stopped' || status === 'closed') {
    meta.stoppedAt = now
  } else {
    meta.stoppedAt = 0
    if (state.bots.size < MAX_BUCKETS) state.bots.add(botTag)
  }
}

function getBotBucket(botTag = 'UNKNOWN') {
  const state = getState()
  if (state.counters.size >= MAX_BUCKETS && !state.counters.has(botTag)) {
    const oldest = state.counters.keys().next().value
    if (oldest !== undefined) state.counters.delete(oldest)
  }
  let bucket = state.counters.get(botTag)
  if (!bucket) {
    bucket = createEmptyCounters()
    state.counters.set(botTag, bucket)
  }
  return bucket
}

export function classifyDiagCategory(text = '') {
  const str = String(text || '')
  for (const { key, re } of NOISE_PATTERNS) {
    if (re.test(str)) return key
  }
  return 'Other'
}

export function recordDiagCounter(botTag = 'MAIN', field = 'handled', inc = 1) {
  if (!inc) return
  const bucket = getBotBucket(botTag)
  bucket[field] = (bucket[field] || 0) + inc
  const meta = ensureBotMeta(botTag)
  meta.totals[field] = (meta.totals[field] || 0) + inc
  meta.updatedAt = Date.now()
}

function getRawErrorWriter() {
  return globalThis.__ikaiOriginalConsoleError || console.error
}

export function recordThrottledError(source = 'runtime', category = 'Error', detail = '', options = {}) {
  const state = getState()
  const cooldownMs = options.cooldownMs ?? DEFAULT_COOLDOWN_MS
  const cat = category || classifyDiagCategory(detail)
  const mapKey = `${source}:${cat}`
  const now = Date.now()

  if (/BadMAC|Over2000|NoSession|FailedDecrypt|SenderKey/i.test(cat)) {
    recordDiagCounter(source, 'decryptErr', 1)
  } else if (cat === 'RateOverlimit') {
    recordDiagCounter(source, 'rateOverlimit', 1)
  } else {
    recordDiagCounter(source, 'warnErr', 1)
  }

  const lastAt = state.lastLogAt.get(mapKey) || 0
  if (now - lastAt >= cooldownMs) {
    const prevSuppressed = state.suppressed.get(mapKey) || 0
    state.lastLogAt.set(mapKey, now)
    state.suppressed.set(mapKey, 0)
    const suffix = prevSuppressed > 0 ? ` (+${prevSuppressed} repetidos)` : ''
    const cleanDetail = String(detail || '').replace(/\s+/g, ' ').trim().slice(0, 220)
    const writeErr = getRawErrorWriter()
    writeErr(chalk.yellow(`[Diag/${source}] [${cat}]${suffix}: ${cleanDetail}`))
    return true
  }

  state.suppressed.set(mapKey, (state.suppressed.get(mapKey) || 0) + 1)
  return false
}

function formatLoggerArgs(a, b) {
  let obj = null
  let msg = ''
  if (typeof a === 'string') {
    msg = a
  } else if (a && typeof a === 'object') {
    obj = a
    msg = typeof b === 'string' ? b : (a.msg || a.message || '')
  } else if (typeof b === 'string') {
    msg = b
  }

  const errMsg = obj?.err?.message || obj?.error?.message || obj?.err || obj?.error || ''
  const keyInfo = obj?.key?.remoteJid ? ` chat=${obj.key.remoteJid}` : (obj?.sender ? ` sender=${obj.sender}` : '')
  const combined = [msg, errMsg].filter(Boolean).join(' | ')
  return `${combined || 'evento Baileys'}${keyInfo}`.trim()
}

const IGNORED_WARN_RE = /printQRInTerminal option has been deprecated/i

export function createBaileysDiagLogger(botTag = 'MAIN', level = 'warn') {
  const handle = (lvl, a, b) => {
    const text = formatLoggerArgs(a, b)
    if (!text || IGNORED_WARN_RE.test(text)) return
    const cat = classifyDiagCategory(text)
    recordThrottledError(botTag, `${lvl}:${cat}`, text, {
      cooldownMs: cat === 'RateOverlimit' ? 30_000 : DEFAULT_COOLDOWN_MS,
    })
  }

  const logger = {
    level,
    trace() {},
    debug() {},
    info() {},
    warn(a, b) { handle('warn', a, b) },
    error(a, b) { handle('error', a, b) },
    fatal(a, b) { handle('fatal', a, b) },
    child() { return logger },
  }
  return logger
}

export function getDiagSnapshot() {
  const state = getState()
  const botMeta = {}
  for (const [tag, meta] of state.botMeta.entries()) {
    botMeta[tag] = {
      status: meta.status,
      detail: meta.detail,
      registeredAt: meta.registeredAt,
      updatedAt: meta.updatedAt,
      stoppedAt: meta.stoppedAt,
      totals: { ...meta.totals },
    }
  }
  return {
    startedAt: state.startedAt,
    ticks: state.ticks,
    bots: Array.from(state.bots),
    botMeta,
  }
}

export function flushDiagSummary() {
  const state = getState()
  state.ticks += 1

  const entries = new Map(state.counters)
  for (const botTag of state.bots) {
    if (!entries.has(botTag)) {
      entries.set(botTag, createEmptyCounters())
    }
  }
  state.counters.clear()

  const activeParts = []
  let silentSubCount = 0
  let stoppedSubCount = 0
  let totalErrors = 0
  let totalAnomalies = 0

  for (const [tag, c] of entries) {
    const meta = state.botMeta.get(tag)
    const isStopped = meta?.status === 'stopped' || meta?.status === 'closed'
    const errs = (c.decryptErr || 0) + (c.rateOverlimit || 0) + (c.warnErr || 0)
    const anomalies = errs + (c.rawNoMessage || 0) + (c.droppedPreBoot || 0) + (c.droppedStale || 0)
    const evs = (c.upsertNotify || 0) + (c.upsertAppend || 0) + (c.cbMsg || 0) + (c.statusStanza || 0) + (c.handled || 0) + (c.rawNoMessage || 0) + (c.droppedPreBoot || 0) + (c.droppedStale || 0)
    totalErrors += errs
    totalAnomalies += anomalies

    if (tag.startsWith('SUB ') && errs === 0 && evs === 0) {
      if (isStopped) stoppedSubCount++
      else silentSubCount++
      continue
    }

    if (tag === 'MAIN' || errs > 0 || evs > 0) {
      const flags = [
        `notify=${c.upsertNotify}`,
        `append=${c.upsertAppend}`,
        `ok=${c.handled}`,
      ]
      if (tag === 'MAIN' || (c.cbMsg > 0 && c.upsertNotify === 0 && c.upsertAppend === 0)) {
        flags.push(`cbMsg=${c.cbMsg || 0}`)
      }
      if (isStopped && tag === 'MAIN') flags.push(`STOP${meta?.detail ? `(${meta.detail})` : ''}`)
      if (meta?.status && meta.status !== 'active' && !isStopped && tag === 'MAIN') {
        flags.push(`st=${meta.status}${meta?.detail ? `(${meta.detail})` : ''}`)
      }
      const provider = state.stateProviders?.get?.(tag)
      if (typeof provider === 'function') {
        try {
          const info = provider() || {}
          if (tag === 'MAIN' && (isStopped || (c.upsertNotify === 0 && c.upsertAppend === 0) || info.wsState !== 1 || info.wdPaused || info.reachoutSec > 0 || info.limit15hMin > 0)) {
            flags.push(`ws=${info.wsState ?? 'none'}`)
            if (typeof info.upAgeSec === 'number') flags.push(`upAge=${info.upAgeSec}s`)
            if (info.buffering) flags.push('buf=1')
            if (info.reconnecting) flags.push('reconn=1')
            if (info.wdPaused) flags.push(`wdPaused=${info.wdAttempts || 0}`)
            if (info.reachoutSec > 0) flags.push(`reach=${Math.ceil(info.reachoutSec / 60)}m`)
            if (info.limit15hMin > 0) flags.push(`lim15h=${info.limit15hMin}m`)
          }
        } catch {}
      }
      if (c.statusStanza) flags.push(`status=${c.statusStanza}`)
      if (c.rawNoMessage) flags.push(`cipher=${c.rawNoMessage}`)
      if (c.droppedPreBoot) flags.push(`preBoot=${c.droppedPreBoot}`)
      if (c.droppedStale) flags.push(`stale=${c.droppedStale}`)
      if (c.decryptErr) flags.push(`decErr=${c.decryptErr}`)
      if (c.rateOverlimit) flags.push(`429=${c.rateOverlimit}`)
      if (c.warnErr) flags.push(`warnErr=${c.warnErr}`)
      activeParts.push(`${tag}(${flags.join(',')})`)
    }
  }

  for (const [tag, meta] of state.botMeta.entries()) {
    if (tag.startsWith('SUB ') && !entries.has(tag) && (meta.status === 'stopped' || meta.status === 'closed')) {
      stoppedSubCount++
    }
  }

  const isPeriodicBeat = state.ticks % PERIODIC_HEARTBEAT_TICKS === 0
  const shouldPrint = state.ticks <= STARTUP_ALWAYS_LOG_TICKS || totalAnomalies > 0 || isPeriodicBeat
  if (!shouldPrint && activeParts.length === 0) return null

  const suffixes = []
  if (silentSubCount > 0) suffixes.push(`SUB_sin_eventos=${silentSubCount}`)
  if (stoppedSubCount > 0) suffixes.push(`SUB_detenidos=${stoppedSubCount}`)

  const line = `[Diag] Ventana #${state.ticks}: ${activeParts.join(' | ') || 'sin eventos'}${suffixes.length ? ` | ${suffixes.join(' | ')}` : ''}`
  console.log(chalk.cyan(line))
  return line
}

export function startDiagReporter(intervalMs = 120_000) {
  if (globalThis.__ikaiDiagTimer) return globalThis.__ikaiDiagTimer
  const timer = setInterval(() => {
    try {
      flushDiagSummary()
    } catch {}
  }, intervalMs)
  timer.unref?.()
  globalThis.__ikaiDiagTimer = timer
  return timer
}
