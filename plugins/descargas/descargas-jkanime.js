// Plugin de JKAnime con HTTP/2 + espejo automático (.net/.org) y descarga vía Mediafire / Mega / Mirrors directos
// Incluye respaldo multi-fuente automático vía TioAnime y AnimeAV1 cuando JKAnime bloquea o no encuentra resultados
// Soporta: búsqueda (botones + selección por número), ficha de anime, descarga individual y por bloques
// Comandos: .jkanime, .jkdl, .jk, .anime
import {
    searchWithStatus as jkSearchWithStatus,
    detail as jkDetail,
    findEpisode as jkFindEpisode,
    getMediafireLinks as jkGetEpisodeLinks,
    scrapeMediafire as jkScrapeMediafire,
    resolveMirror,
} from '../../lib/jkanime.js';
import {
    search as tioSearch,
    detail as tioDetail,
    getEpisodeServers as tioGetEpisodeServers,
    scrapeMediafire as tioScrapeMediafire,
} from '../../lib/tioanime.js';
import {
    search as av1Search,
    detail as av1Detail,
    getEpisodeServers as av1GetEpisodeServers,
} from '../../lib/anime.js';
import { rankBestAnimeMatch } from '../../lib/anime-query.js';
import { File as MegaFile } from 'megajs';
import { createWriteStream, existsSync, unlinkSync } from 'fs';
import { pipeline } from 'stream/promises';
import { randomBytes } from 'crypto';
import { tmpPathFor } from '../../lib/tmp.js';
import { streamToDisk, cleanupFileSync, getFileSize } from '../../lib/download-utils.js';

const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';
const MAX_SIZE_MB = 2048;
const MAX_BLOCK_SIZE = 10;
const STREAM_THRESHOLD_MB = 50;
const MIN_VALID_VIDEO_BYTES = 50 * 1024;
const SESSION_TTL_MS = 600_000;

const SOURCE_META = {
    jkanime: { label: 'JKAnime', subtitle: 'Búsqueda en JKAnime', badge: '', footer: 'JKAnime Downloader', referer: 'https://jkanime.net/' },
    tioanime: { label: 'TioAnime', subtitle: 'Búsqueda (Respaldo TioAnime)', badge: '\n ⌲ *Fuente:* TioAnime (respaldo 403)', footer: 'JKAnime (Respaldo TioAnime)', referer: 'https://tioanime.com/' },
    animeav1: { label: 'AnimeAV1', subtitle: 'Búsqueda (Respaldo AnimeAV1)', badge: '\n ⌲ *Fuente:* AnimeAV1 (respaldo 403)', footer: 'JKAnime (Respaldo AnimeAV1)', referer: 'https://animeav1.com/' },
};

const SOURCE_URL_REGEX = /(?:jkanime\.(?:net|org)|tioanime\.com|animeav1\.com\/media)\//i;

const DOWNLOAD_OPTS = {
    maxConnections: 10,
    initialChunkSize: 1024 * 1024,
    chunkSizeIncrement: 1024 * 1024,
    maxChunkSize: 16 * 1024 * 1024,
};

function fmtMB(bytes) {
    const mb = bytes / (1024 * 1024);
    return mb >= 1024 ? `${(mb / 1024).toFixed(2)} GB` : `${Math.round(mb)} MB`;
}

function getSessionKey(m) {
    return `${m.chat}:${m.sender}`;
}

function saveSession(conn, key, data) {
    conn.jkanime = conn.jkanime || {};
    const prev = conn.jkanime[key];
    if (prev?.timeout) clearTimeout(prev.timeout);
    const timeout = setTimeout(() => {
        if (conn.jkanime?.[key] && !conn.jkanime[key].downloading) {
            delete conn.jkanime[key];
        }
    }, SESSION_TTL_MS);
    timeout.unref?.();
    conn.jkanime[key] = {
        ...data,
        timeout,
    };
}

function clearSession(conn, key) {
    const cur = conn.jkanime?.[key];
    if (cur?.timeout) clearTimeout(cur.timeout);
    if (conn.jkanime) delete conn.jkanime[key];
}

/**
 * Descarga segura de portada con User-Agent y Referer apropiados.
 */
async function fetchCoverBuffer(url, referer = 'https://jkanime.net/') {
    if (!url) return null;
    try {
        const res = await fetch(url, {
            headers: {
                'User-Agent': UA,
                'Referer': referer,
                'Accept': 'image/avif,image/webp,image/*,*/*;q=0.8',
            },
            redirect: 'follow',
            signal: AbortSignal.timeout(7000),
        });
        if (!res.ok) return null;
        const buf = Buffer.from(await res.arrayBuffer());
        return buf.length > 200 ? buf : null;
    } catch {
        return null;
    }
}

/**
 * Genera thumbnail JPEG <= 64 KB para documentos enviados por WhatsApp.
 */
