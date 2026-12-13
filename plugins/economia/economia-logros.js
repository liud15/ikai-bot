import { proto } from '../../lib/simple.js'

const ACHIEVEMENTS = [
  // 🪙 COINS (Monedas)
  { id: 'coins_300', label: 'Mendigo con Suerte', check: u => u.coin >= 300, reward: 220 },
  { id: 'coins_1000', label: 'Alcancía de Cerdito', check: u => u.coin >= 1000, reward: 500 },
  { id: 'coins_3000', label: 'Tacaño Nivel 1', check: u => u.coin >= 3000, reward: 900 },
  { id: 'coins_10000', label: 'Mentalidad de Tiburón', check: u => u.coin >= 10000, reward: 2000 },
  { id: 'coins_50000', label: 'Nuevo Rico', check: u => u.coin >= 50000, reward: 10000 },
  { id: 'coins_100000', label: 'Burgués Opulento', check: u => u.coin >= 100000, reward: 25000 },
  { id: 'coins_500000', label: 'Capitalista Opresor', check: u => u.coin >= 500000, reward: 100000 },
  
  // 🏦 BANCO
  { id: 'bank_5000', label: 'Guardando bajo el colchón', check: u => (u.bank || 0) >= 5000, reward: 1000 },
  { id: 'bank_20000', label: 'Cuentachiles', check: u => (u.bank || 0) >= 20000, reward: 4000 },
  { id: 'bank_100000', label: 'Estafador Piramidal', check: u => (u.bank || 0) >= 100000, reward: 20000 },
  { id: 'bank_500000', label: 'Evadiendo Impuestos', check: u => (u.bank || 0) >= 500000, reward: 75000 },

  // 📊 NIVEL
  { id: 'level_5', label: 'Apenas Gateando', check: u => u.level >= 5, reward: 200 },
  { id: 'level_10', label: 'Dejando de dar pena', check: u => u.level >= 10, reward: 320 },
  { id: 'level_25', label: 'Se cree Pro', check: u => u.level >= 25, reward: 1000 },
  { id: 'level_50', label: 'Viviendo en el Chat', check: u => u.level >= 50, reward: 3000 },
  { id: 'level_100', label: 'Huele a Sudor', check: u => u.level >= 100, reward: 10000 },
  { id: 'level_200', label: 'Toca Pasto 🌱', check: u => u.level >= 200, reward: 30000 },

  // 🔥 RACHA DIARIA
  { id: 'streak_5', label: 'Al menos te acuerdas', check: u => (u.dailyStreak || 0) >= 5, reward: 350 },
  { id: 'streak_15', label: 'Desarrollando Adicción', check: u => (u.dailyStreak || 0) >= 15, reward: 1500 },
  { id: 'streak_30', label: 'Dependencia Emocional', check: u => (u.dailyStreak || 0) >= 30, reward: 5000 },
  { id: 'streak_60', label: 'Sin Vida Social', check: u => (u.dailyStreak || 0) >= 60, reward: 15000 },

  // 💎 DIAMANTES
  { id: 'diamond_10', label: 'Urraca Brilla-brilla', check: u => (u.diamond || 0) >= 10, reward: 700 },
  { id: 'diamond_50', label: 'Fiebre del Oro', check: u => (u.diamond || 0) >= 50, reward: 3000 },
  { id: 'diamond_100', label: 'Bling Bling', check: u => (u.diamond || 0) >= 100, reward: 8000 },
  { id: 'diamond_500', label: 'Esclavo de las Minas', check: u => (u.diamond || 0) >= 500, reward: 25000 },

  // ❤️ SALUD
  { id: 'salud_1000', label: 'Toma Vitaminas', check: u => (u.health || 0) >= 1000, reward: 500 },
  { id: 'salud_5000', label: 'Hierba Mala Nunca Muere', check: u => (u.health || 0) >= 5000, reward: 2000 },

  // ⌨️ ACTIVIDAD (Comandos)
  { id: 'cmds_100', label: 'No te callas nunca', check: u => (u.commands || 0) >= 100, reward: 1000 },
  { id: 'cmds_1000', label: 'El Pesado del Grupo', check: u => (u.commands || 0) >= 1000, reward: 5000 },
  { id: 'cmds_5000', label: 'Por favor, Báñate', check: u => (u.commands || 0) >= 5000, reward: 20000 },

  // 🔫 CRÍMENES
  { id: 'crime_10', label: 'El Brayan de la Esquina', check: u => (u.crime || 0) >= 10, reward: 1500 },
  { id: 'crime_50', label: 'En la Lista de Interpol', check: u => (u.crime || 0) >= 50, reward: 6000 },
  { id: 'crime_100', label: 'Prófugo de la Justicia', check: u => (u.crime || 0) >= 100, reward: 20000 },

  // 🎰 APUESTAS
  { id: 'apuestas_50', label: 'Dejando el Sueldo', check: u => ((u.slots || {}).juegos || 0) + ((u.ruleta || {}).juegos || 0) + ((u.dados || {}).juegos || 0) >= 50, reward: 3000 },
  { id: 'apuestas_200', label: 'Durmiendo Bajo el Puente', check: u => ((u.slots || {}).juegos || 0) + ((u.ruleta || {}).juegos || 0) + ((u.dados || {}).juegos || 0) >= 200, reward: 12000 },

  // ✊ PIEDRA, PAPEL, TIJERA
  { id: 'ppt_10', label: 'Suerte de Principiante', check: u => (u._pptWins || 0) >= 10, reward: 800 },
  { id: 'ppt_50', label: 'Leyenda del Recreo', check: u => (u._pptWins || 0) >= 50, reward: 4000 }
]

