// Fuel stations, truck stops and car parks, built from plain shapes round the layout in world.js.
import * as THREE from '../vendor/three.module.min.js';
import { canvasTexture } from './kit.js';
import { scaled } from './scenery.js';
import { RAD } from './core.js';

const M = (c, metalness = 0, roughness = 0.8, more = {}) => new THREE.MeshStandardMaterial({ color: c, metalness, roughness, ...more });
const face = (w, h, draw) => canvasTexture(w, h, c => { c.textAlign = 'center'; c.textBaseline = 'middle'; draw(c, w, h); });
const PUMP = c => { c.beginPath(); c.roundRect(34, 24, 40, 80, 6); c.fill(); c.clearRect(42, 34, 24, 20); c.beginPath(); c.moveTo(74, 64); c.lineTo(86, 64); c.lineTo(86, 88); c.quadraticCurveTo(94, 98, 100, 86); c.lineTo(100, 50); c.lineTo(86, 34); c.stroke(); };

export function drawStations(scene, w, art, wet, night) {
  if (w.map === 'pass') for (const p of w.parks) apron(scene, w, art, wet, p);
  return w.stations.flatMap(s => station(scene, s, art, night));
}
// The tarmac of a truck stop: from the edge of the road out to the rail, with a slope down to the hill.
function apron(scene, w, art, wet, p) {
  const top = [], side = [], uv = [], ix = [], rows = w.road.filter(q => w.wideAt(q.d, p.s) > 0 && Math.abs(q.d - p.d) < 62);
  for (const [i, q] of rows.entries()) { const a = q.half - 0.3, b = q.half + 0.9 + w.wideAt(q.d, p.s), at = (o, y) => [q.x + q.nx * p.s * o, q.y + y, q.z + q.nz * p.s * o]; top.push(...at(a, 0.004), ...at(b, 0.004)); side.push(...at(b, 0.004), ...at(b + 1.4, -1.4)); uv.push(a / 5, q.d / 5, b / 5, q.d / 5); if (i) { const n = i * 2; ix.push(...(p.s > 0 ? [n - 2, n - 1, n, n, n - 1, n + 1] : [n - 2, n, n - 1, n, n + 1, n - 1])); } }
  const mesh = (pos, m) => { const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); const u = new THREE.Vector3(), v = new THREE.Vector3(), P = i => new THREE.Vector3().fromArray(pos, i * 3); u.subVectors(P(ix[1]), P(ix[0])); v.subVectors(P(ix[2]), P(ix[0])); g.setIndex(u.cross(v).y > 0 ? ix : [...ix].reverse()); g.computeVertexNormals(); const o = new THREE.Mesh(g, m); o.receiveShadow = true; scene.add(o); return o; };
  const road = scaled(art.surfaces.road, 1); mesh(top, wet.material({ ...road, color: '#a3a29c', roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -1 })); mesh(side, M('#8f8a7e', 0, 1, { side: 2 }));
}
function station(scene, s, art, night) {
  const g = new THREE.Group(), add = (geo, m, x, y, z, cast = true) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = cast; o.receiveShadow = true; g.add(o); return o; }, box = (a, b, c) => new THREE.BoxGeometry(a, b, c), lit = (c, k) => ({ emissive: c, emissiveIntensity: night ? k : 0.12 });
  g.position.set(s.x, s.y, s.z); g.rotation.set(s.pitch, s.r * RAD, 0, 'YXZ');
  const line = new THREE.MeshStandardMaterial({ color: '#e6e3d8', roughness: 0.75, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), strip = (x, z, a, b) => { const o = add(new THREE.PlaneGeometry(a, b).rotateX(-Math.PI / 2), line, x, 0.022, z, false); return o; };
  const white = M('#eeece5', 0.05, 0.5), steel = M('#aab0b4', 0.7, 0.35), dark = M('#262b2f', 0.2, 0.5), fuel = s.kind === 'fuel', key = fuel ? '#c8352a' : '#1c62c4', trim = M(key, 0.1, 0.45, lit(key, 0.9)), glow = M('#fff6dc', 0, 0.4, { emissive: '#fff1cc', emissiveIntensity: night ? 1.6 : 0.25 });
  const shop = s.long ? 16.4 : 19.4, out = [];
  // The shop: glass front, a coloured band, shelves of light inside.
  add(box(6, 4, 14), M('#d8d4ca', 0, 0.9), shop, 2, 0); add(box(6.5, 0.7, 14.5), trim, shop, 3.9, 0); add(box(0.08, 2.5, 11.6), new THREE.MeshStandardMaterial({ color: '#8fb0bb', metalness: 0.4, roughness: 0.08, emissive: '#ffdca0', emissiveIntensity: night ? 0.75 : 0.06 }), shop - 3.03, 1.5, 0, false);
  for (let i = -3; i <= 3; i++) add(box(0.14, 2.6, 0.08), dark, shop - 3.05, 1.5, i * 1.93, false); add(box(0.8, 0.14, 14), M('#b9b5ab', 0, 0.95), shop - 3.4, 0.07, 0);
  if (fuel) {
    const top = new THREE.Group(); top.userData.canopy = true; g.add(top); const roof = (...a) => { const o = add(...a); top.add(o); return o; }, L = s.long ? 15 : 11.5, isle = s.long ? 11 : 7.5, H = 5.5;
    roof(box(19.5, 0.25, L), white, 5.4, H, 0); for (const z of [-L / 2, L / 2]) roof(box(19.7, 0.8, 0.14), trim, 5.4, H + 0.1, z); for (const x of [-4.4, 15.2]) roof(box(0.14, 0.8, L), trim, x, H + 0.1, 0);
    for (const x of [0, 6.9, 12.6]) for (const z of [-L / 4, L / 4]) roof(box(1.5, 0.05, 0.5), glow, x, H - 0.15, z, false);
    for (const x of [3.4, 10.4]) {
      add(box(1.1, 0.16, isle), M('#c9c5b9', 0, 0.95), x, 0.08, 0); for (const z of [-isle / 2 + 0.5, isle / 2 - 0.5]) add(new THREE.CylinderGeometry(0.16, 0.16, H, 12), steel, x, H / 2, z);
      for (const z of s.long ? [-2.6, 2.6] : [-1.5, 1.5]) {
        add(box(0.62, 1.75, 0.95), white, x, 1.03, z); add(box(0.66, 0.34, 0.99), trim, x, 1.86, z);
        for (const e of [-1, 1]) { add(box(0.02, 0.36, 0.6), M('#0f1a16', 0.2, 0.2, { emissive: '#9fe8b0', emissiveIntensity: 0.35 }), x + e * 0.33, 1.42, z, false);
          for (const [k, c] of ['#1f7a3d', '#d9a21b', '#222'].entries()) { const y = z - 0.3 + k * 0.3, hose = new THREE.CatmullRomCurve3([[0.34, 1.2, 0], [0.48, 0.9, 0.02], [0.44, 0.45, 0.04], [0.37, 0.75, 0.08]].map(([a, b, d]) => new THREE.Vector3(x + e * a, b, y + d))); add(new THREE.TubeGeometry(hose, 10, 0.018, 5), dark, 0, 0, 0, false); add(box(0.1, 0.22, 0.07), M(c, 0, 0.5), x + e * 0.36, 1.1, y, false); } }
        add(new THREE.CylinderGeometry(0.17, 0.15, 0.6, 10), dark, x, 0.46, z + 1.15);
      }
    }
    for (const x of [-2.1, 2.1]) strip(x, 0, 0.1, L); out.push([0, 0], [8, 0]);
  } else {
    // Bays, a picnic table and a P.
    const wide = s.long ? [2.3, 6.5, 10.7, 14.9] : [1.9, 5.1, 8.3, 11.5, 14.7], l = s.long ? 21 : 6.4; for (const x of [-1.9, ...wide]) strip(x, s.long ? 1.5 : 0, 0.12, l);
    const wood = M('#8a6644', 0, 0.9), px = s.long ? -7 : 16.2, pz = s.long ? 3 : 9.4; if (!s.long) { add(box(1.8, 0.07, 0.8), wood, px, 0.76, pz); for (const e of [-0.62, 0.62]) add(box(1.8, 0.06, 0.28), wood, px, 0.45, pz + e); for (const e of [-0.7, 0.7]) add(box(0.08, 0.76, 1.3), wood, px + e, 0.38, pz); }
    out.push([0, 0]);
  }
  // The sign at the way in, tall enough to see over traffic.
  const sx = s.long ? -7.2 : -9.3, sz = s.long ? 6 : 4.6, sign = face(128, 128, c => { c.fillStyle = key; c.fillRect(0, 0, 128, 128); c.strokeStyle = c.fillStyle = '#fff'; c.lineWidth = 7; if (fuel) PUMP(c); else { c.font = '800 104px Overpass, sans-serif'; c.fillText('P', 64, 72); } });
  const plate = new THREE.MeshStandardMaterial({ map: sign, emissiveMap: sign, emissive: '#fff', emissiveIntensity: night ? 0.9 : 0.15, roughness: 0.5 }); { add(box(0.22, 6, 0.22), steel, sx, 3, sz); const o = add(box(2.1, 2.1, 0.24), plate, sx, 6.4, sz); o.name = 'station-sign'; }
  scene.add(g); g.updateMatrixWorld(true);
  return night ? out.map(([x, z]) => ({ p: g.localToWorld(new THREE.Vector3(x, 4.8, z)), c: '#fff0cc', i: 60 })) : [];
}
