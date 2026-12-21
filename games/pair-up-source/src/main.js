// Pair Up! - learning memory game (HTML5, no engine, no ads).
// Motion: Tweenline (src/juice.js). Sound: the Hyper Casual / UI SFX packs (src/audio.js).
import { levelConfig, buildDeck } from './levels.js';
import { Save } from './save.js';
import { Audio, vibrate } from './audio.js';
import { LT, pop, shake, popIn, panelIn, dropIn, slideIn, countUp, bob, breathe, sparkles, floatText, flyCoins } from './juice.js';
import { LTBezierPath } from './tweenline.mjs';
import { VumaLives } from './vuma-lives.js';
import { VumaScore } from './vuma-score.js';

// Vuma score events (see src/vuma-score.js). Standalone when the Vuma launch parameters are absent.
const vuma = new VumaScore({ storeKey: 'pairup' });

// ---------- tuning ----------
const COMBO_MAX = 3;          // combo bonus per match is capped at +3
const TIME_BONUS_EVERY = 5;   // +1 point for every 5 seconds left
const PEEK_COST = 30, HINT_COST = 20;
// Vuma lives: 3 free a day, lose one when the time runs out, buy more with coins.
const LIFE_COST = 50;         // coins per life
const LIFE_POINTS = 15;       // points taken off the total (leaderboard) per bought life
const LIFE_TIME = 15;         // extra seconds a bought life gives on the time's-up screen
const MISS_FLIP_BACK = 750;   // ms a wrong pair stays visible
const ASPECT = 1.25;          // card height / width
const LOW_TIME = 10;          // seconds: music speeds up, timer starts pulsing

// ---------- portal hooks (no ads) ----------
const portal = Object.assign({ init() {}, gameplayStart() {}, gameplayStop() {}, levelStart() {}, levelComplete() {}, submitScore() {} }, window.GamePortal || {});
const P = name => (...a) => { try { portal[name](...a); } catch (e) { console.warn('[portal]', e); } };
const portalDefaults = { livesChanged() {} };
for (const k in portalDefaults) if (!portal[k]) portal[k] = portalDefaults[k];
const Platform = { init: P('init'), gameplayStart: P('gameplayStart'), gameplayStop: P('gameplayStop'), levelStart: P('levelStart'), levelComplete: P('levelComplete'), submitScore: P('submitScore'), livesChanged: P('livesChanged') };

// ---------- DOM helpers ----------
const $ = id => document.getElementById(id);
const show = (el, v = true) => (typeof el === 'string' ? $(el) : el).classList.toggle('hidden', !v);
const wait = ms => new Promise(r => setTimeout(r, ms));
/** Button with press "boing" + click sound. */
const tap = (id, fn, sound = 'button') => {
  const el = $(id);
  el.addEventListener('click', e => {
    Audio.unlock(); Audio.play(sound);
    if (!el.classList.contains('no-pop')) pop(el, 0.12, 0.3);
    fn(e);
  });
};

// ---------- lives (Vuma rules) ----------
const lives = new VumaLives({
  game: 'pairup', lifeCost: LIFE_COST, pointCost: LIFE_POINTS,
  onChange: st => { renderLives(); Platform.livesChanged(st); },
});
const wallet = {
  coins: () => Save.data.coins,
  spendCoins: n => { Save.data.coins -= n; Save.write(); updateHud(); },
  losePoints: n => { vuma.penalty(n); Save.data.total = Math.max(0, Save.data.total - n); Save.write(); Platform.submitScore(Save.data.total); },
};
/** Hearts: one per free life (empty once lost) plus a gold "+N" for bought lives. */
function heartsHtml() {
  let h = '';
  for (let i = 0; i < lives.maxFree; i++) h += `<img class="heart${i < lives.free ? '' : ' empty'}" src="assets/ui/icon_heart.webp" alt="">`;
  if (lives.bought > 0) h += `<span class="extra">+${lives.bought}<img class="heart gold" src="assets/ui/icon_heart.webp" alt=""></span>`;
  return h;
}
function renderLives() {
  const html = heartsHtml();
  document.querySelectorAll('.lives').forEach(el => { el.innerHTML = html; });
}

// ---------- state ----------
const S = {
  cfg: null, cards: [], positions: [], cardW: 0,
  first: null, pending: null,          // pending = { a, b, timer } wrong pair waiting to flip back
  matched: 0, misses: 0, streak: 0, comboPts: 0, matchPts: 0, shownScore: 0,
  timeLeft: 0, running: false, paused: false, busy: false, lastTick: 0, seconds: -1, low: false,
};

