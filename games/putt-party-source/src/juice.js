// Game-feel helpers built on Tweenline (LeanTween for the web).
// Tweenline owns an element's CSS transform once it tweens it, so elements animated here
// never get a transform from CSS.
import { LeanTween, LTBezierPath } from './tweenline.mjs';

export const LT = LeanTween;
LT.maxDeltaTime = 0.1; // no big jump after a hidden tab

const stop = el => LT.cancel(el);

/** Quick "boing": scale up by amt and spring back. */
export function pop(el, amt = 0.15, t = 0.4) {
  if (!el) return;
  stop(el); LT.set(el, { scale: 1 });
  return LT.scale(el, amt, t).setEasePunch();
}

/** Side-to-side shake (wrong answer). */
export function shake(el, px = 10, t = 0.45) {
  if (!el) return;
  stop(el); LT.set(el, { x: 0, scale: 1 });
  return LT.moveX(el, px, t).setEaseShake();
}

/** Appear: scale from 0 with overshoot. */
export function popIn(el, delay = 0, t = 0.45, from = 0) {
  if (!el) return;
  stop(el); LT.set(el, { scale: from, alpha: from ? 1 : 0 });
  LT.alpha(el, 1, Math.min(0.2, t)).setDelay(delay);
  return LT.scale(el, 1, t).setEaseOutBack().setDelay(delay);
}

/** Panel entrance: drops in from above, squashes and settles. */
export function panelIn(el) {
  stop(el);
  LT.set(el, { y: -window.innerHeight * 0.6, scale: 0.85, alpha: 1 });
  LT.moveY(el, 0, 0.55).setEaseOutBack().setOvershoot(1.2);
  return LT.scale(el, 1, 0.55).setEaseOutBack();
}

/** Small drop-from-top for ribbons / headers. */
export function dropIn(el, delay = 0, dist = 60) {
  if (!el) return;
  stop(el); LT.set(el, { y: -dist, alpha: 0 });
  LT.alpha(el, 1, 0.15).setDelay(delay);
  return LT.moveY(el, 0, 0.5).setEaseOutBounce().setDelay(delay);
}

/** Slide a row in from the side. */
export function slideIn(el, delay = 0, dx = 40) {
  stop(el); LT.set(el, { x: dx, alpha: 0 });
  LT.alpha(el, 1, 0.25).setDelay(delay);
  return LT.moveX(el, 0, 0.35).setEaseOutCubic().setDelay(delay);
}

/** Count a number up in an element's text. */
export function countUp(el, from, to, t = 0.6, delay = 0, onStep) {
  let last = from;
  el.textContent = from;
  return LT.value(from, to, t).setDelay(delay).setEaseOutCubic().setOnUpdate(v => {
    const n = Math.round(v);
    if (n !== last) { last = n; el.textContent = n; onStep && onStep(n); }
  });
}

/** Gentle forever bob (title, idle buttons). */
export function bob(el, px = 8, t = 1.6) {
  stop(el);
  return LT.moveY(el, -px, t).setEaseInOutSine().setLoopPingPong();
}

/** Breathing pulse for a call-to-action button. */
export function breathe(el, amt = 1.05, t = 0.8) {
  stop(el); LT.set(el, { scale: 1 });
  return LT.scale(el, amt, t).setEaseInOutSine().setLoopPingPong();
}

/** A burst of sparkles from (x, y) inside a positioned container. */
export function sparkles(container, x, y, n = 8, spread = 70, k = 1) {
  for (let i = 0; i < n; i++) {
    const s = document.createElement('img');
    s.src = 'assets/ui/kit/sparkle.webp';
    s.className = 'spark';
    const size = (14 + Math.random() * 16) * k;
    s.style.width = s.style.height = size + 'px';
    s.style.left = x - size / 2 + 'px'; s.style.top = y - size / 2 + 'px';
    container.appendChild(s);
    const a = (i / n) * Math.PI * 2 + Math.random() * 0.5, d = spread * (0.6 + Math.random() * 0.6);
    LT.set(s, { scale: 0.2, rotation: Math.random() * 90 });
    LT.move(s, { x: Math.cos(a) * d, y: Math.sin(a) * d }, 0.55).setEaseOutCubic();
    LT.scale(s, 1, 0.25).setEaseOutBack();
    LT.rotateZ(s, 180, 0.6);
    LT.alpha(s, 0, 0.3).setDelay(0.3).setOnComplete(() => s.remove());
  }
}

/** Floating score text that rises and fades. */
export function floatText(container, x, y, text, cls = '') {
  const el = document.createElement('div');
  el.className = 'float ' + cls;
  el.textContent = text;
  el.style.left = x + 'px'; el.style.top = y + 'px';
  container.appendChild(el);
  LT.set(el, { scale: 0.4, alpha: 0 });
  LT.alpha(el, 1, 0.12);
  LT.scale(el, 1, 0.35).setEaseOutBack();
  LT.moveY(el, -70, 0.9).setEaseOutCubic();
  LT.alpha(el, 0, 0.3).setDelay(0.6).setOnComplete(() => el.remove());
}

/**
 * Coins fly along curved paths from one element to another.
 * onLand(i) fires as each coin arrives (to tick the counter and play a sound).
 */
export function flyCoins(fromEl, toEl, n, onLand) {
  const a = fromEl.getBoundingClientRect(), b = toEl.getBoundingClientRect();
  const sx = a.left + a.width / 2, sy = a.top + a.height / 2, ex = b.left + b.width / 2, ey = b.top + b.height / 2;
  for (let i = 0; i < n; i++) {
    const c = document.createElement('img');
    c.src = 'assets/ui/kit/coin.webp';
    let f = 0; const spin = setInterval(() => { f = (f + 1) % 9; c.src = f ? `assets/ui/kit/coin_${f + 1}.webp` : 'assets/ui/kit/coin.webp'; }, 45);
    c._spin = spin;
    c.className = 'fly-coin';
    c.style.left = '0px'; c.style.top = '0px';
    document.body.appendChild(c);
    const jx = (Math.random() - 0.5) * 120, jy = (Math.random() - 0.5) * 60;
    const p0 = { x: sx - 18, y: sy - 18 }, p3 = { x: ex - 18, y: ey - 18 };
    // LeanTween order: start, endControl, startControl, end
    const path = new LTBezierPath([p0, { x: p3.x + jx, y: p3.y + 160 }, { x: p0.x + jx * 2, y: p0.y - 140 + jy }, p3]);
    LT.set(c, { x: p0.x, y: p0.y, scale: 0 });
    LT.scale(c, 1, 0.2).setEaseOutBack().setDelay(i * 0.07);
    LT.move(c, path, 0.75).setEaseInQuad().setDelay(i * 0.07).setOnComplete(() => {
      clearInterval(c._spin); c.remove(); onLand && onLand(i);
    });
  }
}

/** Shake the whole board a little (time running out, big moments). */
export function screenShake(el, px = 6, t = 0.35) {
  stop(el); LT.set(el, { x: 0, y: 0 });
  LT.moveX(el, px, t).setEaseShake();
}
