// Riddle Tiles - riddle + letter-tile word game for Vuma Games (HTML5, no engine, no ads).
// Art: the word-game UI kit (assets/kit/). Motion: Tweenline (src/juice.js). Sound: our UI SFX + Hyper Casual
// packs only (src/audio.js plays the MP3s listed in src/audio_manifest.json; nothing is synthesised).
// Lives: Vuma rules (src/vuma-lives.js).
import { levelConfig, pickRiddles, makeTiles, riddlePoints, targets, timeLimit, SCORE } from './levels.js';
import { Save } from './save.js';
import { Audio, vibrate } from './audio.js';
import { LT, pop, shake, popIn, countUp, bob, sparkles, floatText } from './juice.js';
import { LTBezierPath } from './tweenline.mjs';
import { VumaLives } from './vuma-lives.js';
import { VumaScore } from './vuma-score.js';
import { KIT, W, H, el, img, place, gameStage, popStage, stagePos, button, panel, popup, ptext, popups, anyPopup, closeAllPopups, checkRow } from './ui.js';

// Vuma score events (see src/vuma-score.js). Standalone when the Vuma launch parameters are absent.
const vuma = new VumaScore({ storeKey: 'riddletiles' });

// ---------- tuning ----------
const LIFE_COST = 50;       // coins per bought life
const LIFE_POINTS = 20;     // points taken off the total (leaderboard) per bought life
const TILE_W = 150, TILE_H = 158, TILE_GAP = 16, PER_ROW = 6;
const LOW_TIME = 5;         // seconds: ticking + faster music
const COINS_BASE = 5, COINS_PER_STAR = 5;

// ---------- portal hooks (no ads) ----------
const portal = Object.assign({ init() {}, gameplayStart() {}, gameplayStop() {}, levelStart() {}, levelComplete() {}, submitScore() {}, livesChanged() {} }, window.GamePortal || {});
const Platform = {};
for (const k of Object.keys(portal)) Platform[k] = (...a) => { try { portal[k](...a); } catch (e) { console.warn('[portal]', e); } };

// =====================================================================================================
// Screens
// =====================================================================================================
const menu = el('div', 'screen menu', gameStage);
const game = el('div', 'screen game hidden', gameStage);
const fxTop = el('div', 'fx-top', popStage);           // flying coins go above popups

// ---------- top bar (shared by menu and game) ----------
const hud = el('div', 'hud', gameStage);
const homeBtn = button(hud, { skin: 'back', x: 30, y: 40, w: 130, h: 120, cls: 'icon-btn', onTap: () => onHome() });
const livesPill = panel(hud, 'pill', 190, 48, 270, 104);
img('../ui/icon_heart.png', 'pill-icon', livesPill);
const livesNum = el('div', 'pill-num', livesPill, '3');
const livesPlus = el('div', 'pill-plus', livesPill, '+');
livesPill.addEventListener('click', () => { Audio.play('button'); livesInfo(); });
const coinsPill = panel(hud, 'pill', 620, 48, 270, 104);
img('i_coins.webp', 'pill-icon coins-icon', coinsPill);
const coinsNum = el('div', 'pill-num', coinsPill, '0');
const settingsBtn = button(hud, { skin: 'menu', x: 920, y: 40, w: 130, h: 120, cls: 'icon-btn', onTap: () => openSettings() });

let coinsShown = null;   // while coins fly, the wallet shows the old amount
function refreshHud() {
  livesNum.textContent = lives.total;
  coinsNum.textContent = coinsShown ?? Save.data.coins;
  livesPill.classList.toggle('empty', lives.total === 0);
  menuPoints.textContent = Save.data.total;
  menuLevel.textContent = Save.data.level;
  playBtn.setText('PLAY', `Level ${Save.data.level}`);
  menuNote.textContent = lives.bought > 0 ? `${lives.free} free + ${lives.bought} bought lives` : `${lives.free} of ${lives.maxFree} free lives left today`;
}

// ---------- menu ----------
img('bg_menu.webp', 'screen-bg', menu);
const logo = img('logo.webp', 'logo', menu);
place(logo, 60, 220, 960, 444);
const mascot = img('m_smile.webp', 'menu-mascot', menu);
place(mascot, 400, 700, 280, 310);
const stats = panel(menu, 'stats', 140, 1060, 800, 190);
el('div', 'stat-label', stats, 'POINTS').style.left = '60px';
const menuPoints = el('div', 'stat-value', stats, '0'); menuPoints.style.left = '60px';
el('div', 'stat-label', stats, 'LEVEL').style.left = '470px';
const menuLevel = el('div', 'stat-value', stats, '1'); menuLevel.style.left = '470px';
const playBtn = button(menu, { skin: 'green', text: 'PLAY', sub: 'Level 1', x: 140, y: 1320, w: 800, h: 190, cls: 'big', onTap: () => play() });
const menuNote = el('div', 'menu-note', menu, '');
const howBtn = button(menu, { skin: 'blue', text: 'HOW TO PLAY', x: 240, y: 1640, w: 600, h: 140, onTap: () => howTo() });

