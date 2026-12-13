let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!text) return m.reply(
      `𓆩♡𓆪 *MARCA DE AGUA* 𓆩♡𓆪\n` +
      `─── ⋆⋅♡⋅⋆ ───\n` +
      `╰┈➤ Configura el nombre del pack y autor\n` +
      `por defecto para tus stickers.\n\n` +
      `▸ Uso : *${usedPrefix + command} Pack | Autor*\n` +
      `▸ Ejemplo : *${usedPrefix + command} Ikai | Juan*\n` +
      `▸ Solo autor : *${usedPrefix + command} | Juan*`
  );

  // Dividimos el texto por | o • y quitamos espacios a los lados
  let [packname, ...authorParts] = text.split(/\||•/).map(v => v.trim());
  let author = authorParts.join(' | '); // Por si el autor tiene pipes en su nombre

  if (!packname) packname = '';
  if (!author) author = '';

  let user = global.db.data.users[m.sender];
  
  // Guardamos en la base de datos del usuario
  user.text1 = packname;
  user.text2 = author;

  m.reply(
      `𓆩♡𓆪 *CONFIGURACIÓN EXITOSA* 𓆩♡𓆪\n` +
      `─── ⋆⋅♡⋅⋆ ───\n` +
      `╰┈➤ Tus stickers llevarán tu firma personal.\n\n` +
      `▸ Pack : *${packname || 'Sin nombre'}*\n` +
      `▸ Autor : *${author || 'Sin nombre'}*`
  );
};

handler.help = ['setsticker <pack>|<autor>'];
handler.tags = ['sticker'];
handler.command = ['setsticker', 'configurarsticker', 'setwm'];

handler.group = true

export default handler;
