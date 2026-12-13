// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 4 — GACHA ANIME (Native Flow mejorado)
//  Usa: #menu4 | #menú4
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/6wmNKD.jpg',
  'https://files.evogb.win/gRM0WC.jpg',
  'https://files.evogb.win/Eq5qEI.jpg',
  'https://files.evogb.win/Qvu1W2.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> 🌸 *Colecciona personajes anime, negocia con otros jugadores y lidera el top.*`,
    ``,
    `*▸ ROLL & RECLAMO*`,
    `  • \`${prefix}rw\` — Roll aleatorio de personaje`,
    `  • \`${prefix}claim [msg]\` — Reclamar personaje (responde al roll)`,
    `  • \`${prefix}fav <nombre>\` · \`${prefix}release <nombre>\``,
    ``,
    `*▸ TU COLECCIÓN*`,
    `  • \`${prefix}harem\` · \`${prefix}micoleccion\` — Ver tu harem y colección HD`,
    `  • \`${prefix}charinfo <nom>\` · \`${prefix}searchchar <nom>\` · \`${prefix}wimage <nom>\``,
    `  • \`${prefix}anime <nombre>\` — Ficha e información de anime`,
    ``,
    `*▸ INTERCAMBIOS & RANKINGS*`,
    `  • \`${prefix}trade @u <n>\` · \`${prefix}tradeaccept\` · \`${prefix}tradereject\` · \`${prefix}tradecancel\``,
    `  • \`${prefix}giftchar @u <n>\` · \`${prefix}vote <nombre>\``,
    `  • \`${prefix}topharem\` · \`${prefix}wtop\` — Top harems y waifus`,
    ``,
    `*▸ ADMINISTRACIÓN GACHA*`,
    `  • \`${prefix}addchar\` · \`${prefix}subirimagen\` · \`${prefix}gachaadmin\` · \`${prefix}malscraper\` · \`${prefix}liberaruser\``,
    ``,
    `> 📢 _Eventos especiales y drops de personajes se publican en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 4,
    title: '🌸 Gacha & Colección Anime',
    subtitle: 'Roll, claim, intercambios y rankings',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '🎴 Tirar Waifu (.rw)', id: `${prefix}rw` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}charinfo`,
        id: 'copy_menu4_charinfo',
        copy_code: `${prefix}charinfo `,
      },
    },
  })
}

handler.help = ['menu4']
handler.tags = ['main']
handler.command = ['menu4', 'menú4']

handler.group = true

export default handler
