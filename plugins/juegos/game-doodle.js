// 🚀 DOODLE JUMP — Juego HTML5 interactivo · Comando: .doodle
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
.ar{position:relative;width:100%;background:#f1faee;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#111;font-weight:700;font-size:14px;letter-spacing:1px;pointer-events:none;background:rgba(255,255,255,0.75)}
.ov em{font-style:normal;color:#00c878;font-size:22px;display:block;margin-bottom:4px}
.ov span{color:#333;font-size:11px;font-weight:500;margin-top:6px}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT DOODLE</div><div class="nm">Doodle Jump</div></div>
<div class="ri"><div class="sc" id="sc">0</div><div class="sb" id="hi">BEST 0</div></div>
</div>
<div class="ar">
<canvas id="cv" width="240" height="300"></canvas>
<div class="ov" id="ov">TOCA PARA SALTAR<span>Toca los lados para moverte</span></div>
</div>
<div class="ft">Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=240,H=300;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var ovE=document.getElementById('ov');

var st=0,score=0,best=0;
try{best=parseInt(localStorage.getItem('ik_doodle'))||0}catch(e){}
hiE.textContent='BEST '+best;

var p={x:120,y:150,w:20,h:20,vy:0,vx:0};
var plats=[];
var camY=0;
var moveDir=0; 
var dragging=false;

function addPlat(y){
  var type = Math.random() < 0.2 ? 1 : 0; // 1 = se mueve
  var hasSpring = type === 0 && Math.random() < 0.15; // resorte solo en estáticas
  plats.push({
    x: Math.random()*(W-45), 
    y: y, 
    w: 45, 
    h: 10, 
    type: type, 
    dir: 1,
    spring: hasSpring,
    springHit: false
  });
}

function reset(){
  score=0; camY=0; moveDir=0; dragging=false;
  p={x:W/2-10, y:H/2, w:20, h:20, vy:-9, vx:0};
  plats=[];
  // Suelo inicial seguro
  plats.push({x:0, y:H-10, w:W, h:10, type:0, spring:false});
  for(var i=1; i<8; i++){
    addPlat(H - i*45);
  }
  scE.textContent='DOODLE: 0';
  st=1; ovE.className='ov h';
}

function die(){
  st=2;
  if(score>best){best=score;try{localStorage.setItem('ik_doodle',best)}catch(e){}}
  hiE.textContent='BEST '+best;
  ovE.innerHTML='<em>'+score+' pts</em>CAÍSTE AL VACÍO<span>Toca para reiniciar</span>';
  ovE.className='ov';
}

function frame(){
  if(st===1){
    // Movimiento jugador
    p.x += moveDir * 5;
    p.vy += 0.25; // Gravedad
    p.y += p.vy;
    
    // Atravesar bordes (efecto pacman)
    if(p.x < -p.w) p.x = W;
    if(p.x > W) p.x = -p.w;
    
    // Colisión con plataformas (solo al caer)
    if(p.vy > 0){
      for(var i=0;i<plats.length;i++){
        var pl = plats[i];
        if(p.x+p.w-5 > pl.x && p.x+5 < pl.x+pl.w && p.y+p.h > pl.y && p.y+p.h < pl.y+pl.h + p.vy){
          if(pl.spring && p.x+p.w/2 > pl.x && p.x+p.w/2 < pl.x+20){
            p.vy = -14; // Súper salto en resorte
            pl.springHit = true;
          } else {
            p.vy = -8.5; // Salto normal
          }
          break;
        }
      }
    }
    
    // Movimiento de plataformas
    for(var i=0;i<plats.length;i++){
      if(plats[i].type === 1){
        plats[i].x += plats[i].dir * 1.5;
        if(plats[i].x <= 0) plats[i].dir = 1;
        if(plats[i].x + plats[i].w >= W) plats[i].dir = -1;
      }
    }
    
    // Cámara y Puntuación
    if(p.y < camY + H/2){
      var diff = (camY + H/2) - p.y;
      camY -= diff;
      score += Math.floor(diff/10);
      scE.textContent = 'DOODLE: ' + score;
    }
    
    // Generar nuevas plataformas
    while(plats[plats.length-1].y > camY - 50){
      addPlat(plats[plats.length-1].y - (30 + Math.random()*35));
    }
    
    // Eliminar viejas
    for(var i=plats.length-1; i>=0; i--){
      if(plats[i].y > camY + H + 50) plats.splice(i,1);
    }
    
    // Muerte
    if(p.y > camY + H) die();
  }
  
  // -- DIBUJAR --
  
  // Fondo de papel cuadriculado
  x.fillStyle='#f5f5dc';
  x.fillRect(0,0,W,H);
  x.strokeStyle='#e6e6d8';
  x.lineWidth=1;
  for(var i=0;i<W;i+=20){ x.beginPath();x.moveTo(i,0);x.lineTo(i,H);x.stroke(); }
  for(var i=(Math.floor(camY)%20);i<H;i+=20){ x.beginPath();x.moveTo(0,H-i);x.lineTo(W,H-i);x.stroke(); }
  
  // Plataformas
  for(var i=0;i<plats.length;i++){
    var pl = plats[i];
    var py = pl.y - camY;
    if(py > H+10 || py < -20) continue;
    
    // Sombra
    x.fillStyle='rgba(0,0,0,0.1)';
    x.fillRect(pl.x+3, py+3, pl.w, pl.h);
    
    // Base de plataforma (Verde=estática, Azul=móvil)
    x.fillStyle = pl.type === 1 ? '#457b9d' : '#52b788';
    x.fillRect(pl.x, py, pl.w, pl.h);
    // Borde oscuro
    x.fillStyle = pl.type === 1 ? '#1d3557' : '#2d6a4f';
    x.fillRect(pl.x, py+pl.h-3, pl.w, 3);
    
    // Resorte
    if(pl.spring){
      x.fillStyle='#9d0208';
      var sh = pl.springHit ? 12 : 6;
      var sy = py - sh;
      x.fillRect(pl.x+5, sy, 10, sh);
      // Espirales
      x.fillStyle='#dc2f02';
      x.fillRect(pl.x+5, sy+2, 10, 2);
      x.fillRect(pl.x+5, sy+6, 10, 2);
    }
  }
  
  // Dibujar Jugador (Pequeño Alien)
  var py = p.y - camY;
  x.save();
  x.translate(p.x + p.w/2, py + p.h/2);
  if(moveDir === -1) x.scale(-1, 1); // Voltear si va a la izquierda
  
  // Cuerpo
  x.fillStyle='#a3b18a';
  x.beginPath(); x.arc(0, 0, 10, 0, Math.PI*2); x.fill();
  // Trompa
  x.beginPath(); x.arc(8, 0, 5, 0, Math.PI*2); x.fill();
  // Ojos
  x.fillStyle='#fff';
  x.beginPath(); x.arc(3, -6, 4, 0, Math.PI*2); x.fill();
  x.beginPath(); x.arc(8, -4, 3, 0, Math.PI*2); x.fill();
  x.fillStyle='#111';
  x.beginPath(); x.arc(4, -6, 1.5, 0, Math.PI*2); x.fill();
  x.beginPath(); x.arc(9, -4, 1, 0, Math.PI*2); x.fill();
  // Patitas
  x.strokeStyle='#588157'; x.lineWidth=2; x.lineCap='round';
  x.beginPath(); x.moveTo(-5, 9); x.lineTo(-7, 14); x.stroke(); // Izq
  x.beginPath(); x.moveTo(5, 9); x.lineTo(7, 14); x.stroke(); // Der
  x.beginPath(); x.moveTo(0, 10); x.lineTo(0, 15); x.stroke(); // Centro
  
  x.restore();
  
  requestAnimationFrame(frame);
}

function setDir(e) {
  var rect = cv.getBoundingClientRect();
  var cx = e.clientX - rect.left;
  moveDir = cx < rect.width/2 ? -1 : 1;
}

cv.addEventListener('pointerdown', function(e){
  e.preventDefault();
  if(st===0 || st===2){ reset(); return; }
  dragging=true;
  setDir(e);
});
cv.addEventListener('pointermove', function(e){
  e.preventDefault();
  if(dragging) setDir(e);
});
cv.addEventListener('pointerup', function(e){ e.preventDefault(); dragging=false; moveDir=0; });
cv.addEventListener('pointercancel', function(e){ e.preventDefault(); dragging=false; moveDir=0; });

frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🚀 Doodle Jump · IKAIBOT-MD By Liu",
        "Sube lo más alto · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['doodle']
handler.tags = ['juegos']
handler.command = /^doodle$/i
handler.group = true

export default handler
