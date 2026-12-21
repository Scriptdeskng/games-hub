// Putt Party - 3D mini-golf for Vuma Games. HTML5 + three.js, no engine, no ads.
// One hole at a time. Slingshot controls (as studied in Golf Battle): grab the ball, pull back, let go. Pull further
// for more power (power = pull squared), and the dotted line shows where the ball goes, including one bank off a rail.
// Each hole allows 3-5 strokes; fewer strokes earn more points, plus bonuses for reaching the green early,
// staying out of sand and water, and holing out inside the time limit. Run out of strokes and you get a small
// consolation score based on how close the ball finished. A course (level) is passed by reaching its target score.
// Art: Grab3D mini-golf models (assets/models, CC0) placed by src/world.js. UI: the Golf UI kit + KUI icons (assets/ui).
// Motion: Tweenline.
// Sound: only MP3s converted from our UI SFX, HyperCasual Voice & SFX and Hyper Casual Sounds packs.
// Lives: Vuma rules (src/vuma-lives.js) - run out of strokes on a hole and you lose a life.
import { Save } from './save.js';
import { Audio, vibrate } from './audio.js';
import { LT, pop, shake, popIn, countUp, bob, breathe, sparkles, floatText, flyCoins } from './juice.js';
import { VumaLives } from './vuma-lives.js';
import { VumaScore } from './vuma-score.js';
import { W, H, el, img, icon, place, canvas, scale as stageScale, gameStage, popStage, stageY, toStage, stagePos, button, panel, popup, ptext, popups, anyPopup, closeAllPopups, toggleRow, onFit } from './ui.js';
import { courseData, strokePoints, COURSES } from './courses.js';
import { Hole, CUP_R, R, SURF, dirWorld } from './hole.js';
import { World } from './world.js';

// Vuma score events (see src/vuma-score.js). Standalone when the Vuma launch parameters are absent.
const vuma = new VumaScore({ storeKey: 'puttparty' });

// ---------- tuning ----------
const LIFE_COST = 60;        // coins per bought life
const LIFE_POINTS = 150;     // leaderboard points taken off per bought life
const LIFE_STROKES = 2;      // a bought life gives this many extra strokes on the hole
const BONUS = 50;            // each bonus: on the green, no hazards, under time
const CONSOLATION = 60;      // most a missed hole can earn (ball right at the cup)
const COINS_PASS = 20, COINS_PER_STAR = 10, COINS_ACE = 15;
// slingshot (Golf Battle numbers, scaled from a 750-px-wide screen to our 1080-wide stage)
const GRAB_PX = 209;         // grab the ball within this radius (145 px @ 750)
const MAX_DRAG_PX = 518;     // a pull this long is full power (360 px @ 750; 80% on 4:3 tablets)
const CANCEL_BELOW = 0.06;   // a pull this weak is cancelled
const BANDS = [[0.52, 0x6fe25a, 'green'], [0.79, 0xffd23f, 'yellow'], [0.94, 0xff9a2e, 'orange'], [1.01, 0xff4f5e, 'red']];
const STEP = 1 / 120;

const portal = window.GamePortal || {};
const Platform = {};
for (const k of ['init', 'gameplayStart', 'gameplayStop', 'levelStart', 'levelComplete', 'submitScore', 'livesChanged'])
  Platform[k] = (...a) => { try { portal[k] && portal[k](...a); } catch (e) { console.warn('[portal]', e); } };
const wait = ms => new Promise(r => setTimeout(r, ms));
const fmt = n => n.toLocaleString('en-US');

Save.load();

// =====================================================================================================
// World + screens
// =====================================================================================================
const world = new World(canvas);
const hud = el('div', 'hud', gameStage);
const fx = el('div', 'fx', gameStage);
const menu = el('div', 'screen menu', gameStage);
const play = el('div', 'screen play hidden', gameStage);

// ---------- top bar (menu + game) ----------
function pill(parent, cls, ic, x, w, plus, onTap) {
  const p = place(el('div', 'pill ' + cls, parent), x, 20, w, 96);
  icon(ic, 'pill-icon', p);
  const n = el('div', 'pill-num', p, '0');
  if (plus) { const b = el('div', 'pill-plus', p); img('icon_plus', '', b); }
  p.addEventListener('click', e => { e.stopPropagation(); Audio.unlock(); Audio.play('button'); onTap(); });
  p.num = n;
  return p;
}
const livesPill = pill(hud, 'lives-pill', 'heart', 16, 250, true, () => livesPopup(false));
const coinsPill = pill(hud, 'coins-pill', 'coin', 282, 300, true, () => coinsInfo());
const homeBtn = button(hud, { skin: 'round-blue', icon: 'home', x: 966, y: 16, w: 100, h: 100, onTap: () => leaveConfirm() });
const setBtn = button(hud, { skin: 'round-blue', icon: 'settings', x: 966, y: 16, w: 100, h: 100, onTap: () => openSettings() });

// ---------- game HUD ----------
const titleCard = place(el('div', 'title-card', play), 16, 128, 310, 72);
const titleText = el('div', 'title-text', titleCard);
const scoreBar = place(el('div', 'score-bar', play), 336, 128, 512, 72);
const scoreFill = el('div', 'score-fill', scoreBar);
const scoreMark = el('div', 'score-mark', scoreBar);
const scoreText = el('div', 'score-text', scoreBar);
const strokesRow = place(el('div', 'strokes-row', play), 18, 210, 420, 60);
const timerPill = place(el('div', 'chip timer-chip', play), 858, 128, 206, 72);
icon('clock', 'chip-icon', timerPill);
const timerText = el('span', 'chip-text', timerPill, '30');
const windPill = place(el('div', 'chip wind-chip', play), 820, 210, 244, 62);
const windArrow = icon('arrow', 'wind-arrow', windPill);
const windText = el('span', 'chip-text', windPill, 'CALM');

// swing controls
const powerBox = place(el('div', 'power', play), 986, 1330, 74, 430);
const powerFill = el('div', 'power-fill', powerBox);
const powerTick = el('div', 'power-tick', powerBox);
const powerPct = el('div', 'power-pct', powerBox, '');
const hint = place(el('div', 'hint hidden', play), 60, 1800, 900, 90);

// ---------- menu ----------
const logo = img('logo', 'logo', menu); place(logo, 140, 200, 800, 384);
const menuCard = panel(menu, 'menu-card', 160, 690, 760, 400);
const menuMedal = img('kit/med_meadow', 'menu-medal', menuCard);
const menuCourse = el('div', 'menu-course', menuCard);
const menuName = el('div', 'menu-name', menuCard);
const menuStats = el('div', 'menu-stats', menuCard);
const playBtn = button(menu, { skin: 'green', text: 'PLAY', x: 240, y: 1180, w: 600, h: 230, cls: 'big', onTap: () => startCourse(Save.data.course) });

