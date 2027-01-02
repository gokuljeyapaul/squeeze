// Squeeze as an app: it can be installed, starts with no connection, keeps what you have played, and updates itself whole.
import test, { after } from 'node:test';
import assert from 'node:assert/strict';
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { createRequire } from 'node:module';
import { existsSync, readFileSync } from 'node:fs';
import { extname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { COPY } from '../web/js/copy.js';

const { chromium } = createRequire(import.meta.url)('playwright'), root = fileURLToPath(new URL('../web/', import.meta.url));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.png': 'image/png' };
// A host that can be switched off, can publish a new version, and remembers what it was asked for.
const hosts = [];
async function host() {
  const h = { on: true, swap: {}, asked: [] }, s = createServer((q, r) => {
    if (!h.on) return q.socket.destroy(); const p = new URL(q.url, 'http://x').pathname.slice(1) || 'index.html'; h.asked.push(p);
    const b = h.swap[p] ?? (existsSync(join(root, p)) ? readFileSync(join(root, p)) : null); b === null ? r.writeHead(404).end() : r.writeHead(200, { 'content-type': TYPES[extname(p)] ?? 'application/octet-stream', 'cache-control': 'max-age=600' }).end(b);
  }); await new Promise(d => s.listen(0, '127.0.0.1', d)); h.url = `http://127.0.0.1:${s.address().port}/`; hosts.push(h); h.close = () => { s.closeAllConnections(); s.close(); }; return h;
}
const browser = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-gpu-watchdog'] }); after(async () => { await browser.close(); hosts.forEach(h => h.close()); });
const up = p => p.waitForFunction(() => window.game?.state === 'menu' && document.body.classList.contains('ready'), null, { timeout: 60000 });
const kept = p => p.evaluate(async () => (await (await caches.open('squeeze')).keys()).map(r => new URL(r.url).pathname.slice(1)));
const settled = async p => { let n = -1, same = 0; for (let i = 0; i < 80 && same < 4; i++) { await p.waitForTimeout(250); const m = (await kept(p)).length; same = m === n && m > 50 ? same + 1 : 0; n = m; } return kept(p); };
const size = f => { const b = readFileSync(join(root, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)]; };

test('it says what it is to a phone: a name, icons of the right size, and nothing fetched from anywhere else', async () => {
  const m = JSON.parse(readFileSync(join(root, 'app.webmanifest'), 'utf8')); assert.equal(m.name, COPY.title); assert.equal(m.start_url, './'); assert.equal(m.scope, './'); assert.ok(['fullscreen', 'standalone'].includes(m.display));
  for (const i of m.icons) assert.equal(size(i.src).join('x'), i.sizes); assert.ok(m.icons.some(i => i.sizes === '192x192')); assert.ok(m.icons.some(i => i.sizes === '512x512' && /maskable/.test(i.purpose)));
  const h = await host(), p = await browser.newPage(), away = []; p.on('request', r => { if (!r.url().startsWith(h.url) && /^http/.test(r.url())) away.push(r.url()); }); await p.route('**/vendor/**', () => {}); await p.goto(h.url + '?test', { waitUntil: 'commit' }); await p.waitForSelector('#index b');
  assert.deepEqual(size(await p.getAttribute('link[rel=apple-touch-icon]', 'href')), [180, 180]); assert.equal(await p.getAttribute('link[rel=manifest]', 'href'), 'app.webmanifest');
  assert.ok(await p.evaluate(async () => (await document.fonts.load('800 20px Overpass')).length > 0), 'its own lettering'); assert.deepEqual(away, []); await p.close(); h.close();
});

test('after one visit it starts with no connection, drives the saved job, and says so when a job is not saved', async () => {
  const h = await host(), c = await browser.newContext({ viewport: { width: 667, height: 375 } }), p = await c.newPage(); await p.goto(h.url + '?test&app&title'); await up(p); const got = await settled(p);
  for (const f of ['index.html', 'js/main.js', 'style.css', 'vendor/three.module.min.js', 'packs/index.json', 'fonts/overpass.woff2']) assert.ok(got.includes(f), f + ' is kept');
  const models = got.filter(f => f.startsWith('models/')); assert.ok(models.length > 3, 'the job on screen is kept'); assert.ok(!got.includes('models/lorry.glb') || !got.includes('models/ambulance.glb'), 'only what was needed');
  h.on = false; await p.reload(); await up(p); const job = await p.evaluate(() => game.plan.job);
  const other = await p.evaluate(async () => { for (const j of game.jobs) { const was = game.plan; if (!await game.take(j, 1)) return { j, note: document.getElementById('note').textContent, same: game.plan === was, busy: document.body.classList.contains('busy') }; } });
  assert.ok(other, 'some job is not saved'); assert.equal(other.note, COPY.app.missing); assert.ok(other.same); assert.equal(other.busy, false);
  assert.ok(await p.evaluate(() => { game.drive(); const z = [...game.sim.s]; game.pilot(() => [0, 0.5, 0]); game.frame(240); return Math.hypot(game.sim.s[0] - z[0], game.sim.s[1] - z[1]) > 0.5; }), `${job} drives`);
  // Back online the same job can be fetched.
  h.on = true; assert.ok(await p.evaluate(j => game.take(j, 1), other.j), other.j + ' comes once there is a connection'); await c.close(); h.close();
});

test('a new version arrives whole at the next opening, and only what changed is fetched', async () => {
  const h = await host(), c = await browser.newContext({ viewport: { width: 640, height: 360 } }), p = await c.newPage(); await p.goto(h.url + '?test&app&title'); await up(p); await settled(p);
  const copy = readFileSync(join(root, 'js/copy.js'), 'utf8').replace("tagline: 'You", "fresh: 'yes', tagline: 'You"), hash = b => createHash('sha256').update(b).digest('base64'), old = hash(readFileSync(join(root, 'js/copy.js'))), sw = readFileSync(join(root, 'sw.js'), 'utf8'); assert.ok(sw.includes(old), 'the list is up to date');
  // The list arrives before the file it speaks of: the old version must stay in charge.
  h.swap['sw.js'] = sw.replace(old, hash(copy)); await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); await r.update().catch(() => {}); await new Promise(d => setTimeout(d, 1500)); });
  await p.reload(); await up(p); assert.equal(await p.evaluate(async () => (await import('/js/copy.js')).COPY.fresh), undefined, 'not half a version');
  h.swap['js/copy.js'] = copy; h.asked.length = 0; await p.evaluate(async () => { const r = await navigator.serviceWorker.getRegistration(); const was = r.active; await r.update(); for (let i = 0; i < 150 && !(r.active !== was && r.active.state === 'activated'); i++) await new Promise(d => setTimeout(d, 100)); });
  assert.deepEqual([...new Set(h.asked)].sort(), ['js/copy.js', 'sw.js']); assert.equal(await p.evaluate(() => game.state), 'menu', 'the game in hand goes on'); await p.reload(); await up(p); assert.equal(await p.evaluate(async () => (await import('/js/copy.js')).COPY.fresh), 'yes');
  const keys = await p.evaluate(async () => (await (await caches.open('squeeze')).keys()).map(r => r.url).filter(u => u.includes('copy.js')).length); assert.equal(keys, 1, 'the old copy is thrown away'); await c.close(); h.close();
});

