// ═══════════════════════════════════════════════════════════
//  JUEGO: ORDENA LA PALABRA  (#ordenar)
//  El bot desordena una palabra y el usuario debe ordenarla
//  Con categorías, tiempo límite y premios en coins
// ═══════════════════════════════════════════════════════════

const ordenarGames = global.ordenarGames || (global.ordenarGames = {})

// ─── BASE DE PALABRAS POR CATEGORÍA ─────────────────────────
const CATEGORIAS = {
    '🎵 Música': [
        'guitarra', 'piano', 'bateria', 'violin', 'flauta', 'trompeta',
        'teclado', 'bajo', 'saxofon', 'arpa', 'tambor', 'microfono',
        'reggaeton', 'cumbia', 'salsa', 'bachata', 'merengue', 'tango',
        'corrido', 'ranchera', 'mariachi', 'balada', 'pop', 'rock',
        'concierto', 'melodia', 'ritmo', 'cancion', 'letra', 'coro',
        'album', 'remix', 'cantante', 'musico', 'bocina', 'volumen',
        'auricular', 'playlist', 'pista', 'estudio', 'grabacion', 'nota'
    ],
    '🦁 Animales': [
        'perro', 'gato', 'caballo', 'vaca', 'cerdo', 'oveja', 'gallina',
        'pato', 'conejo', 'raton', 'pez', 'tortuga', 'loro', 'canario',
        'elefante', 'jirafa', 'leon', 'tigre', 'oso', 'lobo', 'zorro',
        'delfin', 'ballena', 'tiburon', 'pulpo', 'cangrejo', 'abeja',
        'mariposa', 'hormiga', 'aguila', 'buho', 'pinguino', 'flamenco',
        'cocodrilo', 'serpiente', 'iguana', 'rana', 'sapo', 'lagarto',
        'cebra', 'gorila', 'mono', 'puma', 'jaguar', 'coyote', 'mapache'
    ],
    '🍕 Comida': [
        'pizza', 'hamburguesa', 'hotdog', 'sandwich', 'taco', 'burrito',
        'empanada', 'arepa', 'tamale', 'enchilada', 'quesadilla', 'torta',
        'arroz', 'frijoles', 'sopa', 'ensalada', 'pollo', 'carne', 'pescado',
        'papas fritas', 'nachos', 'guacamole', 'salsa', 'queso', 'huevo',
        'chocolate', 'helado', 'pastel', 'galleta', 'churros', 'gelatina',
        'flan', 'fruta', 'manzana', 'platano', 'naranja', 'sandia', 'mango',
        'limonada', 'jugo', 'leche', 'cafe', 'agua', 'refresco', 'pan'
    ],
    '⚽ Deportes': [
        'futbol', 'basquetbol', 'voleibol', 'beisbol', 'natacion', 'ciclismo',
        'boxeo', 'karate', 'judo', 'tenis', 'golf', 'hockey', 'rugby',
        'atletismo', 'gimnasia', 'surf', 'esqui', 'patinaje', 'handball',
        'portero', 'delantero', 'defensa', 'arbitro', 'estadio', 'cancha',
        'gol', 'punto', 'penalti', 'torneo', 'campeonato', 'copa', 'final',
        'medalla', 'trofeo', 'equipo', 'jugador', 'balon', 'red', 'arco',
        'partido', 'liga', 'entrenador', 'uniforme', 'zapatillas', 'casco'
    ],
    '🌍 Países': [
        'colombia', 'mexico', 'argentina', 'peru', 'chile', 'venezuela',
        'ecuador', 'bolivia', 'brasil', 'panama', 'cuba', 'guatemala',
        'honduras', 'nicaragua', 'costa rica', 'uruguay', 'paraguay',
        'españa', 'francia', 'italia', 'alemania', 'portugal', 'holanda',
        'rusia', 'china', 'japon', 'corea', 'india', 'canada', 'australia',
        'egipto', 'marruecos', 'nigeria', 'sudafrica', 'kenya', 'ghana',
        'turquia', 'israel', 'iran', 'arabia', 'grecia', 'suecia', 'noruega'
    ],
    '🎬 Películas': [
        'avatar', 'titanic', 'avengers', 'batman', 'superman', 'spiderman',
        'thor', 'hulk', 'ironman', 'frozen', 'coco', 'moana', 'cars',
        'matrix', 'rocky', 'rambo', 'terminator', 'alien', 'transformers',
        'harry potter', 'narnia', 'jumanji', 'godzilla', 'star wars',
        'el padrino', 'casino', 'scarface', 'django', 'matrix', 'john wick',
        'lion king', 'aladdin', 'mulan', 'cinderella', 'ratatouille',
        'up', 'soul', 'luca', 'brave', 'shrek', 'minions', 'toy story'
    ],
    '🖥️ Tecnología': [
        'celular', 'computadora', 'internet', 'television', 'camara', 'tablet',
        'teclado', 'raton', 'monitor', 'impresora', 'bocina', 'microfono',
        'aplicacion', 'red social', 'video', 'foto', 'mensaje', 'llamada',
        'cargador', 'bateria', 'wifi', 'bluetooth', 'memoria', 'disco',
        'robot', 'drone', 'inteligencia', 'programa', 'juego', 'pantalla',
        'contrasena', 'correo', 'busqueda', 'descarga', 'archivo', 'carpeta',
        'cable', 'enchufe', 'audifono', 'reloj', 'GPS', 'satelite', 'nube'
    ],
    '🌺 Naturaleza': [
        'sol', 'luna', 'estrella', 'nube', 'lluvia', 'nieve', 'viento',
        'tormenta', 'rayo', 'arco iris', 'rio', 'lago', 'mar', 'oceano',
        'montaña', 'volcan', 'selva', 'desierto', 'playa', 'bosque', 'campo',
        'flor', 'rosa', 'girasol', 'arbol', 'pino', 'palmera', 'cactus',
        'hierba', 'hoja', 'semilla', 'raiz', 'fruta', 'tierra', 'arena',
        'piedra', 'roca', 'cueva', 'isla', 'cascada', 'manantial', 'laguna',
        'amanecer', 'atardecer', 'calor', 'frio', 'niebla', 'granizo'
    ],
    '🏠 Hogar': [
        'cama', 'silla', 'mesa', 'sofa', 'cocina', 'bano', 'sala', 'cuarto',
        'puerta', 'ventana', 'pared', 'techo', 'piso', 'escalera', 'jardin',
        'refrigerador', 'estufa', 'microondas', 'lavadora', 'licuadora',
        'cuchara', 'tenedor', 'cuchillo', 'plato', 'vaso', 'olla', 'sarten',
        'almohada', 'cobija', 'toalla', 'espejo', 'lampara', 'reloj', 'cuadro',
        'llave', 'candado', 'timbre', 'garaje', 'terraza', 'balcon', 'pasillo'
    ],
    '🎓 Escuela': [
        'lapiz', 'pluma', 'libro', 'cuaderno', 'mochila', 'regla', 'borrador',
        'tijeras', 'pegamento', 'colores', 'papel', 'carpeta', 'grapadora',
        'profesor', 'alumno', 'director', 'salon', 'escritorio', 'pizarron',
        'matematicas', 'lectura', 'historia', 'ciencias', 'español', 'ingles',
        'recreo', 'examen', 'tarea', 'calificacion', 'promedio', 'diploma',
        'primaria', 'secundaria', 'universidad', 'biblioteca', 'laboratorio'
    ]
}

