// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 5 — ECONOMÍA & RPG (Native Flow mejorado)
//  Usa: #menu5 | #menú5
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/JqO6Mp.jpg',
  'https://files.evogb.win/DklKem.jpg',
  'https://files.evogb.win/mWFmHy.jpg',
  'https://files.evogb.win/A3AI7i.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> 💰 *Progresa tu perfil RPG, protege tus monedas y forma tu propia familia.*`,
    ``,
    `*▸ PERFIL, LOGROS & RANKING*`,
    `  • \`${prefix}perfil [@user]\` · \`${prefix}perfilhd\` · \`${prefix}setperfil\``,
    `  • \`${prefix}top <tipo>\` · \`${prefix}ranking\` · \`${prefix}gtop <tipo>\``,
    `  • \`${prefix}logros\` · \`${prefix}claimlogro <n>\` · \`${prefix}racha\``,
    ``,
    `*▸ BANCO & ECONOMÍA*`,
    `  • \`${prefix}bal\` · \`${prefix}deposit <n>\` · \`${prefix}withdraw <n>\` · \`${prefix}upgrade\``,
    `  • \`${prefix}transfer @u <n>\` · \`${prefix}regalar @u <item>\``,
    ``,
    `*▸ AVENTURA & ACTIVIDADES*`,
    `  • \`${prefix}daily\` · \`${prefix}work\` · \`${prefix}cazar\` · \`${prefix}aventura\` · \`${prefix}minar\``,
    `  • \`${prefix}cofre\` · \`${prefix}crimen\` · \`${prefix}robar @user\` · \`${prefix}apostar <n>\``,
    `  • \`${prefix}duelo @u <n>\` · \`${prefix}ppt <tipo>\``,
    ``,
    `*▸ SALUD, TIENDA & MAPA*`,
    `  • \`${prefix}heal\` · \`${prefix}hospital\` · \`${prefix}inv\` · \`${prefix}usar <item>\``,
    `  • \`${prefix}shop\` · \`${prefix}buy <item>\` · \`${prefix}mapa\` · \`${prefix}bestiario\` · \`${prefix}levelup\``,
    ``,
    `*▸ SISTEMA FAMILIAR*`,
    `  • \`${prefix}pareja @u\` · \`${prefix}aceptarpareja\` · \`${prefix}divorcio\``,
    `  • \`${prefix}adoptar @u\` · \`${prefix}aceptaradopcion\` · \`${prefix}desheredar @u\` · \`${prefix}emancipar\``,
    `  • \`${prefix}familia\` · \`${prefix}arbolfamilia\` · \`${prefix}arbolhd\` · \`${prefix}familiatop\``,
    `  • \`${prefix}familydaily\` · \`${prefix}herencia\` · \`${prefix}certificado\` · \`${prefix}cumple DD/MM\``,
    ``,
    `> 📢 _Recompensas y temporadas RPG activas en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 5,
    title: '💰 Economía, RPG & Familia',
    subtitle: 'Perfil, banco, aventuras, tienda y clanes',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '🎁 Reclamar Daily', id: `${prefix}daily` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}perfil`,
        id: 'copy_menu5_perfil',
        copy_code: `${prefix}perfil`,
      },
    },
  })
}

handler.help = ['menu5']
handler.tags = ['main']
handler.command = ['menu5', 'menú5']

handler.group = true

export default handler
