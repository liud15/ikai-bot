// ═══════════════════════════════════════════════════════════════
// 👾 DUELO PPT ARCADE EDITION — Videojuego Pixel Art en WhatsApp
//    Comando: .ppt <piedra|papel|tijera> [apuesta]
//    Usa FOAHtmlPrimitiveDemoDONOTUSE + V4.7-beta4 verification
//    Sprites en Pixel Art, barras de vida, chiptune synth 8-bit
//    Blindado contra pantallas negras en Android e iOS
//    Créditos: IKAIBOT-MD By Liu
// ═══════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'

// ─── Verificación V4.7-beta4 ─────────────────────────────────
const SIG = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YYWpmg==", 'base64')
const CERTS = [
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFN/pR5ai/7cEmAXF6S6ox8yj1uUNuxOimHQmwNiYpx5ddvf6uSpbCef5v3UrroH/H+4Erynk0ZHB6mEdWa3jqnWYGxvwPRv62CX+7ONv6PvhZ7/M597sY8c+myldk4kytqR0PcZUBBz0DwxiEjKHK4C6NaHTiA4VsgiA8QtkCZiTF12HE+jIP1arA7aeCZRkqC7Sj6f2WLdtlklL+wqVcGQuLTzlyWCwWWkMFEGe8ctP5yJyK7zTQwHeVLoH3gLy/J50Z7nbImSOkRUGAXlRhGH191+zJkHixqbU68hnOKPleS+kqDqr1Qe2OTSjSTZF08ryjW4paxMYj7n2YcpcFbE4VOuneOqXsqpY7uLe+uuKRhQy2EEUQbmq3DABvoprkQE1xvpdoblx/xJB/33KGG6MxWzW4jWVFXp6mSy/QMVvhePzeISaoy0aj17TVvWhmKlcuIYveWqoIrqkRu0RwPEb0DS+rjgdviBOJDnD/17kz+ZTk14wnu6W1PcEeR/7uZ2DJhQpfeMnhmlSSrLHUbtQB8/3L/TY5HosLV9gRDdKG6PQYrvJ74cScJkqbdkjQIvu8ZZj8x0SPzZa/gXFQwcKJ8w7cHwQmyoo8pbgo0DkyDWOYFi6JZEEy0BM8pemfkScyGN/SDTVbFXx7H0yxb7KkwsZ9U68m7FLgBjFgngfcJwd2PxW66bu2/ZLi3fGKeCNqLkf/RlSKAyZjpMSFqM5YGB1M7qIg0kV0oWaC0OfRQ4MUnGJaIU3iR7CsHFxguPOSZ0rb3RV2X2aLqReBtdVaTUZsSnfTUrnPtohdlJLMnwPFS0kXRi1VFAhB8IZxcYdI7", 'base64'),
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGGmbxUUtHjf2ZtTYDKVhgvZDASidlcno8lmrWCAGd9s72cPkdwfUN6ngvQ0n4stAaSSw9/H0d12w3b3dioqmYYVB9fxtwOSWQ3I0HEwXc0nsmpo4jALXq0/XM/YqxdbSiQNd1XqVJ2X9RwUwCycLkKlWRx5O9QDYvtYqloDB1cRqWqbHTnhPH6hX01ix41BZ9f1hFdgQHTHfn6T+uJA7+SvjAFs2DqdgDzirCVil+X3x9/PJlfpWTPTywqDH6JRRtwdITuVXj7Iz1dcMe5jogkGsNqKKSk5eRObZpBFS3zCKlsM23Tf1mRpQMt5oeKL4UXYUfcEU5c0eYuBovsNWfyFx0RDobVvFDub36NsNArHyaMQo99sSU/GhXLKHjnVtFSr8GmNMPGt3ZOz6nK4EOH8BzqJ4v4muJtx3AZKqkZFmXUgxu7CUQiJPGHh813b65yWsfWvImUSpNbnk1xAaGvv7GmroEIQmyAfBN2qBHavpytJXECuQ/huSBgzV01CVABBrbHD8aLzmvXEPF5LDgs9TAuRDy+CfPxhBX44H2Fi1rzRIcREtxZHMC2tzYt9WV5og9S6MfIE1iWt3uYtsJbsJJFtf1cX49fyDYhMWv2yPrLLWD9bLxO4Rdcj0wZfbNr4tpzQvrjVk5db1oi5mdw1iLFvRCJhNNA9657DiQi7HJzWFnvPkiQFdoFDzrOHu1+PF6BCY+ea5k2jRnzUvV2ZpQ44PIILAAYdLo4u6VKdh/9alQtbcal6lGW+eLvD5Z1nEaF7f0NtbT+ULIXBb7aoXiCGDgKorPsJRE+LeaBJ//UnV0TXADOaxeEcMndZF0GjfkzZsXXgHNXXetGsUwVteBljCsum0SMZZdhTm0xj9SbK2uxOB93AmZMLY9N3bs8Q2istedqinvEqgLYAztaQslMKVuNKC62PKtwL4sAOg/+gJaVPytuCMqSwJ0psCbgxuoYZ9IZIU3efjXTINNcP+2ZMkBBxLRsMX9bZP0BBhUrvQS7EvoM20l5PPsGTfm4shkVGYU+IWIAOwKW0T/eFW8ePeUvZdNorQCwcQbvJLT0hrQEIBferxe1hL9fnlA7M4tA+V0X1imkFhhCOvkkhbCiDDA==", 'base64')
]

function makeUUID() {
    return [8,4,4,4,12].map(n =>
        Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    ).join('-')
}

function buildHtmlData(html, footer) {
    const sections = [{
        view_model: {
            __typename: "GenAISingleLayoutViewModel",
            primitive: { __typename: "FOAHtmlPrimitiveDemoDONOTUSE", trusted_sources: [], payload: html }
        }
    }]
    if (footer) sections.push({
        view_model: { primitive: { text: footer, __typename: "GenAIMetadataTextPrimitive" }, __typename: "GenAISingleLayoutViewModel" }
    })
    return Buffer.from(JSON.stringify({ response_id: makeUUID(), sections }))
}

async function sendHtml(conn, jid, html, m, disclaimer, footer) {
    const inner = proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1,
            unifiedResponse: { data: buildHtmlData(html, footer) },
            contextInfo: {
                stanzaId: m.key?.id || '', participant: m.key?.participant || m.key?.remoteJid || '',
                quotedMessage: m.message || {}, forwardingScore: 1, isForwarded: true,
                forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
                forwardOrigin: 4, quotedType: 0
            }
        }
    })
    const full = proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {}, deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: disclaimer, botResponseId: makeUUID(),
                verificationMetadata: { proofs: [{ version: 1, useCase: 1, signature: SIG, certificateChain: CERTS }] }
            }
        },
        botForwardedMessage: {
            message: inner,
            contextInfo: { participant: m.key?.participant || m.key?.remoteJid || '', stanzaId: m.key?.id || '', quotedMessage: m.message || {} }
        }
    })
    await conn.relayMessage(jid, full, { additionalNodes: [] })
}

// ─── CONSTANTES DEL JUEGO PPT ────────────────────────────────
const MAX_BET = 100000
const MIN_BET = 10
const COOLDOWN_BASE = 10 * 1000
const COOLDOWN_STREAK = 5 * 1000
const MAX_COOLDOWN = 60 * 1000
const TAX_THRESHOLD = 50000
const TAX_RATE = 0.05
const STREAK_BONUS_MULTIPLIER = 0.1
const MAX_STREAK_BONUS = 0.5

const choices = ['piedra', 'papel', 'tijera']
const emojis = { piedra: '🪨', papel: '📄', tijera: '✂️' }

const aliases = {
    piedra: 'piedra', roca: 'piedra', rock: 'piedra', r: 'piedra',
    papel: 'papel', paper: 'papel', p: 'papel',
    tijera: 'tijera', tijeras: 'tijera', scissors: 'tijera', s: 'tijera', t: 'tijera'
}

const winPhrases = [
    '¡K.O. Magistral! Tu técnica superó a Ikai.',
    '¡Combo demoledor! Ikai cayó en la arena.',
    '¡Victoria perfecta! El trofeo es tuyo.',
    '¡Instinto de campeón! Jugada impecable.',
    '¡Crítico devastador! Ikai fuera de combate.'
]

const losePhrases = [
    'Ikai anticipó tu guardia y conectó un golpe crítico.',
    'Un error de cálculo... ¡Has sido derrotado!',
    'Ikai dominó la arena con reflejos cibernéticos.',
    'Derrota fulminante. ¡Entrena y cobra venganza!'
]

