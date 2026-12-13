// Plugin de TioAnime con descarga vía Mega / Mediafire / Streaming directo
// Soporta: búsqueda, ficha de anime, descarga individual y descarga por bloques
// Incluye soporte para doblaje latino (buscar con "audio latino")
// Comandos: !tioanime, !tio, !animelat
import { search, detail, getEpisodeServers, scrapeMediafire, resolveYourUpload, resolveOkru } from '../../lib/tioanime.js';
import { File as MegaFile } from 'megajs';
import { existsSync, mkdirSync, unlinkSync } from 'fs';
import { randomBytes } from 'crypto';
import { botTmpDir, botMediaDir, tmpPathFor } from '../../lib/tmp.js';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';
import { LIMITS, streamToDisk, cleanupFileSync, getFileSize, fmtSize } from '../../lib/download-utils.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_SIZE_MB = 2048;
const MAX_BLOCK_SIZE = 10;
const STREAM_THRESHOLD_MB = 50;

const DOWNLOAD_OPTS = {
    maxConnections: 10,
    initialChunkSize: 1024 * 1024,
    chunkSizeIncrement: 1024 * 1024,
    maxChunkSize: 16 * 1024 * 1024
};

// ───────────────────────────────────────────────────────────────────────────────
// Descarga UN episodio y lo envía al chat
// Prioridad: Mediafire → Mega → Streaming directo (YourUpload/Okru) → error
// ───────────────────────────────────────────────────────────────────────────────
async function downloadAndSendEpisode(conn, m, title, slug, epNum, coverUrl = null) {
    // 1. Obtener servidores del episodio
    const episodeUrl = `https://tioanime.com/ver/${slug}-${epNum}`;
    const { mediafireLinks, megaLinks, servers, downloadLinks, error: srvErr } = await getEpisodeServers(episodeUrl);

    let jpegThumbnail = undefined;
    if (coverUrl) {
        try {
            const buf = await (await fetch(coverUrl)).arrayBuffer();
            const sharp = (await import('sharp')).default;
            const resized = await sharp(Buffer.from(buf)).resize(320).jpeg({ quality: 80 }).toBuffer();
            jpegThumbnail = resized.toString('base64');
        } catch (e) {
            // Thumbnail es opcional, no bloquear por esto
        }
    }

    // ── Intentar Mediafire primero ─────────────────────────────────────────────
    if (mediafireLinks && mediafireLinks.length > 0) {
        let tmpPath;
        try {
            const mfLink = mediafireLinks[0].url;
            const { dl, sizeMB, cookies } = await scrapeMediafire(mfLink);

            if (sizeMB > MAX_SIZE_MB) {
                await conn.reply(m.chat,
                    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${sizeMB.toFixed(0)} MB (límite: ${MAX_SIZE_MB}MB)\n\n> ✧ Descarga manual: ${dl} ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
                return false;
            }

            tmpPath = await streamToDisk(dl, {
                headers: {
                    'User-Agent': UA,
                    'Referer': 'https://www.mediafire.com/',
                    'Cookie': cookies
                },
                maxBytes: MAX_SIZE_MB * 1024 * 1024,
                ext: '.mp4'
            });

            const realBytes = await getFileSize(tmpPath);
            const realMB = realBytes / (1024 * 1024);
            const realFilesize = realMB >= 1024 ? `${(realMB / 1024).toFixed(2)} GB` : `${Math.round(realMB)} MB`;
            const safeTitle = title.replace(/[/\\:*?"<>|]/g, '').substring(0, 50);
            const lang = mediafireLinks[0].lang || 'SUB';

            await conn.sendMessage(m.chat, {
                document: { url: tmpPath },
                mimetype: 'video/mp4',
                fileName: `${safeTitle} - Ep ${epNum}.mp4`,
                caption: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎬 \`\`\`${title.toUpperCase()}\`\`\` 🎬\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Audio:* ${lang}\n ⌲ *Fuente:* TioAnime (Mediafire)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                jpegThumbnail,
                contextInfo: { isForwarded: true, forwardingScore: 1 }
            }, { quoted: m });
            return true;
        } catch (err) {
            console.error(`[tioanime] Mediafire falló para ep ${epNum}:`, err.message);
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath);
        }
    }

    // ── Fallback: Mega ────────────────────────────────────────────────
    if (megaLinks && megaLinks.length > 0) {
        try {
            const megaUrl = megaLinks[0].url;
            const megaFile = MegaFile.fromURL(megaUrl);
            await megaFile.loadAttributes();

            const fileSize = megaFile.size || 0;
            const sizeMB = fileSize / (1024 * 1024);
            const realFilesize = sizeMB >= 1024 ? `${(sizeMB / 1024).toFixed(2)} GB` : `${Math.round(sizeMB)} MB`;

            if (sizeMB > MAX_SIZE_MB) {
                await conn.reply(m.chat,
                    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize} (límite: ${MAX_SIZE_MB}MB)\n\n ⌲ *Descarga manual:*\n   ▸ ${megaUrl}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
                return false;
            }

            const safeTitle = title.replace(/[/\\:*?"<>|]/g, '').substring(0, 50);
            const sendFilename = `${safeTitle} - Ep ${epNum}.mp4`;
            const lang = megaLinks[0].lang || 'SUB';
            const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎬 \`\`\`${title.toUpperCase()}\`\`\` 🎬\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Audio:* ${lang}\n ⌲ *Fuente:* TioAnime (Mega)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

            if (sizeMB > STREAM_THRESHOLD_MB) {
                const tmpName = randomBytes(8).toString('hex') + '_tioanime.mp4';
                const tmpPath = tmpPathFor(sizeMB, tmpName);
                try {
                    const stream = megaFile.download(DOWNLOAD_OPTS);
                    await pipeline(stream, createWriteStream(tmpPath));
                    await conn.sendMessage(m.chat, {
                        document: { url: tmpPath },
                        mimetype: 'video/mp4',
                        fileName: sendFilename,
                        caption,
                        jpegThumbnail,
                        contextInfo: { isForwarded: true, forwardingScore: 1 }
                    }, { quoted: m });
                } finally {
                    try { if (existsSync(tmpPath)) unlinkSync(tmpPath); } catch (_) {}
                }
            } else {
                const fileBuffer = await megaFile.downloadBuffer(DOWNLOAD_OPTS);
                if (!fileBuffer || fileBuffer.length < 100) throw new Error('Archivo vacío o corrupto');
                await conn.sendFile(
                    m.chat,
                    fileBuffer,
                    sendFilename,
                    caption,
                    m,
                    false,
                    {
                        mimetype: 'video/mp4',
                        asDocument: true,
                        jpegThumbnail,
                        contextInfo: { isForwarded: true, forwardingScore: 1 }
                    }
                );
            }
            return true;
        } catch (err) {
            console.error(`[tioanime] Mega falló para ep ${epNum}:`, err.message);
        }
    }

    // ── Fallback: Streaming directo (YourUpload / Okru) ───────────────
    for (const s of (servers || [])) {
        let directUrl = null;
        let tmpPath;
        try {
            if (s.server === 'yourupload') directUrl = await resolveYourUpload(s.url);
            else if (s.server === 'okru' || s.server === 'ok.ru') directUrl = await resolveOkru(s.url);

            if (directUrl) {
                tmpPath = await streamToDisk(directUrl, {
                    headers: { 'User-Agent': UA, 'Referer': s.url },
                    maxBytes: MAX_SIZE_MB * 1024 * 1024,
                    ext: '.mp4'
                });

                const realBytes = await getFileSize(tmpPath);
                const realMB = realBytes / (1024 * 1024);

                if (realMB > MAX_SIZE_MB || realMB < 0.01) {
                    if (tmpPath) cleanupFileSync(tmpPath);
                    continue;
                }

                const realFilesize = realMB >= 1024 ? `${(realMB / 1024).toFixed(2)} GB` : `${Math.round(realMB)} MB`;
                const safeTitle = title.replace(/[/\\:*?"<>|]/g, '').substring(0, 50);

                await conn.sendMessage(m.chat, {
                    document: { url: tmpPath },
                    mimetype: 'video/mp4',
                    fileName: `${safeTitle} - Ep ${epNum}.mp4`,
                    caption: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎬 \`\`\`${title.toUpperCase()}\`\`\` 🎬\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Fuente:* TioAnime (${s.server})\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                    jpegThumbnail,
                    contextInfo: { isForwarded: true, forwardingScore: 1 }
                }, { quoted: m });
                return true;
            }
        } catch (e) {
            console.error(`[tioanime] ${s.server} falló para ep ${epNum}:`, e.message);
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath);
        }
    }

    // ── Sin fuente disponible ──────────────────────────────────────────
    const allLinks = [...(downloadLinks || []), ...(servers || [])].map(s => `• ${s.server} (${s.lang || s.type})`).join('\n') || 'Ninguno';
    await conn.reply(m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`SIN LINKS DISPONIBLES\`\`\` ❌\n\n ⌲ No se pudo descargar el episodio ${epNum}.\n\n ⌲ *Servidores encontrados:*\n   ▸ ${allLinks}\n\n ⌲ *Link directo:*\n   ▸ ${episodeUrl}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    return false;
}

// ───────────────────────────────────────────────────────────────────────────────
// Parsear rango de episodios del input del usuario
// ───────────────────────────────────────────────────────────────────────────────
function parseEpisodeInput(text) {
    const trimmed = text.trim();
    const rangeMatch = trimmed.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (rangeMatch) {
        const from = parseInt(rangeMatch[1]);
        const to = parseInt(rangeMatch[2]);
        if (from > to) return { error: 'El rango es inválido: el inicio debe ser menor o igual al fin.' };
        if (to - from + 1 > MAX_BLOCK_SIZE) {
            return { error: `El bloque máximo es de ${MAX_BLOCK_SIZE} episodios a la vez. Pediste ${to - from + 1}.` };
        }
        return { from, to };
    }
    const singleMatch = trimmed.match(/^(\d+(?:\.\d+)?)$/);
    if (singleMatch) {
        const num = parseFloat(singleMatch[1]);
        return { from: num, to: num };
    }
    return { error: 'Formato no reconocido. Usa un número (ej: ```5```) o un rango (ej: ```100-105```).' };
}

// ───────────────────────────────────────────────────────────────────────────────
// Handler principal
// ───────────────────────────────────────────────────────────────────────────────
let handler = async (m, { command, usedPrefix, conn, text, args }) => {
    if (!text) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ \`\`\`USO INCORRECTO\`\`\` ⚠️\n\n` +
            ` ⌲ Ingresa el nombre de un anime o la URL de TioAnime.\n\n` +
            ` ⌲ *Ejemplos:*\n` +
            `   ▸ ${usedPrefix + command} One Piece\n` +
            `   ▸ ${usedPrefix + command} One Piece audio latino\n` +
            `   ▸ ${usedPrefix + command} https://tioanime.com/anime/one-piece\n\n` +
            `> ✧ También puedes añadir el número de episodio ✧\n` +
            `   ▸ ${usedPrefix + command} https://tioanime.com/anime/one-piece 1100\n` +
            `   ▸ ${usedPrefix + command} https://tioanime.com/anime/one-piece 1095-1100\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        );
    }

    try {
        const isUrl = text.includes('tioanime.com/');

        // ── MODO URL ───────────────────────────────────────────────────
        if (isUrl) {
            m.react('⌛');

            const parts = text.trim().split(/\s+/);
            let animeUrl = parts[0];
            const epArg = parts.slice(1).join(' ').trim();

            // Si es URL de episodio (/ver/slug-N), redirigir a la página del anime
            const verMatch = animeUrl.match(/\/ver\/(.+)-(?:(?:ova-?)?(\d+(?:\.\d+)?))$/);
            if (verMatch) {
                // Reconstruir slug quitando el número del episodio
                const fullSlug = verMatch[1];
                animeUrl = `https://tioanime.com/anime/${fullSlug}`;
            }

            if (!animeUrl.startsWith('http')) animeUrl = 'https://tioanime.com' + animeUrl;

            const info = await detail(animeUrl);
            if (info.error) {
                m.react('❌');
                return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR\`\`\` ❌\n\n ⌲ Error al obtener detalles:\n   ▸ ${info.error}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
            }

            const { title, description, cover, genres, status, type, slug, total, episodes } = info;

            // ── Descarga directa si el usuario indicó episodio(s) ─────
            if (epArg) {
                const parsed = parseEpisodeInput(epArg);
                if (parsed.error) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR\`\`\` ❌\n\n ⌲ ${parsed.error}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);

                const { from, to } = parsed;
                const count = to - from + 1;

                if (count === 1) {
                    await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🔍 \`\`\`BUSCANDO ENLACES\`\`\` 🔍\n\n ⌲ Buscando descarga para *${title}* - Ep ${from}...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
                } else {
                    await m.reply(
                        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📦 \`\`\`DESCARGA EN BLOQUE\`\`\` 📦\n\n ⌲ *Anime:* ${title}\n ⌲ *Episodios:* ${from} al ${to} (${count} episodios)\n\n> ✧ Se enviarán uno por uno ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
                    );
                }

                m.react('📥');
                let success = 0;
                let failed = [];

                for (let ep = from; ep <= to; ep++) {
                    try {
                        const ok = await downloadAndSendEpisode(conn, m, title, slug, ep, cover);
                        if (ok) success++;
                        else failed.push(ep);
                    } catch (err) {
                        console.error(`[tioanime] ep ${ep} error:`, err.message);
                        await conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR\`\`\` ❌\n\n ⌲ Error en Ep ${ep}:\n   ▸ ${err.message}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
                        failed.push(ep);
                    }
                }

                if (count > 1) {
                    await conn.reply(m.chat,
                        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ \`\`\`BLOQUE FINALIZADO\`\`\` ✅\n\n ⌲ ${success}/${count} episodios descargados.\n` +
                        (failed.length > 0 ? ` ⌲ *Fallaron:* Eps ${failed.join(', ')}\n` : '') +
                        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
                }

                m.react(success > 0 ? '✅' : '❌');
                return;
            }

            // ── Sin episodio: mostrar ficha ───────────────────────────
            const isLatino = slug.includes('audio-latino');
            const cap = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🎬 \`\`\`TIOANIME${isLatino ? ' - LATINO' : ''}\`\`\` 🎬\n\n` +
                ` ⌲ *Título:* ${title}\n` +
                ` ⌲ *Descripción:* ${description ? description.substring(0, 250) + '...' : 'Sin descripción'}\n` +
                ` ⌲ *Episodios:* ${total || 'Desconocido'}\n` +
                ` ⌲ *Géneros:* ${genres.join(', ') || 'Sin info'}\n` +
                ` ⌲ *Estado:* ${status || 'Desconocido'}\n` +
                ` ⌲ *Tipo:* ${type || 'N/A'}\n` +
                (isLatino ? ` ⌲ *Audio:* 🎙️ Latino\n` : '') +
                `\n` +
                `> ✧ *¿Cómo descargar?* ✧\n` +
                `> Responde citando este mensaje con:\n` +
                `> ▸ Un episodio: \`\`\`24\`\`\`\n` +
                `> ▸ Un bloque de hasta ${MAX_BLOCK_SIZE}: \`\`\`20-24\`\`\`\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

            let sent;

            // Intentar con botones interactivos para bloques de episodios
            const totalEps = parseInt(total);
            const useList = !isNaN(totalEps) && totalEps > 0 && totalEps <= 40;

            if (useList) {
                const rows = [];
                for (let i = 1; i <= totalEps; i += 5) {
                    const end = Math.min(i + 4, totalEps);
                    const rangeText = i === end ? `${i}` : `${i}-${end}`;
                    rows.push({
                        header: 'Descarga por Bloque',
                        title: `Capítulos ${rangeText}`,
                        description: `Descargar episodios del ${i} al ${end}`,
                        id: `${usedPrefix + command} https://tioanime.com/anime/${slug} ${rangeText}`
                    });
                }

                const content = {
                    title: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎬 \`\`\`TIOANIME${isLatino ? ' - LATINO' : ''}\`\`\` 🎬`,
                    subtitle: title,
                    text: ` ⌲ *Título:* ${title}\n` +
                          ` ⌲ *Episodios:* ${total}\n` +
                          ` ⌲ *Géneros:* ${genres.join(', ') || 'Sin info'}\n` +
                          ` ⌲ *Estado:* ${status || 'Desconocido'}\n` +
                          (isLatino ? ` ⌲ *Audio:* 🎙️ Latino\n` : '') +
                          `\nSelecciona un bloque de capítulos para descargar.`,
                    footer: 'TioAnime Downloader',
                    mentions: [m.sender],
                    buttons: [{
                        name: 'single_select',
                        params: {
                            title: 'Descargar Capítulos',
                            sections: [{ title: 'Bloques de 5 Episodios', rows }]
                        }
                    }]
                };

                if (cover) content.image = { url: cover };

                try {
                    sent = await conn.sendButtons(m.chat, content, m);
                } catch (e) {
                    // Fallback si sendButtons no funciona
                    if (cover) {
                        try {
                            const buf = await (await fetch(cover)).arrayBuffer();
                            sent = await conn.sendMessage(m.chat, { image: Buffer.from(buf), caption: cap }, { quoted: m });
                        } catch {
                            sent = await conn.sendMessage(m.chat, { text: cap }, { quoted: m });
                        }
                    } else {
                        sent = await conn.sendMessage(m.chat, { text: cap }, { quoted: m });
                    }
                }
            } else {
                if (cover) {
                    try {
                        const buf = await (await fetch(cover)).arrayBuffer();
                        sent = await conn.sendMessage(m.chat, { image: Buffer.from(buf), caption: cap }, { quoted: m });
                    } catch {
                        sent = await conn.sendMessage(m.chat, { text: cap }, { quoted: m });
                    }
                } else {
                    sent = await conn.sendMessage(m.chat, { text: cap }, { quoted: m });
                }
            }

            conn.tioanime = conn.tioanime || {};
            conn.tioanime[m.sender] = {
                title, slug, cover,
                key: sent.key,
                downloading: false,
                timeout: setTimeout(() => delete conn.tioanime[m.sender], 600_000)
            };

        // ── MODO BÚSQUEDA ─────────────────────────────────────────────
        } else {
            m.react('🔍');
            const results = await search(text);

            if (!results || results.length === 0) {
                m.react('❌');
                return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`SIN RESULTADOS\`\`\` ❌\n\n ⌲ No se encontraron resultados para: *${text}*\n\n> 💡 *Tip:* Para buscar en latino, añade "audio latino" al final\n> Ej: \`${usedPrefix + command} one piece audio latino\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
            }

            const rows = results.slice(0, 15).map((res, index) => {
                const isLat = res.title.toLowerCase().includes('latino') || res.link.includes('audio-latino');
                return {
                    header: `Resultado ${index + 1}`,
                    title: (isLat ? '🎙️ ' : '') + res.title.substring(0, 60),
                    description: `${res.type || 'N/A'}${isLat ? ' | Audio Latino' : ''}`,
                    id: `${usedPrefix + command} ${res.link}`
                };
            });

            const content = {
                title: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🌸 \`\`\`RESULTADOS - TIOANIME\`\`\` 🌸`,
                subtitle: 'Búsqueda en TioAnime',
                text: `Se encontraron ${results.length} resultados.\nSelecciona un anime para ver detalles y descargar.`,
                footer: 'Selecciona una opción',
                mentions: [m.sender],
                buttons: [{
                    name: 'single_select',
                    params: {
                        title: 'Animes Encontrados',
                        sections: [{ title: 'Resultados', rows }]
                    }
                }]
            };

            if (results[0]?.img) content.image = { url: results[0].img };

            try {
                await conn.sendButtons(m.chat, content, m);
            } catch (e) {
                console.error('[tioanime] sendButtons falló, usando fallback:', e);
                let cap = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🌸 \`\`\`RESULTADOS - TIOANIME\`\`\` 🌸\n\n`;
                results.slice(0, 15).forEach((res, index) => {
                    const isLat = res.title.toLowerCase().includes('latino') || res.link.includes('audio-latino');
                    cap += ` ⌲ *${index + 1}.* ${isLat ? '🎙️ ' : ''}${res.title}\n   ▸ *Tipo:* ${res.type || 'N/A'}${isLat ? ' | 🎙️ Latino' : ''}\n   ▸ *Link:* ${res.link}\n\n`;
                });
                cap += `> ✧ Envía la URL con \`${usedPrefix + command}\` ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

                if (results[0]?.img) {
                    try {
                        const buf = await (await fetch(results[0].img)).arrayBuffer();
                        await conn.sendMessage(m.chat, { image: Buffer.from(buf), caption: cap, mentions: [m.sender] }, { quoted: m });
                    } catch {
                        await conn.sendMessage(m.chat, { text: cap, mentions: [m.sender] }, { quoted: m });
                    }
                } else {
                    await conn.sendMessage(m.chat, { text: cap, mentions: [m.sender] }, { quoted: m });
                }
            }

            m.react('✅');
        }
    } catch (error) {
        console.error('[tioanime] handler error:', error);
        m.react('❌');
        conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR GENERAL\`\`\` ❌\n\n ⌲ ${error.message}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    }
};

// ───────────────────────────────────────────────────────────────────────────────
// handler.before: responde cuando el usuario cita la ficha del anime
// ───────────────────────────────────────────────────────────────────────────────
handler.before = async (m, { conn }) => {
    if (!m.isGroup) return;
    conn.tioanime = conn.tioanime || {};
    const session = conn.tioanime[m.sender];
    if (!session || !m.quoted || m.quoted.id !== session.key.id) return;
    if (session.downloading) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⏳ \`\`\`EN PROCESO\`\`\` ⏳\n\n ⌲ Ya estás descargando. Espera a que termine.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);

    const inputText = m.text.trim();
    if (inputText.includes('tioanime.com/')) return;

    const parsed = parseEpisodeInput(inputText);
    if (parsed.error) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR\`\`\` ❌\n\n ⌲ ${parsed.error}\n\n ⌲ *Ejemplos:*\n   ▸ \`1\` (episodio individual)\n   ▸ \`20-24\` (bloque de hasta ${MAX_BLOCK_SIZE} eps)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }

    const { from, to } = parsed;
    const count = to - from + 1;
    const { title, slug, cover } = session;

    if (count === 1) {
        await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🔍 \`\`\`BUSCANDO ENLACES\`\`\` 🔍\n\n ⌲ Buscando descarga para *${title}* - Ep ${from}...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    } else {
        await m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📦 \`\`\`DESCARGA EN BLOQUE\`\`\` 📦\n\n` +
            ` ⌲ *Anime:* ${title}\n` +
            ` ⌲ *Episodios:* ${from} al ${to} (${count} episodios)\n\n` +
            `> ✧ Se enviarán uno por uno ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        );
    }

    m.react('📥');
    session.downloading = true;

    let success = 0;
    let failed = [];

    for (let ep = from; ep <= to; ep++) {
        try {
            const ok = await downloadAndSendEpisode(conn, m, title, slug, ep, cover);
            if (ok) success++;
            else failed.push(ep);
        } catch (err) {
            console.error(`[tioanime] before ep ${ep} error:`, err.message);
            await conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR\`\`\` ❌\n\n ⌲ Error en Ep ${ep}:\n   ▸ ${err.message}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
            failed.push(ep);
        }
    }

    if (count > 1) {
        await conn.reply(m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ \`\`\`BLOQUE FINALIZADO\`\`\` ✅\n\n ⌲ ${success}/${count} episodios descargados.\n` +
            (failed.length > 0 ? ` ⌲ *Fallaron:* Eps ${failed.join(', ')}\n` : '') +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    }

    m.react(success > 0 ? '✅' : '❌');
    clearTimeout(session.timeout);
    delete conn.tioanime[m.sender];
};

handler.command = ['tioanime', 'tio', 'animelat'];
handler.group = true;
handler.tags = ['descargas'];
handler.help = ['tioanime <búsqueda o URL>', 'tioanime <URL> <ep o rango>', 'animelat <búsqueda>'];

export default handler;
