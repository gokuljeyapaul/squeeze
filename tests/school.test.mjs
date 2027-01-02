// The driving school: lessons with somebody beside you who can brake, then a test that can be passed, missed and taken again.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCore, Sim, V, MOVER, OBS } from '../web/js/core.js';
import { Shift } from '../web/js/shift.js';
import { LICENCE } from '../web/js/law.js';
import { COPY } from '../web/js/copy.js';
import { Autopilot } from './autopilot.mjs';
const { Story, legPlan } = await import('../web/js/story.js'), { SCHOOL = {}, FAULTS, CLIPBOARD } = await import('../web/js/school.js').catch(() => ({}));

const read = f => JSON.parse(readFileSync(new URL('../web/packs/' + f, import.meta.url))), packs = read('index.json').stories.map(read), days = packs.flatMap(p => p.days);
const core = await loadCore(), DT = 1 / 120, ids = Object.keys(SCHOOL), course = j => days.filter(d => d.job === j), only = process.env.JOB, examOf = j => { const d = course(j).at(-1); return legPlan(d, d.legs.findIndex(l => l.exam)); };
// Somebody who remembers everything they were taught.
const taught = { 'learn-car': 30, 'learn-bus': 30, 'learn-lorry': 7, 'learn-ambulance': 9 };
function good(shift, sim, [st, th, br], pilot) {
  const v = sim.s[V], top = taught[shift.plan.job], short = pilot.why.gap < 58 && pilot.why.gap < v * 2.3 + 1; if (Math.abs(v) < 0.1) shift.lesson.glance(1);
  if (v > top) { th = 0; if (v > top + 0.5) br = Math.max(br, 0.35); } if (short) { th = 0; if (pilot.why.gap < v * 1.9) br = Math.max(br, 0.3); } return [st, shift.plan.big ? Math.min(th, 0.55) : th, br];
}
function run(shift, habit = good, secs = 900) {
  const w = shift.world, sim = new Sim(core, w.vehicle, w), pilot = new Autopilot(shift), seen = []; sim.place(shift.start); let hits = 0;
  for (let i = 0; i < secs / DT && !shift.done && !hits; i++) { const c = shift.mind(sim, habit(shift, sim, pilot.drive(sim), pilot), DT); shift.before(sim); if (sim.step(...c, DT) > 0) { hits++; shift.hit(); } shift.after(sim, DT); seen.push(...shift.events.splice(0)); }
  sim.free(); return { hits, seen };
}
const story = job => { const save = {}, s = new Story(packs, save); for (let n = 0; !s.plan(job).leg.exam && n < 40; n++) { const d = new Shift(s.plan(job)); d.done = true; s.finish(d); } return [s, save]; };

