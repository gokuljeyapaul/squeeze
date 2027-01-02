// What a driver judges the gaps by: the whole windscreen, in true proportion, and a mark on the dashboard for each side of the vehicle.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
const SIZES = [['desktop', 1854, 926], ['laptop', 1280, 720], ['phone on its side', 844, 390], ['small phone on its side', 667, 375], ['phone', 390, 844], ['small phone', 360, 640], ['tablet on its side', 1180, 820], ['tablet', 820, 1180]];
const GAUGE = () => {
  const v = game.view, T = v.scene, c = v.cam, e = v.cockpit.eye, V = c.position.constructor, q = v.built.vehicle, w = innerWidth, h = innerHeight, at = (x, y, z) => { const a = v.car.localToWorld(new V(x, y, z)), f = a.clone().applyMatrix4(c.matrixWorldInverse).z < 0, p = a.project(c); return { x: (p.x + 1) / 2 * w, y: (1 - p.y) / 2 * h, f }; };
  const on = p => p.f && p.x > 0 && p.x < w && p.y > 0 && p.y < h, far = 400, o = at(e.x, e.y, -far), side = s => { const a = at(s * halfW, 0, -q.front - 60), b = at(s * halfW, 0, -q.front - 1.5), m = v.gauges?.[s > 0 ? 1 : 0], p = m && at(...m.position.toArray()); return { shown: !!p && on(p), off: p ? Math.abs((b.x - a.x) * (a.y - p.y) - (a.x - p.x) * (b.y - a.y)) / Math.hypot(b.x - a.x, b.y - a.y) : 99, p: p && [(p.x - o.x) / (at(e.x + far * 0.1, e.y, -far + e.z).x - at(e.x, e.y, -far + e.z).x) * 0.1, 0] }; };
  // Is the tab really in sight? Paint it, draw the cabin and count; then see whether a sign, a mirror or the phone lies over it.
  const W = Math.round(w), H = Math.round(h), rt = new v.finish.rt.constructor(W, H), bg = T.background, mask = c.layers.mask, old = v.gauges?.[0].material.color.getHex(); let px = new Uint8Array(W * H * 4); v.gauges?.[0].material.color.set('#00ff00'); T.background = null; v.sky.mesh.visible = false; c.layers.set(2); v.r.setRenderTarget(rt); v.r.setClearColor(0, 0); v.r.clear(); v.r.render(T, c); v.r.readRenderTargetPixels(rt, 0, 0, W, H, px); v.r.setRenderTarget(null); v.sky.mesh.visible = true; T.background = bg; c.layers.mask = mask; v.gauges?.[0].material.color.setHex(old); rt.dispose();
  const boxes = [...document.querySelectorAll('#nav, #grip, #pedals button, #dash, #top > div:first-child, #top button')].map(b => b.getBoundingClientRect()).filter(b => b.width).map(b => [b.left, b.right, b.top, b.bottom]); for (const m of v.mirrors) { const { x, y } = m.g.position, k = m.g.scale.y; boxes.push([x - k * m.aspect / 2, x + k * m.aspect / 2, h - y - k / 2, h - y + k / 2]); }
  const plain = s => { const m = v.gauges?.[s > 0 ? 1 : 0]; if (!m) return 0; const p = at(...m.position.toArray()); if (boxes.some(([l, r, t, b]) => p.x > l && p.x < r && p.y > t && p.y < b)) return 0; let n = 0; for (let y = -14; y <= 14; y++) for (let x = -14; x <= 14; x++) { const i = ((H - 1 - Math.round(p.y) + y) * W + Math.round(p.x) + x) * 4; if (px[i + 1] > 180 && px[i] < 90 && px[i + 2] < 90) n++; } return n; };
  const ahead = at(e.x, e.y, e.z - 10), right = at(e.x + 5, e.y, e.z - 10), halfW = Math.max(q.halfW, q.tow?.halfW ?? 0), down = at(e.x, e.y - 5, e.z - 10), deep = v.screenDepth ?? 1.05;
  return { left: { ...side(-1), plain: plain(-1) }, right: { ...side(1), plain: plain(1) }, even: (right.x - ahead.x) / (down.y - ahead.y), view: [ahead.x / (right.x - ahead.x) * 0.5, (w - ahead.x) / (right.x - ahead.x) * 0.5], need: [(q.halfW + e.x) / deep, (q.halfW - e.x) / deep] };
};

