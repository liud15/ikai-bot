import fs from 'fs'
import path from 'path'
import { fileURLToPath } from 'url'
import fetch from 'node-fetch'
import { proto } from '../../lib/simple.js'
import { loadCachedJson } from '../../lib/static-data-cache.js'

const __filename = fileURLToPath(import.meta.url)
const __dirname = path.dirname(__filename)
const ANIMALES_PATH = path.join(__dirname, '..', '..', 'src', 'database', 'rpg_animales.json')

let handler = async (m, { conn, args }) => {
    let animales = []
    try {
        animales = loadCachedJson(ANIMALES_PATH)
    } catch (e) {
        console.error('[bestiario] Error leyendo rpg_animales.json:', e)
        return m.reply('❌ La biblioteca del bestiario está sellada mágicamente o en mantenimiento.')
    }
    if (!args[0]) {
        // Mostrar la lista completa con tablas nativas
        const submessages = [
            {
                messageType: 2, // TEXT
                messageText: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📖 *BESTIARIO IKAI* 🐉\n\n ⌲ Descubre a los monstruos de este mundo.\n ⌲ Usa *#bestiario [número]* para ver detalles.\n\n> ✧ Ejemplo: #bestiario 4 ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            }
        ]

        // Agrupar animales por tier
        const tiers = {}
        animales.forEach((a) => {
            if (!tiers[a.tier]) tiers[a.tier] = []
            tiers[a.tier].push(a)
        })

        for (const [tier, list] of Object.entries(tiers)) {
            let tierIcon = tier === 'Común' ? '⚪' : tier === 'Mágico' ? '🔵' : tier === 'Épico' ? '🟣' : '🔴'
            
            const rows = list.map(a => ({
                items: [String(a.id), a.nombre],
                isHeading: false
            }))
            
            submessages.push({
                messageType: 4, // TABLE
                tableMetadata: {
                    title: `${tierIcon} TIER: ${tier.toUpperCase()}`,
                    rows: [
                        { items: ['N°', 'Monstruo'], isHeading: true },
                        ...rows
                    ]
                }
            })
        }

        const innerMessage = proto.Message.fromObject({
            richResponseMessage: {
                messageType: 1,
                submessages,
                contextInfo: {
                    ...(m?.key?.id ? {
                        stanzaId: m.key.id,
                        participant: m.key.participant || m.key.remoteJid,
                        quotedMessage: m.message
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

        return await conn.relayMessage(m.chat, fullMessage, { additionalNodes: [] })
    }

    // Mostrar una criatura específica
    let index = parseInt(args[0])
    if (isNaN(index) || index < 1 || index > animales.length) {
        return m.reply(`⚠️ Has ingresado un número de criatura inválido. Ingresa un número del *1 al ${animales.length}*.`)
    }

    let a = animales[index - 1] // El arreglo empieza en 0
    let peligroPje = (a.peligro * 100).toFixed(0) + '%'
    let recompensaPromedio = Math.floor((a.recompensaMin + a.recompensaMax) / 2)

    let caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                  ` 📖 *BESTIARIO IKAI* 🐉\n\n` +
                  ` ⌲ *Criatura:* ${a.nombre}\n` +
                  ` ⌲ *Rareza:* ${a.tier}\n` +
                  ` ⌲ *Peligro de Muerte:* ${peligroPje}\n` +
                  ` ⌲ *Valor Promedio:* ${recompensaPromedio} 🪙\n\n` +
                  `> ✧ Mátalo o huye ✧\n` +
                  `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    // Enviar video si está disponible, sino imagen, sino texto
    try {
        if (a.video) {
            // La bestia tiene video definido
            try {
                const res = await fetch(a.video)
                if (res.ok) {
                    const videoBuffer = Buffer.from(await res.arrayBuffer())
                    await conn.sendMessage(m.chat, { video: videoBuffer, caption, gifPlayback: false }, { quoted: m })
                } else {
                    throw new Error('Video no disponible')
                }
            } catch {
                // Fallback a imagen si el video falla
                let imgBuffer = null
                if (a.foto) {
                    try {
                        const res = await fetch(a.foto)
                        if (res.ok) imgBuffer = Buffer.from(await res.arrayBuffer())
                    } catch { /* foto no disponible */ }
                }
                if (imgBuffer) {
                    await conn.sendMessage(m.chat, { image: imgBuffer, caption }, { quoted: m })
                } else {
                    await conn.sendMessage(m.chat, { text: caption }, { quoted: m })
                }
            }
        } else if (a.foto) {
            // Sin video, usar imagen
            try {
                const res = await fetch(a.foto)
                if (res.ok) {
                    const imgBuffer = Buffer.from(await res.arrayBuffer())
                    await conn.sendMessage(m.chat, { image: imgBuffer, caption }, { quoted: m })
                } else {
                    await conn.sendMessage(m.chat, { text: caption }, { quoted: m })
                }
            } catch {
                await conn.sendMessage(m.chat, { text: caption }, { quoted: m })
            }
        } else {
            // Sin video ni imagen
            await conn.sendMessage(m.chat, { text: caption }, { quoted: m })
        }
    } catch (e) {
        m.reply(caption)
    }
}

handler.help = ['bestiario', 'bestiary']
handler.tags = ['economy']
handler.command = ['bestiario', 'bestiary', 'monstruos']
handler.group = true

export default handler
