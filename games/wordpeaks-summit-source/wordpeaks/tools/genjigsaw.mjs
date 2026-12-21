// Builds data/levels.json for Word Peaks (word jigsaw): each level is a theme clue, a crossword of words on that
// theme, and the crossword cut into jigsaw blocks. node tools/genjigsaw.mjs [count] [out]
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = path.dirname(fileURLToPath(import.meta.url));
const THEMES = JSON.parse(fs.readFileSync(path.join(HERE, 'themes.json'), 'utf8'));
function rng(seed) { let a = seed >>> 0; return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const shuffle = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };
// ---------- crossword layout ----------
function layout(words, R, tries = 60) {
  let best = null;
  for (let t = 0; t < tries; t++) {
    const order = [words[0], ...shuffle(words.slice(1), R).sort((a, b) => b.length - a.length + (R() - 0.5) * 1.5)];
    const cells = new Map(), placed = [];
    const key = (x, y) => x + ',' + y;
    const can = (w, x, y, dir) => {
      const dx = dir === 'h' ? 1 : 0, dy = dir === 'h' ? 0 : 1;
      if (cells.has(key(x - dx, y - dy)) || cells.has(key(x + dx * w.length, y + dy * w.length))) return -1;
      let cross = 0;
      for (let i = 0; i < w.length; i++) {
        const cx = x + dx * i, cy = y + dy * i, c = cells.get(key(cx, cy));
        if (c) { if (c.ch !== w[i] || c[dir]) return -1; cross++; }
        else if (cells.has(key(cx + dy, cy + dx)) || cells.has(key(cx - dy, cy - dx))) return -1;   // no side touching
      }
      return cross;
    };
    const put = (w, x, y, dir) => {
      const dx = dir === 'h' ? 1 : 0, dy = dir === 'h' ? 0 : 1;
      for (let i = 0; i < w.length; i++) { const k = key(x + dx * i, y + dy * i); const c = cells.get(k) || { ch: w[i] }; c[dir] = true; cells.set(k, c); }
      placed.push({ w, x, y, dir });
    };
    put(order[0], 0, 0, R() < 0.5 ? 'h' : 'v');
    let failed = false;
    for (const w of order.slice(1)) {
      const opts = [];
      for (const p of placed) for (let i = 0; i < p.w.length; i++) for (let j = 0; j < w.length; j++) {
        if (p.w[i] !== w[j]) continue;
        const dir = p.dir === 'h' ? 'v' : 'h';
        const px = p.x + (p.dir === 'h' ? i : 0), py = p.y + (p.dir === 'h' ? 0 : i);
        const x = dir === 'h' ? px - j : px, y = dir === 'h' ? py : py - j;
        const cr = can(w, x, y, dir);
        if (cr > 0) opts.push({ x, y, dir, cr });
      }
      if (!opts.length) { failed = true; break; }
      // prefer compact boards
      const score = o => {
        const xs = [...cells.keys()].map(k => +k.split(',')[0]), ys = [...cells.keys()].map(k => +k.split(',')[1]);
        const dx = o.dir === 'h' ? w.length - 1 : 0, dy = o.dir === 'v' ? w.length - 1 : 0;
        const wdt = Math.max(...xs, o.x + dx) - Math.min(...xs, o.x) + 1, hgt = Math.max(...ys, o.y + dy) - Math.min(...ys, o.y) + 1;
        return Math.max(wdt, hgt) * 3 + wdt * hgt * 0.2 - o.cr * 2 + R();
      };
      opts.sort((a, b) => score(a) - score(b));
      const o = opts[0]; put(w, o.x, o.y, o.dir);
    }
    if (failed) continue;
    const xs = [...cells.keys()].map(k => +k.split(',')[0]), ys = [...cells.keys()].map(k => +k.split(',')[1]);
    const minX = Math.min(...xs), minY = Math.min(...ys), w = Math.max(...xs) - minX + 1, h = Math.max(...ys) - minY + 1;
    if (w > MAXW || h > MAXH) continue;
    const cost = Math.max(w, h) * 10 + w * h;
    if (!best || cost < best.cost) best = { cost, w, h, words: placed.map(p => ({ w: p.w, x: p.x - minX, y: p.y - minY, d: p.dir })) };
  }
  return best;
}


