import { getFamilyData, getUser, mention, setRequest, getRequest, linkCouple, unlinkCouple, deleteRequest, getRealJid, resolveJid } from '../../src/lib/family-utils.js'

let handler = async (m, { conn, command, text, usedPrefix }) => {
    const senderJid = getRealJid(m.sender)
    const groupJid  = m.chat

    // ─── PAREJA ───────────────────────────────────────────────
    if (/^(pareja|casar|proponer)$/i.test(command)) {
        const targetRaw = m.mentionedJid?.[0] || m.quoted?.sender || (text && text.replace(/[^0-9]/g, '').length >= 7 ? text.replace(/[^0-9]/g, '') + '@s.whatsapp.net' : null)
        if (!targetRaw) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 💍 *PROPUESTA DE PAREJA* 💍\n\n` +
            ` ⌲ Menciona a la persona con la que\n` +
            `    deseas formalizar tu alianza.\n\n` +
            `   ▸ Ejemplo : *${usedPrefix + command} @usuario*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )

        const target = getRealJid(targetRaw)
        if (target === senderJid) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *ACCIÓN INVÁLIDA* ❌\n\n` +
            ` ⌲ No puedes comprometerte contigo mismo.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )

        const me    = getFamilyData(senderJid, groupJid)
        const other = getFamilyData(target,    groupJid)

        if (me.marry)    return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *ALIANZA ACTIVA* ⚠️\n\n` +
            ` ⌲ Ya tienes un compromiso en el grupo.\n\n` +
            `   ▸ Para terminarlo : *#divorcio*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        if (other.marry) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *ALIANZA AJENA* ⚠️\n\n` +
            ` ⌲ Esa persona ya tiene un compromiso\n` +
            `    vigente en este grupo.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )

        // No emparejarse con tu hijo/padre en este grupo
        if (me.children.includes(target)) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *VÍNCULO DIRECTO* ❌\n\n` +
            ` ⌲ No puedes emparejarte con tu hijo/a.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        if (me.parents.includes(target))  return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *VÍNCULO DIRECTO* ❌\n\n` +
            ` ⌲ No puedes emparejarte con tu padre/madre.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )

        setRequest('couple', target, senderJid)
        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 💍 *PROPUESTA DE COMPROMISO* 💍\n\n` +
                ` ⌲ ${await mention(target, m)}, ${await mention(senderJid, m)} desea formar\n` +
                `    una alianza y compromiso contigo.\n\n` +
                `   ▸ Aceptar  : *${usedPrefix}aceptarpareja*\n` +
                `   ▸ Rechazar : *${usedPrefix}rechazarpareja*\n\n` +
                `> ✧ _La propuesta expira en 5 minutos._ ✧\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: [await resolveJid(target, m), await resolveJid(senderJid, m)]
        }, { quoted: m })
    }

    // ─── ACEPTAR PAREJA ──────────────────────────────────────
    if (/^aceptarpareja$/i.test(command)) {
        const req = getRequest('couple', senderJid)
        if (!req) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *SIN SOLICITUDES* ❌\n\n` +
            ` ⌲ No tienes ninguna propuesta de compromiso\n` +
            `    pendiente o el tiempo de espera ha expirado.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )

        const reqFrom     = getRealJid(req.from)
        const fromUser    = getFamilyData(reqFrom,    groupJid)
        const receiverUser = getFamilyData(senderJid, groupJid)

        if (fromUser.marry || receiverUser.marry) {
            deleteRequest('couple', senderJid)
            return m.reply(
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ❌ *COMPROMISO FALLIDO* ❌\n\n` +
                ` ⌲ Una de las partes ya se encuentra en\n` +
                `    otra alianza dentro de este grupo.\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            )
        }

        linkCouple(reqFrom, senderJid, groupJid)
        deleteRequest('couple', senderJid)

        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ✨ *NUEVA ALIANZA FAMILIAR* ✨\n\n` +
                ` ⌲ ¡El compromiso ha sido formalizado!\n\n` +
                `   ▸ Pareja : ${await mention(reqFrom, m)} y ${await mention(senderJid, m)}\n\n` +
                `> ✧ _Una nueva historia comienza._ ✧\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: [await resolveJid(reqFrom, m), await resolveJid(senderJid, m)]
        }, { quoted: m })
    }

    // ─── RECHAZAR PAREJA ─────────────────────────────────────
    if (/^rechazarpareja$/i.test(command)) {
        const req = getRequest('couple', senderJid)
        if (!req) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *SIN SOLICITUDES* ❌\n\n` +
            ` ⌲ No tienes ninguna propuesta pendiente.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        deleteRequest('couple', senderJid)
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 💔 *PROPUESTA DECLINADA* 💔\n\n` +
            ` ⌲ Has rechazado amablemente la solicitud.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // ─── DIVORCIO ────────────────────────────────────────────
    if (/^divorcio$/i.test(command)) {
        const me = getFamilyData(senderJid, groupJid)
        if (!me.marry) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *SIN COMPROMISO* ⚠️\n\n` +
            ` ⌲ No tienes una pareja registrada en el grupo.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        const ex = unlinkCouple(senderJid, groupJid)
        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 💔 *LAZOS DISUELTOS* 💔\n\n` +
                ` ⌲ Se ha formalizado la separación.\n\n` +
                `   ▸ Separados : ${await mention(senderJid, m)} y ${await mention(ex, m)}\n\n` +
                `> ✧ _Cada uno seguirá su propio camino._ ✧\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: [await resolveJid(senderJid, m), await resolveJid(ex, m)]
        }, { quoted: m })
    }
}

handler.help = ['pareja @user', 'aceptarpareja', 'rechazarpareja', 'divorcio']
handler.tags = ['economy']
handler.command = ['pareja', 'casar', 'proponer', 'aceptarpareja', 'rechazarpareja', 'divorcio']
handler.group = true

export default handler
