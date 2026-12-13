// ══════════════════════════════════════════════════════════════
//  PORTAL WEB PARA VINCULAR SUB-BOTS (Código de 8 dígitos)
//  Comparte el servidor Express HTTP/JSON con OrbitX SERVER_PORT
//  y sobrevive recargas en caliente vía globalThis.
// ══════════════════════════════════════════════════════════════

import express from 'express'
import { randomUUID } from 'crypto'
import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const PORTAL_HTML_PATH = path.join(__dirname, 'web-subbot-portal.html')
const ASSETS_DIR = path.join(__dirname, 'assets')

const WEB_PAIR_COOLDOWN_MS = 90_000
const IP_WINDOW_MS = 15 * 60_000
const MAX_REQUESTS_PER_IP_WINDOW = 4
const MAX_CONCURRENT_WEB_PAIRINGS = 5
const SESSION_TTL_MS = 12 * 60_000
const CLEANUP_INTERVAL_MS = 60_000

function getSingletonState() {
  if (!globalThis.__ikaiWebSubbotState) {
    globalThis.__ikaiWebSubbotState = {
      server: null,
      app: null,
      port: null,
      deps: {},
      pairSessions: new Map(),
      ipBuckets: new Map(),
      phoneCooldowns: new Map(),
      cleanupTimer: null,
      htmlCache: { mtimeMs: 0, template: '' },
      renderPortalHtml: null
    }
  }
  return globalThis.__ikaiWebSubbotState
}

function getClientIp(req) {
  const cfIp = req.headers['cf-connecting-ip']
  const xff = req.headers['x-forwarded-for']
  const raw =
    (typeof cfIp === 'string' && cfIp.trim()) ||
    (typeof xff === 'string' && xff.split(',')[0]?.trim()) ||
    req.ip ||
    req.socket?.remoteAddress ||
    'unknown'
  return String(raw).replace(/^::ffff:/i, '')
}

function pruneExpiredState(state, now = Date.now()) {
  for (const [id, session] of state.pairSessions.entries()) {
    if (now - session.updatedAt > SESSION_TTL_MS) {
      state.pairSessions.delete(id)
    }
  }
  for (const [ip, bucket] of state.ipBuckets.entries()) {
    const recent = bucket.timestamps.filter((t) => now - t < IP_WINDOW_MS)
    if (!recent.length && now - bucket.lastAttemptAt > IP_WINDOW_MS) {
      state.ipBuckets.delete(ip)
    } else {
      bucket.timestamps = recent
    }
  }
  for (const [phone, ts] of state.phoneCooldowns.entries()) {
    if (now - ts > WEB_PAIR_COOLDOWN_MS) {
      state.phoneCooldowns.delete(phone)
    }
  }
}

function countPendingWebPairings(state) {
  let count = 0
  for (const s of state.pairSessions.values()) {
    if (s.status === 'starting' || s.status === 'code_ready' || s.status === 'qr_ready') count++
  }
  return count
}

function checkIpRateLimit(state, ip, now = Date.now()) {
  const bucket = state.ipBuckets.get(ip)
  if (!bucket) return { allowed: true }

  const sinceLast = now - bucket.lastAttemptAt
  if (sinceLast < WEB_PAIR_COOLDOWN_MS) {
    return {
      allowed: false,
      retryAfterSec: Math.ceil((WEB_PAIR_COOLDOWN_MS - sinceLast) / 1000),
      reason: 'cooldown'
    }
  }

  const recent = bucket.timestamps.filter((t) => now - t < IP_WINDOW_MS)
  bucket.timestamps = recent
  if (recent.length >= MAX_REQUESTS_PER_IP_WINDOW) {
    const oldest = recent[0]
    return {
      allowed: false,
      retryAfterSec: Math.ceil((IP_WINDOW_MS - (now - oldest)) / 1000),
      reason: 'window'
    }
  }

  return { allowed: true }
}

function recordIpAttempt(state, ip, now = Date.now()) {
  let bucket = state.ipBuckets.get(ip)
  if (!bucket) {
    bucket = { timestamps: [], lastAttemptAt: 0 }
    state.ipBuckets.set(ip, bucket)
  }
  bucket.timestamps = bucket.timestamps.filter((t) => now - t < IP_WINDOW_MS)
  bucket.timestamps.push(now)
  bucket.lastAttemptAt = now
}

function escapeHtml(text) {
  return String(text || '').replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;'
  }[ch]))
}

function loadPortalTemplate(state) {
  try {
    const stat = fs.statSync(PORTAL_HTML_PATH)
    if (!state.htmlCache || state.htmlCache.mtimeMs !== stat.mtimeMs || !state.htmlCache.template) {
      state.htmlCache = {
        mtimeMs: stat.mtimeMs,
        template: fs.readFileSync(PORTAL_HTML_PATH, 'utf8')
      }
    }
    return state.htmlCache.template
  } catch (err) {
    console.error('[WebSubbot] No se pudo leer web-subbot-portal.html:', err?.message || err)
    return '<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>{{BOT_TITLE}}</title></head><body><h1>{{BOT_TITLE}}</h1><p>Generar código de 8 dígitos</p></body></html>'
  }
}

