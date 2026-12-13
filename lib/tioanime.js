import axios from 'axios';
import * as cheerio from 'cheerio';
import { buildSearchQueryVariants, lookupAniListRomaji } from './anime-query.js';

const baseURL = 'https://tioanime.com';
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';
const HTTP_TIMEOUT = 12_000;
const SEARCH_CACHE_TTL_MS = 2 * 60 * 1000;
const tioSearchCache = new Map();
const tioSearchInflight = new Map();

const defaultHeaders = {
    'User-Agent': UA,
    'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
    'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    'Referer': baseURL + '/'
};

async function fetchTioSearchPage(query) {
    const { data } = await axios.get(`${baseURL}/directorio`, {
        params: { q: query },
        headers: defaultHeaders,
        timeout: HTTP_TIMEOUT,
    });
    const $ = cheerio.load(data);
    const results = [];

    $('article.anime').each((_, el) => {
        const a = $(el).find('a').first();
        const link = a.attr('href') || '';
        const fullLink = link.startsWith('http') ? link : baseURL + link;
        let img = $(el).find('img').first().attr('src') || '';
        if (img && !img.startsWith('http')) img = baseURL + img;
        img = img.replace('/uploads/thumbs/', '/uploads/portadas/');
        const title = $(el).find('h3.title').text().trim()
            || $(el).find('h3').first().text().trim();
        const type = $(el).find('[class*="anime-type"]').text().trim();

        if (title && link) {
            results.push({ title, link: fullLink, img, type });
        }
    });

    return results;
}

/**
 * Busca animes en TioAnime con normalización de variantes y respaldo de títulos Romaji (AniList).
 * @param {string} query - Texto de búsqueda.
 * @returns {Promise<Array>} - Lista de resultados { title, link, img, type }
 */
async function search(query) {
    const trimmed = String(query || '').trim();
    if (!trimmed) return [];

    const cacheKey = trimmed.toLowerCase();
    const cached = tioSearchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) return cached.results;
    if (tioSearchInflight.has(cacheKey)) return tioSearchInflight.get(cacheKey);

    const run = (async () => {
        try {
            const variants = buildSearchQueryVariants(trimmed);
            for (const term of variants) {
                const results = await fetchTioSearchPage(term);
                if (results.length > 0) {
                    tioSearchCache.set(cacheKey, { results, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS });
                    return results;
                }
            }

            const romajiTerms = await lookupAniListRomaji(trimmed);
            for (const term of romajiTerms.slice(0, 3)) {
                if (variants.some(v => v.toLowerCase() === term.toLowerCase())) continue;
                const results = await fetchTioSearchPage(term);
                if (results.length > 0) {
                    tioSearchCache.set(cacheKey, { results, expiresAt: Date.now() + SEARCH_CACHE_TTL_MS });
                    return results;
                }
            }

            return [];
        } catch (err) {
            console.error('[tioanime] search error:', err.message);
            return [];
        }
    })().finally(() => tioSearchInflight.delete(cacheKey));

    tioSearchInflight.set(cacheKey, run);
    return run;
}

/**
 * Obtiene los detalles de un anime y su lista de episodios.
 * Los episodios se parsean de las variables JS inline (var anime_info, var episodes).
 * @param {string} url - URL del anime (ej: https://tioanime.com/anime/one-piece)
 * @returns {Object} - { title, description, cover, genres, status, type, slug, animeId, total, episodes: [{ep, link}] }
 */
