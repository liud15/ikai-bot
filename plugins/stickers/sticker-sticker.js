import { sticker, addExif } from '../../lib/sticker.js';
import uploadFile from '../../lib/uploadFile.js';
import uploadImage from '../../lib/uploadImage.js';
import { webp2png } from '../../lib/webp2mp4.js';
import { resolveOfficialChannelInfo } from '../../lib/menu-ui.js';

/**
 * Construye opciones de envío para que el sticker aparezca como reenviado del canal oficial.
 */
async function buildStickerSendOptions(conn) {
  const channelInfo = await resolveOfficialChannelInfo(conn).catch(() => null);
  if (!channelInfo?.newsletterJid) return {};
  return {
    contextInfo: {
      isForwarded: true,
      forwardingScore: 1,
      forwardedNewsletterMessageInfo: {
        newsletterJid: channelInfo.newsletterJid,
        newsletterName: channelInfo.newsletterName,
        serverMessageId: 100,
      },
    },
  };
}

let handler = async (m, { conn, args, usedPrefix, command }) => {
  let stiker = false;
  let handled = false;
  try {
    let q = m.quoted ? m.quoted : m;
    let mime = (q.msg || q).mimetype || q.mediaType || '';
    if (/webp|image|video/g.test(mime)) {
      if (/video/g.test(mime) && (q.msg || q).seconds > 15) {
        handled = true;
        return m.reply(
            `𓆩♡𓆪 *DURACIÓN EXCEDIDA* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ El video no puede exceder los 15 segundos.`
        );
      }
      let img = await q.download?.();

      if (!img) {
        handled = true;
        return conn.reply(m.chat, 
            `𓆩♡𓆪 *FORMATO INVÁLIDO* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Responde a una imagen o video para crear un sticker.`, 
        m);
      }

      const packstickers = global.db.data.users[m.sender];
      const texto1 = packstickers?.text1 || `${global.packsticker}`;
      const texto2 = packstickers?.text2 || `${global.packsticker2}`;

      if (/webp/g.test(mime)) {
        stiker = await addExif(img, texto1, texto2);
      } else {
        let out;
        try {
          stiker = await sticker(img, false, texto1, texto2);
        } catch (e) {
          console.error(e);
        } finally {
          if (!stiker) {
            if (/image/g.test(mime)) out = await uploadImage(img);
            else if (/video/g.test(mime)) out = await uploadFile(img);
            if (typeof out !== 'string') out = await uploadImage(img);
            stiker = await sticker(false, out, texto1, texto2);
          }
        }
      }
    } else if (args[0]) {
      if (isUrl(args[0])) {
        stiker = await sticker(false, args[0], global.packsticker, global.packsticker2);
      } else {
        handled = true;
        return m.reply(
            `𓆩♡𓆪 *ENLACE INVÁLIDO* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ El enlace proporcionado no es válido.`
        );
      }
    }
  } catch (e) {
    console.error(e);
  } finally {
    if (!handled) {
      if (Buffer.isBuffer(stiker) || (typeof stiker === 'string' && stiker.length > 0)) {
        const sendOptions = await buildStickerSendOptions(conn);
        await conn.sendFile(m.chat, stiker, 'sticker.webp', '', m, false, sendOptions);
      } else {
        await conn.reply(m.chat, 
            `𓆩♡𓆪 *FORMATO INVÁLIDO* 𓆩♡𓆪\n` +
            `─── ⋆⋅♡⋅⋆ ───\n` +
            `╰┈➤ Responde a una imagen o video para crear un sticker.`, 
        m);
      }
    }
  }
};

handler.help = ['stiker <img>', 'sticker <url>'];
handler.tags = ['sticker'];
handler.command = ['s', 'sticker', 'stiker'];

handler.group = true

export default handler;

const isUrl = (text) => {
  return text.match(new RegExp(/https?:\/\/(www\.)?[-a-zA-Z0-9@:%._+~#=]{1,256}\.[a-zA-Z0-9()]{1,6}\b([-a-zA-Z0-9()@:%_+.~#?&/=]*)(jpe?g|gif|png)/, 'gi'));
};
