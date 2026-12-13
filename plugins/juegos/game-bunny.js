// 🐰 YEAH BUNNY CLONE — Versión "Pixel Art" (Sprites procedurales)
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
.w{width:100%;max-width:420px;background:#f5f0eb;border-radius:12px;padding:16px;border:2px solid #e1d8cd;box-shadow:0 10px 30px rgba(0,0,0,0.15)}
.hdr{display:flex;justify-content:space-between;color:#554c41;margin-bottom:12px;font-weight:900;align-items:center}
.tt{font-size:22px;letter-spacing:1px;color:#ff8800;text-shadow:0 1px 0 #cc6600}
.sc{color:#88cc00;font-size:22px;text-shadow:0 1px 0 #558800}
.ar{position:relative;width:100%;background:#5cb8ff;border-radius:8px;border:2px solid #3a82cc;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges;touch-action:none}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;background:rgba(92,184,255,0.85);color:#fff;font-weight:900;font-size:18px;letter-spacing:1px;pointer-events:none;backdrop-filter:blur(2px)}
.ov em{font-style:normal;color:#ffea00;font-size:32px;display:block;margin-bottom:8px;text-align:center;text-shadow:0 2px 4px rgba(0,0,0,0.3)}
.ov span{color:#fff;font-size:12px;margin-top:10px;text-transform:uppercase;text-align:center;max-width:80%;text-shadow:0 1px 2px rgba(0,0,0,0.3)}
.ov.h{display:none}
.ft{text-align:center;color:#b2a698;font-size:11px;font-weight:700;margin-top:10px}
</style>
<body>
<div class="w">
<div class="hdr"><div class="tt">YEAH BUNNY!</div><div class="sc">🥕 <span id="sc">0</span></div></div>
<div class="ar">
<canvas id="cv" width="180" height="200"></canvas>
<div class="ov" id="ov">TOCA PARA EMPEZAR<span>Salta, rebota en paredes y pisa slimes</span></div>
</div>
<div class="ft">NIVEL: <span id="lvl">1</span>/4 · BEST: <span id="hi">0</span></div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=180, H=200, TS=20;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var lvlE=document.getElementById('lvl');
var ovE=document.getElementById('ov');

// --- GENERADOR DE SPRITES (PIXEL ART) ---
var sprites = {};
function mkSpr(id, w, h, map, cols) {
  var c = document.createElement('canvas'); c.width = w; c.height = h;
  var cx = c.getContext('2d');
  var r = map.split('|');
  for(var i=0; i<r.length; i++){
    for(var j=0; j<r[i].length; j++){
      if(cols[r[i][j]]) { cx.fillStyle = cols[r[i][j]]; cx.fillRect(j, i, 1, 1); }
    }
  }
  sprites[id] = c;
}
// Conejo (12x12)
mkSpr('B', 12, 12, "..ww..ww..|..ww..ww..|.wwwwwwww.|wwwkwwkwww|wwwwwwwwww|wwwppwwppw|.wwwwwwww.|..wwwwww..|...w..w...|..ww..ww..", {w:'#ffffff', k:'#000000', p:'#ffaaaa'});
// Slime (12x12)
mkSpr('S', 12, 12, "..........|..........|...pppp...|.pppppppp.|pppwwppwwp|pppkkppkkp|pppppppppp|pppppppppp|pp.pppp.pp|..........", {p:'#cc00ff', w:'#ffffff', k:'#000000'});
// Zanahoria (12x12)
mkSpr('C', 12, 12, "....gg....|...gggg...|....gg....|..oooooo..|..ooxxoo..|..oooooo..|...oooo...|...ooxo...|....oo....|.....o....", {g:'#11cc11', o:'#ff8800', x:'#ee6600'});

// Terreno
var tC = document.createElement('canvas'); tC.width=21; tC.height=20; var tX=tC.getContext('2d');
tX.fillStyle='#448822'; tX.fillRect(0,2,21,18); tX.fillStyle='#8f563b'; tX.fillRect(0,4,21,16); tX.fillStyle='#6bb333'; tX.fillRect(0,0,21,6);
tX.fillStyle='#7a452d'; tX.fillRect(2,8,2,2); tX.fillRect(8,14,2,2); tX.fillRect(14,10,2,2); tX.fillRect(4,16,2,2);
tX.fillStyle='#a86f52'; tX.fillRect(12,16,2,2); tX.fillRect(6,10,2,2);
sprites['T'] = tC;

// Nubes
var cC = document.createElement('canvas'); cC.width=40; cC.height=20; var cX=cC.getContext('2d');
cX.fillStyle='rgba(255,255,255,0.7)'; cX.beginPath(); cX.arc(10,12,8,0,7); cX.arc(20,10,10,0,7); cX.arc(30,12,8,0,7); cX.fill();
sprites['L'] = cC;

// Trampolín
var sC = document.createElement('canvas'); sC.width=20; sC.height=10; var sX=sC.getContext('2d');
sX.fillStyle='#888'; sX.fillRect(0,5,20,5); sX.fillRect(2,2,16,3); sX.fillStyle='#ffea00'; sX.fillRect(0,0,20,2);
sprites['P'] = sC;

// Bandera
var fC = document.createElement('canvas'); fC.width=20; fC.height=20; var fX=fC.getContext('2d');
fX.fillStyle='#888'; fX.fillRect(2,0,4,20); fX.fillStyle='#ff0055'; fX.fillRect(6,2,12,10); fX.fillStyle='#ffaa00'; fX.fillRect(8,4,4,4);
sprites['F'] = fC;

// Púas
var kC = document.createElement('canvas'); kC.width=20; kC.height=20; var kX=kC.getContext('2d');
kX.fillStyle='#aaa'; kX.fillRect(2,16,16,4); kX.fillStyle='#ccc'; kX.beginPath(); kX.moveTo(10,4); kX.lineTo(4,16); kX.lineTo(16,16); kX.fill();
kX.fillStyle='#fff'; kX.beginPath(); kX.moveTo(10,4); kX.lineTo(8,16); kX.lineTo(10,16); kX.fill();
sprites['^'] = kC;

var rawLevels = [
  [ // 1. Intro
    "........................................",
    "........................................",
    "........................................",
    "......................................F.",
    "..............................##########",
    ".........C..........C.......###.........",
    ".......#####.......###......#...........",
    ".P..........................#..^^.......",
    "#######.....#######...#######..#########",
    "#######.....#######...#######..#########"
  ],
  [ // 2. Springs
    "........................................",
    ".....................................F..",
    "...................................#####",
    "............................#......#....",
    "........C..........C........#......#....",
    ".......###........###.......#......#....",
    "............................#..^^..#....",
    ".P..........T...........T...#.####.#....",
    "######....#####.......#####.#.######....",
    "######....#####.......#####.#.######...."
  ],
  [ // 3. Slimes
    "..........................................",
    ".......................................F..",
    ".............................C......######",
    "...................C........###...........",
    ".......C..........###.....................",
    "......###.................E...............",
    ".............E..........#####.......^^....",
    ".P.........#####...................####...",
    "####................^..^.........###......",
    "####.#########################.###........"
  ],
  [ // 4. The Gauntlet
    "..................................................",
    "...............................................F..",
    "....................C.............C.........######",
    "............#......###......#....###......#.......",
    ".....C......#..........E....#.............#.......",
    "...###......#...^^...#####..#..........^..#.......",
    "........^...#.#####.........#..#######.####.......",
    ".P....#####.#...........T...#.............#.......",
    "####........#.........#####.#.............#.......",
    "####........#################.............########"
  ]
];

// --- AUDIO ---
var AC=null;
function ac(){
  if(!AC){try{AC=new(window.AudioContext||window.webkitAudioContext)()}catch(e){return null}}
  if(AC.state==='suspended'){try{AC.resume()}catch(e){}}
  return AC;
}
function s_jmp(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='triangle'; o.frequency.setValueAtTime(350, t); o.frequency.exponentialRampToValueAtTime(700, t+0.15);
    g.gain.setValueAtTime(0.1, t); g.gain.linearRampToValueAtTime(0.01, t+0.15);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.15);
  }catch(e){}
}
function s_car(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='sine'; o.frequency.setValueAtTime(800, t); o.frequency.exponentialRampToValueAtTime(1400, t+0.1);
    g.gain.setValueAtTime(0.15, t); g.gain.linearRampToValueAtTime(0.01, t+0.1);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.1);
  }catch(e){}
}
function s_die(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(50, t+0.3);
    g.gain.setValueAtTime(0.2, t); g.gain.linearRampToValueAtTime(0.01, t+0.3);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.3);
  }catch(e){}
}
function s_bop(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='square'; o.frequency.setValueAtTime(400, t); o.frequency.exponentialRampToValueAtTime(200, t+0.1);
    g.gain.setValueAtTime(0.1, t); g.gain.linearRampToValueAtTime(0.01, t+0.1);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.1);
  }catch(e){}
}
function s_win(){
  var a=ac(); if(!a)return;
  try{
    var t=a.currentTime, o=a.createOscillator(), g=a.createGain();
    o.type='square'; o.frequency.setValueAtTime(400, t);
    o.frequency.setValueAtTime(500, t+0.1); o.frequency.setValueAtTime(600, t+0.2);
    g.gain.setValueAtTime(0.1, t); g.gain.linearRampToValueAtTime(0.01, t+0.4);
    o.connect(g); g.connect(a.destination); o.start(t); o.stop(t+0.4);
  }catch(e){}
}

