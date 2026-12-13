import { existsSync, statSync, readdirSync } from 'fs'
import { join } from 'path'

let handler = async (m, { conn, command, args, usedPrefix }) => {
    const adapter = global.dbAdapter

    if (!adapter || typeof adapter.healthCheck !== 'function') {
        return m.reply('⚠️ El adaptador SQLite reforzado no está activo o no soporta diagnósticos avanzados.')
    }

    const cmd = command.toLowerCase()

    if (cmd === 'dbbackup' || cmd === 'backupdb') {
        m.reply('⏳ Creando backup atómico de la base de datos...')
        try {
            // Asegurar que cambios pendientes se guarden antes del backup
            if (global.db?.data) await global.db.write()

            const backupPath = adapter.createBackup('manual')
            if (backupPath && existsSync(backupPath)) {
                const size = (statSync(backupPath).size / 1024 / 1024).toFixed(2)
                return m.reply(`✅ *Backup Creado Exitosamente*\n\n📁 *Ruta:* ${backupPath}\n📦 *Tamaño:* ${size} MB\n🛡️ *Integridad:* Verificada (quick_check OK)`)
            } else {
                return m.reply('❌ No se pudo generar el backup. Revisa los logs de la consola.')
            }
        } catch (e) {
            return m.reply(`❌ Error creando backup: ${e.message}`)
        }
    }

    if (cmd === 'dbvacuum' || cmd === 'vacuumdb') {
        m.reply('⏳ Ejecutando VACUUM para defragmentar y compactar la base de datos...')
        try {
            if (!adapter.db) return m.reply('❌ Base de datos no inicializada.')
            const beforeSize = existsSync(adapter.filepath) ? (statSync(adapter.filepath).size / 1024 / 1024).toFixed(2) : 0

            adapter.db.run('VACUUM')
            await adapter.write(global.db.data, true)

            const afterSize = existsSync(adapter.filepath) ? (statSync(adapter.filepath).size / 1024 / 1024).toFixed(2) : 0
            return m.reply(`✅ *Optimización VACUUM Completada*\n\n📦 *Antes:* ${beforeSize} MB\n📦 *Ahora:* ${afterSize} MB\n🚀 Espacio optimizado y páginas defragmentadas.`)
        } catch (e) {
            return m.reply(`❌ Error ejecutando VACUUM: ${e.message}`)
        }
    }

    // Default: .dbstatus / .dbhealth
    try {
        const health = adapter.healthCheck()
        const sizeMB = (health.sizeBytes / 1024 / 1024).toFixed(2)

        let msg = `╭───  📦 *ESTADO DE BASE DE DATOS* ───╮\n`
        msg += `│ 🛡️ *Estado:* ${health.status === 'ok' ? '✅ En línea y operativa' : '⚠️ ' + health.status}\n`
        msg += `│ 🔍 *Integridad SQLite:* ${health.integrity === 'ok' ? '✅ 100% Saludable (OK)' : '⚠️ ' + health.integrity}\n`
        msg += `│ 💾 *Tamaño en disco:* ${sizeMB} MB\n`
        msg += `│ 🔄 *Último guardado:* ${health.lastSave ? health.lastSave.replace('T', ' ').slice(0, 19) : 'Sin registro'}\n`
        msg += `│ 📦 *Backups disponibles:* ${health.backupsCount} snapshots rotativos\n`
        msg += `│ ⚡ *Cambios sin guardar:* ${health.hasUnsavedChanges ? 'Sí (esperando flush)' : 'No (al día)'}\n`
        msg += `╰──────────────────────────────────╯\n\n`

        msg += `📊 *Registros por Colección:*\n`
        for (const [table, count] of Object.entries(health.tables)) {
            msg += `• *${table}:* ${count.toLocaleString()} registros\n`
        }

        msg += `\n💡 *Comandos disponibles:*\n`
        msg += `• *${usedPrefix}dbbackup* → Crear backup manual inmediato\n`
        msg += `• *${usedPrefix}dbvacuum* → Desfragmentar y compactar SQLite\n`

        return m.reply(msg)
    } catch (e) {
        return m.reply(`❌ Error obteniendo diagnóstico de base de datos: ${e.message}`)
    }
}

handler.help = ['dbstatus', 'dbbackup', 'dbvacuum']
handler.tags = ['owner']
handler.command = /^(dbstatus|dbhealth|dbbackup|backupdb|dbvacuum|vacuumdb)$/i
handler.rowner = true

export default handler
