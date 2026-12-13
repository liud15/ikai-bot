import { existsSync } from 'node:fs';
import { open, stat } from 'node:fs/promises';
import axios from 'axios';
import * as cheerio from 'cheerio';
import {
  LIMITS,
  cleanupFile,
  fmtSize,
  getFileSize,
  preValidateUrl,
  streamToDisk,
} from './download-utils.js';

const BROWSER_UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';

export const MAX_APK_BYTES = Math.min(LIMITS.DOCUMENT_MAX_BYTES, 1000 * 1024 * 1024); // 1000 MB

const PACKAGE_ID_RE = /^[a-z][a-z0-9_]*(?:\.[a-z0-9_]+)+$/i;

function parseSizeToBytes(sizeStr = '') {
  const match = String(sizeStr).match(/([\d.]+)\s*(GB|GiB|MB|MiB|KB|KiB|B)/i);
  if (!match) return 0;
  const num = Number.parseFloat(match[1]);
  const unit = match[2].toUpperCase();
  if (unit.startsWith('G')) return Math.round(num * 1024 * 1024 * 1024);
  if (unit.startsWith('M')) return Math.round(num * 1024 * 1024);
  if (unit.startsWith('K')) return Math.round(num * 1024);
  return Math.round(num);
}

/**
 * Parses an APK user input: plain search text, Android package ID, Google Play URL,
 * or F-Droid / Aptoide URL.
 *
 * @param {string} rawInput - Text passed to `.apk`
 * @returns {{ kind: 'package'|'search', packageName: string, query: string, preferStore: string }|null}
 */
export function parseApkQuery(rawInput) {
  if (!rawInput || typeof rawInput !== 'string') return null;
  const trimmed = rawInput.trim();
  if (!trimmed) return null;

  if (/^https?:\/\//i.test(trimmed)) {
    try {
      const u = new URL(trimmed);
      if (u.hostname.includes('play.google.com')) {
        const id = u.searchParams.get('id');
        if (id && PACKAGE_ID_RE.test(id)) {
          return { kind: 'package', packageName: id, query: id, preferStore: '' };
        }
      }
      if (u.hostname.includes('f-droid.org')) {
        const m = u.pathname.match(/\/packages\/([a-zA-Z0-9._]+)/i);
        if (m?.[1] && PACKAGE_ID_RE.test(m[1])) {
          return { kind: 'package', packageName: m[1], query: m[1], preferStore: 'fdroid' };
        }
      }
      if (u.hostname.includes('aptoide.com')) {
        const slug = u.hostname.split('.')[0];
        if (slug && !['ws75', 'en', 'www', 'pool'].includes(slug.toLowerCase())) {
          return { kind: 'search', packageName: '', query: slug.replace(/-/g, ' '), preferStore: 'aptoide' };
        }
      }
    } catch {
      // Treat malformed URL text as search query below
    }
  }

  if (PACKAGE_ID_RE.test(trimmed)) {
    return { kind: 'package', packageName: trimmed, query: trimmed, preferStore: '' };
  }

  return { kind: 'search', packageName: '', query: trimmed, preferStore: '' };
}

/**
 * Resolves official Android package IDs for an app name using Google Play search.
 * Fails softly returning an empty array when unavailable.
 *
 * @param {string} query - App search query
 * @param {object} [deps] - Optional injectable HTTP client
 * @returns {Promise<string[]>} Ordered unique package IDs
 */
export async function resolvePlayStorePackages(query, deps = {}) {
  const http = deps.axios || axios;
  try {
    const res = await http.get(
      `https://play.google.com/store/search?q=${encodeURIComponent(query)}&c=apps&hl=es&gl=us`,
      {
        timeout: deps.timeoutMs || 7000,
        headers: { 'User-Agent': BROWSER_UA, Accept: 'text/html,application/xhtml+xml' },
      }
    );
    const html = String(res?.data || '');
    const pkgs = [...html.matchAll(/\/store\/apps\/details\?id=([a-zA-Z0-9._]+)/g)].map((m) => m[1]);
    return [...new Set(pkgs)].slice(0, 6);
  } catch {
    return [];
  }
}

