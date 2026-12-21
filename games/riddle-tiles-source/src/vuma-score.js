// Vuma external game score-event contract: shared client for all Kilimanjaro games on Vuma.
//
//   HTML5 game --postMessage--> Vuma game host --POST--> Django score-event endpoint
//
// - Reads `game`, `token`, `parent_origin` from the launch URL. Without all three (valid) the game runs
//   standalone and nothing is sent.
// - The token lives in memory only: it is removed from the address bar on start, never logged, never stored,
//   and only ever sent to the exact parent origin (never "*").
// - One event per completed level, with only the newly earned points (`score_delta`), a stable launch-scoped
//   `event_id`, kept and retried unchanged until the host's `score_ack` arrives.
// - Vuma rules the contract can't express directly:
//     * buying a life lowers leaderboard points, but deltas can't be negative, so the cost is held as a
//       "debt" and taken off the next level's delta (never below 0);
//     * a level already scored on this device (e.g. replayed after "Reset game") earns no new points.
//
// Usage:
//   import { VumaScore } from './vuma-score.js';
//   const vuma = new VumaScore({ storeKey: 'parkout', onProblem: msg => toast(msg) });
//   vuma.levelComplete({ level: 12, points: 145, total: 2380 });   // when the level is won
//   vuma.penalty(20);                                               // when a life is bought

const SLUG = /^[a-z0-9][a-z0-9_-]{0,63}$/;
const RETRY_MS = [3000, 5000, 8000, 12000, 20000, 30000];   // then every 30 s until acknowledged
const TOKEN_MAX = 4096;

function readLaunch() {
  let q;
  try { q = new URLSearchParams(location.search); } catch (e) { return null; }
  const game = q.get('game'), token = q.get('token'), parent = q.get('parent_origin');
  if (!game || !token || !parent) return null;
  if (!SLUG.test(game) || token.length > TOKEN_MAX) return null;
  // parent_origin must be an exact origin: scheme + host (+ port), nothing else; https except on localhost
  let origin;
  try { origin = new URL(parent).origin; } catch (e) { return null; }
  if (origin !== parent || origin === 'null') return null;
  const u = new URL(origin);
  const local = u.hostname === 'localhost' || u.hostname === '127.0.0.1';
  if (u.protocol !== 'https:' && !(u.protocol === 'http:' && local)) return null;
  if (window.parent === window) return null;                 // not embedded: nothing to talk to
  return { game, token, origin };
}

/** Take the launch parameters out of the address bar so the token can't leak via copy/paste, history or logs. */
function scrubUrl() {
  try {
    const u = new URL(location.href);
    ['game', 'token', 'parent_origin'].forEach(k => u.searchParams.delete(k));
    history.replaceState(history.state, '', u.pathname + (u.search || '') + u.hash);
  } catch (e) { /* not fatal */ }
}

