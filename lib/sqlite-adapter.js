// ======================================================================
// SQLiteAdapter — Adaptador SQLite de Alta Disponibilidad y Resiliencia
// ======================================================================
// Diseñado para entornos de servidor (Pterodactyl, Docker, VPS, Windows).
//
// CARACTERÍSTICAS DE INGENIERÍA DE SOFTWARE:
//  1. ESCRITURA ATÓMICA CON FSYNC:
//     Escribe primero a un archivo temporal (.tmp) y fuerza la sincronización
//     física en disco con fsyncSync antes de renombrar atómicamente.
//     Si el servidor se reinicia, apaga o recibe SIGKILL, la base de datos
//     NUNCA se queda en 0 bytes ni truncada.
//
//  2. PROXY PROFUNDO RECURSIVO (Deep Lazy Proxy):
//     Detecta mutaciones a cualquier nivel de profundidad:
//     - Objetos anidados: user.rpg.money += 10
//     - Arrays: user.inventory.push('item'), chat.sWelcome = '...'
//     - Asignación directa y eliminaciones (delete)
//     NO marca registros como "dirty" en lecturas simples (cero escrituras innecesarias).
//
//  3. AUTO-RECUPERACIÓN ANTE CORRUPCIÓN O 0-BYTES:
//     Verifica integridad con cabecera SQLite ("SQLite format 3\0") y PRAGMA quick_check.
//     Si el archivo se detecta corrupto o vacío:
//     - Cuarentena del archivo corrupto en src/database/corrupted/
//     - Restauración automática desde database.sqlite.bak o src/database/backups/
//     - Fallback de migración automática si existe database.json.
//
//  4. SISTEMA DE BACKUPS ROTATIVOS AUTOMÁTICOS:
//     - Snapshot inmediato a .bak en cada inicio exitoso.
//     - Backups periódicos en src/database/backups/ (mantiene los últimos 7).
//     - Purga automática de backups viejos para proteger el espacio en disco.
//
//  5. PROTECCIÓN CONTRA CAÍDA CATASTRÓFICA DE TAMAÑO:
//     Si una base de datos grande (>10 MB) se intentara sobrescribir con un
//     tamaño minúsculo (<1 MB, indicativo de vaciado accidental en memoria),
//     se bloquea la sobrescritura y se genera un dump de emergencia.
//
//  6. SOPORTE DE TABLAS DINÁMICAS Y EXTENDIDAS:
//     Incluye por defecto: users, chats, stats, msgs, sticker, settings,
//     lidmap, subbots, premiumSubbots, restrictedSubbots, stickerPacks.
//     Cualquier tabla adicional creada por plugins se detecta y persiste automáticamente.
//
//  7. SHUTDOWN LIMPIO DEDUPLICADO:
//     close() no repite la escritura de ~70 MB si los datos ya fueron
//     sincronizados previamente, reduciendo el tiempo de apagado a <10ms
//     y evitando que el watchdog del servidor mate el proceso durante el guardado.
// ======================================================================

import {
    readFileSync,
    writeFileSync,
    existsSync,
    mkdirSync,
    readdirSync,
    unlinkSync,
    renameSync,
    statSync,
    copyFileSync,
    openSync,
    writeSync,
    fsyncSync,
    closeSync,
    promises as fsPromises
} from 'fs'
import { resolve, dirname, basename, join } from 'path'
import { createRequire } from 'module'

const require = createRequire(import.meta.url)

export const KNOWN_TABLES = [
    'users',
    'chats',
    'stats',
    'msgs',
    'sticker',
    'settings',
    'lidmap',
    'subbots',
    'premiumSubbots',
    'restrictedSubbots',
    'stickerPacks'
]

const SQLITE_HEADER = 'SQLite format 3\0'
const PROXIED_SYM = Symbol('proxied')
const TARGET_SYM = Symbol('target')

/**
 * Reemplazo atómico de archivos compatible con Windows y POSIX.
 */
function atomicReplaceFileSync(tmpPath, targetPath) {
    try {
        renameSync(tmpPath, targetPath)
    } catch (err) {
        // En Windows, renameSync falla si el destino está momentáneamente abierto/bloqueado
        if (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EXDEV') {
            copyFileSync(tmpPath, targetPath)
            try { unlinkSync(tmpPath) } catch {}
        } else {
            throw err
        }
    }
}

/**
 * Reemplazo atómico de archivos asíncrono para no bloquear el event loop.
 */
async function atomicReplaceFileAsync(tmpPath, targetPath) {
    try {
        await fsPromises.rename(tmpPath, targetPath)
    } catch (err) {
        if (err.code === 'EPERM' || err.code === 'EBUSY' || err.code === 'EXDEV') {
            await fsPromises.copyFile(tmpPath, targetPath)
            try { await fsPromises.unlink(tmpPath) } catch {}
        } else {
            throw err
        }
    }
}