function isSuspectAptoideVersion(versionObj, maxVersionSize = 0) {
  if (!versionObj) return true;
  const rank = String(versionObj?.file?.malware?.rank || '').toUpperCase();
  if (rank === 'WARNING' || rank === 'CRITICAL') return true;

  const ver = String(versionObj?.file?.vername || '').trim();
  const size = Number(versionObj?.file?.filesize || versionObj?.size || 0);

  if (/^99+\.9+/i.test(ver) || /-wv$/i.test(ver)) return true;
  // Detect tiny community stubs (<512 KB) when a much larger full build exists in versions history
  if (size > 0 && size < 512 * 1024 && maxVersionSize >= 5 * 1024 * 1024) return true;
  return false;
}

/**
 * Selects the safest, authentic non-stub build from an Aptoide `app/get` response.
 * Rejects builds flagged as `WARNING`/`CRITICAL` when no clean `TRUSTED` version exists.
 *
 * @param {object} meta - Aptoide `nodes.meta.data`
 * @param {Array<object>} versions - Aptoide `nodes.versions.list`
 * @returns {{ selected: object, needsMetaFetch: boolean }|null}
 */
export function pickBestAptoideVersion(meta, versions = []) {
  if (!meta && (!Array.isArray(versions) || versions.length === 0)) return null;

  const all = [meta, ...versions].filter(Boolean);
  const maxSize = Math.max(
    0,
    ...all.map((v) => Number(v?.file?.filesize || v?.size || 0))
  );

  // Prefer current `meta` directly if it passes trust & integrity checks and has download path
  if (meta?.file?.path && !isSuspectAptoideVersion(meta, maxSize)) {
    return { selected: meta, needsMetaFetch: false };
  }

  // Otherwise inspect version history to find a clean TRUSTED build with real payload size
  const cleanVersions = versions.filter((v) => {
    const rank = String(v?.file?.malware?.rank || '').toUpperCase();
    return (rank === 'TRUSTED' || rank === 'UNKNOWN') && !isSuspectAptoideVersion(v, maxSize);
  });

  cleanVersions.sort((a, b) => {
    const rankA = String(a?.file?.malware?.rank || '').toUpperCase() === 'TRUSTED' ? 1 : 0;
    const rankB = String(b?.file?.malware?.rank || '').toUpperCase() === 'TRUSTED' ? 1 : 0;
    if (rankA !== rankB) return rankB - rankA;
    return Number(b?.file?.filesize || b?.size || 0) - Number(a?.file?.filesize || a?.size || 0);
  });

  if (cleanVersions.length > 0) {
    const best = cleanVersions[0];
    return {
      selected: best,
      needsMetaFetch: !best?.file?.path || best.id !== meta?.id,
    };
  }

  // Last check: only allow `meta` if it is explicitly TRUSTED and wasn't rejected solely by rank/webwrapper
  const metaRank = String(meta?.file?.malware?.rank || '').toUpperCase();
  if (meta?.file?.path && metaRank === 'TRUSTED' && !/-wv$/i.test(String(meta?.file?.vername || ''))) {
    return { selected: meta, needsMetaFetch: false };
  }

  return null;
}

/**
 * Scores Aptoide search candidates combining Play Store package correlation,
 * malware rank, exact title match, and download popularity while penalizing clone guides.
 *
 * @param {object} app - Candidate from Aptoide `apps/search`
 * @param {string} query - Original user query
 * @param {string[]} playPackages - Package IDs returned by Google Play
 * @returns {number} Suitability score
 */
