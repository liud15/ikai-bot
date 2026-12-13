// Juego: MINES — Campo de minas con apuesta progresiva. ¡Destapa casillas y cobra antes de explotar!
const minesGames = global.minesGames || (global.minesGames = {})

function parseAmount(input, max) {
    if (!input) return 0
    if (/^(all|todo)$/i.test(input)) return Math.floor(max)
    const n = Number(input)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

const GRID_SIZE = 25 // 5x5
const MIN_MINES = 1
const MAX_MINES = 20

// Calcula el multiplicador según minas y casillas destapadas
// Fórmula basada en probabilidad: cuanto más arriesgado, mayor el pago
function calcMultiplier(totalMines, revealed) {
    if (revealed === 0) return 1.00
    let prob = 1
    let safeCells = GRID_SIZE - totalMines
    for (let i = 0; i < revealed; i++) {
        prob *= (safeCells - i) / (GRID_SIZE - i)
    }
    const multi = Math.max(1.00, parseFloat((0.97 / prob).toFixed(2)))
    return multi
}

// Genera posiciones de minas aleatoriamente
function placeMines(count) {
    const positions = new Set()
    while (positions.size < count) {
        positions.add(Math.floor(Math.random() * GRID_SIZE))
    }
    return positions
}

// Renderiza la cuadrícula 5x5
function renderGrid(game, revealAll = false) {
    let grid = ''
    for (let i = 0; i < GRID_SIZE; i++) {
        if (i % 5 === 0 && i !== 0) grid += '\n'
        if (game.revealed.has(i)) {
            grid += '💎' // casilla segura destapada
        } else if (revealAll && game.mines.has(i)) {
            grid += '💣' // revelar minas al final
        } else if (revealAll) {
            grid += '✅' // revelar casillas seguras no tocadas
        } else {
            grid += '🟦' // casilla sin destapar
        }
    }
    return grid
}

let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const chatId = m.chat
    const user = global.db.data.users[userId]
    if (!Number.isFinite(user.coin)) user.coin = 0

    const args = (text || '').trim().split(/\s+/).filter(Boolean)
    const sub = args[0]?.toLowerCase() || ''

    // === ACCIÓN DURANTE JUEGO ACTIVO ===
    if (minesGames[userId]) {
        const game = minesGames[userId]

        // Cobrar
        if (sub === 'cash' || sub === 'cobrar' || sub === 'retirar') {
            if (game.revealed.size === 0) {
                return m.reply(`⚠️ Destapa al menos *1 casilla* antes de cobrar.`)
            }

            clearTimeout(game.timeout)
            const multi = calcMultiplier(game.totalMines, game.revealed.size)
            const winnings = Math.floor(game.bet * multi)
            const profit = Math.floor(winnings - game.bet)
            user.coin = Math.floor(user.coin + winnings)
            delete minesGames[userId]

            const grid = renderGrid(game, true)
            try {
                await conn.sendMessage(chatId, {
                    text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`MINES\`\`\` 🎮\n\n${grid}\n\n ⌲ *¡Cobrado con éxito!* ✅\n   ▸ 🔮 Casillas: ${game.revealed.size} destapadas\n   ▸ 📊 Multiplicador: x${multi.toFixed(2)}\n   ▸ 🪙 Ganancia: +${profit} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                    edit: game.msgKey
                })
            } catch (e) {
                await conn.sendMessage(chatId, {
                    text: `✅ *Cobrado!* x${multi.toFixed(2)}\n🪙 +${profit} coins | 💰 ${user.coin} coins`
                }, { quoted: m })
            }
            return
        }

        // Destapar casilla (número 1-25)
        const cellNum = parseInt(sub)
        if (!Number.isNaN(cellNum) && cellNum >= 1 && cellNum <= 25) {
            const cellIdx = cellNum - 1

            if (game.revealed.has(cellIdx)) {
                return m.reply(`⚠️ La casilla *${cellNum}* ya está destapada. Elige otra del 1 al 25.`)
            }

            // ¿Es mina?
            if (game.mines.has(cellIdx)) {
                clearTimeout(game.timeout)
                game.revealed.add(cellIdx)
                delete minesGames[userId]

                const grid = renderGrid(game, true)
                try {
                    await conn.sendMessage(chatId, {
                        text: `💣 *M I N E S* 💣\n━━━━━━━━━━━━━━━\n\n${grid}\n\n💥 *¡BOOM! Pisaste una mina!*\n❌ Perdiste: *${game.bet} coins*\n💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`,
                        edit: game.msgKey
                    })
                } catch (e) {
                    await conn.sendMessage(chatId, {
                        text: `💥 *¡MINA! Perdiste ${game.bet} coins*\n💰 Wallet: ${user.coin} coins`
                    }, { quoted: m })
                }
                return
            }

            // Casilla segura
            game.revealed.add(cellIdx)
            const safeLeft = GRID_SIZE - game.totalMines - game.revealed.size
            const multi = calcMultiplier(game.totalMines, game.revealed.size)
            const potential = Math.floor(game.bet * multi)

            // Si destapó todas las casillas seguras, gana automáticamente
            if (safeLeft === 0) {
                clearTimeout(game.timeout)
                const profit = Math.floor(potential - game.bet)
                user.coin = Math.floor(user.coin + potential)
                delete minesGames[userId]

                const grid = renderGrid(game, true)
                try {
                    await conn.sendMessage(chatId, {
                        text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`MINES\`\`\` 🎮\n\n${grid}\n\n ⌲ *¡TABLERO COMPLETO!* 🏆\n   ▸ 📊 Multiplicador: x${multi.toFixed(2)}\n   ▸ 🪙 Ganancia: +${profit} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                        edit: game.msgKey
                    })
                } catch (e) { }
                return
            }

            const grid = renderGrid(game)
            try {
                await conn.sendMessage(chatId, {
                    text: `💣 *M I N E S* 💣\n━━━━━━━━━━━━━━━\n\n${grid}\n\n💎 *¡Seguro!* Casilla ${cellNum} despejada\n🔮 Destapadas: *${game.revealed.size}* | Seguras restantes: *${safeLeft}*\n📊 Multiplicador actual: *x${multi.toFixed(2)}*\n💰 Si cobras: *${potential} coins*\n\n▸ Escribe un número (1-25) para destapar\n▸ *${usedPrefix}mines cash* — Cobrar ${potential} coins\n━━━━━━━━━━━━━━━`,
                    edit: game.msgKey
                })
            } catch (e) { }
            return
        }

        // Si mandó otro texto durante juego activo
        const multi = calcMultiplier(game.totalMines, game.revealed.size)
        const potential = Math.floor(game.bet * multi)
        const grid = renderGrid(game)
        return m.reply(
            `💣 *Juego activo*\n\n${grid}\n\n` +
            `▸ Escribe un número *1-25* para destapar\n` +
            `▸ *${usedPrefix}mines cash* — Cobrar *${potential} coins*`
        )
    }

    // === CREAR JUEGO NUEVO: mines <apuesta> [minas] ===
    const amount = parseAmount(sub, user.coin)
    let totalMines = parseInt(args[1]) || 3

    if (totalMines < MIN_MINES) totalMines = MIN_MINES
    if (totalMines > MAX_MINES) totalMines = MAX_MINES

    if (amount < 10) {
        return m.reply(
            `💣 *M I N E S*\n` +
            `━━━━━━━━━━━━━━━\n` +
            `Destapa casillas del tablero 5×5.\n` +
            `¡Evita las minas y cobra cuando quieras!\n\n` +
            `📌 Uso: *${usedPrefix}mines <apuesta> [minas]*\n` +
            `🪙 Mínimo: *10 coins*\n\n` +
            `📊 *Minas vs. Multiplicador potencial:*\n` +
            `▸ 1 mina  → hasta *x1.96*\n` +
            `▸ 3 minas → hasta *x5.6* 🟡\n` +
            `▸ 5 minas → hasta *x24x* 🔥\n` +
            `▸ 10 minas→ hasta *x164x* 🚀\n\n` +
            `⚠️ *Más minas = más riesgo y más premio*\n\n` +
            `💰 Wallet: *${user.coin} coins*\n` +
            `━━━━━━━━━━━━━━━`
        )
    }

    if (amount > user.coin) return m.reply(`❌ No tienes suficientes coins.\n💰 Wallet: *${user.coin}*`)

    user.coin = Math.floor(user.coin - amount)
    const mines = placeMines(totalMines)

    const game = {
        bet: amount,
        totalMines,
        mines,
        revealed: new Set(),
        msgKey: null,
        timeout: null
    }

    const grid = renderGrid(game)
    const { key: msgKey } = await conn.sendMessage(chatId, {
        text: `💣 *M I N E S* 💣\n━━━━━━━━━━━━━━━\n\n${grid}\n\n💰 Apuesta: *${amount} coins* | 💣 Minas: *${totalMines}*\n\n▸ Escribe un número *1-25* para destapar\n▸ *${usedPrefix}mines cash* — Cobrar\n━━━━━━━━━━━━━━━`
    }, { quoted: m })

    game.msgKey = msgKey
    game.timeout = setTimeout(() => {
        if (minesGames[userId]) delete minesGames[userId]
    }, 10 * 60 * 1000)

    minesGames[userId] = game
}

handler.help = ['mines <apuesta> [minas]']
handler.tags = ['juegos']
handler.command = ['mines', 'minas', 'mine']
handler.group = true

export default handler
