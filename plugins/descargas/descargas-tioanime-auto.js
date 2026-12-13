import { getLatestReleases, getEpisodeServers, scrapeMediafire, resolveYourUpload, resolveOkru } from '../../lib/tioanime.js';
import { getLatestReleases as getLatestReleasesJK, getMediafireLinks as getMediafireLinksJK, scrapeMediafire as scrapeMediafireJK } from '../../lib/jkanime.js';
import { File as MegaFile } from 'megajs';
import { existsSync, readFileSync, writeFileSync, unlinkSync } from 'fs';
import { randomBytes } from 'crypto';
import { tmpPathFor } from '../../lib/tmp.js';
import { createWriteStream } from 'fs';
import { pipeline } from 'stream/promises';

import { LIMITS, streamToDisk, cleanupFileSync, getFileSize, fmtSize } from '../../lib/download-utils.js';

const DB_FILE = './tioanime_emision_db.json';
const DEFAULT_GROUP = '120363421176895119@g.us';
const CHECK_INTERVAL = 15 * 60 * 1000; // 15 minutos

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';
const MAX_SIZE_MB = 2048;
const STREAM_THRESHOLD_MB = 50;

// Cuando Mega devuelve "Bandwidth limit reached", guardamos hasta cuándo esperar
let megaCooldownUntil = 0;

let db = {
    active: false,
    targetGroups: [DEFAULT_GROUP],
    sent: []
};

if (existsSync(DB_FILE)) {
    try {
        db = JSON.parse(readFileSync(DB_FILE, 'utf-8'));
        // Migrar formato viejo (targetGroup string → targetGroups array)
        if (db.targetGroup && !db.targetGroups) {
            db.targetGroups = [db.targetGroup];
            delete db.targetGroup;
            saveDB();
        }
        if (!db.targetGroups) db.targetGroups = [DEFAULT_GROUP];
    } catch (e) {
        console.error('[tioanime-auto] Error leyendo DB:', e);
    }
}

function saveDB() {
    writeFileSync(DB_FILE, JSON.stringify(db, null, 2));
}

let lastCheck = 0;
let isChecking = false;

// ───────────────────────────────────────────────────────────────────────────────
// Helper para obtener portada (usa la de TioAnime directamente)
// ───────────────────────────────────────────────────────────────────────────────
async function getHighResCover(title, fallbackCover) {
    return fallbackCover;
}

// ───────────────────────────────────────────────────────────────────────────────
// Helper para enviar Portada + Texto, seguido del Video
// ───────────────────────────────────────────────────────────────────────────────
async function sendMedia(conn, targetJid, captionText, coverUrl, docPayload = null) {
    if (coverUrl) {
        await conn.sendMessage(targetJid, { image: { url: coverUrl }, caption: captionText });
    } else {
        await conn.sendMessage(targetJid, { text: captionText });
    }
    if (docPayload) {
        await conn.sendMessage(targetJid, docPayload);
    }
}