// =====================================================================================================
// Lives + wallet (Vuma rules)
// =====================================================================================================
const lives = new VumaLives({
  game: 'puttparty', lifeCost: LIFE_COST, pointCost: LIFE_POINTS,
  onChange: st => { refreshHud(); Platform.livesChanged(st); },
});
const wallet = {
  coins: () => Save.data.coins,
  spendCoins: n => { Save.data.coins -= n; Save.write(); refreshHud(); },
  // points can't go below zero, so a penalty bigger than the total is kept as debt and paid from the next course
  losePoints: n => { vuma.penalty(n); const t = Save.data.total; Save.data.total = Math.max(0, t - n); Save.data.debt += Math.max(0, n - t); Save.write(); refreshHud(); Platform.submitScore(Save.data.total); },
};

function refreshHud() {
  livesPill.num.textContent = lives.total;
  livesPill.classList.toggle('empty', lives.total === 0);
  coinsPill.num.textContent = fmt(Save.data.coins);
}

// =====================================================================================================
// State
// =====================================================================================================
const S = {
  mode: 'menu',          // menu | intro | aim | charge | roll | wait | result
  run: 0,                // bumps on every course start / menu, so stale timers can bail out
  course: null, n: 1, hi: 0,
  hole: null, ball: null, t: 0, acc: 0,
  angle: 0, power: 0, chargeT: 0,
  strokes: 0, allowed: 0, extra: 0,
  elapsed: 0, hazards: 0, greenBy: 0,
  score: 0, log: [], aces: 0,
};

// =====================================================================================================
// Menu
// =====================================================================================================
function showMenu() {
  S.run++;
  closeAllPopups();
  S.mode = 'menu';
  menu.classList.remove('hidden'); play.classList.add('hidden');
  homeBtn.classList.add('hidden'); setBtn.classList.remove('hidden');
  world.setSafe(stageY(1000), 0);
  const n = Save.data.course, c = courseData(n);
  // the menu shows the first hole of the next course, slowly circling
  loadHole(c, 0, S.run);
  menuCourse.textContent = `COURSE ${n}`;
  menuMedal.src = `assets/ui/kit/med_${c.theme}.webp`;
  menuName.textContent = c.name.toUpperCase();
  menuStats.innerHTML = '';
  for (const [label, value] of [['POINTS', fmt(Save.data.total)], ['HOLES', c.holes.length], ['ACES', Save.data.aces]]) {
    const s = el('div', 'stat', menuStats); el('div', 'stat-value', s, String(value)); el('div', 'stat-label', s, label);
  }
  refreshHud();
  Audio.music('menu');
  LT.cancel(logo); LT.set(logo, { scale: 0.3, alpha: 0 });
  LT.alpha(logo, 1, 0.2);
  LT.scale(logo, 1, 0.8).setEaseOutElastic().setOnComplete(() => bob(logo, 10, 2.2));
  popIn(menuCard, 0.15); popIn(playBtn, 0.3).setOnComplete(() => breathe(playBtn, 1.05, 0.9));
  Platform.gameplayStop();
}

function openSettings() {
  popup({ title: 'SETTINGS', icon: 'settings', h: 760, close: true, build: (box, p) => {
    toggleRow(box, 'Sound', 120, Save.data.sound, v => { Save.data.sound = v; Save.write(); });
    toggleRow(box, 'Music', 260, Save.data.music, v => { Save.data.music = v; Save.write(); Audio.setMusicOn(v); });
    toggleRow(box, 'Vibration', 400, Save.data.vibration, v => { Save.data.vibration = v; Save.write(); });
    button(box, { skin: 'grey', text: 'RESET GAME', x: 180, y: 570, w: 500, h: 140, onTap: () => {
      p.close();
      popup({ title: 'RESET?', icon: 'info', iconSkin: 'red', h: 620, close: true, build: (b2, p2) => {
        ptext(b2, 'Start again from course 1? Your points and coins are wiped. Lives are not refilled.', 120);
        button(b2, { skin: 'red', text: 'RESET', x: 180, y: 400, w: 500, h: 150, onTap: () => { Save.reset(); vuma.reset(); p2.close(); showMenu(); } });
      } });
    } });
  } });
}

function coinsInfo() {
  popup({ title: 'COINS', banner: 'banner_chest', h: 700, close: true, build: box => {
    ptext(box, `You have ${fmt(Save.data.coins)} coins.`, 120, 'big');
    ptext(box, `Pass a course: +${COINS_PASS} coins, +${COINS_PER_STAR} per star.\nHole-in-one: +${COINS_ACE} coins.\nA life costs ${LIFE_COST} coins and ${LIFE_POINTS} points.`, 240);
  } });
}

function livesPopup(locked) {
  const p = popup({ title: locked ? 'OUT OF LIVES' : 'LIVES', icon: locked ? 'clock' : 'heart', iconSkin: locked ? 'red' : 'blue', h: 860, close: true, build: (box, p) => {
    const info = ptext(box, '', 110, 'big');
    const sub = ptext(box, '', 220);
    const upd = () => {
      info.textContent = lives.total ? `Lives: ${lives.total}` : 'No lives left today';
      sub.textContent = `${lives.free} free + ${lives.bought} bought. Free lives refill to ${lives.maxFree} at midnight (in ${lives.resetCountdown()}).\nRunning out of strokes on a hole costs a life.`;
    };
    upd(); p.timer = setInterval(upd, 1000);
    button(box, { skin: 'orange', text: `BUY A LIFE · ${LIFE_COST}`, sub: `-${LIFE_POINTS} points`, x: 130, y: 510, w: 600, h: 170, sound: null, onTap: () => { if (buyLife()) upd(); } });
  }, onClose: () => clearInterval(p.timer) });
  return p;
}
const showLockout = () => livesPopup(true);

function buyLife() {
  if (!lives.buy(wallet)) {
    Audio.play('denied');
    popup({ title: 'NOT ENOUGH COINS', icon: 'coin', iconSkin: 'red', h: 560, close: true, build: box => {
      ptext(box, `You need ${LIFE_COST - Save.data.coins} more coins. Pass courses and sink holes-in-one to earn coins.`, 130);
    } });
    return false;
  }
  Audio.play('coinBig');
  refreshHud(); pop(livesPill, 0.2, 0.4);
  return true;
}

function leaveConfirm() {
  if (anyPopup()) return;
  popup({ title: 'LEAVE COURSE?', icon: 'home', h: 600, close: true, build: (box, p) => {
    ptext(box, 'Your score on this course will be lost.', 130);
    button(box, { skin: 'red', text: 'LEAVE', x: 100, y: 350, w: 320, h: 150, onTap: () => showMenu() });
    button(box, { skin: 'green', text: 'STAY', x: 440, y: 350, w: 320, h: 150, onTap: () => p.close() });
  } });
}