const tiePhrases = [
    '¡Fuerzas colisionadas en perfecto equilibrio!',
    '¡Choque simultáneo! Bloqueo mutuo sin daños.',
    '¡Empate técnico! Ningún guerrero cedió terreno.'
]

function pick(arr) {
    return arr[Math.floor(Math.random() * arr.length)]
}

function decide(player, bot) {
    if (player === bot) return 'tie'
    if (
        (player === 'piedra' && bot === 'tijera') ||
        (player === 'papel' && bot === 'piedra') ||
        (player === 'tijera' && bot === 'papel')
    ) return 'win'
    return 'lose'
}

function parseBetAmount(betText, userCoins) {
    if (!betText || betText === '0') return 0
    if (/^(all|todo|max)$/i.test(betText)) {
        return Math.min(userCoins, MAX_BET)
    }
    let cleaned = betText.toLowerCase().replace(/,/g, '')
    if (/^[\d.]+k$/i.test(cleaned)) {
        cleaned = String(Math.floor(parseFloat(cleaned) * 1000))
    }
    if (/^[\d.]+m$/i.test(cleaned)) {
        cleaned = String(Math.floor(parseFloat(cleaned) * 1000000))
    }
    const amount = Math.floor(Number(cleaned))
    if (!Number.isFinite(amount) || amount < 0) return -1
    return amount
}

function getStreakEmoji(streak) {
    if (streak >= 10) return '🌟👑'
    if (streak >= 7) return '💎🔥'
    if (streak >= 5) return '🔥🔥'
    if (streak >= 3) return '🔥'
    return ''
}

