#!/usr/bin/env node
// ======================================================================
// Migrador de database.json → database.sqlite
// ======================================================================
// Uso: node scripts/migrate-json-to-sqlite.js
//
// - Lee database.json (7.7 MB)
// - Crea database.sqlite con todas las tablas
// - Inserta cada registro individualmente
// - Verifica que los conteos coinciden
// - NO borra database.json (queda como backup)
// ======================================================================

import { readFileSync, writeFileSync, existsSync, renameSync } from 'fs'
import { createRequire } from 'module'

// sql.js es WebAssembly — NO necesita compilación nativa
const require = createRequire(import.meta.url)
const initSqlJs = require('sql.js')

const KNOWN_TABLES = [
    'users', 'chats', 'stats', 'msgs', 'sticker', 'settings',
    'lidmap', 'subbots', 'premiumSubbots', 'restrictedSubbots', 'stickerPacks'
]

const JSON_PATH = './src/database/database.json'
const SQLITE_PATH = './src/database/database.sqlite'

console.log('╭─────────────────────────────────────────╮')
console.log('│  Migración database.json → SQLite        │')
console.log('╰─────────────────────────────────────────╯')
console.log()

// ── Verificaciones ──
if (!existsSync(JSON_PATH)) {
    console.error('❌ No se encontró database.json en:', JSON_PATH)
    console.error('   Ejecuta este script desde la carpeta raíz del bot.')
    process.exit(1)
}

if (existsSync(SQLITE_PATH)) {
    console.error('⚠️  database.sqlite ya existe en:', SQLITE_PATH)
    console.error('   Si quieres re-migrar, bórralo primero:')
    console.error(`   rm ${SQLITE_PATH}`)
    process.exit(1)
}

// ── Leer JSON ──
console.log('📖 Leyendo database.json...')
const raw = readFileSync(JSON_PATH, 'utf8')
console.log(`   Tamaño: ${(raw.length / 1024 / 1024).toFixed(2)} MB`)

let data
try {
    data = JSON.parse(raw)
} catch (e) {
    console.error('❌ database.json tiene JSON inválido:', e.message)
    process.exit(1)
}
console.log(`   Colecciones encontradas: ${Object.keys(data).join(', ')}`)
console.log()

// ── Crear SQLite (sql.js = WebAssembly) ──
console.log('🗄️  Creando database.sqlite...')
const SQL = await initSqlJs()
const db = new SQL.Database()

const allTables = new Set([...KNOWN_TABLES, ...Object.keys(data).filter(k => data[k] && typeof data[k] === 'object')])

// Crear tablas
for (const t of allTables) {
    db.run(`CREATE TABLE IF NOT EXISTS "${t}" (key TEXT PRIMARY KEY, value TEXT NOT NULL)`)
}

// ── Migrar cada colección ──
console.log()
let totalRecords = 0

for (const t of allTables) {
    const collection = data[t]

    if (!collection || typeof collection !== 'object') {
        console.log(`   ⏭️  ${t.padEnd(15)} → vacío o no existe`)
        continue
    }

    const entries = Object.entries(collection)

    if (entries.length === 0) {
        console.log(`   ⏭️  ${t.padEnd(15)} → 0 registros`)
        continue
    }

    // Insertar todo en una transacción (atómico + rápido)
    const start = Date.now()
    db.run('BEGIN TRANSACTION')
    for (const [key, value] of entries) {
        db.run(
            `INSERT INTO "${t}" (key, value) VALUES (?, ?)`,
            [key, JSON.stringify(value)]
        )
    }
    db.run('COMMIT')
    const elapsed = Date.now() - start

    totalRecords += entries.length
    console.log(`   ✅ ${t.padEnd(15)} → ${String(entries.length).padStart(6)} registros (${elapsed}ms)`)
}

// ── Verificación ──
console.log()
console.log('📊 Verificación de integridad:')
let allMatch = true

for (const t of allTables) {
    const r = db.exec(`SELECT COUNT(*) as c FROM "${t}"`)
    const sqliteCount = r.length > 0 ? r[0].values[0][0] : 0
    const jsonCount = data[t] ? Object.keys(data[t]).length : 0

    const match = sqliteCount === jsonCount
    if (!match) allMatch = false

    const icon = match ? '✅' : '❌'
    console.log(`   ${icon} ${t.padEnd(15)} JSON=${String(jsonCount).padStart(6)} → SQLite=${String(sqliteCount).padStart(6)}`)
}

// ── Guardar a disco atómicamente ──
const binaryData = db.export()
const tmpPath = `${SQLITE_PATH}.tmp.${Date.now()}`
writeFileSync(tmpPath, Buffer.from(binaryData.buffer, binaryData.byteOffset, binaryData.byteLength))
renameSync(tmpPath, SQLITE_PATH)
db.close()

const sqliteSize = readFileSync(SQLITE_PATH).length

console.log()
if (allMatch) {
    console.log('╭─────────────────────────────────────────╮')
    console.log('│  ✅ Migración completada con éxito       │')
    console.log('╰─────────────────────────────────────────╯')
    console.log()
    console.log(`   📁 ${SQLITE_PATH} (${(sqliteSize / 1024 / 1024).toFixed(2)} MB)`)
    console.log(`   📊 ${totalRecords} registros totales`)
    console.log(`   💾 database.json conservado como backup`)
    console.log()
    console.log('   Próximo paso: reinicia el bot.')
    console.log('   El bot detectará database.sqlite automáticamente.')
} else {
    console.error('❌ Los conteos no coinciden. Revisa los errores arriba.')
    console.error('   Borra database.sqlite y reintenta.')
    process.exit(1)
}
