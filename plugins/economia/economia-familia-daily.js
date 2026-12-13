import { getFamilyData, getUser, msToText, getRealJid, FAMILY_DAILY_CD } from '../../src/lib/family-utils.js'

let handler = async (m, { conn }) => {
    const senderJid = getRealJid(m.sender)
    const groupJid  = m.chat
    const me        = getUser(senderJid)
    const fd        = getFamilyData(senderJid, groupJid)

    const elapsed   = Date.now() - (me.lastFamilyClaim || 0)
    const remaining = FAMILY_DAILY_CD - elapsed
    if (remaining > 0) return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` ⚠️ *BONO EN ESPERA* ⚠️\n\n` +
        ` ⌲ Ya has reclamado el subsidio y\n` +
        `    apoyo familiar del día de hoy.\n\n` +
        `   ▸ Vuelve a cobrar en : *${msToText(remaining)}*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )

    const base        = 180
    const partnerBonus = fd.marry    ? 220 : 0
    const childBonus   = Math.min(300, fd.children.length * 70)
    const parentBonus  = Math.min(180, fd.parents.length  * 90)
    const total        = base + partnerBonus + childBonus + parentBonus

    me.coin += total
    me.lastFamilyClaim = Date.now()

    return m.reply(
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 👨‍👩‍👧‍👦 *BONO FAMILIAR DIARIO* 👨‍👩‍👧‍👦\n\n` +
        ` ⌲ Recompensa base  : *+${base.toLocaleString()}* coins\n` +
        ` ⌲ Bono por pareja    : *+${partnerBonus.toLocaleString()}* coins\n` +
        ` ⌲ Bono por hijos     : *+${childBonus.toLocaleString()}* coins\n` +
        ` ⌲ Bono por padres    : *+${parentBonus.toLocaleString()}* coins\n\n` +
        ` ◈ Total recibido     : *+${total.toLocaleString()}* coins\n` +
        ` ◈ Cartera actual     : *${me.coin.toLocaleString()}* coins\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    )
}

handler.help = ['familydaily']
handler.tags = ['economy']
handler.command = ['familydaily', 'famdaily']
handler.group = true

export default handler
