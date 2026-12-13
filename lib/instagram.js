import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdir, open, stat } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { promisify } from 'node:util';
import axios from 'axios';
import * as cheerio from 'cheerio';
import ffmpegPath from 'ffmpeg-static';
import { fileTypeFromFile } from 'file-type';
import {
  LIMITS,
  cleanupFile,
  getFileSize,
  preValidateUrl,
  streamToDisk,
} from './download-utils.js';
import { vidssaveScraper } from './vidssave.js';

const execFileAsync = promisify(execFile);

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const CRAWLER_UA = 'facebookexternalhit/1.1 (+http://www.facebook.com/externalhit_uatext.php)';

const IG_HOST_RE =
  /^(?:www\.|m\.|l\.)?(?:instagram\.com|instagr\.am|(?:dd|vx|fx|ee|kk)instagram\.com)$/i;
const IG_URL_RE =
  /https?:\/\/[^\s<>"'`)\]]+|(?:www\.|m\.)?(?:instagram\.com|instagr\.am)\/[^\s<>"'`)\]]+/gi;
const TRACKING_PARAMS = new Set([
  'igsh',
  'igshid',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
]);

let cachedYtdlpBin = null;

/**
 * Resolves the local yt-dlp binary path, caching the result across calls.
 *
 * @returns {string} Path or command name for yt-dlp
 */
export function resolveYtdlpBinary() {
  if (cachedYtdlpBin) return cachedYtdlpBin;
  const binName = process.platform === 'win32' ? 'yt-dlp.exe' : 'yt-dlp';
  const candidates = [
    path.join(process.cwd(), 'node_modules', 'youtube-dl-exec', 'bin', binName),
    '/usr/local/bin/yt-dlp',
    '/usr/bin/yt-dlp',
  ];
  for (const candidate of candidates) {
    if (existsSync(candidate)) {
      cachedYtdlpBin = candidate;
      return candidate;
    }
  }
  cachedYtdlpBin = binName;
  return cachedYtdlpBin;
}

/**
 * Extracts the first Instagram-looking URL from arbitrary message text.
 *
 * @param {string} input - Raw text or URL
 * @returns {string|null} Cleaned candidate URL or null
 */
export function extractInstagramUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const matches = input.match(IG_URL_RE);
  if (!matches) return null;

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?)]+$/, '');
    const withProto = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    try {
      const parsed = new URL(withProto);
      if (IG_HOST_RE.test(parsed.hostname)) {
        return withProto;
      }
    } catch {
      // Ignore malformed candidate URL and keep scanning
    }
  }
  return null;
}

/**
 * Parses and canonicalizes an Instagram post, reel, tv, story, or share URL.
 * Returns null for profile-only or unsupported URLs.
 *
 * @param {string} rawUrl - Candidate URL
 * @returns {object|null} Parsed metadata `{ url, canonicalUrl, kind, shortcode, username }`
 */
export function parseInstagramUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const normalizedInput = /^https?:\/\//i.test(rawUrl.trim())
    ? rawUrl.trim()
    : `https://${rawUrl.trim()}`;

  let parsed;
  try {
    parsed = new URL(normalizedInput);
  } catch {
    return null;
  }

  if (!IG_HOST_RE.test(parsed.hostname)) return null;

  const cleanParams = new URLSearchParams();
  for (const [k, v] of parsed.searchParams.entries()) {
    if (!TRACKING_PARAMS.has(k.toLowerCase())) {
      cleanParams.set(k, v);
    }
  }
  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';

  // 1. /share/reel/... or /share/p/... or /share/CODE (must run before /<username>/reel/ match!)
  const shareMatch = pathname.match(/^\/share\/([A-Za-z0-9_/-]+)/i);
  if (shareMatch) {
    const cleanPath = `/share/${shareMatch[1]}`;
    const canonicalUrl = `https://www.instagram.com${cleanPath}`;
    return {
      url: canonicalUrl,
      canonicalUrl,
      kind: 'share',
      segment: 'share',
      shortcode: shareMatch[1],
      username: '',
    };
  }

  // 2. /stories/<username>/<id>
  const storyMatch = pathname.match(/^\/stories\/([A-Za-z0-9._]+)\/([0-9]+)/i);
  if (storyMatch) {
    const canonicalUrl = `https://www.instagram.com/stories/${storyMatch[1]}/${storyMatch[2]}/`;
    return {
      url: canonicalUrl,
      canonicalUrl,
      kind: 'story',
      segment: 'stories',
      shortcode: storyMatch[2],
      username: storyMatch[1],
    };
  }

  // 3. /reel/CODE, /reels/CODE, /<user>/reel/CODE, /p/CODE, /tv/CODE
  const mediaMatch = pathname.match(
    /^\/(?:([A-Za-z0-9._]+)\/)?(reel|reels|p|tv)\/([A-Za-z0-9_-]+)/i
  );
  if (mediaMatch) {
    const maybeUser = (mediaMatch[1] || '').toLowerCase();
    if (maybeUser && ['share', 'stories', 'explore', 'accounts', 'direct'].includes(maybeUser)) {
      return null;
    }
    const rawKind = mediaMatch[2].toLowerCase();
    const kind = rawKind === 'reels' ? 'reel' : rawKind === 'p' ? 'post' : rawKind;
    const segment = kind === 'reel' ? 'reel' : kind === 'tv' ? 'tv' : 'p';
    const shortcode = mediaMatch[3];
    const canonicalUrl = `https://www.instagram.com/${segment}/${shortcode}/`;
    const qs = cleanParams.toString();
    return {
      url: qs ? `${canonicalUrl}?${qs}` : canonicalUrl,
      canonicalUrl,
      kind,
      segment,
      shortcode,
      username: mediaMatch[1] || '',
    };
  }

  return null;
}

