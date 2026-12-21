// Tiny tween/timer system (replaces Watermelon Tween + coroutines)

export const Ease = {
  linear: t => t,
  sineIn: t => 1 - Math.cos((t * Math.PI) / 2),
  sineOut: t => Math.sin((t * Math.PI) / 2),
  sineInOut: t => -(Math.cos(Math.PI * t) - 1) / 2,
  quadOut: t => 1 - (1 - t) * (1 - t),
  quadIn: t => t * t,
  cubicOut: t => 1 - Math.pow(1 - t, 3),
  backOut: t => { const c1 = 1.70158, c3 = c1 + 1; return 1 + c3 * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2); },
  backIn: t => { const c1 = 1.70158, c3 = c1 + 1; return c3 * t * t * t - c1 * t * t; },
  elasticOut: t => t === 0 ? 0 : t === 1 ? 1 : Math.pow(2, -10 * t) * Math.sin((t * 10 - 0.75) * (2 * Math.PI) / 3) + 1,
};

const active = new Set();

/** tween(duration, onUpdate(k), {ease, delay, onComplete}) -> handle with .kill() */
export function tween(duration, onUpdate, opts = {}) {
  const t = {
    time: -(opts.delay || 0),
    duration: Math.max(0.0001, duration),
    ease: opts.ease || Ease.linear,
    onUpdate,
    onComplete: opts.onComplete,
    tag: opts.tag,
    dead: false,
    kill() { this.dead = true; active.delete(this); },
  };
  active.add(t);
  return t;
}

export function delay(seconds, fn, tag) {
  return tween(seconds, () => {}, { onComplete: fn, tag });
}

export function wait(seconds) {
  return new Promise(res => delay(seconds, res));
}

export function tweenAsync(duration, onUpdate, opts = {}) {
  return new Promise(res => tween(duration, onUpdate, { ...opts, onComplete: () => { opts.onComplete && opts.onComplete(); res(); } }));
}

export function killTag(tag) {
  for (const t of [...active]) if (t.tag === tag) t.kill();
}

export function updateTweens(dt) {
  for (const t of [...active]) {
    if (t.dead) continue;
    t.time += dt;
    if (t.time < 0) continue;
    const k = Math.min(1, t.time / t.duration);
    t.onUpdate(t.ease(k), k);
    if (k >= 1) {
      active.delete(t);
      t.dead = true;
      t.onComplete && t.onComplete();
    }
  }
}

export const lerp = (a, b, t) => a + (b - a) * t;
