// Working days. A story pack (web/packs/*.json, listed under `stories`) is a list of days; a day is one job in
// several drives that follow on from each other. This keeps your place, and what one drive leaves for the next.
import { JOBS, jobOf } from './shift.js';
import { SCHOOL } from './school.js';
import { LICENCE } from './law.js';

export const REPAIR = 35, SCARS = 12, SPARE = 4;   // cost of a dent, dents worth showing, points a drive never starts below

const fresh = day => ({ day, leg: 0, points: LICENCE, late: 0, dents: 0, scars: [], pay: 0, fines: 0, marks: [0, 0, 0] });

// One drive of a day as a shift. `carry` is what the earlier drives left behind.
export function legPlan(day, i, carry = null) {
  const l = day.legs[i], j = jobOf(day.job), twist = l.twist ?? 'none', seed = day.seed ?? 1;
  return { job: day.job, seed, map: l.map, weather: l.weather, twist, start: l.from, stops: [...l.stops], down: !!l.down, vehicle: j.vehicle, port: !!l.port, load: l.load ?? null, dropped: l.dropped ?? 0, big: !!j.big,
    busy: (j.busy ?? 1) * (twist === 'jam' ? 1.45 : 1), works: twist === 'works' && !j.big ? 3 : 0, cows: twist === 'cows', story: 0, leg: l, n: i, day, carry };
}

export class Story {
  constructor(packs, save) { this.days = packs.flatMap(p => p.days.map(d => ({ ...d, id: `${p.id}/${d.id}`, pack: p.name }))); this.save = save; save.story ??= {}; save.days ??= {}; }
  // Where you are in a job: the day under way, or the first one you have not done.
  at(job) {
    const mine = this.days.filter(d => d.job === job), was = this.save.story[job], on = was && mine.find(d => d.id === was.day && was.leg < d.legs.length); if (on) return { ...fresh(on.id), ...was, day: on };
    const day = mine.find(d => !this.save.days[d.id]); return day ? { ...fresh(day.id), day } : null;
  }
  plan(job) { const a = this.at(job); return a && legPlan(a.day, a.leg, a); }
  // Every day of this job is behind you, until the next pack comes out.
  done(job) { return this.days.some(d => d.job === job) && !this.at(job); }
  again(job) { const day = this.days.findLast(d => d.job === job); if (day) this.save.story[job] = fresh(day.id); return this.plan(job); }
  // The job to go on with: one whose day is under way, else the next with a day to do.
  open(after = '') { const jobs = Object.keys(JOBS), k = jobs.indexOf(after) + 1, ring = [...jobs.slice(k), ...jobs.slice(0, k)], lead = SCHOOL[after]?.leads; if (lead && this.at(lead)) return lead; return [...ring, ...Object.keys(SCHOOL)].find(j => this.save.story[j]?.leg > 0 && this.at(j)) ?? ring.find(j => this.at(j)) ?? null; }
  // A test you did not pass is there again next time, and somebody counts.
  sit(shift) {
    const { job, day, n } = shift.plan, s = this.save, a = this.at(job), tries = (a.tries ?? 0) + 1; if (!shift.exam.passed) { s.story[job] = { ...a, day: day.id, leg: n, points: LICENCE, late: 0, scars: [], tries }; return { last: false, retake: true, tries }; }
    return { tries, faults: shift.exam.small };
  }
  // Write down a finished drive. `scars` are the dents to show on the next one.
  finish(shift, scars = []) {
    const { job, day, n } = shift.plan, s = this.save, a = { ...this.at(job) }, { marks, pay, fines } = shift.result(); this.was = JSON.stringify([s.story, s.days, s.earned ?? 0]); const pass = shift.exam && this.sit(shift); if (pass?.retake) return pass; if (pass) s.passed = { ...s.passed, [job]: pass };
    const now = { day: day.id, leg: n + 1, points: Math.max(SPARE, shift.points), late: Math.max(0, Math.round(shift.time - shift.limit)), dents: a.dents + shift.dents, scars: scars.slice(-SCARS), pay: a.pay + pay, fines: a.fines + fines, marks: a.marks.map((k, i) => k + (marks[i] ? 1 : 0)) }, last = n + 1 >= day.legs.length;
    if (!last) { s.story[job] = now; return { last, next: day.legs[n + 1], pass }; }
    const repairs = Math.round(now.dents * REPAIR * (shift.plan.kit?.repair ?? 1)), got = now.marks.reduce((x, y) => x + y, 0), kept = Math.max(0, now.pay - repairs); delete s.story[job]; s.days[day.id] = Math.max(got, s.days[day.id] ?? 0); s.earned = (s.earned ?? 0) + kept;
    return { last, day: { pay: now.pay, repairs, kept, marks: now.marks, got, of: day.legs.length * 3, legs: day.legs.length } };
  }
  // A job's week, from its last Monday to this day, whichever packs they came in: marks won, out of all there were.
  week(day) { const mine = this.days.filter(d => d.job === day.job), end = mine.findIndex(d => d.id === day.id), l = mine.slice(Math.max(0, mine.slice(0, end + 1).findLastIndex(d => d.on === 'Monday')), end + 1), got = l.map(d => this.save.days[d.id]); return got.some(g => g === undefined) ? null : { got: got.reduce((a, b) => a + b, 0), of: l.reduce((n, d) => n + d.legs.length * 3, 0) }; }
  // Take back the last finished drive, to drive it again.
  undo() { if (!this.was) return; [this.save.story, this.save.days, this.save.earned] = JSON.parse(this.was); this.was = null; }
}
