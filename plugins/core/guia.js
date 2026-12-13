// ═══════════════════════════════════════════════════════════
//  GUÍA RÁPIDA DE BIENVENIDA — Onboarding persuasivo + Native Flow
//  Usa: #guia | #guía | #guide
// ═══════════════════════════════════════════════════════════

let handler = async (m, { conn, usedPrefix }) => {
    const rawName = typeof conn?.getName === 'function' ? conn.getName(m.sender) : '';
    const name = (rawName && !/^\d+$/.test(rawName)) ? rawName : 'explorador/a';
    const prefix = usedPrefix || '#';

    const guiaText = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ✨ \`\`\`BIENVENIDO A ${String(global.botname || 'IKAIBOT-MD').toUpperCase()}\`\`\` ✨\n\n` +
    `Hola, *${name}* 👋\n` +
    `Acabas de entrar a un bot pensado para que *no te aburras ni 5 minutos*. No necesitas memorizar nada: prueba *1 solo comando* y mira cómo responde.\n\n` +
    `⚡ *TU PRIMER LOGRO EN 5 SEGUNDOS:*\n` +
    `   ▸ \`${prefix}rw\` — Saca tu primer personaje anime antes que te lo ganen\n` +
    `   ▸ \`${prefix}daily\` — Reclama tu bono gratis y empieza tu racha\n` +
    `   ▸ \`${prefix}as\` — Responde a un video/audio y crea un *sticker que suena*\n\n` +
    `🎯 *¿QUÉ PUEDES HACER AQUÍ?*\n` +
    ` ⌲ *Crear & Sorprender (Stickers + IA):*\n` +
    `   ▸ \`${prefix}s\` *(foto/video → sticker)* · \`${prefix}toghibli\` *(tu foto estilo Ghibli)*\n` +
    `   ▸ \`${prefix}ia <duda>\` *(chat inteligente)* · \`${prefix}imagen <idea>\` *(arte IA)*\n\n` +
    ` ⌲ *Coleccionar & Competir (Gacha + RPG):*\n` +
    `   ▸ \`${prefix}rw\` + \`${prefix}claim\` *(arma tu harem exclusivo)*\n` +
    `   ▸ \`${prefix}work\` · \`${prefix}bal\` · \`${prefix}top\` *(compite por el #1 del grupo)*\n\n` +
    ` ⌲ *Música & Videos al Instante:*\n` +
    `   ▸ \`${prefix}play <canción>\` *(audio MP3 en segundos)*\n` +
    `   ▸ \`${prefix}tiktok <link>\` *(descarga limpia sin marca de agua)*\n\n` +
    `🤖 *¿QUIERES TU PROPIO BOT?*\n` +
    `   ▸ Vincula tu número gratis como Sub-Bot con \`${prefix}code\` o \`${prefix}qr\`.\n\n` +
    `💡 *Regla de oro:* usa siempre el prefijo *${prefix}* al inicio, deja ~2s entre comandos para máxima velocidad y toca *Ver Menú* abajo cuando quieras descubrir los 200+ trucos ocultos.\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

    const buttons = [
        {
            name: 'quick_reply',
            params: {
                display_text: '📋 Abrir Menú Completo',
                id: `${prefix}menu`
            }
        },
        {
            name: 'quick_reply',
            params: {
                display_text: '🎴 Probar Gacha Ahora',
                id: `${prefix}rw`
            }
        },
        {
            name: 'quick_reply',
            params: {
                display_text: '🎁 Reclamar Bono Diario',
                id: `${prefix}daily`
            }
        },
        {
            name: 'single_select',
            params: {
                title: '✦ Elegir por lo que buscas ✦',
                sections: [
                    {
                        title: '⟡ ACCESOS DIRECTOS POR INTERÉS ⟡',
                        rows: [
                            {
                                title: '🎨 Stickers con Audio & Tools',
                                description: 'Stickers normales, stickers con audio (.as), HD y más',
                                id: `${prefix}menu8`
                            },
                            {
                                title: '🎴 Gacha & Waifus Anime',
                                description: 'Tira personajes, intercambia y arma tu colección',
                                id: `${prefix}menu4`
                            },
                            {
                                title: '🎵 Descargas Música & Videos',
                                description: 'YouTube MP3/MP4, TikTok, Instagram, Anime y Manga',
                                id: `${prefix}menu2`
                            },
                            {
                                title: '💰 Economía, Trabajos & Familia',
                                description: 'Monedas, banco, mazmorras, matrimonio y ranking',
                                id: `${prefix}menu5`
                            },
                            {
                                title: '🤖 Inteligencia Artificial & Sub-Bot',
                                description: 'Chat IA, imágenes, música y crea tu propio Sub-Bot',
                                id: `${prefix}menu3`
                            },
                            {
                                title: '🎮 Minijuegos & Apuestas',
                                description: 'Blackjack, Crash, Minas, Ruleta, Wordle y más',
                                id: `${prefix}menu6`
                            }
                        ]
                    }
                ]
            }
        }
    ];

    const content = {
        title: `✨ Guía Rápida — ${global.botname || 'IkaiBot-MD'}`,
        subtitle: 'Empieza en 5 segundos con tu primer comando',
        text: guiaText,
        footer: global.wm || global.botname || 'IKAIBOT-MD By Liu',
        buttons,
        mentions: [m.sender]
    };

    if (typeof conn?.sendButtons === 'function') {
        try {
            await conn.sendButtons(m.chat, content, m);
            return;
        } catch (err) {
            console.warn('[guia.js] Fallback a texto plano:', err?.message || err);
        }
    }

    await conn.reply(m.chat, guiaText, m);
};

handler.help = ['guia'];
handler.tags = ['main', 'core'];
handler.command = ['guia', 'guía', 'guide'];

handler.group = true

export default handler;
