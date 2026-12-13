import axios from 'axios';
import fs from 'fs';
import path from 'path';

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) {
        return m.reply(`*⚠️ Formato incorrecto.*\n\n*Uso:*\n${usedPrefix + command} <ID_Capitulo>\n\n*Ejemplo:*\n${usedPrefix + command} eeb5ee05-3c1b-4c34-8915-6755cdc1eb46`);
    }

    const chapterId = text.trim();

    // Validar UUID
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(chapterId)) {
        return m.reply('*⚠️ El formato del ID no es válido para MangaDex.*\n\nPor favor, realiza una nueva búsqueda con el comando *.manga* para generar los botones de capítulos válidos.');
    }

    const tmpDir = './tmp';
    if (!fs.existsSync(tmpDir)) {
        fs.mkdirSync(tmpDir, { recursive: true });
    }

    const pdfPath = path.join(tmpDir, `mangadex_${chapterId}.pdf`);

    try {
        await m.reply('⏳ *Iniciando descarga desde MangaDex...*\n_Obteniendo imágenes y compilando en PDF de alta calidad._');

        // 1. Obtener detalles del capítulo (número, título)
        let chapterNum = '';
        let chapterTitle = '';
        try {
            const chRes = await axios.get(`https://api.mangadex.org/chapter/${chapterId}`, {
                headers: { 'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)' },
                timeout: 10000
            });
            const attrs = chRes.data?.data?.attributes;
            if (attrs) {
                chapterNum = attrs.chapter || '';
                chapterTitle = attrs.title || '';
            }
        } catch (e) {
            // No crítico si falla
        }

        // 2. Obtener servidor y lista de imágenes del capítulo
        const serverUrl = `https://api.mangadex.org/at-home/server/${chapterId}`;
        const { data } = await axios.get(serverUrl, {
            headers: { 'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)' },
            timeout: 15000
        });

        if (data.result !== 'ok' || !data.chapter || !data.chapter.data) {
            return m.reply('*❌ No se encontraron las imágenes para este capítulo. Puede que esté protegido o no disponible temporalmente en MangaDex.*');
        }

        const baseUrl = data.baseUrl;
        const hash = data.chapter.hash;
        
        // Si hay más de 60 páginas, usar dataSaver para no saturar memoria/red en WhatsApp
        const useDataSaver = data.chapter.data.length > 60 && Array.isArray(data.chapter.dataSaver) && data.chapter.dataSaver.length > 0;
        const images = useDataSaver ? data.chapter.dataSaver : data.chapter.data;
        const pathPrefix = useDataSaver ? 'data-saver' : 'data';

        if (!images || images.length === 0) {
            return m.reply('*❌ El capítulo no contiene páginas para descargar.*');
        }

        // 3. Preparar PDFKit y Sharp
        let PDFDocument;
        try {
            PDFDocument = (await import('pdfkit')).default;
        } catch (e) {
            return m.reply('*❌ Error: pdfkit no está disponible.*');
        }

        let sharp;
        try {
            sharp = (await import('sharp')).default;
        } catch (e) {
            sharp = null;
        }

        const doc = new PDFDocument({ autoFirstPage: false });
        const writeStream = fs.createWriteStream(pdfPath);
        doc.pipe(writeStream);

        // 4. Descargar páginas en lotes controlados (concurrencia de 3)
        const downloadedPages = new Array(images.length);
        const concurrency = 3;

        for (let i = 0; i < images.length; i += concurrency) {
            const batch = images.slice(i, i + concurrency);
            await Promise.all(
                batch.map(async (fileName, batchIdx) => {
                    const pageIndex = i + batchIdx;
                    const imgUrl = `${baseUrl}/${pathPrefix}/${hash}/${fileName}`;

                    for (let attempt = 1; attempt <= 2; attempt++) {
                        try {
                            const res = await axios.get(imgUrl, {
                                responseType: 'arraybuffer',
                                headers: { 'User-Agent': 'IKAIBOT-MD/2.0 (https://github.com/liud15/ikai-bot)' },
                                timeout: 20000
                            });
                            downloadedPages[pageIndex] = Buffer.from(res.data);
                            break;
                        } catch (err) {
                            if (attempt === 2) {
                                console.warn(`[MangaDex] Falló página ${pageIndex + 1}:`, err?.message || err);
                            } else {
                                await new Promise(r => setTimeout(r, 500));
                            }
                        }
                    }
                })
            );
        }

        // 5. Agregar imágenes al documento PDF en orden secuencial
        let pagesAdded = 0;
        for (let i = 0; i < downloadedPages.length; i++) {
            const rawBuffer = downloadedPages[i];
            if (!rawBuffer) continue;

            let finalBuffer = rawBuffer;
            let width = 595.28;
            let height = 841.89;

            if (sharp) {
                try {
                    const sImg = sharp(rawBuffer);
                    const meta = await sImg.metadata();
                    if (meta.width && meta.height) {
                        width = meta.width;
                        height = meta.height;
                    }
                    // Optimizar como JPEG calidad 80
                    finalBuffer = await sImg.jpeg({ quality: 80 }).toBuffer();
                } catch (sharpErr) {
                    // Usar buffer original si sharp falla
                }
            }

            doc.addPage({ margin: 0, size: [width, height] });
            doc.image(finalBuffer, 0, 0, { width, height });
            pagesAdded++;
        }

        if (pagesAdded === 0) {
            doc.end();
            if (fs.existsSync(pdfPath)) fs.unlinkSync(pdfPath);
            return m.reply('*❌ No se pudo descargar ninguna imagen del capítulo.*');
        }

        doc.end();

        // 6. Esperar a que el archivo PDF se guarde completamente
        await new Promise((resolve, reject) => {
            writeStream.on('finish', resolve);
            writeStream.on('error', reject);
            doc.on('error', reject);
        });

        // 7. Enviar PDF por WhatsApp
        const pdfBuffer = fs.readFileSync(pdfPath);
        const displayCap = chapterNum ? `Cap_${chapterNum}` : chapterId.slice(0, 8);
        const fileName = `MangaDex_${displayCap}.pdf`;
        const capLabel = chapterNum ? `Capítulo ${chapterNum}` : 'Capítulo';
        const titleLabel = chapterTitle ? ` - ${chapterTitle}` : '';

        await conn.sendMessage(m.chat, {
            document: pdfBuffer,
            mimetype: 'application/pdf',
            fileName: fileName,
            caption: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
                     ` 📚 \`\`\`MANGADEX PDF\`\`\` 📚\n\n` +
                     `> ⊹ *${capLabel}${titleLabel}*\n` +
                     `> ⊹ *Páginas:* ${pagesAdded} / ${images.length}\n` +
                     `> ⊹ *Tamaño:* ${(pdfBuffer.length / (1024 * 1024)).toFixed(2)} MB\n\n` +
                     `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        }, { quoted: m });

        // Limpiar archivo temporal
        if (fs.existsSync(pdfPath)) {
            fs.unlinkSync(pdfPath);
        }

    } catch (error) {
        console.error('Error al descargar capítulo de MangaDex:', error);
        if (fs.existsSync(pdfPath)) {
            try { fs.unlinkSync(pdfPath); } catch {}
        }
        m.reply(`*❌ Ocurrió un error al descargar el capítulo:*\n\`${error?.message || 'Error inesperado'}\``);
    }
};

handler.command = ['mangadescargar', 'mangadl'];
handler.tags = ['descargas', 'search'];
handler.help = ['mangadescargar <ID>'];

handler.group = true

export default handler;
