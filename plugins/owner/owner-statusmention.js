/**
 * owner-statusmention.js — Publicar estados con menciones notificables
 * ────────────────────────────────────────────────────────────────────
 * Usa statusMentionMessage del protocolo de WhatsApp para que los
 * usuarios mencionados reciban una notificación directa en su chat:
 * "Te mencionaron en un estado".
 *
 * Soporta: texto, imagen (citada), video (citado)
 *
 * Comandos:
 *   .estadomencion @user texto    → Estado de texto mencionando a @user
 *   .estadomencion @user          → (citando imagen/video) Estado con media mencionando a @user
 *   .estadomencion all texto      → Menciona a TODOS los contactos registrados
 *
 * Solo owner.
 * ────────────────────────────────────────────────────────────────────
 */

const handler = async (m, { conn, args, text, usedPrefix, command }) => {

    if (!text && !m.quoted) {
        return m.reply(
            `╔══════════════════════════════╗
║  📢 *ESTADO CON MENCIÓN*     ║
╚══════════════════════════════╝

*¿Qué hace?*
Publica un estado/historia y los usuarios mencionados reciben una *notificación directa* en su chat de WhatsApp diciendo que fueron mencionados en tu estado.

*Uso:*
› \`${usedPrefix}${command} @user Felicidades!\`
  _Publica un estado de texto mencionando a @user_

› \`${usedPrefix}${command} @user\` _(citando una imagen)_
  _Publica la imagen como estado mencionando a @user_

› \`${usedPrefix}${command} @user1 @user2 Mensaje\`
  _Mencionar a múltiples usuarios_

*Opciones de color (solo texto):*
› \`${usedPrefix}${command} @user #FF5733 Texto con fondo rojo\`

> _Solo el owner puede usar este comando._`
        )
    }

    // ── Extraer menciones del texto ────────────────────────────────
    // Formato: @51999999999 o números directos
    let mentionJids = []

    // Detectar menciones por contextInfo (cuando el usuario usa @ en WhatsApp)
    if (m.mentionedJid && m.mentionedJid.length > 0) {
        mentionJids.push(...m.mentionedJid)
    }

    // Detectar menciones numéricas en el texto: @51999999999
    const numericMentions = [...(text || '').matchAll(/@(\d{7,15})/g)]
    for (const match of numericMentions) {
        const jid = match[1] + '@s.whatsapp.net'
        if (!mentionJids.includes(jid)) {
            mentionJids.push(jid)
        }
    }

    if (mentionJids.length === 0) {
        return m.reply(
            `❌ Debes mencionar al menos un usuario.\n\n` +
            `*Ejemplo:* \`${usedPrefix}${command} @51999999999 ¡Felicidades!\`\n` +
            `O responde a alguien y usa \`${usedPrefix}${command} texto\``
        )
    }

    // ── Limpiar texto (quitar menciones y color hex del caption) ──
    let cleanText = (text || '')
        .replace(/@\d{7,15}/g, '')     // Quitar @números
        .trim()

    // Detectar color hex opcional: #FF5733
    let backgroundColor = undefined
    const colorMatch = cleanText.match(/^(#[0-9A-Fa-f]{6})\s+/)
    if (colorMatch) {
        backgroundColor = colorMatch[1]
        cleanText = cleanText.replace(colorMatch[0], '').trim()
    }

    // ── Detectar media citada ─────────────────────────────────────
    const q = m.quoted
    let hasMedia = false
    let mediaType = null
    let mediaBuf = null

    if (q && q.mtype && /video|image/.test(q.mtype)) {
        try {
            mediaBuf = await q.download()
            if (mediaBuf && mediaBuf.length > 0) {
                hasMedia = true
                mediaType = q.mtype.includes('video') ? 'video' : 'image'
            }
        } catch (e) {
            console.log('[statusmention] Error descargando media:', e.message)
        }
    }

    // ── Construir contenido del estado ────────────────────────────
    let content

    if (hasMedia && mediaBuf) {
        content = {
            [mediaType]: mediaBuf,
            caption: cleanText || undefined,
        }
    } else if (cleanText) {
        content = {
            text: cleanText,
        }
    } else {
        return m.reply(`❍ Escribe un texto o cita una imagen/video para publicar como estado.`)
    }

    // ── Publicar estado con menciones ─────────────────────────────
    const nombres = mentionJids.map(j => {
        const num = j.split('@')[0]
        const name = conn.getName?.(j) || num
        return `@${num} (${name})`
    }).join(', ')

    await m.reply(
        `⏳ Publicando estado con mención a ${mentionJids.length} usuario(s):\n` +
        `${nombres}\n\n` +
        `📝 Tipo: ${hasMedia ? (mediaType === 'video' ? '🎥 Video' : '📷 Imagen') : '📝 Texto'}`
    )

    try {
        const options = {}
        if (backgroundColor) options.backgroundColor = backgroundColor

        await conn.sendStatusMention(content, mentionJids, options)

        await m.reply(
            `✅ *Estado publicado exitosamente*\n\n` +
            `👥 Mencionados (${mentionJids.length}): ${nombres}\n` +
            `📌 Los usuarios mencionados recibirán una notificación en su chat.`
        )
    } catch (e) {
        console.error('[statusmention] Error:', e)
        await m.reply(
            `❌ Error al publicar el estado:\n` +
            `\`${e.message?.slice(0, 200) || String(e)}\`\n\n` +
            `💡 Asegúrate de que los usuarios mencionados tengan tu número guardado.`
        )
    }
}

handler.help = [
    'estadomencion @user <texto>',
    'estadomencion @user (citando imagen)',
    'statusmention @user <text>'
]
handler.tags = ['owner']
handler.command = ['estadomencion', 'statusmention', 'estadom', 'smention']
handler.rowner = true
handler.description = 'Publica un estado de WhatsApp con menciones notificables — los usuarios mencionados reciben una notificación directa'

export default handler
