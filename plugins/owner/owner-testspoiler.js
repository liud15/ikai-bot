import fs from 'node:fs'
import path from 'node:path'
import { ffmpeg, toPTT } from '../../lib/converter.js'

const DEFAULT_THUMB_PATH = path.resolve(process.cwd(), 'src', 'a2ui_thumb.jpg')
let cachedSamplePtt = null
let cachedSampleMp3 = null

function createSampleWavBuffer() {
    const sampleRate = 16000
    const durationSec = 2.2
    const numSamples = Math.floor(sampleRate * durationSec)
    const dataSize = numSamples * 2
    const wav = Buffer.alloc(44 + dataSize)

    wav.write('RIFF', 0)
    wav.writeUInt32LE(36 + dataSize, 4)
    wav.write('WAVE', 8)
    wav.write('fmt ', 12)
    wav.writeUInt32LE(16, 16)
    wav.writeUInt16LE(1, 20)
    wav.writeUInt16LE(1, 22)
    wav.writeUInt32LE(sampleRate, 24)
    wav.writeUInt32LE(sampleRate * 2, 28)
    wav.writeUInt16LE(2, 32)
    wav.writeUInt16LE(16, 34)
    wav.write('data', 36)
    wav.writeUInt32LE(dataSize, 40)

    const notes = [523.25, 659.25, 783.99, 1046.5]
    for (let i = 0; i < numSamples; i++) {
        const t = i / sampleRate
        const noteIdx = Math.min(notes.length - 1, Math.floor(t / 0.5))
        const freq = notes[noteIdx]
        const localT = t - noteIdx * 0.5
        const env = Math.exp(-localT * 4.5) * Math.min(1, localT / 0.02) * Math.min(1, (durationSec - t) / 0.1)
        const sample = Math.sin(2 * Math.PI * freq * t) * 0.38 * env
        wav.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round(sample * 32767))), 44 + i * 2)
    }
    return wav
}

/**
 * Generates sample OGG/Opus or MP3 audio buffer in memory via ffmpeg.
 */
async function getTestAudioFooter(pttMode = false) {
    if (pttMode && cachedSamplePtt) return { audio: cachedSamplePtt, mimetype: 'audio/ogg; codecs=opus', ptt: true, seconds: 2 }
    if (!pttMode && cachedSampleMp3) return cachedSampleMp3

    const wav = createSampleWavBuffer()
    if (!pttMode) {
        try {
            const mp3Res = await ffmpeg(wav, ['-vn', '-c:a', 'libmp3lame', '-b:a', '128k', '-f', 'mp3'], 'wav', 'mp3')
            if (Buffer.isBuffer(mp3Res?.data) && mp3Res.data.length > 0) {
                cachedSampleMp3 = { audio: mp3Res.data, mimetype: 'audio/mpeg', ptt: false, seconds: 2 }
                return cachedSampleMp3
            }
        } catch (_) {}
    }

    const converted = await toPTT(wav, 'wav')
    if (!Buffer.isBuffer(converted?.data) || converted.data.length === 0) {
        throw new Error('No se pudo generar el audio de prueba.')
    }
    if (pttMode) {
        cachedSamplePtt = converted.data
        return { audio: cachedSamplePtt, mimetype: 'audio/ogg; codecs=opus', ptt: true, seconds: 2 }
    }
    cachedSampleMp3 = { audio: converted.data, mimetype: 'audio/ogg; codecs=opus', ptt: false, seconds: 2 }
    return cachedSampleMp3
}

function getFallbackThumbBuffer() {
    if (fs.existsSync(DEFAULT_THUMB_PATH)) {
        return fs.readFileSync(DEFAULT_THUMB_PATH)
    }
    return Buffer.from(
        'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+ip1sAAAAASUVORK5CYII=',
        'base64'
    )
}

