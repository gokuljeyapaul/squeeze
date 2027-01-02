import { loadCore, Sim, V, H, STEER, SLIP, JOLT, BUMP, FLANK, RAD, MOVER } from './core.js';
import { buildLevel, goalMet, skew } from './level.js';
import { JOBS, daily, planShift, Shift } from './shift.js';
import { Story } from './story.js';
import { SCHOOL, FAULTS, CLIPBOARD } from './school.js';
import { Garage } from './garage.js';
import { LICENCE, OFFENCES } from './law.js';
import { View } from './view.js';
import { along } from './lanes.js';
import { Input } from './input.js';
import { Audio, ENGINE_OF } from './audio.js';
import { Hud } from './hud.js';
import { SatNav, ARROWS } from './satnav.js';
import { progress, reading, ready, keys } from './intro.js';
import { COPY } from './copy.js';

const ASK = new URLSearchParams(location.search), TEST = ASK.has('test'), $ = id => document.getElementById(id), DT = 1 / 120;
const save = (() => { try { return JSON.parse(localStorage.getItem('squeeze') ?? localStorage.getItem('one-more-dent')) ?? {}; } catch { return {}; } })();
save.levels ??= {}; save.muted ??= false;
const store = () => { try { localStorage.setItem('squeeze', JSON.stringify(save)); } catch {} };

const THEME = { clear: 'clear', dusk: 'dusk', rain: 'rain', night: 'nightfall', mist: 'mist', storm: 'tempest', snow: 'snow', wind: 'gale' };
let story, shift = null, plan = null, waiting = 0, sky = '', wiping = 'auto', swept = 0;
let core, levels, view, cluster, brakes = false, input, audio = new Audio(), sim, level, built, index = 0;
let garage = null, badUntil = 0, honked = -9, state = 'loading', time = 0, scuffs = 0, dents = 0, settled = 0, noteUntil = 0, lastJolt = -9, lastScrape = -9, stateAt = 0, auto = null;

function text(id, t) { const e = $(id); if (e.textContent !== t) e.textContent = t; }
function setState(s) { state = s; $('card-won').hidden = true; stateAt = performance.now(); document.body.dataset.state = s; input.live = s === 'drive'; view.hero = s === 'menu'; }
// A ticket outranks a passing remark, so remarks wait until it has been read.
function note(t, secs = 2.4, bad = false) { if (!bad && performance.now() < badUntil) return; text('note', t); $('note').classList.add('on'); $('note').classList.toggle('bad', bad); noteUntil = performance.now() + secs * 1000; if (bad) badUntil = noteUntil; }
function licence() { const n = shift?.points ?? 0; text('dents', shift ? COPY.licence(n) : COPY.dents(dents)); if (!shift) return; const e = $('points'); if (!e.children.length) e.append(...Array.from({ length: LICENCE }, () => document.createElement('i'))); [...e.children].forEach((p, i) => { p.className = i < n ? 'on' : ''; }); e.classList.toggle('low', n < 5); text('limit', String(built.limit)); }