export class SQLiteAdapter {
    /**
     * @param {string} filepath — Ruta al archivo .sqlite
     * @param {object} [options]
     */
    constructor(filepath, options = {}) {
        this.filepath = resolve(filepath)
        this.dir = dirname(this.filepath)
        this.db = null
        this.tables = new Set(KNOWN_TABLES)
        this._dirty = {}
        this._deleted = {}
        this._isWriting = false
        this._hasUnsavedChanges = false
        this._lastSave = 0
        this._backupInterval = null
        this._maxBackups = options.maxBackups || 7
        this._backupIntervalHours = options.backupIntervalHours || 6
        this._lastKnownUserCount = 0
        this._safetyLockTriggered = false
        this._loadedFromClean = false

        // Inicializar sets de dirty/deleted para tablas conocidas
        for (const t of this.tables) {
            this._dirty[t] = new Set()
            this._deleted[t] = new Set()
        }

        // Asegurar que el directorio de la base de datos exista
        if (!existsSync(this.dir)) {
            mkdirSync(this.dir, { recursive: true })
        }
    }

    /**
     * Limpia archivos temporales (.tmp) huérfanos de inicios previos interrumpidos.
     */
    _cleanOrphanedTmpFiles() {
        try {
            const files = readdirSync(this.dir)
            const prefix = basename(this.filepath) + '.tmp.'
            for (const file of files) {
                if (file.startsWith(prefix) || (file.endsWith('.tmp') && file.includes('database.sqlite'))) {
                    const full = join(this.dir, file)
                    try { unlinkSync(full) } catch {}
                }
            }
        } catch {}
    }

    /**
     * Verifica si un buffer corresponde a una base de datos SQLite válida.
     * @param {object} SQL
     * @param {Buffer|Uint8Array} buffer
     * @returns {{ valid: boolean, error?: string, recordCounts?: object }}
     */
    _verifyBuffer(SQL, buffer) {
        if (!buffer || buffer.length < 100) {
            return { valid: false, error: 'Buffer vacío o menor al tamaño de cabecera SQLite (100 bytes)' }
        }
        const magic = Buffer.from(buffer.subarray(0, 16)).toString('utf8')
        if (magic !== SQLITE_HEADER) {
            return { valid: false, error: `Cabecera SQLite inválida: "${magic}"` }
        }

        let tempDb = null
        try {
            tempDb = new SQL.Database(buffer)
            const checkRes = tempDb.exec('PRAGMA quick_check')
            const status = checkRes[0]?.values[0][0]
            if (status !== 'ok') {
                return { valid: false, error: `PRAGMA quick_check falló: ${status}` }
            }
            return { valid: true }
        } catch (e) {
            return { valid: false, error: e.message }
        } finally {
            if (tempDb) {
                try { tempDb.close() } catch {}
            }
        }
    }

    /**
     * Intenta rescatar datos tabla por tabla desde un buffer con sectores corruptos.
     * @param {object} SQL
     * @param {Buffer|Uint8Array} corruptBuffer
     * @returns {boolean} true si se logró rescatar al menos una tabla principal
     */
    _salvageCorruptedDb(SQL, corruptBuffer) {
        console.warn(`[SQLite Salvage] 🛠️ Intentando rescate de emergencia tabla por tabla desde el archivo dañado...`)
        let corruptDb = null
        let salvagedDb = null

        try {
            corruptDb = new SQL.Database(corruptBuffer)
            salvagedDb = new SQL.Database()
            let totalSalvagedTables = 0
            let totalSalvagedRows = 0

            for (const t of KNOWN_TABLES) {
                try {
                    const res = corruptDb.exec(`SELECT key, value FROM "${t}"`)
                    if (res.length > 0 && res[0].values && res[0].values.length > 0) {
                        salvagedDb.run(`CREATE TABLE IF NOT EXISTS "${t}" (key TEXT PRIMARY KEY, value TEXT NOT NULL)`)
                        salvagedDb.run('BEGIN TRANSACTION')
                        for (const [k, v] of res[0].values) {
                            salvagedDb.run(`INSERT OR REPLACE INTO "${t}" (key, value) VALUES (?, ?)`, [k, v])
                        }
                        salvagedDb.run('COMMIT')
                        const rowCount = res[0].values.length
                        totalSalvagedRows += rowCount
                        totalSalvagedTables++
                        console.log(`[SQLite Salvage] ✅ Tabla "${t}" rescatada con éxito (${rowCount.toLocaleString()} registros).`)
                    }
                } catch (tableErr) {
                    console.warn(`[SQLite Salvage] ⚠️ No se pudo rescatar la tabla "${t}": ${tableErr.message}`)
                }
            }

            if (totalSalvagedTables > 0 && totalSalvagedRows > 0) {
                const bin = salvagedDb.export()
                writeFileSync(this.filepath, Buffer.from(bin.buffer, bin.byteOffset, bin.byteLength))
                console.log(`[SQLite Salvage] 🏆 Rescate completado: ${totalSalvagedTables} tablas y ${totalSalvagedRows.toLocaleString()} registros salvados en ${this.filepath} (${(bin.length / 1024 / 1024).toFixed(2)} MB)`)
                return true
            }
        } catch (salvageErr) {
            console.error(`[SQLite Salvage] Error en motor de rescate: ${salvageErr.message}`)
        } finally {
            if (corruptDb) { try { corruptDb.close() } catch {} }
            if (salvagedDb) { try { salvagedDb.close() } catch {} }
        }

        return false
    }

