/**
 * economia-pago.js — Enviar solicitudes de pago de WhatsApp
 * ────────────────────────────────────────────────────────────────────
 * Usa el protocolo requestPaymentMessage de WhatsApp para enviar
 * solicitudes de pago con formato nativo (tarjeta de pago oficial).
 *
 * Integración dual:
 *   1. Pago decorativo (con IkaiCoins del sistema de economía)
 *   2. Solicitud de pago real (WhatsApp Pay, donde esté disponible)
 *
 * Comandos:
 *   .pago @usuario 5000 Ganaste el duelo
 *   .pago @usuario 1000
 *   .cobrar @usuario 500 Me debes esto
 *
 * Requiere registro. Accesible por todos los usuarios.
 * ────────────────────────────────────────────────────────────────────
 */

import { getRealJid } from '../../src/lib/family-utils.js'

const COOLDOWN_MS = 30 * 1000 // 30 segundos entre pagos
const MAX_AMOUNT = 999999999  // Máximo por transacción
const MIN_AMOUNT = 1          // Mínimo por transacción

function ensureUser(user) {
    user.coin     = Number.isFinite(user.coin) ? user.coin : 0
    user.lastpago = Number.isFinite(user.lastpago) ? user.lastpago : 0
}

function formatCoins(amount) {
    return amount.toLocaleString('es-PE')
}

