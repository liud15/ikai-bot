// 
//  descargas-jkanime-auto.js
//  Monitoreo automtico de JKAnime: cada 30 minutos revisa si hay nuevos
//  captulos y los enva al grupo configurado (Mediafire  Mega  link).
//
//  Comandos:
//    !autojk add <url>           Suscribir este chat a un anime
//    !autojk remove <url|nro>    Eliminar un anime de la lista
//    !autojk list                Ver los animes seguidos en este chat
//    !autojk checknow            Forzar comprobacin inmediata (owner/admin)
//    !autojk setmode <modo>      "download" enva el archivo, "link" enva link Mediafire
// 

import fs from 'fs';
import { detail, findEpisode, getMediafireLinks, scrapeMediafire, getLatestEpisodeNumber } from '../../lib/jkanime.js';
import { File as MegaFile } from 'megajs';
import Jimp from 'jimp';

//  Constantes 
const DB_FILE        = './jkanime_auto_db.json';
const CHECK_INTERVAL = 30 * 60 * 1000; // 30 minutos
const MAX_CHATS      = 10;             // Mximo de grupos distintos
const MAX_SIZE_MB    = 1000;           // Lmite de descarga (MB)
const UA = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36';

//  Base de datos JSON 
function readDB() {
    if (!fs.existsSync(DB_FILE)) return {};
    try { return JSON.parse(fs.readFileSync(DB_FILE, 'utf-8')); } catch { return {}; }
}

function saveDB(data) {
    fs.writeFileSync(DB_FILE, JSON.stringify(data, null, 2));
}

//  Helper: delay 
const delay = ms => new Promise(r => setTimeout(r, ms));

//  Helper: fijar mensaje en el chat 
// Requiere que el bot sea admin del grupo para funcionar.
// type 1 = fijar, type 2 = desfijar
// time = duracin en segundos (86400 = 1 da, 604800 = 7 das, 2592000 = 30 das)
async function pinMessage(conn, chatId, msgKey, timeSecs = 604800) {
    try {
        await conn.sendMessage(chatId, {
            pin: {
                type:        1,        // 1 = fijar
                time:        timeSecs, // duracin mx. soportada por WA: 7 das
                key:         msgKey
            }
        });
    } catch (e) {
        // Silencioso: el bot puede no ser admin o la API puede rechazarlo
        console.warn(`[JKAnime Auto] No se pudo fijar el mensaje: ${e.message}`);
    }
}