function uuid() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const b = crypto.getRandomValues(new Uint8Array(16));
  b[6] = (b[6] & 15) | 64; b[8] = (b[8] & 63) | 128;
  const h = [...b].map(x => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/** Minimal toast so every game can show the same safe message without extra UI. */
function toast(msg) {
  let t = document.getElementById('vuma-toast');
  if (!t) {
    t = document.createElement('div'); t.id = 'vuma-toast';
    Object.assign(t.style, { position: 'fixed', left: '50%', bottom: '24px', transform: 'translateX(-50%)', maxWidth: '86vw', padding: '10px 18px',
      borderRadius: '14px', background: 'rgba(20,20,28,.88)', color: '#fff', font: '600 14px/1.35 system-ui, sans-serif', textAlign: 'center',
      zIndex: 99999, pointerEvents: 'none', opacity: '0', transition: 'opacity .25s' });
    document.body.appendChild(t);
  }
  t.textContent = msg; t.style.opacity = '1';
  clearTimeout(t._h); t._h = setTimeout(() => { t.style.opacity = '0'; }, 4500);
}

export class VumaScore {
  /**
   * @param {object} o
   * @param {string} o.storeKey   short game id for this device's bookkeeping (debt, highest scored level)
   * @param {(msg:string)=>void} [o.onProblem]  show a safe, short message to the player (never contains the token);
   *                                            defaults to a small toast at the bottom of the screen
   */
  constructor({ storeKey, onProblem }) {
    this.onProblem = onProblem || toast;
    const launch = readLaunch();
    this.connected = !!launch;
    this._key = 'vuma_score_' + storeKey;            // device bookkeeping only; the token is never stored
    if (!launch) return;
    scrubUrl();
    this._game = launch.game;
    this._token = launch.token;
    this._origin = launch.origin;
    this._launch = uuid();
    this._seq = 0;
    this._pending = new Map();                       // event_id -> { msg, tries, timer }
    this._final = false;
    addEventListener('message', e => this._onMessage(e));
    addEventListener('online', () => this._flush());
    this._post({ game: this._game, token: this._token, type: 'ready' });   // optional handshake
  }

  // ---------- device bookkeeping (no token, no personal data) ----------
  _load() { try { return JSON.parse(localStorage.getItem(this._key)) || {}; } catch (e) { return {}; } }
  _save(d) { try { localStorage.setItem(this._key, JSON.stringify(d)); } catch (e) {} }

  /** A bought life costs leaderboard points: taken off the next level's delta. */
  penalty(points) {
    if (!this.connected || !(points > 0)) return;
    const d = this._load();
    d.debt = (d.debt || 0) + Math.round(points);
    this._save(d);
  }

  /** "Reset game": progress restarts, but levels already scored here don't score again. Nothing to send. */
  reset() {}

  /**
   * Call once when a level is completed (won). `points` = points this completion earned under the game's rules.
   * Sends the newly earned points only; abandoned/failed levels must not call this.
   */
  levelComplete({ level, points, total, eventType = 'level_complete' }) {
    if (!this.connected || this._final) return;
    const d = this._load();
    let delta = Math.max(0, Math.floor(Number(points) || 0));
    if (Number.isInteger(level) && level <= (d.scoredUpTo || 0)) delta = 0;       // replayed: nothing new
    if (Number.isInteger(level)) d.scoredUpTo = Math.max(d.scoredUpTo || 0, level);
    const debt = d.debt || 0, paid = Math.min(debt, delta);
    d.debt = debt - paid; delta -= paid;
    this._save(d);
    if (delta <= 0) return;                          // nothing newly earned (replay, or all of it paid off debt)
    this._send({ score_delta: delta, total_score: Number.isFinite(total) ? Math.max(0, Math.floor(total)) : undefined, event_type: eventType, level, final: false });
  }

  // ---------- messaging ----------
  _send(fields) {
    const event_id = `${this._launch}:completion-${++this._seq}`;
    const payload = { event_id, ...fields };
    Object.keys(payload).forEach(k => payload[k] === undefined && delete payload[k]);
    const msg = { game: this._game, token: this._token, type: 'score', payload };
    const p = { msg, tries: 0, timer: 0 };
    this._pending.set(event_id, p);
    this._attempt(event_id);
  }

  _attempt(id) {
    const p = this._pending.get(id);
    if (!p) return;
    clearTimeout(p.timer);
    this._post(p.msg);                               // the exact same event (same id, same data) every time
    const wait = RETRY_MS[Math.min(p.tries, RETRY_MS.length - 1)];
    p.tries++;
    if (p.tries === 4) this.onProblem('Your score is taking a while to reach Vuma. We will keep trying.');
    p.timer = setTimeout(() => this._attempt(id), wait);
  }

  _flush() { for (const id of this._pending.keys()) this._attempt(id); }

  _post(msg) {
    try { window.parent.postMessage(msg, this._origin); } catch (e) { /* retried by the timer */ }
  }

  _onMessage(e) {
    if (e.origin !== this._origin || e.source !== window.parent) return;
    const m = e.data;
    if (!m || m.type !== 'score_ack' || m.game !== this._game || m.token !== this._token || !m.payload) return;
    const id = m.payload.event_id;
    const p = this._pending.get(id);
    if (!p) return;                                  // unknown or already settled
    clearTimeout(p.timer);
    this._pending.delete(id);
    if (m.payload.accepted) {
      if (p.msg.payload.final) this._final = true;
      this.lastAck = { play_score: m.payload.play_score, category_score: m.payload.category_score };
    } else {
      const err = m.payload.error;
      const why = typeof err === 'string' && err.length < 160 && !err.includes(this._token) ? ` (${err})` : '';
      this.onProblem(`Vuma could not record this score${why}.`);
    }
  }

  /** Events still waiting for an acknowledgement (for tests / a "syncing" indicator). */
  get pending() { return this.connected ? this._pending.size : 0; }
}
