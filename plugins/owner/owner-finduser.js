function jidToNum(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
}

let handler = async (m, { conn, args, usedPrefix, command }) => {
  if (!args[0] && !(m.mentionedJid && m.mentionedJid[0])) {
    let helpText = `🔍 *BUSCAR USUARIO EN GRUPOS*\n\n`
    helpText += `⚙️ *Uso:*\n`
    helpText += `${usedPrefix + command} <LID>\n\n`
    helpText += `📌 *Ejemplo:*\n`
    helpText += `${usedPrefix + command} 201404622884960`
    return m.reply(helpText)
  }

  let searchInput = m.mentionedJid?.[0] || args[0]
  const searchNum = jidToNum(searchInput)

  if (!searchNum) {
    return m.reply('❌ No se pudo extraer un LID válido.')
  }

  await m.reply(`🔍 Buscando *${searchNum}* en todos los grupos...\n⏳ Espera un momento.`)

  const foundGroups = []
  const processedGroups = new Set()

  async function searchInConn(botConn, sourceLabel) {
    try {
      const groups = await botConn.groupFetchAllParticipating()
      for (const group of Object.values(groups)) {
        if (processedGroups.has(group.id)) continue
        for (const p of (group.participants || [])) {
          if (jidToNum(p.id) === searchNum || (p.lid && jidToNum(p.lid) === searchNum)) {
            processedGroups.add(group.id)
            foundGroups.push({
              groupName: group.subject || 'Sin nombre',
              groupJid: group.id,
              source: sourceLabel,
            })
            break
          }
        }
      }
    } catch {}
  }

  // Bot principal
  await searchInConn(conn, 'Bot principal')

  // Subbots
  if (global.conns?.length > 0) {
    for (let i = 0; i < global.conns.length; i++) {
      const subbot = global.conns[i]
      if (!subbot?.user || subbot.ws?.socket?.readyState !== 1) continue
      const sNum = jidToNum(subbot._sessionJid || subbot.user?.jid || subbot.user?.id)
      await searchInConn(subbot, `Subbot @${sNum}`)
      if (i < global.conns.length - 1) await new Promise(r => setTimeout(r, 3000))
    }
  }

  if (foundGroups.length === 0) {
    return m.reply(`❌ No se encontró *${searchNum}* en ningún grupo.`)
  }

  let text = `🔍 *RESULTADO DE BÚSQUEDA*\n\n`
  text += `👤 *LID:* ${searchNum}\n`
  text += `📊 *Encontrado en:* ${foundGroups.length} grupo(s)\n\n`

  for (let i = 0; i < foundGroups.length; i++) {
    const g = foundGroups[i]
    text += `*${i + 1}.* ${g.groupName}\n`
    text += `   🆔 \`${g.groupJid}\`\n`
    text += `   🤖 ${g.source}\n\n`
  }

  await conn.reply(m.chat, text, m)
}

handler.help = ['finduser', 'buscarusuario']
handler.tags = ['owner']
handler.command = ['finduser', 'buscarusuario', 'whereis', 'dondeesta', 'buscarengrupos']
handler.rowner = true

export default handler
