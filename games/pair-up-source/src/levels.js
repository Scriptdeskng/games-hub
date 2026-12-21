// Endless levels: everything is worked out from the level number.
import { THEMES } from './themes.js';

// Seeded random so a level's cards are the same every time you retry it from scratch
// (retry reshuffles the positions though).
export function rng(seed) {
  let s = seed >>> 0 || 1;
  return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; };
}

/**
 * Level n (1, 2, 3 ...):
 *  - cards:   10 on level 1, +2 per level, 20 from level 6 on
 *  - theme:   cycles through THEMES
 *  - mode:    identical pictures on levels 1-2; then picture <-> name pairs on alternate levels,
 *             and on two levels out of three from level 10
 *  - time:    seconds per pair shrinks from 7 to a floor of 2.8 (+1.5 s per pair when you have to read names)
 *  - shuffle: from level 8 the face-down cards swap places every few wrong guesses (5, then 4, then 3)
 */
export function levelConfig(n) {
  const pairs = Math.min(10, 4 + n);
  const theme = THEMES[(n - 1) % THEMES.length];
  let mode = n <= 2 ? 'same' : n < 10 ? (n % 2 === 1 ? 'pair' : 'same') : (n % 3 === 0 ? 'same' : 'pair');
  if (theme.forcePair) mode = 'pair';
  const perPair = Math.max(2.8, 7 - 0.3 * (n - 1)) + (mode === 'pair' ? 1.5 : 0);
  const time = Math.round(pairs * perPair + 4);
  const shuffleEvery = n < 8 ? 0 : n < 15 ? 5 : n < 25 ? 4 : 3;
  return { n, pairs, theme, mode, time, shuffleEvery, instruction: theme.instructions[mode] };
}

/** Pick the items for a level and build the shuffled list of cards. */
export function buildDeck(cfg, shuffleSeed) {
  const pick = rng(cfg.n * 7919 + 17);
  const pool = cfg.theme.items.slice();
  for (let i = pool.length - 1; i > 0; i--) { const j = Math.floor(pick() * (i + 1)); [pool[i], pool[j]] = [pool[j], pool[i]]; }
  const items = pool.slice(0, cfg.pairs);
  const cards = [];
  for (const it of items) {
    if (cfg.mode === 'same') cards.push({ key: it.id, label: it.label, content: it.same }, { key: it.id, label: it.label, content: it.same });
    else cards.push({ key: it.id, label: it.label, content: it.a }, { key: it.id, label: it.label, content: it.b });
  }
  const mix = rng(shuffleSeed);
  for (let i = cards.length - 1; i > 0; i--) { const j = Math.floor(mix() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
  return cards;
}
