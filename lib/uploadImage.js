import axios from 'axios';
import FormData from 'form-data';
import { fileTypeFromBuffer } from 'file-type';
import crypto from 'crypto';

/**
 * Sube archivos a https://files.evogb.win/ (API evogb.win)
 * @param {Buffer} buffer File Buffer
 * @return {Promise<string>} URL pública del archivo
 */
export default async (buffer) => {
  let ext = 'jpg';
  let mime = 'image/jpeg';
  try {
    const ft = await fileTypeFromBuffer(buffer);
    if (ft?.ext) ext = ft.ext;
    if (ft?.mime) mime = ft.mime;
  } catch (_) {}

  const filename = `${crypto.randomBytes(6).toString('hex')}.${ext}`;
  const form = new FormData();
  form.append('file', buffer, { filename, contentType: mime });
  form.append('urlMode', 'default');
  form.append('author', global.botname || 'IkaiBot');

  const res = await axios.post('https://evogb.win/api/upload', form, {
    headers: { ...form.getHeaders() },
    maxBodyLength: Infinity,
    maxContentLength: Infinity,
    timeout: 60000
  });

  const data = res.data;
  if (!data?.success || !data?.url) {
    throw new Error('Error al subir a files.evogb.win: ' + JSON.stringify(data));
  }

  return String(data.url).trim();
};
