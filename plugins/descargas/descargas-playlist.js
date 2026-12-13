import { Innertube } from 'youtubei.js';
import { downloadYouTube, sanitizeFileName } from '../../lib/ytdl.js';
import { LIMITS, bufferToDisk, cleanupFileSync, resolveMediaKey, getFileSize, sizeLimitMessage } from '../../lib/download-utils.js';

import axios from 'axios';

let handler = async (m, { conn, text, command, usedPrefix }) => {
  if (!text) return m.reply(
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
    ` ✦ \`\`\`USO INCORRECTO\`\`\`\n\n` +
    `> ⊹ Ingresa el link de una playlist o álbum de YouTube/YouTube Music.\n\n` +
    `> ⊹ *Ejemplos:*\n` +
    `> ▸ \`${usedPrefix + command} https://music.youtube.com/playlist?list=OLAK5uy_kiV3micl_ZkhUhVT_Dba1czHshonqnFMM\`\n` +
    `> ▸ \`${usedPrefix + command} https://youtube.com/playlist?list=PLx0sYb...\`\n` +
    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
  )

  // Normalizar URLs de YouTube Music → YouTube estándar para compatibilidad
  let input = text.replace(/music\.youtube\.com/g, 'www.youtube.com')

  const listMatch = input.match(/[?&]list=([a-zA-Z0-9_-]+)/);
  if (!listMatch) return m.reply('❌ No se encontró un ID de playlist/álbum válido en el enlace.');
  const listId = listMatch[1];
  const isAlbum = listId.startsWith('OLAK5uy_');
  const label = isAlbum ? 'álbum' : 'playlist';

  try {
    const yt = await Innertube.create({
      fetch: async (input, init) => {
        let url = typeof input === 'string' ? input : (input.url || input.href || input.toString());
        if (url === '[object Request]') url = input.url;

        let method = 'GET';
        let body = undefined;
        const headers = {};
        
        if (typeof input === 'object' && input.url) {
          method = input.method || method;
          if (input.headers && typeof input.headers.entries === 'function') {
            for (const [k, v] of input.headers.entries()) headers[k] = v;
          }
          if (method !== 'GET' && method !== 'HEAD' && typeof input.text === 'function') {
            body = await input.clone().text();
          }
        }
        
        if (init) {
          method = init.method || method;
          if (init.headers) {
             if (typeof init.headers.entries === 'function') {
               for (const [k, v] of init.headers.entries()) headers[k] = v;
             } else {
               for (const [k, v] of Object.entries(init.headers)) headers[k] = v;
             }
          }
          if (init.body) body = init.body;
        }

        const res = await axios({
          url, method, headers, data: body, responseType: 'arraybuffer', validateStatus: () => true
        });

        return {
          ok: res.status >= 200 && res.status < 300,
          status: res.status,
          statusText: res.statusText,
          headers: { get: (key) => res.headers[key.toLowerCase()] },
          text: async () => res.data.toString('utf8'),
          json: async () => JSON.parse(res.data.toString('utf8')),
          arrayBuffer: async () => res.data
        };
      }
    });
    const playlist = await yt.getPlaylist(listId);
    
    if (!playlist.items || playlist.items.length === 0) {
      return m.reply(`❌ No se encontraron canciones en ${isAlbum ? 'el álbum' : 'la playlist'}. Puede que sea privada o no exista.`);
    }

    const items = playlist.items.map(item => ({
      id: item.content_id || item.id || item.videoId,
      title: item.metadata?.title?.text || item.title?.text || item.title || 'Desconocido'
    })).filter(i => i.id);

    if (items.length === 0) {
      return m.reply(`❌ No se pudo extraer los audios de este ${label}.`);
    }

    // Limitamos la playlist para no bloquear el bot por rate limits
    const maxItems = 20; // Límite de seguridad
    const itemsToDownload = items.slice(0, maxItems);
    
    await m.reply(`🎵 Se encontraron ${items.length} canciones en ${isAlbum ? 'el álbum' : 'la playlist'}. ${items.length > maxItems ? `Descargando las primeras ${maxItems} para evitar saturación del servidor...` : 'Iniciando descargas...'}`);

    for (let i = 0; i < itemsToDownload.length; i++) {
      const item = itemsToDownload[i];
      const url = `https://youtu.be/${item.id}`;
      
      let tmpPathObj = null
      try {
        const result = await downloadYouTube(url, 'audio');
        tmpPathObj = await bufferToDisk(result.buffer, '.mp3')
        result.buffer = null
        const fileSizeBytes = getFileSize(tmpPathObj)
        const fileName = sanitizeFileName(item.title);
        
        // Obtener el thumbnail
        const thumbUrl = `https://i.ytimg.com/vi/${item.id}/hqdefault.jpg`;
        let jpegThumbnail = undefined;
        try {
          const resThumb = await axios.get(thumbUrl, { responseType: 'arraybuffer' });
          const sharp = (await import('sharp')).default;
          const resized = await sharp(resThumb.data).resize(320).jpeg({ quality: 80 }).toBuffer();
          jpegThumbnail = resized.toString('base64');
        } catch (e) {
          console.warn('[playlist] Error descargando thumbnail para', item.title, e.message || e);
        }
        
        await conn.sendMessage(m.chat, {
          document: { url: tmpPathObj },
          mimetype: result.mime || 'audio/mpeg',
          fileName: `${fileName}.mp3`,
          jpegThumbnail,
          caption: `\n ✦ \`\`\`${item.title}\`\`\`\n\n> ˖⁺ _${global.wm || 'IKAIBOT-MD By Liu'}_ ⁺˖`,
          contextInfo: {
            isForwarded: true,
            forwardingScore: 1
          }
        }, { quoted: m });
        
        // Pausa entre envíos para evitar "rate-overlimit" de WhatsApp y del API de descargas
        await new Promise(resolve => setTimeout(resolve, 3000));
      } catch (err) {
        console.error(`[playlist] Error descargando ${item.title}:`, err);
        // Si hay error en una, notificamos y pasamos a la siguiente
        await conn.sendMessage(m.chat, { text: `❌ Falló la descarga de: *${item.title}*\n${String(err.message).substring(0, 50)}...` }, { quoted: m });
      } finally {
        if (tmpPathObj) cleanupFileSync(tmpPathObj)
      }
    }
    
    await m.reply(`✅ Descarga ${isAlbum ? 'del álbum' : 'de la playlist'} finalizada.`);

  } catch (e) {
    console.error('[descargas-playlist] Error:', e);
    m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR GENERAL\`\`\`\n\n> ⊹ Ocurrió un error al procesar ${isAlbum ? 'el álbum' : 'la playlist'}:\n> ▸ \`${e.message}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
  }
}

handler.help = ['playlist <link>', 'album <link>']
handler.tags = ['downloader']
handler.command = ['playlist', 'dlplaylist', 'album', 'dlalbum']
handler.daftar = true

handler.group = true

export default handler
