// Penalty Goals: score past the goalkeeper. The goal is split into zones, each worth its own points (corners most).
// Swipe up from the ball, or tap a spot in the goal, to shoot. Each level opens with a short practice round, then
// 5 real kicks to reach the target score. The keeper reads shots better, and shots drift a little more, as levels go on.
// Scenes are made by tools/genscenes.py; menu, win, fail and settings use the asset kit's UI layout presets, baked into
// scenes/ so the game runs on any Summit. Art: art/*.py and art/*.svg (open the SVGs in Inkscape to adjust).
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Missing the target and starting the level again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and gives 2 more kicks.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const HINT_COST = 30, EXTRA_KICKS = 2;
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
    game: 'penaltygoals', lifeCost: LIFE_COST, pointCost: POINT_COST,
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

  // ---------------------------------------------------------------- the goal and its zones
  const GOAL = { l: 170, r: 910, top: 600, base: 860 };
  const MID = (GOAL.top + GOAL.base) / 2, COL = (GOAL.r - GOAL.l) / 3;
  const ZONES = [   // [col, row, points]
    { id: 'TL', c: 0, r: 0, pts: 100 }, { id: 'TC', c: 1, r: 0, pts: 40 }, { id: 'TR', c: 2, r: 0, pts: 100 },
    { id: 'BL', c: 0, r: 1, pts: 60 },  { id: 'BC', c: 1, r: 1, pts: 20 }, { id: 'BR', c: 2, r: 1, pts: 60 },
  ];
  ZONES.forEach(z => { z.x0 = GOAL.l + z.c * COL; z.x1 = z.x0 + COL; z.y0 = z.r ? MID : GOAL.top; z.y1 = z.r ? GOAL.base : MID; z.cx = (z.x0 + z.x1) / 2; z.cy = (z.y0 + z.y1) / 2; });
  const zoneAt = (x, y) => ZONES.find(z => x >= z.x0 && x < z.x1 && y >= z.y0 && y < z.y1);
  const BALL0 = { x: 540, y: 1555, size: 120 };
  // where the keeper goes for each zone: offset from the middle of the goal, tilt, pose
  const DIVE = { TL: { x: -250, y: -50, rot: -58, pose: 'stretch' }, TR: { x: 250, y: -50, rot: 58, pose: 'stretch' },
                 BL: { x: -235, y: 30, rot: -80, pose: 'stretch' }, BR: { x: 235, y: 30, rot: 80, pose: 'stretch' },
                 TC: { x: 0, y: -40, rot: 0, pose: 'stretch' }, BC: { x: 0, y: 6, rot: 0, pose: 'low' } };
  const rnd = n => Math.floor(Math.random() * n);

  // ---------------------------------------------------------------- levels
  const KICKS = 5, PRACTICE = 2;
  const targetFor = L => Math.min(380, 120 + (L - 1) * 25);
  const readFor = L => Math.min(0.55, 0.15 + (L - 1) * 0.03);     // chance the keeper reads the shot
  const driftFor = L => Math.min(42, 6 + (L - 1) * 3.5);          // how far a shot can drift from the aim (px)


  // ---------------------------------------------------------------- the keeper: your Spine skeleton (assets/keeper), drawn with the
  // Spine canvas runtime (assets/vendor). Its atlas is recoloured by Summit's palette swap for a new kit every level.
  const KS = 0.54;                                   // skeleton units -> stage px (he stands about 200 px tall; the goal is 260)
  const FOOT = { x: 540, y: GOAL.base + 4 };        // his feet on the goal line
  const KCAN = { x: 0, y: 140, w: 1080, h: 790, res: 1.5 };   // the canvas he is drawn on (stage px), 1.5x for sharpness
  // which dives cover each zone (worked out from where his gloves go in each animation)
  const DIVES = { TL: ['jump_LT_1', 'jump_LT_6', 'jump_LT_5'], BL: ['jump_LT_2', 'jump_LT_4', 'jump_LT_3'],
                  TR: ['jump_RT_6', 'jump_RT_7', 'jump_RT_5'], BR: ['jump_RT_2', 'jump_RT_4', 'jump_RT_1', 'jump_RT_3'],
                  TC: ['jump_MID_2'], BC: ['jump_MID_5', 'jump_MID_3', 'jump_MID_4'] };
  // kits: shirt, trim, shorts and sleeves, boots. Level 1 wears the original kit; then one per level, round and round.
  const KITS = [null,
    { shirt: '#ffd21a', trim: '#262626', shorts: '#1c1c22', boots: '#d83030' }, { shirt: '#3aa8f0', trim: '#f2f2f2', shorts: '#eef2f6', boots: '#202020' },
    { shirt: '#ff7a1a', trim: '#1e2a50', shorts: '#1a1a1e', boots: '#f2f2f2' }, { shirt: '#7a3ae0', trim: '#ffc21a', shorts: '#2a1a50', boots: '#ffc21a' },
    { shirt: '#2a2a2a', trim: '#8af03a', shorts: '#141414', boots: '#8af03a' }, { shirt: '#f2f2f2', trim: '#e02a2a', shorts: '#b01e1e', boots: '#1e2a50' },
    { shirt: '#ff5a9a', trim: '#18b0a0', shorts: '#24324e', boots: '#18b0a0' }, { shirt: '#22b04a', trim: '#ffd21a', shorts: '#f2f2f2', boots: '#202020' },
    { shirt: '#8a1a2a', trim: '#7ac8f0', shorts: '#24324e', boots: '#f2f2f2' }];
  const kitFor = L => KITS[(L - 1) % KITS.length];
  // the colours of the original kit in the atlas (base shade first); each is swapped keeping its shading
  const KIT_FROM = { shirt: ['#d01a1a', '#f03c3c', '#a81c14'], trim: ['#22983a', '#30b04a', '#187e2a'], shorts: ['#24324e', '#303c60', '#18243a'], boots: ['#4a6c9c', '#9cb4d8'] };
  const hex = h => [1, 3, 5].map(i => parseInt(h.slice(i, i + 2), 16));
  const tohex = c => '#' + c.map(v => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, '0')).join('');
  // a kit's palette for Summit's palette swap: every kit colour in the sprite sheet (found by tools/kit_colors.py,
  // assets/keeper/kit-colors.json) mapped to the kit colour at the same brightness, so shading and edges stay smooth
  let kColors = null;
  const rgb2hsv = ([r, g, b]) => { r /= 255; g /= 255; b /= 255; const mx = Math.max(r, g, b), mn = Math.min(r, g, b), d = mx - mn;
    let h = 0; if (d) h = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; return [(h * 60 + 360) % 360, mx ? d / mx : 0, mx]; };
  const hsv2rgb = (h, s, v) => { const f = n => { const k = (n + h / 60) % 6; return v - v * s * Math.max(0, Math.min(k, 4 - k, 1)); }; return [f(5), f(3), f(1)].map(x => x * 255); };
  function kitPalette(kit, parts) {
    if (!kit || !kColors) return null;
    const map = [];
    for (const part of parts) {
      const [th, ts, tv] = rgb2hsv(hex(kit[part]));
      for (const [from, kv, ks] of kColors.parts[part] || []) {
        const v = Math.min(1, tv * kv), s = Math.min(1, ts * Math.min(1.2, ks));
        map.push([from, tohex(hsv2rgb(th, s, tv > 0.85 && ts < 0.15 ? Math.min(1, 0.55 + 0.45 * kv) : v))]);
      }
    }
    return { tolerance: kColors.tolerance, map };
  }
  let spineP = null, kJson = null, kAtlas = null, kSamples = null;
  const kSkel = new Map();                          // kit index -> SkeletonData
  function loadSpine() {
    return spineP || (spineP = new Promise((res, rej) => {
      if (window.spine) return res(window.spine);
      const s = document.createElement('script'); s.src = summit.asset('assets/vendor/spine-canvas.min.js');
      s.onload = () => { seamFix(window.spine); res(window.spine); }; s.onerror = () => rej(new Error('spine runtime')); document.head.appendChild(s);
    }));
  }
  // the canvas renderer draws each mesh triangle on its own and anti-aliasing leaves hairline seams between them:
  // grow each triangle's clip by about a pixel (the texture mapping stays the same) so neighbours overlap
  function seamFix(sp) {
    const R = sp.SkeletonRenderer.prototype; if (R._seamFixed) return; R._seamFixed = true;
    R.drawTriangle = function (img, x0, y0, u0, v0, x1, y1, u1, v1, x2, y2, u2, v2) {
      const ctx = this.ctx, W = img.width, H = img.height, E = 0.35;
      u0 *= W; v0 *= H; u1 *= W; v1 *= H; u2 *= W; v2 *= H;
      const cx = (x0 + x1 + x2) / 3, cy = (y0 + y1 + y2) / 3;
      const grow = (x, y) => { const dx = x - cx, dy = y - cy, l = Math.hypot(dx, dy) || 1; return [x + dx / l * E, y + dy / l * E]; };
      const a0 = grow(x0, y0), a1 = grow(x1, y1), a2 = grow(x2, y2);
      ctx.beginPath(); ctx.moveTo(a0[0], a0[1]); ctx.lineTo(a1[0], a1[1]); ctx.lineTo(a2[0], a2[1]); ctx.closePath();
      x1 -= x0; y1 -= y0; x2 -= x0; y2 -= y0; u1 -= u0; v1 -= v0; u2 -= u0; v2 -= v0;
      const det = 1 / (u1 * v2 - u2 * v1), a = (v2 * x1 - v1 * x2) * det, b = (v2 * y1 - v1 * y2) * det, c = (u1 * x2 - u2 * x1) * det, d = (u1 * y2 - u2 * y1) * det;
      const e = x0 - a * u0 - c * v0, f = y0 - b * u0 - d * v0;
      ctx.save(); ctx.transform(a, b, c, d, e, f); ctx.clip(); ctx.drawImage(img, 0, 0); ctx.restore();
    };
  }
  // the kit texture: Summit's palette swap on the shirt, arms and shorts; on the legs only the boots change,
  // so his skin, socks, knee and face keep their own colours
  const loadPic = src => new Promise((res, rej) => { const i = new Image(); i.onload = () => res(i); i.onerror = rej; i.src = src; });
  let kFrames = null;
  async function kitTexture(kit) {
    const SRC = 'assets/keeper/goalkeeper.webp';
    const base = await loadPic(summit.asset(SRC));
    if (!kit) return base;
    if (!kColors) kColors = await fetch(summit.asset('assets/keeper/kit-colors.json')).then(r => r.json());
    // one palette swap per kit part, then each pixel takes the swap of the part the mask gives it
    const PARTS = ['shirt', 'trim', 'shorts', 'boots'], CODE = { shirt: [255, 0, 0], trim: [0, 255, 0], shorts: [0, 0, 255], boots: [255, 255, 0] };
    const [mask, ...swaps] = await Promise.all([loadPic(summit.asset('assets/keeper/kit-mask.png')),
      ...PARTS.map(p => summit.recolor(SRC, kitPalette(kit, [p])).then(loadPic))]);
    const W = base.width, H = base.height, cv = document.createElement('canvas'); cv.width = W; cv.height = H;
    const g = cv.getContext('2d', { willReadFrequently: true });
    const read = img => { g.clearRect(0, 0, W, H); g.drawImage(img, 0, 0); return g.getImageData(0, 0, W, H).data; };
    const M = read(mask), S = swaps.map(read), out = g.createImageData(W, H), O = out.data, B = read(base);
    for (let i = 0; i < O.length; i += 4) {
      let src = B;
      if (M[i + 3] > 128) { const k = PARTS.findIndex(p => CODE[p][0] === M[i] && CODE[p][1] === M[i + 1] && CODE[p][2] === M[i + 2]); if (k >= 0) src = S[k]; }
      O[i] = src[i]; O[i + 1] = src[i + 1]; O[i + 2] = src[i + 2]; O[i + 3] = B[i + 3];
    }
    g.putImageData(out, 0, 0);
    return cv;
  }
  async function keeperData(L) {
    const sp = await loadSpine();
    if (!kJson) [kJson, kAtlas] = await Promise.all([fetch(summit.asset('assets/keeper/goalkeeper.json')).then(r => r.json()), fetch(summit.asset('assets/keeper/goalkeeper.atlas')).then(r => r.text())]);
    const ki = (L - 1) % KITS.length;
    if (!kSkel.has(ki)) kSkel.set(ki, (async () => {
      const img = await kitTexture(KITS[ki]);
      const atlas = new sp.TextureAtlas(kAtlas);
      for (const pg of atlas.pages) pg.setTexture(new sp.CanvasTexture(img));
      // the skeleton names its meshes "<part>_skin"; the atlas calls them "goallkeeper/<part>"
      class Loader extends sp.AtlasAttachmentLoader {
        fix(name, path) { const p = path || name; if (p.startsWith('bg/')) return null; return p.startsWith('goallkeeper/') ? p : 'goallkeeper/' + p.replace(/_skin$/, ''); }
        newRegionAttachment(skin, name, path, seq) { const p = this.fix(name, path); return p ? super.newRegionAttachment(skin, name, p, seq) : null; }
        newMeshAttachment(skin, name, path, seq) { const p = this.fix(name, path); return p ? super.newMeshAttachment(skin, name, p, seq) : null; }
      }
      const data = new sp.SkeletonJson(new Loader(atlas)).readSkeletonData(kJson);
      if (!kSamples) kSamples = sampleGloves(sp, data);
      return data;
    })());
    return { sp, data: await kSkel.get(ki) };
  }
  // where his gloves are during each dive (skeleton units), every 1/60 s from 0.1 s to 0.7 s
  function sampleGloves(sp, data) {
    const sk = new sp.Skeleton(data), out = {};
    for (const a of data.animations) {
      const rows = [];
      for (let t = 0.1; t <= 0.7; t += 1 / 60) {
        sk.setToSetupPose(); a.apply(sk, 0, t, false, null, 1, sp.MixBlend.setup, sp.MixDirection.mixIn); sk.updateWorldTransform();
        const l = sk.findBone('palm_LT'), r = sk.findBone('palm_RT');
        rows.push({ t, L: [l.worldX, l.worldY], R: [r.worldX, r.worldY] });
      }
      out[a.name] = rows;
    }
    return out;
  }
  // a keeper on a canvas. opts: { canvas: {x,y,w,h,res}, foot: {x,y}, scale }
  function makeKeeper(host, L, opts = {}) {
    const C = opts.canvas || KCAN, F = opts.foot || FOOT, S = opts.scale || KS;
    const K = { canvas: summit.el('canvas', 'pg-kcanvas', host), ready: false, dead: false, offX: 0, offY: 0, follow: null };
    K.canvas.width = C.w * C.res; K.canvas.height = C.h * C.res;
    Object.assign(K.canvas.style, { left: C.x + 'px', top: C.y + 'px', width: C.w + 'px', height: C.h + 'px' });
    const g = K.canvas.getContext('2d');
    K.toStage = (x, y) => ({ x: F.x + x * S, y: F.y - y * S });
    K.glove = () => {
      if (!K.sk) return null;
      const l = K.sk.findBone('palm_LT'), r = K.sk.findBone('palm_RT');
      return K.toStage((l.worldX + r.worldX) / 2, (l.worldY + r.worldY) / 2);
    };
    K.idle = () => { if (!K.ready) return (K.pending = 'idle'); K.slide = null; K.offX = K.offY = 0; K.state.setAnimation(0, 'idle', true).mixDuration = 0; K.state.timeScale = 1.15; };
    // dive: play `name` at `ts`; slide him by (dx, dy) units over the first `slideT` s
    K.dive = (name, ts, dx = 0, dy = 0, slideT = 0.4) => {
      if (!K.ready) return;
      const e = K.state.setAnimation(0, name, false); e.mixDuration = 0.06;
      K.state.timeScale = ts;
      K.slide = { t: 0, dur: slideT, x0: K.offX, y0: K.offY, x1: dx, y1: dy };
    };
    keeperData(L).then(({ sp, data }) => {
      if (K.dead) return;
      K.sp = sp; K.sk = new sp.Skeleton(data); K.sk.setSkinByName('form'); K.sk.setSlotsToSetupPose();
      K.state = new sp.AnimationState(new sp.AnimationStateData(data));
      K.renderer = new sp.SkeletonRenderer(g); K.renderer.triangleRendering = true;
      K.ready = true; K.idle();
      if (opts.onReady) opts.onReady(K);
    }).catch(err => console.warn('[keeper]', err.message));
    let last = performance.now();
    const frame = now => {
      if (K.dead || !K.canvas.isConnected) { K.dead = true; return; }
      requestAnimationFrame(frame);
      const dt = Math.min(0.05, (now - last) / 1000); last = now;
      if (!K.ready) return;
      if (K.slide) {
        const s = K.slide; s.t += dt; const k = Math.min(1, s.t / s.dur), e = 1 - Math.pow(1 - k, 3);
        K.offX = s.x0 + (s.x1 - s.x0) * e; K.offY = s.y0 + (s.y1 - s.y0) * e; if (k >= 1) K.slide = null;
      }
      K.state.update(dt); K.state.apply(K.sk);
      K.sk.x = K.offX; K.sk.y = K.offY; K.sk.updateWorldTransform();
      g.setTransform(1, 0, 0, 1, 0, 0); g.clearRect(0, 0, K.canvas.width, K.canvas.height);
      g.setTransform(C.res * S, 0, 0, -C.res * S, (F.x - C.x) * C.res, (F.y - C.y) * C.res);
      K.renderer.draw(K.sk);
      if (K.follow) { const p = K.glove(); if (p) K.follow(p); }
    };
    requestAnimationFrame(frame);
    return K;
  }
  // choose the dive for a zone. With the ball's spot (a save), pick the dive and moment his gloves meet it,
  // and time it so they meet as the ball arrives (`arrive` s from now).
  // choose the dive for a zone and when to start it. `arrive` = seconds until the ball reaches the goal.
  // He always dives at full speed (1.3x his animation); for a save the start is delayed so his gloves meet the ball
  // as it arrives. For a wrong guess he commits a moment before the ball gets there.
  const DIVE_SPEED = 1.3;
  function keeperDive(K, zid, ball, arrive) {
    const set = DIVES[zid] || DIVES.BC;
    if (!K.ready || !kSamples) return;
    if (!ball) {
      const n = set[rnd(set.length)], reach = 0.36 / DIVE_SPEED;
      setTimeout(() => K.dive(n, DIVE_SPEED, (Math.random() - 0.5) * 60, 0, reach), Math.max(0, arrive - reach - 0.06) * 1000);
      return;
    }
    const bx = (ball.x - FOOT.x) / KS, by = (FOOT.y - ball.y) / KS;
    let best = null;
    for (const n of set) for (const r of kSamples[n] || []) for (const h of [r.L, r.R]) {
      if (r.t / DIVE_SPEED > arrive - 0.05) continue;            // he has to get there in time
      const dx = Math.max(-110, Math.min(110, bx - h[0])), dy = Math.max(-30, Math.min(70, by - h[1]));
      const miss = Math.hypot(bx - h[0] - dx, by - h[1] - dy), cost = miss * 3 + Math.hypot(dx, dy) * 0.5 + Math.abs(r.t - 0.4) * 60;
      if (!best || cost < best.cost) best = { n, t: r.t, dx, dy, cost };
    }
    const reach = best.t / DIVE_SPEED;
    setTimeout(() => K.dive(best.n, DIVE_SPEED, best.dx, best.dy, reach), Math.max(0, arrive - reach) * 1000);
  }
  // ---------------------------------------------------------------- the scene
  function buildScene(host) {
    const V = { host };
    V.zones = ZONES.map(z => {
      const e = summit.el('div', 'pg-zone' + (z.pts >= 100 ? ' pg-gold' : z.pts >= 60 ? ' pg-silver' : ''), host);
      Object.assign(e.style, { left: z.x0 + 4 + 'px', top: z.y0 + 4 + 'px', width: COL - 8 + 'px', height: z.y1 - z.y0 - 8 + 'px' });
      summit.el('div', 'pg-zonepts', e, String(z.pts));
      return e;
    });
    V.net = summit.img('assets/art/net.png', 'pg-net', host);
    Object.assign(V.net.style, { left: GOAL.l - 20 + 'px', top: GOAL.top - 20 + 'px', width: GOAL.r - GOAL.l + 40 + 'px', height: GOAL.base - GOAL.top + 40 + 'px' });
    V.keeper = makeKeeper(host, G ? G.L : 1);
    V.shadow = summit.el('div', 'pg-shadow', host);
    V.ball = summit.img('assets/art/ball.png', 'pg-ball', host);
    V.reticle = summit.el('div', 'pg-reticle', host);
    resetBall(V);
    return V;
  }
  function resetBall(V) {
    LT.cancel(V.ball); LT.cancel(V.shadow);
    Object.assign(V.ball.style, { left: BALL0.x - BALL0.size / 2 + 'px', top: BALL0.y - BALL0.size / 2 + 'px', width: BALL0.size + 'px', height: BALL0.size + 'px', opacity: 1, transform: 'none', zIndex: 20 });
    Object.assign(V.shadow.style, { left: BALL0.x - 60 + 'px', top: BALL0.y + 40 + 'px', width: '120px', height: '30px', opacity: 0.5 });
    V.reticle.style.display = 'none';
  }
  function keeperReset(V) { V.keeper.follow = null; V.keeper.idle(); }

  // ---------------------------------------------------------------- playing
  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level;
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    const kicks0 = KICKS + (lives.free === 0 ? EXTRA_KICKS : 0);
    G = { L, target: targetFor(L), kicks: run ? run.kicks : kicks0, maxKicks: run ? run.maxKicks : kicks0, results: run ? run.results : [], score: run ? run.score : 0,
          streak: 0, practice: run ? 0 : PRACTICE, done: false, busy: true };
    const sc = summit.go('game'); G.scene = sc;
    const stage = sc.find('stage'); stage.innerHTML = '';   // NEXT reuses the game screen: clear the last level's goal zones and keeper
    G.V = buildScene(stage);
    keeperReset(G.V);
    drawKicks(); updateScore();
    saveRun(); refreshVars();
    summit.portal.levelStart(L); summit.portal.gameplayStart();
    bindAim(sc);
    if (!D.seenGuide) { D.seenGuide = true; Save.write(); openHowTo(() => beginPhase()); }
    else beginPhase();
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, kicks: G.kicks, maxKicks: G.maxKicks, results: G.results, score: G.score };
    Save.write();
  }
  function beginPhase() {
    const sc = G.scene;
    sc.find('skipBtn').classList.toggle('s-hidden', !G.practice);
    if (G.practice) banner('PRACTICE', `${G.practice} kicks to warm up`, () => ready());
    else banner('REAL PLAY!', `Score ${G.target} in ${G.kicks} kicks`, () => ready(), true);
  }
  function ready() {
    if (!G || G.done || G.left) return;
    resetBall(G.V); keeperReset(G.V);
    summit.set({ tip: G.practice ? `PRACTICE · ${G.practice} LEFT · SWIPE UP OR TAP THE GOAL` : 'SWIPE UP FROM THE BALL, OR TAP THE GOAL' });
    LT.set(G.V.ball, { scale: 0.4 }); LT.scale(G.V.ball, 1, 0.35).setEaseOutBack();
    G.busy = false;
  }
  function banner(t, sub, done, whistle) {
    const b = G.scene.find('banner');
    summit.set({ banner: t, bannerSub: sub || '' });
    LT.cancel(b); LT.set(b, { scale: 0.3, alpha: 0 }); LT.alpha(b, 1, 0.2); LT.scale(b, 1, 0.5).setEaseOutBack();
    Audio.play(whistle ? 'whistle' : 'banner', { vol: 0.6 });
    setTimeout(() => { LT.alpha(b, 0, 0.25); LT.scale(b, 1.2, 0.25).setOnComplete(() => done && done()); }, 1300);
  }
  function skipPractice() { if (!G || !G.practice || G.busy && !G.aiming) return; G.practice = 0; G.busy = true; beginPhase(); }
  // aiming: tap the goal (the shot goes there), or swipe up from the ball (the swipe points the shot)
  function bindAim(sc) {
    const stage = sc.find('stage');
    const local = e => { const p = summit.toStage(e.clientX, e.clientY), c = summit.stagePos(stage); return { x: p.x - (c.x - 540), y: p.y - (c.y - 960) }; };
    const inGoal = p => p.x > GOAL.l - 120 && p.x < GOAL.r + 120 && p.y > GOAL.top - 120 && p.y < GOAL.base + 60;
    const aimFrom = (s, p) => s.tap ? { x: p.x, y: p.y } : { x: 540 + (p.x - s.x) * 1.7, y: GOAL.base + (p.y - s.y) * 0.62 };
    const clampAim = a => ({ x: Math.max(GOAL.l - 110, Math.min(GOAL.r + 110, a.x)), y: Math.max(GOAL.top - 110, Math.min(GOAL.base - 6, a.y)) });
    stage.onpointerdown = e => {
      if (!G || G.busy || G.done || summit.popups.some(p => !p.closed)) return;
      const p = local(e);
      if (p.y < 280) return;
      const s = { x: p.x, y: p.y, tap: inGoal(p) };
      G.aiming = s;
      const show = q => { const a = clampAim(aimFrom(s, q)); G.aim = a; const r = G.V.reticle; r.style.display = 'block'; r.style.left = a.x - 36 + 'px'; r.style.top = a.y - 36 + 'px'; };
      if (s.tap) show(p);
      const move = ev => show(local(ev));
      const up = ev => {
        window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up);
        G.aiming = null;
        const q = local(ev);
        if (!s.tap && s.y - q.y < 60) { G.V.reticle.style.display = 'none'; return; }   // too short to be a kick
        if (!G.aim) return;
        kick(G.aim);
      };
      window.addEventListener('pointermove', move); window.addEventListener('pointerup', up);
    };
  }
  // ---------------------------------------------------------------- the kick
  function kick(aim) {
    G.busy = true; G.aim = null;
    const V = G.V, practice = G.practice > 0;
    V.reticle.classList.add('pg-locked'); setTimeout(() => { V.reticle.style.display = 'none'; V.reticle.classList.remove('pg-locked'); }, 400);
    // the shot drifts a little from the aim
    const drift = practice ? 4 : driftFor(G.L), a = Math.random() * Math.PI * 2, r = Math.sqrt(Math.random()) * drift;
    const T = { x: aim.x + Math.cos(a) * r, y: aim.y + Math.sin(a) * r };
    const zone = zoneAt(T.x, T.y);
    // the keeper commits: reads the shot sometimes, otherwise guesses
    const read = G.forceRead != null ? G.forceRead : practice ? 0.05 : readFor(G.L);
    let kz;
    if (zone && Math.random() < read) kz = zone.id;
    else { const w = [1.1, 0.9, 1.1, 1, 1.4, 1], tot = w.reduce((s, v) => s + v, 0); let x = Math.random() * tot; kz = ZONES[w.findIndex(v => (x -= v) < 0)].id; }
    Audio.play('kick', { vol: 0.8 });
    // the dive: he commits 0.11 s after the kick; the ball arrives 0.62 s after it
    const willSave = zone && zone.id === kz;
    keeperDive(V.keeper, kz, willSave ? T : null, 0.62);
    // flight: shrinks with distance, lifts in an arc, spins
    const dur = 0.62, t0 = performance.now(), s1 = 46;
    const hitPost = !zone && (Math.abs(T.x - GOAL.l) < 16 || Math.abs(T.x - GOAL.r) < 16 || Math.abs(T.y - GOAL.top) < 14) && T.y > GOAL.top - 20 && T.x > GOAL.l - 20 && T.x < GOAL.r + 20;
    const saved = zone && zone.id === kz;
    const fly = now => {
      const k = Math.min(1, (now - t0) / (dur * 1000)), e = 1 - Math.pow(1 - k, 2);
      const size = BALL0.size + (s1 - BALL0.size) * e;
      const x = BALL0.x + (T.x - BALL0.x) * e, y = BALL0.y + (T.y - BALL0.y) * e - Math.sin(k * Math.PI) * 90;
      Object.assign(V.ball.style, { left: x - size / 2 + 'px', top: y - size / 2 + 'px', width: size + 'px', height: size + 'px', transform: `rotate(${k * 900}deg)` });
      const gy = BALL0.y + 40 + (GOAL.base - BALL0.y - 30) * e;
      Object.assign(V.shadow.style, { left: x - size / 2 + 'px', top: gy + 'px', width: size + 'px', height: size * 0.25 + 'px', opacity: 0.5 - k * 0.3 });
      if (k < 1) return requestAnimationFrame(fly);
      resolve({ T, zone, saved, hitPost, kz, size });
    };
    requestAnimationFrame(fly);
  }
  function resolve({ T, zone, saved, hitPost, kz, size }) {
    const V = G.V, practice = G.practice > 0;
    let pts = 0, result;
    if (saved) {
      result = 'save';
      Audio.play('save', { vol: 0.6 }); Audio.play('oh', { vol: 0.5 });
      // caught: the ball stays in his gloves as he lands
      V.keeper.follow = p => Object.assign(V.ball.style, { left: p.x - size / 2 + 'px', top: p.y - size / 2 + 'px' });
      bannerQuick('SAVED!', '#ff8a7a');
      FX.shake(V.keeper.canvas, 6, 0.3);
    } else if (zone) {
      result = 'goal';
      G.streak = practice ? 0 : G.streak + 1;
      pts = zone.pts + (G.streak > 1 ? (G.streak - 1) * 10 : 0);
      Audio.play('goal', { vol: 0.7 }); setTimeout(() => Audio.play(Math.random() < 0.5 ? 'cheer' : 'wow', { vol: 0.6 }), 150);
      // into the net: the net bulges, the zone lights up
      LT.scale(V.ball, 0.8, 0.2); V.ball.style.zIndex = 5;
      V.net.classList.add('pg-bulge'); setTimeout(() => V.net.classList.remove('pg-bulge'), 600);
      const ze = V.zones[ZONES.indexOf(zone)]; ze.classList.add('pg-hit'); setTimeout(() => ze.classList.remove('pg-hit'), 900);
      sparkBurst(G.scene.fx, T.x, T.y, 14, 220, 80);
      burst('assets/fx/circle_line_blue.png', G.scene.fx, T.x, T.y, 280, { from: 0.2, dur: 0.6 });
      floatText(practice ? 'GOAL!' : `+${pts}`, T.x, T.y - 40);
      bannerQuick(zone.pts >= 100 ? 'TOP CORNER!' : 'GOAL!', '#ffe066');
      FX.shake(G.scene.find('stage'), 5, 0.3);
    } else if (hitPost) {
      result = 'post';
      Audio.play('post', { vol: 0.7 });
      LT.move(V.ball, { x: (540 - T.x) * 0.3, y: 260 }, 0.6).setEaseOutQuad();
      bannerQuick('OFF THE POST!', '#ffffff');
      FX.shake(G.scene.find('stage'), 8, 0.3);
    } else {
      result = 'miss';
      Audio.play('miss', { vol: 0.6 });
      LT.move(V.ball, { x: (T.x - 540) * 0.3, y: -60 }, 0.4); LT.alpha(V.ball, 0, 0.4);
      bannerQuick(T.y < GOAL.top ? 'OVER!' : 'WIDE!', '#ffffff');
    }
    if (result !== 'goal') G.streak = practice ? G.streak : 0;
    if (practice) {
      G.practice--;
      setTimeout(() => { if (G.practice) ready(); else { G.busy = true; beginPhase(); } }, 1500);
      return;
    }
    G.score += pts; G.kicks--; G.results.push(result === 'goal' ? 1 : 0);
    drawKicks(true); updateScore(true); saveRun();
    setTimeout(() => {
      if (G.score >= G.target && !G.wonOnce) G.wonOnce = true;
      if (G.kicks <= 0) return G.score >= G.target ? win() : outOfKicks();
      ready();
    }, 1500);
  }
  function bannerQuick(t, color) {
    const e = summit.el('div', 'pg-flash', G.scene.fx, t); e.style.color = color;
    LT.set(e, { scale: 0.3 }); LT.scale(e, 1, 0.35).setEaseOutBack(); LT.alpha(e, 0, 0.3).setDelay(0.9).setOnComplete(() => e.remove());
  }
  function drawKicks(pop) {
    const host = G.scene.find('kicks'); host.innerHTML = '';
    const n = Math.max(G.maxKicks, G.results.length + G.kicks), size = n > 6 ? 46 : 56, gap = 10, x0 = (420 - (n * size + (n - 1) * gap)) / 2;
    for (let i = 0; i < n; i++) {
      const used = i < G.results.length;
      const b = summit.img('assets/art/ball.png', 'pg-kick' + (used ? (G.results[i] ? ' pg-kgoal' : ' pg-kmiss') : ''), host);
      Object.assign(b.style, { left: x0 + i * (size + gap) + 'px', top: (72 - size) / 2 + 'px', width: size + 'px', height: size + 'px' });
      if (used) { const m = summit.el('div', 'pg-kmark', host, G.results[i] ? '✓' : '✗'); Object.assign(m.style, { left: x0 + i * (size + gap) + 'px', top: (72 - size) / 2 + 'px', width: size + 'px', height: size + 'px' }); }
      if (pop && i === G.results.length - 1) { LT.set(b, { scale: 1.6 }); LT.scale(b, 1, 0.4).setEaseOutBack(); }
    }
  }
  function updateScore(pop) {
    summit.set({ scoreLine: `${G.score} / ${G.target}` });
    const p = G.scene.find('scorePill');
    p.classList.toggle('pg-reached', G.score >= G.target);
    if (pop) FX.pop(p, 0.15);
  }
  function floatText(t, x, y) {
    const e = summit.el('div', 'pg-float', G.scene.fx, t);
    Object.assign(e.style, { left: x - 150 + 'px', top: y + 'px' });
    LT.moveY(e, -90, 0.9).setEaseOutQuad(); LT.alpha(e, 0, 0.4).setDelay(0.6).setOnComplete(() => e.remove());
  }

  // ---------------------------------------------------------------- win
  function win() {
    G.done = true;
    const L = G.L, goals = G.results.reduce((s, v) => s + v, 0);
    const stars = G.score >= G.target * 1.5 ? 3 : G.score >= G.target * 1.2 ? 2 : 1;
    const points = G.score + goals * 10;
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
    openWin({ stars, points, earned, best, goals });
  }
  function openWin({ stars, points, earned, best, goals }) {
    coinsShown = D.coins - earned; refreshVars();
    const p = summit.popup('win', { lvl: G.L, best, earned, rightCount: `${goals} GOAL${goals === 1 ? '' : 'S'} · TARGET ${G.target}` }, {
      calls: { next: pp => { pp.close(); startLevel(true); }, home: pp => { pp.close(); G.left = true; summit.go('menu'); } },
    });
    const rays = p.find('rays');
    if (rays) { LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 0.5, 0.5).setDelay(0.1); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.1); LT.rotateZ(rays, 360, 24).setRepeat(-1); }
    const sub = p.find('subtitle'); if (sub) { LT.set(sub, { scale: 0.2 }); LT.scale(sub, 1, 0.6).setEaseOutElastic().setDelay(0.25); }
    ['star1', 'star2', 'star3'].forEach((id, i) => {
      const s = p.find(id); if (!s) return;
      summit.setStar(p, id, i < stars);
      const t = 0.6 + i * 0.3;
      LT.set(s, { scale: 0, rotation: -40 }); LT.scale(s, 1, 0.7).setEaseOutElastic().setDelay(t); LT.rotateZ(s, 40, 0.5).setEaseOutBack().setDelay(t);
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
      summit.fly('assets/icons/coin.png', p.find('diamond'), p.find('coinIcon'), 7, {
        size: 76, onLand: () => Audio.play('coin', { rate: 1.4, vol: 0.3 }),
        onDone: () => { coinsShown = null; refreshVars(); FX.pop(p.find('coinBar'), 0.2); },
      });
    }, 1900);
  }

  // ---------------------------------------------------------------- short of the target, lives
  function outOfKicks() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    G.busy = true;
    const useBought = lives.bought > 0;
    const failMsg = useBought ? `Use one of your bought lives for ${EXTRA_KICKS} more kicks, or start the level again.` : `Take ${EXTRA_KICKS} more kicks and keep going, or start the level again.`;
    const p = summit.popup('fail', { failMsg, progress: `${G.score} / ${G.target}` }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('share'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('levelup');
          G.kicks += EXTRA_KICKS; G.maxKicks += EXTRA_KICKS;
          drawKicks(); refreshVars(); saveRun(); pp.close(); setTimeout(ready, 300);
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
    const fb = p.find('failBall'); if (fb) { LT.rotateZ(fb, 360, 3).setRepeat(-1); }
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
  // how to play: the ball goes into the top corner while the keeper dives the other way
  function openHowTo(after) {
    const p = summit.popup('howto', {}, { onClose: () => after && after() });
    const host = p.find('demo');
    summit.el('div', 'pg-demogoal', host);
    const K = makeKeeper(host, D.level || 1, { canvas: { x: 0, y: 0, w: 800, h: 420, res: 1.5 }, foot: { x: 400, y: 262 }, scale: 0.3 });
    const bl = summit.img('assets/art/ball.png', 'pg-demoimg', host);
    const hand = summit.img('assets/icons/tap.png', 'pg-demoimg', host);
    Object.assign(hand.style, { width: '110px', height: '110px' });
    const loop = () => {
      if (p.closed) return;
      Object.assign(bl.style, { left: '370px', top: '330px', width: '60px', height: '60px' }); LT.set(bl, { x: 0, y: 0, scale: 1 });
      Object.assign(hand.style, { left: '380px', top: '360px' }); LT.set(hand, { x: 0, y: 0 });
      K.idle();
      LT.move(hand, { x: 120, y: -150 }, 0.6).setDelay(0.4).setEaseOutQuad();
      setTimeout(() => {
        if (p.closed) return;
        LT.move(bl, { x: 200, y: -300 }, 0.5).setEaseOutQuad(); LT.scale(bl, 0.6, 0.5);
        K.dive('jump_LT_1', 1.1);
        Audio.play('kick', { vol: 0.4 });
      }, 1000);
      setTimeout(loop, 3000);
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
        pauseHome: pp => { pp.close(); if (G && !G.done) { saveRun(); G.left = true; summit.portal.gameplayStop(); } summit.go('menu'); },
      },
    });
    p.find('homeBtn2').classList.toggle('s-hidden', !inGame);
    setToggles(p);
  }
  // menu: the goal and net behind the logo (no keeper: he stood in front of the play button)
  function decorateMenu(sc) {
    const host = sc.find('menuScene'); if (!host || host.dataset.built) return;
    host.dataset.built = '1';
    const n = summit.img('assets/art/net.png', 'pg-net', host);
    Object.assign(n.style, { left: GOAL.l - 20 + 'px', top: GOAL.top - 20 + 'px', width: GOAL.r - GOAL.l + 40 + 'px', height: GOAL.base - GOAL.top + 40 + 'px' });
  }

  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop, howTo: () => openHowTo(), skipPractice,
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
    if (name === 'menu') { setIcons(); decorateMenu(sc); }
    refreshVars();
  };
  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('state', () => G && { level: G.L, score: G.score, target: G.target, kicks: G.kicks, practice: G.practice, busy: G.busy, done: G.done, results: G.results }, 'level state (tests)');
  summit.command('reads', n => { if (G) G.forceRead = n === '' ? null : +n; return G && G.forceRead; }, 'reads <0..1> keeper read chance (tests)');
  summit.command('shoot', xy => { const [x, y] = String(xy).split(',').map(Number); if (G && !G.busy) kick({ x, y }); return 'ok'; }, 'shoot x,y (tests)');

  summit.go('menu');
  refreshVars();
  setIcons();
}
