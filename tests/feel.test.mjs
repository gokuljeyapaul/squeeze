// Does it drive like the real thing? Steering, turning circles and contact, against real-world figures.
import test from 'node:test';
import assert from 'node:assert/strict';
import { loadCore, Sim, VEHICLES, X, Z, H, V, STEER, RAD } from '../web/js/core.js';
import { planShift, Shift } from '../web/js/shift.js';
import { hands, Person } from './person.mjs';

const core = await loadCore(), DT = 1 / 120, G = 9.81, wall = (x, z, hx, hz, deg = 0) => [x, z, hx, hz, deg * RAD, 1];
const HEAVY = ['bus', 'lorry', 'haul', 'carrier'];
// Hold a steering key for a while, then let go, and watch what the car does.
function press(kind, kmh, secs, after = 2) {
  const v = VEHICLES[kind], sim = new Sim(core, v, {}), me = hands(), out = { g: 0, back: 0 }; sim.s[V] = kmh / 3.6; let last = 0;
  for (let t = 0; t < secs + after; t += DT) { me.held = new Set(t < secs ? ['left'] : []); sim.step(me.read(sim.s[V], DT, v)[0], 0.25, 0, DT); const g = sim.s[V] ** 2 * Math.tan(sim.s[STEER]) / v.wheelbase / G; out.g = Math.max(out.g, g); if (t < secs) last = g; else if (g > last * 0.9) out.late = t - secs; if (t > secs && g > 0.03) out.back = t - secs; }
  out.turned = sim.s[H] / RAD; out.across = -sim.s[X]; sim.free(); return out;
}