// ---------- game ----------
img('bg_game.webp', 'screen-bg', game);
const lvlBadge = img('i_orange_circle.webp', 'lvl-badge', game);
place(lvlBadge, 30, 190, 140, 144);
const lvlNum = el('div', 'lvl-num', game, '1');
place(lvlNum, 30, 190, 140, 136);
const scorePanel = panel(game, 'scorebar', 190, 200, 600, 120);
const barTrack = el('div', 'track', scorePanel);
const barFill = el('div', 'fill', barTrack);
const barGoal = el('div', 'goal', barTrack);
const scoreText = el('div', 'score-text', scorePanel);
const scoreNum = el('b', '', scoreText, '0'); el('span', '', scoreText, ' / ');
const targetNum = el('span', '', scoreText, '0');
const timerPanel = panel(game, 'timer', 810, 200, 240, 120);
img('../ui/icon_clock.png', 'timer-icon', timerPanel);
const timerNum = el('div', 'timer-num', timerPanel, '0');

const card = place(el('div', 'card', game), 40, 380, 1000, 470);
const cardTitle = el('div', 'card-title', card, 'RIDDLE 1/5');
const cardText = el('div', 'card-text', card, '');
const slotsEl = el('div', 'slots', game);
const rackEl = el('div', 'rack', game);
const tilesEl = el('div', 'tiles', game);
const fx = el('div', 'fx', game);
const revealBtn = button(game, { skin: 'blue', text: 'LETTER', sub: `-${SCORE.revealCost} pts`, x: 30, y: 1700, w: 330, h: 170, onTap: () => hintReveal(), sound: null });
const removeBtn = button(game, { skin: 'yellow', text: 'EXTRAS', sub: `-${SCORE.removeCost} pts`, x: 375, y: 1700, w: 330, h: 170, onTap: () => hintRemove(), sound: null });
const clearBtn = button(game, { skin: 'red', text: 'CLEAR', sub: 'free', x: 720, y: 1700, w: 330, h: 170, onTap: () => clearPlaced() });

function showScreen(which) {
  menu.classList.toggle('hidden', which !== 'menu');
  game.classList.toggle('hidden', which !== 'game');
  homeBtn.classList.toggle('hidden', which !== 'game');
  document.body.classList.toggle('in-game', which === 'game');
}

// ---------- lives (Vuma rules) - created after the UI it updates ----------
const lives = new VumaLives({
  game: 'riddletiles', lifeCost: LIFE_COST, pointCost: LIFE_POINTS,
  onChange: st => { refreshHud(); Platform.livesChanged(st); },
});
const wallet = {
  coins: () => Save.data.coins,
  spendCoins: n => { Save.data.coins -= n; Save.write(); refreshHud(); },
  losePoints: n => { vuma.penalty(n); Save.data.total = Math.max(0, Save.data.total - n); Save.write(); refreshHud(); Platform.submitScore(Save.data.total); },
};

// =====================================================================================================
// State
// =====================================================================================================
const S = {
  mode: 'menu',                                 // menu | intro | play | done
  cfg: null, riddles: [], idx: 0, tg: null,
  score: 0, shown: 0,
  answer: '', slots: [], tiles: [],
  wrong: 0, usedHint: false, removed: false, busy: false,
  timeLeft: 0, limit: 0, timerOn: false, lastTick: 0, lowWarned: false, timeOutPlayed: false,
  perfect: 0, run: 0,
};

const letterSrc = (c, color) => `${KIT}letters/${color}_${c}.webp`;
function tileLook(t, color) { t.color = color; t.el.style.backgroundImage = `url(${letterSrc(t.c, color)})`; }

// =====================================================================================================
// Menu flow
// =====================================================================================================
function showMenu() {
  stopTimer();
  S.run++;
  closeAllPopups();
  S.mode = 'menu';
  showScreen('menu');
  refreshHud();
  LT.cancel(logo); LT.set(logo, { scale: 0.3, alpha: 0 });
  LT.alpha(logo, 1, 0.2);
  LT.scale(logo, 1, 0.7).setEaseOutElastic();
  LT.cancel(mascot); LT.set(mascot, { scale: 0, y: 0 });
  LT.scale(mascot, 1, 0.5).setEaseOutBack().setDelay(0.25).setOnComplete(() => bob(mascot, 14, 1.6));
  [stats, playBtn, menuNote, howBtn].forEach((e, i) => {
    LT.cancel(e); LT.set(e, { alpha: 0, y: 60 });
    LT.alpha(e, 1, 0.3).setDelay(0.3 + i * 0.08);
    LT.moveY(e, 0, 0.45).setEaseOutBack().setDelay(0.3 + i * 0.08);
  });
  Audio.music('menu'); Audio.setMusicRate(1);
}
mascot.addEventListener('click', () => { Audio.play('voiceCool'); LT.cancel(mascot); pop(mascot, 0.2, 0.5); setTimeout(() => bob(mascot, 14, 1.6), 520); });

