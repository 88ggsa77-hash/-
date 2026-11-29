import { db } from './db.js';

// Load official Liquid Glass toast() safely with offline fallback
let lgToastFn = null;
import('https://liquidglass.dev/lib/components.js')
  .then((mod) => {
    if (mod && typeof mod.toast === 'function') {
      lgToastFn = mod.toast;
    }
  })
  .catch(() => {
    // Offline fallback handled cleanly in notifyToast()
  });

function notifyToast(message, icon = 'check') {
  if (lgToastFn) {
    try {
      lgToastFn(message, { icon, duration: 2600 });
      return;
    } catch {
      // Fallback below
    }
  }
  const el = document.createElement('div');
  el.className = 'fallback-toast';
  el.textContent = message;
  document.body.appendChild(el);
  setTimeout(() => el.remove(), 2600);
}

// ---------- SVG Icons ----------
const ICONS = {
  play: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M7 5.2v13.6c0 .8.9 1.3 1.6.9l10.6-6.8c.6-.4.6-1.4 0-1.8L8.6 4.3c-.7-.4-1.6.1-1.6.9z" fill="currentColor"/></svg>`,
  pause: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><rect x="6" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor"/><rect x="13.8" y="4.5" width="4.2" height="15" rx="1.4" fill="currentColor"/></svg>`,
  next: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M18 5v14M6 6l8.5 6L6 18V6z" fill="currentColor"/></svg>`,
  heartOutline: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M12 20.4s-7.4-4.7-9.4-8.9C1.1 8.4 3 5 6.5 5c2 0 3.7 1.1 4.5 2.5C11.8 6.1 13.5 5 15.5 5 19 5 20.9 8.4 19.4 11.5c-2 4.2-7.4 8.9-7.4 8.9z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linejoin="round"/></svg>`,
  heartFilled: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M12 20.6s-7.5-4.8-9.5-9C1 8.4 3 4.8 6.6 4.8c2 0 3.7 1.1 4.4 2.5.7-1.4 2.4-2.5 4.4-2.5 3.6 0 5.6 3.6 4.1 6.8-2 4.2-7.5 9-7.5 9z" fill="currentColor"/></svg>`,
  shuffle: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M16 3h5v5M4 20L21 3M21 16v5h-5M15 15l6 6M4 4l5 5" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  repeat: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4m14-2v2a4 4 0 01-4 4H3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  repeatOne: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M17 1l4 4-4 4M3 11V9a4 4 0 014-4h14M7 23l-4-4 4-4m14-2v2a4 4 0 01-4 4H3" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/><text x="12" y="15" text-anchor="middle" font-size="8" font-weight="800" fill="currentColor">1</text></svg>`,
  bell: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M18 8a6 6 0 10-12 0c0 7-3 9-3 9h18s-3-2-3-9m-4.27 13a2 2 0 01-3.46 0" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  plusQueue: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M4 6h12M4 12h12M4 18h8m6-3v6m-3-3h6" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg>`,
  drag: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M9 6h.01M9 12h.01M9 18h.01M15 6h.01M15 12h.01M15 18h.01" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>`,
  trash: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M3 6h18M8 6V4h8v2m-9 0l1 14h8l1-14" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  playlist: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M9 18V5l12-2v13M9 18a3 3 0 11-6 0 3 3 0 016 0z" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>`,
  moon: `<svg viewBox="0 0 24 24" class="ui-icon" aria-hidden="true"><path d="M21 12.79A9 9 0 1111.21 3a7 7 0 009.79 9.79z" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/></svg>`
};

// ---------- App State ----------
const state = {
  tracks: [],
  playlists: [],
  activeTab: 'library',
  libraryFilter: 'all', // all | albums | artists | folders | favorites
  libraryDrill: null, // { type: 'album'|'artist'|'folder', value: string }
  playlistDrill: null, // playlist id
  queueIds: [],
  currentTrackId: null,
  isPlaying: false,
  playbackRate: 1,
  volume: 1,
  shuffle: false,
  repeatMode: 'off', // off | all | one
  playerOpen: false,
  playerMode: 'cover', // cover | lyrics | queue
  artShape: 'square', // square | circle
  currentLyrics: [],
  activeLyricIndex: -1,
  isSeeking: false,
  searchQuery: '',
  sleepTimer: {
    endTime: 0,
    durationMinutes: 0,
    intervalId: null
  }
};

// Haptic vibration helper (Android native bridge + Web Vibration API)
function triggerHaptic(kind = 'start') {
  try {
    if (window.SadaAndroid?.hapticTick) {
      window.SadaAndroid.hapticTick(kind);
    }
  } catch {
    // Ignore
  }
  try {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      navigator.vibrate(kind === 'start' ? 14 : 18);
    }
  } catch {
    // Ignore
  }
}

// Object URL cache to prevent leaking memory
const objectUrlCache = new Map();
function getTrackAudioUrl(track) {
  if (!track) return '';
  if (track.streamUrl) return track.streamUrl;
  if (track.contentUri) {
    const ext = encodeURIComponent(track.format || '');
    return `https://local-audio/stream?uri=${encodeURIComponent(track.contentUri)}&ext=${ext}`;
  }
  const key = `aud_${track.id}`;
  if (!objectUrlCache.has(key) && track.audioBlob) {
    objectUrlCache.set(key, URL.createObjectURL(track.audioBlob));
  }
  return objectUrlCache.get(key) || '';
}

function getTrackCoverUrl(track) {
  if (!track) return './icon-512.png';
  if (track.artUrl) return track.artUrl;
  if (track.coverDataUrl) return track.coverDataUrl;
  const key = `cov_${track.id}`;
  if (!objectUrlCache.has(key) && track.coverBlob) {
    objectUrlCache.set(key, URL.createObjectURL(track.coverBlob));
  }
  return objectUrlCache.get(key) || './icon-512.png';
}

// ---------- Audio Engine (HTML5 Audio + Web Audio API) ----------
const audioEl = new Audio();
audioEl.preload = 'metadata';
audioEl.preservesPitch = true;

let audioCtx = null;
let gainNode = null;
let analyserNode = null;
let sourceNode = null;
let visualizerRaf = 0;

function ensureAudioGraph() {
  if (audioCtx) {
    if (audioCtx.state === 'suspended') {
      audioCtx.resume().catch(() => {});
    }
    return;
  }
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return;
  try {
    audioCtx = new Ctx();
    sourceNode = audioCtx.createMediaElementSource(audioEl);
    gainNode = audioCtx.createGain();
    analyserNode = audioCtx.createAnalyser();
    analyserNode.fftSize = 64;
    gainNode.gain.value = state.volume;
    sourceNode.connect(gainNode);
    gainNode.connect(analyserNode);
    analyserNode.connect(audioCtx.destination);
  } catch {
    audioCtx = null;
  }
}

