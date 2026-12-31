// Fuel stations and car parks you really drive into and out of: off the road, over a dropped kerb, round to a
// pump or a bay, and back into the traffic.
import test from 'node:test';
import assert from 'node:assert/strict';
import { JOBS, planShift, Shift } from '../web/js/shift.js';
import { along } from '../web/js/lanes.js';
import { ARROWS } from '../web/js/satnav.js';
import { COPY } from '../web/js/copy.js';

const SERVICE = ['fuel', 'rest'], plans = j => Array.from({ length: 14 }, (_, i) => planShift(j, i + 1));
test('every job goes to a fuel station on some days and a car park on others; long haul does both every time', () => {
  for (const j of Object.keys(JOBS)) { const seen = plans(j).map(p => p.stops.filter(s => SERVICE.includes(s))); assert.ok(seen.every(s => s.length), `${j} has a shift with neither`); if (!['bus', 'ambulance'].includes(j)) for (const k of SERVICE) assert.ok(seen.some(s => s.includes(k)), `${j} never goes to: ${k}`); if (j === 'haul' || j === 'transporter') assert.ok(seen.every(s => s.length === 2), j); }
});
test('a station is off the road, and the way in and out never crosses a pavement or a wall', () => {
  for (const p of [planShift('courier', 1), planShift('taxi', 3), planShift('haul', 1), planShift('haul', 3), planShift('haul', 4)]) {
    const shift = new Shift(p), w = shift.world; for (const id of SERVICE) {
      const q = w.stops.find(s => s.id === id); assert.ok(q, `${w.map} has: ${id}`);
      if (w.map === 'town') for (const r of w.roads) assert.ok(Math.abs(q.x - r.x) > r.w / 2 + 5 || Math.abs(q.z - r.z) > r.l / 2 + 5, 'off the road'); else assert.ok(w.roadAt(q.x, q.z).off > w.road[0].half + 5);
      const other = w.stops.find(s => w.map === 'town' ? s.id === '1s' : s.at > q.at + 60), out = w.route({ x: q.x, z: q.z, h: q.r * Math.PI / 180 }, other), from = w.stops.find(s => s.id === (w.map === 'town' ? '1n' : 'bottom')), into = w.route({ x: from.x, z: from.z, h: from.r * Math.PI / 180 }, q);
      assert.ok(into.turns.some(t => t.side === id), 'the sat-nav says where to turn in');
      for (const r of [into, out]) for (let d = 6; d < r.length - 6; d += 0.5) { const { x, z } = along(r, d); assert.ok(!w.walks.some(a => x > a.l - 0.9 && x < a.r + 0.9 && z > a.t - 0.9 && z < a.b + 0.9), `${id}: over the pavement at ${x.toFixed(0)}, ${z.toFixed(0)}`);
        for (const [i, o] of w.obstacles.entries()) { if (w.things[i].mover) continue; const dx = x - o[0], dz = z - o[1], c = Math.cos(o[4]), n = Math.sin(o[4]); assert.ok(Math.abs(dx * c - dz * n) > o[2] + 0.8 || Math.abs(dx * n + dz * c) > o[3] + 0.8, `${id}: into a ${w.things[i].t} at ${x.toFixed(0)}, ${z.toFixed(0)}`); } }
    }
  }
});
test('the job list keeps its place when a station comes in between, and every visit has its own words', () => {
  for (const j of Object.keys(JOBS)) for (const p of plans(j)) { const s = new Shift(p); let own = 0; for (s.n = 0; s.n < s.stops.length; s.n++) { assert.equal(s.nth, own); if (!s.stop.service) own++; else assert.ok(COPY.service[s.stop.service][j]?.length > 5, `${j}: ${s.stop.service}`); } break; }
  for (const k of SERVICE) assert.ok(ARROWS[k] && COPY.nav[k](40) && COPY.nav[k](0) && COPY.voice[k], `the sat-nav can say and show: ${k}`);
  for (const k of SERVICE) for (const t of ['at', 'turn']) assert.ok(COPY.serviceAt[k][t].length > 5);
});