// ─── HELPERS ─────────────────────────────────────────────────

/** Normaliza texto: minúsculas, sin tildes */
function normalize(str) {
    return str.toLowerCase()
        .replace(/á/g, 'a').replace(/é/g, 'e').replace(/í/g, 'i')
        .replace(/ó/g, 'o').replace(/ú/g, 'u').replace(/ü/g, 'u')
        .replace(/ñ/g, 'n').replace(/\s+/g, ' ').trim()
}

/** Desordena una palabra aleatoriamente (garantiza que sea diferente al original) */
function shuffle(word) {
    const arr = word.split('')
    let shuffled
    let attempts = 0
    do {
        for (let i = arr.length - 1; i > 0; i--) {
            const j = Math.floor(Math.random() * (i + 1));
            [arr[i], arr[j]] = [arr[j], arr[i]]
        }
        shuffled = arr.join('')
        attempts++
    } while (shuffled === word && attempts < 20)
    return shuffled
}

/** Formatea la palabra desordenada con espacios y mayúsculas */
function formatShuffled(word) {
    return word.toUpperCase().split('').join(' ')
}

/** Selecciona categoría y palabra al azar */
function randomWord(excludeCategory = null) {
    const cats = Object.keys(CATEGORIAS).filter(c => c !== excludeCategory)
    const catName = cats[Math.floor(Math.random() * cats.length)]
    const words = CATEGORIAS[catName]
    // Filtrar palabras con al menos 4 letras (sin contar espacios)
    const valid = words.filter(w => w.replace(/\s/g, '').length >= 4)
    const word = valid[Math.floor(Math.random() * valid.length)]
    return { catName, word }
}