// ---------- Format & Time Helpers ----------
function formatTime(sec) {
  if (!Number.isFinite(sec) || sec < 0) return '00:00';
  const total = Math.floor(sec);
  const mins = Math.floor(total / 60);
  const secs = total % 60;
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

function escapeHtml(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function getFileExtension(name) {
  const parts = String(name || '').toLowerCase().split('.');
  return parts.length > 1 ? parts.pop() : 'audio';
}

function stripExtension(name) {
  return String(name || '').replace(/\.[^/.]+$/, '');
}

function normalizeAudioMime(file) {
  if (file.type && file.type.startsWith('audio/')) return file.type;
  const ext = getFileExtension(file.name);
  const map = {
    opus: 'audio/ogg; codecs=opus',
    ogg: 'audio/ogg',
    mp3: 'audio/mpeg',
    m4a: 'audio/mp4',
    aac: 'audio/aac',
    wav: 'audio/wav',
    flac: 'audio/flac'
  };
  return map[ext] || 'audio/ogg; codecs=opus';
}

// ---------- LRC Lyrics Parser ----------
function parseLrc(rawText) {
  if (!rawText) return [];
  const lines = [];
  const regex = /\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
  for (const rawLine of rawText.split(/\r?\n/)) {
    const matches = [...rawLine.matchAll(regex)];
    const cleanText = rawLine.replace(regex, '').trim();
    if (matches.length && cleanText) {
      for (const m of matches) {
        const min = parseInt(m[1], 10);
        const sec = parseInt(m[2], 10);
        const frac = m[3] ? parseInt(m[3].padEnd(3, '0').slice(0, 3), 10) : 0;
        lines.push({ timeMs: (min * 60 + sec) * 1000 + frac, text: cleanText });
      }
    }
  }
  if (!lines.length) {
    // Plain text fallback
    return rawText
      .split(/\r?\n/)
      .map((t, idx) => ({ timeMs: idx * 3500, text: t.trim() }))
      .filter((item) => item.text.length > 0);
  }
  return lines.sort((a, b) => a.timeMs - b.timeMs);
}

// ---------- Procedural Cover Art & Accent Color Extractor ----------
const PALETTES = [
  ['#0ea5e9', '#6366f1', '#0f172a'],
  ['#ec4899', '#8b5cf6', '#1e1b4b'],
  ['#14b8a6', '#3b82f6', '#042f2e'],
  ['#f59e0b', '#ef4444', '#2a1215'],
  ['#a855f7', '#06b6d4', '#160c2e'],
  ['#10b981', '#0ea5e9', '#06211c']
];

function hashString(str) {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function generateProceduralCover(title, artist) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 512;
  const ctx = canvas.getContext('2d');
  const seed = hashString(`${title}-${artist}`);
  const palette = PALETTES[seed % PALETTES.length];

  const bgGrad = ctx.createLinearGradient(0, 0, 512, 512);
  bgGrad.addColorStop(0, palette[2]);
  bgGrad.addColorStop(0.55, palette[1]);
  bgGrad.addColorStop(1, palette[0]);
  ctx.fillStyle = bgGrad;
  ctx.fillRect(0, 0, 512, 512);

  // Soft liquid glass light orbs
  for (let i = 0; i < 3; i++) {
    const cx = ((seed >> (i * 4)) % 360) + 76;
    const cy = ((seed >> (i * 5 + 3)) % 360) + 76;
    const rad = 140 + (i * 45);
    const orb = ctx.createRadialGradient(cx, cy, 10, cx, cy, rad);
    orb.addColorStop(0, 'rgba(255,255,255,0.28)');
    orb.addColorStop(0.6, `${palette[i % 2]}66`);
    orb.addColorStop(1, 'rgba(0,0,0,0)');
    ctx.fillStyle = orb;
    ctx.beginPath();
    ctx.arc(cx, cy, rad, 0, Math.PI * 2);
    ctx.fill();
  }

  // Acoustic concentric rings
  ctx.strokeStyle = 'rgba(255,255,255,0.22)';
  ctx.lineWidth = 2.5;
  for (let r = 80; r <= 200; r += 40) {
    ctx.beginPath();
    ctx.arc(256, 256, r, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Center glass disc & monogram
  ctx.fillStyle = 'rgba(10, 14, 24, 0.45)';
  ctx.beginPath();
  ctx.arc(256, 256, 78, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = 'rgba(255,255,255,0.45)';
  ctx.lineWidth = 2;
  ctx.stroke();

  const initial = (title || 'ص').trim().charAt(0).toUpperCase();
  ctx.fillStyle = '#ffffff';
  ctx.font = '700 68px Cairo, sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(initial, 256, 260);

  return {
    dataUrl: canvas.toDataURL('image/png'),
    accentHex: palette[0]
  };
}

function hexToRgbString(hex) {
  const clean = hex.replace('#', '');
  const n = parseInt(clean, 16);
  if (Number.isNaN(n)) return '56, 189, 248';
  return `${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}`;
}

function extractAccentFromImage(imgUrl) {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      try {
        const c = document.createElement('canvas');
        c.width = 24;
        c.height = 24;
        const ctx = c.getContext('2d');
        ctx.drawImage(img, 0, 0, 24, 24);
        const data = ctx.getImageData(0, 0, 24, 24).data;
        let r = 0, g = 0, b = 0, count = 0;
        for (let i = 0; i < data.length; i += 4) {
          const lum = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
          if (lum > 45 && lum < 235) {
            r += data[i];
            g += data[i + 1];
            b += data[i + 2];
            count++;
          }
        }
        if (count > 0) {
          r = Math.min(255, Math.round((r / count) * 1.15));
          g = Math.min(255, Math.round((g / count) * 1.15));
          b = Math.min(255, Math.round((b / count) * 1.15));
          resolve(`${r}, ${g}, ${b}`);
          return;
        }
      } catch {
        // Ignore CORS / taint errors
      }
      resolve('56, 189, 248');
    };
    img.onerror = () => resolve('56, 189, 248');
    img.src = imgUrl;
  });
}

// ---------- Pure JS Metadata Parser (OPUS / OGG / MP3 ID3v2 / M4A / FLAC) ----------
async function parseAudioMetadata(file) {
  const fallbackTitle = stripExtension(file.name) || 'مقطوعة صوتية';
  const meta = {
    title: fallbackTitle,
    artist: 'فنان غير معروف',
    album: 'مكتبتي المحلية',
    lyrics: '',
    coverBlob: null
  };

  try {
    const sliceEnd = Math.min(file.size, 2 * 1024 * 1024); // Read up to 2MB header/tags
    const buf = await file.slice(0, sliceEnd).arrayBuffer();
    const bytes = new Uint8Array(buf);
    const ext = getFileExtension(file.name);

    if (ext === 'opus' || ext === 'ogg' || matchesAscii(bytes, 0, 'OggS')) {
      parseOggVorbisTags(bytes, meta);
    } else if (matchesAscii(bytes, 0, 'fLaC')) {
      parseFlacTags(bytes, meta);
    } else if (matchesAscii(bytes, 0, 'ID3')) {
      parseId3v2(bytes, meta);
    } else if (bytes.length > 12 && matchesAscii(bytes, 4, 'ftyp')) {
      parseMp4Tags(bytes, meta);
    }
  } catch {
    // Graceful fallback to filename metadata
  }
  return meta;
}

function matchesAscii(bytes, offset, text) {
  if (offset + text.length > bytes.length) return false;
  for (let i = 0; i < text.length; i++) {
    if (bytes[offset + i] !== text.charCodeAt(i)) return false;
  }
  return true;
}

function readUint32LE(b, off) {
  return (b[off] | (b[off + 1] << 8) | (b[off + 2] << 16) | (b[off + 3] << 24)) >>> 0;
}

function readUint32BE(b, off) {
  return ((b[off] << 24) | (b[off + 1] << 16) | (b[off + 2] << 8) | b[off + 3]) >>> 0;
}

function parseVorbisCommentBlock(bytes, start, end, meta) {
  const decoder = new TextDecoder('utf-8');
  if (start + 4 > end) return;
  let pos = start;
  const vendorLen = readUint32LE(bytes, pos);
  pos += 4 + vendorLen;
  if (pos + 4 > end) return;
  const count = readUint32LE(bytes, pos);
  pos += 4;

  for (let i = 0; i < count && pos + 4 <= end; i++) {
    const len = readUint32LE(bytes, pos);
    pos += 4;
    if (pos + len > end) break;
    const entry = decoder.decode(bytes.subarray(pos, pos + len));
    pos += len;
    const eq = entry.indexOf('=');
    if (eq === -1) continue;
    const key = entry.slice(0, eq).toUpperCase();
    const val = entry.slice(eq + 1);
    if (key === 'TITLE' && val) meta.title = val;
    else if (key === 'ARTIST' && val) meta.artist = val;
    else if (key === 'ALBUM' && val) meta.album = val;
    else if ((key === 'LYRICS' || key === 'UNSYNCEDLYRICS') && val) meta.lyrics = val;
    else if (key === 'METADATA_BLOCK_PICTURE' && !meta.coverBlob) {
      meta.coverBlob = decodeFlacPictureBase64(val);
    }
  }
}

function decodeFlacPictureBase64(b64) {
  try {
    const binStr = atob(b64.trim());
    const b = new Uint8Array(binStr.length);
    for (let i = 0; i < binStr.length; i++) b[i] = binStr.charCodeAt(i);
    return parseFlacPictureBinary(b, 0, b.length);
  } catch {
    return null;
  }
}

function parseFlacPictureBinary(b, start, end) {
  let pos = start + 4; // skip picture type
  if (pos + 4 > end) return null;
  const mimeLen = readUint32BE(b, pos);
  pos += 4;
  if (pos + mimeLen > end) return null;
  const mime = new TextDecoder('ascii').decode(b.subarray(pos, pos + mimeLen)) || 'image/jpeg';
  pos += mimeLen;
  if (pos + 4 > end) return null;
  const descLen = readUint32BE(b, pos);
  pos += 4 + descLen + 16; // skip description + width/height/depth/colors
  if (pos + 4 > end) return null;
  const dataLen = readUint32BE(b, pos);
  pos += 4;
  if (pos + dataLen > end) return null;
  return new Blob([b.subarray(pos, pos + dataLen)], { type: mime });
}

function parseOggVorbisTags(bytes, meta) {
  // Reassemble Ogg packets for pages 0..10 to handle multi-segment OpusTags / Vorbis comments
  const packets = [];
  let current = [];
  let pos = 0;
  let pagesRead = 0;

  while (pos + 27 <= bytes.length && pagesRead < 24) {
    if (!matchesAscii(bytes, pos, 'OggS')) break;
    const segCount = bytes[pos + 26];
    if (pos + 27 + segCount > bytes.length) break;
    let bodyPos = pos + 27 + segCount;
    for (let i = 0; i < segCount; i++) {
      const segLen = bytes[pos + 27 + i];
      if (bodyPos + segLen > bytes.length) break;
      current.push(bytes.subarray(bodyPos, bodyPos + segLen));
      bodyPos += segLen;
      if (segLen < 255) {
        packets.push(concatUint8(current));
        current = [];
      }
    }
    pos = bodyPos;
    pagesRead++;
    if (packets.length >= 3) break;
  }

  for (const pkt of packets) {
    if (matchesAscii(pkt, 0, 'OpusTags')) {
      parseVorbisCommentBlock(pkt, 8, pkt.length, meta);
      break;
    }
    if (pkt.length > 7 && pkt[0] === 0x03 && matchesAscii(pkt, 1, 'vorbis')) {
      parseVorbisCommentBlock(pkt, 7, pkt.length, meta);
      break;
    }
  }
}

function concatUint8(chunks) {
  const total = chunks.reduce((sum, c) => sum + c.length, 0);
  const out = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    out.set(c, offset);
    offset += c.length;
  }
  return out;
}

function parseFlacTags(bytes, meta) {
  let pos = 4;
  while (pos + 4 <= bytes.length) {
    const header = bytes[pos];
    const isLast = (header & 0x80) !== 0;
    const blockType = header & 0x7f;
    const len = (bytes[pos + 1] << 16) | (bytes[pos + 2] << 8) | bytes[pos + 3];
    pos += 4;
    if (pos + len > bytes.length) break;
    if (blockType === 4) {
      parseVorbisCommentBlock(bytes, pos, pos + len, meta);
    } else if (blockType === 6 && !meta.coverBlob) {
      meta.coverBlob = parseFlacPictureBinary(bytes, pos, pos + len);
    }
    pos += len;
    if (isLast) break;
  }
}

function decodeId3Text(bytes, start, end) {
  if (start >= end) return '';
  const enc = bytes[start];
  const data = bytes.subarray(start + 1, end);
  if (enc === 0) {
    return new TextDecoder('iso-8859-1').decode(data).replace(/\0/g, '').trim();
  }
  if (enc === 1 || enc === 2) {
    const isLE = enc === 1 && data.length >= 2 && data[0] === 0xff && data[1] === 0xfe;
    return new TextDecoder(isLE ? 'utf-16le' : 'utf-16be').decode(data).replace(/[\uFEFF\0]/g, '').trim();
  }
  return new TextDecoder('utf-8').decode(data).replace(/\0/g, '').trim();
}

function parseId3v2(bytes, meta) {
  if (bytes.length < 10) return;
  const ver = bytes[3];
  const tagSize =
    ((bytes[6] & 0x7f) << 21) |
    ((bytes[7] & 0x7f) << 14) |
    ((bytes[8] & 0x7f) << 7) |
    (bytes[9] & 0x7f);
  const limit = Math.min(bytes.length, 10 + tagSize);
  let pos = 10;

  while (pos + 10 <= limit) {
    const frameId = String.fromCharCode(bytes[pos], bytes[pos + 1], bytes[pos + 2], bytes[pos + 3]);
    if (!/^[A-Z0-9]{4}$/.test(frameId)) break;
    const frameSize =
      ver === 4
        ? ((bytes[pos + 4] & 0x7f) << 21) |
          ((bytes[pos + 5] & 0x7f) << 14) |
          ((bytes[pos + 6] & 0x7f) << 7) |
          (bytes[pos + 7] & 0x7f)
        : readUint32BE(bytes, pos + 4);
    pos += 10;
    if (frameSize <= 0 || pos + frameSize > limit) break;

    if (frameId === 'TIT2') {
      const v = decodeId3Text(bytes, pos, pos + frameSize);
      if (v) meta.title = v;
    } else if (frameId === 'TPE1') {
      const v = decodeId3Text(bytes, pos, pos + frameSize);
      if (v) meta.artist = v;
    } else if (frameId === 'TALB') {
      const v = decodeId3Text(bytes, pos, pos + frameSize);
      if (v) meta.album = v;
    } else if (frameId === 'APIC' && !meta.coverBlob) {
      const enc = bytes[pos];
      let p = pos + 1;
      let mimeEnd = p;
      while (mimeEnd < pos + frameSize && bytes[mimeEnd] !== 0) mimeEnd++;
      const mime = new TextDecoder('ascii').decode(bytes.subarray(p, mimeEnd)) || 'image/jpeg';
      p = mimeEnd + 2; // skip null + picture type byte
      if (enc === 1 || enc === 2) {
        while (p + 1 < pos + frameSize && !(bytes[p] === 0 && bytes[p + 1] === 0)) p += 2;
        p += 2;
      } else {
        while (p < pos + frameSize && bytes[p] !== 0) p++;
        p += 1;
      }
      if (p < pos + frameSize) {
        meta.coverBlob = new Blob([bytes.subarray(p, pos + frameSize)], { type: mime });
      }
    }
    pos += frameSize;
  }
}

function parseMp4Tags(bytes, meta) {
  const decoder = new TextDecoder('utf-8');
  function walkAtoms(start, end) {
    let pos = start;
    while (pos + 8 <= end) {
      const size = readUint32BE(bytes, pos);
      if (size < 8 || pos + size > end) break;
      const type = String.fromCharCode(bytes[pos + 4], bytes[pos + 5], bytes[pos + 6], bytes[pos + 7]);
      if (type === 'moov' || type === 'udta' || type === 'ilst') {
        walkAtoms(pos + 8, pos + size);
      } else if (type === 'meta') {
        walkAtoms(pos + 12, pos + size);
      } else if (type === '\xa9nam' || type === '\xa9ART' || type === '\xa9alb' || type === 'covr') {
        let dpos = pos + 8;
        while (dpos + 16 <= pos + size) {
          const dSize = readUint32BE(bytes, dpos);
          if (dSize < 16 || dpos + dSize > pos + size) break;
          const dType = String.fromCharCode(bytes[dpos + 4], bytes[dpos + 5], bytes[dpos + 6], bytes[dpos + 7]);
          if (dType === 'data') {
            const payload = bytes.subarray(dpos + 16, dpos + dSize);
            if (type === '\xa9nam') meta.title = decoder.decode(payload).trim() || meta.title;
            else if (type === '\xa9ART') meta.artist = decoder.decode(payload).trim() || meta.artist;
            else if (type === '\xa9alb') meta.album = decoder.decode(payload).trim() || meta.album;
            else if (type === 'covr' && !meta.coverBlob) {
              const flag = bytes[dpos + 11];
              const mime = flag === 14 ? 'image/png' : 'image/jpeg';
              meta.coverBlob = new Blob([payload], { type: mime });
            }
          }
          dpos += dSize;
        }
      }
      pos += size;
    }
  }
  walkAtoms(0, bytes.length);
}

function probeAudioDuration(blob) {
  return new Promise((resolve) => {
    const tempUrl = URL.createObjectURL(blob);
    const probe = new Audio();
    const done = (dur) => {
      URL.revokeObjectURL(tempUrl);
      resolve(Number.isFinite(dur) && dur > 0 ? dur : 0);
    };
    probe.addEventListener('loadedmetadata', () => done(probe.duration), { once: true });
    probe.addEventListener('error', () => done(0), { once: true });
    probe.src = tempUrl;
  });
}

// ---------- Synthesized Built-in Demo Track (Playable Immediately) ----------
function synthesizeDemoTrackWav(durationSec = 26) {
  const sampleRate = 22050;
  const numSamples = sampleRate * durationSec;
  const buffer = new ArrayBuffer(44 + numSamples * 2);
  const view = new DataView(buffer);

  const writeStr = (off, str) => {
    for (let i = 0; i < str.length; i++) view.setUint8(off + i, str.charCodeAt(i));
  };

  writeStr(0, 'RIFF');
  view.setUint32(4, 36 + numSamples * 2, true);
  writeStr(8, 'WAVE');
  writeStr(12, 'fmt ');
  view.setUint32(16, 16, true);
  view.setUint16(20, 1, true); // PCM
  view.setUint16(22, 1, true); // Mono
  view.setUint32(24, sampleRate, true);
  view.setUint32(28, sampleRate * 2, true);
  view.setUint16(32, 2, true);
  view.setUint16(34, 16, true);
  writeStr(36, 'data');
  view.setUint32(40, numSamples * 2, true);

  // Warm Hijaz/ambient chord progression + gentle plucked melody
  const chords = [
    [220.0, 277.18, 329.63], // A major / Hijaz feel
    [196.0, 246.94, 293.66], // G
    [174.61, 220.0, 261.63], // F
    [164.81, 207.65, 246.94] // E
  ];
  const melody = [440, 466.16, 554.37, 587.33, 554.37, 466.16, 440, 392];

  for (let i = 0; i < numSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.floor(t / 3.25) % chords.length;
    const chord = chords[chordIdx];

    // Warm pad
    let sample = 0;
    for (const f of chord) {
      sample += Math.sin(2 * Math.PI * f * t) * 0.11;
    }

    // Gentle rhythmic pluck every 0.65s
    const beatPos = t % 0.65;
    const noteIdx = Math.floor(t / 0.65) % melody.length;
    const env = Math.exp(-beatPos * 6.5);
    sample += Math.sin(2 * Math.PI * melody[noteIdx] * t) * env * 0.24;
    sample += Math.sin(2 * Math.PI * (melody[noteIdx] * 0.5) * t) * env * 0.1;

    // Fade in / out
    const fadeIn = Math.min(1, t / 0.8);
    const fadeOut = Math.min(1, (durationSec - t) / 1.2);
    sample *= fadeIn * fadeOut;

    const clamped = Math.max(-1, Math.min(1, sample));
    view.setInt16(44 + i * 2, clamped * 32767, true);
  }

  return new Blob([buffer], { type: 'audio/wav' });
}

const DEMO_LRC = `[00:00.00]في هدوءِ الليلِ يَسري صَدى الأنغامْ
[00:03.20]ينعكسُ الضوءُ فوقَ الزجاجِ كالأحلامْ
[00:06.60]موجةٌ تطفو على أوتارِ السكونْ
[00:10.00]تنسجُ الإيقاعَ في أفقٍ حنونْ
[00:13.50]كلُّ نغمةٍ تُضيءُ المساءْ
[00:16.80]بينَ شَغفِ الصوتِ ونقاءِ الفضاءْ
[00:20.20]أضف ملفاتِك الآنَ وابدأ الرحلةْ
[00:23.40]صدى — عالمُك الصوتيُّ في أبهى حُلّةْ`;

async function seedDemoTrackIfNeeded() {
  const seeded = await db.getMeta('seededDemo', false);
  const existing = await db.getAllTracks();
  if (seeded || existing.length > 0) return;

  const demoId = 'demo_sada_fajr';
  const wavBlob = synthesizeDemoTrackWav(26);
  const art = generateProceduralCover('صدى الفجر', 'فرقة صدى الصوتية');

  const demoTrack = {
    id: demoId,
    title: 'صدى الفجر (مقطوعة تجريبية)',
    artist: 'فرقة صدى الصوتية',
    album: 'أصداء الزجاج',
    folder: 'المقطوعات المدمجة',
    format: 'demo',
    duration: 26,
    audioBlob: wavBlob,
    coverDataUrl: art.dataUrl,
    accentRgb: hexToRgbString(art.accentHex),
    isFavorite: true,
    playCount: 1,
    lastPlayedAt: Date.now(),
    addedAt: Date.now()
  };

  await db.putTrack(demoTrack);
  await db.putLyrics(demoId, DEMO_LRC, parseLrc(DEMO_LRC));
  await db.putPlaylist({
    id: 'pl_favorites_mix',
    name: 'مختارات المساء الهادئ',
    trackIds: [demoId],
    createdAt: Date.now()
  });
  await db.setMeta('queueIds', [demoId]);
  await db.setMeta('currentTrackId', demoId);
  await db.setMeta('seededDemo', true);
}

// ---------- DOM References ----------
const el = {
  backdropImg: document.getElementById('dynamic-backdrop-img'),
  playerBackdropImg: document.getElementById('player-backdrop-img'),
  librarySummary: document.getElementById('library-summary'),
  notifPermBtn: document.getElementById('notif-perm-btn'),
  notifIconSlot: document.getElementById('notif-icon-slot'),
  importAudioBtn: document.getElementById('import-audio-btn'),
  scanDeviceBtn: document.getElementById('scan-device-btn'),
  fileImporter: document.getElementById('file-importer'),
  lrcImporter: document.getElementById('lrc-importer'),
  mainNavbar: document.getElementById('main-navbar'),
  librarySegmented: document.getElementById('library-segmented'),
  libraryDrillBar: document.getElementById('library-drill-bar'),
  drillBackBtn: document.getElementById('drill-back-btn'),
  drillTitle: document.getElementById('drill-title'),
  drillPlayAllBtn: document.getElementById('drill-play-all-btn'),
  libraryContent: document.getElementById('library-content'),
  queueListMain: document.getElementById('queue-list-main'),
  clearQueueBtn: document.getElementById('clear-queue-btn'),
  newPlaylistBtn: document.getElementById('new-playlist-btn'),
  playlistDrillBar: document.getElementById('playlist-drill-bar'),
  playlistBackBtn: document.getElementById('playlist-back-btn'),
  playlistDrillTitle: document.getElementById('playlist-drill-title'),
  playlistPlayAllBtn: document.getElementById('playlist-play-all-btn'),
  playlistsContent: document.getElementById('playlists-content'),
  searchInput: document.getElementById('search-input'),
  searchClearBtn: document.getElementById('search-clear-btn'),
  searchResults: document.getElementById('search-results'),
  miniPlayer: document.getElementById('mini-player'),
  miniControlsStop: document.getElementById('mini-controls-stop'),
  miniProgressFill: document.getElementById('mini-progress-fill'),
  miniCover: document.getElementById('mini-cover'),
  miniTitle: document.getElementById('mini-title'),
  miniArtist: document.getElementById('mini-artist'),
  miniFavBtn: document.getElementById('mini-fav-btn'),
  miniPlayBtn: document.getElementById('mini-play-btn'),
  miniNextBtn: document.getElementById('mini-next-btn'),
  fullPlayer: document.getElementById('full-player'),
  collapsePlayerBtn: document.getElementById('collapse-player-btn'),
  playerFormatBadge: document.getElementById('player-format-badge'),
  playerAlbumTop: document.getElementById('player-album-top'),
  attachLrcBtn: document.getElementById('attach-lrc-btn'),
  playerFavBtn: document.getElementById('player-fav-btn'),
  playerSegmented: document.getElementById('player-segmented'),
  stageCover: document.getElementById('stage-cover'),
  stageLyrics: document.getElementById('stage-lyrics'),
  stageQueue: document.getElementById('stage-queue'),
  artworkFrame: document.getElementById('artwork-frame'),
  fullCoverImg: document.getElementById('full-cover-img'),
  toggleArtShapeBtn: document.getElementById('toggle-art-shape-btn'),
  visualizerCanvas: document.getElementById('visualizer-canvas'),
  lyricsContainer: document.getElementById('lyrics-container'),
  queueListPlayer: document.getElementById('queue-list-player'),
  fullTitle: document.getElementById('full-title'),
  fullArtist: document.getElementById('full-artist'),
  addToPlaylistPlayerBtn: document.getElementById('add-to-playlist-player-btn'),
  seekSlider: document.getElementById('seek-slider'),
  timeCurrent: document.getElementById('time-current'),
  timeDuration: document.getElementById('time-duration'),
  shuffleBtn: document.getElementById('shuffle-btn'),
  prevBtn: document.getElementById('prev-btn'),
  playPauseBtn: document.getElementById('play-pause-btn'),
  nextBtn: document.getElementById('next-btn'),
  repeatBtn: document.getElementById('repeat-btn'),
  speedBtn: document.getElementById('speed-btn'),
  sleepTimerBtn: document.getElementById('sleep-timer-btn'),
  volumeSlider: document.getElementById('volume-slider'),
  modalOverlay: document.getElementById('modal-overlay'),
  modalTitle: document.getElementById('modal-title'),
  modalBody: document.getElementById('modal-body'),
  modalCloseBtn: document.getElementById('modal-close-btn')
};

// ---------- Playback Core ----------
function getCurrentTrack() {
  return state.tracks.find((t) => t.id === state.currentTrackId) || null;
}

async function loadTrackIntoPlayer(track, autoPlay = false) {
  if (!track) return;
  state.currentTrackId = track.id;
  await db.setMeta('currentTrackId', track.id);

  if (!state.queueIds.includes(track.id)) {
    state.queueIds.unshift(track.id);
    await db.setMeta('queueIds', state.queueIds);
  }

  const audioUrl = getTrackAudioUrl(track);
  const coverUrl = getTrackCoverUrl(track);

  audioEl.src = audioUrl;
  audioEl.playbackRate = state.playbackRate;
  audioEl.volume = state.volume;

  // Update backdrops for Liquid Glass refraction
  el.backdropImg.src = coverUrl;
  el.playerBackdropImg.src = coverUrl;
  el.miniCover.src = coverUrl;
  el.fullCoverImg.src = coverUrl;

  const accentRgb = track.accentRgb || (await extractAccentFromImage(coverUrl));
  document.documentElement.style.setProperty('--accent-rgb', accentRgb);
  document.documentElement.style.setProperty('--accent', `rgb(${accentRgb})`);

  // Load lyrics for this track
  const lrcRecord = await db.getLyrics(track.id);
  state.currentLyrics = lrcRecord?.lines || [];
  state.activeLyricIndex = -1;

  updatePlayerChrome();
  renderLyrics();
  renderAllViews();
  syncMediaSession(track, coverUrl);

  if (autoPlay) {
    await playCurrent();
    sendBackgroundNotificationIfHidden(track, coverUrl);
  } else {
    syncAndroidNativeService(track, coverUrl);
  }
}

async function playCurrent() {
  ensureAudioGraph();
  if (!audioEl.src && state.tracks.length > 0) {
    const first = getCurrentTrack() || state.tracks[0];
    await loadTrackIntoPlayer(first, false);
  }
  if (!audioEl.src) return;
  try {
    await audioEl.play();
    state.isPlaying = true;
    const track = getCurrentTrack();
    if (track) {
      await db.recordPlay(track.id);
      const updated = await db.getTrack(track.id);
      if (updated) {
        const idx = state.tracks.findIndex((t) => t.id === updated.id);
        if (idx !== -1) state.tracks[idx] = updated;
      }
    }
    startVisualizer();
  } catch (err) {
    state.isPlaying = false;
    notifyToast('تعذر تشغيل هذا الملف الصوتي', 'alert');
  }
  updatePlayStateUI();
}

function pauseCurrent() {
  audioEl.pause();
  state.isPlaying = false;
  stopVisualizer();
  updatePlayStateUI();
}

async function togglePlayPause() {
  if (state.isPlaying) pauseCurrent();
  else await playCurrent();
}

async function playTrackNow(trackId, newQueueIds = null) {
  if (Array.isArray(newQueueIds) && newQueueIds.length > 0) {
    state.queueIds = [...newQueueIds];
    await db.setMeta('queueIds', state.queueIds);
  }
  const track = state.tracks.find((t) => t.id === trackId);
  if (!track) return;
  await loadTrackIntoPlayer(track, true);
}

async function playNext(fromAutoEnd = false) {
  if (!state.queueIds.length) {
    if (state.tracks.length) state.queueIds = state.tracks.map((t) => t.id);
    else return;
  }
  if (fromAutoEnd && state.repeatMode === 'one') {
    audioEl.currentTime = 0;
    await playCurrent();
    return;
  }

  let nextId = null;
  if (state.shuffle && state.queueIds.length > 1) {
    const candidates = state.queueIds.filter((id) => id !== state.currentTrackId);
    nextId = candidates[Math.floor(Math.random() * candidates.length)];
  } else {
    const idx = state.queueIds.indexOf(state.currentTrackId);
    if (idx + 1 < state.queueIds.length) {
      nextId = state.queueIds[idx + 1];
    } else if (state.repeatMode === 'all' || !fromAutoEnd) {
      nextId = state.queueIds[0];
    }
  }

  if (nextId) {
    const nextTrack = state.tracks.find((t) => t.id === nextId);
    if (nextTrack) await loadTrackIntoPlayer(nextTrack, true);
  } else {
    pauseCurrent();
  }
}

async function playPrevious() {
  if (audioEl.currentTime > 3) {
    audioEl.currentTime = 0;
    updateProgressUI();
    return;
  }
  if (!state.queueIds.length) return;
  const idx = state.queueIds.indexOf(state.currentTrackId);
  const prevIdx = idx > 0 ? idx - 1 : state.queueIds.length - 1;
  const prevTrack = state.tracks.find((t) => t.id === state.queueIds[prevIdx]);
  if (prevTrack) await loadTrackIntoPlayer(prevTrack, true);
}

// ---------- Media Session, Android Native Bridge & Web Notifications ----------
function syncMediaSession(track, coverUrl) {
  if ('mediaSession' in navigator) {
    try {
      navigator.mediaSession.metadata = new MediaMetadata({
        title: track.title,
        artist: track.artist,
        album: track.album,
        artwork: [
          { src: coverUrl, sizes: '192x192', type: 'image/png' },
          { src: coverUrl, sizes: '512x512', type: 'image/png' }
        ]
      });

      navigator.mediaSession.setActionHandler('play', () => playCurrent());
      navigator.mediaSession.setActionHandler('pause', () => pauseCurrent());
      navigator.mediaSession.setActionHandler('nexttrack', () => playNext(false));
      navigator.mediaSession.setActionHandler('previoustrack', () => playPrevious());
      navigator.mediaSession.setActionHandler('seekto', (details) => {
        if (typeof details.seekTime === 'number') {
          audioEl.currentTime = details.seekTime;
          updateProgressUI();
        }
      });
      navigator.mediaSession.setActionHandler('seekbackward', () => {
        audioEl.currentTime = Math.max(0, audioEl.currentTime - 10);
      });
      navigator.mediaSession.setActionHandler('seekforward', () => {
        audioEl.currentTime = Math.min(audioEl.duration || 0, audioEl.currentTime + 10);
      });
    } catch {
      // Ignore on unsupported browsers
    }
  }
  syncAndroidNativeService(track, coverUrl);
}

function syncMediaPosition() {
  if ('mediaSession' in navigator && typeof navigator.mediaSession.setPositionState === 'function') {
    const dur = Number.isFinite(audioEl.duration) && audioEl.duration > 0 ? audioEl.duration : 0;
    const pos = Number.isFinite(audioEl.currentTime) ? Math.min(dur, audioEl.currentTime) : 0;
    if (dur > 0) {
      try {
        navigator.mediaSession.setPositionState({
          duration: dur,
          playbackRate: state.playbackRate,
          position: pos
        });
      } catch {
        // Ignore
      }
    }
  }
}

function syncAndroidNativeService(track, coverUrlOverride = null) {
  if (!window.SadaAndroid || !track) return;
  const coverData = coverUrlOverride || track.coverDataUrl || '';
  const durMs = Math.round((audioEl.duration || track.duration || 0) * 1000);
  const posMs = Math.round((audioEl.currentTime || 0) * 1000);
  try {
    window.SadaAndroid.updatePlaybackState(
      track.title,
      track.artist,
      track.album,
      durMs,
      posMs,
      state.playbackRate,
      state.isPlaying,
      coverData.startsWith('data:') ? coverData : ''
    );
  } catch {
    // Bridge unavailable in standard browser
  }
}

async function requestNotificationPermission(silent = false) {
  if (window.SadaAndroid?.requestNotifications) {
    window.SadaAndroid.requestNotifications();
  }
  if (!('Notification' in window)) {
    if (!silent) notifyToast('تم تفعيل إشعارات شاشة القفل', 'bell');
    return;
  }
  if (Notification.permission === 'granted') {
    if (!silent) notifyToast('إشعارات الخلفية مفعّلة بالفعل', 'bell');
    updateNotifButtonState();
    return;
  }
  try {
    const res = await Notification.requestPermission();
    updateNotifButtonState();
    if (!silent) {
      notifyToast(
        res === 'granted' ? 'تم تفعيل إشعارات التشغيل في الخلفية' : 'تم رفض إذن الإشعارات',
        res === 'granted' ? 'bell' : 'alert'
      );
    }
  } catch {
    // Ignore
  }
}

function sendBackgroundNotificationIfHidden(track, coverUrl) {
  if (!document.hidden) return;
  if (!('Notification' in window) || Notification.permission !== 'granted') return;
  try {
    new Notification(`صدى • ${track.title}`, {
      body: `${track.artist} — ${track.album}`,
      icon: coverUrl,
      tag: 'sada-now-playing',
      silent: true
    });
  } catch {
    // Ignore on WebView environments where ServiceNotification handles it
  }
}

function updateNotifButtonState() {
  const granted = !('Notification' in window) || Notification.permission === 'granted';
  el.notifIconSlot.innerHTML = ICONS.bell;
  el.notifPermBtn.classList.toggle('is-active-toggle', granted);
}

// Native Android lock-screen / notification callbacks
window.__sadaNativeAction = (cmd, seekMs) => {
  if (cmd === 'play') playCurrent();
  else if (cmd === 'pause') pauseCurrent();
  else if (cmd === 'toggle') togglePlayPause();
  else if (cmd === 'next') playNext(false);
  else if (cmd === 'prev') playPrevious();
  else if (cmd === 'seek' && Number.isFinite(seekMs)) {
    audioEl.currentTime = seekMs / 1000;
    updateProgressUI();
  }
};

window.__sadaHandleBack = () => {
  if (!el.modalOverlay.classList.contains('hidden')) {
    closeModal();
    return true;
  }
  if (state.playerOpen) {
    setPlayerOpen(false);
    return true;
  }
  if (state.activeTab === 'library' && state.libraryDrill) {
    state.libraryDrill = null;
    renderLibrary();
    return true;
  }
  if (state.activeTab === 'playlists' && state.playlistDrill) {
    state.playlistDrill = null;
    renderPlaylists();
    return true;
  }
  return false;
};

// ---------- Audio Visualizer ----------
function startVisualizer() {
  if (visualizerRaf) cancelAnimationFrame(visualizerRaf);
  const canvas = el.visualizerCanvas;
  const ctx = canvas.getContext('2d');
  const freqData = analyserNode ? new Uint8Array(analyserNode.frequencyBinCount) : null;

  const draw = () => {
    ctx.clearRect(0, 0, canvas.width, canvas.height);
    if (!state.isPlaying) return;

    if (analyserNode && freqData) {
      analyserNode.getByteFrequencyData(freqData);
    }

    const cx = canvas.width / 2;
    const cy = canvas.height / 2;
    const baseRadius = 136;
    const bars = 40;
    const accentRgb = getComputedStyle(document.documentElement).getPropertyValue('--accent-rgb').trim() || '56, 189, 248';

    for (let i = 0; i < bars; i++) {
      const val = freqData ? freqData[i % freqData.length] / 255 : 0.25 + 0.2 * Math.sin(Date.now() * 0.004 + i);
      const len = 6 + val * 26;
      const angle = (i / bars) * Math.PI * 2;
      const x1 = cx + Math.cos(angle) * baseRadius;
      const y1 = cy + Math.sin(angle) * baseRadius;
      const x2 = cx + Math.cos(angle) * (baseRadius + len);
      const y2 = cy + Math.sin(angle) * (baseRadius + len);

      ctx.strokeStyle = `rgba(${accentRgb}, ${0.24 + val * 0.65})`;
      ctx.lineWidth = 3;
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.stroke();
    }
    visualizerRaf = requestAnimationFrame(draw);
  };
  visualizerRaf = requestAnimationFrame(draw);
}

function stopVisualizer() {
  if (visualizerRaf) cancelAnimationFrame(visualizerRaf);
  visualizerRaf = 0;
  const ctx = el.visualizerCanvas.getContext('2d');
  ctx.clearRect(0, 0, el.visualizerCanvas.width, el.visualizerCanvas.height);
}

// ---------- UI Updates ----------
function updatePlayStateUI() {
  const icon = state.isPlaying ? ICONS.pause : ICONS.play;
  el.miniPlayBtn.innerHTML = icon;
  el.playPauseBtn.innerHTML = icon;
  el.artworkFrame.classList.toggle('is-playing', state.isPlaying);

  if ('mediaSession' in navigator) {
    navigator.mediaSession.playbackState = state.isPlaying ? 'playing' : 'paused';
  }
  const track = getCurrentTrack();
  if (track) syncAndroidNativeService(track);
  renderAllViews();
}

function updatePlayerChrome() {
  const track = getCurrentTrack();
  if (!track) {
    el.miniPlayer.classList.add('hidden');
    return;
  }
  el.miniPlayer.classList.remove('hidden');
  el.miniTitle.textContent = track.title;
  el.miniArtist.textContent = track.artist;
  el.fullTitle.textContent = track.title;
  el.fullArtist.textContent = `${track.artist} • ${track.album}`;
  el.playerAlbumTop.textContent = track.album;
  el.playerFormatBadge.textContent = (track.format || 'AUDIO').toUpperCase();

  const favIcon = track.isFavorite ? ICONS.heartFilled : ICONS.heartOutline;
  el.miniFavBtn.innerHTML = favIcon;
  el.playerFavBtn.innerHTML = favIcon;
  el.miniFavBtn.classList.toggle('is-fav-active', !!track.isFavorite);
  el.playerFavBtn.classList.toggle('is-fav-active', !!track.isFavorite);

  el.miniNextBtn.innerHTML = ICONS.next;
  el.shuffleBtn.innerHTML = ICONS.shuffle;
  el.shuffleBtn.classList.toggle('is-active-toggle', state.shuffle);
  el.repeatBtn.innerHTML = state.repeatMode === 'one' ? ICONS.repeatOne : ICONS.repeat;
  el.repeatBtn.classList.toggle('is-active-toggle', state.repeatMode !== 'off');
  el.speedBtn.textContent = `${state.playbackRate}x`;
  el.speedBtn.classList.toggle('is-active-toggle', state.playbackRate !== 1);

  updatePlayStateUI();
  updateProgressUI();
}

function updateProgressUI() {
  const dur = Number.isFinite(audioEl.duration) && audioEl.duration > 0
    ? audioEl.duration
    : getCurrentTrack()?.duration || 0;
  const cur = Number.isFinite(audioEl.currentTime) ? audioEl.currentTime : 0;
  const pct = dur > 0 ? Math.min(100, (cur / dur) * 100) : 0;

  el.miniProgressFill.style.width = `${pct}%`;
  el.timeCurrent.textContent = formatTime(cur);
  el.timeDuration.textContent = formatTime(dur);

  if (!state.isSeeking) {
    el.seekSlider.value = Math.round(pct * 10);
  }

  // Sync active lyric line
  if (state.currentLyrics.length > 0) {
    const curMs = cur * 1000;
    let activeIdx = -1;
    for (let i = 0; i < state.currentLyrics.length; i++) {
      if (state.currentLyrics[i].timeMs <= curMs) activeIdx = i;
      else break;
    }
    if (activeIdx !== state.activeLyricIndex) {
      state.activeLyricIndex = activeIdx;
      highlightActiveLyric(activeIdx);
    }
  }
}

function highlightActiveLyric(activeIdx) {
  const nodes = el.lyricsContainer.querySelectorAll('.lyric-line');
  nodes.forEach((node, idx) => {
    const active = idx === activeIdx;
    node.classList.toggle('is-active', active);
    if (active && state.playerOpen && state.playerMode === 'lyrics') {
      node.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  });
}

function renderLyrics() {
  if (!state.currentLyrics.length) {
    el.lyricsContainer.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">لا توجد كلمات مرفقة لهذه الأغنية</p>
        <p class="empty-state-sub">يمكنك استيراد ملف .lrc متزامن أو لصق كلمات الأغنية مباشرة</p>
        <lg-button id="inline-attach-lrc-btn" tone="tinted">إرفاق ملف كلمات (.lrc)</lg-button>
      </div>
    `;
    const btn = document.getElementById('inline-attach-lrc-btn');
    btn?.addEventListener('click', openLrcModal);
    return;
  }

  el.lyricsContainer.innerHTML = state.currentLyrics
    .map(
      (line, idx) =>
        `<div class="lyric-line ${idx === state.activeLyricIndex ? 'is-active' : ''}" data-ms="${line.timeMs}">${escapeHtml(line.text)}</div>`
    )
    .join('');

  el.lyricsContainer.querySelectorAll('.lyric-line').forEach((node) => {
    node.addEventListener('click', () => {
      const ms = Number(node.dataset.ms || 0);
      audioEl.currentTime = ms / 1000;
      updateProgressUI();
      if (!state.isPlaying) playCurrent();
    });
  });
}

function setPlayerOpen(open) {
  state.playerOpen = open;
  el.fullPlayer.classList.toggle('is-open', open);
  el.fullPlayer.setAttribute('aria-hidden', String(!open));
  if (open) renderQueue(el.queueListPlayer);
}

// ---------- Track List & Group Rendering ----------
function renderTrackRow(track, contextQueueIds = null) {
  const isCurrent = track.id === state.currentTrackId;
  const coverUrl = getTrackCoverUrl(track);
  const card = document.createElement('div');
  card.className = `track-card ${isCurrent ? 'is-current' : ''}`;
  card.innerHTML = `
    <div class="track-cover-wrap">
      <img class="track-cover" src="${coverUrl}" alt="${escapeHtml(track.title)}" loading="lazy" />
      ${isCurrent && state.isPlaying ? '<div class="track-playing-bars"><span></span><span></span><span></span></div>' : ''}
    </div>
    <div class="track-info">
      <div class="track-title">${escapeHtml(track.title)}</div>
      <div class="track-sub">
        <span class="ext-chip">${escapeHtml(track.format || 'audio')}</span>
        <span>${escapeHtml(track.artist)} • ${escapeHtml(track.album)}</span>
      </div>
    </div>
    <div class="track-actions">
      <span class="track-duration">${formatTime(track.duration)}</span>
      <lg-button class="icon-only-btn row-fav-btn" aria-label="تبديل المفضلة">${track.isFavorite ? ICONS.heartFilled : ICONS.heartOutline}</lg-button>
      <lg-button class="icon-only-btn row-queue-btn" aria-label="إضافة لقائمة الانتظار">${ICONS.plusQueue}</lg-button>
    </div>
  `;

  const favBtn = card.querySelector('.row-fav-btn');
  if (track.isFavorite) favBtn.classList.add('is-fav-active');

  favBtn.addEventListener('click', async (e) => {
    e.stopPropagation();
    await toggleTrackFavorite(track.id);
  });

  card.querySelector('.row-queue-btn').addEventListener('click', async (e) => {
    e.stopPropagation();
    await addTrackToQueue(track.id);
  });

  card.addEventListener('click', () => {
    playTrackNow(track.id, contextQueueIds || state.tracks.map((t) => t.id));
  });

  return card;
}

function renderLibrary() {
  const totalCount = state.tracks.length;
  const favCount = state.tracks.filter((t) => t.isFavorite).length;
  el.librarySummary.textContent = `${totalCount} مقطوعة • ${favCount} مفضلة`;

  const container = el.libraryContent;
  container.innerHTML = '';

  if (!totalCount) {
    el.libraryDrillBar.classList.add('hidden');
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">مكتبتك الصوتية فارغة</p>
        <p class="empty-state-sub">استورد ملفات .opus أو .mp3 أو .flac مع ملفات الكلمات .lrc</p>
        <lg-button id="empty-import-btn" tone="tinted">استيراد ملفات الآن</lg-button>
      </div>
    `;
    document.getElementById('empty-import-btn')?.addEventListener('click', () => el.fileImporter.click());
    return;
  }

  // Handle drill-down inside album/artist/folder
  if (state.libraryDrill) {
    const { type, value } = state.libraryDrill;
    const filtered = state.tracks.filter((t) => t[type] === value);
    el.libraryDrillBar.classList.remove('hidden');
    el.drillTitle.textContent = `${value} (${filtered.length})`;
    el.drillPlayAllBtn.onclick = () => {
      if (filtered.length) playTrackNow(filtered[0].id, filtered.map((t) => t.id));
    };
    const ids = filtered.map((t) => t.id);
    filtered.forEach((t) => container.appendChild(renderTrackRow(t, ids)));
    return;
  }

  el.libraryDrillBar.classList.add('hidden');

  if (state.libraryFilter === 'all') {
    const ids = state.tracks.map((t) => t.id);
    state.tracks.forEach((t) => container.appendChild(renderTrackRow(t, ids)));
    return;
  }

  if (state.libraryFilter === 'favorites') {
    const favs = state.tracks.filter((t) => t.isFavorite);
    if (!favs.length) {
      container.innerHTML = `
        <div class="empty-state">
          <p class="empty-state-title">لا توجد أغاني في المفضلة بعد</p>
          <p class="empty-state-sub">اضغط على أيقونة القلب بجانب أي أغنية لإضافتها هنا</p>
        </div>
      `;
      return;
    }
    const ids = favs.map((t) => t.id);
    favs.forEach((t) => container.appendChild(renderTrackRow(t, ids)));
    return;
  }

  // Group by album | artist | folder
  const field = state.libraryFilter === 'albums' ? 'album' : state.libraryFilter === 'artists' ? 'artist' : 'folder';
  const groups = new Map();
  for (const t of state.tracks) {
    const key = t[field] || 'غير مصنف';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(t);
  }

  const grid = document.createElement('div');
  grid.className = 'cards-grid';
  for (const [name, list] of groups.entries()) {
    const card = document.createElement('div');
    card.className = 'group-card';
    card.innerHTML = `
      <img class="group-art" src="${getTrackCoverUrl(list[0])}" alt="${escapeHtml(name)}" loading="lazy" />
      <div class="group-name">${escapeHtml(name)}</div>
      <div class="group-meta">${list.length} مقطع صوتي</div>
    `;
    card.addEventListener('click', () => {
      state.libraryDrill = { type: field, value: name };
      renderLibrary();
    });
    grid.appendChild(card);
  }
  container.appendChild(grid);
}

// ---------- SortableJS Drag-and-Drop Controller with Haptics ----------
const sortableInstances = new WeakMap();

function initSortableList(container, onReorder) {
  const prev = sortableInstances.get(container);
  if (prev && typeof prev.destroy === 'function') {
    prev.destroy();
    sortableInstances.delete(container);
  }
  if (typeof window.Sortable !== 'function') return;

  const instance = window.Sortable.create(container, {
    handle: '.drag-handle',
    animation: 180,
    touchStartThreshold: 4,
    ghostClass: 'sortable-ghost',
    chosenClass: 'sortable-chosen',
    dragClass: 'sortable-drag',
    onStart: () => {
      triggerHaptic('start');
    },
    onEnd: async (evt) => {
      triggerHaptic('end');
      if (evt.oldIndex != null && evt.newIndex != null && evt.oldIndex !== evt.newIndex) {
        await onReorder(evt.oldIndex, evt.newIndex);
      }
    }
  });
  sortableInstances.set(container, instance);
}

// ---------- Playing Queue with SortableJS Reordering ----------
function renderQueue(container) {
  const prevSortable = sortableInstances.get(container);
  if (prevSortable && typeof prevSortable.destroy === 'function') {
    prevSortable.destroy();
    sortableInstances.delete(container);
  }
  container.innerHTML = '';
  const validTracks = state.queueIds
    .map((id) => state.tracks.find((t) => t.id === id))
    .filter(Boolean);

  if (!validTracks.length) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">قائمة الانتظار فارغة</p>
        <p class="empty-state-sub">أضف أغاني من المكتبة أو ابدأ تشغيل أي مقطوعة</p>
      </div>
    `;
    return;
  }

  validTracks.forEach((track, index) => {
    const isCurrent = track.id === state.currentTrackId;
    const item = document.createElement('div');
    item.className = `queue-item ${isCurrent ? 'is-current' : ''}`;
    item.dataset.id = track.id;
    item.innerHTML = `
      <span class="drag-handle" title="اسحب لإعادة الترتيب" aria-label="سحب لإعادة الترتيب">${ICONS.drag}</span>
      <img class="mini-cover" src="${getTrackCoverUrl(track)}" alt="" />
      <div class="track-info">
        <div class="track-title">${escapeHtml(track.title)}</div>
        <div class="track-sub">${escapeHtml(track.artist)}</div>
      </div>
      <lg-button class="icon-only-btn queue-remove-btn" aria-label="إزالة من الانتظار">${ICONS.trash}</lg-button>
    `;

    item.addEventListener('click', (e) => {
      if (e.target.closest('.drag-handle') || e.target.closest('.queue-remove-btn')) return;
      playTrackNow(track.id, state.queueIds);
    });

    item.querySelector('.queue-remove-btn').addEventListener('click', async (e) => {
      e.stopPropagation();
      const idx = state.queueIds.indexOf(track.id);
      if (idx !== -1) state.queueIds.splice(idx, 1);
      await db.setMeta('queueIds', state.queueIds);
      renderQueue(el.queueListMain);
      renderQueue(el.queueListPlayer);
      notifyToast('تمت الإزالة من قائمة الانتظار', 'info');
    });

    container.appendChild(item);
  });

  initSortableList(container, async (oldIndex, newIndex) => {
    const [moved] = state.queueIds.splice(oldIndex, 1);
    state.queueIds.splice(newIndex, 0, moved);
    await db.setMeta('queueIds', state.queueIds);
    if (container !== el.queueListMain) renderQueue(el.queueListMain);
    if (container !== el.queueListPlayer) renderQueue(el.queueListPlayer);
    notifyToast('تم تحديث ترتيب قائمة الانتظار', 'check');
  });
}

// ---------- Playlists with SortableJS Reordering ----------
function renderPlaylists() {
  renderQueue(el.queueListMain);
  const container = el.playlistsContent;
  container.innerHTML = '';

  if (state.playlistDrill) {
    const pl = state.playlists.find((p) => p.id === state.playlistDrill);
    if (!pl) {
      state.playlistDrill = null;
      renderPlaylists();
      return;
    }
    el.playlistDrillBar.classList.remove('hidden');
    el.playlistDrillTitle.textContent = `${pl.name} (${pl.trackIds.length})`;
    el.playlistPlayAllBtn.onclick = () => {
      if (pl.trackIds.length) playTrackNow(pl.trackIds[0], pl.trackIds);
    };

    const addMoreBtn = document.createElement('lg-button');
    addMoreBtn.setAttribute('tone', 'tinted');
    addMoreBtn.textContent = '+ إضافة أغاني إلى القائمة';
    addMoreBtn.addEventListener('click', () => openAddTracksToPlaylistModal(pl));
    container.appendChild(addMoreBtn);

    const tracks = pl.trackIds
      .map((id) => state.tracks.find((t) => t.id === id))
      .filter(Boolean);

    if (!tracks.length) {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.innerHTML = `<p class="empty-state-title">القائمة فارغة</p><p class="empty-state-sub">أضف مقاطع صوتية من مكتبتك لتشغيلها معاً</p>`;
      container.appendChild(empty);
      return;
    }

    const hint = document.createElement('p');
    hint.className = 'section-hint';
    hint.textContent = 'اسحب من مقبض الترتيب لتغيير ترتيب الأغاني داخل القائمة';
    container.appendChild(hint);

    const sortableWrap = document.createElement('div');
    sortableWrap.className = 'playlist-sortable-wrap';

    tracks.forEach((track) => {
      const row = renderTrackRow(track, pl.trackIds);
      row.classList.add('playlist-track-card');
      row.dataset.id = track.id;

      const handle = document.createElement('span');
      handle.className = 'drag-handle';
      handle.title = 'اسحب لإعادة الترتيب';
      handle.setAttribute('aria-label', 'سحب لإعادة الترتيب');
      handle.innerHTML = ICONS.drag;
      handle.addEventListener('click', (e) => e.stopPropagation());
      row.prepend(handle);

      const rmBtn = document.createElement('lg-button');
      rmBtn.className = 'icon-only-btn';
      rmBtn.setAttribute('aria-label', 'حذف من القائمة');
      rmBtn.innerHTML = ICONS.trash;
      rmBtn.addEventListener('click', async (e) => {
        e.stopPropagation();
        const removeIdx = pl.trackIds.indexOf(track.id);
        if (removeIdx !== -1) pl.trackIds.splice(removeIdx, 1);
        await db.putPlaylist(pl);
        renderPlaylists();
        notifyToast('تمت إزالة الأغنية من القائمة', 'info');
      });
      row.querySelector('.track-actions').appendChild(rmBtn);
      sortableWrap.appendChild(row);
    });

    container.appendChild(sortableWrap);

    initSortableList(sortableWrap, async (oldIndex, newIndex) => {
      const [moved] = pl.trackIds.splice(oldIndex, 1);
      pl.trackIds.splice(newIndex, 0, moved);
      await db.putPlaylist(pl);
      notifyToast('تم حفظ ترتيب القائمة', 'check');
    });
    return;
  }

  el.playlistDrillBar.classList.add('hidden');

  if (!state.playlists.length) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">لا توجد قوائم تشغيل مخصصة</p>
        <p class="empty-state-sub">أنشئ قائمة جديدة لتجميع أغانيك المفضلة</p>
      </div>
    `;
    return;
  }

  state.playlists.forEach((pl) => {
    const card = document.createElement('div');
    card.className = 'playlist-card';
    card.innerHTML = `
      <div class="brand-cluster">
        <div class="playlist-badge-art">${ICONS.playlist}</div>
        <div class="track-info">
          <div class="track-title">${escapeHtml(pl.name)}</div>
          <div class="track-sub">${pl.trackIds.length} أغنية</div>
        </div>
      </div>
      <div class="track-actions">
        <lg-button class="icon-only-btn pl-delete-btn" aria-label="حذف القائمة">${ICONS.trash}</lg-button>
      </div>
    `;
    card.querySelector('.pl-delete-btn').addEventListener('click', async (e) => {
      e.stopPropagation();
      await db.deletePlaylist(pl.id);
      state.playlists = await db.getAllPlaylists();
      renderPlaylists();
      notifyToast('تم حذف قائمة التشغيل', 'info');
    });
    card.addEventListener('click', () => {
      state.playlistDrill = pl.id;
      renderPlaylists();
    });
    container.appendChild(card);
  });
}

// ---------- Instant Search ----------
function renderSearch() {
  const q = state.searchQuery.trim().toLowerCase();
  el.searchClearBtn.classList.toggle('hidden', q.length === 0);
  const container = el.searchResults;
  container.innerHTML = '';

  const matches = !q
    ? state.tracks.slice(0, 8)
    : state.tracks.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q) ||
          (t.folder || '').toLowerCase().includes(q)
      );

  if (!matches.length) {
    container.innerHTML = `
      <div class="empty-state">
        <p class="empty-state-title">لم يتم العثور على نتائج مطابقة</p>
        <p class="empty-state-sub">جرّب البحث باسم الفنان أو الألبوم أو صيغة الملف</p>
      </div>
    `;
    return;
  }

  const label = document.createElement('p');
  label.className = 'section-hint';
  label.textContent = q ? `نتائج البحث (${matches.length})` : 'المقترحة من مكتبتك';
  container.appendChild(label);

  const ids = matches.map((t) => t.id);
  matches.forEach((t) => container.appendChild(renderTrackRow(t, ids)));
}

