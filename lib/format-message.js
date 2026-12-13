// ═══════════════════════════════════════════════════════════════
// 📝 lib/format-message.js
//
//  Equivalente al whatsapp_common.format_message() de Hermes Agent.
//  Convierte Markdown estándar → sintaxis nativa de WhatsApp.
//
//  SOPORTADO (conversión automática):
//    **bold**        → *bold*
//    __bold__        → *bold*
//    _italic_        → _italic_    (ya es igual)
//    *italic*        → _italic_
//    ~~strike~~      → ~strike~
//    `inline code`   → `inline code` (ya es igual)
//    ```code block```→ ```code block``` (ya es igual)
//    # Heading       → *HEADING*
//    ## Heading      → *Heading*
//    ### Heading     → *Heading*
//    - item          → - item      (WA lo renderiza nativamente)
//    * item          → - item
//    1. item         → 1. item     (WA lo renderiza nativamente)
//    > quote         → > quote     (WA lo renderiza nativamente)
//    ==highlight==   → ==highlight== (WA 2.24+ nativo)
//    [text](url)     → text (url)  (WA no soporta links MD)
//    ---             → ─────────── (separador visual)
//
//  NO SOPORTADO (sin conversión posible en texto plano):
//    | tablas |      → usar renderTable() de herramientas-testeo.js
//    ![imagen]()    → usar conn.sendMessage con imageMessage
//
//  USO:
//    import { formatMessage } from '../lib/format-message.js'
//    const texto = formatMessage(markdownString)
//    conn.sendMessage(jid, { text: texto })
// ═══════════════════════════════════════════════════════════════

/**
 * Convierte Markdown estándar a formato nativo de WhatsApp.
 * @param {string} md - Texto en Markdown
 * @returns {string} - Texto listo para enviar por WhatsApp
 */
export function formatMessage(md) {
    if (!md || typeof md !== 'string') return ''

    let out = md

    // ── 1. Proteger bloques de código (no tocarlos internamente) ──
    //    Los extraemos, procesamos el resto, y los reinsertamos
    const codeBlocks = []
    out = out.replace(/```[\s\S]*?```/g, (match) => {
        codeBlocks.push(match)
        return `\x00CODE${codeBlocks.length - 1}\x00`
    })

    // ── 2. Proteger código inline ──────────────────────────────
    const inlineCodes = []
    out = out.replace(/`[^`\n]+`/g, (match) => {
        inlineCodes.push(match)
        return `\x00INLINE${inlineCodes.length - 1}\x00`
    })

    // ── 3. Headings → Negrita WhatsApp ─────────────────────────
    // # Título  → *TÍTULO*   (H1 en mayúsculas)
    // ## Título → *Título*   (H2/H3 normal)
    out = out.replace(/^# (.+)$/gm, (_, t) => `*${t.toUpperCase()}*`)
    out = out.replace(/^#{2,3} (.+)$/gm, (_, t) => `*${t}*`)

    // ── 4. Bold+Italic: ***texto*** → *_texto_* ───────────────
    out = out.replace(/\*{3}(.+?)\*{3}/g, '*_$1_*')

    // ── 5. Bold: **texto** y __texto__ → *texto* ──────────────
    out = out.replace(/\*{2}(.+?)\*{2}/g, '*$1*')
    out = out.replace(/_{2}(.+?)_{2}/g, '*$1*')

    // ── 6. Italic: *texto* → _texto_  (cuidado de no romper bold)
    //    Solo si el * no está precedido/seguido de otro *
    out = out.replace(/(?<!\*)\*(?!\*)(.+?)(?<!\*)\*(?!\*)/g, '_$1_')

    // ── 7. Italic: _texto_ ya es igual en WA, no tocar
    //    Pero si viene de __bold__ ya fue procesado arriba

    // ── 8. Strikethrough: ~~texto~~ → ~texto~ ────────────────
    out = out.replace(/~~(.+?)~~/g, '~$1~')

    // ── 9. Listas: * item → - item  (WA renderiza - nativamente)
    out = out.replace(/^\* (.+)$/gm, '- $1')

    // ── 10. Horizontal rule: --- → línea decorativa ──────────
    out = out.replace(/^[-_*]{3,}$/gm, '─────────────────')

    // ── 11. Links: [texto](url) → texto (url) ────────────────
    //    WhatsApp no renderiza links en formato Markdown
    out = out.replace(/\[(.+?)\]\((.+?)\)/g, '$1 ($2)')

    // ── 12. Tablas: avisar que no son soportadas (opcional) ──
    //    Las líneas de tabla se dejan como texto plano
    //    Para render real, usar renderTable() de herramientas-testeo.js

    // ── 13. Restaurar bloques de código ──────────────────────
    out = out.replace(/\x00CODE(\d+)\x00/g, (_, i) => codeBlocks[parseInt(i)])
    out = out.replace(/\x00INLINE(\d+)\x00/g, (_, i) => inlineCodes[parseInt(i)])

    // ── 14. Limpiar espacios extra al final de líneas ─────────
    out = out.replace(/[ \t]+$/gm, '')

    // ── 15. Colapsar más de 2 líneas en blanco seguidas ──────
    out = out.replace(/\n{3,}/g, '\n\n')

    return out.trim()
}

/**
 * Detecta si un texto Markdown contiene tablas.
 * Útil para decidir si usar nativeFlowMessage en lugar de texto.
 * @param {string} md
 * @returns {boolean}
 */
export function hasTables(md) {
    return /^\|.+\|$/m.test(md) && /^\|[-| :]+\|$/m.test(md)
}

/**
 * Detecta si un texto Markdown contiene bloques de código.
 * @param {string} md
 * @returns {boolean}
 */
export function hasCodeBlocks(md) {
    return /```[\s\S]*?```/.test(md)
}