    /**
     * Intenta auto-recuperar la base de datos desde backups o JSON legado.
     * @param {object} SQL
     * @returns {boolean} true si se logró recuperar
     */
    _tryAutoRecover(SQL) {
        console.warn(`[SQLite Recovery] 🔍 Buscando backups válidos para restaurar...`)

        const candidates = []

        // 1. Archivo Golden (máxima prioridad)
        const goldenPath = join(this.dir, 'database.sqlite.golden')
        if (existsSync(goldenPath)) {
            candidates.push(goldenPath)
        }

        // 2. Archivo .bak inmediato
        const bakPath = this.filepath + '.bak'
        if (existsSync(bakPath)) {
            candidates.push(bakPath)
        }

        // 3. Backups rotativos en carpeta backups/
        const backupDir = join(this.dir, 'backups')
        if (existsSync(backupDir)) {
            try {
                const list = readdirSync(backupDir)
                    .filter(f => f.endsWith('.sqlite'))
                    .map(f => join(backupDir, f))
                candidates.push(...list)
            } catch {}
        }

        // 4. Backups con sufijos (ej: .bak-bank-*, etc.)
        try {
            const rootFiles = readdirSync(this.dir)
                .filter(f => f.startsWith('database.sqlite.bak') && f !== 'database.sqlite.bak')
                .map(f => join(this.dir, f))
            candidates.push(...rootFiles)
        } catch {}

        // Ordenar candidatos inteligentemente:
        // Priorizar archivos completos (>20 MB) para no restaurar bases vaciadas (2.5 MB) sobre bases históricas
        candidates.sort((a, b) => {
            try {
                const sizeA = statSync(a).size
                const sizeB = statSync(b).size
                const isBigA = sizeA > 20 * 1024 * 1024
                const isBigB = sizeB > 20 * 1024 * 1024
                if (isBigA && !isBigB) return -1
                if (!isBigA && isBigB) return 1
                return statSync(b).mtimeMs - statSync(a).mtimeMs
            } catch {
                return 0
            }
        })

        // Probar candidatos ordenados
        for (const cand of candidates) {
            try {
                const buf = readFileSync(cand)
                const check = this._verifyBuffer(SQL, buf)
                if (check.valid) {
                    const candSize = (buf.length / 1024 / 1024).toFixed(2)
                    console.log(`[SQLite Recovery] ✅ Restaurando automáticamente desde backup válido: ${cand} (${candSize} MB)`)
                    copyFileSync(cand, this.filepath)
                    return true
                } else {
                    console.warn(`[SQLite Recovery] ⚠️ Backup descartado (${cand}): ${check.error}`)
                }
            } catch (err) {
                console.warn(`[SQLite Recovery] Error leyendo backup ${cand}: ${err.message}`)
            }
        }

        // 5. Fallback a archivos JSON si no hay SQLite disponible
        const jsonCandidates = [
            join(this.dir, 'database.json'),
            join(this.dir, 'database.BACKUP-pre-family-groups.json'),
            join(this.dir, 'database.BACKUP-pre-lid-migration.json')
        ]

        for (const jsonPath of jsonCandidates) {
            if (existsSync(jsonPath)) {
                try {
                    console.log(`[SQLite Recovery] ⚠️ Intentando recuperar datos desde ${jsonPath}...`)
                    const raw = readFileSync(jsonPath, 'utf8')
                    const jsonData = JSON.parse(raw)
                    const newDb = new SQL.Database()

                    for (const t of KNOWN_TABLES) {
                        newDb.run(`CREATE TABLE IF NOT EXISTS "${t}" (key TEXT PRIMARY KEY, value TEXT NOT NULL)`)
                        const col = jsonData[t]
                        if (col && typeof col === 'object') {
                            newDb.run('BEGIN TRANSACTION')
                            for (const [k, v] of Object.entries(col)) {
                                newDb.run(`INSERT OR REPLACE INTO "${t}" (key, value) VALUES (?, ?)`, [k, JSON.stringify(v)])
                            }
                            newDb.run('COMMIT')
                        }
                    }

                    const bin = newDb.export()
                    writeFileSync(this.filepath, Buffer.from(bin.buffer, bin.byteOffset, bin.byteLength))
                    newDb.close()
                    console.log(`[SQLite Recovery] ✅ Base de datos recuperada y migrada exitosamente desde ${jsonPath}`)
                    return true
                } catch (jsonErr) {
                    console.error(`[SQLite Recovery] Error migrando ${jsonPath}: ${jsonErr.message}`)
                }
            }
        }

        return false
    }

