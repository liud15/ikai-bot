// ═══════════════════════════════════════════════════════════════
// 🧪 TESTEO — Renderizador Markdown → WhatsApp (estilo AKIRAX)
//
//  Replica el render de Markdown igual que hace ese bot:
//  • Tablas MD     → nativeFlowMessage (card visual oscuro)
//  • Bloques código→ nativeFlowMessage + botón "Ver código"
//  • Texto MD      → formato nativo WhatsApp (==hl==, *bold*...)
//
//  .ts1  → Demo multi-tabla
//  .ts2  → Demo tabla simple
//  .ts3  → Demo bloques de código con botón "Ver código"
//  .ts4  → Demo tabla comparativa de 2 columnas
//  .ts5  → Demo formatos de texto (==highlight==, *bold*...)
//  .mdrender <md> → Renderiza cualquier Markdown en tiempo real
// ═══════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'
import { readFileSync } from 'fs'
import { join, dirname } from 'path'
import { fileURLToPath } from 'url'

const __dirname = dirname(fileURLToPath(import.meta.url))

// ──────────────────────────────────────────────────────────────
// 🛡️ Import directo de Baileys (mismo patrón que handler.js)
// ──────────────────────────────────────────────────────────────
const _B    = await import('baileys')
const _Bail = _B.default ? { ..._B, ..._B.default } : { ..._B }
const generateWAMessageFromContent = _Bail.generateWAMessageFromContent ?? (() => ({}))

// ══════════════════════════════════════════════════════════════
// 📤 SENDER: nativeFlowMessage
//    Envía un mensaje tipo "card" con header + body + botones
//    Esto es lo que le da el aspecto visual oscuro con bordes
// ══════════════════════════════════════════════════════════════
async function sendNative(conn, jid, { header = '', body = '', footer = '', buttons = [] }, quoted) {
    const interactiveMessage = {
        body:   { text: body },
        footer: { text: footer },
        header: { hasMediaAttachment: false, title: header },
        nativeFlowMessage: {
            buttons,
            messageParamsJson: '',
        },
    }

    const content = proto.Message.fromObject({
        viewOnceMessage: {
            message: {
                messageContextInfo: {
                    deviceListMetadata: {},
                    deviceListMetadataVersion: 2,
                },
                interactiveMessage,
            },
        },
    })

    const msg = await generateWAMessageFromContent(jid, content, {
        userJid: conn.user.jid,
        quoted,
        upload: conn.waUploadToServer,
    })

    await conn.relayMessage(jid, msg.message, { messageId: msg.key.id })
}

