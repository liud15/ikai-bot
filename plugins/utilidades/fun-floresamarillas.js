// ═══════════════════════════════════════════════════════════════
// 🌻 FLORES AMARILLAS — HTML interactivo para septiembre
//
//  Inspirado en DaniCodex/flores-amarillas-tres
//  Usa FOAHtmlPrimitiveDemoDONOTUSE para renderizar HTML
//  nativo dentro de WhatsApp (mismo método que rt21).
//
//  Comandos: .flores  .floresamarillas
// ═══════════════════════════════════════════════════════════════

import { proto } from '../../lib/simple.js'

const _B    = await import('baileys')
const _Bail = _B.default ? { ..._B, ..._B.default } : { ..._B }

// ── Verificación V4.7-beta4 ──
const VERIFICATION_SIG_V47 = Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LVZlcmlmaWNhdGlvblNpZ25hdHVyZS5NZXRhZGF0YYWpmg==", 'base64')
const VERIFICATION_CERTS_V47 = [
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGFN/pR5ai/7cEmAXF6S6ox8yj1uUNuxOimHQmwNiYpx5ddvf6uSpbCef5v3UrroH/H+4Erynk0ZHB6mEdWa3jqnWYGxvwPRv62CX+7ONv6PvhZ7/M597sY8c+myldk4kytqR0PcZUBBz0DwxiEjKHK4C6NaHTiA4VsgiA8QtkCZiTF12HE+jIP1arA7aeCZRkqC7Sj6f2WLdtlklL+wqVcGQuLTzlyWCwWWkMFEGe8ctP5yJyK7zTQwHeVLoH3gLy/J50Z7nbImSOkRUGAXlRhGH191+zJkHixqbU68hnOKPleS+kqDqr1Qe2OTSjSTZF08ryjW4paxMYj7n2YcpcFbE4VOuneOqXsqpY7uLe+uuKRhQy2EEUQbmq3DABvoprkQE1xvpdoblx/xJB/33KGG6MxWzW4jWVFXp6mSy/QMVvhePzeISaoy0aj17TVvWhmKlcuIYveWqoIrqkRu0RwPEb0DS+rjgdviBOJDnD/17kz+ZTk14wnu6W1PcEeR/7uZ2DJhQpfeMnhmlSSrLHUbtQB8/3L/TY5HosLV9gRDdKG6PQYrvJ74cScJkqbdkjQIvu8ZZj8x0SPzZa/gXFQwcKJ8w7cHwQmyoo8pbgo0DkyDWOYFi6JZEEy0BM8pemfkScyGN/SDTVbFXx7H0yxb7KkwsZ9U68m7FLgBjFgngfcJwd2PxW66bu2/ZLi3fGKeCNqLkf/RlSKAyZjpMSFqM5YGB1M7qIg0kV0oWaC0OfRQ4MUnGJaIU3iR7CsHFxguPOSZ0rb3RV2X2aLqReBtdVaTUZsSnfTUrnPtohdlJLMnwPFS0kXRi1VFAhB8IZxcYdI7", 'base64'),
    Buffer.from("TklYRUwuTWVzc2FnZUJ1aWxkZXJWNC43LWJldGE0LUNlcnRpZmljYXRlQ2hhaW4uTWV0YWRhdGGmbxUUtHjf2ZtTYDKVhgvZDASidlcno8lmrWCAGd9s72cPkdwfUN6ngvQ0n4stAaSSw9/H0d12w3b3dioqmYYVB9fxtwOSWQ3I0HEwXc0nsmpo4jALXq0/XM/YqxdbSiQNd1XqVJ2X9RwUwCycLkKlWRx5O9QDYvtYqloDB1cRqWqbHTnhPH6hX01ix41BZ9f1hFdgQHTHfn6T+uJA7+SvjAFs2DqdgDzirCVil+X3x9/PJlfpWTPTywqDH6JRRtwdITuVXj7Iz1dcMe5jogkGsNqKKSk5eRObZpBFS3zCKlsM23Tf1mRpQMt5oeKL4UXYUfcEU5c0eYuBovsNWfyFx0RDobVvFDub36NsNArHyaMQo99sSU/GhXLKHjnVtFSr8GmNMPGt3ZOz6nK4EOH8BzqJ4v4muJtx3AZKqkZFmXUgxu7CUQiJPGHh813b65yWsfWvImUSpNbnk1xAaGvv7GmroEIQmyAfBN2qBHavpytJXECuQ/huSBgzV01CVABBrbHD8aLzmvXEPF5LDgs9TAuRDy+CfPxhBX44H2Fi1rzRIcREtxZHMC2tzYt9WV5og9S6MfIE1iWt3uYtsJbsJJFtf1cX49fyDYhMWv2yPrLLWD9bLxO4Rdcj0wZfbNr4tpzQvrjVk5db1oi5mdw1iLFvRCJhNNA9657DiQi7HJzWFnvPkiQFdoFDzrOHu1+PF6BCY+ea5k2jRnzUvV2ZpQ44PIILAAYdLo4u6VKdh/9alQtbcal6lGW+eLvD5Z1nEaF7f0NtbT+ULIXBb7aoXiCGDgKorPsJRE+LeaBJ//UnV0TXADOaxeEcMndZF0GjfkzZsXXgHNXXetGsUwVteBljCsum0SMZZdhTm0xj9SbK2uxOB93AmZMLY9N3bs8Q2istedqinvEqgLYAztaQslMKVuNKC62PKtwL4sAOg/+gJaVPytuCMqSwJ0psCbgxuoYZ9IZIU3efjXTINNcP+2ZMkBBxLRsMX9bZP0BBhUrvQS7EvoM20l5PPsGTfm4shkVGYU+IWIAOwKW0T/eFW8ePeUvZdNorQCwcQbvJLT0hrQEIBferxe1hL9fnlA7M4tA+V0X1imkFhhCOvkkhbCiDDA==", 'base64')
]

