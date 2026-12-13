let handler = async (m, { conn, args, usedPrefix, command }) => {
    let user = global.db.data.users[m.sender]
    if (!user) return

    user.health = Number.isFinite(user.health) ? user.health : 1000
    user.coin = Number.isFinite(user.coin) ? user.coin : 0
    user.diamond = Number.isFinite(user.diamond) ? user.diamond : 0

    let maxHealth = 1000 // Límite de vida máximo
    if (user.health >= maxHealth) return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 🏥 *SALUD ÓPTIMA* 🏥\n\n` +
        ` ⌲ Tu salud ya se encuentra al máximo nivel.\n\n` +
        `   ▸ Estado : *${user.health.toLocaleString()} / ${maxHealth.toLocaleString()}*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )

    let healCostPerPoint = 15 // Cuántas monedas cuesta curar 1 punto de vida
    let pointsNeeded = maxHealth - user.health

    // --- Curación Premium (1 Diamante cura todo) ---
    if (args[0] && (args[0].toLowerCase() === 'max' || args[0].toLowerCase() === 'premium')) {
        let diamantesCost = 1
        if (user.diamond < diamantesCost) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ❌ *TRATAMIENTO VIP DENEGADO* ❌\n\n` +
                ` ⌲ No cuentas con los *${diamantesCost} diamantes* requeridos.\n\n` +
                `> ✧ Usa *${usedPrefix + command}* para pagar con monedas ✧\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        user.diamond -= diamantesCost
        user.health = maxHealth
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ✨ *TRATAMIENTO VIP* ✨\n\n` +
            ` ⌲ Los doctores han restaurado toda tu salud.\n\n` +
            `   ▸ Costo : *${diamantesCost} diamante(s)*\n` +
            `   ▸ Salud Actual : *${user.health.toLocaleString()}*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // --- Curación Estándar (Monedas) ---
    let totalCost = pointsNeeded * healCostPerPoint

    if (user.coin < totalCost) {
        // No tiene dinero para curarse entero, curamos lo que pueda pagar
        let canHealPts = Math.floor(user.coin / healCostPerPoint)

        if (canHealPts < 1) {
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ❌ *SIN FONDOS MÉDICOS* ❌\n\n` +
                ` ⌲ No posees monedas suficientes ni para una venda.\n\n` +
                `   ▸ Costo unitario : *${healCostPerPoint} coins / pt*\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        let partialCost = canHealPts * healCostPerPoint
        user.coin -= partialCost
        user.health += canHealPts

        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🩹 *CURACIÓN PARCIAL* 🩹\n\n` +
            ` ⌲ El hospital usó todos tus fondos para curarte.\n\n` +
            `   ▸ Costo : *${partialCost.toLocaleString()} coins*\n` +
            `   ▸ Puntos recuperados : *${canHealPts.toLocaleString()}*\n` +
            `   ▸ Salud Actual : *${user.health.toLocaleString()} / ${maxHealth.toLocaleString()}*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    } else {
        // Puede pagar la curación completa
        user.coin -= totalCost
        user.health = maxHealth
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🏥 *TRATAMIENTO COMPLETO* 🏥\n\n` +
            ` ⌲ Has sido curado exitosamente.\n\n` +
            `   ▸ Costo : *${totalCost.toLocaleString()} coins*\n` +
            `   ▸ Puntos recuperados : *${pointsNeeded.toLocaleString()}*\n` +
            `   ▸ Salud Actual : *${user.health.toLocaleString()} / ${maxHealth.toLocaleString()}*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }
}

handler.help = ['heal', 'heal max', 'curar']
handler.tags = ['economy']
handler.command = ['heal', 'hospital', 'curar']
handler.group = true

export default handler
