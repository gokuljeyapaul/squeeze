// Everything you hear, made on the spot from oscillators and noise, so there is nothing to download:
// the engine with its gears, tyres, wind, rain and thunder, the traffic around you, and the town.
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
// Idle and top firing notes in Hz, how rough the engine runs, and where its gears change, in m/s.
export const ENGINES = {
  small: { idle: 27, top: 118, rough: 0.16, bright: 1, level: 0.75, gears: [4, 8, 13, 19, 40] },
  car: { idle: 24, top: 104, rough: 0.14, bright: 0.85, level: 0.7, gears: [5, 10, 15, 21, 40] },
  van: { idle: 23, top: 84, rough: 0.34, bright: 0.8, level: 0.85, gears: [3.4, 7, 11.5, 17, 40] },
  diesel: { idle: 17, top: 58, rough: 0.55, bright: 0.62, level: 1, gears: [2, 3.8, 6, 8.6, 11.8, 15.5, 40], air: true },
};
export const ENGINE_OF = { hatch: 'small', sedan: 'car', taxi: 'car', suv: 'van', van: 'van', ambulance: 'van', bus: 'diesel', lorry: 'diesel', haul: 'diesel', carrier: 'diesel' };
// Gear and firing note for a speed: up through each gear, down with the change.
export function revs(kind, speed, throttle) { const e = ENGINES[kind], v = Math.abs(speed), g = e.gears.findIndex(t => v < t), low = g ? e.gears[g - 1] * 0.62 : 0, k = clamp((v - low) / (Math.min(e.gears[g], 26) - low), 0, 1); return { gear: g + 1, hz: e.idle + (e.top - e.idle) * clamp(k * 0.86 + Math.abs(throttle) * 0.14, 0, 1) }; }

