let handler = async (m, { conn, text, usedPrefix, command, isOwner, isAdmin, isROwner }) => {
if (!(isOwner || isAdmin || isROwner)) {
conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *ACCESO DENEGADO* ⚠️\n\n ⌲ Lo siento, no puedes personalizar el autoresponder en este grupo/chat.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
}
const chatData = global.db.data.chats[m.chat]
if (text) {
if (chatData.sAutoresponder) return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *PROMPT EN USO* ⚠️\n\n ⌲ Ya hay un prompt en uso.\n   ▸ Si quieres configurar otro escribe: *${usedPrefix + command}* sin texto.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)

chatData.sAutoresponder = text
conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ *CONFIGURACIÓN EXITOSA* ✅\n\n ⌲ Prompt configurado con éxito.\n   ▸ Si el autoresponder está desactivado, actívalo usando: *${usedPrefix}autoresponder*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
} else {
if (chatData.sAutoresponder) {
chatData.sAutoresponder = ''
conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🗑️ *PROMPT BORRADO* 🗑️\n\n ⌲ Prompt borrado con éxito.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
} else {
conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *SIN PROMPT* ⚠️\n\n ⌲ No hay prompt personalizado en este chat.\n   ▸ Puedes personalizarlo usando: *${usedPrefix + command} <texto>*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
}}
}

handler.tags = ['info']
handler.help = ['editautoresponder']
handler.command = ['editautoresponder', 'autoresponder2']

handler.group = true

export default handler