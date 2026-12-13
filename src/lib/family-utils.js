// ── Constantes ──────────────────────────────────────────────
export const FAMILY_DAILY_CD = 24 * 60 * 60 * 1000   // 24h
export const REQUEST_TTL = 5 * 60 * 1000          // 5 min — las solicitudes expiran
export const MAX_PARENTS = 2
export const MAX_CHILDREN = 10

// Almacén global de solicitudes pendientes
export function getFamilyRequests() {
    if (!global.familyRequests) {
        global.familyRequests = { couple: {}, adoption: {} }
    }
    return global.familyRequests
}

// ── Helpers ─────────────────────────────────────────────────

/** Devuelve siempre el JID real (no LID) */
export function getRealJid(jidRaw) {
    if (!jidRaw) return null
    const str = String(jidRaw)
    if (str.endsWith('@lid')) return str
    return `${global.getJidNum ? global.getJidNum(str) : str.split('@')[0]}@s.whatsapp.net`
}

/** Resuelve asíncronamente el LID a PN JID (Número de teléfono real) */
export async function resolveJid(jid, m) {
    if (!jid) return null;
    let realJid = getRealJid(jid);
    
    if (!realJid.includes('@lid')) return realJid;
    
    // 1) Búsqueda rápida en cache (lidmap)
    if (global.db?.data?.lidmap?.[realJid]) {
        return global.db.data.lidmap[realJid];
    }

    // 2) API nativa de Baileys: signalRepository.lidMapping
    if (global.conn?.signalRepository?.lidMapping) {
        try {
            const pn = await global.conn.signalRepository.lidMapping.getPNForLID(realJid);
            if (pn) {
                const resolved = `${pn.split('@')[0]}@s.whatsapp.net`;
                if (global.db?.data) {
                    if (!global.db.data.lidmap) global.db.data.lidmap = {}
                    global.db.data.lidmap[realJid] = resolved;
                }
                return resolved;
            }
        } catch(e) {}
    }

    // 3) Fallback: resolveLidToRealJid (si está disponible)
    if (m && global.conn && m.chat?.endsWith('@g.us')) {
        if (typeof String.prototype.resolveLidToRealJid === 'function') {
            try {
                const resolved = await String.prototype.resolveLidToRealJid.call(realJid, m.chat, global.conn);
                if (resolved && !resolved.includes('@lid')) {
                    if (global.db?.data) {
                        if (!global.db.data.lidmap) global.db.data.lidmap = {}
                        global.db.data.lidmap[realJid] = resolved;
                    }
                    return resolved;
                }
            } catch(e) {}
        }
    }
    return realJid;
}

/** Asegura que el objeto usuario tenga todas las propiedades de familia */
export function ensureUser(user) {
    if (!user) return
    user.coin = Number.isFinite(user.coin) ? user.coin : 0
    user.lastFamilyClaim = Number.isFinite(user.lastFamilyClaim) ? user.lastFamilyClaim : 0
    // family es el mapa por grupo: { [groupJid]: { marry, children, parents } }
    if (typeof user.family !== 'object' || Array.isArray(user.family)) user.family = {}
}

export async function mention(jid, m) {
    if (!jid) return '_(desconocido)_';
    const resolvedJid = await resolveJid(jid, m);
    
    // Si se resolvió exitosamente a un PN (Phone Number), devolvemos @PN
    if (resolvedJid && !resolvedJid.includes('@lid')) {
        return `@${resolvedJid.split('@')[0].split(':')[0].replace(/\D/g, '')}`;
    }

    const realJidRaw = getRealJid(jid)
    const lidNum = realJidRaw.split('@')[0].split(':')[0].replace(/\D/g, '') || realJidRaw.split('@')[0]

    // Sigue siendo LID — buscar en participantes del grupo comparando número de LID
    if (m && m.chat?.endsWith('@g.us') && global.conn) {
        try {
            const meta = await global.conn.groupMetadata(m.chat).catch(() => null)
            if (meta?.participants) {
                const participant = meta.participants.find(p => {
                    if (!p.lid) return false
                    return p.lid.split('@')[0] === lidNum || p.id === realJidRaw || p.lid === realJidRaw
                })

                if (participant?.id && !participant.id.includes('@lid')) {
                    if (global.db?.data) {
                        if (!global.db.data.lidmap) global.db.data.lidmap = {}
                        global.db.data.lidmap[realJidRaw] = participant.id
                    }
                    return `@${participant.id.split('@')[0].split(':')[0].replace(/\D/g, '')}`
                }

                // Participante encontrado pero sin número (solo LID puro)
                if (participant) {
                    const savedName = global.db?.data?.users?.[realJidRaw]?.name
                    return savedName ? `@~${savedName}` : `@${lidNum}`
                }
            }
        } catch(e) {}
    }

    // Intentar vía API nativa de Baileys
    if (global.conn?.signalRepository?.lidMapping) {
        try {
            const pn = await global.conn.signalRepository.lidMapping.getPNForLID(realJidRaw)
            if (pn) {
                const resolved = `${pn.split('@')[0].split(':')[0].replace(/\D/g, '')}@s.whatsapp.net`
                if (global.db?.data) {
                    if (!global.db.data.lidmap) global.db.data.lidmap = {}
                    global.db.data.lidmap[realJidRaw] = resolved
                }
                return `@${pn.split('@')[0].split(':')[0].replace(/\D/g, '')}`
            }
        } catch(e) {}
    }

    // Intentar obtener número desde lidmap
    if (global.db?.data?.lidmap) {
        const mapped = global.db.data.lidmap[realJidRaw]
        if (mapped && !mapped.includes('@lid')) {
            return `@${mapped.split('@')[0].split(':')[0].replace(/\D/g, '')}`
        }
    }

    // Último recurso: nombre guardado en DB
    const savedName = global.db?.data?.users?.[realJidRaw]?.name
    if (savedName) return `@~${savedName}`

    return `@${lidNum}`
}

