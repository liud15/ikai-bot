import fetch from "node-fetch";

let handler = async (m, { text, usedPrefix, command }) => {
  if (!text) {
    return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *USO INCORRECTO* ⚠️\n\n ⌲ *Uso correcto:*\n   ▸ ${usedPrefix + command} <tema>\n\n ⌲ *Ejemplo:*\n   ▸ ${usedPrefix + command} Colombia\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
  }

  try {
    let res = await fetch(`https://es.wikipedia.org/api/rest_v1/page/summary/${encodeURIComponent(text)}`, {
      headers: {
        'User-Agent': 'WhatsAppBot/2.0 (https://github.com/)'
      }
    });

    if (!res.ok) {
      if (res.status === 404) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *NO ENCONTRADO* ⚠️\n\n ⌲ No hay información sobre *"${text}"* en Wikipedia.\n\n ⌲ *Sugerencias:*\n   ▸ Revisa la ortografía\n   ▸ Usa términos más específicos\n   ▸ Intenta con sinónimos\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
      }
      throw new Error(`HTTP ${res.status}: ${res.statusText}`);
    }

    let json = await res.json();

    if (json.type === 'disambiguation') {
      return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📋 *DESAMBIGUACIÓN* 📋\n\n ⌲ El término *"${text}"* tiene múltiples significados.\n   ▸ Por favor, sé más específico en tu búsqueda.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }

    if (!json.extract) {
      return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ *SIN CONTENIDO* ❌\n\n ⌲ No se encontró información suficiente sobre *"${text}"* en Wikipedia.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }

    let extract = json.extract;
    if (extract.length > 800) {
      extract = extract.substring(0, 797) + '...';
    }

    let responseMsg = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n`;
    responseMsg += ` 📖 *WIKIPEDIA* 📖\n\n`;
    responseMsg += ` ⌲ *${json.title}*\n`;
    responseMsg += `   ▸ ${extract}\n\n`;

    if (json.coordinates) {
      responseMsg += ` ⌲ *Coordenadas:*\n   ▸ ${json.coordinates.lat}°, ${json.coordinates.lon}°\n\n`;
    }

    responseMsg += ` ⌲ *Leer completo:*\n   ▸ ${json.content_urls?.desktop?.page || 'Enlace no disponible'}\n`;
    responseMsg += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

    if (json.thumbnail && json.thumbnail.source) {
      try {
        const headerImg = "https://spacny.wuaze.com//uploads/1001713781.jpg";
        
        await m.reply({
          image: { url: headerImg },
          caption: `📖 *Resultado de Wikipedia*`
        });
        
        await m.reply({
          image: { url: json.thumbnail.source },
          caption: responseMsg
        });
        
      } catch (imgError) {
        console.error('Error enviando imagen:', imgError);
        await m.reply(responseMsg);
      }
    } else {
      try {
        const headerImg = "https://spacny.wuaze.com//uploads/1001713781.jpg";
        await m.reply({
          image: { url: headerImg },
          caption: responseMsg
        });
      } catch (headerError) {
        await m.reply(responseMsg);
      }
    }

  } catch (error) {
    console.error('Error en plugin Wikipedia:', error);
    
    if (error.code === 'ENOTFOUND' || error.code === 'ETIMEDOUT') {
      await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🌐 *ERROR DE CONEXIÓN* 🌐\n\n ⌲ No se pudo conectar con Wikipedia.\n   ▸ Verifica tu conexión e inténtalo más tarde.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    } else if (error.message.includes('fetch')) {
      await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📡 *ERROR DE RED* 📡\n\n ⌲ Problema al consultar Wikipedia.\n   ▸ Inténtalo en unos momentos.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    } else {
      await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *ERROR DEL SERVICIO* ⚠️\n\n ⌲ Ocurrió un error inesperado al buscar en Wikipedia.\n   ▸ Inténtalo más tarde.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }
  }
};

handler.help = ["wikipedia <búsqueda>", "wiki <búsqueda>"];
handler.tags = ["buscador", "consultas"];
handler.command = /^(wikipedia|wiki)$/i;

handler.group = true

export default handler;
