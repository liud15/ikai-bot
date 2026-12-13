import { getRealJid } from '../../src/lib/family-utils.js'

let handler = async (m, { conn, text, usedPrefix, command }) => {
  // Resolver destinatario (misma lógica que robar.js / regalar.js)
  const rawTarget = (m.mentionedJid?.[0]) || m.quoted?.sender
  const target = rawTarget ? getRealJid(rawTarget) : null
  if (!target) return m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ❌ *FALTA DESTINATARIO* ❌\n\n` +
    ` ⌲ Menciona a quién enviar.\n\n` +
    `> ✧ Ejemplo: *${usedPrefix + command} @usuario 50* ✧\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )
  if (target === getRealJid(m.sender)) return m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ❌ *ACCIÓN INVÁLIDA* ❌\n\n` +
    ` ⌲ No puedes transferirte a ti mismo.\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )

  // Extraer el último token numérico del texto (robusto ante menciones con LID)
  const tokens = text.trim().split(/\s+/)
  const amountText = [...tokens].reverse().find(t => /^\d+$/.test(t)) || ''
  const amount = Math.floor(Number(amountText))
  if (!Number.isFinite(amount) || amount < 1) return m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ❌ *CANTIDAD INVÁLIDA* ❌\n\n` +
    ` ⌲ Ingresa una cantidad válida mayor a 0.\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )

  const sender = global.db.data.users[m.sender]
  const receiver = global.db.data.users[target] || (global.db.data.users[target] = {})

  sender.coin = Number.isFinite(sender.coin) ? sender.coin : 0
  receiver.coin = Number.isFinite(receiver.coin) ? receiver.coin : 0

  if (sender.coin < amount) return m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ❌ *FONDOS INSUFICIENTES* ❌\n\n` +
    ` ⌲ No tienes coins suficientes en wallet.\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )

  const loading = await conn.sendMessage(m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🔄 *REALIZANDO TRANSFERENCIA...*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m })

  sender.coin -= amount
  receiver.coin += amount

  const targetNum = target.split('@')[0]

  await conn.sendMessage(m.chat, {
    text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✅ *TRANSFERENCIA COMPLETADA* ✅\n\n` +
          ` ⌲ Enviado: *${amount} coins*\n` +
          ` ⌲ Destino: *@${targetNum}*\n\n` +
          `   ▸ Tu cartera: *${sender.coin}*\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    mentions: [target],
    edit: loading.key
  })
}

handler.help = ['transfer @usuario <cantidad>']
handler.tags = ['economy']
handler.command = ['transfer', 'pay']
handler.group = true

export default handler