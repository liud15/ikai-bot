// 🌐 HERRAMIENTA HTML INTERACTIVO — Renderizador directo en WhatsApp WebView
// Permite renderizar y probar código HTML, CSS y JavaScript ejecutable dentro de WhatsApp
// By IKAIBOT-MD

import { sendMetaAiHtml } from '../../lib/meta-ai-html.js';

let handler = async (m, { conn, text, usedPrefix, command }) => {
    let htmlCode = text ? text.trim() : '';

    if (!htmlCode) {
        // Ejemplo por defecto interactivo si no se provee código
        htmlCode = `<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <style>
        * { margin:0; padding:0; box-sizing:border-box; user-select:none; }
        body {
            background: linear-gradient(135deg, #1e1e2f 0%, #111119 100%);
            color: #fff;
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif;
            min-height: 100vh;
            display: flex;
            flex-direction: column;
            align-items: center;
            justify-content: center;
            padding: 20px;
            text-align: center;
        }
        .card {
            background: rgba(255, 255, 255, 0.05);
            backdrop-filter: blur(10px);
            border: 1px solid rgba(255, 255, 255, 0.1);
            border-radius: 20px;
            padding: 30px;
            width: 100%;
            max-width: 360px;
            box-shadow: 0 10px 30px rgba(0,0,0,0.5);
        }
        h1 {
            font-size: 24px;
            color: #00ff88;
            margin-bottom: 10px;
            text-shadow: 0 0 10px rgba(0,255,136,0.3);
        }
        p {
            font-size: 14px;
            color: #aaa;
            margin-bottom: 25px;
        }
        .counter {
            font-size: 54px;
            font-weight: bold;
            color: #fff;
            margin-bottom: 20px;
            font-variant-numeric: tabular-nums;
        }
        .btn-group {
            display: flex;
            gap: 12px;
            justify-content: center;
        }
        button {
            background: #00ff88;
            color: #000;
            border: none;
            padding: 12px 24px;
            border-radius: 12px;
            font-size: 16px;
            font-weight: bold;
            cursor: pointer;
            transition: transform 0.1s, background 0.2s;
        }
        button:active {
            transform: scale(0.95);
        }
        .btn-reset {
            background: rgba(255,255,255,0.1);
            color: #fff;
        }
        .badge {
            margin-top: 20px;
            font-size: 11px;
            color: #666;
            letter-spacing: 1px;
            text-transform: uppercase;
        }
    </style>
</head>
<body>
    <div class="card">
        <h1>✨ HTML Interactivo</h1>
        <p>Ejecutado nativamente en el WebView de WhatsApp sin descargar archivos.</p>
        <div class="counter" id="num">0</div>
        <div class="btn-group">
            <button onclick="sumar()">+1 Click</button>
            <button class="btn-reset" onclick="reset()">Reset</button>
        </div>
        <div class="badge">IKAI BOT MD · Meta AI Engine</div>
    </div>
    <script>
        let count = 0;
        function sumar() {
            count++;
            document.getElementById('num').innerText = count;
        }
        function reset() {
            count = 0;
            document.getElementById('num').innerText = count;
        }
    </script>
</body>
</html>`;
    }

    try {
        await m.react('🌐');
    } catch {}

    try {
        await sendMetaAiHtml(conn, m.chat, {
            id: `html-${Date.now()}`,
            title: 'Renderizador HTML WhatsApp',
            subtitle: '🌐 Vista Web Interactiva ⚡',
            buttonText: 'VER VISTA INTERACTIVA',
            tabHeader: '🌐 Vista HTML Interactiva',
            htmlPayload: htmlCode,
            sourceTitle: 'IKAI BOT HTML Engine'
        });
    } catch (err) {
        console.error('[HTML RUNNER ERROR]:', err);
        m.reply(`❌ Error al enviar HTML interactivo:\n${err.message}`);
    }
};

handler.help = ['html <código>'];
handler.tags = ['herramientas'];
handler.command = /^(html|renderhtml|webhtml)$/i;

handler.group = true

export default handler;
