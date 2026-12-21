// Level logic: spawning, swipe-to-move cars, collisions, exiting via the roads.
// Ported from MovableController / ObstacleController / LevelObjectsSpawner / LevelController.
import * as THREE from 'three';
import { Assets, cloneModel } from './assets.js';
import { tween, Ease, wait } from './tween.js';
import { Audio, vibrate } from './audio.js';
import { FX } from './fx.js';
import { ROAD_GAP, ROAD_WIDTH } from './env.js';

export const MAX_SPEED = 30;      // GameConfiguration.maxSpeed
export const ACCELERATION = 400;  // GameConfiguration.acceleration
const TURN_RADIUS = 2.5;
const EPS = 1e-4;

const CAR_TYPES = {
  car5: { size: [3, 5], model: 'car_3x5' },
  car6: { size: [3, 6], model: 'car_3x6' },
  car9: { size: [3, 9], model: 'car_3x9' },
};
const OBSTACLE_TYPES = {
  fence: { size: [3, 1], model: 'concrete_fence', mat: 'fence' },
  bollard: { size: [3, 1], model: 'bollard', mat: 'bollard', moving: true },
  hydrant: { size: [1, 1], model: 'fire_hydrant', mat: 'hydrant' },
  mailbox: { size: [2, 2], model: 'mail_box', mat: 'mailbox' },
  cone: { size: [2, 2], model: 'road_cone', mat: 'cone' },
  trash: { size: [1, 1], model: 'trash_bin', mat: 'trash' },
};

// Facing vector for a Unity-style yaw (degrees, clockwise, 0 = up the screen)
const facing = deg => { const r = deg * Math.PI / 180; return new THREE.Vector2(Math.sin(r), -Math.cos(r)); };

// Same cell layout as FieldElement.GetGridCells -> axis-aligned box in world units
function footprint([sx, sy], [px, py], angle) {
  const a = ((angle % 360) + 360) % 360;
  let x0, x1, y0, y1;
  if (a === 0) { x0 = px; x1 = px + sx - 1; y0 = py; y1 = py + sy - 1; }
  else if (a === 90) { x0 = px - sy + 1; x1 = px; y0 = py; y1 = py + sx - 1; }
  else if (a === 180) { x0 = px - sx + 1; x1 = px; y0 = py - sy + 1; y1 = py; }
  else { x0 = px; x1 = px + sy - 1; y0 = py - sx + 1; y1 = py; }
  return { x0, z0: y0, x1: x1 + 1, z1: y1 + 1 };
}

const overlap = (a, b) => a.x0 < b.x1 - EPS && a.x1 > b.x0 + EPS && a.z0 < b.z1 - EPS && a.z1 > b.z0 + EPS;

/** Shared node layout: root(position) > tilt(wobble/bump) > yaw > scaleNode > model */
function makeNodes(level) {
  const root = new THREE.Group();
  const tilt = new THREE.Group();
  const yaw = new THREE.Group();
  const scaleNode = new THREE.Group();
  root.add(tilt); tilt.add(yaw); yaw.add(scaleNode);
  level.group.add(root);
  return { root, tilt, yaw, scaleNode };
}

// GameConfiguration.collisionData: tilt 20°, then -10°, then back to 0 (0.1s each)
function wobble(node, dir, onDone) {
  const axis = new THREE.Vector3(dir.y, 0, -dir.x).normalize();
  const steps = [[20, Ease.quadOut], [-10, Ease.sineInOut], [0, Ease.sineOut]];
  let from = 0;
  const run = i => {
    if (i >= steps.length) { node.quaternion.identity(); onDone && onDone(); return; }
    const [to, ease] = steps[i]; const f = from;
    tween(0.1, k => node.quaternion.setFromAxisAngle(axis, THREE.MathUtils.degToRad(f + (to - f) * k)), {
      ease, onComplete: () => { from = to; run(i + 1); },
    });
  };
  run(0);
}

