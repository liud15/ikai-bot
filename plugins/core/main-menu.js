// ═══════════════════════════════════════════════════════════════════════════
//  MENÚ PRINCIPAL — Portada Native Flow + Vista Carrusel / Bandeja
//  Usa: #menu | #menú | #help   (opcional: #menu carrusel | #menu bandeja)
// ═══════════════════════════════════════════════════════════════════════════

import {
  formatMenuUptime,
  sendMenuPanel,
  sendMenuCarousel,
} from '../../lib/menu-ui.js'

const menuImages = [
  'https://files.evogb.win/ZIyYmC.jpg',
  'https://files.evogb.win/sbjh0c.jpg',
  'https://files.evogb.win/1Ct3iV.jpg',
  'https://files.evogb.win/NvLHnW.jpg',
  'https://files.evogb.win/Iem6Db.jpg',
  'https://files.evogb.win/V4JiYr.jpg',
  'https://files.evogb.win/ai1KQZ.jpg',
  'https://files.evogb.win/UoU7Ti.jpg',
]

let handler = async (m, { conn, args, usedPrefix }) => {
  const userId = m.mentionedJid?.[0] || m.sender
  const prefix = usedPrefix || '#'
  const name = conn.getName(userId)
  const uptime = formatMenuUptime(process.uptime() * 1000)
  const totalreg = Object.keys(global.db?.data?.users || {}).length
  const totalCommands = Object.values(global.plugins || {}).filter(v => v.help && v.tags).length

  const now = new Date()
  let week = now.toLocaleDateString('es', { weekday: 'long' })
  week = week.charAt(0).toUpperCase() + week.slice(1)
  const date = now.toLocaleDateString('es', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  const myJid = conn.user?.jid || conn.user?.id || ''
  const myPhone = myJid.split('@')[0].split(':')[0].replace(/\D/g, '')
  const mainPhone = (global.conn?.user?.jid || '').split('@')[0].split(':')[0].replace(/\D/g, '')
  const isMainBot = (global.conn?.user?.jid && myJid === global.conn.user.jid) || (myPhone && myPhone === mainPhone)

  let botTierLabel = '🌟 Bot Principal'
  if (!isMainBot) {
    const premSubs = Object.keys(global.db?.data?.premiumSubbots || {})
    const isPrem = premSubs.some(pn => pn === myPhone || myPhone.endsWith(pn) || pn.endsWith(myPhone))
    botTierLabel = isPrem ? '⭐ Sub-Bot Premium' : '🆓 Sub-Bot Free'
  }

  const sub = (args?.[0] || '').toLowerCase()
  if (['carrusel', 'carousel', 'cards', 'slide'].includes(sub)) {
    try {
      return await sendMenuCarousel({
        conn,
        m,
        prefix,
        botTierLabel,
        uptime,
        totalreg,
        totalCommands,
        name,
        imageUrls: menuImages,
        mentions: [m.sender, userId],
      })
    } catch (err) {
      console.warn('[main-menu.js] Falló carrusel, usando vista panel:', err?.message || err)
    }
  }

  const layoutMode = ['bandeja', 'sheet', 'compacto'].includes(sub) ? 'sheet' : 'list'
  const botTitle = global.botname || 'IKAI BOT MD'

  const txt = [
    `¡Hola, *${name}*! 👋 Bienvenido al panel de *${botTitle}*.`,
    ``,
    `> *Estado del sistema*`,
    `> ◈ *Tipo:* ${botTierLabel}`,
    `> ◈ *Fecha:* ${week}, ${date}`,
    `> ◈ *Activo:* ${uptime}`,
    `> ◈ *Usuarios:* ${totalreg} · *Comandos:* ${totalCommands}`,
    ``,
    `*📂 Categorías disponibles*`,
    `  ▸ *${prefix}menu2* — Descargas & Anime`,
    `  ▸ *${prefix}menu3* — IA & Sub-Bots`,
    `  ▸ *${prefix}menu4* — Gacha Anime`,
    `  ▸ *${prefix}menu5* — Economía & RPG`,
    `  ▸ *${prefix}menu6* — Juegos & Casino`,
    `  ▸ *${prefix}menu7* — Interacciones & Fun`,
    `  ▸ *${prefix}menu8* — Búsquedas, Stickers & Tools`,
    `  ▸ *${prefix}menu9* — Grupos & Config`,
    ``,
    `> 📢 *Novedades, avisos y lanzamientos:* únete a nuestro canal oficial desde el botón de abajo.`,
  ].join('\n')

  return sendMenuPanel({
    conn,
    m,
    prefix,
    menuNumber: 1,
    title: `👑 ${botTitle}`,
    subtitle: `${botTierLabel} · ${totalCommands} comandos activos`,
    text: txt,
    footer: `${botTitle} • Despliega las categorías o prueba el carrusel`,
    imageUrls: menuImages,
    mentions: [m.sender, userId],
    layoutMode,
    quickAction: {
      name: 'quick_reply',
      params: { display_text: '🤖 Crear Sub-Bot', id: `${prefix}code` },
    },
    extraQuickActions: [
      {
        name: 'quick_reply',
        params: { display_text: '🎠 Vista Carrusel', id: `${prefix}menu carrusel` },
      },
    ],
    copyAction: {
      name: 'cta_copy',
      params: {
        display_text: `📋 Copiar ${prefix}play`,
        id: 'copy_menu_play',
        copy_code: `${prefix}play `,
      },
    },
  })
}

handler.help = ['menu']
handler.tags = ['main']
handler.command = ['menu', 'menú', 'help']

handler.group = true

export default handler
