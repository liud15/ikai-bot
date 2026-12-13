import { existsSync, readFileSync, writeFileSync, renameSync } from 'fs'
import { createRequire } from 'module'

const KNOWN_TABLES = [
    'users', 'chats', 'stats', 'msgs', 'sticker', 'settings',
    'lidmap', 'subbots', 'premiumSubbots', 'restrictedSubbots', 'stickerPacks'
]

let handler = async (m, { conn, usedPrefix, command }) => {

    const sqlitePath = './src/database/database.sqlite'
    const jsonPath = './src/database/database.json'

    // ── Verificar que sql.js está instalado ──
    const require2 = createRequire(import.meta.url)
    let initSqlJs
    try {
        initSqlJs = require2('sql.js')
    } catch (e) {
        return m.reply('❌ sql.js no está instalado.\nAgrega "sql.js": "^1.11.0" a package.json y reinicia el server.')
    }

    // ── Verificar si ya está migrado ──
    if (existsSync(sqlitePath)) {
        try {
            const SQL = await initSqlJs()
            const buffer = readFileSync(sqlitePath)
            const db = new SQL.Database(buffer)
            const tablesRes = db.exec("SELECT name FROM sqlite_master WHERE type='table'")
            const tables = tablesRes.length > 0 ? tablesRes[0].values.map(v => v[0]).filter(t => !t.startsWith('sqlite_')) : KNOWN_TABLES
            let info = '📦 *SQLite ya está activo*\n\n'
            for (const t of tables) {
                const result = db.exec(`SELECT COUNT(*) as c FROM "${t}"`)
                const count = result.length > 0 ? result[0].values[0][0] : 0
                info += `• ${t}: ${count} registros\n`
            }
            db.close()
            return m.reply(info + '\n✅ No necesitas migrar, ya estás usando SQLite.')
        } catch (e) {
            return m.reply(`⚠️ database.sqlite existe pero tiene un error:\n${e.message}`)
        }
    }

    // ── Verificar que database.json existe ──
    if (!existsSync(jsonPath)) {
        return m.reply('❌ No se encontró database.json para migrar.')
    }

    m.reply('⏳ Migrando database.json → SQLite...\nEsto puede tardar unos segundos.')

    try {
        // ── Leer JSON ──
        const raw = readFileSync(jsonPath, 'utf8')
        const data = JSON.parse(raw)
        const sizeMB = (raw.length / 1024 / 1024).toFixed(2)

        // ── Crear SQLite (sql.js = WebAssembly, no necesita compilación) ──
        const SQL = await initSqlJs()
        const db = new SQL.Database()

        const allTables = new Set([...KNOWN_TABLES, ...Object.keys(data).filter(k => data[k] && typeof data[k] === 'object')])

        for (const t of allTables) {
            db.run(`CREATE TABLE IF NOT EXISTS "${t}" (key TEXT PRIMARY KEY, value TEXT NOT NULL)`)
        }

        // ── Migrar cada colección ──
        let totalRecords = 0
        let resultado = `📊 *Migración de ${sizeMB} MB*\n\n`

        for (const t of allTables) {
            const collection = data[t]
            if (!collection || typeof collection !== 'object') {
                resultado += `⏭️ ${t}: vacío\n`
                continue
            }

            const entries = Object.entries(collection)
            if (entries.length === 0) {
                resultado += `⏭️ ${t}: 0 registros\n`
                continue
            }

            // Transacción para insertar todos los registros de esta tabla
            db.run('BEGIN TRANSACTION')
            for (const [key, value] of entries) {
                db.run(
                    `INSERT INTO "${t}" (key, value) VALUES (?, ?)`,
                    [key, JSON.stringify(value)]
                )
            }
            db.run('COMMIT')

            totalRecords += entries.length
            resultado += `✅ ${t}: ${entries.length} registros\n`
        }

        // ── Verificar ──
        let allMatch = true
        resultado += '\n*Verificación:*\n'

        for (const t of allTables) {
            const r = db.exec(`SELECT COUNT(*) as c FROM "${t}"`)
            const sqliteCount = r.length > 0 ? r[0].values[0][0] : 0
            const jsonCount = data[t] ? Object.keys(data[t]).length : 0
            const match = sqliteCount === jsonCount
            if (!match) allMatch = false
            resultado += `${match ? '✅' : '❌'} ${t}: JSON=${jsonCount} → SQLite=${sqliteCount}\n`
        }

        // ── Guardar a disco atómicamente ──
        const binaryData = db.export()
        const tmpPath = `${sqlitePath}.tmp.${Date.now()}`
        writeFileSync(tmpPath, Buffer.from(binaryData.buffer, binaryData.byteOffset, binaryData.byteLength))
        renameSync(tmpPath, sqlitePath)
        db.close()

        if (allMatch) {
            resultado += `\n✅ *Migración completada*\n`
            resultado += `📊 ${totalRecords} registros totales\n`
            resultado += `💾 database.json conservado como backup\n\n`
            resultado += `👉 *Reinicia el bot* para activar SQLite.\n`
            resultado += `Usa: *${usedPrefix}restart*`
        } else {
            resultado += '\n⚠️ Algunos conteos no coinciden. Revisa los datos.'
        }

        m.reply(resultado)

    } catch (e) {
        m.reply(`❌ Error durante la migración:\n${e.message}\n\nSi quieres reintentar, borra database.sqlite primero.`)
    }
}

handler.help = ['migratesqlite']
handler.tags = ['owner']
handler.command = ['migratesqlite', 'migrar', 'sqlite']
handler.rowner = true

export default handler