export function msToText(ms) {
    const h = Math.floor(ms / 3600000)
    const m = Math.floor((ms % 3600000) / 60000)
    const s = Math.floor((ms % 60000) / 1000)
    if (h > 0) return `${h}h ${m}m`
    return `${m}m ${s}s`
}

export function uniqueJids(list = []) {
    return [...new Set(list.filter(Boolean))]
}

/** Obtiene un usuario de la DB, creándolo si no existe */
export function getUser(jidRaw) {
    const jid = getRealJid(jidRaw)
    if (!global.db.data.users[jid]) global.db.data.users[jid] = {}
    const u = global.db.data.users[jid]
    ensureUser(u)
    return u
}

/**
 * Devuelve (y crea si no existe) el objeto de familia de un usuario en un grupo específico.
 * Estructura: { marry: '', children: [], parents: [] }
 */
export function getFamilyData(userJid, groupJid) {
    const jid = getRealJid(userJid)
    const user = getUser(jid)
    if (!user.family[groupJid]) {
        user.family[groupJid] = { marry: '', children: [], parents: [] }
    }
    const fd = user.family[groupJid]
    if (typeof fd.marry !== 'string') fd.marry = ''
    if (!Array.isArray(fd.children)) fd.children = []
    if (!Array.isArray(fd.parents)) fd.parents = []
    return fd
}

// ── Relaciones: vincular / desvincular ──────────────────────

/** Empareja a dos personas en un grupo específico */
export function linkCouple(jidA, jidB, groupJid) {
    const aJid = getRealJid(jidA)
    const bJid = getRealJid(jidB)
    const a = getFamilyData(aJid, groupJid)
    const b = getFamilyData(bJid, groupJid)
    a.marry = bJid
    b.marry = aJid
}

/** Desvincula SOLO el matrimonio en un grupo, sin tocar padres/hijos */
export function unlinkCouple(jidRaw, groupJid) {
    const jid = getRealJid(jidRaw)
    const a = getFamilyData(jid, groupJid)
    if (!a.marry) return null
    const exJid = getRealJid(a.marry)
    const b = getFamilyData(exJid, groupJid)
    if (getRealJid(b.marry) === jid) b.marry = ''
    a.marry = ''
    return exJid
}

/** Crea un vínculo padre → hijo en un grupo.
 *  Si el padre tiene pareja en ese grupo, el hijo también queda vinculado a ella. */
export function linkParentChild(parentJid, childJid, groupJid) {
    const pJid = getRealJid(parentJid)
    const cJid = getRealJid(childJid)
    const parent = getFamilyData(pJid, groupJid)
    const child  = getFamilyData(cJid, groupJid)

    // Vincular al padre original
    if (!parent.children.includes(cJid)) parent.children.push(cJid)
    if (!child.parents.includes(pJid)) child.parents.push(pJid)

    // Si el padre tiene pareja en este grupo, vincular también al hijo con la pareja
    const partnerJid = parent.marry ? getRealJid(parent.marry) : null
    if (partnerJid && partnerJid !== cJid) {
        const partner = getFamilyData(partnerJid, groupJid)
        if (partner.children.length < MAX_CHILDREN && child.parents.length < MAX_PARENTS) {
            if (!partner.children.includes(cJid)) partner.children.push(cJid)
            if (!child.parents.includes(partnerJid)) child.parents.push(partnerJid)
        }
    }

    // Garantizar máximo de padres
    if (child.parents.length > MAX_PARENTS) child.parents = child.parents.slice(0, MAX_PARENTS)
}

