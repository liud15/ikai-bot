/**
 * buscador-yts.js — Buscador de YouTube con interfaz HTML interactiva estilo YouTube
 * Comandos: ytbuscar, ytsearch, yts, search
 *
 * Usa searchYoutubeList (scrapers propios en lib/yt-engine.js) y renderiza
 * los 6 mejores resultados con su miniatura embebida y botones de copia en WebView
 * mediante richResponseMessage con tarjeta previa de video YouTube.
 */

import { generateWAMessageFromContent } from 'baileys'
import { proto } from '../../lib/simple.js'
import { searchYoutubeList, formatViews } from '../../lib/yt-engine.js'
import { patchBaileysForBotMetadata, buildUnifiedPayload } from '../../lib/meta-ai-html.js'
import {
  BOT_JID,
  VERIFICATION_SIG_V47,
  VERIFICATION_CERTS_V47,
  makeUUID,
} from '../../lib/vansnowi-features.js'

const RESULT_LIMIT = 6
const DEFAULT_BOT_FBID = '867051314767696'
const DEFAULT_BLOKS_VER =
  'b2283ed77b26a6c0456f43d90a7d192ee508374aa31695e4774216ea5bb0700a85f4b064167acdc3275b48d195da42ba2f458fd15fc8445e69c2a874c2834406'

const YT_LOGO_SVG = `<svg xmlns="http://www.w3.org/2000/svg" width="768" height="768" viewBox="0 0 256 256">
  <rect width="256" height="256" fill="#1c232b"/>
  <g transform="translate(28, 28) scale(8.333333)">
    <path fill="#FF0000" d="M23.498 6.186a3.016 3.016 0 0 0-2.122-2.136C19.505 3.545 12 3.545 12 3.545s-7.505 0-9.377.505A3.017 3.017 0 0 0 .502 6.186C0 8.07 0 12 0 12s0 3.93.502 5.814a3.016 3.016 0 0 0 2.122 2.136c1.871.505 9.376.505 9.376.505s7.505 0 9.377-.505a3.015 3.015 0 0 0 2.122-2.136C24 15.93 24 12 24 12s0-3.93-.502-5.814z"/>
    <path fill="#FFFFFF" d="M9.545 15.568V8.432L15.818 12l-6.273 3.568z"/>
  </g>
</svg>`

let cachedYtLogoBuf = null

const THUMB_HEADERS = {
  'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36',
}

const AVATAR_GRADIENTS = [
  'linear-gradient(135deg,#ff0033,#cc0000)',
  'linear-gradient(135deg,#3ea6ff,#0b57d0)',
  'linear-gradient(135deg,#ff6d00,#e65100)',
  'linear-gradient(135deg,#9c27b0,#5e35b1)',
  'linear-gradient(135deg,#00bfa5,#00796b)',
  'linear-gradient(135deg,#e91e63,#ad1457)',
]

