// The garage: what savings buy really helps, souvenirs are earned, and both come from a pack file.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { Garage } from '../web/js/garage.js';
import { Story, REPAIR } from '../web/js/story.js';
import { JOBS, planShift, Shift } from '../web/js/shift.js';
import { loadCore, Sim, GRIP } from '../web/js/core.js';
import { serve } from '../scripts/serve.mjs';

const read = f => JSON.parse(readFileSync(new URL('../' + f, import.meta.url))), list = k => read('web/packs/index.json')[k].map(f => read('web/packs/' + f)), goods = list('garage'), tales = list('stories'), banned = read('docs/personality.json').words.banned, core = await loadCore();
const made = (save = {}) => new Garage(goods, save);

test('every souvenir belongs to a day that exists, every thing for sale does something, and the words keep the voice', () => {
  const g = made(), days = new Story(tales, {}).days; assert.deepEqual(new Set(g.finds.map(f => f.job)), new Set(Object.keys(JOBS)), 'one for every job');
  for (const f of g.finds) { const d = days.find(d => d.id === f.after); assert.ok(d?.week && d.job === f.job, `${f.id} comes at the end of a week`); assert.ok(f.parts.length >= 3); }
  for (const i of g.items) { assert.ok(i.price > 0 && Object.keys(i.does).every(k => ['spare', 'repair', 'grip', 'care', 'tune'].includes(k)) && Object.keys(i.does).length, i.id); }
  for (const o of [...g.items, ...g.finds]) for (const t of [o.name, o.what]) { assert.ok(!/[!\p{Extended_Pictographic}]/u.test(t), t); for (const b of banned) assert.ok(!new RegExp(`\\b${b}\\b`, 'i').test(t), t); for (const s of t.split(/[.?:]/)) assert.ok(s.trim().split(/\s+/).length <= 14, t); }
  assert.equal(new Set([...g.items, ...g.finds].map(o => o.id)).size, g.items.length + g.finds.length);
});
test('you can only buy what you can pay for, once, and it is yours for good', () => {
  const save = { earned: 200 }, g = made(save), i = g.items.find(i => i.id === 'alarm'); assert.ok(g.tempts); assert.equal(g.buy('springs'), false); assert.ok(g.buy('alarm')); assert.equal(save.earned, 200 - i.price); assert.equal(g.buy('alarm'), false); assert.equal(save.earned, 200 - i.price); assert.ok(made(JSON.parse(JSON.stringify(save))).has('alarm'));
});
test('a week of decent driving pays for something, and not for everything', () => {
  const dear = made().items.reduce((n, i) => n + i.price, 0), cheap = Math.min(...made().items.map(i => i.price));
  for (const job of Object.keys(JOBS)) { const save = {}, story = new Story(tales, save); while (story.plan(job)) { const s = new Shift(story.plan(job)); s.done = true; story.finish(s); } assert.ok(save.earned >= cheap, `${job} earns ${save.earned}`); if (job === 'commuter') assert.ok(save.earned < dear); }
});
test('each thing does what it says', () => {
  const all = made({ earned: 1e4 }); for (const i of all.items) assert.ok(all.buy(i.id)); const kit = all.kit, plan = planShift('taxi', 2), a = new Shift(plan), b = new Shift({ ...plan, kit }); assert.equal(b.limit, a.limit + 20); a.lose(10); b.lose(10); assert.ok(b.care > a.care);
  const grip = (weather, kit) => { const s = new Shift({ ...plan, weather, kit }), sim = new Sim(core, s.world.vehicle, s.world); sim.place(s.start); s.before(sim); const g = sim.s[GRIP]; sim.free(); return g; }; for (const w of ['rain', 'snow']) { assert.ok(grip(w, kit) > grip(w), w); assert.ok(grip(w, kit) < 1, 'still worse than dry'); } assert.equal(grip('clear', kit), 0, 'dry road stays dry');
  const cost = kit => { const story = new Story(tales, {}); let end; do { const s = new Shift({ ...story.plan('taxi'), kit }); s.done = true; s.dents = 1; end = story.finish(s); } while (!end.last); return end.day.repairs; }; assert.equal(cost(), 3 * REPAIR); assert.ok(cost(kit) <= Math.ceil(1.5 * REPAIR)); assert.ok(kit.tune.length > 4);
});
test('souvenirs are earned by finishing the week, and one rides at a time', () => {
  const save = {}, g = made(save); g.put('dog'); assert.equal(g.up, null); save.days = { 'the-week/friday-night': 7, 'the-week/first-tomatoes': 5 }; g.put('dog'); assert.equal(g.up.id, 'dog'); g.put('gnome'); assert.equal(g.up.id, 'gnome'); g.put('gnome'); assert.equal(g.up, null);
});

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
async function open(ask, save, routes) { const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); if (routes) await routes(p); await p.addInitScript(s => { localStorage.squeeze ??= s; }, JSON.stringify(save)); await p.goto(base + ask); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 }); await p.evaluate(() => { const d = game.view.draw.bind(game.view); window.look = () => { game.view.snap = true; d(game.sim, 0.016, false); }; game.view.draw = () => {}; }); return p; }
const idle = p => p.waitForFunction(() => !document.body.classList.contains('busy') && game.state === 'menu', null, { timeout: 30000 });

