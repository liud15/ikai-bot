/**
 * ═══════════════════════════════════════════════════════════════════════
 *  gacha-malscraper.js — Scraper optimizado + enriquecedor HD para Gacha
 * ═══════════════════════════════════════════════════════════════════════
 *
 * Comandos disponibles (owner y gachaAdmins):
 *   #malscraper start=N [batch=100] [hd|ultra|fast]  → Scraping por ID MAL
 *   #malscraper next [batch=100] [hd|ultra|fast]     → Continúa desde último ID
 *   #malscraper top [pag] [batch=50] [hd|ultra|fast] → Lote rápido por popularidad (AniList)
 *   #malscraper hd [N|id=X] [ultra|keepmal]          → Mejora imágenes MAL en characters.json
 *   #malscraper stop                                 → Detiene el proceso guardando lo recolectado
 *   #malscraper status                               → Estado, métricas HD y circuit breaker
 *   #malscraper preview                              → Primeros 10 del lote en caché
 *   #malscraper import                               → Importa lote a characters.json (escritura atómica)
 *   #malscraper clear                                → Borra caché del lote actual
 *   #malscraper calidad                              → Comparativa de fuentes y modos HD
 *
 * ═══════════════════════════════════════════════════════════════════════
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { loadCachedJson, invalidateJsonCache } from '../../lib/static-data-cache.js';
import { isSameUser } from '../../src/lib/gacha-utils.js';
import {
  sleep,
  normalizeKey,
  reverseWords,
  tokenSet,
  isValidImageUrl,
  isLowResMalUrl,
  calcValueFromFavourites,
  getJikanCircuitStatus,
  fetchMalOrJikanCharacter,
  queryAniListTopCharacters,
  enrichCharacterImages,
} from '../../lib/gacha-image-hd.js';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const CHARS_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'characters.json');
const STATE_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'mal-scraper-state.json');

const JIKAN_DELAY_MS = 1050;
const MAL_HTML_DELAY_MS = 450;
const MAX_EMPTY_STREAK = 60;
const DEFAULT_BATCH_SIZE = 100;
const MAX_BATCH_SIZE = 200;

function writeJsonAtomic(filePath, data) {
  const dir = path.dirname(filePath);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
  const tmpPath = `${filePath}.${process.pid}.${Date.now()}.tmp`;
  fs.writeFileSync(tmpPath, JSON.stringify(data, null, 2), 'utf-8');
  fs.renameSync(tmpPath, filePath);
}

function loadState() {
  try {
    if (fs.existsSync(STATE_PATH)) {
      const parsed = JSON.parse(fs.readFileSync(STATE_PATH, 'utf-8'));
      return {
        running: false,
        lastStartId: 1,
        lastEndId: 0,
        lastTopPage: 0,
        collected: [],
        stats: { found: 0, skipped: 0, duplicates: 0, hdUpgraded: 0 },
        ...parsed,
        collected: Array.isArray(parsed?.collected) ? parsed.collected : [],
      };
    }
  } catch { /* sin estado previo */ }
  return {
    running: false,
    lastStartId: 1,
    lastEndId: 0,
    lastTopPage: 0,
    collected: [],
    stats: { found: 0, skipped: 0, duplicates: 0, hdUpgraded: 0 },
  };
}

function saveState(state) {
  writeJsonAtomic(STATE_PATH, state);
}

function buildExistingIndex() {
  const chars = loadCachedJson(CHARS_PATH);
  const names = new Set();
  const reversed = new Set();
  const tokens = new Set();
  const aliases = new Set();
  let maxId = 0;
  let malOnlyCount = 0;
  let noImgCount = 0;

  for (const c of chars) {
    const nk = normalizeKey(c.name);
    if (nk) {
      names.add(nk);
      reversed.add(reverseWords(nk));
      tokens.add(tokenSet(nk));
    }

    if (Array.isArray(c.aliases)) {
      for (const a of c.aliases) {
        const ak = normalizeKey(a);
        if (ak) aliases.add(ak);
      }
    } else if (typeof c.aliases === 'string' && c.aliases.trim()) {
      const ak = normalizeKey(c.aliases);
      if (ak) aliases.add(ak);
    }

    const numId = parseInt(c.id, 10) || 0;
    if (numId > maxId) maxId = numId;

    const imgs = Array.isArray(c.img) ? c.img : [];
    if (imgs.length === 0) noImgCount += 1;
    else if (imgs.every(isLowResMalUrl)) malOnlyCount += 1;
  }

  return { names, reversed, tokens, aliases, count: chars.length, maxId, malOnlyCount, noImgCount };
}

