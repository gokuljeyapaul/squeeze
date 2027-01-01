// Records the game's own sound to a buffer in a real browser and measures it.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createRequire } from 'node:module';
import { serve } from '../scripts/serve.mjs';

const { chromium } = createRequire(import.meta.url)('playwright');
const server = await serve(), base = `http://127.0.0.1:${server.address().port}/`;
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog', '--autoplay-policy=no-user-gesture-required'] });
after(async () => { await browser.close(); server.close(); });
const p = await browser.newPage(); await p.goto(base + 'credits.html');
await p.evaluate(async () => {
  const { Audio } = await import('/js/audio.js');
  // Play `secs` seconds, calling `drive(audio, t)` thirty times a second, and measure the last part.
  window.record = async (secs, setup, drive, from = 0.5) => {
    const rate = 32000, c = new OfflineAudioContext(2, secs * rate, rate), a = new Audio(() => c); a.start(); await setup(a); for (let t = 1 / 32; t < secs; t += 1 / 32) c.suspend(t).then(() => { drive(a, t); c.resume(); }); drive(a, 0);
    const b = await c.startRendering(), L = b.getChannelData(0).slice(from * rate), R = b.getChannelData(1).slice(from * rate), rms = x => Math.sqrt(x.reduce((n, v) => n + v * v, 0) / x.length), n = 8192, bins = [];
    // Energy in bands, by Goertzel.
    const band = (lo, hi, step) => { let e = 0, k = 0; for (let f = lo; f < hi; f = step ? f + step : f * 1.06) { const w = 2 * Math.cos(2 * Math.PI * f / rate); for (let s0 = 0; s0 + n < L.length; s0 += n * 2) { let p1 = 0, p2 = 0; for (let i = 0; i < n; i++) { const q = L[s0 + i] * (0.5 - 0.5 * Math.cos(2 * Math.PI * i / n)) + w * p1 - p2; p2 = p1; p1 = q; } e += p1 * p1 + p2 * p2 - w * p1 * p2; k++; } } return e / k; };
    let peak = 0; for (const x of [L, R]) for (const v of x) peak = Math.max(peak, Math.abs(v)); return { l: rms(L), r: rms(R), peak, low: band(20, 90), mid: band(250, 1200), high: band(2500, 9000), tones: band(581, 600, 3) + band(803, 820, 3), ok: L.every(Number.isFinite) };
  };
});
const rec = (secs, setup, drive, from) => p.evaluate(`record(${secs}, ${setup}, ${drive}, ${from ?? 0.5})`);

