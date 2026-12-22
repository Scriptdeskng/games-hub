// Organ Match: drag each organ or body part from the tray to where it belongs on the body.
// A wrong place costs a try; place them all to finish the level. Organ levels and body-part levels (every 4th) take
// turns; outlines on the body fade as levels go on, and names leave the tray in later levels.
// Scenes are made by tools/genscenes.py; menu, win, fail and settings use the asset kit's UI layout presets, baked into
// scenes/ so the game runs on any Summit. Art: art/*.py and art/*.svg (open the SVGs in Inkscape to adjust).
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Running out of tries and starting the level again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and gives 2 more tries.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
import PARTS from '../data/parts.json';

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
    game: 'organmatch', lifeCost: LIFE_COST, pointCost: POINT_COST,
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

  // ---------------------------------------------------------------- the parts
  const INFO = {
    brain: ['Brain', 'controls thinking, movement and the senses'], trachea: ['Trachea', 'the windpipe: carries air down to the lungs'],
    lungs: ['Lungs', 'take in oxygen every time you breathe'], heart: ['Heart', 'pumps blood around the whole body'],
    liver: ['Liver', 'cleans the blood and makes bile'], stomach: ['Stomach', 'breaks down the food you eat'],
    spleen: ['Spleen', 'filters the blood and helps fight infection'], pancreas: ['Pancreas', 'makes insulin and digestive juices'],
    kidneyR: ['Kidney', 'filters waste out of the blood'], kidneyL: ['Kidney', 'filters waste out of the blood'],
    smallint: ['Small intestine', 'takes the nutrients out of food'], largeint: ['Large intestine', 'takes back water and forms waste'],
    bladder: ['Bladder', 'stores urine until you go'],
    eyeR: ['Eye', 'lets you see'], eyeL: ['Eye', 'lets you see'], nose: ['Nose', 'smells, and warms the air you breathe'],
    mouth: ['Mouth', 'where digestion begins'], earR: ['Ear', 'hears sounds and helps you balance'], earL: ['Ear', 'hears sounds and helps you balance'],
    handR: ['Hand', 'grips, holds and feels'], handL: ['Hand', 'grips, holds and feels'],
  };
  const TWIN = { kidneyR: 'kidneyL', kidneyL: 'kidneyR', eyeR: 'eyeL', eyeL: 'eyeR', earR: 'earL', earL: 'earR', handR: 'handL', handL: 'handR' };
  // drawing order on the body: back to front
  const Z = ['largeint', 'smallint', 'kidneyR', 'kidneyL', 'bladder', 'pancreas', 'spleen', 'liver', 'stomach', 'lungs', 'trachea', 'heart', 'brain',
             'earR', 'earL', 'eyeR', 'eyeL', 'nose', 'mouth', 'handR', 'handL'];
  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

  // ---------------------------------------------------------------- levels
  const isBodyLevel = L => L % 4 === 0;
  const FIXED = {
    1: ['heart', 'lungs', 'brain', 'stomach'], 2: ['heart', 'lungs', 'brain', 'stomach', 'liver'], 3: ['brain', 'lungs', 'heart', 'liver', 'stomach', 'smallint'],
    5: ['brain', 'lungs', 'heart', 'liver', 'stomach', 'kidneyR', 'kidneyL', 'bladder'], 6: ['brain', 'trachea', 'lungs', 'heart', 'liver', 'stomach', 'smallint', 'largeint'],
    7: ['lungs', 'heart', 'liver', 'stomach', 'spleen', 'pancreas', 'kidneyR', 'kidneyL', 'bladder'],
    4: ['eyeR', 'eyeL', 'nose', 'mouth'], 8: ['eyeR', 'eyeL', 'nose', 'mouth', 'earR', 'earL'],
  };
  function partsFor(L) {
    if (FIXED[L]) return FIXED[L];
    if (isBodyLevel(L)) return ['eyeR', 'eyeL', 'nose', 'mouth', 'earR', 'earL', 'handR', 'handL'];
    // the guts and the kidneys/bladder overlap on the body, so a level has one group or the other
    const base = shuffle(['brain', 'trachea', 'lungs', 'heart', 'liver', 'stomach', 'spleen', 'pancreas']).slice(0, Math.min(8, 5 + Math.floor(L / 8)));
    return base.concat(Math.random() < 0.5 ? ['smallint', 'largeint'] : ['kidneyR', 'kidneyL', 'bladder']);
  }
  const outlineFor = L => (L <= 6 ? 1 : L <= 14 ? 0.45 : 0);         // how clearly the places show on the body
  const namesFor = L => L <= 10;                                      // names under the pieces in the tray
  const triesFor = L => (L <= 3 ? 4 : 3);

  // ---------------------------------------------------------------- playing
  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level;
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    const ids = run ? run.ids : partsFor(L);
    const tries0 = triesFor(L) + (lives.free === 0 ? EXTRA_TRIES : 0);
    G = { L, ids, placed: new Set(run ? run.placed : []), tries: run ? run.tries : tries0, maxTries: run ? run.maxTries : tries0, mistakes: run ? run.mistakes : 0,
          hints: run ? run.hints : 0, t0: performance.now(), done: false, busy: false, queue: [], cells: [] };
    const sc = summit.go('game'); G.scene = sc;
    const body = isBodyLevel(L);
    summit.set({ fact: body ? 'BODY PARTS: put each one in its place' : 'ORGANS: put each one in its place' });
    buildSlots();
    G.queue = shuffle(ids.filter(id => !G.placed.has(id)));
    buildTray();
    drawTries(false); updatePlaced();
    saveRun(); refreshVars();
    summit.portal.levelStart(L); summit.portal.gameplayStart();
    Audio.play('start', { vol: 0.5 });
    if (!D.seenGuide) { D.seenGuide = true; Save.write(); setTimeout(openHowTo, 500); }
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, ids: G.ids, placed: [...G.placed], tries: G.tries, maxTries: G.maxTries, mistakes: G.mistakes, hints: G.hints };
    Save.write();
  }
  // the places on the body: a glowing outline (fading with level) and, once placed, the part itself
  function buildSlots() {
    const fig = G.scene.find('figure');
    [...fig.querySelectorAll('.om-slot, .om-part')].forEach(e => e.remove());
    G.slots = {};
    const op = outlineFor(G.L);
    [...G.ids].sort((a, b) => Z.indexOf(a) - Z.indexOf(b)).forEach(id => {
      const [x, y, w, h] = PARTS[id];
      const s = summit.img(`assets/art/slot_${id}.png`, 'om-slot', fig);
      Object.assign(s.style, { left: x - w / 2 + 'px', top: y - h / 2 + 'px', width: w + 'px', height: h + 'px', opacity: op, zIndex: Z.indexOf(id) });
      if (op) s.classList.add('om-pulse');
      const p = summit.img(`assets/art/${id}.png`, 'om-part', fig);
      Object.assign(p.style, { left: x - w / 2 + 'px', top: y - h / 2 + 'px', width: w + 'px', height: h + 'px', zIndex: 30 + Z.indexOf(id), display: G.placed.has(id) ? '' : 'none' });
      if (G.placed.has(id)) s.style.display = 'none';
      G.slots[id] = { id, x, y, w, h, el: s, part: p };
    });
  }
  // the tray: up to six pieces; a placed one is replaced by the next
  function buildTray() {
    const host = G.scene.find('cells'); host.innerHTML = ''; G.cells = [];
    for (let i = 0; i < 6; i++) {
      const c = summit.el('div', 'om-cell', host);
      Object.assign(c.style, { left: (i % 3) * 330 + 'px', top: Math.floor(i / 3) * 170 + 'px', width: '310px', height: '156px' });
      G.cells.push({ el: c, id: null });
    }
    G.cells.forEach(fillCell);
  }
  function fillCell(cell, k) {
    cell.el.innerHTML = ''; cell.id = null;
    const id = G.queue.shift(); if (!id) return;
    cell.id = id;
    const [, , w, h] = PARTS[id];
    const s = Math.min(1, 200 / w, 112 / h) * (w < 90 && h < 90 ? 1.8 : 1);
    const im = summit.img(`assets/art/${id}.png`, 'om-piece', cell.el);
    Object.assign(im.style, { width: w * s + 'px', height: h * s + 'px', left: (310 - w * s) / 2 + 'px', top: (namesFor(G.L) ? 8 : 20) + (112 - h * s) / 2 + 'px' });
    if (namesFor(G.L)) summit.el('div', 'om-name', cell.el, INFO[id][0]);
    LT.set(cell.el, { scale: 0.5 }); LT.scale(cell.el, 1, 0.4).setEaseOutBack().setDelay((k || 0) * 0.04);
    cell.el.onpointerdown = ev => startDrag(cell, ev);
  }
  // ---------------------------------------------------------------- dragging
  function startDrag(cell, ev) {
    if (!G || G.done || G.busy || !cell.id || G.drag || summit.popups.some(p => !p.closed)) return;
    ev.preventDefault();
    const id = cell.id, [, , w, h] = PARTS[id];
    Audio.play('pick', { vol: 0.45 });
    const d = summit.img(`assets/art/${id}.png`, 'om-drag', summit.fxTop);
    Object.assign(d.style, { width: w + 'px', height: h + 'px' });
    cell.el.classList.add('om-lifted');
    G.drag = { cell, id, el: d, w, h };
    const lift = Math.min(90, h * 0.5 + 30);   // held a little above the finger so it can be seen
    const move = e => { const p = summit.toStage(e.clientX, e.clientY); G.drag.x = p.x; G.drag.y = p.y - lift; d.style.left = p.x - w / 2 + 'px'; d.style.top = p.y - lift - h / 2 + 'px'; hover(); };
    move(ev);
    LT.set(d, { scale: 0.6 }); LT.scale(d, 1, 0.2).setEaseOutBack();
    const up = e => { window.removeEventListener('pointermove', move); window.removeEventListener('pointerup', up); window.removeEventListener('pointercancel', up); drop(); };
    window.addEventListener('pointermove', move); window.addEventListener('pointerup', up); window.addEventListener('pointercancel', up);
  }
  // the open place nearest the dragged piece, if it is close enough to count as dropping there
  function nearest() {
    const g = G.drag; let best = null, bd = 1e9;
    for (const s of Object.values(G.slots)) {
      if (G.placed.has(s.id)) continue;
      const c = summit.stagePos(s.el), d = Math.hypot(c.x - g.x, c.y - g.y);
      const reach = Math.max(55, Math.min(s.w, s.h) * 0.55);
      if (d < reach && d < bd) { bd = d; best = s; }
    }
    return best;
  }
  function hover() {
    const n = nearest();
    Object.values(G.slots).forEach(s => s.el.classList.toggle('om-hover', s === n));
  }
  function drop() {
    const g = G.drag; G.drag = null;
    Object.values(G.slots).forEach(s => s.el.classList.remove('om-hover'));
    const n = nearest.call(null, (G.drag = g)); G.drag = null;
    if (n && (n.id === g.id || n.id === TWIN[g.id])) return place(g, n);
    if (n) return wrong(g, n);
    back(g);
  }
  function back(g) {
    const to = summit.stagePos(g.cell.el);
    LT.move(g.el, { x: to.x - g.x, y: to.y - g.y }, 0.3).setEaseInQuad();
    LT.scale(g.el, 0.5, 0.3).setOnComplete(() => { g.el.remove(); g.cell.el.classList.remove('om-lifted'); });
  }
  function place(g, slot) {
    G.busy = true;
    const c = summit.stagePos(slot.el);
    LT.move(g.el, { x: c.x - g.x, y: c.y - g.y }, 0.18).setEaseOutQuad().setOnComplete(() => {
      g.el.remove();
      G.placed.add(slot.id);
      slot.el.style.display = 'none';
      slot.part.style.display = '';
      LT.set(slot.part, { scale: 1.25 }); LT.scale(slot.part, 1, 0.45).setEaseOutBack();
      Audio.play('place', { vol: 0.6 }); Audio.play('correct', { vol: 0.35, rate: 1 + G.placed.size * 0.04 });
      sparkBurst(G.scene.fx, c.x, c.y, 10, Math.max(120, slot.w * 0.7), 70);
      burst('assets/fx/circle_line_blue.png', G.scene.fx, c.x, c.y, Math.max(slot.w, slot.h) * 1.6, { from: 0.3, dur: 0.6 });
      const tag = summit.el('div', 'om-tag', G.scene.fx, INFO[slot.id][0]);
      Object.assign(tag.style, { left: c.x - 150 + 'px', top: c.y - 30 + 'px' });
      LT.set(tag, { scale: 0.4 }); LT.scale(tag, 1, 0.3).setEaseOutBack(); LT.moveY(tag, -50, 1.1).setDelay(0.3); LT.alpha(tag, 0, 0.4).setDelay(1.0).setOnComplete(() => tag.remove());
      summit.set({ fact: `${INFO[slot.id][0].toUpperCase()}: ${INFO[slot.id][1]}` });
      FX.pop(G.scene.find('factLine'), 0.12);
      fillCell(g.cell, 0); g.cell.el.classList.remove('om-lifted');
      updatePlaced(); saveRun();
      G.busy = false;
      if (G.placed.size === G.ids.length) setTimeout(win, 500);
      else if (G.placed.size % 3 === 0) Audio.play(Math.random() < 0.5 ? 'cool' : 'wow', { vol: 0.6 });
    });
  }
  function wrong(g, slot) {
    G.mistakes++; G.tries--;
    Audio.play('wrong', { vol: 0.6 });
    const c = summit.stagePos(slot.el);
    slot.el.classList.add('om-bad'); setTimeout(() => slot.el.classList.remove('om-bad'), 500);
    FX.shake(g.el, 14, 0.3);
    const tag = summit.el('div', 'om-tag om-tagbad', G.scene.fx, 'NOT HERE');
    Object.assign(tag.style, { left: c.x - 150 + 'px', top: c.y - 30 + 'px' });
    LT.moveY(tag, -40, 0.8); LT.alpha(tag, 0, 0.3).setDelay(0.6).setOnComplete(() => tag.remove());
    setTimeout(() => back(g), 260);
    drawTries(true); saveRun();
    if (G.tries <= 0) { G.busy = true; setTimeout(outOfTries, 800); }
  }
  function updatePlaced() { summit.set({ placed: `${G.placed.size} / ${G.ids.length}` }); }
  function drawTries(lost) {
    const host = G.scene.find('tries'); host.innerHTML = '';
    const n = G.maxTries, size = n > 5 ? 44 : 54, gap = 10, x0 = (300 - (n * size + (n - 1) * gap)) / 2;
    for (let i = 0; i < n; i++) {
      const h = summit.img(i < G.tries ? 'assets/icons/heart.png' : 'assets/icons/heart_empty.png', 'stc-heart', host);
      Object.assign(h.style, { position: 'absolute', left: x0 + i * (size + gap) + 'px', top: (72 - size) / 2 + 'px', width: size + 'px', height: size + 'px' });
      if (lost && i === G.tries) { LT.set(h, { scale: 1.6 }); LT.scale(h, 1, 0.4).setEaseOutBack(); FX.shake(G.scene.find('triesPill'), 8, 0.3); }
    }
  }
  function useHint() {
    if (!G || G.done || G.busy || G.drag) return;
    const cell = G.cells.find(c => c.id); if (!cell) return;
    if (D.coins < HINT_COST) { toast(`You need ${HINT_COST} coins`); FX.shake(G.scene.find('hintBtn'), 10); return; }
    D.coins -= HINT_COST; G.hints++; Save.write(); refreshVars();
    Audio.play('hint', { vol: 0.6 });
    const slot = G.slots[cell.id].el.style.display !== 'none' && !G.placed.has(cell.id) ? G.slots[cell.id] : G.slots[TWIN[cell.id]];
    slot.el.style.opacity = 1; slot.el.classList.add('om-hint');
    setTimeout(() => { slot.el.classList.remove('om-hint'); slot.el.style.opacity = outlineFor(G.L) || 0; }, 3200);
    cell.el.classList.add('om-wiggle'); setTimeout(() => cell.el.classList.remove('om-wiggle'), 1600);
    const c = summit.stagePos(slot.el);
    burst('assets/fx/star_light.png', G.scene.fx, c.x, c.y, Math.max(slot.w, slot.h) * 2, { from: 0.3, dur: 0.9, rot: 90 });
  }

  // ---------------------------------------------------------------- win
  function win() {
    G.done = true;
    const L = G.L, secs = (performance.now() - G.t0) / 1000;
    const stars = G.mistakes === 0 && G.hints === 0 ? 3 : G.mistakes <= 1 ? 2 : 1;
    const points = Math.max(20, G.ids.length * 25 + (G.mistakes === 0 ? 100 : 0) + Math.max(0, Math.round(G.ids.length * 8 - secs)) * 3 - G.hints * 20);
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
    // the whole body lights up, part by part
    Audio.play('joy', { vol: 0.6 });
    const order = Object.values(G.slots).sort((a, b) => a.y - b.y);
    order.forEach((s, k) => setTimeout(() => {
      s.part.classList.add('om-glow'); LT.set(s.part, { scale: 1.12 }); LT.scale(s.part, 1, 0.4).setEaseOutBack();
      Audio.play('place', { vol: 0.3, rate: 1 + k * 0.06 });
    }, k * 90));
    G.scene.find('body').classList.add('om-bodyglow');
    confettiRain(stars === 3 ? 60 : 40);
    setTimeout(() => openWin({ stars, points, earned, best }), order.length * 90 + 900);
  }
  function openWin({ stars, points, earned, best }) {
    coinsShown = D.coins - earned; refreshVars();
    const p = summit.popup('win', { lvl: G.L, best, earned, rightCount: `${G.ids.length} PLACED · ${G.mistakes} MISTAKE${G.mistakes === 1 ? '' : 'S'}` }, {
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

  // ---------------------------------------------------------------- out of tries, lives
  function outOfTries() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    const useBought = lives.bought > 0;
    const failMsg = useBought ? `Use one of your bought lives for ${EXTRA_TRIES} more tries, or start the level again.` : `Get ${EXTRA_TRIES} more tries and finish this body, or start the level again.`;
    const p = summit.popup('fail', { failMsg, progress: `${G.placed.size} / ${G.ids.length}` }, {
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
    const fh = p.find('failHeart'); if (fh) fh.classList.add('om-beat');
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
  // how to play: a hand drags the heart from a tray cell into its place on a small body
  function openHowTo() {
    const p = summit.popup('howto');
    const host = p.find('demo');
    const body = summit.img('assets/art/body.png', 'om-demobody', host);
    const [hx, hy, hw, hh] = PARTS.heart, k = 0.36;
    Object.assign(body.style, { left: 400 - 540 * k + 'px', top: -150 * k + 'px', width: 1080 * k + 'px', height: 1920 * k + 'px' });
    const sx = 400 + (hx - 540) * k, sy = (hy - 150) * k;
    const slot = summit.img('assets/art/slot_heart.png', 'om-demoimg', host);
    Object.assign(slot.style, { left: sx - hw * k / 2 + 'px', top: sy - hh * k / 2 + 'px', width: hw * k + 'px', height: hh * k + 'px' });
    const cell = summit.el('div', 'om-cell om-democell', host);
    Object.assign(cell.style, { left: '20px', top: '250px', width: '170px', height: '130px' });
    const piece = summit.img('assets/art/heart.png', 'om-demoimg', host);
    const hand = summit.img('assets/icons/tap.png', 'om-demoimg', host);
    Object.assign(hand.style, { width: '110px', height: '110px' });
    const loop = () => {
      if (p.closed) return;
      Object.assign(piece.style, { left: '55px', top: '265px', width: '100px', height: '113px' });
      Object.assign(hand.style, { left: '95px', top: '320px' });
      slot.style.display = '';
      LT.move(piece, { x: sx - 105, y: sy - 322 }, 1.0).setDelay(0.5).setEaseInOutQuad();
      LT.move(hand, { x: sx - 105, y: sy - 322 }, 1.0).setDelay(0.5).setEaseInOutQuad().setOnComplete(() => {
        if (p.closed) return;
        slot.style.display = 'none'; Audio.play('place', { vol: 0.3 });
        setTimeout(() => { LT.set(piece, { x: 0, y: 0 }); LT.set(hand, { x: 0, y: 0 }); loop(); }, 1200);
      });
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
  // menu: a beating heart in the glass body
  function decorateMenu(sc) {
    const host = sc.find('menuScene'); if (!host || host.dataset.built) return;
    host.dataset.built = '1';
    for (const id of []) {
      const [x, y, w, h] = PARTS[id];
      const e = summit.img(`assets/art/${id}.png`, 'om-menupart' + (id === 'heart' ? ' om-beat' : ''), host);
      Object.assign(e.style, { left: x - w / 2 + 'px', top: y - h / 2 + 'px', width: w + 'px', height: h + 'px' });
    }
  }

  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop, howTo: () => openHowTo(), hint: useHint,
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
  summit.command('state', () => G && { level: G.L, ids: G.ids, placed: [...G.placed], tries: G.tries, done: G.done, busy: G.busy,
    cells: G.cells.map(c => c.id), slots: Object.fromEntries(Object.values(G.slots).map(s => [s.id, summit.stagePos(s.el)])),
    cellPos: G.cells.map(c => summit.stagePos(c.el)) }, 'level state (tests)');

  summit.go('menu');
  refreshVars();
  setIcons();
}
