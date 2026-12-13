// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 2 — DESCARGAS (Native Flow mejorado)
//  Usa: #menu2 | #menú2
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/w8kkIk.jpg',
  'https://files.evogb.win/wocloq.jpg',
  'https://files.evogb.win/XNyAZD.jpg',
  'https://files.evogb.win/WFEUzj.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> 📥 *Descarga videos, audio, anime, manga y archivos al instante.*`,
    ``,
    `*▸ VIDEO & REDES SOCIALES*`,
    `  • \`${prefix}dl <url>\` — Todo en uno (TikTok / IG / YT)`,
    `  • \`${prefix}tiktok <url>\` · \`${prefix}tiktokimg <url>\` · \`${prefix}ttrandom\``,
    `  • \`${prefix}facebook <url>\` · \`${prefix}instagram <url>\` · \`${prefix}bilibili <url>\``,
    ``,
    `*▸ MÚSICA & YOUTUBE*`,
    `  • \`${prefix}play\` · \`${prefix}playaudio <texto>\` — MP3 / Nota de voz`,
    `  • \`${prefix}mp4\` · \`${prefix}playvideo\` · \`${prefix}ytmp4 <texto>\` — Video MP4`,
    `  • \`${prefix}playlist <url>\` · \`${prefix}plays <url>\` — Playlist / Spotify`,
    ``,
    `*▸ ARCHIVOS & APPS*`,
    `  • \`${prefix}mediafire <url>\` · \`${prefix}mega <url>\` · \`${prefix}drive <url>\``,
    `  • \`${prefix}krakenfiles <url>\` · \`${prefix}mp4upload <url>\` · \`${prefix}streamtape <url>\``,
    `  • \`${prefix}apk <nombre>\` — Buscar y bajar APK`,
    ``,
    `*▸ ANIME & MANGA*`,
    `  • \`${prefix}manga <nombre>\` · \`${prefix}lexmangas <búsqueda/url>\``,
    `  • \`${prefix}anime <búsqueda>\` · \`${prefix}jkanime <url>\` · \`${prefix}autojk <url>\``,
    `  • \`${prefix}tioanime <url>\` · \`${prefix}tioglobal <url>\` · \`${prefix}hentaila <url>\``,
    ``,
    `> 📢 _Entérate de nuevos servidores y mejoras en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 2,
    title: '📥 Descargas & Multimedia',
    subtitle: 'Redes, música, hosting, anime y manga',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '🎲 TikTok Aleatorio', id: `${prefix}ttrandom` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}play`,
        id: 'copy_menu2_play',
        copy_code: `${prefix}play `,
      },
    },
  })
}

handler.help = ['menu2']
handler.tags = ['main']
handler.command = ['menu2', 'menú2']

handler.group = true

export default handler
