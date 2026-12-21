// Slice & Spell - word-linking (Word Chef style) game for Vuma Games. HTML5, no engine, no ads.
// Swipe across the letters on the pizza to make words; words that belong to the crossword fill it in,
// other real words are bonus words. Art: the pizzeria word-game kit (assets/kit/). Motion: Tweenline.
// Sound: only the MP3s from our UI SFX + Hyper Casual packs (src/audio_manifest.json); nothing is synthesised.
// Lives: Vuma rules (src/vuma-lives.js) - run out of moves with words left and you lose a life.
import LEVELS from './levels.json';
import { Save } from './save.js';
import { Audio, vibrate } from './audio.js';
import { LT, pop, shake, popIn, countUp, bob, sparkles, floatText } from './juice.js';
import { LTBezierPath } from './tweenline.mjs';
import { VumaLives } from './vuma-lives.js';
import { VumaScore } from './vuma-score.js';
import { KIT, W, H, el, img, place, gameStage, popStage, stagePos, toStage, button, panel, popup, ptext, popups, anyPopup, closeAllPopups, checkRow } from './ui.js';

// Vuma score events (see src/vuma-score.js). Standalone when the Vuma launch parameters are absent.
const vuma = new VumaScore({ storeKey: 'sliceandspell' });

// ---------- tuning ----------
const LIFE_COST = 50;        // coins per bought life
const LIFE_POINTS = 20;      // leaderboard points taken off per bought life
const LIFE_MOVES = 3;        // a bought life gives this many extra moves
const HINT_COST = 25;        // coins per revealed letter
const BONUS_JAR = 5;         // every 5 bonus words...
const BONUS_COINS = 10;      // ...earn 10 coins
const POINTS_PER_LETTER = 5; // crossword word: 5 points per letter
const COINS_BASE = 10, COINS_PER_STAR = 5;
/** Spare moves on top of the number of crossword words (mistakes allowed). Level 1 is the tutorial. */
const spareMoves = n => n === 1 ? Infinity : n <= 5 ? 4 : n <= 20 ? 3 : 2;

// ---------- portal hooks (no ads) ----------
const portal = Object.assign({ init() {}, gameplayStart() {}, gameplayStop() {}, levelStart() {}, levelComplete() {}, submitScore() {}, livesChanged() {} }, window.GamePortal || {});
const Platform = {};
for (const k of Object.keys(portal)) Platform[k] = (...a) => { try { portal[k](...a); } catch (e) { console.warn('[portal]', e); } };

const wait = ms => new Promise(r => setTimeout(r, ms));
const glyph = c => KIT + 'glyph/' + c + '.webp';

/** Level data for any level number: 1-400 from the file, then endless (121-400 again, letters re-shuffled). */
function levelData(n) {
  const base = n <= LEVELS.length ? LEVELS[n - 1] : LEVELS[120 + (n - LEVELS.length - 1) % (LEVELS.length - 120)];
  const lv = JSON.parse(JSON.stringify(base));
  if (n > LEVELS.length) {
    const a = lv.letters.split('');
    for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
    lv.letters = a.join('');
  }
  return lv;
}

// =====================================================================================================
// Screens
// =====================================================================================================
const menu = el('div', 'screen menu', gameStage);
const game = el('div', 'screen game hidden', gameStage);
const fxTop = el('div', 'fx-top', popStage);           // flying coins go above popups

// ---------- top bar (shared) ----------
const hud = el('div', 'hud', gameStage);
const homeBtn = button(hud, { skin: 'round:bt_back', x: 30, y: 40, w: 120, h: 120, onTap: () => onHome() });
const livesPill = panel(hud, 'pill', 175, 48, 270, 104);
img('heart', 'pill-icon heart-icon', livesPill);
const livesNum = el('div', 'pill-num', livesPill, '3');
img('bt_add', 'pill-plus', livesPill);
livesPill.addEventListener('click', () => { Audio.play('button'); livesInfo(); });
const coinsPill = panel(hud, 'pill coins-pill', 620, 48, 290, 104);
img('coin', 'pill-icon coin-icon', coinsPill);
const coinsNum = el('div', 'pill-num', coinsPill, '0');
const settingsBtn = button(hud, { skin: 'round:bt_settings', x: 930, y: 38, w: 124, h: 128, onTap: () => openSettings() });

let coinsShown = null;   // while coins fly, the wallet shows the old amount
function refreshHud() {
  livesNum.textContent = lives.total;
  coinsNum.textContent = coinsShown ?? Save.data.coins;
  livesPill.classList.toggle('empty', lives.total === 0);
  menuPoints.textContent = Save.data.total;
  menuBonus.textContent = Save.data.bonusTotal;
  playBtn.setText('PLAY', `Level ${Save.data.level}`);
  menuNote.textContent = lives.bought > 0 ? `${lives.free} free + ${lives.bought} bought lives` : `${lives.free} of ${lives.maxFree} free lives left today`;
  hintBtnCost.textContent = HINT_COST;
}

// ---------- menu ----------
img('bg_menu', 'screen-bg', menu);
const logo = place(img('logo', 'logo', menu), 150, 190, 780, 470);
const stats = panel(menu, 'stats', 140, 1080, 800, 190);
el('div', 'stat-label', stats, 'POINTS').style.left = '60px';
const menuPoints = el('div', 'stat-value', stats, '0'); menuPoints.style.left = '60px';
el('div', 'stat-label', stats, 'BONUS WORDS').style.left = '440px';
const menuBonus = el('div', 'stat-value', stats, '0'); menuBonus.style.left = '440px';
const playBtn = button(menu, { skin: 'green', text: 'PLAY', sub: 'Level 1', x: 190, y: 1330, w: 700, h: 190, cls: 'big', onTap: () => play() });
const menuNote = el('div', 'menu-note', menu, '');
const howBtn = button(menu, { skin: 'red', text: 'HOW TO PLAY', x: 250, y: 1650, w: 580, h: 150, onTap: () => howTo() });

