import axios from 'axios'

/**
 * ═══════════════════════════════════════════════════════════════
 *  PELISPLUS BÚSQUEDA (IMDb Fallback API)
 * ═══════════════════════════════════════════════════════════════
 *  Dado que Pelisplus utiliza protección WAF (Cloudflare/Incapsula) 
 *  que bloquea bots como Axios (Error 404/403 de Incapsula), este 
 *  plugin utiliza la API de autocompletado de IMDb para obtener la 
 *  metadata real y construye el enlace exacto para el usuario.
 */

const BASE_URL = 'https://pelisplus.lat' // Puedes cambiarlo a pelisplushd.net, etc.

// ── Función para buscar metadatos usando IMDb (Sin necesidad de API Key) ──
async function searchMoviesInfo(query) {
    // Convertimos la primera letra para el endpoint de IMDb (ej: a/avengers.json)
    const q = query.toLowerCase().trim()
    const firstLetter = q.charAt(0)
    const url = `https://v3.sg.media-imdb.com/suggestion/${firstLetter}/${encodeURIComponent(q)}.json`
    
    try {
        const { data } = await axios.get(url, {
            headers: {
                'User-Agent': 'Mozilla/5.0'
            }
        })
        
        const results = []
        
        if (data && data.d) {
            data.d.forEach(item => {
                // Filtramos para que solo sean películas o series
                if (item.qid === 'movie' || item.qid === 'tvSeries') {
                    const title = item.l
                    const year = item.y || item.tl || 'N/A'
                    const image = item.i ? item.i.imageUrl : ''
                    const actors = item.s || 'N/A'
                    const type = item.qid === 'movie' ? 'Película' : 'Serie'
                    
                    // Construimos la URL de búsqueda en Pelisplus
                    const searchLink = `${BASE_URL}/search?keyword=${encodeURIComponent(title)}`
                    
                    results.push({
                        title,
                        year,
                        image,
                        actors,
                        type,
                        link: searchLink
                    })
                }
            })
        }
        
        return results
    } catch (error) {
        console.error('Error buscando en IMDb API:', error.message)
        throw new Error('No se pudo conectar con el servicio de búsqueda.')
    }
}

// ══════════════════════════════════════════════════════════════
//  HANDLER PRINCIPAL
// ══════════════════════════════════════════════════════════════

let handler = async (m, { conn, args, text, usedPrefix, command }) => {
    if (!text) {
        return conn.reply(m.chat, [
            '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
            ' ✦ ```USO INCORRECTO```',
            '',
            '> ⊹ Ingresa el nombre de una película o serie para buscar en Pelisplus.',
            '',
            `> ▸ *Ejemplo:* \`${usedPrefix + command} avengers\``,
            '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*'
        ].join('\n'), m)
    }

    try {
        await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } })
        
        const results = await searchMoviesInfo(text)

        if (!results || results.length === 0) {
            await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } })
            return conn.reply(m.chat, `❌ No se encontraron resultados para "${text}".`, m)
        }

        let txt = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n`
        txt += ` ✦ \`\`\`PELISPLUS SEARCH\`\`\`\n\n`
        txt += `> ⊹ *Búsqueda:* ${text}\n\n`
        
        results.slice(0, 7).forEach((res, i) => {
            txt += `> *${i + 1}.* ${res.title} (${res.year}) - ${res.type}\n`
            txt += `> 🎭 Reparto: ${res.actors.substring(0, 40)}...\n`
            txt += `> 🔗 Buscar: ${res.link}\n\n`
        })
        
        txt += `> ⊹ *Info:* Selecciona el enlace para ver en Pelisplus.\n`
        txt += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

        // Enviamos la imagen del primer resultado como miniatura
        if (results[0].image) {
            await conn.sendMessage(m.chat, { 
                image: { url: results[0].image }, 
                caption: txt 
            }, { quoted: m })
        } else {
            await conn.reply(m.chat, txt, m)
        }

        await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } })

    } catch (error) {
        await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } })
        conn.reply(m.chat, `❌ Ocurrió un error al buscar: ${error.message}`, m)
    }
}

handler.help = ['pelisplus <busqueda>']
handler.tags = ['descargas']
handler.command = /^(pelisplus|pplus)$/i
handler.group = true
handler.coin = 2

export default handler
