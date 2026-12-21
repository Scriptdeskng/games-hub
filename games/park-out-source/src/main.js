// Park Out — HTML5 game (Three.js). Game flow (GameController + CustomCameraController + UI pages).
import * as THREE from 'three';
import { loadAssets, setPaint } from './assets.js';
import { solvePuzzle } from './solver.js';
import { VumaLives } from './vuma-lives.js';
import { VumaScore } from './vuma-score.js';
import { Environment } from './env.js';
import { Level, facing } from './level.js';
import { FX } from './fx.js';
import { Audio, vibrate } from './audio.js';
import { Save } from './save.js';
import { Platform } from './platform.js';
import { updateTweens, tween, Ease, delay, wait } from './tween.js';
import { UI } from './ui.js';

// Vuma score events (see src/vuma-score.js). Standalone when the Vuma launch parameters are absent.
const vuma = new VumaScore({ storeKey: 'parkout' });

const BASE = 'assets';
const SWIPE_THRESHOLD = 24; // css px
const HINT_COST = 25;       // coins per hint
const ENDLESS_SHARE = 0.5;   // after the last level, replay random levels from the harder half
// Vuma lives: 3 free a day, lose one when you run out of moves, buy more with coins.
const LIFE_COST = 60;         // coins per life
const LIFE_POINTS = 100;      // points taken off the total (leaderboard) per bought life
const LIFE_MOVES = 3;         // extra moves a bought life gives on the out-of-moves screen

// ---------- Scoring ----------
const POINTS_PER_CAR = 10;
const COMBO_WINDOW = 2.5;      // seconds between exits to keep a combo going
const MAX_COMBO = 5;
const BUMP_PENALTY = 1;
const CLEAN_BONUS = 50;        // no bumps in the whole level
const SPEED_BONUS_MAX = 100;   // shrinks by SPEED_BONUS_DECAY points per second
const SPEED_BONUS_DECAY = 1;
const score = { level: 0, cars: 0, combo: 0, lastExit: -99, time: 0 };

let renderer, scene, camera, env, sun;
let levels = [];
let level = null;
let stage = 'loading'; // loading | start | play | win | busy
let paused = false;
let inputEnabled = false;
let hint = null;

// ---------- Camera (CustomCameraController) ----------
const cam = { pos: new THREE.Vector3(), look: new THREE.Vector3(), yaw: 0 };
const PITCH = 60;
const FOV = 50;

function cameraPose(W, H, yawDeg, menu) {
  const p = THREE.MathUtils.degToRad(PITCH), y = THREE.MathUtils.degToRad(yawDeg);
  const f = new THREE.Vector3(Math.sin(y) * Math.cos(p), -Math.sin(p), -Math.cos(y) * Math.cos(p));
  const aspect = window.innerWidth / window.innerHeight;
  const vfov = THREE.MathUtils.degToRad(FOV);
  const hfov = 2 * Math.atan(Math.tan(vfov / 2) * aspect);
  // width of the (rotated) lot on screen plus a small margin
  const width = menu ? W + 5 : W * Math.cos(y) + H * Math.abs(Math.sin(y)) + 3;
  let length = width / (2 * Math.tan(hfov / 2));
  // landscape screens: make sure the lot depth also fits vertically (leave room for the HUD)
  const depth = H * Math.sin(p) + 6;
  length = Math.max(length, depth / (2 * Math.tan(vfov / 2)) * 1.15);
  const center = new THREE.Vector3(W / 2, 0, H / 2 + (menu ? 0 : 0.5));
  return { pos: center.clone().addScaledVector(f, -length), look: center };
}

function moveCamera(menu, duration = 0.5) {
  if (!level) return;
  const to = cameraPose(level.W, level.H, menu ? 0 : -15, menu);
  const fromPos = cam.pos.clone(), fromLook = cam.look.clone();
  if (duration <= 0) { cam.pos.copy(to.pos); cam.look.copy(to.look); return; }
  tween(duration, k => { cam.pos.lerpVectors(fromPos, to.pos, k); cam.look.lerpVectors(fromLook, to.look, k); }, { ease: Ease.sineInOut });
}

function applyCamera() {
  camera.position.copy(cam.pos);
  camera.lookAt(cam.look);
}