// ---------- start screen ----------
function showStart() {
  stopTimer();
  show('game', false); show('start');
  $('start-level').textContent = Save.data.level;
  $('start-total').textContent = Save.data.total;
  $('start-best').textContent = Save.data.best;
  Audio.music('menu'); Audio.setMusicRate(1);
  // entrance
  const logo = $('logo');
  dropIn(logo, 0.05, 220);
  LT.cancel($('logo-wrap'));
  LT.set($('logo-wrap'), { rotation: -2 });
  LT.rotateZ($('logo-wrap'), 2, 1.8).setEaseInOutSine().setLoopPingPong();
  [['tc1', -12], ['tc2', 0], ['tc3', 12]].forEach(([id, rot], i) => {
    const el = $(id);
    LT.cancel(el); LT.set(el, { rotation: rot, scale: 0, alpha: 0 });
    LT.alpha(el, 1, 0.2).setDelay(0.35 + i * 0.12);
    LT.scale(el, 1, 0.5).setEaseOutBack().setDelay(0.35 + i * 0.12).setOnComplete(() => {
      LT.moveY(el, -8, 1.4 + i * 0.2).setEaseInOutSine().setLoopPingPong();
    });
  });
  document.querySelectorAll('.start-stats .stat').forEach((el, i) => popIn(el, 0.55 + i * 0.08, 0.4));
  const play = $('btn-play');
  popIn(play, 0.8, 0.5).setOnComplete(() => breathe(play, 1.06, 0.7));
}

// ---------- level setup ----------
async function startLevel(n) {
  const cfg = levelConfig(n);
  S.cfg = cfg;
  Object.assign(S, { first: null, pending: null, matched: 0, misses: 0, streak: 0, comboPts: 0, matchPts: 0, shownScore: 0,
    timeLeft: cfg.time, running: false, paused: false, busy: true, seconds: -1, low: false });
  const deck = buildDeck(cfg, (Math.random() * 1e9) | 0);
  show('start', false); show('game');
  Audio.music('game'); Audio.setMusicRate(1);
  $('hud-level').textContent = n;
  $('hud-theme').textContent = cfg.theme.name + (cfg.mode === 'pair' ? ' · picture & name' : '');
  updateHud();
  buildBoard(deck);
  // intro panel while the pictures load
  $('intro-level').textContent = n;
  $('intro-theme').textContent = cfg.theme.name;
  $('intro-text').textContent = cfg.instruction;
  $('intro-cards').textContent = cfg.pairs * 2;
  $('intro-time').textContent = cfg.time + 's';
  show('intro-twist', cfg.shuffleEvery > 0);
  $('intro-shuffle').textContent = cfg.shuffleEvery;
  const go = $('btn-go'); go.disabled = true; go.textContent = 'LOADING…';
  openOverlay('intro');
  ['intro-theme', 'intro-text'].forEach((id, i) => slideIn($(id), 0.25 + i * 0.08));
  document.querySelectorAll('#intro .intro-facts span, #intro-twist').forEach((el, i) => popIn(el, 0.4 + i * 0.1, 0.4));
  await preload(deck);
  go.disabled = false; go.textContent = 'GO!';
  breathe(go, 1.05, 0.6);
  Platform.levelStart(n);
}

function preload(deck) {
  const srcs = [...new Set(deck.filter(c => c.content.src).map(c => c.content.src))];
  return Promise.all(srcs.map(src => new Promise(res => { const i = new Image(); i.onload = i.onerror = res; i.src = src; })));
}

function buildBoard(deck) {
  const board = $('board');
  LT.cancel(board); LT.set(board, { x: 0, y: 0 });
  board.innerHTML = '';
  S.cards = deck.map((d, i) => {
    const el = document.createElement('div');
    el.className = 'slot';
    el.innerHTML = `<div class="c3d"><div class="side back card-back"><img src="assets/ui/card_back_emblem.webp" alt=""></div>
      <div class="side front card-face${d.content.kind === 'text' ? ' word' : ''}">${renderContent(d.content)}</div>
      <span class="badge"><img src="assets/ui/glyph_check.webp" alt=""></span></div>`;
    const card = { ...d, el, c3d: el.firstElementChild, badge: el.querySelector('.badge'), pos: i, up: false, matched: false };
    LT.set(el, { alpha: 0 });
    el.addEventListener('pointerdown', e => { e.preventDefault(); Audio.unlock(); onCardTap(card); });
    board.appendChild(el);
    return card;
  });
  layout();
}

