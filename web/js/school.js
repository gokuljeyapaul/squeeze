// The driving school: a course for each kind of licence, the instructor's own brake pedal, and the examiner's sheet.
import { V, OBS, MOVER } from './core.js';
import { Lesson } from './lesson.js';

// Shaped like a job. `exam` is what the examiner looks for, `leads` the job the licence is for.
export const SCHOOL = {
  'learn-car': { vehicle: 'hatch', fuss: 0.8, pace: 3.6, pay: 0, leads: 'commuter', exam: ['smooth', 'gap', 'look', 'kerb'] },
  'learn-bus': { vehicle: 'bus', fuss: 1, pace: 2.5, pay: 0, big: true, busy: 0.7, leads: 'bus', exam: ['start', 'smooth', 'look', 'kerb'] },
  'learn-lorry': { vehicle: 'lorry', fuss: 1, pace: 4.4, pay: 0, leads: 'lorry', exam: ['bends', 'wide', 'look', 'smooth'] },
  'learn-ambulance': { vehicle: 'ambulance', fuss: 0.5, pace: 3.5, pay: 0, siren: true, leads: 'ambulance', exam: ['pass', 'smooth', 'look', 'kerb'] },
};
export const FAULTS = 5;   // small faults you may have and still pass
const SERIOUS = new Set(['crash', 'race', 'side', 'walk']);
// What lies on the dashboard during a test.
export const CLIPBOARD = { parts: [['box', '#7a5432', [0.09, 0.007, 0.12], [0, 0.016, 0], [0.24, 0, 0]], ['box', '#fdfdf8', [0.078, 0.004, 0.1], [0, 0.021, 0.004], [0.24, 0, 0]], ['box', '#aeb4ba', [0.04, 0.01, 0.014], [0, 0.034, -0.046], [0.24, 0, 0]], ['box', '#1c62c4', [0.006, 0.005, 0.08], [0.028, 0.025, 0.006], [0.24, 0.5, 0]]] };

// Every habit at once, watched in silence. It stands in for the one lesson of an ordinary drive.
export class Exam {
  constructor(shift, kinds) {
    this.shift = shift; this.faults = []; this.over = false;
    this.parts = kinds.map(k => { const l = new Lesson(shift, k); l.cue = () => {}; l.score = ok => { l.total++; if (ok) l.good++; else this.note(k); }; return l; });
  }
  note(kind) { const serious = SERIOUS.has(kind); this.faults.push({ kind, serious }); this.shift.events.push('exam:note'); if (kind === 'crash') this.over = true; }
  get small() { return this.faults.filter(f => !f.serious).length; }
  get passed() { return this.shift.done && !this.shift.banned && this.small === this.faults.length && this.small <= FAULTS; }
  watch(sim, dt) { for (const l of this.parts) l.watch(sim, dt); }
  stopped(how) { for (const l of this.parts) l.stopped(how); }
  glance(yaw) { for (const l of this.parts) l.glance(yaw); }
}

// The pedal on the other side. It looks ahead with the same physics you drive on: if braking hard a moment
// from now would still end in a crash, now is the time.
export class Tutor {
  constructor(shift) { this.shift = shift; this.on = false; this.n = this.times = 0; this.wait = 0; }
  mind(sim, c, dt) {
    const v = sim.s[V]; this.wait -= dt; if (this.on) { if (v > 0.15) return [c[0], 0, 1]; this.on = false; this.wait = 1.5; }
    if (v < 1.5 || this.wait > 0 || ++this.n % 6 || !this.danger(sim, c)) return c;
    this.on = true; this.shift.events.push('tutor'); this.shift.lose(8); return [c[0], 0, 1];
  }
  danger(sim, [steer]) {
    const s = sim.s, was = s.slice(), v = was[V], step = 1 / 60; let hit = 0;
    for (let t = 0; t < 4 && hit <= 0 && s[V] > 0.3; t += step) hit = sim.e.omd_step(sim.pS, s.length, sim.pO, sim.nObs * OBS, 0, 0, steer, 0, t < 0.13 ? 0 : 1, step);
    s.set(was); if (hit <= 0) return false;
    // Somebody moving along in front of you at about your speed is not in the way.
    const k = hit - 1 - (sim.nObs - sim.nMover); if (k < 0) return this.shift.world.map !== 'pass'; const q = (hit - 1) * OBS + 4; return !(Math.cos(sim.obs[q] - was[2]) > 0.6 && sim.movers[k * MOVER + 12] > v * 0.6);
  }
}