function fitShadows(W, H) {
  const s = sun.shadow.camera;
  const r = Math.max(W, H) / 2 + 14;
  s.left = -r; s.right = r; s.top = r; s.bottom = -r;
  s.updateProjectionMatrix();
  sun.target.position.set(W / 2, 0, H / 2);
  sun.position.set(W / 2 - 18, 40, H / 2 - 12);
}

// ---------- Level flow ----------
function levelData(id) { return levels[id % levels.length]; }

function createLevel(id) {
  outOfMoves = false;
  if (level) level.dispose();
  hint = null; UI.showHint(false);
  UI.setUndoVisible(false);
  let data = levelData(id);
  // endless levels (after the last one): hardest half, no spare moves
  if (Save.data.currentLevel >= levels.length && data.par) data = { ...data, moves: data.par };
  env.build(data.w, data.h);
  fitShadows(data.w, data.h);
  level = new Level(scene, data, Save.data.currentLevel + 1);
  level.onWin = onLevelWon;
  level.onMoved = onCarMoved;
  UI.setLevel(Save.data.currentLevel + 1);
  UI.setMoves(level.movesEnabled, level.movesLeft);
  hintCache = new Map(); pending.clear();
  level.onExit = onCarExit;
  level.onBump = onCarBump;
  resetScore();
  return level;
}

async function startFromMenu() {
  if (!lives.canPlay) { showLockout(); return; }
  stage = 'busy';
  Audio.unlock();
  UI.hideStart();
  env.setLinesVisible(true);
  moveCamera(false);
  Platform.gameplayStart();
  Platform.levelStart(Save.data.currentLevel + 1);
  UI.showHud(true);
  await level.bounceIn();
  stage = 'play';
  inputEnabled = true;
  maybeShowHint();
  requestSolve(); // pre-solve in the background so the first hint is instant
}

function resetScore() {
  Object.assign(score, { level: 0, cars: 0, combo: 0, lastExit: -99, time: 0 });
  UI.setScore(0); UI.setCombo(0);
}

function carScreenPos(car) {
  const p = car.root.position.clone(); p.y = 2.5; p.project(camera);
  return [(p.x + 1) / 2 * window.innerWidth, (1 - p.y) / 2 * window.innerHeight];
}

function onCarExit(car) {
  score.combo = score.time - score.lastExit <= COMBO_WINDOW ? Math.min(MAX_COMBO, score.combo + 1) : 1;
  score.lastExit = score.time;
  const pts = POINTS_PER_CAR * score.combo;
  const last = level.history[level.history.length - 1];
  if (last && last.car === car) last.pts = pts;
  score.cars += pts;
  score.level += pts;
  UI.setScore(score.level, true);
  UI.setCombo(score.combo);
  UI.floatPoints(carScreenPos(car), score.combo > 1 ? `+${pts}  x${score.combo}` : `+${pts}`, score.combo > 1 ? 'combo' : '');
}

function onCarBump(car) {
  const lost = Math.min(BUMP_PENALTY, score.level);
  score.level -= lost;
  score.cars -= lost;
  UI.setScore(score.level);
  if (lost) UI.floatPoints(carScreenPos(car), `-${lost}`, 'bad');
}

function onCarMoved() {
  hideHint();
  UI.setReplayVisible(true);
  UI.setUndoVisible(true);
  if (!level.movesEnabled) return;
  if (level.movesLeft < 0) level.movesLeft = 0;  // a move that finished after the limit doesn't go negative
  UI.setMoves(true, level.movesLeft);
  if (level.movesLeft <= 0 && level.targetsLeft > 0) {
    if (outOfMoves) return;                         // one life per run-out, however many moves land late
    outOfMoves = true;
    inputEnabled = false;
    lives.lose();
    Audio.play('horn_short', { volume: 0.8 });
    UI.showOutOfMoves(livesInfo());
  }
}