//  Descargar y enviar UN episodio 
async function sendEpisode(conn, chatId, anime, ep, isRetry) {
    const episodeData = await findEpisode(anime.animeId, ep, anime.slug, anime.csrfToken, anime.cookies || '');
    if (!episodeData) return false;

    const servers = await getMediafireLinks(episodeData.link);
    if (!servers || (servers.mediafireLinks.length === 0 && servers.megaLinks.length === 0)) {
        return false;
    }

    const { mediafireLinks, megaLinks } = servers;
    let caption = `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n` +
                  ` 🎬 \`\`\`NUEVO EPISODIO\`\`\` 🎬\n\n` +
                  ` ❖ *Anime:* ${anime.title}\n` +
                  ` ❖ *Episodio:* ${ep}\n\n`;

    let sentMsg;

    if (anime.mode === 'download') {
        let downloaded = false;
        if (mediafireLinks.length > 0) {
            try {
                const mf = await scrapeMediafire(mediafireLinks[0].url);
                if (mf.sizeMB <= MAX_SIZE_MB) {
                    caption += `> 📥 *Descargado desde Mediafire* (${mf.sizeMB.toFixed(2)} MB)\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`;
                    sentMsg = await conn.sendMessage(chatId, {
                        document: { url: mf.dl },
                        mimetype: 'video/mp4',
                        fileName: `${anime.title} - Ep ${ep}.mp4`,
                        caption: caption
                    });
                    downloaded = true;
                }
            } catch (e) {
                console.log('[JKAnime Auto] MF Error:', e.message);
            }
        }
        
        if (!downloaded && megaLinks.length > 0) {
            try {
                const file = MegaFile.fromURL(megaLinks[0].url);
                await file.loadAttributes();
                const sizeMB = file.size / (1024 * 1024);
                if (sizeMB <= MAX_SIZE_MB) {
                    const data = await file.downloadBuffer();
                    caption += `> 📥 *Descargado desde Mega* (${sizeMB.toFixed(2)} MB)\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`;
                    sentMsg = await conn.sendMessage(chatId, {
                        document: data,
                        mimetype: 'video/mp4',
                        fileName: `${anime.title} - Ep ${ep}.mp4`,
                        caption: caption
                    });
                    downloaded = true;
                }
            } catch (e) {
                console.log('[JKAnime Auto] Mega Error:', e.message);
            }
        }

        if (!downloaded) {
            caption = `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n` +
                      ` 🎬 \`\`\`NUEVO EPISODIO\`\`\` 🎬\n\n` +
                      ` ❖ *Anime:* ${anime.title}\n` +
                      ` ❖ *Episodio:* ${ep}\n\n` +
                      ` ⚠️ _No se pudo descargar el video (muy pesado o error)._\n\n` +
                      ` 🔗 *Enlaces de Descarga:*\n`;
            if (mediafireLinks.length > 0) caption += `   ⋆ *Mediafire:* ${mediafireLinks[0].url}\n`;
            if (megaLinks.length > 0) caption += `   ⋆ *Mega:* ${megaLinks[0].url}\n`;
            caption += `\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`;
            
            sentMsg = await conn.sendMessage(chatId, { text: caption, contextInfo: { externalAdReply: { title: `${anime.title} - Ep ${ep}`, body: 'JKAnime Auto', thumbnailUrl: anime.cover, sourceUrl: episodeData.link } } });
        }
    } else {
        caption += ` 🔗 *Enlaces de Descarga:*\n`;
        if (mediafireLinks.length > 0) caption += `   ⋆ *Mediafire:* ${mediafireLinks[0].url}\n`;
        if (megaLinks.length > 0) caption += `   ⋆ *Mega:* ${megaLinks[0].url}\n`;
        caption += `\n> 💡 *Modo:* Link\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`;
        
        sentMsg = await conn.sendMessage(chatId, { 
            text: caption,
            contextInfo: {
                externalAdReply: {
                    title: `${anime.title} - Ep ${ep}`,
                    body: 'Nuevo Episodio Disponible',
                    thumbnailUrl: anime.cover || '',
                    sourceUrl: episodeData.link
                }
            }
        });
    }

    if (sentMsg && anime.pinEnabled) {
        await pinMessage(conn, chatId, sentMsg.key);
    }

    return true;
}
// 
//  HANDLER PRINCIPAL (comandos)
// 
let handler = async (m, { conn, command, usedPrefix, args, isOwner, isROwner, isAdmin }) => {
    let db = readDB();
    if (!db[m.chat]) db[m.chat] = { animes: [], mode: 'download' };
    let chatData = db[m.chat];

    const action = args[0]?.toLowerCase();
    const validActions = ['add', 'remove', 'list', 'checknow', 'setmode', 'setpin'];

    if (!action || !validActions.includes(action)) {
        const pinStatus = chatData.pinEnabled !== false ? 'activado' : 'desactivado';
        return m.reply(
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
            ` ✦ \`\`\`MONITOREO JKANIME\`\`\`\n\n` +
            `> ⊹ *${usedPrefix + command} add* <url_jkanime>\n` +
            `> ⊹ *${usedPrefix + command} remove* <url_o_nº>\n` +
            `> ⊹ *${usedPrefix + command} list*\n` +
            `> ⊹ *${usedPrefix + command} setmode* <link|download>\n` +
            `> ⊹ *${usedPrefix + command} setpin* <on|off>\n` +
            `> ⊹ *${usedPrefix + command} checknow* _(admin/owner)_\n\n` +
            `> ⊹ *Ejemplo:*\n` +
            `> ▸ \`${usedPrefix + command} add https://jkanime.net/one-piece/\`\n\n` +
            `> ˖⁺ _Modo actual: ${chatData.mode || 'download'}_ ⁺˖\n` +
            `> ˖⁺ _Autofijar: ${pinStatus}_ ⁺˖\n` +
            `> ˖⁺ _Revisión: cada 30 min._ ⁺˖\n` +
            `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        );
    }

    //  CHECKNOW 
    if (action === 'checknow') {
        if (!m.fromMe && !isOwner && !isROwner && !isAdmin) {
            return m.reply(' Solo administradores o el owner pueden usar este comando.');
        }
        global.forceJkAnimeCheck = true;
        global.lastJkAnimeCheck  = 0;
        return m.reply(' Comprobación forzada activada. Se ejecutar en el próximo ciclo del bot.');
    }

    //  LIST 
    if (action === 'list') {
        const list = chatData.animes;
        if (!list || list.length === 0) return m.reply(`*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n  \`\`\`LISTA VACÍA\`\`\` \n\n ⚠️ Este chat no está siguiendo ningún anime de JKAnime.\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`);
        let txt = `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n 📋 \`\`\`ANIMES SEGUIDOS\`\`\` 📋\n\n`;
        list.forEach((a, i) => {
            txt += ` ❖ *${i + 1}.* ${a.title}\n` +
                   `   ⋆ *ÚÚltimo ep:* ${a.lastEp}\n` +
                   `   ⋆ *Modo:* ${a.mode || chatData.mode || 'download'}\n` +
                   `   ⋆ *URL:* ${a.url}\n\n`;
        });
        txt += `> 🔧 *Modo global del chat:* ${chatData.mode || 'download'}\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`;
        return m.reply(txt.trim());
    }

    //  SETMODE 
    if (action === 'setmode') {
        if (!m.fromMe && !isOwner && !isROwner && !isAdmin) {
            return m.reply(' Solo administradores o el owner pueden cambiar el modo.');
        }
        const newMode = args[1]?.toLowerCase();
        if (!['link', 'download'].includes(newMode)) {
            return m.reply(' ⚠️ *Modo inválido.*\n\nUsa: `link` o `download`\n\n ❖ *link* ➔ Solo envía el enlace de descarga (rápido, no descarga el video al servidor del bot).\n ❖ *download* ➔ Descarga el video en el bot y lo envía al chat como archivo.');
        }
        chatData.mode = newMode;
        saveDB(db);
        return m.reply(
            `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n` +
            ` 🔧 \`\`\`MODO CAMBIADO\`\`\` 🔧\n\n` +
            ` ❖ Nuevo modo: *${newMode}*\n\n` +
            (newMode === 'download'
                ? `> ⚠️ El modo *download* puede ser lento y consumir más recursos del servidor.`
                : `> 💡 El modo *link* envía enlaces directos de Mediafire/Mega.`) +
            `\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`
        );
    }

    //  SETPIN 
    if (action === 'setpin') {
        if (!m.fromMe && !isOwner && !isROwner && !isAdmin) {
            return m.reply(' Solo administradores o el owner pueden cambiar esta opción.');
        }
        const onOff = args[1]?.toLowerCase();
        if (!['on', 'off'].includes(onOff)) {
            return m.reply(' ⚠️ *Uso incorrecto.*\n\nUsa: `setpin on` o `setpin off`\n\n ❖ *on* ➔ El bot fijará cada mensaje nuevo.\n ❖ *off* ➔ No se fijarán los mensajes.');
        }
        chatData.pinEnabled = (onOff === 'on');
        chatData.animes = (chatData.animes || []).map(a => ({ ...a, pinEnabled: chatData.pinEnabled }));
        saveDB(db);
        return m.reply(
            `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n` +
            ` 📌 \`\`\`AUTOFIJAR\`\`\` 📌\n\n` +
            ` ❖ Fijado de mensajes: *${onOff === 'on' ? 'ACTIVADO' : 'DESACTIVADO'}*\n\n` +
            (onOff === 'on'
                ? `> 💡 El bot debe ser *admin* para fijar los mensajes de nuevos episodios.`
                : `> 💡 Ya no se fijarán los mensajes.`) +
            `\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`
        );
    }

    //  ADD 
    if (action === 'add') {
        if (!m.fromMe && !isOwner && !isROwner && !isAdmin) {
            return m.reply(' Solo administradores o el owner pueden añadir animes al monitoreo.');
        }

        let url = args[1];
        if (!url || !url.includes('jkanime.net/')) {
            return m.reply(` Proporciona una URL válida de JKAnime.\n*Ejemplo:* ${usedPrefix + command} add https://jkanime.net/one-piece/`);
        }

        // Normalizar URL al formato de la página de anime (no de episodio)
        const epUrlMatch = url.match(/^(https?:\/\/jkanime\.net\/[^/]+\/)\d+\/?$/);
        if (epUrlMatch) url = epUrlMatch[1];
        if (!url.endsWith('/')) url += '/';

        // Verificar cuota global
        const activeChats = Object.keys(db).filter(id => db[id].animes && db[id].animes.length > 0);
        if (!activeChats.includes(m.chat) && activeChats.length >= MAX_CHATS) {
            return m.reply(` Se alcanzó el límite de ${MAX_CHATS} chats usando el monitoreo de JKAnime.`);
        }

        if (chatData.animes.find(a => a.url === url)) {
            return m.reply(' Este anime ya est en la lista de seguimiento de este chat.');
        }

        conn.sendMessage(m.chat, { react: { key: m.key, text: '' } });
        const info = await detail(url);
        if (info.error) {
            conn.sendMessage(m.chat, { react: { key: m.key, text: '' } });
            return m.reply(' No se pudo obtener información del anime. Verifica que la URL sea correcta.\nError: ' + info.error);
        }

        if (!info.animeId) {
            conn.sendMessage(m.chat, { react: { key: m.key, text: '' } });
            return m.reply(' No se encontr el ID del anime en JKAnime. Asegúrate de que la URL sea la página principal del anime (no la de un episodio).');
        }

        // Obtener el nmero del Último episodio actual.
        // Usa 3 mtodos en cascada. Si todos fallan, queda en 0 y el bot enviar desde el ep 1.
        let lastEp = 0;
        let detectionWarning = '';
        const latestNum = await getLatestEpisodeNumber(info.animeId, info.slug, info.csrfToken, info.cookies || '');
        if (latestNum !== null && latestNum > 0) {
            lastEp = latestNum;
        } else {
            detectionWarning = `\n\n *No se pudo detectar el Último episodio automáticamente.*\n` +
                `El bot empezar desde el episodio 0 y enviar todos los que encuentre en la prxima revisin.\n` +
                `Si no quieres recibir episodios ya publicados, elimina el anime y vuelve a añadirlo cuando el bot est actualizado.`;
        }

        chatData.animes.push({
            title:      info.title,
            url,
            slug:       info.slug,
            animeId:    info.animeId,
            csrfToken:  info.csrfToken,
            cookies:    info.cookies || '',
            cover:      info.cover,
            lastEp,
            mode:       chatData.mode || 'download',
            pinEnabled: chatData.pinEnabled !== false  // hereda la opcin del chat
        });


        saveDB(db);
        conn.sendMessage(m.chat, { react: { key: m.key, text: '' } });
        return m.reply(
            `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n` +
            ` ✅ \`\`\`MONITOREO ACTIVADO\`\`\` ✅\n\n` +
            ` ❖ *${info.title}* añadido al monitoreo.\n\n` +
            `   ⋆ *ÚÚltimo episodio:* ${lastEp}\n` +
            `   ⋆ *Modo:* ${chatData.mode || 'download'}\n\n` +
            `> ⏳ Se enviaráá cuando salga el ${lastEp + 1} o superior` +
            (detectionWarning ? `\n> ⚠️ ${detectionWarning.replace(/\n/g, '\n> ⚠️ ')}` : '') +
            `\n*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`
        );
    }

    //  REMOVE 
    if (action === 'remove') {
        if (!m.fromMe && !isOwner && !isROwner && !isAdmin) {
            return m.reply(' Solo administradores o el owner pueden eliminar animes.');
        }

        const target = args[1];
        if (!target) return m.reply(` Especifica la URL o el nmero del anime (usa ${usedPrefix + command} list).`);

        const index = parseInt(target) - 1;
        if (!isNaN(index) && index >= 0 && index < chatData.animes.length) {
            const [removed] = chatData.animes.splice(index, 1);
            saveDB(db);
            return m.reply(` Se dejó de seguir: *${removed.title}*`);
        } else {
            const normalized = target.endsWith('/') ? target : target + '/';
            const idx = chatData.animes.findIndex(a => a.url === target || a.url === normalized);
            if (idx > -1) {
                const [removed] = chatData.animes.splice(idx, 1);
                saveDB(db);
                return m.reply(` Se dejó de seguir: *${removed.title}*`);
            }
            return m.reply(' No se encontr ese anime en la lista. Usa el nmero del listado o la URL exacta.');
        }
    }
};

