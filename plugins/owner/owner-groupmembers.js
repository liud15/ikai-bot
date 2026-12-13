import { resolveJid } from '../../src/lib/family-utils.js'

// Grupos predefinidos del owner
const PRESET_GROUPS = {
  'santuario': '120363405718336826@g.us',
  'familia': '120363410078601876@g.us',
}

let handler = async (m, { conn, args, usedPrefix, command }) => {
  let groupJid = null

  // 1) Si se pasa un alias predefinido
  if (args[0] && PRESET_GROUPS[args[0].toLowerCase()]) {
    groupJid = PRESET_GROUPS[args[0].toLowerCase()]
  }
  // 2) Si se pasa un JID directamente (con @g.us)
  else if (args[0] && args[0].endsWith('@g.us')) {
    groupJid = args[0]
  }
  // 3) Si se pasa solo el número del grupo (sin @g.us)
  else if (args[0] && /^\d+$/.test(args[0])) {
    groupJid = args[0] + '@g.us'
  }
  // 4) Sin argumentos: mostrar ayuda con los grupos predefinidos
  else {
    let helpText = `⚙️ *USO DEL COMANDO*\n\n`
    helpText += `${usedPrefix + command} <groupJid>\n`
    helpText += `${usedPrefix + command} <alias>\n\n`
    helpText += `📋 *Alias disponibles:*\n`
    for (const [alias, jid] of Object.entries(PRESET_GROUPS)) {
      helpText += `  • *${alias}* → ${jid}\n`
    }
    helpText += `\n📌 *Ejemplo:*\n`
    helpText += `${usedPrefix + command} santuario\n`
    helpText += `${usedPrefix + command} 120363405718336826@g.us`
    return m.reply(helpText)
  }

  await m.reply('⏳ Obteniendo la lista de integrantes...')

  // Intentar obtener metadata del grupo con el bot principal
  let metadata = null
  let usedConn = conn

  try {
    metadata = await conn.groupMetadata(groupJid)
  } catch {
    // Si falla, intentar con los subbots
    if (global.conns && global.conns.length > 0) {
      for (const subbot of global.conns) {
        if (!subbot || !subbot.user || subbot.ws?.socket?.readyState !== 1) continue
        try {
          metadata = await subbot.groupMetadata(groupJid)
          usedConn = subbot
          break
        } catch { continue }
      }
    }
  }

  if (!metadata) {
    return m.reply(`❌ No se pudo obtener la información del grupo.\n\nAsegúrate de que el bot o algún subbot esté dentro del grupo:\n*${groupJid}*`)
  }

  const participants = metadata.participants || []
  const groupName = metadata.subject || 'Sin nombre'

  let text = `👥 *INTEGRANTES DEL GRUPO*\n\n`
  text += `📌 *Grupo:* ${groupName}\n`
  text += `🆔 *ID:* ${groupJid}\n`
  text += `👤 *Total:* ${participants.length} miembros\n\n`

  let mentions = []

  for (let i = 0; i < participants.length; i++) {
    const p = participants[i]
    const rawId = p.id || p.jid
    if (!rawId) continue

    const resolved = await resolveJid(rawId, m) || rawId
    const num = resolved.split('@')[0].split(':')[0].replace(/\D/g, '')

    // Determinar rol
    let role = ''
    if (p.admin === 'superadmin') role = ' 👑'
    else if (p.admin === 'admin') role = ' ⚡'

    text += `${i + 1}. @${num}${role}\n`

    if (num) {
      mentions.push(resolved.includes('@lid') ? `${num}@lid` : `${num}@s.whatsapp.net`)
    }
  }

  text += `\n👑 = Creador | ⚡ = Admin`

  await conn.sendMessage(m.chat, { text, mentions }, { quoted: m })
}

handler.help = ['groupmembers', 'listagrupo']
handler.tags = ['owner']
handler.command = ['groupmembers', 'listagrupo', 'miembrosgrupo', 'integrantes', 'gmembers']
handler.rowner = true

export default handler
