// Doc Check logo, styled on the "11_Bedtime" PSD template (PSD Logo Templates pack): Passion One, a big two-tone word
// over a dark plate carrying the small word, here in clinic teal and coral with a white medical cross.
import opentype from '../../summit/tools/vendor/opentype.module.js';
import fs from 'node:fs';
const load = f => { const b = fs.readFileSync(f); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const big = load('/tmp/psdlogo/out/PassionOne-Black.ttf'), small = load('/tmp/psdlogo/out/PassionOne-Bold.ttf');
const word = (font, t, size, cx, base, ls = 0) => { const p = font.getPath(t, 0, 0, size, { letterSpacing: ls }); const bb = p.getBoundingBox(); return font.getPath(t, cx - (bb.x2 - bb.x1) / 2 - bb.x1, base, size, { letterSpacing: ls }).toPathData(2); };
const A = word(big, 'DOC', 300, 520, 300, 0.02), B = word(small, 'CHECK', 140, 600, 486, 0.12);
const g = (d, fill, stroke = 'none', sw = 0, dx = 0, dy = 0) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(${dx},${dy})"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="600" viewBox="0 0 1200 600"><defs>
<linearGradient id="t" x1="0" y1="80" x2="0" y2="300" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#4ad8c8"/><stop offset="1" stop-color="#16857c"/></linearGradient>
<clipPath id="ca"><path d="${A}"/></clipPath></defs>
<rect x="290" y="360" width="620" height="170" rx="40" fill="#0f3a44"/><rect x="290" y="350" width="620" height="170" rx="40" fill="#1f5a66"/>
${g(A, '#0f3a44', '#0f3a44', 40, 0, 16)}${g(A, '#ffffff', '#ffffff', 26)}${g(A, 'url(#t)')}
<rect x="0" y="80" width="1200" height="90" fill="#ffffff" opacity=".25" clip-path="url(#ca)"/>
<g transform="translate(960,150)"><rect x="-70" y="-70" width="140" height="140" rx="34" fill="#0f3a44" transform="translate(0,12)"/><rect x="-70" y="-70" width="140" height="140" rx="34" fill="#ff7a5c"/><path d="M0,-40 L0,40 M-40,0 L40,0" stroke="#fff" stroke-width="28" stroke-linecap="round"/></g>
${g(B, '#ffc83d')}
</svg>`;
fs.writeFileSync('logo.svg', svg);
