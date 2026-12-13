// 🍄 SUPER MARIO BROS. 3 — Juego HTML5 Interactivo dentro de WhatsApp
// Arquitectura clonada: Meta AI Rich Response (embedded_screens + FOAIDNixelButtonSheets + GenAIaeacdsnwHtmlPrimitive)
// By IKAIBOT-MD

import { sendMario3 } from '../../lib/meta-ai-html.js';

let handler = async (m, { conn }) => {
    try {
        await m.react('🍄');
    } catch {
        // Ignorar si no se puede reaccionar
    }

    try {
        await sendMario3(conn, m.chat);
    } catch (err) {
        console.error('[MARIO 3 ERROR]:', err);
        m.reply(`❌ Ocurrió un error al enviar Super Mario Bros. 3:\n${err.message}`);
    }
};

handler.help = ['mario3', 'supermario', 'mariobros3'];
handler.tags = ['juegos'];
handler.command = /^(mario3|supermario|mariobros3)$/i;

handler.group = true

export default handler;
