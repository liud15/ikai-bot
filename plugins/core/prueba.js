import fetch from 'node-fetch'
import { readFileSync } from 'fs'
import { fileURLToPath } from 'url'
import { dirname, join } from 'path'
import { sendMetaAiHtml } from '../../lib/meta-ai-html.js'
import { A2UIBuilder } from '../../lib/a2ui.js'
import { sendA2UIMessage } from '../../lib/simple.js'

const __dirname = dirname(fileURLToPath(import.meta.url))
const PERFIL_PATH = join(__dirname, '..', '..', 'src', 'perfil.png')
const PERFIL_PATH_ALT = join(__dirname, '..', 'src', 'perfil.png')

const _B = await import('baileys')
const _Bail = _B.default ? { ..._B, ..._B.default } : { ..._B }
const prepareWAMessageMedia = _Bail.prepareWAMessageMedia ?? (async () => ({}))
const proto = _Bail.proto

const CHANNEL_URL = 'https://whatsapp.com/channel/0029VanqAhL05MUoQ1IIhT2I'

function buildBizNativeFlowNodes(isGroup = true) {
  const bizNode = {
    tag: 'biz',
    attrs: {},
    content: [
      {
        tag: 'interactive',
        attrs: { type: 'native_flow', v: '1' },
        content: [
          {
            tag: 'native_flow',
            attrs: { v: '9', name: 'mixed' },
          },
        ],
      },
    ],
  }
  return isGroup ? [bizNode] : [{ tag: 'bot', attrs: { biz_bot: '1' } }, bizNode]
}

// ── Obtener imagen para la cabecera productImage / carousel ───────────────
async function getTestImage(conn, userJid) {
  try {
    const ppUrl = await conn.profilePictureUrl(userJid, 'image')
    if (ppUrl) {
      const res = await fetch(ppUrl)
      if (res.ok) return Buffer.from(await res.arrayBuffer())
    }
  } catch {}

  for (const p of [PERFIL_PATH, PERFIL_PATH_ALT]) {
    try {
      return readFileSync(p)
    } catch {}
  }

  try {
    const res = await fetch('https://i.imgur.com/8RKXAIV.jpeg')
    return Buffer.from(await res.arrayBuffer())
  } catch {
    return null
  }
}

// ── Motor de envío RT25 (productImage + NativeFlow Mixed) ─────────────────
async function sendRT25Test(conn, m, { title, bodyText, footerText, buttons, messageParamsJson }) {
  const sender = m.sender || m.key?.participant || m.chat
  const imageBuffer = await getTestImage(conn, sender)

  if (!imageBuffer) {
    return conn.reply(m.chat, '❌ No se pudo cargar ninguna imagen para armar el productMessage.', m)
  }

  const prepared = await prepareWAMessageMedia(
    { image: imageBuffer },
    { upload: conn.waUploadToServer }
  )
  const imgMsg = prepared.imageMessage

  if (!imgMsg) {
    return conn.reply(m.chat, '❌ Falló la subida de imagen al servidor de WhatsApp.', m)
  }

  const payload = {
    interactiveMessage: {
      header: {
        hasMediaAttachment: true,
        productMessage: {
          product: {
            productImage: {
              url: imgMsg.url,
              mimetype: imgMsg.mimetype || 'image/jpeg',
              fileSha256: imgMsg.fileSha256,
              fileLength: String(imgMsg.fileLength),
              height: imgMsg.height || 500,
              width: imgMsg.width || 500,
              mediaKey: imgMsg.mediaKey,
              fileEncSha256: imgMsg.fileEncSha256,
              directPath: imgMsg.directPath,
              mediaKeyTimestamp: String(imgMsg.mediaKeyTimestamp || Math.floor(Date.now() / 1000)),
              jpegThumbnail: imgMsg.jpegThumbnail || '',
            },
            title: title || '🧪 LABORATORIO NATIVE FLOW',
            description: 'Test de ParamsJson',
            currencyCode: 'USD',
            retailerId: 'IKAI-LAB-01',
            url: CHANNEL_URL,
            productImageCount: 1,
          },
          businessOwnerJid: '0@s.whatsapp.net',
        },
      },
      body: {
        text: bodyText,
      },
      footer: {
        text: footerText || `_© ${global.botname || 'IKAI BOT MD By Liu'}_`,
      },
      nativeFlowMessage: {
        buttons,
        ...(messageParamsJson ? { messageParamsJson } : {}),
      },
      contextInfo: {
        stanzaId: m.key?.id || '',
        participant: m.key?.participant || m.sender || m.chat,
        quotedMessage: m.message || {},
        mentionedJid: [sender],
      },
    },
  }

  const isGroup = String(m.chat || '').endsWith('@g.us')
  await conn.relayMessage(m.chat, payload, {
    additionalNodes: buildBizNativeFlowNodes(isGroup),
  })
}

