// Progress saved in the browser.
const KEY = 'puttparty_save_v1';
const defaults = {
  course: 1,         // course to play next
  total: 0,          // points across all passed courses (bought lives already taken off)
  debt: 0,           // bought-life points not yet taken off (the total can't go below zero)
  best: {},          // best score per course number
  stars: {},         // best stars per course number
  aces: 0,           // holes-in-one, all time
  coins: 120,        // enough for two bought lives
  sound: true,
  music: true,
  vibration: true,
  tutorial: true,    // glove tutorial on the first hole
  tipBank: false,    // the bank-shot tip has been shown
};
const fresh = () => JSON.parse(JSON.stringify(defaults));

export const Save = {
  data: fresh(),
  load() {
    try { const raw = localStorage.getItem(KEY); if (raw) this.data = { ...fresh(), ...JSON.parse(raw) }; } catch (e) {}
  },
  write() { try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {} },
  /** Wipe progress but keep sound / vibration settings. */
  reset() {
    const { sound, music, vibration } = this.data;
    this.data = { ...fresh(), sound, music, vibration, tutorial: false };
    this.write();
  },
};
