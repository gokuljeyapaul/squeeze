// One habit of good driving per job, scored from what you really did. Nothing here changes the driving.
import { X, Z, H, V, TRAIL, RAD, MOVER, OBS } from './core.js';
import { project } from './lanes.js';

export const LESSONS = { taxi: 'smooth', lorry: 'bends', commuter: 'gap', courier: 'kerb', bus: 'start', ambulance: 'pass', haul: 'wide', transporter: 'look' };
// What counts as good: m/s², m/s, seconds, metres.
export const MARK = { smooth: 4.2, bends: 28 / 3.6, gap: 1.8, kerb: 0.6, straight: 6 * RAD, start: 3.3, pass: 40 / 3.6, wide: 0.15 };

// Whose lesson each habit is, for the words that go with it.
export const WHOSE = Object.fromEntries(Object.entries(LESSONS).map(([job, kind]) => [kind, job]));

export class Lesson {
  constructor(shift, kind = shift.plan.leg?.teach ?? LESSONS[shift.plan.job]) { this.shift = shift; this.kind = kind; this.of = WHOSE[kind]; this.good = this.total = this.cues = 0; this.t = 0; this.last = -99; this.hard = 0; }
  get passed() { return this.total > 0 && this.good / this.total >= 0.66; }
  score(ok) { this.total++; if (ok) this.good++; this.shift.events.push(ok ? 'lesson:good' : 'lesson:bad'); }
  // Said aloud the first two times it matters, then you are on your own.
  cue(at) { if (this.cues < 2 && this.cued !== at) { this.cued = at; this.cues++; this.shift.events.push('lesson:cue'); } }
  stopped({ side, turn }) { if (this.kind === 'smooth') this.score(this.hard < MARK.smooth); if (this.kind === 'kerb') this.score(Math.abs(side) < MARK.kerb && turn < MARK.straight); this.hard = 0; }
  watch(sim, dt) { this.t += dt; if (!this.shift.dwell) this[this.kind](sim, dt); }

  smooth(sim) { const q = this.shift; if (q.away < 45) this.cue(q.n); this.hard = q.away < 32 && !q.side ? Math.max(this.hard, -q.push) : 0; }
  kerb() { if (this.shift.away < 32) this.cue(this.shift.n); }
  // Calls `at` for each hairpin as you reach it.
  hairpins(at) { const q = this.shift; if (this.route !== q.route) { this.route = q.route; this.was = q.at; } for (const t of q.route?.turns ?? []) if (t.hairpin) { if (t.d > q.at && t.d - q.at < 70) this.cue(Math.round(t.d / 20)); if (this.was < t.d && q.at >= t.d) at(t); } this.was = q.at; }
  bends(sim) { this.hairpins(() => this.score(sim.s[V] <= MARK.bends)); }
  // How much road is left beside the trailer's wheels, all the way round.
  wide(sim) {
    const q = this.shift, s = sim.s, t = q.world.vehicle.tow; this.hairpins(() => { this.end = q.at + 62; this.room = 99; }); if (!this.end) return;
    const x = s[X] - Math.sin(s[H]) * t.hitch + Math.sin(s[TRAIL]) * t.axle, z = s[Z] - Math.cos(s[H]) * t.hitch + Math.cos(s[TRAIL]) * t.axle, p = project(q.world.centre, x, z), road = q.world.road[Math.min(q.world.road.length - 1, Math.round(p.d / 2))]; this.room = Math.min(this.room, road.half - p.off - t.halfW);
    if (q.at > this.end) { this.end = 0; this.score(this.room > MARK.wide); }
  }
  // The vehicle in front, in seconds: judged every three seconds that you follow one.
  gap(sim, dt) {
    const s = sim.s, o = sim.obs, v = s[V]; let gap = Infinity; if (v > 4) for (let i = sim.nObs - sim.nMover; i < sim.nObs; i++) { const k = i * OBS, dx = o[k] - s[X], dz = o[k + 1] - s[Z], on = -(dx * Math.sin(s[H]) + dz * Math.cos(s[H])), off = dx * Math.cos(s[H]) - dz * Math.sin(s[H]); if (on > 0 && on < 60 && Math.abs(off) < 1.9 && Math.cos(o[k + 4] - s[H]) > 0.8) gap = Math.min(gap, on - s[11] - o[k + 3]); }
    if (gap / v > 4) { this.held = this.sum = 0; return; } this.cue(0); this.held = (this.held ?? 0) + dt; this.sum = (this.sum ?? 0) + gap / v * dt; if (this.held >= 3) { this.score(this.sum / this.held >= MARK.gap); this.held = this.sum = 0; }
  }
  // Pulling away: the speed you have reached two and a half seconds after standing still.
  start(sim, dt) { const v = Math.abs(sim.s[V]); if (v < 0.1) { if (this.shift.at < 8 || this.off === undefined) this.cue(this.shift.n); this.off = 0; return; } if (this.off === undefined || this.off < 0) return; this.off += dt; if (this.off > 2.5) { this.off = -1; if (v > 1.2) this.score(v < MARK.start); } }
  // Setting off from a stop: did you look over your shoulder, into the traffic, first?
  glance(yaw) { if (yaw > 0.5) this.seen = this.t; }
  look(sim) { const n = this.shift.n, v = Math.abs(sim.s[V]); if (this.left === n) return; if (v < 0.4) return this.cue(n); this.left = n; this.score(this.t - (this.seen ?? -99) < 6); }
  // Going past other vehicles close by: how fast you were as you drew level.
  pass(sim) {
    const s = sim.s, o = sim.obs, m = sim.movers, first = sim.nObs - sim.nMover; this.ahead ??= []; for (let i = first; i < sim.nObs; i++) { if (m[(i - first) * MOVER + 10]) continue; const k = i * OBS, dx = o[k] - s[X], dz = o[k + 1] - s[Z]; if (Math.hypot(dx, dz) > 42) { this.ahead[i] = false; continue; } const on = -(dx * Math.sin(s[H]) + dz * Math.cos(s[H])), off = Math.abs(dx * Math.cos(s[H]) - dz * Math.sin(s[H])); if (on > 6) { this.ahead[i] = true; if (off < 5) this.cue(0); } else if (on < 2 && this.ahead[i]) { this.ahead[i] = false; if (off < 5.2 && s[V] > 2 && this.t - this.last > 2.5) { this.last = this.t; this.score(s[V] <= MARK.pass); } } }
  }
}