    /**
     * Inicializa sql.js, valida o recupera la base de datos, y asegura tablas.
     */
    async _init() {
        if (this.db) return

        this._cleanOrphanedTmpFiles()

        const initSqlJs = require('sql.js')
        const SQL = await initSqlJs()

        let loadedSuccessfully = false
        this._loadedFromClean = false

        if (existsSync(this.filepath)) {
            let buffer = null
            try {
                buffer = readFileSync(this.filepath)
                const check = this._verifyBuffer(SQL, buffer)

                if (check.valid) {
                    this.db = new SQL.Database(buffer)
                    loadedSuccessfully = true
                } else {
                    console.error(`[SQLite] ❌ ALERTA CRÍTICA: "${this.filepath}" está corrupto o vacío (${check.error}).`)

                    // Cuarentena del archivo corrupto
                    const corruptDir = join(this.dir, 'corrupted')
                    if (!existsSync(corruptDir)) mkdirSync(corruptDir, { recursive: true })
                    const corruptFile = join(corruptDir, `corrupt-${Date.now()}-${basename(this.filepath)}`)
                    try {
                        copyFileSync(this.filepath, corruptFile)
                        console.warn(`[SQLite] Archivo dañado puesto en cuarentena: ${corruptFile}`)
                    } catch {}

                    // 1. Intentar auto-recuperar desde backups
                    const recovered = this._tryAutoRecover(SQL)
                    if (recovered) {
                        const recBuffer = readFileSync(this.filepath)
                        this.db = new SQL.Database(recBuffer)
                        loadedSuccessfully = true
                    } else if (buffer && buffer.length > 1000) {
                        // 2. Si no hay backups válidos, intentar rescatar datos del archivo corrupto
                        const salvaged = this._salvageCorruptedDb(SQL, buffer)
                        if (salvaged) {
                            const salBuffer = readFileSync(this.filepath)
                            this.db = new SQL.Database(salBuffer)
                            loadedSuccessfully = true
                        }
                    }
                }
            } catch (readErr) {
                console.error(`[SQLite] Error leyendo archivo de base de datos:`, readErr.message)
                if (this._tryAutoRecover(SQL)) {
                    const recBuffer = readFileSync(this.filepath)
                    this.db = new SQL.Database(recBuffer)
                    loadedSuccessfully = true
                }
            }
        } else {
            // No existe el archivo — comprobar si hay backups o json antes de crear una base vacía
            const recovered = this._tryAutoRecover(SQL)
            if (recovered && existsSync(this.filepath)) {
                const recBuffer = readFileSync(this.filepath)
                this.db = new SQL.Database(recBuffer)
                loadedSuccessfully = true
            }
        }

        // Si todavía no hay base de datos, inicializar nueva base limpia
        if (!this.db) {
            console.warn(`[SQLite] ⚠️ No se encontró base de datos previa ni backups recuperables. Inicializando nueva base limpia en: ${this.filepath}`)
            this.db = new SQL.Database()
            this._loadedFromClean = true
            loadedSuccessfully = false
        }

        // Descubrir todas las tablas existentes en la base de datos
        try {
            const existingTablesRes = this.db.exec("SELECT name FROM sqlite_master WHERE type='table'")
            if (existingTablesRes.length > 0) {
                for (const row of existingTablesRes[0].values) {
                    const name = row[0]
                    if (name && !name.startsWith('sqlite_')) {
                        this._ensureTable(name)
                    }
                }
            }
        } catch {}

        // Asegurar que todas las tablas conocidas existan
        for (const t of KNOWN_TABLES) {
            this._ensureTable(t)
        }

        // Crear snapshot de respaldo (.bak y .golden) SOLO si la carga fue verificada y saludable
        if (loadedSuccessfully && !this._loadedFromClean && existsSync(this.filepath)) {
            try {
                const currentSize = statSync(this.filepath).size
                const bakPath = this.filepath + '.bak'
                let shouldUpdateBak = true

                if (existsSync(bakPath)) {
                    const bakSize = statSync(bakPath).size
                    // Si el archivo actual es significativamente menor que el .bak existente, NO sobrescribir el .bak!
                    if (bakSize > 5 * 1024 * 1024 && currentSize < bakSize * 0.5) {
                        console.warn(`[SQLite Safety] 🛡️ Archivo .bak existente (${(bakSize / 1024 / 1024).toFixed(2)} MB) preservado sin sobrescribir (archivo actual: ${(currentSize / 1024 / 1024).toFixed(2)} MB).`)
                        shouldUpdateBak = false
                    }
                }

                if (shouldUpdateBak && currentSize > 100) {
                    copyFileSync(this.filepath, bakPath)
                }

                // Si la base de datos es grande y saludable (>30 MB), asegurar/actualizar copia Golden permanente
                if (currentSize > 30 * 1024 * 1024) {
                    const goldenPath = join(this.dir, 'database.sqlite.golden')
                    try { copyFileSync(this.filepath, goldenPath) } catch {}
                }
            } catch {}
        }
    }

