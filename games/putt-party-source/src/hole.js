// Hole model + ball physics for Putt Party. A hole is a single lane assembled from the Grab3D mini-golf track
// tiles (assets/models): a tee, straight and curved pieces, obstacle pieces and the hole-end. Every tile has its
// collision shapes written here in the tile's own coordinates (measured from the models), then placed and rotated
// with the tile. Pure maths, no rendering: world.js loads the models for the same tiles.
//
// World units: one tile = 1. x grows to the right, z grows towards the bottom of the map (the tee end).
// Tile-local axes: the lane runs along z; -z is the way out (towards the cup), +z the way in (from the tee).

export const SURF = 0.1;        // height of the turf on every tile
export const R = 0.045;         // ball radius
export const CUP_R = 0.07;      // cup radius
export const MAX_SPEED = 7.2;   // full power (tiles/s)
export const MIN_SPEED = 0.35;  // weakest tap
const RAIL = 0.42;              // inner face of the rails (|x| in tile space)
const FRICTION = 1.3, SAND_FRICTION = 4.8;
const CAPTURE = 1.7;            // faster than this over the cup and the ball lips out
const LOOP_SPEED = 2.6;         // speed needed to go round the loop
const G = 9.8;

// map letters -> tile model. Obstacles are 1 or 2 tiles long and must sit on a straight run.
export const TILE = {
  T: { model: 'track-tee' }, H: { model: 'track-hole-end' }, '#': { model: 'track-straight' },
  b: { model: 'bumper-wall' }, c: { model: 'cactus-obstacle' }, k: { model: 'castle' }, f: { model: 'fountain' },
  m: { model: 'giant-mushroom' }, l: { model: 'lighthouse' }, g: { model: 'log-tunnel' }, e: { model: 'whale-statue' },
  p: { model: 'rotating-paddle' }, s: { model: 'sand-bunker' },
  W: { model: 'windmill', len: 2 }, B: { model: 'bridge', len: 2 }, P: { model: 'water-hazard', len: 2 },
  J: { model: 'jump-ramp', len: 2 }, O: { model: 'loop-ramp', len: 2 }, X: { model: 'pipe-maze', len: 2 },
};
const DIRS = [[0, -1], [1, 0], [0, 1], [-1, 0]];     // N E S W as [dx, dz] (N = -z)

// ---------- collision shapes in tile space ----------
const seg = (ax, az, bx, bz, e = 0.72, th = 0.02) => ({ t: 'seg', ax, az, bx, bz, e, th });
const circ = (x, z, r, e = 0.72) => ({ t: 'circ', x, z, r, e });
const sides = (z0, z1) => [seg(-RAIL, z0, -RAIL, z1), seg(RAIL, z0, RAIL, z1)];
function arc(cx, cz, r, a0, a1, n = 12) {
  const out = [];
  for (let i = 0; i < n; i++) {
    const p = a0 + (a1 - a0) * i / n, q = a0 + (a1 - a0) * (i + 1) / n;
    out.push(seg(cx + Math.cos(p) * r, cz + Math.sin(p) * r, cx + Math.cos(q) * r, cz + Math.sin(q) * r));
  }
  return out;
}
/** A block across the lane with a tunnel of half-width w through it, from z0 to z1. */
const tunnel = (w, z0, z1) => [
  seg(-RAIL, z1, -w, z1), seg(w, z1, RAIL, z1), seg(-RAIL, z0, -w, z0), seg(w, z0, RAIL, z0),
  seg(-w, z0, -w, z1), seg(w, z0, w, z1),
];
const mirrorX = s => s.t === 'seg' ? { ...s, ax: -s.ax, bx: -s.bx } : { ...s, x: -s.x };