// Bring up a street or a shift. The old one stays on screen until the new one is ready.
async function open(l, b, name, brief) {
  const turn = ++waiting, back = held; held = null; document.body.classList.add('busy'); text('play', COPY.loadingShift);
  const ok = await view.load(l, b, k => { if (turn === waiting) progress(0.1 + k * 0.9, `${COPY.loadingShift} ${Math.round(k * 100)}%`); }).catch(e => { if (!level) throw e; if (turn === waiting) { console.warn(e); back?.(); document.body.classList.remove('busy'); text('play', COPY.play); note(COPY.app.missing, 4); } }); if (!ok || turn !== waiting) return false;
  level = l; built = b; sim?.free(); sim = new Sim(core, b.vehicle, b); dents = 0; text('street', name); text('brief', brief); document.body.dataset.kind = shift ? 'shift' : 'street'; document.body.classList.remove('busy'); text('play', COPY.play); restart(); return true;
}
// If something a job needs cannot be fetched, whatever was there before stays.
let held = null; const hold = () => { const was = [index, shift, plan, view.weather, view.seed, view.charm, view.plates, document.body.dataset.learner]; held = () => { [index, shift, plan, view.weather, view.seed, view.charm, view.plates, document.body.dataset.learner] = was; }; };
function load(i) { hold(); index = i; shift = plan = null; view.weather = null; const l = levels[i]; return open(l, buildLevel(l), l.name, l.brief); }
function take(p) {
  hold();
  p = { ...p, kit: garage.kit }; p = plan = sky ? { ...p, weather: sky, own: p.own ?? p.weather } : p.own ? { ...p, weather: p.own } : p; view.weather = p.weather; view.seed = p.seed; const s = shift = new Shift(p), c = COPY.job[p.job], w = s.world; w.start = s.start; w.bay = [0, 0, s.bay.w / 2, s.bay.l / 2, 0]; aimBay(w, s.stop);
  // A day's drive brings its own dents along.
  view.charm = s.exam ? CLIPBOARD : garage.up; view.plates = !!SCHOOL[p.job] && !p.leg?.solo; document.body.dataset.learner = view.plates;
  return open({ id: p.job, theme: THEME[p.weather], vehicle: p.vehicle, zones: [], ground: [], goal: { ...s.stop, ...s.bay, type: 'stop' }, hero: 0.75 }, w, c.name, order()).then(ok => { if (ok) view.scar(p.carry?.scars ?? []); return ok; });
}
// The sat-nav. Pick a place on the map and it takes you there; the job is one tap away again.
// Going down, the top of the road is where you start.
const stopsOf = () => { const p = plan.port ? COPY.portPlaces : COPY.passPlaces; return plan.down ? { ...p, bottom: p.top, low: p.high, high: p.low, top: p.bottom } : p; };
const spot = q => shift.world.map === 'pass' ? stopsOf()[q.id] : `${COPY.blocks[q.block]}, ${COPY.sides[q.side]}`, seconds = m => m / 7;
let small, big, pickd = null, trip = null;
const aim = () => { aimBay(built, shift.target); view.goal({ ...shift.target, ...shift.bay, type: 'stop' }); $('brief').classList.remove('faded'); text('brief', shift.side ? spot(shift.side) : order()); };
const showMap = () => { const w = shift.world, names = w.map === 'pass' ? w.stops.map(q => ({ x: q.x, z: q.z, text: stopsOf()[q.id] })) : w.blocks.map(b => ({ x: b.x, z: b.z, text: COPY.blocks[b.n] })); big.draw({ built: w, s: sim.s, route: trip, target: pickd, night: view.T.night, whole: true, names, places: shift.places(sim) }); };
function choose(q) { pickd = q; trip = shift.world.route({ x: sim.s[0], z: sim.s[1], h: sim.s[H] }, q); $('places').value = q.id; text('map-eta', COPY.eta(trip.length, seconds(trip.length))); showMap(); }
function openMap() {
  if (!shift || state !== 'drive' || shift.dwell > 0) return; setState('map'); input.clear();
  const list = shift.places(sim), job = shift.stop; if (!list.includes(job)) list.push(job); $('places').replaceChildren(...list.map(q => new Option(q === job ? `${COPY.map.now}: ${spot(q)}` : spot(q), q.id))); $('map-job').hidden = !shift.side; choose(shift.target); $('map-go').focus({ preventScroll: true });
}
function closeMap(q) { if (state !== 'map') return; if (q !== undefined) { shift.visit(q, sim); aim(); } setState('drive'); document.activeElement?.blur(); hud(sim.gap(0), sim.gap(1), DT); }
function tapMap(e) { const r = $('bigmap').getBoundingClientRect(), [x, z] = big.from(e.clientX - r.left, e.clientY - r.top), list = [...shift.places(sim), shift.stop]; choose(list.reduce((a, b) => Math.hypot(b.x - x, b.z - z) < Math.hypot(a.x - x, a.z - z) ? b : a)); }
const aimBay = (w, q) => { w.bay[0] = q.x; w.bay[1] = q.z; w.bay[4] = q.r * RAD; };
const order = () => { const c = COPY.job[plan.job], list = plan.leg?.orders ?? (plan.map === 'pass' ? c.pass : c.pick); return shift.stop?.service ? COPY.service[shift.stop.service][plan.job] ?? COPY.service[shift.stop.service].learn : list[Math.min(shift.nth, list.length - 1)]; };
function restart() {
  document.body.dataset.inside = !view.top && !view.chase;
  if (shift && (shift.time > 0 || shift.done)) { shift = new Shift(plan); shift.world = built; shift.guide({ x: shift.start.x, z: shift.start.z, h: shift.start.r * RAD }); }
  if (shift) { aimBay(built, shift.stop); view.goal({ ...shift.stop, ...shift.bay, type: 'stop' }); text('brief', order()); text('care-name', shift.exam ? COPY.school.care : COPY.job[plan.job].care); dents = 0; }
  view.trailer?.userData.unload?.(plan?.dropped ?? 0); sim.reset(built.start); shift?.before(sim); sim.step(0, 0, 1, DT); time = scuffs = settled = 0; lastJolt = lastScrape = -9; auto = null; input.clear(); view.tidy(); view.shake = 0; view.v0 = 0; view.snap = true;
  badUntil = 0; honked = -9; document.body.dataset.banned = false;
  $('note').classList.remove('on'); $('brief').classList.remove('faded'); licence(); wipers('auto');
}
// Wipers look after themselves until you take over. The switch is only there when there is something to wipe.
function wipers(mode = wiping) { wiping = mode; const wet = view.screen.wet, rate = !wet || mode === 'off' ? 0 : mode === 'fast' || view.T.rain === 1 ? 2 : 1; view.screen.set(rate); const had = $('wipers').hidden; $('wipers').hidden = !wet; text('wipers', COPY.wipers[mode]); if (had === wet) view.resize(); }
const nextWipe = () => { if (!view.screen.wet) return; const l = Object.keys(COPY.wipers); wipers(l[(l.indexOf(wiping) + 1) % l.length]); audio.tap(); };
const CONTROLS = '#nav, #grip, #pedals button, #dash, #top > div:first-child, #top button', seatPhone = () => { if (shift && state === 'drive') view.seatPhone([...document.querySelectorAll(CONTROLS)]); };
function drive() { audio.start(); scene(); setState('drive'); view.resize(); if (shift && shift.time === 0) { const t = plan.leg?.says ?? COPY.advice[plan.weather]; if (t) note(t, 4.2); } hud(sim.gap(0), sim.gap(1), DT); seatPhone(); document.activeElement?.blur(); }

