/**
 * ── Semáforo de descargas ───────────────────────────────────────────────────
 * Controla la concurrencia de descargas a nivel global y por bot,
 * aplica cooldowns por usuario y limita el tamaño de archivos en subbots.
 *
 * Cooldowns diferenciados por TIER:
 *   🌟 Bot Principal : sin cooldown, 5 descargas simultáneas
 *   ⭐ Sub-Bot Premium: cooldown reducido, 3 descargas simultáneas
 *   🆓 Sub-Bot Free  : cooldown más alto, 2 descargas simultáneas
 *
 * Plugins considerados "pesados": video2, mediafire, apk, anime, drive
 * Plugins normales de descarga:  descargas-, play, Spotify, ai-musica
 */

class DownloadLimitError extends Error {
  constructor(message) {
    super(message)
    this.name = 'DownloadLimitError'
  }
}

class DownloadSemaphore {
  // ── Límites de concurrencia ──────────────────────────────────────────────
  /** Máximo de descargas simultáneas entre TODOS los bots */
  static MAX_CONCURRENT_GLOBAL = 15
  /** Máximo por tier: principal, premium, free */
  static MAX_CONCURRENT_PER_TIER = { main: 10, premium: 6, free: 4 }
  /** Tamaño máximo de archivo para subbots free: 800 MB */
  static MAX_FILE_SIZE_FREE = 800 * 1024 * 1024
  /** Tamaño máximo de archivo para subbots premium: 1.8 GB */
  static MAX_FILE_SIZE_PREMIUM = 1800 * 1024 * 1024

  // ── Cooldowns por tier ────────────────────────────────────────────────────
  // Formato: { normal: ms, heavy: ms }
  static COOLDOWNS = {
    /** 🌟 Bot Principal: sin cooldown */
    main:    { normal: 0,    heavy: 0 },
    /** ⭐ Sub-Bot Premium: cooldown reducido */
    premium: { normal: 3000, heavy: 8000 },
    /** 🆓 Sub-Bot Free: cooldown estándar */
    free:    { normal: 10000, heavy: 30000 },
  }

  // ── Nombres de plugins para clasificación ────────────────────────────────
  /** Patrones que identifican un plugin como descarga pesada */
  static HEAVY_PATTERNS = ['video2', 'mediafire', 'apk', 'anime', 'drive']
  /** Patrones que identifican un plugin como descarga normal */
  static NORMAL_PATTERNS = ['descargas-', 'play', 'Spotify', 'ai-musica']

  /** Tiempo máximo que se retiene un registro de cooldown (5 min) */
  static COOLDOWN_TTL_MS = 5 * 60 * 1000

  constructor() {
    /** Descargas activas por bot: Map<botJid, number> */
    this._activePerBot = new Map()
    /** Total de descargas activas globalmente */
    this._activeGlobal = 0
    /** Último timestamp de descarga por usuario: Map<userJid, number> */
    this._userCooldowns = new Map()
    /** Indica si la última descarga del usuario fue pesada: Map<userJid, boolean> */
    this._userHeavyFlag = new Map()
    /** Tier de la última descarga del usuario: Map<userJid, string> */
    this._userTier = new Map()
    /** Timestamp de la última purga de registros vencidos */
    this._lastCleanup = Date.now()
  }

  /**
   * Purga registros de cooldown más antiguos que COOLDOWN_TTL_MS.
   * Se ejecuta como máximo una vez por minuto para no impactar rendimiento.
   */
  _cleanupStale() {
    const now = Date.now()
    if (now - this._lastCleanup < 60_000) return // max 1 vez/min
    this._lastCleanup = now
    const ttl = DownloadSemaphore.COOLDOWN_TTL_MS
    for (const [jid, ts] of this._userCooldowns) {
      if (now - ts > ttl) {
        this._userCooldowns.delete(jid)
        this._userHeavyFlag.delete(jid)
        this._userTier.delete(jid)
      }
    }
  }

  // ── Helpers ──────────────────────────────────────────────────────────────

  /**
   * Determina el tier de un bot ('main', 'premium' o 'free').
   * @param {boolean} isMainBot
   * @param {string}  botJid    – JID del bot
   * @returns {'main' | 'premium' | 'free'}
   */
  static resolveTier(isMainBot, botJid) {
    if (isMainBot) return 'main'
    // Buscar en la DB de premium subbots
    const premiumNums = Object.keys(global.db?.data?.premiumSubbots || {})
    const botPhone = (botJid || '').split('@')[0].split(':')[0].replace(/\D/g, '')
    const isPremium = premiumNums.some(
      (pn) => pn === botPhone || botPhone.endsWith(pn) || pn.endsWith(botPhone)
    )
    return isPremium ? 'premium' : 'free'
  }

