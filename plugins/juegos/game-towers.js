// Juego: TOWERS — Sube pisos eligiendo la celda segura en cada fila. ¡Más pisos = mayor multiplicador!
const towersGames = global.towersGames || (global.towersGames = {})

function parseAmount(input, max) {
    if (!input) return 0
    if (/^(all|todo)$/i.test(input)) return Math.floor(max)
    const n = Number(input)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

// Dificultades: define cuántas celdas por fila y cuántas son seguras
const DIFFICULTIES = {
    facil:   { cols: 3, safeCols: 2, label: '🟢 Fácil',   desc: '2 seguras / 3 celdas' },
    medio:   { cols: 3, safeCols: 1, label: '🟡 Medio',   desc: '1 segura / 3 celdas' },
    dificil: { cols: 4, safeCols: 1, label: '🔴 Difícil', desc: '1 segura / 4 celdas' },
}

const TOTAL_FLOORS = 8 // Total de pisos a escalar

// Calcula el multiplicador base por piso según dificultad
function floorMultiplier(diff) {
    // Probabilidad de superar 1 piso
    const prob = diff.safeCols / diff.cols
    // Multiplicador justo ajustado (0.97 de margen de casa)
    return parseFloat((0.97 / prob).toFixed(3))
}

// Multiplicador acumulado tras N pisos superados
function totalMultiplier(diff, floorsCleared) {
    if (floorsCleared === 0) return 1.00
    const base = floorMultiplier(diff)
    return parseFloat((Math.pow(base, floorsCleared)).toFixed(2))
}

// Pre-genera los pisos de la torre (qué celdas son seguras)
function generateTower(diff) {
    const tower = []
    for (let f = 0; f < TOTAL_FLOORS; f++) {
        const floor = []
        const safeCells = new Set()
        while (safeCells.size < diff.safeCols) {
            safeCells.add(Math.floor(Math.random() * diff.cols))
        }
        for (let c = 0; c < diff.cols; c++) {
            floor.push(safeCells.has(c) ? 'safe' : 'trap')
        }
        tower.push(floor)
    }
    return tower
}

// Emojis de celda según estado
function cellEmoji(type, revealed, chosen, col) {
    if (!revealed) return '🟦'
    if (type === 'trap' && chosen === col) return '💀' // elegiste la trampa
    if (type === 'trap') return '💣'                   // trampa no elegida (revelar al fallar)
    if (chosen === col) return '✅'                    // celda segura elegida
    return '🟩'                                        // otra celda segura
}

// Renderiza la torre visualmente (de arriba abajo: piso más alto primero)
function renderTower(game, revealAll = false) {
    const diff = DIFFICULTIES[game.difficulty]
    let display = ''

    for (let f = TOTAL_FLOORS - 1; f >= 0; f--) {
        const floor = game.tower[f]
        const isCurrentFloor = f === game.currentFloor
        const isCleared = f < game.currentFloor
        const isFailed = revealAll && f === game.failedFloor

        let rowLabel = ''
        if (f === TOTAL_FLOORS - 1) rowLabel = '🏆'
        else rowLabel = `${f + 1} `

        let row = `${rowLabel}│`

        for (let c = 0; c < diff.cols; c++) {
            const cellType = floor[c]

            if (isCleared || (isCurrentFloor && game.chosenCells[f] !== undefined)) {
                // Piso ya superado o elegido
                const chosen = game.chosenCells[f]
                row += ' ' + cellEmoji(cellType, true, chosen, c)
            } else if (isFailed) {
                // Revelar el piso donde falló
                const chosen = game.chosenCells[f]
                row += ' ' + cellEmoji(cellType, true, chosen, c)
            } else if (isCurrentFloor) {
                // Piso activo: botones disponibles
                row += ` 🟦`
            } else {
                // Pisos futuros
                row += ` ⬛`
            }
        }
        display += row + '\n'
    }
    return display
}

// Genera las instrucciones de botones para el piso actual
function floorButtons(game, usedPrefix) {
    const diff = DIFFICULTIES[game.difficulty]
    const cols = diff.cols
    let btns = ''
    for (let c = 1; c <= cols; c++) {
        btns += `▸ *${usedPrefix}towers ${c}* — Celda ${c}\n`
    }
    return btns
}

let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const chatId = m.chat
    const user = global.db.data.users[userId]
    if (!Number.isFinite(user.coin)) user.coin = 0

    const args = (text || '').trim().split(/\s+/).filter(Boolean)
    const sub = args[0]?.toLowerCase() || ''

    // === ACCIÓN DURANTE JUEGO ACTIVO ===
    if (towersGames[userId]) {
        const game = towersGames[userId]
        const diff = DIFFICULTIES[game.difficulty]

        // Cobrar
        if (sub === 'cash' || sub === 'cobrar' || sub === 'retirar') {
            if (game.currentFloor === 0) {
                return m.reply(`⚠️ Sube al menos *1 piso* antes de cobrar.`)
            }
            clearTimeout(game.timeout)
            const multi = totalMultiplier(diff, game.currentFloor)
            const winnings = Math.floor(game.bet * multi)
            const profit = Math.floor(winnings - game.bet)
            user.coin = Math.floor(user.coin + winnings)
            delete towersGames[userId]

            const grid = renderTower(game)
            try {
                await conn.sendMessage(chatId, {
                    text: `🏰 *T O W E R S* 🏰\n━━━━━━━━━━━━━━━\n\n${grid}\n✅ *¡Bajaste con tus ganancias!*\n🏢 Pisos: *${game.currentFloor}/${TOTAL_FLOORS}*\n📊 Multiplicador: *x${multi.toFixed(2)}*\n> 🪙 Ganancia: *+${profit} coins*\n> 💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`,
                    edit: game.msgKey
                })
            } catch (e) {
                await conn.sendMessage(chatId, {
                    text: `✅ *Cobrado!* x${multi.toFixed(2)}\n🪙 +${profit} coins | 💰 ${user.coin} coins`
                }, { quoted: m })
            }
            return
        }

        // Elegir celda (número 1 a N según dificultad)
        const cellChoice = parseInt(sub) - 1 // 0-indexed
        if (!Number.isNaN(cellChoice) && cellChoice >= 0 && cellChoice < diff.cols) {
            const floor = game.tower[game.currentFloor]
            const cellType = floor[cellChoice]
            game.chosenCells[game.currentFloor] = cellChoice

            // Animación de suspenso
            try {
                await conn.sendMessage(chatId, {
                    text: `🏰 *T O W E R S* 🏰\n━━━━━━━━━━━━━━━\n\n${renderTower(game)}\n⏳ Revelando celda ${cellChoice + 1}...\n━━━━━━━━━━━━━━━`,
                    edit: game.msgKey
                })
            } catch (e) { }

            await new Promise(r => setTimeout(r, 700))

            if (cellType === 'trap') {
                // PERDIÓ
                clearTimeout(game.timeout)
                game.failedFloor = game.currentFloor
                delete towersGames[userId]

                const grid = renderTower(game, true)
                try {
                    await conn.sendMessage(chatId, {
                        text: `🏰 *T O W E R S* 🏰\n━━━━━━━━━━━━━━━\n\n${grid}\n💀 *¡TRAMPA! Caíste en el piso ${game.currentFloor + 1}*\n❌ Perdiste: *${game.bet} coins*\n> 💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`,
                        edit: game.msgKey
                    })
                } catch (e) {
                    await conn.sendMessage(chatId, {
                        text: `💀 *¡TRAMPA!* Perdiste *${game.bet} coins*\n> 💰 Wallet: ${user.coin} coins`
                    }, { quoted: m })
                }
                return
            }

            // Celda segura: subir piso
            game.currentFloor++
            const multi = totalMultiplier(diff, game.currentFloor)
            const potential = Math.floor(game.bet * multi)

            // ¿Llegó a la cima?
            if (game.currentFloor === TOTAL_FLOORS) {
                clearTimeout(game.timeout)
                const profit = Math.floor(potential - game.bet)
                user.coin = Math.floor(user.coin + potential)
                delete towersGames[userId]

                const grid = renderTower(game)
                try {
                    await conn.sendMessage(chatId, {
                        text: `🏰 *T O W E R S* 🏰\n━━━━━━━━━━━━━━━\n\n${grid}\n🏆 *¡¡¡LLEGASTE A LA CIMA!!!* 🏆\n📊 Multiplicador: *x${multi.toFixed(2)}*\n🪙 Ganancia: *+${profit} coins*\n> 💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`,
                        edit: game.msgKey
                    })
                } catch (e) { }
                return
            }

            // Continuar subiendo
            const nextMulti = totalMultiplier(diff, game.currentFloor + 1)
            const nextPotential = Math.floor(game.bet * nextMulti)
            const grid = renderTower(game)

            try {
                await conn.sendMessage(chatId, {
                    text: `🏰 *T O W E R S* 🏰\n━━━━━━━━━━━━━━━\n\n${grid}\n✅ *¡Piso ${game.currentFloor} superado!*\n📊 Multiplicador actual: *x${multi.toFixed(2)}*\n💰 Si cobras: *${potential} coins*\n📈 Siguiente piso: *x${nextMulti.toFixed(2)}* → *${nextPotential} coins*\n\nElige una celda del piso ${game.currentFloor + 1}:\n${floorButtons(game, usedPrefix)}▸ *${usedPrefix}towers cash* — Cobrar ${potential} coins\n━━━━━━━━━━━━━━━`,
                    edit: game.msgKey
                })
            } catch (e) { }
            return
        }

        // Respuesta por defecto si manda algo inválido durante el juego
        const multi = totalMultiplier(diff, game.currentFloor)
        const potential = Math.floor(game.bet * multi)
        return m.reply(
            `🏰 *Juego activo — Piso ${game.currentFloor + 1}/${TOTAL_FLOORS}*\n\n` +
            `Elige celda del piso ${game.currentFloor + 1}:\n${floorButtons(game, usedPrefix)}` +
            `▸ *${usedPrefix}towers cash* — Cobrar *${potential} coins*`
        )
    }

    // === CREAR JUEGO NUEVO: towers <apuesta> [dificultad] ===
    const amount = parseAmount(sub, user.coin)
    const diffKey = (['facil', 'medio', 'dificil', 'easy', 'hard', 'normal'].includes(args[1]?.toLowerCase()))
        ? (args[1].toLowerCase() === 'easy' ? 'facil' : args[1].toLowerCase() === 'hard' ? 'dificil' : args[1].toLowerCase() === 'normal' ? 'medio' : args[1].toLowerCase())
        : 'medio'

    if (amount < 10) {
        return m.reply(
            `🏰 *T O W E R S*\n` +
            `━━━━━━━━━━━━━━━\n` +
            `Escala la torre eligiendo celdas seguras.\n` +
            `¡Cada piso multiplica tu apuesta!\n\n` +
            `📌 Uso: *${usedPrefix}towers <apuesta> [dificultad]*\n` +
            `🪙 Mínimo: *10 coins*\n\n` +
            `🎚️ *Dificultades:*\n` +
            `▸ *facil* — 2 celdas seguras / 3 (x1.45 por piso)\n` +
            `▸ *medio* — 1 celda segura / 3 (x2.91 por piso)\n` +
            `▸ *dificil* — 1 celda segura / 4 (x3.88 por piso)\n\n` +
            `📊 *Ejemplo (medio, 8 pisos completos):*\n` +
            `▸ 1 piso → *x2.91*\n` +
            `▸ 3 pisos → *x24.6*\n` +
            `▸ 5 pisos → *x208* 🚀\n` +
            `▸ 8 pisos → *x14.000+* 🏆\n\n` +
            `> 💰 Wallet: *${user.coin} coins*\n` +
            `━━━━━━━━━━━━━━━`
        )
    }

    if (amount > user.coin) return m.reply(`❌ No tienes suficientes coins.\n> 💰 Wallet: *${user.coin}*`)

    const diff = DIFFICULTIES[diffKey]
    user.coin = Math.floor(user.coin - amount)
    const tower = generateTower(diff)

    const game = {
        bet: amount,
        difficulty: diffKey,
        tower,
        currentFloor: 0,
        chosenCells: {},
        failedFloor: -1,
        msgKey: null,
        timeout: null
    }

    const nextMulti = totalMultiplier(diff, 1)
    const nextPotential = Math.floor(amount * nextMulti)
    const grid = renderTower(game)

    const { key: msgKey } = await conn.sendMessage(chatId, {
        text: `🏰 *T O W E R S* 🏰\n━━━━━━━━━━━━━━━\n\n${grid}\n💰 Apuesta: *${amount} coins* | ${diff.label}\n📊 ${diff.desc}\n\nElige una celda del piso 1:\n${floorButtons(game, usedPrefix)}▸ *${usedPrefix}towers cash* — Cobrar\n━━━━━━━━━━━━━━━`
    }, { quoted: m })

    game.msgKey = msgKey
    game.timeout = setTimeout(() => {
        if (towersGames[userId]) delete towersGames[userId]
    }, 10 * 60 * 1000)

    towersGames[userId] = game
}

handler.help = ['towers <apuesta> [facil/medio/dificil]']
handler.tags = ['juegos']
handler.command = ['towers', 'tower', 'torre', 'torres']
handler.group = true

export default handler