function renderContent(c) {
  if (c.kind === 'img') return `<img class="pic" src="${c.src}" alt="" draggable="false">`;
  if (c.kind === 'flag') return `<img class="flag" src="${c.src}" alt="" draggable="false">`;
  if (c.kind === 'text') return `<div class="word-text">${c.text}</div>`;
  return c.html;
}

/** Fit the grid into the board area: try every column count, keep the biggest cards. */
function layout() {
  const wrap = $('board-wrap'), W = wrap.clientWidth, H = wrap.clientHeight, n = S.cards.length;
  if (!n || !W || !H) return;
  const G = 0.16; // gap as a fraction of card width
  let best = { w: 0, cols: 1 };
  for (let cols = 2; cols <= Math.min(10, n); cols++) {
    const rem = n % cols;
    if (rem && rem < Math.ceil(cols / 2)) continue; // no nearly-empty last row
    const rows = Math.ceil(n / cols);
    const w = Math.min((W - 8) / (cols + G * (cols - 1)), (H - 8) / (rows * ASPECT + G * (rows - 1)));
    const score = w * (cols >= 3 ? 1.06 : 1); // narrow two-column boards look cramped
    if (score > (best.score || 0)) best = { w, cols, score };
  }
  const w = Math.min(best.w, 150), h = w * ASPECT, gap = w * G, cols = best.cols, rows = Math.ceil(n / cols);
  const gridH = rows * h + (rows - 1) * gap, top0 = (H - gridH) / 2;
  S.positions = [];
  for (let i = 0; i < n; i++) {
    const r = Math.floor(i / cols), inRow = r === rows - 1 ? n - r * cols : cols;
    const rowW = inRow * w + (inRow - 1) * gap, c = i - r * cols;
    S.positions.push({ x: (W - rowW) / 2 + c * (w + gap), y: top0 + r * (h + gap) });
  }
  S.cardW = w;
  const board = $('board');
  board.style.setProperty('--w', w + 'px');
  board.style.setProperty('--r', Math.round(w * 0.24) + 'px');
  for (const card of S.cards) {
    const p = S.positions[card.pos], s = card.el.style;
    s.width = w + 'px'; s.height = h + 'px'; s.left = p.x + 'px'; s.top = p.y + 'px';
    if (card.content.kind === 'text') { // size the word to fit the card
      const longest = Math.max(...card.content.text.split(' ').map(x => x.length));
      card.el.querySelector('.word-text').style.setProperty('--fs', Math.min(w * 0.25, (w * 0.86) / (longest * 0.56)) + 'px');
    }
  }
}

const cardCenter = card => { const p = S.positions[card.pos]; return { x: p.x + S.cardW / 2, y: p.y + S.cardW * ASPECT / 2 }; };

/** Deal: cards fly out of a deck below the board, spinning into place. */
function deal() {
  const wrap = $('board-wrap');
  const deck = { x: wrap.clientWidth / 2 - S.cardW / 2, y: wrap.clientHeight + 40 };
  Audio.play('deal');
  const step = Math.min(0.045, 0.7 / S.cards.length);
  S.cards.forEach((c, i) => {
    const p = S.positions[c.pos];
    const dx = deck.x - p.x, dy = deck.y - p.y;
    LT.set(c.el, { x: dx, y: dy, rotation: (Math.random() - 0.5) * 50, scale: 0.6, alpha: 1 });
    const path = new LTBezierPath([{ x: dx, y: dy }, { x: 0, y: -40 }, { x: dx * 0.5, y: dy - 120 }, { x: 0, y: 0 }]);
    LT.move(c.el, path, 0.5).setEaseOutCubic().setDelay(i * step);
    LT.rotateZ(c.el, 0, 0.5).setEaseOutBack().setDelay(i * step);
    LT.scale(c.el, 1, 0.5).setEaseOutBack().setDelay(i * step);
    if (i % 3 === 0) Audio.play('flipBack', { rate: 0.9 + Math.random() * 0.3, delay: i * step + 0.35, vol: 0.6 });
  });
  return wait((S.cards.length * step + 0.55) * 1000);
}

// ---------- play ----------
async function go() {
  closeOverlay('intro');
  Audio.play('go');
  await deal();
  S.busy = false;
  S.running = true;
  S.lastTick = performance.now();
  Platform.gameplayStart();
  requestAnimationFrame(tick);
}