let handler = async (m, { conn, args, text, usedPrefix, command }) => {

    // ── Resolución del destinatario ──────────────────────────────
    const rawTargetJid = m.mentionedJid && m.mentionedJid[0]
        ? m.mentionedJid[0]
        : m.quoted?.sender

    const targetJid = rawTargetJid ? getRealJid(rawTargetJid) : null
    const senderJid = getRealJid(m.sender)

    if (!targetJid) {
        return m.reply(
            `╔══════════════════════════════╗\n` +
            `║  💳 *SOLICITUD DE PAGO*       ║\n` +
            `╚══════════════════════════════╝\n\n` +
            `Envía una solicitud de pago con formato nativo de WhatsApp.\n\n` +
            `*Uso:*\n` +
            `› \`${usedPrefix}${command} @usuario <monto> [mensaje]\`\n\n` +
            `*Ejemplos:*\n` +
            `› \`${usedPrefix}pago @user 5000 Ganaste el duelo\`\n` +
            `› \`${usedPrefix}cobrar @user 1000 Me debes esto\`\n` +
            `› \`${usedPrefix}pago @user 500\`\n\n` +
            `*Moneda:* ${global.moneda || 'Coins'}\n` +
            `*Monto máximo:* ${formatCoins(MAX_AMOUNT)}\n\n` +
            `> _La solicitud se envía como tarjeta de pago oficial de WhatsApp._`
        )
    }

    if (targetJid === senderJid) {
        return m.reply(`❌ No puedes enviarte un pago a ti mismo.`)
    }

    // ── Verificar usuarios en la base de datos ───────────────────
    const users = global.db.data.users

    if (!users[senderJid] && !users[m.sender]) {
        return m.reply(`❌ No estás registrado. Usa \`${usedPrefix}reg\` primero.`)
    }
    if (!users[targetJid]) {
        return m.reply(`❌ Ese usuario no tiene datos registrados aún.`)
    }

    const sender = users[senderJid] || users[m.sender]
    const receiver = users[targetJid]
    ensureUser(sender)
    ensureUser(receiver)

    // ── Cooldown ─────────────────────────────────────────────────
    const now = Date.now()
    const elapsed = now - sender.lastpago
    if (elapsed < COOLDOWN_MS) {
        const remaining = Math.ceil((COOLDOWN_MS - elapsed) / 1000)
        return m.reply(`⏳ Espera *${remaining}s* antes de enviar otro pago.`)
    }

    // ── Parsear monto ────────────────────────────────────────────
    // Quitar la mención del texto para extraer el monto
    let cleanArgs = (text || '').replace(/@\d+/g, '').trim().split(/\s+/)
    const amountStr = cleanArgs[0]
    const amount = parseInt(amountStr)

    if (!amountStr || isNaN(amount) || amount < MIN_AMOUNT) {
        return m.reply(
            `❌ Monto inválido.\n\n` +
            `*Uso:* \`${usedPrefix}${command} @usuario <monto> [mensaje]\`\n` +
            `*Ejemplo:* \`${usedPrefix}${command} @user 5000 Ganaste\``
        )
    }

    if (amount > MAX_AMOUNT) {
        return m.reply(`❌ El monto máximo es *${formatCoins(MAX_AMOUNT)}*.`)
    }

    // ── Mensaje personalizado ────────────────────────────────────
    const customMsg = cleanArgs.slice(1).join(' ').trim()
    const senderName = conn.getName?.(m.sender) || m.pushName || senderJid.split('@')[0]
    const receiverName = conn.getName?.(targetJid) || targetJid.split('@')[0]
    const moneda = global.moneda || 'Coins'

    // ── Verificar si es un comando de cobro o pago ───────────────
    const isCobrar = /^cobr/i.test(command)

    let noteText
    if (isCobrar) {
        // Modo cobro: solicitar dinero a alguien
        noteText = `💳 *Solicitud de cobro*\n\n` +
            `👤 *De:* ${senderName}\n` +
            `💰 *Monto:* ${formatCoins(amount)} ${moneda}\n` +
            (customMsg ? `📝 *Nota:* ${customMsg}\n` : '') +
            `\n_Solicitud enviada vía ${global.botname || 'IkaiBot'}_`
    } else {
        // Modo pago: enviar pago decorativo
        // Verificar si tiene suficientes coins
        if (sender.coin < amount) {
            return m.reply(
                `❌ No tienes suficientes ${moneda}.\n\n` +
                `💰 Tu saldo: *${formatCoins(sender.coin)}* ${moneda}\n` +
                `💸 Monto solicitado: *${formatCoins(amount)}* ${moneda}\n` +
                `📉 Te faltan: *${formatCoins(amount - sender.coin)}* ${moneda}`
            )
        }

        noteText = `💳 *Pago recibido*\n\n` +
            `👤 *De:* ${senderName}\n` +
            `👤 *Para:* ${receiverName}\n` +
            `💰 *Monto:* ${formatCoins(amount)} ${moneda}\n` +
            (customMsg ? `📝 *Nota:* ${customMsg}\n` : '') +
            `\n_Pago procesado vía ${global.botname || 'IkaiBot'}_`
    }

    // ── Ejecutar transacción (solo en modo pago, no cobro) ───────
    if (!isCobrar) {
        sender.coin -= amount
        receiver.coin += amount
    }

    sender.lastpago = now

    // ── Enviar solicitud de pago con formato nativo de WhatsApp ──
    try {
        /*
         * amount1000 = monto × 1000 (formato del protocolo de WhatsApp)
         * currencyCodeIso4217 = "PEN" (sol peruano, configurable)
         * requestPaymentMessage genera la tarjeta de pago nativa de WA
         */
        await conn.sendPayment(
            m.chat,
            amount * 1000,
            noteText,
            m,
            {}
        )

        // Confirmación al sender
        if (!isCobrar) {
            await m.reply(
                `✅ *Pago enviado exitosamente*\n\n` +
                `👤 Para: *${receiverName}*\n` +
                `💰 Monto: *${formatCoins(amount)}* ${moneda}\n` +
                `💳 Tu nuevo saldo: *${formatCoins(sender.coin)}* ${moneda}`
            )
        } else {
            await m.reply(
                `✅ *Solicitud de cobro enviada*\n\n` +
                `👤 Para: *${receiverName}*\n` +
                `💰 Monto solicitado: *${formatCoins(amount)}* ${moneda}`
            )
        }

    } catch (e) {
        // Si falla el formato nativo, revertir la transacción
        if (!isCobrar) {
            sender.coin += amount
            receiver.coin -= amount
        }
        console.error('[pago] Error:', e)
        return m.reply(
            `❌ Error al enviar el pago:\n` +
            `\`${e.message?.slice(0, 150) || String(e)}\`\n\n` +
            `_La transacción fue revertida._`
        )
    }
}

handler.help = [
    'pago @usuario <monto> [mensaje]',
    'cobrar @usuario <monto> [mensaje]'
]
handler.tags = ['economia']
handler.command = ['pago', 'pay', 'cobrar', 'cobro', 'pagarcoins']
handler.register = true

handler.description = 'Envía solicitudes de pago con formato nativo de WhatsApp, integrado con el sistema de economía'

handler.group = true

export default handler
