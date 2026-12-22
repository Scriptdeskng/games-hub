// Mix Lab logo, styled on the "04_PirateShip" PSD template (PSD Logo Templates pack): Changa One, golden gradient
// letters with a dark outline and a deep drop, here in lab colours (lime over violet) with a bubbling flask.
import opentype from '../../summit/tools/vendor/opentype.module.js';
import fs from 'node:fs';
const load = f => { const b = fs.readFileSync(f); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const font = load('/tmp/psdlogo/out/ChangaOne-Regular.ttf');
const word = (t, size, cx, base, ls = 0) => { const p = font.getPath(t, 0, 0, size, { letterSpacing: ls }); const bb = p.getBoundingBox(); return font.getPath(t, cx - (bb.x2 - bb.x1) / 2 - bb.x1, base, size, { letterSpacing: ls }).toPathData(2); };
const A = word('MIX', 300, 470, 300, 0.04), B = word('LAB', 300, 640, 560, 0.04);
const g = (d, fill, stroke = 'none', sw = 0, dx = 0, dy = 0) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(${dx},${dy})"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640"><defs>
<linearGradient id="a" x1="0" y1="80" x2="0" y2="300" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#eaff9a"/><stop offset=".5" stop-color="#9aff3a"/><stop offset="1" stop-color="#3aa81a"/></linearGradient>
<linearGradient id="b" x1="0" y1="340" x2="0" y2="560" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ecb8ff"/><stop offset=".5" stop-color="#b06aff"/><stop offset="1" stop-color="#6a2ad8"/></linearGradient></defs>
${g(A, '#140e2a', '#140e2a', 44, 0, 20)}${g(B, '#140e2a', '#140e2a', 44, 0, 20)}${g(A, '#ffffff', '#ffffff', 22)}${g(B, '#ffffff', '#ffffff', 22)}${g(A, 'url(#a)')}${g(B, 'url(#b)')}
<g transform="translate(880,190) rotate(14)"><path d="M-40,-110 L40,-110 L40,-40 L110,90 C118,108 106,122 86,122 L-86,122 C-106,122 -118,108 -110,90 L-40,-40Z" fill="#140e2a" transform="translate(0,14)"/>
<path d="M-40,-110 L40,-110 L40,-40 L110,90 C118,108 106,122 86,122 L-86,122 C-106,122 -118,108 -110,90 L-40,-40Z" fill="#e8fbff"/><path d="M-62,10 L62,10 L100,84 C106,96 98,104 86,104 L-86,104 C-98,104 -106,96 -100,84Z" fill="#ff4a9a"/>
<circle cx="-20" cy="-140" r="16" fill="#e8fbff"/><circle cx="18" cy="-176" r="11" fill="#e8fbff"/><path d="M-18,-96 L-18,-56" stroke="#fff" stroke-width="10" stroke-linecap="round"/></g>
</svg>`;
fs.writeFileSync('logo.svg', svg);
