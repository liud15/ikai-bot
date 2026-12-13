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

const FB_HOST_RE =
  /^(?:www\.|m\.|mbasic\.|web\.|touch\.|l\.)?(?:facebook\.com|fb\.watch|fb\.gg|fb\.com)$/i;
const FB_URL_RE =
  /https?:\/\/[^\s<>"'`)\]]+|(?:www\.|m\.|mbasic\.|web\.)?(?:facebook\.com|fb\.watch|fb\.gg)\/[^\s<>"'`)\]]+/gi;
const TRACKING_PARAMS = new Set([
  'mibextid',
  'rdid',
  'share_url',
  'utm_source',
  'utm_medium',
  'utm_campaign',
  'utm_content',
  'utm_term',
  'fbclid',
  '__tn__',
  'ref',
  'refsrc',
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
 * Decodes HTML entities and escaped JSON URL sequences (`\/`, `\u0025`, `\u0026`).
 *
 * @param {string} str - Raw string from HTML/JSON
 * @returns {string} Decoded string
 */
export function decodeFacebookEscapes(str) {
  if (!str || typeof str !== 'string') return '';
  return str
    .replace(/\\u0025/gi, '%')
    .replace(/\\u0026/gi, '&')
    .replace(/\\u003[cC]/g, '<')
    .replace(/\\u003[eE]/g, '>')
    .replace(/\\\//g, '/')
    .replace(/&amp;/g, '&')
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#039;|&#39;/gi, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>');
}

/**
 * Extracts the first Facebook/fb.watch URL from arbitrary message text.
 *
 * @param {string} input - Raw text or URL
 * @returns {string|null} Cleaned candidate URL or null
 */
export function extractFacebookUrl(input) {
  if (!input || typeof input !== 'string') return null;
  const matches = input.match(FB_URL_RE);
  if (!matches) return null;

  for (const raw of matches) {
    const cleaned = raw.replace(/[.,;!?)]+$/, '');
    const withProto = /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
    try {
      const parsed = new URL(withProto);
      if (FB_HOST_RE.test(parsed.hostname)) {
        return withProto;
      }
    } catch {
      // Skip malformed candidate URL
    }
  }
  return null;
}

function unwrapRedirectTarget(parsed) {
  const host = parsed.hostname.toLowerCase();
  if ((host === 'l.facebook.com' || host.endsWith('.facebook.com')) && parsed.pathname === '/l.php') {
    const target = parsed.searchParams.get('u');
    if (target) return target;
  }
  if (parsed.pathname.startsWith('/login') && parsed.searchParams.has('next')) {
    const nextUrl = parsed.searchParams.get('next');
    if (nextUrl) return nextUrl;
  }
  return '';
}

/**
 * Parses and canonicalizes a Facebook Watch, Reel, Video, Post, Photo, or Share URL.
 * Rejects profile homepages or empty domain URLs cleanly by returning null.
 *
 * @param {string} rawUrl - Candidate URL
 * @returns {object|null} Parsed metadata `{ url, canonicalUrl, kind, videoId }`
 */
export function parseFacebookUrl(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const withProto = /^https?:\/\//i.test(rawUrl.trim()) ? rawUrl.trim() : `https://${rawUrl.trim()}`;

  let parsed;
  try {
    parsed = new URL(withProto);
  } catch {
    return null;
  }

  if (!FB_HOST_RE.test(parsed.hostname)) return null;

  const unwrapped = unwrapRedirectTarget(parsed);
  if (unwrapped && unwrapped !== rawUrl) {
    return parseFacebookUrl(unwrapped);
  }

  const host = parsed.hostname.toLowerCase();
  const pathname = parsed.pathname.replace(/\/+$/, '') || '/';

  // 1. Shorteners: fb.watch/CODE or fb.gg/CODE
  if (/^(?:www\.)?fb\.(?:watch|gg)$/i.test(host)) {
    const code = pathname.replace(/^\/+/, '');
    if (!code) return null;
    const canonicalUrl = `https://${host}/${code}/`;
    return { url: canonicalUrl, canonicalUrl, kind: 'short', videoId: code };
  }

  // 2. /share/r/..., /share/v/..., /share/p/..., /share/...
  const shareMatch = pathname.match(/^\/share\/(?:(r|v|p)\/)?([A-Za-z0-9._-]+)/i);
  if (shareMatch) {
    const sub = shareMatch[1] ? `${shareMatch[1].toLowerCase()}/` : '';
    const canonicalUrl = `https://www.facebook.com/share/${sub}${shareMatch[2]}/`;
    return { url: canonicalUrl, canonicalUrl, kind: 'share', videoId: shareMatch[2] };
  }

  // 3. /reel/ID or /reels/ID
  const reelMatch = pathname.match(/^\/reels?\/([A-Za-z0-9._-]+)/i);
  if (reelMatch) {
    const id = reelMatch[1];
    const canonicalUrl = `https://www.facebook.com/reel/${id}/`;
    return { url: canonicalUrl, canonicalUrl, kind: 'reel', videoId: id };
  }

  // 4. /watch/?v=ID or /watch/ID or /video.php?v=ID
  const vParam = parsed.searchParams.get('v');
  if ((/^\/watch(?:\/live)?$/i.test(pathname) || /^\/video\.php$/i.test(pathname)) && vParam) {
    const canonicalUrl = `https://www.facebook.com/watch/?v=${vParam}`;
    return { url: canonicalUrl, canonicalUrl, kind: 'watch', videoId: vParam };
  }
  const watchPathMatch = pathname.match(/^\/watch\/([0-9]{5,})/i);
  if (watchPathMatch) {
    const canonicalUrl = `https://www.facebook.com/watch/?v=${watchPathMatch[1]}`;
    return { url: canonicalUrl, canonicalUrl, kind: 'watch', videoId: watchPathMatch[1] };
  }

  // 5. /<page>/videos/[title/]ID or /<page>/videos/vb.<num>/ID
  const userVidMatch = pathname.match(/^\/[^/]+\/videos\/(?:[^/]+\/)*([0-9]{5,})$/i);
  if (userVidMatch) {
    const cleanParams = new URLSearchParams();
    for (const [k, v] of parsed.searchParams.entries()) {
      if (!TRACKING_PARAMS.has(k.toLowerCase())) cleanParams.set(k, v);
    }
    const qs = cleanParams.toString();
    const canonicalUrl = `https://www.facebook.com${pathname}/`;
    return {
      url: qs ? `${canonicalUrl}?${qs}` : canonicalUrl,
      canonicalUrl,
      kind: 'video',
      videoId: userVidMatch[1],
    };
  }

  // 6. /groups/<id>/permalink/<id> or /<page>/posts/<id> or /permalink.php or /story.php or /photo
  if (/^\/(?:groups\/[^/]+\/permalink\/[^/]+|[^/]+\/posts\/[^/]+|permalink\.php|story\.php|photo(?:\.php)?)/i.test(pathname)) {
    const isPhoto = /^\/photo/i.test(pathname);
    const id =
      parsed.searchParams.get('fbid') ||
      parsed.searchParams.get('story_fbid') ||
      parsed.searchParams.get('v') ||
      pathname.split('/').pop() ||
      'post';
    const cleanParams = new URLSearchParams();
    for (const [k, v] of parsed.searchParams.entries()) {
      if (!TRACKING_PARAMS.has(k.toLowerCase())) cleanParams.set(k, v);
    }
    const qs = cleanParams.toString();
    const canonicalUrl = `https://www.facebook.com${pathname}${qs ? `?${qs}` : ''}`;
    return {
      url: canonicalUrl,
      canonicalUrl,
      kind: isPhoto ? 'photo' : 'post',
      videoId: id,
    };
  }

  return null;
}

/**
 * Resolves `fb.watch`, `fb.gg`, and `facebook.com/share/...` URLs through HTTP
 * redirects (including unwrapping `/login/?next=...` redirects) to their canonical URL.
 *
 * @param {string|object} rawUrl - URL string or parsed descriptor
 * @param {object} [deps] - Optional injectable HTTP client for testing
 * @returns {Promise<object|null>} Resolved parsed URL info
 */
export async function resolveFacebookUrl(rawUrl, deps = {}) {
  const initial = typeof rawUrl === 'string' ? parseFacebookUrl(rawUrl) : rawUrl;
  if (!initial) return null;
  if (initial.kind !== 'short' && initial.kind !== 'share') return initial;

  const http = deps.axios || axios;
  try {
    const res = await http.get(initial.canonicalUrl, {
      maxRedirects: 8,
      timeout: 12000,
      headers: {
        'User-Agent': BROWSER_UA,
        Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9',
        'Sec-Fetch-Mode': 'navigate',
      },
      validateStatus: (s) => s >= 200 && s < 400,
    });

    const redirectedUrl = res?.request?.res?.responseUrl || res?.headers?.location;
    if (redirectedUrl) {
      const reparsed = parseFacebookUrl(redirectedUrl);
      if (reparsed && reparsed.kind !== 'short' && reparsed.kind !== 'share') {
        return reparsed;
      }
    }

    if (typeof res?.data === 'string') {
      const htmlMatch = res.data.match(
        /https?:\/\/(?:www\.)?facebook\.com\/(?:reel\/[0-9]+|watch\/\?v=[0-9]+|[^/"'\s]+\/videos\/[0-9]+)/i
      );
      if (htmlMatch) {
        const reparsed = parseFacebookUrl(decodeFacebookEscapes(htmlMatch[0]));
        if (reparsed) return reparsed;
      }
    }
  } catch {
    // Keep original short/share URL so downstream extractors (yt-dlp/vidssave) can attempt it too
  }
  return initial;
}

/**
 * Checks that a scraped media asset URL is valid HTTP(S) and not a static UI sprite or icon.
 *
 * @param {string} url - Candidate asset URL
 * @returns {boolean} True if likely valid media URL
 */
export function isValidFbAssetUrl(url) {
  if (!url || typeof url !== 'string') return false;
  if (!/^https?:\/\//i.test(url)) return false;
  return !/static\.xx\.fbcdn\.net|\/rsrc\.php|safe_image\.php|emoji\.php|s150x150|\.svg(?:$|\?)/i.test(
    url
  );
}

function buildNavigationHeaders() {
  return {
    'User-Agent': BROWSER_UA,
    Accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
    'Accept-Language': 'en-US,en;q=0.9',
    'Sec-Fetch-Site': 'none',
    'Sec-Fetch-Mode': 'navigate',
    'Sec-Fetch-Dest': 'document',
  };
}

function firstValidEscapedMatch(html, patterns) {
  for (const re of patterns) {
    const match = html.match(re);
    if (!match?.[1]) continue;
    const candidate = decodeFacebookEscapes(match[1]).trim();
    if (isValidFbAssetUrl(candidate)) return candidate;
  }
  return '';
}

/**
 * Parses HD/SD progressive video URLs (and image posts if no video present) directly
 * from Facebook SSR HTML or plugin embed HTML.
 *
 * @param {string} html - Raw HTML returned by facebook.com
 * @param {object} parsed - Parsed URL metadata
 * @returns {object|null} Normalized result or null
 */
export function extractFacebookMediaFromHtml(html, parsed) {
  if (!html || typeof html !== 'string') return null;

  const $ = cheerio.load(html);
  const hdUrl = firstValidEscapedMatch(html, [
    /"browser_native_hd_url"\s*:\s*"([^"]+)"/,
    /"playable_url_quality_hd"\s*:\s*"([^"]+)"/,
    /"hd_src_no_ratelimit"\s*:\s*"([^"]+)"/,
    /"hd_src"\s*:\s*"([^"]+)"/,
  ]);
  const sdUrl = firstValidEscapedMatch(html, [
    /"browser_native_sd_url"\s*:\s*"([^"]+)"/,
    /"playable_url"\s*:\s*"([^"]+)"/,
    /"sd_src_no_ratelimit"\s*:\s*"([^"]+)"/,
    /"sd_src"\s*:\s*"([^"]+)"/,
  ]);

  const ogVideo =
    $('meta[property="og:video:secure_url"]').attr('content') ||
    $('meta[property="og:video"]').attr('content') ||
    '';
  const cleanOgVideo = isValidFbAssetUrl(decodeFacebookEscapes(ogVideo))
    ? decodeFacebookEscapes(ogVideo)
    : '';

  const rawTitle =
    $('meta[property="og:title"]').attr('content') ||
    $('meta[property="og:description"]').attr('content') ||
    $('title').text() ||
    '';
  const cleanTitle = decodeFacebookEscapes(rawTitle)
    .replace(/\s*\|\s*Facebook\s*$/i, '')
    .replace(/^Facebook\s*$/i, '')
    .trim();

  const uploaderMatch = html.match(/"ownerName"\s*:\s*"([^"]+)"|"author_name"\s*:\s*"([^"]+)"/);
  const author = decodeFacebookEscapes(uploaderMatch?.[1] || uploaderMatch?.[2] || '').trim();

  const primaryVideo = hdUrl || sdUrl || cleanOgVideo;
  if (primaryVideo) {
    const quality = hdUrl ? 'HD' : sdUrl ? 'SD' : 'MP4';
    const media = {
      type: 'video',
      url: primaryVideo,
      quality,
      source: 'facebook-native',
    };
    if (hdUrl && sdUrl && sdUrl !== hdUrl) {
      media.fallbackUrl = sdUrl;
    }
    return {
      ok: true,
      source: 'facebook-native',
      url: parsed?.canonicalUrl || '',
      videoId: parsed?.videoId || '',
      kind: parsed?.kind || 'video',
      author,
      title: cleanTitle,
      medias: [media],
    };
  }

  // Fallback for photo / post links that contain no video
  if (parsed?.kind === 'photo' || parsed?.kind === 'post' || parsed?.kind === 'share') {
    const ogImg = decodeFacebookEscapes($('meta[property="og:image"]').attr('content') || '');
    const jsonImg = firstValidEscapedMatch(html, [
      /"image"\s*:\s*\{\s*"uri"\s*:\s*"([^"]+scontent[^"]+)"/,
      /"full_picture"\s*:\s*"([^"]+)"/,
    ]);
    const imageUrl = jsonImg || (isValidFbAssetUrl(ogImg) && /scontent|fbcdn/i.test(ogImg) ? ogImg : '');
    if (imageUrl) {
      return {
        ok: true,
        source: 'facebook-native',
        url: parsed?.canonicalUrl || '',
        videoId: parsed?.videoId || '',
        kind: 'photo',
        author,
        title: cleanTitle,
        medias: [{ type: 'image', url: imageUrl, quality: 'HD', source: 'facebook-native' }],
      };
    }
  }

  return null;
}

