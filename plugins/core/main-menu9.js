// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ 9 — GRUPOS & CONFIGURACIÓN (Native Flow mejorado)
//  Usa: #menu9 | #menú9
// ═══════════════════════════════════════════════════════════════════════════

import { sendMenuPanel } from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/DUSQ3r.jpg',
  'https://files.evogb.win/QTEAKB.jpg',
  'https://files.evogb.win/yCfDNb.jpg',
  'https://files.evogb.win/GuMA5k.jpg',
]

let handler = async (m, { conn, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'

  const txt = [
    `> ⚙️ *Moderación, bienvenida, protecciones activas y ajustes avanzados del grupo.*`,
    ``,
    `*▸ MODERACIÓN & BLACKLIST*`,
    `  • \`${prefix}kick @u\` · \`${prefix}promote @u\` · \`${prefix}del / ${prefix}delete\``,
    `  • \`${prefix}warn @u\` · \`${prefix}unwarn @u\` · \`${prefix}warnlist\` · \`${prefix}resetwarn @u\``,
    `  • \`${prefix}blagregarid\` · \`${prefix}bleliminarid\` · \`${prefix}blaver\``,
    ``,
    `*▸ COMUNICACIÓN & REGLAS*`,
    `  • \`${prefix}hidetag <txt>\` · \`${prefix}tag\` · \`${prefix}encuesta <txt>\``,
    `  • \`${prefix}reglas\` · \`${prefix}setreglas <txt>\` · \`${prefix}addregla <txt>\` · \`${prefix}delregla <n>\``,
    ``,
    `*▸ SILENCIAR, BIENVENIDA & ACTIVIDAD*`,
    `  • \`${prefix}silenciar @u\` · \`${prefix}dessilenciar @u\` · \`${prefix}grupo abrir / cerrar\``,
    `  • \`${prefix}welcome\` · \`${prefix}setwelcome\` · \`${prefix}setbye\``,
    `  • \`${prefix}inactivos\` · \`${prefix}activos\` · \`${prefix}alertainactivos\` · \`${prefix}kickinactivos\` · \`${prefix}actividad @u\``,
    ``,
    `*▸ ANTI-PROTECCIONES*`,
    `  • \`${prefix}antibot\` · \`${prefix}antidelete\` · \`${prefix}antilink\` · \`${prefix}antilink2\``,
    `  • \`${prefix}antiprivado\` · \`${prefix}antispam\` · \`${prefix}antisubbots\` · \`${prefix}antitoxic\``,
    `  • \`${prefix}antitrabas\` · \`${prefix}antiver\` · \`${prefix}antifake\` · \`${prefix}antillamadas\` · \`${prefix}nsfw\``,
    ``,
    `*▸ CONFIGURACIÓN & SISTEMA*`,
    `  • \`${prefix}config\` · \`${prefix}configuraciones\` · \`${prefix}efimeros\` · \`${prefix}setprimary\``,
    `  • \`${prefix}autoaceptar\` · \`${prefix}autorechazar\` · \`${prefix}autoresponder\` · \`${prefix}autosticker\` · \`${prefix}autolevelup\``,
    `  • \`${prefix}simi\` · \`${prefix}botlabel\` · \`${prefix}bot on / off\` · \`${prefix}games on / off\``,
    `  • \`${prefix}prefix\` · \`${prefix}restart\` · \`${prefix}update\` · \`${prefix}owner\` · \`${prefix}testbtn\` · \`${prefix}menua2ui\``,
    ``,
    `> 📢 _Avisos técnicos y actualizaciones del bot en nuestro canal oficial._`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 9,
    title: '⚙️ Grupos & Configuración',
    subtitle: 'Moderación, seguridad y ajustes del chat',
    text: txt,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '⚙️ Panel de Config', id: `${prefix}config` },
    },
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}hidetag`,
        id: 'copy_menu9_hidetag',
        copy_code: `${prefix}hidetag `,
      },
    },
  })
}

handler.help = ['menu9']
handler.tags = ['main']
handler.command = ['menu9', 'menú9']

handler.group = true

export default handler