function crash(prop, speed, i, v) {
  dents++; save.dents = (save.dents ?? 0) + 1; store(); shift?.hit();
  view.mark(sim.s); view.impact(sim, i, speed, Math.sign(v) || 1); view.shake = 0.35 + speed * 0.12; audio.crash(); brakes = true; hud(sim.gap(0), sim.gap(1), 1); setState('crash');
  const lines = COPY.crash[prop.t];
  const kmh = Math.max(1, Math.round(speed * 3.6)); text('sheet-title', lines[(dents - 1) % lines.length]); text('sheet-body', shift?.exam ? COPY.school.why.crash : shift ? COPY.crashShift(kmh) : COPY.crashBody(dents, kmh));
  text('taught', ''); text('next', ''); $('marks').replaceChildren(); sheet(shift?.exam ? COPY.school.stop : shift ? COPY.onward : COPY.again, null); crack(); licence();
}
// The end of a shift: three marks, and what you were paid.
function clockOff() {
  if (shift.banned) return pulled();
  if (shift.exam) return verdict();
  hud(sim.gap(0), sim.gap(1), 1); const { marks, got, pay, fines } = shift.result(), c = COPY.job[plan.job], key = 'job/' + plan.job; save.levels[key] = Math.max(got, save.levels[key] ?? 0); save.done = { ...save.done, [key]: true }; if (!plan.leg) { save.earned = (save.earned ?? 0) + pay; save.next = { ...save.next, [plan.job]: (save.next?.[plan.job] ?? 1) + 1 }; } if (shift.lesson.passed) save.learned = { ...save.learned, [shift.lesson.of]: true }; store(); audio.win(); setState('won');
  const l = COPY.lesson[shift.lesson.of], { good, total, passed } = shift.lesson; text('taught', total ? `${passed ? COPY.learnt : COPY.lessons}. ${COPY.lessonLine(l.name, good, total)} ${passed ? l.good : l.how}` : '');
  text('next', ''); if (plan.leg) return tell(marks, pay, c);
  text('sheet-title', COPY.shiftWon[0]); text('sheet-body', `${COPY.paid(pay, COPY.mins(shift.time))} ${fines && plan.job !== 'commuter' ? COPY.fined(fines) : ''}`.trim()); tally([[marks[0], COPY.shiftMarks.time], [marks[1], c.mark], [marks[2], COPY.shiftMarks.licence]]); sheet(COPY.another, COPY.replay);
}
// The examiner's sheet, and the licence if there is one.
function verdict() {
  const S = COPY.school, x = shift.exam, end = story.finish(shift, view.dents), count = {}, key = 'job/' + plan.job; setState('won'); if (!end.retake) { audio.win(); save.levels[key] = 3; save.done = { ...save.done, [key]: true }; } store(); sky = ''; $('crack').width = 0; text('taught', ''); text('next', ''); for (const f of x.faults) count[f.kind] = (count[f.kind] ?? 0) + 1;
  const list = Object.entries(count).map(([k, n]) => [false, COPY.times(S.fault[k], n) + (x.faults.find(f => f.kind === k).serious ? ` (${S.serious})` : '')]);
  if (end.retake) { text('sheet-title', S.again); text('sheet-body', x.over ? S.why.crash : x.small < x.faults.length ? S.why.serious : S.why.small(x.small)); tally(list); return sheet(S.retry, COPY.menu); }
  text('sheet-title', S.pass); text('sheet-body', plan.leg.done); tally(list.length ? list : [[true, S.small(0)]]); licenceCard(end.pass); text('next', `${COPY.day.when(end.next.at, end.next.title)} ${end.next.story}`); sheet(COPY.day.on, COPY.menu);
}
function licenceCard({ tries, faults }) {
  const S = COPY.school, e = $('card-won'), line = (tag, t) => { const n = document.createElement(tag); n.textContent = t; return n; }, pic = new Image(480, 288); pic.src = `pictures/${SCHOOL[plan.job].leads}.webp`; pic.alt = '';
  const d = document.createElement('div'); d.append(line('small', S.card), line('strong', S.kind[plan.job]), line('span', S.tries(tries)), line('span', S.small(faults))); e.replaceChildren(pic, d); e.hidden = false;
}
// The end of one drive of a working day: what it leaves behind, and what comes next.
function tell(marks, pay, c) {
  const end = story.finish(shift, view.dents), D = COPY.day, M = [COPY.shiftMarks.time, c.mark, COPY.shiftMarks.licence]; store(); sky = '';
  if (!end.last) { text('sheet-title', plan.leg.title + '.'); text('sheet-body', `${plan.leg.done} ${COPY.paid(pay, COPY.mins(shift.time))}`); tally(marks.map((ok, i) => [ok, M[i]])); text('next', `${D.when(end.next.at, end.next.title)} ${end.next.story}`); return sheet(D.on, COPY.replay); }
  const { got, of, legs, kept, repairs } = end.day, more = !!story.plan(plan.job); text('sheet-title', D.done); text('sheet-body', `${plan.day.end[got >= of - 1 && !repairs ? 'good' : got >= of / 2 ? 'fair' : 'rough']} ${SCHOOL[plan.job] ? '' : D.pay(end.day.pay, repairs, kept)}`.trim());
  tally(end.day.marks.map((n, i) => [n === legs, D.count(M[i], n, legs)])); const w = plan.day.week && story.week(plan.day), gift = garage.from(plan.day.id); if (gift && !garage.up) garage.put(gift.id); store(); text('next', `${w ? `${plan.day.week[w.got >= w.of * 0.9 ? 'good' : w.got >= w.of * 0.6 ? 'fair' : 'rough']} ${D.week(w.got, w.of)} ` : ''}${gift ? COPY.garage.found(gift.name) + ' ' : ''}${D.bank(save.earned)}${garage.tempts ? ' ' + COPY.garage.tempt : more || w || SCHOOL[plan.job] ? '' : ' ' + D.more}`); if (SCHOOL[plan.job] && !more) { const lead = SCHOOL[plan.job].leads; text('next', COPY.school.lead(COPY.job[lead].name)); return sheet(story.plan(lead) ? COPY.school.work : D.other, COPY.menu); } sheet(more ? D.next : story.open(plan.job) ? D.other : COPY.menu, COPY.replay);
}
// The garage: spend what you saved, and choose what rides on the dashboard.
let was = '';
const inGarage = () => document.body.classList.contains('garage');
function shop(show) {
  document.body.classList.toggle('garage', show); $('menu').inert = show; if (show) { was = JSON.stringify(save.garage); shelves(); return $('garage-close').focus({ preventScroll: true }); }
  $('garage-open').focus({ preventScroll: true }); if (shift && was !== JSON.stringify(save.garage)) take(plan).then(ok => { if (ok) { setState('menu'); card(); } });
}
function shelves() {
  const G = COPY.garage, row = (o, label, off, act, on) => { const li = document.createElement('li'), d = document.createElement('div'), n = document.createElement('strong'), w = document.createElement('p'), b = document.createElement('button'); n.textContent = o.name; w.textContent = o.what; b.textContent = label; b.disabled = off; b.dataset.id = o.id; if (on !== undefined) b.setAttribute('aria-pressed', on); b.onclick = () => { act(); store(); shelves(); $('garage').querySelector(`[data-id=${o.id}]:enabled`)?.focus({ preventScroll: true }); }; d.append(n, w); li.append(d, b); return li; };
  text('saved', G.saved(save.earned)); $('items').replaceChildren(...garage.items.map(i => { const own = garage.has(i.id), need = garage.short(i.id); return row(i, own ? G.own : need ? G.short(need) : G.buy(i.price), own || need > 0, () => { if (garage.buy(i.id)) { audio.start(); i.does.tune ? audio.tune(i.does.tune) : audio.win(); } }); }));
  $('finds').replaceChildren(...garage.finds.map(f => { const on = garage.up === f; if (garage.found(f)) return row(f, on ? G.down : G.put, false, () => garage.put(f.id), on); const li = row({ id: f.id, name: f.name, what: G.after(COPY.job[f.job].name) }, '', true, () => {}); li.lastChild.remove(); li.className = 'later'; return li; }));
}
const toot = () => garage.kit.tune ? audio.tune(garage.kit.tune) : audio.beep();

