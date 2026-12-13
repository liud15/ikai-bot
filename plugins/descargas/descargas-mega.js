// Plugin descargador de Mega (.mega)
// Soporta archivos individuales y carpetas completas
// Usa megajs para descarga directa con stream a disco para archivos grandes
import { File } from 'megajs'
import { createWriteStream, existsSync, mkdirSync, unlinkSync } from 'fs'
import { pipeline } from 'stream/promises'
import { randomBytes } from 'crypto'
import { lookup } from 'mime-types'
import { botTmpDir, botMediaDir, tmpPathFor, getPathSpace, formatBytes } from '../../lib/tmp.js'

// ── Configuración ──────────────────────────────────────────────────────────────
const MAX_SIZE_MB = 2048           // 2 GB en MB
const MAX_SIZE_BYTES = MAX_SIZE_MB * 1024 * 1024
const STREAM_THRESHOLD_MB = 200    // >200 MB → stream a disco; ≤200 MB en RAM (más rápido)
const MAX_FOLDER_FILES = 50        // máximo de archivos por carpeta
const DELAY_BETWEEN = 2000         // pausa entre archivos de carpeta (ms)

// ── Opciones de descarga optimizadas (servidor con 6 GB RAM) ───────────────────
// Defaults de megajs: 4 conexiones, 128KB chunks iniciales, 1MB max chunk
// Optimizado para ~5 GB RAM libres y conexión decente
const DOWNLOAD_OPTS = {
    maxConnections: 10,              // 10 conexiones paralelas (default: 4)
    initialChunkSize: 1024 * 1024,   // 1 MB inicial (default: 128 KB)
    chunkSizeIncrement: 1024 * 1024, // crece 1 MB por chunk (default: 128 KB)
    maxChunkSize: 16 * 1024 * 1024   // 16 MB máximo por chunk (default: 1 MB)
}

const delay = ms => new Promise(r => setTimeout(r, ms))

