import { lookup } from 'mime-types'
import { LIMITS, streamToDisk, cleanupFileSync, resolveMediaKey, getFileSize, fmtSize } from '../../lib/download-utils.js'

const MAX_SIZE_MB = 2048
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36'

/**
 * Scrapea directamente la página de MediaFire para obtener
 * el link de descarga, nombre, tamaño y cookies de sesión.
 */
async function scrapeMediafire(mfUrl) {
  const res = await fetch(mfUrl, {
    headers: {
      'User-Agent': UA,
      'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
      'Accept-Language': 'es-ES,es;q=0.9,en;q=0.8',
    },
    follow: 10
  })

  const html = await res.text()

  // Capturar cookies de sesión
  const rawCookies = res.headers.raw()['set-cookie'] || []
  const cookies    = rawCookies.map(c => c.split(';')[0]).join('; ')

  // Extraer link de descarga directo del botón de MediaFire
  const dlMatch = html.match(/id="downloadButton"[^>]*href="([^"]+)"/)
               || html.match(/href="(https:\/\/download\d*\.mediafire\.com\/[^"]+)"/)
  if (!dlMatch) throw new Error('No se encontró el botón de descarga en la página de MediaFire.\nEl archivo puede ser privado o el link inválido.')

  // Extraer nombre del archivo
  const nameMatch = html.match(/<div[^>]+class="[^"]*filename[^"]*"[^>]*>([^<]+)</)
                 || html.match(/<title>Download\s+([^|<]+)/)
  const rawName  = nameMatch?.[1]?.trim() || decodeURIComponent(mfUrl.split('/').at(-2) || 'archivo')
  const filename = rawName.replace(/\s+/g, ' ').trim()

  // Extraer tamaño de manera más precisa para evitar falsos positivos (ej. 9MB de anuncios)
  let sizeMatch;
  const dlBtn = html.match(/id="downloadButton"[^>]*>([\s\S]*?)<\/a>/i);
  if (dlBtn) sizeMatch = dlBtn[1].match(/(\d+[\.,]?\d*)\s*(GB|MB|KB)/i);
  
  if (!sizeMatch) {
    const details = html.match(/<ul[^>]*class="[^"]*details[^"]*"[^>]*>([\s\S]*?)<\/ul>/i);
    if (details) sizeMatch = details[1].match(/(\d+[\.,]?\d*)\s*(GB|MB|KB)/i);
  }
  
  if (!sizeMatch) sizeMatch = html.match(/(\d+[\.,]?\d*)\s*(GB|MB|KB)/i);

  const filesize  = sizeMatch ? `${sizeMatch[1]}${sizeMatch[2].toUpperCase()}` : 'desconocido'

  // Calcular tamaño en MB para validación
  const sizeNum = parseFloat((sizeMatch?.[1] || '0').replace(',', '.'))
  const sizeMB  = sizeMatch?.[2]?.toUpperCase() === 'GB' ? sizeNum * 1024
                : sizeMatch?.[2]?.toUpperCase() === 'KB' ? sizeNum / 1024
                : sizeNum

  return { dl: dlMatch[1], filename, filesize, sizeMB, cookies }
}

let handler = async (m, { conn, text, usedPrefix }) => {
  if (!text) return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`USO INCORRECTO\`\`\`\n\n> ⊹ Por favor, ingresa un link de MediaFire.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
  if (!/^https?:\/\/(www\.)?mediafire\.com\//i.test(text))
    return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ENLACE INVÁLIDO\`\`\`\n\n> ⊹ Debe ser un link de MediaFire.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)

  try {
    await m.react('🕒')

    // 1) Scrapear la página de MediaFire directamente
    const { dl, filename, filesize, sizeMB, cookies } = await scrapeMediafire(text)
    const mimetype = lookup(filename) || 'application/octet-stream'
    const caption  = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
      `\n ✦ \`\`\`MEDIAFIRE\`\`\`\n\n` +
      `> ⊹ *Nombre:* ${filename}\n` +
      `> ⊹ *Peso:* ${filesize}\n\n` +
      `> ⊹ *Enlace:*\n> ▸ ${text}\n` +
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    // 2) Validar tamaño antes de descargar
    if (sizeMB > MAX_SIZE_MB) {
      await m.react('❌')
      return conn.reply(
        m.chat,
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ARCHIVO MUY GRANDE\`\`\`\n\n> ⊹ El archivo pesa *${filesize}* y supera el límite de ${MAX_SIZE_MB}MB.\n\n> ˖⁺ _Descarga manual:_ ⁺˖\n> ˖⁺ _${dl}_ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
        m
      )
    }

    // 3) Descargar el archivo desde el CDN con las cookies de sesión obtenidas
    let tmpPath;
    try {
      tmpPath = await streamToDisk(dl, {
        headers: {
          'User-Agent': UA,
          'Referer': 'https://www.mediafire.com/',
          'Cookie': cookies
        },
        maxBytes: MAX_SIZE_MB * 1024 * 1024,
        ext: '.' + (filename.split('.').pop() || 'bin')
      })

      const fileSize = await getFileSize(tmpPath)
      const mediaKey = resolveMediaKey(mimetype, fileSize)

      await conn.sendMessage(m.chat, { [mediaKey]: { url: tmpPath }, mimetype, fileName: filename, caption }, { quoted: m })
      await m.react('✔️')
    } finally {
      if (tmpPath) cleanupFileSync(tmpPath)
    }

  } catch (e) {
    await m.react('✖️')
    return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR GENERAL\`\`\`\n\n> ⊹ Ocurrió un error:\n> ▸ \`${e.message}\`\n\n> ˖⁺ _Usa *${usedPrefix}report* para informarlo_ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
  }
}

handler.command = ['mf', 'mediafire']
handler.help    = ['mediafire <url>']
handler.tags    = ['descargas']
handler.group   = true

export default handler

// handler.coin = 0 // removido por peticion