class Obstacle {
  constructor(level, [type, px, py, angle]) {
    this.level = level;
    this.def = OBSTACLE_TYPES[type];
    this.type = type;
    this.box = footprint(this.def.size, [px, py], angle);
    this.blocking = true;
    this.tilting = false;
    Object.assign(this, makeNodes(level));
    this.root.position.set((this.box.x0 + this.box.x1) / 2, 0, (this.box.z0 + this.box.z1) / 2);
    this.yaw.rotation.y = -angle * Math.PI / 180;

    if (type === 'bollard') {
      this.tops = [];
      for (const x of [-1, 0, 1]) {
        const b = cloneModel('bollard', Assets.mats.bollard);
        b.scale.setScalar(3);
        b.position.x = x;
        this.scaleNode.add(b);
        b.traverse(o => { if (o.name === 'moving_top') this.tops.push(o); });
      }
      this.bollardTime = 0;
      this.bollardPhase = 0;
    } else {
      this.scaleNode.add(cloneModel(this.def.model, Assets.mats[this.def.mat]));
    }
  }

  // Bollards: 0.7s lowering (blocking), 2s down (passable), 0.5s rising, 0.7s up
  update(dt) {
    if (!this.tops) return;
    const PH = [[0.7, 1, 0, -0.443], [2, 0, -0.443, -0.443], [0.5, 1, -0.443, 0], [0.7, 1, 0, 0]];
    if (this.bollardPhase === 2 && this.bollardTime === 0 && this.level.anyCarOverlaps(this.box)) return; // wait for cars to pass
    this.bollardTime += dt;
    const [dur, block, a, b] = PH[this.bollardPhase];
    this.blocking = !!block;
    const k = Ease.sineInOut(Math.min(1, this.bollardTime / dur));
    for (const t of this.tops) t.position.y = a + (b - a) * k;
    if (this.bollardTime >= dur) { this.bollardTime = 0; this.bollardPhase = (this.bollardPhase + 1) % 4; }
  }

  hit(dir) {
    if (this.tilting) return;
    this.tilting = true;
    wobble(this.tilt, dir, () => { this.tilting = false; });
  }
}

// Invisible "wall" at the lot edge: blocker cars may not leave through an opening.
const EDGE_WALL = { isWall: true, hit() {} };

class Car {
  constructor(level, [type, px, py, angle], colorIndex, target = false) {
    this.level = level;
    this.target = target;
    this.def = CAR_TYPES[type];
    this.angle = ((angle % 360) + 360) % 360;
    this.box = footprint(this.def.size, [px, py], this.angle);
    this.length = this.def.size[1];
    this.state = 'idle'; // idle | moving | exiting | gone
    this.speed = 0;
    this.dir = new THREE.Vector2();
    this.tilting = false;
    this.bumping = false;
    Object.assign(this, makeNodes(level));

    this.colorIndex = colorIndex;
    this.material = (target ? Assets.targetMat : Assets.carMats[colorIndex % Assets.carMats.length]).clone();
    const model = cloneModel(this.def.model, this.material);
    this.model = model;
    if (target) { // bobbing marker above the car that has to escape
      this.marker = new THREE.Mesh(new THREE.ConeGeometry(1.1, 2.2, 4), new THREE.MeshLambertMaterial({ color: 0xffd23c, emissive: 0x6a4a00 }));
      this.marker.rotation.x = Math.PI;
      this.marker.position.y = 4.6;
      this.root.add(this.marker);
    }
    model.rotation.y = Math.PI / 2; // model length runs along +X; game "forward" is -Z
    this.scaleNode.add(model);

    // Invisible pick box covering the footprint
    const w = this.box.x1 - this.box.x0, d = this.box.z1 - this.box.z0;
    this.pick = new THREE.Mesh(new THREE.BoxGeometry(w, 2.5, d), new THREE.MeshBasicMaterial({ visible: false }));
    this.pick.position.y = 1.25;
    this.pick.userData.car = this;
    this.root.add(this.pick);

    this.syncFromBox();
  }

  get center() { return new THREE.Vector2((this.box.x0 + this.box.x1) / 2, (this.box.z0 + this.box.z1) / 2); }

  syncFromBox() {
    const c = this.center;
    this.root.position.set(c.x, 0, c.y);
    this.yaw.rotation.y = -this.angle * Math.PI / 180;
  }

