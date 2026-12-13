/**
 * ╔══════════════════════════════════════════════════════════════════╗
 * ║                      grupo-impostor.js                           ║
 * ║  Juego de El Impostor (Undercover) con Mensajes Polimórficos     ║
 * ║  Reparte roles y palabras secretas en un ÚNICO mensaje de grupo  ║
 * ║  donde cada jugador ve su palabra sin que nadie más la descubra. ║
 * ╚══════════════════════════════════════════════════════════════════╝
 */

import { sendPolymorphicGhost } from '../../lib/ghost.js'

// Parejas de palabras temáticas (Tripulante vs Impostor)
const WORD_PAIRS = [
    { category: 'Comida 🍕', normal: 'Pizza', impostor: 'Hamburguesa' },
    { category: 'Animales 🦁', normal: 'León', impostor: 'Tigre' },
    { category: 'Lugares 🏖️', normal: 'Playa', impostor: 'Piscina' },
    { category: 'Instrumentos 🎸', normal: 'Guitarra', impostor: 'Violín' },
    { category: 'Bebidas ☕', normal: 'Café', impostor: 'Té' },
    { category: 'Clima 🌧️', normal: 'Lluvia', impostor: 'Nieve' },
    { category: 'Deportes ⚽', normal: 'Fútbol', impostor: 'Baloncesto' },
    { category: 'Objetos ⌚', normal: 'Reloj', impostor: 'Cronómetro' },
    { category: 'Transporte ✈️', normal: 'Avión', impostor: 'Helicóptero' },
    { category: 'Frutas 🍎', normal: 'Manzana', impostor: 'Pera' },
    { category: 'Ropa 👟', normal: 'Zapatillas', impostor: 'Zapatos' },
    { category: 'Cine 🍿', normal: 'Cine', impostor: 'Teatro' }
]

var handler = async (m, { conn, participants, usedPrefix, command }) => {
    // ── 1. Determinar jugadores ────────────────────────────────────────
    const mentioned = m.mentionedJid?.filter(j => j !== conn.user.jid) || []
    const allMembers = participants.map(p => conn.decodeJid(p.id)).filter(j => j !== conn.user.jid)

    let players = []

    if (mentioned.length >= 2) {
        // Si se mencionó al menos a 2 personas, jugar con ellos + el emisor
        players = [...new Set([m.sender, ...mentioned])]
    } else {
        // Si no se mencionó a suficientes personas, seleccionar al emisor + 2 miembros al azar
        const candidates = allMembers.filter(j => j !== m.sender)
        const shuffled = candidates.sort(() => 0.5 - Math.random())
        const randomPlayers = shuffled.slice(0, 2)
        players = [m.sender, ...randomPlayers]
    }

    if (players.length < 3) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ 🕵️‍♂️ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🕵️‍♂️ \`\`\`JUEGO DEL IMPOSTOR\`\`\` 🕵️‍♂️\n\n` +
            ` Se necesitan al menos *3 jugadores* para iniciar la partida.\n\n` +
            ` ⌲ *Uso:* ${usedPrefix + command} @jugador1 @jugador2 @jugador3\n` +
            `*₊˚ ✧ ‿︵‿୨ 🕵️‍♂️ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    await m.react('🎲')

    // ── 2. Seleccionar palabra y asignar roles ─────────────────────────
    const pair = WORD_PAIRS[Math.floor(Math.random() * WORD_PAIRS.length)]
    const impostorIndex = Math.floor(Math.random() * players.length)
    const impostorJid = players[impostorIndex]

    // ── 3. Construir variaciones polimórficas personalizadas ────────────
    const variations = []

    for (const playerJid of players) {
        const isImpostor = playerJid === impostorJid
        const cleanNumber = playerJid.split('@')[0].split(':')[0]
        const userName = conn.getName(playerJid) || `@${cleanNumber}`
        const word = isImpostor ? pair.impostor : pair.normal

        let cardText = ''

        if (isImpostor) {
            cardText =
                `*₊˚ ✧ ‿︵‿୨ 🔪 ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🔪 \`\`\`ROL: IMPOSTOR\`\`\` 🔪\n\n` +
                ` ⌲ *Jugador:* ${userName}\n` +
                ` ⌲ *Categoría:* ${pair.category}\n` +
                ` ⌲ *Tu palabra secreta:* 【 *${word.toUpperCase()}* 】\n\n` +
                ` ⚠️ *Objetivo:* Los demás tienen una palabra similar pero distinta. ¡Finge ser tripulante y no dejes que te descubran!\n` +
                `*₊˚ ✧ ‿︵‿୨ 🔪 ୧‿︵‿ ✧ ˚₊*`
        } else {
            cardText =
                `*₊˚ ✧ ‿︵‿୨ 🧑‍🚀 ୧‿︵‿ ✧ ˚₊*\n` +
                ` 🧑‍🚀 \`\`\`ROL: TRIPULANTE\`\`\` 🧑‍🚀\n\n` +
                ` ⌲ *Jugador:* ${userName}\n` +
                ` ⌲ *Categoría:* ${pair.category}\n` +
                ` ⌲ *Tu palabra secreta:* 【 *${word.toUpperCase()}* 】\n\n` +
                ` 🎯 *Objetivo:* Da pistas sutiles sobre tu palabra en el grupo y voten para expulsar al impostor.\n` +
                `*₊˚ ✧ ‿︵‿୨ 🧑‍🚀 ୧‿︵‿ ✧ ˚₊*`
        }

        variations.push({
            targets: [playerJid],
            content: {
                text: cardText,
                mentions: [playerJid]
            }
        })
    }

    // ── 4. Enviar el mensaje polimórfico en el grupo ───────────────────
    try {
        await sendPolymorphicGhost(conn, m.chat, variations)

        // ── 5. Anuncio público en el grupo ─────────────────────────────
        const playerMentions = players.map(j => `@${j.split('@')[0]}`).join(', ')

        const publicMsg =
            `*₊˚ ✧ ‿︵‿୨ 🎮 ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🕵️‍♂️ \`\`\`PARTIDA DE EL IMPOSTOR INICIADA\`\`\` 🕵️‍♂️\n\n` +
            ` ⌲ *Categoría:* ${pair.category}\n` +
            ` ⌲ *Jugadores (${players.length}):* ${playerMentions}\n` +
            ` ⌲ *Impostores:* 1 infiltrado 🔪\n\n` +
            ` 📜 *Instrucciones:*\n` +
            ` 1. Cada jugador debe revisar el mensaje privado que apareció arriba en el grupo con su palabra secreta.\n` +
            ` 2. Por turnos, cada jugador dice *una sola palabra de pista* relacionada con su palabra secreta.\n` +
            ` 3. Al terminar la ronda, debatan y voten quién es el impostor.\n\n` +
            `> ✧ La palabra secreta solo la ve cada jugador en su propio mensaje arriba ✧\n` +
            `*₊˚ ✧ ‿︵‿୨ 🎮 ୧‿︵‿ ✧ ˚₊*`

        await conn.reply(m.chat, publicMsg, m, { mentions: players })
        await m.react('🕵️‍♂️')

    } catch (err) {
        console.error('[Impostor] Error en partida polimórfica:', err)
        m.reply(`❌ Error al iniciar la partida: ${err.message || err}`)
    }
}

handler.help = ['impostor @user1 @user2 @user3', 'amongus']
handler.tags = ['juegos', 'grupo']
handler.command = ['impostor', 'amongus', 'undercover', 'tripulante']
handler.group = true
handler.admin = false

export default handler
