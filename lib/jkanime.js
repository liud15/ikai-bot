import axios from 'axios';
import { Agent, fetch as undiciFetch } from 'undici';
import * as cheerio from 'cheerio';
import {
    buildSearchQueryVariants,
    lookupAniListRomaji,
} from './anime-query.js';
import {
    resolveYourUpload,
    resolveOkru,
    normalizeMegaUrl,
} from './tioanime.js';

const JK_ORIGINS = ['https://jkanime.net', 'https://jkanime.org'];
const baseURL = JK_ORIGINS[0];
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';
const SEC_CH_UA = '"Google Chrome";v="135", "Not-A.Brand";v="8", "Chromium";v="135"';
const HTTP_TIMEOUT = 15_000;
const CACHE_TTL_MS = 3 * 60 * 1000;
const WARMUP_TTL_MS = 10 * 60 * 1000;

const h2Dispatcher = new Agent({
    allowH2: true,
    connect: { timeout: HTTP_TIMEOUT },
});

let preferredOrigin = JK_ORIGINS[0];
const cookieJar = new Map();
const warmupAt = new Map();
const warmupInflight = new Map();
const searchCache = new Map();
const searchInflight = new Map();
const detailCache = new Map();
const detailInflight = new Map();

/**
 * Construye cabeceras completas de navegador Chrome para navegación HTML.
 */
function htmlHeaders(referer = `${preferredOrigin}/`, cookies = '', isSameOrigin = true) {
    return {
        'User-Agent': UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
        'sec-ch-ua': SEC_CH_UA,
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': '"Windows"',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': isSameOrigin ? 'same-origin' : 'none',
        'Sec-Fetch-User': '?1',
        'Upgrade-Insecure-Requests': '1',
        'Referer': referer,
        ...(cookies ? { 'Cookie': cookies } : {}),
    };
}

/**
 * Extrae cookies del header Set-Cookie (compatible con axios y undici Fetch).
 */
function extractSetCookieArray(headers) {
    if (!headers) return [];
    if (typeof headers.getSetCookie === 'function') return headers.getSetCookie();
    const raw = headers['set-cookie'] ?? headers.get?.('set-cookie');
    if (!raw) return [];
    return Array.isArray(raw) ? raw : [raw];
}

/**
 * Normaliza headers set-cookie en string `k=v; k2=v2`.
 */
function parseCookies(response) {
    const arr = extractSetCookieArray(response?.headers);
    return arr.map(c => String(c).split(';')[0]).filter(Boolean).join('; ');
}

function storeCookies(origin, headers) {
    const list = extractSetCookieArray(headers);
    if (!list.length) return;
    let map = cookieJar.get(origin);
    if (!map) {
        map = new Map();
        cookieJar.set(origin, map);
    }
    for (const raw of list) {
        const pair = String(raw).split(';')[0]?.trim();
        const eqIdx = pair.indexOf('=');
        if (eqIdx > 0) {
            const name = pair.slice(0, eqIdx).trim();
            const val = pair.slice(eqIdx + 1).trim();
            if (name && val && val.toLowerCase() !== 'deleted') {
                map.set(name, val);
            }
        }
    }
}

function getMergedCookieHeader(origin, explicitCookies = '') {
    const merged = new Map();
    const stored = cookieJar.get(origin);
    if (stored) {
        for (const [k, v] of stored.entries()) merged.set(k, v);
    }
    if (explicitCookies) {
        for (const part of String(explicitCookies).split(';')) {
            const trimmed = part.trim();
            const eqIdx = trimmed.indexOf('=');
            if (eqIdx > 0) merged.set(trimmed.slice(0, eqIdx).trim(), trimmed.slice(eqIdx + 1).trim());
        }
    }
    if (merged.size === 0) return '';
    return Array.from(merged.entries()).map(([k, v]) => `${k}=${v}`).join('; ');
}

function getXsrfFromCookies(cookieStr) {
    const m = String(cookieStr || '').match(/(?:^|;\s*)XSRF-TOKEN=([^;]+)/);
    if (!m?.[1]) return '';
    try { return decodeURIComponent(m[1]); } catch { return m[1]; }
}

/**
 * Genera las cabeceras AJAX completas para endpoints Laravel de JKAnime.
 */
function ajaxHeaders(slug, cookies, origin = preferredOrigin) {
    const mergedCookies = getMergedCookieHeader(origin, cookies);
    const xsrf = getXsrfFromCookies(mergedCookies);
    return {
        'User-Agent': UA,
        'Content-Type': 'application/x-www-form-urlencoded; charset=UTF-8',
        'Accept': 'application/json, text/javascript, */*; q=0.01',
        'Accept-Language': 'es-ES,es;q=0.9,en-US;q=0.8,en;q=0.7',
        'sec-ch-ua': SEC_CH_UA,
        'sec-ch-ua-mobile': '?0',
        'sec-ch-ua-platform': '"Windows"',
        'X-Requested-With': 'XMLHttpRequest',
        ...(xsrf ? { 'X-XSRF-TOKEN': xsrf } : {}),
        'Origin': origin,
        'Referer': `${origin}/${slug}/`,
        'Sec-Fetch-Dest': 'empty',
        'Sec-Fetch-Mode': 'cors',
        'Sec-Fetch-Site': 'same-origin',
        ...(mergedCookies ? { 'Cookie': mergedCookies } : {}),
    };
}