function tileShapes(kind) {
  switch (kind) {
    case '#': return { solid: sides(-0.5, 0.5) };
    case 'T': return { solid: [...sides(-0.5, 0.05), ...arc(0, 0.05, RAIL, 0, Math.PI)], start: [0, 0.12] };
    case 'H': return { solid: [...sides(-0.05, 0.5), ...arc(0, -0.05, RAIL, Math.PI, 2 * Math.PI)], cup: [0, 0] };
    case 'curve': return { solid: [...arc(0.5, 0.5, 0.92, Math.PI, 1.5 * Math.PI), circ(0.5, 0.5, 0.08)] };
    case 'b': {
      const d = [seg(-0.44, 0.45, -0.26, 0.25, 0.8, 0.03)];
      return { solid: [...sides(-0.5, 0.5), ...d, ...d.map(mirrorX)], bumpers: [circ(-0.22, -0.19, 0.075, 1.15), circ(0.22, -0.19, 0.075, 1.15), circ(0, 0.115, 0.075, 1.15)] };
    }
    case 'c': return { solid: [...sides(-0.5, 0.5), seg(-0.2, 0, 0.2, 0, 0.5, 0.075)] };
    case 'k': return { solid: [...sides(-0.5, 0.5), ...tunnel(0.13, -0.317, 0.317)] };
    case 'f': return { solid: [...sides(-0.5, 0.5), ...tunnel(0.115, -0.37, 0.37)] };
    case 'l': return { solid: [...sides(-0.5, 0.5), ...tunnel(0.1, -0.355, 0.355)] };
    case 'm': return { solid: [...sides(-0.5, 0.5), circ(0.155, -0.02, 0.11, 0.6)] };
    case 'g': return { solid: [...sides(-0.5, 0.5), ...tunnel(0.26, -0.364, 0.364)] };
    case 'e': return { solid: [...sides(-0.5, 0.5), circ(-0.3, 0, 0.14, 0.6), circ(0.38, 0, 0.07, 0.6)] };
    case 'p': return { solid: [...sides(-0.5, 0.5), circ(0, 0, 0.085)], rotor: { arms: [0, 2 * Math.PI / 3, 4 * Math.PI / 3], len: 0.385, speed: 1.6, th: 0.03 } };
    case 's': return { solid: sides(-0.5, 0.5), sand: [{ x: 0.01, z: -0.03, rx: 0.31, rz: 0.28 }] };
    case 'W': return { solid: [...sides(-1, 1), ...tunnel(0.11, -0.415, 0.415)], mill: { gate: [-0.11, 0.415, 0.11, 0.415], speed: 1.5, blades: 4, offset: Math.PI / 4 } };
    case 'B': {
      const f = [seg(-0.4, -0.92, -0.3, -0.45, 0.6, 0.015), seg(-0.4, 0.92, -0.3, 0.45, 0.6, 0.015)];
      return {
        solid: [...sides(-1, 1), ...f, ...f.map(mirrorX), seg(-0.19, -0.27, -0.19, 0.27, 0.6, 0.015), seg(0.19, -0.27, 0.19, 0.27, 0.6, 0.015)],
        water: [{ rect: [-RAIL, -0.26, -0.19, 0.26] }, { rect: [0.19, -0.26, RAIL, 0.26] }],
      };
    }
    case 'P': return { solid: sides(-1, 1), water: [{ x: -0.042, z: -0.079, rx: 0.3, rz: 0.595 }] };
    case 'J': return { solid: sides(-1, 1), pit: { rect: [-RAIL, -0.25, RAIL, 0.05] }, ramp: { x0: -0.26, x1: 0.26, zLow: 0.47, zTop: 0.06, h: 0.28 } };
    case 'O': {
      const f = [seg(-RAIL, 0.95, -0.2, 0.42, 0.7, 0.015), seg(-RAIL, -0.95, -0.2, -0.42, 0.7, 0.015)];
      return { solid: [...sides(-1, 1), ...f, ...f.map(mirrorX), seg(-0.21, -0.42, -0.21, 0.42, 0.6, 0.02), seg(0.21, -0.42, 0.21, 0.42, 0.6, 0.02)], loop: { zIn: 0.38, zOut: -0.38, r: 0.3 } };
    }
    case 'X': return {
      solid: [...sides(-1, 1), seg(-RAIL, 0.03, RAIL, 0.03, 0.7, 0.03)],
      pipes: [{ a: [-0.24, 0.7], b: [0.2, -0.69] }, { a: [0.18, 0.7], b: [-0.21, -0.69] }],
    };
  }
  return { solid: [] };
}

