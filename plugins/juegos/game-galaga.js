// 🚀 GALAGA SPACE SHOOTER — Versión "Robusta" (Poderes, Jefes, Enemigos Disparan)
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
.w{width:100%;max-width:420px;background:#111424;border-radius:12px;padding:16px;border:2px solid #232b4b;box-shadow:0 10px 30px rgba(0,0,0,0.8)}
.hdr{display:flex;justify-content:space-between;color:#fff;margin-bottom:12px;font-weight:900;align-items:center}
.tt{font-size:22px;letter-spacing:1px;color:#00ffcc;text-shadow:0 0 8px rgba(0,255,204,0.6)}
.sc{color:#ff0055;font-size:22px}
.wpn{color:#00ffcc;font-size:12px;margin-right:10px;vertical-align:middle;background:#1a203a;padding:4px 8px;border-radius:4px}
.ar{position:relative;width:100%;background:#04060f;border-radius:8px;border:2px solid #1a203a;overflow:hidden;box-shadow:inset 0 0 20px rgba(0,0,0,0.8)}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges;touch-action:none}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(4,6,15,0.85);color:#fff;font-weight:900;font-size:18px;letter-spacing:1px;pointer-events:none;backdrop-filter:blur(2px)}
.ov em{font-style:normal;color:#ff0055;font-size:28px;display:block;margin-bottom:8px;text-align:center}
.ov span{color:#8892b0;font-size:12px;margin-top:10px;text-transform:uppercase;text-align:center;max-width:80%}
.ov.h{display:none}
.ft{text-align:center;color:#49567a;font-size:11px;font-weight:700;margin-top:10px}
</style>
<body>
<div class="w">
<div class="hdr">
  <div class="tt">SPACE SHOOTER</div>
  <div><span class="wpn" id="wpn">LVL 1</span><span class="sc" id="sc">0</span></div>
</div>
<div class="ar">
<canvas id="cv" width="200" height="280"></canvas>
<div class="ov" id="ov">TOCA PARA EMPEZAR<span>Mantén tocado el lado izquierdo o derecho. Destruye al jefe a los 30 ptos.</span></div>
</div>
<div class="ft">BEST: <span id="hi">0</span> · Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=200, H=280;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var wpnE=document.getElementById('wpn');
var ovE=document.getElementById('ov');

// --- AUDIO SYNTH ---
var AC=null;
function ac(){
  if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return null}}
  if(AC.state==='suspended'){try{AC.resume()}catch(e){}}
  return AC;
}
function s_shoot(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='square'; o.frequency.setValueAtTime(880, t); o.frequency.exponentialRampToValueAtTime(220, t+0.1);
    g.gain.setValueAtTime(0.04, t); g.gain.exponentialRampToValueAtTime(0.001, t+0.1);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.1);
  }catch(e){}
}
function s_hit(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='triangle'; o.frequency.setValueAtTime(200, t); o.frequency.exponentialRampToValueAtTime(80, t+0.1);
    g.gain.setValueAtTime(0.1, t); g.gain.linearRampToValueAtTime(0.01, t+0.1);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.1);
  }catch(e){}
}
function s_exp(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(20, t+0.4);
    g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.01, t+0.4);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.4);
  }catch(e){}
}
function s_pwrup(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='sine'; o.frequency.setValueAtTime(400, t); o.frequency.exponentialRampToValueAtTime(800, t+0.3);
    g.gain.setValueAtTime(0.1, t); g.gain.linearRampToValueAtTime(0.01, t+0.3);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.3);
  }catch(e){}
}

var pX=W/2, pY=H-30;
var isHolding=false, touchDir=0;
var st=0, score=0, best=0, frameCnt=0, spawnTimer=0, deadTimer=0;
var bullets=[], enemies=[], parts=[], stars=[], eBullets=[], powerups=[];
var boss=null, weapon=1, nextBoss=30, shake=0;

