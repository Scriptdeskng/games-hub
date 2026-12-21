// DOM UI: loading, start, HUD, win panel, settings, out-of-moves, tutorial hint, coin fly.
import { Save } from './save.js';
import { Audio } from './audio.js';
import { PAINTS } from './assets.js';

const $ = id => document.getElementById(id);
let handlers = {};

function click(el, fn) {
  el.addEventListener('pointerdown', e => e.stopPropagation());
  el.addEventListener('click', e => { e.stopPropagation(); Audio.play('ui_click'); fn(e); });
}

function show(el, v) { el.classList.toggle('hidden', !v); }

function syncToggles() {
  for (const k of ['sound', 'music', 'vibration']) $(`tgl-${k}`).classList.toggle('on', !!Save.data[k]);
}

export const UI = {
  init(h) {
    handlers = h;
    click($('btn-replay'), () => handlers.onReplay());
    click($('btn-settings'), () => { show($('settings'), true); handlers.onPause(true); });
    click($('btn-settings-close'), () => { show($('settings'), false); handlers.onPause(false); });
    for (const k of ['sound', 'music', 'vibration']) {
      click($(`tgl-${k}`), () => { Save.data[k] = !Save.data[k]; Save.write(); syncToggles(); handlers.onSettingsChanged(); });
    }
    click($('btn-retry'), () => handlers.onRetry());
    click($('btn-buy-life'), () => handlers.onBuyLife());
    click($('btn-lock-buy'), () => handlers.onLockoutBuy());
    click($('btn-reset'), () => { show($('settings'), false); show($('confirm-reset'), true); });
    click($('btn-reset-no'), () => { show($('confirm-reset'), false); handlers.onPause(false); });
    click($('btn-reset-yes'), () => { show($('confirm-reset'), false); handlers.onReset(); });
    click($('btn-hint'), () => handlers.onHint());
    click($('btn-undo'), () => handlers.onUndo());
    click($('btn-garage'), () => { this.renderGarage(); show($('garage'), true); handlers.onPause(true); });
    click($('btn-garage-close'), () => { show($('garage'), false); handlers.onPause(false); });
    syncToggles();
    this.setCoins(Save.data.coins);
  },

  setProgress(p) { $('load-bar').style.width = `${Math.round(p * 100)}%`; },
  hideLoading() { $('loading').classList.add('fade'); setTimeout(() => show($('loading'), false), 400); },
  showError(msg) { $('load-text').textContent = 'Error: ' + msg; },

  showStart(n) { $('start-level').textContent = `LEVEL ${n}`; show($('start'), true); show($('hud'), false); },
  hideStart() { show($('start'), false); },
  showHud(v) { show($('hud'), v); this.setReplayVisible(false); },

  setLevel(n) { $('level-label').textContent = `LEVEL ${n}`; },
  setCoins(n) { $('coins-label').textContent = n; },
  setScore(n, pop = false) {
    $('score-label').textContent = n.toLocaleString();
    if (pop) { const w = $('score-wrap'); w.classList.remove('pop'); void w.offsetWidth; w.classList.add('pop'); }
  },
  setCombo(m) { show($('combo-label'), m > 1); $('combo-label').textContent = `x${m}`; },
  floatPoints([x, y], text, cls = '') {
    const el = document.createElement('div');
    el.className = 'float-pts ' + cls;
    el.textContent = text;
    el.style.transform = `translate(${x}px, ${y}px) translate(-50%, -50%) scale(.6)`;
    document.body.appendChild(el);
    requestAnimationFrame(() => requestAnimationFrame(() => {
      el.style.transform = `translate(${x}px, ${y - 70}px) translate(-50%, -50%) scale(1)`;
      el.style.opacity = '0';
    }));
    setTimeout(() => el.remove(), 950);
  },
  setMoves(enabled, n) { show($('moves'), enabled); $('moves-label').textContent = Math.max(0, n); },
  setReplayVisible(v) { $('btn-replay').classList.toggle('off', !v); },

  showWin(reward, s, onDone) {
    const panel = $('win');
    $('sc-cars').textContent = s.cars.toLocaleString();
    $('sc-time').textContent = '+' + s.time.toLocaleString();
    $('sc-clean').textContent = '+' + s.clean.toLocaleString();
    $('sc-level').textContent = s.level.toLocaleString();
    $('sc-total').textContent = s.total.toLocaleString();
    $('sc-best').textContent = s.best.toLocaleString();
    $('win-coins').textContent = `+${reward}`;
    show(panel, true);
    requestAnimationFrame(() => panel.classList.add('in'));
    let finished = false;
    const finish = () => {
      if (finished) return; finished = true;
      panel.classList.remove('in');
      setTimeout(() => show(panel, false), 250);
      onDone();
    };
    $('btn-continue').onclick = e => { e.stopPropagation(); Audio.play('ui_click'); finish(); };
    Audio.play('coin_appear');
  },

  flyCoins(count, finalTotal) {
    return new Promise(res => {
      const target = $('coins-pill').getBoundingClientRect();
      const tx = target.left + 22, ty = target.top + target.height / 2;
      const sx = window.innerWidth / 2, sy = window.innerHeight / 2;
      let arrived = 0;
      count = Math.max(4, Math.round(count));
      const from = parseInt($('coins-label').textContent, 10) || 0;
      for (let i = 0; i < count; i++) {
        const c = document.createElement('div');
        c.className = 'fly-coin';
        const ox = (Math.random() - 0.5) * 160, oy = (Math.random() - 0.5) * 120;
        c.style.transform = `translate(${sx}px, ${sy}px) scale(0.2)`;
        document.body.appendChild(c);
        setTimeout(() => { c.style.transform = `translate(${sx + ox}px, ${sy + oy}px) scale(1)`; }, 20 + i * 15);
        setTimeout(() => {
          c.style.transition = 'transform 0.5s cubic-bezier(.55,0,.8,.4), opacity 0.5s';
          c.style.transform = `translate(${tx}px, ${ty}px) scale(0.6)`;
        }, 320 + i * 40);
        setTimeout(() => {
          c.remove();
          arrived++;
          Audio.play('coin_pickup', { rate: 0.75 + arrived / count * 0.5, minGap: 0.02, volume: 0.6 });
          $('coins-pill').classList.remove('pop'); void $('coins-pill').offsetWidth; $('coins-pill').classList.add('pop');
          this.setCoins(Math.round(from + (finalTotal - from) * arrived / count));
          if (arrived === count) { this.setCoins(finalTotal); setTimeout(res, 150); }
        }, 820 + i * 40);
      }
    });
  },

  // ---- lives (Vuma rules) ----
  /** Hearts: one per free life (empty once lost) plus a gold "+N" for bought lives. */
  heartsHtml(st) {
    const H = c => `<svg class="heart-ico ${c}" viewBox="0 0 32 32"><path d="M16 28S3 20 3 11.5C3 7 6.5 4 10.2 4c2.6 0 4.6 1.4 5.8 3.4C17.2 5.4 19.2 4 21.8 4 25.5 4 29 7 29 11.5 29 20 16 28 16 28z"/></svg>`;
    let h = '';
    for (let i = 0; i < (st.max || 3); i++) h += H(i < st.free ? '' : 'empty');
    if (st.bought > 0) h += `<span class="extra">+${st.bought}${H('')}</span>`;
    return h;
  },
  setLives(st) {
    const html = this.heartsHtml({ max: 3, ...st });
    for (const id of ['hud-lives', 'start-lives', 'oom-lives', 'lock-lives']) $(id).innerHTML = html;
  },
  showOutOfMoves(info) {
    this.setLives(info);
    $('oom-text').textContent = info.total > 0
      ? `You lost a life · ${info.total} left`
      : 'You lost your last life!';
    $('oom-moves').textContent = info.moves;
    $('oom-cost').textContent = info.cost;
    $('oom-points').textContent = info.points;
    $('btn-buy-life').classList.toggle('poor', info.coins < info.cost);
    $('btn-retry').textContent = info.total > 0 ? 'RETRY' : 'OK';
    show($('outofmoves'), true);
  },
  showLockout(info) {
    this.setLives(info);
    $('lock-cost').textContent = info.cost;
    $('lock-points').textContent = info.points;
    this.updateLockout(info);
    show($('lockout'), true);
  },
  updateLockout(info) {
    $('lock-countdown').textContent = info.countdown;
    $('btn-lock-buy').classList.toggle('poor', info.coins < info.cost);
  },
  hideLockout() { show($('lockout'), false); },
  hideOutOfMoves() { show($('outofmoves'), false); },

  showHint(v, text = 'Swipe a car to drive it out!') { $('hint').querySelector('.hint-text').textContent = text; show($('hint'), v); },
  setUndoVisible(v) { $('btn-undo').classList.toggle('off', !v); },
  setHintCost(n) { $('hint-cost').textContent = n; },
  setHintBusy(v) { $('btn-hint').classList.toggle('busy', v); },
  setHintVisible(v) { $('btn-hint').classList.toggle('off', !v); },

  notEnoughCoins() {
    const p = $('coins-pill'); p.classList.remove('shake'); void p.offsetWidth; p.classList.add('shake');
    this.toast('Not enough coins');
  },
  toast(msg) {
    const t = $('toast'); t.textContent = msg; show(t, false); void t.offsetWidth; show(t, true);
    clearTimeout(this._toastT); this._toastT = setTimeout(() => show(t, false), 1400);
  },

  renderGarage() {
    $('garage-coins').textContent = Save.data.coins;
    const list = $('paint-list'); list.innerHTML = '';
    for (const p of PAINTS) {
      const owned = Save.data.ownedPaints.includes(p.id), selected = Save.data.paint === p.id;
      const row = document.createElement('div');
      row.className = 'paint' + (selected ? ' selected' : '');
      const sw = p.colors.map(c => `<i style="background:rgb(${c.map(v => Math.round(v * 255)).join(',')})"></i>`).join('');
      const act = selected ? '<button class="act on">IN USE</button>'
        : owned ? '<button class="act use">USE</button>'
        : `<button class="act buy${Save.data.coins < p.price ? ' poor' : ''}"><img src="assets/ui/coin.png" alt="">${p.price}</button>`;
      row.innerHTML = `<div class="info"><div class="name">${p.name}</div><div class="swatches">${sw}</div></div>${act}`;
      const btn = row.querySelector('.act');
      if (!selected) click(btn, () => { if (handlers.onPaint(p)) this.renderGarage(); });
      list.appendChild(row);
    }
  },
  placeHint([ax, ay], [bx, by]) {
    const h = $('hint');
    h.style.setProperty('--ax', `${ax}px`); h.style.setProperty('--ay', `${ay}px`);
    h.style.setProperty('--bx', `${bx}px`); h.style.setProperty('--by', `${by}px`);
  },
};
