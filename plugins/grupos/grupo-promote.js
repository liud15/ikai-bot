import { resolveJid } from '../../src/lib/family-utils.js'

var handler = async (m, { conn, usedPrefix, command, text }) => {

    // Obtener el usuario destino directamente del JID (ya resuelto por el handler)
    const rawUser = m.mentionedJid?.[0] || m.quoted?.sender

    if (!rawUser) {
        return conn.reply(m.chat, `Debes mencionar o responder el mensaje del usuario que quieres promover a admin.`, m)
    }

    try {
        const user = await resolveJid(rawUser, m) || rawUser;
        const num = user.split('@')[0].split(':')[0].replace(/\D/g, '');
        const mentionJid = user.includes('@lid') ? `${num}@lid` : `${num}@s.whatsapp.net`;

        await conn.groupParticipantsUpdate(m.chat, [rawUser], 'promote')
        conn.reply(m.chat, `✅ @${num} fue promovido a administrador.`, m, { mentions: [mentionJid] })
    } catch (e) {
        conn.reply(m.chat, `❌ No se pudo promover al usuario.`, m)
    }

}

handler.help = ['promote']
handler.tags = ['grupo']
handler.command = ['promote', 'darpija', 'promover']
handler.group = true
handler.admin = true
handler.botAdmin = true
handler.fail = null

export default handler