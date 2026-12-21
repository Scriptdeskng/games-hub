// Putt Party 3D world: draws a Hole (see hole.js) with three.js using the Grab3D mini-golf models
// (assets/models, CC0): the lane tiles and obstacles, the putter, and park props around each hole.
// The ground, trees and effects are simple shapes built here. Also: the aim arrow, particles and the camera
// (an overview of the whole hole, and a follow camera behind the ball).
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/examples/jsm/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { R, CUP_R, SURF, toWorld } from './hole.js';

const MODELS = 'assets/models/';
export const PROPS = ['bench', 'arrow-sign', 'ball-dispenser', 'club-rack', 'scoreboard-blank', 'ticket-booth', 'ball-set'];

// lane colours per theme (meadow keeps the models' own colours); props and obstacle bodies are never recoloured
export const THEMES = {
  meadow: { sky: ['#7fd0ff', '#d9f3ff'], fog: '#cdeefc', ground: '#79c25a', ground2: '#6ab34c', props: 'trees', lane: null },
  beach: {
    sky: ['#4fc3f7', '#fff3c9'], fog: '#e8f6f9', ground: '#f3dc9c', ground2: '#ead08a', props: 'palms',
    lane: { coral: '#3fa7e6', cream: '#ffffff', wood: '#e8cf9e', turf: '#86d9a8', bed: '#f3e2b4', gravel: '#efe0bb' },
  },
  canyon: {
    sky: ['#ff9a5a', '#ffe0b0'], fog: '#ffd8b0', ground: '#d9814a', ground2: '#c9733f', props: 'cacti',
    lane: { coral: '#e98b2e', cream: '#ffe7bf', wood: '#a0623a', turf: '#a9d16f', bed: '#e9b780', gravel: '#e3b07a' },
  },
};

const col = c => new THREE.Color(c);
function vcolor(geo, c) {
  if (geo.index) geo = geo.toNonIndexed();
  const n = geo.attributes.position.count, a = new Float32Array(n * 3), cc = col(c);
  for (let i = 0; i < n; i++) { a[i * 3] = cc.r; a[i * 3 + 1] = cc.g; a[i * 3 + 2] = cc.b; }
  geo.setAttribute('color', new THREE.BufferAttribute(a, 3));
  for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'color'].includes(k)) geo.deleteAttribute(k);
  return geo;
}
const box = (w, h, d, x, y, z, c) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y, z); return vcolor(g, c); };
function canvasTex(w, h, draw) {
  const cv = document.createElement('canvas'); cv.width = w; cv.height = h;
  draw(cv.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return t;
}
function rnd(seed) { let s = seed >>> 0; return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296); }

