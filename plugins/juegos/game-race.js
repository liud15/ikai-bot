// ═══════════════════════════════════════════════════════════════
// 🏎️ CARRERA HTML — Juego interactivo de carreras en WhatsApp
//    Comando: .race
//    3 carriles: Tú vs 2 Bots · Toca rápido para acelerar
//    Basado en game-carreras.js · Créditos: IKAIBOT-MD
// ═══════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'

const SIG = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YYWpmg==", 'base64')
const CERTS = [
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFN/pR5ai/7cEmAXF6S6ox8yj1uUNuxOimHQmwNiYpx5ddvf6uSpbCef5v3UrroH/H+4Erynk0ZHB6mEdWa3jqnWYGxvwPRv62CX+7ONv6PvhZ7/M597sY8c+myldk4kytqR0PcZUBBz0DwxiEjKHK4C6NaHTiA4VsgiA8QtkCZiTF12HE+jIP1arA7aeCZRkqC7Sj6f2WLdtlklL+wqVcGQuLTzlyWCwWWkMFEGe8ctP5yJyK7zTQwHeVLoH3gLy/J50Z7nbImSOkRUGAXlRhGH191+zJkHixqbU68hnOKPleS+kqDqr1Qe2OTSjSTZF08ryjW4paxMYj7n2YcpcFbE4VOuneOqXsqpY7uLe+uuKRhQy2EEUQbmq3DABvoprkQE1xvpdoblx/xJB/33KGG6MxWzW4jWVFXp6mSy/QMVvhePzeISaoy0aj17TVvWhmKlcuIYveWqoIrqkRu0RwPEb0DS+rjgdviBOJDnD/17kz+ZTk14wnu6W1PcEeR/7uZ2DJhQpfeMnhmlSSrLHUbtQB8/3L/TY5HosLV9gRDdKG6PQYrvJ74cScJkqbdkjQIvu8ZZj8x0SPzZa/gXFQwcKJ8w7cHwQmyoo8pbgo0DkyDWOYFi6JZEEy0BM8pemfkScyGN/SDTVbFXx7H0yxb7KkwsZ9U68m7FLgBjFgngfcJwd2PxW66bu2/ZLi3fGKeCNqLkf/RlSKAyZjpMSFqM5YGB1M7qIg0kV0oWaC0OfRQ4MUnGJaIU3iR7CsHFxguPOSZ0rb3RV2X2aLqReBtdVaTUZsSnfTUrnPtohdlJLMnwPFS0kXRi1VFAhB8IZxcYdI7", 'base64'),
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGGmbxUUtHjf2ZtTYDKVhgvZDASidlcno8lmrWCAGd9s72cPkdwfUN6ngvQ0n4stAaSSw9/H0d12w3b3dioqmYYVB9fxtwOSWQ3I0HEwXc0nsmpo4jALXq0/XM/YqxdbSiQNd1XqVJ2X9RwUwCycLkKlWRx5O9QDYvtYqloDB1cRqWqbHTnhPH6hX01ix41BZ9f1hFdgQHTHfn6T+uJA7+SvjAFs2DqdgDzirCVil+X3x9/PJlfpWTPTywqDH6JRRtwdITuVXj7Iz1dcMe5jogkGsNqKKSk5eRObZpBFS3zCKlsM23Tf1mRpQMt5oeKL4UXYUfcEU5c0eYuBovsNWfyFx0RDobVvFDub36NsNArHyaMQo99sSU/GhXLKHjnVtFSr8GmNMPGt3ZOz6nK4EOH8BzqJ4v4muJtx3AZKqkZFmXUgxu7CUQiJPGHh813b65yWsfWvImUSpNbnk1xAaGvv7GmroEIQmyAfBN2qBHavpytJXECuQ/huSBgzV01CVABBrbHD8aLzmvXEPF5LDgs9TAuRDy+CfPxhBX44H2Fi1rzRIcREtxZHMC2tzYt9WV5og9S6MfIE1iWt3uYtsJbsJJFtf1cX49fyDYhMWv2yPrLLWD9bLxO4Rdcj0wZfbNr4tpzQvrjVk5db1oi5mdw1iLFvRCJhNNA9657DiQi7HJzWFnvPkiQFdoFDzrOHu1+PF6BCY+ea5k2jRnzUvV2ZpQ44PIILAAYdLo4u6VKdh/9alQtbcal6lGW+eLvD5Z1nEaF7f0NtbT+ULIXBb7aoXiCGDgKorPsJRE+LeaBJ//UnV0TXADOaxeEcMndZF0GjfkzZsXXgHNXXetGsUwVteBljCsum0SMZZdhTm0xj9SbK2uxOB93AmZMLY9N3bs8Q2istedqinvEqgLYAztaQslMKVuNKC62PKtwL4sAOg/+gJaVPytuCMqSwJ0psCbgxuoYZ9IZIU3efjXTINNcP+2ZMkBBxLRsMX9bZP0BBhUrvQS7EvoM20l5PPsGTfm4shkVGYU+IWIAOwKW0T/eFW8ePeUvZdNorQCwcQbvJLT0hrQEIBferxe1hL9fnlA7M4tA+V0X1imkFhhCOvkkhbCiDDA==", 'base64')
]

