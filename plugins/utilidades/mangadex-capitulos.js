import axios from 'axios';

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) {
        return m.reply(`*⚠️ Por favor, ingresa el ID del manga.*\n\n*Ejemplo:*\n${usedPrefix + command} 805c3a24-64c3-410f-9216-c828ab6b60f2`);
    }

    const mangaId = text.trim();

    try {
        await m.reply('🔍 *Obteniendo la lista de capítulos (MangaDex)...*');

        let langUsed = 'es';
        let res = await axios.get(`https://api.mangadex.org/manga/${mangaId}/feed`, {
            params: {
                'translatedLanguage[]': ['es', 'es-la'],
                'order[chapter]': 'desc',
                limit: 50,
                'includes[]': 'scanlation_group'
            },
            headers: {
                'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)'
            },
            timeout: 15000
        });

        let data = res.data;

        // Si no hay capítulos en español, intentar fallback en inglés
        if (!data || !data.data || data.data.length === 0) {
            const fallbackRes = await axios.get(`https://api.mangadex.org/manga/${mangaId}/feed`, {
                params: {
                    'translatedLanguage[]': ['en'],
                    'order[chapter]': 'desc',
                    limit: 50,
                    'includes[]': 'scanlation_group'
                },
                headers: {
                    'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)'
                },
                timeout: 15000
            }).catch(() => null);

            if (fallbackRes?.data?.data?.length > 0) {
                data = fallbackRes.data;
                langUsed = 'en';
            }
        }

        if (!data || !data.data || data.data.length === 0) {
            return m.reply('*❌ No se encontraron capítulos disponibles para este manga en MangaDex.*');
        }

        const rows = [];
        const seenChapters = new Set();

        for (let i = 0; i < data.data.length; i++) {
            const cap = data.data[i];
            const chapterNum = cap.attributes.chapter || 'Oneshot';
            const chapterTitle = cap.attributes.title ? ` - ${cap.attributes.title}` : '';
            const pages = cap.attributes.pages || '?';

            // Buscar scanlator
            const scanlatorRel = cap.relationships?.find(r => r.type === 'scanlation_group');
            const scanlatorName = scanlatorRel?.attributes?.name || 'Scan Desconocido';

            // Evitar duplicados del mismo número si tienen id diferente
            const key = `${chapterNum}_${scanlatorName}`;
            if (seenChapters.has(key)) continue;
            seenChapters.add(key);

            rows.push({
                title: `Cap. ${chapterNum}${chapterTitle}`.substring(0, 70),
                description: `Págs: ${pages} | ${scanlatorName}`.substring(0, 70),
                id: `${usedPrefix}mangadescargar ${cap.id}`
            });
        }

        const langNotice = langUsed === 'es' ? 'Español' : 'Inglés (no disponible en español)';

        const buttons = [
            {
                name: 'single_select',
                params: {
                    title: '📥 Seleccionar Capítulo',
                    sections: [
                        {
                            title: `Capítulos (${langNotice})`,
                            rows: rows.slice(0, 20) // Límite seguro para botones de WhatsApp
                        }
                    ]
                }
            }
        ];

        let content = {
            title: `📖 Capítulos Disponibles (${langNotice})`,
            text: `Selecciona un capítulo de la lista para descargarlo automáticamente en PDF completo.`,
            footer: `⚜ ${global.botname || 'IKAIBOT-MD By Liu'} x MangaDex`,
            buttons: buttons
        };

        try {
            await conn.sendButtons(m.chat, content, m);
        } catch (error) {
            console.warn('Fallo al enviar botones interactivos, usando texto de respaldo:', error?.message || error);
            let replyText = `📖 *CAPÍTULOS DISPONIBLES (${langNotice.toUpperCase()})*\n\n`;
            rows.slice(0, 15).forEach((cap) => {
                replyText += `*${cap.title}*\n`;
                replyText += `🏷️ ${cap.description}\n`;
                replyText += `👉 \`${cap.id}\`\n\n`;
            });
            replyText += `> _Copia y envía cualquiera de los comandos anteriores para descargar._`;
            await m.reply(replyText);
        }

    } catch (error) {
        console.error('Error al obtener capítulos de MangaDex:', error?.response?.data || error?.message || error);
        m.reply(`*❌ Ocurrió un error al obtener los capítulos:*\n\`${error?.message || 'Error de conexión con MangaDex'}\``);
    }
};

handler.command = ['mangacapitulos', 'mangacaps'];
handler.tags = ['search', 'descargas'];
handler.help = ['mangacapitulos <ID>'];

handler.group = true

export default handler;
