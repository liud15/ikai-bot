import { vidssaveScraper } from '../../lib/vidssave.js'

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`USO INCORRECTO\`\`\`\n\n> ⊹ Ingrese el enlace de YouTube, TikTok, Instagram, Facebook, etc.\n\n> ⊹ *Ejemplo:*\n> ▸ \`${usedPrefix + command} https://www.youtube.com/watch?v=kY3n5O_D4F4\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    try {
        await m.react('⏳')

        const result = await vidssaveScraper.scrape(text)

        if (!result || !result.status) {
            throw new Error('No se pudo procesar el enlace.\n> ˖⁺ _Puede que sea privado o no compatible._ ⁺˖')
        }

        const { title, thumbnail, duration, medias } = result
        
        if (medias.video.available) {
            const caption =
              `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`UNIVERSAL DOWNLOADER\`\`\`\n\n` +
              `> ⊹ *Título:* <${title || 'Sin título'}>\n` +
              `> ⊹ *Duración:* ${duration || 'N/A'}s\n` +
              `> ⊹ *Calidad:* ${medias.video.quality || 'N/A'}\n` +
              `> ⊹ *Servidor:* Vidssave (es.vidssave.com)\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

            await conn.sendMessage(m.chat, {
                video: { url: medias.video.url },
                caption,
                mimetype: 'video/mp4'
            }, { quoted: m })
            await m.react('✅')

        } else if (medias.audio.available) {
            await conn.sendMessage(m.chat, { 
                audio: { url: medias.audio.url }, 
                mimetype: 'audio/mpeg',
                ptt: false,
                contextInfo: {
                    externalAdReply: {
                        title: title,
                        body: 'Universal Downloader (Vidssave)',
                        thumbnailUrl: thumbnail,
                        sourceUrl: text,
                        mediaType: 1,
                        renderLargerThumbnail: true
                    }
                }
            }, { quoted: m })
            await m.react('✅')

        } else {
            throw new Error('No se encontraron flujos de media (video/audio) en este enlace.')
        }

    } catch (e) {
        console.error('[descargas-aio]', e)
        await m.react('❌')
        m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR DE DESCARGA\`\`\`\n\n> ⊹ Ocurrió un problema.\n\n> ˖⁺ _\`${e.message}\`_ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }
}

handler.help = ['dl <link>', 'aio <link>']
handler.tags = ['downloader']
handler.command = ['dl', 'aio', 'download']

handler.group = true

export default handler
