import path from 'node:path'
import { createWriteStream } from 'node:fs'
import {
    mkdir,
    unlink,
    writeFile
} from 'node:fs/promises'
import { Transform } from 'node:stream'
import { pipeline } from 'node:stream/promises'

import {
    downloadContentFromMessage,
    extractMessageContent,
    getContentType
} from 'baileys'

const SAVE_DIR =
    path.resolve('./VerUnaVezGuardados')

// Límite propio del bot, no de WhatsApp.
// Modifícalo según el espacio disponible.
const MAX_FILE_SIZE =
    200 * 1024 * 1024

// IMPORTANTE: Lo cambiamos a false para que se guarde SIEMPRE, 
// sin importar si el comando antiver está activado o no.
const REQUIRE_ANTIVER = false
const DEBUG = false

const activeMessages = new Set()
const recentlySaved = new Set()

const VIEW_ONCE_WRAPPERS = new Set([
    'viewOnceMessage',
    'viewOnceMessageV2',
    'viewOnceMessageV2Extension'
])

const SUPPORTED_MEDIA = new Set([
    'imageMessage',
    'videoMessage',
    'audioMessage'
])

let handler = m => m

handler.before = async function (m) {
    if (DEBUG) {
        console.log('\n[DEBUG VER UNA VEZ] === NUEVO MENSAJE ===');
        console.log('[DEBUG VER UNA VEZ] m.mtype:', m.mtype);
        console.log('[DEBUG VER UNA VEZ] m keys:', Object.keys(m));
        console.log('[DEBUG VER UNA VEZ] m.msg keys:', m.msg ? Object.keys(m.msg) : 'undefined');
        if (m.msg) {
             console.log('[DEBUG VER UNA VEZ] m.msg.viewOnce:', m.msg.viewOnce);
             console.log('[DEBUG VER UNA VEZ] m.msg mimetype:', m.msg.mimetype);
        }
    }

    const chat =
        global.db.data.chats?.[m.chat]

    if (
        chat?.isBanned ||
        m.fromMe ||
        (
            REQUIRE_ANTIVER &&
            !chat?.antiver
        )
    ) {
        return false
    }

    const messageId =
        m.id ||
        m.key?.id ||
        ''

    if (
        activeMessages.has(messageId) ||
        recentlySaved.has(messageId)
    ) {
        return false
    }

    /*
     * Detectar el wrapper exterior y extraer
     * el contenido real.
     */
    const wrapperType =
        getContentType(m.message)

    const content =
        extractMessageContent(
            m.message
        )

    if (!content) return false

    const mediaType =
        getContentType(content)

    if (
        !mediaType ||
        !SUPPORTED_MEDIA.has(mediaType)
    ) {
        return false
    }

    const mediaMessage =
        content[mediaType]

    const isViewOnce =
        VIEW_ONCE_WRAPPERS.has(
            wrapperType
        ) ||
        mediaMessage?.viewOnce === true ||
        m.msg?.viewOnce === true

    if (!isViewOnce) {
        return false
    }

    activeMessages.add(messageId)

    let filePath = null

    try {
        await mkdir(
            SAVE_DIR,
            {
                recursive: true
            }
        )

        const declaredSize =
            normalizeFileLength(
                mediaMessage?.fileLength
            )

        if (
            declaredSize > MAX_FILE_SIZE
        ) {
            console.warn(
                `[VER UNA VEZ] Archivo rechazado: ` +
                `${formatFileSize(declaredSize)}`
            )

            return false
        }

        const sender =
            sanitizeFilename(
                String(
                    m.sender || 'desconocido'
                ).split('@')[0]
            )

        const safeMessageId =
            sanitizeFilename(
                messageId ||
                `${Date.now()}`
            )

        const extension =
            getExtension(
                mediaType,
                mediaMessage?.mimetype
            )

        const baseName =
            `VerUnaVez_${sender}_${safeMessageId}`

        filePath =
            path.join(
                SAVE_DIR,
                `${baseName}.${extension}`
            )

        const downloadType =
            getDownloadType(
                mediaType,
                mediaMessage
            )

        if (DEBUG) {
            console.log(
                '[VER UNA VEZ] Descargando:',
                {
                    messageId,
                    sender: m.sender,
                    wrapperType,
                    mediaType,
                    downloadType,
                    declaredSize
                }
            )
        }

        const mediaStream =
            await downloadContentFromMessage(
                mediaMessage,
                downloadType
            )

        let downloadedSize = 0

        const sizeLimiter =
            new Transform({
                transform(
                    chunk,
                    encoding,
                    callback
                ) {
                    downloadedSize +=
                        chunk.length

                    if (
                        downloadedSize >
                        MAX_FILE_SIZE
                    ) {
                        const error =
                            new Error(
                                'El medio supera el límite permitido.'
                            )

                        error.code =
                            'MEDIA_TOO_LARGE'

                        callback(error)
                        return
                    }

                    callback(null, chunk)
                }
            })

        /*
         * flags: 'wx' impide sobrescribir un
         * mensaje que ya fue guardado.
         */
        await pipeline(
            mediaStream,
            sizeLimiter,
            createWriteStream(
                filePath,
                {
                    flags: 'wx',
                    mode: 0o600
                }
            )
        )

        if (!downloadedSize) {
            throw new Error(
                'La descarga produjo un archivo vacío.'
            )
        }

        const caption =
            typeof mediaMessage?.caption ===
            'string'
                ? mediaMessage.caption.trim()
                : ''

        const metadata = [
            `Remitente: @${sender}`,
            `JID: ${m.sender || 'Desconocido'}`,
            `Fecha: ${new Date().toLocaleString('es-PE')}`,
            `ID: ${messageId || 'Desconocido'}`,
            `Tipo: ${mediaType}`,
            `MIME: ${mediaMessage?.mimetype || 'Desconocido'}`,
            `Tamaño: ${formatFileSize(downloadedSize)}`,
            `Texto adjunto: ${caption || 'Sin texto'}`
        ].join('\n')

        await writeFile(
            path.join(
                SAVE_DIR,
                `${baseName}.txt`
            ),
            metadata,
            {
                encoding: 'utf8',
                flag: 'wx',
                mode: 0o600
            }
        ).catch(error => {
            if (error?.code !== 'EEXIST') {
                throw error
            }
        })

        recentlySaved.add(messageId)

        const expirationTimer =
            setTimeout(() => {
                recentlySaved.delete(
                    messageId
                )
            }, 30 * 60_000)

        expirationTimer.unref?.()

        console.log(
            `[VER UNA VEZ] ✔ Archivo guardado: ` +
            `${filePath} ` +
            `(${formatFileSize(downloadedSize)})`
        )
    } catch (error) {
        /*
         * Evitar dejar un archivo incompleto.
         */
        if (filePath) {
            await unlink(filePath)
                .catch(() => {})
        }

        if (error?.code === 'EEXIST') {
            if (DEBUG) {
                console.log(
                    `[VER UNA VEZ] El mensaje ${messageId} ` +
                    'ya estaba guardado.'
                )
            }

            recentlySaved.add(messageId)
            return false
        }

        if (
            error?.code ===
            'MEDIA_TOO_LARGE'
        ) {
            console.warn(
                `[VER UNA VEZ] Archivo demasiado grande: ` +
                `${messageId}`
            )

            return false
        }

        console.error(
            '[VER UNA VEZ] Error al guardar:',
            {
                messageId,
                chat: m.chat,
                sender: m.sender,
                error:
                    error?.message ||
                    error
            }
        )
    } finally {
        activeMessages.delete(
            messageId
        )
    }

    return false
}

