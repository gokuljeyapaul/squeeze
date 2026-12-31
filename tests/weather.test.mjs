// Weather you can feel: rain and snow take grip away, wind pushes, and tall vehicles catch more of it.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore, Sim, X, Z, V, VEHICLES } from '../web/js/core.js';
import * as S from '../web/js/shift.js';
import { COPY } from '../web/js/copy.js';
import { Autopilot } from './autopilot.mjs';

const { JOBS, WEATHER, CLIMATE = {}, planShift, Shift } = S, core = await loadCore(), DT = 1 / 120, only = process.env.JOB;
const calm = { ...planShift('taxi', 2), map: 'town', busy: 0, works: 0, cows: false, twist: 'none' };
const on = (vehicle, weather, secs, f) => { const sh = new Shift({ ...calm, weather }), sim = new Sim(core, VEHICLES[vehicle], {}); sh.world = { ...sh.world, vehicle: VEHICLES[vehicle], height: null }; for (let i = 0; i < secs / DT; i++) { sh.time = i * DT; sh.climate?.(sim); f(sim, i * DT); } return sim; };
if (!only) {
  test('sun, rain, snow and wind all turn up, and each has its name and its advice', () => {
    for (const w of ['clear', 'rain', 'snow', 'wind']) { assert.ok(WEATHER.includes(w), `no ${w}`); assert.ok(COPY.weather[w]); assert.ok(CLIMATE[w]); } assert.equal(COPY.weather.clear, 'Sunny'); for (const w of ['rain', 'snow', 'wind', 'storm']) assert.ok(COPY.advice[w]);
    const seen = new Set(Object.keys(JOBS).flatMap(j => Array.from({ length: 40 }, (_, i) => planShift(j, i + 1).weather))); assert.deepEqual([...seen].sort(), [...WEATHER].sort());
  });
  test('stopping takes longer in the rain, and much longer in the snow', () => {
    const stop = w => { let z = 0; const s = on('hatch', w, 14, (sim, t) => { sim.s[X] = 0; if (t < 0.01) sim.s[V] = 13; if (t < 0.01) z = sim.s[Z]; sim.step(0, 0, 1, DT); }), d = z - s.s[Z]; s.free(); return d; };
    const [dry, wet, snow] = ['clear', 'rain', 'snow'].map(stop); assert.ok(wet > dry * 1.15, `${dry.toFixed(1)} m dry, ${wet.toFixed(1)} m wet`); assert.ok(snow > dry * 1.6, `${snow.toFixed(1)} m in snow`);
  });
  test('a gust moves you sideways, a lorry more than a car, and nobody who is standing still', () => {
    const drift = (v, w, go) => { const s = on(v, w, 12, sim => sim.step(0, go, 0, DT)), d = Math.abs(s.s[X]); s.free(); return d; };
    assert.equal(drift('hatch', 'clear', 1), 0); assert.ok(drift('hatch', 'wind', 1) > 0.3); assert.ok(drift('lorry', 'wind', 1) > drift('hatch', 'wind', 1) * 1.5); assert.equal(drift('lorry', 'wind', 0), 0);
  });
}
// The hardest combinations must still be fair to a careful driver.
if (only || !process.env.ONLY_RULES) for (const [job, weather] of [['haul', 'snow'], ['transporter', 'wind'], ['bus', 'snow'], ['lorry', 'wind'], ['taxi', 'snow'], ['courier', 'rain'], ['commuter', 'snow'], ['ambulance', 'wind']]) if (!only || only.split(',').includes(job)) test(`${job} in ${weather}: can be finished on time without a dent`, t => {
  const shift = new Shift({ ...planShift(job, 2), weather }), w = shift.world, sim = new Sim(core, w.vehicle, w), pilot = new Autopilot(shift); sim.place(shift.start); let hits = 0;
  for (let i = 0; i < 900 / DT && !shift.done && !hits; i++) { const c = pilot.drive(sim); shift.before(sim); if (sim.step(...c, DT) > 0) hits++; shift.after(sim, DT); } sim.free();
  t.diagnostic(`${job} in ${weather}: ${shift.time.toFixed(0)} s of ${shift.limit} s, care ${shift.care.toFixed(0)}, ${shift.points} points`); assert.equal(hits, 0); assert.ok(shift.done); assert.ok(shift.time <= shift.limit, `took ${shift.time.toFixed(0)} s of ${shift.limit} s`); assert.equal(shift.points, 12, JSON.stringify(shift.offences)); assert.ok(shift.care >= 70);
});
