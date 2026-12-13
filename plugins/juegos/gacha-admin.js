import { resolveJid } from '../../src/lib/family-utils.js';

let handler = async (m, { conn, text, args, isOwner }) => {
    if (!isOwner) return m.reply('❌ Solo el *owner* puede gestionar los admins de gacha.')

    // Inicializar settings si no existe
    if (!global.db.data.settings[conn.user.jid]) global.db.data.settings[conn.user.jid] = {}
    const settings = global.db.data.settings[conn.user.jid]
    if (!settings.gachaAdmins) settings.gachaAdmins = []

    const sub = (args[0] || '').toLowerCase()

    if (sub === 'add' || sub === 'agregar') {
        const rawMentioned = m.mentionedJid && m.mentionedJid[0]
        if (!rawMentioned) return m.reply('❌ Debes mencionar al usuario.\n*Ejemplo:* #gachaadmin add @usuario')
        const resolved = await resolveJid(rawMentioned, m) || rawMentioned
        const num = resolved.split('@')[0].split(':')[0].replace(/\D/g, '')
        const mentioned = num ? (resolved.includes('@lid') ? `${num}@lid` : `${num}@s.whatsapp.net`) : resolved

        if (settings.gachaAdmins.includes(mentioned)) {
            return m.reply(`⚠️ @${num} ya es admin de gacha.`, null, { mentions: [mentioned] })
        }

        settings.gachaAdmins.push(mentioned)
        await m.react('✅')
        return conn.reply(m.chat, `✅ @${num} ahora puede usar *#addchar* para agregar personajes.`, m, { mentions: [mentioned] })

    } else if (sub === 'remove' || sub === 'quitar' || sub === 'del') {
        const rawMentioned = m.mentionedJid && m.mentionedJid[0]
        if (!rawMentioned) return m.reply('❌ Debes mencionar al usuario.\n*Ejemplo:* #gachaadmin remove @usuario')
        const resolved = await resolveJid(rawMentioned, m) || rawMentioned
        const num = resolved.split('@')[0].split(':')[0].replace(/\D/g, '')
        const mentioned = num ? (resolved.includes('@lid') ? `${num}@lid` : `${num}@s.whatsapp.net`) : resolved

        const idx = settings.gachaAdmins.indexOf(mentioned)
        if (idx === -1) {
            return m.reply(`⚠️ @${num} no es admin de gacha.`, null, { mentions: [mentioned] })
        }

        settings.gachaAdmins.splice(idx, 1)
        await m.react('✅')
        return conn.reply(m.chat, `✅ @${num} ya no puede usar *#addchar*.`, m, { mentions: [mentioned] })

    } else if (sub === 'list' || sub === 'lista') {
        if (settings.gachaAdmins.length === 0) {
            return m.reply('📋 No hay admins de gacha designados.\n\nEl owner puede agregar con:\n*#gachaadmin add @usuario*')
        }

        const list = settings.gachaAdmins.map((jid, i) => `   ▸ ${i + 1}. @${jid.split('@')[0].split(':')[0].replace(/\D/g, '')}`).join('\n')
        return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🌸 \`\`\`ADMINS DE GACHA\`\`\` 🌸\n\n` +
        ` ⌲ *Total:* ${settings.gachaAdmins.length}\n` +
        `${list}\n\n` +
        `> ✧ Estos usuarios pueden usar #addchar. ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m, { mentions: settings.gachaAdmins })

    } else {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🌸 \`\`\`ADMINS DE GACHA\`\`\` 🌸\n\n` +
        ` ⌲ *Comandos:*\n` +
        `   ▸ \`#gachaadmin add @usuario\`\n` +
        `   ▸ \`#gachaadmin remove @usuario\`\n` +
        `   ▸ \`#gachaadmin list\`\n\n` +
        `> ✧ Los admins pueden usar #addchar para agregar personajes. ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }
}

handler.help = ['gachaadmin add/remove/list @usuario']
handler.tags = ['gacha']
handler.command = ['gachaadmin', 'gachamod']
handler.owner = true

handler.group = true

export default handler
