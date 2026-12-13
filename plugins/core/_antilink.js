let linkRegex = /chat\.whatsapp\.com\/([0-9A-Za-z]+)/gi;
let linkRegex1 = /whatsapp\.com\/channel\/([0-9A-Za-z]+)/gi;

/**
 * Verifica si el bot es admin obteniendo metadatos frescos directamente de WhatsApp.
 * Se usa como fallback cuando el caché de participantes está vacío.
 */
async function verifyBotAdmin(conn, chatId) {
    try {
        const freshMeta = await conn.groupMetadata(chatId);
        if (!freshMeta?.participants) return false;

        // Actualizar cachés para que mensajes futuros no tengan el mismo problema
        global.groupMetadataCache?.set(chatId, freshMeta);
        if (conn.chats?.[chatId]) conn.chats[chatId].metadata = freshMeta;

        const botRaw = (conn.user?.jid || conn.user?.id || '').split('@')[0].split(':')[0];
        if (!botRaw) return false;

        const botParticipant = freshMeta.participants.find(p => {
            const pNum = (p.id || '').split('@')[0].split(':')[0];
            return pNum === botRaw;
        });

        return !!botParticipant?.admin;
    } catch (e) {
        console.error('[Antilink] Error verificando admin con datos frescos:', e?.message);
        return false;
    }
}

export async function before(m, { conn, isAdmin, isBotAdmin, isOwner, isROwner, participants, claimGroupAction }) {
    if (!m.isGroup) return
    if (isAdmin || isOwner || m.fromMe || isROwner) return

    let chat = global.db.data.chats[m.chat];
    let delet = m.key.participant;
    let bang = m.key.id;
    const user = `@${m.sender.split`@`[0]}`;
    
    const linksChat = m.text.match(linkRegex) || [];
    const linksChannel = m.text.match(linkRegex1) || [];
    const allLinks = [...linksChat, ...linksChannel];

    if (!chat.antiLink || allLinks.length === 0) return !0;
    if (claimGroupAction && !(await claimGroupAction({ scope: 'antilink', preferAdmin: true }))) return !0;

    // --- FIX: Re-verificar estado de admin de bot y de usuario cuando el caché está vacío o el usuario parece no ser admin ---
    let botIsAdmin = isBotAdmin;
    let userAdmin = isAdmin;
    if (!botIsAdmin || !userAdmin) {
        try {
            const freshMeta = await conn.groupMetadata(m.chat);
            if (freshMeta?.participants) {
                global.groupMetadataCache?.set(m.chat, freshMeta);
                if (conn.chats?.[m.chat]) conn.chats[m.chat].metadata = freshMeta;
                
                const stripDevice = (jid) => jid ? jid.split(':')[0].split('@')[0] : null;
                const senderClean = stripDevice(m.sender);
                const botRaw = stripDevice(conn.user?.jid || conn.user?.id);

                const freshUser = freshMeta.participants.find(p => stripDevice(p.id) === senderClean || (p.lid && stripDevice(p.lid) === senderClean) || (p.phoneNumber === senderClean));
                if (freshUser) userAdmin = freshUser.admin === 'admin' || freshUser.admin === 'superadmin';

                const freshBot = freshMeta.participants.find(p => stripDevice(p.id) === botRaw || (p.lid && stripDevice(p.lid) === botRaw) || (p.phoneNumber === botRaw));
                if (freshBot) botIsAdmin = freshBot.admin === 'admin' || freshBot.admin === 'superadmin';
            }
        } catch (e) {}
    }

    // Si con los datos frescos resulta que el usuario sí era admin, perdonarlo.
    if (userAdmin) return !0;

    // Si es admin, verificar que los enlaces sean SOLO del propio grupo (sin bypass)
    if (botIsAdmin) {
        try {
            const inviteCode = await conn.groupInviteCode(m.chat);
            
            let hasSpamLink = false;
            for (let link of allLinks) {
                try {
                    let cleanLink = link.startsWith('http') ? link : `https://${link}`;
                    let urlObj = new URL(cleanLink);
                    urlObj.search = ''; // Limpiar parámetros para evitar evasión
                    cleanLink = urlObj.toString();
                    
                    if (!cleanLink.includes(inviteCode)) {
                        hasSpamLink = true;
                        break;
                    }
                } catch {
                    hasSpamLink = true;
                    break;
                }
            }
            
            if (!hasSpamLink) return !0; // Todos los enlaces eran del propio grupo
        } catch {}
    }

    // Bot genuinamente NO es admin → informar y no hacer nada más
    if (!botIsAdmin) {
        await conn.sendMessage(m.chat, {
            text: `《✧》 *HE DETECTADO UN ENLACE*\n\nEl antilink está activo pero no puedo eliminar a ${user} porque no soy administrador del grupo.`,
            mentions: [m.sender]
        }, { quoted: m });
        return !0;
    }

    // Bot ES admin → eliminar mensaje y expulsar usuario
    await conn.sendMessage(m.chat, {
        text: `《✧》 *HE DETECTADO UN ENLACE*\n\n${user} Rompiste las reglas del Grupo, serás eliminado...`,
        mentions: [m.sender]
    }, { quoted: m });

    await conn.sendMessage(m.chat, { delete: { remoteJid: m.chat, fromMe: false, id: bang, participant: delet } });
    let responseb = await conn.groupParticipantsUpdate(m.chat, [m.sender], 'remove');
    if (responseb[0]?.status === "404") return;

    return !0;
}