function renderAllViews() {
  renderLibrary();
  renderPlaylists();
  renderSearch();
  if (state.playerOpen) renderQueue(el.queueListPlayer);
}

// ---------- Actions & Modals ----------
async function toggleTrackFavorite(trackId) {
  const updated = await db.toggleFavorite(trackId);
  if (!updated) return;
  const idx = state.tracks.findIndex((t) => t.id === trackId);
  if (idx !== -1) state.tracks[idx] = updated;
  if (trackId === state.currentTrackId) updatePlayerChrome();
  renderAllViews();
  notifyToast(updated.isFavorite ? 'تمت الإضافة للمفضلة' : 'تمت الإزالة من المفضلة', 'check');
}

async function addTrackToQueue(trackId) {
  if (!state.queueIds.includes(trackId)) {
    state.queueIds.push(trackId);
    await db.setMeta('queueIds', state.queueIds);
    renderQueue(el.queueListMain);
    if (state.playerOpen) renderQueue(el.queueListPlayer);
    notifyToast('تمت الإضافة لقائمة الانتظار', 'check');
  } else {
    notifyToast('المقطوعة موجودة بالفعل في الانتظار', 'info');
  }
}

function openModal(title, renderBodyFn) {
  el.modalTitle.textContent = title;
  el.modalBody.innerHTML = '';
  renderBodyFn(el.modalBody);
  el.modalOverlay.classList.remove('hidden');
}

