// Rush Hour-style puzzle solver (pure JS, runs in a Web Worker; no three.js).
//
// Rules: a move = slide ONE car along its own axis by any whole number of grid steps,
// stopping anywhere inside the lot, or drive it out through an open gap in the fence
// (only possible when nothing blocks its lane all the way out). The goal is an empty lot.
//
// Goal: every TARGET car out (cars without a target flag all count as targets). Non-target
// cars are blockers: they can slide but never leave.
// Input:  { cars: [{ id, x0, z0, x1, z1, dx, dz, target }],   // world units; dx/dz = forward axis
//           obstacles: [{ x0, z0, x1, z1 }],            // fences / props (fixed)
//           bounds: { x0, z0, x1, z1 },                 // where a parked car may sit
//           step }                                      // grid size in world units (3)
// Output: { expanded, path: [{ id, exit, sign, to: {x0, z0} | null,
//                              cars: [{ id, x0, z0 } | { id, gone: true }] }] }  or null
//
// Breadth-first search over board states, so the path is a true shortest solution.

export function solvePuzzle({ cars, obstacles, bounds, step = 3, maxNodes = 600000 }) {
  const n = cars.length, GONE = 32767;
  if (!n) return null;
  const isTarget = cars.map(c => c.target !== false);
  const done = st => st.every((v, j) => !isTarget[j] || v === GONE);

  // positions are stored as integer step offsets from each car's start
  const boxAt = (i, off) => {
    const c = cars[i], d = off * step;
    return { x0: c.x0 + c.dx * d, x1: c.x1 + c.dx * d, z0: c.z0 + c.dz * d, z1: c.z1 + c.dz * d };
  };
  // free distance from box b moving along (dx, dz) to box o, or Infinity if o is not in the lane
  const gapTo = (b, dx, dz, o) => {
    if (dx !== 0) {
      if (!(o.z0 < b.z1 && o.z1 > b.z0)) return Infinity;
      const g = dx > 0 ? o.x0 - b.x1 : b.x0 - o.x1; return g < 0 ? Infinity : g;
    }
    if (!(o.x0 < b.x1 && o.x1 > b.x0)) return Infinity;
    const g = dz > 0 ? o.z0 - b.z1 : b.z0 - o.z1; return g < 0 ? Infinity : g;
  };
  // room to the edge of the parking area in that direction
  const toBound = (b, dx, dz) => dx > 0 ? bounds.x1 - b.x1 : dx < 0 ? b.x0 - bounds.x0 : dz > 0 ? bounds.z1 - b.z1 : b.z0 - bounds.z0;

  const start = new Array(n).fill(0);
  const startKey = start.join(',');
  const prev = new Map([[startKey, null]]);
  let frontier = [start], expanded = 0;

  while (frontier.length) {
    const next = [];
    for (const st of frontier) {
      if (++expanded > maxNodes) return null;
      const key = st.join(',');
      const boxes = st.map((off, i) => off === GONE ? null : boxAt(i, off));
      for (let i = 0; i < n; i++) {
        if (st[i] === GONE) continue;
        const b = boxes[i];
        for (const sign of [1, -1]) {
          const dx = cars[i].dx * sign, dz = cars[i].dz * sign;
          let gap = Infinity;
          for (const o of obstacles) { const g = gapTo(b, dx, dz, o); if (g < gap) gap = g; }
          for (let j = 0; j < n; j++) if (j !== i && boxes[j]) { const g = gapTo(b, dx, dz, boxes[j]); if (g < gap) gap = g; }
          const exitOpen = gap === Infinity && isTarget[i];
          const room = Math.min(gap, toBound(b, dx, dz));
          const maxSteps = Math.floor(room / step + 1e-6);
          const targets = [];
          for (let k = 1; k <= maxSteps; k++) targets.push(st[i] + sign * k);
          if (exitOpen) targets.push(GONE);
          for (const t of targets) {
            const ns = st.slice(); ns[i] = t;
            const nk = ns.join(',');
            if (prev.has(nk)) continue;
            prev.set(nk, { from: key, car: i, sign, to: t });
            if (done(ns)) return { expanded, path: buildPath(nk) };
            next.push(ns);
          }
        }
      }
    }
    frontier = next;
  }
  return null;

  function buildPath(goalKey) {
    const steps = [];
    for (let k = goalKey; k !== startKey; k = prev.get(k).from) steps.push({ key: k, ...prev.get(k) });
    steps.reverse();
    return steps.map(s => {
      const st = s.key.split(',').map(Number);
      const exit = s.to === GONE;
      const tb = exit ? null : boxAt(s.car, s.to);
      return {
        id: cars[s.car].id, sign: s.sign, exit,
        to: exit ? null : { x0: tb.x0, z0: tb.z0 },
        cars: st.map((off, j) => off === GONE ? { id: cars[j].id, gone: true } : { id: cars[j].id, ...(() => { const bb = boxAt(j, off); return { x0: bb.x0, z0: bb.z0 }; })() }),
      };
    });
  }
}