  flash() { // "Shine" on tap
    const m = this.material;
    tween(0.4, (k, raw) => {
      const v = raw < 0.5 ? Ease.sineOut(raw * 2) : 1 - Ease.sineIn((raw - 0.5) * 2);
      m.emissive.setScalar(0.35 * v);
    });
  }

  get axis() { const f = facing(this.angle); return { x: Math.round(f.x), y: Math.round(f.y) }; }

  // ---- Drag to position (Rush Hour style) ----
  /** Start dragging: work out how far the car can travel each way, and whether that way leads out. */
  beginDrag() {
    if (this.state !== 'idle' || this.bumping || this.settling) return false;
    const ax = this.axis;
    const side = sign => {
      const d = { x: ax.x * sign, y: ax.y * sign };
      const { blocker, gap } = this.level.findBlocker(this, d);
      const room = this.level.roomToBound(this, d);
      return blocker && !blocker.isWall ? { max: Math.min(gap, room), exit: false, room }
        : blocker ? { max: room, exit: false, room } : { max: room, exit: true, room };
    };
    this.dragFwd = side(1); this.dragBack = side(-1);
    this.dragStart = { ...this.box };
    this.moveFrom = { ...this.box };
    this.dragOff = 0;
    this.dragging = true;
    this.flash();
    vibrate(8);
    return true;
  }

  /** Follow the finger: offset in world units along the car's axis (+ = forward). */
  dragTo(off) {
    if (!this.dragging) return;
    const EXIT_PULL = 2.2; // drag this far past the lot edge through an open gap and the car drives off
    const hi = this.dragFwd.exit ? this.dragFwd.room + EXIT_PULL + 0.01 : this.dragFwd.max;
    const lo = this.dragBack.exit ? -(this.dragBack.room + EXIT_PULL + 0.01) : -this.dragBack.max;
    off = Math.max(lo, Math.min(hi, off));
    this.dragOff = off;
    const ax = this.axis, b = this.dragStart;
    this.box = { x0: b.x0 + ax.x * off, x1: b.x1 + ax.x * off, z0: b.z0 + ax.y * off, z1: b.z1 + ax.y * off };
    this.syncFromBox();
    if (off >= hi - 0.02 && this.dragFwd.exit) this.driveOut(1);
    else if (off <= lo + 0.02 && this.dragBack.exit) this.driveOut(-1);
  }

  /** Let go: settle on the nearest grid square inside the lot. */
  endDrag() {
    if (!this.dragging) return;
    this.dragging = false;
    const g = this.level.step;
    const hiIn = Math.floor((this.dragFwd.exit ? this.dragFwd.room : this.dragFwd.max) / g + 1e-6);
    const loIn = -Math.floor((this.dragBack.exit ? this.dragBack.room : this.dragBack.max) / g + 1e-6);
    const k = Math.max(loIn, Math.min(hiIn, Math.round(this.dragOff / g)));
    const ax = this.axis, b = this.dragStart;
    const target = { x0: b.x0 + ax.x * k * g, x1: b.x1 + ax.x * k * g, z0: b.z0 + ax.y * k * g, z1: b.z1 + ax.y * k * g };
    this.slideTo(target, 0.12, () => this.level.finishMove(this, false));
  }

  /** Quick flick: slide all the way (to whatever blocks it, or out through a gap). */
  flick(sign) {
    if (!this.dragging) return;
    this.dragging = false;
    this.tryMove(sign, true);
  }

  driveOut(sign) {
    this.dragging = false;
    const d = this.axis;
    this.dir.set(d.x * sign, d.y * sign);
    this.reversing = sign < 0;
    this.speed = MAX_SPEED * 0.6;
    this.beginExit();
  }

  /** Animate the box to a target (used when settling a drag, undo and scripted moves). */
  slideTo(target, dur, done) {
    const from = { ...this.box };
    this.settling = true;
    tween(dur, k => {
      this.box = { x0: from.x0 + (target.x0 - from.x0) * k, x1: from.x1 + (target.x1 - from.x1) * k, z0: from.z0 + (target.z0 - from.z0) * k, z1: from.z1 + (target.z1 - from.z1) * k };
      this.syncFromBox();
    }, { ease: Ease.quadOut, onComplete: () => { this.box = { ...target }; this.syncFromBox(); this.settling = false; done && done(); } });
  }