function ensureUser(user) {
  user.coin = Number.isFinite(user.coin) ? user.coin : 0
  user.level = Number.isFinite(user.level) ? user.level : 0
  user.diamond = Number.isFinite(user.diamond) ? user.diamond : 0
  user.dailyStreak = Number.isFinite(user.dailyStreak) ? user.dailyStreak : 0
  user.achievements = user.achievements && typeof user.achievements === 'object' ? user.achievements : {}
}

let handler = async (m, { conn, command, text, usedPrefix }) => {
  const user = global.db.data.users[m.sender]
  ensureUser(user)

  if (/^logros$/i.test(command)) {
    const rows = ACHIEVEMENTS.map((a, i) => {
      const unlocked = a.check(user)
      const claimed = !!user.achievements[a.id]
      const statusIcon = claimed ? '◈' : unlocked ? '𖤓' : '◇'

      return {
        items: [String(i + 1), `${statusIcon} ${a.label}`, `+${a.reward.toLocaleString()} 🪙`],
        isHeading: false
      }
    })

    const submessages = [
      {
        messageType: 2, // TEXT
        messageText: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🏆 *LOGROS DE ECONOMÍA* 🏆\n\n> ◈ = Cobrado | 𖤓 = Disponible | ◇ = Bloqueado\n> ✧ Para cobrar: *${usedPrefix}claimlogro <número>* ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      },
      {
        messageType: 4, // TABLE
        tableMetadata: {
          title: `Lista de Logros`,
          rows: [
            { items: ['N°', 'Logro', 'Premio'], isHeading: true },
            ...rows
          ]
        }
      }
    ]

    const innerMessage = proto.Message.fromObject({
      richResponseMessage: {
        messageType: 1,
        submessages,
        contextInfo: {
          ...(m?.key?.id ? {
            stanzaId: m.key.id,
            participant: m.key.participant || m.key.remoteJid,
            quotedMessage: m.message
          } : {}),
          forwardingScore: 1,
          isForwarded: true,
          forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
          forwardOrigin: 1
        }
      }
    })

    const fullMessage = proto.Message.fromObject({
      messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
      botForwardedMessage: { message: innerMessage }
    })

    return await conn.relayMessage(m.chat, fullMessage, { additionalNodes: [] })
  }

  const idx = Math.floor(Number(text)) - 1
  if (!Number.isInteger(idx) || !ACHIEVEMENTS[idx]) {
    return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ❌ *COBRO DE LOGRO* ❌\n\n` +
        ` ⌲ Indica el número del logro que deseas cobrar.\n\n` +
        `> ✧ Ejemplo : *${usedPrefix}claimlogro 1* ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
  }

  const a = ACHIEVEMENTS[idx]
  if (user.achievements[a.id]) return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` ⚠️ *LOGRO COBRADO* ⚠️\n\n` +
      ` ⌲ Ya has reclamado este premio anteriormente.\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )
  if (!a.check(user)) return m.reply(
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      ` 🔒 *LOGRO BLOQUEADO* 🔒\n\n` +
      ` ⌲ Aún no cumples los requisitos para este logro.\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )

  const loading = await conn.sendMessage(m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🏆 *Reclamando logro...*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m })

  user.achievements[a.id] = true
  user.coin += a.reward

  await conn.sendMessage(m.chat, {
    text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✨ *LOGRO RECLAMADO* ✨\n\n` +
          ` ⌲ ${a.label}\n\n` +
          `   ▸ Premio : *+${a.reward.toLocaleString()} coins*\n` +
          `   ▸ Balance : *${user.coin.toLocaleString()}*\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
    edit: loading.key
  })
}

handler.help = ['logros', 'claimlogro <número>']
handler.tags = ['economy']
handler.command = ['logros', 'achievements', 'claimlogro']
handler.group = true

export default handler