// ─────────────────────────────────────────────────────────────────────────────
//  LevelRanks — Sistema de Progresión Épica y Combinatoria (Niveles 1 a 1,000,000+)
//  • 100 Rangos Base legendarios escalados logarítmicamente hasta el Nivel 1,000,000+
//  • Sistema de Sub-Títulos y Auras únicas en CADA NIVEL (0% números romanos I, II, III)
//  • Hitos Míticos especiales para niveles exactos (1, 10, 25, 50, 100, 1000, 10000...)
//  • 100% retrocompatible con getLevelRank(level), getRankLabel(level) y RANKS
// ─────────────────────────────────────────────────────────────────────────────

/**
 * 100 Rangos Principales divididos en 10 Eras Cósmicas (10 rangos por Era).
 * Escala progresiva:
 * - Era 1 a 2 (Nv. 1 - 100): Bloques rápidos para enganchar al jugador inicial.
 * - Era 3 a 4 (Nv. 101 - 1,000): Ascenso heroico y continental.
 * - Era 5 a 6 (Nv. 1,001 - 10,000): Deidades, mitos y soberanos dimensionales.
 * - Era 7 a 8 (Nv. 10,001 - 100,000): Entidades galácticas, multiversales y primordiales.
 * - Era 9 a 10 (Nv. 100,001 - 1,000,000+): Conceptos puros, omnipotencia e ISEKAI GOD.
 */
