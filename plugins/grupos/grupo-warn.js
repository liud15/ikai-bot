// Sistema de Advertencias (Warns) — Solo admins pueden usarlo
import { resolveJid, getRealJid } from '../../src/lib/family-utils.js'

const MAX_WARNS = 3

let handler = async (m, { conn, text, command, usedPrefix, participants, isAdmin, isBotAdmin, isOwner }) => {
    let freshParts = participants;
    let userAdmin = isAdmin;
    let botAdmin = isBotAdmin;

    // Helpers internos para ignorar los dispositivos (:12)
    const stripDevice = (jid) => {
        if (!jid) return null;
        return jid.split(':')[0].split('@')[0] + (jid.includes('@lid') ? '@lid' : '@s.whatsapp.net');
    };

    // Función robusta para buscar un participante por PN o LID
    const findPart = (parts, targetJid) => {
        const cleanTarget = stripDevice(targetJid);
        const numTarget = cleanTarget.split('@')[0];
        
        return parts.find(p => {
            if (stripDevice(p.id) === cleanTarget) return true;
            if (p.lid && stripDevice(p.lid) === cleanTarget) return true;
            
            // Si el participante tiene el número explícito
            if (p.phoneNumber && p.phoneNumber === numTarget) return true;

            // Si tenemos un mapeo en la base de datos
            if (global.db?.data?.lidmap) {
                // Si el target es un PN, buscar si algún LID de los parts se mapea a este PN
                if (cleanTarget.includes('@s.whatsapp.net')) {
                    if (global.db.data.lidmap[p.id] === cleanTarget) return true;
                }
                // Si el target es un LID, buscar si su PN mapeado coincide con este part (poco común pero posible)
                if (cleanTarget.includes('@lid')) {
                    if (global.db.data.lidmap[cleanTarget] === stripDevice(p.id)) return true;
                }
            }
            return false;
        });
    };

    // Obtener metadatos frescos siempre que falten participantes en caché o permisos no coincidan
    try {
        if (!freshParts || freshParts.length === 0 || !userAdmin || !botAdmin) {
            const freshMetadata = await conn.groupMetadata(m.chat);
            freshParts = freshMetadata.participants || participants;
            
            const freshUser = findPart(freshParts, m.sender);
            userAdmin = freshUser?.admin === 'admin' || freshUser?.admin === 'superadmin';

            const botJidRaw = conn.decodeJid ? conn.decodeJid(conn.user.id) : (conn.user.id || conn.user.jid);
            const freshBot = findPart(freshParts, botJidRaw);
            botAdmin = freshBot?.admin === 'admin' || freshBot?.admin === 'superadmin';
        }
    } catch (e) {
        console.error("Error al obtener metadatos frescos en warn:", e);
    }

    if (!userAdmin && !isOwner) {
        const adminList = freshParts.filter(p => p.admin).map(p => p.id).join(', ');
        return m.reply(`❌ Solo los *admins* pueden usar este comando.\n\n[DEBUG Info]\nm.sender: ${m.sender}\nAdmins detectados: ${adminList}`);
    }

    // === WARN ===
    if (/^warn$/i.test(command)) {
        if (!botAdmin) return m.reply('❌ El bot necesita ser admin para poder expulsar.')

        const rawTarget = m.mentionedJid?.[0] || (m.quoted?.sender)
        if (!rawTarget) return m.reply(`✳️ Menciona o responde al usuario.\nUso: *${usedPrefix}warn @usuario [razón]*`)

        // Normalizar LID → PN
        const target = await resolveJid(rawTarget, m)
        if (!target) return m.reply('❌ No se pudo resolver el JID del usuario.')

        const senderJid = await resolveJid(m.sender, m)
        if (target === senderJid) return m.reply('❌ No puedes advertirte a ti mismo.')

        const botJid = getRealJid(conn.decodeJid ? conn.decodeJid(conn.user.id) : (conn.user.id || conn.user.jid))
        if (target === botJid) return m.reply('❌ No puedes advertir al bot.')

        // Verificar si es admin usando la lista fresca
        const targetIsAdmin = findPart(freshParts, target)?.admin
        if (targetIsAdmin) return m.reply('❌ No puedes advertir a un admin.')

        const reason = (text || '').replace(/@\d+/g, '').trim() || 'Sin razón especificada'

        const user = global.db.data.users[target] || (global.db.data.users[target] = {})
        if (!Number.isFinite(user.warn)) user.warn = 0
        user.warn += 1

        const targetNum = target.split('@')[0].split(':')[0].replace(/\D/g, '');
        const mentionJid = target.includes('@lid') ? `${targetNum}@lid` : `${targetNum}@s.whatsapp.net`;

        if (user.warn >= MAX_WARNS) {
            user.warn = 0
            await conn.sendMessage(m.chat, {
                text: `⚠️ *ADVERTENCIA ${MAX_WARNS}/${MAX_WARNS}*\n\n👤 @${targetNum}\n📝 Razón: ${reason}\n\n🔴 *Límite alcanzado — Expulsado del grupo*`,
                mentions: [mentionJid]
            }, { quoted: m })

            try {
                await conn.groupParticipantsUpdate(m.chat, [rawTarget], 'remove')
            } catch (e) {
                return m.reply('❌ No se pudo expulsar al usuario.')
            }
            return
        }

        return conn.sendMessage(m.chat, {
            text: `⚠️ *ADVERTENCIA ${user.warn}/${MAX_WARNS}*\n\n👤 @${targetNum}\n📝 Razón: ${reason}\n\n${user.warn === MAX_WARNS - 1 ? '🔴 *¡Próxima advertencia = expulsión!*' : `⏳ Le quedan *${MAX_WARNS - user.warn}* advertencia(s)`}`,
            mentions: [mentionJid]
        }, { quoted: m })
    }

    // === UNWARN ===
    if (/^unwarn$/i.test(command)) {
        const rawTarget = m.mentionedJid?.[0] || (m.quoted?.sender)
        if (!rawTarget) return m.reply(`✳️ Menciona o responde al usuario.\nUso: *${usedPrefix}unwarn @usuario*`)

        const target = await resolveJid(rawTarget, m)
        if (!target) return m.reply('❌ No se pudo resolver el JID del usuario.')

        const user = global.db.data.users[target] || (global.db.data.users[target] = {})
        if (!Number.isFinite(user.warn)) user.warn = 0

        const targetNum = target.split('@')[0].split(':')[0].replace(/\D/g, '');
        const mentionJid = target.includes('@lid') ? `${targetNum}@lid` : `${targetNum}@s.whatsapp.net`;

        if (user.warn <= 0) return conn.sendMessage(m.chat, {
            text: `✅ @${targetNum} no tiene advertencias.`,
            mentions: [mentionJid]
        }, { quoted: m })

        user.warn -= 1

        return conn.sendMessage(m.chat, {
            text: `✅ Advertencia removida\n👤 @${targetNum}\n⚠️ Warns restantes: *${user.warn}/${MAX_WARNS}*`,
            mentions: [mentionJid]
        }, { quoted: m })
    }

    // === RESETWARN ===
    if (/^(resetwarn|clearwarn)$/i.test(command)) {
        const rawTarget = m.mentionedJid?.[0] || (m.quoted?.sender)
        if (!rawTarget) return m.reply(`✳️ Menciona o responde al usuario.\nUso: *${usedPrefix}resetwarn @usuario*`)

        const target = await resolveJid(rawTarget, m)
        if (!target) return m.reply('❌ No se pudo resolver el JID del usuario.')

        const user = global.db.data.users[target] || (global.db.data.users[target] = {})
        user.warn = 0

        const targetNum = target.split('@')[0].split(':')[0].replace(/\D/g, '');
        const mentionJid = target.includes('@lid') ? `${targetNum}@lid` : `${targetNum}@s.whatsapp.net`;

        return conn.sendMessage(m.chat, {
            text: `✅ Warns reseteadas para @${targetNum}`,
            mentions: [mentionJid]
        }, { quoted: m })
    }

    // === WARNLIST ===
    if (/^(warnlist|warns)$/i.test(command)) {
        const users = global.db.data.users
        const memberIds = freshParts.map(p => getRealJid(p.id))

        const warned = memberIds
            .filter(jid => users[jid] && Number.isFinite(users[jid].warn) && users[jid].warn > 0)
            .sort((a, b) => (users[b].warn || 0) - (users[a].warn || 0))

        if (warned.length === 0) return m.reply('✅ No hay usuarios con advertencias en este grupo.')

        const list = warned.map((jid, i) =>
            `${i + 1}. @${jid.split('@')[0].split(':')[0].replace(/\D/g, '')} — ⚠️ *${users[jid].warn}/${MAX_WARNS}*`
        ).join('\n')

        return conn.sendMessage(m.chat, {
            text: `⚠️ *LISTA DE ADVERTENCIAS*\n━━━━━━━━━━━━━━━━\n${list}\n━━━━━━━━━━━━━━━━\n📊 Total: ${warned.length} usuario(s)`,
            mentions: warned.map(j => `${j.split('@')[0].split(':')[0].replace(/\D/g, '')}${j.includes('@lid') ? '@lid' : '@s.whatsapp.net'}`)
        }, { quoted: m })
    }
}

handler.help = ['warn @user [razón]', 'unwarn @user', 'resetwarn @user', 'warnlist']
handler.tags = ['grupo']
handler.command = ['warn', 'unwarn', 'resetwarn', 'clearwarn', 'warnlist', 'warns']
handler.group = true

export default handler
