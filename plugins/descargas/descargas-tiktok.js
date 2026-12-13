import { tiktokDl } from '../../lib/tiktok.js';
import axios from 'axios';

const getRaylaisKey = () => (global.raylaisKey || process.env.RAYLAIS_API_KEY || "").trim();
const USER_AGENT = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36";

async function resolveVideoUrl(url) {
    try {
        const res = await axios.get(`https://www.tikwm.com/api/?url=${encodeURIComponent(url)}&hd=1`, {
            timeout: 12000,
            headers: { 'User-Agent': USER_AGENT }
        });
        const data = res.data?.data;
        let dl = data?.hdplay || data?.play || data?.wmplay;
        if (dl) {
            if (dl.startsWith('/')) dl = 'https://www.tikwm.com' + dl;
            return dl;
        }
    } catch (_) {}
    return null;
}

var handler = async (m, { conn, args, usedPrefix, command }) => {
    if (!args[0]) {
        return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*

 ✦ \`\`\`USO INCORRECTO\`\`\`

> ⊹ Ingresa un enlace de TikTok o término de búsqueda.
> 
> *Ejemplos:*
> ▸ \`${usedPrefix + command} https://vm.tiktok.com/ZMejXXXX/\`
> ▸ \`${usedPrefix + command} kurumi tokisaki edit\`

*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    }

    const isUrl = /https?:\/\/(?:www\.|v[mt]\.|t\.)?tiktok\.com/i.test(args[0]) || /^https?:\/\//i.test(args[0]);

    if (!isUrl) {
        const texto = args.join(' ').trim();
        await m.react("⏳");
        await conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`BUSCANDO EN TIKTOK\`\`\`\n\n> ⊹ Descargando videos para: *${texto}*...\n> ˖⁺ _Espere un momento por favor._ ⁺˖\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);

        let videos = [];

        // 1. Raylais Search API + Resolver de Media (solo si hay API key configurada)
        const raylaisKey = getRaylaisKey();
        if (raylaisKey) try {
            const res = await axios.get("https://app.raylais.cc.cd/api/tiktok/search", {
                params: {
                    query: texto.slice(0, 100),
                    limit: 8
                },
                headers: {
                    "x-api-key": raylaisKey,
                    "User-Agent": USER_AGENT
                },
                timeout: 15000
            });

            const data = res.data;
            if (data && data.success && Array.isArray(data.results) && data.results.length > 0) {
                const topResults = data.results.slice(0, 5);
                const resolved = await Promise.allSettled(
                    topResults.map(async (v) => {
                        const vUrl = v.url || `https://www.tiktok.com/@${v.author?.username || 'user'}/video/${v.id}`;
                        const dlUrl = await resolveVideoUrl(vUrl);
                        if (!dlUrl) return null;
                        return {
                            title: (v.description || 'Video de TikTok').replace(/\n+/g, ' ').trim(),
                            url: vUrl,
                            author: v.author?.nickname || v.author?.username || 'user',
                            dl: dlUrl
                        };
                    })
                );

                videos = resolved
                    .filter(r => r.status === 'fulfilled' && r.value && r.value.dl)
                    .map(r => r.value);
            }
        } catch (e) {
            console.error("[TikTokSearch] Error en Raylais:", e.message);
        }

        // 2. Fallback TikWM Feed Search
        if (videos.length < 5) {
            try {
                const res = await axios.get('https://tikwm.com/api/feed/search', {
                    params: { keywords: texto, count: 12, cursor: 0, HD: 1 },
                    timeout: 15000,
                    headers: {
                        'User-Agent': USER_AGENT,
                        'Accept': 'application/json'
                    }
                });
                const items = res.data?.data?.videos || res.data?.data || [];
                for (const v of items) {
                    if (videos.length >= 5) break;
                    let dl = v.hdplay || v.play || v.wmplay;
                    if (!dl) continue;
                    if (dl.startsWith('/')) dl = 'https://www.tikwm.com' + dl;
                    const author = typeof v.author === 'object' && v.author ? (v.author.nickname || v.author.unique_id || 'user') : (v.author || 'user');
                    const authorName = typeof v.author === 'object' && v.author ? (v.author.unique_id || 'user') : 'user';
                    const id = v.video_id || v.id || '';
                    const vUrl = `https://www.tiktok.com/@${authorName}/video/${id}`;

                    if (videos.some(x => x.url === vUrl || x.dl === dl)) continue;
                    videos.push({
                        title: (v.title || v.desc || 'Video de TikTok').replace(/\n+/g, ' ').trim(),
                        url: vUrl,
                        author: author,
                        dl: dl
                    });
                }
            } catch (fbErr) {
                console.error('[TikTokSearch] Error en TikWM feed:', fbErr.message);
            }
        }

        if (videos.length === 0) {
            await m.react("😕");
            return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n> ⊹ No se encontraron videos descargables para: *${texto}*\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
        }

        // Enviar videos en formato álbum (máximo 5)
        const toSend = videos.slice(0, 5);
        const albumMessage = await conn.sendMessage(m.chat, {
            album: {
                expectedImageCount: 0,
                expectedVideoCount: toSend.length
            }
        }, { quoted: m });

        for (let i = 0; i < toSend.length; i++) {
            const v = toSend[i];
            const caption = [
                '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*',
                '',
                ' ✦ ```TIKTOK SEARCH```',
                '',
                `> ⊹ *Búsqueda:* ${texto}`,
                `> ⊹ *Video:* ${i + 1}/${toSend.length}`,
                `>> ▸ *Título:* ${v.title.slice(0, 80)}`,
                `>> ▸ *Autor:* @${v.author}`,
                `>> ▸ *Enlace:* ${v.url}`,
                '',
                '*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*'
            ].join('\n');

            try {
                await conn.sendMessage(m.chat, {
                    video: { url: v.dl },
                    caption: caption,
                    albumParentKey: albumMessage.key
                });
            } catch (sendErr) {
                console.error(`[TikTok] Error enviando video ${i + 1}:`, sendErr.message);
            }
        }

        await m.react("✅");
        return;
    }

    try {
        await conn.sendMessage(m.chat, { react: { text: '', key: m.key } });
        await conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*

 ✦ \`\`\`DESCARGANDO TIKTOK\`\`\`

> ⊹ Espere un momento...

*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);

        const data = await tiktokDl(args[0]);

        if (data.type === 'video') {
            await conn.sendFile(m.chat, data.videoUrl, "tiktok.mp4", `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*

 ✦ \`\`\`TIKTOK DOWNLOAD\`\`\`

> ⊹ *Título:* ${data.title}

*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
        } else if (data.type === 'image') {
            const albumMessage = await conn.sendMessage(m.chat, {
                album: { expectedImageCount: data.images.length, expectedVideoCount: 0 }
            }, { quoted: m });

            for (let i = 0; i < data.images.length; i++) {
                await conn.sendMessage(m.chat, {
                    image: { url: data.images[i] },
                    caption: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*

 ✦ \`\`\`TIKTOK IMÁGENES\`\`\`

> ⊹ *Imagen:* ${i + 1}/${data.images.length}

*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                    albumParentKey: albumMessage.key
                });
            }
            
            // Si tiene audio adjunto, enviarlo
            if (data.audioUrl && data.audioUrl.startsWith('http')) {
                await conn.sendMessage(m.chat, {
                    audio: { url: data.audioUrl },
                    mimetype: 'audio/mpeg',
                    fileName: `Audio.mp3`
                }, { quoted: m });
            }
        }

        await conn.sendMessage(m.chat, { react: { text: '', key: m.key } });
    } catch (error) {
        await conn.sendMessage(m.chat, { react: { text: '', key: m.key } });
        return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*

 ✦ \`\`\`ERROR DE TIKTOK\`\`\`

> ⊹ Ocurrió un error al procesar el enlace.
> 
> ˖⁺ _${error.message}_ ⁺˖

*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    }
};

handler.help = ['tiktok *<link>*'];
handler.tags = ['descargas'];
handler.command = ['tiktok', 'tt', 'tiktokimg', 'ttimg'];

handler.group = true

export default handler;
