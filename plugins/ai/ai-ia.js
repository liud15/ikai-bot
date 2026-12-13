import axios from 'axios'
import sharp from 'sharp'

const NVIDIA_INVOKE_URL = 'https://integrate.api.nvidia.com/v1/chat/completions'
const NVIDIA_MODEL = 'nvidia/nemotron-3.5-bolt-e4b'
const DEFAULT_NVIDIA_API_KEY = ''

const REQUEST_TIMEOUT_MS = 60000
const MAX_TOKENS = 2048
const USE_STREAM = true
const MAX_HISTORY_MESSAGES = 14
const MAX_TRACKED_CHATS = 300
const SESSION_TTL_MS = 2 * 60 * 60 * 1000
const MAX_IMAGE_BYTES = 3 * 1024 * 1024
const SUPPORTED_IMAGE_MIMES = new Set(['image/png', 'image/jpeg', 'image/webp'])
const RESET_COMMANDS = new Set(['reset', 'limpiar', 'clear', 'borrar', 'reiniciar'])
const WHATSAPP_CHUNK_LIMIT = 3900

if (!globalThis.__ikaiNvidiaSessions) {
    globalThis.__ikaiNvidiaSessions = new Map()
}

function getNvidiaApiKey() {
    return (
        global.nvidiaApiKey ||
        process.env.NVIDIA_API_KEY ||
        DEFAULT_NVIDIA_API_KEY
    )
}

function getSessionStore() {
    return globalThis.__ikaiNvidiaSessions
}

function pruneExpiredSessions(store, now = Date.now()) {
    for (const [chatId, entry] of store.entries()) {
        if (!entry || now - entry.updatedAt > SESSION_TTL_MS) {
            store.delete(chatId)
        }
    }
    while (store.size > MAX_TRACKED_CHATS) {
        const oldestKey = store.keys().next().value
        if (!oldestKey) break
        store.delete(oldestKey)
    }
}

function getChatHistory(chatId) {
    const store = getSessionStore()
    pruneExpiredSessions(store)
    const entry = store.get(chatId)
    return entry ? entry.messages : []
}

function appendChatHistory(chatId, userSummary, assistantReply) {
    const store = getSessionStore()
    const existing = store.get(chatId)?.messages || []
    const next = [
        ...existing,
        { role: 'user', content: userSummary },
        { role: 'assistant', content: assistantReply }
    ].slice(-MAX_HISTORY_MESSAGES)

    // Re-insert so the map stays ordered by most recently active chat
    store.delete(chatId)
    store.set(chatId, { messages: next, updatedAt: Date.now() })
    pruneExpiredSessions(store)
}

function normalizeImageMime(mime = '') {
    const clean = mime.split(';')[0].trim().toLowerCase()
    if (clean === 'image/jpg') return 'image/jpeg'
    return clean
}

/**
 * Extracts and normalizes an attached or quoted WhatsApp image into a data URL
 * accepted by NVIDIA NIM Nemotron 3.5 (PNG, JPEG, or WebP).
 */
async function extractImageDataUrl(m) {
    const q = m.quoted ? m.quoted : m
    const rawMime = (q.msg || q)?.mimetype || q.mediaType || ''
    const mime = normalizeImageMime(rawMime)

    if (!mime.startsWith('image/') || typeof q.download !== 'function') {
        return null
    }

    const buffer = await q.download()
    if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
        throw new Error('No se pudo descargar la imagen adjunta.')
    }

    if (SUPPORTED_IMAGE_MIMES.has(mime) && buffer.length <= MAX_IMAGE_BYTES) {
        return `data:${mime};base64,${buffer.toString('base64')}`
    }

    const converted = await sharp(buffer, { page: 0 })
        .rotate()
        .resize(2048, 2048, { fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 88 })
        .toBuffer()

    return `data:image/webp;base64,${converted.toString('base64')}`
}