export class Audio {
  // `make` lets the tests record to a buffer in place of the loudspeakers.
  constructor(make = () => { const C = window.AudioContext || window.webkitAudioContext; return C && new C(); }) { this.make = make; this.on = true; this.nextBeep = 0; this.kind = 'car'; this.scene = {}; this.gear = 1; }
  start() {
    if (this.ctx) { if (this.ctx.state !== 'running') this.ctx.resume?.(); return; }
    const c = this.ctx = this.make(); if (!c) return;
    // Without this an iPhone's silent switch silences the game.
    try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch {}
    const out = this.out = c.createGain(), limit = c.createDynamicsCompressor(); out.gain.value = this.on ? 0.8 : 0; limit.threshold.value = -14; limit.ratio.value = 8; limit.attack.value = 0.004; limit.release.value = 0.2; out.connect(limit).connect(c.destination);
    const n = this.noise = c.createBuffer(1, c.sampleRate * 2, c.sampleRate), d = n.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    // Engine: three detuned saws and a sub through one filter, shaken at the firing rate.
    const f = this.filter = c.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 200; f.Q.value = 0.8; const shake = this.shaken = c.createGain(); shake.gain.value = 1; const g = this.engine = this.gain(0); f.connect(shake).connect(g);
    this.osc = [[1, 'sawtooth', 0.34], [2.01, 'sawtooth', 0.2], [3.02, 'triangle', 0.16], [0.5, 'square', 0.16]].map(([k, type, a]) => { const o = this.wave(type, 40 * k), q = c.createGain(); q.gain.value = a; o.connect(q).connect(f); o.k = k; return o; });
    this.lump = this.wave('sine', 12); this.lumpy = c.createGain(); this.lumpy.gain.value = 0.2; this.lump.connect(this.lumpy).connect(shake.gain); this.clatter = this.loop('bandpass', 1500, 1.2);
    this.tyres = this.loop('lowpass', 300, 0.5); this.spray = this.loop('highpass', 2600, 0.4); this.wind = this.loop('bandpass', 620, 0.5); this.squeal = this.loop('bandpass', 1150, 9);
    this.rain = this.loop('bandpass', 3800, 0.35); this.roof = this.loop('bandpass', 900, 0.8); this.town = this.loop('lowpass', 170, 0.4);
    // Two passing vehicles at a time, each on its own side of your head.
    this.passing = [0, 1].map(() => { const pan = c.createStereoPanner?.() ?? c.createGain(), v = this.gain(0, pan); pan.connect(out); const s = c.createBufferSource(), q = c.createBiquadFilter(), o = this.wave('sawtooth', 50), h = c.createGain(); s.buffer = n; s.loop = true; q.type = 'lowpass'; q.frequency.value = 700; h.gain.value = 0.5; s.connect(q).connect(v); o.connect(h).connect(q); s.start(); return { pan, v, q, o }; });
    // The ambulance's two-tone.
    this.siren = this.gain(0); const s = this.wave('triangle', 700), w = this.wave('square', 0.55), k = c.createGain(); k.gain.value = 130; w.connect(k).connect(s.frequency); s.connect(this.siren);
  }
  gain(v, to = this.out) { const g = this.ctx.createGain(); g.gain.value = v; g.connect(to); return g; }
  wave(type, hz) { const o = this.ctx.createOscillator(); o.type = type; o.frequency.value = hz; o.start(); return o; }
  loop(type, hz, Q) { const c = this.ctx, s = c.createBufferSource(), f = c.createBiquadFilter(), g = this.gain(0); s.buffer = this.noise; s.loop = true; f.type = type; f.frequency.value = hz; f.Q.value = Q; s.connect(f).connect(g); s.start(0, Math.random()); g.tone = f; return g; }
  to(param, v, t = 0.1) { param.setTargetAtTime(v, this.ctx.currentTime, t); }
  mute(m) { this.on = !m; if (m) this.hush(); if (this.ctx) this.to(this.out.gain, m ? 0 : 0.8, 0.03); }
  // What you are driving, and where.
  set(kind, scene) { this.kind = ENGINES[kind] ? kind : 'car'; this.scene = scene; this.parked = undefined; this.thunderAt = undefined; }
  // Called every frame. `near` holds vehicles close by: { side -1..1, away m, closing m/s, big }.
  run({ speed = 0, throttle = 0, brake = 0, slide = 0, live = false, inside = true, near = [], signal = false, reverse = false }) {
    const c = this.ctx; if (!c) return; const now = c.currentTime, e = ENGINES[this.kind], v = Math.abs(speed), { gear, hz } = revs(this.kind, speed, throttle), on = live ? 1 : 0, S = this.scene, load = Math.abs(throttle);
    for (const o of this.osc) this.to(o.frequency, hz * o.k, gear === this.gear ? 0.08 : 0.16); if (gear !== this.gear && live && v > 1) { if (e.air) this.hiss(0.16, 0.12, 2400); this.engine.gain.setTargetAtTime(0.05 * e.level, now, 0.03); this.lull = now + 0.18; } this.gear = gear;
    this.to(this.filter.frequency, (150 + hz * 3 + load * 620) * e.bright * (inside ? 1 : 1.5), 0.1); this.to(this.lump.frequency, hz * 0.5, 0.1); this.to(this.lumpy.gain, e.rough * (1.1 - Math.min(0.7, v / 22)), 0.2); this.to(this.clatter.gain, on * e.rough * 0.02 * (1 + load), 0.15);
    if (!(now < this.lull)) this.to(this.engine.gain, on * e.level * (0.2 + load * 0.17 + Math.min(0.06, v * 0.004)), 0.1);
    this.to(this.tyres.gain, on * Math.min(0.34, v * 0.017), 0.15); this.to(this.tyres.tone.frequency, 160 + v * 26, 0.2); this.to(this.spray.gain, on * (S.wet ? Math.min(0.085, v * 0.0055) : 0), 0.2); this.to(this.wind.gain, on * (Math.min(0.12, Math.max(0, v - 7) * 0.008) + (S.wind ?? 0) * (0.11 + 0.07 * Math.sin(now * 0.61) + 0.05 * Math.sin(now * 1.43)) * (inside ? 0.7 : 1)), 0.3); this.to(this.wind.tone.frequency, 620 - (S.wind ?? 0) * 190 + (S.wind ?? 0) * 130 * Math.sin(now * 0.9), 0.4); this.to(this.squeal.gain, on * clamp(slide, 0, 1) * (S.snow ? 0.2 : 0.95), 0.05);
    this.to(this.rain.gain, on * (S.rain ?? 0) * 0.055, 0.4); this.to(this.roof.gain, on * (S.rain ?? 0) * (inside ? 0.06 : 0.015), 0.4); this.to(this.town.gain, on * (S.town ? 0.13 : 0.05), 0.5); this.to(this.siren.gain, on * (S.siren ? 0.1 : 0), 0.2);
    this.passing.forEach((p, i) => { const q = near[i]; this.to(p.v.gain, q && live ? 0.5 / (1 + q.away * q.away * 0.03) * Math.min(1, 0.35 + q.speed * 0.07) * (inside ? 0.6 : 1) : 0, 0.1); if (!q) return; if (p.pan.pan) this.to(p.pan.pan, clamp(q.side, -0.9, 0.9), 0.08); this.to(p.o.frequency, (q.big ? 30 : 48) * (1 + q.speed * 0.05) * (1 + clamp(q.closing, -20, 20) / 90), 0.08); this.to(p.q.frequency, 380 + q.speed * 45, 0.1); });
    if (!live) return;
    // Things that happen now and then.
    if (e.air && this.parked === false && v < 0.15) this.air(); this.parked = v < 0.15; if (reverse && e.air && now > (this.pip ?? 0)) { this.pip = now + 1; this.tone(1050, 0.45, 0.06, 'square'); }
    if (signal && now > (this.tick ?? 0)) { this.tick = now + 0.37; this.tock = !this.tock; this.click(this.tock ? 1900 : 1450); }
    if (S.rain && now > (this.drop ?? 0)) { this.drop = now + 0.03 + Math.random() * 0.16 / S.rain; this.hiss(0.025, 0.05 + Math.random() * 0.07, 900 + Math.random() * 2200); }
    if (S.storm) { this.thunderAt ??= now + 2 + Math.random() * 4; if (now > this.thunderAt) { this.thunderAt = now + 9 + Math.random() * 14; this.thunder(); } }
    if (now > (this.call ?? 3)) { this.call = now + 1.2 + Math.random() * 5; if (S.birds) this.bird(); else if (S.crickets) this.cricket(); }
  }
  // Closer means quicker; a steady tone means stop.
  sensor(gap) { if (!this.ctx || gap > 1.6 || this.ctx.currentTime < this.nextBeep) return; this.tone(1150, 0.06, 0.12); this.nextBeep = this.ctx.currentTime + (gap < 0.25 ? 0.07 : 0.1 + gap * 0.36); }
  tone(hz, len, vol, type = 'sine', to = hz, at = 0) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, o = c.createOscillator(), g = c.createGain(); o.type = type; o.frequency.setValueAtTime(hz, t); o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.006); g.gain.setValueAtTime(vol, t + len * 0.6); g.gain.exponentialRampToValueAtTime(0.0008, t + len); o.connect(g).connect(this.out); o.start(t); o.stop(t + len + 0.02);
  }
  hiss(len, vol, hz, at = 0, Q = 0.6) {
    if (!this.ctx) return; const c = this.ctx, t = c.currentTime + at, s = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); s.buffer = this.noise; s.loop = true; f.type = 'bandpass'; f.frequency.value = hz; f.Q.value = Q;
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0008, t + len); s.connect(f).connect(g).connect(this.out); s.start(t, Math.random()); s.stop(t + len);
  }
  click(hz) { this.hiss(0.04, 1.9, hz, 0, 1.4); }
  air() { this.hiss(0.55, 0.42, 3400); this.hiss(0.3, 0.2, 1800, 0.08); }
  thunder() { this.hiss(0.5, 0.5, 420); for (let i = 0; i < 5; i++) this.hiss(1.6 + Math.random(), 0.95 - i * 0.13, 60 + Math.random() * 70, 0.12 + i * 0.34 + Math.random() * 0.2, 0.9); }
  bird() { const b = 2300 + Math.random() * 1500, n = 2 + Math.floor(Math.random() * 4); for (let i = 0; i < n; i++) this.tone(b * (1 + Math.random() * 0.2), 0.07, 0.022, 'sine', b * (1.2 - Math.random() * 0.35), i * 0.11); }
  cricket() { for (let i = 0; i < 6; i++) this.tone(4300, 0.03, 0.012, 'triangle', 4300, i * 0.055); }
  moo() { this.tone(150, 0.5, 0.3, 'sawtooth', 185); this.tone(185, 0.9, 0.3, 'sawtooth', 118, 0.42); }
  crash() { this.hiss(0.7, 1.4, 700); this.hiss(0.25, 1, 3200); this.tone(120, 0.35, 0.9, 'square', 38); for (let i = 0; i < 9; i++) this.tone(2200 + Math.random() * 3600, 0.06, 0.07, 'triangle', 1800, 0.15 + Math.random() * 0.7); }
  scuff() { this.hiss(0.35, 0.6, 1800); this.tone(310, 0.3, 0.09, 'sawtooth', 240); }
  thud() { this.tone(80, 0.18, 0.8, 'sine', 40); this.hiss(0.1, 0.4, 300); }
  doors() { if (ENGINES[this.kind].air) { this.air(); this.thud(); } else { this.click(700); this.tone(95, 0.12, 0.6, 'sine', 55, 0.5); this.hiss(0.09, 0.4, 420, 0.5); } }
  // One trip of the wipers: rubber up, rubber back, and the soft knock at the bottom.
  wipe() { this.hiss(0.34, 0.09, 1300, 0, 1.4); this.hiss(0.34, 0.07, 1050, 0.52, 1.4); this.tone(92, 0.07, 0.07, 'sine', 70, 1.02); }
  // The pump: a motor, fuel running, and the click when the tank is full.
  fill() { this.tone(98, 3.4, 0.07, 'sawtooth', 98, 0.6); this.hiss(3.4, 0.12, 900, 0.7); this.hiss(0.05, 1.2, 1500, 4.05, 2); }
  honk(deep = false) { for (const h of deep ? [185, 233] : [392, 494]) { this.tone(h, 0.42, 0.15, 'sawtooth'); this.tone(h, 0.24, 0.12, 'sawtooth', h, 0.55); } }
  // A horn that plays a tune: [hertz, seconds] for each note.
  tune(notes) { let at = 0; for (const [h, s] of notes) { for (const k of [1, 1.26]) this.tone(h * k, s * 0.95, 0.1, 'sawtooth', h * k, at); at += s + 0.02; } }
  beep(deep = ENGINES[this.kind].air) { for (const h of deep ? [147, 185, 220] : [415, 523]) this.tone(h, 0.5, 0.16, 'sawtooth'); }
  tap() { this.click(1200); }
  chime() { this.tone(880, 0.16, 0.12, 'sine'); this.tone(1175, 0.26, 0.12, 'sine', 1175, 0.12); }
  ticket() { this.tone(660, 0.12, 0.25, 'triangle'); this.tone(440, 0.24, 0.25, 'triangle', 440, 0.13); }
  blues() { for (let i = 0; i < 4; i++) { this.tone(620, 0.32, 0.14, 'sine', 960, i * 0.64); this.tone(960, 0.32, 0.14, 'sine', 620, i * 0.64 + 0.32); } }
  win() { [523, 659, 784, 1047].forEach((h, i) => this.tone(h, 0.3, 0.2, 'triangle', h, i * 0.11)); }
  // Spoken directions, only in a voice that lives on the device: nothing is sent anywhere.
  say(words, now = false) {
    const S = globalThis.speechSynthesis; if (!this.on || !S || !globalThis.SpeechSynthesisUtterance) return false; const v = S.getVoices().filter(v => v.localService && /^en/i.test(v.lang)), pick = v.find(v => /GB/i.test(v.lang)) ?? v[0]; if (!pick) return false;
    if (now) S.cancel(); else if (S.speaking) return false; const u = new SpeechSynthesisUtterance(words); u.voice = pick; u.lang = pick.lang; u.rate = 1.02; u.volume = 1; if (this.ctx) { u.onstart = () => this.to(this.out.gain, 0.42, 0.1); u.onend = u.onerror = () => this.to(this.out.gain, this.on ? 0.8 : 0, 0.2); } S.speak(u); return true;
  }
  hush() { try { globalThis.speechSynthesis?.cancel(); } catch {} }
}
