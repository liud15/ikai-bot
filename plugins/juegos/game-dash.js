// 🔲 GEOMETRY DASH — Juego HTML5 interactivo · Comando: .dash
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
*{margin:0;padding:0;box-sizing:border-box;user-select:none;-webkit-tap-highlight-color:transparent}
html,body{background:transparent;font-family:-apple-system,sans-serif;padding:8px;overflow:hidden}
.w{width:100%;max-width:420px;background:#111;border-radius:12px;padding:16px;border:2px solid #333;box-shadow:0 10px 30px rgba(0,0,0,0.8)}
.hdr{display:flex;justify-content:space-between;color:#fff;margin-bottom:12px;font-weight:900;text-transform:uppercase;font-style:italic}
.tt{color:#00ffcc;font-size:18px;letter-spacing:1px;text-shadow:0 0 10px rgba(0,255,204,0.5)}
.sc{color:#ff0055;font-size:18px;text-shadow:0 0 10px rgba(255,0,85,0.5)}
.ar{position:relative;width:100%;background:#0a0a0a;border-radius:8px;border:2px solid #222;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges;touch-action:none}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.8);color:#fff;font-weight:900;font-size:16px;letter-spacing:1px;pointer-events:none;backdrop-filter:blur(3px)}
.ov em{font-style:normal;color:#ff0055;font-size:26px;display:block;margin-bottom:8px;text-shadow:0 0 10px #ff0055}
.ov span{color:#00ffcc;font-size:11px;margin-top:10px;text-transform:uppercase;animation:pl 1s infinite alternate}
.ov.h{display:none}
@keyframes pl{from{opacity:0.5}to{opacity:1}}
.ft{text-align:center;color:#444;font-size:10px;font-weight:700;margin-top:10px}
</style>
<body>
<div class="w">
<div class="hdr"><div class="tt">IKAIBOT DASH</div><div class="sc" id="sc">0%</div></div>
<div class="ar">
<canvas id="cv" width="300" height="180"></canvas>
<div class="ov" id="ov">TOCA PARA SALTAR<span>(Cuidado con los pinchos)</span></div>
</div>
<div class="ft">BEST: <span id="hi">0</span>% · Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=300, H=180;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var ovE=document.getElementById('ov');

// --- MUSIC SYNTH (Techno Beat) ---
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
function noise(dur, vol, type) {
  var a = ac(); if(!a)return;
  try {
     var bs = a.createBufferSource();
     var bf = a.createBuffer(1, a.sampleRate * dur, a.sampleRate);
     var d = bf.getChannelData(0);
     for(var i=0; i<d.length; i++) d[i] = (Math.random()*2-1);
     bs.buffer = bf;
     if(type==='lp') { // Lowpass for kicks
        var f = a.createBiquadFilter(); f.type='lowpass'; f.frequency.value=400;
        bs.connect(f);
        var g = a.createGain(); g.gain.setValueAtTime(vol||0.5, a.currentTime); g.gain.exponentialRampToValueAtTime(0.01, a.currentTime+dur);
        f.connect(g); g.connect(a.destination);
     } else { // Highpass for hats/crash
        var f = a.createBiquadFilter(); f.type='highpass'; f.frequency.value=5000;
        bs.connect(f);
        var g = a.createGain(); g.gain.setValueAtTime(vol||0.5, a.currentTime); g.gain.exponentialRampToValueAtTime(0.01, a.currentTime+dur);
        f.connect(g); g.connect(a.destination);
     }
     bs.start(a.currentTime);
  }catch(e){}
}

var floorY = 150;
var pX = 60, pY = floorY, pW = 15, pH = 15;
var vY = 0, grav = 0.50, jumpF = -6.6;
var pRot = 0;
var isGrounded = true;
var currentLevel = 0;
var levels = [
  {
    name: "1. STEREO MADNESS",
    spd: 3.0, hue: 200, endDist: 8000,
    seq: [349,0,349,0,311,349,0,415,0,466,0,0,523,0,523,0,466,523,0,622,0,698,0,0,554,0,554,0,523,523,0,0]
  },
  {
    name: "2. BACK ON TRACK",
    spd: 3.2, hue: 130, endDist: 9000,
    seq: [330,0,330,0,370,0,330,0,294,0,294,0,277,0,247,0,330,0,330,0,370,0,392,0,370,0,330,0,294,0,330,0]
  },
  {
    name: "3. POLARGEIST",
    spd: 3.4, hue: 280, endDist: 10000,
    seq: [440,0,523,0,659,0,523,0,440,0,330,0,440,0,494,0,523,0,587,0,659,0,587,0,523,0,494,0,392,0,440,0]
  }
];

var vx = 3.0;
var st = 0, score = 0, best = 0, dist = 0;
var obs = [];
var spawnTimer = 0;
var parts = [];

var hueBg = 200, targetHue = 200;
var musicTimer = 0, step = 0;
var globalScroll = 0;
var deadTimer = 0;

try{best=parseInt(localStorage.getItem('ik_dash'))||0}catch(e){}
hiE.textContent = best;

function reset(action){
  if(action === 'next'){
    currentLevel++;
    if(currentLevel >= levels.length) currentLevel = 0;
  } else if(action === 'full'){
    currentLevel = 0;
  }
  var lvl = levels[currentLevel];
  pY = floorY; vY = 0; pRot = 0; isGrounded = true;
  vx = lvl.spd; st = 1; score = 0; dist = 0;
  obs = []; parts = []; step = 0;
  spawnTimer = W;
  hueBg = lvl.hue; targetHue = lvl.hue;
  ovE.className = 'ov h';
  scE.textContent = '0%';
  document.querySelector('.tt').textContent = lvl.name;
}

function die(){
  st = 2; deadTimer = 0;
  tone(100, 0.8, 'sawtooth', 0.8, 20);
  noise(0.6, 1.0, 'hp');
  for(var i=0; i<30; i++){
    parts.push({
      x: pX+pW/2, y: pY-pH/2,
      vx: (Math.random()-0.5)*12, vy: (Math.random()-1)*10,
      s: 2+Math.random()*4, a: 1, type: 'g'
    });
  }
  var p = Math.floor(score);
  if(p > best){ best = p; try{localStorage.setItem('ik_dash',best)}catch(e){} }
  hiE.textContent = best;
  ovE.innerHTML = '<em>¡DESTRUIDO!</em>'+p+'% COMPLETADO<span>Espera...</span>';
  ovE.className = 'ov';
}

var isHolding = false;
function tap(){
  if(st === 0) { reset('full'); return; }
  if(st === 2) { 
     if(deadTimer > 60) reset('retry');
     return; 
  }
  if(st === 3) {
     if(deadTimer > 60) {
        if(currentLevel < levels.length - 1) reset('next');
        else reset('full');
     }
     return;
  }
}

var lastTime = Date.now();
function frame(){
  var now = Date.now();
  var dt = now - lastTime;
  lastTime = now;
  
  if(st === 1){
    var lvl = levels[currentLevel];
    // Music Engine
    if(now - musicTimer > 107) {
      musicTimer = now;
      if(step % 4 === 0){
        noise(0.1, 0.2, 'hp');
        tone(60, 0.3, 'sine', 0.6, 10);
      } else if(step % 4 === 2){
        noise(0.1, 0.2, 'hp');
      }
      
      var f = lvl.seq[step % 32];
      if(f) tone(f, 0.15, 'square', 0.15);
      
      if(step % 32 === 0) targetHue = (targetHue + 70) % 360;
      step++;
    }
    
    // Physics
    var lastPy = pY;
    
    if(isHolding && isGrounded){
      vY = jumpF;
      isGrounded = false;
      tone(400, 0.1, 'square', 0.1, 600);
    }
    
    vY += grav;
    pY += vY;
    dist += vx;
    score = Math.min(100, (dist / lvl.endDist) * 100);
    scE.textContent = Math.floor(score) + '%';
    
    if(score >= 100) {
       st = 3; deadTimer = 0;
       tone(440, 0.2, 'square', 0.2);
       setTimeout(function(){ tone(554, 0.2, 'square', 0.2); }, 200);
       setTimeout(function(){ tone(659, 0.4, 'square', 0.2); }, 400);
       
       if(currentLevel < levels.length - 1) {
          ovE.innerHTML = '<em>¡NIVEL '+ (currentLevel+1) +' SUPERADO!</em><span>Toca para el siguiente nivel</span>';
       } else {
          ovE.innerHTML = '<em>¡JUEGO COMPLETADO!</em>¡TE PASASTE TODO!<span>Toca para reiniciar desde cero</span>';
       }
       ovE.className = 'ov';
       return; // Stop physics processing
    }
    
    // Speed up
    vx += 0.0006; 

    globalScroll += vx;
    
    var currentFloor = floorY;
    var groundedThisFrame = false;
    
    // Check Obstacles & Collisions
    for(var i=0; i<obs.length; i++){
      var o = obs[i];
      o.x -= vx;
      
      var oLeft = o.x, oRight = o.x + o.w;
      var oTop = o.y - o.h;
      var pRight = pX + pW, pLeft = pX;
      var pTop = pY - pH, pBot = pY;
      
      if(o.t === 1){ // BLOCK
        if(pRight > oLeft && pLeft < oRight){
          if(lastPy <= oTop && pY >= oTop && vY >= 0){
             // Landed on block
             currentFloor = oTop;
             pY = oTop;
             vY = 0;
             groundedThisFrame = true;
          } else if(pBot > oTop && pTop < o.y){
             // Crashed into side/bottom
             die();
          }
        }
      } else { // SPIKE
        // Shrink hitbox slightly for fairness
        if(pRight > oLeft+5 && pLeft < oRight-5 && pBot > oTop+7 && pTop < o.y){
          die();
        }
      }
    }
    
    if(!groundedThisFrame && pY >= floorY){
      pY = floorY;
      vY = 0;
      groundedThisFrame = true;
    }
    
    isGrounded = groundedThisFrame;
    
    if(isGrounded){
      // Snap rotation to nearest 90 deg
      pRot = Math.round(pRot / (Math.PI/2)) * (Math.PI/2);
    } else {
      pRot += 0.12; // Spin in air
    }
    
    // Trail particles
    if(step % 2 === 0){
      parts.push({x: pX+pW/2, y: pY-pH/2, rot: pRot, a: 0.5, type: 't'});
    }
    
    // Spawn Logic
    spawnTimer -= vx;
    if(spawnTimer <= 0){
      var r = Math.random();
      if(r < 0.25){
        // 1 Spike
        obs.push({x: W, y: floorY, w: 15, h: 15, t: 0});
        spawnTimer = 70 + Math.random()*40;
      } else if(r < 0.45){
        // 2 Spikes
        obs.push({x: W, y: floorY, w: 15, h: 15, t: 0});
        obs.push({x: W+15, y: floorY, w: 15, h: 15, t: 0});
        spawnTimer = 90 + Math.random()*50;
      } else if(r < 0.65){
        // 3 Spikes!
        obs.push({x: W, y: floorY, w: 15, h: 15, t: 0});
        obs.push({x: W+15, y: floorY, w: 15, h: 15, t: 0});
        obs.push({x: W+30, y: floorY, w: 15, h: 15, t: 0});
        spawnTimer = 110 + Math.random()*50;
      } else if(r < 0.85){
        // Block step
        obs.push({x: W, y: floorY, w: 15, h: 15, t: 1});
        obs.push({x: W+15, y: floorY, w: 30, h: 30, t: 1});
        obs.push({x: W+45, y: floorY, w: 15, h: 15, t: 1});
        spawnTimer = 120 + Math.random()*50;
      } else {
        // Block with spike on top
        obs.push({x: W, y: floorY, w: 30, h: 15, t: 1});
        obs.push({x: W+7.5, y: floorY-15, w: 15, h: 15, t: 0});
        spawnTimer = 100 + Math.random()*50;
      }
    }
    
    // Cleanup obs
    if(obs.length > 0 && obs[0].x < -50) obs.shift();
  }
  
  if(st === 2 || st === 3) deadTimer++;
  if(st === 2 && deadTimer > 60) ovE.querySelector('span').textContent = 'Toca para reiniciar';
  if(st === 3 && deadTimer > 60) ovE.querySelector('span').textContent = 'Toca para continuar';
  
  // Update particles
  for(var i=parts.length-1; i>=0; i--){
    var p = parts[i];
    if(p.type === 'g'){
      p.x += p.vx; p.vy += grav; p.y += p.vy; p.a -= 0.02;
    } else {
      p.x -= vx; p.a -= 0.05;
    }
    if(p.a <= 0) parts.splice(i, 1);
  }
  
  // -- DRAWING --
  // Background lerp
  var diff = targetHue - hueBg;
  if(Math.abs(diff) > 180) diff -= Math.sign(diff)*360;
  hueBg = (hueBg + diff*0.05) % 360;
  if(hueBg < 0) hueBg += 360;
  
  x.fillStyle = 'hsl('+hueBg+', 60%, 15%)';
  x.fillRect(0, 0, W, H);
  
  // BG Grid
  x.strokeStyle = 'rgba(255,255,255,0.05)';
  x.lineWidth = 1;
  for(var i=0; i<20; i++){
    x.beginPath(); x.moveTo(0, i*20); x.lineTo(W, i*20); x.stroke();
    var gx = (i*20 - (globalScroll*0.5)%20);
    x.beginPath(); x.moveTo(gx, 0); x.lineTo(gx, floorY); x.stroke();
  }
  
  // Floor
  x.fillStyle = 'hsl('+hueBg+', 70%, 25%)';
  x.fillRect(0, floorY, W, H-floorY);
  x.fillStyle = '#fff'; x.fillRect(0, floorY, W, 2);
  
  // Draw Obstacles
  for(var i=0; i<obs.length; i++){
    var o = obs[i];
    if(o.t === 1){
      // Block
      x.fillStyle = 'hsl('+hueBg+', 80%, 40%)';
      x.fillRect(o.x, o.y - o.h, o.w, o.h);
      x.strokeStyle = '#fff'; x.lineWidth=1;
      x.strokeRect(o.x, o.y - o.h, o.w, o.h);
    } else {
      // Spike
      x.fillStyle = '#ff0055'; // Neon pink/red
      x.beginPath();
      x.moveTo(o.x + o.w/2, o.y - o.h);
      x.lineTo(o.x + o.w, o.y);
      x.lineTo(o.x, o.y);
      x.fill();
      x.strokeStyle = '#fff'; x.lineWidth=1;
      x.stroke();
    }
  }
  
  // Draw Particles
  for(var i=0; i<parts.length; i++){
    var p = parts[i];
    x.save();
    x.translate(p.x, p.y);
    if(p.type==='t') x.rotate(p.rot);
    x.globalAlpha = p.a;
    x.fillStyle = p.type==='g' ? '#ff0055' : '#00ffcc';
    var s = p.s || pW;
    x.fillRect(-s/2, -s/2, s, s);
    x.restore();
  }
  
  // Draw Player
  if(st !== 2){
    x.save();
    x.translate(pX + pW/2, pY - pH/2);
    x.rotate(pRot);
    x.fillStyle = '#00ffcc';
    x.fillRect(-pW/2, -pH/2, pW, pH);
    // Face / Eye
    x.fillStyle = '#111';
    x.fillRect(2, -4, 4, 4);
    x.fillStyle = '#fff';
    x.fillRect(3, -3, 2, 2);
    x.strokeStyle = '#fff'; x.lineWidth = 1.5;
    x.strokeRect(-pW/2, -pH/2, pW, pH);
    x.restore();
  }
  
  requestAnimationFrame(frame);
}

cv.addEventListener('pointerdown', function(e){ e.preventDefault(); isHolding = true; tap(); });
window.addEventListener('pointerup', function(e){ isHolding = false; });
window.addEventListener('pointercancel', function(e){ isHolding = false; });
frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🔲 GEOMETRY DASH · IKAIBOT-MD By Liu",
        "Toca para saltar, cuidado con los pinchos · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['dash', 'geometry']
handler.tags = ['juegos']
handler.command = /^(dash|geometry)$/i
handler.group = true

export default handler
