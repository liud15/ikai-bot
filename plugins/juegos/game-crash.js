// Juego: CRASH — Multiplicador que sube hasta crashear. ¡Retírate antes!
const crashGames = global.crashGames || (global.crashGames = {})

function parseAmount(input, max) {
    if (!input) return 0
    if (/^(all|todo)$/i.test(input)) return Math.floor(max)
    const n = Number(input)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

// Genera el punto de crash usando una distribución que favorece números bajos
// pero permite multiplicadores muy altos (similar a casinos reales)
function generateCrashPoint() {
    // ~33% crashea antes de 1.5x, ~50% antes de 2x, permite hasta 100x+
    const r = Math.random()
    if (r < 0.01) return 1.00 // 1% crash inmediato
    const crash = Math.max(1.00, parseFloat((0.99 / (1 - Math.random())).toFixed(2)))
    return Math.min(crash, 200.00) // tope de 200x
}

function getMultiplierEmoji(mult) {
    if (mult < 1.5) return '💀'
    if (mult < 2.0) return '😬'
    if (mult < 3.0) return '🟡'
    if (mult < 5.0) return '🟠'
    if (mult < 10.0) return '🔥'
    return '🚀'
}

function renderCrashBar(current, crashed = false) {
    const MAX_DISPLAY = 10
    const fill = Math.min(current / MAX_DISPLAY, 1)
    const barLen = 14
    const filled = Math.round(fill * barLen)
    const bar = '█'.repeat(filled) + '░'.repeat(barLen - filled)
    const icon = crashed ? '💥' : '🚀'
    return `${icon} [${bar}] ${crashed ? '💥' : `x${current.toFixed(2)}`}`
}

let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const chatId = m.chat
    const user = global.db.data.users[userId]
    if (!Number.isFinite(user.coin)) user.coin = 0

    const sub = (text || '').trim().toLowerCase()

    // === COMANDO CASH-OUT durante juego activo ===
    if (crashGames[userId]) {
        const game = crashGames[userId]

        if (sub === 'cash' || sub === 'cobrar' || sub === 'out' || sub === 'retirar') {
            if (game.crashed) {
                return m.reply(`💥 ¡Ya crasheó! Era *x${game.crashPoint.toFixed(2)}*`)
            }

            clearTimeout(game.autoResolveTimeout)
            const currentMult = game.currentMult
            const winnings = Math.floor(game.bet * currentMult)
            const profit = Math.floor(winnings - game.bet)
            user.coin = Math.floor(user.coin + winnings)
            delete crashGames[userId]

            try {
                await conn.sendMessage(chatId, {
                    text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`CRASH\`\`\` 🎮\n\n${renderCrashBar(currentMult)}\n\n ⌲ *¡TE RETIRASTE A TIEMPO!* ✅\n   ▸ 📊 Multiplicador: x${currentMult.toFixed(2)}\n   ▸ 🪙 Ganancia: +${profit} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                    edit: game.msgKey
                })
            } catch (e) {
                await conn.sendMessage(chatId, {
                    text: `✅ *¡Te retiraste!* x${currentMult.toFixed(2)}\n🪙 +${profit} coins | 💰 ${user.coin} coins`
                }, { quoted: m })
            }
            return
        }

        return m.reply(`🚀 ¡Tienes un juego activo!\n▸ *${usedPrefix}crash cash* — Retirar ahora`)
    }

    // === CREAR NUEVO JUEGO ===
    const amount = parseAmount(sub, user.coin)

    if (amount < 10) {
        return m.reply(
            `🚀 *C R A S H*\n` +
            `━━━━━━━━━━━━━━━\n` +
            `El multiplicador sube sin parar...\n` +
            `¡Retírate antes de que CRASHEE!\n\n` +
            `📌 Uso: *${usedPrefix}crash <apuesta>*\n` +
            `🪙 Mínimo: *10 coins*\n\n` +
            `📊 *Ejemplo de multiplicadores:*\n` +
            `▸ x1.5 → ganas 50% de tu apuesta\n` +
            `▸ x2.0 → doblas tu apuesta\n` +
            `▸ x5.0 → 🔥 quintuples\n` +
            `▸ x10+ → 🚀 ¡Modo cohete!\n\n` +
            `⚠️ *El crash puede ocurrir en cualquier momento*\n\n` +
            `💰 Wallet: *${user.coin} coins*\n` +
            `━━━━━━━━━━━━━━━`
        )
    }

    if (amount > user.coin) return m.reply(`❌ No tienes suficientes coins.\n💰 Wallet: *${user.coin}*`)

    user.coin = Math.floor(user.coin - amount)
    const crashPoint = generateCrashPoint()

    // Frames de multiplicadores que se mostrarán antes del crash
    const steps = []
    const checkpoints = [1.10, 1.25, 1.50, 1.75, 2.00, 2.50, 3.00, 4.00, 5.00, 7.50, 10.0, 15.0, 20.0, 30.0, 50.0]
    for (const step of checkpoints) {
        if (step < crashPoint) steps.push(parseFloat(step.toFixed(2)))
    }

    // Siempre añadir el punto final (crash)
    const game = {
        bet: amount,
        crashPoint,
        crashed: false,
        currentMult: 1.00,
        msgKey: null,
        autoResolveTimeout: null
    }

    const initialMsg = await conn.sendMessage(chatId, {
        text: `🚀 *C R A S H* 🚀\n━━━━━━━━━━━━━━━\n\n${renderCrashBar(1.00)}\n\n⏳ Despegando...\n💰 Apuesta: *${amount} coins*\n\n▸ *${usedPrefix}crash cash* — Retirar\n━━━━━━━━━━━━━━━`
    }, { quoted: m })

    game.msgKey = initialMsg.key
    crashGames[userId] = game

    // Animar subida del multiplicador
    const delay = (ms) => new Promise(r => setTimeout(r, ms))

    const animateSteps = async () => {
        for (const mult of steps) {
            if (!crashGames[userId]) return // Si ya cobró, parar
            game.currentMult = mult
            const emoji = getMultiplierEmoji(mult)
            try {
                await conn.sendMessage(chatId, {
                    text: `🚀 *C R A S H* 🚀\n━━━━━━━━━━━━━━━\n\n${renderCrashBar(mult)}\n\n${emoji} Multiplicador: *x${mult.toFixed(2)}*\n💰 Apuesta: *${amount} coins*\n💰 Si cobras ahora: *${Math.floor(amount * mult)} coins*\n\n▸ *${usedPrefix}crash cash* — ¡Retirar!\n━━━━━━━━━━━━━━━`,
                    edit: game.msgKey
                })
            } catch (e) { }
            // Más rápido a medida que sube (tensión creciente)
            const wait = mult < 2 ? 800 : mult < 5 ? 600 : mult < 10 ? 500 : 400
            await delay(wait)
        }

        // Si llegamos aquí, crasheó
        if (!crashGames[userId]) return
        game.crashed = true
        delete crashGames[userId]

        // El jugador no cobró: perdió
        try {
            await conn.sendMessage(chatId, {
                text: `🚀 *C R A S H* 🚀\n━━━━━━━━━━━━━━━\n\n${renderCrashBar(crashPoint, true)}\n\n💥 *¡CRASH en x${crashPoint.toFixed(2)}!* 💥\n\n❌ No cobraste a tiempo\n💸 Perdiste: *${amount} coins*\n💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`,
                edit: game.msgKey
            })
        } catch (e) {
            await conn.sendMessage(chatId, {
                text: `💥 *¡CRASH en x${crashPoint.toFixed(2)}!*\n❌ Perdiste *${amount} coins*\n💰 Wallet: *${user.coin} coins*`
            }, { quoted: m })
        }
    }

    // Timeout de seguridad: si pasa demasiado tiempo, resolver automáticamente
    game.autoResolveTimeout = setTimeout(() => {
        if (crashGames[userId]) {
            game.crashed = true
            delete crashGames[userId]
        }
    }, 5 * 60 * 1000)

    // Ejecutar animación sin bloquear
    animateSteps().catch(() => { })
}

handler.help = ['crash <apuesta>']
handler.tags = ['juegos']
handler.command = ['crash', 'crsh']
handler.group = true

export default handler
