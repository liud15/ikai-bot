// ═══════════════════════════════════════════════════════════
//  MENÚ INTERACTIVO NATIVO — Meta Bloks / A2UI Engine (v0.9)
//  Renderiza tarjetas, imágenes, botones y columnas directamente
//  en WhatsApp sin requerir descarga de archivos (.html).
//  Comandos: #menua2ui | #menuwidget | #a2uimenu
// ═══════════════════════════════════════════════════════════

import { A2UIBuilder } from '../../lib/a2ui.js';
import { resolveSubbotCustomImage } from '../../lib/bot-context.js';
import fs from 'fs';
import path from 'path';

function clockString(ms) {
    const h = isNaN(ms) ? '--' : Math.floor(ms / 3600000) % 24;
    const m = isNaN(ms) ? '--' : Math.floor(ms / 60000) % 60;
    const s = isNaN(ms) ? '--' : Math.floor(ms / 1000) % 60;
    return [h, 'h ', m, 'm ', s, 's '].map(v => v.toString().padStart(2, '0')).join('');
}

let handler = async (m, { conn, args, usedPrefix }) => {
    const prefix = usedPrefix || '#';
    const userId = m.mentionedJid && m.mentionedJid[0] ? m.mentionedJid[0] : m.sender;
    const name = conn.getName(userId);
    const uptime = clockString(process.uptime() * 1000);
    const totalUsers = Object.keys(global.db?.data?.users || {}).length;
    const totalCommands = Object.values(global.plugins || {}).filter(v => v.help && v.tags).length;

    // Flags opcionales para pruebas:
    const enableAiSpoof = args.includes('ai') || args.includes('bot');
    const enableOrderQuote = args.includes('order');

    // 1. Construir la interfaz declarativa A2UI (Meta Bloks)
    const a2ui = new A2UIBuilder();

    // ── Tarjeta 1: Categorías del Bot ──────────────────────────
    a2ui.text('sec_title', '📋 Categorías Principales del Sistema', 'h2')
        .divider('sec_div', 'horizontal')
        .text('cat_desc', 'Selecciona cualquier categoría en los menús desplegables de abajo:', 'body')
        
        // Fila 1: Descargas
        .image('img_dl', 'https://files.evogb.win/2blbTd.jpg', { variant: 'icon', fit: 'cover' })
        .text('txt_dl', '📥 Descargas — YouTube, TikTok, Spotify, APKs', 'body')
        
        // Fila 2: Inteligencia Artificial
        .image('img_ai', 'https://files.evogb.win/TPzWim.jpg', { variant: 'icon', fit: 'cover' })
        .text('txt_ai', '🤖 IA & Bots — Gemini, ChatGPT, Generación de Imágenes', 'body')
        
        // Fila 3: Gacha & RPG
        .image('img_rpg', 'https://files.evogb.win/IzOWNV.jpg', { variant: 'icon', fit: 'cover' })
        .text('txt_rpg', '⚔️ RPG & Economía — Personajes, Banco, Minería y Harem', 'body')
        
        // Fila 4: Grupos & Seguridad
        .image('img_sec', 'https://files.evogb.win/DUSQ3r.jpg', { variant: 'icon', fit: 'cover' })
        .text('txt_sec', '🛡️ Grupos & Config — Antilink, Bienvenidas, Antispam', 'body')

        .column('section_col', [
            'sec_title', 'sec_div', 'cat_desc',
            'img_dl', 'txt_dl',
            'img_ai', 'txt_ai',
            'img_rpg', 'txt_rpg',
            'img_sec', 'txt_sec'
        ])
        .card('section_card', 'section_col');

    // ── Tarjeta 2: Perfil y Creador ─────────────────────────────
    const botDevNumber = global.owner?.[0]?.[0] || '5215649067926';
    const customA2uiAvatar = resolveSubbotCustomImage(conn, 'avatar') || resolveSubbotCustomImage(conn, 'menu');
    const devAvatarUrl = /^https?:\/\//i.test(customA2uiAvatar) ? customA2uiAvatar : 'https://files.evogb.win/88rsKC.jpg';
    a2ui.image('dev_avatar', devAvatarUrl, { variant: 'avatar', fit: 'cover' })
        .text('dev_name', global.botname || 'IKAI BOT MD', 'h2')
        .text('dev_role', '🌟 Bot Multifunción Multi-Device', 'body')
        .text('dev_desc', `Hola ${name}, bienvenido a la interfaz nativa A2UI.`, 'body')
        .divider('dev_div', 'horizontal')
        .text('btn_contact_text', '💬 Contactar al Creador', 'body')
        .button('btn_contact', 'btn_contact_text', `https://wa.me/${botDevNumber}`, 'primary')
        .column('dev_col', [
            'dev_avatar', 'dev_name', 'dev_role', 'dev_desc', 'dev_div', 'btn_contact'
        ], { align: 'center' })
        .card('dev_card', 'dev_col');

    // ── Tarjeta 3: Pie de Tarjeta ──────────────────────────────
    a2ui.text('footer_caption', `• ${global.botname || 'IKAI BOT'} | Uptime: ${uptime} •`, 'caption')
        .column('footer_col', ['footer_caption'], { align: 'center' })
        .card('footer_card', 'footer_col');

    // ── Ensamblado de la raíz ──────────────────────────────────
    a2ui.root(['dev_card', 'section_card', 'footer_card']);

    // 2. Preparar miniatura JPEG ligera (17 KB) para la cabecera (locationMessage)
    let thumbBuffer = null;
    try {
        const localThumb = path.join(process.cwd(), 'src', 'a2ui_thumb.jpg');
        if (fs.existsSync(localThumb)) {
            thumbBuffer = fs.readFileSync(localThumb);
        }
    } catch {}

    // 3. Botones nativos interactivos (nativeFlowMessage)
    const buttons = [
        {
            name: 'single_select',
            params: {
                title: '⚡ Explorar Categorías',
                sections: [
                    {
                        title: '⟡ CATEGORÍAS PRINCIPALES ⟡',
                        rows: [
                            { title: '📥 Descargas', description: 'YouTube, TikTok, Spotify, APKs', id: `${prefix}menu2` },
                            { title: '🤖 IA & Bots', description: 'Chat IA, imágenes, música y waifus', id: `${prefix}menu3` },
                            { title: '🌸 Gacha Anime', description: 'Roll, harem, trade y colección', id: `${prefix}menu4` },
                            { title: '💰 Economía & RPG', description: 'Perfil, banco, trabajo y familia', id: `${prefix}menu5` },
                            { title: '🎮 Minijuegos', description: 'Apuestas, cartas y juegos', id: `${prefix}menu6` },
                            { title: '🎭 Interacciones', description: 'Roleplay, expresiones y diversión', id: `${prefix}menu7` },
                            { title: '🛠️ Herramientas', description: 'Buscadores, stickers y tools', id: `${prefix}menu8` },
                            { title: '⚙️ Grupos & Config', description: 'Moderación, bienvenida y ajustes', id: `${prefix}menu9` }
                        ]
                    }
                ]
            }
        },
        {
            name: 'single_select',
            params: {
                title: '⚙️ Opciones Rápidas',
                sections: [
                    {
                        title: 'Sistema & Soporte',
                        rows: [
                            { title: '🤖 Ser Sub-Bot', description: 'Conecta tu propio bot secundario', id: `${prefix}serbot` },
                            { title: '📋 Menú Completo', description: 'Lista total de comandos', id: `${prefix}allmenu` },
                            { title: '⚡ Velocidad / Ping', description: 'Comprobar latencia del servidor', id: `${prefix}ping` },
                            { title: '🌐 Canal Oficial', description: 'Únete a nuestro canal', id: `${prefix}canal` }
                        ]
                    }
                ]
            }
        },
        {
            name: 'cta_url',
            params: {
                display_text: '🌐 Canal de WhatsApp',
                url: 'https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I',
                merchant_url: 'https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I'
            }
        }
    ];

    // 4. Parámetros de cintillo promocional y hoja deslizable
    const limitedTimeOffer = {
        text: `⚡ ${global.botname || 'IKAI BOT'} • Interfaz Nativa Meta Bloks Activa`,
        url: 'https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I',
        copy_code: '',
        expiration_time: null
    };

    const bottomSheet = {
        in_thread_buttons_limit: 2,
        divider_indices: [1, 2, 3, 4, 5, 999],
        button_index: 0
    };

    // 5. Cita de orden verificada (solo si se pide con #menua2ui order)
    const orderQuote = enableOrderQuote ? {
        itemCount: 1,
        status: 1,
        surface: 1,
        message: 'Sistema Activo ✓',
        orderTitle: `${global.botname || 'IKAI BOT'} Panel`,
        sellerJid: '0@s.whatsapp.net',
        thumbnail: thumbBuffer
    } : null;

    // 6. Texto del cuerpo y pie
    const bodyText = `▢ *SISTEMA NATIVO ACTIVO*\nⓘ *Usuario:* ${name}\nⓘ *Uptime:* ${uptime}\nⓘ *Usuarios:* ${totalUsers}\nⓘ *Comandos:* ${totalCommands}`;
    const footerText = `⌁ 𝙄𝙆𝘼𝙄 𝘽𝙊𝙏 𝙈𝘿 ⌁\nRAM: ${Math.round(process.memoryUsage().rss / 1024 / 1024)} MB | Node: ${process.version}`;

    // 7. Enviar usando conn.sendA2UI
    try {
        await conn.sendA2UI(
            m.chat,
            {
                title: `${global.botname || 'IKAI BOT'} • Menú`,
                subtitle: 'Selecciona una categoría abajo',
                body: bodyText,
                footer: footerText,
                a2ui,
                buttons,
                limitedTimeOffer,
                bottomSheet,
                orderQuote,
                aiBot: enableAiSpoof,
                location: {
                    name: `${global.botname || 'IKAI BOT'} • Menú Principal`,
                    address: '🏷️ Interfaz A2UI Nativa',
                    url: 'https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I',
                    jpegThumbnail: thumbBuffer
                },
                mentions: [m.sender, userId]
            },
            m
        );
    } catch (err) {
        console.error('[main-menu-a2ui] Error al enviar menú A2UI:', err);
        // Fallback a sendButtons clásico si ocurriera algún imprevisto
        await conn.sendButtons(
            m.chat,
            {
                title: `${global.botname || 'IKAI BOT'} • Menú`,
                text: `${bodyText}\n\n⚠️ *(Fallback a botones estándar)*`,
                footer: footerText,
                buttons
            },
            m
        );
    }
};

handler.help = ['menua2ui', 'menuwidget'];
handler.tags = ['main'];
handler.command = ['menua2ui', 'menuwidget', 'a2uimenu', 'menu2take1'];

handler.group = true

export default handler;
