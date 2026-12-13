// 🧱 ARKANOID MUSICAL MEJORADO VISUALMENTE (DISEÑO CYBERPUNK/NEÓN)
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
body { background: #0f0c29; background: linear-gradient(to bottom, #24243e, #302b63, #0f0c29); color: #00e5ff; font-family: "Segoe UI", sans-serif; text-align: center; margin: 0; overflow: hidden; touch-action: none; user-select: none; -webkit-tap-highlight-color: transparent;}
.w { padding: 15px; max-width: 400px; margin: 0 auto;}
.screen-container { padding: 4px; background: linear-gradient(135deg, #00e5ff, #d500f9); border-radius: 12px; box-shadow: 0 10px 30px rgba(0,229,255,0.4); }
canvas { background: #050510; display: block; width: 100%; max-height: 280px; border-radius: 8px; touch-action: none;}
.dpad { display: flex; justify-content: space-between; gap: 15px; margin-top: 25px;}
.btn { flex: 1; background: linear-gradient(180deg, #1f1c3a 0%, #110d21 100%); color: #00e5ff; border: 2px solid #090614; border-radius: 16px; padding: 22px; font-size: 26px; font-weight: 900; cursor: pointer; touch-action: none; box-shadow: inset 0 2px 5px rgba(255,255,255,0.1), 0 6px 0 #090614, 0 10px 15px rgba(0,0,0,0.5); text-shadow: 0 0 10px rgba(0,229,255,0.8); transition: all 0.05s;}
.btn:active { transform: translateY(6px); box-shadow: inset 0 2px 5px rgba(255,255,255,0.1), 0 0 0 #090614, 0 4px 5px rgba(0,0,0,0.5); background: linear-gradient(180deg, #00e5ff 0%, #0096c7 100%); color: #000; text-shadow: none; }
.sc-board { display: flex; justify-content: space-between; font-weight: 900; margin-bottom: 12px; font-size: 16px; text-shadow: 0 0 10px #00e5ff;}
</style>
<body>
  <div class="w">
    <div class="sc-board">
       <span id="sc">SCORE: 0</span> <span id="hi">BEST: 0</span>
    </div>
    <div class="screen-container">
       <canvas id="c" width="240" height="300"></canvas>
    </div>
    
    <div class="dpad">
       <button class="btn" id="l">◀ IZQ</button>
       <button class="btn" id="r">DER ▶</button>
    </div>
    <div id="msg" style="margin-top:10px; color:#ff0055; font-weight:bold; height:20px; text-shadow: 0 0 8px rgba(255,0,85,0.8);"></div>
  </div>
  <script>
  (function(){
     var canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
     var score = 0, best = 0;
     try { best = parseInt(localStorage.getItem('ik_ark')) || 0; } catch(e){}
     document.getElementById('hi').innerText = "BEST: " + best;
     var AC = null;
     
     var scale = [261.63, 293.66, 329.63, 392.00, 440.00, 523.25, 587.33, 659.25];
     
     // Funcin para bordes curvos
     function roundRect(x, y, w, h, r) {
         ctx.beginPath();
         ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
         ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
         ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
         ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
     }
     
     function beep(i) {
         if(!AC) { try{AC = new (window.AudioContext||window.webkitAudioContext)();}catch(e){} }
         if(!AC) return;
         var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
         o.type = 'sine'; o.frequency.value = scale[i % scale.length];
         g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.3);
         o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t+0.3);
     }
     function buzz() {
         if(!AC) return;
         var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
         o.type = 'sawtooth'; o.frequency.value = 100;
         g.gain.setValueAtTime(0.2, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.4);
         o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t+0.4);
     }
     
     var paddle = { x: 95, y: 280, w: 50, h: 8, dx: 6, moveL: false, moveR: false };
     var ball = { x: 120, y: 260, r: 5, dx: 3.5, dy: -3.5 };
     var bricks = [];
     var rows = 5, cols = 6;
     var bW = 34, bH = 12, pad = 4, offTop = 30, offLeft = 8;
     var dead = false, win = false;
     
     // Estrellas de fondo
     var stars = [];
     for(let i=0; i<30; i++) stars.push({x: Math.random()*240, y: Math.random()*300, z: Math.random()*1.5});
     
     function initBricks() {
         bricks = [];
         for(var r=0; r<rows; r++){
             bricks[r] = [];
             for(var c=0; c<cols; c++){
                 bricks[r][c] = { x: offLeft + c*(bW+pad), y: offTop + r*(bH+pad), status: 1 };
             }
         }
     }
     
     function reset() {
         score = 0; document.getElementById('sc').innerText = "SCORE: 0";
         paddle.x = 95; ball.x = 120; ball.y = 260; ball.dx = 3.5; ball.dy = -3.5;
         dead = false; win = false; document.getElementById('msg').innerText = "";
         initBricks();
     }
     
     function draw() {
         ctx.clearRect(0,0,canvas.width,canvas.height);
         
         // Fondo Espacial Animado
         ctx.fillStyle = '#050510'; ctx.fillRect(0,0,canvas.width,canvas.height);
         ctx.fillStyle = 'rgba(255,255,255,0.5)';
         stars.forEach(function(s) {
             s.y += s.z; if(s.y > 300) s.y = 0;
             ctx.fillRect(s.x, s.y, s.z, s.z);
         });
         
         var bCount = 0;
         for(var r=0; r<rows; r++){
             for(var c=0; c<cols; c++){
                 var b = bricks[r][c];
                 if(b.status === 1) {
                     bCount++;
                     // Ladrillos con efecto cristal/relieve 3D
                     ctx.fillStyle = 'hsl('+(r*55)+', 100%, 55%)';
                     ctx.fillRect(b.x, b.y, bW, bH);
                     ctx.fillStyle = 'rgba(255,255,255,0.3)'; // Brillo superior
                     ctx.fillRect(b.x, b.y, bW, bH/2);
                     ctx.fillStyle = 'rgba(0,0,0,0.2)'; // Sombra inferior
                     ctx.fillRect(b.x, b.y+bH/2, bW, bH/2);
                     ctx.strokeStyle = 'rgba(0,0,0,0.4)';
                     ctx.strokeRect(b.x, b.y, bW, bH);
                 }
             }
         }
         
         if(bCount === 0 && !win) {
             win = true; ball.dx = 0; ball.dy = 0;
             document.getElementById('msg').innerText = "¡NIVEL COMPLETADO! TOCA PARA SEGUIR";
             beep(5); beep(7);
         }
         
         // Paddle Nen (Bordes redondos y brillo)
         ctx.shadowBlur = 15; ctx.shadowColor = '#00e5ff';
         ctx.fillStyle = '#fff';
         roundRect(paddle.x, paddle.y, paddle.w, paddle.h, 4); ctx.fill();
         ctx.fillStyle = '#00e5ff';
         roundRect(paddle.x+2, paddle.y+2, paddle.w-4, paddle.h-4, 2); ctx.fill();
         ctx.shadowBlur = 0;
         
         // Ball Nen (Degradado radial)
         var grad = ctx.createRadialGradient(ball.x-1, ball.y-1, 0, ball.x, ball.y, ball.r);
         grad.addColorStop(0, '#fff'); grad.addColorStop(1, '#00e5ff');
         ctx.shadowBlur = 10; ctx.shadowColor = '#00e5ff';
         ctx.beginPath(); ctx.arc(ball.x, ball.y, ball.r, 0, Math.PI*2);
         ctx.fillStyle = grad; ctx.fill(); ctx.closePath();
         ctx.shadowBlur = 0;
         
         if(dead || win) return;
         
         if(paddle.moveL && paddle.x > 0) paddle.x -= paddle.dx;
         if(paddle.moveR && paddle.x + paddle.w < canvas.width) paddle.x += paddle.dx;
         
         ball.x += ball.dx; ball.y += ball.dy;
         
         if(ball.x - ball.r < 0 || ball.x + ball.r > canvas.width) ball.dx = -ball.dx;
         if(ball.y - ball.r < 0) ball.dy = -ball.dy;
         else if(ball.y + ball.r > canvas.height) { 
             dead = true; 
             document.getElementById('msg').innerText="☠️ TOCA PARA REINICIAR"; 
             buzz(); 
         }
         
         if(ball.y + ball.r > paddle.y && ball.x > paddle.x && ball.x < paddle.x + paddle.w) {
             ball.dy = -Math.abs(ball.dy);
             ball.dx = ((ball.x - (paddle.x + paddle.w/2)) / (paddle.w/2)) * 4;
             beep(0);
         }
         
         for(var r=0; r<rows; r++){
             for(var c=0; c<cols; c++){
                 var b = bricks[r][c];
                 if(b.status === 1) {
                     if(ball.x > b.x && ball.x < b.x+bW && ball.y > b.y && ball.y < b.y+bH) {
                         ball.dy = -ball.dy;
                         b.status = 0;
                         score += 10;
                         if(score > best) { best=score; try{localStorage.setItem('ik_ark',best)}catch(e){} document.getElementById('hi').innerText="BEST: "+best; }
                         document.getElementById('sc').innerText="SCORE: "+score;
                         beep(Math.floor(Math.random() * scale.length));
                     }
                 }
             }
         }
     }
     
     function loop() { requestAnimationFrame(loop); draw(); }
     
     var startAC = function() { 
         if(AC && AC.state==='suspended') AC.resume(); 
         if(dead) reset(); 
         if(win) { initBricks(); win = false; ball.x = 120; ball.y = 260; ball.dy = -3.5; ball.dx = 3.5; document.getElementById('msg').innerText = ""; }
     }
     
     function bindBtn(id, isLeft) {
         var b = document.getElementById(id);
         var press = function(e){ e.preventDefault(); e.stopPropagation(); if(isLeft) paddle.moveL=true; else paddle.moveR=true; startAC(); };
         var rel = function(e){ e.preventDefault(); e.stopPropagation(); if(isLeft) paddle.moveL=false; else paddle.moveR=false; };
         b.addEventListener('touchstart', press, {passive:false});
         b.addEventListener('mousedown', press);
         b.addEventListener('touchend', rel);
         b.addEventListener('mouseup', rel);
         b.addEventListener('touchcancel', rel);
         b.addEventListener('mouseleave', rel);
     }
     
     bindBtn('l', true); bindBtn('r', false);
     document.getElementById('c').addEventListener('touchstart', startAC);
     
     reset(); loop();
  })();
  </script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🧱 ARKANOID MUSICAL · IKAIBOT-MD By Liu",
        "Diseño Cyberpunk neón con físicas mejoradas."
    )
}
handler.help = ['arkanoid', 'bloques']
handler.tags = ['juegos']
handler.command = /^(arkanoid|bloques)$/i
handler.group = true

export default handler
