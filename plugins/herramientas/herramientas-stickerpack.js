import crypto from 'crypto';

/**
 * Sticker Pack Manager
 * Guarda paquetes de stickers (stickerPackMessage) respondiendo al mensaje
 * con .stickerpack add, y permite re-enviarlos a cualquier chat.
 * 
 * ⚠️ Los packs guardados dependen de los servidores de WhatsApp (directPath/mediaKey)
 *    y pueden expirar después de ~30 días.
 */

let handler = async (m, { conn, text, usedPrefix, command, isOwner }) => {
    if (!global.db.data.stickerPacks) global.db.data.stickerPacks = [];

    const packs = global.db.data.stickerPacks;
    const args = (text || '').trim().split(/\s+/);
    const subcommand = args[0]?.toLowerCase();

    // ── Sin argumentos: mostrar ayuda ──
    if (!subcommand) {
        return m.reply(
            `📦 *Sticker Pack Manager*\n\n` +
            `*Comandos:*\n` +
            `> ▸ ${usedPrefix + command} add — Guardar pack (responde a un paquete de stickers)\n` +
            `> ▸ ${usedPrefix + command} list — Ver packs guardados\n` +
            `> ▸ ${usedPrefix + command} send <n°> — Enviar un pack al chat\n` +
            `> ▸ ${usedPrefix + command} info <n°> — Ver detalles de un pack\n` +
            `> ▸ ${usedPrefix + command} del <n°> — Eliminar un pack\n\n` +
            `*¿Cómo guardar un pack?*\n` +
            `1. Envía o recibe un paquete de stickers en el chat\n` +
            `2. Responde a ese mensaje con *${usedPrefix + command} add*\n\n` +
            `⚠️ _Los packs guardados pueden expirar después de ~30 días_`
        );
    }

    // ── ADD: Guardar un pack desde mensaje citado o directo ──
    if (subcommand === 'add' || subcommand === 'guardar' || subcommand === 'save') {

        // Buscar el stickerPackMessage en el mensaje citado o en el mensaje directo
        let stickerPackData = null;

        // Opción 1: El usuario responde/cita a un stickerPackMessage
        if (m.quoted) {
            if (m.quoted.mtype === 'stickerPackMessage') {
                // m.quoted.vM.message contiene el quotedMessage completo
                stickerPackData = m.quoted.vM.message;
            }
        }

        // Opción 2: El mensaje mismo es un stickerPackMessage (por si llega combinado)
        if (!stickerPackData && m.message?.stickerPackMessage) {
            stickerPackData = m.message;
        }

        if (!stickerPackData) {
            return m.reply(
                `❌ *No se encontró un paquete de stickers*\n\n` +
                `Debes *responder/citar* un mensaje de paquete de stickers.\n` +
                `Ejemplo: Recibe un pack → desliza para responder → escribe *${usedPrefix + command} add*`
            );
        }

        // Extraer datos del pack
        const packMsg = stickerPackData.stickerPackMessage;
        if (!packMsg) {
            return m.reply('❌ *El mensaje citado no contiene un paquete de stickers válido*');
        }

        const packName = packMsg.name || 'Sin nombre';
        const packId = packMsg.stickerPackId || crypto.randomBytes(8).toString('hex');
        const stickerCount = packMsg.stickers?.length || 0;

        // Verificar si ya existe un pack con el mismo ID
        const existsIndex = packs.findIndex(p => p.packId === packId);
        if (existsIndex !== -1) {
            return m.reply(
                `📦 Este paquete ya está guardado como *#${existsIndex + 1} — ${packs[existsIndex].name}* (${packs[existsIndex].stickerCount} stickers)\n\n` +
                `_Usa ${usedPrefix + command} send ${existsIndex + 1} para enviarlo_`
            );
        }

        // Construir el mensaje completo para relay
        // Necesitamos messageContextInfo con messageSecret para que el relay funcione
        const messageToSave = {
            messageContextInfo: stickerPackData.messageContextInfo || {
                messageSecret: crypto.randomBytes(32).toString('base64')
            },
            stickerPackMessage: packMsg
        };

        const savedPack = {
            packId,
            name: packName,
            publisher: packMsg.publisher || 'Desconocido',
            stickerCount,
            savedBy: m.sender,
            savedAt: Date.now(),
            message: JSON.parse(JSON.stringify(messageToSave))
        };

        packs.push(savedPack);

        const expireDate = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
        const expireStr = expireDate.toLocaleDateString('es-ES', { day: '2-digit', month: '2-digit', year: 'numeric' });

        await m.reply(
            `✅ *Paquete de stickers guardado*\n\n` +
            `📦 *Nombre:* ${packName}\n` +
            `👤 *Publisher:* ${savedPack.publisher}\n` +
            `🎨 *Stickers:* ${stickerCount}\n` +
            `💾 *Guardado por:* @${m.sender.split('@')[0]}\n` +
            `📋 *ID:* #${packs.length}\n\n` +
            `⚠️ _Este pack puede expirar aprox. el ${expireStr} (~30 días)_\n\n` +
            `_Usa ${usedPrefix + command} send ${packs.length} para enviarlo_\n` +
            `_Usa ${usedPrefix + command} list para ver todos los packs_`,
            null,
            { mentions: [m.sender] }
        );

        return;
    }

    // ── LIST: Listar todos los packs ──
    if (subcommand === 'list' || subcommand === 'lista') {
        if (packs.length === 0) {
            return m.reply(
                `📭 *No hay paquetes de stickers guardados*\n\n` +
                `_Responde a un paquete de stickers con ${usedPrefix + command} add para guardarlo_`
            );
        }

        let listText = `📦 *Paquetes de Stickers Guardados* (${packs.length})\n\n`;

        for (let i = 0; i < packs.length; i++) {
            const p = packs[i];
            const savedDate = new Date(p.savedAt).toLocaleDateString('es-ES', {
                day: '2-digit', month: '2-digit', year: 'numeric'
            });

            const daysElapsed = Math.floor((Date.now() - p.savedAt) / (24 * 60 * 60 * 1000));
            const daysLeft = Math.max(0, 30 - daysElapsed);
            const statusIcon = daysLeft > 15 ? '🟢' : daysLeft > 5 ? '🟡' : '🔴';

            listText += `*#${i + 1}* — ${p.name}\n`;
            listText += `   🎨 ${p.stickerCount} stickers · 👤 ${p.publisher}\n`;
            listText += `   📅 ${savedDate} · ${statusIcon} ~${daysLeft}d restantes\n\n`;
        }

        listText += `_Usa ${usedPrefix + command} send <n°> para enviar un pack_`;

        return m.reply(listText);
    }

    // ── SEND: Enviar un pack al chat ──
    if (subcommand === 'send' || subcommand === 'enviar') {
        const num = parseInt(args[1]);

        if (!num || num < 1 || num > packs.length) {
            return m.reply(
                `❌ *Número inválido*\n\n` +
                `Usa: ${usedPrefix + command} send <1-${packs.length || '?'}>\n` +
                `Usa: ${usedPrefix + command} list — para ver los packs disponibles`
            );
        }

        const pack = packs[num - 1];

        if (!pack.message) {
            return m.reply('❌ *Este pack no tiene datos de mensaje guardados*');
        }

        await conn.sendMessage(m.chat, { react: { text: '📦', key: m.key } });

        try {
            const daysElapsed = Math.floor((Date.now() - pack.savedAt) / (24 * 60 * 60 * 1000));

            if (daysElapsed > 30) {
                await m.reply(
                    `⚠️ *Advertencia:* Este pack fue guardado hace ${daysElapsed} días.\n` +
                    `Es posible que haya expirado y no se muestre correctamente.`
                );
            }

            // Asegurar que el mensaje tiene messageContextInfo con messageSecret
            const messageToRelay = { ...pack.message };
            if (!messageToRelay.messageContextInfo?.messageSecret) {
                messageToRelay.messageContextInfo = {
                    ...(messageToRelay.messageContextInfo || {}),
                    messageSecret: crypto.randomBytes(32).toString('base64')
                };
            }

            await conn.relayMessage(m.chat, messageToRelay, {
                additionalNodes: []
            });

            await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });
        } catch (err) {
            console.error('[StickerPack] Error al enviar pack:', err);
            await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            await m.reply(
                `❌ *Error al enviar el pack*\n\n` +
                `Es posible que el pack haya expirado (los datos de media duran ~30 días en WhatsApp).`
            );
        }

        return;
    }

    // ── INFO: Detalles de un pack ──
    if (subcommand === 'info') {
        const num = parseInt(args[1]);

        if (!num || num < 1 || num > packs.length) {
            return m.reply(`❌ Usa: ${usedPrefix + command} info <1-${packs.length || '?'}>`);
        }

        const p = packs[num - 1];
        const savedDate = new Date(p.savedAt).toLocaleDateString('es-ES', {
            day: '2-digit', month: '2-digit', year: 'numeric',
            hour: '2-digit', minute: '2-digit'
        });
        const daysElapsed = Math.floor((Date.now() - p.savedAt) / (24 * 60 * 60 * 1000));
        const daysLeft = Math.max(0, 30 - daysElapsed);
        const statusIcon = daysLeft > 15 ? '🟢' : daysLeft > 5 ? '🟡' : '🔴';

        const stickers = p.message?.stickerPackMessage?.stickers || [];
        let stickerList = '';
        for (let i = 0; i < Math.min(stickers.length, 20); i++) {
            const s = stickers[i];
            const type = s.isAnimated ? '🎬' : s.isLottie ? '✨' : '🖼️';
            stickerList += `   ${type} ${s.fileName || `sticker_${i + 1}`}\n`;
        }
        if (stickers.length > 20) {
            stickerList += `   ... y ${stickers.length - 20} más\n`;
        }

        return m.reply(
            `📦 *Pack #${num} — Detalles*\n\n` +
            `📛 *Nombre:* ${p.name}\n` +
            `👤 *Publisher:* ${p.publisher}\n` +
            `🎨 *Stickers:* ${p.stickerCount}\n` +
            `💾 *Guardado por:* @${p.savedBy?.split('@')[0] || 'desconocido'}\n` +
            `📅 *Fecha:* ${savedDate}\n` +
            `${statusIcon} *Vigencia estimada:* ~${daysLeft} días restantes\n` +
            `🔑 *Pack ID:* ${p.packId}\n\n` +
            (stickerList ? `*Stickers:*\n${stickerList}\n` : '') +
            `⚠️ _Los datos de media expiran después de ~30 días_`,
            null,
            { mentions: [p.savedBy] }
        );
    }

    // ── DEL: Eliminar un pack ──
    if (subcommand === 'del' || subcommand === 'delete' || subcommand === 'eliminar') {
        const num = parseInt(args[1]);

        if (!num || num < 1 || num > packs.length) {
            return m.reply(`❌ Usa: ${usedPrefix + command} del <1-${packs.length || '?'}>`);
        }

        const pack = packs[num - 1];

        if (pack.savedBy !== m.sender && !isOwner) {
            return m.reply('❌ *Solo quien guardó este pack o el owner puede eliminarlo*');
        }

        const removed = packs.splice(num - 1, 1)[0];
        return m.reply(`🗑️ *Pack eliminado:* ${removed.name} (${removed.stickerCount} stickers)`);
    }

    // ── Subcomando no reconocido ──
    return m.reply(`❌ Subcomando no reconocido. Usa *${usedPrefix + command}* para ver la ayuda.`);
};

handler.help = ['stickerpack', 'stickerpack add', 'stickerpack list', 'stickerpack send <n°>', 'stickerpack del <n°>'];
handler.tags = ['tools'];
handler.command = ['stickerpack', 'packsticker', 'stpack'];

handler.group = true

export default handler;
