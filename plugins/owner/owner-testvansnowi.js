import { proto } from '../../lib/simple.js'

// ══════════════════════════════════════════════════════════════
// Enums de submessage (del proto WAProto)
// ══════════════════════════════════════════════════════════════
const SUB = {
  GRID_IMAGE:    1,
  TEXT:          2,
  INLINE_IMAGE:  3,
  TABLE:         4,
  CODE:          5,
  DYNAMIC:       6,
  MAP:           7,
  LATEX:         8,
  CONTENT_ITEMS: 9,
}

const HL = { DEFAULT: 0, KEYWORD: 1, METHOD: 2, STRING: 3, NUMBER: 4, COMMENT: 5 }

const BOT_JID = '867051314767696@bot'

function makeUUID() {
  return [8,4,4,4,12].map(n =>
    Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
  ).join('-')
}

// Firmas V1.0 (richResponseMessage con submessages)
const VERIFICATION_SIG = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0Yc9Clc0yiwDPrQ==", 'base64')
const VERIFICATION_CERTS = [
  Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGHqGzoJAbfrR1ugAHYWHZ2DhU+YDxrpwvwqWYWQ7q7hGd+62x5txTe3Q5G7a6qMotVPeA0QBNee7PpQWQg1584nKJ8LrR+bq6cmyuiZTdoa5nSQ3XmVvKZ/LtMn51xNVOrILRCALdwxJhrWSsMNS0rtTSffitB697FYsh6qpKe7ew5+WO54oMo8QHHVUVoZoVlsxyCr/EgR4ODCETDFQT+mr0Mv8NhG6jq1ZsxTNgDpPOXGYml7gwda4+hvD+8DgXvocq/6Qhgin9rH5AoAHkLiCuGmMP30JCpphF8sJ/gxMIhyksIirBbnu5BZmV+A8aKODdUfM2iCiP4qJ9d96IxWVow4fh6KjhqkzwVLm7YCKyiVtraXdufAIbi9r/l2zVAZeQ9MZQFC2XCVMHNa+p9y2ckuWsg4NlwvY87MPWrXyOQ19Vn3TSPtOnATth6THHgO6oK3sX5K2N3Pq5oAorpfuDsnqMXYnhaPGN/Wu+/uTnIa90+udkHNNQ874ibwldAq+c/dYILmMtPCruRVqQsTbvRyUDJtQMpw3JqpfFlxPfoV08CLXR0ay73W12eG6czirMty27igoAtdmMaMRXWkSHzcUn2yU7RYmQ9lUZo0E45cmkLppNduq8GzGBIc5OLt0A21aTE9D+HdxQVkK15aJ8T/OdDMVUuMdXsEQgKLQsTye/aRx/j4pQGU3z3cvzyRkdYd6XnYEIx+F24u1otgicirbsm1HvZNhYyJfuDsspW/E91PI2fLWQHz5OhZrJqgFnNcmY9Up9uFfp1udfk83S6kJqCtY3dDqJDoMaQy01mrX+9itaLN4H8FXOOYqzLaHdmIOAui6ObP", 'base64'),
  Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWMS4wLUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFufXY5FIZqFU48jcDjwwnEMZBeyimgJfOSOiUQKqw+9Ls9xriu36jBeSgZVRPs81Y7gMa1udhxkJisCv/nDANdJlyYxV9tAblGTtJodV2Z60zPvUHZ+5XnYvsxAgkML2fOVyOt9sr6vTiWg0uN79WnTIdFjqDTq95qSn1XAF8Vv1aobYRnT0uqjpkirjVJHdVT1wG1m4K4QRsNGWrKtGRkMjxUvU3GnILGK9KL9RNztXz0Pw56LORLY5pLCQLlhncBxBbM+4T7hmJkiWlNIyzEmzPFP/peRUoZVejZwP/CT7gD2yhfgv0RdQefB7EzdKUlrcgwBeImZxX2At6zOa8wWZzIp3cNmcIM/xwq9neuZOcbbEdcDwGVe7rJzPJ5jV0meeo1xH3aaIEzLLnxpMFvfLD1SfNUptuBxg26GrU/Z5SGGU2duNuKbKK5/wzCnbWTakoAbDNXJ3xJeNi6l+vgYTkFwgvmHg9CE9Vu30O+66p8xXgUqR5sc40fYaYK8uWn2uKSPqTW8AM39cPyW6RmdGFvrFWd0KlyBxWpcihYeMOBsLWgJHslMsYhDQIE4gAM/BqriSQiIVCssUvz/awYu//0On1MOZmGMakWWL5NqQ3Ht1C6hpsFP4W1/hKQK68P/RHDQMDJAYoz0o99MzZFdslzBOlK/8L3JZma08cyu+59VKulpAIi1xye/kbA6K7tQCBVBk0QK/wdRB98Gm4bkXLhdq9GiRwIuCKxwBFnobQ0tggbJnIvain7uD6tRoiHaQ8tGjTZq4BMcwaXikWZk/NlGwYqbyZJu0iJtZp+GmmvhuzYze0kJzLcVO0lgxEqiuHBT2j/AsNXohZBTWXjULV6ZGW5dma1Pd/IGPUpy4Zo9jy1IiTyC8nPMb8P188nLnpX8Kwz6OCqs0wT2GKNUClY7AA4MgjkhTlO8UevtppivmKEW3RCdtPOriqRaFSO8TKZXNqQF8nPdX75pEwJZtx73ljruTtY0zcDUGuo07PJ3QcHtEZuSOxINMbjMhPp8lkNJxdn2tuYVjzMEhSKNXaHwLCM0ZZotxKGaT4DyxcSc6j/zMahn9ftCtQJX1lLWG1qqD2J846TSPVrhgBjh7SShh9FOdn4CA==", 'base64')
]

