// Draws a level: driver's seat with three working mirrors, or straight down from above.
import * as THREE from '../vendor/three.module.min.js';
import { prop, cabin, souvenir, mat, canvasTexture, stripes, box } from './models.js';
import { gather, farOf, Fleet, vehicleOf, MODEL_OF } from './assets.js';
import { drawTown, drawPass, drawPlots, metres, scaled, NEAR, AIR } from './scenery.js';
import { Sky } from './sky.js';
import { PROPS } from './level.js';
import { drawStations } from './station.js';
import { WetRoad, Fire, Finish, Breakage, rain, flakes, snowy, SNOW } from './fx.js';
import { Windscreen, SideWindow } from './screen.js';
import { gust } from './shift.js';
import { dent } from './carbody.js';
import { X, Z, H, V, STEER, SLOPE, TRAIL, WHEELS, RAD, MOVER } from './core.js';

const EXTERIOR = 1, INTERIOR = 2;
const TAB = new THREE.CircleGeometry(0.5, 3, Math.PI / 2), TABS = new THREE.MeshBasicMaterial({ color: '#ffd23e', toneMapped: false });
const THEMES = {
  street: { sky: ['#8fc3dc', '#f7dfb8'], fog: '#f1dcb9', near: 40, far: 120, sun: '#ffe2ae', power: 3.1, dir: [-14, 17, 12], fill: ['#cfe6f2', '#a98a68', 1.1], ground: '#c8a983', road: '#67646a' },
  lot: { sky: ['#7fbbe0', '#e9efe9'], fog: '#e3e9e4', near: 45, far: 130, sun: '#fff1d2', power: 3.2, dir: [12, 20, 10], fill: ['#d5e9f5', '#9c927f', 1.2], ground: '#bfae92', road: '#6f6d70' },
  wet: { sky: ['#8c9aa6', '#cfd3d0'], fog: '#c3c9c8', near: 22, far: 85, sun: '#f2f1ea', power: 1.2, dir: [8, 20, 9], fill: ['#d7e0e6', '#7c776e', 1.9], ground: '#8f8069', road: '#5a5b61', wet: 0.9, rain: 0.6 },
  night: { sky: ['#0b1630', '#3b3a58'], fog: '#28304a', near: 18, far: 85, sun: '#9db8ff', power: 0.7, dir: [-9, 18, 8], fill: ['#6d82b4', '#3d3328', 0.95], ground: '#7a6a58', road: '#4c4b52', night: true },
  storm: { sky: ['#0a1220', '#2c3444'], fog: '#222b3a', near: 14, far: 62, sun: '#a9bbdd', power: 0.6, dir: [7, 18, 9], fill: ['#7d90b2', '#3a3430', 1.15], ground: '#5d5449', road: '#434349', night: true, wet: 1, rain: 1 },
  clear: { sky: ['#2f6db3', '#c6dcea'], fog: '#c3d6e2', near: 110, far: 620, sun: '#fff0d6', power: 3.6, dir: [-16, 24, 14], fill: ['#bcd7ee', '#7f7a68', 0.7], cover: 0.5, cloud: ['#ffffff', '#a9b8c8'] },
  dusk: { sky: ['#3a4f86', '#f2b27a'], fog: '#d9ab8a', near: 70, far: 480, sun: '#ffb066', power: 2.9, dir: [-22, 7.5, 9], fill: ['#a7a9cc', '#7d6350', 0.75], cover: 0.6, cloud: ['#ffc9a0', '#75698a'], dim: true },
  rain: { sky: ['#6d7a86', '#b4bcc0'], fog: '#a9b2b6', near: 30, far: 260, sun: '#eef1f2', power: 1.0, dir: [8, 22, 9], fill: ['#c3ced6', '#6f6d66', 1.25], wet: 0.9, rain: 0.7, cover: 0.95, cloud: ['#a9b2b8', '#6f7a84'], dim: true },
  nightfall: { sky: ['#070d1f', '#28304c'], fog: '#1d2742', near: 40, far: 330, sun: '#a9c0ff', power: 1.15, dir: [-9, 18, 8], fill: ['#7285bd', '#3a3530', 1.35], night: true, cover: 0.42, cloud: ['#2c3550', '#10162a'] },
  mist: { sky: ['#a9b9c3', '#dfe3e0'], fog: '#d5dad8', near: 8, far: 135, sun: '#fff3dc', power: 1.7, dir: [-18, 12, 12], fill: ['#dbe5ea', '#8d897c', 1.2], cover: 0.8, cloud: ['#eceeea', '#c3ccd0'], mist: true, dim: true },
  tempest: { sky: ['#0b111c', '#2a313d'], fog: '#1d2430', near: 14, far: 150, sun: '#b4c6e6', power: 0.9, dir: [7, 18, 9], fill: ['#7f90b5', '#3a3632', 1.5], night: true, wet: 1, rain: 1, cover: 1, cloud: ['#2b3340', '#10151e'] },
  snow: { sky: ['#8f9dab', '#dbe1e6'], fog: '#ccd4db', near: 18, far: 200, sun: '#fff6e8', power: 1.25, dir: [-12, 20, 10], fill: ['#dfe8f0', '#aab0b6', 1.35], cover: 0.95, cloud: ['#d9dfe5', '#9aa6b2'], snow: 1, dim: true },
  gale: { sky: ['#4b7fb4', '#d5dfe4'], fog: '#c9d3d6', near: 90, far: 520, sun: '#fff0d6', power: 2.7, dir: [-16, 20, 14], fill: ['#c3d6e4', '#7f7a68', 0.85], cover: 0.68, cloud: ['#f4f5f4', '#8794a2'], gale: 1 },
  basement: { sky: ['#34383c', '#34383c'], fog: '#34383c', near: 16, far: 46, sun: '#fff4dc', power: 0.9, dir: [2, 14, 3], fill: ['#e9efe9', '#6f6a60', 1.25], ground: '#83807a', road: '#83807a' },
};

