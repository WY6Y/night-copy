// Mission results: applies progression (Koch unlocks, Farnsworth speed,
// chapter clears), logs the session to the Pi, and continues the run.

import { C, FONT } from '../gfx.js';
import { backdrop } from './common.js';
import { CHAPTERS } from '../content.js';
import { launch } from './hub.js';

const UNLOCK_ACC = 0.9;
const UNLOCK_MIN = 30;

export class Results {
  constructor(game, r) {
    this.game = game;
    this.r = r;
    this.t = 0;
    this.notes = [];
    this.apply();
  }

  apply() {
    const game = this.game, store = game.store, p = store.p, r = this.r;
    const acc = r.total ? r.correct / r.total : 0;
    this.acc = acc;
    const receive = r.mission === 'intercept' || r.mission === 'rush' || r.mission === 'faux';
    if (r.total > 0) {
      p.xp += Math.round((r.score || r.correct * 50) / 10);
      p.best[r.mission] = Math.max(p.best[r.mission] || 0, r.score || 0);
    }
    if (!r.aborted && r.mission === 'intercept' && r.total >= UNLOCK_MIN) {
      const cap = CHAPTERS[p.chapter]?.letters ?? 41;
      if (acc >= UNLOCK_ACC) {
        if (p.unlocked < cap) {
          p.unlocked++;
          const ch = game.core.koch[p.unlocked - 1];
          this.notes.push([`NEW SIGNAL UNLOCKED: ${ch}`, C.amber]);
          this.unlockedNew = ch;
          if (p.unlocked >= cap) this.notes.push(['CHAPTER LETTERS COMPLETE. FAUX IS WAITING.', C.red]);
        } else {
          this.notes.push(['FAUX IS WAITING. BEAT HIM TO OPEN THE NEXT CHAPTER.', C.red]);
        }
      } else {
        this.notes.push([`${Math.round(UNLOCK_ACC * 100)}% UNLOCKS THE NEXT LETTER. YOU HIT ${Math.round(acc * 100)}%.`, C.cyan]);
      }
    }
    if (!r.aborted && receive && r.total >= 10) {
      const max = p.settings.charWpm;
      if (acc >= 0.9 && (r.avgLat || 0) < 900 && p.effWpm < max) {
        p.effWpm++;
        this.notes.push([`EFFECTIVE SPEED UP: ${p.effWpm} WPM`, C.green]);
      } else if (acc < 0.7 && p.effWpm > 5) {
        p.effWpm--;
        this.notes.push([`EFFECTIVE SPEED EASED TO ${p.effWpm} WPM`, C.amber]);
      }
    }
    if (!r.aborted && ['relay', 'rush', 'contact', 'blind', 'echo', 'pileup', 'headcopy', 'ladder', 'scope', 'quickdraw', 'drop'].includes(r.mission)) {
      const cap = CHAPTERS[p.chapter]?.letters ?? 41;
      const next = game.core.koch[p.unlocked];
      if (p.unlocked < cap && next) this.notes.push([`NEXT LETTER (${next}) UNLOCKS IN INTERCEPT AT 90%`, C.cyan]);
      else if (CHAPTERS[p.chapter]) this.notes.push(['BEAT FAUX TO OPEN THE NEXT CHAPTER', C.red]);
    }
    if (!r.aborted && r.overdrive) {
      // A clean sweep of at least two overdrive words earns the faster speed.
      const od = r.overdrive;
      if (od.n >= 2 && od.ok === od.n && p.effWpm < p.settings.charWpm && !this.notes.some(([n]) => n.startsWith('EFFECTIVE SPEED UP'))) {
        p.effWpm++;
        this.notes.push([`OVERDRIVE CLEAN ${od.ok}/${od.n}: EFFECTIVE SPEED UP TO ${p.effWpm} WPM`, C.cyan]);
      } else {
        this.notes.push([`OVERDRIVE ${od.ok}/${od.n}${od.n < 2 ? '' : od.ok === od.n ? '' : '. SWEEP THEM ALL TO SPEED UP'}`, C.cyan]);
      }
    }
    if (r.rushLen) this.notes.push([`WORD LENGTH: ${r.rushLen} LETTERS`, C.amber]);
    if (!r.aborted && r.mission === 'drill') {
      const left = store.topPairs(3);
      this.notes.push([left.length ? `MIX-UPS LEFT: ${left.map((x) => `${x.a}/${x.b}`).join('  ')}` : 'NO MIX-UPS LEFT. CLEAN EARS.', left.length ? C.amber : C.green]);
    }
    if (!r.aborted && r.mission === 'blind') {
      const mix = store.topSendMix(3);
      if (mix.length) this.notes.push([`SEND MIX-UPS: ${mix.map((x) => `${x.want} CAME OUT ${x.got}`).join('  //  ')}`, C.amber]);
    }
    if (r.mission === 'faux' && r.bossWon) {
      p.chapter++;
      this.chapterCleared = p.chapter - 1;
      this.notes.push([`CHAPTER ${p.chapter} CLEARED`, C.amber]);
    }
    if (r.qsls?.length) {
      p.qsl = [...(p.qsl || []), ...r.qsls].slice(-200);
      this.notes.push([`${r.qsls.length} QSL CARD${r.qsls.length === 1 ? '' : 'S'} ADDED TO THE WALL (${p.qsl.length} TOTAL)`, C.cyan]);
    }
    if (r.dropNote) this.notes.push([r.dropNote, C.cyan]);
    if (r.ladderNote) this.notes.push([r.ladderNote, C.amber]);
    if (r.qsl) {
      p.qsl = [...(p.qsl || []), r.qsl].slice(-200);
      this.notes.push([`QSL CARD #${p.qsl.length} ADDED TO THE LOG`, C.cyan]);
    }
    if (r.total > 0 || r.keyed) {
      // spacing: share of clean letter/word gaps (KEYING SCOPE grades rhythm instead).
      const spacing = r.timing != null && r.mission !== 'scope' ? Math.round(r.timing * 1000) / 1000 : undefined;
      store.logSession({
        mission: r.mission, seconds: Math.round(r.seconds || 0), total: r.total, correct: r.correct,
        detail: { score: r.score || 0, avgLat: Math.round(r.avgLat || 0), unlocked: p.unlocked, eff: p.effWpm, aborted: !!r.aborted, spacing, keyed: r.keyed, practice: r.practice },
      });
    }
    store.save(true);

    // Headline
    if (r.headline) this.headline = r.headline;
    else if (r.mission === 'faux') this.headline = r.bossWon ? ['FAUX RELAY BROKEN', C.green] : r.traced ? ['TRACED', C.red] : ['HE GOT AWAY', C.red];
    else if (r.traced) this.headline = ['TRACED', C.red];
    else if (r.aborted) this.headline = ['SIGNAL DROPPED', C.amber];
    else this.headline = ['TRANSMISSION COPIED', C.green];
    game.audio.sfx(this.headline[1] === C.red ? 'lose' : this.unlockedNew || r.bossWon ? 'unlock' : 'win');
    if (this.headline[1] === C.red) game.gfx.glitch(1.2);
  }

