// Mix Lab: make the solution on the order board. Tap flasks to pour colours into the beaker, then press MIX.
// The right combination makes the solution; the wrong one goes BOOM and costs a try. Colours mix like paint
// (red + yellow = orange, yellow + blue = green, + white lightens, + black darkens); later orders need 3 pours.
// Scenes are made by tools/genscenes.py; menu, win, fail and settings use the asset kit's UI layout presets, baked into
// scenes/ so the game runs on any Summit. Art and UI kit: art/*.py and art/*.svg (open the SVGs in Inkscape).
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Running out of tries and starting the level again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and gives 2 more tries.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const HINT_COST = 30, EXTRA_TRIES = 2;
  const vumaScore = summit.vuma.score;
  let G = null;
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
  // ---------------------------------------------------------------- wallet and lives
  const wallet = {
    coins: () => D.coins,
    spendCoins: n => { D.coins -= n; Save.write(); },
    losePoints: n => { D.total = Math.max(0, D.total - n); Save.write(); if (vumaScore) vumaScore.penalty(n); },
  };
  const lives = new summit.VumaLives({
    game: 'mixlab', lifeCost: LIFE_COST, pointCost: POINT_COST,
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
    group.querySelectorAll('.stc-hearts').forEach(n => n.remove());
    const row = summit.el('div', 'stc-hearts', group);
    for (let i = 0; i < lives.maxFree; i++) {
      const h = summit.img(i < lives.free ? 'assets/icons/ic_heart.png' : 'assets/icons/ic_heart_empty.png', 'stc-heart', row);
      h.style.width = size + 'px'; h.style.height = size * 0.875 + 'px';
    }
    if (lives.bought > 0) summit.el('div', 'stc-bought', row, '+' + lives.bought).style.fontSize = Math.round(size * 0.6) + 'px';
  }
  function drawHearts() {
    const m = summit.screen('menu'), g = summit.screen('game');
    if (m) heartsInto(m.find('menuHearts'), 84);
        summit.popups.forEach(p => p.name === 'fail' && heartsInto(p.find('failHearts'), 64));
  }
  setInterval(() => { lives.refresh(); refreshVars(); }, 1000);

  function toast(msg) {
    const t = summit.el('div', 'stc-toast', summit.fxTop, msg);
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
  const SPARK = ['assets/fx/star_light.png', 'assets/fx/star_white.png', 'assets/fx/star_yellow.png'];
  const CONFETTI = ['blue', 'green', 'purple', 'red', 'yellow', 'white'].map(c => `assets/fx/star_${c}.png`);
  function burst(src, layer, x, y, size, { from = 0.3, to = 1, dur = 0.6, delay = 0, rot = 0 } = {}) {
    const e = summit.img(src, 'stc-fx', layer);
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
      const e = summit.img(SPARK[i % SPARK.length], 'stc-fx', layer);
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
      const e = summit.img(CONFETTI[i % CONFETTI.length], 'stc-fx', layer);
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
      const e = summit.img(CONFETTI[i % CONFETTI.length], 'stc-fx', layer);
      const s = 34 + Math.random() * 30;
      e.style.width = s + 'px'; e.style.height = s * 2 + 'px'; e.style.left = Math.random() * W + 'px'; e.style.top = -120 - Math.random() * 400 + 'px';
      const dur = 2.6 + Math.random() * 1.8, delay = 0.2 + Math.random() * 1.2;
      LT.set(e, { rotation: Math.random() * 360 });
      LT.move(e, { x: (Math.random() - 0.5) * 300, y: H + 300 }, dur).setEaseInSine().setDelay(delay);
      LT.rotateZ(e, (Math.random() < 0.5 ? -1 : 1) * 720, dur).setDelay(delay);
      LT.alpha(e, 0, 0.5).setDelay(delay + dur - 0.5).setOnComplete(() => e.remove());
    }
  }

  // ---------------------------------------------------------------- colours and recipes
  // the components on the shelf; a recipe is how many pours of each
  const COMP = { R: ['RED', [230, 50, 60]], Y: ['YELLOW', [255, 214, 40]], B: ['BLUE', [40, 110, 230]], W: ['WHITE', [250, 250, 250]], K: ['BLACK', [40, 38, 48]] };
  const RECIPES = [
    // name, recipe, tier (1: red/yellow/blue · 2: + white · 3: + black · 4: three pours)
    ['ORANGE', 'RY', 1], ['GREEN', 'YB', 1], ['PURPLE', 'RB', 1],
    ['PINK', 'RW', 2], ['SKY BLUE', 'BW', 2], ['CREAM', 'YW', 2],
    ['GREY', 'KW', 3], ['NAVY', 'BK', 3], ['MAROON', 'RK', 3], ['OLIVE', 'YK', 3],
    ['BROWN', 'RYB', 4], ['LIME', 'YYB', 4], ['TEAL', 'YBB', 4], ['RED-ORANGE', 'RRY', 4], ['GOLD', 'RYY', 4], ['VIOLET', 'RBB', 4],
    ['PLUM', 'RRB', 4], ['LAVENDER', 'RBW', 4], ['MINT', 'YBW', 4], ['PEACH', 'RYW', 4], ['LIGHT GREY', 'KWW', 4], ['DARK GREEN', 'YBK', 4],
  ];
  const key = s => s.split('').sort().join('');
  // paint-like mixing: red/yellow/blue blend in RYB colour space (Gossett & Chen), then white lightens and black darkens
  const RYB = [[1, 1, 1], [1, 0, 0], [1, 1, 0], [1, .5, 0], [.163, .373, .6], [.5, 0, .5], [0, .66, .2], [.2, .094, 0]];
  function rybToRgb(r, y, b) {
    const c = i => RYB[i], L = (a, b, t) => a.map((v, k) => v + (b[k] - v) * t);
    const x00 = L(c(0), c(1), r), x01 = L(c(4), c(5), r), x10 = L(c(2), c(3), r), x11 = L(c(6), c(7), r);
    const y0 = L(x00, x10, y), y1 = L(x01, x11, y);
    return L(y0, y1, b).map(v => Math.round(v * 255));
  }
  function mixColour(pours) {
    if (!pours.length) return [255, 255, 255];
    const n = { R: 0, Y: 0, B: 0, W: 0, K: 0 }; pours.forEach(p => n[p]++);
    const hue = n.R + n.Y + n.B;
    let col = hue ? rybToRgb(n.R / hue, n.Y / hue, n.B / hue) : [250, 250, 250];
    if (!hue && n.K) col = COMP.K[1].slice();
    const w = n.W / pours.length, k = hue ? n.K / pours.length : 0;
    col = col.map(v => v + (255 - v) * w * 0.85).map(v => v * (1 - k * 0.8));
    return col.map(v => Math.round(v));
  }
  const css = c => `rgb(${c[0]},${c[1]},${c[2]})`;

  // ---------------------------------------------------------------- levels
  const ordersFor = L => (L <= 2 ? 3 : 4);
  const tierFor = L => (L <= 2 ? 1 : L <= 4 ? 2 : L <= 6 ? 3 : 4);
  const showPoursFor = L => L <= 8;
  function pickOrders(L) {
    const t = tierFor(L);
    let pool = RECIPES.filter(r => r[2] <= t);
    const fresh = pool.filter(r => r[2] === t);
    const out = [];
    while (out.length < ordersFor(L)) {
      const src = out.length < 2 && fresh.length ? fresh : pool;
      const r = src[Math.floor(Math.random() * src.length)];
      if (!out.includes(r[0])) out.push(r[0]);
    }
    return out;
  }
  // which flasks stand on the shelf: the colours the level's orders use, plus decoys
  function shelfFor(L) { const t = tierFor(L); return t === 1 ? ['R', 'Y', 'B'] : t === 2 ? ['R', 'Y', 'B', 'W'] : ['R', 'Y', 'B', 'W', 'K']; }

  // ---------------------------------------------------------------- the beaker and the shelf
  const BK = { x: 340, y: 600, w: 400, h: 600, ix: 70, iy: 60, iw: 260, ih: 500, cap: 3 };
  function buildBench() {
    const st = G.scene.find('stage'); st.innerHTML = '';
    const V = G.V = {};
    V.back = summit.img('assets/art/beaker_back.png', 'ml-abs', st);
    Object.assign(V.back.style, { left: BK.x + 'px', top: BK.y + 'px', width: BK.w + 'px', height: BK.h + 'px' });
    V.liquid = summit.el('div', 'ml-liquid', st);
    Object.assign(V.liquid.style, { left: BK.x + BK.ix + 'px', top: BK.y + BK.iy + 'px', width: BK.iw + 'px', height: BK.ih + 'px' });
    V.front = summit.img('assets/art/beaker_front.png', 'ml-abs', st);
    Object.assign(V.front.style, { left: BK.x + 'px', top: BK.y + 'px', width: BK.w + 'px', height: BK.h + 'px' });
    const sh = G.scene.find('shelf'); sh.innerHTML = '';
    const ids = shelfFor(G.L), w = 1000 / ids.length;
    V.flasks = ids.map((id, i) => {
      const f = summit.el('div', 'ml-flask', sh);
      Object.assign(f.style, { left: i * w + (w - 180) / 2 + 'px', top: '40px' });
      const liq = summit.el('div', 'ml-fliquid', f); liq.style.background = css(COMP[id][1]);
      liq.style.webkitMaskImage = liq.style.maskImage = `url("${summit.asset('assets/art/flask_liquid.png')}")`;
      summit.img('assets/art/flask_glass.png', 'ml-fglass', f);
      summit.el('div', 'ml-flabel', f, COMP[id][0]);
      f.addEventListener('pointerdown', ev => { ev.stopPropagation(); pour(id, f); });
      return { id, el: f };
    });
  }
  function drawLiquid(animateLast) {
    const V = G.V; V.liquid.innerHTML = '';
    const lh = BK.ih / BK.cap;
    G.pours.forEach((p, i) => {
      const l = summit.el('div', 'ml-layer', V.liquid);
      Object.assign(l.style, { bottom: i * lh + 'px', height: lh + 'px', background: css(COMP[p][1]) });
      if (animateLast && i === G.pours.length - 1) { l.style.transform = 'scaleY(0)'; l.style.transformOrigin = '50% 100%'; requestAnimationFrame(() => { l.style.transition = 'transform .45s ease-out'; l.style.transform = 'scaleY(1)'; }); }
    });
  }
  function pour(id, f) {
    if (!G || G.busy || G.done || summit.popups.some(p => !p.closed)) return;
    if (G.pours.length >= BK.cap) { toast('The beaker is full: MIX or empty it'); FX.shake(G.V.front, 8, 0.3); return; }
    G.busy = true;
    const fl = f, home = { l: fl.style.left, t: fl.style.top };
    fl.classList.add('ml-lifted');
    // the flask rises over the beaker, tips and pours a stream
    const at = summit.stagePos(fl), bk = summit.stagePos(G.V.front), dx = bk.x - 100 - at.x, dy = bk.y - 420 - at.y;   // over the beaker's left lip
    LT.move(fl, { x: dx, y: dy }, 0.3).setEaseOutQuad();
    LT.rotateZ(fl, 110, 0.3).setDelay(0.22).setOnComplete(() => {
      Audio.play('pour', { vol: 0.6 });
      const s = summit.el('div', 'ml-stream', G.scene.find('stage'));
      const top = 560, bottom = BK.y + BK.iy + BK.ih - G.pours.length * (BK.ih / BK.cap);
      Object.assign(s.style, { left: 528 + 'px', top: top + 'px', height: bottom - top + 'px', background: css(COMP[id][1]) });
      s.style.transform = 'scaleY(0)'; requestAnimationFrame(() => { s.style.transition = 'transform .18s ease-in'; s.style.transform = 'scaleY(1)'; });
      setTimeout(() => {
        G.pours.push(id); drawLiquid(true); bubbles(2);
        setTimeout(() => { s.remove(); LT.rotateZ(fl, 0, 0.25); LT.move(fl, { x: 0, y: 0 }, 0.3).setDelay(0.15).setEaseOutBack().setOnComplete(() => { fl.classList.remove('ml-lifted'); G.busy = false; }); }, 380);
      }, 200);
    });
  }
  function bubbles(n) {
    for (let i = 0; i < n * 3; i++) setTimeout(() => {
      if (!G) return;
      const b = summit.img('assets/art/bubble.png', 'ml-bubble', G.scene.find('stage'));
      const x = BK.x + BK.ix + 20 + Math.random() * (BK.iw - 60), y = BK.y + BK.iy + BK.ih - 40;
      const s = 24 + Math.random() * 30;
      Object.assign(b.style, { left: x + 'px', top: y + 'px', width: s + 'px', height: s + 'px' });
      LT.moveY(b, -260 - Math.random() * 160, 1.2).setEaseOutQuad(); LT.alpha(b, 0, 0.4).setDelay(0.8).setOnComplete(() => b.remove());
    }, i * 90);
  }
  function emptyBeaker(silent) {
    if (!G || G.busy || !G.pours.length) return;
    G.pours = []; drawLiquid(); if (!silent) Audio.play('empty', { vol: 0.5 });
  }

  // ---------------------------------------------------------------- orders
  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level;
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    const tries0 = 3 + (lives.free === 0 ? EXTRA_TRIES : 0);
    G = { L, orders: run ? run.orders : pickOrders(L), k: run ? run.k : 0, tries: run ? run.tries : tries0, maxTries: run ? run.maxTries : tries0,
          booms: run ? run.booms : 0, hints: run ? run.hints : 0, points: run ? run.points : 0, pours: [], done: false, busy: false };
    const sc = summit.go('game'); G.scene = sc;
    buildBench(); drawLiquid(); drawTries(false);
    saveRun(); refreshVars();
    summit.portal.levelStart(L); summit.portal.gameplayStart();
    Audio.play('start', { vol: 0.5 });
    showOrder();
    if (!D.seenGuide) { D.seenGuide = true; Save.write(); openHowTo(); }
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, orders: G.orders, k: G.k, tries: G.tries, maxTries: G.maxTries, booms: G.booms, hints: G.hints, points: G.points };
    Save.write();
  }
  const recipeOf = name => RECIPES.find(r => r[0] === name);
  function showOrder() {
    const r = recipeOf(G.orders[G.k]);
    G.recipe = r;
    summit.set({ order: `ORDER ${G.k + 1} / ${G.orders.length}`, target: r[0], pours: showPoursFor(G.L) ? `${r[1].length} POURS` : '? POURS', tip: 'TAP FLASKS TO POUR, THEN MIX' });
    const tf = G.scene.find('targetFlask'); tf.innerHTML = '';
    const f = summit.el('div', 'ml-flask ml-target', tf);
    const liq = summit.el('div', 'ml-fliquid', f); liq.style.background = css(mixColour(r[1].split('')));
    liq.style.webkitMaskImage = liq.style.maskImage = `url("${summit.asset('assets/art/flask_liquid.png')}")`;
    summit.img('assets/art/flask_glass.png', 'ml-fglass', f);
    const marks = G.scene.find('doneMarks'); marks.innerHTML = '';
    G.orders.forEach((_, i) => { const m = summit.img(i < G.k ? 'assets/icons/ic_check.png' : 'assets/icons/ic_flask.png', 'ml-mark' + (i < G.k ? '' : ' ml-dim'), marks); m.style.left = i * 64 + 'px'; });
    const b = G.scene.find('board'); LT.cancel(b); LT.set(b, { scale: 0.9 }); LT.scale(b, 1, 0.4).setEaseOutBack();
    Audio.play('pop', { vol: 0.4 });
  }
  function mix() {
    if (!G || G.busy || G.done) return;
    if (!G.pours.length) { toast('Pour some colours first'); return; }
    G.busy = true;
    const right = key(G.pours.join('')) === key(G.recipe[1]);
    const col = mixColour(G.pours);
    Audio.play('mix', { vol: 0.6 });
    // the layers swirl together into one colour
    const V = G.V; V.liquid.classList.add('ml-swirl');
    bubbles(4);
    setTimeout(() => {
      V.liquid.innerHTML = '';
      const l = summit.el('div', 'ml-layer', V.liquid);
      Object.assign(l.style, { bottom: '0px', height: G.pours.length * (BK.ih / BK.cap) + 'px', background: css(col) });
      V.liquid.classList.remove('ml-swirl');
      setTimeout(() => (right ? success() : boom()), 450);
    }, 900);
  }
  function success() {
    const V = G.V;
    Audio.play('right', { vol: 0.6 }); setTimeout(() => Audio.play('wow', { vol: 0.6 }), 250);
    V.liquid.classList.add('ml-glow'); V.front.classList.add('ml-glow');
    const c = { x: 540, y: BK.y + 360 };
    sparkBurst(G.scene.fx, c.x, c.y, 16, 300, 90);
    burst('assets/fx/circle_line_blue.png', G.scene.fx, c.x, c.y, 520, { from: 0.2, dur: 0.7 });
    const pts = 40 + G.recipe[1].length * 10;
    G.points += pts;
    floatText(`+${pts}`, 540, BK.y + 120);
    toastBig('PERFECT MIX!', '#c8ff6a');
    setTimeout(() => {
      V.liquid.classList.remove('ml-glow'); V.front.classList.remove('ml-glow');
      G.pours = []; drawLiquid(); G.k++; saveRun();
      if (G.k >= G.orders.length) return win();
      G.busy = false; showOrder();
    }, 1500);
  }
  function boom() {
    const V = G.V;
    G.booms++; G.tries--;
    V.front.classList.add('ml-shake'); V.liquid.classList.add('ml-shake');
    setTimeout(() => {
      Audio.play('boom', { vol: 0.8 }); setTimeout(() => Audio.play('oh', { vol: 0.6 }), 250);
      // smoke first so the BOOM burst draws on top
      for (let i = 0; i < 6; i++) {
        const s = summit.img('assets/art/smoke.png', 'ml-fx', G.scene.fx);
        const a = Math.random() * Math.PI * 2, d = 160 + Math.random() * 160;
        Object.assign(s.style, { left: 540 - 80 + 'px', top: BK.y + 220 + 'px', width: '160px', height: '160px' });
        LT.move(s, { x: Math.cos(a) * d, y: Math.sin(a) * d - 120 }, 1.2).setEaseOutQuad(); LT.set(s, { alpha: 0.85 }); LT.alpha(s, 0, 0.6).setDelay(0.7).setOnComplete(() => s.remove());
      }
      const b = summit.img('assets/art/boom.png', 'ml-fx', G.scene.fx);
      Object.assign(b.style, { left: 540 - 300 + 'px', top: BK.y + 300 - 300 + 'px', width: '600px', height: '600px' });
      LT.set(b, { scale: 0.2, rotation: -20 }); LT.scale(b, 1.1, 0.35).setEaseOutBack(); LT.rotateZ(b, 0, 0.35); LT.alpha(b, 0, 0.4).setDelay(0.9).setOnComplete(() => b.remove());
      FX.shake(G.scene.find('stage'), 18, 0.5); FX.shake(G.scene.find('board'), 10, 0.4);
      V.front.classList.remove('ml-shake'); V.liquid.classList.remove('ml-shake');
      G.pours = []; drawLiquid(); V.front.classList.add('ml-soot'); setTimeout(() => V.front.classList.remove('ml-soot'), 1400);
      drawTries(true); saveRun();
      toastBig('WRONG MIX!', '#ff8ab0');
      setTimeout(() => { if (G.tries <= 0) outOfTries(); else G.busy = false; }, 1300);
    }, 500);
  }
  function useHint() {
    if (!G || G.busy || G.done) return;
    if (D.coins < HINT_COST) { toast(`You need ${HINT_COST} coins`); FX.shake(G.scene.find('hintBtn'), 10); return; }
    D.coins -= HINT_COST; G.hints++; Save.write(); refreshVars();
    emptyBeaker(true);
    const first = G.recipe[1][0], f = G.V.flasks.find(x => x.id === first);
    Audio.play('pop', { vol: 0.6 });
    summit.set({ tip: `HINT: IT STARTS WITH ${COMP[first][0]}` });
    f.el.classList.add('ml-hint'); setTimeout(() => f.el.classList.remove('ml-hint'), 2500);
    setTimeout(() => pour(first, f.el), 400);
  }
  function drawTries(lost) {
    const host = G.scene.find('tries'); host.innerHTML = '';
    const n = G.maxTries, size = n > 5 ? 44 : 54, gap = 12, x0 = (300 - (n * size + (n - 1) * gap)) / 2;
    for (let i = 0; i < n; i++) {
      const h = summit.img(i < G.tries ? 'assets/icons/ic_heart.png' : 'assets/icons/ic_heart_empty.png', 'stc-heart', host);
      Object.assign(h.style, { position: 'absolute', left: x0 + i * (size + gap) + 'px', top: (72 - size) / 2 + 'px', width: size + 'px', height: size + 'px' });
      if (lost && i === G.tries) { LT.set(h, { scale: 1.6 }); LT.scale(h, 1, 0.4).setEaseOutBack(); FX.shake(G.scene.find('triesPill'), 8, 0.3); }
    }
  }
  function floatText(t, x, y) {
    const e = summit.el('div', 'ml-float', G.scene.fx, t);
    Object.assign(e.style, { left: x - 150 + 'px', top: y + 'px' });
    LT.moveY(e, -90, 0.9).setEaseOutQuad(); LT.alpha(e, 0, 0.4).setDelay(0.6).setOnComplete(() => e.remove());
  }
  function toastBig(t, color) {
    const e = summit.el('div', 'ml-flash', G.scene.fx, t); e.style.color = color;
    LT.set(e, { scale: 0.3 }); LT.scale(e, 1, 0.35).setEaseOutBack(); LT.alpha(e, 0, 0.3).setDelay(1).setOnComplete(() => e.remove());
  }

  // ---------------------------------------------------------------- win
  function win() {
    G.done = true;
    const L = G.L;
    const stars = G.booms === 0 && G.hints === 0 ? 3 : G.booms <= 1 ? 2 : 1;
    const points = G.points + (G.booms === 0 ? 100 : 0) + G.orders.length * 10 - G.hints * 15;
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
    confettiRain(stars === 3 ? 60 : 40);
    openWin({ stars, points, earned, best });
  }
  function openWin({ stars, points, earned, best }) {
    coinsShown = D.coins - earned; refreshVars();
    const p = summit.popup('win', { lvl: G.L, best, earned, rightCount: `${G.orders.length} SOLUTIONS · ${G.booms} BOOM${G.booms === 1 ? '' : 'S'}` }, {
      calls: { next: pp => { pp.close(); startLevel(true); }, home: pp => { pp.close(); G.left = true; summit.go('menu'); } },
    });
    const rays = p.find('rays');
    if (rays) { LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 0.5, 0.5).setDelay(0.1); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.1); LT.rotateZ(rays, 360, 24).setRepeat(-1); }
    const sub = p.find('subtitle'); if (sub) { LT.set(sub, { scale: 0.2 }); LT.scale(sub, 1, 0.6).setEaseOutElastic().setDelay(0.25); }
    ['star1', 'star2', 'star3'].forEach((id, i) => {
      const s = p.find(id); if (!s) return;
      summit.setStar(p, id, i < stars);
      const t = 0.6 + i * 0.3;
      LT.set(s, { scale: 0 }); LT.scale(s, 1, 0.7).setEaseOutElastic().setDelay(t);
      if (i < stars) setTimeout(() => {
        Audio.play('levelup', { rate: 1 + i * 0.12, vol: 0.5 });
        const at = summit.stagePos(s);
        burst('assets/fx/star_light.png', summit.fxTop, at.x, at.y, 360, { from: 0.2, dur: 0.7, rot: 60 });
        sparkBurst(summit.fxTop, at.x, at.y, 9, 170, 70);
      }, t * 1000);
    });
    const val = p.find('scoreValue'), t0 = performance.now() + 900;
    const tick = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / 1100)); if (val) val.textContent = String(Math.round(points * (1 - Math.pow(1 - k, 3)))); if (k < 1 && !p.closed) requestAnimationFrame(tick); };
    tick();
    const badge = p.find('youGotBadge'); if (badge) { LT.set(badge, { scale: 0 }); LT.scale(badge, 1, 0.6).setEaseOutBack().setDelay(1.2); }
    setTimeout(() => {
      if (p.closed) { coinsShown = null; refreshVars(); return; }
      Audio.play('coin', { vol: 0.5 });
      summit.fly('assets/icons/ic_coin.png', p.find('diamond'), p.find('coinIcon'), 7, {
        size: 76, onLand: () => Audio.play('coin', { rate: 1.4, vol: 0.3 }),
        onDone: () => { coinsShown = null; refreshVars(); FX.pop(p.find('coinBar'), 0.2); },
      });
    }, 1900);
  }

  // ---------------------------------------------------------------- out of tries, lives
  function outOfTries() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    const useBought = lives.bought > 0;
    const failMsg = useBought ? `Use one of your bought lives for ${EXTRA_TRIES} more tries, or start the level again.` : `Get ${EXTRA_TRIES} more tries and finish your orders, or start the level again.`;
    const p = summit.popup('fail', { failMsg, progress: `${G.k} / ${G.orders.length}` }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('share'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('levelup');
          G.tries += EXTRA_TRIES; G.maxTries = Math.max(G.maxTries, G.tries); G.busy = false;
          drawTries(false); refreshVars(); saveRun(); pp.close();
        },
        giveUp: pp => {
          lives.lose(); D.run = null; Save.write(); pp.close(); refreshVars();
          if (lives.canPlay) { toast('−1 life · try again!'); setTimeout(() => startLevel(true), 350); }
          else { G.left = true; summit.go('menu'); setTimeout(openNoLives, 350); }
        },
      },
    });
    if (useBought) p.find('cost').textContent = 'uses one of your bought lives';
    heartsInto(p.find('failHearts'), 56);
    const fb = p.find('failBoom'); if (fb) { LT.set(fb, { scale: 0.3 }); LT.scale(fb, 1, 0.5).setEaseOutBack().setDelay(0.3); }
  }
  function openNoLives() {
    const p = summit.popup('nolives', {}, {
      calls: {
        buyAndPlay: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('levelup'); refreshVars(); pp.close(); setTimeout(() => startLevel(false), 300);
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
          Audio.play('levelup'); refreshVars();
          const at = summit.stagePos(pp.find('icon')); sparkBurst(summit.fxTop, at.x, at.y, 10, 150, 70); FX.pop(pp.find('icon'), 0.3);
          toast('Life bought!');
        },
      },
    });
  }
  // how to play: yellow + blue pour in and swirl to green
  function openHowTo() {
    const p = summit.popup('howto');
    const host = p.find('demo');
    const mk = (id, x) => { const f = summit.el('div', 'ml-flask ml-demo', host); Object.assign(f.style, { left: x + 'px', top: '200px' });
      const liq = summit.el('div', 'ml-fliquid', f); liq.style.background = css(COMP[id][1]); liq.style.webkitMaskImage = liq.style.maskImage = `url("${summit.asset('assets/art/flask_liquid.png')}")`;
      summit.img('assets/art/flask_glass.png', 'ml-fglass', f); return f; };
    const a = mk('Y', 40), b = mk('B', 230);
    const eq = summit.el('div', 'ml-eq', host, '+   =');
    const res = mk('Y', 560); res.querySelector('.ml-fliquid').style.background = css(mixColour(['Y', 'B']));
    const lbl = summit.el('div', 'ml-eqlabel', host, 'GREEN');
    const loop = () => { if (p.closed) return; LT.set(res, { scale: 0 }); LT.scale(res, 1, 0.5).setEaseOutBack().setDelay(0.8); LT.set(lbl, { alpha: 0 }); LT.alpha(lbl, 1, 0.3).setDelay(1.1); setTimeout(loop, 2800); };
    loop();
  }
  function setToggles(p) {
    summit.setToggle(p, 'musicToggle', D.music); summit.setToggle(p, 'soundToggle', D.sound);
    const mi = p.find('musicIcon'), si = p.find('soundIcon');
    if (mi && mi.tagName === 'IMG') mi.src = summit.asset(D.music ? 'assets/icons/ic_music.png' : 'assets/icons/ic_music_off.png');
    if (si && si.tagName === 'IMG') si.src = summit.asset(D.sound ? 'assets/icons/ic_sound.png' : 'assets/icons/ic_sound_off.png');
  }
  function setIcons() {
    const m = summit.screen('menu');
    if (m) {
      const s = m.find('bottomIcons2Icon'), mu = m.find('bottomIcons3Icon');
      if (s) s.src = summit.asset(D.sound ? 'assets/icons/ic_sound.png' : 'assets/icons/ic_sound_off.png');
      if (mu) mu.src = summit.asset(D.music ? 'assets/icons/ic_music.png' : 'assets/icons/ic_music_off.png');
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
    openShop, howTo: () => openHowTo(), hint: useHint, mix, empty: () => emptyBeaker(false),
    settings() { openSettings(false); },
    pause() { if (!G || G.done) return; openSettings(true); },
    askReset() { summit.popup('confirmreset'); },
    doReset() {
      summit.closePopups();
      const kept = {}; for (const k of Save.keep) kept[k] = D[k];
      for (const k of Object.keys(D)) delete D[k];
      Object.assign(D, Save.fresh(), kept);
      Save.write();
      if (vumaScore) vumaScore.reset();
      if (G) { G.left = true; G = null; }
      summit.portal.gameplayStop();
      summit.go('menu'); refreshVars();
      toast('Game reset · back to level 1');
    },
    toggleSound() { D.sound = !D.sound; Save.write(); setIcons(); },
    toggleMusic() { D.music = !D.music; Save.write(); Audio.setMusicOn(D.music); setIcons(); },
  });
  summit.onScreen = (name, sc) => {
    fixNine(sc.root);
    if (name === 'menu') setIcons();
    refreshVars();
  };
  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('state', () => G && { level: G.L, k: G.k, orders: G.orders, recipe: G.recipe && G.recipe[1], pours: G.pours, tries: G.tries, busy: G.busy, done: G.done, shelf: G.V.flasks.map(f => f.id) }, 'level state (tests)');

  summit.go('menu');
  refreshVars();
  setIcons();
}