import { haulTrailer, RIDES } from './trailer.js';
import { drawPort } from './port.js';
import { Phone } from './phone.js';
export class View {
  constructor(canvas, core) {
    const r = this.r = new THREE.WebGLRenderer({ canvas, antialias: true, stencil: false, powerPreference: 'high-performance' });
    r.shadowMap.enabled = true; r.shadowMap.type = THREE.PCFSoftShadowMap; r.shadowMap.autoUpdate = false;
    r.toneMapping = THREE.ACESFilmicToneMapping; r.toneMappingExposure = 1.05; r.autoClear = false;
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.06, 1200); this.sky = new Sky(); this.chase = false;
    this.soft = this.software(); this.wet = new WetRoad(); this.finish = new Finish(); this.broken = new Breakage(core); this.fires = []; this.quality = this.software() ? 0 : matchMedia('(pointer: coarse)').matches ? 1 : 3; this.slow = 0; this.still = matchMedia('(prefers-reduced-motion: reduce)').matches; this.lit = true;
    this.look = { yaw: 0, pitch: 0 }; this.shake = 0; this.top = this.hero = false; this.topPos = new THREE.Vector3(); this.marks = [];
    this.hud = new THREE.Scene(); this.hudCam = new THREE.OrthographicCamera(0, 1, 1, 0, -10, 10);
    this.mirrors = [['centre', 26, 3.5], ['left', 34, 1.45], ['right', 34, 1.45]].map(([name, fov, aspect]) => {
      const rt = new THREE.WebGLRenderTarget(name === 'centre' ? 672 : 384, name === 'centre' ? 192 : 265, { type: THREE.HalfFloatType, samples: this.soft ? 0 : 4 });
      const cam = new THREE.PerspectiveCamera(fov, aspect, 0.06, 500);
      cam.layers.enable(name === 'centre' ? 0 : EXTERIOR);
      const g = new THREE.Group();
      const shell = new THREE.Mesh(rounded(aspect, 1, 0.24, 0.075), new THREE.MeshBasicMaterial({ color: '#17181a', toneMapped: false }));
      const face = new THREE.Mesh(rounded(aspect, 1, 0.2, 0, true), new THREE.MeshBasicMaterial({ map: rt.texture, fog: false }));
      face.position.z = 1; g.add(shell, face); this.hud.add(g);
      return { name, rt, cam, g, aspect };
    });
    this.pane = 0; this.honks = []; this.resize();
  }
  // No graphics card, so every pixel is drawn by the processor: start at the lowest detail.
  software() { const gl = this.r.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return /swiftshader|llvmpipe|softpipe|basic render|software/i.test(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); }
  resize() {
    const c = this.r.domElement, w = c.clientWidth || innerWidth, h = c.clientHeight || innerHeight;
    const ratio = Math.min(devicePixelRatio || 1, [0.5, 0.85, 1.25, 2][this.quality]); this.r.setPixelRatio(ratio); this.r.setSize(w, h, false);
    const W = Math.round(w * ratio), Hh = Math.round(h * ratio); this.finish.resize(W, Hh, this.quality > 1 ? 4 : 0, this.quality === 0); this.wet.resize(W, Hh);
    this.w = w; this.h = h; this.cam.aspect = w / h;
    Object.assign(this.hudCam, { right: w, top: h }); this.hudCam.updateProjectionMatrix();
    // The mirrors belong to the sky: the middle one at the top, the others in the top corners under the title and the buttons, all above the horizon.
    const wide = w > h, cw = Math.min(w * (wide ? 0.26 : 0.4), 390), pad = Math.max(12, w * 0.014, parseFloat(getComputedStyle(document.getElementById('top')).left) || 0), side = this.mirrors.find(m => m.name === 'left').aspect;
    const low = s => document.querySelector(s).getBoundingClientRect().bottom, under = wide ? Math.max(low('#top > div'), low('.tools')) + (h < 480 ? 12 : 17) : Math.max(126, low('.tools') + 10), sky = this.skyline() - h * 0.02;
    const sh = wide ? Math.min(h * 0.19, 165, Math.max(h * 0.15, sky - under)) : Math.min(h * 0.13, w * 0.215 / side);
    for (const m of this.mirrors) {
      m.cam.far = [140, 220, 340, 500][this.quality]; m.cam.updateProjectionMatrix();
      const k = m.name === 'centre' ? cw / m.aspect : sh; m.g.scale.set(k, k, 1);
      m.g.position.set(m.name === 'centre' ? w / 2 : m.name === 'left' ? pad + sh * side / 2 + 6 : w - pad - sh * side / 2 - 6, h - k / 2 - (wide && m.name === 'centre' ? 14 : under), 0);
    }
  }
  // What the driver sees, as slopes from the eye: left, right, up and down. The eye stays where the driver sits and looks straight
  // ahead; the picture is a window in front of it, wide enough for the windscreen from pillar to pillar. Every screen shows the same
  // angles, never stretched: a smaller screen shows them smaller, and only an upright one loses the far ends.
  get gaze() {
    const v = this.built?.vehicle, tall = this.h >= this.w, ex = v?.eye[0] ?? -0.38, L = 1, R = Math.max(1.35, Math.min(1.8, ((v?.halfW ?? 0.9) - ex) / 1.05 * 1.12)), most = (tall ? 2.7 : 1.6) * this.w / this.h;
    const wide = Math.min(L + R, most), l = L / (L + R) + (tall ? 0.03 : 0), high = wide * this.h / this.w, up = tall ? 0.36 : 0.45; return [wide * l, wide * (1 - l), high * up, high * (1 - up)];
  }
  // Where on the screen something `down` radians below level is; the horizon when that is nothing.
  skyline(down = 0) { const [, , up, low] = this.gaze; return this.h * (up + Math.tan(down)) / (up + low); }
  // Fetch the models and surfaces a street needs, then build it.
  async load(level, built, tell) {
    const want = new Set([built.vehicle.model, 'arms']); if (built.vehicle.cab) want.add('cab'); if (built.load) want.add(RIDES[built.load][0]); if (built.port || built.vehicle.tow?.decks) for (const m of ['modern', 'hatch', 'sedan_lo', 'classic_lo', 'safari_lo']) want.add(m);
    built.things.forEach((t, i) => { t.model ??= { car: ['hatch', 'modern', 'sedan', 'classic'][i % 4], suv: 'safari', auto: 'auto', bike: 'bike' }[t.t]; if (t.model) { const m = MODEL_OF[t.model]; want.add(m); if (farOf(m)) want.add(farOf(m)); } if (t.t === 'cow') want.add('cow'); });
    for (const b of built.buildings ?? []) want.add('b_' + b.m); if (built.map === 'town') for (const m of ['t_birch', 't_ash', 't_beech', 's_lamp', 's_bench', 's_hydrant']) want.add(m); else if (built.map === 'pass') want.add('t_pine'); else { if (built.things.some(t => t.t === 'building')) for (const m of ['brick', 'villa', 'corner', 'loft', 'old']) want.add('b_' + m); if (built.things.some(t => t.t === 'tree')) want.add('t_ash'); if (built.things.some(t => t.t === 'lamp')) want.add('s_lamp'); }
    const run = this.run = (this.run ?? 0) + 1, art = await gather([...want], built.map === 'town' ? ['road', 'pavement', 'grass', 'stone'] : built.map === 'pass' ? ['road', 'hill', 'rock', 'stone'] : ['road', 'pavement', 'hill', 'stone'], tell); if (run !== this.run) return false;
    this.build(level, built, art); return true;
  }
  build(level, built, art) {
    this.bay = this.sign = null; this.scene?.traverse(o => { if (!o.isInstancedMesh && !o.userData.shared) o.geometry?.dispose(); else o.dispose?.(); });
    this.halos = []; this.honks = [];
    const T = this.T = THEMES[level.theme] ?? THEMES.street, s = this.scene = new THREE.Scene();
    this.level = level; this.built = built; this.art = art; this.far = !!built.map; this.sky.set(T); s.add(this.sky.mesh);
    s.fog = new THREE.Fog(T.fog, T.near, T.far);
    s.environment = this.sky.light(this.r); s.environmentIntensity = T.night ? 0.9 : level.theme === 'basement' ? 0.5 : 0.85;
    s.add(new THREE.HemisphereLight(...T.fill));
    const sun = this.sun = new THREE.DirectionalLight(T.sun, T.power);
    sun.castShadow = true; sun.shadow.mapSize.set(2048, 2048); sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.03;
    const reach = this.far ? 46 : 22; Object.assign(sun.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 1, far: 190 }); s.add(sun, sun.target);

    // A fixed set of lamps, moved to wherever they matter most, so shaders never recompile mid-drive.
    this.pool = Array.from({ length: 4 }, () => { const l = new THREE.PointLight('#ffc27a', 0, 15, 1.7); s.add(l); return l; }); this.sources = []; this.fires = [];
    const beam = this.beam = new THREE.SpotLight('#fff0d0', 0, this.far ? 70 : 34, 0.5, 0.6, 1.25); beam.castShadow = true; beam.shadow.mapSize.set(1024, 1024); beam.shadow.bias = -0.002; beam.shadow.camera.near = 0.4; s.add(beam, beam.target);
    this.brakeGlow = new THREE.PointLight('#ff2a18', 0, 7, 1.8); s.add(this.brakeGlow);
    this.wet.u.uWet.value = T.wet ?? 0; this.wet.u.uRain.value = T.rain ?? 0; this.wet.setPools((level.zones ?? []).filter(z => z.t === 'water'));
    if (T.rain) s.add(this.drops = rain(Math.round(1700 * T.rain), AIR)); else if (T.snow) s.add(this.drops = flakes(4200, AIR, { size: 0.05, fall: 1.35, drift: 0.8, colours: ['#ffffff', '#f1f5fa'] })); else if (T.gale) s.add(this.drops = flakes(150, AIR, { size: 0.085, fall: 0.5, drift: 0.75, colours: ['#a4732c', '#7d8a3a', '#b8933f', '#6d4a22'] })); else this.drops = null; SNOW.value = T.snow ?? 0; this.air = AIR;
    this.broken.clear(); s.add(this.broken.group);
    if (built.map === 'town') drawTown(s, built, art, this.wet, T.night); else if (built.map === 'pass') { drawPass(s, built, art, this.wet); if (built.port) drawPort(s, built, art, T.night); } else {
      this.flat(0, 0, 500, 500, 0, -0.03, new THREE.MeshStandardMaterial({ ...scaled(art.surfaces.hill, 6), color: T.ground, roughness: 1 }), true);
      level.ground.forEach((p, i) => {
        const paved = p.t === 'concrete' && level.theme !== 'basement';
        this.flat(p.x, p.z, p.w, p.l, p.r, -0.02 + i * 0.004, this.wet.material({ ...scaled(art.surfaces[paved ? 'pavement' : 'road'], paved ? 3 : 5), color: paved ? '#cfcabf' : '#9a9a9e', roughness: 0.95 }), true);
        if (p.t === 'road') this.centreLine(p);
      });
      drawPlots(s, built.things, art, T.night);
    }
    if (built.stations?.length) this.sources.push(...drawStations(s, built, art, this.wet, T.night));
    for (const b of level.bays ?? []) for (let i = 0; i <= b.n; i++) this.flat(b.x + (i - 0.5) * b.w, b.z, 0.09, b.l, 0, 0.006, mat('#efeadb'));
    for (const z of level.zones ?? []) this.zone(z);
    this.goal(level.goal);
    snowy(s); this.tall = []; this.canopies = []; s.traverse(o => { if (o.userData.canopy) this.canopies.push(o); });
    this.fleet = new Fleet(art.models, built.things); s.add(this.fleet.group); this.still0 = built.things.map(p => [p.x, p.model ? p.y ?? 0 : 0, p.z, (p.r ?? 0) * RAD, p.model ? p.pitch ?? 0 : 0]);
    this.things = built.things.map((p, i) => {
      const a = (p.r ?? 0) * RAD, night = T.night || T.dim; let g = null;
      if (p.t === 'cow') g = this.cow(art.models.cow);
      else if (p.t === 'tree' && !built.map) g = vehicleOf(art.models.t_ash, 0.7).group;
      else if (p.t === 'lamp' && !built.map) { g = new THREE.Group(); const l = vehicleOf(art.models.s_lamp).group; l.rotation.y = -Math.PI / 2; g.add(l); }
      else if (!p.model && !['tree', 'lamp', 'building', 'stone', 'rail', 'bench', 'pump'].includes(p.t) && !(p.t === 'wall' && p.h <= 2)) g = prop(p);
      if (g) { g.position.set(p.x, built.map ? 0.0 : 0, p.z); g.rotation.y = a; s.add(g); if (g.userData.tall || p.t === 'tree' || p.t === 'lamp') this.tall.push(g); }
      if (p.t === 'lamp' && !p.sign && T.night) this.sources.push({ p: new THREE.Vector3(p.x - Math.sin(a) * 1.2, 4.7, p.z - Math.cos(a) * 1.2), c: '#ffc27a', i: built.map ? 60 : 34 });
      if (p.t === 'brazier') { const f = new Fire(0.62); f.u.uPower.value = 1; f.mesh.position.set(p.x, 0.62, p.z); s.add(f.mesh); this.fires.push(f); this.sources.push({ p: new THREE.Vector3(p.x, 1.35, p.z), c: '#ff8a35', i: 16, fire: f }); }
      if (p.mover && p.model && p.model !== 'trailer' && night) { const h = new THREE.Group(); h.position.set(p.x, 0, p.z); this.headlamps(h, p); s.add(h); (this.halos ??= []); this.halos[i] = h; }
      return g;
    });
    this.wreck = new Fire(0.95); s.add(this.wreck.mesh); this.fires.push(this.wreck); this.wreckLight = { p: new THREE.Vector3(), c: '#ff7a2a', i: 30, fire: this.wreck }; this.sources.push(this.wreckLight);
    this.roof = null; if (level.theme === 'basement') this.ceiling();
    const v = built.vehicle;
    this.car = new THREE.Group(); this.car.rotation.order = 'YXZ'; s.add(this.car); this.rolled = 0;
    // The same car twice over: from outside, and, if the model has a cabin, from the driver's seat.
    this.body = vehicleOf(art.models[v.model], v.scale ?? 1); this.shell = this.body.group; this.shell.position.z = -v.axle; this.shell.traverse(o => { o.layers.set(EXTERIOR); if (!v.cab) o.layers.enable(INTERIOR); }); this.dents = []; this.car.add(this.shell);
    if (v.color === '#c22a1e') this.shell.traverse(o => { if (/PaintClean/.test(o.material?.name)) { o.material = o.material.clone(); o.material.metalness = 0.4; o.material.roughness = 0.28; } });
    this.glow = new THREE.Mesh(new THREE.PlaneGeometry(9, 26).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: canvasTexture(128, 256, c => { const im = c.createImageData(128, 256); for (let y = 0; y < 256; y++) for (let x = 0; x < 128; x++) { const far = 1 - y / 256, w = 0.2 + far * 0.75, u = Math.abs(x / 64 - 1) / w, a = Math.max(0, 1 - u * u) ** 2 * Math.min(1, far * 9) * (1 - far) ** 1.4 * 0.62, k = (y * 128 + x) * 4; im.data[k] = 255; im.data[k + 1] = 230; im.data[k + 2] = 186; im.data[k + 3] = a * 255; } c.putImageData(im, 0, 0); }), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 })); this.glow.position.set(0, 0.05, -v.front - 11.5); this.car.add(this.glow);
    this.trailer = null; if (v.tow) { const own = v.tow.deck, t = own ? haulTrailer(v.tow, art.models, built.load) : vehicleOf(art.models[v.model], 1, { trailer: true }); this.trailer = new THREE.Group(); this.trailer.rotation.order = 'YXZ'; if (!own) t.group.position.z = -(5.04 - v.tow.axle); t.group.traverse(o => o.layers.set(EXTERIOR)); this.trailer.add(t.group); this.trailer.userData = t; s.add(this.trailer); }
    this.cockpit = cabin(v, art.models, this.body); this.phone ??= new Phone(); this.cockpit.group.add(this.phone.group); this.phone.group.visible = !!built.map; this.spot = this.edge = null; this.cockpit.group.traverse(o => o.layers.set(INTERIOR)); this.car.add(this.cockpit.group); this.keepsake(); if (this.plates) this.learner(); this.window = new SideWindow(v, this.cockpit.eye, T, INTERIOR); this.car.add(this.window.group); this.screen = new Windscreen(v, this.cockpit.eye, T, INTERIOR); this.car.add(this.screen.group); this.gauge(); this.panes = []; this.car.traverse(o => { if (o.userData.glass) { o.material = o.material.clone(); this.panes.push(o.material); o.userData.opacity = o.material.opacity; } });
    const e = this.cockpit.eye, place = { centre: v.cab ? [0, v.height - 0.35, v.rear + (v.tow ? v.tow.axle + v.tow.tail + 1.8 : 0.1), 0, -0.08] : [0, e.y + 0.12, e.z - 0.1, 0, -0.035], left: [-v.halfW - 0.16, e.y - 0.1, e.z - 0.62, -0.2, -0.13], right: [v.halfW + 0.16, e.y - 0.1, e.z - 0.62, 0.2, -0.13] };
    for (const m of this.mirrors) { const [x, y, z, yaw, pitch] = place[m.name]; this.car.add(m.cam); m.cam.position.set(x, y, z); m.cam.rotation.set(pitch, Math.PI + yaw, 0, 'YXZ'); }
    this.marks = []; this.topPos.set(0, 0, 0); s.traverse(o => { if (o.isLight) o.layers.enableAll(); }); this.look.yaw = this.look.pitch = 0; this.snap = this.snap2 = true; this.ignite = 0;
  }
  // A real cow, whose legs swing in the vertex shader as she walks.
  cow(kit) {
    const { group } = vehicleOf(kit), u = { uWalk: { value: 0 }, uStep: { value: 0 } }; group.traverse(o => { if (!o.isMesh) return; o.material = o.material.clone(); o.material.onBeforeCompile = s => { Object.assign(s.uniforms, u); s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nuniform float uWalk,uStep;').replace('#include <begin_vertex>', `#include <begin_vertex>
      float leg=smoothstep(.62,.0,position.y)*step(abs(position.z),.95), ph=uWalk*6.0+(position.x>0.?0.:3.1416)+(position.z>0.?1.571:0.); transformed.z+=sin(ph)*leg*.17*uStep; transformed.y+=max(0.,cos(ph))*leg*.06*uStep; transformed.y+=sin(uWalk*12.)*.008*uStep*(1.-leg); if(position.z<-.75&&position.y>.6){ transformed.y+=sin(uWalk*6.)*.02*uStep; }`); }; });
    const g = new THREE.Group(); g.add(group); group.scale.setScalar(1.25); g.userData.walk = (run, t, going) => { u.uWalk.value = run; u.uStep.value += ((going ? 1 : 0) - u.uStep.value) * 0.05; group.rotation.z = Math.sin(t * 0.9) * 0.006; }; return g;
  }
  flat(x, z, w, l, r, y, m, tiled = false) {
    const g = new THREE.PlaneGeometry(w, l).rotateX(-Math.PI / 2), f = new THREE.Mesh(tiled ? metres(g) : g, m);
    f.position.set(x, y, z); f.rotation.y = (r ?? 0) * RAD; f.receiveShadow = true; this.scene.add(f);
    return f;
  }
  centreLine(p) {
    const along = p.w > p.l, n = Math.floor(Math.max(p.w, p.l) / 4);
    for (let i = 0; i < n; i++) { const d = (i - (n - 1) / 2) * 4; this.flat(p.x + (along ? d : 0), p.z + (along ? 0 : d), along ? 1.8 : 0.1, along ? 0.1 : 1.8, 0, 0.004, mat('#efeadb')); }
  }
  zone(z) {
    if (z.t === 'breaker') {
      const m = new THREE.MeshStandardMaterial({ map: stripes('#f0bf2c', '#26262a', 14), roughness: 0.9 });
      const b = new THREE.Mesh(new THREE.PlaneGeometry(z.w, z.l, 1, 12).rotateX(-Math.PI / 2), m), a = b.geometry.attributes.position;
      for (let i = 0; i < a.count; i++) a.setY(i, 0.012 + 0.1 * Math.cos(a.getZ(i) / z.l * Math.PI) ** 2);
      b.geometry.computeVertexNormals(); b.position.set(z.x, 0, z.z); b.rotation.y = (z.r ?? 0) * RAD; b.receiveShadow = true; this.scene.add(b);
    } else if (z.t === 'pothole') {
      this.blob(z, 1.12, 0.007, mat('#77706a', { roughness: 1 })); this.blob(z, 0.92, 0.01, mat('#2a2624', { roughness: 1 })); this.blob({ ...z, x: z.x + 0.08, z: z.z + 0.1 }, 0.6, 0.012, mat('#3c322a', { roughness: 0.25 }));
    } else if (z.t === 'water') return;   // drawn by the road itself
    else {
      this.blob(z, 1, 0.007, mat('#a08a6c', { roughness: 1 }));
      const n = 150, r = new THREE.InstancedMesh(new THREE.DodecahedronGeometry(0.05), mat('#8d7b64'), n), m = new THREE.Matrix4();
      for (let i = 0; i < n; i++) { const a = i * 2.399, d = Math.sqrt(i / n) * 0.92; m.makeTranslation(z.x + Math.cos(a) * d * z.w / 2, 0.02, z.z + Math.sin(a) * d * z.l / 2); r.setMatrixAt(i, m); }
      this.scene.add(r);
    }
  }
  blob(z, k, y, m) {
    const s = new THREE.Shape();
    for (let i = 0; i < 28; i++) { const a = i / 28 * Math.PI * 2, r = k * (0.93 + 0.09 * Math.sin(a * 3 + z.x) + 0.05 * Math.sin(a * 7 + z.z)); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * z.w / 2, Math.sin(a) * r * z.l / 2); }
    const b = new THREE.Mesh(new THREE.ShapeGeometry(s).rotateX(-Math.PI / 2), m); b.position.set(z.x, y, z.z); b.receiveShadow = true; this.scene.add(b);
  }
  // `controls` lists what is on the screen in front of the road; the mirrors are ours to add.
  // The souvenir stands on the dashboard, on the kerb side and close in, so it is seen against the dashboard and not against the road:
  // drop a line at a few places there and take the first flat one.
  keepsake() {
    this.charm3d = null; if (!this.charm) return; const ck = this.cockpit, e = ck.eye, g = souvenir(this.charm.parts), ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0); ray.layers.enableAll(); this.car.updateWorldMatrix(true, true); ray.far = 0.5;
    const q = new THREE.Quaternion(); ck.group.getWorldQuaternion(q); down.applyQuaternion(q); let at = null;
    for (const dz of this.built.vehicle.cab ? [0.7, 0.75, 0.8, 0.85, 0.9] : [0.9, 0.95, 0.85, 1]) for (const dx of [0.14, 0.17, 0.2, 0.24]) { if (at) break; ray.set(ck.group.localToWorld(new THREE.Vector3(e.x + dx, e.y - 0.05, e.z - dz)), down); const h = ray.intersectObject(this.car, true).find(h => h.object.visible && !h.object.isSkinnedMesh && !h.object.userData.glass && h.object.parent !== this.phone.group); if (h?.face && Math.abs(h.face.normal.clone().transformDirection(h.object.matrixWorld).y) > 0.75 && h.distance < 0.3) at = ck.group.worldToLocal(h.point.clone()); }
    g.position.copy(at ?? new THREE.Vector3(e.x + 0.17, e.y - 0.27, e.z - 0.75)); g.rotation.y = Math.atan2(e.x - g.position.x, e.z - g.position.z) * 0.8; g.traverse(o => o.layers.set(INTERIOR)); ck.group.add(g); this.charm3d = { g, lean: 0, rate: 0, v: 0 };
  }
  // A horn is drawn as well as heard: arcs over whoever it was, fading in about a second.
  honk(i, big) { this.honks.push({ i, age: 0, big }); if (this.honks.length > 3) this.honks.shift(); }
  toot(pose, dt, s) {
    this.toots ??= [0, 1, 2].map(() => { const t = canvasTexture(256, 128, (c, w, h) => { c.lineCap = 'round'; for (const [line, wide] of [['#14213a', 22], ['#ffd23f', 12]]) { c.strokeStyle = line; c.lineWidth = wide; for (const side of [-1, 1]) for (const r of [34, 66, 98]) { c.beginPath(); c.arc(w / 2, h / 2, r, side > 0 ? -0.5 : Math.PI - 0.5, side > 0 ? 0.5 : Math.PI + 0.5); c.stroke(); } } }), m = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, transparent: true, depthWrite: false, fog: false, toneMapped: false })); m.layers.enableAll(); return m; });
    this.honks = this.honks.filter(h => (h.age += dt) < 1.3); this.toots.forEach((m, k) => { if (m.parent !== this.scene) this.scene.add(m); const h = this.honks[k]; m.visible = !!h; if (!h) return; const [x, y, z] = pose(h.i), d = Math.hypot(x - s[X], z - s[Z]), behind = (x - s[X]) * Math.sin(s[H]) + (z - s[Z]) * Math.cos(s[H]) > 0, size = Math.max(behind ? 3.4 : 1.6, d * (behind ? 0.2 : 0.11)) * (0.8 + 0.25 * Math.abs(Math.sin(h.age * 7))); m.position.set(x, y + (h.big ? 3.9 : 2.2) + (behind ? 0.5 : 0), z); m.scale.set(size, size / 2, 1); m.material.opacity = Math.min(1, (1.3 - h.age) * 3); });
  }
  // L-plates, front and back: dropped onto the bodywork from outside, so they sit flat on whatever is there.
  learner() {
    const tex = canvasTexture(128, 128, (c, w, h) => { c.fillStyle = '#fff'; c.fillRect(0, 0, w, h); c.fillStyle = '#d3222a'; c.fillRect(38, 22, 20, 84); c.fillRect(38, 86, 54, 20); }), m = new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, side: THREE.DoubleSide }), v = this.built.vehicle, size = v.height > 2.3 ? 0.32 : 0.2, ray = new THREE.Raycaster(); ray.layers.set(EXTERIOR);
    for (const [on, z, dir] of [[this.car, -v.front - 1, 1], [this.trailer ?? this.car, (v.tow ? v.tow.axle + v.tow.tail : v.rear) + 1, -1]]) {
      on.updateWorldMatrix(true, true); let best = null; const turn = new THREE.Matrix4().extractRotation(on.matrixWorld);
      for (const y of v.height > 2.3 ? [1, 0.85, 1.15, 0.7] : [0.5, 0.42, 0.58, 0.7]) for (const x of [0.26, 0.18, 0.34, 0.5]) { if (best) break; const at = k => { ray.set(on.localToWorld(new THREE.Vector3(x * v.halfW * dir + k, y, z)), new THREE.Vector3(0, 0, dir).applyMatrix4(turn)); ray.far = 2.4; const h = ray.intersectObject(on, true).find(h => h.object.visible && !h.object.userData.glass); return h && on.worldToLocal(h.point.clone()).z; }, a = at(-size / 2), b = at(size / 2); if (a !== undefined && b !== undefined && Math.abs(a - b) < 0.12) best = [x * v.halfW * dir, y, dir > 0 ? Math.min(a, b) : Math.max(a, b), Math.atan2(a - b, size)]; }
      const p = new THREE.Mesh(new THREE.PlaneGeometry(size, size), m), [x, y, zz, yaw] = best ?? [0, 0.5, z + dir, 0]; p.position.set(x, y, zz - dir * 0.015); p.rotation.y = (dir > 0 ? Math.PI : 0) + yaw; p.layers.set(EXTERIOR); p.name = 'plate'; on.add(p);
    }
  }
  // A yellow tab on the dashboard for each side of the vehicle, as driving instructors stick them: a line on the road that runs
  // through the tab is the line that side will take. Everything beside the vehicle on a flat road lies on one plane through the eye,
  // so the tab goes where that plane comes up over the dashboard or the bonnet.
  gauge() {
    this.gauges = []; const e = this.cockpit.eye, v = this.built.vehicle, wide = Math.max(v.halfW, v.tow?.halfW ?? 0), ray = new THREE.Raycaster(), turn = this.car.getWorldQuaternion(new THREE.Quaternion()), from = this.car.localToWorld(new THREE.Vector3(e.x, e.y, e.z)), solid = []; ray.layers.set(INTERIOR); ray.far = 3.5; this.car.updateWorldMatrix(true, true);
    this.car.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.visible && !o.userData.glass && o.layers.isEnabled(INTERIOR) && o.parent !== this.phone.group && o.parent !== this.charm3d?.g && o.parent?.parent !== this.screen.group && o.parent !== this.screen.group) solid.push(o); });
    for (const s of [-1, 1]) {
      const to = d => new THREE.Vector3(s * wide - e.x, -e.y, -d).normalize(); let hit = null; for (let d = 60; d > 1 && !hit; d /= 1.03) { ray.set(from, to(d).applyQuaternion(turn)); const h = ray.intersectObjects(solid, false)[0]; if (h && h.distance > 0.25) hit = { d, far: h.distance }; }
      const { d, far } = hit ?? { d: 4, far: 1 }, near = far * 0.97, size = near * 0.03, m = new THREE.Mesh(TAB, TABS); m.scale.set(size, size, size); m.position.copy(to(d)).multiplyScalar(near).add(new THREE.Vector3(e.x, e.y, e.z)); m.layers.set(INTERIOR); m.renderOrder = 3; m.castShadow = m.receiveShadow = false; this.car.add(m); m.name = 'gauge'; this.gauges.push(m);
    }
  }
  // A thirtieth of the distance to the eye, or 14 points on the glass where the screen is small.
  fitTabs() { const [l, r] = this.gaze, e = this.cockpit.eye, k = Math.max(0.03, 14 * (l + r) / this.w); for (const m of this.gauges) m.scale.setScalar(k * m.position.distanceTo(e)); }
  // It nods when you brake and pull away.
  nod(v, dt) { const c = this.charm3d; if (!c || !(dt > 0)) return; const a = Math.max(-9, Math.min(9, (v - c.v) / dt)); c.v = v; c.rate += (a * -2.2 - c.lean * 160 - c.rate * 5) * Math.min(dt, 0.03); c.lean = Math.max(-0.3, Math.min(0.3, c.lean + c.rate * Math.min(dt, 0.03))); c.g.rotation.x = c.lean; }
  // How far below level the dashboard begins, on the side where the phone goes.
  ledge() {
    const e = this.cockpit.eye, ray = new THREE.Raycaster(), eye = this.car.localToWorld(new THREE.Vector3(e.x, e.y, e.z)), turn = this.car.getWorldQuaternion(new THREE.Quaternion()), hides = []; ray.layers.set(INTERIOR); ray.far = 2.2; this.car.updateWorldMatrix(true, true);
    this.car.traverse(o => { if (o.isMesh && !o.isSkinnedMesh && o.visible && !o.userData.glass && o.layers.isEnabled(INTERIOR) && o.parent !== this.phone.group && o.parent?.parent !== this.screen.group && o.parent !== this.screen.group) hides.push(o); });
    return Math.max(...[0.2, 0.36, 0.52].map(yaw => { for (let d = 0.06; d < 0.46; d += 0.02) { ray.set(eye, new THREE.Vector3(Math.sin(yaw) * Math.cos(d), -Math.sin(d), -Math.cos(yaw) * Math.cos(d)).applyQuaternion(turn)); if (ray.intersectObjects(hides, false).length) return d; } return 0.3; }));
  }
  // The phone stands on the dashboard, never in front of the road: everything from the horizon down to the ledge is out of bounds.
  seatPhone(controls) {
    this.fitTabs();
    const w = this.w, h = this.h, taken = controls.map(e => e.getBoundingClientRect()).filter(r => r.width).map(r => ({ l: r.left, r: r.right, t: r.top, b: r.bottom })); for (const m of this.mirrors) { const { x, y } = m.g.position, k = m.g.scale.y; taken.push({ l: x - k * m.aspect / 2, r: x + k * m.aspect / 2, t: h - y - k / 2, b: h - y + k / 2 }); }
    this.spot = Phone.spot(w, h, taken, this.skyline(), this.skyline(this.edge ??= this.ledge()));
  }
  goal(g) {
    for (const o of [this.bay, this.sign]) if (o) o.removeFromParent(); const y = this.built.height?.(g.x, g.z) ?? 0; this.signY = y;
    const t = canvasTexture(256, Math.round(256 * g.l / g.w), (c, w, h) => {
      c.fillStyle = 'rgba(28,98,196,.62)'; c.fillRect(0, 0, w, h); c.strokeStyle = '#fff'; c.lineWidth = 12; c.strokeRect(10, 10, w - 20, h - 20);
      c.fillStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle';
      if (g.type === 'park') { c.font = '800 150px Overpass, sans-serif'; c.fillText('P', w / 2, h * 0.55); }
      if (g.type === 'reach' || g.nose) for (const y of g.type === 'reach' ? [0.28, 0.5, 0.72] : [0.2]) { c.beginPath(); c.moveTo(w / 2 - 60, h * y + 26); c.lineTo(w / 2, h * y - 26); c.lineTo(w / 2 + 60, h * y + 26); c.lineWidth = 18; c.stroke(); }
    });
    this.bay = this.flat(g.x, g.z, g.w, g.l, g.r, y + 0.03, new THREE.MeshBasicMaterial({ map: t, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }));
    if (this.built.height) { const h = (g.r ?? 0) * RAD, k = this.built.height, f = g.l / 2; this.bay.rotation.set(Math.atan((k(g.x - Math.sin(h) * f, g.z - Math.cos(h) * f) - k(g.x + Math.sin(h) * f, g.z + Math.cos(h) * f)) / g.l), h, 0, 'YXZ'); }
    const sign = new THREE.Sprite(new THREE.SpriteMaterial({ fog: false, map: canvasTexture(128, 128, c => {
      c.fillStyle = '#fff'; c.beginPath(); c.roundRect(0, 0, 128, 128, 20); c.fill(); c.fillStyle = '#1c62c4'; c.beginPath(); c.roundRect(7, 7, 114, 114, 15); c.fill();
      c.fillStyle = c.strokeStyle = '#fff'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.font = '800 92px Overpass, sans-serif';
      if (g.type === 'park') c.fillText('P', 64, 70); else { c.lineWidth = 13; c.beginPath(); c.moveTo(64, 100); c.lineTo(64, 32); c.moveTo(34, 60); c.lineTo(64, 30); c.lineTo(94, 60); c.stroke(); }
    }) }));
    sign.scale.setScalar(this.far ? 1.5 : 0.62); sign.position.set(g.x, y + 2.35, g.z); this.scene.add(sign); this.sign = sign;
  }
  ceiling() {
    const c = this.roof = new THREE.Group(), g = this.level.ground[0], tube = new THREE.MeshBasicMaterial({ color: '#fffbe9' });
    c.add(box(g.w, 0.2, g.l, mat('#8f8d86'), 0, 3.1, 0));
    for (let x = -9; x <= 9; x += 4.5) c.add(box(1.5, 0.05, 0.12, tube, x, 2.95, 0));
    for (const y of [-1.9, 1.9]) c.add(box(g.w, 0.14, 0.14, mat('#c3392d'), 0, 2.8, y));
    c.traverse(o => { o.castShadow = false; }); this.scene.add(c);
    for (const x of [-9, -3, 3, 9]) this.sources.push({ p: new THREE.Vector3(x, 2.6, 0), c: '#fff3d6', i: 13, faulty: x === 3 });
  }
  // Oncoming lights: a hot core, a soft halo that faces you, and a pool of light on the road.
  headlamps(g, p) {
    const kind = p.t === 'car' && p.model === 'bike' ? 'bike' : p.t;
    const soft = (r, gg, b) => canvasTexture(64, 64, c => { const l = c.createRadialGradient(32, 32, 0, 32, 32, 32); l.addColorStop(0, `rgba(${r},${gg},${b},1)`); l.addColorStop(0.25, `rgba(${r},${gg},${b},.35)`); l.addColorStop(1, `rgba(${r},${gg},${b},0)`); c.fillStyle = l; c.fillRect(0, 0, 64, 64); });
    const m = this.lampMats ??= { halo: new THREE.SpriteMaterial({ map: soft(255, 236, 200), blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.75, fog: true }), tail: new THREE.SpriteMaterial({ map: soft(255, 50, 30), blending: THREE.AdditiveBlending, depthWrite: false, opacity: 0.6, fog: true }), pool: new THREE.MeshBasicMaterial({ map: soft(255, 226, 176), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, opacity: 0.34 }) };
    const w = p.w ?? PROPS[p.t][0], L = p.l ?? PROPS[p.t][1], one = kind === 'auto' || kind === 'bike';
    for (const x of one ? [0] : [-w * 0.33, w * 0.33]) for (const [mt, z, r] of [[m.halo, -L / 2 - 0.12, 0.75], [m.tail, L / 2 + 0.1, 0.5]]) { const q = new THREE.Sprite(mt); q.scale.set(r, r, 1); q.position.set(x, 0.72, z); g.add(q); }
    const pool = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 8).rotateX(-Math.PI / 2), m.pool); pool.position.set(0, 0.035, -L / 2 - 3.4); g.add(pool);
  }
  // Break what was hit, bend the car where it touched, and light the fire if it was a hard one.
  impact(sim, index, speed, sign) {
    const s = sim.s, v = this.built.vehicle, thing = this.built.things[index], o = sim.obs.slice(index * 6, index * 6 + 6), n = this.dents.length;
    // Where the two shapes meet: the car's outline points closest to the obstacle.
    const L = v.front + v.rear, pts = []; for (let i = 0; i <= 10; i++) { const t = i / 10; pts.push([-v.halfW + 2 * v.halfW * t, -v.front], [-v.halfW + 2 * v.halfW * t, v.rear], [-v.halfW, -v.front + L * t], [v.halfW, -v.front + L * t]); }
    const sh = Math.sin(s[H]), ch = Math.cos(s[H]), so = Math.sin(o[4]), co = Math.cos(o[4]), world = ([x, z]) => [s[X] + x * ch + z * sh, s[Z] - x * sh + z * ch];
    const near = pts.map(q => { const [x, z] = world(q), dx = x - o[0], dz = z - o[1], u = dx * co - dz * so, w = dx * so + dz * co; return { q, d: Math.hypot(Math.max(Math.abs(u) - o[2], 0), Math.max(Math.abs(w) - o[3], 0)), u, w }; }), least = Math.min(...near.map(a => a.d)), touch = near.filter(a => a.d < least + 0.12), avg = f => touch.reduce((a, t) => a + f(t), 0) / touch.length;
    const local = [avg(t => t.q[0]), avg(t => t.q[1])], at = world(local), front = local[1] < (v.rear - v.front) / 2, mid = (v.front - v.rear) / 2, inward = [Math.abs(local[0]) > v.halfW * 0.9 ? -Math.sign(local[0]) : 0, 0, Math.abs(local[1] + mid) > L * 0.42 ? (front ? 1 : -1) : 0];
    this.broken.group.position.y = this.wreckY = this.built.height?.(at[0], at[1]) ?? 0;
    const away = [-sh * sign, -ch * sign], depth = Math.min(0.34, 0.05 + speed * 0.035), y = 0.62;
    this.shell.updateMatrixWorld(true); const f = (m, p) => dent(m, p, inward, depth, 0.75);
    this.shell.traverse(m => { if (m.userData.skin) f(m, [local[0], y, local[1] + v.axle]); });
    this.dents.push({ x: local[0] / v.halfW, z: (local[1] + mid) / (L / 2), k: Math.min(1, 0.35 + speed / 9), at: local, inward, depth });
    const base = { seed: 17 + n * 31 + index, away, speed, count: 0 }, hot = speed > 4.2, lamps = mat('#e8f2f6', { roughness: 0.05, metalness: 0.2, transparent: true, opacity: 0.75 });
    // Lamp glass and a strip of bumper always go.
    this.broken.burst({ ...base, at, y: 0.66, half: [0.28, 0.11, 0.05], turn: s[H], count: 16, material: lamps, spread: 1.6 });
    this.broken.burst({ ...base, seed: base.seed + 5, at, y: 0.42, half: [0.4, 0.09, 0.05], turn: s[H], count: 7, material: mat(v.color, { roughness: 0.5 }), spread: 1.4 });
    const deep = Math.min(o[2], o[3]), wide = Math.min(0.95, Math.max(o[2], o[3])), t = thing.t;
    const colour = { wall: '#c9876a', building: thing.c ?? '#d9c48a', pillar: '#c7c4bb', kerb: '#8b8882', cone: '#e8541e', bin: '#2f7a45', bollard: '#f0bf2c', brazier: '#4a3b33', tree: '#6e5440', lamp: '#6b7478', stone: '#77736b', rail: '#b9bfc4', bench: '#6e4a30', pump: '#c22f24' }[t] ?? thing.c ?? '#d9d4c5';
    if (t !== 'cow') {
      const solid = ['wall', 'building', 'pillar', 'stone'].includes(t), alongX = o[2] >= o[3], cu = Math.max(-o[2] + wide, Math.min(o[2] - wide, avg(a => a.u))), cw = Math.max(-o[3] + wide, Math.min(o[3] - wide, avg(a => a.w))), thick = solid ? Math.min(deep, 0.09) : Math.min(deep, 0.12), hgt = t === 'kerb' ? 0.08 : t === 'wall' ? Math.min((thing.h ?? 1.6) / 2, 0.62) : solid ? 0.6 : 0.3;
      // The slab that breaks is the face of the thing, facing the car.
      const du = at[0] - o[0], dw = at[1] - o[1], fu = du * co - dw * so, fw = du * so + dw * co, onX = Math.abs(fw) - o[3] > Math.abs(fu) - o[2], cx = onX ? (o[2] > wide ? cu : 0) : Math.sign(fu) * (o[2] - thick), cz = onX ? Math.sign(fw) * (o[3] - thick) : (o[3] > wide ? cw : 0), half = onX ? [Math.min(wide, o[2]), hgt, thick] : [thick, hgt, Math.min(wide, o[3])], p = [o[0] + cx * co + cz * so, o[1] - cx * so + cz * co];
      const back = solid ? -0.45 : 1; this.broken.burst({ ...base, seed: base.seed + 9, at: p, y: hgt + 0.02, half, turn: o[4], count: Math.min(46, 12 + Math.round(speed * 4)), away: [away[0] * back, away[1] * back], material: mat(colour, { roughness: 0.95 }), focus: [0, -0.1, 0], spread: solid ? 1.5 : 1 });
      if (solid) this.crater(p, o[4] + (onX ? (fw > 0 ? 0 : Math.PI) : fu > 0 ? Math.PI / 2 : -Math.PI / 2), hgt, Math.min(wide, onX ? o[2] : o[3]), base.seed, thick + 0.004);
      const small = ['cone', 'bin', 'bollard', 'bike'].includes(t), body = this.things[index]; if (small && body) { const old = [body.position.clone(), body.rotation.clone()]; body.position.x += away[0] * (0.3 + speed * 0.13); body.position.z += away[1] * (0.3 + speed * 0.13); body.position.y += 0.18; body.rotation.set(away[1] * 1.45, body.rotation.y, -away[0] * 1.45); this.broken.holes.push(() => { body.position.copy(old[0]); body.rotation.copy(old[1]); }); }
    }
    if (hot && t !== 'cow') { const fz = front ? -v.front + 0.55 : v.rear - 0.4, [wx, wz] = world([local[0] * 0.55, fz]); const hy = v.eye[1] + this.wreckY; this.wreck.mesh.position.set(wx, front ? hy - 0.45 : this.wreckY + 0.8, wz); this.wreckLight.p.set(wx, hy + 0.5, wz); this.ignite = Math.min(1.25, 0.6 + (speed - 4.2) * 0.16); }
  }
  crater(p, turn, y, wide, seed, out) {
    const s = new THREE.Shape(); for (let i = 0; i < 22; i++) { const a = i / 22 * Math.PI * 2, r = 0.62 + 0.36 * Math.abs(Math.sin(seed + i * 2.7)); s[i ? 'lineTo' : 'moveTo'](Math.cos(a) * r * wide, Math.sin(a) * r * y * 0.92); }
    const m = new THREE.Mesh(new THREE.ShapeGeometry(s), mat('#5d4c43', { roughness: 1, side: 2, polygonOffset: true, polygonOffsetFactor: -2 })); m.position.set(p[0] + Math.sin(turn) * out, y + (this.wreckY ?? 0), p[1] + Math.cos(turn) * out); m.rotation.y = turn; m.receiveShadow = true; this.scene.add(m); this.broken.holes.push(() => this.scene.remove(m));
  }
  // Dents brought along from an earlier drive of the day.
  scar(list) { this.shell.updateMatrixWorld(true); this.dents = [...list]; for (const { at, inward, depth } of list) if (at) this.shell.traverse(m => { if (m.userData.skin) dent(m, [at[0], 0.62, at[1] + this.built.vehicle.axle], inward, depth, 0.75); }); }
  // New attempt: rubble swept up, fire out. Dents stay.
  tidy() { this.broken.clear(); this.ignite = 0; if (this.wreck) this.wreck.u.uPower.value = 0; }
  lights(s, t, braking) {
    this.glow.visible = this.lit && !!(this.T.night || this.T.dim); this.glow.material.opacity = this.T.night ? 1 : 0.35;
    const v = this.built.vehicle, sh = Math.sin(s[H]), ch = Math.cos(s[H]), up = this.car.position.y, tip = Math.tan(this.car.rotation.x), at = (x, y, z) => [s[X] + x * ch + z * sh, y + up - z * tip, s[Z] - x * sh + z * ch], dim = this.T.night || this.T.dim || this.level.theme === 'basement', far = this.far ? 26 : 11;
    this.beam.intensity = dim && this.lit ? (this.far ? (this.T.night ? 900 : 120) : 46) : 0; this.beam.position.set(...at(0, 0.78, -v.front + 0.25)); this.beam.target.position.set(...at(0, -0.3, -v.front - far));
    this.brakeGlow.intensity = braking ? 5 : dim ? 0.9 : 0; this.brakeGlow.position.set(...at(0, 0.8, v.rear + 0.35));
    const near = this.sources.filter(q => !q.fire || q.fire.u.uPower.value > 0.02).sort((a, b) => a.p.distanceToSquared(this.car.position) - b.p.distanceToSquared(this.car.position) + ((b === this.wreckLight) - (a === this.wreckLight)) * 1e4);
    this.pool.forEach((l, i) => { const q = near[i]; if (!q) { l.intensity = 0; return; } const buzz = q.faulty && Math.sin(t * 3.1) + Math.sin(t * 7.7) + Math.sin(t * 23) > 1.2 ? 0.08 : 1; l.position.copy(q.p); if (q.fire) l.position.x += Math.sin(t * 13) * 0.05; l.color.set(q.c); l.intensity = q.i * (q.fire ? q.fire.flicker : 1) * buzz; });
  }
  // Watch the clock and trade detail for smoothness, never the other way round mid-street.
  pace(dt) { if (dt <= 0 || document.hidden || this.fixed) return; const k = Math.min(0.12, dt * 1.2); this.slow += ((dt > 0.026 ? 1 : 0) - this.slow) * k; if (this.slow > 0.7 && this.quality > 0) { this.quality--; this.slow = 0; this.resize(); } }
  mark(s) {
    if (this.far) return; const w = this.built.vehicle, p = w.front * 0.5, x = s[X] - Math.sin(s[H]) * p, z = s[Z] - Math.cos(s[H]) * p;
    for (const a of [45, -45]) this.marks.push(this.flat(x, z, 0.16, 1.5, a + s[H] / RAD, 0.02, mat('#d3342b', { transparent: true, opacity: 0.75 })));
    while (this.marks.length > 16) this.scene.remove(this.marks.shift());
  }
  get inside() { return !this.top && !this.hero && !this.chase; }
  draw(sim, dt, braking = false) {
    const t = this.t = (this.t ?? 0) + dt; this.pace(dt);
    const s = sim.s, r = this.r, ck = this.cockpit, [fl, fr, rl, rr] = s.subarray(WHEELS, WHEELS + 4), v = this.built.vehicle;
    const high = this.built.height, rise = high ? high(s[X], s[Z]) : 0, tilt = Math.atan(s[SLOPE]);
    this.car.position.set(s[X], rise + (fl + fr + rl + rr) / 4, s[Z]);
    // The body dips when you brake and leans out of a bend, as far as a car on springs does; a tall one leans more.
    const ease = k => 1 - Math.exp(-dt * k), tight = Math.tan(s[STEER]) / v.wheelbase, go = this.snap ? 0 : Math.max(-9, Math.min(9, (s[V] - (this.v0 ?? s[V])) / Math.max(dt, 0.004))); this.v0 = s[V];
    const squat = this.squat = this.snap ? 0 : (this.squat ?? 0) + (go - (this.squat ?? 0)) * ease(6), lean = this.lean = this.snap ? 0 : (this.lean ?? 0) + (Math.max(-6, Math.min(6, s[V] * s[V] * tight)) - (this.lean ?? 0)) * ease(5);
    // And the driver looks where the road is going to take them.
    this.head = this.snap ? 0 : (this.head ?? 0) + (Math.max(-0.34, Math.min(0.34, s[V] > -0.1 && Math.abs(s[V]) > 0.4 ? tight * 6.5 : 0)) - (this.head ?? 0)) * ease(3.2);
    this.car.rotation.set(tilt + ((fl + fr) - (rl + rr)) / 2 / v.wheelbase + Math.max(-0.035, Math.min(0.025, squat * 0.0042)), s[H], ((fr + rr) - (fl + rl)) / 2 / (v.halfW * 2) - lean * (0.004 + v.height * 0.0011));
    this.rolled += s[V] * dt; this.body.roll(this.rolled, s[STEER]); ck.drive(s[STEER] * v.ratio);
    if (this.trailer) { const t = v.tow, hx = s[X] - Math.sin(s[H]) * t.hitch, hz = s[Z] - Math.cos(s[H]) * t.hitch, ax = hx + Math.sin(s[TRAIL]) * t.axle, az = hz + Math.cos(s[TRAIL]) * t.axle, y0 = high ? high(hx, hz) : 0, y1 = high ? high(ax, az) : 0; this.trailer.position.set(hx, y0, hz); this.trailer.rotation.set(Math.atan((y0 - y1) / t.axle), s[TRAIL], 0); this.trailer.userData.roll(this.rolled, 0); }
    const first = sim.nObs - sim.nMover, o = sim.obs, mv = sim.movers, lie = this.pose ??= [0, 0, 0, 0, 0];
    const pose = i => { if (i < first) return this.still0[i]; const q = i * 6, x = o[q], z = o[q + 1], h = o[q + 4]; lie[0] = x; lie[2] = z; lie[3] = h; lie[1] = 0; lie[4] = 0; if (high) { const f = 1.6, a = high(x - Math.sin(h) * f, z - Math.cos(h) * f), b = high(x + Math.sin(h) * f, z + Math.cos(h) * f); lie[1] = (a + b) / 2; lie[4] = Math.atan((a - b) / (2 * f)); } return lie; };
    this.fleet.draw(pose, i => i < first ? 0 : mv[(i - first) * MOVER + 12] * dt, [s[X], s[Z]], this.quality ? Math.min(this.T.far, 330) : 130, [8, 16, 24, 34][this.quality]);
    for (let i = 0; i < sim.nMover; i++) { const k = first + i, g = this.things[k], q = this.halos?.[k]; if (!g && !q) continue; const [x, y, z, h, p] = pose(k), v1 = mv[i * MOVER + 12]; if (q) { q.position.set(x, y, z); q.rotation.set(p, h, 0, 'YXZ'); } if (g) { g.position.set(x, y, z); g.rotation.y = h; g.userData.run = (g.userData.run ?? i * 0.3) + v1 * dt; g.userData.walk?.(g.userData.run, t + i, v1 > 0.02); } }
    for (const [i, g] of this.things.entries()) if (g?.userData.walk && !this.built.things[i].mover) g.userData.walk(0, t + i, false);
    for (const m of this.panes) m.opacity = this.inside ? 0.07 : 0.42; this.sky.u.uTime.value = t * (this.T.gale ? 7 : this.T.snow || this.T.rain ? 2 : 1); const [ax, az] = this.weather ? gust(this.weather, this.airTime ?? t, this.seed) : [0, 0]; AIR.value.set(ax || 0.9, az || 0.6, t); this.screen.update(dt); this.window.set(this.pane); this.toot(pose, dt, s);
    this.broken.step(Math.min(dt, 0.033) * 0.75); const w = this.wreck.u; w.uPower.value += ((this.ignite ?? 0) - w.uPower.value) * (1 - Math.exp(-dt * 2.2));
    for (const f of this.fires) { f.update(t); f.u.uSteps.value = [10, 14, 24, 34][this.quality]; f.u.uLight.value = this.T.night ? 0.5 : 2.2; } this.lights(s, t, braking);
    this.wet.u.uTime.value = t; if (this.drops) { this.drops.material.uniforms.uTime.value = t; this.drops.material.uniforms.uAt.value.set(s[X], rise, s[Z]); if (this.drops.isPoints) this.drops.material.uniforms.uScale.value = this.r.domElement.height; }
    const k0 = this.far ? 3 : 1, gx = Math.round(s[X] / 2) * 2, gz = Math.round(s[Z] / 2) * 2; this.sun.position.set(gx + this.T.dir[0] * k0, rise + this.T.dir[1] * k0, gz + this.T.dir[2] * k0); this.sun.target.position.set(gx, rise, gz);
    this.shake *= Math.exp(-dt * 7);
    this.cam.clearViewOffset();
    const j = () => (Math.random() - 0.5) * this.shake, c = this.cam;
    for (const g of this.tall) g.scale.y = this.top && !this.hero ? 0.12 : 1;
    for (const o of this.canopies) o.visible = this.hero || !this.top;
    if (this.roof) this.roof.visible = (this.hero || !this.top) && this.level.theme === 'basement';
    this.scene.updateMatrixWorld();
    if (this.hero) {
      const w = this.w > this.h, big = (v.front + v.rear) / 4.2, y = rise, a = s[H] + (this.level.hero ?? 0.62) + Math.sin(performance.now() / 9000) * 0.12, d = (w ? 6.2 : 5.9) * (this.far ? big ** 0.8 : 1), mx = s[X] - Math.sin(s[H]) * (this.far ? (v.front - v.rear) / 2 : 0), mz = s[Z] - Math.cos(s[H]) * (this.far ? (v.front - v.rear) / 2 : 1);
      NEAR.value = d * 0.8; c.fov = w ? 42 : 74; c.up.set(0, 1, 0); c.position.set(mx - Math.sin(a) * d - (this.far ? 0 : 0.4), y + (w ? 1.6 : 1.9) * big ** 0.6, mz - Math.cos(a) * d); c.lookAt(mx, y + 0.8 * big ** 0.6, mz); c.layers.set(0); c.layers.enable(EXTERIOR);
      if (w) c.setViewOffset(this.w, this.h, -this.w * 0.2, 0, this.w, this.h); else c.setViewOffset(this.w, this.h, 0, this.h * 0.31, this.w, this.h); this.scene.fog.near = this.T.near; this.scene.fog.far = this.T.far;
    } else if (this.top) {
      NEAR.value = 0;
      const roomy = this.far ? 1.9 : 1, high = rise + (this.w > this.h ? 21 : 30) * roomy, goal = this.far ? { x: s[X] - Math.sin(s[H]) * 24, z: s[Z] - Math.cos(s[H]) * 24 } : this.level.goal, k = this.snap ? 1 : 1 - Math.exp(-dt * 5), tx = s[X] * 0.65 + goal.x * 0.35, tz = s[Z] * 0.65 + goal.z * 0.35;
      this.topPos.x += (Math.max(s[X] - 8, Math.min(s[X] + 8, tx)) - this.topPos.x) * k; this.topPos.z += (Math.max(s[Z] - 5, Math.min(s[Z] + 5, tz)) - this.topPos.z) * k;
      c.fov = 48; c.position.set(this.topPos.x + j(), high, this.topPos.z + 1.5 + j()); c.up.set(0, 0, -1); c.lookAt(this.topPos.x, rise, this.topPos.z); c.layers.set(0); c.layers.enable(EXTERIOR);
      this.scene.fog.near = 600; this.scene.fog.far = 1200;
    } else if (this.chase) {
      NEAR.value = 0.85 * (3.4 + (v.front + v.rear + (v.tow ? v.tow.axle + 0.65 : 0)) * 0.95); const l = v.front + v.rear + (v.tow ? v.tow.axle + 0.65 : 0), d = 3.4 + l * 0.95, k = this.snap ? 1 : 1 - Math.exp(-dt * 5), yaw = s[H] + this.look.yaw; this.swing = this.snap ? yaw : (this.swing ?? yaw) + Math.atan2(Math.sin(yaw - this.swing), Math.cos(yaw - this.swing)) * k;
      const x = s[X] + Math.sin(this.swing) * d, z = s[Z] + Math.cos(this.swing) * d, y = Math.max(rise, high ? high(x, z) : 0) + 1.2 + v.height * 0.95 - this.look.pitch * 3; this.chaseY = this.snap ? y : (this.chaseY ?? y) + (y - (this.chaseY ?? y)) * k; c.fov = this.w > this.h ? 50 : 68; c.up.set(0, 1, 0); c.position.set(x + j(), this.chaseY + j(), z); c.lookAt(s[X] - Math.sin(s[H]) * 3.5, rise + v.height * 0.62 + s[SLOPE] * 3.5, s[Z] - Math.cos(s[H]) * 3.5); c.layers.set(0); c.layers.enable(EXTERIOR); this.scene.fog.near = this.T.near; this.scene.fog.far = this.T.far;
    } else {
      NEAR.value = 0;
      this.scene.fog.near = this.T.near; this.scene.fog.far = this.T.far;
      // The phone keeps its place on the screen while the driver looks into a bend.
      const glance = this.head * (1 - Math.min(1, Math.abs(this.look.yaw) * 2)); this.phone.group.visible = !!this.built.map && !!this.spot; if (this.spot) this.phone.seat(ck.eye, glance, this.gaze, this.w, this.h, this.spot); c.up.set(0, 1, 0);
      const e = ck.eye; c.position.set(e.x + j() * 0.3, e.y + j() * 0.3, e.z).applyMatrix4(this.car.matrixWorld);
      c.quaternion.copy(this.car.quaternion).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(this.look.pitch + j() * 0.06, this.look.yaw + glance, j() * 0.06, 'YXZ')));
      c.layers.set(0); c.layers.enable(INTERIOR);
    }
    this.snap = false; this.nod(s[V], dt);
    this.sign.position.y = this.signY + (this.far ? 4.2 : 2.35) + Math.sin(performance.now() / 500) * 0.05;
    c.updateProjectionMatrix(); if (this.inside) { const [l, r, u, d] = this.gaze, n = c.near; c.projectionMatrix.makePerspective(-l * n, r * n, u * n, -d * n, n, c.far); c.projectionMatrixInverse.copy(c.projectionMatrix).invert(); }
    const T = this.scene, cut = this.snap2 ?? true; this.snap2 = false; c.updateMatrixWorld();
    this.count = (this.count ?? 0) + 1; if (this.quality || cut || this.count % 4 === 0) r.shadowMap.needsUpdate = true; this.wet.u.uReflectOn.value = 0;
    // On the lowest setting the side mirrors take turns.
    if (this.inside) { this.turn = (this.turn ?? 0) + 1; for (const m of [...this.mirrors].reverse()) { if (this.turn > 3 && !cut && (this.quality < 3 ? !this.quality && this.count % 3 || ['centre', 'left', 'centre', 'right'][this.turn % 4] !== m.name : m.name !== 'centre' && this.turn % 2 === (m.name === 'left' ? 1 : 0))) continue; r.setRenderTarget(m.rt); r.clear(); r.render(T, m.cam); } }
    const seat = this.inside && c.layers.isEnabled(INTERIOR); if (seat) c.layers.disable(INTERIOR);
    if (this.T.wet && this.quality) this.wet.reflect(r, T, c);
    r.setRenderTarget(this.finish.rt); r.clear(); r.render(T, c); r.setRenderTarget(null); r.clear();
    if (cut) this.finish.ready = false;
    this.finish.u.uBloom.value = this.T.night ? 0.16 : 0.05; this.finish.draw(r, c, this.still || this.hero ? 0 : Math.min(1.6, 0.8 * 0.0167 / Math.max(dt, 0.0167) * 2));
    // The cabin moves with you, so it is drawn after the blur and stays sharp.
    if (seat) { const sky = T.background; T.background = null; c.layers.set(INTERIOR); r.clearDepth(); const env = T.environmentIntensity, fog = T.fog; T.environmentIntensity = this.T.night ? 2.6 : 1.5; T.fog = null; this.sky.mesh.visible = false; r.render(T, c); this.sky.mesh.visible = true; T.environmentIntensity = env; T.fog = fog; T.background = sky; }
    if (this.inside) { r.clearDepth(); r.render(this.hud, this.hudCam); }
  }
}

// Rounded rectangle in units of its height. Mirror faces get their picture flipped left to right.
function rounded(aspect, h, radius, grow = 0, flip = false) {
  const a = aspect / 2 + grow, b = h / 2 + grow, r = radius + grow, s = new THREE.Shape();
  s.moveTo(-a + r, -b); s.lineTo(a - r, -b); s.quadraticCurveTo(a, -b, a, -b + r); s.lineTo(a, b - r); s.quadraticCurveTo(a, b, a - r, b); s.lineTo(-a + r, b); s.quadraticCurveTo(-a, b, -a, b - r); s.lineTo(-a, -b + r); s.quadraticCurveTo(-a, -b, -a + r, -b);
  const g = new THREE.ShapeGeometry(s, 8), p = g.attributes.position, uv = g.attributes.uv;
  if (flip) for (let i = 0; i < p.count; i++) uv.setXY(i, 0.5 - p.getX(i) / aspect, 0.5 + p.getY(i) / h);
  return g;
}
