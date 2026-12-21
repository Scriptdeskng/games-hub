// Vuma lives rules — shared by every Vuma game (same file in each project).
//
//  • 3 free lives per player per day. You lose a life each time you run out of moves.
//  • Daily lockout: with no lives left you can't play again until the next day (local midnight).
//  • Lives can be bought with coins. A bought life also gives more moves (the game decides how many)
//    and lowers the player's points — points are what the leaderboard ranks.
//  • Bought lives carry over between levels and days until they're used. Free lives are used first.
//
// Stored under its own key, so "Reset game" can't be used to refill lives.
// NOTE: this runs in the browser, so a determined player could change their clock or storage.
// For a leaderboard that must be fair, Vuma's backend should hold the authoritative counts —
// every change is reported through the onChange hook (see portal.js: livesChanged).

const FREE_PER_DAY = 3;

const today = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

export class VumaLives {
  /**
   * @param {object} o
   * @param {string} o.game         storage namespace, e.g. 'parkout'
   * @param {number} o.lifeCost     coins per bought life
   * @param {number} o.pointCost    points taken off the total for each bought life
   * @param {(state) => void} [o.onChange]
   */
  constructor({ game, lifeCost, pointCost, onChange }) {
    this.key = `vuma_lives_${game}`;
    this.lifeCost = lifeCost;
    this.pointCost = pointCost;
    this.onChange = onChange || (() => {});
    this.state = { day: today(), free: FREE_PER_DAY, bought: 0, boughtTotal: 0 };
    try { const raw = localStorage.getItem(this.key); if (raw) this.state = { ...this.state, ...JSON.parse(raw) }; } catch (e) {}
    this.refresh();
  }

  /** New day? Free lives go back to 3 (bought lives are kept). */
  refresh() {
    const d = today();
    if (this.state.day !== d) {
      // a clock moved backwards doesn't refill lives
      if (d > this.state.day) { this.state.day = d; this.state.free = FREE_PER_DAY; this.save(); }
    }
    return this;
  }

  get free() { this.refresh(); return this.state.free; }
  get bought() { this.refresh(); return this.state.bought; }
  get total() { this.refresh(); return this.state.free + this.state.bought; }
  get canPlay() { return this.total > 0; }
  get maxFree() { return FREE_PER_DAY; }

  /** Ran out of moves: lose one life (free ones first). Returns lives left. */
  lose() {
    this.refresh();
    if (this.state.free > 0) this.state.free--;
    else if (this.state.bought > 0) this.state.bought--;
    this.save();
    return this.total;
  }

  /**
   * Buy one life. `wallet` lets the game handle its own coins and points:
   *   { coins: () => number, spendCoins: n => void, losePoints: n => void }
   * Returns false if there aren't enough coins.
   */
  buy(wallet) {
    if (wallet.coins() < this.lifeCost) return false;
    wallet.spendCoins(this.lifeCost);
    wallet.losePoints(this.pointCost);
    this.state.bought++;
    this.state.boughtTotal++;
    this.save();
    return true;
  }

  /** Milliseconds until free lives come back (next local midnight). */
  msUntilReset(now = new Date()) {
    const next = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
    return next - now;
  }

  /** "5h 12m" / "12m 05s" countdown text. */
  resetCountdown() {
    const s = Math.max(0, Math.ceil(this.msUntilReset() / 1000));
    const h = Math.floor(s / 3600), m = Math.floor((s % 3600) / 60), sec = s % 60;
    return h > 0 ? `${h}h ${String(m).padStart(2, '0')}m` : `${m}m ${String(sec).padStart(2, '0')}s`;
  }

  save() {
    try { localStorage.setItem(this.key, JSON.stringify(this.state)); } catch (e) {}
    try { this.onChange({ ...this.state, total: this.state.free + this.state.bought }); } catch (e) {}
  }
}
