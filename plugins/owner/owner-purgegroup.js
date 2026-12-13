import { resolveJid } from '../../src/lib/family-utils.js'

// Grupos predefinidos del owner (mismos que owner-groupmembers.js)
const PRESET_GROUPS = {
  'santuario': '120363405718336826@g.us',
  'familia': '120363410078601876@g.us',
}

// Almacén temporal de confirmaciones pendientes
const pendingPurge = {}

function jidToPhone(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
}

/**
 * Comprueba si un participante del grupo corresponde al bot dado.
 * Compara phone JID, LID y decodeJid para cubrir todos los casos.
 */
function isSameBot(participant, botConn) {
  const botId = botConn.user?.id
  const botJid = botConn.user?.jid
  const botLid = botConn.user?.lid

  // Recopilar todos los identificadores conocidos del bot
  const botIds = new Set()
  if (botId) botIds.add(jidToPhone(botId))
  if (botJid) botIds.add(jidToPhone(botJid))
  if (botLid) botIds.add(jidToPhone(botLid))

  // Si el bot tiene decodeJid, intentar decodificar su propio id
  if (botConn.decodeJid && botId) {
    try {
      const decoded = botConn.decodeJid(botId)
      if (decoded) botIds.add(jidToPhone(decoded))
    } catch {}
  }

  // Recopilar todos los identificadores del participante
  const pIds = new Set()
  if (participant.id) pIds.add(jidToPhone(participant.id))
  if (participant.lid) pIds.add(jidToPhone(participant.lid))

  // Comparar: si algún id del bot coincide con algún id del participante
  for (const bid of botIds) {
    if (bid && pIds.has(bid)) return true
  }
  return false
}

/**
 * Busca qué conexión (bot principal o subbot) es admin en el grupo.
 * Retorna { adminConn, metadata, botJid, label } o con adminConn=null si ninguno es admin.
 */
async function findAdminConn(conn, groupJid) {
  // 1) Intentar con el bot principal
  try {
    const metadata = await conn.groupMetadata(groupJid)
    const isAdmin = metadata.participants.some(p =>
      isSameBot(p, conn) && (p.admin === 'admin' || p.admin === 'superadmin')
    )
    if (isAdmin) {
      const botJid = conn.user?.jid || conn.user?.id
      return { adminConn: conn, metadata, botJid, label: 'Bot principal' }
    }
  } catch {}

  // 2) Intentar con los subbots
  if (global.conns && global.conns.length > 0) {
    for (let i = 0; i < global.conns.length; i++) {
      const subbot = global.conns[i]
      if (!subbot || !subbot.user || subbot.ws?.socket?.readyState !== 1) continue

      try {
        const metadata = await subbot.groupMetadata(groupJid)
        const isAdmin = metadata.participants.some(p =>
          isSameBot(p, subbot) && (p.admin === 'admin' || p.admin === 'superadmin')
        )
        if (isAdmin) {
          const botJid = subbot._sessionJid || subbot.user?.jid || subbot.user?.id
          const botNum = jidToPhone(botJid)
          return { adminConn: subbot, metadata, botJid, label: `Subbot @${botNum}` }
        }
      } catch { continue }
    }
  }

  // 3) Ninguno es admin — intentar al menos obtener metadata para informar
  let metadata = null
  try { metadata = await conn.groupMetadata(groupJid) } catch {}
  if (!metadata && global.conns) {
    for (const subbot of global.conns) {
      if (!subbot || !subbot.user || subbot.ws?.socket?.readyState !== 1) continue
      try { metadata = await subbot.groupMetadata(groupJid); break } catch { continue }
    }
  }

  return { adminConn: null, metadata, botJid: null, label: null }
}