function renderPortalHtml(botTitle, state = getSingletonState()) {
  const safeTitle = escapeHtml(botTitle || 'IKAI BOT MD')
  return loadPortalTemplate(state).replaceAll('{{BOT_TITLE}}', safeTitle)
}

function createWebApp(state) {
  const app = express()
  app.set('trust proxy', 1)
  app.disable('x-powered-by')
  app.use(express.json({ limit: '16kb' }))

  app.use((req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff')
    res.setHeader('X-Frame-Options', 'DENY')
    res.setHeader('Referrer-Policy', 'no-referrer')
    if (req.path.startsWith('/api/')) {
      res.setHeader('Cache-Control', 'no-store')
    }
    next()
  })

  app.get('/', (req, res) => {
    const renderer = typeof state.renderPortalHtml === 'function' ? state.renderPortalHtml : renderPortalHtml
    res.type('html').send(renderer(global.botname || 'IKAI BOT MD', state))
  })

  const iconRoutes = [
    ['/favicon.ico', 'favicon.ico', 'image/x-icon'],
    ['/favicon.png', 'favicon-64.png', 'image/png'],
    ['/favicon-32x32.png', 'favicon-32.png', 'image/png'],
    ['/apple-touch-icon.png', 'apple-touch-icon.png', 'image/png']
  ]
  for (const [routePath, fileName, mimeType] of iconRoutes) {
    app.get(routePath, (req, res) => {
      const fullPath = path.join(ASSETS_DIR, fileName)
      if (!fs.existsSync(fullPath)) {
        return res.status(404).end()
      }
      res.setHeader('Cache-Control', 'public, max-age=86400')
      return res.type(mimeType).sendFile(fullPath)
    })
  }

  app.get('/api/status', (req, res) => {
    pruneExpiredState(state)
    const { getSubbotSlotSummary, getParentConn } = state.deps
    const parent = typeof getParentConn === 'function' ? getParentConn() : global.conn
    const slots = typeof getSubbotSlotSummary === 'function'
      ? getSubbotSlotSummary()
      : { activeFreeSubs: 0, activePremiumSubs: 0, maxFreeSlots: global.subbotFreeSlots || 45, totalActive: 0, remainingFreeSlots: global.subbotFreeSlots || 45 }

    res.json({
      ok: true,
      botName: global.botname || 'IKAI BOT MD',
      botReady: Boolean(parent?.user?.id),
      slots,
      pendingWebCount: countPendingWebPairings(state),
      uptimeMs: Math.round(process.uptime() * 1000)
    })
  })

  app.post('/api/pair', async (req, res) => {
    const now = Date.now()
    pruneExpiredState(state, now)

    const { startWebSubbotPairing } = state.deps
    if (typeof startWebSubbotPairing !== 'function') {
      return res.status(503).json({
        ok: false,
        error: 'El módulo de Sub-Bots aún se está inicializando. Intenta en unos segundos.'
      })
    }

    const ip = getClientIp(req)
    const ipCheck = checkIpRateLimit(state, ip, now)
    if (!ipCheck.allowed) {
      return res.status(429).json({
        ok: false,
        error: `Demasiados intentos desde tu conexión. Espera ${ipCheck.retryAfterSec}s antes de reintentar.`
      })
    }

    if (countPendingWebPairings(state) >= MAX_CONCURRENT_WEB_PAIRINGS) {
      return res.status(429).json({
        ok: false,
        error: 'Hay varias vinculaciones en curso ahora mismo. Espera un momento e inténtalo de nuevo.'
      })
    }

    const rawPhone = String(req.body?.phone || '').trim()
    const rawMethod = String(req.body?.method || 'code').trim().toLowerCase()
    const method = rawMethod === 'qr' ? 'qr' : 'code'
    const cleanDigits = rawPhone.replace(/\D/g, '')
    const lastPhoneAttempt = cleanDigits ? state.phoneCooldowns.get(cleanDigits) : 0
    if (lastPhoneAttempt && now - lastPhoneAttempt < WEB_PAIR_COOLDOWN_MS) {
      const waitSec = Math.ceil((WEB_PAIR_COOLDOWN_MS - (now - lastPhoneAttempt)) / 1000)
      return res.status(429).json({
        ok: false,
        error: `Ese número ya solicitó un código recientemente. Espera ${waitSec}s.`
      })
    }

    const prevLastAttempt = state.ipBuckets.get(ip)?.lastAttemptAt || 0
    recordIpAttempt(state, ip, now)
    if (cleanDigits) state.phoneCooldowns.set(cleanDigits, now)

    const sessionId = randomUUID()
    const sessionRecord = {
      id: sessionId,
      phone: cleanDigits,
      method,
      status: 'starting',
      code: null,
      copyCode: null,
      qrDataUrl: null,
      qrAttempt: 0,
      qrMax: 3,
      error: null,
      createdAt: now,
      updatedAt: now
    }
    state.pairSessions.set(sessionId, sessionRecord)

    const result = await startWebSubbotPairing({
      rawPhone,
      method,
      webCallbacks: {
        onCode: ({ code, copyCode, phone }) => {
          if (sessionRecord.status === 'connected') return
          sessionRecord.phone = phone || sessionRecord.phone
          sessionRecord.code = code
          sessionRecord.copyCode = copyCode
          sessionRecord.status = 'code_ready'
          sessionRecord.updatedAt = Date.now()
        },
        onQR: ({ qrDataUrl, phone, attempt, maxAttempts }) => {
          if (sessionRecord.status === 'connected') return
          sessionRecord.phone = phone || sessionRecord.phone
          sessionRecord.qrDataUrl = qrDataUrl || null
          sessionRecord.qrAttempt = attempt || 1
          sessionRecord.qrMax = maxAttempts || 3
          sessionRecord.status = 'qr_ready'
          sessionRecord.updatedAt = Date.now()
        },
        onConnected: ({ phone }) => {
          sessionRecord.phone = phone || sessionRecord.phone
          sessionRecord.status = 'connected'
          sessionRecord.updatedAt = Date.now()
        },
        onError: (message) => {
          if (sessionRecord.status === 'connected') return
          sessionRecord.error = String(message || 'No se pudo completar la vinculación.')
          sessionRecord.status = 'error'
          sessionRecord.updatedAt = Date.now()
        }
      }
    })

    if (!result?.ok) {
      state.pairSessions.delete(sessionId)
      if (result?.statusCode === 400) {
        if (cleanDigits) state.phoneCooldowns.delete(cleanDigits)
        const bucket = state.ipBuckets.get(ip)
        if (bucket) bucket.lastAttemptAt = prevLastAttempt
      }
      return res.status(result?.statusCode || 400).json({
        ok: false,
        error: result?.error || 'No se pudo iniciar la vinculación.'
      })
    }

    sessionRecord.phone = result.phone
    sessionRecord.method = result.method || method
    sessionRecord.updatedAt = Date.now()
    if (result.phone && result.phone !== cleanDigits) {
      state.phoneCooldowns.set(result.phone, now)
    }

    return res.status(202).json({
      ok: true,
      id: sessionId,
      phone: sessionRecord.phone,
      method: sessionRecord.method,
      status: sessionRecord.status
    })
  })

  app.get('/api/pair/:id', (req, res) => {
    pruneExpiredState(state)
    const session = state.pairSessions.get(String(req.params.id || ''))
    if (!session) {
      return res.status(404).json({
        ok: false,
        error: 'Sesión de vinculación no encontrada o expirada.'
      })
    }
    return res.json({
      ok: true,
      id: session.id,
      phone: session.phone,
      method: session.method || 'code',
      status: session.status,
      code: session.code,
      copyCode: session.copyCode,
      qrDataUrl: session.qrDataUrl || null,
      qrAttempt: session.qrAttempt || 0,
      qrMax: session.qrMax || 3,
      error: session.error
    })
  })

  app.use((err, req, res, _next) => {
    if (err?.type === 'entity.parse.failed') {
      return res.status(400).json({ ok: false, error: 'JSON inválido en la solicitud.' })
    }
    console.error('[WebSubbot] Error HTTP:', err?.message || err)
    return res.status(500).json({ ok: false, error: 'Error interno del servidor.' })
  })

  return app
}

