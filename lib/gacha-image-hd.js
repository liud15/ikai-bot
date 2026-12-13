import axios from 'axios';
import * as cheerio from 'cheerio';
import FormData from 'form-data';
import uploadToEvogb from './uploadImage.js';

const BROWSER_UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36';
const JIKAN_BASE = 'https://api.jikan.moe/v4';
const ANILIST_URL = 'https://graphql.anilist.co';
const JIKAN_COOLDOWN_MS = 5 * 60 * 1000;

let sharpPromise = null;
function getSharp() {
  if (!sharpPromise) {
    sharpPromise = import('sharp').then((m) => m.default || m).catch(() => null);
  }
  return sharpPromise;
}

const jikanState = {
  consecutiveFailures: 0,
  openUntil: 0,
  lastError: null,
};

const tagResolutionCache = new Map();
const anilistLookupCache = new Map();

export const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

export function normalizeKey(str) {
  return String(str || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

export const reverseWords = (str) => String(str || '').split(/\s+/).filter(Boolean).reverse().join(' ');
export const tokenSet = (str) => String(str || '').split(/\s+/).filter(Boolean).sort().join(' ');

export function mapGender(g) {
  if (!g) return 'desconocido';
  const lower = String(g).toLowerCase();
  if (lower === 'female' || lower === 'mujer') return 'Mujer';
  if (lower === 'male' || lower === 'hombre') return 'Hombre';
  return 'desconocido';
}

export function normalizeCharacterName(raw) {
  const cleaned = String(raw || '')
    .replace(/&quot;/g, '"')
    .replace(/&amp;/g, '&')
    .replace(/&#039;/g, "'")
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned) return '';
  if (cleaned.includes(',') && cleaned.split(',').length === 2) {
    const [last, first] = cleaned.split(',').map((s) => s.trim());
    if (first && last) return `${first} ${last}`;
  }
  return cleaned;
}

export function isValidImageUrl(url) {
  if (!url || typeof url !== 'string') return false;
  const lower = url.toLowerCase();
  const invalidPatterns = [
    'questionmark',
    'apple-touch-icon',
    'favicon',
    'default',
    'no_image',
    'no-image',
    'silhouette',
    'spacer',
  ];
  if (invalidPatterns.some((p) => lower.includes(p))) return false;
  return /^https?:\/\/.+\.(jpg|jpeg|png|webp|gif)(\?.*)?$/i.test(lower);
}

/**
 * Convierte URLs de miniatura de MyAnimeList (/r/WxH/images/...) a la URL CDN completa.
 */
export function upgradeMalImageUrl(url) {
  if (!url || typeof url !== 'string') return url;
  const m = url.match(/^(https?:\/\/cdn\.myanimelist\.net)\/r\/\d+x\d+\/(images\/characters\/[^?]+)/i);
  if (m) return `${m[1]}/${m[2]}`;
  return url.split('?')[0];
}

export function isLowResMalUrl(url) {
  return typeof url === 'string' && /cdn\.myanimelist\.net\/.*images\/characters\//i.test(url);
}

export function calcValueFromFavourites(favourites) {
  const fav = Number(favourites) || 0;
  if (fav >= 25000) return String(7000 + Math.floor(Math.random() * 2501));
  if (fav >= 10000) return String(4500 + Math.floor(Math.random() * 2401));
  if (fav >= 3000) return String(2400 + Math.floor(Math.random() * 1901));
  if (fav >= 500) return String(1200 + Math.floor(Math.random() * 1201));
  return String(500 + Math.floor(Math.random() * 1501));
}

export function getJikanCircuitStatus() {
  const now = Date.now();
  const open = now < jikanState.openUntil;
  return {
    open,
    cooldownRemainingSec: open ? Math.ceil((jikanState.openUntil - now) / 1000) : 0,
    consecutiveFailures: jikanState.consecutiveFailures,
    lastError: jikanState.lastError,
  };
}

function recordJikanFailure(reason) {
  jikanState.consecutiveFailures += 1;
  jikanState.lastError = reason;
  if (jikanState.consecutiveFailures >= 2) {
    jikanState.openUntil = Date.now() + JIKAN_COOLDOWN_MS;
  }
}

function recordJikanSuccess() {
  jikanState.consecutiveFailures = 0;
  jikanState.openUntil = 0;
  jikanState.lastError = null;
}

export function resetJikanCircuit() {
  recordJikanSuccess();
}

function getBestJikanImage(images) {
  if (!images) return null;
  const candidates = [
    images.webp?.large_image_url,
    images.jpg?.large_image_url,
    images.webp?.image_url,
    images.jpg?.image_url,
    images.webp?.small_image_url,
    images.jpg?.small_image_url,
  ];
  for (const raw of candidates) {
    const clean = upgradeMalImageUrl(raw);
    if (isValidImageUrl(clean)) return clean;
  }
  return null;
}

/**
 * Extrae imágenes de la galería oficial `/pics` de un personaje en MyAnimeList.
 */
export async function fetchMalGallery(malId, limit = 3) {
  try {
    const res = await fetch(`https://myanimelist.net/character/${malId}/pics`, {
      headers: { 'User-Agent': BROWSER_UA, 'Accept-Language': 'en-US,en;q=0.9' },
      signal: AbortSignal.timeout(10000),
    });
    if (!res.ok) return [];
    const html = await res.text();
    const $ = cheerio.load(html);
    const urls = [];
    const seen = new Set();
    $('a[href*="cdn.myanimelist.net/images/characters/"], img[src*="cdn.myanimelist.net/images/characters/"], img[data-src*="cdn.myanimelist.net/images/characters/"]').each((_, el) => {
      const candidate = $(el).attr('href') || $(el).attr('data-src') || $(el).attr('src') || '';
      const clean = upgradeMalImageUrl(candidate);
      if (isValidImageUrl(clean) && !seen.has(clean)) {
        seen.add(clean);
        urls.push(clean);
      }
    });
    return urls.slice(0, limit);
  } catch {
    return [];
  }
}

/**
 * Scraping directo a MyAnimeList con Cheerio (usado como fallback rápido cuando Jikan falla o está en cooldown).
 */
export async function fetchCharacterFromMAL(malId) {
  try {
    const res = await fetch(`https://myanimelist.net/character/${malId}`, {
      headers: {
        'User-Agent': BROWSER_UA,
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.7,es;q=0.5',
      },
      signal: AbortSignal.timeout(12000),
    });

    if (res.status === 404) return { skip: true, reason: '404 (MAL directo)' };
    if (res.status === 429) return { rateLimit: true, reason: 'HTTP 429 (MAL directo)' };
    if (!res.ok) return { skip: true, reason: `HTTP ${res.status} (MAL directo)` };

    const html = await res.text();
    if (/just a moment|cf-browser-verification|attention required! \| cloudflare/i.test(html)) {
      return { rateLimit: true, reason: 'Cloudflare (MAL directo)' };
    }

    const $ = cheerio.load(html);
    const name = normalizeCharacterName($('h1.title-name strong').first().text() || $('h1.title-name').first().text());
    if (!name) return { skip: true, reason: 'sin nombre (MAL directo)' };

    const rawImg = $('#content table td img.portrait-225x350').first().attr('data-src')
      || $('#content table td img.portrait-225x350').first().attr('src')
      || $('meta[property="og:image"]').attr('content')
      || html.match(/https:\/\/cdn\.myanimelist\.net\/images\/characters\/[^"'\s>]+/)?.[0]
      || '';
    const img = upgradeMalImageUrl(rawImg);
    if (!isValidImageUrl(img)) return { skip: true, reason: 'sin imagen válida (MAL directo)' };

    let source = '';
    const altSources = [];
    const pickSectionSource = (sectionLabel, selectorPrefix) => {
      const header = $('div.normal_header').filter((_, el) => $(el).text().includes(sectionLabel)).first();
      if (!header.length) return;
      const table = header.nextAll('table').first();
      table.find(`a[href*="${selectorPrefix}"]`).each((_, a) => {
        const title = $(a).text().trim();
        if (title) {
          if (!source) source = title;
          else if (!altSources.includes(title) && altSources.length < 3) altSources.push(title);
        }
      });
    };

    pickSectionSource('Animeography', '/anime/');
    if (!source) pickSectionSource('Mangaography', '/manga/');
    if (!source) return { skip: true, reason: 'sin anime/manga (MAL directo)' };

    const bodyText = $('#content').text();
    const genderMatch = bodyText.match(/Gender:\s*(Male|Female)/i);
    const gender = mapGender(genderMatch?.[1]);

    const nickMatch = html.match(/<span class="dark_text">Nicknames?:<\/span>([\s\S]*?)(?=<br\s*\/?>|<\/div>)/i);
    const aliases = nickMatch
      ? nickMatch[1].replace(/<[^>]+>/g, '').split(',').map((s) => s.trim()).filter(Boolean)
      : [];

    const favMatch = bodyText.match(/Member Favorites:\s*([\d,]+)/i);
    const favourites = favMatch ? parseInt(favMatch[1].replace(/,/g, ''), 10) : 0;

    return {
      ok: true,
      via: 'mal-html',
      char: {
        malId,
        name,
        gender,
        source,
        altSources,
        favourites,
        img,
        aliases,
      },
    };
  } catch (e) {
    return {
      skip: true,
      reason: `${e?.name === 'TimeoutError' ? 'timeout' : e.message} (MAL directo)`,
    };
  }
}

/**
 * Obtiene personaje por MAL ID usando Jikan API con circuit-breaker hacia MAL HTML directo.
 */
export async function fetchMalOrJikanCharacter(malId) {
  if (Date.now() < jikanState.openUntil) {
    return fetchCharacterFromMAL(malId);
  }

  try {
    const res = await fetch(`${JIKAN_BASE}/characters/${malId}/full`, {
      headers: { 'Accept': 'application/json', 'User-Agent': 'ikai-bot/2.0' },
      signal: AbortSignal.timeout(6500),
    });

    if (res.status === 404) {
      recordJikanSuccess();
      return { skip: true, reason: '404' };
    }
    if (res.status === 429) return { rateLimit: true, reason: 'HTTP 429 (Jikan)' };

    if (!res.ok) {
      recordJikanFailure(`HTTP ${res.status}`);
      return fetchCharacterFromMAL(malId);
    }

    const json = await res.json();
    recordJikanSuccess();
    const data = json?.data;
    if (!data?.name) return { skip: true, reason: 'sin datos' };

    const animeList = Array.isArray(data.anime) ? data.anime : [];
    const mangaList = Array.isArray(data.manga) ? data.manga : [];
    if (animeList.length === 0 && mangaList.length === 0) {
      return { skip: true, reason: 'no tiene anime/manga' };
    }

    const primaryTitle = animeList[0]?.anime?.title || mangaList[0]?.manga?.title || '';
    if (!primaryTitle) return { skip: true, reason: 'sin source' };

    const altSources = [
      ...animeList.slice(1, 3).map((a) => a.anime?.title),
      ...mangaList.slice(0, 2).map((m) => m.manga?.title),
    ].filter((t) => t && t !== primaryTitle);

    const img = getBestJikanImage(data.images);
    if (!img) return { skip: true, reason: 'sin imagen válida' };

    const aliases = (data.nicknames || []).map((n) => String(n || '').trim()).filter(Boolean);

    return {
      ok: true,
      via: 'jikan',
      char: {
        malId,
        name: normalizeCharacterName(data.name),
        gender: mapGender(data.gender),
        source: primaryTitle.trim(),
        altSources,
        favourites: Number(data.favorites) || 0,
        img,
        aliases,
      },
    };
  } catch (e) {
    recordJikanFailure(e?.cause?.code || e?.name || e?.message || 'network');
    return fetchCharacterFromMAL(malId);
  }
}

/**
 * Obtiene un lote de personajes ordenados por popularidad desde AniList GraphQL en 1 petición (~1.5s).
 */
export async function queryAniListTopCharacters(page = 1, perPage = 25) {
  const query = `query ($page: Int, $perPage: Int) {
    Page(page: $page, perPage: $perPage) {
      pageInfo { currentPage hasNextPage lastPage }
      characters(sort: FAVOURITES_DESC) {
        id
        name { full native alternative alternativeSpoiler }
        gender
        favourites
        image { large medium }
        media(sort: POPULARITY_DESC, perPage: 3) {
          nodes {
            title { romaji english native }
            synonyms
          }
        }
      }
    }
  }`;

  const res = await fetch(ANILIST_URL, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
    body: JSON.stringify({ query, variables: { page, perPage: Math.min(Math.max(perPage, 1), 50) } }),
    signal: AbortSignal.timeout(12000),
  });

  if (res.status === 429) {
    throw new Error('AniList HTTP 429 (rate limit)');
  }
  if (!res.ok) {
    throw new Error(`AniList HTTP ${res.status}`);
  }

  const json = await res.json();
  const pageData = json?.data?.Page;
  const list = pageData?.characters || [];
  const chars = [];

  for (const c of list) {
    const name = normalizeCharacterName(c?.name?.full);
    const img = c?.image?.large || c?.image?.medium;
    const mediaNodes = c?.media?.nodes || [];
    const firstMedia = mediaNodes[0];
    const source = firstMedia?.title?.romaji || firstMedia?.title?.english || '';
    if (!name || !source || !isValidImageUrl(img)) continue;

    const altSources = [];
    for (const node of mediaNodes) {
      for (const t of [node?.title?.english, node?.title?.romaji, ...(node?.synonyms || [])]) {
        if (t && t !== source && !altSources.includes(t)) altSources.push(t);
      }
    }

    const aliases = [
      ...(c?.name?.alternative || []),
      ...(c?.name?.native ? [c.name.native] : []),
    ].map((s) => String(s || '').trim()).filter((s) => s && s.toLowerCase() !== name.toLowerCase());

    chars.push({
      malId: `AL-${c.id}`,
      aniListId: c.id,
      name,
      nativeName: c?.name?.native || '',
      gender: mapGender(c.gender),
      source,
      altSources: altSources.slice(0, 6),
      favourites: Number(c.favourites) || 0,
      img,
      aliases: [...new Set(aliases)].slice(0, 6),
    });
  }

  return {
    chars,
    hasNextPage: Boolean(pageData?.pageInfo?.hasNextPage),
    lastPage: Number(pageData?.pageInfo?.lastPage) || page,
  };
}

/**
 * Busca en AniList información extendida (imagen PNG limpia, nombre nativo japonés para Pixiv, títulos alternos).
 */
export async function lookupAniListCharacter(name, source = '') {
  const key = `${normalizeKey(name)}|${normalizeKey(source)}`;
  if (!name) return null;
  if (anilistLookupCache.has(key)) return anilistLookupCache.get(key);

  const query = `query ($s: String) {
    Page(perPage: 6) {
      characters(search: $s, sort: FAVOURITES_DESC) {
        id
        name { full native alternative }
        favourites
        image { large }
        media(perPage: 4) {
          nodes { title { romaji english } synonyms }
        }
      }
    }
  }`;

  try {
    const res = await fetch(ANILIST_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
      body: JSON.stringify({ query, variables: { s: name } }),
      signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const json = await res.json();
    const list = json?.data?.Page?.characters || [];
    if (list.length === 0) {
      anilistLookupCache.set(key, null);
      return null;
    }

    const srcTokens = normalizeKey(source).split(/\s+/).filter((w) => w.length >= 3);
    let best = list[0];
    if (srcTokens.length > 0) {
      let bestScore = -1;
      for (const item of list) {
        const titles = (item.media?.nodes || []).flatMap((n) => [n?.title?.romaji, n?.title?.english, ...(n?.synonyms || [])]).filter(Boolean);
        const hay = normalizeKey(titles.join(' '));
        const overlap = srcTokens.filter((t) => hay.includes(t)).length;
        const nameScore = normalizeKey(item?.name?.full) === normalizeKey(name) ? 3 : 0;
        const total = overlap * 5 + nameScore;
        if (total > bestScore) {
          bestScore = total;
          best = item;
        }
      }
    }

    const altSources = (best.media?.nodes || [])
      .flatMap((n) => [n?.title?.english, n?.title?.romaji, ...(n?.synonyms || [])])
      .filter(Boolean);

    const out = {
      aniListId: best.id,
      nativeName: best?.name?.native || '',
      imageLarge: isValidImageUrl(best?.image?.large) ? best.image.large : null,
      altSources: [...new Set(altSources)].slice(0, 6),
      favourites: Number(best?.favourites) || 0,
    };
    anilistLookupCache.set(key, out);
    return out;
  } catch {
    return null;
  }
}

function makeBooruTagQueries(name) {
  const words = normalizeKey(name).split(/\s+/).filter(Boolean);
  const queries = new Set();
  const unroman = words.map((w) => w.replace(/ou$/g, 'o').replace(/uu$/g, 'u'));
  if (words.length >= 2) {
    queries.add(words.join('_'));
    queries.add([...words].reverse().join('_'));
    queries.add(unroman.join('_'));
    queries.add([...unroman].reverse().join('_'));
  } else if (words.length === 1) {
    queries.add(words[0]);
    queries.add(unroman[0]);
  }
  return [...queries];
}

function wordsOverlapCount(a, b) {
  const setA = new Set(String(a || '').split(/\s+/).filter(Boolean));
  const listB = String(b || '').split(/\s+/).filter(Boolean);
  return listB.filter((w) => setA.has(w)).length;
}

function buildSourceTokenSet(source, altSources = []) {
  const stopWords = new Set(['the', 'and', 'no', 'ni', 'wa', 'wo', 'ga', 'to', 'de', 'ka', 'kara', 'anime', 'movie', 'season']);
  const joined = [source, ...(altSources || [])].filter(Boolean).join(' ');
  return normalizeKey(joined).split(/\s+/).filter((w) => w.length >= 3 && !stopWords.has(w));
}

/**
 * Resuelve el tag exacto de personaje en Safebooru desambiguando por anime/source.
 */
async function resolveSafebooruTag(name, source, altSources = []) {
  const cacheKey = `sb:${normalizeKey(name)}|${normalizeKey(source)}`;
  if (tagResolutionCache.has(cacheKey)) return tagResolutionCache.get(cacheKey);

  const srcTokens = buildSourceTokenSet(source, altSources);
  const queries = makeBooruTagQueries(name);
  const nameWordsCount = normalizeKey(name).split(/\s+/).filter(Boolean).length;
  const candidates = [];

  for (const q of queries) {
    const items = await fetch(`https://safebooru.org/autocomplete.php?q=${encodeURIComponent(q)}`, {
      headers: { 'User-Agent': BROWSER_UA },
      signal: AbortSignal.timeout(5500),
    }).then((r) => r.json()).catch(() => []);
    if (!Array.isArray(items)) continue;

    for (const item of items) {
      const val = String(item?.value || '').trim();
      if (!val || /\((?:cosplay|meme|parody|crossover|costume)\)/i.test(val)) continue;
      const countMatch = String(item.label || '').match(/\((\d+)\)\s*$/);
      const count = countMatch ? parseInt(countMatch[1], 10) : 0;
      if (count < 2) continue;

      const paren = val.match(/\(([^)]+)\)/)?.[1] || '';
      const parenTokens = normalizeKey(paren).split(/\s+/).filter(Boolean);
      const srcOverlap = parenTokens.filter((t) => srcTokens.some((s) => s.includes(t) || t.includes(s))).length;

      // Si el tag especifica otra franquicia explícita que no coincide en absoluto y tiene fuente definida, descartar si nombre corto
      if (paren && srcTokens.length > 0 && srcOverlap === 0 && nameWordsCount === 1) continue;

      const baseTagName = val.replace(/\([^)]*\)/g, '').replace(/_+/g, ' ').trim();
      const baseNorm = normalizeKey(baseTagName);
      const expectedVariants = queries.map((x) => x.replace(/_/g, ' '));
      const exactMatch = expectedVariants.includes(baseNorm);
      if (!exactMatch && wordsOverlapCount(normalizeKey(name), baseNorm) < Math.min(2, nameWordsCount)) continue;

      candidates.push({
        tag: val,
        count,
        srcOverlap,
        exactMatch,
        hasParen: Boolean(paren),
        score: (exactMatch ? 1000 : 0) + srcOverlap * 600 + Math.min(count, 5000) / 100,
      });
    }

    if (candidates.some((c) => c.srcOverlap > 0)) break;
  }

  candidates.sort((a, b) => b.score - a.score);
  const chosen = candidates[0] || null;
  tagResolutionCache.set(cacheKey, chosen);
  return chosen;
}

function isSafeBooruIllustration(post, nameWordsCount, srcTokens, tagInfo) {
  const tags = String(post?.tags || '').toLowerCase();
  if (!post?.sample_url && !post?.file_url) return false;
  if (/\b(comic|4koma|monochrome|greyscale|sketch|lineart|cosplay|photo|real_life|lowres|pixel_art|animated|webm|mp4)\b/.test(tags)) {
    return false;
  }
  const w = Number(post.width) || 0;
  const h = Number(post.height) || 0;
  if (w < 550 && h < 550) return false;
  if (w > 0 && h > 0 && (w / h > 2.3 || h / w > 2.8)) return false;

  // Para nombres ambiguos de 1 sola palabra sin sufijo de franquicia en el tag, confirmar franquicia en tags del post
  if (nameWordsCount === 1 && !tagInfo?.hasParen && srcTokens.length > 0) {
    const confirmed = srcTokens.some((t) => tags.includes(t));
    if (!confirmed) return false;
  }
  return true;
}

/**
 * Obtiene URLs HD directamente hotlinkables desde Safebooru (100% SFW, ~850px-2048px).
 */
export async function fetchSafebooruImages({ name, source, altSources = [], limit = 2 }) {
  try {
    const tagInfo = await resolveSafebooruTag(name, source, altSources);
    if (!tagInfo?.tag) return { urls: [], resolvedTag: null };

    const posts = await fetch(
      `https://safebooru.org/index.php?page=dapi&s=post&q=index&json=1&limit=20&tags=${encodeURIComponent(tagInfo.tag)}`,
      { headers: { 'User-Agent': BROWSER_UA }, signal: AbortSignal.timeout(7000) }
    ).then((r) => r.json()).catch(() => []);

    if (!Array.isArray(posts) || posts.length === 0) {
      return { urls: [], resolvedTag: tagInfo.tag };
    }

    const srcTokens = buildSourceTokenSet(source, altSources);
    const nameWordsCount = normalizeKey(name).split(/\s+/).filter(Boolean).length;

    const clean = posts.filter((p) => isSafeBooruIllustration(p, nameWordsCount, srcTokens, tagInfo));
    clean.sort((a, b) => {
      const aSolo = /\b(solo|1girl|1boy)\b/.test(a.tags || '') ? 1000 : 0;
      const bSolo = /\b(solo|1girl|1boy)\b/.test(b.tags || '') ? 1000 : 0;
      const aArea = Math.min((Number(a.width) || 0) * (Number(a.height) || 0), 4_000_000) / 10000;
      const bArea = Math.min((Number(b.width) || 0) * (Number(b.height) || 0), 4_000_000) / 10000;
      return (bSolo + bArea + (Number(b.score) || 0) * 10) - (aSolo + aArea + (Number(a.score) || 0) * 10);
    });

    const urls = [];
    for (const post of clean) {
      if (urls.length >= limit) break;
      const w = Number(post.width) || 0;
      const h = Number(post.height) || 0;
      const fileUrl = post.file_url;
      const sampleUrl = post.sample_url;
      // Si la imagen original es JPEG <= 1800px suele pesar < 1MB y tener nitidez máxima; si es mayor o PNG pesado usar sample_url (~850px)
      const preferFile = fileUrl && /\.jpe?g$/i.test(fileUrl) && Math.max(w, h) <= 1800;
      const chosen = preferFile ? fileUrl : (sampleUrl || fileUrl);
      if (isValidImageUrl(chosen) && !urls.includes(chosen)) {
        urls.push(chosen);
      }
    }

    return { urls, resolvedTag: tagInfo.tag };
  } catch {
    return { urls: [], resolvedTag: null };
  }
}

/**
 * Obtiene ilustraciones HD seguras (~1500px JPEG) desde Konachan como complemento de Safebooru.
 */
export async function fetchKonachanImages({ tag, limit = 1 }) {
  if (!tag) return [];
  try {
    const posts = await fetch(
      `https://konachan.net/post.json?limit=8&tags=${encodeURIComponent(`${tag} rating:safe`)}`,
      { headers: { 'User-Agent': BROWSER_UA }, signal: AbortSignal.timeout(6500) }
    ).then((r) => r.json()).catch(() => []);

    if (!Array.isArray(posts) || posts.length === 0) return [];
    const sorted = posts
      .filter((p) => p?.sample_url && !/\b(comic|4koma|monochrome|sketch)\b/i.test(p.tags || '') && (Number(p.width) >= 700 || Number(p.height) >= 700))
      .sort((a, b) => (Number(b.score) || 0) - (Number(a.score) || 0));

    return sorted.slice(0, limit).map((p) => p.sample_url).filter(isValidImageUrl);
  } catch {
    return [];
  }
}

async function uploadBufferToCdn(buffer) {
  try {
    return await uploadToEvogb(buffer);
  } catch {
    const form = new FormData();
    form.append('reqtype', 'fileupload');
    form.append('fileToUpload', buffer, { filename: 'character.jpg', contentType: 'image/jpeg' });
    const response = await axios.post('https://catbox.moe/user/api.php', form, {
      headers: {
        ...form.getHeaders(),
        'User-Agent': BROWSER_UA,
        'Origin': 'https://catbox.moe',
        'Referer': 'https://catbox.moe/',
      },
      timeout: 30000,
    });
    const text = String(response.data || '').trim();
    if (!text.startsWith('http')) throw new Error('Catbox falló al subir imagen HD');
    return text;
  }
}

async function optimizeImageBuffer(rawBuffer, maxDimension = 1400) {
  const sharp = await getSharp();
  if (!sharp) return rawBuffer;
  return sharp(rawBuffer)
    .rotate()
    .resize({ width: maxDimension, height: maxDimension, fit: 'inside', withoutEnlargement: true })
    .jpeg({ quality: 88, progressive: true, mozjpeg: true })
    .toBuffer();
}

/**
 * Busca ilustraciones top en Pixiv (SFW), las descarga con Referer, optimiza con Sharp y las sube a CDN sin bloqueo.
 */
export async function fetchPixivHdAndUpload({ name, nativeName, source, limit = 1, maxDimension = 1400 }) {
  const queries = [nativeName, `${name} ${source}`, name].map((s) => String(s || '').trim()).filter(Boolean);
  const uploaded = [];
  const usedIds = new Set();

  for (const q of queries) {
    if (uploaded.length >= limit) break;
    const encoded = encodeURIComponent(q);
    const searchUrl = `https://www.pixiv.net/ajax/search/artworks/${encoded}?word=${encoded}&order=popular_d&mode=safe&p=1&s_mode=s_tag&type=illust&lang=en`;
    const json = await fetch(searchUrl, {
      headers: { 'User-Agent': BROWSER_UA, 'Referer': 'https://www.pixiv.net/', 'Accept': 'application/json' },
      signal: AbortSignal.timeout(7000),
    }).then((r) => (r.ok ? r.json() : null)).catch(() => null);

    const list = json?.body?.illustManga?.data || [];
    const candidates = list.filter((it) =>
      it.illustType === 0
      && it.pageCount === 1
      && it.xRestrict === 0
      && Number(it.width) >= 700
      && Number(it.height) >= 700
      && !usedIds.has(it.id)
    );
    const manual = candidates.filter((it) => it.aiType !== 2);
    const pool = manual.length > 0 ? manual : candidates;

    for (const art of pool.slice(0, limit + 2)) {
      if (uploaded.length >= limit) break;
      usedIds.add(art.id);
      try {
        const meta = await fetch(`https://www.pixiv.net/ajax/illust/${art.id}`, {
          headers: { 'User-Agent': BROWSER_UA, 'Referer': 'https://www.pixiv.net/', 'Accept': 'application/json' },
          signal: AbortSignal.timeout(6500),
        }).then((r) => (r.ok ? r.json() : null));

        const regularUrl = meta?.body?.urls?.regular || meta?.body?.urls?.original;
        let buf = null;
        if (regularUrl) {
          const imgRes = await fetch(regularUrl, {
            headers: { 'User-Agent': BROWSER_UA, 'Referer': 'https://www.pixiv.net/' },
            signal: AbortSignal.timeout(12000),
          });
          if (imgRes.ok) buf = Buffer.from(await imgRes.arrayBuffer());
        }
        if (!buf || buf.length < 5000) {
          const catRes = await fetch(`https://pixiv.cat/${art.id}.jpg`, {
            headers: { 'User-Agent': BROWSER_UA },
            signal: AbortSignal.timeout(12000),
          });
          if (catRes.ok) buf = Buffer.from(await catRes.arrayBuffer());
        }
        if (!buf || buf.length < 5000) continue;

        const optimized = await optimizeImageBuffer(buf, maxDimension);
        const publicUrl = await uploadBufferToCdn(optimized);
        if (publicUrl && !uploaded.includes(publicUrl)) uploaded.push(publicUrl);
      } catch {
        // Probar siguiente artwork
      }
    }
  }

  return uploaded;
}

/**
 * Busca en Danbooru (SFW rating:general), descarga con Referer, optimiza con Sharp y sube a CDN público.
 */
export async function fetchDanbooruHdAndUpload({ name, source, altSources = [], limit = 1, maxDimension = 1400 }) {
  try {
    const queries = makeBooruTagQueries(name);
    const srcTokens = buildSourceTokenSet(source, altSources);
    let chosenTag = null;

    for (const q of queries) {
      const tags = await fetch(
        `https://danbooru.donmai.us/tags.json?search[name_or_alias_matches]=*${encodeURIComponent(q)}*&search[category]=4&search[order]=count&limit=5`,
        { headers: { 'User-Agent': 'ikai-bot/2.0' }, signal: AbortSignal.timeout(6000) }
      ).then((r) => r.json()).catch(() => []);
      if (Array.isArray(tags) && tags[0]?.name) {
        chosenTag = tags[0].name;
        break;
      }
    }
    if (!chosenTag) return [];

    const posts = await fetch(
      `https://danbooru.donmai.us/posts.json?limit=12&tags=${encodeURIComponent(`${chosenTag} rating:general`)}`,
      { headers: { 'User-Agent': 'ikai-bot/2.0' }, signal: AbortSignal.timeout(7000) }
    ).then((r) => r.json()).catch(() => []);

    if (!Array.isArray(posts)) return [];
    const filtered = posts
      .filter((p) => {
        if (!p?.large_file_url && !p?.file_url) return false;
        if (/\b(comic|4koma|monochrome|sketch)\b/.test(p.tag_string_meta || '')) return false;
        if ((p.tag_string_character || '').split(/\s+/).filter(Boolean).length > 2) return false;
        if (srcTokens.length > 0 && normalizeKey(name).split(/\s+/).length === 1) {
          const copyright = normalizeKey(p.tag_string_copyright || '');
          if (!srcTokens.some((t) => copyright.includes(t))) return false;
        }
        return (Number(p.image_width) >= 650 || Number(p.image_height) >= 650);
      })
      .sort((a, b) => ((Number(b.fav_count) || 0) + (Number(b.score) || 0) * 2) - ((Number(a.fav_count) || 0) + (Number(a.score) || 0) * 2));

    const uploaded = [];
    for (const post of filtered.slice(0, limit + 1)) {
      if (uploaded.length >= limit) break;
      try {
        const srcUrl = post.large_file_url || post.file_url;
        const imgRes = await fetch(srcUrl, {
          headers: { 'User-Agent': BROWSER_UA, 'Referer': 'https://danbooru.donmai.us/' },
          signal: AbortSignal.timeout(10000),
        });
        if (!imgRes.ok) continue;
        const buf = Buffer.from(await imgRes.arrayBuffer());
        if (buf.length < 5000) continue;
        const optimized = await optimizeImageBuffer(buf, maxDimension);
        const publicUrl = await uploadBufferToCdn(optimized);
        if (publicUrl && !uploaded.includes(publicUrl)) uploaded.push(publicUrl);
      } catch {}
    }
    return uploaded;
  } catch {
    return [];
  }
}

/**
 * Orquesta la obtención de imágenes de alta calidad para un personaje según el modo elegido:
 * - `fast`: Solo retrato oficial (MAL + AniList PNG sin fanarts).
 * - `hd` (recomendado): Safebooru + Konachan directos (hotlink 200 OK, >=850px) + AniList PNG / MAL galería.
 * - `ultra`: Pixiv + Danbooru optimizados con Sharp y subidos a CDN + respaldo `hd`.
 */
export async function enrichCharacterImages(char, { mode = 'hd', keepMal = false, maxImages = 3 } = {}) {
  const collected = [];
  const addUnique = (url) => {
    if (isValidImageUrl(url) && !collected.includes(url)) collected.push(url);
  };

  let nativeName = char.nativeName || '';
  let altSources = Array.isArray(char.altSources) ? [...char.altSources] : [];
  let anilistImg = null;

  // En modo hd/ultra o cuando el retrato actual es MAL pequeño, consultar metadatos AniList (sin coste extra si ya los trae)
  if (!nativeName || isLowResMalUrl(char.img)) {
    const al = await lookupAniListCharacter(char.name, char.source);
    if (al) {
      if (!nativeName && al.nativeName) nativeName = al.nativeName;
      if (al.altSources?.length) altSources = [...new Set([...altSources, ...al.altSources])];
      anilistImg = al.imageLarge;
    }
  }

  if (mode === 'ultra') {
    const pixivUrls = await fetchPixivHdAndUpload({ name: char.name, nativeName, source: char.source, limit: 2 });
    pixivUrls.forEach(addUnique);

    if (collected.length < maxImages) {
      const danUrls = await fetchDanbooruHdAndUpload({ name: char.name, source: char.source, altSources, limit: 1 });
      danUrls.forEach(addUnique);
    }
  }

  if (mode === 'hd' || (mode === 'ultra' && collected.length < maxImages)) {
    const sb = await fetchSafebooruImages({
      name: char.name,
      source: char.source,
      altSources,
      limit: Math.max(1, maxImages - collected.length),
    });
    sb.urls.forEach(addUnique);

    if (collected.length < maxImages && sb.resolvedTag) {
      const konaUrls = await fetchKonachanImages({ tag: sb.resolvedTag, limit: 1 });
      konaUrls.forEach(addUnique);
    }
  }

  // Retrato oficial limpio PNG de AniList si aún hay espacio o no hubo fanarts HD
  if (anilistImg && collected.length < maxImages) {
    addUnique(anilistImg);
  }

  // Si todavía no hay imágenes HD/AniList y tenemos MAL ID válido numérico, probar galería /pics
  if (collected.length === 0 && Number.isInteger(char.malId)) {
    const gallery = await fetchMalGallery(char.malId, 2);
    gallery.forEach(addUnique);
  }

  // Conservar la imagen base original solo si keepMal=true o si no se encontró ninguna alternativa mejor
  if (keepMal || collected.length === 0) {
    addUnique(upgradeMalImageUrl(char.img));
  }

  return {
    images: collected.slice(0, maxImages),
    nativeName,
    usedHdSource: collected.some((u) => !isLowResMalUrl(u)),
  };
}
