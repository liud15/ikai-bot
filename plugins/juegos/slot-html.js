import fs from 'fs';
import path from 'path';
import os from 'os';
import crypto from 'crypto';
import puppeteer from 'puppeteer';

const REELS = ['🍒', '🍋', '🍇', '7️⃣', '⭐', '🔔', '💎', '🍀'];

function randomReel() {
    return REELS[Math.floor(Math.random() * REELS.length)];
}

const htmlTemplate = (r1, r2, r3, amount, profit, resultMsg) => `
<!DOCTYPE html>
<html>
<head>
    <meta charset="utf-8">
    <style>
        body { 
            background: radial-gradient(at 50% 8%, #1d6a50, #0f4f38 48%, #07291f); 
            padding: 20px; 
            color: #fff; 
            text-align: center; 
            font-family: 'Segoe UI', Tahoma, Geneva, Verdana, sans-serif; 
            margin: 0; 
            width: 400px; 
            height: 350px; 
            box-sizing: border-box;
            border-radius: 20px;
            border: 4px solid #f1c40f;
        }
        h1 { 
            margin-top: 0; 
            font-size: 28px;
            color: #f1c40f;
            text-shadow: 2px 2px 4px rgba(0,0,0,0.5);
            text-transform: uppercase;
        }
        .reels-container {
            background: #000;
            padding: 20px;
            border-radius: 15px;
            margin: 20px 0;
            border: 3px solid #8e44ad;
            box-shadow: inset 0 0 20px rgba(255,255,255,0.2);
        }
        .reels { 
            font-size: 60px; 
            letter-spacing: 15px; 
        }
        .info {
            background: rgba(0, 0, 0, 0.4);
            padding: 10px;
            border-radius: 10px;
            font-size: 18px;
        }
        .result {
            color: ${profit > 0 ? '#2ecc71' : '#e74c3c'};
            font-weight: bold;
            font-size: 22px;
            margin-top: 5px;
        }
    </style>
</head>
<body>
    <h1>🎰 Fruit Bonanza 🎰</h1>
    <div class="reels-container">
        <div class="reels">${r1} ${r2} ${r3}</div>
    </div>
    <div class="info">
        Apuesta: <strong>${amount}</strong> coins
        <div class="result">${resultMsg}</div>
    </div>
</body>
</html>
`;

let handler = async (m, { conn, text, usedPrefix }) => {
    let amount = parseInt(text) || 10;
    
    // Calculate result
    const r1 = randomReel(), r2 = randomReel(), r3 = randomReel();
    let multiplier = 0;
    let resultMsg = '';

    if (r1 === r2 && r2 === r3) {
        multiplier = (r1 === '7️⃣') ? 7 : (r1 === '💎') ? 5 : 3;
        resultMsg = '🔥 ¡JACKPOT! 🔥';
    } else if (r1 === r2 || r2 === r3 || r1 === r3) {
        multiplier = 0.5;
        resultMsg = '🔸 Par - Premio menor';
    } else {
        multiplier = 0;
        resultMsg = '❌ Sin suerte';
    }

    let profit = Math.floor(amount * multiplier) - (multiplier > 0 ? 0 : amount);
    if (profit > 0) resultMsg += ` (+${profit} coins)`;
    else resultMsg += ` (-${amount} coins)`;

    // Render image via Puppeteer
    let loadingMsg = await conn.sendMessage(m.chat, { text: '⚙️ Renderizando slot (HTML -> Imagen)...' }, { quoted: m });
    
    const userDataDir = path.join(os.tmpdir(), `ikai-puppeteer-slot-${crypto.randomUUID()}`);
    let browser;
    let page;
    try {
        browser = await puppeteer.launch({
            headless: "new",
            userDataDir,
            args: [
                '--no-sandbox',
                '--disable-setuid-sandbox',
                '--disable-dev-shm-usage',
                '--disable-gpu',
                '--no-zygote'
            ]
        });
        page = await browser.newPage();
        page.setDefaultTimeout(20_000);
        await page.setViewport({ width: 400, height: 350 });
        
        await page.setContent(htmlTemplate(r1, r2, r3, amount, profit, resultMsg));
        const imageBuffer = await page.screenshot({ type: 'png' });
        
        // Cargar baileys para preparar el mensaje interactivo
        const _B = await import('baileys');
        const _Bail = { ..._B, ...(typeof _B.default === 'object' && _B.default ? _B.default : {}) };
        const { generateWAMessageFromContent, prepareWAMessageMedia, proto } = _Bail;

        const media = await prepareWAMessageMedia({ image: imageBuffer }, { upload: conn.waUploadToServer });

        const interactiveMessage = {
            viewOnceMessage: {
                message: {
                    messageContextInfo: {
                        deviceListMetadata: {},
                        deviceListMetadataVersion: 2
                    },
                    interactiveMessage: proto.Message.InteractiveMessage.create({
                        body: proto.Message.InteractiveMessage.Body.create({
                            text: `🎰 *Resultados del Slot*\n\n${resultMsg}\n\n> ✨ _Generado con Puppeteer renderizando HTML/CSS real_`
                        }),
                        footer: proto.Message.InteractiveMessage.Footer.create({
                            text: "Powered by IKAI BOT By Liu & Baileys"
                        }),
                        header: proto.Message.InteractiveMessage.Header.create({
                            title: "Fruit Bonanza",
                            hasMediaAttachment: true,
                            imageMessage: media.imageMessage
                        }),
                        nativeFlowMessage: proto.Message.InteractiveMessage.NativeFlowMessage.create({
                            buttons: [
                                {
                                    name: "quick_reply",
                                    buttonParamsJson: JSON.stringify({
                                        display_text: `🎰 GIRAR DE NUEVO (${amount})`,
                                        id: `.slots-html ${amount}`
                                    })
                                }
                            ]
                        })
                    })
                }
            }
        };

        const msg = generateWAMessageFromContent(m.chat, interactiveMessage, { quoted: m });
        await conn.relayMessage(msg.key.remoteJid, msg.message, { messageId: msg.key.id });

    } catch (e) {
        console.error(e);
        m.reply('Error al renderizar HTML con Puppeteer: ' + e.message);
    } finally {
        if (page) {
            try { await page.close(); } catch {}
        }
        if (browser) {
            try {
                await Promise.race([
                    browser.close(),
                    new Promise((resolve) => setTimeout(resolve, 4000)),
                ]);
            } catch {}
            try {
                const proc = browser.process?.();
                if (proc && !proc.killed) proc.kill('SIGKILL');
            } catch {}
        }
        await fs.promises.rm(userDataDir, { recursive: true, force: true }).catch(() => {});
    }
}

handler.help = ['slots-html']
handler.tags = ['juegos']
handler.command = ['slots-html']

handler.group = true

export default handler