test('the title page offers to install it, tells iPhones how, and saves everything once installed', async () => {
  const h = await host(), c = await browser.newContext({ viewport: { width: 390, height: 844 } }), p = await c.newPage(); await p.goto(h.url + '?test&app&title'); await up(p); assert.equal(await p.isVisible('#install'), false, 'nothing to offer yet');
  await p.evaluate(() => { const e = new Event('beforeinstallprompt', { cancelable: true }); e.prompt = () => { window.asked = true; return Promise.resolve({ outcome: 'accepted' }); }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); dispatchEvent(e); });
  assert.equal(await p.textContent('#install'), COPY.app.install); await p.click('#install'); assert.equal(await p.evaluate(() => window.asked), true); await p.waitForFunction(() => !document.querySelector('#install').checkVisibility()); await c.close();
  const i = await browser.newContext({ viewport: { width: 390, height: 844 }, userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1' }), q = await i.newPage(); await q.goto(h.url + '?test&app&title'); await up(q); await q.click('#install'); assert.equal(await q.textContent('#sass'), COPY.app.how);
  const r = await i.newPage(); await r.addInitScript(() => Object.defineProperty(navigator, 'standalone', { value: true })); await r.goto(h.url + '?test&app&title'); await up(r); await settled(r);
  assert.match(await r.textContent('#install'), /^Save all: \d+ MB$/); await r.click('#install'); await r.waitForFunction(t => document.querySelector('#sass').textContent === t, COPY.app.kept, { timeout: 45000 });
  const list = Object.keys(JSON.parse(/FILES = (\{.*\});/.exec(readFileSync(join(root, 'sw.js'), 'utf8'))[1])); assert.deepEqual((await kept(r)).sort(), list.sort()); assert.equal(await r.isVisible('#install'), false); await i.close(); h.close();
});