// After a drive: the next one of the day, the next day, or somebody else's.
function onwards() {
  const p = story.plan(plan.job); if (p) return take(p).then(ok => ok && drive());
  const job = story.open(plan.job); return job ? take(story.plan(job)).then(ok => ok && menu()) : menu();
}
// No points left: blue lights in the mirror, and a list of what it was for.
function pulled() {
  hud(sim.gap(0), sim.gap(1), 1); licence(); $('crack').width = 0; const count = {}; for (const o of shift.offences) count[o.kind] = (count[o.kind] ?? 0) + 1; audio.blues(); text('taught', ''); text('next', ''); document.body.dataset.banned = true; setState('won');
  text('sheet-title', COPY.pulled[0]); text('sheet-body', COPY.pulled[1]); tally(Object.entries(count).map(([k, n]) => [false, COPY.times(COPY.offence[k], n)])); sheet(COPY.replay, COPY.menu);
}
const tally = marks => $('marks').replaceChildren(...marks.map(([ok, name]) => { const li = document.createElement('li'); li.textContent = name; li.className = ok ? 'got' : 'missed'; if (!shift?.banned) li.setAttribute('aria-label', `${name}: ${ok ? 'yes' : 'no'}`); return li; }));
function win() {
  hud(sim.gap(0), sim.gap(1), 1);
  const off = skew(level.goal, sim.s[H]), marks = [[scuffs === 0, COPY.marks.clean], [time <= level.par, COPY.marks.quick(level.par)], level.goal.type === 'park' ? [off < 3 * RAD, COPY.marks.straight] : [dents === 0, COPY.marks.first]];
  const got = marks.filter(m => m[0]).length, old = save.levels[level.key] ?? 0;
  save.levels[level.key] = Math.max(got, old); save.done = { ...save.done, [level.key]: true }; store(); audio.win(); setState('won');
  text('taught', ''); text('next', ''); const [title, body] = COPY.won[level.goal.type];
  text('sheet-title', title); text('sheet-body', `${body} ${time.toFixed(1)} s, ${dents ? COPY.dents(dents) : COPY.noDents}.`);
  tally(marks);
  sheet(index + 1 < levels.length ? COPY.next : COPY.menu, COPY.replay);
}
function sheet(primary, second) { text('primary', primary); text('second', second ?? ''); $('second').hidden = !second; setTimeout(() => $('primary').focus({ preventScroll: true }), 420); }
function primary() {
  if (performance.now() - stateAt < 380) return;   // swallow keys still held from the impact
  if (state === 'crash') { if (shift?.exam) return verdict(); if (shift) { const at = shift.crash(sim); if (shift.banned) return pulled(); sim.place(at); input.clear(); view.tidy(); view.snap = true; view.snap2 = true; $('crack').width = 0; } else restart(); drive(); }
  else if (state === 'won') { if (shift?.banned) { dents = 0; restart(); return drive(); } if (plan?.leg) return onwards(); const go = shift ? take(planShift(plan.job, save.next[plan.job])) : index + 1 < levels.length ? load(index + 1) : null; if (go) go.then(ok => ok && drive()); else menu(); }
}
function second() { if (state === 'won') { if (shift?.banned || SCHOOL[plan?.job] && $('second').textContent === COPY.menu) return menu(); if (plan?.leg) { story.undo(); store(); } dents = 0; restart(); if (plan?.leg) view.dents = [...plan.carry?.scars ?? []]; drive(); } }

function crack() {
  const c = $('crack'), g = c.getContext('2d'), w = c.width = innerWidth, h = c.height = innerHeight, x = w * (0.35 + Math.random() * 0.3), y = h * (0.35 + Math.random() * 0.2);
  if (!view.inside) return;
  const ray = Array.from({ length: 13 }, (_, i) => { const a = i / 13 * 6.283 + Math.random() * 0.35, p = []; let r = 6, b = a; const end = Math.min(w, h) * (0.25 + Math.random() * 0.55); while (r < end) { p.push([x + Math.cos(b) * r, y + Math.sin(b) * r]); r += 18 + Math.random() * 46; b += (Math.random() - 0.5) * 0.16; } return p; });
  for (const [col, lw, o] of [['rgba(20,28,34,.35)', 2.6, 1.5], ['rgba(255,255,255,.85)', 1.3, 0]]) {
    g.strokeStyle = col; g.lineWidth = lw; g.beginPath();
    for (const p of ray) p.forEach(([a, b], i) => g[i ? 'lineTo' : 'moveTo'](a + o, b + o));
    for (let k = 1; k < 5; k++) ray.forEach((p, i) => { const q = ray[(i + 1) % ray.length]; if (p[k] && q[k] && (i * k) % 3) { g.moveTo(p[k][0] + o, p[k][1] + o); g.lineTo(q[k][0] + o, q[k][1] + o); } });
    g.stroke();
  }
}

