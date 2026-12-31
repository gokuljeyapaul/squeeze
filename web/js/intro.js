// The title page. It loads on its own, ahead of the game, so there is something to read while the rest arrives.
import { COPY } from './copy.js';

const $ = id => document.getElementById(id), body = document.body, c = COPY.intro;
$('intro-what').textContent = c.what; $('intro-more').textContent = c.more; $('intro-close').textContent = c.close; $('about').textContent = c.about; $('loading').textContent = COPY.loading;
$('index').replaceChildren(...Object.entries(COPY.job).map(([id, job]) => {
  const li = document.createElement('li'), img = new Image(480, 288), b = document.createElement('b'), line = document.createElement('span');
  img.src = `pictures/${id}.webp`; img.alt = ''; b.textContent = job.name; line.textContent = c.jobs[id]; li.append(img, b, line); return li;
}));

export const progress = (k, words) => { $('bar').value = k; $('loading').textContent = words; };
// Opened from the menu it is a page about the game: nothing is loading, so there is a way to close it.
export const reading = () => body.classList.contains('about');
export function about(open) { body.classList.toggle('about', open); $('menu').inert = open; $(open ? 'intro-close' : 'about').focus({ preventScroll: true }); }
$('about').onclick = () => about(true); $('intro-close').onclick = () => about(false);