var pX, pY, vX, vY, w=12, h=12, jumps=0, isGrounded=false, wallSlide=0;
var mapGrid=[], carrots=[], spikes=[], slimes=[], springs=[], flag=null, parts=[];
var st=0, score=0, best=0, curLvl=0, deadTimer=0;

try{best=parseInt(localStorage.getItem('ik_bunny'))||0}catch(e){}
hiE.textContent = best;

function loadLvl(idx){
  if(idx >= rawLevels.length) idx = 0;
  var data = rawLevels[idx];
  mapGrid=[]; carrots=[]; spikes=[]; slimes=[]; springs=[]; flag=null; parts=[];
  for(var y=0; y<10; y++){
    mapGrid[y]=[];
    for(var j=0; j<data[y].length; j++){
      var c = data[y][j];
      mapGrid[y][j] = (c==='#' ? '#' : '.');
      if(c==='P') { pX = j*TS+4; pY = y*TS+8; vX = 2.8; }
      else if(c==='C') carrots.push({x:j*TS, y:y*TS, act:true});
      else if(c==='^') spikes.push({x:j*TS, y:y*TS});
      else if(c==='E') slimes.push({x:j*TS+4, y:y*TS+8, w:12, h:12, vx:1.2, dead:0});
      else if(c==='T') springs.push({x:j*TS, y:y*TS+10, w:20, h:10});
      else if(c==='F') flag={x:j*TS, y:y*TS};
    }
  }
  vY=0; jumps=0; isGrounded=false; wallSlide=0;
  lvlE.textContent = (idx+1);
}

