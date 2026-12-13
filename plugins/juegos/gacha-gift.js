import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import { resolveClaimedChar, isSameUser, cleanOwnerJid, stripNum, getUserDisplayName } from '../../src/lib/gacha-utils.js'
import { resolveJid } from '../../src/lib/family-utils.js'
import { loadCachedJson } from '../../lib/static-data-cache.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const CHARACTERS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json')

let handler = async (m, { conn, args }) => {
    const chat = global.db.data.chats[m.chat]
    if (!chat.gacha) chat.gacha = { claimed: {}, activeRolls: {} }
    if (!chat.gacha.claimed) chat.gacha.claimed = {}

    const fullText = args.join(' ')
    let rawTargetUser = m.mentionedJid?.[0] || m.quoted?.sender;
    
    if (!rawTargetUser) {
        let numMatch = fullText.match(/@?([0-9]{7,20})/);
        if (numMatch) {
            rawTargetUser = numMatch[1] + '@s.whatsapp.net';
        }
    }

    if (!args[0] || !rawTargetUser) {
        return m.reply(`🎁 *Uso:* #giftchar <ID o nombre> @usuario\n\n*Ejemplo:* #giftchar 15 @usuario\n*Ejemplo:* #giftchar Makima @usuario\n\nTambién puedes *responder* el mensaje del usuario en lugar de etiquetar.\n\nRegala uno de tus personajes a otro usuario.`)
    }

    const resolvedTarget = await resolveJid(rawTargetUser, m) || rawTargetUser
    const targetUser = cleanOwnerJid(resolvedTarget)
    const targetNum = stripNum(targetUser)

    const resolvedSender = await resolveJid(m.sender, m) || m.sender
    const senderUser = cleanOwnerJid(resolvedSender)
    const senderNum = stripNum(senderUser)

    if (isSameUser(targetUser, m.sender)) {
        return m.reply('❌ No puedes regalarte un personaje a ti mismo.')
    }

    // Determinar el input del personaje: quitar cualquier número de teléfono o etiqueta
    let charInput = fullText.replace(/@?[0-9]{7,20}/g, '').trim()
    if (!charInput) {
        return m.reply('❌ Especifica el ID o nombre del personaje a regalar.')
    }

    // Leer personajes
    let characters
    try {
        characters = loadCachedJson(CHARACTERS_PATH)
    } catch (e) {
        return m.reply('❌ Error al leer la base de datos de personajes.')
    }

    // Resolver personaje por ID o nombre
    const result = resolveClaimedChar(chat.gacha.claimed, characters, charInput, m.sender)

    if (!result.char) {
        return m.reply(`❌ No se encontró ningún personaje con "*${charInput}*".`)
    }

    if (!result.owned) {
        return m.reply(`❌ El personaje *${result.char.name}* (ID: ${result.charId}) no está en tu harem.`)
    }

    const charId = result.charId
    const char = result.char

    // Transferir personaje
    chat.gacha.claimed[charId].owner = targetUser
    chat.gacha.claimed[charId].claimMsg = ''
    chat.gacha.claimed[charId].fav = false

    const senderName = getUserDisplayName(conn, m.sender)
    const receiverName = getUserDisplayName(conn, targetUser)

    await conn.sendMessage(m.chat, {
        text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🌸 \`\`\`REGALO DE HAREM\`\`\` 🌸\n\n` +
        ` ⌲ *👤 @${senderNum} (${senderName})* le regaló a *👤 @${targetNum} (${receiverName})*:\n` +
        `   ▸ 🎴 *${char.name}* (ID: ${char.id})\n` +
        `   ▸ 📺 ${char.source}\n` +
        `   ▸ 💰 Valor: ${char.value}\n\n` +
        `> ✧ ¡Qué generosidad! ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        mentions: [senderUser, targetUser]
    }, { quoted: m })
}

handler.help = ['giftchar <id o nombre> @usuario']
handler.tags = ['gacha']
handler.command = ['giftchar', 'regalarpersonaje', 'regalargacha']
handler.group = true

export default handler
