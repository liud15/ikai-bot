// Plugin de HentaiLA para buscar y descargar hentai
// Usa la misma lógica que TioAnime: búsqueda -> detalle -> descarga por Mega
import { download, detail, search } from "../../lib/hentaila.js";
import { File } from "megajs";
import { createWriteStream, existsSync, unlinkSync } from 'fs';
import { pipeline } from 'stream/promises';
import { randomBytes } from 'crypto';
import { tmpPathFor } from '../../lib/tmp.js';
import Jimp from 'jimp';
import { LIMITS, streamToDisk, cleanupFileSync, resolveMediaKey, getFileSize, fmtSize } from '../../lib/download-utils.js'

const delay = ms => new Promise(r => setTimeout(r, ms));

// ── Opciones de descarga optimizadas (servidor con 6 GB RAM) ───────────────────
const STREAM_THRESHOLD_MB = 50;
const MAX_SIZE_MB = 2048;
const DOWNLOAD_OPTS = {
    maxConnections: 10,
    initialChunkSize: 1024 * 1024,
    chunkSizeIncrement: 1024 * 1024,
    maxChunkSize: 16 * 1024 * 1024
};

/** Envía un mensaje de forma segura, sin crashear si la conexión se cerró */
async function safeSend(conn, chat, content, opts = {}) {
    try {
        return await conn.sendMessage(chat, content, opts);
    } catch (e) {
        console.error('[hentaila] safeSend falló:', e.message);
        return null;
    }
}

/** Envía imagen con caption; si falla, reintenta como texto plano */
async function sendWithCover(conn, chat, coverUrl, caption, quoted) {
    // Intentar descargar el cover
    let coverBuffer = null;
    try {
        const res = await fetch(coverUrl, {
            headers: { 'Referer': 'https://hentaila.com/', 'User-Agent': 'Mozilla/5.0' },
            signal: AbortSignal.timeout(10000) // 10s timeout
        });
        if (res.ok) coverBuffer = Buffer.from(await res.arrayBuffer());
    } catch (e) { /* sin cover */ }

    // Intentar enviar con imagen
    if (coverBuffer) {
        const sent = await safeSend(conn, chat, {
            image: coverBuffer,
            caption,
            mimetype: 'image/jpeg'
        }, { quoted });
        if (sent) return sent;
    }

    // Fallback: enviar solo texto
    return await safeSend(conn, chat, { text: caption }, { quoted });
}

