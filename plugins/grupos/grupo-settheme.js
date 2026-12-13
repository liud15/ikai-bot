import { CHAT_THEME_IDS, resolveColorSchemeId, setChatTheme } from '../../lib/chat-theme.js'

const RESET_WORDS = new Set(['reset', 'clear', 'default', 'quitar', 'limpiar', 'restablecer'])
const HELP_WORDS = new Set(['lista', 'list', 'colores', 'presets', 'help', 'ayuda'])

function parseThemeArgs(rawText = '') {
    const trimmed = String(rawText || '').trim()
    if (!trimmed) return {}

    let colorToken = null
    let dimLevel = null
    let solidHex = null

    const parts = trimmed.split('|').map((s) => s.trim()).filter(Boolean)
    const tokens = parts.length > 1
        ? parts
        : trimmed.split(/\s+/).filter(Boolean)

    for (const token of tokens) {
        if (/^(dim|opacidad|brillo)[:=]?/i.test(token)) {
            const numStr = token.replace(/^(dim|opacidad|brillo)[:=]?/i, '')
            const num = Number(numStr)
            if (Number.isFinite(num)) dimLevel = num
            continue
        }
        if (/^\d+(?:\.\d+)?$/.test(token)) {
            dimLevel = Number(token)
            continue
        }
        if (/^#[0-9a-f]{6,8}$/i.test(token)) {
            solidHex = token
            continue
        }
        if (!colorToken) {
            colorToken = token
        }
    }

    return {
        color: colorToken ? resolveColorSchemeId(colorToken) : undefined,
        solidHex,
        dimLevel,
    }
}

const handler = async (m, { conn, text, usedPrefix, command, isAdmin, isOwner }) => {
    if (m.isGroup && !isAdmin && !isOwner) {
        return conn.reply(m.chat, '❌ Solo los administradores del grupo pueden cambiar el tema del chat.', m)
    }
    if (!m.isGroup && !isOwner) {
        return conn.reply(m.chat, '❌ En chats privados solo el owner puede cambiar el tema del chat.', m)
    }

    const q = m.quoted ? m.quoted : m
    const mime = (q.msg || q).mimetype || q.mediaType || ''
    const hasMedia = /image\/(jpe?g|png|webp)|sticker/i.test(mime) ||
        q.mtype === 'imageMessage' ||
        q.mtype === 'stickerMessage'

    const trimmed = String(text || '').trim()
    const firstWord = trimmed.split(/\s+/)[0]?.toLowerCase() || ''

    if (command === 'cleartheme' || RESET_WORDS.has(firstWord)) {
        try {
            await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})
            if (typeof conn.clearChatTheme === 'function') {
                await conn.clearChatTheme(m.chat)
            } else {
                await setChatTheme(conn, m.chat, { clear: true })
            }
            return conn.reply(m.chat, '✅ Tema del chat restablecido al predeterminado.', m)
        } catch (err) {
            console.error('[grupo-settheme] Error al restablecer tema:', err)
            return conn.reply(m.chat, `❌ No se pudo restablecer el tema: ${err?.message || err}`, m)
        }
    }

    if (HELP_WORDS.has(firstWord) || (!trimmed && !hasMedia)) {
        const presetsList = CHAT_THEME_IDS.map((id) => `• \`${id}\``).join('\n')
        return conn.reply(
            m.chat,
            `🎨 *Cambiar tema del chat*\n\n` +
            `*Uso:*\n` +
            `▸ Responde a una imagen con \`${usedPrefix + command} Red@Minimal\`\n` +
            `▸ Responde a una imagen con opacidad: \`${usedPrefix + command} Red@Minimal | 0.25\`\n` +
            `▸ Solo imagen de fondo: \`${usedPrefix + command}\`\n` +
            `▸ Solo preset de color: \`${usedPrefix + command} Emerald@Tonal@Minimal\`\n` +
            `▸ Color sólido: \`${usedPrefix + command} #8B0000\`\n` +
            `▸ Restablecer: \`${usedPrefix}cleartheme\` o \`${usedPrefix + command} reset\`\n\n` +
            `*Presets disponibles:*\n${presetsList}`,
            m
        )
    }

    const { color, solidHex, dimLevel } = parseThemeArgs(trimmed)
    const themeOptions = {}

    if (color) themeOptions.color = color
    if (dimLevel != null) themeOptions.dimLevel = dimLevel
    if (solidHex && !hasMedia) themeOptions.solidColor = solidHex

    try {
        await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})

        if (hasMedia) {
            const buffer = await q.download()
            if (!Buffer.isBuffer(buffer) || buffer.length === 0) {
                return conn.reply(m.chat, '❌ No se pudo descargar la imagen citada.', m)
            }
            themeOptions.background = buffer
            if (themeOptions.dimLevel == null) themeOptions.dimLevel = 0
        }

        const result = typeof conn.setTheme === 'function'
            ? await conn.setTheme(m.chat, themeOptions)
            : await setChatTheme(conn, m.chat, themeOptions)

        await conn.sendMessage(m.chat, { react: { text: '🎨', key: m.key } }).catch(() => {})

        const applied = result?.chatThemeSetting || {}
        const lines = ['✅ *Solicitud de cambio de tema enviada.*']
        if (applied.colorSchemeId) lines.push(`• Color: \`${applied.colorSchemeId}\``)
        if (applied.customImage) lines.push(`• Fondo: imagen personalizada (dim: ${applied.customImage.dimLevel ?? 0})`)
        if (applied.solidColor) lines.push('• Fondo: color sólido')

        return conn.reply(m.chat, lines.join('\n'), m)
    } catch (err) {
        console.error('[grupo-settheme] Error aplicando tema:', err)
        return conn.reply(
            m.chat,
            `❌ Error al aplicar el tema: ${err?.message || err}\n` +
            `_Verifica que el bot tenga permisos en el grupo y que la imagen sea válida._`,
            m
        )
    }
}

handler.help = ['settheme [color] [dimLevel]', 'cleartheme']
handler.tags = ['grupo']
handler.command = ['settheme', 'settema', 'temachat', 'cleartheme']

handler.group = true

export default handler
