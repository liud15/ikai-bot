let handler = async (m, { conn, text, usedPrefix, command }) => {
    let user = global.db.data.users[m.sender]
    
    if (!text) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *USO INCORRECTO* ⚠️\n\n ⌲ Escribe el nombre que deseas usar en el bot.\n\n   ▸ Ejemplo: *${usedPrefix + command} Liu*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    let newName = text.trim()

    // Limitar longitud del nombre (max 20 caracteres)
    if (newName.length > 20) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *NOMBRE LARGO* ⚠️\n\n ⌲ Tu nombre es demasiado largo.\n   ▸ El límite máximo es de 20 caracteres.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    if (newName.length < 3) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *NOMBRE CORTO* ⚠️\n\n ⌲ Tu nombre es demasiado corto.\n   ▸ Debe tener al menos 3 caracteres.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    // Expresión regular para permitir solo letras, números, espacios y caracteres básicos en español
    // Esto evita fuentes raras, zalgo text, caracteres invisibles, etc.
    let validRegex = /^[a-zA-Z0-9\s\-_.,!¡?¿@ñÑáéíóúÁÉÍÓÚ]+$/
    
    if (!validRegex.test(newName)) {
        return m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ⚠️ *CARACTERES NO PERMITIDOS* ⚠️\n\n ⌲ Por favor, usa solo letras normales, números y signos de puntuación básicos.\n   ▸ No se permiten emojis ni fuentes especiales.\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
    }

    user.name = newName

    m.reply(`*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✅ *NOMBRE ACTUALIZADO* ✅\n\n ⌲ Tu nombre en el bot ahora es:\n   ▸ *${newName}*\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`)
}

handler.help = ['name <nombre>']
handler.tags = ['user']
handler.command = ['name', 'nombre', 'setname']

handler.group = true

export default handler
