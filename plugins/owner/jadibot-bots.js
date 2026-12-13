import ws from 'ws'

// ── Utilidad LID: extrae solo el número de un JID o LID ──────────────────────
// Funciona con: "519...@s.whatsapp.net", "163...@lid", "519...:5@s.whatsapp.net"
// Igual al patrón usado en jadibot-serbot.js (_sessionPhone / subbotPhoneNumber)
function jidToPhone(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '')
}

// Comprueba si un JID de bot coincide con algún participante del grupo,
// buscando la conexión en global.conns para verificar tanto el LID como el PN.
function botInParticipants(botJid, participants = []) {
  // 1) Encontrar la conexión del bot para extraer todos sus posibles IDs
  const mainJid = global.conn?.user?.jid || global.conn?.user?.id || ''
  let botConn = (mainJid && botJid === mainJid) ? global.conn : null
  if (!botConn && global.conns) {
    botConn = global.conns.find(c => 
      c._sessionJid === botJid || 
      c.user?.jid === botJid || 
      (c._sessionPhone && c._sessionPhone === jidToPhone(botJid))
    )
  }

  // Coleccionar todos los IDs conocidos de este bot
  const knownIds = new Set([botJid])
  const knownPhones = new Set([jidToPhone(botJid)])
  
  if (botConn) {
    if (botConn.user?.jid) knownIds.add(botConn.user.jid)
    if (botConn.user?.id) knownIds.add(botConn.user.id.split(':')[0] + '@lid')
    if (botConn.user?.id) knownIds.add(botConn.user.id.split(':')[0] + '@s.whatsapp.net')
    if (botConn._sessionJid) knownIds.add(botConn._sessionJid)
    if (botConn._sessionPhone) knownPhones.add(botConn._sessionPhone)
    
    // Convertir todos los IDs conocidos a teléfonos puros y agregarlos a knownPhones
    for (const id of knownIds) {
       const phone = jidToPhone(id)
       if (phone) knownPhones.add(phone)
    }
  }

  // 2) Comparar contra los participantes del grupo
  return participants.some((p) => {
    // Si coincide el JID directo (ej. ambos son LID o ambos son PN)
    if (knownIds.has(p.id)) return true
    
    const pPhone = jidToPhone(p.id || '')
    if (pPhone && knownPhones.has(pPhone)) return true
    
    // Si Baileys expone phoneNumber
    const pn = p.phoneNumber ? jidToPhone(p.phoneNumber) : ''
    if (pn && knownPhones.has(pn)) return true
    
    // Fallback usando lidmap global (LID -> PN)
    if (p.id && p.id.endsWith('@lid') && global.db?.data?.lidmap) {
       const lidKey = p.id.split('@')[0];
       const mapped = global.db.data.lidmap[lidKey] || global.db.data.lidmap[p.id];
       if (mapped && knownPhones.has(jidToPhone(mapped))) return true;
    }
    
    return false
  })
}