function play() {
  if (!lives.canPlay) return showLockout();
  if (!Save.data.howToSeen) {
    Save.data.howToSeen = true; Save.write();
    howTo(() => startLevel(Save.data.level));
    return;
  }
  startLevel(Save.data.level);
}

function howTo(after) {
  const lines = [
    'Read the riddle. Each box is one letter of the answer.',
    'Tap letters to fill the boxes. Tap a placed letter to take it back.',
    'Wrong answers cost points, and more each time.',
    'Hints cost points. Fast, hint-free answers earn bonus points.',
    'Reach the target score to pass. Miss it and you lose a life.',
  ];
  popup({ mascot: 'smile', title: 'HOW TO PLAY', h: 1160, onClose: after, build: (box, p) => {
    lines.forEach((s, i) => {
      const row = el('div', 'how-row', box);
      row.style.top = (265 + i * 128) + 'px';
      const n = el('div', 'how-num', row, String(i + 1));
      n.style.backgroundImage = `url(${letterSrc('ABCDE'[i], ['green', 'orange', 'black', 'green', 'orange'][i])})`;
      n.textContent = '';
      el('div', 'how-text', row, s);
      LT.set(row, { alpha: 0, x: 60 }); LT.alpha(row, 1, 0.25).setDelay(0.3 + i * 0.09); LT.moveX(row, 0, 0.4).setEaseOutCubic().setDelay(0.3 + i * 0.09);
    });
    button(box, { skin: 'green', text: 'GOT IT', x: 170, y: 1160 - 230, w: 500, h: 150, onTap: () => p.close() });
  } });
}

// =====================================================================================================
// Level flow
// =====================================================================================================
function startLevel(n) {
  closeAllPopups();
  S.run++;
  S.cfg = levelConfig(n);
  S.riddles = pickRiddles(S.cfg, Save.data.seen);
  if (Save.data.seen.length > 120) Save.data.seen.splice(0, Save.data.seen.length - 120);
  Save.write();
  S.tg = targets(S.cfg, S.riddles);
  S.idx = 0; S.score = 0; S.shown = 0; S.perfect = 0;
  S.mode = 'intro';
  clearBoard();
  showScreen('game');
  cardTitle.textContent = `RIDDLE 1/${S.riddles.length}`;
  cardText.textContent = '';
  lvlNum.textContent = n;
  targetNum.textContent = S.tg.target;
  setScore(0, true);
  timerNum.textContent = timeLimit(S.cfg, S.riddles[0].a.length);
  timerPanel.classList.remove('low', 'out');
  setHintState();
  const t0 = timeLimit(S.cfg, S.cfg.minLen), t1 = timeLimit(S.cfg, S.cfg.maxLen);
  popup({ mascot: 'smile', title: `LEVEL ${n}`, h: 820, build: (box, p) => {
    const rows = [[`${S.riddles.length} riddles`, 'green'], [`Target ${S.tg.target} points`, 'orange'], [t0 === t1 ? `${t0} seconds each` : `${t0}–${t1} seconds each`, 'black']];
    rows.forEach(([s, col], i) => {
      const r = el('div', 'intro-row', box);
      r.style.top = (280 + i * 115) + 'px';
      const dot = el('div', 'intro-dot', r); dot.style.backgroundImage = `url(${letterSrc('RTS'[i], col)})`;
      el('div', '', r, s);
      LT.set(r, { alpha: 0, x: 50 }); LT.alpha(r, 1, 0.2).setDelay(0.3 + i * 0.12); LT.moveX(r, 0, 0.35).setEaseOutBack().setDelay(0.3 + i * 0.12);
    });
    const go = button(box, { skin: 'green', text: 'GO!', x: 200, y: 820 - 220, w: 440, h: 150, cls: 'big', onTap: () => { p.close(); goPlay(); } });
    LT.set(go, { scale: 0 }); LT.scale(go, 1, 0.45).setEaseOutBack().setDelay(0.6);
  } });
  Audio.music('game'); Audio.setMusicRate(1);
  Platform.levelStart(n); Platform.gameplayStart();
}

function goPlay() {
  if (S.mode !== 'intro') return;
  S.mode = 'play';
  Audio.play('go');
  startRiddle(0);
}

function startRiddle(i) {
  S.idx = i;
  const r = S.riddles[i];
  S.answer = r.a; S.wrong = 0; S.usedHint = false; S.removed = false; S.busy = true;
  S.limit = timeLimit(S.cfg, r.a.length); S.timeLeft = S.limit; S.lowWarned = false; S.timeOutPlayed = false;
  timerNum.textContent = S.limit; timerPanel.classList.remove('low', 'out');
  Audio.setMusicRate(1);
  cardTitle.textContent = `RIDDLE ${i + 1}/${S.riddles.length}`;
  cardText.textContent = r.q;
  setHintState();
  LT.cancel(card); LT.set(card, { x: 1100, rotation: 6 });
  LT.moveX(card, 0, 0.5).setEaseOutBack();
  LT.rotateZ(card, 0, 0.5).setEaseOutBack();
  buildSlots(r.a.length);
  buildTiles(makeTiles(r.a, S.cfg.extras));
  Audio.play('deal');
  const run = S.run;
  setTimeout(() => { if (run !== S.run) return; S.busy = false; startTimer(); }, 450);
}

