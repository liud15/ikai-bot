import { getFamilyData, getUser, mention, uniqueJids, familyGroupTop, getRealJid, getGrandparents, getGrandchildren, getSiblings, getUnclesAunts, resolveJid, unlinkParentChild, unlinkCouple } from '../../src/lib/family-utils.js'

/**
 * Elimina automáticamente del registro familiar (del grupo actual) a todos los
 * integrantes que ya no están en el grupo. Devuelve la cantidad de vínculos eliminados.
 */
async function autoCleanFamilyFromGroup(jid, groupJid, m, conn) {
    let groupMeta
    try { groupMeta = await conn.groupMetadata(groupJid) } catch { return 0 }

    const memberSet = new Set()
    for (const p of (groupMeta.participants || [])) {
        if (p.id)  memberSet.add(getRealJid(p.id))
        if (p.lid) memberSet.add(getRealJid(p.lid))
    }

    const isInGroup = (rawJid) => memberSet.has(getRealJid(rawJid))

    const fd = getFamilyData(jid, groupJid)
    let removed = 0

    // Limpiar pareja
    if (fd.marry && !isInGroup(fd.marry)) {
        unlinkCouple(jid, groupJid)
        removed++
    }

    // Limpiar padres
    for (const p of [...fd.parents]) {
        if (!isInGroup(p)) {
            unlinkParentChild(getRealJid(p), jid, groupJid)
            removed++
        }
    }

    // Limpiar hijos
    for (const c of [...fd.children]) {
        if (!isInGroup(c)) {
            unlinkParentChild(jid, getRealJid(c), groupJid)
            removed++
        }
    }

    return removed
}