let MAXW = 8, MAXH = 8;
// difficulty: how many words, how big the blocks are
function spec(L) {
  if (L <= 3) return { n: 3, sizes: [2, 3, 3, 4], maxw: 6 };
  if (L <= 10) return { n: 4, sizes: [2, 3, 3, 4], maxw: 7 };
  if (L <= 30) return { n: 5, sizes: [1, 2, 3, 3, 4], maxw: 8 };
  if (L <= 80) return { n: 6, sizes: [1, 2, 2, 3, 3, 4], maxw: 8 };
  return { n: L % 3 ? 7 : 6, sizes: [1, 2, 2, 3, 3, 4], maxw: 8 };
}
// cut the crossword cells into connected blocks
function cut(cells, sizes, R, keep1 = 0.15) {
  const k = (x, y) => x + ',' + y, all = new Set(cells.map(c => k(c[0], c[1]))), left = new Set(all), pieces = [];
  const nb = s => { const [x, y] = s.split(',').map(Number); return [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map(p => k(p[0], p[1])).filter(q => left.has(q)); };
  const order = shuffle([...all], R);
  for (const start of order) {
    if (!left.has(start)) continue;
    const want = sizes[Math.floor(R() * sizes.length)], piece = [start]; left.delete(start);
    while (piece.length < want) {
      const opts = piece.flatMap(nb);
      if (!opts.length) break;
      const q = opts[Math.floor(R() * opts.length)]; left.delete(q); piece.push(q);
    }
    pieces.push(piece.map(s => s.split(',').map(Number)));
  }
  // single tiles join a neighbouring block (most of the time), so the puzzle is about shapes, not loose letters
  const owner = new Map(); pieces.forEach((p, i) => p.forEach(c => owner.set(k(c[0], c[1]), i)));
  pieces.forEach((p, i) => {
    if (p.length !== 1 || R() < keep1) return;
    const [x, y] = p[0];
    const cand = [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]].map(q => owner.get(k(q[0], q[1]))).filter(j => j !== undefined && j !== i && pieces[j].length > 0 && pieces[j].length < 5);
    if (!cand.length) return;
    const j = cand.sort((a, b) => pieces[a].length - pieces[b].length)[0];
    pieces[j].push(p[0]); owner.set(k(x, y), j); pieces[i] = [];
  });
  return pieces.filter(p => p.length);
}
const N = +process.argv[2] || 300, levels = [];
const names = Object.keys(THEMES);
let cycle = [];
for (let L = 1; L <= N; L++) {
  const s = spec(L), R = rng(L * 104729 + 7);
  MAXW = s.maxw; MAXH = s.maxw;
  if (!cycle.length) cycle = shuffle(names.slice(), rng(L * 31 + 1));
  let made = null;
  for (let n = s.n; n >= 3 && !made; n--) for (let tries = 0; tries < cycle.length && !made; tries++) {
    const theme = cycle[tries], pool = THEMES[theme];
    for (let a = 0; a < 40 && !made; a++) {
      const pick = shuffle(pool.slice(), R).slice(0, n).sort((x, y) => y.length - x.length);
      const lay = layout(pick, R, 30);
      if (lay) made = { theme, lay };
    }
    if (made) cycle.splice(tries, 1);
  }
  if (!made) { console.error('no level', L); process.exit(1); }
  const cellMap = new Map();
  made.lay.words.forEach(o => [...o.w].forEach((ch, i) => cellMap.set((o.d === 'h' ? o.x + i : o.x) + ',' + (o.d === 'h' ? o.y : o.y + i), ch)));
  const cells = [...cellMap.keys()].map(q => q.split(',').map(Number));
  const pieces = cut(cells, s.sizes, R);
  levels.push({ theme: made.theme, w: made.lay.w, h: made.lay.h, words: made.lay.words.map(o => [o.w, o.x, o.y, o.d]), pieces });
}
fs.writeFileSync(process.argv[3] || 'levels.json', JSON.stringify(levels));
const avg = f => (levels.reduce((a, l) => a + f(l), 0) / levels.length).toFixed(1);
console.log('levels', levels.length, 'words', avg(l => l.words.length), 'pieces', avg(l => l.pieces.length), 'size', avg(l => l.w), 'x', avg(l => l.h));
for (const l of levels.slice(0, 5).concat(levels.slice(150, 152))) console.log(l.theme, l.words.map(w => w[0]).join(' '), `${l.w}x${l.h}`, 'pieces', l.pieces.map(p => p.length).join(''));