  /** Swipe along the car's axis: sign = +1 drives forward, -1 reverses */
  tryMove(sign, keepFrom = false) {
    if (this.state !== 'idle' || this.bumping) return false;
    if (!keepFrom) this.moveFrom = { ...this.box };
    this.dir.copy(facing(this.angle)).multiplyScalar(sign);
    this.dir.x = Math.round(this.dir.x); this.dir.y = Math.round(this.dir.y);
    this.reversing = sign < 0;
    this.speed = 0;
    this.state = 'moving';
    this.flash();
    vibrate(12);
    return true;
  }

  hit(dir) {
    if (this.tilting || this.state !== 'idle') return;
    this.tilting = true;
    wobble(this.tilt, dir, () => { this.tilting = false; });
  }

  updateMoving(dt) {
    this.speed = Math.min(MAX_SPEED, this.speed + ACCELERATION * dt);
    let step = this.speed * dt;
    const { blocker, gap } = this.level.findBlocker(this, this.dir);
    if (blocker && step >= gap) {
      this.shift(gap);
      this.snap();
      this.collide(blocker);
      return;
    }
    this.shift(step);
    // Leading edge has reached the road -> leave the parking lot
    const W = this.level.W, H = this.level.H, b = this.box, g = ROAD_GAP;
    if ((this.dir.y < 0 && b.z0 < -g) || (this.dir.y > 0 && b.z1 > H + g) || (this.dir.x < 0 && b.x0 < -g) || (this.dir.x > 0 && b.x1 > W + g)) {
      this.beginExit();
    }
  }

  shift(d) {
    this.box.x0 += this.dir.x * d; this.box.x1 += this.dir.x * d;
    this.box.z0 += this.dir.y * d; this.box.z1 += this.dir.y * d;
    this.syncFromBox();
  }

  snap() { // round back onto the grid, never forward into the blocker
    const g = this.level.step, o = this.level.gridOrigin;
    const f = (v, d) => { const u = (v - o) / g; return o + g * (d > 0 ? Math.floor(u + 1e-3) : d < 0 ? Math.ceil(u - 1e-3) : Math.round(u)); };
    const nx0 = f(this.box.x0, this.dir.x), nz0 = f(this.box.z0, this.dir.y);
    const w = this.box.x1 - this.box.x0, d = this.box.z1 - this.box.z0;
    this.box = { x0: nx0, z0: nz0, x1: nx0 + Math.round(w), z1: nz0 + Math.round(d) };
    this.syncFromBox();
  }

  collide(blocker) {
    this.state = 'idle';
    this.speed = 0;
    const dir3 = new THREE.Vector3(this.dir.x, 0, this.dir.y);
    const half = this.dir.x !== 0 ? (this.box.x1 - this.box.x0) / 2 : (this.box.z1 - this.box.z0) / 2;
    const front = new THREE.Vector3(this.root.position.x, 1.2, this.root.position.z).addScaledVector(dir3, half);
    if (blocker instanceof Obstacle || blocker.isWall) {
      blocker.hit(this.dir);
      Audio.play('car_hit');
      FX.dust(front, dir3.clone().multiplyScalar(-0.5));
    } else {
      blocker.hit(this.dir);
      Audio.play('horn_short', { rate: 0.95 + Math.random() * 0.1 });
      FX.hit(front);
    }
    // little bump: 0.3 forward then back (CollisionMovement)
    this.bumping = true;
    const t = this.tilt.position;
    tween(0.075, k => t.set(this.dir.x * 0.3 * k, 0, this.dir.y * 0.3 * k), {
      onComplete: () => tween(0.075, k => t.set(this.dir.x * 0.3 * (1 - k), 0, this.dir.y * 0.3 * (1 - k)), {
        onComplete: () => { t.set(0, 0, 0); this.bumping = false; },
      }),
    });
    vibrate(25);
    this.level.bumps++;
    this.level.onBump && this.level.onBump(this);
    this.level.finishMove(this, false);
  }