/**
 * Inicia (una sola vez) o actualiza las dependencias del servidor web de Sub-Bots.
 */
export function ensureWebSubbotServer(deps = {}, { port, host = '0.0.0.0' } = {}) {
  const state = getSingletonState()
  state.renderPortalHtml = renderPortalHtml
  if (deps && typeof deps === 'object') {
    state.deps = { ...state.deps, ...deps }
  }

  if (state.server) {
    return {
      server: state.server,
      app: state.app,
      port: state.port
    }
  }

  const resolvedPort = Number(
    port ?? process.env.SERVER_PORT ?? process.env.PORT ?? 3000
  )
  const app = createWebApp(state)
  const server = app.listen(resolvedPort, host, () => {
    const addr = server.address()
    state.port = typeof addr === 'object' && addr ? addr.port : resolvedPort
    console.log(`[WebSubbot] 🌐 Panel web de Sub-Bots escuchando en http://${host}:${state.port}`)
  })

  server.on('error', (err) => {
    console.error(`[WebSubbot] ❌ Error escuchando en puerto ${resolvedPort}:`, err?.message || err)
  })

  if (!state.cleanupTimer) {
    state.cleanupTimer = setInterval(() => pruneExpiredState(state), CLEANUP_INTERVAL_MS)
    state.cleanupTimer.unref?.()
  }

  state.app = app
  state.server = server
  return { server, app, port: state.port ?? resolvedPort }
}
