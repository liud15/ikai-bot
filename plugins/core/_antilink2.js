let linkRegex = /\b((https?:\/\/|www\.)?[\w-]+\.[\w-]+(?:\.[\w-]+)*(\/[\w\.\-\/]*)?)(?:\s|$)/gi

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
        console.error('[Antilink2] Error verificando admin con datos frescos:', e?.message);
        return false;
    }
}

export async function before(m, { conn, isAdmin, isBotAdmin, text, claimGroupAction }) {
  if (m.isBaileys && m.fromMe) {
    return !0;
  }
  if (!m.isGroup) return !1;
  const chat = global.db.data.chats[m.chat];
  const delet = m.key.participant;
  const bang = m.key.id;
  const user = `@${m.sender.split`@`[0]}`;
  
  const allLinks = m.text.match(linkRegex) || [];

  if (!chat.antiLink2 || allLinks.length === 0 || isAdmin) return !0;
  if (claimGroupAction && !(await claimGroupAction({ scope: 'antilink2', preferAdmin: true }))) return !0;

  // --- FIX: Re-verificar estado de admin de bot y de usuario cuando el caché está vacío o el usuario parece no ser admin ---
  let botIsAdmin = isBotAdmin;
  let userAdmin = isAdmin;
  if (!botIsAdmin || !userAdmin) {
      try {
          const freshMeta = await (conn || this).groupMetadata(m.chat);
          if (freshMeta?.participants) {
              global.groupMetadataCache?.set(m.chat, freshMeta);
              if ((conn || this).chats?.[m.chat]) (conn || this).chats[m.chat].metadata = freshMeta;
              
              const stripDevice = (jid) => jid ? jid.split(':')[0].split('@')[0] : null;
              const senderClean = stripDevice(m.sender);
              const botRaw = stripDevice((conn || this).user?.jid || (conn || this).user?.id);

              const freshUser = freshMeta.participants.find(p => stripDevice(p.id) === senderClean || (p.lid && stripDevice(p.lid) === senderClean) || (p.phoneNumber === senderClean));
              if (freshUser) userAdmin = freshUser.admin === 'admin' || freshUser.admin === 'superadmin';

              const freshBot = freshMeta.participants.find(p => stripDevice(p.id) === botRaw || (p.lid && stripDevice(p.lid) === botRaw) || (p.phoneNumber === botRaw));
              if (freshBot) botIsAdmin = freshBot.admin === 'admin' || freshBot.admin === 'superadmin';
          }
      } catch (e) {}
  }

  // Si con los datos frescos resulta que el usuario sí era admin, perdonarlo.
  if (userAdmin) return !0;

  // Si es admin, verificar links permitidos (este grupo, YouTube) sin bypass
  if (botIsAdmin) {
      try {
          const inviteCode = await (conn || this).groupInviteCode(m.chat);
          
          let hasSpamLink = false;
          for (let link of allLinks) {
              try {
                  let cleanLink = link.trim().toLowerCase();
                  if (!cleanLink.startsWith('http')) cleanLink = `https://${cleanLink}`;
                  let urlObj = new URL(cleanLink);
                  urlObj.search = '';
                  cleanLink = urlObj.toString();
                  
                  const isAllowed = cleanLink.includes(inviteCode) || 
                                    cleanLink.includes('youtube.com') || 
                                    cleanLink.includes('youtu.be');
                  
                  if (!isAllowed) {
                      hasSpamLink = true;
                      break;
                  }
              } catch {
                  hasSpamLink = true;
                  break;
              }
          }
          
          if (!hasSpamLink) return !0; // Todos los enlaces eran permitidos
      } catch {}
  }

  // Bot genuinamente NO es admin → informar
  if (!botIsAdmin) {
      await this.sendMessage(m.chat, {
          text: `*「 Anti Links 」*\nEl antilink está activo pero no puedo eliminar a ${user} porque no soy administrador del grupo.`,
          mentions: [m.sender]
      }, { quoted: m });
      return !0;
  }

  // Bot ES admin → eliminar mensaje y expulsar
  await this.sendMessage(m.chat, {
      text: `*「 Anti Links 」*\nNunca aprenden 🙄 ${user} has roto las reglas del grupo, serás expulsado/a...!!`,
      mentions: [m.sender]
  }, { quoted: m });

  const _conn = conn || this;
  await _conn.sendMessage(m.chat, { delete: { remoteJid: m.chat, fromMe: false, id: bang, participant: delet } });
  const responseb = await _conn.groupParticipantsUpdate(m.chat, [m.sender], 'remove');
  if (responseb[0]?.status === '404') return;

  return !0;
}