function addToIndex(idx, char) {
  const nk = normalizeKey(char.name);
  if (nk) {
    idx.names.add(nk);
    idx.reversed.add(reverseWords(nk));
    idx.tokens.add(tokenSet(nk));
  }
  const aliasList = Array.isArray(char.aliases)
    ? char.aliases
    : (typeof char.aliases === 'string' && char.aliases.trim() ? [char.aliases] : []);
  for (const alias of aliasList) {
    const ak = normalizeKey(alias);
    if (ak) idx.aliases.add(ak);
  }
}

function isDuplicate(char, idx) {
  const nk = normalizeKey(char.name);
  const nrv = reverseWords(nk);
  const ntk = tokenSet(nk);

  if (!nk) return 'nombre vacío';
  if (idx.names.has(nk)) return `nombre exacto "${char.name}" ya existe`;
  if (idx.names.has(nrv)) return `nombre invertido "${reverseWords(char.name)}" ya existe`;
  if (idx.tokens.has(ntk)) return `mismas palabras ("${char.name}") ya existen`;
  if (idx.aliases.has(nk)) return `nombre "${char.name}" ya existe como alias`;
  if (idx.aliases.has(nrv)) return 'nombre invertido ya existe como alias';

  const aliasList = Array.isArray(char.aliases) ? char.aliases : [];
  for (const alias of aliasList) {
    const ak = normalizeKey(alias);
    if (!ak) continue;
    const arv = reverseWords(ak);
    const atk = tokenSet(ak);
    if (idx.names.has(ak)) return `alias "${alias}" coincide con nombre existente`;
    if (idx.names.has(arv)) return `alias invertido "${alias}" coincide con nombre existente`;
    if (idx.tokens.has(atk)) return `alias "${alias}" (mismas palabras) coincide con nombre existente`;
    if (idx.aliases.has(ak)) return `alias "${alias}" ya existe en otro personaje`;
  }
  return null;
}

function parseScrapeFlags(rawText, defaultMode = 'hd', defaultBatch = DEFAULT_BATCH_SIZE) {
  const raw = String(rawText || '').trim();
  const mode = /\b(ultra|pixiv|max)\b/i.test(raw)
    ? 'ultra'
    : /\b(fast|rapido|raw|malonly|sinhd)\b/i.test(raw) || /\bhd\s*=\s*off\b/i.test(raw)
      ? 'fast'
      : defaultMode;

  const batchMatch = raw.match(/\b(?:batch|limit|n)\s*=\s*(\d+)/i);
  const batchSize = batchMatch
    ? Math.min(Math.max(parseInt(batchMatch[1], 10), 1), MAX_BATCH_SIZE)
    : defaultBatch;

  const keepMal = /\bkeepmal\b/i.test(raw);
  return { mode, batchSize, keepMal };
}

/**
 * Scraping secuencial optimizado por MAL ID con circuit-breaker hacia MAL HTML y enriquecimiento HD.
 */
async function runMalScrape({ startId, batchSize, mode, keepMal, shouldStop, onCheckpoint }) {
  const idx = buildExistingIndex();
  const collected = [];
  let currentId = startId;
  let lastProcessedId = startId - 1;
  let consecutiveEmpty = 0;
  let requests = 0;
  let skipped = 0;
  let duplicates = 0;
  let hdUpgraded = 0;
  let rateLimitHits = 0;

  while (collected.length < batchSize && consecutiveEmpty < MAX_EMPTY_STREAK && !shouldStop()) {
    const circuit = getJikanCircuitStatus();
    if (requests > 0) {
      await sleep(circuit.open ? MAL_HTML_DELAY_MS : JIKAN_DELAY_MS);
    }
    if (shouldStop()) break;
    requests += 1;

    let result;
    let retries = 0;
    do {
      result = await fetchMalOrJikanCharacter(currentId);
      if (result.rateLimit) {
        rateLimitHits += 1;
        await sleep(Math.min(20000, 6000 + rateLimitHits * 2500));
        retries += 1;
      }
    } while (result.rateLimit && retries < 3 && !shouldStop());

    lastProcessedId = currentId;

    if (result.skip || result.rateLimit) {
      skipped += 1;
      consecutiveEmpty += 1;
      currentId += 1;
      continue;
    }

    if (result.ok) {
      const char = result.char;
      const dupReason = isDuplicate(char, idx);
      if (dupReason) {
        duplicates += 1;
        consecutiveEmpty = 0;
        currentId += 1;
        continue;
      }

      let finalImgs = [char.img];
      let usedHd = false;
      if (mode !== 'fast') {
        const enriched = await enrichCharacterImages(char, { mode, keepMal, maxImages: 3 });
        if (enriched.images.length > 0) {
          finalImgs = enriched.images;
          usedHd = enriched.usedHdSource;
        }
      }
      if (usedHd) hdUpgraded += 1;

      const entry = {
        name: char.name,
        gender: char.gender,
        source: char.source,
        value: calcValueFromFavourites(char.favourites),
        img: finalImgs,
        vid: [],
        aliases: char.aliases.length ? char.aliases : '',
        malId: char.malId,
      };

      addToIndex(idx, entry);
      collected.push(entry);
      consecutiveEmpty = 0;

      if (collected.length % 5 === 0) {
        await onCheckpoint(collected.slice(), lastProcessedId, entry.name, collected.length, batchSize);
      }
    }

    currentId += 1;
  }

  return {
    collected,
    lastId: lastProcessedId,
    aborted: shouldStop(),
    stats: { found: collected.length, skipped, duplicates, requests, hdUpgraded },
  };
}

