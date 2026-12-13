import { exec } from 'child_process';

let handler = async (m, { conn }) => {
  m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n\n ✦ \`\`\`SISTEMA\`\`\`\n\n> ⊹ Asegurando base de datos y actualizando el bot...\n\n> ˖⁺ _Por favor espera._ ⁺˖\n\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`);

  // Guardar datos y crear backup de seguridad preventivo
  try {
    if (global.db?.data) await global.db.write()
    if (global.dbAdapter?.createBackup) {
      global.dbAdapter.createBackup('pre-git-update')
    }
  } catch (dbErr) {
    console.error('[Update] Error creando backup preventivo:', dbErr.message)
  }

  exec('git pull', (err, stdout, stderr) => {
    if (err) {
      conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\\n\\n ✦ \`\`\`ERROR\`\`\`\\n\\n> ⊹ *Detalle:* No se pudo actualizar.\\n> ⊹ *Razón:* ${err.message}\\n\\n> ˖⁺ _Intenta de nuevo más tarde._ ⁺˖\\n\\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
      return;
    }

    if (stderr) {
      console.warn('Advertencia durante la actualización:', stderr);
    }

    if (stdout.includes('Already up to date.')) {
      conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\\n\\n ✦ \`\`\`SISTEMA\`\`\`\\n\\n> ⊹ El bot ya está actualizado.\\n\\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    } else {
      conn.reply(m.chat, `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\\n\\n ✦ \`\`\`ACTUALIZACIÓN EXITOSA\`\`\`\\n\\n> ⊹ *Log:*\\n> ▸ ${stdout.trim().replace(/\\n/g, '\\n> ▸ ')}\\n\\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`, m);
    }
  });
};

handler.help = ['update'];
handler.tags = ['owner'];
handler.command = ['update'];
handler.rowner = true;

export default handler;