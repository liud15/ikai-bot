// ═══════════════════════════════════════════════════════════════
// 🎲 DADOS (CRAPS) — Casino interactivo con animación HTML5
//    Comando: .dados <modo> <apuesta>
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

// ─── LÓGICA DE DADOS ─────────────────────────────────────────
const DICE_FACES = ['⚀', '⚁', '⚂', '⚃', '⚄', '⚅']

function rollDie() {
    return Math.floor(Math.random() * 6) + 1
}

function diceEmoji(val) {
    return DICE_FACES[val - 1]
}

function parseAmount(input, max) {
    if (!input) return 0
    if (/^(all|todo)$/i.test(input)) return max
    const n = Number(input)
    return Number.isFinite(n) ? Math.floor(n) : 0
}

// ─── GENERADOR DE INTERFAZ HTML ANIMADA ──────────────────────
function buildDiceHtml(data) {
    const isDuelo = data.mode === 'duelo'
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
#diceCanvas{width:100%;height:100%;display:block}
.status-banner{min-height:36px;margin:8px 0 6px;padding:6px 10px;display:flex;align-items:center;justify-content:center;border:2px solid #332959;border-radius:9px;background:linear-gradient(90deg,#120e24,#1e173a,#120e24);box-shadow:inset 0 0 8px rgba(0,0,0,0.8);color:#e2e8f0;font:bold 13px monospace;text-shadow:0 0 8px rgba(167,139,250,0.4);text-align:center}
.status-banner.win-state{background:linear-gradient(90deg,#062b1e,#0e4c36,#062b1e);border-color:#10b981;color:#34d399;text-shadow:0 0 14px #10b981;animation:pulse .8s infinite alternate}
.status-banner.lose-state{background:linear-gradient(90deg,#2b0b14,#4c1122,#2b0b14);border-color:#f43f5e;color:#fb7185;text-shadow:0 0 14px #f43f5e}
.status-banner.neutral-state{background:linear-gradient(90deg,#2e1e0a,#4a320f,#2e1e0a);border-color:#f59e0b;color:#fde047;text-shadow:0 0 14px #f59e0b}
.result-card{display:flex;align-items:center;justify-content:space-between;padding:8px 12px;margin-bottom:8px;border:2px solid #d4af37;border-radius:12px;background:linear-gradient(90deg,#16112d,#251c4a,#16112d);box-shadow:inset 0 0 10px rgba(0,0,0,0.8),0 4px 15px rgba(0,0,0,0.6)}
.dice-badges{display:inline-flex;align-items:center;gap:6px}
.badge-die{display:inline-flex;align-items:center;justify-content:center;width:34px;height:34px;border-radius:8px;background:linear-gradient(145deg,#ffffff,#e2e8f0);border:2px solid #cbd5e1;font:900 18px monospace;color:#0f172a;box-shadow:0 3px 6px rgba(0,0,0,0.6)}
.badge-total{display:inline-flex;align-items:center;padding:4px 8px;border-radius:8px;background:linear-gradient(180deg,#d4af37,#94741f);color:#0f0b1a;font:900 14px monospace;box-shadow:0 2px 6px rgba(0,0,0,0.5)}
.result-info{text-align:right}
.result-info .r-title{font:bold 11px monospace;color:#cbd5e1}
.result-info .r-delta{font:900 15px monospace}
.r-delta.win{color:#4ade80}
.r-delta.lose{color:#f87171}
.r-delta.neutral{color:#fde047}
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
  <div class="title-bar">${isDuelo ? '🎲 DUELO DE DADOS 🎲' : '🎲 DADOS DE CASINO 🎲'}</div>
  <div class="subtitle">IKAIBOT-MD · CRAPS ROYALE</div>
  <div class="hud">
    ${isDuelo ? `
    <div class="hud-item"><span class="hud-lbl">RETADOR</span><span class="hud-val">${data.p1.name}</span></div>
    <div class="hud-item"><span class="hud-lbl">RIVAL</span><span class="hud-val">${data.p2.name}</span></div>
    <div class="hud-item"><span class="hud-lbl">APUESTA</span><span class="hud-val">${data.bet}</span></div>
    <div class="hud-item"><span class="hud-lbl">BOTE</span><span class="hud-val">${data.bet * 2}</span></div>
    ` : `
    <div class="hud-item"><span class="hud-lbl">APUESTA</span><span class="hud-val">${data.betLabel}</span></div>
    <div class="hud-item"><span class="hud-lbl">MONTO</span><span class="hud-val">${data.bet}</span></div>
    <div class="hud-item"><span class="hud-lbl">OBJETIVO</span><span class="hud-val">${data.targetLabel}</span></div>
    <div class="hud-item"><span class="hud-lbl">WALLET</span><span class="hud-val">${data.userCoins.toLocaleString()}</span></div>
    `}
  </div>
  <div class="table-area">
    <div class="canvas-wrapper">
      <canvas id="diceCanvas" width="360" height="240"></canvas>
    </div>
  </div>
  <div id="statusBanner" class="status-banner">⏳ Lanzando dados...</div>
  <div class="result-card" id="resultCard" style="display:none">
    ${isDuelo ? `
    <div class="dice-badges">
      <div class="badge-total" id="badgeP1">${data.p1.name}: ${data.p1.total}</div>
      <span style="font-weight:900;color:#fef08a">VS</span>
      <div class="badge-total" id="badgeP2">${data.p2.name}: ${data.p2.total}</div>
    </div>
    <div class="result-info">
      <div class="r-title" id="resStatus">${data.winner === 'p1' ? '¡VICTORIA P1!' : data.winner === 'p2' ? '¡VICTORIA P2!' : '¡EMPATE!'}</div>
      <div class="r-delta ${data.winner === 'p1' ? 'win' : data.winner === 'p2' ? 'lose' : 'neutral'}" id="resDelta">${data.winner === 'tie' ? '0 COINS' : (data.winner === 'p1' ? '+' : '-') + data.bet + ' COINS'}</div>
    </div>
    ` : `
    <div class="dice-badges">
      <div class="badge-die" id="badgeD1">${diceEmoji(data.d1)}</div>
      <div class="badge-die" id="badgeD2">${diceEmoji(data.d2)}</div>
      <div class="badge-total" id="badgeTotal">= ${data.total}</div>
    </div>
    <div class="result-info">
      <div class="r-title" id="resStatus">${data.isNeutral ? 'NEUTRAL (7)' : data.win ? '¡VICTORIA!' : 'DERROTA'}</div>
      <div class="r-delta ${data.isNeutral ? 'neutral' : data.win ? 'win' : 'lose'}" id="resDelta">${data.mode === 'libre' ? 'TIRO LIBRE' : data.isNeutral ? '-' + data.bet + ' COINS' : data.win ? '+' + data.payout + ' COINS' : '-' + data.bet + ' COINS'}</div>
    </div>
    `}
  </div>
  <div class="controls">
    <button id="btnReplay" class="btn-replay" disabled>🔄 REPETIR TIRO</button>
    <button id="btnMute" class="btn-mute">🔊</button>
  </div>
  <div class="footer-text">Juega de nuevo: .dados &lt;modo&gt; &lt;apuesta&gt;</div>
</div>

<script>
(function(){
  var DATA = ${JSON.stringify(data)};
  var isDuelo = DATA.mode === 'duelo';
  var DICE_CHARS = ['', '⚀', '⚁', '⚂', '⚃', '⚄', '⚅'];

  var cv = document.getElementById('diceCanvas');
  var ctx = cv.getContext('2d');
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
      this.lineTo(x, y + r0);
      this.arcTo(x, y, x + w, y, r0);
      this.closePath();
      return this;
    };
  }
  var W = 360, H = 240;

  var statusBanner = document.getElementById('statusBanner');
  var resultCard = document.getElementById('resultCard');
  var btnReplay = document.getElementById('btnReplay');
  var btnMute = document.getElementById('btnMute');
  var casinoBox = document.getElementById('casinoBox');

  var AC = null, MUTED = false;
  try { MUTED = localStorage.getItem('dice_mute') === '1'; } catch(e){}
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

  function sndDiceBounce() {
    tone(380 + Math.random() * 140, 0.03, 'triangle', 0.12);
    tone(180 + Math.random() * 70, 0.04, 'square', 0.08, 0.01);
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

  function drawDie(x, y, size, val, rot, shadowDist, isRed) {
    ctx.save();
    ctx.translate(x, y);

    // 1. Cast shadow
    ctx.save();
    ctx.translate(0, shadowDist + size * 0.45);
    ctx.scale(1, 0.35);
    ctx.beginPath();
    ctx.arc(0, 0, size * 0.6, 0, Math.PI * 2);
    var gradSh = ctx.createRadialGradient(0, 0, 5, 0, 0, size * 0.6);
    gradSh.addColorStop(0, 'rgba(0,0,0,0.65)');
    gradSh.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = gradSh;
    ctx.fill();
    ctx.restore();

    // 2. Die Body (Ivory or Ruby Cube Face)
    ctx.rotate(rot);
    var hs = size / 2;
    var rad = size * 0.18;

    var gradCube = ctx.createLinearGradient(-hs, -hs, hs, hs);
    if (isRed) {
      gradCube.addColorStop(0, '#f87171');
      gradCube.addColorStop(0.3, '#ef4444');
      gradCube.addColorStop(0.8, '#b91c1c');
      gradCube.addColorStop(1, '#991b1b');
    } else {
      gradCube.addColorStop(0, '#ffffff');
      gradCube.addColorStop(0.3, '#f8fafc');
      gradCube.addColorStop(0.8, '#e2e8f0');
      gradCube.addColorStop(1, '#cbd5e1');
    }

    ctx.beginPath();
    ctx.roundRect(-hs, -hs, size, size, rad);
    ctx.fillStyle = gradCube;
    ctx.fill();

    ctx.strokeStyle = isRed ? '#fca5a5' : '#94a3b8';
    ctx.lineWidth = 2;
    ctx.stroke();

    // Specular Highlight
    ctx.beginPath();
    ctx.roundRect(-hs + 2, -hs + 2, size - 4, (size - 4) * 0.35, [rad, rad, 0, 0]);
    ctx.fillStyle = 'rgba(255,255,255,0.4)';
    ctx.fill();

    // 3. Pips (dots)
    var pipR = size * 0.1;
    var pOffset = size * 0.26;

    var pips = [];
    if (val === 1) pips.push([0, 0]);
    else if (val === 2) pips.push([-pOffset, -pOffset], [pOffset, pOffset]);
    else if (val === 3) pips.push([-pOffset, -pOffset], [0, 0], [pOffset, pOffset]);
    else if (val === 4) pips.push([-pOffset, -pOffset], [pOffset, -pOffset], [-pOffset, pOffset], [pOffset, pOffset]);
    else if (val === 5) pips.push([-pOffset, -pOffset], [pOffset, -pOffset], [0, 0], [-pOffset, pOffset], [pOffset, pOffset]);
    else if (val === 6) pips.push([-pOffset, -pOffset], [pOffset, -pOffset], [-pOffset, 0], [pOffset, 0], [-pOffset, pOffset], [pOffset, pOffset]);

    var pipColor = isRed ? '#ffffff' : (val === 1) ? '#ef4444' : '#0f172a';

    for (var i = 0; i < pips.length; i++) {
      var px = pips[i][0], py = pips[i][1];
      ctx.beginPath();
      ctx.arc(px, py, pipR, 0, Math.PI * 2);
      ctx.fillStyle = pipColor;
      ctx.fill();

      ctx.beginPath();
      ctx.arc(px - pipR * 0.25, py - pipR * 0.25, pipR * 0.4, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(255,255,255,0.45)';
      ctx.fill();
    }

    ctx.restore();
  }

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

    if (isDuelo) {
      // Duelo VS divider and labels
      ctx.fillStyle = '#fef08a';
      ctx.font = '900 13px monospace';
      ctx.textAlign = 'center';
      ctx.fillText(DATA.p1.name + ' (' + DATA.p1.total + ')', 85, 38);
      ctx.fillText(DATA.p2.name + ' (' + DATA.p2.total + ')', 275, 38);

      ctx.fillStyle = '#d4af37';
      ctx.font = '900 22px Impact,sans-serif';
      ctx.fillText('VS', W/2, H/2 + 6);
    }
    ctx.restore();
  }

  var isRolling = false;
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

  function startRoll() {
    if (isRolling) return;
    isRolling = true;
    btnReplay.disabled = true;
    resultCard.style.display = 'none';
    statusBanner.className = 'status-banner';
    statusBanner.textContent = '⏳ Lanzando dados...';
    casinoBox.classList.add('spinning');

    var DURATION = 2600;
    var startTime = performance.now();
    var lastBounceTime = 0;

    function frame(now) {
      var elapsed = now - startTime;
      var p = Math.min(1, elapsed / DURATION);

      drawTableBackground();

      var bounces = 4;
      var subP = p < 0.82 ? p / 0.82 : 1;
      var hop = Math.abs(Math.sin(subP * Math.PI * bounces)) * (1 - subP) * 55;

      var bouncePhase = (subP * bounces) % 1;
      if (p < 0.82 && bouncePhase < 0.15 && now - lastBounceTime > 180) {
        lastBounceTime = now;
        sndDiceBounce();
      }

      var settleP = p >= 0.82 ? (p - 0.82) / 0.18 : 0;
      var damp = (1 - settleP);
      var microHop = p >= 0.82 ? Math.sin(settleP * Math.PI * 2) * damp * 4 : 0;

      if (!isDuelo) {
        // Modo Solo (2 dados)
        var dieSize = 64;
        var d1FinalX = W / 2 - 58, d1FinalY = H / 2;
        var d2FinalX = W / 2 + 58, d2FinalY = H / 2;

        var d1X, d1Y, d2X, d2Y, d1Val, d2Val, d1Rot, d2Rot, d1Shad, d2Shad;
        if (p < 0.82) {
          d1X = d1FinalX - (1 - subP) * 110 + Math.sin(subP * 8) * 15;
          d1Y = d1FinalY - hop;
          d1Rot = subP * 12;
          d1Shad = hop * 0.8;
          d1Val = Math.floor(Math.random() * 6) + 1;

          d2X = d2FinalX + (1 - subP) * 110 + Math.cos(subP * 8) * 15;
          d2Y = d2FinalY - hop;
          d2Rot = -subP * 11;
          d2Shad = hop * 0.8;
          d2Val = Math.floor(Math.random() * 6) + 1;
        } else {
          d1X = d1FinalX; d1Y = d1FinalY - microHop; d1Rot = 0.05 * damp; d1Shad = microHop * 0.5; d1Val = DATA.d1;
          d2X = d2FinalX; d2Y = d2FinalY - microHop; d2Rot = -0.05 * damp; d2Shad = microHop * 0.5; d2Val = DATA.d2;
        }
        drawDie(d1X, d1Y, dieSize, d1Val, d1Rot, d1Shad, false);
        drawDie(d2X, d2Y, dieSize, d2Val, d2Rot, d2Shad, false);
      } else {
        // Modo Duelo (4 dados: 2 de P1 a la izquierda, 2 de P2 a la derecha)
        var sizeD = 48;
        var p1d1X, p1d1Y, p1d2X, p1d2Y, p2d1X, p2d1Y, p2d2X, p2d2Y;
        var p1d1V, p1d2V, p2d1V, p2d2V;

        if (p < 0.82) {
          p1d1X = 55 - (1-subP)*50; p1d1Y = 130 - hop; p1d1V = Math.floor(Math.random()*6)+1;
          p1d2X = 115 - (1-subP)*50; p1d2Y = 130 - hop; p1d2V = Math.floor(Math.random()*6)+1;
          p2d1X = 245 + (1-subP)*50; p2d1Y = 130 - hop; p2d1V = Math.floor(Math.random()*6)+1;
          p2d2X = 305 + (1-subP)*50; p2d2Y = 130 - hop; p2d2V = Math.floor(Math.random()*6)+1;
        } else {
          p1d1X = 55; p1d1Y = 130 - microHop; p1d1V = DATA.p1.d1;
          p1d2X = 115; p1d2Y = 130 - microHop; p1d2V = DATA.p1.d2;
          p2d1X = 245; p2d1Y = 130 - microHop; p2d1V = DATA.p2.d1;
          p2d2X = 305; p2d2Y = 130 - microHop; p2d2V = DATA.p2.d2;
        }
        drawDie(p1d1X, p1d1Y, sizeD, p1d1V, subP * 6, hop * 0.7, false);
        drawDie(p1d2X, p1d2Y, sizeD, p1d2V, -subP * 6, hop * 0.7, false);
        drawDie(p2d1X, p2d1Y, sizeD, p2d1V, subP * 5, hop * 0.7, true);
        drawDie(p2d2X, p2d2Y, sizeD, p2d2V, -subP * 5, hop * 0.7, true);
      }

      if (particles.length > 0) drawParticles();

      if (p < 1) {
        requestAnimationFrame(frame);
      } else {
        finishRoll();
      }
    }

    requestAnimationFrame(frame);
  }

  function finishRoll() {
    isRolling = false;
    casinoBox.classList.remove('spinning');
    btnReplay.disabled = false;
    resultCard.style.display = 'flex';

    if (isDuelo) {
      if (DATA.winner === 'p1') {
        statusBanner.className = 'status-banner win-state';
        statusBanner.textContent = '🏆 ¡' + DATA.p1.name + ' GANA! (+' + DATA.bet + ' coins)';
        sndWin();
        spawnConfetti();
      } else if (DATA.winner === 'p2') {
        statusBanner.className = 'status-banner lose-state';
        statusBanner.textContent = '🏆 ¡' + DATA.p2.name + ' GANA! (+' + DATA.bet + ' coins)';
        sndLose();
      } else {
        statusBanner.className = 'status-banner neutral-state';
        statusBanner.textContent = '🤝 ¡EMPATE! Nadie pierde coins';
        sndClick();
      }
    } else {
      if (DATA.isNeutral) {
        statusBanner.className = 'status-banner neutral-state';
        statusBanner.textContent = '🔸 NEUTRAL (7) — La casa gana';
        sndLose();
      } else if (DATA.win) {
        statusBanner.className = 'status-banner win-state';
        statusBanner.textContent = '✨ ¡GANASTE! +' + DATA.payout + ' COINS ✨';
        if (DATA.multiplier >= 4) sndJackpot(); else sndWin();
        spawnConfetti();
      } else if (DATA.mode === 'libre') {
        statusBanner.className = 'status-banner win-state';
        statusBanner.textContent = '🎲 Total: ' + DATA.total;
        sndClick();
      } else {
        statusBanner.className = 'status-banner lose-state';
        statusBanner.textContent = '💀 HAS PERDIDO -' + DATA.bet + ' COINS';
        sndLose();
      }
    }

    var animConfetti = function() {
      if (particles.length > 0) {
        drawTableBackground();
        if (!isDuelo) {
          drawDie(W / 2 - 58, H / 2, 64, DATA.d1, 0, 0, false);
          drawDie(W / 2 + 58, H / 2, 64, DATA.d2, 0, 0, false);
        } else {
          drawDie(55, 130, 48, DATA.p1.d1, 0, 0, false);
          drawDie(115, 130, 48, DATA.p1.d2, 0, 0, false);
          drawDie(245, 130, 48, DATA.p2.d1, 0, 0, true);
          drawDie(305, 130, 48, DATA.p2.d2, 0, 0, true);
        }
        drawParticles();
        requestAnimationFrame(animConfetti);
      }
    };
    if (particles.length > 0) requestAnimationFrame(animConfetti);
  }

  btnReplay.onclick = function() {
    sndClick();
    startRoll();
  };

  btnMute.onclick = function() {
    MUTED = !MUTED;
    btnMute.textContent = MUTED ? '🔇' : '🔊';
    try { localStorage.setItem('dice_mute', MUTED ? '1' : '0'); } catch(e){}
    if (!MUTED) sndClick();
  };

  drawTableBackground();
  if (!isDuelo) {
    drawDie(W / 2 - 58, H / 2, 64, DATA.d1, 0, 0, false);
    drawDie(W / 2 + 58, H / 2, 64, DATA.d2, 0, 0, false);
  } else {
    drawDie(55, 130, 48, DATA.p1.d1, 0, 0, false);
    drawDie(115, 130, 48, DATA.p1.d2, 0, 0, false);
    drawDie(245, 130, 48, DATA.p2.d1, 0, 0, true);
    drawDie(305, 130, 48, DATA.p2.d2, 0, 0, true);
  }

  setTimeout(function(){
    try { ac(); } catch(e){}
    startRoll();
  }, 400);
})();
</script>`
}

// ─── HANDLER PRINCIPAL ───────────────────────────────────────
let handler = async (m, { conn, text, command, usedPrefix }) => {
    const userId = m.sender
    const user = global.db.data.users[userId]
    if (!Number.isFinite(user.coin)) user.coin = 0

    const args = (text || '').trim().split(/\s+/)
    const sub = args[0]?.toLowerCase() || ''

    // Helper para enviar HTML con fallback
    const sendGameHtml = async (gameData, fallbackText) => {
        const html = buildDiceHtml(gameData)
        try {
            await sendHtml(conn, m.chat, html, m,
                "🎲 Craps Royale · IKAIBOT-MD By Liu",
                "Créditos: IKAIBOT-MD By Liu"
            )
        } catch (e) {
            console.error('Error enviando HTML interactivo de Dados:', e)
            await m.reply(fallbackText)
        }
    }

    // === MODO ALTO/BAJO ===
    if (sub === 'alto' || sub === 'bajo' || sub === 'high' || sub === 'low') {
        const bet = parseAmount(args[1], user.coin)
        if (bet < 10) return m.reply(`✳️ Apuesta mínima: *10 coins*\nUso: *${usedPrefix}dados alto/bajo <apuesta>*`)
        if (bet > user.coin) return m.reply(`❌ No tienes suficientes coins.\n💰 Wallet: *${user.coin}*`)

        const isHigh = (sub === 'alto' || sub === 'high')
        const d1 = rollDie(), d2 = rollDie()
        const total = d1 + d2
        const resultHigh = total >= 8
        const win = (isHigh && resultHigh) || (!isHigh && !resultHigh)
        const isNeutral = total === 7

        let payout = 0
        let resultText = ''

        if (isNeutral) {
            user.coin -= bet
            resultText = `🔸 *Neutral (7)* — La casa gana\n❌ Perdiste *${bet} coins*`
        } else if (win) {
            payout = Math.floor(bet * 0.9)
            user.coin += payout
            resultText = `✅ *¡Ganaste!* (${isHigh ? 'ALTO' : 'BAJO'} = ${total})\n🪙 Ganancia: *+${payout} coins*`
        } else {
            user.coin -= bet
            resultText = `❌ *Perdiste* (${isHigh ? 'necesitabas 8+' : 'necesitabas 6-'}, salió ${total})\n💸 Perdiste *${bet} coins*`
        }

        const fallback = `🎲 *D A D O S* 🎲\n━━━━━━━━━━━━━━━\n  ${diceEmoji(d1)}  ${diceEmoji(d2)}\n\n📊 Total: *${total}*\n🎯 Apuesta: *${isHigh ? 'ALTO (8-12)' : 'BAJO (2-6)'}*\n━━━━━━━━━━━━━━━\n${resultText}\n💰 Wallet: *${user.coin}*`

        const gameData = {
            mode: 'altobajo',
            d1: d1,
            d2: d2,
            total: total,
            win: win && !isNeutral,
            isNeutral: isNeutral,
            bet: bet,
            payout: payout,
            multiplier: 0.9,
            betLabel: isHigh ? 'ALTO' : 'BAJO',
            targetLabel: isHigh ? '8-12' : '2-6',
            userCoins: user.coin,
            userName: (m.pushName || 'Jugador').replace(/"/g, '')
        }

        await sendGameHtml(gameData, fallback)
        return
    }

    // === MODO NÚMERO EXACTO ===
    if (/^[2-9]|1[0-2]$/.test(sub)) {
        const targetNum = parseInt(sub)
        if (targetNum < 2 || targetNum > 12) return m.reply('❌ El número debe ser entre 2 y 12.')

        const bet = parseAmount(args[1], user.coin)
        if (bet < 10) return m.reply(`✳️ Apuesta mínima: *10 coins*\nUso: *${usedPrefix}dados <2-12> <apuesta>*`)
        if (bet > user.coin) return m.reply(`❌ No tienes suficientes coins.\n💰 Wallet: *${user.coin}*`)

        const d1 = rollDie(), d2 = rollDie()
        const total = d1 + d2

        const multipliers = { 2: 6, 3: 5, 4: 4, 5: 3, 6: 2.5, 7: 2, 8: 2.5, 9: 3, 10: 4, 11: 5, 12: 6 }
        const multi = multipliers[targetNum] || 2

        let payout = 0
        let win = false
        let resultText = ''

        if (total === targetNum) {
            win = true
            payout = Math.floor(bet * multi)
            user.coin += payout
            resultText = `🎉 *¡EXACTO!* Apostaste al *${targetNum}* y salió *${total}*\n🪙 Ganancia: *+${payout} coins* (x${multi})`
        } else {
            user.coin -= bet
            resultText = `❌ Apostaste al *${targetNum}* pero salió *${total}*\n💸 Perdiste *${bet} coins*`
        }

        const fallback = `🎲 *D A D O S* 🎲\n━━━━━━━━━━━━━━━\n  ${diceEmoji(d1)}  ${diceEmoji(d2)}\n\n📊 Total: *${total}*\n🎯 Apuesta: *Número ${targetNum}* (x${multi})\n━━━━━━━━━━━━━━━\n${resultText}\n💰 Wallet: *${user.coin}*`

        const gameData = {
            mode: 'exacto',
            d1: d1,
            d2: d2,
            total: total,
            win: win,
            isNeutral: false,
            bet: bet,
            payout: payout,
            multiplier: multi,
            betLabel: `NÚMERO ${targetNum}`,
            targetLabel: `Exacto ${targetNum}`,
            userCoins: user.coin,
            userName: (m.pushName || 'Jugador').replace(/"/g, '')
        }

        await sendGameHtml(gameData, fallback)
        return
    }

    // === MODO DUELO PVP ===
    if (sub === 'duelo' || sub === 'vs') {
        const target = m.mentionedJid?.[0]
        if (!target) return m.reply(`✳️ Uso: *${usedPrefix}dados duelo @usuario <apuesta>*`)
        if (target === userId) return m.reply('❌ No puedes retarte a ti mismo.')

        const betText = args.find(a => /^\d+$/.test(a) || /^(all|todo)$/i.test(a))
        const bet = parseAmount(betText, user.coin)
        if (bet < 10) return m.reply(`✳️ Apuesta mínima: *10 coins*`)
        if (bet > user.coin) return m.reply('❌ No tienes coins suficientes.')

        const opponent = global.db.data.users[target]
        if (!opponent) return m.reply('❌ Ese usuario no existe en la base de datos.')
        if (!Number.isFinite(opponent.coin)) opponent.coin = 0
        if (opponent.coin < bet) return m.reply(`❌ @${global.getJidNum ? global.getJidNum(target) : target.split('@')[0]} no tiene *${bet} coins*.`)

        const p1d1 = rollDie(), p1d2 = rollDie()
        const p2d1 = rollDie(), p2d2 = rollDie()
        const p1total = p1d1 + p1d2
        const p2total = p2d1 + p2d2

        let winner = 'tie'
        let resultText = ''

        const p1Name = m.pushName || global.getJidNum ? `@${global.getJidNum(userId)}` : userId.split('@')[0]
        const p2Name = global.getJidNum ? `@${global.getJidNum(target)}` : target.split('@')[0]

        if (p1total > p2total) {
            user.coin += bet
            opponent.coin -= bet
            winner = 'p1'
            resultText = `🏆 *¡${p1Name} gana!* (+${bet} coins)`
        } else if (p2total > p1total) {
            opponent.coin += bet
            user.coin -= bet
            winner = 'p2'
            resultText = `🏆 *¡${p2Name} gana!* (+${bet} coins)`
        } else {
            winner = 'tie'
            resultText = `🤝 *¡Empate!* Nadie pierde coins`
        }

        const fallback = `🎲 *DUELO DE DADOS* 🎲\n━━━━━━━━━━━━━━━━━━\n👤 ${p1Name}:  ${diceEmoji(p1d1)}  ${diceEmoji(p1d2)}  = *${p1total}*\n👤 ${p2Name}:  ${diceEmoji(p2d1)}  ${diceEmoji(p2d2)}  = *${p2total}*\n━━━━━━━━━━━━━━━━━━\n💰 Apuesta: *${bet} coins*\n${resultText}`

        const gameData = {
            mode: 'duelo',
            bet: bet,
            winner: winner,
            p1: { name: p1Name.replace(/[@"]/g, ''), d1: p1d1, d2: p1d2, total: p1total },
            p2: { name: p2Name.replace(/[@"]/g, ''), d1: p2d1, d2: p2d2, total: p2total },
            userCoins: user.coin,
            opponentCoins: opponent.coin,
            userName: p1Name.replace(/[@"]/g, '')
        }

        await sendGameHtml(gameData, fallback)
        return
    }

    // === MODO LIBRE (solo tirar) ===
    if (sub === 'tirar' || sub === 'roll' || sub === '') {
        const d1 = rollDie(), d2 = rollDie()
        const total = d1 + d2

        const fallback = `🎲 *D A D O S* 🎲\n━━━━━━━━━━━━━━━\n  ${diceEmoji(d1)}  ${diceEmoji(d2)}\n\n📊 Total: *${total}*\n━━━━━━━━━━━━━━━`

        const gameData = {
            mode: 'libre',
            d1: d1,
            d2: d2,
            total: total,
            win: true,
            isNeutral: false,
            bet: 0,
            payout: 0,
            multiplier: 1,
            betLabel: 'TIRO LIBRE',
            targetLabel: 'Diversión',
            userCoins: user.coin,
            userName: (m.pushName || 'Jugador').replace(/"/g, '')
        }

        await sendGameHtml(gameData, fallback)
        return
    }

    // === AYUDA ===
    return m.reply(`🎲 *JUEGO DE DADOS* 🎲\n\n*Modos de juego:*\n\n▸ *${usedPrefix}dados* — Tirar dados sin apostar\n▸ *${usedPrefix}dados alto <apuesta>* — Apostar a 8-12\n▸ *${usedPrefix}dados bajo <apuesta>* — Apostar a 2-6\n▸ *${usedPrefix}dados <2-12> <apuesta>* — Apostar a número exacto\n▸ *${usedPrefix}dados duelo @user <apuesta>* — Duelo PvP\n\n*Pagos:*\n▸ Alto/Bajo: x0.9 (7 = pierde)\n▸ Número exacto: x2 a x6 según dificultad\n▸ Duelo: el ganador se lleva la apuesta\n\n*Apuesta mínima:* 10 coins`)
}

handler.help = ['dados', 'dados alto/bajo <apuesta>', 'dados <2-12> <apuesta>', 'dados duelo @user <apuesta>']
handler.tags = ['juegos']
handler.command = ['dados', 'dice']
handler.group = true

export default handler
