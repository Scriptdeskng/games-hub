// UI layer for Putt Party: frames, buttons, bars, coins, stars and medallions from the Golf UI kit (assets/ui/kit/),
// plus white Kilimanjaro UI Kit (KUI) icons in assets/ui/ for the symbols the kit doesn't have (heart, home, settings…).
// Laid out in a 1080x1920 portrait "stage" scaled to fit the screen; the 3D course fills the window behind it.
// Two stages share one scale: the HUD below and popups above, with a full-screen dim between them.
// Elements moved by Tweenline never get a CSS transform (Tweenline owns it); presses use `translate`.
import { LT } from './juice.js';
import { Audio } from './audio.js';

export const UI = 'assets/ui/';
export const W = 1080, H = 1920;

export const el = (tag, cls, parent, text) => {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text != null) e.textContent = text;
  if (parent) parent.appendChild(e);
  return e;
};
export const img = (name, cls, parent) => { const i = el('img', cls, parent); i.src = UI + name + '.webp'; i.alt = ''; i.draggable = false; return i; };
/** Kit art (full colour) for these names; anything else is a white KUI icon. */
const KIT_ICONS = { coin: 'kit/coin', star: 'kit/star', trophy: 'kit/trophy', crown: 'kit/crown', check: 'kit/check', lock: 'kit/lock', ball: 'kit/ball', gem: 'kit/gem', bolt: 'kit/bolt' };
export const icon = (name, cls, parent) => { const k = KIT_ICONS[name]; const i = img(k || 'icon_' + name, cls + (k ? ' kit' : ' kui'), parent); return i; };
export const place = (e, x, y, w, h) => { Object.assign(e.style, { left: x + 'px', top: y + 'px', width: w + 'px', height: h + 'px' }); return e; };

// ---------- stages ----------
export const canvas = el('canvas', 'world', document.body);
export const gameStage = el('div', 'stage game-stage', document.body);
export const dim = el('div', 'dim', document.body);
export const popStage = el('div', 'stage pop-stage', document.body);
export let scale = 1;
const listeners = [];
export const onFit = f => listeners.push(f);
function fit() {
  scale = Math.min(innerWidth / W, innerHeight / H);
  for (const s of [gameStage, popStage]) s.style.transform = `translate(-50%, -50%) scale(${scale})`;
  listeners.forEach(f => f(scale));
}
addEventListener('resize', fit); setTimeout(fit);
fit();

/** Stage y (0-1920) -> client y. */
export const stageY = y => (innerHeight - H * scale) / 2 + y * scale;
/** A client point in stage pixels. */
export function toStage(cx, cy) {
  const s = gameStage.getBoundingClientRect();
  return { x: (cx - s.left) / scale, y: (cy - s.top) / scale };
}
/** Centre of an element in stage pixels. */
export function stagePos(e) {
  const s = gameStage.getBoundingClientRect(), r = e.getBoundingClientRect();
  return { x: (r.left + r.width / 2 - s.left) / scale, y: (r.top + r.height / 2 - s.top) / scale };
}

