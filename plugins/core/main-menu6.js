// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 6 — JUEGOS & MINIJUEGOS (Native Flow mejorado)
//  Usa: #menu6 | #menú6
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/4KeuCD.jpg',
  'https://files.evogb.win/NcvNsM.jpg',
  'https://files.evogb.win/H7QSWq.jpg',
  'https://files.evogb.win/pzMv4J.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> 🎮 *Apuestas en vivo, duelos de estrategia y minijuegos rápidos en el grupo.*`,
    ``,
    `*▸ CARTAS & DADOS*`,
    `  • \`${prefix}bj <n>\` — Blackjack 21`,
    `  • \`${prefix}coinflip <t> <n>\` — Cara o Cruz`,
    `  • \`${prefix}slot <n>\` · \`${prefix}dados\` · \`${prefix}ordenar\``,
    ``,
    `*▸ APUESTAS & AZAR*`,
    `  • \`${prefix}ruleta <t> <n>\` · \`${prefix}plinko <n>\``,
    `  • \`${prefix}hol <n>\` — Mayor o Menor · \`${prefix}carrera\``,
    ``,
    `*▸ APUESTAS EN VIVO*`,
    `  • \`${prefix}crash <n>\` · \`${prefix}mines <n> [m]\` · \`${prefix}towers <n>\``,
    ``,
    `*▸ HABILIDAD & DUELOS*`,
    `  • \`${prefix}wordle\` · \`${prefix}buscaminas\``,
    `  • \`${prefix}ttt @user\` (Tres en Raya) · \`${prefix}conecta4 @u\``,
    ``,
    `*▸ ESTADÍSTICAS & CONTROL*`,
    `  • \`${prefix}top10\` — Top jugadores`,
    `  • \`${prefix}games on/off\` — Activar o pausar juegos del grupo`,
    ``,
    `> 📢 _Torneos y nuevos minijuegos se anuncian en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 6,
    title: '🎮 Juegos & Minijuegos',
    subtitle: 'Casino, apuestas en vivo y duelos',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '🎰 Girar Slot (100)', id: `${prefix}slot 100` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}bj`,
        id: 'copy_menu6_bj',
        copy_code: `${prefix}bj `,
      },
    },
  })
}

handler.help = ['menu6']
handler.tags = ['main']
handler.command = ['menu6', 'menú6']

handler.group = true

export default handler