// ---------- game ----------
img('bg_game', 'screen-bg', game);
place(img('tablecloth', 'tablecloth', game), 0, 980, 1080, 979);
// second row: moves, level, bonus words
const movesPill = panel(game, 'pill moves-pill', 30, 190, 260, 104);
img('i_slice', 'pill-icon slice-icon', movesPill);
const movesNum = el('div', 'pill-num', movesPill, '0');
const levelWood = place(el('div', 'level-wood', game), 320, 178, 440, 124);
const levelText = el('div', 'level-text', levelWood, 'LEVEL 1');
const bonusBtn = el('div', 'bonus-btn', game);
place(bonusBtn, 820, 172, 230, 150);
const bonusIcon = img('i_bonus', 'bonus-icon', bonusBtn);
const bonusBadge = el('div', 'bonus-badge', bonusBtn, '0/5');
bonusBtn.addEventListener('click', () => { Audio.play('button'); bonusInfo(); });

const gridEl = el('div', 'grid', game);
const trayEl = el('div', 'tray', game);
const wheel = el('div', 'wheel', game);
place(wheel, 0, 0, W, H);
const boardImg = place(img('board', 'board', wheel), 540 - 370, 1480 - 370, 740, 740);
const doughImg = place(img('dough', 'dough', wheel), 540 - 315, 1480 - 310, 630, 620);
const lineSvg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
lineSvg.setAttribute('class', 'line-svg'); lineSvg.setAttribute('viewBox', `0 0 ${W} ${H}`);
const linePath = document.createElementNS('http://www.w3.org/2000/svg', 'polyline');
linePath.setAttribute('class', 'line');
lineSvg.appendChild(linePath); wheel.appendChild(lineSvg);
const lettersEl = el('div', 'letters', wheel);
const fx = el('div', 'fx', game);
const shuffleBtn = button(game, { skin: 'round:bt_shuffle', x: 24, y: 1730, w: 160, h: 160, cls: 'shuffle-btn', onTap: () => shuffleLetters(), sound: null });
shuffleBtn.insertAdjacentHTML('beforeend', '<svg class="shuffle-icon" viewBox="0 0 64 64"><path d="M8 20h10c6 0 9 3 12 8l4 8c3 5 6 8 12 8h6" /><path d="M8 44h10c4 0 7-2 9-5M37 25c2-3 5-5 9-5h6" /><path d="M48 13l7 7-7 7M48 37l7 7-7 7" /></svg>');
const hintBtn = button(game, { skin: 'round:bt_yellow', x: 896, y: 1722, w: 164, h: 168, cls: 'hint-btn', onTap: () => useHint(), sound: null });
img('i_hint', 'hint-hat', hintBtn);
const hintCostPill = el('div', 'hint-cost', hintBtn);
img('coin', 'hint-coin', hintCostPill);
const hintBtnCost = el('span', '', hintCostPill, String(HINT_COST));

function showScreen(which) {
  menu.classList.toggle('hidden', which !== 'menu');
  game.classList.toggle('hidden', which !== 'game');
  homeBtn.classList.toggle('hidden', which !== 'game');
}