/**
 * Engine 1: Scrapes directly from Facebook SSR pages and `/plugins/video.php` embed.
 *
 * @param {string} url - Canonical URL
 * @param {object} parsed - Parsed URL metadata
 * @param {object} [deps] - Optional injectable HTTP client
 * @returns {Promise<object|null>} Extracted media result or null
 */
export async function scrapeWithFacebookNative(url, parsed, deps = {}) {
  const http = deps.axios || axios;
  const timeout = deps.timeoutMs || 14000;
  const headers = buildNavigationHeaders();

  const endpoints = [
    url,
    `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(url)}&show_text=false`,
  ];
  if (parsed?.kind === 'reel' && /^\d+$/.test(parsed?.videoId || '')) {
    endpoints.push(`https://www.facebook.com/watch/?v=${parsed.videoId}`);
  }

  for (const endpoint of endpoints) {
    try {
      const res = await http.get(endpoint, { timeout, headers });
      const extracted = extractFacebookMediaFromHtml(String(res?.data || ''), parsed);
      if (extracted?.ok) return extracted;
    } catch {
      // Try next native endpoint
    }
  }
  return null;
}

/**
 * Chooses the best muxed/progressive Facebook stream from yt-dlp formats, attaching
 * SD as a fallback URL if HD is picked, or requesting ffmpeg merge if DASH-only.
 *
 * @param {object} info - yt-dlp JSON info object
 * @returns {object|null} Selected media descriptor
 */
