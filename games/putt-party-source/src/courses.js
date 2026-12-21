// Putt Party courses. A level is a course of holes; pass it by reaching the course's target score.
//
// A hole is one lane built from the Grab3D mini-golf track tiles. Draw it on a grid, rows from the top of the
// map down; the lane is followed from the tee to the cup and the tiles are turned to fit:
//   .  nothing           T  tee            H  hole (cup + flag)       #  straight or corner (worked out)
//   b  bumpers           c  cactus         m  giant mushroom          e  whale statue
//   k  castle tunnel     f  fountain arch  l  lighthouse door         g  log tunnel
//   p  rotating paddle   s  sand bunker
//   two tiles long (write the letter twice, on a straight):
//   W  windmill (blades block the door)    B  bridge over water       P  pond
//   J  jump ramp over a pit                O  loop (needs speed)      X  pipe maze (in one pipe, out the other)
// strokes: strokes allowed (3-5). par: what a good player takes. time: seconds for the time bonus.
// wind: [x, z] push while the ball rolls (tiles/s²).

const L = (...rows) => rows;
export const HOLES = {
  first:     { par: 2, strokes: 4, time: 25, map: L('H', '#', '#', '#', 'T') },
  corner:    { par: 2, strokes: 4, time: 25, map: L('H..', '#..', '###', '..#', '..T') },
  bumpy:     { par: 2, strokes: 4, time: 25, map: L('H', '#', 'b', '#', 'b', 'T') },
  sandtrap:  { par: 2, strokes: 4, time: 30, map: L('.H', '.s', '.#', '##', '#.', 's.', 'T.') },
  cactus:    { par: 2, strokes: 4, time: 30, map: L('H', '#', 'c', '#', 'm', '#', 'T') },
  snake:     { par: 3, strokes: 5, time: 40, map: L('H.....', '#.....', '####..', '...#..', '.###..', '.#....', '.T....') },
  windmill:  { par: 2, strokes: 4, time: 30, map: L('H', '#', 'W', 'W', '#', 'T') },
  tunnels:   { par: 2, strokes: 4, time: 30, map: L('H', '#', 'g', '#', 'k', '#', 'T') },
  fountain:  { par: 3, strokes: 5, time: 40, map: L('H..', 'f..', '#..', '###', '..#', '..e', '..T') },
  paddles:   { par: 2, strokes: 4, time: 30, map: L('H', '#', 'p', '#', 'p', '#', 'T') },
  lightbend: { par: 3, strokes: 5, time: 40, map: L('H###', '...#', '...l', '...#', '..##', '..T.') },
  pinball:   { par: 2, strokes: 4, time: 30, map: L('H', 'b', '#', 'b', '#', 'b', 'T') },
  pond:      { par: 2, strokes: 4, time: 30, map: L('H', '#', 'P', 'P', '#', 'T') },
  bridge:    { par: 2, strokes: 4, time: 30, map: L('H', '#', 'B', 'B', '#', 'T') },
  millbend:  { par: 3, strokes: 5, time: 40, map: L('...H', '...#', '...W', '...W', '.###', '.#..', '.T..') },
  waterrun:  { par: 3, strokes: 5, time: 45, map: L('H.....', '#.....', 'P.....', 'P.....', '#BB##.', '....#.', '....T.') },
  jump:      { par: 2, strokes: 4, time: 30, map: L('H', '#', 'J', 'J', '#', 'T') },
  loop:      { par: 2, strokes: 4, time: 30, map: L('H', '#', 'O', 'O', '#', 'T') },
  pipes:     { par: 2, strokes: 4, time: 30, map: L('H', '#', 'X', 'X', '#', 'T') },
  pipebend:  { par: 3, strokes: 5, time: 40, map: L('H###', '...X', '...X', '...#', '...s', '...T') },
  jumploop:  { par: 3, strokes: 5, time: 45, map: L('H', '#', 'O', 'O', '#', 'J', 'J', '#', 'T') },
  gauntlet:  { par: 3, strokes: 5, time: 45, map: L('H', 'p', '#', 'W', 'W', '#', 'p', 'T') },
  grandtour: { par: 3, strokes: 5, time: 45, map: L('H.....', 'k.....', '####..', '...#..', '...J..', '...J..', '...#..', '...T..') },
  zigzag:    { par: 3, strokes: 5, time: 45, map: L('.....H', '.....p', '.....#', '.#####', '.#....', '.c....', '.#....', '.T....') },
  whalepond: { par: 3, strokes: 5, time: 45, map: L('H.....', '#.....', 'e.....', '######', '.....P', '.....P', '.....#', '.....T') },
  pipeloop:  { par: 3, strokes: 5, time: 45, map: L('H', '#', 'X', 'X', '#', 'O', 'O', '#', 'T') },
};

