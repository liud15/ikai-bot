const AUTOACEPTAR_POLL_INTERVAL_MS = 15_000
const lastPollByGroup = new Map()

let handler = m => m

handler.before = async function (m, { conn, isAdmin, isBotAdmin, claimGroupAction }) {
    if (!m.isGroup) return !1
    const chat = global.db.data.chats[m.chat]
    if (chat?.autoAceptar && !isAdmin) {
        if (!isBotAdmin) return !0
        const isJoinRequestStub = m.messageStubType === 172
        const now = Date.now()
        const lastPoll = lastPollByGroup.get(m.chat) || 0
        if (!isJoinRequestStub && (now - lastPoll) < AUTOACEPTAR_POLL_INTERVAL_MS) {
            return
        }
        if (claimGroupAction && !(await claimGroupAction({ scope: 'autoaceptar', preferAdmin: true }))) return
        if (lastPollByGroup.size > 500) lastPollByGroup.clear()
        lastPollByGroup.set(m.chat, now)
        const participants = await conn.groupRequestParticipantsList(m.chat)
        const latinPrefix = '5'
        const filteredParticipants = participants.filter(p => p.jid.includes('@s.whatsapp.net') && p.jid.split('@')[0].startsWith(latinPrefix))
        for (const participant of filteredParticipants) {
            await conn.groupRequestParticipantsUpdate(m.chat, [participant.jid], "approve")
        }
        if (isJoinRequestStub && m.messageStubParameters) {
            const [jid] = m.messageStubParameters
            if (jid?.includes('@s.whatsapp.net') && jid.split('@')[0].startsWith(latinPrefix)) {
                await conn.groupRequestParticipantsUpdate(m.chat, [jid], "approve")
            }
        }
    }
}
export default handler
