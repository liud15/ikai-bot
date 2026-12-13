// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 7 — INTERACCIONES & FUN (Native Flow mejorado)
//  Usa: #menu7 | #menú7
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/NMVIb4.jpg',
  'https://files.evogb.win/61tDRs.jpg',
  'https://files.evogb.win/0LdCXi.jpg',
  'https://files.evogb.win/czqfuA.jpg',
  'https://files.evogb.win/cO6sCI.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> 🎭 *Expresa reacciones anime, roleplay con menciones y frases aleatorias.*`,
    ``,
    `*▸ CARIÑOSAS*`,
    `  • \`${prefix}abrazo @u\` · \`${prefix}beso @u\` · \`${prefix}caricia @u\` · \`${prefix}mimar @u\``,
    `  • \`${prefix}besomejilla @u\` · \`${prefix}tomarmano @u\` · \`${prefix}acurrucar @u\` · \`${prefix}amor @u\``,
    ``,
    `*▸ DIVERTIDAS & CAOS*`,
    `  • \`${prefix}cachetada @u\` · \`${prefix}golpe @u\` · \`${prefix}morder @u\` · \`${prefix}lamer @u\``,
    `  • \`${prefix}bonk @u\` · \`${prefix}patada @u\` · \`${prefix}empujar @u\` · \`${prefix}matar @u\``,
    `  • \`${prefix}bully @u\` · \`${prefix}cosquillas @u\` · \`${prefix}pisar @u\``,
    ``,
    `*▸ EXPRESIONES & ACCIONES*`,
    `  • \`${prefix}bailar\` · \`${prefix}llorar\` · \`${prefix}reir\` · \`${prefix}sonrojar\` · \`${prefix}saludar @u\``,
    `  • \`${prefix}feliz\` · \`${prefix}triste\` · \`${prefix}enojado\` · \`${prefix}cringe\` · \`${prefix}aplaudir\``,
    `  • \`${prefix}puchero\` · \`${prefix}dramatico\` · \`${prefix}dormir\` · \`${prefix}cafe\``,
    `  • \`${prefix}gaming\` · \`${prefix}comer\` · \`${prefix}correr\` · \`${prefix}choca @u\``,
    ``,
    `*▸ FUN RANDOM & EPÍGRAFES*`,
    `  • \`${prefix}fraseanime\` · \`${prefix}excusa\` · \`${prefix}consejo\` · \`${prefix}mision\` · \`${prefix}titulo\``,
    `  • \`${prefix}epigrafe\` · \`${prefix}citaelite\` · \`${prefix}inspiracion\``,
    ``,
    `> 📢 _Descubre nuevas reacciones y clips en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 7,
    title: '🎭 Interacciones & Fun',
    subtitle: 'Roleplay anime, emociones y entretenimiento',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '✨ Frase Anime Random', id: `${prefix}fraseanime` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}abrazo`,
        id: 'copy_menu7_abrazo',
        copy_code: `${prefix}abrazo `,
      },
    },
  })
}

handler.help = ['menu7']
handler.tags = ['main']
handler.command = ['menu7', 'menú7']

handler.group = true

export default handler
