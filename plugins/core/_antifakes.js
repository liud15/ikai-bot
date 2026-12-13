import db from '../../lib/database.js'

const FAKE_PREFIXES = ['6', '90', '212', '92', '93', '94', '7', '49', '2', '91', '48']

let handler = m => m
handler.before = async function (m, { conn, isAdmin, isBotAdmin, claimGroupAction }) {
  if (!m.isGroup) return !1
  const chat = global.db.data.chats[m.chat]
  if (!isBotAdmin || !chat?.antifake) return
  const sender = String(m.sender || '')
  if (!FAKE_PREFIXES.some((prefix) => sender.startsWith(prefix))) return
  if (claimGroupAction && !(await claimGroupAction({ scope: 'antifakes', preferAdmin: true }))) return
  if (global.db.data.users[m.sender]) {
    global.db.data.users[m.sender].block = true
  }
  await conn.groupParticipantsUpdate(m.chat, [m.sender], 'remove')
}
export default handler