function clearBoard() {
  S.tiles.forEach(t => t.el.remove());
  slotsEl.innerHTML = ''; rackEl.innerHTML = ''; tilesEl.innerHTML = ''; fx.innerHTML = '';
  S.slots = []; S.tiles = [];
}

function buildSlots(len) {
  slotsEl.innerHTML = ''; S.slots = [];
  const gap = len > 8 ? 8 : 12;
  const w = Math.min(140, Math.floor((1010 - (len - 1) * gap) / len)), h = Math.round(w * TILE_H / TILE_W);
  const total = len * w + (len - 1) * gap, x0 = (W - total) / 2, y = 900 + (160 - h) / 2;
  for (let i = 0; i < len; i++) {
    const s = place(el('div', 'slot', slotsEl), x0 + i * (w + gap), y, w, h);
    S.slots.push({ el: s, x: x0 + i * (w + gap), y, w, h, tile: null, locked: false });
    popIn(s, 0.03 * i, 0.35);
  }
}

function buildTiles(list) {
  rackEl.innerHTML = ''; tilesEl.innerHTML = ''; S.tiles = [];
  const rows = Math.ceil(list.length / PER_ROW), per = Math.ceil(list.length / rows);
  list.forEach((t, i) => {
    const row = Math.floor(i / per), col = i % per;
    const inRow = Math.min(per, list.length - row * per);
    const rowW = inRow * TILE_W + (inRow - 1) * TILE_GAP;
    const hx = (W - rowW) / 2 + col * (TILE_W + TILE_GAP);
    const hy = 1110 + row * (TILE_H + TILE_GAP) + (3 - rows) * (TILE_H + TILE_GAP) / 2;
    const sock = place(el('div', 'socket', rackEl), hx, hy + 8, TILE_W, TILE_H - 8);
    const e = el('div', 'tile', tilesEl);
    const tile = { el: e, sock, c: t.c, extra: t.extra, hx, hy, slot: -1, gone: false, locked: false };
    tileLook(tile, 'grey');
    LT.set(e, { x: hx, y: hy, scale: 0 });
    LT.scale(e, 1, 0.4).setEaseOutBack().setDelay(0.15 + i * 0.035);
    e.addEventListener('pointerdown', ev => { ev.preventDefault(); Audio.unlock(); tapTile(tile); });
    S.tiles.push(tile);
  });
}

// ---------- tile moves ----------
function moveTile(t, x, y, k, dur = 0.24, arc = 70) {
  LT.cancel(t.el);
  const from = t.pos || { x: t.hx, y: t.hy };
  const path = new LTBezierPath([from, { x, y: y - arc }, { x: from.x, y: from.y - arc }, { x, y }]);
  LT.move(t.el, path, dur).setEaseOutQuad();
  LT.scale(t.el, k, dur).setEaseOutQuad();
  t.pos = { x, y };
}

function placeTile(t, i, opts = {}) {
  const s = S.slots[i];
  s.tile = t; t.slot = i;
  const k = s.w / TILE_W;
  const x = s.x + s.w / 2 - TILE_W / 2, y = s.y + s.h / 2 - TILE_H / 2;   // scaled about the centre
  t.el.classList.add('placed');
  if (!t.locked) tileLook(t, 'orange');
  moveTile(t, x, y, k, opts.dur || 0.22);
  setTimeout(() => pop(s.el, 0.12, 0.3), (opts.dur || 0.22) * 1000);
}

function returnTile(t, quiet) {
  if (t.slot >= 0) { S.slots[t.slot].tile = null; t.slot = -1; }
  t.el.classList.remove('placed');
  tileLook(t, 'grey');
  moveTile(t, t.hx, t.hy, 1, 0.26, 40);
  if (!quiet) Audio.play('unplace', { rate: 0.95 + Math.random() * 0.1 });
}

function tapTile(t) {
  if (S.mode !== 'play' || S.busy || t.gone || anyPopup()) return;
  if (t.locked) { shake(t.el, 6, 0.3); Audio.play('denied', { vol: 0.5 }); return; }
  if (t.slot >= 0) { returnTile(t); vibrate(8); return; }
  const i = S.slots.findIndex(s => !s.tile);
  if (i < 0) return;
  placeTile(t, i);
  Audio.play('place', { rate: 0.9 + 0.05 * i });
  vibrate(10);
  if (S.slots.every(s => s.tile)) { S.busy = true; setTimeout(check, 320); }
}

function clearPlaced() {
  if (S.mode !== 'play' || S.busy) return;
  const placed = S.tiles.filter(t => t.slot >= 0 && !t.locked);
  if (!placed.length) { Audio.play('denied', { vol: 0.5 }); return; }
  placed.forEach((t, k) => setTimeout(() => returnTile(t, k > 0), k * 40));
}