// ── Regex para validar URLs de Mega ────────────────────────────────────────────
const MEGA_URL_REGEX = /^https?:\/\/mega\.(nz|co\.nz)\/(file|folder|#F?!)/i

/** Envía un mensaje de forma segura, sin crashear si la conexión se cerró */
async function safeSend(conn, chat, content, opts = {}) {
    try {
        return await conn.sendMessage(chat, content, opts)
    } catch (e) {
        console.error('[mega] safeSend falló:', e.message)
        return null
    }
}

/**
 * Determina si la URL es de carpeta
 * Formatos soportados:
 *   - mega.nz/folder/ID#KEY
 *   - mega.nz/#F!ID!KEY
 */
function isFolderUrl(url) {
    return /\/folder\//i.test(url) || /\/#F!/i.test(url)
}

/**
 * Formatea bytes a una cadena legible (ej: "1.5 GB", "340 MB")
 */
function fmtSize(bytes) {
    if (!bytes || bytes <= 0) return 'desconocido'
    if (bytes >= 1024 * 1024 * 1024) return (bytes / (1024 * 1024 * 1024)).toFixed(2) + ' GB'
    if (bytes >= 1024 * 1024) return (bytes / (1024 * 1024)).toFixed(1) + ' MB'
    if (bytes >= 1024) return (bytes / 1024).toFixed(0) + ' KB'
    return bytes + ' B'
}

/**
 * Descarga un archivo de Mega y lo envía por WhatsApp.
 * Usa stream a disco para archivos grandes, buffer para pequeños.
 */
async function downloadAndSend(conn, chat, file, quoted, label = '') {
    const fileName = file.name || 'archivo_mega'
    const fileSize = file.size || 0
    const sizeMB = fileSize / (1024 * 1024)
    const sizeStr = fmtSize(fileSize)
    const prefix = label ? `${label} ` : ''

    // ── Validar tamaño ─────────────────────────────────────────────────────────
    if (fileSize > MAX_SIZE_BYTES) {
        await safeSend(conn, chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ARCHIVO MUY GRANDE\`\`\`\n\n> ⊹ ${prefix}*${fileName}* pesa *${sizeStr}* y supera el límite de *${fmtSize(MAX_SIZE_BYTES)}*.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        }, { quoted })
        return { ok: false, reason: 'size' }
    }

    // ── Verificar espacio en disco ──────────────────────────────────────────────
    const tmpDir = sizeMB > 50 ? botMediaDir : botTmpDir
    if (!existsSync(tmpDir)) mkdirSync(tmpDir, { recursive: true })

    try {
        const space = getPathSpace(tmpDir)
        const requiredBytes = Math.ceil(fileSize * 2.25)
        if (space.freeBytes < requiredBytes) {
            await safeSend(conn, chat, {
                text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR DE ESPACIO\`\`\`\n\n> ⊹ ${prefix}Sin espacio suficiente en disco para *${fileName}* (${sizeStr}).\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            }, { quoted })
            return { ok: false, reason: 'space' }
        }
    } catch (_) { /* statfsSync puede fallar en Windows, continuar */ }

    const mimetype = lookup(fileName) || 'application/octet-stream'
    const isDocument = sizeMB > 160 || !/^(video|image|audio)\//.test(mimetype)
    const tmpName = randomBytes(8).toString('hex') + '_' + fileName.replace(/[^a-zA-Z0-9._-]/g, '_')
    const tmpPath = tmpPathFor(sizeMB, tmpName)

    try {
        if (sizeMB > STREAM_THRESHOLD_MB) {
            // ── Stream a disco para archivos grandes ────────────────────────────
            const stream = file.download(DOWNLOAD_OPTS)
            await pipeline(stream, createWriteStream(tmpPath))

            // Enviar con ruta local (Baileys lo lee directo)
            const mediaKey = isDocument ? 'document'
                : /^video/.test(mimetype) ? 'video'
                : /^audio/.test(mimetype) ? 'audio'
                : /^image/.test(mimetype) ? 'image'
                : 'document'

            const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ARCHIVO DESCARGADO\`\`\`\n\n> ⊹ ${prefix}*${fileName}*\n> ⊹ *Tamaño:* ${sizeStr}\n> ⊹ *Fuente:* Mega\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

            await conn.sendMessage(chat, {
                [mediaKey]: { url: tmpPath },
                mimetype,
                fileName,
                caption
            }, { quoted })
        } else {
            // ── Buffer en memoria para archivos pequeños ────────────────────────
            const buffer = await file.downloadBuffer(DOWNLOAD_OPTS)

            if (!buffer || buffer.length < 100) {
                await safeSend(conn, chat, {
                    text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ARCHIVO CORRUPTO\`\`\`\n\n> ⊹ ${prefix}El archivo *${fileName}* está vacío o corrupto.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
                }, { quoted })
                return { ok: false, reason: 'corrupt' }
            }

            const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ \`\`\`ARCHIVO DESCARGADO\`\`\` ✅\n\n ⌲ ${prefix}*${fileName}*\n ⌲ *Tamaño:* ${sizeStr}\n ⌲ *Fuente:* Mega\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

            await conn.sendFile(chat, buffer, fileName, caption, quoted, false, {
                mimetype,
                asDocument: isDocument
            })
        }

        return { ok: true }
    } finally {
        // Limpiar temporal SIEMPRE
        try { if (existsSync(tmpPath)) unlinkSync(tmpPath) } catch (_) {}
    }
}

/**
 * Recolecta todos los archivos de una carpeta (recursivo, aplana subcarpetas)
 */
function collectFiles(node, maxDepth = 5, depth = 0) {
    const files = []
    if (!node.children || depth > maxDepth) return files

    for (const child of node.children) {
        if (child.directory) {
            files.push(...collectFiles(child, maxDepth, depth + 1))
        } else {
            files.push(child)
        }
    }
    return files
}

// ═══════════════════════════════════════════════════════════════════════════════
// Handler principal
// ═══════════════════════════════════════════════════════════════════════════════

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`USO INCORRECTO\`\`\` ⚠️\n\n``` +
            ` ⌲ Ingresa un link de Mega para descargar.\n\n` +
            ` ⌲ *Archivo:*\n   ▸ \`${usedPrefix + command} https://mega.nz/file/abc123#key456\`\n` +
            ` ⌲ *Carpeta:*\n   ▸ \`${usedPrefix + command} https://mega.nz/folder/abc123#key456\`\n\n` +
            `> ✧ Límite: ${fmtSize(MAX_SIZE_BYTES)} por archivo ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    // ── Validar URL ────────────────────────────────────────────────────────────
    const url = text.trim().split(/\s+/)[0]

    if (!MEGA_URL_REGEX.test(url)) {
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ENLACE INVÁLIDO\`\`\` ❌\n\n``` +
            ` ⌲ Debe ser un link de *mega.nz*\n\n` +
            ` ⌲ *Formatos válidos:*\n` +
            `   ▸ \```https://mega.nz/file/abc123#key456\`\n``` +
            `   ▸ \```https://mega.nz/folder/abc123#key456\`\n``` +
            `   ▸ \`https://mega.nz/#!abc123!key456\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        )
    }

    const isFolder = isFolderUrl(url)

    try {
        await m.react('⌛')

        // ── Cargar metadatos ───────────────────────────────────────────────────
        const megaFile = File.fromURL(url)

        await safeSend(conn, m.chat, {
            text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⏳ \`\`\`OBTENIENDO INFO\`\`\` ⏳\n\n ⌲ Obteniendo información de la ${isFolder ? 'carpeta' : 'archivo'}...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        }, { quoted: m })

        await megaFile.loadAttributes()

        if (isFolder) {
            // ══════════════════════════════════════════════════════════════════
            // CARPETA
            // ══════════════════════════════════════════════════════════════════
            const folderName = megaFile.name || 'Carpeta Mega'
            const allFiles = collectFiles(megaFile)

            if (allFiles.length === 0) {
                await m.react('❌')
                return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`CARPETA VACÍA\`\`\` ❌\n\n ⌲ La carpeta *${folderName}* está vacía o no tiene archivos descargables.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
            }

            // Calcular tamaño total
            const totalSize = allFiles.reduce((acc, f) => acc + (f.size || 0), 0)
            const filesToDownload = allFiles.slice(0, MAX_FOLDER_FILES)
            const skipped = allFiles.length - filesToDownload.length

            // Verificar que al menos algunos archivos no excedan el límite
            const downloadable = filesToDownload.filter(f => (f.size || 0) <= MAX_SIZE_BYTES)

            let listText = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📂 \`\`\`${folderName.toUpperCase()}\`\`\` 📂\n\n`
            listText += ` ⌲ *Archivos:* ${allFiles.length}\n`
            listText += ` ⌲ *Tamaño total:* ${fmtSize(totalSize)}\n\n`
            if (skipped > 0) listText += ` ⌲ ⚠️ Solo se descargarán los primeros *${MAX_FOLDER_FILES}* archivos.\n`
            if (downloadable.length < filesToDownload.length) {
                listText += ` ⌲ ⚠️ *${filesToDownload.length - downloadable.length}* archivo(s) superan el límite de ${fmtSize(MAX_SIZE_BYTES)}.\n`
            }
            listText += `\n`

            // Listar archivos
            filesToDownload.forEach((f, i) => {
                const icon = (f.size || 0) > MAX_SIZE_BYTES ? '🚫' : '📄'
                listText += `   ▸ ${icon} \`${i + 1}.\` ${f.name || 'sin nombre'} (${fmtSize(f.size)})\n`
            })

            listText += `\n> ✧ Descargando ${downloadable.length} archivo(s)... ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

            await safeSend(conn, m.chat, { text: listText }, { quoted: m })

            // Descargar uno por uno
            let enviados = 0
            let errores = 0

            for (let i = 0; i < downloadable.length; i++) {
                const file = downloadable[i]
                try {
                    const label = `[${i + 1}/${downloadable.length}]`
                    const result = await downloadAndSend(conn, m.chat, file, m, label)

                    if (result.ok) {
                        enviados++
                    } else {
                        errores++
                    }

                    // Pausa entre archivos para no saturar
                    if (i < downloadable.length - 1) await delay(DELAY_BETWEEN)
                } catch (err) {
                    errores++
                    console.error(`[mega] Error descargando ${file.name}:`, err.message)
                    await safeSend(conn, m.chat, {
                        text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR EN ARCHIVO\`\`\` ❌\n\n ⌲ Error al descargar *${file.name || 'archivo'}*:\n   ▸ \`${err.message}\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
                    }, { quoted: m })
                }
            }

            await m.react('✅')
            await safeSend(conn, m.chat, {
                text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📊 \`\`\`RESUMEN DE DESCARGA\`\`\` 📊\n\n``` +
                    ` ⌲ *Carpeta:* ${folderName}\n` +
                    ` ⌲ *Enviados:* ${enviados}\n` +
                    ` ⌲ *Errores:* ${errores}\n` +
                    (skipped > 0 ? ` ⌲ *Omitidos:* ${skipped}\n` : '') +
                    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            }, { quoted: m })

        } else {
            // ══════════════════════════════════════════════════════════════════
            // ARCHIVO INDIVIDUAL
            // ══════════════════════════════════════════════════════════════════
            const fileName = megaFile.name || 'archivo_mega'
            const fileSize = megaFile.size || 0
            const sizeStr = fmtSize(fileSize)

            // Verificar tamaño
            if (fileSize > MAX_SIZE_BYTES) {
                await m.react('❌')
                return m.reply(
                    `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`ARCHIVO MUY GRANDE\`\`\` ⚠️\n\n` +
                    ` ⌲ El archivo *${fileName}* pesa *${sizeStr}* y supera el límite de *${fmtSize(MAX_SIZE_BYTES)}*.\n\n` +
                    `> ✧ Descarga manual: ✧\n> ✧ ${url} ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
                )
            }

            await safeSend(conn, m.chat, {
                text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 📦 \`\`\`DESCARGANDO ARCHIVO\`\`\` 📦\n\n ⌲ *Archivo:* ${fileName}\n ⌲ *Tamaño:* ${sizeStr}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            }, { quoted: m })

            const result = await downloadAndSend(conn, m.chat, megaFile, m)

            if (result.ok) {
                await m.react('✅')
            } else {
                await m.react('❌')
            }
        }
    } catch (error) {
        console.error('[mega] Error:', error)
        await m.react('❌')

        // Mensajes de error amigables según el tipo
        let errorMsg = 'Error al procesar el enlace de Mega.'
        if (error.message?.includes('EKEY') || error.message?.includes('key')) {
            errorMsg = 'Clave de descifrado inválida. El enlace puede estar incompleto.'
        } else if (error.message?.includes('ETOOMANY') || error.message?.includes('bandwidth')) {
            errorMsg = 'Mega ha limitado las descargas temporalmente. Intenta más tarde.'
        } else if (error.message?.includes('ENOENT') || error.message?.includes('not found')) {
            errorMsg = 'El archivo o carpeta no existe. Puede haber sido eliminado.'
        } else if (error.message?.includes('EACCESS') || error.message?.includes('access')) {
            errorMsg = 'No se tiene acceso al archivo. Puede ser privado.'
        } else {
            errorMsg += `\n   ▸ \`${error.message}\``
        }

        await safeSend(conn, m.chat, { text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR EN MEGA\`\`\` ❌\n\n ⌲ ${errorMsg}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*` }, { quoted: m })
    }
}

handler.command = ['mega', 'megadl', 'megadownload']
handler.help = ['mega <url>']
handler.tags = ['descargas']
// handler.limit = false // removido por peticion

handler.group = true

export default handler

// handler.coin = 0 // removido por peticion