// =====================================================================================================
// Course + hole
// =====================================================================================================
function startCourse(n) {
  if (!lives.canPlay) return showLockout();
  S.run++;
  closeAllPopups();
  LT.cancel(playBtn); LT.cancel(logo);
  S.n = n; S.course = courseData(n); S.score = 0; S.log = []; S.aces = 0;
  menu.classList.add('hidden'); play.classList.remove('hidden');
  homeBtn.classList.remove('hidden'); setBtn.classList.add('hidden');
  layoutSafe();
  Audio.music(S.course.theme);
  Platform.levelStart(n); Platform.gameplayStart();
  updateScore(true);
  startHole(0);
}

function layoutSafe() { world.setSafe(stageY(290), innerHeight - stageY(1760)); }
onFit(() => { if (S.mode !== 'menu') layoutSafe(); });

/** Build hole i of a course (loads its models first). Resolves false if something else started meanwhile. */
async function loadHole(course, i, run) {
  const hole = new Hole(course.holes[i]);
  if (!world.models[hole.tiles[0].model]) loading(true);
  await world.preload(course.holes.map(h => (h === course.holes[i] ? hole : new Hole(h))));
  if (S.run !== run) return false;
  await world.build(hole, course.theme);
  loading(false);
  if (S.run !== run) return false;
  S.hi = i;
  S.hole = hole;
  S.ball = hole.newBall();
  S.t = 0; S.acc = 0;
  world.ballSquash = 1;
  world.ballMesh.visible = true;
  world.ballMesh.scale.setScalar(1);
  world.hideAim();
  world.setPutter(S.ball, 0, 0, false);
  S.angle = hole.teeAngle();
  return true;
}
const loadingPill = place(el('div', 'loading hidden', gameStage, 'LOADING…'), 340, 900, 400, 110);
function loading(on) { loadingPill.classList.toggle('hidden', !on); }

/** Aim suggestion after a shot: towards the middle of the next tile along the lane. */
function laneAngle() {
  const h = S.hole, b = S.ball, at = h.tileAt(b.x, b.z);
  let i = at ? h.tiles.indexOf(at.t) : 0;
  const next = h.tiles[Math.min(h.tiles.length - 1, i + 1)];
  const tx = i >= h.tiles.length - 2 ? h.cupPos.x : next.x, tz = i >= h.tiles.length - 2 ? h.cupPos.z : next.z;
  if (Math.hypot(tx - b.x, tz - b.z) < 0.05) return S.angle;
  return Math.atan2(tx - b.x, -(tz - b.z));
}

async function startHole(i) {
  const run = S.run;
  S.mode = 'intro';
  setControls(false);
  if (!(await loadHole(S.course, i, run))) return;
  const h = S.hole, def = h.def;
  S.strokes = 0; S.extra = 0; S.allowed = def.strokes; S.elapsed = 0; S.hazards = 0; S.greenBy = 0;
  titleText.textContent = `HOLE ${i + 1}/${S.course.holes.length} · PAR ${def.par}`;
  drawStrokes(); drawWind(); drawTimer();
  // banner over the overview, then the camera swoops down behind the ball
  const bn = place(el('div', 'banner', fx), 140, 560, 800, 330);
  el('div', 'banner-title', bn, `HOLE ${i + 1}`);
  el('div', 'banner-sub', bn, `PAR ${def.par} · ${def.strokes} STROKES`);
  el('div', 'banner-sub2', bn, h.wind ? `WIND ${windKmh()} km/h · ${def.time}s bonus` : `Hole it in ${def.time}s for a bonus`);
  LT.set(bn, { scale: 0.2, alpha: 0 }); LT.alpha(bn, 1, 0.15); LT.scale(bn, 1, 0.5).setEaseOutBack().setOvershoot(1.6);
  Audio.play('popup');
  if (i === 0) setTimeout(() => S.run === run && Audio.play('voiceStart'), 300);
  await wait(1900);
  LT.scale(bn, 0.6, 0.25).setEaseInBack(); LT.alpha(bn, 0, 0.25).setOnComplete(() => bn.remove());
  if (S.run !== run) return;
  world.flyTo(S.ball, S.angle, 1.0, LT);
  await wait(1000);
  if (S.run !== run) return;
  S.mode = 'aim';
  setControls(true);
  Tut.holeStart();
}

function windKmh() { const w = S.hole.wind; return w ? Math.round(Math.hypot(w.x, w.z) * 30) : 0; }

// ---------- HUD bits ----------
function drawStrokes() {
  strokesRow.innerHTML = '';
  const total = S.allowed;
  for (let i = 0; i < total; i++) {
    const d = img('kit/ball', 'sball' + (i < S.strokes ? ' used' : '') + (i >= S.hole.def.strokes ? ' extra' : ''), strokesRow);
    d.style.left = i * 56 + 'px';
  }
}
function drawWind() {
  const w = S.hole.wind;
  windPill.classList.toggle('hidden', !w);
  if (!w) { windText.textContent = 'NO WIND'; windArrow.style.rotate = '0deg'; return; }
  windText.textContent = `${windKmh()} km/h`;
  windArrow.style.rotate = Math.atan2(w.z, w.x) * 180 / Math.PI + 'deg';
}
function drawTimer() {
  const left = Math.max(0, Math.ceil(S.hole.def.time - S.elapsed));
  if (timerText.textContent !== String(left)) {
    timerText.textContent = left;
    if (left <= 5 && left > 0 && S.mode !== 'intro') { Audio.play('tick', { vol: 0.5 }); pop(timerPill, 0.12, 0.3); }
  }
  timerPill.classList.toggle('late', left <= 5);
  timerPill.classList.toggle('over', left === 0);
}
function updateScore(snap) {
  const c = S.course, k = Math.min(1, S.score / c.target);
  scoreFill.style.width = `calc(${k * 100}% - ${k * 24}px)`;
  scoreText.textContent = `${fmt(S.score)} / ${fmt(c.target)}`;
  scoreBar.classList.toggle('done', S.score >= c.target);
  if (!snap) pop(scoreBar, 0.06, 0.4);
}
function setControls(on) {
  for (const b of [powerBox, viewBtn]) b && b.classList.toggle('off', !on);
  if (!on) { world.hideAim(); setPower(0); }
}
const band = p => BANDS.find(b => p <= b[0]);
function setPower(p) {
  powerFill.style.height = `calc(${p * 100}% - ${p * 24}px)`;
  powerBox.dataset.band = p > 0 ? band(p)[2] : '';
  powerPct.textContent = p > 0 ? Math.round(p * 100) + '%' : '';
}
function showHint(text) { hint.textContent = text; hint.classList.remove('hidden'); popIn(hint, 0, 0.4); }
function hideHint() { hint.classList.add('hidden'); }