function spawnParts(px, py, c, n){
  for(var i=0; i<n; i++) parts.push({x:px, y:py, vx:(Math.random()-0.5)*4, vy:(Math.random()-0.5)*4, c:c, l:10+Math.random()*15});
}

function die(){
  if(st===2) return;
  st=2; deadTimer=0; s_die();
  spawnParts(pX+w/2, pY+h/2, '#ffffff', 30);
  if(score>best){best=score;try{localStorage.setItem('ik_bunny',best)}catch(e){}}
  hiE.textContent=best;
  ovE.innerHTML='<em>AY NO...</em><span>Toca para reiniciar el nivel</span>';
  ovE.className='ov';
}

function win(){
  st=3; deadTimer=0; s_win();
  spawnParts(flag.x+10, flag.y+10, '#ffea00', 40);
  if(score>best){best=score;try{localStorage.setItem('ik_bunny',best)}catch(e){}}
  hiE.textContent=best;
  if(curLvl === rawLevels.length-1){
    ovE.innerHTML='<em>¡GANASTE!</em><span>¡Completaste todos los niveles! Toca para reiniciar</span>';
  } else {
    ovE.innerHTML='<em>¡BIEN HECHO!</em><span>Toca para el siguiente nivel</span>';
  }
  ovE.className='ov';
}

function isSolid(px, py){
  var tx = Math.floor(px/TS);
  var ty = Math.floor(py/TS);
  if(ty < 0) return false;
  if(ty >= 10 || tx < 0 || tx >= mapGrid[0].length) return true;
  return mapGrid[ty][tx] === '#';
}

