const userSpamData = {}
let handler = m => m
handler.before = async function (m, { conn, isAdmin, isBotAdmin, isOwner, isROwner, isPrems, claimGroupAction }) {
    if (!m.isGroup) return
    const chat = global.db.data.chats[m.chat]
    const botJid = conn?.user?.jid || conn?.user?.id || ''
    const bot = global.db.data.settings[botJid] || {}
    if (!bot.antiSpam) return
    if (m.isGroup && chat.modoadmin) return

    // ── Exclusiones anti-autobaneo ────────────────────────────────────
    // NUNCA procesar mensajes del propio bot (causa auto-ban)
    if (m.fromMe) return
    if (m.isBaileys) return

    // No banear al bot principal ni a los subbots
    const senderNum = m.sender.split('@')[0].replace(/:\d+/, '')
    const botNum = (conn.user?.id || '').split(':')[0]
    if (senderNum === botNum) return // Es el propio bot

    // No banear a otros bots conectados (subbots)
    const allBotNums = [global.conn, ...(global.conns || [])].filter(c => c?.user)
        .map(c => (c.user.id || '').split(':')[0])
    if (allBotNums.includes(senderNum)) return

    if (m.isGroup) {
        if (isOwner || isROwner || isAdmin || !isBotAdmin || isPrems) return
        if (claimGroupAction && !(await claimGroupAction({ scope: 'antispam', preferAdmin: true, waitForPrimary: false }))) return
    }
    const spamKeys = Object.keys(userSpamData)
    if (spamKeys.length > 1500) {
        const expireBefore = Date.now() - 10 * 60_000
        for (const k of spamKeys) {
            if ((userSpamData[k]?.lastMessageTime || 0) < expireBefore && !userSpamData[k]?.antiBan) {
                delete userSpamData[k]
            }
        }
    }
    let user = global.db.data.users[m.sender]
    const sender = m.sender
    const currentTime = new Date().getTime()
    const timeWindow = 5000 // tiempo límite 
    const messageLimit = 10 // cantidad de mensajes en dicho tiempo

    let time, time2, time3, mensaje, motive
    time = 30000 // 30 seg
    time2 = 60000 // 1 min
    time3 = 120000 // 2 min 

    if (!(sender in userSpamData)) {
        userSpamData[sender] = {
            lastMessageTime: currentTime,
            messageCount: 1,
            antiBan: 0,
            message: 0,
            message2: 0,
            message3: 0,
        }
    } else {
        const userData = userSpamData[sender]
        const timeDifference = currentTime - userData.lastMessageTime

        if (userData.antiBan === 1) {
            if (userData.message < 1) {
                userData.message++
                motive = `✦ No hagas spam.`
                await conn.reply(m.chat, motive, m, { mentions: [m.sender] })
                user.messageSpam = motive
            }
        } else if (userData.antiBan === 2) {
            if (userData.message2 < 1) {
                userData.message2++
                motive = `✦ No hagas spam...`
                await conn.reply(m.chat, motive, m, { mentions: [m.sender] })
                user.messageSpam = motive
            }
        } else if (userData.antiBan === 3) {
            if (userData.message3 < 1) {
                userData.message3++
                motive = `✦ Seras eliminado(a) por hacer spam.`
                await conn.reply(m.chat, motive, m, { mentions: [m.sender] })
                user.messageSpam = motive
                await conn.groupParticipantsUpdate(m.chat, [sender], 'remove')
            }
        }

        if (timeDifference <= timeWindow) {
            userData.messageCount += 1

            if (userData.messageCount >= messageLimit) {
                const mention = `@${sender.split("@")[0]}`
                const warningMessage = `✦ *Mucho Spam*\n\n✐ 𝙐𝙨𝙪𝙖𝙧𝙞𝙤: ${mention}`
                if (userData.antiBan > 2) return
                await conn.reply(m.chat, warningMessage, m, { mentions: [m.sender] })
                const banDuration = userData.antiBan === 0 ? time : userData.antiBan === 1 ? time2 : time3
                user.banned = true
                user.bannedAt = Date.now()
                user.bannedUntil = Date.now() + banDuration // Timestamp exacto de expiración
                user.bannedReason = 'Antispam automático'
                userData.antiBan++
                userData.messageCount = 1

                if (userData.antiBan === 1) {
                    setTimeout(() => {
                        if (userData.antiBan === 1) {
                            userData.antiBan = 0
                            userData.message = 0
                            userData.message2 = 0
                            userData.message3 = 0
                            user.antispam = 0
                            motive = 0
                            user.messageSpam = 0
                            user.banned = false
                            user.bannedAt = 0
                            user.bannedUntil = 0
                        }
                    }, time)

                } else if (userData.antiBan === 2) {
                    setTimeout(() => {
                        if (userData.antiBan === 2) {
                            userData.antiBan = 0
                            userData.message = 0
                            userData.message2 = 0
                            userData.message3 = 0
                            user.antispam = 0
                            motive = 0
                            user.messageSpam = 0
                            user.banned = false
                            user.bannedAt = 0
                            user.bannedUntil = 0
                        }
                    }, time2)

                } else if (userData.antiBan === 3) {
                    setTimeout(() => {
                        if (userData.antiBan === 3) {
                            userData.antiBan = 0
                            userData.message = 0
                            userData.message2 = 0
                            userData.message3 = 0
                            user.antispam = 0
                            motive = 0
                            user.messageSpam = 0
                            user.banned = false
                            user.bannedAt = 0
                            user.bannedUntil = 0
                        }
                    }, time3)

                }
            }
        } else {
            if (timeDifference >= 2000) {
                userData.messageCount = 1
            }
        }
        userData.lastMessageTime = currentTime
    }
}

export default handler
