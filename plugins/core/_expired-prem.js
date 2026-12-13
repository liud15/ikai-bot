const handler = (m) => m;

const SWEEP_INTERVAL_MS = 60 * 1000;
const INDEX_REFRESH_MS = 30 * 60 * 1000;

globalThis.__expiredPremState ??= {
  index: new Set(),
  lastIndexAt: 0,
  lastSweepAt: 0,
  running: false,
};

async function expireUserIfDue(conn, m, jid, user, now) {
  if (!user || !user.premium || !user.premiumTime || user.premiumTime === 0) return false;
  const state = globalThis.__expiredPremState;
  state.index.add(jid);
  if (now < user.premiumTime) return false;

  user.premiumTime = 0;
  user.premium = false;
  state.index.delete(jid);

  const usuarioJid = String(jid).split('@')[0];
  const textoo = `「✐」@${usuarioJid} Se agotó tu tiempo como usuario premium`;
  try {
    await conn?.sendMessage?.(
      jid,
      { text: textoo, mentions: [jid] },
      jid === m?.sender ? { quoted: m } : {},
    );
  } catch {}
  return true;
}

export async function all(m) {
  const users = global.db?.data?.users;
  if (!users || typeof users !== 'object') return;

  const now = Date.now();
  const state = globalThis.__expiredPremState;

  // Vía rápida O(1): verificar primero al remitente actual sin escanear toda la tabla users
  if (m?.sender && users[m.sender]?.premium) {
    await expireUserIfDue(this, m, m.sender, users[m.sender], now);
  }

  // Barrido periódico sobre el índice en RAM (evita iterar 67k+ usuarios en cada mensaje)
  if (state.running || (now - state.lastSweepAt) < SWEEP_INTERVAL_MS) return;

  state.running = true;
  state.lastSweepAt = now;
  try {
    if ((now - state.lastIndexAt) >= INDEX_REFRESH_MS) {
      const freshIndex = new Set();
      for (const [jid, u] of Object.entries(users)) {
        if (u && u.premium && u.premiumTime && u.premiumTime !== 0) {
          freshIndex.add(jid);
        }
      }
      state.index = freshIndex;
      state.lastIndexAt = now;
    }

    if (state.index.size === 0) return;

    for (const jid of [...state.index]) {
      const user = users[jid];
      if (!user || !user.premium || !user.premiumTime || user.premiumTime === 0) {
        state.index.delete(jid);
        continue;
      }
      await expireUserIfDue(this, m, jid, user, now);
    }
  } finally {
    state.running = false;
  }
}