async function onLevelWon() {
  stage = 'busy';
  inputEnabled = false;
  hideHint();
  vibrate(40);
  UI.setReplayVisible(false);
  const obstacles = level.obstacles;
  level.bounceOut([...obstacles, ...level.cars.filter(c => c.state === 'idle')]);
  env.setLinesVisible(false);
  moveCamera(true);
  const reward = level.coinsReward(Save.data.currentLevel);
  const timeBonus = Math.max(0, Math.round(SPEED_BONUS_MAX - score.time * SPEED_BONUS_DECAY));
  const cleanBonus = level.undos === 0 ? CLEAN_BONUS : 0;
  const levelScore = score.cars + timeBonus + cleanBonus;
  Save.data.score += levelScore;
  Save.data.bestLevelScore = Math.max(Save.data.bestLevelScore, levelScore);
  Save.write();
  UI.setScore(levelScore, true); UI.setCombo(0);
  const card = { cars: score.cars, time: timeBonus, clean: cleanBonus, level: levelScore, total: Save.data.score, best: Save.data.bestLevelScore };
  Platform.levelComplete(Save.data.currentLevel + 1, reward);
  vuma.levelComplete({ level: Save.data.currentLevel + 1, points: levelScore, total: Save.data.score });   // Vuma leaderboard
  Platform.submitScore(Save.data.score);
  Platform.gameplayStop();
  await wait(0.5);
  stage = 'win';
  UI.showWin(reward, card, async () => {
    Save.data.coins += reward;
    Save.write();
    await UI.flyCoins(Math.min(20, reward / 2), Save.data.coins);
    nextLevel();
  });
}

async function nextLevel() {
  stage = 'busy';
  Save.data.currentLevel++;
  if (Save.data.currentLevel >= levels.length) {
    const old = Save.data.actualLevel;
    // past the last level: random pick from the hardest levels only, never the same one twice in a row
    const from = Math.min(Math.floor(levels.length * ENDLESS_SHARE), levels.length - 1);
    do { Save.data.actualLevel = from + Math.floor(Math.random() * (levels.length - from)); } while (levels.length - from > 1 && Save.data.actualLevel === old);
  } else Save.data.actualLevel = Save.data.currentLevel;
  Save.write();

  createLevel(Save.data.actualLevel);
  env.setLinesVisible(true, 0.01);
  moveCamera(false);
  UI.setReplayVisible(false);
  Platform.gameplayStart();
  Platform.levelStart(Save.data.currentLevel + 1);
  await level.bounceIn();
  stage = 'play';
  inputEnabled = true;
  maybeShowHint();
  requestSolve(); // pre-solve in the background so the first hint is instant
}

async function replayLevel() {
  if (stage !== 'play' || !level || level.replaying || level.won) return;
  outOfMoves = false;
  inputEnabled = false;
  hideHint();
  UI.setReplayVisible(false);
  UI.setUndoVisible(false);
  UI.setMoves(level.movesEnabled, level.data.moves);
  resetScore();
  await level.replay();
  inputEnabled = true;
}

/** Undo the last move. The board goes back, but the move is not refunded (that's the cost). */
function undoMove() {
  if (stage !== 'play' || !inputEnabled || level.replaying) return;
  const h = level.undo();
  if (!h) return;
  hideHint();
  if (h.pts) {
    score.cars -= h.pts; score.level = Math.max(0, score.level - h.pts);
    UI.setScore(score.level);
    UI.floatPoints(carScreenPos(h.car), `-${h.pts}`, 'bad');
  }
  UI.setUndoVisible(level.history.length > 0);
}

/** Settings → Reset game: wipe progress and start again from level 1. */
async function resetGame() {
  paused = false;
  hideHint();
  UI.hideOutOfMoves();
  Save.reset();
  setPaint('classic');
  UI.setCoins(0);
  inputEnabled = false;
  Save.data.currentLevel = -1;   // nextLevel() moves to level 1
  await nextLevel();
  resetScore();
  UI.toast('Game reset');
}

// ---------- Tutorial hint (first level) ----------
async function maybeShowHint() {
  if (Save.data.currentLevel !== 0 || level.history.length) return;
  const lvl = level, move = await requestSolve();
  if (!move || lvl !== level || level.history.length || hint) return;
  const car = level.cars[move.id];
  hint = { car, sign: move.sign, to: move.to };
  UI.showHint(true, move.exit ? 'Drag the red car out through the gap' : 'Slide cars to free the red car');
}
function hideHint() { if (hint) { hint = null; UI.showHint(false); } }

// ---------- Lives (Vuma rules) ----------
let outOfMoves = false;   // set when the player runs out; cleared when they get moves back
const lives = new VumaLives({
  game: 'parkout', lifeCost: LIFE_COST, pointCost: LIFE_POINTS,
  onChange: st => { UI.setLives(st); Platform.livesChanged(st); },
});
const wallet = {
  coins: () => Save.data.coins,
  spendCoins: n => { Save.data.coins -= n; Save.write(); UI.setCoins(Save.data.coins); },
  losePoints: n => { vuma.penalty(n); Save.data.score = Math.max(0, Save.data.score - n); Save.write(); Platform.submitScore(Save.data.score); },
};
const livesInfo = () => ({ free: lives.free, bought: lives.bought, total: lives.total, max: lives.maxFree,
  cost: LIFE_COST, points: LIFE_POINTS, moves: LIFE_MOVES, coins: Save.data.coins, countdown: lives.resetCountdown() });

