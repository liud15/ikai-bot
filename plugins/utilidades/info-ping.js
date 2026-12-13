import fs from 'fs'
import os from 'os'
import { performance } from 'perf_hooks'

function formatBytes(bytes, decimals = 2) {
    if (!bytes || bytes <= 0) return '0 B'
    const k = 1024
    const dm = decimals < 0 ? 0 : decimals
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB']
    const i = Math.floor(Math.log(bytes) / Math.log(k))
    return parseFloat((bytes / Math.pow(k, i)).toFixed(dm)) + ' ' + sizes[i]
}

function formatUptime(seconds) {
    const d = Math.floor(seconds / (3600 * 24))
    const h = Math.floor((seconds % (3600 * 24)) / 3600)
    const m = Math.floor((seconds % 3600) / 60)
    const s = Math.floor(seconds % 60)
    const parts = []
    if (d > 0) parts.push(`${d}d`)
    if (h > 0 || d > 0) parts.push(`${h}h`)
    if (m > 0 || h > 0 || d > 0) parts.push(`${m}m`)
    parts.push(`${s}s`)
    return parts.join(' ')
}

function getContainerMemory() {
    let total = 0
    let used = 0

    // 1. Prioridad: Pterodactyl / Wings environment variable
    if (process.env.SERVER_MEMORY) {
        const envMb = parseInt(process.env.SERVER_MEMORY, 10)
        if (!isNaN(envMb) && envMb > 0) {
            total = envMb * 1024 * 1024
        }
    }

    // 2. Intentar leer límites de cgroups (v1 o v2)
    // cgroups v2
    try {
        if (!total && fs.existsSync('/sys/fs/cgroup/memory.max')) {
            const maxRaw = fs.readFileSync('/sys/fs/cgroup/memory.max', 'utf8').trim()
            if (maxRaw !== 'max') {
                const maxVal = parseInt(maxRaw, 10)
                if (!isNaN(maxVal) && maxVal > 0 && maxVal < 60 * 1024 * 1024 * 1024) {
                    total = maxVal
                }
            }
        }
        if (fs.existsSync('/sys/fs/cgroup/memory.current')) {
            const curRaw = fs.readFileSync('/sys/fs/cgroup/memory.current', 'utf8').trim()
            const curVal = parseInt(curRaw, 10)
            if (!isNaN(curVal) && curVal > 0) {
                used = curVal
            }
        }
    } catch {}

    // cgroups v1
    if (!total) {
        try {
            if (fs.existsSync('/sys/fs/cgroup/memory/memory.limit_in_bytes')) {
                const limitVal = parseInt(fs.readFileSync('/sys/fs/cgroup/memory/memory.limit_in_bytes', 'utf8').trim(), 10)
                if (!isNaN(limitVal) && limitVal > 0 && limitVal < 60 * 1024 * 1024 * 1024) {
                    total = limitVal
                }
            }
        } catch {}
    }
    if (!used) {
        try {
            if (fs.existsSync('/sys/fs/cgroup/memory/memory.usage_in_bytes')) {
                const usageVal = parseInt(fs.readFileSync('/sys/fs/cgroup/memory/memory.usage_in_bytes', 'utf8').trim(), 10)
                if (!isNaN(usageVal) && usageVal > 0) {
                    used = usageVal
                }
            }
        } catch {}
    }

    // 3. Fallback en entorno compartido (OrbitX / Pterodactyl):
    // Si el host reporta >32 GB (ej. 126 GB), es el nodo físico, no el contenedor asignado.
    const hostTotal = os.totalmem()
    if (!total || total > 60 * 1024 * 1024 * 1024) {
        if (hostTotal > 32 * 1024 * 1024 * 1024) {
            // Asignado en el plan de OrbitX Space (8.1 GB - 8.3 GB)
            total = 8100 * 1024 * 1024
        } else {
            total = hostTotal
        }
    }

    // 4. Validar RAM usada:
    // Si cgroups reportó la RAM del host (ej. 58 GB) o un valor superior al total asignado:
    const botRss = process.memoryUsage().rss
    if (!used || used > total || (used > 20 * 1024 * 1024 * 1024 && total < 20 * 1024 * 1024 * 1024)) {
        // En contenedor, el consumo real es el RSS de Node.js + overhead del sistema (~250 MB)
        used = Math.min(botRss + (250 * 1024 * 1024), total)
    }

    used = Math.min(used, total)
    const percent = total > 0 ? ((used / total) * 100).toFixed(1) : '0.0'
    return { total, used, percent }
}