// ══════════════════════════════════════════════════════════════
// Funciones de envío
// ══════════════════════════════════════════════════════════════

function buildUnifiedData(textItems) {
  const sections = textItems.map(t => ({
    view_model: {
      primitive: { text: t, __typename: "GenAIMarkdownTextUXPrimitive" },
      __typename: "GenAISingleLayoutViewModel"
    }
  }))
  return Buffer.from(JSON.stringify({ response_id: makeUUID(), sections }))
}

async function sendRichVerified(conn, jid, submessages, m, disclaimer = "IkaiBot") {
  const textOnly = submessages.filter(s => s.messageType === SUB.TEXT).map(s => s.messageText)
  const unifiedBuf = buildUnifiedData(textOnly.length ? textOnly : ['vanSnowi Test'])

  const innerMessage = proto.Message.fromObject({
    richResponseMessage: {
      messageType: 1,
      submessages,
      unifiedResponse: { data: unifiedBuf },
      contextInfo: {
        stanzaId: m.key?.id || '',
        participant: m.key?.participant || m.key?.remoteJid || '',
        quotedMessage: m.message || {},
        forwardingScore: 1,
        isForwarded: true,
        forwardedAiBotMessageInfo: { botJid: BOT_JID },
        forwardOrigin: 4,
        quotedType: 0
      }
    }
  })

  const fullMessage = proto.Message.fromObject({
    messageContextInfo: {
      deviceListMetadata: {},
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: disclaimer,
        botResponseId: makeUUID(),
        verificationMetadata: {
          proofs: [{
            version: 1,
            useCase: 1,
            signature: VERIFICATION_SIG,
            certificateChain: VERIFICATION_CERTS
          }]
        }
      }
    },
    botForwardedMessage: {
      message: innerMessage,
      contextInfo: {
        participant: m.key?.participant || m.key?.remoteJid || '',
        stanzaId: m.key?.id || '',
        quotedMessage: m.message || {}
      }
    }
  })

  await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}

// ══════════════════════════════════════════════════════════════
// Handler
// ══════════════════════════════════════════════════════════════