for(var i=0;i<40;i++) stars.push({x:Math.random()*W, y:Math.random()*H, s:Math.random()*2+1});

try{best=parseInt(localStorage.getItem('ik_galaga'))||0}catch(e){}
hiE.textContent = best;

function spawnPart(x, y, c, n){
  for(var i=0; i<(n||1); i++){
    parts.push({
      x: x, y: y,
      vx: (Math.random()-0.5)*6, vy: (Math.random()-0.5)*6,
      c: c, life: 15+Math.random()*20
    });
  }
}

function reset(){
  st=1; score=0; pX=W/2; frameCnt=0; spawnTimer=60; deadTimer=0;
  bullets=[]; enemies=[]; parts=[]; eBullets=[]; powerups=[];
  boss=null; weapon=1; nextBoss=30; shake=0;
  scE.textContent='0'; wpnE.textContent='LVL 1';
  ovE.className='ov h';
}

function die(){
  if(st===2) return;
  st=2; deadTimer=0; s_exp(); shake=15;
  spawnPart(pX, pY, '#00ffcc', 40);
  spawnPart(pX, pY, '#ffaa00', 20);
  if(score>best){best=score;try{localStorage.setItem('ik_galaga',best)}catch(e){}}
  hiE.textContent=best;
  ovE.innerHTML='<em>NAVE DESTRUIDA</em>'+score+' PUNTOS<span>Toca para reiniciar</span>';
  ovE.className='ov';
}