/** Desvincula un hijo de un padre en un grupo.
 *  Si la pareja también es padre, desvincula de ambos. */
export function unlinkParentChild(parentJid, childJid, groupJid) {
    const pJid = getRealJid(parentJid)
    const cJid = getRealJid(childJid)
    const parent = getFamilyData(pJid, groupJid)
    const child  = getFamilyData(cJid, groupJid)

    parent.children = parent.children.filter(c => getRealJid(c) !== cJid)
    child.parents   = child.parents.filter(p => getRealJid(p) !== pJid)

    // Si la pareja también es padre del hijo, desvincular también
    const partnerJid = parent.marry ? getRealJid(parent.marry) : null
    if (partnerJid) {
        const partner = getFamilyData(partnerJid, groupJid)
        const partnerIsParent = child.parents.some(p => getRealJid(p) === partnerJid)
        if (partnerIsParent) {
            partner.children = partner.children.filter(c => getRealJid(c) !== cJid)
            child.parents    = child.parents.filter(p => getRealJid(p) !== partnerJid)
        }
    }
}

// ── Validaciones de adopción ────────────────────────────────

export function validateAdoption(parentJid, childJid, groupJid) {
    const pJid = getRealJid(parentJid)
    const cJid = getRealJid(childJid)

    const parent = getFamilyData(pJid, groupJid)
    const child  = getFamilyData(cJid, groupJid)

    if (pJid === cJid)
        return '❌ No puedes adoptarte a ti mismo.'

    if (child.parents.length >= MAX_PARENTS)
        return `❌ Esa persona ya tiene ${MAX_PARENTS} padres registrados en este grupo.`

    if (parent.children.some(c => getRealJid(c) === cJid))
        return '✅ Ya forma parte de tus hijos en este grupo.'

    if (parent.children.length >= MAX_CHILDREN)
        return `❌ Ya tienes el máximo de ${MAX_CHILDREN} hijos en este grupo.`

    // Verificar también el límite de hijos de la pareja
    const partnerJid = parent.marry ? getRealJid(parent.marry) : null
    if (partnerJid) {
        const partner = getFamilyData(partnerJid, groupJid)
        if (partner.children.length >= MAX_CHILDREN)
            return `❌ Tu pareja ya tiene el máximo de ${MAX_CHILDREN} hijos en este grupo.`
    }

    // No adoptar a tu pareja
    if (getRealJid(parent.marry) === cJid)
        return '❌ No puedes adoptar a tu propia pareja.'

    // No adoptar a tu padre/madre
    if (parent.parents.some(p => getRealJid(p) === cJid))
        return '❌ No puedes adoptar a tu propio padre/madre.'

    // No crear ciclos
    if (child.children.some(c => getRealJid(c) === pJid))
        return '❌ No puedes adoptar a alguien que ya es tu padre/madre adoptivo.'

    // El hijo no puede ser la pareja
    if (partnerJid === cJid)
        return '❌ No puedes adoptar a la pareja de tu pareja.'

    return null // sin errores
}

// ── Búsqueda de Familia Extendida ───────────────────────────

export function getGrandparents(targetJid, groupJid) {
    const jid = getRealJid(targetJid)
    const user = getFamilyData(jid, groupJid)
    const grandparents = []
    for (const parentJid of user.parents) {
        const parent = getFamilyData(parentJid, groupJid)
        grandparents.push(...parent.parents)
    }
    return uniqueJids(grandparents)
}

export function getGrandchildren(targetJid, groupJid) {
    const jid = getRealJid(targetJid)
    const user = getFamilyData(jid, groupJid)
    const grandchildren = []
    for (const childJid of user.children) {
        const child = getFamilyData(childJid, groupJid)
        grandchildren.push(...child.children)
    }
    return uniqueJids(grandchildren)
}

export function getSiblings(targetJid, groupJid) {
    const jid = getRealJid(targetJid)
    const user = getFamilyData(jid, groupJid)
    const siblings = []
    for (const parentJid of user.parents) {
        const parent = getFamilyData(parentJid, groupJid)
        siblings.push(...parent.children.filter(c => getRealJid(c) !== jid))
    }
    return uniqueJids(siblings)
}