// ---------- lives (Vuma rules) ----------
const lives = new VumaLives({
  game: 'sliceandspell', lifeCost: LIFE_COST, pointCost: LIFE_POINTS,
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
  mode: 'menu',               // menu | play | done
  n: 1, lv: null,
  words: [],                  // { w, cells: [key...], found }
  cells: new Map(),           // key "r,c" -> { el, ch, state: 'empty' | 'hint' | 'found', x, y, size }
  letters: [],                // wheel letters: { c, el, x, y }
  pick: [],                   // indices of letters in the current swipe
  pointer: null,              // current pointer position (stage px) while swiping
  bonusFound: new Set(),
  moves: 0, spare: 0, used: 0, mistakes: 0,
  score: 0, busy: false, run: 0, tutorial: null,
};

// =====================================================================================================
// Menu
// =====================================================================================================
function showMenu() {
  S.run++;
  closeAllPopups();
  stopTutorial();
  S.mode = 'menu';
  showScreen('menu');
  refreshHud();
  LT.cancel(logo); LT.set(logo, { scale: 0.3, alpha: 0 });
  LT.alpha(logo, 1, 0.2);
  LT.scale(logo, 1, 0.7).setEaseOutElastic().setOnComplete(() => bob(logo, 8, 2.2));
  [stats, playBtn, menuNote, howBtn].forEach((e, i) => {
    LT.cancel(e); LT.set(e, { alpha: 0, y: 60 });
    LT.alpha(e, 1, 0.3).setDelay(0.35 + i * 0.08);
    LT.moveY(e, 0, 0.45).setEaseOutBack().setDelay(0.35 + i * 0.08);
  });
  Audio.music('menu'); Audio.setMusicRate(1);
}

function play() {
  if (!lives.canPlay) return showLockout();
  startLevel(Save.data.level);
}

function howTo(after) {
  const lines = [
    ['Swipe across the letters on the pizza to make a word.', 'S'],
    ['Words that fit the crossword fill it in. Find them all to serve the order!', 'W'],
    ['Other real words are bonus words: free, and every 5 earn coins.', 'B'],
    ['Puzzle words and wrong words use a move. Run out with words left and you lose a life.', 'M'],
    ['Stuck? Shuffle the letters, or tap the hat for a hint (coins).', 'H'],
  ];
  popup({ title: 'HOW TO PLAY', art: 'i_slice', artW: 240, artH: 240, h: 1060, onClose: after, build: (box, p) => {
    lines.forEach(([s, c], i) => {
      const row = el('div', 'how-row', box);
      row.style.top = (150 + i * 150) + 'px';
      const t = el('div', 'how-tile', row); img('cell_found', 'how-tile-bg', t); img('glyph/' + c, 'how-tile-glyph', t);
      el('div', 'how-text', row, s);
      LT.set(row, { alpha: 0, x: 60 }); LT.alpha(row, 1, 0.25).setDelay(0.3 + i * 0.09); LT.moveX(row, 0, 0.4).setEaseOutCubic().setDelay(0.3 + i * 0.09);
    });
    button(box, { skin: 'green', text: 'GOT IT', x: 205, y: 1060 - 200, w: 450, h: 150, onTap: () => p.close() });
  } });
}

// =====================================================================================================
// Level setup
// =====================================================================================================
function startLevel(n) {
  closeAllPopups();
  stopTutorial();
  S.run++;
  S.n = n; S.lv = levelData(n);
  S.mode = 'play'; S.busy = false;
  S.bonusFound = new Set();
  S.spare = spareMoves(n);
  S.moves = S.lv.words.length + S.spare;
  S.used = 0; S.mistakes = 0; S.score = 0;
  showScreen('game');
  levelText.textContent = `LEVEL ${n}`;
  pop(levelWood, 0.15, 0.5);
  buildGrid();
  buildLetters();
  clearPick();
  updateMoves(true);
  updateBonus(true);
  refreshHud();
  Audio.music('game'); Audio.setMusicRate(1);
  Audio.play('deal');
  Platform.levelStart(n); Platform.gameplayStart();
  if (n === 1) startTutorial();
}

function buildGrid() {
  gridEl.innerHTML = ''; S.cells = new Map(); S.words = [];
  const { rows, cols } = S.lv;
  const gap = 8, areaW = 1010, areaH = 650, top = 330;
  const size = Math.min(124, Math.floor((areaW - gap * (cols - 1)) / cols), Math.floor((areaH - gap * (rows - 1)) / rows));
  const gw = cols * size + (cols - 1) * gap, gh = rows * size + (rows - 1) * gap;
  const x0 = (W - gw) / 2, y0 = top + (areaH - gh) / 2;
  let k = 0;
  for (const wd of S.lv.words) {
    const keys = [];
    for (let i = 0; i < wd.w.length; i++) {
      const r = wd.d === 'h' ? wd.r : wd.r + i, c = wd.d === 'h' ? wd.c + i : wd.c;
      const key = r + ',' + c;
      keys.push(key);
      if (!S.cells.has(key)) {
        const x = x0 + c * (size + gap), y = y0 + r * (size + gap);
        const e = place(el('div', 'cell', gridEl), x, y, size, size);
        const bg = img('cell_empty', 'cell-bg', e);
        const g = el('img', 'cell-glyph', e); g.src = glyph(wd.w[i]); g.style.opacity = 0;
        S.cells.set(key, { el: e, bg, g, ch: wd.w[i], state: 'empty', x: x + size / 2, y: y + size / 2, size });
        LT.set(e, { scale: 0 });
        LT.scale(e, 1, 0.35).setEaseOutBack().setDelay(0.05 + (k++) * 0.018);
      }
    }
    S.words.push({ w: wd.w, cells: keys, found: false });
  }
}

const RADIUS = { 3: 165, 4: 185, 5: 200, 6: 210, 7: 218 };
function letterSpots(n) {
  const R = RADIUS[n] || 215, out = [];
  for (let i = 0; i < n; i++) {
    const a = -Math.PI / 2 + (i / n) * Math.PI * 2;
    out.push({ x: 540 + Math.cos(a) * R, y: 1480 + Math.sin(a) * R });
  }
  return out;
}
const LETTER = 150;   // letter node size (stage px)
function buildLetters() {
  lettersEl.innerHTML = ''; S.letters = [];
  const spots = letterSpots(S.lv.letters.length);
  S.lv.letters.split('').forEach((c, i) => {
    const e = el('div', 'letter', lettersEl);
    const pick = img('cell_pick', 'letter-pick', e);
    const g = el('img', 'letter-glyph', e); g.src = glyph(c); g.draggable = false;
    const L = { c, el: e, pick, g, x: spots[i].x, y: spots[i].y };
    LT.set(e, { x: L.x - LETTER / 2, y: L.y - LETTER / 2, scale: 0 });
    LT.scale(e, 1, 0.45).setEaseOutBack().setDelay(0.25 + i * 0.06);
    S.letters.push(L);
  });
  LT.cancel(doughImg); LT.set(doughImg, { rotation: -30, scale: 0.8 });
  LT.rotateZ(doughImg, 0, 0.6).setEaseOutBack(); LT.scale(doughImg, 1, 0.6).setEaseOutBack();
}

// =====================================================================================================
// Swiping
// =====================================================================================================
const HIT = 82;      // hit radius around each letter (stage px)
function letterAt(p) {
  let best = -1, bd = HIT;
  S.letters.forEach((L, i) => { const d = Math.hypot(L.x - p.x, L.y - p.y); if (d < bd) { bd = d; best = i; } });
  return best;
}
function canSwipe() { return S.mode === 'play' && !S.busy && !anyPopup(); }

wheel.addEventListener('pointerdown', e => {
  if (!canSwipe()) return;
  const p = toStage(e.clientX, e.clientY);
  const i = letterAt(p);
  if (i < 0) return;
  e.preventDefault();
  Audio.unlock();
  try { wheel.setPointerCapture(e.pointerId); } catch (err) {}
  stopTutorial();
  S.pick = []; S.swiping = true;
  addPick(i);
  S.pointer = p; drawLine();
});
wheel.addEventListener('pointermove', e => {
  if (!S.swiping) return;
  const p = toStage(e.clientX, e.clientY);
  S.pointer = p;
  const i = letterAt(p);
  if (i >= 0) {
    if (S.pick.length >= 2 && S.pick[S.pick.length - 2] === i) removeLastPick();   // slid back: undo the last letter
    else if (!S.pick.includes(i)) addPick(i);
  }
  drawLine();
});
const endSwipe = () => {
  if (!S.swiping) return;
  S.swiping = false; S.pointer = null; drawLine();
  const word = S.pick.map(i => S.letters[i].c).join('');
  if (word.length < 3) { clearPick(true); return; }
  submit(word);
};
wheel.addEventListener('pointerup', endSwipe);
wheel.addEventListener('pointercancel', endSwipe);

function addPick(i) {
  S.pick.push(i);
  const L = S.letters[i];
  L.el.classList.add('on');
  LT.cancel(L.pick); LT.set(L.pick, { scale: 0.4 }); LT.scale(L.pick, 1, 0.25).setEaseOutBack();
  pop(L.g, 0.25, 0.3);
  Audio.play('select', { rate: 0.9 + 0.09 * (S.pick.length - 1) });
  vibrate(8);
  renderTray();
}
function removeLastPick() {
  const i = S.pick.pop();
  S.letters[i].el.classList.remove('on');
  Audio.play('deselect');
  renderTray();
}
function clearPick(quiet) {
  for (const i of S.pick) S.letters[i] && S.letters[i].el.classList.remove('on');
  S.pick = [];
  if (!quiet) return;
  trayEl.innerHTML = ''; trayEl.classList.remove('show');
  linePath.setAttribute('points', '');
}

function drawLine() {
  const pts = S.pick.map(i => `${S.letters[i].x},${S.letters[i].y}`);
  if (S.pointer && S.pick.length) pts.push(`${S.pointer.x},${S.pointer.y}`);
  linePath.setAttribute('points', pts.join(' '));
}

/** The word being built, shown on a cream plaque above the pizza. */
function renderTray() {
  const word = S.pick.map(i => S.letters[i].c);
  trayEl.innerHTML = '';
  if (!word.length) { trayEl.classList.remove('show'); return; }
  trayEl.classList.add('show');
  // the plaque hugs the letters: glyphs are laid out by their own widths (flex row), centred on the stage
  word.forEach((c, k) => {
    const g = el('img', 'tray-glyph', trayEl); g.src = glyph(c);
    if (k === word.length - 1) { LT.set(g, { scale: 0.3 }); LT.scale(g, 1, 0.25).setEaseOutBack(); }
  });
}

// =====================================================================================================
// Answers
// =====================================================================================================
async function submit(word) {
  const run = S.run;
  const idx = S.words.findIndex(w => w.w === word);
  if (idx >= 0 && !S.words[idx].found) return foundWord(idx, run);
  if (idx >= 0) {                                   // already in the crossword: a wasted move
    useMove(true);
    Audio.play('denied'); vibrate(20);
    floatText(fx, 540, 990, 'Already found', 'minus chip');
    for (const k of S.words[idx].cells) shake(S.cells.get(k).el, 10, 0.4);
    trayFade('bad');
    return afterMove();
  }
  if (S.lv.bonus.includes(word)) {                  // bonus word: free
    if (S.bonusFound.has(word)) { Audio.play('denied', { vol: 0.5 }); floatText(fx, 540, 990, 'Bonus already found', 'chip'); trayFade(); return; }
    return foundBonus(word, run);
  }
  // not a word (or not in our dictionary): a wasted move
  useMove(true);
  Audio.play('wrong'); vibrate([30, 40, 30]);
  trayFade('bad');
  afterMove();
}

function trayFade(kind) {
  const t = trayEl;
  if (kind === 'bad') { t.classList.add('bad'); shake(t, 18, 0.4); }
  clearPick();
  setTimeout(() => { LT.cancel(t); LT.alpha(t, 0, 0.2).setOnComplete(() => { t.innerHTML = ''; t.classList.remove('show', 'bad'); LT.set(t, { alpha: 1 }); }); linePath.setAttribute('points', ''); }, kind === 'bad' ? 420 : 250);
}

async function foundWord(idx, run) {
  const wd = S.words[idx];
  wd.found = true;
  useMove(false);
  S.busy = true;
  const pts = POINTS_PER_LETTER * wd.w.length;
  S.score += pts;
  Audio.play('correct');
  // each letter flies from the plaque into its crossword cell, then the cell turns gold
  const trayGlyphs = [...trayEl.querySelectorAll('.tray-glyph')];
  const starts = trayGlyphs.map(g => stagePos(g));
  clearPick();
  linePath.setAttribute('points', '');
  trayEl.classList.add('flying');
  wd.cells.forEach((key, i) => {
    const cell = S.cells.get(key);
    const src = trayGlyphs[i];
    const fly = el('img', 'fly-glyph', fx); fly.src = glyph(wd.w[i]);
    const st = starts[i] || { x: 540, y: 1068 };
    const sx = st.x - 36, sy = st.y - 42;
    const ex = cell.x - 36, ey = cell.y - 42;
    if (src) src.style.opacity = 0;
    const path = new LTBezierPath([{ x: sx, y: sy }, { x: ex, y: ey - 120 }, { x: sx, y: sy - 160 }, { x: ex, y: ey }]);
    LT.set(fly, { x: sx, y: sy, scale: 1 });
    LT.move(fly, path, 0.42).setEaseInOutQuad().setDelay(i * 0.07);
    LT.scale(fly, cell.size / 110, 0.42).setDelay(i * 0.07).setOnComplete(() => {
      fly.remove();
      if (run !== S.run) return;
      revealCell(key, 'found');
      Audio.play('letter', { rate: 1 + i * 0.07, vol: 0.6 });
      sparkles(fx, cell.x, cell.y, 5, 70, 2.2);
    });
  });
  if (!trayGlyphs.length) wd.cells.forEach(k => revealCell(k, 'found'));
  await wait(wd.cells.length * 70 + 520);
  if (run !== S.run) return;
  trayEl.innerHTML = ''; trayEl.classList.remove('show', 'flying');
  floatText(fx, 540, 990, `+${pts}`, 'plus big');
  // other words completed by these letters (crossings revealed by hints) count too
  checkCompletedByReveal();
  if (S.words.every(w => w.found)) return levelWon();
  if (wd.w.length >= 6) Audio.play('voiceCool', { delay: 0.1 });
  S.busy = false;
  afterMove();
}

function revealCell(key, state) {
  const c = S.cells.get(key);
  if (!c || c.state === 'found' || (c.state === state)) return;
  c.state = state;
  c.g.style.opacity = 1;
  if (state === 'found') { c.bg.src = KIT + 'cell_found.webp'; c.el.classList.add('found'); }
  else c.el.classList.add('hinted');
  LT.cancel(c.el); LT.set(c.el, { scale: 1 });
  pop(c.el, 0.25, 0.35);
}

/** A word whose every cell is showing (found crossings + hints) is solved, without points. */
function checkCompletedByReveal() {
  for (const wd of S.words) {
    if (wd.found) continue;
    if (wd.cells.every(k => S.cells.get(k).state !== 'empty')) {
      wd.found = true;
      wd.cells.forEach(k => revealCell(k, 'found'));
    }
  }
}

async function foundBonus(word, run) {
  S.bonusFound.add(word);
  Save.data.bonusTotal++; Save.data.bonusJar++;
  Save.write();
  Audio.play('coin');
  const trayGlyphs = [...trayEl.querySelectorAll('.tray-glyph')];
  const starts = trayGlyphs.map(g => stagePos(g));
  const target = stagePos(bonusIcon);
  clearPick(); linePath.setAttribute('points', '');
  trayGlyphs.forEach((g, i) => {
    const fly = el('img', 'fly-glyph', fx); fly.src = g.src;
    const sx = starts[i].x - 36, sy = starts[i].y - 42;
    g.style.opacity = 0;
    LT.set(fly, { x: sx, y: sy });
    const path = new LTBezierPath([{ x: sx, y: sy }, { x: target.x - 36, y: target.y + 200 }, { x: sx - 100, y: sy - 260 }, { x: target.x - 36, y: target.y - 40 }]);
    LT.move(fly, path, 0.55).setEaseInQuad().setDelay(i * 0.05);
    LT.scale(fly, 0.3, 0.55).setDelay(i * 0.05).setOnComplete(() => fly.remove());
  });
  floatText(fx, 540, 990, 'Bonus word!', 'plus chip');
  await wait(trayGlyphs.length * 50 + 560);
  trayEl.innerHTML = ''; trayEl.classList.remove('show');
  if (run !== S.run) return;
  updateBonus();
  LT.cancel(bonusIcon); pop(bonusIcon, 0.3, 0.45);
  if (Save.data.bonusJar >= BONUS_JAR) {
    Save.data.bonusJar -= BONUS_JAR;
    coinsShown = Save.data.coins;
    Save.data.coins += BONUS_COINS; Save.write();
    updateBonus();
    Audio.play('coinBig');
    flyCoins(bonusIcon, coinsPill.querySelector('.coin-icon'), 6, () => Audio.play('coin', { rate: 0.95 + Math.random() * 0.2 }),
      () => { coinsShown = null; refreshHud(); pop(coinsPill, 0.15, 0.4); }, fx);
  }
}

function updateBonus(instant) {
  bonusBadge.textContent = `${Save.data.bonusJar}/${BONUS_JAR}`;
  if (!instant) pop(bonusBadge, 0.3, 0.4);
}

// =====================================================================================================
// Moves (Vuma: run out of moves with words left = lose a life)
// =====================================================================================================
function useMove(mistake) {
  S.used++;
  if (mistake) S.mistakes++;
  if (S.moves !== Infinity) S.moves = Math.max(0, S.moves - 1);
  updateMoves();
}
function updateMoves(instant) {
  movesNum.textContent = S.moves === Infinity ? '∞' : S.moves;
  const left = S.words.filter(w => !w.found).length;
  const tight = S.moves !== Infinity && S.moves <= left;
  movesPill.classList.toggle('tight', tight);
  movesPill.classList.toggle('critical', S.moves !== Infinity && S.moves < left);
  if (!instant) { LT.cancel(movesPill); pop(movesPill, 0.12, 0.3); }
  if (tight && !instant && S.moves > 0) Audio.play('tick');
}
function afterMove() {
  if (S.mode !== 'play') return;
  const left = S.words.filter(w => !w.found).length;
  if (left > 0 && S.moves !== Infinity && S.moves <= 0) outOfMoves();
}

// =====================================================================================================
// Shuffle and hints
// =====================================================================================================
function shuffleLetters() {
  if (!canSwipe()) return;
  Audio.play('shuffle');
  const spots = letterSpots(S.letters.length);
  let order;
  do { order = spots.map((_, i) => i).sort(() => Math.random() - 0.5); } while (S.letters.length > 1 && order.every((v, i) => v === i));
  S.letters.forEach((L, i) => {
    const s = spots[order[i]];
    L.x = s.x; L.y = s.y;
    LT.cancel(L.el);
    // letters gather in the middle, then spread out to their new places
    LT.move(L.el, { x: 540 - LETTER / 2, y: 1480 - LETTER / 2 }, 0.18).setEaseInQuad().setOnComplete(() =>
      LT.move(L.el, { x: s.x - LETTER / 2, y: s.y - LETTER / 2 }, 0.35).setEaseOutBack());
  });
  LT.cancel(doughImg); LT.rotateZ(doughImg, (doughImg._rot = (doughImg._rot || 0) + 180), 0.55).setEaseInOutCubic();
}

function useHint() {
  if (!canSwipe()) return;
  // first hidden letter of the shortest word still to find
  const todo = S.words.filter(w => !w.found).sort((a, b) => a.w.length - b.w.length);
  let key = null;
  for (const wd of todo) { key = wd.cells.find(k => S.cells.get(k).state === 'empty'); if (key) break; }
  if (!key) return;
  if (Save.data.coins < HINT_COST) {
    Audio.play('denied'); shake(hintBtn, 10, 0.4);
    notice('NOT ENOUGH COINS', `A hint costs ${HINT_COST} coins. Find bonus words and finish levels to earn more.`);
    return;
  }
  Save.data.coins -= HINT_COST; Save.write(); refreshHud();
  pop(coinsPill, 0.12, 0.3);
  Audio.play('reveal');
  const c = S.cells.get(key);
  const hat = img('i_hint', 'fly-hat', fx);
  const from = stagePos(hintBtn);
  LT.set(hat, { x: from.x - 60, y: from.y - 50, scale: 0.6 });
  const path = new LTBezierPath([{ x: from.x - 60, y: from.y - 50 }, { x: c.x - 60, y: c.y - 250 }, { x: from.x - 200, y: from.y - 500 }, { x: c.x - 60, y: c.y - 50 }]);
  LT.move(hat, path, 0.55).setEaseInOutQuad();
  LT.scale(hat, 1, 0.55).setOnComplete(() => {
    LT.alpha(hat, 0, 0.2).setOnComplete(() => hat.remove());
    revealCell(key, 'hint');
    sparkles(fx, c.x, c.y, 8, 90, 2.4);
    checkCompletedByReveal();
    if (S.words.every(w => w.found)) levelWon();
  });
}

// =====================================================================================================
// Tutorial (level 1): a hand traces the first word
// =====================================================================================================
function startTutorial() {
  const target = S.words[0].w;
  const used = new Set(), path = [];
  for (const ch of target) { const i = S.letters.findIndex((L, k) => L.c === ch && !used.has(k)); used.add(i); path.push(i); }
  const hand = img('hand', 'tut-hand', game);
  const tip = el('div', 'tut-tip', game, 'Swipe the letters to make a word');
  place(tip, 140, 1020, 800, 90);
  S.tutorial = { hand, tip, alive: true };
  const loop = async () => {
    while (S.tutorial && S.tutorial.alive) {
      const p0 = S.letters[path[0]];
      LT.set(hand, { x: p0.x - 30, y: p0.y - 20, alpha: 0, scale: 1 });
      LT.alpha(hand, 1, 0.25);
      await wait(400);
      for (let k = 1; k < path.length && S.tutorial && S.tutorial.alive; k++) {
        const L = S.letters[path[k]];
        LT.move(hand, { x: L.x - 30, y: L.y - 20 }, 0.5).setEaseInOutQuad();
        await wait(600);
      }
      if (!S.tutorial) break;
      LT.alpha(hand, 0, 0.3);
      await wait(700);
    }
  };
  loop();
}
function stopTutorial() {
  if (!S.tutorial) return;
  S.tutorial.alive = false;
  const { hand, tip } = S.tutorial;
  LT.cancel(hand); LT.alpha(hand, 0, 0.2).setOnComplete(() => hand.remove());
  LT.alpha(tip, 0, 0.2).setOnComplete(() => tip.remove());
  S.tutorial = null;
}

// =====================================================================================================
// Level end
// =====================================================================================================
async function levelWon() {
  if (S.mode !== 'play') return;
  S.mode = 'done'; S.busy = true;
  Platform.gameplayStop();
  const run = S.run;
  // the finished crossword does a little wave
  [...S.cells.values()].forEach((c, i) => setTimeout(() => { if (run === S.run) { LT.cancel(c.el); LT.moveY(c.el, -20, 0.3).setEasePunch(); } }, 40 * i));
  await wait(300 + 40 * S.cells.size);
  if (run !== S.run) return;
  const n = S.n;
  const stars = n === 1 ? 3 : S.mistakes === 0 ? 3 : S.mistakes <= 1 ? 2 : 1;
  const coins = COINS_BASE + COINS_PER_STAR * stars;
  const movesBonus = S.moves === Infinity ? 0 : S.moves * 10;
  const points = S.score + movesBonus;
  coinsShown = Save.data.coins;
  Save.data.total += points;
  Save.data.best = Math.max(Save.data.best, points);
  Save.data.level = n + 1;
  Save.data.highestLevel = Math.max(Save.data.highestLevel, n + 1);
  Save.data.coins += coins;
  Save.write();
  Platform.levelComplete(n, points); Platform.submitScore(Save.data.total);
  vuma.levelComplete({ level: n, points, total: Save.data.total });   // Vuma leaderboard
  Audio.play('win'); Audio.duck(2.5);
  refreshHud();
  popup({ title: 'ORDER UP!', art: 'i_slice', artW: 320, artH: 320, h: 760, build: (box, p) => {
    const rays = img('rays', 'win-rays', p.wrap);
    place(rays, W / 2 - 330, parseFloat(p.art.style.top) + 160 - 330, 660, 660);
    p.wrap.insertBefore(rays, p.art);
    LT.set(rays, { alpha: 0 }); LT.alpha(rays, 0.7, 0.4).setDelay(0.3);
    LT.rotateZ(rays, 360, 14).setRepeat(-1);
    const starRow = el('div', 'star-row', box);
    for (let i = 1; i <= 3; i++) {
      const st = img('star', 'star', starRow);
      LT.set(st, { scale: 0, rotation: -40 });
      if (i <= stars) setTimeout(() => {
        LT.scale(st, 1, 0.45).setEaseOutBack().setOvershoot(2);
        LT.rotateZ(st, 0, 0.45).setEaseOutBack();
        Audio.play('letter', { rate: 1 + i * 0.15 });
        const q = stagePos(st); sparkles(fxTop, q.x, q.y, 10, 130, 2.5);
      }, 450 + i * 280);
      else { st.classList.add('dull'); LT.scale(st, 0.85, 0.3).setDelay(0.4 + i * 0.28); }
    }
    const sc = ptext(box, '0', 300, 'big-num');
    ptext(box, movesBonus ? `Words ${S.score} + moves left ${movesBonus}` : `Level ${n} complete`, 420, 'small');
    const rw = panel(box, 'rewards', 130, 480, 600, 120);
    img('coin', 'rw-icon', rw); el('div', 'rw-num', rw, `+${coins}`);
    img('star', 'rw-icon', rw); el('div', 'rw-num', rw, `+${points}`);
    setTimeout(() => countUp(sc, 0, points, 0.8), 400);
    if (stars === 3) setTimeout(() => Audio.play('voiceWow2'), 1500);
    setTimeout(() => flyCoins(rw.querySelector('.rw-icon'), coinsPill.querySelector('.coin-icon'), Math.min(10, coins),
      () => Audio.play('coin', { rate: 0.95 + Math.random() * 0.2 }),
      () => { coinsShown = null; refreshHud(); Audio.play('coinBig'); pop(coinsPill, 0.15, 0.4); }, fxTop), 1500);
    const next = button(box, { skin: 'green', text: 'NEXT LEVEL', x: 180, y: 760 - 190, w: 500, h: 150, onTap: () => {
      coinsShown = null; refreshHud(); p.close();
      if (lives.canPlay) startLevel(Save.data.level); else { showMenu(); showLockout(); }
    } });
    LT.set(next, { scale: 0 }); LT.scale(next, 1, 0.45).setEaseOutBack().setDelay(1.2);
  } });
}

function outOfMoves() {
  S.mode = 'done';
  Platform.gameplayStop();
  const left = lives.lose();
  Audio.play('timeup'); setTimeout(() => Audio.play('voiceFail'), 400); Audio.duck(1.5);
  const remaining = S.words.filter(w => !w.found).length;
  setTimeout(() => popup({ title: 'OUT OF MOVES', art: 'i_alert', artW: 250, artH: 250, h: 900, build: (box, p) => {
    ptext(box, `${remaining} word${remaining > 1 ? 's' : ''} still hidden.`, 150);
    ptext(box, left ? `You lost a life. Lives left: ${left}.` : 'You lost a life. No lives left today.', 240, 'warn');
    button(box, { skin: 'green', text: `+${LIFE_MOVES} MOVES`, sub: `buy a life · ${LIFE_COST} coins · -${LIFE_POINTS} pts`, x: 110, y: 340, w: 640, h: 170, onTap: () => buyMoves(), sound: null });
    button(box, { skin: 'red', text: 'RETRY', x: 110, y: 560, w: 310, h: 140, onTap: () => { if (lives.canPlay) startLevel(S.n); else { p.close(); showLockout(); } } });
    button(box, { skin: 'red', text: 'MENU', x: 440, y: 560, w: 310, h: 140, onTap: () => showMenu() });
  } }), 500);
}

const stuck = () => S.mode === 'done' && S.words.some(w => !w.found);

/** Buy a life to keep playing this level with extra moves (costs coins and leaderboard points). */
function buyMoves() {
  if (!stuck() || !buyLife()) return;
  continueWithMoves();
}
function continueWithMoves() {
  closeAllPopups();
  S.moves += LIFE_MOVES;
  S.mode = 'play'; S.busy = false;
  updateMoves();
  Platform.gameplayStart();
  Audio.play('go');
  const q = stagePos(movesPill); floatText(fx, q.x, q.y + 60, `+${LIFE_MOVES} moves`, 'plus chip');
}

function buyLife() {
  if (!lives.buy(wallet)) {
    Audio.play('denied');
    notice('NOT ENOUGH COINS', `You need ${LIFE_COST - Save.data.coins} more coins. Find bonus words and finish levels to earn coins.`);
    return false;
  }
  Audio.play('coinBig');
  refreshHud(); pop(livesPill, 0.2, 0.4);
  return true;
}

function livesPopup(locked) {
  const p = popup({ title: locked ? 'OUT OF LIVES' : 'LIVES', art: locked ? 'i_time' : 'heart', artW: locked ? 220 : 220, artH: locked ? 246 : 220, h: 800, close: true, build: (box, p) => {
    const big = panel(box, 'lives-big', 290, 130, 280, 140);
    img('heart', 'lb-icon', big); el('div', 'lb-num', big, String(lives.total));
    ptext(box, locked ? `You've used today's ${lives.maxFree} free lives. Come back tomorrow, or buy a life with coins.`
                      : `${lives.maxFree} free lives every day${lives.bought ? `, plus ${lives.bought} bought` : ''}. Run out of moves and you lose one.`, 300);
    p.timer = ptext(box, '', 460, 'small');
    button(box, { skin: 'green', text: `BUY A LIFE · ${LIFE_COST}`, sub: `-${LIFE_POINTS} points`, x: 130, y: 800 - 230, w: 600, h: 160, sound: null, onTap: () => {
      if (!buyLife()) return;
      p.close();
      if (stuck()) continueWithMoves();          // bought while stuck on a level: carry on with extra moves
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

function bonusInfo() {
  const words = [...S.bonusFound];
  popup({ title: 'BONUS WORDS', art: 'i_bonus', artW: 260, artH: 200, h: 760, close: true, build: (box, p) => {
    ptext(box, `Every ${BONUS_JAR} bonus words earn ${BONUS_COINS} coins. Next reward: ${Save.data.bonusJar}/${BONUS_JAR}.`, 120);
    const list = el('div', 'bonus-list', box);
    list.textContent = words.length ? words.join('  ·  ') : 'None yet on this level. Try other words you can make from the letters!';
    button(box, { skin: 'green', text: 'OK', x: 230, y: 760 - 200, w: 400, h: 140, onTap: () => p.close() });
  } });
}

function notice(title, text) {
  popup({ title, art: 'i_question', artW: 170, artH: 250, h: 560, build: (box, p) => {
    ptext(box, text, 140);
    button(box, { skin: 'green', text: 'OK', x: 230, y: 560 - 200, w: 400, h: 140, onTap: () => p.close() });
  } });
}

function confirm(title, text, yes, onYes, no = 'CANCEL') {
  popup({ title, art: 'i_alert', artW: 240, artH: 240, h: 600, build: (box, p) => {
    ptext(box, text, 140);
    button(box, { skin: 'green', text: no, x: 70, y: 600 - 210, w: 340, h: 140, onTap: () => p.close() });
    button(box, { skin: 'red', text: yes, x: 450, y: 600 - 210, w: 340, h: 140, onTap: () => { p.close(); onYes(); } });
  } });
}

function onHome() {
  if (S.mode === 'play' && S.used > 0) confirm('LEAVE LEVEL?', 'Leaving now counts as running out of moves and costs a life.', 'LEAVE', () => { lives.lose(); Platform.gameplayStop(); showMenu(); }, 'STAY');
  else { Platform.gameplayStop(); showMenu(); }
}

function openSettings() {
  popup({ title: 'SETTINGS', h: 820, close: true, build: (box, p) => {
    checkRow(box, 'Sound', 140, Save.data.sound, v => { Save.data.sound = v; Save.write(); if (v) Audio.play('button'); });
    checkRow(box, 'Music', 290, Save.data.music, v => { Save.data.music = v; Save.write(); Audio.setMusicOn(v); });
    checkRow(box, 'Vibration', 440, Save.data.vibration, v => { Save.data.vibration = v; Save.write(); vibrate(30); });
    button(box, { skin: 'red', text: 'RESET GAME', x: 180, y: 820 - 210, w: 500, h: 140, onTap: () =>
      confirm('RESET GAME?', 'Your level, points and coins will be wiped. Lives are not refilled.', 'RESET', () => {
        Save.reset(); showMenu(); notice('GAME RESET', 'Back to level 1. Good luck!');
      }) });
  } });
}

// ---------- coins fly (Tweenline Bezier paths, stage pixels) ----------
function flyCoins(fromEl, toEl, n, onLand, onDone, layer = fxTop) {
  if (!fromEl || !toEl) { onDone && onDone(); return; }
  const a = stagePos(fromEl), b = stagePos(toEl);
  let landed = 0;
  for (let i = 0; i < n; i++) {
    const c = img('coin', 'fly-coin', layer);
    const jx = (Math.random() - 0.5) * 260, jy = (Math.random() - 0.5) * 120;
    const p0 = { x: a.x - 40, y: a.y - 42 }, p3 = { x: b.x - 40, y: b.y - 42 };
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

// keyboard (desktop): type a word and press Enter; Backspace removes a letter; Space shuffles
addEventListener('keydown', e => {
  if (!canSwipe() || S.swiping) return;
  if (e.key === 'Enter') { const w = S.pick.map(i => S.letters[i].c).join(''); if (w.length >= 3) submit(w); else clearPick(true); return; }
  if (e.key === 'Backspace') { if (S.pick.length) { removeLastPick(); drawLine(); } return; }
  if (e.key === ' ') { e.preventDefault(); shuffleLetters(); return; }
  const c = e.key.length === 1 ? e.key.toUpperCase() : '';
  if (c < 'A' || c > 'Z') return;
  const i = S.letters.findIndex((L, k) => L.c === c && !S.pick.includes(k));
  if (i >= 0) { stopTutorial(); addPick(i); drawLine(); }
});

// ---------- boot ----------
Save.load();
setInterval(() => { lives.refresh(); refreshHud(); }, 30000);
document.addEventListener('pointerdown', () => Audio.unlock(), { once: true });
Platform.init();
showMenu();
if (!Save.data.howToSeen && Save.data.level === 1) { Save.data.howToSeen = true; Save.write(); }

// test hooks
window.__game = { S, Save, lives, popups, startLevel, showMenu, showLockout, livesInfo, openSettings, submit, levelData };