// ───────────────────────────────────────────────────────────────────────────────
// Descarga UN episodio y lo envía al grupo (adaptado para correr en background sin mensaje m)
// ───────────────────────────────────────────────────────────────────────────────
async function downloadAndSendEpisode(conn, targetJid, title, slug, epNum, coverUrl = null) {
    const episodeUrl = `https://tioanime.com/ver/${slug}-${epNum}`;
    const { mediafireLinks, megaLinks, servers, downloadLinks } = await getEpisodeServers(episodeUrl);

    let jpegThumbnail = undefined;
    if (coverUrl) {
        try {
            const buf = await (await fetch(coverUrl)).arrayBuffer();
            const sharp = (await import('sharp')).default;
            const resized = await sharp(Buffer.from(buf)).resize(320).jpeg({ quality: 80 }).toBuffer();
            jpegThumbnail = resized.toString('base64');
        } catch (e) {}
    }

    // ── Intentar Mediafire primero ─────────────────────────────────────────────
    if (mediafireLinks && mediafireLinks.length > 0) {
        let tmpPath;
        try {
            const mfLink = mediafireLinks[0].url;
            const { dl, sizeMB, cookies } = await scrapeMediafire(mfLink);

            if (sizeMB > MAX_SIZE_MB) {
                await sendMedia(conn, targetJid, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n ⌲ *Anime:* ${title}\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${sizeMB.toFixed(0)} MB\n\n> ✧ Descarga manual: ${dl} ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, coverUrl);
                return false;
            }

            tmpPath = await streamToDisk(dl, {
                headers: { 'User-Agent': UA, 'Referer': 'https://www.mediafire.com/', 'Cookie': cookies },
                maxBytes: MAX_SIZE_MB * 1024 * 1024,
                ext: '.mp4'
            });

            const realBytes = await getFileSize(tmpPath);
            const realMB = realBytes / (1024 * 1024);
            const realFilesize = realMB >= 1024 ? `${(realMB / 1024).toFixed(2)} GB` : `${Math.round(realMB)} MB`;
            const safeTitle = title.replace(/[/\\:*?"<>|]/g, '').substring(0, 50);
            const lang = mediafireLinks[0].lang || 'SUB';

            const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🆕 \`\`\`NUEVO EPISODIO\`\`\` 🆕\n\n 🎬 *${title.toUpperCase()}*\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Audio:* ${lang}\n ⌲ *Fuente:* TioAnime (Mediafire)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
            
            await sendMedia(conn, targetJid, caption, coverUrl, {
                document: { url: tmpPath },
                mimetype: 'video/mp4',
                fileName: `${safeTitle} - Ep ${epNum}.mp4`,
                jpegThumbnail
            });
            return true;
        } catch (err) {
            console.error(`[tioanime-auto] Mediafire falló para ep ${epNum}:`, err.message);
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath);
        }
    }

    // ── Fallback: Mega ────────────────────────────────────────────────
    if (megaLinks && megaLinks.length > 0) {
        // Verificar si estamos en período de cooldown por bandwidth limit
        if (Date.now() < megaCooldownUntil) {
            const minLeft = Math.ceil((megaCooldownUntil - Date.now()) / 60000);
            console.log(`[tioanime-auto] Mega en cooldown (${minLeft} min restantes). Saltando ep ${epNum}.`);
        } else {
            try {
                console.log(`[tioanime-auto] Iniciando descarga desde Mega para ep ${epNum}...`);
                const megaUrl = megaLinks[0].url;
                const megaFile = MegaFile.fromURL(megaUrl);
                await megaFile.loadAttributes();

                const sizeMB = (megaFile.size || 0) / (1024 * 1024);
                const realFilesize = sizeMB >= 1024 ? `${(sizeMB / 1024).toFixed(2)} GB` : `${Math.round(sizeMB)} MB`;
                console.log(`[tioanime-auto] Archivo Mega cargado. Peso: ${realFilesize}`);

                if (sizeMB > MAX_SIZE_MB) {
                    console.log(`[tioanime-auto] Archivo excede el límite (${realFilesize} > ${MAX_SIZE_MB}MB).`);
                    await sendMedia(conn, targetJid, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n ⌲ *Anime:* ${title}\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n\n ⌲ *Descarga manual:*\n   ▸ ${megaUrl}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, coverUrl);
                    return false;
                }

                const safeTitle = title.replace(/[/\\:*?"<>|]/g, '').substring(0, 50);
                const sendFilename = `${safeTitle} - Ep ${epNum}.mp4`;
                const lang = megaLinks[0].lang || 'SUB';
                const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🆕 \`\`\`NUEVO EPISODIO\`\`\` 🆕\n\n 🎬 *${title.toUpperCase()}*\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Audio:* ${lang}\n ⌲ *Fuente:* TioAnime (Mega)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

                const DOWNLOAD_OPTS = { maxConnections: 10, initialChunkSize: 1024 * 1024, maxChunkSize: 16 * 1024 * 1024 };

                if (sizeMB > STREAM_THRESHOLD_MB) {
                    const tmpPath = tmpPathFor(sizeMB, randomBytes(8).toString('hex') + '_tioanime.mp4');
                    try {
                        console.log(`[tioanime-auto] Descargando a archivo temporal: ${tmpPath}`);
                        const stream = megaFile.download(DOWNLOAD_OPTS);
                        await pipeline(stream, createWriteStream(tmpPath));
                        console.log(`[tioanime-auto] Subiendo archivo a WhatsApp desde temporal...`);
                        await sendMedia(conn, targetJid, caption, coverUrl, {
                            document: { url: tmpPath },
                            mimetype: 'video/mp4',
                            fileName: sendFilename,
                            jpegThumbnail
                        });
                    } finally {
                        try { if (existsSync(tmpPath)) unlinkSync(tmpPath); } catch (_) {}
                    }
                } else {
                    console.log(`[tioanime-auto] Descargando buffer en memoria (${realFilesize})...`);
                    const fileBuffer = await megaFile.downloadBuffer(DOWNLOAD_OPTS);
                    if (!fileBuffer || fileBuffer.length < 100) throw new Error('Archivo vacío');
                    console.log(`[tioanime-auto] Buffer descargado. Subiendo a WhatsApp...`);
                    await sendMedia(conn, targetJid, caption, coverUrl, {
                        document: fileBuffer,
                        mimetype: 'video/mp4',
                        fileName: sendFilename,
                        jpegThumbnail
                    });
                }
                console.log(`[tioanime-auto] ✅ Episodio ${epNum} enviado exitosamente.`);
                return true;
            } catch (err) {
                const msg = err.message || '';
                // Detectar "Bandwidth limit reached: XXXX seconds until it resets"
                const bwMatch = msg.match(/Bandwidth limit.*?(\d+)\s*seconds/i);
                if (bwMatch) {
                    const cooldownSec = parseInt(bwMatch[1]) + 60; // +1 min de margen
                    megaCooldownUntil = Date.now() + cooldownSec * 1000;
                    const minLeft = Math.ceil(cooldownSec / 60);
                    console.error(`[tioanime-auto] ⚠️ Mega BLOQUEADO por bandwidth. Cooldown activado: ${minLeft} min. No se intentará Mega hasta que se resetee.`);
                } else {
                    console.error(`[tioanime-auto] Mega falló para ep ${epNum}:`, msg);
                }
            }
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
                const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🆕 \`\`\`NUEVO EPISODIO\`\`\` 🆕\n\n 🎬 *${title.toUpperCase()}*\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Fuente:* TioAnime (${s.server})\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

                await sendMedia(conn, targetJid, caption, coverUrl, {
                    document: { url: tmpPath },
                    mimetype: 'video/mp4',
                    fileName: `${safeTitle} - Ep ${epNum}.mp4`,
                    jpegThumbnail
                });
                return true;
            }
        } catch (e) {
            console.error(`[tioanime-auto] ${s.server} falló para ep ${epNum}:`, e.message);
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath);
        }
    }

    console.log(`[tioanime-auto] Falló la descarga de ${title} ep ${epNum}. Sin fuentes.`);
    return false;
}

// ───────────────────────────────────────────────────────────────────────────────
// Descarga UN episodio desde JKAnime y lo envía al grupo
// ───────────────────────────────────────────────────────────────────────────────
async function downloadAndSendEpisodeJK(conn, targetJid, title, slug, epNum, coverUrl = null) {
    const episodeUrl = `https://jkanime.net/${slug}/${epNum}/`;
    const servers = await getMediafireLinksJK(episodeUrl);
    if (!servers || servers.error) {
        console.log(`[jkanime-auto] Error obteniendo servers para ${slug} ep ${epNum}: ${servers?.error || 'sin respuesta'}`);
        return false;
    }

    const { mediafireLinks, megaLinks } = servers;

    let jpegThumbnail = undefined;
    if (coverUrl) {
        try {
            const buf = await (await fetch(coverUrl)).arrayBuffer();
            const sharp = (await import('sharp')).default;
            const resized = await sharp(Buffer.from(buf)).resize(320).jpeg({ quality: 80 }).toBuffer();
            jpegThumbnail = resized.toString('base64');
        } catch (e) {}
    }

    // ── Intentar Mediafire primero ─────────────────────────────────────
    if (mediafireLinks && mediafireLinks.length > 0) {
        let tmpPath;
        try {
            const mfLink = mediafireLinks[0].url;
            const { dl, sizeMB, cookies } = await scrapeMediafireJK(mfLink);

            if (sizeMB > MAX_SIZE_MB) {
                await sendMedia(conn, targetJid, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n ⌲ *Anime:* ${title}\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${sizeMB.toFixed(0)} MB\n\n> ✧ Descarga manual: ${dl} ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, coverUrl);
                return false;
            }

            tmpPath = await streamToDisk(dl, {
                headers: { 'User-Agent': UA, 'Referer': 'https://www.mediafire.com/', 'Cookie': cookies },
                maxBytes: MAX_SIZE_MB * 1024 * 1024,
                ext: '.mp4'
            });

            const realBytes = await getFileSize(tmpPath);
            const realMB = realBytes / (1024 * 1024);
            const realFilesize = realMB >= 1024 ? `${(realMB / 1024).toFixed(2)} GB` : `${Math.round(realMB)} MB`;
            const safeTitle = title.replace(/[/\\:*?"<>|]/g, '').substring(0, 50);

            const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🆕 \`\`\`NUEVO EPISODIO\`\`\` 🆕\n\n 🎬 *${title.toUpperCase()}*\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Audio:* SUB\n ⌲ *Fuente:* JKAnime (Mediafire)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
            
            await sendMedia(conn, targetJid, caption, coverUrl, {
                document: { url: tmpPath },
                mimetype: 'video/mp4',
                fileName: `${safeTitle} - Ep ${epNum}.mp4`,
                jpegThumbnail
            });
            return true;
        } catch (err) {
            console.error(`[jkanime-auto] Mediafire falló para ep ${epNum}:`, err.message);
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath);
        }
    }

    // ── Fallback: Mega ────────────────────────────────────────────────
    if (megaLinks && megaLinks.length > 0) {
        if (Date.now() < megaCooldownUntil) {
            console.log(`[jkanime-auto] Mega en cooldown. Saltando ep ${epNum}.`);
        } else {
            try {
                const megaUrl = megaLinks[0].url;
                const megaFile = MegaFile.fromURL(megaUrl);
                await megaFile.loadAttributes();

                const sizeMB = (megaFile.size || 0) / (1024 * 1024);
                const realFilesize = sizeMB >= 1024 ? `${(sizeMB / 1024).toFixed(2)} GB` : `${Math.round(sizeMB)} MB`;

                if (sizeMB > MAX_SIZE_MB) {
                    await sendMedia(conn, targetJid, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n ⌲ *Anime:* ${title}\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n\n ⌲ *Descarga manual:*\n   ▸ ${megaUrl}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, coverUrl);
                    return false;
                }

                const safeTitle = title.replace(/[/\\:*?"<>|]/g, '').substring(0, 50);
                const sendFilename = `${safeTitle} - Ep ${epNum}.mp4`;
                const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🆕 \`\`\`NUEVO EPISODIO\`\`\` 🆕\n\n 🎬 *${title.toUpperCase()}*\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${realFilesize}\n ⌲ *Audio:* SUB\n ⌲ *Fuente:* JKAnime (Mega)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

                const DOWNLOAD_OPTS = { maxConnections: 10, initialChunkSize: 1024 * 1024, maxChunkSize: 16 * 1024 * 1024 };

                if (sizeMB > STREAM_THRESHOLD_MB) {
                    const tmpPath = tmpPathFor(sizeMB, randomBytes(8).toString('hex') + '_jkanime.mp4');
                    try {
                        const stream = megaFile.download(DOWNLOAD_OPTS);
                        await pipeline(stream, createWriteStream(tmpPath));
                        await sendMedia(conn, targetJid, caption, coverUrl, {
                            document: { url: tmpPath },
                            mimetype: 'video/mp4',
                            fileName: sendFilename,
                            jpegThumbnail
                        });
                    } finally {
                        try { if (existsSync(tmpPath)) unlinkSync(tmpPath); } catch (_) {}
                    }
                } else {
                    const fileBuffer = await megaFile.downloadBuffer(DOWNLOAD_OPTS);
                    if (!fileBuffer || fileBuffer.length < 100) throw new Error('Archivo vacío');
                    await sendMedia(conn, targetJid, caption, coverUrl, {
                        document: fileBuffer,
                        mimetype: 'video/mp4',
                        fileName: sendFilename,
                        jpegThumbnail
                    });
                }
                return true;
            } catch (err) {
                const msg = err.message || '';
                const bwMatch = msg.match(/Bandwidth limit.*?(\d+)\s*seconds/i);
                if (bwMatch) {
                    const cooldownSec = parseInt(bwMatch[1]) + 60;
                    megaCooldownUntil = Date.now() + cooldownSec * 1000;
                }
                console.error(`[jkanime-auto] Mega falló para ep ${epNum}:`, msg);
            }
        }
    }

    console.log(`[jkanime-auto] Falló la descarga de ${title} ep ${epNum}. Sin fuentes.`);
    return false;
}

// ───────────────────────────────────────────────────────────────────────────────
// Comandos para activar/desactivar el auto-envío (multi-grupo)
// ───────────────────────────────────────────────────────────────────────────────
let handler = async (m, { conn, args, usedPrefix, command, isOwner }) => {
    if (!isOwner) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ACCESO DENEGADO\`\`\` ❌\n\n ⌲ Solo el owner puede modificar esto.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);

    const action = args[0]?.toLowerCase();
    // Detectar si se ejecuta dentro de un grupo
    const currentChat = m.chat || '';
    const isGroup = currentChat.endsWith('@g.us');
    
    if (action === 'on') {
        db.active = true;
        // Si se da un JID explícito, usarlo; si no, usar el grupo actual
        const groupToAdd = args[1] || (isGroup ? currentChat : null);
        if (groupToAdd && !db.targetGroups.includes(groupToAdd)) {
            db.targetGroups.push(groupToAdd);
        }
        saveDB();
        const groupList = db.targetGroups.map((g, i) => `   ${i + 1}. ${g}`).join('\n');
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ \`\`\`AUTO-TIOANIME ACTIVADO\`\`\` ✅\n\n ⌲ Buscando episodios cada 15 min.\n ⌲ Grupos destino (${db.targetGroups.length}):\n${groupList}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }

    if (action === 'add') {
        const groupToAdd = args[1] || (isGroup ? currentChat : null);
        if (!groupToAdd) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ Usa este comando dentro de un grupo o especifica el JID:\n   ▸ ${usedPrefix + command} add 123456@g.us\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        if (db.targetGroups.includes(groupToAdd)) {
            return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ Ese grupo ya está en la lista.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        }
        db.targetGroups.push(groupToAdd);
        saveDB();
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ \`\`\`GRUPO AGREGADO\`\`\` ✅\n\n ⌲ Grupo: ${groupToAdd}\n ⌲ Total grupos: ${db.targetGroups.length}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }

    if (action === 'del' || action === 'remove' || action === 'quitar') {
        const groupToDel = args[1] || (isGroup ? currentChat : null);
        if (!groupToDel) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ Usa este comando dentro del grupo a quitar o especifica el JID:\n   ▸ ${usedPrefix + command} del 123456@g.us\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        const idx = db.targetGroups.indexOf(groupToDel);
        if (idx === -1) {
            return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ Ese grupo no está en la lista.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        }
        db.targetGroups.splice(idx, 1);
        saveDB();
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🗑️ \`\`\`GRUPO ELIMINADO\`\`\` 🗑️\n\n ⌲ Grupo: ${groupToDel}\n ⌲ Grupos restantes: ${db.targetGroups.length}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }
    
    if (action === 'off') {
        db.active = false;
        saveDB();
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`AUTO-TIOANIME DESACTIVADO\`\`\` ❌\n\n ⌲ Los grupos siguen guardados. Usa *on* para reactivar.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }

    if (action === 'list' || action === 'status') {
        const groupList = db.targetGroups.length > 0
            ? db.targetGroups.map((g, i) => `   ${i + 1}. ${g}`).join('\n')
            : '   (ninguno)';
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚙️ \`\`\`ESTADO AUTO-TIOANIME\`\`\` ⚙️\n\n ⌲ *Estado:* ${db.active ? '✅ ON' : '❌ OFF'}\n ⌲ *Grupos (${db.targetGroups.length}):*\n${groupList}\n ⌲ *Enviados guardados:* ${db.sent.length}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }

    if (action === 'test' && args[1]) {
        m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🧪 \`\`\`PRUEBA MANUAL INICIADA\`\`\` 🧪\n\n ⌲ Forzando descarga de:\n   ▸ ${args[1]}\n ⌲ Se enviará a ${db.targetGroups.length} grupo(s).\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        
        // Parsear slug y ep del texto (ej: tensei-shitara-slime-datta-ken-4th-season-21)
        const verMatch = args[1].match(/^(.+)-(?:(?:ova-?)?(\d+(?:\.\d+)?))$/);
        if (!verMatch) return m.reply('❌ Formato inválido. Usa el slug-ep exacto (ej: dandadan-1)');
        
        const slug = verMatch[1];
        const ep = verMatch[2];
        
        // Obtener la portada real para que el thumbnail funcione en la prueba
        let coverUrl = null;
        let realTitle = `Prueba: ${slug}`;
        try {
            const { detail } = await import('../../lib/tioanime.js');
            const info = await detail(`https://tioanime.com/anime/${slug}`);
            if (info) {
                realTitle = info.title || realTitle;
                coverUrl = info.cover;
            }
        } catch (e) {}

        const hdCover = await getHighResCover(realTitle, coverUrl);

        let anySuccess = false;
        for (const gid of db.targetGroups) {
            try {
                const ok = await downloadAndSendEpisode(conn, gid, realTitle, slug, ep, hdCover);
                if (ok) anySuccess = true;
            } catch (e) {
                console.error(`[tioanime-auto] Error enviando test a ${gid}:`, e.message);
            }
        }
        if (anySuccess) {
            return m.reply('✅ Prueba completada exitosamente.');
        } else {
            return m.reply('❌ La prueba falló. Revisa la consola del bot para leer el error exacto.');
        }
    }

    return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`USO INCORRECTO\`\`\` ⚠️\n\n ⌲ Úsalo así:\n   ▸ ${usedPrefix + command} on — Activa y agrega este grupo\n   ▸ ${usedPrefix + command} off — Desactiva el auto-envío\n   ▸ ${usedPrefix + command} add — Agrega este grupo a la lista\n   ▸ ${usedPrefix + command} del — Quita este grupo de la lista\n   ▸ ${usedPrefix + command} list — Ver grupos activos\n   ▸ ${usedPrefix + command} test [slug-ep] — Prueba manual\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
};

// ───────────────────────────────────────────────────────────────────────────────
// Loop de verificación en background
// TioAnime = lista maestra de episodios nuevos
// JKAnime = fuente alternativa de descarga si TioAnime falla
// ───────────────────────────────────────────────────────────────────────────────
handler.before = async (m, { conn: _conn }) => {
    if (!m.isGroup) return;
    if (!db.active || !db.targetGroups || db.targetGroups.length === 0) return;

    const now = Date.now();
    if (now - lastCheck < CHECK_INTERVAL) return;
    lastCheck = now;

    if (isChecking) return;
    isChecking = true;

    const mainConn = global.conn;

    // Ejecutar en segundo plano para no bloquear el proceso de mensajes
    (async () => {
        try {
            // Solo TioAnime decide qué episodios son nuevos
            const latest = await getLatestReleases();
            if (!latest || latest.length === 0) return;

            // Si es la PRIMERA VEZ que se ejecuta (db vacía), marcamos los actuales como enviados
            if (db.sent.length === 0) {
                console.log('[auto] Primera ejecución detectada. Inicializando base de datos sin descargar...');
                for (const ep of latest) {
                    db.sent.push(`${ep.slug}-${ep.ep}`);
                }
                saveDB();
                return;
            }

            // Invertir para procesar los más antiguos primero
            latest.reverse();

            for (const ep of latest) {
                const uid = `${ep.slug}-${ep.ep}`;
                if (db.sent.includes(uid)) continue; // Ya enviado

                console.log(`[auto] Procesando nuevo episodio: ${uid}`);
                
                const hdCover = await getHighResCover(ep.title, ep.cover);

                // Enviar a TODOS los grupos registrados
                let anySuccess = false;
                for (const gid of db.targetGroups) {
                    let ok = false;
                    try {
                        // Intentar TioAnime primero
                        ok = await downloadAndSendEpisode(mainConn, gid, ep.title, ep.slug, ep.ep, hdCover);
                        // Si TioAnime falla, intentar JKAnime como fuente alternativa
                        if (!ok) {
                            console.log(`[auto] TioAnime falló para ${uid}, intentando JKAnime...`);
                            ok = await downloadAndSendEpisodeJK(mainConn, gid, ep.title, ep.slug, ep.ep, hdCover);
                        }
                        if (ok) anySuccess = true;
                    } catch (e) {
                        console.error(`[auto] Error enviando a grupo ${gid}:`, e.message);
                    }
                    // Pausa entre grupos para no saturar
                    await new Promise(resolve => setTimeout(resolve, 2000));
                }
                
                if (anySuccess) {
                    db.sent.push(uid);
                    
                    if (db.sent.length > 200) {
                        db.sent = db.sent.slice(db.sent.length - 200);
                    }
                    saveDB();
                    
                    // Pausa entre episodios
                    await new Promise(resolve => setTimeout(resolve, 5000));
                } else {
                    console.log(`[auto] Falló la descarga de ambas fuentes para ${uid}. Se reintentará en 15 min.`);
                }
            }
        } catch (e) {
            console.error('[auto] Error en loop:', e);
        } finally {
            isChecking = false;
        }
    })();
};

handler.command = ['tioglobal', 'autotio'];
handler.group = true;
handler.tags = ['owner'];
handler.help = ['tioglobal on', 'tioglobal off', 'tioglobal add', 'tioglobal del', 'tioglobal list'];

export default handler;
