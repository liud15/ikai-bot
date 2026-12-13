import { generateWAMessageFromContent, prepareWAMessageMedia, proto } from 'baileys'
import fs from 'fs'
import fetch from 'node-fetch'
import axios from 'axios'
import moment from 'moment-timezone'

// ── Caché de imagen aleatoria ────────────────────────────────────────────────
// Se carga UNA VEZ al inicio y se refresca cada 10 minutos.
// Antes se descargaba en CADA mensaje → cientos de requests HTTP/min → crashes.
async function refreshIconsCache() {
  try {
    const db = './src/database/db.json'
    const db_ = JSON.parse(fs.readFileSync(db))
    const links = db_.links?.imagen || []
    if (!links.length) return
    const randomlink = links[Math.floor(Math.random() * links.length)]
    const response = await fetch(randomlink)
    if (!response.ok) throw new Error(`HTTP ${response.status}`)
    const rimg = Buffer.from(await response.arrayBuffer())
    global.icons = rimg
  } catch (e) {
    // Si falla, global.icons queda con el valor anterior (no afecta al bot)
    console.log('[icons] Error refrescando imagen:', e.message)
  }
}

// Carga inicial + refresco cada 10 minutos
refreshIconsCache()
setInterval(refreshIconsCache, 10 * 60 * 1000)
// ─────────────────────────────────────────────────────────────────────────────

var handler = m => m
handler.all = async function (m) {

  // ── Emojis predeterminados (al tope, ANTES de cualquier await que pueda fallar) ──
  global.emoji = '❀'
  global.emoji2 = '✧'
  global.emoji3 = '✦'
  global.emoji4 = '❍'
  global.emoji5 = '✰'
  global.emojis = [global.emoji, global.emoji2, global.emoji3, global.emoji4].getRandom()

  // ── Reacciones de comandos ──
  global.rwait = '🕒'
  global.done = '✅'
  global.error = '✖️'
  global.msm = '⚠︎'

  // ── Mensaje en espera ──
  const waitMsg = '𓆩♡𓆪 *PROCESANDO* 𓆩♡𓆪\n─── ⋆⋅♡⋅⋆ ───\n╰┈➤ Aguarda un momento...';
  global.wait = waitMsg;
  global.waitt = waitMsg;
  global.waittt = waitMsg;
  global.waitttt = waitMsg;

  global.getBuffer = async function getBuffer(url, options) {
    try {
      options ? options : {}
      var res = await axios({
        method: "get",
        url,
        headers: {
          'DNT': 1,
          'User-Agent': 'GoogleBot',
          'Upgrade-Insecure-Request': 1
        },
        ...options,
        responseType: 'arraybuffer'
      })
      return res.data
    } catch (e) {
      console.log(`Error : ${e}`)
    }
  }

  //creador y otros
  const firstOwnerNum = (global.owner?.find?.(o => o?.[0] && !o[0].includes('@') && /^\d{7,}$/.test(o[0])))?.[0] || ''
  global.creador = firstOwnerNum ? `Wa.me/${firstOwnerNum}` : 'https://github.com/liud15/ikai-bot'
  const botJidRaw = conn?.user?.jid || conn?.user?.id || global.conn?.user?.jid || global.conn?.user?.id || ''
  global.ofcbot = botJidRaw ? botJidRaw.split('@')[0].split(':')[0].replace(/\D/g, '') : ''
  global.namechannel = ` ${global.botname || 'IKAIBOT-MD By Liu'} :D `
  global.namechannel2 = `◈ Novedades sobre ${global.botname || 'Ikai By Liu'} ◈`
  global.namegrupo = `𓆩♡𓆪 ${global.botname || 'IKAIBOT-MD By Liu'} 𓆩♡𓆪`
  global.namecomu = ' 𝙳𝚝𝚘𝚍𝟷𝙿𝚘𝚌𝚘 • ᥴ᥆mᥙᥒі𝗍ᥡ '
  global.listo = '𓆩♡𓆪 *Completado* 𓆩♡𓆪'
  // Evitar await a la red de WhatsApp en cada mensaje (causaba 2-5 segundos de lag en cada respuesta)
  global.fotoperfil = 'https://files.catbox.moe/xr2m6u.jpg'

  //Ids channel
  global.canalIdM = ["120363417289452573@newsletter", "120363368618055639@newsletter"]
  global.canalNombreM = [`${global.botname || 'IKAIBOT-MD By Liu'}🙃`, " Novedades Sobre Mis Bots🔥"]
  global.channelRD = getRandomChannel()

  //Enlaces
  var canal = 'https://whatsapp.com/channel/0029Vafoq2TFsn0kTerYCJ17'
  let canal2 = 'https://whatsapp.com/channel/0029Vafoq2TFsn0kTerYCJ17'
  var git = 'https://github.com/liud15'
  var github = 'https://github.com/liud15/ikai-bot'

  global.redes = [canal, canal2, git, github].getRandom()

  // global.icons ya viene del caché (se refresca cada 10 min fuera del handler)

  //tags
  global.nombre = m.pushName || 'Anónimo'
  global.taguser = '@' + m.sender.split("@s.whatsapp.net")
  var more = String.fromCharCode(8206)
  global.readMore = more.repeat(850)

  global.fecha = moment.tz('America/Tegucigalpa').format('DD/MM/YYYY')
  global.tiempo = moment.tz('America/Tegucigalpa').format('HH:mm:ss')

  global.packsticker = `𓆩♡𓆪 Ikai Bot By Liu 𓆩♡𓆪\n▸ Fecha: ${fecha}\n▸ Hora: ${tiempo}`;
  global.packsticker2 = `\n▸ Bot: @${botname}\n▸ Usuario: @${nombre}\n\n${dev}`


  //Fakes
  global.fkontak = { key: { participant: `0@s.whatsapp.net`, ...(m.chat ? { remoteJid: `6285600793871-1614953337@g.us` } : {}) }, message: { 'contactMessage': { 'displayName': `${nombre}`, 'vcard': `BEGIN:VCARD\nVERSION:3.0\nN:XL;${nombre},;;;\nFN:${nombre},\nitem1.TEL;waid=${m.sender.split('@')[0]}:${m.sender.split('@')[0]}\nitem1.X-ABLabel:Ponsel\nEND:VCARD`, 'jpegThumbnail': null, thumbnail: null, sendEphemeral: true } } }

  global.fake = {
    contextInfo: {
      isForwarded: true, forwardedNewsletterMessageInfo: { newsletterJid: channelRD.id, newsletterName: channelRD.name, serverMessageId: -1 }
    }
  }, { quoted: m }

  global.icono = [
    'https://tinyurl.com/285a5ejf',
  ].getRandom()

  global.rcanal = { contextInfo: { isForwarded: true, forwardedNewsletterMessageInfo: { newsletterJid: channelRD.id, serverMessageId: 100, newsletterName: channelRD.name, }, externalAdReply: { showAdAttribution: true, title: packname, body: dev, mediaUrl: null, description: null, previewType: "PHOTO", thumbnailUrl: icono, sourceUrl: redes, mediaType: 1, renderLargerThumbnail: false }, }, }
}

export default handler

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)]
}

function getRandomChannel() {
  let randomIndex = Math.floor(Math.random() * (global.canalIdM?.length || 1))
  let id = global.canalIdM?.[randomIndex] || "120363417289452573@newsletter"
  let name = global.canalNombreM?.[randomIndex] || `${global.botname || 'IKAIBOT-MD By Liu'}🙃`
  return { id, name }
}
