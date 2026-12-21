// Word Peaks: swipe the letters on the wheel to fill the crossword.
// Scenes (scenes/*.json) hold the layout; data/levels.json holds the puzzles (made by tools/genwords.mjs).
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. A word that isn't a word costs a move; running out of moves and giving up costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and gives extra moves.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
import LEVELS from '../data/levels.json';

export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const HINT_COST = 30, EXTRA_MOVES = 3;
  const BGS = ['bg_2', 'bg_3', 'bg_4', 'bg_5', 'bg_6', 'bg_473', 'bg_516', 'bg_522'];
  const vumaScore = summit.vuma.score;

  // ---------------------------------------------------------------- wallet and lives
  const wallet = {
    coins: () => D.coins,
    spendCoins: n => { D.coins -= n; Save.write(); },
    losePoints: n => { D.total = Math.max(0, D.total - n); Save.write(); if (vumaScore) vumaScore.penalty(n); },
  };
  const lives = new summit.VumaLives({
    game: 'wordpeaks', lifeCost: LIFE_COST, pointCost: POINT_COST,
    onChange: s => { summit.portal.livesChanged(s); refreshVars(); },
  });

  function refreshVars() {
    const free = lives.free, bought = lives.bought;
    let note = free >= lives.maxFree ? '3 free lives today' : `Free lives refill in ${lives.resetCountdown()}`;
    if (bought) note += `  ·  ${bought} bought`;
    summit.set({
      level: G && !G.left ? G.L : D.level, coins: D.coins, total: D.total, lifeCost: LIFE_COST, pointCost: POINT_COST,
      hintCost: HINT_COST, extraMoves: EXTRA_MOVES, boughtLives: bought, countdown: lives.resetCountdown(), livesNote: note,
    });
    drawHearts();
  }

  function heartsInto(group, size, withCount) {
    if (!group) return;
    group.querySelectorAll('.wp-hearts').forEach(n => n.remove());
    const row = summit.el('div', 'wp-hearts', group);
    for (let i = 0; i < lives.maxFree; i++) {
      const h = summit.img(i < lives.free ? 'assets/icons/heart.png' : 'assets/icons/heart_empty.png', 'wp-heart', row);
      h.style.width = h.style.height = size + 'px';
    }
    if (lives.bought > 0) summit.el('div', 'wp-bought', row, (withCount ? '+' : '+') + lives.bought).style.fontSize = Math.round(size * 0.55) + 'px';
  }
  function drawHearts() {
    const m = summit.screen('menu'), g = summit.screen('game');
    if (m) heartsInto(m.find('menuHearts'), 86, true);
    if (g) heartsInto(g.find('gameHearts'), 70, false);
    summit.popups.forEach(p => p.name === 'fail' && heartsInto(p.find('failHearts'), 96, true));
  }
  setInterval(() => { lives.refresh(); refreshVars(); }, 1000);

  function toast(msg) {
    const t = summit.el('div', 'wp-toast', summit.fxTop, msg);
    LT.set(t, { alpha: 0, y: -30 }); LT.alpha(t, 1, 0.2); LT.moveY(t, 0, 0.3).setEaseOutBack();
    LT.alpha(t, 0, 0.3).setDelay(2.2).setOnComplete(() => t.remove());
  }
  function setIcons() {
    for (const s of [summit.screen('menu'), ...summit.popups]) {
      if (!s) continue;
      const sb = s.find('soundBtn'), mb = s.find('musicBtn');
      if (sb) sb.querySelector('.s-btn-icon').src = summit.asset(D.sound ? 'assets/icons/ic_sound.png' : 'assets/icons/ic_sound_off.png');
      if (mb) mb.querySelector('.s-btn-icon').src = summit.asset(D.music ? 'assets/icons/ic_music.png' : 'assets/icons/ic_music_off.png');
    }
  }

  // ---------------------------------------------------------------- 9-slice art drawn once per size
  // GUI Pro's panels and buttons are small 9-slice images. The editor shows them with CSS border-image; on a scaled
  // stage that can leave hairline seams, so at runtime each one is drawn once at its exact size as a single image.
  const imgs = {}, nineCache = {};
  const loadImg = src => imgs[src] || (imgs[src] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => ok(null); i.src = summit.asset(src); }));
  function nineURL(src, w, h, slice, border, fitHeight = false) {
    const key = [src, w, h, slice, border, fitHeight].join('|');
    if (nineCache[key]) return Promise.resolve(nineCache[key]);
    return loadImg(src).then(img => {
      if (!img) return '';
      const k = 2, c = document.createElement('canvas');
      c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(h * k));
      const g = c.getContext('2d'); g.imageSmoothingQuality = 'high';
      const SW = img.width, SH = img.height;
      let [t, r, b, l] = slice;
      let bt, br, bb, bl;
      // buttons: the art is scaled to the button's height and only stretched across
      if (fitHeight) { const s = c.height / SH; [bt, br, bb, bl] = [t * s, r * s, b * s, l * s]; }
      else [bt, br, bb, bl] = (border || slice).map(v => v * k);
      // borders that cover the whole image leave no middle: keep a 2 px middle to stretch
      if (t + b >= SH) { const cut = (t + b - SH) / 2 + 1; t -= cut; b -= cut; }
      if (l + r >= SW) { const cut = (l + r - SW) / 2 + 1; l -= cut; r -= cut; }
      const sx = [0, l, SW - r, SW], sy = [0, t, SH - b, SH];
      const dx = [0, bl, c.width - br, c.width], dy = [0, bt, c.height - bb, c.height];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) {
        const sw = sx[i + 1] - sx[i], sh = sy[j + 1] - sy[j], dw = dx[i + 1] - dx[i], dh = dy[j + 1] - dy[j];
        if (sw > 0 && sh > 0 && dw > 0 && dh > 0) g.drawImage(img, sx[i], sy[j], sw, sh, dx[i] - (i ? 0.5 : 0), dy[j] - (j ? 0.5 : 0), dw + (i < 2 ? 1 : 0), dh + (j < 2 ? 1 : 0));
      }
      return (nineCache[key] = c.toDataURL('image/png'));
    });
  }
  function fixNine(root) {
    if (!root) return;
    root.querySelectorAll('.s-nine, .s-button').forEach(e => {
      if (e._nine || !e.def) return;
      let src, slice, border, fit = false;
      if (e.classList.contains('s-nine')) { src = e.def.src; slice = e.def.slice; border = e.def.border; }
      else if (e.def.skin && e.def.skin.nine) { src = e.def.skin.nine; slice = e.def.skin.slice; border = e.def.skin.border; fit = true; }
      if (!src) return;
      e._nine = true;
      const sl = Array.isArray(slice) ? slice : [slice ?? 30, slice ?? 30, slice ?? 30, slice ?? 30];
      const bd = border == null ? null : (Array.isArray(border) ? border : [border, border, border, border]);
      nineURL(src, e.def.w, e.def.h, sl, bd, fit).then(url => {
        if (!url) return;
        e.style.borderImage = 'none'; e.style.borderWidth = '0';
        e.style.background = `url("${url}") center / 100% 100% no-repeat`;
      });
    });
  }
  const openPopup = summit.popup.bind(summit);
  summit.popup = (...a) => { const p = openPopup(...a); fixNine(p.root); return p; };

  // ---------------------------------------------------------------- effects (GUI Pro particle art)
  const FXS = ['assets/fx/star_yellow.png', 'assets/fx/star_blue.png', 'assets/fx/star_purple.png', 'assets/fx/star_green.png', 'assets/fx/star_red.png', 'assets/fx/star_white.png'];
  function burst(src, layer, x, y, size, { from = 0.3, to = 1, dur = 0.6, delay = 0 } = {}) {
    const e = summit.img(src, 'wp-fx', layer);
    e.style.width = e.style.height = size + 'px';
    e.style.left = x - size / 2 + 'px'; e.style.top = y - size / 2 + 'px';
    LT.set(e, { scale: from, alpha: 0 });
    LT.alpha(e, 1, 0.08).setDelay(delay);
    LT.scale(e, to, dur * 0.6).setEaseOutBack().setDelay(delay);
    LT.alpha(e, 0, dur * 0.45).setDelay(delay + dur * 0.55).setOnComplete(() => e.remove());
    return e;
  }
  function starBurst(layer, x, y, n = 8, spread = 120, size = 60) {
    for (let i = 0; i < n; i++) {
      const e = summit.img(FXS[i % FXS.length], 'wp-fx', layer);
      const s = size * (0.6 + Math.random() * 0.6);
      e.style.width = e.style.height = s + 'px'; e.style.left = x - s / 2 + 'px'; e.style.top = y - s / 2 + 'px';
      const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = spread * (0.6 + Math.random() * 0.6);
      LT.set(e, { scale: 0.2, rotation: Math.random() * 90 });
      LT.move(e, { x: Math.cos(a) * d, y: Math.sin(a) * d }, 0.6).setEaseOutCubic();
      LT.scale(e, 1, 0.25).setEaseOutBack();
      LT.rotateZ(e, 120, 0.6);
      LT.alpha(e, 0, 0.3).setDelay(0.35).setOnComplete(() => e.remove());
    }
  }
  function starShower(n) {
    const layer = summit.fxTop, W = summit.SW, H = summit.SH;
    for (let i = 0; i < n; i++) {
      const e = summit.img(FXS[i % FXS.length], 'wp-fx', layer);
      const s = 50 + Math.random() * 60;
      e.style.width = e.style.height = s + 'px'; e.style.left = Math.random() * W + 'px'; e.style.top = -90 - Math.random() * 300 + 'px';
      const dur = 2.4 + Math.random() * 1.6, delay = 0.2 + Math.random() * 1;
      LT.set(e, { rotation: Math.random() * 360 });
      LT.move(e, { x: (Math.random() - 0.5) * 280, y: H + 220 }, dur).setEaseInSine().setDelay(delay);
      LT.rotateZ(e, (Math.random() < 0.5 ? -1 : 1) * 360, dur).setDelay(delay);
      LT.alpha(e, 0, 0.5).setDelay(delay + dur - 0.5).setOnComplete(() => e.remove());
    }
  }

  // ---------------------------------------------------------------- levels
  const levelOf = n => LEVELS[(n - 1) % LEVELS.length];
  const bgOf = n => `assets/bg/${BGS[Math.floor((n - 1) / 10) % BGS.length]}.jpg`;
  const movesFor = n => (n <= 10 ? 5 : n <= 60 ? 4 : 3);
  const key = (x, y) => x + ',' + y;
  const CELL_SLICE = [29, 30, 44, 30];
  const BLOCK_COLORS = ['orange', 'blue', 'green', 'purple', 'pink', 'teal', 'yellow', 'red'];
  const blockArt = (p, tile) => nineURL(`assets/ui/block_${BLOCK_COLORS[p.id % BLOCK_COLORS.length]}.png`, tile * 0.94, tile * 0.94, CELL_SLICE, CELL_SLICE.map(v => v * tile * 0.94 / 110));

  let G = null;

  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level, lv = levelOf(L);
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    const startMoves = movesFor(L) + (lives.free === 0 ? EXTRA_MOVES : 0);
    G = {
      L, lv, placed: new Set(run ? run.placed : []), doneWords: new Set(),
      moves: run ? run.moves : startMoves, mistakes: run ? run.mistakes : 0, hints: run ? run.hints : 0,
      done: false, busy: false,
    };
    G.letterAt = new Map();
    G.words = lv.words.map(([w, x, y, d]) => ({ w, cells: [...w].map((ch, i) => key(d === 'h' ? x + i : x, d === 'h' ? y : y + i)) }));
    G.words.forEach(o => o.cells.forEach((k, i) => G.letterAt.set(k, o.w[i])));
    // a block: its cells (grid positions), letters and shape relative to its top-left
    G.pieces = lv.pieces.map((cells, id) => {
      const minX = Math.min(...cells.map(c => c[0])), minY = Math.min(...cells.map(c => c[1]));
      return { id, cells, minX, minY, shape: cells.map(c => [c[0] - minX, c[1] - minY, G.letterAt.get(key(c[0], c[1]))]) };
    });
    saveRun();
    const scene = summit.go('game');
    scene.find('bg').src = summit.asset(bgOf(L));
    summit.set({ moves: G.moves, theme: lv.theme });
    buildGrid(scene);
    buildTray(scene);
    G.words.forEach(o => { if (wordDone(o)) G.doneWords.add(o.w); });
    updateWordsLeft();
    refreshVars();
    Audio.play('start', { vol: 0.8 });
    const rib = scene.find('themeRibbon'); LT.set(rib, { scale: 0.3 }); LT.scale(rib, 1, 0.6).setEaseOutElastic().setDelay(0.15);
    summit.portal.levelStart(L);
    summit.portal.gameplayStart();
    if (G.moves <= 0) setTimeout(outOfMoves, 700);
    if (L === 1 && G.placed.size === 0) setTimeout(startTutorial, 1200);
    if (L === 1 && !D.seenGuide) { D.seenGuide = true; Save.write(); }
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, placed: [...G.placed], moves: G.moves, mistakes: G.mistakes, hints: G.hints };
    Save.write();
  }
  const filled = k => G.pieces.some(p => G.placed.has(p.id) && p.cells.some(c => key(c[0], c[1]) === k));
  const wordDone = o => o.cells.every(filled);
  function updateWordsLeft() {
    const left = G.words.length - G.doneWords.size;
    summit.set({ wordsLeft: left ? `${left} word${left === 1 ? '' : 's'} to build` : 'All words built!' });
  }

  // ---------------------------------------------------------------- the board
  function tileArt(size) {
    const b = CELL_SLICE.map(v => v * size / 110);
    return Promise.all([nineURL('assets/ui/cell_empty.png', size, size, CELL_SLICE, b), nineURL('assets/ui/cell.png', size, size, CELL_SLICE, b), nineURL('assets/ui/cell_gold.png', size, size, CELL_SLICE, b)]);
  }
  function buildGrid(scene) {
    const host = scene.find('grid');
    host.innerHTML = '';
    const { w, h } = G.lv, W = 960, H = 620;
    const step = Math.min(W / w, H / h, 120), size = step * 0.94;
    G.step = step; G.tile = size;
    G.gx = (W - step * w) / 2; G.gy = (H - step * h) / 2;
    G.cells = new Map();
    let i = 0;
    G.letterAt.forEach((ch, k) => {
      const [x, y] = k.split(',').map(Number);
      const el = summit.el('div', 'wp-cell', host);
      summit.place(el, G.gx + x * step + (step - size) / 2, G.gy + y * step + (step - size) / 2, size, size);
      const t = summit.el('div', 'wp-cell-letter', el); t.style.fontSize = Math.round(size * 0.66) + 'px';
      G.cells.set(k, { k, ch, el, t, x, y });
      FX.popIn(el, 0.05 + i++ * 0.01, 0.3);
    });
    tileArt(size).then(([e, f, g]) => { G.art = { e, f, g }; G.cells.forEach(paintCell); });
  }
  function paintCell(c) {
    if (!G.art) return;
    const on = filled(c.k);
    c.el.style.background = `url("${on ? (c.gold ? G.art.g : G.art.f) : G.art.e}") center / 100% 100% no-repeat`;
    c.t.textContent = on ? c.ch : '';
  }
  /** Stage position of a grid position's top-left corner. */
  function gridStage(x, y) {
    const host = summit.screen('game').find('grid');
    const r = host.getBoundingClientRect(), sr = summit.gameStage.getBoundingClientRect();
    return { x: (r.left - sr.left) / summit.sx + G.gx + x * G.step, y: (r.top - sr.top) / summit.sy + G.gy + y * G.step };
  }

  // ---------------------------------------------------------------- the blocks
  function blockEl(p, tile, parent, art) {
    const el = summit.el('div', 'wp-block', parent);
    const cols = Math.max(...p.shape.map(s => s[0])) + 1, rows = Math.max(...p.shape.map(s => s[1])) + 1;
    el.style.width = cols * tile + 'px'; el.style.height = rows * tile + 'px';
    el._tiles = p.shape.map(([x, y, ch]) => {
      const t = summit.el('div', 'wp-btile', el);
      summit.place(t, x * tile + tile * 0.03, y * tile + tile * 0.03, tile * 0.94, tile * 0.94);
      if (art) t.style.background = `url("${art}") center / 100% 100% no-repeat`;
      const l = summit.el('div', 'wp-cell-letter', t, ch); l.style.fontSize = Math.round(tile * 0.62) + 'px';
      return t;
    });
    el._cols = cols; el._rows = rows;
    return el;
  }
  function buildTray(scene) {
    const host = scene.find('tray');
    host.innerHTML = '';
    G.trayHost = host;
    const left = G.pieces.filter(p => !G.placed.has(p.id));
    // shelf packing: the biggest tile size (up to the board's) at which every block fits the tray
    const W = 1000, H = 690, gap = 40;
    let tile = Math.min(G.step, 104), spots;
    const order = left.slice().sort((a, b) => (b.shape.length - a.shape.length) || a.id - b.id);
    for (; tile >= 40; tile -= 4) {
      spots = []; let x = 0, y = 0, rowH = 0, ok = true;
      for (const p of order) {
        const cols = Math.max(...p.shape.map(s => s[0])) + 1, rows = Math.max(...p.shape.map(s => s[1])) + 1;
        const w = cols * tile, h = rows * tile;
        if (x + w > W) { x = 0; y += rowH + gap; rowH = 0; }
        if (y + h > H) { ok = false; break; }
        spots.push({ p, x, y, w, h }); x += w + gap; rowH = Math.max(rowH, h);
      }
      if (ok) break;
    }
    G.trayTile = tile;
    // centre each row
    const rows = {}; spots.forEach(s => (rows[s.y] = rows[s.y] || []).push(s));
    Object.values(rows).forEach(r => { const used = r[r.length - 1].x + r[r.length - 1].w, off = (W - used) / 2; r.forEach(s => (s.x += off)); });
    const used = Math.max(...spots.map(s => s.y + s.h), 0), offY = Math.max(0, (H - used) / 2);
    G.blocks = new Map();
    Promise.all(spots.map(s => blockArt(s.p, tile))).then(arts => {
      spots.forEach((s, i) => {
        const el = blockEl(s.p, tile, host, arts[i]);
        el.style.left = s.x + 'px'; el.style.top = s.y + offY + 'px';
        el._home = { x: s.x, y: s.y + offY };
        el._p = s.p;
        G.blocks.set(s.p.id, el);
        FX.popIn(el, 0.25 + i * 0.05, 0.35);
      });
    });
    wireTray(host);
  }

  function wireTray(host) {
    let drag = null;
    host.onpointerdown = ev => {
      if (!G || G.busy || G.done || drag) return;
      const el = ev.target.closest('.wp-block');
      if (!el || !el._p) return;
      ev.preventDefault();
      stopTutorial();
      Audio.unlock(); Audio.play('l2');
      const p = el._p, sc = summit.screen('game');
      // the dragged copy lives in the scene's effects layer, at the board's tile size
      const ghost = blockEl(p, G.step, sc.fx, null);
      ghost.classList.add('wp-ghost');
      blockArt(p, G.step).then(u => ghost._tiles.forEach(t => (t.style.background = `url("${u}") center / 100% 100% no-repeat`)));
      // grab point inside the block (as a fraction), so the block doesn't jump under the finger
      const r = el.getBoundingClientRect();
      const fx = (ev.clientX - r.left) / r.width, fy = (ev.clientY - r.top) / r.height;
      el.classList.add('wp-lift');
      drag = { el, p, ghost, fx, fy, id: ev.pointerId };
      try { host.setPointerCapture(ev.pointerId); } catch (e) {}
      move(ev);
      LT.set(ghost, { scale: 0.7 }); LT.scale(ghost, 1.05, 0.18).setEaseOutBack();
    };
    const move = ev => {
      if (!drag || ev.pointerId !== drag.id) return;
      const s = summit.toStage(ev.clientX, ev.clientY);
      const w = drag.ghost._cols * G.step, h = drag.ghost._rows * G.step;
      // lift the block above the finger so it can be seen
      drag.left = s.x - drag.fx * w; drag.top = s.y - drag.fy * h - 120;
      drag.ghost.style.left = drag.left + 'px'; drag.ghost.style.top = drag.top + 'px';
      highlightDrop(drag);
    };
    host.onpointermove = move;
    const up = ev => {
      if (!drag || ev.pointerId !== drag.id) return;
      const d = drag; drag = null;
      clearHighlight();
      dropBlock(d, ev.type === 'pointerup');
    };
    host.onpointerup = up; host.onpointercancel = up;
  }

  /** Where the dragged block would land: the grid position of its top-left tile, and whether it fits / is right. */
  function target(d) {
    const g = gridStage(0, 0);
    const gx = Math.round((d.left - g.x) / G.step), gy = Math.round((d.top - g.y) / G.step);
    const spots = d.p.shape.map(([x, y, ch]) => ({ k: key(gx + x, gy + y), ch }));
    const fits = spots.every(s => G.letterAt.has(s.k) && !filled(s.k));
    const right = fits && spots.every(s => G.letterAt.get(s.k) === s.ch);
    const near = Math.hypot(d.left - (g.x + gx * G.step), d.top - (g.y + gy * G.step)) < G.step * 0.6;
    return { gx, gy, spots, fits: fits && near, right: right && near };
  }
  let lit = [];
  function highlightDrop(d) {
    clearHighlight();
    const t = target(d);
    if (!t.fits) return;
    t.spots.forEach(s => { const c = G.cells.get(s.k); c.el.classList.add('wp-hover'); lit.push(c); });
  }
  function clearHighlight() { lit.forEach(c => c.el.classList.remove('wp-hover')); lit = []; }

  function dropBlock(d, released) {
    const t = released ? target(d) : { fits: false };
    if (t.fits && t.right) return placeBlock(d.p, d.ghost, d.el, t);
    if (t.fits && !t.right) {
      // a real spot on the board, but the letters don't belong there: costs a move
      G.moves = Math.max(0, G.moves - 1); G.mistakes++;
      summit.set({ moves: G.moves });
      Audio.play('wrong'); summit.vibrate(70);
      const sc = summit.screen('game');
      t.spots.forEach(s => { const c = G.cells.get(s.k); c.el.classList.add('wp-bad'); setTimeout(() => c.el.classList.remove('wp-bad'), 450); });
      FX.shake(d.ghost, 16, 0.35);
      FX.shake(sc.find('movesBar'), 10, 0.4);
      const at = summit.stagePos(sc.find('movesBar'));
      FX.floatText(sc.fx, at.x, at.y + 70, '−1 move', 'wp-minus');
      saveRun();
      setTimeout(() => returnBlock(d), 380);
      if (G.moves <= 0) { G.busy = true; setTimeout(outOfMoves, 900); }
      return;
    }
    returnBlock(d);
  }
  function returnBlock(d) {
    const home = summit.stagePos(d.el), gw = d.ghost._cols * G.step, gh = d.ghost._rows * G.step;
    const from = { x: parseFloat(d.ghost.style.left) + gw / 2, y: parseFloat(d.ghost.style.top) + gh / 2 };
    LT.move(d.ghost, { x: home.x - from.x, y: home.y - from.y }, 0.25).setEaseOutCubic();
    LT.scale(d.ghost, G.trayTile / G.step, 0.25).setOnComplete(() => { d.ghost.remove(); d.el.classList.remove('wp-lift'); FX.pop(d.el, 0.15); });
    Audio.play('u2', { vol: 0.6 });
  }

  function placeBlock(p, ghost, el, t) {
    G.busy = true;
    const at = gridStage(t.gx, t.gy);
    const from = { x: parseFloat(ghost.style.left), y: parseFloat(ghost.style.top) };
    LT.cancel(ghost);
    LT.move(ghost, { x: at.x - from.x, y: at.y - from.y }, 0.14).setEaseOutQuad();
    LT.scale(ghost, 1, 0.14).setOnComplete(() => {
      ghost.remove();
      if (el) { el.remove(); G.blocks.delete(p.id); }
      G.placed.add(p.id);
      const sc = summit.screen('game');
      p.cells.forEach(([x, y]) => { const c = G.cells.get(key(x, y)); paintCell(c); FX.pop(c.el, 0.22, 0.3); });
      const mid = gridStage(t.gx + (ghost._cols / 2), t.gy + (ghost._rows / 2));
      burst('assets/fx/glow.png', sc.fx, mid.x, mid.y, G.step * 2.6, { from: 0.3, dur: 0.45 });
      starBurst(sc.fx, mid.x, mid.y, 5, 80, 44);
      Audio.play('l' + Math.min(7, 3 + p.shape.length));
      summit.vibrate(15);
      // words finished by this block
      const newly = G.words.filter(o => !G.doneWords.has(o.w) && wordDone(o));
      newly.forEach((o, n) => setTimeout(() => celebrateWord(o), 120 + n * 380));
      updateWordsLeft();
      G.busy = false;
      saveRun();
      setTimeout(checkWin, 300 + newly.length * 380 + 500);
    });
  }

  function celebrateWord(o) {
    G.doneWords.add(o.w);
    updateWordsLeft();
    const sc = summit.screen('game');
    Audio.play('right');
    if (o.w.length >= 6) setTimeout(() => Audio.play(Math.random() < 0.5 ? 'v_wow1' : 'v_cool1', { vol: 0.9 }), 220);
    else if (o.w.length === 5) setTimeout(() => Audio.play('v_cool2', { vol: 0.8 }), 220);
    o.cells.forEach((k, i) => setTimeout(() => {
      const c = G.cells.get(k); c.gold = true; paintCell(c);
      LT.cancel(c.el); LT.set(c.el, { scale: 1 }); LT.scale(c.el, 1.25, 0.32).setEasePunch();
      if (i === o.cells.length - 1) {
        const at = summit.stagePos(c.el);
        starBurst(sc.fx, at.x, at.y, 8, 110, 54);
        FX.floatText(sc.fx, at.x, at.y - 60, '+' + o.w.length * 10, 'wp-plus');
        setTimeout(() => o.cells.forEach(kk => { const cc = G.cells.get(kk); if (!G.done) { cc.gold = false; paintCell(cc); } }), 650);
      }
    }, i * 60));
    // the word shows on the theme ribbon for a moment
    const tip = summit.el('div', 'wp-wordpop', sc.fx, o.w);
    const r = summit.stagePos(sc.find('themeRibbon'));
    tip.style.left = r.x + 'px'; tip.style.top = r.y + 90 + 'px';
    LT.set(tip, { scale: 0.3, alpha: 0 }); LT.alpha(tip, 1, 0.12); LT.scale(tip, 1, 0.35).setEaseOutBack();
    LT.moveY(tip, -40, 0.9).setDelay(0.4); LT.alpha(tip, 0, 0.3).setDelay(1).setOnComplete(() => tip.remove());
  }

  // ---------------------------------------------------------------- hint: one block flies to its place
  function useHint() {
    if (!G || G.busy || G.done) return;
    if (D.coins < HINT_COST) { toast(`A hint costs ${HINT_COST} coins`); FX.shake(summit.screen('game').find('hintBtn'), 10); return; }
    const left = G.pieces.filter(p => !G.placed.has(p.id));
    if (!left.length) return;
    // prefer a block that finishes a word soonest
    const score = p => Math.min(...G.words.filter(o => !G.doneWords.has(o.w)).map(o => o.cells.filter(k => !filled(k) && !p.cells.some(c => key(c[0], c[1]) === k)).length), 99);
    const p = left.sort((a, b) => score(a) - score(b))[0];
    const el = G.blocks.get(p.id);
    if (!el) return;
    D.coins -= HINT_COST; G.hints++; Save.write(); refreshVars();
    Audio.play('hint');
    stopTutorial();
    const sc = summit.screen('game'), at = summit.stagePos(el);
    const ghost = blockEl(p, G.step, sc.fx, null); ghost.classList.add('wp-ghost');
    blockArt(p, G.step).then(u => ghost._tiles.forEach(t => (t.style.background = `url("${u}") center / 100% 100% no-repeat`)));
    ghost.style.left = at.x - ghost._cols * G.step / 2 + 'px'; ghost.style.top = at.y - ghost._rows * G.step / 2 + 'px';
    el.classList.add('wp-lift');
    burst('assets/fx/star_light.png', sc.fx, at.x, at.y, 300, { from: 0.2, dur: 0.6 });
    const tgt = { gx: p.minX, gy: p.minY };
    const dest = gridStage(p.minX, p.minY), from = { x: parseFloat(ghost.style.left), y: parseFloat(ghost.style.top) };
    G.busy = true;
    LT.move(ghost, { x: dest.x - from.x, y: dest.y - from.y }, 0.6).setEaseInOutCubic().setOnComplete(() => {
      ghost.style.left = dest.x + 'px'; ghost.style.top = dest.y + 'px'; LT.set(ghost, { x: 0, y: 0 });
      placeBlock(p, ghost, el, tgt);
    });
  }

  // ---------------------------------------------------------------- tutorial (level 1): the hand drags a block into place
  let tut = null;
  function startTutorial() {
    if (!G || G.L !== 1 || G.placed.size || !G.blocks || !G.blocks.size) return;
    const p = G.pieces.filter(q => !G.placed.has(q.id)).sort((a, b) => b.shape.length - a.shape.length)[0];
    const el = G.blocks.get(p.id); if (!el) return;
    const sc = summit.screen('game');
    const hand = summit.img('assets/icons/hand.png', 'wp-hand', sc.fx);
    tut = { hand, alive: true };
    const tip = summit.el('div', 'wp-tip', sc.fx, 'Drag the blocks onto the board!');
    LT.set(tip, { alpha: 0 }); LT.alpha(tip, 1, 0.3); tut.tip = tip;
    const run = () => {
      if (!tut || !tut.alive) return;
      const a = summit.stagePos(el), b0 = gridStage(p.minX, p.minY);
      const b = { x: b0.x + G.step * 0.5, y: b0.y + G.step * 0.5 };
      hand.style.left = a.x - 20 + 'px'; hand.style.top = a.y - 10 + 'px';
      LT.cancel(hand); LT.set(hand, { x: 0, y: 0, alpha: 0, scale: 1.2 });
      LT.alpha(hand, 1, 0.2); LT.scale(hand, 1, 0.25).setDelay(0.1);
      LT.move(hand, { x: b.x - a.x, y: b.y - a.y }, 1.1).setEaseInOutSine().setDelay(0.5);
      LT.alpha(hand, 0, 0.25).setDelay(1.8);
      tut.timer = setTimeout(run, 2400);
    };
    run();
  }
  function stopTutorial() {
    if (!tut) return;
    tut.alive = false; clearTimeout(tut.timer); tut.hand.remove(); if (tut.tip) tut.tip.remove(); tut = null;
  }

  // ---------------------------------------------------------------- win
  function checkWin() {
    if (!G || G.done || G.placed.size < G.pieces.length) return;
    G.done = true;
    const L = G.L, movesLeft = G.moves;
    const stars = G.mistakes === 0 && G.hints === 0 ? 3 : G.mistakes <= 2 ? 2 : 1;
    const wordPts = G.words.reduce((s, o) => s + o.w.length * 10, 0);
    const points = Math.max(10, wordPts + movesLeft * 20 + (G.mistakes === 0 ? 50 : 0) - G.hints * 15);
    const earned = 5 + stars * 5 + (L % 10 === 0 ? 20 : 0);
    D.total += points; D.coins += earned;
    D.best[L] = Math.max(D.best[L] || 0, stars);
    D.level = L + 1; D.run = null;
    Save.write();
    if (vumaScore) vumaScore.levelComplete({ level: L, points, total: D.total });
    summit.portal.levelComplete(L, points);
    summit.portal.submitScore(D.total);
    summit.portal.gameplayStop();
    // the board does a wave of gold, then the popup
    const sc = summit.screen('game');
    const cells = [...G.cells.values()].sort((a, b) => a.x + a.y - (b.x + b.y));
    cells.forEach((c, i) => setTimeout(() => {
      c.gold = true; paintCell(c); FX.pop(c.el, 0.3, 0.35);
      if (i % 3 === 0) { const at = summit.stagePos(c.el); starBurst(sc.fx, at.x, at.y, 3, 70, 40); }
    }, i * 30));
    setTimeout(() => { Audio.play('welldone'); }, cells.length * 30 + 100);
    setTimeout(() => openWin({ stars, points, earned, movesLeft }), cells.length * 30 + 900);
  }

  function openWin({ stars, points, earned, movesLeft }) {
    const statLine = `${G.lv.theme}  ·  ` + (G.mistakes === 0 ? 'no mistakes' : `${G.mistakes} mistake${G.mistakes === 1 ? '' : 's'}`);
    Audio.play('win'); Audio.duck(3);
    setTimeout(() => Audio.play(['v_victory1', 'v_victory2', 'v_victory3'][Math.floor(Math.random() * 3)], { vol: 0.9 }), 600);
    const p = summit.popup('win', { points, earned, statLine }, {
      calls: {
        next: pp => { pp.close(); startLevel(true); },
        home: pp => { pp.close(); G.left = true; summit.go('menu'); },
      },
    });
    const rays = p.find('rays'), glow = p.find('glow');
    LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 0.55, 0.5).setDelay(0.15); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.15);
    LT.rotateZ(rays, 360, 24).setRepeat(-1);
    LT.alpha(glow, 0.7, 0.4).setDelay(0.2); LT.scale(glow, 1.12, 1.4).setEaseInOutSine().setLoopPingPong().setDelay(0.4);
    const rib = p.find('ribbon');
    LT.set(rib, { scale: 0.2 }); LT.scale(rib, 1, 0.55).setEaseOutBack().setDelay(0.25);
    ['s1', 's2', 's3'].forEach((id, i) => {
      const s = p.find(id);
      if (i >= stars) { s.src = summit.asset('assets/icons/star_off.png'); }
      const t = 0.55 + i * 0.3;
      LT.set(s, { scale: 0 });
      LT.scale(s, 1, 0.7).setEaseOutElastic().setDelay(t);
      if (i < stars) setTimeout(() => {
        Audio.play('collect1', { rate: 1 + i * 0.12 });
        const at = summit.stagePos(s);
        burst('assets/fx/star_light.png', summit.fxTop, at.x, at.y, 420, { from: 0.2, dur: 0.7 });
        burst('assets/fx/circle_line_blue.png', summit.fxTop, at.x, at.y, 360, { from: 0.2, dur: 0.6 });
        starBurst(summit.fxTop, at.x, at.y, 10, 160, 70);
      }, t * 1000);
    });
    const pts = p.find('pts'), t0 = performance.now() + 600;
    const tick = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / 1000)); pts.textContent = `+${Math.round(points * (1 - Math.pow(1 - k, 3)))} POINTS`; if (k < 1 && !p.closed) requestAnimationFrame(tick); };
    tick();
    starShower(stars === 3 ? 40 : stars === 2 ? 28 : 18);
    setTimeout(() => {
      Audio.play('coin');
      summit.fly('assets/icons/coin.png', p.find('earnCoin'), summit.screen('game').find('coinIcon'), 7, {
        size: 76, onLand: () => Audio.play('coindone', { vol: 0.4 }),
        onDone: () => { refreshVars(); FX.pop(summit.screen('game').find('coinBar'), 0.2); },
      });
    }, 1700);
  }

  // ---------------------------------------------------------------- out of moves, lives
  function outOfMoves() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    G.busy = true;
    Audio.play('v_fail', { vol: 0.8 });
    const useBought = lives.bought > 0;
    const failMsg = useBought
      ? `Use one of your bought lives to keep this board with +${EXTRA_MOVES} moves, or give up and start it again.`
      : `Keep this board with +${EXTRA_MOVES} moves, or give up and start it again.`;
    const p = summit.popup('fail', { failMsg }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('continue'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('collect2');
          G.moves += EXTRA_MOVES; G.busy = false;
          summit.set({ moves: G.moves }); refreshVars(); saveRun();
          pp.close();
          FX.pop(summit.screen('game').find('movesBar'), 0.3);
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
    if (useBought) p.text('continue', `+${EXTRA_MOVES} MOVES`, 'use a bought life');
    heartsInto(p.find('failHearts'), 96, true);
  }
  function openNoLives() {
    summit.popup('nolives', {}, {
      calls: {
        buyAndPlay: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('collect2'); refreshVars();
          pp.close(); setTimeout(() => startLevel(false), 300);
        },
        closeHome: pp => { pp.close(); if (G) G.left = true; summit.go('menu'); },
      },
    });
  }
  function openShop() {
    summit.popup('shop', {}, {
      calls: {
        buyLife: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins · win levels to earn more`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('collect2'); refreshVars();
          const at = summit.stagePos(pp.find('icon')); starBurst(summit.fxTop, at.x, at.y, 10, 150, 64); FX.pop(pp.find('icon'), 0.3);
          toast('Life bought!');
        },
      },
    });
  }
  function openHowTo() {
    const p = summit.popup('howto');
    // a tiny board: the block C-A slides in next to T
    const host = p.find('demo'), tile = 110;
    Promise.all([blockArt({ id: 1 }, tile), blockArt({ id: 0 }, tile)]).then(([art, art2]) => {
      const fixed = blockEl({ shape: [[0, 0, 'T']] }, tile, host, art); fixed.style.left = '255px'; fixed.style.top = '125px';
      const mv = blockEl({ shape: [[0, 0, 'C'], [1, 0, 'A']] }, tile, host, art2); mv.style.left = '35px'; mv.style.top = '125px';
      const loop = () => { if (p.closed) return; LT.set(mv, { x: -40, y: 160, alpha: 1 }); LT.move(mv, { x: 0, y: 0 }, 0.7).setEaseOutBack().setDelay(0.3); LT.alpha(mv, 0.2, 0.3).setDelay(2); setTimeout(loop, 2600); };
      loop();
    });
  }
  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop, howTo: openHowTo, hint: useHint,
    pause() {
      if (!G || G.done) return;
      summit.popup('pause', {}, { calls: { pauseHome: pp => { pp.close(); saveRun(); G.left = true; summit.portal.gameplayStop(); summit.go('menu'); } } });
      setIcons();
    },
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
      stopTutorial();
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
    if (name === 'menu') { sc.find('bg').src = summit.asset(bgOf(D.level)); setIcons(); stopTutorial(); }
    refreshVars();
  };

  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('blocks', () => G && { step: G.step, grid: gridStage(0, 0), blocks: [...G.blocks.values()].map(el => ({ id: el._p.id, minX: el._p.minX, minY: el._p.minY, cols: el._cols, rows: el._rows, at: summit.stagePos(el) })) }, 'block positions (tests)');
  summit.command('solve', () => { if (!G) return 'no board'; G.pieces.forEach(p => G.placed.add(p.id)); G.cells.forEach(paintCell); G.blocks.forEach(b => b.remove()); checkWin(); return 'solved'; }, 'solve the board');

  summit.go('menu');
  refreshVars();
  setIcons();
}
