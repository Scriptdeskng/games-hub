// WebAudio sound manager (replaces GameAudioController)
import { Save } from './save.js';

const SOUNDS = ['bounce_hide', 'bounce_spawn', 'car_driving', 'car_hit', 'coin_appear', 'coin_pickup',
  'finish', 'horn_short', 'music_main', 'pickup_coin', 'ui_click'];

let ctx = null;
let sfxGain, musicGain;
const buffers = {};
let musicSource = null;
let lastPlay = {};

export const Audio = {
  async load(base) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    sfxGain = ctx.createGain();
    musicGain = ctx.createGain();
    sfxGain.connect(ctx.destination);
    musicGain.connect(ctx.destination);
    musicGain.gain.value = 0.35;
    this.applySettings();
    await Promise.all(SOUNDS.map(async n => {
      try {
        const r = await fetch(`${base}/audio/${n}.mp3`);
        const ab = await r.arrayBuffer();
        buffers[n] = await new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej));
      } catch (e) { console.warn('audio', n, e); }
    }));
  },

  unlock() {
    if (ctx && ctx.state === 'suspended') ctx.resume();
    if (Save.data.music && !musicSource) this.startMusic();
  },

  applySettings() {
    if (!ctx) return;
    sfxGain.gain.value = Save.data.sound ? 1 : 0;
    if (Save.data.music) { if (ctx.state === 'running') this.startMusic(); }
    else this.stopMusic();
  },

  play(name, { rate = 1, volume = 1, minGap = 0.03 } = {}) {
    if (!ctx || !buffers[name] || !Save.data.sound) return null;
    const now = ctx.currentTime;
    if (lastPlay[name] && now - lastPlay[name] < minGap) return null;
    lastPlay[name] = now;
    const src = ctx.createBufferSource();
    src.buffer = buffers[name];
    src.playbackRate.value = rate;
    const g = ctx.createGain();
    g.gain.value = volume;
    src.connect(g).connect(sfxGain);
    src.start();
    return src;
  },

  startMusic() {
    if (!ctx || !buffers.music_main || musicSource) return;
    musicSource = ctx.createBufferSource();
    musicSource.buffer = buffers.music_main;
    musicSource.loop = true;
    musicSource.connect(musicGain);
    musicSource.start();
  },

  stopMusic() {
    if (musicSource) { try { musicSource.stop(); } catch (e) {} musicSource = null; }
  },

  // Pause everything (used when a portal ad is showing or tab hidden)
  suspend() { if (ctx && ctx.state === 'running') ctx.suspend(); },
  resume() { if (ctx && ctx.state === 'suspended') ctx.resume(); },
};

export function vibrate(ms = 15) {
  if (Save.data.vibration && navigator.vibrate) {
    try { navigator.vibrate(ms); } catch (e) {}
  }
}