function frame(){
  if(st===1){
    // X Physics
    pX += vX;
    var hw = false;
    if(vX > 0) {
      if(isSolid(pX+w, pY+0.1) || isSolid(pX+w, pY+h-1.1)) {
        hw = true; pX = Math.floor((pX+w)/TS)*TS - w;
      }
    } else if(vX < 0) {
      if(isSolid(pX, pY+0.1) || isSolid(pX, pY+h-1.1)) {
        hw = true; pX = Math.floor(pX/TS)*TS + TS;
      }
    }
    
    if(hw) {
      if(isGrounded) vX = -vX; 
      else { wallSlide = Math.sign(vX); vX = 0; } 
    }
    
    if(wallSlide !== 0) {
      var cx = (wallSlide===1) ? pX+w+1 : pX-1;
      if(!isSolid(cx, pY+0.1) && !isSolid(cx, pY+h-1.1)) {
        vX = wallSlide * 2.8; wallSlide = 0; // slip off
      }
    }
    
    // Y Physics
    if(wallSlide !== 0 && vY > 0) vY += 0.1; 
    else vY += 0.4; 
    if(vY > 8) vY = 8;
    
    pY += vY;
    isGrounded = false;
    
    if(vY > 0) { 
      if(isSolid(pX, pY+h) || isSolid(pX+w-0.1, pY+h)) {
        pY = Math.floor((pY+h)/TS)*TS - h;
        vY = 0; isGrounded = true; jumps = 0;
        if(wallSlide !== 0) { vX = -wallSlide * 2.8; wallSlide = 0; }
      }
    } else if(vY < 0) { 
      if(isSolid(pX, pY) || isSolid(pX+w-0.1, pY)) {
        pY = Math.floor(pY/TS)*TS + TS; vY = 0;
      }
    }
    
    if(pY > H+20) die();
    
    // Interactions
    var bcx = pX+w/2, bcy = pY+h/2;
    
    for(var i=0; i<carrots.length; i++) {
      var c = carrots[i];
      if(c.act && Math.abs(bcx - (c.x+10)) < 14 && Math.abs(bcy - (c.y+10)) < 14) {
        c.act = false; score++; scE.textContent=score; s_car(); spawnParts(c.x+10, c.y+10, '#ff8800', 8);
      }
    }
    for(var i=0; i<spikes.length; i++) {
      var s = spikes[i];
      if(Math.abs(bcx - (s.x+10)) < 10 && bcy > s.y + 10 && bcy < s.y + 24) die();
    }
    for(var i=0; i<springs.length; i++){
      var sp = springs[i];
      if(vY >= 0 && Math.abs(bcx - (sp.x+10)) < 14 && bcy > sp.y-4 && bcy < sp.y+14) {
        vY = -8.5; jumps = 1; wallSlide = 0; isGrounded = false; s_jmp(); spawnParts(sp.x+10, sp.y+5, '#ffea00', 6);
      }
    }
    for(var i=slimes.length-1; i>=0; i--){
      var sl = slimes[i];
      if(sl.dead > 0) { sl.dead--; if(sl.dead<=0) slimes.splice(i,1); continue; }
      
      sl.x += sl.vx;
      var chx = sl.vx > 0 ? sl.x+sl.w : sl.x;
      if(isSolid(chx, sl.y+sl.h/2) || !isSolid(chx, sl.y+sl.h+5)){
        sl.vx *= -1; sl.x += sl.vx;
      }
      
      if(Math.abs(bcx - (sl.x+sl.w/2)) < 12 && Math.abs(bcy - (sl.y+sl.h/2)) < 12) {
        if(vY > 0 && bcy < sl.y + 4) { 
          sl.dead = 15; vY = -5.5; jumps = 1; score+=5; scE.textContent=score; s_bop(); spawnParts(sl.x+6, sl.y+6, '#cc00ff', 6);
        } else {
          die();
        }
      }
    }
    
    if(flag && Math.abs(bcx - (flag.x+10)) < 14) win();
  }
  
  if(st===2 || st===3) deadTimer++;
  
  // Camera
  var mapW = (mapGrid[0] ? mapGrid[0].length * TS : W);
  var camX = pX - W/2 + w/2;
  if(camX < 0) camX = 0;
  if(camX > mapW - W) camX = mapW - W;
  camX = Math.floor(camX);
  
  // Update Parts
  for(var i=parts.length-1; i>=0; i--){
    parts[i].x += parts[i].vx; parts[i].y += parts[i].vy; parts[i].l--;
    if(parts[i].l <= 0) parts.splice(i, 1);
  }
  
  // -- DRAW --
  x.fillStyle = '#5cb8ff'; x.fillRect(0,0,W,H); // Sky
  
  // Nubes
  x.drawImage(sprites['L'], 20 - camX*0.1, 30);
  x.drawImage(sprites['L'], 140 - camX*0.15, 60);
  x.drawImage(sprites['L'], 280 - camX*0.2, 40);
  x.drawImage(sprites['L'], 450 - camX*0.1, 70);
  x.drawImage(sprites['L'], 600 - camX*0.15, 20);
  
  // Mapa
  if(mapGrid.length > 0){
    for(var y=0; y<10; y++){
      for(var j=0; j<mapGrid[y].length; j++){
        if(mapGrid[y][j] === '#') x.drawImage(sprites['T'], j*TS - camX, y*TS);
      }
    }
  }
  
  // Entidades
  for(var i=0; i<carrots.length; i++){
    var c = carrots[i]; 
    if(c.act) x.drawImage(sprites['C'], c.x+4-camX, c.y+4 + Math.sin(Date.now()/200)*2);
  }
  for(var i=0; i<spikes.length; i++){
    x.drawImage(sprites['^'], spikes[i].x-camX, spikes[i].y);
  }
  for(var i=0; i<springs.length; i++){
    x.drawImage(sprites['P'], springs[i].x-camX, springs[i].y+10);
  }
  for(var i=0; i<slimes.length; i++){
    var sl = slimes[i];
    if(sl.dead > 0) {
      x.save(); x.translate(sl.x+6-camX, sl.y+12); x.scale(1, 0.4); x.drawImage(sprites['S'], -5, -10); x.restore();
    } else {
      x.save(); x.translate(sl.x+6-camX, sl.y+6); x.scale(sl.vx>0?-1:1, 1); x.drawImage(sprites['S'], -5, -5); x.restore();
    }
  }
  if(flag) x.drawImage(sprites['F'], flag.x-camX, flag.y);
  
  // Partículas
  for(var i=0; i<parts.length; i++){
    x.fillStyle = parts[i].c; x.fillRect(parts[i].x - camX, parts[i].y, 3, 3);
  }
  
  // Conejo
  if(st !== 2){
    x.save(); x.translate(pX+w/2 - camX, pY+h/2);
    var dir = (wallSlide !== 0) ? -wallSlide : Math.sign(vX || 1); 
    x.scale(dir, 1);
    var yoff = (isGrounded && Math.abs(vX)>0) ? Math.abs(Math.sin(Date.now()/50))*2 : 0;
    x.drawImage(sprites['B'], -5, -6 - yoff);
    x.restore();
  }
  
  requestAnimationFrame(frame);
}