  // ---- Leaving the lot (MoveToFinish) ----
  beginExit() {
    this.state = 'exiting';
    this.exitPhase = 'toEdge';
    this.exitSide = this.dir.y < 0 ? 'top' : this.dir.y > 0 ? 'bottom' : this.dir.x < 0 ? 'left' : 'right';
    this.pos = this.center;
    this.yawDeg = this.angle;
    this.driveDist = 0;
    this.exhaustT = 0;
    this.waitT = 0;
    this.pick.visible = false;
    this.root.remove(this.pick);
    if (!this.moveFrom) this.moveFrom = { ...this.box };
    this.level.finishMove(this, true);
    this.level.onExit && this.level.onExit(this);
    Audio.play('car_driving', { volume: 0.6, minGap: 0.15 });
    // where the turn starts: the car centre just past the lot edge
    const W = this.level.W, H = this.level.H, e = ROAD_GAP;
    this.edgeTarget = { top: -e, bottom: H + e, left: -e, right: W + e }[this.exitSide];
    // where the turn ends (used to keep exiting cars from overlapping)
    const s = this.reversing ? -1 : 1;
    const turn = facing(this.yawDeg + (s > 0 ? 90 : -90));
    const fwd = this.dir.clone();
    const start = this.pos.clone();
    if (this.dir.y !== 0) start.y = this.edgeTarget; else start.x = this.edgeTarget;
    this.arcEnd = start.addScaledVector(fwd, TURN_RADIUS).addScaledVector(turn, s > 0 ? TURN_RADIUS : -TURN_RADIUS);
  }

  updateExit(dt) {
    const accel = () => { this.speed = Math.min(MAX_SPEED, this.speed + ACCELERATION * dt); };
    this.exhaustT -= dt;
    if (this.exhaustT <= 0 && this.exitPhase !== 'wait') {
      this.exhaustT = 0.06;
      const back = facing(this.yawDeg).multiplyScalar(-this.length / 2);
      FX.exhaust(new THREE.Vector3(this.pos.x + back.x, 0.6, this.pos.y + back.y));
    }

    if (this.exitPhase === 'toEdge' || this.exitPhase === 'wait') {
      if (this.level.isExitBlocked(this)) {
        if (this.exitPhase !== 'wait') { this.exitPhase = 'wait'; this.speed = 0; this.waitT = 0; }
        this.waitT -= dt;
        if (this.waitT <= 0) { // honk + nudge (IsOtherFinishingMovableClose)
          this.waitT = 0.5;
          Audio.play('horn_short', { volume: 0.7 });
          const t = this.tilt.position, d = this.dir;
          tween(0.15, k => t.set(d.x * 0.3 * k, 0, d.y * 0.3 * k), { ease: Ease.quadOut,
            onComplete: () => tween(0.15, k => t.set(d.x * 0.3 * (1 - k), 0, d.y * 0.3 * (1 - k)), { ease: Ease.sineInOut }) });
        }
        if (this.exitPhase === 'wait') return;
      } else if (this.exitPhase === 'wait') this.exitPhase = 'toEdge';
      accel();
      const cur = this.dir.y !== 0 ? this.pos.y : this.pos.x;
      const dirc = this.dir.y !== 0 ? this.dir.y : this.dir.x;
      const remain = (this.edgeTarget - cur) * dirc;
      const step = this.speed * dt;
      if (step >= remain) {
        this.pos.addScaledVector(this.dir, Math.max(0, remain));
        this.exitPhase = 'arc';
        this.arcLeft = TURN_RADIUS * Math.PI / 2;
        this.arcSign = this.reversing ? -1 : 1;
        this.arcStartYaw = this.yawDeg;
        this.leftover = step - Math.max(0, remain);
      } else this.pos.addScaledVector(this.dir, step);
    }

    if (this.exitPhase === 'arc') {
      accel();
      let ds = this.speed * dt + (this.leftover || 0);
      this.leftover = 0;
      const L = TURN_RADIUS * Math.PI / 2;
      const s = this.arcSign;
      // integrate along the circle in small steps (bicycle model)
      while (ds > 0 && this.arcLeft > 0) {
        const d = Math.min(ds, this.arcLeft, 0.1);
        const mid = this.yawDeg + s * 90 * (d / L) / 2;
        this.pos.addScaledVector(facing(mid), s * d);
        this.yawDeg += s * 90 * (d / L);
        this.arcLeft -= d; ds -= d;
      }
      if (this.arcLeft <= 0) {
        this.yawDeg = Math.round((this.arcStartYaw + s * 90) / 90) * 90;
        this.exitPhase = 'drive';
        this.leftover = ds;
      }
    }

    if (this.exitPhase === 'drive') {
      accel();
      const step = this.speed * dt + (this.leftover || 0);
      this.leftover = 0;
      this.pos.addScaledVector(facing(this.yawDeg), step);
      this.driveDist += step;
      if (this.driveDist > 60) {
        this.state = 'gone';
        this.root.visible = false;
        Audio.play('finish', { volume: 0.4, minGap: 0.4 });
      }
    }

    this.root.position.set(this.pos.x, 0, this.pos.y);
    this.yaw.rotation.y = -this.yawDeg * Math.PI / 180;
  }

