import { SQLiteAdapter, KNOWN_TABLES } from '../lib/sqlite-adapter.js'
import fs from 'fs'
import path from 'path'

const TEST_DIR = './src/database/test_sandbox'
const TEST_DB = path.join(TEST_DIR, 'test_database.sqlite')

async function runTests() {
    console.log('═══════════════════════════════════════════════════════')
    console.log('🧪 Iniciando Banco de Pruebas de Resiliencia SQLite')
    console.log('═══════════════════════════════════════════════════════')

    if (fs.existsSync(TEST_DIR)) {
        fs.rmSync(TEST_DIR, { recursive: true, force: true })
    }
    fs.mkdirSync(TEST_DIR, { recursive: true })

    let testsPassed = 0
    let testsFailed = 0

    function assert(condition, message) {
        if (condition) {
            console.log(`  ✅ PASSED: ${message}`)
            testsPassed++
        } else {
            console.error(`  ❌ FAILED: ${message}`)
            testsFailed++
            throw new Error(`Assertion failed: ${message}`)
        }
    }

    try {
        // ── TEST 1: Inicialización y carga de tablas conocidas ──
        console.log('\n[Test 1] Creación inicial y verificación de tablas')
        const adapter = new SQLiteAdapter(TEST_DB, { maxBackups: 3, backupIntervalHours: 1 })
        let data = await adapter.read()
        assert(data !== null && typeof data === 'object', 'read() retorna un objeto')
        for (const t of KNOWN_TABLES) {
            assert(t in data, `Tabla conocida "${t}" existe en data`)
        }

        // ── TEST 2: Inserción y persistencia básica ──
        console.log('\n[Test 2] Asignación directa y persistencia')
        data.users['user_1'] = { name: 'Player 1', exp: 100, coin: 50, inventory: ['sword'] }
        data.chats['chat_1'] = { name: 'Anime Group', isBanned: false }
        await adapter.write(data)

        assert(fs.existsSync(TEST_DB), 'Archivo database.sqlite fue creado en disco')
        assert(fs.statSync(TEST_DB).size > 100, 'Tamaño de base de datos mayor a 100 bytes')

        // ── TEST 3: Deep Proxy con Mutación de Objeto Anidado ──
        console.log('\n[Test 3] Deep Proxy: detección de mutación en objeto anidado')
        data.users['user_1'].rpg = { stats: { attack: 15, defense: 10 } }
        await adapter.write(data)

        // Mutar profundamente: 3 niveles de anidación
        data.users['user_1'].rpg.stats.attack += 20
        assert(adapter._dirty['users'].has('user_1'), 'La mutación anidada marcó user_1 como dirty!')

        await adapter.write(data)
        assert(adapter._dirty['users'].size === 0, 'Dirty set se limpió tras escritura exitosa')

        // ── TEST 4: Deep Proxy con Mutación de Array (.push) ──
        console.log('\n[Test 4] Deep Proxy: detección de mutación de array (push)')
        data.users['user_1'].inventory.push('magic_shield')
        assert(adapter._dirty['users'].has('user_1'), 'array.push marcó user_1 como dirty!')

        await adapter.write(data)

        // ── TEST 5: Tablas Dinámicas (nueva colección agregada por un plugin) ──
        console.log('\n[Test 5] Tablas dinámicas agregadas en tiempo de ejecución')
        data.customPluginStore = {}
        data.customPluginStore['key_abc'] = { custom: true, timestamp: Date.now() }
        await adapter.write(data)

        // Cerrar y reabrir para verificar que la tabla dinámica y los datos persisten
        adapter.close()
        const adapter2 = new SQLiteAdapter(TEST_DB, { maxBackups: 3 })
        const reloadedData = await adapter2.read()

        assert(reloadedData.users['user_1'].rpg.stats.attack === 35, 'Mutación profunda de objeto persistió en SQLite')
        assert(reloadedData.users['user_1'].inventory.includes('magic_shield'), 'Mutación de array (.push) persistió en SQLite')
        assert('customPluginStore' in reloadedData, 'Colección dinámica se re-descubrió de sqlite_master')
        assert(reloadedData.customPluginStore['key_abc']?.custom === true, 'Datos de tabla dinámica persistieron correctamente')

        // ── TEST 6: Creación y rotación de backups automáticos ──
        console.log('\n[Test 6] Creación de backups y rotación')
        const b1 = adapter2.createBackup('test1')
        const b2 = adapter2.createBackup('test2')
        const b3 = adapter2.createBackup('test3')
        const b4 = adapter2.createBackup('test4')

        assert(fs.existsSync(TEST_DB + '.bak'), 'Archivo .bak inmediato existe')
        const backupFiles = fs.readdirSync(path.join(TEST_DIR, 'backups')).filter(f => f.endsWith('.sqlite'))
        assert(backupFiles.length <= 3, `Rotación respeta el límite máximo (archivos actuales: ${backupFiles.length})`)

        // ── TEST 7: Auto-Recuperación de Archivo en 0 BYTES (simulando corte abrupto previo) ──
        console.log('\n[Test 7] Auto-Recuperación ante archivo truncado a 0 bytes')
        adapter2.close()

        // Simular que el proceso fue cortado y el archivo quedó en 0 bytes
        fs.writeFileSync(TEST_DB, Buffer.alloc(0))
        assert(fs.statSync(TEST_DB).size === 0, 'Archivo forzado a 0 bytes')

        const adapterRecover0 = new SQLiteAdapter(TEST_DB)
        const recoveredData0 = await adapterRecover0.read()

        assert(fs.statSync(TEST_DB).size > 100, 'El archivo en 0 bytes fue detectado y restaurado desde el backup')
        assert(recoveredData0.users['user_1']?.name === 'Player 1', 'Los datos del usuario fueron recuperados intactos tras el 0-byte')
        adapterRecover0.close()

        // ── TEST 8: Auto-Recuperación de Archivo Corrupto (simulando bytes dañados) ──
        console.log('\n[Test 8] Auto-Recuperación ante archivo corrupto')
        fs.writeFileSync(TEST_DB, Buffer.from('ESTO NO ES UN ARCHIVO SQLITE VALIDO DAÑADO POR EL SERVIDOR 1234567890'))

        const adapterRecoverCorrupt = new SQLiteAdapter(TEST_DB)
        const recoveredDataCorrupt = await adapterRecoverCorrupt.read()

        assert(recoveredDataCorrupt.users['user_1']?.name === 'Player 1', 'Base de datos corrupta restaurada desde backup')
        const corruptedDir = path.join(TEST_DIR, 'corrupted')
        assert(fs.existsSync(corruptedDir) && fs.readdirSync(corruptedDir).length > 0, 'El archivo corrupto fue resguardado en cuarentena')
        adapterRecoverCorrupt.close()

        // ── TEST 9: HealthCheck ──
        console.log('\n[Test 9] HealthCheck y diagnósticos')
        const adapterHealth = new SQLiteAdapter(TEST_DB)
        await adapterHealth.read()
        const health = adapterHealth.healthCheck()
        assert(health.status === 'ok', 'Status de salud es ok')
        assert(health.integrity === 'ok', 'PRAGMA integrity_check reporta ok')
        assert(health.tables['users'] >= 1, 'Reporte de tablas refleja conteos reales')
        adapterHealth.close()

        // ── TEST 10: Protección anti-vaciado (69.3 MB -> 2.5 MB) ──
        console.log('\n[Test 10] Bloqueo de sobrescritura catastrófica (anti-vaciado)')
        const adapterLock = new SQLiteAdapter(TEST_DB)
        await adapterLock.read()
        // Simular que previamente teníamos 50,000 usuarios
        adapterLock._lastKnownUserCount = 50000
        // Simular intento de guardar con solo 1 usuario (pérdida de 99.9% de usuarios)
        const wipedData = { users: { user_1: { name: 'Only One' } }, chats: {} }
        adapterLock._dirty['users'].add('user_1')
        await adapterLock.write(wipedData, true)

        assert(adapterLock._safetyLockTriggered === true, 'El intento de sobrescritura masiva fue bloqueado por Safety Lock')
        adapterLock.close()

        console.log('\n═══════════════════════════════════════════════════════')
        console.log(`🎉 TODAS LAS PRUEBAS COMPLETADAS: ${testsPassed} exitosas, ${testsFailed} fallidas.`)
        console.log('═══════════════════════════════════════════════════════')

    } finally {
        // Limpiar directorio de pruebas
        try {
            fs.rmSync(TEST_DIR, { recursive: true, force: true })
        } catch {}
    }
}

runTests().catch(err => {
    console.error('Test falló con error:', err)
    process.exit(1)
})
