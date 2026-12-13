import axios from "axios";
import * as cheerio from "cheerio";
import { JSDOM } from "jsdom";
import { buildSearchQueryVariants, lookupAniListRomaji } from "./anime-query.js";
import { normalizeMegaUrl } from "./tioanime.js";

const AV1_BASE = "https://animeav1.com";
const UA = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/135.0.0.0 Safari/537.36";
const HTTP_TIMEOUT = 12_000;
const CACHE_TTL_MS = 2 * 60 * 1000;

const av1SearchCache = new Map();
const av1SearchInflight = new Map();

function isPlaceholderServerUrl(url) {
  return !url || !/^https?:\/\//i.test(url) || /\/(?:embed-)?undef(?:\.html)?$/i.test(url);
}

async function getScript(url) {
  try {
    const response = await fetch(url, {
      headers: { "User-Agent": UA },
      signal: AbortSignal.timeout(HTTP_TIMEOUT),
    });
    const html = await response.text();
    const { document } = new JSDOM(html).window;
    const scripts = document.querySelectorAll("script");
    return Array.from(scripts).map((script) => script.innerHTML).join(" ");
  } catch (error) {
    console.error("Error:", error);
  }
}

function get(texto) {
  const regex = /"PDrain",url:"(https:\/\/pixeldrain\.com\/u\/[^"?"]+)/g;
  let match;
  const linkss = {
    sub: null,
    dub: null,
  };
  const index = texto.indexOf("downloads:{");
  if (index === -1) {
    return linkss;
  }
  const dltxt = texto.substring(index);
  while ((match = regex.exec(dltxt)) !== null) {
    const url = match[1];
    const beforeText = dltxt.substring(Math.max(0, match.index - 500), match.index).toUpperCase();

    if (beforeText.includes("SUB") && !linkss.sub) {
      const id = url.split("/u/")[1];
      linkss.sub = `https://pixeldrain.com/api/file/${id}`;
    } else if (beforeText.includes("DUB") && !linkss.dub) {
      const id = url.split("/u/")[1];
      linkss.dub = `https://pixeldrain.com/api/file/${id}`;
    }
  }

  return linkss;
}

async function download(url) {
  try {
    const { data } = await axios.get(url, {
      headers: { "User-Agent": UA },
      timeout: HTTP_TIMEOUT,
    });
    const $ = cheerio.load(data);
    let title = $("title").text().trim();
    const match = title.match(/^(.+?Sub Español)/i);
    if (match) title = match[1];
    const sc = await getScript(url);
    const links = get(sc || "");
    return { title, dl: links };
  } catch (err) {
    return { error: "Failed to fetch or parse page", details: err.message };
  }
}

function parseAv1ServerGroup(blockText, type) {
  const out = [];
  if (!blockText) return out;
  const pairRegex = /\{server:"([^"]+)",url:"([^"]+)"\}/g;
  for (const m of blockText.matchAll(pairRegex)) {
    const server = String(m[1] || "").trim();
    const rawUrl = String(m[2] || "").replace(/\\\//g, "/").trim();
    if (!server || isPlaceholderServerUrl(rawUrl)) continue;
    const serverKey = server.toLowerCase();
    const normalizedUrl = serverKey === "mega" ? normalizeMegaUrl(rawUrl) : rawUrl;
    out.push({ server, serverKey, url: normalizedUrl, type });
  }
  return out;
}

/**
 * Extrae servidores de descarga y embeds (SUB/DUB) desde un episodio de AnimeAV1.
 * Retorna formato homogéneo con TioAnime / JKAnime.
 */
async function getEpisodeServers(episodeUrl) {
  try {
    const fullUrl = episodeUrl.startsWith("http") ? episodeUrl : `${AV1_BASE}${episodeUrl}`;
    const res = await fetch(fullUrl, {
      headers: { "User-Agent": UA, "Referer": `${AV1_BASE}/` },
      signal: AbortSignal.timeout(HTTP_TIMEOUT),
    });
    if (!res.ok) {
      return { error: `AnimeAV1 HTTP ${res.status}`, servers: [], megaLinks: [], mediafireLinks: [], streamLinks: [] };
    }
    const html = await res.text();
    const downloadsBlock = html.match(/downloads:\{([\s\S]*?)\}\s*\},\s*uses:/)?.[1]
      || html.match(/downloads:\{([\s\S]*?)\}\s*(?:,|\})/)?.[1]
      || "";
    const embedsBlock = html.match(/embeds:\{([\s\S]*?)\},\s*downloads:/)?.[1] || "";

    const extractByLang = (block, lang) => {
      const m = block.match(new RegExp(`${lang}:\\[([\\s\\S]*?)\\]`));
      return m?.[1] || "";
    };

    const servers = [];
    const seenUrls = new Set();
    const addItems = (items, lang) => {
      for (const item of items) {
        if (seenUrls.has(item.url)) continue;
        seenUrls.add(item.url);
        servers.push({ ...item, lang });
      }
    };

    addItems(parseAv1ServerGroup(extractByLang(downloadsBlock, "SUB"), "download"), "SUB");
    addItems(parseAv1ServerGroup(extractByLang(embedsBlock, "SUB"), "embed"), "SUB");
    addItems(parseAv1ServerGroup(extractByLang(downloadsBlock, "DUB"), "download"), "DUB");
    addItems(parseAv1ServerGroup(extractByLang(embedsBlock, "DUB"), "embed"), "DUB");

    const megaLinks = [];
    const mediafireLinks = [];
    const streamLinks = [];
    for (const s of servers) {
      if (s.serverKey === "mega") {
        megaLinks.push({ url: s.url, lang: s.lang });
      } else if (s.serverKey === "mediafire") {
        mediafireLinks.push({ url: s.url, lang: s.lang });
      } else {
        streamLinks.push(s);
      }
    }

    return { servers, downloadLinks: servers.filter((s) => s.type === "download"), megaLinks, mediafireLinks, streamLinks };
  } catch (err) {
    console.error("[animeav1] getEpisodeServers error:", err.message);
    return { error: err.message, servers: [], megaLinks: [], mediafireLinks: [], streamLinks: [] };
  }
}

