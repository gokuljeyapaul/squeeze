// Long-haul trailers: a low loader with a heavy machine chained on, and a two-deck car transporter
// that empties as you deliver. The hitch is at the origin and the trailer runs back along +z.
import * as THREE from '../vendor/three.module.min.js';
import { vehicleOf } from './assets.js';

const steel = (c, m = 0.5, r = 0.5) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r });
const PAINT = steel('#b3261e', 0.35, 0.4), DARK = steel('#24272b', 0.5, 0.6), PLANK = steel('#6d5138', 0, 0.95), RUBBER = steel('#17181a', 0, 0.92), RIM = steel('#aeb4b9', 0.8, 0.35), CHAIN = steel('#8c8f92', 0.8, 0.4);
const LAMP = new THREE.MeshStandardMaterial({ color: '#7a0f0b', emissive: '#ff2414', emissiveIntensity: 0.55 }), AMBER = () => new THREE.MeshStandardMaterial({ color: '#c77a12', emissive: '#ff9a1a', emissiveIntensity: 0.2 });
// Model, true length, and the turn that puts its nose forward. `tint` recolours a car.
export const RIDES = { digger: ['digger', 5.9], roller: ['roller', 5.6], dozer: ['dozer', 5.2], bus: ['bus', 10.8], tractor: ['lorry', 6.4] };
// New cars on the transporter: [model, how far back, deck, which delivery it goes to].
export const CARS_ON = [['modern', 1.45, 1, 2], ['hatch', 5.85, 1, 2], ['sedan_lo', 10.55, 1, 1], ['safari_lo', 4.95, 0, 1], ['modern', 9.75, 0, 0], ['hatch', 0, 0, -1]].filter(c => c[3] >= 0);

