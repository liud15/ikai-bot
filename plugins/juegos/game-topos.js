// 🎯 ATRAPA TOPOS — Juego HTML5 interactivo · Comando: .topos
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
.sc{color:#00c878;font-size:18px;font-weight:700;font-variant-numeric:tabular-nums}
.sb{color:#6b7681;font-size:10px;margin-top:2px}
.ar{position:relative;width:100%;background:#1a1e23;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;letter-spacing:1px;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.8)}
.ov em{font-style:normal;color:#00c878;font-size:22px;display:block;margin-bottom:4px}
.ov span{color:#6b7681;font-size:11px;font-weight:500;margin-top:6px}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
.row{display:flex;justify-content:space-around;margin-top:12px;padding-top:10px;border-top:1px solid #3a4048}
.col{text-align:center}
.col .v{color:#fff;font-size:14px;font-weight:700}
.col .l{color:#6b7681;font-size:9px;text-transform:uppercase;letter-spacing:1px;margin-top:2px}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT TOPOS</div><div class="nm">Atrapa Topos</div></div>
<div class="ri"><div class="sc" id="sc">0</div><div class="sb" id="tm">Tiempo: 30s</div></div>
</div>
<div class="ar">
<canvas id="cv" width="240" height="200"></canvas>
<div class="ov" id="ov">TOCA PARA EMPEZAR<span>Golpea los topos que aparezcan</span></div>
</div>
<div class="ft" id="ft">Créditos: IKAIBOT-MD By Liu</div>
<div class="row">
<div class="col"><div class="v" id="hi">0</div><div class="l">Mejor</div></div>
<div class="col"><div class="v" id="ht">0</div><div class="l">Golpes</div></div>
<div class="col"><div class="v" id="ms">0</div><div class="l">Fallos</div></div>
</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=240,H=200;
var scE=document.getElementById('sc');
var tmE=document.getElementById('tm');
var ovE=document.getElementById('ov');
var ftE=document.getElementById('ft');
var hiE=document.getElementById('hi');
var htE=document.getElementById('ht');
var msE=document.getElementById('ms');

var st=0,score=0,best=0,hits=0,misses=0,timer=30;
try{best=parseInt(localStorage.getItem('ik_topos'))||0}catch(e){}
hiE.textContent=best;

var COLS=3,ROWS=3,PAD=10;
var CW=(W-PAD*4)/3,CH=(H-PAD*4)/3;
var holes=[];// 9 holes: {active,timer,hit,hitTimer}
for(var i=0;i<9;i++)holes.push({active:false,timer:0,hit:false,hitTimer:0});

var spawnInterval=null,timerInterval=null;
var moleTime=1000;// ms visible

function getCell(cx,cy){
  for(var r=0;r<ROWS;r++){
    for(var c=0;c<COLS;c++){
      var hx=PAD+c*(CW+PAD);
      var hy=PAD+r*(CH+PAD);
      if(cx>=hx&&cx<=hx+CW&&cy>=hy&&cy<=hy+CH)return r*3+c;
    }
  }
  return-1;
}

function spawnMole(){
  if(st!==1)return;
  var empty=[];
  for(var i=0;i<9;i++){if(!holes[i].active&&!holes[i].hit)empty.push(i)}
  if(empty.length===0)return;
  var idx=empty[Math.floor(Math.random()*empty.length)];
  holes[idx].active=true;
  holes[idx].hit=false;
  holes[idx].timer=moleTime;
}

function reset(){
  score=0;hits=0;misses=0;timer=30;
  moleTime=1000;
  for(var i=0;i<9;i++){holes[i].active=false;holes[i].hit=false;holes[i].timer=0;holes[i].hitTimer=0}
  scE.textContent='0';tmE.textContent='Tiempo: 30s';
  htE.textContent='0';msE.textContent='0';
  st=1;ovE.className='ov h';
  ftE.textContent='¡Golpea los topos!';
  
  if(spawnInterval)clearInterval(spawnInterval);
  if(timerInterval)clearInterval(timerInterval);
  
  spawnInterval=setInterval(function(){
    if(st!==1)return;
    spawnMole();
    // Increase difficulty gently (score is +10 per hit)
    moleTime=Math.max(450, 1000 - score * 1.5);
  }, Math.max(500, 850 - score * 1.5));
  
  timerInterval=setInterval(function(){
    if(st!==1)return;
    timer--;
    tmE.textContent='Tiempo: '+timer+'s';
    if(timer<=0){endGame()}
    // Respawn interval gets faster
    if(timer%5===0&&spawnInterval){
      clearInterval(spawnInterval);
      spawnInterval=setInterval(function(){
        if(st!==1)return;spawnMole();
        moleTime=Math.max(450, 1000 - score * 1.5);
      }, Math.max(450, 800 - score * 1.5));
    }
  },1000);
}

function endGame(){
  st=2;
  if(spawnInterval){clearInterval(spawnInterval);spawnInterval=null}
  if(timerInterval){clearInterval(timerInterval);timerInterval=null}
  if(score>best){best=score;try{localStorage.setItem('ik_topos',best)}catch(e){}}
  hiE.textContent=best;
  ovE.innerHTML='<em>'+score+' puntos</em>¡Tiempo! '+hits+' golpes, '+misses+' fallos<span>Toca para jugar de nuevo</span>';
  ovE.className='ov';
}

function frame(){
  x.fillStyle='#1a1e23';
  x.fillRect(0,0,W,H);
  
  var now=Date.now();
  
  for(var r=0;r<ROWS;r++){
    for(var c=0;c<COLS;c++){
      var i=r*3+c;
      var hx=PAD+c*(CW+PAD);
      var hy=PAD+r*(CH+PAD);
      var h=holes[i];
      
      // Hole bg
      x.fillStyle='#111';
      x.fillRect(hx,hy,CW,CH);
      x.strokeStyle='#333';
      x.lineWidth=1;
      x.strokeRect(hx,hy,CW,CH);
      
      // Countdown active moles
      if(h.active&&st===1){
        h.timer-=16;
        if(h.timer<=0){h.active=false}
      }
      
      // Hit flash
      if(h.hitTimer>0){
        h.hitTimer-=16;
        x.fillStyle='rgba(224,85,85,0.5)';
        x.fillRect(hx,hy,CW,CH);
        // X mark
        x.strokeStyle='#e05555';
        x.lineWidth=3;
        x.beginPath();
        x.moveTo(hx+CW/2-8,hy+CH/2-8);x.lineTo(hx+CW/2+8,hy+CH/2+8);
        x.moveTo(hx+CW/2+8,hy+CH/2-8);x.lineTo(hx+CW/2-8,hy+CH/2+8);
        x.stroke();x.lineWidth=1;
      }
      
      // Draw mole
      if(h.active){
        var mx=hx+CW/2,my=hy+CH/2;
        // Body
        x.fillStyle='#8B5E3C';
        x.fillRect(mx-12,my-6,24,18);
        x.fillRect(mx-8,my-10,16,6);
        // Face
        x.fillStyle='#A0724A';
        x.fillRect(mx-8,my-4,16,10);
        // Eyes
        x.fillStyle='#111';
        x.fillRect(mx-6,my-2,4,4);
        x.fillRect(mx+2,my-2,4,4);
        // Eye shine
        x.fillStyle='#fff';
        x.fillRect(mx-5,my-1,2,2);
        x.fillRect(mx+3,my-1,2,2);
        // Nose
        x.fillStyle='#e07070';
        x.fillRect(mx-2,my+3,4,3);
      }
    }
  }
  
  requestAnimationFrame(frame);
}

// Tap handling with canvas coordinate mapping
cv.addEventListener('pointerdown',function(e){
  e.preventDefault();
  if(st===0||st===2){reset();return}
  if(st!==1)return;
  
  var rect=cv.getBoundingClientRect();
  var scaleX=W/rect.width;
  var scaleY=H/rect.height;
  var cx=(e.clientX-rect.left)*scaleX;
  var cy=(e.clientY-rect.top)*scaleY;
  
  var cell=getCell(cx,cy);
  if(cell<0)return;
  
  if(holes[cell].active){
    holes[cell].active=false;
    holes[cell].hit=true;
    holes[cell].hitTimer=300;
    score+=10;hits++;
    scE.textContent=score;
    htE.textContent=hits;
    ftE.textContent='¡+10! Puntos: '+score;
  }else{
    misses++;
    msE.textContent=misses;
    score=Math.max(0,score-5);
    scE.textContent=score;
    ftE.textContent='-5 Fallo...';
  }
});

frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🎯 Atrapa Topos · IKAIBOT-MD By Liu",
        "Golpea los topos · Créditos: IKAIBOT-MD By Liu"
    )
}
handler.help = ['topos']
handler.tags = ['juegos']
handler.command = /^topos$/i
handler.group = true

export default handler
