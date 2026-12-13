// 🌳 ÁRBOL GENEALÓGICO HD — Sistema de Linaje y Familia Imperial
import sharp from 'sharp'
import fetch from 'node-fetch'
import { getFamilyData, getRealJid, uniqueJids, unlinkCouple, unlinkParentChild } from '../../src/lib/family-utils.js'

/**
 * Comprueba si una cadena representa un identificador LID numérico en lugar de un nombre real.
 */
function isLidString(str) {
    if (!str) return true
    const s = String(str).trim()
    if (s.endsWith('@lid') || s.includes('@lid')) return true
    // Cadena de 14 o más dígitos puros (típico de LIDs de WhatsApp)
    if (/^\d{14,}$/.test(s)) return true
    return false
}

/**
 * Escapa y sanitiza nombres para SVG seguro evitando caracteres rotos o nombres vacíos.
 */
function escapeXml(str, fallback = 'Usuario') {
    if (!str) return fallback
    // Preserva caracteres alfanuméricos, acentos, espacios y signos básicos
    let clean = String(str).replace(/[^\w\s\u00C0-\u017F\.\-]/g, '').trim()
    if (!clean || isLidString(clean)) clean = fallback
    return clean.replace(/[<>&'"]/g, c => {
        switch (c) {
            case '<': return '&lt;'
            case '>': return '&gt;'
            case '&': return '&amp;'
            case '\'': return '&apos;'
            case '"': return '&quot;'
        }
    })
}

/**
 * Resuelve el nombre real (username registrado en DB o nombre normal de WhatsApp).
 * Nunca muestra el LID del usuario como nombre.
 */
async function resolveMemberName(jid, groupMeta, conn) {
    const rawJid = String(jid || '').trim()
    let phoneJid = null

    // 1. Si no es LID, el propio JID es el phoneJid
    if (!rawJid.endsWith('@lid')) {
        phoneJid = getRealJid(rawJid)
    }

    // 2. Si es LID, buscar en lidmap de la base de datos
    if (!phoneJid && global.db?.data?.lidmap?.[rawJid]) {
        phoneJid = getRealJid(global.db.data.lidmap[rawJid])
    }

    // 3. Buscar en participantes del grupo (mapeo p.lid <-> p.id)
    let participantObj = null
    if (groupMeta?.participants) {
        participantObj = groupMeta.participants.find(p => {
            const pid = p.id ? getRealJid(p.id) : null
            const plid = p.lid ? getRealJid(p.lid) : null
            return pid === rawJid || plid === rawJid || p.id === rawJid || p.lid === rawJid
        })
        if (participantObj?.id && !participantObj.id.endsWith('@lid')) {
            phoneJid = getRealJid(participantObj.id)
        }
    }

    // 4. Buscar en repositorio de señales nativo de Baileys
    if (!phoneJid && conn?.signalRepository?.lidMapping) {
        try {
            const pn = await conn.signalRepository.lidMapping.getPNForLID(rawJid)
            if (pn) phoneJid = `${pn.split('@')[0]}@s.whatsapp.net`
        } catch (e) {}
    }

    // 5. Prioridad A: Username registrado en DB (global.db.data.users)
    const userDb1 = phoneJid ? global.db?.data?.users?.[phoneJid] : null
    const userDb2 = global.db?.data?.users?.[rawJid]
    const dbName = (userDb1?.name || userDb2?.name || '').trim()
    if (dbName && !isLidString(dbName)) {
        return dbName
    }

    // 6. Prioridad B: Nombre normal de WhatsApp (pushName / notify / contact name)
    let waName = ''
    if (phoneJid) {
        try { waName = await conn.getName(phoneJid) } catch (e) {}
    }
    if ((!waName || isLidString(waName)) && rawJid) {
        try { waName = await conn.getName(rawJid) } catch (e) {}
    }
    if (waName && !isLidString(waName)) {
        return waName.trim()
    }

    // 7. Prioridad C: Cache de contactos en conn.chats
    const c1 = phoneJid ? conn.chats?.[phoneJid] : null
    const c2 = conn.chats?.[rawJid]
    const chatName = (c1?.notify || c1?.name || c1?.vname || c2?.notify || c2?.name || '').trim()
    if (chatName && !isLidString(chatName)) {
        return chatName
    }

    // 8. Prioridad D: Notify o name en metadata del participante
    if (participantObj) {
        const pNotify = (participantObj.notify || participantObj.name || '').trim()
        if (pNotify && !isLidString(pNotify)) {
            return pNotify
        }
    }

    // 9. Prioridad E: Número de teléfono formateado (+51 987...)
    if (phoneJid && !phoneJid.endsWith('@lid')) {
        const num = phoneJid.split('@')[0]
        if (num.length >= 7 && num.length <= 13) {
            return `+${num}`
        }
    }

    // 10. Fallback seguro: Jamás mostrar el LID
    return 'Familiar'
}