// ---------- the hole ----------
export class Hole {
  constructor(def) {
    this.def = def;
    this.rows = def.map.length;
    this.cols = Math.max(...def.map.map(r => r.length));
    const at = (r, c) => (r >= 0 && r < this.rows && c >= 0 && c < this.cols ? (def.map[r][c] || '.') : '.');
    // walk the lane from the tee to the cup
    let tr = -1, tc = -1;
    for (let r = 0; r < this.rows; r++) for (let c = 0; c < this.cols; c++) if (at(r, c) === 'T') { tr = r; tc = c; }
    if (tr < 0) throw new Error(`hole ${def.id}: no tee`);
    const path = [[tr, tc]], seen = new Set([tr + ',' + tc]);
    for (;;) {
      const [r, c] = path[path.length - 1];
      if (at(r, c) === 'H') break;
      const next = DIRS.map(([dx, dz]) => [r + dz, c + dx]).filter(([rr, cc]) => at(rr, cc) !== '.' && !seen.has(rr + ',' + cc));
      if (next.length !== 1) throw new Error(`hole ${def.id}: lane forks or stops at row ${r} col ${c}`);
      path.push(next[0]); seen.add(next[0][0] + ',' + next[0][1]);
    }
    this.path = path;
    const cx = c => c - this.cols / 2 + 0.5, cz = r => r - this.rows / 2 + 0.5;
    const dirOf = (a, b) => DIRS.findIndex(([dx, dz]) => b[1] - a[1] === dx && b[0] - a[0] === dz);

    // tiles: one per lane cell, except 2-long obstacles which cover two cells
    this.tiles = [];
    for (let i = 0; i < path.length; i++) {
      const [r, c] = path[i], ch = at(r, c);
      const inD = i > 0 ? dirOf(path[i], path[i - 1]) : -1;      // side the ball comes in from
      const outD = i < path.length - 1 ? dirOf(path[i], path[i + 1]) : -1;
      let kind = ch, rot;
      if (ch === 'T') rot = rotFor([0], [outD]);
      else if (ch === 'H') rot = rotFor([2], [inD]);
      else if ((inD + 2) % 4 !== outD) {
        if (ch !== '#') throw new Error(`hole ${def.id}: obstacle ${ch} on a corner`);
        kind = 'curve'; rot = rotFor([1, 2], [inD, outD]);
      } else rot = rotFor([0], [outD]);
      const spec = TILE[ch] || TILE['#'];
      let x = cx(c), z = cz(r);
      if (spec.len === 2) {
        const [r2, c2] = path[i + 1] || [];
        if (at(r2, c2) !== ch) throw new Error(`hole ${def.id}: ${ch} must be 2 tiles long`);
        const outD2 = i + 2 < path.length ? dirOf(path[i + 1], path[i + 2]) : -1;
        if (outD2 !== outD) throw new Error(`hole ${def.id}: ${ch} must be on a straight`);
        x = (x + cx(c2)) / 2; z = (z + cz(r2)) / 2; i++;
      }
      const tile = { ch, kind, model: kind === 'curve' ? 'track-curve' : spec.model, x, z, rot, len: spec.len || 1 };
      tile.shapes = tileShapes(kind);
      this.tiles.push(tile);
    }

    // place every tile's shapes in the world
    this.segs = []; this.circs = []; this.bumpers = []; this.sand = []; this.water = []; this.pits = [];
    this.rotors = []; this.mills = []; this.ramps = []; this.loops = []; this.pipes = [];
    for (const t of this.tiles) {
      const P = (x, z) => toWorld(t, x, z);
      const s = t.shapes;
      for (const sh of s.solid) {
        if (sh.t === 'seg') { const a = P(sh.ax, sh.az), b = P(sh.bx, sh.bz); this.segs.push({ ax: a[0], az: a[1], bx: b[0], bz: b[1], e: sh.e, th: sh.th }); }
        else { const p = P(sh.x, sh.z); this.circs.push({ x: p[0], z: p[1], r: sh.r, e: sh.e }); }
      }
      for (const sh of s.bumpers || []) { const p = P(sh.x, sh.z); this.bumpers.push({ x: p[0], z: p[1], r: sh.r, e: sh.e, hit: -9, tile: t, lx: sh.x, lz: sh.z }); }
      (s.sand || []).forEach(z => this.sand.push({ ...z, tile: t }));
      (s.water || []).forEach(z => this.water.push({ ...z, tile: t }));
      if (s.pit) this.pits.push({ ...s.pit, tile: t });
      if (s.start) { const p = P(...s.start); this.teePos = { x: p[0], z: p[1] }; }
      if (s.cup) { const p = P(...s.cup); this.cupPos = { x: p[0], z: p[1] }; this.cupTile = t; }
      if (s.rotor) { const p = P(0, 0); this.rotors.push({ ...s.rotor, x: p[0], z: p[1], angle: 0, tile: t }); }
      if (s.mill) {
        const a = P(s.mill.gate[0], s.mill.gate[1]), b = P(s.mill.gate[2], s.mill.gate[3]), n = dirWorld(t, 0, 1);
        this.mills.push({ ...s.mill, ax: a[0], az: a[1], bx: b[0], bz: b[1], nx: n[0], nz: n[1], angle: 0, tile: t });
      }
      if (s.ramp) this.ramps.push({ ...s.ramp, tile: t });
      if (s.loop) this.loops.push({ ...s.loop, tile: t });
      for (const p of s.pipes || []) { const a = P(...p.a), b = P(...p.b); this.pipes.push({ a: { x: a[0], z: a[1] }, b: { x: b[0], z: b[1] }, tile: t }); }
    }
    this.cupY = SURF;
    this.wind = def.wind ? { x: def.wind[0], z: def.wind[1] } : null;
    // course bounds (for the overview camera)
    const ext = this.tiles.flatMap(t => [toWorld(t, -0.5, -t.len / 2), toWorld(t, 0.5, t.len / 2)]);
    this.bounds = { x0: Math.min(...ext.map(p => p[0])), x1: Math.max(...ext.map(p => p[0])), z0: Math.min(...ext.map(p => p[1])), z1: Math.max(...ext.map(p => p[1])) };
    this.moveMovers(0);
  }

