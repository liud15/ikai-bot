const handler = async (m, {conn, text, usedPrefix, command}) => {
  if (!text) {
    throw `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\\n\\n ✦ \`\`\`USO INCORRECTO\`\`\`\\n\\n> ⊹ Ingresa el nuevo prefijo para el bot.\\n>\\n> *Ejemplo:*\\n> ▸ \`\`\`${usedPrefix + command} #\`\`\`\\n\\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`;
  }
  global.prefix = new RegExp('^[' + (text || global.opts['prefix'] || '‎xzXZ/i!#$%+£¢€¥^°=¶∆×÷π√✓©®:;?&.\\-').replace(/[|\\{}()[\]^$+*?.\-\^]/g, '\\$&') + ']');
  conn.fakeReply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\\n\\n ✦ \`\`\`PREFIJO ACTUALIZADO\`\`\`\\n\\n> ⊹ *Prefijo:* ${text}\\n\\n> ˖⁺ _El prefijo global ha cambiado._ ⁺˖\\n\\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, '0@s.whatsapp.net', '✨ PREFIJO NUEVO ✨')
};
handler.help = ['prefix'].map((v) => v + ' [prefix]');
handler.tags = ['owner'];
handler.command = ['prefix'];
handler.rowner = true;

export default handler;