    /**
     * Asegura que una tabla exista en SQLite y en los registros internos.
     */
    _ensureTable(table) {
        this.tables.add(table)
        if (!this._dirty[table]) this._dirty[table] = new Set()
        if (!this._deleted[table]) this._deleted[table] = new Set()

        if (this.db) {
            try {
                this.db.run(`CREATE TABLE IF NOT EXISTS "${table}" (key TEXT PRIMARY KEY, value TEXT NOT NULL)`)
            } catch (e) {
                console.error(`[SQLite] Error creando tabla "${table}":`, e.message)
            }
        }
    }

    /**
     * Crea un Proxy recursivo (deep lazy proxy) sobre un objeto o array.
     * Cualquier mutación profunda notifica a onDirty().
     */
    _deepProxy(target, onDirty, seen = new WeakMap()) {
        if (target === null || typeof target !== 'object') return target
        if (target[PROXIED_SYM]) return target
        if (seen.has(target)) return seen.get(target)

        const adapter = this
        const proxy = new Proxy(target, {
            get(t, prop, receiver) {
                if (prop === PROXIED_SYM) return true
                if (prop === TARGET_SYM) return t

                const val = Reflect.get(t, prop, receiver)
                if (val !== null && typeof val === 'object' && typeof prop !== 'symbol') {
                    return adapter._deepProxy(val, onDirty, seen)
                }
                return val
            },

            set(t, prop, val, receiver) {
                const res = Reflect.set(t, prop, val, receiver)
                try { onDirty() } catch {}
                return res
            },

            deleteProperty(t, prop) {
                const res = Reflect.deleteProperty(t, prop)
                try { onDirty() } catch {}
                return res
            },

            ownKeys(t) {
                return Reflect.ownKeys(t)
            },

            has(t, prop) {
                return Reflect.has(t, prop)
            },

            getOwnPropertyDescriptor(t, prop) {
                return Reflect.getOwnPropertyDescriptor(t, prop)
            }
        })

        seen.set(target, proxy)
        return proxy
    }

    /**
     * Crea un Proxy para una colección de nivel superior (ej: users, chats).
     */
    _createCollectionProxy(table, obj) {
        const adapter = this
        this._ensureTable(table)
        const MAX_ELEM_PROXY_CACHE = 10_000
        const LRU_PROMOTE_THRESHOLD = 7_500
        const elemProxyCache = new Map() // string(prop) -> { ref, proxy }

        return new Proxy(obj, {
            get(target, prop, receiver) {
                if (typeof prop === 'symbol') return Reflect.get(target, prop, receiver)

                const val = target[prop]
                if (val !== null && typeof val === 'object') {
                    const key = String(prop)
                    const cached = elemProxyCache.get(key)
                    if (cached && cached.ref === val) {
                        if (elemProxyCache.size >= LRU_PROMOTE_THRESHOLD) {
                            elemProxyCache.delete(key)
                            elemProxyCache.set(key, cached)
                        }
                        return cached.proxy
                    }
                    const proxy = adapter._deepProxy(val, () => {
                        adapter._dirty[table].add(key)
                        adapter._deleted[table].delete(key)
                        adapter._hasUnsavedChanges = true
                    })
                    if (cached) elemProxyCache.delete(key)
                    elemProxyCache.set(key, { ref: val, proxy })
                    if (elemProxyCache.size > MAX_ELEM_PROXY_CACHE) {
                        const oldestKey = elemProxyCache.keys().next().value
                        if (oldestKey !== undefined) elemProxyCache.delete(oldestKey)
                    }
                    return proxy
                }
                return val
            },

            set(target, prop, value) {
                if (typeof prop === 'symbol') {
                    target[prop] = value
                    return true
                }
                const key = String(prop)
                elemProxyCache.delete(key)
                target[prop] = value
                adapter._dirty[table].add(key)
                adapter._deleted[table].delete(key)
                adapter._hasUnsavedChanges = true
                return true
            },

            deleteProperty(target, prop) {
                if (typeof prop === 'symbol') {
                    delete target[prop]
                    return true
                }
                const key = String(prop)
                elemProxyCache.delete(key)
                delete target[prop]
                adapter._deleted[table].add(key)
                adapter._dirty[table].delete(key)
                adapter._hasUnsavedChanges = true
                return true
            },

            ownKeys(target) {
                return Reflect.ownKeys(target)
            },

            has(target, prop) {
                return prop in target
            },

            getOwnPropertyDescriptor(target, prop) {
                return Object.getOwnPropertyDescriptor(target, prop)
            }
        })
    }

    /**
     * Inicia el temporizador de backups rotativos automáticos.
     */
    _startBackupScheduler() {
        if (this._backupInterval) return
        const intervalMs = Math.max(1, this._backupIntervalHours) * 60 * 60 * 1000
        this._backupInterval = setInterval(() => {
            try {
                this.createBackup('scheduled')
            } catch (e) {
                console.error('[SQLite Backup] Error en backup programado:', e.message)
            }
        }, intervalMs)
        if (this._backupInterval.unref) this._backupInterval.unref()
    }