/** Renderiza el temporizador visual */
function timerBar(secondsLeft, total) {
    const pct = secondsLeft / total
    const filled = Math.round(pct * 10)
    const bar = '█'.repeat(filled) + '░'.repeat(10 - filled)
    return `[${bar}] ${secondsLeft}s`
}

/** Formatea la pista de letras (primeras 2 letras reveladas) */
function buildHint(answer, hintLevel = 0) {
    if (hintLevel === 0) return null
    const chars = answer.split('')
    const hint = chars.map((c, i) => {
        if (c === ' ') return ' '
        if (i < hintLevel) return c.toUpperCase()
        return '_'
    })
    return hint.join(' ')
}

// ─── HANDLER PRINCIPAL ───────────────────────────────────────

const GAME_TIME = 45        // segundos para adivinar
const HINT_AT  = 20         // segundos restantes para pista automática
const MAX_COINS = 150       // premio máximo
const MIN_COINS = 30        // premio mínimo si se usó pista

let handler = async (m, { conn, text, command, usedPrefix }) => {
    const chatId  = m.chat
    const userId  = m.sender
    const sub     = (text || '').trim().toLowerCase()
    const gameKey = chatId   // Un juego por chat (grupal/individual)

    // ══════════════════════════════════════════
    //  SUBCOMANDO: stop / cancelar
    // ══════════════════════════════════════════
    if (/^(stop|cancelar|parar)$/i.test(sub) && ordenarGames[gameKey]) {
        const g = ordenarGames[gameKey]
        if (g._timer) clearTimeout(g._timer)
        if (g._hintTimer) clearTimeout(g._hintTimer)
        delete ordenarGames[gameKey]
        return m.reply('🚫 Juego cancelado.')
    }

    // ══════════════════════════════════════════
    //  SUBCOMANDO: pista / hint
    // ══════════════════════════════════════════
    if (/^(pista|hint|ayuda)$/i.test(sub) && ordenarGames[gameKey]) {
        const g = ordenarGames[gameKey]
        g.hintUsed = true
        const elapsed = Math.floor((Date.now() - g.startedAt) / 1000)
        const timeLeft = Math.max(0, g.totalTime - elapsed)
        const hintText = buildHint(g.answer, 2)
        const msg =
            `🔡 *ORDENA LA PALABRA* 🔡\n` +
            `━━━━━━━━━━━━━━━\n\n` +
            `🔤 Palabra desordenada:\n` +
            `*${formatShuffled(g.shuffled)}*\n\n` +
            `💡 Pista: *${hintText}*\n\n` +
            `📂 Categoría: *${g.catName}*\n` +
            `⏳ Tiempo: *${timerBar(timeLeft, g.totalTime)}*\n` +
            `━━━━━━━━━━━━━━━\n` +
            `⚠️ Usar pista reduce el premio a *${MIN_COINS} coins*`
        try {
            await conn.sendMessage(chatId, { text: msg, edit: g.msgKey })
        } catch {
            await conn.sendMessage(chatId, { text: msg }, { quoted: m })
        }
        return
    }

    // ══════════════════════════════════════════
    //  JUEGO ACTIVO → procesar respuesta
    // ══════════════════════════════════════════
    if (ordenarGames[gameKey]) {
        const g = ordenarGames[gameKey]
        if (!sub || sub.length < 2) return

        // Ignorar subcomandos conocidos
        if (/^(stop|cancelar|parar|pista|hint|ayuda)$/i.test(sub)) return

        const guess   = normalize(sub)
        const answer  = normalize(g.answer)

        if (guess !== answer) {
            // Respuesta incorrecta — reaccionar silenciosamente
            try { await conn.sendMessage(chatId, { react: { text: '❌', key: m.key } }) } catch {}
            return
        }

        // ─── CORRECTO ────────────────────────
        if (g._timer)     clearTimeout(g._timer)
        if (g._hintTimer) clearTimeout(g._hintTimer)

        const elapsed     = Math.floor((Date.now() - g.startedAt) / 1000)
        const timeLeft    = Math.max(0, g.totalTime - elapsed)
        const speedBonus  = Math.floor((timeLeft / g.totalTime) * 50)
        const coins       = g.hintUsed
            ? MIN_COINS
            : Math.min(MAX_COINS, MAX_COINS - speedBonus + 50)
        const finalCoins  = g.hintUsed ? MIN_COINS : Math.min(MAX_COINS, 80 + speedBonus)

        const user = global.db.data.users[userId]
        if (user) {
            if (!Number.isFinite(user.coin)) user.coin = 0
            user.coin += finalCoins
        }

        const winMsg =
            `🏆 *¡CORRECTO!* 🏆\n` +
            `━━━━━━━━━━━━━━━\n\n` +
            `🔤 Palabra: *${g.answer.toUpperCase()}*\n` +
            `📂 Categoría: ${g.catName}\n` +
            `⏱️ Tiempo usado: *${elapsed}s / ${g.totalTime}s*\n` +
            `${g.hintUsed ? '💡 Con pista\n' : ''}` +
            `🪙 Premio: *+${finalCoins} coins*\n` +
            `💰 Wallet: *${user?.coin ?? '?'}*\n` +
            `━━━━━━━━━━━━━━━\n` +
            `▸ Escribe *${usedPrefix}ordenar* para otra ronda`

        try {
            await conn.sendMessage(chatId, { text: winMsg, edit: g.msgKey })
        } catch {
            await conn.sendMessage(chatId, { text: winMsg }, { quoted: m })
        }

        delete ordenarGames[gameKey]
        return
    }

    // ══════════════════════════════════════════
    //  CREAR NUEVO JUEGO
    // ══════════════════════════════════════════
    if (ordenarGames[gameKey]) {
        return m.reply(`⏳ Ya hay un juego activo en este chat.\n📝 Escribe *${usedPrefix}ordenar stop* para cancelarlo.`)
    }

    const { catName, word } = randomWord()
    const answer   = word
    const shuffled = shuffle(normalize(word))

    const game = {
        answer,
        shuffled,
        catName,
        startedAt : Date.now(),
        totalTime : GAME_TIME,
        hintUsed  : false,
        msgKey    : null,
        _timer    : null,
        _hintTimer: null
    }

    const initMsg =
        `🔡 *ORDENA LA PALABRA* 🔡\n` +
        `━━━━━━━━━━━━━━━\n\n` +
        `🔤 Palabra desordenada:\n` +
        `*${formatShuffled(shuffled)}*\n\n` +
        `📂 Categoría: *${catName}*\n` +
        `⏱️ Tiempo: *${GAME_TIME} segundos* ⏳\n` +
        `━━━━━━━━━━━━━━━\n` +
        `📝 Escribe la palabra correctamente\n` +
        `💡 Pista: *${usedPrefix}ordenar pista*\n` +
        `🚫 Cancelar: *${usedPrefix}ordenar stop*`

    const { key: msgKey } = await conn.sendMessage(chatId, { text: initMsg }, { quoted: m })
    game.msgKey = msgKey

    ordenarGames[gameKey] = game

    // ─── Timer de pista automática ────────────
    game._hintTimer = setTimeout(async () => {
        const g = ordenarGames[gameKey]
        if (!g) return
        g.hintUsed = true
        const hintText = buildHint(g.answer, 2)
        const timeLeft = Math.max(0, HINT_AT - 1)
        const hintMsg =
            `🔡 *ORDENA LA PALABRA* 🔡\n` +
            `━━━━━━━━━━━━━━━\n\n` +
            `🔤 Palabra desordenada:\n` +
            `*${formatShuffled(g.shuffled)}*\n\n` +
            `💡 *¡Pista automática!* → *${hintText}*\n\n` +
            `📂 Categoría: *${g.catName}*\n` +
            `⏳ Tiempo restante: *${timeLeft}s*\n` +
            `━━━━━━━━━━━━━━━\n` +
            `📝 Escribe la palabra correctamente`
        try {
            await conn.sendMessage(chatId, { text: hintMsg, edit: g.msgKey })
        } catch {}
    }, (GAME_TIME - HINT_AT) * 1000)

    // ─── Timer de expiración ──────────────────
    game._timer = setTimeout(async () => {
        const g = ordenarGames[gameKey]
        if (!g) return

        const loseMsg =
            `⏰ *¡TIEMPO AGOTADO!* ⏰\n` +
            `━━━━━━━━━━━━━━━\n\n` +
            `🔤 Palabra desordenada:\n` +
            `*${formatShuffled(g.shuffled)}*\n\n` +
            `✅ La respuesta era: *${g.answer.toUpperCase()}*\n` +
            `📂 Categoría: ${g.catName}\n` +
            `━━━━━━━━━━━━━━━\n` +
            `▸ Escribe *${usedPrefix}ordenar* para otra ronda`

        try {
            await conn.sendMessage(chatId, { text: loseMsg, edit: g.msgKey })
        } catch {
            await conn.sendMessage(chatId, { text: loseMsg })
        }

        delete ordenarGames[gameKey]
    }, GAME_TIME * 1000)
}

handler.help = ['ordenar', 'ordenar pista', 'ordenar stop']
handler.tags = ['juegos']
handler.command = ['ordenar', 'ordena', 'ordenpalabra', 'wordorder']


handler.group = true

export default handler
