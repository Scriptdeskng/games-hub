// Doc Check: you are the doctor. A patient shows a symptom and says what's wrong; pick the most likely cause.
// After each answer a note explains the symptom and what the person should do (rest, water, see a doctor...).
// A wrong diagnosis costs a try. Help every patient in the level to finish it.
// Cases: data/cases.json (tools/cases.py). Art: art/*.py and art/*.svg, a flat modern style (open the SVGs in Inkscape).
// Scenes are made by tools/genscenes.py; menu, win, fail and settings use the asset kit's UI layout presets, baked into
// scenes/ so the game runs on any Summit.
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. Running out of tries and starting the level again costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and gives 2 more tries.
//   • Each finished level sends its points to the Vuma host (postMessage score event).
import CASES from '../data/cases.json';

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
    game: 'doccheck', lifeCost: LIFE_COST, pointCost: POINT_COST,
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

  const rnd = n => Math.floor(Math.random() * n);
  const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
  const ADV = { rest: 'Rest', water: 'Drink water', doctor: 'See a doctor', wash: 'Wash hands', ice: 'Ice pack', shade: 'Stay in shade',
                eat: 'Eat something', sleep: 'Sleep well', dentist: 'See a dentist', firstaid: 'First aid' };

  // ---------------------------------------------------------------- levels
  const patientsFor = L => (L <= 2 ? 4 : 5);
  const optionsFor = L => (L <= 3 ? 3 : 4);
  const triesFor = L => 3;
  function pickCases(n) {
    const seen = new Set(D.seen || []);
    let pool = CASES.filter(c => !seen.has(c.id));
    if (pool.length < n) { D.seen = []; pool = CASES.slice(); }
    const out = shuffle(pool).slice(0, n);
    D.seen = [...(D.seen || []), ...out.map(c => c.id)].slice(-16);
    return out.map(c => c.id);
  }

  // ---------------------------------------------------------------- the patient on screen
  const PAT = { x: 300, y: 250, w: 600, h: 900 }, HEAD = [180, 60, 240, 280];
  function showPatient(c, better) {
    const host = G.scene.find('stage');
    let P = G.P;
    if (!P) {
      host.innerHTML = '';   // NEXT reuses the game screen: clear the last level's patient
      P = G.P = { root: summit.el('div', 'dc-patient', host) };
      Object.assign(P.root.style, { left: PAT.x + 'px', top: PAT.y + 'px', width: PAT.w + 'px', height: PAT.h + 'px' });
      P.shadow = summit.el('div', 'dc-shadow', host);
      P.inner = summit.el('div', 'dc-inner', P.root);
      P.body = summit.img('assets/art/pat_tunde_rest.png', 'dc-fill', P.inner);
      P.face = summit.img('assets/art/fh_tunde.png', 'dc-face', P.inner);
      Object.assign(P.face.style, { left: HEAD[0] + 'px', top: HEAD[1] + 'px', width: HEAD[2] + 'px', height: HEAD[3] + 'px' });
    }
    P.body.src = summit.asset(better ? `assets/art/pat_ok_${c.who}.png` : `assets/art/pat_${c.id}.png`);
    P.face.src = summit.asset(better ? `assets/art/fh_${c.who}.png` : `assets/art/fx_${c.id}.png`);
    P.inner.className = 'dc-inner ' + (better ? 'dc-anim-happy' : 'dc-anim-' + c.anim);
  }
  function walkIn(c) {
    const P = G.P;
    LT.cancel(P.root); LT.set(P.root, { x: 700, alpha: 1 });
    Audio.play('swipe', { vol: 0.4 });
    LT.moveX(P.root, 0, 0.55).setEaseOutBack();
  }
  function walkOut(done) {
    const P = G.P;
    Audio.play('swipe', { vol: 0.35, rate: 0.9 });
    LT.cancel(P.root); LT.moveX(P.root, -800, 0.45).setEaseInBack().setOnComplete(done);
  }

  // ---------------------------------------------------------------- playing
  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const L = D.level;
    const run = !fresh && D.run && D.run.level === L ? D.run : null;
    const tries0 = triesFor(L) + (lives.free === 0 ? EXTRA_TRIES : 0);
    G = { L, ids: run ? run.ids : pickCases(patientsFor(L)), k: run ? run.k : 0, tries: run ? run.tries : tries0, maxTries: run ? run.maxTries : tries0,
          mistakes: run ? run.mistakes : 0, hints: run ? run.hints : 0, points: run ? run.points : 0, streak: 0, done: false, busy: true, P: null };
    const sc = summit.go('game'); G.scene = sc;
    LT.set(sc.find('note'), { y: 900 });
    drawTries(false);
    saveRun(); refreshVars();
    summit.portal.levelStart(L); summit.portal.gameplayStart();
    Audio.play('start', { vol: 0.5 });
    if (!D.seenGuide) { D.seenGuide = true; Save.write(); openHowTo(() => nextCase()); }
    else nextCase();
  }
  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.L, ids: G.ids, k: G.k, tries: G.tries, maxTries: G.maxTries, mistakes: G.mistakes, hints: G.hints, points: G.points };
    Save.write();
  }
  function nextCase() {
    if (!G || G.done || G.left) return;
    const c = CASES.find(x => x.id === G.ids[G.k]);
    G.c = c; G.busy = false; G.fifty = false;
    summit.set({ patient: `PATIENT ${G.k + 1} / ${G.ids.length}`, say: `“${c.say}”` });
    showPatient(c, false); walkIn(c);
    const bub = G.scene.find('bubble'); LT.cancel(bub); LT.set(bub, { scale: 0, alpha: 1 }); LT.scale(bub, 1, 0.45).setEaseOutBack().setDelay(0.45);
    setTimeout(() => Audio.play('pop', { vol: 0.5 }), 450);
    // the options: the right one plus wrong ones, as many as the level shows
    const n = optionsFor(G.L);
    const opts = shuffle([c.opts[0], ...shuffle(c.opts.slice(1)).slice(0, n - 1)]);
    G.right = opts.indexOf(c.opts[0]);
    const host = G.scene.find('answers'); host.innerHTML = '';
    const bh = n === 3 ? 140 : 118, gap = n === 3 ? 26 : 18;
    G.btns = opts.map((o, i) => {
      const b = summit.el('div', 'dc-opt', host);
      Object.assign(b.style, { left: '0px', top: i * (bh + gap) + 'px', width: '860px', height: bh + 'px' });
      paintBtn(b, 'white', bh);
      summit.el('div', 'dc-optletter', b, 'ABCD'[i]);
      summit.el('div', 'dc-opttext', b, o);
      b.addEventListener('pointerdown', ev => { ev.stopPropagation(); choose(i); });
      LT.set(b, { x: -60, alpha: 0 }); LT.moveX(b, 0, 0.4).setEaseOutBack().setDelay(0.5 + i * 0.07); LT.alpha(b, 1, 0.2).setDelay(0.5 + i * 0.07);
      return b;
    });
    const q = G.scene.find('quiz'); LT.cancel(q); LT.set(q, { y: 0 });
  }
  function paintBtn(b, color, h) {
    nineURL(`assets/ui/btn_${color}.png`, 860, h, [56, 60, 62, 60], [h * .4, 50, h * .42, 50]).then(u => (b.style.backgroundImage = `url("${u}")`));
  }
  function choose(i) {
    if (!G || G.busy || G.done) return;
    G.busy = true;
    const c = G.c, b = G.btns[i], ok = i === G.right;
    LT.cancel(b); LT.set(b, { scale: 0.95 }); LT.scale(b, 1, 0.3).setEaseOutBack();
    if (ok) {
      paintBtn(b, 'green', parseFloat(b.style.height)); b.classList.add('dc-light');
      G.streak++;
      const pts = 30 + Math.min(G.streak - 1, 4) * 5;
      G.points += pts;
      Audio.play('correct', { vol: 0.6 });
      if (G.streak % 3 === 0) setTimeout(() => Audio.play(Math.random() < 0.5 ? 'wow' : 'cool', { vol: 0.7 }), 300);
      const at = summit.stagePos(b); sparkBurst(G.scene.fx, at.x, at.y, 10, 260, 70);
      floatText(`+${pts}`, at.x + 300, at.y - 40);
      // the patient feels better
      setTimeout(() => { showPatient(c, true); Audio.play('joy', { vol: 0.55 }); const p = summit.stagePos(G.P.root); sparkBurst(G.scene.fx, p.x, p.y - 200, 12, 260, 80); }, 450);
    } else {
      paintBtn(b, 'red', parseFloat(b.style.height)); b.classList.add('dc-light');
      FX.shake(b, 10, 0.35);
      Audio.play('wrong', { vol: 0.6 }); setTimeout(() => Audio.play('oh', { vol: 0.5 }), 200);
      G.streak = 0; G.mistakes++; G.tries--;
      setTimeout(() => { const rb = G.btns[G.right]; paintBtn(rb, 'green', parseFloat(rb.style.height)); rb.classList.add('dc-light'); LT.set(rb, { scale: 1.06 }); LT.scale(rb, 1, 0.4).setEaseOutBack(); }, 350);
      drawTries(true);
    }
    G.btns.forEach((x, k) => k !== i && k !== G.right && LT.alpha(x, 0.4, 0.2));
    saveRun();
    setTimeout(() => showNote(ok), ok ? 1100 : 1300);
  }
  // the doctor's note slides up over the clipboard
  function showNote(ok) {
    const c = G.c, sc = G.scene;
    sc.find('noteBadge').src = summit.asset(ok ? 'assets/ui/ok.png' : 'assets/ui/no.png');
    summit.set({ noteHead: ok ? 'RIGHT! THE CAUSE IS' : 'NOT QUITE. THE CAUSE IS', noteTitle: c.opts[0], noteText: c.note });
    const adv = sc.find('advice'); adv.innerHTML = '';
    c.adv.forEach((a, k) => {
      const box = summit.el('div', 'dc-adv', adv); box.style.left = k * 220 + 'px';
      summit.img(`assets/icons/ic_${a}.png`, 'dc-advicon', box);
      summit.el('div', 'dc-advtext', box, ADV[a]);
      LT.set(box, { scale: 0 }); LT.scale(box, 1, 0.4).setEaseOutBack().setDelay(0.35 + k * 0.1);
    });
    const note = sc.find('note'), q = sc.find('quiz');
    LT.cancel(note); LT.moveY(note, 0, 0.5).setEaseOutBack();
    LT.moveY(q, 120, 0.4).setEaseInQuad();
    const badge = sc.find('noteBadge'); LT.cancel(badge); LT.set(badge, { scale: 0 }); LT.scale(badge, 1, 0.6).setEaseOutElastic().setDelay(0.3);
    Audio.play('pop', { vol: 0.5 });
    LT.cancel(sc.find('bubble')); LT.scale(sc.find('bubble'), 0, 0.25).setEaseInBack();
    G.noteOpen = true;
    if (G.tries <= 0) G.outAfterNote = true;
  }
  function nextPatient() {
    if (!G || !G.noteOpen) return;
    G.noteOpen = false;
    const note = G.scene.find('note'); LT.cancel(note); LT.moveY(note, 900, 0.4).setEaseInBack();
    if (G.outAfterNote) { G.outAfterNote = false; return setTimeout(outOfTries, 350); }
    G.k++; saveRun();
    if (G.k >= G.ids.length) return walkOut(() => win());
    walkOut(() => nextCase());
  }
  function useFifty() {
    if (!G || G.busy || G.done || G.fifty) return;
    if (D.coins < HINT_COST) { toast(`You need ${HINT_COST} coins`); FX.shake(G.scene.find('fiftyBtn'), 10); return; }
    D.coins -= HINT_COST; G.hints++; G.fifty = true; Save.write(); refreshVars();
    Audio.play('pop', { vol: 0.6 });
    const wrong = shuffle(G.btns.map((_, i) => i).filter(i => i !== G.right)).slice(0, G.btns.length === 4 ? 2 : 1);
    wrong.forEach(i => { const b = G.btns[i]; b.classList.add('dc-gone'); LT.alpha(b, 0.15, 0.3); LT.scale(b, 0.94, 0.3); b.style.pointerEvents = 'none'; });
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
    const e = summit.el('div', 'dc-float', summit.fxTop, t);
    Object.assign(e.style, { left: x - 100 + 'px', top: y + 'px' });
    LT.moveY(e, -90, 0.9).setEaseOutQuad(); LT.alpha(e, 0, 0.4).setDelay(0.6).setOnComplete(() => e.remove());
  }

  // ---------------------------------------------------------------- win
  function win() {
    G.done = true;
    const L = G.L;
    const stars = G.mistakes === 0 && G.hints === 0 ? 3 : G.mistakes <= 1 ? 2 : 1;
    const points = G.points + (G.mistakes === 0 ? 100 : 0) + G.ids.length * 10 - G.hints * 15;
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
    const p = summit.popup('win', { lvl: G.L, best, earned, rightCount: `${G.ids.length} PATIENTS · ${G.mistakes} WRONG` }, {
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
    const failMsg = useBought ? `Use one of your bought lives for ${EXTRA_TRIES} more tries, or start the level again.` : `Get ${EXTRA_TRIES} more tries and finish your patients, or start the level again.`;
    const p = summit.popup('fail', { failMsg, progress: `${G.k + 1} / ${G.ids.length}` }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) { lives.state.bought--; lives.save(); }
          else if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('share'), 12); return; }
          else { lives.state.bought--; lives.save(); }
          Audio.play('levelup');
          G.tries += EXTRA_TRIES; G.maxTries = Math.max(G.maxTries, G.tries);
          drawTries(false); refreshVars(); pp.close();
          G.k++; saveRun();
          if (G.k >= G.ids.length) return walkOut(() => win());
          walkOut(() => nextCase());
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
  // how to play: a patient coughs, the right answer lights up, the patient smiles
  function openHowTo(after) {
    const p = summit.popup('howto', {}, { onClose: () => after && after() });
    const host = p.find('demo');
    const img = summit.img('assets/art/pat_cold.png', 'dc-demopat', host), face = summit.img('assets/art/fx_cold.png', 'dc-demopat', host);
    const k = 0.42;
    Object.assign(img.style, { left: '20px', top: '0px', width: 600 * k + 'px', height: 900 * k + 'px' });
    Object.assign(face.style, { left: 20 + 180 * k + 'px', top: 60 * k + 'px', width: 240 * k + 'px', height: 280 * k + 'px' });
    const opts = ['Common cold', 'Sprained ankle', 'Toothache'].map((t, i) => { const e = summit.el('div', 'dc-demoopt', host, t); Object.assign(e.style, { left: '300px', top: 60 + i * 100 + 'px' }); return e; });
    const loop = () => {
      if (p.closed) return;
      img.src = summit.asset('assets/art/pat_cold.png'); face.src = summit.asset('assets/art/fx_cold.png'); opts[0].classList.remove('dc-demook');
      setTimeout(() => { if (p.closed) return; opts[0].classList.add('dc-demook'); Audio.play('correct', { vol: 0.3 }); }, 1200);
      setTimeout(() => { if (p.closed) return; img.src = summit.asset('assets/art/pat_ok_amaka.png'); face.src = summit.asset('assets/art/fh_amaka.png'); }, 1700);
      setTimeout(loop, 3600);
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
  // menu: a smiling patient waiting by the bed
  function decorateMenu(sc) {
    const host = sc.find('menuScene'); if (!host || host.dataset.built) return;
    host.dataset.built = '1';
    const who = ['tunde', 'amaka', 'bello', 'zara'][rnd(4)];
    const b = summit.img(`assets/art/pat_ok_${who}.png`, 'dc-menupat', host), f = summit.img(`assets/art/fh_${who}.png`, 'dc-menupat', host);
    const k = 0.62;
    Object.assign(b.style, { left: '720px', top: '760px', width: 600 * k + 'px', height: 900 * k + 'px' });
    Object.assign(f.style, { left: 720 + 180 * k + 'px', top: 760 + 60 * k + 'px', width: 240 * k + 'px', height: 280 * k + 'px' });
  }

  window.addEventListener('keydown', e => {
    if (!G || G.left || summit.popups.some(p => !p.closed)) return;
    if (G.noteOpen && (e.key === 'Enter' || e.key === ' ')) return nextPatient();
    const k = 'abcd'.indexOf(e.key.toLowerCase()) >= 0 ? 'abcd'.indexOf(e.key.toLowerCase()) : '1234'.indexOf(e.key);
    if (k >= 0 && G.btns && k < G.btns.length) choose(k);
  });

  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop, howTo: () => openHowTo(), fifty: useFifty, nextPatient,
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
  summit.command('state', () => G && { level: G.L, k: G.k, n: G.ids.length, right: G.right, tries: G.tries, busy: G.busy, done: G.done, noteOpen: !!G.noteOpen, id: G.c && G.c.id }, 'level state (tests)');

  summit.go('menu');
  refreshVars();
  setIcons();
}
