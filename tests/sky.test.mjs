// What the weather looks like from the seat: snow that lies, rain on the glass, wipers that clear it, trees in the wind.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] });
after(async () => { await browser.close(); server.close(); });
const p = await browser.newPage({ viewport: { width: 480, height: 300 } }), errors = [];
p.on('pageerror', e => errors.push(e.message)); p.on('console', m => { if (/GL_INVALID|Shader Error/.test(m.text())) errors.push(m.text().slice(0, 400)); });
await p.goto(base + '?test&job=taxi&shift=2'); await p.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
await p.evaluate(async () => {
  window.requestAnimationFrame = () => 0; await new Promise(r => setTimeout(r, 60)); const v = game.view; v.fixed = true; v.quality = 1; v.resize();
  window.pick = async w => { const s = document.querySelector('#weather'); s.value = w; s.dispatchEvent(new Event('change')); while (document.body.classList.contains('busy') || game.plan.weather !== w) await new Promise(r => setTimeout(r, 50)); game.drive(); v.chase = v.top = false; v.snap = v.snap2 = true; };
  // Brightness and grain of the part of the picture you look through.
  window.look = (dt = 1 / 60, all = false) => { v.draw(game.sim, dt); const gl = v.r.getContext(), W = gl.drawingBufferWidth, H = gl.drawingBufferHeight, w = all ? W : Math.round(W * 0.3), h = all ? H : Math.round(H * 0.22), b = new Uint8Array(w * h * 4); gl.readPixels(all ? 0 : Math.round(W * 0.4), all ? 0 : Math.round(H * 0.46), w, h, gl.RGBA, gl.UNSIGNED_BYTE, b); return b; };
  window.mean = b => { let s = 0; for (let i = 0; i < b.length; i += 4) s += b[i] + b[i + 1] + b[i + 2]; return s / b.length * 4 / 3; };
  window.apart = (a, b) => { let d = 0; for (let i = 0; i < a.length; i++) d += Math.abs(a[i] - b[i]); return d / a.length; };
});
test('you can choose the weather on the menu, and the shift starts in it', async () => {
  const all = await p.evaluate(() => [...document.querySelector('#weather').options].map(o => o.text)); for (const w of ['Sunny', 'Rain', 'Snow', 'Windy', 'Thunderstorm']) assert.ok(all.includes(w), `${w} in ${all}`);
  assert.equal(await p.evaluate(async () => { await pick('snow'); return game.plan.weather + game.view.T.snow; }), 'snow1');
});
test('snow lies on the ground and not on a sunny day, and keeps falling', async () => {
  const r = await p.evaluate(async () => { const v = game.view, ground = () => { v.top = true; v.screen.off = 0; const g = look(); v.top = false; return mean(g); }; await pick('snow'); const snow = ground(), a = look(), t0 = mean(a); game.view.draw(game.sim, 0.2); const moved = apart(a, look()), falling = !!v.drops; await pick('clear'); return { snow, sun: ground(), moved, falling, still: !v.drops, t0 }; });
  assert.ok(r.snow > r.sun + 25, JSON.stringify(r)); assert.ok(r.falling && r.still); assert.ok(r.moved > 0.5);
});
test('rain gathers on the windscreen, and the wipers sweep it off', async () => {
  const r = await p.evaluate(async () => {
    await pick('rain'); const v = game.view, g = v.screen, was = [g.arms[0].rotation.z]; const clean = () => { g.mesh.visible = false; const b = look(0); g.mesh.visible = true; return b; };
    g.set(0); for (let i = 0; i < 60; i++) g.update(0.2); const dirty = apart(clean(), look(0)); g.set(1); let angles = []; for (let i = 0; i < 60; i++) { g.update(0.1); angles.push(g.arms[0].rotation.z); } const wiped = apart(clean(), look(0));
    return { dirty, wiped, swing: Math.max(...angles) - Math.min(...angles), turns: g.turns };
  });
  assert.ok(r.dirty > 3, JSON.stringify(r)); assert.ok(r.wiped < r.dirty * 0.6, JSON.stringify(r)); assert.ok(r.swing > 1.2 && r.turns >= 2, JSON.stringify(r));
});
test('the wipers start by themselves in the wet, and have their own switch', async () => {
  const r = await p.evaluate(async () => { await pick('snow'); const b = document.querySelector('#wipers'), out = [b.hidden, b.textContent, game.view.screen.speed]; for (let i = 0; i < 3; i++) { b.click(); out.push(b.textContent, game.view.screen.speed); } await pick('clear'); return [...out, b.hidden, game.view.screen.speed]; });
  assert.equal(r[0], false); assert.ok(r[2] > 0); assert.equal(new Set([r[1], r[3], r[5]]).size, 3); assert.ok([r[4], r[6]].includes(0)); assert.equal(r[7], r[1]); assert.equal(r[9], true); assert.equal(r[10], 0);
});
test('trees bend in the wind', async () => {
  // Only the trees may move between the two pictures: the sky and the flying leaves are hidden.
  const r = await p.evaluate(async () => { await pick('wind'); const v = game.view, w = v.weather, sway = () => { v.t = 40; const a = look(0, true); v.t = 41.4; return apart(a, look(0, true)); }; v.chase = true; v.drops.visible = v.sky.mesh.visible = false; look(0); const wind = sway(), blow = Math.hypot(v.air.value.x, v.air.value.y); v.weather = null; look(0); const calm = sway(); v.weather = w; v.sky.mesh.visible = true; v.chase = false; return { wind, calm, blow }; });
  assert.ok(r.blow > 5, JSON.stringify(r)); assert.ok(r.wind > r.calm * 1.5 && r.wind > 0.03, JSON.stringify(r));
});
test('none of the weather breaks a shader', async () => { for (const w of ['dusk', 'night', 'mist', 'storm']) await p.evaluate(async w => { await pick(w); look(); }, w); assert.deepEqual(errors, []); });