/**
 * Descarga una imagen con timeout estricto para evitar bloqueos del bot
 */
async function fetchWithTimeout(url, timeoutMs = 3500) {
    const controller = new AbortController()
    const timer = setTimeout(() => controller.abort(), timeoutMs)
    try {
        const res = await fetch(url, { signal: controller.signal })
        clearTimeout(timer)
        if (!res.ok) throw new Error(`HTTP ${res.status}`)
        return Buffer.from(await res.arrayBuffer())
    } catch (e) {
        clearTimeout(timer)
        throw e
    }
}

/**
 * Genera un avatar vectorial de alta definición con inicial y degradado temático
 */
async function createFallbackAvatar(initial, color1 = '#3b82f6', color2 = '#1d4ed8') {
    const safeId = color1.replace('#', '') + '_' + color2.replace('#', '')
    const safeInitial = escapeXml(initial ? initial[0] : 'U', 'U').toUpperCase()
    const svg = `
    <svg width="120" height="120" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="avGrad_${safeId}" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="${color1}"/>
          <stop offset="100%" stop-color="${color2}"/>
        </linearGradient>
      </defs>
      <circle cx="60" cy="60" r="60" fill="url(#avGrad_${safeId})"/>
      <circle cx="60" cy="48" r="20" fill="rgba(255,255,255,0.22)"/>
      <path d="M 26 100 C 26 72, 94 72, 94 100" fill="rgba(255,255,255,0.22)"/>
      <text x="60" y="68" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="34" fill="#ffffff" text-anchor="middle">${safeInitial}</text>
    </svg>`
    return sharp(Buffer.from(svg)).png().toBuffer()
}

