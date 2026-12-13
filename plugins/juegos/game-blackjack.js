// Juego: BLACKJACK / 21 - Con edición de mensajes y apuestas
const bjGames = global.bjGames || (global.bjGames = {})

// ── Protección de economía (interno, no visible al usuario) ───────────────────
// Si el saldo total del jugador supera ciertos umbrales, el generador de cartas
// aplica un sesgo progresivo hacia cartas de alto valor para el jugador,
// reduciendo silenciosamente sus chances de ganar sin alterar la interfaz.
// Escala basada en dígitos del saldo (user.coin antes de descontar apuesta):
//   < 12 dígitos  → sin sesgo      (distribución natural ~30.8%)
//   12 dígitos    → sesgo leve     (~62% cartas altas)
//   13 dígitos    → sesgo moderado (~72%)
//   14 dígitos    → sesgo alto     (~83%)
//   15+ dígitos   → sesgo máximo   (~94%)
const _WEALTH_CAP = 1_000_000_000_000 // umbral de activación: 1 billón

function _getHouseEdge(balance) {
    if (balance < _WEALTH_CAP) return 0
    const d = Math.floor(Math.abs(balance)).toString().length
    if (d >= 15) return 4
    if (d === 14) return 3
    if (d === 13) return 2
    return 1
}

const _EDGE_BIAS = [0.308, 0.62, 0.72, 0.83, 0.94]

// Pools de cartas reutilizables para el generador sesgado
const _HIGH = [], _LOW = []
;(function _buildPools() {
    const _U = {
        spades:   ['🂡','🂢','🂣','🂤','🂥','🂦','🂧','🂨','🂩','🂪','🂫','🂭','🂮'],
        hearts:   ['🂱','🂲','🂳','🂴','🂵','🂶','🂷','🂸','🂹','🂺','🂻','🂽','🂾'],
        diamonds: ['🃁','🃂','🃃','🃄','🃅','🃆','🃇','🃈','🃉','🃊','🃋','🃍','🃎'],
        clubs:    ['🃑','🃒','🃓','🃔','🃕','🃖','🃗','🃘','🃙','🃚','🃛','🃝','🃞']
    }
    const _R = ['A','2','3','4','5','6','7','8','9','10','J','Q','K']
    for (const s of Object.keys(_U)) {
        for (let i = 0; i < 13; i++) {
            const c = { rank: _R[i], suit: s, unicode: _U[s][i] }
            ;(['10','J','Q','K'].includes(_R[i]) ? _HIGH : _LOW).push(c)
        }
    }
})()

function _biasedCard(bias) {
    const pool = Math.random() < bias ? _HIGH : _LOW
    return pool[Math.floor(Math.random() * pool.length)]
}
// ─────────────────────────────────────────────────────────────────────────────

// Cartas Unicode por palo
// Orden: A, 2, 3, 4, 5, 6, 7, 8, 9, 10, J, Q, K
const CARD_UNICODE = {
    spades:   ['🂡','🂢','🂣','🂤','🂥','🂦','🂧','🂨','🂩','🂪','🂫','🂭','🂮'],
    hearts:   ['🂱','🂲','🂳','🂴','🂵','🂶','🂷','🂸','🂹','🂺','🂻','🂽','🂾'],
    diamonds: ['🃁','🃂','🃃','🃄','🃅','🃆','🃇','🃈','🃉','🃊','🃋','🃍','🃎'],
    clubs:    ['🃑','🃒','🃓','🃔','🃕','🃖','🃗','🃘','🃙','🃚','🃛','🃝','🃞']
}
const SUIT_NAMES = ['spades', 'hearts', 'diamonds', 'clubs']
const RANK_NAMES = ['A', '2', '3', '4', '5', '6', '7', '8', '9', '10', 'J', 'Q', 'K']
const BACK_CARD = '🂠'

function createDeck() {
    const deck = []
    for (const suit of SUIT_NAMES) {
        for (let i = 0; i < 13; i++) {
            deck.push({ rank: RANK_NAMES[i], suit, unicode: CARD_UNICODE[suit][i] })
        }
    }
    // Barajar (Fisher-Yates)
    for (let i = deck.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [deck[i], deck[j]] = [deck[j], deck[i]]
    }
    return deck
}