export function getUnclesAunts(targetJid, groupJid) {
    const jid = getRealJid(targetJid)
    const user = getFamilyData(jid, groupJid)
    const unclesAunts = []
    for (const parentJid of user.parents) {
        unclesAunts.push(...getSiblings(parentJid, groupJid))
    }
    return uniqueJids(unclesAunts)
}

// ── Solicitudes con TTL ─────────────────────────────────────

export function getRequest(type, targetJid) {
    const jid = getRealJid(targetJid)
    const reqs = getFamilyRequests()
    const req = reqs[type]?.[jid]
    if (!req) return null
    if (Date.now() - req.at > REQUEST_TTL) {
        delete reqs[type][jid]
        return null
    }
    return req
}

export function setRequest(type, targetJid, fromJid) {
    const tJid = getRealJid(targetJid)
    const fJid = getRealJid(fromJid)
    const reqs = getFamilyRequests()
    reqs[type][tJid] = { from: fJid, at: Date.now() }
}

export function deleteRequest(type, targetJid) {
    const jid = getRealJid(targetJid)
    const reqs = getFamilyRequests()
    if (reqs[type]) delete reqs[type][jid]
}

// ── Herencia ────────────────────────────────────────────────

export function distributeInheritance(userJid, groupJid) {
    const jid = getRealJid(userJid)
    const users = global.db.data.users
    const fd = getFamilyData(jid, groupJid)

    const recipients = []
    if (fd.marry && users[fd.marry]) recipients.push(fd.marry)
    recipients.push(...(fd.children || []).filter(c => users[c]))
    const targets = uniqueJids(recipients.map(getRealJid)).filter(t => t !== jid)

    const user = getUser(jid)
    if (!targets.length || user.coin <= 0) return { amount: 0, distributed: [] }

    const total = user.coin
    const base = Math.floor(total / targets.length)
    let left = total % targets.length

    for (const target of targets) {
        const t = getUser(target)
        const extra = left > 0 ? 1 : 0
        if (left > 0) left -= 1
        t.coin += base + extra
    }

    user.coin = 0
    return { amount: total, distributed: targets }
}

/** Elimina TODOS los vínculos familiares de un usuario en un grupo */
export function removeAllFamilyLinks(userJid, groupJid) {
    const jid = getRealJid(userJid)
    const fd = getFamilyData(jid, groupJid)

    // Deshacer matrimonio
    unlinkCouple(jid, groupJid)

    // Deshacer vínculos con padres
    for (const p of [...fd.parents]) {
        unlinkParentChild(p, jid, groupJid)
    }

    // Deshacer vínculos con hijos
    for (const c of [...fd.children]) {
        unlinkParentChild(jid, c, groupJid)
    }
}

// ── Family Top ──────────────────────────────────────────────

export function familyGroupTop(participants, groupJid) {
    const users = global.db.data.users
    const memberIds = new Set()
    for (const p of participants) {
        memberIds.add(getRealJid(p.id))
        if (p.lid) memberIds.add(getRealJid(p.lid))
    }
    const processed = new Set()
    const results = []

    for (const jid of memberIds) {
        if (processed.has(jid)) continue
        const u = users[jid]
        if (!u) continue
        ensureUser(u)

        const fd = getFamilyData(jid, groupJid)

        // Agrupar por pareja
        const group = new Set([jid])
        processed.add(jid)

        const partnerJid = getRealJid(fd.marry)
        if (partnerJid && memberIds.has(partnerJid) && !processed.has(partnerJid)) {
            group.add(partnerJid)
            processed.add(partnerJid)
        }

        // Agregar hijos del grupo
        for (const member of [...group]) {
            const mfd = getFamilyData(member, groupJid)
            for (const childRaw of mfd.children) {
                const child = getRealJid(childRaw)
                if (memberIds.has(child) && !processed.has(child)) {
                    group.add(child)
                    processed.add(child)
                }
            }
        }

        // Calcular puntaje
        let total = 0
        for (const member of group) {
            const mu = users[member]
            if (!mu) continue
            ensureUser(mu)
            total += mu.coin
        }

        const members = [...group]
        const hasCouple = members.some(mem => {
            const mfd = getFamilyData(mem, groupJid)
            const pm = getRealJid(mfd.marry)
            return pm && group.has(pm)
        })
        if (hasCouple) total += 120

        const childCount = members.reduce((acc, mem) => {
            const mfd = getFamilyData(mem, groupJid)
            return acc + (mfd.children || []).map(getRealJid).filter(c => group.has(c)).length
        }, 0)
        total += Math.floor(childCount / 2) * 60

        results.push({ members, total })
    }

    return results
        .filter(g => g.members.length > 1)
        .sort((a, b) => b.total - a.total)
        .slice(0, 10)
}
