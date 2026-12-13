import fetch from 'node-fetch';
import {
  MAX_APK_BYTES,
  downloadApkFile,
  searchApk,
} from '../../lib/apk.js';
import { cleanupFile, fmtSize } from '../../lib/download-utils.js';

async function safeReact(m, emoji) {
  try {
    if (typeof m?.react === 'function') await m.react(emoji);
  } catch {
    // Ignore reaction failures on restricted chats
  }
}

async function buildThumbnailBase64(imageUrl) {
  if (!imageUrl) return undefined;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 8000);
  try {
    const res = await fetch(imageUrl, { signal: controller.signal });
    if (!res.ok) return undefined;
    const buff = Buffer.from(await res.arrayBuffer());
    const sharp = (await import('sharp')).default;
    const resized = await sharp(buff).resize(320).jpeg({ quality: 80 }).toBuffer();
    return resized.toString('base64');
  } catch {
    return undefined;
  } finally {
    clearTimeout(timer);
  }
}

function buildInfoCaption(appInfo) {
  const lines = [
    '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
    ' ✦ ```APK DOWNLOADER```',
    '',
    `> ⊹ *App:* ${appInfo.name}`,
    `> ⊹ *Paquete:* \`${appInfo.packageName}\``,
    `> ⊹ *Versión:* ${appInfo.version || 'Última'}`,
    `> ⊹ *Peso:* ${appInfo.sizeText || 'Desconocido'}`,
  ];
  if (appInfo.updated) {
    lines.push(`> ⊹ *Actualizado:* ${appInfo.updated}`);
  }
  if (appInfo.developer) {
    lines.push(`> ⊹ *Desarrollador:* ${appInfo.developer}`);
  }
  if (appInfo.isXapk) {
    lines.push('> ⊹ *Formato:* .xapk (requiere instalador SAI / ZArchiver)');
  }
  lines.push('*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*');
  return lines.join('\n');
}

async function sendDocumentQueuedOrDirect(conn, chatJid, payload, quoted) {
  if (typeof conn?.sendMessageQueued === 'function') {
    return conn.sendMessageQueued(
      chatJid,
      payload,
      { quoted },
      {
        label: 'descargas-apk',
        minGapMs: 1200,
        maxRetries: 2,
      }
    );
  }
  return conn.sendMessage(chatJid, payload, { quoted });
}

const handler = async (m, { conn, text, usedPrefix = '.', command = 'apk' }) => {
  const query = (text || m?.quoted?.text || '').trim();
  if (!query) {
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`USO INCORRECTO\`\`\`\n\n` +
        `> ⊹ Envía el nombre, ID de paquete o enlace de Play Store.\n\n` +
        `> ⊹ *Ejemplos:*\n` +
        `> ▸ ${usedPrefix + command} WhatsApp\n` +
        `> ▸ ${usedPrefix + command} Spotify\n` +
        `> ▸ ${usedPrefix + command} com.termux\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    );
  }

  let downloaded = null;
  try {
    await safeReact(m, '🔍');

    const appInfo = await searchApk(query);
    if (!appInfo.ok) {
      await safeReact(m, '❌');
      return conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n` +
          `> ⊹ ${appInfo.message || 'No se encontró la aplicación solicitada.'}\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
      );
    }

    if (appInfo.sizeBytes > 0 && appInfo.sizeBytes > MAX_APK_BYTES) {
      await safeReact(m, '❌');
      return conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✦ \`\`\`ARCHIVO MUY GRANDE\`\`\`\n\n` +
          `> ⊹ *App:* ${appInfo.name}\n` +
          `> ⊹ *Paquete:* \`${appInfo.packageName}\`\n` +
          `> ⊹ *Peso:* ${fmtSize(appInfo.sizeBytes)} (supera el límite de ${fmtSize(MAX_APK_BYTES)})\n\n` +
          `> ⊹ *Descarga manual:*\n` +
          `> ▸ ${appInfo.downloadUrl}\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
      );
    }

    await safeReact(m, '⬇️');

    const caption = buildInfoCaption(appInfo);
    const thumbPromise = buildThumbnailBase64(appInfo.icon || appInfo.banner);

    if (appInfo.banner || appInfo.icon) {
      try {
        await conn.sendMessage(
          m.chat,
          {
            image: { url: appInfo.banner || appInfo.icon },
            caption,
          },
          { quoted: m }
        );
      } catch (bannerErr) {
        console.warn('[descargas-apk] Error enviando banner:', bannerErr?.message || bannerErr);
        await conn.reply(m.chat, caption, m);
      }
    } else {
      await conn.reply(m.chat, caption, m);
    }

    downloaded = await downloadApkFile(appInfo, { maxBytes: MAX_APK_BYTES });
    const jpegThumbnail = await thumbPromise;

    await sendDocumentQueuedOrDirect(
      conn,
      m.chat,
      {
        document: { url: downloaded.filePath },
        fileName: downloaded.fileName,
        mimetype: downloaded.mimetype,
        ...(jpegThumbnail ? { jpegThumbnail } : {}),
      },
      m
    );

    await safeReact(m, '✔️');
  } catch (e) {
    await safeReact(m, '❌');
    if (e?.code === 'SIZE_LIMIT' && e?.manualUrl) {
      return conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
          ` ✦ \`\`\`ARCHIVO MUY GRANDE\`\`\`\n\n` +
          `> ⊹ ${e.message}\n\n` +
          `> ⊹ *Descarga manual:*\n` +
          `> ▸ ${e.manualUrl}\n` +
          `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
      );
    }
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ✦ \`\`\`ERROR AL DESCARGAR\`\`\`\n\n` +
        `> ⊹ ${e?.message || 'Ocurrió un error al descargar la APK.'}\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    );
  } finally {
    await cleanupFile(downloaded?.filePath);
  }
};

handler.command = ['apk', 'getapk', 'apkdl'];
handler.help = ['apk <nombre>', 'getapk <nombre>'];
handler.tags = ['descargas'];


handler.group = true

export default handler;