let handler = async (m, { conn, command, participants }) => {
    const senderJid = getRealJid(m.sender)
    const groupJid  = m.chat

    // ─── VER FAMILIA ─────────────────────────────────────────
    if (/^familia$/i.test(command)) {
        const removedCount = await autoCleanFamilyFromGroup(senderJid, groupJid, m, conn)
        const me = getFamilyData(senderJid, groupJid)

        const partner  = me.marry          ? await mention(me.marry, m)                                                        : 'Sin pareja'
        const parents  = me.parents.length ? (await Promise.all(me.parents.map(p => mention(p, m)))).join(', ')                : 'Sin padres'
        const children = me.children.length ? (await Promise.all(me.children.map(c => mention(c, m)))).join(', ')             : 'Sin hijos'

        const allMentions = [...me.parents, ...me.children]
        if (me.marry) allMentions.push(me.marry)
        const resolvedMentions = await Promise.all(allMentions.map(j => resolveJid(j, m)))

        const cleanNote = removedCount > 0
            ? `\n\n> ✧ *${removedCount} vínculo(s) rotos depurados* (usuarios fuera del grupo) ✧`
            : ''

        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` 👨‍👩‍👧‍👦 *TU FAMILIA EN EL GRUPO* 👨‍👩‍👧‍👦\n\n` +
                ` ⌲ ♡ Pareja : ${partner}\n` +
                ` ⌲ ▪ Progenitores : ${parents}\n` +
                ` ⌲ ◇ Descendencia : ${children}` +
                cleanNote + `\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: uniqueJids(resolvedMentions)
        }, { quoted: m })
    }

    // ─── ÁRBOL GENEALÓGICO ───────────────────────────────────
    if (/^(arbolfamilia|genealogia)$/i.test(command)) {
        await autoCleanFamilyFromGroup(senderJid, groupJid, m, conn)
        const me = getFamilyData(senderJid, groupJid)

        const lines = [
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            ` 🌳 *ÁRBOL GENEALÓGICO* 🌳`,
            ``,
            ` ⌲ Linaje de : ${await mention(senderJid, m)}`,
            ``,
        ]

        if (me.parents.length) {
            lines.push(` ▪ *Progenitores*`)
            for (const p of me.parents) {
                const pu = getFamilyData(p, groupJid)
                lines.push(`   ▸ ${await mention(p, m)} ${pu.marry && me.parents.includes(pu.marry) ? `♡ ${await mention(pu.marry, m)}` : ''}`)
            }
            lines.push('')
        }

        lines.push(` ◈ *Tú*`)
        lines.push(`   ▸ ${await mention(senderJid, m)} ${me.marry ? `♡ ${await mention(me.marry, m)}` : '(soltero/a)'}`)
        lines.push('')

        if (me.children.length) {
            lines.push(` ◇ *Descendencia*`)
            for (const c of me.children) {
                const cu = getFamilyData(c, groupJid)
                const grandchildren = cu.children.length ? ` → ${cu.children.length} nieto(s)` : ''
                lines.push(`   ▸ ${await mention(c, m)}${grandchildren}`)
            }
        }
        lines.push(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)

        const allMentions = [senderJid, ...me.parents, ...me.children]
        if (me.marry) allMentions.push(me.marry)
        const resolvedMentions = await Promise.all(allMentions.map(j => resolveJid(j, m)))

        return conn.sendMessage(m.chat, { text: lines.join('\n'), mentions: uniqueJids(resolvedMentions) }, { quoted: m })
    }

    // ─── FAMILY TOP ──────────────────────────────────────────
    if (/^familiatop$/i.test(command)) {
        const ranking = familyGroupTop(participants || [], groupJid)
        if (!ranking.length) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ❌ *TOP FAMILIAS* ❌\n\n` +
            ` ⌲ No hay familias suficientes para generar\n` +
            `    el ranking (mínimo 2 familias de 2+ miembros).\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )

        const textTop = (await Promise.all(ranking.map(async (r, i) =>
            ` ${i + 1}. ${(await Promise.all(r.members.map(mem => mention(mem, m)))).join(' ♡ ')}\n   ▸ Puntaje : *${r.total.toLocaleString()}*`
        ))).join('\n\n')

        const rawMentions = ranking.flatMap(r => r.members)
        const resolvedMentions = await Promise.all(rawMentions.map(j => resolveJid(j, m)))
        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🏆 *TOP FAMILIAS DEL GRUPO* 🏆\n\n${textTop}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: uniqueJids(resolvedMentions)
        }, { quoted: m })
    }

    // ─── FAMILIA EXTENDIDA ───────────────────────────────────
    if (/^misabuelos$/i.test(command)) {
        const abuelos = getGrandparents(senderJid, groupJid)
        if (!abuelos.length) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *LINAJE ASCENDENTE* ⚠️\n\n` +
            ` ⌲ No tienes abuelos registrados en tu árbol.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 👴👵 *TUS ABUELOS* 👴👵\n\n${(await Promise.all(abuelos.map(a => ` ⌲ ${mention(a, m)}`))).join('\n')}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: await Promise.all(abuelos.map(a => resolveJid(a, m)))
        }, { quoted: m })
    }

    if (/^misnietos$/i.test(command)) {
        const nietos = getGrandchildren(senderJid, groupJid)
        if (!nietos.length) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *LINAJE DESCENDENTE* ⚠️\n\n` +
            ` ⌲ No tienes nietos registrados en tu árbol.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 👶 *TUS NIETOS* 👶\n\n${(await Promise.all(nietos.map(n => ` ⌲ ${mention(n, m)}`))).join('\n')}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: await Promise.all(nietos.map(n => resolveJid(n, m)))
        }, { quoted: m })
    }

    if (/^mishermanos$/i.test(command)) {
        const hermanos = getSiblings(senderJid, groupJid)
        if (!hermanos.length) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *LINAJE FRATERNO* ⚠️\n\n` +
            ` ⌲ No tienes hermanos registrados en este grupo.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 👦👧 *TUS HERMANOS* 👦👧\n\n${(await Promise.all(hermanos.map(h => ` ⌲ ${mention(h, m)}`))).join('\n')}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: await Promise.all(hermanos.map(h => resolveJid(h, m)))
        }, { quoted: m })
    }

    if (/^mistios$/i.test(command)) {
        const tios = getUnclesAunts(senderJid, groupJid)
        if (!tios.length) return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *LINAJE COLATERAL* ⚠️\n\n` +
            ` ⌲ No tienes tíos o tías registrados en este grupo.\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
        return conn.sendMessage(m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🧔👩‍🦱 *TUS TÍOS / TÍAS* 🧔👩‍🦱\n\n${(await Promise.all(tios.map(t => ` ⌲ ${mention(t, m)}`))).join('\n')}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            mentions: await Promise.all(tios.map(t => resolveJid(t, m)))
        }, { quoted: m })
    }
}

handler.help = ['familia', 'arbolfamilia', 'familiatop', 'misabuelos', 'misnietos', 'mishermanos', 'mistios']
handler.tags = ['economy']
handler.command = ['familia', 'arbolfamilia', 'genealogia', 'familiatop', 'misabuelos', 'misnietos', 'mishermanos', 'mistios']
handler.group = true

export default handler