/**
 * Scraping rápido por popularidad vía AniList GraphQL (25 personajes/petición) + enriquecimiento HD.
 */
async function runTopAniListScrape({ startPage, batchSize, mode, keepMal, shouldStop, onCheckpoint }) {
  const idx = buildExistingIndex();
  const collected = [];
  let page = Math.max(1, startPage);
  let lastPageFetched = page;
  let duplicates = 0;
  let skipped = 0;
  let hdUpgraded = 0;
  let requests = 0;
  let pagesChecked = 0;
  const maxPagesToScan = 15;

  while (collected.length < batchSize && pagesChecked < maxPagesToScan && !shouldStop()) {
    if (pagesChecked > 0) await sleep(650);
    requests += 1;
    pagesChecked += 1;
    lastPageFetched = page;

    const batch = await queryAniListTopCharacters(page, 25);
    if (!batch.chars.length) break;

    for (const char of batch.chars) {
      if (collected.length >= batchSize || shouldStop()) break;
      const dupReason = isDuplicate(char, idx);
      if (dupReason) {
        duplicates += 1;
        continue;
      }

      let finalImgs = [char.img];
      let usedHd = false;
      if (mode !== 'fast') {
        const enriched = await enrichCharacterImages(char, { mode, keepMal, maxImages: 3 });
        if (enriched.images.length > 0) {
          finalImgs = enriched.images;
          usedHd = enriched.usedHdSource;
        }
      }
      if (usedHd) hdUpgraded += 1;

      const entry = {
        name: char.name,
        gender: char.gender,
        source: char.source,
        value: calcValueFromFavourites(char.favourites),
        img: finalImgs,
        vid: [],
        aliases: char.aliases.length ? char.aliases : '',
        malId: char.malId,
      };

      addToIndex(idx, entry);
      collected.push(entry);

      if (collected.length % 5 === 0) {
        await onCheckpoint(collected.slice(), lastPageFetched, entry.name, collected.length, batchSize);
      }
    }

    if (!batch.hasNextPage) break;
    page += 1;
  }

  return {
    collected,
    lastPage: lastPageFetched,
    aborted: shouldStop(),
    stats: { found: collected.length, skipped, duplicates, requests, hdUpgraded },
  };
}

/**
 * Mejora imágenes de personajes existentes en `characters.json` que solo tienen miniaturas MAL o 0 fotos.
 */