/** Flip with a springy overshoot (Tweenline rotateY on the inner card). */
function flip(card, up, t = 0.42) {
  card.up = up;
  LT.cancel(card.c3d);
  return LT.rotateY(card.c3d, up ? 180 : 0, t).setEaseOutBack().setOvershoot(1.4);
}

function onCardTap(card) {
  if (!S.running || S.paused || S.busy || card.matched) return;
  if (card.up) { shake(card.el, 4, 0.25); return; }
  if (S.pending) resolvePending(); // tapping on flips the wrong pair back straight away
  if (card.up) return;
  flip(card, true);
  pop(card.el, 0.08, 0.3);
  Audio.play('flip', { rate: 0.95 + Math.random() * 0.15 });
  if (!S.first) { S.first = card; return; }
  const a = S.first, b = card;
  S.first = null;
  if (a.key === b.key) setTimeout(() => onMatch(a, b), 140); else setTimeout(() => onMiss(a, b), 120);
}

function onMatch(a, b) {
  a.matched = b.matched = true;
  S.matched++;
  S.streak++;
  S.matchPts += 1;
  const combo = Math.min(COMBO_MAX, S.streak - 1);
  S.comboPts += combo;
  for (const c of [a, b]) {
    c.el.classList.add('matched');
    pop(c.el, 0.22, 0.5);
    LT.cancel(c.badge); LT.set(c.badge, { scale: 0 });
    LT.scale(c.badge, 1, 0.4).setEaseOutBack().setDelay(0.15);
    const p = cardCenter(c);
    sparkles($('fx'), p.x, p.y, combo ? 10 : 6, S.cardW * 0.8);
  }
  const pb = cardCenter(b);
  floatText($('fx'), pb.x, pb.y - 10, '+1');
  if (combo > 0) {
    const pa = cardCenter(a);
    setTimeout(() => floatText($('fx'), pa.x, pa.y - 20, `Combo x${S.streak}  +${combo}`, 'combo'), 150);
    Audio.play('combo', { rate: 1 + Math.min(S.streak - 1, 6) * 0.07 });
  } else Audio.play('match');
  vibrate(15);
  updateHud(true);
  pop($('hud-pairs').parentElement, 0.15);
  if (S.matched === S.cfg.pairs) { S.running = false; setTimeout(win, 450); }
}

function onMiss(a, b) {
  S.misses++;
  S.streak = 0;
  a.el.classList.add('wrong'); b.el.classList.add('wrong');
  shake(a.el, 9); shake(b.el, 9);
  Audio.play('miss');
  vibrate([20, 40, 20]);
  const over = S.misses > S.cfg.pairs;
  if (over) { const p = cardCenter(b); floatText($('fx'), p.x, p.y, '-1', 'bad'); } // each miss over the allowance costs a point
  updateHud(true);
  shake($('stat-miss'), over ? 8 : 4, 0.35);
  const shuffleNow = S.cfg.shuffleEvery && S.misses % S.cfg.shuffleEvery === 0;
  S.pending = { a, b, shuffleNow, timer: setTimeout(resolvePending, MISS_FLIP_BACK) };
}

function resolvePending() {
  const p = S.pending; if (!p) return;
  clearTimeout(p.timer);
  S.pending = null;
  for (const c of [p.a, p.b]) { c.el.classList.remove('wrong'); flip(c, false, 0.34); }
  Audio.play('flipBack');
  if (p.shuffleNow) shuffleCards();
}

/** Twist: the face-down cards swap places, flying along curved paths. */
function shuffleCards() {
  const down = S.cards.filter(c => !c.matched && !c.up);
  const before = new Map(down.map(c => [c, { ...S.positions[c.pos] }]));
  const slots = down.map(c => c.pos);
  for (let i = slots.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [slots[i], slots[j]] = [slots[j], slots[i]]; }
  down.forEach((c, i) => { c.pos = slots[i]; });
  S.busy = true;
  toast('Shuffle!', 'assets/ui/icon_shuffle.webp');
  Audio.play('shuffle');
  setTimeout(() => {
    layout(); // new left/top; transforms carry each card from its old spot
    down.forEach((c, i) => {
      const o = before.get(c), n = S.positions[c.pos];
      const dx = o.x - n.x, dy = o.y - n.y;
      LT.cancel(c.el); LT.set(c.el, { x: dx, y: dy, scale: 1, rotation: 0 });
      const lift = -60 - Math.random() * 60;
      const path = new LTBezierPath([{ x: dx, y: dy }, { x: 0, y: lift }, { x: dx, y: dy + lift }, { x: 0, y: 0 }]);
      LT.move(c.el, path, 0.55).setEaseInOutCubic().setDelay(i * 0.02);
      LT.rotateZ(c.el, (Math.random() - 0.5) * 30, 0.27).setEaseOutQuad().setLoopPingPong(1).setDelay(i * 0.02);
    });
    setTimeout(() => { S.busy = false; }, 650 + down.length * 20);
  }, 300);
}

