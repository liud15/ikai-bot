import { SQLiteAdapter } from '../lib/sqlite-adapter.js'
import fs from 'fs'

async function verify() {
    console.log('🔍 Probando carga de base de datos de producción con SQLiteAdapter reforzado...')
    const dbPath = './src/database/database.sqlite'
    const adapter = new SQLiteAdapter(dbPath)

    const t0 = Date.now()
    const data = await adapter.read()
    const elapsed = Date.now() - t0

    console.log(`⏱️ Base de datos cargada en ${elapsed} ms`)
    console.log(`👥 Usuarios cargados: ${Object.keys(data.users || {}).length}`)
    console.log(`💬 Chats cargados: ${Object.keys(data.chats || {}).length}`)
    console.log(`🏷️ Lidmaps cargados: ${Object.keys(data.lidmap || {}).length}`)
    console.log(`⚙️ Settings cargados: ${Object.keys(data.settings || {}).length}`)

    const health = adapter.healthCheck()
    console.log('\n📊 Health check:', health)

    console.log('\n📦 Creando primer backup formal de producción...')
    const backupPath = adapter.createBackup('prod-verify')
    console.log(`✅ Backup guardado en: ${backupPath}`)

    adapter.close()
    console.log('✅ Verificación de producción completada con éxito!')
}

verify().catch(e => {
    console.error('❌ Error en verificación:', e)
    process.exit(1)
})
