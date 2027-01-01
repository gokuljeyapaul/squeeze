// A working day in the real page: the drives follow on, your place is kept, and a new pack is only a new file.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
const read = f => JSON.parse(readFileSync(new URL('../web/packs/' + f, import.meta.url))), pack = read('working-day.json'), of = job => pack.days.find(d => d.job === job);

const ready = async p => { await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 }); await p.evaluate(() => { game.view.draw = () => {}; }); };
async function open(ask, opts = {}) { const p = await browser.newPage({ viewport: { width: 1280, height: 720 }, ...opts }); p.errors = []; p.on('pageerror', e => p.errors.push(e.message)); if (opts.routes) await opts.routes(p); await p.goto(base + ask); await ready(p); return p; }
// Finish the drive at once, tidily or not; stories.test really drives them.
const finish = (p, rough = false) => p.evaluate(async rough => { if (game.state !== 'drive') game.drive(); const s = game.shift; if (rough) { s.hit(); s.dents = 1; game.view.dents.push({ x: 1, z: -0.6, k: 0.8, at: [0.8, -1.5], inward: [-1, 0, 0], depth: 0.2 }); } s.time = s.limit + (rough ? 14 : -20); s.n = s.stops.length; s.done = true; s.events = ['done']; game.frame(1); await new Promise(r => setTimeout(r, 450)); }, rough);
const on = async p => { await p.click('#primary'); await p.waitForFunction(() => game.state === 'drive', null, { timeout: 30000 }); };

test('a day runs from the first drive to the last, and remembers what you did', async () => {
  const d = of('commuter'), p = await open('?test&job=commuter', { routes: p => p.route('**/packs/index.json', r => r.fulfill({ json: { ...read('index.json'), stories: ['working-day.json'] } })) }); assert.equal(await p.textContent('#when'), `Monday. ${d.title}`); assert.deepEqual(await p.locator('#day span').allTextContents(), d.legs.map(l => l.title)); assert.equal(await p.textContent('#story'), d.legs[0].story);
  await p.click('#play'); assert.equal(await p.evaluate(() => game.state), 'drive'); await finish(p, true); assert.match(await p.textContent('#sheet-body'), new RegExp('^' + d.legs[0].done.slice(0, 12))); assert.match(await p.textContent('#next'), new RegExp(`${d.legs[1].at}. ${d.legs[1].title}`)); await on(p);
  const now = await p.evaluate(() => ({ leg: game.plan.n, points: game.shift.points, behind: game.shift.behind, dents: game.view.dents.length, shown: document.querySelector('#dents').textContent })); assert.deepEqual(now, { leg: 1, points: 9, behind: 14, dents: 1, shown: 'Licence: 9 points' });
  await p.reload(); await ready(p); assert.equal(await p.evaluate(() => game.plan.n), 1, 'the page was closed; the day was not'); assert.match(await p.textContent('#facts'), /14 s behind.*9 points left.*1 dent/); assert.equal(await p.locator('#day .done').count(), 1);
  await finish(p); await on(p); await finish(p); assert.equal(await p.textContent('#sheet-title'), 'Day done.'); assert.match(await p.textContent('#sheet-body'), /Repairs took 35/); assert.equal(await p.textContent('#primary'), 'Another job');
  const was = await p.evaluate(() => JSON.parse(localStorage.squeeze)); assert.ok(was.earned > 0); assert.ok(was.days['working-day/nine-to-five'] >= 7);
  await p.click('#second'); assert.equal(await p.evaluate(() => game.state), 'drive'); await finish(p); assert.equal((await p.evaluate(() => JSON.parse(localStorage.squeeze))).earned, was.earned, 'no double pay');
  await p.click('#primary'); await p.waitForFunction(() => game.state === 'menu' && game.plan.job !== 'commuter', null, { timeout: 30000 }); assert.equal(await p.locator('.level em', { hasText: 'Day done' }).count() > 0, true);
  assert.deepEqual(p.errors, []); await p.close();
});

test('every job opens on its working day, and a quick drive is one tap away', async () => {
  const p = await open('?test&job=courier'); for (const d of pack.days) { await p.evaluate(async j => { [...document.querySelectorAll('.level')].find(b => b.textContent.startsWith(j)).click(); }, await p.evaluate(async j => (await import('/js/copy.js')).COPY.job[j].name, d.job)); await p.waitForFunction(j => game.plan.job === j && !document.body.classList.contains('busy') && document.querySelectorAll('#day li').length >= 3, d.job, { timeout: 30000 }); assert.equal(await p.textContent('#role') !== '', true); assert.ok((await p.textContent('#when')).endsWith(d.title), d.title); }
  await p.click('#mode'); await p.waitForFunction(() => !game.plan.leg && !document.body.classList.contains('busy'), null, { timeout: 30000 }); assert.equal(await p.locator('#day li').count(), 0); assert.equal(await p.textContent('#mode'), 'Working day');
  await p.click('#mode'); await p.waitForFunction(() => !!game.plan.leg && !document.body.classList.contains('busy'), null, { timeout: 30000 }); assert.equal(await p.textContent('#mode'), 'Quick drive'); assert.deepEqual(p.errors, []); await p.close();
});

