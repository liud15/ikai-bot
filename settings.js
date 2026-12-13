//Recuerda registrarte en https://dash.swallox.com
import { watchFile, unwatchFile } from 'fs'
import chalk from 'chalk'
import { fileURLToPath } from 'url'
import fs from 'fs'
import cheerio from 'cheerio'
import fetch from 'node-fetch'
import axios from 'axios'
import moment from 'moment-timezone'

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

//BETA: Si quiere evitar escribir el número que será bot en la consola, agregué desde aquí entonces:
//Sólo aplica para opción 2 (ser bot con código  de texto de 8 digitos)
global.botNumber = '' //Ejemplo: 5732000000

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

global.owner = [
  ['51XXXXXXXXX', 'Owner', true],
  ['000000000000000@lid', 'Owner LID', true], // LID opcional (para Baileys v7+)
  ['']
];
global.mods = []
global.suittag = ["51XXXXXXXXX"]
global.prems = [""]

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

global.vs = '2.0.0'
global.nameqr = 'IkaiBot-MD By Liu'
global.namebot = 'IkaiBot By Liu'
global.sessions = 'Sessions'
global.jadi = 'JadiBots'
global.rutaJadiBot = 'JadiBots'
global.ikaiJadibts = true

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

global.packname = '⪛✰ IkaiBot By Liu ✰⪜'
global.botname = 'IkaiBot-MD By Liu'
global.wm = 'IKAI BOT MD By Liu'
global.author = 'By Liu'
global.dev = 'By Liu'
global.textbot = 'IkaiBot-MD • By Liu'
global.etiqueta = 'Liu'

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

global.moneda = 'IkaiCoins'
global.welcom1 = '☟︎︎︎ Edita Con El Comando setwelcome'
global.welcom2 = '☟︎︎︎ Edita Con El Comando setbye'
global.banner = 'https://files.evogb.win/sbjh0c.jpg'
global.avatar = 'https://files.evogb.win/B0N0mw.jpg'

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*


// 📢 JID DE TUS CANALES DE WHATSAPP (Newsletters)
// ──────────────────────────────────────────────────────────────────────────
// Para obtener el JID de un canal:
//   1. Abre WhatsApp → entra al canal → ⋮ → Info del canal
//   2. Toca "Enlace de invitación" → copia
//   3. El JID tiene el formato: 120363xxxxxxxxxx@newsletter
// ──────────────────────────────────────────────────────────────────────────
global.canalesJid = [
  '',   // Canal 1: ej. '120363aaa000000@newsletter'
  '',   // Canal 2: ej. '120363bbb000000@newsletter'
  '',   // Canal 3: ej. '120363ccc000000@newsletter'
  // Agrega más canales aquí...
]
// Canal por defecto (para .canal post sin argumentos usará todos los de arriba)
global.canalJid = global.canalesJid[0] || ''

global.cn = 'https://whatsapp.com/channel/0029Vafoq2TFsn0kTerYC';

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

// ── SISTEMA SUB-BOTS PREMIUM ──
// Cupos máximos para subbots gratuitos (free)
// Los subbots premium NO cuentan contra este límite
global.subbotFreeSlots = 45
// Nombre que aparecerá en la vCard del owner cuando no haya cupos free
global.ownerContactName = 'Liu'
// Prefijos de países bloqueados para Sub-Bots (+7 Rusia, +212 Marruecos, +966 Arabia Saudita, +967 Yemen, +223 Malí, +249 Sudán)
global.bannedSubbotPrefixes = ['7', '212', '966', '967', '223', '249']


// ⚠️ API KEY DE VERTEX AI / GEMINI (Google Cloud - Opcional)
// Funciona con: Gemini, Lyria, Imagen, TTS
global.VERTEX_API_KEY = process.env.VERTEX_API_KEY || ''
global.GEMINI_API_KEY = process.env.GEMINI_API_KEY || ''
// ID del proyecto de Google Cloud (necesario para Lyria 2)
global.VERTEX_PROJECT_ID = process.env.VERTEX_PROJECT_ID || ''

// 🔑 API KEYS DE SCRAPERS / NVIDIA / UPLOADERS (Opcionales)
global.nvidiaApiKey = process.env.NVIDIA_API_KEY || ''
global.evogbKey = process.env.EVOGB_KEY || ''
global.evogb = global.evogbKey
global.orbitxKey = process.env.ORBITX_API_KEY || ''
global.imgbbKey = process.env.IMGBB_API_KEY || ''

// ☁️ CLOUDFLARE WORKERS AI (Opcional — Gratis: 10,000 Neurons/día)
// Obtén tu Account ID en el dashboard de Cloudflare y tu token en /profile/api-tokens
global.cfAccountId = process.env.CF_ACCOUNT_ID || ''
global.cfApiToken = process.env.CF_API_TOKEN || ''

//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

global.cheerio = cheerio
global.fs = fs
global.fetch = fetch
global.axios = axios
global.moment = moment


//*─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─⭒─ׄ─ׅ─ׄ─*

let file = fileURLToPath(import.meta.url)
unwatchFile(file)
watchFile(file, () => {
  unwatchFile(file)
  console.log(chalk.redBright("Update 'settings.js'"))
  import(`${file}?update=${Date.now()}`)
})