function closeModal() {
  el.modalOverlay.classList.add('hidden');
}

function openCreatePlaylistModal(preselectTrackId = null) {
  openModal('إنشاء قائمة تشغيل جديدة', (body) => {
    body.innerHTML = `
      <input id="new-pl-name-input" type="text" class="glass-field" placeholder="اسم قائمة التشغيل (مثال: موسيقى التركيز)" />
      <div class="modal-actions">
        <lg-button id="cancel-pl-btn">إلغاء</lg-button>
        <lg-button id="save-pl-btn" tone="tinted">إنشاء</lg-button>
      </div>
    `;
    const input = document.getElementById('new-pl-name-input');
    input.focus();
    document.getElementById('cancel-pl-btn').addEventListener('click', closeModal);
    document.getElementById('save-pl-btn').addEventListener('click', async () => {
      const name = input.value.trim();
      if (!name) return;
      const playlist = {
        id: `pl_${Date.now()}`,
        name,
        trackIds: preselectTrackId ? [preselectTrackId] : [],
        createdAt: Date.now()
      };
      await db.putPlaylist(playlist);
      state.playlists = await db.getAllPlaylists();
      closeModal();
      renderPlaylists();
      notifyToast('تم إنشاء قائمة التشغيل', 'check');
    });
  });
}

