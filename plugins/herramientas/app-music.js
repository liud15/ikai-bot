// 🎵 REPRODUCTOR ESTILO SPOTIFY (Audio Procedural 8-bits)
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
*{margin:0;padding:0;box-sizing:border-box;font-family:-apple-system,sans-serif;user-select:none;-webkit-tap-highlight-color:transparent}
html,body{background:transparent;padding:10px;display:flex;justify-content:center}
.player{width:100%;max-width:350px;background:linear-gradient(180deg, #2a2d38 0%, #121216 100%);border-radius:24px;padding:25px;box-shadow:0 20px 40px rgba(0,0,0,0.8);color:#fff}
.hdr{display:flex;justify-content:space-between;align-items:center;font-size:12px;color:#8892b0;font-weight:700;letter-spacing:1px;margin-bottom:30px}
.hdr span{color:#1db954}
.cover-wrap{position:relative;width:100%;padding-top:100%;margin-bottom:30px}
.cover{position:absolute;top:0;left:0;width:100%;height:100%;border-radius:12px;box-shadow:0 10px 30px rgba(0,0,0,0.6);transition:transform 0.4s ease}
.cover.pulsing{animation:pulse 1s infinite alternate}
@keyframes pulse{ 0%{transform:scale(1)} 100%{transform:scale(1.03);box-shadow:0 15px 40px rgba(255,255,255,0.15)} }
.info{margin-bottom:25px;text-align:left}
.info h2{font-size:22px;font-weight:900;margin-bottom:5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.info p{font-size:15px;color:#b3b3b3;margin:0}
.prog-wrap{margin-bottom:20px}
.prog-bar{width:100%;height:4px;background:#404040;border-radius:2px;overflow:hidden;position:relative}
.prog-fill{height:100%;background:#fff;width:0%;transition:width 0.1s linear}
.times{display:flex;justify-content:space-between;font-size:11px;color:#a0a0a0;margin-top:8px}
.controls{display:flex;justify-content:space-between;align-items:center;padding:0 10px}
.btn{background:none;border:none;color:#fff;font-size:24px;cursor:pointer;outline:none}
.btn:active{opacity:0.6}
.btn-play{width:60px;height:60px;background:#1db954;border-radius:50%;color:#000;display:flex;justify-content:center;align-items:center;font-size:28px;padding-left:4px}
.btn-play.playing{padding-left:0}
</style>
<body>
  <div class="player">
     <div class="hdr">
        <div>▼</div>
        <div>PLAYLIST <span>RETRONW</span></div>
        <div>⋮</div>
     </div>
     
     <div class="cover-wrap">
        <div id="cover" class="cover" style="background:linear-gradient(135deg, #ff4b4b, #1e90ff)"></div>
     </div>
     
     <div class="info">
        <h2 id="title">Cargando...</h2>
        <p id="artist">...</p>
     </div>
     
     <div class="prog-wrap">
        <div class="prog-bar"><div id="prog" class="prog-fill"></div></div>
        <div class="times">
           <div id="t-cur">0:00</div>
           <div id="t-tot">0:00</div>
        </div>
     </div>
     
     <div class="controls">
        <button class="btn" id="prev">⏮</button>
        <button class="btn btn-play" id="play">▶</button>
        <button class="btn" id="next">⏭</button>
     </div>
  </div>
  
  <script>
    var freq = {
      'G3':196.00, 'A3':220.00, 'B3':246.94,
      'C4':261.63, 'D4':293.66, 'Eb4':311.13, 'E4':329.63, 'F4':349.23, 'Gb4':369.99, 'G4':392.00, 'Ab4':415.30, 'A4':440.00, 'Bb4':466.16, 'B4':493.88,
      'C5':523.25, 'Db5':554.37, 'D5':587.33, 'Eb5':622.25, 'E5':659.25, 'F5':698.46, 'Gb5':739.99, 'G5':783.99, 'Ab5':830.61, 'A5':880.00, 'Bb5':932.33, 'B5':987.77,
      'C6':1046.50
    };

    var playlist = [
      { 
        t: "Super Mario Theme", a: "Koji Kondo", 
        c: "linear-gradient(135deg, #ff0000, #ffcc00)", bpm: 180,
        n: "E5,E5,-,E5,-,C5,E5,-,G5,-,-,-,G4,-,-,-,C5,-,-,G4,-,-,E4,-,-,A4,-,B4,-,Bb4,A4,-,G4,E5,G5,A5,-,F5,G5,-,E5,-,C5,D5,B4".split(',')
      },
      { 
        t: "Tetris (Korobeiniki)", a: "Alexey Pajitnov", 
        c: "linear-gradient(135deg, #a200ff, #00fff2)", bpm: 160,
        n: "E5,B4,C5,D5,C5,B4,A4,A4,C5,E5,D5,C5,B4,B4,C5,D5,E5,C5,A4,A4,-,D5,F5,A5,G5,F5,E5,C5,E5,D5,C5,B4,B4,C5,D5,E5,C5,A4,A4".split(',')
      },
      { 
        t: "Marcha Imperial", a: "John Williams", 
        c: "linear-gradient(135deg, #222222, #e50000)", bpm: 110,
        n: "G4,G4,G4,Eb4,Bb4,G4,Eb4,Bb4,G4,-,-,-,D5,D5,D5,Eb5,Bb4,Gb4,Eb4,Bb4,G4".split(',')
      },
      {
        t: "Astronomia", a: "Vicetone & Tony Igy",
        c: "linear-gradient(135deg, #00c6ff, #0072ff)", bpm: 130,
        n: "F4,F4,F4,F4,F4,F4,F4,F4,F4,C5,Bb4,A4,G4,G4,G4,G4,G4,Bb4,A4,G4,F4,F4,F4,F4,D5,D5,D5,D5,C5,C5,C5,C5".split(',')
      }
    ];

    var cur = 0;
    var idx = 0;
    var playing = false;
    var timer = null;
    var AC = null;

    function playNote(note) {
      if(note === '-') return;
      var f = freq[note];
      if(!f) return;
      if(!AC) { try { AC = new (window.AudioContext||window.webkitAudioContext)(); } catch(e){} }
      if(!AC) return;
      var t = AC.currentTime, o = AC.createOscillator(), g = AC.createGain();
      o.type = 'square';
      o.frequency.setValueAtTime(f, t);
      g.gain.setValueAtTime(0.08, t);
      g.gain.exponentialRampToValueAtTime(0.001, t + (60000/(playlist[cur].bpm*2))/1000);
      o.connect(g); g.connect(AC.destination);
      o.start(t); o.stop(t + 0.5);
    }

    function fmtTime(sec) {
        var m = Math.floor(sec/60);
        var s = Math.floor(sec%60);
        return m + ":" + (s < 10 ? "0" : "") + s;
    }

    function updateUI() {
      var song = playlist[cur];
      document.getElementById('title').textContent = song.t;
      document.getElementById('artist').textContent = song.a;
      document.getElementById('cover').style.background = song.c;
      
      var pct = (idx / song.n.length) * 100;
      document.getElementById('prog').style.width = pct + '%';
      
      var totalSec = (song.n.length * (60000 / (song.bpm*2))) / 1000;
      var curSec = (idx * (60000 / (song.bpm*2))) / 1000;
      
      document.getElementById('t-tot').textContent = fmtTime(totalSec);
      document.getElementById('t-cur').textContent = fmtTime(curSec);
      
      var btn = document.getElementById('play');
      if(playing) {
          btn.innerHTML = '⏸';
          btn.className = 'btn btn-play playing';
          document.getElementById('cover').className = 'cover pulsing';
      } else {
          btn.innerHTML = '▶';
          btn.className = 'btn btn-play';
          document.getElementById('cover').className = 'cover';
      }
    }

    function step() {
      if(!playing) return;
      var song = playlist[cur];
      if(idx >= song.n.length) {
         nextSong();
         return;
      }
      playNote(song.n[idx]);
      idx++;
      updateUI();
      timer = setTimeout(step, 60000 / (song.bpm * 2));
    }

    function nextSong() {
        cur = (cur + 1) % playlist.length;
        idx = 0;
        updateUI();
        if(playing) { clearTimeout(timer); step(); }
    }
    
    function prevSong() {
        cur = (cur - 1 + playlist.length) % playlist.length;
        idx = 0;
        updateUI();
        if(playing) { clearTimeout(timer); step(); }
    }

    document.getElementById('play').onclick = function() {
        if(AC && AC.state === 'suspended') AC.resume();
        playing = !playing;
        if(playing) {
            if(idx >= playlist[cur].n.length) idx = 0;
            step();
        } else {
            clearTimeout(timer);
        }
        updateUI();
    };
    
    document.getElementById('next').onclick = nextSong;
    document.getElementById('prev').onclick = prevSong;

    // init
    updateUI();
  </script>
</body>`

    await sendHtml(conn, m.chat, html, m,
        "🎵 REPRODUCTOR RETRO · IKAIBOT-MD By Liu",
        "Mini-app de música electrónica procedural. ¡Presiona Play!"
    )
}
handler.help = ['spotify', 'reproductor']
handler.tags = ['herramientas']
handler.command = /^(spotify|reproductor|music)$/i
handler.group = true

export default handler