// =====================================================================================================
// Input: the slingshot. Grab the ball (within GRAB_PX), pull back, let go. Drag anywhere else to turn the view.
// =====================================================================================================
const drag = { id: null, mode: null, x: 0, pull: 0, lastBand: '' };
const ballScreen = () => world.toScreen(S.ball.x, SURF + R, S.ball.z);
function maxDragPx() {
  const ratio = Math.max(innerWidth, innerHeight) / Math.min(innerWidth, innerHeight);
  return MAX_DRAG_PX * stageScale * (ratio <= 1.34 ? 0.8 : 1);
}
canvas.addEventListener('pointerdown', e => {
  Audio.unlock();
  if (S.mode !== 'aim' || anyPopup() || drag.id !== null) return;
  const bs = ballScreen();
  drag.id = e.pointerId; drag.x = e.clientX;
  try { canvas.setPointerCapture(e.pointerId); } catch (err) { /* fine */ }
  if (Math.hypot(e.clientX - bs.x, e.clientY - bs.y) <= GRAB_PX * stageScale) {
    drag.mode = 'pull';
    S.mode = 'charge'; S.power = 0; drag.lastBand = '';
    world.camMode = 'hold';          // the camera stays put while you pull, so the line doesn't swim
    Audio.play('charge', { vol: 0.6 }); vibrate(10);
    LT.value(1, 0.8, 0.12).setOnUpdate(v => { world.ballSquash = v; });
    Tut.event('grab');
  } else { drag.mode = 'turn'; Tut.event('turn'); }
});
addEventListener('pointermove', e => {
  if (e.pointerId !== drag.id) return;
  if (drag.mode === 'turn' && S.mode === 'aim') {
    S.angle += (e.clientX - drag.x) / innerWidth * 2.1;   // a full screen width turns about 120 degrees
    drag.x = e.clientX;
  } else if (drag.mode === 'pull' && S.mode === 'charge') pullTo(e.clientX, e.clientY);
});
addEventListener('pointerup', e => { if (e.pointerId === drag.id) endDrag(false); });
addEventListener('pointercancel', e => { if (e.pointerId === drag.id) endDrag(true); });

function pullTo(cx, cy) {
  const b = S.ball, bs = ballScreen();
  const d = Math.hypot(cx - bs.x, cy - bs.y);
  const p = Math.min(1, d / maxDragPx());
  S.power = p * p;                                   // squared: fine control on short putts
  const g = world.toGround(cx, cy, SURF + R);
  if (g) {
    const dx = b.x - g.x, dz = b.z - g.z, L = Math.hypot(dx, dz);
    if (L > 0.03 && d > 14 * stageScale) S.angle = Math.atan2(dx, -dz);   // you pull away from where it goes
    drag.pull = 0.07 + 0.16 * Math.sqrt(S.power);    // the band shows the pull, but stays short and on the lane
  }
  setPower(S.power);
  const bd = S.power > CANCEL_BELOW ? band(S.power)[2] : '';
  if (bd !== drag.lastBand) {                        // a click each time the meter changes colour
    if (bd) { Audio.play('tick', { rate: 1 + BANDS.findIndex(x => x[2] === bd) * 0.15 }); vibrate(6); pop(powerBox, 0.08, 0.25); }
    drag.lastBand = bd;
  }
}

function endDrag(cancel) {
  const mode = drag.mode;
  drag.id = null; drag.mode = null;
  if (mode !== 'pull' || S.mode !== 'charge') return;
  LT.value(world.ballSquash, 1, 0.3).setEaseOutElastic().setOnUpdate(v => { world.ballSquash = v; });
  if (cancel || S.power <= CANCEL_BELOW) {          // too weak: no shot
    S.mode = 'aim'; world.camMode = 'aim'; setPower(0); world.hideAim();
    if (!cancel) { Audio.play('denied', { vol: 0.5 }); showHint('Pull further back to putt'); setTimeout(hideHint, 1600); }
    Tut.event('cancel');
    return;
  }
  // a short beat for the backswing to come through (0.08 s x power, as in Golf Battle)
  const power = S.power, run = S.run;
  S.mode = 'swing';
  setTimeout(() => { if (S.run === run && S.mode === 'swing') shoot(power); }, power >= 0.15 ? 80 * power : 0);
}

addEventListener('keydown', e => {   // desktop: arrow keys turn the view
  if (S.mode === 'aim' && !anyPopup()) {
    if (e.key === 'ArrowLeft') S.angle -= (e.shiftKey ? 5 : 1) * Math.PI / 180;
    if (e.key === 'ArrowRight') S.angle += (e.shiftKey ? 5 : 1) * Math.PI / 180;
  }
});

// hold VIEW to see the whole hole from above
const viewBtn = button(play, { skin: 'round-blue', icon: 'info', x: 972, y: 1170, w: 100, h: 100, sound: null, onTap: () => {} });
el('div', 'view-label', viewBtn, 'VIEW');
viewBtn.addEventListener('pointerdown', () => { if (S.mode === 'aim' || S.mode === 'roll') { world.camMode = 'overview'; Audio.play('tick'); Tut.event('view'); } });
for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) viewBtn.addEventListener(ev, () => { if (world.camMode === 'overview' && S.mode !== 'intro' && S.mode !== 'result') world.camMode = S.mode === 'roll' ? 'roll' : 'aim'; });

function shoot(power) {
  const b = S.ball, h = S.hole;
  S.strokes++;
  drawStrokes();
  hideHint();
  setPower(power);
  world.hideAim();
  world.strikePutter(LT, power);
  Tut.event('shot');
  h.strike(b, S.angle, power);
  S.mode = 'roll';
  world.camMode = 'roll';
  Audio.play('swing');
  Audio.play(power > 0.7 ? 'puttHard' : 'putt', { rate: 0.9 + power * 0.25 });
  vibrate(power > 0.7 ? 30 : 15);
  // juice: squash the ball, nudge the camera, a puff of grass
  LT.value(0.55, 1, 0.35).setEaseOutElastic().setOnUpdate(v => { world.ballSquash = v; });
  world.shake = 0.01 + power * 0.025;
  const y = h.heightAt(b.x, b.z);
  world.burst(b.x, y + 0.01, b.z, S.course.theme === 'canyon' ? 0x9ccf4a : 0x7bd66a, 6 + Math.round(power * 8), 0.6, 0.8, 0.4, 0.8);
  const sb = toStage(...Object.values(world.toScreen(b.x, y + 0.15, b.z)));
  if (power > 0.94) floatText(fx, sb.x, sb.y - 40, 'MAX POWER!', 'yellow');
  sparkles(fx, sb.x, sb.y + 40, 6, 60, 0.8);
  pop(powerBox, 0.12, 0.3);
  setTimeout(() => setPower(0), 400);
}

