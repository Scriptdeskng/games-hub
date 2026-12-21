// UI layer for Slice & Spell, built on the pizzeria word-game kit art (assets/kit/).
// Everything is laid out in a 1080x1920 portrait "stage" scaled to fit the screen. Two stages share one scale:
// the game below and popups above, with a full-screen dim between them (so it also covers letterbox bands).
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
export const img = (name, cls, parent) => { const i = el('img', cls, parent); i.src = KIT + name + '.webp'; i.alt = ''; i.draggable = false; return i; };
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
/** A screen point (clientX/Y) in stage pixels. */
export function toStage(cx, cy) {
  const s = gameStage.getBoundingClientRect();
  return { x: (cx - s.left) / scale, y: (cy - s.top) / scale };
}

// ---------- buttons ----------
// skins: green / red   = the kit's glossy pill buttons (9-slice; red = the kit's blue pill recoloured), text on top
//        round:<sprite> = a round kit button image (settings, back, close, shuffle, yellow…) with an optional icon
export function button(parent, { skin = 'green', text = '', sub = '', icon = '', x, y, w, h, onTap, sound = 'button', cls = '' }) {
  const b = el('div', `btn ${cls}`, parent);
  place(b, x, y, w, h);
  if (skin.startsWith('round:')) {
    b.classList.add('round');
    img(skin.slice(6), 'btn-bg', b);
  } else b.classList.add('pill', 'pill-' + skin);
  if (icon) img(icon, 'btn-icon', b);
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

/** Cream rounded panel (the kit's help plaque, 9-slice). */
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
 * popup({ title, art, artH, h, close, build(box, p), onClose }) → p
 * A cream panel 860 wide with the red ribbon title across its top; `art` is a kit picture shown above the panel.
 * Content is placed in panel pixels by build(). p.close() animates out.
 */
export function popup({ title, art, artW = 420, artH = 420, h = 900, close = false, build, onClose }) {
  const wrap = el('div', 'popup', popStage);
  // art (an icon) sits above the ribbon, overlapping it by 70px; the ribbon overlaps the panel top by 95px
  const boxH = h, artSpace = art ? artH + 95 - 70 : 0;
  const boxY = Math.round((H - boxH - artSpace) / 2 + artSpace);
  const p = { wrap, closed: false, onClose };
  if (art) {
    const a = img(art, 'popup-art', wrap);
    place(a, (W - artW) / 2, boxY - 95 - artH + 70, artW, artH);
    p.art = a;
  }
  const box = place(el('div', 'pbox panel', wrap), (W - 860) / 2, boxY, 860, boxH);
  p.box = box;
  if (title) {
    const r = place(el('div', 'ribbon', wrap), (W - 900) / 2, boxY - 95, 900, 284);
    p.title = el('div', 'ribbon-text', r, title);
    p.ribbon = r;
  }
  if (close) {
    const c = button(wrap, { skin: 'round:bt_close', x: (W + 860) / 2 - 90, y: boxY - 40, w: 130, h: 130, onTap: () => p.close() });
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
  // entrance: the panel drops in, the ribbon snaps on, the art pops a beat later
  LT.set(wrap, { y: -220, scale: 0.85, alpha: 0 });
  LT.alpha(wrap, 1, 0.12);
  LT.moveY(wrap, 0, 0.5).setEaseOutBack().setOvershoot(1.3);
  LT.scale(wrap, 1, 0.5).setEaseOutBack();
  if (p.ribbon) { LT.set(p.ribbon, { scale: 0.3 }); LT.scale(p.ribbon, 1, 0.45).setEaseOutBack().setOvershoot(2).setDelay(0.12); }
  if (p.art) { LT.set(p.art, { scale: 0, y: 60 }); LT.scale(p.art, 1, 0.5).setEaseOutBack().setDelay(0.2); LT.moveY(p.art, 0, 0.5).setEaseOutBack().setDelay(0.2); }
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

/** Checkbox row (settings). */
export function checkRow(parent, label, y, value, onChange) {
  const row = el('div', 'check-row', parent);
  row.style.top = y + 'px';
  el('div', 'check-label', row, label);
  const box = el('div', 'check-box', row);
  const mark = img('i_check', 'check-mark', box);
  const set = v => { value = v; mark.style.opacity = v ? 1 : 0; row.classList.toggle('on', v); };
  set(value);
  row.addEventListener('click', () => { set(!value); Audio.play(value ? 'select' : 'deselect'); onChange(value); LT.cancel(mark); if (value) { LT.set(mark, { scale: 0 }); LT.scale(mark, 1, 0.35).setEaseOutBack(); } });
  return row;
}