  // ---------- lookups ----------
  /** The tile under (x, z), with the point in that tile's own coordinates. */
  tileAt(x, z) {
    for (const t of this.tiles) {
      const [u, v] = toLocal(t, x, z), hl = t.len / 2;
      if (u >= -0.5 && u <= 0.5 && v >= -hl && v <= hl) return { t, u, v };
    }
    return null;
  }
  inLane(x, z) { return !!this.tileAt(x, z); }
  heightAt(x, z) {
    const h = this.tileAt(x, z);
    if (h && h.t.shapes.ramp) {
      const rp = h.t.shapes.ramp;
      if (h.u >= rp.x0 && h.u <= rp.x1 && h.v <= rp.zLow && h.v >= rp.zTop) return SURF + rp.h * (rp.zLow - h.v) / (rp.zLow - rp.zTop);
      if (inZone(h.t.shapes.pit, h.u, h.v)) return SURF - 0.07;
    }
    return SURF;
  }
  /** Near the cup counts as "on the green". */
  onGreen(b) { return this.cupDist(b) < 1.15; }
  cupDist(b) { return Math.hypot(this.cupPos.x - b.x, this.cupPos.z - b.z); }
  /**
   * Aiming guideline: the ball's path for `len` tiles along `angle`, bouncing off the first rail or post it meets
   * (one bounce, like the bank-shot preview in Golf Battle). Returns the corner points [[x, z], ...].
   */
  traceGuide(x, z, angle, len) {
    let dx = Math.sin(angle), dz = -Math.cos(angle), px = x, pz = z, left = len, bounced = false;
    const pts = [[px, pz]], step = 0.02;
    while (left > 0) {
      const nx = px + dx * step, nz = pz + dz * step;
      let hit = null;
      for (const s of this.segs) {
        const ex = s.bx - s.ax, ez = s.bz - s.az, L2 = ex * ex + ez * ez;
        const t = Math.max(0, Math.min(1, L2 ? ((nx - s.ax) * ex + (nz - s.az) * ez) / L2 : 0));
        const qx = s.ax + ex * t, qz = s.az + ez * t, d = Math.hypot(nx - qx, nz - qz);
        if (d < R + s.th) { hit = [(nx - qx) / (d || 1), (nz - qz) / (d || 1)]; break; }
      }
      if (!hit) for (const c of this.circs.concat(this.bumpers)) {
        const d = Math.hypot(nx - c.x, nz - c.z);
        if (d < c.r + R) { hit = [(nx - c.x) / d, (nz - c.z) / d]; break; }
      }
      if (hit) {
        pts.push([px, pz]);
        if (bounced) return pts;
        const dot = dx * hit[0] + dz * hit[1];
        dx -= 2 * dot * hit[0]; dz -= 2 * dot * hit[1];
        bounced = true;
        continue;
      }
      px = nx; pz = nz; left -= step;
      if (Math.hypot(px - this.cupPos.x, pz - this.cupPos.z) < CUP_R * 0.7) break;
    }
    pts.push([px, pz]);
    return pts;
  }
  /** Direction of the lane at the tee (angle, 0 = towards -z). */
  teeAngle() { const d = dirWorld(this.tiles[0], 0, -1); return Math.atan2(d[0], -d[1]); }

