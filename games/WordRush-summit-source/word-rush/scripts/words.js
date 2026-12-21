// Word Rush rules: the letter board, the dictionary, scoring and the solver. No DOM here, so it can be tested
// with plain Node (node tools/test-words.mjs).
//
// The board is 4 x 4 letters. A word is made by sliding through touching letters (sideways, up, down or
// diagonal), each letter used once. Words must be 3+ letters and in the dictionary.
//
// Score of a word = (sum of letter points, with 2L / 3L tiles doubling / tripling that letter)
//                   x (2W / 3W tiles in the word double / triple the whole word)
//                   + length bonus (5 letters +5, 6 letters +10, then +5 for each extra letter)

export const SIZE = 4;
export const CELLS = SIZE * SIZE;

/** Points per letter (Scrabble-style values). */
export const POINTS = { a: 1, b: 4, c: 4, d: 2, e: 1, f: 4, g: 3, h: 4, i: 1, j: 10, k: 5, l: 1, m: 3, n: 1, o: 1, p: 4, q: 10, r: 1, s: 1, t: 1, u: 2, v: 4, w: 4, x: 8, y: 4, z: 10 };

/** How often each letter is drawn for a board (roughly English letter frequency, tuned for word-rich boards). */
const WEIGHTS = { a: 9, b: 2, c: 3, d: 4, e: 12, f: 2, g: 3, h: 3, i: 8, j: 0.4, k: 1, l: 5, m: 3, n: 7, o: 8, p: 3, q: 0.3, r: 7, s: 7, t: 8, u: 4, v: 1.2, w: 1.5, x: 0.5, y: 2, z: 0.4 };
const VOWELS = new Set('aeiou');
const RARE = new Set('jkqvxz');

/** Bonus kinds: letter x2 / x3, word x2 / x3. */
export const BONUS = { DL: 'dl', TL: 'tl', DW: 'dw', TW: 'tw' };
export const BONUS_LABEL = { dl: '2L', tl: '3L', dw: '2W', tw: '3W' };