export class World {
  constructor(canvas) {
    this.canvas = canvas;
    this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true, powerPreference: 'high-performance' });
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio || 1));
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.scene = new THREE.Scene();
    this.camera = new THREE.PerspectiveCamera(50, 1, 0.05, 200);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x7a9a70, 1.9);
    this.sun = new THREE.DirectionalLight(0xffffff, 2.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    this.sun.shadow.bias = -0.0008;
    this.sun.shadow.normalBias = 0.02;
    this.scene.add(this.hemi, this.sun, this.sun.target);
    this.loader = new GLTFLoader();
    this.loader.setMeshoptDecoder(MeshoptDecoder);
    this.models = {};        // name -> Promise<scene>
    this.themed = {};        // `${name}:${theme}` -> scene with recoloured lane materials
    this.mats = {
      vc: new THREE.MeshLambertMaterial({ vertexColors: true }),
      cup: new THREE.MeshBasicMaterial({ color: 0x10180c, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      rim: new THREE.MeshBasicMaterial({ color: 0xffffff, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      aim: new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, opacity: 0.95, depthWrite: false }),
    };
    const ballTex = canvasTex(256, 128, (g, w, h) => {
      g.fillStyle = '#fff'; g.fillRect(0, 0, w, h);
      g.fillStyle = '#ff5a3c'; g.fillRect(0, h * 0.45, w, h * 0.1);
      g.fillStyle = '#e4eaef'; for (let i = 0; i < 260; i++) { g.beginPath(); g.arc(Math.random() * w, Math.random() * h, 2.2, 0, 7); g.fill(); }
    });
    this.ballMesh = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 18), new THREE.MeshPhongMaterial({ map: ballTex, shininess: 90, specular: 0x666666 }));
    this.ballMesh.castShadow = true;
    this.ballSquash = 1;
    this.aim = this.makeAim();
    this.particles = [];
    this.pGeo = new THREE.IcosahedronGeometry(0.018, 0);
    this.cGeo = new THREE.PlaneGeometry(0.035, 0.022);
    this.shake = 0;
    this.camState = { pos: new THREE.Vector3(0, 8, 8), look: new THREE.Vector3() };
    this.camMode = 'overview';
    this.followDir = new THREE.Vector3(0, 0, -1);
    this.safe = { top: 0, bottom: 0 };
    this.time = 0;
    this.group = null;
    this.putter = null;
    this.rotorObjs = []; this.millObjs = []; this.flagParts = [];
    this.resize();
    addEventListener('resize', () => this.resize());
  }

  // =====================================================================================================
  // Models
  // =====================================================================================================
  load(name) {
    if (!this.models[name]) this.models[name] = this.loader.loadAsync(MODELS + name + '.glb').then(g => {
      g.scene.traverse(o => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      return g.scene;
    });
    return this.models[name];
  }
  /** Load every model a set of holes needs (plus the putter and props). */
  preload(holes) {
    const names = new Set(['putter', ...PROPS]);
    for (const h of holes) for (const t of h.tiles) names.add(t.model);
    return Promise.all([...names].map(n => this.load(n).catch(e => { console.warn('model', n, e); return null; })));
  }
  async instance(name, theme) {
    const key = name + ':' + theme;
    if (!this.themed[key]) {
      const sc = (await this.load(name)).clone(true);
      const lane = THEMES[theme] && THEMES[theme].lane;
      if (lane) sc.traverse(o => {
        if (!o.isMesh) return;
        const list = [].concat(o.material).map(m => {
          const k = /lane_([a-z]+)/.exec(m.name || '');
          if (!k || !lane[k[1]]) return m;
          const mm = m.clone(); mm.color = col(lane[k[1]]); return mm;
        });
        o.material = list.length === 1 ? list[0] : list;
      });
      this.themed[key] = sc;
    }
    return this.themed[key].clone(true);
  }

  resize() {
    const w = innerWidth, h = innerHeight;
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.camera.fov = w / h < 0.75 ? 66 : 50;
    this.camera.updateProjectionMatrix();
    if (this.hole) this.fit(this.camMode === 'overview');
  }
  setSafe(top, bottom) { this.safe = { top, bottom }; if (this.hole) this.fit(this.camMode === 'overview'); }

  // =====================================================================================================
  // Building a hole
  // =====================================================================================================
  async build(hole, themeName) {
    const th = THEMES[themeName] || THEMES.meadow;
    const G = new THREE.Group();
    const rotorObjs = [], millObjs = [], flagParts = [];
    for (const t of hole.tiles) {
      const o = await this.instance(t.model, themeName);
      o.position.set(t.x, 0, t.z); o.rotation.y = t.rot;
      o.updateMatrixWorld(true);
      o.traverse(m => { if (m.isMesh && /golfball/.test(m.name)) m.visible = false; });
      G.add(o);
      // moving parts get a pivot so they turn about their hub
      const rotor = findMesh(o, /_rotor/);
      if (rotor && t.shapes.rotor) rotorObjs.push({ pivot: pivotFor(rotor, new THREE.Vector3(0, rotor.position.y, 0)), r: hole.rotors.find(r => r.tile === t) });
      if (rotor && t.shapes.mill) {
        rotor.geometry.computeBoundingBox();
        const bb = rotor.geometry.boundingBox.clone().applyMatrix4(rotor.matrix), c = bb.getCenter(new THREE.Vector3());
        millObjs.push({ pivot: pivotFor(rotor, new THREE.Vector3(0, c.y, c.z)), m: hole.mills.find(m => m.tile === t) });
      }
      if (t.shapes.cup) o.traverse(m => { if (m.isMesh && /flagstick/.test(m.name)) flagParts.push({ m, y: m.position.y }); });
    }
    // our own cup (a little wider than the model's, to match the physics) and its rim
    const cp = hole.cupPos;
    const cup = new THREE.Mesh(new THREE.CircleGeometry(CUP_R, 32), this.mats.cup); cup.rotation.x = -Math.PI / 2; cup.position.set(cp.x, SURF + 0.002, cp.z);
    const rim = new THREE.Mesh(new THREE.RingGeometry(CUP_R, CUP_R + 0.012, 32), this.mats.rim); rim.rotation.x = -Math.PI / 2; rim.position.set(cp.x, SURF + 0.003, cp.z);
    G.add(cup, rim);

    // putter: the model lies along x with its head at -x; stand it up with the head on the turf behind the ball
    let putter = null;
    const src = await this.load('putter').catch(() => null);
    if (src) {
      const rig = new THREE.Group(), swing = new THREE.Group(), p = src.clone(true), S = 0.6, L = 0.446 * S;
      p.scale.setScalar(S); p.rotation.z = Math.PI / 2;     // head (-x) now points down
      p.position.set(0, -L, 0);                              // grip at the swing pivot
      swing.add(p); swing.position.set(0.12, SURF + 2 * L - 0.01, 0.025);
      swing.rotation.order = 'ZXY'; swing.rotation.z = -0.42;   // stands to the side and leans out, so the shaft doesn't cover the aim line
      rig.add(swing); rig.visible = false;
      putter = { rig, swing };
      G.add(rig);
    }

    await this.buildSurroundings(G, hole, th, themeName);

    // swap the new hole in only now, so the old one stays on screen while models load
    if (this.group) { this.group.remove(this.ballMesh, this.aim.group, this.aim.ring); this.scene.remove(this.group); }
    this.particles = [];
    this.group = G; this.hole = hole; this.theme = th;
    this.rotorObjs = rotorObjs; this.millObjs = millObjs; this.flagParts = flagParts; this.putter = putter;
    this.flagLift = 0;
    G.add(this.ballMesh, this.aim.group, this.aim.ring);
    this.scene.add(G);
    this.canvas.style.background = `linear-gradient(${th.sky[0]}, ${th.sky[1]} 70%)`;
    this.scene.fog = new THREE.Fog(th.fog, 14, 40);
    const b = hole.bounds, cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2, ext = Math.max(b.x1 - b.x0, b.z1 - b.z0) / 2 + 1.5;
    const sc = this.sun.shadow.camera;
    sc.left = -ext; sc.right = ext; sc.top = ext; sc.bottom = -ext; sc.near = 0.5; sc.far = 40; sc.updateProjectionMatrix();
    this.sun.position.set(cx - 5, 10, cz + 4); this.sun.target.position.set(cx, 0, cz);
    this.camMode = 'overview';
    this.flying = false;
    this.fit(true);
  }

  async buildSurroundings(G, hole, th, themeName) {
    const ground = new THREE.Mesh(new THREE.PlaneGeometry(160, 160), new THREE.MeshLambertMaterial({ color: th.ground }));
    ground.rotation.x = -Math.PI / 2; ground.position.y = -0.002; ground.receiveShadow = true; G.add(ground);
    const b = hole.bounds, r = rnd(hole.tiles.length * 131 + Math.round(b.x1 * 17) + hole.path[0][1] * 7);
    const occupied = (x, z, pad) => hole.tiles.some(t => {
      const across = Math.abs(Math.sin(t.rot)) > 0.5;   // lane runs along x
      return Math.abs(x - t.x) < (across ? t.len / 2 : 0.5) + pad && Math.abs(z - t.z) < (across ? 0.5 : t.len / 2) + pad;
    });
    const geos = [];
    for (let i = 0; i < 50; i++) {
      const x = b.x0 - 6 + r() * (b.x1 - b.x0 + 12), z = b.z0 - 6 + r() * (b.z1 - b.z0 + 12);
      if (occupied(x, z, 0.3)) continue;
      const g = new THREE.CircleGeometry(0.4 + r() * 1.2, 12); g.rotateX(-Math.PI / 2); g.translate(x, 0.001, z); geos.push(vcolor(g, th.ground2));
    }
    for (let i = 0; i < 70; i++) {
      const x = b.x0 - 7 + r() * (b.x1 - b.x0 + 14), z = b.z0 - 8 + r() * (b.z1 - b.z0 + 14);
      if (occupied(x, z, 1.1)) continue;
      const s = 0.55 + r() * 0.6;
      if (th.props === 'trees') {
        if (r() < 0.6) {
          geos.push(box(0.12 * s, 0.55 * s, 0.12 * s, x, 0.27 * s, z, '#8a5a2b'));
          const c1 = new THREE.IcosahedronGeometry(0.42 * s, 1); c1.translate(x, 0.75 * s, z); geos.push(vcolor(c1, r() < 0.5 ? '#3fa142' : '#4fb04a'));
          const c2 = new THREE.IcosahedronGeometry(0.3 * s, 1); c2.translate(x + 0.15 * s, 1.02 * s, z - 0.08); geos.push(vcolor(c2, '#5cc152'));
        } else {
          const bb = new THREE.IcosahedronGeometry(0.26 * s, 1); bb.scale(1, 0.7, 1); bb.translate(x, 0.15 * s, z); geos.push(vcolor(bb, '#4aa845'));
          for (let k = 0; k < 3; k++) { const f = new THREE.SphereGeometry(0.045, 6, 4); f.translate(x + (r() - 0.5) * 0.4, 0.28 * s, z + (r() - 0.5) * 0.4); geos.push(vcolor(f, ['#ffffff', '#ffd23f', '#ff6fa5'][k])); }
        }
      } else if (th.props === 'palms') {
        if (r() < 0.55) {
          const h = 1.3 * s;
          for (let k = 0; k < 5; k++) { const sg = new THREE.CylinderGeometry(0.055 * s, 0.07 * s, h / 5, 7); sg.translate(x + k * 0.04 * s, h / 10 + k * h / 5, z); geos.push(vcolor(sg, k % 2 ? '#a8743c' : '#946232')); }
          for (let k = 0; k < 6; k++) {
            const leaf = new THREE.ConeGeometry(0.1 * s, 0.75 * s, 4); leaf.rotateZ(Math.PI / 2 + 0.35); leaf.translate(0.35 * s, 0, 0); leaf.rotateY(k * Math.PI / 3 + r());
            leaf.translate(x + 0.2 * s, h, z); geos.push(vcolor(leaf, k % 2 ? '#3fb24a' : '#2f9e3e'));
          }
        } else { const rock = new THREE.DodecahedronGeometry(0.22 * s, 0); rock.scale(1, 0.6, 1); rock.translate(x, 0.08, z); geos.push(vcolor(rock, '#d9c59c')); }
      } else {
        if (r() < 0.55) {
          const h = 0.75 * s;
          const c0 = new THREE.CylinderGeometry(0.1 * s, 0.11 * s, h, 8); c0.translate(x, h / 2, z); geos.push(vcolor(c0, '#3f9a4a'));
          const top = new THREE.SphereGeometry(0.1 * s, 8, 6); top.translate(x, h, z); geos.push(vcolor(top, '#3f9a4a'));
          for (const sd of [-1, 1]) { const a = new THREE.CylinderGeometry(0.055 * s, 0.055 * s, 0.28 * s, 6); a.translate(x + sd * 0.18 * s, h * 0.6 + 0.1 * s, z); geos.push(vcolor(a, '#46a552')); const bb = new THREE.CylinderGeometry(0.055 * s, 0.055 * s, 0.14 * s, 6); bb.rotateZ(Math.PI / 2); bb.translate(x + sd * 0.11 * s, h * 0.5, z); geos.push(vcolor(bb, '#46a552')); }
        } else { const mesa = new THREE.CylinderGeometry(0.5 * s, 0.7 * s, 0.7 * s * (0.6 + r()), 7); mesa.translate(x, 0.25 * s, z); geos.push(vcolor(mesa, r() < 0.5 ? '#c4693b' : '#b45e34')); }
      }
    }
    if (geos.length) { const m = new THREE.Mesh(mergeGeometries(geos), this.mats.vc); m.castShadow = true; m.receiveShadow = true; G.add(m); }
    if (th.props === 'palms') {
      const sea = new THREE.Mesh(new THREE.PlaneGeometry(160, 60), new THREE.MeshLambertMaterial({ color: '#36c3e8' }));
      sea.rotation.x = -Math.PI / 2; sea.position.set(0, 0.003, b.z0 - 9 - 30); G.add(sea);
    }
    // park props from the kit beside the lane, facing it
    const used = [];
    for (let i = 0, placed = 0; i < 80 && placed < 5; i++) {
      const t = hole.tiles[Math.floor(r() * hole.tiles.length)];
      const name = PROPS[(placed + hole.tiles.length) % PROPS.length], big = name === 'ticket-booth';
      const side = r() < 0.5 ? -1 : 1, p = toWorld(t, side * ((big ? 1.75 : 1.2) + r() * 0.5), (r() - 0.5) * 0.6);
      if (occupied(p[0], p[1], big ? 1.0 : 0.55) || used.some(q => Math.hypot(q[0] - p[0], q[1] - p[1]) < 1.4)) continue;
      const o = await this.instance(name, themeName).catch(() => null);
      if (!o) continue;
      o.position.set(p[0], 0, p[1]);
      o.rotation.y = Math.atan2(t.x - p[0], t.z - p[1]);
      if (name === 'ticket-booth') o.scale.setScalar(0.7);
      if (name === 'ball-set') o.scale.setScalar(1.5);
      G.add(o); used.push(p); placed++;
    }
  }

  // =====================================================================================================
  // Aim arrow + putter
  // =====================================================================================================
  // ---------------------------------------------------------------------------------------------------
  // Aim visual: a glowing ribbon along the ball's path with chevrons flowing forward, a soft dark edge so it
  // reads on light turf, an outlined arrowhead, a ping where it banks off a rail, a tapered rubber band back
  // to the finger, and a power arc that fills round the ball in the meter's colour.
  // ---------------------------------------------------------------------------------------------------
  makeAim() {
    const group = new THREE.Group();
    const N = 200;                                   // max ribbon points
    const strip = (mat) => {
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 2 * 3), 3));
      g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(N * 2 * 2), 2));
      g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(N * 2 * 4), 4));
      const idx = [];
      for (let i = 0; i < N - 1; i++) { const a = i * 2; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
      g.setIndex(idx);
      const m = new THREE.Mesh(g, mat); m.frustumCulled = false; group.add(m);
      return m;
    };
    // chevrons running along v, soft at the edges across u
    const chev = canvasTex(64, 128, (g, w, h) => {
      g.clearRect(0, 0, w, h);
      const grd = g.createLinearGradient(0, 0, w, 0);
      grd.addColorStop(0, 'rgba(255,255,255,0)'); grd.addColorStop(0.12, 'rgba(255,255,255,.9)');
      grd.addColorStop(0.5, 'rgba(255,255,255,1)'); grd.addColorStop(0.88, 'rgba(255,255,255,.9)'); grd.addColorStop(1, 'rgba(255,255,255,0)');
      g.fillStyle = grd; g.fillRect(0, 0, w, h);
      g.lineCap = 'round'; g.lineJoin = 'round';
      g.strokeStyle = 'rgba(11,26,74,.35)'; g.lineWidth = 20; g.beginPath(); g.moveTo(14, 86); g.lineTo(32, 58); g.lineTo(50, 86); g.stroke();
      g.globalCompositeOperation = 'destination-out'; g.lineWidth = 12; g.beginPath(); g.moveTo(14, 86); g.lineTo(32, 58); g.lineTo(50, 86); g.stroke();
      g.globalCompositeOperation = 'source-over'; g.strokeStyle = 'rgba(255,255,255,1)'; g.lineWidth = 12; g.beginPath(); g.moveTo(14, 86); g.lineTo(32, 58); g.lineTo(50, 86); g.stroke();
    });
    chev.wrapS = THREE.ClampToEdgeWrapping; chev.wrapT = THREE.RepeatWrapping;
    const mk = (opts) => new THREE.MeshBasicMaterial({ transparent: true, depthWrite: false, vertexColors: true, side: THREE.DoubleSide, ...opts });
    const shadow = strip(mk({ color: 0x0b1a4a, opacity: 0.35 })); shadow.renderOrder = 4;
    const glow = strip(mk({ color: 0xffffff, opacity: 0.28, blending: THREE.AdditiveBlending })); glow.renderOrder = 4;
    const ribbon = strip(mk({ color: 0xffffff, map: chev })); ribbon.renderOrder = 5;
    const bandShadow = strip(mk({ color: 0x0b1a4a, opacity: 0.35 })); bandShadow.renderOrder = 4;
    const band = strip(mk({ color: 0xffffff, opacity: 0.85 })); band.renderOrder = 5;
    // arrowhead: a fat chevron-arrow with a navy outline
    const arrowShape = s => { const sh = new THREE.Shape(); sh.moveTo(0, -0.11 * s); sh.lineTo(0.085 * s, 0.035 * s); sh.lineTo(0.03 * s, 0.02 * s); sh.lineTo(0, 0.05 * s); sh.lineTo(-0.03 * s, 0.02 * s); sh.lineTo(-0.085 * s, 0.035 * s); sh.closePath(); const g = new THREE.ShapeGeometry(sh); g.rotateX(Math.PI / 2); return g; };
    const head = new THREE.Group();
    const headOut = new THREE.Mesh(arrowShape(1.45), new THREE.MeshBasicMaterial({ color: 0x0b1a4a, transparent: true, opacity: 0.8, depthWrite: false, side: THREE.DoubleSide }));
    const headIn = new THREE.Mesh(arrowShape(1.0), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    headOut.position.z = -0.012; headOut.renderOrder = 6; headIn.renderOrder = 7; headIn.position.y = 0.001;
    head.add(headOut, headIn); group.add(head);
    // bounce ping
    const ping = new THREE.Mesh(new THREE.RingGeometry(0.035, 0.05, 32), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ping.rotation.x = -Math.PI / 2; ping.renderOrder = 6; group.add(ping);
    const pingDot = new THREE.Mesh(new THREE.CircleGeometry(0.022, 20), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
    pingDot.rotation.x = -Math.PI / 2; pingDot.renderOrder = 6; group.add(pingDot);
    // knob at the finger end of the band
    const knob = new THREE.Mesh(new THREE.CircleGeometry(0.026, 24), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false }));
    const knobOut = new THREE.Mesh(new THREE.CircleGeometry(0.036, 24), new THREE.MeshBasicMaterial({ color: 0x0b1a4a, transparent: true, opacity: 0.6, depthWrite: false }));
    for (const k of [knobOut, knob]) { k.rotation.x = -Math.PI / 2; group.add(k); }
    knobOut.renderOrder = 6; knob.renderOrder = 7;
    // power arc round the ball
    const arcBack = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.112, 48), new THREE.MeshBasicMaterial({ color: 0x0b1a4a, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }));
    arcBack.rotation.x = -Math.PI / 2; arcBack.renderOrder = 5; group.add(arcBack);
    const arc = new THREE.Mesh(new THREE.RingGeometry(0.09, 0.107, 48, 1, 0, 0.01), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    arc.rotation.x = -Math.PI / 2; arc.renderOrder = 6; group.add(arc);
    // "grab me" ring
    const ring = new THREE.Mesh(new THREE.RingGeometry(0.085, 0.1, 40), new THREE.MeshBasicMaterial({ color: 0xffffff, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.renderOrder = 5;
    group.visible = false;
    return { group, N, ribbon, glow, shadow, band, bandShadow, head, headIn, ping, pingDot, knob, knobOut, arc, arcBack, arcP: -1, ring, chev };
  }

  /** Fill a ribbon mesh along `pts` ([[x, z]...], already evenly spaced) with half-width w(t) and alpha a(t), t = 0..1. */
  fillStrip(mesh, pts, w, a, lift, vScale) {
    const g = mesh.geometry, P = g.attributes.position.array, U = g.attributes.uv.array, C = g.attributes.color.array;
    const n = Math.min(pts.length, this.aim.N);
    let along = 0;
    for (let i = 0; i < n; i++) {
      const p = pts[i], q = pts[Math.min(n - 1, i + 1)], o = pts[Math.max(0, i - 1)];
      let dx = q[0] - o[0], dz = q[1] - o[1]; const l = Math.hypot(dx, dz) || 1; dx /= l; dz /= l;
      if (i > 0) along += Math.hypot(p[0] - pts[i - 1][0], p[1] - pts[i - 1][1]);
      const t = n > 1 ? i / (n - 1) : 0, hw = w(t), y = this.hole.heightAt(p[0], p[1]) + lift;
      const nx = -dz * hw, nz = dx * hw, k = i * 6;
      P[k] = p[0] + nx; P[k + 1] = y; P[k + 2] = p[1] + nz; P[k + 3] = p[0] - nx; P[k + 4] = y; P[k + 5] = p[1] - nz;
      const v = along / vScale;
      U[i * 4] = 0; U[i * 4 + 1] = v; U[i * 4 + 2] = 1; U[i * 4 + 3] = v;
      const al = a(t);
      for (let s = 0; s < 2; s++) { const c = i * 8 + s * 4; C[c] = 1; C[c + 1] = 1; C[c + 2] = 1; C[c + 3] = al; }
    }
    g.setDrawRange(0, Math.max(0, (n - 1) * 6));
    g.attributes.position.needsUpdate = g.attributes.uv.needsUpdate = g.attributes.color.needsUpdate = true;
  }

  /** The aim visual for a pull: path from hole.traceGuide, colour of the power band, pull length (tiles) and angle. */
  setAim(ball, pts, color = 0xffffff, pull = 0, pullAngle = 0, power = 0) {
    const a = this.aim;
    a.group.visible = true;
    a.ring.visible = false;
    // resample the path evenly so the ribbon bends cleanly at the bounce
    const path = [], step = 0.025;
    let bounce = pts.length > 2 ? pts[1] : null;
    for (let i = 1; i < pts.length; i++) {
      const p = pts[i - 1], q = pts[i], L = Math.hypot(q[0] - p[0], q[1] - p[1]), n = Math.max(1, Math.ceil(L / step));
      for (let j = i === 1 ? 0 : 1; j <= n; j++) path.push([p[0] + (q[0] - p[0]) * j / n, p[1] + (q[1] - p[1]) * j / n]);
    }
    // start just in front of the ball, stop short of the arrowhead
    const startSkip = Math.ceil((R + 0.03) / step), endSkip = 3;
    const body = path.slice(Math.min(startSkip, path.length - 2), Math.max(startSkip + 2, path.length - endSkip));
    const pulse = 1 + 0.06 * Math.sin(this.time * 9);
    // wider towards the tip so it holds its size in perspective down the lane
    const wMain = t => (0.042 + 0.022 * t) * pulse;
    const fade = t => Math.min(1, t * 6) * (t > 0.8 ? 1 - (t - 0.8) / 0.2 * 0.4 : 1);
    this.fillStrip(a.glow, body, t => wMain(t) * 2.2, t => fade(t) * 0.8, 0.003, 1);
    this.fillStrip(a.shadow, body, t => wMain(t) + 0.014, fade, 0.004, 1);
    this.fillStrip(a.ribbon, body, wMain, fade, 0.007, 0.2);
    a.chev.offset.y = -this.time * 2.6;              // chevrons flow towards the target
    for (const m of [a.ribbon.material, a.glow.material, a.head.children[1].material, a.ping.material, a.pingDot.material, a.band.material, a.knob.material, a.arc.material]) m.color.set(color);
    // arrowhead at the tip, pointing along the last stretch
    const L = path[path.length - 1], P = path[Math.max(0, path.length - 4)];
    const ang = Math.atan2(L[0] - P[0], -(L[1] - P[1]));
    a.head.position.set(L[0], this.hole.heightAt(L[0], L[1]) + 0.009, L[1]);
    a.head.rotation.y = -ang;
    a.head.scale.setScalar(pulse * (1.25 + Math.min(1.2, Math.hypot(L[0] - ball.x, L[1] - ball.z) * 0.35)));
    // bounce ping
    a.ping.visible = a.pingDot.visible = !!bounce;
    if (bounce) {
      const k = (this.time * 1.6) % 1, y = this.hole.heightAt(bounce[0], bounce[1]) + 0.01;
      a.ping.position.set(bounce[0], y, bounce[1]); a.ping.scale.setScalar(1 + k * 1.6); a.ping.material.opacity = 1 - k;
      a.pingDot.position.set(bounce[0], y + 0.001, bounce[1]);
    }
    // rubber band back to the finger, tapering, with a knob on the end
    const show = pull > 0.04;
    a.band.visible = a.bandShadow.visible = a.knob.visible = a.knobOut.visible = show;
    if (show) {
      const dx = -Math.sin(pullAngle), dz = Math.cos(pullAngle), bp = [];
      const n = Math.max(2, Math.ceil(pull / step));
      for (let i = 0; i <= n; i++) { const d = R * 0.6 + (pull - R * 0.6) * i / n; bp.push([ball.x + dx * d, ball.z + dz * d]); }
      const wb = t => 0.026 - 0.012 * t;
      this.fillStrip(a.bandShadow, bp, t => wb(t) + 0.014, () => 1, 0.004, 1);
      this.fillStrip(a.band, bp, wb, t => 0.95 - t * 0.3, 0.006, 1);
      const e = bp[bp.length - 1], y = this.hole.heightAt(e[0], e[1]);
      a.knob.position.set(e[0], y + 0.008, e[1]); a.knobOut.position.set(e[0], y + 0.007, e[1]);
    }
    // power arc round the ball (rebuilt only when the power moves)
    const by = SURF + 0.006;
    a.arcBack.position.set(ball.x, by, ball.z); a.arc.position.set(ball.x, by + 0.001, ball.z);
    if (Math.abs(power - a.arcP) > 0.005) {
      a.arcP = power;
      a.arc.geometry.dispose();
      a.arc.geometry = new THREE.RingGeometry(0.09, 0.107, 48, 1, Math.PI / 2, Math.max(0.01, power * Math.PI * 2));
    }
    a.arc.rotation.z = -pullAngle;                    // the arc starts at the pull side
  }
  /** Pulsing "grab me" ring round a resting ball. */
  showGrabRing(ball, on) {
    const a = this.aim;
    if (!a.ring.parent && this.group) this.group.add(a.ring);
    a.ring.visible = on;
    if (!on) return;
    const k = (this.time * 1.4) % 1;
    a.ring.position.set(ball.x, SURF + 0.004, ball.z);
    a.ring.scale.setScalar(1 + k * 0.9);
    a.ring.material.opacity = 0.9 * (1 - k);
  }
  hideAim() { this.aim.group.visible = false; this.aim.ring.visible = false; }

  /** Show the putter behind the ball, drawn back by `back` (0-1). */
  setPutter(ball, angle, back, visible = true) {
    if (!this.putter) return;
    const { rig, swing } = this.putter;
    rig.visible = visible;
    if (!visible) return;
    rig.position.set(ball.x, 0, ball.z);
    rig.rotation.y = -angle;
    swing.rotation.x = -back * 0.75;
  }
  /** Swing through the ball, then put the putter away. */
  strikePutter(LT, back) {
    if (!this.putter) return;
    const s = this.putter.swing, rig = this.putter.rig;
    LT.value(-back * 0.75, 0.45, 0.1).setEaseInQuad().setOnUpdate(v => { s.rotation.x = v; })
      .setOnComplete(() => LT.value(0, 1, 0.25).setDelay(0.2).setOnUpdate(k => { rig.scale.setScalar(Math.max(0.001, 1 - k)); }).setOnComplete(() => { rig.visible = false; rig.scale.setScalar(1); }));
  }

  // =====================================================================================================
  // Camera
  // =====================================================================================================
  /** Frame the whole hole between the HUD bands. */
  fit(snap) {
    const h = this.hole, cam = this.camera, b = h.bounds;
    const cx = (b.x0 + b.x1) / 2, cz = (b.z0 + b.z1) / 2;
    const pitch = 1.0;
    const dir = new THREE.Vector3(0, Math.sin(pitch), Math.cos(pitch));
    const corners = [];
    for (const x of [b.x0 - 0.15, b.x1 + 0.15]) for (const z of [b.z0 - 0.15, b.z1 + 0.15]) for (const y of [0, z < cz ? 1.0 : 0.3]) corners.push(new THREE.Vector3(x, y, z));
    const sh = innerHeight;
    const yTop = 1 - 2 * (this.safe.top / sh), yBot = -1 + 2 * (this.safe.bottom / sh);
    const look = new THREE.Vector3(cx, 0, cz + 0.3);
    let dist = 10;
    for (let it = 0; it < 6; it++) {
      let lo = 1, hi = 80;
      for (let k = 0; k < 26; k++) {
        const d = (lo + hi) / 2;
        cam.position.copy(look).addScaledVector(dir, d); cam.lookAt(look); cam.updateMatrixWorld();
        let ok = true, minY = 9, maxY = -9;
        for (const c of corners) { const p = c.clone().project(cam); if (Math.abs(p.x) > 0.94) ok = false; minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
        if (maxY - minY > (yTop - yBot) * 0.96) ok = false;
        if (ok) hi = d; else lo = d;
      }
      dist = hi;
      cam.position.copy(look).addScaledVector(dir, dist); cam.lookAt(look); cam.updateMatrixWorld();
      let minY = 9, maxY = -9;
      for (const c of corners) { const p = c.clone().project(cam); minY = Math.min(minY, p.y); maxY = Math.max(maxY, p.y); }
      look.z -= ((minY + maxY) / 2 - (yTop + yBot) / 2) * dist * 0.35;
    }
    this.fitPos = cam.position.clone(); this.fitLook = look.clone();
    if (snap) { this.camState.pos.copy(this.fitPos); this.camState.look.copy(this.fitLook); }
  }

  /** Where the follow camera wants to be for a ball looking along `dir`. */
  followTarget(ball, dir, roll) {
    // Golf Battle's rig, scaled to our ball (0.045 vs 0.108): 0.79 up, 1.0 behind, pitched about 28 degrees.
    // Low and behind, so you look down the lane, not at the ground. Rolling pulls back a little to keep up.
    const back = roll ? 1.45 : 1.0, up = roll ? 1.05 : 0.79, ahead = roll ? 0.9 : 0.6;
    return {
      pos: new THREE.Vector3(ball.x - dir.x * back, SURF + up, ball.z - dir.z * back),
      look: new THREE.Vector3(ball.x + dir.x * ahead, SURF, ball.z + dir.z * ahead),
    };
  }
  /** Fly from wherever the camera is to behind the ball. */
  flyTo(ball, angle, seconds, LT) {
    this.followDir.set(Math.sin(angle), 0, -Math.cos(angle));
    const from = { p: this.camState.pos.clone(), l: this.camState.look.clone() };
    const to = this.followTarget(ball, this.followDir);
    this.flying = true;
    return LT.value(0, 1, seconds).setEaseInOutCubic().setOnUpdate(k => {
      this.camState.pos.lerpVectors(from.p, to.pos, k);
      this.camState.look.lerpVectors(from.l, to.look, k);
    }).setOnComplete(() => { this.flying = false; if (this.camMode !== 'hold') this.camMode = 'aim'; });
  }

  // =====================================================================================================
  // Per frame. camMode: 'aim' (behind the ball along the aim), 'roll' (chasing the ball), 'overview'
  // =====================================================================================================
  update(dt, ball, aimAngle) {
    this.time += dt;
    const h = this.hole;
    if (h) {
      for (const o of this.rotorObjs) if (o.r) o.pivot.rotation.y = -o.r.angle;
      for (const o of this.millObjs) if (o.m) o.pivot.rotation.z = o.m.angle;
      for (const f of this.flagParts) f.m.position.y = f.y + this.flagLift;
    }
    if (ball) {
      const y = ball.y ?? ((h ? h.heightAt(ball.x, ball.z) : SURF) + R);
      this.ballMesh.position.set(ball.x, y, ball.z);
      const sp = Math.hypot(ball.vx, ball.vz);
      // rebuild the roll from a stored heading each frame (rotating on top of last frame spun a resting ball)
      if (sp > 1e-4) ball.heading = Math.atan2(ball.vx, ball.vz);
      this.ballMesh.rotation.set(0, ball.heading || 0, 0);
      this.ballMesh.rotateX(ball.spin || 0);
      const s = this.ballSquash; this.ballMesh.scale.set(1 / Math.sqrt(s), s, 1 / Math.sqrt(s));
    }
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.life -= dt;
      if (p.life <= 0) { this.group.remove(p.mesh); this.particles.splice(i, 1); continue; }
      if (p.ring) { const k = 1 - p.life / p.ring; p.mesh.scale.setScalar(1 + k * 6 * p.size); p.mesh.material.opacity = 1 - k; continue; }
      p.v.y -= (p.g ?? 5) * dt;
      p.mesh.position.addScaledVector(p.v, dt);
      if (p.spin) { p.mesh.rotation.x += p.spin * dt; p.mesh.rotation.z += p.spin * 0.7 * dt; }
      p.mesh.scale.setScalar(p.size * Math.min(1, p.life / 0.3));
    }
    // camera
    if (h && !this.flying && this.camMode !== 'hold') {
      let tp, tl, k;
      if (this.camMode === 'overview' || !ball) { tp = this.fitPos; tl = this.fitLook; k = 1 - Math.exp(-dt * 3); }
      else {
        const roll = this.camMode === 'roll';
        if (!roll && aimAngle != null) { this.followDir.set(Math.sin(aimAngle), 0, -Math.cos(aimAngle)); k = 1 - Math.exp(-dt * 8); }
        else {
          const sp = Math.hypot(ball.vx, ball.vz);
          if (sp > 0.6) this.followDir.lerp(new THREE.Vector3(ball.vx / sp, 0, ball.vz / sp), 1 - Math.exp(-dt * 1.2)).normalize();
          k = 1 - Math.exp(-dt * 3.5);
        }
        const t = this.followTarget(ball, this.followDir, roll);
        tp = t.pos; tl = t.look;
      }
      this.camState.pos.lerp(tp, k); this.camState.look.lerp(tl, k);
    }
    const cam = this.camera;
    cam.position.copy(this.camState.pos);
    if (this.shake > 0.001) {
      cam.position.x += (Math.random() - 0.5) * this.shake; cam.position.y += (Math.random() - 0.5) * this.shake;
      this.shake *= Math.exp(-dt * 10);
    }
    cam.lookAt(this.camState.look);
    this.renderer.render(this.scene, cam);
  }

  // ---------- effects ----------
  burst(x, y, z, color, n = 14, speed = 1.2, up = 1.3, life = 0.6, size = 1) {
    if (!this.group) return;
    const mat = new THREE.MeshBasicMaterial({ color });
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.pGeo, mat);
      m.position.set(x, y, z);
      const a = Math.random() * Math.PI * 2, s = speed * (0.4 + Math.random() * 0.6);
      this.group.add(m);
      this.particles.push({ mesh: m, v: new THREE.Vector3(Math.cos(a) * s, up * (0.5 + Math.random() * 0.7), Math.sin(a) * s), life: life * (0.6 + Math.random() * 0.5), size: size * (0.7 + Math.random() * 0.6) });
    }
  }
  confetti(x, y, z, n = 60) {
    if (!this.group) return;
    const cols = ['#ff4f5e', '#ffd23f', '#3ec1ff', '#6ee36b', '#ff8af0', '#ffffff'];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.cGeo, new THREE.MeshBasicMaterial({ color: cols[i % cols.length], side: THREE.DoubleSide }));
      m.position.set(x, y + 0.05, z);
      this.group.add(m);
      const a = Math.random() * Math.PI * 2, s = 0.3 + Math.random() * 0.9;
      this.particles.push({ mesh: m, v: new THREE.Vector3(Math.cos(a) * s, 2 + Math.random() * 1.4, Math.sin(a) * s), g: 2.6, life: 1.6 + Math.random() * 0.8, size: 1, spin: 6 + Math.random() * 8 });
    }
  }
  ring(x, y, z, color = 0xffffff, size = 1, life = 0.6) {
    if (!this.group) return;
    const m = new THREE.Mesh(new THREE.RingGeometry(0.07, 0.09, 40), new THREE.MeshBasicMaterial({ color, transparent: true, depthWrite: false, side: THREE.DoubleSide }));
    m.rotation.x = -Math.PI / 2; m.position.set(x, y + 0.01, z); this.group.add(m);
    this.particles.push({ mesh: m, v: new THREE.Vector3(), life, ring: life, size });
  }

  /** Client pixels -> point on the horizontal plane at height y. */
  toGround(cx, cy, y) {
    const v = new THREE.Vector3(cx / innerWidth * 2 - 1, 1 - cy / innerHeight * 2, 0.5).unproject(this.camera);
    const o = this.camera.position, d = v.sub(o).normalize();
    if (Math.abs(d.y) < 1e-5) return null;
    const t = (y - o.y) / d.y;
    return t > 0 ? { x: o.x + d.x * t, z: o.z + d.z * t } : null;
  }
  /** World point -> client pixels. */
  toScreen(x, y, z) {
    const v = new THREE.Vector3(x, y, z).project(this.camera);
    return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
  }
}

function findMesh(o, re) { let f = null; o.traverse(m => { if (!f && m.isMesh && re.test(m.name)) f = m; }); return f; }
/** Re-parent a mesh under a pivot at `at` (in the mesh's parent space) so it can spin about that point. */
function pivotFor(mesh, at) {
  const parent = mesh.parent, pivot = new THREE.Group();
  pivot.position.copy(at);
  parent.add(pivot);
  mesh.position.sub(at);
  pivot.add(mesh);
  return pivot;
}