export function scoreAptoideSearchCandidate(app, query, playPackages = []) {
  if (!app || !app.package) return -10000;
  let score = 0;

  const pkg = String(app.package).toLowerCase();
  const name = String(app.name || '').toLowerCase();
  const q = String(query || '').toLowerCase().trim();

  const playIdx = playPackages.findIndex((p) => p.toLowerCase() === pkg);
  if (playIdx === 0) score += 1500;
  else if (playIdx > 0) score += 1100 - playIdx * 100;

  if (name === q) score += 600;
  else if (name.startsWith(`${q}:`) || name.startsWith(`${q} -`) || name.startsWith(`${q} `)) score += 350;
  else if (name.includes(q)) score += 150;

  const rank = String(app?.file?.malware?.rank || '').toUpperCase();
  if (rank === 'TRUSTED') score += 350;
  else if (rank === 'WARNING' || rank === 'CRITICAL') score -= 3000;

  if (app?.file?.path) score += 200;

  const downloads = Number(app?.stats?.downloads || 0);
  if (downloads > 0) score += Math.min(250, Math.round(Math.log10(downloads) * 28));

  const guideSpamRe = /\b(guide|gu[ií]a|wallpaper|fondos|tips|tricks|trucos|launcher|mod\s*menu)\b/i;
  if (guideSpamRe.test(name) && !guideSpamRe.test(q)) {
    score -= 600;
  }

  return score;
}

function normalizeAptoidePayload(appData, fallbackIcon = '', fallbackGraphic = '') {
  if (!appData?.file?.path) return null;
  const sizeBytes = Number(appData.file.filesize || appData.size || 0);
  const splits = Array.isArray(appData.file.splits) && appData.file.splits.length > 0;
  return {
    ok: true,
    source: 'aptoide',
    name: appData.name || appData.package,
    packageName: appData.package,
    version: appData.file.vername || String(appData.file.vercode || ''),
    sizeBytes,
    sizeText: sizeBytes > 0 ? fmtSize(sizeBytes) : 'desconocido',
    updated: appData.updated || appData.modified || '',
    developer: appData.developer?.name || '',
    banner: appData.graphic || fallbackGraphic || appData.icon || fallbackIcon || '',
    icon: appData.icon || fallbackIcon || '',
    downloadUrl: appData.file.path,
    fallbackUrl:
      appData.file.path_alt && appData.file.path_alt !== appData.file.path
        ? appData.file.path_alt
        : '',
    rank: appData.file?.malware?.rank || 'UNKNOWN',
    isXapk: splits || /\.xapk(?:$|\?)/i.test(appData.file.path),
  };
}

async function fetchCleanAptoidePackage(packageName, deps = {}) {
  const http = deps.axios || axios;
  const timeout = deps.timeoutMs || 12000;
  const headers = { 'User-Agent': BROWSER_UA };

  const res = await http.get(
    `https://ws75.aptoide.com/api/7/app/get/package_name=${encodeURIComponent(packageName)}`,
    { timeout, headers }
  );

  const meta = res.data?.nodes?.meta?.data;
  const versions = res.data?.nodes?.versions?.list || [];
  if (!meta) return null;

  const picked = pickBestAptoideVersion(meta, versions);
  if (!picked) return null;

  if (!picked.needsMetaFetch) {
    return normalizeAptoidePayload(picked.selected);
  }

  const verMetaRes = await http.get(
    `https://ws75.aptoide.com/api/7/app/getMeta?app_id=${encodeURIComponent(picked.selected.id)}`,
    { timeout, headers }
  );
  const verMeta = verMetaRes.data?.data;
  return normalizeAptoidePayload(verMeta, meta.icon, meta.graphic);
}

/**
 * Engine 1: Searches and resolves official clean APKs on Aptoide API v7, leveraging
 * Play Store package correlation and version-history safety filtering.
 *
 * @param {object} parsedQuery - Result of `parseApkQuery()`
 * @param {string[]} playPackages - Package IDs resolved from Play Store
 * @param {object} [deps] - Optional injectable HTTP client
 * @returns {Promise<object|null>} Normalized APK metadata or null
 */
