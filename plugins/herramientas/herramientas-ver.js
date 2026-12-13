import { statSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { generateWAMessageFromContent } from 'baileys'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const VIEWONCE_LIB_PATH = path.resolve(__dirname, '../../lib/viewonce.js')

function getViewOnceVersion() {
  try {
    return Math.floor(statSync(VIEWONCE_LIB_PATH).mtimeMs || 0)
  } catch {
    return Date.now()
  }
}

const {
  buildDirectRelayMessage,
  extractContextInfo,
  resolveViewOnceMedia,
} = await import(`../../lib/viewonce.js?v=${getViewOnceVersion()}`)

function getTypeLabel(kind, isPtv, isPtt) {
  if (kind === 'image') return 'Imagen 📷'
  if (kind === 'video') return isPtv ? 'Nota de video 🎥' : 'Video 🎥'
  if (kind === 'audio') return isPtt ? 'Nota de voz 🎤' : 'Audio 🎵'
  if (kind === 'text') return 'Texto 📝'
  return 'Multimedia'
}

/**
 * Resolves a quoted View-Once message across direct quote payload (media or text),
 * zero-RAM relayMessage fallback for heavy files, socket/RAM caches, disk archive
 * (`./VerUnaVezGuardados`), and private log archive.
 */
export function buildVerHandler(deps = {}) {
  const buildWaMsg = deps.generateWAMessageFromContent || generateWAMessageFromContent

  return async function handler(m, { conn, usedPrefix, command }) {
    const ctxInfo = m?.msg?.contextInfo || extractContextInfo(m?.message) || null
    const quotedId = m?.quoted?.id || ctxInfo?.stanzaId || ''

    if (!m?.quoted && !quotedId) {
      return m.reply(
        `👁️ *REVELAR MENSAJE VER UNA VEZ*\n\n` +
        `▸ Responde a una *foto*, *video*, *nota de voz* o *texto* de ver una vez con:\n` +
        `• *${usedPrefix + command}*`
      )
    }

    await m.react?.('⏳')?.catch?.(() => {})

    try {
      const peerSockets = [global.conn, ...(Array.isArray(global.conns) ? global.conns : [])]
      const res = await resolveViewOnceMedia({
        m,
        conn,
        extraSockets: peerSockets,
        ...deps,
      })

      if (!res.ok) {
        await m.react?.('❌')?.catch?.(() => {})
        if (res.reason === 'not_view_once') {
          return m.reply('⚠️ El mensaje que citaste no es un mensaje *Ver una vez* (ya es normal).')
        }
        if (res.reason === 'too_large') {
          return m.reply('⚠️ El archivo *Ver una vez* supera el límite permitido para reenvío.')
        }
        return m.reply(
          '🔒 No se pudo recuperar este mensaje *Ver una vez*.\n\n' +
          '▸ WhatsApp bloqueó la entrega de las claves multimedia (`view_once_unavailable_fanout` / `mediaKey` vacía en clientes vinculados) y tampoco hay copia guardada en caché o disco.'
        )
      }

      const targetSender = m.quoted?.sender || ctxInfo?.participant || m.sender || ''
      const senderNum = String(targetSender).split('@')[0].split(':')[0]
      const mentions = senderNum ? [targetSender] : []
      const label = getTypeLabel(res.kind, res.isPtv, res.isPtt)

      const caption = [
        '👁️ *VER UNA VEZ REVELADO*',
        '',
        `▸ *Tipo:* ${label}`,
        senderNum ? `▸ *De:* @${senderNum}` : '',
        res.kind !== 'text' && res.caption ? `▸ *Texto:* ${res.caption}` : '',
        `▸ *Origen:* ${res.sourceLabel}`,
      ].filter(Boolean).join('\n')

      if (res.kind === 'text' || res.mode === 'text') {
        const textBody = `${caption}\n\n${res.text || ''}`
        await conn.reply(m.chat, textBody, m, { mentions })
      } else if (res.mode === 'relay') {
        const relayContent = buildDirectRelayMessage(res.payload, {
          caption: res.kind === 'audio' ? '' : caption,
          mentions,
        })
        if (!relayContent) {
          throw new Error('No se pudo construir el mensaje de reenvío directo.')
        }
        if (res.kind === 'audio') {
          await conn.reply(m.chat, caption, m, { mentions })
        }
        const quoteTarget = m?.fakeObj?.message
          ? m.fakeObj
          : (m?.key?.id && m?.message ? m : undefined)
        const waMsg = buildWaMsg(m.chat, relayContent, {
          userJid: conn.user?.jid || conn.user?.id || '',
          ...(quoteTarget ? { quoted: quoteTarget } : {}),
        })
        await conn.relayMessage(m.chat, waMsg.message, { messageId: waMsg.key.id })
      } else if (res.kind === 'image') {
        await conn.sendMessage(m.chat, {
          image: res.buffer,
          caption,
          mimetype: res.mimetype || 'image/jpeg',
          mentions,
        }, { quoted: m })
      } else if (res.kind === 'video') {
        // Sent with ptv: false so WhatsApp renders the caption and allows playback/saving
        await conn.sendMessage(m.chat, {
          video: res.buffer,
          caption,
          mimetype: res.mimetype || 'video/mp4',
          ptv: false,
          mentions,
        }, { quoted: m })
      } else if (res.kind === 'audio') {
        await conn.reply(m.chat, caption, m, { mentions })
        await conn.sendMessage(m.chat, {
          audio: res.buffer,
          mimetype: res.mimetype || 'audio/ogg; codecs=opus',
          ptt: Boolean(res.isPtt),
        }, { quoted: m })
      }

      await m.react?.('✅')?.catch?.(() => {})
    } catch (err) {
      console.error('[herramientas-ver] Error:', err?.message || err)
      await m.react?.('❌')?.catch?.(() => {})
      return m.reply(`❌ Error al intentar revelar el mensaje: ${err?.message || 'error desconocido'}`)
    }
  }
}

const handler = buildVerHandler()
handler.help = ['ver', 'vv', 'rvo']
handler.tags = ['tools']
handler.command = /^(ver|vv|rvo|readviewonce)$/i

handler.group = true

export default handler