if (!only) {
  test('there is a course for every kind of licence, each ending in a test and a first drive alone', () => {
    assert.ok(ids.length >= 4, `${ids.length} courses`); assert.ok(new Set(ids.map(j => SCHOOL[j].vehicle)).size === ids.length);
    for (const j of ids) { const d = course(j), all = d.flatMap(d => d.legs); assert.ok(d.length >= 3, `${j}: ${d.length} days`); assert.equal(all.filter(l => l.exam).length, 1); assert.ok(all.at(-2).exam && all.at(-1).solo); assert.ok(COPY.job[j]?.name && COPY.job[SCHOOL[j].leads]);
      const learnt = new Set(all.slice(0, all.findIndex(l => l.exam)).map(l => l.teach)); for (const k of SCHOOL[j].exam) assert.ok(learnt.has(k), `${j} examines ${k} and never teaches it`); for (const l of all) assert.ok(l.says?.length > 5); }
  });
  test('the instructor brakes before you hit something; the examiner does not', () => {
    const at = (plan, other) => { const shift = new Shift({ ...plan, busy: 1 }), w = shift.world, sim = new Sim(core, w.vehicle, w); sim.place(shift.start); const q = (sim.nObs - 1) * OBS, o = sim.obs, s = sim.s; s[V] = 9; o[q] = s[0] - Math.sin(s[2]) * 24; o[q + 1] = s[1] - Math.cos(s[2]) * 24; o[q + 4] = s[2]; let hit = 0, n = 0; for (let i = 0; i < 6 / DT && !hit; i++) { for (let k = 0; k < sim.nMover; k++) sim.movers[k * MOVER + 4] = 0; const c = shift.mind(sim, other ?? [0, 0.3, 0], DT); hit = sim.e.omd_step(sim.pS, s.length, sim.pO, sim.nObs * OBS, 0, 0, ...c, DT); n += shift.events.splice(0).includes('tutor'); } sim.free(); return [hit, n]; };
    const d = course('learn-car'), [hit, n] = at(legPlan(d[0], 0)); assert.ok(hit <= 0, 'hit it anyway'); assert.equal(n, 1); const [h2, n2] = at(examOf('learn-car')); assert.ok(h2 > 0); assert.equal(n2, 0);
  });
  test('small faults add up, a serious one is enough, and a crash ends the test there', () => {
    const sit = f => { const s = new Shift(examOf('learn-car')); f(s); s.done = true; return s.lesson; };
    assert.ok(sit(() => {}).passed); assert.ok(sit(s => { for (let i = 0; i < FAULTS; i++) s.lesson.note('smooth'); }).passed); assert.ok(!sit(s => { for (let i = 0; i <= FAULTS; i++) s.lesson.note('smooth'); }).passed);
    assert.ok(!sit(s => s.caught(['side'])).passed); assert.ok(sit(s => s.caught(['speed'])).passed); const c = sit(s => s.hit()); assert.ok(c.over && !c.passed);
    for (const k of new Set([...ids.flatMap(j => SCHOOL[j].exam), 'speed', 'race', 'side', 'walk', 'weave', 'scuff', 'crash', 'late'])) assert.ok(COPY.school.fault[k], k);
  });
  test('not this time means the same test again; passing puts the licence in your pocket and the plates in the bin', () => {
    const [s, save] = story('learn-car'), sit = bad => { const d = new Shift(s.plan('learn-car')); if (bad) d.hit(); d.done = true; return s.finish(d); };
    assert.equal(sit(true).retake, true); assert.ok(s.plan('learn-car').leg.exam); assert.equal(new Shift(s.plan('learn-car')).points, LICENCE); assert.equal(save.passed, undefined); sit(true); const end = sit(false); assert.equal(end.pass.tries, 3); assert.equal(save.passed['learn-car'].tries, 3); assert.ok(s.plan('learn-car').leg.solo);
    const last = new Shift(s.plan('learn-car')); last.done = true; assert.ok(s.finish(last).last); assert.equal(s.open('learn-car'), SCHOOL['learn-car'].leads); assert.ok(CLIPBOARD.parts.length);
  });
}
if (only || !process.env.ONLY_RULES) for (const j of ids) if (!only || only === j) {
  test(`${j}: somebody who was listening passes the test`, t => { const s = new Shift(examOf(j)), r = run(s); t.diagnostic(`${j}: ${s.lesson.faults.map(f => f.kind).join(' ') || 'no faults'}, ${s.time.toFixed(0)} of ${s.limit} s`); assert.ok(s.done && !r.hits, `${r.hits} hits, stop ${s.n}`); assert.ok(s.lesson.passed, JSON.stringify(s.lesson.faults)); });
  test(`${j}: the instructor leaves a careful driver alone`, t => { let n = 0; for (const d of course(j)) d.legs.forEach((l, i) => { if (l.exam || l.solo) return; const s = new Shift(legPlan(d, i)), r = run(s); const k = r.seen.filter(e => e === 'tutor').length; n += k; if (k || !s.done) t.diagnostic(`${d.title}/${l.title}: ${k} times, done ${s.done}`); assert.ok(s.done); }); assert.ok(n <= 1, `${n} times`); });
}
