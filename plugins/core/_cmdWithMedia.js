import { proto, generateWAMessage, areJidsSameUser } from 'baileys'

export async function all(m, chatUpdate) {
    try {
        if (m.isBaileys) return
        if (!m.message) return
        if (!m.msg || !m.msg.fileSha256) return
        if (!(Buffer.from(m.msg.fileSha256).toString('base64') in global.db.data.sticker)) return

        let hash = global.db.data.sticker[Buffer.from(m.msg.fileSha256).toString('base64')]
        let { text, mentionedJid } = hash
        let messages = await generateWAMessage(m.chat, { text: text, mentions: mentionedJid }, {
            userJid: this.user.id,
            quoted: m.quoted && m.quoted.fakeObj
        })
        messages.key.fromMe = areJidsSameUser(m.sender, this.user.id)
        messages.key.id = m.key.id
        messages.pushName = m.pushName
        messages.messageTimestamp = Math.floor(Date.now() / 1000)
        if (m.isGroup) messages.participant = m.sender
        let msg = {
            ...chatUpdate,
            messages: [proto.WebMessageInfo.fromObject(messages)],
            type: 'notify'
        }
        this.ev.emit('messages.upsert', msg)
    } catch (error) {
        console.error(`[Error en _cmdWithMedia]: ${error.message}`);
        return false;
    }
}
