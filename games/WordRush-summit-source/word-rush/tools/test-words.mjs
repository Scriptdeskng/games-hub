// Checks the word rules: node tools/test-words.mjs
import fs from 'node:fs';
import { Dictionary, makeBoard, solve, scorePath, targetFor, starsFor, adjacent, shuffleLetters, rng } from '../scripts/words.js';
let fails = 0; const ok = (c, m) => { console.log((c ? 'PASS ' : 'FAIL ') + m); if (!c) fails++; };
let t0 = performance.now();
const dict = new Dictionary(fs.readFileSync(new URL('../assets/data/words.txt', import.meta.url), 'utf8'));
console.log(`dictionary: ${dict.words.size} words (${dict.common.size} common), ${(performance.now() - t0).toFixed(0)} ms`);
ok(dict.has('cat') && dict.has('house') && !dict.has('xqz') && dict.common.has('house'), 'dictionary lookups');
const b = { letters: 'catsxxxxxxxxxxxx'.split(''), bonus: [null, 'dl', null, null, ...Array(12).fill(null)] };
ok(scorePath(b, [0, 1, 2]) === 4 + 2 + 1, 'letter bonus (c4 + a1x2 + t1 = 7)');
b.bonus[2] = 'tw'; ok(scorePath(b, [0, 1, 2]) === (4 + 2 + 1) * 3, 'word bonus x3');
ok(scorePath({ letters: 'eeeeeeeeeeeeeeee'.split(''), bonus: Array(16).fill(null) }, [0, 1, 2, 3, 7, 6]) === 6 + 10, 'length bonus 6 letters +10');
ok(adjacent(0, 5) && !adjacent(0, 2) && !adjacent(3, 4), 'adjacency (diagonal yes, wrap no)');
t0 = performance.now(); const all = solve({ letters: 'tesrainolcdupmhg'.split(''), bonus: Array(16).fill(null) }, dict);
console.log(`solve: ${all.size} words in ${(performance.now() - t0).toFixed(1)} ms`);
for (const [w, v] of all) { for (let i = 1; i < v.path.length; i++) if (!adjacent(v.path[i - 1], v.path[i])) { ok(false, 'bad path ' + w); break; } }
ok(all.size > 100, 'solver finds many words');
for (const lv of [1, 5, 10, 20, 40]) {
  t0 = performance.now();
  const r = makeBoard(dict, { seed: 'lv' + lv, level: lv, target: targetFor(lv) });
  const L = r.board.letters.join('').toUpperCase();
  console.log(`level ${lv}: target ${targetFor(lv)}, board ${L.slice(0, 4)} ${L.slice(4, 8)} ${L.slice(8, 12)} ${L.slice(12)}  common words ${r.commonCount}, common score ${r.commonScore}, all ${r.all.size}  (${(performance.now() - t0).toFixed(0)} ms)`);
  ok(r.commonScore >= targetFor(lv) * 3, `level ${lv} board is rich enough`);
}
const a1 = makeBoard(dict, { seed: 42, level: 3, target: 90 }), a2 = makeBoard(dict, { seed: 42, level: 3, target: 90 });
ok(a1.board.letters.join() === a2.board.letters.join() && a1.board.bonus.join() === a2.board.bonus.join(), 'same seed, same board');
const sh = shuffleLetters(a1.board, rng(1)); ok(sh.letters.slice().sort().join() === a1.board.letters.slice().sort().join() && sh.bonus.join() === a1.board.bonus.join(), 'shuffle keeps letters and bonus tiles');
ok(starsFor(59, 60) === 0 && starsFor(60, 60) === 1 && starsFor(90, 60) === 2 && starsFor(120, 60) === 3, 'stars');
console.log(fails ? fails + ' FAILED' : 'ALL PASSED');
process.exit(fails ? 1 : 0);
