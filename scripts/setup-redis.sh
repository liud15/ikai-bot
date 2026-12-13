#!/bin/bash
# ─────────────────────────────────────────────────────────────────────────────
# scripts/setup-redis.sh — Instalar y configurar Redis para ikai-bot
# Uso: bash scripts/setup-redis.sh
# Compatible con: Ubuntu 20.04 / 22.04 / 24.04 (Debian/Ubuntu based)
# ─────────────────────────────────────────────────────────────────────────────

set -e
RED='\033[0;31m'; GREEN='\033[0;32m'; YELLOW='\033[1;33m'; CYAN='\033[0;36m'; NC='\033[0m'

echo -e "${CYAN}╔══════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║       IkaiBot — Setup Redis + Node Heap      ║${NC}"
echo -e "${CYAN}╚══════════════════════════════════════════════╝${NC}"

# ── 1. Instalar Redis ─────────────────────────────────────────────────────────
if command -v redis-server &>/dev/null; then
  echo -e "${GREEN}✓ Redis ya está instalado: $(redis-server --version | head -1)${NC}"
else
  echo -e "${YELLOW}► Instalando Redis...${NC}"
  sudo apt-get update -qq
  sudo apt-get install -y redis-server
  echo -e "${GREEN}✓ Redis instalado${NC}"
fi

# ── 2. Configurar Redis (optimizado para bot) ─────────────────────────────────
REDIS_CONF="/etc/redis/redis.conf"
echo -e "${YELLOW}► Configurando Redis...${NC}"

sudo tee /etc/redis/redis-ikabot.conf > /dev/null << 'EOF'
# ikai-bot Redis config
# Máximo 1 GB de RAM para caché
maxmemory 1gb

# Política: eliminar las menos usadas cuando se llene
maxmemory-policy allkeys-lru

# Solo aceptar conexiones locales (seguridad)
bind 127.0.0.1 -::1

# Puerto estándar
port 6379

# Desactivar persistencia en disco (caché puro en RAM = más rápido)
save ""
appendonly no

# Log mínimo
loglevel warning

# Timeout de clientes inactivos (10 min)
timeout 600

# Keepalive TCP
tcp-keepalive 300
EOF

# Aplicar config extra sin romper la principal
if ! grep -q "redis-ikabot.conf" "$REDIS_CONF" 2>/dev/null; then
  echo -e "\n# ikai-bot extra config\ninclude /etc/redis/redis-ikabot.conf" | sudo tee -a "$REDIS_CONF" > /dev/null
fi

# ── 3. Iniciar y habilitar Redis ──────────────────────────────────────────────
echo -e "${YELLOW}► Activando servicio Redis...${NC}"
sudo systemctl enable redis-server
sudo systemctl restart redis-server
sleep 1

if sudo systemctl is-active --quiet redis-server; then
  echo -e "${GREEN}✓ Redis corriendo correctamente${NC}"
  redis-cli ping && echo -e "${GREEN}✓ Redis responde: PONG${NC}"
else
  echo -e "${RED}✗ Redis no pudo iniciar. Verifica: sudo journalctl -u redis-server${NC}"
  exit 1
fi

# ── 4. Instalar ioredis en el bot ─────────────────────────────────────────────
echo -e "${YELLOW}► Instalando ioredis (cliente Redis para Node.js)...${NC}"
npm install ioredis --save
echo -e "${GREEN}✓ ioredis instalado${NC}"

# ── 5. Configurar tmpfs para /tmp (si no está ya en RAM) ─────────────────────
echo -e "${YELLOW}► Verificando /tmp (tmpfs)...${NC}"
if mount | grep -q "tmpfs on /tmp"; then
  TMP_SIZE=$(df -h /tmp | tail -1 | awk '{print $2}')
  echo -e "${GREEN}✓ /tmp ya está en RAM (tmpfs) — Tamaño: ${TMP_SIZE}${NC}"
else
  echo -e "${YELLOW}  /tmp no está montado como tmpfs. Montando ahora (1 GB)...${NC}"
  sudo mount -t tmpfs -o size=1G tmpfs /tmp
  # Hacer permanente en fstab
  if ! grep -q "tmpfs /tmp" /etc/fstab; then
    echo "tmpfs /tmp tmpfs defaults,size=1G,noexec,nosuid 0 0" | sudo tee -a /etc/fstab
    echo -e "${GREEN}✓ tmpfs agregado a /etc/fstab (permanente)${NC}"
  fi
fi

# ── 6. Crear carpeta temporal del bot ─────────────────────────────────────────
mkdir -p /tmp/ikai-bot
echo -e "${GREEN}✓ /tmp/ikai-bot creado${NC}"

# ── 7. Resumen final ──────────────────────────────────────────────────────────
echo ""
echo -e "${CYAN}╔══════════════════════════════════════════════════════════╗${NC}"
echo -e "${CYAN}║                  ✅ Setup Completado                     ║${NC}"
echo -e "${CYAN}╠══════════════════════════════════════════════════════════╣${NC}"
echo -e "${CYAN}║  🔴 Redis:    $(redis-cli info server | grep redis_version | cut -d: -f2 | tr -d '\r') en 127.0.0.1:6379 (1 GB max)    ║${NC}"
echo -e "${CYAN}║  ⚡ tmpfs:    /tmp → RAM (archivos temporales en RAM)    ║${NC}"
echo -e "${CYAN}║  🟢 Node.js:  Heap 3 GB (npm start) / 4 GB (start:max)  ║${NC}"
echo -e "${CYAN}╠══════════════════════════════════════════════════════════╣${NC}"
echo -e "${CYAN}║  Reinicia el bot con: npm start                          ║${NC}"
echo -e "${CYAN}╚══════════════════════════════════════════════════════════╝${NC}"