const handler = async (m, { conn, usedPrefix, participants = [] }) => {
  try {
    const mainJid = global.conn?.user?.jid || global.conn?.user?.id || ''
    // Recopilar todos los JIDs de bots activos
    const users = [
      ...(mainJid ? [mainJid] : []),
      ...new Set(
        (global.conns || [])
          .filter((c) => c?.user && c?.ws?.socket && c.ws.socket.readyState !== ws.CLOSED)
          .map((c) => c._sessionJid || c.user?.jid || c.user?.id)
          .filter(Boolean)
      ),
    ]

    function msToUptime(ms) {
      const seg  = Math.floor(ms / 1000)
      const min  = Math.floor(seg / 60)
      const hrs  = Math.floor(min / 60)
      const dias = Math.floor(hrs / 24)
      const parts = []
      if (dias) parts.push(`${dias}d`)
      if (hrs % 24) parts.push(`${hrs % 24}h`)
      if (min % 60) parts.push(`${min % 60}m`)
      if (seg % 60) parts.push(`${seg % 60}s`)
      return parts.join(' ') || '< 1s'
    }

    // Si el array de participants viene vacío (por caché pendiente), forzamos la carga
    let currentParticipants = participants
    if (m.isGroup && (!currentParticipants || currentParticipants.length === 0)) {
      try {
        const meta = await conn.groupMetadata(m.chat)
        if (meta && meta.participants) {
          currentParticipants = meta.participants
        }
      } catch (e) {
        console.error('Error fetching group metadata:', e)
      }
    }

    // Bots que están en este grupo (tolerante a LID)
    const groupBots = m.isGroup
      ? users.filter((jid) => botInParticipants(jid, currentParticipants))
      : users

    // Asegurar que el bot principal esté incluido si es un grupo y él está en él
    if (
      m.isGroup &&
      mainJid &&
      botInParticipants(mainJid, currentParticipants) &&
      !groupBots.includes(mainJid)
    ) {
      groupBots.push(mainJid)
    }

    // El bot actual (el que responde al comando) definitivamente está en el grupo
    if (m.isGroup) {
      const myJid = conn.user?.jid || conn.user?.id || '';
      // Tratar de encontrar el jid en users que coincida con myJid
      const matchedUser = users.find(u => jidToPhone(u) === jidToPhone(myJid));
      if (matchedUser && !groupBots.includes(matchedUser)) {
        groupBots.push(matchedUser);
      }
    }

    // Obtener lista de premium subbots para mostrar el tier
    const premiumNums = Object.keys(global.db?.data?.premiumSubbots || {})

    const botsDetalle = users.length > 0
      ? users.map((jid) => {
          const isMain  = Boolean(mainJid && jid === mainJid)
          const v       = global.conns.find((c) =>
            (c._sessionJid && c._sessionJid === jid) ||
            (c._sessionPhone && c._sessionPhone === jidToPhone(jid)) ||
            c?.user?.jid === jid
          )
          const uptime  = isMain
            ? msToUptime(Date.now() - (global.conn?.uptime || Date.now()))
            : v?.uptime
              ? msToUptime(Date.now() - v.uptime)
              : 'Activo recientemente'
          const num     = jidToPhone(jid)
          const tipo    = isMain ? '🌟 Principal' : '🤖 Sub-Bot'
          const enGrupo = groupBots.includes(jid) ? '✅ En este grupo' : '❌ Fuera del grupo'
          // Determinar tier Free/Premium
          const isPremium = !isMain && premiumNums.some(
            (pn) => pn === num || num.endsWith(pn) || pn.endsWith(num)
          )
          const tier = isMain ? '' : (isPremium ? '\n> Tier: ⭐ Premium' : '\n> Tier: 🆓 Free')
          return `@${num}\n> Tipo: ${tipo}${tier}\n> Estado: ${enGrupo}\n> Online: ${uptime}`
        }).join('\n\n')
      : '😓 No hay bots activos conectados'

    // Contar premium vs free
    const totalPremium = users.filter((jid) => {
      if (mainJid && jid === mainJid) return false
      const num = jidToPhone(jid)
      return premiumNums.some((pn) => pn === num || num.endsWith(pn) || pn.endsWith(num))
    }).length
    const totalFree = users.length - (mainJid ? 1 : 0) - totalPremium

    const mensaje =
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      `*✨ Bots conectados:* ${users.length}\n` +
      `*En este chat:* ${groupBots.length}\n` +
      `*🆓 Free:* ${totalFree} | *⭐ Premium:* ${totalPremium}\n\n` +
      botsDetalle + `\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    // Construir mentions usando solo JIDs @s.whatsapp.net para todos los bots conectados
    const mentions = users.map((jid) => {
      const phone = jidToPhone(jid)
      return phone ? `${phone}@s.whatsapp.net` : jid
    })

    await conn.sendMessage(m.chat, { text: mensaje, mentions }, { quoted: m })
  } catch (error) {
    m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
      `⚠︎ Ocurrió un error.\n> Usa *${usedPrefix}report* para informarlo.\n\n\`\`\`${error.message}\`\`\`\n\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }
}

handler.tags    = ['serbot']
handler.help    = ['botlist']
handler.command = ['botlist', 'listbots', 'listbot', 'bots', 'sockets', 'socket']

handler.group = true

export default handler