function frame(){
  if(st===1){
    frameCnt++;
    
    // Background bass thump
    if(frameCnt % 20 === 0) {
      var f = (frameCnt % 80 === 0) ? 65 : 55;
      var a = ac(); if(a) {
        try{
          var t = a.currentTime, o = a.createOscillator(), g = a.createGain();
          o.type = 'sawtooth'; o.frequency.setValueAtTime(f, t);
          g.gain.setValueAtTime(0.08, t); g.gain.exponentialRampToValueAtTime(0.01, t+0.2);
          var fq = a.createBiquadFilter(); fq.type='lowpass'; fq.frequency.value = 300;
          o.connect(fq); fq.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.2);
        }catch(e){}
      }
    }
    
    // Player Movement
    if(isHolding) pX += touchDir * 4.5;
    if(pX < 12) pX = 12;
    if(pX > W-12) pX = W-12;
    
    // Shooting
    if(frameCnt % (weapon===3 ? 8 : 12) === 0) {
      if(weapon===1){
         bullets.push({x:pX-6, y:pY-10, vx:0}); bullets.push({x:pX+6, y:pY-10, vx:0});
      }else if(weapon===2){
         bullets.push({x:pX-10, y:pY-10, vx:0}); bullets.push({x:pX, y:pY-14, vx:0}); bullets.push({x:pX+10, y:pY-10, vx:0});
      }else{
         bullets.push({x:pX, y:pY-10, vx:-1.5}); bullets.push({x:pX, y:pY-14, vx:0}); bullets.push({x:pX, y:pY-10, vx:1.5});
      }
      s_shoot();
    }
    
    // Boss Spawning
    if(score >= nextBoss && !boss) {
      boss = {x:W/2, y:-40, hp: 40+(nextBoss*0.5), maxHp: 40+(nextBoss*0.5), vx: 1.5+(nextBoss*0.01), t:0};
      nextBoss += 40; s_pwrup();
    }
    
    // Spawning Normal Enemies
    if(!boss) {
      spawnTimer--;
      if(spawnTimer <= 0){
        var t = Math.random() > 0.6 ? 1 : 0; // 0=Alien, 1=Meteor
        var hp = t===1 ? 3 : 1;
        enemies.push({
           x: 20 + Math.random()*(W-40), y: -20,
           w: t===1 ? 22 : 16, h: t===1 ? 22 : 16,
           hp: hp, type: t,
           vx: t===0 ? (Math.random()>0.5?1.5:-1.5) : 0,
           vy: t===1 ? 1.5 + score*0.015 : 2.0 + score*0.01,
           ang: 0
        });
        // Random Powerup Drop
        if(Math.random() < 0.08) powerups.push({x: 20+Math.random()*(W-40), y:-10, vy:1.5});
        spawnTimer = Math.max(15, 60 - score*0.6);
      }
    } else {
      // Boss Logic
      if(boss.y < 40) boss.y += 1.0;
      else {
        boss.x += boss.vx;
        if(boss.x < 30 || boss.x > W-30) boss.vx *= -1;
        boss.t++;
        if(boss.t % Math.max(20, 50 - score*0.1) === 0) {
          eBullets.push({x:boss.x-15, y:boss.y+15, vx:-1, vy:3});
          eBullets.push({x:boss.x, y:boss.y+20, vx:0, vy:3.5});
          eBullets.push({x:boss.x+15, y:boss.y+15, vx:1, vy:3});
          s_shoot(); // boss shoots
        }
      }
    }
    
    // Update Bullets
    for(var i=bullets.length-1; i>=0; i--){
      bullets[i].y -= 8;
      bullets[i].x += bullets[i].vx;
      if(bullets[i].y < -10) bullets.splice(i, 1);
    }
    
    // Update Enemy Bullets
    for(var i=eBullets.length-1; i>=0; i--){
      var b = eBullets[i]; b.y += b.vy; b.x += b.vx;
      if(Math.abs(pX - b.x) < 8 && Math.abs(pY - b.y) < 8){ die(); break; }
      if(b.y > H+10) eBullets.splice(i, 1);
    }
    
    // Update Powerups
    for(var i=powerups.length-1; i>=0; i--){
      var p = powerups[i]; p.y += p.vy;
      if(Math.abs(pX - p.x) < 15 && Math.abs(pY - p.y) < 15){
        weapon = Math.min(weapon+1, 3);
        score += 5; scE.textContent=score;
        wpnE.textContent = weapon === 3 ? 'MAX' : 'LVL '+weapon;
        powerups.splice(i, 1); s_pwrup();
        spawnPart(p.x, p.y, '#00ffcc', 10);
      } else if (p.y > H+10) powerups.splice(i, 1);
    }
    
    // Boss Hit Detection
    if(boss) {
       for(var j=bullets.length-1; j>=0; j--){
          var b = bullets[j];
          if(Math.abs(b.x - boss.x) < 30 && Math.abs(b.y - boss.y) < 20) {
             boss.hp--; bullets.splice(j,1); spawnPart(b.x, b.y, '#fff', 3);
             if(boss.hp <= 0) {
                shake = 15; s_exp(); 
                setTimeout(s_pwrup, 400); // fanfare
                for(var k=0; k<60; k++) spawnPart(boss.x+(Math.random()-0.5)*40, boss.y+(Math.random()-0.5)*40, '#ff0055', 2);
                score += 20; scE.textContent=score;
                powerups.push({x: boss.x, y: boss.y, vy: 1.5});
                boss = null; break;
             } else {
                s_hit();
             }
          }
       }
    }
    
    // Update Normal Enemies
    for(var i=enemies.length-1; i>=0; i--){
      var e = enemies[i];
      e.y += e.vy; e.x += e.vx;
      if(e.type===1) e.ang += 0.05; 
      
      if(e.type===0 && (e.x < e.w/2 || e.x > W - e.w/2)) e.vx *= -1; // Alien bounce
      if(e.type===0 && Math.random() < 0.008 + score*0.0001) {
         eBullets.push({x: e.x, y: e.y+10, vx:0, vy:3}); // Alien shoot
      }
      
      if(e.y > H + 30) { enemies.splice(i, 1); continue; }
      
      var dx = pX - e.x, dy = pY - e.y;
      if(dx*dx + dy*dy < Math.pow(e.w/2 + 8, 2)){
        die(); break;
      }
      
      var hit = false;
      for(var j=bullets.length-1; j>=0; j--){
        var b = bullets[j];
        if(Math.abs(b.x - e.x) < e.w/2 + 2 && Math.abs(b.y - e.y) < e.h/2 + 6){
           hit = true; bullets.splice(j, 1); spawnPart(b.x, b.y, '#fff', 3); break;
        }
      }
      if(hit){
        e.hp--;
        if(e.hp <= 0){
           s_exp(); score++; scE.textContent = score;
           spawnPart(e.x, e.y, e.type===1 ? '#a0522d' : '#ff0055', 12);
           enemies.splice(i, 1);
        } else { s_hit(); }
      }
    }
  }
  
  if(st===2) deadTimer++;
  
  // Stars Parallax
  for(var i=0; i<stars.length; i++){
    stars[i].y += stars[i].s * (st===1 ? 2.5 : 0.5);
    if(stars[i].y > H) { stars[i].y = -10; stars[i].x = Math.random()*W; }
  }
  
  // Update Parts
  for(var i=parts.length-1; i>=0; i--){
    parts[i].x += parts[i].vx; parts[i].y += parts[i].vy; parts[i].life--;
    if(parts[i].life <= 0) parts.splice(i, 1);
  }
  
  // -- DRAW --
  x.fillStyle = '#04060f'; x.fillRect(0,0,W,H);
  
  x.save();
  if(shake > 0.5){
     x.translate(Math.random()*shake - shake/2, Math.random()*shake - shake/2);
     shake *= 0.9;
  }
  
  // Draw Stars
  x.fillStyle = '#fff';
  for(var i=0; i<stars.length; i++){
    var s = stars[i];
    x.globalAlpha = 0.3 + (Math.sin(s.y*0.1)*0.3);
    x.fillRect(s.x, s.y, s.s, s.s);
  }
  x.globalAlpha = 1;
  
  // Draw Powerups
  for(var i=0; i<powerups.length; i++){
    var p = powerups[i]; var glow = Math.abs(Math.sin(frameCnt/10))*4;
    x.fillStyle = '#00ffcc'; x.beginPath(); x.arc(p.x, p.y, 7, 0, 7); x.fill();
    x.fillStyle = 'rgba(0,255,204,0.4)'; x.beginPath(); x.arc(p.x, p.y, 7+glow, 0, 7); x.fill();
    x.fillStyle = '#000'; x.font = '10px sans-serif'; x.textAlign='center'; x.fillText('P', p.x, p.y+4);
  }
  
  // Draw Parts
  for(var i=0; i<parts.length; i++){
    x.fillStyle = parts[i].c; x.fillRect(parts[i].x, parts[i].y, 2, 2);
  }
  
  // Draw Bullets
  x.fillStyle = '#00ffcc';
  for(var i=0; i<bullets.length; i++){
    x.fillRect(bullets[i].x-1, bullets[i].y-4, 2, 8);
    x.fillStyle = 'rgba(0,255,204,0.4)'; x.fillRect(bullets[i].x-2, bullets[i].y-5, 4, 10);
    x.fillStyle = '#00ffcc';
  }
  // Draw Enemy Bullets
  x.fillStyle = '#ff3300';
  for(var i=0; i<eBullets.length; i++){
    x.beginPath(); x.arc(eBullets[i].x, eBullets[i].y, 3, 0, 7); x.fill();
    x.fillStyle='rgba(255,50,0,0.5)'; x.beginPath(); x.arc(eBullets[i].x, eBullets[i].y, 6, 0, 7); x.fill();
    x.fillStyle='#ff3300';
  }
  
  // Draw Boss
  if(boss) {
    x.save(); x.translate(boss.x, boss.y);
    x.fillStyle = '#ff0055'; x.fillRect(-30, -10, 60, 20); // main
    x.fillStyle = '#222'; x.fillRect(-20, -15, 40, 30); // core
    x.fillStyle = '#5cb8ff'; x.fillRect(-10, -5, 20, 10); // eye
    x.fillStyle = '#555'; x.fillRect(-25, 10, 10, 15); x.fillRect(15, 10, 10, 15); // cannons
    // Health bar
    x.fillStyle = '#333'; x.fillRect(-30, -25, 60, 4);
    x.fillStyle = '#ffea00'; x.fillRect(-30, -25, 60*(boss.hp/boss.maxHp), 4);
    x.restore();
  }
  
  // Draw Enemies
  for(var i=0; i<enemies.length; i++){
    var e = enemies[i];
    x.save(); x.translate(e.x, e.y);
    if(e.type === 1) {
      x.rotate(e.ang);
      x.fillStyle = '#a0522d'; x.beginPath();
      x.moveTo(-10, -8); x.lineTo(4, -11); x.lineTo(11, 2); x.lineTo(6, 10);
      x.lineTo(-5, 11); x.lineTo(-11, 4); x.fill();
      x.strokeStyle = '#5c2e16'; x.lineWidth=2; x.stroke();
    } else {
      x.fillStyle = '#ff0055'; x.fillRect(-8, -4, 16, 8);
      x.fillStyle = '#222'; x.fillRect(-4, -6, 8, 4); 
      x.fillStyle = '#ffea00'; x.fillRect(-6, 4, 4, 2); x.fillRect(2, 4, 4, 2);
      x.fillStyle = 'rgba(255,0,85,0.4)'; x.beginPath(); x.arc(0,0,12,0,7); x.fill(); 
    }
    x.restore();
  }
  
  // Draw Player
  if(st !== 2){
    x.save(); x.translate(pX, pY);
    x.fillStyle = '#fff'; x.beginPath(); x.moveTo(0, -12); x.lineTo(6, 4); x.lineTo(-6, 4); x.fill();
    x.fillStyle = '#00ffcc'; 
    x.beginPath(); x.moveTo(0, -2); x.lineTo(12, 6); x.lineTo(8, 10); x.lineTo(4, 4); x.fill();
    x.beginPath(); x.moveTo(0, -2); x.lineTo(-12, 6); x.lineTo(-8, 10); x.lineTo(-4, 4); x.fill();
    if(st === 1 && frameCnt % 4 < 2) {
      x.fillStyle = '#ffaa00'; x.beginPath(); x.moveTo(-3, 4); x.lineTo(3, 4); x.lineTo(0, 12); x.fill();
    }
    x.restore();
  }
  
  x.restore(); // end shake
  
  requestAnimationFrame(frame);
}

// Touch Handling
function handleTouch(e){
  e.preventDefault();
  if(st===0){ reset(); return; }
  if(st===2 && deadTimer>30){ reset(); return; }
  if(st===1){
    isHolding = true;
    var rect = cv.getBoundingClientRect();
    var cx = (e.touches && e.touches.length>0) ? e.touches[0].clientX : e.clientX;
    touchDir = (cx - rect.left < rect.width/2) ? -1 : 1;
  }
}
cv.addEventListener('pointerdown', handleTouch);
cv.addEventListener('pointermove', function(e){
  if(st===1 && isHolding){
    var rect = cv.getBoundingClientRect();
    var cx = (e.touches && e.touches.length>0) ? e.touches[0].clientX : e.clientX;
    touchDir = (cx - rect.left < rect.width/2) ? -1 : 1;
  }
});
window.addEventListener('pointerup', function(){ isHolding=false; });
window.addEventListener('pointercancel', function(){ isHolding=false; });

frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🚀 GALAGA / SPACE SHOOTER · IKAIBOT-MD By Liu",
        "Toca izquierda/derecha para moverte · Destruye al jefe · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['nave', 'galaga']
handler.tags = ['juegos']
handler.command = /^(nave|galaga)$/i
handler.group = true

export default handler
