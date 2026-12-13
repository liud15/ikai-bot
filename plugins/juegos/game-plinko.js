import { randomInt } from 'node:crypto'

// Juego: PLINKO — compatible con Baileys 7.x (ESM)

const CONFIG = Object.freeze({
    ROWS: 8,
    MIN_BET: 10,
    FRAME_DELAY: 350,
    FINAL_DELAY: 500,
    MAX_BET: 1_000_000_000,
    MULTIPLIERS: Object.freeze([5, 2, 1, 0.5, 0.3, 0.5, 1, 2, 5]),
    MULTIPLIER_SYMBOLS: Object.freeze(['◆', '◇', '○', '▽', '✕', '▽', '○', '◇', '◆'])
})

const activeGames = new Set()
const numberFormatter = new Intl.NumberFormat('es-ES')

const delay = ms => new Promise(resolve => setTimeout(resolve, ms))
const formatCoins = value => numberFormatter.format(Math.trunc(value))
const formatMultiplier = value => Number.isInteger(value) ? `${value}.0` : String(value)

function normalizeWallet(value) {
    const coins = Number(value)
    return Number.isSafeInteger(coins) && coins >= 0 ? coins : 0
}

function parseAmount(input, wallet) {
    const raw = String(input ?? '').trim()

    if (!raw) return { ok: false, reason: 'empty' }
    if (/^(all|todo)$/i.test(raw)) return { ok: true, amount: wallet }
    if (!/^\d+$/.test(raw)) return { ok: false, reason: 'invalid' }

    const amount = Number(raw)
    if (!Number.isSafeInteger(amount)) return { ok: false, reason: 'invalid' }

    return { ok: true, amount }
}

function simulatePlinko() {
    let slot = 0
    const path = [{ step: 0, slot: 0, direction: null }]

    for (let step = 1; step <= CONFIG.ROWS; step++) {
        const goRight = randomInt(2) === 1
        if (goRight) slot++

        path.push({
            step,
            slot,
            direction: goRight ? '→' : '←'
        })
    }

    return {
        finalPosition: slot,
        path
    }
}

function renderBoard(path, currentStep) {
    const lines = []

    for (let row = 0; row <= CONFIG.ROWS; row++) {
        const cells = []

        for (let col = 0; col <= row; col++) {
            const isBall = row === currentStep && path[row]?.slot === col
            const isTrail = row < currentStep && path[row]?.slot === col

            cells.push(isBall ? '●' : isTrail ? '·' : '○')
        }

        lines.push(`${' '.repeat(CONFIG.ROWS - row)}${cells.join(' ')}`)
    }

    return `\`\`\`\n${lines.join('\n')}\n\`\`\``
}

function renderMultipliers(selectedPosition = -1) {
    return CONFIG.MULTIPLIERS
        .map((multiplier, index) => {
            const value = `×${formatMultiplier(multiplier)}`
            return index === selectedPosition ? `*${value}*` : value
        })
        .join(' · ')
}

function buildGameText({ path, step, amount, wallet, status, direction = '', finalPosition = -1, payout = 0 }) {
    const isFinal = finalPosition >= 0
    const multiplier = isFinal ? CONFIG.MULTIPLIERS[finalPosition] : null
    const profit = payout - amount

    const lines = [
        '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
        ' 🎮 ```PLINKO``` 🎮',
        '',
        renderBoard(path, step),
        '',
        ` ⌲ *Multiplicadores:*`,
        `   ▸ ${renderMultipliers(finalPosition)}`
    ]

    if (isFinal) {
        const icon = profit > 0 ? '✅' : profit === 0 ? '🔸' : '❌'
        const label = profit > 0 ? '¡Ganaste!' : profit === 0 ? 'Recuperaste' : 'Mala suerte'
        lines.push('')
        lines.push(` ⌲ *${label}* ${icon} (×${formatMultiplier(multiplier)})`)
        lines.push(
            profit >= 0
                ? `   ▸ 🪙 Ganancia: +${formatCoins(profit)} coins`
                : `   ▸ 📉 Pérdida: -${formatCoins(Math.abs(profit))} coins`
        )
        lines.push(`   ▸ 💰 Wallet: ${formatCoins(wallet)} coins`)
        lines.push('')
        lines.push('> ✧ ¡El juego ha terminado! ✧')
    } else {
        lines.push('')
        lines.push(` ⌲ *${status}* ${direction ? ` ${direction}` : ''}`)
        lines.push(`   ▸ 🪙 Apuesta: ${formatCoins(amount)} coins`)
        lines.push(`   ▸ 💰 Wallet: ${formatCoins(wallet)} coins`)
        lines.push('')
        lines.push('> ✧ Cayendo... ✧')
    }
    
    lines.push('*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*')
    return lines.join('\n')
}