function escapeHtml(str = '') {
  return String(str).replace(/[&<>"']/g, (ch) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  }[ch]))
}

function parseDurationToSeconds(durationStr = '') {
  const parts = String(durationStr || '').trim().split(':').map((n) => Number(n))
  if (!parts.length || parts.some((n) => !Number.isFinite(n))) return Number.MAX_SAFE_INTEGER
  return parts.reduce((acc, n) => acc * 60 + n, 0)
}

function pickAvatarGradient(channel = '') {
  let sum = 0
  for (let i = 0; i < channel.length; i++) sum += channel.charCodeAt(i)
  return AVATAR_GRADIENTS[sum % AVATAR_GRADIENTS.length]
}

function getChannelInitials(channel = '') {
  const clean = String(channel || 'YT').trim()
  const words = clean.split(/\s+/).filter(Boolean)
  if (words.length >= 2) return (words[0][0] + words[1][0]).toUpperCase()
  return clean.slice(0, 2).toUpperCase() || 'YT'
}

/**
 * Descarga y optimiza una miniatura 16:9 a JPEG Data URI ligero (~7-12 KB) para WebView offline/sandbox.
 */
async function fetchThumbnailDataUri(video) {
  const id = String(video?.id || '').trim()
  const candidates = [
    id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : null,
    video?.thumbnail || null,
    id ? `https://i.ytimg.com/vi/${id}/hqdefault.jpg` : null,
  ].filter(Boolean)

  let fetchFn = globalThis.fetch
  if (!fetchFn) {
    try { fetchFn = (await import('node-fetch')).default } catch {}
  }

  let sharpMod = null
  try { sharpMod = (await import('sharp')).default } catch {}

  for (const url of candidates) {
    try {
      const res = await fetchFn(url, {
        headers: THUMB_HEADERS,
        signal: AbortSignal.timeout(5000),
      })
      if (!res.ok) continue
      const rawBuf = Buffer.from(await res.arrayBuffer())
      if (rawBuf.length < 400) continue

      if (sharpMod) {
        const optimized = await sharpMod(rawBuf)
          .resize(320, 180, { fit: 'cover', position: 'center' })
          .jpeg({ quality: 72 })
          .toBuffer()
        return `data:image/jpeg;base64,${optimized.toString('base64')}`
      }

      const mime = String(res.headers.get('content-type') || 'image/jpeg').split(';')[0]
      if (rawBuf.length <= 65_000) {
        return `data:${mime};base64,${rawBuf.toString('base64')}`
      }
    } catch {}
  }

  return id ? `https://i.ytimg.com/vi/${id}/mqdefault.jpg` : ''
}

function buildYoutubeSearchHtml({ query, prefix, videos }) {
  const escapedQuery = escapeHtml(query)
  const escapedPrefix = escapeHtml(prefix)

  const normalizedVideos = videos.map((v, idx) => {
    const cleanUrl = v.id ? `https://youtu.be/${v.id}` : String(v.url || '')
    const viewsNum = Number(v.views || 0)
    const viewsLabel = viewsNum > 0 ? `${formatViews(viewsNum)} vistas` : ''
    const agoLabel = v.ago && v.ago !== 'N/A' ? v.ago : ''
    const durLabel = v.duration && v.duration !== 'N/A' ? v.duration : 'VIDEO'
    const metaLine = [v.author || 'YouTube', viewsLabel, agoLabel].filter(Boolean).join(' • ')

    return {
      rank: idx + 1,
      id: v.id || '',
      title: v.title || 'Sin título',
      author: v.author || 'Desconocido',
      initials: getChannelInitials(v.author),
      avatarGrad: pickAvatarGradient(v.author),
      duration: durLabel,
      durationSec: parseDurationToSeconds(v.duration),
      views: viewsNum,
      viewsLabel,
      ago: agoLabel,
      metaLine,
      url: cleanUrl,
      shortUrl: cleanUrl.replace(/^https?:\/\//, ''),
      playCmd: `${prefix}play ${cleanUrl}`,
      mp4Cmd: `${prefix}mp4 ${cleanUrl}`,
      thumb: v.thumbDataUri || '',
    }
  })

  const allLinksText = normalizedVideos.map((v) => `${v.rank}. ${v.title}\n${v.url}`).join('\n\n')
  const rawLinksText = normalizedVideos.map((v) => v.url).join('\n')

  const cardsHtml = normalizedVideos.map((v) => {
    const thumbHtml = v.thumb
      ? `<img class="yt-thumb-img" src="${escapeHtml(v.thumb)}" alt="${escapeHtml(v.title)}" loading="eager" />`
      : `<div class="yt-thumb-fallback"><span>▶</span></div>`

    return `
    <article class="yt-card" data-rank="${v.rank}" data-views="${v.views}" data-dur="${v.durationSec}">
      <div class="yt-thumb-wrap copy-trigger" data-copy="${escapeHtml(v.url)}" data-label="Enlace #${v.rank} copiado">
        ${thumbHtml}
        <div class="yt-thumb-scrim"></div>
        <span class="yt-rank-pill${v.rank === 1 ? ' is-top' : ''}">#${v.rank}</span>
        <span class="yt-dur-badge">${escapeHtml(v.duration)}</span>
        <div class="yt-play-center" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="22" height="22" fill="#fff"><path d="M8 5v14l11-7z"/></svg>
        </div>
        ${v.rank === 1 ? '<div class="yt-red-bar"><span></span></div>' : ''}
      </div>

      <div class="yt-body">
        <div class="yt-row">
          <div class="yt-avatar" style="background:${v.avatarGrad}">${escapeHtml(v.initials)}</div>
          <div class="yt-info">
            <h2 class="yt-title">${escapeHtml(v.title)}</h2>
            <p class="yt-meta">${escapeHtml(v.metaLine)}</p>
            <div class="yt-url-chip copy-trigger" data-copy="${escapeHtml(v.url)}" data-label="URL corta copiada">
              <svg viewBox="0 0 24 24" width="12" height="12" fill="none" stroke="currentColor" stroke-width="2"><path d="M10 13a5 5 0 0 0 7.54.54l3-3a5 5 0 0 0-7.07-7.07l-1.72 1.71"/><path d="M14 11a5 5 0 0 0-7.54-.54l-3 3a5 5 0 0 0 7.07 7.07l1.71-1.71"/></svg>
              <span>${escapeHtml(v.shortUrl)}</span>
            </div>
          </div>
        </div>

        <div class="yt-actions">
          <button type="button" class="yt-btn yt-btn-primary copy-trigger" data-copy="${escapeHtml(v.url)}" data-label="Enlace #${v.rank} copiado">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2"><rect x="9" y="9" width="13" height="13" rx="2"/><path d="M5 15H4a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2v1"/></svg>
            <span class="btn-txt">Copiar Link</span>
          </button>

          <button type="button" class="yt-btn copy-trigger" data-copy="${escapeHtml(v.playCmd)}" data-label="Comando ${escapedPrefix}play copiado">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>
            <span class="btn-txt">Copiar ${escapedPrefix}play</span>
          </button>

          <button type="button" class="yt-btn copy-trigger" data-copy="${escapeHtml(v.mp4Cmd)}" data-label="Comando ${escapedPrefix}mp4 copiado">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><polygon points="23 7 16 12 23 17 23 7"/><rect x="1" y="5" width="15" height="14" rx="2"/></svg>
            <span class="btn-txt">Copiar ${escapedPrefix}mp4</span>
          </button>

          <button type="button" class="yt-btn copy-trigger" data-copy="${escapeHtml(v.title)}" data-label="Título #${v.rank} copiado">
            <svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2"><path d="M4 7V4h16v3"/><path d="M9 20h6"/><path d="M12 4v16"/></svg>
            <span class="btn-txt">Copiar Título</span>
          </button>
        </div>
      </div>
    </article>`
  }).join('\n')

  return `<!DOCTYPE html>
<html lang="es">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no" />
<style>
  * { box-sizing: border-box; margin: 0; padding: 0; -webkit-tap-highlight-color: transparent; }
  html, body {
    background: #0f0f0f;
    color: #f1f1f1;
    font-family: Roboto, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
    min-height: 100vh;
  }
  .yt-app {
    max-width: 480px;
    margin: 0 auto;
    padding-bottom: 92px;
    background: #0f0f0f;
  }
  .yt-hdr {
    position: sticky;
    top: 0;
    z-index: 30;
    background: rgba(15, 15, 15, 0.96);
    backdrop-filter: blur(12px);
    border-bottom: 1px solid rgba(255, 255, 255, 0.08);
    padding: 10px 12px 10px;
  }
  .yt-topbar {
    display: flex;
    align-items: center;
    justify-content: space-between;
    gap: 8px;
    margin-bottom: 10px;
  }
  .yt-brand {
    display: flex;
    align-items: center;
    gap: 6px;
    text-decoration: none;
  }
  .yt-wordmark {
    font-size: 19px;
    font-weight: 800;
    letter-spacing: -0.6px;
    color: #ffffff;
    display: flex;
    align-items: baseline;
    gap: 3px;
  }
  .yt-region {
    font-size: 9px;
    font-weight: 700;
    color: #aaaaaa;
    letter-spacing: 0.3px;
    transform: translateY(-7px);
  }
  .yt-top-actions {
    display: flex;
    align-items: center;
    gap: 6px;
  }
  .yt-badge-count {
    font-size: 11px;
    font-weight: 600;
    color: #aaaaaa;
    background: #222222;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 999px;
    padding: 4px 9px;
  }
  .yt-mini-copy {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    background: #272727;
    color: #f1f1f1;
    border: 1px solid rgba(255, 255, 255, 0.12);
    border-radius: 999px;
    padding: 5px 10px;
    font-size: 11px;
    font-weight: 600;
    cursor: pointer;
  }
  .yt-mini-copy:active { transform: scale(0.96); }
  .yt-search-pill {
    display: flex;
    align-items: center;
    gap: 8px;
    background: #222222;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 999px;
    padding: 7px 12px;
    margin-bottom: 10px;
  }
  .yt-search-text {
    flex: 1;
    font-size: 13.5px;
    color: #f1f1f1;
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-search-tag {
    font-size: 10px;
    font-weight: 700;
    color: #ff4e45;
    background: rgba(255, 0, 0, 0.14);
    padding: 2px 7px;
    border-radius: 999px;
    flex-shrink: 0;
  }
  .yt-chips {
    display: flex;
    gap: 7px;
    overflow-x: auto;
    scrollbar-width: none;
    padding-bottom: 2px;
  }
  .yt-chips::-webkit-scrollbar { display: none; }
  .yt-chip {
    background: #272727;
    color: #f1f1f1;
    border: none;
    border-radius: 8px;
    padding: 6px 11px;
    font-size: 12px;
    font-weight: 600;
    white-space: nowrap;
    cursor: pointer;
    flex-shrink: 0;
  }
  .yt-chip.active {
    background: #f1f1f1;
    color: #0f0f0f;
  }
  .yt-feed {
    display: flex;
    flex-direction: column;
    gap: 16px;
    padding: 12px;
  }
  .yt-card {
    background: #181818;
    border: 1px solid rgba(255, 255, 255, 0.08);
    border-radius: 14px;
    overflow: hidden;
    box-shadow: 0 8px 24px rgba(0, 0, 0, 0.45);
  }
  .yt-thumb-wrap {
    position: relative;
    width: 100%;
    aspect-ratio: 16 / 9;
    background: #090909;
    overflow: hidden;
    cursor: pointer;
  }
  .yt-thumb-img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    display: block;
  }
  .yt-thumb-fallback {
    width: 100%;
    height: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    background: linear-gradient(135deg, #2b0909, #121212);
    font-size: 40px;
    color: #ff0000;
  }
  .yt-thumb-scrim {
    position: absolute;
    inset: 0;
    background: linear-gradient(180deg, rgba(0,0,0,0.28) 0%, rgba(0,0,0,0) 40%, rgba(0,0,0,0.45) 100%);
    pointer-events: none;
  }
  .yt-rank-pill {
    position: absolute;
    top: 8px;
    left: 8px;
    background: rgba(15, 15, 15, 0.85);
    color: #ffffff;
    font-size: 11px;
    font-weight: 700;
    padding: 3px 8px;
    border-radius: 6px;
    border: 1px solid rgba(255, 255, 255, 0.14);
  }
  .yt-rank-pill.is-top {
    background: rgba(255, 0, 0, 0.92);
    border-color: rgba(255, 255, 255, 0.25);
  }
  .yt-dur-badge {
    position: absolute;
    right: 8px;
    bottom: 9px;
    background: rgba(0, 0, 0, 0.84);
    color: #ffffff;
    font-size: 11.5px;
    font-weight: 700;
    font-variant-numeric: tabular-nums;
    padding: 2px 6px;
    border-radius: 4px;
    letter-spacing: 0.2px;
  }
  .yt-play-center {
    position: absolute;
    left: 50%;
    top: 50%;
    transform: translate(-50%, -50%);
    width: 44px;
    height: 31px;
    border-radius: 9px;
    background: rgba(255, 0, 0, 0.88);
    display: flex;
    align-items: center;
    justify-content: center;
    box-shadow: 0 4px 14px rgba(0, 0, 0, 0.5);
  }
  .yt-red-bar {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 3px;
    background: rgba(255, 255, 255, 0.28);
  }
  .yt-red-bar span {
    display: block;
    width: 32%;
    height: 100%;
    background: #ff0000;
  }
  .yt-body {
    padding: 12px;
  }
  .yt-row {
    display: flex;
    align-items: flex-start;
    gap: 10px;
    margin-bottom: 11px;
  }
  .yt-avatar {
    width: 38px;
    height: 38px;
    border-radius: 50%;
    display: flex;
    align-items: center;
    justify-content: center;
    font-size: 13px;
    font-weight: 800;
    color: #fff;
    flex-shrink: 0;
    box-shadow: 0 2px 8px rgba(0,0,0,0.4);
  }
  .yt-info {
    flex: 1;
    min-width: 0;
  }
  .yt-title {
    font-size: 14.5px;
    font-weight: 600;
    line-height: 1.32;
    color: #f1f1f1;
    display: -webkit-box;
    -webkit-line-clamp: 2;
    -webkit-box-orient: vertical;
    overflow: hidden;
    margin-bottom: 4px;
  }
  .yt-meta {
    font-size: 12px;
    color: #aaaaaa;
    line-height: 1.3;
    margin-bottom: 6px;
    word-break: break-word;
  }
  .yt-url-chip {
    display: inline-flex;
    align-items: center;
    gap: 5px;
    font-size: 11.5px;
    color: #3ea6ff;
    background: rgba(62, 166, 255, 0.1);
    border: 1px solid rgba(62, 166, 255, 0.22);
    border-radius: 6px;
    padding: 3px 8px;
    cursor: pointer;
    max-width: 100%;
  }
  .yt-url-chip span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
  }
  .yt-actions {
    display: grid;
    grid-template-columns: 1fr 1fr;
    gap: 7px;
  }
  .yt-btn {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 6px;
    height: 36px;
    padding: 0 10px;
    border: 1px solid rgba(255, 255, 255, 0.1);
    border-radius: 18px;
    background: #272727;
    color: #f1f1f1;
    font-size: 12px;
    font-weight: 600;
    cursor: pointer;
    transition: transform 0.1s ease, background 0.18s ease, color 0.18s ease;
    min-width: 0;
  }
  .yt-btn .btn-txt {
    white-space: nowrap;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .yt-btn-primary {
    background: #f1f1f1;
    color: #0f0f0f;
    border-color: #f1f1f1;
    font-weight: 700;
  }
  .yt-btn:active, .yt-url-chip:active {
    transform: scale(0.96);
  }
  .yt-btn.is-copied, .yt-mini-copy.is-copied {
    background: #2ba640 !important;
    color: #ffffff !important;
    border-color: #2ba640 !important;
  }
  .yt-copy-bar {
    position: fixed;
    left: 0;
    right: 0;
    bottom: 0;
    z-index: 40;
    background: #1b1b1b;
    border-top: 1px solid rgba(255, 255, 255, 0.12);
    padding: 8px 12px;
    display: none;
    align-items: center;
    gap: 8px;
    max-width: 480px;
    margin: 0 auto;
  }
  .yt-copy-bar.show { display: flex; }
  .yt-copy-bar-tag {
    font-size: 11px;
    font-weight: 700;
    color: #2ba640;
    white-space: nowrap;
  }
  .yt-copy-input {
    flex: 1;
    min-width: 0;
    background: #0f0f0f;
    color: #f1f1f1;
    border: 1px solid rgba(255, 255, 255, 0.18);
    border-radius: 8px;
    padding: 6px 9px;
    font-size: 12px;
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    outline: none;
  }
  .yt-copy-sel {
    background: #3ea6ff;
    color: #0f0f0f;
    border: none;
    border-radius: 8px;
    padding: 6px 10px;
    font-size: 11.5px;
    font-weight: 700;
    cursor: pointer;
    flex-shrink: 0;
  }
  .yt-toast {
    position: fixed;
    left: 50%;
    bottom: 58px;
    transform: translate(-50%, 16px);
    background: #f1f1f1;
    color: #0f0f0f;
    font-size: 12.5px;
    font-weight: 700;
    padding: 8px 15px;
    border-radius: 999px;
    box-shadow: 0 8px 24px rgba(0,0,0,0.65);
    opacity: 0;
    pointer-events: none;
    transition: opacity 0.2s ease, transform 0.2s ease;
    z-index: 60;
    white-space: nowrap;
  }
  .yt-toast.show {
    opacity: 1;
    transform: translate(-50%, 0);
  }
</style>
</head>
<body>
  <div class="yt-app">
    <header class="yt-hdr">
      <div class="yt-topbar">
        <div class="yt-brand">
          <svg viewBox="0 0 28 20" width="28" height="20" aria-hidden="true">
            <rect width="28" height="20" rx="5.5" fill="#FF0000"/>
            <polygon points="11.2,5.6 19.6,10 11.2,14.4" fill="#FFFFFF"/>
          </svg>
          <div class="yt-wordmark">YouTube<span class="yt-region">BOT</span></div>
        </div>
        <div class="yt-top-actions">
          <span class="yt-badge-count">Top ${normalizedVideos.length}</span>
          <button type="button" class="yt-mini-copy copy-trigger" data-copy="${escapeHtml(rawLinksText)}" data-label="${normalizedVideos.length} enlaces copiados">
            <span class="btn-txt">📋 Copiar ${normalizedVideos.length} links</span>
          </button>
        </div>
      </div>

      <div class="yt-search-pill">
        <svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#aaaaaa" stroke-width="2"><circle cx="11" cy="11" r="8"/><path d="m21 21-4.3-4.3"/></svg>
        <div class="yt-search-text">${escapedQuery}</div>
        <span class="yt-search-tag">HD</span>
      </div>

      <div class="yt-chips" id="ytChips">
        <button type="button" class="yt-chip active" data-sort="rank">Todo (${normalizedVideos.length})</button>
        <button type="button" class="yt-chip" data-sort="views">Más vistos</button>
        <button type="button" class="yt-chip" data-sort="short">Más cortos</button>
        <button type="button" class="yt-chip copy-trigger" data-copy="${escapeHtml(allLinksText)}" data-label="Lista completa copiada">Copiar lista completa</button>
      </div>
    </header>

    <main class="yt-feed" id="ytFeed">
      ${cardsHtml}
    </main>
  </div>

  <div class="yt-toast" id="ytToast">✓ Copiado</div>

  <div class="yt-copy-bar" id="ytCopyBar">
    <span class="yt-copy-bar-tag" id="ytCopyStatus">✓ Listo</span>
    <input type="text" readonly class="yt-copy-input" id="ytManualInput" value="" />
    <button type="button" class="yt-copy-sel" id="ytSelectBtn">Seleccionar</button>
  </div>

  <script>
  (function () {
    var feed = document.getElementById('ytFeed');
    var toast = document.getElementById('ytToast');
    var copyBar = document.getElementById('ytCopyBar');
    var copyStatus = document.getElementById('ytCopyStatus');
    var manualInput = document.getElementById('ytManualInput');
    var selectBtn = document.getElementById('ytSelectBtn');
    var toastTimer = null;

    function showToast(msg) {
      toast.textContent = '✓ ' + (msg || 'Copiado al portapapeles');
      toast.classList.add('show');
      clearTimeout(toastTimer);
      toastTimer = setTimeout(function () {
        toast.classList.remove('show');
      }, 1900);
    }

    function showManualBar(text, ok) {
      manualInput.value = text;
      copyStatus.textContent = ok ? '✓ Copiado' : 'Mantén para copiar';
      copyBar.classList.add('show');
    }

    function copySyncFallback(text) {
      var ta = document.createElement('textarea');
      ta.value = text;
      ta.setAttribute('readonly', '');
      ta.style.position = 'fixed';
      ta.style.top = '0';
      ta.style.left = '0';
      ta.style.width = '2px';
      ta.style.height = '2px';
      ta.style.opacity = '0.01';
      ta.style.fontSize = '16px';
      document.body.appendChild(ta);
      ta.focus();
      ta.select();
      try { ta.setSelectionRange(0, text.length); } catch (e) {}
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      document.body.removeChild(ta);
      return ok;
    }

    function flashCopiedButton(el) {
      if (!el || !el.classList || (!el.classList.contains('yt-btn') && !el.classList.contains('yt-mini-copy'))) return;
      var txtEl = el.querySelector('.btn-txt');
      if (!el.getAttribute('data-orig')) {
        el.setAttribute('data-orig', txtEl ? txtEl.textContent : el.textContent);
      }
      el.classList.add('is-copied');
      if (txtEl) txtEl.textContent = '¡Copiado!';
      clearTimeout(el._resetTimer);
      el._resetTimer = setTimeout(function () {
        el.classList.remove('is-copied');
        if (txtEl && el.getAttribute('data-orig')) {
          txtEl.textContent = el.getAttribute('data-orig');
        }
      }, 1400);
    }

    function handleCopy(text, label, triggerEl) {
      var syncOk = copySyncFallback(text);
      if (navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
        navigator.clipboard.writeText(text).then(function () {
          showManualBar(text, true);
        }).catch(function () {
          showManualBar(text, syncOk);
        });
      } else {
        showManualBar(text, syncOk);
      }
      flashCopiedButton(triggerEl);
      showToast(label || 'Copiado');
    }

    document.addEventListener('click', function (ev) {
      var trigger = ev.target && ev.target.closest ? ev.target.closest('.copy-trigger') : null;
      if (trigger) {
        var val = trigger.getAttribute('data-copy');
        if (val) {
          ev.stopPropagation();
          handleCopy(val, trigger.getAttribute('data-label'), trigger);
          return;
        }
      }

      var chip = ev.target && ev.target.closest ? ev.target.closest('.yt-chip[data-sort]') : null;
      if (chip) {
        var mode = chip.getAttribute('data-sort');
        document.querySelectorAll('.yt-chip[data-sort]').forEach(function (c) { c.classList.remove('active'); });
        chip.classList.add('active');
        var cards = Array.prototype.slice.call(feed.querySelectorAll('.yt-card'));
        cards.sort(function (a, b) {
          if (mode === 'views') return Number(b.getAttribute('data-views') || 0) - Number(a.getAttribute('data-views') || 0);
          if (mode === 'short') return Number(a.getAttribute('data-dur') || 0) - Number(b.getAttribute('data-dur') || 0);
          return Number(a.getAttribute('data-rank') || 0) - Number(b.getAttribute('data-rank') || 0);
        });
        cards.forEach(function (c) { feed.appendChild(c); });
      }
    });

    selectBtn.addEventListener('click', function () {
      manualInput.focus();
      manualInput.select();
      try { manualInput.setSelectionRange(0, manualInput.value.length); } catch (e) {}
      var ok = false;
      try { ok = document.execCommand('copy'); } catch (e) {}
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(manualInput.value).catch(function () {});
      }
      showToast(ok ? 'Texto copiado' : 'Texto seleccionado');
    });
  })();
  </script>
</body>
</html>`
}

function buildFallbackText(query, prefix, videos) {
  const rows = videos.map((v, idx) => {
    const cleanUrl = v.id ? `https://youtu.be/${v.id}` : v.url
    const viewsTxt = Number(v.views || 0) > 0 ? formatViews(v.views) : 'N/A'
    return (
      `*${idx + 1}. ${v.title}*\n` +
      `> ⊹ Canal: *${v.author || 'Desconocido'}*\n` +
      `> ⊹ Duración: *${v.duration || 'N/A'}* | Vistas: *${viewsTxt}*\n` +
      `> ⊹ Link: ${cleanUrl}\n` +
      `> ⊹ Audio: \`${prefix}play ${cleanUrl}\``
    )
  }).join('\n\n──────────────────────\n\n')

  return `「✦」 Resultados YouTube para *${query}*\n\n${rows}`
}

/**
 * Recorta un texto en una sola línea para encabezados o tarjetas compactas.
 */
function clipLine(str, maxLen) {
  const clean = String(str || '').replace(/\s+/g, ' ').trim()
  if (clean.length <= maxLen) return clean
  return `${clean.slice(0, Math.max(0, maxLen - 1)).trimEnd()}…`
}

/**
 * Decodifica un Data URI base64 de imagen JPEG a Buffer binario.
 */
function extractThumbBuffer(dataUri) {
  if (typeof dataUri !== 'string') return null
  const match = dataUri.match(/^data:image\/[^;]+;base64,(.+)$/i)
  if (!match?.[1]) return null
  try {
    const buf = Buffer.from(match[1], 'base64')
    return buf.length >= 100 ? buf : null
  } catch {
    return null
  }
}

/**
 * Genera y cachea en memoria una miniatura vectorial (256x256, 4:4:4) del logo de YouTube
 * integrada al tono #1c232b de la tarjeta de WhatsApp para evitar recuadros visibles.
 */
export async function getYoutubeLogoThumbBuf() {
  if (Buffer.isBuffer(cachedYtLogoBuf) && cachedYtLogoBuf.length >= 100) {
    return cachedYtLogoBuf
  }
  try {
    const sharpMod = (await import('sharp')).default
    const buf = await sharpMod(Buffer.from(YT_LOGO_SVG, 'utf8'))
      .resize(256, 256, { kernel: 'lanczos3' })
      .jpeg({ quality: 96, chromaSubsampling: '4:4:4' })
      .toBuffer()
    if (Buffer.isBuffer(buf) && buf.length >= 100) {
      cachedYtLogoBuf = buf
      return buf
    }
  } catch {}
  return null
}

/**
 * Normaliza el JID del bot sin sufijo de dispositivo para evitar cabeceras de estado/Meta AI.
 */
function resolveQuoteParticipant(conn, m, jid) {
  const botJid = conn?.user?.id ? String(conn.user.id).replace(/:\d+(?=@)/, '') : ''
  if (botJid && /@s\.whatsapp\.net$/i.test(botJid)) return botJid
  return m?.key?.participant || m?.sender || m?.key?.remoteJid || jid || ''
}

/**
 * Construye el payload botForwardedMessage -> richResponseMessage con vista previa
 * estilo YouTube (logo de YouTube + metadata limpia) en lugar de la tarjeta de contacto Meta AI.
 */
export function buildYoutubeRichMessage({
  query,
  topResults = [],
  quoteThumbBuf = null,
  subtitle = '',
  buttonText = '▶ VER RESULTADOS YOUTUBE',
  tabHeader = '▶ YouTube',
  htmlPayload = '',
  botName = 'IKAI BOT',
  participantJid = '',
  quotedMessageFallback = null,
  stanzaIdFallback = '',
} = {}) {
  patchBaileysForBotMetadata(proto)

  const responseId = `yts-${makeUUID()}`
  const top1 = topResults[0] || {}
  const top1Views = formatViews(top1.views)
  const metaParts = [
    top1.author ? `👤 ${clipLine(top1.author, 22)}` : '',
    top1Views && top1Views !== 'N/A' ? `👁 ${top1Views}` : '',
    `${topResults.length || 0} resultados`,
  ].filter(Boolean)

  const quoteCaption = [
    `▶ YouTube · ${clipLine(query, 30)}`,
    `#1 ${clipLine(top1.title || 'Resultado principal', 48)}`,
    metaParts.join(' • '),
  ].join('\n')

  const unifiedObj = buildUnifiedPayload({
    id: responseId,
    buttonText,
    tabHeader,
    htmlPayload,
  })
  const unifiedBuffer = Buffer.from(JSON.stringify(unifiedObj), 'utf8')

  const disclaimerText = `▶ YouTube Search · ${clipLine(botName, 24)}`
  const useLogoQuote = Buffer.isBuffer(quoteThumbBuf) && quoteThumbBuf.length >= 100
  const quoteStanzaId = useLogoQuote
    ? `YT-${Date.now()}`
    : (stanzaIdFallback || `YT-${Date.now()}`)
  const quotedMsg = useLogoQuote
    ? {
        imageMessage: {
          mimetype: 'image/jpeg',
          width: 256,
          height: 256,
          caption: quoteCaption,
          jpegThumbnail: quoteThumbBuf,
        },
      }
    : (quotedMessageFallback || { conversation: quoteCaption })

  const sharedQuoteContext = {
    stanzaId: quoteStanzaId,
    participant: participantJid,
    quotedMessage: quotedMsg,
  }

  return {
    messageContextInfo: {
      threadId: [],
      deviceListMetadata: {
        senderKeyIndexes: [],
        recipientKeyIndexes: [],
      },
      deviceListMetadataVersion: 2,
      botMetadata: {
        messageDisclaimerText: disclaimerText,
        capabilityMetadata: {
          capabilities: new Array(50).fill(0),
        },
        richResponseSourcesMetadata: {
          sources: [
            {
              provider: 0,
              sourceQuery: clipLine(query, 64),
              citationNumber: 1,
              sourceTitle: `▶ YouTube · ${clipLine(query, 44)}`,
            },
          ],
        },
        botResponseId: responseId,
        verificationMetadata: {
          proofs: [
            {
              version: 1,
              useCase: 1,
              signature: VERIFICATION_SIG_V47,
              certificateChain: VERIFICATION_CERTS_V47,
            },
          ],
        },
        botMessageOriginMetadata: {
          origins: [],
        },
        botGroupMetadata: {
          participantsMetadata: [
            {
              botFbid: DEFAULT_BOT_FBID,
            },
          ],
        },
        botRenderingConfigMetadata: {
          bloksVersioningId: DEFAULT_BLOKS_VER,
          pixelDensity: 1.7000000476837158,
        },
      },
    },
    botForwardedMessage: {
      message: {
        richResponseMessage: {
          submessages: [
            {
              messageType: 2,
              messageText: subtitle,
            },
          ],
          messageType: 1,
          unifiedResponse: {
            data: unifiedBuffer,
          },
          contextInfo: {
            ...sharedQuoteContext,
            forwardingScore: 1,
            isForwarded: true,
            forwardedAiBotMessageInfo: { botJid: BOT_JID },
            expiration: 0,
            forwardOrigin: 4,
            quotedType: 0,
            botMessageSharingInfo: {
              botEntryPointOrigin: 0,
              forwardScore: 1,
            },
          },
        },
      },
    },
  }
}

/**
 * Envía el resultado YouTube HTML interactivo con cabecera personalizada y firmas reales V4.7.
 */
async function sendYoutubeRichHtml(conn, jid, params) {
  const rawMsg = buildYoutubeRichMessage(params)
  const msg = generateWAMessageFromContent(jid, rawMsg, {
    userJid: conn?.user?.id,
  })
  return await conn.relayMessage(jid, msg.message, {
    messageId: msg.key.id,
  })
}

var handler = async (m, { text, conn, usedPrefix, command }) => {
  if (!text) {
    return conn.reply(
      m.chat,
      `*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*\n ✦ \`\`\`USO DEL BUSCADOR\`\`\`\n\n> ⊹ Ingresa el nombre de un video de YouTube.\n> ▸ *Ejemplo:* \`${(usedPrefix || '#') + command} Nicki Nicole Plegarias\`\n*₊˚ ✧ ‿︵‿୨ ୧‿︵‿ ✧ ˚₊*`,
      m
    )
  }

  const query = text.trim()
  const prefix = usedPrefix || (typeof global.prefix === 'string' ? global.prefix : '#')

  try { await m.react('⏳') } catch {}

  try {
    const rawList = await searchYoutubeList(query, 10)
    if (!rawList || rawList.length === 0) {
      throw new Error('No se encontraron resultados')
    }

    const filtered = rawList.filter((v) => v?.id && !/^\s*(mix|playlist)\s*$/i.test(v.title || ''))
    const topResults = (filtered.length >= RESULT_LIMIT ? filtered : rawList).slice(0, RESULT_LIMIT)

    const thumbs = await Promise.all(topResults.map((v) => fetchThumbnailDataUri(v)))
    const videosWithThumbs = topResults.map((v, i) => ({ ...v, thumbDataUri: thumbs[i] || '' }))
    const quoteThumbBuf = (await getYoutubeLogoThumbBuf()) || extractThumbBuffer(videosWithThumbs[0]?.thumbDataUri)

    const htmlPayload = buildYoutubeSearchHtml({ query, prefix, videos: videosWithThumbs })
    const subtitleLines = topResults.map((v, i) => {
      const dur = v.duration && v.duration !== 'N/A' ? ` (${v.duration})` : ''
      return `${i + 1}. ${v.title}${dur}`
    }).join('\n')
    const subtitle = `📺 *YouTube Search:* "${query}"\n\n${subtitleLines}\n\n👇 _Abre la vista YouTube HTML para ver miniaturas y copiar links o comandos._`

    try {
      await sendYoutubeRichHtml(conn, m.chat, {
        query,
        topResults,
        quoteThumbBuf,
        subtitle,
        buttonText: `▶ VER RESULTADOS YOUTUBE (${topResults.length})`,
        tabHeader: `▶ YouTube · ${clipLine(query, 32)}`,
        htmlPayload,
        botName: global.botname || 'IKAI BOT',
        participantJid: quoteThumbBuf
          ? resolveQuoteParticipant(conn, m, m.chat)
          : (m?.key?.participant || m?.sender || m?.key?.remoteJid || m.chat),
        quotedMessageFallback: m?.message || null,
        stanzaIdFallback: m?.key?.id || '',
      })
      try { await m.react('✅') } catch {}
    } catch (htmlErr) {
      console.warn('[buscador-yts] sendYoutubeRichHtml falló, enviando respaldo texto/imagen:', htmlErr?.message || htmlErr)
      const fallbackText = buildFallbackText(query, prefix, topResults)
      const thumb = topResults[0]?.thumbnail || (topResults[0]?.id ? `https://i.ytimg.com/vi/${topResults[0].id}/hqdefault.jpg` : null)
      await conn.sendFile(m.chat, thumb, 'yts.jpeg', fallbackText, m)
      try { await m.react('✅') } catch {}
    }
  } catch (err) {
    try { await m.react('❌') } catch {}
    console.error('[buscador-yts] Error total en búsqueda:', err)
    await conn.reply(m.chat, `❌ Error al realizar la búsqueda: ${err.message}`, m)
  }
}

handler.help = ['ytsearch <búsqueda>', 'yts <búsqueda>']
handler.tags = ['buscador']
handler.command = ['ytbuscar', 'ytsearch', 'yts', 'search']

handler.group = true

export default handler

handler.coin = 2
