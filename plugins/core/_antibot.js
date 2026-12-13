export async function before(m, { conn, isAdmin, isBotAdmin, claimGroupAction }) {
    if (!m.isGroup) return;
    let chat = global.db.data.chats[m.chat]
    let delet = m.key.participant
    let bang = m.key.id
    if (m.fromMe) return true;

    if (m.id.startsWith('3EB0') && m.id.length === 22) {
        if (chat?.antiBot && isBotAdmin) {
            if (claimGroupAction && !(await claimGroupAction({ scope: 'antibot', preferAdmin: true }))) return;
            await conn.sendMessage(m.chat, { delete: { remoteJid: m.chat, fromMe: false, id: bang, participant: delet }})
            await conn.groupParticipantsUpdate(m.chat, [m.sender], 'remove')
        }
    }
}