function buildHelpText(usedPrefix, wallet) {
    const p = usedPrefix || '.'
    return [
        '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
        ' 🎮 ```PLINKO``` 🎮',
        '',
        ` ⌲ *Uso:* \`${p}plinko <apuesta>\` o \`${p}plinko todo\``,
        ` ⌲ *Mínimo:* ${formatCoins(CONFIG.MIN_BET)} coins`,
        '',
        ' ⌲ *Multiplicadores:*',
        `   ▸ ◆ ×5.0  ◇ ×2.0  ○ ×1.0  ▽ ×0.5  ✕ ×0.3`,
        '',
        `> ✧ Deja caer una bola por 8 filas de pines. Tu saldo: ${formatCoins(wallet)} coins ✧`,
        '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*'
    ].join('\n')
}

async function editMessage(conn, chat, key, text) {
    try {
        await conn.sendMessage(chat, { text, edit: key })
        return true
    } catch (error) {
        console.error('[PLINKO] No se pudo editar el mensaje:', error?.message || error)
        return false
    }
}

let handler = async (m, { conn, text, usedPrefix }) => {
    const user = global.db?.data?.users?.[m.sender]
    if (!user) return m.reply('✕ No se encontraron tus datos de usuario.')

    user.coin = normalizeWallet(user.coin)

    const parsed = parseAmount(text, user.coin)
    if (!parsed.ok) return m.reply(buildHelpText(usedPrefix, user.coin))

    const amount = parsed.amount

    if (amount < CONFIG.MIN_BET) {
        return m.reply(`▼ Mínimo *${formatCoins(CONFIG.MIN_BET)}* coins  ·  ◈ *${formatCoins(user.coin)}* coins`)
    }

    if (amount > CONFIG.MAX_BET) {
        return m.reply(`▼ Máximo *${formatCoins(CONFIG.MAX_BET)}* coins`)
    }

    if (amount > user.coin) {
        return m.reply(`▼ Saldo insuficiente  ·  ◈ *${formatCoins(user.coin)}* coins`)
    }

    const gameId = m.sender
    if (activeGames.has(gameId)) {
        return m.reply('◌ Ya tienes una partida de Plinko en curso.')
    }

    activeGames.add(gameId)

    let betCharged = false
    let gameSettled = false

    try {
        // Se descuenta antes del primer await para evitar apuestas simultáneas.
        user.coin -= amount
        betCharged = true

        const { finalPosition, path } = simulatePlinko()
        const multiplier = CONFIG.MULTIPLIERS[finalPosition]
        const payout = Math.floor(amount * multiplier)

        const loading = await conn.sendMessage(m.chat, {
            text: buildGameText({
                path,
                step: 0,
                amount,
                wallet: user.coin,
                status: 'Soltando bola...'
            })
        }, { quoted: m })

        for (const step of [2, 4, 6, 8]) {
            await delay(CONFIG.FRAME_DELAY)

            await editMessage(
                conn,
                m.chat,
                loading.key,
                buildGameText({
                    path,
                    step,
                    amount,
                    wallet: user.coin,
                    status: 'Cayendo...',
                    direction: path[step].direction
                })
            )
        }

        await delay(CONFIG.FINAL_DELAY)

        user.coin += payout
        gameSettled = true

        const finalText = buildGameText({
            path,
            step: CONFIG.ROWS,
            amount,
            wallet: user.coin,
            status: 'Resultado',
            finalPosition,
            payout
        })

        const edited = await editMessage(conn, m.chat, loading.key, finalText)

        // Si WhatsApp rechaza la edición, se envía el resultado como mensaje nuevo.
        if (!edited) {
            await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
        }
    } catch (error) {
        console.error('[PLINKO] Error durante la partida:', error)

        if (betCharged && !gameSettled) {
            user.coin += amount
        }

        await m.reply(
            `▲ Ocurrió un error durante la partida.${!gameSettled ? '\nLa apuesta fue reembolsada.' : ''}`
        ).catch(() => null)
    } finally {
        activeGames.delete(gameId)
    }
}

handler.help = ['plinko <apuesta>']
handler.tags = ['juegos']
handler.command = ['plinko', 'plk']
handler.group = true

export default handler
