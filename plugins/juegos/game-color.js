// 🌈 COLOR SWITCH — Juego HTML5 interactivo · Comando: .color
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
.w{width:100%;max-width:420px;background:#1a1a1a;border-radius:12px;padding:16px;border:2px solid #333;box-shadow:0 10px 30px rgba(0,0,0,0.8)}
.hdr{display:flex;justify-content:space-between;color:#fff;margin-bottom:12px;font-weight:900}
.tt{font-size:20px;letter-spacing:1px;background:linear-gradient(90deg,#32E1FF,#FF0080,#F9E500,#9000FF);-webkit-background-clip:text;-webkit-text-fill-color:transparent}
.sc{color:#fff;font-size:20px}
.ar{position:relative;width:100%;background:#111;border-radius:8px;border:2px solid #222;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges;touch-action:none}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(0,0,0,0.8);color:#fff;font-weight:900;font-size:18px;letter-spacing:1px;pointer-events:none;backdrop-filter:blur(3px)}
.ov em{font-style:normal;color:#fff;font-size:28px;display:block;margin-bottom:8px;text-align:center}
.ov span{color:#888;font-size:12px;margin-top:10px;text-transform:uppercase}
.ov.h{display:none}
.ft{text-align:center;color:#444;font-size:11px;font-weight:700;margin-top:10px}
</style>
<body>
<div class="w">
<div class="hdr"><div class="tt">COLOR SWITCH</div><div class="sc" id="sc">0</div></div>
<div class="ar">
<canvas id="cv" width="300" height="420"></canvas>
<div class="ov" id="ov">TOCA PARA SALTAR<span>Pasa por tu mismo color</span></div>
</div>
<div class="ft">BEST: <span id="hi">0</span> · Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=300, H=420;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var ovE=document.getElementById('ov');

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

var colors = ['#32E1FF', '#FF0080', '#F9E500', '#9000FF'];
var cIdx = 0;
var pY = H - 100, vY = 0, grav = 0.28, jumpF = -5.5;
var cameraY = 0;
var st = 0, score = 0, best = 0;
var obs = [], stars = [], parts = [];
var deadTimer = 0;

try{best=parseInt(localStorage.getItem('ik_color'))||0}catch(e){}
hiE.textContent = best;

function spawnGroup(y) {
  var type = Math.floor(Math.random()*2);
  var dir = Math.random() < 0.5 ? 1 : -1;
  obs.push({y: y, rot: 0, spd: (0.015 + Math.random()*0.015)*dir, type: type, passed: false});
  stars.push({y: y - 130, active: true});
}

function reset(){
  pY = H - 100; vY = 0; cameraY = 0; 
  st = 1; score = 0; deadTimer = 0;
  cIdx = Math.floor(Math.random()*4);
  obs = []; stars = []; parts = [];
  
  for(var i=0; i<3; i++) spawnGroup(H - 280 - i*280);
  
  ovE.className = 'ov h';
  scE.textContent = '0';
  tone(300, 0.1, 'sine', 0.1);
  vY = jumpF; // Auto jump on start
}

function die(msg){
  st = 2; deadTimer = 0;
  tone(150, 0.5, 'sawtooth', 0.4, 50); // Error drop
  
  for(var i=0; i<40; i++){
    parts.push({
      x: W/2, y: pY,
      vx: (Math.random()-0.5)*12, vy: (Math.random()-0.5)*12,
      c: colors[cIdx], a: 1
    });
  }
  
  if(score > best){ best = score; try{localStorage.setItem('ik_color',best)}catch(e){} }
  hiE.textContent = best;
  ovE.innerHTML = '<em style="color:'+colors[cIdx]+'">'+msg+'</em><span>Toca para reiniciar</span>';
  ovE.className = 'ov';
}

function checkRingHit(oy, rot, radius, thickness) {
  var d = pY - oy;
  var br = 7; // ball radius
  var inner = radius - thickness/2;
  var outer = radius + thickness/2;
  
  // If ball Y is intersecting the ring boundary
  if(Math.abs(d) < outer + br && Math.abs(d) > inner - br) {
      // Are we hitting the bottom (d>0) or top (d<0)?
      var targetAngle = (d > 0) ? Math.PI/2 : Math.PI*1.5;
      
      // Shift by PI/4 because segments are drawn centered on cardinal axes
      var angle = (targetAngle + Math.PI/4) - rot;
      while(angle < 0) angle += Math.PI*2;
      angle = angle % (Math.PI*2);
      
      var quad = Math.floor(angle / (Math.PI/2));
      
      if(quad !== cIdx) {
         die("¡COLOR EQUIVOCADO!");
      }
  }
}

function drawRing(y, rot, radius, thick) {
  x.save();
  x.translate(W/2, y - cameraY);
  x.rotate(rot);
  x.lineWidth = thick;
  for(var i=0; i<4; i++){
    x.beginPath();
    x.strokeStyle = colors[i];
    x.arc(0, 0, radius, i*Math.PI/2 - Math.PI/4, (i+1)*Math.PI/2 - Math.PI/4);
    x.stroke();
  }
  x.restore();
}

function frame(){
  if(st === 1) {
    vY += grav;
    pY += vY;
    
    // Camera Follow
    if(pY < cameraY + H/2) {
      cameraY = pY - H/2;
    }
    
    // Death by falling
    if(pY > cameraY + H) {
      die("CAÍSTE AL VACÍO");
    }
    
    // Infinite Generation
    if(obs.length > 0 && obs[obs.length-1].y > cameraY - H) {
      spawnGroup(obs[obs.length-1].y - 280);
    }
    // Cleanup
    if(obs.length > 0 && obs[0].y > cameraY + H + 100) obs.shift();
    if(stars.length > 0 && stars[0].y > cameraY + H + 100) stars.shift();
  }
  
  if(st === 2) deadTimer++;
  
  // -- DRAW --
  x.fillStyle = '#111';
  x.fillRect(0, 0, W, H);
  
  // BG Pattern (Stars)
  x.fillStyle = '#222';
  for(var i=0; i<15; i++){
    var gy = ((i*60) - cameraY*0.5) % Math.max(H, 900);
    if(gy < 0) gy += Math.max(H, 900);
    x.beginPath(); x.arc(W/2 + Math.sin(i)*100, gy, 2, 0, Math.PI*2); x.fill();
  }
  
  // Draw Stars (Color Changers)
  for(var i=0; i<stars.length; i++){
    var s = stars[i];
    if(!s.active) continue;
    
    if(st === 1 && Math.abs(pY - s.y) < 18) {
       s.active = false;
       var old = cIdx;
       while(cIdx === old) cIdx = Math.floor(Math.random()*4);
       tone(800, 0.2, 'triangle', 0.2); // Pick up
       
       // Burst effect
       for(var j=0; j<15; j++){
         parts.push({
           x: W/2, y: s.y,
           vx: (Math.random()-0.5)*8, vy: (Math.random()-0.5)*8,
           c: '#fff', a: 1
         });
       }
    }
    
    x.save();
    x.translate(W/2, s.y - cameraY);
    var sc = 1 + Math.sin(Date.now()*0.005)*0.15; // Pulse
    x.scale(sc, sc);
    for(var j=0; j<4; j++){
      x.beginPath();
      x.fillStyle = colors[j];
      x.moveTo(0,0);
      x.arc(0, 0, 10, j*Math.PI/2, (j+1)*Math.PI/2);
      x.fill();
    }
    x.restore();
  }
  
  // Draw Obstacles & Check Collisions
  for(var i=0; i<obs.length; i++){
    var o = obs[i];
    if(st === 1) o.rot += o.spd;
    
    drawRing(o.y, o.rot, 60, 14);
    if(st === 1) checkRingHit(o.y, o.rot, 60, 14);
    
    if(o.type === 1) { // Double ring
      drawRing(o.y, -o.rot*1.5, 38, 10);
      if(st === 1) checkRingHit(o.y, -o.rot*1.5, 38, 10);
    }
    
    if(st === 1 && pY < o.y && !o.passed) {
       o.passed = true;
       score++; scE.textContent = score;
       tone(600, 0.1, 'sine', 0.2); // Pass point
    }
  }
  
  // Draw Particles
  for(var i=parts.length-1; i>=0; i--){
    var p = parts[i];
    p.x += p.vx; 
    if(p.c !== '#fff') p.vy += grav; // Gravity only for death parts
    p.y += p.vy; 
    p.a -= 0.03;
    if(p.a <= 0) { parts.splice(i, 1); continue; }
    
    x.globalAlpha = p.a;
    x.fillStyle = p.c;
    x.beginPath(); x.arc(p.x, p.y - cameraY, p.c==='#fff'?3:4, 0, Math.PI*2); x.fill();
    x.globalAlpha = 1;
  }
  
  // Draw Ball
  if(st !== 2) {
    x.beginPath();
    x.fillStyle = colors[cIdx];
    x.arc(W/2, pY - cameraY, 8, 0, Math.PI*2);
    x.fill();
    
    // Glow
    x.fillStyle = 'rgba(255,255,255,0.4)';
    x.beginPath(); x.arc(W/2 - 2, pY - cameraY - 2, 3, 0, Math.PI*2); x.fill();
  }
  
  requestAnimationFrame(frame);
}

cv.addEventListener('pointerdown', function(e){
  e.preventDefault();
  if(st === 0) { reset(); return; }
  if(st === 2 && deadTimer > 30) { reset(); return; }
  if(st === 1) {
    vY = jumpF;
    tone(300, 0.1, 'sine', 0.1);
  }
});

// Initial draw
x.fillStyle = '#111'; x.fillRect(0,0,W,H);
frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🌈 COLOR SWITCH · IKAIBOT-MD By Liu",
        "Pasa a través de tu mismo color · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['color', 'switch']
handler.tags = ['juegos']
handler.command = /^(color|switch)$/i
handler.group = true

export default handler