test('every vehicle is heard idling and pulling away, louder under load, and never distorts', async () => {
  for (const kind of ['small', 'car', 'van', 'diesel']) {
    const idle = await rec(2, `a => a.set('${kind}', {})`, `a => a.run({ live: true })`), pull = await rec(2, `a => a.set('${kind}', {})`, `(a, t) => a.run({ live: true, speed: t * 3, throttle: 1 })`);
    assert.ok(idle.ok && idle.l > 0.01, `${kind} idles at ${idle.l}`); assert.ok(pull.l > idle.l * 1.25, `${kind}: ${pull.l} under load, ${idle.l} idle`); assert.ok(pull.peak < 0.99, `${kind} peaks at ${pull.peak}`);
  }
});
test('the engine climbs through its gears, and a bus growls lower than a hatchback', async () => {
  const r = await p.evaluate(async () => { const { revs } = await import('/js/audio.js'), run = k => Array.from({ length: 60 }, (_, i) => revs(k, i * 0.35, 1)); return { bus: run('diesel'), hatch: run('small') }; });
  for (const k of ['bus', 'hatch']) { const drops = r[k].filter((q, i) => i && q.hz < r[k][i - 1].hz - 1), gears = new Set(r[k].map(q => q.gear)).size; assert.ok(gears >= 4 && drops.length === gears - 1, `${k}: ${gears} gears, ${drops.length} drops`); }
  assert.ok(Math.max(...r.bus.map(q => q.hz)) < Math.max(...r.hatch.map(q => q.hz)) * 0.6);
});
test('rain, wet tyres, speed, sliding, passing traffic and the siren each add their own sound', async () => {
  const base = await rec(2, `a => a.set('car', {})`, `a => a.run({ live: true, speed: 12 })`), at = (scene, more = '') => rec(2, `a => a.set('car', ${scene})`, `a => a.run({ live: true, speed: 12 ${more} })`);
  const rain = await at('{ rain: 1, wet: true }'), slide = await at('{}', ', slide: 1'), siren = await at('{ siren: true }'), still = await rec(2, `a => a.set('car', {})`, `a => a.run({ live: true, speed: 0 })`);
  assert.ok(rain.high > base.high * 3, 'rain'); assert.ok(slide.l > base.l * 1.3, `sliding: ${slide.l}, ${base.l} without`); assert.ok(siren.tones > base.tones * 5, `siren: its two notes at ${siren.tones}, ${base.tones} without`); assert.ok(base.mid > still.mid, 'road noise');
  const left = await at('{}', ', near: [{ side: -1, away: 3, speed: 12, closing: 5 }]'); assert.ok(left.l > left.r * 1.15, `a car on the left: ${left.l} left, ${left.r} right`);
});
test('the wind can be heard from the seat', async () => {
  const calm = await rec(3, `a => a.set('car', {})`, `a => a.run({ live: true, speed: 3 })`), wind = await rec(3, `a => a.set('car', { wind: 1 })`, `a => a.run({ live: true, speed: 3 })`); assert.ok(wind.mid > calm.mid * 1.5, `wind ${wind.mid}, calm ${calm.mid}`);
});
test('every single sound is loud enough to hear and does not distort', async () => {
  for (const cue of ['air', 'thunder', 'moo', 'crash', 'scuff', 'thud', 'doors', 'honk', 'beep', 'tap', 'chime', 'ticket', 'blues', 'win', 'bird', 'cricket', 'wipe', 'fill']) { const r = await rec(1.2, 'a => {}', `(a, t) => { if (!t) a.${cue}(); }`, 0); assert.ok(r.ok && r.peak > (/bird|cricket/.test(cue) ? 0.004 : 0.04), `${cue} peaks at ${r.peak}`); assert.ok(r.peak < 1, `${cue} distorts at ${r.peak}`); }
});
test('mute is silent, and so is a car nobody is driving', async () => {
  const m = await rec(1.5, `a => { a.set('diesel', { rain: 1, town: true }); a.mute(true); }`, `a => a.run({ live: true, speed: 9, throttle: 1 })`, 0.8), off = await rec(1.5, `a => {}`, `a => a.run({ live: false })`, 0.8); assert.ok(m.peak < 0.002, `muted peaks at ${m.peak}`); assert.ok(off.peak < 0.002);
});
test('in the game the sound follows the job, the weather and the next turn, and the horn works', async () => {
  const g = await browser.newPage(); g.errors = []; g.on('pageerror', e => g.errors.push(e.message)); await g.goto(base + '?test&job=bus&shift=8'); await g.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 });
  assert.equal(await g.textContent('#sound'), 'Mute'); await g.evaluate(() => { window.said = []; game.audio.say = w => (said.push(w), true); }); await g.click('#play'); const r = await g.evaluate(() => { const a = game.audio; game.frame(120); game.hear(); return { kind: a.kind, scene: a.scene, state: a.ctx?.state, said }; });
  assert.equal(r.kind, 'diesel'); assert.ok(r.scene.storm && r.scene.rain && r.scene.town); assert.equal(r.state, 'running'); assert.match(r.said[0], /(left|right|pull in|stop)/i);
  const horn = await g.evaluate(() => { let n = 0; game.audio.beep = () => n++; dispatchEvent(new KeyboardEvent('keydown', { code: 'KeyH' })); return n; }); assert.equal(horn, 1);
  await g.click('#sound'); assert.equal(await g.textContent('#sound'), 'Unmute'); assert.deepEqual(g.errors, []); await g.close();
});

