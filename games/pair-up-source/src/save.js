// Progress saved in the browser.
const KEY = 'pairup_save_v1';
const defaults = {
  level: 1,          // level to play next (endless)
  total: 0,          // total score across all levels
  best: 0,           // best single-level score
  highestLevel: 1,
  coins: 50,         // a few coins to try the power-ups with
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
