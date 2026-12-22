// Splash Dash logo: Passion One Black, white-to-aqua letters with a navy outline and a deep drop,
// a wave running under the words and a few splash drops (styled after the PSD pack's "02_SpeedKart" slant).
import opentype from '../../summit/tools/vendor/opentype.module.js';
import fs from 'node:fs';
const load = f => { const b = fs.readFileSync(f); return opentype.parse(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength)); };
const font = load('/tmp/psdlogo/out/PassionOne-Black.ttf');
const word = (t, size, cx, base) => { const p = font.getPath(t, 0, 0, size); const bb = p.getBoundingBox(); return font.getPath(t, cx - (bb.x2 - bb.x1) / 2 - bb.x1, base, size).toPathData(2); };
const A = word('SPLASH', 280, 600, 270), B = word('DASH', 300, 640, 520);
const N = '#12305e';
const g = (d, fill, stroke = 'none', sw = 0, dy = 0) => `<path d="${d}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}" stroke-linejoin="round" transform="translate(0,${dy})"/>`;
const wave = 'M110,600 C210,560 300,560 400,600 C500,640 590,640 690,600 C790,560 880,560 980,600 C1040,624 1080,628 1110,620 L1110,660 C1000,680 900,640 800,640 C700,640 620,690 500,680 C380,670 300,630 200,640 C150,646 120,656 110,660Z';
const drops = [[1160, 170, 22], [1176, 100, 12], [1130, 60, 9], [120, 420, 20], [80, 360, 12]]
  .map(([x, y, r]) => `<circle cx="${x}" cy="${y + 8}" r="${r + 8}" fill="${N}"/><circle cx="${x}" cy="${y}" r="${r + 8}" fill="${N}"/><circle cx="${x}" cy="${y}" r="${r}" fill="#bff3ff"/><circle cx="${x - r * .35}" cy="${y - r * .35}" r="${r * .3}" fill="#fff"/>`).join('');
const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="720" viewBox="0 0 1200 720"><defs>
<linearGradient id="a" x1="0" y1="60" x2="0" y2="280" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#ffffff"/><stop offset=".45" stop-color="#bff3ff"/><stop offset="1" stop-color="#22c4ea"/></linearGradient>
<linearGradient id="b" x1="0" y1="300" x2="0" y2="530" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff3b0"/><stop offset=".5" stop-color="#ffcf2a"/><stop offset="1" stop-color="#ff9a1a"/></linearGradient>
<linearGradient id="w" x1="0" y1="560" x2="0" y2="680" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#5ad8ff"/><stop offset="1" stop-color="#1a8ad8"/></linearGradient></defs>
<g transform="skewX(-8) translate(60,0)">
${g(wave, N, N, 28, 12)}${g(wave, 'url(#w)', N, 12)}
${g(A, N, N, 46, 22)}${g(B, N, N, 46, 22)}${g(A, N, N, 28)}${g(B, N, N, 28)}${g(A, 'url(#a)')}${g(B, 'url(#b)')}
</g>${drops}</svg>`;
fs.writeFileSync('logo.svg', svg);