  // ---------- moving parts ----------
  millBlocked(m) {
    for (let i = 0; i < m.blades; i++) if (Math.cos(m.angle + m.offset + i * 2 * Math.PI / m.blades) < -0.92) return true;
    return false;
  }
  moveMovers(t) {
    this.t = t;
    for (const m of this.mills) m.angle = m.speed * t;
    for (const r of this.rotors) r.angle = r.speed * t;
  }

  // ---------- the ball ----------
  newBall() { return { x: this.teePos.x, z: this.teePos.z, vx: 0, vz: 0, moving: false, spin: 0, t: 0, inCup: false, onSand: false, lipT: -9, air: null, loop: null }; }

  strike(b, angle, power) {
    const v = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * power;
    b.vx = Math.sin(angle) * v; b.vz = -Math.cos(angle) * v;
    b.moving = true; b.t = 0; b.lastX = b.x; b.lastZ = b.z; b.pushed = false;
  }

  /** Advance the ball by dt. emit(type, data) reports bounces, hazards, the cup and the stop. */
  step(b, dt, emit) {
    if (!b.moving) {           // a resting ball can still be swept by a paddle or a windmill blade
      if (!b.inCup && (this.rotors.length || this.mills.length)) {
        b.lastSafeX = b.x; b.lastSafeZ = b.z;
        this.collideMoving(b, emit);
        if (b.moving) { b.t = 0; b.pushed = true; }
      }
      return;
    }
    const sp = Math.hypot(b.vx, b.vz);
    const n = Math.max(1, Math.min(30, Math.ceil(sp * dt / 0.012)));
    for (let i = 0; i < n && b.moving; i++) this.sub(b, dt / n, emit);
  }