function makeUUID() {
    return [8,4,4,4,12].map(n =>
        Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    ).join('-')
}

function buildHtmlData(html, footer) {
    const sections = [{
        view_model: {
            __typename: "GenAISingleLayoutViewModel",
            primitive: { __typename: "FOAHtmlPrimitiveDemoDONOTUSE", trusted_sources: [], payload: html }
        }
    }]
    if (footer) sections.push({
        view_model: { primitive: { text: footer, __typename: "GenAIMetadataTextPrimitive" }, __typename: "GenAISingleLayoutViewModel" }
    })
    return Buffer.from(JSON.stringify({ response_id: makeUUID(), sections }))
}

async function sendHtml(conn, jid, html, m, disclaimer, footer) {
    const inner = proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1,
            unifiedResponse: { data: buildHtmlData(html, footer) },
            contextInfo: {
                stanzaId: m.key?.id || '', participant: m.key?.participant || m.key?.remoteJid || '',
                quotedMessage: m.message || {}, forwardingScore: 1, isForwarded: true,
                forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
                forwardOrigin: 4, quotedType: 0
            }
        }
    })
    const full = proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {}, deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: disclaimer, botResponseId: makeUUID(),
                verificationMetadata: { proofs: [{ version: 1, useCase: 1, signature: SIG, certificateChain: CERTS }] }
            }
        },
        botForwardedMessage: {
            message: inner,
            contextInfo: { participant: m.key?.participant || m.key?.remoteJid || '', stanzaId: m.key?.id || '', quotedMessage: m.message || {} }
        }
    })
    await conn.relayMessage(jid, full, { additionalNodes: [] })
}