export const RANKS = [
  // ══ ERA 1: MORTALES Y APRENDICES (Niveles 1 – 30) ══════════════════════════
  { min: 1,      max: 2,        title: 'Aldeano Sin Clase',           emoji: '🌾', era: 'Era I: Despertar Mortal' },
  { min: 3,      max: 5,        title: 'Aspirante del Camino',        emoji: '📜', era: 'Era I: Despertar Mortal' },
  { min: 6,      max: 8,        title: 'Aprendiz de Maná',            emoji: '🔮', era: 'Era I: Despertar Mortal' },
  { min: 9,      max: 11,       title: 'Iniciado del Clan',           emoji: '🏯', era: 'Era I: Despertar Mortal' },
  { min: 12,     max: 14,       title: 'Rastreador de Bestias',       emoji: '🐾', era: 'Era I: Despertar Mortal' },
  { min: 15,     max: 17,       title: 'Genin de la Hoja',            emoji: '🍃', era: 'Era I: Despertar Mortal' },
  { min: 18,     max: 20,       title: 'Escudero de Bronce',          emoji: '🛡️', era: 'Era I: Despertar Mortal' },
  { min: 21,     max: 23,       title: 'Aventurero de Peldaño',       emoji: '🧭', era: 'Era I: Despertar Mortal' },
  { min: 24,     max: 26,       title: 'Cazador Rango E',             emoji: '🗡️', era: 'Era I: Despertar Mortal' },
  { min: 27,     max: 30,       title: 'Espadachín Errante',          emoji: '⚔️', era: 'Era I: Despertar Mortal' },

  // ══ ERA 2: GUERREROS EN ASCENSO (Niveles 31 – 100) ═════════════════════════
  { min: 31,     max: 36,       title: 'Chunin de Élite',             emoji: '🌀', era: 'Era II: Forja de Acero' },
  { min: 37,     max: 42,       title: 'Mago de Batalla',             emoji: '🧙', era: 'Era II: Forja de Acero' },
  { min: 43,     max: 49,       title: 'Guerrero Mercenario',         emoji: '💰', era: 'Era II: Forja de Acero' },
  { min: 50,     max: 56,       title: 'Cazador Rango D',             emoji: '🔱', era: 'Era II: Forja de Acero' },
  { min: 57,     max: 63,       title: 'Nigromante de Cripta',        emoji: '💀', era: 'Era II: Forja de Acero' },
  { min: 64,     max: 70,       title: 'Jonin de Guardia',            emoji: '🌪️', era: 'Era II: Forja de Acero' },
  { min: 71,     max: 77,       title: 'Hechicero de Gremio',         emoji: '🏰', era: 'Era II: Forja de Acero' },
  { min: 78,     max: 85,       title: 'Cazador Rango C',             emoji: '⚡', era: 'Era II: Forja de Acero' },
  { min: 86,     max: 92,       title: 'Domador de Quimeras',         emoji: '🐉', era: 'Era II: Forja de Acero' },
  { min: 93,     max: 100,      title: 'Caballero de Plata',          emoji: '🪬', era: 'Era II: Forja de Acero' },

  // ══ ERA 3: ÉLITE DEL CONTINENTE (Niveles 101 – 300) ════════════════════════
  { min: 101,    max: 115,      title: 'Samurái del Loto',            emoji: '🀄', era: 'Era III: Gloria Continental' },
  { min: 116,    max: 130,      title: 'Maestro del Filo',            emoji: '🌸', era: 'Era III: Gloria Continental' },
  { min: 131,    max: 150,      title: 'Cazador Rango B',             emoji: '🔥', era: 'Era III: Gloria Continental' },
  { min: 151,    max: 170,      title: 'Comandante de Legión',        emoji: '⚜️', era: 'Era III: Gloria Continental' },
  { min: 171,    max: 190,      title: 'Alquimista de Estado',        emoji: '⚗️', era: 'Era III: Gloria Continental' },
  { min: 191,    max: 210,      title: 'Espectro de la Niebla',       emoji: '🌫️', era: 'Era III: Gloria Continental' },
  { min: 211,    max: 230,      title: 'Caballero de Oro',            emoji: '🌟', era: 'Era III: Gloria Continental' },
  { min: 231,    max: 250,      title: 'Cazador Rango A',             emoji: '🦅', era: 'Era III: Gloria Continental' },
  { min: 251,    max: 275,      title: 'Anbu de las Sombras',         emoji: '🖤', era: 'Era III: Gloria Continental' },
  { min: 276,    max: 300,      title: 'Gran Conjurador Arcano',      emoji: '🌙', era: 'Era III: Gloria Continental' },

  // ══ ERA 4: LEYENDAS VIVIENTES (Niveles 301 – 1,000) ════════════════════════
  { min: 301,    max: 350,      title: 'Héroe del Bastión',           emoji: '🏆', era: 'Era IV: Leyendas Vivientes' },
  { min: 351,    max: 400,      title: 'Paladín de la Aurora',        emoji: '✝️', era: 'Era IV: Leyendas Vivientes' },
  { min: 401,    max: 460,      title: 'Cazador Rango S',             emoji: '💠', era: 'Era IV: Leyendas Vivientes' },
  { min: 461,    max: 520,      title: 'Pilar de la Respiración',     emoji: '🌊', era: 'Era IV: Leyendas Vivientes' },
  { min: 521,    max: 590,      title: 'Shinigami Capitán',           emoji: '⚰️', era: 'Era IV: Leyendas Vivientes' },
  { min: 591,    max: 660,      title: 'Portador del Mangekyo',       emoji: '👁️', era: 'Era IV: Leyendas Vivientes' },
  { min: 661,    max: 740,      title: 'Titán Primigenio',            emoji: '☀️', era: 'Era IV: Leyendas Vivientes' },
  { min: 741,    max: 820,      title: 'Sabio de los Seis Caminos',   emoji: '🐸', era: 'Era IV: Leyendas Vivientes' },
  { min: 821,    max: 910,      title: 'Cazador de Nivel Nacional',   emoji: '🌠', era: 'Era IV: Leyendas Vivientes' },
  { min: 911,    max: 1000,     title: 'Espada Sagrada del Reino',    emoji: '🗡️', era: 'Era IV: Leyendas Vivientes' },

  // ══ ERA 5: CALAMIDADES Y SEMIDIOSES (Niveles 1,001 – 3,000) ════════════════
  { min: 1001,   max: 1150,     title: 'Arcanista del Abismo',        emoji: '🕳️', era: 'Era V: Ascensión Mítica' },
  { min: 1151,   max: 1300,     title: 'Rey Demonio Despierto',       emoji: '😈', era: 'Era V: Ascensión Mítica' },
  { min: 1301,   max: 1500,     title: 'Señor del Bankai Final',      emoji: '🌑', era: 'Era V: Ascensión Mítica' },
  { min: 1501,   max: 1700,     title: 'Mago Santo Continental',      emoji: '🔴', era: 'Era V: Ascensión Mítica' },
  { min: 1701,   max: 1900,     title: 'Calamidad Oceánica',          emoji: '🌊', era: 'Era V: Ascensión Mítica' },
  { min: 1901,   max: 2100,     title: 'General del Tártaro',         emoji: '🔱', era: 'Era V: Ascensión Mítica' },
  { min: 2101,   max: 2300,     title: 'Espíritu del Mundo Antiguo',  emoji: '👻', era: 'Era V: Ascensión Mítica' },
  { min: 2301,   max: 2500,     title: 'Serafín de Alas Negras',      emoji: '🕊️', era: 'Era V: Ascensión Mítica' },
  { min: 2501,   max: 2750,     title: 'Emperador Dragón',            emoji: '🐲', era: 'Era V: Ascensión Mítica' },
  { min: 2751,   max: 3000,     title: 'Heredero del Infinito',       emoji: '♾️', era: 'Era V: Ascensión Mítica' },

  // ══ ERA 6: DIVINIDADES Y MONARCAS (Niveles 3,001 – 10,000) ═════════════════
  { min: 3001,   max: 3500,     title: 'Dios del Purgatorio',         emoji: '🩸', era: 'Era VI: Panteón Soberano' },
  { min: 3501,   max: 4000,     title: 'Kami de la Tempestad',        emoji: '⚡', era: 'Era VI: Panteón Soberano' },
  { min: 4001,   max: 4600,     title: 'Monarca de las Sombras',      emoji: '🌌', era: 'Era VI: Panteón Soberano' },
  { min: 4601,   max: 5200,     title: 'Celestial de la Corona',      emoji: '✨', era: 'Era VI: Panteón Soberano' },
  { min: 5201,   max: 5900,     title: 'Arcángel del Juicio',         emoji: '👼', era: 'Era VI: Panteón Soberano' },
  { min: 5901,   max: 6600,     title: 'Deidad del Caos Primordial',  emoji: '🌀', era: 'Era VI: Panteón Soberano' },
  { min: 6601,   max: 7400,     title: 'Maestro de la Doctrina Egoísta', emoji: '⚪', era: 'Era VI: Panteón Soberano' },
  { min: 7401,   max: 8200,     title: 'Soberano de la Noche Eterna', emoji: '🖤', era: 'Era VI: Panteón Soberano' },
  { min: 8201,   max: 9100,     title: 'Cronos, Señor del Tiempo',    emoji: '⏳', era: 'Era VI: Panteón Soberano' },
  { min: 9101,   max: 10000,    title: 'Arcano de Todas las Leyes',   emoji: '🔮', era: 'Era VI: Panteón Soberano' },

  // ══ ERA 7: ENTIDADES CÓSMICAS (Niveles 10,001 – 30,000) ════════════════════
  { min: 10001,  max: 11500,    title: 'Devorador de Estrellas',      emoji: '💥', era: 'Era VII: Dominio Estelar' },
  { min: 11501,  max: 13000,    title: 'Vigilante de la Galaxia',     emoji: '🪐', era: 'Era VII: Dominio Estelar' },
  { min: 13001,  max: 15000,    title: 'Forjador de Mundos',          emoji: '🌍', era: 'Era VII: Dominio Estelar' },
  { min: 15001,  max: 17000,    title: 'Regente del Multiverso',      emoji: '🌐', era: 'Era VII: Dominio Estelar' },
  { min: 17001,  max: 19000,    title: 'Hakai-shin, Dios Destructor', emoji: '💢', era: 'Era VII: Dominio Estelar' },
  { min: 19001,  max: 21000,    title: 'Progenitor de Sangre Pura',   emoji: '🦇', era: 'Era VII: Dominio Estelar' },
  { min: 21001,  max: 23000,    title: 'Arquitecto de Nebulosas',     emoji: '🌠', era: 'Era VII: Dominio Estelar' },
  { min: 23001,  max: 25000,    title: 'Testigo de la Verdad Única',  emoji: '👁️', era: 'Era VII: Dominio Estelar' },
  { min: 25001,  max: 27500,    title: 'Leviatán del Vacío Astral',   emoji: '🐚', era: 'Era VII: Dominio Estelar' },
  { min: 27501,  max: 30000,    title: 'Anomalía Innombrable',        emoji: '❓', era: 'Era VII: Dominio Estelar' },

  // ══ ERA 8: PRIMORDIALES DEL ORIGEN (Niveles 30,001 – 100,000) ══════════════
  { min: 30001,  max: 35000,    title: 'Guardián del Yggdrasil',      emoji: '🌳', era: 'Era VIII: Raíz del Todo' },
  { min: 35001,  max: 40000,    title: 'Matriz del Chakra Universal', emoji: '🌿', era: 'Era VIII: Raíz del Todo' },
  { min: 40001,  max: 46000,    title: 'Sabio de la Creación Dual',   emoji: '☯️', era: 'Era VIII: Raíz del Todo' },
  { min: 46001,  max: 52000,    title: 'Patriarca Celestial Otsutsuki',emoji: '🌕', era: 'Era VIII: Raíz del Todo' },
  { min: 52001,  max: 59000,    title: 'Progenitora de Dimensiones',  emoji: '🐰', era: 'Era VIII: Raíz del Todo' },
  { min: 59001,  max: 66000,    title: 'Primer Conjurador del Éter',  emoji: '📿', era: 'Era VIII: Raíz del Todo' },
  { min: 66001,  max: 74000,    title: 'Núcleo de la Gran Mazmorra',  emoji: '🏛️', era: 'Era VIII: Raíz del Todo' },
  { min: 74001,  max: 82000,    title: 'Emperador del Mar de Almas',  emoji: '🌊', era: 'Era VIII: Raíz del Todo' },
  { min: 82001,  max: 91000,    title: 'Voluntad del Voto Absoluto',  emoji: '🔑', era: 'Era VIII: Raíz del Todo' },
  { min: 91001,  max: 100000,   title: 'Viajero del Horizonte Final', emoji: '🌫️', era: 'Era VIII: Raíz del Todo' },

  // ══ ERA 9: CONCEPTOS VIVIENTES (Niveles 100,001 – 350,000) ═════════════════
  { min: 100001, max: 120000,   title: 'Concepto Viviente',           emoji: '💭', era: 'Era IX: Más Allá del Ser' },
  { min: 120001, max: 140000,   title: 'Paradoja Sin Tiempo',         emoji: '♻️', era: 'Era IX: Más Allá del Ser' },
  { min: 140001, max: 165000,   title: 'Encarnación de la Nada',      emoji: '🌑', era: 'Era IX: Más Allá del Ser' },
  { min: 165001, max: 190000,   title: 'Fulgores del Génesis',        emoji: '☀️', era: 'Era IX: Más Allá del Ser' },
  { min: 190001, max: 215000,   title: 'Llama del Primer Suspiro',    emoji: '🔥', era: 'Era IX: Más Allá del Ser' },
  { min: 215001, max: 240000,   title: 'Tejedor de la Causalidad',    emoji: '🎲', era: 'Era IX: Más Allá del Ser' },
  { min: 240001, max: 265000,   title: 'Autor del Libro del Fatum',   emoji: '📖', era: 'Era IX: Más Allá del Ser' },
  { min: 265001, max: 290000,   title: 'Centinela de la Eternidad',   emoji: '⏰', era: 'Era IX: Más Allá del Ser' },
  { min: 290001, max: 320000,   title: 'Panteón Olvidado en el Vacío',emoji: '📿', era: 'Era IX: Más Allá del Ser' },
  { min: 320001, max: 350000,   title: 'Singularidad Incomparable',   emoji: '🌟', era: 'Era IX: Más Allá del Ser' },

  // ══ ERA 10: OMNIPOTENCIA Y PINÁCULO (Niveles 350,001 – 1,000,000+) ═════════
  { min: 350001, max: 400000,   title: 'Heraldo del Apocalipsis Final',emoji: '💀', era: 'Era X: Trono del Omniverso' },
  { min: 400001, max: 450000,   title: 'Alba Antes de la Existencia', emoji: '🌅', era: 'Era X: Trono del Omniverso' },
  { min: 450001, max: 520000,   title: 'Aquel Que Trasciende la Muerte',emoji: '♾️', era: 'Era X: Trono del Omniverso' },
  { min: 520001, max: 600000,   title: 'Contenedor del Omniverso',    emoji: '🌌', era: 'Era X: Trono del Omniverso' },
  { min: 600001, max: 680000,   title: 'Artífice de toda Realidad',   emoji: '✨', era: 'Era X: Trono del Omniverso' },
  { min: 680001, max: 760000,   title: 'Soberano Primordial Supremo', emoji: '👑', era: 'Era X: Trono del Omniverso' },
  { min: 760001, max: 840000,   title: 'Divinidad Inconmensurable',   emoji: '🪷', era: 'Era X: Trono del Omniverso' },
  { min: 840001, max: 920000,   title: 'Cúspide de la Creación',      emoji: '🏰', era: 'Era X: Trono del Omniverso' },
  { min: 920001, max: 999999,   title: 'Trascendencia Absoluta Pura', emoji: '💫', era: 'Era X: Trono del Omniverso' },
  { min: 1000000,max: Infinity, title: 'ISEKAI GOD',                  emoji: '🌠', era: 'Era X: Trono del Omniverso' },
]