  sub(b, dt, emit) {
    b.t += dt;
    // round the loop: the ball follows the track, then carries on out of the far side
    if (b.loop) {
      const L = b.loop;
      L.k += dt / L.T;
      if (L.k >= 1) {
        const o = toWorld(L.tile, 0, L.zOut), d = dirWorld(L.tile, 0, -1);
        b.x = o[0]; b.z = o[1]; b.vx = d[0] * L.v; b.vz = d[1] * L.v; b.loop = null; b.y = undefined;
      } else {
        const a = L.k * 2 * Math.PI;
        const p = toWorld(L.tile, 0, L.zIn + (L.zOut - L.zIn) * L.k - Math.sin(a) * L.r);
        b.x = p[0]; b.z = p[1]; b.y = SURF + R + (1 - Math.cos(a)) * L.r;
        b.spin += L.v * dt / R;
      }
      return;
    }
    // in the air off the jump ramp
    if (b.air) {
      const A = b.air;
      A.vy -= G * dt; A.y += A.vy * dt;
      b.x += b.vx * dt; b.z += b.vz * dt;
      b.y = A.y;
      this.collideStatic(b, emit);
      const ground = this.heightAt(b.x, b.z) + R;
      if (A.y <= ground && A.vy < 0) { b.air = null; b.y = undefined; b.vx *= 0.75; b.vz *= 0.75; emit('land', { power: -A.vy }); }
      return;
    }

    let ax = 0, az = 0, sp = Math.hypot(b.vx, b.vz);
    const here = this.tileAt(b.x, b.z);
    // jump ramp: uphill on the way in, launch off the top
    if (here && here.t.shapes.ramp) {
      const rp = here.t.shapes.ramp, t = here.t;
      if (here.u >= rp.x0 && here.u <= rp.x1 && here.v <= rp.zLow && here.v >= rp.zTop) {
        const d = dirWorld(t, 0, 1);  // downhill points back towards the tee
        const slope = rp.h / (rp.zLow - rp.zTop);
        ax += d[0] * G * slope * 0.55; az += d[1] * G * slope * 0.55;
        const vIn = -(b.vx * d[0] + b.vz * d[1]);
        if (here.v - rp.zTop < 0.02 && vIn > 0.3) {
          b.air = { y: SURF + rp.h + R, vy: vIn * Math.sin(Math.atan(slope)) * 0.9 };
          emit('jump', { power: vIn });
          return;
        }
      }
    }
    if (this.wind && sp > 0.15) { ax += this.wind.x; az += this.wind.z; }
    // the cup funnels a slow ball in
    const dxC = this.cupPos.x - b.x, dzC = this.cupPos.z - b.z, dC = Math.hypot(dxC, dzC);
    if (dC < CUP_R + 0.05 && sp < 1.2 && dC > 1e-4) { ax += dxC / dC * 2.2; az += dzC / dC * 2.2; }
    b.vx += ax * dt; b.vz += az * dt;
    // rolling friction (sand is slow)
    const inSand = this.inZones(this.sand, b.x, b.z);
    const mu = inSand ? SAND_FRICTION : FRICTION;
    sp = Math.hypot(b.vx, b.vz);
    if (sp > 0) { const k = Math.max(0, sp - mu * dt) / sp; b.vx *= k; b.vz *= k; sp *= k; }
    b.x += b.vx * dt; b.z += b.vz * dt;
    b.spin += sp * dt / R;

    if (inSand && !b.onSand) { b.onSand = true; b.vx *= 0.7; b.vz *= 0.7; emit('sand', {}); }
    else if (!inSand) b.onSand = false;
    if (this.inZones(this.water, b.x, b.z, R * 0.3)) { b.moving = false; emit('water', { x: b.x, z: b.z }); return; }
    if (this.inZones(this.pits, b.x, b.z, R * 0.5)) { b.moving = false; emit('pit', { x: b.x, z: b.z }); return; }

    // loop entry: fast enough goes round, too slow rolls back
    for (const L of this.loops) {
      const [u, v] = toLocal(L.tile, b.x, b.z), d = dirWorld(L.tile, 0, -1);
      const vIn = b.vx * d[0] + b.vz * d[1];
      if (Math.abs(u) < 0.2 && v < L.zIn && v > L.zIn - 0.12 && vIn > 0) {
        if (vIn >= LOOP_SPEED) { b.loop = { tile: L.tile, zIn: L.zIn, zOut: L.zOut, r: L.r, k: 0, T: 0.55, v: vIn * 0.8 }; emit('loop', { power: vIn }); return; }
        b.vx = -b.vx * 0.5; b.vz = -b.vz * 0.5; emit('loopFail', {});
      }
    }
    // pipes: in one end, out of the other
    for (const p of this.pipes) for (const [from, to, out] of [[p.a, p.b, -1], [p.b, p.a, 1]]) {
      if (Math.hypot(b.x - from.x, b.z - from.z) < 0.07 && b.t - (b.pipeT ?? -9) > 0.4) {
        const sp2 = Math.max(1.2, Math.hypot(b.vx, b.vz) * 0.9), d = dirWorld(p.tile, 0, out);
        b.x = to.x + d[0] * 0.1; b.z = to.z + d[1] * 0.1; b.vx = d[0] * sp2; b.vz = d[1] * sp2;
        b.pipeT = b.t; emit('pipe', {});
      }
    }

    this.collideStatic(b, emit);
    this.collideMoving(b, emit);

    // belt and braces against tunnelling through a rail
    if (!this.inLane(b.x, b.z)) { b.x = b.lastSafeX ?? b.lastX; b.z = b.lastSafeZ ?? b.lastZ; b.vx *= -0.4; b.vz *= -0.4; }
    else { b.lastSafeX = b.x; b.lastSafeZ = b.z; }

    // cup
    const d = this.cupDist(b);
    sp = Math.hypot(b.vx, b.vz);
    if (d < CUP_R) {
      if (sp < CAPTURE) { b.moving = false; b.inCup = true; b.vx = b.vz = 0; emit('cup', { speed: sp }); return; }
      if (b.t - b.lipT > 0.3) {
        b.lipT = b.t;
        const a = (Math.random() < 0.5 ? -1 : 1) * (0.25 + Math.random() * 0.3), cs = Math.cos(a), sn = Math.sin(a);
        const vx = b.vx * cs - b.vz * sn, vz = b.vx * sn + b.vz * cs;
        b.vx = vx * 0.8; b.vz = vz * 0.8;
        emit('lip', {});
      }
    }
    if (sp < 0.05 && this.heightAt(b.x, b.z) <= SURF + 0.005) { b.moving = false; b.vx = b.vz = 0; emit('stop', {}); }
    else if (b.t > 25) { b.moving = false; b.vx = b.vz = 0; emit('stop', {}); }
  }

