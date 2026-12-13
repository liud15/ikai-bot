// ═══════════════════════════════════════════════════════════════
// 🎰 RULETA EUROPEA — Casino interactivo con animación HTML5
//    Comando: .ruleta <tipo> <apuesta>
//    Usa FOAHtmlPrimitiveDemoDONOTUSE + V4.7-beta4 verification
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

// ─── LÓGICA DEL JUEGO DE RULETA ─────────────────────────────
const REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36]
const BLACKS = [2, 4, 6, 8, 10, 11, 13, 15, 17, 20, 22, 24, 26, 28, 29, 31, 33, 35]

function parseAmount(input, max) {
    if (!input) return 0
    if (/^(all|todo)$/i.test(input)) return max
    const n = Number(input)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

function getColor(num) {
    if (num === 0) return '🟢'
    if (REDS.includes(num)) return '🔴'
    return '⚫'
}

function getColorName(num) {
    if (num === 0) return 'verde'
    if (REDS.includes(num)) return 'rojo'
    return 'negro'
}

// ─── GENERADOR DE INTERFAZ HTML ANIMADA ──────────────────────
function buildRouletteHtml(data) {
    return `<meta name="color-scheme" content="dark">
<style>
:root{color-scheme:dark;supported-color-schemes:dark}
*{box-sizing:border-box;margin:0;padding:0;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
html,body{width:100%;background:transparent;color:#f1f5f9;overflow-x:hidden}
body{padding:8px 4px;display:flex;justify-content:center}

.casino-box{
  width:100%;
  max-width:380px;
  position:relative;
  padding:12px 14px 14px;
  border:1.5px solid rgba(212,175,55,0.45);
  border-radius:20px;
  background:linear-gradient(160deg,#150f26 0%,#0c0818 50%,#05040a 100%);
  box-shadow:0 14px 36px rgba(0,0,0,0.9),inset 0 1px 0 rgba(255,255,255,0.08),0 0 20px rgba(212,175,55,0.08);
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
  background:rgba(20,16,36,0.85);
  border:1px solid rgba(212,175,55,0.3);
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
  font-weight:800;
  letter-spacing:0.6px;
  color:#a78bfa;
  text-transform:uppercase;
  flex-shrink:0;
  line-height:1;
}
.pill-value{
  font-size:11px;
  font-weight:700;
  color:#fef08a;
  white-space:nowrap;
  overflow:hidden;
  text-overflow:ellipsis;
  line-height:1;
}
.wallet-pill .pill-value{
  color:#38bdf8;
  font-family:monospace;
}
.btn-mute{
  width:32px;
  height:32px;
  border-radius:50%;
  border:1px solid rgba(212,175,55,0.35);
  background:rgba(255,255,255,0.05);
  color:#fef08a;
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
  background:rgba(212,175,55,0.2);
}

/* WHEEL CANVAS */
.wheel-area{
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
  max-width:310px;
  aspect-ratio:1/1;
  display:flex;
  justify-content:center;
  align-items:center;
  border-radius:50%;
  box-shadow:0 14px 34px rgba(0,0,0,0.95),0 0 20px rgba(212,175,55,0.15);
}
#wheelCanvas{
  width:100%;
  height:100%;
  display:block;
  border-radius:50%;
}
.pointer-indicator{
  position:absolute;
  top:-2px;
  left:50%;
  transform:translateX(-50%);
  width:22px;
  height:28px;
  z-index:10;
  pointer-events:none;
  filter:drop-shadow(0 3px 6px rgba(0,0,0,0.95));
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
  background:rgba(18,14,36,0.9);
  border:1px solid rgba(212,175,55,0.25);
  box-shadow:inset 0 1px 4px rgba(0,0,0,0.6);
  color:#cbd5e1;
  font-size:13px;
  font-weight:600;
  letter-spacing:0.3px;
}
.status-dot{
  width:8px;
  height:8px;
  border-radius:50%;
  background:#f59e0b;
  box-shadow:0 0 8px #f59e0b;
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
  background:rgba(18,14,36,0.95);
  box-shadow:0 4px 14px rgba(0,0,0,0.7);
  transition:all .3s ease;
}
.result-card.win-state{
  background:linear-gradient(90deg,rgba(5,150,105,0.3) 0%,rgba(16,185,129,0.15) 100%);
  border:1px solid #10b981;
  box-shadow:0 0 16px rgba(16,185,129,0.25);
}
.result-card.lose-state{
  background:linear-gradient(90deg,rgba(220,38,38,0.25) 0%,rgba(239,68,68,0.1) 100%);
  border:1px solid #ef4444;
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
  gap:5px;
  height:32px;
  padding:0 9px;
  border-radius:8px;
  font-size:14px;
  font-weight:900;
  color:#fff;
  letter-spacing:0.5px;
  box-shadow:0 2px 6px rgba(0,0,0,0.6);
  flex-shrink:0;
}
.res-rojo{background:linear-gradient(180deg,#ef4444,#991b1b);border:1px solid #f87171}
.res-negro{background:linear-gradient(180deg,#3f3f46,#18181b);border:1px solid #71717a}
.res-verde{background:linear-gradient(180deg,#10b981,#065f46);border:1px solid #34d399}

.res-info{
  display:flex;
  flex-direction:column;
  justify-content:center;
  line-height:1.15;
}
.res-color-text{
  font-size:9px;
  font-weight:800;
  letter-spacing:0.8px;
  color:#94a3b8;
  text-transform:uppercase;
}
.res-title{
  font-size:13px;
  font-weight:800;
  color:#f8fafc;
  letter-spacing:0.3px;
  white-space:nowrap;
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
  color:#94a3b8;
  text-transform:uppercase;
}
.res-coins{
  font-size:14px;
  font-weight:900;
  font-family:monospace;
  white-space:nowrap;
}
.res-coins.win{color:#34d399;text-shadow:0 0 10px rgba(52,211,153,0.5)}
.res-coins.lose{color:#f87171}

/* REPLAY CONTROLS */
.controls-row{
  width:100%;
}
.btn-replay{
  width:100%;
  height:44px;
  border-radius:12px;
  border:1px solid rgba(212,175,55,0.45);
  background:linear-gradient(180deg,#d97706 0%,#b45309 50%,#78350f 100%);
  box-shadow:inset 0 1px 0 rgba(254,240,138,0.4),0 4px 10px rgba(0,0,0,0.6);
  color:#fffbeb;
  font-size:13px;
  font-weight:800;
  letter-spacing:0.8px;
  display:flex;
  align-items:center;
  justify-content:center;
  gap:7px;
  cursor:pointer;
  transition:all .15s;
  touch-action:manipulation;
}
.btn-replay:hover:not(:disabled){
  background:linear-gradient(180deg,#f59e0b 0%,#d97706 50%,#92400e 100%);
  box-shadow:inset 0 1px 0 rgba(254,240,138,0.6),0 0 14px rgba(245,158,11,0.4);
}
.btn-replay:active:not(:disabled){transform:scale(0.98)}
.btn-replay:disabled{
  opacity:0.38;
  cursor:not-allowed;
  filter:grayscale(0.85);
  box-shadow:none;
}
</style>
<div class="casino-box" id="casinoBox">
  <div class="top-bar">
    <div class="hud-pill bet-pill">
      <span class="pill-label">APUESTA</span>
      <span class="pill-value">${data.betLabel} · ${data.amount} 🪙</span>
    </div>
    <div class="hud-pill wallet-pill">
      <span class="pill-label">SALDO</span>
      <span class="pill-value">${data.userCoins.toLocaleString()}</span>
    </div>
    <button id="btnMute" class="btn-mute" title="Silenciar">🔊</button>
  </div>

  <div class="wheel-area">
    <div class="canvas-wrapper">
      <canvas id="wheelCanvas" width="360" height="360"></canvas>
      <svg class="pointer-indicator" viewBox="0 0 24 30">
        <polygon points="12,28 2,4 22,4" fill="#d4af37" stroke="#684f12" stroke-width="2"/>
        <polygon points="12,22 5,6 19,6" fill="#fef08a"/>
        <circle cx="12" cy="10" r="3.5" fill="#ef4444"/>
      </svg>
    </div>
  </div>

  <div id="statusBanner" class="status-banner">
    <span class="status-dot"></span>
    <span id="statusText">Girando la ruleta...</span>
  </div>

  <div id="resultCard" class="result-card" style="display:none">
    <div class="result-left">
      <div id="resBadge" class="res-badge"></div>
      <div class="res-info">
        <div class="res-color-text" id="resColorText"></div>
        <div class="res-title" id="resTitle"></div>
      </div>
    </div>
    <div class="result-right">
      <div class="res-coins-lbl">BALANCE</div>
      <div id="resCoins" class="res-coins"></div>
    </div>
  </div>

  <div class="controls-row">
    <button id="btnReplay" class="btn-replay" disabled>
      <span>🔄</span> <span>REPETIR APUESTA</span>
    </button>
  </div>
</div>

<script>
(function(){
  var DATA = ${JSON.stringify(data)};

  var WHEEL_NUMBERS = [0, 32, 15, 19, 4, 21, 2, 25, 17, 34, 6, 27, 13, 36, 11, 30, 8, 23, 10, 5, 24, 16, 33, 1, 20, 14, 31, 9, 22, 18, 29, 7, 28, 12, 35, 3, 26];
  var REDS = [1, 3, 5, 7, 9, 12, 14, 16, 18, 19, 21, 23, 25, 27, 30, 32, 34, 36];
  var arc = (Math.PI * 2) / 37;
  var POINTER = -Math.PI / 2;

  var cv = document.getElementById('wheelCanvas');
  var ctx = cv.getContext('2d');
  var cx = 180, cy = 180;

  var statusBanner = document.getElementById('statusBanner');
  var resultCard = document.getElementById('resultCard');
  var resBadge = document.getElementById('resBadge');
  var resColorText = document.getElementById('resColorText');
  var resTitle = document.getElementById('resTitle');
  var resCoins = document.getElementById('resCoins');
  var btnReplay = document.getElementById('btnReplay');
  var btnMute = document.getElementById('btnMute');
  var casinoBox = document.getElementById('casinoBox');

  var AC = null, MUTED = false;
  try { MUTED = localStorage.getItem('rlt_mute') === '1'; } catch(e){}
  if (MUTED) btnMute.textContent = '🔇';

  function ac() {
    if (!AC) {
      try { AC = new (window.AudioContext || window.webkitAudioContext)(); } catch(e){ return null; }
    }
    if (AC.state === 'suspended') { try { AC.resume(); } catch(e){} }
    return AC;
  }
  function tone(f, dur, type, vol, delay, slide) {
    var a = ac(); if (!a || MUTED) return;
    try {
      var t = a.currentTime + (delay || 0);
      var o = a.createOscillator(), g = a.createGain();
      o.type = type || 'sine';
      o.frequency.setValueAtTime(f, t);
      if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
      g.gain.setValueAtTime(vol || 0.08, t);
      g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(a.destination);
      o.start(t); o.stop(t + dur + 0.03);
    } catch(e){}
  }

  function sndTick() { tone(820 + Math.random() * 150, 0.02, 'triangle', 0.07); }
  function sndBounce() { tone(320 + Math.random() * 80, 0.04, 'square', 0.1); }
  function sndWin() {
    [523, 659, 784, 1046].forEach(function(f, i){ tone(f, 0.18, 'triangle', 0.14, i * 0.09); });
  }
  function sndJackpot() {
    [523, 659, 784, 1046, 1318, 1568].forEach(function(f, i){
      tone(f, 0.2, 'square', 0.12, i * 0.1);
      tone(f/2, 0.2, 'triangle', 0.08, i * 0.1);
    });
  }
  function sndLose() {
    tone(260, 0.22, 'sawtooth', 0.08);
    tone(180, 0.32, 'sawtooth', 0.08, 0.18);
  }
  function sndClick() { tone(600, 0.04, 'square', 0.08); }

  document.addEventListener('pointerdown', function(){ ac(); }, {once: true});

  function easeOutQuart(x) { return 1 - Math.pow(1 - x, 4); }
  function easeOutCubic(x) { return 1 - Math.pow(1 - x, 3); }

  var currentWheelAngle = 0;
  var isSpinning = false;
  var particles = [];

  function drawWheel(angle, ball) {
    ctx.clearRect(0, 0, 360, 360);

    // 1. Mahogany outer rim
    var gradWood = ctx.createRadialGradient(cx, cy, 140, cx, cy, 178);
    gradWood.addColorStop(0, '#2d1108');
    gradWood.addColorStop(0.5, '#4a1e10');
    gradWood.addColorStop(1, '#1a0703');
    ctx.beginPath();
    ctx.arc(cx, cy, 177, 0, Math.PI * 2);
    ctx.fillStyle = gradWood;
    ctx.fill();

    // Outer gold trim
    ctx.beginPath();
    ctx.arc(cx, cy, 177, 0, Math.PI * 2);
    ctx.strokeStyle = '#c5a059';
    ctx.lineWidth = 4;
    ctx.stroke();

    // 2. Brass track ring
    var gradBrass = ctx.createRadialGradient(cx, cy, 138, cx, cy, 168);
    gradBrass.addColorStop(0, '#785b24');
    gradBrass.addColorStop(0.5, '#e4c478');
    gradBrass.addColorStop(1, '#8c6b2d');
    ctx.beginPath();
    ctx.arc(cx, cy, 168, 0, Math.PI * 2);
    ctx.lineWidth = 5;
    ctx.strokeStyle = gradBrass;
    ctx.stroke();

    // Ball track surface (dark sunken groove)
    ctx.beginPath();
    ctx.arc(cx, cy, 153, 0, Math.PI * 2);
    ctx.lineWidth = 14;
    ctx.strokeStyle = '#111714';
    ctx.stroke();

    // 8 Diamond deflectors around ball track
    for (var d = 0; d < 8; d++) {
      var dAng = (d * Math.PI) / 4;
      var dx = cx + Math.cos(dAng) * 145;
      var dy = cy + Math.sin(dAng) * 145;
      ctx.save();
      ctx.translate(dx, dy);
      ctx.rotate(dAng + Math.PI / 4);
      ctx.fillStyle = '#fceea7';
      ctx.fillRect(-2.5, -2.5, 5, 5);
      ctx.restore();
    }

    // 3. Number pockets
    var R_OUT = 140, R_IN = 88;
    for (var i = 0; i < 37; i++) {
      var num = WHEEL_NUMBERS[i];
      var sAng = angle + i * arc - arc / 2;
      var eAng = angle + i * arc + arc / 2;

      ctx.beginPath();
      ctx.arc(cx, cy, R_OUT, sAng, eAng);
      ctx.arc(cx, cy, R_IN, eAng, sAng, true);
      ctx.closePath();

      var color = (num === 0) ? '#059669' : REDS.includes(num) ? '#dc2626' : '#18181b';
      ctx.fillStyle = color;
      ctx.fill();

      // Divider fret line
      ctx.strokeStyle = '#d4af37';
      ctx.lineWidth = 1.2;
      ctx.stroke();

      // Number text
      var midAng = angle + i * arc;
      var tx = cx + Math.cos(midAng) * 114;
      var ty = cy + Math.sin(midAng) * 114;
      ctx.save();
      ctx.translate(tx, ty);
      ctx.rotate(midAng + Math.PI / 2);
      ctx.fillStyle = '#ffffff';
      ctx.font = 'bold 11px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(num.toString(), 0, 0);
      ctx.restore();
    }

    // 4. Inner metal bowl & cone
    var gradCone = ctx.createRadialGradient(cx, cy, 15, cx, cy, 88);
    gradCone.addColorStop(0, '#fef08a');
    gradCone.addColorStop(0.3, '#d4af37');
    gradCone.addColorStop(0.8, '#594411');
    gradCone.addColorStop(1, '#2d1f05');
    ctx.beginPath();
    ctx.arc(cx, cy, 88, 0, Math.PI * 2);
    ctx.fillStyle = gradCone;
    ctx.fill();
    ctx.strokeStyle = '#fceea7';
    ctx.lineWidth = 2;
    ctx.stroke();

    // 5. Turret handles / cross
    ctx.save();
    ctx.translate(cx, cy);
    ctx.rotate(angle);
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 3.5;
    for (var h = 0; h < 4; h++) {
      ctx.beginPath();
      ctx.moveTo(0, 0);
      ctx.lineTo(52, 0);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(52, 0, 4.5, 0, Math.PI * 2);
      ctx.fillStyle = '#ffffff';
      ctx.fill();
      ctx.strokeStyle = '#b4943e';
      ctx.stroke();
      ctx.rotate(Math.PI / 2);
    }
    // Center cap dome
    var gradCap = ctx.createRadialGradient(cx - 184, cy - 184, 2, cx - 180, cy - 180, 16);
    gradCap.addColorStop(0, '#ffffff');
    gradCap.addColorStop(0.4, '#fef08a');
    gradCap.addColorStop(0.8, '#d4af37');
    gradCap.addColorStop(1, '#453209');
    ctx.beginPath();
    ctx.arc(0, 0, 16, 0, Math.PI * 2);
    ctx.fillStyle = gradCap;
    ctx.fill();
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 1;
    ctx.stroke();
    ctx.restore();

    // 6. Draw Ball if present
    if (ball) {
      var bx = cx + Math.cos(ball.angle) * ball.r;
      var by = cy + Math.sin(ball.angle) * ball.r;

      // Ball shadow
      ctx.beginPath();
      ctx.arc(bx + 1.5, by + 2, 5, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0,0,0,0.55)';
      ctx.fill();

      // Ball sphere
      var gradBall = ctx.createRadialGradient(bx - 1.5, by - 1.8, 0.8, bx, by, 5.5);
      gradBall.addColorStop(0, '#ffffff');
      gradBall.addColorStop(0.3, '#f5f5f4');
      gradBall.addColorStop(0.8, '#d6d3d1');
      gradBall.addColorStop(1, '#78716c');
      ctx.beginPath();
      ctx.arc(bx, by, 5, 0, Math.PI * 2);
      ctx.fillStyle = gradBall;
      ctx.fill();
      ctx.strokeStyle = '#a8a29e';
      ctx.lineWidth = 0.5;
      ctx.stroke();
    }

    // 7. Confetti particles
    if (particles.length > 0) {
      for (var p = particles.length - 1; p >= 0; p--) {
        var part = particles[p];
        part.x += part.vx;
        part.y += part.vy;
        part.vy += 0.15; // gravity
        part.life -= 0.015;
        if (part.life <= 0) {
          particles.splice(p, 1);
          continue;
        }
        ctx.save();
        ctx.globalAlpha = Math.max(0, part.life);
        ctx.fillStyle = part.color;
        ctx.beginPath();
        ctx.arc(part.x, part.y, part.size, 0, Math.PI * 2);
        ctx.fill();
        ctx.restore();
      }
    }
  }

  function spawnConfetti() {
    var colors = ['#fceea7', '#34d399', '#f87171', '#60a5fa', '#ffffff', '#fbbf24'];
    for (var i = 0; i < 60; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 2 + Math.random() * 6;
      particles.push({
        x: cx,
        y: cy - 40,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 2 + Math.random() * 3.5,
        life: 1.0
      });
    }
  }

  function startSpin() {
    if (isSpinning) return;
    isSpinning = true;
    btnReplay.disabled = true;
    statusBanner.style.display = 'flex';
    resultCard.style.display = 'none';
    casinoBox.classList.add('spinning');

    var targetIndex = WHEEL_NUMBERS.indexOf(DATA.targetNum);
    var baseTarget = (POINTER - targetIndex * arc) % (Math.PI * 2);
    if (baseTarget < 0) baseTarget += Math.PI * 2;

    var curMod = currentWheelAngle % (Math.PI * 2);
    var delta = (baseTarget - curMod) % (Math.PI * 2);
    if (delta < 0) delta += Math.PI * 2;

    var totalRotations = Math.PI * 2 * 5 + delta;
    var startWheel = currentWheelAngle;
    var targetWheel = startWheel + totalRotations;

    // Ball parameters
    var R_TRACK = 153;
    var R_POCKET = 114;
    var dropProgThreshold = 0.82;

    var wheelAtDrop = startWheel + (targetWheel - startWheel) * easeOutQuart(dropProgThreshold);
    var pocketAtDrop = wheelAtDrop + targetIndex * arc;
    var startBallAngle = pocketAtDrop + Math.PI * 2 * 6; // 6 spins backwards

    var DURATION = 3800;
    var startTime = performance.now();
    var lastTickAngle = startBallAngle;
    var bounced = false;

    function frame(now) {
      var elapsed = now - startTime;
      var p = Math.min(1, elapsed / DURATION);

      // Wheel angle
      var wheelP = easeOutQuart(p);
      var wAngle = startWheel + (targetWheel - startWheel) * wheelP;
      currentWheelAngle = wAngle;

      // Ball angle and radius
      var bAngle, bR;
      if (p < dropProgThreshold) {
        var bp = easeOutQuart(p / dropProgThreshold);
        bAngle = startBallAngle - (startBallAngle - pocketAtDrop) * bp;

        if (p < 0.60) {
          bR = R_TRACK;
        } else {
          var dp = (p - 0.60) / 0.22;
          bR = R_TRACK - (R_TRACK - R_POCKET) * easeOutCubic(dp);
          bR += Math.sin(dp * Math.PI * 3) * (1 - dp) * 5; // deflector hop
          if (!bounced && dp > 0.4) {
            bounced = true;
            sndBounce();
          }
        }

        // Ball rolling ticks
        if (Math.abs(bAngle - lastTickAngle) > 0.45) {
          sndTick();
          lastTickAngle = bAngle;
        }
      } else {
        // Settle in pocket
        var sp = (p - dropProgThreshold) / (1 - dropProgThreshold);
        var jitter = Math.sin(sp * Math.PI * 3) * (1 - sp) * 0.015;
        bAngle = wAngle + targetIndex * arc + jitter;
        bR = R_POCKET;
      }

      drawWheel(wAngle, { angle: bAngle, r: bR });

      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        finishSpin();
      }
    }

    requestAnimationFrame(frame);
  }

  function finishSpin() {
    isSpinning = false;
    casinoBox.classList.remove('spinning');
    btnReplay.disabled = false;
    statusBanner.style.display = 'none';
    resultCard.style.display = 'flex';

    resBadge.className = 'res-badge res-' + DATA.targetColor;
    resBadge.innerHTML = '<span>' + DATA.targetColorEmoji + '</span><span>' + DATA.targetNum + '</span>';
    resColorText.textContent = DATA.targetColorName.toUpperCase();

    if (DATA.win) {
      resultCard.className = 'result-card win-state';
      resTitle.textContent = '¡VICTORIA!';
      resCoins.className = 'res-coins win';
      resCoins.textContent = '+' + DATA.profit + ' 🪙';
      if (DATA.multiplier >= 36) sndJackpot(); else sndWin();
      spawnConfetti();
      var animConfetti = function() {
        if (particles.length > 0) {
          drawWheel(currentWheelAngle, { angle: POINTER, r: 114 });
          requestAnimationFrame(animConfetti);
        }
      };
      requestAnimationFrame(animConfetti);
    } else {
      resultCard.className = 'result-card lose-state';
      resTitle.textContent = 'SIN SUERTE';
      resCoins.className = 'res-coins lose';
      resCoins.textContent = '-' + DATA.amount + ' 🪙';
      sndLose();
    }
  }

  btnReplay.onclick = function() {
    sndClick();
    startSpin();
  };

  btnMute.onclick = function() {
    MUTED = !MUTED;
    btnMute.textContent = MUTED ? '🔇' : '🔊';
    try { localStorage.setItem('rlt_mute', MUTED ? '1' : '0'); } catch(e){}
    if (!MUTED) sndClick();
  };

  // Draw initial state & auto spin after 400ms
  drawWheel(0, { angle: POINTER, r: 153 });
  setTimeout(function(){
    try { ac(); } catch(e){}
    startSpin();
  }, 400);
})();
</script>`
}

// ─── HANDLER PRINCIPAL ───────────────────────────────────────
let handler = async (m, { conn, text, command, usedPrefix }) => {
    const user = global.db.data.users[m.sender]
    if (!Number.isFinite(user.coin)) user.coin = 0

    const args = (text || '').trim().split(/\s+/).filter(Boolean)

    if (args.length < 2) {
        return m.reply(`🎰 *R U L E T A* 🎰\n━━━━━━━━━━━━━━━\n\n*Tipos de apuesta:*\n\n🔴⚫ *Color:*\n▸ *${usedPrefix}ruleta rojo <apuesta>* (x2)\n▸ *${usedPrefix}ruleta negro <apuesta>* (x2)\n\n🔢 *Par/Impar:*\n▸ *${usedPrefix}ruleta par <apuesta>* (x2)\n▸ *${usedPrefix}ruleta impar <apuesta>* (x2)\n\n🎯 *Número exacto (0-36):*\n▸ *${usedPrefix}ruleta 17 <apuesta>* (x36)\n\n📊 *Mitades:*\n▸ *${usedPrefix}ruleta 1-18 <apuesta>* (x2)\n▸ *${usedPrefix}ruleta 19-36 <apuesta>* (x2)\n\nMínimo: *10 coins*\n> 💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`)
    }

    const betType = args[0].toLowerCase()
    const amount = parseAmount(args[1], user.coin)

    if (amount < 10) return m.reply('✳️ Apuesta mínima: *10 coins*')
    if (amount > user.coin) return m.reply(`❌ No tienes suficientes coins.\n> 💰 Wallet: *${user.coin}*`)

    // Validar tipo de apuesta
    let betLabel = ''
    let multiplier = 0

    const numBet = parseInt(betType)

    if (['rojo', 'red', 'r'].includes(betType)) { betLabel = '🔴 Rojo'; multiplier = 2 }
    else if (['negro', 'black', 'n'].includes(betType)) { betLabel = '⚫ Negro'; multiplier = 2 }
    else if (['par', 'even'].includes(betType)) { betLabel = '🔢 Par'; multiplier = 2 }
    else if (['impar', 'odd'].includes(betType)) { betLabel = '🔢 Impar'; multiplier = 2 }
    else if (betType === '1-18') { betLabel = '⬇️ 1-18'; multiplier = 2 }
    else if (betType === '19-36') { betLabel = '⬆️ 19-36'; multiplier = 2 }
    else if (Number.isFinite(numBet) && numBet >= 0 && numBet <= 36) { betLabel = `🎯 Número ${numBet}`; multiplier = 36 }
    else {
        return m.reply(`❌ Tipo de apuesta inválido.\nUsa *${usedPrefix}ruleta* para ver opciones.`)
    }

    // Calcular resultado de la ruleta de antemano
    const result = Math.floor(Math.random() * 37) // 0-36
    const resultColor = getColor(result)
    const resultColorName = getColorName(result)

    // Verificar si ganó
    let win = false

    if (['rojo', 'red', 'r'].includes(betType) && REDS.includes(result)) win = true
    else if (['negro', 'black', 'n'].includes(betType) && BLACKS.includes(result)) win = true
    else if (['par', 'even'].includes(betType) && result > 0 && result % 2 === 0) win = true
    else if (['impar', 'odd'].includes(betType) && result > 0 && result % 2 !== 0) win = true
    else if (betType === '1-18' && result >= 1 && result <= 18) win = true
    else if (betType === '19-36' && result >= 19 && result <= 36) win = true
    else if (Number.isFinite(numBet) && numBet === result) win = true

    // Procesar economía del usuario (coins)
    let profit = 0
    if (win) {
        profit = Math.floor(amount * (multiplier - 1))
        user.coin += profit
    } else {
        user.coin -= amount
    }

    // Preparar datos para la animación HTML interactiva
    const gameData = {
        targetNum: result,
        targetColor: resultColorName,
        targetColorEmoji: resultColor,
        win: win,
        profit: profit,
        amount: amount,
        multiplier: multiplier,
        betLabel: betLabel,
        userCoins: user.coin,
        userName: (m.pushName || 'Jugador').replace(/"/g, '')
    }

    const html = buildRouletteHtml(gameData)

    try {
        await sendHtml(conn, m.chat, html, m,
            "🎰 Ruleta · IKAIBOT-MD By Liu",
            "Créditos: IKAIBOT-MD By Liu"
        )
    } catch (e) {
        console.error('Error enviando HTML interactivo de Ruleta:', e)
        // Fallback a mensaje estándar en caso de fallo en el relay HTML
        let fallbackText = `🎰 *R U L E T A* 🎰\n━━━━━━━━━━━━━━━\n\n${resultColor} *${result}* (${resultColorName})\n\n`
        if (win) {
            fallbackText += `✅ *¡GANASTE!*\n🎯 Apuesta: ${betLabel}\n📊 Multiplicador: *x${multiplier}*\n🪙 Ganancia: *+${profit} coins*\n💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`
        } else {
            fallbackText += `❌ *PERDISTE*\n🎯 Apuesta: ${betLabel}\n💸 Pérdida: *-${amount} coins*\n💰 Wallet: *${user.coin} coins*\n━━━━━━━━━━━━━━━`
        }
        await m.reply(fallbackText)
    }
}

handler.help = ['ruleta <tipo> <apuesta>']
handler.tags = ['juegos']
handler.command = ['ruleta', 'roulette', 'rlt']
handler.group = true

export default handler
