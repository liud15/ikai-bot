// 🌌 EXPLORADOR DEL SISTEMA SOLAR 3D (Mini-App Educativa)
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
.w{width:100%;max-width:420px;background:#050508;border-radius:12px;padding:12px;border:1px solid #1a2035;box-shadow:0 10px 30px rgba(0,0,0,0.8)}
.hdr{display:flex;justify-content:space-between;color:#fff;margin-bottom:10px;font-weight:900;align-items:center}
.tt{font-size:18px;letter-spacing:1px;color:#0ff;text-shadow:0 0 10px rgba(0,255,255,0.5)}
.ar{position:relative;width:100%;background:radial-gradient(circle at center, #0b1021 0%, #000 100%);border-radius:8px;border:1px solid #1a2035;overflow:hidden}
canvas{display:block;width:100%;height:auto;touch-action:none}
.ctrls{position:absolute;top:10px;right:10px;display:flex;flex-direction:column;gap:5px;z-index:5}
.btn{background:rgba(0,30,50,0.6);border:1px solid #0ff;color:#0ff;padding:6px 10px;border-radius:4px;font-size:12px;font-weight:bold;backdrop-filter:blur(4px);cursor:pointer}
.btn:active{background:#0ff;color:#000}
.info{position:absolute;bottom:0;left:0;right:0;background:rgba(5,10,20,0.85);backdrop-filter:blur(8px);border-top:1px solid #0ff;padding:15px;transform:translateY(100%);transition:transform 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275);z-index:10}
.info.show{transform:translateY(0)}
.info h2{color:#fff;font-size:24px;margin-bottom:2px}
.info .sub{color:#0ff;font-size:12px;text-transform:uppercase;letter-spacing:1px}
.info p{color:#aab;font-size:14px;margin-top:10px;line-height:1.4}
.info .stats{display:flex;gap:15px;margin-top:10px;font-size:12px;color:#889}
.info .stats b{color:#fff}
.icerrar{width:100%;background:#0ff;color:#000;border:none;padding:10px;border-radius:6px;font-weight:900;margin-top:15px;text-transform:uppercase}
.ft{text-align:center;color:#49567a;font-size:11px;font-weight:700;margin-top:10px}
</style>
<body>
<div class="w">
<div class="hdr">
  <div class="tt">SISTEMA SOLAR <span>ASTRO</span></div>
  <div><button class="btn" id="bT">Velocidad: x1</button></div>
</div>
<div class="ar">
<canvas id="cv" width="320" height="420"></canvas>
<div class="ctrls">
  <button class="btn" id="bP">🔍 Acercar</button>
  <button class="btn" id="bM">🔭 Alejar</button>
  <button class="btn" id="bR">🎯 Centrar Sol</button>
</div>
<div id="info" class="info">
  <h2 id="iTit">Planeta</h2>
  <div class="sub" id="iSub">Tipo</div>
  <div class="stats">
    <div>Radio: <b id="iRad"></b></div>
    <div>Órbita: <b id="iOrb"></b></div>
  </div>
  <p id="iDesc">Descripción</p>
  <button class="icerrar" id="iCerrar">Volver a la órbita</button>
</div>
</div>
<div class="ft">Arrastra para moverte · Toca un planeta para explorar</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=320, H=420;

// Datos Científicos (Simplificados para visualización)
var planets = [
  { n:'Sol', c:'#ffdd00', r:35, d:0, s:0, t:'Estrella Enana Amarilla', rad:'696,340 km', orb:'Centro', i:'Es el corazón de nuestro sistema solar, una bola gigante de gas caliente que genera la energía que permite la vida en la Tierra.' },
  { n:'Mercurio', c:'#a8a8a8', r:4, d:65, s:0.04, t:'Planeta Rocoso', rad:'2,439 km', orb:'88 días', i:'El planeta más pequeño y cercano al Sol. No tiene atmósfera para retener el calor, por lo que sus temperaturas varían de -180°C a 430°C.' },
  { n:'Venus', c:'#e5b871', r:9, d:95, s:0.025, t:'Planeta Rocoso', rad:'6,051 km', orb:'225 días', i:'El planeta más caliente de todos. Tiene una atmósfera espesa y tóxica que atrapa el calor en un efecto invernadero desbocado.' },
  { n:'Tierra', c:'#4b98ff', r:10, d:130, s:0.02, t:'Planeta Rocoso', rad:'6,371 km', orb:'365 días', i:'Nuestro hogar. Es el único planeta conocido que alberga vida y que tiene agua líquida en su superficie.', 
    moons:[{r:2.5, d:18, s:0.08, c:'#ddd'}] },
  { n:'Marte', c:'#f5422a', r:6, d:165, s:0.016, t:'Planeta Rocoso', rad:'3,389 km', orb:'687 días', i:'El "Planeta Rojo". Su color se debe al óxido de hierro (óxido) en su superficie. Alguna vez tuvo ríos y lagos.' },
  { n:'Júpiter', c:'#d39c7e', r:20, d:230, s:0.008, t:'Gigante Gaseoso', rad:'69,911 km', orb:'12 años', i:'El planeta más grande. Podría contener más de 1,300 Tierras en su interior. Su Gran Mancha Roja es una tormenta gigante.' },
  { n:'Saturno', c:'#f0d999', r:16, d:300, s:0.005, t:'Gigante Gaseoso', rad:'58,232 km', orb:'29 años', i:'Famoso por su increíble sistema de anillos, compuestos de miles de millones de trozos de hielo y roca.', rings:true },
  { n:'Urano', c:'#7fdbff', r:12, d:360, s:0.003, t:'Gigante Helado', rad:'25,362 km', orb:'84 años', i:'Gira de lado, probablemente debido a una colisión colosal en el pasado. Es el planeta más frío del sistema.' },
  { n:'Neptuno', c:'#2154ff', r:12, d:415, s:0.002, t:'Gigante Helado', rad:'24,622 km', orb:'165 años', i:'El planeta más alejado del Sol. Es un mundo oscuro, frío y barrido por vientos supersónicos.' }
];

// Generar campo de estrellas (Parallax)
var stars = [];
for(var i=0; i<200; i++) stars.push({x:Math.random()*W*2, y:Math.random()*H*2, r:Math.random()*1.5, p:Math.random()*0.5+0.1, s:Math.random()*2+1});

var cx=W/2, cy=H/2;
var pan={x:0, y:0}, tPan={x:0, y:0};
var zoom=0.55, tZoom=0.55;
var time=0, timeSpeed=1;
var selected = null;
var isDragging=false, lx=0, ly=0, dragged=false;

// UI Elements
var iDiv = document.getElementById('info');
var btnT = document.getElementById('bT');

function selectPlanet(p){
  selected = p;
  document.getElementById('iTit').textContent = p.n;
  document.getElementById('iSub').textContent = p.t;
  document.getElementById('iDesc').textContent = p.i;
  document.getElementById('iRad').textContent = p.rad;
  document.getElementById('iOrb').textContent = p.orb;
  iDiv.className = 'info show';
  tZoom = 1.5; // Acercar al seleccionar
}

document.getElementById('iCerrar').onclick = function(){
  selected = null;
  iDiv.className = 'info';
  tZoom = 0.55; tPan = {x:0, y:0};
};

document.getElementById('bP').onclick = function(){ tZoom = Math.min(tZoom+0.3, 3); };
document.getElementById('bM').onclick = function(){ tZoom = Math.max(tZoom-0.3, 0.2); };
document.getElementById('bR').onclick = function(){ tPan = {x:0, y:0}; tZoom=0.55; };

var velArr = [1, 2, 5, 0];
var velIdx = 0;
btnT.onclick = function(){
  velIdx = (velIdx + 1) % velArr.length;
  timeSpeed = velArr[velIdx];
  btnT.textContent = timeSpeed === 0 ? 'Pausa' : 'Velocidad: x' + timeSpeed;
};

// Touch Controls
cv.addEventListener('pointerdown', function(e){
  isDragging = true; dragged = false;
  lx = e.clientX; ly = e.clientY;
});
cv.addEventListener('pointermove', function(e){
  if(isDragging){
    var dx = e.clientX - lx; var dy = e.clientY - ly;
    if(Math.hypot(dx, dy) > 2) dragged = true;
    tPan.x += dx / zoom; tPan.y += dy / zoom;
    pan.x += dx / zoom; pan.y += dy / zoom; // instant pan
    lx = e.clientX; ly = e.clientY;
  }
});
cv.addEventListener('pointerup', function(e){
  isDragging = false;
  if(!dragged){
    var rect = cv.getBoundingClientRect();
    var tx = e.clientX - rect.left;
    var ty = e.clientY - rect.top;
    // Map screen coordinates to world
    var wx = (tx - cx) / zoom - pan.x;
    var wy = (ty - cy) / zoom - pan.y;
    
    for(var i=0; i<planets.length; i++){
      var p = planets[i];
      if(Math.hypot(wx - p.px, wy - p.py) < p.r + 20/zoom){ // hit radius scales
        selectPlanet(p); break;
      }
    }
  }
});
window.addEventListener('pointercancel', function(){ isDragging=false; });

function frame(){
  // Update Lerp
  pan.x += (tPan.x - pan.x) * 0.1;
  pan.y += (tPan.y - pan.y) * 0.1;
  zoom += (tZoom - zoom) * 0.1;
  
  if(!selected) time += timeSpeed;
  else {
    time += timeSpeed * 0.2; // Slow down time slightly when inspecting
    tPan.x = -selected.px;
    tPan.y = -selected.py;
  }
  
  // Background
  x.fillStyle = '#0b1021'; x.fillRect(0,0,W,H);
  
  // Draw Stars (Parallax)
  x.fillStyle = '#fff';
  for(var i=0; i<stars.length; i++){
    var s = stars[i];
    var sx = ((s.x + pan.x * s.p * zoom) % (W*2)) - W/2;
    var sy = ((s.y + pan.y * s.p * zoom) % (H*2)) - H/2;
    var alpha = 0.3 + Math.sin(Date.now()*0.001*s.s)*0.3;
    x.globalAlpha = alpha;
    x.fillRect(sx, sy, s.r, s.r);
  }
  x.globalAlpha = 1;
  
  // Update Planet positions
  for(var i=0; i<planets.length; i++){
    var p = planets[i];
    p.px = Math.cos(time * p.s) * p.d;
    p.py = Math.sin(time * p.s) * p.d;
  }
  
  x.save();
  x.translate(cx, cy);
  x.scale(zoom, zoom);
  x.translate(pan.x, pan.y);
  
  // Draw Orbits
  x.strokeStyle = 'rgba(255,255,255,0.1)';
  x.lineWidth = 1 / zoom;
  for(var i=1; i<planets.length; i++){
    x.beginPath(); x.arc(0, 0, planets[i].d, 0, Math.PI*2); x.stroke();
  }
  
  // Draw Planets
  for(var i=0; i<planets.length; i++){
    var p = planets[i];
    
    // Sun Glow
    if(p.d === 0){
      var grd = x.createRadialGradient(p.px, p.py, 0, p.px, p.py, p.r*2.5);
      grd.addColorStop(0, '#fff');
      grd.addColorStop(0.2, '#ffdd00');
      grd.addColorStop(0.5, 'rgba(255, 100, 0, 0.5)');
      grd.addColorStop(1, 'transparent');
      x.fillStyle = grd;
      x.beginPath(); x.arc(p.px, p.py, p.r*2.5, 0, Math.PI*2); x.fill();
    }
    
    // Saturn's Rings
    if(p.rings){
      x.save(); x.translate(p.px, p.py); x.rotate(Math.PI/6);
      x.beginPath(); x.scale(1, 0.3); x.arc(0, 0, p.r*2.2, 0, Math.PI*2);
      x.strokeStyle = 'rgba(240,217,153,0.8)'; x.lineWidth = 6; x.stroke();
      x.beginPath(); x.arc(0, 0, p.r*2.8, 0, Math.PI*2);
      x.strokeStyle = 'rgba(200,180,120,0.6)'; x.lineWidth = 3; x.stroke();
      x.restore();
    }
    
    // Planet Body
    x.fillStyle = p.c;
    x.beginPath(); x.arc(p.px, p.py, p.r, 0, Math.PI*2); x.fill();
    
    // Shadow / Lighting (Fake 3D)
    if(p.d > 0){
      var ang = Math.atan2(p.py, p.px);
      var lg = x.createLinearGradient(
        p.px - Math.cos(ang)*p.r, p.py - Math.sin(ang)*p.r,
        p.px + Math.cos(ang)*p.r, p.py + Math.sin(ang)*p.r
      );
      lg.addColorStop(0, 'rgba(255,255,255,0.4)');
      lg.addColorStop(0.5, 'rgba(0,0,0,0)');
      lg.addColorStop(0.9, 'rgba(0,0,0,0.8)');
      x.fillStyle = lg;
      x.beginPath(); x.arc(p.px, p.py, p.r, 0, Math.PI*2); x.fill();
    }
    
    // Moons
    if(p.moons){
      for(var m=0; m<p.moons.length; m++){
        var mn = p.moons[m];
        var mx = p.px + Math.cos(time * mn.s) * mn.d;
        var my = p.py + Math.sin(time * mn.s) * mn.d;
        x.fillStyle = mn.c; x.beginPath(); x.arc(mx, my, mn.r, 0, Math.PI*2); x.fill();
      }
    }
    
    // Labels (only if zoomed out enough or selected)
    if(zoom > 0.4 && (!selected || selected === p)){
       x.fillStyle = '#fff'; x.font = (10/zoom) + 'px sans-serif'; x.textAlign='center';
       x.globalAlpha = selected === p ? 1 : 0.5;
       x.fillText(p.n, p.px, p.py + p.r + (12/zoom));
       x.globalAlpha = 1;
    }
  }
  
  x.restore();
  requestAnimationFrame(frame);
}

frame();
})();
</script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🌌 SISTEMA SOLAR · IKAIBOT-MD By Liu",
        "Mini-app educativa interactiva. Toca un planeta o arrastra la pantalla."
    )
}
handler.help = ['solar']
handler.tags = ['herramientas']
handler.command = /^(solar)$/i
handler.group = true

export default handler