// ─── HANDLER ─────────────────────────────────────────────────
let handler = async (m, { conn }) => {
    const jid = m.chat

    const html = `<style>
*{margin:0;padding:0;box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
html,body{background:transparent;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:8px;overflow:hidden}
.w{width:100%;max-width:420px;background:#282d33;border-radius:16px;padding:20px;box-shadow:0 4px 20px rgba(0,0,0,.35)}
.top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:14px}
.br{color:#6b7681;font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:700}
.nm{color:#fff;font-size:20px;font-weight:800;margin-top:2px}
.ri{text-align:right}
.sc{color:#00c878;font-size:16px;font-weight:700;font-variant-numeric:tabular-nums}
.sb{color:#6b7681;font-size:10px;margin-top:2px}
.ar{position:relative;width:100%;background:#1a1e23;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:14px;letter-spacing:1px;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.8)}
.ov em{font-style:normal;color:#00c878;font-size:20px;display:block;margin-bottom:4px}
.ov span{color:#6b7681;font-size:11px;font-weight:500;margin-top:6px;letter-spacing:0}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
.row{display:flex;justify-content:space-around;margin-top:12px;padding-top:10px;border-top:1px solid #3a4048}
.col{text-align:center}
.col .v{color:#fff;font-size:14px;font-weight:700}
.col .l{color:#6b7681;font-size:9px;text-transform:uppercase;letter-spacing:1px;margin-top:2px}
.boost{height:6px;background:#333a40;border-radius:3px;margin-top:12px;overflow:hidden}
.boost-bar{height:100%;width:0%;background:#00c878;border-radius:3px;transition:width .08s}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT RACING</div><div class="nm">Carrera</div></div>
<div class="ri"><div class="sc" id="sc">🏁 Listo</div><div class="sb" id="pos">Posición: —</div></div>
</div>
<div class="ar">
<canvas id="cv" width="260" height="140"></canvas>
<div class="ov" id="ov">TOCA PARA CORRER<span>Toca rápido para acelerar tu auto</span></div>
</div>
<div class="boost"><div class="boost-bar" id="bb"></div></div>
<div class="ft" id="ft">Toca repetidamente para ir más rápido</div>
<div class="row">
<div class="col"><div class="v" id="vw">0</div><div class="l">Victorias</div></div>
<div class="col"><div class="v" id="vl">0</div><div class="l">Derrotas</div></div>
<div class="col"><div class="v" id="vr">0</div><div class="l">Carreras</div></div>
</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var X=cv.getContext('2d');
var W=260,H=140;
var scE=document.getElementById('sc');
var posE=document.getElementById('pos');
var ovE=document.getElementById('ov');
var ftE=document.getElementById('ft');
var bbE=document.getElementById('bb');
var vwE=document.getElementById('vw');
var vlE=document.getElementById('vl');
var vrE=document.getElementById('vr');

var wins=0,loss=0,races=0;
try{wins=parseInt(localStorage.getItem('ik_rcw'))||0;loss=parseInt(localStorage.getItem('ik_rcl'))||0;races=parseInt(localStorage.getItem('ik_rcr'))||0}catch(e){}
vwE.textContent=wins;vlE.textContent=loss;vrE.textContent=races;

// Carrera config
var FINISH=230,LANE_H=40,LANE_Y=10;
var cars=[
  {name:'Tú',color:'#00c878',x:12,spd:0,base:0.25,ai:false},
  {name:'Bot 🚗',color:'#e05555',x:12,spd:0,base:0.38,ai:true},
  {name:'Bot 🚙',color:'#5588ee',x:12,spd:0,base:0.36,ai:true}
];
var boost=0,bDecay=0.93,bPow=0.7,bMax=2.2;
var st=0,winner=-1,cd=0,cdT=0;
// st: 0=idle 1=countdown 2=racing 3=finished 4=waitRestart

function drawRoad(){
  // Asfalto
  for(var i=0;i<3;i++){
    var y=LANE_Y+i*LANE_H;
    X.fillStyle=i%2===0?'#1f2429':'#232a31';
    X.fillRect(0,y,W,LANE_H);
    // Línea divisoria punteada
    if(i<2){
      X.strokeStyle='#ffcc00';
      X.lineWidth=1;
      X.setLineDash([8,6]);
      X.beginPath();
      X.moveTo(0,y+LANE_H);
      X.lineTo(W,y+LANE_H);
      X.stroke();
      X.setLineDash([]);
    }
  }
  // Borde superior e inferior de la pista
  X.fillStyle='#444';
  X.fillRect(0,LANE_Y-2,W,2);
  X.fillRect(0,LANE_Y+3*LANE_H,W,2);
  // Línea de salida
  X.strokeStyle='#555';
  X.lineWidth=1;
  X.setLineDash([3,3]);
  X.beginPath();X.moveTo(12,LANE_Y);X.lineTo(12,LANE_Y+3*LANE_H);X.stroke();
  X.setLineDash([]);
}

function drawFinish(){
  var fx=FINISH;
  for(var r=0;r<3*LANE_H;r+=5){
    X.fillStyle=Math.floor(r/5)%2===0?'#fff':'#222';
    X.fillRect(fx,LANE_Y+r,3,5);
    X.fillStyle=Math.floor(r/5)%2===0?'#222':'#fff';
    X.fillRect(fx+3,LANE_Y+r,3,5);
  }
}

function drawCar(c,i){
  var y=LANE_Y+i*LANE_H+10;
  // Sombra
  X.fillStyle='rgba(0,0,0,0.3)';
  X.fillRect(c.x+1,y+15,22,4);
  // Carrocería
  X.fillStyle=c.color;
  X.fillRect(c.x,y,24,14);
  // Capó
  X.fillRect(c.x+20,y+3,6,8);
  // Techo/ventana
  X.fillStyle='#111';
  X.fillRect(c.x+8,y+2,8,5);
  // Parabrisas
  X.fillStyle='#8cf';
  X.fillRect(c.x+16,y+3,3,4);
  // Ruedas
  X.fillStyle='#333';
  X.fillRect(c.x+2,y+13,6,5);
  X.fillRect(c.x+16,y+13,6,5);
  // Eje ruedas
  X.fillStyle='#888';
  X.fillRect(c.x+3,y+14,4,3);
  X.fillRect(c.x+17,y+14,4,3);
  // Escape (partículas cuando corre)
  if(st===2&&c.spd>0.3){
    X.fillStyle='rgba(200,200,200,0.4)';
    for(var p=0;p<3;p++){
      var px=c.x-3-Math.random()*8;
      var py=y+10+Math.random()*6-3;
      X.fillRect(px,py,2+Math.random()*3,2);
    }
  }
  // Nombre
  X.fillStyle=c.color;
  X.font='bold 7px sans-serif';
  X.textBaseline='bottom';
  X.fillText(c.name,c.x,y-1);
  X.textBaseline='alphabetic';
}

function drawCountdown(){
  X.fillStyle='rgba(0,0,0,0.55)';
  X.fillRect(0,0,W,H);
  X.fillStyle=cd>0?'#fff':'#00c878';
  X.font='bold 38px sans-serif';
  X.textAlign='center';X.textBaseline='middle';
  X.fillText(cd>0?cd:'¡GO!',W/2,H/2);
  X.textAlign='start';X.textBaseline='alphabetic';
}

function getPos(){
  var sorted=cars.map(function(c,i){return{i:i,x:c.x}}).sort(function(a,b){return b.x-a.x});
  for(var p=0;p<sorted.length;p++){if(sorted[p].i===0)return p+1}
  return 3;
}

function endRace(){
  st=3;
  races++;
  var p=getPos();
  if(winner===0){
    wins++;
    ovE.innerHTML='<em>🏆 ¡GANASTE!</em>1° Lugar<span>Toca para otra carrera</span>';
  }else{
    loss++;
    var w=cars[winner];
    ovE.innerHTML='<em>💨 '+p+'° Lugar</em>'+w.name+' ganó la carrera<span>Toca para reintentar</span>';
  }
  try{localStorage.setItem('ik_rcw',wins);localStorage.setItem('ik_rcl',loss);localStorage.setItem('ik_rcr',races)}catch(e){}
  vwE.textContent=wins;vlE.textContent=loss;vrE.textContent=races;
  scE.textContent='🏁 '+wins+'/'+races;
  posE.textContent='Posición: '+p+'°';
  ovE.className='ov';
  st=4;
}

function reset(){
  for(var i=0;i<3;i++){cars[i].x=12;cars[i].spd=0}
  boost=0;winner=-1;cd=3;cdT=0;st=1;
  ovE.className='ov h';
  ftE.textContent='Preparándose...';
  posE.textContent='Posición: —';
  scE.textContent='🏁 0%';
  bbE.style.width='0%';
}

function frame(){
  X.clearRect(0,0,W,H);
  drawRoad();
  drawFinish();

  if(st===1){
    // Countdown
    cdT++;
    if(cdT%30===0){cd--;if(cd<0){st=2;cd=0;ftE.textContent='¡TOCA RÁPIDO!'}}
    for(var i=0;i<3;i++)drawCar(cars[i],i);
    drawCountdown();
  }else if(st===2){
    // Racing
    boost*=bDecay;
    cars[0].spd=cars[0].base+boost;
    bbE.style.width=Math.min(100,Math.floor(boost/bMax*100))+'%';

    for(var i=0;i<3;i++){
      var c=cars[i];
      if(c.ai){
        // IA con variación aleatoria
        c.spd=c.base+(Math.random()*0.45-0.08);
        // Pequeña probabilidad de burst de velocidad
        if(Math.random()<0.008)c.spd+=0.6;
      }
      c.x+=c.spd;
      if(c.x>=FINISH&&winner<0){
        winner=i;
      }
    }

    if(winner>=0){endRace()}
    else{
      var p=getPos();
      posE.textContent='Posición: '+p+'°';
      var pct=Math.min(100,Math.floor((cars[0].x-12)/(FINISH-12)*100));
      scE.textContent='🏁 '+pct+'%';
      ftE.textContent='¡Toca rápido! Boost: '+Math.floor(boost/bMax*100)+'%';
    }
    for(var i=0;i<3;i++)drawCar(cars[i],i);
  }else{
    // Idle o finished
    for(var i=0;i<3;i++)drawCar(cars[i],i);
  }

  requestAnimationFrame(frame);
}

function tap(){
  if(st===0||st===4){reset();return}
  if(st===2){boost=Math.min(boost+bPow,bMax)}
}

document.addEventListener('pointerdown',function(e){e.preventDefault();tap()});
document.addEventListener('keydown',function(e){if(e.code==='Space'){e.preventDefault();tap()}});
frame();
})();
</script>
</body>`

    await sendHtml(conn, jid, html, m,
        "🏎️ Carrera · IKAIBOT-MD By Liu",
        "Toca rápido para acelerar · Créditos: IKAIBOT-MD By Liu"
    )
}

handler.help = ['turbo']
handler.tags = ['juegos']
handler.command = /^(turbo|sprint)$/i

handler.group = true

export default handler