async function detail(url) {
  try {
    const fullUrl = url.startsWith("http") ? url.replace(/\/$/, "") : `${AV1_BASE}${url}`;
    const { data: html } = await axios.get(fullUrl, {
      headers: {
        "User-Agent": UA,
        "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
      },
      timeout: HTTP_TIMEOUT,
    });

    const $ = cheerio.load(html);

    const title = $("h1").first().text().trim();
    const altTitle = $("h2").first().text().trim();
    const description = $(".entry p").text().trim()
      || $('meta[name="description"]').attr("content")?.trim()
      || "";
    const rating = $(".ic-star-solid .text-2xl").first().text().trim();
    const votes = $(".ic-star-solid .text-xs span").first().text().trim();
    const cover = $('figure img[alt$="Poster"]').attr("src")
      || $('meta[property="og:image"]').attr("content")
      || "";
    const backdrop = $('figure img[alt$="Backdrop"]').attr("src") || "";

    const genres = [];
    $('a.btn[href*="catalogo?genre="]').each((_, el) => {
      const g = $(el).text().trim();
      if (g) genres.push(g);
    });

    const episodes = [];
    $("article.group\\/item").each((_, el) => {
      const epNum = $(el).find(".text-lead").first().text().trim();
      const img = $(el).find("img").attr("src");
      const href = $(el).find("a").attr("href") || "";
      const link = href.startsWith("http") ? href : `${AV1_BASE}${href}`;
      if (epNum && href) episodes.push({ ep: epNum, img, link });
    });

    const countMatch = html.match(/episodesCount[:=]\s*(\d+)/i);
    const declaredCount = countMatch ? parseInt(countMatch[1], 10) : 0;
    const total = Math.max(episodes.length, Number.isFinite(declaredCount) ? declaredCount : 0);
    const slug = fullUrl.split("/media/")[1]?.split(/[/?#]/)[0] || "";

    return {
      title,
      altTitle,
      description,
      rating,
      votes,
      cover,
      backdrop,
      genres,
      episodes,
      total,
      latestEp: total,
      slug,
    };
  } catch (err) {
    return { error: err.message };
  }
}

async function fetchAv1CatalogSearch(query) {
  const res = await fetch(`${AV1_BASE}/catalogo?search=${encodeURIComponent(query)}`, {
    headers: {
      "User-Agent": UA,
      "Accept-Language": "es-ES,es;q=0.9,en;q=0.8",
    },
    signal: AbortSignal.timeout(HTTP_TIMEOUT),
  });
  if (!res.ok) return [];

  const html = await res.text();
  const $ = cheerio.load(html);
  const results = [];
  const seen = new Set();

  $("article").each((_, el) => {
    const title = $(el).find("h3").text().trim();
    const href = $(el).find("a").attr("href") || "";
    if (!title || !href || href.includes("undefined")) return;
    const link = href.startsWith("http") ? href : `${AV1_BASE}${href}`;
    if (seen.has(link)) return;
    seen.add(link);
    const img = $(el).find("img").attr("src") || "";
    results.push({ title, link, img, type: "AnimeAV1" });
  });

  return results;
}

async function search(query) {
  const trimmed = String(query || "").trim();
  if (!trimmed) return [];

  const cacheKey = trimmed.toLowerCase();
  const cached = av1SearchCache.get(cacheKey);
  if (cached && cached.expiresAt > Date.now()) return cached.results;
  if (av1SearchInflight.has(cacheKey)) return av1SearchInflight.get(cacheKey);

  const run = (async () => {
    try {
      const variants = buildSearchQueryVariants(trimmed);
      for (const term of variants) {
        const res = await fetchAv1CatalogSearch(term);
        if (res.length > 0) {
          av1SearchCache.set(cacheKey, { results: res, expiresAt: Date.now() + CACHE_TTL_MS });
          return res;
        }
      }

      const romaji = await lookupAniListRomaji(trimmed);
      for (const term of romaji.slice(0, 3)) {
        if (variants.some((v) => v.toLowerCase() === term.toLowerCase())) continue;
        const res = await fetchAv1CatalogSearch(term);
        if (res.length > 0) {
          av1SearchCache.set(cacheKey, { results: res, expiresAt: Date.now() + CACHE_TTL_MS });
          return res;
        }
      }
      return [];
    } catch (err) {
      console.error("[animeav1] search error:", err.message);
      return [];
    }
  })().finally(() => av1SearchInflight.delete(cacheKey));

  av1SearchInflight.set(cacheKey, run);
  return run;
}

export { download, detail, search, getEpisodeServers };
