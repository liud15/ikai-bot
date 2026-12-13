// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 8 — BÚSQUEDAS, STICKERS & TOOLS (Native Flow mejorado)
//  Usa: #menu8 | #menú8
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/bJGiVX.jpg',
  'https://files.evogb.win/5CgDoe.jpg',
  'https://files.evogb.win/xeHZLk.jpg',
  'https://files.evogb.win/L7bLo8.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> 🔍 *Buscadores multimedia, stickers normales/con audio y herramientas visuales.*`,
    ``,
    `*▸ BÚSQUEDAS*`,
    `  • \`${prefix}pinterest <t>\` · \`${prefix}pinvideo <t>\` · \`${prefix}wallpaper <t>\``,
    `  • \`${prefix}tiktoksearch <t>\` · \`${prefix}bilibilis <t>\` · \`${prefix}tweetposts <t>\``,
    `  • \`${prefix}ytsearch <t>\` · \`${prefix}wikipedia <t>\``,
    ``,
    `*▸ STICKERS & AUDIO-STICKERS*`,
    `  • \`${prefix}s <media>\` · \`${prefix}as <media>\` *(sticker con audio)* · \`${prefix}ascanal <media>\``,
    `  • \`${prefix}toimg\` · \`${prefix}tovideo\` · \`${prefix}qc <txt>\` · \`${prefix}brat <txt>\``,
    `  • \`${prefix}wm / ${prefix}take\` · \`${prefix}setsticker <p|a>\` · \`${prefix}sreact <palabra>\``,
    `  • \`${prefix}stickerly <t>\` · \`${prefix}packly <t>\` · \`${prefix}stickerpack\``,
    ``,
    `*▸ EDICIÓN & UTILIDADES*`,
    `  • \`${prefix}hd / ${prefix}remini\` · \`${prefix}removebg / ${prefix}quitarfondo\``,
    `  • \`${prefix}imagedit <prompt>\` · \`${prefix}toghibli\` · \`${prefix}tofigure\``,
    `  • \`${prefix}ss <url>\` · \`${prefix}html <código>\` · \`${prefix}whatmusic\``,
    `  • \`${prefix}traducir <t>\` · \`${prefix}definir <p>\` · \`${prefix}calc <expr>\``,
    `  • \`${prefix}catbox / ${prefix}imgbb\` · \`${prefix}solar\` · \`${prefix}reproductor\``,
    ``,
    `*▸ INFO & SOPORTE*`,
    `  • \`${prefix}ping\` · \`${prefix}speed\` · \`${prefix}guia\` · \`${prefix}owner\``,
    `  • \`${prefix}name <nom>\` · \`${prefix}cumple DD/MM\` · \`${prefix}setperfil\``,
    `  • \`${prefix}reporte <txt>\` · \`${prefix}ds\` · \`${prefix}editautoresponder\``,
    ``,
    `> 📢 _Trucos nuevos de stickers y herramientas IA en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 8,
    title: '🔍 Búsquedas, Stickers & Tools',
    subtitle: 'Pinterest, stickers con audio, HD y utilidades',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '📖 Guía Rápida', id: `${prefix}guia` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}pinterest`,
        id: 'copy_menu8_pinterest',
        copy_code: `${prefix}pinterest `,
      },
    },
  })
}

handler.help = ['menu8']
handler.tags = ['main']
handler.command = ['menu8', 'menú8']

handler.group = true

export default handler