function cardValue(card) {
    if (['J', 'Q', 'K'].includes(card.rank)) return 10
    if (card.rank === 'A') return 11
    return parseInt(card.rank)
}

function handValue(hand) {
    let total = 0
    let aces = 0
    for (const card of hand) {
        total += cardValue(card)
        if (card.rank === 'A') aces++
    }
    while (total > 21 && aces > 0) {
        total -= 10
        aces--
    }
    return total
}

/**
 * Verifica si una mano es un Blackjack natural (21 con exactamente 2 cartas).
 */
function isNaturalBlackjack(hand) {
    return hand.length === 2 && handValue(hand) === 21
}

/**
 * Verifica si la mano es "Soft" (hay un As contando como 11).
 * El dealer debe pedir carta en Soft 17 (regla H17).
 */
function isSoftHand(hand) {
    let total = 0, aces = 0
    for (const card of hand) {
        total += cardValue(card)
        if (card.rank === 'A') aces++
    }
    while (total > 21 && aces > 0) { total -= 10; aces-- }
    return aces > 0
}

function handStr(hand) {
    return hand.map(c => c.unicode).join(' ')
}

function renderGame(game, reveal = false) {
    const playerVal = handValue(game.playerHand)
    const dealerVal = handValue(game.dealerHand)

    let dealerDisplay, dealerValDisplay
    if (reveal) {
        dealerDisplay = handStr(game.dealerHand)
        dealerValDisplay = dealerVal
    } else {
        dealerDisplay = `${game.dealerHand[0].unicode}  ${BACK_CARD}`
        dealerValDisplay = '??'
    }

    return `🃏 *BLACKJACK* 🃏
━━━━━━━━━━━━━━━
🤖 *Dealer:* ${dealerDisplay}
📊 Valor: *${dealerValDisplay}*

👤 *Tú:* ${handStr(game.playerHand)}
📊 Valor: *${playerVal}*
━━━━━━━━━━━━━━━
> 💰 Apuesta: *${game.bet} coins* `
}

