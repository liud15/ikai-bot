import fetch from 'node-fetch';

export async function tiktokDl(url) {
    const apis = [
        async () => {
            const evoKey = (global.evogbKey || process.env.EVOGB_KEY || '').trim();
            if (!evoKey) throw new Error('EVOGB key no configurada');
            const res = await fetch(`https://api.evogb.org/dl/tiktok?url=${url}&key=${evoKey}`);
            const json = await res.json();
            if (!json.status || !json.data) throw new Error('EVOGB vacio');
            
            const isImage = json.data.type === 'image' || Array.isArray(json.data.dl);
            if (isImage) {
                return {
                    type: 'image',
                    title: json.data.title || 'TikTok',
                    images: Array.isArray(json.data.dl) ? json.data.dl : [],
                    audioUrl: json.data.audio
                };
            } else {
                return {
                    type: 'video',
                    title: json.data.title || 'TikTok',
                    videoUrl: json.data.video || json.data.play,
                    audioUrl: json.data.audio
                };
            }
        },
        async () => {
            const res = await fetch(`https://www.tikwm.com/api/?url=${url}&hd=1`);
            const json = await res.json();
            if (!json.data) throw new Error('TikWM vacio');
            
            if (json.data.images && json.data.images.length > 0) {
                return {
                    type: 'image',
                    title: json.data.title || 'TikTok',
                    images: json.data.images,
                    audioUrl: json.data.music
                };
            } else {
                return {
                    type: 'video',
                    title: json.data.title || 'TikTok',
                    videoUrl: json.data.hdplay || json.data.play,
                    audioUrl: json.data.music
                };
            }
        },
        async () => {
            const res = await fetch(`https://aemt.me/download/tiktok?url=${url}`);
            const json = await res.json();
            if (!json.status || !json.result) throw new Error('AEMT vacio');
            
            if (json.result.images && json.result.images.length > 0) {
                return {
                    type: 'image',
                    title: json.result.title || 'TikTok',
                    images: json.result.images,
                    audioUrl: json.result.audio
                };
            } else {
                return {
                    type: 'video',
                    title: json.result.title || 'TikTok',
                    videoUrl: json.result.no_watermark,
                    audioUrl: json.result.audio
                };
            }
        },
        async () => {
            const dvyerKey = (global.dvyerKey || process.env.DVYER_API_KEY || '').trim();
            if (!dvyerKey) throw new Error('DVYER API key no configurada');
            const res = await fetch(`https://dv-yer-api.online/tiktok/dl?url=${url}&apikey=${dvyerKey}`);
            const json = await res.json();
            if (!json.status || !json.data) throw new Error('DVYER vacio');
            return {
                type: 'video',
                title: json.data.title || 'TikTok',
                videoUrl: json.data.play,
                audioUrl: json.data.audio
            };
        }
    ];

    let lastError = null;
    for (const api of apis) {
        try {
            const result = await api();
            if (result && (result.videoUrl || (result.images && result.images.length > 0))) {
                return result;
            }
        } catch (e) {
            lastError = e;
        }
    }

    throw new Error(lastError ? lastError.message : 'Todas las APIs fallaron.');
}