/**
 * Follows HTTP redirects or HTML canonical tags for `/share/...` links so all
 * downstream scrapers receive a canonical `/reel/` or `/p/` URL.
 *
 * @param {string} rawUrl - Initial URL or parsed object
 * @param {object} [deps] - Optional injectable HTTP client for testing
 * @returns {Promise<object|null>} Resolved parsed URL info
 */
export async function resolveInstagramUrl(rawUrl, deps = {}) {
  const initial = typeof rawUrl === 'string' ? parseInstagramUrl(rawUrl) : rawUrl;
  if (!initial) return null;
  if (initial.kind !== 'share') return initial;

  const http = deps.axios || axios;
  try {
    const res = await http.get(initial.canonicalUrl, {
      maxRedirects: 6,
      timeout: 12000,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml,*/*',
      },
      validateStatus: (s) => s >= 200 && s < 400,
    });

    const redirectedUrl = res?.request?.res?.responseUrl || res?.headers?.location;
    if (redirectedUrl) {
      const reparsed = parseInstagramUrl(redirectedUrl);
      if (reparsed && reparsed.kind !== 'share') return reparsed;
    }

    if (typeof res?.data === 'string') {
      const htmlMatch = res.data.match(
        /https?:\/\/(?:www\.)?instagram\.com\/(?:[A-Za-z0-9._]+\/)?(?:reel|reels|p|tv)\/[A-Za-z0-9_-]+/i
      );
      if (htmlMatch) {
        const reparsed = parseInstagramUrl(htmlMatch[0]);
        if (reparsed && reparsed.kind !== 'share') return reparsed;
      }
    }
  } catch {
    // Keep original /share/ URL so upstream scrapers (yt-dlp/vidssave) can also try resolving it
  }
  return initial;
}

/**
 * Decodes HTML entities and JSON string escapes in scraped URLs and text.
 *
 * @param {string} str - Raw string
 * @returns {string} Decoded string
 */
export function decodeEscapedText(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/\\u0026/gi, '&')
    .replace(/\\u0025/gi, '%')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;/gi, "'")
    .replace(/&#39;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Validates that a scraped media asset URL points to real downloadable media,
 * filtering out UI sprites, static assets, and tiny avatar thumbnails.
 *
 * @param {string} candidateUrl - Asset URL
 * @returns {boolean} True if valid downloadable media URL
 */
export function isValidMediaAssetUrl(candidateUrl) {
  if (!candidateUrl || typeof candidateUrl !== 'string') return false;
  if (!/^https?:\/\//i.test(candidateUrl)) return false;
  return !/static\.cdninstagram\.com|\/rsrc\.php|s150x150|s320x320|profile_pic|\.svg(?:$|\?)/i.test(
    candidateUrl
  );
}

/**
 * Inspects Instagram's base64-encoded `efg` CDN tag when present to identify
 * whether a stream is progressive (muxed video+audio), DASH video-only, or audio-only.
 *
 * @param {string} url - CDN media URL
 * @returns {{ known: boolean, isProgressive: boolean, isDashVideoOnly: boolean, isAudioOnly: boolean }}
 */
export function inspectEfgTag(url) {
  const empty = { known: false, isProgressive: false, isDashVideoOnly: false, isAudioOnly: false };
  if (!url || typeof url !== 'string') return empty;
  try {
    const efg = new URL(url).searchParams.get('efg');
    if (!efg) return empty;
    const decoded = Buffer.from(efg, 'base64').toString('utf8');
    if (!decoded) return empty;
    const isProgressive = /xpv_progressive|progressive_recipe/i.test(decoded);
    const isAudioOnly = !isProgressive && /dash.*(?:audio|_a\b)|baseline_.*_a/i.test(decoded);
    const isDashVideoOnly = !isProgressive && !isAudioOnly && /dash/i.test(decoded);
    return { known: true, isProgressive, isDashVideoOnly, isAudioOnly };
  } catch {
    return empty;
  }
}

/**
 * Computes a CDN-host-independent deduplication key for an Instagram media URL
 * so the same slide served from different edge nodes is never sent twice.
 *
 * @param {string} url - Candidate URL
 * @returns {string} Normalization key
 */
export function mediaDedupeKey(url) {
  if (!url || typeof url !== 'string') return '';
  try {
    const u = new URL(url);
    // Proxy URLs carry the target slide in pathname or signed token; keep pathname + eeinstagram slide index
    if (u.hostname.includes('vidssave.com')) {
      return `vidssave:${u.searchParams.get('sign') || u.pathname}`;
    }
    return u.pathname;
  } catch {
    return url;
  }
}

/**
 * Deduplicates an ordered list of normalized media entries while preserving slide order
 * and attaching secondary URLs as fallback sources on matching items.
 *
 * @param {Array<object>} items - Candidate media entries
 * @returns {Array<object>} Deduplicated media list
 */
export function dedupeMediaItems(items) {
  const seen = new Map();
  const result = [];
  for (const item of items) {
    if (!item || (!item.url && !item.needsYtdlpMerge)) continue;
    if (item.needsYtdlpMerge && !item.url) {
      result.push(item);
      continue;
    }
    const key = mediaDedupeKey(item.url);
    const existing = seen.get(key);
    if (existing) {
      if (!existing.fallbackUrl && item.url !== existing.url) {
        existing.fallbackUrl = item.url;
      }
      continue;
    }
    seen.set(key, item);
    result.push(item);
  }
  return result;
}

function classifyMediaType(rawType, rawFormat, url) {
  const hint = `${rawType || ''} ${rawFormat || ''}`.toLowerCase();
  if (/picture|image|photo|jpg|jpeg|png|webp/.test(hint)) return 'image';
  if (/video|mp4|webm|mov/.test(hint)) return 'video';
  if (typeof url === 'string' && /\.(?:jpg|jpeg|png|webp)(?:$|\?)/i.test(url)) return 'image';
  return 'video';
}

function buildResultPayload({
  source,
  parsed,
  medias,
  author = '',
  caption = '',
  thumbnail = '',
  likes = 0,
  comments = 0,
}) {
  const deduped = dedupeMediaItems(medias);
  const type =
    deduped.length > 1
      ? 'carousel'
      : parsed?.kind === 'reel'
        ? 'reel'
        : parsed?.kind === 'story'
          ? 'story'
          : parsed?.kind === 'tv'
            ? 'tv'
            : 'post';
  return {
    ok: deduped.length > 0,
    source,
    url: parsed?.canonicalUrl || '',
    shortcode: parsed?.shortcode || '',
    type,
    author: typeof author === 'string' ? author.trim() : '',
    caption: typeof caption === 'string' ? decodeEscapedText(caption).trim() : '',
    thumbnail: isValidMediaAssetUrl(thumbnail) ? thumbnail : '',
    likes: Number(likes) || 0,
    comments: Number(comments) || 0,
    medias: deduped,
  };
}

function withTimeout(promise, ms, label) {
  let timer;
  return Promise.race([
    promise,
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms);
    }),
  ]).finally(() => clearTimeout(timer));
}

async function resolveVidsSaveUrl(resource, scraper) {
  if (resource?.download_url && isValidMediaAssetUrl(decodeEscapedText(resource.download_url))) {
    return decodeEscapedText(resource.download_url);
  }
  if (resource?.resource_content) {
    const resolved = await scraper.resolveDownloadLink(resource.resource_content, 12);
    if (resolved && isValidMediaAssetUrl(resolved)) return resolved;
  }
  return '';
}

function pickBestMediaVariant(variants, mediaType) {
  if (!Array.isArray(variants) || variants.length === 0) return null;
  if (mediaType === 'video') {
    // Prefer muxed progressive variant over silent DASH video-only streams
    const progressive = variants.find((v) => inspectEfgTag(v.download_url).isProgressive);
    if (progressive) return progressive;
    const unlabelled = variants.find(
      (v) => v.download_url && !inspectEfgTag(v.download_url).isDashVideoOnly && !v.quality
    );
    if (unlabelled) return unlabelled;
  }
  return variants.find((v) => v.download_url) || variants[0];
}

/**
 * Primary extractor using VidsSave (`lib/vidssave.js`) with full carousel, photo,
 * reel, and progressive stream awareness.
 *
 * @param {string} url - Canonical Instagram URL
 * @param {object} parsed - Parsed URL metadata
 * @param {object} [deps] - Optional dependencies for testing
 * @returns {Promise<object|null>} Normalized result or null
 */
export async function scrapeWithVidsSave(url, parsed, deps = {}) {
  const scraper = deps.vidssaveScraper || vidssaveScraper;
  const timeoutMs = deps.timeoutMs || 18000;

  const raw = await withTimeout(scraper.getResources(url), timeoutMs, 'VidsSave');
  if (!raw) return null;

  const topResources = Array.isArray(raw.resources) ? raw.resources : [];
  const slideMedia = Array.isArray(raw.media) ? raw.media : [];
  const medias = [];

  // Iterate slideMedia when topResources is empty or incomplete (e.g., mixed carousels)
  if (topResources.length > 0 && topResources.length >= slideMedia.length) {
    for (let i = 0; i < topResources.length; i += 1) {
      const r = topResources[i];
      const slideVariants = slideMedia[i]?.resources;
      let resolvedUrl = await resolveVidsSaveUrl(r, scraper);
      const mediaType = classifyMediaType(r.type, r.format, resolvedUrl);

      if (!resolvedUrl && Array.isArray(slideVariants) && slideVariants.length > 0) {
        const picked = pickBestMediaVariant(slideVariants, mediaType);
        resolvedUrl = await resolveVidsSaveUrl(picked, scraper);
      } else if (mediaType === 'video' && Array.isArray(slideVariants) && slideVariants.length > 0) {
        const efgInfo = inspectEfgTag(resolvedUrl);
        if (efgInfo.isDashVideoOnly) {
          const better = pickBestMediaVariant(slideVariants, 'video');
          const betterUrl = await resolveVidsSaveUrl(better, scraper);
          if (betterUrl) resolvedUrl = betterUrl;
        }
      }

      if (!resolvedUrl) continue;
      const progressiveFallback = Array.isArray(slideVariants)
        ? pickBestMediaVariant(slideVariants, mediaType)
        : null;
      const item = {
        type: mediaType,
        url: resolvedUrl,
        quality: r.quality || 'HD',
        source: 'vidssave',
      };
      if (
        progressiveFallback?.download_url &&
        isValidMediaAssetUrl(progressiveFallback.download_url) &&
        progressiveFallback.download_url !== resolvedUrl
      ) {
        item.fallbackUrl = progressiveFallback.download_url;
      }
      medias.push(item);
    }
  } else if (slideMedia.length > 0) {
    for (const slide of slideMedia) {
      const type = classifyMediaType(slide.type, '', '');
      const variant = pickBestMediaVariant(slide.resources, type);
      const resolvedUrl = await resolveVidsSaveUrl(variant, scraper);
      if (!resolvedUrl) continue;
      medias.push({
        type: classifyMediaType(variant?.type || slide.type, variant?.format, resolvedUrl),
        url: resolvedUrl,
        quality: variant?.quality || 'HD',
        source: 'vidssave',
      });
    }
  }

  if (medias.length === 0) return null;

  const payload = buildResultPayload({
    source: 'vidssave',
    parsed,
    medias,
    author: raw.user_item?.nickname || raw.user_item?.uid || '',
    caption: raw.title || '',
    thumbnail: raw.thumbnail || '',
    likes: raw.like_count,
    comments: raw.comment_count,
  });
  return payload.ok ? payload : null;
}

/**
 * Selects the best playable muxed/progressive video stream or indicates when
 * yt-dlp must download and merge separate DASH video+audio streams via ffmpeg.
 *
 * @param {object} entry - Single yt-dlp JSON entry
 * @returns {object|null} Selected media descriptor
 */
export function pickBestYtdlpFormat(entry) {
  if (!entry || typeof entry !== 'object') return null;
  const formats = Array.isArray(entry.formats) ? entry.formats : [];

  // 1. Explicitly muxed formats reporting both video and audio codecs
  const muxed = formats
    .filter(
      (f) =>
        f.url &&
        isValidMediaAssetUrl(f.url) &&
        f.vcodec &&
        f.vcodec !== 'none' &&
        f.acodec &&
        f.acodec !== 'none'
    )
    .sort((a, b) => (b.height || 0) - (a.height || 0) || (b.tbr || 0) - (a.tbr || 0));

  if (muxed.length > 0) {
    const best = muxed[0];
    return {
      type: 'video',
      url: best.url,
      quality: best.height ? `${best.height}p` : 'HD',
      source: 'yt-dlp',
    };
  }

  // 2. Non-DASH progressive format (Instagram extractor lists '0', '1', '2' progressive MP4s)
  const progressive = formats
    .filter((f) => {
      if (!f.url || !isValidMediaAssetUrl(f.url)) return false;
      const efg = inspectEfgTag(f.url);
      if (efg.isAudioOnly || efg.isDashVideoOnly) return false;
      if (efg.isProgressive) return true;
      const id = String(f.format_id || '');
      const note = String(f.format_note || '');
      return !id.startsWith('dash-') && !/\bDASH\b/i.test(note) && f.vcodec !== 'none';
    })
    .sort((a, b) => {
      const aNum = Number.parseInt(a.format_id, 10);
      const bNum = Number.parseInt(b.format_id, 10);
      if (!Number.isNaN(aNum) && !Number.isNaN(bNum)) return aNum - bNum;
      return (b.height || 0) - (a.height || 0) || (b.tbr || 0) - (a.tbr || 0);
    });

  if (progressive.length > 0) {
    const best = progressive[0];
    const hasAudioDash = formats.some(
      (f) =>
        (f.vcodec === 'none' && f.acodec && f.acodec !== 'none') ||
        inspectEfgTag(f.url).isAudioOnly
    );
    const hasVideoDash = formats.some((f) => String(f.format_id || '').startsWith('dash-'));
    return {
      type: 'video',
      url: best.url,
      quality: best.height ? `${best.height}p` : 'HD',
      source: 'yt-dlp',
      hasSeparateAudioDash: hasAudioDash && hasVideoDash,
    };
  }

  // 3. Fallback: DASH-only streams requiring local ffmpeg merge, or top entry url
  const hasAudioDash = formats.some(
    (f) => f.vcodec === 'none' && f.acodec && f.acodec !== 'none'
  );
  if (hasAudioDash || Array.isArray(entry.requested_formats)) {
    return {
      type: 'video',
      url: '',
      needsYtdlpMerge: true,
      quality: entry.height ? `${entry.height}p` : 'HD',
      source: 'yt-dlp',
    };
  }

  if (entry.url && isValidMediaAssetUrl(entry.url)) {
    return {
      type: classifyMediaType('', entry.ext, entry.url),
      url: entry.url,
      quality: entry.height ? `${entry.height}p` : 'HD',
      source: 'yt-dlp',
    };
  }

  return null;
}

/**
 * Fallback extractor using local yt-dlp (curl_cffi impersonation) for reels,
 * IGTV, and video carousels. Returns null cleanly for photo-only posts.
 *
 * @param {string} url - Canonical Instagram URL
 * @param {object} parsed - Parsed URL metadata
 * @param {object} [deps] - Optional dependencies for testing
 * @returns {Promise<object|null>} Normalized result or null
 */
export async function scrapeWithYtdlp(url, parsed, deps = {}) {
  const runner = deps.execFileAsync || execFileAsync;
  const bin = deps.ytdlpBin || resolveYtdlpBinary();

  let stdout = '';
  try {
    const res = await runner(bin, ['--no-warnings', '-J', url], {
      timeout: deps.timeoutMs || 25000,
      maxBuffer: 15 * 1024 * 1024,
    });
    stdout = res.stdout;
  } catch (err) {
    const stderr = String(err?.stderr || err?.message || '');
    if (/no video in this post|empty media/i.test(stderr)) {
      return null;
    }
    throw err;
  }

  if (!stdout) return null;
  const info = JSON.parse(stdout);
  const entries =
    info._type === 'playlist' && Array.isArray(info.entries) ? info.entries : [info];

  const medias = [];
  for (let i = 0; i < entries.length; i += 1) {
    const entry = entries[i];
    const picked = pickBestYtdlpFormat(entry);
    if (!picked) continue;
    if (picked.needsYtdlpMerge) {
      picked.pageUrl = entry.webpage_url || url;
      picked.playlistIndex = entries.length > 1 ? i + 1 : 0;
    }
    medias.push(picked);
  }

  if (medias.length === 0) return null;

  const payload = buildResultPayload({
    source: 'yt-dlp',
    parsed,
    medias,
    author: info.uploader_id || info.uploader || info.channel || '',
    caption: info.description || info.title || '',
    thumbnail: info.thumbnail || entries[0]?.thumbnail || '',
    likes: info.like_count,
    comments: info.comment_count,
  });
  return payload.ok ? payload : null;
}

function resolveMaybeRelativeUrl(rawUrl, baseOrigin) {
  const cleaned = decodeEscapedText(rawUrl || '').trim();
  if (!cleaned) return '';
  try {
    return new URL(cleaned, baseOrigin).href;
  } catch {
    return '';
  }
}

/**
 * Parses OpenGraph meta tags and embedded Instagram JSON blocks from HTML pages
 * (supporting direct IG embed/SSR pages and embed mirrors like fxinstagram/eeinstagram).
 *
 * @param {string} html - Raw HTML response
 * @param {object} options - `{ source, baseOrigin, parsed }`
 * @returns {object|null} Normalized result or null
 */
export function extractMediaFromHtml(html, { source, baseOrigin, parsed }) {
  if (!html || typeof html !== 'string') return null;

  const $ = cheerio.load(html);
  const medias = [];

  const getMeta = (keys) => {
    for (const key of keys) {
      const val =
        $(`meta[property="${key}"]`).attr('content') ||
        $(`meta[name="${key}"]`).attr('content');
      if (val && val.trim()) return val.trim();
    }
    return '';
  };

  // Extract inline JSON media URLs if present (Instagram SSR / embed captioned)
  const jsonVideoMatches = [...html.matchAll(/"video_url"\s*:\s*"([^"]+)"/g)];
  const jsonDisplayMatches = [...html.matchAll(/"display_url"\s*:\s*"([^"]+)"/g)];

  for (const m of jsonVideoMatches) {
    const url = resolveMaybeRelativeUrl(m[1], baseOrigin);
    if (isValidMediaAssetUrl(url)) {
      medias.push({ type: 'video', url, quality: 'HD', source });
    }
  }

  // Extract OpenGraph video meta tags
  for (const prop of ['og:video:secure_url', 'og:video:url', 'og:video', 'twitter:player:stream']) {
    $(`meta[property="${prop}"], meta[name="${prop}"]`).each((_, el) => {
      const raw = $(el).attr('content');
      const url = resolveMaybeRelativeUrl(raw, baseOrigin);
      if (isValidMediaAssetUrl(url)) {
        medias.push({ type: 'video', url, quality: 'HD', source });
      }
    });
  }

  // Only include display images if we didn't already extract videos (prevents poster thumbnails appearing as slide 2)
  if (medias.length === 0) {
    for (const m of jsonDisplayMatches) {
      const url = resolveMaybeRelativeUrl(m[1], baseOrigin);
      if (isValidMediaAssetUrl(url)) {
        medias.push({ type: 'image', url, quality: 'HD', source });
      }
    }

    for (const prop of ['og:image:secure_url', 'og:image', 'twitter:image']) {
      $(`meta[property="${prop}"], meta[name="${prop}"]`).each((_, el) => {
        const raw = $(el).attr('content');
        const url = resolveMaybeRelativeUrl(raw, baseOrigin);
        if (isValidMediaAssetUrl(url) && !/favicon|logo|icon/i.test(url)) {
          medias.push({ type: 'image', url, quality: 'HD', source });
        }
      });
    }
  }

  if (medias.length === 0) return null;

  const caption = getMeta(['og:description', 'twitter:description', 'description']);
  const title = getMeta(['og:title', 'twitter:title']);
  const authorMatch = title.match(/@([A-Za-z0-9._]+)/);

  const payload = buildResultPayload({
    source,
    parsed,
    medias,
    author: authorMatch ? authorMatch[1] : '',
    caption: caption || title,
    thumbnail: resolveMaybeRelativeUrl(getMeta(['og:image']), baseOrigin),
  });
  return payload.ok ? payload : null;
}

async function scrapeMetaTagsFromEndpoint(targetUrl, { source, baseOrigin, parsed, headers = {}, deps = {} }) {
  const http = deps.axios || axios;
  const res = await http.get(targetUrl, {
    timeout: deps.timeoutMs || 11000,
    maxRedirects: 4,
    headers: {
      'User-Agent': CRAWLER_UA,
      Accept: 'text/html,application/xhtml+xml,*/*',
      ...headers,
    },
    validateStatus: (s) => s >= 200 && s < 400,
  });
  if (typeof res?.data !== 'string') return null;
  return extractMediaFromHtml(res.data, { source, baseOrigin, parsed });
}

/**
 * Multi-engine Instagram scraper. Accepts raw message text or URL, resolves
 * `/share/` redirects, and tries engines in order of completeness and reliability.
 *
 * @param {string} rawInput - Instagram URL or text containing one
 * @param {object} [deps] - Optional injectable engines/dependencies for unit testing
 * @returns {Promise<object>} `{ ok, url, shortcode, type, author, caption, medias, source, errors? }`
 */
export async function scrapeInstagram(rawInput, deps = {}) {
  const candidateUrl = extractInstagramUrl(rawInput) || (typeof rawInput === 'string' ? rawInput.trim() : '');
  const initialParsed = parseInstagramUrl(candidateUrl);
  if (!initialParsed) {
    return {
      ok: false,
      error: 'INVALID_URL',
      message: 'El enlace proporcionado no corresponde a una publicación, reel o historia válida de Instagram.',
    };
  }

  const resolved = await resolveInstagramUrl(initialParsed, deps);
  const targetUrl = resolved.canonicalUrl;
  const segment = resolved.segment === 'tv' ? 'p' : resolved.segment === 'share' ? 'p' : resolved.segment;
  const shortcode = resolved.shortcode;

  const engines = deps.engines || [
    {
      name: 'vidssave',
      run: () => scrapeWithVidsSave(targetUrl, resolved, deps),
    },
    {
      name: 'yt-dlp',
      run: () => scrapeWithYtdlp(targetUrl, resolved, deps),
    },
    {
      name: 'fxinstagram',
      run: () =>
        scrapeMetaTagsFromEndpoint(`https://www.fxinstagram.com/${segment}/${shortcode}/`, {
          source: 'fxinstagram',
          baseOrigin: 'https://www.fxinstagram.com',
          parsed: resolved,
          deps,
        }),
    },
    {
      name: 'eeinstagram',
      run: () =>
        scrapeMetaTagsFromEndpoint(`https://www.eeinstagram.com/${segment}/${shortcode}/`, {
          source: 'eeinstagram',
          baseOrigin: 'https://www.eeinstagram.com',
          parsed: resolved,
          deps,
        }),
    },
    {
      name: 'instagram-embed',
      run: () =>
        scrapeMetaTagsFromEndpoint(
          `https://www.instagram.com/p/${shortcode}/embed/captioned/`,
          {
            source: 'instagram-embed',
            baseOrigin: 'https://www.instagram.com',
            parsed: resolved,
            headers: { 'User-Agent': BROWSER_UA },
            deps,
          }
        ),
    },
  ];

  const errors = [];
  for (const engine of engines) {
    try {
      const result = await engine.run(targetUrl, resolved);
      if (result && result.ok && Array.isArray(result.medias) && result.medias.length > 0) {
        return result;
      }
      errors.push(`${engine.name}: sin resultados`);
    } catch (err) {
      errors.push(`${engine.name}: ${err?.message || 'error'}`);
    }
  }

  return {
    ok: false,
    error: 'EXTRACTION_FAILED',
    url: targetUrl,
    shortcode,
    errors,
    message:
      'No se pudo extraer contenido descargable. Verifica que la cuenta/publicación sea pública e inténtalo nuevamente.',
  };
}

function buildDownloadHeaders(source, url) {
  const headers = { 'User-Agent': BROWSER_UA };
  if (source === 'vidssave' || (url && url.includes('vidssave.com'))) {
    headers.Referer = 'https://vidssave.com/';
    headers.Origin = 'https://vidssave.com';
  } else if (source === 'eeinstagram' || (url && url.includes('eeinstagram.com'))) {
    headers.Referer = 'https://www.eeinstagram.com/';
  } else {
    headers.Referer = 'https://www.instagram.com/';
  }
  return headers;
}

async function createTempMergePath(ext = '.mp4') {
  const dir = path.join(os.tmpdir(), 'ikai-ig-dl');
  await mkdir(dir, { recursive: true });
  return path.join(dir, `ig_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
}

async function looksLikeTextOrHtml(filePath) {
  let fh;
  try {
    fh = await open(filePath, 'r');
    const buf = Buffer.alloc(256);
    const { bytesRead } = await fh.read(buf, 0, 256, 0);
    const head = buf.subarray(0, bytesRead).toString('utf8').trimStart();
    return /^<(!doctype|html|xml|head|body)\b|^\{[\s\S]*\}$/i.test(head);
  } catch {
    return false;
  } finally {
    await fh?.close().catch(() => {});
  }
}

/**
 * Downloads a single scraped Instagram media item to disk via streaming (0 RAM bloat)
 * or yt-dlp + ffmpeg merge fallback when only separate DASH tracks exist, verifying
 * magic bytes and WhatsApp size limits. Caller must clean up `filePath`.
 *
 * @param {object} item - Item from `scrapeInstagram().medias`
 * @param {object} [deps] - Optional injectable helpers for testing
 * @returns {Promise<{ filePath: string, mime: string, ext: string, sizeBytes: number, type: 'video'|'image' }>}
 */
export async function downloadInstagramMedia(item, deps = {}) {
  if (!item) throw new Error('Elemento multimedia vacío.');

  const maxBytes = deps.maxBytes || LIMITS.MEDIA_MAX_BYTES;
  const preValidate = deps.preValidateUrl || preValidateUrl;
  const toDisk = deps.streamToDisk || streamToDisk;
  const detectType = deps.fileTypeFromFile || fileTypeFromFile;
  const cleanup = deps.cleanupFile || cleanupFile;
  let filePath = null;

  try {
    if (item.needsYtdlpMerge && item.pageUrl) {
      filePath = await createTempMergePath('.mp4');
      const bin = deps.ytdlpBin || resolveYtdlpBinary();
      const args = [
        '--no-warnings',
        '-f',
        'bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b',
        '--merge-output-format',
        'mp4',
        '--force-overwrites',
        '-o',
        filePath,
      ];
      if (ffmpegPath && existsSync(ffmpegPath)) {
        args.push('--ffmpeg-location', ffmpegPath);
      }
      if (item.playlistIndex > 0) {
        args.push('-I', String(item.playlistIndex));
      }
      args.push(item.pageUrl);
      const runner = deps.execFileAsync || execFileAsync;
      await runner(bin, args, { timeout: 90000, maxBuffer: 10 * 1024 * 1024 });
    } else {
      const candidates = [item.url, item.fallbackUrl].filter(
        (u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx
      );
      if (candidates.length === 0) {
        throw new Error('No hay URL de descarga disponible para este elemento.');
      }
      let lastErr = null;
      for (const candidateUrl of candidates) {
        try {
          const headers = buildDownloadHeaders(item.source, candidateUrl);
          const pre = await preValidate(candidateUrl, { headers, maxBytes });
          if (!pre.ok) {
            throw new Error(pre.error);
          }
          filePath = await toDisk(candidateUrl, {
            headers,
            maxBytes,
            timeout: 120000,
            ext: item.type === 'video' ? '.mp4' : '.jpg',
            estimatedMB: item.type === 'video' ? 35 : 5,
          });
          lastErr = null;
          break;
        } catch (err) {
          await cleanup(filePath);
          filePath = null;
          lastErr = err;
        }
      }
      if (lastErr) throw lastErr;
    }

    if (!filePath || !existsSync(filePath)) {
      throw new Error('El archivo descargado no existe en disco.');
    }

    const stats = await stat(filePath);
    const sizeBytes = stats?.size || getFileSize(filePath);
    if (!sizeBytes || sizeBytes < 512) {
      throw new Error('El archivo descargado está vacío o corrupto.');
    }
    if (sizeBytes > maxBytes) {
      throw new Error(`El archivo supera el límite máximo permitido (${Math.round(maxBytes / 1048576)} MB).`);
    }

    const detected = await detectType(filePath);
    const detectedMime = detected?.mime || '';
    if (detectedMime && !/^(?:video|image)\//i.test(detectedMime)) {
      throw new Error(`Formato no válido recibido (${detectedMime}).`);
    }
    if (!detectedMime && (await looksLikeTextOrHtml(filePath))) {
      throw new Error('El servidor devolvió HTML/texto en lugar del archivo multimedia.');
    }

    const fallbackType = item.type === 'video' ? 'video' : 'image';
    const mime =
      detectedMime || (fallbackType === 'video' ? 'video/mp4' : 'image/jpeg');
    const ext = detected?.ext || (fallbackType === 'video' ? 'mp4' : 'jpg');

    return {
      filePath,
      mime,
      ext,
      sizeBytes,
      type: mime.startsWith('video/') ? 'video' : 'image',
    };
  } catch (err) {
    await cleanup(filePath);
    throw err;
  }
}