  update(dt) {
    if (this.marker) {
      this.markerT = (this.markerT || 0) + dt;
      this.marker.position.y = 4.6 + Math.sin(this.markerT * 4) * 0.35;
      this.marker.rotation.y += dt * 2;
      this.marker.visible = this.state === 'idle' || this.state === 'moving';
    }
    if (this.state === 'moving') this.updateMoving(dt);
    else if (this.state === 'exiting') this.updateExit(dt);
  }
}

export class Level {
  constructor(scene, data, levelNumber) {
    this.scene = scene;
    this.data = data;
    this.W = data.w; this.H = data.h;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.obstacles = data.o.map(o => new Obstacle(this, o));
    this.cars = [];
    this.levelNumber = levelNumber;
    this.movesEnabled = data.moves > 0;
    this.movesLeft = data.moves;
    this.onWin = null;
    this.onMoved = null;
    this.won = false;
    this.bumps = 0;
    this.undos = 0;
    this.history = [];
    // Rush Hour grid levels: 3-unit squares inside a 1-unit fence ring
    this.step = data.g || 1;
    this.hasTargets = !!(data.t && data.t.length);
    this.gridOrigin = data.g ? 1 : 0;
    this.bounds = data.g ? { x0: 1, z0: 1, x1: this.W - 1, z1: this.H - 1 } : { x0: 0, z0: 0, x1: this.W, z1: this.H };
    this.spawnCars();
    this.setScale(0);
  }

  spawnCars() {
    for (const c of this.cars) this.group.remove(c.root);
    let color = Math.floor(Math.random() * 7);
    const targets = new Set(this.data.t || []);
    this.cars = this.data.c.map((c, i) => new Car(this, c, color++, targets.has(i)));
  }

  setScale(s) {
    for (const o of [...this.cars, ...this.obstacles]) o.scaleNode.scale.setScalar(s);
  }

  // SpawnBounceCars / SpawnBounceObstacles
  async bounceIn(items = [...this.obstacles, ...this.cars]) {
    const n = items.length;
    const gap = n < 5 ? 0.05 : n < 10 ? 0.03 : 0.016;
    items.forEach((o, i) => {
      tween(0.15, k => o.scaleNode.scale.setScalar(0.5 * k), {
        delay: i * gap,
        onComplete: () => {
          Audio.play('bounce_spawn', { rate: 0.75 + (i / n) * 0.5, minGap: 0.01, volume: 0.7 });
          tween(0.35, k => o.scaleNode.scale.setScalar(0.5 + 0.5 * k), { ease: Ease.backOut });
        },
      });
    });
    await wait(0.5 + gap * n);
  }

  async bounceOut(items) {
    const n = items.length;
    const gap = n < 5 ? 0.05 : n < 10 ? 0.03 : 0.016;
    items.forEach((o, i) => {
      tween(0.35, k => o.scaleNode.scale.setScalar(1 - 0.5 * k), {
        delay: i * gap, ease: Ease.backIn,
        onComplete: () => {
          Audio.play('bounce_hide', { rate: 0.75 + (i / n) * 0.5, minGap: 0.01, volume: 0.7 });
          tween(0.15, k => o.scaleNode.scale.setScalar(0.5 * (1 - k)));
        },
      });
    });
    await wait(0.5 + gap * n);
  }

