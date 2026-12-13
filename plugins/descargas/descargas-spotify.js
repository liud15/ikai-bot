import fetch from 'node-fetch';

let handler = async (m, { conn, args, usedPrefix, command }) => {
    try {
        if (!args[0]) return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`USO INCORRECTO\`\`\`\n\n> ⊹ Ingresa el nombre de la canción.\n\n> ⊹ *Ejemplo:*\n> ▸ ${usedPrefix + command} Paro Nej\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);

        await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });

        const query = args.join(' ');

        // 1️⃣ Buscar la canción
        let track = null;
        const searchApis = [
            async () => {
                const evoKey = (global.evogbKey || process.env.EVOGB_KEY || '').trim();
                if (!evoKey) throw new Error('EVOGB key no configurada');
                const res = await fetch(`https://api.evogb.org/search/spotify?query=${encodeURIComponent(query)}&key=${evoKey}`);
                const json = await res.json();
                if (!json.status || !json.result || !json.result.length) throw new Error('EVOGB vacío');
                return { link: json.result[0].link || json.result[0].url };
            },
            async () => {
                const res = await fetch(`https://deliriusapi-official.vercel.app/search/spotify?q=${encodeURIComponent(query)}`);
                const json = await res.json();
                if (!json.status || !json.data || !json.data.length) throw new Error('Delirius vacío');
                return { link: json.data[0].url };
            },
            async () => {
                const res = await fetch(`https://api.ryzendesu.vip/api/search/spotify?query=${encodeURIComponent(query)}`);
                const json = await res.json();
                if (!json || !json.length) throw new Error('Ryzen vacío');
                return { link: json[0].url };
            },
            async () => {
                const res = await fetch(`https://aemt.me/spotify?text=${encodeURIComponent(query)}`);
                const json = await res.json();
                if (!json.status || !json.result || !json.result.data || !json.result.data.length) throw new Error('AEMT vacío');
                return { link: json.result.data[0].url };
            }
        ];

        for (const api of searchApis) {
            try {
                const res = await api();
                if (res && res.link) {
                    track = res;
                    break;
                }
            } catch (e) {
                console.log(`[SpotifySearch] Falló un método... (${e.message})`);
            }
        }

        if (!track) {
            await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`SIN RESULTADOS\`\`\`\n\n> ⊹ No se encontró ninguna canción con ese nombre.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        }

        // 2️⃣ Descargar usando el link obtenido
        let song = null;
        const dlApis = [
            async () => {
                const evoKey = (global.evogbKey || process.env.EVOGB_KEY || '').trim();
                if (!evoKey) throw new Error('EVOGB key no configurada');
                const res = await fetch(`https://api.evogb.org/dl/spotify?url=${encodeURIComponent(track.link)}&key=${evoKey}`);
                const json = await res.json();
                if (!json.status || !json.data || !json.data.url) throw new Error('EVOGB vacío');
                return json.data;
            },
            async () => {
                const res = await fetch(`https://deliriusapi-official.vercel.app/download/spotify?url=${encodeURIComponent(track.link)}`);
                const json = await res.json();
                if (!json.status || !json.data || !json.data.url) throw new Error('Delirius vacío');
                return {
                    name: json.data.title,
                    artist: json.data.artist,
                    album: 'Spotify',
                    duration: 'N/A',
                    year: 'N/A',
                    image: json.data.image,
                    url: json.data.url
                };
            },
            async () => {
                const res = await fetch(`https://api.ryzendesu.vip/api/downloader/spotify?url=${encodeURIComponent(track.link)}`);
                const json = await res.json();
                if (!json.success || !json.link) throw new Error('Ryzen vacío');
                return {
                    name: json.metadata?.title || 'Spotify Audio',
                    artist: json.metadata?.artists || 'Artista',
                    album: json.metadata?.album || 'Álbum',
                    duration: 'N/A',
                    year: json.metadata?.releaseDate || 'N/A',
                    image: json.metadata?.cover,
                    url: json.link
                };
            }
        ];

        for (const api of dlApis) {
            try {
                const res = await api();
                if (res && res.url) {
                    song = res;
                    break;
                }
            } catch (e) {
                console.log(`[SpotifyDL] Falló un método... (${e.message})`);
            }
        }

        if (!song) {
            await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR DE DESCARGA\`\`\`\n\n> ⊹ No se pudo descargar la canción.\n> ▸ Intenta de nuevo.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
        }

        const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ✦ \`\`\`${song.name.toUpperCase()}\`\`\`\n\n` +
            `> ⊹ *Artista:* ${song.artist}\n` +
            `> ⊹ *Álbum:* ${song.album}\n` +
            `> ⊹ *Duración:* ${song.duration}\n` +
            `> ⊹ *Año:* ${song.year}\n\n` +
            `> ⊹ *Link:*\n> ▸ ${track.link}\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

        // Portada
        await conn.sendMessage(m.chat, {
            image: { url: song.image },
            caption
        }, { quoted: m });

        // Audio
        await conn.sendMessage(m.chat, {
            audio: { url: song.url },
            mimetype: 'audio/mpeg',
            fileName: `${song.name} - ${song.artist}.mp3`
        }, { quoted: m });

        await conn.sendMessage(m.chat, { react: { text: '✅', key: m.key } });

    } catch (e) {
        await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
        m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR GENERAL\`\`\`\n\n> ⊹ Ocurrió un error:\n> ▸ ${String(e)}\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);
    }
};

handler.help = ['plays <canción>'];
handler.command = ['plays', 'playspotify', 'splay'];
handler.tags = ['downloader'];

handler.group = true

export default handler;
// handler.coin = 0 // removido por peticion
