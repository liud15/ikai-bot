// 🏗️ STACK TOWER — Juego HTML5 interactivo · Comando: .stack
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
.w{width:100%;max-width:420px;background:#282d33;border-radius:16px;padding:20px;box-shadow:0 4px 20px rgba(0,0,0,.35)}
.top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:14px}
.br{color:#6b7681;font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:700}
.nm{color:#fff;font-size:20px;font-weight:800;margin-top:2px}
.ri{text-align:right}
.sc{color:#00c878;font-size:22px;font-weight:700;font-variant-numeric:tabular-nums}
.sb{color:#6b7681;font-size:10px;margin-top:2px}
.ar{position:relative;width:100%;background:#111418;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;letter-spacing:1px;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.8);background:rgba(0,0,0,0.35)}
.ov em{font-style:normal;color:#00c878;font-size:22px;display:block;margin-bottom:4px}
.ov span{color:#fff;font-size:11px;font-weight:500;margin-top:6px}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT STACK</div><div class="nm">Torre Stack</div></div>
<div class="ri"><div class="sc" id="sc">0</div><div class="sb" id="hi">BEST 0</div></div>
</div>
<div class="ar">
<canvas id="cv" width="240" height="320"></canvas>
<div class="ov" id="ov">TOCA PARA SOLTAR<span>Construye la torre perfecta</span></div>
</div>
<div class="ft">Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=240,H=320;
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

var BH=18; // Altura de bloque
var st=0,score=0,best=0,combo=0;
try{best=parseInt(localStorage.getItem('ik_stack'))||0}catch(e){}
hiE.textContent='BEST '+best;

var stack=[]; // bloques puestos: {x,w,color,hue}
var cur={x:0,w:80,dir:1,spd:2,hue:200}; // bloque móvil
var parts=[]; // pedazos cortados
var camY=0, targetCamY=0;
var flashAlpha=0; // Destello de combo perfecto

function reset(){
  stack=[]; score=0; combo=0; parts=[];
  camY=0; targetCamY=0; flashAlpha=0;
  var startHue = Math.random()*360;
  stack.push({x:W/2-40, w:80, hue:startHue, color:'hsl('+startHue+', 70%, 55%)'});
  cur={x:0, w:80, dir:1, spd:2.5, hue:startHue+10};
  scE.textContent='STACK: 0';
  st=1; ovE.className='ov h';
  tone(400, 0.1, 'sine', 0.1);
}

function die(){
  st=2;
  tone(300, 0.4, 'triangle', 0.2, 50); // Drop sound
  if(score>best){best=score;try{localStorage.setItem('ik_stack',best)}catch(e){}}
  hiE.textContent='BEST '+best;
  ovE.innerHTML='<em>'+score+' bloques</em>FIN DEL JUEGO<span>Toca para reiniciar</span>';
  ovE.className='ov';
}

function place(){
  if(st!==1)return;
  var top=stack[stack.length-1];
  var diff = cur.x - top.x;
  var tol = 3; // tolerancia de combo perfecto
  var overlap = 0;
  var cutW = 0;
  var colorStr = 'hsl('+cur.hue+', 70%, 55%)';
  
  if(Math.abs(diff) <= tol){
    // COMBO PERFECTO
    combo++;
    cur.x = top.x; // alinear 100%
    overlap = cur.w;
    flashAlpha = 1;
    var pitch = 300 + (score % 15) * 20 + combo * 50;
    tone(pitch, 0.2, 'sine', 0.2); // Perfect chime
    
    if(combo >= 4 && cur.w < 100){
      cur.w = Math.min(100, cur.w + 6); // Crece el bloque
      cur.x -= 3; // centrar el crecimiento
      combo = 4; // tope visual de combo
      tone(600, 0.1, 'square', 0.15);
      setTimeout(function(){ tone(800, 0.3, 'square', 0.15); }, 100); // Level up!
    }
    scE.innerHTML = 'STACK: ' + score + ' <span style="color:#ffb703;font-size:14px">★' + combo + '</span>';
  } else {
    // CORTE
    combo=0;
    tone(150, 0.2, 'sawtooth', 0.15, 50); // Thud/cut sound
    scE.textContent = 'STACK: ' + score;
    
    if(diff > 0){
      // Sobra por la derecha
      overlap = top.w - diff;
      cutW = diff;
      if(overlap <= 0){ die(); return; }
      parts.push({x: cur.x + overlap, w: cutW, y: H-BH*(stack.length+1), vy:0, color: colorStr});
      cur.w = overlap;
    } else {
      // Sobra por la izquierda
      overlap = cur.w + diff;
      cutW = -diff;
      if(overlap <= 0){ die(); return; }
      parts.push({x: cur.x, w: cutW, y: H-BH*(stack.length+1), vy:0, color: colorStr});
      cur.x = top.x;
      cur.w = overlap;
    }
  }
  
  // Guardar bloque actual en la pila
  stack.push({x: cur.x, w: cur.w, hue: cur.hue, color: colorStr});
  score++;
  
  // Siguiente bloque
  cur.hue = (cur.hue + 8) % 360;
  cur.y = H-BH*(stack.length+1);
  cur.dir = Math.random()>0.5 ? 1 : -1;
  cur.x = cur.dir===1 ? -cur.w : W;
  cur.spd = Math.min(5, cur.spd + 0.05);
}

// Dibuja un bloque con pseudo-3D isométrico suave
function drawBlock(bx, by, bw, hue){
  // Cara principal
  x.fillStyle = 'hsl('+hue+', 70%, 55%)';
  x.fillRect(bx, by, bw, BH);
  // Cara superior (más clara)
  x.fillStyle = 'hsl('+hue+', 70%, 70%)';
  x.beginPath();
  x.moveTo(bx, by); x.lineTo(bx+6, by-6); x.lineTo(bx+bw+6, by-6); x.lineTo(bx+bw, by);
  x.fill();
  // Cara lateral derecha (más oscura)
  x.fillStyle = 'hsl('+hue+', 70%, 40%)';
  x.beginPath();
  x.moveTo(bx+bw, by); x.lineTo(bx+bw+6, by-6); x.lineTo(bx+bw+6, by-6+BH); x.lineTo(bx+bw, by+BH);
  x.fill();
}

function frame(){
  var bgHue = stack.length > 0 ? stack[stack.length-1].hue : 200;
  x.fillStyle = 'hsl('+bgHue+', 30%, 15%)'; // Fondo dinámico oscuro
  x.fillRect(0,0,W,H);
  
  if(st===1){
    // Cámara suave
    targetCamY = Math.max(0, (stack.length-10)*BH);
    camY += (targetCamY - camY) * 0.15;
    
    // Mover bloque actual
    cur.x += cur.spd * cur.dir;
    if(cur.x > W - cur.w*0.2) cur.dir = -1;
    if(cur.x < -cur.w*0.8) cur.dir = 1;
  }
  
  // Dibujar pedazos cayendo (detrás)
  for(var i=parts.length-1; i>=0; i--){
    var p = parts[i];
    p.vy += 0.4;
    p.y += p.vy;
    var py = p.y + camY;
    x.fillStyle = p.color;
    x.globalAlpha = 0.8;
    x.fillRect(p.x, py, p.w, BH);
    x.globalAlpha = 1;
    if(py > H) parts.splice(i,1);
  }
  
  // Dibujar torre
  for(var i=0;i<stack.length;i++){
    var b = stack[i];
    var by = H-BH*(i+1) + camY;
    if(by > H+BH || by < -BH) continue;
    drawBlock(b.x, by, b.w, b.hue);
  }
  
  // Dibujar bloque actual
  if(st===1){
    var cy = H-BH*(stack.length+1) + camY;
    drawBlock(cur.x, cy, cur.w, cur.hue);
  }
  
  // Destello de Combo Perfecto
  if(flashAlpha > 0){
    x.fillStyle = 'rgba(255,255,255,'+flashAlpha+')';
    x.fillRect(0,0,W,H);
    flashAlpha -= 0.05;
  }

  requestAnimationFrame(frame);
}

cv.addEventListener('pointerdown', function(e){
  e.preventDefault();
  if(st===0 || st===2) reset();
  else place();
});

frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🏗️ Stack Tower · IKAIBOT-MD By Liu",
        "Apila hasta el cielo · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['stack']
handler.tags = ['juegos']
handler.command = /^stack$/i
handler.group = true

export default handler