  /**
   * Nombre legible del tier para mostrar al usuario.
   */
  static tierLabel(tier) {
    return tier === 'main' ? '🌟 Principal'
         : tier === 'premium' ? '⭐ Premium'
         : '🆓 Free'
  }

  /**
   * Determina si un nombre de plugin corresponde a una descarga pesada.
   * @param {string} pluginName
   * @returns {boolean}
   */
  static isHeavyPlugin(pluginName) {
    if (!pluginName) return false
    const lower = pluginName.toLowerCase()
    return DownloadSemaphore.HEAVY_PATTERNS.some(p => lower.includes(p.toLowerCase()))
  }

  /**
   * Determina si un nombre de plugin corresponde a una descarga (pesada o normal).
   * @param {string} pluginName
   * @returns {boolean}
   */
  static isDownloadPlugin(pluginName) {
    if (!pluginName) return false
    const lower = pluginName.toLowerCase()
    return (
      DownloadSemaphore.HEAVY_PATTERNS.some(p => lower.includes(p.toLowerCase())) ||
      DownloadSemaphore.NORMAL_PATTERNS.some(p => lower.includes(p.toLowerCase()))
    )
  }

  // ── Métodos principales ──────────────────────────────────────────────────

  /**
   * Intenta adquirir un slot de descarga.
   *
   * @param {string}  botJid    – JID del bot que procesa la descarga
   * @param {string}  userJid   – JID del usuario que solicitó la descarga
   * @param {boolean} isMainBot – true si es el bot principal
   * @param {boolean} isHeavy   – true si es una descarga pesada
   * @returns {Function} release – Función para liberar el slot al terminar
   * @throws {DownloadLimitError} Si el usuario está en cooldown o se alcanzó el límite
   */
  acquire(botJid, userJid, isMainBot = false, isHeavy = false) {
    this._cleanupStale()
    const tier = DownloadSemaphore.resolveTier(isMainBot, botJid)
    const tierCooldowns = DownloadSemaphore.COOLDOWNS[tier]

    // ── 1. Verificar cooldown del usuario ────────────────────────────────
    const lastDownload = this._userCooldowns.get(userJid)
    if (lastDownload && tier !== 'main') {
      // Usar el cooldown del tier ANTERIOR del usuario (lo que usó la vez pasada)
      const lastTier = this._userTier.get(userJid) || tier
      const wasHeavy = this._userHeavyFlag.get(userJid) ?? false
      const lastTierCooldowns = DownloadSemaphore.COOLDOWNS[lastTier]
      const cooldown = wasHeavy ? lastTierCooldowns.heavy : lastTierCooldowns.normal
      const elapsed = Date.now() - lastDownload

      if (elapsed < cooldown) {
        const waitSec = Math.ceil((cooldown - elapsed) / 1000)
        throw new DownloadLimitError(
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
          `⏳ *Descarga en cooldown* ⏳\n\n` +
          `> ⊹ Tier: *${DownloadSemaphore.tierLabel(tier)}*\n` +
          `> ⊹ Espera: *${waitSec} segundo${waitSec !== 1 ? 's' : ''}*\n` +
          `> ⊹ Tipo: ${wasHeavy ? 'Descarga pesada' : 'Descarga normal'}\n\n` +
          (tier === 'free'
            ? `> 💡 _Los Sub-Bots Premium tienen\n> cooldowns más bajos._\n\n`
            : '') +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
      }
    }

    // ── 2. Verificar límite global ───────────────────────────────────────
    if (this._activeGlobal >= DownloadSemaphore.MAX_CONCURRENT_GLOBAL) {
      throw new DownloadLimitError(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `🚫 *Límite global de descargas*\n\n` +
        `> ⊹ Activas: *${this._activeGlobal}/${DownloadSemaphore.MAX_CONCURRENT_GLOBAL}*\n` +
        `> ⊹ _Intenta en unos segundos._\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    // ── 3. Verificar límite por tier del bot ──────────────────────────────
    const maxPerBot = DownloadSemaphore.MAX_CONCURRENT_PER_TIER[tier]
    const currentPerBot = this._activePerBot.get(botJid) ?? 0

    if (currentPerBot >= maxPerBot) {
      throw new DownloadLimitError(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `🚫 *Bot ocupado descargando*\n\n` +
        `> ⊹ Tier: *${DownloadSemaphore.tierLabel(tier)}*\n` +
        `> ⊹ Activas: *${currentPerBot}/${maxPerBot}*\n` +
        `> ⊹ _Espera a que termine._\n\n` +
        (tier === 'free'
          ? `> 💡 _Premium permite hasta ${DownloadSemaphore.MAX_CONCURRENT_PER_TIER.premium} simultáneas._\n\n`
          : '') +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    // ── 4. Reservar slot ─────────────────────────────────────────────────
    this._activeGlobal++
    this._activePerBot.set(botJid, currentPerBot + 1)
    this._userCooldowns.set(userJid, Date.now())
    this._userHeavyFlag.set(userJid, isHeavy)
    this._userTier.set(userJid, tier)

    // Devolver función de liberación (idempotente)
    let released = false
    return () => {
      if (released) return
      released = true
      this.release(botJid)
    }
  }

  /**
   * Libera un slot de descarga para el bot indicado.
   * @param {string} botJid
   */
  release(botJid) {
    if (this._activeGlobal > 0) this._activeGlobal--
    const current = this._activePerBot.get(botJid) ?? 0
    if (current > 1) {
      this._activePerBot.set(botJid, current - 1)
    } else {
      this._activePerBot.delete(botJid)
    }
  }

  /**
   * Verifica que el tamaño del archivo no exceda el límite según el tier.
   * @param {number}  sizeBytes – Tamaño en bytes
   * @param {boolean} isMainBot – true si es el bot principal
   * @param {string}  botJid    – JID del bot
   * @throws {DownloadLimitError} Si supera el límite del tier
   */
  checkFileSizeByTier(sizeBytes, isMainBot = false, botJid = '') {
    if (isMainBot) return // Principal no tiene límite de tamaño

    const tier = DownloadSemaphore.resolveTier(isMainBot, botJid)
    const maxSize = tier === 'premium'
      ? DownloadSemaphore.MAX_FILE_SIZE_PREMIUM
      : DownloadSemaphore.MAX_FILE_SIZE_FREE

    if (sizeBytes > maxSize) {
      const maxMB = Math.round(maxSize / (1024 * 1024))
      const fileMB = (sizeBytes / (1024 * 1024)).toFixed(1)
      throw new DownloadLimitError(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `📦 *Archivo demasiado grande*\n\n` +
        `> ⊹ Tier: *${DownloadSemaphore.tierLabel(tier)}*\n` +
        `> ⊹ Tamaño: *${fileMB} MB* (máx: *${maxMB} MB*)\n\n` +
        (tier === 'free'
          ? `> 💡 _Premium permite hasta *${Math.round(DownloadSemaphore.MAX_FILE_SIZE_PREMIUM / (1024 * 1024))} MB*._\n\n`
          : `> 💡 _Usa el bot principal para archivos grandes._\n\n`) +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }
  }

  /**
   * Mantiene compatibilidad con código existente que llama checkSubbotSize.
   */
  checkSubbotSize(sizeBytes) {
    if (sizeBytes > DownloadSemaphore.MAX_FILE_SIZE_FREE) {
      const maxMB = Math.round(DownloadSemaphore.MAX_FILE_SIZE_FREE / (1024 * 1024))
      const fileMB = (sizeBytes / (1024 * 1024)).toFixed(1)
      throw new DownloadLimitError(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
        `📦 *Archivo demasiado grande*\n\n` +
        `> ⊹ Tamaño: *${fileMB} MB* (máx: *${maxMB} MB*)\n` +
        `> 💡 _Usa el bot principal para archivos grandes._\n\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }
  }

  /**
   * Devuelve estadísticas de descargas activas.
   * @returns {{ activeGlobal: number, perBot: Map<string, number> }}
   */
  getStats() {
    return {
      activeGlobal: this._activeGlobal,
      perBot: new Map(this._activePerBot)
    }
  }
}

// ── Exportar instancia singleton ───────────────────────────────────────────
const downloadSemaphore = new DownloadSemaphore()

export { DownloadSemaphore, DownloadLimitError }
export default downloadSemaphore