async function runExistingDbHdUpgrade({ limit = 50, targetId = null, mode = 'hd', keepMal = false, shouldStop }) {
  const chars = loadCachedJson(CHARS_PATH, { clone: true });
  const candidates = [];

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    if (targetId !== null) {
      if (String(c.id) === String(targetId)) {
        candidates.push(i);
        break;
      }
      continue;
    }
    const imgs = Array.isArray(c.img) ? c.img : [];
    if (imgs.length === 0 || imgs.every(isLowResMalUrl)) {
      candidates.push(i);
      if (candidates.length >= limit) break;
    }
  }

  let upgraded = 0;
  let unchanged = 0;
  const samples = [];

  for (const pos of candidates) {
    if (shouldStop()) break;
    const c = chars[pos];
    const prevFirst = Array.isArray(c.img) ? c.img[0] : '';
    const enriched = await enrichCharacterImages(
      { name: c.name, source: c.source, img: prevFirst || '' },
      { mode, keepMal, maxImages: 3 }
    );

    const nextImgs = [...new Set(enriched.images.filter(isValidImageUrl))];
    if (Array.isArray(c.img)) {
      for (const oldUrl of c.img) {
        if (!isValidImageUrl(oldUrl) || nextImgs.includes(oldUrl) || nextImgs.length >= 10) continue;
        if (keepMal || (!isLowResMalUrl(oldUrl) && targetId !== null)) {
          nextImgs.push(oldUrl);
        }
      }
    }

    const improved = nextImgs.length > 0 && nextImgs.some((u) => !isLowResMalUrl(u) && !(c.img || []).includes(u));
    if (improved) {
      chars[pos].img = nextImgs.slice(0, 10);
      upgraded += 1;
      if (samples.length < 5) samples.push(`${c.name} (${chars[pos].img.length} imgs)`);
    } else {
      unchanged += 1;
    }

    await sleep(350);
  }

  if (upgraded > 0) {
    writeJsonAtomic(CHARS_PATH, chars);
    invalidateJsonCache(CHARS_PATH);
  }

  return { scanned: candidates.length, upgraded, unchanged, samples, totalChars: chars.length, aborted: shouldStop() };
}

function importCharacters(newChars) {
  const chars = loadCachedJson(CHARS_PATH, { clone: true });
  const idx = buildExistingIndex();
  let nextId = idx.maxId + 1;

  const added = [];
  const rejected = [];

  for (const raw of newChars) {
    const dupReason = isDuplicate(raw, idx);
    if (dupReason) {
      rejected.push({ name: raw.name, reason: dupReason });
      continue;
    }

    const validImgs = [...new Set((Array.isArray(raw.img) ? raw.img : [raw.img]).filter(isValidImageUrl))].slice(0, 10);
    if (validImgs.length === 0) {
      rejected.push({ name: raw.name, reason: 'sin imágenes válidas' });
      continue;
    }

    const newChar = {
      id: String(nextId++),
      name: raw.name,
      gender: raw.gender,
      value: String(raw.value || Math.floor(Math.random() * 2501) + 500),
      source: raw.source,
      img: validImgs,
      vid: Array.isArray(raw.vid) ? raw.vid : [],
      user: null,
      status: 'Libre',
      votes: 0,
      aliases: raw.aliases || '',
    };

    chars.push(newChar);
    addToIndex(idx, raw);
    added.push(newChar);
  }

  if (added.length > 0) {
    writeJsonAtomic(CHARS_PATH, chars);
    invalidateJsonCache(CHARS_PATH);
  }

  return { added, rejected, total: chars.length };
}

// Lock global (evita carreras entre chats al escribir mal-scraper-state.json o characters.json)
let activeJob = null;

const QUALITY_GUIDE = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*
 🎨 \`\`\`OPCIONES DE CALIDAD HD\`\`\` 🎨

 *¿Por qué MAL se ve borroso?*
   ▸ MyAnimeList / Jikan entrega retratos de apenas *225×350 px* (~39 KB).

 *1️⃣ Modo FAST (\`fast\`)*
   ▸ Fuente: MAL / Jikan + fallback HTML directo.
   ▸ Calidad: 225×350 px · Sin búsquedas extra.

 *2️⃣ Modo HD — Recomendado (\`hd\`, activo por defecto)*
   ▸ Fuentes: *Safebooru* (850–2048 px SFW) + *Konachan* (1500 px) + *AniList* PNG oficial.
   ▸ Carga directa en WhatsApp sin saturar el servidor.
   ▸ Uso: \`#malscraper start=1\` o \`#malscraper top\`

 *3️⃣ Modo ULTRA (\`ultra\` / \`pixiv\`)*
   ▸ Fuentes: *Pixiv* (ilustraciones populares con nombre nativo JP) + *Danbooru* (\`rating:general\`).
   ▸ Descarga + compresión inteligente con *Sharp* (máx. 1400 px JPEG Q88) + subida a *evogb/catbox* para evitar bloqueos 403 y archivos pesados.
   ▸ Uso: \`#malscraper top ultra\` o \`#malscraper start=1 ultra\`

 *4️⃣ Mejorar personajes YA existentes (\`3,400+\` en tu BD)*
   ▸ \`#malscraper hd 30\` → Mejora 30 personajes que tienen foto chica MAL.
   ▸ \`#malscraper hd id=3 ultra\` → Renueva un ID específico con arte Pixiv/Danbooru.
*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

let handler = async (m, { conn, text, isOwner }) => {
  const botJid = conn?.user?.jid;
  const settings = (botJid && global.db?.data?.settings?.[botJid]) || {};
  const gachaAdmins = settings.gachaAdmins || [];
  const isGachaAdmin = gachaAdmins.some((jid) => isSameUser(jid, m.sender));

  if (!isOwner && !isGachaAdmin) {
    return m.reply('❌ Solo el *owner* o los *admins de gacha* pueden usar este comando.');
  }

  const rawText = (text || '').trim();
  const cmd = rawText.toLowerCase();
  const state = loadState();

  // ─── HELP ───────────────────────────────────────────────────
  if (!cmd || cmd === 'help') {
    return m.reply(`╭─⬣「 🔍 MAL SCRAPER HD 」⬣
