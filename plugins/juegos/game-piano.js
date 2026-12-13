// 🎹 PIANO TILES PRO — Juego HTML5 interactivo de ritmo musical · Comando: .piano
import { proto } from '../../lib/simple.js'
const SIG = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YYWpmg==", 'base64')
const CERTS = [
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFN/pR5ai/7cEmAXF6S6ox8yj1uUNuxOimHQmwNiYpx5ddvf6uSpbCef5v3UrroH/H+4Erynk0ZHB6mEdWa3jqnWYGxvwPRv62CX+7ONv6PvhZ7/M597sY8c+myldk4kytqR0PcZUBBz0DwxiEjKHK4C6NaHTiA4VsgiA8QtkCZiTF12HE+jIP1arA7aeCZRkqC7Sj6f2WLdtlklL+wqVcGQuLTzlyWCwWWkMFEGe8ctP5yJyK7zTQwHeVLoH3gLy/J50Z7nbImSOkRUGAXlRhGH191+zJkHixqbU68hnOKPleS+kqDqr1Qe2OTSjSTZF08ryjW4paxMYj7n2YcpcFbE4VOuneOqXsqpY7uLe+uuKRhQy2EEUQbmq3DABvoprkQE1xvpdoblx/xJB/33KGG6MxWzW4jWVFXp6mSy/QMVvhePzeISaoy0aj17TVvWhmKlcuIYveWqoIrqkRu0RwPEb0DS+rjgdviBOJDnD/17kz+ZTk14wnu6W1PcEeR/7uZ2DJhQpfeMnhmlSSrLHUbtQB8/3L/TY5HosLV9gRDdKG6PQYrvJ74cScJkqbdkjQIvu8ZZj8x0SPzZa/gXFQwcKJ8w7cHwQmyoo8pbgo0DkyDWOYFi6JZEEy0BM8pemfkScyGN/SDTVbFXx7H0yxb7KkwsZ9U68m7FLgBjFgngfcJwd2PxW66bu2/ZLi3fGKeCNqLkf/RlSKAyZjpMSFqM5YGB1M7qIg0kV0oWaC0OfRQ4MUnGJaIU3iR7CsHFxguPOSZ0rb3RV2X2aLqReBtdVaTUZsSnfTUrnPtohdlJLMnwPFS0kXRi1VFAhB8IZxcYdI7", 'base64'),
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGGmbxUUtHjf2ZtTYDKVhgvZDASidlcno8lmrWCAGd9s72cPkdwfUN6ngvQ0n4stAaSSw9/H0d12w3b3dioqmYYVB9fxtwOSWQ3I0HEwXc0nsmpo4jALXq0/XM/YqxdbSiQNd1XqVJ2X9RwUwCycLkKlWRx5O9QDYvtYqloDB1cRqWqbHTnhPH6hX01ix41BZ9f1hFdgQHTHfn6T+uJA7+SvjAFs2DqdgDzirCVil+X3x9/PJlfpWTPTywqDH6JRRtwdITuVXj7Iz1dcMe5jogkGsNqKKSk5eRObZpBFS3zCKlsM23Tf1mRpQMt5oeKL4UXYUfcEU5c0eYuBovsNWfyFx0RDobVvFDub36NsNArHyaMQo99sSU/GhXLKHjnVtFSr8GmNMPGt3ZOz6nK4EOH8BzqJ4v4muJtx3AZKqkZFmXUgxu7CUQiJPGHh813b65yWsfWvImUSpNbnk1xAaGvv7GmroEIQmyAfBN2qBHavpytJXECuQ/huSBgzV01CVABBrbHD8aLzmvXEPF5LDgs9TAuRDy+CfPxhBX44H2Fi1rzRIcREtxZHMC2tzYt9WV5og9S6MfIE1iWt3uYtsJbsJJFtf1cX49fyDYhMWv2yPrLLWD9bLxO4Rdcj0wZfbNr4tpzQvrjVk5db1oi5mdw1iLFvRCJhNNA9657DiQi7HJzWFnvPkiQFdoFDzrOHu1+PF6BCY+ea5k2jRnzUvV2ZpQ44PIILAAYdLo4u6VKdh/9alQtbcal6lGW+eLvD5Z1nEaF7f0NtbT+ULIXBb7aoXiCGDgKorPsJRE+LeaBJ//UnV0TXADOaxeEcMndZF0GjfkzZsXXgHNXXetGsUwVteBljCsum0SMZZdhTm0xj9SbK2uxOB93AmZMLY9N3bs8Q2istedqinvEqgLYAztaQslMKVuNKC62PKtwL4sAOg/+gJaVPytuCMqSwJ0psCbgxuoYZ9IZIU3efjXTINNcP+2ZMkBBxLRsMX9bZP0BBhUrvQS7EvoM20l5PPsGTfm4shkVGYU+IWIAOwKW0T/eFW8ePeUvZdNorQCwcQbvJLT0hrQEIBferxe1hL9fnlA7M4tA+V0X1imkFhhCOvkkhbCiDDA==", 'base64')
]
function makeUUID(){return[8,4,4,4,12].map(n=>Array.from({length:n},()=>Math.floor(Math.random()*16).toString(16)).join('')).join('-')}
function buildHtmlData(h,f){var s=[{view_model:{__typename:"GenAISingleLayoutViewModel",primitive:{__typename:"FOAHtmlPrimitiveDemoDONOTUSE",trusted_sources:[],payload:h}}}];if(f)s.push({view_model:{primitive:{text:f,__typename:"GenAIMetadataTextPrimitive"},__typename:"GenAISingleLayoutViewModel"}});return Buffer.from(JSON.stringify({response_id:makeUUID(),sections:s}))}
async function sendHtml(c,j,h,m,d,f){var i=proto.Message.fromObject({richResponseMessage:{messageType:1,unifiedResponse:{data:buildHtmlData(h,f)},contextInfo:{stanzaId:m.key?.id||'',participant:m.key?.participant||m.key?.remoteJid||'',quotedMessage:m.message||{},forwardingScore:1,isForwarded:true,forwardedAiBotMessageInfo:{botJid:"867051314767696@bot"},forwardOrigin:4,quotedType:0}}});var u=proto.Message.fromObject({messageContextInfo:{deviceListMetadata:{},deviceListMetadataVersion:2,botMetadata:{messageDisclaimerText:d,botResponseId:makeUUID(),verificationMetadata:{proofs:[{version:1,useCase:1,signature:SIG,certificateChain:CERTS}]}}},botForwardedMessage:{message:i,contextInfo:{participant:m.key?.participant||m.key?.remoteJid||'',stanzaId:m.key?.id||'',quotedMessage:m.message||{}}}});await c.relayMessage(j,u,{additionalNodes:[]})}

