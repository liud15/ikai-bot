/**
 * Fijar / Desfijar — Fija o desfija mensajes en grupos
 * Responde a un mensaje con .fijar para fijarlo o .desfijar para desfijarlo.
 * Requiere que tanto el usuario como el bot sean admin del grupo.
 * 
 * Baileys usa internamente:
 *   sendMessage(jid, { pin: key, type: 1|2, time: segundos })
 *   con additionalAttributes.edit = '2'
 */

let handler = async (m, { conn, command, text, usedPrefix }) => {
    if (!m.quoted) {
        return m.reply(
            `❌ *Debes responder a un mensaje para ${command.startsWith('desfijar') ? 'desfijarlo' : 'fijarlo'}*\n\n` +
            `Ejemplo: Desliza un mensaje → responde con *${usedPrefix + command}*\n\n` +
            `*Duración (solo para fijar):*\n` +
            `▸ ${usedPrefix}fijar — 24 horas (por defecto)\n` +
            `▸ ${usedPrefix}fijar 7 — 7 días\n` +
            `▸ ${usedPrefix}fijar 30 — 30 días`
        );
    }

    const isPinning = !command.startsWith('desfijar');

    // Parsear duración en segundos (solo para fijar)
    let durationSecs = 86400; // 24h por defecto
    if (isPinning && text) {
        const days = parseInt(text);
        if (days === 7) durationSecs = 604800;
        else if (days === 30) durationSecs = 2592000;
        else if (days === 1 || days === 24) durationSecs = 86400;
    }

    const durationLabel = durationSecs === 86400 ? '24 horas' 
        : durationSecs === 604800 ? '7 días' 
        : '30 días';

    try {
        await conn.sendMessage(m.chat, {
            pin: m.quoted.vM.key,
            type: isPinning ? 1 : 2,
            time: durationSecs
        });

        await conn.sendMessage(m.chat, { react: { text: isPinning ? '📌' : '📍', key: m.key } });

        if (isPinning) {
            await m.reply(`📌 *Mensaje fijado por ${durationLabel}*`);
        }
    } catch (err) {
        console.error('[Pin] Error:', err);
        await m.reply(`❌ *Error al ${isPinning ? 'fijar' : 'desfijar'} el mensaje*\n\n_Verifica que el bot sea admin del grupo._`);
    }
};

handler.help = ['fijar', 'desfijar'];
handler.tags = ['group'];
handler.command = ['fijar', 'fijarmsg', 'desfijar', 'desfijarmsg'];
handler.group = true;
handler.admin = true;
handler.botAdmin = true;

export default handler;