// =====================================================================================================
// Physics events
// =====================================================================================================
function onEvent(type, d) {
  const b = S.ball, h = S.hole;
  switch (type) {
    case 'bounce': {
      const k = Math.min(1, d.power / 5);
      Audio.play(Math.random() < 0.5 ? 'bounce' : 'bounce2', { vol: 0.35 + k * 0.65, rate: 0.85 + k * 0.4 });
      if (d.power > 2.5) world.shake = Math.max(world.shake, 0.006 * d.power);
      world.burst(b.x, SURF + R, b.z, 0xffffff, 4, 0.4, 0.5, 0.25, 0.6);
      break;
    }
    case 'bumper':
      Audio.play('post', { vol: 0.6 + Math.min(0.4, d.power / 8), rate: 1.1 });
      world.burst(d.obj.x, SURF + 0.12, d.obj.z, 0xffe14a, 8, 0.7, 0.9, 0.4, 0.8);
      world.ring(d.obj.x, SURF + 0.05, d.obj.z, 0xffe14a, 0.6);
      vibrate(12);
      break;
    case 'mill': case 'paddle':
      Audio.play('mill', { vol: 0.5 + Math.min(0.5, d.power / 6) });
      world.shake = Math.max(world.shake, 0.02);
      if (type === 'paddle') floatAt(b.x, SURF + 0.15, b.z, 'WHACK!', 'yellow');
      vibrate(15);
      break;
    case 'jump':
      Audio.play('swing', { rate: 1.2 }); Audio.play('charge', { rate: 1.3, vol: 0.6 });
      floatAt(b.x, SURF + 0.4, b.z, 'AIR!', 'yellow');
      break;
    case 'land':
      Audio.play('bounce', { vol: 0.8, rate: 0.8 }); world.shake = Math.max(world.shake, 0.02);
      world.burst(b.x, SURF, b.z, 0xffffff, 8, 0.6, 0.6, 0.3, 0.7);
      break;
    case 'loop':
      Audio.play('charge', { rate: 1.5 }); setTimeout(() => Audio.play('bonus', { rate: 1.2 }), 350);
      floatAt(b.x, SURF + 0.5, b.z, 'LOOP!', 'green');
      break;
    case 'loopFail':
      Audio.play('lip'); floatAt(b.x, SURF + 0.3, b.z, 'NEED MORE SPEED', 'red');
      break;
    case 'pipe':
      Audio.play('popup', { rate: 0.8 }); Audio.play('bubbles', { vol: 0.5, rate: 1.4 });
      world.burst(b.x, SURF + 0.05, b.z, 0x8fd3ff, 8, 0.5, 0.7, 0.3, 0.7);
      break;
    case 'sand': {
      Audio.play('sand');
      S.hazards++;
      world.burst(b.x, SURF, b.z, 0xf3d58a, 14, 0.6, 0.9, 0.5, 1.1);
      hazardText('SAND!');
      break;
    }
    case 'water': case 'pit': {
      S.hazards++;
      const water = type === 'water';
      if (water) { Audio.play('splash'); Audio.play('bubbles', { delay: 0.25 }); } else { Audio.play('sand'); Audio.play('lip', { rate: 0.8 }); }
      setTimeout(() => Audio.play('voiceOh'), 150);
      vibrate([20, 40, 20]);
      world.burst(d.x, SURF, d.z, water ? 0x6fd6ff : 0xf3d58a, 22, 0.8, 1.8, 0.7, 1.3);
      world.ring(d.x, SURF - 0.03, d.z, 0xffffff, 1);
      world.ballMesh.visible = false;
      hazardText(water ? 'SPLASH! Back to your last spot' : 'IN THE PIT! Back to your last spot');
      S.mode = 'wait';
      const run = S.run;
      setTimeout(() => {
        if (S.run !== run) return;
        b.x = b.lastX; b.z = b.lastZ; b.vx = b.vz = 0; b.moving = false; b.y = undefined; b.air = null;
        world.ballMesh.visible = true;
        LT.value(0, 1, 0.4).setEaseOutBack().setOnUpdate(v => { world.ballMesh.scale.setScalar(Math.max(0.01, v)); });
        ballStopped();
      }, 1000);
      break;
    }
    case 'lip':
      Audio.play('lip'); vibrate(10);
      floatAt(h.cupPos.x, h.cupY + 0.2, h.cupPos.z, 'LIP OUT!', 'red');
      break;
    case 'cup': holed(d.speed); break;
    case 'stop': ballStopped(); break;
  }
}
function floatAt(x, y, z, text, cls) {
  const s = world.toScreen(x, y, z), p = toStage(s.x, s.y);
  floatText(fx, p.x, p.y, text, cls);
}
function hazardText(t) { const b = S.ball; floatAt(b.x, SURF + 0.25, b.z, t, 'red'); }

function noteGreen() {
  if (!S.greenBy && S.hole.onGreen(S.ball)) {
    S.greenBy = S.strokes;
    if (S.greenBy <= greenTarget()) floatAt(S.ball.x, SURF + 0.25, S.ball.z, 'ON THE GREEN!', 'green');
  }
}
const greenTarget = () => Math.max(1, S.hole.def.par - 1);

function ballStopped() {
  if (S.mode !== 'roll' && S.mode !== 'wait') return;
  noteGreen();
  if (S.strokes >= S.allowed) return outOfStrokes();
  S.mode = 'aim';
  S.angle = laneAngle();
  world.camMode = 'aim';
  setPower(0);
  Tut.event('stopped');
}

// =====================================================================================================
// Scoring
// =====================================================================================================
function holed(speed) {
  const b = S.ball, h = S.hole, run = S.run;
  S.mode = 'result';
  setControls(false);
  if (!S.greenBy) S.greenBy = S.strokes;
  b.y = SURF + R;
  // the ball drops into the cup
  LT.value(0, 1, 0.35).setEaseInQuad().setOnUpdate(k => { b.y = SURF + R - k * 0.12; b.x += (h.cupPos.x - b.x) * 0.3; b.z += (h.cupPos.z - b.z) * 0.3; });
  LT.value(world.flagLift, 0.45, 0.4).setEaseOutBack().setOnUpdate(v => { world.flagLift = v; });
  const ace = S.strokes === 1;
  Audio.play('cup'); Audio.play(ace ? 'ace' : 'cupBig', { delay: 0.12 });
  vibrate(ace ? [30, 60, 30, 60, 60] : [25, 50, 25]);
  world.ring(h.cupPos.x, h.cupY, h.cupPos.z, 0xffffff, 1.2);
  world.confetti(h.cupPos.x, h.cupY + 0.1, h.cupPos.z, ace ? 110 : 50);
  world.shake = ace ? 0.05 : 0.025;
  const name = ace ? 'HOLE IN ONE!' : nameFor(S.strokes - h.def.par);
  setTimeout(() => S.run === run && Audio.play(ace ? 'voiceWow' : S.strokes <= h.def.par ? 'voiceCool' : 'voiceJoy'), 450);
  const rows = [[`${S.strokes} stroke${S.strokes > 1 ? 's' : ''}`, strokePoints(S.strokes)]];
  if (S.greenBy <= greenTarget()) rows.push(['On the green', BONUS]); else rows.push(['On the green', 0]);
  rows.push(['No sand or water', S.hazards ? 0 : BONUS]);
  rows.push([`Under ${h.def.time}s`, S.elapsed <= h.def.time ? BONUS : 0]);
  if (ace) { S.aces++; Save.data.aces++; Save.data.coins += COINS_ACE; Save.write(); }
  Tut.event('holed');
  setTimeout(() => S.run === run && holeResult(name, rows, ace), 900);
}
function nameFor(d) { return d <= -2 ? 'EAGLE!' : d === -1 ? 'BIRDIE!' : d === 0 ? 'PAR' : d === 1 ? 'BOGEY' : d === 2 ? 'DOUBLE BOGEY' : 'HOLED'; }

