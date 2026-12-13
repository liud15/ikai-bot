import { LIMITS, cleanupFile, fmtSize, resolveMediaKey } from '../../lib/download-utils.js';
import {
  downloadInstagramMedia,
  extractInstagramUrl,
  parseInstagramUrl,
  scrapeInstagram,
} from '../../lib/instagram.js';

const MAX_CAROUSEL_ITEMS = 15;

const TYPE_LABELS = {
  reel: 'Reel',
  carousel: 'Carrusel',
  post: 'Publicación',
  tv: 'IGTV',
  story: 'Historia',
};

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function getEmoji(name, fallback) {
  return typeof globalThis !== 'undefined' && globalThis[name] ? globalThis[name] : fallback;
}

async function safeReact(m, emoji) {
  try {
    if (typeof m?.react === 'function') await m.react(emoji);
  } catch {
    // Ignore reaction errors on restricted chats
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
    const found = extractInstagramUrl(raw);
    if (found && parseInstagramUrl(found)) return found;
  }
  return '';
}

function buildCaption(result, totalSentCount) {
  const label = TYPE_LABELS[result.type] || 'Multimedia';
  const lines = [
    '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
    ' ✦ ```DESCARGA COMPLETADA```',
    '',
    `> ⊹ *Tipo:* ${label}${totalSentCount > 1 ? ` (${totalSentCount} archivos)` : ''}`,
  ];
  if (result.author) {
    lines.push(`> ⊹ *Autor:* @${result.author.replace(/^@+/, '')}`);
  }
  if (result.caption) {
    const cleanCap = result.caption.replace(/\s+/g, ' ').trim();
    const shortCap = cleanCap.length > 180 ? `${cleanCap.slice(0, 177)}...` : cleanCap;
    if (shortCap) lines.push(`> ⊹ *Descripción:* ${shortCap}`);
  }
  lines.push('*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*');
  return lines.join('\n');
}

async function sendMediaPayload(conn, chatJid, payload, quoted, isCarousel) {
  if (typeof conn?.sendMessageQueued === 'function') {
    return conn.sendMessageQueued(
      chatJid,
      payload,
      { quoted },
      {
        label: 'descargas-instagram',
        minGapMs: isCarousel ? 1500 : 800,
        maxRetries: 2,
      }
    );
  }
  return conn.sendMessage(chatJid, payload, { quoted });
}

const handler = async (m, { args, text, conn }) => {
  const candidateUrl = pickCandidateInput(text, args, m);

  if (!candidateUrl || !parseInstagramUrl(candidateUrl)) {
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`USO INCORRECTO\`\`\`\n\n` +
        `> ⊹ Ingresa o responde a un enlace válido de Instagram.\n` +
        `> ⊹ Soporta: *Reels, Posts, Carruseles, IGTV* y */share/*.\n` +
        `> ⊹ Ejemplo: *.ig https://www.instagram.com/reel/...*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    );
  }

  await safeReact(m, getEmoji('rwait', '⏳'));

  try {
    const result = await scrapeInstagram(candidateUrl);
    if (!result.ok || !Array.isArray(result.medias) || result.medias.length === 0) {
      await safeReact(m, getEmoji('error', '❌'));
      return conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n` +
          `> ⊹ ${result.message || 'No se pudo obtener el contenido de Instagram.'}\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
      );
    }

    const totalFound = result.medias.length;
    const toSend = result.medias.slice(0, MAX_CAROUSEL_ITEMS);
    const isCarousel = toSend.length > 1;
    const firstCaption = buildCaption(result, totalFound);
    const code = result.shortcode || 'media';

    let sentCount = 0;
    let lastError = null;

    for (let i = 0; i < toSend.length; i += 1) {
      const item = toSend[i];
      let downloaded = null;
      try {
        downloaded = await downloadInstagramMedia(item, { maxBytes: LIMITS.MEDIA_MAX_BYTES });
        const mediaKey = resolveMediaKey(downloaded.mime, downloaded.sizeBytes);
        const fileName = `instagram_${code}_${i + 1}.${downloaded.ext}`;
        const slideCaption =
          i === 0
            ? firstCaption
            : `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n> ⊹ *Archivo ${i + 1}/${toSend.length}* (${fmtSize(downloaded.sizeBytes)})\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

        const payload = {
          [mediaKey]: { url: downloaded.filePath },
          mimetype: downloaded.mime,
          fileName,
          caption: slideCaption,
        };

        try {
          await sendMediaPayload(conn, m.chat, payload, m, isCarousel);
        } catch (sendErr) {
          if (mediaKey === 'video' || mediaKey === 'image') {
            const docPayload = {
              document: { url: downloaded.filePath },
              mimetype: downloaded.mime,
              fileName,
              caption: slideCaption,
            };
            await sendMediaPayload(conn, m.chat, docPayload, m, isCarousel);
          } else {
            throw sendErr;
          }
        }

        sentCount += 1;
        if (isCarousel && i < toSend.length - 1 && typeof conn?.sendMessageQueued !== 'function') {
          await sleep(1200);
        }
      } catch (itemErr) {
        lastError = itemErr;
        console.warn(`[descargas-instagram] Error enviando archivo ${i + 1}:`, itemErr?.message || itemErr);
      } finally {
        await cleanupFile(downloaded?.filePath);
      }
    }

    if (sentCount === 0) {
      await safeReact(m, getEmoji('error', '❌'));
      return conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✦ \`\`\`ERROR AL DESCARGAR\`\`\`\n\n` +
          `> ⊹ ${lastError?.message || 'No se pudo descargar ni enviar el archivo.'}\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
      );
    }

    if (sentCount < toSend.length) {
      await conn.reply(
        m.chat,
        `> ⊹ _Aviso: ${toSend.length - sentCount} archivo(s) del carrusel no pudieron enviarse._`,
        m
      );
    }
    if (totalFound > MAX_CAROUSEL_ITEMS) {
      await conn.reply(
        m.chat,
        `> ⊹ _Se enviaron los primeros ${MAX_CAROUSEL_ITEMS} de ${totalFound} archivos del carrusel._`,
        m
      );
    }

    await safeReact(m, getEmoji('done', '✅'));
  } catch (err) {
    console.error('[descargas-instagram] Error general:', err);
    await safeReact(m, getEmoji('error', '❌'));
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`ERROR EN DESCARGA\`\`\`\n\n` +
        `> ⊹ ${err?.message || 'Ocurrió un error al procesar el enlace de Instagram.'}\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    );
  }
};

handler.command = ['instagram', 'ig'];
handler.tags = ['descargas'];
handler.help = ['instagram', 'ig'];
handler.group = true;

export default handler;
