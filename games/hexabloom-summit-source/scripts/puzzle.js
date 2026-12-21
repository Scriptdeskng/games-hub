// Hexa Bloom puzzles: number chains on a hex board.
//
// Rules: every cell holds one number from 1 to N, and each number touches the next one (6 neighbours).
// Some numbers are given; the rest are in the tray. Every level has exactly one solution, so a correct
// placement can always be worked out (a wrong one costs a move).
//
// Levels are made from a seed (the level number), so every player gets the same board for the same level.
// Nothing here touches the page: the game script draws what this file returns.

// ---------- seeded random ----------
export function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const shuffle = (a, R) => { for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(R() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// ---------- hex board (axial q, r; pointy-top) ----------
export const DIRS = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
export const hexDist = (a, b) => (Math.abs(a.q - b.q) + Math.abs(a.r - b.r) + Math.abs(a.q + a.r - b.q - b.r)) / 2;

/** All cells of a hexagon of the given radius. */
export function hexagon(radius) {
  const out = [];
  for (let r = -radius; r <= radius; r++) for (let q = -radius; q <= radius; q++) if (Math.abs(q + r) <= radius) out.push({ q, r });
  return out;
}

/** Board with neighbour lists: { cells: [{q,r}], nb: [[index...]] }. */
export function makeBoard(cells) {
  const key = (q, r) => q + ',' + r, at = new Map(cells.map((c, i) => [key(c.q, c.r), i]));
  const nb = cells.map(c => DIRS.map(([dq, dr]) => at.get(key(c.q + dq, c.r + dr))).filter(i => i !== undefined));
  return { cells, nb };
}

function connected(board) {
  const n = board.cells.length; if (!n) return false;
  const seen = new Uint8Array(n); const st = [0]; seen[0] = 1; let c = 1;
  while (st.length) { const i = st.pop(); for (const j of board.nb[i]) if (!seen[j]) { seen[j] = 1; c++; st.push(j); } }
  return c === n;
}

/** A random path through every cell (Warnsdorff's rule with backtracking). Returns cell indexes or null. */
export function hamiltonPath(board, R, budget = 60000) {
  const n = board.cells.length, used = new Uint8Array(n), path = [];
  let steps = 0;
  const free = i => board.nb[i].reduce((s, j) => s + (used[j] ? 0 : 1), 0);
  const dfs = i => {
    if (++steps > budget) return false;
    used[i] = 1; path.push(i);
    if (path.length === n) return true;
    const next = shuffle(board.nb[i].filter(j => !used[j]), R).sort((a, b) => free(a) - free(b));
    // two or more dead ends (cells with no free neighbour) can't all be reached
    let dead = 0; for (let k = 0; k < n; k++) if (!used[k] && free(k) === 0) dead++;
    if (dead <= 1) for (const j of next) if (dfs(j)) return true;
    used[i] = 0; path.pop();
    return false;
  };
  const starts = shuffle([...Array(n).keys()], R).sort((a, b) => board.nb[a].length - board.nb[b].length).slice(0, 6);
  for (const s of starts) { steps = 0; if (dfs(s)) return path; }
  return null;
}

/**
 * Count solutions (stops at `limit`). `given[cell] = number` (0 = empty). Returns 0, 1, 2..., or -1 when the
 * search ran out of budget (treated as "not proven unique").
 */
export function countSolutions(board, given, limit = 2, budget = 150000) {
  const n = board.cells.length;
  const posOf = new Int32Array(n + 2).fill(-1), grid = Int32Array.from(given);
  for (let i = 0; i < n; i++) if (grid[i]) posOf[grid[i]] = i;
  // next given number at or after k (for distance pruning)
  const nextGiven = new Int32Array(n + 2).fill(0);
  for (let k = n; k >= 1; k--) nextGiven[k] = posOf[k] >= 0 && given[posOf[k]] ? k : (k < n ? nextGiven[k + 1] : 0);
  const fixed = new Uint8Array(n + 2); for (let k = 1; k <= n; k++) fixed[k] = posOf[k] >= 0 ? 1 : 0;
  let found = 0, steps = 0, out = false;
  const cells = board.cells;
  const place = k => {
    if (found >= limit || out) return;
    if (++steps > budget) { out = true; return; }
    if (k > n) { found++; return; }
    const prev = posOf[k - 1];
    if (fixed[k]) { if (board.nb[prev].includes(posOf[k])) place(k + 1); return; }
    const g = nextGiven[k];
    for (const c of board.nb[prev]) {
      if (grid[c]) continue;
      if (g && hexDist(cells[c], cells[posOf[g]]) > g - k) continue;
      // an empty neighbour of `prev` left with no way in or out is fine only if the chain can still reach it later;
      // cheap check: every empty cell needs at least one empty-or-chain-end neighbour
      grid[c] = k; posOf[k] = c;
      if (deadEnds(c)) place(k + 1);
      grid[c] = 0; posOf[k] = -1;
      if (found >= limit || out) return;
    }
  };
  // empty cells next to the cell just filled must still have 2 open sides (1 if it could be the end of a gap)
  const deadEnds = c => {
    for (const e of board.nb[c]) {
      if (grid[e]) continue;
      let open = 0;
      for (const f of board.nb[e]) if (!grid[f] || isEnd(f)) open++;
      if (open === 0) return false;
    }
    return true;
  };
  const isEnd = f => { const v = grid[f]; return (v < n && posOf[v + 1] < 0) || (v > 1 && posOf[v - 1] < 0); };
  if (posOf[1] < 0) return -1;            // 1 is always given
  place(2);
  return out ? -1 : found;
}

// ---------- difficulty ----------
/** How a level is made: board radius, holes, share of numbers given, moves (wrong placements allowed). */
export function levelSpec(level) {
  const L = Math.max(1, level | 0);
  if (L === 1) return { radius: 1, holes: 0, give: 0.43, moves: 5, guide: true };
  if (L <= 3) return { radius: 2, holes: 0, give: 0.55 - (L - 2) * 0.06, moves: 5, guide: true };
  if (L <= 8) return { radius: 3, holes: L <= 5 ? 0 : 2, give: 0.52 - (L - 4) * 0.025, moves: 5, guide: L <= 6 };
  if (L <= 15) return { radius: 3, holes: 2 + ((L - 9) % 3), give: 0.40 - (L - 9) * 0.008, moves: 4 };
  if (L <= 30) return { radius: 4, holes: 3 + ((L - 16) % 4), give: 0.40 - (L - 16) * 0.004, moves: 4 };
  // endless: big boards, a gentle wave so it never only gets harder
  const wave = [0.32, 0.30, 0.28, 0.31, 0.27, 0.29][L % 6];
  return { radius: 4, holes: 4 + (L % 5), give: Math.max(0.26, wave - Math.min(0.03, (L - 31) * 0.0005)), moves: L % 7 === 0 ? 4 : 3 };
}

/**
 * Make level `level`. Returns { level, spec, cells:[{q,r}], nb, solution:[number per cell], given:[number or 0] , N }.
 * Same level -> same puzzle on every device.
 */
export function makeLevel(level, salt = 0x48b10) {
  const spec = levelSpec(level);
  for (let attempt = 0; attempt < 40; attempt++) {
    const R = rng((level * 2654435761 + salt + attempt * 97) >>> 0);
    // board: a hexagon with a few holes (holes keep the board in one piece)
    let cells = hexagon(spec.radius);
    if (spec.holes) {
      const inner = shuffle(cells.filter(c => hexDist(c, { q: 0, r: 0 }) >= 1), R);
      const holes = new Set();
      for (const c of inner) {
        if (holes.size >= spec.holes) break;
        const k = c.q + ',' + c.r; holes.add(k);
        const b = makeBoard(cells.filter(x => !holes.has(x.q + ',' + x.r)));
        if (!connected(b) || b.nb.some(l => l.length === 0)) holes.delete(k);
      }
      cells = cells.filter(x => !holes.has(x.q + ',' + x.r));
    }
    const board = makeBoard(cells);
    const path = hamiltonPath(board, R);
    if (!path) continue;
    const N = cells.length, solution = new Array(N);
    path.forEach((ci, k) => { solution[ci] = k + 1; });
    // start fully given, then take numbers away while the puzzle keeps one solution
    const given = solution.slice();
    const target = Math.max(2, Math.round(N * spec.give));
    let count = N;
    const order = shuffle([...Array(N).keys()].filter(i => solution[i] !== 1 && solution[i] !== N), R);
    for (const i of order) {
      if (count <= target) break;
      const keep = given[i]; given[i] = 0;
      if (countSolutions(board, given) === 1) count--; else given[i] = keep;
    }
    if (count > target + Math.ceil(N * 0.12)) continue;      // couldn't thin it enough: try another board
    return { level, spec, cells, nb: board.nb, solution, given, N };
  }
  // fallback (never expected): a plain board with most numbers given
  const board = makeBoard(hexagon(2)), R = rng(level);
  const path = hamiltonPath(board, R), N = board.cells.length, solution = new Array(N);
  path.forEach((ci, k) => { solution[ci] = k + 1; });
  const given = solution.map((v, i) => (i % 2 === 0 || v === 1 || v === N ? v : 0));
  return { level, spec, cells: board.cells, nb: board.nb, solution, given, N };
}

/** Points for a won level (what the leaderboard ranks). */
export function levelPoints({ N, placed, movesLeft, mistakes, hintsUsed }) {
  const base = placed * 10 + N * 2;
  const clean = mistakes === 0 ? 60 : 0;
  return Math.max(10, base + movesLeft * 20 + clean - hintsUsed * 15);
}
export const starsFor = mistakes => (mistakes === 0 ? 3 : mistakes <= 2 ? 2 : 1);
