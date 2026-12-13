// ═══════════════════════════════════════════════════════════════
// 🪙 CARA O CRUZ (COIN FLIP) — Casino interactivo con animación HTML5
//    Comando: .coinflip <cara|cruz> <apuesta>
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

// ─── LÓGICA DE JUEGO & STATS ─────────────────────────────────
function parseAmount(input, max) {
    if (!input) return 0
    if (/^(all|todo)$/i.test(input)) return max
    const n = Number(input)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

function initVolados(user) {
    if (!user.volados || typeof user.volados !== 'object') {
        user.volados = {}
    }
    const v = user.volados
    if (!Number.isFinite(v.juegos))         v.juegos         = 0
    if (!Number.isFinite(v.victorias))      v.victorias      = 0
    if (!Number.isFinite(v.perdidas))       v.perdidas       = 0
    if (!Number.isFinite(v.gananciasTotal)) v.gananciasTotal = 0
    if (!Number.isFinite(v.perdidasTotal))  v.perdidasTotal  = 0
    if (!Number.isFinite(v.racha))          v.racha          = 0
    return v
}

// ─── GENERADOR DE INTERFAZ HTML ANIMADA ──────────────────────
function buildCoinFlipHtml(data) {
    return `<meta name="color-scheme" content="dark">
<style>
:root{color-scheme:dark;supported-color-schemes:dark}
*{box-sizing:border-box;margin:0;padding:0;font-family:'Segoe UI',system-ui,sans-serif;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
html,body{width:100%;background:transparent;color:#f1f5f9;overflow-x:hidden}
body{padding:10px 8px;display:flex;justify-content:center}
.casino-box{width:100%;max-width:420px;position:relative;padding:12px;border:3px solid #d4af37;border-radius:24px;background:linear-gradient(145deg,#171328 0%,#0e0b1b 45%,#161226 80%,#0a0815 100%);box-shadow:inset 0 0 0 2px #261f3f,inset 0 16px 28px rgba(168,85,247,0.1),0 12px 32px rgba(0,0,0,0.9),0 0 24px rgba(212,175,55,0.12)}
.lights{height:9px;margin:0 10px 8px;border:2px solid #231b3d;border-radius:8px;background:repeating-radial-gradient(circle at 6px 50%,#fff7d6 0 2px,#f59e0b 3px 5px,#16102a 6px 12px);box-shadow:0 0 12px rgba(245,158,11,0.65);animation:blink 1.2s steps(2) infinite}
.spinning .lights{animation:blink .35s steps(2) infinite}
.title-bar{padding:8px 4px 6px;border:2.5px solid #d4af37;border-radius:15px;color:#fef08a;background:radial-gradient(ellipse at 50% 0,#2e2456,#191336 65%,#0d0a20);text-align:center;font:900 22px Impact,'Arial Black',sans-serif;letter-spacing:1.5px;text-shadow:0 2px 4px #000,0 0 16px rgba(254,240,138,0.5)}
.subtitle{font:bold 10px monospace;color:#a78bfa;letter-spacing:2px;margin-top:2px;text-align:center}
.hud{display:grid;grid-template-columns:repeat(4,1fr);gap:4px;margin:8px 0;padding:6px 4px;border:2px solid #2d244f;border-radius:10px;background:linear-gradient(180deg,#17122e,#0d0a1b);box-shadow:inset 0 0 8px rgba(0,0,0,0.8)}
.hud-item{text-align:center;border-right:1px solid #2d244f}
.hud-item:last-child{border:0}
.hud-lbl{font:bold 9px monospace;color:#94a3b8;text-transform:uppercase}
.hud-val{display:block;margin-top:2px;font:900 13px monospace;color:#fef08a;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;text-shadow:0 0 8px rgba(254,240,138,0.3)}
.table-area{position:relative;width:100%;margin:0 auto;display:flex;justify-content:center;align-items:center;padding:4px 0}
.canvas-wrapper{position:relative;width:100%;max-width:360px;min-height:220px;aspect-ratio:360/240;display:flex;justify-content:center;align-items:center;border-radius:16px;border:2px solid #3b2f60;box-shadow:inset 0 0 20px rgba(0,0,0,0.9),0 10px 24px rgba(0,0,0,0.85);overflow:hidden}
#coinCanvas{width:100%;height:100%;display:block}
.status-banner{min-height:36px;margin:8px 0 6px;padding:6px 10px;display:flex;align-items:center;justify-content:center;border:2px solid #332959;border-radius:9px;background:linear-gradient(90deg,#120e24,#1e173a,#120e24);box-shadow:inset 0 0 8px rgba(0,0,0,0.8);color:#e2e8f0;font:bold 13px monospace;text-shadow:0 0 8px rgba(167,139,250,0.4);text-align:center}
.status-banner.win-state{background:linear-gradient(90deg,#062b1e,#0e4c36,#062b1e);border-color:#10b981;color:#34d399;text-shadow:0 0 14px #10b981;animation:pulse .8s infinite alternate}
.status-banner.lose-state{background:linear-gradient(90deg,#2b0b14,#4c1122,#2b0b14);border-color:#f43f5e;color:#fb7185;text-shadow:0 0 14px #f43f5e}
.result-card{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;margin-bottom:8px;border:2px solid #d4af37;border-radius:12px;background:linear-gradient(90deg,#16112d,#251c4a,#16112d);box-shadow:inset 0 0 10px rgba(0,0,0,0.8),0 4px 15px rgba(0,0,0,0.6)}
.coin-badge{display:inline-flex;align-items:center;gap:8px;padding:4px 10px;border-radius:8px;background:linear-gradient(180deg,#d4af37,#94741f);color:#0f0b1a;font:900 15px Impact,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,0.6)}
.result-info{text-align:right}
.result-info .r-title{font:bold 11px monospace;color:#cbd5e1}
.result-info .r-delta{font:900 15px monospace}
.r-delta.win{color:#4ade80}
.r-delta.lose{color:#f87171}
.controls{display:grid;grid-template-columns:1fr 50px;gap:8px;margin-top:2px}
button{height:46px;border-radius:12px;font-weight:900;cursor:pointer;touch-action:manipulation;transition:transform .1s,filter .1s}
button:active{transform:scale(0.98)}
.btn-replay{background:linear-gradient(180deg,#f59e0b 0%,#d97706 50%,#b45309 100%);border:2px solid #78350f;box-shadow:inset 0 2px #fde68a,0 4px #381503;font:900 14px 'Segoe UI',sans-serif;color:#241001;letter-spacing:1px;text-shadow:0 1px #fed7aa}
.btn-replay:disabled{filter:grayscale(0.7) brightness(0.6);cursor:not-allowed}
.btn-mute{background:linear-gradient(180deg,#382d5e,#201938);border:2px solid #161129;box-shadow:inset 0 2px #5c4b99,0 4px #0c0918;font-size:18px;color:#fef08a}
.footer-text{margin-top:8px;text-align:center;font:bold 10px monospace;color:#64748b}
@keyframes blink{50%{filter:brightness(1.8)}}
@keyframes pulse{to{transform:scale(1.02);filter:brightness(1.2)}}
</style>
<div class="casino-box" id="casinoBox">
  <div class="lights"></div>
  <div class="title-bar">🪙 CARA O CRUZ ROYALE 🪙</div>
  <div class="subtitle">IKAIBOT-MD · COIN FLIP VIP</div>
  <div class="hud">
    <div class="hud-item"><span class="hud-lbl">APUESTA</span><span class="hud-val" id="hudBet">${data.userSide.toUpperCase()}</span></div>
    <div class="hud-item"><span class="hud-lbl">MONTO</span><span class="hud-val" id="hudAmount">${data.amount}</span></div>
    <div class="hud-item"><span class="hud-lbl">RACHA</span><span class="hud-val" id="hudStreak">${data.racha > 0 ? '🔥 ' + data.racha : data.racha < 0 ? '❄️ ' + Math.abs(data.racha) : '0'}</span></div>
    <div class="hud-item"><span class="hud-lbl">WALLET</span><span class="hud-val" id="hudWallet">${data.userCoins.toLocaleString()}</span></div>
  </div>
  <div class="table-area">
    <div class="canvas-wrapper">
      <canvas id="coinCanvas" width="360" height="240"></canvas>
    </div>
  </div>
  <div id="statusBanner" class="status-banner">⏳ Lanzando moneda al aire...</div>
  <div class="result-card" id="resultCard" style="display:none">
    <div class="coin-badge" id="resCoinBadge">${data.result === 'cara' ? '👑 CARA' : '⚜️ CRUZ'}</div>
    <div class="result-info">
      <div class="r-title" id="resStatus">${data.win ? '¡VICTORIA!' : 'DERROTA'}</div>
      <div class="r-delta ${data.win ? 'win' : 'lose'}" id="resDelta">${data.win ? '+' + data.profit + ' COINS' : '-' + data.amount + ' COINS'}</div>
    </div>
  </div>
  <div class="controls">
    <button id="btnReplay" class="btn-replay" disabled>🔄 REPETIR TIRO</button>
    <button id="btnMute" class="btn-mute">🔊</button>
  </div>
  <div class="footer-text">Juega de nuevo: .coinflip &lt;cara|cruz&gt; &lt;apuesta&gt;</div>
</div>

<script>
(function(){
  var DATA = ${JSON.stringify(data)};

  var cv = document.getElementById('coinCanvas');
  var ctx = cv.getContext('2d');
  var W = 360, H = 240;

  var statusBanner = document.getElementById('statusBanner');
  var resultCard = document.getElementById('resultCard');
  var resCoinBadge = document.getElementById('resCoinBadge');
  var resStatus = document.getElementById('resStatus');
  var resDelta = document.getElementById('resDelta');
  var btnReplay = document.getElementById('btnReplay');
  var btnMute = document.getElementById('btnMute');
  var casinoBox = document.getElementById('casinoBox');

  var AC = null, MUTED = false;
  try { MUTED = localStorage.getItem('cf_mute') === '1'; } catch(e){}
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

  function sndCoinFlip() {
    tone(1350, 0.45, 'sine', 0.16, 0, 1850);
    tone(2700, 0.35, 'triangle', 0.08, 0.02);
  }
  function sndCoinBounce() {
    tone(920 + Math.random() * 120, 0.04, 'triangle', 0.12);
    tone(550 + Math.random() * 80, 0.05, 'square', 0.08, 0.01);
  }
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

  function drawTableBackground() {
    var gradTable = ctx.createRadialGradient(W/2, H/2, 20, W/2, H/2, W/2);
    gradTable.addColorStop(0, '#1a1438');
    gradTable.addColorStop(0.6, '#0f0c22');
    gradTable.addColorStop(1, '#080614');
    ctx.fillStyle = gradTable;
    ctx.fillRect(0, 0, W, H);

    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.12)';
    ctx.lineWidth = 1;
    var step = 30;
    for (var x = -H; x < W + H; x += step) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x + H, H);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x, H);
      ctx.lineTo(x + H, 0);
      ctx.stroke();
    }
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.35)';
    ctx.lineWidth = 2;
    ctx.strokeRect(10, 10, W - 20, H - 20);

    var cr = 14;
    ctx.beginPath();
    ctx.arc(10, 10, cr, 0, Math.PI * 0.5);
    ctx.arc(W - 10, 10, cr, Math.PI * 0.5, Math.PI);
    ctx.arc(W - 10, H - 10, cr, Math.PI, Math.PI * 1.5);
    ctx.arc(10, H - 10, cr, Math.PI * 1.5, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  function drawCoin(cx, cy, radius, scaleX, isCara, shadowY, shadowAlpha) {
    ctx.save();

    // 1. Cast shadow
    if (shadowAlpha > 0.01) {
      ctx.save();
      ctx.translate(cx, shadowY);
      ctx.scale(1, 0.28);
      ctx.beginPath();
      ctx.arc(0, 0, radius * 1.05, 0, Math.PI * 2);
      var gradSh = ctx.createRadialGradient(0, 0, 5, 0, 0, radius * 1.05);
      gradSh.addColorStop(0, 'rgba(0,0,0,' + (0.7 * shadowAlpha) + ')');
      gradSh.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = gradSh;
      ctx.fill();
      ctx.restore();
    }

    // 2. Coin in air
    ctx.translate(cx, cy);

    var widthScale = Math.abs(scaleX);
    var thickness = 6 * (1 - widthScale * 0.6);

    // Milled coin edge
    if (widthScale < 0.95 && thickness > 1) {
      var edgeDir = scaleX >= 0 ? 1 : -1;
      var rX = Math.max(0.1, radius * widthScale);
      ctx.beginPath();
      if (ctx.ellipse) {
        ctx.ellipse(edgeDir * thickness * 0.5, 0, rX, radius, 0, 0, Math.PI * 2);
      } else {
        ctx.save();
        ctx.translate(edgeDir * thickness * 0.5, 0);
        ctx.scale(rX / radius, 1);
        ctx.arc(0, 0, radius, 0, Math.PI * 2);
        ctx.restore();
      }
      ctx.fillStyle = '#92400e';
      ctx.fill();
      ctx.strokeStyle = '#78350f';
      ctx.lineWidth = 1;
      ctx.stroke();
    }

    // Coin Face Body
    ctx.save();
    ctx.scale(widthScale, 1);

    var gradGold = ctx.createRadialGradient(-radius * 0.25, -radius * 0.25, 5, 0, 0, radius);
    gradGold.addColorStop(0, '#fffbeb');
    gradGold.addColorStop(0.25, '#fef08a');
    gradGold.addColorStop(0.65, '#d4af37');
    gradGold.addColorStop(0.9, '#b45309');
    gradGold.addColorStop(1, '#78350f');

    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = gradGold;
    ctx.fill();
    ctx.strokeStyle = '#fef08a';
    ctx.lineWidth = 2.5;
    ctx.stroke();

    // Inner ring
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.85, 0, Math.PI * 2);
    ctx.strokeStyle = '#92400e';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Medallion inner circle
    var gradMedal = ctx.createRadialGradient(0, 0, 2, 0, 0, radius * 0.8);
    gradMedal.addColorStop(0, '#fef9c3');
    gradMedal.addColorStop(0.4, '#facc15');
    gradMedal.addColorStop(0.85, '#ca8a04');
    gradMedal.addColorStop(1, '#854d0e');
    ctx.beginPath();
    ctx.arc(0, 0, radius * 0.82, 0, Math.PI * 2);
    ctx.fillStyle = gradMedal;
    ctx.fill();

    // Embossed Emblem (👑 for CARA, ⚜️ for CRUZ)
    if (widthScale > 0.2) {
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.font = 'bold 36px serif';
      ctx.fillStyle = '#451a03';
      ctx.fillText(isCara ? '👑' : '⚜️', 0, -4);

      ctx.font = '900 11px Impact, sans-serif';
      ctx.fillStyle = '#78350f';
      ctx.fillText(isCara ? 'CARA' : 'CRUZ', 0, radius * 0.55);
      ctx.fillStyle = '#fef08a';
      ctx.fillText(isCara ? 'CARA' : 'CRUZ', 0, radius * 0.53);
    }

    // Specular shine sweep
    var gradShine = ctx.createLinearGradient(-radius, -radius, radius, radius);
    gradShine.addColorStop(0, 'rgba(255,255,255,0.4)');
    gradShine.addColorStop(0.4, 'rgba(255,255,255,0.0)');
    gradShine.addColorStop(0.8, 'rgba(255,255,255,0.15)');
    ctx.beginPath();
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fillStyle = gradShine;
    ctx.fill();

    ctx.restore();
    ctx.restore();
  }

  var isFlipping = false;
  var particles = [];

  function spawnConfetti() {
    var colors = ['#fceea7', '#34d399', '#f87171', '#60a5fa', '#ffffff', '#fbbf24'];
    for (var i = 0; i < 50; i++) {
      var ang = Math.random() * Math.PI * 2;
      var spd = 2 + Math.random() * 5;
      particles.push({
        x: W / 2,
        y: H / 2,
        vx: Math.cos(ang) * spd,
        vy: Math.sin(ang) * spd - 3,
        color: colors[Math.floor(Math.random() * colors.length)],
        size: 2 + Math.random() * 3.5,
        life: 1.0
      });
    }
  }

  function drawParticles() {
    for (var p = particles.length - 1; p >= 0; p--) {
      var part = particles[p];
      part.x += part.vx;
      part.y += part.vy;
      part.vy += 0.15;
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

  function startFlip() {
    if (isFlipping) return;
    isFlipping = true;
    btnReplay.disabled = true;
    resultCard.style.display = 'none';
    statusBanner.className = 'status-banner';
    statusBanner.textContent = '⏳ Lanzando moneda al aire...';
    casinoBox.classList.add('spinning');

    sndCoinFlip();

    var DURATION = 2600;
    var startTime = performance.now();
    var groundY = H / 2 + 15;
    var apexHeight = 90;
    var lastBounce = 0;

    var isTargetCara = DATA.result === 'cara';
    var totalHalfFlips = 14 + (isTargetCara ? 0 : 1);
    var totalSpinAngle = totalHalfFlips * Math.PI;

    function frame(now) {
      var elapsed = now - startTime;
      var p = Math.min(1, elapsed / DURATION);

      drawTableBackground();

      var coinY, scaleX, isCaraFace, shadowY = groundY + 45, shadowAlpha;

      if (p < 0.78) {
        var subP = p / 0.78;
        var jump = Math.sin(subP * Math.PI) * apexHeight;
        coinY = groundY - jump;

        var curAngle = subP * totalSpinAngle;
        scaleX = Math.cos(curAngle);
        isCaraFace = (Math.cos(curAngle) >= 0);

        shadowAlpha = 1 - (jump / (apexHeight * 1.2));
      } else {
        var bounceP = (p - 0.78) / 0.22;
        var bHop = Math.abs(Math.sin(bounceP * Math.PI * 3)) * (1 - bounceP) * 16;
        coinY = groundY - bHop;

        scaleX = isTargetCara ? 1 : 1;
        isCaraFace = isTargetCara;

        if (bounceP > 0.05 && bounceP < 0.9 && now - lastBounce > 150) {
          lastBounce = now;
          sndCoinBounce();
        }
        shadowAlpha = 1.0;
      }

      drawCoin(W / 2, coinY, 52, scaleX, isCaraFace, shadowY, shadowAlpha);

      if (particles.length > 0) drawParticles();

      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        finishFlip();
      }
    }

    requestAnimationFrame(frame);
  }

  function finishFlip() {
    isFlipping = false;
    casinoBox.classList.remove('spinning');
    btnReplay.disabled = false;
    resultCard.style.display = 'flex';

    var isCara = DATA.result === 'cara';
    resCoinBadge.textContent = (isCara ? '👑' : '⚜️') + ' ' + DATA.result.toUpperCase();

    if (DATA.win) {
      statusBanner.className = 'status-banner win-state';
      statusBanner.textContent = '✨ ¡GANASTE! +' + DATA.profit + ' COINS ✨' + (DATA.racha >= 3 ? ' (Racha: ' + DATA.racha + '🔥)' : '');
      resStatus.textContent = '¡VICTORIA!';
      resDelta.className = 'r-delta win';
      resDelta.textContent = '+' + DATA.profit + ' COINS';
      if (DATA.racha >= 3) sndJackpot(); else sndWin();
      spawnConfetti();
      var animConfetti = function() {
        if (particles.length > 0) {
          drawTableBackground();
          drawCoin(W / 2, H / 2 + 15, 52, 1, isCara, H / 2 + 60, 1);
          drawParticles();
          requestAnimationFrame(animConfetti);
        }
      };
      requestAnimationFrame(animConfetti);
    } else {
      statusBanner.className = 'status-banner lose-state';
      statusBanner.textContent = '💀 HAS PERDIDO -' + DATA.amount + ' COINS' + (Math.abs(DATA.racha) >= 3 ? ' (Mala racha: ' + Math.abs(DATA.racha) + '❄️)' : '');
      resStatus.textContent = 'DERROTA';
      resDelta.className = 'r-delta lose';
      resDelta.textContent = '-' + DATA.amount + ' COINS';
      sndLose();
    }
  }

  btnReplay.onclick = function() {
    sndClick();
    startFlip();
  };

  btnMute.onclick = function() {
    MUTED = !MUTED;
    btnMute.textContent = MUTED ? '🔇' : '🔊';
    try { localStorage.setItem('cf_mute', MUTED ? '1' : '0'); } catch(e){}
    if (!MUTED) sndClick();
  };

  drawTableBackground();
  drawCoin(W / 2, H / 2 + 15, 52, 1, DATA.result === 'cara', H / 2 + 60, 1);

  setTimeout(function(){
    try { ac(); } catch(e){}
    startFlip();
  }, 400);
})();
</script>`
}

// ─── HANDLER PRINCIPAL ───────────────────────────────────────
let handler = async (m, { conn, command, text, usedPrefix }) => {
    const user = global.db.data.users[m.sender]
    if (!Number.isFinite(user.coin)) user.coin = 0

    const parts = (text || '').trim().split(/\s+/).filter(Boolean)
    const arg0 = (parts[0] || '').toLowerCase()

    // ── Subcomando: ver estadísticas ──────────────────────────────────────────
    if (['stats', 'estadisticas', 'stat', 'historial'].includes(arg0)) {
        const v = initVolados(user)
        const winrate = v.juegos > 0 ? ((v.victorias / v.juegos) * 100).toFixed(1) : '0.0'
        const net = v.gananciasTotal - v.perdidasTotal
        const netStr = net >= 0 ? `+${net}` : `${net}`
        const rachaEmoji = v.racha > 0 ? `🔥 Racha ganadora: *${v.racha}*` : v.racha < 0 ? `❄️ Racha perdedora: *${Math.abs(v.racha)}*` : `➖ Sin racha activa`

        return m.reply(
            `🪙 *CARA O CRUZ — TUS STATS*\n━━━━━━━━━━━━━\n\n` +
            `🎮 Partidas: *${v.juegos}*\n` +
            `✅ Victorias: *${v.victorias}* (${winrate}%)\n` +
            `❌ Derrotas: *${v.perdidas}*\n` +
            `━━━━━━━━━━━━━\n` +
            `💰 Ganancias: *+${v.gananciasTotal} coins*\n` +
            `💸 Pérdidas: *-${v.perdidasTotal} coins*\n` +
            `📊 Neto: *${netStr} coins*\n` +
            `━━━━━━━━━━━━━\n` +
            `${rachaEmoji}`
        )
    }

    // ── Lógica principal del juego ────────────────────────────────────────────
    const side = arg0
    const amount = parseAmount(parts[1], user.coin)

    if (!['cara', 'cruz', 'heads', 'tails', 'c', 't'].includes(side)) {
        return m.reply(
            `🪙 *CARA O CRUZ*\n\n` +
            `Uso: *${usedPrefix}coinflip <cara|cruz> <apuesta>*\n` +
            `Ejemplo: *${usedPrefix}coinflip cara 100*\n` +
            `Apuesta mínima: *10 coins*\n\n` +
            `💰 Tu wallet: *${user.coin} coins*\n` +
            `📊 Tus stats: *${usedPrefix}coinflip stats*`
        )
    }

    if (amount < 10) return m.reply('✳️ Apuesta mínima: *10 coins*')
    if (amount > user.coin) return m.reply(`❌ No tienes suficientes coins.\n💰 Wallet: *${user.coin}*`)

    const normalizedSide = ['heads', 'cara', 'c'].includes(side) ? 'cara' : 'cruz'
    const v = initVolados(user)

    // ── Resultado calculado de antemano ───────────────────────────────────────
    const result = Math.random() < 0.5 ? 'cara' : 'cruz'
    const win = normalizedSide === result
    const resultEmoji = result === 'cara' ? '👑' : '✝️'

    // Actualizar estadísticas y saldo
    v.juegos++

    let profit = 0
    let rachaMsg = ''

    if (win) {
        profit = Math.floor(amount * 0.95)
        user.coin += profit

        v.victorias++
        v.gananciasTotal += profit
        v.racha = (v.racha > 0) ? v.racha + 1 : 1
        rachaMsg = v.racha >= 3 ? `\n🔥 *Racha ganadora: ${v.racha}!*` : ''
    } else {
        user.coin -= amount

        v.perdidas++
        v.perdidasTotal += amount
        v.racha = (v.racha < 0) ? v.racha - 1 : -1
        rachaMsg = Math.abs(v.racha) >= 3 ? `\n❄️ *Mala racha: ${Math.abs(v.racha)} derrotas seguidas...*` : ''
    }

    const fallbackText = `🪙 *CARA O CRUZ* 🪙\n━━━━━━━━━━━━━\n\n${resultEmoji} Resultado: *${result.toUpperCase()}*\n\n${win ? '✅ *¡GANASTE!*\n🪙 Ganancia: *+' + profit + ' coins*' : '❌ *PERDISTE*\n💸 Pérdida: *-' + amount + ' coins*'}\n💰 Wallet: *${user.coin} coins*${rachaMsg}\n━━━━━━━━━━━━━\n📊 Stats: ${v.victorias}W / ${v.perdidas}L`

    const gameData = {
        result: result,
        userSide: normalizedSide,
        win: win,
        amount: amount,
        profit: profit,
        racha: v.racha,
        userCoins: user.coin,
        userName: (m.pushName || 'Jugador').replace(/"/g, ''),
        stats: { victorias: v.victorias, perdidas: v.perdidas }
    }

    const html = buildCoinFlipHtml(gameData)

    try {
        await sendHtml(conn, m.chat, html, m,
            "🪙 Cara o Cruz Royale · IKAIBOT-MD By Liu",
            "Casino Virtual Coin Flip · Créditos: IKAIBOT-MD By Liu"
        )
    } catch (e) {
        console.error('Error enviando HTML interactivo de Coin Flip:', e)
        await m.reply(fallbackText)
    }
}

handler.help = ['coinflip <cara|cruz> <apuesta>', 'coinflip stats']
handler.tags = ['juegos']
handler.command = ['coinflip', 'flipbet', 'cfbet', 'caracruz', 'cc']
handler.group = true

export default handler
