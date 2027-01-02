// The title page. It loads on its own, ahead of the game: the name gets squeezed while the rest arrives,
// you pick a driver, and then it waits for you to get in.
import { COPY } from './copy.js';
import { installer, keep } from './app.js';

const $ = id => document.getElementById(id), body = document.body, c = COPY.intro, ASK = new URLSearchParams(location.search);
for (const [id, t] of [['intro-what', c.what], ['intro-close', c.close], ['about', c.about], ['loading', COPY.loading], ['get-in', c.start], ['learn', c.learn], ['pick-name', c.pick]]) $(id).textContent = t;
// Tests go straight to the menu unless they ask for the title.
if (!ASK.has('test') || ASK.has('title')) body.classList.add('title');
let job = null, n = Math.floor(Math.random() * c.sass.length), enter = () => {};
const say = t => { const e = $('sass'); e.textContent = t; e.classList.remove('said'); void e.offsetWidth; e.classList.add('said'); };
export function pick(id) { job = id; for (const b of $('index').querySelectorAll('button')) b.setAttribute('aria-pressed', b.dataset.job === id); say(c.jobs[id]); }
$('index').replaceChildren(...Object.keys(c.jobs).map(id => {
  const li = document.createElement('li'), a = document.createElement('button'), img = new Image(480, 288), b = document.createElement('b');
  img.src = `pictures/${id}.webp`; img.alt = ''; b.textContent = c.names[id] ?? COPY.job[id].name; a.dataset.job = id; a.setAttribute('aria-pressed', false); a.onclick = () => pick(id); a.ondblclick = () => $('get-in').checkVisibility() && go(job); a.append(img, b); li.append(a); return li;
}));
let hush = 0; installer(t => { say(t); hush = Date.now() + 12000; });
say(c.sass[n]); setInterval(() => { if (reading() && !job && Date.now() > hush) say(c.sass[++n % c.sass.length]); }, 4200);

const squeeze = k => $('intro').style.setProperty('--k', k);
export const progress = (k, words) => { $('bar').value = k; squeeze(Math.min(1, k)); $('loading').textContent = body.dataset.state === 'loading' ? c.steps[Math.min(c.steps.length - 1, Math.floor(k * c.steps.length))] : words; };
// Everything is here: the word springs back, and the buttons appear. `then` is called with the driver picked, if any.
export function ready(then) { enter = then; body.classList.add('ready'); squeeze(0); keep(); if (title()) $('get-in').focus({ preventScroll: true }); }
const title = () => body.classList.contains('title'), go = id => { body.classList.remove('title', 'about'); $('menu').inert = false; enter(id); };
// Opened from the menu it is the same page again, with a way back.
export const reading = () => title() || body.classList.contains('about');
export function about(open) { body.classList.toggle('about', open); $('menu').inert = open; if (open) { job = null; for (const b of $('index').querySelectorAll('button')) b.setAttribute('aria-pressed', false); } $(open ? 'intro-close' : 'about').focus({ preventScroll: true }); }
export function keys(e) { if (e.code === 'Escape' && !title()) about(false); else if ((e.code === 'Enter' || e.code === 'Space') && body.classList.contains('ready') && (document.activeElement === body || document.activeElement?.dataset.job)) { e.preventDefault(); go(job); } }
$('about').onclick = () => about(true); $('intro-close').onclick = () => about(false); $('get-in').onclick = () => go(job); $('learn').onclick = () => go('learner');
