import fs from 'fs'
import path from 'path'
import os from 'os'
import { execFile } from 'child_process'
import { Shazam } from 'node-shazam'

// ╔══════════════════════════════════════════════╗
// ║         WHAT MUSIC — DIRECT SHAZAM API       ║
// ╚══════════════════════════════════════════════╝

// ── Helper: convertir cualquier audio/video a WAV s16le compatible con Shazam ─

function getFFmpegPath() {
    if (process.env.FFMPEG_PATH) return process.env.FFMPEG_PATH
    try {
        const { createRequire } = require('node:module')
        const req = createRequire(import.meta.url)
        const fp = req('ffmpeg-static')
        if (fp && fs.existsSync(fp)) return fp
    } catch {}
    return 'ffmpeg'
}

function toWav(input, output) {
    return new Promise((resolve, reject) => {
        const ffmpeg = getFFmpegPath()
        execFile(ffmpeg, [
            '-y', '-i', input,
            '-ar', '16000',
            '-ac', '1',
            '-f', 'wav',
            '-acodec', 'pcm_s16le',
            '-t', '15',
            output
        ], { timeout: 30_000 }, (err) => {
            if (err) return reject(new Error(`ffmpeg falló: ${err.message}`))
            resolve(output)
        })
    })
}

// ── Handler principal ────────────────────────────────────────────────────────
let handler = async (m, { conn, usedPrefix, command }) => {
    let q = m.quoted ? m.quoted : m
    let mime = (q.msg || q).mimetype || ''

    // Acepta audio y video (video puede tener audio embebido)
    if (!/audio|video/.test(mime)) {
        return m.reply(
            ` ✦ \`\`\`WHAT MUSIC / SHAZAM\`\`\`\n\n` +
            `┃ Responde a un *audio o video* con:\n` +
            `┃ *${usedPrefix + command}*\n\n` +
            `_El bot detectará la canción automáticamente._`
        )
    }

    await conn.sendMessage(m.chat, { react: { text: '🎵', key: m.key } })

    const uid = Date.now() + '_' + Math.random().toString(36).slice(2, 8)
    let tempFile = path.join(os.tmpdir(), `shazam_${uid}.tmp`)
    let wavFile = path.join(os.tmpdir(), `shazam_${uid}.wav`)

    try {
        // 1️⃣ Descargar el media
        let media = await q.download()
        fs.writeFileSync(tempFile, media)

        // 2️⃣ Convertir a WAV s16le para evitar errores de isomp4/opus/ogg
        await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } })
        await toWav(tempFile, wavFile)
        
        // 3️⃣ Detectar con la API Shazam usando el WAV convertido
        const shazam = new Shazam()
        let data = await shazam.recognise(wavFile, 'es-ES')
        
        // Limpiar archivos temporales
        try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile) } catch {}
        try { if (fs.existsSync(wavFile)) fs.unlinkSync(wavFile) } catch {}

        if (!data || !data.track) {
            await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } })
            return m.reply(
                `🍂 *No se detectó ninguna canción.*\n\n` +
                `_Asegúrate de que el audio tenga música reconocible y no sea muy corto._`
            )
        }

        const track = data.track
        
        // Extraer metadata
        const title = track.title || '—'
        const artist = track.subtitle || '—'
        
        let album = '', year = '', label = ''
        if (track.sections) {
            const songSection = track.sections.find(s => s.type === 'SONG')
            if (songSection && songSection.metadata) {
                const metaAlbum = songSection.metadata.find(m => m.title === 'Album')
                if (metaAlbum) album = metaAlbum.text
                
                const metaYear = songSection.metadata.find(m => m.title === 'Released')
                if (metaYear) year = metaYear.text
                
                const metaLabel = songSection.metadata.find(m => m.title === 'Label')
                if (metaLabel) label = metaLabel.text
            }
        }
        
        const genre = track.genres?.primary || ''
        const isrc = track.isrc || ''

        // ── Construir mensaje ───────────────────────────────────────
        let txt = ` ✦ \`\`\`WHAT MUSIC FOUND\`\`\`\n\n`

        txt += `┃ ♪ Artista:  *${artist}*\n`
        txt += `> ⊹ Título:   *${title}*\n`

        if (album)  txt += `┃ ◉ Álbum:    *${album}*\n`
        if (year)   txt += `┃ ▷ Año:      *${year}*\n`
        if (genre)  txt += `┃ ♫ Género:   *${genre}*\n`
        if (label)  txt += `┃ ⦿ Sello:    *${label}*\n`
        if (isrc)   txt += `┃ ⧡ ISRC:     *${isrc}*\n\n`

        // 4️⃣ Enviar imagen + texto juntos (un solo mensaje)
        const coverUrl = track.images?.coverarthq || track.images?.coverart || track.images?.background
        if (coverUrl) {
            try {
                await conn.sendMessage(m.chat, {
                    image: { url: coverUrl },
                    caption: txt
                }, { quoted: m })
            } catch (imgErr) {
                console.error('[whatmusic] Error al enviar imagen:', imgErr?.message)
                // Fallback: solo texto si la imagen falla
                await conn.sendMessage(m.chat, { text: txt }, { quoted: m })
            }
        } else {
            // Sin portada: enviar solo texto
            await conn.sendMessage(m.chat, { text: txt }, { quoted: m })
        }

        // 5️⃣ Enviar preview de audio si existe
        let preview_audio = ''
        if (track.hub && track.hub.actions) {
            const uriAction = track.hub.actions.find(a => a.type === 'uri' && a.uri && a.uri.includes('audio'))
            if (uriAction) preview_audio = uriAction.uri
        }

        if (preview_audio) {
            try {
                await conn.sendMessage(m.chat, {
                    audio: { url: preview_audio },
                    mimetype: 'audio/mp4',
                    ptt: false
                }, { quoted: m })
            } catch (audErr) {
                console.error('[whatmusic] Error al enviar preview:', audErr?.message)
                // preview opcional, no bloquea
            }
        }

        await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } })

    } catch (e) {
        try { if (fs.existsSync(tempFile)) fs.unlinkSync(tempFile) } catch {}
        try { if (fs.existsSync(wavFile)) fs.unlinkSync(wavFile) } catch {}
        console.error('[whatmusic] Error:', e)
        await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } })
        m.reply(`❌ *Error al detectar la canción:*\n_${e?.message || 'Error desconocido'}_`)
    }
}

handler.help = ['whatmusic <audio/video>']
handler.tags = ['herramientas']
handler.command = ['whatmusic', 'shazam', 'wmusic', 'reconocer']
handler.limit = true

handler.group = true

export default handler