function openAddToPlaylistModalForTrack(trackId) {
  if (!trackId) return;
  openModal('إضافة إلى قائمة تشغيل', (body) => {
    if (!state.playlists.length) {
      body.innerHTML = `<p class="section-hint">لا توجد قوائم بعد. أنشئ قائمة جديدة الآن:</p>`;
    } else {
      state.playlists.forEach((pl) => {
        const btn = document.createElement('lg-button');
        btn.textContent = `${pl.name} (${pl.trackIds.length})`;
        btn.addEventListener('click', async () => {
          if (!pl.trackIds.includes(trackId)) {
            pl.trackIds.push(trackId);
            await db.putPlaylist(pl);
            state.playlists = await db.getAllPlaylists();
            renderPlaylists();
            notifyToast(`تمت الإضافة إلى "${pl.name}"`, 'check');
          } else {
            notifyToast('الأغنية موجودة مسبقاً في هذه القائمة', 'info');
          }
          closeModal();
        });
        body.appendChild(btn);
      });
    }
    const createBtn = document.createElement('lg-button');
    createBtn.setAttribute('tone', 'tinted');
    createBtn.textContent = '+ إنشاء قائمة جديدة بهذه الأغنية';
    createBtn.addEventListener('click', () => openCreatePlaylistModal(trackId));
    body.appendChild(createBtn);
  });
}

