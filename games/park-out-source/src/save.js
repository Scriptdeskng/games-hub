// LocalStorage save (replaces SaveController / LevelSave / CurrencyController)
const KEY = 'parkout_save_v1';

const defaults = {
  currentLevel: 0,   // how many levels the player has reached (shown as level number)
  actualLevel: 0,    // which level data is being played (random after the last level)
  coins: 0,
  paint: 'classic',          // selected Garage paint job
  ownedPaints: ['classic'],
  score: 0,       // total points across all levels
  bestLevelScore: 0,
  scoreVersion: 2,   // v2 = 10 points per car (v1 saves used 100)
  sound: true,
  music: true,
  vibration: true,
};

export const Save = {
  data: { ...defaults },
  load() {
    try {
      const raw = localStorage.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw);
        if (saved.scoreVersion !== 2) {  // convert scores saved on the old 100-per-car scale
          saved.score = Math.round((saved.score || 0) / 10);
          saved.bestLevelScore = Math.round((saved.bestLevelScore || 0) / 10);
          saved.scoreVersion = 2;
        }
        this.data = { ...defaults, ...saved };
      }
    } catch (e) { /* storage blocked in some iframes */ }
  },
  /** Wipe everything except sound/music/vibration settings. */
  reset() {
    const { sound, music, vibration } = this.data;
    this.data = { ...defaults, ownedPaints: ['classic'], sound, music, vibration };
    this.write();
  },
  write() {
    try { localStorage.setItem(KEY, JSON.stringify(this.data)); } catch (e) {}
  },
};
