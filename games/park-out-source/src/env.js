// Parking lot, roads, sidewalks and buildings around the level (replaces EnvironmentController)
import * as THREE from 'three';
import { Assets, cloneModel } from './assets.js';
import { tween, Ease } from './tween.js';

export const ROAD_GAP = 0.25;   // space between lot edge and road
export const ROAD_WIDTH = 5;

const COLORS = {
  ground: 0xe8ded9,
  road: 0x6b6d7c,
  lot: 0xd9cfcc,
  lines: 0xffffff,
  curb: 0xffffff,
  stripe: 0xf3f0ea,
};

function plane(w, h, color, y) {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ color }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.receiveShadow = true;
  return m;
}

function linesTexture(W, H) {
  const px = 24;
  const c = document.createElement('canvas');
  c.width = W * px; c.height = H * px;
  const g = c.getContext('2d');
  g.clearRect(0, 0, c.width, c.height);
  g.strokeStyle = 'rgba(255,255,255,0.75)';
  g.lineWidth = px * 0.14;
  g.lineCap = 'round';
  // rows of parking stalls, 3 cells wide, 6 cells deep, separated by aisles
  for (let row = 0; row * 7 < H; row++) {
    const y0 = row * 7 + 0.5;
    for (let x = 1.5; x < W - 1; x += 3) {
      g.beginPath();
      g.moveTo(x * px, y0 * px);
      g.lineTo(x * px, Math.min(H - 0.5, y0 + 4.5) * px);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return t;
}

export class Environment {
  constructor(scene) {
    this.scene = scene;
    this.root = new THREE.Group();
    scene.add(this.root);

    const ground = plane(2000, 2000, COLORS.ground, -0.02);
    scene.add(ground);
    this.levelGroup = null;
  }

  build(W, H) {
    if (this.levelGroup) {
      this.root.remove(this.levelGroup);
      this.levelGroup.traverse(o => { if (o.isMesh && o.userData.own) { o.geometry.dispose(); o.material.map?.dispose(); o.material.dispose(); } });
    }
    const G = this.levelGroup = new THREE.Group();
    this.root.add(G);
    this.W = W; this.H = H;
    const own = m => { m.userData.own = true; return m; };

    // Lot floor
    const lot = own(plane(W, H, COLORS.lot, 0.005));
    lot.position.set(W / 2, 0.005, H / 2);
    G.add(lot);

    // Stall lines overlay (fades out on win, like the original "blend to clear")
    const lines = own(new THREE.Mesh(new THREE.PlaneGeometry(W, H),
      new THREE.MeshLambertMaterial({ map: linesTexture(W, H), transparent: true, depthWrite: false })));
    lines.rotation.x = -Math.PI / 2;
    lines.position.set(W / 2, 0.01, H / 2);
    lines.receiveShadow = true;
    G.add(lines);
    this.lines = lines;

    // Curb outline around the lot
    const curbMat = new THREE.MeshLambertMaterial({ color: COLORS.curb });
    const curb = (w, d, x, z) => {
      const m = own(new THREE.Mesh(new THREE.BoxGeometry(w, 0.12, d), curbMat));
      m.position.set(x, 0.06, z); m.receiveShadow = true; G.add(m);
    };
    const t = 0.18;
    curb(W + t * 2, t, W / 2, -t / 2);
    curb(W + t * 2, t, W / 2, H + t / 2);
    curb(t, H, -t / 2, H / 2);
    curb(t, H, W + t / 2, H / 2);

    // Roads on all four sides (traffic flows clockwise, like the original)
    const L = 400;
    const g0 = ROAD_GAP, rw = ROAD_WIDTH;
    const roads = [
      [L, rw, W / 2, -g0 - rw / 2],          // top
      [L, rw, W / 2, H + g0 + rw / 2],       // bottom
      [rw, L, -g0 - rw / 2, H / 2],          // left
      [rw, L, W + g0 + rw / 2, H / 2],       // right
    ];
    for (const [w, d, x, z] of roads) {
      const r = own(plane(w, d, COLORS.road, 0));
      r.position.set(x, 0, z); G.add(r);
    }

    // Dashed centre stripes
    const stripeGeo = new THREE.PlaneGeometry(1.6, 0.22);
    const stripeMat = new THREE.MeshLambertMaterial({ color: COLORS.stripe });
    const dash = (x, z, rot) => {
      const s = own(new THREE.Mesh(stripeGeo, stripeMat));
      s.rotation.x = -Math.PI / 2; s.rotation.z = rot; s.position.set(x, 0.004, z); s.receiveShadow = true; G.add(s);
    };
    const zc = -g0 - rw / 2, zb = H + g0 + rw / 2, xl = -g0 - rw / 2, xr = W + g0 + rw / 2;
    for (let x = -60; x < W + 60; x += 3.5) {
      if (x > xl - 3 && x < xl + 3) continue;
      if (x > xr - 3 && x < xr + 3) continue;
      dash(x, zc, 0); dash(x, zb, 0);
    }
    for (let z = -60; z < H + 60; z += 3.5) {
      if (z > zc - 3 && z < zc + 3) continue;
      if (z > zb - 3 && z < zb + 3) continue;
      dash(xl, z, Math.PI / 2); dash(xr, z, Math.PI / 2);
    }

    // Buildings behind the sidewalks (left, top and right — the bottom stays open for the camera)
    const names = ['building_2', 'building_3', 'building_5', 'building_6'];
    let seed = W * 31 + H * 17;
    const rnd = () => { seed = (seed * 9301 + 49297) % 233280; return seed / 233280; };
    const addBuilding = (x, z, rotY) => {
      const b = cloneModel(names[Math.floor(rnd() * names.length)], Assets.mats.atlas, { cast: true, receive: true });
      b.scale.setScalar(3.65);
      b.position.set(x, 0, z);
      b.rotation.y = rotY;
      G.add(b);
    };
    const off = g0 + rw + 6.5;
    for (let z = -off; z < H + 30; z += 9) addBuilding(-off, z, Math.PI / 2);
    for (let z = -off; z < H + 30; z += 9) addBuilding(W + off, z, -Math.PI / 2);
    for (let x = -off + 9; x < W + off - 4; x += 9) addBuilding(x, -off, 0);
  }

  setLinesVisible(visible, duration = 0.5) {
    const m = this.lines.material;
    const from = m.opacity, to = visible ? 1 : 0;
    tween(duration, k => { m.opacity = from + (to - from) * k; }, { ease: Ease.sineInOut });
  }
}
