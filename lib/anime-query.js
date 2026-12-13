import { fetch as undiciFetch } from 'undici';

const ANILIST_TTL_MS = 60 * 60 * 1000;
const anilistCache = new Map();

/**
 * Construye variantes progresivas de consulta para búsquedas en español, inglés o romaji
 * (maneja subtítulos tras `:`, apóstrofos y nombres de franquicia largos).
 */
export function buildSearchQueryVariants(rawQuery) {
    const clean = String(rawQuery || '').replace(/\s+/g, ' ').trim();
    if (!clean) return [];

    const variants = [];
    const push = (v) => {
        const s = String(v || '').replace(/\s+/g, ' ').trim();
        if (s.length >= 2 && !variants.some(x => x.toLowerCase() === s.toLowerCase())) {
            variants.push(s);
        }
    };

    push(clean);

    const subMatch = clean.match(/[:\-–—]\s*(.+)$/);
    if (subMatch?.[1] && subMatch[1].trim().length >= 5) {
        const sub = subMatch[1].trim();
        const subClean = sub.replace(/[^\p{L}\p{N}\s]/gu, ' ').replace(/\s+/g, ' ').trim();
        push(sub);
        push(subClean);
        const subWords = subClean.split(/\s+/).filter(w => w.length > 2);
        if (subWords.length >= 2) {
            push(subWords.slice(0, 2).join(' '));
        }
    }

    const noPunct = clean.replace(/[:'"!?()[\].,/\\]+/g, ' ').replace(/\s+/g, ' ').trim();
    push(noPunct);

    const prefixMatch = clean.match(/^([^:\-–—]+?)(?:\s*[:\-–—]|\s+(?:season|temporada|movie|pelicula|ova|ona|part|parte|\d+st|\d+nd|\d+rd|\d+th)\b)/i);
    if (prefixMatch?.[1] && prefixMatch[1].trim().length >= 3) {
        push(prefixMatch[1].trim());
    }

    return variants;
}

/**
 * Consulta títulos Romaji / alternativos en AniList GraphQL (sin API key) para rescatar
 * búsquedas en inglés o español que los catálogos latinos indexan por título japonés.
 */
export async function lookupAniListRomaji(rawQuery) {
    const key = String(rawQuery || '').trim().toLowerCase();
    if (!key) return [];
    const cached = anilistCache.get(key);
    if (cached && cached.expiresAt > Date.now()) return cached.titles;

    try {
        const res = await undiciFetch('https://graphql.anilist.co', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json', 'Accept': 'application/json' },
            body: JSON.stringify({
                query: 'query ($s: String) { Page(perPage: 3) { media(search: $s, type: ANIME) { title { romaji english } synonyms } } }',
                variables: { s: rawQuery },
            }),
            signal: AbortSignal.timeout(4500),
        });
        if (!res.ok) return [];
        const json = await res.json();
        const list = json?.data?.Page?.media || [];
        const out = [];
        const add = (t) => {
            const clean = String(t || '').replace(/\s+/g, ' ').trim();
            if (clean.length >= 3 && !out.some(x => x.toLowerCase() === clean.toLowerCase())) {
                out.push(clean);
            }
        };
        for (const item of list) {
            add(item?.title?.romaji);
            if (item?.title?.romaji) {
                for (const v of buildSearchQueryVariants(item.title.romaji)) add(v);
            }
            add(item?.title?.english);
            if (Array.isArray(item?.synonyms)) {
                for (const syn of item.synonyms.slice(0, 3)) add(syn);
            }
        }
        anilistCache.set(key, { titles: out, expiresAt: Date.now() + ANILIST_TTL_MS });
        return out;
    } catch {
        return [];
    }
}

/**
 * Ordena una lista de resultados `{ title, link }` priorizando coincidencias con la consulta/slug.
 */
export function rankBestAnimeMatch(results, slugOrQuery) {
    if (!Array.isArray(results) || results.length === 0) return null;
    const rawSlug = String(slugOrQuery || '').toLowerCase().trim().replace(/^\//, '').replace(/\/$/, '');
    const normalized = rawSlug.replace(/[-_]+/g, ' ').trim();

    const exact = results.find(r => {
        const pathTail = String(r.link || '').split('/').filter(Boolean).pop()?.toLowerCase() || '';
        return pathTail === rawSlug || pathTail.includes(rawSlug);
    });
    if (exact) return exact;

    const tokens = normalized.split(/\s+/).filter(w => w.length > 2);
    if (tokens.length === 0) return results[0];

    const scored = results.map(r => {
        const hay = `${r.title || ''} ${r.link || ''}`.toLowerCase();
        const hits = tokens.reduce((acc, w) => acc + (hay.includes(w) ? 1 : 0), 0);
        return { r, hits };
    }).sort((a, b) => b.hits - a.hits);

    return scored[0]?.hits > 0 ? scored[0].r : results[0];
}
