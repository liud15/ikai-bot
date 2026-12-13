import axios from 'axios'
import { LIMITS, streamToDisk, preValidateUrl, cleanupFileSync, resolveMediaKey, getFileSize } from '../../lib/download-utils.js'

let handler = async (m, { conn, args, usedPrefix, command }) => {
    if (!args[0])
        throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ \`\`\`USO INCORRECTO\`\`\` ⚠️\n\n ⌲ *Ejemplo de uso:*\n   ▸ \`${usedPrefix}${command} https://krakenfiles.com/view/abYn6V0okV/file.html\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

    let kf = `https://api.ryzumi.vip/api/downloader/kfiles?url=${encodeURIComponent(args[0])}`;

    m.reply(wait);

    try {
        let res = await axios.get(kf);
        let data = res.data;

        if (!data || !data.metadata || !data.metadata.download) {
            throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR DE DESCARGA\`\`\` ❌\n\n ⌲ No se pudo obtener la información del archivo.\n\n> ✧ Intenta más tarde. ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
        }

        let { filename, file_size, type, upload_date, last_download_date, download } = data.metadata;
        let apiHeaders = data.headers;

        const check = await preValidateUrl(download, LIMITS.DOCUMENT_MAX_BYTES);
        if (!check.ok) throw check.error;

        let caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎬 \`\`\`KRAKENFILES\`\`\` 🎬\n\n\`\`\`` +
            ` ⌲ *Nombre:* ${filename}\n` +
            ` ⌲ *Tamaño:* ${file_size}\n` +
            ` ⌲ *Extensión:* ${type}\n` +
            ` ⌲ *Subido:* ${upload_date}\n` +
            ` ⌲ *Última descarga:* ${last_download_date}\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

        m.reply(caption);

        let tmpPath;
        try {
            tmpPath = await streamToDisk(download, {
                headers: apiHeaders,
                maxBytes: LIMITS.DOCUMENT_MAX_BYTES
            });

            await conn.sendMessage(m.chat, { document: { url: tmpPath }, mimetype: type || 'application/octet-stream', fileName: filename, caption }, { quoted: m });
        } finally {
            if (tmpPath) cleanupFileSync(tmpPath);
        }
    } catch (e) {
        if (typeof e === 'string') throw e; // Ya formateado
        throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ \`\`\`ERROR DE DESCARGA\`\`\` ❌\n\n ⌲ Ocurrió un error inesperado.\n\n> ✧ \`${e.message || e}\` ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
    }
};

handler.help = ['krakenfiles'].map(v => v + ' <url>');
handler.tags = ['downloader'];
handler.command = ['kfiles', 'kf', 'krakenfiles']
// handler.limit = false // removido por peticion

handler.group = true

export default handler

// handler.coin = 0 // removido por peticion