  next() {
    const game = this.game;
    const cont = () => {
      const run = game.run;
      if (run && run.i + 1 < run.queue.length) {
        run.i++;
        const keep = run;
        launch(game, run.queue[run.i]);
        game.run = keep;
      } else {
        game.go('hub');
      }
    };
    if (this.chapterCleared != null) {
      const ci = this.chapterCleared;
      game.go('story', {
        chapter: ci, part: 'outro',
        then: () => (CHAPTERS[ci + 1] ? game.go('story', { chapter: ci + 1, part: 'intro', then: cont }) : game.go('finale', { then: () => game.go('hub') })),
      });
    } else cont();
  }

  onKey(e, down) {
    if (down && this.t > 0.8 && (e.key === 'Enter' || e.key === ' ')) { this.next(); return true; }
    if (down && e.key === 'Escape') { this.game.go('hub'); return true; }
    return false;
  }

  update(dt) { this.t += dt; }

  draw(g) {
    const game = this.game, r = this.r;
    backdrop(game, r.mission === 'faux' ? 'bg-faux' : 'bg-shack-hub', { dark: 0.7, rainAlpha: 0.3 });
    const [h, hc] = this.headline;
    const cx = g.W / 2;
    g.text(h, cx, 92, { size: g.portrait ? 64 : 86, color: hc, align: 'center', glow: 30, spacing: 6 });
    const k = Math.min(1, this.t / 1.2);
    const lines = [];
    if (r.keyed) lines.push(['LETTERS KEYED', String(Math.round(r.keyed * k)), C.green]);
    if (r.total) lines.push(['COPIED', `${Math.round(r.correct * k)} / ${r.total}`, C.green]);
    if (r.total) lines.push(['ACCURACY', `${Math.round(this.acc * 100 * k)}%`, this.acc >= 0.9 ? C.green : this.acc >= 0.7 ? C.amber : C.red]);
    if (r.avgLat) lines.push(['AVG RESPONSE', `${Math.round(r.avgLat)} MS`, C.cyan]);
    if (r.score) lines.push(['SCORE', String(Math.round(r.score * k)), C.amber]);
    if (r.maxCombo) lines.push(['BEST COMBO', `x${r.maxCombo}`, C.cyan]);
    if (r.timing) lines.push(['CLEAN SPACING', `${Math.round(r.timing * 100)}%`, r.timing >= 0.8 ? C.green : C.amber]);
    const pw = Math.min(560, g.W - 40);
    // Fit everything above the buttons: shrink the chips, then the stat rows.
    const by = {};
    for (const x of r.perChar || []) { (by[x.ch] ||= { n: 0, ok: 0 }); by[x.ch].n++; if (x.ok) by[x.ch].ok++; }
    const chars = Object.keys(by).sort((a, b) => game.core.koch.indexOf(a) - game.core.koch.indexOf(b));
    // Buttons sit at most at H-160 (landscape) or H-280 (portrait, stacked), clear of the status bar.
    const gap = 6, room = g.H - 176 - (g.portrait ? 280 : 160);
    const chipH = (s) => (chars.length ? Math.ceil(chars.length / Math.max(1, Math.floor((g.W - 40) / (s + gap)))) * (s + gap + 14) + 20 : 0);
    const fixedH = 10 + this.notes.length * 36;
    let s = 46;
    while (s > 28 && lines.length * 40 + 24 + fixedH + chipH(s) > room) s -= 2;
    const pitch = lines.length * 40 + 24 + fixedH + chipH(s) > room ? 32 : 40;
    let y = 160;
    g.panel(cx - pw / 2, y, pw, lines.length * pitch + 24, { color: C.greenDim, fillAlpha: 0.85 });
    y += 32;
    for (const [l, v, col] of lines) {
      g.text(l, cx - pw / 2 + 24, y, { size: 18, font: FONT.ui, color: C.grey, glow: 0 });
      g.text(v, cx + pw / 2 - 24, y, { size: pitch === 40 ? 32 : 28, color: col, align: 'right' });
      y += pitch;
    }
    y += 10;
    // Per-character chips.
    if (chars.length) {
      const per = Math.max(1, Math.floor((g.W - 40) / (s + gap)));
      const rows = Math.ceil(chars.length / per);
      chars.forEach((ch, i) => {
        const row = Math.floor(i / per), inRow = Math.min(per, chars.length - row * per);
        const x = cx - (inRow * (s + gap) - gap) / 2 + (i % per) * (s + gap);
        const yy = y + 10 + row * (s + gap + 14);
        const f = by[ch].ok / by[ch].n;
        const col = f >= 0.9 ? C.green : f >= 0.6 ? C.amber : C.red;
        g.panel(x, yy, s, s, { color: col, fillAlpha: 0.8, glow: 6 });
        g.text(ch, x + s / 2, yy + s / 2, { size: s * 0.65, color: col, align: 'center' });
        g.text(`${by[ch].ok}/${by[ch].n}`, x + s / 2, yy + s + 9, { size: 11, font: FONT.ui, color: C.grey, align: 'center', glow: 0 });
      });
      y += rows * (s + gap + 14) + 20;
    }
    for (const [n, col] of this.notes) {
      const pulse = 0.8 + 0.2 * Math.sin(this.t * 6);
      g.text(n, cx, y + 8, { size: 26, color: col, align: 'center', alpha: pulse, spacing: 2 });
      y += 36;
    }
    const run = game.run;
    const more = run && run.i + 1 < run.queue.length;
    const label = this.chapterCleared != null ? 'CONTINUE STORY' : more ? `NEXT: ${run.queue[run.i + 1].toUpperCase()}` : 'BACK TO THE SHACK';
    if (this.t <= 0.8) return;
    // Thumb-sized: stacked in portrait, side by side in landscape where height is short.
    const again = 'RUN THIS MISSION AGAIN';
    let next, rerun;
    if (g.portrait) {
      const bw = g.W - 80, byy = Math.min(g.H - 280, Math.max(y + 16, g.H - 300));
      next = game.button('next', cx - bw / 2, byy, bw, 100, label, { size: 44, color: C.amber });
      rerun = game.button('again', cx - bw / 2, byy + 114, bw, 80, again, { size: 32, color: C.cyan });
    } else {
      const bw = 440, byy = Math.min(g.H - 160, Math.max(y + 16, g.H - 190));
      next = game.button('next', cx - bw - 10, byy, bw, 88, label, { size: 40, color: C.amber });
      rerun = game.button('again', cx + 10, byy, bw, 88, again, { size: 32, color: C.cyan });
    }
    if (next) this.next();
    if (rerun) launch(game, r.mission);
  }
}