// Courses 1-12 are hand-made; after that, courses are remixed from the harder holes (see courseData).
// mods per hole: m = mirror left/right, wind = [x, z], strokes = override.
const C = (name, theme, holes) => ({ name, theme, holes: holes.map(h => (typeof h === 'string' ? { id: h } : h)) });
export const COURSES = [
  C('First Tee', 'meadow', ['first', 'corner', 'bumpy']),
  C('Sand Trap', 'meadow', ['sandtrap', 'cactus', 'snake']),
  C('Windmill Way', 'meadow', ['windmill', 'tunnels', 'fountain']),
  C('Paddle Park', 'meadow', ['paddles', 'lightbend', 'pinball']),
  C('Lily Pond', 'beach', ['pond', 'bridge', 'millbend', 'whalepond']),
  C('Big Air', 'beach', ['jump', 'loop', { id: 'sandtrap', m: 1 }, 'waterrun']),
  C('Pipe Dream', 'beach', ['pipes', 'pipebend', { id: 'snake', m: 1 }, { id: 'bridge', wind: [0.2, 0] }]),
  C('Tidal Mill', 'beach', [{ id: 'waterrun', m: 1 }, { id: 'whalepond', m: 1 }, 'gauntlet', 'jumploop']),
  C('Red Rock', 'canyon', ['grandtour', 'zigzag', { id: 'pinball', wind: [0.25, 0] }, 'pipeloop']),
  C('Dust Devil', 'canyon', [{ id: 'gauntlet', m: 1, wind: [-0.2, 0] }, { id: 'fountain', m: 1 }, { id: 'jumploop', wind: [0.25, 0] }, { id: 'lightbend', m: 1 }]),
  C('Mesa Top', 'canyon', [{ id: 'waterrun', wind: [0.25, 0] }, { id: 'zigzag', m: 1 }, { id: 'pipebend', m: 1 }, { id: 'grandtour', m: 1 }]),
  C('Canyon King', 'canyon', [{ id: 'pipeloop', wind: [0.25, 0] }, { id: 'gauntlet', wind: [-0.25, 0] }, { id: 'snake', wind: [0.2, 0.1] }, { id: 'whalepond', m: 1, wind: [-0.3, 0], strokes: 4 }]),
];

const HARD = ['snake', 'fountain', 'lightbend', 'millbend', 'waterrun', 'pipebend', 'jumploop', 'gauntlet', 'grandtour', 'zigzag', 'whalepond', 'pipeloop', 'pinball', 'bridge', 'pond', 'loop'];
const THEMES = ['meadow', 'beach', 'canyon'];

// small seeded random so a remixed course is the same every time it's played
function rng(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

/** Hole points by strokes taken: a hole-in-one earns the most, every extra stroke earns less. */
export const HOLE_POINTS = [500, 300, 200, 130, 80, 50];
export const strokePoints = s => HOLE_POINTS[Math.min(s, HOLE_POINTS.length) - 1];

/** Course n (1-based): name, theme, holes (resolved, with mods applied) and the target score. */
export function courseData(n) {
  let base;
  if (n <= COURSES.length) base = COURSES[n - 1];
  else {
    const r = rng(n * 7919);
    const ids = [...HARD].sort(() => r() - 0.5).slice(0, 4);
    base = C(`Remix ${n - COURSES.length}`, THEMES[(n - 1) % 3], ids.map(id => ({
      id, m: r() < 0.5 ? 1 : 0,
      wind: r() < 0.75 ? [(r() - 0.5) * 0.6, (r() - 0.5) * 0.25] : null,
    })));
  }
  const holes = base.holes.map(spec => resolveHole(spec));
  // target: a par round with a growing share of bonuses (bonus points are 50 each)
  const f = Math.min(1, 0.75 + 0.03 * (n - 1));
  const bonus = Math.min(100, 8 * (n - 1));
  const target = Math.round(holes.reduce((a, h) => a + strokePoints(h.par) * f + bonus, 0) / 10) * 10;
  return { n, name: base.name, theme: base.theme, holes, target };
}

function resolveHole(spec) {
  const h = JSON.parse(JSON.stringify(HOLES[spec.id]));
  h.id = spec.id;
  if (spec.m) { const W = Math.max(...h.map.map(r => r.length)); h.map = h.map.map(r => r.padEnd(W, '.').split('').reverse().join('')); }
  h.wind = spec.wind || h.wind || null;
  if (spec.strokes) h.strokes = spec.strokes;
  h.strokes = Math.max(3, Math.min(5, h.strokes));
  return h;
}
