// By Jtxs 🐢
// https://whatsapp.com/channel/0029Vafoq2TFsn0kTerYC

import axios from 'axios';

let handler = async (m, { conn, text, usedPrefix, command }) => {
    if (!text) { return conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`USO INCORRECTO\`\`\`\n\n> ⊹ Por favor, ingresa lo que quieres buscar en Twitter.\n\n> ⊹ *Ejemplo:*\n> ▸ \`${usedPrefix + command} Anime art\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m); }
    await m.react('⏳')
    conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`BUSCANDO EN TWITTER\`\`\`\n\n> ⊹ Obteniendo posts...\n\n> ˖⁺ _Espere un momento por favor._ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)

    try {
        let api = await axios.get(`https://apis-starlights-team.koyeb.app/starlight/Twitter-Posts`, {
            params: { text: encodeURIComponent(text) },
            headers: { 'Content-Type': 'application/json' }
        });

        let json = api.data.result;
        let resultsToDisplay = json.slice(0, 7);

        for (let i = 0; i < resultsToDisplay.length; i++) {
            const res = resultsToDisplay[i]
            let caption = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`TWITTER POSTS\`\`\`\n\n`
            caption += `> ⊹ *User:* ${res.user}\n`
            caption += `> ⊹ *Publicación:* ${res.post}\n`
            caption += `> ⊹ *Perfil:* ${res.profile}\n`
            caption += `> ⊹ *Link:* ${res.user_link}\n\n`
            caption += `> ˖⁺ _Tweet ${i + 1}/${resultsToDisplay.length}_ ⁺˖\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

            await conn.sendMessage(m.chat, {
                image: { url: res.profile },
                caption: caption
            }, { quoted: i === 0 ? m : undefined })
            if (i < resultsToDisplay.length - 1) await new Promise(r => setTimeout(r, 1500))
        }

        await m.react('✅')
    } catch (error) {
        console.error(error)
        await m.react('❌')
        await conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`ERROR DE BÚSQUEDA\`\`\`\n\n> ⊹ Ocurrió un error al buscar los tweets.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m)
    }
}

handler.help = ['tweetposts']
handler.tags = ['buscador']
handler.command = ['tweetposts']

handler.group = true

export default handler;

handler.coin = 2;
