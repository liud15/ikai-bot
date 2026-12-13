import axios from 'axios'

/**
 * ═══════════════════════════════════════════════════════════════
 *  BILIBILI SEARCH — Buscador de videos en Bilibili
 * ═══════════════════════════════════════════════════════════════
 *
 *  Usa la ruta /x/web-interface/search/all/v2 que NO tiene
 *  el bloqueo WAF 412 de datacenter. Devuelve hasta 5 videos
 *  con thumbnail, título, autor, vistas y enlace directo.
 *
 *  Ejemplo: .bilibilis edis anime
 * ═══════════════════════════════════════════════════════════════
 */

// ── Formatear duración (mm:ss o hh:mm:ss) ──
function formatDuration(dur) {
    if (!dur) return '??:??'
    if (typeof dur === 'string' && dur.includes(':')) return dur
    const total = parseInt(dur)
    const h = Math.floor(total / 3600)
    const m = Math.floor((total % 3600) / 60)
    const s = total % 60
    if (h > 0) return `${h}:${String(m).padStart(2,'0')}:${String(s).padStart(2,'0')}`
    return `${m}:${String(s).padStart(2,'0')}`
}

// ── Formatear número de vistas ──
function formatViews(n) {
    if (!n && n !== 0) return '0'
    if (n >= 10000) return (n / 10000).toFixed(1) + '万'
    if (n >= 1000) return (n / 1000).toFixed(1) + 'K'
    return String(n)
}

// ── Limpiar HTML de los títulos (Bilibili mete <em> tags) ──
function cleanTitle(title) {
    if (!title) return 'Sin título'
    return title.replace(/<[^>]+>/g, '').trim()
}

let handler = async (m, { conn, args, usedPrefix, command }) => {
    const text = args.join(' ').trim()
    if (!text) {
        return conn.reply(m.chat, [
            '* * *',
            '  ```USO INCORRECTO```  ',
            '',
            '  Escribe una palabra clave para buscar videos en Bilibili.',
            '',
            '  *Ejemplo:*',
            `    \`${usedPrefix + command} edis anime\``,
            `    \`${usedPrefix + command} genshin impact\``,
            '* * *'
        ].join('\n'), m)
    }

    try {
        await conn.sendMessage(m.chat, { react: { text: '🔍', key: m.key } })

        // ── Buscar en la API de Bilibili (ruta sin WAF 412) ──
        const res = await axios.get('https://api.bilibili.com/x/web-interface/search/all/v2', {
            params: { keyword: text, page: 1 },
            timeout: 20000,
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36',
                'Referer': 'https://www.bilibili.com'
            }
        })

        if (res.data.code !== 0) {
            throw new Error('La API de Bilibili respondió con error (code: ' + res.data.code + ')')
        }

        // ── Extraer la sección de videos del resultado ──
        const sections = res.data.data?.result || []
        const videoSection = sections.find(s => s.result_type === 'video')
        const videos = videoSection?.data || []

        if (videos.length === 0) {
            await conn.sendMessage(m.chat, { react: { text: '😕', key: m.key } })
            return conn.reply(m.chat, [
                '* * *',
                '  ```SIN RESULTADOS```  ',
                '',
                `  No se encontraron videos para: *${text}*`,
                '',
                '> Intenta con otra palabra clave (Bilibili es una plataforma china, buscar en chino o inglés da mejores resultados).',
                '* * *'
            ].join('\n'), m)
        }

        // ── Tomar máximo 5 videos ──
        const top5 = videos.slice(0, 5)

        // ── Construir mensaje con la lista de resultados ──
        let listText = [
            '* * *',
            '  ```BILIBILI SEARCH```  ',
            '',
            `  🔍 Resultados para: *${text}*`,
            ''
        ]

        top5.forEach((v, i) => {
            const title = cleanTitle(v.title)
            const author = v.author || 'Desconocido'
            const views = formatViews(v.play)
            const duration = v.duration || '??:??'
            const link = `https://www.bilibili.com/video/${v.bvid}`

            listText.push(`  *${i + 1}.* ${title}`)
            listText.push(`     👤 ${author} | ▶️ ${views} | ⏱️ ${duration}`)
            listText.push(`     🔗 ${link}`)
            listText.push('')
        })

        listText.push(`> Para descargar un video, usa: \`${usedPrefix}bilibili <enlace>\``)
        listText.push('* * *')

        // ── Enviar thumbnail del primer resultado ──
        const firstPic = top5[0].pic
        if (firstPic) {
            const picUrl = firstPic.startsWith('//') ? 'https:' + firstPic : firstPic
            try {
                await conn.sendMessage(m.chat, {
                    image: { url: picUrl },
                    caption: listText.join('\n')
                }, { quoted: m })
            } catch {
                // Si falla la imagen, enviar solo texto
                await conn.reply(m.chat, listText.join('\n'), m)
            }
        } else {
            await conn.reply(m.chat, listText.join('\n'), m)
        }

        await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } })

    } catch (error) {
        await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } })

        let errorMsg = error.message || 'Error desconocido'
        if (errorMsg.includes('412')) {
            errorMsg = 'Bilibili bloqueó la búsqueda (Error 412). Intente de nuevo en unos segundos.'
        } else if (errorMsg.includes('timeout') || errorMsg.includes('ETIMEDOUT')) {
            errorMsg = 'La búsqueda tardó demasiado. Bilibili podría estar lento, intente de nuevo.'
        }

        conn.reply(m.chat, [
            '* * *',
            '  ```ERROR DE BÚSQUEDA```  ',
            '',
            '  ' + errorMsg,
            '* * *'
        ].join('\n'), m)
    }
}

handler.help = ['bilibilis <texto>']
handler.tags = ['herramientas']
handler.command = /^(bilibilis|bsearch|bilisearch)$/i
handler.group = true
handler.coin = 1

export default handler
