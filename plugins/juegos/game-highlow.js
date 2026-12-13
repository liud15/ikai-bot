// Juego: MAYOR O MENOR — Racha de aciertos multiplica la ganancia
const holGames = global.holGames || (global.holGames = {})

const SUITS = ['♠️', '♥️', '♦️', '♣️']
const RANKS = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const VALUES = { 'A': 1, '2': 2, '3': 3, '4': 4, '5': 5, '6': 6, '7': 7, '8': 8, '9': 9, '10': 10, 'J': 11, 'Q': 12, 'K': 13 }

function randomCard(exclude = null) {
    let card
    let attempts = 0
    do {
        const rank = RANKS[Math.floor(Math.random() * RANKS.length)]
        const suit = SUITS[Math.floor(Math.random() * SUITS.length)]
        card = { rank, suit, value: VALUES[rank] }
        attempts++
    } while (exclude && card.value === exclude.value && attempts < 10)
    return card
}

function cardStr(card) {
    return `${card.rank}${card.suit}`
}

function parseAmount(input, max) {
    if (!input) return 0
    if (/^(all|todo)$/i.test(input)) return max
    const n = Number(input)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

function clearGame(userId) {
    if (holGames[userId]) {
        clearTimeout(holGames[userId].timeout)
        delete holGames[userId]
    }
}

let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const chatId = m.chat
    const user = global.db.data.users[userId]
    if (!Number.isFinite(user.coin)) user.coin = 0
    const sub = (text || '').trim().toLowerCase()

    // === MAYOR / MENOR (durante juego activo) ===
    if (holGames[userId] && (sub === 'mayor' || sub === 'menor' || sub === 'high' || sub === 'low' || sub === 'cobrar' || sub === 'cash')) {
        const game = holGames[userId]

        // Cobrar (solo si hay al menos 1 acierto)
        if (sub === 'cobrar' || sub === 'cash') {
            if (game.streak === 0) {
                return m.reply(`⚠️ Necesitas al menos *1 acierto* antes de poder cobrar.\n¿La siguiente carta es *mayor* o *menor*?`)
            }
            const winnings = Math.floor(game.bet * game.multiplier)
            const profit = winnings - game.bet
            user.coin += winnings // devolvemos apuesta + ganancia (ya fue descontada al inicio)

            clearGame(userId)
            await conn.sendMessage(chatId, {
                text: `🃏 *MAYOR O MENOR* 🃏\n━━━━━━━━━━━━━━━\n\n💰 *¡Te retiras con ganancias!*\n\n🔥 Racha: *${game.streak}* acierto(s)\n📊 Multiplicador: *x${game.multiplier.toFixed(1)}*\n🪙 Ganancia neta: *+${profit} coins*\n💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`,
                edit: game.msgKey
            })
            return
        }

        const guess = (sub === 'mayor' || sub === 'high') ? 'mayor' : 'menor'
        const prevCard = game.currentCard
        const newCard = randomCard(prevCard) // intenta evitar empates

        // Animación de suspenso
        try {
            await conn.sendMessage(chatId, {
                text: `🃏 *MAYOR O MENOR* 🃏\n━━━━━━━━━━━━━━━\n\n📍 Carta actual: *${cardStr(prevCard)}*\nGuess: *${guess.toUpperCase()}*\n\n🔄 Revelando carta...\n━━━━━━━━━━━━━━━`,
                edit: game.msgKey
            })
        } catch (e) { }

        await new Promise(r => setTimeout(r, 800))

        const isHigher = newCard.value > prevCard.value
        const isLower = newCard.value < prevCard.value
        const isTie = newCard.value === prevCard.value

        // En empate, el jugador pierde (regla estándar del juego)
        let win = false
        if (!isTie && guess === 'mayor' && isHigher) win = true
        else if (!isTie && guess === 'menor' && isLower) win = true

        if (win) {
            game.streak++
            game.multiplier = parseFloat((1 + (game.streak * 0.5)).toFixed(1))
            game.currentCard = newCard
            const potential = Math.floor(game.bet * game.multiplier)

            await conn.sendMessage(chatId, {
                text: `🃏 *MAYOR O MENOR* 🃏\n━━━━━━━━━━━━━━━\n\n📍 Carta anterior: *${cardStr(prevCard)}*\n🆕 Nueva carta: *${cardStr(newCard)}*\n\n✅ *¡ACERTASTE!*\n🔥 Racha: *${game.streak}*\n📊 Multiplicador: *x${game.multiplier.toFixed(1)}*\n💰 Ganancia potencial: *+${potential - game.bet} coins* (total ${potential})\n\n¿La siguiente será *mayor* o *menor*?\n▸ *${usedPrefix}hol mayor*\n▸ *${usedPrefix}hol menor*\n▸ *${usedPrefix}hol cobrar* — Cobrar ${potential} coins\n━━━━━━━━━━━━━━━`,
                edit: game.msgKey
            })
        } else {
            // Pierde: la apuesta ya fue descontada al inicio, no se devuelve nada
            clearGame(userId)

            const resultMsg = isTie
                ? `⚖️ *¡EMPATE!* Las cartas tienen el mismo valor`
                : `❌ *¡PERDISTE!* La carta era *${isHigher ? 'MAYOR' : 'MENOR'}*`

            await conn.sendMessage(chatId, {
                text: `🃏 *MAYOR O MENOR* 🃏\n━━━━━━━━━━━━━━━\n\n📍 Carta anterior: *${cardStr(prevCard)}*\n🆕 Nueva carta: *${cardStr(newCard)}*\n\n${resultMsg}\n\n🔥 Racha alcanzada: *${game.streak}*\n💸 Perdiste: *${game.bet} coins*\n💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`,
                edit: game.msgKey
            })
        }
        return
    }

    // === CREAR JUEGO NUEVO ===
    if (holGames[userId]) {
        return m.reply(`⚠️ Ya tienes un juego activo.\nUsa *${usedPrefix}hol mayor/menor/cobrar*`)
    }

    const amount = parseAmount(sub, user.coin)
    if (amount < 10) {
        return m.reply(
            `🃏 *MAYOR O MENOR*\n` +
            `━━━━━━━━━━━━━━━\n` +
            `Adivina si la siguiente carta es mayor o menor.\n` +
            `¡Cada acierto multiplica tu ganancia!\n\n` +
            `📌 Uso: *${usedPrefix}hol <apuesta>*\n` +
            `🪙 Mínimo: *10 coins*\n\n` +
            `📊 *Multiplicadores:*\n` +
            `▸ 1 acierto → x1.5\n` +
            `▸ 2 aciertos → x2.0\n` +
            `▸ 3 aciertos → x2.5\n` +
            `▸ 5 aciertos → x3.5\n` +
            `▸ 10 aciertos → x6.0 🔥\n\n` +
            `⚠️ *Reglas:*\n` +
            `▸ El empate cuenta como *derrota*\n` +
            `▸ Usa *cobrar* para asegurar tus ganancias\n\n` +
            `💰 Wallet: *${user.coin} coins*`
        )
    }
    if (amount > user.coin) return m.reply(`❌ No tienes suficientes coins.\n💰 Wallet: *${user.coin}*`)

    // Descontar apuesta INMEDIATAMENTE al iniciar
    user.coin -= amount

    const firstCard = randomCard()

    const { key: msgKey } = await conn.sendMessage(chatId, {
        text: `🃏 *MAYOR O MENOR* 🃏\n━━━━━━━━━━━━━━━\n\n📍 Tu carta: *${cardStr(firstCard)}*\n💰 Apuesta: *${amount} coins*\n\n¿La siguiente carta será *mayor* o *menor*?\n▸ *${usedPrefix}hol mayor*\n▸ *${usedPrefix}hol menor*\n\n⚠️ El empate cuenta como derrota\n━━━━━━━━━━━━━━━`
    }, { quoted: m })

    holGames[userId] = {
        currentCard: firstCard,
        bet: amount,
        streak: 0,
        multiplier: 1,
        msgKey,
        chatId,
        timeout: setTimeout(() => {
            if (holGames[userId]) {
                // Timeout: se pierde la apuesta (ya fue descontada)
                clearGame(userId)
            }
        }, 10 * 60 * 1000)
    }
}

handler.help = ['hol <apuesta>', 'hol mayor/menor/cobrar']
handler.tags = ['juegos']
handler.command = ['hol', 'highlow', 'mayormenor', 'mayoromenor']
handler.group = true

export default handler
