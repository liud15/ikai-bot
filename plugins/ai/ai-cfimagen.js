import axios from 'axios'
import sharp from 'sharp'

// ══════════════════════════════════════════════════════════
//  CLOUDFLARE WORKERS AI — Generación y Edición de Imágenes
//  - Texto -> Imagen:  @cf/black-forest-labs/flux-1-schnell
//  - Imagen -> Imagen: @cf/black-forest-labs/flux-2-klein-4b
// ══════════════════════════════════════════════════════════

const CF_TEXT2IMG_MODEL = '@cf/black-forest-labs/flux-1-schnell'
const CF_IMG2IMG_MODEL = '@cf/black-forest-labs/flux-2-klein-4b'

/**
 * Genera una imagen a partir de texto usando FLUX.1 schnell.
 */
async function generateImageCF(accountId, apiToken, prompt) {
    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CF_TEXT2IMG_MODEL}`
    const { data } = await axios.post(
        url,
        { prompt, steps: 4 },
        {
            headers: {
                Authorization: `Bearer ${apiToken}`,
                'Content-Type': 'application/json'
            },
            timeout: 120000
        }
    )

    if (data?.success === false || !data?.result?.image) {
        const errMsg = data?.errors?.[0]?.message || 'Respuesta inválida de Cloudflare AI'
        throw new Error(errMsg)
    }

    return Buffer.from(data.result.image, 'base64')
}

/**
 * Edita una imagen usando FLUX.2 klein 4B (multipart/form-data + input_image_0 <= 512x512).
 */
async function editImageCF(accountId, apiToken, prompt, rawImageBuffer) {
    let inputBuffer = rawImageBuffer
    let outWidth = 768
    let outHeight = 768

    try {
        const meta = await sharp(rawImageBuffer).metadata()
        if (meta.width && meta.height) {
            const scale = Math.min(1024 / meta.width, 1024 / meta.height)
            outWidth = Math.max(256, Math.round((meta.width * scale) / 8) * 8)
            outHeight = Math.max(256, Math.round((meta.height * scale) / 8) * 8)
        }
        // Cloudflare requiere imágenes de referencia <= 512x512
        inputBuffer = await sharp(rawImageBuffer)
            .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
            .png()
            .toBuffer()
    } catch {
        // Si sharp falla con algún formato atípico, se intenta enviar el buffer original
    }

    const form = new FormData()
    form.append('prompt', prompt)
    form.append('width', String(outWidth))
    form.append('height', String(outHeight))
    form.append('input_image_0', new Blob([inputBuffer], { type: 'image/png' }), 'input.png')

    const url = `https://api.cloudflare.com/client/v4/accounts/${accountId}/ai/run/${CF_IMG2IMG_MODEL}`
    const res = await fetch(url, {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiToken}` },
        body: form,
        signal: AbortSignal.timeout(120000)
    })

    const rawText = await res.text()
    let data
    try {
        data = JSON.parse(rawText)
    } catch {
        throw new Error(`HTTP ${res.status}: ${rawText.slice(0, 200)}`)
    }

    if (!res.ok || data?.success === false || !data?.result?.image) {
        const errMsg = data?.errors?.[0]?.message || `HTTP ${res.status}`
        throw new Error(errMsg)
    }

    return Buffer.from(data.result.image, 'base64')
}

let handler = async (m, { conn, usedPrefix, command, text }) => {
    const _rwait = global.rwait || '🕒'
    const _done  = global.done  || '✅'
    const _error = global.error || '✖️'

    const accountId = (global.cfAccountId || process.env.CF_ACCOUNT_ID || '').trim()
    const apiToken  = (global.cfApiToken  || process.env.CF_API_TOKEN  || '').trim()

    if (!accountId || !apiToken) {
        return conn.reply(
            m.chat,
            `⚠️ Falta configurar *Cloudflare Workers AI* en \`settings.js\` (o en variables de entorno \`CF_ACCOUNT_ID\` y \`CF_API_TOKEN\`).`,
            m
        )
    }

    const q = m.quoted ? m.quoted : m
    const mime = (q.msg || q).mimetype || q.mediaType || ''
    const hasImage = /image\/(jpe?g|png|webp)/.test(mime)

    if (!text) {
        return conn.reply(
            m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`CLOUDFLARE WORKERS AI\`\`\`\n\n` +
            `> ⊹ *Crear imagen:* \`${usedPrefix}${command} un gato samurái estilo anime\`\n` +
            `> ⊹ *Editar imagen:* Responde a una foto con \`${usedPrefix}${command} estilo cyberpunk\`\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m
        )
    }

    await m.react(_rwait)

    try {
        const statusText = hasImage
            ? '🖌️ Editando imagen con Cloudflare AI (FLUX.2), espera un momento...'
            : '🎨 Generando imagen con Cloudflare AI (FLUX), espera un momento...'

        const { key } = await conn.sendMessage(m.chat, { text: statusText }, { quoted: m })

        const outBuffer = hasImage
            ? await editImageCF(accountId, apiToken, text, await q.download())
            : await generateImageCF(accountId, apiToken, text)

        await conn.sendMessage(
            m.chat,
            {
                image: outBuffer,
                caption: hasImage
                    ? `🖌️ *Imagen editada (FLUX.2)*\n\n_Prompt: ${text}_`
                    : `🎨 *Imagen generada (FLUX)*\n\n_Prompt: ${text}_`
            },
            { quoted: m }
        )

        await conn.sendMessage(m.chat, { delete: key })
        await m.react(_done)
    } catch (e) {
        const apiErr = e?.response?.data
            ? Buffer.isBuffer(e.response.data)
                ? e.response.data.toString('utf8')
                : JSON.stringify(e.response.data)
            : e.message
        console.error('[ai-cfimagen] Error:', apiErr)
        await m.react(_error)
        await conn.reply(m.chat, `✘ No se pudo procesar la imagen.\n${e.message || 'Error desconocido'}`, m)
    }
}

handler.help = ['cfimg', 'editarimg']
handler.tags = ['ai']
handler.command = ['cfimg', 'cfimagen', 'editarimg', 'imgedit']
handler.group = true

export default handler