function openAddTracksToPlaylistModal(playlist) {
  openModal(`إضافة أغاني إلى ${playlist.name}`, (body) => {
    const available = state.tracks.filter((t) => !playlist.trackIds.includes(t.id));
    if (!available.length) {
      body.innerHTML = `<p class="section-hint">جميع أغاني المكتبة مضافة بالفعل في هذه القائمة.</p>`;
      return;
    }
    available.forEach((t) => {
      const btn = document.createElement('lg-button');
      btn.textContent = `${t.title} — ${t.artist}`;
      btn.addEventListener('click', async () => {
        playlist.trackIds.push(t.id);
        await db.putPlaylist(playlist);
        state.playlists = await db.getAllPlaylists();
        closeModal();
        renderPlaylists();
        notifyToast('تمت إضافة الأغنية للقائمة', 'check');
      });
      body.appendChild(btn);
    });
  });
}

function openLrcModal() {
  const track = getCurrentTrack();
  if (!track) return;
  openModal(`كلمات: ${track.title}`, async (body) => {
    const existing = await db.getLyrics(track.id);
    body.innerHTML = `
      <lg-button id="pick-lrc-file-btn" tone="tinted">استيراد ملف .lrc من الجهاز</lg-button>
      <textarea id="lrc-textarea" class="glass-field glass-textarea" placeholder="[00:05.00] الصق كلمات الأغنية المتزامنة هنا...">${escapeHtml(existing?.rawLrc || '')}</textarea>
      <div class="modal-actions">
        <lg-button id="cancel-lrc-btn">إلغاء</lg-button>
        <lg-button id="save-lrc-btn" tone="tinted">حفظ الكلمات</lg-button>
      </div>
    `;
    document.getElementById('pick-lrc-file-btn').addEventListener('click', () => el.lrcImporter.click());
    document.getElementById('cancel-lrc-btn').addEventListener('click', closeModal);
    document.getElementById('save-lrc-btn').addEventListener('click', async () => {
      const raw = document.getElementById('lrc-textarea').value.trim();
      const lines = parseLrc(raw);
      await db.putLyrics(track.id, raw, lines);
      state.currentLyrics = lines;
      state.activeLyricIndex = -1;
      renderLyrics();
      closeModal();
      notifyToast('تم حفظ الكلمات بنجاح', 'check');
    });
  });
}