// ─── GENERADOR DE INTERFAZ HTML ARCADE PIXEL ART ─────────────
function buildDuelHtml(data) {
    const isFree = data.bet === 0
    return `<meta name="color-scheme" content="dark">
<style>
:root{color-scheme:dark;supported-color-schemes:dark}
*{box-sizing:border-box;margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
html,body{width:100%;background:transparent !important;color:#f1f5f9;overflow-x:hidden}
body{padding:8px 4px;display:flex;justify-content:center}

.arcade-box{
  width:100%;
  max-width:380px;
  position:relative;
  padding:12px 14px 14px;
  border:2px solid #ff0055;
  border-radius:20px;
  background:linear-gradient(165deg,#160b2b 0%,#0c0618 50%,#04020a 100%);
  box-shadow:0 14px 36px rgba(0,0,0,0.95),inset 0 1px 0 rgba(255,255,255,0.08),0 0 20px rgba(255,0,85,0.2);
}

/* TOP BAR */
.top-bar{
  display:flex;
  align-items:center;
  gap:6px;
  margin-bottom:10px;
  width:100%;
}
.hud-pill{
  height:32px;
  padding:0 10px;
  border-radius:16px;
  display:flex;
  align-items:center;
  gap:6px;
  background:rgba(22,11,43,0.85);
  border:1px solid rgba(0,255,204,0.3);
  box-shadow:inset 0 1px 3px rgba(0,0,0,0.5);
  min-width:0;
}
.bet-pill{
  flex:1 1 auto;
}
.wallet-pill{
  flex:0 0 auto;
}
.pill-label{
  font-size:9px;
  font-weight:900;
  letter-spacing:0.6px;
  color:#ff0055;
  text-transform:uppercase;
  flex-shrink:0;
  line-height:1;
}
.pill-value{
  font-size:11px;
  font-weight:700;
  color:#00ffcc;
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
  line-height:1;
}
.wallet-pill .pill-value{
  color:#ffbe0b;
  font-family:monospace;
}
.btn-mute{
  width:32px;
  height:32px;
  border-radius:50%;
  border:1px solid rgba(0,255,204,0.35);
  background:rgba(255,255,255,0.05);
  color:#00ffcc;
  font-size:13px;
  display:flex;
  align-items:center;
  justify-content:center;
  cursor:pointer;
  flex-shrink:0;
  transition:all .15s;
}
.btn-mute:active{
  transform:scale(0.92);
  background:rgba(0,255,204,0.2);
}

/* ARENA CANVAS */
.arena-area{
  position:relative;
  width:100%;
  display:flex;
  justify-content:center;
  align-items:center;
  padding:2px 0 10px;
}
.canvas-wrapper{
  position:relative;
  width:100%;
  max-width:350px;
  aspect-ratio:360/220;
  display:flex;
  justify-content:center;
  align-items:center;
  border-radius:12px;
  border:2px solid #ff0055;
  box-shadow:inset 0 0 20px rgba(0,0,0,0.95),0 0 18px rgba(255,0,85,0.35);
  overflow:hidden;
}
#duelCanvas{
  width:100%;
  height:100%;
  display:block;
  image-rendering:pixelated;
  image-rendering:crisp-edges;
}

/* STATUS & RESULT ROW */
.status-banner{
  height:48px;
  margin-bottom:8px;
  padding:0 14px;
  border-radius:12px;
  display:flex;
  align-items:center;
  justify-content:center;
  gap:10px;
  background:rgba(18,11,36,0.9);
  border:1px solid rgba(0,255,204,0.3);
  box-shadow:inset 0 1px 4px rgba(0,0,0,0.6);
  color:#e2e8f0;
  font-size:12px;
  font-weight:800;
  letter-spacing:0.5px;
}
.status-dot{
  width:8px;
  height:8px;
  border-radius:50%;
  background:#00ffcc;
  box-shadow:0 0 8px #00ffcc;
  animation:pulseDot .8s infinite alternate;
  flex-shrink:0;
}
@keyframes pulseDot{to{opacity:0.3;transform:scale(0.8)}}

.result-card{
  height:48px;
  margin-bottom:8px;
  padding:0 14px;
  border-radius:12px;
  display:flex;
  align-items:center;
  justify-content:space-between;
  gap:10px;
  background:rgba(18,11,36,0.95);
  box-shadow:0 4px 14px rgba(0,0,0,0.7);
  transition:all .3s ease;
}
.result-card.win-state{
  background:linear-gradient(90deg,rgba(0,255,204,0.2) 0%,rgba(6,76,54,0.35) 100%);
  border:1px solid #00ffcc;
  box-shadow:0 0 16px rgba(0,255,204,0.25);
}
.result-card.lose-state{
  background:linear-gradient(90deg,rgba(255,0,85,0.25) 0%,rgba(76,17,34,0.35) 100%);
  border:1px solid #ff0055;
  box-shadow:0 0 16px rgba(255,0,85,0.2);
}
.result-card.neutral-state{
  background:linear-gradient(90deg,rgba(255,190,11,0.2) 0%,rgba(74,50,15,0.35) 100%);
  border:1px solid #ffbe0b;
}

.result-left{
  display:flex;
  align-items:center;
  gap:10px;
  min-width:0;
}
.res-badge{
  display:inline-flex;
  align-items:center;
  justify-content:center;
  gap:6px;
  height:32px;
  padding:0 9px;
  border-radius:8px;
  background:#0d1b2a;
  border:1.5px solid #00ffcc;
  font-size:13px;
  font-weight:900;
  color:#00ffcc;
  box-shadow:0 2px 6px rgba(0,0,0,0.6);
  flex-shrink:0;
}
.vs-divider{
  color:#ffbe0b;
  font-size:10px;
  font-weight:900;
}
.res-info{
  display:flex;
  flex-direction:column;
  justify-content:center;
  line-height:1.15;
}
.res-title{
  font-size:13px;
  font-weight:900;
  color:#f8fafc;
  letter-spacing:0.5px;
  white-space:nowrap;
}
.res-streak{
  font-size:10px;
  font-weight:800;
  color:#ffbe0b;
  letter-spacing:0.3px;
}

.result-right{
  display:flex;
  flex-direction:column;
  align-items:flex-end;
  justify-content:center;
  line-height:1.15;
  flex-shrink:0;
}
.res-coins-lbl{
  font-size:9px;
  font-weight:800;
  letter-spacing:0.6px;
  color:#8b7ba8;
  text-transform:uppercase;
}
.res-coins{
  font-size:14px;
  font-weight:900;
  font-family:monospace;
  white-space:nowrap;
}
.res-coins.win{color:#00ffcc;text-shadow:0 0 10px rgba(0,255,204,0.5)}
.res-coins.lose{color:#ff0055;text-shadow:0 0 10px rgba(255,0,85,0.4)}
.res-coins.neutral{color:#ffbe0b}

/* REPLAY CONTROLS */
.controls-row{
  width:100%;
}
.btn-replay{
  width:100%;
  height:44px;
  border-radius:12px;
  border:1.5px solid #ffbe0b;
  background:linear-gradient(180deg,#ffbe0b 0%,#fb5607 50%,#ff0055 100%);
  box-shadow:inset 0 1px 0 rgba(255,243,176,0.6),0 4px 12px rgba(0,0,0,0.6);
  color:#fff;
  font-size:13px;
  font-weight:900;
  letter-spacing:0.8px;
  display:flex;
  align-items:center;
  justify-content:center;
  gap:7px;
  cursor:pointer;
  transition:all .15s;
  touch-action:manipulation;
  text-shadow:0 1px 2px #000;
}
.btn-replay:hover:not(:disabled){
  filter:brightness(1.15);
  box-shadow:inset 0 1px 0 #fff,0 0 14px rgba(255,190,11,0.5);
}
.btn-replay:active:not(:disabled){transform:scale(0.98)}
.btn-replay:disabled{
  opacity:0.38;
  cursor:not-allowed;
  filter:grayscale(0.85);
  box-shadow:none;
}
</style>
<div class="arcade-box" id="arcadeBox">
  <div class="top-bar">
    <div class="hud-pill bet-pill">
      <span class="pill-label">APUESTA</span>
      <span class="pill-value">${emojis[data.playerChoice]} ${data.playerChoice.toUpperCase()} · ${isFree ? 'LIBRE' : data.bet.toLocaleString() + ' 🪙'}</span>
    </div>
    <div class="hud-pill wallet-pill">
      <span class="pill-label">SALDO</span>
      <span class="pill-value">${data.userCoins.toLocaleString()}</span>
    </div>
    <button id="btnMute" class="btn-mute" title="Silenciar">🔊</button>
  </div>

  <div class="arena-area">
    <div class="canvas-wrapper">
      <canvas id="duelCanvas" width="360" height="220"></canvas>
    </div>
  </div>

  <div id="statusBanner" class="status-banner">
    <span class="status-dot"></span>
    <span id="statusText">ROUND 1 · READY... FIGHT!</span>
  </div>

  <div id="resultCard" class="result-card" style="display:none">
    <div class="result-left">
      <div id="resBadge" class="res-badge">
        <span>${emojis[data.playerChoice]}</span>
        <span class="vs-divider">VS</span>
        <span id="botEmoji">${emojis[data.botChoice]}</span>
      </div>
      <div class="res-info">
        <div class="res-title" id="resTitle">${data.result === 'win' ? '¡VICTORIA!' : data.result === 'lose' ? 'K.O. DERROTA' : '¡EMPATE!'}</div>
        ${data.streak >= 3 ? `<div class="res-streak">🔥 Racha x${data.streak}</div>` : ''}
      </div>
    </div>
    <div class="result-right">
      <div class="res-coins-lbl">BALANCE</div>
      <div id="resDelta" class="res-coins ${data.result === 'win' ? 'win' : data.result === 'lose' ? 'lose' : 'neutral'}">
        ${isFree ? (data.result === 'win' ? 'GANASTE' : data.result === 'lose' ? 'PERDISTE' : 'TABLAS') : (data.result === 'win' ? '+' + data.gain.toLocaleString() + ' 🪙' : data.result === 'lose' ? '-' + data.bet.toLocaleString() + ' 🪙' : '0 🪙')}
      </div>
    </div>
  </div>

  <div class="controls-row">
    <button id="btnReplay" class="btn-replay" disabled>
      <span>🔄</span> <span>REPETIR COMBATE</span>
    </button>
  </div>
</div>

<script>
(function(){
  var DATA = ${JSON.stringify(data)};

  var cv = document.getElementById('duelCanvas');
  var ctx = cv.getContext('2d');

  // Polyfill universal de roundRect para celulares con WebView antiguo
  if (!ctx.roundRect) {
    ctx.roundRect = function(x, y, w, h, r) {
      if (!Array.isArray(r)) r = [r || 0, r || 0, r || 0, r || 0];
      var r0 = r[0] || 0, r1 = r[1] || 0, r2 = r[2] || 0, r3 = r[3] || 0;
      this.moveTo(x + r0, y);
      this.lineTo(x + w - r1, y);
      this.arcTo(x + w, y, x + w, y + h, r1);
      this.lineTo(x + w, y + h - r2);
      this.arcTo(x + w, y + h, x, y + h, r2);
      this.lineTo(x + r3, y + h);
      this.arcTo(x, y + h, x, y, r3);
      this.lineTo(x + r0);
      this.arcTo(x, y, x + w, y, r0);
      this.closePath();
      return this;
    };
  }

  var W = 360, H = 220;
  var statusBanner = document.getElementById('statusBanner');
  var statusText = document.getElementById('statusText');
  var resultCard = document.getElementById('resultCard');
  var btnReplay = document.getElementById('btnReplay');
  var btnMute = document.getElementById('btnMute');
  var arcadeBox = document.getElementById('arcadeBox');

  // ─── CHIPTUNE 8-BIT SOUND SYNTHESIZER ──────────────────────
  var AC = null, MUTED = false;
  try { MUTED = localStorage.getItem('ppt_mute') === '1'; } catch(e){}
  if (MUTED) btnMute.textContent = '🔇';

  function ac() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){ return null; }
    }
    if (AC && AC.state === 'suspended') { try { AC.resume(); } catch(e){} }
    return AC;
  }

  function tone(f, dur, type, vol, slide, delay) {
    var a = ac(); if (!a || MUTED) return;
    try {
      var t = a.currentTime + (delay || 0);
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'square';
      o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.1, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + dur + 0.02);
    } catch(e){}
  }

  function s_tick() { tone(440, 0.06, 'square', 0.12, 880); }
  function s_dash() { tone(320, 0.12, 'sawtooth', 0.14, 120); }
  function s_hit() {
    tone(180, 0.22, 'sawtooth', 0.25, 40);
    tone(850, 0.08, 'square', 0.18, 200);
  }
  function s_ko() {
    [523, 659, 784, 1046, 1318].forEach(function(f, i){
      tone(f, 0.16, 'square', 0.15, 0, i * 0.08);
    });
  }
  function s_defeat() {
    [392, 349, 311, 261].forEach(function(f, i){
      tone(f, 0.2, 'sawtooth', 0.15, 0, i * 0.1);
    });
  }
  function s_draw() {
    tone(523, 0.15, 'triangle', 0.15);
    tone(659, 0.2, 'triangle', 0.15, 0, 0.08);
  }
  function s_click() { tone(700, 0.04, 'square', 0.08); }

  document.addEventListener('pointerdown', function(){ try { ac(); } catch(e){} }, {once: true});

  // ─── SPRITES PIXEL ART EN MATRICES (ALTA DEFINICIÓN 16-BIT) ───
  var PAL_PLAYER = {
    '0': '#050811', // contorno oscuro
    '1': '#0369a1', // sombra gi azul
    '2': '#0284c7', // azul principal gi
    '3': '#38bdf8', // brillo gi
    '4': '#00ffcc', // cinta y bandana cyan neon
    '5': '#fde047', // piel brillo
    '6': '#d97706', // piel sombra
    '7': '#ffbe0b', // cinturon dorado
    '8': '#ffffff'  // ojos y cuello kimono
  };

  var SPRITE_PLAYER_IDLE_1 = [
    "......000000......",
    ".....044444400....",
    "....04444444440...",
    "....04400000440...",
    "...0040555550400..",
    "...0440580580440..",
    "...0400555550040..",
    "....00055655000...",
    ".....00666600.....",
    "....0220880220....",
    "...022228822220...",
    "..02222288222220..",
    "..02220777702220..",
    "..02207777770220..",
    "...000111111000...",
    "....0111001110....",
    "....0110..0110....",
    "....0110..0110....",
    "...01110..01110...",
    "...00000..00000...",
    "..00550....05500..",
    "..00000....00000.."
  ];

  var SPRITE_PLAYER_IDLE_2 = [
    "......000000......",
    ".....04444440.....",
    "....04444444400...",
    "....044000004440..",
    "...0040555550440..",
    "...0440580580040..",
    "...040055555000...",
    "....0005565500....",
    ".....00666600.....",
    "....0220880220....",
    "...022228822220...",
    "..02222288222220..",
    "..02220777702220..",
    "..02207777770220..",
    "...000111111000...",
    "....0111001110....",
    "....0110..0110....",
    "...01110..01110...",
    "...01110..01110...",
    "..00000....00000..",
    "..00550....05500..",
    "..00000....00000.."
  ];

  var SPRITE_PLAYER_ATTACK = [
    "........000000....",
    ".......044444400..",
    "......04444444440.",
    "......04000004440.",
    ".....000555550400.",
    ".....04058058000..",
    "......005565500...",
    "....0000666600....",
    "..0022220880220000",
    ".02222222882222550",
    "022222222777722550",
    "022222220777700000",
    ".00000001111110...",
    ".....01111001110..",
    "....01110....0110.",
    "...01110......0110",
    "...0110........010",
    "..0000..........00",
    ".00550.........000",
    ".00000.........050",
    "...............000",
    ".................."
  ];

  var SPRITE_PLAYER_HIT = [
    "...000000.........",
    "..044444400.......",
    ".04444444440......",
    ".04400000440......",
    "00405555500.......",
    "04405005000.......",
    ".0005555500.......",
    "..00566650........",
    "...00666600.......",
    "...0220880220.....",
    "..022228822220....",
    ".02222288222220...",
    ".02220777702220...",
    "..000111111000....",
    "...0111001110.....",
    "..01110..0110.....",
    ".01110....0110....",
    ".0110......0110...",
    ".000........000...",
    "00550......00550..",
    "00000......00000..",
    ".................."
  ];

  var SPRITE_PLAYER_WIN = [
    "............0000..",
    "...........00550..",
    "...........02250..",
    "...........0220...",
    "......000000220...",
    ".....0444444020...",
    "....04444444400...",
    "....04400000440...",
    "...004058058040...",
    "...044055555000...",
    "....0005565500....",
    ".....0066660000...",
    "....022088022220..",
    "...0222288222220..",
    "..02222077770200..",
    "..022077777700....",
    "...00011111100....",
    "....0111001110....",
    "....0110..0110....",
    "...01110..01110...",
    "..00550....05500..",
    "..00000....00000.."
  ];

  var PAL_IKAI = {
    '0': '#09090b', // marco oscuro
    '1': '#27272a', // titanio oscuro
    '2': '#52525b', // blindaje medio
    '3': '#a1a1aa', // cromo brillo
    '4': '#ff0055', // visor laser rojo
    '5': '#ff6699', // brillo laser
    '6': '#fb7185', // ventilas plasma
    '7': '#fbbf24', // nucleo dorado
    '8': '#00ffcc'  // circuitos cyan
  };

  var SPRITE_IKAI_IDLE_1 = [
    "......000000......",
    ".....03333330.....",
    "....0332222330....",
    "...023222222320...",
    "...020445544020...",
    "...020555555020...",
    "...020000000020...",
    "....0221111220....",
    "...001177771100...",
    "..02211777711220..",
    ".0332116666112330.",
    ".0322111111112230.",
    ".0222088888802220.",
    "..00011111111000..",
    "....0111001110....",
    "....0221..1220....",
    "....0221..1220....",
    "....0321..1230....",
    "...00331..13300...",
    "...07770..07770...",
    "...07660..06670...",
    "....0000..0000...."
  ];

  var SPRITE_IKAI_IDLE_2 = [
    "......000000......",
    ".....03333330.....",
    "....0332222330....",
    "...023222222320...",
    "...020445544020...",
    "...020555555020...",
    "...020000000020...",
    "....0221111220....",
    "...001177771100...",
    "..02211777711220..",
    ".0332116666112330.",
    ".0322111111112230.",
    ".0222088888802220.",
    "..00011111111000..",
    "....0111001110....",
    "....0221..1220....",
    "....0321..1230....",
    "...00331..13300...",
    "...07770..07770...",
    "...07660..06670...",
    "...04440..04440...",
    "....000....000...."
  ];

  var SPRITE_IKAI_ATTACK = [
    "....000000........",
    "...03333330.......",
    "..0332222330......",
    ".023222222320.....",
    ".020445544020.....",
    ".020555555020.....",
    ".020000000020.....",
    "..0221111220......",
    "00011777711000000.",
    "022117777112233450",
    "032116666112233450",
    "02211111111000000.",
    ".00008888880......",
    "...0111111110.....",
    "...0111001110.....",
    "...0221..1220.....",
    "..0221....1220....",
    "..0321....1230....",
    ".00331....13300...",
    ".07770....07770...",
    ".07660....06670...",
    "..0000....0000...."
  ];

  var SPRITE_IKAI_HIT = [
    "........000000....",
    ".......03333330...",
    "......0332222330..",
    ".....023222222320.",
    ".....020400004020.",
    ".....020055550020.",
    ".....020000000020.",
    "......0221111220..",
    ".....001177771100.",
    "....02211777711220",
    "...033211666611233",
    "...032211111111223",
    "...022208888880222",
    "....00011111111000",
    "......0111001110..",
    ".....0221..1220...",
    "....0221....1220..",
    "...0321......1230.",
    "..00331......13300",
    "..07770......07770",
    "..07660......06670",
    "...0000......0000."
  ];

  var SPRITE_IKAI_WIN = [
    "......000000......",
    ".....03333330.....",
    "....0332222330....",
    "...023222222320...",
    "...020555555020...",
    "...020555555020...",
    "...020000000020...",
    "....0221111220....",
    "..00222222222200..",
    ".0332332222332330.",
    ".0322233223322230.",
    ".0222223333222220.",
    "..00011111111000..",
    "....0111001110....",
    "....0221..1220....",
    "....0221..1220....",
    "....0321..1230....",
    "...00331..13300...",
    "...07770..07770...",
    "...07660..06670...",
    "...04440..04440...",
    "....000....000...."
  ];

  // Armas pixeladas (16x16)
  var PAL_ROCK = {
    '1': '#0a0f1d',
    '2': '#334155',
    '3': '#64748b',
    '4': '#94a3b8',
    '5': '#e2e8f0',
    'E': '#00ffcc'
  };
  var SPRITE_ROCK = [
    ".....111111.....",
    "...1144443311...",
    "..144554433221..",
    ".1455544E332221.",
    ".14454EE3332221.",
    "1444E33333222221",
    "144E333333222221",
    "13333333E3222221",
    "1333333EE2222221",
    "133333E322222221",
    "12333E2222222221",
    ".12222222222221.",
    "..122222222221..",
    "...1122222211...",
    ".....111111.....",
    "................"
  ];

  var PAL_PAPER = {
    '1': '#1c1917',
    '2': '#b45309',
    '3': '#fef3c7',
    '4': '#fde68a',
    '5': '#ca8a04',
    'E': '#00ffcc'
  };
  var SPRITE_PAPER = [
    "....11111111....",
    "..114433334411..",
    ".12433333333421.",
    "1243333..3333421",
    "143333.EE.333341",
    "13333.EEEE.33331",
    "13333.E55E.33331",
    "13333.E55E.33331",
    "13333.EEEE.33331",
    "143333.EE.333341",
    "1243333..3333421",
    ".12433333333421.",
    "..114433334411..",
    "....11111111....",
    "................",
    "................"
  ];

  var PAL_SCISSORS = {
    '1': '#020617',
    '2': '#f8fafc',
    '3': '#cbd5e1',
    '4': '#64748b',
    '5': '#ffbe0b',
    'E': '#00ffcc'
  };
  var SPRITE_SCISSORS = [
    "11............11",
    "121..........121",
    ".121........121.",
    "..121......121..",
    "...121....121...",
    "....121..121....",
    ".....121121.....",
    "......1551......",
    ".....141141.....",
    "....141..141....",
    "...14E1..14E1...",
    "..14EE1..14EE1..",
    ".14EEE1..14EEE1.",
    ".11111....11111.",
    "................",
    "................"
  ];

  var SPRITE_MYSTERY = [
    ".....111111.....",
    "...1133333311...",
    "..133555555331..",
    ".13551111115531.",
    ".1351......1551.",
    ".1351.....15531.",
    "..11.....15531..",
    "........15531...",
    ".......15531....",
    ".......1551.....",
    "........11......",
    ".......1551.....",
    ".......1551.....",
    "........11......",
    "................",
    "................"
  ];

  function drawPixelSprite(targetCtx, map, palette, x, y, scale, flipX, energyColor) {
    var rows = map.length;
    var cols = map[0].length;
    targetCtx.save();
    targetCtx.translate(Math.floor(x), Math.floor(y));
    if (flipX) targetCtx.scale(-1, 1);
    for (var r = 0; r < rows; r++) {
      var line = map[r];
      for (var c = 0; c < cols; c++) {
        var ch = line[c];
        if (ch !== '.') {
          var color = (ch === 'E' && energyColor) ? energyColor : palette[ch];
          if (color) {
            targetCtx.fillStyle = color;
            targetCtx.fillRect((c - Math.floor(cols / 2)) * scale, (r - Math.floor(rows / 2)) * scale, scale, scale);
          }
        }
      }
    }
    targetCtx.restore();
  }

  // ─── DIBUJO DE ARENA RETRO (SYNTHWAVE 16-BIT) ───────────────
  function drawArcadeBackground(shakeX, shakeY, now) {
    ctx.save();
    ctx.translate(shakeX || 0, shakeY || 0);

    // Fondo cielo crepuscular Cyberpunk / Synthwave
    var bgGrad = ctx.createLinearGradient(0, 0, 0, 142);
    bgGrad.addColorStop(0, '#060212');
    bgGrad.addColorStop(0.5, '#18072b');
    bgGrad.addColorStop(1, '#3b0764');
    ctx.fillStyle = bgGrad;
    ctx.fillRect(0, 0, W, 142);

    // Sol Synthwave retro con bandas horizontales
    var sunX = W / 2, sunY = 96, sunR = 34;
    var sunGrad = ctx.createLinearGradient(sunX, sunY - sunR, sunX, sunY + sunR);
    sunGrad.addColorStop(0, '#ffbe0b');
    sunGrad.addColorStop(0.5, '#ff0055');
    sunGrad.addColorStop(1, '#7928ca');
    ctx.fillStyle = sunGrad;
    ctx.beginPath();
    ctx.arc(sunX, sunY, sunR, Math.PI, 0, false);
    ctx.fill();

    // Ranuras horizontales del sol estilo Outrun
    ctx.fillStyle = '#18072b';
    var sunBars = [6, 12, 19, 25, 30];
    for (var b = 0; b < sunBars.length; b++) {
      var barH = 1 + b * 0.6;
      ctx.fillRect(sunX - sunR - 2, sunY - sunBars[b], sunR * 2 + 4, barH);
    }

    // Skyline Neo-Tokyo pixel art con ventanas iluminadas
    var buildings = [
      { x: 10, w: 26, h: 42, color: '#0d041c' },
      { x: 38, w: 20, h: 58, color: '#130626' },
      { x: 60, w: 32, h: 36, color: '#0a0317' },
      { x: 94, w: 24, h: 68, color: '#14062a' },
      { x: 120, w: 18, h: 48, color: '#0f0520' },
      // Centro despejado para el sol
      { x: 222, w: 22, h: 52, color: '#0f0520' },
      { x: 246, w: 28, h: 72, color: '#14062a' },
      { x: 276, w: 20, h: 44, color: '#0a0317' },
      { x: 298, w: 26, h: 60, color: '#130626' },
      { x: 326, w: 24, h: 38, color: '#0d041c' }
    ];
    for (var i = 0; i < buildings.length; i++) {
      var bd = buildings[i];
      ctx.fillStyle = bd.color;
      ctx.fillRect(bd.x, 142 - bd.h, bd.w, bd.h);

      // Ventanas con pixel glow
      for (var wy = 142 - bd.h + 6; wy < 140; wy += 8) {
        for (var wx = bd.x + 4; wx < bd.x + bd.w - 4; wx += 6) {
          var seed = (wx * 17 + wy * 31) % 10;
          if (seed > 4) {
            ctx.fillStyle = seed > 8 ? '#00ffcc' : seed > 6 ? '#ffbe0b' : '#ff0055';
            ctx.fillRect(wx, wy, 2, 3);
          }
        }
      }
    }

    // Niebla de horizonte brillante
    var fogGrad = ctx.createLinearGradient(0, 130, 0, 145);
    fogGrad.addColorStop(0, 'rgba(255, 0, 85, 0)');
    fogGrad.addColorStop(0.7, 'rgba(255, 0, 85, 0.35)');
    fogGrad.addColorStop(1, '#ff0055');
    ctx.fillStyle = fogGrad;
    ctx.fillRect(0, 130, W, 14);

    // Línea de horizonte láser Neón
    ctx.strokeStyle = '#00ffcc';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(0, 142);
    ctx.lineTo(W, 142);
    ctx.stroke();

    // Suelo de cuadrícula Cyberpunk con perspectiva 3D
    ctx.fillStyle = '#05020c';
    ctx.fillRect(0, 143, W, H - 143);

    // Líneas de perspectiva en profundidad hacia el centro de fuga
    ctx.strokeStyle = 'rgba(0, 255, 204, 0.3)';
    ctx.lineWidth = 1;
    for (var lx = -100; lx <= W + 100; lx += 28) {
      ctx.beginPath();
      ctx.moveTo(lx, 142);
      ctx.lineTo((lx - W / 2) * 2.8 + W / 2, H);
      ctx.stroke();
    }

    // Scanlines animadas que avanzan en el suelo
    var gridOffset = ((now || 0) * 0.04) % 16;
    for (var ly = 144; ly < H; ly += 14) {
      var dynamicY = ly + (gridOffset * ((ly - 142) / (H - 142)));
      if (dynamicY < H) {
        var alpha = Math.min(0.5, ((dynamicY - 142) / (H - 142)) * 0.6);
        ctx.strokeStyle = 'rgba(255, 0, 85, ' + alpha + ')';
        ctx.beginPath();
        ctx.moveTo(0, dynamicY);
        ctx.lineTo(W, dynamicY);
        ctx.stroke();
      }
    }

    // Estrellas / partículas brillantes en el cielo
    var stars = [
      [24, 25, 2], [70, 18, 1], [150, 22, 2], [210, 15, 1],
      [290, 28, 2], [340, 19, 1], [45, 45, 1], [315, 40, 1]
    ];
    for (var s = 0; s < stars.length; s++) {
      var st = stars[s];
      ctx.fillStyle = (s % 2 === 0) ? '#00ffcc' : '#ffbe0b';
      ctx.fillRect(st[0], st[1], st[2], st[2]);
    }

    ctx.restore();
  }

  // ─── BARRAS DE VIDA SEGMENTADAS (10-BLOCK ARCADE HP) ───────
  function drawHpBars(p1Hp, cpuHp) {
    var barW = 120, barH = 12;
    var totalBlocks = 10;
    var blockGap = 2;
    var blockW = Math.floor((barW - (totalBlocks - 1) * blockGap) / totalBlocks);

    // ── P1 (Hero) ──
    ctx.fillStyle = '#00ffcc';
    ctx.font = '900 8px monospace';
    ctx.textAlign = 'left';
    ctx.fillText('P1: ' + DATA.playerName.slice(0, 10).toUpperCase(), 16, 12);

    ctx.fillStyle = 'rgba(5, 8, 17, 0.85)';
    ctx.fillRect(16, 16, barW, barH);
    ctx.strokeStyle = '#00ffcc';
    ctx.lineWidth = 1;
    ctx.strokeRect(15.5, 15.5, barW + 1, barH + 1);

    var p1Active = Math.round(p1Hp * totalBlocks);
    for (var b = 0; b < totalBlocks; b++) {
      var bx = 16 + b * (blockW + blockGap);
      if (b < p1Active) {
        ctx.fillStyle = b < 3 ? '#ff0055' : b < 6 ? '#ffbe0b' : '#00ffcc';
      } else {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.6)';
      }
      ctx.fillRect(bx, 17, blockW, barH - 2);
    }

    // ── Medallón Central VS ──
    ctx.fillStyle = '#ff0055';
    ctx.fillRect(W / 2 - 16, 8, 32, 22);
    ctx.strokeStyle = '#ffbe0b';
    ctx.lineWidth = 2;
    ctx.strokeRect(W / 2 - 16, 8, 32, 22);
    ctx.fillStyle = '#ffffff';
    ctx.font = '900 11px monospace';
    ctx.textAlign = 'center';
    ctx.fillText('VS', W / 2, 23);

    // ── CPU (Cyborg Ikai) ──
    var cpuX = W - 16 - barW;
    ctx.fillStyle = '#ff0055';
    ctx.font = '900 8px monospace';
    ctx.textAlign = 'right';
    ctx.fillText('CPU: CYBORG IKAI', W - 16, 12);

    ctx.fillStyle = 'rgba(5, 8, 17, 0.85)';
    ctx.fillRect(cpuX, 16, barW, barH);
    ctx.strokeStyle = '#ff0055';
    ctx.lineWidth = 1;
    ctx.strokeRect(cpuX - 0.5, 15.5, barW + 1, barH + 1);

    var cpuActive = Math.round(cpuHp * totalBlocks);
    for (var cb = 0; cb < totalBlocks; cb++) {
      var cbx = cpuX + barW - (cb + 1) * (blockW + blockGap) + blockGap;
      if (cb < cpuActive) {
        ctx.fillStyle = cb < 3 ? '#ff0055' : cb < 6 ? '#ffbe0b' : '#ff0055';
      } else {
        ctx.fillStyle = 'rgba(30, 41, 59, 0.6)';
      }
      ctx.fillRect(cbx, 17, blockW, barH - 2);
    }

    ctx.textAlign = 'left';
  }

  // ─── ANUNCIO EN PANTALLA ESTILO ARCADE FIGHTER ──────────────
  function drawArcadeOverlay(p, countStep) {
    ctx.save();
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';

    if (p < 0.45) {
      var words = ['¡PIEDRA!', '¡PAPEL!', '¡TIJERA!'];
      var word = words[Math.min(countStep, 2)];
      var colors = ['#00ffcc', '#ffbe0b', '#ff0055'];
      var col = colors[Math.min(countStep, 2)];

      // Sombra oscura 3D
      ctx.font = '900 16px monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText(word, W / 2 + 2, 58 + 2);

      // Texto de combate neón
      ctx.fillStyle = col;
      ctx.fillText(word, W / 2, 58);

      ctx.font = '900 8px monospace';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.7)';
      ctx.fillText('· 1 · 2 · 3 ·', W / 2, 72);
    } else if (p < 0.58) {
      ctx.font = '900 18px monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText('⚡ ¡IMPACTO! ⚡', W / 2 + 2, 58 + 2);
      ctx.fillStyle = '#ffbe0b';
      ctx.fillText('⚡ ¡IMPACTO! ⚡', W / 2, 58);
    } else {
      var msg = DATA.result === 'win' ? '★ K.O. ¡VICTORIA! ★' : DATA.result === 'lose' ? '💀 K.O. DERROTA 💀' : '⚔️ ¡EMPATE! ⚔️';
      var resCol = DATA.result === 'win' ? '#00ffcc' : DATA.result === 'lose' ? '#ff0055' : '#ffbe0b';

      ctx.font = '900 15px monospace';
      ctx.fillStyle = '#000000';
      ctx.fillText(msg, W / 2 + 2, 58 + 2);
      ctx.fillStyle = resCol;
      ctx.fillText(msg, W / 2, 58);
    }

    ctx.restore();
  }

  // ─── SISTEMA DE PARTÍCULAS PIXELADAS ───────────────────────
  var pixelParticles = [];
  var pixelRings = [];

  function spawnPixelSparks(cx, cy, color) {
    for (var i = 0; i < 48; i++) {
      var spd = 2 + Math.random() * 6;
      var ang = Math.random() * Math.PI * 2;
      pixelParticles.push({
        x: cx, y: cy,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd,
        color: color || '#ffbe0b',
        size: Math.random() > 0.5 ? 4 : 3,
        life: 1.0
      });
    }
    pixelRings.push({ x: cx, y: cy, r: 8, maxR: 64, alpha: 1.0 });
  }

  function spawnPixelConfetti() {
    var colors = ['#00ffcc', '#ff0055', '#ffbe0b', '#fff', '#38bdf8'];
    for (var i = 0; i < 60; i++) {
      var spd = 2 + Math.random() * 5;
      var ang = Math.random() * Math.PI * 2;
      pixelParticles.push({
        x: W / 2, y: H / 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 3 + Math.floor(Math.random() * 3),
        life: 1.0
      });
    }
  }

  function drawPixelFX() {
    // Ondas de choque pixeladas
    for (var i = pixelRings.length - 1; i >= 0; i--) {
      var ring = pixelRings[i];
      ring.r += 4;
      ring.alpha -= 0.06;
      if (ring.alpha <= 0) {
        pixelRings.splice(i, 1);
        continue;
      }
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 190, 11, ' + Math.max(0, ring.alpha) + ')';
      ctx.lineWidth = 3;
      ctx.strokeRect(ring.x - ring.r, ring.y - ring.r, ring.r * 2, ring.r * 2);
      ctx.restore();
    }

    // Cuadros de chispas pixeladas
    for (var p = pixelParticles.length - 1; p >= 0; p--) {
      var pt = pixelParticles[p];
      pt.x += pt.vx;
      pt.y += pt.vy;
      pt.vy += 0.14;
      pt.life -= 0.02;
      if (pt.life <= 0) {
        pixelParticles.splice(p, 1);
        continue;
      }
      ctx.fillStyle = pt.color;
      ctx.fillRect(Math.floor(pt.x), Math.floor(pt.y), pt.size, pt.size);
    }
  }

  // ─── BUCLE PRINCIPAL DE ANIMACIÓN ARCADE ────────────────────
  var isPlaying = false;

  function getWeaponMap(choice) {
    if (choice === 'piedra') return SPRITE_ROCK;
    if (choice === 'papel') return SPRITE_PAPER;
    if (choice === 'tijera') return SPRITE_SCISSORS;
    return SPRITE_MYSTERY;
  }
  function getWeaponPal(choice) {
    if (choice === 'piedra') return PAL_ROCK;
    if (choice === 'papel') return PAL_PAPER;
    if (choice === 'tijera') return PAL_SCISSORS;
    return PAL_ROCK;
  }

  function startBattle() {
    if (isPlaying) return;
    isPlaying = true;
    btnReplay.disabled = true;
    statusBanner.style.display = 'flex';
    resultCard.style.display = 'none';
    statusBanner.className = 'status-banner';
    if (statusText) statusText.textContent = 'ROUND 1 · READY... FIGHT!';
    arcadeBox.classList.add('clashing');

    var DURATION = 2800;
    var startTime = performance.now();
    var clashDone = false;
    var lastPhase = -1;

    function frame(now) {
      var elapsed = now - startTime;
      var p = Math.min(1, elapsed / DURATION);

      // Screen-shake durante el impacto del choque
      var shakeX = 0, shakeY = 0;
      if (p >= 0.58 && p < 0.72) {
        shakeX = (Math.random() - 0.5) * 8;
        shakeY = (Math.random() - 0.5) * 8;
      }

      drawArcadeBackground(shakeX, shakeY, now);

      var p1Hp = 1.0, cpuHp = 1.0;
      var p1X = 60, cpuX = 300;
      var fighterY = 122;

      var wPlayerX = 85, wCpuX = 275;
      var wPlayerY = 122, wCpuY = 122;
      var wPlayerScale = 2.4, wCpuScale = 2.4;
      var cpuChoiceShow = 'mystery';

      // Poses por defecto: respiración idle
      var idleCycle = Math.floor(now / 180) % 2;
      var pFighterSprite = idleCycle === 0 ? SPRITE_PLAYER_IDLE_1 : SPRITE_PLAYER_IDLE_2;
      var cpuFighterSprite = idleCycle === 0 ? SPRITE_IKAI_IDLE_1 : SPRITE_IKAI_IDLE_2;

      var currentStep = 0;

      // Fases de batalla
      if (p < 0.45) {
        // Fase 1: Conteo rítmico (Piedra... Papel... Tijera...)
        currentStep = Math.floor(p / 0.15);
        if (currentStep !== lastPhase) {
          lastPhase = currentStep;
          s_tick();
          var stepWord = currentStep === 0 ? 'PIEDRA' : currentStep === 1 ? 'PAPEL' : 'TIJERA';
          if (statusText) statusText.textContent = '⏳ ¡' + stepWord + '!...';
        }
        var bounce = Math.abs(Math.sin(p * Math.PI * 6)) * 10;
        fighterY -= bounce;
        wPlayerY -= bounce;
        wCpuY -= bounce;
      } else if (p < 0.58) {
        // Fase 2: Lanzamiento y embestida al centro
        currentStep = 3;
        if (lastPhase !== 3) {
          lastPhase = 3;
          s_dash();
          if (statusText) statusText.textContent = '⚔️ ¡DUELO!';
        }
        cpuChoiceShow = DATA.botChoice;
        var dashP = (p - 0.45) / 0.13;
        wPlayerX = 85 + dashP * 70;   // a X:155
        wCpuX = 275 - dashP * 70;     // a X:205
        p1X = 60 + dashP * 25;
        cpuX = 300 - dashP * 25;

        // Poses de ataque en la embestida
        pFighterSprite = SPRITE_PLAYER_ATTACK;
        cpuFighterSprite = SPRITE_IKAI_ATTACK;
      } else {
        // Fase 3: Choque e impacto K.O.
        currentStep = 4;
        cpuChoiceShow = DATA.botChoice;
        if (!clashDone) {
          clashDone = true;
          s_hit();
          spawnPixelSparks(W / 2, 122, DATA.result === 'win' ? '#00ffcc' : DATA.result === 'lose' ? '#ff0055' : '#ffbe0b');
        }

        var resP = (p - 0.58) / 0.42;

        if (DATA.result === 'win') {
          cpuHp = Math.max(0, 1.0 - resP * 1.5);
          cpuX = 300 + resP * 30;
          wCpuX = 205 + resP * 75;
          wCpuScale = Math.max(1, 2.4 - resP * 1.2);
          wPlayerX = 155 + resP * 15;
          wPlayerScale = 2.6;

          pFighterSprite = resP > 0.4 ? SPRITE_PLAYER_WIN : SPRITE_PLAYER_ATTACK;
          cpuFighterSprite = SPRITE_IKAI_HIT;
        } else if (DATA.result === 'lose') {
          p1Hp = Math.max(0, 1.0 - resP * 1.5);
          p1X = 60 - resP * 30;
          wPlayerX = 155 - resP * 75;
          wPlayerScale = Math.max(1, 2.4 - resP * 1.2);
          wCpuX = 205 - resP * 15;
          wCpuScale = 2.6;

          pFighterSprite = SPRITE_PLAYER_HIT;
          cpuFighterSprite = resP > 0.4 ? SPRITE_IKAI_WIN : SPRITE_IKAI_ATTACK;
        } else {
          // Empate
          wPlayerX = 155 - resP * 40;
          wCpuX = 205 + resP * 40;

          pFighterSprite = SPRITE_PLAYER_HIT;
          cpuFighterSprite = SPRITE_IKAI_HIT;
        }
      }

      // Dibujar Barras de vida
      drawHpBars(p1Hp, cpuHp);

      // Dibujar Anuncio de combate arcade
      drawArcadeOverlay(p, currentStep);

      // Dibujar Luchadores (escala 2.4 para alta definición de píxeles)
      drawPixelSprite(ctx, pFighterSprite, PAL_PLAYER, p1X, fighterY, 2.4, false);
      drawPixelSprite(ctx, cpuFighterSprite, PAL_IKAI, cpuX, fighterY, 2.4, true);

      // Dibujar Armas pixeladas
      var pWeaponMap = getWeaponMap(DATA.playerChoice);
      var pWeaponPal = getWeaponPal(DATA.playerChoice);
      drawPixelSprite(ctx, pWeaponMap, pWeaponPal, wPlayerX, wPlayerY, wPlayerScale, false, '#00ffcc');

      var cpuWeaponMap = getWeaponMap(cpuChoiceShow);
      var cpuWeaponPal = getWeaponPal(cpuChoiceShow);
      drawPixelSprite(ctx, cpuWeaponMap, cpuWeaponPal, wCpuX, wCpuY, wCpuScale, true, '#ff0055');

      // Dibujar Efectos
      drawPixelFX();

      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        finishBattle();
      }
    }

    requestAnimationFrame(frame);
  }

  function finishBattle() {
    isPlaying = false;
    arcadeBox.classList.remove('clashing');
    btnReplay.disabled = false;
    statusBanner.style.display = 'none';
    resultCard.style.display = 'flex';

    if (DATA.result === 'win') {
      resultCard.className = 'result-card win-state';
      s_ko();
      spawnPixelConfetti();
      var animLoop = function() {
        if (pixelParticles.length > 0) {
          drawArcadeBackground(0, 0, performance.now());
          drawHpBars(1.0, 0.0);
          drawArcadeOverlay(1.0, 4);
          drawPixelSprite(ctx, SPRITE_PLAYER_WIN, PAL_PLAYER, 80, 122, 2.4, false);
          drawPixelSprite(ctx, SPRITE_IKAI_HIT, PAL_IKAI, 310, 130, 2.4, true);
          drawPixelSprite(ctx, getWeaponMap(DATA.playerChoice), getWeaponPal(DATA.playerChoice), 170, 122, 2.6, false, '#00ffcc');
          drawPixelFX();
          requestAnimationFrame(animLoop);
        }
      };
      requestAnimationFrame(animLoop);
    } else if (DATA.result === 'lose') {
      resultCard.className = 'result-card lose-state';
      s_defeat();
      drawArcadeBackground(0, 0, 0);
      drawHpBars(0.0, 1.0);
      drawArcadeOverlay(1.0, 4);
      drawPixelSprite(ctx, SPRITE_PLAYER_HIT, PAL_PLAYER, 50, 130, 2.4, false);
      drawPixelSprite(ctx, SPRITE_IKAI_WIN, PAL_IKAI, 290, 122, 2.4, true);
      drawPixelSprite(ctx, getWeaponMap(DATA.botChoice), getWeaponPal(DATA.botChoice), 190, 122, 2.6, true, '#ff0055');
    } else {
      resultCard.className = 'result-card neutral-state';
      s_draw();
      drawArcadeBackground(0, 0, 0);
      drawHpBars(0.5, 0.5);
      drawArcadeOverlay(1.0, 4);
      drawPixelSprite(ctx, SPRITE_PLAYER_HIT, PAL_PLAYER, 60, 122, 2.4, false);
      drawPixelSprite(ctx, SPRITE_IKAI_HIT, PAL_IKAI, 300, 122, 2.4, true);
    }
  }

  btnReplay.onclick = function() {
    s_click();
    startBattle();
  };

  btnMute.onclick = function() {
    MUTED = !MUTED;
    btnMute.textContent = MUTED ? '🔇' : '🔊';
    try { localStorage.setItem('ppt_mute', MUTED ? '1' : '0'); } catch(e){}
    if (!MUTED) s_click();
  };

  // Render inicial de la arena y lanzamiento automático
  drawArcadeBackground(0, 0, 0);
  drawHpBars(1.0, 1.0);
  drawPixelSprite(ctx, SPRITE_PLAYER_IDLE_1, PAL_PLAYER, 60, 122, 2.4, false);
  drawPixelSprite(ctx, SPRITE_IKAI_IDLE_1, PAL_IKAI, 300, 122, 2.4, true);
  drawPixelSprite(ctx, getWeaponMap(DATA.playerChoice), getWeaponPal(DATA.playerChoice), 90, 122, 2.4, false, '#00ffcc');
  drawPixelSprite(ctx, SPRITE_MYSTERY, PAL_ROCK, 270, 122, 2.4, true, '#ff0055');

  setTimeout(function(){
    try { ac(); } catch(e){}
    startBattle();
  }, 400);
})();
</script>`
}