/** Buy a life. On the out-of-moves screen it also gives extra moves to carry on. */
function buyLife(continueLevel) {
  if (!lives.buy(wallet)) { UI.notEnoughCoins(); return false; }
  Audio.play('coin_pickup');
  UI.toast(`+1 life  ·  -${LIFE_POINTS} points`);
  if (continueLevel && level && level.movesEnabled && level.targetsLeft > 0) {
    level.movesLeft = Math.max(0, level.movesLeft) + LIFE_MOVES;
    outOfMoves = false;
    UI.setMoves(true, level.movesLeft);
    UI.hideOutOfMoves();
    inputEnabled = true;
  }
  return true;
}

/** No lives: show the lockout until tomorrow (or until a life is bought). */
let lockTimer = 0;
function showLockout() {
  inputEnabled = false;
  UI.hideOutOfMoves();
  UI.showLockout(livesInfo());
  clearInterval(lockTimer);
  lockTimer = setInterval(() => {
    if (lives.canPlay) { hideLockout(); return; }   // midnight passed
    UI.updateLockout(livesInfo());
  }, 1000);
}
function hideLockout() {
  clearInterval(lockTimer);
  UI.hideLockout();
  if (stage === 'start') return;               // back on the start screen
  replayLevel();
}

/** Buy a life on the lockout screen: carry on where the player is. */
function buyFromLockout() {
  const stuck = stage === 'play' && level && level.movesEnabled && level.movesLeft <= 0 && level.targetsLeft > 0;
  if (!buyLife(stuck)) return;
  clearInterval(lockTimer);
  UI.hideLockout();
  if (stage === 'start') startFromMenu();      // locked on the menu: go straight in
  else if (!stuck) replayLevel();              // otherwise the extra moves let them finish the level
}

// ---------- Coin uses ----------
function spendCoins(n) {
  if (Save.data.coins < n) { UI.notEnoughCoins(); return false; }
  Save.data.coins -= n; Save.write(); UI.setCoins(Save.data.coins);
  return true;
}

// Solver runs in a Web Worker (falls back to the main thread if workers are unavailable).
// Each solution path is cached by layout, so follow-up hints along that path are instant,
// and every level is pre-solved in the background as soon as it starts.
let worker = null, solveSeq = 0;
const pending = new Map();      // stateKey -> Promise
let hintCache = new Map();      // stateKey -> { id, sign, left }

function initWorker() {
  try {
    worker = new Worker('solver-worker.js');
    worker.onmessage = e => { const p = pending.get('#' + e.data.id); if (p) { pending.delete('#' + e.data.id); p(e.data.result); } };
    worker.onerror = () => { worker = null; };
  } catch (e) { worker = null; }
}

function runSolver(input) {
  if (!worker) return Promise.resolve(solvePuzzle(input));
  const id = ++solveSeq;
  return new Promise(res => pending.set('#' + id, res));
}

function requestSolve() {
  if (!level || level.won) return Promise.resolve(null);
  const key = level.stateKey();
  if (hintCache.has(key)) return Promise.resolve(hintCache.get(key));
  if (pending.has(key)) return pending.get(key);
  const input = level.solverInput();
  const lvl = level;
  const job = (worker ? new Promise(res => { const id = ++solveSeq; pending.set('#' + id, res); worker.postMessage({ id, input }); }) : runSolver(input))
    .then(result => {
      pending.delete(key);
      if (!result || lvl !== level) return null;
      // walk the path, caching the next move for every layout on it
      const total = level.cars.length;
      const keyFrom = cars => { const a = new Array(total).fill('G'); for (const c of cars) if (!c.gone) a[c.id] = `${c.x0},${c.z0}`; return a.join('|'); };
      let k = key;
      result.path.forEach((step, i) => {
        hintCache.set(k, { id: step.id, sign: step.sign, exit: step.exit, to: step.to, left: result.path.length - i });
        k = keyFrom(step.cars);
      });
      return hintCache.get(key);
    });
  pending.set(key, job);
  return job;
}

