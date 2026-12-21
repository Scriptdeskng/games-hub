// Lightweight sprite particles (dust puffs, hit sparks, exhaust, coin pops)
import * as THREE from 'three';
import { Assets } from './assets.js';

const particles = [];
let scene;
const matCache = {};

function mat(tex, color, additive) {
  const key = tex + color + additive;
  if (!matCache[key]) {
    matCache[key] = new THREE.SpriteMaterial({
      map: Assets.sprites[tex], color, transparent: true, depthWrite: false,
      blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
    });
  }
  return matCache[key];
}

export const FX = {
  init(s) { scene = s; },

  spawn({ pos, count = 6, tex = 'round_blurry', color = 0xffffff, size = 1, sizeEnd = 2, life = 0.5,
    speed = 3, up = 1, spread = 1, dir = null, gravity = 0, additive = false, opacity = 0.9 }) {
    for (let i = 0; i < count; i++) {
      const m = mat(tex, color, additive).clone();
      m.opacity = opacity;
      const s = new THREE.Sprite(m);
      s.position.copy(pos);
      const v = new THREE.Vector3((Math.random() - 0.5) * 2 * spread, Math.random() * up, (Math.random() - 0.5) * 2 * spread);
      if (dir) v.add(dir);
      v.normalize().multiplyScalar(speed * (0.5 + Math.random() * 0.5));
      const l = life * (0.7 + Math.random() * 0.6);
      particles.push({ s, v, life: l, t: 0, size, sizeEnd, gravity, opacity });
      s.scale.setScalar(size);
      scene.add(s);
    }
  },

  dust(pos, dir) {
    this.spawn({ pos, count: 7, color: 0xffffff, size: 0.9, sizeEnd: 2.2, life: 0.45, speed: 3.5, up: 0.6, dir, opacity: 0.85 });
  },

  hit(pos) {
    this.spawn({ pos, count: 5, tex: 'spark_blurry', color: 0xfff3b0, size: 1.2, sizeEnd: 0.2, life: 0.35, speed: 5, up: 1.5, additive: true });
    this.dust(pos);
  },

  exhaust(pos) {
    this.spawn({ pos, count: 1, color: 0xdddddd, size: 0.5, sizeEnd: 1.3, life: 0.4, speed: 1, up: 0.8, spread: 0.3, opacity: 0.6 });
  },

  stars(pos) {
    this.spawn({ pos, count: 10, tex: 'ic_star_small', color: 0xffffff, size: 0.9, sizeEnd: 0.1, life: 0.8, speed: 9, up: 2, gravity: -14 });
  },

  update(dt) {
    for (let i = particles.length - 1; i >= 0; i--) {
      const p = particles[i];
      p.t += dt;
      const k = p.t / p.life;
      if (k >= 1) {
        scene.remove(p.s); p.s.material.dispose(); particles.splice(i, 1); continue;
      }
      p.v.y += p.gravity * dt;
      p.s.position.addScaledVector(p.v, dt);
      p.v.multiplyScalar(1 - 2.5 * dt * (p.gravity ? 0 : 1));
      p.s.scale.setScalar(p.size + (p.sizeEnd - p.size) * k);
      p.s.material.opacity = p.opacity * (1 - k * k);
    }
  },
};
