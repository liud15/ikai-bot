// ═══════════════════════════════════════════════════════════════
// 🦖 DINO RUNNER — Juego HTML5 Canvas interactivo en WhatsApp
//    Comando: .dino
//    Arquitectura actualizada: Meta AI WebView (GenAIaeacdsnwHtmlPrimitive + FOAIDNixelButtonSheets)
//    Créditos: IKAIBOT-MD
// ═══════════════════════════════════════════════════════════════

import { sendMetaAiHtml } from '../../lib/meta-ai-html.js';

// ─── HANDLER ─────────────────────────────────────────────────
let handler = async (m, { conn }) => {
    const jid = m.chat

    const html = `<style>
*{margin:0;padding:0;box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent}
html,body{background:transparent;font-family:-apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,sans-serif;padding:8px;overflow:hidden}
.wrap{width:100%;max-width:420px;background:#282d33;border-radius:16px;padding:20px;box-shadow:0 4px 20px rgba(0,0,0,.35)}
.top{display:flex;justify-content:space-between;align-items:flex-end;margin-bottom:16px}
.brand{color:#6b7681;font-size:10px;letter-spacing:2px;text-transform:uppercase;font-weight:700}
.name{color:#fff;font-size:20px;font-weight:800;margin-top:2px}
.nums{text-align:right}
.sc{color:#00c878;font-size:18px;font-weight:700;font-variant-numeric:tabular-nums;letter-spacing:1px}
.hsc{color:#6b7681;font-size:10px;font-variant-numeric:tabular-nums;margin-top:2px}
.area{position:relative;width:100%;background:#1a1e23;border-radius:12px;border:1.5px solid #3a4048;overflow:hidden}
canvas{display:block;width:100%;height:auto;image-rendering:pixelated;image-rendering:crisp-edges}
.ov{position:absolute;inset:0;display:flex;flex-direction:column;align-items:center;justify-content:center;color:#fff;font-weight:700;font-size:15px;letter-spacing:1px;pointer-events:none;text-shadow:0 2px 6px rgba(0,0,0,.8)}
.ov span{color:#6b7681;font-size:11px;font-weight:500;margin-top:6px;letter-spacing:0}
.ov.h{display:none}
.spd{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
</style>
<body>
<div class="wrap">
<div class="top">
<div><div class="brand">IKAIBOT DINO</div><div class="name">Dino Runner</div></div>
<div class="nums"><div class="sc" id="sc">00000</div><div class="hsc" id="hi">BEST 00000</div></div>
</div>
<div class="area" id="ar">
<canvas id="cv" width="240" height="160"></canvas>
<div class="ov" id="ov">TOCA PARA EMPEZAR<span>O presiona ESPACIO</span></div>
</div>
<div class="spd" id="sp">Velocidad 1.0x</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=240,H=160,GY=135;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var spE=document.getElementById('sp');
var ovE=document.getElementById('ov');

var st=0,score=0,best=0,spd=3,tick=0;
try{best=parseInt(localStorage.getItem('ik_dino'))||0}catch(e){}
hiE.textContent='BEST '+pad(best);

var dy={x:50,y:GY-28,w:28,h:28,vy:0,gr:0.55,jmp:-9.5};
var obs=[],cls=[],oTmr=80,cTmr=50;

function pad(n){var s=''+Math.floor(n);while(s.length<5)s='0'+s;return s}

function drawDino(){
  var px=dy.x,py=dy.y;
  x.fillStyle='#e0e0e0';
  x.fillRect(px+12,py,16,12);
  x.fillStyle='#1a1e23';
  x.fillRect(px+20,py+3,4,4);
  x.fillStyle='#e0e0e0';
  x.fillRect(px+28,py+4,4,5);
  x.fillRect(px+6,py+12,18,14);
  x.fillRect(px,py+14,6,8);
  x.fillRect(px-3,py+12,3,5);
  x.fillRect(px+24,py+16,5,4);
  if(st===1&&dy.y>=GY-dy.h){
    if(Math.floor(tick/5)%2===0){
      x.fillRect(px+8,py+26,5,6);
      x.fillRect(px+18,py+26,5,2);
    }else{
      x.fillRect(px+8,py+26,5,2);
      x.fillRect(px+18,py+26,5,6);
    }
  }else{
    x.fillRect(px+8,py+26,5,6);
    x.fillRect(px+18,py+26,5,6);
  }
}

function drawCactus(o){
  x.fillStyle='#e05555';
  var cx=o.x,cy=o.y,cw=o.w,ch=o.h;
  x.fillRect(cx+cw/2-3,cy,6,ch);
  x.fillRect(cx,cy+8,4,10);
  x.fillRect(cx+4,cy+14,cw/2-7,4);
  x.fillRect(cx+cw-4,cy+5,4,12);
  x.fillRect(cx+cw/2+3,cy+12,cw/2-7,4);
}

function drawCloud(cl){
  x.fillStyle='#3a4048';
  x.fillRect(cl.x,cl.y,28,4);
  x.fillRect(cl.x+4,cl.y-4,20,4);
  x.fillRect(cl.x+10,cl.y-7,10,3);
}

function drawGround(){
  x.strokeStyle='#2d333b';
  x.lineWidth=1;
  x.setLineDash([6,5]);
  x.beginPath();
  x.moveTo(0,GY);
  x.lineTo(W,GY);
  x.stroke();
  x.setLineDash([]);
}

function hit(o){
  var ax=dy.x+6,ay=dy.y+4,aw=dy.w-12,ah=dy.h+20;
  var bx=o.x+2,by=o.y+2,bw=o.w-4,bh=o.h-2;
  return ax<bx+bw&&ax+aw>bx&&ay<by+bh&&ay+ah>by;
}

function die(){
  st=2;
  ovE.innerHTML='FIN DEL JUEGO<span>TOCA PARA REINICIAR</span>';
  ovE.className='ov';
  if(Math.floor(score)>best){
    best=Math.floor(score);
    try{localStorage.setItem('ik_dino',best)}catch(e){}
    hiE.textContent='BEST '+pad(best);
  }
}

function reset(){
  obs.length=0;cls.length=0;
  score=0;spd=3;tick=0;oTmr=80;cTmr=50;
  dy.y=GY-dy.h;dy.vy=0;
  st=1;
  ovE.className='ov h';
  scE.textContent='00000';
  spE.textContent='Velocidad 1.0x';
}

function frame(){
  x.clearRect(0,0,W,H);
  drawGround();

  for(var i=cls.length-1;i>=0;i--){
    if(st===1)cls[i].x-=cls[i].s;
    drawCloud(cls[i]);
    if(cls[i].x<-40)cls.splice(i,1);
  }

  if(st===1){
    dy.vy+=dy.gr;
    dy.y+=dy.vy;
    if(dy.y>GY-dy.h){dy.y=GY-dy.h;dy.vy=0}

    oTmr--;
    if(oTmr<=0){
      var tw=Math.random()>0.6?22:14;
      obs.push({x:W+10,y:GY-24,w:tw,h:24});
      oTmr=Math.floor(40+Math.random()*50-spd*1.5);
      if(oTmr<28)oTmr=28;
    }

    cTmr--;
    if(cTmr<=0){
      cls.push({x:W+10,y:10+Math.random()*60,s:0.3+Math.random()*0.5});
      cTmr=Math.floor(50+Math.random()*70);
    }

    score+=0.06*(spd/3);
    scE.textContent=pad(score);
    spd+=0.0008;
    spE.textContent='Velocidad '+(spd/3).toFixed(1)+'x';
    tick++;
  }

  for(var i=obs.length-1;i>=0;i--){
    if(st===1)obs[i].x-=spd;
    drawCactus(obs[i]);
    if(st===1&&hit(obs[i]))die();
    if(obs[i].x<-30)obs.splice(i,1);
  }

  drawDino();
  requestAnimationFrame(frame);
}

function tap(){
  if(st===0||st===2)reset();
  else if(st===1&&dy.y>=GY-dy.h)dy.vy=dy.jmp;
}

document.addEventListener('pointerdown',function(e){e.preventDefault();tap()});
document.addEventListener('keydown',function(e){
  if(e.code==='Space'||e.code==='ArrowUp'){e.preventDefault();tap()}
});

frame();
})();
</script>
</body>`

    try {
        await m.react('🦖');
    } catch {}

    await sendMetaAiHtml(conn, jid, {
        id: `dino-${Date.now()}`,
        title: 'Dino Runner',
        subtitle: '🦖 Dino Runner · IKAIBOT-MD By Liu',
        buttonText: 'CLICK AQUI Jugar Dino Runner',
        tabHeader: '🦖 Dino Runner',
        htmlPayload: html,
        sourceTitle: 'Dino Runner'
    });
}

handler.help = ['dino']
handler.tags = ['juegos']
handler.command = /^dino$/i

handler.group = true

export default handler