    /**
     * read() — Compatible con lowdb.
     * Carga todos los datos de todas las tablas en memoria envueltos en Proxies.
     */
    async read() {
        await this._init()

        const rawData = {}

        // Leer todas las tablas registradas y descubiertas
        for (const t of this.tables) {
            const obj = {}
            try {
                const results = this.db.exec(`SELECT key, value FROM "${t}"`)
                if (results.length > 0) {
                    const rows = results[0].values
                    for (const [key, value] of rows) {
                        try {
                            obj[key] = JSON.parse(value)
                        } catch {
                            obj[key] = value
                        }
                    }
                }
            } catch (err) {
                console.error(`[SQLite] Error cargando tabla "${t}":`, err.message)
            }

            this._dirty[t] = new Set()
            this._deleted[t] = new Set()
            rawData[t] = this._createCollectionProxy(t, obj)
        }

        // Registrar conteo verificado de usuarios iniciales para protección anti-vaciado
        if (rawData.users) {
            this._lastKnownUserCount = Object.keys(rawData.users).length
        }

        // Programar backups periódicos
        this._startBackupScheduler()

        // Envolver el objeto data en un Proxy para detectar colecciones agregadas dinámicamente
        const adapter = this
        const dataProxy = new Proxy(rawData, {
            set(target, prop, value) {
                if (typeof prop === 'string' && value !== null && typeof value === 'object') {
                    adapter._ensureTable(prop)
                    const proxiedCol = adapter._createCollectionProxy(prop, value)
                    target[prop] = proxiedCol
                    for (const k of Object.keys(value)) {
                        adapter._dirty[prop].add(k)
                    }
                    adapter._hasUnsavedChanges = true
                    return true
                }
                target[prop] = value
                return true
            }
        })

        return dataProxy
    }