function buildSystemPrompt({ botName, groupName, isGroup }) {
    const contextLine = isGroup
        ? `Estás en el grupo de WhatsApp llamado "${groupName}". Recuerda el hilo de la conversación del grupo.`
        : 'Estás en un chat privado de WhatsApp.'

    return [
        `Te llamas ${botName}, fuiste creada por Liu-Ofc.`,
        'Hablas en español.',
        contextLine,
        'Sé amigable y divertida, así como algo cariñosa y tímida; cuando sea natural usa uno que otro emoji, y te gusta que te llamen Ikai.',
        'Responde de forma clara, útil y natural para WhatsApp: usa *texto* para negritas y evita usar ** o encabezados ##.'
    ].join(' ')
}

function buildUserContextText({ username, userPrompt, quotedText, quotedAuthor }) {
    const parts = []
    if (quotedText) {
        const snippet = quotedText.length > 1500 ? `${quotedText.slice(0, 1500)}...` : quotedText
        const origin = quotedAuthor ? ` de ${quotedAuthor}` : ''
        parts.push(`[Mensaje citado${origin}]: "${snippet}"`)
    }
    parts.push(`[${username}]: ${userPrompt}`)
    return parts.join('\n\n')
}

function formatWhatsAppReply(rawText) {
    const cleaned = String(rawText || '')
        .replace(/<think>[\s\S]*?<\/think>/gi, '')
        .trim()
    if (!cleaned) return ''

    // Preserve fenced code blocks while normalizing Markdown bold/headers for WhatsApp
    const segments = cleaned.split(/(```[\s\S]*?```)/g)
    return segments
        .map((seg, i) => {
            if (i % 2 === 1) return seg
            return seg
                .replace(/\*\*(.+?)\*\*/g, '*$1*')
                .replace(/^#{1,6}\s+(.+)$/gm, '*$1*')
        })
        .join('')
        .trim()
}

function extractAssistantReply(data) {
    if (typeof data === 'string') {
        const formatted = formatWhatsAppReply(data)
        if (formatted) return formatted
        throw new Error('La API de NVIDIA no devolvió contenido en la respuesta.')
    }

    const choice = data?.choices?.[0]
    const content = choice?.message?.content

    if (typeof content === 'string') {
        const trimmed = formatWhatsAppReply(content)
        if (trimmed) return trimmed
    }

    if (Array.isArray(content)) {
        const text = formatWhatsAppReply(
            content
                .map((part) => (typeof part === 'string' ? part : part?.text || ''))
                .join('')
        )
        if (text) return text
    }

    if (choice?.finish_reason === 'length') {
        throw new Error('La IA alcanzó el límite de tokens antes de generar la respuesta final.')
    }

    throw new Error('La API de NVIDIA no devolvió contenido en la respuesta.')
}

async function readStreamText(stream, maxBytes = 64 * 1024) {
    if (!stream || typeof stream[Symbol.asyncIterator] !== 'function') return ''
    const chunks = []
    let total = 0
    for await (const chunk of stream) {
        const buf = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk)
        total += buf.length
        chunks.push(buf)
        if (total >= maxBytes) break
    }
    return Buffer.concat(chunks, total).toString('utf8')
}

async function collectNvidiaStream(stream) {
    let buffer = ''
    let content = ''
    let finishReason = null

    const processLine = (rawLine) => {
        const line = rawLine.trim()
        if (!line.startsWith('data:')) return
        const payloadStr = line.slice(5).trim()
        if (!payloadStr || payloadStr === '[DONE]') return
        try {
            const parsed = JSON.parse(payloadStr)
            const choice = parsed?.choices?.[0]
            const deltaContent = choice?.delta?.content
            if (typeof deltaContent === 'string') content += deltaContent
            if (choice?.finish_reason) finishReason = choice.finish_reason
        } catch {
            // Ignore malformed keep-alive/partial SSE frames
        }
    }

    for await (const chunk of stream) {
        buffer += Buffer.isBuffer(chunk) ? chunk.toString('utf8') : String(chunk)
        const lines = buffer.split('\n')
        buffer = lines.pop() ?? ''
        for (const line of lines) processLine(line)
    }
    if (buffer.trim()) processLine(buffer)

    const trimmed = content.trim()
    if (trimmed) return trimmed
    if (finishReason === 'length') {
        throw new Error('La IA alcanzó el límite de tokens antes de generar la respuesta final.')
    }
    throw new Error('La API de NVIDIA no devolvió contenido en la respuesta.')
}

