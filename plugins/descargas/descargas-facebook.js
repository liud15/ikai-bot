import { LIMITS, cleanupFile, fmtSize, resolveMediaKey } from '../../lib/download-utils.js';
import {
  downloadFacebookMedia,
  extractFacebookUrl,
  parseFacebookUrl,
  scrapeFacebook,
} from '../../lib/facebook.js';

const KIND_LABELS = {
  reel: 'Reel',
  watch: 'Watch Video',
  video: 'Video',
  photo: 'Imagen',
  post: 'Publicación',
  short: 'Video',
  share: 'Multimedia',
};

function getEmoji(name, fallback) {
  return typeof globalThis !== 'undefined' && globalThis[name] ? globalThis[name] : fallback;
}

async function safeReact(m, emoji) {
  try {
    if (typeof m?.react === 'function') await m.react(emoji);
  } catch {
    // Ignore reaction failures on restricted chats
  }
}

function pickCandidateInput(text, args, m) {
  const candidates = [
    text,
    Array.isArray(args) ? args.join(' ') : '',
    m?.quoted?.text,
    m?.quoted?.caption,
    m?.quoted?.msg?.caption,
  ];
  for (const raw of candidates) {
    if (!raw || typeof raw !== 'string') continue;
    const found = extractFacebookUrl(raw);
    if (found && parseFacebookUrl(found)) return found;
  }
  return '';
}

function buildCaption(result, downloaded) {
  const label = KIND_LABELS[result.kind] || 'Video';
  const lines = [
    '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
    ' ✦ ```FACEBOOK - DOWNLOAD```',
    '',
    `> ⊹ *Tipo:* ${label} (${downloaded.quality || 'HD'})`,
    `> ⊹ *Tamaño:* ${fmtSize(downloaded.sizeBytes)}`,
  ];
  if (result.author) {
    lines.push(`> ⊹ *Autor:* ${result.author}`);
  }
  if (result.title) {
    const cleanTitle = result.title.replace(/\s+/g, ' ').trim();
    const shortTitle = cleanTitle.length > 160 ? `${cleanTitle.slice(0, 157)}...` : cleanTitle;
    if (shortTitle) lines.push(`> ⊹ *Título:* ${shortTitle}`);
  }
  lines.push('*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*');
  return lines.join('\n');
}

async function sendMediaPayload(conn, chatJid, payload, quoted) {
  if (typeof conn?.sendMessageQueued === 'function') {
    return conn.sendMessageQueued(
      chatJid,
      payload,
      { quoted },
      {
        label: 'descargas-facebook',
        minGapMs: 800,
        maxRetries: 2,
      }
    );
  }
  return conn.sendMessage(chatJid, payload, { quoted });
}

const handler = async (m, { text, conn, args }) => {
  const candidateUrl = pickCandidateInput(text, args, m);

  if (!candidateUrl || !parseFacebookUrl(candidateUrl)) {
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`USO INCORRECTO\`\`\`\n\n` +
        `> ⊹ Ingresa o responde a un enlace válido de Facebook.\n` +
        `> ⊹ Soporta: *Reels, Watch, Videos, fb.watch* y */share/*.\n` +
        `> ⊹ Ejemplo: *.fb https://www.facebook.com/watch/?v=...*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    );
  }

  await safeReact(m, getEmoji('rwait', '⏳'));

  let downloaded = null;
  try {
    const result = await scrapeFacebook(candidateUrl);
    if (!result.ok || !Array.isArray(result.medias) || result.medias.length === 0) {
      await safeReact(m, getEmoji('error', '❌'));
      return conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n` +
          `> ⊹ ${result.message || 'No se pudo descargar el contenido. Verifica que sea público.'}\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
      );
    }

    downloaded = await downloadFacebookMedia(result.medias[0], {
      maxBytes: LIMITS.MEDIA_MAX_BYTES,
    });

    const mediaKey = resolveMediaKey(downloaded.mime, downloaded.sizeBytes);
    const code = result.videoId || 'video';
    const fileName = `facebook_${code}.${downloaded.ext}`;
    const caption = buildCaption(result, downloaded);

    const payload = {
      [mediaKey]: { url: downloaded.filePath },
      mimetype: downloaded.mime,
      fileName,
      caption,
    };

    try {
      await sendMediaPayload(conn, m.chat, payload, m);
    } catch (sendErr) {
      if (mediaKey === 'video' || mediaKey === 'image') {
        const docPayload = {
          document: { url: downloaded.filePath },
          mimetype: downloaded.mime,
          fileName,
          caption,
        };
        await sendMediaPayload(conn, m.chat, docPayload, m);
      } else {
        throw sendErr;
      }
    }

    await safeReact(m, getEmoji('done', '✅'));
  } catch (err) {
    console.error('[descargas-facebook] Error:', err?.message || err);
    await safeReact(m, getEmoji('error', '❌'));
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`ERROR AL DESCARGAR\`\`\`\n\n` +
        `> ⊹ ${err?.message || 'No se pudo descargar ni enviar el video de Facebook.'}\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    );
  } finally {
    await cleanupFile(downloaded?.filePath);
  }
};

handler.help = ['facebook', 'fb'];
handler.tags = ['descargas'];
handler.command = ['facebook', 'fb'];
handler.group = true;

export default handler;
