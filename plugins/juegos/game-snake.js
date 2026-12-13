// 🐍 SNAKE MEJORADO VISUALMENTE (DISEÑO ARCADE CRT)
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
body { background: #1a1a24; color: #4ade80; font-family: "Courier New", monospace; text-align: center; margin: 0; overflow: hidden; touch-action: none; user-select: none; -webkit-tap-highlight-color: transparent;}
.w { padding: 15px; max-width: 400px; margin: 0 auto; background: #2a2a35; border-radius: 16px; border-bottom: 6px solid #15151c; box-shadow: 0 10px 30px rgba(0,0,0,0.5); }
.screen-container { position: relative; padding: 6px; background: #000; border-radius: 8px; border: 4px solid #4ade80; box-shadow: inset 0 0 20px rgba(74,222,128,0.2), 0 0 15px rgba(74,222,128,0.4); }
.screen-container::after { content: " "; display: block; position: absolute; top: 0; left: 0; bottom: 0; right: 0; background: linear-gradient(rgba(18, 16, 16, 0) 50%, rgba(0, 0, 0, 0.25) 50%), linear-gradient(90deg, rgba(255, 0, 0, 0.06), rgba(0, 255, 0, 0.02), rgba(0, 0, 255, 0.06)); z-index: 2; background-size: 100% 4px, 6px 100%; pointer-events: none; }
canvas { background: #0a1410; display: block; width: 100%; max-height: 250px; image-rendering: pixelated; touch-action: none;}
.dpad { display: grid; grid-template-columns: repeat(3, 1fr); gap: 10px; max-width: 220px; margin: 25px auto 10px auto;}
.btn { background: linear-gradient(180deg, #3f3f4e 0%, #2a2a35 100%); color: #4ade80; border: 2px solid #15151c; border-radius: 12px; padding: 22px 0; font-size: 24px; font-weight: bold; cursor: pointer; touch-action: none; box-shadow: inset 0 2px 2px rgba(255,255,255,0.1), 0 4px 0 #15151c, 0 8px 10px rgba(0,0,0,0.4); text-shadow: 0 2px 4px rgba(0,0,0,0.5); transition: all 0.05s;}
.btn:active { transform: translateY(4px); box-shadow: inset 0 2px 2px rgba(255,255,255,0.1), 0 0 0 #15151c, 0 4px 4px rgba(0,0,0,0.4); background: linear-gradient(180deg, #4ade80 0%, #22c55e 100%); color: #000; text-shadow: none; }
.empty { background: transparent; border: none; box-shadow: none;}
.sc-board { display: flex; justify-content: space-between; font-size: 18px; font-weight: bold; margin-bottom: 12px; text-shadow: 0 0 8px rgba(74,222,128,0.6);}
</style>
<body>
  <div class="w">
    <div class="sc-board">
       <span id="sc">SCORE: 0</span> <span id="hi">BEST: 0</span>
    </div>
    <div class="screen-container">
       <canvas id="c" width="200" height="200"></canvas>
    </div>
    
    <div class="dpad">
       <div class="empty"></div>
       <button class="btn" id="up">▲</button>
       <div class="empty"></div>
       <button class="btn" id="left">◀</button>
       <button class="btn" id="down">▼</button>
       <button class="btn" id="right">▶</button>
    </div>
    
    <div id="msg" style="margin-top:15px; color:#ef4444; font-weight:bold; height:20px; text-shadow: 0 0 5px rgba(239,68,68,0.5);"></div>
  </div>
  <script>
  (function(){
     var canvas = document.getElementById('c'), ctx = canvas.getContext('2d');
     var grid = 10, count = 0, score = 0, best = 0;
     try { best = parseInt(localStorage.getItem('ik_snake')) || 0; } catch(e){}
     document.getElementById('hi').innerText = "BEST: " + best;
     var snake = { x: 100, y: 100, dx: grid, dy: 0, cells: [], maxCells: 4 };
     var apple = { x: 150, y: 150 };
     var AC = null, speed = 12, dead = false;
     
     // Funcin para bordes curvos
     function roundRect(x, y, w, h, r) {
         ctx.beginPath();
         ctx.moveTo(x + r, y); ctx.lineTo(x + w - r, y); ctx.quadraticCurveTo(x + w, y, x + w, y + r);
         ctx.lineTo(x + w, y + h - r); ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
         ctx.lineTo(x + r, y + h); ctx.quadraticCurveTo(x, y + h, x, y + h - r);
         ctx.lineTo(x, y + r); ctx.quadraticCurveTo(x, y, x + r, y); ctx.closePath();
     }
     
     function beep(freq, dur) {
         if(!AC) { try{AC = new (window.AudioContext||window.webkitAudioContext)();}catch(e){} }
         if(!AC) return;
         var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
         o.type = 'square'; o.frequency.value = freq;
         g.gain.setValueAtTime(0.1, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
         o.connect(g); g.connect(AC.destination); o.start(t); o.stop(t + dur);
     }
     
     function rand(min, max) { return Math.floor(Math.random() * (max - min)) + min; }
     
     function reset() {
         snake.x = 100; snake.y = 100; snake.cells = []; snake.maxCells = 4;
         snake.dx = grid; snake.dy = 0; score = 0; speed = 12; dead = false;
         apple.x = rand(0, 20) * grid; apple.y = rand(0, 20) * grid;
         document.getElementById('msg').innerText = "";
         document.getElementById('sc').innerText = "SCORE: " + score;
     }

     function loop() {
         requestAnimationFrame(loop);
         if (++count < speed) return;
         count = 0;
         if(dead) return;
         
         // Limpiar y dibujar Fondo Cuadriculado
         ctx.fillStyle = '#0a1410'; ctx.fillRect(0,0,canvas.width,canvas.height);
         ctx.fillStyle = '#112218';
         for(var i=0; i<canvas.width; i+=grid) { ctx.fillRect(i, 0, 1, canvas.height); ctx.fillRect(0, i, canvas.width, 1); }
         
         snake.x += snake.dx; snake.y += snake.dy;
         
         if (snake.x < 0) snake.x = canvas.width - grid;
         else if (snake.x >= canvas.width) snake.x = 0;
         if (snake.y < 0) snake.y = canvas.height - grid;
         else if (snake.y >= canvas.height) snake.y = 0;
         
         snake.cells.unshift({x: snake.x, y: snake.y});
         if (snake.cells.length > snake.maxCells) snake.cells.pop();
         
         // Dibujar Manzana (Cereza Pixel)
         let glow = (Date.now()%600 < 300);
         ctx.fillStyle = glow ? '#ef4444' : '#dc2626'; 
         ctx.beginPath(); ctx.arc(apple.x + grid/2, apple.y + grid/2 + 1, grid/2.2, 0, Math.PI*2); ctx.fill();
         ctx.fillStyle = '#22c55e'; // Hoja
         ctx.fillRect(apple.x + grid/2, apple.y - 2, 3, 4);
         
         // Dibujar Serpiente
         snake.cells.forEach(function(cell, index) {
             let isHead = (index === 0);
             ctx.fillStyle = isHead ? '#86efac' : '#4ade80';
             roundRect(cell.x+1, cell.y+1, grid-2, grid-2, 3);
             ctx.fill();
             
             // Ojos en la cabeza
             if (isHead) {
                 ctx.fillStyle = '#000';
                 let ex1, ey1, ex2, ey2;
                 if(snake.dx > 0) { ex1 = cell.x+6; ey1 = cell.y+2; ex2 = cell.x+6; ey2 = cell.y+6; }
                 else if(snake.dx < 0) { ex1 = cell.x+2; ey1 = cell.y+2; ex2 = cell.x+2; ey2 = cell.y+6; }
                 else if(snake.dy > 0) { ex1 = cell.x+2; ey1 = cell.y+6; ex2 = cell.x+6; ey2 = cell.y+6; }
                 else { ex1 = cell.x+2; ey1 = cell.y+2; ex2 = cell.x+6; ey2 = cell.y+2; }
                 ctx.fillRect(ex1, ey1, 2, 2); ctx.fillRect(ex2, ey2, 2, 2);
             }
             
             if (cell.x === apple.x && cell.y === apple.y) {
                 snake.maxCells++; score += 10; speed = Math.max(4, speed - 0.2);
                 beep(600 + (score*2), 0.1);
                 if(score > best) { best = score; try{localStorage.setItem('ik_snake', best);}catch(e){} document.getElementById('hi').innerText = "BEST: " + best; }
                 document.getElementById('sc').innerText = "SCORE: " + score;
                 apple.x = rand(0, 20) * grid; apple.y = rand(0, 20) * grid;
             }
             for (var j = index + 1; j < snake.cells.length; j++) {
                 if (cell.x === snake.cells[j].x && cell.y === snake.cells[j].y) {
                     dead = true; beep(150, 0.4);
                     document.getElementById('msg').innerText = "☠️ TOCA PARA REINICIAR";
                 }
             }
         });
     }
     
     document.getElementById('c').addEventListener('pointerdown', function() { if(dead) reset(); });
     
     function go(d) {
         if(AC && AC.state === 'suspended') AC.resume();
         if(dead) reset();
         if(d==='u' && snake.dy === 0) { snake.dy = -grid; snake.dx = 0; }
         if(d==='d' && snake.dy === 0) { snake.dy = grid; snake.dx = 0; }
         if(d==='l' && snake.dx === 0) { snake.dx = -grid; snake.dy = 0; }
         if(d==='r' && snake.dx === 0) { snake.dx = grid; snake.dy = 0; }
     }
     
     function bindBtn(id, dir) {
         var b = document.getElementById(id);
         var fn = function(e){ e.preventDefault(); e.stopPropagation(); go(dir); };
         b.addEventListener('touchstart', fn, {passive:false});
         b.addEventListener('mousedown', fn);
     }
     
     bindBtn('up', 'u'); bindBtn('down', 'd'); bindBtn('left', 'l'); bindBtn('right', 'r');
     
     reset();
     requestAnimationFrame(loop);
  })();
  </script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🐍 SNAKE CLÁSICO · IKAIBOT-MD By Liu",
        "Diseño Arcade retro con tubo CRT y sombras."
    )
}
handler.help = ['snake', 'vibora']
handler.tags = ['juegos']
handler.command = /^(snake|vibora)$/i
handler.group = true

export default handler