// Controles
function handleTouch(e){
  e.preventDefault();
  if(st===0){ curLvl=0; score=0; scE.textContent='0'; loadLvl(curLvl); st=1; ovE.className='ov h'; return; }
  if(st===2 && deadTimer>20){ loadLvl(curLvl); st=1; ovE.className='ov h'; return; }
  if(st===3 && deadTimer>30){
    curLvl++; if(curLvl >= rawLevels.length){ curLvl=0; score=0; scE.textContent='0'; }
    loadLvl(curLvl); st=1; ovE.className='ov h'; return;
  }
  
  if(st===1){
    if(wallSlide !== 0) {
      vX = -wallSlide * 3.0; vY = -6.0; wallSlide = 0; jumps = 1; s_jmp(); spawnParts(pX+w/2, pY+h/2, '#fff', 4);
    } else if(isGrounded) {
      vY = -6.0; isGrounded = false; jumps = 1; s_jmp(); spawnParts(pX+w/2, pY+h/2, '#fff', 2);
    } else if(jumps < 2) {
      vY = -5.0; jumps = 2; s_jmp(); spawnParts(pX+w/2, pY+h/2, '#fff', 4);
    }
  }
}

cv.addEventListener('pointerdown', handleTouch);
loadLvl(0); 
frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🐰 YEAH BUNNY · IKAIBOT-MD By Liu",
        "Toca para saltar, doble salto o rebotar en paredes · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['bunny', 'conejo']
handler.tags = ['juegos']
handler.command = /^(bunny|conejo)$/i
handler.group = true

export default handler
