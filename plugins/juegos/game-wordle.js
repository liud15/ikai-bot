// Juego: WORDLE - Adivina la palabra de 5 letras en 6 intentos
const wordleGames = global.wordleGames || (global.wordleGames = {})

// Banco de palabras en español de exactamente 5 letras (sin tildes ni ñ)
const WORDS = [
    // A
    'abrir', 'acero', 'acido', 'acoso', 'actor', 'adobe', 'agrio', 'aguja',
    'ajeno', 'alamo', 'aleta', 'alfil', 'altar', 'amiga', 'amigo', 'ambon',
    'ameno', 'amino', 'ancho', 'andar', 'antes', 'antro', 'anual', 'apero',
    'apoyo', 'apuro', 'arado', 'arbol', 'arduo', 'arido', 'armar', 'arpon',
    'arroz', 'asado', 'ascua', 'asilo', 'aspas', 'astro', 'atajo', 'atomo',
    'atras', 'autor', 'avaro', 'avena', 'avion', 'azote', 'aguas', 'angel',
    'anime', 'arena', 'arcos',
    // B
    'babor', 'baile', 'balar', 'balsa', 'banco', 'banda', 'barca', 'barro',
    'basar', 'basto', 'batir', 'bella', 'bello', 'birra', 'bocal', 'boldo',
    'bolsa', 'bomba', 'borde', 'brasa', 'bravo', 'brisa', 'bruja', 'brujo',
    'bucle', 'buena', 'bueno', 'bulbo', 'buque', 'burla', 'burro', 'busto',
    'barco', 'brazo',
    // C
    'cabal', 'caber', 'cable', 'calco', 'caldo', 'calor', 'calma', 'calza',
    'campo', 'canto', 'caoba', 'capaz', 'cardo', 'cargo', 'carne', 'carro',
    'casco', 'catar', 'cavar', 'cazar', 'celda', 'censo', 'cerdo', 'cerro',
    'cesta', 'cielo', 'cifra', 'cinco', 'cinta', 'circo', 'claro', 'clavo',
    'cobro', 'cocer', 'color', 'colmo', 'combo', 'conde', 'copia', 'copla',
    'coral', 'corte', 'cosmo', 'crema', 'cripta', 'cruel', 'cuajo', 'cubil',
    'curar', 'chapa', 'checo', 'chica', 'chico', 'china', 'chivo',
    // D
    'dados', 'danza', 'dardo', 'delta', 'diosa', 'disco', 'drama', 'droga',
    'duelo',
    // E
    'ebano', 'enero', 'error', 'etapa', 'euros',
    // F
    'faena', 'farol', 'fecha', 'feria', 'ficha', 'fiero', 'filos', 'finca',
    'flota', 'flujo', 'folio', 'fondo', 'forma', 'freno', 'fresa', 'fuego',
    'furia',
    // G
    'garra', 'gatos', 'genio', 'globo', 'golpe', 'grano', 'grasa', 'gripe',
    'grito', 'grupo', 'gusto',
    // H
    'hacha', 'heroe', 'hielo', 'honor', 'hotel', 'humor', 'huevo',
    // I
    'ideal', 'igual', 'indio',
    // J
    'jaula', 'joven', 'jugar', 'junco', 'junto', 'jurar', 'juego', 'justo',
    // K
    'karma',
    // L
    'labio', 'lacra', 'largo', 'lecho', 'legal', 'lejos', 'lenta', 'lento',
    'libre', 'limon', 'linea', 'lista', 'litro', 'llama', 'llano', 'llena',
    'lleno', 'llave', 'locos', 'luces', 'lucha', 'lunar', 'lapiz', 'lanza',
    'leche', 'libro',
    // M
    'macho', 'magia', 'magma', 'mango', 'manso', 'marco', 'marca', 'mayor',
    'media', 'melon', 'menor', 'mente', 'metal', 'metro', 'miedo', 'mitos',
    'mixto', 'molde', 'monte', 'moral', 'mosca', 'mover', 'mundo', 'mujer',
    'muslo', 'manga', 'motor',
    // N
    'nacer', 'nadar', 'nadie', 'naves', 'negra', 'negro', 'nivel', 'noble',
    'norte', 'novio', 'nueva', 'nuevo', 'nubes', 'ninja', 'noche',
    // O
    'obras', 'oeste', 'ojera', 'oliva', 'olivo', 'opera', 'orden', 'otros',
    'oveja', 'omega', 'otaku', 'orcos',
    // P
    'padre', 'pagar', 'palco', 'panda', 'panel', 'parar', 'pared', 'pasto',
    'patas', 'pecar', 'pedal', 'pedir', 'pelea', 'penas', 'pesca', 'pesos',
    'picar', 'pieza', 'pilar', 'pinza', 'piano', 'pizza', 'plano', 'plata',
    'plato', 'playa', 'plena', 'pleno', 'ploma', 'plomo', 'pluma', 'poder',
    'polvo', 'poner', 'porra', 'poste', 'potro', 'prima', 'primo', 'punta',
    'papel', 'palma', 'pecho', 'perla', 'perro', 'plaza', 'punto',
    // Q
    'quema', 'queso', 'quilo',
    // R
    'rabia', 'racha', 'radar', 'ramal', 'ramas', 'rango', 'raton', 'rayas',
    'razon', 'recto', 'redes', 'regla', 'rejas', 'reloj', 'renta', 'resto',
    'retro', 'reves', 'riego', 'rival', 'robot', 'rocio', 'rodeo', 'rombo',
    'ronco', 'rosal', 'rubio', 'rueda', 'ruego', 'ruido', 'rural', 'reina',
    'ritmo', 'ramen',
    // S
    'saber', 'sacar', 'salir', 'salsa', 'salto', 'salud', 'salvo', 'samba',
    'sauce', 'sauna', 'senda', 'serie', 'siete', 'sigla', 'signo', 'siglo',
    'simio', 'sobre', 'socio', 'solar', 'sonar', 'sordo', 'suave', 'subir',
    'sucio', 'suelo', 'sumar', 'super', 'silla', 'selva', 'sitio', 'soplo',
    'sabor', 'sushi',
    // T
    'tabla', 'tacto', 'talla', 'tango', 'tarde', 'tarro', 'techo', 'telas',
    'temor', 'tener', 'tenso', 'texto', 'tibio', 'timon', 'tinto', 'tirar',
    'tiros', 'toldo', 'tomar', 'tonto', 'toque', 'toros', 'toser', 'total',
    'trato', 'trozo', 'trigo', 'torre', 'torta', 'truco', 'titan', 'tumba',
    'tinta',
    // V
    'vacio', 'valor', 'vasco', 'veces', 'velar', 'venas', 'venir', 'venta',
    'video', 'vieja', 'viejo', 'vigor', 'vinos', 'vista', 'vital', 'vocal',
    'vuelo', 'vapor', 'volar',
    // Y
    'yarda', 'yerno',
    // Z
    'zafio', 'zurdo', 'zueco',
]

