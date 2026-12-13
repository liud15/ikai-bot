// ═══════════════════════════════════════════════════════════════
// 🧪 METAMSG TEST — Imagen en richResponseMessage
//
//  .meta1  → Foto de perfil de WA (sin encriptar, pps.whatsapp.net)
//  .meta2  → URL pública directa (imgur, Pinterest, etc.)
//  .meta3  → Combo: Rich tabla + Interactive CTA con imagen
// ═══════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'
import fetch from 'node-fetch'

const _B    = await import('baileys')
const _Bail = _B.default ? { ..._B, ..._B.default } : { ..._B }
const generateWAMessageFromContent = _Bail.generateWAMessageFromContent ?? (() => ({}))
const prepareWAMessageMedia = _Bail.prepareWAMessageMedia ?? (async () => ({}))

// URLs de prueba — imágenes directas públicas
const PUBLIC_IMAGES = [
  'https://upload.wikimedia.org/wikipedia/commons/thumb/6/6d/Good_Food_Display_-_NCI_Visuals_Online.jpg/800px-Good_Food_Display_-_NCI_Visuals_Online.jpg',
  'https://i.imgur.com/8RKXAIV.jpeg',
  'https://i.pinimg.com/564x/f7/19/a7/f719a7e1e9a45a80e5c3b47af854f1f5.jpg'
]

// ══════════════════════════════════════════════════════════════

async function sendRich(conn, jid, submessages, quoted) {
  const innerMessage = proto.Message.fromObject({
    richResponseMessage: {
      messageType: 1,
      submessages,
      contextInfo: {
        ...(quoted?.key?.id ? {
          stanzaId: quoted.key.id,
          participant: quoted.key.participant || quoted.key.remoteJid,
          quotedMessage: quoted.message
        } : {}),
        forwardingScore: 1,
        isForwarded: true,
        forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
        forwardOrigin: 1
      }
    }
  })

  const fullMessage = proto.Message.fromObject({
    messageContextInfo: { deviceListMetadata: {}, deviceListMetadataVersion: 2 },
    botForwardedMessage: { message: innerMessage }
  })

  await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}

async function sendInteractiveCTA(conn, jid, { title, body, footer, imageBuffer, buttons }, quoted) {
  const userJid = conn.user?.id || conn.user?.jid
  let headerContent = { title: title || '', hasMediaAttachment: false }

  if (imageBuffer) {
    const prepared = await prepareWAMessageMedia(
      { image: imageBuffer },
      { upload: conn.waUploadToServer }
    )
    headerContent = { ...headerContent, hasMediaAttachment: true, ...prepared }
  }

  const nativeButtons = buttons.map(btn => {
    if (btn.type === 'cta_url') return {
      name: 'cta_url',
      buttonParamsJson: JSON.stringify({ display_text: btn.text, url: btn.url, merchant_url: btn.url })
    }
    if (btn.type === 'quick_reply') return {
      name: 'quick_reply',
      buttonParamsJson: JSON.stringify({ display_text: btn.text, id: btn.id || btn.text })
    }
    return null
  }).filter(Boolean)

  const interactiveMessage = proto.Message.InteractiveMessage.create({
    header: proto.Message.InteractiveMessage.Header.create(headerContent),
    body: proto.Message.InteractiveMessage.Body.create({ text: body || '' }),
    footer: proto.Message.InteractiveMessage.Footer.create({ text: footer || '' }),
    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
      buttons: nativeButtons, messageParamsJson: '{}', messageVersion: 1
    })
  })

  const generated = await generateWAMessageFromContent(
    jid, { interactiveMessage }, { userJid, quoted, upload: conn.waUploadToServer }
  )

  const privacyTs = (Math.floor(Date.now() / 1000) - 77_980_457).toString()
  const isGroup = String(jid).endsWith('@g.us')
  const bizNode = {
    tag: 'biz',
    attrs: { actual_actors: '2', host_storage: '2', privacy_mode_ts: privacyTs },
    content: [
      { tag: 'interactive', attrs: { type: 'native_flow', v: '1' },
        content: [{ tag: 'native_flow', attrs: { v: '9', name: 'mixed' } }] },
      { tag: 'quality_control', attrs: { source_type: 'third_party' } }
    ]
  }
  const botNode = { tag: 'bot', attrs: { biz_bot: '1' } }
  const additionalNodes = isGroup ? [bizNode] : [botNode, bizNode]

  await conn.relayMessage(jid, generated.message, {
    messageId: generated.key.id, additionalNodes
  })
}

