import axios from 'axios';

const getRaylaisKey = () => (global.raylaisKey || process.env.RAYLAIS_API_KEY || "").trim();
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

async function resolveVideoUrl(url) {
  try {
    const res = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`, {
      timeout: 12000,
      headers: { 'User-Agent': USER_AGENT }
    });
    const data = res.data?.data;
    let dl = data?.hdplay || data?.play || data?.wmplay;
    if (dl) {
      if (dl.startsWith('/')) dl = 'https://www.tikwm.com' + dl;
      return dl;
    }
  } catch (_) {}
  return null;
}

let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!text) {
    return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`USO INCORRECTO\`\`\`\n\n> ⊹ Envía: \`${usedPrefix + command} <búsqueda>\`\n> ⊹ *Ejemplo:* \`${usedPrefix + command} yuki suou\`\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
  }

  const query = text.trim();
  await m.react("⏳");
  await conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`BUSCANDO EN TIKTOK\`\`\`\n\n> ⊹ Descargando videos para: *${query}*...\n> ˖⁺ _Espere un momento por favor._ ⁺˖\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);

  try {
    let videos = [];

    // ── ESTRATEGIA 1: Raylais Search API + Resolver de Media TikWM ──
    const raylaisKey = getRaylaisKey();
    if (raylaisKey) try {
      console.log(`[TikTokSearch] Consultando Raylais para: "${query}"...`);
      const res = await axios.get("https://app.raylais.cc.cd/api/tiktok/search", {
        params: {
          query: query.slice(0, 100),
          limit: 8
        },
        headers: {
          "x-api-key": raylaisKey,
          "User-Agent": USER_AGENT
        },
        timeout: 15000
      });

      const data = res.data;
      if (data && data.success && Array.isArray(data.results) && data.results.length > 0) {
        const topResults = data.results.slice(0, 5);
        console.log(`[TikTokSearch Raylais] ${topResults.length} resultados encontrados. Resolviendo enlaces de descarga en paralelo...`);

        const resolved = await Promise.allSettled(
          topResults.map(async (v) => {
            const vUrl = v.url || `https://www.tiktok.com/@${v.author?.username || 'user'}/video/${v.id}`;
            const dlUrl = await resolveVideoUrl(vUrl);
            if (!dlUrl) return null;
            return {
              title: (v.description || 'Video de TikTok').replace(/\n+/g, ' ').trim(),
              url: vUrl,
              author: v.author?.nickname || v.author?.username || 'user',
              dl: dlUrl
            };
          })
        );

        videos = resolved
          .filter(r => r.status === 'fulfilled' && r.value && r.value.dl)
          .map(r => r.value);

        console.log(`[TikTokSearch Raylais] ${videos.length} videos listos para descarga.`);
      }
    } catch (e) {
      console.error("[TikTokSearch] Error en API Raylais:", e.message);
    }

    // ── ESTRATEGIA 2: Respaldo con TikWM Feed Search (descarga directa) ──
    if (videos.length < 5) {
      try {
        console.log(`[TikTokSearch] Buscando videos adicionales en TikWM Feed...`);
        const res = await axios.get('https://tikwm.com/api/feed/search', {
          params: { keywords: query, count: 12, cursor: 0, HD: 1 },
          timeout: 15000,
          headers: {
            'User-Agent': USER_AGENT,
            'Accept': 'application/json'
          }
        });
        const items = res.data?.data?.videos || res.data?.data || [];
        for (const v of items) {
          if (videos.length >= 5) break;
          let dl = v.hdplay || v.play || v.wmplay;
          if (!dl) continue;
          if (dl.startsWith('/')) dl = 'https://www.tikwm.com' + dl;
          const author = typeof v.author === 'object' && v.author ? (v.author.nickname || v.author.unique_id || 'user') : (v.author || 'user');
          const authorName = typeof v.author === 'object' && v.author ? (v.author.unique_id || 'user') : 'user';
          const id = v.video_id || v.id || '';
          const vUrl = `https://www.tiktok.com/@${authorName}/video/${id}`;

          if (videos.some(x => x.url === vUrl || x.dl === dl)) continue;
          videos.push({
            title: (v.title || v.desc || 'Video de TikTok').replace(/\n+/g, ' ').trim(),
            url: vUrl,
            author: author,
            dl: dl
          });
        }
        console.log(`[TikTokSearch TikWM Feed] Total de videos listos: ${videos.length}`);
      } catch (fbErr) {
        console.error('[TikTokSearch] Error en TikWM feed:', fbErr.message);
      }
    }

    if (videos.length === 0) {
      await m.react("😕");
      return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n> ⊹ No se encontraron videos descargables para: *${query}*\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    }

    // ── Enviar los videos en formato Álbum (máximo 5) ──
    const toSend = videos.slice(0, 5);
    const albumMessage = await conn.sendMessage(m.chat, {
      album: {
        expectedImageCount: 0,
        expectedVideoCount: toSend.length
      }
    }, { quoted: m });

    for (let i = 0; i < toSend.length; i++) {
      const v = toSend[i];
      const caption = [
        '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
        '',
        ' ✦ ```TIKTOK SEARCH```',
        '',
        `> ⊹ *Búsqueda:* ${query}`,
        `> ⊹ *Video:* ${i + 1}/${toSend.length}`,
        `>> ▸ *Título:* ${v.title.slice(0, 80)}`,
        `>> ▸ *Autor:* @${v.author}`,
        `>> ▸ *Enlace:* ${v.url}`,
        '',
        '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*'
      ].join('\n');

      try {
        await conn.sendMessage(m.chat, {
          video: { url: v.dl },
          caption: caption,
          albumParentKey: albumMessage.key
        });
      } catch (sendErr) {
        console.error(`[TikTokSearch] Error enviando video ${i + 1}:`, sendErr.message);
      }
    }

    await m.react("✅");

  } catch (error) {
    console.error('[TikTokSearch] Error general:', error);
    await m.react("❌");
    return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`ERROR DE BÚSQUEDA\`\`\`\n\n> ⊹ Ocurrió un error al procesar los videos: ${error.message}\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
  }
};

handler.help = ['tiktoksearch <q>', 'tiktoks <q>'];
handler.tags = ['herramientas', 'descargas'];
handler.command = ['tiktoksearch', 'tiktoks', 'ttsearch', 'ttss', 'buscador-tiktok'];

if (typeof module !== 'undefined') module.exports = handler;
handler.group = true

export default handler;