// ---------- File Importer (.opus, .mp3, .m4a, .wav, .ogg, .flac, .lrc) ----------
async function handleImportedFiles(fileList) {
  const files = [...(fileList || [])];
  if (!files.length) return;

  const lrcMap = new Map();
  const audioFiles = [];

  for (const f of files) {
    const ext = getFileExtension(f.name);
    if (ext === 'lrc') {
      lrcMap.set(stripExtension(f.name).toLowerCase(), await f.text());
    } else if (
      ['opus', 'ogg', 'mp3', 'm4a', 'wav', 'flac', 'aac', 'webm'].includes(ext) ||
      f.type.startsWith('audio/')
    ) {
      audioFiles.push(f);
    }
  }

  let importedCount = 0;
  let lastTrack = null;

  for (const file of audioFiles) {
    const ext = getFileExtension(file.name);
    const mime = normalizeAudioMime(file);
    const audioBlob = new Blob([await file.arrayBuffer()], { type: mime });
    const meta = await parseAudioMetadata(file);
    const duration = await probeAudioDuration(audioBlob);

    let coverDataUrl = null;
    let accentRgb = '56, 189, 248';
    if (meta.coverBlob) {
      coverDataUrl = await blobToDataUrl(meta.coverBlob);
      accentRgb = await extractAccentFromImage(coverDataUrl);
    } else {
      const generated = generateProceduralCover(meta.title, meta.artist);
      coverDataUrl = generated.dataUrl;
      accentRgb = hexToRgbString(generated.accentHex);
    }

    const folderPath = file.webkitRelativePath
      ? file.webkitRelativePath.split('/').slice(0, -1).join('/') || 'المستوردة'
      : `ملفات ${ext.toUpperCase()}`;

    const trackId = `trk_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`;
    const track = {
      id: trackId,
      title: meta.title,
      artist: meta.artist,
      album: meta.album,
      folder: folderPath,
      format: ext,
      duration,
      audioBlob,
      coverDataUrl,
      accentRgb,
      isFavorite: false,
      playCount: 0,
      lastPlayedAt: 0,
      addedAt: Date.now()
    };

    await db.putTrack(track);

    const stem = stripExtension(file.name).toLowerCase();
    const lrcText = lrcMap.get(stem) || meta.lyrics || '';
    if (lrcText) {
      await db.putLyrics(trackId, lrcText, parseLrc(lrcText));
    }

    state.queueIds.push(trackId);
    lastTrack = track;
    importedCount++;
  }

  // Match standalone .lrc files to existing tracks if uploaded separately
  if (audioFiles.length === 0 && lrcMap.size > 0) {
    let matchedLrc = 0;
    for (const [stem, raw] of lrcMap.entries()) {
      const target = state.tracks.find((t) => t.title.toLowerCase().includes(stem));
      if (target) {
        await db.putLyrics(target.id, raw, parseLrc(raw));
        matchedLrc++;
      }
    }
    if (matchedLrc > 0) notifyToast(`تم ربط ${matchedLrc} ملف كلمات`, 'check');
  }

  if (importedCount > 0) {
    await db.setMeta('queueIds', state.queueIds);
    state.tracks = await db.getAllTracks();
    renderAllViews();
    if (!state.currentTrackId && lastTrack) {
      await loadTrackIntoPlayer(lastTrack, false);
    }
    notifyToast(`تم استيراد ${importedCount} ملف صوتي بنجاح`, 'check');
  }
}

function blobToDataUrl(blob) {
  return new Promise((resolve) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => resolve(null);
    reader.readAsDataURL(blob);
  });
}

// ---------- Device Audio Scanner & Bridge Callback (Android) ----------
let pendingDeviceScan = false;
let manualScanRequested = false;

window.onDeviceAudioScanned = async (jsonList) => {
  let list = [];
  if (Array.isArray(jsonList)) {
    list = jsonList;
  } else if (typeof jsonList === 'string') {
    try {
      list = JSON.parse(jsonList);
    } catch {
      list = [];
    }
  }

  if (!Array.isArray(list) || !list.length) {
    if (manualScanRequested) {
      manualScanRequested = false;
      notifyToast('لم يتم العثور على ملفات صوتية (5 ثوانٍ فأكثر) على الجهاز', 'info');
    }
    return;
  }

  const existingById = new Set(state.tracks.map((t) => t.id));
  const existingByUri = new Set(state.tracks.map((t) => t.contentUri).filter(Boolean));
  let added = 0;

  for (const item of list) {
    if (!item || !item.contentUri) continue;
    const trackId = String(item.id || `dev_${hashString(item.contentUri)}`);
    if (existingById.has(trackId) || existingByUri.has(item.contentUri)) continue;

    const ext = item.format || getFileExtension(item.title || item.contentUri);
    const generated = generateProceduralCover(item.title || 'مقطوعة صوتية', item.artist || 'فنان');
    const streamUrl =
      item.streamUrl ||
      `https://local-audio/stream?uri=${encodeURIComponent(item.contentUri)}&ext=${encodeURIComponent(ext)}`;
    const artUrl =
      item.artUrl ||
      `https://local-audio/art?uri=${encodeURIComponent(item.contentUri)}`;

    const track = {
      id: trackId,
      contentUri: item.contentUri,
      title: item.title || 'مقطوعة صوتية',
      artist: item.artist || 'فنان غير معروف',
      album: item.album || 'صوتيات الجهاز',
      folder: item.folder || 'ذاكرة الجهاز',
      format: ext,
      duration: Number(item.duration) || 0,
      streamUrl,
      artUrl,
      coverDataUrl: generated.dataUrl,
      accentRgb: hexToRgbString(generated.accentHex),
      isFavorite: false,
      playCount: 0,
      lastPlayedAt: 0,
      addedAt: Date.now()
    };

    await db.putTrack(track);
    existingById.add(trackId);
    existingByUri.add(item.contentUri);
    if (!state.queueIds.includes(trackId)) {
      state.queueIds.push(trackId);
    }
    added++;
  }

  if (added > 0) {
    await db.setMeta('queueIds', state.queueIds);
    state.tracks = await db.getAllTracks();
    renderAllViews();
    if (!state.currentTrackId && state.tracks.length > 0) {
      await loadTrackIntoPlayer(state.tracks[0], false);
    }
    notifyToast(`تم العثور على ${list.length} ملف صوتي وإضافة ${added} إلى المكتبة`, 'check');
  } else if (manualScanRequested) {
    notifyToast(`تم فحص ${list.length} ملف صوتي — جميعها موجودة بالمكتبة`, 'info');
  }
  manualScanRequested = false;
};

async function scanDeviceAudioTracks() {
  if (!window.SadaAndroid?.scanDeviceAudio) {
    el.fileImporter.click();
    return;
  }

  manualScanRequested = true;
  if (window.SadaAndroid.hasAudioPermission && !window.SadaAndroid.hasAudioPermission()) {
    pendingDeviceScan = true;
    window.SadaAndroid.requestPermissions();
    notifyToast('يرجى السماح بصلاحية الوصول للصوتيات', 'info');
    return;
  }

  notifyToast('جارٍ مسح ملفات الصوت (.opus / .mp3)...', 'info');
  try {
    window.SadaAndroid.scanDeviceAudio();
  } catch {
    manualScanRequested = false;
    notifyToast('تعذر مسح صوتيات الجهاز', 'alert');
  }
}

window.__sadaOnPermissionsUpdated = (granted) => {
  if (granted) {
    pendingDeviceScan = false;
    if (window.SadaAndroid?.scanDeviceAudio) {
      manualScanRequested = true;
      window.SadaAndroid.scanDeviceAudio();
    }
  }
};

// ---------- Sleep Timer (15, 30, 60 min + 5s Fade-Out) ----------
function applyEffectiveVolume(vol) {
  const clamped = Math.max(0, Math.min(1, vol));
  audioEl.volume = clamped;
  if (gainNode) gainNode.gain.value = clamped;
}

function updateSleepTimerButtonUI() {
  if (!el.sleepTimerBtn) return;
  const { endTime } = state.sleepTimer;
  if (endTime > Date.now()) {
    const remSec = Math.max(0, Math.ceil((endTime - Date.now()) / 1000));
    el.sleepTimerBtn.innerHTML = `<span class="btn-inner">${ICONS.moon}<span class="tabular-time">${formatTime(remSec)}</span></span>`;
    el.sleepTimerBtn.classList.add('is-active-toggle');
  } else {
    el.sleepTimerBtn.innerHTML = `<span class="btn-inner">${ICONS.moon}</span>`;
    el.sleepTimerBtn.classList.remove('is-active-toggle');
  }
}

function tickSleepTimer() {
  const { endTime } = state.sleepTimer;
  if (!endTime) return;

  const remainingMs = endTime - Date.now();
  if (remainingMs <= 0) {
    clearInterval(state.sleepTimer.intervalId);
    state.sleepTimer.intervalId = null;
    state.sleepTimer.endTime = 0;
    state.sleepTimer.durationMinutes = 0;
    if (state.isPlaying) {
      pauseCurrent();
    }
    applyEffectiveVolume(state.volume);
    updateSleepTimerButtonUI();
    notifyToast('انتهى مؤقت النوم وتم إيقاف التشغيل', 'bell');
    return;
  }

  // Gradual 5-second audio fade-out before pausing
  if (remainingMs <= 5000 && state.isPlaying) {
    const factor = Math.max(0, remainingMs / 5000);
    applyEffectiveVolume(state.volume * factor);
  }
  updateSleepTimerButtonUI();
}

function startSleepTimer(minutes) {
  if (state.sleepTimer.intervalId) {
    clearInterval(state.sleepTimer.intervalId);
  }
  state.sleepTimer.durationMinutes = minutes;
  state.sleepTimer.endTime = Date.now() + minutes * 60 * 1000;
  applyEffectiveVolume(state.volume);
  state.sleepTimer.intervalId = setInterval(tickSleepTimer, 250);
  updateSleepTimerButtonUI();
  notifyToast(`تم ضبط مؤقت النوم على ${minutes} دقيقة`, 'check');
}

function cancelSleepTimer(silent = false) {
  if (state.sleepTimer.intervalId) {
    clearInterval(state.sleepTimer.intervalId);
  }
  state.sleepTimer.intervalId = null;
  state.sleepTimer.endTime = 0;
  state.sleepTimer.durationMinutes = 0;
  applyEffectiveVolume(state.volume);
  updateSleepTimerButtonUI();
  if (!silent) notifyToast('تم إلغاء مؤقت النوم', 'info');
}