// ---------- answer check ----------
function check() {
  const word = S.slots.map(s => s.tile.c).join('');
  if (word === S.answer) return solved();
  // wrong: the slots clear and it costs points (more each time)
  S.wrong++;
  const pen = SCORE.wrongStep * S.wrong;
  setScore(S.score - pen);
  Audio.play('wrong'); vibrate([30, 40, 30]);
  S.tiles.forEach(t => { if (t.slot >= 0 && !t.locked) tileLook(t, 'black'); });
  shake(slotsEl, 18, 0.45);
  floatText(fx, W / 2, S.slots[0].y - 20, `-${pen}`, 'minus');
  S.perfect = 0;
  const run = S.run;
  setTimeout(() => {
    if (run !== S.run) return;
    S.tiles.filter(t => t.slot >= 0 && !t.locked).forEach((t, k) => setTimeout(() => returnTile(t, true), k * 35));
    Audio.play('unplace');
    setTimeout(() => { S.busy = false; }, 300);
  }, 560);
}

function solved() {
  stopTimer();
  const run = S.run;
  const pts = riddlePoints(S.answer.length, S.usedHint, S.timeLeft);
  const clean = !S.usedHint && S.wrong === 0;
  S.perfect = clean ? S.perfect + 1 : 0;
  Audio.play('correct');
  // letters turn green and hop one after another, with rising chimes
  S.slots.forEach((s, i) => {
    setTimeout(() => {
      if (run !== S.run) return;
      tileLook(s.tile, 'green');
      const p = s.tile.pos;
      LT.cancel(s.tile.el);
      LT.moveY(s.tile.el, p.y - 34, 0.16).setEaseOutQuad().setOnComplete(() => LT.moveY(s.tile.el, p.y, 0.2).setEaseOutBounce());
      Audio.play('letter', { rate: 1 + i * 0.07, vol: 0.7 });
      sparkles(fx, s.x + s.w / 2, s.y + s.h / 2, 4, 60);
    }, 70 * i);
  });
  const wave = 70 * S.slots.length;
  setTimeout(() => {
    if (run !== S.run) return;
    setScore(S.score + pts.total);
    floatText(fx, W / 2, 860, `+${pts.total}`, 'plus big');
    const chips = [];
    if (pts.noHint) chips.push(`No hints +${pts.noHint}`);
    if (pts.time) chips.push(`Speed +${pts.time}`);
    chips.forEach((c, k) => setTimeout(() => floatText(fx, W / 2, 1000 + k * 70, c, 'plus chip'), 150 + k * 140));
    if (clean && pts.time > 0) {
      Audio.play(S.perfect >= 3 ? 'voiceWow' : S.perfect === 2 ? 'voiceCool' : 'combo', { delay: 0.15 });
      if (S.perfect >= 2) Audio.duck(1.2);
    }
    pop(scorePanel, 0.08, 0.4);
  }, wave + 80);
  setTimeout(() => {
    if (run !== S.run) return;
    S.tiles.forEach((t, k) => { LT.cancel(t.el); LT.scale(t.el, 0, 0.22).setEaseInBack().setDelay(k * 0.015); });
    S.slots.forEach(s => { LT.cancel(s.el); LT.scale(s.el, 0, 0.2).setEaseInBack(); });
    LT.moveX(card, -1100, 0.35).setEaseInBack();
    setTimeout(() => {
      if (run !== S.run) return;
      S.tiles.forEach(t => t.el.remove());
      if (S.idx + 1 < S.riddles.length) startRiddle(S.idx + 1);
      else endLevel();
    }, 380);
  }, wave + 1100);
}

// ---------- hints (cost points) ----------
function setHintState() { removeBtn.classList.toggle('off', S.removed); }

function hintReveal() {
  if (S.mode !== 'play' || S.busy) return;
  const i = S.slots.findIndex((s, k) => !s.locked && !(s.tile && s.tile.c === S.answer[k]));
  if (i < 0) { Audio.play('denied'); return; }
  S.busy = true;
  S.usedHint = true;
  setScore(S.score - SCORE.revealCost);
  floatText(fx, 195, 1680, `-${SCORE.revealCost}`, 'minus');
  const want = S.answer[i], s = S.slots[i];
  if (s.tile) returnTile(s.tile, true);
  const t = S.tiles.find(x => !x.gone && !x.locked && x.c === want && x.slot < 0)
         || S.tiles.find(x => !x.gone && !x.locked && x.c === want);
  if (t.slot >= 0) returnTile(t, true);
  setTimeout(() => {
    t.locked = true; s.locked = true;
    tileLook(t, 'green');
    placeTile(t, i, { dur: 0.4 });
    s.el.classList.add('locked');
    Audio.play('reveal');
    setTimeout(() => {
      sparkles(fx, s.x + s.w / 2, s.y + s.h / 2, 10, 90);
      S.busy = false;
      if (S.slots.every(x => x.tile)) { S.busy = true; setTimeout(check, 250); }
    }, 420);
  }, 120);
}

