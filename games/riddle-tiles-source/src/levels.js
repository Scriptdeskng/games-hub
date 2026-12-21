// Level rules. Endless: every level is generated from its number.
//   early levels  → short answers, few extra tiles, lots of time
//   later levels  → longer answers, more extra tiles, shorter time limits
// A level is passed by reaching its target score after its last riddle.
import { byLength } from './riddles.js';

export const SCORE = {
  perLetter: 5,      // solved riddle: 5 points per letter
  noHint: 10,        // bonus: solved without hints
  timeEvery: 2,      // bonus: +1 per 2 seconds left on the clock
  wrongStep: 5,      // wrong attempt n on a riddle costs 5 × n (5, 10, 15 …)
  revealCost: 10,    // hint: reveal one correct letter
  removeCost: 15,    // hint: remove the extra tiles
};

const BANK = byLength();
const MAX_TILES = 18;     // 3 rows of 6

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));

export function levelConfig(n) {
  // answer lengths
  let minLen, maxLen;
  if (n <= 1) [minLen, maxLen] = [3, 4];
  else if (n <= 2) [minLen, maxLen] = [3, 5];
  else if (n <= 4) [minLen, maxLen] = [4, 5];
  else if (n <= 6) [minLen, maxLen] = [4, 6];
  else if (n <= 9) [minLen, maxLen] = [5, 7];
  else if (n <= 14) [minLen, maxLen] = [6, 8];
  else if (n <= 20) [minLen, maxLen] = [7, 9];
  else [minLen, maxLen] = [7, 10];
  const riddles = n <= 2 ? 4 : n <= 9 ? 5 : 6;
  const extras = clamp(1 + Math.ceil(n * 0.6), 2, 9);     // 2, 3, 3, 4, 4, 5 … 9
  const timeBase = Math.max(8, 34 - 2 * (n - 1));          // seconds before the per-letter allowance
  const timePerLetter = n <= 5 ? 3 : 2;
  // target: the base points, plus a share of the possible bonuses that grows with the level
  const share = clamp(0.3 + 0.025 * (n - 1), 0.3, 0.55);
  return { n, riddles, minLen, maxLen, extras, timeBase, timePerLetter, share };
}

export const timeLimit = (cfg, len) => Math.round(cfg.timeBase + cfg.timePerLetter * len);

/** Riddles for a level: lengths spread from short to long, none seen recently. */
export function pickRiddles(cfg, seen, rnd = Math.random) {
  const out = [];
  for (let i = 0; i < cfg.riddles; i++) {
    // ramp the length through the level: first riddle short, last one long
    const t = cfg.riddles > 1 ? i / (cfg.riddles - 1) : 0;
    let len = Math.round(cfg.minLen + t * (cfg.maxLen - cfg.minLen) + (rnd() - 0.5));
    len = clamp(len, cfg.minLen, cfg.maxLen);
    while (!BANK[len] && len > 3) len--;
    const pool = BANK[len];
    let fresh = pool.filter(r => !seen.includes(r.a) && !out.some(o => o.a === r.a));
    if (!fresh.length) { // all of this length seen: forget them and start over
      for (const r of pool) { const k = seen.indexOf(r.a); if (k >= 0) seen.splice(k, 1); }
      fresh = pool.filter(r => !out.some(o => o.a === r.a));
    }
    const r = fresh[Math.floor(rnd() * fresh.length)];
    out.push(r); seen.push(r.a);
  }
  return out;
}

const COMMON = 'EEEEAAAIIOOTTNNSSRRLLHDCUMPGBYFWKV';
/** Tiles: the answer's letters plus `extras` decoys that are not in the answer, shuffled. */
export function makeTiles(answer, extras, rnd = Math.random) {
  const letters = answer.split('');
  const n = Math.min(extras, MAX_TILES - letters.length);
  const decoys = [];
  let guard = 0;
  while (decoys.length < n && guard++ < 500) {
    const c = COMMON[Math.floor(rnd() * COMMON.length)];
    if (answer.includes(c)) continue;
    if (decoys.filter(d => d === c).length >= (n > 6 ? 2 : 1)) continue;
    decoys.push(c);
  }
  const tiles = [...letters.map(c => ({ c, extra: false })), ...decoys.map(c => ({ c, extra: true }))];
  for (let i = tiles.length - 1; i > 0; i--) { const j = Math.floor(rnd() * (i + 1)); [tiles[i], tiles[j]] = [tiles[j], tiles[i]]; }
  return tiles;
}

/** Points for a solved riddle. */
export function riddlePoints(len, usedHint, secondsLeft) {
  const base = SCORE.perLetter * len;
  const noHint = usedHint ? 0 : SCORE.noHint;
  const time = secondsLeft > 0 ? Math.floor(secondsLeft / SCORE.timeEvery) : 0;
  return { base, noHint, time, total: base + noHint + time };
}

/** Target and star thresholds for a set of riddles. */
export function targets(cfg, riddles) {
  let base = 0, bonus = 0;
  for (const r of riddles) {
    base += SCORE.perLetter * r.a.length;
    bonus += SCORE.noHint + Math.floor(timeLimit(cfg, r.a.length) / SCORE.timeEvery);
  }
  const target = Math.round((base + bonus * cfg.share) / 5) * 5;
  const max = base + bonus;
  return { target, max, two: Math.round(target + (max - target) * 0.3), three: Math.round(target + (max - target) * 0.6) };
}
