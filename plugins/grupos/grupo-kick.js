import { resolveJid } from '../../src/lib/family-utils.js';

var handler = async (m, { conn, participants, usedPrefix, command }) => {
    if (!m.mentionedJid[0] && !m.quoted) {
        return conn.reply(m.chat, `❍ Debes mencionar a un usuario para poder expulsarlo del grupo.`, m);
    }

    let rawUser = m.mentionedJid[0] ? m.mentionedJid[0] : m.quoted.sender;

    const groupInfo = await conn.groupMetadata(m.chat).catch(_ => null);
    const ownerGroup = groupInfo?.owner || m.chat.split`-`[0] + '@s.whatsapp.net';
    const ownerBotJids = global.owner
        .map(v => Array.isArray(v) ? v[0] : v)
        .map(v => String(v || '').trim())
        .filter(Boolean)
        .map(v => v.endsWith('@lid') || v.endsWith('@s.whatsapp.net') ? v : v.replace(/[^0-9]/g, '') + '@s.whatsapp.net');

    if (rawUser === conn.user.jid) {
        return conn.reply(m.chat, `✧ No puedo eliminar el bot del grupo.`, m);
    }

    if (rawUser === ownerGroup) {
        return conn.reply(m.chat, `✧ No puedo eliminar al propietario del grupo.`, m);
    }

    if (ownerBotJids.includes(rawUser)) {
        return conn.reply(m.chat, `✧ No puedo eliminar al propietario del bot.`, m);
    }

    await conn.groupParticipantsUpdate(m.chat, [rawUser], 'remove');

    const user = await resolveJid(rawUser, m) || rawUser;
    const num = user.split('@')[0].split(':')[0].replace(/\D/g, '');
    const mentionJid = user.includes('@lid') ? `${num}@lid` : `${num}@s.whatsapp.net`;

    conn.reply(m.chat, `❍ Un Admin acabó de eliminar a @${num} del grupo.`, m, { mentions: [mentionJid] });
};

handler.help = ['kick'];
handler.tags = ['grupo'];
handler.command = ['kick','echar','hechar','sacar','ban'];
handler.admin = true;
handler.group = true;
handler.botAdmin = true;

export default handler;
