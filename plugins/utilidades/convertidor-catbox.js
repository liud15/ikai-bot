import fetch from "node-fetch";
import crypto from "crypto";
import { fileTypeFromBuffer } from "file-type";
import FormData from "form-data";
import axios from "axios";

const getImgbbKey = () => (global.imgbbKey || process.env.IMGBB_API_KEY || '').trim();

let handler = async (m, { conn }) => {
  let q = m.quoted ? m.quoted : m;
  let mime = (q.msg || q).mimetype || '';
  if (!mime) return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *TIPO DE ARCHIVO INVÁLIDO* ⚠️\n\n ⌲ Por favor, responde a un archivo válido (imagen, video, etc.).\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);

  await m.react('⏳');

  try {
    let media = await q.download();
    if (!Buffer.isBuffer(media) || media.length === 0) {
      throw new Error('No se pudo descargar el archivo multimedia.');
    }
    let isImage = /image\/(png|jpe?g|gif|webp)/i.test(mime);

    let link;
    let servicio;
    if (isImage) {
      try {
        link = await uploadToImgBB(media);
        servicio = 'ImgBB';
      } catch (e) {
        console.log("ImgBB falló, intentando con Freeimage.host...", e.message);
        try {
          link = await freeimage(media);
          servicio = 'Freeimage.host (Fallback)';
        } catch (e2) {
          console.log("Freeimage.host falló, intentando con evogb.win...", e2.message);
          link = await uploadToEvogb(media, mime);
          servicio = 'EvoGB (Fallback)';
        }
      }
    } else {
      link = await uploadToEvogb(media, mime);
      servicio = 'EvoGB (evogb.win)';
    }

    let txt = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n`;
    txt += ` ☁️ *U P L O A D E R* ☁️\n\n`;
    txt += ` ⌲ *Enlace:* ${link}\n`;
    txt += ` ⌲ *Tamaño:* ${formatBytes(media.length)}\n`;
    txt += ` ⌲ *Servicio:* ${servicio}\n`;
    txt += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

    await conn.reply(m.chat, txt, m);
    await m.react('✅');
  } catch (e) {
    console.error('Error en uploader:', e);
    await m.react('❌');
    await conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ *ERROR DE SUBIDA* ❌\n\n ⌲ ` + (e?.message || 'desconocido') + `\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
  }
};

handler.help = ['tourl2'];
handler.tags = ['transformador'];
handler.command = ['catbox', 'tourl2', 'cbx', 'imgbb'];
handler.group = true

export default handler;

function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
  const i = Math.floor(Math.log(bytes) / Math.log(1024));
  return `${(bytes / 1024 ** i).toFixed(2)} ${sizes[i]}`;
}

async function uploadToImgBB(buffer) {
  const apiKey = getImgbbKey();
  if (!apiKey) throw new Error('IMGBB_API_KEY no configurada');
  const base64 = buffer.toString('base64');
  const boundary = '----ImgBBIkaiBot' + crypto.randomBytes(8).toString('hex');

  const part1 = Buffer.from(
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="key"\r\n\r\n` +
    `${apiKey}\r\n` +
    `--${boundary}\r\n` +
    `Content-Disposition: form-data; name="image"\r\n\r\n` +
    `${base64}\r\n`,
    'utf-8'
  );
  const part2 = Buffer.from(`--${boundary}--\r\n`, 'utf-8');
  const body = Buffer.concat([part1, part2]);

  const response = await fetch("https://api.imgbb.com/1/upload", {
    method: "POST",
    body: body,
    headers: {
      "Content-Type": `multipart/form-data; boundary=${boundary}`,
      "Content-Length": body.length,
    },
  });

  const json = await response.json();
  if (!json.success) throw new Error(json.error?.message || 'Error al subir imagen');
  return json.data.url;
}

async function freeimage(content) {
  const { ext, mime } = (await fileTypeFromBuffer(content)) || { ext: 'bin', mime: 'application/octet-stream' };
  const randomName = crypto.randomBytes(5).toString("hex") + "." + ext;

  const form = new FormData();
  form.append('key', '6d207e02198a847aa98d0a2a901485a5');
  form.append('action', 'upload');
  form.append('format', 'json');
  form.append('source', content, { filename: randomName, contentType: mime });

  const response = await axios.post("https://freeimage.host/api/1/upload", form, {
    headers: {
      ...form.getHeaders()
    }
  });

  const responseData = response.data;
  console.log("[Fallback] Respuesta de Freeimage.host:", JSON.stringify(responseData));

  if (responseData && responseData.status_code === 200 && responseData.image && responseData.image.url) {
    return responseData.image.url;
  }
  throw new Error("Respuesta inválida de Freeimage.host");
}

function inferExtFromMime(mimeHint = '') {
  const clean = String(mimeHint || '').split(';')[0].trim().toLowerCase();
  const sub = clean.split('/')[1] || '';
  const map = {
    jpeg: 'jpg',
    quicktime: 'mov',
    'x-matroska': 'mkv',
    mpeg: 'mp3',
    mp4: 'mp4',
    webm: 'webm',
    ogg: 'ogg'
  };
  if (map[sub]) return map[sub];
  const safe = sub.replace(/[^a-z0-9]/g, '');
  return safe || 'bin';
}

async function uploadToEvogb(content, mimeHint = '') {
  const detected = (await fileTypeFromBuffer(content).catch(() => null)) || null;
  const cleanHint = String(mimeHint || '').split(';')[0].trim();
  const resolvedMime = detected?.mime || cleanHint || 'application/octet-stream';
  const ext = detected?.ext || inferExtFromMime(resolvedMime);
  const randomName = `${crypto.randomBytes(6).toString('hex')}.${ext}`;

  const form = new FormData();
  form.append('file', content, { filename: randomName, contentType: resolvedMime });
  form.append('urlMode', 'default');
  form.append('author', global.botname || 'IkaiBot');

  const response = await axios.post('https://evogb.win/api/upload', form, {
    headers: {
      ...form.getHeaders()
    },
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
    timeout: 120000
  });

  const data = response.data;
  if (!data?.success || !data?.url || !/^https?:\/\//i.test(String(data.url).trim())) {
    throw new Error(`evogb.win devolvió respuesta inválida: ${JSON.stringify(data || {})}`);
  }
  return String(data.url).trim();
}