let handler = async (m, { conn }) => {
    const senderJid = getRealJid(m.sender)
    const groupJid  = m.chat
    const me = getFamilyData(senderJid, groupJid)

    // ─── REFUERZO 1: DEPURACIÓN CONTRA INTEGRANTES FANTASMA / SALIDOS ───
    let groupMeta = null
    try { groupMeta = await conn.groupMetadata(groupJid) } catch (e) {}

    if (groupMeta?.participants?.length) {
        const memberSet = new Set()
        for (const p of groupMeta.participants) {
            if (p.id) memberSet.add(getRealJid(p.id))
            if (p.lid) memberSet.add(getRealJid(p.lid))
        }

        // Limpiar pareja si abandonó el grupo
        if (me.marry && !memberSet.has(getRealJid(me.marry))) {
            unlinkCouple(senderJid, groupJid)
        }
        // Limpiar padres que no estén en el grupo
        for (const p of [...me.parents]) {
            if (!memberSet.has(getRealJid(p))) {
                unlinkParentChild(getRealJid(p), senderJid, groupJid)
            }
        }
        // Limpiar hijos que no estén en el grupo
        for (const c of [...me.children]) {
            if (!memberSet.has(getRealJid(c))) {
                unlinkParentChild(senderJid, getRealJid(c), groupJid)
            }
        }
    }

    // ─── REFUERZO 2: SANEAMIENTO CONTRA CICLOS Y CORRUPCIÓN EN DB ───
    if (me.marry && getRealJid(me.marry) === senderJid) me.marry = ''
    me.parents = uniqueJids(me.parents)
        .map(getRealJid)
        .filter(p => p && p !== senderJid && p !== me.marry)
        .slice(0, 2)

    me.children = uniqueJids(me.children)
        .map(getRealJid)
        .filter(c => c && c !== senderJid && c !== me.marry && !me.parents.includes(c))
        .slice(0, 10)

    // Recopilar JIDs únicos del linaje
    const jidsToFetch = [senderJid]
    if (me.marry) jidsToFetch.push(me.marry)
    me.parents.forEach(p => jidsToFetch.push(p))
    me.children.forEach(c => jidsToFetch.push(c))

    if (jidsToFetch.length === 1) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ⚠️ *SIN LINAJE EN ESTE GRUPO* ⚠️\n\n` +
            ` ⌲ No tienes una familia registrada activa.\n\n` +
            `   ▸ Para comenzar : *#adoptar @usuario* o *#pareja @usuario*\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    await m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🏛️ *TRAZANDO ÁRBOL GENEALÓGICO HD...*\n ⌲ Generando infografía dinástica en alta definición...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)

    // ─── REFUERZO 3: RESOLUCIÓN DE NOMBRES (USERNAME / NAME NORMAL, NUNCA LID) Y FOTOS ───
    const peopleData = {}
    const circleMaskSvg = '<svg width="120" height="120" xmlns="http://www.w3.org/2000/svg"><circle cx="60" cy="60" r="60" fill="white"/></svg>'
    const circleMaskBuf = Buffer.from(circleMaskSvg)

    await Promise.all(jidsToFetch.map(async (jid) => {
        // Resolver username o name normal (nunca LID)
        const resolvedName = await resolveMemberName(jid, groupMeta, conn)
        let cleanName = escapeXml(resolvedName, 'Familiar')
        if (cleanName.length > 12) cleanName = cleanName.substring(0, 11) + '…'

        // Color temático de fallback por rol
        let c1 = '#3b82f6', c2 = '#1d4ed8'
        if (jid === senderJid) { c1 = '#f59e0b'; c2 = '#b45309'; }
        else if (jid === me.marry) { c1 = '#f43f5e'; c2 = '#be123c'; }
        else if (me.children.includes(jid)) { c1 = '#06b6d4'; c2 = '#0e7490'; }

        // Identificar phoneJid para maximizar éxito de descarga de foto
        let phoneJid = null
        if (groupMeta?.participants) {
            const p = groupMeta.participants.find(part => 
                part.lid === jid || part.id === jid ||
                getRealJid(part.lid) === jid || getRealJid(part.id) === jid
            )
            if (p?.id && !p.id.endsWith('@lid')) phoneJid = getRealJid(p.id)
        }
        if (!phoneJid && global.db?.data?.lidmap?.[jid]) {
            phoneJid = getRealJid(global.db.data.lidmap[jid])
        }

        let picBuffer = null
        const candidateJids = [phoneJid, jid].filter(Boolean)

        for (const targetJid of candidateJids) {
            try {
                const url = await conn.profilePictureUrl(targetJid, 'image')
                if (url) {
                    const rawBuf = await fetchWithTimeout(url, 3500)
                    picBuffer = await sharp(rawBuf)
                        .resize(120, 120, { fit: 'cover', position: 'center' })
                        .ensureAlpha()
                        .composite([{ input: circleMaskBuf, blend: 'dest-in' }])
                        .png()
                        .toBuffer()
                    if (picBuffer) break
                }
            } catch (e) {}
        }

        if (!picBuffer) {
            picBuffer = await createFallbackAvatar(cleanName[0] || 'U', c1, c2)
        }

        peopleData[jid] = { name: cleanName, rawName: resolvedName, image: picBuffer }
    }))

    // ─── REFUERZO 4: MOTOR MATEMÁTICO DE DISPOSICIÓN ADAPTATIVA ───
    const hasParents = me.parents.length > 0
    const hasPartner = Boolean(me.marry)
    const hasChildren = me.children.length > 0
    const isMultiRowChildren = me.children.length > 5

    const W = 1200
    const H = isMultiRowChildren ? 1440 : 1200

    let yParents = 270
    let ySender = 560
    let yChildren1 = 870
    let yChildren2 = 1130

    if (!hasParents && hasChildren) {
        ySender = 440
        yChildren1 = 770
        yChildren2 = 1050
    } else if (hasParents && !hasChildren) {
        yParents = 370
        ySender = 720
    } else if (!hasParents && !hasChildren) {
        ySender = 580
    }

    const positions = {}

    // Posicionamiento Generación II: Titular y Cónyuge
    if (hasPartner) {
        positions[senderJid] = { x: 440, y: ySender, jid: senderJid, role: 'TÚ', type: 'main' }
        positions[me.marry] = { x: 760, y: ySender, jid: me.marry, role: 'PAREJA', type: 'partner' }
    } else {
        positions[senderJid] = { x: 600, y: ySender, jid: senderJid, role: 'TÚ', type: 'main' }
    }

    // Posicionamiento Generación I: Progenitores
    if (hasParents) {
        if (me.parents.length === 1) {
            positions[me.parents[0]] = { x: 600, y: yParents, jid: me.parents[0], role: 'PROGENITOR', type: 'parent' }
        } else {
            positions[me.parents[0]] = { x: 450, y: yParents, jid: me.parents[0], role: 'PADRE', type: 'parent' }
            positions[me.parents[1]] = { x: 750, y: yParents, jid: me.parents[1], role: 'MADRE', type: 'parent' }
        }
    }

    // Posicionamiento Generación III: Descendencia (Fila única o doble fila)
    let row1Positions = []
    let row2Positions = []

    if (hasChildren) {
        if (!isMultiRowChildren) {
            const count = me.children.length
            const spacing = count === 1 ? 0 : Math.min(270, 960 / (count - 1))
            const startX = count === 1 ? 600 : 600 - ((count - 1) * spacing) / 2
            me.children.forEach((cJid, i) => {
                const pos = {
                    x: Math.round(startX + i * spacing),
                    y: yChildren1,
                    jid: cJid,
                    role: 'HIJO/A',
                    type: 'child',
                    row: 1
                }
                positions[cJid] = pos
                row1Positions.push(pos)
            })
        } else {
            const count = me.children.length
            const row1Count = Math.ceil(count / 2)
            const row2Count = count - row1Count

            const spacing1 = Math.min(250, 920 / (row1Count - 1))
            const startX1 = 600 - ((row1Count - 1) * spacing1) / 2
            for (let i = 0; i < row1Count; i++) {
                const cJid = me.children[i]
                const pos = {
                    x: Math.round(startX1 + i * spacing1),
                    y: yChildren1,
                    jid: cJid,
                    role: 'HIJO/A',
                    type: 'child',
                    row: 1
                }
                positions[cJid] = pos
                row1Positions.push(pos)
            }

            const spacing2 = row2Count === 1 ? 0 : Math.min(250, 920 / (row2Count - 1))
            const startX2 = row2Count === 1 ? 600 : 600 - ((row2Count - 1) * spacing2) / 2
            for (let i = 0; i < row2Count; i++) {
                const cJid = me.children[row1Count + i]
                const pos = {
                    x: Math.round(startX2 + i * spacing2),
                    y: yChildren2,
                    jid: cJid,
                    role: 'HIJO/A',
                    type: 'child',
                    row: 2
                }
                positions[cJid] = pos
                row2Positions.push(pos)
            }
        }
    }

    // ─── 1. CAPA INFERIOR SVG: FONDO, MARCO Y LÍNEAS DE LINAJE ───
    let baseSvg = `
    <svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <defs>
        <linearGradient id="bgGrad" x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stop-color="#090c1a"/>
          <stop offset="50%" stop-color="#11162e"/>
          <stop offset="100%" stop-color="#080a14"/>
        </linearGradient>
        <linearGradient id="parentGrad" gradientUnits="userSpaceOnUse" x1="0" y1="200" x2="0" y2="700">
          <stop offset="0%" stop-color="#38bdf8"/>
          <stop offset="100%" stop-color="#818cf8"/>
        </linearGradient>
        <linearGradient id="childGrad1" gradientUnits="userSpaceOnUse" x1="600" y1="${ySender}" x2="600" y2="${yChildren1}">
          <stop offset="0%" stop-color="#f59e0b"/>
          <stop offset="35%" stop-color="#06b6d4"/>
          <stop offset="100%" stop-color="#3b82f6"/>
        </linearGradient>
        <linearGradient id="childGrad2" gradientUnits="userSpaceOnUse" x1="600" y1="${yChildren1}" x2="600" y2="${yChildren2}">
          <stop offset="0%" stop-color="#3b82f6"/>
          <stop offset="50%" stop-color="#8b5cf6"/>
          <stop offset="100%" stop-color="#ec4899"/>
        </linearGradient>
        <linearGradient id="marriageGrad" gradientUnits="userSpaceOnUse" x1="440" y1="${ySender}" x2="760" y2="${ySender}">
          <stop offset="0%" stop-color="#fb7185"/>
          <stop offset="50%" stop-color="#f43f5e"/>
          <stop offset="100%" stop-color="#fda4af"/>
        </linearGradient>
      </defs>

      <!-- Fondo principal -->
      <rect width="100%" height="100%" fill="url(#bgGrad)"/>

      <!-- Círculos decorativos y constelaciones -->
      <circle cx="600" cy="600" r="520" fill="none" stroke="rgba(251,191,36,0.04)" stroke-width="2"/>
      <circle cx="600" cy="600" r="380" fill="none" stroke="rgba(56,189,248,0.04)" stroke-width="2" stroke-dasharray="12 12"/>
      <circle cx="120" cy="180" r="280" fill="none" stroke="rgba(244,63,94,0.025)" stroke-width="1.5"/>
      <circle cx="1080" cy="${H-180}" r="300" fill="none" stroke="rgba(6,182,212,0.025)" stroke-width="1.5"/>

      <!-- Marco exterior lujoso -->
      <rect x="25" y="25" width="${W - 50}" height="${H - 50}" rx="24" fill="none" stroke="rgba(251,191,36,0.38)" stroke-width="2"/>
      <rect x="33" y="33" width="${W - 66}" height="${H - 66}" rx="18" fill="none" stroke="rgba(255,255,255,0.06)" stroke-width="1"/>
      
      <!-- Esquinas ornamentales doradas -->
      <path d="M 25 65 L 65 25 M 35 75 L 75 35 M 45 85 L 85 45" stroke="#fbbf24" stroke-width="1.5" opacity="0.45"/>
      <path d="M ${W-25} 65 L ${W-65} 25 M ${W-35} 75 L ${W-75} 35 M ${W-45} 85 L ${W-85} 45" stroke="#fbbf24" stroke-width="1.5" opacity="0.45"/>
      <path d="M 25 ${H-65} L 65 ${H-25} M 35 ${H-75} L 75 ${H-35} M 45 ${H-85} L 85 ${H-45}" stroke="#fbbf24" stroke-width="1.5" opacity="0.45"/>
      <path d="M ${W-25} ${H-65} L ${W-65} ${H-25} M ${W-35} ${H-75} L ${W-75} ${H-35} M ${W-45} ${H-85} L ${W-85} ${H-45}" stroke="#fbbf24" stroke-width="1.5" opacity="0.45"/>
    `

    // Línea matrimonial con cónyuge
    if (hasPartner) {
        const sx = positions[senderJid].x
        const mx = positions[me.marry].x
        baseSvg += `
          <line x1="${sx + 65}" y1="${ySender}" x2="${mx - 65}" y2="${ySender}" stroke="url(#marriageGrad)" stroke-width="4.5" stroke-dasharray="10 8"/>
          <line x1="${sx + 65}" y1="${ySender + 6}" x2="${mx - 65}" y2="${ySender + 6}" stroke="rgba(244,63,94,0.3)" stroke-width="1.5"/>
        `
    }

    // Líneas ascendentes hacia progenitores
    if (hasParents) {
        const targetX = positions[senderJid].x
        const targetY = ySender - 65
        if (me.parents.length === 1) {
            const px = positions[me.parents[0]].x
            const py = yParents + 65
            baseSvg += `<path d="M ${px} ${py} C ${px} ${(py + targetY)/2}, ${targetX} ${(py + targetY)/2}, ${targetX} ${targetY}" fill="none" stroke="url(#parentGrad)" stroke-width="3.5" stroke-linecap="round"/>`
        } else {
            const p1x = positions[me.parents[0]].x
            const p2x = positions[me.parents[1]].x
            const py = yParents + 65
            baseSvg += `<line x1="${p1x + 65}" y1="${yParents}" x2="${p2x - 65}" y2="${yParents}" stroke="#818cf8" stroke-width="2.5" stroke-dasharray="6 6" opacity="0.6"/>`
            baseSvg += `<path d="M ${p1x} ${py} C ${p1x} ${(py + targetY)/2}, ${targetX} ${(py + targetY)/2}, ${targetX} ${targetY}" fill="none" stroke="url(#parentGrad)" stroke-width="3" stroke-linecap="round"/>`
            baseSvg += `<path d="M ${p2x} ${py} C ${p2x} ${(py + targetY)/2}, ${targetX} ${(py + targetY)/2}, ${targetX} ${targetY}" fill="none" stroke="url(#parentGrad)" stroke-width="3" stroke-linecap="round"/>`
        }
    }

    // Líneas descendentes hacia hijos (Sistema Orgánico de Árbol Jerárquico)
    if (hasChildren) {
        const sourceX = hasPartner ? 600 : positions[senderJid].x
        const sourceY = hasPartner ? ySender + 40 : ySender + 65

        // Tronco central desde unión
        baseSvg += `<circle cx="${sourceX}" cy="${sourceY}" r="5.5" fill="#fbbf24"/>`

        // Ramas para Fila 1 de hijos
        row1Positions.forEach(p => {
            const midY = (sourceY + (p.y - 65)) / 2
            baseSvg += `
              <path d="M ${sourceX} ${sourceY} C ${sourceX} ${midY + 30}, ${p.x} ${midY - 20}, ${p.x} ${p.y - 65}" fill="none" stroke="url(#childGrad1)" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
              <circle cx="${p.x}" cy="${p.y - 65}" r="4" fill="#38bdf8"/>
            `
        })

        // Si hay Fila 2 de hijos: brotan desde un elegante nodo conector intermedio
        if (isMultiRowChildren && row2Positions.length > 0) {
            const nodeY = yChildren1 + 65
            baseSvg += `
              <line x1="${sourceX}" y1="${sourceY}" x2="${sourceX}" y2="${nodeY}" stroke="#3b82f6" stroke-width="3" stroke-dasharray="6 4" opacity="0.65"/>
              <circle cx="${sourceX}" cy="${nodeY}" r="6" fill="#ec4899"/>
              <circle cx="${sourceX}" cy="${nodeY}" r="11" fill="none" stroke="#ec4899" stroke-width="1.5" opacity="0.6"/>
            `
            row2Positions.forEach(p => {
                const midY2 = (nodeY + (p.y - 65)) / 2
                baseSvg += `
                  <path d="M ${sourceX} ${nodeY} C ${sourceX} ${midY2 + 25}, ${p.x} ${midY2 - 25}, ${p.x} ${p.y - 65}" fill="none" stroke="url(#childGrad2)" stroke-width="3" stroke-linecap="round" opacity="0.85"/>
                  <circle cx="${p.x}" cy="${p.y - 65}" r="4" fill="#ec4899"/>
                `
            })
        }
    }

    baseSvg += `</svg>`

    // ─── 2. CAPA SUPERIOR SVG: TEXTOS, PLACAS, ROLES Y MEDALLAS ───
    const mainUserName = peopleData[senderJid]?.name || 'TITULAR'
    let topSvg = `
    <svg width="${W}" height="${H}" xmlns="http://www.w3.org/2000/svg">
      <!-- Encabezado Real -->
      <text x="600" y="68" font-family="Arial, Helvetica, sans-serif" font-weight="900" font-size="32" fill="#f8fafc" text-anchor="middle" letter-spacing="3">ÁRBOL GENEALÓGICO &amp; LINAJE</text>
      
      <!-- Cápsula Dorada Dinastía -->
      <rect x="360" y="82" width="480" height="32" rx="16" fill="rgba(251,191,36,0.12)" stroke="#fbbf24" stroke-width="1.2"/>
      <text x="600" y="103" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="15" fill="#fbbf24" text-anchor="middle" letter-spacing="1.5">DINASTÍA IMPERIAL DE ${mainUserName.toUpperCase()}</text>

      <!-- Estadísticas de Familia -->
      <text x="600" y="142" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="bold" fill="#94a3b8" text-anchor="middle">
        👥 ${Object.keys(positions).length} Miembros Registrados · ⚜️ ${(hasParents?1:0)+1+(hasChildren?1:0)} Generaciones · 🏛️ Alianza de Grupo
      </text>
    `

    // Corazón Matrimonial Vectorial con Anillos
    if (hasPartner) {
        topSvg += `
          <circle cx="600" cy="${ySender}" r="22" fill="#1e1828" stroke="#f43f5e" stroke-width="2"/>
          <path d="M 600 ${ySender + 8} C 600 ${ySender + 8} 590 ${ySender - 2} 590 ${ySender - 8} A 7 7 0 0 1 600 ${ySender - 3} A 7 7 0 0 1 610 ${ySender - 8} C 610 ${ySender - 2} 600 ${ySender + 8} 600 ${ySender + 8}" fill="#f43f5e" />
          <text x="600" y="${ySender + 24}" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="9" fill="#fda4af" text-anchor="middle" letter-spacing="1">CASADOS</text>
        `
    }

    // Dibujar anillos, medallas y tarjetas de cada miembro
    for (const [jid, pos] of Object.entries(positions)) {
        let ringColor = '#38bdf8'
        let cardBorder = 'rgba(56,189,248,0.4)'
        let badgeIcon = '🛡️'
        let badgeBg = '#0284c7'
        let roleBg = 'rgba(56,189,248,0.18)'
        let roleColor = '#38bdf8'

        if (pos.type === 'main') {
            ringColor = '#fbbf24'
            cardBorder = 'rgba(251,191,36,0.6)'
            badgeIcon = '👑'
            badgeBg = '#d97706'
            roleBg = 'rgba(251,191,36,0.22)'
            roleColor = '#fbbf24'
        } else if (pos.type === 'partner') {
            ringColor = '#f43f5e'
            cardBorder = 'rgba(244,63,94,0.6)'
            badgeIcon = '💍'
            badgeBg = '#e11d48'
            roleBg = 'rgba(244,63,94,0.22)'
            roleColor = '#fb7185'
        } else if (pos.type === 'child') {
            const isRow2 = pos.row === 2
            ringColor = isRow2 ? '#ec4899' : '#22d3ee'
            cardBorder = isRow2 ? 'rgba(236,72,153,0.45)' : 'rgba(34,211,238,0.45)'
            badgeIcon = '⭐'
            badgeBg = isRow2 ? '#db2777' : '#0891b2'
            roleBg = isRow2 ? 'rgba(236,72,153,0.18)' : 'rgba(34,211,238,0.18)'
            roleColor = isRow2 ? '#f472b6' : '#22d3ee'
        }

        const personName = peopleData[jid]?.name || 'Familiar'

        topSvg += `
          <!-- Anillo resplandeciente exterior -->
          <circle cx="${pos.x}" cy="${pos.y}" r="64" fill="none" stroke="${ringColor}" stroke-width="4"/>
          <circle cx="${pos.x}" cy="${pos.y}" r="61" fill="none" stroke="rgba(255,255,255,0.4)" stroke-width="1.5"/>

          <!-- Medalla de rol superior -->
          <circle cx="${pos.x + 42}" cy="${pos.y - 42}" r="17" fill="${badgeBg}" stroke="#ffffff" stroke-width="2"/>
          <text x="${pos.x + 42}" y="${pos.y - 36}" font-family="Arial, Helvetica, sans-serif" font-size="14" text-anchor="middle">${badgeIcon}</text>

          <!-- Tarjeta de identificación inferior -->
          <rect x="${pos.x - 70}" y="${pos.y + 68}" width="140" height="46" rx="9" fill="#0d1124" stroke="${cardBorder}" stroke-width="1.6"/>
          <text x="${pos.x}" y="${pos.y + 87}" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="14" fill="#f8fafc" text-anchor="middle">${personName}</text>
          
          <!-- Píldora de rol -->
          <rect x="${pos.x - 50}" y="${pos.y + 94}" width="100" height="15" rx="5" fill="${roleBg}"/>
          <text x="${pos.x}" y="${pos.y + 105}" font-family="Arial, Helvetica, sans-serif" font-weight="bold" font-size="9.5" fill="${roleColor}" text-anchor="middle" letter-spacing="1">${pos.role}</text>
        `
    }

    // Pie de página
    topSvg += `
      <line x1="100" y1="${H - 55}" x2="${W - 100}" y2="${H - 55}" stroke="rgba(255,255,255,0.08)" stroke-width="1"/>
      <text x="600" y="${H - 32}" font-family="Arial, Helvetica, sans-serif" font-size="13" font-weight="bold" fill="#64748b" text-anchor="middle" letter-spacing="1">
        IKAI BOT MD · SISTEMA DE ECONOMÍA Y LINAJE IMPERIAL HD
      </text>
    </svg>`

    // ─── 3. COMPOSICIÓN MULTICAPA DE ALTA DEFINICIÓN CON SHARP ───
    const composites = []
    for (const [jid, pos] of Object.entries(positions)) {
        composites.push({
            input: peopleData[jid].image,
            left: pos.x - 60,
            top: pos.y - 60
        })
    }

    composites.push({
        input: Buffer.from(topSvg),
        left: 0,
        top: 0
    })

    const finalImageBuffer = await sharp(Buffer.from(baseSvg))
        .composite(composites)
        .png()
        .toBuffer()

    // ─── ENVÍO DEL MENSAJE CON CAPTION ELEGANTE ───
    const partnerTxt = me.marry ? `💍 *Pareja :* ${peopleData[me.marry]?.rawName || peopleData[me.marry]?.name}` : `💍 *Pareja :* _Sin alianza activa_`
    const parentsTxt = me.parents.length ? `🛡️ *Progenitores :* ${me.parents.map(p => peopleData[p]?.rawName || peopleData[p]?.name).join(' · ')}` : `🛡️ *Progenitores :* _Sin progenitores_`
    const childrenCount = me.children.length

    await conn.sendMessage(m.chat, {
        image: finalImageBuffer,
        caption: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                 ` 🏛️ *DINASTÍA IMPERIAL DE ${mainUserName.toUpperCase()}* 🏛️\n\n` +
                 ` ⌲ ${partnerTxt}\n` +
                 ` ⌲ ${parentsTxt}\n` +
                 ` ⌲ ⭐ *Descendencia :* ${childrenCount} ${childrenCount === 1 ? 'hijo/a' : 'hijos/as'}\n\n` +
                 `> ✧ *Representación Genealógica en Ultra Alta Resolución.* ✧\n` +
                 `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
    }, { quoted: m })
}

handler.help = ['arbolhd', 'familiahd']
handler.tags = ['economy']
handler.command = ['arbolhd', 'familiahd', 'arbolfamiliahd']
handler.group = true

export default handler
