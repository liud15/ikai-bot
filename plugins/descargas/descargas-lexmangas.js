import axios from 'axios';
import * as cheerio from 'cheerio';

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) {
        return conn.reply(
            m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ✦ \`\`\`MANGA DOWNLOADER\`\`\`\n\n` +
            `> ⊹ Ingresa el nombre de un manga o un link de LexMangas.\n` +
            `> 💡 *Búsqueda:* ${usedPrefix + command} One Piece\n` +
            `> 💡 *Enlace:* ${usedPrefix + command} https://www.lexmangas.com/...\n\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m
        );
    }

    try {
        await m.react('🕒');

        // CASO 1: Es un enlace directo de LexMangas
        if (/^https?:\/\/(www\.)?lexmangas\.com\//i.test(text.trim())) {
            const { data } = await axios.get(text.trim(), {
                headers: {
                    'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36'
                },
                timeout: 15000
            });
            const $ = cheerio.load(data);

            const rawTitle = $('h1.entry-title').text().trim() || $('h1').text().trim() || 'Manga Desconocido';
            const cleanTitle = rawTitle.replace(/\[.*?\]/g, '').replace(/–.*$/i, '').replace(/manga.*$/i, '').trim();
            const coverImgUrl = $('.entry-content img, .post-thumbnail img, article img').first().attr('src') || null;

            let links = [];
            $('a').each((_, el) => {
                const href = $(el).attr('href');
                const linkText = $(el).text().trim();
                if (href && (
                    href.toLowerCase().includes('mega.nz') ||
                    href.toLowerCase().includes('mediafire.com') ||
                    href.toLowerCase().includes('ouo.io') ||
                    href.toLowerCase().includes('ouo.press') ||
                    href.toLowerCase().includes('drive.google.com')
                )) {
                    if (!links.some(l => l.href === href)) {
                        links.push({ name: linkText || 'Servidor', href });
                    }
                }
            });

            let caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ✦ \`\`\`LEXMANGAS INFO\`\`\` ✦\n\n` +
                `> ⊹ *Título:* ${rawTitle}\n\n`;

            if (links.length > 0) {
                caption += `> ˖⁺ _Enlaces de Descarga:_ ⁺˖\n`;
                links.slice(0, 10).forEach(l => {
                    caption += `> 📥 *${l.name}:* ${l.href}\n`;
                });
                caption += `\n`;
            }

            caption += `> 💡 *Descarga en PDF directo:* \`${usedPrefix}manga ${cleanTitle || rawTitle}\`\n` +
                       `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

            let imageBuffer = null;
            if (coverImgUrl) {
                try {
                    const imgRes = await axios.get(coverImgUrl, {
                        responseType: 'arraybuffer',
                        headers: { 'User-Agent': 'Mozilla/5.0' },
                        timeout: 10000
                    });
                    imageBuffer = Buffer.from(imgRes.data);
                } catch {}
            }

            if (imageBuffer) {
                await conn.sendMessage(m.chat, { image: imageBuffer, caption }, { quoted: m });
            } else {
                await conn.reply(m.chat, caption, m);
            }

            await m.react('✔️');
            return;
        }

        // CASO 2: Es una búsqueda por texto
        // Prioridad 1: Buscar en MangaDex para permitir descarga de capítulos directos en PDF
        const query = text.trim();
        let mdResults = [];
        let firstCoverUrl = null;

        try {
            const { data } = await axios.get('https://api.mangadex.org/manga', {
                params: {
                    title: query,
                    limit: 25,
                    'includes[]': 'cover_art',
                    'contentRating[]': ['safe', 'suggestive', 'erotica']
                },
                headers: {
                    'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)'
                },
                timeout: 15000
            });

            if (data?.data?.length > 0) {
                mdResults = data.data;
            }
        } catch (e) {
            console.warn('[LexMangas] Error buscando en MangaDex:', e?.message || e);
        }

        // Si MangaDex tiene resultados, mostrar interfaz interactiva con portadas y descarga
        if (mdResults.length > 0) {
            const rows = [];

            for (let i = 0; i < mdResults.length; i++) {
                const manga = mdResults[i];
                const titles = manga.attributes.title || {};
                const title = titles.es || titles['es-la'] || titles.en || titles['ja-ro'] || Object.values(titles)[0] || 'Desconocido';

                const coverRel = manga.relationships?.find(r => r.type === 'cover_art');
                const coverFile = coverRel?.attributes?.fileName;
                if (coverFile && !firstCoverUrl) {
                    firstCoverUrl = `https://uploads.mangadex.org/covers/${manga.id}/${coverFile}.512.jpg`;
                }

                const status = manga.attributes.status || 'desconocido';
                const year = manga.attributes.year || 'N/A';

                rows.push({
                    title: title.substring(0, 70),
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
                                title: `Resultados (${rows.length})`,
                                rows: rows.slice(0, 20)
                            }
                        ]
                    }
                }
            ];

            let content = {
                title: `📚 Mangas: ${query}`,
                text: `Selecciona un manga de la lista para ver sus capítulos y descargarlos en PDF.`,
                footer: `© ${global.botname || 'IKAIBOT-MD By Liu'} Manga System`,
                buttons: buttons
            };

            let imageBuffer = null;
            if (firstCoverUrl) {
                try {
                    const imgRes = await axios.get(firstCoverUrl, {
                        responseType: 'arraybuffer',
                        headers: { 'User-Agent': 'IKAIBOT-MD' },
                        timeout: 10000
                    });
                    imageBuffer = Buffer.from(imgRes.data);
                } catch {
                    try {
                        const originalUrl = firstCoverUrl.replace('.512.jpg', '');
                        const origRes = await axios.get(originalUrl, {
                            responseType: 'arraybuffer',
                            headers: { 'User-Agent': 'IKAIBOT-MD' },
                            timeout: 10000
                        });
                        imageBuffer = Buffer.from(origRes.data);
                    } catch {}
                }
            }

            if (imageBuffer) {
                content.image = imageBuffer;
            }

            try {
                await conn.sendButtons(m.chat, content, m);
            } catch (btnErr) {
                let replyText = `📚 *RESULTADOS DE MANGAS*\n\n`;
                rows.slice(0, 10).forEach((res, idx) => {
                    replyText += `*${idx + 1}.* ${res.title}\n`;
                    replyText += `🏷️ *Info:* ${res.description}\n`;
                    replyText += `👉 \`${res.id}\`\n\n`;
                });
                replyText += `> _Copia y envía cualquiera de los comandos anteriores para ver y descargar sus capítulos._`;

                if (imageBuffer) {
                    await conn.sendMessage(m.chat, { image: imageBuffer, caption: replyText }, { quoted: m });
                } else {
                    await conn.reply(m.chat, replyText, m);
                }
            }

            await m.react('✔️');
            return;
        }

        // Prioridad 2: Si no hubo resultados en MangaDex, buscar en LexMangas web
        const lexRes = await axios.get(`https://www.lexmangas.com/?s=${encodeURIComponent(query)}`, {
            headers: {
                'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'
            },
            timeout: 15000
        });
        const $ = cheerio.load(lexRes.data);
        let lexResults = [];

        $('a').each((_, el) => {
            const href = $(el).attr('href');
            const title = $(el).text().trim();
            if (href && href.includes('descargar-') && title && !href.includes('#')) {
                if (!lexResults.find(r => r.href === href)) {
                    lexResults.push({ title, href });
                }
            }
        });

        if (lexResults.length === 0) {
            await m.react('❌');
            return conn.reply(
                m.chat,
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                ` ✦ \`\`\`SIN RESULTADOS\`\`\` ✦\n\n` +
                `> ⊹ No se encontraron mangas para: *${query}*\n` +
                `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                m
            );
        }

        let caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n` +
            ` ✦ \`\`\`RESULTADOS DE LEXMANGAS\`\`\` ✦\n\n` +
            `> ⊹ *Búsqueda:* ${query}\n\n`;

        const maxResults = Math.min(lexResults.length, 10);
        for (let i = 0; i < maxResults; i++) {
            caption += `> ˖⁺ *${i + 1}.* ${lexResults[i].title}\n` +
                       `> ▸ *Ver Enlaces:* ${usedPrefix + command} ${lexResults[i].href}\n\n`;
        }
        caption += `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

        await conn.reply(m.chat, caption, m);
        await m.react('✔️');

    } catch (e) {
        console.error('[LexMangas] Error general:', e);
        await m.react('✖️');
        return conn.reply(
            m.chat,
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ✦ \`\`\`ERROR\`\`\` ✦\n\n` +
            `> ⊹ No se pudo procesar la solicitud de mangas.\n` +
            `> ▸ \`${e.message || 'Error desconocido'}\`\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
            m
        );
    }
};

handler.command = ['lexmangas', 'lmanga', 'mangas'];
handler.help = ['lexmangas <busqueda|url>', 'manga <nombre>'];
handler.tags = ['descargas', 'search'];

handler.group = true

export default handler;
