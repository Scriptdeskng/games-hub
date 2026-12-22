// Save the Child: a boy hangs on a rope over a crocodile. Answer right and the rope pulls him up; answer wrong (or run
// out of time) and he is lowered toward the crocodile. Get him up to the branch to win the level.
// Questions mix quick maths (made here), general knowledge and word puzzles (data/questions.json, tools/questions.py).
// Scenes are made by tools/genscenes.py; menu, win, fail and settings use the asset kit's UI layout presets, baked into
// scenes/ so the game runs on any Summit. Art: art/v2/*.py (SVG sources, open them in Inkscape to adjust).
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Letting the crocodile get too close and starting the level again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and lifts the boy 2 steps.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
import Q from '../data/questions.json';

export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const EXTRA_STEPS = 2;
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
    game: 'savethechild', lifeCost: LIFE_COST, pointCost: POINT_COST,
    onChange: s => { summit.portal.livesChanged(s); refreshVars(); },
  });
  let coinsShown = null;   // while coins fly, the counters show the old amount
  function refreshVars() {
    const free = lives.free, bought = lives.bought;
    let note = free >= lives.maxFree ? '3 free lives today' : `Free lives refill in ${lives.resetCountdown()}`;
    if (bought) note += `  ·  ${bought} bought`;
    summit.set({
      level: G && !G.left ? G.L : D.level, coins: coinsShown ?? D.coins, total: D.total, lifeCost: LIFE_COST, pointCost: POINT_COST,
      boughtLives: bought, countdown: lives.resetCountdown(), livesNote: note,
    });
    drawHearts();
  }
  function heartsInto(group, size) {
    if (!group) return;
    group.querySelectorAll('.stc-hearts').forEach(n => n.remove());
    const row = summit.el('div', 'stc-hearts', group);
    for (let i = 0; i < lives.maxFree; i++) {
      const h = summit.img(i < lives.free ? 'assets/icons/heart.png' : 'assets/icons/heart_empty.png', 'stc-heart', row);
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

  // ---------------------------------------------------------------- levels
  const stepsFor = L => Math.min(10, 6 + Math.floor((L - 1) / 4));      // steps from the crocodile up to the branch
  const START = 3;                                                     // the boy starts 3 steps above the crocodile
  const timeFor = L => Math.max(8, 16 - Math.floor(L / 3));            // seconds per question
  const rnd = n => Math.floor(Math.random() * n);
  const pick = a => a[rnd(a.length)];
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const cap = s => s.charAt(0).toUpperCase() + s.slice(1);

  // ---------------------------------------------------------------- questions
  // each: { cat: 'MATHS' | 'QUIZ' | 'WORDS', text, options: [4], right: index }
  function mathsQ(L) {
    const tier = L <= 3 ? 0 : L <= 8 ? 1 : L <= 15 ? 2 : 3;
    const r = (a, b) => a + rnd(b - a + 1);
    let text, ans;
    const kind = rnd(4);
    if (tier === 0) {
      if (kind < 2) { const a = r(2, 12), b = r(2, 9); text = `${a} + ${b}`; ans = a + b; }
      else { const a = r(8, 20), b = r(2, a - 1); text = `${a} − ${b}`; ans = a - b; }
    } else if (tier === 1) {
      if (kind === 0) { const a = r(12, 60), b = r(11, 39); text = `${a} + ${b}`; ans = a + b; }
      else if (kind === 1) { const a = r(30, 99), b = r(11, a - 5); text = `${a} − ${b}`; ans = a - b; }
      else { const a = r(2, 5), b = r(3, 10); text = `${a} × ${b}`; ans = a * b; }
    } else if (tier === 2) {
      if (kind === 0) { const a = r(4, 12), b = r(4, 12); text = `${a} × ${b}`; ans = a * b; }
      else if (kind === 1) { const b = r(2, 10), q = r(3, 12); text = `${b * q} ÷ ${b}`; ans = q; }
      else if (kind === 2) { const a = r(120, 480), b = r(15, 99); text = `${a} + ${b}`; ans = a + b; }
      else { const a = r(100, 300), b = r(25, 99); text = `${a} − ${b}`; ans = a - b; }
    } else {
      if (kind === 0) { const a = r(3, 12), b = r(3, 9), c = r(2, 20); text = `${a} × ${b} + ${c}`; ans = a * b + c; }
      else if (kind === 1) { const p = pick([10, 20, 25, 50]), n = pick([40, 60, 80, 120, 200, 240, 400]); text = `${p}% of ${n}`; ans = n * p / 100; }
      else if (kind === 2) { const a = r(4, 15); text = `${a}²`; ans = a * a; }
      else { const b = r(3, 12), q = r(4, 15); text = `${b * q} ÷ ${b}`; ans = q; }
    }
    const wrong = new Set();
    const near = [1, -1, 2, -2, 10, -10, 3, -3, 5, -5, 11, -9];
    for (const d of shuffle(near)) { const v = ans + d; if (v >= 0 && v !== ans) wrong.add(v); if (wrong.size === 3) break; }
    const opts = shuffle([ans, ...wrong]);
    return { cat: 'MATHS', text: `What is ${text}?`, options: opts.map(String), right: opts.indexOf(ans) };
  }
  const seen = new Set(D.seen || []);
  function remember(id) { seen.add(id); D.seen = [...seen].slice(-260); }
  function quizQ(L) {
    const maxD = L <= 4 ? 1 : L <= 12 ? 2 : 3;
    let pool = Q.gk.map((q, i) => ({ q, i })).filter(x => x.q.d <= maxD && !seen.has('g' + x.i));
    if (pool.length < 5) { Q.gk.forEach((_, i) => seen.delete('g' + i)); pool = Q.gk.map((q, i) => ({ q, i })).filter(x => x.q.d <= maxD); }
    // harder questions turn up more often in later levels
    const hard = pool.filter(x => x.q.d === maxD);
    const { q, i } = pick(hard.length && Math.random() < 0.55 ? hard : pool);
    remember('g' + i);
    const opts = shuffle(q.a);
    return { cat: 'QUIZ', text: q.q, options: opts, right: opts.indexOf(q.a[0]) };
  }
  function wordsQ() {
    const k = pick(['opp', 'opp', 'syn', 'spell', 'spell', 'odd']);
    const list = Q[k]; let i = rnd(list.length), tries = 0;
    while (seen.has(k + i) && tries++ < 20) i = rnd(list.length);
    remember(k + i);
    const it = list[i];
    if (k === 'opp' || k === 'syn') {
      const opts = shuffle(it.a);
      return { cat: 'WORDS', text: k === 'opp' ? `What is the opposite of “${it.w.toUpperCase()}”?` : `Which word means the same as “${it.w.toUpperCase()}”?`, options: opts.map(cap), right: opts.indexOf(it.a[0]) };
    }
    if (k === 'spell') {
      const opts = shuffle([it.w, ...it.x]);
      return { cat: 'WORDS', text: 'Which word is spelled correctly?', options: opts, right: opts.indexOf(it.w) };
    }
    const opts = shuffle([it.odd, ...it.in]);
    return { cat: 'WORDS', text: 'Which is the odd one out?', options: opts, right: opts.indexOf(it.odd) };
  }
  function makeQuestion(L) {
    if (!G.bag || !G.bag.length) G.bag = shuffle(['m', 'q', 'w']);
    const t = G.bag.pop();
    return t === 'm' ? mathsQ(L) : t === 'q' ? quizQ(L) : wordsQ();
  }

  // ---------------------------------------------------------------- the scene: pulley, rope, boy, crocodile
  const PULLEY = { x: 620, y: 256 }, ROPE_TOP = 262;
  const CHILD = { w: 232, h: 418, feet: 400 };                          // child art 400x720 at 0.58
  const TOP_Y = 292, LOW_Y = 600;                                       // the boy's top at the branch / one step from the crocodile
  const CROC = { x: -50, y: 874, w: 800, h: 416 };                       // crocodile art 1000x520 at 0.8, waterline y 1150
  const childTop = s => (s >= 1 ? TOP_Y + (1 - (s - 1) / (G.N - 1)) * (LOW_Y - TOP_Y) : LOW_Y + 60);
  const tw = (from, to, dur, ease, step, done) => {
    const t0 = performance.now();
    const f = now => { const k = Math.min(1, (now - t0) / (dur * 1000)); step(from + (to - from) * ease(k)); if (k < 1) requestAnimationFrame(f); else if (done) done(); };
    requestAnimationFrame(f);
  };
  const easeOutBack = k => 1 + 2.2 * Math.pow(k - 1, 3) + 1.2 * Math.pow(k - 1, 2);
  const easeInOut = k => (k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2);
  function buildScene(host, opts = {}) {
    const V = { host };
    V.croc = summit.el('div', 'stc-croc', host);
    Object.assign(V.croc.style, { left: CROC.x + 'px', top: CROC.y + 'px', width: CROC.w + 'px', height: CROC.h + 'px' });
    V.crocBob = summit.el('div', 'stc-crocbob', V.croc);
    V.crocImg = summit.img('assets/art/croc_f0.png', 'stc-fill', V.crocBob);
    summit.img('assets/art/water_front.png', 'stc-fill', V.croc);
    if (opts.noChild) return V;
    V.swing = summit.el('div', 'stc-swing', host);
    Object.assign(V.swing.style, { left: PULLEY.x + 'px', top: ROPE_TOP + 'px' });
    V.rope = summit.el('div', 'stc-rope', V.swing);
    V.rope.style.backgroundImage = `url("${summit.asset('assets/art/rope_tile.png')}")`;
    V.child = summit.el('div', 'stc-child', V.swing);
    Object.assign(V.child.style, { width: CHILD.w + 'px', height: CHILD.h + 'px', left: -CHILD.w / 2 + 'px' });
    summit.img('assets/art/child_base.png', 'stc-fill', V.child);
    V.face = summit.img('assets/art/face_calm.png', 'stc-fill', V.child);
    V.pulley = summit.img('assets/art/pulley.png', 'stc-pulley', host);
    Object.assign(V.pulley.style, { left: PULLEY.x - 48 + 'px', top: PULLEY.y - 48 + 'px' });
    V.ropeLen = 0;
    return V;
  }
  function setRope(V, len) {
    V.ropeLen = len;
    V.rope.style.height = len + 4 + 'px';
    V.child.style.top = len + 'px';
    V.pulley.style.transform = `rotate(${len * 1.1}deg)`;
  }
  function setFace(V, f) { V.face.src = summit.asset(`assets/art/face_${f}.png`); }
  // the crocodile's mouth: frames croc_f0 (shut) .. croc_f3 (wide)
  function jaw(V, n) { V.crocImg.src = summit.asset(`assets/art/croc_f${n}.png`); }
  function snap(V, wide = 3, hold = 0.12) {
    const seq = [];
    for (let i = 1; i <= wide; i++) seq.push(i);
    const t = 45;
    seq.forEach((f, k) => setTimeout(() => jaw(V, f), k * t));
    setTimeout(() => { for (let i = wide - 1; i >= 0; i--) setTimeout(() => jaw(V, i), (wide - 1 - i) * 30); Audio.play('snap', { vol: 0.6, rate: 0.9 + Math.random() * 0.2 }); }, wide * t + hold * 1000);
  }
  // how high the crocodile sits: deeper while the boy is safe, up and watching as he comes down
  function crocLevel(V, s, animate = true) {
    const y = s >= 4 ? 34 : s === 3 ? 18 : s === 2 ? 4 : -10;
    LT.cancel(V.croc);
    if (animate) LT.moveY(V.croc, y, 0.6).setEaseInOutQuad(); else LT.set(V.croc, { y });
  }
  // menu decoration: the crocodile lurking, snapping now and then
  function decorateMenu(sc) {
    const host = sc.find('menuScene'); if (!host || host.dataset.built) return;
    host.dataset.built = '1';
    const V = buildScene(host, { noChild: true });
    Object.assign(V.croc.style, { left: '300px', top: '1230px', width: '680px', height: '354px' });
    const pl = summit.img('assets/art/pulley.png', 'stc-pulley', host); Object.assign(pl.style, { left: PULLEY.x - 48 + 'px', top: PULLEY.y - 48 + 'px' });
    const loop = () => { if (!host.isConnected) return; snap(V, 2, 0.2); setTimeout(loop, 3500 + Math.random() * 3000); };
    setTimeout(loop, 1800);
  }

  // ---------------------------------------------------------------- playing
  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level, N = stepsFor(L);
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    G = { L, N, s: run ? run.s : START, right: run ? run.right : 0, wrong: run ? run.wrong : 0, points: run ? run.points : 0, streak: 0,
          done: false, busy: true, q: null, bag: null };
    const scene = summit.go('game');
    G.scene = scene;
    const stage = scene.find('stage'); stage.innerHTML = '';   // NEXT reuses the game screen: clear the last level's boy and crocodile
    G.V = buildScene(stage);
    setRope(G.V, childTop(G.s) - ROPE_TOP);
    crocLevel(G.V, G.s, false);
    buildMeter();
    saveRun(); refreshVars();
    summit.portal.levelStart(L);
    summit.portal.gameplayStart();
    Audio.play('start', { vol: 0.5 });
    // the boy drops in on his rope from the branch
    const target = childTop(G.s) - ROPE_TOP;
    setRope(G.V, 20);
    setFace(G.V, 'scared');
    tw(20, target, 0.9, easeOutBack, v => setRope(G.V, v), () => {
      setFace(G.V, G.s <= 2 ? 'scared' : 'calm');
      Audio.play('bubbles', { vol: 0.4 });
      if (!D.seenGuide) { D.seenGuide = true; Save.write(); openHowTo(() => nextQuestion()); }
      else nextQuestion();
    });
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, s: G.s, right: G.right, wrong: G.wrong, points: G.points };
    Save.write();
  }
  const CATS = { MATHS: ['assets/ui/flag_blue.png', 'MATHS'], QUIZ: ['assets/ui/flag_orange.png', 'QUIZ'], WORDS: ['assets/ui/flag_purple.png', 'WORDS'] };
  function nextQuestion() {
    if (!G || G.done || G.left) return;
    G.q = makeQuestion(G.L);
    const sc = G.scene, q = G.q;
    sc.find('flag').src = summit.asset(CATS[q.cat][0]);
    summit.set({ category: CATS[q.cat][1], question: q.text });
    const qt = sc.find('qText'); LT.cancel(qt); LT.set(qt, { alpha: 0, y: 20 }); LT.alpha(qt, 1, 0.25); LT.moveY(qt, 0, 0.35).setEaseOutBack();
    const fl = sc.find('flag'); FX.pop(fl, 0.15);
    const host = sc.find('answers'); host.innerHTML = '';
    G.btns = q.options.map((o, i) => {
      const b = summit.el('div', 'stc-ans', host);
      Object.assign(b.style, { left: (i % 2) * 490 + 'px', top: Math.floor(i / 2) * 124 + 'px', width: '470px', height: '112px' });
      paintBtn(b, 'blue');
      const t = summit.el('div', 'stc-anstext', b, o);
      if (o.length > 14) t.style.fontSize = Math.max(30, 50 - (o.length - 14) * 2.2) + 'px';
      b.addEventListener('pointerdown', ev => { ev.stopPropagation(); choose(i); });
      LT.set(b, { scale: 0.6, alpha: 0 }); LT.scale(b, 1, 0.35).setEaseOutBack().setDelay(0.05 + i * 0.06); LT.alpha(b, 1, 0.2).setDelay(0.05 + i * 0.06);
      return b;
    });
    G.busy = false;
    startTimer();
  }
  function paintBtn(b, color) {
    nineURL(`assets/ui/btn_${color}.png`, 470, 112, [30, 31, 160, 31], [16, 17, 74, 17]).then(u => (b.style.backgroundImage = `url("${u}")`));
  }
  // timer bar: green, then yellow, then red with a tick in the last 3 seconds
  function startTimer() {
    stopTimer();
    const T = timeFor(G.L), t0 = performance.now(), fill = G.scene.find('timerFill');
    let lastTick = 99;
    const f = now => {
      if (!G || G.busy || G.done || G.left) return;
      if (summit.popups.some(p => !p.closed)) { G.tPaused = (G.tPaused || 0) + 16; G.timer = requestAnimationFrame(f); return; }
      const left = T - (now - t0 - (G.tPaused || 0)) / 1000, k = Math.max(0, left / T);
      G.left_s = left;
      fill.style.width = k * 100 + '%';
      fill.style.background = k > 0.5 ? 'linear-gradient(#8ef05a,#3fb51f)' : k > 0.25 ? 'linear-gradient(#ffe066,#f0a818)' : 'linear-gradient(#ff8a7a,#e0362a)';
      const sec = Math.ceil(left);
      if (left < 3 && sec !== lastTick && sec > 0) { lastTick = sec; Audio.play('tick', { vol: 0.4 }); FX.pop(G.scene.find('timerIcon'), 0.2); }
      if (left <= 0) { timeUp(); return; }
      G.timer = requestAnimationFrame(f);
    };
    G.tPaused = 0;
    G.timer = requestAnimationFrame(f);
  }
  function stopTimer() { if (G && G.timer) cancelAnimationFrame(G.timer); }
  function timeUp() {
    if (G.busy || G.done) return;
    G.busy = true;
    toast('TOO SLOW!');
    reveal(-1);
    lower();
  }
  function choose(i) {
    if (!G || G.busy || G.done) return;
    G.busy = true; stopTimer();
    const b = G.btns[i];
    LT.cancel(b); LT.set(b, { scale: 0.92 }); LT.scale(b, 1, 0.25).setEaseOutBack();
    if (i === G.q.right) {
      paintBtn(b, 'green');
      const at = summit.stagePos(b);
      sparkBurst(G.scene.fx, at.x, at.y, 10, 170, 70);
      G.streak++; G.right++;
      const pts = 10 + Math.max(0, Math.ceil(G.left_s || 0)) * 2 + Math.min(G.streak - 1, 5) * 4;
      G.points += pts;
      floatText(`+${pts}`, at.x, at.y - 60);
      Audio.play('correct', { vol: 0.55 });
      if (G.streak >= 3 && G.streak % 3 === 0) { Audio.play(pick(['cool', 'wow']), { vol: 0.7 }); toast(`${G.streak} IN A ROW!`); }
      G.btns.forEach((x, k) => k !== i && LT.alpha(x, 0.35, 0.2));
      lift();
    } else {
      paintBtn(b, 'red');
      FX.shake(b, 10, 0.35);
      Audio.play('wrong', { vol: 0.55 });
      G.streak = 0; G.wrong++;
      reveal(i);
      lower();
    }
  }
  function reveal(wrongIndex) {
    const rb = G.btns[G.q.right];
    setTimeout(() => { paintBtn(rb, 'green'); LT.cancel(rb); LT.set(rb, { scale: 1.08 }); LT.scale(rb, 1, 0.4).setEaseOutBack(); }, 250);
    G.btns.forEach((x, k) => k !== G.q.right && k !== wrongIndex && LT.alpha(x, 0.35, 0.2));
  }
  function lift() {
    const V = G.V, from = V.ropeLen; G.s++;
    const to = childTop(G.s) - ROPE_TOP;
    Audio.play('pull', { vol: 0.6 });
    setFace(V, 'happy');
    tw(from, to, 0.6, easeOutBack, v => setRope(V, v));
    crocLevel(V, G.s);
    updateMeter(true);
    saveRun();
    if (G.s >= G.N) return setTimeout(win, 650);
    setTimeout(() => { if (G && !G.done) setFace(V, G.s <= 2 ? 'scared' : 'calm'); }, 900);
    setTimeout(nextQuestion, 1000);
  }
  function lower() {
    const V = G.V, from = V.ropeLen; G.s--;
    const to = childTop(G.s) - ROPE_TOP;
    setTimeout(() => {
      Audio.play('lower', { vol: 0.6 });
      Audio.play('oh', { vol: 0.6 });
      setFace(V, 'scared');
      tw(from, to, 0.7, easeInOut, v => setRope(V, v));
      crocLevel(V, G.s);
      FX.shake(G.scene.find('stage'), 6, 0.3);
      updateMeter(true);
      if (G.s <= 2) setTimeout(() => snap(V, G.s <= 1 ? 3 : 2), 380);
      saveRun();
      if (G.s <= 0) setTimeout(caught, 700);
      else setTimeout(nextQuestion, 1400);
    }, 500);
  }
  // too close: the crocodile lunges, jaws snapping just under his feet, and the level is lost
  function caught() {
    const V = G.V;
    G.busy = true;
    LT.cancel(V.croc); LT.moveY(V.croc, -70, 0.25).setEaseOutQuad();
    setTimeout(() => { snap(V, 3, 0.25); }, 120);
    const sp = summit.img('assets/art/splash.png', 'stc-fx', G.scene.find('stage'));
    Object.assign(sp.style, { left: '420px', top: '980px', width: '400px', height: '300px', transformOrigin: '50% 100%' });
    LT.set(sp, { scale: 0.2, alpha: 1 }); LT.scale(sp, 1.15, 0.45).setEaseOutQuad(); LT.alpha(sp, 0, 0.5).setDelay(0.55).setOnComplete(() => sp.remove());
    Audio.play('splash', { vol: 0.7 });
    FX.shake(G.scene.find('stage'), 14, 0.5);
    // the boy kicks his legs up and swings away
    LT.cancel(V.child); LT.rotateZ(V.child, -12, 0.15).setLoopPingPong(3);
    setTimeout(() => { LT.moveY(V.croc, 4, 0.6).setEaseInOutQuad(); }, 900);
    setTimeout(outOfSteps, 1300);
  }

  // the height meter on the right: green at the branch, red at the water, the boy's head marks where he is
  function buildMeter() {
    const m = G.scene.find('meter'); m.innerHTML = '';
    summit.el('div', 'stc-meterbar', m);
    for (let i = 1; i < G.N; i++) {
      const d = summit.el('div', 'stc-meterdot', m); d.style.top = meterY(i) + 'px';
    }
    const goal = summit.img('assets/icons/trophy.png', 'stc-metergoal', m);
    G.marker = summit.img('assets/art/head.png', 'stc-marker', m);
    updateMeter(false);
  }
  const meterY = s => 24 + (1 - s / G.N) * 700;
  function updateMeter(animate) {
    const y = meterY(Math.max(0, G.s)) - 40;
    if (animate) { tw(parseFloat(G.marker.style.top) || y, y, 0.5, easeOutBack, v => (G.marker.style.top = v + 'px')); FX.pop(G.marker, 0.2); }
    else G.marker.style.top = y + 'px';
  }

  // ---------------------------------------------------------------- win
  function win() {
    G.done = true; stopTimer();
    const L = G.L, V = G.V;
    const stars = G.wrong === 0 ? 3 : G.wrong <= 2 ? 2 : 1;
    const points = G.points + 50 + G.N * 10 + (G.wrong === 0 ? 100 : 0);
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
    // pulled right up to the branch; the crocodile gives up and sinks away
    setFace(V, 'happy');
    Audio.play('joy', { vol: 0.7 });
    tw(V.ropeLen, 8, 0.5, easeOutBack, v => setRope(V, v));
    LT.cancel(V.croc); LT.moveY(V.croc, 120, 1.4).setEaseInQuad();
    Audio.play('bubbles', { vol: 0.5 });
    const at = summit.stagePos(V.child);
    sparkBurst(G.scene.fx, at.x, at.y - 80, 14, 260, 90);
    confettiRain(stars === 3 ? 60 : 40);
    setTimeout(() => openWin({ stars, points, earned, best }), 1300);
  }
  function openWin({ stars, points, earned, best }) {
    coinsShown = D.coins - earned; refreshVars();
    const p = summit.popup('win', { lvl: G.L, best, earned, rightCount: `${G.right} RIGHT · ${G.wrong} WRONG` }, {
      calls: {
        next: pp => { pp.close(); startLevel(true); },
        home: pp => { pp.close(); G.left = true; summit.go('menu'); },
      },
    });
    const rays = p.find('rays');
    if (rays) { LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 0.5, 0.5).setDelay(0.1); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.1); LT.rotateZ(rays, 360, 24).setRepeat(-1); }
    const sub = p.find('subtitle'); if (sub) { LT.set(sub, { scale: 0.2 }); LT.scale(sub, 1, 0.6).setEaseOutElastic().setDelay(0.25); }
    ['star1', 'star2', 'star3'].forEach((id, i) => {
      const s = p.find(id); if (!s) return;
      summit.setStar(p, id, i < stars);
      const t = 0.6 + i * 0.3;
      LT.set(s, { scale: 0, rotation: -40 });
      LT.scale(s, 1, 0.7).setEaseOutElastic().setDelay(t);
      LT.rotateZ(s, 40, 0.5).setEaseOutBack().setDelay(t);
      if (i < stars) setTimeout(() => {
        Audio.play('levelup', { rate: 1 + i * 0.12, vol: 0.5 });
        const at = summit.stagePos(s);
        burst('assets/fx/star_light.png', summit.fxTop, at.x, at.y, 360, { from: 0.2, dur: 0.7, rot: 60 });
        burst('assets/fx/circle_line_blue.png', summit.fxTop, at.x, at.y, 300, { from: 0.2, dur: 0.6 });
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
      summit.fly('assets/icons/coin.png', p.find('diamond'), p.find('coinIcon'), 7, {
        size: 76, onLand: () => Audio.play('coin', { rate: 1.4, vol: 0.3 }),
        onDone: () => { coinsShown = null; refreshVars(); FX.pop(p.find('coinBar'), 0.2); },
      });
    }, 1900);
  }

  // ---------------------------------------------------------------- too close, lives
  function outOfSteps() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    const useBought = lives.bought > 0;
    const failMsg = useBought
      ? `Use one of your bought lives to pull him ${EXTRA_STEPS} steps up and keep going, or start the level again.`
      : `Pull him ${EXTRA_STEPS} steps up and keep going, or start the level again.`;
    const p = summit.popup('fail', { failMsg, progress: `${G.right} / ${G.right + G.wrong}` }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('share'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('levelup');
          pp.close(); refreshVars();
          const V = G.V; G.s = EXTRA_STEPS;
          setFace(V, 'calm');
          tw(V.ropeLen, childTop(G.s) - ROPE_TOP, 0.8, easeOutBack, v => setRope(V, v));
          crocLevel(V, G.s); updateMeter(true); saveRun();
          setTimeout(nextQuestion, 900);
        },
        giveUp: pp => {
          lives.lose();
          D.run = null; Save.write();
          pp.close(); refreshVars();
          if (lives.canPlay) { toast('−1 life · try again!'); setTimeout(() => startLevel(true), 350); }
          else { G.left = true; summit.go('menu'); setTimeout(openNoLives, 350); }
        },
      },
    });
    if (useBought) p.find('cost').textContent = 'uses one of your bought lives';
    heartsInto(p.find('failHearts'), 56);
    const fc = p.find('failCroc');
    if (fc) { const V = buildScene(fc, { noChild: true }); Object.assign(V.croc.style, { left: '-120px', top: '-40px', width: '640px', height: '333px' }); setTimeout(() => snap(V, 3, 0.2), 500); }
  }
  function openNoLives() {
    const p = summit.popup('nolives', {}, {
      calls: {
        buyAndPlay: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('levelup'); refreshVars();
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
          Audio.play('levelup'); refreshVars();
          const at = summit.stagePos(pp.find('icon')); sparkBurst(summit.fxTop, at.x, at.y, 10, 150, 70); FX.pop(pp.find('icon'), 0.3);
          toast('Life bought!');
        },
      },
    });
  }
  // how to play: the boy on his rope goes up for a right answer and down for a wrong one
  function openHowTo(after) {
    const p = summit.popup('howto', {}, { onClose: () => after && after() });
    const host = p.find('demo');
    const V = buildScene(host, {});
    const k = 0.62;
    host.style.transform = 'none';
    Object.assign(V.croc.style, { left: '120px', top: '250px', width: '420px', height: '218px' });
    Object.assign(V.swing.style, { left: '420px', top: '0px' });
    Object.assign(V.pulley.style, { left: '388px', top: '-32px', width: '64px', height: '64px' });
    Object.assign(V.child.style, { width: 232 * k + 'px', height: 418 * k + 'px', left: -232 * k / 2 + 'px' });
    const tag = summit.el('div', 'stc-tag', host);
    let up = true, len = 70;
    setRope(V, len);
    const loop = () => {
      if (p.closed) return;
      const to = up ? 20 : 120;
      tag.textContent = up ? '✓ RIGHT  →  UP' : '✗ WRONG  →  DOWN';
      tag.className = 'stc-tag ' + (up ? 'stc-tagok' : 'stc-tagbad');
      setFace(V, up ? 'happy' : 'scared');
      tw(len, to, 0.6, up ? easeOutBack : easeInOut, v => setRope(V, v));
      if (!up) setTimeout(() => snap(V, 2, 0.15), 400);
      len = to; up = !up;
      setTimeout(loop, 1700);
    };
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
        pauseHome: pp => { pp.close(); if (G && !G.done) { saveRun(); G.left = true; stopTimer(); summit.portal.gameplayStop(); } summit.go('menu'); },
      },
    });
    p.find('homeBtn2').classList.toggle('s-hidden', !inGame);
    setToggles(p);
  }
  function floatText(t, x, y) {
    const e = summit.el('div', 'stc-float', summit.fxTop, t);
    Object.assign(e.style, { left: x - 100 + 'px', top: y + 'px' });
    LT.moveY(e, -90, 0.9).setEaseOutQuad(); LT.alpha(e, 0, 0.4).setDelay(0.6).setOnComplete(() => e.remove());
  }

  // keyboard: 1-4 or A-D answer
  window.addEventListener('keydown', e => {
    if (!G || G.left || G.busy || summit.popups.some(p => !p.closed)) return;
    const k = '1234'.indexOf(e.key) >= 0 ? '1234'.indexOf(e.key) : 'abcd'.indexOf(e.key.toLowerCase());
    if (k >= 0 && k < 4) choose(k);
  });

  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop, howTo: () => openHowTo(),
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
      if (G) { G.left = true; stopTimer(); G = null; }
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
    if (name === 'menu') { setIcons(); decorateMenu(sc); }
    refreshVars();
  };

  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('state', () => G && { level: G.L, s: G.s, N: G.N, right: G.right, wrong: G.wrong, busy: G.busy, done: G.done, ans: G.q && G.q.right, q: G.q && G.q.text, opts: G.q && G.q.options }, 'level state (tests)');

  summit.go('menu');
  refreshVars();
  setIcons();
}