  async replay() {
    if (this.replaying || this.won) return;
    this.replaying = true;
    this.movesLeft = this.data.moves;
    this.bumps = 0;
    this.undos = 0;
    this.history = [];
    await this.bounceOut(this.cars.filter(c => c.state !== 'gone'));
    this.spawnCars();
    for (const c of this.cars) c.scaleNode.scale.setScalar(0);
    await this.bounceIn(this.cars);
    this.replaying = false;
  }

  /** Swap every car on the lot to the current paint job (Garage). */
  repaint() {
    for (const c of this.cars) {
      if (c.target) continue;
      const old = c.material;
      c.material = Assets.carMats[c.colorIndex % Assets.carMats.length].clone();
      c.model.traverse(o => { if (o.isMesh) o.material = c.material; });
      old.dispose();
    }
  }

  /** Free room between the car and the edge of the parking area in direction d. */
  roomToBound(car, d) {
    const b = car.box, B = this.bounds;
    return d.x > 0 ? B.x1 - b.x1 : d.x < 0 ? b.x0 - B.x0 : d.y > 0 ? B.z1 - b.z1 : b.z0 - B.z0;
  }

  /** A car finished a move: record it for undo and count it (only if it actually went somewhere). */
  finishMove(car, exited) {
    const from = car.moveFrom; car.moveFrom = null;
    if (!from) return;
    if (!exited && Math.abs(from.x0 - car.box.x0) < 1e-3 && Math.abs(from.z0 - car.box.z0) < 1e-3) return;
    this.history.push({ car, box: from, exited, pts: 0 });
    this.onCarMoved();
  }

  /** Is anything mid-move? (undo and hints wait for the board to settle) */
  get busy() {
    return this.cars.some(c => c.state === 'moving' || c.dragging || c.settling || c.bumping ||
      (c.state === 'exiting' && c.exitPhase !== 'drive'));
  }

  /** Undo the last move: the car goes back where it was (a car that left comes back). Moves are not refunded. */
  undo() {
    if (this.busy || this.won) return null;
    const h = this.history.pop();
    if (!h) return null;
    const c = h.car;
    this.undos++;
    if (h.exited) {
      c.state = 'idle'; c.exitPhase = null; c.speed = 0;
      c.box = { ...h.box }; c.syncFromBox();
      c.tilt.position.set(0, 0, 0);
      c.root.visible = true;
      if (!c.pick.parent) c.root.add(c.pick);
      c.pick.visible = true;
      c.scaleNode.scale.setScalar(0.3);
      tween(0.3, k => c.scaleNode.scale.setScalar(0.3 + 0.7 * k), { ease: Ease.backOut });
    } else {
      c.slideTo({ ...h.box }, 0.18);
    }
    c.flash();
    Audio.play('bounce_spawn', { volume: 0.6 });
    return h;
  }

  /** Scripted move (hints/tests): slide a car to a box, or drive it out. */
  applyMove(id, to, sign) {
    const c = this.cars[id];
    if (!c || c.state !== 'idle' || this.busy) return false;
    c.moveFrom = { ...c.box };
    if (!to) return c.tryMove(sign, true);
    const w = c.box.x1 - c.box.x0, d = c.box.z1 - c.box.z0;
    c.slideTo({ x0: to.x0, z0: to.z0, x1: to.x0 + w, z1: to.z0 + d }, 0.15, () => this.finishMove(c, false));
    return true;
  }

  /** Plain-data snapshot of the lot for the solver (cars still on the lot + obstacles). */
  solverInput() {
    const r = v => Math.round(v);
    return {
      cars: this.cars.map((c, id) => ({ c, id })).filter(({ c }) => c.state === 'idle' || c.state === 'moving').map(({ c, id }) => {
        const f = facing(c.angle);
        return { id, x0: r(c.box.x0), z0: r(c.box.z0), x1: r(c.box.x1), z1: r(c.box.z1), dx: r(f.x), dz: r(f.y), target: this.hasTargets ? c.target : true };
      }),
      obstacles: this.obstacles.filter(o => o.blocking !== false).map(o => ({ ...o.box })),
      bounds: this.bounds,
      step: this.step,
    };
  }

