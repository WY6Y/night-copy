// Progress: the Pi is the source of truth (/api/progress, revisioned). The
// browser keeps a cache so receive practice works offline, but a failed save
// is always shown ("PROGRESS NOT SAVED"), never dropped quietly.
// The public web build (BUILD.local) has no server: progress and the mission
// log live in this browser's storage, with SAVE BACKUP / RESTORE in SETUP.

import { BUILD } from './build.js';

const CACHE = 'cybercw.progress';
const QUEUE = 'cybercw.sessions';
const LOG = 'cybercw.log';     // BUILD.local: the mission log (newest last)
const LOG_MAX = 2000;

function readLog() {
  try { const l = JSON.parse(localStorage.getItem(LOG) || '[]'); return Array.isArray(l) ? l : []; } catch { return []; }
}

function prevDay(d) {
  const [y, m, dd] = d.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, dd - 1)).toISOString().slice(0, 10);
}

export const DEFAULTS = {
  v: 1,
  unlocked: 2,           // Koch letters available (K, M)
  chapter: 0,            // chapters cleared (bosses beaten)
  xp: 0,
  effWpm: 8,             // Farnsworth effective speed for words and QSOs
  stats: {},             // per char: { acc, lat, seen, ok }
  sendStats: {},         // per char: { ok, n }
  best: {},
  introduced: {},        // letters whose intro has played
  storySeen: {},
  qsl: [],               // completed simulated QSOs
  weak: [],
  confusions: {},        // 'K>R': weight (heard K, typed R); fades as K is copied right
  sendMix: {},           // 'A>N': weight (asked for A, sent N); fades as A is sent right
  rushLen: 2,            // WORD RUSH word length ladder
  rushRecent: [],        // WORD RUSH words from recent runs, oldest first
  free: { letters: [], mode: 'listen', charWpm: 0 }, // FREE RUN setup; empty letters = all unlocked, 0 wpm = his own
  freeKeys: [],          // FREE KEY: last 10 pieces { at, text }
  ladder: { rung: 0, clean: 0, poor: 0 }, // QSO LADDER rung and its streaks
  drops: {},             // DEAD DROP: { 'YYYY-MM-DD': { pct, score, plays } }
  settings: {
    charWpm: 20, tone: 600, keyerWpm: 16, modeB: true, swap: false,
    cwVol: 0.8, sfxVol: 0.7, musicVol: 0.45, rainVol: 0.5, crt: true, fps: BUILD.android ? 30 : 60, // phones draw at 30 to save battery
    call: BUILD.call,      // the player's callsign, sent in RELAY and CONTACT
  },
  updated: 0,
};

function merge(base, over) {
  const out = structuredClone(base);
  for (const [k, v] of Object.entries(over || {})) {
    out[k] = v && typeof v === 'object' && !Array.isArray(v) && base[k] && typeof base[k] === 'object' && !Array.isArray(base[k])
      ? { ...base[k], ...v } : v;
  }
  return out;
}

// Deep equality that ignores key order (the server returns keys sorted).
// Numbers may come back a last digit off if the server's JSON parser rounds
// (the desktop build's may); that is the same value, not a failed save.
function same(a, b) {
  if (a === b) return true;
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) <= 1e-12 * Math.max(1, Math.abs(a), Math.abs(b));
  if (typeof a !== 'object' || typeof b !== 'object' || !a || !b || Array.isArray(a) !== Array.isArray(b)) return false;
  const ka = Object.keys(a), kb = Object.keys(b);
  return ka.length === kb.length && ka.every((k) => same(a[k], b[k]));
}

// The practice day. The Pi deploy pins Central so the 19:00 nudge agrees with
// every device; the desktop build uses the player's own clock.
export function localDay(d = new Date()) {
  return new Intl.DateTimeFormat('en-CA', BUILD.desktop ? {} : { timeZone: 'America/Chicago' }).format(d);
}

export function myCall(settings) {
  return settings.call || 'NOCALL';
}

