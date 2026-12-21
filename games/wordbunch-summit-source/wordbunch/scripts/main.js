// Word Bunch: tap two words that belong together to join them, and join every word with its category card.
// Words that fit no group go in the bin. A wrong pair (or binning a real word) costs a mistake.
// Scenes (scenes/*.json) hold the layout (made by tools/genscenes.py from the asset kit's UI Portrait presets);
// data/levels.json holds the levels (tools/genlevels.py from tools/bunch_cats.py).
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Running out of mistakes and starting the board again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and allows more mistakes.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
import LEVELS from '../data/levels.json';

export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const HINT_COST = 30, EXTRA_TRIES = 2;
  const vumaScore = summit.vuma.score;
  const COLORS = ['blue', 'green', 'orange', 'pink', 'purple', 'teal'];
  const SHADE = { blue: '#1e5fc0', green: '#1d8a3c', orange: '#c46a10', pink: '#c23a62', purple: '#6432c4', teal: '#0d7d77' };
  const TS = [72, 76, 80, 74];   // 9-slice of the white rounded tile
  // the tile art has a soft shadow round the card: the visible card is inset by these (in tile pixels at k = 1)
  const INSET = { l: 29, t: 25, r: 31, b: 34 };

  // ---------------------------------------------------------------- wallet and lives
  const wallet = {
    coins: () => D.coins,
    spendCoins: n => { D.coins -= n; Save.write(); },
    losePoints: n => { D.total = Math.max(0, D.total - n); Save.write(); if (vumaScore) vumaScore.penalty(n); },
  };
  const lives = new summit.VumaLives({
    game: 'wordbunch', lifeCost: LIFE_COST, pointCost: POINT_COST,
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
    group.querySelectorAll('.wb-hearts').forEach(n => n.remove());
    const row = summit.el('div', 'wb-hearts', group);
    for (let i = 0; i < lives.maxFree; i++) {
      const h = summit.img(i < lives.free ? 'assets/icons/heart.png' : 'assets/icons/heart_off.png', 'wb-heart', row);
      h.style.width = size + 'px'; h.style.height = size * 0.875 + 'px';
    }
    if (lives.bought > 0) summit.el('div', 'wb-bought', row, '+' + lives.bought).style.fontSize = Math.round(size * 0.6) + 'px';
  }
  function drawHearts() {
    const m = summit.screen('menu'), g = summit.screen('game');
    if (m) heartsInto(m.find('menuHearts'), 84);
    if (g) heartsInto(g.find('gameHearts'), 62);
    summit.popups.forEach(p => p.name === 'fail' && heartsInto(p.find('failHearts'), 64));
  }
  setInterval(() => { lives.refresh(); refreshVars(); }, 1000);

  function toast(msg) {
    const t = summit.el('div', 'wb-toast', summit.fxTop, msg);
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
  const tileURL = (color, w, h, k) => nineURL(`assets/ui/${color === 'white' ? 'tile' : 'tile_' + color}.png`, w, h, TS, TS.map(v => v * k));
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
    const e = summit.img(src, 'wb-fx', layer);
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
      const e = summit.img(SPARK[i % SPARK.length], 'wb-fx', layer);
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
      const e = summit.img(CONFETTI[i % CONFETTI.length], 'wb-fx', layer);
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
      const e = summit.img(CONFETTI[i % CONFETTI.length], 'wb-fx', layer);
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
  const levelOf = n => LEVELS[(n - 1) % LEVELS.length];
  const bgOf = n => `assets/bg/bg_${(Math.floor((n - 1) / 10) % 6) + 1}.jpg`;
  const triesFor = n => (n <= 5 ? 5 : 4);
  // a small seeded shuffle so a level's first layout is the same every time
  function seeded(seed) { let s = seed >>> 0 || 1; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }
  function shuffled(arr, rnd = Math.random) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }

  // Items: "c<g>" = category card of group g, "w<g>_<i>" = word i of group g, "d<i>" = decoy word i.
  // A unit is a pile of items on the board (one item, or words already joined).
  const groupOf = k => (k[0] === 'd' ? -1 : +k.slice(1).split('_')[0]);
  const wordOf = (lv, k) => (k[0] === 'd' ? lv.decoys[+k.slice(1)] : k[0] === 'c' ? lv.groups[+k.slice(1)].name : lv.groups[groupOf(k)].words[+k.split('_')[1]]);

  let G = null;

  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    stopTutorial();
    const L = D.level, lv = levelOf(L);
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    let units;
    if (run) units = run.units;
    else {
      const items = [];
      lv.groups.forEach((g, gi) => { items.push('c' + gi); g.words.forEach((w, i) => items.push(`w${gi}_${i}`)); });
      lv.decoys.forEach((w, i) => items.push('d' + i));
      units = shuffled(items, seeded(L * 7919)).map(k => [k]);
    }
    G = {
      L, lv, done: false, busy: false, sel: null,
      units: units.map((items, id) => ({ id, items: items.slice() })), nextId: units.length,
      solved: run ? run.solved.slice() : [],
      tries: run ? run.tries : triesFor(L) + (lives.free === 0 ? EXTRA_TRIES : 0),
      maxTries: run ? run.maxTries : triesFor(L) + (lives.free === 0 ? EXTRA_TRIES : 0),
      mistakes: run ? run.mistakes : 0, hints: run ? run.hints : 0,
    };
    saveRun();
    const scene = summit.go('game');
    scene.find('bg').src = summit.asset(bgOf(L));
    scene.find('trashBtn').classList.toggle('s-hidden', !lv.decoys.length);
    G.board = scene.find('board');
    G.board.innerHTML = '';
    G.units.forEach(u => makeUnitEl(u));
    layout(true);
    drawTries(false);
    updateGroups();
    refreshVars();
    Audio.play('popup', { vol: 0.6 });
    summit.portal.levelStart(L);
    summit.portal.gameplayStart();
    if (G.tries <= 0) setTimeout(outOfTries, 700);
    if (L === 1 && !G.solved.length && G.units.length === G.lv.groups.reduce((s, g) => s + g.words.length + 1, 0)) setTimeout(startTutorial, 1100);
    if (L === 1 && !D.seenGuide) { D.seenGuide = true; Save.write(); }
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, units: G.units.map(u => u.items), solved: G.solved, tries: G.tries, maxTries: G.maxTries, mistakes: G.mistakes, hints: G.hints };
    Save.write();
  }
  function updateGroups() { summit.set({ groupsText: `${G.solved.length} / ${G.lv.groups.length}` }); }

  // ---------------------------------------------------------------- tiles
  // A word tile is the white card with the word. Joined words show as a stack with a count. A category card is
  // coloured, with the category's icon and name, and counts the words joined to it: "2/4".
  const measure = document.createElement('canvas').getContext('2d');
  function textW(t, size) { measure.font = `${size}px Tajawal, system-ui, sans-serif`; return measure.measureText(t).width; }
  function unitInfo(u) {
    const lv = G.lv, cat = u.items.find(k => k[0] === 'c');
    const words = u.items.filter(k => k[0] !== 'c');
    const gi = groupOf(u.items[0]);
    if (cat) {
      const g = lv.groups[gi];
      return { kind: 'cat', gi, color: COLORS[gi % COLORS.length], name: g.name.toUpperCase(), icon: `assets/cat/${g.icon}.png`, count: words.length, total: g.words.length };
    }
    const last = words[words.length - 1];
    return { kind: words.length > 1 ? 'pile' : 'word', gi, color: 'white', name: wordOf(lv, last), count: words.length };
  }
  // size of a unit's card at scale s (tile pixels include the shadow margin)
  function unitSize(info, s) {
    const font = 46 * s, h = 132 * s, k = 0.46 * s;
    let inner = textW(info.name, font) + 64 * s;
    if (info.kind === 'cat') inner += 74 * s + 96 * s;      // icon + "2/4" badge
    if (info.kind === 'pile') inner += 18 * s;
    const pad = (INSET.l + INSET.r) * k;
    return { w: Math.round(Math.max(inner, 190 * s) + pad), h: Math.round(h), k, font };
  }
  function makeUnitEl(u) {
    const e = summit.el('div', 'wb-tile', G.board);
    e._u = u; u.el = e;
    e.addEventListener('pointerdown', ev => { ev.preventDefault(); ev.stopPropagation(); Audio.unlock(); tapUnit(u); });
    return e;
  }
  function paintUnit(u, s, color) {
    const info = unitInfo(u), sz = unitSize(info, s), e = u.el;
    u.info = info; u.w = sz.w; u.h = sz.h;
    e.style.width = sz.w + 'px'; e.style.height = sz.h + 'px';
    e.innerHTML = '';
    const col = color || (u === (G && G.sel) ? 'sel' : info.color);
    const k = sz.k, ins = { l: INSET.l * k, t: INSET.t * k, r: INSET.r * k, b: INSET.b * k };
    if (info.kind === 'pile') {           // a second card peeking out behind: these words are joined
      const back = summit.el('div', 'wb-back', e);
      back.style.inset = '0'; tileURL('sky', sz.w, sz.h, k).then(url => (back.style.background = `url("${url}") center / 100% 100% no-repeat`));
    }
    const face = summit.el('div', 'wb-face', e);
    tileURL(col, sz.w, sz.h, k).then(url => (face.style.background = `url("${url}") center / 100% 100% no-repeat`));
    const body = summit.el('div', 'wb-body', face);
    Object.assign(body.style, { left: ins.l + 'px', top: ins.t + 'px', right: ins.r + 'px', bottom: ins.b + 'px' });
    if (info.kind === 'cat') {
      const ic = summit.img(info.icon, 'wb-icon', body);
      ic.style.height = 60 * s + 'px'; ic.style.width = 70 * s + 'px';
    }
    const t = summit.el('div', 'wb-word', body, info.name);
    t.style.fontSize = sz.font + 'px';
    const shade = SHADE[col];
    if (info.kind === 'cat' || col !== 'white' && col !== 'sel') { t.style.color = '#fff'; t.style.textShadow = `0 ${3 * s}px 0 ${shade || '#1e5fc0'}`; }
    if (info.kind === 'cat') {
      const b = summit.el('div', 'wb-count', body, `${info.count}/${info.total}`);
      b.style.fontSize = 32 * s + 'px'; b.style.color = SHADE[info.color]; b.style.minWidth = 84 * s + 'px'; b.style.height = 56 * s + 'px';
    }
    if (info.kind === 'pile') {
      const b = summit.el('div', 'wb-pilecount', e, String(info.count));
      const bs = 58 * s; Object.assign(b.style, { width: bs + 'px', height: bs + 'px', fontSize: 34 * s + 'px', right: ins.r - bs * 0.3 + 'px', top: ins.t - bs * 0.45 + 'px' });
    }
    return sz;
  }
  // Rows of cards, each row centred; the scale is the biggest at which everything fits the board.
  function layout(first) {
    const BW = 1000, BH = 1180, gapY = 4;
    let s = 1.3, rows;
    for (; s >= 0.55; s -= 0.04) {
      rows = []; let row = [], x = 0;
      for (const u of G.units) {
        const sz = unitSize(unitInfo(u), s);
        if (row.length && x + sz.w > BW) { rows.push(row); row = []; x = 0; }
        if (sz.w > BW) { rows = null; break; }
        row.push({ u, ...sz }); x += sz.w;
      }
      if (!rows) continue;
      if (row.length) rows.push(row);
      const h = rows.length * (132 * s + gapY);
      if (h <= BH) break;
    }
    G.scale = s;
    const rowH = 132 * s + gapY, top = Math.max(0, (BH - rows.length * rowH) / 2);
    let i = 0;
    rows.forEach((r, ri) => {
      const used = r.reduce((a, c) => a + c.w, 0);
      let x = (BW - used) / 2;
      r.forEach(c => {
        const u = c.u;
        paintUnit(u, s);
        u.x = x; u.y = top + ri * rowH;
        if (first) {
          u.el.style.transition = 'none';
          u.el.style.left = u.x + 'px'; u.el.style.top = u.y + 'px';
          FX.popIn(u.el, 0.05 + i++ * 0.025, 0.35);
        } else {
          u.el.style.transition = '';
          u.el.style.left = u.x + 'px'; u.el.style.top = u.y + 'px';
        }
        x += c.w;
      });
    });
    if (first) requestAnimationFrame(() => G.units.forEach(u => (u.el.style.transition = '')));
  }
  const centreOf = u => ({ x: u.x + u.w / 2, y: u.y + u.h / 2 });
  function stageOf(u) { return summit.stagePos(u.el); }

  // ---------------------------------------------------------------- tapping
  function select(u) {
    const old = G.sel; G.sel = u;
    if (old && old.el) { paintUnit(old, G.scale); old.el.classList.remove('wb-lift'); }
    if (u) { paintUnit(u, G.scale); u.el.classList.add('wb-lift'); }
  }
  function tapUnit(u) {
    if (!G || G.busy || G.done || !G.units.includes(u)) return;
    stopTutorial(true);
    if (!G.sel) { Audio.play('click'); select(u); FX.pop(u.el, 0.12, 0.3); return; }
    if (G.sel === u) { Audio.play('close', { vol: 0.5 }); select(null); return; }
    const a = G.sel;
    select(null);
    const ga = groupOf(a.items[0]), gb = groupOf(u.items[0]);
    if (ga >= 0 && ga === gb) join(a, u);
    else mistake([a, u], ga < 0 || gb < 0 ? 'That word fits no group' : 'Not the same group');
  }
  // a joins b: a flies onto b, then b shows the bigger pile
  function join(a, b, fromHint) {
    G.busy = true;
    // the category card always stays: piles join the card, not the other way round
    if (a.items.some(k => k[0] === 'c')) [a, b] = [b, a];
    a.el.style.zIndex = 5;
    a.el.style.left = b.x + (b.w - a.w) / 2 + 'px'; a.el.style.top = b.y + 'px';
    LT.scale(a.el, 0.7, 0.28).setDelay(0.08);
    setTimeout(() => {
      b.items.push(...a.items);
      a.el.remove();
      G.units.splice(G.units.indexOf(a), 1);
      const count = b.items.filter(k => k[0] !== 'c').length;
      Audio.play('merge', { rate: 0.9 + Math.min(count, 6) * 0.08 });
      paintUnit(b, G.scale);
      FX.pop(b.el, 0.2, 0.4);
      const at = stageOf(b);
      const sc = summit.screen('game');
      sparkBurst(sc.fx, at.x, at.y, 6, 110, 64);
      burst('assets/fx/ring.png', sc.fx, at.x, at.y, b.w * 0.9, { from: 0.4, dur: 0.45 });
      const info = unitInfo(b);
      if (info.kind === 'cat' && info.count === info.total) { saveRun(); setTimeout(() => solveGroup(b), 260); }
      else { layout(false); G.busy = false; saveRun(); }
      if (!fromHint) FX.floatText(sc.fx, at.x, at.y - 70, '+' + 10, 'wb-plus');
    }, 300);
  }
  function mistake(us, why) {
    G.mistakes++; G.tries = Math.max(0, G.tries - 1);
    Audio.play('wrong');
    summit.vibrate && summit.vibrate(60);
    us.forEach(u => {
      paintUnit(u, G.scale, 'red');
      FX.shake(u.el, 14, 0.45);
      setTimeout(() => { if (G && G.units.includes(u)) paintUnit(u, G.scale); }, 520);
    });
    const at = stageOf(us[us.length - 1]);
    burst('assets/fx/heart_bit.png', summit.screen('game').fx, at.x, at.y - 30, 90, { from: 0.5, to: 1.3, dur: 0.6 });
    if (G.tries > 0) toast(why);
    drawTries(true);
    saveRun();
    if (G.tries <= 0) { G.busy = true; setTimeout(outOfTries, 700); }
  }
  function drawTries(lost) {
    const sc = summit.screen('game'), host = sc.find('triesDots');
    host.innerHTML = '';
    const n = G.maxTries, size = 52, gap = 22, x0 = (600 - (n * size + (n - 1) * gap)) / 2;
    for (let i = 0; i < n; i++) {
      const d = summit.img(i < G.tries ? 'assets/ui/circle_blue.png' : 'assets/ui/circle_white.png', 'wb-dot' + (i < G.tries ? '' : ' wb-dot-off'), host);
      summit.place(d, x0 + i * (size + gap), 4, size, size);
      if (lost && i === G.tries) {
        FX.pop(d, 0.4, 0.4);
        const r = summit.stagePos(d);
        for (let j = 0; j < 6; j++) {
          const p = summit.img('assets/fx/bubble_piece.png', 'wb-fx', sc.fx);
          Object.assign(p.style, { width: '22px', height: '44px', left: r.x - 11 + 'px', top: r.y - 22 + 'px' });
          const a = (j / 6) * Math.PI * 2; LT.set(p, { rotation: (a * 180) / Math.PI });
          LT.move(p, { x: Math.cos(a) * 80, y: Math.sin(a) * 80 }, 0.5).setEaseOutCubic();
          LT.alpha(p, 0, 0.3).setDelay(0.25).setOnComplete(() => p.remove());
        }
      }
    }
  }
  // the bin: the chosen word must fit no group
  function trash() {
    if (!G || G.busy || G.done) return;
    const sc = summit.screen('game');
    if (!G.sel) { toast('Tap a word first, then the bin'); FX.shake(sc.find('trashBtn'), 10); return; }
    const u = G.sel; select(null);
    if (u.items[0][0] !== 'd') { mistake([u], 'That word belongs to a group'); return; }
    G.busy = true;
    const bin = summit.stagePos(sc.find('trashIcon')), at = stageOf(u);
    u.el.style.transition = 'none';
    const ghost = u.el; ghost.style.zIndex = 9;
    LT.move(ghost, { x: bin.x - at.x, y: bin.y - at.y }, 0.5).setEaseInBack();
    LT.scale(ghost, 0.2, 0.5).setEaseInQuad();
    LT.rotateZ(ghost, 200, 0.5);
    setTimeout(() => {
      ghost.remove(); G.units.splice(G.units.indexOf(u), 1);
      Audio.play('bonus2', { vol: 0.6 });
      FX.pop(sc.find('trashBtn'), 0.25, 0.4);
      sparkBurst(sc.fx, bin.x, bin.y, 6, 100, 54);
      layout(false); G.busy = false; saveRun(); checkWin();
    }, 520);
  }

  // ---------------------------------------------------------------- a group is complete
  function solveGroup(u) {
    const sc = summit.screen('game'), info = unitInfo(u), gi = info.gi, g = G.lv.groups[gi];
    G.solved.push(gi);
    Audio.play('correct');
    // a banner with the category and its words grows out of the card
    const at = stageOf(u);
    const ban = summit.el('div', 'wb-banner', sc.fx);
    const w = 880, h = 230;
    Object.assign(ban.style, { left: at.x - w / 2 + 'px', top: at.y - h / 2 + 'px', width: w + 'px', height: h + 'px' });
    tileURL(info.color, w, h, 0.7).then(url => (ban.style.background = `url("${url}") center / 100% 100% no-repeat`));
    const top = summit.el('div', 'wb-banner-top', ban);
    summit.img(`assets/cat/${g.icon}.png`, 'wb-banner-icon', top);
    summit.el('div', 'wb-banner-name', top, g.name.toUpperCase()).style.textShadow = `0 4px 0 ${SHADE[info.color]}`;
    summit.el('div', 'wb-banner-words', ban, g.words.join('  ·  '));
    u.el.style.visibility = 'hidden';
    // the banner moves to the middle of the board
    const mid = summit.stagePos(sc.find('board'));
    LT.set(ban, { scale: 0.4 });
    LT.scale(ban, 1, 0.5).setEaseOutBack();
    LT.move(ban, { x: mid.x - at.x, y: mid.y - at.y }, 0.45).setEaseOutCubic();
    setTimeout(() => {
      burst('assets/fx/shine2.png', sc.fx, mid.x, mid.y, 700, { from: 0.3, dur: 0.8, rot: 90 });
      burst('assets/fx/glow_65.png', sc.fx, mid.x, mid.y, 600, { from: 0.3, dur: 0.7 });
      confettiBurst(sc.fx, mid.x, mid.y - 40, 22, 420);
      sparkBurst(sc.fx, mid.x, mid.y, 10, 260, 80);
      FX.floatText(sc.fx, mid.x, mid.y - 150, '+100', 'wb-plus wb-plus-big');
    }, 420);
    // then it flies to the GROUPS counter
    setTimeout(() => {
      const pill = summit.stagePos(sc.find('groupsPill'));
      LT.move(ban, { x: pill.x - at.x, y: pill.y - at.y }, 0.5).setEaseInBack();
      LT.scale(ban, 0.15, 0.5).setEaseInQuad();
      LT.alpha(ban, 0, 0.2).setDelay(0.35);
      setTimeout(() => {
        ban.remove(); u.el.remove();
        G.units.splice(G.units.indexOf(u), 1);
        updateGroups(); FX.pop(sc.find('groupsPill'), 0.25, 0.4);
        Audio.play('click', { rate: 1.4, vol: 0.4 });
        layout(false); G.busy = false; saveRun(); checkWin();
      }, 520);
    }, 1500);
  }

  // ---------------------------------------------------------------- hint and shuffle
  function useHint() {
    if (!G || G.busy || G.done) return;
    const sc = summit.screen('game');
    // a word (or pile) and the category card of the same group
    const cats = G.units.filter(u => u.items.some(k => k[0] === 'c'));
    let pair = null;
    for (const c of cats.sort((a, b) => b.items.length - a.items.length)) {
      const gi = groupOf(c.items[0]);
      const other = G.units.find(u => u !== c && groupOf(u.items[0]) === gi);
      if (other) { pair = [other, c]; break; }
    }
    if (!pair) { toast('Put the extra words in the bin'); return; }
    if (D.coins < HINT_COST) { toast(`A hint costs ${HINT_COST} coins`); FX.shake(sc.find('hintBtn'), 10); return; }
    D.coins -= HINT_COST; G.hints++; Save.write(); refreshVars();
    stopTutorial(true); select(null);
    pair.forEach(u => {
      paintUnit(u, G.scale, 'gold'); FX.pop(u.el, 0.18, 0.4);
      const at = stageOf(u); burst('assets/fx/glow_25.png', sc.fx, at.x, at.y, 360, { from: 0.3, dur: 0.7 });
    });
    G.busy = true;
    setTimeout(() => join(pair[0], pair[1], true), 650);
  }
  function shuffle() {
    if (!G || G.busy || G.done) return;
    select(null);
    G.units = shuffled(G.units);
    G.units.forEach((u, i) => { LT.cancel(u.el); LT.set(u.el, { scale: 1 }); LT.scale(u.el, 0.85, 0.15); LT.scale(u.el, 1, 0.3).setEaseOutBack().setDelay(0.15 + i * 0.01); });
    layout(false);
    saveRun();
  }

  // ---------------------------------------------------------------- tutorial (level 1): the hand taps a word, then its card
  let tut = null;
  function startTutorial() {
    if (!G || G.L !== 1 || G.solved.length || G.busy) return;
    const cat = G.units.find(u => u.items[0] === 'c0'), word = G.units.find(u => u.items[0] === 'w0_0');
    if (!cat || !word) return;
    const sc = summit.screen('game');
    const hand = summit.img('assets/icons/hand.png', 'wb-hand', sc.fx);
    const tip = summit.el('div', 'wb-tip', sc.fx, 'Tap a word, then the card it belongs to!');
    LT.set(tip, { alpha: 0 }); LT.alpha(tip, 1, 0.3);
    tut = { hand, tip, alive: true };
    const tapAt = (u, delay) => setTimeout(() => {
      if (!tut || !tut.alive || !G.units.includes(u)) return;
      const p = stageOf(u);
      hand.style.left = p.x - 30 + 'px'; hand.style.top = p.y - 10 + 'px';
      LT.cancel(hand); LT.set(hand, { alpha: 1, scale: 1.15 }); LT.scale(hand, 0.95, 0.25).setEaseOutQuad();
      burst('assets/fx/tap_ring.png', sc.fx, p.x, p.y, 150, { from: 0.3, dur: 0.5 });
      u.el.classList.add('wb-hint-glow'); setTimeout(() => u.el.classList.remove('wb-hint-glow'), 700);
    }, delay);
    const run = () => {
      if (!tut || !tut.alive) return;
      tapAt(word, 0); tapAt(cat, 1100);
      tut.timer = setTimeout(run, 2600);
    };
    run();
  }
  function stopTutorial(keepTip) {
    if (!tut) return;
    tut.alive = false; clearTimeout(tut.timer); tut.hand.remove();
    const tip = tut.tip;
    if (keepTip && G && G.L === 1) LT.alpha(tip, 0, 0.4).setDelay(2).setOnComplete(() => tip.remove()); else tip.remove();
    tut = null;
  }

  // ---------------------------------------------------------------- win
  function checkWin() {
    if (!G || G.done || G.solved.length < G.lv.groups.length || G.units.length) return;
    G.done = true;
    const L = G.L;
    const stars = G.mistakes === 0 && G.hints === 0 ? 3 : G.mistakes <= 1 ? 2 : 1;
    const points = Math.max(20, G.lv.groups.length * 100 + G.tries * 40 + (G.mistakes === 0 ? 100 : 0) - G.hints * 30);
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
    Audio.play('bonus');
    setTimeout(() => openWin({ stars, points, earned, best }), 500);
  }
  function openWin({ stars, points, earned, best }) {
    const statLine = `${G.lv.groups.length} groups  ·  ` + (G.mistakes === 0 ? 'no mistakes' : `${G.mistakes} mistake${G.mistakes === 1 ? '' : 's'}`) + (G.hints ? `  ·  ${G.hints} hint${G.hints === 1 ? '' : 's'}` : '');
    coinsShown = D.coins - earned; refreshVars();
    const p = summit.popup('win', { lvl: G.L, score: 0, best, earned, statLine }, {
      calls: {
        next: pp => { pp.close(); startLevel(true); },
        home: pp => { pp.close(); G.left = true; summit.go('menu'); },
      },
    });
    Audio.duck && Audio.duck(3);
    const rays = p.find('rays');
    LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 0.75, 0.5).setDelay(0.1); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.1);
    LT.rotateZ(rays, 360, 22).setRepeat(-1);
    const rib = p.find('ribbon'), comp = p.find('winComplete');
    [rib, comp].forEach(e => { LT.set(e, { scale: 0.2 }); LT.scale(e, 1, 0.6).setEaseOutElastic().setDelay(0.25); });
    ['s1', 's2', 's3'].forEach((id, i) => {
      const s = p.find(id);
      if (i >= stars) s.src = summit.asset('assets/icons/star_off.png');
      const t = 0.6 + i * 0.3;
      LT.set(s, { scale: 0, rotation: -40 });
      LT.scale(s, 1, 0.7).setEaseOutElastic().setDelay(t);
      LT.rotateZ(s, 40, 0.5).setEaseOutBack().setDelay(t);
      if (i < stars) setTimeout(() => {
        Audio.play('merge', { rate: 1 + i * 0.2 });
        const at = summit.stagePos(s);
        burst('assets/fx/shine2.png', summit.fxTop, at.x, at.y, 380, { from: 0.2, dur: 0.7, rot: 60 });
        burst('assets/fx/ring.png', summit.fxTop, at.x, at.y, 300, { from: 0.2, dur: 0.6 });
        sparkBurst(summit.fxTop, at.x, at.y, 9, 170, 80);
      }, t * 1000);
    });
    // score counts up
    const val = p.find('scoreVal'), t0 = performance.now() + 900;
    const tick = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / 1100)); val.textContent = String(Math.round(points * (1 - Math.pow(1 - k, 3)))); if (k < 1 && !p.closed) requestAnimationFrame(tick); else if (points >= best) FX.pop(p.find('bestCard'), 0.15, 0.4); };
    tick();
    const badge = p.find('gotBadge'); LT.set(badge, { scale: 0 }); LT.scale(badge, 1, 0.6).setEaseOutBack().setDelay(1.2);
    confettiRain(stars === 3 ? 60 : stars === 2 ? 40 : 26);
    setTimeout(() => {
      Audio.play('bonus2', { vol: 0.5 });
      summit.fly('assets/icons/coin.png', p.find('earnCoin'), p.find('coinIcon'), 7, {
        size: 76, onLand: () => Audio.play('click', { rate: 1.6, vol: 0.35 }),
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
      ? `Use one of your bought lives to keep this board with ${EXTRA_TRIES} more mistakes allowed, or start it again.`
      : `Keep this board with ${EXTRA_TRIES} more mistakes allowed, or start it again.`;
    const p = summit.popup('fail', { failMsg, groupsText: `${G.solved.length} / ${G.lv.groups.length}` }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('continue'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('bonus2');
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
    if (useBought) p.text && p.text('continue', `+${EXTRA_TRIES} MISTAKES`, 'use a bought life');
    heartsInto(p.find('failHearts'), 64);
    // the heart breaks
    const hl = p.find('heartL'), hr = p.find('heartR');
    LT.rotateZ(hl, -16, 0.5).setEaseOutBack().setDelay(0.5); LT.moveX(hl, -40, 0.5).setEaseOutBack().setDelay(0.5);
    LT.rotateZ(hr, 16, 0.5).setEaseOutBack().setDelay(0.5); LT.moveX(hr, 40, 0.5).setEaseOutBack().setDelay(0.5);
    setTimeout(() => { Audio.play('wrong', { rate: 0.8 }); const at = summit.stagePos(p.find('heart')); burst('assets/fx/heart_bit.png', summit.fxTop, at.x, at.y, 160, { from: 0.4, to: 1.4, dur: 0.6 }); }, 500);
  }
  function openNoLives() {
    const p = summit.popup('nolives', {}, {
      calls: {
        buyAndPlay: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('bonus2'); refreshVars();
          pp.close(); setTimeout(() => startLevel(false), 300);
        },
        closeHome: pp => { pp.close(); if (G) G.left = true; summit.go('menu'); },
      },
    });
    const l = p.find('calL'), r = p.find('calR');
    LT.rotateZ(l, -10, 0.6).setEaseOutElastic().setDelay(0.4); LT.rotateZ(r, 10, 0.6).setEaseOutElastic().setDelay(0.4);
    LT.moveX(l, -20, 0.6).setEaseOutBack().setDelay(0.4); LT.moveX(r, 20, 0.6).setEaseOutBack().setDelay(0.4);
  }
  function openShop() {
    summit.popup('shop', {}, {
      calls: {
        buyLife: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins · win levels to earn more`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('bonus2'); refreshVars();
          const at = summit.stagePos(pp.find('icon')); sparkBurst(summit.fxTop, at.x, at.y, 10, 150, 70); FX.pop(pp.find('icon'), 0.3);
          toast('Life bought!');
        },
      },
    });
  }
  function openHowTo() {
    const p = summit.popup('howto');
    // a tiny board: APPLE joins the FRUITS card
    const host = p.find('demo');
    const mk = (kind, name, x, color, count) => {
      const e = summit.el('div', 'wb-tile', host), s = 1;
      const info = kind === 'cat' ? { kind, name, color, icon: 'assets/cat/fruits.png', count, total: 3 } : { kind: 'word', name, color: 'white' };
      const sz = unitSize(info, s);
      Object.assign(e.style, { left: x + 'px', top: '120px', width: sz.w + 'px', height: sz.h + 'px' });
      const face = summit.el('div', 'wb-face', e);
      tileURL(info.color, sz.w, sz.h, sz.k).then(u => (face.style.background = `url("${u}") center / 100% 100% no-repeat`));
      const k = sz.k, body = summit.el('div', 'wb-body', face);
      Object.assign(body.style, { left: INSET.l * k + 'px', top: INSET.t * k + 'px', right: INSET.r * k + 'px', bottom: INSET.b * k + 'px' });
      if (kind === 'cat') { const ic = summit.img(info.icon, 'wb-icon', body); ic.style.height = '60px'; ic.style.width = '70px'; }
      const t = summit.el('div', 'wb-word', body, name); t.style.fontSize = '46px';
      if (kind === 'cat') { t.style.color = '#fff'; t.style.textShadow = '0 3px 0 #1d8a3c'; e._count = summit.el('div', 'wb-count', body, `${count}/3`); Object.assign(e._count.style, { fontSize: '32px', color: '#1d8a3c', minWidth: '84px', height: '56px' }); }
      return e;
    };
    const card = mk('cat', 'FRUITS', 330, 'green', 1), word = mk('word', 'APPLE', 20, 'white');
    const hand = summit.img('assets/icons/hand.png', 'wb-hand', host);
    const loop = () => {
      if (p.closed) return;
      card._count.textContent = '1/3';
      LT.set(word, { x: 0, alpha: 1, scale: 1 }); LT.set(hand, { alpha: 0 });
      hand.style.left = '110px'; hand.style.top = '180px';
      LT.alpha(hand, 1, 0.2).setDelay(0.3); LT.scale(word, 1.1, 0.25).setEasePunch().setDelay(0.6);
      setTimeout(() => { if (p.closed) return; hand.style.left = '480px'; }, 1100);
      setTimeout(() => { if (p.closed) return; LT.move(word, { x: 330, y: 0 }, 0.35).setEaseInBack(); LT.scale(word, 0.6, 0.35); LT.alpha(word, 0, 0.2).setDelay(0.25); }, 1600);
      setTimeout(() => { if (p.closed) return; card._count.textContent = '2/3'; FX.pop(card, 0.2, 0.4); Audio.play('merge', { vol: 0.5 }); LT.alpha(hand, 0, 0.2); }, 2000);
      setTimeout(loop, 3300);
    };
    loop();
  }
  function setToggles(p) {
    for (const [id, on] of [['music', D.music], ['sound', D.sound]]) {
      const track = p.find(id + 'Track'), knob = p.find(id + 'Knob'), st = p.find(id + 'State');
      if (!track) continue;
      paintNine(track, on ? 'assets/ui/tile_green.png' : 'assets/ui/tile_grey.png', 250, 110, TS, TS.map(v => v * 0.4));
      LT.cancel(knob); LT.moveX(knob, on ? 0 : -132, 0.25).setEaseOutBack();
      st.textContent = on ? 'ON' : 'OFF';
      st.style.left = on ? '30px' : '112px';
      st.style.textShadow = on ? '0 4px 0 #1d8a3c' : '0 4px 0 #7a8aa3';
      const ic = p.find(id + 'Icon');
      if (ic) ic.src = summit.asset(`assets/icons/${id}${on ? '' : '_off'}.png`);
    }
  }
  function setIcons() {
    const m = summit.screen('menu');
    if (m) {
      m.find('soundBtn').querySelector('.s-btn-icon').src = summit.asset(D.sound ? 'assets/icons/sound.png' : 'assets/icons/sound_off.png');
      m.find('musicBtn').querySelector('.s-btn-icon').src = summit.asset(D.music ? 'assets/icons/music.png' : 'assets/icons/music_off.png');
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

  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop, howTo: openHowTo, hint: useHint, shuffle, trash,
    settings() { openSettings(false); },
    pause() { if (!G || G.done) return; select(null); openSettings(true); },
    askReset() { summit.popup('confirmreset'); },
    doReset() {
      // progress restarts; coins, leaderboard points and lives stay (project.json save.keepOnReset; lives live in their own record)
      summit.closePopups();
      const kept = {}; for (const k of Save.keep) kept[k] = D[k];
      for (const k of Object.keys(D)) delete D[k];
      Object.assign(D, Save.fresh(), kept);
      Save.write();
      if (vumaScore) vumaScore.reset();
      stopTutorial();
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
    if (name === 'menu') { setIcons(); stopTutorial(); const g = sc.find('playGlow'); LT.cancel(g); LT.rotateZ(g, 360, 18).setRepeat(-1); }
    refreshVars();
  };

  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('board', () => G && G.units.map(u => ({ id: u.id, items: u.items, group: groupOf(u.items[0]), at: stageOf(u) })), 'board units (tests)');
  summit.command('state', () => G && { level: G.L, tries: G.tries, solved: G.solved.length, groups: G.lv.groups.length, units: G.units.length, busy: G.busy, done: G.done, scale: G.scale }, 'level state (tests)');

  summit.go('menu');
  refreshVars();
  setIcons();
}