// Filtrar solo palabras de exactamente 5 letras (sin duplicados)
const VALID_WORDS = [...new Set(WORDS.filter(w => w.length === 5))]

function normalize(str) {
    return str.toLowerCase()
        .replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i')
        .replace(/ó/g, 'o').replace(/ú/g, 'u').replace(/ñ/g, 'n')
}

function evaluateGuess(guess, answer) {
    const result = []
    const answerArr = [...answer]
    const guessArr = [...guess]
    const used = new Array(5).fill(false)

    // Primero: marcas verdes (posición correcta)
    for (let i = 0; i < 5; i++) {
        if (guessArr[i] === answerArr[i]) {
            result[i] = '🟩'
            used[i] = true
            guessArr[i] = null
        }
    }

    // Segundo: marcas amarillas (letra correcta, posición incorrecta)
    for (let i = 0; i < 5; i++) {
        if (result[i]) continue
        const idx = answerArr.findIndex((c, j) => !used[j] && c === guessArr[i])
        if (idx !== -1) {
            result[i] = '🟨'
            used[idx] = true
        } else {
            result[i] = '⬛'
        }
    }

    return result
}

function renderBoard(game) {
    let board = '🔤 *W O R D L E* 🔤\n━━━━━━━━━━━━━━━\n\n'

    for (let i = 0; i < 6; i++) {
        if (i < game.guesses.length) {
            const { word, result } = game.guesses[i]
            const letters = [...word.toUpperCase()].map((l, j) => `${result[j]}`)
            board += `${letters.join('')}  ${[...word.toUpperCase()].join(' ')}\n`
        } else {
            board += `⬜⬜⬜⬜⬜  _ _ _ _ _\n`
        }
    }

    board += `\n\n ⌲ *Intento:* ${game.guesses.length}/6`
    return board
}

