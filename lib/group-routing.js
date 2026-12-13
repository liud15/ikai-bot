/**
 * Deterministic multi-bot group routing and failover helpers.
 * Prevents sub-bots from staying silent due to stale group caches, antiLag
 * mismatches, expired primaryBot locks, or unresponsive higher-priority bots.
 */

export function stripDevice(jid = '') {
  if (!jid) return '';
  const str = String(jid);
  let raw = str.split('@')[0];
  raw = raw.split(':')[0];
  if (str.endsWith('@lid')) return `${raw}@lid`;
  if (str.endsWith('@g.us') || str.endsWith('@newsletter') || str.endsWith('@broadcast')) return str;
  return `${raw}@s.whatsapp.net`;
}

export function jidDigits(jid = '') {
  return String(jid).split('@')[0].split(':')[0].replace(/\D/g, '');
}

/**
 * Checks whether a JID string represents an individual user (PN/LID) rather than a group/broadcast/channel.
 */
export function isUserJid(jid = '') {
  if (!jid || typeof jid !== 'string') return false;
  const trimmed = jid.trim();
  if (!trimmed.includes('@')) return false;
  return (
    !trimmed.endsWith('@g.us') &&
    !trimmed.endsWith('@broadcast') &&
    !trimmed.endsWith('@newsletter')
  );
}

/**
 * Extracts all candidate JID strings from a Baileys v7 participant entry
 * (which may be either a plain JID string or an object `{ id, lid, phoneNumber }`).
 */
export function extractParticipantIds(participant) {
  if (!participant) return [];
  if (typeof participant === 'string') return participant ? [participant] : [];
  if (typeof participant !== 'object') return [];

  const out = [];
  const add = (val) => {
    if (!val || typeof val !== 'string') return;
    const trimmed = val.trim();
    if (!trimmed) return;
    out.push(trimmed.includes('@') ? trimmed : `${trimmed}@s.whatsapp.net`);
  };
  add(participant.phoneNumber);
  add(participant.id);
  add(participant.lid);
  return [...new Set(out)];
}

/**
 * Resolves a single readable JID string from a Baileys v7 participant entry.
 */
export function resolveParticipantJid(participant) {
  if (!participant) return '';
  if (typeof participant === 'string') return participant.trim();
  if (typeof participant !== 'object') return '';

  const candidates = [participant.phoneNumber, participant.id, participant.lid];
  for (const val of candidates) {
    if (typeof val === 'string' && val.trim()) {
      const trimmed = val.trim();
      return trimmed.includes('@') ? trimmed : `${trimmed}@s.whatsapp.net`;
    }
  }
  return '';
}

/**
 * Serializes a Baileys v7 participant entry for `messageStubParameters` so downstream
 * parsers (`_welcome.js`, `_autodetect.js`, `processMessageStubType`) receive strings.
 */
export function serializeStubParam(participant) {
  if (!participant) return '';
  if (typeof participant === 'string') return participant;
  if (typeof participant === 'object') {
    try {
      const normalized = { ...participant };
      if (typeof normalized.phoneNumber === 'string' && normalized.phoneNumber && !normalized.phoneNumber.includes('@')) {
        normalized.phoneNumber = `${normalized.phoneNumber}@s.whatsapp.net`;
      }
      return JSON.stringify(normalized);
    } catch {
      return resolveParticipantJid(participant);
    }
  }
  return String(participant);
}

function normalizeCandidateUserJid(val) {
  if (!val || typeof val !== 'string') return '';
  const trimmed = val.trim();
  if (!trimmed) return '';
  const withDomain = trimmed.includes('@') ? trimmed : `${trimmed}@s.whatsapp.net`;
  return isUserJid(withDomain) ? withDomain : '';
}

/**
 * Builds a synthetic `WebMessageInfo`-like stub message from a `group-participants.update`
 * event, preserving `author` / `authorPn` so `m.sender` never falls back to the group JID.
 */
