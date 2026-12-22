// Splash Dash: a swimming race. Tap the LEFT and RIGHT pads in rhythm to swim; a steady beat builds speed,
// tapping too fast or out of turn tires the swimmer (stamina bar). Dive on the horn for a boost.
// Freestyle = LEFT, RIGHT in turn · Backstroke = two taps per arm (LEFT, LEFT, RIGHT, RIGHT) · Butterfly = both pads together.
// Scenes are made by tools/genscenes.py; menu, win, fail and settings use the asset kit's UI layout presets, baked into
// scenes/ so the game runs on any Summit. Art: art/pool.py and art/logo.mjs (SVG sources open in Inkscape).
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Using up a level's races and starting the level again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and gives 2 more races.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const HINT_COST = 0, EXTRA_TRIES = 2;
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
    game: 'splashdash', lifeCost: LIFE_COST, pointCost: POINT_COST,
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

  // ---------------------------------------------------------------- strokes and races
  // T = the ideal time between taps (s), vmax = top speed with a perfect beat (m/s), seq = the tap pattern
  const STROKES = {
    free: { name: 'FREESTYLE', T: 0.40, vmax: 2.10, seq: ['L', 'R'], tip: 'TAP LEFT, RIGHT, LEFT, RIGHT',
      how1: 'Tap LEFT and RIGHT in turn, one tap for each arm.', how2: 'Watch the beat bar above the pads: tap when its marker is in the green PERFECT zone. Too fast, or the same pad twice, tires your swimmer.' },
    back: { name: 'BACKSTROKE', T: 0.34, vmax: 1.85, seq: ['L', 'L', 'R', 'R'], tip: 'TAP LEFT, LEFT, RIGHT, RIGHT',
      how1: 'On your back each arm makes a long sweep: tap each pad TWICE, then switch.', how2: 'LEFT, LEFT, RIGHT, RIGHT. Tap each time the beat bar marker reaches the green zone.' },
    fly: { name: 'BUTTERFLY', T: 0.62, vmax: 1.95, seq: ['B'], tip: 'TAP BOTH PADS TOGETHER',
      how1: 'Both arms pull together: tap LEFT and RIGHT at the same time.', how2: 'A slower, powerful beat: tap both when the marker reaches the green zone. One hand alone breaks the stroke.' },
  };
  const SCHED = [['free', 25], ['free', 25], ['free', 50], ['back', 25], ['back', 50], ['fly', 25], ['free', 50], ['fly', 50], ['back', 50], ['free', 50]];
  function raceFor(L) {
    const [stroke, dist] = L <= SCHED.length ? SCHED[L - 1] : [['free', 'back', 'fly'][(L - 1) % 3], 50];
    const opp = L <= 3 ? 3 : 4;
    const need = L <= 7 ? 3 : L <= 11 ? 2 : 1;
    const pace = Math.min(0.95, 0.6 + 0.035 * (L - 1));                // opponents' speed as a share of a perfect beat
    const S = STROKES[stroke];
    const target = Math.round(dist / (S.vmax * 0.88) * 10) / 10;        // bonus time
    return { stroke, dist, opp, need, pace, target };
  }
  const NAMES = ['ADE', 'MIKA', 'LENA', 'KOFI', 'SARA', 'IVAN', 'TOMI', 'NIA', 'JONAS', 'ZARA', 'OBI', 'ELLA'];
  const ORD = n => n + (n === 1 ? 'ST' : n === 2 ? 'ND' : n === 3 ? 'RD' : 'TH');
  const PLACE_PTS = [300, 200, 120, 60, 30];

  // ---------------------------------------------------------------- the pool (stage coordinates, see art/pool.py)
  const PX0 = 40, LANE = 200, PY0 = 300, PY1 = 1290, SC = 0.8, K = 1.6;   // K = water drag per second
  const MH = (PY1 - PY0 - 24) / 25;
  const laneX = l => PX0 + LANE * l + LANE / 2;
  function headPos(d, dist) {
    const legs = dist / 25, k = Math.min(legs - 1, Math.floor(d / 25)), p = Math.min(25, d - 25 * k);
    return k % 2 === 0 ? { y: PY1 - 12 - p * MH, up: true } : { y: PY0 + 12 + p * MH, up: false };
  }

  // ---------------------------------------------------------------- a swimmer: parts stacked on one 160x320 canvas
  function makeSwimmer(layer, look, lane, opts = {}) {
    const el = summit.el('div', 'sd-swimmer', layer);
    const part = (src, cls) => summit.img(src, 'sd-part ' + (cls || ''), el);
    const s = { el, look, lane, d: 0, v: 0, rot: 0, scale: SC, phase: { L: 1, R: 1 }, cyc: { L: 0.8, R: 0.8 }, kick: Math.random() * 6, face: !!opts.face };
    s.shadow = part('assets/art/shadow.png', 'sd-shadow');
    s.foam = part('assets/art/foam.png', 'sd-foam');
    s.legs = part(`assets/art/legs_${look}.png`, 'sd-legs');
    s.armL = summit.img(`assets/art/arm_${look}.png`, 'sd-arm sd-armL', el);
    s.armR = summit.img(`assets/art/arm_${look}.png`, 'sd-arm sd-armR', el);
    s.body = part(`assets/art/body_${look}.png`);
    s.cap = opts.cap || null;
    s.head = part(headSrc(s), 'sd-head');
    if (opts.tag) { s.tag = summit.el('div', 'sd-tag' + (opts.me ? ' sd-me' : ''), layer, opts.tag); }
    return s;
  }
  // the player wears the cap chosen in the shop
  const headSrc = s => s.cap ? `assets/art/${s.face ? 'face' : 'head'}_cap_${s.cap}.png` : `assets/art/${s.face ? 'face' : 'head'}_${s.look}.png`;
  function setFace(s, face) { if (s.face === face) return; s.face = face; s.head.src = summit.asset(headSrc(s)); }
  // arm angle for a stroke phase (0..1): out through the side and back; the first half is the pull (under water)
  function drawArm(img, side, ph, mode) {
    let ang = 0, under = false;
    if (mode === 'block') ang = 14;
    else if (mode === 'glide') ang = 6;
    else if (ph < 1) { ang = 180 * (1 - Math.cos(2 * Math.PI * ph)) / 2; under = ph < 0.5; }
    const sgn = side === 'L' ? -1 : 1;
    img.style.transform = `rotate(${sgn * ang}deg) scaleY(${under ? 0.78 : 0.92})`;
    img.style.opacity = under ? 0.72 : 1;
  }
  function drawSwimmer(s, x, y, mode, dt) {
    s.kick += dt * (mode === 'swim' ? 9 + s.v * 4 : mode === 'glide' ? 12 : 0);
    s.el.style.transform = `translate(${x - 80}px, ${y - 62}px) rotate(${s.rot}deg) scale(${s.scale})`;
    drawArm(s.armL, 'L', s.phase.L, mode); drawArm(s.armR, 'R', s.phase.R, mode);
    const roll = mode === 'swim' ? Math.sin(Math.PI * (s.phase.L < 1 ? s.phase.L : 0)) - Math.sin(Math.PI * (s.phase.R < 1 ? s.phase.R : 0)) : 0;
    s.body.style.transform = `scaleX(${1 - Math.abs(roll) * 0.06})`;
    s.legs.style.transform = mode === 'block' ? 'scaleY(.55) translateY(-120px)' : `skewX(${Math.sin(s.kick) * 5}deg) scaleY(${1 - Math.abs(Math.sin(s.kick)) * 0.04})`;
    s.legs.style.opacity = mode === 'block' ? 0 : 1;
    s.foam.style.opacity = mode === 'block' ? 0 : Math.min(0.9, s.v / 2.2);
    s.shadow.style.opacity = mode === 'air' ? 0.9 : mode === 'block' ? 0 : 0.5;
    if (s.tag) { s.tag.style.transform = `translate(${x - 60}px, ${(mode === 'block' ? PY1 - 64 : y + (s.rot > 90 ? -140 : 120))}px)`; s.tag.style.opacity = mode === 'block' || G?.phase === 'done' ? 1 : 0.85; }
  }
  // advance arm phases; returns true when a hand enters the water
  function stepArms(s, dt) {
    let entry = false;
    for (const k of ['L', 'R']) {
      if (s.phase[k] >= 1) continue;
      const before = s.phase[k];
      s.phase[k] = Math.min(1, s.phase[k] + dt / s.cyc[k]);
      if (before < 0.92 && s.phase[k] >= 0.92) entry = k;
    }
    return entry;
  }
  function startArm(s, k, cyc) { s.phase[k] = 0; s.cyc[k] = cyc; }
  function splashAt(layer, x, y, size = 70, life = 0.45) {
    const e = summit.img('assets/art/splash.png', 'sd-fx', layer);
    Object.assign(e.style, { left: x - size / 2 + 'px', top: y - size / 2 + 'px', width: size + 'px', height: size + 'px' });
    LT.set(e, { scale: 0.3, alpha: 0.9 }); LT.scale(e, 1, life).setEaseOutQuad(); LT.alpha(e, 0, life * 0.7).setDelay(life * 0.3).setOnComplete(() => e.remove());
  }
  function drops(layer, x, y, n = 8, spread = 90) {
    for (let i = 0; i < n; i++) {
      const e = summit.img('assets/art/drop.png', 'sd-fx', layer), s = 10 + Math.random() * 16;
      Object.assign(e.style, { left: x - s / 2 + 'px', top: y - s / 2 + 'px', width: s + 'px', height: s + 'px' });
      const a = Math.random() * Math.PI * 2, r = spread * (0.4 + Math.random() * 0.7);
      LT.move(e, { x: Math.cos(a) * r, y: Math.sin(a) * r }, 0.5).setEaseOutQuad(); LT.alpha(e, 0, 0.25).setDelay(0.3).setOnComplete(() => e.remove());
    }
  }
  function handPos(s, k) {
    const x = laneX(s.lane), hp = s.hp || { y: PY1 }, dir = s.rot > 90 ? -1 : 1;
    return { x: x + (k === 'L' ? -26 : 26) * SC * dir, y: hp.y - 120 * SC * dir };
  }

  // ---------------------------------------------------------------- level start / race start
  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level;
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    const tries0 = 3 + (lives.free === 0 ? EXTRA_TRIES : 0);
    G = { L, R: raceFor(L), tries: run ? run.tries : tries0, maxTries: run ? run.maxTries : tries0, bestPlace: run ? run.bestPlace : 9, left: false };
    G.S = STROKES[G.R.stroke];
    const sc = summit.go('game'); G.scene = sc;
    saveRun(); refreshVars();
    summit.portal.levelStart(L); summit.portal.gameplayStart();
    drawTries(false);
    const seen = D.seenStroke || (D.seenStroke = {});
    if (!seen[G.R.stroke]) { seen[G.R.stroke] = true; D.seenGuide = true; Save.write(); newRace(); openHowTo(G.R.stroke, () => { if (G) G.hold = false; }); G.hold = true; }
    else newRace();
  }
  function saveRun() { if (!G || G.done) return; D.run = { level: G.L, tries: G.tries, maxTries: G.maxTries, bestPlace: G.bestPlace }; Save.write(); }
  function newRace() {
    const sc = G.scene, R = G.R, S = G.S;
    const layer = sc.find('swim'); layer.innerHTML = '';
    G.fxLayer = summit.el('div', 'sd-layer', layer);
    const lanes = [2, 1, 3, 0, 4].slice(0, R.opp + 1);
    const names = NAMES.slice().sort(() => Math.random() - 0.5);
    G.sw = lanes.map((lane, i) => {
      const s = makeSwimmer(layer, i, lane, { face: R.stroke === 'back', tag: i === 0 ? 'YOU' : names[i], me: i === 0, cap: i === 0 ? (D.cap || 'gold') : null });
      s.me = i === 0; s.name = i === 0 ? 'YOU' : names[i];
      s.state = 'block'; s.finish = null; s.hp = { y: PY1 + 40, up: true };
      if (!s.me) {
        s.vb = S.vmax * R.pace * (0.92 + Math.random() * 0.12);
        s.react = 0.18 + Math.random() * 0.3; s.Tai = S.T * (1.02 + Math.random() * 0.12); s.next = 0; s.seed = Math.random() * 9; s.fade = Math.random() < 0.5 ? 0.05 + Math.random() * 0.05 : 0;
        s.idx = 0;
      }
      return s;
    });
    G.me = G.sw[0];
    // swimmers drawn on top of the fx layer so splashes sit under arms? (fx on top looks better)
    layer.appendChild(G.fxLayer);
    Object.assign(G, { phase: 'marks', t: 0, raceT: 0, goAt: null, horn: 1.3 + 0.9 + Math.random() * 1.2, falseStart: false, stamina: 1, idx: 0, last: null, pending: null,
      strokes: 0, perfect: 0, streak: 0, rt: null, dove: false, done: false, busy: false, tiredShown: false, hold: G.hold || false, finishT: null });
    bindInput(); setPads(); drawStamina(); buildTracker(); buildPoolFx(layer);
    summit.set({ race: `${R.dist}M ${S.name}`, time: '0.00', place: '—', speed: '0.0 M/S', tip: DESKTOP ? `KEYS ← →  OR  LEFT / RIGHT MOUSE BUTTONS  ·  TOP ${R.need} GO THROUGH` : `${R.dist}M ${S.name}  ·  FINISH TOP ${R.need} TO GO THROUGH` });
    dim(true);
    callout('TAKE YOUR MARKS', '#ffffff', 1.2);
    Audio.play('beep', { vol: 0.5 });
    const c = sc.find('caustics');
    c.style.backgroundImage = `url("${summit.asset('assets/art/caustics.png')}")`;
    G.lastWall = performance.now();
  }
  // ---------------------------------------------------------------- broadcast touches
  // race tracker (top bar): every swimmer as a cap-coloured dot along the race distance
  const CAPCOL = ['#ffd23a', '#ff4a5a', '#2a7ae8', '#3ad07a', '#ff8a2a'];
  const CAP_COL = { gold: '#ffd23a', flame: '#e8281e', stars: '#1a3a8a', naija: '#0a8a3a', zebra: '#f4f4f4', rainbow: '#ff9a2a', chrome: '#b8c4d0' };
  function buildTracker() {
    const h = G.scene.find('tracker'); if (!h) return; h.innerHTML = '';
    summit.el('div', 'sd-trk-line', h);
    for (let i = 1; i < G.R.dist / 25; i++) { const t = summit.el('div', 'sd-trk-turn', h); t.style.left = (i * 25 / G.R.dist) * 100 + '%'; }
    summit.el('div', 'sd-trk-flag', h);
    G.dots = G.sw.map(s => { const d = summit.el('div', 'sd-trk-dot' + (s.me ? ' sd-trk-me' : ''), h); d.style.background = s.me ? (CAP_COL[D.cap] || CAPCOL[0]) : CAPCOL[s.look]; return d; });
  }
  function drawTracker() {
    if (!G.dots) return;
    G.sw.forEach((s, i) => { const k = s.state === 'block' || s.state === 'air' ? 0 : Math.min(1, s.d / G.R.dist); G.dots[i].style.left = `calc(${(k * 100).toFixed(2)}% - 14px)`; });
  }
  // pool: a target line at the bonus pace (like the record line on TV), sparkles on the water, the start dimmer
  function buildPoolFx(layer) {
    G.tline = summit.el('div', 'sd-tline', layer);
    summit.el('div', 'sd-tline-tag', G.tline, `TARGET ${G.R.target.toFixed(1)}s`);
    const c = G.scene.find('caustics');
    c.querySelectorAll('.sd-glint').forEach(e => e.remove());
    for (let i = 0; i < 18; i++) {
      const g = summit.img('assets/art/glint.png', 'sd-glint', c), s = 18 + Math.random() * 26;
      Object.assign(g.style, { left: Math.random() * 980 + 'px', top: Math.random() * 970 + 'px', width: s + 'px', height: s + 'px', animationDelay: (-Math.random() * 3).toFixed(2) + 's', animationDuration: (2 + Math.random() * 2).toFixed(2) + 's' });
    }
    G.marks = [];
  }
  function drawTargetLine() {
    const l = G.tline; if (!l) return;
    if (G.phase !== 'race' && G.phase !== 'go') { l.style.opacity = 0; return; }
    const d = Math.min(G.R.dist, 4 + Math.max(0, G.raceT - 0.4) * (G.R.dist - 4) / (G.R.target - 0.4));
    const hp = headPos(d, G.R.dist);
    l.style.opacity = d >= G.R.dist ? 0 : 1;
    l.style.transform = `translateY(${hp.y - 6}px)`;
  }
  function dim(on) {
    let d = G.scene.find('swim').querySelector('.sd-dim');
    if (on && !d) d = summit.el('div', 'sd-dim', G.scene.find('swim'));
    if (!on && d) { d.classList.add('sd-dimOut'); setTimeout(() => d.remove(), 400); const f = summit.el('div', 'sd-flash', G.scene.find('swim')); setTimeout(() => f.remove(), 500); }
  }
  // the place number lights up at the wall when a swimmer touches
  function wallMark(s, place) {
    const end = headPos(G.R.dist, G.R.dist), up = end.up;
    const e = summit.el('div', 'sd-wallmark' + (s.me ? ' sd-wallme' : ''), G.fxLayer, String(place));
    Object.assign(e.style, { left: laneX(s.lane) - 40 + 'px', top: (up ? PY0 - 92 : PY1 + 8) + 'px' });
    LT.set(e, { scale: 0 }); LT.scale(e, 1, 0.4).setEaseOutBack();
  }
  function callout(text, color = '#ffffff', hold = 0.9) {
    const c = G.scene.find('callout'); if (!c) return;
    LT.cancel(c); c.textContent = text; c.style.color = color;
    LT.set(c, { scale: 0.4, alpha: 1 }); LT.scale(c, 1, 0.35).setEaseOutBack(); if (hold) LT.alpha(c, 0, 0.3).setDelay(hold);
  }
  function popText(text, color, x, y) {
    const e = summit.el('div', 'sd-pop', G.scene.find('swim'), text); e.style.color = color;
    Object.assign(e.style, { left: x - 200 + 'px', top: y + 'px' });
    LT.set(e, { scale: 0.5 }); LT.scale(e, 1, 0.25).setEaseOutBack(); LT.moveY(e, -60, 0.7); LT.alpha(e, 0, 0.3).setDelay(0.45).setOnComplete(() => e.remove());
  }

  // ---------------------------------------------------------------- pads
  function setPads() {
    const sc = G.scene;
    const fly = G.S.seq[0] === 'B';
    sc.find('padLText').textContent = fly ? 'BOTH' : 'LEFT'; sc.find('padRText').textContent = fly ? 'BOTH' : 'RIGHT';
    for (const k of ['L', 'R']) {
      const pad = sc.find('pad' + k);
      const ringHost = sc.find('ring' + k); ringHost.innerHTML = '';
      summit.el('div', 'sd-target', ringHost); pad._ring = summit.el('div', 'sd-ring', ringHost);
      const ar = sc.find('arrow' + k); if (ar) ar.style.transform = fly ? (k === 'L' ? 'scaleX(-1)' : 'scaleX(-1)') : '';
    }
    // the beat bar: the marker runs from your last stroke; tap when it is in the green PERFECT zone
    const b = sc.find('beat'); b.innerHTML = '';
    G.beat = { track: summit.el('div', 'sd-beat', b) };
    G.beat.zone = summit.el('div', 'sd-beat-zone', G.beat.track, 'PERFECT');
    G.beat.marker = summit.el('div', 'sd-beat-marker', G.beat.track);
    G.beat.label = summit.el('div', 'sd-beat-label', G.beat.track, 'WAIT FOR THE HORN');
  }
  const BEAT_MAX = 1.6;                 // the bar shows 0 .. 1.6 beats; the zone is 0.85 .. 1.15
  function drawBeat() {
    const B = G.beat; if (!B) return;
    const sw = G.me.state === 'swim', fly = G.S.seq[0] === 'B';
    let k = 0, label;
    if (G.phase === 'marks' || G.phase === 'set') label = G.falseStart ? 'FALSE START: WAIT…' : 'WAIT FOR THE HORN…';
    else if (G.me.state === 'block') { label = 'TAP A PAD TO DIVE!'; k = 1; }
    else if (!sw) label = G.phase === 'done' ? 'FINISHED!' : 'DIVING…';
    else if (G.last == null) { label = fly ? 'TAP BOTH PADS' : 'START: TAP LEFT OR RIGHT'; k = 1; }
    else { const e = expected(); label = 'NEXT: ' + (e === 'B' ? 'BOTH' : e === 'L' ? '◀ LEFT' : 'RIGHT ▶'); k = Math.min(BEAT_MAX, (G.t - G.last) / G.S.T); }
    B.marker.style.left = `calc(${(k / BEAT_MAX * 100).toFixed(2)}% - 9px)`;
    B.marker.style.opacity = sw || G.phase === 'go' ? 1 : 0.25;
    const inZone = k >= 0.85 && k <= 1.15 && (sw || G.phase === 'go');
    B.track.classList.toggle('sd-beat-now', inZone);
    if (B.label.textContent !== label) B.label.textContent = label;
  }
  // input: listened for on the whole window (capture), so taps and clicks reach the game in any browser, editor
  // or portal frame. Touch or click a pad; on PC also the arrow keys (or A / D) and the left / right mouse buttons.
  // Butterfly: both pads, both arrows or both mouse buttons together; Space or Up also does both (and dives).
  const DESKTOP = typeof matchMedia === 'function' && matchMedia('(pointer: fine)').matches;
  let inputBound = false;
  function bindInput() {
    if (inputBound) return; inputBound = true;
    const playing = () => G && !G.left && G.sw && G.scene === summit.screen('game') && !summit.popups.some(p => !p.closed);
    const padAt = (x, y) => {
      for (const k of ['L', 'R']) { const e = G.scene.find('pad' + k); if (!e) continue; const r = e.getBoundingClientRect(); if (x >= r.left && x <= r.right && y >= r.top && y <= r.bottom) return k; }
      return null;
    };
    const both = () => { tap('L'); tap('R'); };
    window.addEventListener('pointerdown', ev => {
      if (!playing()) return;
      if (ev.target && ev.target.closest && ev.target.closest('[data-id="hud"], [data-id="row2"]')) return;   // settings button etc.
      const k = padAt(ev.clientX, ev.clientY);
      if (k) { ev.preventDefault(); return tap(k); }
      if (ev.pointerType === 'mouse') { if (ev.button === 0) { ev.preventDefault(); tap('L'); } else if (ev.button === 2) { ev.preventDefault(); tap('R'); } }
    }, true);
    window.addEventListener('contextmenu', ev => { if (playing()) ev.preventDefault(); }, true);
    window.addEventListener('keydown', ev => {
      if (!playing() || ev.repeat) return;
      const k = { ArrowLeft: 'L', KeyA: 'L', ArrowRight: 'R', KeyD: 'R' }[ev.code];
      if (k) { ev.preventDefault(); tap(k); }
      else if (ev.code === 'Space' || ev.code === 'ArrowUp' || ev.code === 'KeyW') { ev.preventDefault(); if (G.S.seq[0] === 'B' || G.me.state === 'block') both(); }
    }, true);
  }
  function flashPad(k, good) {
    const p = G.scene.find('pad' + k); p.classList.remove('sd-hit', 'sd-bad'); void p.offsetWidth; p.classList.add(good ? 'sd-hit' : 'sd-bad');
  }
  function expected() { const q = G.S.seq; return q[G.idx % q.length]; }
  function drawRings() {
    const sc = G.scene, swimming = G.me.state === 'swim', fly = G.S.seq[0] === 'B';
    const exp = swimming ? expected() : null;
    const k = G.last == null ? 1 : (G.t - G.last) / G.S.T;
    for (const side of ['L', 'R']) {
      const pad = sc.find('pad' + side), ring = pad._ring;
      const on = G.phase === 'go' || (swimming && (fly || exp === side || G.last == null));
      pad.classList.toggle('sd-next', !!on);
      if (!swimming) { ring.style.opacity = G.phase === 'go' ? 0.9 : 0; ring.style.transform = 'scale(1)'; continue; }
      const kk = G.last == null ? 1 : k;
      const sc2 = kk < 1 ? 1 + (1 - kk) * 1.3 : 1;
      ring.style.transform = `scale(${sc2})`;
      ring.style.opacity = on ? (kk < 1 ? 0.35 + kk * 0.65 : Math.max(0, 1 - (kk - 1) * 2.5) * 0.9 + 0.1) : 0;
      ring.classList.toggle('sd-ringNow', on && Math.abs(kk - 1) < 0.15);
    }
  }
  function drawStamina() {
    const f = G.scene.find('staminaFill'); if (!f) return;
    const s = G.stamina;
    f.style.setProperty('--w', (s * 100).toFixed(1) + '%');
    f.dataset.low = s < 0.25 ? '2' : s < 0.5 ? '1' : '0';
  }

  // ---------------------------------------------------------------- taps
  function now() { return G.t + Math.min(0.05, (performance.now() - G.lastWall) / 1000); }
  function tap(k) {
    if (!G || G.done || G.hold || summit.popups.some(p => !p.closed)) return;
    const me = G.me, t = now();
    if (G.phase === 'marks' || G.phase === 'set') {
      if (!G.falseStart) { G.falseStart = true; callout('FALSE START!', '#ff8a7a', 0.9); Audio.play('tired', { vol: 0.6 }); FX.shake(G.scene.find('pad' + k), 10, 0.3); }
      return;
    }
    if (me.state === 'block') { if (G.phase === 'go') dive(me, t - G.goAt, true); return; }
    if (me.state !== 'swim') return;
    const fly = G.S.seq[0] === 'B';
    if (fly) {
      if (G.pending && G.pending.k !== k && t - G.pending.t < 0.16) { const p = G.pending; G.pending = null; stroke('B', p.t); flashPad('L', true); flashPad('R', true); }
      else if (G.pending && G.pending.k === k) { wrong(k, 'BOTH HANDS!'); G.pending = { k, t }; }
      else G.pending = { k, t };
      return;
    }
    if (G.last == null) G.idx = G.S.seq.indexOf(k);   // the first stroke may start on either arm
    if (expected() !== k) { wrong(k, G.R.stroke === 'back' ? 'TWO TAPS EACH!' : 'WRONG ARM!'); return; }
    flashPad(k, true);
    stroke(k, t);
  }
  function wrong(k, msg) {
    flashPad(k, false);
    G.stamina = Math.max(0, G.stamina - 0.06); G.me.v *= 0.88; G.streak = 0;
    popText(msg, '#ff8a7a', k === 'L' ? 320 : 760, 1170);
    Audio.play('tired', { vol: 0.35, rate: 1.3 });
    drawStamina();
  }
  function stroke(k, t) {
    const S = G.S, me = G.me;
    const dt = G.last == null ? S.T : t - G.last;
    const r = dt / S.T;
    let q = 1, label = null, color = "#ffffff", cost = 0.022 * S.T / 0.4;
    if (r < 0.6) { q = 0.35; cost += 0.12; label = 'TOO FAST!'; color = '#ff8a7a'; G.streak = 0; }
    else if (r < 0.85) { q = 1; cost += (0.9 - r) * 0.3; label = r < 0.75 ? 'FAST' : null; color = '#ffd23a'; G.streak = 0; }
    else if (r <= 1.15) { q = 1; cost += Math.max(0, 0.9 - r) * 0.3; G.perfect++; G.streak++; label = 'PERFECT'; color = '#7af0ff'; }
    else if (r < 1.8) { q = 0.85; label = r > 1.35 ? 'SLOW' : 'GOOD'; color = '#ffffff'; G.streak = 0; }
    else { q = 0.8; G.streak = 0; }
    if (G.last == null) label = null;
    const eff = G.stamina >= 0.5 ? 1 : 0.35 + 1.3 * G.stamina;
    // one stroke's push: with a perfect beat the average speed is vmax (speed decays by drag K between strokes)
    const A = S.vmax * K * S.T, peak = A / (1 - Math.exp(-K * S.T));
    me.v = Math.min(peak * 1.2, me.v + A * q * eff);
    G.stamina = Math.max(0, G.stamina - cost);
    G.last = t; G.idx++; G.strokes++;
    { const h = headPos(me.d, G.R.dist), dir = h.up ? 1 : -1; splashAt(G.fxLayer, laneX(me.lane) + (k === 'L' ? -40 : k === 'R' ? 40 : 0), h.y - 60 * dir, label === 'PERFECT' ? 90 : 60, 0.35); }
    if (G.coach) G.coach.good += q >= 0.85 ? 1 : 0;
    // arms
    if (k === 'B') { startArm(me, 'L', S.T * 0.95); startArm(me, 'R', S.T * 0.95); }
    else if (G.R.stroke === 'back') { if ((G.idx - 1) % 2 === 0) startArm(me, k, S.T * 3.6); }
    else startArm(me, k, S.T * 1.9);
    Audio.play(label === 'PERFECT' ? 'perfect' : 'stroke', { vol: label === 'PERFECT' ? 0.25 : 0.3, rate: 0.9 + Math.random() * 0.2 });
    if (label) popText(G.streak >= 4 && label === 'PERFECT' ? `PERFECT x${G.streak}` : label, color, k === 'R' ? 760 : k === 'L' ? 320 : 540, 1170);
    if (G.stamina < 0.2 && !G.tiredShown) { G.tiredShown = true; callout('TIRED! SLOW DOWN', '#ff8a7a', 1); Audio.play('tired', { vol: 0.6 }); }
    if (G.stamina > 0.45) G.tiredShown = false;
    drawStamina();
  }
  function dive(s, rt, isMe) {
    s.state = 'air'; s.airT = 0;
    let entry = 1.6;
    if (isMe) {
      G.rt = rt;
      if (G.falseStart) { entry = 1.6; callout('', '#fff', 0); }
      else if (rt < 0.3) { entry = 2.6; G.perfectDive = true; popText('PERFECT DIVE!', '#7af0ff', 540, 1150); Audio.play('wow', { vol: 0.5 }); }
      else if (rt < 0.6) { entry = 2.2; popText('GOOD START', '#ffffff', 540, 1150); }
      else entry = 1.8;
    } else entry = 2.1 + Math.random() * 0.3;
    s.entryV = entry;
    Audio.play('dive', { vol: isMe ? 0.7 : 0.25, rate: 0.9 + Math.random() * 0.2 });
  }

  // ---------------------------------------------------------------- the loop
  function frame() {
    requestAnimationFrame(frame);
    const wall = performance.now();
    if (menuSw.length && summit.screen('menu')) menuTick(wall);
    if (!G || G.left || !G.sw || G.scene !== summit.screen('game')) return;
    let dt = Math.min(0.05, (wall - G.lastWall) / 1000); G.lastWall = wall;
    const paused = G.hold || summit.popups.some(p => !p.closed && p.name !== 'results');
    if (paused && G.phase !== 'done') dt = 0;
    G.t += dt;
    const R = G.R, S = G.S;
    const cx = G.scene.find('caustics'); if (cx) cx.style.backgroundPosition = `${(G.t * 14) % 512}px ${(G.t * 9) % 512}px, ${(-G.t * 10) % 512}px ${(G.t * 6) % 512}px`;
    // start sequence
    if (G.phase === 'marks' && G.t > 1.3) G.phase = 'set';
    if (G.phase === 'set' && G.t > G.horn) { G.phase = 'go'; G.goAt = G.t; dim(false); callout('GO!', '#ffd23a', 0.6); Audio.play('go', { vol: 0.8 }); Audio.play('beep', { vol: 0.6, rate: 1.5 }); }
    if (G.phase === 'go' || G.phase === 'race' || G.phase === 'done') {
      if (G.phase !== 'done') G.raceT = G.t - G.goAt;
      if (G.me.state === 'block' && (G.raceT > 1.5 || (G.falseStart && G.raceT > 0.8))) dive(G.me, G.raceT, true);
      if (G.me.state !== 'block' && G.phase === 'go') G.phase = 'race';
    }
    if (G.phase !== 'done' && G.phase !== 'marks' && G.phase !== 'set') { const tl = G.scene.find('timeLabel'); if (tl) tl.textContent = Math.max(0, G.raceT).toFixed(2); }
    // butterfly: a lone hand breaks the stroke
    if (G.pending && G.t - G.pending.t > 0.16) { const k = G.pending.k; G.pending = null; wrong(k, 'BOTH HANDS!'); }
    // stamina comes back slowly
    if (dt && G.me.state === 'swim') { G.stamina = Math.min(1, G.stamina + 0.06 * dt); if ((G.t * 10 | 0) % 2 === 0) drawStamina(); }
    for (const s of G.sw) updateSwimmer(s, dt);
    drawRings(); drawBeat(); drawTracker(); drawTargetLine(); wakes(dt); coachTick();
    if (G.me.state === 'swim' && (G.t * 5 | 0) !== G.lastSpeed) { G.lastSpeed = G.t * 5 | 0; summit.set({ speed: G.me.v.toFixed(1) + ' M/S', time: Math.max(0, G.raceT).toFixed(2) }); }
    // places
    if ((G.t * 5 | 0) !== G.lastPlace && G.phase === 'race') { G.lastPlace = G.t * 5 | 0; summit.set({ place: ORD(placeOf(G.me)) }); }
  }
  requestAnimationFrame(frame);
  function placeOf(s) {
    return 1 + G.sw.filter(o => o !== s && ((o.finish != null && (s.finish == null || o.finish < s.finish)) || (o.finish == null && s.finish == null && o.d > s.d))).length;
  }
  function updateSwimmer(s, dt) {
    const R = G.R, S = G.S, x = laneX(s.lane);
    if (s.state === 'block') {
      if (!s.me && G.phase !== 'marks' && G.phase !== 'set' && G.raceT >= s.react) dive(s, s.react, false);
      s.hp = { y: PY1 + 40, up: true }; s.scale = SC * 0.9;
      drawSwimmer(s, x, s.hp.y, 'block', dt); return;
    }
    if (s.state === 'air') {
      s.airT += dt; const k = Math.min(1, s.airT / 0.5);
      const y = PY1 + 40 + (PY1 - 12 - 4 * MH - (PY1 + 40)) * (1 - Math.pow(1 - k, 2));
      s.scale = SC * (0.9 + Math.sin(Math.PI * k) * 0.3); s.hp = { y, up: true };
      drawSwimmer(s, x, y, 'air', dt);
      if (k >= 1) {
        s.state = 'swim'; s.d = 4; s.v = s.entryV; s.scale = SC; s.glide = 0.6;
        splashAt(G.fxLayer, x, y + 40, 150, 0.6); drops(G.fxLayer, x, y + 40, 10, 110);
      }
      return;
    }
    if (s.state === 'swim' || s.state === 'done') {
      s.v *= Math.exp(-K * dt * (s.state === 'done' ? 3 : 1));
      if (!s.me && s.state === 'swim') {      // computer swimmer: strokes on its own beat towards its speed
        s.next -= dt;
        if (s.next <= 0 && s.glide <= 0.2) {
          const late = s.d / R.dist > 0.75 ? 1 - s.fade : 1;
          const vb = s.vb * (1 + 0.05 * Math.sin(G.t * 1.3 + s.seed)) * late;
          s.v += vb * K * s.Tai;
          s.next += s.Tai;
          const k = S.seq[s.idx % S.seq.length]; s.idx++;
          if (k === 'B') { startArm(s, 'L', s.Tai * 0.95); startArm(s, 'R', s.Tai * 0.95); }
          else if (G.R.stroke === 'back') { if ((s.idx - 1) % 2 === 0) startArm(s, k, s.Tai * 3.6); }
          else startArm(s, k, s.Tai * 1.9);
        }
      }
      if (s.glide > 0) s.glide -= dt;
      const prevLeg = Math.floor(s.d / 25);
      if (s.state === 'swim') s.d = Math.min(R.dist, s.d + s.v * dt);
      // flip turn at the far wall
      if (Math.floor(s.d / 25) > prevLeg && s.d < R.dist) { s.turnT = 0; s.v = Math.max(s.v * 0.9, 1.4) + 0.3; splashAt(G.fxLayer, x, PY0 + 30, 130, 0.5); if (s.me) Audio.play('turn', { vol: 0.5 }); }
      const hp = headPos(s.d, R.dist); s.hp = hp;
      const want = hp.up ? 0 : 180;
      if (s.turnT != null) { s.turnT += dt; const k = Math.min(1, s.turnT / 0.35); s.rot = want === 180 ? 180 * k : 180 * (1 - k); if (k >= 1) s.turnT = null; }
      else s.rot = want;
      const entry = stepArms(s, dt);
      if (entry && s.state === 'swim') { const h = handPos(s, entry); splashAt(G.fxLayer, h.x, h.y, s.me ? 64 : 48, 0.4); }
      drawSwimmer(s, x, hp.y, s.glide > 0 ? 'glide' : 'swim', dt);
      if (s.state === 'swim' && s.d >= R.dist) finishSwimmer(s);
    }
  }
  // first race: a hand shows which pad to tap until the player has made 8 good strokes
  function coachTick() {
    const host = G.scene.find('coach'); if (!host) return;
    const want = !D.coached && !G.hold && (G.phase === 'go' || (G.phase === 'race' && G.me.state === 'swim'));
    if (!want) { if (G.coachEl) G.coachEl.style.opacity = 0; return; }
    if (!G.coach) G.coach = { good: 0 };
    if (!G.coachEl || !G.coachEl.isConnected) {
      G.coachEl = summit.el('div', 'sd-coach', host);
      G.coachText = summit.el('div', 'sd-coach-text', G.coachEl);
      G.coachHand = summit.img('assets/icons/ic_hand.png', 'sd-coach-hand', G.coachEl);
    }
    const fly = G.S.seq[0] === 'B', exp = G.last == null ? null : expected();
    let x = 285, text;
    if (G.phase === 'go' || G.me.state !== 'swim') text = 'TAP A PAD TO DIVE!';
    else if (fly) { x = 540; text = 'TAP BOTH PADS TOGETHER'; }
    else if (exp == null) text = 'TAP LEFT, THEN RIGHT…';
    else { x = exp === 'L' ? 285 : 795; text = `NOW ${exp === 'L' ? 'LEFT' : 'RIGHT'} · WHEN THE MARKER IS GREEN`; }
    G.coachEl.style.opacity = 1;
    if (G.coachText.textContent !== text) G.coachText.textContent = text;
    G.coachHand.style.transform = `translate(${x - 60}px, ${1700 - Math.abs(Math.sin(G.t * 7)) * 34}px)`;
    if (G.coach.good >= 8) { D.coached = true; Save.write(); popText('GREAT! KEEP THAT BEAT', '#7af0ff', 540, 1120); }
  }
  // ripples spreading behind each swimmer
  function wakes(dt) {
    if (!dt) return;
    for (const s of G.sw) {
      if (s.state !== 'swim' || s.v < 0.5) continue;
      s.wake = (s.wake || 0) - dt; if (s.wake > 0) continue;
      s.wake = 0.32 - Math.min(0.15, s.v * 0.05);
      const dir = s.rot > 90 ? -1 : 1, x = laneX(s.lane), y = s.hp.y + 250 * SC * dir;
      const e = summit.img('assets/art/ripple.png', 'sd-fx sd-ripple', G.fxLayer);
      Object.assign(e.style, { left: x - 70 + 'px', top: y - 42 + 'px', width: '140px', height: '84px' });
      LT.set(e, { scale: 0.4, alpha: 0.55 }); LT.scale(e, 1.5, 1.1).setEaseOutQuad(); LT.alpha(e, 0, 1.1).setOnComplete(() => e.remove());
    }
  }
  function finishSwimmer(s) {
    s.state = 'done'; if (s.finish == null) s.finish = G.raceT;   // keep a time already worked out when you touched first
    if (G.phase !== 'done' || s.me) wallMark(s, 1 + G.sw.filter(o => o !== s && o.state === 'done' && o.finish < s.finish).length);
    const x = laneX(s.lane); splashAt(G.fxLayer, x, s.hp.y - 20, 120, 0.5); drops(G.fxLayer, x, s.hp.y - 20, 8, 80);
    if (s.me) meFinished();
  }
  function meFinished() {
    G.phase = 'done'; G.finishT = G.me.finish;
    summit.set({ time: G.finishT.toFixed(2) });
    // the rest touch in on their current pace
    for (const s of G.sw) if (s.finish == null) {
      const v = Math.max(0.6, s.state === 'swim' ? Math.max(s.v, s.vb * 0.9) : s.vb || 1);
      const left = s.state === 'swim' ? G.R.dist - s.d : G.R.dist;
      s.finish = G.raceT + left / v; s.ghost = true;
    }
    const place = placeOf(G.me);
    summit.set({ place: ORD(place) });
    Audio.play('finish', { vol: 0.7 });
    callout(place === 1 ? '1ST PLACE!' : ORD(place), place === 1 ? '#ffd23a' : '#ffffff', 1.4);
    if (place === 1) { const x = laneX(G.me.lane); sparkBurst(G.fxLayer, x, G.me.hp.y, 14, 220, 80); Audio.play('victory', { vol: 0.7 }); }
    setTimeout(() => G && !G.left && G.phase === 'done' && openResults(place), 1700);
  }

  // ---------------------------------------------------------------- results
  function openResults(place) {
    const R = G.R, S = G.S;
    const qualified = place <= R.need;
    const rhythm = G.strokes >= 5 ? Math.round(100 * G.perfect / G.strokes) : 0;
    const dive = G.perfectDive && !G.falseStart ? 50 : 0;
    const beat = G.finishT <= R.target ? 80 : 0;
    G.result = { place, qualified, rhythm, dive, beat, time: G.finishT };
    const bon = [`Place +${PLACE_PTS[place - 1]}`, `Dive +${dive}`, `Rhythm +${rhythm}`, `Under ${R.target.toFixed(1)}s +${beat}`];
    const p = summit.popup('results', { raceName: `${R.dist}M ${S.name}  ·  LEVEL ${G.L}`, qualify: qualified ? 'THROUGH TO THE NEXT LEVEL!' : `TOP ${R.need} NEEDED`, bonusText: qualified ? bon.join('  ·  ') : `You came ${ORD(place)}. Finish in the top ${R.need} to go through.` }, {
      calls: {
        resultsNext: pp => { pp.close(); win(); },
        resultsRetry: pp => { pp.close(); retryRace(); },
      },
    });
    p.find('rsNext').classList.toggle('s-hidden', !qualified);
    p.find('rsRetry').classList.toggle('s-hidden', qualified);
    p.find('rsQualify').style.color = qualified ? '#1a9a4a' : '#d8382a';
    const rows = p.find('rows'); rows.innerHTML = '';
    const order = G.sw.slice().sort((a, b) => a.finish - b.finish);
    order.forEach((s, i) => {
      const row = summit.el('div', 'sd-row' + (s.me ? ' sd-rowMe' : ''), rows);
      row.style.top = i * 108 + 'px';
      if (i < 3) summit.img(`assets/art/medal_${i + 1}.png`, 'sd-medal', row); else summit.el('div', 'sd-rank', row, String(i + 1));
      const cap = summit.el('div', 'sd-cap', row); cap.style.background = ['#ffd23a', '#ff4a5a', '#2a7ae8', '#3ad07a', '#ff8a2a'][s.look];
      summit.el('div', 'sd-name', row, s.name);
      summit.el('div', 'sd-time', row, s.finish.toFixed(2) + 's');
      LT.set(row, { alpha: 0, x: 80 }); LT.alpha(row, 1, 0.25).setDelay(0.15 + i * 0.12); LT.moveX(row, 0, 0.35).setEaseOutBack().setDelay(0.15 + i * 0.12);
    });
    if (!qualified) Audio.play('lose', { vol: 0.5 });
  }
  function retryRace() {
    G.bestPlace = Math.min(G.bestPlace, G.result.place);
    G.tries--; drawTries(true); saveRun();
    if (G.tries <= 0) return outOfTries();
    toast(`${G.tries} race${G.tries === 1 ? '' : 's'} left`);
    newRace();
  }
  function drawTries(lost) {
    const host = G.scene.find('tries'); if (!host) return; host.innerHTML = '';
    const n = G.maxTries, size = n > 5 ? 44 : 54, gap = 12, x0 = (300 - (n * size + (n - 1) * gap)) / 2;
    for (let i = 0; i < n; i++) {
      const h = summit.img(i < G.tries ? 'assets/icons/ic_heart.png' : 'assets/icons/ic_heart_empty.png', 'stc-heart', host);
      Object.assign(h.style, { position: 'absolute', left: x0 + i * (size + gap) + 'px', top: (72 - size) / 2 + 'px', width: size + 'px', height: size + 'px' });
      if (lost && i === G.tries) { LT.set(h, { scale: 1.6 }); LT.scale(h, 1, 0.4).setEaseOutBack(); FX.shake(G.scene.find('triesPill'), 8, 0.3); }
    }
  }

  // ---------------------------------------------------------------- win
  function win() {
    G.done = true;
    const L = G.L, r = G.result;
    const stars = r.place === 1 && r.beat ? 3 : r.place === 1 || r.beat ? 2 : 1;
    const points = PLACE_PTS[r.place - 1] + r.dive + r.rhythm + r.beat;
    const earned = 5 + stars * 5 + (r.place === 1 ? 5 : 0) + (L % 10 === 0 ? 20 : 0);
    const best = Math.max(D.bestPts[L] || 0, points);
    const bestTime = Math.min(D.bestTime[L] || 999, r.time);
    D.total += points; D.coins += earned;
    D.best[L] = Math.max(D.best[L] || 0, stars); D.bestPts[L] = best; D.bestTime[L] = bestTime;
    D.level = L + 1; D.run = null;
    Save.write();
    if (vumaScore) vumaScore.levelComplete({ level: L, points, total: D.total });
    summit.portal.levelComplete(L, points);
    summit.portal.submitScore(D.total);
    summit.portal.gameplayStop();
    confettiRain(stars === 3 ? 60 : 40);
    openWin({ stars, points, earned, best, sub: r.place === 1 ? '1ST PLACE!' : `${ORD(r.place)} PLACE`, line: `TIME ${r.time.toFixed(2)}s  ·  BEST ${bestTime.toFixed(2)}s` });
  }
  function openWin({ stars, points, earned, best, sub, line }) {
    coinsShown = D.coins - earned; refreshVars();
    const p = summit.popup('win', { lvl: G.L, best, earned, winSub: sub, rightCount: line }, {
      calls: { next: pp => { pp.close(); startLevel(true); }, home: pp => { pp.close(); G.left = true; summit.go('menu'); } },
    });
    const rays = p.find('rays');
    if (rays) { LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 0.5, 0.5).setDelay(0.1); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.1); LT.rotateZ(rays, 360, 24).setRepeat(-1); }
    const s2 = p.find('subtitle'); if (s2) { LT.set(s2, { scale: 0.2 }); LT.scale(s2, 1, 0.6).setEaseOutElastic().setDelay(0.25); }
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

  // ---------------------------------------------------------------- out of races, lives
  function outOfTries() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    const useBought = lives.bought > 0;
    const failMsg = useBought ? `Use one of your bought lives for ${EXTRA_TRIES} more races, or start the level again.` : `Buy ${EXTRA_TRIES} more races, or start the level again.`;
    const p = summit.popup('fail', { failMsg, progress: G.bestPlace < 9 ? ORD(G.bestPlace) : '—' }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('share'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('levelup');
          G.tries += EXTRA_TRIES; G.maxTries = Math.max(G.maxTries, G.tries);
          drawTries(false); refreshVars(); saveRun(); pp.close(); newRace();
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
  // shop: extra lives (Vuma rule) and swim caps (only looks, they never change speed)
  let CAPS = null;
  function openShop() {
    const p = summit.popup('shop', {}, {
      calls: {
        buyLife: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins · win races to earn more`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('levelup'); refreshVars();
          const at = summit.stagePos(pp.find('icon')); sparkBurst(summit.fxTop, at.x, at.y, 10, 150, 70); FX.pop(pp.find('icon'), 0.3);
          toast('Life bought!');
        },
      },
    });
    const host = p.find('caps');
    const draw = () => {
      host.innerHTML = '';
      const owned = D.caps || (D.caps = ['gold']);
      CAPS.forEach((c, i) => {
        const t = summit.el('div', 'sd-captile' + (D.cap === c.id ? ' sd-capon' : ''), host);
        Object.assign(t.style, { left: (i % 4) * 212 + 'px', top: Math.floor(i / 4) * 280 + 'px' });
        summit.img(`assets/caps/cap_${c.id}.png`, 'sd-capimg', t);
        summit.el('div', 'sd-capname', t, c.name);
        const has = owned.includes(c.id);
        const tag = summit.el('div', 'sd-captag ' + (D.cap === c.id ? 'sd-tag-on' : has ? 'sd-tag-own' : D.coins >= c.price ? 'sd-tag-buy' : 'sd-tag-no'), t);
        if (D.cap === c.id) tag.textContent = 'WEARING';
        else if (has) tag.textContent = 'WEAR';
        else { summit.img('assets/icons/ic_coin.png', 'sd-tagcoin', tag); summit.el('span', '', tag, String(c.price)); }
        t.addEventListener('pointerdown', ev => {
          ev.stopPropagation();
          if (D.cap === c.id) return;
          if (!has) {
            if (D.coins < c.price) { toast(`You need ${c.price} coins`); FX.shake(t, 10); Audio.play('tired', { vol: 0.4 }); return; }
            D.coins -= c.price; owned.push(c.id); Audio.play('coin', { vol: 0.6 }); toast(`${c.name} cap bought!`);
          } else Audio.play('pop', { vol: 0.5 });
          D.cap = c.id; Save.write(); refreshVars();
          const at = summit.stagePos(t); sparkBurst(summit.fxTop, at.x, at.y, 8, 120, 60);
          draw();
        });
      });
    };
    if (CAPS) draw();
    else fetch(summit.asset('assets/caps/caps.json')).then(r => r.json()).then(c => { CAPS = c; if (!p.closed) draw(); });
  }
  // how to play: two little pads light up in the stroke's pattern
  function openHowTo(stroke, onClose) {
    const st = STROKES[stroke || (G && !G.left ? G.R.stroke : raceFor(D.level).stroke)];
    const p = summit.popup('howto', { howtoTitle: st.name, howto1: st.how1, howto2: st.how2 }, { onClose });
    const host = p.find('demo');
    const pads = ['L', 'R'].map((k, i) => {
      const d = summit.el('div', 'sd-demoPad', host); d.style.left = 40 + i * 390 + 'px';
      summit.img('assets/icons/ic_hand.png', 'sd-demoHand' + (k === 'R' ? ' sd-flip' : ''), d);
      summit.el('div', 'sd-demoLbl', d, k === 'L' ? 'LEFT' : 'RIGHT');
      return d;
    });
    let i = 0;
    const loop = () => {
      if (p.closed) return;
      const k = st.seq[i % st.seq.length]; i++;
      pads.forEach((d, j) => { const on = k === 'B' || (k === 'L' && j === 0) || (k === 'R' && j === 1); d.classList.remove('sd-hit'); if (on) { void d.offsetWidth; d.classList.add('sd-hit'); } });
      setTimeout(loop, st.T * 1000 * 1.6);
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

  // ---------------------------------------------------------------- menu: swimmers doing laps behind the logo
  let menuSw = [];
  function buildMenu(sc) {
    const host = sc.find('menuScene'); if (!host) return;
    host.innerHTML = '';
    host.style.backgroundImage = `url("${summit.asset('assets/art/caustics.png')}")`;
    menuSw = [[0, 1, 0], [4, 3, 9], [1, 2, 4]].map(([lane, look, d0]) => {
      const s = makeSwimmer(host, look, lane); s.d = d0; s.v = 1.5 + look * 0.1; s.T = 0.42 + look * 0.03; s.next = 0; s.idx = 0; return s;
    });
    menuSw.lastWall = performance.now();
  }
  function menuTick(wall) {
    const dt = Math.min(0.05, (wall - menuSw.lastWall) / 1000); menuSw.lastWall = wall;
    for (const s of menuSw) {
      s.next -= dt; if (s.next <= 0) { s.next += s.T; const k = s.idx++ % 2 ? 'R' : 'L'; startArm(s, k, s.T * 1.9); }
      s.d = (s.d + s.v * dt) % 50;
      const hp = headPos(s.d, 50); s.hp = hp; s.rot = hp.up ? 0 : 180; stepArms(s, dt);
      drawSwimmer(s, laneX(s.lane), hp.y, 'swim', dt);
    }
  }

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
    if (name === 'menu') { setIcons(); buildMenu(sc); }
    refreshVars();
  };
  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('state', () => G && G.sw && { level: G.L, race: G.R, phase: G.phase, t: G.t, raceT: G.raceT, stamina: G.stamina, me: { d: G.me.d, v: G.me.v, state: G.me.state }, idx: G.idx, last: G.last, T: G.S.T, seq: G.S.seq, place: placeOf(G.me), done: G.done, hold: G.hold }, 'race state (tests)');
  summit.command('warp', m => { if (G && G.me.state === 'swim') { G.me.d = Math.max(G.me.d, G.R.dist - (+m || 1)); G.me.v = Math.max(G.me.v, 1.5); } return G && G.me.d; }, 'warp <metres left> (tests)');
  summit.command('oppWarp', () => { if (G) G.sw.forEach(s => { if (!s.me && s.state === 'swim') s.d = Math.max(s.d, G.R.dist - 0.3); }); return 'ok'; }, 'opponents to the wall (tests)');
  summit.command('tap', k => { tap(k); return G && G.me.v; }, 'tap L|R');

  summit.go('menu');
  refreshVars();
  setIcons();
}
