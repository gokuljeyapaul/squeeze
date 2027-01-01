// The phone on the dashboard is in plain sight in every vehicle on every screen: nothing in the cabin
// in front of it, nothing from the display on top of it.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
const SIZES = [['small phone', 360, 640], ['phone', 390, 844], ['phone on its side', 844, 390], ['small phone on its side', 667, 375], ['tablet', 820, 1180], ['tablet on its side', 1180, 820], ['laptop', 1280, 720], ['desktop', 1854, 926], ['big desktop', 1920, 1080], ['very wide', 2200, 900]];

const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
await p.goto(base + '?test&job=bus&shift=3'); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
await p.evaluate(async () => { window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 60)); game.view.fixed = true; game.view.quality = 0; const s = document.querySelector('#weather'); s.value = 'rain'; s.dispatchEvent(new Event('change')); await new Promise(r => setTimeout(r, 200)); while (document.body.classList.contains('busy') || game.plan.weather !== 'rain') await new Promise(r => setTimeout(r, 50)); });
const JOBS = await p.evaluate(() => game.jobs);
for (const job of JOBS) test(`${job}: the phone can be read on every screen`, async () => {
  const found = [];
  if (job !== 'bus') await p.evaluate(j => game.take(j, 1), job);
  for (const [name, width, height] of SIZES) {
    await p.setViewportSize({ width, height }); await p.waitForTimeout(80);
    await p.evaluate(() => dispatchEvent(new Event('resize'))); found.push(...await p.evaluate(size => {
      const bad = [], v = game.view; game.drive(); game.pilot(() => [0, 0, 1]); game.frame(6); v.draw(game.sim, 1 / 60); const c = v.phone.corners(v.cam, innerWidth, innerHeight), box = { l: Math.min(...c.map(q => q.x)), r: Math.max(...c.map(q => q.x)), t: Math.min(...c.map(q => q.y)), b: Math.max(...c.map(q => q.y)) };
      if (box.l < 0 || box.t < 0 || box.r > innerWidth || box.b > innerHeight) bad.push('off screen'); if (box.b - box.t < 100) bad.push(`only ${Math.round(box.b - box.t)} px tall`);
      const over = [...document.querySelectorAll('#nav, #grip, #pedals button, #dash, #top > div:first-child, #top button')].map(e => [e.id || e.textContent, e.getBoundingClientRect()]).map(([n, r]) => ({ n, l: r.left, r: r.right, t: r.top, b: r.bottom }));
      for (const m of v.mirrors) { const { x, y } = m.g.position, k = m.g.scale.y; over.push({ n: m.name + ' mirror', l: x - k * m.aspect / 2, r: x + k * m.aspect / 2, t: innerHeight - y - k / 2, b: innerHeight - y + k / 2 }); }
      for (const q of over) if (q.r > q.l && Math.min(q.r, box.r) - Math.max(q.l, box.l) > 1 && Math.min(q.b, box.b) - Math.max(q.t, box.t) > 1) bad.push(`${q.n} covers it`);
      // Ask the picture itself: paint the glass magenta, draw, and see whether every part of it arrives on the screen.
      const glass = v.phone.screen.material, map = glass.map, gl = v.r.getContext(), dpr = v.r.getPixelRatio(); glass.map = null; glass.color.set('#ff00ff'); glass.needsUpdate = true;
      for (const turn of [-1, 0, 1]) {
        game.sim.s[4] = turn * game.sim.s[4] || turn * 0.6; v.draw(game.sim, 0); const px = new Uint8Array(4); let n = 0;
        for (const a of [0.08, 0.5, 0.92]) for (const b of [0.06, 0.28, 0.5, 0.72, 0.94]) { const x = box.l + (box.r - box.l) * a, y = box.t + (box.b - box.t) * b; gl.readPixels(Math.round(x * dpr), Math.round((innerHeight - y) * dpr), 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, px); if (!(px[0] > 130 && px[2] > 130 && px[1] < 110)) n++; }
        if (n) bad.push(`${n} of 15 points covered with the wheel at ${turn}`);
      }
      game.sim.s[4] = 0; glass.map = map; glass.color.set('#ffffff'); glass.needsUpdate = true;
      return bad.map(b => `${size}: ${b}`);
    }, name));
  }
  assert.deepEqual(found, []);
});
