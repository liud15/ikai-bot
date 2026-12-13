import { resolveJid } from '../../src/lib/family-utils.js';

let handler = async (m, { conn, participants, groupMetadata }) => {
    // Usar los metadatos frescos en caso de que estén disponibles por la validación
    let meta = groupMetadata;
    try {
        const fresh = await conn.groupMetadata(m.chat);
        if (fresh) meta = fresh;
    } catch {}

    const admins = meta.participants.filter(p => p.admin === 'admin' || p.admin === 'superadmin');

    let text = `👑 *ADMINISTRADORES DEL GRUPO*\n\n`;
    text += `*Grupo:* ${meta.subject || 'Desconocido'}\n`;
    text += `*Total de admins:* ${admins.length}\n\n`;

    let mentions = [];
    for (let i = 0; i < admins.length; i++) {
        const admin = admins[i];
        const rawId = admin.id || admin.jid;
        if (rawId) {
            const resolved = await resolveJid(rawId, m) || rawId;
            const num = resolved.split('@')[0].split(':')[0].replace(/\D/g, '');
            text += `${i + 1}. @${num}\n`;
            if (num) mentions.push(resolved.includes('@lid') ? `${num}@lid` : `${num}@s.whatsapp.net`);
        }
    }

    text += `\n> *Nota:* Bot programado para administrar el grupo.`;

    await conn.sendMessage(m.chat, { text, mentions }, { quoted: m });
};

handler.help = ['admin', 'admins'];
handler.tags = ['grupo'];
handler.command = ['admin', 'admins', 'listadmin', 'listaadmin'];
handler.group = true;

export default handler;