export class Store {
  constructor() {
    this.p = structuredClone(DEFAULTS);
    this.rev = 0;
    this.sync = 'loading'; // ok | saving | retrying | offline | error
    this.failSince = 0;    // first failed save in the current run of failures
    this.syncMsg = '';
    this.saveTimer = null;
  }

  async load() {
    let cached = null;
    try { cached = JSON.parse(localStorage.getItem(CACHE) || 'null'); } catch { /* storage blocked */ }
    if (BUILD.local) {
      this.p = merge(DEFAULTS, cached?.data || {});
      this.sync = 'ok';
      // Ask the browser not to clear this site's storage on its own.
      navigator.storage?.persist?.().catch(() => {});
      return;
    }
    try {
      const r = await fetch('api/progress', { cache: 'no-store' });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      const j = await r.json();
      this.rev = j.rev;
      // Prefer whichever copy has more progress (a device may have played offline).
      const server = j.data;
      const local = cached?.data;
      const pick = (local && (!server || (local.xp || 0) > (server.xp || 0))) ? local : server;
      this.p = merge(DEFAULTS, pick || {});
      this.sync = 'ok';
      if (pick === local && local) this.save(true);
    } catch (e) {
      this.p = merge(DEFAULTS, cached?.data || {});
      this.rev = cached?.rev || 0;
      this.sync = 'offline';
      this.syncMsg = 'Progress server unreachable: playing from this browser\'s copy';
    }
    this.flushSessions();
  }

  cache() {
    try { localStorage.setItem(CACHE, JSON.stringify({ rev: this.rev, data: this.p })); } catch { /* storage blocked */ }
  }

