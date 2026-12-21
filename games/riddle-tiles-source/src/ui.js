// UI layer built on the word-game UI kit art (assets/kit/). Everything is laid out in a 1080x1920 portrait
// "stage" that is scaled to fit the screen. Two stages share the same scale: the game below, popups above,
// with a full-screen dim between them (so the dim also covers the letterbox bands).
// Elements moved by Tweenline never get a CSS transform (Tweenline owns it); presses use `translate`.
import { LT } from './juice.js';
import { Audio } from './audio.js';

export const KIT = 'assets/kit/';
export const W = 1080, H = 1920;

export const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};
export const img = (src, cls, parent) => { const i = el('img', cls, parent); i.src = KIT + src; i.alt = ''; i.draggable = false; return i; };
export const place = (e, x, y, w, h) => { Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); return e; };

// ---------- stages ----------
export const gameStage = el('div', 'stage game-stage', document.body);
export const dim = el('div', 'dim', document.body);
export const popStage = el('div', 'stage pop-stage', document.body);
export let scale = 1;
function fit() {
  scale = Math.min(innerWidth / W, innerHeight / H);
  for (const s of [gameStage, popStage]) s.style.transform = `translate(-50%, -50%) scale(${scale})`;
}
addEventListener('resize', fit); fit();

/** Centre of an element in stage pixels. */
export function stagePos(e) {
  const s = gameStage.getBoundingClientRect(), r = e.getBoundingClientRect();
  return { x: (r.left + r.width / 2 - s.left) / scale, y: (r.top + r.height / 2 - s.top) / scale };
}

// ---------- buttons ----------
// skins: green, blue, red, yellow (kit buttons with text), continue / tryagain (kit buttons with their own words),
// icon buttons: back, menu, help, close
const TEXT_SKINS = ['green', 'blue', 'red', 'yellow'];                 // flat kit buttons, drawn in CSS
const IMAGE_SKINS = { continue: 'btn_continue', tryagain: 'btn_tryagain' }; // kit buttons with their own lettering
export function button(parent, { skin = 'green', text = '', sub = '', x, y, w, h, onTap, sound = 'button', cls = '' }) {
  const b = el('div', `btn skin-${skin} ${cls}`, parent);
  place(b, x, y, w, h);
  if (IMAGE_SKINS[skin]) b.style.backgroundImage = `url(${KIT}${IMAGE_SKINS[skin]}.webp)`;
  else if (!TEXT_SKINS.includes(skin)) img(`i_${skin}.webp`, 'btn-icon', b);   // icon buttons: back, menu, help, close
  if (text) { const t = el('div', 'btn-text', b, text); if (sub) el('div', 'btn-sub', t, sub); }
  b.addEventListener('pointerdown', e => { e.stopPropagation(); Audio.unlock(); b.classList.add('down'); });
  const up = () => b.classList.remove('down');
  b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
  b.addEventListener('click', e => {
    e.stopPropagation();
    if (b.classList.contains('off')) { Audio.play('denied'); return; }
    if (sound) Audio.play(sound);
    onTap && onTap(e);
  });
  b.setText = (t, s) => { const tt = b.querySelector('.btn-text'); if (!tt) return; tt.textContent = t; if (s != null) el('div', 'btn-sub', tt, s); };
  return b;
}

/** White panel with a grey bottom edge (the kit's grey box), stretched with border-image. */
export const panel = (parent, cls, x, y, w, h) => place(el('div', 'panel ' + (cls || ''), parent), x, y, w, h);

// ---------- popups ----------
export const popups = [];
export const anyPopup = () => popups.length > 0;
function syncDim() {
  const on = popups.length > 0;
  if (on === dim._on) return;
  dim._on = on; LT.cancel(dim);
  dim.style.pointerEvents = on ? 'auto' : 'none';
  LT.alpha(dim, on ? 1 : 0, 0.2);
}

/**
 * popup({ mascot: 'laugh'|'cry'|'shock'|'smile', title, h, close: true, build(box, p) }) → p
 * The box is 840 wide; content is placed in box pixels by build(). p.close() animates out.
 */
export function popup({ mascot, title, h = 900, close = false, build, onClose }) {
  const wrap = el('div', 'popup', popStage);
  const top = mascot ? 150 : 40;
  const boxY = Math.round((H - h) / 2 + (mascot ? 70 : 0));
  const box = place(el('div', 'pbox', wrap), (W - 840) / 2, boxY, 840, h);
  const p = { wrap, box, closed: false, onClose };
  if (mascot) {
    const m = img(`m_${mascot}.webp`, 'mascot', wrap);
    place(m, W / 2 - 150, boxY - 210, 300, 330);
    p.mascot = m;
  }
  if (title) { p.title = el('div', 'ptitle', box, title); p.title.style.top = top + 'px'; }
  if (close) {
    const c = button(box, { skin: 'close', x: 840 - 110, y: -30, w: 130, h: 136, onTap: () => p.close() });
    c.classList.add('pclose');
  }
  p.close = () => {
    if (p.closed) return;
    p.closed = true;
    popups.splice(popups.indexOf(p), 1); syncDim();
    Audio.play('unplace', { vol: 0.5 });
    LT.cancel(wrap);
    LT.scale(wrap, 0.85, 0.15).setEaseInBack();
    LT.alpha(wrap, 0, 0.15).setOnComplete(() => { wrap.remove(); p.onClose && p.onClose(); });
  };
  popups.push(p); syncDim();
  build && build(box, p);
  // entrance: the box drops in, the mascot pops a beat later
  LT.set(wrap, { y: -260, scale: 0.8, alpha: 0 });
  LT.alpha(wrap, 1, 0.12);
  LT.moveY(wrap, 0, 0.5).setEaseOutBack().setOvershoot(1.3);
  LT.scale(wrap, 1, 0.5).setEaseOutBack();
  if (p.mascot) {
    LT.set(p.mascot, { scale: 0, rotation: -25 });
    LT.scale(p.mascot, 1, 0.5).setEaseOutBack().setOvershoot(2).setDelay(0.18);
    LT.rotateZ(p.mascot, 0, 0.5).setEaseOutBack().setDelay(0.18);
  }
  Audio.play('popup');
  return p;
}
export const closeAllPopups = () => [...popups].forEach(p => p.close());

/** Text block inside a popup box. */
export function ptext(box, text, y, cls = '') {
  const t = el('div', 'ptext ' + cls, box, text);
  t.style.top = y + 'px';
  return t;
}

/** Checkbox row (settings). */
export function checkRow(parent, label, y, value, onChange) {
  const row = el('div', 'check-row', parent);
  row.style.top = y + 'px';
  el('div', 'check-label', row, label);
  const box = el('div', 'check-box', row);
  const mark = img('i_check.webp', 'check-mark', box);
  const set = v => { value = v; mark.style.opacity = v ? 1 : 0; row.classList.toggle('on', v); };
  set(value);
  row.addEventListener('click', () => { set(!value); Audio.play(value ? 'place' : 'unplace'); onChange(value); LT.cancel(mark); if (value) { LT.set(mark, { scale: 0 }); LT.scale(mark, 1, 0.35).setEaseOutBack(); } });
  return row;
}
