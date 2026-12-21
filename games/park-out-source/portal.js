// Optional portal hooks for the platform you publish to (e.g. Vuma Games).
// The game has no ads. Fill in only what the portal needs; anything left out is a no-op.
// Load the portal's own SDK <script> in index.html before this file.
window.GamePortal = {
  // async init() {},
  // loadingProgress(p) {},          // 0..1
  // loadingFinished() {},
  // gameplayStart() {},
  // gameplayStop() {},
  // levelStart(n) {},
  // levelComplete(n, coins) {},
  // submitScore(totalPoints) {},   // player's total points (bought lives already deducted) — after levels and purchases
  // livesChanged(state) {},         // { day, free, bought, total, boughtTotal } — keep the real count on your backend
};
