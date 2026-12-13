let handler = async (m, { conn }) => {
    let users = global.db.data.users;
    let count = 0;
    
    for (let oldKey in users) {
        if (/:\d+@s\.whatsapp\.net/.test(oldKey)) {
            let newKey = oldKey.replace(/:\d+(@s\.whatsapp\.net)$/, '$1');
            
            // Pasamos los datos al ID correcto si no existe
            if (!users[newKey]) {
                users[newKey] = users[oldKey];
            }
            // Borramos el registro defectuoso
            delete users[oldKey];
            count++;
        }
    }
    
    if (count > 0) {
        await global.db.write();
        m.reply(`✅ *Base de datos limpiada*\n\nSe han corregido ${count} usuarios con formato de dispositivo (ej. :0).`);
    } else {
        m.reply(`✅ La base de datos ya está limpia. No se encontraron usuarios defectuosos.`);
    }
}

handler.help = ['fixdb']
handler.tags = ['owner']
handler.command = /^(fixdb|limpiardb)$/i
handler.rowner = true

export default handler