function hintRemove() {
  if (S.mode !== 'play' || S.busy) return;
  if (S.removed) { Audio.play('denied'); return; }
  S.removed = true; S.usedHint = true;
  setHintState();
  setScore(S.score - SCORE.removeCost);
  floatText(fx, W / 2, 1680, `-${SCORE.removeCost}`, 'minus');
  Audio.play('poof');
  S.tiles.filter(t => t.extra && !t.gone).forEach((t, k) => {
    t.gone = true;
    if (t.slot >= 0) { S.slots[t.slot].tile = null; t.slot = -1; }
    setTimeout(() => {
      const p = t.pos || { x: t.hx, y: t.hy };
      sparkles(fx, p.x + TILE_W / 2, p.y + TILE_H / 2, 6, 70);
      LT.cancel(t.el);
      LT.rotateZ(t.el, 90, 0.3);
      LT.scale(t.el, 0, 0.3).setEaseInBack().setOnComplete(() => { t.el.style.display = 'none'; });
      LT.cancel(t.sock); LT.scale(t.sock, 0, 0.3).setEaseInBack();
    }, k * 60);
  });
}

// ---------- score ----------
function setScore(v, instant) {
  const from = S.shown;
  S.score = v;
  const tgt = S.tg ? S.tg.target : 1, top = S.tg ? Math.max(S.tg.max, tgt) : 1;
  barGoal.style.left = (tgt / top * 100) + '%';
  const paint = n => {
    S.shown = n;
    scoreNum.textContent = Math.round(n);
    barFill.style.width = Math.max(0, Math.min(1, n / top)) * 100 + '%';
    scorePanel.classList.toggle('reached', n >= tgt);
    scorePanel.classList.toggle('neg', n < 0);
  };
  if (instant) return paint(v);
  LT.value(from, v, 0.5).setEaseOutCubic().setOnUpdate(paint);
}

// ---------- timer (bonus only: running out of time just loses the speed bonus) ----------
let raf = 0;
function startTimer() { S.timerOn = true; S.lastTick = performance.now(); cancelAnimationFrame(raf); raf = requestAnimationFrame(tick); }
function stopTimer() { S.timerOn = false; cancelAnimationFrame(raf); }
function tick(now) {
  if (!S.timerOn) return;
  const dt = Math.min(0.1, (now - S.lastTick) / 1000); S.lastTick = now;
  if (!anyPopup() && !document.hidden && S.timeLeft > 0) {
    const before = Math.ceil(S.timeLeft);
    S.timeLeft = Math.max(0, S.timeLeft - dt);
    const sec = Math.ceil(S.timeLeft);
    if (sec !== before) {
      timerNum.textContent = sec;
      if (sec <= LOW_TIME && sec > 0) {
        timerPanel.classList.add('low');
        pop(timerPanel, 0.12, 0.3);
        Audio.play('tick', { rate: 1 + (LOW_TIME - sec) * 0.06 });
        if (!S.lowWarned) { S.lowWarned = true; Audio.setMusicRate(1.08); }
      }
      if (sec === 0 && !S.timeOutPlayed) {
        S.timeOutPlayed = true;
        timerPanel.classList.remove('low'); timerPanel.classList.add('out');
        Audio.play('timeup'); Audio.setMusicRate(1);
        shake(timerPanel, 10, 0.4);
        floatText(fx, 900, 360, 'No speed bonus', 'minus chip');
      }
    }
  }
  raf = requestAnimationFrame(tick);
}

// =====================================================================================================
// Level end, lives
// =====================================================================================================
function endLevel() {
  stopTimer();
  S.mode = 'done';
  Platform.gameplayStop();
  if (S.score >= S.tg.target) win(); else fail();
}