// ---------- timer ----------
function tick(now) {
  if (!S.running) return;
  const dt = Math.min(0.25, (now - S.lastTick) / 1000);
  S.lastTick = now;
  if (!S.paused && !S.busy) {
    S.timeLeft = Math.max(0, S.timeLeft - dt);
    const sec = Math.ceil(S.timeLeft);
    if (sec !== S.seconds) {
      S.seconds = sec;
      if (sec <= LOW_TIME && sec > 0) {
        pop($('timer-text'), sec <= 5 ? 0.35 : 0.2, 0.35);
        if (sec <= 5) { Audio.play('tick', { rate: 1 + (5 - sec) * 0.06 }); shake($('timer-bar'), 3, 0.25); }
      }
    }
    if (!S.low && S.timeLeft <= LOW_TIME) { S.low = true; Audio.setMusicRate(1.12); }
    updateTimer();
    if (S.timeLeft <= 0) { timeUp(); return; }
  }
  requestAnimationFrame(tick);
}
function stopTimer() { S.running = false; }

function updateTimer() {
  if (!S.cfg) return;
  const t = Math.ceil(S.timeLeft), frac = S.timeLeft / S.cfg.time;
  $('timer-text').textContent = `${Math.floor(t / 60)}:${String(t % 60).padStart(2, '0')}`;
  $('timer-fill').style.width = (frac * 100).toFixed(1) + '%';
  const low = S.timeLeft <= LOW_TIME;
  $('timer-bar').className = 'bar ' + (low ? 'c-pink' : frac < 0.5 ? '' : 'c-green');
  document.querySelector('.timer').classList.toggle('low', low);
}

function timeUp() {
  stopTimer();
  if (S.pending) resolvePending();
  if (S.first) { flip(S.first, false); S.first = null; }
  Audio.setMusicRate(1);
  Audio.play('timeup'); Audio.play('voiceFail', { delay: 0.35 }); Audio.duck(2);
  vibrate(200);
  Platform.gameplayStop();
  // the hidden cards droop
  S.cards.filter(c => !c.matched).forEach((c, i) => LT.rotateZ(c.el, (i % 2 ? 6 : -6), 0.4).setEaseOutBack().setDelay(i * 0.02));
  $('tu-left').textContent = S.cfg.pairs - S.matched;
  const left = lives.lose();
  $('tu-lives-text').textContent = left > 0 ? `You lost a life · ${left} left` : 'You lost your last life!';
  $('tu-retry-label').textContent = left > 0 ? 'RETRY' : 'OK';
  $('life-time').textContent = LIFE_TIME; $('life-cost').textContent = LIFE_COST; $('life-points').textContent = LIFE_POINTS;
  $('btn-buy-life').disabled = Save.data.coins < LIFE_COST;
  openOverlay('timeup');
  // the heart that was just lost drops in grey
  const lost = $('tu-lives').querySelector('.heart.empty');
  if (lost) { LT.set(lost, { scale: 1.7 }); LT.scale(lost, 1, 0.55).setEaseOutBounce().setDelay(0.45); }
  const clock = $('tu-clock');
  LT.cancel(clock); LT.set(clock, { rotation: 0, scale: 1 });
  LT.rotateZ(clock, 18, 0.9).setEaseShake().setDelay(0.4);
}

/** Buy a life: +1 life, and on the time's-up screen it also gives extra time to carry on. */
function buyLife(continueLevel) {
  if (!lives.buy(wallet)) {
    toast('Not enough coins', 'assets/ui/icon_coin.webp'); Audio.play('denied'); shake($('hud-coin-pill'), 8);
    return false;
  }
  Audio.play('coinBig');
  toast(`+1 life · -${LIFE_POINTS} points`, 'assets/ui/icon_heart.webp');
  document.querySelectorAll('.lives').forEach(el => pop(el, 0.2));
  if (continueLevel) continueWithTime(LIFE_TIME);
  return true;
}