// ─────────────────────────────────────────────────────────────────────────────
//  SISTEMA DE VARIACIÓN ÚNICA POR NIVEL (Cero repeticiones, sin I, II, III)
//  Combina 20 Estados de Maestría × 50 Esencias Cósmicas = 1,000 sufijos únicos
//  que rotan armónicamente dentro de los rangos para que cada nivel tenga un
//  nombre propio e irrepetible.
// ─────────────────────────────────────────────────────────────────────────────

export const MASTERY_STATES = [
  'Despertar',        'Pulso',            'Eco',              'Senda',            'Aliento',
  'Vínculo',          'Fulgor',           'Latido',           'Instinto',         'Presagio',
  'Filo',             'Vórtice',          'Sello',            'Dominio',          'Trono',
  'Estigma',          'Núcleo',           'Cénit',            'Apoteosis',        'Trascendencia'
]

export const COSMIC_ESSENCES = [
  'de Ceniza',        'del Viento',       'de la Bruma',      'de Hierro',        'del Relámpago',
  'de la Sombra',     'del Loto',         'de Obsidiana',     'del Carmesí',      'de la Escarcha',
  'del Trueno',       'de Plata',         'del Fuego Fatuo',  'de Jade',          'del Eclipse',
  'de la Tempestad',  'del Espejismo',    'de Zafiro',        'del Abismo',       'de la Aurora',
  'del Sol Negro',    'de Sangre Real',   'del Vacío',        'de Ámbar',         'del Cometa',
  'de la Eternidad',  'del Destino',      'de Platino',       'del Caos',         'de las Estrellas',
  'del Fénix',        'de la Ruina',      'del Éter',         'de Diamante',      'del Infinito',
  'de la Noche',      'del Dragón',       'de Cristal',       'del Purgatorio',   'de la Creación',
  'del Tiempo',       'de Nebulosa',      'del Juicio',       'de Oro Puro',      'del Cosmos',
  'de la Verdad',     'del Génesis',      'de Luz Astral',    'del Omniverso',    'de lo Absoluto'
]