function win() {
  const n = S.cfg.n;
  const stars = S.score >= S.tg.three ? 3 : S.score >= S.tg.two ? 2 : 1;
  const coins = COINS_BASE + COINS_PER_STAR * stars;
  coinsShown = Save.data.coins;                  // the wallet catches up when the coins land
  Save.data.total += S.score;
  Save.data.best = Math.max(Save.data.best, S.score);
  Save.data.level = n + 1;
  Save.data.highestLevel = Math.max(Save.data.highestLevel, n + 1);
  Save.data.coins += coins;
  Save.write();
  Platform.levelComplete(n, S.score); Platform.submitScore(Save.data.total);
  vuma.levelComplete({ level: n, points: S.score, total: Save.data.total });   // Vuma leaderboard
  Audio.play('win'); Audio.duck(2.5);
  refreshHud();
  popup({ mascot: 'laugh', title: `LEVEL ${n} CLEAR!`, h: 1000, build: (box, p) => {
    const starRow = el('div', 'star-row', box);
    for (let i = 1; i <= 3; i++) {
      const st = img('../ui/icon_star.png', 'star', starRow);
      LT.set(st, { scale: 0, rotation: -40 });
      if (i <= stars) setTimeout(() => {
        LT.scale(st, 1, 0.45).setEaseOutBack().setOvershoot(2);
        LT.rotateZ(st, 0, 0.45).setEaseOutBack();
        Audio.play('letter', { rate: 1 + i * 0.15 });
        const q = stagePos(st); sparkles(fxTop, q.x, q.y, 10, 120);
      }, 450 + i * 280);
      else { st.classList.add('dull'); LT.scale(st, 0.85, 0.3).setDelay(0.4 + i * 0.28); }
    }
    const sc = ptext(box, '0', 470, 'big-num');
    ptext(box, `Target ${S.tg.target}`, 590, 'small');
    const rw = panel(box, 'rewards', 110, 660, 620, 130);
    img('i_coins.webp', 'rw-icon', rw); el('div', 'rw-num', rw, `+${coins}`);
    img('../ui/icon_star.png', 'rw-icon', rw); el('div', 'rw-num', rw, `+${S.score} pts`);
    setTimeout(() => countUp(sc, 0, S.score, 0.8), 400);
    if (stars === 3) setTimeout(() => Audio.play('voiceWow2'), 1500);
    setTimeout(() => flyCoins(rw.querySelector('.rw-icon'), coinsPill.querySelector('.pill-icon'), Math.min(10, coins),
      () => Audio.play('coin', { rate: 0.95 + Math.random() * 0.2 }),
      () => { coinsShown = null; refreshHud(); Audio.play('coinBig'); pop(coinsPill, 0.15, 0.4); }), 1500);
    button(box, { skin: 'continue', x: 145, y: 1000 - 230, w: 550, h: 158, onTap: () => {
      coinsShown = null; refreshHud(); p.close();
      if (lives.canPlay) startLevel(Save.data.level); else { showMenu(); showLockout(); }
    } });
  } });
}

function fail() {
  const left = lives.lose();
  Audio.play('voiceFail'); Audio.duck(1.5);
  const gap = S.tg.target - S.score;
  popup({ mascot: 'cry', title: 'SO CLOSE!', h: 1060, build: (box, p) => {
    ptext(box, `You scored ${S.score} of ${S.tg.target}, ${gap} short.`, 270);
    ptext(box, left ? `You lost a life. Lives left: ${left}.` : 'You lost a life. No lives left today.', 370, 'warn');
    button(box, { skin: 'yellow', text: 'EXTRA RIDDLE', sub: `${LIFE_COST} coins · -${LIFE_POINTS} pts`, x: 120, y: 480, w: 600, h: 170, onTap: () => buyExtraRiddle(p), sound: null });
    button(box, { skin: 'tryagain', x: 120, y: 680, w: 600, h: 172, onTap: () => { if (lives.canPlay) startLevel(S.cfg.n); else { p.close(); showLockout(); } } });
    button(box, { skin: 'blue', text: 'MENU', x: 270, y: 870, w: 300, h: 110, onTap: () => showMenu() });
  } });
}

const stuck = () => S.mode === 'done' && S.tg && S.score < S.tg.target;   // on a failed level

/** Buy a life to keep going with one more riddle (costs coins and leaderboard points). */
function buyExtraRiddle(p) {
  if (!stuck() || !buyLife()) return;
  continueWithExtraRiddle();
}
function continueWithExtraRiddle() {
  closeAllPopups();
  const cfg = S.cfg;
  const extra = pickRiddles({ ...cfg, riddles: 1, minLen: cfg.maxLen, maxLen: cfg.maxLen }, Save.data.seen)[0];
  Save.write();
  S.riddles.push(extra);           // the target stays the same: the extra riddle is the chance to reach it
  S.mode = 'play';
  Platform.gameplayStart();
  Audio.play('go');
  startRiddle(S.riddles.length - 1);
}

function buyLife() {
  if (!lives.buy(wallet)) {
    Audio.play('denied');
    notice('NOT ENOUGH COINS', `You need ${LIFE_COST - Save.data.coins} more coins. Pass levels to earn coins.`);
    return false;
  }
  Audio.play('coinBig');
  refreshHud(); pop(livesPill, 0.2, 0.4);
  return true;
}

function livesPopup(locked) {
  const p = popup({ mascot: locked ? 'shock' : 'smile', title: locked ? 'OUT OF LIVES' : 'LIVES', h: 960, close: true, build: (box, p) => {
    const big = panel(box, 'lives-big', 270, 250, 300, 150);
    img('../ui/icon_heart.png', 'lb-icon', big); el('div', 'lb-num', big, String(lives.total));
    ptext(box, locked ? `You've used today's ${lives.maxFree} free lives. Come back tomorrow, or buy a life with coins.`
                      : `${lives.maxFree} free lives every day${lives.bought ? `, plus ${lives.bought} bought` : ''}. Miss a level's target and you lose one.`, 430);
    p.timer = ptext(box, '', 600, 'small');
    button(box, { skin: 'yellow', text: `BUY A LIFE · ${LIFE_COST}`, sub: `-${LIFE_POINTS} points`, x: 120, y: 960 - 250, w: 600, h: 170, sound: null, onTap: () => {
      if (!buyLife()) return;
      p.close();
      if (stuck()) continueWithExtraRiddle();     // bought while stuck on a failed level: carry on
    } });
  } });
  const fmt = ms => { const s = Math.ceil(ms / 1000), h = Math.floor(s / 3600), m = Math.floor(s % 3600 / 60); return `Free lives in ${h}:${String(m).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`; };
  const tickT = () => {
    if (p.closed) return clearInterval(iv);
    if (locked && lives.canPlay && !stuck()) { p.close(); refreshHud(); return; }   // midnight passed
    p.timer.textContent = fmt(lives.msUntilReset());
  };
  const iv = setInterval(tickT, 1000); tickT();
  return p;
}
const showLockout = () => livesPopup(true);
const livesInfo = () => livesPopup(lives.total === 0);