function buildHelpMenu(usedPrefix) {
    return `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 👾 *STREET PPT ARCADE — MENÚ* 👾\n\n` +
        ` ⌲ Desafía a *Ikai* en un combate de\n` +
        `    Piedra, Papel o Tijera estilo Arcade 16-Bit.\n\n` +
        ` ◈ *Cómo jugar:*\n` +
        `   ▸ *${usedPrefix}ppt piedra* — Modo libre (sin apuesta)\n` +
        `   ▸ *${usedPrefix}ppt papel 500* — Apostar 500\n` +
        `   ▸ *${usedPrefix}ppt tijera 50k* — Apostar 50,000\n` +
        `   ▸ *${usedPrefix}ppt piedra all* — Apostar todo\n` +
        `   ▸ *${usedPrefix}ppt stats* — Ver estadísticas\n\n` +
        ` ◈ *Opciones:* piedra, papel, tijera\n` +
        `    _(alias: r, p, t, rock, paper, scissors)_\n\n` +
        ` ◈ *Límites:*\n` +
        `   ▸ Mínima: *${MIN_BET.toLocaleString()} coins*\n` +
        `   ▸ Máxima: *${MAX_BET.toLocaleString()} coins*\n\n` +
        ` ◈ *Rachas:* Gana varias seguidas para bonus de hasta *+50%*\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
}

function buildStatsScreen(user, playerName) {
    const wins = user._pptWins || 0
    const losses = user._pptLosses || 0
    const ties = user._pptTies || 0
    const total = wins + losses + ties
    const winRate = total > 0 ? ((wins / total) * 100).toFixed(1) : '0.0'
    const bestStreak = user._pptBestStreak || 0
    const currentStreak = user._pptStreak || 0
    const totalEarned = user._pptTotalEarned || 0
    const totalLost = user._pptTotalLost || 0
    const net = totalEarned - totalLost

    const streakEmoji = getStreakEmoji(currentStreak)
    return `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n` +
        ` 📊 *ESTADÍSTICAS ARCADE PPT* 📊\n\n` +
        ` 👤 *${playerName}*\n\n` +
        ` ◈ *Partidas:* ${total}\n` +
        `   ▸ 🏅 Victorias: *${wins}*\n` +
        `   ▸ ❌ Derrotas: *${losses}*\n` +
        `   ▸ 🤝 Empates: *${ties}*\n` +
        `   ▸ 📈 Winrate: *${winRate}%*\n\n` +
        ` ◈ *Rachas:*\n` +
        `   ▸ Racha actual: *${currentStreak}* ${streakEmoji}\n` +
        `   ▸ Mejor racha: *${bestStreak}* 👑\n\n` +
        ` ◈ *Economía PPT:*\n` +
        `   ▸ 📥 Ganado: *+${totalEarned.toLocaleString()}* coins\n` +
        `   ▸ 📤 Perdido: *-${totalLost.toLocaleString()}* coins\n` +
        `   ▸ ${net >= 0 ? '📈' : '📉'} Neto: *${net >= 0 ? '+' : ''}${net.toLocaleString()}* coins\n` +
        `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`
}

// ─── HANDLER PRINCIPAL ───────────────────────────────────────
let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const user = global.db.data.users[userId]
    if (!user) return m.reply('❌ Error con tu cuenta. Intenta de nuevo más tarde.')
    if (!Number.isFinite(user.coin)) user.coin = 0

    // Inicializar stats
    if (!Number.isFinite(user._pptWins)) user._pptWins = 0
    if (!Number.isFinite(user._pptLosses)) user._pptLosses = 0
    if (!Number.isFinite(user._pptTies)) user._pptTies = 0
    if (!Number.isFinite(user._pptStreak)) user._pptStreak = 0
    if (!Number.isFinite(user._pptBestStreak)) user._pptBestStreak = 0
    if (!Number.isFinite(user._pptTotalEarned)) user._pptTotalEarned = 0
    if (!Number.isFinite(user._pptTotalLost)) user._pptTotalLost = 0
    if (!user._lastPpt) user._lastPpt = 0

    const input = (text || '').trim().toLowerCase()
    const playerName = (m.pushName || 'Player 1').replace(/"/g, '')

    if (!input || input === 'help' || input === 'ayuda' || input === 'menu') {
        return m.reply(buildHelpMenu(usedPrefix))
    }

    if (/^(stats?|estadisticas?|record|historial)$/i.test(input)) {
        return m.reply(buildStatsScreen(user, playerName))
    }

    const parts = input.split(/\s+/)
    const choiceRaw = parts[0]
    const betText = parts[1] || '0'

    const playerChoice = aliases[choiceRaw]
    if (!playerChoice) {
        return m.reply(
            `❌ *Opción inválida:* _${choiceRaw}_\n\n` +
            `Usa: *piedra*, *papel* o *tijera*\n` +
            `Ejemplo: *${usedPrefix}ppt piedra 1000*`
        )
    }

    // Cooldown dinámico
    const now = Date.now()
    const streak = user._pptStreak || 0
    const dynamicCooldown = Math.min(COOLDOWN_BASE + (streak * COOLDOWN_STREAK), MAX_COOLDOWN)
    const elapsed = now - user._lastPpt

    if (elapsed < dynamicCooldown) {
        const remaining = Math.ceil((dynamicCooldown - elapsed) / 1000)
        return m.reply(
            `⏳ *Cooldown activo*\n\n` +
            `⏱️ Espera *${remaining}s* para el próximo combate.\n` +
            (streak >= 3 ? `_🔥 Racha de ${streak}: cooldown aumentado_` : '')
        )
    }

    let bet = parseBetAmount(betText, user.coin)
    if (bet === -1) {
        return m.reply(`❌ Cantidad inválida: *${betText}*\nUsa un número, "all", o notación como *10k*.`)
    }

    if (bet > 0) {
        if (bet < MIN_BET) return m.reply(`⚠️ Apuesta mínima: *${MIN_BET.toLocaleString()} coins*.`)
        if (bet > MAX_BET) return m.reply(`⚠️ Apuesta máxima permitida: *${MAX_BET.toLocaleString()} coins*.`)
        if (bet > user.coin) return m.reply(`❌ No tienes suficientes coins.\n💰 Tu balance: *${user.coin.toLocaleString()}*`)
    }

    // Jugada del bot y resolución
    const botChoice = choices[Math.floor(Math.random() * 3)]
    const result = decide(playerChoice, botChoice)

    let gain = 0
    let taxPaid = 0
    let phrase = ''

    if (result === 'win') {
        user._pptWins++
        user._pptStreak++
        if (user._pptStreak > user._pptBestStreak) {
            user._pptBestStreak = user._pptStreak
        }
        phrase = pick(winPhrases)

        if (bet > 0) {
            const streakBonus = Math.min((user._pptStreak - 1) * STREAK_BONUS_MULTIPLIER, MAX_STREAK_BONUS)
            let grossGain = Math.floor(bet * (1 + streakBonus))
            if (grossGain > TAX_THRESHOLD) {
                taxPaid = Math.floor(grossGain * TAX_RATE)
                grossGain -= taxPaid
            }
            gain = grossGain
            user.coin += gain
            user._pptTotalEarned += gain
        }
    } else if (result === 'lose') {
        user._pptLosses++
        user._pptStreak = 0
        phrase = pick(losePhrases)

        if (bet > 0) {
            user.coin = Math.max(0, user.coin - bet)
            user._pptTotalLost += bet
        }
    } else {
        user._pptTies++
        phrase = pick(tiePhrases)
    }

    user._lastPpt = now

    const gameData = {
        playerChoice: playerChoice,
        botChoice: botChoice,
        result: result,
        bet: bet,
        gain: gain,
        taxPaid: taxPaid,
        userCoins: user.coin,
        streak: user._pptStreak,
        playerName: playerName,
        phrase: phrase
    }

    const html = buildDuelHtml(gameData)

    const fallbackText = `👾 *STREET PPT BATTLE* 👾\n━━━━━━━━━━━━━\n\n` +
        `👤 *${playerName}:* ${emojis[playerChoice]} ${playerChoice.toUpperCase()}\n` +
        `🤖 *Ikai Bot:* ${emojis[botChoice]} ${botChoice.toUpperCase()}\n\n` +
        `${result === 'win' ? '🏆 *¡K.O.! ¡VICTORIA!*' : result === 'lose' ? '💀 *K.O. DERROTA*' : '🤝 *¡DOUBLE K.O. EMPATE!*'}\n` +
        `_${phrase}_\n\n` +
        (bet > 0 ? (result === 'win' ? `💰 Ganancia: *+${gain.toLocaleString()} coins*\n` : result === 'lose' ? `💸 Pérdida: *-${bet.toLocaleString()} coins*\n` : `💰 Nadie pierde coins\n`) : '') +
        `🪙 Wallet: *${user.coin.toLocaleString()} coins*\n` +
        (user._pptStreak >= 3 ? `🔥 Racha: *${user._pptStreak} victorias*\n` : '') +
        `━━━━━━━━━━━━━\n📊 Record: ${user._pptWins}W / ${user._pptLosses}L / ${user._pptTies}T`

    try {
        await sendHtml(conn, m.chat, html, m,
            "👾 Street PPT Battle",
            "Arena Arcade 16-Bit · By Liu"
        )
    } catch (e) {
        console.error('Error enviando HTML interactivo de Duelo PPT:', e)
        await conn.sendMessage(m.chat, { text: fallbackText }, { quoted: m })
    }

    // Reacción opcional
    try {
        if (result === 'win') await m.react('🏆')
        else if (result === 'lose') await m.react('💀')
        else await m.react('🤝')
    } catch (e) {}
}

handler.help = ['ppt <piedra|papel|tijera> [apuesta]', 'ppt stats']
handler.tags = ['economy', 'juegos']
handler.command = ['ppt', 'rps', 'piedrapapeltijera', 'duelo']


handler.group = true

export default handler