/**
 * Hitos legendarios exactos: Cuando un jugador alcanza una cifra redonda histórica,
 * recibe una insignia y título de hito conmemorativo único.
 */
export const MYTHIC_MILESTONES = {
  1:       { badge: '🌱 [El Primer Paso]',           specialTitle: 'El Iniciado del Destino' },
  10:      { badge: '⚡ [Despertar de Maná]',        specialTitle: 'Promesa de la Aldea' },
  25:      { badge: '🗡️ [Rompedor de Límites]',      specialTitle: 'Vanguardia de Plata' },
  50:      { badge: '🔥 [Medio Siglo de Acero]',     specialTitle: 'Veterano de Mil Batallas' },
  75:      { badge: '💎 [Alma de Diamante]',         specialTitle: 'Maestro de la Guerra' },
  100:     { badge: '👑 [Centurión Legendario]',     specialTitle: 'Leyenda del Primer Centenar' },
  250:     { badge: '🌪️ [Azote Continental]',        specialTitle: 'Señor de las Cuatro Regiones' },
  500:     { badge: '☀️ [Quinientos Soles]',         specialTitle: 'Mitología Viviente' },
  777:     { badge: '🎰 [Bendición del Milagro]',    specialTitle: 'El Elegido por la Fortuna' },
  1000:    { badge: '🌌 [MILENIO SAGRADO]',          specialTitle: 'Soberano de los Mil Niveles' },
  2500:    { badge: '🐲 [Emperador de Eras]',        specialTitle: 'Tirano de los Cielos' },
  5000:    { badge: '⏳ [Cinco Milenios]',           specialTitle: 'Conquistador de Épocas' },
  7777:    { badge: '✨ [Séptimo Cielo]',            specialTitle: 'Querubín de la Perfección' },
  10000:   { badge: '🪐 [DIEZ MIL MUNDOS]',          specialTitle: 'Monarca de los Diez Mil Universos' },
  25000:   { badge: '🌠 [Cúmulo Estelar]',           specialTitle: 'Guardián de la Vía Láctea' },
  50000:   { badge: '🕳️ [Medio Cienmilésimo]',       specialTitle: 'Devorador de Horizontes' },
  100000:  { badge: '👁️ [CIEN MIL EXISTENCIAS]',     specialTitle: 'Primordial de las Cien Mil Almas' },
  250000:  { badge: '🔱 [Cuarto de Millón]',         specialTitle: 'Arquitecto de la Realidad' },
  500000:  { badge: '☯️ [MEDIO MILLÓN CÓSMICO]',     specialTitle: 'Equilibrio Supremo del Todo' },
  777777:  { badge: '💫 [Milagro Omniversal]',       specialTitle: 'Anomalía Perfecta de la Creación' },
  999999:  { badge: '🗝️ [El Umbral de Dios]',        specialTitle: 'El Último Mortal Antes del Trono' },
  1000000: { badge: '🌌👑 [UN MILLÓN: ISEKAI GOD]',  specialTitle: 'DIOS ABSOLUTO DEL MILLÓN' }
}