export async function searchWithAptoide(parsedQuery, playPackages = [], deps = {}) {
  const http = deps.axios || axios;
  const timeout = deps.timeoutMs || 12000;
  const headers = { 'User-Agent': BROWSER_UA };

  // Try direct package lookup first (explicit package or Play Store top hits)
  const directPackages = parsedQuery.packageName
    ? [parsedQuery.packageName]
    : playPackages.slice(0, 2);

  for (const pkg of directPackages) {
    try {
      const app = await fetchCleanAptoidePackage(pkg, deps);
      if (app?.ok) return app;
    } catch {
      // Package absent on Aptoide or lookup failed; proceed to search
    }
  }

  if (parsedQuery.kind === 'package') return null;

  const searchRes = await http.get(
    `https://ws75.aptoide.com/api/7/apps/search?query=${encodeURIComponent(parsedQuery.query)}&limit=10`,
    { timeout, headers }
  );
  const candidates = Array.isArray(searchRes.data?.datalist?.list) ? searchRes.data.datalist.list : [];
  if (candidates.length === 0) return null;

  const ranked = [...candidates].sort(
    (a, b) =>
      scoreAptoideSearchCandidate(b, parsedQuery.query, playPackages) -
      scoreAptoideSearchCandidate(a, parsedQuery.query, playPackages)
  );

  for (const cand of ranked.slice(0, 3)) {
    const score = scoreAptoideSearchCandidate(cand, parsedQuery.query, playPackages);
    if (score < -500) continue;
    try {
      const clean = await fetchCleanAptoidePackage(cand.package, deps);
      if (clean?.ok) return clean;
    } catch {
      const direct = normalizeAptoidePayload(cand);
      if (direct && String(direct.rank).toUpperCase() !== 'WARNING') return direct;
    }
  }

  return null;
}

/**
 * Engine 2: Resolves open-source Android APKs cleanly from F-Droid (`search.f-droid.org` +
 * `f-droid.org/en/packages/<pkg>/`).
 *
 * @param {object} parsedQuery - Result of `parseApkQuery()`
 * @param {object} [deps] - Optional injectable HTTP client
 * @returns {Promise<object|null>} Normalized APK metadata or null
 */
export async function searchWithFDroid(parsedQuery, deps = {}) {
  const http = deps.axios || axios;
  const timeout = deps.timeoutMs || 12000;
  const headers = { 'User-Agent': BROWSER_UA };

  let pkg = parsedQuery.packageName || '';
  let iconUrl = '';
  let summaryName = '';

  if (!pkg) {
    const searchRes = await http.get(
      `https://search.f-droid.org/api/search_apps?q=${encodeURIComponent(parsedQuery.query)}`,
      { timeout, headers }
    );
    const apps = Array.isArray(searchRes.data?.apps) ? searchRes.data.apps : [];
    if (apps.length === 0) return null;

    const qLower = parsedQuery.query.toLowerCase();
    const best =
      apps.find((a) => String(a.name || '').toLowerCase() === qLower) ||
      apps.find((a) => String(a.name || '').toLowerCase().startsWith(qLower)) ||
      apps[0];

    const pkgMatch = String(best?.url || '').match(/\/packages\/([a-zA-Z0-9._]+)/i);
    if (!pkgMatch?.[1]) return null;
    pkg = pkgMatch[1];
    iconUrl = best.icon || '';
    summaryName = best.name || '';
  }

  const pageRes = await http.get(`https://f-droid.org/en/packages/${encodeURIComponent(pkg)}/`, {
    timeout,
    headers,
  });
  const $ = cheerio.load(String(pageRes.data || ''));

  const apkLinks = $('a[href$=".apk"]')
    .map((_, el) => $(el).attr('href'))
    .get()
    .filter((href) => href && !href.endsWith('/F-Droid.apk'));

  if (apkLinks.length === 0) return null;
  const toAbs = (href) => (href.startsWith('http') ? href : new URL(href, 'https://f-droid.org').href);
  const dlUrl = toAbs(apkLinks[0]);
  const fallbackUrl = apkLinks[1] ? toAbs(apkLinks[1]) : '';
  const title = $('.package-name').first().text().trim() || summaryName || pkg;
  const verText = $('.package-version-header b').first().text().trim() || '';
  const version = verText.replace(/^Version\s+/i, '').trim();
  const sizeMatch = $('.package-version-download').first().text().match(/([\d.]+\s*(?:GiB|GB|MiB|MB|KiB|KB))/i);
  const sizeBytes = sizeMatch ? parseSizeToBytes(sizeMatch[1]) : 0;
  const updatedMatch = $('.package-version-header').first().text().match(/Added on\s+([A-Za-z0-9, ]+)/i);
  const pageIcon = $('.package-icon').first().attr('src');
  const fullIcon = pageIcon
    ? new URL(pageIcon, 'https://f-droid.org').href
    : iconUrl;

  return {
    ok: true,
    source: 'fdroid',
    name: title,
    packageName: pkg,
    version,
    sizeBytes,
    sizeText: sizeBytes > 0 ? fmtSize(sizeBytes) : 'desconocido',
    updated: updatedMatch ? updatedMatch[1].trim() : '',
    developer: 'F-Droid Open Source',
    banner: fullIcon,
    icon: fullIcon,
    downloadUrl: dlUrl,
    fallbackUrl,
    rank: 'TRUSTED',
    isXapk: false,
  };
}