│
│ ⚡ *#malscraper top [pag] [ultra]*
│   Scraping rápido por popularidad (AniList + HD)
│
│ 📥 *#malscraper start=N [batch=100] [ultra|fast]*
│   Scraping desde ID N de MAL (Jikan + fallback MAL)
│
│ ▶️ *#malscraper next [batch=100] [ultra|fast]*
│   Continúa exactamente desde el último ID
│
│ ✨ *#malscraper hd [N|id=X] [ultra]*
│   Actualiza fotos MAL chicas ya guardadas a HD
│
│ 🛑 *#malscraper stop*
│   Detiene el scraping conservando lo ya obtenido
│
│ 📊 *#malscraper status* | *preview* | *import* | *clear*
│ 🎨 *#malscraper calidad* — Guía de fuentes HD
│
╰─⬣ Lote por defecto: HD (Safebooru/Konachan/AniList) ⬣`);
  }

  if (cmd === 'calidad' || cmd === 'opciones' || cmd === 'hdinfo') {
    return m.reply(QUALITY_GUIDE);
  }

  // ─── STOP ───────────────────────────────────────────────────
  if (cmd === 'stop' || cmd === 'cancel') {
    if (!activeJob) {
      return m.reply('ℹ️ No hay ningún scraping activo en este momento.');
    }
    activeJob.stopRequested = true;
    return m.reply('🛑 Solicitando detención limpia... Se guardará todo lo recolectado hasta ahora.');
  }

  // ─── STATUS ─────────────────────────────────────────────────
  if (cmd === 'status') {
    const idx = buildExistingIndex();
    const circuit = getJikanCircuitStatus();
    const jobInfo = activeJob
      ? `✅ *${activeJob.kind}* (${Math.round((Date.now() - activeJob.startTime) / 1000)}s)`
      : '❌ No';
    const jikanLabel = circuit.open
      ? `⚠️ Cooldown ${circuit.cooldownRemainingSec}s (usando MAL HTML directo)`
      : '✅ Activa';

    return m.reply(`╭─⬣「 📊 ESTADO DEL SCRAPER 」⬣
