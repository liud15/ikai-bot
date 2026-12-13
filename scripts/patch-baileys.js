import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')

const CANDIDATE_FILES = [
  path.join(ROOT_DIR, 'node_modules', 'baileys', 'lib', 'Socket', 'messages-send.js'),
  path.join(ROOT_DIR, 'node_modules', '@whiskeysockets', 'baileys', 'lib', 'Socket', 'messages-send.js'),
]

const CANDIDATE_MESSAGE_UTILS = [
  path.join(ROOT_DIR, 'node_modules', 'baileys', 'lib', 'Utils', 'messages.js'),
  path.join(ROOT_DIR, 'node_modules', '@whiskeysockets', 'baileys', 'lib', 'Utils', 'messages.js'),
]

// Soporta Baileys 7.1.0 (`relayMessage`) y 7.1.1+ (`relayMessageInternal`)
const RELAY_SIGNATURE_RE = /(const\s+(relayMessage(?:Internal)?)\s*=\s*async\s*\(\s*jid\s*,\s*message\s*,\s*\{)([^}]*)(\}\s*\)\s*=>\s*\{)/
const STATUS_MARKER_RE = /([ \t]*)if\s*\(\s*isStatus\s*&&\s*statusJidList\s*\)\s*\{\s*\n[ \t]*participantsList\.push\(\.\.\.statusJidList\);\s*\n[ \t]*\}/
const GET_MEDIA_TYPE_END_RE = /(const\s+getMediaType\s*=\s*\(\s*message\s*\)\s*=>\s*\{[\s\S]*?)(\n([ \t]*)return\s+['"]['"];\s*\n\s*\};)/
const NORMALIZE_AUDIO_STICKER_RE = /(message\?\.audioStickerMessage(?:\s*\|\|\s*message\?\.audioStickerPackMessage)?)(\s*\);)/
const INTERACTIVE_UNWRAP_RE = /(content\.deviceSentMessage)(;\s*\n\s*if\s*\(!inner\?\.message\))/
const SPOILER_GEN_RE = /(\n([ \t]*)if\s*\(hasOptionalProperty\(message,\s*['"]albumParentKey['"]\)\s*&&\s*!!message\.albumParentKey\))/

function buildPatchBlock(indent = '                ') {
  return `${indent}if (isStatus && statusJidList) {\n${indent}    participantsList.push(...statusJidList);\n${indent}}\n` +
`${indent}// ── PATCH vanSnowi: envío selectivo en grupos ─────────────\n` +
`${indent}// Si recipientJids está definido, solo enviar a esos miembros\n` +
`${indent}// del grupo (+ a uno mismo para mantener la sender key).\n` +
`${indent}if (isGroup && Array.isArray(recipientJids) && recipientJids.length > 0) {\n` +
`${indent}    const allowedSet = new Set(recipientJids.map(j => jidNormalizedUser(j)));\n` +
`${indent}    // Siempre incluir nuestros propios JIDs para sender key\n` +
`${indent}    allowedSet.add(jidNormalizedUser(meId));\n` +
`${indent}    if (meLid) allowedSet.add(jidNormalizedUser(meLid));\n` +
`${indent}    const filtered = participantsList.filter(id => allowedSet.has(jidNormalizedUser(id)));\n` +
`${indent}    participantsList.length = 0;\n` +
`${indent}    participantsList.push(...filtered);\n` +
`${indent}    logger.debug({ recipientCount: participantsList.length, totalGroup: groupData?.participants?.length }, 'selective send: filtered group participants');\n` +
`${indent}}\n` +
`${indent}// ── FIN PATCH ─────────────────────────────────────────────`
}

function buildMediaTypePatchBlock(indent = '        ') {
  return `\n${indent}// ── PATCH vanSnowi: stanza type="media" para sticker_pack y media recientes ─\n` +
`${indent}else if (message.stickerPackMessage || message.audioStickerPackMessage) {\n${indent}    return 'sticker_pack';\n${indent}}\n` +
`${indent}else if (message.lottieStickerMessage || message.audioStickerMessage) {\n${indent}    return 'sticker';\n${indent}}\n` +
`${indent}else if (message.ptvMessage) {\n${indent}    return 'ptv';\n${indent}}\n` +
`${indent}else if (message.albumMessage) {\n${indent}    return 'collection';\n${indent}}\n` +
`${indent}else if (message.instantImageMessage) {\n${indent}    return 'instant_image';\n${indent}}\n` +
`${indent}else if (message.instantVideoMessage) {\n${indent}    return 'instant_video';\n${indent}}\n` +
`${indent}else if (message.musicMessage) {\n${indent}    return 'music';\n${indent}}\n` +
`${indent}else if (message.eventInviteMessage) {\n${indent}    return 'url';\n${indent}}\n` +
`${indent}// ── FIN PATCH MEDIA TYPE ──────────────────────────────────────────────────`
}

function patchMessagesSend(filePath) {
  if (!fs.existsSync(filePath)) return false

  const content = fs.readFileSync(filePath, 'utf8')
  const eol = content.includes('\r\n') ? '\r\n' : '\n'
  const normalized = content.replace(/\r\n/g, '\n')

  let next = normalized
  let changed = false

  const sigMatch = next.match(RELAY_SIGNATURE_RE)
  if (!sigMatch) {
    console.warn(`[patch-baileys] No se encontró la firma relayMessage/relayMessageInternal en ${path.relative(ROOT_DIR, filePath)}; omitiendo sin modificar por seguridad.`)
    return false
  }

  let hasRecipientJidsParam = /\brecipientJids\b/.test(sigMatch[3])
  if (!hasRecipientJidsParam) {
    const paramsTrimmed = sigMatch[3].trim()
    const updatedParams = /\bparticipant\b/.test(paramsTrimmed)
      ? sigMatch[3].replace(/\bparticipant\b/, 'participant, recipientJids')
      : ` recipientJids, ${paramsTrimmed} `
    next = next.replace(RELAY_SIGNATURE_RE, `$1${updatedParams}$4`)
    hasRecipientJidsParam = true
    changed = true
  }

  // Guardia estricta: nunca inyectar el bloque selectivo si recipientJids no existe en la firma
  if (!hasRecipientJidsParam) {
    console.warn(`[patch-baileys] Firma sin parámetro recipientJids en ${path.relative(ROOT_DIR, filePath)}; abortando parche selectivo.`)
    return false
  }

  const alreadyHasBlock = next.includes('PATCH vanSnowi: envío selectivo en grupos')
  if (!alreadyHasBlock) {
    const statusMatch = next.match(STATUS_MARKER_RE)
    if (!statusMatch) {
      console.warn(`[patch-baileys] No se encontró el bloque statusJidList en ${path.relative(ROOT_DIR, filePath)}; omitiendo sin error.`)
      return false
    }
    next = next.replace(STATUS_MARKER_RE, (_, indent) => buildPatchBlock(indent))
    changed = true
  }

  const alreadyHasMediaType = next.includes('PATCH vanSnowi: stanza type="media" para sticker_pack')
  if (!alreadyHasMediaType) {
    const mediaMatch = next.match(GET_MEDIA_TYPE_END_RE)
    if (mediaMatch) {
      next = next.replace(GET_MEDIA_TYPE_END_RE, (_, body, tail, indent) => `${body}${buildMediaTypePatchBlock(indent || '        ')}${tail}`)
      changed = true
    } else {
      console.warn(`[patch-baileys] No se encontró getMediaType en ${path.relative(ROOT_DIR, filePath)}; omitiendo parche sticker_pack.`)
    }
  }

  if (changed) {
    fs.writeFileSync(filePath, eol === '\r\n' ? next.replace(/\n/g, '\r\n') : next, 'utf8')
    console.log(`[patch-baileys] Parche (recipientJids + sticker_pack -> ${sigMatch[2]}) aplicado en ${path.relative(ROOT_DIR, filePath)}`)
  } else {
    console.log(`[patch-baileys] Ya aplicado (${sigMatch[2]} + sticker_pack) en ${path.relative(ROOT_DIR, filePath)}`)
  }
  return true
}

function patchMessageUtils(filePath) {
  if (!fs.existsSync(filePath)) return false

  let didAnyWork = false
  const content = fs.readFileSync(filePath, 'utf8')
  const eol = content.includes('\r\n') ? '\r\n' : '\n'
  let normalized = content.replace(/\r\n/g, '\n')
  const addedFeatures = []

  if (!normalized.includes('audioStickerPackMessage') || !normalized.includes('message?.spoilerMessage')) {
    const match = normalized.match(NORMALIZE_AUDIO_STICKER_RE)
    if (match) {
      let nextExpr = match[1]
      if (!normalized.includes('audioStickerPackMessage')) {
        nextExpr += ' || message?.audioStickerPackMessage'
        addedFeatures.push('audioStickerPackMessage')
      }
      if (!normalized.includes('message?.spoilerMessage')) {
        nextExpr += ' || message?.spoilerMessage'
        addedFeatures.push('spoilerMessage')
      }
      normalized = normalized.replace(NORMALIZE_AUDIO_STICKER_RE, `${nextExpr}$2`)
    }
  }

  const hasLatestSpoilerTextFallback = normalized.includes("hasOptionalProperty(message, 'spoiler') && !!message.spoiler") &&
    normalized.includes('forceProtoSpoiler')
  if (!hasLatestSpoilerTextFallback) {
    const existingSpoilerRe = /\n[ \t]*if \(hasOptionalProperty\(message, 'spoiler'\) && !!message\.spoiler\) \{[\s\S]*?(?=\n[ \t]*if \(hasOptionalProperty\(message, ['"]albumParentKey['"]\))/
    if (existingSpoilerRe.test(normalized)) {
      normalized = normalized.replace(existingSpoilerRe, '')
    }
  }

  if (!normalized.includes("hasOptionalProperty(message, 'spoiler')") && SPOILER_GEN_RE.test(normalized)) {
    const spoilerSnippet =
      '\n    if (hasOptionalProperty(message, \'spoiler\') && !!message.spoiler) {\n' +
      '        const forceProtoSpoiler = message.spoiler === \'proto\';\n' +
      '        if (!forceProtoSpoiler && typeof m?.conversation === \'string\' && Object.keys(m).filter(k => k !== \'messageContextInfo\').length === 1) {\n' +
      '            const rawTxt = m.conversation;\n' +
      '            m.conversation = /^\\|\\|[\\s\\S]+\\|\\|$/.test(rawTxt.trim()) ? rawTxt : `||${rawTxt}||`;\n' +
      '        } else if (!forceProtoSpoiler && m?.extendedTextMessage && typeof m.extendedTextMessage.text === \'string\' && Object.keys(m).filter(k => k !== \'messageContextInfo\').length === 1 && !m.extendedTextMessage.matchedText) {\n' +
      '            const rawTxt = m.extendedTextMessage.text;\n' +
      '            m.extendedTextMessage.text = /^\\|\\|[\\s\\S]+\\|\\|$/.test(rawTxt.trim()) ? rawTxt : `||${rawTxt}||`;\n' +
      '        } else {\n' +
      '            const applySpoilerTarget = (root) => {\n' +
      '                if (typeof root?.conversation === \'string\') {\n' +
      '                    root.extendedTextMessage = { text: root.conversation };\n' +
      '                    delete root.conversation;\n' +
      '                }\n' +
      '                let target = root;\n' +
      '                for (let i = 0; i < 4 && target; i++) {\n' +
      '                    const wrap = target.viewOnceMessage || target.viewOnceMessageV2 || target.viewOnceMessageV2Extension || target.ephemeralMessage || target.documentWithCaptionMessage;\n' +
      '                    if (wrap?.message) {\n' +
      '                        target = wrap.message;\n' +
      '                        if (typeof target.conversation === \'string\') {\n' +
      '                            target.extendedTextMessage = { text: target.conversation };\n' +
      '                            delete target.conversation;\n' +
      '                        }\n' +
      '                        continue;\n' +
      '                    }\n' +
      '                    const msgKey = Object.keys(target).find(k => k !== \'messageContextInfo\');\n' +
      '                    const leaf = msgKey ? target[msgKey] : null;\n' +
      '                    if (leaf && typeof leaf === \'object\') {\n' +
      '                        leaf.contextInfo = { ...(leaf.contextInfo || {}), isSpoiler: true };\n' +
      '                    }\n' +
      '                    break;\n' +
      '                }\n' +
      '            };\n' +
      '            if (m.protocolMessage?.editedMessage) {\n' +
      '                applySpoilerTarget(m.protocolMessage.editedMessage);\n' +
      '                m.protocolMessage.editedMessage = { spoilerMessage: { message: m.protocolMessage.editedMessage } };\n' +
      '            } else {\n' +
      '                const outerMsgCtx = m.messageContextInfo;\n' +
      '                if (outerMsgCtx) delete m.messageContextInfo;\n' +
      '                applySpoilerTarget(m);\n' +
      '                m = { spoilerMessage: { message: m }, ...(outerMsgCtx ? { messageContextInfo: outerMsgCtx } : {}) };\n' +
      '            }\n' +
      '        }\n' +
      '    }'
    normalized = normalized.replace(SPOILER_GEN_RE, `${spoilerSnippet}$1`)
    addedFeatures.push('generateWAMessageContent:spoiler')
  }

  if (addedFeatures.length > 0) {
    fs.writeFileSync(filePath, eol === '\r\n' ? normalized.replace(/\n/g, '\r\n') : normalized, 'utf8')
    console.log(`[patch-baileys] messages.js actualizado (${addedFeatures.join(', ')}) en ${path.relative(ROOT_DIR, filePath)}`)
  }
  didAnyWork =
    normalized.includes('audioStickerPackMessage') &&
    normalized.includes('message?.spoilerMessage') &&
    normalized.includes("hasOptionalProperty(message, 'spoiler')")

  const interactivePath = path.join(path.dirname(filePath), 'interactive-messages.js')
  if (fs.existsSync(interactivePath)) {
    const iContent = fs.readFileSync(interactivePath, 'utf8')
    const iEol = iContent.includes('\r\n') ? '\r\n' : '\n'
    const iNorm = iContent.replace(/\r\n/g, '\n')
    if (!iNorm.includes('content.spoilerMessage') && INTERACTIVE_UNWRAP_RE.test(iNorm)) {
      const iNext = iNorm.replace(INTERACTIVE_UNWRAP_RE, '$1 ||\n            content.spoilerMessage$2')
      fs.writeFileSync(interactivePath, iEol === '\r\n' ? iNext.replace(/\n/g, '\r\n') : iNext, 'utf8')
      console.log(`[patch-baileys] interactive unwrap actualizado (spoilerMessage) en ${path.relative(ROOT_DIR, interactivePath)}`)
    }
  }

  return didAnyWork
}

export function applyBaileysPatches(roots = {}) {
  const sendTargets = Array.isArray(roots.sendFiles) ? roots.sendFiles : CANDIDATE_FILES
  const utilTargets = Array.isArray(roots.messageUtilFiles) ? roots.messageUtilFiles : CANDIDATE_MESSAGE_UTILS

  let anyPatched = false
  for (const filePath of sendTargets) {
    if (patchMessagesSend(filePath)) anyPatched = true
  }
  for (const filePath of utilTargets) {
    patchMessageUtils(filePath)
  }
  if (!anyPatched) {
    console.log('[patch-baileys] No se encontró node_modules/baileys ni @whiskeysockets/baileys para parchar.')
  }
  return anyPatched
}

// Solo auto-ejecutar cuando no se pida desactivar en tests
if (!process.env.SKIP_BAILEYS_AUTO_PATCH) {
  applyBaileysPatches()
}