// ── Motor de envío de Carrusel Nativo (InteractiveMessage.carouselMessage) ─
async function sendCarouselTest(conn, m, { bodyText, footerText, cardSpecs }) {
  const sender = m.sender || m.key?.participant || m.chat
  const imageBuffer = await getTestImage(conn, sender)
  if (!imageBuffer) {
    return conn.reply(m.chat, '❌ No se pudo cargar imagen para armar las tarjetas del carrusel.', m)
  }

  const prepared = await prepareWAMessageMedia(
    { image: imageBuffer },
    { upload: conn.waUploadToServer }
  )
  if (!prepared?.imageMessage) {
    return conn.reply(m.chat, '❌ Falló la subida de imagen para el carrusel.', m)
  }

  const cards = cardSpecs.map((spec) => proto.Message.InteractiveMessage.fromObject({
    header: proto.Message.InteractiveMessage.Header.fromObject({
      title: spec.title,
      subtitle: spec.subtitle || '',
      hasMediaAttachment: true,
      imageMessage: prepared.imageMessage,
    }),
    body: proto.Message.InteractiveMessage.Body.fromObject({
      text: spec.body,
    }),
    footer: proto.Message.InteractiveMessage.Footer.fromObject({
      text: spec.footer || 'IKAI Lab',
    }),
    nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.fromObject({
      buttons: spec.buttons,
      messageVersion: 1,
    }),
  }))

  const interactiveMessage = proto.Message.InteractiveMessage.fromObject({
    header: proto.Message.InteractiveMessage.Header.fromObject({
      hasMediaAttachment: false,
    }),
    body: proto.Message.InteractiveMessage.Body.fromObject({
      text: bodyText,
    }),
    footer: proto.Message.InteractiveMessage.Footer.fromObject({
      text: footerText || `_© ${global.botname || 'IKAI BOT MD By Liu'}_`,
    }),
    carouselMessage: proto.Message.InteractiveMessage.CarouselMessage.fromObject({
      cards,
      carouselCardType: proto.Message.InteractiveMessage.CarouselMessage.CarouselCardType?.HSCROLL_CARDS ?? 1,
      messageVersion: 1,
    }),
    contextInfo: {
      stanzaId: m.key?.id || '',
      participant: m.key?.participant || m.sender || m.chat,
      quotedMessage: m.message || {},
      mentionedJid: [sender],
    },
  })

  const isGroup = String(m.chat || '').endsWith('@g.us')
  await conn.relayMessage(m.chat, { interactiveMessage }, {
    additionalNodes: buildBizNativeFlowNodes(isGroup),
  })
}

function buildBottomSheetJson(listTitle, buttonTitle, totalActionButtons, inThreadLimit = 1) {
  const divider_indices = []
  for (let i = 1; i <= totalActionButtons; i++) divider_indices.push(i)
  return JSON.stringify({
    bottom_sheet: {
      in_thread_buttons_limit: inThreadLimit,
      divider_indices,
      list_title: listTitle,
      button_title: buttonTitle,
    },
  })
}

