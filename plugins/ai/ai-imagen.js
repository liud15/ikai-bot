import axios from 'axios'

// ══════════════════════════════════════════════════════════
//  GENERACIÓN DE IMÁGENES — Nano Banana AI
//  Endpoint: https://api.evogb.org/ai/nanobanana
// ══════════════════════════════════════════════════════════

let handler = async (m, { conn, usedPrefix, command, text }) => {
    const _rwait = global.rwait || '🕒'
    const _done  = global.done  || '✅'
    const _error = global.error || '✖️'
    const _emoji = global.emoji || '❀'

    if (!text) {
        return conn.reply(m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\\n\\n ✦ \`\`\`GENERADOR DE IMÁGENES\`\`\`\\n\\n` +
            `> ⊹ Describe la imagen que quieres generar.\\n> \\n` +
            `> *Ejemplos:*\\n` +
            `> ▸ \`${usedPrefix}${command} un gato samurái en estilo anime\`\\n` +
            `> ▸ \`${usedPrefix}${command} paisaje de montañas al atardecer\`\\n` +
            `> ▸ \`${usedPrefix}${command} logo futurista\`\\n\\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
    }

    await m.react(_rwait)

    try {
        const { key } = await conn.sendMessage(m.chat, {
            text: `🎨 Generando imagen con IA, esto puede tardar unos segundos...`
        }, { quoted: m })

        const evoKey = (global.evogbKey || process.env.EVOGB_KEY || '').trim()
        if (!evoKey) {
            throw new Error('Falta configurar `global.evogbKey` en `settings.js` (o variable `EVOGB_KEY`).')
        }
        const apiUrl = `https://api.evogb.org/ai/nanobanana?prompt=${encodeURIComponent(text)}&key=${evoKey}`

        const response = await axios.get(apiUrl, {
            responseType: 'arraybuffer',
            timeout: 120000
        })

        const imgBuffer = Buffer.from(response.data)

        await conn.sendMessage(m.chat, {
            image: imgBuffer,
            caption: `🎨 *Imagen generada*\n\n_Prompt: ${text}_`
        }, { quoted: m })

        await conn.sendMessage(m.chat, { delete: key })
        await m.react(_done)

    } catch (e) {
        console.error('[ai-imagen] Error:', e.message)
        await m.react(_error)
        await conn.reply(m.chat, `✘ No se pudo generar la imagen.\n${e.message || 'Error desconocido'}`, m)
    }
}

handler.help = ['imagen']
handler.tags = ['ai']
handler.command = ['imagen', 'img', 'dibujar', 'imaginar']
handler.group = true

export default handler