  inZones(list, x, z, inset = 0) {
    for (const zn of list) { const [u, v] = toLocal(zn.tile, x, z); if (inZone(zn, u, v, inset)) return true; }
    return false;
  }

  collideStatic(b, emit) {
    for (const s of this.segs) this.hitSeg(b, s.ax, s.az, s.bx, s.bz, s.th, s.e, 0, 0, null, emit, 'bounce');
    for (const c of this.circs) this.hitCirc(b, c, emit, 'bounce');
    for (const c of this.bumpers) if (this.hitCirc(b, c, emit, 'bumper')) c.hit = this.t;
  }
  collideMoving(b, emit) {
    for (const m of this.mills) if (this.millBlocked(m)) this.hitSeg(b, m.ax, m.az, m.bx, m.bz, 0.03, 0.8, m.nx * 0.6, m.nz * 0.6, null, emit, 'mill');
    for (const r of this.rotors) for (const a0 of r.arms) {
      const a = a0 + r.angle, d = dirWorld(r.tile, Math.sin(a), -Math.cos(a));   // arm 0 starts pointing out of the tile
      this.hitSeg(b, r.x, r.z, r.x + d[0] * r.len, r.z + d[1] * r.len, r.th, 0.85, 0, 0, r, emit, 'paddle');
    }
  }