// ══════════════════════════════════════════════════════════════
// 🎮 HANDLER
// ══════════════════════════════════════════════════════════════

let handler = async (m, { conn, command }) => {
  const jid = m.chat
  const botName = global.botname || 'IKAIBOT By Liu'

  try {
    // ─────────────────────────────────────────────────────
    // .meta1 — Foto de perfil del bot (URL sin encriptar de pps.whatsapp.net)
    // ─────────────────────────────────────────────────────
    if (command === 'meta1') {
      // Obtener foto de perfil del bot (sin encriptación E2E)
      let profileUrl = ''
      try {
        profileUrl = await conn.profilePictureUrl(conn.user?.jid || conn.user?.id, 'image')
      } catch {
        // Si no tiene foto, intentar con el grupo
        try {
          profileUrl = await conn.profilePictureUrl(jid, 'image')
        } catch {
          profileUrl = ''
        }
      }

      if (!profileUrl) {
        return m.reply('*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`SIN FOTO\`\`\`\n\n> ⊹ No se encontró foto de perfil.\n\n> ˖⁺ _Necesitamos una URL de pps.whatsapp.net_ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*')
      }

      console.log('[meta1] Foto de perfil URL:', profileUrl)

      await sendRich(conn, jid, [
        {
          messageType: 2,
          messageText: `🧪 *Test: Foto de perfil en richResponse*\n\nURL de \`pps.whatsapp.net\` (sin encriptar E2E)`
        },
        {
          messageType: 6, // DYNAMIC
          dynamicMetadata: {
            type: 1,
            version: 1,
            url: profileUrl,
            loopCount: 0
          }
        },
        {
          messageType: 3, // INLINE_IMAGE
          imageMetadata: {
            imageUrl: {
              imagePreviewUrl: profileUrl,
              imageHighResUrl: profileUrl,
              sourceUrl: profileUrl
            },
            imageText: 'Foto de perfil del bot',
            alignment: 2,
            tapLinkUrl: ''
          }
        },
        {
          messageType: 2,
          messageText: `📎 URL: \`${profileUrl.substring(0, 60)}...\``
        }
      ], m)

      return
    }

    // ─────────────────────────────────────────────────────
    // .meta2 — URLs públicas directas (Wikipedia, imgur, Pinterest)
    // ─────────────────────────────────────────────────────
    if (command === 'meta2') {
      const submessages = [
        {
          messageType: 2,
          messageText: `🧪 *Test: URLs públicas directas*\n\nProbando ${PUBLIC_IMAGES.length} fuentes de imagen:`
        }
      ]

      // Probar cada URL pública
      for (let i = 0; i < PUBLIC_IMAGES.length; i++) {
        const url = PUBLIC_IMAGES[i]
        const source = url.includes('wikipedia') ? 'Wikipedia'
          : url.includes('imgur') ? 'Imgur'
          : url.includes('pinimg') ? 'Pinterest'
          : 'Otro'

        submessages.push({
          messageType: 2,
          messageText: `*${i + 1}. ${source}* (DYNAMIC tipo 6):`
        })

        submessages.push({
          messageType: 6,
          dynamicMetadata: {
            type: 1,
            version: 1,
            url: url,
            loopCount: 0
          }
        })
      }

      // También probar INLINE_IMAGE con la primera URL
      submessages.push({
        messageType: 2,
        messageText: '*INLINE_IMAGE (tipo 3) con Wikipedia:*'
      })

      submessages.push({
        messageType: 3,
        imageMetadata: {
          imageUrl: {
            imagePreviewUrl: PUBLIC_IMAGES[0],
            imageHighResUrl: PUBLIC_IMAGES[0],
            sourceUrl: PUBLIC_IMAGES[0]
          },
          imageText: 'Wikipedia test',
          alignment: 2,
          tapLinkUrl: ''
        }
      })

      submessages.push({
        messageType: 2,
        messageText: `_Probando: Wikipedia, Imgur, Pinterest_`
      })

      await sendRich(conn, jid, submessages, m)
      return
    }

    // ─────────────────────────────────────────────────────
    // .meta3 — Combo: Rich tabla + Interactive con imagen + CTA
    // ─────────────────────────────────────────────────────
    if (command === 'meta3') {
      await sendRich(conn, jid, [
        { messageType: 2, messageText: '# 🍬 Meta Message Combo' },
        {
          messageType: 4,
          tableMetadata: {
            title: 'Resultados de Pruebas',
            rows: [
              { items: ['Fuente', 'DYNAMIC', 'INLINE'], isHeading: true },
              { items: ['CDN WA (encriptado)', '⬛ negra', '⬛ negra'], isHeading: false },
              { items: ['pps.whatsapp.net', '🧪 test', '🧪 test'], isHeading: false },
              { items: ['Wikipedia/Imgur', '🧪 test', '🧪 test'], isHeading: false },
              { items: ['InteractiveMsg header', '✅ funciona', 'N/A'], isHeading: false }
            ]
          }
        },
        { messageType: 2, messageText: `_${botName}_` }
      ], m)

      // Interactive con imagen real
      const res = await fetch(PUBLIC_IMAGES[0])
      const imageBuffer = Buffer.from(await res.arrayBuffer())

      await sendInteractiveCTA(conn, jid, {
        title: botName,
        body: '👆 Tabla de resultados arriba\n👇 Esta imagen usa InteractiveMessage (método confirmado):',
        footer: 'richResponse × InteractiveMessage',
        imageBuffer,
        buttons: [
          { type: 'cta_url', text: '🔗 Abrir enlace', url: 'https://github.com' },
          { type: 'quick_reply', text: '📋 Menú', id: '.menu' },
          { type: 'quick_reply', text: '🏆 Ranking', id: '.top coins' }
        ]
      }, m)

      return
    }

    // ─────────────────────────────────────────────────────
    // .meta4 — Test de resaltado / highlight amarillo con markdown
    // ─────────────────────────────────────────────────────
    if (command === 'meta4') {
      // Cada submessage se renderiza por separado, así probamos cada uno
      await sendRich(conn, jid, [
        { messageType: 2, messageText: '# 🟡 Markdown Avanzado Test' },

        // GitHub-style alerts (suelen renderizarse con fondos de color)
        { messageType: 2, messageText: '> [!NOTE]\n> Esto es una nota informativa' },
        { messageType: 2, messageText: '> [!TIP]\n> Esto es un tip / consejo' },
        { messageType: 2, messageText: '> [!WARNING]\n> Esto es una advertencia amarilla' },
        { messageType: 2, messageText: '> [!CAUTION]\n> Esto es una precaución roja' },
        { messageType: 2, messageText: '> [!IMPORTANT]\n> Esto es importante púrpura' },

        // Niveles de heading
        { messageType: 2, messageText: '# Heading 1\n## Heading 2\n### Heading 3\n#### Heading 4' },

        // Blockquote simple
        { messageType: 2, messageText: '> Blockquote simple\n> Segunda línea' },

        // Listas
        { messageType: 2, messageText: '- [ ] Tarea pendiente\n- [x] Tarea completada\n- [ ] Otra pendiente' },

        // Regla horizontal
        { messageType: 2, messageText: 'Antes de la línea\n\n---\n\nDespués de la línea' },

        // Tabla markdown
        { messageType: 2, messageText: '| Col A | Col B |\n|-------|-------|\n| dato1 | dato2 |\n| dato3 | dato4 |' },

        // Links y formatos
        { messageType: 2, messageText: '**Bold** _Italic_ ~~Tachado~~ `code` [Link](https://google.com)' },

        // Footnote
        { messageType: 2, messageText: 'Texto con nota[^1]\n\n[^1]: Esta es la nota al pie' },

        // Definition list
        { messageType: 2, messageText: 'Término\n: Definición del término\n\nOtro término\n: Otra definición' },

        { messageType: 2, messageText: `_${botName} • Markdown Test_` }
      ], m)
      return
    }

  } catch (err) {
    console.error(`[${command}] ❌ Error:`, err)
    await conn.sendMessage(jid, {
      text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR GENERAL\`\`\`\n\n> ⊹ Error en ${command}:\n> ▸ \`${err.message || err}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    }, { quoted: m })
  }
}

handler.help = [
  'meta1 → Foto de perfil WA (pps.whatsapp.net)',
  'meta2 → URLs públicas (Wikipedia, Imgur, Pinterest)',
  'meta3 → Combo: tabla + Interactive con imagen + CTA',
  'meta4 → Test de resaltado amarillo / highlight markdown'
]
handler.tags = ['testeo']
handler.command = /^(meta[1-4])$/i

handler.group = true

export default handler