export function pickBestYtdlpFbFormat(info) {
  if (!info || typeof info !== 'object') return null;
  const formats = Array.isArray(info.formats) ? info.formats : [];

  const hdFmt = formats.find(
    (f) => String(f.format_id).toLowerCase() === 'hd' && f.url && isValidFbAssetUrl(f.url)
  );
  const sdFmt = formats.find(
    (f) => String(f.format_id).toLowerCase() === 'sd' && f.url && isValidFbAssetUrl(f.url)
  );

  if (hdFmt) {
    return {
      type: 'video',
      url: hdFmt.url,
      fallbackUrl: sdFmt?.url || undefined,
      quality: 'HD',
      source: 'yt-dlp',
    };
  }
  if (sdFmt) {
    return {
      type: 'video',
      url: sdFmt.url,
      quality: 'SD',
      source: 'yt-dlp',
    };
  }

  // Explicitly muxed formats (both audio and video codecs present)
  const muxed = formats
    .filter(
      (f) =>
        f.url &&
        isValidFbAssetUrl(f.url) &&
        f.vcodec &&
        f.vcodec !== 'none' &&
        f.acodec &&
        f.acodec !== 'none'
    )
    .sort((a, b) => (b.height || 0) - (a.height || 0) || (b.tbr || 0) - (a.tbr || 0));

  if (muxed.length > 0) {
    const best = muxed[0];
    const lowestMuxed = muxed[muxed.length - 1];
    return {
      type: 'video',
      url: best.url,
      fallbackUrl: lowestMuxed.url !== best.url ? lowestMuxed.url : undefined,
      quality: best.height ? `${best.height}p` : 'HD',
      source: 'yt-dlp',
    };
  }

  // Separate DASH video + DASH audio requiring local ffmpeg merge
  const hasVideoDash = formats.some((f) => f.vcodec && f.vcodec !== 'none');
  const hasAudioDash = formats.some((f) => f.acodec && f.acodec !== 'none' && (!f.vcodec || f.vcodec === 'none'));
  if ((hasVideoDash && hasAudioDash) || Array.isArray(info.requested_formats)) {
    return {
      type: 'video',
      url: '',
      needsYtdlpMerge: true,
      pageUrl: info.webpage_url || info.original_url || '',
      quality: 'HD',
      source: 'yt-dlp',
    };
  }

  if (info.url && isValidFbAssetUrl(info.url)) {
    return {
      type: 'video',
      url: info.url,
      quality: info.height ? `${info.height}p` : 'HD',
      source: 'yt-dlp',
    };
  }

  return null;
}