/** No lives: locked until tomorrow (or until a life is bought). */
let lockTimer = 0;
function showLockout() {
  closeOverlay('timeup');
  $('lock-cost').textContent = LIFE_COST; $('lock-points').textContent = LIFE_POINTS;
  const tickLock = () => {
    if (lives.canPlay) { hideLockout(true); return; }   // midnight passed
    $('lock-countdown').textContent = lives.resetCountdown();
    $('btn-lock-buy').disabled = Save.data.coins < LIFE_COST;
  };
  tickLock();
  clearInterval(lockTimer); lockTimer = setInterval(tickLock, 1000);
  openOverlay('lockout');
}
function hideLockout(play) {
  clearInterval(lockTimer);
  closeOverlay('lockout');
  if (play) startLevel(Save.data.level);
}

function continueWithTime(seconds) {
  closeOverlay('timeup');
  S.cards.forEach(c => LT.rotateZ(c.el, 0, 0.3).setEaseOutBack());
  S.timeLeft = seconds;
  S.low = false;
  S.running = true;
  S.lastTick = performance.now();
  pop($('timer-bar'), 0.1);
  Platform.gameplayStart();
  requestAnimationFrame(tick);
}

// ---------- win ----------
function levelScore() {
  const timeBonus = Math.floor(S.timeLeft / TIME_BONUS_EVERY);
  const penalty = Math.max(0, S.misses - S.cfg.pairs);
  return { timeBonus, penalty, total: Math.max(0, S.matchPts + S.comboPts + timeBonus - penalty) };
}

async function win() {
  stopTimer();
  Audio.setMusicRate(1);
  Platform.gameplayStop();
  const n = S.cfg.n, sc = levelScore();
  const stars = S.misses <= Math.ceil(S.cfg.pairs * 0.4) ? 3 : S.misses <= S.cfg.pairs ? 2 : 1;
  const coins = S.cfg.pairs + stars * 3;
  const totalBefore = Save.data.total;
  Save.data.total += sc.total;
  Save.data.best = Math.max(Save.data.best, sc.total);
  Save.data.level = n + 1;
  Save.data.highestLevel = Math.max(Save.data.highestLevel, n + 1);
  Save.write();
  Platform.levelComplete(n, sc.total);
  vuma.levelComplete({ level: n, points: sc.total, total: Save.data.total });   // Vuma leaderboard
  Platform.submitScore(Save.data.total);

  // celebration wave across the board
  S.cards.forEach(c => {
    const p = cardCenter(c);
    const d = (p.x + p.y) / 900;
    LT.moveY(c.el, -18, 0.5).setEasePunch().setDelay(d);
  });
  Audio.play('win'); Audio.duck(2.5);
  await wait(700);

  $('w-pairs').textContent = '+' + S.matchPts;
  $('w-combo').textContent = '+' + S.comboPts;
  $('w-time').textContent = '+' + sc.timeBonus;
  $('w-miss').textContent = sc.penalty ? '-' + sc.penalty : '0';
  $('w-coins').textContent = coins;
  const imgs = [...$('win-stars').querySelectorAll('img')];
  imgs.forEach(i => { i.src = 'assets/ui/icon_star_empty.webp'; LT.cancel(i); LT.set(i, { scale: 1, rotation: 0 }); });
  openOverlay('win');
  dropIn(document.querySelector('#win .ribbon'), 0.15, 80);
  document.querySelectorAll('#win .breakdown > div').forEach((row, i) => slideIn(row, 0.35 + i * 0.07));
  countUp($('w-level'), 0, sc.total, 0.7, 0.8);
  countUp($('w-total'), totalBefore, Save.data.total, 0.9, 0.95);
  imgs.forEach((im, i) => {
    if (i >= stars) return;
    LT.delayedCall(0.55 + i * 0.3, () => {
      im.src = 'assets/ui/icon_star.webp';
      LT.set(im, { scale: 0, rotation: -60 });
      LT.scale(im, 1, 0.45).setEaseOutBack().setOvershoot(2);
      LT.rotateZ(im, 0, 0.45).setEaseOutBack();
      Audio.play('star', { rate: 1 + i * 0.12 });
      const r = im.getBoundingClientRect(), fr = $('win-fx').getBoundingClientRect();
      sparkles($('win-fx'), r.left - fr.left + r.width / 2, r.top - fr.top + r.height / 2, 8, 60);
    });
  });
  LT.delayedCall(0.6 + stars * 0.3, () => {
    if (stars === 3) Audio.play(Math.random() < 0.5 ? 'voiceWow' : 'voiceWow2');
    else if (stars === 2) Audio.play('voiceCool');
  });
  // coins fly up into the wallet
  LT.delayedCall(1.4, () => {
    const sprites = Math.min(10, coins), per = coins / sprites;
    let landed = 0;
    const start = Save.data.coins;
    flyCoins($('w-coins-ico'), $('hud-coin-pill'), sprites, i => {
      landed++;
      const now = start + Math.round(per * landed);
      $('hud-coins').textContent = landed === sprites ? start + coins : now;
      pop($('hud-coin-pill'), 0.2, 0.25);
      Audio.play('coin', { rate: 0.95 + landed * 0.03, vol: 0.8 });
    });
    Save.data.coins = start + coins; Save.write();
  });
  const next = $('btn-next');
  popIn(next, 1.2, 0.45).setOnComplete(() => breathe(next, 1.05, 0.6));
}

