import {
    extractInspectableQuoted,
    cleanPayloadForReplication,
    generateExecutableCode,
    serializeToJS,
    splitTextSafely
} from '../../lib/message-inspector.js'
import {
    RICH_SUB,
    tokenizeCode,
    buildRichMarkdownProtoMessage
} from '../../lib/rich-markdown.js'
import { proto } from '../../lib/simple.js'

// ══════════════════════════════════════════════════════════════════════
//  COD — Inspector JS con Resaltado Nativo
//  Uso: Responde a cualquier mensaje con .cod
// ══════════════════════════════════════════════════════════════════════

const RICH_CODE_LIMIT = 24000

function buildPreviewCode(plainMsg, classification) {
    const cleanPayload = cleanPayloadForReplication(plainMsg)
    const compactPayload = serializeToJS(cleanPayload, 0, { inlineBufferAsBase64: false })
    const header =
        `// Tipo: ${classification.outerType}` +
        (classification.innerType !== classification.outerType ? ` -> ${classification.innerType}` : '') +
        `\n// Wrappers: ${classification.wrappers.length ? classification.wrappers.join(' -> ') : 'ninguno'}\n` +
        `// Vista compacta (buffers resumidos; el archivo .js adjunto contiene todo completo)\n`
    return `${header}const messagePayload = ${compactPayload}\n`
}

let handler = async (m, { conn }) => {
    if (!m.quoted) {
        return m.reply(
            '❌ *Responde a cualquier mensaje con `.cod`*\n' +
            '> 🔍 Muestra el código JS con resaltado nativo.\n' +
            '> 💡 Usa `.cod2` para ver el JSON crudo decodificado o `.crm` para clonar y reenviar.'
        )
    }

    const inspected = await extractInspectableQuoted(m, conn)
    if (!inspected.ok) {
        const extra = inspected.isTruncatedQuote
            ? `\n> 🔍 WhatsApp recortó el contenido al citar (\`${inspected.reason}\`) y no estaba en caché (\`${inspected.stanzaId || 'sin id'}\`).`
            : `\n> 🔍 Razón: \`${inspected.reason}\``
        return m.reply(`❌ No se pudo leer el mensaje citado.${extra}`)
    }

    const { plainMsg, classification, source, isTruncatedQuote } = inspected
    const fullCode = generateExecutableCode(plainMsg, classification)
    const typeLabel = classification.innerType !== classification.outerType
        ? `${classification.outerType} -> ${classification.innerType}`
        : classification.outerType

    const flagList = Object.entries(classification.flags || {})
        .filter(([, enabled]) => Boolean(enabled))
        .map(([k]) => k.replace(/^is/, '').replace(/^has/, ''))

    const summaryText =
        `# 🔍 Inspector JS (.cod)\n\n` +
        `📦 **Tipo:** \`${typeLabel}\`\n` +
        `🔎 **Origen:** \`${source}\`\n` +
        (classification.wrappers.length ? `🧅 **Wrappers:** \`${classification.wrappers.join(' → ')}\`\n` : '') +
        (flagList.length ? `🏷️ **Flags:** \`${flagList.join(', ')}\`\n` : '') +
        `📏 **Tamaño completo:** ${fullCode.length.toLocaleString('es-ES')} chars\n` +
        (isTruncatedQuote ? `\n⚠️ *WhatsApp omitió campos en la cita directa (sin copia completa en caché).*` : '')

    // Usar código completo si cabe cómodamente en vista rich; de lo contrario vista compacta + adjunto .js
    const needsAttachment = fullCode.length > 16000
    const displayCode = !needsAttachment
        ? fullCode
        : buildPreviewCode(plainMsg, classification)

    const codeForRich = displayCode.length > RICH_CODE_LIMIT
        ? displayCode.slice(0, RICH_CODE_LIMIT) + '\n// ... [Vista recortada — revisa el .js adjunto]'
        : displayCode

    let richSent = false
    try {
        const submessages = [
            { messageType: RICH_SUB.TEXT, messageText: summaryText },
            {
                messageType: RICH_SUB.CODE,
                codeMetadata: {
                    codeLanguage: 'javascript',
                    codeBlocks: tokenizeCode(codeForRich, 'javascript')
                }
            }
        ]
        const richProto = buildRichMarkdownProtoMessage(submessages, {
            quoted: m,
            disclaimer: 'IkaiBot ✦ Inspector JS'
        })
        const built = proto.Message.fromObject(richProto)
        await conn.relayMessage(m.chat, built, { additionalNodes: [] })
        richSent = true
    } catch (richErr) {
        console.warn('[cod] Fallback a bloques de texto por error en richResponseMessage:', richErr?.message || richErr)
    }

    if (!richSent) {
        await m.reply(
            `🔍 *Inspector JS (.cod)*\n` +
            `📦 *Tipo:* \`${typeLabel}\`\n` +
            `🔎 *Origen:* \`${source}\`\n` +
            `📏 *Tamaño:* ${fullCode.length.toLocaleString('es-ES')} chars`
        )
        const chunks = splitTextSafely(codeForRich, 3400)
        for (const chunk of chunks.slice(0, 3)) {
            await m.reply('```js\n' + chunk + '\n```')
        }
    }

    if (needsAttachment || !richSent) {
        const fileName = `cod_${classification.fileTag}_${Date.now()}.js`
        await conn.sendMessage(m.chat, {
            document: Buffer.from(fullCode, 'utf8'),
            fileName,
            mimetype: 'application/javascript',
            caption: `📄 Código JS completo sin recortes (${fullCode.length.toLocaleString('es-ES')} chars)`
        }, { quoted: m }).catch(() => {})
    }
}

handler.help = ['cod']
handler.tags = ['owner']
handler.command = /^cod$/i
handler.rowner = true

export default handler
