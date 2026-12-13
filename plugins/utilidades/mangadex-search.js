import axios from 'axios';

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) {
        return m.reply(`*⚠️ Por favor, ingresa el nombre de un manga o manhwa.*\n\n*Ejemplo:*\n${usedPrefix + command} kimetsu no yaiba`);
    }

    try {
        await m.reply('🔍 *Buscando en MangaDex...*');

        const { data } = await axios.get('https://api.mangadex.org/manga', {
            params: {
                title: text.trim(),
                limit: 25,
                'includes[]': 'cover_art',
                'contentRating[]': ['safe', 'suggestive', 'erotica']
            },
            headers: {
                'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)'
            },
            timeout: 15000
        });

        if (!data || !data.data || data.data.length === 0) {
            return m.reply(`*❌ No se encontraron resultados para:* ${text}`);
        }

        const rows = [];
        let firstCoverUrl = null;

        for (let i = 0; i < data.data.length; i++) {
            const manga = data.data[i];
            const titles = manga.attributes.title || {};
            const title = titles.es || titles['es-la'] || titles.en || titles['ja-ro'] || Object.values(titles)[0] || 'Desconocido';

            // Buscar la portada
            const coverRel = manga.relationships?.find(r => r.type === 'cover_art');
            const coverFile = coverRel?.attributes?.fileName;
            if (coverFile && !firstCoverUrl) {
                firstCoverUrl = `https://uploads.mangadex.org/covers/${manga.id}/${coverFile}.512.jpg`;
            }

            const status = manga.attributes.status || 'unknown';
            const year = manga.attributes.year || 'N/A';

            rows.push({
                title: title.substring(0, 70), // Límite de WhatsApp
                description: `Estado: ${status} | Año: ${year}`,
                id: `${usedPrefix}mangacapitulos ${manga.id}`
            });
        }

        const buttons = [
            {
                name: 'single_select',
                params: {
                    title: '📚 Ver Capítulos',
                    sections: [
                        {
                            title: `Resultados en MangaDex (${rows.length})`,
                            rows: rows.slice(0, 20)
                        }
                    ]
                }
            }
        ];

        let content = {
            title: `📚 Resultados: ${text}`,
            text: `Selecciona un manga de la lista para explorar y descargar sus capítulos en PDF.`,
            footer: `© ${global.botname || 'IKAIBOT-MD By Liu'} x MangaDex`,
            buttons: buttons
        };

        // Descargar la portada directamente en memoria
        let imageBuffer = null;
        if (firstCoverUrl) {
            try {
                const imgRes = await axios.get(firstCoverUrl, {
                    responseType: 'arraybuffer',
                    headers: { 'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)' },
                    timeout: 10000
                });
                imageBuffer = Buffer.from(imgRes.data);
            } catch (e) {
                // Si la versión .512.jpg falla, intentar la original
                try {
                    const originalCoverUrl = firstCoverUrl.replace('.512.jpg', '');
                    const imgResOrig = await axios.get(originalCoverUrl, {
                        responseType: 'arraybuffer',
                        headers: { 'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)' },
                        timeout: 10000
                    });
                    imageBuffer = Buffer.from(imgResOrig.data);
                } catch (err) {
                    console.warn('No se pudo descargar la portada:', err?.message || err);
                }
            }
        }

        if (imageBuffer) {
            content.image = imageBuffer;
        }

        try {
            await conn.sendButtons(m.chat, content, m);
        } catch (error) {
            console.warn('Fallo al enviar botones, usando texto de respaldo:', error?.message || error);
            let replyText = `📚 *RESULTADOS EN MANGADEX*\n\n`;
            rows.slice(0, 10).forEach((res, idx) => {
                replyText += `*${idx + 1}.* ${res.title}\n`;
                replyText += `🏷️ *Info:* ${res.description}\n`;
                replyText += `👉 \`${res.id}\`\n\n`;
            });
            replyText += `> _Copia y envía cualquiera de los comandos anteriores para ver sus capítulos._`;

            if (imageBuffer) {
                await conn.sendMessage(m.chat, { image: imageBuffer, caption: replyText }, { quoted: m });
            } else {
                await m.reply(replyText);
            }
        }

    } catch (error) {
        console.error('Error al consultar MangaDex:', error?.response?.data || error?.message || error);
        m.reply(`*❌ Ocurrió un error al buscar:*\n\`${error?.message || 'Error de conexión con MangaDex'}\``);
    }
};

handler.command = ['manga', 'mangasearch'];
handler.tags = ['search', 'descargas'];
handler.help = ['manga <texto>'];

handler.group = true

export default handler;
