import { downloadViewOnceBuffer, formatBytesCompact, unwrapViewOncePayload } from '../../lib/viewonce.js'

let handler = m => m

handler.before = async function (m, { conn, claimGroupAction }) {
  if (!m.isGroup) return
  const chat = global.db?.data?.chats?.[m.chat]
  if (!chat?.antiver || chat?.isBanned || m.fromMe) return

  const payload = unwrapViewOncePayload(m.message, m)
  if (!payload.found || !payload.isViewOnce) return
  if (claimGroupAction && !(await claimGroupAction({ scope: 'antiver' }))) return

  const dl = await downloadViewOnceBuffer(payload, { wrapperNode: m })
  if (!dl.ok || !dl.buffer) return

  const typeLabel = payload.kind === 'image'
    ? '`Imagen` 📷'
    : payload.kind === 'video'
      ? '`Vídeo` 🎥'
      : '`Mensaje de voz` 🎤'

  const fileSize = formatBytesCompact(payload.fileLength || dl.buffer.length)
  const senderId = String(m.sender || '').split('@')[0].split(':')[0]
  const mentions = senderId ? [m.sender] : []

  const description = [
    '✅️ *ANTI VER UNA VEZ* ✅️',
    '',
    `💭 *No ocultes* ${typeLabel}`,
    senderId ? `- ✨️ *Usuario:* *@${senderId}*` : '',
    fileSize !== '0 B' ? `- 📦 *Tamaño:* ${fileSize}` : '',
    payload.caption ? `- *Texto:* ${payload.caption}` : '',
  ].filter(Boolean).join('\n')

  if (payload.kind === 'image') {
    return conn.sendMessage(m.chat, {
      image: dl.buffer,
      caption: description,
      mimetype: payload.mimetype || 'image/jpeg',
      mentions,
    }, { quoted: m })
  }

  if (payload.kind === 'video') {
    return conn.sendMessage(m.chat, {
      video: dl.buffer,
      caption: description,
      mimetype: payload.mimetype || 'video/mp4',
      ptv: false,
      mentions,
    }, { quoted: m })
  }

  if (payload.kind === 'audio') {
    await conn.reply(m.chat, description, m, { mentions })
    return conn.sendMessage(m.chat, {
      audio: dl.buffer,
      mimetype: payload.mimetype || 'audio/ogg; codecs=opus',
      ptt: Boolean(payload.isPtt),
    }, { quoted: m })
  }
}

export default handler