export default handler

function getDownloadType(
    mediaType,
    mediaMessage
) {
    switch (mediaType) {
        case 'imageMessage':
            return 'image'

        case 'videoMessage':
            return mediaMessage?.ptv
                ? 'ptv'
                : 'video'

        case 'audioMessage':
            return mediaMessage?.ptt
                ? 'ptt'
                : 'audio'

        default:
            throw new TypeError(
                `Tipo no compatible: ${mediaType}`
            )
    }
}

function getExtension(
    mediaType,
    mimetype = ''
) {
    const mime =
        String(mimetype)
            .toLowerCase()

    if (mediaType === 'imageMessage') {
        if (mime.includes('png')) {
            return 'png'
        }

        if (mime.includes('webp')) {
            return 'webp'
        }

        return 'jpg'
    }

    if (mediaType === 'videoMessage') {
        if (mime.includes('webm')) {
            return 'webm'
        }

        return 'mp4'
    }

    if (mediaType === 'audioMessage') {
        if (mime.includes('mpeg')) {
            return 'mp3'
        }

        if (mime.includes('mp4')) {
            return 'm4a'
        }

        if (mime.includes('aac')) {
            return 'aac'
        }

        return 'ogg'
    }

    return 'bin'
}

function normalizeFileLength(value) {
    if (typeof value === 'number') {
        return Number.isFinite(value)
            ? value
            : 0
    }

    if (typeof value === 'bigint') {
        return Number(value)
    }

    if (
        value &&
        typeof value.toNumber ===
        'function'
    ) {
        return value.toNumber()
    }

    const converted =
        Number(
            value?.toString?.() ??
            value
        )

    return Number.isFinite(converted)
        ? converted
        : 0
}

function sanitizeFilename(value = '') {
    return String(value)
        .replace(
            /[^a-zA-Z0-9_-]/g,
            '_'
        )
        .slice(0, 80) ||
        'desconocido'
}

function formatFileSize(bytes) {
    const value =
        Number(bytes)

    if (
        !Number.isFinite(value) ||
        value <= 0
    ) {
        return '0 Bytes'
    }

    const units = [
        'Bytes',
        'KB',
        'MB',
        'GB',
        'TB'
    ]

    const index =
        Math.min(
            Math.floor(
                Math.log(value) /
                Math.log(1024)
            ),
            units.length - 1
        )

    const result =
        value /
        Math.pow(1024, index)

    return `${
        result.toFixed(
            index === 0 ? 0 : 2
        )
    } ${units[index]}`
}
