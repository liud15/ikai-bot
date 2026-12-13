/**
 * .autoreact — Auto-reacciones de TODOS los bots en canales de WhatsApp
 * 
 * Persiste en un archivo JSON (no depende de SQLite).
 * global.autoReactChannels se usa como cache en memoria.
 */
import { existsSync, readFileSync, writeFileSync } from 'fs'
import { join } from 'path'

const REACT_FILE = join(process.cwd(), 'autoreact-channels.json')

/** Carga los canales desde archivo → global */
function loadChannels() {
  if (global.autoReactChannels && global.autoReactChannels.length > 0) {
    return global.autoReactChannels
  }
  try {
    if (existsSync(REACT_FILE)) {
      const data = JSON.parse(readFileSync(REACT_FILE, 'utf-8'))
      global.autoReactChannels = Array.isArray(data) ? data : []
    } else {
      global.autoReactChannels = []
    }
  } catch {
    global.autoReactChannels = []
  }
  return global.autoReactChannels
}

/** Guarda canales en archivo + global */
function saveChannels(channels) {
  global.autoReactChannels = [...channels]
  try {
    writeFileSync(REACT_FILE, JSON.stringify(channels, null, 2), 'utf-8')
  } catch (e) {
    console.error('[AutoReact] Error guardando archivo:', e.message)
  }
}

// Cargar al importar el plugin (cubre boot y hot-reload)
loadChannels()

function getActiveBots() {
  return [global.conn, ...(global.conns || [])].filter(c => {
    const readyState = c?.ws?.socket?.readyState ?? c?.ws?.readyState
    return c?.user && readyState === 1
  })
}

let handler = async (m, { conn, args, usedPrefix, command }) => {
  loadChannels()
  const sub = (args[0] || '').toLowerCase()
  const target = args[1] || m.chat

  // ── Sin argumentos: mostrar estado ──
  if (!sub) {
    const channels = global.autoReactChannels || []
    if (channels.length === 0) {
      return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ⚡ *AUTO-REACT EN CANALES* ⚡\n\n` +
        ` ⌲ No hay canales configurados.\n\n` +
        ` ⌲ *Comandos:*\n` +
        `   ▸ *${usedPrefix}${command} add <JID>* (Agregar canal)\n` +
        `   ▸ *${usedPrefix}${command} del <n>* (Eliminar por índice)\n` +
        `   ▸ *${usedPrefix}${command} clear* (Limpiar todo)\n\n` +
        `> ✧ Todos los bots reaccionarán automáticamente a cada post ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
      )
    }

    let list = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
               ` ⚡ *CANALES ACTIVOS* ⚡\n\n`
    const bots = getActiveBots()
    for (let i = 0; i < channels.length; i++) {
      const type = channels[i].endsWith('@newsletter') ? '📢' : '👥'
      list += ` ⌲ *${i + 1}.* ${type} \`${channels[i]}\`\n`
    }
    list += `\n ⌲ *Bots activos:* ${bots.length} (reaccionarán todos)\n\n`
    list += `> ✧ Usa *${usedPrefix}${command} del <número>* para eliminar ✧\n`
    list += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    return m.reply(list)
  }

  // ── Agregar canal ──
  if (sub === 'add' || sub === 'agregar') {
    const channels = global.autoReactChannels || []
    if (channels.includes(target)) {
      return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *ADVERTENCIA* ⚠️\n\n ⌲ Ya está en la lista: \`${target}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    const bots = getActiveBots()
    let followedCount = 0

    if (target.endsWith('@newsletter')) {
      await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⏳ *SUSCRIBIENDO BOTS* ⏳\n\n ⌲ Suscribiendo ${bots.length} bot(s) al canal...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
      for (const bot of bots) {
        try {
          if (typeof bot.newsletterFollow === 'function') {
            await bot.newsletterFollow(target)
          }
          if (typeof bot.subscribeNewsletterUpdates === 'function') {
            await bot.subscribeNewsletterUpdates(target)
          }
          followedCount++
          await new Promise(r => setTimeout(r, 2000))
        } catch {}
      }
    }

    channels.push(target)
    saveChannels(channels)

    const type = target.endsWith('@newsletter') ? '📢 Canal' : '👥 Grupo'
    let result = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                 ` ✅ *AUTO-REACT ACTIVADO* ✅\n\n`
    result += ` ⌲ *${type}:* \`${target}\`\n`
    if (target.endsWith('@newsletter')) {
      result += ` ⌲ *Bots suscritos:* ${followedCount}/${bots.length}\n\n`
    } else {
      result += `\n`
    }
    result += `> ✧ Cada bot reaccionará con emojis aleatorios (delay 2-15s) ✧\n`
    result += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    return m.reply(result)
  }

  // ── Eliminar canal ──
  if (sub === 'del' || sub === 'eliminar' || sub === 'remove') {
    const channels = global.autoReactChannels || []
    let removeTarget = target

    const idx = parseInt(args[1]) - 1
    if (!isNaN(idx) && idx >= 0 && idx < channels.length) {
      removeTarget = channels[idx]
    }

    const index = channels.indexOf(removeTarget)
    if (index === -1) {
      return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *ERROR* ⚠️\n\n ⌲ No está en la lista.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    channels.splice(index, 1)
    saveChannels(channels)
    return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🗑️ *ELIMINADO* 🗑️\n\n ⌲ Se eliminó: \`${removeTarget}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
  }

  // ── Limpiar todo ──
  if (sub === 'clear' || sub === 'limpiar') {
    saveChannels([])
    return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🗑️ *LIMPIEZA TOTAL* 🗑️\n\n ⌲ Auto-react desactivado en todos los canales.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
  }

  return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *AYUDA* ⚠️\n\n ⌲ Usa *${usedPrefix}${command}* sin argumentos para ver la ayuda.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
}

handler.help = ['autoreact [add|del|clear]']
handler.tags = ['owner']
handler.command = ['autoreact', 'autoreaccion']
handler.rowner = true

export default handler
