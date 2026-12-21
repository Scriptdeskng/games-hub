// Sound: effects and music from our packs (UI SFX Mega Pack, BaykalArts HyperCasual Voice & SFX, Mad Broklis
// Hyper Casual Sounds) converted to MP3 in assets/audio by tools/audio.py. Played with Web Audio; nothing is synthesised.
//  - effects are decoded once and can be pitched (rail knocks change pitch with the impact)
//  - music loops are gapless (the MP3 encoder padding is skipped) and crossfade between menu and course
import { Save } from './save.js';
import manifest from './audio_manifest.json';

const BASE = 'assets/audio/';
const VOL = { // per-effect mix
  putt: 0.8, puttHard: 0.85, swing: 0.45, bounce: 0.55, bounce2: 0.55, post: 0.6, mill: 0.6, cup: 0.9, cupBig: 0.7, ace: 0.75,
  lip: 0.6, splash: 0.8, bubbles: 0.5, sand: 0.55, coin: 0.5, coinBig: 0.6, button: 0.5, popup: 0.5, denied: 0.6, charge: 0.35,
  bonus: 0.6, tick: 0.45, win: 0.7, lose: 0.6, star: 0.6, voiceWow: 0.9, voiceCool: 0.9, voiceVictory: 0.9, voiceFail: 0.85,
  voiceStart: 0.8, voiceJoy: 0.85, voiceOh: 0.85,
};
const MUSIC_VOL = 0.42;

let ctx = null, sfxGain = null, musicGain = null;
const buffers = {};
let loading = null;
const music = { name: null, src: null, gain: null, rate: 1 };

function ensure() {
  if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; }
  try { ctx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { return null; }
  sfxGain = ctx.createGain(); sfxGain.connect(ctx.destination);
  musicGain = ctx.createGain(); musicGain.gain.value = Save.data.music ? 1 : 0; musicGain.connect(ctx.destination);
  return ctx;
}

async function load(key, file) {
  const res = await fetch(BASE + file);
  const data = await res.arrayBuffer();
  buffers[key] = await new Promise((ok, fail) => ctx.decodeAudioData(data, ok, fail));
}

function loadAll() {
  if (loading || !ensure()) return loading;
  const jobs = Object.entries(manifest.sfx).map(([k, f]) => load(k, f).catch(() => {}));
  // music after the effects so taps get sound first
  loading = Promise.all(jobs).then(() => Promise.all(Object.entries(manifest.music).map(([k, m]) => load('music_' + k, m.file).catch(() => {}))))
    .then(() => { if (music.wanted) playMusic(music.wanted, true); });
  return loading;
}

export const Audio = {
  get loaded() { return Object.keys(buffers); },
  /** Call on the first user gesture (browsers keep audio locked until then). */
  unlock() { if (ensure()) loadAll(); },

  play(key, { rate = 1, vol = 1, delay = 0 } = {}) {
    if (!Save.data.sound || !ctx || !buffers[key]) return;
    const s = ctx.createBufferSource(), g = ctx.createGain();
    s.buffer = buffers[key]; s.playbackRate.value = rate;
    g.gain.value = (VOL[key] ?? 0.6) * vol;
    s.connect(g).connect(sfxGain);
    s.start(ctx.currentTime + delay);
  },

  music: name => playMusic(name),
  setMusicRate(r) {
    music.rate = r;
    if (music.src) music.src.playbackRate.setTargetAtTime(r, ctx.currentTime, 0.3);
  },
  setMusicOn(on) { if (musicGain) musicGain.gain.setTargetAtTime(on ? 1 : 0, ctx.currentTime, 0.15); },
  /** Duck the music under a big moment (win jingle, voice). */
  duck(seconds = 2) {
    if (!music.gain || !ctx) return;
    const g = music.gain.gain, t = ctx.currentTime;
    g.cancelScheduledValues(t); g.setTargetAtTime(MUSIC_VOL * 0.35, t, 0.08); g.setTargetAtTime(MUSIC_VOL, t + seconds, 0.6);
  },
};

function playMusic(name, force = false) {
  music.wanted = name;
  if (!ctx) return;
  if (music.name === name && !force) return;
  const buf = buffers['music_' + name];
  if (!buf) return; // starts once loaded
  const t = ctx.currentTime;
  if (music.src) { // fade the old track out
    const old = music.src, og = music.gain;
    og.gain.cancelScheduledValues(t); og.gain.setTargetAtTime(0, t, 0.25);
    old.stop(t + 1.5);
  }
  const m = manifest.music[name];
  const s = ctx.createBufferSource(), g = ctx.createGain();
  s.buffer = buf; s.loop = true;
  // skip the MP3 encoder delay so the loop is seamless (if the decoder didn't already trim it)
  const pad = buf.duration - m.duration;
  const start = pad > 0.01 ? Math.min(0.0251, pad) : 0;
  s.loopStart = start; s.loopEnd = start + Math.min(m.duration, buf.duration - start);
  s.playbackRate.value = music.rate;
  g.gain.setValueAtTime(0, t); g.gain.setTargetAtTime(MUSIC_VOL, t, 0.4);
  s.connect(g).connect(musicGain);
  s.start(t, start);
  music.name = name; music.src = s; music.gain = g;
}

export function vibrate(ms) { if (Save.data.vibration && navigator.vibrate) try { navigator.vibrate(ms); } catch (e) {} }