  hitCirc(b, c, emit, kind) {
    const dx = b.x - c.x, dz = b.z - c.z, d = Math.hypot(dx, dz), r = c.r + R;
    if (d >= r || d < 1e-6) return false;
    const nx = dx / d, nz = dz / d;
    b.x = c.x + nx * r; b.z = c.z + nz * r;
    return this.respond(b, nx, nz, 0, 0, c.e, emit, kind, c);
  }

  /** Ball against a segment; surface velocity (svx, svz), or a rotor turning about its centre. */
  hitSeg(b, ax, az, bx, bz, th, e, svx, svz, rotor, emit, kind) {
    const ex = bx - ax, ez = bz - az, L2 = ex * ex + ez * ez;
    let t = L2 ? ((b.x - ax) * ex + (b.z - az) * ez) / L2 : 0;
    t = Math.max(0, Math.min(1, t));
    const px = ax + ex * t, pz = az + ez * t;
    const dx = b.x - px, dz = b.z - pz, d = Math.hypot(dx, dz), r = R + th;
    if (d >= r) return false;
    let nx, nz;
    if (d < 1e-6) { const l = Math.sqrt(L2) || 1; nx = -ez / l; nz = ex / l; } else { nx = dx / d; nz = dz / d; }
    b.x = px + nx * r; b.z = pz + nz * r;
    let vx = svx, vz = svz;
    if (rotor) {   // arms turn from -z towards +x as the angle grows: surface velocity = speed * (-rz, rx)
      const rx = px - rotor.x, rz = pz - rotor.z; vx = -rotor.speed * rz; vz = rotor.speed * rx;
    }
    return this.respond(b, nx, nz, vx, vz, e, emit, kind);
  }

  respond(b, nx, nz, svx, svz, e, emit, kind, obj) {
    let rx = b.vx - svx, rz = b.vz - svz;
    const vn = rx * nx + rz * nz;
    if (vn >= 0) return false;
    rx -= (1 + e) * vn * nx; rz -= (1 + e) * vn * nz;
    const tn = rx * nx + rz * nz;
    rx = (rx - tn * nx) * 0.97 + tn * nx; rz = (rz - tn * nz) * 0.97 + tn * nz;
    b.vx = rx + svx; b.vz = rz + svz;
    if (-vn > 0.2) emit(kind, { power: -vn, x: b.x, z: b.z, obj });
    b.moving = true;
    return true;
  }
}

// ---------- tile transforms (same convention as three.js rotation.y) ----------
export function toWorld(t, x, z) {
  const c = Math.cos(t.rot), s = Math.sin(t.rot);
  return [t.x + x * c + z * s, t.z - x * s + z * c];
}
export function toLocal(t, x, z) {
  const c = Math.cos(t.rot), s = Math.sin(t.rot), dx = x - t.x, dz = z - t.z;
  return [dx * c - dz * s, dx * s + dz * c];
}
export function dirWorld(t, x, z) { const c = Math.cos(t.rot), s = Math.sin(t.rot); return [x * c + z * s, -x * s + z * c]; }
function inZone(zn, u, v, inset = 0) {
  if (!zn) return false;
  if (zn.rect) { const [x0, z0, x1, z1] = zn.rect; return u > x0 + inset && u < x1 - inset && v > z0 + inset && v < z1 - inset; }
  const a = (u - zn.x) / Math.max(0.01, zn.rx - inset), c = (v - zn.z) / Math.max(0.01, zn.rz - inset);
  return a * a + c * c < 1;
}
/** Rotation (k x 90°, as three.js rotation.y) taking the tile's local open sides (N E S W indices) onto `world`. */
function rotFor(local, world) {
  for (let k = 0; k < 4; k++) {
    const m = local.map(i => (i - k + 8) % 4);   // rotating by +90° turns N into W: side index goes down by one
    if (m.length === 1 ? m[0] === world[0] : (m[0] === world[0] && m[1] === world[1]) || (m[0] === world[1] && m[1] === world[0])) return k * Math.PI / 2;
  }
  return 0;
}