// ---------- power-ups ----------
function spend(n) {
  if (Save.data.coins < n) {
    toast('Not enough coins', 'assets/ui/icon_coin.webp');
    Audio.play('denied');
    shake($('hud-coin-pill'), 8);
    return false;
  }
  Save.data.coins -= n; Save.write(); updateHud();
  pop($('hud-coin-pill'), 0.2);
  Audio.play('coinBig');
  return true;
}

/** Peek: hidden cards flip up in a ripple from the centre, then back. */
function peek() {
  if (!S.running || S.paused || S.busy) return;
  if (!spend(PEEK_COST)) return;
  if (S.pending) resolvePending();
  const hidden = S.cards.filter(c => !c.matched && !c.up);
  const wrap = $('board-wrap'), cx = wrap.clientWidth / 2, cy = wrap.clientHeight / 2;
  S.busy = true;
  Audio.play('peek');
  hidden.forEach(c => {
    const p = cardCenter(c), d = Math.hypot(p.x - cx, p.y - cy) / 1400;
    LT.delayedCall(d, () => { flip(c, true, 0.36); });
    LT.delayedCall(1.5 + d, () => { flip(c, false, 0.36); });
  });
  setTimeout(() => { hidden.forEach(c => { c.up = false; }); S.busy = false; }, 2100);
}

/** Hint: one hidden pair lights up and shows briefly. */
function hint() {
  if (!S.running || S.paused || S.busy) return;
  if (S.pending) resolvePending();
  const left = S.cards.filter(c => !c.matched && !c.up && (!S.first || c.key !== S.first.key));
  // prefer the partner of the card that's already turned over
  let pair = S.first ? S.cards.filter(c => c.key === S.first.key && c !== S.first && !c.matched) : null;
  if (!pair || !pair.length) {
    const keys = [...new Set(left.map(c => c.key))].filter(k => left.filter(c => c.key === k).length === 2);
    if (!keys.length) return;
    const k = keys[Math.floor(Math.random() * keys.length)];
    pair = left.filter(c => c.key === k);
  }
  if (!spend(HINT_COST)) return;
  S.busy = true;
  Audio.play('peek', { rate: 1.2 });
  pair.forEach(c => { c.el.classList.add('glow'); flip(c, true); pop(c.el, 0.15, 0.5); });
  setTimeout(() => { pair.forEach(c => { c.el.classList.remove('glow'); flip(c, false); }); setTimeout(() => { S.busy = false; }, 380); }, 1100);
}

// ---------- overlays ----------
function openOverlay(id) {
  const o = $(id);
  show(o);
  LT.cancel(o); LT.set(o, { alpha: 0 }); LT.alpha(o, 1, 0.2);
  panelIn(o.querySelector('.panel'));
  Audio.play('popup');
}
function closeOverlay(id) { show(id, false); }

function openPause(fromStart = false) {
  if (!fromStart) { if (!S.running) return; S.paused = true; }
  $('pause-title').textContent = fromStart ? 'Settings' : 'Paused';
  show('btn-resume', !fromStart); show('btn-home', !fromStart);
  syncToggles();
  openOverlay('pause');
}
function closePause() {
  closeOverlay('pause');
  if (S.running) { S.paused = false; S.lastTick = performance.now(); }
}
function syncToggles() {
  $('tgl-sound').setAttribute('aria-pressed', Save.data.sound);
  $('tgl-music').setAttribute('aria-pressed', Save.data.music);
  $('tgl-vibration').setAttribute('aria-pressed', Save.data.vibration);
}