/**
 * Multi-engine APK resolver: parses query or package/Play URL, correlates official
 * package IDs, checks Aptoide safely (rejecting malware-flagged/stub builds), and
 * falls back cleanly to F-Droid when appropriate.
 *
 * @param {string} rawInput - App name, package ID, or store URL
 * @param {object} [deps] - Optional injectable engines/clients for unit testing
 * @returns {Promise<object>} `{ ok, name, packageName, version, sizeBytes, sizeText, banner, downloadUrl, ... }`
 */
export async function searchApk(rawInput, deps = {}) {
  const parsed = parseApkQuery(rawInput);
  if (!parsed) {
    return {
      ok: false,
      error: 'INVALID_QUERY',
      message: 'Ingresa el nombre válido de una aplicación o ID de paquete (ejemplo: com.whatsapp).',
    };
  }

  const playPackages =
    parsed.kind === 'search' && parsed.preferStore !== 'fdroid'
      ? await (deps.resolvePlayStorePackages || resolvePlayStorePackages)(parsed.query, deps)
      : [];

  const engines = deps.engines || (
    parsed.preferStore === 'fdroid'
      ? [
          { name: 'fdroid', run: () => searchWithFDroid(parsed, deps) },
          { name: 'aptoide', run: () => searchWithAptoide(parsed, playPackages, deps) },
        ]
      : [
          { name: 'aptoide', run: () => searchWithAptoide(parsed, playPackages, deps) },
          { name: 'fdroid', run: () => searchWithFDroid(parsed, deps) },
        ]
  );

  const errors = [];
  for (const engine of engines) {
    try {
      const res = await engine.run(parsed, playPackages);
      if (res?.ok && res.downloadUrl) {
        return res;
      }
      errors.push(`${engine.name}: sin resultados`);
    } catch (err) {
      errors.push(`${engine.name}: ${err?.message || 'error'}`);
    }
  }

  return {
    ok: false,
    error: 'NOT_FOUND',
    errors,
    message: `No se encontró una APK segura o disponible para "${parsed.query}". Prueba con el nombre exacto o el ID de paquete (ej. com.whatsapp).`,
  };
}

async function verifyZipMagicHeader(filePath) {
  let fh;
  try {
    fh = await open(filePath, 'r');
    const buf = Buffer.alloc(64);
    const { bytesRead } = await fh.read(buf, 0, 64, 0);
    if (bytesRead < 4) return { isZip: false, isHtml: false };
    // Standard Android APK/XAPK/ZIP magic signature: PK\x03\x04
    const isZip = buf[0] === 0x50 && buf[1] === 0x4b && (buf[2] === 0x03 || buf[2] === 0x05);
    const head = buf.subarray(0, bytesRead).toString('utf8').trimStart();
    const isHtml = /^<(!doctype|html|xml|head|body)\b|^\{[\s\S]*\}$/i.test(head);
    return { isZip, isHtml };
  } catch {
    return { isZip: false, isHtml: false };
  } finally {
    await fh?.close().catch(() => {});
  }
}

