// ╔═════════════════════════════════════════════════════════════╗
// ║          owner-diagnose.js (Diagnóstico de grupo)          ║
// ║  Muestra por qué el bot no responde en un grupo/usuario    ║
// ╚═════════════════════════════════════════════════════════════╝

let handler = async (m, { conn, args, usedPrefix, command }) => {
    const chatId = m.isGroup ? m.chat : (args[0] || m.chat)
    const chat = global.db.data.chats[chatId] || {}
    
    let report = `*✿ DIAGNÓSTICO DE GRUPO (｡•́‿•̀｡)*\n\n`
    report += `✐ *Grupo:* ${chatId}\n\n`
    
    // ── Estado del grupo ──
    report += `*⌲ Estado del grupo:*\n`
    report += `  ▸ isBanned: ${chat.isBanned ? '⚠️ *SÍ* (usa .unbanchat)' : '✓ No'}\n`
    report += `  ▸ modoadmin: ${chat.modoadmin ? '⚠️ *SÍ* (solo admins)' : '✓ No'}\n`
    report += `  ▸ antiLag: ${chat.antiLag ? `⚠️ *SÍ* (per: ${JSON.stringify(chat.per || [])})` : '✓ No'}\n`
    const primaryKind = chat.primaryBotManual ? ' (fijo manual)' : (chat._primaryBotTs ? ' (temporal 30m)' : '')
    report += `  ▸ primaryBot: ${chat.primaryBot ? `⚠️ *${chat.primaryBot}*${primaryKind}` : '✓ No asignado'}\n`
    if (chat._primaryBotTs) {
        const age = ((Date.now() - chat._primaryBotTs) / 60000).toFixed(1)
        report += `  ▸ primaryBot edad: ${age} minutos\n`
    }
    report += `\n`
    
    // ── Usuarios baneados en este grupo ──
    if (m.isGroup) {
        report += `*⌲ Usuarios baneados (globalmente):*\n`
        const groupMetadata = global.groupMetadataCache?.get(chatId)
        const participants = groupMetadata?.participants || []
        let bannedCount = 0
        let bannedList = ''
        
        for (const p of participants) {
            const jid = p.id || p.jid
            if (!jid) continue
            const userData = global.db.data.users[jid]
            if (userData?.banned) {
                bannedCount++
                const reason = userData.bannedReason || 'Sin motivo'
                const bannedAt = userData.bannedAt ? new Date(userData.bannedAt).toLocaleString() : 'desconocido'
                bannedList += `  ▸ @${jid.split('@')[0]} — ${reason} (desde: ${bannedAt})\n`
            }
        }
        
        if (bannedCount === 0) {
            report += `  ✓ Ninguno\n`
        } else {
            report += `  ⚠️ *${bannedCount} usuario(s) baneados:*\n${bannedList}`
            report += `\n  💡 Usa *.unbanuser @usuario* para desbanear\n`
        }
        report += `\n`
        
        // ── Usuarios silenciados (mutedUsers) ──
        if (Array.isArray(chat.mutedUsers) && chat.mutedUsers.length > 0) {
            report += `*⌲ Usuarios silenciados (mutedUsers):*\n`
            for (const jid of chat.mutedUsers) {
                report += `  ▸ @${jid.split('@')[0]}\n`
            }
            report += `\n`
        }
    }
    
    // ── Sub-bots activos ──
    const allConns = [global.conn, ...(global.conns || [])].filter(c => c?.user)
    report += `*⌲ Bots activos: ${allConns.length}*\n`
    for (const c of allConns) {
        const jid = c.user?.jid || c.user?.id || '?'
        const rs = c?.ws?.socket?.readyState ?? c?.ws?.readyState
        const status = rs === 1 ? '✓ Conectado' : '✗ Desconectado'
        report += `  ▸ ${jid.split('@')[0].split(':')[0]} — ${status}\n`
    }
    report += `\n`
    
    // ── bannedGroups ──
    if (global.bannedGroups?.has(chatId)) {
        report += `⚠️ *Este grupo está en bannedGroups (vetado). Usa .bangroup del para quitarlo.*\n\n`
    }

    // ── Metadata del grupo ──
    const cachedMeta = global.groupMetadataCache?.get(chatId)
    report += `*⌲ Caché de metadata:* ${cachedMeta ? `✓ (${cachedMeta.participants?.length || 0} participantes)` : '✗ NO en caché'}\n`
    
    // ── Resumen ──
    const issues = []
    if (chat.isBanned) issues.push('`.unbanchat` para desactivar isBanned')
    if (chat.modoadmin) issues.push('`.modoadmin off` para desactivar')
    if (chat.antiLag && (!chat.per || chat.per.length === 0)) issues.push('antiLag activo sin bots en lista `per`')
    if (chat.primaryBot) issues.push('primaryBot asignado (se auto-limpia en 30min)')
    if (bannedCount > 0) issues.push(`${bannedCount} usuario(s) baneados — usa .unbanuser`)
    
    if (issues.length > 0) {
        report += `\n*⚠️ PROBLEMAS ENCONTRADOS:*\n`
        for (const issue of issues) {
            report += `  🔴 ${issue}\n`
        }
    } else {
        report += `\n✅ *No se encontraron problemas visibles.*`
    }
    
    const mentions = [...(report.matchAll(/@(\d+)/g))].map(m => m[1] + '@s.whatsapp.net')
    await conn.reply(m.chat, report, m, { mentions })
}

handler.help = ['diagnose', 'diagnostico']
handler.tags = ['owner']
handler.command = /^(diagnos(e|tico)|checkgroup|checkgrupo)$/i
handler.rowner = true

export default handler