│
│ 🔄 *Proceso activo:* ${jobInfo}
│ 🌐 *API Jikan:* ${jikanLabel}
│ 📦 *Lote en caché:* ${state.collected.length} personajes
│ 🆔 *Último ID MAL:* ${state.lastEndId || 'N/A'} (Sig: ${(state.lastEndId || 0) + 1})
│ ⭐ *Última pág. Top:* ${state.lastTopPage || 0} (Sig: ${(state.lastTopPage || 0) + 1})
│
│ 🎴 *Total en BD:* ${idx.count} personajes
│ 🖼️ *Pendientes HD (MAL):* ${idx.malOnlyCount} (+ ${idx.noImgCount} sin foto)
│
│ *Último scraping:*
│   ✅ Encontrados: ${state.stats?.found || 0} (HD: ${state.stats?.hdUpgraded || 0})
│   ↷ Duplicados: ${state.stats?.duplicates || 0}
│   ⚠️ Omitidos: ${state.stats?.skipped || 0}
│
╰─⬣ Usa #malscraper calidad para ver modos HD ⬣`);
  }

  // ─── PREVIEW ────────────────────────────────────────────────
  if (cmd === 'preview') {
    if (!state.collected.length) {
      return m.reply('⚠️ No hay personajes en el lote actual.\n\nUsa *#malscraper top* o *#malscraper start=N*.');
    }
    const preview = state.collected.slice(0, 10);
    const genderEmoji = (g) => (g === 'Mujer' ? '♀️' : g === 'Hombre' ? '♂️' : '⚧️');
    let msg = `╭─⬣「 👁️ PREVIEW DEL LOTE 」⬣\n│\n│ Total: ${state.collected.length} personajes\n│\n`;
    for (let i = 0; i < preview.length; i++) {
      const c = preview[i];
      const hdTag = c.img?.some((u) => !isLowResMalUrl(u)) ? 'HD' : 'MAL';
      msg += `│ ${i + 1}. ${genderEmoji(c.gender)} *${c.name}* [${hdTag}·${c.img?.length || 0} imgs]\n│    📺 ${c.source}\n`;
    }
    if (state.collected.length > 10) msg += `│ ... y ${state.collected.length - 10} más\n`;
    msg += '│\n╰─⬣ Usa #malscraper import para agregar ⬣';
    return m.reply(msg);
  }

  // ─── CLEAR / IMPORT ─────────────────────────────────────────
  if (cmd === 'clear') {
    if (activeJob) return m.reply('⚠️ Espera o usa *#malscraper stop* antes de limpiar el lote.');
    const count = state.collected.length;
    state.collected = [];
    state.stats = { found: 0, skipped: 0, duplicates: 0, hdUpgraded: 0 };
    saveState(state);
    return m.reply(`🗑️ Lote eliminado. Se descartaron *${count}* personajes.`);
  }

  if (cmd === 'import') {
    if (activeJob) return m.reply('⚠️ Hay un proceso en curso. Deténlo o espera a que finalice antes de importar.');
    if (!state.collected.length) {
      return m.reply('⚠️ No hay personajes en el lote para importar.\n\nEjecuta primero *#malscraper top* o *#malscraper start=N*.');
    }

    await m.react('⏳');
    await m.reply(`⏳ Importando *${state.collected.length}* personajes con verificación completa de duplicados...`);
    try {
      const result = importCharacters(state.collected);
      state.collected = [];
      saveState(state);
      await m.react('✅');
      return conn.reply(m.chat, `╭─⬣「 ✅ IMPORTACIÓN COMPLETADA 」⬣
│
│ ✅ *Agregados:* ${result.added.length}
│ ↷ *Rechazados:* ${result.rejected.length} (duplicados/inválidos)
│ 🎴 *Total BD:* ${result.total}
│
${result.rejected.length > 0 ? `│ *Rechazados:*\n${result.rejected.slice(0, 5).map((r) => `│   ⚠️ ${r.name}: ${r.reason}`).join('\n')}\n${result.rejected.length > 5 ? `│   ... y ${result.rejected.length - 5} más\n` : ''}` : ''}│
╰─⬣ ¡Personajes listos en el gacha! ⬣`, m);
    } catch (e) {
      await m.react('❌');
      return m.reply('❌ Error al importar: ' + e.message);
    }
  }

  // Bloqueo común si ya existe un trabajo activo
  if (activeJob) {
    return m.reply(`⚠️ Ya hay un proceso activo (*${activeJob.kind}*).\n\n📊 *#malscraper status* — Ver estado\n🛑 *#malscraper stop* — Detener`);
  }

  // ─── UPGRADE EXISTENTES EN BD: #malscraper hd [N|id=X] [ultra] ───
  if (/^(?:hd|upgrade|mejorar)(?:\s|$)/i.test(cmd)) {
    const idMatch = rawText.match(/\bid\s*=\s*(\d+)/i);
    const numMatch = !idMatch ? rawText.match(/\b(\d+)\b/) : null;
    const targetId = idMatch ? idMatch[1] : null;
    const limit = numMatch ? Math.min(Math.max(parseInt(numMatch[1], 10), 1), 150) : 40;
    const { mode, keepMal } = parseScrapeFlags(rawText, 'hd', limit);

    await m.react('✨');
    const desc = targetId ? `personaje ID *${targetId}*` : `hasta *${limit}* personajes con foto MAL chica`;
    await conn.reply(m.chat, `✨ Iniciando mejora HD (*${mode.toUpperCase()}*) para ${desc}...`, m);

    activeJob = { kind: `HD (${mode})`, startTime: Date.now(), stopRequested: false };
    try {
      const res = await runExistingDbHdUpgrade({
        limit,
        targetId,
        mode,
        keepMal,
        shouldStop: () => Boolean(activeJob?.stopRequested),
      });
      const elapsed = Math.round((Date.now() - activeJob.startTime) / 1000);
      await m.react('✅');
      return conn.reply(m.chat, `╭─⬣「 ✨ MEJORA HD COMPLETADA 」⬣
│
│ 🔎 *Analizados:* ${res.scanned}
│ 🖼️ *Actualizados a HD:* ${res.upgraded}
│ ↷ *Sin mejora encontrada:* ${res.unchanged}
│ ⏱️ *Tiempo:* ${elapsed}s${res.aborted ? '\n│ 🛑 *Detenido manualmente*' : ''}
│
${res.samples.length ? `│ *Ejemplos mejorados:*\n${res.samples.map((s) => `│   ▸ ${s}`).join('\n')}\n│\n` : ''}╰─⬣ Usa #wimage <nombre> para probar ⬣`, m);
    } catch (e) {
      await m.react('❌');
      return m.reply(`❌ Error en mejora HD: ${e.message}`);
    } finally {
      activeJob = null;
    }
  }

  // Verificar si hay lote pendiente sin importar antes de iniciar nuevo scraping
  if (state.collected.length > 0) {
    return m.reply(`⚠️ Ya hay *${state.collected.length}* personajes pendientes en caché (MAL IDs ${state.lastStartId}..${state.lastEndId}).

*Opciones:*
• *#malscraper import* — Importar lote a la BD
• *#malscraper preview* — Revisar antes de importar
• *#malscraper clear* — Descartar el lote actual`);
  }

  // ─── MODO RÁPIDO TOP ANILIST: #malscraper top [pag] [batch=N] [ultra|fast] ───
  if (/^top(?:\s|=|$)/i.test(cmd)) {
    const pageMatch = rawText.match(/^top\s*(?:=|\s)\s*(\d+)/i);
    const startPage = pageMatch ? Math.max(1, parseInt(pageMatch[1], 10)) : (state.lastTopPage || 0) + 1;
    const { mode, batchSize, keepMal } = parseScrapeFlags(rawText, 'hd', 50);
    const idx = buildExistingIndex();

    await m.react('⚡');
    await conn.reply(m.chat, `╭─⬣「 ⚡ SCRAPING RÁPIDO ANILIST 」⬣
│
│ 📄 *Página inicio:* ${startPage}
│ 🎯 *Objetivo:* ${batchSize} personajes nuevos
│ 🎨 *Calidad imagen:* ${mode.toUpperCase()}
│ 🎴 *BD actual:* ${idx.count} personajes
│
╰─⬣ 25 personajes por consulta + HD ⬣`, m);

    state.running = true;
    saveState(state);
    activeJob = { kind: `Top AniList p.${startPage}`, startTime: Date.now(), stopRequested: false };

    const onCheckpoint = async (partial, curPage, lastName, found, total) => {
      state.collected = partial;
      state.lastTopPage = curPage;
      saveState(state);
      if (found % 25 === 0) {
        await conn.reply(m.chat, `📊 *Progreso Top:* ${found}/${total} (pág ${curPage})\n📝 Último: _${lastName}_`, m).catch(() => {});
      }
    };

    runTopAniListScrape({
      startPage,
      batchSize,
      mode,
      keepMal,
      shouldStop: () => Boolean(activeJob?.stopRequested),
      onCheckpoint,
    }).then(async (res) => {
      const elapsed = Math.round((Date.now() - (activeJob?.startTime || Date.now())) / 1000);
      activeJob = null;
      state.running = false;
      state.collected = res.collected;
      state.lastTopPage = res.lastPage;
      state.stats = res.stats;
      saveState(state);

      await conn.reply(m.chat, `╭─⬣「 ✅ TOP SCRAPING LISTO 」⬣
│
│ ✅ *Nuevos:* ${res.stats.found} (HD: ${res.stats.hdUpgraded})
│ ↷ *Duplicados:* ${res.stats.duplicates}
│ 📄 *Última pág.:* ${res.lastPage}
│ ⏱️ *Tiempo:* ${elapsed}s${res.aborted ? '\n│ 🛑 *Detenido por usuario*' : ''}
│
│ • *#malscraper preview* — Revisar lote
│ • *#malscraper import* — Guardar en BD
│
╰─⬣ ¡Listo para importar! ⬣`, m).catch(() => {});
      await m.react('✅').catch(() => {});
    }).catch(async (e) => {
      activeJob = null;
      state.running = false;
      saveState(state);
      await m.reply(`❌ Error en Top AniList: ${e.message}`).catch(() => {});
      await m.react('❌').catch(() => {});
    });
    return;
  }

  // ─── NEXT / START=N ─────────────────────────────────────────
  let effectiveText = rawText;
  if (/^next(?:\s|$)/i.test(cmd)) {
    if (!state.lastEndId) {
      return m.reply('⚠️ No hay un scraping MAL previo. Usa *#malscraper start=1* o *#malscraper top*.');
    }
    const nextStart = state.lastEndId + 1;
    effectiveText = `start=${nextStart} ${rawText.replace(/^next/i, '').trim()}`;
  }

  const startMatch = effectiveText.match(/start\s*=\s*(\d+)/i);
  if (!startMatch) {
    return m.reply('❌ Uso: *#malscraper start=N* | *#malscraper top* | *#malscraper hd 30*\n\nEscribe *#malscraper help* para ver todas las opciones.');
  }

  const startId = parseInt(startMatch[1], 10);
  if (isNaN(startId) || startId < 1) {
    return m.reply('❌ El ID inicial debe ser un número mayor a 0.');
  }

  const { mode, batchSize, keepMal } = parseScrapeFlags(effectiveText, 'hd', DEFAULT_BATCH_SIZE);
  const idx = buildExistingIndex();
  const circuit = getJikanCircuitStatus();

  await m.react('🔍');
  await conn.reply(m.chat, `╭─⬣「 🔍 SCRAPING INICIADO 」⬣
│
│ 🆔 *ID inicio MAL:* ${startId}
│ 🎯 *Objetivo:* ${batchSize} personajes nuevos
│ 🎨 *Modo imagen:* ${mode.toUpperCase()}
│ 🌐 *Motor:* ${circuit.open ? 'MAL HTML directo' : 'Jikan + fallback MAL'}
│ 🎴 *BD actual:* ${idx.count} personajes
│
│ 📊 *#malscraper status* · 🛑 *#malscraper stop*
│
╰─⬣ Guardado incremental automático cada 5 chars ⬣`, m);

  state.running = true;
  state.lastStartId = startId;
  state.collected = [];
  saveState(state);

  activeJob = { kind: `MAL start=${startId} (${mode})`, startTime: Date.now(), stopRequested: false };

  const onCheckpoint = async (partial, lastId, lastName, found, total) => {
    state.collected = partial;
    state.lastEndId = lastId;
    saveState(state);
    if (found % 25 === 0) {
      await conn.reply(m.chat, `📊 *Progreso:* ${found}/${total}\n🆔 ID MAL actual: ${lastId}\n📝 Último: _${lastName}_`, m).catch(() => {});
    }
  };

  runMalScrape({
    startId,
    batchSize,
    mode,
    keepMal,
    shouldStop: () => Boolean(activeJob?.stopRequested),
    onCheckpoint,
  }).then(async (res) => {
    const elapsed = Math.round((Date.now() - (activeJob?.startTime || Date.now())) / 1000);
    activeJob = null;
    state.running = false;
    state.collected = res.collected;
    state.lastEndId = res.lastId;
    state.stats = res.stats;
    saveState(state);

    await conn.reply(m.chat, `╭─⬣「 ✅ SCRAPING COMPLETADO 」⬣
│
│ ✅ *Nuevos:* ${res.stats.found} (HD: ${res.stats.hdUpgraded})
│ ↷ *Duplicados:* ${res.stats.duplicates}
│ ⚠️ *Omitidos:* ${res.stats.skipped}
│ 🆔 *Último ID MAL:* ${res.lastId}
│ ⏱️ *Tiempo:* ${elapsed}s${res.aborted ? '\n│ 🛑 *Detenido por usuario*' : ''}
│
│ • *#malscraper preview* — Ver personajes
│ • *#malscraper import* — Guardar en BD
│ • *#malscraper next* — Siguiente lote
│
╰─⬣ Lote listo para importar ⬣`, m).catch(() => {});
    await m.react('✅').catch(() => {});
  }).catch(async (e) => {
    activeJob = null;
    state.running = false;
    saveState(state);
    await m.reply(`❌ Error durante el scraping: ${e.message}`).catch(() => {});
    await m.react('❌').catch(() => {});
  });
};

handler.help = ['malscraper [top|start=N|hd|next|status|preview|import|clear|calidad|stop]'];
handler.tags = ['gacha'];
handler.command = ['malscraper', 'malchar', 'scrapmal'];
handler.owner = false;

handler.group = true

export default handler;