let handler = async (m, { command, usedPrefix, conn, text, args }) => {
    if (!text) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`USO INCORRECTO\`\`\` ⚠️\n\n ⌲ Ingresa el título o la URL de HentaiLA.\n\n ⌲ *Ejemplos:*\n   ▸ \`${usedPrefix + command} Honey Blonde\`\n   ▸ \`${usedPrefix + command} https://hentaila.com/media/honey-blonde-2\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);

    try {
        // Si el texto es una URL de hentaila, mostrar detalles
        if (text.includes('hentaila.com/media/')) {
            m.react("⌛");

            // Extraer el slug de la URL (quitar número de episodio si existe)
            let slug = text.split('/media/')[1].split('/')[0];
            let info = await detail(slug);

            if (info.error) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR DE BÚSQUEDA\`\`\` ❌\n\n ⌲ Error al obtener los detalles:\n   ▸ \`${info.error}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);

            let epsDisplay = info.episodes.slice(0, 40).map(e => `• Episodio ${e.ep}`).join('\n');
            let epsAbbrev = info.episodes.length > 40 ? `\n... y ${info.episodes.length - 40} episodios más.` : '';

            let cap = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🎬 \`\`\`HENTAILA - DOWNLOAD\`\`\` 🎬\n\n` +
                ` ⌲ *Título:* ${info.title}\n` +
                ` ⌲ *Sinopsis:* ${info.synopsis ? info.synopsis.substring(0, 250) + (info.synopsis.length > 250 ? '...' : '') : 'Sin sinopsis'}\n` +
                ` ⌲ *Géneros:* ${info.genres.join(', ') || 'N/A'}\n` +
                ` ⌲ *Categoría:* ${info.category}\n` +
                ` ⌲ *Estado:* ${info.status}\n` +
                ` ⌲ *Episodios:* ${info.total}\n\n` +
                `${epsDisplay}${epsAbbrev}\n\n` +
                `> ✧ Descargando todos los episodios automáticamente... ✧\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

            // Enviar con imagen del cover (fallback a texto si falla)
            await sendWithCover(conn, m.chat, info.cover, cap, m);

            let jpegThumbnail = undefined;
            if (info.cover) {
                try {
                    const buf = await (await fetch(info.cover)).arrayBuffer();
                    const sharp = (await import('sharp')).default;
                    const resized = await sharp(Buffer.from(buf)).resize(320).jpeg({ quality: 80 }).toBuffer();
                    jpegThumbnail = resized.toString('base64');
                } catch (e) {
                    console.error('[hentaila] Error redimensionando thumbnail:', e.message || e);
                }
            }

            let sortedEpisodes = info.episodes.sort((a, b) => parseInt(a.ep) - parseInt(b.ep));
            for (const episode of sortedEpisodes) {
                try {
                    const inf = await download(episode.link);

                    if (inf.error) {
                        await safeSend(conn, m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR DE LINKS\`\`\` ❌\n\n ⌲ No se pudieron obtener los links de descarga para el episodio ${episode.ep}.\n   ▸ \`${inf.error}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m });
                        continue;
                    }

                    if (!inf.dl.mega) {
                        await safeSend(conn, m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`SIN LINK MEGA\`\`\` ❌\n\n ⌲ No se encontró link de Mega para el episodio ${episode.ep}.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m });
                        continue;
                    }

                    const megaUrl = inf.dl.mega;
                    const file = File.fromURL(megaUrl);
                    await file.loadAttributes();

                    const fileSize = file.size || 0;
                    if (fileSize > MAX_SIZE_MB * 1024 * 1024) {
                        await safeSend(conn, m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`LÍMITE SUPERADO\`\`\` ❌\n\n ⌲ El archivo del episodio ${episode.ep} pesa más de ${MAX_SIZE_MB}MB.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m });
                        continue;
                    }
                    const sizeMB = (fileSize / 1024 / 1024).toFixed(1);
                    const epName = `${info.title} - ep ${episode.ep}.mp4`;
                    const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ \`\`\`EPISODIO DESCARGADO\`\`\` ✅\n\n ⌲ *${info.title} - Episodio ${episode.ep}*\n ⌲ *Tamaño:* ${sizeMB} MB\n ⌲ *Fuente:* Mega\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

                    if (fileSize / (1024 * 1024) > STREAM_THRESHOLD_MB) {
                        // Stream a disco para episodios grandes (>200 MB)
                        const tmpName = randomBytes(8).toString('hex') + '_ep' + episode.ep + '.mp4';
                        const tmpPath = tmpPathFor(fileSize / (1024 * 1024), tmpName);
                        try {
                            const stream = file.download(DOWNLOAD_OPTS);
                            await pipeline(stream, createWriteStream(tmpPath));
                            await conn.sendMessage(m.chat, {
                                document: { url: tmpPath },
                                mimetype: 'video/mp4',
                                fileName: epName,
                                caption,
                                jpegThumbnail,
                                contextInfo: { isForwarded: true, forwardingScore: 1 }
                            }, { quoted: m });
                        } finally {
                            try { if (existsSync(tmpPath)) unlinkSync(tmpPath); } catch (_) {}
                        }
                    } else {
                        // Buffer en RAM para episodios normales (≤200 MB)
                        const videoBuffer = await file.downloadBuffer(DOWNLOAD_OPTS);

                        if (!videoBuffer || videoBuffer.length < 1000) {
                            await safeSend(conn, m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ARCHIVO CORRUPTO\`\`\` ❌\n\n ⌲ El archivo descargado está vacío o corrupto para el episodio ${episode.ep}.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m });
                            continue;
                        }

                        await conn.sendFile(m.chat, videoBuffer, epName, caption, m, false, {
                            mimetype: 'video/mp4',
                            asDocument: true,
                            jpegThumbnail,
                            contextInfo: { isForwarded: true, forwardingScore: 1 }
                        });
                    }

                    // Pequeña pausa entre episodios para no saturar la conexión
                    await delay(2000);
                } catch (err) {
                    console.error('[hentaila] Error al descargar ep:', episode.ep, err);
                    await safeSend(conn, m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR EN DESCARGA\`\`\` ❌\n\n ⌲ Error al descargar el episodio ${episode.ep}:\n   ▸ \`${err.message}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m });
                }
            }
            m.react("✅");
        } else {
            // Búsqueda por nombre
            m.react('🔍');
            const results = await search(text);
            if (results.length === 0) {
                return await safeSend(conn, m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`SIN RESULTADOS\`\`\` ❌\n\n ⌲ No se encontraron resultados en HentaiLA.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m });
            }

            let cap = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🔍 \`\`\`HENTAILA - BUSCAR\`\`\` 🔍\n\n`;
            const displayResults = results.slice(0, 15);
            displayResults.forEach((res, index) => {
                cap += ` ⌲ *${index + 1}.* ${res.title}\n   ▸ *Categoría:* ${res.category}\n   ▸ *Link:* ${res.link}\n\n`;
            });
            cap += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

            // Enviar con imagen del primer resultado (fallback a texto si falla)
            await sendWithCover(conn, m.chat, displayResults[0].cover, cap, m);
            m.react("✅");
        }
    } catch (error) {
        console.error('Error en handler hentaila:', error);
        await safeSend(conn, m.chat, { text: '❌ Error al procesar la solicitud: ' + error.message }, { quoted: m });
    }
};

handler.command = ["hentaila", "hentailadl", "htla"];
handler.tags = ['download'];
handler.help = ["hentaila"];

handler.group = true

export default handler;

// handler.coin = 0 // removido por peticion