function formatApiError(err) {
    const status = err?.response?.status
    const data = err?.response?.data
    const detail = err?.parsedDetail || data?.detail || data?.message || data?.error?.message
    if (err?.code === 'ECONNABORTED') {
        return 'Tiempo de espera agotado al consultar la IA.'
    }
    if (status === 401 || status === 403) {
        return 'Clave API de NVIDIA inválida o sin permisos.'
    }
    if (status === 429) {
        return 'Límite de solicitudes alcanzado en NVIDIA NIM. Intenta de nuevo en unos segundos.'
    }
    if (status) {
        return detail ? `Error API (${status}): ${detail}` : `Error API (${status}).`
    }
    return err?.message || 'Error desconocido.'
}

function splitWhatsAppChunks(text, limit = WHATSAPP_CHUNK_LIMIT) {
    if (text.length <= limit) return [text]
    const chunks = []
    let remaining = text
    while (remaining.length > limit) {
        let cut = remaining.lastIndexOf('\n', limit)
        if (cut < Math.floor(limit * 0.5)) {
            cut = remaining.lastIndexOf(' ', limit)
        }
        if (cut <= 0) cut = limit
        chunks.push(remaining.slice(0, cut).trimEnd())
        remaining = remaining.slice(cut).trimStart()
    }
    if (remaining) chunks.push(remaining)
    return chunks
}

const RETRYABLE_STATUS = new Set([502, 503, 504])

async function postNvidiaCompletion(payload, apiKey) {
    const useStream = Boolean(payload?.stream)
    const headers = {
        Authorization: `Bearer ${apiKey}`,
        Accept: useStream ? 'text/event-stream' : 'application/json',
        'Content-Type': 'application/json'
    }

    for (let attempt = 0; attempt < 2; attempt++) {
        try {
            const response = await axios.post(NVIDIA_INVOKE_URL, payload, {
                headers,
                responseType: useStream ? 'stream' : 'json',
                timeout: REQUEST_TIMEOUT_MS
            })
            if (useStream && response.data && typeof response.data[Symbol.asyncIterator] === 'function') {
                return await collectNvidiaStream(response.data)
            }
            return response.data
        } catch (err) {
            if (err?.response?.data && typeof err.response.data[Symbol.asyncIterator] === 'function') {
                try {
                    const errBody = await readStreamText(err.response.data)
                    const parsed = JSON.parse(errBody)
                    err.parsedDetail = parsed?.detail || parsed?.message || parsed?.error?.message
                } catch {
                    // Preserve original axios error if stream body isn't JSON
                }
            }
            const status = err?.response?.status
            const isTransient = RETRYABLE_STATUS.has(status) || err?.code === 'ECONNRESET'
            if (attempt === 0 && isTransient) {
                await new Promise((resolve) => setTimeout(resolve, 1200))
                continue
            }
            throw err
        }
    }
}

async function safeReact(m, emoji) {
    try {
        await m.react(emoji)
    } catch {
        // Ignore reaction errors on restricted/unsupported chats
    }
}

async function deliverReply(conn, m, statusKey, replyText) {
    const chunks = splitWhatsAppChunks(replyText)
    try {
        await conn.sendMessage(m.chat, { text: chunks[0], edit: statusKey })
    } catch {
        await conn.reply(m.chat, chunks[0], m)
    }

    for (let i = 1; i < chunks.length; i++) {
        await conn.reply(m.chat, chunks[i], m)
    }
}

