// Word Rush: find words on a 4 x 4 letter board before the time runs out (a Ruzzle-style game for Vuma).
//
// Scenes (open them in Summit to change the look): menu, game, and the popups win, lose, nolives, settings, howto.
// The rules (board, dictionary, scoring, levels) are in scripts/words.js. Tune the numbers below.
//
// Vuma: 3 free lives a day. Missing a level's target costs a life (unless you pay to keep going). Lives can be
// bought with coins, and a bought life takes points off the leaderboard total. Each passed level sends its score
// to Vuma (summit.vuma.score); a bought life sends a penalty. Playing outside Vuma, nothing is sent.
import { Dictionary, makeBoard, solve, scorePath, wordOf, adjacent, shuffleLetters, targetFor, starsFor, coinsFor, praise,
  ROUND_SECONDS, BONUS_LABEL, POINTS, SIZE, CELLS } from './words.js';

const SHUFFLE_COST = 20;          // coins
const HINT_COST = 30;             // coins
const EXTRA_SECONDS = 30;         // "keep going" after the time runs out
const HURRY_AT = 10;              // seconds left when the clock turns red and ticks

export default function main(summit) {
  const { save: Save, audio: Audio, fx: FX, LT } = summit;
  const D = Save.data;
  const cfg = summit.vuma.livesConfig || { lifeCost: 60, pointCost: 100 };
  const LIFE_COST = cfg.lifeCost ?? 60, POINT_COST = cfg.pointCost ?? 100;
  const lives = new summit.VumaLives({ game: summit.project.id, lifeCost: LIFE_COST, pointCost: POINT_COST,
    onChange: s => summit.portal.livesChanged && summit.portal.livesChanged(s) });
  const vuma = () => summit.vuma.score;                       // null outside Vuma
  // game feel: the effects are set up in Project Settings -> Feel (project.json "feel")
  const feel = (name, el, opts) => summit.feel(name, el || null, opts);

  // the dictionary loads in the background while the menu shows
  let dict = null;
  const dictReady = fetch(summit.asset('assets/data/words.txt')).then(r => r.text()).then(t => { dict = new Dictionary(t); return dict; });

  const refresh = () => summit.set({ lives: lives.total, coins: D.coins, points: D.points, level: D.level, lifeCost: LIFE_COST, pointCost: POINT_COST,
    shuffleCost: SHUFFLE_COST, hintCost: HINT_COST });
  const save = () => { Save.write(); refresh(); };
  const wallet = {
    coins: () => D.coins,
    spendCoins: n => { D.coins -= n; save(); feel('spend'); },
    losePoints: n => { D.points = Math.max(0, D.points - n); const v = vuma(); if (v) v.penalty(n); save(); },
  };
  refresh();

  // =====================================================================================================
  // Menu
  // =====================================================================================================
  summit.handle({
    async play() {
      if (!lives.canPlay) return openNoLives();
      if (!D.seenHelp) { D.seenHelp = true; Save.write(); return openHowTo(() => startLevel()); }
      startLevel();
    },
    howto: () => openHowTo(),
    settings: () => openSettings(false),
    pause: () => { if (G && !G.over) openSettings(true); },
    shuffle: () => doShuffle(),
    hint: () => doHint(),
  });
  const menu = () => { stopRound(); summit.portal.gameplayStop(); refresh(); summit.go('menu'); };

  // =====================================================================================================
  // A level
  // =====================================================================================================
  let G = null;                                                  // the round being played
  let attempt = 0;

  async function startLevel() {
    await dictReady;
    stopRound();
    const level = D.level, target = targetFor(level);
    const made = makeBoard(dict, { seed: `wordrush:${level}:${attempt++}:${Date.now()}`, level, target });
    G = { level, target, board: made.board, all: made.all, found: new Map(), score: 0, time: ROUND_SECONDS, over: false, paused: false,
      path: [], tiles: [], longest: '', lastTick: Math.ceil(ROUND_SECONDS), extended: false };
    summit.set({ score: 0, target, word: '', wordScore: '', found: 0, time: fmt(ROUND_SECONDS) });
    refresh();
    const scene = summit.go('game');
    G.scene = scene;
    buildBoard(scene);
    updateBars(true);
    summit.portal.gameplayStart();
    summit.portal.levelStart && summit.portal.levelStart(level);
    setTimeout(() => feel('roundStart'), 350);
    loop();
  }

  function stopRound() { if (G) { G.over = true; cancelAnimationFrame(G.raf); } }

  // ---------------------------------------------------------------- the board
  const CELL = 230, TW = 206, TH = 216;
  function tileImg(ch, colour) { return summit.asset(`assets/kit/letters/${colour}/${ch.toUpperCase()}.png`); }
  function buildBoard(scene) {
    const box = scene.find('board');
    box.innerHTML = '';
    G.tiles = [];
    for (let i = 0; i < CELLS; i++) {
      const r = Math.floor(i / SIZE), c = i % SIZE;
      const t = document.createElement('div'); t.className = 'tile';
      t.style.left = c * CELL + (CELL - TW) / 2 + 'px'; t.style.top = r * CELL + (CELL - TH) / 2 + 'px';
      t.style.width = TW + 'px'; t.style.height = TH + 'px';
      t.innerHTML = '<img alt=""><div class="pts"></div>';
      box.appendChild(t);
      G.tiles.push(t);
      FX.popIn(t, 0.05 + (r + c) * 0.04, 0.4);
    }
    // the line between selected tiles: one piece per step, each from a tile back to the tile before it
    // (art: assets/ui/connector*.png, drawn as 9-slice capsules by .connector in styles.css)
    const holder = document.createElement('div'); holder.className = 'line-holder';
    box.appendChild(holder); G.lines = holder; G.segs = [];
    const touch = document.createElement('div'); touch.className = 'board-touch'; box.appendChild(touch);
    drawTiles();
    bindInput(touch, box);
  }
  function drawTiles() {
    G.tiles.forEach((t, i) => {
      const ch = G.board.letters[i];
      t.querySelector('img').src = tileImg(ch, 'Grey');
      t.querySelector('.pts').textContent = POINTS[ch];
      let b = t.querySelector('.badge'); const k = G.board.bonus[i];
      if (k) { if (!b) { b = document.createElement('div'); t.appendChild(b); } b.className = 'badge ' + k; b.textContent = BONUS_LABEL[k]; }
      else if (b) b.remove();
      t.classList.remove('sel', 'ok');
    });
  }
  function paint(i, colour) {
    const t = G.tiles[i];
    t.querySelector('img').src = tileImg(G.board.letters[i], colour);
    t.classList.toggle('sel', colour === 'Black'); t.classList.toggle('ok', colour === 'Green' || colour === 'Orange');
  }
  const centre = i => ({ x: (i % SIZE) * CELL + CELL / 2, y: Math.floor(i / SIZE) * CELL + CELL / 2 });
  const LINE_W = 54;                                             // thickness of the connector (px)
  function drawLines(cls = '') {
    G.lines.className = 'line-holder ' + cls;                     // '' (selecting), 'ok' (found), 'bad' (not a word)
    const path = G.path, segs = G.segs;
    // remove pieces that no longer match the path (slid back, or a new word)
    while (segs.length && (segs.length > path.length - 1 || segs.some((s, k) => s.from !== path[k] || s.to !== path[k + 1]))) segs.pop().el.remove();
    for (let k = segs.length; k < path.length - 1; k++) {
      const a = centre(path[k]), b = centre(path[k + 1]);
      const len = Math.hypot(b.x - a.x, b.y - a.y), ang = Math.atan2(b.y - a.y, b.x - a.x) * 180 / Math.PI;
      const el = document.createElement('div'); el.className = 'connector';
      Object.assign(el.style, { left: a.x - LINE_W / 2 + 'px', top: a.y - LINE_W / 2 + 'px', width: LINE_W + 'px', height: LINE_W + 'px',
        transformOrigin: `${LINE_W / 2}px ${LINE_W / 2}px`, transform: `rotate(${ang}deg)` });
      G.lines.appendChild(el);
      requestAnimationFrame(() => { el.style.width = len + LINE_W + 'px'; });   // grows from the previous tile to this one
      segs.push({ from: path[k], to: path[k + 1], el });
    }
  }

  // ---------------------------------------------------------------- input: slide across the letters
  function bindInput(touch, box) {
    let active = null;
    const cellAt = (ev) => {
      const r = box.getBoundingClientRect(), k = 920 / r.width;
      const x = (ev.clientX - r.left) * k, y = (ev.clientY - r.top) * k;
      const c = Math.floor(x / CELL), rr = Math.floor(y / CELL);
      if (c < 0 || c >= SIZE || rr < 0 || rr >= SIZE) return -1;
      const i = rr * SIZE + c, p = centre(i);
      // only near the middle of a tile counts, so diagonal moves don't catch the neighbours
      return Math.hypot(x - p.x, y - p.y) < CELL * 0.42 ? i : -1;
    };
    touch.addEventListener('pointerdown', ev => {
      if (!G || G.over || G.paused || summit.anyPopup) return;
      active = ev.pointerId; touch.setPointerCapture(ev.pointerId);
      G.path = []; visit(cellAt(ev));
    });
    touch.addEventListener('pointermove', ev => { if (ev.pointerId === active && G && !G.over) visit(cellAt(ev)); });
    const up = ev => { if (ev.pointerId !== active) return; active = null; if (G && !G.over) submit(); };
    touch.addEventListener('pointerup', up); touch.addEventListener('pointercancel', up);
  }
  function visit(i) {
    if (i < 0) return;
    const p = G.path, last = p[p.length - 1];
    if (i === last) return;
    if (p.length >= 2 && i === p[p.length - 2]) { paint(p.pop(), 'Grey'); return showWord(); }   // slide back: undo the last letter
    if (p.includes(i)) return;
    if (p.length && !adjacent(last, i)) return;
    p.push(i); paint(i, 'Black');
    feel('tilePick', G.tiles[i]);
    Audio.play('select', { rate: 0.85 + Math.min(p.length, 12) * 0.07 });
    showWord();
  }
  function showWord() {
    const w = wordOf(G.board, G.path);
    const valid = w.length >= 3 && dict.has(w) && !G.found.has(w);
    summit.set({ word: w.toUpperCase(), wordScore: valid ? '+' + scorePath(G.board, G.path) : '' });
    drawLines();
  }

  // ---------------------------------------------------------------- a word is let go
  function submit() {
    const path = G.path.slice(), w = wordOf(G.board, path);
    G.path = [];
    const reset = (delay) => setTimeout(() => { if (!G || G.over) return; for (const i of path) if (!G.path.includes(i)) paint(i, 'Grey'); if (!G.path.length) { drawLines(); summit.set({ word: '', wordScore: '' }); } }, delay);
    if (path.length < 3) { path.forEach(i => paint(i, 'Grey')); drawLines(); summit.set({ word: '', wordScore: '' }); return; }
    const wordBar = G.scene.find('wordBar');
    if (G.found.has(w)) {                                       // already found
      path.forEach(i => paint(i, 'Orange')); feel('repeatWord', wordBar);
      G.lines.className = 'line-holder'; return reset(380);
    }
    if (!dict.has(w)) {                                         // not a word
      feel('wrongWord', wordBar);
      G.lines.className = 'line-holder bad';
      path.forEach(i => feel('tileWrong', G.tiles[i]));
      return reset(300);
    }
    // a new word
    const pts = scorePath(G.board, path);
    G.found.set(w, pts); G.score += pts;
    if (w.length > G.longest.length) G.longest = w;
    D.wordsFound = (D.wordsFound || 0) + 1;
    if (w.length > (D.longest || '').length) D.longest = w;
    path.forEach((i, k) => { paint(i, 'Green'); setTimeout(() => feel('tileFound', G.tiles[i]), k * 45); });
    G.lines.className = 'line-holder ok';                       // the line turns green until the tiles reset
    summit.set({ score: G.score, found: G.found.size });
    feel(w.length >= 6 ? 'bigWord' : 'wordFound', wordBar, { value: pts, intensity: w.length >= 8 ? 1.5 : 1 });
    const say = praise(w, pts);
    if (say) {
      const el = G.scene.find('praise'); el.textContent = say;
      LT.cancel(el); LT.set(el, { scale: 0.3, alpha: 1, y: 0 });
      LT.scale(el, 1, 0.45).setEaseOutBack();
      LT.moveY(el, -40, 0.9).setEaseOutCubic();
      LT.alpha(el, 0, 0.3).setDelay(0.75);
    }
    updateBars();
    reset(420);
  }

  // ---------------------------------------------------------------- score bar and stars
  function updateBars(first) {
    const fill = G.scene.find('barFill'), max = G.target * 2;
    fill.style.width = Math.min(1, G.score / max) * 860 + 'px';
    const stars = starsFor(G.score, G.target);
    for (let k = 1; k <= 3; k++) {
      const s = G.scene.find('star' + k), on = stars >= k;
      if (on && !s.classList.contains('on')) { s.classList.add('on'); if (!first) feel('starEarned', s, { intensity: 1 + (k - 1) * 0.25 }); }
      if (!on) s.classList.remove('on');
    }
  }

  // ---------------------------------------------------------------- the clock
  const fmt = s => { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; };
  function loop() {
    let last = performance.now();
    const tick = now => {
      if (!G || G.over) return;
      G.raf = requestAnimationFrame(tick);
      const dt = Math.min(0.1, (now - last) / 1000) * (summit.timeScale ?? 1); last = now;   // freeze frames and slow motion pause the clock too
      if (G.paused || summit.anyPopup || document.hidden) return;
      G.time -= dt;
      const secs = Math.ceil(G.time);
      if (secs !== G.lastTick) {
        G.lastTick = secs; summit.set('time', fmt(G.time));
        if (secs <= HURRY_AT && secs > 0) { Audio.play('tick', { rate: 1 + (HURRY_AT - secs) * 0.03 }); feel('clockTick', G.scene.find('time'), { intensity: 1 + (HURRY_AT - secs) * 0.08 }); }
      }
      const tf = G.scene.find('timeFill');
      tf.style.width = Math.max(0, G.time / ROUND_SECONDS) * 860 + 'px';
      const hurry = G.time <= HURRY_AT;
      if (hurry !== tf.classList.contains('hurry')) { tf.classList.toggle('hurry', hurry); G.scene.find('time').style.color = hurry ? '#d8343e' : ''; Audio.setMusicRate(hurry ? 1.12 : 1); }
      if (G.time <= 0) endRound();
    };
    G.raf = requestAnimationFrame(tick);
  }

  function endRound() {
    G.over = true; cancelAnimationFrame(G.raf);
    Audio.setMusicRate(1);
    G.path.forEach(i => paint(i, 'Grey')); G.path = []; drawLines(); summit.set({ word: '', wordScore: '' });
    feel('timeUp');
    summit.portal.gameplayStop();
    setTimeout(() => (G.score >= G.target ? win() : lose()), 900);
  }

  // =====================================================================================================
  // Results
  // =====================================================================================================
  function summary() {
    const mine = [...G.found].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([w, s]) => `${w.toUpperCase()} ${s}`).join(' · ');
    const missed = [...G.all].filter(([w]) => !G.found.has(w) && dict.common.has(w)).sort((a, b) => b[1].score - a[1].score).slice(0, 3).map(([w]) => w.toUpperCase()).join(' · ');
    return (mine ? 'Your best: ' + mine : 'No words this time') + (missed ? '\nYou missed: ' + missed : '');
  }

  function win() {
    const stars = starsFor(G.score, G.target), earned = coinsFor(stars, G.longest.length), level = G.level;
    D.coins += earned; D.points += G.score;
    D.best[level] = Math.max(D.best[level] || 0, G.score); D.stars[level] = Math.max(D.stars[level] || 0, stars);
    D.level = level + 1;
    Save.write();
    const v = vuma(); if (v) v.levelComplete({ level, points: G.score, total: D.points });
    summit.portal.levelComplete && summit.portal.levelComplete(level, G.score);
    summit.popup('win', { level, score: G.score, earned, words: summary() }, {
      build: p => {
        // the stars land one by one
        for (let k = 1; k <= 3; k++) {
          const s = p.find('ws' + k);
          if (k > stars) continue;
          LT.set(s, { scale: 0 });
          setTimeout(() => { s.classList.add('on'); LT.set(s, { scale: 1 }); feel('winStar', s, { intensity: 1 + (k - 1) * 0.2 }); }, 450 + k * 280);
        }
        setTimeout(() => feel('coinsIn'), 650 + stars * 280);           // the coins land in the wallet
      },
      calls: { next: p => { p.close(); refresh(); if (lives.canPlay) startLevel(); else menu(); } },
    });
    refresh();
  }

  function lose() {
    refresh();
    summit.popup('lose', { score: G.score, target: G.target, lives: Math.max(0, lives.total - 1) }, { calls: {
      extend: (p, btn) => {
        // keep going: buy a life and use it straight away for 30 more seconds
        if (!lives.buy(wallet)) { notEnoughCoins(btn); return; }
        lives.lose();
        p.close();
        G.time = EXTRA_SECONDS; G.over = false; G.extended = true; G.lastTick = -1;
        summit.portal.gameplayStart();
        loop();
      },
      retry: p => { p.close(); lives.lose(); refresh(); if (lives.canPlay) startLevel(); else { menu(); openNoLives(); } },
      giveup: p => { p.close(); lives.lose(); menu(); },
    } });
  }

  function notEnoughCoins(el) { feel('noCoins', el); }

  // =====================================================================================================
  // Shuffle and hint
  // =====================================================================================================
  function doShuffle() {
    if (!G || G.over || G.paused) return;
    if (D.coins < SHUFFLE_COST) return notEnoughCoins(G.scene.find('shuffleBtn'));
    wallet.spendCoins(SHUFFLE_COST);
    Audio.play('shuffle');
    G.path = []; drawLines();
    G.board = shuffleLetters(G.board);
    G.all = solve(G.board, dict);
    G.tiles.forEach((t, i) => {
      LT.cancel(t); LT.set(t, { scale: 1, rotation: 0 });
      LT.scale(t, 0.2, 0.18).setEaseInQuad().setDelay(i * 0.015).setOnComplete(() => {
        if (i === CELLS - 1) drawTiles();
        LT.scale(t, 1, 0.3).setEaseOutBack();
      });
    });
    setTimeout(() => { if (G && G.tiles) drawTiles(); }, 600);
  }

  function doHint() {
    if (!G || G.over || G.paused) return;
    const options = [...G.all].filter(([w]) => !G.found.has(w) && dict.common.has(w) && w.length >= 4 && w.length <= 7).sort((a, b) => b[1].score - a[1].score);
    if (!options.length) { Audio.play('invalid'); return; }
    if (D.coins < HINT_COST) return notEnoughCoins(G.scene.find('hintBtn'));
    wallet.spendCoins(HINT_COST);
    Audio.play('hint');
    const [w, info] = options[Math.min(options.length - 1, Math.floor(Math.random() * Math.min(3, options.length)))];
    const show = info.path.slice(0, Math.max(2, Math.ceil(w.length / 2)));
    show.forEach((i, k) => setTimeout(() => { if (!G.path.includes(i)) paint(i, 'Orange'); feel('hintTile', G.tiles[i]); }, k * 160));
    summit.set({ word: w.slice(0, show.length).toUpperCase() + '…', wordScore: '' });
    setTimeout(() => { if (!G || G.over) return; show.forEach(i => { if (!G.path.includes(i)) paint(i, 'Grey'); }); if (!G.path.length) summit.set({ word: '', wordScore: '' }); }, 2600);
  }

  // =====================================================================================================
  // Popups: no lives, settings, how to play
  // =====================================================================================================
  function openNoLives() {
    const left = () => lives.resetCountdown();
    summit.set({ countdown: left() });
    const timer = setInterval(() => summit.set({ countdown: left() }), 1000);
    summit.popup('nolives', {}, { onClose: () => clearInterval(timer), calls: {
      buy: (p, btn) => { if (!lives.buy(wallet)) return notEnoughCoins(btn); p.close(); refresh(); },
      close: p => p.close(),
    } });
  }

  function openSettings(inGame) {
    if (inGame && G) G.paused = true;
    const label = on => (on ? 'assets/kit/settings/on2.png' : 'assets/kit/settings/off2.png');
    summit.popup('settings', { title: inGame ? 'PAUSED' : 'SETTINGS' }, {
      build: p => {
        p.find('soundIcon').src = summit.asset(label(D.sound)); p.find('musicIcon').src = summit.asset(label(D.music));
        p.find('quit').classList.toggle('s-hidden', !inGame); p.find('resume').classList.toggle('s-hidden', !inGame);
        if (!inGame) { p.find('help').style.top = '880px'; }
      },
      onClose: () => { if (G) G.paused = false; },
      calls: {
        sound: p => { D.sound = !D.sound; Save.write(); p.find('soundIcon').src = summit.asset(label(D.sound)); },
        music: p => { D.music = !D.music; Save.write(); Audio.setMusicOn(D.music); p.find('musicIcon').src = summit.asset(label(D.music)); },
        howto: () => openHowTo(),
        close: p => p.close(),
        quit: p => {
          p.close();
          // leaving a level early counts as missing it
          if (G && !G.over) { lives.lose(); }
          menu();
        },
      },
    });
  }

  function openHowTo(after) {
    summit.popup('howto', {}, {
      build: p => {
        // a small example: C A T with a line through it
        const box = p.find('demo'); box.innerHTML = '';
        'cat'.split('').forEach((ch, k) => {
          const t = document.createElement('div'); t.className = 'tile sel';
          Object.assign(t.style, { left: k * 135 + 'px', top: (k === 1 ? 60 : 0) + 'px', width: '125px', height: '131px' });
          t.innerHTML = `<img alt="" src="${tileImg(ch, 'Black')}">`;
          box.appendChild(t); FX.popIn(t, 0.2 + k * 0.15);
        });
      },
      onClose: () => after && after(),
      calls: { close: p => p.close() },
    });
  }

  // back from the background: keep the clock honest (it stops while hidden)
  document.addEventListener('visibilitychange', () => { if (!document.hidden) refresh(); });

  // dev console helpers (Play builds only)
  summit.watch('level', () => `${D.level} (target ${targetFor(D.level)})`);
  summit.watch('lives', () => `${lives.free} free + ${lives.bought} bought`);
  summit.watch('round', () => (G ? `score ${G.score}, time ${G.time.toFixed(1)}, words ${G.found.size}/${G.all.size}` : 'none'));
  summit.command('coins', n => { D.coins += +n || 100; save(); return 'coins ' + D.coins; }, 'coins <n>: add coins');
  summit.command('level', n => { D.level = Math.max(1, +n || 1); save(); return 'level ' + D.level; }, 'level <n>: jump to a level');
  summit.command('time', n => { if (G) G.time = +n || 5; return 'time ' + (G ? G.time : '-'); }, 'time <s>: set the clock');
  summit.command('words', () => (G ? [...G.all.keys()].filter(w => dict.common.has(w)).join(' ') : 'no round'), 'all common words on the board');
  summit.command('lives', () => { lives.state.free = 3; lives.save(); refresh(); return 'lives refilled'; }, 'refill free lives');

  summit.go('menu');
}
