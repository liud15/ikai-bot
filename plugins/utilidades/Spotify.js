import fetch from 'node-fetch';

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *USO INCORRECTO* ⚠️\n\n ⌲ Ingresa un link de Spotify.\n   ▸ Ejemplo: *${usedPrefix + command} https://open.spotify.com/track/...*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;

    // Validar que sea un link de Spotify
    if (!text.includes('open.spotify.com/track/')) {
        throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ *ENLACE INVÁLIDO* ❌\n\n ⌲ Debes ingresar un enlace válido de Spotify.\n   ▸ Ejemplo: https://open.spotify.com/track/...\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
    }

    try {
        await conn.sendMessage(m.chat, { react: { text: '⏳', key: m.key } });

        const evoKey = (global.evogbKey || process.env.EVOGB_KEY || '').trim();
        if (!evoKey) throw new Error('Falta configurar `global.evogbKey` en `settings.js` (o variable `EVOGB_KEY`).');
        const dlRes = await fetch(`https://api.evogb.org/dl/spotify?url=${encodeURIComponent(text.trim())}&key=${evoKey}`);
        const dlJson = await dlRes.json();

        if (!dlJson.status || !dlJson.data || !dlJson.data.url) {
            await conn.sendMessage(m.chat, { react: { text: '❌', key: m.key } });
            throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ❌ *ERROR DE DESCARGA* ❌\n\n ⌲ No se pudo descargar la canción.\n   ▸ Verifica el enlace e intenta de nuevo.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
        }

        const song = dlJson.data;

        const caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` 🎵 *${song.name.toUpperCase()}* 🎵\n\n` +
            ` ⌲ *Artista:* ${song.artist}\n` +
            ` ⌲ *Álbum:* ${song.album}\n` +
            ` ⌲ *Duración:* ${song.duration}\n` +
            ` ⌲ *Año:* ${song.year}\n` +
            ` ⌲ *Enlace:* ${text.trim()}\n` +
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
        throw String(e);
    }
};

handler.help = ['spotify <link>'];
handler.tags = ['tools', 'music'];
handler.command = /^(spotify|spotifys|spotidown|song)$/i;

handler.group = true

export default handler;
