// Squeeze as an app: installing it, keeping it on the device, and bringing in a new version.
import { COPY } from './copy.js';

const ASK = new URLSearchParams(location.search), c = COPY.app, b = document.getElementById('install'), sw = navigator.serviceWorker;
const inside = navigator.standalone || ['fullscreen', 'standalone'].some(m => matchMedia(`(display-mode: ${m})`).matches) && !document.fullscreenElement;
const apple = /iPhone|iPad|iPod/.test(navigator.userAgent) || /Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1;
let tell = () => {}, offer = null; const show = (t, act) => { b.textContent = t; b.hidden = !t; b.onclick = act; };
// `say` puts a line in the speech bubble on the title page.
export function installer(say) { tell = say; }
if (apple && !inside) show(c.install, () => tell(c.how));
addEventListener('beforeinstallprompt', e => { e.preventDefault(); if (inside) return; offer = e; show(c.install, async () => { const o = offer; offer = null; show(''); o.prompt(); if ((await o.userChoice).outcome !== 'accepted') { offer = o; } }); });
addEventListener('appinstalled', () => { show(''); tell(c.done); });

const lost = async () => { const r = await fetch('sw.js', { cache: 'no-cache' }).catch(() => fetch('sw.js', { cache: 'force-cache' })), all = JSON.parse(/FILES = (\{.*\});/.exec(await r.text())[1]), have = new Set((await (await caches.open('squeeze')).keys()).map(k => k.url)); return Object.entries(all).filter(([f, [h]]) => !have.has(new URL(`${f}?is=${encodeURIComponent(h)}`, document.baseURI).href)); };
// Installed, it offers to save every job at once; otherwise each one is saved the first time you play it.
async function whole() {
  const left = await lost(), mb = l => Math.ceil(l.reduce((n, [, [, s]]) => n + s, 0) / 1e6); if (!left.length) return; navigator.storage?.persist?.();
  show(c.save(mb(left)), async () => { b.disabled = true; try { for (let i = 0; i < left.length; i++) { b.textContent = c.saving(Math.round(i / left.length * 100)); const r = await fetch(left[i][0]); if (!r.ok) throw new Error(left[i][0]); await r.arrayBuffer(); } const rest = await lost(); if (rest.length) throw new Error('not kept'); show(''); tell(c.kept); } catch { tell(c.cut); whole(); } b.disabled = false; });
}
// Called once the game is up. What this first visit already fetched is asked for again through the keeper, which finds it in the browser's own store.
export async function keep() {
  if (!sw || ASK.has('test') && !ASK.has('app')) return; const fresh = !sw.controller;
  try {
    const r = await sw.register('sw.js'); renew(r); await sw.ready; if (!sw.controller) await new Promise(d => sw.addEventListener('controllerchange', d, { once: true }));
    if (fresh) for (const f of new Set(performance.getEntriesByType('resource').map(e => e.name.split(/[?#]/)[0]).filter(u => u.startsWith(new URL('.', document.baseURI).href) && /\/(models|textures|sounds)\//.test(u)))) await fetch(f).then(r => r.arrayBuffer()).catch(() => {});
    if (inside) await whole();
  } catch (e) { console.warn('not kept on this device', e); }
}
// A new version takes over as soon as it is complete, and is what you get at the next opening; nothing is reloaded under you.
// Asked for while a page is still loading, Chrome never finishes the change, so this waits until the game is up.
function renew(r) { const go = w => w && sw.controller && (w.state === 'installed' ? w.postMessage('go') : w.addEventListener('statechange', () => { if (w.state === 'installed') w.postMessage('go'); })); go(r.waiting ?? r.installing); r.addEventListener('updatefound', () => go(r.installing)); }