/** Hint: show the next move of a solution from the current layout. */
async function useHint() {
  if (stage !== 'play' || !inputEnabled || level.replaying || (hint && hint.paid)) return;
  if (level.cars.some(c => c.state === 'moving')) return; // let moving cars settle first
  if (Save.data.coins < HINT_COST) { UI.notEnoughCoins(); return; }
  const key = level.stateKey();
  UI.setHintBusy(true);
  const move = await requestSolve();
  UI.setHintBusy(false);
  if (stage !== 'play' || level.stateKey() !== key) return; // board changed while thinking
  if (!move) { UI.toast('Try the replay button'); return; }
  const car = level.cars[move.id];
  if (!car || car.state !== 'idle' || !spendCoins(HINT_COST)) return;
  hideHint();
  hint = { car, sign: move.sign, to: move.to, paid: true };
  car.flash();
  const what = move.exit ? 'Drive it out' : 'Slide it here';
  UI.showHint(true, move.left === 1 ? 'Last move!' : `${what} · ${move.left} to go`);
}

/** Garage: buy or select a paint job. Returns true if something changed. */
function choosePaint(p) {
  if (!Save.data.ownedPaints.includes(p.id)) {
    if (!spendCoins(p.price)) return false;
    Save.data.ownedPaints.push(p.id);
    Audio.play('coin_pickup');
  }
  Save.data.paint = p.id; Save.write();
  setPaint(p.id);
  if (level) level.repaint();
  return true;
}
function updateHint() {
  if (!hint) return;
  const { car, sign, to } = hint;
  const c = car.root.position.clone(); c.y = 1.5;
  let end;
  if (to) end = new THREE.Vector3(to.x0 + (car.box.x1 - car.box.x0) / 2, 1.5, to.z0 + (car.box.z1 - car.box.z0) / 2);
  else { const f = facing(car.angle).multiplyScalar(sign); end = c.clone().add(new THREE.Vector3(f.x * (car.length + 3), 0, f.y * (car.length + 3))); }
  const a = c.clone().project(camera), b = end.project(camera);
  const toPx = v => [(v.x + 1) / 2 * window.innerWidth, (1 - v.y) / 2 * window.innerHeight];
  UI.placeHint(toPx(a), toPx(b));
}

// ---------- Input (UITouchHandler) ----------
const raycaster = new THREE.Raycaster();
let drag = null;

const FLICK_MS = 250;        // a short, fast swipe slides the car all the way

function onPointerDown(e) {
  Audio.unlock();
  if (paused) return;
  if (stage === 'start') { startFromMenu(); return; }
  if (stage !== 'play' || !inputEnabled || drag) return;
  const ndc = new THREE.Vector2((e.clientX / window.innerWidth) * 2 - 1, -(e.clientY / window.innerHeight) * 2 + 1);
  raycaster.setFromCamera(ndc, camera);
  const hits = raycaster.intersectObjects(level.pickables(), false);
  if (!hits.length) return;
  const car = hits[0].object.userData.car;
  if (!car.beginDrag()) return;
  // screen-space direction (px per world unit) of the car's forward axis
  const c = car.root.position.clone(), ax = car.axis;
  const a = c.clone().project(camera), b = c.clone().add(new THREE.Vector3(ax.x, 0, ax.y)).project(camera);
  const sx = (b.x - a.x) / 2 * window.innerWidth, sy = -(b.y - a.y) / 2 * window.innerHeight;
  drag = { car, x: e.clientX, y: e.clientY, id: e.pointerId, t: e.timeStamp, sx, sy, len2: sx * sx + sy * sy };
}

function dragOffset(e) {
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  return (dx * drag.sx + dy * drag.sy) / drag.len2; // world units along the axis
}

function onPointerMove(e) {
  if (!drag || e.pointerId !== drag.id) return;
  const car = drag.car;
  if (!car.dragging) { drag = null; return; } // it drove off
  const quick = e.timeStamp - drag.t < (window.__FLICK_MS || FLICK_MS);
  const px = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  // during a possible flick keep the car still so it doesn't jump twice
  if (quick && px < SWIPE_THRESHOLD * 2) return;
  car.dragTo(dragOffset(e));
  if (!car.dragging) { drag = null; UI.setReplayVisible(true); }
}