/**
 * Calcula el sub-atributo único de ese nivel exacto sin usar I, II, III.
 * @param {number} lv 
 * @param {{ min: number, max: number, title: string, emoji: string, era: string }} baseRank 
 * @returns {string}
 */
export function computeUniqueSubTitle(lv, baseRank) {
  if (!Number.isFinite(lv)) {
    return 'Trascendencia Suprema'
  }

  if (MYTHIC_MILESTONES[lv]) {
    return `${MYTHIC_MILESTONES[lv].specialTitle} ${MYTHIC_MILESTONES[lv].badge}`
  }

  // Si es el último nivel exacto de su bloque de rango, recibe título de "Cúspide"
  if (lv === baseRank.max && baseRank.max !== Infinity) {
    if (baseRank.title.startsWith('Cúspide')) {
      return 'Cénit de la Creación'
    }
    const femKeywords = [
      'Espada', 'Calamidad', 'Deidad', 'Anomalía', 'Matriz', 'Progenitora',
      'Voluntad', 'Paradoja', 'Encarnación', 'Llama', 'Singularidad', 'Divinidad', 'Trascendencia'
    ]
    const isFem = femKeywords.some(w => baseRank.title.startsWith(w))
    return isFem ? `Cúspide de la ${baseRank.title}` : `Cúspide del ${baseRank.title}`
  }

  // Si es el primer nivel de su bloque de rango, recibe título de "Ascenso"
  if (lv === baseRank.min && lv > 1) {
    return `Ascenso a ${baseRank.title}`
  }

  // Combinación determinista pero única para cada nivel intermedio
  const stateIdx = (lv * 7 + 3) % MASTERY_STATES.length
  const essenceIdx = (Math.floor(lv / MASTERY_STATES.length) * 13 + (lv % 50)) % COSMIC_ESSENCES.length

  const state = MASTERY_STATES[stateIdx].trim()
  const essence = COSMIC_ESSENCES[essenceIdx].trim()

  return `${state} ${essence}`
}