function outOfStrokes() {
  const run = S.run;
  S.mode = 'result';
  setControls(false);
  Platform.gameplayStop();
  const left = lives.lose();
  Audio.play('lose', { vol: 0.6 }); setTimeout(() => S.run === run && Audio.play('voiceFail'), 300); Audio.duck(2);
  const d = S.hole.cupDist(S.ball);
  const pts = Math.round(CONSOLATION * Math.max(0, 1 - (d - CUP_R) / 4) / 5) * 5;
  const meters = (d * 1.5).toFixed(1);
  setTimeout(() => S.run === run && popup({ title: 'OUT OF STROKES', icon: 'heart', iconSkin: 'red', h: 950, build: (box, p) => {
    ptext(box, `The ball stopped ${meters} m from the cup.`, 110);
    ptext(box, left ? `You lost a life. Lives left: ${left}.` : 'You lost a life. No lives left today.', 180, 'warn');
    button(box, { skin: 'orange', text: `+${LIFE_STROKES} STROKES`, sub: `buy a life · ${LIFE_COST} coins · -${LIFE_POINTS} pts`, x: 110, y: 290, w: 640, h: 190, sound: null, onTap: () => {
      if (!buyLife()) return;
      p.close();
      S.allowed += LIFE_STROKES; S.extra += LIFE_STROKES;
      drawStrokes(); pop(strokesRow, 0.15, 0.4);
      floatText(fx, 250, 470, `+${LIFE_STROKES} strokes`, 'green');
      S.mode = 'aim'; setControls(true);
      Platform.gameplayStart();
    } });
    button(box, { skin: 'blue', text: `TAKE ${pts} PTS`, sub: 'and move on', x: 110, y: 510, w: 640, h: 190, onTap: () => {
      p.close();
      Platform.gameplayStart();
      holeResult('MISSED', [['Close to the cup', pts]], false, true);
    } });
    button(box, { skin: 'grey', text: 'QUIT COURSE', x: 230, y: 740, w: 400, h: 130, onTap: () => showMenu() });
  } }), 700);
}

function holeResult(name, rows, ace, missed) {
  const run = S.run;
  const total = rows.reduce((a, r) => a + r[1], 0);
  const last = S.hi === S.course.holes.length - 1;
  S.log.push({ hole: S.hi + 1, strokes: S.strokes, points: total, missed: !!missed });
  const before = S.score;
  S.score += total;
  popup({ title: name, icon: ace ? undefined : missed ? 'info' : 'star', banner: ace ? 'banner_club' : undefined, iconSkin: missed ? 'red' : 'green', alt: !!missed, h: 100 + rows.length * 96 + 10 + 130 + 150 + 70, build: (box, p) => {
    rows.forEach((r, i) => {
      const row = place(el('div', 'res-row' + (r[1] ? '' : ' zero'), box), 70, 100 + i * 96, 720, 80);
      el('div', 'res-label', row, r[0]);
      const v = el('div', 'res-value', row, r[1] ? '+0' : '—');
      LT.set(row, { x: 60, alpha: 0 }); LT.alpha(row, 1, 0.2).setDelay(0.25 + i * 0.22); LT.moveX(row, 0, 0.35).setEaseOutBack().setDelay(0.25 + i * 0.22);
      if (r[1]) setTimeout(() => { if (S.run !== run) return; countUp(v, 0, r[1], 0.4).setOnComplete(() => { v.textContent = '+' + r[1]; }); Audio.play(i ? 'bonus' : 'coin', { vol: 0.7, rate: 1 + i * 0.08 }); pop(v, 0.2, 0.3); }, 300 + i * 220);
    });
    const ty = 100 + rows.length * 96 + 10;
    const tot = place(el('div', 'res-total', box), 70, ty, 720, 100);
    el('div', 'res-label', tot, 'HOLE TOTAL');
    const tv = el('div', 'res-value', tot, '0');
    setTimeout(() => { if (S.run !== run) return; countUp(tv, 0, total, 0.5); pop(tot, 0.1, 0.4); updateScore(); countUp(scoreText, before, S.score, 0.6).setOnComplete(() => updateScore(true)); }, 400 + rows.length * 220);
    button(box, { skin: 'green', text: last ? 'FINISH COURSE' : 'NEXT HOLE', x: 150, y: ty + 130, w: 560, h: 150, onTap: () => { p.close(); if (last) courseEnd(); else startHole(S.hi + 1); } });
    if (ace) setTimeout(() => { if (S.run !== run) return; const a = stagePos(p.art); sparkles(fx, a.x, a.y, 12, 140, 1.4); flyCoins(p.art, coinsPill, 6, i => { Audio.play('coin', { rate: 1 + i * 0.05 }); if (i === 5) { refreshHud(); pop(coinsPill, 0.2, 0.3); } }); }, 600);
  } });
}