test('buying from the page: pay, hear it, drive with it, keep it after a reload', async () => {
  const p = await open('?test&job=taxi', { earned: 260 }), before = await p.evaluate(() => game.shift.limit); await p.click('#garage-open'); assert.equal(await p.textContent('#saved'), 'You have 260 saved.'); assert.ok(await p.isDisabled('[data-id=springs]')); assert.equal(await p.textContent('[data-id=springs]'), '40 to go');
  await p.click('[data-id=alarm]'); assert.equal(await p.textContent('#saved'), 'You have 110 saved.'); assert.equal(await p.textContent('[data-id=alarm]'), 'Yours'); await p.click('[data-id=horn]'); await p.keyboard.press('Escape'); await idle(p); assert.equal(await p.evaluate(() => game.shift.limit), before + 20); assert.equal(await p.evaluate(() => document.activeElement.id), 'garage-open');
  await p.click('#play'); const notes = await p.evaluate(() => { let n = 0; game.audio.tone = () => n++; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' })); return n; }); assert.ok(notes > 6, 'the horn plays its tune'); await p.reload(); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 }); assert.equal(await p.evaluate(() => game.shift.limit), before + 20); assert.deepEqual(p.errors, []); await p.close();
});
test('the end of a week puts a souvenir on the dashboard, where the driver can see it, in every vehicle', async () => {
  const p = await open('?test&job=lorry', { days: Object.fromEntries(['working-day/there-and-back', 'the-week/iron-bones', 'the-week/wet-earth', 'the-week/warm-and-green'].map(k => [k, 9])) }); assert.match(await p.textContent('#when'), /^Friday/);
  for (let i = 0; i < 3; i++) { if (i) { await p.click('#primary'); await p.waitForFunction(() => game.state === 'drive', null, { timeout: 30000 }); } await p.evaluate(async () => { if (game.state !== 'drive') game.drive(); const s = game.shift; s.time = 100; s.n = s.stops.length; s.done = true; s.events = ['done']; game.frame(1); await new Promise(r => setTimeout(r, 450)); }); }
  assert.match(await p.textContent('#next'), /New on your dashboard: The gnome\./); assert.equal(await p.evaluate(() => game.garage.up.id), 'gnome');
  for (const [w, h] of [[1280, 720], [390, 844]]) { await p.setViewportSize({ width: w, height: h }); for (const j of Object.keys(JOBS)) {
    const at = await p.evaluate(async j => { await game.take(j, 2); game.drive(); game.view.resize(); look(); const v = game.view, c = v.charm3d; if (!c) return 'none'; c.g.updateWorldMatrix(true, true); const V = c.g.position.constructor, top = c.g.localToWorld(new V(0, 0.07, 0)).project(v.cam); return { x: (top.x + 1) / 2, y: (1 - top.y) / 2, front: top.z < 1 }; }, j);
    assert.ok(at.front && at.x > 0.02 && at.x < 0.98 && at.y > 0.2 && at.y < 0.75, `${j} ${w}x${h}: ${JSON.stringify(at)}`); } }
  assert.deepEqual(p.errors, []); await p.close();
});
test('the garage fits every screen, and a later pack can stock it without code', async () => {
  const more = { id: 'more', items: [{ id: 'mug', name: 'A bigger mug', what: 'For colder mornings.', price: 10, does: { spare: 5 } }] }, p = await open('?test&job=taxi', { earned: 50, days: { 'the-week/friday-night': 9 } }, async p => { await p.route('**/packs/index.json', r => r.fulfill({ json: { ...read('web/packs/index.json'), garage: ['garage.json', 'more.json'] } })); await p.route('**/packs/more.json', r => r.fulfill({ json: more })); });
  const bad = []; for (const open of [false, true]) { if (open) { await p.click('#garage-open'); await p.click('[data-id=mug]'); assert.equal(await p.textContent('#saved'), 'You have 40 saved.'); } for (const [w, h] of [[360, 640], [390, 844], [667, 375], [844, 390], [820, 1180], [1024, 700], [1280, 720], [1920, 1080]]) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(100); bad.push(...await p.evaluate(open => { const at = `${innerWidth}x${innerHeight}`, bad = [], r = q => document.querySelector(q).getBoundingClientRect(); if (!open) { const over = (a, b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom, t = [r('#about'), r('#garage-open')], range = document.createRange(); if (over(...t)) bad.push(`${at}: buttons overlap`); for (const q of ['#menu h1', '#when', '#role', '#story']) { range.selectNodeContents(document.querySelector(q)); if (t.some(b => over(b, range.getBoundingClientRect()))) bad.push(`${at}: a button covers ${q}`); } return bad; }
    const g = r('#garage'); if (g.left < 0 || g.top < 0 || g.right > innerWidth + 1 || g.bottom > innerHeight + 1) bad.push(`${at}: garage off screen`); for (const b of document.querySelectorAll('#garage button')) { b.scrollIntoView({ block: 'nearest' }); const q = b.getBoundingClientRect(); if (q.bottom > g.bottom + 1 || q.right > g.right || q.height < 36 || b.scrollWidth > b.clientWidth + 1) bad.push(`${at}: ${b.textContent} cannot be used`); } return bad; }, open)); } }
  assert.deepEqual(bad, []); assert.deepEqual(p.errors, []); await p.close();
});
