// Organ Match logo, styled on the "07_FinalEpisode" PSD template (PSD Logo Templates pack): Lilita One, a white top
// word over a big gradient word (here clinical red over teal), heavy black outline and a hard black drop.
import opentype from '../../summit/tools/vendor/opentype.module.js';
import fs from 'node:fs';
const buf = fs.readFileSync('/tmp/psdlogo/out/LilitaOne-Regular.ttf');
const font = opentype.parse(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength));
const word = (t, size, cx, base) => { const p = font.getPath(t, 0, 0, size); const bb = p.getBoundingBox(); return font.getPath(t, cx - (bb.x2 - bb.x1) / 2 - bb.x1, base, size).toPathData(2); };
const A = word('ORGAN', 250, 600, 280), B = word('MATCH', 290, 600, 560);
const g = (d, fill, stroke, sw, dx = 0, dy = 0) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(${dx},${dy})"/>`;
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="660" viewBox="0 0 1200 660"><defs>
<linearGradient id="a" x1="0" y1="90" x2="0" y2="285" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffffff"/><stop offset="1" stop-color="#cfe9f2"/></linearGradient>
<linearGradient id="b" x1="0" y1="330" x2="0" y2="565" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ff8a7a"/><stop offset=".5" stop-color="#e8323a"/><stop offset="1" stop-color="#a0121e"/></linearGradient>
<linearGradient id="s" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#fff" stop-opacity=".6"/><stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>
<clipPath id="cb"><path d="${B}"/></clipPath></defs><g transform="rotate(-3 600 330)">
${g(A, '#071a26', '#071a26', 44, 0, 20)}${g(B, '#071a26', '#071a26', 50, 0, 24)}
${g(A, '#071a26', '#071a26', 30)}${g(B, '#071a26', '#071a26', 34)}
${g(A, 'url(#a)', 'none', 0)}${g(B, 'url(#b)', 'none', 0)}
<rect x="0" y="330" width="1200" height="100" fill="url(#s)" clip-path="url(#cb)"/>
</g></svg>`;
fs.writeFileSync('logo.svg', svg);