function courseEnd() {
  const c = S.course, passed = S.score >= c.target, run = S.run;
  S.mode = 'result';
  Platform.gameplayStop();
  if (passed) {
    const stars = S.score >= c.target * 1.4 ? 3 : S.score >= c.target * 1.2 ? 2 : 1;
    const coins = COINS_PASS + COINS_PER_STAR * stars;
    const paid = Math.min(Save.data.debt, S.score);
    Save.data.debt -= paid;
    Save.data.total += S.score - paid;
    Save.data.best[c.n] = Math.max(Save.data.best[c.n] || 0, S.score);
    Save.data.stars[c.n] = Math.max(Save.data.stars[c.n] || 0, stars);
    Save.data.coins += coins;
    Save.data.course = c.n + 1;
    Save.write();
    vuma.levelComplete({ level: c.n, points: S.score, total: Save.data.total });
    Platform.levelComplete(c.n, S.score); Platform.submitScore(Save.data.total);
    Audio.play('win'); Audio.duck(4); setTimeout(() => S.run === run && Audio.play('voiceVictory'), 700);
    world.confetti(world.hole.cupPos.x, world.hole.cupY, world.hole.cupPos.z, 120);
    popup({ title: 'COURSE CLEAR!', banner: 'banner_trophy', h: 1030, build: (box, p) => {
      const glow = place(img('kit/glow', 'glow', box), 230, 10, 400, 400); LT.rotateZ(glow, 360, 6).setLoopClamp();
      const sr = place(el('div', 'stars', box), 130, 90, 600, 200);
      for (let i = 0; i < 3; i++) {
        const s = img('kit/star', 'star' + (i < stars ? '' : ' dim'), sr); place(s, i * 210, i === 1 ? 0 : 40, 180, 180);
        LT.set(s, { scale: 0 });
        setTimeout(() => { if (S.run !== run) return; LT.scale(s, 1, 0.5).setEaseOutBack().setOvershoot(2.5); if (i < stars) { Audio.play('star', { rate: 1 + i * 0.12 }); const q = stagePos(s); sparkles(fx, q.x, q.y, 8, 90); } }, 400 + i * 300);
      }
      ptext(box, `${c.name}`, 310, 'big');
      ptext(box, `Score ${fmt(S.score)}  ·  Target ${fmt(c.target)}`, 400);
      const cl = place(el('div', 'coin-line', box), 230, 480, 400, 100);
      img('kit/coin', 'coin-line-icon', cl); el('span', '', cl, `+${coins}`);
      setTimeout(() => { if (S.run !== run) return; flyCoins(cl, coinsPill, 8, i => { Audio.play('coin', { rate: 1 + i * 0.05 }); if (i === 7) { refreshHud(); pop(coinsPill, 0.2, 0.3); } }); }, 1500);
      button(box, { skin: 'green', text: 'NEXT COURSE', x: 130, y: 630, w: 600, h: 170, onTap: () => { if (lives.canPlay) startCourse(Save.data.course); else { showMenu(); showLockout(); } } });
      button(box, { skin: 'grey', text: 'MENU', x: 230, y: 830, w: 400, h: 130, onTap: () => showMenu() });
    } });
  } else {
    Audio.play('lose'); setTimeout(() => S.run === run && Audio.play('voiceFail'), 500);
    popup({ title: 'TARGET MISSED', icon: 'info', iconSkin: 'red', alt: true, h: 860, build: (box, p) => {
      ptext(box, `You scored ${fmt(S.score)}.`, 110, 'big');
      ptext(box, `This course needs ${fmt(c.target)}. You were ${fmt(c.target - S.score)} short. Fewer strokes, the green early, no hazards and quick holes all add up.`, 210);
      button(box, { skin: 'green', text: 'RETRY', x: 130, y: 460, w: 600, h: 170, onTap: () => { if (lives.canPlay) startCourse(c.n); else { p.close(); showLockout(); } } });
      button(box, { skin: 'grey', text: 'MENU', x: 230, y: 660, w: 400, h: 130, onTap: () => showMenu() });
    } });
  }
}

// =====================================================================================================
// Tutorial: the first hole of course 1 teaches the pull with an animated glove, then turning and VIEW.
// The first time the guideline bends off a rail (early courses), a tip explains bank shots.
// =====================================================================================================
const Tut = (() => {
  const glove = el('img', 'glove hidden', fx); glove.src = 'assets/ui/glove.svg'; glove.alt = '';
  const TIP = [38, 19];                             // fingertip inside the 160x209 glove
  const card = place(el('div', 'tut-card hidden', play), 90, 300, 900, 230);
  const cardTitle = el('div', 'tut-title', card), cardText = el('div', 'tut-text', card);
  let demo = null, t = 0, pressed = false, released = false, hideT = 0;
  const active = () => Save.data.tutorial && S.course && S.n === 1 && S.hi === 0;
  const toClient = (x, y) => { const r = gameStage.getBoundingClientRect(); return { x: r.left + x * stageScale, y: r.top + y * stageScale }; };
  const ball = () => { const s = ballScreen(); return toStage(s.x, s.y); };
  function say(title, text, hideAfter = 0) {
    clearTimeout(hideT);
    const fresh = card.classList.contains('hidden') || cardTitle.textContent !== title;
    cardTitle.textContent = title; cardText.textContent = text;
    card.classList.remove('hidden');
    if (fresh) { LT.cancel(card); LT.set(card, { y: -80, scale: 0.6, alpha: 0 }); LT.alpha(card, 1, 0.15); LT.moveY(card, 0, 0.5).setEaseOutBack(); LT.scale(card, 1, 0.5).setEaseOutBack().setOvershoot(1.8); Audio.play('popup', { vol: 0.5 }); }
    if (hideAfter) hideT = setTimeout(quiet, hideAfter);
  }
  function quiet() {
    clearTimeout(hideT);
    if (card.classList.contains('hidden')) return;
    LT.cancel(card); LT.scale(card, 0.7, 0.2).setEaseInBack(); LT.alpha(card, 0, 0.2).setOnComplete(() => card.classList.add('hidden'));
  }
  function start(kind) { demo = kind; t = 0; glove.classList.remove('hidden'); glove.style.opacity = 0; }
  function stop() { if (!demo) return; demo = null; glove.classList.add('hidden'); world.hideAim(); if (S.mode === 'aim') setPower(0); }
  function placeGlove(x, y, s, a) { glove.style.left = x - TIP[0] + 'px'; glove.style.top = y - TIP[1] + 'px'; glove.style.scale = s; glove.style.opacity = a; }
  function tapRing(x, y) {
    const r = place(el('div', 'tap-ring', fx), x - 60, y - 60, 120, 120);
    LT.set(r, { scale: 0.3, alpha: 1 }); LT.scale(r, 1.4, 0.5).setEaseOutCubic(); LT.alpha(r, 0, 0.5).setOnComplete(() => r.remove());
  }
  const ease = k => k < 0.5 ? 2 * k * k : 1 - Math.pow(-2 * k + 2, 2) / 2;
  const seg = (k, a, b) => Math.max(0, Math.min(1, (k - a) / (b - a)));

  return {
    demoing: () => demo === 'pull',
    holeStart() {
      if (!active()) return;
      say('PULL BACK TO PUTT', 'Put your finger on the ball, pull back, then let go.\nThe further you pull, the harder the putt.');
      start('pull');
    },
    event(e) {
      if (e === 'bank' && !Save.data.tipBank && !active() && S.n <= 3) {
        Save.data.tipBank = true; Save.write();
        say('BANK SHOTS', 'When the line bends, the ball will bounce off the rail there.', 3800);
        return;
      }
      if (!active()) return;
      if (e === 'grab') { stop(); say('AIM WITH THE LINE', 'Pull away from where you want the ball to go.\nGreen is gentle, red is full power. Now let go!'); LT.cancel(powerBox); pop(powerBox, 0.15, 0.5); }
      else if (e === 'cancel') { say('PULL A LITTLE FURTHER', 'A tiny pull is cancelled. Drag back past the ring, then let go.'); start('pull'); }
      else if (e === 'shot') quiet();
      else if (e === 'stopped') { say('LINE IT UP', 'Swipe anywhere off the ball to turn and look around.\nHold VIEW to see the whole hole.'); start('turn'); }
      else if (e === 'turn' || e === 'view') { if (demo === 'turn') { stop(); hideT = setTimeout(quiet, 1800); } }
      else if (e === 'holed') { stop(); quiet(); Save.data.tutorial = false; Save.write(); }
    },
    frame(dt) {
      if (!demo) return;
      if (S.mode !== 'aim' || anyPopup()) { glove.style.opacity = 0; return; }
      t += dt;
      const b = ball();
      if (demo === 'pull') {
        const P = 3.4, k = (t % P) / P;
        if (k < 0.05) { pressed = false; released = false; }
        const pullTo = { x: b.x - 30, y: b.y + 340 };
        let x, y, s = 1, a = 1, p = 0;
        if (k < 0.16) { const e = ease(seg(k, 0, 0.16)); x = b.x + 170 * (1 - e); y = b.y + 230 * (1 - e); a = e; }
        else if (k < 0.26) { x = b.x; y = b.y; s = 1 - 0.15 * Math.sin(seg(k, 0.16, 0.26) * Math.PI / 2); if (!pressed) { pressed = true; tapRing(b.x, b.y); Audio.play('tick', { vol: 0.35 }); } }
        else if (k < 0.66) { const e = ease(seg(k, 0.26, 0.66)); x = b.x + (pullTo.x - b.x) * e; y = b.y + (pullTo.y - b.y) * e; s = 0.85; }
        else if (k < 0.76) { x = pullTo.x; y = pullTo.y; s = 0.85 + 0.03 * Math.sin(t * 30); }
        else { const e = seg(k, 0.76, 1); x = pullTo.x; y = pullTo.y - 60 * e; s = 0.85 + 0.25 * Math.min(1, e * 4); a = 1 - e;
          if (!released) { released = true; sparkles(fx, b.x, b.y, 8, 70, 0.8); Audio.play('swing', { vol: 0.35 }); } }
        placeGlove(x, y, s, a);
        // drive the real guideline and meter from the glove, so the demo shows exactly what a pull does
        if (k >= 0.26 && k < 0.78) {
          const dStage = Math.hypot(x - b.x, y - b.y), q = Math.min(1, dStage / MAX_DRAG_PX); p = q * q;
          const c = toClient(x, y), g = world.toGround(c.x, c.y, SURF + R);
          let ang = S.angle, pull = 0;
          if (g) { const dx = S.ball.x - g.x, dz = S.ball.z - g.z; if (Math.hypot(dx, dz) > 0.03) ang = Math.atan2(dx, -dz); pull = 0.07 + 0.16 * Math.sqrt(p); }
          if (p > CANCEL_BELOW) world.setAim(S.ball, S.hole.traceGuide(S.ball.x, S.ball.z, ang, 0.35 + p * 2.2), band(p)[1], pull, ang, p); else world.hideAim();
          world.setPutter(S.ball, ang, p);
          setPower(p);
        } else { world.hideAim(); world.setPutter(S.ball, S.angle, 0); setPower(0); }
        world.showGrabRing(S.ball, k < 0.26 || k > 0.9);
      } else if (demo === 'turn') {
        const P = 4.4, k = (t % P) / P;
        if (k < 0.55) {   // swipe to the side, away from the ball
          const e = seg(k, 0, 0.55), x = b.x + 220 + Math.sin(e * Math.PI * 2) * 170, y = b.y - 120;
          placeGlove(x, y, 0.95, Math.min(1, e * 6, (0.55 - k) * 12));
        } else {          // then tap and hold VIEW
          const v = stagePos(viewBtn), e = seg(k, 0.55, 1);
          const press = e > 0.35 && e < 0.8;
          placeGlove(v.x, v.y, press ? 0.85 : 1, Math.min(1, e * 6, (1 - e) * 8));
          if (press && !pressed) { pressed = true; tapRing(v.x, v.y); pop(viewBtn, 0.15, 0.3); }
          if (!press) pressed = false;
        }
      }
    },
  };
})();

