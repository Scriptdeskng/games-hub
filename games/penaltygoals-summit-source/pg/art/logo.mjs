// Penalty Goals logo, styled on the "02_SpeedKart" PSD template (PSD Logo Templates pack): a silver top word over a
// fiery orange-red word, heavy dark outline and a hard drop, slightly slanted for speed.
import opentype from '../../summit/tools/vendor/opentype.module.js';
import fs from 'node:fs';
const load = f => { const b = fs.readFileSync(f); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const font = load('/tmp/psdlogo/out/PassionOne-Black.ttf');
const word = (t, size, cx, base, ls = 0) => { const p = font.getPath(t, 0, 0, size, { letterSpacing: ls }); const bb = p.getBoundingBox(); return font.getPath(t, cx - (bb.x2 - bb.x1) / 2 - bb.x1, base, size, { letterSpacing: ls }).toPathData(2); };
const A = word('PENALTY', 230, 600, 270, 0.02), B = word('GOALS', 300, 600, 540, 0.03);
const g = (d, fill, stroke = 'none', sw = 0, dx = 0, dy = 0) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(${dx},${dy})"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640"><defs>
<linearGradient id="s" x1="0" y1="100" x2="0" y2="270" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffffff"/><stop offset=".48" stop-color="#d6dfe6"/><stop offset=".52" stop-color="#9aa8b4"/><stop offset="1" stop-color="#e8eef2"/></linearGradient>
<linearGradient id="f" x1="0" y1="330" x2="0" y2="540" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffd23a"/><stop offset=".45" stop-color="#ff7a1a"/><stop offset="1" stop-color="#d8261a"/></linearGradient></defs>
<g transform="skewX(-8) translate(60,0)">
${g(A, '#0a0f1e', '#0a0f1e', 40, 0, 18)}${g(B, '#0a0f1e', '#0a0f1e', 46, 0, 22)}
${g(A, '#0a0f1e', '#0a0f1e', 26)}${g(B, '#0a0f1e', '#0a0f1e', 30)}
${g(A, 'url(#s)')}${g(B, 'url(#f)')}
</g></svg>`;
fs.writeFileSync('logo.svg', svg);
