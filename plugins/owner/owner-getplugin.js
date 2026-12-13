import cp, { exec as _exec } from 'child_process';
import { promisify } from 'util';
import fs from 'fs';
import path from 'path';

const exec = promisify(_exec).bind(cp);

const handler = async (m, { conn, isROwner, usedPrefix, command, text }) => {
  const ar = Object.keys(plugins);
  const ar1 = ar.map((v) => v.replace('.js', ''));
  
  if (!text) {
    return conn.reply(m.chat, `❍ Ingrese el nombre de algún plugin (archivo) existente*\n\n*—◉ Ejemplo*\n*◉ ${usedPrefix + command}* info-infobot\n\n*—◉ Lista de plugins (archivos) existentes:*\n*◉* ${ar1.map((v) => ' ' + v).join`\n*◉*`}`, m);
  }

  if (!ar1.includes(text)) {
    return conn.reply(m.chat, `✧ No se encontró ningún plugin (archivo) llamado "${text}", ingrese alguno existente*\n\n*==================================*\n\n*—◉ Lista de plugins (archivos) existentes:*\n*◉* ${ar1.map((v) => ' ' + v).join`\n*◉*`}`, m);
  }
  
  // FIX SEGURIDAD (Path Traversal): antes se construía el comando con el input
  // del usuario (`cat plugins/${text}.js`), permitiendo con "../" leer archivos
  // arbitrarios del servidor (creds.json, vertex-key.json, etc.) aunque el
  // nombre no estuviera en la lista. Ahora: nombre validado en la lista +
  // normalización de ruta que debe caer dentro de ./plugins + lectura nativa
  // sin shell (elimina toda superficie de inyección de comandos).
  const pluginFile = path.resolve('./plugins', `${text}.js`);
  const pluginsDir = path.resolve('./plugins');
  if (!pluginFile.startsWith(pluginsDir + path.sep) && pluginFile !== pluginsDir) {
    return conn.reply(m.chat, `✧ Ruta de plugin inválida.`, m);
  }
  if (!fs.existsSync(pluginFile)) {
    return conn.reply(m.chat, `✧ El archivo del plugin no existe en disco.`, m);
  }

  try {
    const content = await fs.promises.readFile(pluginFile, 'utf8');
    if (content.trim()) {
      await conn.sendMessage(m.chat, { document: Buffer.from(content), mimetype: 'application/javascript', fileName: `${text}.js` }, { quoted: m });
    }
  } catch (e) {
    return conn.reply(m.chat, `✧ No se pudo leer el plugin: ${e.message}`, m);
  }
};

handler.help = ['getplugin']
handler.tags = ['owner'];
handler.command = ['getplugin', 'plugin'];
handler.rowner = true;

export default handler;