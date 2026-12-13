// 🪓 TIMBER — Juego HTML5 interactivo · Comando: .timber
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
.ar{position:relative;width:100%;background:#8ecae6;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;letter-spacing:1px;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.8)}
.ov em{font-style:normal;color:#00c878;font-size:22px;display:block;margin-bottom:4px}
.ov span{color:#fff;font-size:11px;font-weight:500;margin-top:6px}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
#bar{position:absolute;top:0;left:0;height:6px;background:#e63946;transition:width 0.1s}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT TIMBER</div><div class="nm">Leñador</div></div>
<div class="ri"><div class="sc" id="sc">0</div><div class="sb" id="hi">BEST 0</div></div>
</div>
<div class="ar">
<div id="bar" style="width:100%"></div>
<canvas id="cv" width="240" height="260"></canvas>
<div class="ov" id="ov">TOCA UN LADO PARA TALAR<span>Esquiva las ramas</span></div>
</div>
<div class="ft">Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=240,H=260;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var ovE=document.getElementById('ov');
var barE=document.getElementById('bar');

var st=0,score=0,best=0;
try{best=parseInt(localStorage.getItem('ik_timber'))||0}catch(e){}
hiE.textContent='BEST '+best;

var time=100; 
var side=-1; 
var tree=[]; 
var TR_W=46, BR_W=60, TH=40; 
var animY=0;
var shake=0; // vibración del árbol al talar

function generateTree(){
  tree=[];
  for(var i=0;i<8;i++) tree.push(0);
}

function addBranch(){
  var last = tree[tree.length-1];
  // No dos ramas seguidas del mismo lado, más espacio
  if(last !== 0 || Math.random()<0.4){
    tree.push(0);
  }else{
    tree.push(Math.random()<0.5?-1:1);
  }
}

function reset(){
  score=0; time=100; side=-1; animY=0; shake=0;
  generateTree();
  scE.textContent='TIMBER: 0';
  st=1; ovE.className='ov h';
}

function die(){
  st=2;
  if(score>best){best=score;try{localStorage.setItem('ik_timber',best)}catch(e){}}
  hiE.textContent='BEST '+best;
  ovE.innerHTML='<em>'+score+' pts</em>¡CUIDADO CON LA RAMA!<span>Toca para reiniciar</span>';
  ovE.className='ov';
}

function tap(isLeft){
  if(st===0 || st===2){reset();return;}
  if(st===1){
    side = isLeft ? -1 : 1;
    // Muerte por chocar antes de talar
    if(tree[0] === side){ die(); return; }
    
    // Talar
    tree.shift();
    addBranch();
    score++;
    scE.textContent = 'TIMBER: ' + score;
    
    // Tiempo (drenaje más perdonador, se llena menos a medida que avanzas)
    time = Math.min(100, time + (3 + 15/(score*0.05+1))); 
    animY = TH; 
    shake = isLeft ? 3 : -3;
    
    // Muerte por rama cayendo encima
    if(tree[0] === side) die();
  }
}

var lastTime=Date.now();
function frame(){
  var now = Date.now();
  var dt = now - lastTime;
  lastTime = now;
  
  if(st===1){
    // Drenaje de tiempo (más lento que antes)
    time -= dt * 0.022;
    if(time<=0) die();
    barE.style.width = Math.max(0, time) + '%';
    barE.style.background = time<25 ? '#e63946' : '#00c878';
    
    if(animY>0){
      animY -= dt*0.4;
      if(animY<0) animY=0;
    }
    if(shake!==0){
      shake *= -0.5;
      if(Math.abs(shake)<0.5) shake=0;
    }
  }
  
  // Fondo (Cielo + Sol + Pasto)
  x.fillStyle='#7bb0e8'; x.fillRect(0,0,W,H); // Cielo
  x.fillStyle='#ffb703'; x.beginPath(); x.arc(W-40, 40, 20, 0, Math.PI*2); x.fill(); // Sol
  x.fillStyle='#fff'; // Nube
  x.beginPath(); x.arc(30, 50, 15, 0, Math.PI*2); x.arc(50, 45, 20, 0, Math.PI*2); x.arc(70, 50, 15, 0, Math.PI*2); x.fill();
  x.fillStyle='#4a7c59'; x.fillRect(0,H-30,W,30); // Pasto oscuro
  x.fillStyle='#609966'; x.fillRect(0,H-30,W,10); // Pasto claro
  
  // Árbol
  var tx = W/2 - TR_W/2 + shake;
  for(var i=0;i<tree.length;i++){
    var y = H-30-TH - (i*TH) + animY;
    // Tronco
    x.fillStyle='#8b5a2b'; x.fillRect(tx, y, TR_W, TH+1);
    // Textura corteza
    x.fillStyle='#6b4226';
    x.fillRect(tx+8, y, 3, TH+1);
    x.fillRect(tx+20, y, 4, TH+1);
    x.fillRect(tx+34, y, 2, TH+1);
    x.fillStyle='#a06a38';
    x.fillRect(tx, y, 4, TH+1); // Brillo
    
    // Ramas
    if(tree[i] === -1){
      x.fillStyle='#8b5a2b'; x.fillRect(tx-BR_W, y+10, BR_W, 18);
      // Hojas
      x.fillStyle='#2d6a4f';
      x.beginPath(); x.arc(tx-BR_W, y+19, 18, 0, Math.PI*2); x.fill();
      x.fillStyle='#40916c';
      x.beginPath(); x.arc(tx-BR_W+5, y+12, 12, 0, Math.PI*2); x.fill();
    }else if(tree[i] === 1){
      x.fillStyle='#8b5a2b'; x.fillRect(tx+TR_W, y+10, BR_W, 18);
      // Hojas
      x.fillStyle='#2d6a4f';
      x.beginPath(); x.arc(tx+TR_W+BR_W, y+19, 18, 0, Math.PI*2); x.fill();
      x.fillStyle='#40916c';
      x.beginPath(); x.arc(tx+TR_W+BR_W-5, y+12, 12, 0, Math.PI*2); x.fill();
    }
  }
  
  // Tocón base
  x.fillStyle='#8b5a2b'; x.fillRect(tx-2, H-30, TR_W+4, 30);
  x.fillStyle='#6b4226'; x.fillRect(tx+8, H-30, 3, 30); x.fillRect(tx+20, H-30, 4, 30);
  
  // Leñador (Pixel art mejorado)
  var px = side === -1 ? W/2 - TR_W/2 - 45 : W/2 + TR_W/2 + 15;
  var py = H-30-35;
  
  if(st===2){
    // Tumba
    x.fillStyle='#7f8c8d'; x.fillRect(px+5, py+10, 20, 25);
    x.fillStyle='#bdc3c7'; x.fillRect(px+5, py+10, 20, 3);
    x.fillStyle='#2c3e50'; x.fillRect(px+13, py+17, 4, 12); x.fillRect(px+9, py+21, 12, 4);
  } else {
    // Gorro
    x.fillStyle='#d62828';
    x.beginPath(); x.arc(px+15, py-2, 11, 0, Math.PI*2); x.fill();
    x.fillRect(px+3, py-2, 24, 7);
    // Cara
    x.fillStyle='#ffcdb2'; x.fillRect(px+4, py+5, 22, 14);
    // Ojos
    x.fillStyle='#111';
    x.fillRect(px+(side===-1?18:8), py+8, 3, 3);
    // Barba
    x.fillStyle='#333'; x.fillRect(px+(side===-1?12:0), py+12, 18, 10);
    x.fillRect(px+4, py+22, 22, 4);
    // Camisa Leñador (Cuadros Rojos/Negros)
    x.fillStyle='#c1121f'; x.fillRect(px, py+24, 30, 22);
    x.fillStyle='rgba(0,0,0,0.4)';
    x.fillRect(px+8, py+24, 5, 22); x.fillRect(px+18, py+24, 5, 22);
    x.fillRect(px, py+30, 30, 4); x.fillRect(px, py+38, 30, 4);
    
    // Hacha (solo cuando tala)
    if(animY>0){
      x.fillStyle='#a98467'; // Mango
      x.fillRect(px+(side===-1?25:-15), py+32, 20, 5);
      x.fillStyle='#adb5bd'; // Filo
      x.fillRect(px+(side===-1?38:-18), py+26, 8, 16);
      x.fillStyle='#ced4da';
      x.fillRect(px+(side===-1?46:-20), py+28, 3, 12); // Brillo del filo
    }
  }

  requestAnimationFrame(frame);
}

cv.addEventListener('pointerdown', function(e){
  e.preventDefault();
  var rect = cv.getBoundingClientRect();
  var cx = e.clientX - rect.left;
  tap(cx < rect.width/2);
});

frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🪓 Timber · IKAIBOT-MD By Liu",
        "Tala el árbol rápido · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['timber']
handler.tags = ['juegos']
handler.command = /^timber$/i
handler.group = true

export default handler
