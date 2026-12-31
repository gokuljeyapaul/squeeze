// The port where the new cars come ashore, and the showrooms they are going to.
import * as THREE from '../vendor/three.module.min.js';
import { at, scatter } from './assets.js';
import { rng } from './fracture.js';

const M = (c, metalness = 0, roughness = 0.8, more = {}) => new THREE.MeshStandardMaterial({ color: c, metalness, roughness, ...more });
export function drawPort(scene, w, art, night) {
  const r = rng(77), add = (geo, m, x, y, z, ry = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.y = ry; o.castShadow = o.receiveShadow = true; scene.add(o); return o; }, box = (a, b, c) => new THREE.BoxGeometry(a, b, c), P = w.port;
  // Water behind the quay, and the quay itself.
  const sea = add(new THREE.PlaneGeometry(1500, 900).rotateX(-Math.PI / 2), M(night ? '#0d1d2b' : '#2f6076', 0.35, 0.16), P.x, -2.4, P.quay + 449); sea.castShadow = false; const yard = art.surfaces.road.map.clone(); yard.repeat.set(16, 14); yard.needsUpdate = true; const slab = M('#a9a7a0', 0, 0.95, { map: yard }), bays = M('#e9e7df', 0, 0.9), edge = M('#e0b21c', 0.1, 0.7);
  for (const s of [-1, 1]) add(box(104, 5, 92), slab, P.x + s * 60, -2.48, P.quay - 46); add(box(16, 5, 22), slab, P.x, -2.52, P.quay - 11); add(box(224, 0.25, 0.5), edge, P.x, 0.12, P.quay - 0.4);
  for (let i = 0; i <= 9; i++) for (const k of [0, 2, 4, 6]) add(box(0.1, 0.02, 11.4), bays, P.x - 14.5 - i * 2.9, 0.03, P.quay - 29.1 - k * 6.2).castShadow = false;
  // Containers in stacks, one draw for the lot.
  const spots = []; for (let i = 0; i < 9; i++) for (let j = 0; j < 3; j++) { const tall = 1 + Math.floor(r() * 4); for (let k = 0; k < tall; k++) spots.push([P.x + 26 + i * 3.1 + Math.floor(i / 3) * 5, k * 2.62, P.quay - 24 - j * 13]); }
  for (let i = 0; i < 14; i++) for (let j = 0; j < 6; j++) for (let k = 0; k < 2 + (i * 7 + j) % 3; k++) spots.push([P.x - 78 + i * 12.6, 6 + k * 2.62, P.quay + 11 + j * 2.6, 1]);
  const crate = new THREE.InstancedMesh(box(2.44, 2.59, 12.2), new THREE.MeshStandardMaterial({ map: ribs(), roughness: 0.7, metalness: 0.25 }), spots.length), hue = ['#a63a2b', '#2b5f8f', '#3d7a52', '#c98a22', '#8a8f94', '#d9d6cc', '#5a3f6e'].map(c => new THREE.Color(c)); spots.forEach(([x, y, z, side], i) => { crate.setMatrixAt(i, at(x, y + 1.3, z, side ? Math.PI / 2 : 0)); crate.setColorAt(i, hue[Math.floor(r() * hue.length)]); }); crate.castShadow = crate.receiveShadow = true; scene.add(crate);
  // The ship, moored along the quay.
  const hull = new THREE.Shape(); hull.moveTo(-92, 0); hull.lineTo(84, 0); hull.quadraticCurveTo(100, 9, 106, 9); hull.lineTo(-96, 9); hull.closePath(); add(new THREE.ExtrudeGeometry(hull, { depth: 18, bevelEnabled: false }), M('#7a2b24', 0.2, 0.6), P.x, -3.2, P.quay + 7); add(box(196, 0.7, 18.2), M('#e9e7e0'), P.x + 2, 5.9, P.quay + 16);
  add(box(13, 17, 15), M('#ecebe6'), P.x + 92 - 180, 14, P.quay + 16); for (let k = 0; k < 4; k++) add(box(13.2, 1, 13), M('#1d2a33', 0.6, 0.2, night ? { emissive: '#ffd08a', emissiveIntensity: 0.6 } : {}), P.x + 92 - 180, 11 + k * 3.4, P.quay + 16);
  // Two quay cranes, booms out over the ship.
  const blue = M('#2b62a8', 0.35, 0.5); for (const x of [P.x - 38, P.x + 44]) { for (const a of [-8, 8]) for (const c of [-3, -19]) add(box(1.1, 30, 1.1), blue, x + a, 15, P.quay + c); for (const c of [-3, -19]) { add(box(17, 1.3, 1.3), blue, x, 13, P.quay + c); add(box(17, 1.3, 1.3), blue, x, 29.6, P.quay + c); } for (const a of [-3, 3]) add(box(0.9, 1.5, 62), blue, x + a, 31, P.quay + 4); add(box(5, 3, 6), M('#e8e6df'), x, 28, P.quay - 7); const jib = add(box(0.5, 0.5, 34), blue, x, 36.5, P.quay + 16); jib.rotation.x = 0.36; add(box(0.8, 13, 0.8), blue, x, 37, P.quay - 2); }
  // New cars in rows, straight off the ship.
  for (const [k, name] of ['modern', 'hatch', 'sedan_lo', 'classic_lo'].entries()) if (art.models[name]) { const list = []; for (let i = 0; i < 9; i++) for (const row of [0, 1]) list.push(at(P.x - 16 - i * 2.9, 0.03, P.quay - 26 - (k * 2 + row) * 6.2, Math.PI)); scene.add(scatter(art.models[name], list, { shadow: k < 2 })); }
  for (const s of w.showrooms) showroom(scene, s, art, night, add, box);
}
// A glass hall with three cars in front, facing the road.
function showroom(scene, s, art, night, add, box) {
  const g = new THREE.Group(), put = (geo, m, x, y, z) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.castShadow = o.receiveShadow = true; g.add(o); }; g.position.set(s.x, s.y, s.z); g.rotation.y = s.r;
  put(box(26, 4, 15), M('#a5a39c', 0, 0.95), 0, -2.02, 0); put(box(20, 0.6, 7.5), M('#f4f3ef'), 0, 5, 2.6); put(box(20, 1.1, 0.3), M('#1c62c4', 0.1, 0.5, { emissive: '#1c62c4', emissiveIntensity: night ? 0.9 : 0.15 }), 0, 4.75, -1.3); put(box(19.4, 4.7, 0.2), M('#cfd3d4'), 0, 2.35, 6.1); for (const a of [-1, 1]) put(box(0.2, 4.7, 7), M('#cfd3d4'), a * 9.7, 2.35, 2.6);
  put(box(19.2, 4.4, 0.08), new THREE.MeshStandardMaterial({ color: '#9fc0cc', metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.35, emissive: '#ffe2b0', emissiveIntensity: night ? 0.35 : 0 }), 0, 2.3, -0.9); for (let i = -4; i <= 4; i++) put(box(0.09, 4.5, 0.14), M('#30363b', 0.6, 0.4), i * 2.4, 2.3, -0.9); for (const [i, c] of ['#c22f24', '#f0b11e', '#2f8f5b'].entries()) { put(new THREE.CylinderGeometry(0.05, 0.06, 7, 8), M('#dfe3e6', 0.7, 0.3), -11.4 + i * 1.6, 3.5, -5.6); put(box(1.1, 1.9, 0.03), M(c), -10.8 + i * 1.6, 5.9, -5.6); }
  scene.add(g); g.updateMatrixWorld(); for (const [i, name] of ['modern', 'hatch', 'sedan_lo'].entries()) if (art.models[name]) scene.add(scatter(art.models[name], [at(0, 0.0, 0, 0)].map(() => g.matrixWorld.clone().multiply(at(-4.5 + i * 4.6, 0, -4.2, 0.5)))));
}
function ribs() { const c = document.createElement('canvas'); c.width = 256; c.height = 64; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 256, 64); for (let i = 0; i < 256; i += 8) { x.fillStyle = 'rgba(0,0,0,.28)'; x.fillRect(i, 3, 3, 58); x.fillStyle = 'rgba(255,255,255,.5)'; x.fillRect(i + 3, 3, 1, 58); } x.strokeStyle = 'rgba(0,0,0,.5)'; x.lineWidth = 4; x.strokeRect(0, 0, 256, 64); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t; }
