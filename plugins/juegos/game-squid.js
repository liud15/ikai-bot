// 🦑 SQUID GAME: Luz Verde, Luz Roja — Comando: .squid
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
html,body{background:transparent;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:8px;overflow:hidden}
.w{width:100%;max-width:420px;background:#1e1e24;border-radius:16px;padding:20px;box-shadow:0 4px 20px rgba(0,0,0,.35)}
.top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:14px}
.br{color:#f72585;font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:700}
.nm{color:#fff;font-size:18px;font-weight:800;margin-top:2px}
.ri{text-align:right}
.sc{color:#4cc9f0;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.sb{color:#6b7681;font-size:10px;margin-top:2px;text-transform:uppercase}
.ar{position:relative;width:100%;background:#e9c46a;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;letter-spacing:1px;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.8);background:rgba(0,0,0,0.6)}
.ov em{font-style:normal;color:#f72585;font-size:20px;display:block;margin-bottom:4px;text-align:center;}
.ov span{color:#fff;font-size:11px;font-weight:500;margin-top:6px}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT SQUID</div><div class="nm">Luz Verde, Luz Roja</div></div>
<div class="ri"><div class="sc" id="tm">45.0s</div><div class="sb">TIEMPO</div></div>
</div>
<div class="ar">
<canvas id="cv" width="240" height="320"></canvas>
<div class="ov" id="ov">TOCA PARA CORRER<span>¡No te muevas en luz roja!</span></div>
</div>
<div class="ft">Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=240,H=320;
var tmE=document.getElementById('tm');
var ovE=document.getElementById('ov');

var st=0; // 0: idle, 1: play, 2: dead, 3: win
var pY=290;
var finishY=70;
var globalTime=45.0;
var stepAnim=false;

var lightState=0; // 0: Green, 1: Yellow (Warning), 2: Red
var lightTimer=2000;
var blood = null;

// --- AUDIO SYNTH ---
var AC=null;
function ac(){
  if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return null}}
  if(AC.state==='suspended'){try{AC.resume()}catch(e){}}
  return AC;
}
function tone(f, dur, type, vol, slide) {
  var a = ac(); if(!a)return;
  try{
    var t = a.currentTime;
    var o = a.createOscillator(), g = a.createGain();
    o.type = type || 'sine';
    o.frequency.setValueAtTime(f, t);
    if(slide) o.frequency.exponentialRampToValueAtTime(slide, t+dur);
    g.gain.setValueAtTime(vol||0.1, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t+dur);
    o.connect(g); g.connect(a.destination);
    o.start(t); o.stop(t+dur+0.05);
  }catch(e){}
}
function noise(dur, vol) {
  var a = ac(); if(!a)return;
  try {
     var bs = a.createBufferSource();
     var bf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
     var d = bf.getChannelData(0);
     for(var i=0; i<d.length; i++) d[i] = (Math.random()*2-1);
     bs.buffer = bf;
     var g = a.createGain();
     g.gain.setValueAtTime(vol||0.5, a.currentTime);
     g.gain.exponentialRampToValueAtTime(0.01, a.currentTime+dur);
     bs.connect(g); g.connect(a.destination);
     bs.start(a.currentTime);
  }catch(e){}
}

var song = [
  {f: 370, d: 250}, {f: 370, d: 250}, {f: 370, d: 400}, // Mu gung hwa
  {f: 392, d: 250}, {f: 370, d: 400},                   // kko ci
  {f: 329, d: 250}, {f: 294, d: 400},                   // pie ot
  {f: 329, d: 300}, {f: 370, d: 300}, {f: 370, d: 600}  // seum ni da
];
var songIdx=0;
var songSpeed=1.0;
var songTimer=0;
var nextNoteTime=0;

function resetGreenLight(){
  songSpeed = 0.6 + Math.random() * 0.6; // random speed each turn
  var totalSongTime = 0;
  for(var i=0; i<song.length; i++) totalSongTime += song[i].d * songSpeed;
  lightState = 0;
  lightTimer = totalSongTime + 100; // Turn right after song ends!
  songIdx = 0;
  songTimer = 0;
  nextNoteTime = 0;
}

function reset(){
  pY=290; globalTime=45.0; st=1;
  blood=null; stepAnim=false;
  resetGreenLight();
  ovE.className='ov h';
  tmE.style.color='#4cc9f0';
}

function die(msg){
  st=2;
  blood = {x: 120, y: pY}; // fixed W/2 statically
  ovE.innerHTML='<em>ELIMINADO</em>'+msg+'<span>Toca para reintentar</span>';
  ovE.className='ov';
  noise(0.4, 1.0); // Gunshot snap
  tone(100, 0.6, 'sawtooth', 0.8, 30); // Body thud
}

function win(){
  st=3;
  ovE.innerHTML='<em>¡SOBREVIVISTE!</em>Cruzaste la línea a tiempo<span>Toca para jugar de nuevo</span>';
  ovE.className='ov';
  tone(440, 0.2, 'square', 0.1); 
  setTimeout(function(){ tone(554, 0.2, 'square', 0.1); }, 200); 
  setTimeout(function(){ tone(659, 0.4, 'square', 0.1); }, 400); 
}

function tap(){
  if(st===0 || st===2 || st===3){ reset(); return; }
  if(st===1){
    if(lightState===2){
      die("Te moviste en LUZ ROJA");
      return;
    }
    pY -= 6; 
    stepAnim = !stepAnim; 
    tone(150, 0.1, 'triangle', 0.1); // Step sound
    if(pY <= finishY) win();
  }
}

var lastTime=Date.now();
function frame(){
  var now = Date.now();
  var dt = now - lastTime;
  lastTime = now;
  
  if(st===1){
    globalTime -= dt/1000;
    if(globalTime<=0){
      globalTime=0;
      die("Se acabó el tiempo");
    }
    tmE.textContent = globalTime.toFixed(1) + 's';
    if(globalTime<10) tmE.style.color='#f72585';
    
    // Light and Song logic synced
    lightTimer -= dt;
    
    if(lightState === 0) {
      songTimer += dt;
      if(songIdx < song.length && songTimer >= nextNoteTime) {
        var note = song[songIdx];
        var dur = note.d * songSpeed;
        // Creepy music box sound
        tone(note.f, dur/1000 - 0.03, 'sine', 0.25);
        nextNoteTime += dur;
        songIdx++;
      }
    }
    
    if(lightTimer <= 0){
      if(lightState === 0){ // green -> warning
        lightState = 1;
        lightTimer = 500 + Math.random()*200;
        tone(700, 0.5, 'sine', 0.15, 300); // Warning slide down
      } else if(lightState === 1){ // warning -> red
        lightState = 2;
        lightTimer = 2000 + Math.random()*1500;
        tone(200, 0.4, 'square', 0.2, 50); // Mechanical stop
      } else if(lightState === 2){ // red -> green
        resetGreenLight();
      }
    }
  }
  
  // -- DRAWING --
  // Arena background (Sand)
  x.fillStyle='#e9c46a'; x.fillRect(0, finishY, W, H-finishY);
  // Sand texture
  x.fillStyle='#d4a373';
  for(var i=0; i<30; i++) x.fillRect((i*37)%W, finishY + (i*53)%(H-finishY), 2, 2);
  
  // Wall at top (Sky painted wall)
  x.fillStyle='#87CEEB'; x.fillRect(0,0,W,finishY-10);
  // Clouds on wall
  x.fillStyle='#fff';
  x.beginPath(); x.arc(40, 20, 10, 0, Math.PI*2); x.arc(55, 15, 12, 0, Math.PI*2); x.arc(70, 20, 10, 0, Math.PI*2); x.fill();
  x.beginPath(); x.arc(180, 25, 12, 0, Math.PI*2); x.arc(200, 20, 15, 0, Math.PI*2); x.arc(220, 25, 12, 0, Math.PI*2); x.fill();
  
  // Spooky dead tree
  x.fillStyle='#4a3728';
  x.fillRect(W/2 + 25, 15, 12, finishY-15);
  x.beginPath(); x.moveTo(W/2+31, 30); x.lineTo(W/2+15, 15); x.stroke();
  
  // Finish line
  x.fillStyle='#d62828'; x.fillRect(0, finishY-10, W, 10);
  x.fillStyle='#fff'; x.fillRect(0, finishY-3, W, 2);
  
  // Doll (Younghee)
  var dx = W/2, dy = 35;
  x.save();
  x.translate(dx, dy);
  // Legs
  x.fillStyle='#fff'; x.fillRect(-5, 20, 4, 12); x.fillRect(2, 20, 4, 12);
  x.fillStyle='#111'; x.fillRect(-6, 30, 6, 4);  x.fillRect(1, 30, 6, 4);

  if(lightState === 0){
    // Back
    x.fillStyle='#fee440'; x.beginPath(); x.arc(0, -5, 15, 0, Math.PI); x.fill(); // Yellow sleeves
    x.fillStyle='#fca311'; x.beginPath(); x.moveTo(0, -10); x.lineTo(-13, 22); x.lineTo(13, 22); x.fill(); // Orange dress
    x.fillStyle='#111'; x.beginPath(); x.arc(0, -14, 12, 0, Math.PI*2); x.fill(); // Head back
    x.fillRect(-16, -12, 6, 12); x.fillRect(10, -12, 6, 12); // Pigtails
    x.fillStyle='#00c878'; x.font="14px sans-serif"; x.textAlign="center"; x.fillText("🟢 LUZ VERDE", 0, finishY-5);
  } else if(lightState === 1){
    // Profile
    x.fillStyle='#fee440'; x.beginPath(); x.arc(0, -5, 15, 0, Math.PI); x.fill(); 
    x.fillStyle='#fca311'; x.beginPath(); x.moveTo(0, -10); x.lineTo(-11, 22); x.lineTo(11, 22); x.fill(); 
    x.fillStyle='#111'; x.beginPath(); x.arc(0, -14, 12, 0, Math.PI*2); x.fill();
    x.fillStyle='#ffcdb2'; x.beginPath(); x.arc(3, -14, 11, 0, Math.PI*2); x.fill(); // Face profile
    x.fillStyle='#111'; x.beginPath(); x.arc(9, -16, 1.5, 0, Math.PI*2); x.fill(); // Eye
    x.fillRect(-5, -25, 10, 5); x.fillRect(-14, -10, 5, 10); // Hair details
    x.fillStyle='#fee440'; x.font="14px sans-serif"; x.textAlign="center"; x.fillText("🟡 ¡ATENTO!", 0, finishY-5);
  } else {
    // Front (Red Eyes)
    x.fillStyle='#fee440'; x.beginPath(); x.arc(0, -5, 15, 0, Math.PI); x.fill(); 
    x.fillStyle='#fca311'; x.beginPath(); x.moveTo(0, -10); x.lineTo(-15, 22); x.lineTo(15, 22); x.fill(); 
    x.fillStyle='#e85d04'; x.fillRect(-3, -10, 6, 15); // Dress lines
    x.fillStyle='#ffcdb2'; x.beginPath(); x.arc(0, -14, 12, 0, Math.PI*2); x.fill(); // Face
    // Hair Bangs
    x.fillStyle='#111'; x.beginPath(); x.arc(0, -16, 12.5, Math.PI, 0); x.fill(); x.fillRect(-12, -23, 24, 8);
    // Pigtails
    x.beginPath(); x.arc(-15, -8, 5, 0, Math.PI*2); x.arc(15, -8, 5, 0, Math.PI*2); x.fill();
    x.fillRect(-18, -8, 6, 11); x.fillRect(12, -8, 6, 11);
    x.fillStyle='#9d4edd'; x.fillRect(-18, -10, 6, 3); x.fillRect(12, -10, 6, 3); // Clips
    // Eyes
    x.fillStyle='#d62828'; x.beginPath(); x.arc(-4, -14, 2.5, 0, Math.PI*2); x.arc(4, -14, 2.5, 0, Math.PI*2); x.fill();
    x.fillStyle='#fff'; x.beginPath(); x.arc(-4, -14, 1, 0, Math.PI*2); x.arc(4, -14, 1, 0, Math.PI*2); x.fill();
    x.fillStyle='rgba(230, 57, 70, 0.4)'; x.beginPath(); x.arc(-7, -10, 2, 0, Math.PI*2); x.arc(7, -10, 2, 0, Math.PI*2); x.fill();
    x.fillStyle='#d62828'; x.font="14px sans-serif"; x.textAlign="center"; x.fillText("🔴 LUZ ROJA", 0, finishY-5);
    // Laser scan
    x.fillStyle='rgba(214, 40, 40, 0.15)'; x.beginPath(); x.moveTo(0, -14); x.lineTo(-120, 300); x.lineTo(120, 300); x.fill();
  }
  x.restore();
  
  // Blood
  if(blood){
    x.fillStyle='#9d0208';
    x.beginPath(); x.arc(blood.x, blood.y+10, 16, 0, Math.PI*2); x.fill();
    x.beginPath(); x.arc(blood.x-12, blood.y+15, 8, 0, Math.PI*2); x.fill();
    x.beginPath(); x.arc(blood.x+14, blood.y+5, 10, 0, Math.PI*2); x.fill();
    x.beginPath(); x.arc(blood.x-5, blood.y+22, 6, 0, Math.PI*2); x.fill();
  }
  
  // Player
  var px = W/2, py = pY;
  x.save();
  x.translate(px, py);
  if(st===2){ x.rotate(Math.PI/2); x.translate(15, -15); }
  
  // Shadow
  x.fillStyle='rgba(0,0,0,0.2)';
  x.beginPath(); x.ellipse(0, 18, 8, 3, 0, 0, Math.PI*2); x.fill();
  
  // Legs (animated)
  x.strokeStyle='#1b4332'; x.lineWidth=4.5; x.lineCap='round';
  if(st===1 && stepAnim) {
      x.beginPath(); x.moveTo(-4, 8); x.lineTo(-8, 16); x.stroke(); // Left leg up
      x.beginPath(); x.moveTo(4, 8); x.lineTo(2, 18); x.stroke();   // Right leg down
      x.strokeStyle='#fff'; x.lineWidth=1;
      x.beginPath(); x.moveTo(-8, 13); x.lineTo(-8, 15); x.stroke(); // Stripe
  } else {
      x.beginPath(); x.moveTo(-4, 8); x.lineTo(-2, 18); x.stroke(); // Left leg down
      x.beginPath(); x.moveTo(4, 8); x.lineTo(8, 16); x.stroke();   // Right leg up
      x.strokeStyle='#fff'; x.lineWidth=1;
      x.beginPath(); x.moveTo(-2, 13); x.lineTo(-2, 15); x.stroke(); // Stripe
  }
  
  // Torso
  x.fillStyle='#2d6a4f'; x.fillRect(-7, -5, 14, 15);
  x.fillStyle='#1b4332'; x.fillRect(-1, -5, 2, 15); // Zipper
  x.fillStyle='#fff'; x.fillRect(-8, -4, 2, 10); x.fillRect(6, -4, 2, 10); // Arm stripes
  
  // Chest Number
  x.fillStyle='#fff'; x.fillRect(-5, -2, 10, 6);
  x.fillStyle='#2d6a4f'; x.font='bold 5px sans-serif'; x.textAlign='center'; x.fillText('456', 0, 3);
  
  // Arms (Animated)
  x.strokeStyle='#2d6a4f'; x.lineWidth=3.5;
  if(st===1 && stepAnim) {
      x.beginPath(); x.moveTo(-7, -4); x.lineTo(-10, 2); x.stroke(); // Left out
      x.beginPath(); x.moveTo(7, -4); x.lineTo(9, 6); x.stroke();    // Right in
  } else {
      x.beginPath(); x.moveTo(-7, -4); x.lineTo(-9, 6); x.stroke();  // Left in
      x.beginPath(); x.moveTo(7, -4); x.lineTo(10, 2); x.stroke();   // Right out
  }
  
  // Head
  x.fillStyle='#ffcdb2'; x.beginPath(); x.arc(0, -11, 6.5, 0, Math.PI*2); x.fill();
  x.fillStyle='#3a2618'; x.beginPath(); x.arc(0, -12, 6.5, Math.PI, 0); x.fill(); x.fillRect(-6.5, -12, 13, 3);
  
  x.restore();

  requestAnimationFrame(frame);
}

cv.addEventListener('pointerdown', function(e){ e.preventDefault(); tap(); });
frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🦑 SQUID GAME · IKAIBOT-MD By Liu",
        "Luz Verde, Luz Roja · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['squid', 'luzroja']
handler.tags = ['juegos']
handler.command = /^(squid|luzroja|luzverde)$/i
handler.group = true

export default handler