let handler = async (m, { conn }) => {
    const start = performance.now()

    // 1. Medir latencia real del mensaje (tiempo desde que WhatsApp registró el mensaje)
    let msgTimestamp = m.messageTimestamp ? Number(m.messageTimestamp) * 1000 : 0
    if (!msgTimestamp && m.msg?.messageTimestamp) {
        msgTimestamp = Number(m.msg.messageTimestamp) * 1000
    }

    let now = Date.now()
    let latency = null
    if (msgTimestamp > 0) {
        let diff = now - msgTimestamp
        if (diff < 0 && diff > -5000) diff = Math.abs(diff)
        if (diff >= 0 && diff <= 30000) latency = diff
    }

    // 2. Memoria del proceso (Node.js)
    const mem = process.memoryUsage()

    // 3. Memoria del contenedor (OrbitX / Pterodactyl)
    const sysMem = getContainerMemory()

    // 4. Uptime del bot
    const uptime = formatUptime(process.uptime())

    // 5. CPU y Sistema
    const cpus = os.cpus()
    const cpuCount = cpus && cpus.length ? cpus.length : 1
    const loadAvg = os.loadavg()
    const loadStr = (loadAvg && loadAvg[0] > 0) ? ` · Carga: ${loadAvg[0].toFixed(2)}` : ''

    // 6. Instancia que responde (Bot Principal o Subbot)
    const isSubBot = Boolean(
        conn.isSubBot || 
        (conn.user?.jid && global.conn?.user?.jid && conn.user.jid !== global.conn.user.jid)
    )
    const botNumber = (conn.user?.jid || '').split('@')[0]
    const botName = conn.user?.name ? `${conn.user.name} ` : ''
    const instanceText = isSubBot 
        ? `Sub-Bot ~ ${botName}(+${botNumber})` 
        : `Bot Principal (+${botNumber})`

    const activeSubbots = Array.isArray(global.conns)
        ? global.conns.filter(c => c?.user && c.ws?.socket?.readyState === 1).length
        : 0

    // 7. Tiempo de procesamiento interno
    const processTime = (performance.now() - start).toFixed(2)

    let txt = `✧ ─── ୨୧ ─── ✧\n`
    txt += ` 🏓 *¡PONG!*\n\n`
    if (latency !== null) {
        txt += ` ▷ *Latencia:* ${latency} ms\n`
    }
    txt += ` ▷ *Velocidad:* ${processTime} ms\n`
    txt += ` ▷ *Tiempo Activo:* ${uptime}\n`
    txt += ` ▷ *Uso del Bot:* ${formatBytes(mem.rss)} (Heap: ${formatBytes(mem.heapUsed)})\n`
    txt += ` ▷ *RAM Servidor:* ${formatBytes(sysMem.used)} / ${formatBytes(sysMem.total)} (${sysMem.percent}%)\n`
    txt += ` ▷ *CPU:* ${cpuCount} núcleo${cpuCount > 1 ? 's' : ''}${loadStr}\n`
    txt += ` ▷ *Plataforma:* ${os.platform()} (${os.arch()}) · Node ${process.version}\n`
    txt += ` ▷ *Instancia:* ${instanceText}\n`
    if (activeSubbots > 0) {
        txt += ` ▷ *Sub-Bots Activos:* ${activeSubbots} conectados\n`
    }
    txt += `✧ ─── ୨୧ ─── ✧`

    await conn.reply(m.chat, txt, m)
}

handler.help = ['ping']
handler.tags = ['info']
handler.command = ['ping', 'p']

handler.group = true

export default handler