let handler = async (m, { conn }) => {
    const html = `<style>
*{margin:0;padding:0;box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
html,body{background:transparent;font-family:-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;padding:3px;overflow-x:hidden;touch-action:none;color:#fff}
.w{width:100%;max-width:440px;margin:0 auto;background:radial-gradient(ellipse at 50% 0%,#181e36 0%,#090b14 100%);border-radius:18px;padding:9px 7px;border:1px solid rgba(0,245,212,0.25);box-shadow:0 12px 35px rgba(0,0,0,0.8),inset 0 1px 0 rgba(255,255,255,0.08)}
.hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;padding:0 3px}
.brand{display:flex;align-items:center;gap:6px}
.brand-title{font-size:15px;font-weight:900;letter-spacing:1px;background:linear-gradient(90deg,#00f5d4,#d946ef,#ffbe0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent;text-transform:uppercase}
.ctrls{display:flex;align-items:center;gap:5px}
.pill-btn{background:rgba(255,255,255,0.07);border:1px solid rgba(255,255,255,0.15);color:#00f5d4;padding:4px 8px;border-radius:20px;font-size:11px;font-weight:700;cursor:pointer;display:inline-flex;align-items:center;gap:4px;transition:all 0.15s;backdrop-filter:blur(4px)}
.pill-btn:active{transform:scale(0.94);background:rgba(0,245,212,0.2)}
.stat-bar{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:8px;padding:0 5px}
.song-info{cursor:pointer;background:rgba(0,0,0,0.35);border:1px solid rgba(0,245,212,0.3);border-radius:8px;padding:4px 8px;max-width:180px;overflow:hidden;white-space:nowrap;text-overflow:ellipsis}
.song-name{color:#fff;font-size:13px;font-weight:800;display:flex;align-items:center;gap:5px}
.song-artist{color:#94a3b8;font-size:9px;font-weight:600;text-transform:uppercase;letter-spacing:0.5px}
.scores{text-align:right}
.sc-box{display:flex;align-items:baseline;justify-content:flex-end;gap:6px}
.sc-val{font-size:26px;font-weight:900;color:#00f5d4;line-height:1;font-variant-numeric:tabular-nums;text-shadow:0 0 15px rgba(0,245,212,0.4)}
.cb-val{font-size:11px;font-weight:800;color:#ffbe0b;background:rgba(255,190,11,0.15);border:1px solid rgba(255,190,11,0.3);padding:2px 6px;border-radius:10px}
.hi-val{font-size:10px;color:#94a3b8;font-weight:700;margin-top:2px}
.prog-wrap{width:100%;height:4px;background:rgba(255,255,255,0.08);border-radius:2px;overflow:hidden;margin-bottom:6px}
.prog-fill{height:100%;width:0%;background:linear-gradient(90deg,#00f5d4,#ffbe0b);box-shadow:0 0 8px #00f5d4;transition:width 0.1s linear}
.ar{position:relative;width:100%;background:#070812;border-radius:12px;border:2px solid #1a223e;overflow:hidden;box-shadow:inset 0 0 25px rgba(0,0,0,0.8);touch-action:none}
canvas{display:block;width:100%;height:auto;aspect-ratio:360/540;touch-action:none}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:800;font-size:15px;letter-spacing:0.5px;background:rgba(7,9,20,0.85);backdrop-filter:blur(6px);text-align:center;padding:20px;z-index:10;transition:opacity 0.2s}
.ov.h{display:none}
.ov em{font-style:normal;font-size:28px;display:block;margin-bottom:6px;background:linear-gradient(90deg,#ff0055,#ffbe0b);-webkit-background-clip:text;-webkit-text-fill-color:transparent;font-weight:900}
.ov .stars{font-size:32px;letter-spacing:4px;margin:8px 0;filter:drop-shadow(0 0 10px #ffbe0b)}
.ov .stats-grid{display:grid;grid-template-columns:1fr 1fr;gap:8px 16px;margin:14px 0;width:100%;max-width:240px;background:rgba(255,255,255,0.05);padding:10px;border-radius:10px;border:1px solid rgba(255,255,255,0.1);font-size:12px}
.ov .stat-item{text-align:center}
.ov .stat-label{color:#94a3b8;font-size:10px;text-transform:uppercase}
.ov .stat-num{color:#00f5d4;font-size:16px;font-weight:900}
.ov-btn{margin-top:14px;background:linear-gradient(90deg,#00f5d4,#00b4d8);color:#070914;font-size:14px;font-weight:900;border:none;border-radius:24px;padding:10px 24px;cursor:pointer;box-shadow:0 0 15px rgba(0,245,212,0.5);text-transform:uppercase;letter-spacing:1px}
.ov-btn:active{transform:scale(0.95)}
.song-modal{position:absolute;inset:0;background:rgba(7,9,20,0.95);backdrop-filter:blur(10px);z-index:20;display:flex;flex-direction:column;padding:14px;display:none}
.song-modal.show{display:flex}
.song-modal-hdr{display:flex;justify-content:space-between;align-items:center;margin-bottom:10px}
.song-modal-title{font-size:15px;font-weight:900;color:#00f5d4;text-transform:uppercase;letter-spacing:1px}
.song-list{overflow-y:auto;flex:1;display:flex;flex-direction:column;gap:6px;padding-right:4px}
.song-item{background:rgba(255,255,255,0.05);border:1px solid rgba(255,255,255,0.1);border-radius:10px;padding:8px 12px;display:flex;justify-content:space-between;align-items:center;cursor:pointer;transition:all 0.15s}
.song-item:active,.song-item.active{background:rgba(0,245,212,0.15);border-color:#00f5d4}
.song-item-title{font-size:13px;font-weight:800;color:#fff}
.song-item-sub{font-size:10px;color:#94a3b8}
.song-badge{font-size:10px;font-weight:800;padding:2px 6px;border-radius:6px;background:rgba(255,255,255,0.1);color:#cbd5e1}
.song-badge.facil{color:#06d6a0;background:rgba(6,214,160,0.15)}
.song-badge.normal{color:#ffbe0b;background:rgba(255,190,11,0.15)}
.song-badge.dificil{color:#ff0055;background:rgba(255,0,85,0.15)}
.ft{display:flex;justify-content:space-between;align-items:center;margin-top:8px;padding:0 4px;color:#64748b;font-size:10px;font-weight:700}
</style>
<body>
<div class="w">
  <div class="hdr">
    <div class="brand">
      <span class="brand-title">🎹 PIANO PRO</span>
    </div>
    <div class="ctrls">
      <button class="pill-btn" id="btnSound">🔊 ON</button>
      <button class="pill-btn" id="btnCols">4 TECLAS</button>
      <button class="pill-btn" id="btnMode">⚡ ARCADE</button>
    </div>
  </div>

  <div class="stat-bar">
    <div class="song-info" id="btnOpenSongs">
      <div class="song-name">🎵 <span id="sn">Para Elisa</span> ▾</div>
      <div class="song-artist" id="sa">L. v. Beethoven</div>
    </div>
    <div class="scores">
      <div class="sc-box">
        <span class="cb-val" id="cb">0x COMBO</span>
        <span class="sc-val" id="sc">0</span>
      </div>
      <div class="hi-val" id="hi">BEST 0</div>
    </div>
  </div>

  <div class="prog-wrap">
    <div class="prog-fill" id="progFill"></div>
  </div>

  <div class="ar">
    <canvas id="cv" width="360" height="540"></canvas>
    
    <div class="ov" id="ovStart">
      <em>PIANO MASTER</em>
      <span>Toca las teclas al ritmo de la música</span>
      <div style="margin-top:14px;font-size:12px;color:#94a3b8;display:flex;gap:12px">
        <span>⚡ Ritmo dinámico</span>
        <span>🎹 Gran Piano Acústico</span>
      </div>
      <button class="ov-btn" id="btnStartNow">¡EMPEZAR AHORA!</button>
    </div>

    <div class="ov h" id="ovResult">
      <em id="resTitle">¡FALLASTE!</em>
      <div class="stars" id="resStars">⭐⭐⭐</div>
      <span id="resSub" style="color:#cbd5e1;font-size:13px"></span>
      <div class="stats-grid">
        <div class="stat-item"><div class="stat-label">Puntaje</div><div class="stat-num" id="resScore">0</div></div>
        <div class="stat-item"><div class="stat-label">Mejor Combo</div><div class="stat-num" id="resCombo">0</div></div>
        <div class="stat-item"><div class="stat-label">Precisión</div><div class="stat-num" id="resAcc">0%</div></div>
        <div class="stat-item"><div class="stat-label">Progreso</div><div class="stat-num" id="resProg">0%</div></div>
      </div>
      <div style="display:flex;gap:10px">
        <button class="ov-btn" id="btnRetry">🔄 REINTENTAR</button>
        <button class="ov-btn" id="btnNextSong" style="background:linear-gradient(90deg,#ff0055,#d946ef);color:#fff">▶ SIGUIENTE</button>
      </div>
    </div>

    <div class="song-modal" id="songModal">
      <div class="song-modal-hdr">
        <span class="song-modal-title">🎼 SELECCIONAR CANCIÓN</span>
        <button class="pill-btn" id="btnCloseSongs">✕ CERRAR</button>
      </div>
      <div style="margin-bottom:8px">
        <button class="pill-btn" id="btnRandomSong" style="width:100%;justify-content:center;padding:7px">🎲 Canción Aleatoria</button>
      </div>
      <div class="song-list" id="songList"></div>
    </div>
  </div>

  <div class="ft">
    <span>Precisión en Strike Zone = PERFECT +300</span>
    <span>IKAI BOT MD By Liu</span>
  </div>
</div>

<script>
(function(){
var cv = document.getElementById('cv');
var ctx = cv.getContext('2d');
var W = 360, H = 540;
var scE = document.getElementById('sc');
var hiE = document.getElementById('hi');
var cbE = document.getElementById('cb');
var snE = document.getElementById('sn');
var saE = document.getElementById('sa');
var progFill = document.getElementById('progFill');
var ovStart = document.getElementById('ovStart');
var ovResult = document.getElementById('ovResult');
var resTitle = document.getElementById('resTitle');
var resStars = document.getElementById('resStars');
var resSub = document.getElementById('resSub');
var resScore = document.getElementById('resScore');
var resCombo = document.getElementById('resCombo');
var resAcc = document.getElementById('resAcc');
var resProg = document.getElementById('resProg');
var btnRetry = document.getElementById('btnRetry');
var btnNextSong = document.getElementById('btnNextSong');
var btnStartNow = document.getElementById('btnStartNow');
var btnSound = document.getElementById('btnSound');
var btnCols = document.getElementById('btnCols');
var btnMode = document.getElementById('btnMode');
var btnOpenSongs = document.getElementById('btnOpenSongs');
var btnCloseSongs = document.getElementById('btnCloseSongs');
var btnRandomSong = document.getElementById('btnRandomSong');
var songModal = document.getElementById('songModal');
var songList = document.getElementById('songList');

// --- FRECUENCIAS MUSICALES ESTÁNDAR ---
var N = {
  C3:130.81,Cs3:138.59,D3:146.83,Ds3:155.56,E3:164.81,F3:174.61,Fs3:185.00,G3:196.00,Gs3:207.65,A3:220.00,As3:233.08,B3:246.94,
  C4:261.63,Cs4:277.18,D4:293.66,Ds4:311.13,E4:329.63,F4:349.23,Fs4:369.99,G4:392.00,Gs4:415.30,A4:440.00,As4:466.16,B4:493.88,
  C5:523.25,Cs5:554.37,D5:587.33,Ds5:622.25,E5:659.25,F5:698.46,Fs5:739.99,G5:783.99,Gs5:830.61,A5:880.00,As5:932.33,B5:987.77,
  C6:1046.50,Cs6:1108.73,D6:1174.66,Ds6:1244.51,E6:1318.51,F6:1396.91,Fs6:1479.98,G6:1567.98,Gs6:1661.22,A6:1760.00,B6:1975.53
};

var songs = [
  {
    n: "Para Elisa", a: "L. v. Beethoven", diff: "Normal",
    seq: [
      N.E5,N.Ds5,N.E5,N.Ds5,N.E5,N.B4,N.D5,N.C5,N.A4, N.C4,N.E4,N.A4,N.B4, N.E4,N.Gs4,N.B4,N.C5,
      N.E4,N.E5,N.Ds5,N.E5,N.Ds5,N.E5,N.B4,N.D5,N.C5,N.A4, N.C4,N.E4,N.A4,N.B4, N.E4,N.C5,N.B4,N.A4,
      N.B4,N.C5,N.D5,N.E5, N.G4,N.F5,N.E5,N.D5, N.F4,N.E5,N.D5,N.C5, N.E4,N.D5,N.C5,N.B4,
      N.E4,N.E5,N.Ds5,N.E5,N.Ds5,N.E5,N.B4,N.D5,N.C5,N.A4, N.C4,N.E4,N.A4,N.B4, N.E4,N.C5,N.B4,N.A4
    ]
  },
  {
    n: "Megalovania", a: "Toby Fox", diff: "Difícil",
    seq: [
      N.D4,N.D4,N.D5,N.A4,N.Gs4,N.G4,N.F4,N.D4,N.F4,N.G4,
      N.C4,N.C4,N.D5,N.A4,N.Gs4,N.G4,N.F4,N.D4,N.F4,N.G4,
      N.B3,N.B3,N.D5,N.A4,N.Gs4,N.G4,N.F4,N.D4,N.F4,N.G4,
      N.As3,N.As3,N.D5,N.A4,N.Gs4,N.G4,N.F4,N.D4,N.F4,N.G4,
      N.D4,N.D4,N.D5,N.A4,N.Gs4,N.G4,N.F4,N.D4,N.F4,N.G4,
      N.F4,N.F4,N.F4,N.F4,N.E4,N.D4,N.D4,N.F4,N.G4,N.Gs4,N.G4,N.F4,N.D4,N.F4,N.G4
    ]
  },
  {
    n: "Astronomia (Coffin)", a: "Vicetone", diff: "Normal",
    seq: [
      N.G4,N.G4,N.G4,N.G4, N.As4,N.As4,N.As4,N.As4, N.D5,N.D5,N.D5,N.D5, N.C5,N.C5,N.C5,N.C5,
      N.As4,N.A4,N.G4,N.D4, N.G4,N.D5,N.C5,N.As4, N.A4,N.As4,N.C5,N.D5, N.C5,N.As4,N.A4,N.G4,
      N.D4,N.G4,N.D5,N.C5,N.As4, N.A4,N.As4,N.C5,N.D5, N.C5,N.As4,N.A4,N.G4, N.D4,N.G4,N.G4,N.G4
    ]
  },
  {
    n: "Super Mario Bros", a: "Koji Kondo", diff: "Normal",
    seq: [
      N.E5,N.E5,N.E5,N.C5,N.E5,N.G5,N.G4,
      N.C5,N.G4,N.E4,N.A4,N.B4,N.As4,N.A4,
      N.G4,N.E5,N.G5,N.A5,N.F5,N.G5,N.E5,N.C5,N.D5,N.B4,
      N.C5,N.G4,N.E4,N.A4,N.B4,N.As4,N.A4,
      N.G4,N.E5,N.G5,N.A5,N.F5,N.G5,N.E5,N.C5,N.D5,N.B4
    ]
  },
  {
    n: "Tetris (Korobeiniki)", a: "Folk Tradicional", diff: "Rápido",
    seq: [
      N.E5,N.B4,N.C5,N.D5,N.C5,N.B4,N.A4,N.A4,N.C5,N.E5,N.D5,N.C5,N.B4,N.B4,N.C5,N.D5,N.E5,N.C5,N.A4,N.A4,
      N.D5,N.F5,N.A5,N.G5,N.F5,N.E5,N.C5,N.E5,N.D5,N.C5,N.B4,N.B4,N.C5,N.D5,N.E5,N.C5,N.A4,N.A4,
      N.E5,N.B4,N.C5,N.D5,N.C5,N.B4,N.A4,N.A4,N.C5,N.E5,N.D5,N.C5,N.B4,N.B4,N.C5,N.D5,N.E5,N.C5,N.A4,N.A4
    ]
  },
  {
    n: "Canon en D", a: "J. Pachelbel", diff: "Fácil",
    seq: [
      N.Fs5,N.E5,N.D5,N.Cs5,N.B4,N.A4,N.B4,N.Cs5,
      N.D5,N.Fs5,N.A5,N.G5,N.Fs5,N.D5,N.Fs5,N.E5,
      N.D5,N.B4,N.D5,N.Cs5,N.B4,N.A4,N.G4,N.A4,
      N.Fs4,N.A4,N.D5,N.Cs5,N.D5,N.Fs5,N.A5,N.B5,
      N.A5,N.Fs5,N.G5,N.A5,N.B4,N.Cs5,N.D5,N.E5,N.Fs5,N.G5,N.Fs5,N.E5,N.D5
    ]
  },
  {
    n: "Piratas del Caribe", a: "H. Zimmer", diff: "Difícil",
    seq: [
      N.A3,N.C4,N.D4,N.D4, N.D4,N.E4,N.F4,N.F4, N.F4,N.G4,N.E4,N.E4, N.D4,N.C4,N.C4,N.D4,
      N.A3,N.C4,N.D4,N.D4, N.D4,N.E4,N.F4,N.F4, N.F4,N.G4,N.E4,N.E4, N.D4,N.C4,N.D4,
      N.A3,N.C4,N.D4,N.D4, N.D4,N.F4,N.G4,N.G4, N.G4,N.A4,N.As4,N.As4, N.A4,N.G4,N.A4,N.D4,
      N.D4,N.E4,N.F4,N.F4, N.G4,N.A4,N.D4, N.D4,N.F4,N.E4,N.E4, N.F4,N.D4,N.E4,N.D4
    ]
  },
  {
    n: "Interstellar", a: "H. Zimmer", diff: "Normal",
    seq: [
      N.E4,N.A4,N.B4,N.C5, N.E4,N.A4,N.B4,N.C5, N.E4,N.G4,N.B4,N.C5, N.E4,N.G4,N.B4,N.C5,
      N.F4,N.A4,N.B4,N.C5, N.F4,N.A4,N.B4,N.C5, N.D4,N.F4,N.A4,N.B4, N.D4,N.F4,N.A4,N.B4,
      N.E5,N.D5,N.C5,N.B4, N.E5,N.D5,N.C5,N.B4, N.A4,N.B4,N.C5,N.D5, N.E5,N.Fs5,N.G5,N.A5
    ]
  },
  {
    n: "Marcha Imperial", a: "John Williams", diff: "Normal",
    seq: [
      N.G4,N.G4,N.G4,N.Ds4,N.As4,N.G4,N.Ds4,N.As4,N.G4,
      N.D5,N.D5,N.D5,N.Ds5,N.As4,N.Fs4,N.Ds4,N.As4,N.G4,
      N.G5,N.G4,N.G4,N.G5,N.Fs5,N.F5,N.E5,N.Ds5,N.E5,
      N.Gs4,N.Cs5,N.C5,N.B4,N.As4,N.A4,N.As4,N.Ds4,N.Fs4,N.Ds4,N.Fs4,N.As4,N.G4,N.As4,N.D5
    ]
  },
  {
    n: "Oda a la Alegría", a: "L. v. Beethoven", diff: "Fácil",
    seq: [
      N.E4,N.E4,N.F4,N.G4,N.G4,N.F4,N.E4,N.D4,N.C4,N.C4,N.D4,N.E4,N.E4,N.D4,N.D4,
      N.E4,N.E4,N.F4,N.G4,N.G4,N.F4,N.E4,N.D4,N.C4,N.C4,N.D4,N.E4,N.D4,N.C4,N.C4,
      N.D4,N.D4,N.E4,N.C4,N.D4,N.E4,N.F4,N.E4,N.C4,N.D4,N.E4,N.F4,N.E4,N.D4,N.C4,N.D4,N.G3,
      N.E4,N.E4,N.F4,N.G4,N.G4,N.F4,N.E4,N.D4,N.C4,N.C4,N.D4,N.E4,N.D4,N.C4,N.C4
    ]
  },
  {
    n: "Harry Potter", a: "John Williams", diff: "Normal",
    seq: [
      N.B4,N.E5,N.G5,N.Fs5,N.E5,N.B5,N.A5,N.Fs5,
      N.E5,N.G5,N.Fs5,N.Ds5,N.F5,N.B4,
      N.B4,N.E5,N.G5,N.Fs5,N.E5,N.B5,N.D6,N.Cs6,N.C6,
      N.Gs5,N.C6,N.B5,N.As5,N.Ds5,N.G5,N.E5
    ]
  },
  {
    n: "Faded", a: "Alan Walker", diff: "Normal",
    seq: [
      N.Ds4,N.As4,N.C5,N.Gs4, N.Ds4,N.As4,N.C5,N.Gs4, N.Ds4,N.As4,N.C5,N.Gs4, N.Ds4,N.As4,N.C5,N.Gs4,
      N.Ds5,N.Cs5,N.C5,N.As4, N.Gs4,N.As4,N.C5,N.Gs4, N.Ds4,N.As4,N.C5,N.Gs4,
      N.Ds5,N.Cs5,N.C5,N.As4, N.Gs4,N.As4,N.C5,N.Gs4, N.Ds4,N.As4,N.C5,N.Gs4
    ]
  },
  {
    n: "Golden Hour", a: "JVKE", diff: "Rápido",
    seq: [
      N.G4,N.C5,N.E5,N.G5, N.G4,N.C5,N.E5,N.G5, N.G4,N.B4,N.D5,N.G5, N.G4,N.B4,N.D5,N.G5,
      N.A4,N.C5,N.E5,N.A5, N.A4,N.C5,N.E5,N.A5, N.F4,N.A4,N.C5,N.F5, N.F4,N.A4,N.C5,N.F5,
      N.E5,N.G5,N.C6,N.E6, N.D5,N.G5,N.B5,N.D6, N.C5,N.E5,N.A5,N.C6, N.B4,N.D5,N.G5,N.B5
    ]
  },
  {
    n: "Bad Apple!!", a: "ZUN (Touhou)", diff: "Difícil",
    seq: [
      N.Ds4,N.F4,N.Fs4,N.Gs4,N.As4,N.Cs5,N.As4,N.Gs4,N.Fs4,N.F4,N.Ds4,N.F4,N.Fs4,N.F4,N.Ds4,N.D4,
      N.Ds4,N.F4,N.Fs4,N.Gs4,N.As4,N.Cs5,N.As4,N.Gs4,N.Fs4,N.Gs4,N.As4,N.Cs5,N.Ds5,N.Cs5,N.As4,N.Gs4,
      N.Ds5,N.Cs5,N.As4,N.Gs4,N.Fs4,N.F4,N.Ds4,N.F4,N.Fs4,N.F4,N.Ds4,N.D4,N.Ds4
    ]
  },
  {
    n: "Marcha Turca", a: "W. A. Mozart", diff: "Rápido",
    seq: [
      N.B4,N.A4,N.Gs4,N.A4,N.C5,N.D5,N.C5,N.B4,N.C5,N.E5,
      N.F5,N.E5,N.Ds5,N.E5,N.B5,N.A5,N.Gs5,N.A5,N.B5,N.A5,N.Gs5,N.A5,N.C6,
      N.A5,N.C6,N.B5,N.A5,N.G5,N.A5,N.Fs5,N.E5,N.Ds5,N.E5,N.Fs5,N.G5,N.A5,N.B5,N.G5,N.E5
    ]
  }
];

var currSong = songs[0];
var cols = 4;
var cw = W / cols;
var ch = 130;
var strikeY = H - 95;
var tiles = [];
var particles = [];
var ripples = [];
var popups = [];
var laneGlow = [0,0,0,0];
var vy = 0;
var st = 0; // 0=start, 1=play, 2=over, 3=win
var score = 0, best = 0, combo = 0, maxCombo = 0, songIdx = 0;
var totalTaps = 0, perfectTaps = 0;
var errTile = null;
var shakeTime = 0;
var soundOn = true;
var gameMode = 0; // 0=arcade, 1=rush, 2=zen
var modes = [
  { name: '⚡ ARCADE', spd: 4.4, maxSpd: 10.2, mult: 1 },
  { name: '🔥 RUSH', spd: 7.6, maxSpd: 12.8, mult: 2 },
  { name: '🧘 ZEN', spd: 4.0, maxSpd: 4.0, mult: 1 }
];

try{
  best = parseInt(localStorage.getItem('ik_piano_pro_hi')) || 0;
  var snd = localStorage.getItem('ik_piano_pro_snd');
  if(snd !== null) soundOn = (snd === '1');
}catch(e){}
hiE.textContent = 'BEST ' + best;
btnSound.textContent = soundOn ? '🔊 ON' : '🔇 MUTE';

// --- SINTETIZADOR DE GRAN PIANO ACÚSTICO POLIFÓNICO ---
var AC = null;
function ac(){
  if(!AC){
    try{
      AC = new(window.AudioContext || window.webkitAudioContext)();
    }catch(e){return null}
  }
  if(AC.state === 'suspended'){
    try{ AC.resume(); }catch(e){}
  }
  return AC;
}

function playPianoNote(f, dur){
  if(!soundOn) return;
  var a = ac(); if(!a) return;
  try{
    var t = a.currentTime;
    dur = dur || 1.4;

    // Master Envelope
    var master = a.createGain();
    master.gain.setValueAtTime(0.001, t);
    master.gain.linearRampToValueAtTime(0.36, t + 0.005); // Attack
    master.gain.exponentialRampToValueAtTime(0.18, t + 0.12); // Initial body
    master.gain.exponentialRampToValueAtTime(0.0001, t + dur); // Natural sustain decay

    // Dynamic Filter (Simula el amortiguador del piano acústico)
    var filter = a.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.setValueAtTime(Math.min(f * 4.6, 7600), t);
    filter.frequency.exponentialRampToValueAtTime(Math.min(f * 1.6, 2200), t + dur);

    // Oscilador 1: Fundamental
    var o1 = a.createOscillator();
    o1.type = 'triangle';
    o1.frequency.setValueAtTime(f, t);

    // Oscilador 2: Armónico 2 (brillo de cuerda)
    var o2 = a.createOscillator();
    o2.type = 'sine';
    o2.frequency.setValueAtTime(f * 2, t);
    var g2 = a.createGain(); g2.gain.value = 0.4;

    // Oscilador 3: Unísono con leve desafinación (Chorus acústico)
    var o3 = a.createOscillator();
    o3.type = 'sine';
    o3.frequency.setValueAtTime(f * 1.002, t);
    var g3 = a.createGain(); g3.gain.value = 0.25;

    o1.connect(filter);
    o2.connect(g2); g2.connect(filter);
    o3.connect(g3); g3.connect(filter);
    filter.connect(master);
    master.connect(a.destination);

    o1.start(t); o2.start(t); o3.start(t);
    o1.stop(t + dur + 0.05); o2.stop(t + dur + 0.05); o3.stop(t + dur + 0.05);
  }catch(e){}
}

function playErrorTone(){
  if(!soundOn) return;
  var a = ac(); if(!a) return;
  try{
    var t = a.currentTime;
    var o1 = a.createOscillator(), o2 = a.createOscillator(), g = a.createGain();
    o1.type = 'sawtooth'; o2.type = 'sawtooth';
    o1.frequency.setValueAtTime(115, t);
    o2.frequency.setValueAtTime(122, t); // Disonancia
    g.gain.setValueAtTime(0.25, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o1.connect(g); o2.connect(g); g.connect(a.destination);
    o1.start(t); o2.start(t);
    o1.stop(t + 0.45); o2.stop(t + 0.45);
  }catch(e){}
}

function playWinFanfare(){
  if(!soundOn) return;
  var fanNotes = [523.25, 659.25, 783.99, 1046.50, 1318.51];
  fanNotes.forEach(function(fn, i){
    setTimeout(function(){ playPianoNote(fn, 1.8); }, i * 110);
  });
}

function vibrate(p){
  try{ if(navigator.vibrate) navigator.vibrate(p); }catch(e){}
}

// --- POOL DE CANCIONES Y UI ---
function renderSongList(){
  songList.innerHTML = '';
  songs.forEach(function(s, idx){
    var item = document.createElement('div');
    item.className = 'song-item' + (s === currSong ? ' active' : '');
    var diffClass = s.diff === 'Fácil' ? 'facil' : (s.diff === 'Rápido' || s.diff === 'Difícil' ? 'dificil' : 'normal');
    item.innerHTML = '<div><div class="song-item-title">' + s.n + '</div><div class="song-item-sub">' + s.a + ' · ' + s.seq.length + ' notas</div></div><span class="song-badge ' + diffClass + '">' + s.diff + '</span>';
    item.onclick = function(){
      selectSong(idx);
      songModal.classList.remove('show');
    };
    songList.appendChild(item);
  });
}

function selectSong(idx){
  currSong = songs[idx];
  snE.textContent = currSong.n;
  saE.textContent = currSong.a;
  resetGame();
}

function roundRect(c, x, y, w, h, r){
  c.beginPath();
  c.moveTo(x + r, y);
  c.lineTo(x + w - r, y);
  c.quadraticCurveTo(x + w, y, x + w, y + r);
  c.lineTo(x + w, y + h - r);
  c.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  c.lineTo(x + r, y + h);
  c.quadraticCurveTo(x, y + h, x, y + h - r);
  c.lineTo(x, y + r);
  c.quadraticCurveTo(x, y, x + r, y);
  c.closePath();
}

function addTile(y, noteIdx){
  var lastC = tiles.length > 0 ? tiles[tiles.length - 1].c : -1;
  var c = Math.floor(Math.random() * cols);
  if(c === lastC) c = Math.floor(Math.random() * cols);
  var isBonus = (noteIdx > 0 && noteIdx % 10 === 0);
  tiles.push({
    c: c,
    y: y,
    state: 0, // 0=untapped, 1=tapped
    noteIdx: noteIdx,
    isBonus: isBonus,
    flash: 0
  });
}

function resetGame(){
  tiles = [];
  particles = [];
  ripples = [];
  popups = [];
  laneGlow = cols === 4 ? [0,0,0,0] : [0,0,0];
  score = 0;
  combo = 0;
  maxCombo = 0;
  songIdx = 0;
  totalTaps = 0;
  perfectTaps = 0;
  st = 0;
  errTile = null;
  shakeTime = 0;
  vy = 0;

  snE.textContent = currSong.n;
  saE.textContent = currSong.a;
  scE.textContent = '0';
  cbE.textContent = '0x COMBO';
  progFill.style.width = '0%';

  // Generar primeras fichas con la primera lista para tocar en la strike zone
  for(var i=0; i<5; i++){
    if(i < currSong.seq.length){
      addTile((strikeY - ch + 20) - (i * ch), i);
    }
  }

  ovResult.className = 'ov h';
  ovStart.className = 'ov';
}

function startGame(){
  st = 1;
  vy = modes[gameMode].spd;
  ovStart.className = 'ov h';
}

function spawnParticles(x, y, isBonus){
  var count = isBonus ? 24 : 15;
  var colors = isBonus ? ['#ffd166','#ffa751','#ffffff','#ff007f'] : ['#00f5d4','#70e000','#ffffff','#00b4d8'];
  for(var i=0; i<count; i++){
    var angle = Math.random() * Math.PI * 2;
    var speed = 2 + Math.random() * 5.5;
    particles.push({
      x: x,
      y: y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 1.5,
      size: 2.5 + Math.random() * 3.5,
      color: colors[Math.floor(Math.random() * colors.length)],
      alpha: 1,
      decay: 0.025 + Math.random() * 0.02
    });
  }
}

function addRipple(x, y, color){
  ripples.push({
    x: x,
    y: y,
    r: 10,
    maxR: cw * 0.75,
    alpha: 0.8,
    color: color
  });
}

function addPopup(text, x, y, color){
  popups.push({
    text: text,
    x: x,
    y: y,
    color: color,
    scale: 1.4,
    alpha: 1,
    vy: -2.2
  });
}

function getMultiplier(){
  var base = modes[gameMode].mult;
  if(combo >= 35) return base * 3.0;
  if(combo >= 20) return base * 2.0;
  if(combo >= 10) return base * 1.5;
  if(combo >= 5) return base * 1.2;
  return base * 1.0;
}

function die(msg){
  if(gameMode === 2){
    // Modo Zen (práctica): no muere
    playErrorTone();
    vibrate([40]);
    addPopup('MISS', W/2, strikeY, '#ff0055');
    combo = 0;
    cbE.textContent = '0x COMBO';
    return;
  }

  st = 2;
  shakeTime = 12;
  playErrorTone();
  vibrate([50, 40, 80]);

  if(score > best){
    best = score;
    try{ localStorage.setItem('ik_piano_pro_hi', best); }catch(e){}
    hiE.textContent = 'BEST ' + best;
  }

  var progPct = Math.min(100, Math.round((songIdx / currSong.seq.length) * 100));
  var accPct = totalTaps > 0 ? Math.round((perfectTaps / totalTaps) * 100) : 0;

  resTitle.innerHTML = '¡RITMO PERDIDO!';
  resStars.textContent = progPct >= 80 ? '⭐⭐' : (progPct >= 40 ? '⭐' : '☆');
  resSub.textContent = msg + ' · ' + currSong.n;
  resScore.textContent = score;
  resCombo.textContent = maxCombo;
  resAcc.textContent = accPct + '%';
  resProg.textContent = progPct + '%';

  ovResult.className = 'ov';
}

function win(){
  st = 3;
  playWinFanfare();
  vibrate([30, 40, 30, 40, 80]);

  if(score > best){
    best = score;
    try{ localStorage.setItem('ik_piano_pro_hi', best); }catch(e){}
    hiE.textContent = 'BEST ' + best;
  }

  var accPct = totalTaps > 0 ? Math.round((perfectTaps / totalTaps) * 100) : 100;
  var stars = accPct >= 85 ? '⭐⭐⭐' : (accPct >= 65 ? '⭐⭐' : '⭐');

  resTitle.innerHTML = '👑 ¡CANCIÓN COMPLETADA!';
  resStars.textContent = stars;
  resSub.textContent = '¡Maestría musical absoluta en ' + currSong.n + '!';
  resScore.textContent = score;
  resCombo.textContent = maxCombo;
  resAcc.textContent = accPct + '%';
  resProg.textContent = '100%';

  // Explosión festiva de partículas
  for(var p=0; p<60; p++){
    spawnParticles(W/2 + (Math.random()*220 - 110), strikeY - 100, true);
  }

  ovResult.className = 'ov';
}

function handleTap(clientX, clientY){
  if(st === 2 || st === 3){
    resetGame();
    return;
  }

  var rect = cv.getBoundingClientRect();
  var scaleX = cv.width / rect.width;
  var tapX = (clientX - rect.left) * scaleX;
  var col = Math.floor(tapX / cw);
  if(col < 0) col = 0;
  if(col >= cols) col = cols - 1;

  // Activar luz de carril
  laneGlow[col] = 1.0;

  // Buscar la ficha más baja sin tocar
  var lowest = null;
  for(var i=0; i<tiles.length; i++){
    if(tiles[i].state === 0){
      lowest = tiles[i];
      break;
    }
  }

  if(st === 0){
    startGame();
  }

  if(!lowest) return;

  if(lowest.c === col){
    // ¡ACIERTO!
    lowest.state = 1;
    lowest.flash = 1.0;
    totalTaps++;

    var diff = Math.abs((lowest.y + ch / 2) - strikeY);
    var mult = getMultiplier();
    var pts = 100;
    var judgeText = 'GOOD';
    var judgeColor = '#06d6a0';

    if(diff < 32){
      pts = 300;
      judgeText = 'PERFECT!!';
      judgeColor = '#ffd166';
      perfectTaps++;
    } else if(diff < 70){
      pts = 200;
      judgeText = 'GREAT!';
      judgeColor = '#00f5d4';
    }

    if(lowest.isBonus){
      pts *= 2;
      judgeText += ' 2X!';
    }

    var addedScore = Math.round(pts * mult);
    score += addedScore;
    combo++;
    if(combo > maxCombo) maxCombo = combo;

    scE.textContent = score;
    cbE.textContent = combo + 'x COMBO' + (mult > 1 ? ' (' + mult.toFixed(1) + 'x)' : '');

    // Sonido y efectos
    var noteFreq = currSong.seq[lowest.noteIdx % currSong.seq.length];
    playPianoNote(noteFreq, 1.3);
    vibrate([15]);
    spawnParticles(col * cw + cw / 2, lowest.y + ch / 2, lowest.isBonus);
    addRipple(col * cw + cw / 2, lowest.y + ch / 2, lowest.isBonus ? '#ffd166' : '#00f5d4');
    addPopup(judgeText + ' +' + addedScore, col * cw + cw / 2, lowest.y + 20, judgeColor);

    // Incremento de velocidad gradual
    var curMode = modes[gameMode];
    vy = Math.min(curMode.maxSpd, curMode.spd + (songIdx * 0.06));

    songIdx++;
    var prog = Math.min(100, (songIdx / currSong.seq.length) * 100);
    progFill.style.width = prog + '%';

    if(songIdx >= currSong.seq.length){
      setTimeout(function(){
        if(st === 1) win();
      }, 500);
    }
  } else {
    // ¡ERROR! Columna errónea
    errTile = { c: col, y: lowest.y };
    die('Columna equivocada');
  }
}

// Control táctil optimizado sin retraso
var lastTouchTime = 0;
function onInputEvent(e){
  var now = Date.now();
  if(now - lastTouchTime < 35) return;
  lastTouchTime = now;
  if(e.cancelable) e.preventDefault();
  ac();
  var cx = e.clientX, cy = e.clientY;
  if(e.touches && e.touches[0]){
    cx = e.touches[0].clientX;
    cy = e.touches[0].clientY;
  } else if(e.changedTouches && e.changedTouches[0]){
    cx = e.changedTouches[0].clientX;
    cy = e.changedTouches[0].clientY;
  }
  handleTap(cx, cy);
}

cv.addEventListener('pointerdown', onInputEvent, {passive: false});
cv.addEventListener('touchstart', onInputEvent, {passive: false});

// Botones UI
btnStartNow.onclick = function(){
  ac();
  startGame();
};
btnRetry.onclick = function(){ resetGame(); };
btnNextSong.onclick = function(){
  var nextIdx = (songs.indexOf(currSong) + 1) % songs.length;
  selectSong(nextIdx);
};
btnSound.onclick = function(){
  soundOn = !soundOn;
  try{ localStorage.setItem('ik_piano_pro_snd', soundOn ? '1' : '0'); }catch(e){}
  btnSound.textContent = soundOn ? '🔊 ON' : '🔇 MUTE';
  if(soundOn) ac();
};
btnCols.onclick = function(){
  cols = (cols === 4) ? 3 : 4;
  cw = W / cols;
  btnCols.textContent = cols + ' TECLAS';
  laneGlow = cols === 4 ? [0,0,0,0] : [0,0,0];
  resetGame();
};
btnMode.onclick = function(){
  gameMode = (gameMode + 1) % modes.length;
  btnMode.textContent = modes[gameMode].name;
  resetGame();
};
btnOpenSongs.onclick = function(){
  renderSongList();
  songModal.classList.add('show');
};
btnCloseSongs.onclick = function(){
  songModal.classList.remove('show');
};
btnRandomSong.onclick = function(){
  var r = Math.floor(Math.random() * songs.length);
  selectSong(r);
  songModal.classList.remove('show');
};

// --- BUCLE PRINCIPAL DE RENDER ---
function frame(){
  if(st === 1){
    // Mover fichas
    for(var i=0; i<tiles.length; i++){
      tiles[i].y += vy;
    }

    // Comprobar la ficha más baja
    if(tiles.length > 0){
      var first = tiles[0];
      if(first.y > H){
        if(first.state === 0){
          // Perdiste por saltarte la nota
          errTile = { c: first.c, y: H - ch };
          die('Te saltaste una tecla');
        } else {
          // Ya fue tocada, sacarla del arreglo
          tiles.shift();
          // Añadir nueva ficha si quedan notas en la canción
          var last = tiles[tiles.length - 1];
          var nextNoteIdx = last ? last.noteIdx + 1 : songIdx;
          if(nextNoteIdx < currSong.seq.length){
            var spawnY = last ? last.y - ch : -ch;
            addTile(spawnY, nextNoteIdx);
          }
        }
      }
    }
  }

  // Desvanecer luces de carril
  for(var c=0; c<cols; c++){
    if(laneGlow[c] > 0) laneGlow[c] -= 0.05;
  }

  // --- DRAWING ---
  ctx.save();
  if(shakeTime > 0){
    var sx = (Math.random() - 0.5) * 8 * (shakeTime / 12);
    var sy = (Math.random() - 0.5) * 8 * (shakeTime / 12);
    ctx.translate(sx, sy);
    shakeTime--;
  }

  // Fondo oscuro con degradado concert
  var bgGrad = ctx.createLinearGradient(0, 0, 0, H);
  bgGrad.addColorStop(0, '#0a0d1a');
  bgGrad.addColorStop(1, '#05070d');
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, W, H);

  // Resplandor de carril pulsado
  for(var c=0; c<cols; c++){
    if(laneGlow[c] > 0){
      var lg = ctx.createLinearGradient(0, 0, 0, H);
      lg.addColorStop(0, 'rgba(0,245,212,' + (laneGlow[c] * 0.05) + ')');
      lg.addColorStop(1, 'rgba(0,245,212,' + (laneGlow[c] * 0.38) + ')');
      ctx.fillStyle = lg;
      ctx.fillRect(c * cw, 0, cw, H);
    }
  }

  // Líneas divisorias de carril con estilo láser sutil
  ctx.strokeStyle = 'rgba(255,255,255,0.06)';
  ctx.lineWidth = 2;
  for(var i=1; i<cols; i++){
    ctx.beginPath();
    ctx.moveTo(i * cw, 0);
    ctx.lineTo(i * cw, H);
    ctx.stroke();
  }

  // Zona de golpeo / Strike Line
  var strikeGrad = ctx.createLinearGradient(0, strikeY - 12, 0, strikeY + 12);
  strikeGrad.addColorStop(0, 'rgba(0,245,212,0)');
  strikeGrad.addColorStop(0.5, 'rgba(0,245,212,0.65)');
  strikeGrad.addColorStop(1, 'rgba(0,245,212,0)');
  ctx.fillStyle = strikeGrad;
  ctx.fillRect(0, strikeY - 12, W, 24);

  ctx.strokeStyle = '#00f5d4';
  ctx.lineWidth = 2;
  ctx.shadowColor = '#00f5d4';
  ctx.shadowBlur = 8;
  ctx.beginPath();
  ctx.moveTo(0, strikeY);
  ctx.lineTo(W, strikeY);
  ctx.stroke();
  ctx.shadowBlur = 0;

  // Teclas guía en la base (Pedales / Guías táctiles)
  for(var c=0; c<cols; c++){
    var isPressed = (laneGlow[c] > 0.3);
    var keyY = H - 55;
    var keyH = 50;
    var keyX = c * cw + 6;
    var keyW = cw - 12;

    ctx.fillStyle = isPressed ? 'rgba(0,245,212,0.3)' : 'rgba(255,255,255,0.04)';
    roundRect(ctx, keyX, keyY, keyW, keyH, 8);
    ctx.fill();

    ctx.strokeStyle = isPressed ? '#00f5d4' : 'rgba(255,255,255,0.12)';
    ctx.lineWidth = 1.5;
    ctx.stroke();

    // Símbolo musical en tecla
    var syms = ['♪', '♫', '♬', '♩'];
    ctx.fillStyle = isPressed ? '#00f5d4' : '#64748b';
    ctx.font = 'bold 16px -apple-system, sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText(syms[c % syms.length], c * cw + cw / 2, keyY + 32);
  }

  // Ondas expansivas (Ripples)
  for(var r = ripples.length - 1; r >= 0; r--){
    var rp = ripples[r];
    rp.r += 3.5;
    rp.alpha -= 0.04;
    if(rp.alpha <= 0){
      ripples.splice(r, 1);
    } else {
      ctx.strokeStyle = rp.color;
      ctx.lineWidth = 2.5;
      ctx.globalAlpha = Math.max(0, rp.alpha);
      ctx.beginPath();
      ctx.arc(rp.x, rp.y, rp.r, 0, Math.PI * 2);
      ctx.stroke();
    }
  }
  ctx.globalAlpha = 1;

  // Fichas de piano
  for(var i=0; i<tiles.length; i++){
    var t = tiles[i];
    var tx = t.c * cw + 4;
    var ty = t.y;
    var tw = cw - 8;
    var th = ch - 6;

    if(t.state === 1){
      // Ficha tocada: gris translúcido elegante
      ctx.fillStyle = 'rgba(255,255,255,0.08)';
      roundRect(ctx, tx, ty, tw, th, 10);
      ctx.fill();
    } else {
      // Ficha activa: Obsidian Black con degradado premium y bordes neón
      var tileGrad = ctx.createLinearGradient(tx, ty, tx, ty + th);
      if(t.isBonus){
        tileGrad.addColorStop(0, '#ffd166');
        tileGrad.addColorStop(1, '#f77f00');
      } else {
        tileGrad.addColorStop(0, '#1c2236');
        tileGrad.addColorStop(1, '#0c0f1c');
      }
      ctx.fillStyle = tileGrad;
      roundRect(ctx, tx, ty, tw, th, 10);
      ctx.fill();

      // Borde resplandeciente
      ctx.strokeStyle = t.isBonus ? '#ffd166' : '#00f5d4';
      ctx.lineWidth = t.isBonus ? 2.5 : 1.5;
      ctx.stroke();

      // Brillo acrílico superior
      var glossGrad = ctx.createLinearGradient(tx, ty, tx, ty + 24);
      glossGrad.addColorStop(0, 'rgba(255,255,255,0.35)');
      glossGrad.addColorStop(1, 'rgba(255,255,255,0.02)');
      ctx.fillStyle = glossGrad;
      roundRect(ctx, tx + 2, ty + 2, tw - 4, 22, 6);
      ctx.fill();

      // Icono en la ficha
      ctx.fillStyle = t.isBonus ? '#000' : 'rgba(0,245,212,0.7)';
      ctx.font = 'bold 15px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(t.isBonus ? '★ 2X' : '♪', tx + tw / 2, ty + th / 2 + 5);
    }

    // Efecto de flash al tocar
    if(t.flash > 0){
      ctx.fillStyle = 'rgba(255,255,255,' + t.flash + ')';
      roundRect(ctx, tx, ty, tw, th, 10);
      ctx.fill();
      t.flash -= 0.1;
    }
  }

  // Ficha de error roja
  if(errTile){
    var ex = errTile.c * cw + 4;
    var ey = errTile.y;
    var ew = cw - 8;
    var eh = ch - 6;
    ctx.fillStyle = '#ff0055';
    roundRect(ctx, ex, ey, ew, eh, 10);
    ctx.fill();

    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 4;
    ctx.beginPath();
    ctx.moveTo(ex + 25, ey + 25); ctx.lineTo(ex + ew - 25, ey + eh - 25);
    ctx.moveTo(ex + ew - 25, ey + 25); ctx.lineTo(ex + 25, ey + eh - 25);
    ctx.stroke();
  }

  // Partículas
  for(var p = particles.length - 1; p >= 0; p--){
    var pt = particles[p];
    pt.x += pt.vx;
    pt.y += pt.vy;
    pt.vy += 0.15; // Gravedad
    pt.alpha -= pt.decay;

    if(pt.alpha <= 0){
      particles.splice(p, 1);
    } else {
      ctx.globalAlpha = Math.max(0, pt.alpha);
      ctx.fillStyle = pt.color;
      ctx.beginPath();
      ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
      ctx.fill();
    }
  }
  ctx.globalAlpha = 1;

  // Popups flotantes de juicio (PERFECT, GREAT, etc.)
  for(var u = popups.length - 1; u >= 0; u--){
    var po = popups[u];
    po.y += po.vy;
    po.scale = Math.max(1.0, po.scale - 0.03);
    po.alpha -= 0.025;

    if(po.alpha <= 0){
      popups.splice(u, 1);
    } else {
      ctx.save();
      ctx.globalAlpha = Math.max(0, po.alpha);
      ctx.translate(po.x, po.y);
      ctx.scale(po.scale, po.scale);
      ctx.font = '900 16px -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillStyle = po.color;
      ctx.shadowColor = po.color;
      ctx.shadowBlur = 10;
      ctx.fillText(po.text, 0, 0);
      ctx.restore();
    }
  }

  // Resplandor de fiebre (Fever Mode) en bordes
  if(combo >= 20){
    var pulse = 0.5 + 0.5 * Math.sin(Date.now() / 150);
    ctx.strokeStyle = 'rgba(255,0,128,' + (pulse * 0.45) + ')';
    ctx.lineWidth = 6;
    ctx.strokeRect(3, 3, W - 6, H - 6);
  }

  ctx.restore();
  requestAnimationFrame(frame);
}

// Iniciar componentes
renderSongList();
resetGame();
frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🎹 PIANO TILES PRO · IKAIBOT-MD By Liu",
        "¡Toca las teclas al ritmo de las mejores melodías del mundo!"
    )
}
handler.help = ['piano', 'tiles']
handler.tags = ['juegos']
handler.command = /^(piano|tiles)$/i
handler.group = true

export default handler
