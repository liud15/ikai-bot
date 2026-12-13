// 🍉 FRUIT SLASHER — Juego HTML5 interactivo · Comando: .fruit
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
.sb{color:#e63946;font-size:14px;font-weight:bold;margin-top:2px;letter-spacing:2px}
.ar{position:relative;width:100%;background:#1a1e23;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;letter-spacing:1px;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.8);background:rgba(0,0,0,0.4)}
.ov em{font-style:normal;color:#00c878;font-size:22px;display:block;margin-bottom:4px}
.ov span{color:#fff;font-size:11px;font-weight:500;margin-top:6px}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT FRUIT</div><div class="nm">Fruit Slasher</div></div>
<div class="ri"><div class="sc" id="sc">0</div><div class="sb" id="lv">❤❤❤</div></div>
</div>
<div class="ar">
<canvas id="cv" width="240" height="300"></canvas>
<div class="ov" id="ov">DESLIZA PARA CORTAR<span>¡No dejes caer las frutas!</span></div>
</div>
<div class="ft">Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=240,H=300;
var scE=document.getElementById('sc');
var lvE=document.getElementById('lv');
var ovE=document.getElementById('ov');

var st=0,score=0,lives=3;
var frts=[]; 
var parts=[]; // sliced pieces
var trace=[]; // swipe line

var EMOJIS = ['🍎', '🍉', '🍌', '🍇', '🥝', '🍓', '🍍', '🍊'];

function spawn(){
  // Menos frutas, más lento
  if(Math.random() < 0.015 + (score*0.0005)){
    var r = 16 + Math.random()*6;
    frts.push({
      x: 40 + Math.random()*(W-80),
      y: H + 30,
      vx: (Math.random()-0.5)*1.2, // Movimiento lateral suave
      vy: -7.5 - Math.random()*1.5, // Salto más bajo/controlado
      r: r,
      emoji: EMOJIS[Math.floor(Math.random()*EMOJIS.length)]
    });
  }
}

function reset(){
  score=0; lives=3; frts=[]; parts=[]; trace=[];
  scE.textContent='0';
  lvE.textContent='❤❤❤';
  st=1; ovE.className='ov h';
}

function die(){
  st=2;
  ovE.innerHTML='<em>'+score+' pts</em>FIN DEL JUEGO<span>Toca para reiniciar</span>';
  ovE.className='ov';
}

function intersect(p1, p2, c) {
  var dx = p2.x - p1.x, dy = p2.y - p1.y;
  var fx = p1.x - c.x, fy = p1.y - c.y;
  var a = dx*dx + dy*dy;
  var b = 2*(fx*dx + fy*dy);
  var C = (fx*fx + fy*fy) - c.r*c.r;
  var discriminant = b*b-4*a*C;
  if(discriminant<0) return false;
  var t1 = (-b - Math.sqrt(discriminant))/(2*a);
  var t2 = (-b + Math.sqrt(discriminant))/(2*a);
  return (t1>=0 && t1<=1) || (t2>=0 && t2<=1);
}

function frame(){
  x.fillStyle='#1a1e23';
  x.fillRect(0,0,W,H);
  
  if(st===1){
    spawn();
    
    // Frutas enteras
    for(var i=frts.length-1; i>=0; i--){
      var f = frts[i];
      f.x += f.vx;
      f.vy += 0.1; // Gravedad más lenta
      f.y += f.vy;
      
      // Dibujar fruta (Emoji)
      x.font = (f.r*2) + "px sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(f.emoji, f.x, f.y);
      
      // Comprobar corte
      var sliced = false;
      if(trace.length > 1){
        var last = trace[trace.length-1];
        var prev = trace[trace.length-2];
        if(intersect(prev, last, f)){
          sliced = true;
          score++;
          scE.textContent = score;
          // Crear dos mitades
          parts.push({x:f.x, y:f.y, vx:f.vx-1.5, vy:f.vy-0.5, r:f.r, emoji:f.emoji, side:-1, rot:0});
          parts.push({x:f.x, y:f.y, vx:f.vx+1.5, vy:f.vy-0.5, r:f.r, emoji:f.emoji, side:1, rot:0});
          frts.splice(i,1);
        }
      }
      
      if(!sliced && f.y > H + 40){
        frts.splice(i,1);
        lives--;
        var str=''; for(var k=0;k<lives;k++)str+='❤';
        lvE.textContent = str;
        if(lives<=0) die();
      }
    }
    
    // Mitades cortadas (Girando y cayendo)
    for(var i=parts.length-1; i>=0; i--){
      var p = parts[i];
      p.x += p.vx;
      p.vy += 0.15; // Gravedad de pedazos
      p.y += p.vy;
      p.rot += p.side * 0.1; // Rotación
      
      x.save();
      x.translate(p.x, p.y);
      x.rotate(p.rot);
      x.beginPath();
      // Recortar a la mitad
      if(p.side === -1) x.rect(-p.r*1.5, -p.r*1.5, p.r*1.5, p.r*3);
      else x.rect(0, -p.r*1.5, p.r*1.5, p.r*3);
      x.clip();
      
      x.font = (p.r*2) + "px sans-serif";
      x.textAlign = "center";
      x.textBaseline = "middle";
      x.fillText(p.emoji, 0, 0);
      x.restore();
      
      if(p.y > H+40) parts.splice(i,1);
    }
    
    // Dibujar trazo del dedo
    if(trace.length>0){
      x.strokeStyle='rgba(255, 255, 255, 0.8)';
      x.lineWidth=4;
      x.lineCap='round';
      x.lineJoin='round';
      x.beginPath();
      x.moveTo(trace[0].x, trace[0].y);
      for(var i=1; i<trace.length; i++){
        x.lineTo(trace[i].x, trace[i].y);
      }
      x.stroke();
      if(trace.length > 6) trace.shift(); // Estela más corta
    }
  }
  
  requestAnimationFrame(frame);
}

var dragging=false;
function getPos(e){
  var rect=cv.getBoundingClientRect();
  return {x:(e.clientX-rect.left)*(W/rect.width), y:(e.clientY-rect.top)*(H/rect.height)};
}
cv.addEventListener('pointerdown', function(e){
  e.preventDefault();
  if(st===0 || st===2){ reset(); return; }
  dragging=true;
  trace=[getPos(e)];
});
cv.addEventListener('pointermove', function(e){
  e.preventDefault();
  if(dragging) trace.push(getPos(e));
});
cv.addEventListener('pointerup', function(e){ dragging=false; trace=[]; });
cv.addEventListener('pointercancel', function(e){ dragging=false; trace=[]; });

frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🍉 Fruit Slasher · IKAIBOT-MD By Liu",
        "Corta las frutas · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['fruit']
handler.tags = ['juegos']
handler.command = /^fruit$/i
handler.group = true

export default handler
