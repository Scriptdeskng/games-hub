// Portal hooks (no ads).
// Every portal call the game makes goes through here, so wiring a portal
// (Vuma Games, Magic Games, Lagos Life, ...) only means filling in portal.js.
// If window.GamePortal is defined before game.js loads, its methods are used;
// otherwise these no-op defaults run.

const defaults = {
  async init() {},
  loadingProgress(p) {},
  loadingFinished() {},
  gameplayStart() {},
  gameplayStop() {},
  levelStart(levelNumber) {},
  levelComplete(levelNumber, coinsEarned) {},
  submitScore(score) {},
  livesChanged(state) {},   // { day, free, bought, total, boughtTotal } — sync to the portal's backend
};

const portal = Object.assign({}, defaults, window.GamePortal || {});
const safe = fn => (...a) => { try { return fn(...a); } catch (e) { console.warn('[Platform]', e); } };

export function setPauseHandlers() {}

export const Platform = {
  init: async () => { try { await portal.init(); } catch (e) { console.warn('[Platform]', e); } },
  loadingProgress: safe(p => portal.loadingProgress(p)),
  loadingFinished: safe(() => portal.loadingFinished()),
  gameplayStart: safe(() => portal.gameplayStart()),
  gameplayStop: safe(() => portal.gameplayStop()),
  levelStart: safe(n => portal.levelStart(n)),
  levelComplete: safe((n, coins) => portal.levelComplete(n, coins)),
  /** Total points across all levels — use this for portal leaderboards. */
  submitScore: safe(total => portal.submitScore(total)),
  /** Lives changed (lost, bought, daily refill) — Vuma's backend can keep the real count. */
  livesChanged: safe(st => portal.livesChanged(st)),
};