/**
 * Engine 2: Uses local yt-dlp to extract Facebook Reels, Watch videos, or DASH manifests.
 *
 * @param {string} url - Canonical URL
 * @param {object} parsed - Parsed URL metadata
 * @param {object} [deps] - Optional injectable dependencies
 * @returns {Promise<object|null>} Normalized result or null
 */
export async function scrapeWithYtdlpFb(url, parsed, deps = {}) {
  const runner = deps.execFileAsync || execFileAsync;
  const bin = deps.ytdlpBin || resolveYtdlpBinary();

  const { stdout } = await runner(bin, ['--no-warnings', '--no-playlist', '-J', url], {
    timeout: deps.timeoutMs || 25000,
    maxBuffer: 15 * 1024 * 1024,
  });

  if (!stdout) return null;
  const info = JSON.parse(stdout);
  const picked = pickBestYtdlpFbFormat(info);
  if (!picked) return null;

  if (picked.needsYtdlpMerge && !picked.pageUrl) {
    picked.pageUrl = url;
  }

  return {
    ok: true,
    source: 'yt-dlp',
    url: parsed?.canonicalUrl || url,
    videoId: parsed?.videoId || info.id || '',
    kind: parsed?.kind || 'video',
    author: info.uploader || info.channel || '',
    title: info.title || info.description || '',
    medias: [picked],
  };
}

