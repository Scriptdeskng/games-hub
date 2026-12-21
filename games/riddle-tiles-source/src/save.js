// Progress saved in the browser.
const KEY = 'riddletiles_save_v1';
const defaults = {
  level: 1,          // level to play next (endless)
  total: 0,          // total score across all levels
  best: 0,           // best single-level score
  highestLevel: 1,
  coins: 50,         // enough for one bought life
  seen: [],          // answers used recently (so riddles don't repeat soon)
  howToSeen: false,
  sound: true,
  music: true,
  vibration: true,
};

export const Save = {
  data: { ...defaults },
  load() {
    try { const raw = localStorage.getItem(KEY); if (raw) this.data = { ...defaults, ...JSON.parse(raw) }; } catch (e) {}
  },
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },
  /** Wipe progress but keep sound / vibration settings. */
  reset() {
    const { sound, music, vibration } = this.data;
    this.data = { ...defaults, sound, music, vibration };
    this.write();
  },
};