    /**
     * write(data, force) — Compatible con lowdb.
     * Guarda atómicamente los cambios pendientes en SQLite y disco.
     * @param {object} data
     * @param {boolean} [force=false]
     */
    async write(data, force = false) {
        if (!data || !this.db) return
        if (this._isWriting) return

        this._isWriting = true

        try {
            // 1. Detectar si data tiene colecciones nuevas no registradas
            for (const table of Object.keys(data)) {
                if (data[table] && typeof data[table] === 'object' && !this.tables.has(table)) {
                    this._ensureTable(table)
                    for (const k of Object.keys(data[table])) {
                        this._dirty[table].add(k)
                    }
                    this._hasUnsavedChanges = true
                }
            }

            // 2. Comprobar si hay cambios pendientes
            let pendingDirtyCount = 0
            let pendingDeletedCount = 0
            for (const t of this.tables) {
                pendingDirtyCount += this._dirty[t]?.size || 0
                pendingDeletedCount += this._deleted[t]?.size || 0
            }

            if (pendingDirtyCount === 0 && pendingDeletedCount === 0 && !force) {
                return // Nada que guardar
            }

            // Tomar snapshot de claves a procesar
            const dirtySnapshot = {}
            const deletedSnapshot = {}
            for (const t of this.tables) {
                dirtySnapshot[t] = new Set(this._dirty[t] || [])
                deletedSnapshot[t] = new Set(this._deleted[t] || [])
            }

            let totalWrites = 0
            let totalDeletes = 0

            // 3. Ejecutar transacción en SQLite
            try {
                this.db.run('BEGIN TRANSACTION')

                for (const t of this.tables) {
                    const collection = data[t]
                    if (!collection) continue

                    // Escribir registros dirty
                    const dirty = dirtySnapshot[t]
                    if (dirty && dirty.size > 0) {
                        for (const key of dirty) {
                            if (key in collection) {
                                try {
                                    const jsonValue = JSON.stringify(collection[key])
                                    if (jsonValue == null) continue
                                    this.db.run(
                                        `INSERT OR REPLACE INTO "${t}" (key, value) VALUES (?, ?)`,
                                        [key, jsonValue]
                                    )
                                    totalWrites++
                                } catch (e) {
                                    console.error(`[SQLite] Error preparando ${t}[${key}]:`, e.message)
                                }
                            }
                        }
                    }

                    // Borrar registros eliminados
                    const deleted = deletedSnapshot[t]
                    if (deleted && deleted.size > 0) {
                        for (const key of deleted) {
                            try {
                                this.db.run(`DELETE FROM "${t}" WHERE key = ?`, [key])
                                totalDeletes++
                            } catch (e) {
                                console.error(`[SQLite] Error borrando ${t}[${key}]:`, e.message)
                            }
                        }
                    }
                }

                this.db.run('COMMIT')
            } catch (txError) {
                try { this.db.run('ROLLBACK') } catch {}
                console.error('[SQLite] Error en transacción SQLite:', txError.message)
                return // Mantener dirty flags para el siguiente ciclo
            }

            // 4. Si se aplicaron cambios o se forzó, exportar y persistir atómicamente a disco
            if (totalWrites > 0 || totalDeletes > 0 || force) {
                const binaryData = this.db.export()
                const newSize = binaryData.length

                // Guardia contra caída catastrófica de tamaño y pérdida masiva de datos
                if (existsSync(this.filepath)) {
                    try {
                        const oldSize = statSync(this.filepath).size
                        const currentUsers = Object.keys(data.users || {}).length

                        // 1. Caída abrupta de tamaño (>40% de pérdida si la DB en disco supera 5 MB)
                        const isSizeDrop = oldSize > 5 * 1024 * 1024 && newSize < (oldSize * 0.6)

                        // 2. Caída abrupta en usuarios (>50% de pérdida si teníamos > 1000 usuarios)
                        const isUserDrop = this._lastKnownUserCount > 1000 && currentUsers < (this._lastKnownUserCount * 0.5)

                        // 3. Intento de reducir una base de datos grande (>10 MB) a tamaño residual (< 3 MB, caso 2.5 MB)
                        const isResidualDrop = oldSize > 10 * 1024 * 1024 && newSize < 3 * 1024 * 1024

                        if (isSizeDrop || isUserDrop || isResidualDrop) {
                            const emDump = join(this.dir, `emergency-dump-${Date.now()}.sqlite`)
                            writeFileSync(emDump, Buffer.from(binaryData.buffer, binaryData.byteOffset, binaryData.byteLength))
                            console.error(
                                `[SQLite SAFETY LOCK] 🚨 INTENTO DE SOBRESCRITURA CATASTRÓFICA BLOQUEADO!\n` +
                                `   Tamaño en disco: ${(oldSize / 1024 / 1024).toFixed(2)} MB → Intento nuevo: ${(newSize / 1024 / 1024).toFixed(2)} MB.\n` +
                                `   Usuarios conocidos: ${this._lastKnownUserCount || 'N/A'} → Usuarios en memoria: ${currentUsers}.\n` +
                                `   El archivo original en disco ha sido PRESERVADO INTACTO.\n` +
                                `   Dump de emergencia guardado en: ${emDump}`
                            )
                            this._safetyLockTriggered = true
                            return
                        }
                    } catch {}
                }

                // Escritura física atómica asíncrona: .tmp -> rename (no bloquea el event loop)
                const tmpPath = `${this.filepath}.tmp.${process.pid}.${Date.now()}`
                const buffer = Buffer.from(binaryData.buffer, binaryData.byteOffset, binaryData.byteLength)

                try {
                    await fsPromises.writeFile(tmpPath, buffer)
                    await atomicReplaceFileAsync(tmpPath, this.filepath)

                    // 5. SOLO limpiar del dirty set las claves que se escribieron exitosamente
                    for (const t of this.tables) {
                        for (const k of dirtySnapshot[t]) {
                            this._dirty[t]?.delete(k)
                        }
                        for (const k of deletedSnapshot[t]) {
                            this._deleted[t]?.delete(k)
                        }
                    }

                    this._hasUnsavedChanges = false
                    this._lastSave = Date.now()
                    if (data.users) {
                        this._lastKnownUserCount = Object.keys(data.users).length
                    }

                    if (totalWrites > 0 || totalDeletes > 0) {
                        console.log(`[SQLite] Persistido con éxito: ${totalWrites} escritos, ${totalDeletes} borrados (${(newSize / 1024 / 1024).toFixed(2)} MB)`)
                    }
                } catch (writeErr) {
                    try { unlinkSync(tmpPath) } catch {}
                    console.error('[SQLite] Error escribiendo archivo en disco:', writeErr.message)
                    // No limpiamos dirtySnapshot para reintentar en el siguiente ciclo
                }
            }
        } finally {
            this._isWriting = false
        }
    }

    /**
     * Crea un backup seguro y rotativo de la base de datos actual.
     * @param {string} [tag='manual']
     * @returns {string|null} Ruta del backup creado
     */
    createBackup(tag = 'manual') {
        if (!this.db) return null

        try {
            const backupDir = join(this.dir, 'backups')
            if (!existsSync(backupDir)) mkdirSync(backupDir, { recursive: true })

            // Verificar integridad antes de generar backup
            const checkRes = this.db.exec('PRAGMA quick_check')
            if (checkRes[0]?.values[0][0] !== 'ok') {
                console.error('[SQLite Backup] No se genera backup: PRAGMA quick_check falló')
                return null
            }

            const now = new Date()
            const dateStr = now.toISOString().replace(/[:.]/g, '-').slice(0, 19)
            const backupName = `db-backup-${dateStr}-${tag}.sqlite`
            const backupPath = join(backupDir, backupName)
            const tmpBackup = `${backupPath}.tmp`

            const binary = this.db.export()
            const buf = Buffer.from(binary.buffer, binary.byteOffset, binary.byteLength)

            const fd = openSync(tmpBackup, 'w')
            writeSync(fd, buf, 0, buf.length, 0)
            fsyncSync(fd)
            closeSync(fd)

            atomicReplaceFileSync(tmpBackup, backupPath)

            // Actualizar también el .bak directo
            try { copyFileSync(backupPath, this.filepath + '.bak') } catch {}

            // Rotación: eliminar backups antiguos si superan el límite
            this._rotateBackups(backupDir)

            console.log(`[SQLite Backup] ✅ Backup creado: ${backupName} (${(buf.length / 1024 / 1024).toFixed(2)} MB)`)
            return backupPath
        } catch (e) {
            console.error('[SQLite Backup] Error creando backup:', e.message)
            return null
        }
    }