// ---------- HUD / fx ----------
function updateHud(animate = false) {
  $('hud-coins').textContent = Save.data.coins;
  if (!S.cfg) return;
  const score = S.matchPts + S.comboPts - Math.max(0, S.misses - S.cfg.pairs);
  if (animate && score !== S.shownScore) {
    countUp($('hud-score'), S.shownScore, score, 0.35);
    pop($('hud-score').parentElement, 0.18);
  } else $('hud-score').textContent = score;
  S.shownScore = score;
  $('hud-pairs').textContent = `${S.matched}/${S.cfg.pairs}`;
  $('hud-misses').textContent = `${S.misses}/${S.cfg.pairs}`;
  $('stat-miss').classList.toggle('over', S.misses > S.cfg.pairs);
  $('btn-peek').disabled = Save.data.coins < PEEK_COST;
  $('btn-hint').disabled = Save.data.coins < HINT_COST;
  updateTimer();
}

let toastT = 0;
function toast(msg, icon) {
  const t = $('toast');
  t.innerHTML = (icon ? `<img src="${icon}" alt="">` : '') + `<span>${msg}</span>`;
  show(t);
  popIn(t, 0, 0.35, 0.3);
  clearTimeout(toastT);
  toastT = setTimeout(() => { LT.alpha(t, 0, 0.2).setOnComplete(() => show(t, false)); }, 1100);
}

// ---------- boot ----------
function boot() {
  Save.load();
  Platform.init();
  $('peek-cost').textContent = PEEK_COST;
  $('hint-cost').textContent = HINT_COST;
  tap('btn-play', () => { if (lives.canPlay) startLevel(Save.data.level); else showLockout(); }, 'go');
  tap('btn-go', go, 'go');
  tap('btn-next', () => { closeOverlay('win'); startLevel(Save.data.level); });
  tap('btn-retry', () => { closeOverlay('timeup'); if (lives.canPlay) startLevel(S.cfg.n); else showLockout(); });
  tap('btn-buy-life', () => buyLife(true));
  tap('btn-lock-buy', () => {
    // ran out of time on the last life: the bought life's extra time lets them finish the level
    const stuck = !$('game').classList.contains('hidden') && S.cfg && S.timeLeft <= 0 && S.matched < S.cfg.pairs;
    if (!buyLife(false)) return;
    if (stuck) { clearInterval(lockTimer); closeOverlay('lockout'); continueWithTime(LIFE_TIME); }
    else hideLockout(true);
  });
  tap('btn-lock-home', () => { hideLockout(false); showStart(); });
  tap('btn-peek', peek);
  tap('btn-hint', hint);
  tap('btn-pause', () => openPause(false));
  tap('btn-start-settings', () => openPause(true));
  tap('btn-pause-close', closePause);
  tap('btn-resume', closePause);
  tap('btn-home', () => { closeOverlay('pause'); Platform.gameplayStop(); showStart(); });
  tap('tgl-sound', () => { Save.data.sound = !Save.data.sound; Save.write(); syncToggles(); });
  tap('tgl-music', () => { Save.data.music = !Save.data.music; Save.write(); Audio.setMusicOn(Save.data.music); syncToggles(); });
  tap('tgl-vibration', () => { Save.data.vibration = !Save.data.vibration; Save.write(); syncToggles(); vibrate(30); });
  tap('btn-reset', () => { closeOverlay('pause'); openOverlay('confirm'); });
  tap('btn-reset-no', () => { closeOverlay('confirm'); openOverlay('pause'); });
  tap('btn-reset-yes', () => { closeOverlay('confirm'); Save.reset(); S.cfg = null; stopTimer(); showStart(); toast('Game reset'); }, 'denied');
  window.addEventListener('resize', () => { if (S.cards.length) layout(); });
  document.addEventListener('visibilitychange', () => { if (document.hidden && S.running && !S.paused) openPause(false); });
  // audio unlocks on the first touch anywhere
  window.addEventListener('pointerdown', () => { Audio.unlock(); Audio.music($('start').classList.contains('hidden') ? 'game' : 'menu'); }, { once: true });
  updateHud();
  renderLives();
  showStart();
  window.__mem = { S, Save, startLevel, go, levelConfig, Audio, lives }; // test / debug handle
}
boot();

// Debug / automation hooks
window.__game = { S, Save, lives, startLevel, go, win };