// ── Handler Principal del Plugin ──────────────────────────────────────────
let handler = async (m, { conn, args, usedPrefix, command }) => {
  const mode = (args[0] || '').toLowerCase()
  const sub = (args[1] || '').toLowerCase()

  // Menú de ayuda si no especifica modo
  if (!['1', '2', '3', '4', '5', '6', '7', '8'].includes(mode)) {
    const helpText = [
      `🧪 *LABORATORIO DE BOTONES (ParamsJson)*`,
      ``,
      `Selecciona el modo que deseas testear:`,
      ``,
      `⭔ *${usedPrefix + command} 1* — _Bottom Sheet (Copy, Call, URL, Location, QuickReply)_`,
      `⭔ *${usedPrefix + command} 2* — _Lista single_select (Secciones y highlight_label)_`,
      `⭔ *${usedPrefix + command} 3* — _Sistema (WebView, Recordatorio, Dirección, Disabled)_`,
      `⭔ *${usedPrefix + command} 4* — _Límite Híbrido (2 visibles + Más opciones)_`,
      `⭔ *${usedPrefix + command} 5 [a|b|c|d]* — _Contacto & Permisos (el de tu captura + Call Permission)_`,
      `⭔ *${usedPrefix + command} 6 [a|b|c|d|e]* — _Comercio (Catálogo, MPM, Orden y Pagos)_`,
      `⭔ *${usedPrefix + command} 7 [a|b|c|d|e]* — _Flows, URL, Modal HTML & A2UI Bloks_`,
      `⭔ *${usedPrefix + command} 8* — _Carrusel Nativo Horizontal (carouselMessage)_`,
    ].join('\n')

    return sendRT25Test(conn, m, {
      title: '🧪 PANEL DE PRUEBAS RT25',
      bodyText: helpText,
      buttons: [
        {
          name: 'single_select',
          buttonParamsJson: JSON.stringify({
            title: '🔬 Elegir Test',
            sections: [
              {
                title: 'Modos Básicos (1 - 4)',
                highlight_label: 'RT25',
                rows: [
                  { header: 'Modo 1', title: 'Bandeja Mixta (Bottom Sheet)', description: 'Copy, Call, URL, Location y Reply', id: `${usedPrefix + command} 1` },
                  { header: 'Modo 2', title: 'Lista de Secciones', description: 'Menú categorizado con single_select', id: `${usedPrefix + command} 2` },
                  { header: 'Modo 3', title: 'Utilidades de Sistema', description: 'WebView, Reminder, Address y Disabled', id: `${usedPrefix + command} 3` },
                  { header: 'Modo 4', title: 'Botones Mixtos Expuestos', description: '2 botones visibles + resto en bandeja', id: `${usedPrefix + command} 4` },
                ],
              },
              {
                title: 'Nuevos Botones Nativos (5 - 8)',
                highlight_label: 'Nuevo',
                rows: [
                  { header: 'Modo 5', title: 'Contacto y Permisos', description: 'request_contact_info, share_phone_number, call_permission', id: `${usedPrefix + command} 5` },
                  { header: 'Modo 6', title: 'Comercio y Pagos', description: 'cta_catalog, mpm, order_details, review_and_pay, payment_info', id: `${usedPrefix + command} 6` },
                  { header: 'Modo 7', title: 'Flows, URL, Modal HTML y A2UI', description: 'galaxy_message (navigate/data_exchange), cta_url, Modal HTML y Bloks', id: `${usedPrefix + command} 7` },
                  { header: 'Modo 8', title: 'Carrusel Horizontal', description: 'carouselMessage con tarjetas interactivas', id: `${usedPrefix + command} 8` },
                ],
              },
            ],
          }),
        },
      ],
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 1: BOTTOM SHEET MIXTO (Todos los botones de acción principales)
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '1') {
    const buttons = [
      {
        name: 'single_select',
        buttonParamsJson: '{"has_multiple_buttons":true}',
      },
      {
        name: 'cta_copy',
        buttonParamsJson: JSON.stringify({
          display_text: '📋 Copiar Token VIP',
          id: 'copy_token_test',
          copy_code: 'IKAI-BOT-2026-PRO',
        }),
      },
      {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: '📢 Canal Oficial',
          url: CHANNEL_URL,
          merchant_url: CHANNEL_URL,
          consented_users_url: CHANNEL_URL,
          icon: 'PROMOTION',
        }),
      },
      {
        name: 'cta_call',
        buttonParamsJson: JSON.stringify({
          display_text: '📞 Llamar Soporte',
          phone_number: '+51999999999',
        }),
      },
      {
        name: 'send_location',
        buttonParamsJson: JSON.stringify({
          display_text: '📍 Enviar Ubicación',
        }),
      },
      {
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
          display_text: '⚡ Probar Modo 2',
          id: `${usedPrefix + command} 2`,
        }),
      },
    ]

    return sendRT25Test(conn, m, {
      title: '🧪 TEST 1: BOTTOM SHEET',
      bodyText: [
        `✅ *Modo 1 Activado: Bandeja Mixta*`,
        ``,
        `Aquí tienes *5 tipos de botones distintos* empaquetados dentro de un \`bottom_sheet\`:`,
        `• \`cta_copy\` (Copia texto al portapapeles)`,
        `• \`cta_url\` (Abre URL con \`consented_users_url\`)`,
        `• \`cta_call\` (Abre marcador telefónico)`,
        `• \`send_location\` (Solicita GPS nativo)`,
        `• \`quick_reply\` (Ejecuta comando por ID)`,
      ].join('\n'),
      buttons,
      messageParamsJson: buildBottomSheetJson('🛠️ Acciones Disponibles', '📂 Abrir Opciones (Modo 1)', 5, 1),
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 2: SINGLE_SELECT CLÁSICO (Secciones, headers y highlight_label)
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '2') {
    const buttons = [
      {
        name: 'single_select',
        buttonParamsJson: JSON.stringify({
          title: '📋 Ver Categorías',
          sections: [
            {
              title: '⚡ Pruebas de Laboratorio',
              highlight_label: 'Nuevo',
              rows: [
                {
                  header: '📦 Bandeja Inferior',
                  title: 'Ir al Modo 1',
                  description: 'Prueba botones de copiar, llamar y ubicación',
                  id: `${usedPrefix + command} 1`,
                },
                {
                  header: '🧰 Funciones Avanzadas',
                  title: 'Ir al Modo 3',
                  description: 'Prueba WebView, recordatorios y botones grises',
                  id: `${usedPrefix + command} 3`,
                },
                {
                  header: '🪪 Contacto & Permisos',
                  title: 'Ir al Modo 5',
                  description: 'Prueba request_contact_info y call_permission_request',
                  id: `${usedPrefix + command} 5`,
                },
              ],
            },
            {
              title: '🤖 Comandos de IKAI BOT',
              highlight_label: 'Frecuente',
              rows: [
                {
                  header: '📜 Menú General',
                  title: 'Abrir Menú Principal',
                  description: 'Ejecuta el comando .menu en el chat',
                  id: `${usedPrefix}menu`,
                },
                {
                  header: '📡 Latencia',
                  title: 'Verificar Ping',
                  description: 'Comprueba la velocidad de respuesta',
                  id: `${usedPrefix}ping`,
                },
              ],
            },
          ],
        }),
      },
      {
        name: 'cta_copy',
        buttonParamsJson: JSON.stringify({
          display_text: '📋 Copiar Comando',
          id: 'copy_cmd',
          copy_code: `${usedPrefix + command} 5`,
        }),
      },
    ]

    return sendRT25Test(conn, m, {
      title: '🧪 TEST 2: SINGLE SELECT',
      bodyText: [
        `✅ *Modo 2 Activado: Lista de Secciones*`,
        ``,
        `Este formato no usa \`bottom_sheet\`, sino el payload completo de \`single_select\` combinado con un botón \`cta_copy\` debajo.`,
        ``,
        `Observa cómo se ven los \`highlight_label\` (*Nuevo* / *Frecuente*) y los \`header\` de cada fila.`,
      ].join('\n'),
      buttons,
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 3: BOTONES DE SISTEMA Y PROPIEDADES OCULTAS (WebView, Disabled, etc.)
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '3') {
    const buttons = [
      {
        name: 'single_select',
        buttonParamsJson: '{"has_multiple_buttons":true}',
      },
      {
        name: 'open_webview',
        buttonParamsJson: JSON.stringify({
          title: '🌐 Abrir WebView Interno',
          link: {
            in_app_webview: true,
            url: CHANNEL_URL,
          },
        }),
      },
      {
        name: 'cta_reminder',
        buttonParamsJson: JSON.stringify({
          display_text: '⏰ Crear Recordatorio',
          id: 'reminder_test_01',
        }),
      },
      {
        name: 'address_message',
        buttonParamsJson: JSON.stringify({
          display_text: '🏠 Formulario de Dirección',
          values: {},
        }),
      },
      {
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
          display_text: '🔒 Función Bloqueada (Disabled)',
          id: 'disabled_btn',
          disabled: true,
        }),
      },
    ]

    return sendRT25Test(conn, m, {
      title: '🧪 TEST 3: SISTEMA / WEBVIEW',
      bodyText: [
        `✅ *Modo 3 Activado: Utilidades de Sistema*`,
        ``,
        `Aquí probamos botones especiales del cliente de WhatsApp:`,
        `• \`open_webview\` (Navegador integrado en la app)`,
        `• \`cta_reminder\` (Alerta nativa)`,
        `• \`address_message\` (Formulario postal nativo)`,
        `• \`disabled: true\` (Botón deshabilitado en gris)`,
        ``,
        `> ⚠️ _Nota: Algunos de estos dependen de la versión de WhatsApp en Android o iOS._`,
      ].join('\n'),
      buttons,
      messageParamsJson: buildBottomSheetJson('⚙️ Funciones Experimentales', '🧪 Ver Experimentales (Modo 3)', 4, 1),
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 4: LÍMITE DE BOTONES EN HILO (in_thread_buttons_limit: 2)
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '4') {
    const buttons = [
      {
        name: 'single_select',
        buttonParamsJson: '{"has_multiple_buttons":true}',
      },
      {
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
          display_text: '⚡ Botón Visible 1',
          id: `${usedPrefix + command} 1`,
        }),
      },
      {
        name: 'cta_copy',
        buttonParamsJson: JSON.stringify({
          display_text: '📋 Botón Visible 2 (Copiar)',
          id: 'copy_vis_2',
          copy_code: 'VISIBLE-OUTSIDE-SHEET',
        }),
      },
      {
        name: 'cta_url',
        buttonParamsJson: JSON.stringify({
          display_text: '📢 Oculto en Bandeja 1 (URL)',
          url: CHANNEL_URL,
          merchant_url: CHANNEL_URL,
        }),
      },
      {
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
          display_text: '🔄 Volver al Inicio',
          id: `${usedPrefix + command}`,
        }),
      },
    ]

    return sendRT25Test(conn, m, {
      title: '🧪 TEST 4: LAYOUT HÍBRIDO',
      bodyText: [
        `✅ *Modo 4 Activado: \`in_thread_buttons_limit: 2\`*`,
        ``,
        `Observa cómo cambia el diseño del mensaje al ajustar \`messageParamsJson\`.`,
        `Los primeros botones aparecen fuera de la bandeja para acceso rápido y el resto se agrupa dentro del botón *➕ Más opciones*.`,
      ].join('\n'),
      buttons,
      messageParamsJson: buildBottomSheetJson('Opciones Extra', '➕ Más opciones', 4, 2),
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 5: SOLICITUD DE CONTACTO, TELÉFONO, LLAMADAS Y RECORDATORIO
  //         (La misma familia nativa del botón "Compartir info. de contacto")
  //         Submodos: a | b | c | d para aislar cada botón individualmente
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '5') {
    const variants = {
      a: {
        name: 'request_contact_info',
        desc: '`request_contact_info` — Prompt nativo *"Compartir info. de contacto"* (estilo Cloud API / Usernames)',
        btn: {
          name: 'request_contact_info',
          buttonParamsJson: '{}',
        },
      },
      b: {
        name: 'share_phone_number',
        desc: '`share_phone_number` — Prompt nativo para compartir número telefónico (variante NativeFlow)',
        btn: {
          name: 'share_phone_number',
          buttonParamsJson: JSON.stringify({
            display_text: '📱 Compartir info. de contacto',
          }),
        },
      },
      c: {
        name: 'call_permission_request',
        desc: '`call_permission_request` — Solicita permiso nativo para realizar llamadas de WhatsApp',
        btn: {
          name: 'call_permission_request',
          buttonParamsJson: JSON.stringify({
            display_text: '📞 Permitir llamadas',
          }),
        },
      },
      d: {
        name: 'cta_cancel_reminder',
        desc: '`cta_cancel_reminder` — Cancela un recordatorio previamente creado con `cta_reminder`',
        btn: {
          name: 'cta_cancel_reminder',
          buttonParamsJson: JSON.stringify({
            display_text: '🔕 Cancelar Recordatorio',
            id: 'reminder_test_01',
          }),
        },
      },
    }

    if (variants[sub]) {
      const v = variants[sub]
      return sendRT25Test(conn, m, {
        title: `🧪 TEST 5.${sub.toUpperCase()}: ${v.name}`,
        bodyText: [
          `✅ *Modo 5.${sub.toUpperCase()} (Botón Aislado)*`,
          ``,
          `Puedes enviarme tu información o confirmar la acción usando el botón nativo de abajo:`,
          `• ${v.desc}`,
          ``,
          `> 💡 _Aislado para probar si tu cliente WhatsApp lo renderiza directamente sin \`bottom_sheet\`._`,
        ].join('\n'),
        buttons: [v.btn],
      })
    }

    const actionButtons = [variants.a.btn, variants.b.btn, variants.c.btn, variants.d.btn]
    return sendRT25Test(conn, m, {
      title: '🧪 TEST 5: CONTACTO & PERMISOS',
      bodyText: [
        `✅ *Modo 5 Activado: Prompts Nativos de Usuario*`,
        ``,
        `Incluye la familia exacta del botón *"Compartir info. de contacto"* de tu imagen:`,
        `• *a)* \`request_contact_info\``,
        `• *b)* \`share_phone_number\``,
        `• *c)* \`call_permission_request\``,
        `• *d)* \`cta_cancel_reminder\``,
        ``,
        `> 💡 _Si alguno bloquea la bandeja, pruébalo aislado con:_ \`${usedPrefix + command} 5 a\`, \`5 b\`, \`5 c\` o \`5 d\``,
      ].join('\n'),
      buttons: [
        { name: 'single_select', buttonParamsJson: '{"has_multiple_buttons":true}' },
        ...actionButtons,
      ],
      messageParamsJson: buildBottomSheetJson('🪪 Contacto y Permisos', '🪪 Ver Prompts Nativos (Modo 5)', actionButtons.length, 1),
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 6: COMERCIO, CATÁLOGO Y PAGOS (cta_catalog, mpm, order_details, review_and_pay, payment_info)
  //         Submodos: a | b | c | d | e para probar por separado
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '6') {
    const ownerNumber = String(m.sender || '51999999999').split('@')[0].replace(/\D/g, '') || '51999999999'
    const variants = {
      a: {
        name: 'cta_catalog',
        desc: '`cta_catalog` — Abre el catálogo comercial de un número Business',
        btn: {
          name: 'cta_catalog',
          buttonParamsJson: JSON.stringify({
            business_phone_number: ownerNumber,
          }),
        },
      },
      b: {
        name: 'mpm',
        desc: '`mpm` — *Multi-Product Message* (catálogo interactivo multiproduto)',
        btn: {
          name: 'mpm',
          buttonParamsJson: JSON.stringify({
            product_id: 'IKAI-PROD-01',
            business_phone_number: ownerNumber,
          }),
        },
      },
      c: {
        name: 'order_details',
        desc: '`order_details` — Muestra tarjeta nativa con desglose de pedido',
        btn: {
          name: 'order_details',
          buttonParamsJson: JSON.stringify({
            reference_id: 'ORD-IKAI-2026',
            type: 'digital-goods',
            payment_type: 'upi',
            currency: 'USD',
            total_amount: { value: 1500, offset: 100 },
            order: {
              status: 'pending',
              items: [
                {
                  retailer_id: 'IKAI-PRO-01',
                  name: 'Membresía VIP Lab',
                  amount: { value: 1500, offset: 100 },
                  quantity: 1,
                },
              ],
              subtotal: { value: 1500, offset: 100 },
            },
          }),
        },
      },
      d: {
        name: 'review_and_pay',
        desc: '`review_and_pay` — Botón nativo *"Revisar y pagar"* de checkout',
        btn: {
          name: 'review_and_pay',
          buttonParamsJson: JSON.stringify({
            currency: 'USD',
            reference_id: 'PAY-IKAI-2026',
            total_amount: { value: '1500', offset: '100' },
            payment_configuration: 'ikai_test_cfg',
            payment_type: 'digital_wallet',
          }),
        },
      },
      e: {
        name: 'payment_info',
        desc: '`payment_info` — Configura o muestra método de pago nativo (PIX / Gateway)',
        btn: {
          name: 'payment_info',
          buttonParamsJson: JSON.stringify({
            payment_settings: [
              {
                type: 'pix_static_code',
                pix_static_code: {
                  merchant_name: 'IKAI LAB',
                  key: 'test@ikai.bot',
                  key_type: 'EMAIL',
                },
              },
            ],
          }),
        },
      },
    }

    if (variants[sub]) {
      const v = variants[sub]
      return sendRT25Test(conn, m, {
        title: `🧪 TEST 6.${sub.toUpperCase()}: ${v.name}`,
        bodyText: [
          `✅ *Modo 6.${sub.toUpperCase()} (Comercio Aislado)*`,
          ``,
          `• ${v.desc}`,
          ``,
          `> ⚠️ _Nota: Algunos botones de comercio/pago solo abren flujo completo si la cuenta remitente o receptora pertenece a una región/WABA habilitada._`,
        ].join('\n'),
        buttons: [v.btn],
      })
    }

    const actionButtons = [variants.a.btn, variants.b.btn, variants.c.btn, variants.d.btn, variants.e.btn]
    return sendRT25Test(conn, m, {
      title: '🧪 TEST 6: COMERCIO & PAGOS',
      bodyText: [
        `✅ *Modo 6 Activado: Catálogos y Pagos Nativos*`,
        ``,
        `• *a)* \`cta_catalog\` (Catálogo del negocio)`,
        `• *b)* \`mpm\` (Multi-Product Message)`,
        `• *c)* \`order_details\` (Detalles del pedido)`,
        `• *d)* \`review_and_pay\` (Checkout / Pagar)`,
        `• *e)* \`payment_info\` (Datos de pago / PIX)`,
        ``,
        `> 💡 _Para probar uno solo sin bandeja:_ \`${usedPrefix + command} 6 a|b|c|d|e\``,
      ].join('\n'),
      buttons: [
        { name: 'single_select', buttonParamsJson: '{"has_multiple_buttons":true}' },
        ...actionButtons,
      ],
      messageParamsJson: buildBottomSheetJson('🛒 Comercio Native Flow', '🛒 Ver Comercio y Pagos (Modo 6)', actionButtons.length, 1),
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 7: WHATSAPP FLOWS (galaxy_message / flow) + ALTERNATIVAS QUE SÍ RENDERIZAN UI
  //         Submodos:
  //           a [flow_id] [screen] [draft|published] -> galaxy_message (navigate)
  //           b [flow_id] [screen] [draft|published] -> galaxy_message (data_exchange / draft; name:'flow' lo oculta Android)
  //           c [https://url]                        -> cta_url (HTTPS real; open_webview externo lo oculta Android)
  //           d                                      -> Modal HTML nativo (FOAIDNixelButtonSheets)
  //           e                                      -> Meta Bloks A2UI (bloksWidget)
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '7') {
    const customFlowId = args[2] && /^\d{5,}$/.test(args[2]) ? args[2] : '123456789012345'
    const isCustomFlowId = customFlowId !== '123456789012345'
    const customScreen = args[3] || 'WELCOME_SCREEN'
    const customFlowMode = ['draft', 'published'].includes((args[4] || '').toLowerCase())
      ? args[4].toLowerCase()
      : 'published'
    const flowToken = `ikai_flow_${Date.now()}`
    const flowActionPayload = {
      screen: customScreen,
      data: {
        bot: global.botname || 'IKAI BOT MD',
        sender: m.sender || m.chat,
        title: 'Laboratorio Native Flow 7.A',
        subtitle: 'Payload de prueba con metadata completa',
        items: ['Opción 1', 'Opción 2', 'Opción 3'],
        tested_at: new Date().toISOString(),
      },
    }
    const flowMetadata = {
      flow_json_version: '6.0',
      data_api_protocol: 'v2',
      data_api_version: 'v2',
      flow_name: 'IKAI_Lab_Flow',
      categories: ['OTHER'],
    }

    const customWebUrl = args[2] && /^https?:\/\//i.test(args[2])
      ? args[2]
      : 'https://es.m.wikipedia.org/wiki/WhatsApp'

    const flowVariants = {
      a: {
        name: 'galaxy_message',
        desc: '`galaxy_message` — Nombre interno en WAProto para **WhatsApp Flows** multipantalla',
        btn: {
          name: 'galaxy_message',
          buttonParamsJson: JSON.stringify({
            mode: customFlowMode,
            flow_message_version: '3',
            flow_token: flowToken,
            flow_id: customFlowId,
            flow_cta: '📝 Abrir Flow (galaxy)',
            flow_action: 'navigate',
            flow_action_payload: flowActionPayload,
            flow_metadata: flowMetadata,
          }),
        },
      },
      b: {
        name: 'galaxy_message (data_exchange)',
        desc: '`galaxy_message` (`data_exchange`) — El alias REST `name: "flow"` es ignorado en protobuf E2E; Android exige `galaxy_message`',
        btn: {
          name: 'galaxy_message',
          buttonParamsJson: JSON.stringify({
            mode: ['draft', 'published'].includes((args[4] || '').toLowerCase()) ? args[4].toLowerCase() : 'draft',
            flow_message_version: '3',
            flow_token: `${flowToken}_v2`,
            flow_id: customFlowId,
            flow_cta: '🚀 Abrir Flow (data_exchange)',
            flow_action: 'data_exchange',
            flow_action_payload: flowActionPayload,
            flow_metadata: flowMetadata,
          }),
        },
      },
      c: {
        name: 'cta_url',
        desc: '`cta_url` — Abre una URL HTTPS real (`open_webview` aislado con URL externa es bloqueado/ocultado por WhatsApp Android)',
        btn: {
          name: 'cta_url',
          buttonParamsJson: JSON.stringify({
            display_text: '🌐 Abrir URL HTTPS',
            url: customWebUrl,
            merchant_url: customWebUrl,
          }),
        },
      },
    }

    // 7.d: Modal Bottom-Sheet HTML real mediante unifiedResponse (sin flow_id de Meta)
    if (sub === 'd') {
      const senderLabel = (m.pushName || (m.sender || '').split('@')[0] || 'Usuario').replace(/[<>&"]/g, '')
      const htmlPayload = `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<style>
  * { box-sizing: border-box; font-family: system-ui, -apple-system, sans-serif; }
  body { margin: 0; padding: 18px; background: #0b141a; color: #e9edef; }
  .card { background: #111b21; border: 1px solid #222e35; border-radius: 16px; padding: 18px; max-width: 460px; margin: 0 auto; }
  .tag { display: inline-block; font-size: 11px; font-weight: 700; color: #00a884; background: rgba(0,168,132,.14); padding: 4px 10px; border-radius: 999px; margin-bottom: 10px; }
  h1 { font-size: 19px; margin: 0 0 8px; }
  p { font-size: 13.5px; color: #aebac1; line-height: 1.45; margin: 0 0 14px; }
  .row { display: flex; justify-content: space-between; font-size: 13px; padding: 8px 0; border-top: 1px solid #222e35; }
  .row strong { color: #d1d7db; }
  .field { margin-top: 14px; }
  label { display: block; font-size: 12px; color: #8696a0; margin-bottom: 6px; }
  select, input { width: 100%; padding: 10px 12px; border-radius: 10px; border: 1px solid #2a3942; background: #202c33; color: #e9edef; font-size: 14px; }
  .btn { width: 100%; margin-top: 12px; padding: 12px; border: 0; border-radius: 10px; background: #00a884; color: #0b141a; font-weight: 700; font-size: 14px; cursor: pointer; }
  .out { margin-top: 12px; padding: 10px 12px; border-radius: 10px; background: #182229; font-size: 13px; color: #7ae3c8; display: none; }
</style>
</head>
<body>
  <div class="card">
    <div class="tag">MODO 7.D · FOAIDNixelButtonSheets + HTML</div>
    <h1>Panel Interactivo Local</h1>
    <p>Este apartado modal funciona sin <code>flow_id</code> de Meta Business, usando <code>unifiedResponse</code>.</p>
    <div class="row"><span>Usuario</span><strong>${senderLabel}</strong></div>
    <div class="row"><span>Motor</span><strong>GenAIaeacdsnwHtmlPrimitive</strong></div>
    <div class="row"><span>Estado</span><strong>Renderizado local ✓</strong></div>
    <div class="field">
      <label for="opt">Elige una opción de prueba</label>
      <select id="opt">
        <option value="perfil">Ver resumen de cuenta</option>
        <option value="descarga">Configurar descarga HD</option>
        <option value="menu">Explorar comandos interactivos</option>
      </select>
    </div>
    <button class="btn" onclick="probar()">Probar acción en el modal</button>
    <div class="out" id="out"></div>
  </div>
  <script>
    let clicks = 0;
    function probar() {
      clicks++;
      const v = document.getElementById('opt').value;
      const out = document.getElementById('out');
      out.style.display = 'block';
      out.textContent = '✓ Selección: "' + v + '" (clics: ' + clicks + ')';
    }
  </script>
</body>
</html>`

      return sendMetaAiHtml(conn, m.chat, {
        id: `lab7d-${Date.now()}`,
        title: 'IKAI Flow HTML Modal (7.D)',
        subtitle: [
          `✅ *Modo 7.D: Modal Sheet HTML Nativo*`,
          ``,
          `A diferencia de \`galaxy_message\` (que exige un \`flow_id\` registrado en Meta Business), este botón abre una *hoja modal real dentro de WhatsApp* con HTML/CSS/JS propio.`,
        ].join('\n'),
        buttonText: '✨ Abrir Modal Interactivo (7.D)',
        tabHeader: '🧪 IKAI Modal Interactivo (7.D)',
        htmlPayload,
        sourceTitle: 'IKAI Lab · UnifiedResponse HTML',
      })
    }

    // 7.e: Meta Bloks / A2UI Declarativo Nativo (bloksWidget, sin flow_id de Meta)
    if (sub === 'e') {
      let thumbBuffer = null
      for (const p of [join(__dirname, '..', '..', 'src', 'a2ui_thumb.jpg'), join(__dirname, '..', 'src', 'a2ui_thumb.jpg')]) {
        try {
          const buf = readFileSync(p)
          if (buf.length <= 64 * 1024) {
            thumbBuffer = buf
            break
          }
        } catch {}
      }
      const a2ui = new A2UIBuilder()
        .text('t_head', '🧩 Vista Nativa Meta Bloks (A2UI)', 'h2')
        .divider('d_1', 'horizontal')
        .text('t_desc', 'Renderiza tarjetas, textos, divisores y botones nativos sin requerir Meta Business Flow ID.', 'body')
        .text('t_row1', `• Pantalla: ${customScreen} | Estado: Activo`, 'body')
        .text('t_row2', `• Modo alternativo a galaxy_message para interfaces ricas.`, 'caption')
        .text('t_btn', '🔗 Ir al Canal Oficial', 'body')
        .button('btn_go', 't_btn', CHANNEL_URL, 'primary')
        .column('col_main', ['t_head', 'd_1', 't_desc', 't_row1', 't_row2', 'btn_go'])
        .card('card_main', 'col_main')
        .root(['card_main'])

      const a2uiPayload = {
        title: '🧪 TEST 7.E: META BLOKS A2UI',
        subtitle: 'Tarjetas declarativas bloksWidget',
        body: [
          `✅ *Modo 7.E: UI Declarativa Nativa (A2UI / bloksWidget)*`,
          ``,
          `Esta tarjeta usa el motor \`bloksWidget\` del bot (como \`#menua2ui\`) para mostrar UI estructurada directamente sin \`flow_id\` de Meta.`,
        ].join('\n'),
        footer: `_© ${global.botname || 'IKAI BOT MD'}_`,
        a2ui,
        aiBot: false,
        buttons: [
          {
            name: 'quick_reply',
            params: { display_text: '✨ Probar 7.D (Modal HTML)', id: `${usedPrefix + command} 7 d` },
          },
          {
            name: 'cta_url',
            params: { display_text: '🌐 Canal Oficial', url: CHANNEL_URL, merchant_url: CHANNEL_URL },
          },
        ],
        location: {
          name: 'IKAI A2UI Lab (7.E)',
          address: 'Meta Bloks Engine · Sin Meta Cloud API',
          url: CHANNEL_URL,
          ...(thumbBuffer ? { jpegThumbnail: thumbBuffer } : {}),
        },
        mentions: [m.sender].filter(Boolean),
      }

      const quotedArg = m?.message ? m : null
      if (typeof conn.sendA2UI === 'function') {
        return conn.sendA2UI(m.chat, a2uiPayload, quotedArg)
      }
      return sendA2UIMessage(conn, m.chat, a2uiPayload, quotedArg)
    }

    if (flowVariants[sub]) {
      const v = flowVariants[sub]
      const extraNote = sub === 'c'
        ? [
            `• URL actual: \`${customWebUrl}\``,
            `• Se cambió de \`open_webview\` a \`cta_url\` porque WhatsApp Android oculta el mensaje entero cuando \`open_webview\` apunta a un dominio externo no autorizado por Meta.`,
            `• Si buscas un *modal interno dentro de WhatsApp* con diseño propio sin URL externa, prueba *\`${usedPrefix + command} 7 d\`*.`,
          ]
        : [
            `• \`flow_id\`: \`${customFlowId}\` ${isCustomFlowId ? '_(personalizado)_' : '_(ID ficticio de prueba)_'}`,
            `• \`screen\`: \`${customScreen}\` | \`mode\`: \`${customFlowMode}\``,
            `• Incluye \`flow_metadata\` (\`v6.0\`, \`v2\`) y \`flow_action_payload.data\`.`,
            ``,
            `> ⛔ *Por qué SIEMPRE verás "Se produjo un error." aquí sin un Flow ID de Meta:*`,
            `> WhatsApp Flows (\`galaxy_message\`) no lee contenido desde el bot: el teléfono descarga el diseño desde los servidores de Meta según el \`flow_id\` de una cuenta Meta Business / Cloud API.`,
            ``,
            `💡 *Qué probar ahora:*`,
            `• Si tienes un Flow publicado en Meta: \`${usedPrefix + command} 7 ${sub} <FLOW_ID> [SCREEN]\``,
            `• Para ver un *apartado modal real con contenido funcionando hoy*: ejecuta *\`${usedPrefix + command} 7 d\`* (Modal HTML interactivo) o *\`${usedPrefix + command} 7 e\`* (Meta Bloks A2UI).`,
          ]

      return sendRT25Test(conn, m, {
        title: `🧪 TEST 7.${sub.toUpperCase()}: ${v.name}`,
        bodyText: [
          `✅ *Modo 7.${sub.toUpperCase()} (${sub === 'c' ? 'URL HTTPS / cta_url' : 'Flow Aislado'})*`,
          ``,
          `• ${v.desc}`,
          ...extraNote,
        ].join('\n'),
        buttons: [v.btn],
      })
    }

    const actionButtons = [
      flowVariants.a.btn,
      flowVariants.b.btn,
      flowVariants.c.btn,
      {
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
          display_text: '✨ Abrir 7.D (Modal HTML Real)',
          id: `${usedPrefix + command} 7 d`,
        }),
      },
      {
        name: 'quick_reply',
        buttonParamsJson: JSON.stringify({
          display_text: '🧩 Abrir 7.E (Meta Bloks A2UI)',
          id: `${usedPrefix + command} 7 e`,
        }),
      },
    ]

    return sendRT25Test(conn, m, {
      title: '🧪 TEST 7: FLOWS, MODAL HTML Y A2UI',
      bodyText: [
        `✅ *Modo 7 Activado: Flows y UI Avanzada*`,
        ``,
        `• *a)* \`galaxy_message\` — Flow navigate (${usedPrefix + command} 7 a [flow_id] [screen])`,
        `• *b)* \`galaxy_message\` — Flow data_exchange/draft (${usedPrefix + command} 7 b [flow_id] [screen])`,
        `• *c)* \`cta_url\` — Enlace HTTPS real (${usedPrefix + command} 7 c [url])`,
        `• *d)* *Modal HTML interactivo* — \`FOAIDNixelButtonSheets\` sin \`flow_id\` (${usedPrefix + command} 7 d)`,
        `• *e)* *Meta Bloks A2UI* — \`bloksWidget\` inline sin \`flow_id\` (${usedPrefix + command} 7 e)`,
      ].join('\n'),
      buttons: [
        { name: 'single_select', buttonParamsJson: '{"has_multiple_buttons":true}' },
        ...actionButtons,
      ],
      messageParamsJson: buildBottomSheetJson('🧩 Flows, Modal HTML y A2UI', '🧩 Ver Opciones (Modo 7)', actionButtons.length, 1),
    })
  }

  // ═══════════════════════════════════════════════════════════════════════
  // MODO 8: CARRUSEL NATIVO HORIZONTAL (InteractiveMessage.carouselMessage)
  // ═══════════════════════════════════════════════════════════════════════
  if (mode === '8') {
    const cardSpecs = [
      {
        title: '🃏 Card 1 — Solicitud de Datos',
        subtitle: 'Contacto y GPS',
        body: 'Tarjeta con `request_contact_info` + `send_location` para probar acciones nativas dentro de un carrusel.',
        footer: 'Tarjeta 1/3',
        buttons: [
          { name: 'request_contact_info', buttonParamsJson: '{}' },
          { name: 'send_location', buttonParamsJson: JSON.stringify({ display_text: '📍 Compartir Ubicación' }) },
        ],
      },
      {
        title: '🃏 Card 2 — Permisos y Llamada',
        subtitle: 'Voz y Recordatorios',
        body: 'Tarjeta con `call_permission_request`, `cta_call` y `cta_reminder`.',
        footer: 'Tarjeta 2/3',
        buttons: [
          { name: 'call_permission_request', buttonParamsJson: JSON.stringify({ display_text: '📞 Permitir Llamada' }) },
          { name: 'cta_reminder', buttonParamsJson: JSON.stringify({ display_text: '⏰ Recordatorio', id: 'carousel_rem_1' }) },
        ],
      },
      {
        title: '🃏 Card 3 — Clásicos',
        subtitle: 'Acciones Rápidas',
        body: 'Tarjeta con botones estándar (`quick_reply`, `cta_copy`, `cta_url`) que funcionan en casi todos los clientes.',
        footer: 'Tarjeta 3/3',
        buttons: [
          { name: 'quick_reply', buttonParamsJson: JSON.stringify({ display_text: '⚡ Ir al Modo 1', id: `${usedPrefix + command} 1` }) },
          { name: 'cta_copy', buttonParamsJson: JSON.stringify({ display_text: '📋 Copiar Código', id: 'copy_card_3', copy_code: 'IKAI-CAROUSEL-2026' }) },
          { name: 'cta_url', buttonParamsJson: JSON.stringify({ display_text: '📢 Canal', url: CHANNEL_URL, merchant_url: CHANNEL_URL }) },
        ],
      },
    ]

    return sendCarouselTest(conn, m, {
      bodyText: [
        `✅ *Modo 8 Activado: \`carouselMessage\` (HSCROLL_CARDS)*`,
        ``,
        `Desliza horizontalmente para probar *3 tarjetas* con distintos botones Native Flow integrados.`,
      ].join('\n'),
      footerText: 'IKAI Carousel Lab (Modo 8)',
      cardSpecs,
    })
  }
}

handler.help = ['testbtn [1..8] [a|b|c|d|e]']
handler.tags = ['owner', 'tools']
handler.command = /^(testbtn|testbotones|rt25test)$/i

handler.group = true

export default handler
