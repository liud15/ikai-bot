// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 3 — IA & SUB-BOTS (Native Flow mejorado)
//  Usa: #menu3 | #menú3
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/NyvrEh.jpg',
  'https://files.evogb.win/CDJxSe.jpg',
  'https://files.evogb.win/4UkN0O.jpg',
  'https://files.evogb.win/Yi3Z24.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> 🤖 *Modelos de IA para chatear, crear arte/música y conectar tu propio bot.*`,
    ``,
    `*▸ CHAT INTELIGENCIA ARTIFICIAL*`,
    `  • \`${prefix}ia <texto>\` — Chat IKAI / ChatGPT`,
    `  • \`${prefix}gemini <texto>\` — Google Gemini`,
    `  • \`${prefix}claude <texto>\` — Claude AI`,
    `  • \`${prefix}qwen <texto>\` — Qwen AI`,
    ``,
    `*▸ WAIFUS CON PERSONALIDAD IA*`,
    `  • \`${prefix}rem\` · \`${prefix}aqua\` · \`${prefix}nezuko\` · \`${prefix}kurumi\` · \`${prefix}alya\` · \`${prefix}kaoruko <txt>\``,
    `  • \`${prefix}remclear\` — Limpiar memoria de waifus`,
    ``,
    `*▸ IMÁGENES, MÚSICA & VOZ IA*`,
    `  • \`${prefix}imagen <texto>\` · \`${prefix}ai3d <texto>\` · \`${prefix}toreal <img>\``,
    `  • \`${prefix}musica <texto>\` · \`${prefix}lyria\` · \`${prefix}lyria2\` · \`${prefix}lyria3\` · \`${prefix}musicapro\``,
    `  • \`${prefix}voz <texto>\` · \`${prefix}hablar <texto>\``,
    ``,
    `*▸ TU PROPIO SUB-BOT*`,
    `  • \`${prefix}code\` — Vincular por código de 8 dígitos`,
    `  • \`${prefix}qr\` — Vincular escaneando QR`,
    `  • \`${prefix}botlist\` — Ver bots conectados ahora`,
    ``,
    `> 📢 _Nuevos modelos IA y cupos de Sub-Bot se anuncian en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 3,
    title: '🤖 Inteligencia Artificial & Sub-Bots',
    subtitle: 'Chat, arte, música Lyria y conexión propia',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '🔗 Conectar Sub-Bot', id: `${prefix}code` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}ia`,
        id: 'copy_menu3_ia',
        copy_code: `${prefix}ia `,
      },
    },
  })
}

handler.help = ['menu3']
handler.tags = ['main']
handler.command = ['menu3', 'menú3']

handler.group = true

export default handler
