// Story packs: a working day for every job, told in drives that follow on from each other.
// Whatever a future pack adds is checked and driven here too, with nothing to change in this file.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { loadCore, Sim } from '../web/js/core.js';
import { JOBS, WEATHER, TWISTS, LOADS, Shift } from '../web/js/shift.js';
import { LICENCE } from '../web/js/law.js';
import { buildWorld } from '../web/js/world.js';
import { Autopilot } from './autopilot.mjs';
const { Story, legPlan, REPAIR } = await import('../web/js/story.js').catch(() => ({}));

const read = f => JSON.parse(readFileSync(new URL('../web/' + f, import.meta.url))), packs = (read('packs/index.json').stories ?? []).map(f => read('packs/' + f));
const all = packs.flatMap(p => p.days.map(d => [p, d])), only = process.env.JOB, DT = 1 / 120, banned = read('../docs/personality.json').words.banned;

if (!only) {
  test('there is a working day for every job, in at least three drives', () => {
    for (const job of Object.keys(JOBS)) { const d = all.filter(([, d]) => d.job === job); assert.ok(d.length, `no day for ${job}`); for (const [, day] of d) assert.ok(day.legs.length >= 3, `${job}: ${day.legs.length} drives`); }
    assert.equal(new Set(all.map(([p, d]) => `${p.id}/${d.id}`)).size, all.length, 'ids repeat');
  });
  test('each drive starts where the last one ended, later the same day', () => {
    const flip = { bottom: 'top', low: 'high', mid: 'mid', high: 'low', top: 'bottom' }; assert.ok(all.length);
    for (const [, d] of all) { let clock = 0; const last = {}; d.legs.forEach((l, i) => {
      const [h, m] = l.at.split(':').map(Number), now = h * 60 + m, who = `${d.id}, drive ${i + 1}`; assert.ok(now > clock && now < 1440, `${who}: ${l.at} is not later`); clock = now;
      const was = last[l.map]; if (was) assert.equal(l.from, l.map === 'pass' && !!was.down !== !!l.down ? flip[was.id] : was.id, `${who} starts somewhere else`); else if (l.map === 'pass') assert.ok(['bottom'].includes(l.from), who);
      last[l.map] = { id: l.stops.at(-1), down: l.down };
    }); assert.ok(d.legs.some(l => l.stops.some(s => s === 'fuel' || s === 'rest')), `${d.id}: no fuel or break all day`); }
  });
  test('packs only use places, weather and loads that exist, and every stop has its words', () => {
    assert.ok(all.length); for (const [, d] of all) d.legs.forEach((l, i) => {
      const who = `${d.id}, drive ${i + 1}`, p = legPlan(d, i), ids = buildWorld(p).stops.map(s => s.id), own = l.stops.filter(s => s !== 'fuel' && s !== 'rest').length;
      for (const s of [l.from, ...l.stops]) assert.ok(ids.includes(s), `${who}: no place called ${s}`); assert.ok(WEATHER.includes(l.weather), who); assert.ok(TWISTS.includes(l.twist ?? 'none'), who); if (l.load) assert.ok(LOADS.includes(l.load), who);
      assert.equal(l.orders.length, own, `${who}: ${own} stops, ${l.orders.length} orders`); assert.equal(l.arrive.length, own, who); for (const k of ['title', 'story', 'done']) assert.ok(l[k], `${who}: no ${k}`); assert.ok(l.pay >= 0, who);
    });
  });
  test('the words keep the voice of the game, and are short enough for a phone', () => {
    const words = (o, path = '') => typeof o === 'string' ? [[path, o]] : o && typeof o === 'object' ? Object.entries(o).flatMap(([k, v]) => /^(id|job|on|map|weather|twist|from|stops|load|at|extra)$/.test(k) ? [] : words(v, `${path}/${k}`)) : [];
    const said = packs.flatMap(p => words(p, p.id)); assert.ok(said.length > 50);
    for (const [at, t] of said) { assert.ok(!/[!\p{Extended_Pictographic}]/u.test(t), `${at}: ${t}`); for (const b of banned) assert.ok(!new RegExp(`\\b${b}\\b`, 'i').test(t), `${at} says ${b}`); for (const s of t.split(/[.?:]/)) assert.ok(s.trim().split(/\s+/).length <= 14, `${at}: long sentence: ${s}`); }
    for (const [, d] of all) { assert.ok(d.title.length <= 24, d.title); for (const l of d.legs) { assert.ok(l.title.length <= 20, l.title); assert.ok(l.story.length <= 90, l.story); for (const o of l.orders) assert.ok(o.length <= 34, o); } }
  });
  test('what happens in the morning is still true in the evening', () => {
    const save = {}, story = new Story(packs, save), job = 'commuter', first = new Shift(story.plan(job)); assert.equal(first.points, LICENCE); assert.equal(story.at(job).leg, 0);
    first.hit(); first.dents = 1; first.time = first.limit + 12; first.done = true; const end = story.finish(first, [{ x: 1, z: 0, k: 1 }]); assert.equal(end.last, false); assert.equal(end.next.title, all.find(([, d]) => d.job === job)[1].legs[1].title);
    const saved = JSON.parse(JSON.stringify(save)), later = new Story(packs, saved), plan = later.plan(job), second = new Shift(plan); assert.equal(later.at(job).leg, 1, 'picks up where you stopped, after closing the page');
    assert.equal(second.points, LICENCE - 3, 'the licence remembers'); assert.equal(plan.carry.scars.length, 1); assert.equal(second.limit, new Shift({ ...plan, carry: null }).limit - 12, 'late in, late out');
    assert.equal(second.result().marks[2], true, 'a clean drive is clean, whatever happened before');
  });
  test('the end of the day adds up, pays out, and leads to the next day', () => {
    const save = { earned: 100 }, story = new Story(packs.slice(0, 1), save), job = 'lorry', n = story.at(job).day.legs.length; let end, pay = 0;
    for (let i = 0; i < n; i++) { const s = new Shift(story.plan(job)); s.done = true; if (i === 0) s.dents = 2; pay += s.result().pay; end = story.finish(s); }
    assert.equal(end.last, true); assert.equal(end.day.pay, pay); assert.equal(end.day.repairs, 2 * REPAIR); assert.equal(save.earned, 100 + pay - 2 * REPAIR); assert.deepEqual(end.day.marks, [n, n, n]);
    assert.equal(story.plan(job), null, 'no second day in this pack yet'); assert.ok(story.done(job)); story.undo(); assert.equal(save.earned, 100, 'driving it again does not pay twice'); assert.equal(story.at(job).leg, n - 1);
  });
  test('a week ends with a word about the whole of it', () => {
    const weeks = all.filter(([, d]) => d.week); assert.equal(weeks.length, Object.keys(JOBS).length, 'a last day of the week for every job'); for (const [p, d] of weeks) { assert.equal(p.days.filter(q => q.job === d.job).at(-1), d, 'it is the last one'); for (const k of ['good', 'fair', 'rough']) assert.ok(d.week[k]); }
    const save = {}, story = new Story(packs, save), friday = () => story.days.find(d => d.job === 'taxi' && d.week); let days = 0; assert.equal(story.week(friday()), null); while (story.plan('taxi')) { const s = new Shift(story.plan('taxi')); s.done = true; if (story.finish(s).last) days++; }
    assert.ok(days >= 5); const w = story.week(friday()); assert.equal(w.got, w.of); assert.equal(w.of, 45, 'five days of three drives, Monday too');
  });
  test('a new pack is one more file: its day comes after the ones you have done', () => {
    const more = { id: 'later', name: 'Later', days: [{ ...all.find(([, d]) => d.job === 'taxi')[1], id: 'day-two', title: 'Day two' }] }, save = {}, now = new Story(packs, save); while (now.plan('taxi')) { const s = new Shift(now.plan('taxi')); s.done = true; now.finish(s); }
    const then = new Story([...packs, more], save); assert.equal(then.at('taxi').day.title, 'Day two'); assert.equal(then.at('bus').day.id, now.at('bus').day.id); assert.equal(new Shift(then.plan('taxi')).points, LICENCE, 'a new day, a clean licence');
    save.story = { bus: { day: 'gone/away', leg: 7 } }; assert.equal(new Story(packs, save).at('bus').leg, 0, 'a day that no longer exists starts over');
  });
}
const core = await loadCore();
if (only || !process.env.ONLY_RULES) for (const [, d] of all) if (!only || only.split(',').includes(d.job)) d.legs.forEach((l, i) => test(`${d.job}, ${d.title}, drive ${i + 1}: can be finished on time without a dent`, t => {
  const shift = new Shift(legPlan(d, i)), w = shift.world, sim = new Sim(core, w.vehicle, w), pilot = new Autopilot(shift); sim.place(shift.start); let hit = 0, still = 0, where = '';
  for (let k = 0; k < 900 / DT && !shift.done && !hit && still < 60; k++) { const c = pilot.drive(sim); shift.before(sim); hit = Math.max(0, sim.step(...c, DT)); shift.after(sim, DT); still = Math.abs(sim.s[3]) < 0.05 && !shift.dwell ? still + DT : 0; if (hit) where = `hit ${w.things[hit - 1].t} at ${shift.time.toFixed(0)} s, stop ${shift.n}, x ${sim.s[0].toFixed(0)} z ${sim.s[1].toFixed(0)}`; } if (still >= 60) where = `stuck at stop ${shift.n}, x ${sim.s[0].toFixed(0)} z ${sim.s[1].toFixed(0)}`; sim.free();
  t.diagnostic(`${d.job} ${l.at} ${l.title}: ${l.map}, ${l.weather}: ${shift.n}/${l.stops.length} stops, ${shift.time.toFixed(0)} s of ${shift.limit} s, care ${shift.care.toFixed(0)}, ${shift.points} points`);
  assert.equal(where, ''); assert.ok(shift.done); assert.ok(shift.time <= shift.limit * 0.9, `took ${shift.time.toFixed(0)} s of ${shift.limit} s`); assert.ok(shift.care >= 70); assert.equal(shift.points, LICENCE, JSON.stringify(shift.offences));
}));
