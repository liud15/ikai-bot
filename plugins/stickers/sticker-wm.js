import { addExif } from '../../lib/sticker.js';
import { sticker } from '../../lib/sticker.js';
import fetch from 'node-fetch';
import axios from 'axios';

let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!m.quoted) return m.reply(
      `𓆩♡𓆪 *REACUÑAR STICKER* 𓆩♡𓆪\n` +
      `─── ⋆⋅♡⋅⋆ ───\n` +
      `╰┈➤ Cambia el autor de un sticker existente.\n\n` +
      `▸ Uso : Responde a un sticker y usa\n` +
      `*${usedPrefix + command} Pack | Autor*`
  );

  const sticker = await m.quoted.download();
  if (!sticker) return m.reply(
      `𓆩♡𓆪 *ERROR DE DESCARGA* 𓆩♡𓆪\n` +
      `─── ⋆⋅♡⋅⋆ ───\n` +
      `╰┈➤ No se ha podido procesar el sticker.`
  );

  const textoParts = text.split(/[\u2022|]/).map(part => part.trim());
  const userId = m.sender;
  let packstickers = global.db.data.users[userId] || {};
  let texto1 = textoParts[0] || packstickers.text1 || global.packsticker;
  let texto2 = textoParts[1] || packstickers.text2 || global.packsticker2;

  const exif = await addExif(sticker, texto1, texto2);

  await conn.sendMessage(m.chat, { sticker: exif }, { quoted: m });
};

handler.help = ['wm'];
handler.tags = ['tools'];
handler.command = ['take', 'robar', 'wm'];

handler.group = true

export default handler;