function makeUUID() {
    return [8,4,4,4,12].map(n =>
        Array.from({ length: n }, () => Math.floor(Math.random() * 16).toString(16)).join('')
    ).join('-')
}

function buildHtmlUnifiedData(htmlPayload, footerText) {
    const sections = [
        {
            view_model: {
                __typename: "GenAISingleLayoutViewModel",
                primitive: {
                    __typename: "FOAHtmlPrimitiveDemoDONOTUSE",
                    trusted_sources: [],
                    payload: htmlPayload
                }
            }
        }
    ]
    if (footerText) {
        sections.push({
            view_model: {
                primitive: {
                    text: footerText,
                    __typename: "GenAIMetadataTextPrimitive"
                },
                __typename: "GenAISingleLayoutViewModel"
            }
        })
    }
    const obj = { response_id: makeUUID(), sections }
    return Buffer.from(JSON.stringify(obj))
}

async function sendRichHtml(conn, jid, htmlPayload, m, disclaimer, footerText) {
    const unifiedBuf = buildHtmlUnifiedData(htmlPayload, footerText)

    const innerMessage = proto.Message.fromObject({
        richResponseMessage: {
            messageType: 1,
            unifiedResponse: { data: unifiedBuf },
            contextInfo: {
                stanzaId: m.key?.id || '',
                participant: m.key?.participant || m.key?.remoteJid || '',
                quotedMessage: m.message || {},
                forwardingScore: 1,
                isForwarded: true,
                forwardedAiBotMessageInfo: { botJid: "867051314767696@bot" },
                forwardOrigin: 4,
                quotedType: 0
            }
        }
    })

    const fullMessage = proto.Message.fromObject({
        messageContextInfo: {
            deviceListMetadata: {},
            deviceListMetadataVersion: 2,
            botMetadata: {
                messageDisclaimerText: disclaimer,
                botResponseId: makeUUID(),
                verificationMetadata: {
                    proofs: [{
                        version: 1,
                        useCase: 1,
                        signature: VERIFICATION_SIG_V47,
                        certificateChain: VERIFICATION_CERTS_V47
                    }]
                }
            }
        },
        botForwardedMessage: {
            message: innerMessage,
            contextInfo: {
                participant: m.key?.participant || m.key?.remoteJid || '',
                stanzaId: m.key?.id || '',
                quotedMessage: m.message || {}
            }
        }
    })

    await conn.relayMessage(jid, fullMessage, { additionalNodes: [] })
}