function menu() { audio.hush(); view.top = false; view.chase = false; if (!plan && !level) plan = first(); if (plan?.leg) plan = story.plan(plan.job) ?? plan; labels(); const back = () => { setState('menu'); card(); list(); }; if (!level || plan && shift && plan.leg !== shift.plan.leg) return take(plan).then(back); restart(); back(); }
// Whoever you left half way through a day, or else today's driver.
function first() { const job = TEST && ASK.get('job'); if (job && ASK.get('shift')) return planShift(job, +ASK.get('shift')); const today = daily(), on = story.open(); return story.plan(job || (save.story[on]?.leg > 0 ? on : today.job)) ?? (job ? planShift(job, 1) : today); }
// No connection, and today's driver is not saved: somebody who is can drive instead.
async function saved(e) { for (const j of Object.keys(JOBS)) try { plan = null; if (await pickJob(j)) { setState('menu'); card(); list(); return; } } catch {} e.offline = !navigator.onLine || /fetch|load/i.test(e.message); throw e; }
// From the title page: the driver you picked, or whoever was next. A learner goes on with the course they started.
function climbIn(id) {
  if (!save.muted) { audio.start(); toot(); } const on = Object.keys(SCHOOL), j = id === 'learner' ? on.find(k => save.story[k]?.leg > 0) ?? on.find(k => !save.passed?.[k]) ?? on[0] : id;
  if (j && plan?.job !== j) pickJob(j).then(ok => { if (ok) { setState('menu'); card(); list(); } }); $('play').focus({ preventScroll: true });
}
// A job is its working day while there is one to do, and single drives after that.
const pickJob = j => take(story.plan(j) ?? quick(j)), quick = j => SCHOOL[j] ? story.again(j) : daily().job === j ? daily() : planShift(j, save.next?.[j] ?? 1);
function swap() { if (!shift || document.body.classList.contains('busy')) return; const j = plan.job; sky = ''; take(plan.leg ? quick(j) : story.plan(j) ?? story.again(j) ?? quick(j)).then(ok => { if (ok) { store(); setState('menu'); card(); list(); $('mode').focus({ preventScroll: true }); } }); }
// The front of the menu: who you are, what for, and what it's like out there.
function card() {
  const today = daily(), same = plan && plan.job === today.job && plan.seed === today.seed; text('when', shift ? same ? COPY.today + (save.day === today.seed ? '' : '') : '' : level.pack);
  const l = plan?.leg, D = COPY.day, a = plan?.carry; $('mode').hidden = !shift || !story.days.some(d => d.job === plan.job); steps(l ? plan : null);
  if (SCHOOL[plan?.job]) $('mode').hidden = true; if (l) text('when', D.title(plan.day.on, plan.day.title)); text('mode', l ? D.quick : shift && story.done(plan.job) ? D.again : D.story);
  if (shift) { const c = COPY.job[plan.job]; text('role', c.name); text('story', l ? l.story : c.stories[plan.story % c.stories.length]); chips(COPY.facts(COPY.place[plan.map], COPY.twist[plan.twist], COPY.allowed(COPY.mins(shift.limit)), plan.load ? COPY.load[plan.load] : plan.port && !plan.dropped ? COPY.load.cars : '', shift.behind ? D.behind(shift.behind) : '', a?.points < LICENCE ? D.points(a.points) : '', a?.dents ? COPY.dents(a.dents) : '')); $('facts').children[0].after(skies()); $('way').replaceChildren(...hands()); const q = COPY.lesson[shift.lesson.of]; text('lesson', shift.exam ? COPY.school.exam(FAULTS) : `${q.name}. ${q.how}`); }
  else { $('way').replaceChildren(); text('role', level.name); text('story', level.brief); chips([]); text('lesson', ''); } const known = Object.keys(save.learned ?? {}).length; text('learned', known ? COPY.learned(`${known} / ${Object.keys(JOBS).length}`) : '');
}
// The day at a glance: its drives in order, with the ones behind you ticked off.
function steps(p) {
  $('day').replaceChildren(...(p ? p.day.legs : []).map((l, i) => { const li = document.createElement('li'), at = document.createElement('b'), name = document.createElement('span'); at.textContent = l.at; name.textContent = l.title; li.className = i < p.n ? 'done' : ''; if (i === p.n) li.setAttribute('aria-current', 'step'); li.append(at, name); return li; }));
}
const chips = l => $('facts').replaceChildren(...l.map(t => { const li = document.createElement('li'); li.textContent = t; return li; }));
// Today's weather is a chip you can change: pick another and the same shift starts in it.
function skies() {
  const li = document.createElement('li'), s = document.createElement('select'); s.id = 'weather'; s.setAttribute('aria-label', COPY.sky); s.append(...Object.entries(COPY.weather).map(([k, t]) => new Option(t, k)), new Option(COPY.anySky, '')); s.value = plan.weather;
  s.onchange = () => { sky = s.value; const p = plan; take(p).then(ok => { if (ok) { setState('menu'); card(); $('weather').focus({ preventScroll: true }); } }); }; li.append(s); return li;
}
// Light hands keep the car straight along the road when you let go of the wheel. Some would rather do it all.
function hands() {
  const name = document.createElement('span'), s = document.createElement('select'); name.textContent = COPY.hands.name; s.id = 'hands'; s.setAttribute('aria-label', COPY.hands.name); s.append(new Option(COPY.hands.steady, ''), new Option(COPY.hands.loose, '1')); s.value = save.loose ? '1' : '';
  s.onchange = () => { save.loose = !!s.value; store(); }; return [name, s];
}
function list() {
  const out = [], head = t => { const h = document.createElement('h2'); h.textContent = t; out.push(h); }, row = (name, key, on, pick, note = '') => {
    const b = document.createElement('button'), n = document.createElement('span'), m = document.createElement('span'), got = save.levels[key] ?? 0;
    n.textContent = name; m.className = 'tally'; m.setAttribute('aria-label', save.done?.[key] ? `${got} of 3 marks` : 'not finished');
    for (let k = 0; k < 3; k++) { const d = document.createElement('i'); if (k < got) d.className = 'got'; m.append(d); }
    const d = note ? document.createElement('em') : ''; if (d) d.textContent = note; b.append(n, d, m); b.className = 'level'; b.setAttribute('aria-current', on); b.onclick = () => { if (!on) pick().then(ok => { if (ok) { setState('menu'); card(); list(); } }); }; b.ondblclick = drive; out.push(b);
  };
  const today = daily(), so = j => { const a = story.at(j); return a?.leg ? COPY.day.drive(a.leg + 1, a.day.legs.length) : story.done(j) ? COPY.day.doneShort : a?.day.on ?? ''; }; if (!shift || plan.job !== today.job) row(`${COPY.today}: ${COPY.job[today.job].name}`, 'job/' + today.job, false, () => pickJob(today.job), so(today.job));
  head(COPY.school.title); for (const j of Object.keys(SCHOOL)) row(COPY.job[j].name, 'job/' + j, !!shift && plan.job === j, () => pickJob(j), save.passed?.[j] ? COPY.school.passed : so(j));
  head(COPY.jobs); for (const j of Object.keys(JOBS)) row(COPY.job[j].name, 'job/' + j, !!shift && plan.job === j, () => pickJob(j), so(j));
  head(COPY.spots); levels.forEach((l, i) => row(l.name, l.key, !shift && i === index, () => load(i)));
  const at = $('levels').scrollTop; $('levels').replaceChildren(...out); $('levels').scrollTop = at;
}
function labels() {
  text('view', view.top ? COPY.view.seat : view.chase ? COPY.view.top : COPY.view.chase); text('pane', save.window ? COPY.pane.down : COPY.pane.up); $('pane').setAttribute('aria-pressed', !!save.window); text('sound', save.muted ? COPY.sound.on : COPY.sound.off); audio.mute(save.muted);
}
function toggleView() { setTimeout(() => { document.body.dataset.inside = view.inside; view.resize(); seatPhone(); }); if (view.top) view.top = false; else if (view.chase) { view.chase = false; view.top = true; } else view.chase = true; view.snap = true; labels(); $('crack').width = 0; }

