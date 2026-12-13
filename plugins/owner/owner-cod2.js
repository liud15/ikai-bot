import {
    extractInspectableQuoted,
    buildInspectableJsonString,
    splitTextSafely
} from '../../lib/message-inspector.js'

// ══════════════════════════════════════════════════════════════════════
//  COD2 — Inspector JSON & Metadatos Protobuf Decodificados
//  Uso: Responde a cualquier mensaje con .cod2 (o .rawjson / .codjson)
// ══════════════════════════════════════════════════════════════════════

const INLINE_JSON_MAX = 10200

let handler = async (m, { conn }) => {
    if (!m.quoted) {
        return m.reply(
            '❌ *Responde a cualquier mensaje con `.cod2`*\n' +
            '> 📋 Inspecciona la estructura Protobuf completa en JSON legible\n' +
            '>    (Buffers decodificados, `unifiedResponse.data` en JSON, Longs y metadata).'
        )
    }

    const inspected = await extractInspectableQuoted(m, conn)
    if (!inspected.ok) {
        const extra = inspected.isTruncatedQuote
            ? `\n> 🔍 WhatsApp recortó \`contextInfo.quotedMessage\` (\`${inspected.reason}\`) y no había registro en caché (\`${inspected.stanzaId || 'sin id'}\`).`
            : `\n> 🔍 Razón: \`${inspected.reason}\``
        return m.reply(`❌ No se pudo extraer el JSON del mensaje citado.${extra}`)
    }

    const { plainMsg, classification, source, stanzaId, isTruncatedQuote, associatedChildren } = inspected
    const metadata = {
        source,
        stanzaId: stanzaId || null,
        outerType: classification.outerType,
        innerType: classification.innerType,
        wrappers: classification.wrappers,
        flags: classification.flags,
        mediaNodes: classification.mediaNodes,
        associatedChildrenCount: associatedChildren.length,
        isTruncatedQuote
    }

    const jsonStr = buildInspectableJsonString(plainMsg, metadata)
    const typeLabel = classification.innerType !== classification.outerType
        ? `${classification.outerType} -> ${classification.innerType}`
        : classification.outerType

    const summary =
        `🔍 *Inspector JSON (.cod2)*\n` +
        `📦 *Tipo:* \`${typeLabel}\`\n` +
        `🔎 *Origen:* \`${source}\`\n` +
        (classification.wrappers.length ? `🧅 *Capas:* \`${classification.wrappers.join(' → ')}\`\n` : '') +
        (associatedChildren.length ? `📎 *Hijos asociados:* ${associatedChildren.length}\n` : '') +
        `📏 *Tamaño JSON:* ${jsonStr.length.toLocaleString('es-ES')} chars` +
        (isTruncatedQuote ? `\n⚠️ _Cita recortada por WhatsApp (sin caché completo)._` : '')

    if (jsonStr.length <= INLINE_JSON_MAX) {
        await m.reply(summary)
        const chunks = splitTextSafely(jsonStr, 3400)
        for (const chunk of chunks) {
            await m.reply('```json\n' + chunk + '\n```')
        }
        return
    }

    // JSON muy extenso: enviar resumen + documento .json completo + vista previa inicial
    const fileName = `cod2_${classification.fileTag}_${Date.now()}.json`
    try {
        await conn.sendMessage(m.chat, {
            document: Buffer.from(jsonStr, 'utf8'),
            fileName,
            mimetype: 'application/json',
            caption: `${summary}\n\n📄 _Estructura JSON completa adjunta_`
        }, { quoted: m })
    } catch (docErr) {
        console.error('[cod2] Error enviando JSON:', docErr)
        await m.reply(summary)
        const previewChunks = splitTextSafely(jsonStr, 3400).slice(0, 3)
        for (const chunk of previewChunks) {
            await m.reply('```json\n' + chunk + '\n```')
        }
    }
}

handler.help = ['cod2']
handler.tags = ['owner']
handler.command = /^(cod2|rawjson|codjson)$/i
handler.rowner = true

export default handler
