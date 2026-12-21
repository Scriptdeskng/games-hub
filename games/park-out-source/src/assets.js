// Loads models/textures and builds the materials used by the game.
import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';

export const CAR_COLORS = [ // _SwappableColor of the original car materials
  [1, 0.477, 0.477],      // red
  [0.72, 1, 0.3725],      // green
  [1, 0.8325, 0.0714],    // yellow
  [0.826, 0.656, 1],      // purple
  [0.534, 0.9, 1],        // blue
  [0.2176, 0.868, 0.8225],// teal
  [1, 0.635, 0.29],       // orange
];

const MODEL_NAMES = ['car_3x5', 'car_3x6', 'car_3x9', 'concrete_fence', 'bollard', 'fire_hydrant',
  'mail_box', 'road_cone', 'trash_bin', 'coin', 'building_2', 'building_3', 'building_5', 'building_6'];

const TEXTURES = {
  cars: 'cars.png', carsMask: 'cars_mask.png', bollard: 'bollard_tex.png', fence: 'concrete_fence.png',
  hydrant: 'fire_hydrant_tex.png', mailbox: 'mail_box_tex.png', cone: 'road_cone_tex.png',
  trash: 'trash_bin_tex.png', coin: 'coin_tex.png', atlas: 'parking_atlas.png',
};

// Paint jobs sold in the Garage (bought with coins). Each is a set of body colours.
const hex = h => [parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255];
export const PAINTS = [
  { id: 'classic', name: 'Classic', price: 0, colors: CAR_COLORS },
  { id: 'pastel', name: 'Pastel', price: 150, colors: ['#ffc4d6', '#c8f2d4', '#fff1b0', '#d9cbff', '#bfe6ff', '#ffd9b8', '#e6f7c2'].map(hex) },
  { id: 'sunset', name: 'Sunset', price: 300, colors: ['#ff5e62', '#ff9966', '#ffcc33', '#f857a6', '#ff7e5f', '#feb47b', '#e94057'].map(hex) },
  { id: 'neon', name: 'Neon', price: 450, colors: ['#39ff14', '#00f0ff', '#ff2bd6', '#fffb00', '#ff6b00', '#8a2bff', '#00ff9d'].map(hex) },
  { id: 'midnight', name: 'Midnight', price: 600, colors: ['#3a3f58', '#5b2a86', '#1f4e79', '#2e6b4f', '#7a2e3a', '#4a4a4a', '#26425a'].map(hex) },
  { id: 'gold', name: 'Gold Rush', price: 1000, colors: ['#ffd700', '#e6be5a', '#d4af37', '#c0c0c0', '#cd7f32', '#f5e08c', '#b8962e'].map(hex) },
];

export const Assets = { models: {}, tex: {}, mats: {}, carMats: [], sprites: {}, imgs: {} };

function loadImage(url) {
  return new Promise((res, rej) => {
    const img = new Image();
    img.onload = () => res(img);
    img.onerror = rej;
    img.src = url;
  });
}

function makeTex(source) {
  const t = source instanceof HTMLCanvasElement ? new THREE.CanvasTexture(source) : new THREE.Texture(source);
  t.colorSpace = THREE.SRGBColorSpace;
  t.flipY = false; // glTF UV convention
  t.anisotropy = 4;
  t.needsUpdate = true;
  return t;
}

// cars.png * mix(1, color, mask) — same as the original "swappable colour" shader
function tintCarTexture(baseImg, maskImg, rgb) {
  const w = baseImg.width, h = baseImg.height;
  const c = document.createElement('canvas'); c.width = w; c.height = h;
  const g = c.getContext('2d');
  g.drawImage(maskImg, 0, 0, w, h);
  const mask = g.getImageData(0, 0, w, h).data;
  g.clearRect(0, 0, w, h);
  g.drawImage(baseImg, 0, 0, w, h);
  const id = g.getImageData(0, 0, w, h); const d = id.data;
  for (let i = 0; i < d.length; i += 4) {
    const m = mask[i] / 255;
    d[i] *= 1 - m + m * rgb[0];
    d[i + 1] *= 1 - m + m * rgb[1];
    d[i + 2] *= 1 - m + m * rgb[2];
    d[i + 3] = 255;
  }
  g.putImageData(id, 0, 0);
  return c;
}

export async function loadAssets(base, onProgress) {
  const loader = new GLTFLoader();
  let done = 0;
  const total = MODEL_NAMES.length + Object.keys(TEXTURES).length + 3;
  const tick = () => onProgress && onProgress(++done / total);

  const imgs = {};
  await Promise.all([
    ...Object.entries(TEXTURES).map(async ([k, f]) => { imgs[k] = await loadImage(`${base}/tex/${f}`); tick(); }),
    ...MODEL_NAMES.map(async n => {
      const gltf = await loader.loadAsync(`${base}/models/${n}.glb`);
      Assets.models[n] = gltf.scene; tick();
    }),
    ...['round_blurry', 'spark_blurry', 'ic_star_small'].map(async n => {
      const t = new THREE.Texture(await loadImage(`${base}/ui/${n}.png`));
      t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true;
      Assets.sprites[n] = t; tick();
    }),
  ]);

  for (const k of Object.keys(TEXTURES)) if (k !== 'cars' && k !== 'carsMask') Assets.tex[k] = makeTex(imgs[k]);

  const lambert = map => new THREE.MeshLambertMaterial({ map });
  Assets.mats.bollard = lambert(Assets.tex.bollard);
  Assets.mats.fence = lambert(Assets.tex.fence);
  Assets.mats.hydrant = lambert(Assets.tex.hydrant);
  Assets.mats.mailbox = lambert(Assets.tex.mailbox);
  Assets.mats.cone = lambert(Assets.tex.cone);
  Assets.mats.trash = lambert(Assets.tex.trash);
  Assets.mats.atlas = lambert(Assets.tex.atlas);
  Assets.mats.coin = new THREE.MeshLambertMaterial({ map: Assets.tex.coin, emissive: 0x6e5a10 });

  Assets.imgs = imgs;
  // target cars are always bright red (independent of the Garage paint job)
  Assets.targetMat = new THREE.MeshLambertMaterial({ map: makeTex(tintCarTexture(imgs.cars, imgs.carsMask, [0.95, 0.12, 0.12])) });
  setPaint('classic');
}

/** Rebuild the car materials for a paint job (cars already on the lot are repainted by Level.repaint). */
export function setPaint(id) {
  const paint = PAINTS.find(p => p.id === id) || PAINTS[0];
  for (const m of Assets.carMats) { m.map && m.map.dispose(); m.dispose(); }
  // blockers never use red-ish colours, so the red target cars always stand out
  const reddish = ([r, g, b]) => r > 0.7 && g < 0.55 && b < 0.55;
  const colors = paint.colors.filter(c => !reddish(c));
  Assets.carMats = (colors.length ? colors : paint.colors).map(rgb => new THREE.MeshLambertMaterial({ map: makeTex(tintCarTexture(Assets.imgs.cars, Assets.imgs.carsMask, rgb)) }));
  return paint;
}

/** Clone a loaded model, apply a material and enable shadows. */
export function cloneModel(name, material, { cast = true, receive = false } = {}) {
  const m = Assets.models[name].clone(true);
  m.traverse(o => {
    if (o.isMesh) {
      if (material) o.material = material;
      o.castShadow = cast;
      o.receiveShadow = receive;
    }
  });
  return m;
}
