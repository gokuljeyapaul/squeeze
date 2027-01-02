// The driving school in the browser: plates on the vehicle, the instructor, the examiner's sheet and the licence.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';
import { COPY } from '../web/js/copy.js';
import { SCHOOL } from '../web/js/school.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
const S = COPY.school, DAY = { 'learn-car': 'car-test', 'learn-bus': 'bus-test', 'learn-lorry': 'lorry-test', 'learn-ambulance': 'blue-test' };
async function open(job, leg = 0, save = {}) {
  const c = await browser.newContext({ viewport: { width: 1280, height: 720 } }), p = await c.newPage(); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); p.on('console', m => { if (m.type() === 'error' && !/ERR_|fonts/.test(m.text())) p.errors.push(m.text()); });
  if (leg) { const days = { [`school/${DAY[job].replace('test', 'first')}`]: 9, [`school/${DAY[job].replace(/test$/, job === 'learn-car' || job === 'learn-bus' ? 'rain' : job === 'learn-lorry' ? 'wind' : 'night')}`]: 9 }; save = { days, story: { [job]: { day: `school/${DAY[job]}`, leg, points: 12, late: 0, dents: 0, scars: [], pay: 0, fines: 0, marks: [1, 1, 1] } } }; }
  await p.addInitScript(s => { if (!localStorage.getItem('squeeze')) localStorage.setItem('squeeze', JSON.stringify(s)); }, save); await p.goto(`${base}?test&job=${job}`); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
  // Software drawing is slow and these tests are about what is there, so the loop stands still.
  await p.evaluate(() => { game.view.draw = () => {}; window.requestAnimationFrame = () => 0; }); return p;
}
const idle = p => p.waitForFunction(() => !document.body.classList.contains('busy'), null, { timeout: 60000 });
const plates = p => p.evaluate(() => { let n = []; game.view.scene.traverse(o => { if (o.name === 'plate') n.push([o.position.x, o.position.y, o.position.z]); }); return n; });

for (const job of Object.keys(SCHOOL)) test(`${job}: an L on both ends until the test is passed, and none after`, async () => {
  const p = await open(job), v = SCHOOL[job].vehicle, l = await plates(p); assert.equal(l.length, 2, v); const [front, rear, size] = await p.evaluate(() => { const v = game.shift.world.vehicle; return [v.front, v.tow ? v.tow.axle + v.tow.tail : v.rear]; });
  assert.ok(Math.abs(-l[0][2] - front) < 0.7, `front plate at ${l[0][2]}, nose at ${-front}`); assert.ok(Math.abs(l[1][2] - rear) < 0.9, `rear plate at ${l[1][2]}, tail at ${rear}`); assert.equal(await p.getAttribute('body', 'data-learner'), 'true'); assert.deepEqual(p.errors, []); await p.close();
  const q = await open(job, 2); assert.equal((await plates(q)).length, 0); assert.equal(await q.getAttribute('body', 'data-learner'), 'false'); await q.close();
});
test('a crash ends the test, the same test can be booked again, and passing gives you the card', async () => {
  const p = await open('learn-car', 1); assert.match(await p.textContent('#lesson'), /small faults/); assert.equal(await p.isVisible('#mode'), false); assert.ok(await p.evaluate(() => !!game.view.charm3d), 'the clipboard is on the dashboard');
  await p.click('#play'); assert.match(await p.textContent('#note'), /Mr Pim/);
  await p.evaluate(() => { const s = game.sim.s, o = game.sim.obs, d = s[11] + o[3] + 3; s[3] = 9; o[0] = s[0] - Math.sin(s[2]) * d; o[1] = s[1] - Math.cos(s[2]) * d; o[4] = s[2]; game.pilot(() => [0, 0.5, 0]); game.frame(240); });
  assert.equal(await p.evaluate(() => game.state), 'crash'); assert.equal(await p.textContent('#primary'), S.stop); await p.evaluate(() => game.go()); assert.equal(await p.textContent('#sheet-title'), S.again); assert.match(await p.textContent('#marks'), /Hit something \(serious\)/); assert.equal(await p.isVisible('#card-won'), false); assert.equal(await p.textContent('#primary'), S.retry);
  await p.evaluate(() => game.go()); await idle(p); await p.waitForFunction(() => game.state === 'drive'); assert.ok(await p.evaluate(() => game.plan.leg.exam && game.shift.exam.faults.length === 0 && game.shift.points === 12));
  await p.evaluate(() => { game.pilot(() => [0, 0, 1]); game.shift.lesson.note('kerb'); game.shift.done = true; game.shift.events.push('done'); game.frame(2); });
  assert.equal(await p.textContent('#sheet-title'), S.pass); assert.ok(await p.isVisible('#card-won')); const card = await p.textContent('#card-won'); for (const t of [S.card, S.kind['learn-car'], S.tries(2), S.small(1)]) assert.ok(card.includes(t), t);
  for (const [w, h] of [[1280, 720], [390, 844], [667, 375], [360, 640]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(700); assert.ok(await p.evaluate(() => { const r = document.querySelector('#sheet').getBoundingClientRect(); return r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1 && document.querySelector('#primary').getBoundingClientRect().bottom <= innerHeight && [...document.querySelectorAll('#card-won *')].every(e => e.scrollWidth <= e.clientWidth + 1 || e.tagName === 'IMG'); }), `${w}x${h}`); } await p.setViewportSize({ width: 1280, height: 720 });
  await p.evaluate(() => game.go()); await idle(p); await p.waitForFunction(() => game.state === 'drive'); assert.ok(await p.evaluate(() => game.plan.leg.solo)); await p.evaluate(() => { game.pilot(() => [0, 0, 1]); game.shift.done = true; game.shift.events.push('done'); game.frame(2); });
  assert.equal(await p.textContent('#primary'), S.work); assert.equal(await p.isVisible('#card-won'), false); await p.evaluate(() => game.menu()); await p.evaluate(() => game.menu()); assert.match(await p.textContent('#levels'), /Learner: carPassed/); await p.evaluate(() => { document.querySelector('#menu').inert = false; }); assert.deepEqual(p.errors, []); await p.close();
});
test('after the licence comes the job it is for', async () => {
  const p = await open('learn-lorry', 2); await p.click('#play'); await p.evaluate(() => { game.pilot(() => [0, 0, 1]); game.shift.done = true; game.shift.events.push('done'); game.frame(2); }); assert.match(await p.textContent('#next'), /Lorry driver/); await p.evaluate(() => game.go()); await idle(p); await p.waitForFunction(() => game.plan.job === 'lorry' && game.state === 'menu'); assert.deepEqual(p.errors, []); await p.close();
});