const open = async touch => {
  const p = await browser.newPage({ viewport: { width: 390, height: 844 }, hasTouch: touch, isMobile: touch }); await p.goto(base + '?test&job=taxi&shift=1'); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
  await p.evaluate(async f => { window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 60)); game.view.fixed = true; game.view.quality = 0; window.gauge = (0, eval)('(' + f + ')'); }, String(GAUGE)); return p;
};
const pages = { true: await open(true), false: await open(false) };
const jobs = await pages.true.evaluate(() => game.jobs);
for (const job of jobs) test(`${job}: you can judge both sides of the vehicle by eye, the same way on every screen`, async () => {
  const bad = [], seen = []; for (const p of Object.values(pages)) await p.evaluate(j => game.take(j, 1), job);
  const marks = [];
  for (const [name, width, height] of SIZES) {
    const p = pages[!/desktop|laptop/.test(name)]; await p.setViewportSize({ width, height }); await p.waitForTimeout(60);
    const r = await p.evaluate(() => { dispatchEvent(new Event('resize')); game.drive(); game.pilot(() => [0, 0, 1]); game.frame(6); game.view.snap = true; game.view.draw(game.sim, 0.016); return gauge(); });
    seen.push(`${name}: sees ${r.view.map(x => Math.round(Math.atan(x) * 57.3) + '\u00b0').join(' left, ')} right; marks off by ${r.left.off.toFixed(1)} and ${r.right.off.toFixed(1)} px`);
    for (const s of ['left', 'right']) { if (!r[s].shown) bad.push(`${name}: no ${s} mark in view`); else if (r[s].plain < 8) bad.push(`${name}: the ${s} mark is covered (${r[s].plain} px)`); if (r[s].off > Math.max(4, width * 0.005)) bad.push(`${name}: the ${s} mark is ${r[s].off.toFixed(0)} px from the line your wheels will take`); }
    if (Math.abs(r.even - 1) > 0.02) bad.push(`${name}: stretched ${r.even.toFixed(2)}`); marks.push([r.left.p?.[0], r.right.p?.[0]]);
    if (width > height * 1.6) { if (r.view[0] < r.need[0]) bad.push(`${name}: the left end of the windscreen is cut off`); if (r.view[1] < Math.min(1.75, r.need[1])) bad.push(`${name}: the right end of the windscreen is cut off`); }
  }
  for (const k of [0, 1]) if (Math.max(...marks.map(m => m[k])) - Math.min(...marks.map(m => m[k])) > 0.02) bad.push(`the ${k ? 'right' : 'left'} mark moves between screens`);
  console.log(job + '\n  ' + seen.join('\n  ')); assert.deepEqual(bad, []);
});

// And the marks tell the truth: a post whose edge lines up just outside a mark is missed, and one just inside it is touched.
for (const job of jobs) test(`${job}: a post outside the yellow tab is missed, one inside it is touched`, async () => {
  const p = pages.false; await p.setViewportSize({ width: 1280, height: 720 }); await p.evaluate(j => game.take(j, 1), job);
  const got = await p.evaluate(() => {
    dispatchEvent(new Event('resize')); game.drive(); game.view.snap = true; game.view.draw(game.sim, 0.016); const v = game.view, c = v.cam, sim = game.sim, V = c.position.constructor, out = {};
    for (const k of [0, 1]) {
      // From the eye, through the tab on the screen, down to the road.
      const q = v.gauges[k].getWorldPosition(new V()).project(c), far = new V(q.x, q.y, 0.9).unproject(c), eye = v.car.worldToLocal(c.position.clone()), to = v.car.worldToLocal(far).sub(eye), t = -eye.y / to.y, x = eye.x + to.x * t, side = k ? 1 : -1;
      for (const off of [0.06, -0.06]) {
        const s = sim.s, was = s.slice(), obs = sim.obs.slice(), o = sim.obs, h = s[2], at = [x + side * (0.3 + off), -s[11] - 6]; for (let i = 0; i < sim.nObs; i++) o[i * 6] = o[i * 6 + 1] = 9e4 + i * 50;
        o.set([s[0] + at[0] * Math.cos(h) + at[1] * Math.sin(h), s[1] - at[0] * Math.sin(h) + at[1] * Math.cos(h), 0.3, 0.3, h], 0); s[3] = 2; out.wind = Math.max(out.wind ?? 0, Math.hypot(s[29], s[30])); s[29] = s[30] = 0; let hit = 0; const len = s[11] + s[12] + (s[18] ? s[18] + s[22] : 0) + 8; for (let i = 0; i < len / 2 * 60 && !hit; i++) { hit = sim.e.omd_step(sim.pS, s.length, sim.pO, sim.nObs * 6, 0, 0, 0, 0, 0, 1 / 60); s[3] = 2; }
        out[`${k ? 'right' : 'left'} ${off > 0 ? 'outside' : 'inside'}`] = hit !== 0; s.set(was); sim.obs.set(obs);
      }
    }
    return out;
  });
  const { wind, ...sides } = got; console.log(`${job}: side wind ${wind.toFixed(2)} taken away`); assert.deepEqual(sides, { 'left outside': false, 'left inside': true, 'right outside': false, 'right inside': true });
});