/**
 * Engine 3: Backup extractor via VidsSave (`lib/vidssave.js`) avoiding audio-only resources.
 *
 * @param {string} url - Canonical URL
 * @param {object} parsed - Parsed URL metadata
 * @param {object} [deps] - Optional dependencies
 * @returns {Promise<object|null>} Normalized result or null
 */
export async function scrapeWithVidsSaveFb(url, parsed, deps = {}) {
  const scraper = deps.vidssaveScraper || vidssaveScraper;
  let timer;
  const raw = await Promise.race([
    scraper.getResources(url),
    new Promise((_, reject) => {
      timer = setTimeout(() => reject(new Error('VidsSave timeout')), deps.timeoutMs || 18000);
    }),
  ]).finally(() => clearTimeout(timer));

  if (!raw || !Array.isArray(raw.resources) || raw.resources.length === 0) return null;

  const videoCandidates = raw.resources.filter((r) => r.type === 'video');
  const pool = videoCandidates.length > 0 ? videoCandidates : raw.resources;
  if (pool.length === 0) return null;

  // Pick lowest-risk standard MP4 first (720p/1080p before 4K to respect WhatsApp size limits)
  const ordered = [...pool].sort((a, b) => {
    const score = (q = '') => {
      const s = String(q).toLowerCase();
      if (s.includes('720')) return 100;
      if (s.includes('1080')) return 90;
      if (s.includes('480')) return 80;
      if (s.includes('sd') || s.includes('360')) return 70;
      if (s.includes('1440') || s.includes('2k')) return 50;
      if (s.includes('2160') || s.includes('4k')) return 30;
      return 60;
    };
    return score(b.quality) - score(a.quality);
  });

  const primary = ordered[0];
  const secondary = ordered.find((r) => r.resource_content !== primary.resource_content);

  const resolveLink = async (item) => {
    if (!item) return '';
    if (item.download_url && isValidFbAssetUrl(item.download_url)) return item.download_url;
    if (item.resource_content) {
      try {
        const urlResolved = await scraper.resolveDownloadLink(item.resource_content, 10);
        if (urlResolved && isValidFbAssetUrl(urlResolved)) return urlResolved;
      } catch {
        return '';
      }
    }
    return '';
  };

  const primaryUrl = await resolveLink(primary);
  if (!primaryUrl) return null;
  const fallbackUrl = secondary ? await resolveLink(secondary) : '';

  const isImg = /picture|image|photo|jpg|jpeg|png|webp/i.test(`${primary.type} ${primary.format}`);
  const item = {
    type: isImg ? 'image' : 'video',
    url: primaryUrl,
    quality: primary.quality || 'HD',
    source: 'vidssave',
  };
  if (fallbackUrl && fallbackUrl !== primaryUrl) item.fallbackUrl = fallbackUrl;

  return {
    ok: true,
    source: 'vidssave',
    url: parsed?.canonicalUrl || url,
    videoId: parsed?.videoId || raw.id || '',
    kind: parsed?.kind || 'video',
    author: raw.user_item?.nickname || '',
    title: /^Facebook_\d+$/i.test(raw.title || '') ? '' : raw.title || '',
    medias: [item],
  };
}

