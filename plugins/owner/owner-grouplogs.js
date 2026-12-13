import * as fs from 'fs'
import * as path from 'path'

// ── Configuración ──
// Grupos a monitorear (agrega más IDs aquí si quieres)
const MONITORED_GROUPS = new Set([
  '120363410078601876@g.us', // Familia del Proyectado Supremo
])

// Directorio donde se guardan los logs
const LOG_DIR = path.join(process.cwd(), 'grouplogs')

function jidToNum(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
}

function ensureLogDir() {
  if (!fs.existsSync(LOG_DIR)) fs.mkdirSync(LOG_DIR, { recursive: true })
}

function getLogPath(groupJid) {
  const safe = groupJid.replace(/[^a-zA-Z0-9@._-]/g, '_')
  return path.join(LOG_DIR, `${safe}.txt`)
}

function formatDate(ts) {
  const d = ts ? new Date(ts * 1000) : new Date()
  return d.toLocaleString('es-MX', { timeZone: 'America/Mexico_City' })
}

// ═══════════════════════════════════════════════
// .all — Se ejecuta con CADA mensaje que llega
// ═══════════════════════════════════════════════
async function all(m, { conn, claimGroupAction }) {
  // Solo procesar mensajes de grupos monitoreados
  if (!m.chat || !MONITORED_GROUPS.has(m.chat)) return
  // Solo mensajes de texto
  const text = m.text || m.body || ''
  if (!text.trim()) return
  // Ignorar comandos del bot
  const prefix = conn.prefix || global.prefix || '.'
  if (typeof prefix === 'string' && text.startsWith(prefix)) return
  if (prefix instanceof RegExp && prefix.test(text)) return
  if (m.isGroup && claimGroupAction && !(await claimGroupAction({ scope: 'grouplogs', waitForPrimary: false }))) return

  try {
    ensureLogDir()
    const senderNum = jidToNum(m.sender)
    const pushName = m.pushName || m.name || senderNum
    const timestamp = formatDate(m.messageTimestamp)
    const line = `[${timestamp}] ${pushName} (${senderNum}): ${text}\n`

    fs.appendFileSync(getLogPath(m.chat), line, 'utf-8')
  } catch {}
}

// ═══════════════════════════════════════════════
// Comando — Owner pide el archivo de logs
// ═══════════════════════════════════════════════
let handler = async (m, { conn, args, usedPrefix, command }) => {
  const subCmd = (args[0] || '').toLowerCase()

  // ── Listar grupos monitoreados ──
  if (subCmd === 'list' || !subCmd) {
    let text = `📝 *RECOLECTOR DE MENSAJES*\n\n`
    text += `📋 *Grupos monitoreados:*\n`
    for (const gid of MONITORED_GROUPS) {
      const logPath = getLogPath(gid)
      const exists = fs.existsSync(logPath)
      const size = exists ? (fs.statSync(logPath).size / 1024).toFixed(1) : '0'
      text += `  • \`${gid}\`\n    📦 ${exists ? `${size} KB` : 'Sin datos aún'}\n`
    }
    text += `\n⚙️ *Comandos:*\n`
    text += `${usedPrefix + command} get <groupJid> — Enviar log como .txt\n`
    text += `${usedPrefix + command} clear <groupJid> — Borrar log\n`
    text += `${usedPrefix + command} add <groupJid> — Agregar grupo\n`
    text += `${usedPrefix + command} del <groupJid> — Dejar de monitorear\n`
    text += `${usedPrefix + command} list — Ver esta lista`
    return m.reply(text)
  }

  // ── Agregar grupo ──
  if (subCmd === 'add') {
    let gid = args[1]
    if (!gid) return m.reply(`❌ Uso: ${usedPrefix + command} add <groupJid>`)
    if (/^\d+$/.test(gid)) gid += '@g.us'
    MONITORED_GROUPS.add(gid)
    return m.reply(`✅ Grupo *${gid}* agregado al monitoreo.\n\n> ⚠️ Este cambio es temporal (se pierde al reiniciar). Para hacerlo permanente, edita el plugin.`)
  }

  // ── Remover grupo ──
  if (subCmd === 'del' || subCmd === 'rem') {
    let gid = args[1]
    if (!gid) return m.reply(`❌ Uso: ${usedPrefix + command} del <groupJid>`)
    if (/^\d+$/.test(gid)) gid += '@g.us'
    MONITORED_GROUPS.delete(gid)
    return m.reply(`✅ Grupo *${gid}* removido del monitoreo.`)
  }

  // ── Obtener log ──
  if (subCmd === 'get') {
    let gid = args[1]
    if (!gid) {
      // Si no se pasa JID y solo hay 1 grupo, usar ese
      if (MONITORED_GROUPS.size === 1) {
        gid = [...MONITORED_GROUPS][0]
      } else {
        return m.reply(`❌ Uso: ${usedPrefix + command} get <groupJid>`)
      }
    }
    if (/^\d+$/.test(gid)) gid += '@g.us'

    const logPath = getLogPath(gid)
    if (!fs.existsSync(logPath) || fs.statSync(logPath).size === 0) {
      return m.reply(`❌ No hay mensajes recolectados de *${gid}* aún.`)
    }

    const content = fs.readFileSync(logPath)
    const fileName = `log_${jidToNum(gid)}_${Date.now()}.txt`

    await conn.sendMessage(m.chat, {
      document: content,
      mimetype: 'text/plain',
      fileName: fileName,
      caption: `📝 *Log de mensajes*\n📌 Grupo: \`${gid}\`\n📦 Tamaño: ${(content.length / 1024).toFixed(1)} KB`,
    }, { quoted: m })
    return
  }

  // ── Borrar log ──
  if (subCmd === 'clear') {
    let gid = args[1]
    if (!gid) return m.reply(`❌ Uso: ${usedPrefix + command} clear <groupJid>`)
    if (/^\d+$/.test(gid)) gid += '@g.us'

    const logPath = getLogPath(gid)
    if (fs.existsSync(logPath)) {
      fs.unlinkSync(logPath)
      return m.reply(`✅ Log de *${gid}* borrado.`)
    }
    return m.reply(`⚠️ No existe log para *${gid}*.`)
  }

  return m.reply(`❌ Subcomando desconocido. Usa *${usedPrefix + command}* para ver la ayuda.`)
}

handler.help = ['grouplogs', 'msglogs']
handler.tags = ['owner']
handler.command = ['grouplogs', 'msglogs', 'recolectar', 'loglogs']
handler.rowner = true
handler.all = all

export default handler