async function detail(url) {
    try {
        if (!url.startsWith('http')) url = baseURL + url;
        url = url.replace(/\/$/, '');

        const { data } = await axios.get(url, { headers: defaultHeaders, timeout: HTTP_TIMEOUT });
        const $ = cheerio.load(data);

        const title = $('h1.title').text().trim()
            || $('h1').first().text().trim()
            || $('meta[property="og:title"]').attr('content')?.trim() || '';

        const description = $('p.sinopsis').text().trim()
            || $('.sinopsis').text().trim()
            || $('meta[name="description"]').attr('content')?.trim() || '';

        let coverPath = $('.thumb img, .anime-details img, .anime-image img').first().attr('src') || '';
        if (coverPath && !coverPath.startsWith('http')) coverPath = baseURL + coverPath;
        // Usar portada alta resolución
        const cover = coverPath.replace('/uploads/thumbs/', '/uploads/portadas/');

        const genres = [];
        $('.genres a, .genres .badge').each((_, el) => {
            const g = $(el).text().trim();
            if (g) genres.push(g);
        });

        const status = $('.status').text().trim() || '';
        const type = $('[class*="anime-type"]').first().text().trim() || '';

        // Parsear var anime_info = [...] y var episodes = [...] del script inline
        let animeId = '';
        let slug = '';
        const episodes = [];

        const animeInfoMatch = data.match(/var\s+anime_info\s*=\s*\[([^\]]+)\]/);
        if (animeInfoMatch) {
            try {
                const info = JSON.parse(`[${animeInfoMatch[1]}]`);
                animeId = String(info[0] || '');
                slug = String(info[1] || '');
            } catch (e) { /* fallback below */ }
        }

        // Fallback: slug desde la URL
        if (!slug) {
            const slugMatch = url.match(/\/anime\/([^/?#]+)/);
            slug = slugMatch ? slugMatch[1] : '';
        }

        const episodesMatch = data.match(/var\s+episodes\s*=\s*(\[[\s\S]*?\]);/);
        if (episodesMatch) {
            try {
                const epArray = JSON.parse(episodesMatch[1]);
                for (const ep of epArray) {
                    const epNum = Array.isArray(ep) ? ep[0] : ep;
                    episodes.push({
                        ep: String(epNum),
                        link: `${baseURL}/ver/${slug}-${epNum}`
                    });
                }
            } catch (e) {
                console.error('[tioanime] Error parsing episodes:', e.message);
            }
        }

        // Ordenar de menor a mayor
        episodes.sort((a, b) => parseFloat(a.ep) - parseFloat(b.ep));

        return {
            title, description, cover, genres, status, type,
            slug, animeId,
            total: episodes.length,
            episodes,
        };
    } catch (err) {
        console.error('[tioanime] detail error:', err.message);
        return { error: err.message };
    }
}

/**
 * Obtiene los servidores de streaming y links de descarga de un episodio.
 * Parsea tanto `var videos = [...]` como la tabla de descargas HTML.
 * @param {string} episodeUrl - URL del episodio (ej: https://tioanime.com/ver/one-piece-1100)
 * @returns {Object} - { servers, downloadLinks, megaLinks, mediafireLinks }
 */
async function getEpisodeServers(episodeUrl) {
    try {
        if (!episodeUrl.startsWith('http')) episodeUrl = baseURL + episodeUrl;

        const { data } = await axios.get(episodeUrl, { headers: defaultHeaders, timeout: HTTP_TIMEOUT });
        const $ = cheerio.load(data);

        // ── Parsear var videos = [["mega","url",0,0], ...] ──────────────
        const servers = [];
        const videosMatch = data.match(/var\s+videos\s*=\s*(\[[\s\S]*?\]);/);
        if (videosMatch) {
            try {
                const raw = videosMatch[1].replace(/\\\//g, '/');
                const videosArray = JSON.parse(raw);
                for (const v of videosArray) {
                    if (!Array.isArray(v) || v.length < 2) continue;
                    const serverName = String(v[0] || '').toLowerCase().trim();
                    let url = String(v[1] || '').replace(/\\\//g, '/');

                    // Convertir embed de Mega a link de archivo
                    if (serverName === 'mega') {
                        url = normalizeMegaUrl(url);
                    }

                    if (url) {
                        servers.push({ server: serverName, url, type: 'embed' });
                    }
                }
            } catch (e) {
                console.error('[tioanime] Error parsing videos:', e.message);
            }
        }

        // ── Parsear tabla de descargas HTML ─────────────────────────────
        const downloadLinks = [];
        const megaLinks = [];
        const mediafireLinks = [];

        $('table.table-downloads tbody tr, .table-downloads tr').each((_, row) => {
            const cells = $(row).find('td');
            if (cells.length < 3) return;

            // La tabla tiene: # | Servidor | Idioma | Descargar
            const serverName = cells.eq(1).text().trim().toLowerCase();
            const langBadge = $(row).find('.badge, [class*="badge"]').text().trim().toUpperCase();
            const linkEl = $(row).find('a[href]').last();
            const url = linkEl.attr('href') || '';

            if (!url || url === '#') return;

            const entry = {
                server: serverName,
                url,
                lang: langBadge || 'SUB',
                type: 'download'
            };

            downloadLinks.push(entry);

            if (serverName.includes('mega')) {
                megaLinks.push({ url: normalizeMegaUrl(url), lang: entry.lang });
            }
            if (serverName.includes('mediafire')) {
                mediafireLinks.push({ url, lang: entry.lang });
            }
        });

        // Fallback: si no hay download links en la tabla, usar var videos
        if (megaLinks.length === 0) {
            for (const s of servers) {
                if (s.server === 'mega' && s.url) {
                    megaLinks.push({ url: s.url, lang: 'SUB' });
                }
            }
        }

        return { servers, downloadLinks, megaLinks, mediafireLinks };
    } catch (err) {
        console.error('[tioanime] getEpisodeServers error:', err.message);
        return { error: err.message, servers: [], downloadLinks: [], megaLinks: [], mediafireLinks: [] };
    }
}

/**
 * Normaliza URLs de Mega (embed → file).
 * Formatos conocidos:
 *   mega.nz/embed/!{id}#{key}  →  mega.nz/file/{id}#{key}
 *   mega.nz/embed#!{id}!{key}  →  mega.nz/file/{id}#{key}
 */
function normalizeMegaUrl(url) {
    url = url.replace(/\\\//g, '/');
    if (url.includes('/embed/!')) {
        const parts = url.split('!');
        if (parts.length >= 3) return `https://mega.nz/file/${parts[1]}#${parts[2]}`;
    }
    if (url.includes('/embed#!')) {
        const parts = url.split('!');
        if (parts.length >= 3) return `https://mega.nz/file/${parts[1]}#${parts[2]}`;
    }
    if (url.includes('mega.nz/embed/')) {
        url = url.replace('mega.nz/embed/', 'mega.nz/file/');
    }
    return url;
}

/**
 * Obtiene el enlace directo de descarga de un link de Mediafire.
 */
async function scrapeMediafire(mfUrl) {
    const res = await fetch(mfUrl, {
        headers: {
            'User-Agent': UA,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(HTTP_TIMEOUT),
    });
    if (!res.ok) throw new Error(`Mediafire respondió con error HTTP ${res.status}`);

    const html = await res.text();
    const rawCookies = typeof res.headers.getSetCookie === 'function'
        ? res.headers.getSetCookie()
        : (res.headers.get('set-cookie') ? [res.headers.get('set-cookie')] : []);
    const cookies = rawCookies.map(c => c.split(';')[0]).join('; ');

    let dlUrl = '';
    const scrambledMatch = html.match(/id="downloadButton"[^>]*data-scrambled-url="([^"]+)"/i)
        || html.match(/data-scrambled-url="([^"]+)"/i);
    if (scrambledMatch?.[1]) {
        try {
            const decoded = Buffer.from(scrambledMatch[1], 'base64').toString('utf8').trim();
            if (/^https?:\/\//i.test(decoded)) dlUrl = decoded;
        } catch {}
    }

    if (!dlUrl) {
        const dlMatch = html.match(/id="downloadButton"[^>]*href="([^"]+)"/)
            || html.match(/href="(https:\/\/download\d*\.mediafire\.com\/[^"]+)"/)
            || html.match(/aria-label="Download file"[^>]*href="([^"]+)"/);
        if (dlMatch?.[1] && /^https?:\/\//i.test(dlMatch[1])) dlUrl = dlMatch[1];
    }
    if (!dlUrl) throw new Error('No se encontró el botón de descarga en MediaFire.');
    dlUrl = dlUrl.replace(/&amp;/g, '&');

    const nameMatch = html.match(/<div[^>]+class="[^"]*filename[^"]*"[^>]*>([^<]+)</)
        || html.match(/<title>Download\s+([^|<]+)/);
    const rawName = nameMatch?.[1]?.trim() || decodeURIComponent(mfUrl.split('/').filter(Boolean).pop() || 'archivo');
    const filename = rawName.replace(/\s+/g, ' ').trim();

    const sizeMatch = html.match(/Download[\s\S]*?\(\s*(\d+[.,]?\d*)\s*(GB|MB|KB)\s*\)/i)
        || html.match(/<li>\s*<span>File size:<\/span>\s*(\d+[.,]?\d*)\s*(GB|MB|KB)/i);

    const sizeNum = parseFloat((sizeMatch?.[1] || '0').replace(',', '.'));
    const unit = sizeMatch?.[2]?.toUpperCase();
    const filesize = sizeMatch ? `${sizeMatch[1]} ${unit}` : 'desconocido';
    const sizeMB = unit === 'GB' ? sizeNum * 1024
                 : unit === 'KB' ? sizeNum / 1024
                 : sizeNum;

    return { dl: dlUrl, filename, filesize, sizeMB, cookies };
}

/**
 * Resuelve un embed de YourUpload a URL directa de video.
 */
async function resolveYourUpload(url) {
    try {
        url = url.replace(/\\\//g, '/');
        const { data } = await axios.get(url, {
            headers: { ...defaultHeaders, 'Referer': baseURL + '/' },
            timeout: 12000
        });
        const $ = cheerio.load(data);
        let mp4 = $('meta[property="og:video"]').attr('content')
            || $('meta[property="og:video:url"]').attr('content');
        if (!mp4) {
            const patterns = [
                /file:\s*["'](https?:\/\/[^"']+\.mp4[^"']*)['"]/i,
                /source\s+src=["'](https?:\/\/[^"']+\.mp4[^"']*)['"]/i,
            ];
            for (const pat of patterns) {
                const m = data.match(pat);
                if (m) { mp4 = m[1]; break; }
            }
        }
        
        // Rechazar si es el video de DMCA de YourUpload
        if (mp4 && mp4.includes('novideo.mp4')) return null;
        
        return mp4 || null;
    } catch (_) { return null; }
}

/**
 * Resuelve un embed de Okru a URL directa de video.
 */
async function resolveOkru(url) {
    try {
        url = url.replace(/\\\//g, '/');
        const { data } = await axios.get(url, {
            headers: defaultHeaders, timeout: 12000
        });
        
        // 1. Intento por JSON parsing (más robusto)
        const $ = cheerio.load(data);
        const dataOptions = $('div[data-options]').attr('data-options');
        if (dataOptions) {
            const options = JSON.parse(dataOptions.replace(/&quot;/g, '"'));
            if (options.flashvars && options.flashvars.metadata) {
                const metadata = JSON.parse(options.flashvars.metadata);
                if (metadata.videos && metadata.videos.length > 0) {
                    const best = metadata.videos.find(v => ['full', 'hd', 'sd', 'low', 'mobile'].includes(v.name));
                    return best ? best.url : metadata.videos[0].url;
                }
            }
        }
        
        // Rechazar si está bloqueado por DMCA
        if (data.includes('заблокировано')) return null;
        
        // 2. Fallback por Regex
        const hdMatch = data.match(/"url":"(https?:\/\/[^"]+\.mp4[^"]*)"/i);
        if (hdMatch) return hdMatch[1].replace(/\\\//g, '/');
        
        return null;
    } catch (_) { return null; }
}

/**
 * Obtiene el número del último episodio de un anime.
 * @param {string} animeUrl - URL del anime
 * @returns {number|null}
 */
async function getLatestEpisode(animeUrl) {
    try {
        const info = await detail(animeUrl);
        if (info.error || !info.episodes || info.episodes.length === 0) return null;
        const nums = info.episodes.map(e => parseFloat(e.ep)).filter(n => !isNaN(n) && n > 0);
        return nums.length > 0 ? Math.max(...nums) : null;
    } catch (err) {
        console.error('[tioanime] getLatestEpisode error:', err.message);
        return null;
    }
}

/**
 * Obtiene los últimos episodios agregados en la página principal.
 * @returns {Array} - [{ title, ep, link, cover, slug }]
 */
async function getLatestReleases() {
    try {
        const { data } = await axios.get(baseURL + '/', { headers: defaultHeaders });
        const $ = cheerio.load(data);
        const results = [];

        $('article.episode').each((_, el) => {
            const a = $(el).find('a').first();
            const rawLink = a.attr('href') || '';
            const link = rawLink.startsWith('http') ? rawLink : baseURL + rawLink;
            
            // Extraer slug y num de episodio del link (/ver/slug-N)
            const verMatch = rawLink.match(/\/ver\/(.+)-(?:(?:ova-?)?(\d+(?:\.\d+)?))$/);
            if (!verMatch) return;
            
            const slug = verMatch[1];
            const ep = verMatch[2];
            
            const rawTitle = $(el).find('h3.title').text().trim();
            // Limpiar el número de episodio del título (TioAnime añade el num al final)
            const title = rawTitle.replace(new RegExp(`\\s*${ep}$`), '').trim();

            let cover = $(el).find('img').first().attr('src') || '';
            if (cover && !cover.startsWith('http')) cover = baseURL + cover;
            cover = cover.replace('/uploads/thumbs/', '/uploads/portadas/');

            results.push({ title, ep, link, cover, slug });
        });

        return results;
    } catch (err) {
        console.error('[tioanime] getLatestReleases error:', err.message);
        return [];
    }
}

export { search, detail, getEpisodeServers, scrapeMediafire, resolveYourUpload, resolveOkru, normalizeMegaUrl, getLatestEpisode, getLatestReleases };