async function resolveAudioInput(m, pttMode = false) {
    const q = m.quoted
    const qMime = q?.mimetype || q?.msg?.mimetype || ''
    if (q && (q.mtype === 'audioMessage' || /^audio\//i.test(qMime))) {
        const buf = await q.download()
        if (Buffer.isBuffer(buf) && buf.length > 0) {
            return {
                audio: buf,
                mimetype: qMime || 'audio/ogg; codecs=opus',
                ptt: Boolean(pttMode),
                ...(q.msg?.seconds ? { seconds: q.msg.seconds } : {})
            }
        }
    }

    return getTestAudioFooter(pttMode)
}

async function resolveVisualInput(m) {
    const q = m.quoted
    const qMime = q?.mimetype || q?.msg?.mimetype || ''
    if (q && (q.mtype === 'imageMessage' || /^image\//i.test(qMime))) {
        const buf = await q.download()
        if (Buffer.isBuffer(buf) && buf.length > 0) return { kind: 'image', buffer: buf }
    }
    if (q && (q.mtype === 'videoMessage' || /^video\//i.test(qMime))) {
        const buf = await q.download()
        if (Buffer.isBuffer(buf) && buf.length > 0) return { kind: 'video', buffer: buf }
    }
    return { kind: 'image', buffer: getFallbackThumbBuffer() }
}

let handler = async (m, { conn, usedPrefix, command, text }) => {
    const prefix = usedPrefix || '.'

    try {
        switch (command) {
            case 'testspoiler':
            case 'labspoiler':
                return await conn.sendButtons(
                    m.chat,
                    {
                        title: '🧪 Laboratorio: Spoiler & AudioFooter',
                        subtitle: 'Baileys 7.2.1 + Wrapper Ikai',
                        text:
                            'Prueba cada formato desde los botones o respondiendo a una *imagen*, *video* o *audio*:\n\n' +
                            `• \`${prefix}spoilerimg\` — imagen/video con *spoilerMessage* + *isSpoiler*\n` +
                            `• \`${prefix}spoilertxt\` — texto con formato nativo \`||spoiler||\`\n` +
                            `• \`${prefix}audiofooter\` — tarjeta con audio MP3/OGG en footer (sin text)\n` +
                            `• \`${prefix}audiofooterptt\` — variante nota de voz PTT en footer\n` +
                            `• \`${prefix}spoilerraw\` — texto forzado con wrapper \`spoilerMessage\` proto`,
                        footer: 'Toca un botón para probar ahora',
                        mentions: [m.sender],
                        buttons: [
                            { text: '🖼️ Imagen Spoiler', id: `${prefix}spoilerimg` },
                            { text: '🫥 Texto ||Spoiler||', id: `${prefix}spoilertxt` },
                            { text: '🔊 AudioFooter (Audio)', id: `${prefix}audiofooter` },
                            { text: '🎙️ AudioFooter (PTT)', id: `${prefix}audiofooterptt` }
                        ]
                    },
                    m
                )

            case 'spoilertxt':
                return await conn.sendMessage(
                    m.chat,
                    {
                        text: text?.trim() || '👀 Este texto usa formato spoiler nativo de WhatsApp Beta.',
                        mentions: [m.sender],
                        spoiler: true
                    },
                    { quoted: m }
                )

            case 'spoilerraw':
                return await conn.sendMessage(
                    m.chat,
                    {
                        text: text?.trim() || '🧪 Texto envuelto directamente en proto spoilerMessage.',
                        mentions: [m.sender],
                        spoiler: 'proto'
                    },
                    { quoted: m }
                )

            case 'spoilerimg': {
                const media = await resolveVisualInput(m)
                const caption = text?.trim() || `🫥 ${media.kind === 'video' ? 'Video' : 'Imagen'} enviada con *spoiler: true*`
                return await conn.sendMessage(
                    m.chat,
                    {
                        [media.kind]: media.buffer,
                        caption,
                        mentions: [m.sender],
                        spoiler: true
                    },
                    { quoted: m }
                )
            }

            case 'audiofooter':
            case 'audiofooterptt': {
                const pttMode = command === 'audiofooterptt'
                const audioFooter = await resolveAudioInput(m, pttMode)
                return await conn.sendButtons(
                    m.chat,
                    {
                        title: pttMode ? '🎙️ AudioFooter (PTT)' : '🔊 AudioFooter (Audio)',
                        subtitle: 'InteractiveMessage.Footer sin text',
                        text: text?.trim() || `Tarjeta Native Flow con \`audioFooter\` (${pttMode ? 'PTT Opus' : audioFooter.mimetype}, sin footer de texto).`,
                        audioFooter,
                        mentions: [m.sender],
                        buttons: [
                            { text: '🖼️ Probar Imagen Spoiler', id: `${prefix}spoilerimg` },
                            { text: '📋 Copiar tag', copy: 'IKAI-AUDIO-FOOTER' },
                            { text: '🧪 Volver al Lab', id: `${prefix}testspoiler` }
                        ]
                    },
                    m
                )
            }
        }
    } catch (error) {
        console.error('[owner-testspoiler] Error:', error)
        return m.reply(`❌ Error en prueba *${command}*:\n${error?.message || error}`)
    }
}

handler.help = [
    'testspoiler',
    'spoilerimg [caption]',
    'spoilertxt [texto]',
    'audiofooter [texto]',
    'audiofooterptt [texto]',
    'spoilerraw [texto]'
]
handler.tags = ['owner']
handler.command = /^(testspoiler|labspoiler|spoilertxt|spoilerraw|spoilerimg|audiofooter|audiofooterptt)$/i
handler.owner = true

export default handler
