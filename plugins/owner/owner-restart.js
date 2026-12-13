let handler = async (m, { conn, usedPrefix, command }) => {

    try {
        m.reply('*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\\n\\n ✦ \`\`\`SISTEMA\`\`\`\\n\\n> ⊹ Reiniciando el bot...\\n\\n> ˖⁺ _Vuelvo en un momento._ ⁺˖\\n\\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*')
        setTimeout(() => {
            process.exit(0)
        }, 3000) 
    } catch (error) {
        console.log(error)
        conn.reply(m.chat, `✖️`, m)
    }
}

handler.help = ['restart']
handler.tags = ['owner']
handler.command = ['restart', 'reiniciar'] 
handler.rowner = true

export default handler