const handler = async (m, { conn, args }) => {
  const mode = (args[0] || '').trim()

  if (!mode) {
    return m.reply(
      `🧪 *Test de Features vanSnowi*\n\n` +
      `Usa:\n` +
      `• *#testvansnowi 1* → sendHtml (panel visual)\n` +
      `• *#testvansnowi 2* → sendHtml (tabla estadísticas)\n` +
      `• *#testvansnowi 3* → sendHtml (tarjetas juegos)\n` +
      `• *#testvansnowi 4* → Rich submessage TEXT\n` +
      `• *#testvansnowi 5* → Rich submessage TABLE\n` +
      `• *#testvansnowi 6* → Rich submessage CODE\n` +
      `• *#testvansnowi 7* → Rich combinado (TEXT + TABLE + CODE)\n` +
      `• *#testvansnowi all* → ejecutar todos`
    )
  }

  const tests = mode === 'all' ? ['1','2','3','4','5','6','7'] : [mode]

  for (const test of tests) {
    try {
      // ═══════════════════════════════════════════════════════════
      // TEST 1: sendHtml — Panel visual con gradiente
      // ═══════════════════════════════════════════════════════════
      if (test === '1') {
        m.reply('🧪 *Test 1:* sendHtml — Panel visual...')
        await new Promise(r => setTimeout(r, 1500))

        await conn.sendHtml(m.chat, `
          <div style="background:linear-gradient(135deg,#1a1a2e,#16213e); color:white; padding:24px; border-radius:16px; font-family:sans-serif;">
            <h1 style="color:#e94560; margin:0;">🧪 Test HTML vanSnowi</h1>
            <hr style="border-color:#e94560; opacity:0.3;">
            <p style="font-size:16px;">Renderizado con <b style="color:#0f3460;">conn.sendHtml()</b></p>
            <div style="background:#0f3460; padding:12px; border-radius:8px; margin:12px 0; text-align:center;">
              <span style="font-size:36px;">🎰 🎲 🎯 🃏 🎮</span>
            </div>
            <p style="color:#a0a0a0; font-size:13px;">⏰ ${new Date().toLocaleTimeString()} | FOAHtmlPrimitive</p>
          </div>
        `, { footer: 'vanSnowi Features ✅', disclaimer: 'IkaiBot', quoted: m })

        console.log('[testvansnowi] ✅ Test 1 enviado')
      }

      // ═══════════════════════════════════════════════════════════
      // TEST 2: sendHtml — Tabla de estadísticas
      // ═══════════════════════════════════════════════════════════
      else if (test === '2') {
        m.reply('🧪 *Test 2:* sendHtml — Tabla de datos...')
        await new Promise(r => setTimeout(r, 1500))

        await conn.sendHtml(m.chat, `
          <div style="background:#0d1117; color:#c9d1d9; padding:20px; border-radius:12px; font-family:monospace;">
            <h2 style="color:#58a6ff; margin:0 0 12px;">📊 Estadísticas del Bot</h2>
            <table style="width:100%; border-collapse:collapse;">
              <tr style="border-bottom:1px solid #30363d;">
                <td style="padding:8px; color:#8b949e;">👥 Usuarios</td>
                <td style="padding:8px; text-align:right; color:#58a6ff;">${Object.keys(global.db?.data?.users || {}).length}</td>
              </tr>
              <tr style="border-bottom:1px solid #30363d;">
                <td style="padding:8px; color:#8b949e;">💬 Chats</td>
                <td style="padding:8px; text-align:right; color:#58a6ff;">${Object.keys(global.db?.data?.chats || {}).length}</td>
              </tr>
              <tr style="border-bottom:1px solid #30363d;">
                <td style="padding:8px; color:#8b949e;">🔌 Plugins</td>
                <td style="padding:8px; text-align:right; color:#58a6ff;">${Object.keys(global.plugins || {}).length}</td>
              </tr>
              <tr>
                <td style="padding:8px; color:#8b949e;">⏱️ Uptime</td>
                <td style="padding:8px; text-align:right; color:#3fb950;">${Math.floor(process.uptime() / 60)} min</td>
              </tr>
            </table>
          </div>
        `, { footer: 'Datos en tiempo real', disclaimer: 'IkaiBot', quoted: m })

        console.log('[testvansnowi] ✅ Test 2 enviado')
      }

      // ═══════════════════════════════════════════════════════════
      // TEST 3: sendHtml — Tarjetas estilo carrusel
      // ═══════════════════════════════════════════════════════════
      else if (test === '3') {
        m.reply('🧪 *Test 3:* sendHtml — Tarjetas...')
        await new Promise(r => setTimeout(r, 1500))

        const games = [
          { emoji: '🎰', name: 'Slots', desc: 'Gira y gana', color: '#e94560' },
          { emoji: '🃏', name: 'Blackjack', desc: 'Llega a 21', color: '#0f3460' },
          { emoji: '🎯', name: 'Ruleta', desc: 'Apuesta y gana', color: '#16c79a' }
        ]
        const cardsHtml = games.map(g => `
          <div style="background:${g.color}; padding:16px; border-radius:12px; margin:8px 0; display:flex; align-items:center; gap:12px;">
            <span style="font-size:40px;">${g.emoji}</span>
            <div>
              <div style="font-size:18px; font-weight:bold;">${g.name}</div>
              <div style="font-size:13px; opacity:0.8;">${g.desc}</div>
            </div>
          </div>
        `).join('')

        await conn.sendHtml(m.chat, `
          <div style="background:#1a1a2e; color:white; padding:20px; border-radius:16px; font-family:sans-serif;">
            <h2 style="margin:0 0 12px;">🎮 Juegos Disponibles</h2>
            ${cardsHtml}
            <p style="color:#888; font-size:12px; margin:12px 0 0; text-align:center;">Escribe #jugar + nombre</p>
          </div>
        `, { footer: 'IkaiBot Games', disclaimer: 'IkaiBot', quoted: m })

        console.log('[testvansnowi] ✅ Test 3 enviado')
      }

      // ═══════════════════════════════════════════════════════════
      // TEST 4: Rich submessage — TEXT con formato Markdown
      // ═══════════════════════════════════════════════════════════
      else if (test === '4') {
        m.reply('🧪 *Test 4:* Rich TEXT submessage...')
        await new Promise(r => setTimeout(r, 1500))

        await sendRichVerified(conn, m.chat, [
          { messageType: SUB.TEXT, messageText: `*🧪 Test 4 — Rich Text*\n\nEste mensaje usa *richResponseMessage* con submessage tipo TEXT.\n\n• Soporta *negritas*\n• Soporta _cursivas_\n• Soporta ~tachado~\n• Soporta \`código inline\`\n\n> 💡 Este es el mismo formato que usa Meta AI.\n\n_Hora: ${new Date().toLocaleTimeString()}_` }
        ], m)

        console.log('[testvansnowi] ✅ Test 4 enviado')
      }

      // ═══════════════════════════════════════════════════════════
      // TEST 5: Rich submessage — TABLE
      // ═══════════════════════════════════════════════════════════
      else if (test === '5') {
        m.reply('🧪 *Test 5:* Rich TABLE submessage...')
        await new Promise(r => setTimeout(r, 1500))

        await sendRichVerified(conn, m.chat, [
          { messageType: SUB.TEXT, messageText: '*📊 Test 5 — Tabla Rica*\n\nEstadísticas del bot en tabla nativa:' },
          {
            messageType: SUB.TABLE,
            tableMetadata: {
              title: '📈 Estado del Bot',
              rows: [
                { items: ['Métrica', 'Valor'], isHeading: true },
                { items: ['👥 Usuarios', `${Object.keys(global.db?.data?.users || {}).length}`], isHeading: false },
                { items: ['💬 Chats', `${Object.keys(global.db?.data?.chats || {}).length}`], isHeading: false },
                { items: ['🔌 Plugins', `${Object.keys(global.plugins || {}).length}`], isHeading: false },
                { items: ['⏱️ Uptime', `${Math.floor(process.uptime() / 60)} min`], isHeading: false },
                { items: ['📡 Estado', '🟢 Online'], isHeading: false }
              ]
            }
          }
        ], m)

        console.log('[testvansnowi] ✅ Test 5 enviado')
      }

      // ═══════════════════════════════════════════════════════════
      // TEST 6: Rich submessage — CODE con syntax highlighting
      // ═══════════════════════════════════════════════════════════
      else if (test === '6') {
        m.reply('🧪 *Test 6:* Rich CODE submessage...')
        await new Promise(r => setTimeout(r, 1500))

        await sendRichVerified(conn, m.chat, [
          { messageType: SUB.TEXT, messageText: '*💻 Test 6 — Código con Syntax Highlighting*\n\nEjemplo de JavaScript con colores:' },
          {
            messageType: SUB.CODE,
            codeMetadata: {
              codeLanguage: 'javascript',
              codeBlocks: [
                { highlightType: HL.COMMENT, codeContent: '// vanSnowi Features Test\n' },
                { highlightType: HL.KEYWORD, codeContent: 'const ' },
                { highlightType: HL.DEFAULT, codeContent: 'bot ' },
                { highlightType: HL.DEFAULT, codeContent: '= ' },
                { highlightType: HL.METHOD, codeContent: 'makeWASocket' },
                { highlightType: HL.DEFAULT, codeContent: '({\n  ' },
                { highlightType: HL.DEFAULT, codeContent: 'auth: ' },
                { highlightType: HL.METHOD, codeContent: 'usePairingCode' },
                { highlightType: HL.DEFAULT, codeContent: '(),\n  ' },
                { highlightType: HL.DEFAULT, codeContent: 'browser: [' },
                { highlightType: HL.STRING, codeContent: '"IKAI Bot"' },
                { highlightType: HL.DEFAULT, codeContent: ', ' },
                { highlightType: HL.STRING, codeContent: '"Chrome"' },
                { highlightType: HL.DEFAULT, codeContent: ', ' },
                { highlightType: HL.STRING, codeContent: '"4.0"' },
                { highlightType: HL.DEFAULT, codeContent: ']\n})\n\n' },
                { highlightType: HL.DEFAULT, codeContent: 'bot.' },
                { highlightType: HL.METHOD, codeContent: 'sendHtml' },
                { highlightType: HL.DEFAULT, codeContent: '(jid, ' },
                { highlightType: HL.STRING, codeContent: '"<h1>Hola!</h1>"' },
                { highlightType: HL.DEFAULT, codeContent: ')' },
              ]
            }
          }
        ], m)

        console.log('[testvansnowi] ✅ Test 6 enviado')
      }

      // ═══════════════════════════════════════════════════════════
      // TEST 7: Rich combinado — TEXT + TABLE + CODE
      // ═══════════════════════════════════════════════════════════
      else if (test === '7') {
        m.reply('🧪 *Test 7:* Rich combinado (TEXT + TABLE + CODE)...')
        await new Promise(r => setTimeout(r, 1500))

        await sendRichVerified(conn, m.chat, [
          { messageType: SUB.TEXT, messageText: '*🏆 Test 7 — Showcase Completo*\n\nEste mensaje combina 3 tipos de submessage en uno solo:' },
          {
            messageType: SUB.TABLE,
            tableMetadata: {
              title: '🧪 Features Probadas',
              rows: [
                { items: ['Feature', 'Estado'], isHeading: true },
                { items: ['sendHtml', '✅ Funciona'], isHeading: false },
                { items: ['Rich TEXT', '✅ Funciona'], isHeading: false },
                { items: ['Rich TABLE', '✅ Funciona'], isHeading: false },
                { items: ['Rich CODE', '✅ Funciona'], isHeading: false },
                { items: ['richMenu (GenAI)', '❌ No soportado'], isHeading: false },
              ]
            }
          },
          {
            messageType: SUB.CODE,
            codeMetadata: {
              codeLanguage: 'bash',
              codeBlocks: [
                { highlightType: HL.COMMENT, codeContent: '# Todas las features vanSnowi\n' },
                { highlightType: HL.DEFAULT, codeContent: 'conn.sendHtml(jid, html)     ' },
                { highlightType: HL.COMMENT, codeContent: '# ✅ HTML nativo\n' },
                { highlightType: HL.DEFAULT, codeContent: 'sendRichVerified(conn, ...)   ' },
                { highlightType: HL.COMMENT, codeContent: '# ✅ Rich submessages\n' },
              ]
            }
          }
        ], m)

        console.log('[testvansnowi] ✅ Test 7 enviado')
      }

      else {
        m.reply(`❌ Test "${test}" no existe. Usa 1-7 o "all".`)
      }

      if (tests.length > 1) await new Promise(r => setTimeout(r, 3000))

    } catch (e) {
      console.error(`[testvansnowi] Error en test ${test}:`, e)
      m.reply(`❌ *Test ${test} falló:*\n\`\`\`${e.message}\`\`\``)
    }
  }
}

handler.help = ['testvansnowi [1-7|all]']
handler.tags = ['owner']
handler.command = ['testvansnowi', 'testvans']
handler.owner = true

export default handler