function tick(dt) {
  const s = sim.s, mine = auto ? auto(sim, dt) : input.read(s[V], dt, built.vehicle, save.loose ? null : shift?.ahead(sim)), [st, th, br] = shift ? shift.mind(sim, mine, dt) : mine; shift?.before(sim);
  const speed = Math.abs(s[V]), before = s[V], hit = sim.step(st, th, br, dt); time += dt;
  if (auto) input.turn = s[STEER] / (built.vehicle.lock * RAD);
  brakes = br > 0.05 || th * s[V] < 0;
  if (hit > 0) return crash(built.things[hit - 1], speed, hit - 1, before);
  if (shift) { shift.after(sim, dt); time = shift.time; }
  if (hit < 0) { if (!speed || !s[V]) input.throttle = input.reverse = 0; view.shake = Math.max(view.shake, Math.min(0.12, 0.03 + speed * 0.008)); if (time - lastScrape > 0.7) { if (s[BUMP] > 0.05) { scuffs++; shift?.scuff(); } audio.scuff(); note(COPY.scrape[speed > 1.5 ? s[FLANK] : 0]); } lastScrape = time; }
  if (s[JOLT] > 1.25 && time - lastJolt > 1) { lastJolt = time; scuffs++; audio.thud(); view.shake = 0.14; note(COPY.hard); }
  if (s[SLIP] > 0.3 && speed > 2.5) note(COPY.slide, 0.8);
  if (shift) return work();
  const corners = sim.cornersIn(built.bay), g = level.goal;
  if (goalMet(g, corners, s[V], s[H])) { settled += dt; if (g.type === 'reach' || settled > 0.5) win(); } else {
    settled = 0;
    if (corners === 4 && g.type === 'park') note(skew(g, s[H]) > 90 * RAD ? COPY.nose : skew(g, s[H]) > 20 * RAD ? COPY.crooked : COPY.settle, 0.3);
  }
}

