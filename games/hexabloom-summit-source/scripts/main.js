// Hexa Bloom: the game rules. Scenes (scenes/*.json) hold the layout; puzzle.js makes the boards.
//
// Vuma rules (runtime/platform/vuma-lives.js, vuma-score.js):
//   • 3 free lives a day. A wrong number costs a move; running out of moves and giving up costs a life.
//   • No lives left: locked until tomorrow, unless the player buys a life with coins.
//   • A bought life costs coins and leaderboard points, keeps between levels and days, and gives extra moves.
//   • Each won level sends its points to the Vuma host (postMessage score event).
import { makeLevel, levelPoints, starsFor } from './puzzle.js';

export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || {};
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const HINT_COST = 30, EXTRA_MOVES = 3;
  const SQ3 = Math.sqrt(3);
  const vumaScore = summit.vuma.score;                // null when not built for Vuma; does nothing when not launched by Vuma

  // ---------------------------------------------------------------- wallet and lives
  const wallet = {
    coins: () => D.coins,
    spendCoins: n => { D.coins -= n; Save.write(); },
    losePoints: n => { D.total = Math.max(0, D.total - n); Save.write(); if (vumaScore) vumaScore.penalty(n); },
  };
  const lives = new summit.VumaLives({
    game: 'hexabloom', lifeCost: LIFE_COST, pointCost: POINT_COST,
    onChange: s => { summit.portal.livesChanged(s); refreshVars(); },
  });

  function refreshVars() {
    const free = lives.free, bought = lives.bought;
    let note = free >= lives.maxFree ? '3 free lives today' : `Free lives refill in ${lives.resetCountdown()}`;
    if (bought) note += `  ·  ${bought} bought`;
    summit.set({
      level: G && !G.left ? G.lv.level : D.level, coins: D.coins, total: D.total, lifeCost: LIFE_COST, pointCost: POINT_COST, hintCost: HINT_COST,
      extraMoves: EXTRA_MOVES, boughtLives: bought, countdown: lives.resetCountdown(), livesNote: note,
    });
    drawHearts();
  }

  /** Hearts: one per free life (grey when used), plus the bought lives. */
  function heartsInto(group, size, withBoughtIcon) {
    if (!group) return;
    group.querySelectorAll('.hb-hearts').forEach(n => n.remove());
    const row = summit.el('div', 'hb-hearts', group);
    for (let i = 0; i < lives.maxFree; i++) {
      const h = summit.img('assets/ui/heart.png', 'hb-heart' + (i < lives.free ? '' : ' hb-empty'), row);
      h.style.width = h.style.height = size + 'px';
    }
    if (lives.bought > 0) {
      if (withBoughtIcon) { const b = summit.img('assets/ui/life_bought.png', 'hb-heart', row); b.style.width = b.style.height = size + 'px'; }
      const t = summit.el('div', 'hb-bought', row, (withBoughtIcon ? '×' : '+') + lives.bought);
      t.style.fontSize = Math.round(size * 0.45) + 'px';
    }
  }
  function drawHearts() {
    const m = summit.screen('menu'), g = summit.screen('game');
    if (m) heartsInto(m.find('menuHearts'), 104, true);
    if (g) heartsInto(g.find('gameHearts'), 80, false);
    summit.popups.forEach(p => p.name === 'fail' && heartsInto(p.find('failHearts'), 100, true));
  }
  setInterval(() => { lives.refresh(); refreshVars(); }, 1000);

  // ---------------------------------------------------------------- small helpers
  function toast(msg) {
    const t = summit.el('div', 'hb-toast', summit.fxTop, msg);
    LT.set(t, { alpha: 0, y: -30 }); LT.alpha(t, 1, 0.2); LT.moveY(t, 0, 0.3).setEaseOutBack();
    LT.alpha(t, 0, 0.3).setDelay(2.2).setOnComplete(() => t.remove());
  }
  const hueOf = (k, N) => Math.round(330 + (k - 1) / Math.max(1, N - 1) * 250) % 360;   // pink -> orange -> green -> blue
  function setIcons() {
    for (const s of [summit.screen('menu'), ...summit.popups]) {
      if (!s) continue;
      const sb = s.find('soundBtn'), mb = s.find('musicBtn');
      if (sb) sb.querySelector('.s-btn-icon').src = summit.asset(D.sound ? 'assets/ui/ic_sound.svg' : 'assets/ui/ic_mute.svg');
      if (mb) mb.querySelector('.s-btn-icon').src = summit.asset(D.music ? 'assets/ui/ic_music.svg' : 'assets/ui/ic_music_off.svg');
    }
  }

  // ---------------------------------------------------------------- button art
  // The pill buttons are 9-sliced in the editor. On a scaled stage the browser can leave hairline seams between
  // the slices, so at runtime each pill is drawn once at its exact size (left end, middle, right end) as one image.
  const pillArt = {}, pillCache = {};
  function pillImage(src, w, h) {
    const key = src + '|' + w + 'x' + h;
    if (pillCache[key]) return Promise.resolve(pillCache[key]);
    const load = pillArt[src] || (pillArt[src] = new Promise(ok => { const i = new Image(); i.onload = () => ok(i); i.src = summit.asset(src); }));
    return load.then(img => {
      const k = 2, c = document.createElement('canvas');
      c.width = Math.round(w * k); c.height = Math.round(h * k);
      const g = c.getContext('2d'), CAP = 84, SW0 = img.width, SH0 = img.height;
      const cap = Math.min(CAP * (c.height / SH0), c.width / 2);
      g.imageSmoothingQuality = 'high';
      g.drawImage(img, 0, 0, CAP, SH0, 0, 0, cap, c.height);
      g.drawImage(img, CAP + 2, 0, SW0 - 2 * CAP - 4, SH0, cap - 1, 0, c.width - 2 * cap + 2, c.height);
      g.drawImage(img, SW0 - CAP, 0, CAP, SH0, c.width - cap, 0, cap, c.height);
      return (pillCache[key] = c.toDataURL('image/png'));
    });
  }
  function fixPills(root) {
    if (!root) return;
    root.querySelectorAll('.s-button').forEach(b => {
      const sk = b.def && b.def.skin, src = sk && sk.nine;
      if (!src || !/pill_/.test(src) || b._pill) return;
      b._pill = true;
      const w = b.def.w, h = b.def.h;
      pillImage(src, w, h).then(url => {
        b.style.borderImage = 'none'; b.style.borderWidth = '0';
        b.style.background = `url("${url}") center / 100% 100% no-repeat`;
      });
    });
  }
  const openPopup = summit.popup.bind(summit);
  summit.popup = (...a) => { const p = openPopup(...a); fixPills(p.root); return p; };

  // ---------------------------------------------------------------- levels
  const cache = new Map();
  const levelData = n => { if (!cache.has(n)) { cache.set(n, makeLevel(n)); if (cache.size > 4) cache.delete(cache.keys().next().value); } return cache.get(n); };
  const idle = fn => (window.requestIdleCallback ? requestIdleCallback(fn, { timeout: 2000 }) : setTimeout(fn, 300));

  let G = null;          // the board being played

  function startLevel(fresh) {
    lives.refresh();
    if (!lives.canPlay) { if (G) G.left = true; summit.go('menu'); return openNoLives(); }
    const lv = levelData(D.level);
    const run = !fresh && D.run && D.run.level === D.level && D.run.placed && D.run.placed.length === lv.N ? D.run : null;
    const startMoves = lv.spec.moves + (lives.free === 0 ? EXTRA_MOVES : 0);   // playing on a bought life: more moves
    G = {
      lv, N: lv.N,
      placed: run ? run.placed.slice() : lv.given.slice(),
      moves: run ? run.moves : startMoves,
      mistakes: run ? run.mistakes : 0,
      hints: run ? run.hints : 0,
      sel: null, busy: false, done: false,
    };
    G.pos = new Array(G.N + 2).fill(-1);
    G.placed.forEach((v, i) => { if (v) G.pos[v] = i; });
    saveRun();
    const scene = summit.go('game');
    summit.set({ moves: G.moves, guideText: lv.spec.guide ? 'Each number touches the next: 1 → 2 → 3 …' : '' });
    scene.show('guide', !!lv.spec.guide);
    buildBoard(scene);
    buildTray(scene);
    refreshVars();
    Audio.play('start');
    summit.portal.levelStart(D.level);
    summit.portal.gameplayStart();
    if (G.moves <= 0) setTimeout(outOfMoves, 700);
    if (D.level === 1 && !D.seenGuide) { D.seenGuide = true; Save.write(); setTimeout(openHowTo, 500); }
    idle(() => levelData(D.level + 1));
  }

  function saveRun() {
    if (!G || G.done) return;
    D.run = { level: G.lv.level, placed: G.placed.slice(), moves: G.moves, mistakes: G.mistakes, hints: G.hints };
    Save.write();
  }

  // ---------------------------------------------------------------- board
  function buildBoard(scene) {
    const host = scene.find('board');
    host.innerHTML = '';
    const W = 1000, H = 1040, { cells } = G.lv;
    const ux = c => SQ3 * (c.q + c.r / 2), uy = c => 1.5 * c.r;
    const xs = cells.map(ux), ys = cells.map(uy);
    const minX = Math.min(...xs), maxX = Math.max(...xs), minY = Math.min(...ys), maxY = Math.max(...ys);
    const s = Math.min(W / (maxX - minX + SQ3 + 0.2), H / (maxY - minY + 2 + 0.2), 132);
    const ox = W / 2 - ((minX + maxX) / 2) * s, oy = H / 2 - ((minY + maxY) / 2) * s;
    G.s = s;
    G.centers = cells.map((c, i) => ({ x: ox + xs[i] * s, y: oy + ys[i] * s }));
    G.cellEls = cells.map((c, i) => {
      const e = summit.el('div', 'hb-cell', host);
      const w = SQ3 * s * 0.97, h = 2 * s * 0.97;
      summit.place(e, G.centers[i].x - w / 2, G.centers[i].y - h / 2, w, h);
      summit.el('div', 'hb-hex-o', e); summit.el('div', 'hb-hex-i', e);
      const n = summit.el('div', 'hb-num', e);
      n.style.fontSize = Math.round(s * (G.N >= 10 ? 0.66 : 0.8)) + 'px';
      e.dataset.i = i;
      e.addEventListener('click', ev => { ev.stopPropagation(); tapCell(i); });
      return e;
    });
    G.links = summit.el('div', 'hb-links', host);
    G.cellEls.forEach((e, i) => paintCell(i));
    drawLinks();
    // board entrance: cells pop in from the middle
    G.cellEls.forEach((e, i) => { const d = Math.hypot(G.centers[i].x - W / 2, G.centers[i].y - H / 2) / 1400; FX.popIn(e, d, 0.4); });
  }

  function paintCell(i) {
    const e = G.cellEls[i], v = G.placed[i], given = G.lv.given[i] > 0;
    e.className = 'hb-cell ' + (v ? (given ? 'hb-given' : 'hb-placed') : 'hb-empty') + (given && (v === 1 || v === G.N) ? ' hb-end' : '');
    e.style.setProperty('--h', hueOf(v || 1, G.N));
    e.querySelector('.hb-num').textContent = v || '';
  }

  function drawLinks() {
    G.links.innerHTML = '';
    const d = G.s * 0.26;
    for (let k = 1; k < G.N; k++) {
      const a = G.pos[k], b = G.pos[k + 1];
      if (a < 0 || b < 0) continue;
      const p = G.centers[a], q = G.centers[b];
      const l = summit.el('div', 'hb-link', G.links);
      summit.place(l, (p.x + q.x) / 2, (p.y + q.y) / 2, d, d);
    }
  }

  /** Cells where number k fits next to its neighbours already on the board (shown on early levels). */
  function candidates(k) {
    const prev = G.pos[k - 1] ?? -1, next = G.pos[k + 1] ?? -1;
    if (prev < 0 && next < 0) return [];
    const nb = G.lv.nb;
    return G.lv.cells.map((_, i) => i).filter(i => !G.placed[i] && (prev < 0 || nb[prev].includes(i)) && (next < 0 || nb[next].includes(i)));
  }
  function showCandidates(k) {
    G.cellEls.forEach(e => e.classList.remove('hb-cand'));
    if (k == null || !G.lv.spec.guide) return;
    candidates(k).forEach(i => G.cellEls[i].classList.add('hb-cand'));
  }

  function cellAt(stageX, stageY) {
    const host = summit.screen('game').find('board');
    const r = host.getBoundingClientRect(), sr = summit.gameStage.getBoundingClientRect();
    const bx = stageX - (r.left - sr.left) / summit.sx, by = stageY - (r.top - sr.top) / summit.sy;
    let best = -1, bd = G.s * 0.95;
    G.centers.forEach((c, i) => { const d = Math.hypot(c.x - bx, c.y - by); if (d < bd) { bd = d; best = i; } });
    return best;
  }

  // ---------------------------------------------------------------- tray
  let tray = null;     // { view, strip, x, min, pieces: Map(num -> el) }

  function buildTray(scene) {
    const host = scene.find('tray');
    host.innerHTML = '';
    const view = summit.el('div', 'hb-tray-view', host);
    const strip = summit.el('div', 'hb-strip', view);
    summit.el('div', 'hb-tray-fade l', host); summit.el('div', 'hb-tray-fade r', host);
    tray = { view, strip, x: 0, pieces: new Map() };
    const missing = [];
    for (let k = 1; k <= G.N; k++) if (G.pos[k] < 0) missing.push(k);
    missing.forEach((k, idx) => {
      const p = summit.el('div', 'hb-piece', strip);
      p.style.setProperty('--h', hueOf(k, G.N));
      summit.el('div', 'hb-hex-o', p); summit.el('div', 'hb-hex-i', p);
      const n = summit.el('div', 'hb-num', p, String(k)); n.style.fontSize = '58px';
      p.dataset.k = k;
      tray.pieces.set(k, p);
      FX.popIn(p, 0.25 + Math.min(idx, 12) * 0.03, 0.35);
    });
    trayLayout();
    wireTray(view);
  }

  function trayLayout() {
    const vw = tray.view.clientWidth || 1000;
    const sw = tray.strip.scrollWidth;
    tray.min = Math.min(0, vw - sw);
    tray.x = Math.max(tray.min, Math.min(0, tray.x));
    tray.strip.style.left = tray.x + 'px';
    const left = [...tray.pieces.values()].filter(p => !p.classList.contains('hb-gone')).length;
    summit.set({ trayText: left ? `${left} number${left === 1 ? '' : 's'} to place${sw > vw + 4 ? '  ·  swipe for more' : ''}` : '' });
  }

  function removePiece(k) {
    const p = tray.pieces.get(k);
    if (!p) return;
    tray.pieces.delete(k);
    // the gap closes smoothly: shrink, then remove
    p.classList.add('hb-gone');
    setTimeout(() => { p.remove(); trayLayout(); }, 60);
  }

  function select(k) {
    if (G.sel != null) { const old = tray.pieces.get(G.sel); if (old) old.classList.remove('hb-sel'); }
    G.sel = G.sel === k ? null : k;
    if (G.sel != null) { tray.pieces.get(k).classList.add('hb-sel'); Audio.play('pick'); }
    showCandidates(G.sel);
  }

  function wireTray(view) {
    let g = null;           // gesture
    view.addEventListener('pointerdown', ev => {
      if (G.busy || G.done || g) return;
      const piece = ev.target.closest('.hb-piece');
      g = { id: ev.pointerId, x0: ev.clientX, y0: ev.clientY, piece, mode: 'pending', tx0: tray.x };
      try { view.setPointerCapture(ev.pointerId); } catch (e) {}
      Audio.unlock();
    });
    view.addEventListener('pointermove', ev => {
      if (!g || ev.pointerId !== g.id) return;
      const dx = (ev.clientX - g.x0) / summit.sx, dy = (ev.clientY - g.y0) / summit.sy;
      if (g.mode === 'pending') {
        if (Math.abs(dx) > 14 && Math.abs(dx) > Math.abs(dy)) g.mode = 'scroll';
        else if (g.piece && Math.abs(dy) > 14) startDrag(g, ev);
      }
      if (g.mode === 'scroll') { tray.x = Math.max(tray.min, Math.min(0, g.tx0 + dx)); tray.strip.style.left = tray.x + 'px'; }
      if (g.mode === 'drag') moveDrag(g, ev);
    });
    const end = ev => {
      if (!g || ev.pointerId !== g.id) return;
      const was = g; g = null;
      if (was.mode === 'pending' && was.piece && ev.type === 'pointerup') select(+was.piece.dataset.k);
      if (was.mode === 'drag') endDrag(was, ev, ev.type === 'pointerup');
    };
    view.addEventListener('pointerup', end);
    view.addEventListener('pointercancel', end);
    view.addEventListener('wheel', ev => { tray.x = Math.max(tray.min, Math.min(0, tray.x - (ev.deltaY + ev.deltaX))); tray.strip.style.left = tray.x + 'px'; ev.preventDefault(); }, { passive: false });
  }

  function makeGhost(k, from) {
    const scene = summit.screen('game');
    const gh = summit.el('div', 'hb-piece hb-ghost', scene.fx);
    gh.style.setProperty('--h', hueOf(k, G.N));
    summit.el('div', 'hb-hex-o', gh); summit.el('div', 'hb-hex-i', gh);
    const n = summit.el('div', 'hb-num', gh, String(k));
    const w = SQ3 * G.s * 0.97, h = 2 * G.s * 0.97;
    gh.style.width = w + 'px'; gh.style.height = h + 'px';
    n.style.fontSize = Math.round(G.s * (G.N >= 10 ? 0.66 : 0.8)) + 'px';
    gh.style.left = from.x + 'px'; gh.style.top = from.y + 'px';
    return gh;
  }

  function startDrag(g, ev) {
    g.mode = 'drag';
    g.k = +g.piece.dataset.k;
    if (G.sel !== g.k) select(g.k); else Audio.play('pick');
    g.piece.classList.add('hb-gone');
    const p = summit.toStage(ev.clientX, ev.clientY);
    g.ghost = makeGhost(g.k, p);
    LT.set(g.ghost, { scale: 0.7 }); LT.scale(g.ghost, 1.12, 0.18).setEaseOutBack();
    g.hover = -1;
  }
  function moveDrag(g, ev) {
    const p = summit.toStage(ev.clientX, ev.clientY);
    g.ghost.style.left = p.x + 'px'; g.ghost.style.top = p.y + 'px';
    const c = cellAt(p.x, p.y - G.s * 0.4);
    if (c !== g.hover) {
      if (g.hover >= 0) G.cellEls[g.hover].classList.remove('hb-hover');
      g.hover = c;
      if (c >= 0 && !G.placed[c]) G.cellEls[c].classList.add('hb-hover');
    }
  }
  function endDrag(g, ev, drop) {
    if (g.hover >= 0) G.cellEls[g.hover].classList.remove('hb-hover');
    const c = drop ? g.hover : -1;
    if (c >= 0 && !G.placed[c]) return tryPlace(g.k, c, g.ghost);
    // back to the tray
    returnGhost(g.ghost, g.k);
  }

  function piecePos(k) {
    const p = tray.pieces.get(k);
    return p ? summit.stagePos(p) : { x: 540, y: 1700 };
  }
  function returnGhost(gh, k) {
    const to = piecePos(k);
    const from = { x: parseFloat(gh.style.left), y: parseFloat(gh.style.top) };
    LT.move(gh, { x: to.x - from.x, y: to.y - from.y }, 0.25).setEaseOutCubic();
    LT.scale(gh, 0.75, 0.25).setOnComplete(() => {
      gh.remove();
      const p = tray.pieces.get(k); if (p) { p.classList.remove('hb-gone'); FX.pop(p, 0.2); }
    });
  }

  function tapCell(i) {
    if (!G || G.busy || G.done || G.sel == null || G.placed[i]) return;
    const k = G.sel;
    const p = tray.pieces.get(k);
    const gh = makeGhost(k, piecePos(k));
    if (p) p.classList.add('hb-gone');
    tryPlace(k, i, gh);
  }

  // ---------------------------------------------------------------- placing
  function boardStage(i) {
    const host = summit.screen('game').find('board');
    const r = host.getBoundingClientRect(), sr = summit.gameStage.getBoundingClientRect();
    return { x: (r.left - sr.left) / summit.sx + G.centers[i].x, y: (r.top - sr.top) / summit.sy + G.centers[i].y };
  }

  function tryPlace(k, i, gh, { hint = false } = {}) {
    G.busy = true;
    showCandidates(null);
    const to = boardStage(i);
    const from = { x: parseFloat(gh.style.left), y: parseFloat(gh.style.top) };
    gh.style.translate = '-50% -50%';
    LT.cancel(gh);
    LT.move(gh, { x: to.x - from.x, y: to.y - from.y }, 0.18).setEaseOutQuad();
    LT.scale(gh, 1, 0.18).setOnComplete(() => {
      if (G.lv.solution[i] === k) right(k, i, gh, hint); else wrong(k, i, gh);
    });
  }

  function right(k, i, gh, hint) {
    gh.remove();
    if (G.sel === k) G.sel = null;
    G.placed[i] = k; G.pos[k] = i;
    paintCell(i);
    removePiece(k);
    drawLinks();
    FX.pop(G.cellEls[i], 0.25);
    const scene = summit.screen('game');
    const at = boardStage(i);
    FX.sparkles(scene.fx, at.x, at.y, 8, G.s * 0.9);
    const joins = (G.pos[k - 1] >= 0 ? 1 : 0) + (G.pos[k + 1] >= 0 ? 1 : 0);
    Audio.play('place', { rate: 1 + Math.min(0.5, (k / G.N) * 0.5) });
    if (joins) Audio.play('chain', { rate: 1 + joins * 0.12, delay: 0.05 });
    if (!hint) FX.floatText(scene.fx, at.x, at.y - G.s * 0.6, '+10', 'hb-plus');
    summit.vibrate(15);
    G.busy = false;
    saveRun();
    if (G.placed.every(v => v > 0)) win();
  }

  function wrong(k, i, gh) {
    G.moves = Math.max(0, G.moves - 1);
    G.mistakes++;
    summit.set({ moves: G.moves });
    const e = G.cellEls[i];
    e.classList.add('hb-wrong');
    FX.shake(gh, 14, 0.35);
    Audio.play('denied', { rate: 0.55 });
    summit.vibrate(70);
    const scene = summit.screen('game');
    FX.shake(scene.find('movesPill'), 10, 0.4);
    const at = boardStage(i);
    const wg = summit.img('assets/ui/win/wrong-glow.png', 'hb-fx', scene.fx);
    const gw = SQ3 * G.s * 1.25, gh2 = gw * 192 / 180;
    Object.assign(wg.style, { width: gw + 'px', height: gh2 + 'px', left: at.x - gw / 2 + 'px', top: at.y - gh2 / 2 + 'px' });
    LT.set(wg, { alpha: 0 }); LT.alpha(wg, 1, 0.1); LT.alpha(wg, 0, 0.3).setDelay(0.45).setOnComplete(() => wg.remove());
    FX.floatText(scene.fx, at.x, at.y - G.s * 0.6, '−1 move', 'hb-minus');
    saveRun();
    setTimeout(() => {
      e.classList.remove('hb-wrong');
      returnGhost(gh, k);
      if (G.moves <= 0) { setTimeout(outOfMoves, 250); return; }      // stays busy until the player chooses
      G.busy = false;
      if (G.sel === k) showCandidates(k);
    }, 380);
  }

  // ---------------------------------------------------------------- hint
  function useHint() {
    if (!G || G.busy || G.done) return;
    if (D.coins < HINT_COST) { toast(`A hint costs ${HINT_COST} coins`); FX.shake(summit.screen('game').find('hintBtn'), 10); return; }
    // the smallest missing number that already touches the chain
    let k = -1;
    for (let n = 1; n <= G.N; n++) if (G.pos[n] < 0 && (G.pos[n - 1] >= 0 || G.pos[n + 1] >= 0)) { k = n; break; }
    if (k < 0) for (let n = 1; n <= G.N; n++) if (G.pos[n] < 0) { k = n; break; }
    if (k < 0) return;
    D.coins -= HINT_COST; G.hints++; Save.write(); refreshVars();
    Audio.play('collect');
    const cell = G.lv.solution.indexOf(k);
    // scroll the tray to the piece, then fly it in
    const p = tray.pieces.get(k);
    if (p) { tray.x = Math.max(tray.min, Math.min(0, -(p.offsetLeft - 430))); tray.strip.style.left = tray.x + 'px'; }
    if (G.sel != null) select(G.sel);
    setTimeout(() => {
      const gh = makeGhost(k, piecePos(k));
      if (p) p.classList.add('hb-gone');
      LT.set(gh, { scale: 0.7 });
      tryPlace(k, cell, gh, { hint: true });
    }, 120);
  }

  // ---------------------------------------------------------------- effects (art from the sprites pack)
  const ART = 'assets/ui/win/';
  /** A sprite that pops up at (x, y) in stage pixels, then fades. */
  function burst(src, layer, x, y, size, { from = 0.3, to = 1, dur = 0.6, delay = 0, rise = 0 } = {}) {
    const e = summit.img(src, 'hb-fx', layer);
    e.style.width = e.style.height = size + 'px';
    e.style.left = x - size / 2 + 'px'; e.style.top = y - size / 2 + 'px';
    LT.set(e, { scale: from, alpha: 0 });
    LT.alpha(e, 1, 0.08).setDelay(delay);
    LT.scale(e, to, dur * 0.55).setEaseOutBack().setDelay(delay);
    if (rise) LT.moveY(e, -rise, dur).setEaseOutCubic().setDelay(delay);
    LT.alpha(e, 0, dur * 0.45).setDelay(delay + dur * 0.55).setOnComplete(() => e.remove());
    return e;
  }
  /** Flowers and twinkles drifting down over everything. */
  const SHOWER = [ART + 'flower_big.png', ART + 'flower_big.png', ART + 'star4.png', ART + 'lotus-star.png'];
  function flowerShower(n) {
    const layer = summit.fxTop, W = summit.SW, H = summit.SH;
    for (let i = 0; i < n; i++) {
      const src = SHOWER[i % SHOWER.length], flower = src.includes('flower');
      const e = summit.img(src, 'hb-fx', layer);
      const size = flower ? 46 + Math.random() * 46 : 30 + Math.random() * 34;
      e.style.width = e.style.height = size + 'px';
      e.style.left = Math.random() * W + 'px'; e.style.top = -90 - Math.random() * 320 + 'px';
      const fall = H + 220, drift = (Math.random() - 0.5) * 300, dur = 2.6 + Math.random() * 1.8, delay = 0.2 + Math.random() * 1.1;
      LT.set(e, { rotation: Math.random() * 360, alpha: 0.95 });
      LT.move(e, { x: drift, y: fall }, dur).setEaseInSine().setDelay(delay);
      LT.rotateZ(e, (Math.random() < 0.5 ? -1 : 1) * (180 + Math.random() * 360), dur).setDelay(delay);
      LT.alpha(e, 0, 0.5).setDelay(delay + dur - 0.5).setOnComplete(() => e.remove());
    }
  }
  /** A sunburst made of the pack's light ray, turning slowly. */
  function buildRays(group, n = 18) {
    const W = 1200, len = 600, wide = 90;
    for (let i = 0; i < n; i++) {
      const r = summit.img(ART + 'ray.png', 'hb-ray', group);
      Object.assign(r.style, { position: 'absolute', left: W / 2 - wide / 2 + 'px', top: W / 2 - len + 'px', width: wide + 'px', height: len + 'px',
        transformOrigin: '50% 100%', rotate: (360 / n) * i + 'deg', opacity: i % 2 ? '0.55' : '0.9' });
    }
  }
  // ---------------------------------------------------------------- win
  function win() {
    G.done = true;
    D.run = null;
    const lvl = D.level, movesLeft = G.moves, stars = starsFor(G.mistakes);
    const placedByPlayer = G.lv.given.filter(v => !v).length;
    const points = levelPoints({ N: G.N, placed: placedByPlayer, movesLeft, mistakes: G.mistakes, hintsUsed: G.hints });
    const earned = 5 + stars * 5 + (lvl % 10 === 0 ? 20 : 0);
    D.total += points;
    D.coins += earned;
    D.best[lvl] = Math.max(D.best[lvl] || 0, stars);
    D.level = lvl + 1;
    Save.write();
    if (vumaScore) vumaScore.levelComplete({ level: lvl, points, total: D.total });
    summit.portal.levelComplete(lvl, points);
    summit.portal.submitScore(D.total);
    summit.portal.gameplayStop();

    // the board blooms, number by number: a flower pops out of every cell and floats up
    const order = []; for (let n = 1; n <= G.N; n++) order.push(G.pos[n]);
    const step = Math.min(0.05, 1.4 / G.N);
    const fx = summit.screen('game').fx;
    order.forEach((ci, idx) => setTimeout(() => {
      G.cellEls[ci].classList.add('hb-bloom');
      FX.pop(G.cellEls[ci], 0.3, 0.35);
      const at = boardStage(ci);
      burst(ART + 'flower_big.png', fx, at.x, at.y, G.s * 1.15, { from: 0.2, to: 1, dur: 0.9, rise: G.s * 0.9 });
      if (idx % 2 === 0) burst(ART + 'lotus-star.png', fx, at.x + G.s * 0.5, at.y - G.s * 0.5, G.s * 0.7, { from: 0.2, dur: 0.5, delay: 0.15 });
      if (idx % 3 === 0) Audio.play('chain', { rate: 0.9 + idx / G.N * 0.8, vol: 0.7 });
    }, idx * step * 1000));
    const after = order.length * step * 1000 + 450;
    setTimeout(() => {
      const voice = stars === 3 ? ['v_genius', 'v_omg', 'v_100', 'v_aplus'] : stars === 2 ? ['v_double', 'v_thumbs', 'v_congrats'] : ['v_thumbs', 'v_congrats'];
      Audio.duck(3);
      Audio.play(voice[Math.floor(Math.random() * voice.length)]);
    }, after);
    setTimeout(() => openWin({ stars, points, earned, movesLeft }), after + 500);
  }

  function openWin({ stars, points, earned, movesLeft }) {
    const title = stars === 3 ? 'PERFECT BLOOM!' : stars === 2 ? 'BLOOMED!' : 'SOLVED!';
    const statLine = (G.mistakes === 0 ? 'No mistakes' : `${G.mistakes} mistake${G.mistakes === 1 ? '' : 's'}`) + `  ·  ${movesLeft} move${movesLeft === 1 ? '' : 's'} left`;
    const p = summit.popup('win', { winTitle: title, points, earned, statLine }, {
      calls: {
        next: pp => { pp.close(); startLevel(true); },
        home: pp => { pp.close(); G.left = true; summit.go('menu'); },
      },
    });
    // light: a turning sunburst of rays and the lotus glow behind the trophy
    const rays = p.find('rays'), glow = p.find('glow');
    buildRays(rays);
    LT.set(rays, { scale: 0.5 }); LT.alpha(rays, 1, 0.5).setDelay(0.15); LT.scale(rays, 1, 0.9).setEaseOutBack().setDelay(0.15);
    LT.rotateZ(rays, 360, 40).setRepeat(-1);
    LT.alpha(glow, 1, 0.4).setDelay(0.25); LT.scale(glow, 1.1, 1.5).setEaseInOutSine().setLoopPingPong().setDelay(0.4);
    // the trophy drops in, the ribbon stretches open, the leafy flowers swing in
    const trophy = p.find('trophy'), ribbon = p.find('ribbon'), title_ = p.find('title');
    LT.set(trophy, { scale: 0, y: -60 }); LT.scale(trophy, 1, 0.8).setEaseOutElastic().setDelay(0.2); LT.moveY(trophy, 0, 0.5).setEaseOutBack().setDelay(0.2);
    setTimeout(() => { const at = summit.stagePos(trophy); FX.sparkles(summit.fxTop, at.x, at.y - 40, 14, 200, 1.6); Audio.play('collect'); }, 450);
    LT.set(ribbon, { scale: 0.2 }); LT.scale(ribbon, 1, 0.55).setEaseOutBack().setDelay(0.3);
    LT.set(title_, { scale: 0 }); LT.scale(title_, 1, 0.5).setEaseOutBack().setDelay(0.5);
    ['leafL', 'leafR'].forEach((id, i) => { const l = p.find(id); LT.set(l, { scale: 0 }); LT.scale(l, 1, 0.6).setEaseOutBack().setDelay(0.55 + i * 0.08); });
    // one flower per star earned
    ['f1', 'f2', 'f3'].forEach((id, i) => {
      const f = p.find(id);
      if (i >= stars) { f.style.filter = 'grayscale(1) brightness(1.25)'; f.style.opacity = '.4'; return; }
      const t = 0.75 + i * 0.3;
      LT.set(f, { scale: 0 });
      LT.scale(f, 1, 0.7).setEaseOutElastic().setDelay(t);
      setTimeout(() => {
        Audio.play('pick', { rate: 1.2 + i * 0.2 }); Audio.play('chain', { rate: 1.1 + i * 0.15 });
        const at = summit.stagePos(f);
        burst(ART + 'lotus-glow.png', summit.fxTop, at.x, at.y, 320, { from: 0.3, dur: 0.6 });
        for (let k = 0; k < 4; k++) burst(ART + 'star4.png', summit.fxTop, at.x + Math.cos(k * 1.57 + 0.6) * 95, at.y + Math.sin(k * 1.57 + 0.6) * 95, 56, { from: 0.1, dur: 0.55, delay: 0.05 * k });
        FX.sparkles(summit.fxTop, at.x, at.y, 10, 130, 1.4);
      }, t * 1000);
    });
    // applause
    setTimeout(() => Audio.play('clap'), 900 + stars * 300);
    // points count up
    const pts = p.find('pts');
    const t0 = performance.now() + 700;
    const tick = () => { const k = Math.max(0, Math.min(1, (performance.now() - t0) / 1000)); pts.textContent = `+${Math.round(points * (1 - Math.pow(1 - k, 3)))} POINTS`; if (k < 1 && !p.closed) requestAnimationFrame(tick); };
    tick();
    flowerShower(stars === 3 ? 40 : stars === 2 ? 28 : 18);
    // coins fly to the purse (they are already saved in win(); this is the show)
    setTimeout(() => {
      Audio.play('gift');
      summit.fly('assets/ui/coin.png', p.find('earnCoin'), summit.screen('game').find('coinIcon'), 6, {
        size: 80, onLand: () => Audio.play('pick', { rate: 1.5, vol: 0.5 }),
        onDone: () => FX.pop(summit.screen('game').find('coinPill'), 0.2),
      });
    }, 1900);
  }

  // ---------------------------------------------------------------- out of moves, lives
  function outOfMoves() {
    if (!G || G.done || summit.popups.some(p => p.name === 'fail' && !p.closed)) return;
    G.busy = true;
    const useBought = lives.bought > 0;
    const failMsg = useBought
      ? `Use one of your bought lives to keep this board with +${EXTRA_MOVES} moves, or give up and start it again.`
      : `Keep this board with +${EXTRA_MOVES} moves, or give up and start it again.`;
    const p = summit.popup('fail', { failMsg }, {
      calls: {
        buyContinue: pp => {
          if (lives.bought > 0) {
            lives.state.bought--; lives.save();                 // a bought life is used up here
          } else if (!lives.buy(wallet)) {
            toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('continue'), 12); return;
          } else { lives.state.bought--; lives.save(); }       // bought and used straight away
          Audio.play('gift');
          G.moves += EXTRA_MOVES; G.busy = false;
          summit.set({ moves: G.moves }); refreshVars(); saveRun();
          pp.close();
          FX.pop(summit.screen('game').find('movesPill'), 0.3);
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
    if (useBought) { p.text('continue', `+${EXTRA_MOVES} MOVES`, 'use a bought life'); }
    heartsInto(p.find('failHearts'), 100, true);
  }

  function openNoLives() {
    summit.popup('nolives', {}, {
      calls: {
        buyAndPlay: pp => {
          if (!lives.buy(wallet)) { toast(`You need ${LIFE_COST} coins`); FX.shake(pp.find('buy'), 12); return; }
          Audio.play('gift'); refreshVars();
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
          Audio.play('gift'); refreshVars();
          const at = summit.stagePos(pp.find('icon')); FX.sparkles(summit.fxTop, at.x, at.y, 12, 140, 1.4); FX.pop(pp.find('icon'), 0.3);
          toast('Life bought!');
        },
      },
    });
  }

  function openHowTo() {
    const p = summit.popup('howto');
    // a tiny 1-2-3 chain
    const host = p.find('demo'), s = 66, cs = [[110, 170], [110 + SQ3 * s, 170], [110 + SQ3 * s * 1.5, 170 - 1.5 * s]];
    cs.forEach(([x, y], i) => {
      const e = summit.el('div', 'hb-cell hb-placed', host);
      e.style.setProperty('--h', [330, 60, 140][i]);
      summit.place(e, x - SQ3 * s / 2 + 40, y - s, SQ3 * s, 2 * s);
      summit.el('div', 'hb-hex-o', e); summit.el('div', 'hb-hex-i', e);
      const n = summit.el('div', 'hb-num', e, String(i + 1)); n.style.fontSize = '56px';
      FX.popIn(e, 0.2 + i * 0.25, 0.4);
    });
  }

  // ---------------------------------------------------------------- buttons
  summit.handle({
    play() { Audio.unlock(); startLevel(false); },
    openShop,
    howTo: openHowTo,
    hint: useHint,
    pause() {
      if (!G || G.done) return;
      summit.popup('pause', {}, { calls: { pauseHome: pp => { pp.close(); saveRun(); G.left = true; summit.portal.gameplayStop(); summit.go('menu'); } } });
      setIcons();
    },
    askReset() { summit.popup('confirmreset'); },
    doReset() {
      // progress restarts; coins, leaderboard points and lives stay (project.json save.keepOnReset; lives live in their own record)
      summit.closePopups();
      // reset in place: D is the same object as Save.data everywhere in this script
      const kept = {}; for (const k of Save.keep) kept[k] = D[k];
      for (const k of Object.keys(D)) delete D[k];
      Object.assign(D, Save.fresh(), kept);
      Save.write();
      if (vumaScore) vumaScore.reset();               // levels already scored on this device won't score again
      if (G) { G.left = true; G = null; }
      summit.portal.gameplayStop();
      summit.go('menu');
      refreshVars();
      toast('Game reset · back to level 1');
    },
    toggleSound() { D.sound = !D.sound; Save.write(); setIcons(); },
    toggleMusic() { D.music = !D.music; Save.write(); Audio.setMusicOn(D.music); setIcons(); },
  });

  summit.onScreen = (name, sc) => { fixPills(sc.root); refreshVars(); if (name === 'menu') setIcons(); };

  // dev console helpers (only in Play builds)
  summit.command('level', n => { D.level = Math.max(1, +n || 1); D.run = null; Save.write(); refreshVars(); return 'level ' + D.level; }, 'level <n>: jump to a level');
  summit.command('coins', n => { D.coins = +n || 0; Save.write(); refreshVars(); return D.coins; }, 'coins <n>');
  summit.command('solve', () => { if (!G) return 'no board'; G.lv.solution.forEach((v, i) => { if (!G.placed[i]) { G.placed[i] = v; G.pos[v] = i; paintCell(i); removePiece(v); } }); drawLinks(); win(); return 'solved'; }, 'solve the board');
  summit.watch('level', () => D.level);
  summit.watch('moves', () => (G ? G.moves : '-'));

  // first screen
  summit.go('menu');
  refreshVars();
  setIcons();
  idle(() => levelData(D.level));
}