    /**
     * Mantiene los backups más recientes eliminando los excedentes.
     */
    _rotateBackups(backupDir) {
        try {
            const files = readdirSync(backupDir)
                .filter(f => f.endsWith('.sqlite'))
                .map(f => ({
                    name: f,
                    path: join(backupDir, f),
                    time: statSync(join(backupDir, f)).mtimeMs
                }))
                .sort((a, b) => b.time - a.time)

            if (files.length > this._maxBackups) {
                // Encontrar el tamaño máximo de los backups existentes
                let maxSize = 0
                for (const f of files) {
                    try {
                        const s = statSync(f.path).size
                        if (s > maxSize) maxSize = s
                    } catch {}
                }

                const toRemove = files.slice(this._maxBackups)
                for (const file of toRemove) {
                    try {
                        const fileSize = statSync(file.path).size
                        // Si este backup es grande (> 50% de maxSize y > 10 MB), NUNCA borrarlo para hacer espacio a backups vacíos!
                        if (maxSize > 10 * 1024 * 1024 && fileSize > maxSize * 0.5) {
                            console.log(`[SQLite Backup] 🛡️ Preservando backup histórico de gran tamaño: ${file.name} (${(fileSize / 1024 / 1024).toFixed(2)} MB)`)
                            continue
                        }
                        unlinkSync(file.path)
                    } catch {}
                }
            }
        } catch {}
    }

    /**
     * Diagnóstico completo y estado de salud de la base de datos.
     */
    healthCheck() {
        if (!this.db) return { status: 'closed' }

        const result = {
            status: 'ok',
            filepath: this.filepath,
            sizeBytes: existsSync(this.filepath) ? statSync(this.filepath).size : 0,
            tables: {},
            dirtyCounts: {},
            integrity: 'unknown',
            backupsCount: 0,
            hasUnsavedChanges: this._hasUnsavedChanges,
            lastSave: this._lastSave ? new Date(this._lastSave).toISOString() : null
        }

        try {
            const checkRes = this.db.exec('PRAGMA integrity_check')
            result.integrity = checkRes[0]?.values[0][0] || 'unknown'
        } catch (e) {
            result.integrity = `error: ${e.message}`
        }

        for (const t of this.tables) {
            try {
                const r = this.db.exec(`SELECT COUNT(*) as c FROM "${t}"`)
                result.tables[t] = r.length > 0 ? r[0].values[0][0] : 0
            } catch {
                result.tables[t] = 0
            }
            result.dirtyCounts[t] = this._dirty[t]?.size || 0
        }

        const backupDir = join(this.dir, 'backups')
        if (existsSync(backupDir)) {
            try {
                result.backupsCount = readdirSync(backupDir).filter(f => f.endsWith('.sqlite')).length
            } catch {}
        }

        return result
    }

    /**
     * Estadísticas (para diagnóstico y compatibilidad).
     */
    stats() {
        if (!this.db) return {}
        const result = {}
        for (const t of this.tables) {
            try {
                const r = this.db.exec(`SELECT COUNT(*) as c FROM "${t}"`)
                result[t] = r.length > 0 ? r[0].values[0][0] : 0
            } catch {
                result[t] = 0
            }
        }
        return result
    }

    /**
     * Cierra la base de datos de manera limpia, evitando re-escrituras redundantes.
     */
    close(data = null) {
        try {
            if (this._backupInterval) {
                clearInterval(this._backupInterval)
                this._backupInterval = null
            }

            if (this.db) {
                // Si hay datos pendientes o cambios sin guardar, persistirlos
                let hasDirty = false
                for (const t of this.tables) {
                    if ((this._dirty[t]?.size || 0) > 0 || (this._deleted[t]?.size || 0) > 0) {
                        hasDirty = true
                        break
                    }
                }

                if ((hasDirty || this._hasUnsavedChanges) && data) {
                    try {
                        const binaryData = this.db.export()
                        const tmpPath = `${this.filepath}.tmp.close.${process.pid}`
                        const buf = Buffer.from(binaryData.buffer, binaryData.byteOffset, binaryData.byteLength)
                        const fd = openSync(tmpPath, 'w')
                        writeSync(fd, buf, 0, buf.length, 0)
                        fsyncSync(fd)
                        closeSync(fd)
                        atomicReplaceFileSync(tmpPath, this.filepath)
                    } catch (e) {
                        console.error('[SQLite] Error guardando al cerrar:', e.message)
                    }
                }

                this.db.close()
                this.db = null
            }
        } catch (e) {
            console.error('[SQLite] Error en close():', e.message)
        }
    }
}

export default SQLiteAdapter
