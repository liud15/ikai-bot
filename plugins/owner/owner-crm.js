import {
    extractInspectableQuoted,
    replicateInspectedMessage,
    generateExecutableCode,
    splitTextSafely
} from '../../lib/message-inspector.js'

// ══════════════════════════════════════════════════════════════════════
//  CRM — Copiar / Replicar e Inspeccionar Mensaje Ejecutable
//  Uso: Responde a cualquier mensaje con .crm
// ══════════════════════════════════════════════════════════════════════

function formatFlagsSummary(classification) {
    const f = classification?.flags || {}
    const tags = []
    if (f.isBot) tags.push('bot/IA')
    if (f.isInteractive) tags.push('interactivo')
    if (f.isNativeFlow && !f.isInteractive) tags.push('nativeFlow')
    if (f.isViewOnce) tags.push('viewOnce')
    if (f.isEphemeral) tags.push('efímero')
    if (f.isEvent) tags.push(f.hasEventCover ? 'evento+portada' : 'evento')
    if (f.isProduct) tags.push('producto')
    if (f.isPoll) tags.push('encuesta')
    if (f.isGroupStatus) tags.push('estadoGrupo')
    if (f.isMedia) tags.push('media')
    return tags.length ? ` (${tags.join(', ')})` : ''
}

let handler = async (m, { conn }) => {
    if (!m.quoted) {
        return m.reply(
            '╭─── *✦ CRM — Clonar & Replicar ✦* ───╮\n' +
            '│\n' +
            '│ 📋 *Uso:* Responde a cualquier\n' +
            '│ mensaje con *.crm*\n' +
            '│\n' +
            '│ ✅ Replica el mensaje fielmente\n' +
            '│ 📄 Adjunta el código *.js* ejecutable\n' +
            '│    (compatible con *=>*)\n' +
            '│ 🖼️ Re-sube media / portadas de eventos\n' +
            '│    automáticamente si el CDN caducó\n' +
            '│\n' +
            '│ 📦 *Cobertura total:*\n' +
            '│ Bot/IA (`botForwardedMessage`), botones,\n' +
            '│ carruseles, eventos con portada,\n' +
            '│ productos, viewOnce, stickers/ptv,\n' +
            '│ encuestas, estados de grupo y más.\n' +
            '│\n' +
            '╰─────────────────────────────╯'
        )
    }

    await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } }).catch(() => {})

    const inspected = await extractInspectableQuoted(m, conn)
    if (!inspected.ok) {
        await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } }).catch(() => {})
        const detail = inspected.isTruncatedQuote
            ? `\n\n> 🔍 *Diagnóstico:* WhatsApp recortó el contenido dentro de \`contextInfo.quotedMessage\` (\`${inspected.reason}\`) y el mensaje original (\`${inspected.stanzaId || 'sin id'}\`) ya no estaba en caché.\n> 💡 *Tip:* Reenvía el mensaje o responde justo después de que llegue al chat.`
            : `\n\n> 🔍 *Razón:* \`${inspected.reason}\``
        return m.reply(`❌ No se pudo extraer una estructura decodificable del mensaje citado.${detail}`)
    }

    const { plainMsg, classification, source, isTruncatedQuote, associatedChildren } = inspected
    const typeLabel = classification.innerType !== classification.outerType
        ? `${classification.outerType} -> ${classification.innerType}`
        : classification.outerType
    const extraTags = formatFlagsSummary(classification)

    // 1. Replicar primero (así si re-subió media CDN vencida, el .js reflejará los campos vigentes)
    const replica = await replicateInspectedMessage(conn, m.chat, inspected, {
        fallbackVM: m.quoted?.vM || null
    })

    const codeSourcePayload = replica.payloadUsed || plainMsg
    const codeFile = generateExecutableCode(codeSourcePayload, classification)
    const fileName = `crm_${classification.fileTag}_${Date.now()}.js`

    const statusLine = replica.ok
        ? `✅ *Mensaje replicado exitosamente* (${replica.method}${replica.coverAttached ? ' + portada adjunta' : ''})`
        : `⚠️ *No se pudo reenviar directamente:* ${replica.error}`

    const warnLines = []
    if (isTruncatedQuote) {
        warnLines.push('⚠️ _WhatsApp recortó parte de la cita; algunos metadatos binarios podrían faltar._')
    }
    if (classification.flags.isEvent && !replica.coverAttached && associatedChildren.length === 0) {
        warnLines.push('ℹ️ _Si el evento tenía imagen de portada, WhatsApp solo la vincula si estaba en caché al citar._')
    }

    const caption =
        `${statusLine}\n` +
        `📦 *Tipo:* \`${typeLabel}\`${extraTags}\n` +
        `🔎 *Origen:* \`${source}\`\n` +
        `📏 *Código:* ${codeFile.length.toLocaleString('es-ES')} caracteres\n` +
        (warnLines.length ? `${warnLines.join('\n')}\n` : '') +
        `\n💡 _Ejecuta el .js adjunto con *=>* para reenviar_`

    try {
        await conn.sendMessage(m.chat, {
            document: Buffer.from(codeFile, 'utf8'),
            fileName,
            mimetype: 'application/javascript',
            caption
        }, { quoted: m })
        await conn.sendMessage(m.chat, { react: { text: replica.ok ? '✅' : '⚠️', key: m.key } }).catch(() => {})
    } catch (fileError) {
        console.error('[crm] Error enviando documento .js:', fileError)
        await conn.sendMessage(m.chat, { react: { text: '⚠️', key: m.key } }).catch(() => {})
        await m.reply(caption)
        const chunks = splitTextSafely(codeFile, 3500)
        for (const chunk of chunks) {
            await m.reply('```js\n' + chunk + '\n```')
        }
    }
}

handler.help = ['crm']
handler.tags = ['owner']
handler.command = /^crm$/i
handler.rowner = true

export default handler