export function buildParticipantStubMessage({
  groupId,
  stubType,
  participant,
  author,
  authorPn,
  conn = null,
  timestamp = Math.floor(Date.now() / 1000),
} = {}) {
  const actorPrimary = isUserJid(author) ? author.trim() : '';
  const actorAlt = normalizeCandidateUserJid(authorPn);
  const participantJid = actorPrimary || actorAlt || undefined;
  const participantAlt =
    actorAlt && actorAlt !== participantJid
      ? actorAlt
      : actorPrimary && actorPrimary !== participantJid
        ? actorPrimary
        : undefined;

  let fromMe = false;
  if (participantJid && conn) {
    const selfRaw = [
      conn.user?.id,
      conn.user?.jid,
      conn.user?.lid,
      conn.authState?.creds?.me?.id,
      conn.authState?.creds?.me?.lid,
    ].filter(Boolean);
    const selfStripped = new Set(selfRaw.map(stripDevice));
    const selfDigits = new Set(selfRaw.map(jidDigits).filter((d) => d.length >= 7));
    for (const cand of [participantJid, participantAlt].filter(Boolean)) {
      const cleanCand = stripDevice(cand);
      const candDigits = jidDigits(cand);
      if (selfStripped.has(cleanCand) || (candDigits.length >= 7 && selfDigits.has(candDigits))) {
        fromMe = true;
        break;
      }
    }
  }

  const key = {
    remoteJid: groupId,
    fromMe,
    id: `stub-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
  };
  if (participantJid) key.participant = participantJid;
  if (participantAlt) key.participantAlt = participantAlt;

  const stubMsg = {
    key,
    messageStubType: stubType,
    messageStubParameters: [serializeStubParam(participant)],
    messageTimestamp: timestamp,
  };
  if (participantJid) stubMsg.participant = participantJid;
  return stubMsg;
}

/**
 * Checks whether a bot socket is permitted to reply in a group under `chat.antiLag` (`chat.per`).
 * The main bot is always permitted. Matches both clean JID and phone digits to avoid @lid mismatches.
 *
 * @param {string} botJid - Clean or raw JID of candidate bot
 * @param {string} mainBotJid - Clean or raw JID of main bot
 * @param {object} chatData - Group database entry
 * @param {object} [opts] - Optional known phones/IDs set for LID-aware matching
 * @returns {boolean}
 */
export function isBotAllowedByAntiLag(botJid, mainBotJid, chatData, opts = {}) {
  if (!chatData?.antiLag) return true;

  const cleanBot = stripDevice(botJid);
  const botDigits = jidDigits(cleanBot);
  const cleanMain = stripDevice(mainBotJid);
  const mainDigits = jidDigits(cleanMain);

  if (cleanMain && (cleanBot === cleanMain || (botDigits && botDigits === mainDigits))) {
    return true;
  }

  const perList = Array.isArray(chatData.per) ? chatData.per : [];
  if (perList.length === 0) return false;

  const allowedIds = new Set(perList.map(stripDevice).filter(Boolean));
  const allowedDigits = new Set(perList.map(jidDigits).filter(Boolean));

  if (cleanBot && allowedIds.has(cleanBot)) return true;
  if (botDigits && allowedDigits.has(botDigits)) return true;

  if (opts.knownIds) {
    for (const id of opts.knownIds) {
      if (allowedIds.has(stripDevice(id))) return true;
    }
  }
  if (opts.knownPhones) {
    for (const phone of opts.knownPhones) {
      if (allowedDigits.has(phone)) return true;
    }
  }
  return false;
}

/**
 * Expires non-manual `primaryBot` entries older than 30 minutes (matching owner-diagnose docs).
 *
 * @param {object} chatData - Group DB record
 * @param {number} [now=Date.now()]
 * @returns {boolean} True if expired and cleared
 */
export function cleanupExpiredPrimaryBot(chatData, now = Date.now()) {
  if (!chatData?.primaryBot) return false;
  if (chatData.primaryBotManual) return false;
  const ts = Number(chatData._primaryBotTs || 0);
  if (ts > 0 && now - ts > 30 * 60 * 1000) {
    delete chatData.primaryBot;
    delete chatData._primaryBotTs;
    return true;
  }
  return false;
}

/**
 * Filters connected bots eligible to answer in `chatId`, excluding sockets that are
 * offline/locked, filtered out by `antiLag`, or absent from group participants.
 * Never trusts stale `.chats` objects when `participants` is empty; only relies on
 * real runtime `_knownGroups` membership observed during the current session.
 */
export function filterEligibleGroupBots({
  allBots = [],
  currentBot,
  chatId,
  participants = [],
  chatData = {},
  mainBot = null,
  isBotAlive,
  isBotInGroup,
  getSocketJid,
  getBotIdentities,
  now = Date.now(),
}) {
  const mainJid = mainBot ? getSocketJid(mainBot) : getSocketJid(currentBot);

  return allBots.filter((c) => {
    if (!c) return false;
    if (typeof isBotAlive === 'function' && !isBotAlive(c)) return false;
    if (c._reachoutLockedUntil && c._reachoutLockedUntil > now) return false;

    const cJid = getSocketJid(c);
    const ids = typeof getBotIdentities === 'function' ? getBotIdentities(c) : {};
    if (!isBotAllowedByAntiLag(cJid, mainJid, chatData, ids)) {
      return false;
    }

    if (c === currentBot) return true;

    if (Array.isArray(participants) && participants.length > 0) {
      const inGroup = typeof isBotInGroup === 'function' ? isBotInGroup(c, participants) : false;
      if (inGroup) {
        c._knownGroups ??= new Set();
        c._knownGroups.add(chatId);
      }
      return inGroup;
    }

    // Without live participants metadata, only consider bots observed alive inside this chat in-session
    return Boolean(c._knownGroups?.has(chatId));
  });
}

/**
 * Computes ordered responder hierarchy for eligible bots in a group.
 *
 * @returns {{ role: 'primary'|'secondary', rank: number, orderedBots: Array, manualPrimary: boolean, primaryPresent: boolean }}
 */
export function computeGroupBotDecision({
  currentBot,
  eligibleBots = [],
  chatData = {},
  mainBot = null,
  getSocketJid,
}) {
  if (!eligibleBots || eligibleBots.length <= 1) {
    return {
      role: 'primary',
      rank: 0,
      orderedBots: eligibleBots.length ? eligibleBots : [currentBot],
      manualPrimary: false,
      primaryPresent: false,
    };
  }

  // Case A: Explicit `.setprimary` configured
  if (chatData?.primaryBot) {
    const targetPrimary = stripDevice(chatData.primaryBot);
    const targetDigits = jidDigits(targetPrimary);

    const primaryConn = eligibleBots.find((c) => {
      const cJid = getSocketJid(c);
      const cDigits = jidDigits(cJid);
      return (targetDigits && cDigits === targetDigits) || stripDevice(cJid) === targetPrimary;
    });

    if (primaryConn) {
      const others = eligibleBots
        .filter((c) => c !== primaryConn)
        .sort((a, b) => String(getSocketJid(a)).localeCompare(String(getSocketJid(b))));
      const orderedBots = [primaryConn, ...others];
      const rank = orderedBots.indexOf(currentBot);
      return {
        role: currentBot === primaryConn ? 'primary' : 'secondary',
        rank: rank >= 0 ? rank : 1,
        orderedBots,
        manualPrimary: Boolean(chatData.primaryBotManual),
        primaryPresent: true,
      };
    }
  }

  // Case B: Deterministic default hierarchy (mainBot first, then sub-bots sorted by JID)
  const mainInEligible = mainBot && eligibleBots.includes(mainBot) ? [mainBot] : [];
  const subbots = eligibleBots
    .filter((c) => c !== mainBot)
    .sort((a, b) => String(getSocketJid(a)).localeCompare(String(getSocketJid(b))));
  const orderedBots = [...mainInEligible, ...subbots];
  const rank = orderedBots.indexOf(currentBot);

  return {
    role: rank <= 0 ? 'primary' : 'secondary',
    rank: rank >= 0 ? rank : orderedBots.length,
    orderedBots,
    manualPrimary: false,
    primaryPresent: false,
  };
}

/**
 * Waits briefly in ranked steps when another bot is prioritized, allowing automatic
 * takeover if the higher-priority bot failed to decrypt or left in a stale cache.
 *
 * @returns {Promise<{ shouldProceed: boolean, tookOver: boolean }>}
 */
export async function waitForPrimaryOrTakeover({
  cmdExecMap,
  cmdMsgKey,
  rank = 0,
  manualPrimary = false,
  hasVerifiedParticipants = false,
  primaryBootTimeMs = 0,
  msgTimeMs = 0,
  stepMs = 900,
  pollIntervalMs = 150,
  nowFn = () => Date.now(),
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  if (rank <= 0) {
    return { shouldProceed: true, tookOver: false };
  }

  const primaryJustBootedForMsg = Boolean(
    manualPrimary &&
    primaryBootTimeMs > 0 &&
    msgTimeMs > 0 &&
    msgTimeMs < (primaryBootTimeMs + 1000)
  );

  // Respect explicit admin `.setprimary` when verified present AND awake for this message
  if (manualPrimary && hasVerifiedParticipants && !primaryJustBootedForMsg) {
    return { shouldProceed: false, tookOver: false };
  }

  if (!cmdExecMap || !cmdMsgKey) {
    return { shouldProceed: false, tookOver: false };
  }

  const maxWaitMs = Math.min(rank, 3) * stepMs;
  const deadline = nowFn() + maxWaitMs;

  while (nowFn() < deadline) {
    const existing = cmdExecMap.get(cmdMsgKey);
    if (existing && nowFn() - existing.time < 15 * 60 * 1000) {
      return { shouldProceed: false, tookOver: false };
    }
    const remaining = deadline - nowFn();
    if (remaining <= 0) break;
    await sleepFn(Math.min(pollIntervalMs, remaining));
  }

  const existingFinal = cmdExecMap.get(cmdMsgKey);
  if (existingFinal && nowFn() - existingFinal.time < 15 * 60 * 1000) {
    return { shouldProceed: false, tookOver: false };
  }

  return { shouldProceed: true, tookOver: true };
}

/**
 * Synchronously removes departed bot/user JIDs from the in-memory `groupMetadataCache`
 * on `remove` events so stale caches never keep dead bots marked as present.
 */
export function evictRemovedParticipantsFromCache(groupCache, groupId, removedJids = []) {
  if (!groupCache || !groupId || !Array.isArray(removedJids) || removedJids.length === 0) return false;
  const cached = typeof groupCache.get === 'function' ? groupCache.get(groupId) : null;
  if (!cached || !Array.isArray(cached.participants) || cached.participants.length === 0) return false;

  const flatIds = removedJids.flatMap(extractParticipantIds);
  if (flatIds.length === 0) return false;

  const targetIds = new Set(flatIds.map(stripDevice).filter(Boolean));
  const targetDigits = new Set(flatIds.map(jidDigits).filter(Boolean));

  const beforeLen = cached.participants.length;
  cached.participants = cached.participants.filter((p) => {
    if (!p) return false;
    const ids = [p.id, p.lid, p.phoneNumber].filter(Boolean);
    for (const id of ids) {
      if (targetIds.has(stripDevice(id))) return false;
      const d = jidDigits(id);
      if (d && targetDigits.has(d)) return false;
    }
    return true;
  });

  if (cached.participants.length !== beforeLen && typeof groupCache.set === 'function') {
    groupCache.set(groupId, cached);
    return true;
  }
  return false;
}

const DEFAULT_STUB_CLAIM_TTL_MS = 15_000;
const DEFAULT_MSG_CLAIM_TTL_MS = 15 * 60 * 1000;
const MAX_GROUP_ACTION_CLAIMS = 3000;
const PARTICIPANT_STUB_TYPES = new Set([27, 28, 29, 30, 32, 172]);

function getSharedGroupActionClaims() {
  const map = globalThis.__ikaiGroupActionClaims ??= new Map();
  return map;
}

function pruneGroupActionClaims(claimMap, now, ttlMs) {
  if (!claimMap || claimMap.size <= MAX_GROUP_ACTION_CLAIMS) return;
  for (const [key, entry] of claimMap) {
    const age = now - Number(entry?.ts ?? entry?.time ?? 0);
    if (!Number.isFinite(age) || age > Math.max(ttlMs, DEFAULT_STUB_CLAIM_TTL_MS)) {
      claimMap.delete(key);
    }
    if (claimMap.size <= MAX_GROUP_ACTION_CLAIMS) return;
  }
  while (claimMap.size > MAX_GROUP_ACTION_CLAIMS) {
    const oldest = claimMap.keys().next().value;
    if (oldest === undefined) break;
    claimMap.delete(oldest);
  }
}

/**
 * Checks if `conn` currently holds admin/superadmin privileges inside `participants`.
 */
export function isBotAdminInParticipants(conn, participants = [], { getBotIdentities, isBotInGroup } = {}) {
  if (!conn || !Array.isArray(participants) || participants.length === 0) return false;
  const identities = typeof getBotIdentities === 'function' ? getBotIdentities(conn) : null;
  const selfRaw = [
    conn.user?.id,
    conn.user?.jid,
    conn.user?.lid,
    conn.authState?.creds?.me?.id,
    conn.authState?.creds?.me?.lid,
    conn._sessionJid,
    conn._sessionPhone,
  ].filter(Boolean);
  const knownIds = new Set([...(identities?.knownIds || []), ...selfRaw.map(stripDevice)].filter(Boolean));
  const knownPhones = new Set([
    ...(identities?.knownPhones || []),
    ...selfRaw.map(jidDigits).filter((d) => d.length >= 6),
  ]);

  for (const p of participants) {
    if (!p || (p.admin !== 'admin' && p.admin !== 'superadmin')) continue;
    const pIds = extractParticipantIds(p);
    for (const id of pIds) {
      const clean = stripDevice(id);
      const digits = jidDigits(id);
      if (clean && knownIds.has(clean)) return true;
      if (digits && knownPhones.has(digits)) return true;
    }
  }
  if (typeof isBotInGroup === 'function' && isBotInGroup(conn, [])) return false;
  return false;
}

/**
 * Resolves a stub target entry (string JID or JSON `{id, lid, phoneNumber}`) into a
 * canonical cross-bot identifier so PN vs LID notifications share one lock key.
 */
export function canonicalizeGroupTarget(raw, { participants = [], lidmap = {} } = {}) {
  if (!raw) return '';
  let obj = null;
  let candidate = '';
  if (typeof raw === 'object') {
    obj = raw;
  } else if (typeof raw === 'string') {
    const trimmed = raw.trim();
    if (!trimmed) return '';
    if (trimmed.startsWith('{')) {
      try {
        obj = JSON.parse(trimmed);
      } catch {
        obj = null;
      }
    }
    candidate = trimmed;
  } else {
    candidate = String(raw);
  }

  const ids = obj ? extractParticipantIds(obj) : [candidate];
  const pnDirect = obj?.phoneNumber
    ? jidDigits(obj.phoneNumber)
    : ids.find((j) => j.endsWith('@s.whatsapp.net'));
  if (pnDirect) {
    const digits = jidDigits(pnDirect);
    if (digits) return digits;
  }

  for (const id of ids) {
    const clean = stripDevice(id);
    if (!clean) continue;
    if (clean.endsWith('@s.whatsapp.net')) {
      const d = jidDigits(clean);
      if (d) return d;
    }
    if (clean.endsWith('@lid')) {
      const match = Array.isArray(participants)
        ? participants.find((p) => p && (stripDevice(p.id || '') === clean || stripDevice(p.lid || '') === clean))
        : null;
      const fromMeta = match?.phoneNumber || (match?.id?.endsWith('@s.whatsapp.net') ? match.id : '');
      if (fromMeta) {
        const d = jidDigits(fromMeta);
        if (d) return d;
      }
      const mapped = lidmap?.[clean] || lidmap?.[clean.split('@')[0]];
      if (mapped) {
        const d = jidDigits(String(mapped));
        if (d) return d;
      }
    }
  }

  const fallback = stripDevice(ids[0] || candidate);
  return fallback.toLowerCase();
}

/**
 * Builds a deterministic cross-socket event key for Baileys stubs (both native `w:gp2`
 * messages and synthetic `group-participants.update` stubs).
 */
export function buildGroupStubEventKey({
  chatId = '',
  stubType = 0,
  parameters = [],
  participants = [],
  lidmap = {},
} = {}) {
  const numType = Number(stubType || 0);
  const rawParams = Array.isArray(parameters) ? parameters : [];
  if (PARTICIPANT_STUB_TYPES.has(numType)) {
    const targets = rawParams
      .map((p) => canonicalizeGroupTarget(p, { participants, lidmap }))
      .filter(Boolean)
      .sort();
    return `stub:${chatId}:${numType}:${targets.join(',') || 'none'}`;
  }
  const firstParam = typeof rawParams[0] === 'string'
    ? rawParams[0].trim().slice(0, 120)
    : canonicalizeGroupTarget(rawParams[0], { participants, lidmap });
  return `stub:${chatId}:${numType}:${firstParam}`;
}

/**
 * Coordinates group-wide notifications and automations across multiple connected bots
 * in the same group so only the elected primary (or next ranked failover bot) responds.
 *
 * @returns {Promise<{ shouldProceed: boolean, role: 'primary'|'secondary'|'single', rank: number, tookOver: boolean, reason: string }>}
 */
export async function coordinateGroupAction({
  m,
  conn,
  participants = [],
  groupMetadata = null,
  chatData = null,
  scope = 'group',
  eventKey = '',
  ttlMs,
  preferAdmin = false,
  waitForPrimary = true,
  stepMs = 700,
  pollIntervalMs = 120,
  maxFailoverRanks = 1,
  allBots,
  mainBot,
  isBotAlive,
  isBotInGroup,
  getSocketJid,
  getBotIdentities,
  claimMap = null,
  lidmap = null,
  nowFn = () => Date.now(),
  sleepFn = (ms) => new Promise((resolve) => setTimeout(resolve, ms)),
} = {}) {
  const chatId = m?.chat || m?.key?.remoteJid || '';
  if (!chatId || !chatId.endsWith('@g.us') || !conn) {
    return { shouldProceed: true, role: 'single', rank: 0, tookOver: false, reason: 'non_group' };
  }

  const resolvedMeta = Array.isArray(participants) && participants.length > 0
    ? { participants }
    : (groupMetadata || globalThis.groupMetadataCache?.get?.(chatId) || conn?.chats?.[chatId]?.metadata || {});
  const effectiveParticipants = Array.isArray(resolvedMeta?.participants) ? resolvedMeta.participants : [];
  const resolvedChatData = chatData || globalThis.db?.data?.chats?.[chatId] || {};
  const resolvedLidmap = lidmap || globalThis.db?.data?.lidmap || {};

  const stubType = Number(m?.messageStubType || 0);
  const resolvedKey = eventKey || (
    stubType > 0
      ? buildGroupStubEventKey({
          chatId,
          stubType,
          parameters: m?.messageStubParameters,
          participants: effectiveParticipants,
          lidmap: resolvedLidmap,
        })
      : `msg:${chatId}:${m?.key?.id || m?.id || ''}`
  );
  const effectiveTtlMs = typeof ttlMs === 'number' && ttlMs > 0
    ? ttlMs
    : (stubType > 0 ? DEFAULT_STUB_CLAIM_TTL_MS : DEFAULT_MSG_CLAIM_TTL_MS);

  const claims = claimMap || getSharedGroupActionClaims();
  const claimKey = `${scope}:${resolvedKey}`;
  const now = nowFn();

  const existing = claims.get(claimKey);
  if (existing && (now - Number(existing.time ?? existing.ts ?? 0)) < effectiveTtlMs) {
    return { shouldProceed: false, role: 'secondary', rank: 0, tookOver: false, reason: 'already_claimed' };
  }

  const activeMain = mainBot !== undefined ? mainBot : (globalThis.conn || null);
  const rawBots = Array.isArray(allBots)
    ? allBots
    : [...new Set([activeMain, ...(globalThis.conns || []), conn].filter(Boolean))];
  const resolveJid = typeof getSocketJid === 'function'
    ? getSocketJid
    : (s) => stripDevice(s?.decodeJid?.(s?.user?.jid || s?.user?.id || '') || s?.user?.jid || s?.user?.id || '');
  const resolveAlive = typeof isBotAlive === 'function'
    ? isBotAlive
    : (s) => Boolean(s?.user && !s._isClosed && !s._disconnected);
  const resolveBotInGroup = typeof isBotInGroup === 'function'
    ? isBotInGroup
    : (botSock, list) => {
        if (!botSock || !Array.isArray(list)) return false;
        const botClean = stripDevice(resolveJid(botSock));
        const botPhone = jidDigits(botClean);
        return list.some((p) =>
          extractParticipantIds(p).some((id) => {
            const clean = stripDevice(id);
            return (botClean && clean === botClean) || (botPhone && jidDigits(clean) === botPhone);
          })
        );
      };

  cleanupExpiredPrimaryBot(resolvedChatData, now);

  let eligibleBots = filterEligibleGroupBots({
    allBots: rawBots.filter(resolveAlive),
    currentBot: conn,
    chatId,
    participants: effectiveParticipants,
    chatData: resolvedChatData,
    mainBot: activeMain,
    isBotAlive: resolveAlive,
    isBotInGroup: resolveBotInGroup,
    getSocketJid: resolveJid,
    getBotIdentities,
    now,
  });

  if (preferAdmin && effectiveParticipants.length > 0) {
    const adminEligible = eligibleBots.filter((botSock) =>
      isBotAdminInParticipants(botSock, effectiveParticipants, { getBotIdentities, isBotInGroup })
    );
    if (adminEligible.length > 0) {
      if (!adminEligible.includes(conn)) {
        return { shouldProceed: false, role: 'secondary', rank: adminEligible.length, tookOver: false, reason: 'non_admin_deferred' };
      }
      eligibleBots = adminEligible;
    }
  }

  const decision = computeGroupBotDecision({
    currentBot: conn,
    eligibleBots,
    chatData: resolvedChatData,
    mainBot: activeMain,
    getSocketJid: resolveJid,
  });

  if (decision.role === 'secondary') {
    const hasVerifiedPresence = effectiveParticipants.length > 0 || eligibleBots.length > 1;
    const primaryConn = decision.orderedBots?.[0];
    const primaryBootTimeMs = Number(primaryConn?._connectionStartTime || primaryConn?._connectedAt || 0);
    const rawSecOrMs = typeof m?.messageTimestamp?.toNumber === 'function'
      ? m.messageTimestamp.toNumber()
      : Number(m?.messageTimestamp?.low ?? m?.messageTimestamp ?? 0);
    const rawTsMs = Number.isFinite(rawSecOrMs) && rawSecOrMs > 0
      ? (rawSecOrMs < 1e11 ? rawSecOrMs * 1000 : rawSecOrMs)
      : 0;

    if (!waitForPrimary || (decision.rank > maxFailoverRanks && hasVerifiedPresence)) {
      return { shouldProceed: false, role: 'secondary', rank: decision.rank, tookOver: false, reason: 'deferred_to_primary' };
    }

    const takeover = await waitForPrimaryOrTakeover({
      cmdExecMap: claims,
      cmdMsgKey: claimKey,
      rank: decision.rank,
      manualPrimary: decision.manualPrimary,
      hasVerifiedParticipants: effectiveParticipants.length > 0,
      primaryBootTimeMs,
      msgTimeMs: rawTsMs,
      stepMs,
      pollIntervalMs,
      nowFn,
      sleepFn,
    });
    if (!takeover.shouldProceed) {
      return { shouldProceed: false, role: 'secondary', rank: decision.rank, tookOver: false, reason: 'claimed_during_wait' };
    }
  }

  const commitNow = nowFn();
  const recheck = claims.get(claimKey);
  if (recheck && (commitNow - Number(recheck.time ?? recheck.ts ?? 0)) < effectiveTtlMs) {
    return { shouldProceed: false, role: 'secondary', rank: decision.rank, tookOver: false, reason: 'lost_race' };
  }

  claims.set(claimKey, {
    bot: resolveJid(conn),
    time: commitNow,
    ts: commitNow,
  });
  pruneGroupActionClaims(claims, commitNow, effectiveTtlMs);

  return {
    shouldProceed: true,
    role: decision.role,
    rank: decision.rank,
    tookOver: decision.role === 'secondary',
    reason: decision.role === 'secondary' ? 'failover_claimed' : 'primary_claimed',
  };
}