/**
 * Multi-engine Facebook scraper. Resolves short links and share URLs, then cascades
 * through direct Facebook native SSR -> yt-dlp -> VidsSave.
 *
 * @param {string} rawInput - Facebook URL or message containing one
 * @param {object} [deps] - Optional injectable engines for unit testing
 * @returns {Promise<object>} `{ ok, source, url, videoId, kind, author, title, medias }`
 */
export async function scrapeFacebook(rawInput, deps = {}) {
  const candidate =
    extractFacebookUrl(rawInput) || (typeof rawInput === 'string' ? rawInput.trim() : '');
  const initialParsed = parseFacebookUrl(candidate);
  if (!initialParsed) {
    return {
      ok: false,
      error: 'INVALID_URL',
      message:
        'El enlace proporcionado no corresponde a un video, reel o publicación válida de Facebook.',
    };
  }

  const resolved = await resolveFacebookUrl(initialParsed, deps);
  const targetUrl = resolved.canonicalUrl;

  const engines = deps.engines || [
    { name: 'facebook-native', run: () => scrapeWithFacebookNative(targetUrl, resolved, deps) },
    { name: 'yt-dlp', run: () => scrapeWithYtdlpFb(targetUrl, resolved, deps) },
    { name: 'vidssave', run: () => scrapeWithVidsSaveFb(targetUrl, resolved, deps) },
  ];

  const errors = [];
  for (const engine of engines) {
    try {
      const result = await engine.run(targetUrl, resolved);
      if (result?.ok && Array.isArray(result.medias) && result.medias.length > 0) {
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
    videoId: resolved.videoId,
    errors,
    message:
      'No se pudo extraer el video. Verifica que la publicación sea pública o no tenga restricción de edad/sesión.',
  };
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

async function createTempMergePath(ext = '.mp4') {
  const dir = path.join(os.tmpdir(), 'ikai-fb-dl');
  await mkdir(dir, { recursive: true });
  return path.join(dir, `fb_${Date.now()}_${Math.random().toString(36).slice(2, 8)}${ext}`);
}

/**
 * Downloads a Facebook media item cleanly to disk with SD fallback when HD fails or
 * exceeds `maxBytes`, or executes `yt-dlp + ffmpeg` merge when only separate DASH tracks exist.
 * Caller must delete `filePath` when done.
 *
 * @param {object} item - Item from `scrapeFacebook().medias`
 * @param {object} [deps] - Optional injectable helpers for testing
 * @returns {Promise<{ filePath: string, mime: string, ext: string, sizeBytes: number, type: 'video'|'image', quality: string }>}
 */
export async function downloadFacebookMedia(item, deps = {}) {
  if (!item) throw new Error('Elemento multimedia vacío.');

  const maxBytes = deps.maxBytes || LIMITS.MEDIA_MAX_BYTES;
  const preValidate = deps.preValidateUrl || preValidateUrl;
  const toDisk = deps.streamToDisk || streamToDisk;
  const detectType = deps.fileTypeFromFile || fileTypeFromFile;
  const cleanup = deps.cleanupFile || cleanupFile;
  let filePath = null;
  let usedFallback = false;

  try {
    if (item.needsYtdlpMerge && item.pageUrl) {
      filePath = await createTempMergePath('.mp4');
      const bin = deps.ytdlpBin || resolveYtdlpBinary();
      const args = [
        '--no-warnings',
        '--no-playlist',
        '-f',
        'bv*[vcodec^=avc1]+ba[ext=m4a]/bv*[ext=mp4]+ba[ext=m4a]/b[ext=mp4]/bv*+ba/b',
        '--merge-output-format',
        'mp4',
        '--force-overwrites',
        '-o',
        filePath,
      ];
      if (ffmpegPath && existsSync(ffmpegPath)) {
        args.push('--ffmpeg-location', ffmpegPath);
      }
      args.push(item.pageUrl);
      const runner = deps.execFileAsync || execFileAsync;
      await runner(bin, args, { timeout: 120000, maxBuffer: 10 * 1024 * 1024 });
    } else {
      const candidates = [item.url, item.fallbackUrl].filter(
        (u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx
      );
      if (candidates.length === 0) {
        throw new Error('No hay URL de descarga disponible para este video.');
      }

      let lastErr = null;
      for (let i = 0; i < candidates.length; i += 1) {
        const candidateUrl = candidates[i];
        try {
          const headers = {
            'User-Agent': BROWSER_UA,
            Referer: item.source === 'vidssave' ? 'https://vidssave.com/' : 'https://www.facebook.com/',
          };
          const pre = await preValidate(candidateUrl, { headers, maxBytes });
          if (!pre.ok) throw new Error(pre.error);

          filePath = await toDisk(candidateUrl, {
            headers,
            maxBytes,
            timeout: 180000,
            ext: item.type === 'image' ? '.jpg' : '.mp4',
            estimatedMB: item.type === 'image' ? 5 : 40,
          });
          usedFallback = i > 0;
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

    const fallbackType = item.type === 'image' ? 'image' : 'video';
    const mime = detectedMime || (fallbackType === 'image' ? 'image/jpeg' : 'video/mp4');
    const ext = detected?.ext || (fallbackType === 'image' ? 'jpg' : 'mp4');

    return {
      filePath,
      mime,
      ext,
      sizeBytes,
      type: mime.startsWith('image/') ? 'image' : 'video',
      quality: usedFallback ? 'SD' : item.quality || 'HD',
    };
  } catch (err) {
    await cleanup(filePath);
    throw err;
  }
}
