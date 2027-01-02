// The title page: what Squeeze is and who you can be, shown while the game loads and from the menu later.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';
import { COPY } from '../web/js/copy.js';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
const jobs = Object.keys(COPY.intro.jobs).map(j => COPY.intro.names?.[j] ?? COPY.job[j].name);
const shown = p => p.evaluate(() => { const e = document.querySelector('#intro'); return !!e && getComputedStyle(e).display !== 'none'; });

test('while the game loads, the page says what Squeeze is and shows every job', async () => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }), held = []; let hold = true;
  await p.route('**/models/*.glb', r => hold ? held.push(r) : r.continue());
  await p.goto(base + '?test'); assert.ok(await shown(p), 'a title page while loading');
  assert.equal(await p.textContent('#intro h1'), COPY.title); assert.equal(await p.textContent('#intro-what'), COPY.intro.what);
  assert.deepEqual(await p.locator('#index b').allTextContents(), jobs);
  await p.waitForFunction(() => { const l = [...document.querySelectorAll('#index img')]; return l.length === 9 && l.every(i => i.complete && i.naturalWidth > 100); }, null, { timeout: 10000 });
  assert.ok((await p.textContent('#loading')).length > 5); assert.equal(await p.isVisible('#intro-close'), false, 'nothing to close yet');
  await p.waitForFunction(() => document.body.classList.contains('busy'), null, { timeout: 30000 });
  const early = await p.evaluate(() => document.querySelector('#bar').value);
  hold = false; const half = held.splice(0, Math.ceil(held.length / 2)); await Promise.all(half.map(r => r.continue()));
  await p.waitForFunction(v => document.querySelector('#bar').value > v, early, { timeout: 30000 }); assert.ok(await shown(p), 'still loading');
  await Promise.all(held.map(r => r.continue())); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
  assert.equal(await shown(p), false, 'makes way for the menu'); await p.close();
});

test('it is there before the game itself has arrived', async () => {
  const p = await browser.newPage(); await p.route('**/vendor/**', () => {}); await p.goto(base + '?test', { waitUntil: 'commit' });
  await p.waitForFunction(n => document.querySelectorAll('#index b').length === n, jobs.length, { timeout: 5000 }); assert.ok(await shown(p)); await p.close();
});

for (const [name, width, height, touch] of [['small phone', 360, 640, 1], ['phone', 390, 844, 1], ['phone on its side', 844, 390, 1], ['tablet', 820, 1180, 1], ['laptop', 1280, 720, 0], ['desktop', 1920, 1080, 0]])
  test(`${name}: everything on it fits, and nothing overlaps`, async () => {
    const p = await browser.newPage({ viewport: { width, height }, hasTouch: !!touch, isMobile: !!touch }); await p.route('**/vendor/**', () => {}); await p.goto(base + '?test', { waitUntil: 'commit' });
    await p.waitForFunction(() => document.querySelectorAll('#index img').length === 9 && [...document.querySelectorAll('#index img')].every(i => i.complete)); await p.waitForTimeout(150);
    const longest = [...COPY.intro.sass, ...Object.values(COPY.intro.jobs)].reduce((a, b) => a.length > b.length ? a : b); await p.evaluate(t => { const e = document.querySelector('#sass'); e.textContent = t; new MutationObserver(() => { if (e.textContent !== t) e.textContent = t; }).observe(e, { childList: true }); }, longest);
    for (const k of [0.4, 1, 'ready']) { await p.evaluate(async k => { const m = await import('/js/intro.js'); if (k === 'ready') { document.body.classList.add('title'); m.ready(() => {}); const e = document.querySelector('#install'); e.hidden = false; e.textContent = 'Save all: 88 MB'; } else m.progress(k, ''); }, k); await p.waitForTimeout(k === 'ready' ? 1200 : 450); const bad = await p.evaluate(() => {
      const bad = [], all = [...document.querySelectorAll('#intro .jaws, #intro .tag, #intro-what, #sass, #index li, #warm, #intro-foot button')].filter(e => e.offsetParent).map(e => [e.id || e.textContent.slice(0, 18), e.getBoundingClientRect()]);
      all.forEach(([n, a], i) => { if (a.left < 0 || a.top < 0 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) bad.push(n + ' off screen'); for (const [m, b] of all.slice(i + 1)) if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 1 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 1) bad.push(`${n} covers ${m}`); });
      for (const e of document.querySelectorAll('#index b, #intro-what, #sass, #intro-foot button')) if (e.offsetParent && e.scrollWidth > e.clientWidth + 1 && getComputedStyle(e).display !== 'inline') bad.push(e.textContent + ' is cut off');
      return bad;
    });
    assert.deepEqual(bad, [], String(k)); } await p.close();
  });

test('the menu opens it again, and Escape or Close goes back', async () => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto(base + '?test'); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
  // Drawing in software keeps the page busy; this test is about the buttons, so nothing is drawn.
  await p.evaluate(() => { game.view.draw = () => {}; });
  await p.click('#about', { timeout: 5000 }); assert.ok(await shown(p)); assert.equal(await p.isVisible('#loading'), false, 'nothing is loading now');
  await p.keyboard.press('Escape'); assert.equal(await shown(p), false); await p.click('#about'); await p.click('#intro-close'); assert.equal(await shown(p), false);
  await p.click('#play'); assert.equal(await p.evaluate(() => game.state), 'drive'); await p.close();
});

const ready = p => p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 }), still = p => p.evaluate(() => { game.view.draw = () => {}; });
test('the title waits for you, and the driver you pick is the one who gets in', async () => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto(base + '?test&title'); assert.equal(await p.isVisible('#get-in'), false, 'nothing to get into yet');
  await p.click('#index button[data-job=bus]'); assert.equal(await p.textContent('#sass'), COPY.intro.jobs.bus); await ready(p); await still(p); assert.ok(await shown(p), 'it waits');
  assert.ok(await p.isVisible('#get-in')); assert.equal(await p.isVisible('#loading'), false); await p.click('#get-in'); await p.waitForFunction(() => game.plan.job === 'bus' && !document.body.classList.contains('title') && !document.body.classList.contains('busy'), null, { timeout: 60000 });
  assert.equal(await shown(p), false); assert.equal(await p.evaluate(() => game.state), 'menu'); await p.close();
});
test('no licence yet takes you to the driving school; Enter gets in', async () => {
  const p = await browser.newPage({ viewport: { width: 1280, height: 720 } }); await p.goto(base + '?test&title'); await ready(p); await still(p); await p.click('#learn');
  await p.waitForFunction(() => game.plan.job === 'learn-car' && !document.body.classList.contains('busy'), null, { timeout: 60000 }); assert.equal(await shown(p), false); await p.close();
  const q = await browser.newPage(); await q.goto(base + '?test&title'); await ready(q); await still(q); await q.keyboard.press('Enter'); assert.equal(await shown(q), false); assert.equal(await q.evaluate(() => game.state), 'menu'); await q.close();
});
test('the lines keep the voice of the game', () => { for (const t of [...COPY.intro.sass, ...Object.values(COPY.intro.jobs)]) { assert.ok(!/!/.test(t)); for (const s of t.split('.')) assert.ok(s.trim().split(/\s+/).length <= 14, t); } assert.ok(COPY.intro.sass.length >= 6); });