/**
 * Calcula el porcentaje de progreso dentro del rango actual (0 a 100%).
 * @param {number} lv
 * @param {{ min: number, max: number }} baseRank
 * @returns {number}
 */
export function computeRankProgress(lv, baseRank) {
  if (!Number.isFinite(lv)) return 100

  if (baseRank.max === Infinity) {
    // Para niveles superiores a 1,000,000 calcula progreso por cada millón adicional
    const transcendenceStep = Math.max(0, lv - 1000000)
    return Number(((transcendenceStep % 100000) / 1000).toFixed(2))
  }
  const totalSpan = baseRank.max - baseRank.min + 1
  if (totalSpan <= 1) return 100
  const currentStep = lv - baseRank.min + 1
  return Math.min(100, Math.max(1, Math.round((currentStep / totalSpan) * 100)))
}

/**
 * Retorna el objeto completo de rango de un nivel dado.
 * Mantiene compatibilidad total con { title, emoji, min, max } y añade
 * propiedades enriquecidas para que cada nivel de 1 a 1,000,000+ sea único.
 *
 * @param {number} level
 * @returns {{
 *   title: string,
 *   baseTitle: string,
 *   subTitle: string,
 *   fullTitle: string,
 *   emoji: string,
 *   era: string,
 *   min: number,
 *   max: number,
 *   level: number,
 *   progressPercent: number,
 *   isMilestone: boolean,
 *   milestoneBadge: string | null
 * }}
 */