function work() {
  const c = COPY.job[plan.job];
  for (const e of shift.events.splice(0)) {
    if (e === 'stop') { const q = shift.stop.service; note(q ? COPY.serviceAt[q].at : (plan.leg?.arrive ?? c.at)[Math.min(shift.nth, (plan.leg?.arrive ?? c.at).length - 1)], q === 'fuel' ? 4 : 2.2); audio.doors(); if (q === 'fuel') audio.fill(); }
    if (e === 'go') { audio.doors(); const was = shift.stops[shift.n - 1].service; if (was) note(COPY.serviceAt[was].done, 2.6); view.trailer?.userData.unload?.(shift.nth + (plan.dropped ?? 0)); aimBay(built, shift.stop); view.goal({ ...shift.stop, ...shift.bay, type: 'stop' }); text('brief', order()); $('brief').classList.remove('faded'); }
    if (e === 'arrived') { aim(); note(COPY.map.off, 2.6); audio.chime(); }
    if (e === 'tutor') { const t = COPY.school.tutor; note(t[shift.tutor.times++ % t.length], 3.2, true); input.throttle = input.reverse = 0; audio.say(COPY.school.brake, true); }
    if (e === 'exam:note') { const t = COPY.school.note; note(t[(shift.exam.faults.length - 1) % t.length], 2.6, true); audio.tap(); }
    if (e === 'late') note(COPY.late, 3); if (e === 'reroute') note(COPY.reroute, 1.4); if (e === 'done' || e === 'banned') return clockOff();
    if (e.startsWith('lesson:')) { const k = e.slice(7); note(COPY.lesson[shift.lesson.of][k], k === 'cue' ? 3.4 : 2.2); if (k === 'good') audio.chime(); }
    const kind = e.startsWith('offence:') && e.slice(8); if (kind) { const o = OFFENCES[kind]; licence(); if (kind !== 'crash') { note(COPY.ticket(COPY.offence[kind], o.points, o.fine), 3, true); audio.ticket(); if (kind === 'side' || kind === 'weave') horn(); } }
  }
  if (shift.law.wrong) { horn(); if (shift.law.held.side > 0.9) note(COPY.keepRight, 0.6); } else if (shift.law.held.speed > 0.2 || shift.law.held.race > 0.1) note(COPY.slow(built.limit), 0.6);
  if (shift.rough > 2.5) note(COPY.rough, 1);
  if (shift.dwell > 0) input.throttle = 0;
}
// Whoever is near enough to mind leans on the horn.
// Everything the ears need to know, once a frame.
function hear(dt = 0) {
  const s = sim.s, o = sim.obs, first = sim.nObs - sim.nMover, live = state === 'drive', at = []; let cow = false;
  if (live) for (let i = first; i < sim.nObs; i++) { const dx = o[i * 6] - s[0], dz = o[i * 6 + 1] - s[1], away = Math.hypot(dx, dz); if (away > 34) continue; const t = built.things[i]; if (t?.t === 'cow') { cow ||= away < 24; continue; } const v = sim.movers[(i - first) * MOVER + 12], h = o[i * 6 + 4], c = Math.cos(s[H]), n = Math.sin(s[H]); at.push({ away, speed: v, side: (dx * c - dz * n) / Math.max(2, away), closing: ((Math.sin(h) * v - n * s[V]) * dx + (Math.cos(h) * v - c * s[V]) * dz) / Math.max(1, away), big: o[i * 6 + 3] > 3.2 }); }
  at.sort((a, b) => a.away - b.away); const n = shift?.next, swing = Math.abs(s[V] * s[V] * Math.tan(s[STEER]) / built.vehicle.wheelbase);
  const to = save.window ? 1 : 0; view.pane += Math.max(-dt / 1.4, Math.min(dt / 1.4, to - view.pane)); if (live && shift) { bustle(dt); if (!hinted && !save.window && time > 9) { hinted = true; note(COPY.pane.hint, 3); } if (!tabbed && time > 14 && view.inside && (save.tabs ?? 0) < 3) { tabbed = true; save.tabs = (save.tabs ?? 0) + 1; store(); note(COPY.tabs, 4.2); } }
  audio.run({ open: view.pane, speed: s[V], throttle: input.throttle || -(input.reverse ?? 0), slide: Math.max(s[SLIP] > 0.12 ? s[SLIP] * 1.6 : 0, (swing - 5) * 0.3, shift && shift.push < -6.2 ? 0.6 : 0), live, inside: view.inside, near: at, signal: live && !!n && !n.hairpin && n.side !== 'stop' && n.d < 38, reverse: s[V] < -0.1 });
  if (live && view.screen.turns !== swept) { swept = view.screen.turns; if (view.inside) audio.wipe(); }
  if (cow && time - mooed > 11) { mooed = time; audio.moo(); }
  if (live && shift && !shift.dwell) speak(n);
}
// The sat-nav speaks twice for each turn: once with time to think, once when it is time.
let mooed = -9, told = '';
function speak(n) {
  if (!n || !shift.target) return; const kind = (n.hairpin ? 'hair' : '') + n.side, spotAt = Math.round((shift.at + n.d) / 6), W = COPY.voice, far = n.d > 26, key = `${shift.n}${shift.side?.id ?? ''}/${kind}/${spotAt}/${far}`; if (told === key || !far && n.d < 5 || far && n.d > 170) return;
  const q = n.side === 'stop' ? null : along(shift.route, Math.min(shift.route.length, shift.at + n.d + 16)), [way, i] = q ? built.street(q.x, q.z) : [], what = W[kind] + (q && way !== 'pass' && !COPY.serviceAt[n.side] ? W.onto(COPY.streets[way][i]) : '');
  if (audio.say(far ? W.soon(Math.max(30, Math.round(n.d / 10) * 10), what) : n.side === 'stop' ? W.pull : W.now(what), !far) || !far) told = key; else if (n.d < 40) told = key;
}
function scene() { const w = plan?.weather, th = level.theme; audio.set(ENGINE_OF[level.vehicle] ?? 'car', { rain: w === 'storm' || th === 'storm' ? 1 : w === 'rain' || th === 'wet' ? 0.6 : 0, wet: w === 'storm' || w === 'rain' || th === 'wet' || th === 'storm', storm: w === 'storm' || th === 'storm', town: built.map !== 'pass', wind: w === 'wind' ? 1 : w === 'storm' ? 0.6 : w === 'snow' ? 0.35 : 0, snow: w === 'snow', birds: !w || w === 'clear' || w === 'dusk', crickets: w === 'night', siren: !!shift?.job.siren }); told = ''; mooed = -9; }
function horn() { if (time - honked < 2.6) return; if (honk(24) >= 0) honked = time; }
// One of the vehicles within `reach` metres sounds its horn: heard from its side, and drawn above it. Returns which.
function honk(reach = 34, pick = l => l[0]) {
  const o = sim.obs, s = sim.s, l = []; for (let i = sim.nObs - sim.nMover; i < sim.nObs; i++) { const dx = o[i * 6] - s[0], dz = o[i * 6 + 1] - s[1], away = Math.hypot(dx, dz); if (away < reach && built.things[i]?.t !== 'cow') l.push({ i, away, side: (dx * Math.cos(s[H]) - dz * Math.sin(s[H])) / Math.max(2, away), big: o[i * 6 + 3] > 3.2 }); }
  if (!l.length) return -1; l.sort((a, b) => a.away - b.away); const h = pick(l); audio.honk(h.big, h); view.honk(h.i, h.big); return h.i;
}
// The window winds down and up, and stays how you left it.
function wind() { save.window = !save.window; store(); audio.winder(save.window); labels(); hinted = true; }
let tabbed = false, hinted = false, nextHonk = 6;
// Traffic has its own disagreements: more of them in a jam, hardly any on the mountain.
function bustle(dt) { if ((nextHonk -= dt) > 0) return; const busy = plan?.twist === 'jam' ? 0.45 : built.map === 'pass' ? 2.2 : 1; nextHonk = (6 + Math.random() * 11) * busy; honk(34, l => l[Math.floor(Math.random() * l.length)]); }
let drawn = '';
function guide() {
  const n = shift.next; if (!n || !shift.target) return; const kind = (n.hairpin ? 'hair' : '') + n.side, d = COPY.near(n.d), near = n.side === 'stop' && shift.away < 14;
  if (drawn !== kind) { drawn = kind; $('arrow').setAttribute('d', ARROWS[kind]); } text('turn', near ? COPY.nav.here : COPY.nav[kind](d));
  text('dest', `${spot(shift.target)}. ${COPY.eta(shift.left, seconds(shift.left))}`); ring(); if (!view.inside) small.draw({ built, s: sim.s, route: shift.route, at: shift.at, target: shift.target, night: view.T.night });
  const left = shift.limit - shift.time; text('time', left >= 0 ? COPY.clock(COPY.mins(left)) : COPY.over(COPY.mins(-left))); $('care-bar').value = shift.care;
}
// The phone on the dashboard redraws ten times a second, which is plenty for a map.
let rang = 0;
function ring() {
  if (!view.inside || view.phone === undefined) return; const now = performance.now(); if (!TEST && now - rang < 100) return; rang = now;
  const n = shift.next, q = n.side === 'stop' ? shift.target : along(shift.route, Math.min(shift.route.length, shift.at + n.d + 16)), [way, i] = built.street(q.x, q.z), road = way === 'pass' ? COPY.streets.pass : COPY.streets[way][i];
  const [h, m] = plan.leg?.at.split(':') ?? [], date = plan.leg ? new Date(2027, 0, 1, h, m, shift.time) : new Date();
  view.phone.draw({ now: date, built, s: sim.s, route: shift.route, at: shift.at, next: n, target: shift.target, night: view.T.night, place: spot(shift.target), onto: road, left: shift.left, secs: seconds(shift.left) });
}
function hud(front, rear, dt) {
  const s = sim.s, kmh = Math.round(Math.abs(s[V]) * 3.6);
  text('kmh', String(kmh)); text('gear', s[V] < -0.05 || input.held.has('back') && s[V] <= 0.05 ? 'R' : 'D'); if (shift) guide(); else text('time', time.toFixed(0) + ' s'); text('beams', view.T.night || view.T.dim || level.theme === 'basement' ? (view.lit ? COPY.beams.on : COPY.beams.off) : '');
  cluster.draw(sim, built, level.goal, view.dents, input.throttle || (input.reverse ?? 0), front, rear, dt, shift?.route);
  $('wheel').style.transform = `rotate(${-input.turn * 137}deg)`;
  if (time > 7 && !shift) $('brief').classList.add('faded');
  if (performance.now() > noteUntil) { $('note').classList.remove('on'); }
}

let then = 0, acc = 0;
function frame(now) {
  requestAnimationFrame(frame);
  const dt = Math.min(0.1, (now - then) / 1000 || 0); then = now;
  if (state === 'drive') {
    acc += dt; while (acc >= DT && state === 'drive') { acc -= DT; tick(DT); }
    const front = sim.gap(0), rear = sim.gap(1); hud(front, rear, dt);
    if (Math.abs(sim.s[V]) > 0.03) audio.sensor(sim.s[V] < 0 ? rear : front);
  }
  input.poll(navigator.getGamepads?.()); if (!sim) return; hear(dt);
  const h = input.held, yaw = h.has('lookL') ? 1.0 : h.has('lookR') ? -1.0 : input.drag.yaw, k = 1 - Math.exp(-dt * (input.drag.on ? 25 : 9));
  view.look.yaw += (Math.max(-1.5, Math.min(1.5, yaw)) - view.look.yaw) * k; view.look.pitch += (Math.max(-0.5, Math.min(0.4, input.drag.pitch)) - view.look.pitch) * k;
  if (state === 'drive') shift?.lesson.glance(view.look.yaw);
  if (level && state !== 'map') view.draw(sim, dt, brakes && state !== 'menu');
}