// =====================================================================================================
// Seeded random numbers (so a level can be replayed exactly, and tests are repeatable)
// =====================================================================================================
export function rng(seed) {
  let s = (typeof seed === 'number' ? seed : [...String(seed)].reduce((h, c) => Math.imul(h ^ c.charCodeAt(0), 2654435761) >>> 0, 2166136261)) >>> 0;
  return () => { s = (s + 0x6d2b79f5) >>> 0; let t = s; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
const pickWeighted = (r, table) => { let total = 0; for (const k in table) total += table[k]; let x = r() * total; for (const k in table) { x -= table[k]; if (x < 0) return k; } return 'e'; };

// =====================================================================================================
// Dictionary: every accepted word, plus the common ones (lines starting with "+") used to judge boards and
// to show "words you missed". Prefixes make the solver fast.
// =====================================================================================================
export class Dictionary {
  constructor(text) {
    this.words = new Set(); this.common = new Set(); this.prefixes = new Set();
    for (let line of text.split('\n')) {
      line = line.trim(); if (!line) continue;
      const common = line[0] === '+'; const w = common ? line.slice(1) : line;
      this.words.add(w); if (common) this.common.add(w);
      for (let i = 1; i < w.length; i++) this.prefixes.add(w.slice(0, i));
    }
  }
  has(w) { return this.words.has(w); }
  isPrefix(p) { return this.prefixes.has(p) || this.words.has(p); }
}

// =====================================================================================================
// Board
// =====================================================================================================
export const neighbours = Array.from({ length: CELLS }, (_, i) => {
  const r = Math.floor(i / SIZE), c = i % SIZE, out = [];
  for (let dr = -1; dr <= 1; dr++) for (let dc = -1; dc <= 1; dc++) {
    if (!dr && !dc) continue;
    const rr = r + dr, cc = c + dc;
    if (rr >= 0 && rr < SIZE && cc >= 0 && cc < SIZE) out.push(rr * SIZE + cc);
  }
  return out;
});
export const adjacent = (a, b) => neighbours[a].includes(b);

/** Score of a path of cell indexes on a board { letters, bonus }. */
export function scorePath(board, path) {
  let sum = 0, mult = 1;
  for (const i of path) {
    const ch = board.letters[i], b = board.bonus[i];
    let p = POINTS[ch] || 0;
    if (b === 'dl') p *= 2; else if (b === 'tl') p *= 3;
    else if (b === 'dw') mult *= 2; else if (b === 'tw') mult *= 3;
    sum += p;
  }
  return sum * mult + lengthBonus(path.length);
}
export const lengthBonus = n => (n >= 5 ? (n - 4) * 5 : 0);
export const wordOf = (board, path) => path.map(i => board.letters[i]).join('');

/** Every word on the board: Map word -> { path, score } (the best-scoring path for each word). */
export function solve(board, dict, { maxLen = 12 } = {}) {
  const found = new Map(), used = new Array(CELLS).fill(false), path = [];
  const walk = (i, prefix) => {
    const w = prefix + board.letters[i];
    if (!dict.isPrefix(w)) return;
    used[i] = true; path.push(i);
    if (w.length >= 3 && dict.has(w)) {
      const s = scorePath(board, path), old = found.get(w);
      if (!old || s > old.score) found.set(w, { path: path.slice(), score: s });
    }
    if (w.length < maxLen) for (const n of neighbours[i]) if (!used[n]) walk(n, w);
    used[i] = false; path.pop();
  };
  for (let i = 0; i < CELLS; i++) walk(i, '');
  return found;
}

/** Put bonus tiles on a board: how many of each kind depends on the level. */
function placeBonus(r, level) {
  const bonus = new Array(CELLS).fill(null);
  const kinds = level <= 2 ? ['dl', 'dl', 'dw'] : level <= 5 ? ['dl', 'dl', 'tl', 'dw'] : ['dl', 'dl', 'tl', 'dw', 'tw'];
  const free = [...Array(CELLS).keys()];
  for (const k of kinds) { const j = Math.floor(r() * free.length); bonus[free.splice(j, 1)[0]] = k; }
  return bonus;
}

function drawLetters(r) {
  for (let attempt = 0; attempt < 200; attempt++) {
    const L = Array.from({ length: CELLS }, () => pickWeighted(r, WEIGHTS));
    const vowels = L.filter(ch => VOWELS.has(ch)).length;
    if (vowels < 5 || vowels > 7) continue;
    if (L.filter(ch => RARE.has(ch)).length > 1) continue;
    const counts = {}; let tooMany = false;
    for (const ch of L) if (++counts[ch] > (VOWELS.has(ch) || ch === 's' ? 3 : 2)) tooMany = true; else counts[ch] = counts[ch] || 1;
    if (tooMany) continue;
    // a Q needs a U next to it
    const q = L.indexOf('q'); if (q >= 0 && !neighbours[q].some(n => L[n] === 'u')) continue;
    return L;
  }
  return 'tesrainolcdupmhg'.split('');
}

/**
 * A board for a level. It must hold enough common words that the target can be reached by a good player:
 * the best possible score from common words is at least `richness` times the target.
 */
export function makeBoard(dict, { seed, level = 1, target = 100, richness = 3, minWords = 35 } = {}) {
  const r = rng(seed ?? Date.now());
  let best = null;
  for (let attempt = 0; attempt < 60; attempt++) {
    const board = { letters: drawLetters(r), bonus: placeBonus(r, level) };
    const all = solve(board, dict);
    let commonScore = 0, commonCount = 0;
    for (const [w, v] of all) if (dict.common.has(w)) { commonScore += v.score; commonCount++; }
    const rec = { board, all, commonScore, commonCount };
    if (!best || commonScore > best.commonScore) best = rec;
    if (commonCount >= minWords && commonScore >= target * richness) return rec;
  }
  return best;
}

/** Shuffle the letters (bonus tiles stay where they are). */
export function shuffleLetters(board, r = Math.random) {
  const L = board.letters.slice();
  for (let i = L.length - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [L[i], L[j]] = [L[j], L[i]]; }
  return { letters: L, bonus: board.bonus.slice() };
}

// =====================================================================================================
// Levels: endless, getting harder. The round is always 90 seconds; the target score rises.
// =====================================================================================================
export const ROUND_SECONDS = 90;
export function targetFor(level) {
  // 1: 60, 2: 75, 3: 90 ... then slower growth after level 10, capped at 420
  const t = level <= 10 ? 45 + level * 15 : 195 + (level - 10) * 9;
  return Math.min(420, Math.round(t / 5) * 5);
}
/** Stars: 1 = target, 2 = 1.5 x target, 3 = 2 x target. */
export const starsFor = (score, target) => (score >= target * 2 ? 3 : score >= target * 1.5 ? 2 : score >= target ? 1 : 0);
/** Coins for a finished level. */
export const coinsFor = (stars, longest) => 10 + stars * 5 + (longest >= 6 ? 5 : 0);

/** What the game says about a word (shown briefly above the board). */
export function praise(word, score) {
  const n = word.length;
  if (n >= 8 || score >= 60) return 'AMAZING!';
  if (n >= 7 || score >= 40) return 'BRILLIANT!';
  if (n >= 6 || score >= 25) return 'GREAT!';
  if (n >= 5 || score >= 14) return 'NICE!';
  return '';
}