function openSleepTimerModal() {
  openModal('مؤقت النوم التلقائي', (body) => {
    const active = state.sleepTimer.endTime > Date.now();
    const remSec = active ? Math.max(0, Math.ceil((state.sleepTimer.endTime - Date.now()) / 1000)) : 0;

    body.innerHTML = `
      <p class="sleep-timer-status">
        ${active ? `الوقت المتبقي: ${formatTime(remSec)} • يتلاشى الصوت تلقائياً في آخر 5 ثوانٍ` : 'اختر المدة لإيقاف التشغيل مع تلاشي الصوت تدريجياً'}
      </p>
      <div class="sleep-timer-grid">
        <lg-button data-mins="15" ${state.sleepTimer.durationMinutes === 15 && active ? 'tone="tinted"' : ''}>15 دقيقة</lg-button>
        <lg-button data-mins="30" ${state.sleepTimer.durationMinutes === 30 && active ? 'tone="tinted"' : ''}>30 دقيقة</lg-button>
        <lg-button data-mins="60" ${state.sleepTimer.durationMinutes === 60 && active ? 'tone="tinted"' : ''}>60 دقيقة</lg-button>
      </div>
      ${active ? '<lg-button id="cancel-sleep-timer-btn">إيقاف المؤقت الحالي</lg-button>' : ''}
    `;

    body.querySelectorAll('lg-button[data-mins]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const mins = Number(btn.dataset.mins);
        startSleepTimer(mins);
        closeModal();
      });
    });

    document.getElementById('cancel-sleep-timer-btn')?.addEventListener('click', () => {
      cancelSleepTimer(false);
      closeModal();
    });
  });
}

// ---------- Smooth Liquid Glass Tab Fade Transition ----------
let tabTransitionTimer = null;

function switchTab(targetTab, navButtons, clickedIdx) {
  if (state.activeTab === targetTab) return;
  const prevView = document.getElementById(`view-${state.activeTab}`);
  const nextView = document.getElementById(`view-${targetTab}`);
  if (!nextView) return;

  state.activeTab = targetTab;
  navButtons.forEach((b) => b.removeAttribute('aria-current'));
  navButtons[clickedIdx]?.setAttribute('aria-current', 'page');
  if (typeof el.mainNavbar.setCurrent === 'function') {
    el.mainNavbar.setCurrent(clickedIdx);
  }

  if (tabTransitionTimer) {
    clearTimeout(tabTransitionTimer);
    tabTransitionTimer = null;
  }

  document.querySelectorAll('.tab-view').forEach((v) => {
    if (v !== prevView && v !== nextView) {
      v.classList.remove('active', 'is-entering', 'is-leaving');
    }
  });

  if (prevView) {
    prevView.classList.remove('active', 'is-entering');
    prevView.classList.add('is-leaving');
  }

  tabTransitionTimer = setTimeout(() => {
    if (prevView) {
      prevView.classList.remove('is-leaving');
    }
    nextView.classList.add('is-entering');
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        nextView.classList.remove('is-entering');
        nextView.classList.add('active');
      });
    });
    tabTransitionTimer = null;
  }, 160);
}

// ---------- Event Wiring & Initialization ----------
function setupEventListeners() {
  updateSleepTimerButtonUI();

  // Bottom <lg-navbar> navigation with Liquid Glass Fade Transition
  const navButtons = [...el.mainNavbar.querySelectorAll('button[data-tab]')];
  navButtons.forEach((btn, idx) => {
    btn.addEventListener('click', () => {
      switchTab(btn.dataset.tab, navButtons, idx);
    });
  });

  // Library <lg-segmented>
  el.librarySegmented.addEventListener('change', (e) => {
    state.libraryFilter = e.detail?.value || el.librarySegmented.value || 'all';
    state.libraryDrill = null;
    renderLibrary();
  });

  el.drillBackBtn.addEventListener('click', () => {
    state.libraryDrill = null;
    renderLibrary();
  });

  el.playlistBackBtn.addEventListener('click', () => {
    state.playlistDrill = null;
    renderPlaylists();
  });

  // Search
  el.searchInput.addEventListener('input', (e) => {
    state.searchQuery = e.target.value;
    renderSearch();
  });
  el.searchClearBtn.addEventListener('click', () => {
    state.searchQuery = '';
    el.searchInput.value = '';
    renderSearch();
  });

  // Import & Device Scan buttons
  el.importAudioBtn.addEventListener('click', () => el.fileImporter.click());
  el.scanDeviceBtn?.addEventListener('click', () => scanDeviceAudioTracks());
  el.fileImporter.addEventListener('change', async (e) => {
    await handleImportedFiles(e.target.files);
    el.fileImporter.value = '';
  });

  el.lrcImporter.addEventListener('change', async (e) => {
    const file = e.target.files?.[0];
    const track = getCurrentTrack();
    if (file && track) {
      const raw = await file.text();
      const lines = parseLrc(raw);
      await db.putLyrics(track.id, raw, lines);
      state.currentLyrics = lines;
      state.activeLyricIndex = -1;
      renderLyrics();
      closeModal();
      notifyToast('تم تحميل كلمات الأغنية المتزامنة', 'check');
    }
    el.lrcImporter.value = '';
  });

  // Notifications
  el.notifPermBtn.addEventListener('click', () => requestNotificationPermission(false));

  // Mini Player & Full-Screen Player Transitions
  el.miniPlayer.addEventListener('click', (e) => {
    if (e.target.closest('#mini-controls-stop')) return;
    setPlayerOpen(true);
  });
  el.collapsePlayerBtn.addEventListener('click', () => setPlayerOpen(false));

  // Transport controls
  el.miniPlayBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    togglePlayPause();
  });
  el.miniNextBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    playNext(false);
  });
  el.miniFavBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.currentTrackId) toggleTrackFavorite(state.currentTrackId);
  });

  el.playPauseBtn.addEventListener('click', togglePlayPause);
  el.nextBtn.addEventListener('click', () => playNext(false));
  el.prevBtn.addEventListener('click', playPrevious);
  el.playerFavBtn.addEventListener('click', () => {
    if (state.currentTrackId) toggleTrackFavorite(state.currentTrackId);
  });

  el.shuffleBtn.addEventListener('click', async () => {
    state.shuffle = !state.shuffle;
    await db.setMeta('shuffle', state.shuffle);
    updatePlayerChrome();
    notifyToast(state.shuffle ? 'تم تفعيل التشغيل العشوائي' : 'تم إيقاف التشغيل العشوائي', 'info');
  });

  el.repeatBtn.addEventListener('click', async () => {
    const modes = ['off', 'all', 'one'];
    state.repeatMode = modes[(modes.indexOf(state.repeatMode) + 1) % modes.length];
    await db.setMeta('repeatMode', state.repeatMode);
    updatePlayerChrome();
    const labels = { off: 'إيقاف التكرار', all: 'تكرار الكل', one: 'تكرار الأغنية الحالية' };
    notifyToast(labels[state.repeatMode], 'info');
  });

  el.speedBtn.addEventListener('click', async () => {
    const speeds = [1, 1.25, 1.5, 2];
    state.playbackRate = speeds[(speeds.indexOf(state.playbackRate) + 1) % speeds.length];
    audioEl.playbackRate = state.playbackRate;
    await db.setMeta('playbackRate', state.playbackRate);
    updatePlayerChrome();
    notifyToast(`سرعة التشغيل: ${state.playbackRate}x`, 'info');
  });

  // <lg-slider> Seekbar & Volume
  el.seekSlider.addEventListener('input', (e) => {
    state.isSeeking = true;
    const val = Number(e.target.value || 0);
    const dur = audioEl.duration || getCurrentTrack()?.duration || 0;
    const targetSec = (val / 1000) * dur;
    el.timeCurrent.textContent = formatTime(targetSec);
  });

  el.seekSlider.addEventListener('change', (e) => {
    const val = Number(e.target.value || 0);
    const dur = audioEl.duration || getCurrentTrack()?.duration || 0;
    audioEl.currentTime = (val / 1000) * dur;
    state.isSeeking = false;
    updateProgressUI();
    syncMediaPosition();
  });

  el.sleepTimerBtn?.addEventListener('click', openSleepTimerModal);

  el.volumeSlider.addEventListener('input', async (e) => {
    const pct = Number(e.target.value || 100);
    state.volume = Math.max(0, Math.min(1, pct / 100));
    applyEffectiveVolume(state.volume);
    await db.setMeta('volume', state.volume);
  });

  // Player Mode Segmented (Cover / Lyrics / Queue)
  el.playerSegmented.addEventListener('change', (e) => {
    const mode = e.detail?.value || el.playerSegmented.value || 'cover';
    state.playerMode = mode;
    el.stageCover.classList.toggle('active', mode === 'cover');
    el.stageLyrics.classList.toggle('active', mode === 'lyrics');
    el.stageQueue.classList.toggle('active', mode === 'queue');
    if (mode === 'queue') renderQueue(el.queueListPlayer);
    if (mode === 'lyrics' && state.activeLyricIndex >= 0) {
      highlightActiveLyric(state.activeLyricIndex);
    }
  });

  // Cover shape toggle (Circular spinning vs Rounded Square)
  el.toggleArtShapeBtn.addEventListener('click', () => {
    state.artShape = state.artShape === 'square' ? 'circle' : 'square';
    el.artworkFrame.classList.toggle('shape-circle', state.artShape === 'circle');
    el.artworkFrame.classList.toggle('shape-square', state.artShape === 'square');
  });

  el.attachLrcBtn.addEventListener('click', openLrcModal);
  el.addToPlaylistPlayerBtn.addEventListener('click', () => openAddToPlaylistModalForTrack(state.currentTrackId));
  el.newPlaylistBtn.addEventListener('click', () => openCreatePlaylistModal(null));
  el.clearQueueBtn.addEventListener('click', async () => {
    state.queueIds = state.currentTrackId ? [state.currentTrackId] : [];
    await db.setMeta('queueIds', state.queueIds);
    renderQueue(el.queueListMain);
    notifyToast('تم تفريغ قائمة الانتظار', 'info');
  });

  el.modalCloseBtn.addEventListener('click', closeModal);
  el.modalOverlay.addEventListener('click', (e) => {
    if (e.target === el.modalOverlay) closeModal();
  });

  // Audio Element Events
  audioEl.addEventListener('timeupdate', () => {
    updateProgressUI();
    syncMediaPosition();
  });
  audioEl.addEventListener('loadedmetadata', async () => {
    const track = getCurrentTrack();
    if (track && (!track.duration || Math.abs(track.duration - audioEl.duration) > 1)) {
      track.duration = audioEl.duration;
      await db.putTrack(track);
    }
    updateProgressUI();
    syncMediaPosition();
  });
  audioEl.addEventListener('ended', () => playNext(true));
  audioEl.addEventListener('pause', () => {
    if (state.isPlaying && !audioEl.ended) {
      state.isPlaying = false;
      updatePlayStateUI();
    }
  });
  audioEl.addEventListener('play', () => {
    if (!state.isPlaying) {
      state.isPlaying = true;
      updatePlayStateUI();
    }
  });

  document.addEventListener('visibilitychange', () => {
    if (document.hidden && state.isPlaying) {
      const track = getCurrentTrack();
      if (track) syncAndroidNativeService(track);
    }
  });
}

async function bootstrap() {
  if ('serviceWorker' in navigator) {
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }

  await db.open();
  await seedDemoTrackIfNeeded();

  state.tracks = await db.getAllTracks();
  state.playlists = await db.getAllPlaylists();
  state.queueIds = (await db.getMeta('queueIds', [])) || state.tracks.map((t) => t.id);
  state.playbackRate = await db.getMeta('playbackRate', 1);
  state.volume = await db.getMeta('volume', 1);
  state.shuffle = await db.getMeta('shuffle', false);
  state.repeatMode = await db.getMeta('repeatMode', 'off');

  el.volumeSlider.value = Math.round(state.volume * 100);
  updateNotifButtonState();
  setupEventListeners();

  const savedTrackId = await db.getMeta('currentTrackId', null);
  const initialTrack = state.tracks.find((t) => t.id === savedTrackId) || state.tracks[0];
  if (initialTrack) {
    await loadTrackIntoPlayer(initialTrack, false);
  } else {
    renderAllViews();
  }
}

bootstrap();
