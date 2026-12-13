import ws from 'ws';
import { tr } from '../../lib/_checkLang.js';
import { areJidsSameUser } from 'baileys';
import { resolveJid } from '../../src/lib/family-utils.js';

let handler = async (m, { conn, usedPrefix, args, command }) => {
    let chat = global.db.data.chats[m.chat];
    if (!chat) {
        global.db.data.chats[m.chat] = {};
        chat = global.db.data.chats[m.chat];
    }

    const input = args[0]?.trim().toLowerCase();

    // ── Opción: Desactivar / Resetear bot primario ──────────────────────────
    if (input === 'off' || input === 'del' || input === 'delete' || input === 'reset' || input === 'desactivar' || input === '0') {
        if (!chat.primaryBot) {
            return m.reply('《✧》 El modo *bot primario* ya estaba desactivado en este grupo.');
        }
        delete chat.primaryBot;
        delete chat.primaryBotManual;
        return m.reply('✅ *Modo Bot Primario Desactivado*\n\n> ✦ Ahora todos los bots conectados en el grupo podrán responder a los comandos.');
    }

    // ── Obtener todos los bots conectados y activos ─────────────────────────
    const activeBots = [global.conn, ...(global.conns || [])]
        .filter(c => c && c.user && (c.ws?.socket?.readyState ?? c.ws?.readyState) === ws.OPEN && !c._isClosed && !c._reconnecting);

    if (activeBots.length === 0) {
        return m.reply(await tr('❌ No hay bots activos conectados en este momento.'));
    }

    // Resolver identidades reales (PN) de cada bot activo para soporte LID
    const botsInfo = [];
    for (const c of activeBots) {
        const rawJid = c.user?.jid || c.user?.id || c.user?.lid || "";
        const resolved = await resolveJid(rawJid, m) || rawJid;
        const num = resolved.split('@')[0].split(':')[0].replace(/\D/g, '');
        const cleanJid = resolved.includes('@lid') ? `${num}@lid` : `${num}@s.whatsapp.net`;
        botsInfo.push({
            conn: c,
            rawJid,
            resolved,
            num,
            cleanJid,
            display: `@${num}`
        });
    }

    const matchesPrimary = (b, storedPrimary, resPrimary, primaryNum) => {
        if (!storedPrimary) return false;
        if (b.cleanJid === storedPrimary || b.resolved === storedPrimary || b.rawJid === storedPrimary) return true;
        if (resPrimary && (b.cleanJid === resPrimary || b.resolved === resPrimary || b.rawJid === resPrimary)) return true;
        if (primaryNum && b.num === primaryNum) return true;
        try {
            return areJidsSameUser(b.cleanJid, storedPrimary)
                || areJidsSameUser(b.rawJid, storedPrimary)
                || (resPrimary ? areJidsSameUser(b.cleanJid, resPrimary) : false);
        } catch {
            return false;
        }
    };

    // ── Si no especifica argumento ni responde/menciona: Mostrar Menú ───────
    if (!input && !m.quoted && (!m.mentionedJid || !m.mentionedJid.length)) {
        let currentDisplay = "Ninguno (todos responden)";
        let resPrimary = '';
        let primaryNum = '';
        if (chat.primaryBot) {
            resPrimary = await resolveJid(chat.primaryBot, m) || chat.primaryBot;
            primaryNum = resPrimary.split('@')[0].split(':')[0].replace(/\D/g, '');
            currentDisplay = `@${primaryNum}`;
        }

        let msg = `*✿ Configuración de Bot Primario (｡•́‿•̀｡)*\n\n`;
        msg += `✐ *Primario actual ›* ${currentDisplay}\n\n`;
        msg += `✎ *Bots activos conectados:*\n`;
        botsInfo.forEach((b, i) => {
            const isCurr = matchesPrimary(b, chat.primaryBot, resPrimary, primaryNum);
            msg += `> *${i + 1}.* @${b.num} ${isCurr ? ' *(Actual)*' : ''}\n`;
        });
        msg += `\n✦ *Para asignar un bot primario usa:*\n`;
        msg += `> » *${usedPrefix}setprimary @mención*\n`;
        msg += `> » *${usedPrefix}setprimary <número/índice>*\n`;
        msg += `> » *O responde a un mensaje del bot con ${usedPrefix}setprimary*\n\n`;
        msg += `✦ *Para desactivar y que todos respondan:*\n`;
        msg += `> » *${usedPrefix}setprimary off*`;

        const mentions = botsInfo.map(b => b.cleanJid);
        if (chat.primaryBot && primaryNum) {
            const domain = resPrimary.includes('@lid') ? '@lid' : '@s.whatsapp.net';
            const cleanPrimary = `${primaryNum}${domain}`;
            if (!mentions.includes(cleanPrimary)) {
                mentions.push(cleanPrimary);
            }
        }
        return conn.sendMessage(m.chat, { text: msg, mentions: [...new Set(mentions)] }, { quoted: m });
    }

    // ── Determinar cuál bot es el target (por mención, cita o número) ──────
    let targetRaw = m.mentionedJid?.[0] || m.quoted?.sender || null;

    if (!targetRaw && input) {
        // Verificar si escribió el índice de la lista (ej: "1" o "2")
        const idx = parseInt(input) - 1;
        if (!isNaN(idx) && botsInfo[idx] && input.length <= 2) {
            targetRaw = botsInfo[idx].resolved;
        } else {
            const numClean = input.replace(/[^0-9]/g, '');
            if (numClean) {
                targetRaw = `${numClean}@s.whatsapp.net`;
            }
        }
    }

    if (!targetRaw) {
        return m.reply(await tr('El número/mención proporcionado no es válido. Asegúrate de etiquetar, responder a un mensaje de un bot o escribir su número.'));
    }

    const targetResolved = await resolveJid(targetRaw, m) || targetRaw;
    const targetNum = targetResolved.split('@')[0].split(':')[0].replace(/\D/g, '');

    // Buscar si ese target corresponde a alguno de los bots activos comparando JID/LID
    let matchedBot = null;
    for (const b of botsInfo) {
        if (b.resolved === targetResolved || b.num === targetNum || b.rawJid === targetRaw) {
            matchedBot = b;
            break;
        }
        try {
            if (areJidsSameUser(b.rawJid, targetRaw) || areJidsSameUser(b.resolved, targetResolved)) {
                matchedBot = b;
                break;
            }
        } catch (e) {}
    }

    if (!matchedBot) {
        let msg = await tr(`El usuario @${targetNum} no es un bot activo o no se encuentra conectado actualmente.\n\n`);
        msg += `*Bots disponibles conectados:*\n${botsInfo.map(b => `> @${b.num}`).join('\n')}`;
        const mentions = [...botsInfo.map(b => b.cleanJid), targetResolved.includes('@lid') ? `${targetNum}@lid` : `${targetNum}@s.whatsapp.net`];
        return conn.sendMessage(m.chat, { text: msg, mentions: [...new Set(mentions)] }, { quoted: m });
    }

    // Guardar el bot primario como JID real normalizado (@s.whatsapp.net o LID unificado)
    chat.primaryBot = matchedBot.cleanJid;
    chat.primaryBotManual = true;

    return conn.sendMessage(m.chat, {
        text: `✅ ${await tr("¡Éxito!")}\n\nEl bot @${matchedBot.num} ${await tr("ha sido establecido como primario en este grupo.\n\n> ✦ Los demás bots conectados actuarán como esclavos y no responderán comandos aquí.")}`,
        mentions: [matchedBot.cleanJid]
    }, { quoted: m });
};

handler.help = ['setprimary <@tag|número|off>'];
handler.tags = ['jadibot'];
handler.command = ['setprimary', 'botprimario'];
handler.group = true;
handler.admin = true;

export default handler;