// ══════════════════════════════════════════════════════════════
// 🔠 CONVERSOR: Markdown inline → Formato nativo WhatsApp
// ══════════════════════════════════════════════════════════════
function mdToWA(text) {
    return text
        // Headings → negrita
        .replace(/^#{1,3}\s+(.+)$/gm, (_, t) => `*${t}*`)
        // Bold+italic
        .replace(/\*\*\*(.+?)\*\*\*/g, '*_$1_*')
        // Bold **text** → *text*
        .replace(/\*\*(.+?)\*\*/g, '*$1*')
        // Strikethrough ~~text~~ → ~text~
        .replace(/~~(.+?)~~/g, '~$1~')
        // Links [text](url) → text (url)
        .replace(/\[(.+?)\]\((.+?)\)/g, '$1 ($2)')
        // HR --- → línea decorativa
        .replace(/^---+$/gm, '─────────────────')
        // ==highlight== se queda igual (WA lo renderiza nativamente)
        // `inline code` se queda igual (WA lo renderiza nativamente)
}

// ══════════════════════════════════════════════════════════════
// 📊 RENDER: Tabla Markdown → nativeFlowMessage con card visual
//    La tabla se formatea en monoespaciado dentro del body
//    WhatsApp renderiza el body del nativeFlowMessage como card
// ══════════════════════════════════════════════════════════════
async function renderTable(conn, jid, { headers, rows, title }, quoted) {
    const pad  = (s, n) => String(s ?? '').padEnd(n, ' ')
    const lens = headers.map((h, i) =>
        Math.max(h.length, ...rows.map(r => String(r[i] ?? '').length))
    )

    const top = '┌' + lens.map(l => '─'.repeat(l + 2)).join('┬') + '┐'
    const mid = '├' + lens.map(l => '─'.repeat(l + 2)).join('┼') + '┤'
    const bot = '└' + lens.map(l => '─'.repeat(l + 2)).join('┴') + '┘'
    const hdr = '> ⊹ ' + headers.map((h, i) => pad(h, lens[i])).join(' > ⊹ ') + ' > ⊹ '
    const drs = rows.map(r =>
        '> ⊹ ' + r.map((c, i) => pad(c, lens[i])).join(' > ⊹ ') + ' > ⊹ '
    )

    const tableText = [top, hdr, mid, ...drs, bot].join('\n')

    // Enviamos como nativeFlowMessage para obtener el card visual oscuro
    await sendNative(conn, jid, {
        header: title ? `❖ ${title}` : '📊 Tabla',
        body:   tableText,
        footer: '',
        buttons: [],   // sin botones: solo card visual
    }, quoted)
}

// ══════════════════════════════════════════════════════════════
// 💻 RENDER: Código → nativeFlowMessage + botón "Ver código"
//    Replica exactamente lo de la captura 2 (ts3)
// ══════════════════════════════════════════════════════════════
async function renderCode(conn, jid, { lang, title, code }, quoted) {
    const header = title
        ? `<> ${title}`
        : lang
            ? `<> Código de ${lang.charAt(0).toUpperCase() + lang.slice(1)}`
            : '<> Bloque de código'

    await sendNative(conn, jid, {
        header,
        body: code.trim(),
        footer: '',
        buttons: [
            {
                name: 'cta_copy',
                buttonParamsJson: JSON.stringify({
                    display_text: 'Ver código',
                    copy_code: code.trim(),
                }),
            },
        ],
    }, quoted)
}

// ══════════════════════════════════════════════════════════════
// 📐 PARSER: Markdown → bloques tipados
//    Divide el MD en secciones: table | code | text
// ══════════════════════════════════════════════════════════════
function parseMD(md) {
    const lines  = md.replace(/\r\n/g, '\n').split('\n')
    const blocks = []
    let i = 0

    while (i < lines.length) {
        const line = lines[i]

        // ── Bloque de código: ```lang  o  ```lang:título
        const codeOpen = line.match(/^```([a-zA-Z0-9]*)(?::(.+))?$/)
        if (codeOpen) {
            const lang  = (codeOpen[1] || '').trim()
            const title = (codeOpen[2] || '').trim()
            const codeLines = []
            i++
            while (i < lines.length && !lines[i].startsWith('```')) {
                codeLines.push(lines[i])
                i++
            }
            i++ // saltar cierre ```
            if (codeLines.length)
                blocks.push({ type: 'code', lang, title, code: codeLines.join('\n') })
            continue
        }

        // ── Tabla Markdown: línea con | seguida de separador |---|
        if (
            line.trim().startsWith('|') &&
            i + 1 < lines.length &&
            /^\s*\|[\s\-|:]+\|\s*$/.test(lines[i + 1])
        ) {
            const headers = line.split('|').map(c => c.trim()).filter(Boolean)
            i += 2 // cabecera + separador
            const rows = []
            while (i < lines.length && lines[i].trim().startsWith('|')) {
                const cells = lines[i].split('|').map(c => c.trim()).filter(Boolean)
                rows.push(cells)
                i++
            }
            // Si el bloque anterior era texto y terminaba con un heading,
            // lo usamos como título de la tabla
            let title = ''
            const prev = blocks[blocks.length - 1]
            if (prev?.type === 'text') {
                const prevLines = prev.content.split('\n')
                const last = prevLines[prevLines.length - 1]
                if (/^#+\s/.test(last)) {
                    title = last.replace(/^#+\s*/, '')
                    prevLines.pop()
                    const remaining = prevLines.join('\n').trimEnd()
                    if (remaining) prev.content = remaining
                    else blocks.pop()
                }
            }
            blocks.push({ type: 'table', title, headers, rows })
            continue
        }

        // ── Texto normal: acumular hasta el próximo bloque especial
        const textLines = []
        while (i < lines.length) {
            const l = lines[i]
            if (l.match(/^```/)) break
            if (
                l.trim().startsWith('|') &&
                i + 1 < lines.length &&
                /^\s*\|[\s\-|:]+\|\s*$/.test(lines[i + 1])
            ) break
            textLines.push(l)
            i++
        }
        const content = textLines.join('\n').trim()
        if (content) blocks.push({ type: 'text', content })
    }

    return blocks
}

// ══════════════════════════════════════════════════════════════
// 🚀 RENDER PRINCIPAL: procesa y envía todos los bloques
// ══════════════════════════════════════════════════════════════
async function renderMarkdown(conn, jid, mdText, quoted) {
    const blocks = parseMD(mdText)

    for (let i = 0; i < blocks.length; i++) {
        const block  = blocks[i]
        const isFirst = i === 0

        if (block.type === 'table') {
            await renderTable(conn, jid, block, isFirst ? quoted : undefined)

        } else if (block.type === 'code') {
            await renderCode(conn, jid, block, isFirst ? quoted : undefined)

        } else if (block.type === 'text') {
            const wa = mdToWA(block.content)
            if (wa.trim())
                await conn.sendMessage(jid, { text: wa }, { quoted: isFirst ? quoted : undefined })
        }

        // Delay para mantener el orden de envío
        if (i < blocks.length - 1)
            await new Promise(r => setTimeout(r, 450))
    }
}

// ══════════════════════════════════════════════════════════════
// 🎮 HANDLER
// ══════════════════════════════════════════════════════════════
let handler = async (m, { conn, command, text }) => {

    // ─────────────────────────────────────────────────────────
    // .ts1 — Multi-tabla (replica captura 1)
    // ─────────────────────────────────────────────────────────
    if (command === 'ts1') {
        const md = `
### 🌎 Norteamérica

| Servidor | Ping  |
|----------|-------|
| us-1     | 42 ms |
| us-2     | 55 ms |

### 🌍 Europa

| Servidor | Ping  |
|----------|-------|
| eu-1     | 88 ms |
| eu-2     | 91 ms |

### 🌎 Latinoamérica

| Servidor | Ping  |
|----------|-------|
| la-1     | 15 ms |
| la-2     | 23 ms |
`.trim()

        // Título como primer mensaje de texto
        await conn.sendMessage(m.chat, {
            text: '🧪 *TS1 — Reporte multi-tabla*'
        }, { quoted: m })
        await new Promise(r => setTimeout(r, 300))

        return renderMarkdown(conn, m.chat, md, undefined)
    }

    // ─────────────────────────────────────────────────────────
    // .ts2 — Tabla simple
    // ─────────────────────────────────────────────────────────
    if (command === 'ts2') {
        const md = `
### 📋 Info del bot

| Campo    | Valor      |
|----------|------------|
| Bot      | ${global.botname || 'IKAIBOT By Liu'}    |
| Versión  | 1.8.2      |
| Runtime  | Node.js 20 |
| Librería | Baileys    |
| Estado   | ✅ Activo  |
`.trim()
        return renderMarkdown(conn, m.chat, md, m)
    }

    // ─────────────────────────────────────────────────────────
    // .ts3 — Bloques de código con botón "Ver código" (captura 2 top)
    // ─────────────────────────────────────────────────────────
    if (command === 'ts3') {
        const md = `
\`\`\`javascript:Código de Javascript
const a = 1
const b = 2
console.log(a + b)
\`\`\`

\`\`\`javascript:Función de suma
function suma(a, b) {
  return a + b
}
console.log(suma(1, 2))
\`\`\`
`.trim()
        return renderMarkdown(conn, m.chat, md, m)
    }

    // ─────────────────────────────────────────────────────────
    // .ts4 — Tabla comparativa de servidores (captura 2 bottom)
    // ─────────────────────────────────────────────────────────
    if (command === 'ts4') {
        const md = `
### 📊 Comparativa de servidores

| Métrica   | 🔴 Servidor A | 🔵 Servidor B |
|-----------|--------------|--------------|
| Estado    | 200 OK       | 200 OK       |
| Ping      | 42 ms        | 88 ms        |
| Tamaño    | 1.2 KB       | 3.7 KB       |
| Velocidad | 512 KB/s     | 128 KB/s     |
`.trim()
        return renderMarkdown(conn, m.chat, md, m)
    }

    // ─────────────────────────────────────────────────────────
    // .ts5 — Formatos de texto nativos de WhatsApp (captura 3)
    // ─────────────────────────────────────────────────────────
    if (command === 'ts5') {
        return conn.sendMessage(m.chat, {
            text: `==HOLA PUTOS==\n\nEste es texto normal y ==esto está resaltado== en amarillo.\n\n*Todos los formatos nativos de WhatsApp:*\n\n• *negrita*\n• _cursiva_\n• ~tachado~\n• \`monoespaciado\`\n• ==resaltado amarillo==\n• > cita de bloque`
        }, { quoted: m })
    }

    // ─────────────────────────────────────────────────────────
    // .mdrender <markdown> — Renderiza Markdown en tiempo real
    //   Reemplaza \n literal por salto de línea real
    // ─────────────────────────────────────────────────────────
    if (command === 'mdrender') {
        if (!text) {
            return conn.sendMessage(m.chat, {
                text: `*🧪 .mdrender — Renderizador Markdown en tiempo real*\n\n*Uso:*\`\`\`\n.mdrender ## Título\n| Col A | Col B |\n|-------|-------|\n| v1    | v2    |\n\`\`\`\`\n\n> Soporta: tablas, \`\`\`código\`\`\`, ==highlight==, **bold**, listas, citas`
            }, { quoted: m })
        }

        const mdText = text.replace(/\\n/g, '\n')
        return renderMarkdown(conn, m.chat, mdText, m)
    }

    // ─────────────────────────────────────────────────────────
    // .tsmd — Envía el archivo test.md como documento
    //   WhatsApp muestra el aviso de seguridad → al descargar
    //   el usuario ve el contenido Markdown renderizado
    // ─────────────────────────────────────────────────────────
    if (command === 'tsmd') {
        const mdPath   = join(__dirname, '../../src/test.md')
        const mdBuffer = readFileSync(mdPath)

        return conn.sendMessage(m.chat, {
            document:  mdBuffer,
            mimetype:  'text/markdown',
            fileName:  `reporte-${global.botname || 'ikaibot'}.md`,
            caption:   '📄 *Reporte de Testeo — IKAIBOT By Liu*\n> Descarga el archivo para ver el render completo',
        }, { quoted: m })
    }
}

// ──────────────────────────────────────────────────────────────
// 📌 METADATA
// ──────────────────────────────────────────────────────────────
handler.help = [
    'ts1 → Demo multi-tabla (3 tablas como nativeFlowMessage)',
    'ts2 → Demo tabla simple',
    'ts3 → Demo bloques código + botón "Ver código"',
    'ts4 → Demo tabla comparativa de servidores',
    'ts5 → Demo formatos nativos WA (==highlight==, *bold*...)',
    'mdrender <markdown> → Renderiza MD en tiempo real',
    'tsmd → Envía el archivo test.md como documento',
]
handler.tags    = ['testeo']
handler.command = /^(ts[1-5]|mdrender|tsmd)$/i

handler.group = true

export default handler