let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const chatId = m.chat
    const key = `${chatId}_${userId}`
    const sub = (text || '').trim().toLowerCase()

    // Iniciar nuevo juego
    if (!wordleGames[key]) {
        if (sub && sub.length === 5) {
            // Si el usuario ya puso una palabra al iniciar, crear juego y procesar
        } else {
            const answer = VALID_WORDS[Math.floor(Math.random() * VALID_WORDS.length)]
            const game = {
                answer: normalize(answer),
                guesses: [],
                msgKey: null,
                createdAt: Date.now()
            }

            const initialText = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`WORDLE\`\`\` 🎮\n\n` + renderBoard(game) + `\n\n> ✧ Escribe ${usedPrefix}wordle <palabra> (de 5 letras) para adivinar ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
            const { key: msgKey } = await conn.sendMessage(m.chat, { text: initialText }, { quoted: m })
            game.msgKey = msgKey
            wordleGames[key] = game

            // Auto-expirar en 14 minutos
            setTimeout(() => {
                if (wordleGames[key]) {
                    const g = wordleGames[key]
                    conn.sendMessage(m.chat, {
                        text: `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`WORDLE - AGOTADO\`\`\` 🎮\n\n` + renderBoard(g) + `\n\n ⌲ *Tiempo agotado*\n ⌲ *La palabra era:* ${g.answer.toUpperCase()}\n\n> ✧ ¡Más suerte la próxima vez! ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
                        edit: g.msgKey
                    }).catch(() => { })
                    delete wordleGames[key]
                }
            }, 14 * 60 * 1000)

            return
        }
    }

    // Juego activo — procesar intento
    if (!wordleGames[key]) {
        // Crear juego y continuar abajo
        const answer = VALID_WORDS[Math.floor(Math.random() * VALID_WORDS.length)]
        wordleGames[key] = {
            answer: normalize(answer),
            guesses: [],
            msgKey: null,
            createdAt: Date.now()
        }

        const game = wordleGames[key]
        const initialText = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`WORDLE\`\`\` 🎮\n\n` + renderBoard(game) + `\n\n> ✧ Escribe ${usedPrefix}wordle <palabra> (de 5 letras) para adivinar ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
        const { key: msgKey } = await conn.sendMessage(m.chat, { text: initialText }, { quoted: m })
        game.msgKey = msgKey

        setTimeout(() => {
            if (wordleGames[key]) {
                delete wordleGames[key]
            }
        }, 14 * 60 * 1000)

        if (!sub || sub.length !== 5) return
    }

    const game = wordleGames[key]

    if (!sub || sub.length !== 5) {
        return m.reply(`📝 Escribe una palabra de *exactamente 5 letras*.\nEjemplo: *${usedPrefix}wordle perro*`)
    }

    if (!/^[a-záéíóúñ]+$/i.test(sub)) {
        return m.reply('❌ Solo se permiten letras (sin números ni símbolos).')
    }

    const guess = normalize(sub)
    const result = evaluateGuess(guess, game.answer)

    game.guesses.push({ word: guess, result })

    // Victoria
    if (guess === game.answer) {
        const coins = Math.max(50, 350 - (game.guesses.length - 1) * 50)
        const user = global.db.data.users[userId]
        if (!Number.isFinite(user.coin)) user.coin = 0
        user.coin += coins

        const finalText = `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n 🎮 \`\`\`WORDLE - GANADOR\`\`\` 🎮\n\n` + renderBoard(game) + `\n\n ⌲ *¡CORRECTO!* 🎉\n   ▸ 🔑 Palabra: ${game.answer.toUpperCase()}\n   ▸ 🪙 Premio: +${coins} coins\n   ▸ 💰 Wallet: ${user.coin} coins\n\n> ✧ ¡Felicidades, resolviste el wordle! ✧\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`

        try {
            if (game.msgKey) await conn.sendMessage(m.chat, { text: finalText, edit: game.msgKey })
            else await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
        } catch (e) {
            await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
        }

        delete wordleGames[key]
        return
    }

    // Sin intentos restantes
    if (game.guesses.length >= 6) {
        const finalText = renderBoard(game) + `\n\n💀 *¡SIN INTENTOS!* 💀\n🔑 La palabra era: *${game.answer.toUpperCase()}*`

        try {
            if (game.msgKey) await conn.sendMessage(m.chat, { text: finalText, edit: game.msgKey })
            else await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
        } catch (e) {
            await conn.sendMessage(m.chat, { text: finalText }, { quoted: m })
        }

        delete wordleGames[key]
        return
    }

    // Continuar juego
    const updatedText = renderBoard(game) + `\n\n💡 Sigue intentando...\n📝 *${usedPrefix}wordle <palabra>*`

    try {
        if (game.msgKey) await conn.sendMessage(m.chat, { text: updatedText, edit: game.msgKey })
        else {
            const { key: newKey } = await conn.sendMessage(m.chat, { text: updatedText }, { quoted: m })
            game.msgKey = newKey
        }
    } catch (e) {
        const { key: newKey } = await conn.sendMessage(m.chat, { text: updatedText }, { quoted: m })
        game.msgKey = newKey
    }
}

handler.help = ['wordle <palabra>']
handler.tags = ['juegos']
handler.command = ['wordle']
handler.group = true

export default handler