/**
 * Detecta si una respuesta HTTP / error corresponde a bloqueo WAF / Cloudflare (403/429/challenge).
 */
function isBlockedError(err, status = 0, body = '', headers = null) {
    const code = Number(status || err?.response?.status || 0);
    if (code === 403 || code === 429) return true;
    const cfMitigated = headers?.get?.('cf-mitigated') || headers?.['cf-mitigated'] || err?.response?.headers?.['cf-mitigated'] || '';
    if (String(cfMitigated).toLowerCase().includes('challenge')) return true;
    const html = String(body || err?.response?.data || '');
    return /just a moment|cf-browser-verification|cf-chl|attention required! \| cloudflare|enable javascript and cookies/i.test(html);
}

/**
 * Desempaqueta scripts Dean Edwards `eval(function(p,a,c,k,e,d){...})` sin usar eval().
 */
function unpackDeanEdwards(packed) {
    const m = String(packed || '').match(
        /eval\(function\(p,a,c,k,e,[dr]\)\{[\s\S]*?\}\('([\s\S]*?)',\s*(\d+)\s*,\s*(\d+)\s*,\s*'([\s\S]*?)'\.split\('\|'\)/
    );
    if (!m) return '';
    const p = m[1];
    const a = parseInt(m[2], 10);
    let c = parseInt(m[3], 10);
    const k = m[4].split('|');
    const encode = (num) => {
        const first = num < a ? '' : encode(Math.floor(num / a));
        const rem = num % a;
        return first + (rem > 35 ? String.fromCharCode(rem + 29) : rem.toString(36));
    };
    const dict = {};
    while (c--) dict[encode(c)] = k[c] || encode(c);
    return p.replace(/\b\w+\b/g, w => dict[w] ?? w);
}

function getOrderedOrigins(urlOrHint = '') {
    let hintedOrigin = '';
    try {
        if (urlOrHint && /^https?:\/\//i.test(urlOrHint)) {
            hintedOrigin = new URL(urlOrHint).origin;
        }
    } catch {}
    const ordered = [hintedOrigin, preferredOrigin, ...JK_ORIGINS].filter(Boolean);
    return [...new Set(ordered)];
}

function extractPathAndQuery(urlOrPath) {
    if (!urlOrPath.startsWith('http')) {
        return urlOrPath.startsWith('/') ? urlOrPath : `/${urlOrPath}`;
    }
    const u = new URL(urlOrPath);
    return `${u.pathname}${u.search}`;
}

function rewriteOrigin(url, origin) {
    if (!url) return '';
    if (url.startsWith('/')) return `${origin}${url}`;
    try {
        const u = new URL(url);
        if (JK_ORIGINS.some(o => new URL(o).hostname === u.hostname)) {
            const target = new URL(origin);
            u.protocol = target.protocol;
            u.host = target.host;
            return u.toString();
        }
    } catch {}
    return url;
}

/**
 * Ejecuta una petición HTTP/2 con Undici (con respaldo HTTP/1.1 axios), persistencia de cookies
 * y failover automático entre espejos oficiales (jkanime.net <-> jkanime.org).
 */
async function singleOriginRequest(fullUrl, origin, { method = 'GET', body = undefined, headers = {}, timeout = HTTP_TIMEOUT } = {}) {
    try {
        const res = await undiciFetch(fullUrl, {
            method,
            headers,
            body,
            dispatcher: h2Dispatcher,
            redirect: 'follow',
            signal: AbortSignal.timeout(timeout),
        });
        storeCookies(origin, res.headers);
        const text = await res.text();
        if (isBlockedError(null, res.status, text, res.headers)) {
            return { ok: false, blocked: true, status: res.status || 403, data: text, url: res.url || fullUrl, origin, error: `HTTP ${res.status || 403}` };
        }
        return {
            ok: res.ok,
            blocked: false,
            status: res.status,
            data: text,
            url: res.url || fullUrl,
            origin,
            cookies: parseCookies(res),
            error: res.ok ? null : `HTTP ${res.status}`,
        };
    } catch (uErr) {
        try {
            const axRes = await axios({
                method,
                url: fullUrl,
                data: body,
                headers,
                timeout,
                validateStatus: () => true,
            });
            storeCookies(origin, axRes.headers);
            const text = typeof axRes.data === 'string' ? axRes.data : JSON.stringify(axRes.data ?? '');
            if (isBlockedError(null, axRes.status, text, axRes.headers)) {
                return { ok: false, blocked: true, status: axRes.status || 403, data: text, url: fullUrl, origin, error: `HTTP ${axRes.status || 403}` };
            }
            const ok = axRes.status >= 200 && axRes.status < 400;
            return {
                ok,
                blocked: false,
                status: axRes.status,
                data: typeof axRes.data === 'object' ? axRes.data : text,
                url: fullUrl,
                origin,
                cookies: parseCookies(axRes),
                error: ok ? null : `HTTP ${axRes.status}`,
            };
        } catch (axErr) {
            const status = axErr?.response?.status || 0;
            const blocked = isBlockedError(axErr, status);
            return { ok: false, blocked, status, data: '', url: fullUrl, origin, error: axErr?.message || uErr?.message || 'Error de red' };
        }
    }
}

async function ensureOriginSession(origin) {
    const last = warmupAt.get(origin) || 0;
    const hasCookies = (cookieJar.get(origin)?.size || 0) > 0;
    if (hasCookies && Date.now() - last < WARMUP_TTL_MS) return true;
    if (Date.now() - last < 60_000 && !hasCookies) return false;
    if (warmupInflight.has(origin)) return warmupInflight.get(origin);

    const p = (async () => {
        const res = await singleOriginRequest(`${origin}/`, origin, {
            method: 'GET',
            headers: htmlHeaders(`${origin}/`, getMergedCookieHeader(origin), false),
            timeout: 10_000,
        });
        warmupAt.set(origin, Date.now());
        return res.ok && !res.blocked;
    })().finally(() => warmupInflight.delete(origin));

    warmupInflight.set(origin, p);
    return p;
}

async function jkHttp(urlOrPath, { method = 'GET', body = undefined, extraHeaders = {}, cookies = '', referer = '', isAjax = false, slug = '', warmup = true, timeout = HTTP_TIMEOUT } = {}) {
    const origins = getOrderedOrigins(urlOrPath);
    const pathAndQuery = extractPathAndQuery(urlOrPath);
    let lastRes = { ok: false, blocked: false, status: 0, data: '', url: urlOrPath, origin: origins[0], error: 'Sin respuesta' };

    for (const origin of origins) {
        if (warmup && pathAndQuery !== '/') {
            const warmed = await ensureOriginSession(origin).catch(() => false);
            if (!warmed && warmupAt.get(origin)) {
                // Si el propio root devolvió 403/challenge, pasar rápido al siguiente espejo
                const jarEmpty = (cookieJar.get(origin)?.size || 0) === 0;
                if (jarEmpty) {
                    lastRes = { ok: false, blocked: true, status: 403, data: '', url: `${origin}${pathAndQuery}`, origin, error: `HTTP 403 en ${origin}` };
                    continue;
                }
            }
        }

        const mergedCookies = getMergedCookieHeader(origin, cookies);
        const targetUrl = `${origin}${pathAndQuery}`;
        const hdrs = isAjax
            ? { ...ajaxHeaders(slug, mergedCookies, origin), ...extraHeaders }
            : { ...htmlHeaders(referer || `${origin}/`, mergedCookies, true), ...extraHeaders };

        const res = await singleOriginRequest(targetUrl, origin, { method, body, headers: hdrs, timeout });
        lastRes = res;

        if (res.ok && !res.blocked) {
            preferredOrigin = origin;
            return res;
        }

        // Ante 404 real de anime/página inexistente, no reintentar otro espejo ni marcar como bloqueo
        if (!res.blocked && res.status === 404) {
            return res;
        }
    }

    return lastRes;
}

function parseSearchResultsHtml(html, origin = preferredOrigin) {
    const $ = cheerio.load(html);
    const results = [];
    const seen = new Set();

    $('.anime__item').each((_, el) => {
        const a = $(el).find('a').first();
        const rawLink = a.attr('href') || '';
        const link = rewriteOrigin(
            rawLink.startsWith('http') ? rawLink : `${origin}${rawLink.startsWith('/') ? '' : '/'}${rawLink}`,
            origin
        );
        const rawImg = $(el).find('.anime__item__pic').attr('data-setbg')
            || $(el).find('img').first().attr('src')
            || '';
        const img = rawImg && !rawImg.startsWith('http') ? `${origin}${rawImg.startsWith('/') ? '' : '/'}${rawImg}` : rawImg;
        const title = $(el).find('h5 a, h5, .title').first().text().trim();
        const type = $(el).find('.anime__item__text li.anime').text().trim();
        const status = $(el).find('.anime__item__text ul li').first().text().trim();

        if (title && link && !seen.has(link)) {
            seen.add(link);
            results.push({ title, link, img, type, status });
        }
    });

    return results;
}

/**
 * Busca animes en JKAnime devolviendo estado (para distinguir 0 resultados vs bloqueo HTTP 403).
 * Deduplica peticiones concurrentes y reintenta variantes limpias / Romaji si 0 resultados.
 */
async function searchWithStatus(query, { allowVariants = true } = {}) {
    const trimmed = String(query || '').trim();
    if (!trimmed) return { source: 'jkanime', results: [], blocked: false };

    const cacheKey = `${trimmed.toLowerCase()}|${allowVariants ? 1 : 0}`;
    const cached = searchCache.get(cacheKey);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
    }
    if (searchInflight.has(cacheKey)) {
        return searchInflight.get(cacheKey);
    }

    const run = (async () => {
        const variants = allowVariants ? buildSearchQueryVariants(trimmed) : [trimmed];
        let blockedRes = null;

        for (const q of variants) {
            const res = await jkHttp(`/buscar/?q=${encodeURIComponent(q)}`, {
                timeout: HTTP_TIMEOUT,
            });
            if (res.blocked) {
                blockedRes = res;
                break;
            }
            if (!res.ok) continue;
            const results = parseSearchResultsHtml(String(res.data || ''), res.origin);
            if (results.length > 0) {
                const val = { source: 'jkanime', results, blocked: false, matchedQuery: q };
                searchCache.set(cacheKey, { value: val, expiresAt: Date.now() + CACHE_TTL_MS });
                return val;
            }
        }

        if (blockedRes) {
            return {
                source: 'jkanime',
                results: [],
                blocked: true,
                status: blockedRes.status || 403,
                error: 'JKAnime bloqueó la solicitud (Cloudflare HTTP 403).',
            };
        }

        // Si JKAnime respondió 200 sin resultados, intentar alias Romaji vía AniList
        if (allowVariants) {
            const romajiTerms = await lookupAniListRomaji(trimmed);
            for (const term of romajiTerms.slice(0, 3)) {
                if (variants.some(v => v.toLowerCase() === term.toLowerCase())) continue;
                const res = await jkHttp(`/buscar/?q=${encodeURIComponent(term)}`, { timeout: HTTP_TIMEOUT });
                if (res.blocked) {
                    return {
                        source: 'jkanime',
                        results: [],
                        blocked: true,
                        status: res.status || 403,
                        error: 'JKAnime bloqueó la solicitud (Cloudflare HTTP 403).',
                    };
                }
                if (!res.ok) continue;
                const results = parseSearchResultsHtml(String(res.data || ''), res.origin);
                if (results.length > 0) {
                    const val = { source: 'jkanime', results, blocked: false, matchedQuery: term };
                    searchCache.set(cacheKey, { value: val, expiresAt: Date.now() + CACHE_TTL_MS });
                    return val;
                }
            }
        }

        return { source: 'jkanime', results: [], blocked: false };
    })().finally(() => searchInflight.delete(cacheKey));

    searchInflight.set(cacheKey, run);
    return run;
}

/**
 * Busca animes en JKAnime (firma array compatible con otros plugins).
 */
async function search(query) {
    const out = await searchWithStatus(query);
    return out.results;
}

/**
 * Extrae animeId, slug, csrfToken, cookies, título, descripción e imagen de un anime.
 */
async function detail(url) {
    let normalizedUrl = String(url || '').trim();
    if (!normalizedUrl.endsWith('/')) normalizedUrl += '/';

    const cached = detailCache.get(normalizedUrl);
    if (cached && cached.expiresAt > Date.now()) {
        return cached.value;
    }
    if (detailInflight.has(normalizedUrl)) {
        return detailInflight.get(normalizedUrl);
    }

    const run = (async () => {
        try {
            const res = await jkHttp(normalizedUrl, { timeout: HTTP_TIMEOUT });
            if (res.blocked) {
                return { error: `JKAnime bloqueó la solicitud (HTTP ${res.status || 403})`, blocked: true, status: res.status || 403 };
            }
            if (!res.ok) {
                return { error: res.error || `HTTP ${res.status}`, blocked: false, status: res.status };
            }

            const data = String(res.data || '');
            const cookies = getMergedCookieHeader(res.origin, res.cookies);
            const $ = cheerio.load(data);

            const slug = new URL(res.url || normalizedUrl).pathname.replace(/^\/|\/$/g, '');

            const ogTitle = $('meta[property="og:title"]').attr('content')
                ?.replace(/ - anime.*$/i, '').replace(/ online JkAnime.*$/i, '').trim() || '';
            const h3Title = $('.anime_info h3').first().text().trim()
                || $('.anime__details__content h3').first().text().trim()
                || $('section h3').first().text().trim()
                || '';
            const title = ogTitle || h3Title;

            const description = $('p.scroll').text().trim() ||
                                $('meta[name="description"]').attr('content')?.trim() || '';

            const cover = $('meta[property="og:image"]').attr('content') ||
                          $('.anime_pic img').attr('src') || '';

            const genres = [];
            $('ul li').each((_, el) => {
                const label = $(el).find('span').text().trim().toLowerCase();
                if (label === 'generos:' || label === 'géneros:') {
                    $(el).find('a').each((__, a) => genres.push($(a).text().trim()));
                }
            });
            const uniqueGenres = [...new Set(genres.filter(Boolean))];

            let statusText = '';
            let episodeCount = 0;
            $('ul li').each((_, el) => {
                const span = $(el).find('span').text().trim().toLowerCase();
                if (span === 'estado:') {
                    statusText = $(el).find('.enemision').text().trim() || $(el).text().replace(/estado:/i, '').trim();
                }
                if (span === 'episodios:') {
                    const epRaw = $(el).text().replace(/episodios:/i, '').trim();
                    episodeCount = parseInt(epRaw, 10) || 0;
                }
            });

            const animeId = $('#guardar-anime').attr('data-anime') || '';
            const csrfToken = $('meta[name="csrf-token"]').attr('content') || '';

            let latestEp = episodeCount;
            if (latestEp <= 0 && animeId) {
                const detected = await getLatestEpisodeNumber(animeId, slug, csrfToken, cookies).catch(() => null);
                if (detected && detected > 0) latestEp = detected;
            }

            const out = {
                title,
                description,
                cover,
                genres: uniqueGenres,
                status: statusText,
                total: episodeCount,
                latestEp,
                animeId,
                slug,
                csrfToken,
                cookies,
                origin: res.origin,
                blocked: false,
            };
            detailCache.set(normalizedUrl, { value: out, expiresAt: Date.now() + CACHE_TTL_MS });
            return out;
        } catch (err) {
            const status = err?.response?.status || 0;
            return { error: err.message, blocked: isBlockedError(err, status), status };
        }
    })().finally(() => detailInflight.delete(normalizedUrl));

    detailInflight.set(normalizedUrl, run);
    return run;
}

async function jkAjaxPost(path, slug, csrfToken, cookies = '') {
    const body = new URLSearchParams({ _token: csrfToken }).toString();
    const res = await jkHttp(path, {
        method: 'POST',
        body,
        cookies,
        slug,
        isAjax: true,
        warmup: false,
        timeout: HTTP_TIMEOUT,
    });
    if (!res.ok || res.blocked) return null;
    if (typeof res.data === 'object') return { json: res.data, origin: res.origin };
    try {
        return { json: JSON.parse(String(res.data || '')), origin: res.origin };
    } catch {
        return null;
    }
}

/**
 * Busca un episodio específico por número usando el endpoint search_episode de JKAnime.
 */
async function findEpisode(animeId, epNumber, slug, csrfToken, cookies = '') {
    const origin = preferredOrigin;
    try {
        if (animeId && csrfToken) {
            const res = await jkAjaxPost(`/ajax/search_episode/${animeId}/${epNumber}`, slug, csrfToken, cookies);
            const data = res?.json;
            const activeOrigin = res?.origin || origin;
            if (Array.isArray(data) && data.length > 0) {
                const ep = data.find(e => String(e.number) === String(epNumber)) || data[0];
                const img = ep.image
                    ? (ep.image.startsWith('http') ? ep.image : `https://cdn.jkdesa.com/assets/images/animes/video/image_thumb/${ep.image}`)
                    : '';
                return {
                    ep: String(ep.number),
                    link: `${activeOrigin}/${slug}/${ep.number}/`,
                    img,
                    id: ep.id,
                };
            }
        }
    } catch (err) {
        console.error(`[jkanime] findEpisode ${epNumber} error:`, err.message);
    }
    return {
        ep: String(epNumber),
        link: `${origin}/${slug}/${epNumber}/`,
        img: '',
    };
}

/**
 * Obtiene un rango de episodios usando paginación AJAX.
 */
async function fetchEpisodes(animeId, slug, csrfToken, cookies = '', maxEps = 100) {
    const episodes = [];
    let page = 1;
    let hasMore = true;
    const PER_PAGE = 16;

    while (hasMore && (maxEps === 0 || episodes.length < maxEps)) {
        try {
            const res = await jkAjaxPost(`/ajax/episodes/${animeId}/${page}`, slug, csrfToken, cookies);
            const data = res?.json;
            const activeOrigin = res?.origin || preferredOrigin;

            if (!data?.data || data.data.length === 0) {
                hasMore = false;
                break;
            }

            for (const ep of data.data) {
                const img = ep.image
                    ? (ep.image.startsWith('http') ? ep.image : `https://cdn.jkdesa.com/assets/images/animes/video/image_thumb/${ep.image}`)
                    : '';

                episodes.push({
                    ep: String(ep.number),
                    link: `${activeOrigin}/${slug}/${ep.number}/`,
                    img,
                    id: ep.id,
                });
            }

            const total = data.total || 0;
            if (data.data.length < PER_PAGE || episodes.length >= total) {
                hasMore = false;
            } else {
                page++;
            }
        } catch (err) {
            console.error(`[jkanime] fetchEpisodes page ${page} error:`, err.message);
            hasMore = false;
        }
    }

    episodes.sort((a, b) => parseFloat(a.ep) - parseFloat(b.ep));
    return episodes;
}

/**
 * Obtiene todos los links de servidores disponibles para un episodio de JKAnime.
 */
async function getMediafireLinks(episodeUrl) {
    try {
        if (!episodeUrl.endsWith('/')) episodeUrl += '/';

        const res = await jkHttp(episodeUrl, { timeout: HTTP_TIMEOUT });
        if (res.blocked) {
            return {
                error: `JKAnime bloqueó el episodio (HTTP ${res.status || 403})`,
                blocked: true,
                status: res.status || 403,
                mediafireLinks: [],
                megaLinks: [],
                streamLinks: [],
                allServers: [],
            };
        }
        if (!res.ok) {
            return {
                error: res.error || `HTTP ${res.status}`,
                blocked: false,
                status: res.status,
                mediafireLinks: [],
                megaLinks: [],
                streamLinks: [],
                allServers: [],
            };
        }

        const data = String(res.data || '');
        const serversMatch = data.match(/var\s+servers\s*=\s*(\[[\s\S]*?\]);/);
        if (!serversMatch) {
            return {
                error: 'No se encontró el array de servidores en la página del episodio.',
                blocked: false,
                mediafireLinks: [],
                megaLinks: [],
                streamLinks: [],
                allServers: [],
            };
        }

        let servers = [];
        try {
            servers = JSON.parse(serversMatch[1]);
        } catch (e) {
            return {
                error: 'Error al parsear los servidores: ' + e.message,
                blocked: false,
                mediafireLinks: [],
                megaLinks: [],
                streamLinks: [],
                allServers: [],
            };
        }

        const mediafireLinks = [];
        const megaLinks = [];
        const streamLinks = [];
        const allServers = [];

        for (const s of servers) {
            if (!s.remote) continue;

            let decodedUrl = '';
            try {
                decodedUrl = Buffer.from(s.remote, 'base64').toString('utf8').trim();
                const nameLower = String(s.server || '').toLowerCase();
                if (nameLower === 'mega') {
                    decodedUrl = normalizeMegaUrl(decodedUrl);
                } else if (nameLower === 'mediafire' && decodedUrl.startsWith('http://')) {
                    decodedUrl = decodedUrl.replace(/^http:\/\//i, 'https://');
                }
            } catch {
                continue;
            }

            if (!decodedUrl) continue;

            const nameLower = String(s.server || '').toLowerCase().trim();
            const item = {
                server: s.server,
                serverKey: nameLower,
                url: decodedUrl,
                size: s.size || 'desconocido',
                lang: s.lang,
            };
            allServers.push(item);

            if (nameLower === 'mediafire') {
                mediafireLinks.push({ url: decodedUrl, size: item.size });
            } else if (nameLower === 'mega') {
                megaLinks.push({ url: decodedUrl, size: item.size });
            } else {
                streamLinks.push(item);
            }
        }

        return { mediafireLinks, megaLinks, streamLinks, allServers, blocked: false };
    } catch (err) {
        const status = err?.response?.status || 0;
        return {
            error: err.message,
            blocked: isBlockedError(err, status),
            status,
            mediafireLinks: [],
            megaLinks: [],
            streamLinks: [],
            allServers: [],
        };
    }
}

/**
 * Obtiene el enlace directo de descarga y metadatos de un link de Mediafire.
 */
async function scrapeMediafire(mfUrl) {
    const res = await undiciFetch(mfUrl, {
        dispatcher: h2Dispatcher,
        headers: {
            'User-Agent': UA,
            'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
            'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
        },
        redirect: 'follow',
        signal: AbortSignal.timeout(HTTP_TIMEOUT),
    });

    if (!res.ok) {
        throw new Error(`Mediafire respondió con error HTTP ${res.status}`);
    }

    const html = await res.text();
    const rawCookies = extractSetCookieArray(res.headers);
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
        if (dlMatch?.[1] && /^https?:\/\//i.test(dlMatch[1])) {
            dlUrl = dlMatch[1];
        }
    }

    if (!dlUrl) {
        throw new Error('No se encontró el botón de descarga en MediaFire.\nEl archivo puede ser privado o el link inválido.');
    }
    dlUrl = dlUrl.replace(/&amp;/g, '&');

    const nameMatch = html.match(/<div[^>]+class="[^"]*filename[^"]*"[^>]*>([^<]+)</)
        || html.match(/<title>Download\s+([^|<]+)/);
    const rawName = nameMatch?.[1]?.trim() || decodeURIComponent(mfUrl.split('/').filter(Boolean).pop() || 'archivo');
    const filename = rawName.replace(/\s+/g, ' ').trim();

    let sizeMatch = null;
    const dlBtn = html.match(/id="downloadButton"[^>]*>([\s\S]*?)<\/a>/i);
    if (dlBtn) sizeMatch = dlBtn[1].match(/(\d+[.,]?\d*)\s*(GB|MB|KB)/i);
    if (!sizeMatch) {
        const details = html.match(/<ul[^>]*class="[^"]*details[^"]*"[^>]*>([\s\S]*?)<\/ul>/i);
        if (details) sizeMatch = details[1].match(/(\d+[.,]?\d*)\s*(GB|MB|KB)/i);
    }
    if (!sizeMatch) {
        sizeMatch = html.match(/Download[\s\S]*?\(\s*(\d+[.,]?\d*)\s*(GB|MB|KB)\s*\)/i);
    }

    const filesize = sizeMatch ? `${sizeMatch[1]} ${sizeMatch[2].toUpperCase()}` : 'desconocido';
    const sizeNum = parseFloat((sizeMatch?.[1] || '0').replace(',', '.'));
    const unit = sizeMatch?.[2]?.toUpperCase();
    const sizeMB = unit === 'GB' ? sizeNum * 1024
        : unit === 'KB' ? sizeNum / 1024
        : sizeNum;

    return { dl: dlUrl, filename, filesize, sizeMB, cookies };
}

/**
 * Resuelve embed de Mp4upload (<video src="..."> o JWPlayer).
 */
async function resolveMp4upload(url) {
    try {
        const embedUrl = String(url || '').replace(
            /^(https?:\/\/(?:www\.)?mp4upload\.com\/)(?!embed-)([a-z0-9]+)(\.html)?$/i,
            '$1embed-$2.html'
        );
        const res = await fetch(embedUrl, {
            headers: { 'User-Agent': UA, 'Referer': 'https://www.mp4upload.com/' },
            redirect: 'follow',
            signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) return null;
        const html = await res.text();
        const m =
            html.match(/<video[^>]+src=["'](https?:\/\/[^"']+)["']/i) ||
            html.match(/player\.src\(\s*["'](https?:\/\/[^"']+)["']/i) ||
            html.match(/"file"\s*:\s*"(https?:\/\/[^"]+\.(?:mp4|mkv|webm)[^"]*)"/i) ||
            html.match(/file\s*:\s*["'](https?:\/\/[^"']+\.(?:mp4|mkv|webm)[^"']*)["']/i);
        if (!m?.[1]) return null;
        return {
            url: m[1].replace(/&amp;/g, '&'),
            headers: { 'User-Agent': UA, 'Referer': 'https://www.mp4upload.com/' },
        };
    } catch {
        return null;
    }
}

/**
 * Resuelve embed/viewer de Streamtape decodificando `.substring(n)` encadenados en pure JS.
 */
async function resolveStreamtape(url) {
    try {
        const pageUrl = String(url || '').replace('/e/', '/v/');
        const res = await fetch(pageUrl, {
            headers: { 'User-Agent': UA, 'Referer': 'https://streamtape.com/' },
            redirect: 'follow',
            signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) return null;
        const html = await res.text();
        const m =
            html.match(/getElementById\(['"](?:norobotlink|captchalink)['"]\)\.innerHTML\s*=\s*['"]([^'"]+)['"]\s*\+\s*\(\s*['"]([^'"]+)['"]\s*\)((?:\.substring\(\d+\))+)/) ||
            html.match(/innerHTML\s*=\s*['"](\/\/streamtape\.[^'"]*)['"]\s*\+\s*\(\s*['"]([^'"]+)['"]\s*\)((?:\.substring\(\d+\))+)/);
        if (m) {
            const prefix = m[1].replace(/^\/\//, '');
            let tail = m[2];
            for (const sub of m[3].matchAll(/\.substring\((\d+)\)/g)) {
                tail = tail.substring(parseInt(sub[1], 10));
            }
            return {
                url: `https://${prefix}${tail}&stream=1`,
                headers: { 'User-Agent': UA, 'Referer': 'https://streamtape.com/' },
            };
        }
        const alt = html.match(/id="norobotlink"[^>]*href="([^"]+)"/)
            || html.match(/href="(https?:\/\/streamtape\.com\/get_video[^"]+)"/);
        if (alt?.[1]) {
            return {
                url: alt[1].replace(/&amp;/g, '&'),
                headers: { 'User-Agent': UA, 'Referer': 'https://streamtape.com/' },
            };
        }
        return null;
    } catch {
        return null;
    }
}

/**
 * Resuelve embed de Mixdrop (mxdrop.click / mixdrop.*) desempaquetando p,a,c,k,e,d sin eval().
 */
async function resolveMixdrop(url) {
    try {
        const embedUrl = String(url || '').replace('/f/', '/e/');
        const res = await fetch(embedUrl, {
            headers: { 'User-Agent': UA, 'Referer': `${preferredOrigin}/` },
            redirect: 'follow',
            signal: AbortSignal.timeout(12_000),
        });
        if (!res.ok) return null;
        const html = await res.text();
        const unpacked = unpackDeanEdwards(html);
        const target = unpacked || html;
        const m = target.match(/wurl\s*=\s*["']([^"']+)["']/)
            || target.match(/vsrc[^=]*=\s*["']([^"']+)["']/);
        if (!m?.[1]) return null;
        const dl = m[1].startsWith('//') ? `https:${m[1]}` : m[1];
        if (!/^https?:\/\//i.test(dl)) return null;
        return {
            url: dl,
            headers: { 'User-Agent': UA, 'Referer': `${new URL(res.url).origin}/` },
        };
    } catch {
        return null;
    }
}

/**
 * Resuelve un objeto servidor (`mp4upload`, `streamtape`, `mixdrop`, `yourupload`, `okru`) a `{ url, headers }`.
 */
async function resolveMirror(serverObj) {
    const key = String(serverObj?.serverKey || serverObj?.server || '').toLowerCase().trim();
    const url = serverObj?.url;
    if (!key || !url || /\/(?:embed-)?undef(?:\.html)?$/i.test(url)) return null;

    if (key.includes('mp4upload')) return await resolveMp4upload(url);
    if (key.includes('streamtape')) return await resolveStreamtape(url);
    if (key.includes('mixdrop')) return await resolveMixdrop(url);
    if (key.includes('yourupload')) {
        const direct = await resolveYourUpload(url);
        return direct ? { url: direct, headers: { 'User-Agent': UA, 'Referer': url } } : null;
    }
    if (key === 'okru' || key === 'ok.ru') {
        const direct = await resolveOkru(url);
        return direct ? { url: direct, headers: { 'User-Agent': UA, 'Referer': url } } : null;
    }
    return null;
}

/**
 * Obtiene el número del último episodio disponible en JKAnime.
 */
async function getLatestEpisodeNumber(animeId, slug, csrfToken, cookies = '') {
    try {
        if (animeId && csrfToken) {
            const firstRes = await jkAjaxPost(`/ajax/episodes/${animeId}/1`, slug, csrfToken, cookies);
            const data = firstRes?.json;
            if (data?.data && data.data.length > 0) {
                let targetData = data.data;
                if (data.last_page && data.last_page > 1) {
                    const lastRes = await jkAjaxPost(`/ajax/episodes/${animeId}/${data.last_page}`, slug, csrfToken, cookies);
                    if (lastRes?.json?.data?.length > 0) targetData = lastRes.json.data;
                }
                const nums = targetData.map(e => parseFloat(e.number)).filter(n => !isNaN(n) && n > 0);
                if (nums.length > 0) return Math.max(...nums);
                if (typeof data.total === 'number' && data.total > 0) return data.total;
            }
        }
    } catch (err) {
        console.warn('[JKAnime Auto] Metodo AJAX fallo:', err.message);
    }

    try {
        const res = await jkHttp(`/${slug}/`, { timeout: 10_000 });
        if (!res.ok || res.blocked) return null;
        const $ = cheerio.load(String(res.data || ''));
        const epNums = [];

        const epLinkRegex = new RegExp('/' + slug.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '/(\\d+(?:\\.\\d+)?)/');
        $('a[href], .capitulos-list a, .anime__episodes a, .ep-item a, #episodes-list a').each((_, el) => {
            const href = $(el).attr('href') || '';
            const m = href.match(epLinkRegex);
            if (m) epNums.push(parseFloat(m[1]));
        });

        if (epNums.length > 0) {
            const result = Math.max(...epNums.filter(n => !isNaN(n) && n > 0));
            if (result > 0) return result;
        }

        const rangeNums = [];
        $('select option, .bloques-paginado a, .paginas a').each((_, el) => {
            const txt = ($(el).text() + ' ' + ($(el).attr('value') || '')).trim();
            const rangeMatch = txt.match(/(\d+)\s*[-]\s*(\d+)/);
            if (rangeMatch) rangeNums.push(parseInt(rangeMatch[1], 10), parseInt(rangeMatch[2], 10));
        });
        $('input[data-cap-final], input[name="cap-final"]').each((_, el) => {
            const val = parseInt($(el).attr('value') || $(el).attr('data-cap-final') || '0', 10);
            if (val > 0) rangeNums.push(val);
        });

        if (rangeNums.length > 0) {
            const result = Math.max(...rangeNums.filter(n => !isNaN(n) && n > 0));
            if (result > 0) return result;
        }
    } catch (err) {
        console.warn('[JKAnime Auto] Metodo HTML scraping fallo:', err.message);
    }

    return null;
}

/**
 * Obtiene los últimos episodios agregados en la página principal de JKAnime.
 */
async function getLatestReleases() {
    try {
        const res = await jkHttp('/', { timeout: HTTP_TIMEOUT });
        if (!res.ok || res.blocked) return [];
        const origin = res.origin || preferredOrigin;
        const $ = cheerio.load(String(res.data || ''));
        const results = [];

        $('.dir1 .card').each((_, el) => {
            const a = $(el).find('a').first();
            const rawLink = a.attr('href') || '';
            const link = rawLink.startsWith('http') ? rawLink : origin + rawLink;

            const verMatch = rawLink.match(/\/([^/]+)\/(\d+(?:\.\d+)?)\/?$/);
            if (!verMatch) return;

            const slug = verMatch[1];
            const ep = verMatch[2];
            const title = $(el).find('h5.card-title, .card-title').text().trim();

            let cover = $(el).find('img.card-img-top').attr('data-animepic')
                      || $(el).find('img.card-img-top').attr('src') || '';
            if (cover && !cover.startsWith('http')) cover = origin + cover;

            if (title && slug && ep) {
                results.push({ title, ep, link, cover, slug });
            }
        });

        return results;
    } catch (err) {
        console.error('[jkanime] getLatestReleases error:', err.message);
        return [];
    }
}

export {
    JK_ORIGINS,
    search,
    searchWithStatus,
    detail,
    findEpisode,
    fetchEpisodes,
    getMediafireLinks,
    scrapeMediafire,
    resolveMirror,
    resolveMp4upload,
    resolveStreamtape,
    resolveMixdrop,
    resolveYourUpload,
    resolveOkru,
    normalizeMegaUrl,
    getLatestEpisodeNumber,
    getLatestReleases,
    buildSearchQueryVariants,
    lookupAniListRomaji,
};