/**
 * Streams an APK/XAPK file directly to disk (0 RAM accumulation), enforces size limits,
 * verifies ZIP/APK magic bytes, and cleans up on error. Caller must clean up `filePath`.
 *
 * @param {object} appInfo - Result returned by `searchApk()`
 * @param {object} [deps] - Optional injectable helpers for unit testing
 * @returns {Promise<{ filePath: string, sizeBytes: number, ext: string, fileName: string, mimetype: string }>}
 */
export async function downloadApkFile(appInfo, deps = {}) {
  if (!appInfo?.downloadUrl) throw new Error('No hay enlace de descarga disponible para esta APK.');

  const maxBytes = deps.maxBytes || MAX_APK_BYTES;
  const preValidate = deps.preValidateUrl || preValidateUrl;
  const toDisk = deps.streamToDisk || streamToDisk;
  const cleanup = deps.cleanupFile || cleanupFile;

  if (appInfo.sizeBytes > 0 && appInfo.sizeBytes > maxBytes) {
    const err = new Error(
      `La aplicación pesa ${fmtSize(appInfo.sizeBytes)} y supera el límite de ${fmtSize(maxBytes)}.`
    );
    err.code = 'SIZE_LIMIT';
    err.manualUrl = appInfo.downloadUrl;
    throw err;
  }

  const ext = appInfo.isXapk ? '.xapk' : '.apk';
  const candidates = [appInfo.downloadUrl, appInfo.fallbackUrl].filter(
    (u, idx, arr) => Boolean(u) && arr.indexOf(u) === idx
  );

  let filePath = null;
  let lastErr = null;

  try {
    for (const candidateUrl of candidates) {
      try {
        const headers = { 'User-Agent': BROWSER_UA };
        const pre = await preValidate(candidateUrl, { headers, maxBytes });
        if (!pre.ok) {
          const limitErr = new Error(pre.error);
          limitErr.code = 'SIZE_LIMIT';
          limitErr.manualUrl = candidateUrl;
          throw limitErr;
        }

        const estMB = appInfo.sizeBytes > 0 ? Math.ceil(appInfo.sizeBytes / 1048576) : 50;
        filePath = await toDisk(candidateUrl, {
          headers,
          maxBytes,
          timeout: 300000,
          ext,
          estimatedMB: estMB,
        });
        lastErr = null;
        break;
      } catch (err) {
        await cleanup(filePath);
        filePath = null;
        lastErr = err;
        if (err.code === 'SIZE_LIMIT') break;
      }
    }

    if (lastErr) throw lastErr;
    if (!filePath || !existsSync(filePath)) {
      throw new Error('El archivo APK descargado no existe en disco.');
    }

    const stats = await stat(filePath);
    const sizeBytes = stats?.size || getFileSize(filePath);
    if (!sizeBytes || sizeBytes < 4096) {
      throw new Error('El archivo descargado está vacío o incompleto.');
    }
    if (sizeBytes > maxBytes) {
      const limitErr = new Error(`La APK pesa ${fmtSize(sizeBytes)} y supera el límite de ${fmtSize(maxBytes)}.`);
      limitErr.code = 'SIZE_LIMIT';
      limitErr.manualUrl = appInfo.downloadUrl;
      throw limitErr;
    }

    const sig = await (deps.verifyZipMagicHeader || verifyZipMagicHeader)(filePath);
    if (sig.isHtml) {
      throw new Error('El servidor devolvió una página web en lugar del archivo APK.');
    }
    if (!sig.isZip) {
      throw new Error('El archivo descargado no tiene una cabecera válida de paquete APK/ZIP.');
    }

    const safePkg = String(appInfo.packageName || appInfo.name || 'app')
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 64);

    return {
      filePath,
      sizeBytes,
      ext,
      fileName: `${safePkg}${ext}`,
      mimetype: 'application/vnd.android.package-archive',
    };
  } catch (err) {
    await cleanup(filePath);
    throw err;
  }
}