export function haulTrailer(tow, art, load) {
  const g = new THREE.Group(), wheels = [], end = tow.axle + tow.tail - 0.1, W = tow.halfW * 2, box = (w, h, l, x, y, z, m, rx = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, l), m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = o.receiveShadow = true; g.add(o); return o; };
  const wheel = (x, z, r, w) => { const o = new THREE.Group(), tyre = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 26).rotateZ(Math.PI / 2), RUBBER), rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.56, r * 0.56, w + 0.02, 14).rotateZ(Math.PI / 2), RIM), hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.26, w + 0.1, 8).rotateZ(Math.PI / 2), DARK); tyre.castShadow = true; o.add(tyre, rim, hub); o.position.set(x, r, z); o.userData.r = r; g.add(o); wheels.push(o); };
  const beacons = [], cars = [], R = tow.decks ? 0.42 : 0.4, D = tow.deck;
  for (const z of [-1.28, 0, 1.28]) for (const s of [-1, 1]) wheel(s * (tow.halfW - 0.2), tow.axle + z, R, 0.36);
  // Tail board: lamps, stripes, plate.
  const tail = y => { box(W, 0.3, 0.08, 0, y, end + 0.04, DARK); for (const s of [-1, 1]) { box(0.34, 0.14, 0.05, s * (W / 2 - 0.25), y, end + 0.09, LAMP); for (let k = 0; k < 4; k++) box(0.09, 0.26, 0.02, s * (0.35 + k * 0.16), y, end + 0.09, k % 2 ? LAMP : RIM); } };
  if (tow.decks) {
    // Swan neck over the cab's back axle, a long low deck, and a ramped one above it on posts.
    const top = tow.decks; box(1.0, 0.3, 3.4, 0, 1.28, 0.75, DARK); box(W, 0.12, 1.5, 0, 1.42, 1.9, PAINT);
    for (const s of [-1, 1]) {
      box(0.62, 0.09, end - 2.7, s * 0.78, D, (end + 2.7) / 2, CHAIN); box(0.14, 0.34, end - 2.5, s * (W / 2 - 0.08), D - 0.1, (end + 2.5) / 2, PAINT);
      box(0.62, 0.08, end + 0.8, s * 0.78, top, (end - 0.8) / 2, CHAIN); box(0.12, 0.26, end + 0.9, s * (W / 2 - 0.07), top - 0.04, (end - 0.9) / 2, PAINT);
      for (const z of [-0.6, 2.75, 7.3, end - 0.25]) box(0.12, top - (z < 2 ? 1.2 : D), 0.16, s * (W / 2 - 0.07), (top + (z < 2 ? 1.2 : D)) / 2, z, PAINT); box(0.08, 0.1, 4.9, s * (W / 2 - 0.06), (top + D) / 2, 5, PAINT, 0.36); box(0.08, 0.1, 5.1, s * (W / 2 - 0.06), (top + D) / 2, 10, PAINT, -0.34);
      box(0.04, 0.05, end + 0.8, s * (W / 2 - 0.03), top + 0.55, (end - 0.8) / 2, RIM); for (let z = -0.6; z < end; z += 1.7) box(0.04, 0.5, 0.04, s * (W / 2 - 0.03), top + 0.3, z, RIM);
    }
    for (let z = 3; z < end; z += 0.9) box(1.0, 0.05, 0.12, 0, D, z, DARK); for (let z = -0.6; z < end; z += 1.2) box(1.1, 0.05, 0.12, 0, top, z, DARK); tail(D - 0.12);
    const seen = {}; for (const [name, z, deck, drop] of CARS_ON) { const kit = art[name], h = new THREE.Group(), v = vehicleOf(kit), c = kit.box.getCenter(new THREE.Vector3()); v.group.position.set(-c.x, -kit.box.min.y, -c.z); h.add(v.group); h.position.set(0, (deck ? top : D) + 0.05, z); seen[name] = (seen[name] ?? 0) + 1; const tint = ['#f1f1ee', '#2f6db0', '#8d1f1a'][(seen[name] + drop) % 3]; v.group.traverse(o => { if (/Paint/.test(o.material?.name)) { o.material = o.material.clone(); o.material.color.set(tint); } }); g.add(h); cars.push({ h, drop }); }
  } else {
    // Gooseneck, dropped deck of planks between two beams, raised bed over the wheels, folded ramps.
    const back = tow.axle - 2.1; box(1.3, 0.34, 2.6, 0, 1.3, 0.3, PAINT); for (const s of [-1, 1]) { box(0.2, 0.42, 1.5, s * 0.55, 1.14, 1.95, PAINT, 0.42); box(0.2, 0.36, end - 2.2, s * (W / 2 - 0.1), D - 0.2, (end + 2.2) / 2, PAINT); box(0.26, 0.1, end - 2.4, s * 0.62, D - 0.12, (end + 2.4) / 2, DARK); }
    for (let z = 2.45; z < end; z += 0.32) box(W - 0.42, 0.07, 0.29, 0, D - 0.035, z, z > back - 0.2 && z < tow.axle + 2 ? DARK : PLANK); for (const s of [-1, 1]) { box(0.85, 1.7, 0.12, s * 0.72, D + 0.75, end - 0.05, PAINT, -0.12); for (let y = 0; y < 5; y++) box(0.85, 0.05, 0.1, s * 0.72, D + 0.2 + y * 0.32, end + 0.06, DARK, -0.12); }
    tail(D - 0.28); const [name, long] = RIDES[load] ?? RIDES.digger, kit = art[name], h = new THREE.Group(); for (const trailer of [false]) { const v = vehicleOf(kit, 1, { trailer }); h.add(v.group); }
    const b = new THREE.Box3().setFromObject(h), k = name === 'lorry' || name === 'bus' ? 1 : long / (b.max.z - b.min.z), c = b.getCenter(new THREE.Vector3()), mid = Math.max(2.5 + (b.max.z - b.min.z) * k / 2, name === 'bus' ? 0 : 7.2), top = b.max.y - b.min.y; h.children[0].position.set(-c.x, -b.min.y, -c.z); h.scale.setScalar(k); h.position.set(0, D, mid); g.add(h);
    // Chained down at four corners.
    const l = (b.max.z - b.min.z) * k / 2, w = Math.min(W / 2 - 0.1, (b.max.x - b.min.x) * k / 2); for (const s of [-1, 1]) for (const e of [-1, 1]) { const a = new THREE.Vector3(s * (W / 2 - 0.08), D, Math.min(end - 0.3, mid + e * (l * 0.55 + 0.9))), q = new THREE.Vector3(s * w * 0.75, D + Math.min(0.85, top * k * 0.3), mid + e * l * 0.55), o = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, a.distanceTo(q), 6), CHAIN); o.position.copy(a).add(q).multiplyScalar(0.5); o.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), q.clone().sub(a).normalize()); g.add(o); }
    for (const [x, y, z] of [[-W / 2 + 0.12, D + 0.12, end - 0.3], [W / 2 - 0.12, D + 0.12, end - 0.3], [-0.6, 1.58, -0.7], [0.6, 1.58, -0.7]]) { const m = AMBER(), o = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 0.16, 12), m); o.position.set(x, y, z); g.add(o); beacons.push(m); }
  }
  return { group: g, roll(run) { for (const w of wheels) w.rotation.x = -run / w.userData.r; beacons.forEach((m, i) => { m.emissiveIntensity = Math.sin(performance.now() / 130 + i * 1.7) > 0.55 ? 3.2 : 0.2; }); }, unload(n) { for (const c of cars) c.h.visible = c.drop >= n; }, aboard: () => cars.filter(c => c.h.visible).length, load };
}