async function boot() {
  const get = async f => { const r = await fetch(f); if (!r.ok) throw new Error(`${f}: ${r.status}`); return r.json(); };
  const index = get('packs/index.json'), from = k => index.then(i => Promise.all((i[k] ?? []).map(p => get('packs/' + p)))); let tales, goods;
  [core, tales, goods, levels] = await Promise.all([loadCore(), from('stories'), from('garage'), from('packs').then(ps => ps.flatMap(p => p.levels.map(l => ({ ...l, pack: p.name, key: `${p.id}/${l.id}` }))))]);
  story = new Story(tales, save); garage = new Garage(goods, save);
  await Promise.race([document.fonts?.load('800 40px Overpass'), new Promise(r => setTimeout(r, 1200))]).catch(() => {});
  view = new View($('scene'), core); cluster = new Hud($('gauge'), $('radar')); small = new SatNav($('satnav')); big = new SatNav($('bigmap')); input = new Input($('scene'), $('grip'), document.querySelectorAll('[data-pedal]'));
  text('help', matchMedia('(pointer: coarse)').matches ? COPY.controls.touch : COPY.controls.keys);
  text('credits', COPY.credits); for (const [id, t] of [['garage-open', COPY.garage.open], ['garage-title', COPY.garage.title], ['garage-close', COPY.garage.close], ['finds-title', COPY.garage.finds]]) text(id, t); $('garage-open').onclick = () => shop(true); $('garage-close').onclick = () => shop(false); $('play').onclick = () => { if (!document.body.classList.contains('busy')) drive(); }; $('primary').onclick = primary; $('second').onclick = second; $('home').onclick = menu; $('mode').onclick = swap;
  for (const [id, t] of [['map-title', COPY.map.title], ['map-open', COPY.map.open], ['map-close', COPY.map.close], ['map-hint', COPY.map.hint], ['map-go', COPY.map.go], ['map-job', COPY.map.job]]) text(id, t); $('places').setAttribute('aria-label', COPY.map.place);
  $('nav').onclick = openMap; let press = null; $('scene').addEventListener('pointerdown', e => { press = [e.clientX, e.clientY]; }); $('scene').addEventListener('pointerup', e => { if (press && shift && view.inside && Math.hypot(e.clientX - press[0], e.clientY - press[1]) < 8 && view.phone.hit(view.cam, e.clientX, e.clientY, innerWidth, innerHeight)) openMap(); press = null; }); $('map-close').onclick = () => closeMap(); $('map-go').onclick = () => closeMap(pickd); $('map-job').onclick = () => closeMap(null); $('bigmap').onclick = tapMap; $('places').onchange = e => choose([...shift.places(sim), shift.stop].find(q => q.id === e.target.value));
  let tapped = null; $('grip').addEventListener('pointerdown', e => { tapped = [e.clientX, e.clientY, performance.now()]; }); $('grip').addEventListener('pointerup', e => { if (tapped && Math.hypot(e.clientX - tapped[0], e.clientY - tapped[1]) < 7 && performance.now() - tapped[2] < 260) toot(); });
  addEventListener('pointerdown', () => { if (audio.ctx && audio.ctx.state !== 'running') audio.start(); });
  $('view').onclick = () => { toggleView(); $('view').blur(); }; $('wipers').onclick = () => { nextWipe(); $('wipers').blur(); }; $('pane').onclick = () => { wind(); $('pane').blur(); }; $('restart').onclick = () => { restart(); drive(); };
  $('sound').onclick = () => { save.muted = !save.muted; store(); labels(); $('sound').blur(); };
  addEventListener('keydown', e => {
    if (e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
    if (reading()) return keys(e);
    if (inGarage()) { if (e.code === 'Escape') shop(false); return; }
    if (e.code === 'KeyM' || e.code === 'Escape' && state === 'map') return state === 'map' ? closeMap() : openMap();
    if (state === 'map') return;
    if (e.code === 'KeyV' && state !== 'menu') toggleView();
    if (e.code === 'KeyL') { view.lit = !view.lit; audio.tap(); }
    if (e.code === 'KeyO' && state === 'drive' && view.inside) wind();
    if (e.code === 'KeyF' && state === 'drive') nextWipe();
    if (e.code === 'KeyH' && state === 'drive') toot();
    if (e.code === 'KeyR') { if (state === 'crash') primary(); else if (state === 'drive') restart(); else if (state === 'won') { if (shift?.banned) primary(); else second(); } }
    if (e.code === 'Escape' && state !== 'menu') menu();
    if (e.code === 'Space' && state === 'crash') { e.preventDefault(); primary(); }
    if (e.code === 'Enter' && state === 'menu' && document.activeElement === document.body) drive();
  });
  addEventListener('resize', () => { view.resize(); seatPhone(); if (state === 'map') showMap(); });
  $('scene').addEventListener('webglcontextlost', () => location.reload());
  document.addEventListener('visibilitychange', () => { if (document.hidden) { audio.run({}); audio.hush(); input.held.clear(); } });
  view.pane = save.window ? 1 : 0; await menu().catch(saved); requestAnimationFrame(frame); ready(climbIn);
  if (TEST) window.game = { get state() { return state; }, get sim() { return sim; }, get level() { return level; }, get time() { return time; }, get dents() { return dents; }, get shift() { return shift; }, get plan() { return plan; }, get story() { return story; }, get garage() { return garage; }, view, audio, hear, honk, levels, jobs: Object.keys(JOBS), load, go: () => { stateAt = -1e4; primary(); }, take: (j, n) => take(planShift(j, n)), drive, menu, pilot(f) { auto = f; }, tick, frame(n) { for (let i = 0; i < n && state === 'drive'; i++) tick(DT); if (state === 'drive') hud(sim.gap(0), sim.gap(1), DT); }, get auto() { return auto; } };
}
boot().catch(e => {
  console.error(e); document.body.dataset.state = 'error';
  const why = e.offline ? COPY.app.none : COPY.error; text('error-title', why.title); text('error-body', why.body); $('reload').onclick = () => location.reload();
});