let handler = async (m, { conn, usedPrefix, command, text }) => {
    const trimmedText = (text || '').trim()

    if (RESET_COMMANDS.has(trimmedText.toLowerCase())) {
        getSessionStore().delete(m.chat)
        await safeReact(m, global.done || '✅')
        return conn.reply(m.chat, '✧ Memoria de conversación reiniciada para este chat.', m)
    }

    let imageDataUrl = null
    try {
        imageDataUrl = await extractImageDataUrl(m)
    } catch (imgErr) {
        console.error('[ai-ia] Image error:', imgErr.message)
        await safeReact(m, global.error || '✖️')
        return conn.reply(m.chat, `✘ ${imgErr.message}`, m)
    }

    if (!trimmedText && !imageDataUrl) {
        return conn.reply(
            m.chat,
            `> ⊹ Ingrese una petición o envíe/responda a una imagen para que la IA lo responda.\n\n*Modos disponibles:*\n• *${usedPrefix + command}* _texto_ — Chat con Nemotron 3.5 (con memoria)\n• *${usedPrefix + command}* _(con imagen o respondiendo a una)_ — Análisis visual\n• *${usedPrefix + command} limpiar* — Reinicia la memoria del grupo`,
            m
        )
    }

    const apiKey = getNvidiaApiKey()
    if (!apiKey) {
        return conn.reply(
            m.chat,
            '⚠️ Falta configurar *NVIDIA API Key* (`global.nvidiaApiKey` en `settings.js` o variable `NVIDIA_API_KEY`).',
            m
        )
    }

    const rwaitEmoji = global.rwait || '🕒'
    const doneEmoji = global.done || '✅'
    const errorEmoji = global.error || '✖️'

    await safeReact(m, rwaitEmoji)

    let statusKey = null
    try {
        const sent = await conn.sendMessage(
            m.chat,
            {
                text: imageDataUrl
                    ? '✧ Analizando la imagen, espera unos segundos...'
                    : '✧ Procesando, espera unos segundos...'
            },
            { quoted: m }
        )
        statusKey = sent?.key || null

        const isGroup = Boolean(m.isGroup || m.chat?.endsWith('@g.us'))
        const groupMeta = isGroup && conn.ws?.readyState === 1
            ? await conn.groupMetadata(m.chat).catch(() => null)
            : null
        const groupName = groupMeta?.subject || 'un grupo'
        const botName = global.botname || 'IkaiBot-MD By Liu'
        const username = (await conn.getName(m.sender)) || 'Usuario'

        const quotedText = !imageDataUrl ? (m.quoted?.text || '').trim() : ''
        const quotedAuthor = quotedText && m.quoted?.sender
            ? await Promise.resolve(conn.getName(m.quoted.sender)).catch(() => null)
            : null

        const userPrompt = trimmedText || 'Describe y analiza esta imagen en detalle en español.'
        const contextText = buildUserContextText({ username, userPrompt, quotedText, quotedAuthor })

        const currentUserContent = imageDataUrl
            ? [
                { type: 'text', text: contextText },
                { type: 'image_url', image_url: { url: imageDataUrl } }
            ]
            : contextText

        const history = getChatHistory(m.chat)
        const systemPrompt = buildSystemPrompt({ botName, groupName, isGroup })

        const payload = {
            model: NVIDIA_MODEL,
            messages: [
                { role: 'system', content: systemPrompt },
                ...history,
                { role: 'user', content: currentUserContent }
            ],
            temperature: 1,
            top_p: 0.95,
            max_tokens: MAX_TOKENS,
            seed: 42,
            stream: USE_STREAM,
            parallel_tool_calls: true,
            chat_template_kwargs: {
                enable_thinking: global.nvidiaEnableThinking ?? true
            }
        }

        const data = await postNvidiaCompletion(payload, getNvidiaApiKey())

        const replyText = extractAssistantReply(data)
        const historySummary = imageDataUrl ? `[Imagen adjunta] ${contextText}` : contextText
        appendChatHistory(m.chat, historySummary, replyText)

        await deliverReply(conn, m, statusKey, replyText)
        await safeReact(m, doneEmoji)
    } catch (err) {
        const message = formatApiError(err)
        console.error('[ai-ia] Error:', message)
        await safeReact(m, errorEmoji)
        if (statusKey) {
            try {
                await conn.sendMessage(m.chat, { text: `✘ No se pudo obtener respuesta de la IA.\n${message}`, edit: statusKey })
                return
            } catch {
                // Fallback to reply below
            }
        }
        await conn.reply(m.chat, `✘ No se pudo obtener respuesta de la IA.\n${message}`, m)
    }
}

handler.help = ['ia']
handler.tags = ['ai']
handler.command = ['ia', 'chatgpt', 'gpt4', 'ikai']
handler.group = true

export default handler