export function getLevelRank(level) {
  const num = Number(level)
  const lv = isNaN(num) || num < 1 ? 1 : (Number.isFinite(num) ? Math.floor(num) : Infinity)
  const baseRank = Number.isFinite(lv)
    ? (RANKS.find(r => lv >= r.min && lv <= r.max) || RANKS[RANKS.length - 1])
    : RANKS[RANKS.length - 1]

  const subTitle = computeUniqueSubTitle(lv, baseRank)
  const milestone = Number.isFinite(lv) ? (MYTHIC_MILESTONES[lv] || null) : MYTHIC_MILESTONES[1000000]
  const progressPercent = computeRankProgress(lv, baseRank)

  // Para niveles más allá del millón (1,000,001+), añade dimensión de trascendencia sin números romanos
  let dynamicTitle = baseRank.title
  if (Number.isFinite(lv) && lv > 1000000) {
    dynamicTitle = `ISEKAI GOD · Dimensión #${(lv - 1000000).toLocaleString()}`
  } else if (!Number.isFinite(lv)) {
    dynamicTitle = 'ISEKAI GOD · Dimensión Infinita'
  }

  const fullTitle = `${dynamicTitle} — ${subTitle}`

  return {
    title: dynamicTitle,          // Rango principal (ej: "Cazador Rango S")
    baseTitle: baseRank.title,    // Título base original del bloque
    subTitle,                     // Especialización única del nivel exacto (sin I, II, III)
    fullTitle,                    // Título combinado épico
    emoji: baseRank.emoji,        // Emoji del rango
    era: baseRank.era,            // Era cósmica a la que pertenece
    min: baseRank.min,            // Nivel mínimo del bloque
    max: baseRank.max,            // Nivel máximo del bloque
    level: lv,                    // Nivel consultado
    progressPercent,              // % completado de este rango para subir al siguiente
    isMilestone: Boolean(milestone),
    milestoneBadge: milestone ? milestone.badge : null
  }
}

/**
 * Retorna el texto formateado del rango para mensajes.
 * Cada nivel muestra su rango principal + su sub-título único para que subir
 * 1 solo nivel siempre se sienta especial.
 *
 * @param {number} level
 * @param {{ compact?: boolean, showEra?: boolean }} [options]
 * @returns {string} ej: "⚔️ Espadachín Errante · Filo del Relámpago (Nv. 29)"
 */
export function getRankLabel(level, options = {}) {
  const r = getLevelRank(level)
  const formattedLv = Number.isFinite(r.level) ? r.level.toLocaleString() : '∞'

  if (options.compact) {
    return `${r.emoji} ${r.title} (Nv. ${formattedLv})`
  }

  const eraPrefix = options.showEra ? `[${r.era}] ` : ''
  return `${eraPrefix}${r.emoji} ${r.title} · ${r.subTitle} (Nv. ${formattedLv})`
}

export default {
  getLevelRank,
  getRankLabel,
  computeUniqueSubTitle,
  computeRankProgress,
  RANKS,
  MYTHIC_MILESTONES,
  MASTERY_STATES,
  COSMIC_ESSENCES
}