function onPointerUp(e) {
  if (!drag || drag.id !== e.pointerId) return;
  const { car } = drag;
  const px = Math.hypot(e.clientX - drag.x, e.clientY - drag.y);
  const quick = e.timeStamp - drag.t < (window.__FLICK_MS || FLICK_MS);
  if (car.dragging) {
    if (quick && px >= SWIPE_THRESHOLD) car.flick(dragOffset(e) >= 0 ? 1 : -1);
    else {
      car.dragTo(dragOffset(e));          // catch up with where the finger ended
      if (car.dragging) car.endDrag();    // (it may have driven out)
    }
  }
  drag = null;
}

// ---------- Boot ----------
function resize() {
  const w = window.innerWidth, h = window.innerHeight;
  renderer.setSize(w, h);
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  if (level) moveCamera(stage === 'start' || stage === 'win', 0);
}

let last = performance.now();
function loop(now) {
  requestAnimationFrame(loop);
  let dt = Math.min(1 / 30, (now - last) / 1000);
  last = now;
  if (paused) dt = 0;
  updateTweens(dt);
  if (level) level.update(dt);
  if (stage === 'play' && level && !level.replaying) {
    score.time += dt;
    if (score.combo > 1 && score.time - score.lastExit > COMBO_WINDOW) { score.combo = 0; UI.setCombo(0); }
  }
  FX.update(dt);
  applyCamera();
  updateHint();
  renderer.render(scene, camera);
}

async function boot() {
  Save.load();
  await Platform.init();
  UI.init({
    onReplay: replayLevel,
    onRetry: () => { UI.hideOutOfMoves(); if (lives.canPlay) replayLevel(); else showLockout(); },
    onBuyLife: () => buyLife(true),
    onLockoutBuy: buyFromLockout,
    onLockoutOk: () => showLockout(),
    onHint: useHint,
    onUndo: undoMove,
    onReset: resetGame,
    onPaint: choosePaint,
    onSettingsChanged: () => Audio.applySettings(),
    onPause: v => { paused = v; },
  });

  renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: 'high-performance' });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  document.getElementById('game').appendChild(renderer.domElement);

  scene = new THREE.Scene();
  scene.background = new THREE.Color(0xe8ded9);
  camera = new THREE.PerspectiveCamera(FOV, 1, 0.3, 400);

  scene.add(new THREE.HemisphereLight(0xffffff, 0xb8aeb0, 1.9));
  sun = new THREE.DirectionalLight(0xfff4e0, 1.7);
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  sun.shadow.bias = -0.0005;
  sun.shadow.normalBias = 0.02;
  scene.add(sun, sun.target);

  FX.init(scene);
  env = new Environment(scene);

  const [lv] = await Promise.all([
    fetch(`${BASE}/levels.json`).then(r => r.json()),
    loadAssets(BASE, p => { UI.setProgress(p * 0.8); Platform.loadingProgress(p * 0.8); }),
    Audio.load(BASE).then(() => UI.setProgress(1)),
  ]);
  levels = lv;
  initWorker();
  if (Save.data.paint !== 'classic') setPaint(Save.data.paint);
  UI.setHintCost(HINT_COST);
  UI.setLives(livesInfo());
  Platform.loadingProgress(1);

  document.addEventListener('visibilitychange', () => { if (document.hidden) Audio.suspend(); else if (!paused) Audio.resume(); });

  const el = renderer.domElement;
  el.addEventListener('pointerdown', onPointerDown);
  window.addEventListener('pointermove', onPointerMove);
  window.addEventListener('pointerup', onPointerUp);
  window.addEventListener('pointercancel', onPointerUp);
  window.addEventListener('resize', resize);

  createLevel(Save.data.actualLevel);
  resize();
  moveCamera(true, 0);
  // little zoom-in on start (FovAnimation 45 -> 50)
  camera.fov = 45; camera.updateProjectionMatrix();
  tween(1.5, k => { camera.fov = 45 + 5 * k; camera.updateProjectionMatrix(); }, { ease: Ease.backOut });

  UI.hideLoading();
  Platform.loadingFinished();
  stage = 'start';
  UI.showStart(Save.data.currentLevel + 1);
  requestAnimationFrame(loop);

  // Debug / automation hooks
  window.__game = { lives, get level() { return level; }, get stage() { return stage; }, camera, cam, nextLevel, Save, useHint,
    requestSolve, get hintCache() { return hintCache; }, onLevelWon };
}

boot().catch(e => { console.error(e); UI.showError(String(e)); });
