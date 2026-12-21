// Quote Crack: a cryptogram. Every letter of a famous quote is hidden behind a number; the same number is always the
// same letter. Tap a box, type its letter. A wrong letter costs a mistake; run out of mistakes and the level is lost.
// Scenes (scenes/*.json) are made by tools/genscenes.py; the menu, win, fail and settings screens use the asset kit's
// UI layout presets (presets/layouts: game-menu, level-complete-v2, game-over-v1, settings) themed by project.json uiTheme.
// data/quotes.json holds the quotes (tools/quotes.py), shortest first.
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Running out of mistakes and starting the quote again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and allows more mistakes.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
import QUOTES from '../data/quotes.json';

export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;

  // The menu, win, fail and settings scenes were made from layout presets and baked (tools/bake-presets.mjs), so the
  // game runs on any Summit. Summits that have the preset runtime bring setToggle / setStar; older ones get these.
  if (!summit.setToggle) summit.setToggle = (scene, id, on, animate = true) => {
    const e = scene.find(id); if (!e || !e.def || !e.def._toggle) return;
    const T = e.def._toggle, knob = scene.find(id + 'Knob'), track = scene.find(id + 'Track'), trackOff = scene.find(id + 'TrackOff'), st = scene.find(id + 'State');
    const x = on ? T.onX : T.offX;
    if (knob) {
      const dx = x - parseFloat(knob.style.left || 0);
      LT.cancel(knob);
      if (animate && dx) LT.moveX(knob, dx, 0.22).setEaseOutBack().setOnComplete(() => { LT.set(knob, { x: 0 }); knob.style.left = x + 'px'; });
      else knob.style.left = x + 'px';
    }
    if (track) track.style.opacity = on ? '' : '0';
    if (trackOff) trackOff.style.opacity = on ? '0' : '';
    if (st) { st.textContent = on ? 'ON' : 'OFF'; st.style.left = (on ? T.offX : T.offX + T.knobW) + 'px'; st.style.width = Math.max(0, T.w - T.knobW - 2 * T.offX) + 'px'; }
    e.dataset.on = on ? '1' : '0';
  };
  if (!summit.setStar) summit.setStar = (scene, id, full) => {
    const e = scene.find(id); if (!e || !e.def || !e.def._star) return;
    const S = e.def._star;
    if (e.tagName === 'IMG') { const src = full ? S.src : S.emptySrc || S.src; if (src) e.src = summit.asset(src); e.style.opacity = !full && !S.emptySrc ? 0.35 : ''; }
    else e.style.color = full ? S.color : S.emptyColor;
  };
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const HINT_COST = 30, EXTRA_TRIES = 2;
  const vumaScore = summit.vuma.score;
  const TS = [34, 34, 34, 34];   // 9-slice of the white rounded tile
  const tileURL = (color, w, h, k = 1) => nineURL(`assets/ui/tile_${color}.png`, w, h, TS, TS.map(v => v * k));
  let G = null;

  // ---------------------------------------------------------------- wallet and lives
  const wallet = {
    coins: () => D.coins,
    spendCoins: n => { D.coins -= n; Save.write(); },
    losePoints: n => { D.total = Math.max(0, D.total - n); Save.write(); if (vumaScore) vumaScore.penalty(n); },
  };
  const lives = new summit.VumaLives({
    game: 'quotecrack', lifeCost: LIFE_COST, pointCost: POINT_COST,
    onChange: s => { summit.portal.livesChanged(s); refreshVars(); },
  });
  let coinsShown = null;   // while coins fly, the counters show the old amount
  function refreshVars() {
    const free = lives.free, bought = lives.bought;
    let note = free >= lives.maxFree ? '3 free lives today' : `Free lives refill in ${lives.resetCountdown()}`;
    if (bought) note += `  ·  ${bought} bought`;
    summit.set({
      level: G && !G.left ? G.L : D.level, coins: coinsShown ?? D.coins, total: D.total, lifeCost: LIFE_COST, pointCost: POINT_COST,
      hintCost: HINT_COST, boughtLives: bought, countdown: lives.resetCountdown(), livesNote: note,
    });
    drawHearts();
  }
  function heartsInto(group, size) {
    if (!group) return;
    group.querySelectorAll('.qc-hearts').forEach(n => n.remove());
    const row = summit.el('div', 'qc-hearts', group);
    for (let i = 0; i < lives.maxFree; i++) {
      const h = summit.img(i < lives.free ? 'assets/icons/heart.png' : 'assets/icons/heart_off.png', 'qc-heart', row);
      h.style.width = size + 'px'; h.style.height = size * 0.875 + 'px';
    }
    if (lives.bought > 0) summit.el('div', 'qc-bought', row, '+' + lives.bought).style.fontSize = Math.round(size * 0.6) + 'px';
  }
  function drawHearts() {
    const m = summit.screen('menu'), g = summit.screen('game');
    if (m) heartsInto(m.find('menuHearts'), 84);
        summit.popups.forEach(p => p.name === 'fail' && heartsInto(p.find('failHearts'), 64));
  }
  setInterval(() => { lives.refresh(); refreshVars(); }, 1000);

  function toast(msg) {
    const t = summit.el('div', 'qc-toast', summit.fxTop, msg);
    LT.set(t, { alpha: 0, y: -30 }); LT.alpha(t, 1, 0.2); LT.moveY(t, 0, 0.3).setEaseOutBack();
    LT.alpha(t, 0, 0.3).setDelay(2.2).setOnComplete(() => t.remove());
  }

  // ---------------------------------------------------------------- 9-slice art drawn once per size
  // The tiles and panels are small 9-slice images. Drawn with CSS border-image on a scaled stage they can show hairline
  // seams, so each one is drawn once at its exact size into a single image.
  const imgs = {}, nineCache = {};
  const loadImg = src => imgs[src] || (imgs[src] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = summit.asset(src); }));
  function nineURL(src, w, h, slice, border) {
    const key = [src, Math.round(w), Math.round(h), slice, border].join('|');
    if (nineCache[key]) return Promise.resolve(nineCache[key]);
    return loadImg(src).then(img => {
      if (!img) return '';
      const k = 2, c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      const SW = img.width, SH = img.height;
      let [t, r, b, l] = slice;
      let [bt, br, bb, bl] = (border || slice).map(v => v * k);
      // never let the corners overlap on small sizes
      const fx = Math.min(1, c.width / (bl + br)), fy = Math.min(1, c.height / (bt + bb));
      bl *= fx; br *= fx; bt *= fy; bb *= fy;
      const sx = [0, l, SW - r, SW], sy = [0, t, SH - b, SH];
      const dx = [0, bl, c.width - br, c.width], dy = [0, bt, c.height - bb, c.height];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const sw = sx[i + 1] - sx[i], sh = sy[j + 1] - sy[j], dw = dx[i + 1] - dx[i], dh = dy[j + 1] - dy[j];
        if (sw > 0 && sh > 0 && dw > 0 && dh > 0) g.drawImage(img, sx[i], sy[j], sw, sh, dx[i] - (i ? 0.5 : 0), dy[j] - (j ? 0.5 : 0), dw + (i < 2 ? 1 : 0), dh + (j < 2 ? 1 : 0));
      }
      return (nineCache[key] = c.toDataURL('image/png'));
    });
  }
    function paintNine(e, src, w, h, slice, border) {
    nineURL(src, w, h, slice, border).then(url => {
      if (!url) return;
      e.style.borderImage = 'none'; e.style.borderWidth = '0';
      e.style.background = `url("${url}") center / 100% 100% no-repeat`;
    });
  }
  function fixNine(root) {
    if (!root) return;
    root.querySelectorAll('.s-nine, .s-button').forEach(e => {
      if (e._nine || !e.def) return;
      let src, slice, border;
      if (e.classList.contains('s-nine')) { src = e.def.src; slice = e.def.slice; border = e.def.border; }
      else if (e.def.skin && e.def.skin.nine) { src = e.def.skin.nine; slice = e.def.skin.slice; border = e.def.skin.border; }
      if (!src) return;
      e._nine = true;
      paintNine(e, src, e.def.w, e.def.h, slice, border);
    });
  }
  const openPopup = summit.popup.bind(summit);
  summit.popup = (...a) => { const p = openPopup(...a); p.name = a[0]; fixNine(p.root); return p; };

  // ---------------------------------------------------------------- effects (Hitapps sprites + kit glows)
  const SPARK = ['assets/fx/spark.png', 'assets/fx/glow_22.png', 'assets/fx/glow_25.png'];
  const CONFETTI = [1, 2, 3, 4, 5, 6].map(i => `assets/fx/confetti_${i}.png`);
  function burst(src, layer, x, y, size, { from = 0.3, to = 1, dur = 0.6, delay = 0, rot = 0 } = {}) {
    const e = summit.img(src, 'qc-fx', layer);
    e.style.width = e.style.height = size + 'px';
    e.style.left = x - size / 2 + 'px'; e.style.top = y - size / 2 + 'px';
    LT.set(e, { scale: from, alpha: 0 });
    LT.alpha(e, 1, 0.08).setDelay(delay);
    LT.scale(e, to, dur * 0.6).setEaseOutBack().setDelay(delay);
    if (rot) LT.rotateZ(e, rot, dur).setDelay(delay);
    LT.alpha(e, 0, dur * 0.45).setDelay(delay + dur * 0.55).setOnComplete(() => e.remove());
    return e;
  }
  function sparkBurst(layer, x, y, n = 8, spread = 130, size = 70) {
    for (let i = 0; i < n; i++) {
      const e = summit.img(SPARK[i % SPARK.length], 'qc-fx', layer);
      const s = size * (0.5 + Math.random() * 0.7);
      e.style.width = e.style.height = s + 'px'; e.style.left = x - s / 2 + 'px'; e.style.top = y - s / 2 + 'px';
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = spread * (0.6 + Math.random() * 0.6);
      LT.set(e, { scale: 0.2 });
      LT.move(e, { x: Math.cos(a) * d, y: Math.sin(a) * d }, 0.6).setEaseOutCubic();
      LT.scale(e, 1, 0.25).setEaseOutBack();
      LT.alpha(e, 0, 0.3).setDelay(0.35).setOnComplete(() => e.remove());
    }
  }
  function confettiBurst(layer, x, y, n = 18, spread = 340) {
    for (let i = 0; i < n; i++) {
      const e = summit.img(CONFETTI[i % CONFETTI.length], 'qc-fx', layer);
      const s = 40 + Math.random() * 26;
      e.style.width = s + 'px'; e.style.height = s * 2 + 'px'; e.style.left = x - s / 2 + 'px'; e.style.top = y - s + 'px';
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, d = spread * (0.5 + Math.random() * 0.7);
      LT.set(e, { scale: 0.3, rotation: Math.random() * 360 });
      LT.move(e, { x: Math.cos(a) * d, y: Math.sin(a) * d }, 0.55).setEaseOutCubic();
      LT.moveY(e, Math.sin(a) * d + 380, 0.9).setEaseInQuad().setDelay(0.55);
      LT.scale(e, 1, 0.3).setEaseOutBack();
      LT.rotateZ(e, (Math.random() < 0.5 ? -1 : 1) * 540, 1.4);
      LT.alpha(e, 0, 0.35).setDelay(1.1).setOnComplete(() => e.remove());
    }
  }
  function confettiRain(n) {
    const layer = summit.fxTop, W = summit.SW, H = summit.SH;
    for (let i = 0; i < n; i++) {
      const e = summit.img(CONFETTI[i % CONFETTI.length], 'qc-fx', layer);
      const s = 34 + Math.random() * 30;
      e.style.width = s + 'px'; e.style.height = s * 2 + 'px'; e.style.left = Math.random() * W + 'px'; e.style.top = -120 - Math.random() * 400 + 'px';
      const dur = 2.6 + Math.random() * 1.8, delay = 0.2 + Math.random() * 1.2;
      LT.set(e, { rotation: Math.random() * 360 });
      LT.move(e, { x: (Math.random() - 0.5) * 300, y: H + 300 }, dur).setEaseInSine().setDelay(delay);
      LT.rotateZ(e, (Math.random() < 0.5 ? -1 : 1) * 720, dur).setDelay(delay);
      LT.alpha(e, 0, 0.5).setDelay(delay + dur - 0.5).setOnComplete(() => e.remove());
    }
  }

  // ---------------------------------------------------------------- levels
  const quoteOf = n => QUOTES[(n - 1) % QUOTES.length];
  const revealFor = n => (n <= 3 ? 0.55 : n <= 10 ? 0.45 : n <= 30 ? 0.38 : 0.32);
  const triesFor = n => (n <= 5 ? 4 : 3);
  const catName = c => c.replace(/([a-z])([A-Z])/g, '$1 $2').toUpperCase();
  function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function shuffled(arr, rnd = Math.random) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
  const isLetter = ch => ch >= 'A' && ch <= 'Z';

  // the puzzle for level n: the cipher (letter -> number) and which letters start revealed
  function puzzleOf(n) {
    const q = quoteOf(n), rnd = seeded(n * 104729 + 17);
    const nums = shuffled([...Array(26)].map((_, i) => i + 1), rnd);
    const code = {}; 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('').forEach((ch, i) => (code[ch] = nums[i]));
    const count = {}; for (const ch of q.q) if (isLetter(ch)) count[ch] = (count[ch] || 0) + 1;
    const total = Object.values(count).reduce((s, v) => s + v, 0), target = total * revealFor(n);
    const letters = shuffled(Object.keys(count).sort(), rnd);
    const shown = new Set(); let got = 0;
    for (const ch of letters) {
      if (got >= target || letters.length - shown.size <= 2) break;
      if (got + count[ch] > target * 1.25 && got > 0) continue;
      shown.add(ch); got += count[ch];
    }
    return { q, code, shown };
  }

  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level, pz = puzzleOf(L);
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    const tries0 = triesFor(L) + (lives.free === 0 ? EXTRA_TRIES : 0);
    G = {
      L, pz, done: false, busy: false, sel: null, cells: [],
      tries: run ? run.tries : tries0, maxTries: run ? run.maxTries : tries0,
      mistakes: run ? run.mistakes : 0, hints: run ? run.hints : 0,
    };
    const scene = summit.go('game');
    summit.set({ category: catName(pz.q.cat) });
    scene.find('catIcon').src = summit.asset(`assets/cat/${pz.q.cat}.png`);
    G.scene = scene; G.board = scene.find('board');
    buildBoard(run ? new Set(run.filled) : null);
    buildKeyboard();
    drawTries(false);
    saveRun();
    refreshVars();
    Audio.play('popup', { vol: 0.5 });
    summit.portal.levelStart(L);
    summit.portal.gameplayStart();
    selectNext(-1);
    if (G.tries <= 0) setTimeout(outOfTries, 700);
    if (!D.seenGuide) { D.seenGuide = true; Save.write(); setTimeout(openHowTo, 500); }
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, filled: G.cells.filter(c => c.letter && c.filled && !c.given).map(c => c.i), tries: G.tries, maxTries: G.maxTries, mistakes: G.mistakes, hints: G.hints };
    Save.write();
  }

  // ---------------------------------------------------------------- the board
  // Words wrap into lines of cells. A cell is a letter box with its number under it. Punctuation has no number.
  const BW = 1000, BH = 860, PAD = 34;
  function buildBoard(filledSet) {
    const board = G.board; board.innerHTML = '';
    const panel = summit.el('div', 'qc-panel', board);
    tileURL('white', BW, BH, 1.4).then(u => (panel.style.background = `url("${u}") center / 100% 100% no-repeat`));
    const words = G.pz.q.q.split(' ');
    // pick the biggest cell size that fits
    let cw, lines;
    for (cw = 116; cw >= 40; cw -= 2) {
      const gap = cw * 0.1, space = cw * 0.55, maxW = BW - PAD * 2;
      lines = [[]]; let x = 0;
      for (const w of words) {
        const ww = w.length * (cw + gap) - gap;
        if (x > 0 && x + space + ww > maxW) { lines.push([]); x = 0; }
        lines[lines.length - 1].push(w); x += (x > 0 ? space : 0) + ww;
      }
      if (lines.length * cw * 1.75 <= BH - PAD * 2 && words.every(w => w.length * (cw + gap) <= maxW)) break;
    }
    const gap = cw * 0.1, space = cw * 0.55, lh = cw * 1.75, ch = cw * 1.12;
    G.cw = cw;
    const y0 = (BH - lines.length * lh) / 2 + cw * 0.12;
    let i = 0;
    lines.forEach((ln, li) => {
      const lw = ln.reduce((s, w) => s + w.length * (cw + gap) - gap, 0) + space * (ln.length - 1);
      let x = (BW - lw) / 2;
      ln.forEach((w, wi) => {
        for (const chr of w) {
          const c = { i: i++, ch: chr, letter: isLetter(chr), line: li, word: `${li}_${wi}` };
          const e = summit.el('div', 'qc-cell' + (c.letter ? '' : ' qc-punct'), board);
          Object.assign(e.style, { left: x + 'px', top: y0 + li * lh + 'px', width: cw + 'px', height: lh * 0.9 + 'px' });
          c.el = e;
          if (c.letter) {
            c.num = G.pz.code[chr];
            c.given = G.pz.shown.has(chr);
            c.filled = c.given || (filledSet && filledSet.has(c.i));
            c.box = summit.el('div', 'qc-box', e); c.box.style.height = ch + 'px';
            c.txt = summit.el('div', 'qc-letter', c.box, c.filled ? chr : ''); c.txt.style.fontSize = cw * 0.8 + 'px';
            c.line_ = summit.el('div', 'qc-line', e); c.line_.style.top = ch + cw * 0.03 + 'px';
            c.n = summit.el('div', 'qc-num', e, String(c.num)); Object.assign(c.n.style, { top: ch + cw * 0.1 + 'px', fontSize: cw * 0.46 + 'px' });
            if (c.given) e.classList.add('qc-given');
            else if (c.filled) e.classList.add('qc-done');
            e.addEventListener('pointerdown', ev => { ev.stopPropagation(); tapCell(c); });
          } else {
            const t = summit.el('div', 'qc-letter', e, chr); Object.assign(t.style, { fontSize: cw * 0.8 + 'px', height: ch + 'px' });
          }
          G.cells.push(c);
          x += cw + gap;
        }
        x += space - gap;
      });
    });
    // entrance: cells drop in line by line
    G.cells.forEach(c => { LT.set(c.el, { alpha: 0, y: -24 }); LT.alpha(c.el, 1, 0.25).setDelay(0.1 + c.line * 0.08 + (c.i % 12) * 0.012); LT.moveY(c.el, 0, 0.4).setEaseOutBack().setDelay(0.1 + c.line * 0.08 + (c.i % 12) * 0.012); });
    G.cells.filter(c => c.letter).forEach(c => updateNum(c.num, false));
  }
  const cellsOf = num => G.cells.filter(c => c.letter && c.num === num);
  const numDone = num => cellsOf(num).every(c => c.filled);
  function updateNum(num, animate) {
    if (!numDone(num)) return;
    cellsOf(num).forEach((c, k) => {
      if (c.el.classList.contains('qc-numdone')) return;
      c.el.classList.add('qc-numdone');
      if (animate) { LT.set(c.n, { alpha: 1 }); LT.scale(c.n, 1.4, 0.2).setDelay(k * 0.05); LT.alpha(c.n, 0, 0.3).setDelay(0.15 + k * 0.05); }
    });
    if (animate) Audio.play('done', { vol: 0.55 });
    updateKeys();
  }
  function select(c) {
    if (G.sel) G.sel.el.classList.remove('qc-sel');
    G.cells.forEach(x => x.el.classList.remove('qc-same'));
    G.sel = c;
    if (!c) return;
    c.el.classList.add('qc-sel');
    cellsOf(c.num).forEach(x => x !== c && x.el.classList.add('qc-same'));
    LT.cancel(c.box); LT.set(c.box, { scale: 0.85 }); LT.scale(c.box, 1, 0.3).setEaseOutBack();
  }
  function tapCell(c) {
    if (!G || G.done || G.busy || c.filled) return;
    Audio.play('key', { vol: 0.4, rate: 1.2 });
    select(c);
  }
  // the next empty cell after index i (wrapping round)
  function selectNext(i) {
    const empty = G.cells.filter(c => c.letter && !c.filled);
    if (!empty.length) return select(null);
    select(empty.find(c => c.i > i) || empty[0]);
  }

  // ---------------------------------------------------------------- keyboard
  const ROWS = ['QWERTYUIOP', 'ASDFGHJKL', 'ZXCVBNM'];
  function buildKeyboard() {
    const kb = G.scene.find('keyboard'); kb.innerHTML = '';
    G.keys = {};
    const kw = 96, kh = 138, gap = 8, rg = 16;
    ROWS.forEach((row, r) => {
      const x0 = (1032 - (row.length * kw + (row.length - 1) * gap)) / 2;
      [...row].forEach((ch, k) => {
        const e = summit.el('div', 'qc-key', kb);
        Object.assign(e.style, { left: x0 + k * (kw + gap) + 'px', top: r * (kh + rg) + 'px', width: kw + 'px', height: kh + 'px' });
        tileURL('white', kw, kh, 0.9).then(u => (e.style.backgroundImage = `url("${u}")`));
        summit.el('div', 'qc-keych', e, ch);
        e.addEventListener('pointerdown', ev => { ev.stopPropagation(); press(ch); });
        G.keys[ch] = e;
      });
    });
    updateKeys();
  }
  // a letter is greyed out once every number it could be is solved... the player doesn't know which, so only letters
  // already fully placed on the board grey out
  function updateKeys() {
    if (!G || !G.keys) return;
    const used = new Set();
    G.cells.forEach(c => c.letter && used.add(c.ch));
    for (const ch of Object.keys(G.keys)) {
      const cs = G.cells.filter(c => c.letter && c.ch === ch);
      G.keys[ch].classList.toggle('qc-keyoff', cs.length > 0 && cs.every(c => c.filled));
    }
  }
  function press(ch) {
    if (!G || G.done || G.busy) return;
    const k = G.keys[ch];
    if (k) { LT.cancel(k); LT.set(k, { scale: 0.88 }); LT.scale(k, 1, 0.25).setEaseOutBack(); }
    Audio.play('key', { vol: 0.5 });
    const c = G.sel;
    if (!c) return;
    if (c.ch === ch) place(c, false);
    else wrong(c, ch);
  }
  function place(c, fromHint) {
    c.filled = true;
    c.txt.textContent = c.ch;
    c.el.classList.add(fromHint ? 'qc-hinted' : 'qc-done');
    LT.set(c.txt, { scale: 0.2, alpha: 0 }); LT.scale(c.txt, 1, 0.4).setEaseOutBack(); LT.alpha(c.txt, 1, 0.1);
    const at = summit.stagePos(c.box);
    sparkBurst(G.scene.fx, at.x, at.y, fromHint ? 10 : 6, G.cw * 1.4, G.cw * 0.8);
    if (!fromHint) Audio.play('correct', { vol: 0.45, rate: 1 + Math.random() * 0.1 });
    updateNum(c.num, true);
    checkWord(c);
    updateKeys();
    saveRun();
    if (G.cells.every(x => !x.letter || x.filled)) return win();
    selectNext(c.i);
  }
  // a finished word gives a little wave
  function checkWord(c) {
    const w = G.cells.filter(x => x.word === c.word && x.letter);
    if (!w.every(x => x.filled)) return;
    w.forEach((x, k) => { LT.moveY(x.box, -14, 0.14).setDelay(k * 0.04).setEaseOutQuad(); LT.moveY(x.box, 0, 0.3).setDelay(k * 0.04 + 0.14).setEaseOutBounce(); });
  }
  function wrong(c, ch) {
    G.mistakes++; G.tries--;
    Audio.play('wrong', { vol: 0.6 });
    c.txt.textContent = ch; c.el.classList.add('qc-bad');
    FX.shake(c.el, 10, 0.35);
    setTimeout(() => { if (!c.filled) { c.txt.textContent = ''; } c.el.classList.remove('qc-bad'); }, 450);
    FX.shake(G.scene.find('heartsPill'), 8, 0.3);
    drawTries(true);
    saveRun();
    if (G.tries <= 0) { G.busy = true; setTimeout(outOfTries, 700); }
  }
  function drawTries(lost) {
    const host = G.scene.find('triesHearts');
    host.innerHTML = '';
    const n = G.maxTries, size = n > 5 ? 44 : 54, gap = 12, x0 = (340 - (n * size + (n - 1) * gap)) / 2;
    for (let i = 0; i < n; i++) {
      const on = i < G.tries;
      const h = summit.img(on ? 'assets/icons/heart.png' : 'assets/icons/heart_off.png', 'qc-dot', host);
      Object.assign(h.style, { left: x0 + i * (size + gap) + 'px', top: (70 - size * 0.93) / 2 + 'px', width: size + 'px', height: size * 0.93 + 'px' });
      if (lost && i === G.tries) {
        LT.set(h, { scale: 1.5 }); LT.scale(h, 1, 0.4).setEaseOutBack();
        const at = summit.stagePos(h);
        burst('assets/fx/heart_bit.png', G.scene.fx, at.x, at.y, 90, { from: 0.5, to: 1.3, dur: 0.6 });
      }
    }
  }
  function useHint() {
    if (!G || G.done || G.busy) return;
    const c = G.sel || G.cells.find(x => x.letter && !x.filled);
    if (!c) return;
    if (D.coins < HINT_COST) { toast(`You need ${HINT_COST} coins`); FX.shake(G.scene.find('hintBtn'), 10); return; }
    D.coins -= HINT_COST; G.hints++; Save.write(); refreshVars();
    Audio.play('booster');
    const btn = summit.stagePos(G.scene.find('hintIcon')), to = summit.stagePos(c.box);
    const lamp = summit.img('assets/fx/glow_25.png', 'qc-fx', G.scene.fx);
    Object.assign(lamp.style, { width: '120px', height: '120px', left: btn.x - 60 + 'px', top: btn.y - 60 + 'px' });
    G.busy = true;
    LT.move(lamp, { x: to.x - btn.x, y: to.y - btn.y }, 0.45).setEaseInOutCubic().setOnComplete(() => {
      lamp.remove(); G.busy = false;
      burst('assets/fx/shine2.png', G.scene.fx, to.x, to.y, G.cw * 3, { from: 0.2, dur: 0.6, rot: 60 });
      place(c, true);
    });
  }

  // ---------------------------------------------------------------- win
  function win() {
    G.done = true; select(null);
    const L = G.L, letters = G.cells.filter(c => c.letter && !c.given).length;
    const stars = G.mistakes === 0 && G.hints === 0 ? 3 : G.mistakes <= 1 ? 2 : 1;
    const points = Math.max(20, letters * 10 + G.tries * 40 + (G.mistakes === 0 ? 100 : 0) - G.hints * 30);
    const earned = 5 + stars * 5 + (L % 10 === 0 ? 20 : 0);
    const best = Math.max(D.bestPts[L] || 0, points);
    D.total += points; D.coins += earned;
    D.best[L] = Math.max(D.best[L] || 0, stars); D.bestPts[L] = best;
    D.level = L + 1; D.run = null;
    Save.write();
    if (vumaScore) vumaScore.levelComplete({ level: L, points, total: D.total });
    summit.portal.levelComplete(L, points);
    summit.portal.submitScore(D.total);
    summit.portal.gameplayStop();
    // the quote lights up word by word
    const lettersCells = G.cells.filter(c => c.letter);
    lettersCells.forEach((c, k) => setTimeout(() => {
      c.el.classList.add('qc-win');
      LT.moveY(c.box, -16, 0.12).setEaseOutQuad(); LT.moveY(c.box, 0, 0.3).setDelay(0.12).setEaseOutBounce();
      if (k % 4 === 0) { const at = summit.stagePos(c.box); sparkBurst(G.scene.fx, at.x, at.y, 4, 70, 50); }
    }, k * 35));
    setTimeout(() => Audio.play('win'), 200);
    setTimeout(() => openWin({ stars, points, earned, best }), Math.min(1600, lettersCells.length * 35 + 500));
  }
  function openWin({ stars, points, earned, best }) {
    const q = G.pz.q;
    coinsShown = D.coins - earned; refreshVars();
    const p = summit.popup('win', { lvl: G.L, score: 0, best, earned, quote: q.q, author: q.by }, {
      calls: {
        next: pp => { pp.close(); startLevel(true); },
        home: pp => { pp.close(); G.left = true; summit.go('menu'); },
      },
    });
    const rays = p.find('rays');
    LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 0.7, 0.5).setDelay(0.1); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.1);
    LT.rotateZ(rays, 360, 22).setRepeat(-1);
    const comp = p.find('subtitle'); LT.set(comp, { scale: 0.2 }); LT.scale(comp, 1, 0.6).setEaseOutElastic().setDelay(0.25);
    ['quoteLine', 'authorLine'].forEach((id, i) => { const e = p.find(id); LT.set(e, { alpha: 0, y: 30 }); LT.alpha(e, 1, 0.4).setDelay(1.4 + i * 0.25); LT.moveY(e, 0, 0.5).setEaseOutBack().setDelay(1.4 + i * 0.25); });
    ['star1', 'star2', 'star3'].forEach((id, i) => {
      const s = p.find(id); if (!s) return;
      summit.setStar(p, id, i < stars);
      const t = 0.6 + i * 0.3;
      LT.set(s, { scale: 0, rotation: -40 });
      LT.scale(s, 1, 0.7).setEaseOutElastic().setDelay(t);
      LT.rotateZ(s, 40, 0.5).setEaseOutBack().setDelay(t);
      if (i < stars) setTimeout(() => {
        Audio.play('unlock', { rate: 1 + i * 0.15, vol: 0.5 });
        const at = summit.stagePos(s);
        burst('assets/fx/shine2.png', summit.fxTop, at.x, at.y, 380, { from: 0.2, dur: 0.7, rot: 60 });
        burst('assets/fx/ring.png', summit.fxTop, at.x, at.y, 300, { from: 0.2, dur: 0.6 });
        sparkBurst(summit.fxTop, at.x, at.y, 9, 170, 80);
      }, t * 1000);
    });
    const val = p.find('scoreValue'), t0 = performance.now() + 900;
    const tick = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / 1100)); if (val) val.textContent = String(Math.round(points * (1 - Math.pow(1 - k, 3)))); if (k < 1 && !p.closed) requestAnimationFrame(tick); };
    tick();
    const badge = p.find('youGotBadge'); if (badge) { LT.set(badge, { scale: 0 }); LT.scale(badge, 1, 0.6).setEaseOutBack().setDelay(1.2); }
    confettiRain(stars === 3 ? 60 : stars === 2 ? 40 : 26);
    setTimeout(() => {
      if (p.closed) { coinsShown = null; refreshVars(); return; }
      Audio.play('done', { vol: 0.5 });
      summit.fly('assets/icons/coin.png', p.find('diamond'), p.find('coinIcon'), 7, {
        size: 76, onLand: () => Audio.play('key', { rate: 1.6, vol: 0.35 }),
        onDone: () => { coinsShown = null; refreshVars(); FX.pop(p.find('coinBar'), 0.2); },
      });
    }, 1900);
  }

  // ---------------------------------------------------------------- out of mistakes, lives
  function outOfTries() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    G.busy = true;
    const useBought = lives.bought > 0;
    const failMsg = useBought
      ? `Use one of your bought lives to keep this quote with ${EXTRA_TRIES} more mistakes allowed, or start it again.`
      : `Keep this quote with ${EXTRA_TRIES} more mistakes allowed, or start it again.`;
    const lc = G.cells.filter(c => c.letter), progress = Math.round((100 * lc.filter(c => c.filled).length) / lc.length) + '%';
    const p = summit.popup('fail', { failMsg, progress }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('share'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('booster');
          G.tries += EXTRA_TRIES; G.maxTries = Math.max(G.maxTries, G.tries); G.busy = false;
          drawTries(false); refreshVars(); saveRun();
          pp.close();
        },
        giveUp: pp => {
          lives.lose();
          D.run = null; Save.write();
          pp.close();
          refreshVars();
          if (lives.canPlay) { toast('−1 life · try again!'); setTimeout(() => startLevel(true), 350); }
          else { G.left = true; summit.go('menu'); setTimeout(openNoLives, 350); }
        },
      },
    });
    if (useBought) p.find('cost').textContent = 'uses one of your bought lives';
    heartsInto(p.find('failHearts'), 56);
    const bh = p.find('brokenHeart');
    LT.set(bh, { scale: 0 }); LT.scale(bh, 1, 0.6).setEaseOutElastic().setDelay(0.3);
    LT.rotateZ(bh, -10, 0.15).setDelay(0.9).setLoopPingPong(3);
  }
  function openNoLives() {
    const p = summit.popup('nolives', {}, {
      calls: {
        buyAndPlay: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('booster'); refreshVars();
          pp.close(); setTimeout(() => startLevel(false), 300);
        },
        closeHome: pp => { pp.close(); if (G) G.left = true; summit.go('menu'); },
      },
    });
    const h = p.find('nlHeart'); LT.rotateZ(h, -6, 0.8).setLoopPingPong(-1);
  }
  function openShop() {
    summit.popup('shop', {}, {
      calls: {
        buyLife: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins · win levels to earn more`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('booster'); refreshVars();
          const at = summit.stagePos(pp.find('icon')); sparkBurst(summit.fxTop, at.x, at.y, 10, 150, 70); FX.pop(pp.find('icon'), 0.3);
          toast('Life bought!');
        },
      },
    });
  }
  function openHowTo() {
    const p = summit.popup('howto');
    // a tiny cryptogram: C A T with C revealed; A and T get typed in
    const host = p.find('demo'), cw = 120, word = [['C', 3, true], ['A', 1, false], ['T', 20, false]];
    const cells = word.map(([ch, n, given], k) => {
      const e = summit.el('div', 'qc-cell' + (given ? ' qc-given' : ''), host);
      Object.assign(e.style, { left: 400 - (3 * cw + 2 * 16) / 2 + k * (cw + 16) + 'px', top: '40px', width: cw + 'px', height: '230px' });
      const box = summit.el('div', 'qc-box', e); box.style.height = cw * 1.12 + 'px';
      const t = summit.el('div', 'qc-letter', box, given ? ch : ''); t.style.fontSize = cw * 0.8 + 'px';
      summit.el('div', 'qc-line', e).style.top = cw * 1.15 + 'px';
      const nn = summit.el('div', 'qc-num', e, String(n)); Object.assign(nn.style, { top: cw * 1.22 + 'px', fontSize: cw * 0.46 + 'px' });
      return { e, t, ch, given, box };
    });
    const loop = () => {
      if (p.closed) return;
      cells.forEach(c => { if (!c.given) { c.t.textContent = ''; c.e.classList.remove('qc-done', 'qc-sel'); } });
      [1, 2].forEach((k, j) => {
        setTimeout(() => { if (p.closed) return; cells.forEach(c => c.e.classList.remove('qc-sel')); cells[k].e.classList.add('qc-sel'); }, 500 + j * 1100);
        setTimeout(() => {
          if (p.closed) return; const c = cells[k];
          c.t.textContent = c.ch; c.e.classList.remove('qc-sel'); c.e.classList.add('qc-done');
          LT.set(c.t, { scale: 0.2 }); LT.scale(c.t, 1, 0.4).setEaseOutBack(); Audio.play('key', { vol: 0.3 });
        }, 1100 + j * 1100);
      });
      setTimeout(loop, 3600);
    };
    loop();
  }
  function setToggles(p) {
    // layout preset "settings": musicToggle / soundToggle (runtime/presets.js), icons swap to their "off" art
    summit.setToggle(p, 'musicToggle', D.music); summit.setToggle(p, 'soundToggle', D.sound);
    const mi = p.find('musicIcon'), si = p.find('soundIcon');
    if (mi && mi.tagName === 'IMG') mi.src = summit.asset(D.music ? 'assets/icons/music.png' : 'assets/icons/music_off.png');
    if (si && si.tagName === 'IMG') si.src = summit.asset(D.sound ? 'assets/icons/sound.png' : 'assets/icons/sound_off.png');
  }
  function setIcons() {
    const m = summit.screen('menu');
    if (m) {
      // layout preset "game-menu": the round buttons bottomIcons2 (sound) and bottomIcons3 (music)
      const s = m.find('bottomIcons2Icon'), mu = m.find('bottomIcons3Icon');
      if (s) s.src = summit.asset(D.sound ? 'assets/icons/sound.png' : 'assets/icons/sound_off.png');
      if (mu) mu.src = summit.asset(D.music ? 'assets/icons/music.png' : 'assets/icons/music_off.png');
    }
    summit.popups.forEach(p => p.name === 'pause' && setToggles(p));
  }
  function openSettings(inGame) {
    const p = summit.popup('pause', {}, {
      calls: {
        resume: pp => pp.close(),
        pauseHome: pp => { pp.close(); if (G && !G.done) { saveRun(); G.left = true; summit.portal.gameplayStop(); } summit.go('menu'); },
      },
    });
    p.find('homeBtn2').classList.toggle('s-hidden', !inGame);
    setToggles(p);
  }

  // physical keyboard
  window.addEventListener('keydown', e => {
    if (!G || G.left || summit.popups.some(p => !p.closed) || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.toUpperCase();
    if (k.length === 1 && isLetter(k)) { e.preventDefault(); press(k); }
    else if (e.key === 'ArrowRight' && G.sel) selectNext(G.sel.i);
    else if (e.key === 'ArrowLeft' && G.sel) { const em = G.cells.filter(c => c.letter && !c.filled && c.i < G.sel.i); if (em.length) select(em[em.length - 1]); }
  });

  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop, howTo: openHowTo, hint: useHint,
    settings() { openSettings(false); },
    pause() { if (!G || G.done) return; openSettings(true); },
    askReset() { summit.popup('confirmreset'); },
    doReset() {
      // progress restarts; coins, leaderboard points and lives stay (project.json save.keepOnReset; lives live in their own record)
      summit.closePopups();
      const kept = {}; for (const k of Save.keep) kept[k] = D[k];
      for (const k of Object.keys(D)) delete D[k];
      Object.assign(D, Save.fresh(), kept);
      Save.write();
      if (vumaScore) vumaScore.reset();
      if (G) { G.left = true; G = null; }
      summit.portal.gameplayStop();
      summit.go('menu');
      refreshVars();
      toast('Game reset · back to level 1');
    },
    toggleSound() { D.sound = !D.sound; Save.write(); setIcons(); },
    toggleMusic() { D.music = !D.music; Save.write(); Audio.setMusicOn(D.music); setIcons(); },
  });

  summit.onScreen = (name, sc) => {
    fixNine(sc.root);
    if (name === 'menu') { setIcons(); const g = sc.find('playGlow'); if (g) { LT.cancel(g); LT.rotateZ(g, 360, 18).setRepeat(-1); } }
    refreshVars();
  };

  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('answer', () => G && G.cells.filter(c => c.letter && !c.filled).map(c => ({ i: c.i, ch: c.ch, at: summit.stagePos(c.box) })), 'empty cells (tests)');
  summit.command('state', () => G && { level: G.L, tries: G.tries, mistakes: G.mistakes, sel: G.sel && G.sel.i, empty: G.cells.filter(c => c.letter && !c.filled).length, done: G.done, busy: G.busy, cw: G.cw }, 'level state (tests)');

  summit.go('menu');
  refreshVars();
  setIcons();
}