// Windows. `open` is how far down the glass is: 0 shut, 1 right down.
const street = (open, more = '') => rec(4, `async a => { a.set('car', { town: true, birds: true }); await a.load?.(); }`, `a => a.run({ live: true, speed: 9, open: ${open}, near: [{ side: -1, away: 5, speed: 12, closing: 3 }] ${more} })`, 1);
test('with the window up you hear the engine and little else; with it down, the street comes in', async () => {
  // The same engine at the same speed with nothing outside at all, to hold both against.
  const engine = await rec(4, `a => { a.set('car', {}); a.outer.disconnect(); }`, `a => a.run({ live: true, speed: 9, open: 0 })`, 1), up = await street(0), down = await street(1), say = k => `${k}: engine ${engine[k]}, shut ${up[k]}, open ${down[k]}`; console.log(['low', 'mid', 'high', 'l'].map(say).join('\n'));
  assert.ok(up.mid < engine.mid * 1.25 && up.l < engine.l * 1.25, `shut, it is the engine: ${say('mid')}`); assert.ok(down.mid > engine.mid * 2.5, say('mid')); assert.ok(down.high > up.high * 20, say('high')); assert.ok(down.l > up.l * 1.25, say('l')); assert.ok(down.peak < 0.99, `peaks at ${down.peak}`);
});
test('a horn outside is sharp through an open window, and a dull sound through a shut one', async () => {
  const horn = open => rec(2, `async a => { a.set('car', {}); await a.load?.(); }`, `(a, t) => { a.run({ live: true, open: ${open} }); if (Math.abs(t - 1) < 0.01) a.honk(false, { side: -0.8, away: 6 }); }`, 1), up = await horn(0), down = await horn(1);
  assert.ok(down.mid > up.mid * 8, `${down.mid} open, ${up.mid} shut`); assert.ok(down.l > down.r * 1.3, `it is on your left: ${down.l}, ${down.r}`);
});
test('town, mountain, night and rain each sound like themselves with the window down', async () => {
  const at = scene => rec(4, `async a => { a.set('car', ${scene}); await a.load?.(); window.beds = Object.entries(a.beds ?? {}); }`, `a => { a.run({ live: true, open: 1 }); window.levels = a.bedLevels?.(); }`, 1).then(async r => ({ ...r, on: await p.evaluate(() => Object.entries(window.levels ?? {}).filter(l => l[1] > 0.02).map(l => l[0]).sort()) }));
  const town = await at('{ town: true, birds: true }'), hill = await at('{ birds: true }'), night = await at('{ crickets: true }'), wet = await at('{ town: true, rain: 1 }');
  assert.ok(town.on.includes('city') && town.on.includes('birds'), town.on.join()); assert.ok(hill.on.includes('stream') && hill.on.includes('birds') && !hill.on.includes('city'), hill.on.join()); assert.ok(night.on.includes('crickets') && !night.on.includes('birds'), night.on.join()); assert.ok(wet.on.includes('rain') && !wet.on.includes('birds'), wet.on.join());
});
test('the Window button and the O key work the window, it stays as you left it, and a honk can be seen', async () => {
  const g = await browser.newPage(); g.errors = []; g.on('pageerror', e => g.errors.push(e.message)); await g.goto(base + '?test&job=taxi&shift=2'); await g.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 }); await g.evaluate(() => { const d = game.view.draw.bind(game.view); window.look = dt => d(game.sim, dt, false); game.view.draw = () => {}; game.view.quality = 0; });
  await g.click('#play'); await g.evaluate(() => { game.sim.step = () => 0; }); assert.equal(await g.textContent('#pane'), 'Window: up'); await g.click('#pane'); assert.equal(await g.textContent('#pane'), 'Window: down'); await g.waitForFunction(() => game.view.pane === 1, null, { timeout: 20000 });
  await g.keyboard.press('o'); assert.equal(await g.textContent('#pane'), 'Window: up'); await g.keyboard.press('o');
  const seen = await g.evaluate(() => { const before = game.view.honks.length, i = game.honk(); look(0.1); return { before, i, after: game.view.honks.length, shown: game.view.toots.filter(s => s.visible).length }; }); assert.ok(seen.i >= 0, 'somebody honks'); assert.equal(seen.after, seen.before + 1); assert.ok(seen.shown >= 1);
  await g.evaluate(() => { for (let i = 0; i < 20; i++) look(0.1); }); assert.equal(await g.evaluate(() => game.view.toots.filter(s => s.visible).length), 0, 'and it fades');
  await g.reload({ timeout: 90000 }); await g.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 }); assert.equal(await g.textContent('#pane'), 'Window: down'); assert.deepEqual(g.errors, []); await g.close();
});

test('without its recordings the game still runs, and other horns are made on the spot', async () => {
  const g = await browser.newPage(), errors = []; g.on('pageerror', e => errors.push(e.message)); await g.route('**/sounds/*', r => r.abort()); await g.goto(base + '?test&job=taxi&shift=2'); await g.waitForFunction(() => window.game?.state === 'menu', null, { timeout: 60000 }); await g.evaluate(() => { game.view.draw = () => {}; }); await g.click('#play');
  const r = await g.evaluate(() => { let hoots = 0; const h = game.audio.hoot.bind(game.audio); game.audio.hoot = d => { hoots++; h(d); }; const i = game.honk(80); for (let k = 0; k < 20; k++) game.audio.run({ live: true, speed: 9, open: 1 }); return { i, hoots, clips: Object.keys(game.audio.clips).length }; });
  assert.ok(r.i >= 0); assert.equal(r.clips, 0); assert.equal(r.hoots, 1); assert.deepEqual(errors, []); await g.close();
});
