# IkaiBot-MD v2.0.0

Bot multifunción para WhatsApp basado en **Node.js (ESM)** y **Baileys (`^7.2.1`)**, con almacenamiento persistente en **SQLite** (con respaldos automáticos), sistema de **Sub-Bots**, juegos Gacha/RPG, descargas multimedia y panel web integrado.

---

## Requisitos previos

- **Node.js `>= 20.0.0`** (recomendado **Node 20 LTS** o **22 LTS**)
- **Git**
- **FFmpeg**, **ImageMagick** y **WebP** (para stickers, audio y video)

---

## Instalación en Servidor / VPS (Ubuntu / Debian)

```bash
# 1. Instalar dependencias del sistema (como root o con sudo)
sudo apt update && sudo apt install -y git ffmpeg imagemagick webp curl

# Instalar Node.js 20 LTS si aún no lo tienes
curl -fsSL https://deb.nodesource.com/setup_20.x | sudo -E bash -
sudo apt install -y nodejs

# 2. Clonar el repositorio
git clone https://github.com/liud15/ikai-bot.git
cd ikai-bot

# 3. Instalar dependencias de Node.js (ejecuta automáticamente patch-baileys.js)
npm install

# 4. Configurar tus datos de owner y API keys opcionales
nano settings.js

# 5. Iniciar el bot
npm start
```

> **Pterodactyl / Paneles Node.js:** apunta el archivo de arranque a `start.js` (o usa `npm start`) y establece la variable `SERVER_PORT` / `PORT` si deseas exponer el portal web de Sub-Bots.

---

## Instalación en Termux (Android)

```bash
# 1. Actualizar Termux e instalar herramientas necesarias
pkg update && pkg upgrade -y
pkg install -y nodejs-lts git ffmpeg imagemagick libwebp

# 2. Dar permiso de almacenamiento (opcional)
termux-setup-storage

# 3. Clonar el repositorio
git clone https://github.com/liud15/ikai-bot.git
cd ikai-bot

# 4. Instalar dependencias evitando descargar Chromium pesado en Android ARM64
PUPPETEER_SKIP_DOWNLOAD=true npm install

# 5. Editar tu número de owner en settings.js
nano settings.js

# 6. Iniciar el bot
# Si tu teléfono tiene poca RAM, usa arranque ligero en lugar de 4 GB:
node --expose-gc start.js
```

> **Nota sobre Termux:** Si `baileys-voip` / `node-datachannel` no encuentra binarios precompilados en tu arquitectura Android durante `npm install`, instala las herramientas de compilación (`pkg install -y python clang make cmake`) o revisa los plugins opcionales de VoIP. El resto del bot funcionará con normalidad incluso si VoIP nativo no está disponible.

---

## Configuración inicial (`settings.js`)

Antes de iniciar por primera vez, abre `settings.js` y edita:

1. **`global.owner`**: coloca tu número con código de país (sin `+`) y/o tu `@lid` (Baileys v7+).
2. **`global.botNumber`** *(opcional)*: tu número si deseas vincular directamente con código de 8 dígitos.
3. **API Keys opcionales** *(también puedes definirlas mediante variables de entorno)*:
   - `NVIDIA_API_KEY` / `NVIDIA_WAIFUS_KEY` — Comandos de IA (`.ia`, `.waifu`, narrador RPG)
   - `CF_ACCOUNT_ID` y `CF_API_TOKEN` — Generación/edición de imágenes con Cloudflare Workers AI
   - `VERTEX_API_KEY`, `VERTEX_PROJECT_ID`, `GEMINI_API_KEY` — Generación musical con Lyria (`vertex-key.json` opcional en raíz)
   - `IMGBB_API_KEY` — Subida de imágenes (fallback automático a otros servidores si no se configura)

La base de datos `src/database/database.sqlite` y las carpetas `Sessions/`, `JadiBots/`, `tmp/` y `tmp-media/` se generan automáticamente al primer arranque.

---

## Scripts útiles (`package.json`)

- `npm start` — Inicia el bot (`node --max-old-space-size=4096 --expose-gc start.js`)
- `npm run db:verify` — Verifica integridad de la base SQLite
- `npm run migrate:sqlite` — Migra una base `database.json` previa hacia SQLite
- `npm run import:chars` — Importa personajes nuevos al catálogo Gacha (`src/database/characters.json`)