test('the car transporter sets off with what is left on it, and comes home empty', async () => {
  const p = await open('?test&job=transporter'), aboard = () => p.evaluate(() => game.view.trailer.userData.aboard()); assert.equal(await aboard(), 5); await finish(p); await on(p); assert.equal(await aboard(), 4); await finish(p); await on(p); assert.equal(await aboard(), 0); assert.deepEqual(p.errors, []); await p.close();
});

test('Monday leads to Tuesday, and Friday sums up the week', async () => {
  const p = await open('?test&job=haul'); for (let i = 0; i < 3; i++) { if (i) await on(p); await finish(p); } assert.equal(await p.textContent('#primary'), 'Next day'); await on(p); assert.equal(await p.evaluate(() => game.plan.day.on), 'Tuesday');
  await p.evaluate(() => { const s = game.story; for (const d of s.days) if (d.job === 'haul' && !d.week) s.save.days[d.id] ??= 9; s.save.story = {}; return game.menu(); }); await p.waitForFunction(() => game.state === 'menu' && game.plan.day.on === 'Friday', null, { timeout: 30000 }); assert.match(await p.textContent('#when'), /^Friday\./);
  for (let i = 0; i < 3; i++) { if (i) await on(p); await finish(p); } assert.match(await p.textContent('#next'), /Your week: 4\d marks of 45/); assert.deepEqual(p.errors, []); await p.close();
});

test('a new story pack is a file and a line in the list: no code changes', async () => {
  const day = { ...of('taxi'), id: 'second', title: 'The day after' }, routes = async p => { await p.route('**/packs/index.json', r => r.fulfill({ json: { ...read('index.json'), stories: ['working-day.json', 'extra.json'] } })); await p.route('**/packs/extra.json', r => r.fulfill({ json: { id: 'extra', name: 'Extra', days: [day] } })); };
  const p = await open('?test&job=taxi', { routes }); assert.equal(await p.textContent('#when'), `Monday. ${of('taxi').title}`); for (let i = 0; i < 3; i++) { if (i) await on(p); await finish(p); }
  assert.equal(await p.textContent('#primary'), 'Next day'); await on(p); assert.equal(await p.evaluate(() => game.plan.day.title), 'The day after'); assert.equal(await p.evaluate(() => game.shift.points), 12); assert.deepEqual(p.errors, []); await p.close();
});

test('you can turn the steadying hands off, and the game remembers', async () => {
  const p = await open('?test&job=taxi'); assert.equal(await p.inputValue('#hands'), ''); await p.selectOption('#hands', '1'); await p.reload(); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
  assert.equal(await p.inputValue('#hands'), '1'); assert.ok(await p.isVisible('#hands')); assert.deepEqual(p.errors, []); await p.close();
});
test('the day and its results fit every screen, and every job can still be reached', async () => {
  const p = await open('?test&job=transporter'); await finish(p, true); await p.evaluate(() => game.menu());
  const sizes = [[360, 640], [390, 844], [844, 390], [667, 375], [820, 1180], [1280, 720], [1920, 1080]], bad = [];
  for (const [w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120); bad.push(...await p.evaluate(() => { const bad = [], at = `${innerWidth}x${innerHeight}`, m = document.querySelector('#menu').getBoundingClientRect(), b = document.querySelector('#play').getBoundingClientRect(); if (m.top < 0 || m.bottom > innerHeight + 1) bad.push(`${at}: menu off screen`); if (b.bottom > Math.min(innerHeight, m.bottom)) bad.push(`${at}: Drive is cut off`); for (const e of document.querySelectorAll('#day li, .go button')) if (e.scrollWidth > e.clientWidth + 1) bad.push(`${at}: ${e.textContent} is cut off`); const last = [...document.querySelectorAll('.level')].at(-1); last.scrollIntoView(); const r = last.getBoundingClientRect(); if (r.bottom > Math.min(innerHeight, m.bottom) + 1 || r.height < 20) bad.push(`${at}: the last job cannot be reached`); document.querySelector('#menu').scrollTop = 0; document.querySelector('#levels').scrollTop = 0; return bad; })); }
  await finish(p, true); await on(p); await finish(p, true); for (const [w, h] of sizes) { await p.setViewportSize({ width: w, height: h }); await p.waitForTimeout(120); bad.push(...await p.evaluate(() => { const r = document.querySelector('#sheet').getBoundingClientRect(), s = document.querySelector('#sheet'), at = `${innerWidth}x${innerHeight}`, bad = []; if (r.top < 0 || r.bottom > innerHeight + 1 || r.left < 0 || r.right > innerWidth + 1) bad.push(`${at}: results off screen`); document.querySelector('#primary').scrollIntoView({ block: 'nearest' }); const b = document.querySelector('#primary').getBoundingClientRect(); if (b.bottom > r.bottom + 1) bad.push(`${at}: no way on`); return bad; })); }
  assert.deepEqual(bad, []); assert.deepEqual(p.errors, []); await p.close();
});