function notice(title, text) {
  popup({ mascot: 'shock', title, h: 640, build: (box, p) => {
    ptext(box, text, 270);
    button(box, { skin: 'green', text: 'OK', x: 220, y: 640 - 220, w: 400, h: 140, onTap: () => p.close() });
  } });
}

function confirm(title, text, yes, onYes, no = 'CANCEL') {
  popup({ mascot: 'shock', title, h: 700, build: (box, p) => {
    ptext(box, text, 270);
    button(box, { skin: 'green', text: no, x: 60, y: 700 - 230, w: 340, h: 140, onTap: () => p.close() });
    button(box, { skin: 'red', text: yes, x: 440, y: 700 - 230, w: 340, h: 140, onTap: () => { p.close(); onYes(); } });
  } });
}

function onHome() {
  if (S.mode === 'play') confirm('LEAVE LEVEL?', 'Leaving now counts as a failed level and costs a life.', 'LEAVE', () => { lives.lose(); Platform.gameplayStop(); showMenu(); }, 'STAY');
  else showMenu();
}

function openSettings() {
  popup({ title: 'SETTINGS', h: 900, close: true, build: (box, p) => {
    checkRow(box, 'Sound', 200, Save.data.sound, v => { Save.data.sound = v; Save.write(); if (v) Audio.play('button'); });
    checkRow(box, 'Music', 350, Save.data.music, v => { Save.data.music = v; Save.write(); Audio.setMusicOn(v); });
    checkRow(box, 'Vibration', 500, Save.data.vibration, v => { Save.data.vibration = v; Save.write(); vibrate(30); });
    button(box, { skin: 'red', text: 'RESET GAME', x: 170, y: 900 - 230, w: 500, h: 140, onTap: () =>
      confirm('RESET GAME?', 'Your level, points and coins will be wiped. Lives are not refilled.', 'RESET', () => {
        Save.reset(); showMenu(); notice('GAME RESET', 'Back to level 1. Good luck!');
      }) });
  } });
}

// ---------- coins fly (Tweenline Bezier paths, stage pixels, above popups) ----------
function flyCoins(fromEl, toEl, n, onLand, onDone) {
  if (!fromEl || !toEl) { onDone && onDone(); return; }
  const a = stagePos(fromEl), b = stagePos(toEl);
  let landed = 0;
  for (let i = 0; i < n; i++) {
    const c = img('i_coins.webp', 'fly-coin', fxTop);
    const jx = (Math.random() - 0.5) * 260, jy = (Math.random() - 0.5) * 120;
    const p0 = { x: a.x - 35, y: a.y - 50 }, p3 = { x: b.x - 35, y: b.y - 50 };
    const path = new LTBezierPath([p0, { x: p3.x + jx * 0.5, y: p3.y + 300 }, { x: p0.x + jx, y: p0.y - 260 + jy }, p3]);
    LT.set(c, { x: p0.x, y: p0.y, scale: 0 });
    LT.scale(c, 1, 0.2).setEaseOutBack().setDelay(i * 0.06);
    LT.scale(c, 0.6, 0.3).setDelay(i * 0.06 + 0.55);
    LT.move(c, path, 0.85).setEaseInQuad().setDelay(i * 0.06).setOnComplete(() => {
      c.remove(); onLand && onLand(i);
      if (++landed === n) onDone && onDone();
    });
  }
}

// keyboard: type letters, Backspace to take the last one back
addEventListener('keydown', e => {
  if (S.mode !== 'play' || anyPopup()) return;
  if (e.key === 'Backspace') {
    const last = [...S.slots].reverse().find(s => s.tile && !s.locked);
    if (last && !S.busy) returnTile(last.tile);
    return;
  }
  const c = e.key.length === 1 ? e.key.toUpperCase() : '';
  if (c < 'A' || c > 'Z') return;
  const t = S.tiles.find(x => !x.gone && x.slot < 0 && x.c === c);
  if (t) tapTile(t);
});

// ---------- boot ----------
Save.load();
setInterval(() => { lives.refresh(); refreshHud(); }, 30000);
document.addEventListener('pointerdown', () => Audio.unlock(), { once: true });
Platform.init();
showMenu();

// test hooks
window.__game = { S, Save, lives, levelConfig, targets, popups, startLevel, goPlay, showMenu, showLockout, livesInfo, openSettings, buyExtraRiddle, notice };