test('a quick tap is a small correction, not a swerve', () => {
  for (const k of Object.keys(VEHICLES)) for (const kmh of [30, 50]) { const r = press(k, kmh, 0.1); assert.ok(r.g > 0.004 && r.g < 0.1, `${k} at ${kmh} km/h: a tap pulls ${r.g.toFixed(2)} g`); assert.ok(r.across < 0.6, `${k} at ${kmh} km/h: a tap moves it ${r.across.toFixed(2)} m`); }
});
test('holding the key corners as hard as a good driver would, and heavy vehicles stay well short of tipping', () => {
  for (const k of Object.keys(VEHICLES)) for (const kmh of [20, 30, 50]) { const r = press(k, kmh, 1), most = HEAVY.includes(k) ? 0.28 : 0.45; assert.ok(r.g < most, `${k} at ${kmh} km/h: ${r.g.toFixed(2)} g`); assert.ok(r.turned > 5, `${k} at ${kmh} km/h still turns: ${r.turned.toFixed(0)} degrees`); }
});
test('let go and the wheel starts back at once, and is straight within a second', () => {
  for (const k of Object.keys(VEHICLES)) for (const kmh of [30, 50]) { const r = press(k, kmh, 1.2); assert.ok((r.late ?? 0) < 0.12, `${k} at ${kmh} km/h keeps turning for ${r.late?.toFixed(2)} s`); assert.ok(r.back < 1, `${k} at ${kmh} km/h takes ${r.back.toFixed(2)} s`); }
});
test('from lock to lock takes as long as two hands need', () => {
  for (const [k, v] of Object.entries(VEHICLES)) { const sim = new Sim(core, v, {}); let t = 0; while (sim.s[STEER] < v.lock * RAD - 1e-6 && t < 9) { sim.step(1, 0, 1, DT); t += DT; } sim.free(); assert.ok(t > 0.75 && t < 2, `${k}: ${t.toFixed(2)} s from straight to full lock`); }
});
test('each vehicle needs as much room to turn as its real cousins, kerb to kerb', () => {
  const real = { hatch: [9.4, 10.6], sedan: [10.2, 11.4], suv: [11.4, 13], taxi: [11, 12.4], van: [9.6, 11.2], ambulance: [12.8, 15], bus: [16, 20], lorry: [12, 15], haul: [12, 15], carrier: [12, 15] };
  for (const [k, v] of Object.entries(VEHICLES)) { const sim = new Sim(core, v, {}); let out = 0; const path = []; for (let i = 0; i < 60 / DT; i++) { sim.step(1, sim.s[V] < 1.2 ? 0.5 : 0, 0, DT); if (i > 5 / DT && i % 12 === 0) { const s = sim.s, a = v.wheelbase, b = v.halfW - 0.12; path.push([s[X] - Math.sin(s[H]) * a + Math.cos(s[H]) * b, s[Z] - Math.cos(s[H]) * a - Math.sin(s[H]) * b]); } }
    for (const p of path) out = Math.max(out, Math.hypot(p[0] - path[0][0], p[1] - path[0][1])); sim.free(); assert.ok(out >= real[k][0] && out <= real[k][1], `${k}: ${out.toFixed(1)} m, really ${real[k].join(' to ')} m`); }
});
test('brushing along something scrapes the paint and lets you drive on; running into it is a crash', () => {
  const v = VEHICLES.taxi, go = (deg, kmh) => { const sim = new Sim(core, v, { obstacles: [wall(-v.halfW - 0.5, -30, 0.1, 60)], start: { x: 0, z: 0, r: deg } }); sim.s[V] = kmh / 3.6; let scrapes = 0, hit = 0; for (let i = 0; i < 3 / DT && !hit; i++) { const r = sim.step(0, 0.2, 0, DT); if (r > 0) hit = r; if (r < 0) scrapes++; } const out = { hit, scrapes, v: sim.s[V], h: sim.s[H] / RAD }; sim.free(); return out; };
  for (const [deg, kmh] of [[3, 40], [6, 30], [10, 20]]) { const r = go(deg, kmh); assert.equal(r.hit, 0, `${deg} degrees at ${kmh} km/h is a brush`); assert.ok(r.scrapes > 0 && r.v > kmh / 3.6 * 0.5 && r.h < deg - 1, `it slides along: ${JSON.stringify(r)}`); }
  assert.ok(go(35, 30).hit > 0, 'steering straight at it is a crash'); assert.ok(go(80, 12).hit > 0);
});
test('the corners are as round as they look: a near miss is a miss', () => {
  const v = VEHICLES.taxi, at = d => { const sim = new Sim(core, v, { obstacles: [wall(v.halfW + 0.02, -v.front - 0.02, 0.1, 0.1)] }); sim.s[0] = d; const r = sim.step(0, 0, 0, DT); sim.free(); return r; };
  assert.equal(at(0), 0, 'the post is past the curve of the bumper'); assert.notEqual(at(0.3), 0, 'but the bumper is still there');
});
test('light hands keep the car straight along the road, and leave real bends and your own steering to you', () => {
  const v = VEHICLES.taxi, roll = (road, secs, kmh = 40, keys = []) => { const sim = new Sim(core, v, {}), me = hands(); sim.s[V] = kmh / 3.6; sim.s[H] = 0.07; me.held = new Set(keys); let g = 0; for (let t = 0; t < secs; t += DT) { sim.step(me.read(sim.s[V], DT, v, road?.(sim.s))[0], 0.25, 0, DT); g = Math.max(g, Math.abs(sim.s[V] ** 2 * Math.tan(sim.s[STEER]) / v.wheelbase / G)); } const h = sim.s[H]; sim.free(); return { h, g }; };
  const straight = s => ({ off: -s[H], ahead: -s[H] }); assert.ok(Math.abs(roll(straight, 3).h) < 0.01, 'lined up with the road'); assert.ok(Math.abs(roll(null, 3).h - 0.07) < 1e-6, 'without it, exactly where you left it');
  assert.ok(roll(() => ({ off: 0, ahead: 0.9 }), 2).g < 0.13, 'a hairpin is still yours to drive'); assert.ok(Math.abs(roll(() => ({ off: 0.5, ahead: 0.5 }), 1).h - 0.07) < 1e-6, 'pointing across the road is your business'); assert.ok(Math.abs(roll(straight, 0.5, 40, ['left']).h - roll(null, 0.5, 40, ['left']).h) < 1e-9);
});
test('a game controller steers by degrees and works the pedals by pressure, and lets go of both', () => {
  const pad = (x, go, back) => [{ connected: true, mapping: 'standard', axes: [x, 0], buttons: Array.from({ length: 17 }, (_, i) => ({ value: i === 7 ? go : i === 6 ? back : 0 })) }], me = hands(), v = VEHICLES.hatch, at = (x, go = 0, back = 0, speed = 10) => { me.poll(pad(x, go, back)); let r; for (let i = 0; i < 240; i++) r = me.read(speed, DT, v); return r; };
  const a = at(0.3)[0], b = at(0.6)[0], c = at(1)[0]; assert.ok(a < 0 && b < a && c < b && a > c * 0.25, `fine near the middle: ${[a, b, c]}`); assert.equal(Math.abs(at(0.02)[0]), 0); assert.ok(Math.abs(at(0, 0.5)[1] - 0.5) < 1e-6); assert.ok(at(0, 0, 0.5)[2] < 0.5 && at(0, 0, 0.5)[2] > 0.1); me.poll([]); assert.equal(me.pad, null);
});
test('the kerb is where you see it, also round the corner, and never counts twice', () => {
  const w = new Shift(planShift('commuter', 1)).world, a = w.walks[1], up = (x, z) => { const sim = new Sim(core, VEHICLES.hatch, { zones: w.zones, start: { x: x + VEHICLES.hatch.halfW - 0.12, z, r: 0 } }); sim.step(0, 0, 1, DT); const y = sim.s[26]; sim.free(); return y; };
  assert.equal(up(a.l + 0.5, a.t + 0.5), 0, 'road outside the rounded corner'); assert.equal(up(a.l + 1.6, a.t + 1.6), 0.13); assert.equal(up(a.l + 0.3, (a.t + a.b) / 2), 0.13);
});
for (const job of process.env.JOB ? process.env.JOB.split(',') : ['commuter', 'taxi', 'courier', 'bus', 'lorry']) test(`${job}: somebody with only arrow keys and human reactions gets through a shift`, t => {
  const shift = new Shift({ ...planShift(job, 1), weather: 'clear' }), w = shift.world, sim = new Sim(core, w.vehicle, w), me = new Person(shift, 0.9); sim.place(shift.start); let hits = 0, scrapes = 0, last = -9, n = 0, sum = 0;
  for (let i = 0; i < 700 / DT && !shift.done; i++) { const c = me.drive(sim, DT); shift.before(sim); const hit = sim.step(...c, DT); shift.after(sim, DT); if (sim.s[V] > 5) { n++; sum += shift.off ** 2; } if (hit < 0) { if (shift.time - last > 1) scrapes++; last = shift.time; } if (hit > 0) { hits++; sim.place(shift.crash(sim)); } }
  t.diagnostic(`${job}: ${hits} crashes, ${scrapes} scrapes, ${shift.n} of ${shift.stops.length} stops, ${Math.sqrt(sum / n).toFixed(2)} m from the line`); sim.free();
  assert.ok(shift.done && !shift.banned, `${shift.banned ? 'lost the licence, ' : ''}${JSON.stringify(shift.offences.map(o => o.kind))}, reached ${shift.n} of ${shift.stops.length} stops`); assert.equal(hits, 0, `${hits} crashes`); assert.ok(Math.sqrt(sum / n) < 0.75, `${Math.sqrt(sum / n).toFixed(2)} m from the line`);
});
