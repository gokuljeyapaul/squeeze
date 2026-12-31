// Every job teaches one habit of good driving. Someone who drives that way passes; someone who does not, does not.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore, Sim, V, H, STEER, RAD, MOVER, VEHICLES } from '../web/js/core.js';
import { JOBS, LOADS, planShift, Shift } from '../web/js/shift.js';
import { COPY } from '../web/js/copy.js';
import { Autopilot } from './autopilot.mjs';

const core = await loadCore(), DT = 1 / 120, only = process.env.JOB;
// `habit` changes what the careful test driver does with the pedals and the wheel.
function shiftWith(plan, habit = c => c, secs = 900) {
  const shift = new Shift(plan), w = shift.world, sim = new Sim(core, w.vehicle, w), pilot = new Autopilot(shift), heard = []; sim.place(shift.start); let hits = 0;
  for (let i = 0; i < secs / DT && !shift.done; i++) { const c = habit(pilot.drive(sim), sim, shift, pilot); shift.before(sim); const hit = sim.step(...c, DT); shift.after(sim, DT); heard.push(...shift.events.splice(0).filter(e => e.startsWith('lesson'))); if (hit > 0) { if (++hits > 3) break; sim.place(shift.crash(sim)); } }
  sim.free(); return { shift, lesson: shift.lesson, heard, hits };
}
const limp = top => ([st, th, br], sim) => [st, sim.s[V] > top ? 0 : th, sim.s[V] > top + 0.5 ? Math.max(br, 0.35) : br];
const GOOD = { taxi: c => c, lorry: limp(7), commuter: ([st, th, br], sim, shift, p) => { const v = sim.s[V], short = p.why.gap < 58 && p.why.gap < v * 2.3 + 1; return [st, short ? 0 : th, short && p.why.gap < v * 1.9 ? Math.max(br, 0.3) : br]; }, courier: c => c, bus: ([st, th, br]) => [st, Math.min(th, 0.55), br], ambulance: limp(9), haul: c => c, transporter: (c, sim, shift) => { if (Math.abs(sim.s[V]) < 0.1) shift.lesson.glance(1); return c; } };
// The same driver with one bad habit.
const BAD = {
  taxi: ([st, th, br], sim, shift) => shift.away < 16 && sim.s[V] > 1 ? (Math.abs(sim.s[V]) ** 2 / 2 / 6.4 + 0.4 > shift.left - 1.5 ? [st, 0, 1] : [st, sim.s[V] < 7 ? 0.7 : 0, 0]) : [st, th, br],
  bus: ([st, th, br]) => [st, th > 0.05 ? 1 : th, br],
  transporter: c => c,
};
if (!only) {
  test('every job has its own lesson, said in plain words before, during and after', () => {
    const kinds = new Set(); for (const j of Object.keys(JOBS)) { const l = COPY.lesson[j]; for (const k of ['name', 'how', 'cue', 'good', 'bad']) assert.ok(l?.[k]?.length > 5, `${j}: ${k}`); assert.ok(l.cue.length < 64 && l.bad.length < 64, j); kinds.add(new Shift(planShift(j, 1)).lesson.kind); }
    assert.equal(kinds.size, Object.keys(JOBS).length);
  });
  test('long haul: a low loader longer than the lorry, with a different heavy machine on it each time, up and down the mountain', () => {
    const v = VEHICLES.haul, long = q => q.front + q.tow.axle + q.tow.tail - q.tow.hitch; assert.ok(long(v) > long(VEHICLES.lorry) + 1); const plans = Array.from({ length: 20 }, (_, i) => planShift('haul', i + 1));
    assert.ok(LOADS.length >= 5); assert.equal(new Set(plans.map(p => p.load)).size, LOADS.length); assert.equal(new Set(plans.map(p => p.down)).size, 2); for (const l of LOADS) assert.ok(COPY.load[l]);
  });
  test('two seconds back passes, sitting on the bumper does not', () => {
    const follow = gap => { const shift = new Shift({ ...planShift('commuter', 1), busy: 1 }), w = shift.world, sim = new Sim(core, w.vehicle, w); sim.place(shift.start); const m = sim.movers, k = [...Array(sim.nMover).keys()].find(i => !m[i * MOVER + 10] && !m[i * MOVER + 8]), q = m[k * MOVER + 7] * 6; for (let i = 0; i < 12 / DT; i++) { const o = sim.obs, s = sim.s; for (let j = sim.nObs - sim.nMover; j < sim.nObs; j++) if (j * 6 !== q) o[j * 6] = 9999; s[V] = 10; const d = w.vehicle.front + o[q + 3] + gap * 10; o[q] = s[0] - Math.sin(s[H]) * d; o[q + 1] = s[1] - Math.cos(s[H]) * d; o[q + 4] = s[H]; shift.lesson.watch(sim, DT); } sim.free(); return shift.lesson; };
    const far = follow(2.4), near = follow(0.8); assert.ok(far.total >= 3 && far.passed, `${far.good}/${far.total}`); assert.ok(near.total >= 3 && !near.passed, `${near.good}/${near.total}`);
  });
  test('stopping close and straight passes, stopping skewed or far out does not; so does rushing past stopped cars', () => {
    const l = new Shift(planShift('courier', 1)).lesson; l.stopped({ side: 0.2, turn: 0.03 }); assert.ok(l.passed); l.stopped({ side: 1.2, turn: 0.03 }); l.stopped({ side: 0.1, turn: 0.3 }); assert.ok(!l.passed); assert.equal(l.total, 3);
  });
  test('bends: slow before the hairpin passes, fast into it does not', () => {
    const enter = v => { const shift = new Shift(planShift('lorry', 1)), sim = new Sim(core, shift.world.vehicle, shift.world); sim.place(shift.start); for (; shift.at < shift.route.length - 5; shift.at += v * DT) { sim.s[V] = v; shift.lesson.watch(sim, DT); } sim.free(); return shift.lesson; };
    const slow = enter(6), fast = enter(12); assert.ok(slow.total >= 4 && slow.passed); assert.ok(fast.total >= 4 && !fast.passed);
  });
}
for (const job of Object.keys(JOBS)) if (!only || only === job) test(`${job}: the lesson can be passed on a real shift`, t => {
  const { shift, lesson, heard, hits } = shiftWith(planShift(job, { taxi: 2, ambulance: 1 }[job] ?? 1), GOOD[job]); t.diagnostic(`${job}: ${lesson.good}/${lesson.total}, ${hits} hits`); assert.ok(shift.done); assert.ok(lesson.total > 0 && lesson.passed, `${lesson.good} of ${lesson.total}`); assert.ok(heard.includes('lesson:cue') && heard.includes('lesson:good'));
});
for (const job of Object.keys(BAD)) if (!only || only === job) test(`${job}: a rough driver does not pass it`, t => { const { lesson, heard } = shiftWith({ ...planShift(job, 2), weather: 'clear' }, BAD[job]); t.diagnostic(`${job}: ${lesson.good}/${lesson.total}`); assert.ok(lesson.total > 0 && !lesson.passed, `${lesson.good} of ${lesson.total}`); assert.ok(heard.includes('lesson:bad')); });