// 
//  HANDLER.BEFORE  ejecuta el checker cada 30 minutos en segundo plano
// 
handler.before = async (m, { conn }) => {
    // Inicializar marca de tiempo si es la primera vez
    if (!global.lastJkAnimeCheck) global.lastJkAnimeCheck = Date.now();

    const shouldCheck =
        Date.now() - global.lastJkAnimeCheck >= CHECK_INTERVAL ||
        global.forceJkAnimeCheck;

    if (!shouldCheck) return;

    global.lastJkAnimeCheck  = Date.now();
    global.forceJkAnimeCheck = false;

    // Correr de forma asncrona sin bloquear el flujo de mensajes
    (async () => {
        try {
            let db = readDB();
            const activeChats = Object.keys(db).filter(id => db[id].animes && db[id].animes.length > 0);

            for (const chatId of activeChats) {
                const chatData = db[chatId];
                const animes   = chatData.animes || [];

                for (let i = 0; i < animes.length; i++) {
                    const anime = animes[i];

                    try {
                        // Refrescar csrfToken (caduca) obteniendo detalles del anime
                        const info = await detail(anime.url);
                        if (info.error) {
                            console.warn(`[JKAnime Auto] Error al obtener detalles de ${anime.title}:`, info.error);
                            await delay(5000);
                            continue;
                        }

                        // Actualizar csrfToken y cookies ya que pueden expirar
                        anime.csrfToken = info.csrfToken || anime.csrfToken;
                        anime.cookies   = info.cookies   || anime.cookies || '';
                        anime.animeId   = info.animeId   || anime.animeId;

                        // Obtener nmero del Último episodio publicado
                        const latestEp = await getLatestEpisodeNumber(anime.animeId, anime.slug, anime.csrfToken, anime.cookies);

                        if (latestEp === null) {
                            await delay(5000);
                            continue;
                        }

                        if (latestEp > anime.lastEp) {
                            // Hay nuevos captulos  enviar desde lastEp+1 hasta latestEp
                            for (let ep = anime.lastEp + 1; ep <= latestEp; ep++) {
                                try {
                                    // isRetry = true si ya hubo un ciclo anterior sin links para este ep
                                    const isRetry = (anime.pendingEp === ep);
                                    const sent = await sendEpisode(conn, chatId, anime, ep, isRetry);

                                    if (sent) {
                                        // xito: avanzar lastEp y limpiar pendingEp
                                        anime.lastEp    = ep;
                                        anime.pendingEp = undefined;
                                        db[chatId].animes[i] = anime;
                                        saveDB(db);
                                        console.log(`[JKAnime Auto]  Enviado ${anime.title} ep ${ep}  ${chatId}`);
                                    } else {
                                        // Sin links an: marcar como pendiente y parar
                                        // El próximo ciclo (30 min) reintentar este mismo ep
                                        anime.pendingEp = ep;
                                        db[chatId].animes[i] = anime;
                                        saveDB(db);
                                        console.log(`[JKAnime Auto]  Sin links para ${anime.title} ep ${ep}, reintentar en 30 min`);
                                        break; // No seguir con eps posteriores hasta resolver este
                                    }
                                } catch (epErr) {
                                    console.error(`[JKAnime Auto] Error enviando ${anime.title} ep ${ep}:`, epErr.message);
                                    // Error real (no solo falta de links)  avisar y parar
                                    try {
                                        await conn.sendMessage(chatId, {
                                            text:
                                                `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*\n` +
                                                ` ⚠️ \`\`\`ERROR AL PROCESAR\`\`\` ⚠️\n\n` +
                                                ` ◈ Nuevo episodio detectado pero ocurrió un error al procesarlo.\n\n` +
                                                `   ⋆ *Anime:* ${anime.title}\n` +
                                                `   ⋆ *Episodio:* ${ep}\n` +
                                                `   ⋆ *Link:* https://jkanime.net/${anime.slug}/${ep}/\n\n` +
                                                `> 💡 Usa \`!jkanime\` para descargarlo manualmente.\n` +
                                                `*✰ ─── ❖ ── ✦ ── ❖ ─── ✰*`
                                        });
                                        // Avanzar lastEp para no quedar en loop infinito por este ep
                                        anime.lastEp    = ep;
                                        anime.pendingEp = undefined;
                                        db[chatId].animes[i] = anime;
                                        saveDB(db);
                                    } catch (_) {}
                                    break;
                                }
                                await delay(15000); // 15s entre episodios para no saturar
                            }
                        }
                    } catch (animeErr) {
                        console.error(`[JKAnime Auto] Error chequeando ${anime.title}:`, animeErr.message);
                    }

                    await delay(5000); // 5s entre animes distintos
                }
            }
        } catch (err) {
            console.error('[JKAnime Auto] Error global en el checker:', err);
        }
    })();
};

handler.command = ['autojk', 'autojkanime', 'jkauto'];
handler.tags    = ['descargas'];
handler.help    = ['autojk <add|remove|list|setmode|checknow>'];
handler.group   = true; // Solo en grupos

export default handler;

// handler.coin = 0 // removido por peticion