  save(now = false) {
    this.p.updated = Date.now();
    this.p.weak = this.weakLetters(4);
    this.cache();
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.push(), now ? 0 : 600);
  }

  async push(retry = true) {
    if (BUILD.local) { this.pushLocal(); return; }
    // One write in flight at a time; a save during it queues one more.
    if (this.pushing) { this.dirty = true; return; }
    this.pushing = true;
    try { await this.pushOnce(retry); } finally { this.pushing = false; }
    if (this.dirty) { this.dirty = false; this.push(); }
  }

  async pushOnce(retry) {
    this.sync = 'saving';
    try {
      // Snapshot what goes out: play keeps changing this.p while the request
      // is in flight, so the read-back is checked against what was sent.
      const body = JSON.stringify({ base_rev: this.rev, data: this.p });
      const sent = JSON.parse(body).data;
      const r = await fetch('api/progress', {
        method: 'PUT', headers: { 'content-type': 'application/json' }, body,
      });
      const j = await r.json();
      if (r.status === 409 && retry) {
        // Another device saved first: keep the copy with more progress.
        this.rev = j.rev;
        if ((j.data?.xp || 0) > (this.p.xp || 0)) { this.p = merge(DEFAULTS, j.data); this.cache(); this.sync = 'ok'; return; }
        return this.pushOnce(false);
      }
      if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`);
      // The server read its write back; confirm it matches what we sent.
      if (!same(j.data, sent)) throw new Error('saved copy differs');
      this.rev = j.rev;
      this.cache();
      this.sync = 'ok';
      this.syncMsg = '';
      this.failSince = 0;
    } catch (e) {
      // A blip (Pi busy, Wi-Fi waking up) retries quietly. It only turns red
      // when saves have kept failing for a minute; the browser copy is kept either way.
      this.failSince ||= Date.now();
      const long = Date.now() - this.failSince > 60000;
      this.sync = long ? 'error' : 'retrying';
      this.syncMsg = `NOT SAVED TO ${BUILD.desktop ? 'DISK' : 'THE PI'} YET (${e.message}). Your progress is safe in this browser and will keep retrying.`;
      clearTimeout(this.saveTimer);
      this.saveTimer = setTimeout(() => this.push(), long ? 15000 : 4000);
    }
  }

  /** BUILD.local: write the progress to this browser and read it back. */
  pushLocal() {
    try {
      const text = JSON.stringify({ rev: this.rev, data: this.p });
      localStorage.setItem(CACHE, text);
      if (localStorage.getItem(CACHE) !== text) throw new Error('read-back differs');
      this.sync = 'ok';
      this.syncMsg = '';
      this.failSince = 0;
    } catch (e) {
      this.sync = 'error';
      this.syncMsg = `NOT SAVED: this browser is blocking storage (${e.message}). Use SAVE BACKUP in SETUP.`;
    }
  }

  async logSession(s) {
    const row = { day: localDay(), ...s };
    if (BUILD.local) {
      const log = readLog();
      log.push({ id: (log.at(-1)?.id || 0) + 1, ts_ms: Date.now(), ...row });
      try { localStorage.setItem(LOG, JSON.stringify(log.slice(-LOG_MAX))); } catch { /* storage blocked: shown by pushLocal */ }
      return;
    }
    let q = [];
    try { q = JSON.parse(localStorage.getItem(QUEUE) || '[]'); } catch { /* storage blocked */ }
    q.push(row);
    try { localStorage.setItem(QUEUE, JSON.stringify(q)); } catch { /* storage blocked */ }
    await this.flushSessions();
  }

  async flushSessions() {
    if (BUILD.local) return;
    let q = [];
    try { q = JSON.parse(localStorage.getItem(QUEUE) || '[]'); } catch { return; }
    while (q.length) {
      try {
        const r = await fetch('api/session', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(q[0]) });
        if (!r.ok) throw new Error(`HTTP ${r.status}`);
        q.shift();
        localStorage.setItem(QUEUE, JSON.stringify(q));
      } catch {
        // Queued in this browser; try again shortly.
        if (this.sync === 'ok') this.sync = 'retrying';
        this.syncMsg = `${q.length} mission log${q.length === 1 ? '' : 's'} waiting to be saved`;
        clearTimeout(this.sessionTimer);
        this.sessionTimer = setTimeout(() => this.flushSessions().then(() => { if (this.sync === 'retrying' && !this.failSince) this.sync = 'ok'; }), 5000);
        return;
      }
    }
  }

  /** Recent missions, oldest first (COACH trends). */
  async sessions() {
    if (BUILD.local) return readLog().slice(-300);
    try {
      const r = await fetch('api/session?limit=300', { cache: 'no-store' });
      return r.ok ? (await r.json()).sessions : [];
    } catch { return []; }
  }

  async summary() {
    if (BUILD.local) return this.localSummary(localDay());
    try {
      const r = await fetch(`api/summary?day=${localDay()}`, { cache: 'no-store' });
      return r.ok ? await r.json() : null;
    } catch { return null; }
  }

  /** The Pi's /api/summary, worked out from this browser's mission log. */
  localSummary(day) {
    const log = readLog();
    const days = [...new Set(log.map((r) => r.day).filter((d) => d <= day))].sort().reverse();
    const today = days[0] === day;
    let streak = 0, want = today ? day : prevDay(day);
    for (const d of days) {
      if (d === want) { streak++; want = prevDay(d); } else if (d > want) continue; else break;
    }
    const todays = log.filter((r) => r.day === day);
    const secs = todays.reduce((a, r) => a + (r.seconds || 0), 0);
    return {
      day, practiced_today: today, missions_today: todays.length,
      minutes_today: Math.round(secs / 60 * 10) / 10, streak, last_day: days[0] ?? null,
      unlocked: this.p.unlocked, weak: this.p.weak,
    };
  }

  /** Everything this browser holds, as a backup file's contents. */
  backup() {
    return { app: 'night-copy', format: 1, saved: new Date().toISOString(), progress: structuredClone(this.p), log: readLog() };
  }

  /** Load a backup file's contents. Returns an error string, or '' on success. */
  restore(b) {
    if (!b || b.app !== 'night-copy' || !b.progress || typeof b.progress !== 'object') return 'NOT A NIGHT COPY BACKUP';
    this.p = merge(DEFAULTS, b.progress);
    try { localStorage.setItem(LOG, JSON.stringify(Array.isArray(b.log) ? b.log.slice(-LOG_MAX) : [])); } catch { /* shown by pushLocal */ }
    this.pushLocal();
    return this.sync === 'ok' ? '' : 'THIS BROWSER BLOCKED THE SAVE';
  }

  // ---- stats ---------------------------------------------------------------

  record(ch, correct, latMs) {
    const s = this.p.stats[ch] || { acc: 0, lat: 0, seen: 0, ok: 0 };
    const a = s.seen < 5 ? 0.35 : 0.15;
    s.acc = s.seen === 0 ? (correct ? 1 : 0) : s.acc * (1 - a) + (correct ? a : 0);
    if (correct && latMs != null) s.lat = s.lat ? s.lat * 0.8 + latMs * 0.2 : latMs;
    s.seen++;
    if (correct) s.ok++;
    this.p.stats[ch] = s;
    // Copying a letter right fades the mix-ups recorded for it.
    if (correct) {
      for (const k of Object.keys(this.p.confusions || {})) {
        if (k[0] === ch && k[1] === '>') {
          this.p.confusions[k] *= 0.85;
          if (this.p.confusions[k] < 0.3) delete this.p.confusions[k];
        }
      }
    }
  }

  /** A miss where a different letter was typed: remember the mix-up. */
  recordConfusion(heard, typed) {
    if (!typed || typed === heard) return;
    const k = `${heard}>${typed}`;
    this.p.confusions[k] = (this.p.confusions[k] || 0) + 1;
  }

  /** Top mix-up pairs, both directions combined: [{ a, b, w }]. */
  topPairs(n = 3) {
    const pairs = {};
    for (const [k, w] of Object.entries(this.p.confusions || {})) {
      const [h, t] = k.split('>');
      const [a, b] = [h, t].sort();
      const key = a + b;
      (pairs[key] ||= { a, b, w: 0 }).w += w;
    }
    return Object.values(pairs).filter((x) => x.w >= 1).sort((x, y) => y.w - x.w).slice(0, n);
  }

  recordSend(ch, ok) {
    const s = this.p.sendStats[ch] || { ok: 0, n: 0 };
    s.n++; if (ok) s.ok++;
    this.p.sendStats[ch] = s;
    if (ok) {
      for (const k of Object.keys(this.p.sendMix || {})) {
        if (k[0] === ch && k[1] === '>') {
          this.p.sendMix[k] *= 0.85;
          if (this.p.sendMix[k] < 0.3) delete this.p.sendMix[k];
        }
      }
    }
  }

  /** A send where Vera copied a different letter than the one asked for. */
  recordSendMix(want, got) {
    if (!want || !got || want === got) return;
    const m = (this.p.sendMix ||= {});
    m[`${want}>${got}`] = (m[`${want}>${got}`] || 0) + 1;
  }

  /** Strongest send mix-ups, e.g. [{ want: 'A', got: 'N', w: 2 }]. */
  topSendMix(n = 3) {
    return Object.entries(this.p.sendMix || {})
      .map(([k, w]) => ({ want: k[0], got: k[2], w }))
      .filter((x) => x.w >= 1).sort((a, b) => b.w - a.w).slice(0, n);
  }

  /** Send accuracy per letter (0..1), 0.5 when never sent. */
  sendAcc(ch) {
    const s = this.p.sendStats[ch];
    return s && s.n ? s.ok / s.n : 0.5;
  }

  weakLetters(n, koch) {
    const st = this.p.stats;
    return Object.entries(st)
      .filter(([, s]) => s.seen >= 3)
      .sort((a, b) => (a[1].acc - b[1].acc) || (b[1].lat - a[1].lat))
      .slice(0, n)
      .map(([c]) => c);
  }
}
