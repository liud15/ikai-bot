import axios from 'axios'

const query = ['anime edit', 'anime amv', 'anime moments', 'anime badass moments', 'anime funny moments', 'anime sad moments', 'anime fight scene', 'anime aesthetic', 'anime dance', 'anime memes', 'anime cosplay', 'anime recommendations', 'waifu edit', 'husbando edit', 'anime opening', 'anime ending', 'kawaii anime', 'isekai anime', 'romance anime edit', 'jujutsu kaisen edit', 'one piece edit', 'kimetsu no yaiba amv', 'solo leveling edit', 'bleach tybw edit', 'boku no hero academia edit', 'naruto edit', 'dragon ball edit', 'attack on titan edit', 'shingeki no kyojin amv', 'hunter x hunter edit', 'death note edit', 'tokyo ghoul edit', 'fullmetal alchemist edit', 'frieren edit', 'mushoku tensei edit', 'spy x family edit', 'chainsaw man edit', 'evangelion edit', 'cyberpunk edgerunners edit', 'oshi no ko edit', 'blue lock edit', 'haikyuu edit', 'vinland saga edit', 'gojo satoru edit', 'zoro edit', 'levi ackerman edit', 'makima edit', 'sukuna edit', 'kakashi edit', 'itachi edit']

let handler = async (m, {
    conn,
    args,
    text,
    usedPrefix,
    command
}) => {
 m.reply(wait)
tiktoks(`${query.getRandom()}`).then(a => {
let cap = a.title
conn.sendMessage(m.chat, {video: {url: a.no_watermark}, caption: cap}, {quoted: m})
}).catch(err => {
m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR DE BÚSQUEDA\`\`\`\n\n> ⊹ Ocurrió un error al buscar el video.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
})
}
handler.help = ['tiktokrandom']
handler.tags = ['descargas']
handler.command = ['ttrandom', 'tiktokrandom']
// handler.limit = false // removido por peticion
handler.group = true;
export default handler

async function tiktoks(query) {
  return new Promise(async (resolve, reject) => {
    try {
      const evoKey = (global.evogbKey || process.env.EVOGB_KEY || '').trim();
      if (!evoKey) throw new Error('EVOGB key no configurada');
      const response = await axios.get(`https://api.evogb.org/search/tiktok?query=${encodeURIComponent(query)}&key=${evoKey}`);
      
      const videos = response.data.data;
      if (!response.data.status || !videos || videos.length === 0) {
        reject("No se encontraron videos.");
      } else {
        const gywee = Math.floor(Math.random() * videos.length);
        const videorndm = videos[gywee]; 

        const result = {
          title: videorndm.title || 'TikTok Video',
          no_watermark: videorndm.dl
        };
        resolve(result);
      }
    } catch (error) {
      reject(error);
    }
  });
}

// handler.coin = 0 // removido por peticion
