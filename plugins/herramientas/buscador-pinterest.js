import axios from 'axios';

const getOrbitxKey = () => (global.orbitxKey || process.env.ORBITX_API_KEY || "").trim();

let handler = async (m, { conn, text, usedPrefix, command }) => {
  if (!text) return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`USO INCORRECTO\`\`\`\n\n> ⊹ Por favor, ingresa lo que deseas buscar en Pinterest.\n\n> ⊹ *Ejemplo:*\n> ▸ \`${usedPrefix + command} Anime scenery\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
  let query = text.trim();
  await m.react("⏳");
  conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`BUSCANDO EN PINTEREST\`\`\`\n\n> ⊹ Descargando imágenes...\n\n> ˖⁺ _Espere un momento por favor._ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
  
  try {
    let images = [];

    // ── API 1: OrbitX Space (Principal, si hay API key configurada) ──
    const orbitxKey = getOrbitxKey();
    if (orbitxKey) try {
      console.log(`[Pinterest] Consultando API 1 (OrbitX Space) para: "${query}"...`);
      const { data } = await axios.post(
        "https://api.orbitxspace.com/pinterestimg",
        { q: query },
        { 
          headers: { 
            apikey: orbitxKey,
            "Content-Type": "application/json"
          },
          timeout: 15000
        }
      );
      
      console.log('[Pinterest OrbitX RAW]:', JSON.stringify(data).slice(0, 400));
      if (!data.status) throw new Error(data.message || 'Status false devuelto por OrbitX');

      // Buscar la lista en todas las posibles estructuras devueltas por la API
      let rawList = [];
      if (Array.isArray(data.result?.results)) {
        rawList = data.result.results;
      } else if (Array.isArray(data.result)) {
        rawList = data.result;
      } else if (Array.isArray(data.results)) {
        rawList = data.results;
      } else if (Array.isArray(data.data)) {
        rawList = data.data;
      } else if (data.result && typeof data.result === 'object') {
        rawList = Object.values(data.result).find(Array.isArray) || Object.values(data.result);
      }

      console.log(`[Pinterest OrbitX] Elementos en rawList: ${rawList.length}`);

      images = rawList.slice(0, 15).map(item => {
        if (typeof item === 'string' && /^https?:\/\//i.test(item)) return item;
        if (item && typeof item === 'object') {
          // 1. Nombres comunes de propiedad
          const direct = item.url || item.image || item.images || item.image_url || item.images_url || item.img || item.src || item.direct || item.hd || item.mini || item.link || item.media || item.download;
          if (direct && typeof direct === 'string' && /^https?:\/\//i.test(direct)) return direct;
          // 2. Buscar cualquier propiedad que contenga una URL HTTP válida
          const anyUrl = Object.values(item).find(v => typeof v === 'string' && /^https?:\/\//i.test(v));
          if (anyUrl) return anyUrl;
        }
        return '';
      }).filter(Boolean);

      console.log(`[Pinterest OrbitX] ${images.length} imágenes obtenidas.`);
    } catch (e) {
      console.error("Error en API OrbitX Space de Pinterest:", e.message);
    }

    // ── API 2: Siputzx (Respaldo 1) ──
    if (images.length === 0) {
      try {
        console.log(`[Pinterest] Consultando API 2 (Siputzx)...`);
        const res = await axios.get(`https://api.siputzx.my.id/api/s/pinterest?query=${encodeURIComponent(query)}`, { timeout: 12000 });
        const resData = res.data;
        const list = resData?.data || resData?.result || [];
        if (Array.isArray(list) && list.length > 0) {
          images = list.slice(0, 15).map(item => {
            if (typeof item === 'string') return item;
            return item.images_url || item.image || item.url || '';
          }).filter(Boolean);
          console.log(`[Pinterest Siputzx] ${images.length} imágenes obtenidas.`);
        }
      } catch (e) {
        console.error("Error en API Siputzx:", e.message);
      }
    }

    // ── API 3: Widipe (Respaldo 2) ──
    if (images.length === 0) {
      try {
        console.log(`[Pinterest] Consultando API 3 (Widipe)...`);
        const res = await axios.get(`https://widipe.com/pinterest?query=${encodeURIComponent(query)}`, { timeout: 12000 });
        const resData = res.data;
        const list = resData?.result || resData?.data || [];
        if (Array.isArray(list) && list.length > 0) {
          images = list.slice(0, 15).map(item => typeof item === 'string' ? item : (item.image || item.url || '')).filter(Boolean);
          console.log(`[Pinterest Widipe] ${images.length} imágenes obtenidas.`);
        }
      } catch (e) {
        console.error("Error en API Widipe:", e.message);
      }
    }

    if (images.length === 0) {
      await m.react("😕");
      return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n> ⊹ No se encontraron resultados para tu búsqueda.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    }

    // 1. Crear el "Mensaje Padre" (El Álbum)
    const albumMessage = await conn.sendMessage(m.chat, {
      album: {
        expectedImageCount: images.length,
        expectedVideoCount: 0
      }
    }, { quoted: m });

    // 2. Enviar los medios individuales asociados al álbum
    for (let i = 0; i < images.length; i++) {
      await conn.sendMessage(m.chat, {
        image: { url: images[i] },
        caption: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`PINTEREST SEARCH\`\`\`\n\n> ⊹ *Imagen:* ${i + 1}/${images.length}\n> ⊹ *Búsqueda:* ${text}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        albumParentKey: albumMessage.key
      });
    }

    await m.react("✅");
  } catch (error) {
    console.error(error);
    await m.react("❌");
    return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR DE BÚSQUEDA\`\`\`\n\n> ⊹ Ocurrió un error al buscar las imágenes.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
  }
};

handler.help = ["pinterest"];
handler.tags = ["descargas", "herramientas"];
handler.command = ['pinterest', 'pin', 'pinterestsearch', 'pinsearch'];

if (typeof module !== 'undefined') module.exports = handler;
handler.group = true

export default handler;

handler.coin = 2;