// =====================================================================================================
// Main loop
// =====================================================================================================
let last = performance.now();
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.05, (now - last) / 1000); last = now;
  const h = S.hole;
  if (!h) return;
  if (S.mode === 'menu') {
    // slow orbit around the menu hole
    const bd = h.bounds, cx = (bd.x0 + bd.x1) / 2, cz = (bd.z0 + bd.z1) / 2;
    const a = world.time * 0.15, r = Math.max(bd.x1 - bd.x0, bd.z1 - bd.z0) * 0.75 + 2;
    world.flying = true;
    world.camState.pos.set(cx + Math.sin(a) * r, r * 0.8, cz + Math.cos(a) * r);
    world.camState.look.set(cx, 0, cz);
    h.moveMovers(world.time);
    world.update(dt, S.ball, null);
    return;
  }
  const live = !anyPopup() || S.mode === 'roll';
  if (live) {
    S.acc += dt;
    while (S.acc >= STEP) {
      S.acc -= STEP; S.t += STEP;
      h.moveMovers(S.t);
      if (S.mode === 'aim' || S.mode === 'charge' || S.mode === 'swing' || S.mode === 'roll') {
        const wasMoving = S.ball.moving;
        h.step(S.ball, STEP, onEvent);
        if (!wasMoving && S.ball.moving && S.mode !== 'roll') { // shoved by a moving part while resting
          if (S.mode === 'charge') { drag.id = null; drag.mode = null; setPower(0); }
          S.mode = 'roll'; world.hideAim(); world.camMode = 'roll'; world.setPutter(S.ball, 0, 0, false);
        }
      }
    }
    if (S.mode === 'aim' || S.mode === 'charge' || S.mode === 'swing' || S.mode === 'roll') { S.elapsed += dt; drawTimer(); }
  }
  if (S.mode === 'roll' && S.ball.moving) {
    const d = h.cupDist(S.ball);
    world.flagLift += ((d < 0.9 ? 0.3 : 0) - world.flagLift) * Math.min(1, dt * 6);
  } else if (S.mode === 'aim') world.flagLift += (0 - world.flagLift) * Math.min(1, dt * 6);
  if (S.mode === 'charge' || S.mode === 'swing') world.camMode = 'hold';
  if (S.mode === 'aim' && !Tut.demoing()) {
    world.hideAim();
    world.showGrabRing(S.ball, true);
    world.setPutter(S.ball, S.angle, 0);
  } else if (S.mode === 'charge') {
    world.showGrabRing(S.ball, false);
    if (S.power > CANCEL_BELOW) {
      const pts = h.traceGuide(S.ball.x, S.ball.z, S.angle, 0.35 + S.power * 2.2);
      world.setAim(S.ball, pts, band(S.power)[1], drag.pull, S.angle, S.power);
      if (pts.length > 2) Tut.event('bank');
    } else world.hideAim();
    world.setPutter(S.ball, S.angle, S.power);
  } else if (S.mode !== 'aim') world.showGrabRing(S.ball, false);
  Tut.frame(dt);
  world.update(dt, S.ball, S.mode === 'aim' || S.mode === 'charge' || S.mode === 'swing' ? S.angle : null);
}

// =====================================================================================================
// Boot
// =====================================================================================================
Platform.init();
refreshHud();
showMenu();
requestAnimationFrame(frame);
addEventListener('pointerdown', () => Audio.unlock(), { once: true });
document.addEventListener('visibilitychange', () => { last = performance.now(); });

// handy for testing in the console
window.__game = { S, Save, lives, world, popups, startCourse, startHole, showMenu, courseData, shoot, vuma, Hole, Tut, ballScreen, maxDragPx };