  /** Key describing where every car is (same format the solver path uses). */
  stateKey() {
    return this.cars.map(c => (c.state === 'idle' || c.state === 'moving') ? `${Math.round(c.box.x0)},${Math.round(c.box.z0)}` : 'G').join('|');
  }

  pickables() { return this.cars.filter(c => c.state === 'idle' && !c.settling).map(c => c.pick); }

  anyCarOverlaps(box) {
    return this.cars.some(c => (c.state === 'idle' || c.state === 'moving') && overlap(c.box, box));
  }

  /** Nearest thing in the car's lane in direction dir, and the free distance to it */
  findBlocker(car, dir, ignoreMoving = false) {
    const b = car.box;
    let best = null, gap = Infinity;
    const test = (other, ob) => {
      let g;
      if (dir.x !== 0) {
        if (!(ob.z0 < b.z1 - EPS && ob.z1 > b.z0 + EPS)) return;
        g = dir.x > 0 ? ob.x0 - b.x1 : b.x0 - ob.x1;
      } else {
        if (!(ob.x0 < b.x1 - EPS && ob.x1 > b.x0 + EPS)) return;
        g = dir.y > 0 ? ob.z0 - b.z1 : b.z0 - ob.z1;
      }
      if (g < -EPS) return; // behind us
      if (g < gap) { gap = Math.max(0, g); best = other; }
    };
    for (const o of this.obstacles) if (o.blocking) test(o, o.box);
    for (const c of this.cars) {
      if (c === car) continue;
      if (c.state === 'idle' || (c.state === 'moving' && !ignoreMoving)) test(c, c.box);
    }
    if (this.hasTargets && !car.target) { // blockers can't leave through an opening
      const room = this.roomToBound(car, dir);
      if (room < gap - EPS) { gap = Math.max(0, room); best = EDGE_WALL; }
    }
    return { blocker: best, gap };
  }

  /** Is another exiting car occupying the spot where this car's turn ends? */
  isExitBlocked(car) {
    for (const o of this.cars) {
      if (o === car || o.state !== 'exiting' || o.exitSide !== car.exitSide) continue;
      if (o.exitPhase === 'wait' || o.exitPhase === 'toEdge') continue;
      if (o.pos.distanceTo(car.arcEnd) < (o.length + car.length) / 2 + 1) return true;
    }
    return false;
  }

  /** A car with a clear path out of the lot (used for the tutorial hint) */
  findFreeCar() {
    for (const car of this.cars) {
      if (car.state !== 'idle') continue;
      for (const sign of [1, -1]) {
        const d = facing(car.angle).multiplyScalar(sign);
        d.x = Math.round(d.x); d.y = Math.round(d.y);
        if (!this.findBlocker(car, d).blocker) return { car, sign };
      }
    }
    return null;
  }

  onCarMoved() {
    this.movesLeft--;
    this.onMoved && this.onMoved();
  }

  update(dt) {
    for (const o of this.obstacles) o.update(dt);
    for (const c of this.cars) c.update(dt);
    const goal = this.hasTargets ? this.cars.filter(c => c.target) : this.cars;
    if (!this.won && !this.replaying && goal.length &&
      goal.every(c => c.state === 'gone' || (c.state === 'exiting' && c.exitPhase === 'drive' && c.driveDist > 10))) {
      this.won = true;
      this.onWin && this.onWin();
    }
  }

  coinsReward(levelId) { // LevelController.FinishLevel
    let n = this.data.c.length * 2;
    if (n < 15) n = 14 + (levelId % 2);
    if (n > 25) n = 24 + (levelId % 2);
    return n;
  }

  /** Target cars still in the lot. */
  get targetsLeft() { return this.cars.filter(c => (this.hasTargets ? c.target : true) && (c.state === 'idle' || c.state === 'moving')).length; }

  dispose() {
    this.scene.remove(this.group);
    this.group.traverse(o => { if (o.isMesh && o.userData.car === undefined && o.geometry && o.material?.visible === false) o.geometry.dispose(); });
    for (const c of this.cars) c.material.dispose();
  }
}

export { facing };