// ---------- buttons ----------
// skins: blue / green / red / orange / grey  = the kit's capsule button (rim + glossy face, 9-slice; the face is
//        tinted for the other colours), text on top.  round-<skin> = the same as a circle, with an `icon`.
const SKIN = {};
const iconImg = (n, c, p) => icon(n, c, p);
export function button(parent, { skin = 'green', text = '', sub = '', icon = '', x, y, w, h, onTap, sound = 'button', cls = '' }) {
  const b = el('div', `btn ${cls}`, parent);
  place(b, x, y, w, h);
  const round = skin.startsWith('round-');
  b.classList.add('sq', 'skin-' + (round ? skin.slice(6) : skin));
  if (round) b.classList.add('round');
  el('div', 'btn-face', b);
  if (icon) iconImg(icon, 'btn-icon', b);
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
export { SKIN };

/** The kit's navy panel: light-blue rim (9-slice) with the dark face inset. */
export const panel = (parent, cls, x, y, w, h) => { const p = place(el('div', 'panel ' + (cls || ''), parent), x, y, w, h); el('div', 'panel-face', p); return p; };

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
 * popup({ title, icon, h, close, build(box, p), onClose, alt }) → p
 * A white KUI panel 860 wide with a header ribbon across its top; `icon` is a KUI icon in a round badge above it.
 * Content is placed in panel pixels by build(). p.close() animates out.
 */
export function popup({ title, icon: ic, iconSkin = 'blue', h = 900, close = false, build, onClose, alt = false, banner }) {
  const wrap = el('div', 'popup', popStage);
  const artH = banner ? 250 : ic ? 190 : 0;
  const boxY = Math.round((H - h - artH) / 2 + artH);
  const p = { wrap, closed: false, onClose };
  if (banner) { p.art = place(img('kit/' + banner, 'popup-banner', wrap), (W - 760) / 2, boxY - 300, 760, 276); }
  else if (ic) {
    const a = place(el('div', 'popup-badge badge-' + iconSkin, wrap), (W - 180) / 2, boxY - 225, 180, 180);
    icon(ic, 'badge-icon', a);
    p.art = a;
  }
  const box = place(el('div', 'pbox panel' + (alt ? ' alt' : ''), wrap), (W - 860) / 2, boxY, 860, h);
  el('div', 'panel-face', box);
  p.box = box;
  if (title) {
    const r = place(el('div', 'ptitle' + (alt ? ' alt' : ''), wrap), 0, boxY - 58, W, 116);
    p.title = el('div', 'ptitle-text', r, title);
    p.ribbon = r;
  }
  if (close) {
    const c = button(wrap, { skin: 'round-red', icon: 'close', x: (W + 860) / 2 - 110, y: boxY - 40, w: 120, h: 120, onTap: () => p.close() });
    c.classList.add('pclose');
  }
  p.close = () => {
    if (p.closed) return;
    p.closed = true;
    popups.splice(popups.indexOf(p), 1); syncDim();
    LT.cancel(wrap);
    LT.scale(wrap, 0.85, 0.15).setEaseInBack();
    LT.alpha(wrap, 0, 0.15).setOnComplete(() => { wrap.remove(); p.onClose && p.onClose(); });
  };
  popups.push(p); syncDim();
  build && build(box, p);
  LT.set(wrap, { y: -220, scale: 0.85, alpha: 0 });
  LT.alpha(wrap, 1, 0.12);
  LT.moveY(wrap, 0, 0.5).setEaseOutBack().setOvershoot(1.3);
  LT.scale(wrap, 1, 0.5).setEaseOutBack();
  if (p.ribbon) { LT.set(p.ribbon, { scale: 0.3 }); LT.scale(p.ribbon, 1, 0.45).setEaseOutBack().setOvershoot(2).setDelay(0.12); }
  if (p.art) { LT.set(p.art, { scale: 0 }); LT.scale(p.art, 1, 0.5).setEaseOutBack().setOvershoot(2.2).setDelay(0.2); if (!banner) LT.rotateZ(p.art, 360, 0.5).setEaseOutBack().setDelay(0.2); }
  Audio.play('popup');
  return p;
}
export const closeAllPopups = () => [...popups].forEach(p => p.close());

/** Text block inside a popup panel. */
export function ptext(box, text, y, cls = '') {
  const t = el('div', 'ptext ' + cls, box, text);
  t.style.top = y + 'px';
  return t;
}

/** On/off toggle row (settings) using the KUI toggle sprites. */
export function toggleRow(parent, label, y, value, onChange) {
  const row = el('div', 'toggle-row', parent);
  row.style.top = y + 'px';
  el('div', 'toggle-label', row, label);
  const t = img(value ? 'toggle_on' : 'toggle_off', 'toggle', row);
  row.addEventListener('click', () => {
    value = !value; t.src = UI + (value ? 'toggle_on' : 'toggle_off') + '.webp';
    Audio.play('tick'); onChange(value);
    LT.cancel(t); LT.set(t, { scale: 1 }); LT.scale(t, 0.12, 0.3).setEasePunch();
  });
  return row;
}