let handler = async (m, { conn, args, usedPrefix, command }) => {
  let groupJid = null
  const isConfirm = command === 'sípurgar' || command === 'sipurgar' || command === 'confirmpurge'

  // ── Confirmación de purga pendiente ──
  if (isConfirm) {
    const senderKey = m.sender
    const pending = pendingPurge[senderKey]
    if (!pending || Date.now() - pending.timestamp > 60000) {
      delete pendingPurge[senderKey]
      return m.reply('❌ No hay ninguna purga pendiente o ya expiró (60s). Usa el comando de purga de nuevo.')
    }

    groupJid = pending.groupJid
    const groupName = pending.groupName

    // Re-buscar conexión admin (por si cambió algo)
    const result = await findAdminConn(conn, groupJid)
    if (!result.adminConn) {
      delete pendingPurge[senderKey]
      return m.reply(`❌ Ya ningún bot/subbot tiene admin en el grupo *${groupName}*.`)
    }

    const { adminConn, metadata, label } = result
    const adminBotNum = jidToPhone(result.botJid)
    const participants = metadata.participants || []

    // Filtrar: no expulsar al creador del grupo (superadmin) ni al bot que ejecuta
    const toKick = participants.filter(p => {
      if (p.admin === 'superadmin') return false
      if (isSameBot(p, adminConn)) return false
      return true
    })

    if (toKick.length === 0) {
      delete pendingPurge[senderKey]
      return m.reply(`⚠️ No hay miembros para expulsar en *${groupName}*. Solo quedan el creador y el bot.`)
    }

    await conn.reply(m.chat, `🔥 *PURGA INICIADA*\n\n📌 *Grupo:* ${groupName}\n🤖 *Ejecutando con:* ${label}\n👤 *Expulsando:* ${toKick.length} miembros\n\n⏳ Esto puede tomar un momento...`, m)

    let kicked = 0
    let failed = 0
    const errors = []

    for (const p of toKick) {
      try {
        await adminConn.groupParticipantsUpdate(groupJid, [p.id], 'remove')
        kicked++
        // Pausa anti rate-limit (1.5s entre cada kick)
        await new Promise(r => setTimeout(r, 1500))
      } catch (e) {
        failed++
        const num = jidToPhone(p.id)
        errors.push(`@${num}`)
      }
    }

    delete pendingPurge[senderKey]

    let resultText = `✅ *PURGA COMPLETADA*\n\n`
    resultText += `📌 *Grupo:* ${groupName}\n`
    resultText += `✔️ *Expulsados:* ${kicked}\n`
    if (failed > 0) {
      resultText += `❌ *Fallidos:* ${failed}\n`
      resultText += `⚠️ *No se pudo expulsar a:* ${errors.join(', ')}\n`
    }

    return conn.reply(m.chat, resultText, m)
  }

  // ── Comando principal: solicitar purga ──

  // Resolver el grupo
  if (args[0] && PRESET_GROUPS[args[0].toLowerCase()]) {
    groupJid = PRESET_GROUPS[args[0].toLowerCase()]
  } else if (args[0] && args[0].endsWith('@g.us')) {
    groupJid = args[0]
  } else if (args[0] && /^\d+$/.test(args[0])) {
    groupJid = args[0] + '@g.us'
  } else {
    let helpText = `🔥 *PURGAR GRUPO — Eliminar todos los miembros*\n\n`
    helpText += `⚙️ *Uso:*\n`
    helpText += `${usedPrefix + command} <groupJid>\n`
    helpText += `${usedPrefix + command} <alias>\n\n`
    helpText += `📋 *Alias disponibles:*\n`
    for (const [alias, jid] of Object.entries(PRESET_GROUPS)) {
      helpText += `  • *${alias}* → ${jid}\n`
    }
    helpText += `\n📌 *Ejemplo:*\n`
    helpText += `${usedPrefix + command} santuario\n`
    helpText += `${usedPrefix + command} 120363405718336826@g.us\n\n`
    helpText += `> ⚠️ *Este comando expulsará a TODOS los miembros no-admin del grupo.*`
    return m.reply(helpText)
  }

  await m.reply('⏳ Verificando permisos en el grupo...')

  const result = await findAdminConn(conn, groupJid)
  const { adminConn, metadata, label } = result

  if (!metadata) {
    return m.reply(`❌ No se pudo acceder al grupo.\n\nAsegúrate de que el bot o algún subbot esté dentro del grupo:\n*${groupJid}*`)
  }

  const groupName = metadata.subject || 'Sin nombre'
  const participants = metadata.participants || []

  if (!adminConn) {
    // Listar qué bots están en el grupo pero sin admin
    let botsInGroup = []
    const botMainJid = conn.user?.jid || conn.user?.id
    if (botMainJid) {
      const botNum = jidToPhone(botMainJid)
      const inGroup = participants.some(p => jidToPhone(p.id) === botNum)
      if (inGroup) botsInGroup.push(`Bot principal (@${botNum})`)
    }
    if (global.conns) {
      for (const subbot of global.conns) {
        if (!subbot?.user) continue
        const sJid = subbot._sessionJid || subbot.user?.jid || subbot.user?.id
        if (!sJid) continue
        const sNum = jidToPhone(sJid)
        const inGroup = participants.some(p => jidToPhone(p.id) === sNum)
        if (inGroup) botsInGroup.push(`Subbot (@${sNum})`)
      }
    }

    let errMsg = `❌ *Ningún bot/subbot tiene admin en el grupo.*\n\n`
    errMsg += `📌 *Grupo:* ${groupName}\n`
    errMsg += `🆔 *ID:* ${groupJid}\n\n`
    if (botsInGroup.length > 0) {
      errMsg += `🤖 *Bots en el grupo (sin admin):*\n`
      errMsg += botsInGroup.map(b => `  • ${b}`).join('\n')
      errMsg += `\n\n> 💡 Promueve a alguno de estos bots como admin para poder purgar.`
    } else {
      errMsg += `> ⚠️ Ningún bot/subbot está dentro de este grupo.`
    }
    return m.reply(errMsg)
  }

  // Admin encontrado — mostrar resumen y pedir confirmación
  const toKick = participants.filter(p => {
    if (p.admin === 'superadmin') return false
    if (isSameBot(p, adminConn)) return false
    return true
  })

  const protected_ = participants.filter(p => p.admin === 'superadmin' || isSameBot(p, adminConn))

  if (toKick.length === 0) {
    return m.reply(`⚠️ No hay miembros para expulsar en *${groupName}*.\nSolo quedan el creador y el bot.`)
  }

  // Guardar confirmación pendiente
  pendingPurge[m.sender] = {
    groupJid,
    groupName,
    timestamp: Date.now(),
  }

  let confirmText = `🔥 *¿CONFIRMAR PURGA?*\n\n`
  confirmText += `📌 *Grupo:* ${groupName}\n`
  confirmText += `🆔 *ID:* ${groupJid}\n`
  confirmText += `🤖 *Ejecutará:* ${label}\n\n`
  confirmText += `👤 *Miembros a expulsar:* ${toKick.length} (incluyendo admins)\n`
  confirmText += `🛡️ *Protegidos:* ${protected_.length} (creador + bot)\n\n`
  confirmText += `> ⚠️ *ESTA ACCIÓN ES IRREVERSIBLE*\n\n`
  confirmText += `✅ Escribe *${usedPrefix}sípurgar* para confirmar\n`
  confirmText += `❌ No hagas nada y expirará en 60 segundos`

  await conn.reply(m.chat, confirmText, m)
}

handler.help = ['purgar', 'purgegroup']
handler.tags = ['owner']
handler.command = ['purgar', 'purgegroup', 'limpiargrupo', 'kickall', 'sípurgar', 'sipurgar', 'confirmpurge']
handler.rowner = true

export default handler