const HEADER = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`BLACKJACK\`\`\` 🎮\n\n`
const FOOTER = `\n\n> ✧ ¡El juego ha terminado! ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const chatId = m.chat
    const key = `${chatId}_${userId}`
    const user = global.db.data.users[userId]
    if (!Number.isFinite(user.coin)) user.coin = 0

    const sub = (text || '').trim().toLowerCase()
    const SUBCOMMANDS = ['hit', 'pedir', 'stand', 'plantar', 'plantarse', 'double', 'doblar']

    // ── Juego activo ──────────────────────────────────────────────────────────
    if (bjGames[key]) {
        const game = bjGames[key]

        if (sub === 'hit' || sub === 'pedir') {
            // Carta del jugador: sesgada si aplica house edge, normal si no
            const newCard = game._he > 0 ? _biasedCard(game._hb) : game.deck.pop()
            game.playerHand.push(newCard)
            const val = handValue(game.playerHand)

            if (val > 21) {
                // BUST
                const finalText = HEADER + renderGame(game, true) +
                    `\n\n ⌲ 💥 *¡TE PASASTE! (${val})* 💥\n   ▸ ❌ Perdiste: -${game.bet} coins\n   ▸ 💰 Wallet: ${user.coin} coins${FOOTER}`
                delete bjGames[key]
                try {
                    return await conn.sendMessage(m.chat, { text: finalText, edit: game.msgKey })
                } catch (e) {
                    return await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
                }
            }

            if (val === 21) return resolveGame(conn, m, game, key, user)

            const updatedText = HEADER + renderGame(game) +
                `\n\n> ✧ Usa ${usedPrefix}bj hit o stand ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            try {
                return await conn.sendMessage(m.chat, { text: updatedText, edit: game.msgKey })
            } catch (e) {
                return await conn.sendMessage(m.chat, { text: updatedText }, { quoted: m })
            }
        }

        if (sub === 'stand' || sub === 'plantar' || sub === 'plantarse') {
            return resolveGame(conn, m, game, key, user)
        }

        if (sub === 'double' || sub === 'doblar') {
            if (game.playerHand.length > 2) {
                return m.reply('❌ Solo puedes doblar en tu primera mano (2 cartas).')
            }
            if (user.coin < game.bet) {
                return m.reply('❌ No tienes coins suficientes para doblar.')
            }
            user.coin -= game.bet
            game.bet *= 2
            const doubleCard = game._he > 0 ? _biasedCard(game._hb) : game.deck.pop()
            game.playerHand.push(doubleCard)

            const valAfterDouble = handValue(game.playerHand)
            if (valAfterDouble > 21) {
                const finalText = HEADER + renderGame(game, true) +
                    `\n\n ⌲ 💥 *¡TE PASASTE con Doble! (${valAfterDouble})* 💥\n   ▸ ❌ Perdiste: -${game.bet} coins\n   ▸ 💰 Wallet: ${user.coin} coins${FOOTER}`
                delete bjGames[key]
                try {
                    return await conn.sendMessage(m.chat, { text: finalText, edit: game.msgKey })
                } catch (e) {
                    return await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
                }
            }

            return resolveGame(conn, m, game, key, user)
        }

        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🎮 \`\`\`BLACKJACK\`\`\` 🎮\n\n` +
        ` ⌲ *Ya tienes un juego activo:*\n` +
        `   ▸ \`${usedPrefix}bj hit\` — Pedir carta\n` +
        `   ▸ \`${usedPrefix}bj stand\` — Plantarse\n` +
        `   ▸ \`${usedPrefix}bj double\` — Doblar apuesta\n\n` +
        `> ✧ ¡Termina tu partida actual! ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    // ── Nuevo juego ───────────────────────────────────────────────────────────
    if (SUBCOMMANDS.includes(sub)) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🎮 \`\`\`BLACKJACK\`\`\` 🎮\n\n` +
        ` ⌲ *No tienes ningún juego activo.*\n` +
        ` ⌲ *Uso:* \`${usedPrefix}bj <apuesta>\`\n` +
        ` ⌲ Ej: \`${usedPrefix}bj 100\` o \`${usedPrefix}bj all\`\n\n` +
        `> ✧ Apuesta mínima 10 coins. ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    let bet = 0
    if (/^(all|todo)$/i.test(sub)) {
        bet = user.coin
    } else {
        bet = Math.floor(Number(sub))
    }

    if (!Number.isFinite(bet) || bet < 10) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🎮 \`\`\`BLACKJACK\`\`\` 🎮\n\n` +
        ` ⌲ *Uso:* \`${usedPrefix}bj <apuesta>\`\n` +
        ` ⌲ *Comandos:* hit, stand, double\n\n` +
        `> ✧ Apuesta mínima 10 coins. ✧\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    if (bet > user.coin) return m.reply(`❌ No tienes suficientes coins.\n> 💰 Wallet: *${user.coin}* `)

    // Calcular house edge ANTES de descontar la apuesta (saldo real del jugador)
    const _he = _getHouseEdge(user.coin)
    const _hb = _EDGE_BIAS[_he]

    user.coin -= bet

    const deck = createDeck()
    let playerHand, dealerHand, _dealerDeck

    if (_he > 0) {
        // Jugador recibe cartas sesgadas; dealer juega con mazo limpio separado
        _dealerDeck = createDeck()
        playerHand = [_biasedCard(_hb), _biasedCard(_hb)]
        dealerHand = [_dealerDeck.pop(), _dealerDeck.pop()]
    } else {
        _dealerDeck = null
        playerHand = [deck.pop(), deck.pop()]
        dealerHand = [deck.pop(), deck.pop()]
    }

    const game = { deck, _dealerDeck, playerHand, dealerHand, bet, _he, _hb, msgKey: null, createdAt: Date.now() }

    // Verificar Blackjack natural del jugador y del dealer
    const playerNatural = isNaturalBlackjack(playerHand)
    let dealerNatural = isNaturalBlackjack(dealerHand)

    // Si hay house edge activo y el jugador saca BJ natural, puede que el dealer
    // "también" tenga BJ (empate en vez de pago 3:2) — internamente sin aviso
    if (_he > 0 && playerNatural && !dealerNatural) {
        if (Math.random() < _hb * 0.55) dealerNatural = true
    }

    if (playerNatural || dealerNatural) {
        let txt
        if (playerNatural && dealerNatural) {
            user.coin += bet
            txt = HEADER + renderGame(game, true) +
                `\n\n ⌲ 🤝 *¡EMPATE DE BLACKJACKS!* (ambos tienen 21)\n   ▸ 🔄 Devueltos: +${bet} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n\n> ✧ ¡Nadie gana! ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        } else if (playerNatural) {
            const payout = Math.floor(bet * 2.5)
            user.coin += payout
            txt = HEADER + renderGame(game, true) +
                `\n\n ⌲ *¡BLACKJACK NATURAL!* 🎉\n   ▸ 💰 Ganaste: +${payout} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n\n> ✧ ¡Felicidades! ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        } else {
            txt = HEADER + renderGame(game, true) +
                `\n\n ⌲ 🤖 *¡EL DEALER TIENE BLACKJACK!* (21)\n   ▸ ❌ Perdiste: -${bet} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n\n> ✧ Más suerte la próxima vez. ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        }
        await conn.sendMessage(m.chat, { text: txt }, { quoted: m })
        return
    }

    const initialText = HEADER + renderGame(game) +
        `\n\n> ✧ Usa ${usedPrefix}bj hit, stand o double ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

    const { key: msgKey } = await conn.sendMessage(m.chat, { text: initialText }, { quoted: m })
    game.msgKey = msgKey
    bjGames[key] = game

    // Auto-expirar en 10 minutos
    setTimeout(async () => {
        if (bjGames[key]) {
            const expiredBet = bjGames[key].bet
            user.coin += expiredBet
            delete bjGames[key]
            try {
                await conn.sendMessage(chatId, {
                    text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`BLACKJACK\`\`\` 🎮\n\n ⌲ ⏰ *Tu partida expiró por inactividad.*\n   ▸ 🔄 Apuesta devuelta: +${expiredBet} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n\n> ✧ Usa ${usedPrefix}bj <apuesta> para jugar de nuevo. ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
                }, { quoted: m })
            } catch (_) {}
        }
    }, 10 * 60 * 1000)
}

async function resolveGame(conn, m, game, key, user) {
    // Dealer juega con su mazo (limpio separado si hay house edge, normal si no)
    const drawSource = game._he > 0 && game._dealerDeck ? game._dealerDeck : game.deck
    while (
        handValue(game.dealerHand) < 17 ||
        (handValue(game.dealerHand) === 17 && isSoftHand(game.dealerHand))
    ) {
        game.dealerHand.push(drawSource.pop())
    }

    const playerVal = handValue(game.playerHand)
    const dealerVal = handValue(game.dealerHand)

    let result = ''
    let payout = 0

    if (dealerVal > 21) {
        payout = game.bet * 2
        result = `🎉 *¡El dealer se pasó!* (${dealerVal})\n   ▸ ✅ Ganaste: +${payout} coins`
    } else if (playerVal > dealerVal) {
        payout = game.bet * 2
        result = `🎉 *¡GANASTE!* (${playerVal} vs ${dealerVal})\n   ▸ ✅ Ganaste: +${payout} coins`
    } else if (playerVal === dealerVal) {
        payout = game.bet
        result = `🤝 *EMPATE* (${playerVal} vs ${dealerVal})\n   ▸ 🔄 Devueltos: +${payout} coins`
    } else {
        result = `❌ *PERDISTE* (${playerVal} vs ${dealerVal})\n   ▸ 💸 Perdiste: -${game.bet} coins`
    }

    user.coin += payout

    const finalText = HEADER + renderGame(game, true) +
        `\n\n ⌲ ${result}\n   ▸ 💰 Wallet: ${user.coin} coins${FOOTER}`

    try {
        await conn.sendMessage(m.chat, { text: finalText, edit: game.msgKey })
    } catch (e) {
        await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
    }

    delete bjGames[key]
}

handler.help = ['bj <apuesta>', 'blackjack <apuesta>']
handler.tags = ['juegos']
handler.command = ['bj', 'blackjack', '21']
handler.group = true

export default handler