// ═══════════════════════════════════════════════════════════════
// 🌻 HTML — Diseño compacto tipo tarjeta para FOAHtml de WA
// ═══════════════════════════════════════════════════════════════

const FLORES_HTML = `<style>
*{margin:0;padding:0;box-sizing:border-box}
body{background:#000;overflow:hidden;width:100%;height:100vh;font-family:'Segoe UI',sans-serif}

/* ── FONDO ESTRELLADO ── */
.bg{position:fixed;inset:0;z-index:0;background:radial-gradient(ellipse at 50% 100%,#0a1628 0%,#000 70%)}

/* ── CONTENEDOR PRINCIPAL ── */
.wrap{position:relative;z-index:2;display:flex;flex-direction:column;align-items:center;width:100%;height:100vh;padding:16px 12px 8px}

/* ── TITULO ── */
.head{text-align:center;margin-bottom:8px;animation:fadeUp 2s ease forwards;opacity:0}
.head h1{font-size:20px;color:#ffd700;text-shadow:0 0 15px rgba(255,215,0,0.6),0 0 30px rgba(255,215,0,0.3);letter-spacing:2px;margin-bottom:4px}
.head .sub{font-size:12px;color:#ffffffaa;letter-spacing:1px}

/* ── ESCENA DE FLORES ── */
.scene{position:relative;width:100%;flex:1;min-height:200px;display:flex;align-items:flex-end;justify-content:center;overflow:hidden}

/* ── PASTO ── */
.grass{position:absolute;bottom:0;width:120%;height:30px;background:linear-gradient(to top,#1a5c28,#2d8f45 60%,transparent);border-radius:50% 50% 0 0;z-index:3}

/* ── FLOR ── */
.fl{position:absolute;bottom:25px;transform-origin:bottom center;z-index:4}
.fl-1{left:50%;margin-left:-10px;animation:sway1 3.5s ease-in-out infinite}
.fl-2{left:50%;margin-left:45px;transform:scale(0.8);animation:sway2 4s ease-in-out infinite 0.5s}
.fl-3{left:50%;margin-left:-65px;transform:scale(0.75);animation:sway3 3.8s ease-in-out infinite 0.3s}

/* Tallo */
.stem{width:4px;margin:0 auto;border-radius:2px;background:linear-gradient(to top,#2d7a3a,#5cb85c);animation:growStem 1.5s ease forwards;transform-origin:bottom}
.fl-1 .stem{height:120px;animation-delay:0.2s}
.fl-2 .stem{height:95px;animation-delay:0.5s}
.fl-3 .stem{height:85px;animation-delay:0.4s}

/* Hojas del tallo */
.sleaf{position:absolute;width:18px;height:9px;background:#4caf50;border-radius:50%;z-index:1}
.sleaf-r{right:-14px;transform:rotate(-25deg);border-radius:0 80% 0 80%}
.sleaf-l{left:-14px;transform:rotate(25deg);border-radius:80% 0 80% 0}
.sleaf-1{top:35%;animation:leafPop 0.6s 1.8s backwards}
.sleaf-2{top:55%;animation:leafPop 0.6s 1.5s backwards}
.sleaf-3{top:75%;animation:leafPop 0.6s 1.2s backwards}

/* Cabeza de la flor */
.head-f{position:relative;width:60px;height:60px;margin:0 auto -5px;animation:bloomHead 1s 1.5s backwards}
.fl-2 .head-f,.fl-3 .head-f{width:48px;height:48px}

/* Pétalos */
.p{position:absolute;width:22px;height:32px;background:linear-gradient(135deg,#ffe066,#ffcc02);border-radius:50% 50% 50% 50%/60% 60% 40% 40%;left:50%;top:50%;margin-left:-11px;margin-top:-28px;transform-origin:50% 100%;box-shadow:inset 0 -5px 8px rgba(200,150,0,0.3),0 0 8px rgba(255,200,0,0.15);animation:petalOpen 0.8s backwards}
.p:nth-child(1){transform:rotate(0deg);animation-delay:1.6s}
.p:nth-child(2){transform:rotate(45deg);animation-delay:1.7s}
.p:nth-child(3){transform:rotate(90deg);animation-delay:1.8s}
.p:nth-child(4){transform:rotate(135deg);animation-delay:1.9s}
.p:nth-child(5){transform:rotate(180deg);animation-delay:2.0s}
.p:nth-child(6){transform:rotate(225deg);animation-delay:2.1s}
.p:nth-child(7){transform:rotate(270deg);animation-delay:2.2s}
.p:nth-child(8){transform:rotate(315deg);animation-delay:2.3s}

/* Centro */
.center{position:absolute;width:20px;height:20px;background:radial-gradient(circle,#8d6e33,#5d4037);border-radius:50%;left:50%;top:50%;transform:translate(-50%,-50%);z-index:2;box-shadow:inset 0 2px 4px rgba(0,0,0,0.4);animation:bloomHead 0.6s 2.4s backwards}
.fl-2 .center,.fl-3 .center{width:16px;height:16px}
.fl-2 .p,.fl-3 .p{width:18px;height:26px;margin-left:-9px;margin-top:-22px}

/* ── MENSAJE ── */
.msg{text-align:center;padding:12px 8px 6px;z-index:5;animation:fadeUp 2s 2.5s both}
.msg .txt{font-size:14px;color:#ffd700;line-height:1.5;text-shadow:0 0 10px rgba(255,215,0,0.4);font-weight:600;letter-spacing:0.5px}
.msg .emoji{font-size:28px;margin-top:4px;animation:pulse 2s ease-in-out infinite}

/* ── PARTICULAS ── */
.part{position:fixed;z-index:1;pointer-events:none}
.star{width:2px;height:2px;background:#fff;border-radius:50%;animation:twinkle 2s ease-in-out infinite alternate}
.fall{font-size:14px;animation:falling linear forwards;opacity:0.8}

/* ── ANIMACIONES ── */
@keyframes fadeUp{from{opacity:0;transform:translateY(10px)}to{opacity:1;transform:translateY(0)}}
@keyframes growStem{from{height:0}to{}}
@keyframes bloomHead{from{transform:scale(0)}to{transform:scale(1)}}
@keyframes petalOpen{from{transform:rotate(var(--r,0deg)) scale(0);opacity:0}to{opacity:1}}
@keyframes leafPop{from{transform:scale(0)}to{}}
@keyframes sway1{0%,100%{transform:rotate(1deg)}50%{transform:rotate(-1deg)}}
@keyframes sway2{0%,100%{transform:scale(0.8) rotate(2deg)}50%{transform:scale(0.8) rotate(-1deg)}}
@keyframes sway3{0%,100%{transform:scale(0.75) rotate(-1deg)}50%{transform:scale(0.75) rotate(2deg)}}
@keyframes twinkle{0%{opacity:0.15}100%{opacity:0.9;transform:scale(1.3)}}
@keyframes falling{0%{transform:translateY(0) rotate(0);opacity:0.9}100%{transform:translateY(100vh) rotate(360deg);opacity:0}}
@keyframes pulse{0%,100%{transform:scale(1)}50%{transform:scale(1.15)}}
@keyframes glow{0%,100%{text-shadow:0 0 10px rgba(255,215,0,0.4)}50%{text-shadow:0 0 25px rgba(255,215,0,0.8),0 0 40px rgba(255,200,0,0.3)}}
.head h1{animation:fadeUp 2s ease forwards,glow 3s ease-in-out infinite 2s}
</style>

<div class="bg"></div>

<div class="wrap">
  <div class="head">
    <h1>🌻 Flores Amarillas 🌻</h1>
    <div class="sub">S E P T I E M B R E</div>
  </div>

  <div class="scene">
    <!-- Flor 1 (centro, grande) -->
    <div class="fl fl-1">
      <div class="head-f">
        <div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div>
        <div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div>
        <div class="center"></div>
      </div>
      <div class="stem" style="position:relative">
        <div class="sleaf sleaf-r sleaf-1"></div>
        <div class="sleaf sleaf-l sleaf-2"></div>
        <div class="sleaf sleaf-r sleaf-3"></div>
      </div>
    </div>

    <!-- Flor 2 (derecha, mediana) -->
    <div class="fl fl-2">
      <div class="head-f">
        <div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div>
        <div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div>
        <div class="center"></div>
      </div>
      <div class="stem" style="position:relative">
        <div class="sleaf sleaf-l sleaf-1"></div>
        <div class="sleaf sleaf-r sleaf-2"></div>
      </div>
    </div>

    <!-- Flor 3 (izquierda, chica) -->
    <div class="fl fl-3">
      <div class="head-f">
        <div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div>
        <div class="p"></div><div class="p"></div><div class="p"></div><div class="p"></div>
        <div class="center"></div>
      </div>
      <div class="stem" style="position:relative">
        <div class="sleaf sleaf-r sleaf-1"></div>
        <div class="sleaf sleaf-l sleaf-2"></div>
      </div>
    </div>

    <div class="grass"></div>
  </div>

  <div class="msg">
    <div class="txt">Estas flores amarillas son<br>un reflejo de la alegria<br>que traes a mi vida 💛</div>
    <div class="emoji">🌻</div>
  </div>
</div>

<script>
(function(){
  var B=document.body;
  // Estrellas
  for(var i=0;i<50;i++){
    var s=document.createElement('div');
    s.className='part star';
    s.style.cssText='left:'+Math.random()*100+'%;top:'+Math.random()*60+'%;animation-delay:'+Math.random()*3+'s;width:'+(Math.random()*2+1)+'px;height:'+(Math.random()*2+1)+'px';
    B.appendChild(s);
  }
  // Lluvia de emojis
  var E=['🌻','🌼','💛','✨','🌸','💫'];
  setInterval(function(){
    var f=document.createElement('div');
    f.className='part fall';
    f.textContent=E[Math.floor(Math.random()*E.length)];
    f.style.cssText='left:'+Math.random()*100+'%;top:-20px;animation-duration:'+(Math.random()*3+4)+'s;font-size:'+(Math.random()*8+12)+'px';
    B.appendChild(f);
    setTimeout(function(){f.remove()},7000);
  },600);
})();
</script>`;

// ═══════════════════════════════════════════════════════════════
// 🎮 HANDLER
// ═══════════════════════════════════════════════════════════════

let handler = async (m, { conn }) => {
    const jid = m.chat

    await sendRichHtml(
        conn, jid, FLORES_HTML, m,
        "🌻 FLORES AMARILLAS",
        "Feliz septiembre 💛 · Con amor, de parte de IKAIBOT By Liu 🌻"
    )

    return console.log('[flores] ✅ Flores Amarillas HTML interactivo enviado (FOAHtmlPrimitive)')
}

handler.help = ['flores', 'floresamarillas']
handler.tags = ['fun']
handler.command = /^(flores|floresamarillas)$/i

handler.group = true

export default handler
