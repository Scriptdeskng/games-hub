// Save the Child logo, styled on the "01_Mutants" PSD template (PSD Logo Templates pack): Lilita One, two words with
// vertical colour gradients (gold over jungle green), a heavy dark outline, a dark drop below and a soft top shine.
import opentype from '../../summit/tools/vendor/opentype.module.js';
import fs from 'node:fs';
const buf = fs.readFileSync('/tmp/psdlogo/out/LilitaOne-Regular.ttf');
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const word = (t, size, cx, base, ls = 0) => { const p = font.getPath(t, 0, 0, size, { letterSpacing: ls }); const bb = p.getBoundingBox(); return { d: font.getPath(t, cx - (bb.x2 - bb.x1) / 2 - bb.x1, base, size, { letterSpacing: ls }).toPathData(2), w: bb.x2 - bb.x1 }; };
const A = word('SAVE THE', 190, 600, 250, 0.02), B = word('CHILD', 330, 600, 540, 0.02);
const g = (d, fill, stroke, sw, dx = 0, dy = 0, extra = '') => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(${dx},${dy})" ${extra}/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="640" viewBox="0 0 1200 640"><defs>
<linearGradient id="gold" x1="0" y1="90" x2="0" y2="255" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff27a"/><stop offset=".5" stop-color="#ffc21f"/><stop offset="1" stop-color="#ff8a12"/></linearGradient>
<linearGradient id="green" x1="0" y1="300" x2="0" y2="545" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#d9ff5c"/><stop offset=".5" stop-color="#7ed321"/><stop offset="1" stop-color="#2f9a1a"/></linearGradient>
<linearGradient id="shine" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".7"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="ca"><path d="${A.d}"/></clipPath><clipPath id="cb"><path d="${B.d}"/></clipPath>
</defs><g transform="rotate(-4 600 330)">
${g(B.d, '#0b2e1a', '#0b2e1a', 56, 0, 22)}${g(A.d, '#3a1a05', '#3a1a05', 48, 0, 18)}
${g(B.d, '#0b2e1a', '#0b2e1a', 40)}${g(A.d, '#3a1a05', '#3a1a05', 34)}
${g(B.d, 'url(#green)', '#ffffff', 8)}${g(A.d, 'url(#gold)', '#ffffff', 7)}
${g(B.d, 'url(#green)', 'none', 0)}${g(A.d, 'url(#gold)', 'none', 0)}
<rect x="0" y="300" width="1200" height="110" fill="url(#shine)" clip-path="url(#cb)"/>
<rect x="0" y="85" width="1200" height="75" fill="url(#shine)" clip-path="url(#ca)"/>
</g></svg>`;
fs.writeFileSync('logo.svg', svg);