async function buildJpegThumbnail(coverUrl, referer = 'https://jkanime.net/') {
    try {
        const raw = await fetchCoverBuffer(coverUrl, referer);
        if (!raw) return undefined;
        const sharp = (await import('sharp')).default;
        const resized = await sharp(raw).resize(320).jpeg({ quality: 80 }).toBuffer();
        return resized.toString('base64');
    } catch (e) {
        console.error('[jkanime] Error redimensionando thumbnail:', e.message || e);
        return undefined;
    }
}

/**
 * Normaliza un slug o título a consulta legible y busca equivalencia en una fuente de respaldo.
 */
async function findMatchInSource(searchFn, slugOrQuery, titleFallback = '') {
    const rawSlug = String(slugOrQuery || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const slugWords = rawSlug.replace(/[-_]+/g, ' ').trim();
    const candidates = [String(titleFallback || '').trim(), slugWords].filter(Boolean);

    for (const q of candidates) {
        const results = await searchFn(q).catch(() => []);
        if (results && results.length > 0) {
            return rankBestAnimeMatch(results, rawSlug || q);
        }
    }
    return null;
}

function formatSourceLabel(sourceTag, mirrorName) {
    return sourceTag && sourceTag !== 'JKAnime' ? `${sourceTag} (${mirrorName})` : mirrorName;
}

/**
 * Intenta enviar un MP4 descargado en disco como documento WhatsApp tras validar su tamaño mínimo.
 */
async function sendDownloadedVideoDoc(conn, m, { tmpPath, sendFilename, title, epNum, sizeText, sourceLabel, jpegThumbnail }) {
    const realBytes = getFileSize(tmpPath);
    if (realBytes < MIN_VALID_VIDEO_BYTES) {
        throw new Error(`Archivo descargado inválido o corrupto (${realBytes} bytes)`);
    }

    await conn.sendMessage(m.chat, {
        document: { url: tmpPath },
        mimetype: 'video/mp4',
        fileName: sendFilename,
        caption:
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🎬 \`\`\`${title.toUpperCase()}\`\`\` 🎬\n\n` +
            ` ⌲ *Episodio:* ${epNum}\n` +
            ` ⌲ *Peso:* ${sizeText || fmtMB(realBytes)}\n` +
            ` ⌲ *Fuente:* ${sourceLabel}\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        jpegThumbnail,
        contextInfo: { isForwarded: true, forwardingScore: 1 },
    }, { quoted: m });
}

/**
 * Intenta descargar un episodio desde un enlace Mediafire.
 */
async function tryMediafireMirror(conn, m, { mfUrl, sourceTag, title, epNum, safeTitle, jpegThumbnail }) {
    let tmpPath;
    try {
        const scraper = sourceTag === 'TioAnime' ? tioScrapeMediafire : jkScrapeMediafire;
        const { dl, filename, filesize, sizeMB, cookies } = await scraper(mfUrl);

        if (sizeMB > MAX_SIZE_MB) {
            return { oversize: true, filesize, dl, source: 'Mediafire' };
        }

        tmpPath = await streamToDisk(dl, {
            headers: {
                'User-Agent': UA,
                'Referer': 'https://www.mediafire.com/',
                ...(cookies ? { 'Cookie': cookies } : {}),
            },
            maxBytes: MAX_SIZE_MB * 1024 * 1024,
            estimatedMB: sizeMB > 0 ? sizeMB : 250,
            ext: '.mp4',
        });

        const realBytes = getFileSize(tmpPath);
        const sendFilename = filename || `${safeTitle} - Ep ${epNum}.mp4`;
        const label = formatSourceLabel(sourceTag, 'Mediafire');
        await sendDownloadedVideoDoc(conn, m, {
            tmpPath,
            sendFilename,
            title,
            epNum,
            sizeText: fmtMB(realBytes),
            sourceLabel: label,
            jpegThumbnail,
        });
        return { ok: true };
    } finally {
        if (tmpPath) cleanupFileSync(tmpPath);
    }
}

/**
 * Intenta descargar un episodio desde un enlace Mega (con try/catch y limpieza segura).
 */
async function tryMegaMirror(conn, m, { megaUrl, sourceTag, title, epNum, safeTitle, jpegThumbnail }) {
    let normalized = megaUrl;
    if (normalized.includes('mega.nz/embed/')) {
        normalized = normalized.replace('mega.nz/embed/', 'mega.nz/file/');
    }

    const megaFile = MegaFile.fromURL(normalized);
    await megaFile.loadAttributes();

    const fileSize = megaFile.size || 0;
    const sizeMB = fileSize / (1024 * 1024);
    const sizeText = fmtMB(fileSize);

    if (sizeMB > MAX_SIZE_MB) {
        return { oversize: true, filesize: sizeText, dl: normalized, source: 'Mega' };
    }

    const sendFilename = `${safeTitle} - Ep ${epNum}.mp4`;
    const label = formatSourceLabel(sourceTag, 'Mega');
    const tmpName = randomBytes(8).toString('hex') + '_jkanime.mp4';
    const tmpPath = tmpPathFor(sizeMB, tmpName);

    try {
        if (sizeMB > STREAM_THRESHOLD_MB) {
            const stream = megaFile.download(DOWNLOAD_OPTS);
            await pipeline(stream, createWriteStream(tmpPath));
            await sendDownloadedVideoDoc(conn, m, {
                tmpPath,
                sendFilename,
                title,
                epNum,
                sizeText,
                sourceLabel: label,
                jpegThumbnail,
            });
        } else {
            const fileBuffer = await megaFile.downloadBuffer(DOWNLOAD_OPTS);
            if (!fileBuffer || fileBuffer.length < MIN_VALID_VIDEO_BYTES) {
                throw new Error('Archivo Mega vacío o demasiado pequeño');
            }
            await conn.sendFile(
                m.chat,
                fileBuffer,
                sendFilename,
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎬 \`\`\`${title.toUpperCase()}\`\`\` 🎬\n\n ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${sizeText}\n ⌲ *Fuente:* ${label}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                m,
                false,
                {
                    mimetype: 'video/mp4',
                    asDocument: true,
                    jpegThumbnail,
                    contextInfo: { isForwarded: true, forwardingScore: 1 },
                }
            );
        }
        return { ok: true };
    } finally {
        try { if (existsSync(tmpPath)) unlinkSync(tmpPath); } catch {}
    }
}

/**
 * Intenta descargar un episodio desde espejos embed soportados (Mp4upload, Streamtape, Mixdrop, YourUpload, Okru).
 */
async function tryStreamMirrors(conn, m, { servers, sourceTag, title, epNum, safeTitle, jpegThumbnail }) {
    const priorityOrder = ['mp4upload', 'streamtape', 'mixdrop', 'yourupload', 'okru', 'ok.ru'];
    const ordered = [...(servers || [])].sort((a, b) => {
        const ka = priorityOrder.findIndex(p => String(a.serverKey || a.server || '').toLowerCase().includes(p));
        const kb = priorityOrder.findIndex(p => String(b.serverKey || b.server || '').toLowerCase().includes(p));
        return (ka === -1 ? 99 : ka) - (kb === -1 ? 99 : kb);
    });

    for (const srv of ordered) {
        const key = String(srv.serverKey || srv.server || '').toLowerCase();
        if (!priorityOrder.some(p => key.includes(p))) continue;

        let tmpPath;
        try {
            const resolved = await resolveMirror(srv);
            if (!resolved?.url) continue;

            tmpPath = await streamToDisk(resolved.url, {
                headers: resolved.headers || { 'User-Agent': UA, 'Referer': srv.url },
                maxBytes: MAX_SIZE_MB * 1024 * 1024,
                estimatedMB: 250,
                ext: '.mp4',
            });

            const realBytes = getFileSize(tmpPath);
            if (realBytes < MIN_VALID_VIDEO_BYTES) continue;

            const label = formatSourceLabel(sourceTag, srv.server);
            await sendDownloadedVideoDoc(conn, m, {
                tmpPath,
                sendFilename: `${safeTitle} - Ep ${epNum}.mp4`,
                title,
                epNum,
                sizeText: fmtMB(realBytes),
                sourceLabel: label,
                jpegThumbnail,
            });
            return { ok: true };
        } catch (err) {
            console.error(`[jkanime] Mirror ${srv.server} falló ep ${epNum}:`, err.message);
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath);
        }
    }
    return { ok: false };
}

/**
 * Descarga y envía UN episodio con cascada: Mediafire -> Mega -> Mirrors directos -> Respaldo TioAnime si JKAnime da 403.
 */
async function downloadAndSendEpisode(conn, m, ctx, epNum) {
    const { title, slug, animeId, csrfToken, cookies = '', source = 'jkanime', jpegThumbnail } = ctx;
    const safeTitle = String(title || slug || 'Anime').replace(/[/\\:*?"<>|]/g, '').substring(0, 50);

    let activeSourceTag = SOURCE_META[source]?.label || 'JKAnime';
    let episodePageUrl = source === 'tioanime'
        ? `https://tioanime.com/ver/${slug}-${epNum}`
        : source === 'animeav1'
            ? `https://animeav1.com/media/${slug}/${epNum}`
            : `https://jkanime.net/${slug}/${epNum}/`;

    let mediafireLinks = [];
    let megaLinks = [];
    let allServers = [];
    let fetchError = null;
    let blocked403 = false;

    if (source === 'tioanime') {
        const res = await tioGetEpisodeServers(episodePageUrl);
        mediafireLinks = res.mediafireLinks || [];
        megaLinks = res.megaLinks || [];
        allServers = res.servers || [];
        fetchError = res.error || null;
    } else if (source === 'animeav1') {
        const res = await av1GetEpisodeServers(episodePageUrl);
        mediafireLinks = res.mediafireLinks || [];
        megaLinks = res.megaLinks || [];
        allServers = res.servers || [];
        fetchError = res.error || null;
    } else {
        const episode = await jkFindEpisode(animeId, epNum, slug, csrfToken, cookies);
        if (episode?.link) episodePageUrl = episode.link;

        const res = await jkGetEpisodeLinks(episodePageUrl);
        mediafireLinks = res.mediafireLinks || [];
        megaLinks = res.megaLinks || [];
        allServers = res.allServers || [];
        fetchError = res.error || null;
        blocked403 = Boolean(res.blocked);

        // Si JKAnime bloqueó con HTTP 403, intentar encontrar el episodio en TioAnime automáticamente
        // Respaldo automático en TioAnime y luego AnimeAV1 si JKAnime bloquea o no devuelve espejos
        const hasAnyMirror = mediafireLinks.length > 0 || megaLinks.length > 0 || allServers.length > 0;
        if (blocked403 || !hasAnyMirror) {
            const tioMatch = await findMatchInSource(tioSearch, slug, title);
            const tioSlug = tioMatch?.link?.split('/anime/')[1]?.replace(/\/$/, '');
            if (tioSlug) {
                const tioEpUrl = `https://tioanime.com/ver/${tioSlug}-${epNum}`;
                const tioRes = await tioGetEpisodeServers(tioEpUrl);
                if (tioRes.mediafireLinks?.length || tioRes.megaLinks?.length || tioRes.servers?.length) {
                    activeSourceTag = 'TioAnime';
                    episodePageUrl = tioEpUrl;
                    mediafireLinks = tioRes.mediafireLinks || [];
                    megaLinks = tioRes.megaLinks || [];
                    allServers = tioRes.servers || [];
                    fetchError = tioRes.error || null;
                    blocked403 = false;
                }
            }
        }

        const hasAfterTio = mediafireLinks.length > 0 || megaLinks.length > 0 || allServers.length > 0;
        if (blocked403 || !hasAfterTio) {
            const av1Match = await findMatchInSource(av1Search, slug, title);
            const av1Slug = av1Match?.link?.split('/media/')[1]?.split(/[/?#]/)[0];
            if (av1Slug) {
                const av1EpUrl = `https://animeav1.com/media/${av1Slug}/${epNum}`;
                const av1Res = await av1GetEpisodeServers(av1EpUrl);
                if (av1Res.mediafireLinks?.length || av1Res.megaLinks?.length || av1Res.servers?.length) {
                    activeSourceTag = 'AnimeAV1';
                    episodePageUrl = av1EpUrl;
                    mediafireLinks = av1Res.mediafireLinks || [];
                    megaLinks = av1Res.megaLinks || [];
                    allServers = av1Res.servers || [];
                    fetchError = av1Res.error || null;
                    blocked403 = false;
                }
            }
        }
    }

    // 1. Mediafire (todos los enlaces disponibles)
    let oversizeInfo = null;
    for (const mf of mediafireLinks) {
        try {
            const out = await tryMediafireMirror(conn, m, {
                mfUrl: mf.url,
                sourceTag: activeSourceTag,
                title,
                epNum,
                safeTitle,
                jpegThumbnail,
            });
            if (out.ok) return true;
            if (out.oversize && !oversizeInfo) oversizeInfo = out;
        } catch (err) {
            console.error(`[jkanime] Mediafire falló ep ${epNum}:`, err.message);
        }
    }

    // 2. Mega (todos los enlaces disponibles, protegido con try/catch)
    for (const mg of megaLinks) {
        try {
            const out = await tryMegaMirror(conn, m, {
                megaUrl: mg.url,
                sourceTag: activeSourceTag,
                title,
                epNum,
                safeTitle,
                jpegThumbnail,
            });
            if (out.ok) return true;
            if (out.oversize && !oversizeInfo) oversizeInfo = out;
        } catch (err) {
            console.error(`[jkanime] Mega falló ep ${epNum}:`, err.message);
        }
    }

    // 3. Espejos directos alternativos (Mp4upload, Streamtape, Mixdrop, YourUpload, Okru)
    if (allServers.length > 0) {
        const out = await tryStreamMirrors(conn, m, {
            servers: allServers,
            sourceTag: activeSourceTag,
            title,
            epNum,
            safeTitle,
            jpegThumbnail,
        });
        if (out.ok) return true;
    }

    if (oversizeInfo) {
        await conn.reply(
            m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n` +
            ` ⌲ *Episodio:* ${epNum}\n ⌲ *Peso:* ${oversizeInfo.filesize} (supera ${MAX_SIZE_MB}MB)\n\n` +
            `> ✧ Descarga manual (${oversizeInfo.source}): ✧\n> ✧ ${oversizeInfo.dl} ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m
        );
        return false;
    }

    if (blocked403) {
        await conn.reply(
            m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🚫 \`\`\`ACCESO BLOQUEADO (HTTP 403)\`\`\` 🚫\n\n` +
            ` ⌲ JKAnime rechazó la conexión desde el servidor para el episodio *${epNum}* y no se encontró respaldo disponible.\n\n` +
            ` ⌲ *Link directo:*\n   ▸ ${episodePageUrl}\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m
        );
        return false;
    }

    const serverList = allServers.map(s => `• ${s.server}${s.size ? ` (${s.size})` : ''}`).join('\n   ') || 'Ninguno';
    await conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`NO DISPONIBLE PARA ENVÍO\`\`\` ❌\n\n` +
        ` ⌲ No se pudo descargar el episodio *${epNum}* desde ningún espejo compatible.\n\n` +
        ` ⌲ *Servidores detectados:*\n   ${serverList}\n` +
        (fetchError ? `\n ⌲ *Detalle:* ${fetchError}\n` : '') +
        ` ⌲ *Ver episodio:* ${episodePageUrl}\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
    );
    return false;
}

/**
 * Ejecuta la descarga secuencial de 1 episodio o de un bloque reutilizando el thumbnail cacheado.
 */
async function runEpisodeBatch(conn, m, ctx, { from, to }) {
    const count = to - from + 1;
    if (count === 1) {
        await m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🔍 \`\`\`BUSCANDO ENLACES\`\`\` 🔍\n\n` +
            ` ⌲ Buscando servidores para *${ctx.title}* - Ep ${from}...\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        );
    } else {
        await m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📦 \`\`\`DESCARGA EN BLOQUE\`\`\` 📦\n\n` +
            ` ⌲ *Anime:* ${ctx.title}\n ⌲ *Episodios:* ${from} al ${to} (${count} episodios)\n\n` +
            `> ✧ Se enviarán uno por uno. Esto puede tardar varios minutos ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        );
    }

    m.react('📥');
    const referer = SOURCE_META[ctx.source]?.referer || 'https://jkanime.net/';
    const jpegThumbnail = await buildJpegThumbnail(ctx.cover, referer);

    let success = 0;
    const failed = [];

    for (let ep = from; ep <= to; ep++) {
        try {
            const ok = await downloadAndSendEpisode(conn, m, { ...ctx, jpegThumbnail }, ep);
            if (ok) success++;
            else failed.push(ep);
        } catch (err) {
            console.error(`[jkanime] ep ${ep} error:`, err.message);
            await conn.reply(
                m.chat,
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR EN DESCARGA\`\`\` ❌\n\n` +
                ` ⌲ Error en Ep ${ep}:\n   ▸ ${err.message}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                m
            );
            failed.push(ep);
        }
    }

    if (count > 1) {
        const summary =
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ \`\`\`BLOQUE FINALIZADO\`\`\` ✅\n\n` +
            ` ⌲ ${success}/${count} episodios descargados.\n` +
            (failed.length > 0 ? ` ⌲ *Fallaron:* Eps ${failed.join(', ')}\n` : '') +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
        await conn.reply(m.chat, summary, m);
    }

    m.react(success > 0 ? '✅' : '❌');
    return { success, failed };
}

/**
 * Parsea "5" o "100-105".
 */
function parseEpisodeInput(text) {
    const trimmed = String(text || '').trim();
    const rangeMatch = trimmed.match(/^(\d+)\s*[-–]\s*(\d+)$/);
    if (rangeMatch) {
        const from = parseInt(rangeMatch[1], 10);
        const to = parseInt(rangeMatch[2], 10);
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

/**
 * Envía ficha/búsqueda intentando primero Native Flow (`sendButtons`) con imagen ya validada
 * y cayendo limpiamente a imagen/texto estándar si falla.
 */
async function sendInteractiveOrFallback(conn, m, { buttonsContent, fallbackCaption, imageUrl, referer }) {
    const imgBuf = await fetchCoverBuffer(imageUrl, referer);

    if (buttonsContent && typeof conn.sendButtons === 'function') {
        try {
            const payload = { ...buttonsContent };
            if (imgBuf) payload.image = imgBuf;
            else delete payload.image;
            const sent = await conn.sendButtons(m.chat, payload, m);
            if (sent?.key) return sent;
        } catch (e) {
            console.error('[jkanime] sendButtons falló, usando fallback:', e?.message || e);
        }
    }

    if (imgBuf) {
        try {
            return await conn.sendMessage(m.chat, {
                image: imgBuf,
                caption: fallbackCaption,
                mentions: [m.sender],
            }, { quoted: m });
        } catch {}
    }

    return await conn.sendMessage(m.chat, {
        text: fallbackCaption,
        mentions: [m.sender],
    }, { quoted: m });
}

/**
 * Resuelve URL de JKAnime (.net/.org), TioAnime o AnimeAV1 y muestra ficha o descarga episodios inline.
 */
async function handleAnimeUrl(m, { conn, animeUrlInput, epArgInput = '', usedPrefix, command, sessionKey }) {
    let rawUrl = animeUrlInput.trim();
    let epArg = epArgInput.trim();
    let targetSource = /tioanime\.com\//i.test(rawUrl)
        ? 'tioanime'
        : /animeav1\.com\/media\//i.test(rawUrl)
            ? 'animeav1'
            : 'jkanime';
    let animeUrl = rawUrl;

    if (targetSource === 'jkanime') {
        const epMatch = rawUrl.match(/^(https?:\/\/(?:www\.)?jkanime\.(?:net|org)\/([^/]+)\/)(\d+(?:\.\d+)?)\/?$/i);
        if (epMatch) {
            animeUrl = epMatch[1];
            if (!epArg) epArg = epMatch[3];
        }
        if (!animeUrl.endsWith('/')) animeUrl += '/';
    } else if (targetSource === 'animeav1') {
        const av1EpMatch = rawUrl.match(/^(https?:\/\/(?:www\.)?animeav1\.com\/media\/[^/]+)\/(\d+(?:\.\d+)?)\/?$/i);
        if (av1EpMatch) {
            animeUrl = av1EpMatch[1];
            if (!epArg) epArg = av1EpMatch[2];
        }
        animeUrl = animeUrl.replace(/\/$/, '');
    } else {
        const tioVerMatch = rawUrl.match(/^https?:\/\/(?:www\.)?tioanime\.com\/ver\/(.+?)-(\d+(?:\.\d+)?)\/?$/i);
        if (tioVerMatch) {
            animeUrl = `https://tioanime.com/anime/${tioVerMatch[1]}`;
            if (!epArg) epArg = tioVerMatch[2];
        }
        animeUrl = animeUrl.replace(/\/$/, '');
    }

    let info = targetSource === 'tioanime'
        ? await tioDetail(animeUrl)
        : targetSource === 'animeav1'
            ? await av1Detail(animeUrl)
            : await jkDetail(animeUrl);

    // Si JKAnime bloqueó por HTTP 403 en este servidor, buscar equivalente en TioAnime o AnimeAV1
    if (targetSource === 'jkanime' && info?.blocked) {
        const slugFromUrl = animeUrl.replace(/^https?:\/\/(?:www\.)?jkanime\.(?:net|org)\//i, '').replace(/\/$/, '');
        const tioMatch = await findMatchInSource(tioSearch, slugFromUrl);
        if (tioMatch?.link) {
            const tioInfo = await tioDetail(tioMatch.link);
            if (!tioInfo?.error) {
                info = tioInfo;
                targetSource = 'tioanime';
                animeUrl = tioMatch.link;
            }
        }
        if (targetSource === 'jkanime') {
            const av1Match = await findMatchInSource(av1Search, slugFromUrl);
            if (av1Match?.link) {
                const av1Info = await av1Detail(av1Match.link);
                if (!av1Info?.error) {
                    info = av1Info;
                    targetSource = 'animeav1';
                    animeUrl = av1Match.link;
                }
            }
        }
    }

    if (info?.error) {
        const msg = info.blocked
            ? `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🚫 \`\`\`JKANIME BLOQUEADO (HTTP 403)\`\`\` 🚫\n\n ⌲ El servidor recibió bloqueo 403 desde JKAnime y no se halló respaldo automático para esa URL.\n\n ⌲ *Detalle:* ${info.error}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            : `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR DE DETALLES\`\`\` ❌\n\n ⌲ Error al obtener los detalles del anime:\n   ▸ ${info.error}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
        return m.reply(msg);
    }

    const { title, description, cover, genres = [], status, total, latestEp, animeId, slug, csrfToken, cookies } = info;
    const effectiveTotal = parseInt(total, 10) || parseInt(latestEp, 10) || 0;
    const ctx = { source: targetSource, title, slug, animeId, csrfToken, cookies, cover };

    if (epArg) {
        const parsed = parseEpisodeInput(epArg);
        if (parsed.error) {
            return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR DE RANGO\`\`\` ❌\n\n ⌲ ${parsed.error}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        }
        await runEpisodeBatch(conn, m, ctx, parsed);
        return;
    }

    const useList = effectiveTotal > 0 && effectiveTotal <= 40;
    const sourceInfo = SOURCE_META[targetSource] || SOURCE_META.jkanime;
    const sourceBadge = sourceInfo.badge;
    const epLabel = total > 0 ? `${total}` : (latestEp > 0 ? `${latestEp} (En emisión)` : 'En emisión');

    const cap =
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🎬 \`\`\`JKANIME - DOWNLOAD\`\`\` 🎬\n\n` +
        ` ⌲ *Título:* ${title}\n` +
        ` ⌲ *Descripción:* ${description ? description.substring(0, 250) + '...' : 'Sin descripción'}\n` +
        ` ⌲ *Episodios:* ${epLabel}\n` +
        ` ⌲ *Géneros:* ${genres.join(', ') || 'Sin info'}\n` +
        ` ⌲ *Estado:* ${status || 'Desconocido'}` +
        `${sourceBadge}\n\n` +
        `> ✧ *¿Cómo descargar?* ✧\n` +
        `> Responde citando este mensaje con:\n` +
        `> ▸ Un episodio: \`\`\`1\`\`\`\n` +
        `> ▸ Un bloque de hasta ${MAX_BLOCK_SIZE}: \`\`\`1-5\`\`\`\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

    let buttonsContent = null;
    if (useList) {
        const rows = [];
        for (let i = 1; i <= effectiveTotal; i += 5) {
            const end = Math.min(i + 4, effectiveTotal);
            const rangeText = i === end ? `${i}` : `${i}-${end}`;
            rows.push({
                header: 'Descarga por Bloque',
                title: `Capítulos ${rangeText}`,
                description: `Descargar episodios del ${i} al ${end}`,
                id: `${usedPrefix + command} ${animeUrl} ${rangeText}`,
            });
        }
        buttonsContent = {
            title: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎬 \`\`\`JKANIME - DOWNLOAD\`\`\` 🎬`,
            subtitle: title,
            text:
                ` ⌲ *Título:* ${title}\n` +
                ` ⌲ *Descripción:* ${description ? description.substring(0, 220) + '...' : 'Sin descripción'}\n` +
                ` ⌲ *Episodios:* ${epLabel}\n` +
                ` ⌲ *Géneros:* ${genres.join(', ') || 'Sin info'}\n` +
                ` ⌲ *Estado:* ${status || 'Desconocido'}` +
                `${sourceBadge}\n\n` +
                `Selecciona un bloque o cita este mensaje con el episodio (ej: 1 o 1-5).`,
            footer: sourceInfo.footer,
            mentions: [m.sender],
            buttons: [{
                name: 'single_select',
                params: {
                    title: 'Descargar Capítulos',
                    sections: [{ title: 'Bloques de 5 Episodios', rows }],
                },
            }],
        };
    }

    const referer = sourceInfo.referer;
    const sent = useList && buttonsContent
        ? await sendInteractiveOrFallback(conn, m, { buttonsContent, fallbackCaption: cap, imageUrl: cover, referer })
        : await sendInteractiveOrFallback(conn, m, { buttonsContent: null, fallbackCaption: cap, imageUrl: cover, referer });

    if (sent?.key) {
        saveSession(conn, sessionKey, {
            type: 'detail',
            ...ctx,
            key: sent.key,
            downloading: false,
        });
    }
}

// ───────────────────────────────────────────────────────────────────────────────
// Handler principal
// ───────────────────────────────────────────────────────────────────────────────
let handler = async (m, { command, usedPrefix, conn, text }) => {
    if (!text) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ \`\`\`USO INCORRECTO\`\`\` ⚠️\n\n` +
            ` ⌲ Ingresa el nombre de un anime o la URL de JKAnime.\n\n` +
            ` ⌲ *Ejemplos:*\n` +
            `   ▸ ${usedPrefix + command} One Piece\n` +
            `   ▸ ${usedPrefix + command} https://jkanime.net/one-piece/\n\n` +
            `> ✧ También puedes añadir el número de episodio directo ✧\n` +
            `   ▸ ${usedPrefix + command} https://jkanime.net/one-piece/ 1165\n` +
            `   ▸ ${usedPrefix + command} https://jkanime.net/one-piece/ 1160-1165\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        );
    }

    const sessionKey = getSessionKey(m);

    try {
        const isUrl = SOURCE_URL_REGEX.test(text) && !text.includes('/buscar');

        if (isUrl) {
            m.react('⌛');
            const parts = text.trim().split(/\s+/);
            await handleAnimeUrl(m, {
                conn,
                animeUrlInput: parts[0],
                epArgInput: parts.slice(1).join(' ').trim(),
                usedPrefix,
                command,
                sessionKey,
            });
            return;
        }

        // ── MODO BÚSQUEDA (cascada: JKAnime -> TioAnime -> AnimeAV1) ──────────
        m.react('🔍');
        const jkSearch = await jkSearchWithStatus(text);
        let results = jkSearch.results || [];
        let activeSource = 'jkanime';

        if (results.length === 0) {
            const tioResults = await tioSearch(text).catch(() => []);
            if (tioResults.length > 0) {
                results = tioResults;
                activeSource = 'tioanime';
            }
        }

        if (results.length === 0) {
            const av1Results = await av1Search(text).catch(() => []);
            if (av1Results.length > 0) {
                results = av1Results;
                activeSource = 'animeav1';
            }
        }

        if (results.length === 0) {
            m.react('❌');
            if (jkSearch.blocked) {
                return m.reply(
                    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🚫 \`\`\`JKANIME BLOQUEADO (HTTP 403)\`\`\` 🚫\n\n` +
                    ` ⌲ JKAnime rechazó la búsqueda desde el servidor (HTTP ${jkSearch.status || 403}) y tampoco hubo coincidencias en los respaldos (TioAnime / AnimeAV1) para: *${text}*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
                );
            }
            return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`SIN RESULTADOS\`\`\` ❌\n\n ⌲ No se encontraron resultados para: *${text}*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        }

        const topResults = results.slice(0, 15);
        const rows = topResults.map((res, index) => ({
            header: `Resultado ${index + 1}`,
            title: res.title.substring(0, 60),
            description: `${res.type || 'Anime'}${res.status ? ` | ${res.status}` : ''}`,
            id: `${usedPrefix + command} ${res.link}`,
        }));

        const sourceInfo = SOURCE_META[activeSource] || SOURCE_META.jkanime;
        const noteLine = activeSource !== 'jkanime'
            ? (jkSearch.blocked
                ? `\n📡 _Respaldo automático: ${sourceInfo.label} (JKAnime HTTP ${jkSearch.status || 403})_\n`
                : `\n📡 _Fuente alternativa: ${sourceInfo.label}_\n`)
            : '';

        const content = {
            title: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🌸 \`\`\`RESULTADOS DE BÚSQUEDA\`\`\` 🌸`,
            subtitle: sourceInfo.subtitle,
            text:
                `Se encontraron ${results.length} resultados.${noteLine}\n` +
                `Selecciona un anime de la lista o cita este mensaje con el *número* (ej: \`1\` o \`1 5\`).`,
            footer: 'Selecciona una opción',
            mentions: [m.sender],
            buttons: [{
                name: 'single_select',
                params: {
                    title: 'Animes Encontrados',
                    sections: [{ title: 'Resultados', rows }],
                },
            }],
        };

        let fallbackCap = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🌸 \`\`\`RESULTADOS DE BÚSQUEDA\`\`\` 🌸\n${noteLine}\n`;
        topResults.forEach((res, index) => {
            fallbackCap += ` ⌲ *${index + 1}.* ${res.title}\n   ▸ *Tipo:* ${res.type || 'Anime'}${res.status ? ` | ${res.status}` : ''}\n   ▸ *Link:* ${res.link}\n\n`;
        });
        fallbackCap += `> ✧ Responde citando este mensaje con el número (ej: \`1\` o \`1 5\`) ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

        const referer = sourceInfo.referer;
        const sent = await sendInteractiveOrFallback(conn, m, {
            buttonsContent: content,
            fallbackCaption: fallbackCap,
            imageUrl: topResults[0]?.img,
            referer,
        });

        if (sent?.key) {
            saveSession(conn, sessionKey, {
                type: 'search',
                source: activeSource,
                results: topResults,
                usedPrefix,
                command,
                key: sent.key,
                downloading: false,
            });
        }

        m.react('✅');
    } catch (error) {
        console.error('[jkanime] handler error:', error);
        m.react('❌');
        conn.reply(
            m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR GENERAL\`\`\` ❌\n\n ⌲ Error al procesar la solicitud:\n   ▸ ${error.message}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m
        );
    }
};

// ───────────────────────────────────────────────────────────────────────────────
// handler.before: maneja respuestas citando resultados de búsqueda ("1", "1 5")
// o ficha del anime ("5", "1-5")
// ───────────────────────────────────────────────────────────────────────────────
handler.before = async (m, { conn }) => {
    if (!m.isGroup) return;
    conn.jkanime = conn.jkanime || {};
    const sessionKey = getSessionKey(m);
    const session = conn.jkanime[sessionKey] || conn.jkanime[m.sender];
    if (!session || !m.quoted || m.quoted.id !== session.key?.id) return;

    const inputText = String(m.text || '').trim();
    if (!inputText || SOURCE_URL_REGEX.test(inputText)) return;

    if (session.downloading) {
        await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⏳ \`\`\`EN PROCESO\`\`\` ⏳\n\n ⌲ Ya estás descargando.\n   ▸ Espera a que termine.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        return true;
    }

    // Caso 1: cita a lista de búsqueda ("1" o "1 5" o "1 1-4")
    if (session.type === 'search') {
        const pickMatch = inputText.match(/^(\d{1,2})(?:\s+(.+))?$/);
        if (!pickMatch) return;
        const idx = parseInt(pickMatch[1], 10) - 1;
        const picked = session.results?.[idx];
        if (!picked) {
            await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`OPCIÓN INVÁLIDA\`\`\` ❌\n\n ⌲ Elige un número entre *1* y *${session.results?.length || 1}*.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
            return true;
        }

        session.downloading = true;
        m.react('⌛');
        try {
            await handleAnimeUrl(m, {
                conn,
                animeUrlInput: picked.link,
                epArgInput: (pickMatch[2] || '').trim(),
                usedPrefix: session.usedPrefix || '.',
                command: session.command || 'jkanime',
                sessionKey,
            });
        } finally {
            if (conn.jkanime?.[sessionKey]?.type === 'search') {
                conn.jkanime[sessionKey].downloading = false;
            }
        }
        return true;
    }

    // Caso 2: cita a ficha del anime ("5" o "1-5")
    const parsed = parseEpisodeInput(inputText);
    if (parsed.error) {
        await m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR DE RANGO\`\`\` ❌\n\n ⌲ ${parsed.error}\n\n` +
            ` ⌲ *Ejemplos válidos:*\n   ▸ \`1\` (episodio individual)\n   ▸ \`1-5\` (bloque de hasta ${MAX_BLOCK_SIZE} eps)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        );
        return true;
    }

    session.downloading = true;
    try {
        await runEpisodeBatch(conn, m, session, parsed);
    } finally {
        clearSession(conn, sessionKey);
    }
    return true;
};

handler.command = ['jkanime', 'jkdl', 'jk', 'anime'];
handler.group = true;
handler.tags = ['descargas'];
handler.help = ['jkanime <búsqueda o URL>', 'jkanime <URL> <ep o rango>', 'anime <búsqueda>'];

export default handler;
