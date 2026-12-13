// 🐦 FLAPPY BIRD — Juego HTML5 interactivo · Comando: .flappy
// Arquitectura actualizada: Meta AI WebView (GenAIaeacdsnwHtmlPrimitive + FOAIDNixelButtonSheets)
import { sendMetaAiHtml } from '../../lib/meta-ai-html.js';

let handler = async (m, { conn }) => {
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
.ov span{color:#6b7681;font-size:11px;font-weight:500;margin-top:6px}
.ov.h{display:none}
.ft{text-align:center;color:#6b7681;font-size:12px;font-weight:500;margin-top:14px}
</style>
<body>
<div class="w">
<div class="top">
<div><div class="br">IKAIBOT FLAPPY</div><div class="nm">Flappy Bird</div></div>
<div class="ri"><div class="sc" id="sc">0</div><div class="sb" id="hi">BEST 0</div></div>
</div>
<div class="ar">
<canvas id="cv" width="180" height="260"></canvas>
<div class="ov" id="ov">TOCA PARA VOLAR<span>Esquiva los tubos</span></div>
</div>
<div class="ft" id="ft">Créditos: IKAIBOT-MD By Liu</div>
</div>
<script>
(function(){
var cv=document.getElementById('cv');
var x=cv.getContext('2d');
var W=180,H=260;
var scE=document.getElementById('sc');
var hiE=document.getElementById('hi');
var ovE=document.getElementById('ov');

var st=0,score=0,best=0,fr=0;
try{best=parseInt(localStorage.getItem('ik_flap'))||0}catch(e){}
hiE.textContent='BEST '+best;

var by=130,bv=0,bx=35,bw=10,bh=8;
var GR=0.35,FLAP=-4.5;
var pipes=[],PW=20,GAP=55,spd=1.5;

function addPipe(){
  var minY=30,maxY=H-30-GAP;
  var py=minY+Math.random()*(maxY-minY);
  pipes.push({x:W,y:py,passed:false});
}

function reset(){
  by=130;bv=0;pipes=[];score=0;fr=0;spd=1.5;
  scE.textContent='0';
  st=1;ovE.className='ov h';
}

function die(){
  st=2;
  if(score>best){best=score;try{localStorage.setItem('ik_flap',best)}catch(e){}}
  hiE.textContent='BEST '+best;
  ovE.innerHTML='FIN DEL JUEGO<span>Puntos: '+score+' · Toca para reiniciar</span>';
  ovE.className='ov';
}

function frame(){
  x.fillStyle='#1a1e23';
  x.fillRect(0,0,W,H);

  // Suelo
  x.strokeStyle='#2d333b';x.lineWidth=1;
  x.setLineDash([5,4]);x.beginPath();
  x.moveTo(0,H-4);x.lineTo(W,H-4);x.stroke();
  x.setLineDash([]);

  if(st===1){
    fr++;
    bv+=GR;by+=bv;
    spd=1.5+score*0.03;

    if(fr%Math.max(35,Math.floor(80/spd*1.5))===0)addPipe();

    for(var i=pipes.length-1;i>=0;i--){
      var p=pipes[i];p.x-=spd;
      // Colisión
      if(bx+bw>p.x&&bx<p.x+PW){
        if(by<p.y||by+bh>p.y+GAP)die();
      }
      if(!p.passed&&p.x+PW<bx){p.passed=true;score++;scE.textContent=score}
      if(p.x<-PW)pipes.splice(i,1);
    }
    if(by<0||by+bh>H-4)die();
  }

  // Tubos
  x.fillStyle='#00c878';
  for(var i=0;i<pipes.length;i++){
    var p=pipes[i];
    x.fillRect(p.x,0,PW,p.y);
    x.fillRect(p.x,p.y+GAP,PW,H-p.y-GAP);
    // Bordes de tubo
    x.fillStyle='#00a060';
    x.fillRect(p.x-2,p.y-4,PW+4,4);
    x.fillRect(p.x-2,p.y+GAP,PW+4,4);
    x.fillStyle='#00c878';
  }

  // Pájaro
  x.save();
  x.translate(bx+bw/2,by+bh/2);
  var rot=Math.min(0.7,Math.max(-0.7,bv*0.1));
  x.rotate(rot);
  x.fillStyle='#f1c40f';
  x.fillRect(-bw/2,-bh/2,bw,bh);
  x.fillStyle='#e67e22';
  x.fillRect(bw/2-1,-1,4,3);
  x.fillStyle='#111';
  x.fillRect(1,-bh/2+2,2,2);
  x.fillStyle='#fff';
  x.fillRect(0,-bh/2+1,3,3);
  x.fillStyle='#111';
  x.fillRect(1,-bh/2+2,2,2);
  x.restore();

  requestAnimationFrame(frame);
}

function tap(){
  if(st===0){reset();bv=FLAP;return}
  if(st===2){reset();bv=FLAP;return}
  if(st===1)bv=FLAP;
}

document.addEventListener('pointerdown',function(e){e.preventDefault();tap()});
document.addEventListener('keydown',function(e){if(e.code==='Space'){e.preventDefault();tap()}});
frame();
})();
</script>
</body>`

    try {
        await m.react('🐦');
    } catch {}

    await sendMetaAiHtml(conn, m.chat, {
        id: `flappy-${Date.now()}`,
        title: 'Flappy Bird',
        subtitle: '🐦 Flappy Bird · IKAIBOT-MD By Liu',
        buttonText: 'CLICK AQUI Jugar Flappy Bird',
        tabHeader: '🐦 Flappy Bird',
        htmlPayload: html,
        sourceTitle: 'Flappy Bird'
    });
}
handler.help = ['flappy']
handler.tags = ['juegos']
handler.command = /^flappy$/i
handler.group = true

export default handler
