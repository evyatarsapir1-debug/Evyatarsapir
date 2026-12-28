// Vehicles you can drive and fly: a military jeep, a police SUV, an armoured MRAP, the unit's helicopter and a light
// plane on the airstrip. Each is a real model with an interior (seats, dashboard with working gauges drawn live,
// steering wheel / stick / yoke that move with your input), doors that swing or slide open, wheels that turn and
// steer, and its own physics: cars on suspension over the terrain (slopes, jumps, crashes), a helicopter with rotor
// spool-up, cyclic, collective and altitude hold, a plane with throttle, lift, stall, take-off and landing.
// You get in from a door (the camera moves into the seat while the door opens and closes), drive from the cockpit or
// a chase camera, and get out on foot again. Teammates who follow you get in with you and out with you.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { helicopter, spinHeli } from '../world/props.js';
import { pbr } from '../world/textures.js';
import { MAP, PLACES } from '../world/terrain.js';
import { Human } from '../people/human.js';
import { line } from './unit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

// A vehicle is built from a few hundred small parts; drawn one by one that is hundreds of draw calls per vehicle
// (twice with shadows) - the main cause of stutter on a phone. In every group, the parts that never move on their own
// are merged into one mesh per material. Anything the code reaches for (the dash, light bars, rotor...) is kept as is.
function mergeStatic(root, keep) {
  const groups = []; root.traverse((o) => { if (o.isGroup || o === root) groups.push(o); });
  for (const g of groups) {
    const bins = new Map();
    for (const m of g.children) {
      if (!m.isMesh || m.isSkinnedMesh || m.isInstancedMesh || keep.has(m) || keep.has(m.material) || m.children.length || Array.isArray(m.material) || !m.visible) continue;
      const geo = m.geometry, key = m.material.uuid + '|' + Object.keys(geo.attributes).sort().join(',') + '|' + !!geo.index + '|' + m.castShadow;
      (bins.get(key) || bins.set(key, []).get(key)).push(m);
    }
    for (const list of bins.values()) {
      if (list.length < 2) continue;
      const geos = list.map((m) => { m.updateMatrix(); const c = m.geometry.clone().applyMatrix4(m.matrix); for (const k of Object.keys(c.morphAttributes)) delete c.morphAttributes[k]; return c; });
      let merged = null; try { merged = mergeGeometries(geos, false); } catch { merged = null; }
      geos.forEach((x) => x.dispose());
      if (!merged) continue;
      const one = new THREE.Mesh(merged, list[0].material); one.castShadow = list[0].castShadow; one.receiveShadow = true; one.renderOrder = list[0].renderOrder;
      for (const m of list) g.remove(m);
      g.add(one);
    }
  }
}
// everything a vehicle's code holds on to (meshes and their materials) stays separate
function heldParts(V) {
  const keep = new Set(), add = (x, d = 0) => { if (!x || d > 3) return; if (x.isMesh || x.isSprite) { keep.add(x); keep.add(x.material); return; } if (x.isObject3D) return; if (Array.isArray(x)) { x.forEach((y) => add(y, d + 1)); return; } if (typeof x === 'object' && !(x instanceof THREE.Material) && !(x instanceof THREE.Texture) && !x.isVector3) for (const k in x) add(x[k], d + 1); };
  for (const k of Object.keys(V)) if (!['G', 'V', 'group', 'body', 'D', 'box', 'home', 'ai'].includes(k)) add(V[k]);
  if (V.paintMat) keep.delete(V.paintMat);   // the paint is only recoloured (a wreck), merging keeps it
  return keep;
}

const rb = (w, h, d, r = 0.05, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
const damp = THREE.MathUtils.damp, clamp = THREE.MathUtils.clamp;
const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');
const UP = new THREE.Vector3(0, 1, 0);
const KMH = 3.6;

// ------------------------------------------------------------------------------------------- materials
const MC = new Map();
const cached = (k, f) => { if (!MC.has(k)) MC.set(k, f()); return MC.get(k); };
const std = (o) => new THREE.MeshStandardMaterial(o);
const MAT = {
  tire: () => cached('tire', () => std({ color: 0x151515, roughness: 0.95 })),
  rim: () => cached('rim', () => std({ color: 0x4d4f48, metalness: 0.6, roughness: 0.45 })),
  dark: () => cached('dark', () => std({ color: 0x1f201d, metalness: 0.35, roughness: 0.65 })),
  black: () => cached('black', () => std({ color: 0x0a0a0a, roughness: 0.6 })),
  seat: () => cached('seat', () => std({ color: 0x2a2924, roughness: 0.92 })),
  dash: () => cached('dash', () => std({ color: 0x1c1c1a, roughness: 0.8 })),
  chrome: () => cached('chrome', () => std({ color: 0xc8c8c0, metalness: 0.95, roughness: 0.18 })),
  glass: () => cached('glass', () => new THREE.MeshPhysicalMaterial({ color: 0x9fb4bf, metalness: 0.1, roughness: 0.02, transparent: true, opacity: 0.28, depthWrite: false, clearcoat: 1, envMapIntensity: 1.6, side: THREE.DoubleSide })),
  glassThick: () => cached('glassT', () => std({ color: 0x5c7480, metalness: 0.3, roughness: 0.05, transparent: true, opacity: 0.32, depthWrite: false })),
  lamp: () => cached('lamp', () => std({ color: 0xfff6e0, emissive: 0xfff0d0, emissiveIntensity: 1.6 })),
  tail: () => cached('tail', () => std({ color: 0x5a0a08, emissive: 0xc01810, emissiveIntensity: 0.7 })),
  canvas: () => cached('canvas', () => pbr('canvas', { color: 0x8a8462 })),
  grip: () => cached('grip', () => std({ color: 0x111111, roughness: 0.7 })),
};
// paint: a clean coat (no stretched texture): matte for the army's vehicles, glossy lacquer for the cars
const paint = (hex, metal = 0.35, gloss = 0.35) => new THREE.MeshPhysicalMaterial({ color: hex, metalness: Math.min(0.5, metal), roughness: 0.62 - gloss * 0.4, clearcoat: gloss, clearcoatRoughness: 0.25, envMapIntensity: 1.1 });   // one per vehicle (a wreck darkens its own)

function part(parent, geo, mat, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0) {
  const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz, 'YXZ'); m.castShadow = true; m.receiveShadow = true; parent.add(m); return m;
}
// a rod between two points
function rod(parent, mat, a, b, r = 0.03) {
  const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), L = A.distanceTo(B);
  const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r, L, 8), mat); m.position.copy(A).add(B).multiplyScalar(0.5);
  m.quaternion.setFromUnitVectors(UP, B.clone().sub(A).normalize()); m.castShadow = true; parent.add(m); return m;
}
function wheel(r, w, studs = 6) {
  const g = new THREE.Group(), spin = new THREE.Group(); g.add(spin);
  const t = new THREE.Mesh(new THREE.CylinderGeometry(r, r, w, 28, 1).rotateZ(Math.PI / 2), MAT.tire()); t.castShadow = true; spin.add(t);
  // tread blocks
  const tb = new THREE.BoxGeometry(w * 0.9, r * 0.09, r * 0.16);
  for (let i = 0; i < 18; i++) { const a = i / 18 * Math.PI * 2, m = new THREE.Mesh(tb, MAT.tire()); m.position.set(0, Math.cos(a) * r, Math.sin(a) * r); m.rotation.x = -a; spin.add(m); }
  const rim = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w * 1.02, 16).rotateZ(Math.PI / 2), MAT.rim()); spin.add(rim);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.2, r * 0.25, w * 1.1, 10).rotateZ(Math.PI / 2), MAT.dark()); spin.add(hub);
  for (let i = 0; i < studs; i++) { const a = i / studs * Math.PI * 2, s = new THREE.Mesh(new THREE.CylinderGeometry(r * 0.04, r * 0.04, w * 1.12, 6).rotateZ(Math.PI / 2), MAT.chrome()); s.position.set(0, Math.cos(a) * r * 0.38, Math.sin(a) * r * 0.38); spin.add(s); }
  return { g, spin };
}
// the instrument panel: a canvas the gauges are drawn on, as a texture
function gaugePanel(parent, w, h, x, y, z, rx = 0) {
  const c = document.createElement('canvas'); c.width = 512; c.height = Math.round(512 * h / w);
  const tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), std({ map: tex, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.55, roughness: 0.4 }));
  m.position.set(x, y, z); m.rotation.set(rx, Math.PI, 0, 'YXZ'); parent.add(m);
  return { c, ctx: c.getContext('2d'), tex, mesh: m };
}
function seatMesh(parent, x, y, z, yaw = 0, w = 0.48) {
  const s = new THREE.Group(); s.position.set(x, y, z); s.rotation.y = yaw; parent.add(s);
  part(s, rb(w, 0.11, 0.48, 0.04), MAT.seat(), 0, -0.055, 0);
  part(s, rb(w, 0.62, 0.1, 0.04), MAT.seat(), 0, 0.27, -0.25, -0.14);
  part(s, rb(w * 0.55, 0.16, 0.08, 0.03), MAT.seat(), 0, 0.66, -0.31, -0.14);
  return s;
}
function steeringWheel(parent, x, y, z, tilt = 0.45, r = 0.19) {
  const g = new THREE.Group(); g.position.set(x, y, z); g.rotation.x = tilt; parent.add(g);
  const w = new THREE.Group(); g.add(w);
  part(w, new THREE.TorusGeometry(r, 0.022, 8, 28), MAT.grip());
  for (const a of [0, 2.2, -2.2]) { const sp = part(w, new THREE.BoxGeometry(0.025, r, 0.02), MAT.dark(), Math.sin(a) * r / 2, -Math.cos(a) * r / 2, 0); sp.rotation.z = a; }
  part(w, new THREE.CylinderGeometry(0.05, 0.05, 0.05, 12).rotateX(Math.PI / 2), MAT.dark());
  part(g, new THREE.CylinderGeometry(0.03, 0.035, 0.42, 8).rotateX(Math.PI / 2), MAT.dark(), 0, 0, 0.22);
  return w;
}
// a glowing sprite (emergency lights, nav lights)
let GLOW = null;
function glow(color, size) {
  if (!GLOW) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'), g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.25, 'rgba(255,255,255,.5)'); g.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); GLOW = new THREE.CanvasTexture(c); }
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: GLOW, color, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, opacity: 0 })); s.scale.setScalar(size); return s;
}
// Israeli police livery for the doors (white with a blue band and the word "police")
function policeDecal() {
  return cached('policeDecal', () => {
    const c = document.createElement('canvas'); c.width = 512; c.height = 160; const x = c.getContext('2d');
    x.fillStyle = '#f4f4f0'; x.fillRect(0, 0, 512, 160);
    x.fillStyle = '#1d3f9e'; x.fillRect(0, 52, 512, 58); x.fillStyle = '#c8202a'; x.fillRect(0, 112, 512, 9);
    x.fillStyle = '#ffffff'; x.font = 'bold 50px Arial, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.direction = 'rtl'; x.fillText('משטרה', 256, 82);
    x.fillStyle = '#1d3f9e'; x.font = 'bold 28px Arial, sans-serif'; x.direction = 'ltr'; x.fillText('POLICE  100', 256, 30);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return std({ map: t, roughness: 0.45, metalness: 0.2 });
  });
}

// ------------------------------------------------------------------------------------------- vehicle types
export const TYPES = {
  jeep: { name: "ג'יפ צבאי", sc: 0.9, kind: 'car', L: 4.5, W: 1.9, C: 0.62, wr: 0.42, ww: 0.3, wb: 2.7, track: 1.62, roof: 1.45, vmax: 34, acc: 6.2, brake: 12, steer: 0.62, hull: 140, armor: 0.12, color: 0x67664a, eng: { idle: 780, red: 5200, cyl: 4 }, cam: [7.5, 2.6] },
  police: { name: 'ניידת משטרה', sc: 0.9, kind: 'car', L: 4.8, W: 1.95, C: 0.55, wr: 0.38, ww: 0.28, wb: 2.85, track: 1.66, roof: 1.3, vmax: 46, acc: 8.0, brake: 13, steer: 0.6, hull: 120, armor: 0.14, color: 0xf2f2ee, eng: { idle: 700, red: 6300, cyl: 6 }, cam: [7.5, 2.5], siren: true },
  mrap: { name: 'נגמ"ש ממוגן', sc: 0.86, kind: 'car', L: 6.3, W: 2.5, C: 1.15, wr: 0.6, ww: 0.44, wb: 3.7, track: 2.06, roof: 1.75, vmax: 26, acc: 3.6, brake: 9, steer: 0.55, hull: 420, armor: 0.02, color: 0xbca784, eng: { idle: 600, red: 3200, cyl: 6, diesel: true }, cam: [10, 3.4] },
  civcar: { name: 'רכב שטח', sc: 0.9, civ: true, kind: 'car', L: 4.8, W: 1.95, C: 0.55, wr: 0.38, ww: 0.28, wb: 2.85, track: 1.66, roof: 1.3, vmax: 42, acc: 7.2, brake: 13, steer: 0.6, hull: 110, armor: 0.14, color: 0xe6e3da, eng: { idle: 720, red: 6000, cyl: 6 }, cam: [7.5, 2.5] },
  heli: { name: 'מסוק', kind: 'heli', hull: 260, armor: 0.05, cam: [11, 4] },
  plane: { name: 'מטוס', kind: 'plane', hull: 160, armor: 0.1, cam: [12, 3.2] },
};

// ------------------------------------------------------------------------------------------- models
function buildJeep(V) {
  const D = V.D, g = V.body, C = D.C, W = D.W, L = D.L, P = V.paintMat = paint(V.color ?? D.color, 0.2, 0.15);
  part(g, rb(W - 0.5, 0.22, L - 0.5, 0.04), MAT.dark(), 0, C - 0.2, 0);
  part(g, rb(W - 0.1, 0.06, 2.3, 0.02), MAT.dark(), 0, C, -0.05);
  part(g, rb(W - 0.1, 0.06, 1.25, 0.02), P, 0, C, -L / 2 + 0.66);
  for (const k of [-1, 1]) {
    part(g, rb(0.08, 0.28, 2.0, 0.03), P, k * (W / 2 - 0.04), C + 0.02, 0.05);
    part(g, rb(0.08, 0.62, 1.32, 0.03), P, k * (W / 2 - 0.04), C + 0.25, -L / 2 + 0.68);
    part(g, rb(0.08, 0.55, 1.3, 0.03), P, k * (W / 2 - 0.04), C + 0.36, L / 2 - 0.66);
    for (const z of [-1, 1]) part(g, rb(0.34, 0.07, 1.05, 0.03), P, k * (W / 2 + 0.06), 2 * D.wr + 0.1, z * D.wb / 2);
    rod(g, MAT.dark(), [k * (W / 2 - 0.1), C, -0.42], [k * (W / 2 - 0.1), C + 1.38, -0.42], 0.035);
    part(g, rb(0.06, 0.62, 0.06, 0.02), P, k * (W / 2 - 0.08), C + 1.05, 1.12, -0.22);
    part(g, rb(0.14, 0.1, 0.03, 0.02), MAT.black(), k * (W / 2 + 0.12), C + 0.88, 1.02);
    part(g, rb(0.12, 0.12, 0.05, 0.02), MAT.tail(), k * 0.75, C + 0.42, -L / 2 - 0.005);
    part(g, new THREE.CylinderGeometry(0.1, 0.1, 0.06, 16).rotateX(Math.PI / 2), MAT.lamp(), k * 0.66, C + 0.46, L / 2 + 0.01);
  }
  part(g, rb(W - 0.1, 0.62, 0.08, 0.03), P, 0, C + 0.25, -L / 2 + 0.04);
  part(g, rb(W - 0.08, 0.1, 1.28, 0.04), P, 0, C + 0.66, L / 2 - 0.66, 0.03);
  part(g, rb(W - 0.3, 0.5, 1.2, 0.04), MAT.dark(), 0, C + 0.34, L / 2 - 0.68);
  part(g, rb(W - 0.14, 0.58, 0.08, 0.03), P, 0, C + 0.36, L / 2 - 0.03);
  for (let i = -3; i <= 3; i++) part(g, new THREE.BoxGeometry(0.06, 0.4, 0.02), MAT.black(), i * 0.12, C + 0.38, L / 2 + 0.01);
  part(g, rb(W + 0.1, 0.16, 0.18, 0.03), MAT.dark(), 0, C - 0.06, L / 2 + 0.08);
  part(g, rb(W + 0.05, 0.14, 0.14, 0.03), MAT.dark(), 0, C - 0.06, -L / 2 - 0.05);
  // windshield + soft top
  part(g, rb(W - 0.1, 0.06, 0.06, 0.02), P, 0, C + 1.36, 1.05);
  part(g, new THREE.BoxGeometry(W - 0.22, 0.56, 0.012), MAT.glass(), 0, C + 1.05, 1.12, -0.22);
  part(g, rb(W - 0.04, 0.05, 2.2, 0.02), MAT.canvas(), 0, C + 1.41, -0.05);
  rod(g, MAT.dark(), [-(W / 2 - 0.1), C + 1.38, -0.42], [W / 2 - 0.1, C + 1.38, -0.42], 0.03);
  const sp = wheel(0.38, 0.26); sp.g.position.set(0, C + 0.45, -L / 2 - 0.2); sp.g.rotation.y = Math.PI / 2; g.add(sp.g);
  // jerry cans
  for (const k of [-1, 1]) part(g, rb(0.18, 0.42, 0.3, 0.03), paint(0x4d5b36), k * 0.55, C + 0.24, -L / 2 + 0.3);
  // dashboard
  part(g, rb(W - 0.16, 0.36, 0.3, 0.04), MAT.dash(), 0, C + 0.52, 0.98);
  part(g, rb(0.7, 0.07, 0.24, 0.03), MAT.dash(), 0.42, C + 0.76, 0.9);
  V.dash = gaugePanel(g, 0.58, 0.22, 0.42, C + 0.6, 0.825);
  V.sw = steeringWheel(g, 0.42, C + 0.66, 0.6, 0.45);
  part(g, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6), MAT.dark(), 0, C + 0.18, 0.45, -0.4);
  part(g, new THREE.SphereGeometry(0.035, 8, 6), MAT.grip(), 0, C + 0.32, 0.4);
  // radio set in the middle
  part(g, rb(0.3, 0.16, 0.2, 0.02), paint(0x3d4232), 0, C + 0.42, 0.78);
  V.seats = [[0.42, 0.2, 0, 0], [-0.42, 0.2, 0, 1], [0.42, -0.72, 0, 2], [-0.42, -0.72, 0, 3]].map(([x, z, yaw, door], i) => ({ obj: seatMesh(g, x, C + 0.33, z, yaw), door, driver: i === 0 }));
  V.doors = [[1, 0.98, 0.95], [-1, 0.98, 0.95], [1, -0.02, 0.85], [-1, -0.02, 0.85]].map(([k, hz, len], i) => {
    const pv = new THREE.Group(); pv.position.set(k * (W / 2 - 0.03), C + 0.42, hz); g.add(pv);
    part(pv, rb(0.06, 0.5, len, 0.03), P, 0, 0, -len / 2);
    part(pv, new THREE.BoxGeometry(0.012, 0.36, len - 0.16), MAT.glass(), 0, 0.46, -len / 2);
    part(pv, rb(0.045, 0.04, len, 0.015), P, 0, 0.66, -len / 2);
    part(pv, rb(0.045, 0.4, 0.04, 0.015), P, 0, 0.45, -len + 0.03);
    part(pv, rb(0.03, 0.03, 0.12, 0.01), MAT.chrome(), -k * 0.04, 0.12, -len + 0.15);
    return { pivot: pv, side: k, ang: -k * 1.15, open: 0, want: 0, entry: new THREE.Vector3(k * (W / 2 + 0.75), 0, hz - len / 2) };
  });
  V.eye = new THREE.Vector3(0.42, C + 1.12, 0.12);
  wheels(V, [[1, 1], [-1, 1], [1, -1], [-1, -1]]);
}
function buildPolice(V) {
  const D = V.D, g = V.body, C = D.C, W = D.W, L = D.L, belt = C + 0.62, roof = C + 1.28, P = V.paintMat = paint(V.color ?? D.color, 0.4, 0.9);
  const blue = paint(0x1d3f9e, 0.4);
  part(g, rb(W - 0.5, 0.22, L - 0.5, 0.04), MAT.dark(), 0, C - 0.18, 0);
  part(g, rb(W - 0.1, 0.06, L - 0.4, 0.02), MAT.dark(), 0, C, -0.1);
  for (const k of [-1, 1]) {
    part(g, rb(0.08, 0.22, 2.05, 0.03), P, k * (W / 2 - 0.04), C + 0.0, 0.0);
    part(g, rb(0.08, 0.68, 1.35, 0.03), P, k * (W / 2 - 0.04), C + 0.28, -L / 2 + 0.72);
    part(g, rb(0.02, 0.12, 1.3, 0.01), blue, k * (W / 2 + 0.005), C + 0.35, -L / 2 + 0.72);
    part(g, new THREE.BoxGeometry(0.012, roof - belt - 0.12, 1.15), MAT.glass(), k * (W / 2 - 0.05), (belt + roof) / 2, -L / 2 + 0.75);
    part(g, rb(0.08, roof - belt, 0.1, 0.02), P, k * (W / 2 - 0.06), (belt + roof) / 2, -L / 2 + 0.12);
    part(g, rb(0.08, roof - belt, 0.12, 0.02), MAT.dark(), k * (W / 2 - 0.06), (belt + roof) / 2, 0.0);
    part(g, rb(0.08, 0.06, 0.82, 0.02), P, k * (W / 2 - 0.06), (belt + roof) / 2 + 0.02, 1.12, -0.49);
    part(g, rb(0.08, 0.55, 1.05, 0.03), P, k * (W / 2 - 0.04), C + 0.33, L / 2 - 0.55);
    for (const z of [-1, 1]) part(g, rb(0.12, 0.06, 0.95, 0.03), MAT.dark(), k * (W / 2 + 0.03), 2 * D.wr + 0.08, z * D.wb / 2);
    part(g, rb(0.16, 0.12, 0.04, 0.02), P, k * (W / 2 + 0.14), belt + 0.08, 1.12);
    part(g, rb(0.22, 0.12, 0.05, 0.02), MAT.tail(), k * 0.72, C + 0.55, -L / 2 - 0.005);
    part(g, rb(0.26, 0.1, 0.04, 0.02), MAT.lamp(), k * 0.66, C + 0.5, L / 2 + 0.005);
  }
  // roof, windshield, hood, grille, bumpers, push bar
  part(g, rb(W - 0.1, 0.07, 3.25, 0.04), P, 0, roof, -0.68);
  part(g, new THREE.BoxGeometry(W - 0.2, 0.76, 0.012), MAT.glass(), 0, (belt + roof) / 2 + 0.02, 1.13, -0.49);
  part(g, rb(W - 0.3, 0.55, 0.012, 0.004), MAT.glass(), 0, (belt + roof) / 2, -L / 2 + 0.06);
  part(g, rb(W - 0.1, 0.72, 0.08, 0.03), P, 0, C + 0.3, -L / 2 + 0.04);
  part(g, rb(W - 0.08, 0.09, 1.08, 0.04), P, 0, C + 0.6, L / 2 - 0.55, 0.05);
  part(g, rb(W - 0.3, 0.5, 1.0, 0.04), MAT.dark(), 0, C + 0.3, L / 2 - 0.58);
  part(g, rb(W - 0.12, 0.42, 0.08, 0.03), MAT.black(), 0, C + 0.32, L / 2 - 0.02);
  for (let i = 0; i < 4; i++) part(g, new THREE.BoxGeometry(W - 0.5, 0.025, 0.02), MAT.chrome(), 0, C + 0.2 + i * 0.08, L / 2 + 0.03);
  part(g, rb(W + 0.06, 0.18, 0.16, 0.04), P, 0, C - 0.05, L / 2 + 0.06);
  part(g, rb(W + 0.06, 0.18, 0.16, 0.04), P, 0, C - 0.05, -L / 2 - 0.04);
  for (const k of [-1, 1]) rod(g, MAT.black(), [k * 0.45, C - 0.1, L / 2 + 0.2], [k * 0.45, C + 0.45, L / 2 + 0.2], 0.035);
  rod(g, MAT.black(), [-0.5, C + 0.42, L / 2 + 0.2], [0.5, C + 0.42, L / 2 + 0.2], 0.035);
  // light bar
  if (!D.civ) { part(g, rb(1.25, 0.08, 0.28, 0.03), MAT.dark(), 0, roof + 0.07, 0.15);
  const lb = (col, x) => { const m = part(g, rb(0.52, 0.1, 0.22, 0.04), std({ color: col, emissive: col, emissiveIntensity: 0.15, roughness: 0.2, transparent: true, opacity: 0.85 }), x, roof + 0.16, 0.15); const s = glow(col, 1.6); s.position.set(x, roof + 0.18, 0.15); g.add(s); return { m, s }; };
  V.bar = [lb(0x2a5cff, 0.33), lb(0xff2020, -0.33)]; } else part(g, rb(W - 0.3, 0.04, 1.6, 0.02), MAT.dark(), 0, roof + 0.03, -0.3);   // roof rails
  // interior
  part(g, rb(W - 0.16, 0.36, 0.34, 0.04), MAT.dash(), 0, C + 0.5, 1.0);
  part(g, rb(0.7, 0.07, 0.24, 0.03), MAT.dash(), 0.42, C + 0.72, 0.93);
  V.dash = gaugePanel(g, 0.58, 0.22, 0.42, C + 0.57, 0.835);
  V.sw = steeringWheel(g, 0.42, C + 0.62, 0.62, 0.45);
  part(g, rb(0.26, 0.22, 0.42, 0.02), MAT.dash(), 0, C + 0.3, 0.45);
  part(g, rb(0.28, 0.17, 0.03, 0.01), std({ color: 0x0a1a12, emissive: 0x2fa070, emissiveIntensity: 1 }), 0, C + 0.52, 0.84, 0.2);
  part(g, rb(W - 0.2, 0.06, 3.1, 0.02), MAT.seat(), 0, roof - 0.05, -0.68);
  V.seats = [[0.42, 0.22, 1], [-0.42, 0.22, 1], [0.42, -0.78, 1], [-0.42, -0.78, 1]].map(([x, z], i) => ({ obj: seatMesh(g, x, C + 0.33, z, 0), door: i, driver: i === 0 }));
  V.doors = [[1, 0.98, 0.98], [-1, 0.98, 0.98], [1, -0.05, 0.9], [-1, -0.05, 0.9]].map(([k, hz, len]) => {
    const pv = new THREE.Group(); pv.position.set(k * (W / 2 - 0.03), C + 0.3, hz); g.add(pv);
    part(pv, rb(0.06, belt - C - 0.12, len, 0.03), P, 0, 0, -len / 2);
    if (!D.civ) { const dec = new THREE.Mesh(new THREE.PlaneGeometry(len * 0.96, 0.3), policeDecal()); dec.position.set(k * 0.035, 0.05, -len / 2); dec.rotation.y = k * Math.PI / 2; pv.add(dec); }
    part(pv, new THREE.BoxGeometry(0.012, roof - belt - 0.12, len - 0.12), MAT.glass(), 0, (roof - belt) / 2 + belt - C - 0.3 + 0.02, -len / 2);
    part(pv, rb(0.045, 0.045, len, 0.015), MAT.dark(), 0, roof - C - 0.33, -len / 2);
    part(pv, rb(0.03, 0.03, 0.14, 0.01), MAT.chrome(), k * 0.04, 0.12, -len + 0.16);
    return { pivot: pv, side: k, ang: -k * 1.1, open: 0, want: 0, entry: new THREE.Vector3(k * (W / 2 + 0.75), 0, hz - len / 2) };
  });
  V.eye = new THREE.Vector3(0.42, C + 1.08, 0.14);
  wheels(V, [[1, 1], [-1, 1], [1, -1], [-1, -1]]);
}
function buildMrap(V) {
  const D = V.D, g = V.body, C = D.C, W = D.W, L = D.L, roof = C + 1.75, belt = C + 0.95, P = V.paintMat = paint(V.color ?? D.color, 0.2, 0.15);
  // V-hull + chassis
  part(g, new THREE.BoxGeometry(1.25, 1.25, L - 1.4), MAT.dark(), 0, C - 0.5, -0.2, 0, 0, Math.PI / 4).scale.set(1, 0.7, 1);
  part(g, rb(W - 0.2, 0.18, L - 0.8, 0.04), P, 0, C - 0.05, -0.1);
  part(g, rb(W - 0.2, 0.08, 4.4, 0.02), MAT.dark(), 0, C + 0.05, -0.5);
  for (const k of [-1, 1]) {
    part(g, rb(0.14, roof - C, 1.6, 0.04), P, k * (W / 2 - 0.07), (C + roof) / 2, -L / 2 + 0.9);
    part(g, new THREE.BoxGeometry(0.02, 0.32, 0.5), MAT.glassThick(), k * (W / 2 + 0.005), belt + 0.35, -L / 2 + 1.0);
    part(g, rb(0.18, 0.08, 1.3, 0.02), MAT.dark(), k * (W / 2 + 0.05), C - 0.1, 0.4);
    part(g, rb(0.14, 0.55, 1.6, 0.04), P, k * (W / 2 - 0.07), C + 0.5, L / 2 - 0.8);
    for (const z of [-1, 1]) part(g, rb(0.5, 0.08, 1.4, 0.03), P, k * (W / 2 + 0.05), 2 * D.wr + 0.12, z * D.wb / 2);
    part(g, rb(0.06, 0.3, 0.22, 0.02), MAT.black(), k * (W / 2 + 0.22), roof - 0.25, 1.65);
    rod(g, MAT.dark(), [k * (W / 2), roof - 0.3, 1.5], [k * (W / 2 + 0.2), roof - 0.25, 1.65], 0.02);
    part(g, rb(0.2, 0.14, 0.05, 0.02), MAT.lamp(), k * 0.85, C + 0.55, L / 2 + 0.005);
    part(g, rb(0.18, 0.16, 0.05, 0.02), MAT.tail(), k * 0.9, C + 0.4, -L / 2 - 0.005);
    part(g, rb(0.12, 0.85, 0.5, 0.02), P, k * (W / 2 - 0.1), (belt + roof) / 2 - 0.02, 1.48, -0.28);
  }
  part(g, rb(W - 0.1, 0.12, L - 1.7, 0.04), P, 0, roof, -0.55);
  part(g, rb(W - 0.1, roof - C, 0.14, 0.04), P, 0, (C + roof) / 2, -L / 2 + 0.07);
  part(g, rb(1.0, 1.1, 0.06, 0.02), MAT.dark(), 0.45, (C + roof) / 2 - 0.1, -L / 2 - 0.01);
  // engine + armoured grille
  part(g, rb(W - 0.2, 0.68, 1.5, 0.05), P, 0, C + 0.3, L / 2 - 0.78);
  part(g, rb(W - 0.3, 0.12, 1.3, 0.04), P, 0, C + 0.68, L / 2 - 0.85, 0.08);
  for (let i = -5; i <= 5; i++) part(g, new THREE.BoxGeometry(0.06, 0.5, 0.05), MAT.black(), i * 0.18, C + 0.3, L / 2 + 0.01);
  part(g, rb(W + 0.1, 0.25, 0.25, 0.04), MAT.dark(), 0, C - 0.1, L / 2 + 0.1);
  // windshield: two thick panes
  for (const k of [-1, 1]) part(g, new THREE.BoxGeometry(W / 2 - 0.25, 0.72, 0.03), MAT.glassThick(), k * (W / 4 - 0.02), (belt + roof) / 2, 1.5, -0.28);
  part(g, rb(0.12, 0.85, 0.08, 0.02), P, 0, (belt + roof) / 2, 1.5, -0.28);
  part(g, rb(W - 0.1, 0.16, 0.14, 0.03), P, 0, roof - 0.05, 1.32);
  // turret
  part(g, new THREE.CylinderGeometry(0.75, 0.78, 0.22, 20), MAT.dark(), 0, roof + 0.16, -0.6);
  part(g, rb(0.1, 0.7, 1.4, 0.02), P, 0, roof + 0.6, -0.2, 0, Math.PI / 2);
  rod(g, MAT.dark(), [0, roof + 0.55, -0.4], [0, roof + 0.55, 0.9], 0.045);
  part(g, rb(0.2, 0.22, 0.5, 0.02), MAT.dark(), 0, roof + 0.55, -0.55);
  const sp = wheel(0.55, 0.36); sp.g.position.set(-0.6, C + 0.75, -L / 2 - 0.25); sp.g.rotation.y = Math.PI / 2; g.add(sp.g);
  // interior
  part(g, rb(W - 0.3, 0.4, 0.3, 0.04), MAT.dash(), 0, belt - 0.12, 1.3);
  V.dash = gaugePanel(g, 0.62, 0.24, 0.55, belt - 0.07, 1.14);
  V.sw = steeringWheel(g, 0.55, belt - 0.02, 0.9, 0.55, 0.21);
  part(g, rb(0.4, 0.3, 0.25, 0.02), paint(0x3d4232), 0, belt - 0.25, 0.95);
  part(g, rb(0.3, 0.2, 0.03, 0.01), std({ color: 0x0a1a12, emissive: 0x2fa070, emissiveIntensity: 1 }), 0, belt - 0.05, 1.1, 0.2);
  part(g, rb(W - 0.4, 0.06, L - 1.9, 0.02), MAT.seat(), 0, roof - 0.08, -0.55);
  V.seats = [[0.55, 0.62, 0, 0], [-0.55, 0.62, 0, 1], [0.6, -0.6, -Math.PI / 2, 2], [-0.6, -0.6, Math.PI / 2, 3], [0.6, -1.5, -Math.PI / 2, 2], [-0.6, -1.5, Math.PI / 2, 3]].map(([x, z, yaw, door], i) => ({ obj: seatMesh(g, x, C + 0.48, z, yaw, 0.5), door, driver: i === 0 }));
  V.doors = [[1, 1.32, 1.05], [-1, 1.32, 1.05], [1, 0.12, 1.0], [-1, 0.12, 1.0]].map(([k, hz, len]) => {
    const pv = new THREE.Group(); pv.position.set(k * (W / 2 - 0.06), (C + roof) / 2 - 0.05, hz); g.add(pv);
    part(pv, rb(0.13, roof - C - 0.15, len, 0.04), P, 0, 0, -len / 2);
    part(pv, new THREE.BoxGeometry(0.02, 0.4, len * 0.55), MAT.glassThick(), k * 0.06, 0.38, -len / 2 + 0.05);
    part(pv, rb(0.04, 0.05, 0.3, 0.01), MAT.dark(), k * 0.08, -0.05, -len + 0.25);
    return { pivot: pv, side: k, ang: -k * 1.2, open: 0, want: 0, entry: new THREE.Vector3(k * (W / 2 + 0.9), 0, hz - len / 2) };
  });
  V.eye = new THREE.Vector3(0.55, C + 1.25, 0.55);
  wheels(V, [[1, 1], [-1, 1], [1, -1], [-1, -1]]);
}
function wheels(V, list) {
  const D = V.D; V.wheels = list.map(([k, f]) => { const w = wheel(D.wr, D.ww); w.g.position.set(k * D.track / 2, D.wr, f * D.wb / 2); V.body.add(w.g); return { ...w, front: f > 0 }; });
}
function buildHeli(V, model) {
  const g = model || helicopter(), U = g.userData;
  V.model = g; V.body.add(g); g.position.set(0, 0, 0); g.rotation.set(0, 0, 0);
  const b = V.body, dk = MAT.dark(), dash = MAT.dash();
  // interior: floor, bulkhead, ceiling, side walls, instrument panel, consoles, sticks
  part(b, rb(2.4, 0.08, 4.0, 0.02), dk, 0, 0.78, 0.4);
  part(b, rb(2.5, 1.9, 0.06, 0.02), paint(0x3c3e33), 0, 1.75, -1.65);
  part(b, rb(2.3, 0.06, 4.4, 0.02), paint(0x3c3e33), 0, 3.0, 0.3);
  for (const k of [-1, 1]) { part(b, rb(0.06, 0.65, 2.6, 0.02), paint(0x3c3e33), k * 1.3, 1.1, -0.35); part(b, rb(0.06, 0.6, 1.2, 0.02), dash, k * 1.2, 1.1, 2.0); }
  part(b, rb(1.95, 0.48, 0.12, 0.03), dash, 0, 1.72, 2.95, -0.25);
  part(b, rb(2.0, 0.08, 0.42, 0.03), dash, 0, 2.0, 2.92);
  V.dash = gaugePanel(b, 1.7, 0.42, 0, 1.74, 2.87, -0.25);
  part(b, rb(0.34, 0.5, 0.9, 0.04), dash, 0, 1.05, 2.42);
  part(b, rb(0.6, 0.08, 0.7, 0.02), dash, 0, 2.93, 2.1);
  for (const x of [-0.5, 0.5]) { const s = new THREE.Group(); s.position.set(x, 0.85, 2.5); b.add(s); part(s, new THREE.CylinderGeometry(0.018, 0.022, 0.5, 6), dk, 0, 0.25, 0); part(s, rb(0.05, 0.12, 0.05, 0.02), MAT.grip(), 0, 0.53, 0); if (x < 0) V.sw = s; }
  rod(b, dk, [-0.12, 0.9, 1.95], [-0.15, 1.15, 2.35], 0.02);
  // canopy frame
  rod(b, dk, [0, 2.0, 3.0], [0, 2.98, 1.95], 0.035);
  for (const k of [-1, 1]) { rod(b, dk, [k * 1.12, 1.85, 2.75], [k * 0.92, 2.98, 1.65], 0.035); rod(b, dk, [k * 1.35, 1.2, 1.25], [k * 1.2, 2.95, 1.25], 0.04); }
  // nav + anti-collision lights
  V.beacon = glow(0xff3020, 1.2); V.beacon.position.set(0, 3.7, -1.6); b.add(V.beacon);
  // pilots, then the troop cabin: two rows back to back facing the doors (8), and 4 more sitting in the open doorways
  const cab = [[-0.5, 1.22, 2.05, 0, 0], [0.5, 1.22, 2.05, 0, 1]];
  for (const z of [1.1, 0.4, -0.3, -1.0]) for (const k of [-1, 1]) cab.push([k * 0.5, 1.1, z, k * Math.PI / 2, k < 0 ? 0 : 1]);
  for (const z of [0.85, -0.35]) for (const k of [-1, 1]) cab.push([k * 1.12, 0.98, z, k * Math.PI / 2, k < 0 ? 0 : 1, true]);
  const sillAt = (x, y, z, yaw) => { const o = new THREE.Group(); o.position.set(x, y, z); o.rotation.y = yaw; b.add(o); return o; };   // on the floor in the doorway, legs out
  V.seats = cab.map(([x, y, z, yaw, door, sill], i) => ({ obj: sill ? sillAt(x, y, z, yaw) : seatMesh(b, x, y, z, yaw, 0.44), door, driver: i === 0 }));
  V.doors = U.doors.map((d, i) => ({ pivot: d, side: i ? 1 : -1, slide: true, z0: d.position.z, open: 0, want: 0, entry: new THREE.Vector3((i ? 1 : -1) * 2.4, 0, 0.3) }));
  V.eye = new THREE.Vector3(-0.5, 2.0, 2.0);
}
function buildPlane(V) {
  const b = V.body, P = V.paintMat = paint(0xe9e9e4, 0.4), navy = paint(0x223a66, 0.4), dk = MAT.dark(), dash = MAT.dash();
  part(b, rb(1.15, 1.25, 2.6, 0.22), P, 0, 1.45, 0.3);
  part(b, new THREE.CylinderGeometry(0.46, 0.56, 1.25, 22).rotateX(Math.PI / 2), P, 0, 1.38, 2.2);
  part(b, new THREE.ConeGeometry(0.17, 0.35, 16).rotateX(Math.PI / 2), MAT.chrome(), 0, 1.38, 3.0);
  part(b, new THREE.CylinderGeometry(0.14, 0.56, 4.3, 18).rotateX(-Math.PI / 2), P, 0, 1.55, -3.1);
  part(b, rb(11, 0.12, 1.5, 0.05), P, 0, 2.15, 0.35);
  for (const k of [-1, 1]) {
    rod(b, dk, [k * 0.55, 1.0, 0.5], [k * 2.7, 2.08, 0.5], 0.03);
    part(b, rb(0.012, 0.09, 2.6, 0.005), navy, k * 0.585, 1.22, 0.3);
    part(b, rb(0.012, 0.06, 4.0, 0.005), navy, k * 0.4, 1.35, -2.9, 0, k * 0.07);
    part(b, new THREE.BoxGeometry(0.012, 0.5, 0.75), MAT.glass(), k * 0.585, 1.78, -0.25);
    part(b, rb(0.12, 0.08, 0.3, 0.02), k > 0 ? std({ color: 0x300, emissive: 0xff1010, emissiveIntensity: 1 }) : std({ color: 0x030, emissive: 0x10ff30, emissiveIntensity: 1 }), k * 5.48, 2.15, 0.4);
    rod(b, dk, [k * 0.45, 0.95, 0.2], [k * 1.15, 0.3, 0.2], 0.04);
    const w = wheel(0.28, 0.16); w.g.position.set(k * 1.2, 0.28, 0.2); b.add(w.g); (V.wheels ||= []).push({ ...w, front: false });
  }
  rod(b, dk, [0, 0.95, 2.3], [0, 0.2, 2.3], 0.035);
  { const w = wheel(0.2, 0.12); w.g.position.set(0, 0.2, 2.3); b.add(w.g); V.wheels.push({ ...w, front: true }); }
  part(b, rb(3.6, 0.07, 0.85, 0.03), P, 0, 1.65, -4.9);
  part(b, rb(0.07, 1.3, 1.0, 0.03), P, 0, 2.3, -4.95, 0.28);
  part(b, rb(0.075, 0.4, 0.9, 0.02), navy, 0, 2.6, -5.0, 0.28);
  // windshield + roof windows
  part(b, new THREE.BoxGeometry(1.0, 0.62, 0.012), MAT.glass(), 0, 1.82, 1.5, -0.55);
  // propeller
  V.prop = new THREE.Group(); V.prop.position.set(0, 1.38, 2.95); b.add(V.prop);
  for (const a of [0, Math.PI]) { const bl = part(V.prop, rb(0.13, 0.95, 0.035, 0.015), MAT.black(), 0, 0, 0); bl.position.set(Math.sin(a) * 0.48, Math.cos(a) * 0.48, 0); bl.rotation.z = -a; }
  V.propDisc = new THREE.Mesh(new THREE.CircleGeometry(0.98, 32), new THREE.MeshBasicMaterial({ color: 0x111111, transparent: true, opacity: 0, depthWrite: false, side: THREE.DoubleSide })); V.propDisc.position.set(0, 1.38, 2.97); b.add(V.propDisc);
  // interior: floor, side panels, instrument panel, glareshield, yokes, seats
  part(b, rb(1.0, 0.05, 2.4, 0.02), dk, 0, 0.93, 0.3);
  for (const k of [-1, 1]) part(b, rb(0.03, 0.5, 2.3, 0.01), paint(0x55574f), k * 0.54, 1.2, 0.3);
  part(b, rb(1.06, 0.36, 0.1, 0.03), dash, 0, 1.55, 1.48);
  part(b, rb(1.08, 0.06, 0.3, 0.02), dash, 0, 1.76, 1.42);
  V.dash = gaugePanel(b, 0.98, 0.3, 0, 1.56, 1.42);
  for (const x of [0.28, -0.28]) { const y = new THREE.Group(); y.position.set(x, 1.45, 1.22); b.add(y); part(y, new THREE.CylinderGeometry(0.02, 0.02, 0.3, 6).rotateX(Math.PI / 2), dk, 0, 0, 0.12); part(y, rb(0.3, 0.05, 0.04, 0.015), MAT.grip(), 0, 0, 0); for (const k of [-1, 1]) part(y, rb(0.04, 0.12, 0.04, 0.015), MAT.grip(), k * 0.14, 0.05, 0); if (x > 0) V.sw = y; }
  V.seats = [[0.28, 0.75, 0], [-0.28, 0.75, 1], [0.28, -0.25, 0], [-0.28, -0.25, 1]].map(([x, z, door], i) => ({ obj: seatMesh(b, x, 1.22, z, 0, 0.42), door, driver: i === 0 }));
  V.doors = [1, -1].map((k) => {
    const pv = new THREE.Group(); pv.position.set(k * 0.585, 1.45, 1.25); b.add(pv);
    part(pv, rb(0.04, 0.55, 1.05, 0.03), P, 0, -0.28, -0.52);
    part(pv, new THREE.BoxGeometry(0.012, 0.5, 0.95), MAT.glass(), 0, 0.27, -0.52);
    part(pv, rb(0.04, 0.04, 1.05, 0.015), P, 0, 0.55, -0.52);
    return { pivot: pv, side: k, ang: -k * 1.2, open: 0, want: 0, entry: new THREE.Vector3(k * 1.3, 0, 0.6) };
  });
  V.eye = new THREE.Vector3(0.28, 1.98, 0.78);
}

// ------------------------------------------------------------------------------------------- one vehicle
export class Vehicle {
  constructor(V, type, x, z, yaw, o = {}) {
    const G = this.G = V.G; this.V = V; this.type = type; this.D = TYPES[type]; this.kind = this.D.kind;
    this.group = new THREE.Group(); this.body = new THREE.Group(); this.group.add(this.body);
    this.pos = new THREE.Vector3(x, G.physics.groundAt(x, z, 1e9), z); this.yaw = yaw; this.pitch = 0; this.roll = 0;
    this.home = { x, z, yaw, color: o.color }; this.mission = !!o.mission; this.color = o.color;
    this.speed = 0; this.vel = new THREE.Vector3(); this.vy = 0; this.steer = 0; this.rpm = 0; this.thr = 0; this.engineOn = false; this.hull = this.D.hull; this.dead = false;
    this.lights = false; this.siren = false; this.wheelA = 0; this.gear = 'N'; this.dashT = 0; this.landed = true; this.throttle = 0; this.sink = 0; this.rotor = 0;
    if (type === 'jeep') buildJeep(this); else if (type === 'police' || type === 'civcar') buildPolice(this); else if (type === 'mrap') buildMrap(this); else if (type === 'heli') buildHeli(this, o.model); else buildPlane(this);
    for (const s of this.seats) s.occ = null;
    mergeStatic(this.body, heldParts(this));
    const sc = this.D.sc || 1; if (sc !== 1) this.group.scale.setScalar(sc);   // a touch smaller than full size: easier to drive and see around
    G.scene.add(this.group);
    const bx = { car: [(this.D.W / 2 + 0.05) * sc, ((this.D.C + this.D.roof) / 2 - 0.05) * sc, (this.D.L / 2 + 0.1) * sc, 0, (this.D.C + this.D.roof) / 2 * sc], heli: [1.45, 1.5, 4.6, -0.95, 1.9], plane: [0.7, 0.95, 3.9, -0.9, 1.3] }[this.kind];
    this.boxOff = { z: bx[3], y: bx[4] };
    this.box = G.physics.addDynamic({ hx: bx[0], hy: bx[1], hz: bx[2], veh: this, tag: 'vehicle', mat: 'metal' });
    this.place();
  }
  get name() { return this.D.name; }
  get fwd() { const cp = Math.cos(this.pitch); return _u.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp); }
  get hspeed() { return this.kind === 'heli' ? Math.hypot(this.vel.x, this.vel.z) : this.kind === 'plane' && this.onGround === false ? Math.hypot(this.vel.x, this.vel.z) : Math.abs(this.speed); }
  // world transforms
  place() {
    this.group.position.copy(this.pos); this.group.rotation.set(-this.pitch, this.yaw, this.roll, 'YXZ'); this.group.updateMatrixWorld(true);
    const c = Math.cos(this.yaw), s = Math.sin(this.yaw);
    this.G.physics.place(this.box, this.pos.x + s * this.boxOff.z, this.pos.y + this.boxOff.y, this.pos.z + c * this.boxOff.z, this.yaw);
  }
  toWorld(local, out = new THREE.Vector3()) { return out.copy(local).applyMatrix4(this.body.matrixWorld); }
  entryWorld(i, out = new THREE.Vector3()) { const d = this.doors[i] || this.doors[0]; this.toWorld(d.entry, out); out.y = this.G.physics.groundAt(out.x, out.z, this.pos.y + 2); return out; }
  seatWorld(seat, pos, quat) { seat.obj.getWorldPosition(pos); seat.obj.getWorldQuaternion(quat); return pos; }
  openDoor(i, hold = 0.9) { const d = this.doors[i]; if (!d) return; if (d.open < 0.1) this.G.audio.door?.(true, ...this.entryWorld(i, _w).toArray()); d.want = 1; d.closeAt = this.G.time + hold; }
  // ---------------------------------------------------------------- per frame
  update(dt, ctl) {
    if (this.dead) { this.burn(dt); return; }
    if (this.kind === 'car') this.drive(dt, ctl); else if (this.kind === 'heli') this.fly(dt, ctl); else this.planeStep(dt, ctl);
    this.dust(dt);
    this.place();
    // doors
    for (const [i, d] of this.doors.entries()) {
      if (d.want && d.closeAt && this.G.time > d.closeAt) { d.want = 0; d.closeAt = 0; d.closing = true; }
      const o0 = d.open; d.open = damp(d.open, d.want, d.want ? 7 : 6, dt);
      if (d.closing && d.open < 0.08 && o0 >= 0.08) { d.closing = false; this.G.audio.door?.(false, ...this.entryWorld(i, _w).toArray()); }
      if (d.slide) d.pivot.position.z = d.z0 - d.open * 1.75; else d.pivot.rotation.y = d.ang * d.open;
    }
    // seated people follow the seats
    for (const s of this.seats) if (s.occ && s.occ !== 'player') this.seatHuman(s.occ.h || s.occ, s);
    if (this.V.body && this.V.cur === this) { const ps = this.seats.find((x) => x.occ === 'player'); if (ps) this.seatHuman(this.V.body, ps); }
    // sound
    if (this.snd) {
      const inside = this.V.cur === this && this.V.camMode === 'cockpit';
      const L = this.kind === 'car' ? clamp((this.rpm - this.D.eng.idle) / (this.D.eng.red - this.D.eng.idle), 0, 1) : this.kind === 'heli' ? this.rotor : this.throttle;
      this.snd.set(this.pos.x, this.pos.y + 1, this.pos.z, { rpm: this.kind === 'car' ? this.rpm : this.rotor, k: L, load: Math.abs(this.thr), speed: this.hspeed, inside, closed: this.type !== 'jeep' });
      if (!this.engineOn && (this.kind === 'car' || this.rotor < 0.02) && this.G.time > (this.offAt || 0)) { this.snd.stop(); this.snd = null; }
    }
    if (this.sirenSnd) { this.sirenSnd.set(this.pos.x, this.pos.y + 1.5, this.pos.z, this.V.cur === this && this.V.camMode === 'cockpit'); if (!this.siren) { this.sirenSnd.stop(); this.sirenSnd = null; } }
    if (this.bar) { const t = this.G.time * 6, on = this.siren || this.lights; this.bar.forEach((b, i) => { const k = on ? (Math.sin(t + i * Math.PI) > 0 ? 1 : 0.05) : 0; b.m.material.emissiveIntensity = 0.15 + k * 3; b.s.material.opacity = k * 0.9; }); }
    if (this.beacon) this.beacon.material.opacity = this.engineOn && Math.sin(this.G.time * 7) > 0.85 ? 0.9 : 0;
    if (this.hull < this.D.hull * 0.3 && Math.random() < dt * 8) this.G.fx.puff(this.pos.x, this.pos.y + 1.6, this.pos.z, 'smoke', 1, 0.6, 3, 2.5, 0.4);
  }
  seatHuman(h, s) {
    s.obj.getWorldPosition(_v); s.obj.getWorldQuaternion(_q);
    h.pos.copy(_w.set(0, -0.47, -0.04).applyQuaternion(_q).add(_v)); h.yaw = this.yaw + s.obj.rotation.y;
    h.seatQ ? h.seatQ.copy(_q) : (h.seatQ = _q.clone());
  }
  // ---------------------------------------------------------------- cars
  drive(dt, c) {
    const D = this.D, G = this.G, ph = G.physics, active = this.engineOn && c;
    const thr = active ? c.thr : 0, st = active ? c.steer : 0, hand = active ? c.hand : !this.engineOn || !c;
    this.thr = thr;
    this.steer = damp(this.steer, -st * D.steer / (1 + Math.abs(this.speed) * 0.045), 6, dt);
    let sp = this.speed;
    if (thr > 0.05) { if (sp < -0.3) sp = Math.min(0, sp + D.brake * thr * dt); else sp += D.acc * thr * Math.pow(Math.max(0, 1 - sp / D.vmax), 0.8) * dt; }
    else if (thr < -0.05) { if (sp > 0.3) sp = Math.max(0, sp - D.brake * -thr * dt); else sp = Math.max(-D.vmax * 0.28, sp - D.acc * 0.55 * -thr * dt); }
    if (hand) sp = Math.sign(sp) * Math.max(0, Math.abs(sp) - 9 * dt);
    sp -= Math.sign(sp) * Math.min(Math.abs(sp), (0.35 + 0.0016 * sp * sp + (thr === 0 ? 0.5 : 0)) * dt);
    if (!this.air) sp -= 9.81 * Math.sin(this.pitch) * dt * 0.9;
    this.speed = sp;
    // tyre grip caps the turn (about 0.9 g sideways): fast + full lock understeers instead of spinning on the spot
    const grip = (hand && Math.abs(sp) > 5 ? 1.35 : 1) * 8.8 / Math.max(4, Math.abs(sp));
    const yawRate = THREE.MathUtils.clamp(sp * Math.tan(this.steer) / D.wb * (hand && Math.abs(sp) > 5 ? 1.35 : 1), -grip, grip);
    if (!this.air) this.yaw += yawRate * dt;
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
    let nx = this.pos.x + fx * sp * dt, nz = this.pos.z + fz * sp * dt;
    // collisions: three circles along the body
    let push = 0, sx = 0, sz = 0, hitB = null;
    for (const k of [-1, 0, 1]) {
      const off = k * (D.L / 2 - D.W / 2), px = nx + fx * off, pz = nz + fz * off, r = ph.resolve(px, pz, this.pos.y + 0.5, (D.roof + D.C) - 0.5, D.W / 2, this.ghost());
      if (r.hit) { const dx = r.x - px, dz = r.z - pz, d = Math.hypot(dx, dz); if (d > push) { push = d; sx = dx; sz = dz; hitB = ph.lastHit; } }
    }
    if (push > 0) {
      nx += sx; nz += sz; const n = _v.set(sx / push, 0, sz / push), vn = fx * sp * n.x + fz * sp * n.z;
      if (vn < 0) { const imp = -vn; this.speed = sp * 0.35 * (imp > 3 ? -0.4 : 1); if (imp > 3.5) this.crash(imp, hitB); }
    }
    // stay on the map
    const H = MAP.size / 2 - 8; nx = clamp(nx, MAP.cx - H, MAP.cx + H); nz = clamp(nz, MAP.cz - H, MAP.cz + H);
    this.pos.x = nx; this.pos.z = nz;
    // suspension: ground under the four wheels
    const c0 = Math.cos(this.yaw), s0 = Math.sin(this.yaw), hw = D.track / 2, hl = D.wb / 2, Y = this.pos.y + 0.45;
    const gAt = (lx, lz) => ph.groundAt(this.pos.x + lx * c0 + lz * s0, this.pos.z - lx * s0 + lz * c0, Y);
    const fl = gAt(hw, hl), fr = gAt(-hw, hl), rl = gAt(hw, -hl), rr = gAt(-hw, -hl), gy = (fl + fr + rl + rr) / 4;
    const pT = Math.atan2((fl + fr) / 2 - (rl + rr) / 2, D.wb), rT = Math.atan2((fl + rl) / 2 - (fr + rr) / 2, D.track);
    if (this.pos.y > gy + 0.06 && this.air !== undefined) {
      this.vy -= 9.81 * dt; this.pos.y += this.vy * dt; this.air = true;
      if (this.pos.y <= gy) { const imp = -this.vy; this.pos.y = gy; this.vy = 0; this.air = false; if (imp > 3) { G.audio.thud?.(this.pos.x, this.pos.y, this.pos.z, Math.min(1, imp / 10)); G.shake = Math.max(G.shake || 0, Math.min(0.8, imp / 14)); this.bounce = Math.min(0.12, imp * 0.012); } if (imp > 9) this.damage((imp - 9) * 8); }
    } else { const ny = damp(this.pos.y, gy, 18, dt); this.vy = clamp((ny - this.pos.y) / Math.max(dt, 1e-3), -3, 6); this.pos.y = ny; this.air = false; }
    if (!this.air) { this.pitch = damp(this.pitch, pT, 9, dt); this.roll = damp(this.roll, rT - yawRate * sp * 0.004, 7, dt); }
    this.bounce = damp(this.bounce || 0, 0, 6, dt);
    this.body.position.y = -(this.bounce || 0) * Math.sin(G.time * 22);
    // run into people: enemies get hurt, the rest step aside
    if (Math.abs(sp) > 1) for (const h of G.actors) {
      if (h.dead || h.seat || !h.ready) continue; const dx = h.pos.x - this.pos.x, dz = h.pos.z - this.pos.z; if (dx * dx + dz * dz > (D.L / 2 + 1) ** 2) continue;
      const lx = dx * c0 - dz * s0, lz = dx * s0 + dz * c0; if (Math.abs(lx) > D.W / 2 + 0.35 || Math.abs(lz) > D.L / 2 + 0.35) continue;
      if (h.team === 'red' && Math.abs(sp) > 2.5) {   // run down: thrown over, blood, a heavy thud; the car feels it
        const a = Math.abs(sp), dir = _v.set(fx * Math.sign(sp), 0.25, fz * Math.sign(sp)).normalize(), by = this.V.cur === this || this.ai?.driver?.team === 'blue' ? 'player' : null;
        h.damage(a > 5 ? 400 : a * 45, dir, 'torso', by, h.pos.clone().setY(h.pos.y + 1), Math.min(2.2, a / 5));
        G.fx.hitBlood?.(h.pos.clone().setY(h.pos.y + 1), dir, Math.min(1.5, a / 6), G.fx.groundAt);
        G.audio.thud?.(h.pos.x, h.pos.y + 1, h.pos.z, Math.min(1, a / 10)); if (this.V.cur === this) G.shake = Math.max(G.shake || 0, 0.35);
        this.speed *= 0.93; if (h.dead && this.V.cur === this) G.hud.hitmark?.(true);
        if (h.dead) continue;
      }
      const side = lx >= 0 ? 1 : -1, ox = (D.W / 2 + 0.45) * side; h.pos.x = this.pos.x + ox * c0 + lz * s0; h.pos.z = this.pos.z - ox * s0 + lz * c0;
    }
    // wheels + steering wheel + engine
    this.wheelA += sp * dt / D.wr;
    for (const w of this.wheels) { w.spin.rotation.x = this.wheelA; if (w.front) w.g.rotation.y = this.steer; }
    if (this.sw) this.sw.rotation.z = this.steer * 5;
    const eng = D.eng, a = Math.abs(sp), span = D.vmax / 5.3, gear = Math.min(5, 1 + Math.floor(a / span));
    let rpmT = this.engineOn ? (a < 0.8 ? eng.idle + Math.max(0, thr) * (eng.red - eng.idle) * 0.55 : eng.idle + 600 + ((a - (gear - 1) * span) / span) * (eng.red - eng.idle - 900) * (0.75 + Math.abs(thr) * 0.25)) : 0;
    if (this.cranking > 0) { this.cranking -= dt; rpmT = 220 + Math.sin(G.time * 40) * 60; }
    if (gear !== this.gearN && this.engineOn && a > 2) { this.gearN = gear; G.audio.click?.(900, 0.05, 0.03); }
    this.rpm = damp(this.rpm, rpmT, this.engineOn ? 6 : 3, dt);
    this.gear = !this.engineOn ? 'P' : sp < -0.3 ? 'R' : a < 0.3 && thr <= 0.05 ? 'N' : 'D' + gear;
  }
  crash(imp, b) {
    const G = this.G, now = G.time; if (now - (this.crashT || 0) < 0.4) return; this.crashT = now;
    G.audio.crash?.(this.pos.x, this.pos.y + 0.8, this.pos.z, Math.min(1, imp / 15));
    if (this.V.cur === this) G.shake = Math.max(G.shake || 0, Math.min(1.2, imp / 10));
    if (imp > 7) this.damage((imp - 7) * 7);
    b?.veh?.damage?.((imp - 7) * 4);
    if (this.V.cur === this && imp > 8) this.V.teamSay('crash');
  }
  // ---------------------------------------------------------------- helicopter
  fly(dt, c) {
    const G = this.G, ph = G.physics, on = this.engineOn;
    this.rotor = clamp(this.rotor + (on ? dt / 4.5 : -dt / 9), 0, 1);
    const lift = this.rotor > 0.92 && on && c;
    const fwd = lift ? c.thr : 0, turn = lift || (on && c && this.rotor > 0.6) ? c.steer : 0, side = lift ? c.side : 0, col = lift ? clamp((+c.up || 0) - (+c.down || 0), -1, 1) : 0;
    this.thr = Math.abs(fwd) + Math.max(0, col) * 0.6;
    const gH = ph.groundAt(this.pos.x, this.pos.z, this.pos.y + 1.5), alt = this.pos.y - gH;
    const air = alt > 0.15 || this.vel.y > 0.2;
    // attitude follows the stick; turns bank a little
    const hs = Math.hypot(this.vel.x, this.vel.z);
    this.pitch = damp(this.pitch, air ? -fwd * 0.3 : 0, 2.6, dt);
    this.roll = damp(this.roll, air ? side * 0.26 + turn * 0.2 * Math.min(1, hs / 18) : 0, 2.6, dt);
    if (air || lift) this.yaw -= turn * 1.0 * dt;
    // horizontal: the tilt of the rotor drives you; let go of the stick and it holds a hover
    const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw), rx = -fz, rz = fx;
    if (air) {
      const aF = 9.81 * Math.tan(-this.pitch) * 1.5, aS = 9.81 * Math.tan(this.roll) * 1.2;
      this.vel.x += (fx * aF + rx * aS) * dt; this.vel.z += (fz * aF + rz * aS) * dt;
      const drag = 0.06 + 0.0011 * hs + (Math.abs(fwd) < 0.1 && Math.abs(side) < 0.1 ? 0.6 : 0); this.vel.x -= this.vel.x * drag * dt; this.vel.z -= this.vel.z * drag * dt;
      // weathervane: the nose follows the travel
    } else { this.vel.x = damp(this.vel.x, 0, 4, dt); this.vel.z = damp(this.vel.z, 0, 4, dt); }
    // vertical: collective climbs / descends, centred it holds the altitude
    const vyT = lift ? col * (col > 0 ? 9 : 6.5) : (air ? -9 * (1 - this.rotor) : 0);
    this.vel.y = damp(this.vel.y, vyT, lift ? 1.6 : 0.8, dt);
    if (!lift && air) this.vel.y -= 9.81 * (1 - this.rotor) * dt;
    let nx = this.pos.x + this.vel.x * dt, ny = this.pos.y + this.vel.y * dt, nz = this.pos.z + this.vel.z * dt;
    // ceiling and the edge of the area
    const gT = G.physics.heightAt(nx, nz); if (ny > gT + 420) { ny = gT + 420; this.vel.y = Math.min(0, this.vel.y); }
    const H = MAP.size / 2 - 20; if (Math.abs(nx - MAP.cx) > H || Math.abs(nz - MAP.cz) > H) { this.vel.x -= Math.sign(nx - MAP.cx) * (Math.abs(nx - MAP.cx) > H ? 12 : 0) * dt; this.vel.z -= Math.sign(nz - MAP.cz) * (Math.abs(nz - MAP.cz) > H ? 12 : 0) * dt; this.V.edgeWarn(); }
    // obstacles: the body and the rotor disc
    for (const [rad, y0, h, off] of [[1.6, 0.4, 2.6, 0.6], [1.0, 1.6, 1.2, -6], [7.2, 4.0, 0.5, -0.5]]) {
      const px = nx + fx * off, pz = nz + fz * off, r = ph.resolve(px, pz, ny + y0, h, rad, this.box);
      if (r.hit) { const dx = r.x - px, dz = r.z - pz, d = Math.hypot(dx, dz) || 1, vn = (this.vel.x * dx + this.vel.z * dz) / d; nx += dx; nz += dz; if (vn < 0) { this.vel.x -= 1.4 * vn * dx / d; this.vel.z -= 1.4 * vn * dz / d; const imp = -vn; if (imp > 2.5) this.crash(imp * (rad > 5 ? 2 : 1), ph.lastHit); } }
    }
    const gN = ph.groundAt(nx, nz, ny + 1.5);
    if (ny <= gN) { const imp = -this.vel.y; ny = gN; if (imp > 2.5) { G.audio.thud?.(nx, ny, nz, Math.min(1, imp / 8)); if (this.V.cur === this) G.shake = Math.max(G.shake || 0, imp / 10); } if (imp > 6.5) this.damage((imp - 6.5) * 25); this.vel.y = Math.max(0, this.vel.y); this.vel.x *= 0.9; this.vel.z *= 0.9; }
    this.pos.set(nx, ny, nz);
    this.landed = this.pos.y - gN < 0.2 && Math.abs(this.vel.y) < 1 && hs < 1.5;
    if (this.landed && !lift) { this.pitch = damp(this.pitch, 0, 4, dt); this.roll = damp(this.roll, 0, 4, dt); }
    spinHeli(this.model, dt, this.rotor * 40);
    if (this.sw) this.sw.rotation.set(fwd * 0.3, 0, -side * 0.3);
    if (this.rotor > 0.5 && alt < 22 && Math.random() < 0.7 * this.rotor) G.fx.puff(this.pos.x + (Math.random() - 0.5) * 16, gN + 0.3, this.pos.z + (Math.random() - 0.5) * 16, 'sand', 2, 1.8, 7, 2.2, 0.3);
    if (this.V.cur === this && !this.landed && !this._saidUp && alt > 6) { this._saidUp = true; this.V.teamSay('takeoff'); }
    if (this.landed) this._saidUp = false;
    this.alt = alt; this.vs = this.vel.y;
  }
  // ---------------------------------------------------------------- plane
  planeStep(dt, c) {
    const G = this.G, ph = G.physics, on = this.engineOn && c;
    if (on) this.throttle = clamp(this.throttle + ((c.up ? 1 : 0) - (c.down ? 1 : 0)) * 0.45 * dt, 0, 1); else this.throttle = damp(this.throttle, 0, 2, dt);
    this.rotor = damp(this.rotor, this.engineOn ? 0.25 + this.throttle * 0.75 : 0, 2.5, dt);
    const pin = on ? c.thr : 0, rin = on ? c.steer : 0, sp = this.speed;
    const L = clamp((sp - 24) / (34 - 24), 0, 1), eff = clamp(sp / 40, 0.15, 1.2);
    const thrust = this.rotor * 7.5 * (this.engineOn ? 1 : 0), drag = 0.0009 * sp * sp + 0.015 * sp;
    const fwd = this.fwd.clone();
    if (this.onGround !== false) {
      // rolling on the wheels: steer with the nose wheel, lift off once fast enough and the nose comes up
      const brake = on && c.thr < -0.2 && sp < 20 ? 3 : 0;
      this.speed = Math.max(0, sp + (thrust - drag - 0.35 - brake - (this.throttle < 0.05 ? 0.8 : 0)) * dt);
      this.yaw -= rin * 0.7 * Math.min(1, sp / 8) * (sp > 30 ? 0.3 : 1) * dt;
      this.pitch = damp(this.pitch, L > 0.9 && pin > 0.2 ? 0.14 : 0, 2, dt); this.roll = damp(this.roll, 0, 5, dt);
      const fx = Math.sin(this.yaw), fz = Math.cos(this.yaw);
      this.pos.x += fx * this.speed * dt; this.pos.z += fz * this.speed * dt;
      const g = ph.groundAt(this.pos.x, this.pos.z, this.pos.y + 1); this.pos.y = damp(this.pos.y, g, 15, dt);
      if (L >= 1 && this.pitch > 0.1) { this.onGround = false; this.sink = 0; this.V.teamSay('takeoff'); }
      this.wheelA += this.speed * dt / 0.28;
    } else {
      // flying: pitch and roll from the stick, turns from the bank, gravity along the path, stall below ~24 m/s
      _e.set(-this.pitch, this.yaw, this.roll, 'YXZ'); _q.setFromEuler(_e);
      const pr = pin * 0.9 * eff, rr = rin * 1.6 * eff;
      this.pitch = clamp(this.pitch + (pr - (1 - L) * 0.35) * dt, -1.2, 1.2);
      this.roll = clamp(this.roll + rr * dt, -1.3, 1.3);
      if (Math.abs(rin) < 0.1) this.roll = damp(this.roll, 0, 0.9, dt);
      this.yaw -= 9.81 * Math.tan(this.roll) / Math.max(sp, 20) * dt * Math.cos(this.pitch);
      this.speed = clamp(sp + (thrust - drag - 9.81 * Math.sin(this.pitch)) * dt, 0, 95);
      this.sink = damp(this.sink, (1 - L) * 14, 1.2, dt);
      const f = this.fwd; this.vel.set(f.x * this.speed, f.y * this.speed - this.sink, f.z * this.speed);
      let nx = this.pos.x + this.vel.x * dt, ny = this.pos.y + this.vel.y * dt, nz = this.pos.z + this.vel.z * dt;
      const H = MAP.size / 2 + 150; if (Math.abs(nx - MAP.cx) > H - 250 || Math.abs(nz - MAP.cz) > H - 250) { const toC = Math.atan2(MAP.cx - nx, MAP.cz - nz); let d = toC - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.roll = damp(this.roll, clamp(-d, -0.6, 0.6), 1.5, dt); this.V.edgeWarn(); }
      ny = Math.min(ny, 1600);
      const g = ph.groundAt(nx, nz, ny + 1);
      // obstacles
      const r = ph.resolve(nx, nz, ny + 0.4, 1.6, 1.2, this.box);
      if (r.hit && this.speed > 8) { this.pos.set(nx, ny, nz); this.damage(999); return; }
      if (ny <= g) {
        const vy = this.vel.y;
        if (vy < -5.5 || Math.abs(this.roll) > 0.35 || this.pitch < -0.12) { this.pos.set(nx, g, nz); this.damage(999); return; }
        ny = g; this.onGround = true; this.pitch = 0; this.roll = damp(this.roll, 0, 8, dt); G.audio.thud?.(nx, g, nz, 0.5); if (this.V.cur === this) { G.shake = Math.max(G.shake || 0, 0.3); this.V.teamSay('landed'); }
      }
      this.pos.set(nx, ny, nz); this.wheelA += dt * 2;
    }
    this.alt = this.pos.y - ph.heightAt(this.pos.x, this.pos.z); this.vs = this.onGround ? 0 : this.vel.y;
    this.landed = this.onGround !== false && this.speed < 1.5;
    this.prop.rotation.z += this.rotor * 70 * dt; this.propDisc.material.opacity = Math.max(0, this.rotor - 0.2) * 0.35;
    for (const w of this.wheels) w.spin.rotation.x = this.wheelA;
    if (this.sw) { this.sw.rotation.z = -rin * 0.5; this.sw.position.z = 1.22 - pin * 0.06; }
    this.stall = !this.onGround && L < 0.6;
  }
  // ---------------------------------------------------------------- damage
  damage(d) {
    if (this.dead || d <= 0) return;
    this.hull -= d;
    if (this.V.cur === this && this.hull < this.D.hull * 0.3 && !this.warned) { this.warned = true; this.G.hud.toast('הרכב נפגע קשה!', 'צא ממנו לפני שיתפוצץ', 3); }
    if (this.hull <= 0) this.explode();
  }
  hit(dmg) { this.damage(dmg * this.D.armor); }
  explode() {
    const G = this.G; this.dead = true; this.engineOn = false; this.hull = 0; this.speed = 0; this.vel.set(0, 0, 0); this.siren = false;
    const p = this.pos.clone().setY(this.pos.y + 1.2);
    G.fx.explosion(p, 1.6); G.audio.boom(p.x, p.y, p.z, 1.6); G.alertNoise?.(p, 300); this.deadT = G.time;
    if (this.paintMat) this.paintMat.color.setHex(0x26231f);
    this.model?.traverse((o) => { if (o.isMesh && o.material?.color) { o.material = o.material.clone(); o.material.color.multiplyScalar(0.25); } });
    for (const s of this.seats) { if (s.occ && s.occ !== 'player') { const a = s.occ; this.V.unseat(a); a.h.damage(500, _v.set(0, 1, 0), 'torso', null); } }
    if (this.V.cur === this) { this.V.forceOut(); G.player.hurt(G.god ? 0 : 999); }
    for (const h of G.actors) if (!h.dead && h.pos.distanceTo(p) < 7) h.damage(300 * (1 - h.pos.distanceTo(p) / 7), h.pos.clone().sub(p).normalize(), 'torso', null);
    this.snd?.stop(); this.snd = null; this.sirenSnd?.stop(); this.sirenSnd = null;
    if (this.kind === 'heli') spinHeli(this.model, 0, 0);
  }
  burn(dt) {
    if (this.G.time - this.deadT < 30 && Math.random() < dt * 10) this.G.fx.puff(this.pos.x + (Math.random() - 0.5), this.pos.y + 1.5, this.pos.z + (Math.random() - 0.5), Math.random() < 0.3 ? 'fire' : 'smoke', 1, 1.2, 5, 3, 0.6);
    // wrecks of the base's own vehicles are replaced after a while, once nobody is looking
    if (!this.mission && this.G.time - this.deadT > 35 && this.G.player.pos.distanceTo(this.pos) > 80) this.V.respawn(this);
  }
  // ---------------------------------------------------------------- engine
  // the cars of a convoy don't jam against each other (they all set off at once from a crowded park): to each other
  // they are ghosts; walls, buildings and every other vehicle still stop them
  ghost() {
    if (this.ai?.mode !== 'convoy') return this.box;
    const G = this.G; if (!this._gh || G.time > this._ghT) { this._ghT = G.time + 0.5; this._gh = new Set([this.box]); for (const w of this.V.list) if (w !== this && w.ai?.mode === 'convoy' && w.box) this._gh.add(w.box); }
    return this._gh;
  }
  // sand: a dust trail behind the wheels off the asphalt, a storm of it under a helicopter close to the ground
  dust(dt) {
    const G = this.G, fx = G.fx; if (!fx || this.dead) return;
    const cam = G.camera.position, d = Math.abs(this.pos.x - cam.x) + Math.abs(this.pos.z - cam.z); if (d > 320) return;
    this.dustT = (this.dustT || 0) - dt; if (this.dustT > 0) return;
    const C = PLACES.city, onRoad = Math.abs(this.pos.x - C.x) < C.hx + 4 && Math.abs(this.pos.z - C.z) < C.hz + 4;
    if (this.kind === 'car') {
      const sp = Math.abs(this.speed); if (sp < 3.5 || onRoad || this.air) return;
      this.dustT = 0.05; const k = Math.min(1, sp / 25), fx0 = Math.sin(this.yaw), fz0 = Math.cos(this.yaw), rx = -fz0, rz = fx0, back = (this.D.L || 4.5) * 0.45 * (this.D.sc || 1), w = (this.D.W || 2) * 0.42;
      for (const s of [-1, 1]) { const x = this.pos.x - fx0 * back + rx * w * s, z = this.pos.z - fz0 * back + rz * w * s; fx.puff(x, this.pos.y + 0.25, z, 'sand', 1, 0.7 + k * 1.3, 0.6 + k * 1.4, 1.6 + k * 1.6, 0.5); }
    } else if (this.kind === 'heli' && this.rotor > 0.6) {
      const g = G.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + 1), alt = this.pos.y - g; if (alt > 16) return;
      this.dustT = 0.06; const k = 1 - alt / 16, n = Math.round(2 + k * 4);
      for (let i = 0; i < n; i++) { const a = Math.random() * Math.PI * 2, r = 4 + Math.random() * 6; fx.puff(this.pos.x + Math.sin(a) * r, g + 0.3, this.pos.z + Math.cos(a) * r, 'sand', 1, 1.2 + k * 1.5, 3 + k * 5, 1.4, 0.35); }
    }
  }
  start() {
    const G = this.G; if (this.engineOn || this.dead) return;
    this.engineOn = true;
    if (this.kind === 'car') { this.cranking = this.V.cur === this ? 0.75 : 0.35; G.audio.starter?.(this.pos.x, this.pos.y, this.pos.z, this.D.eng.diesel); }
    if (!this.snd) this.snd = G.audio.engine?.(this.kind === 'car' ? (this.D.eng.diesel ? 'diesel' : 'car') : this.kind, this.D.eng?.cyl || 4) || null;
  }
  stop() { if (!this.engineOn) return; this.engineOn = false; this.offAt = this.G.time + (this.kind === 'car' ? 0.6 : 12); this.siren = false; }
  // ---------------------------------------------------------------- dashboard
  drawDash() {
    const P = this.dash; if (!P) return; const x = P.ctx, W = P.c.width, H = P.c.height;
    x.fillStyle = '#0d0e0c'; x.fillRect(0, 0, W, H);
    if (this.kind === 'car') {
      const r = H * 0.42;
      dial(x, W * 0.27, H * 0.5, r, Math.abs(this.speed) * KMH, 0, Math.ceil(this.D.vmax * KMH / 20) * 20 + 20, 'קמ״ש', 20, null, true);
      dial(x, W * 0.73, H * 0.5, r, this.rpm / 1000, 0, Math.ceil(this.D.eng.red / 1000) + 1, 'x1000', 1, this.D.eng.red / 1000);
      x.fillStyle = '#ffcf5a'; x.font = `bold ${H * 0.2}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(this.gear, W * 0.5, H * 0.38);
      bar(x, W * 0.45, H * 0.62, W * 0.1, H * 0.06, 0.8, '#7fd07f'); bar(x, W * 0.45, H * 0.74, W * 0.1, H * 0.06, this.hull / this.D.hull, this.hull < this.D.hull * 0.3 ? '#e04030' : '#c8c8c0');
      lamp(x, W * 0.47, H * 0.88, this.lights || this.siren, '#2a6cff'); lamp(x, W * 0.53, H * 0.88, this.hull < this.D.hull * 0.3, '#ff3020');
    } else {
      const r = H * 0.4, n = 4, cw = W / n;
      const as = (this.kind === 'heli' ? Math.hypot(this.vel.x, this.vel.z) : this.speed) * KMH;
      dial(x, cw * 0.5, H * 0.5, r, as, 0, this.kind === 'heli' ? 300 : 360, 'קמ״ש', this.kind === 'heli' ? 50 : 60, null, true);
      horizon(x, cw * 1.5, H * 0.5, r, this.pitch, this.roll);
      dial(x, cw * 2.5, H * 0.5, r, (this.alt || 0) % 1000, 0, 1000, 'גובה', 100, null, false, `${Math.round(this.alt || 0)}`);
      if (this.kind === 'heli') dial(x, cw * 3.5, H * 0.5, r, this.rotor * 100, 0, 110, 'RPM %', 10, 100);
      else dial(x, cw * 3.5, H * 0.5, r, this.throttle * 100, 0, 100, 'מצערת', 10, 90);
      if (this.stall) { x.fillStyle = Math.sin(this.G.time * 12) > 0 ? '#ff3020' : '#600'; x.font = `bold ${H * 0.1}px Arial`; x.textAlign = 'center'; x.fillText('STALL', cw * 1.5, H * 0.93); }
    }
    P.tex.needsUpdate = true;
  }
}
// gauge drawing
function dial(x, cx, cy, r, v, min, max, label, step, red, big, digital) {
  x.save(); x.translate(cx, cy);
  x.fillStyle = '#050505'; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.fill(); x.strokeStyle = '#555'; x.lineWidth = r * 0.04; x.stroke();
  const a0 = Math.PI * 0.75, a1 = Math.PI * 2.25, ang = (t) => a0 + (a1 - a0) * (t - min) / (max - min);
  if (red != null) { x.strokeStyle = '#c0281c'; x.lineWidth = r * 0.08; x.beginPath(); x.arc(0, 0, r * 0.86, ang(red), a1); x.stroke(); }
  x.fillStyle = '#e8e4d8'; x.strokeStyle = '#e8e4d8'; x.font = `${r * 0.17}px Arial`; x.textAlign = 'center'; x.textBaseline = 'middle';
  for (let t = min; t <= max + 1e-6; t += step) { const a = ang(t); x.lineWidth = r * 0.035; x.beginPath(); x.moveTo(Math.cos(a) * r * 0.78, Math.sin(a) * r * 0.78); x.lineTo(Math.cos(a) * r * 0.92, Math.sin(a) * r * 0.92); x.stroke(); x.fillText(String(Math.round(t)), Math.cos(a) * r * 0.6, Math.sin(a) * r * 0.6); }
  x.font = `${r * 0.15}px Arial`; x.fillStyle = '#d6b15e'; x.fillText(label, 0, r * 0.55);
  if (digital || big) { x.font = `bold ${r * 0.22}px Arial`; x.fillStyle = '#fff'; x.fillText(digital || String(Math.round(v)), 0, r * 0.3); }
  const a = ang(clamp(v, min, max)); x.strokeStyle = '#ff7a2a'; x.lineWidth = r * 0.05; x.beginPath(); x.moveTo(-Math.cos(a) * r * 0.12, -Math.sin(a) * r * 0.12); x.lineTo(Math.cos(a) * r * 0.85, Math.sin(a) * r * 0.85); x.stroke();
  x.fillStyle = '#333'; x.beginPath(); x.arc(0, 0, r * 0.08, 0, Math.PI * 2); x.fill();
  x.restore();
}
function horizon(x, cx, cy, r, pitch, roll) {
  x.save(); x.translate(cx, cy); x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.clip();
  x.rotate(-roll); const off = pitch * r * 1.6;
  x.fillStyle = '#2f6fb3'; x.fillRect(-r * 2, -r * 3 + off, r * 4, r * 3); x.fillStyle = '#7a5230'; x.fillRect(-r * 2, off, r * 4, r * 3);
  x.strokeStyle = '#fff'; x.lineWidth = r * 0.03; x.beginPath(); x.moveTo(-r, off); x.lineTo(r, off); x.stroke();
  for (const k of [-2, -1, 1, 2]) { x.beginPath(); x.moveTo(-r * 0.25, off - k * r * 0.28); x.lineTo(r * 0.25, off - k * r * 0.28); x.stroke(); }
  x.restore(); x.save(); x.translate(cx, cy);
  x.strokeStyle = '#ffcf3a'; x.lineWidth = r * 0.07; x.beginPath(); x.moveTo(-r * 0.6, 0); x.lineTo(-r * 0.2, 0); x.lineTo(-r * 0.1, r * 0.1); x.moveTo(r * 0.6, 0); x.lineTo(r * 0.2, 0); x.lineTo(r * 0.1, r * 0.1); x.stroke();
  x.strokeStyle = '#555'; x.lineWidth = r * 0.04; x.beginPath(); x.arc(0, 0, r, 0, Math.PI * 2); x.stroke(); x.restore();
}
function bar(x, X, Y, w, h, k, col) { x.fillStyle = '#222'; x.fillRect(X, Y, w, h); x.fillStyle = col; x.fillRect(X, Y, w * clamp(k, 0, 1), h); }
function lamp(x, X, Y, on, col) { x.fillStyle = on ? col : '#222'; x.beginPath(); x.arc(X, Y, 7, 0, Math.PI * 2); x.fill(); }

// ------------------------------------------------------------------------------------------- the manager
const SAY = {
  board: ['עולים!', 'אני נכנס.', 'מאחוריך, נכנסים.', 'תפוס מקום, אני עולה.'],
  allIn: { car: ['כולם בפנים. סע!', 'כולם בפנים, אפשר לזוז.', 'בפנים. קדימה.'], heli: ['כולם על הסיפון!', 'כולם חגורים, אפשר להמריא.'], plane: ['כולם חגורים. אפשר להמריא.', 'בפנים. תמריא כשאתה מוכן.'] },
  out: ['יורדים!', 'בחוץ, מאבטחים.', 'יצאתי, מכסה.'],
  crash: ['וואו! תיזהר עם ההגה!', 'אח שלי, נוהגים פה, לא מתנגשים!', 'עוד אחת כזאת ואני הולך ברגל.'],
  takeoff: ['ממריאים!', 'עזבנו את הקרקע.', 'באוויר. נוף יפה מפה.'],
  landed: ['נחתנו. נחיתה יפה!', 'על הקרקע.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Vehicles {
  constructor(G) { this.G = G; this.list = []; this.cur = null; this.seat = null; this.camMode = 'cockpit'; this.look = { y: 0, p: 0, idle: 0 }; this.state = null; this.btn = { up: false, down: false, brake: false }; }
  // the base's own vehicles: they stay for every mission and are put back in place when one starts
  initWorld() {
    const G = this.G, W = G.world, A = PLACES.airstrip;
    for (const b of W.heliBoxes || []) G.physics.remove(b);
    this.spawn('jeep', -8, 22, 0); this.spawn('police', -1.5, 22, 0); this.spawn('mrap', 6.5, 24, 0);
    G.scene.remove(W.heli); const h = this.spawn('heli', 52, -24, -0.6, { model: W.heli }); W.heli = h.model;
    for (const H of W.spots.helis || []) this.spawn('heli', H.x, H.z, H.yaw);   // the helicopter line: three in all
    const s = W.spots.plane || { x: A.x - A.len / 2 + 40, z: A.z + 60, yaw: Math.PI }; this.spawn('plane', s.x, s.z, s.yaw);
    // every vehicle parked around the world is a real one: get in and drive it
    for (const c of W.cars || []) this.spawn(c.t, c.x, c.z, c.yaw, { color: c.color });
  }
  spawn(type, x, z, yaw, o) { const v = new Vehicle(this, type, x, z, yaw, o); this.list.push(v); return v; }
  remove(v) { this.G.scene.remove(v.group); this.G.physics.removeDynamic(v.box); v.snd?.stop(); v.sirenSnd?.stop(); this.list.splice(this.list.indexOf(v), 1); }
  respawn(v) {
    const t = v.type, h = v.home; this.remove(v);
    const n = this.spawn(t, h.x, h.z, h.yaw, t === 'heli' ? {} : { color: h.color }); if (t === 'heli') this.G.world.heli = n.model;
  }
  // a mission begins: everyone out, base vehicles home and repaired, mission vehicles gone
  reset() {
    this.forceOut(true);
    for (const v of [...this.list]) {
      if (v.mission) { this.remove(v); continue; }
      for (const s of v.seats) s.occ = null;
      if (v.dead || v.hull < v.D.hull) { this.respawn(v); continue; }
      v.pos.set(v.home.x, this.G.physics.groundAt(v.home.x, v.home.z, 1e9), v.home.z); v.yaw = v.home.yaw; v.pitch = v.roll = 0; v.speed = 0; v.vel.set(0, 0, 0); v.engineOn = false; v.rotor = 0; v.throttle = 0; v.onGround = true; v.siren = v.lights = false; v.snd?.stop(); v.snd = null; v.place();
    }
  }
  // ---------------------------------------------------------------- per frame
  update(dt) {
    const G = this.G, I = G.input, P = G.player;
    const ctl = this.cur && this.state === 'in' && !this.pSeat ? this.controls() : null;
    for (const v of this.list) v.update(dt, v === this.cur && !this.pSeat ? ctl : v.ai ? this.aiCtl(v, dt) : null);
    if ((this.drvT = (this.drvT || 0) - dt) < 0) { this.drvT = 1; this.fixDriverless(); }
    // far away cars are not drawn (each is dozens of parts); aircraft stay visible from much further
    { const cp = G.camera.position; for (const v of this.list) { const vis = v === this.cur || v.pos.distanceTo(cp) < (v.kind === 'car' ? 420 : 1400); if (v.group.visible !== vis) v.group.visible = vis; } }
    if (this.body) this.body.update(dt);
    if (this.cur && this.G.player.dead) this.forceOut(true);   // killed at the wheel
    if (this.cur) this.inside(dt);
  }
  // after the mission's own logic ran this frame: offer the nearest vehicle (unless the mission is prompting)
  afterMission() { const G = this.G; if (!this.cur && !G.player.dead && G.state === 'playing') this.nearby(); else if (this.prompted) { if (G.hud.owner === 'veh') G.hud.prompt(''); this.prompted = null; } }
  controls() {
    const I = this.G.input, k = (c) => I.down(c) ? 1 : 0, B = this.btn;
    return {
      thr: clamp(k('KeyW') - k('KeyS') - I.joyY + (B.gas ? 1 : 0) - (B.brake ? 1 : 0), -1, 1), steer: clamp(k('KeyD') - k('KeyA') + I.joyX, -1, 1), side: k('KeyE') - k('KeyQ'),
      up: I.down('Space') || B.up, down: I.down('KeyC') || I.down('ControlLeft') || B.down, hand: I.down('Space') || (B.brake && Math.abs(this.cur?.speed || 0) > 0.5 && B.gas),
    };
  }
  // ---------------------------------------------------------------- a teammate drives
  // order 8: the nearest teammate takes the nearest car, picks you up, waits for the team and drives to the
  // objective (or to the point you marked), stopping short of it so you go in on foot.
  callDriver() {
    const G = this.G, P = G.player, M = G.mission; if (!M) return 'none';
    const team = M.team.filter((a) => !a.dead && !a.offTeam && !a.roam);
    if (P.vehicle) {
      const v = P.vehicle;
      if (v.kind !== 'car') { G.hud.toast('רק ברכב', 'הצוות לא מטיס — רק נוהג ברכבים', 2); return 'air'; }
      if (this.pSeat) return 'already';
      // swap: a teammate in the car takes the wheel, you move over
      const si = v.seats.findIndex((x) => x.occ && x.occ !== 'player'), a = si > 0 ? v.seats[si].occ : null;
      if (!a) { G.hud.toast('אין מי שינהג', 'תן לצוות לעלות קודם', 2); return 'empty'; }
      v.seats[0].occ = a; a.seat = v.seats[0]; v.seats[si].occ = 'player'; this.pSeat = si; v.seatHuman(a.h, v.seats[0]);
      v.ai = { driver: a, mode: 'board', t: 0 }; G.radio.say(a.who, line(a.M, 'drive'), { local: true }); this.chaseP = null;
      return 'swap';
    }
    const cars = this.list.filter((v) => v.kind === 'car' && !v.dead && !v.seats[0].occ && !v.seats[0].res && v.pos.distanceTo(P.pos) < 160);
    if (!cars.length) { G.hud.toast('אין רכב פנוי קרוב', 'צריך ג׳יפ, ניידת או נגמ״ש עד 160 מ׳ ממך', 2.2); return 'nocar'; }
    const cost = (c) => c.pos.distanceTo(P.pos) * (c.type === 'mrap' ? 2.5 : 1);   // a light car is quicker through the base than the armoured one
    const v = cars.reduce((b, c) => (cost(c) < cost(b) ? c : b));
    const free = team.filter((a) => !a.seatedIn && !a.board && !a.script);
    if (!free.length) { G.hud.toast('אין נהג פנוי', '', 1.5); return 'nodriver'; }
    const a = free.reduce((b, c) => (c.pos.distanceTo(v.pos) < b.pos.distanceTo(v.pos) ? c : b));
    a.order = 'follow'; a.returning = false; a.breach = null; a.stop();
    v.seats[0].res = a; a.board = { v, seat: v.seats[0], drive: true };
    G.radio.say(a.who, line(a.M, 'drive'), { local: a.pos.distanceTo(P.pos) < 15 });
    return 'ok';
  }
  // where the driver is going: you (to pick you up), then the objective
  aiDest(v) {
    const G = this.G, A = v.ai, P = G.player;
    if (A.mode === 'pickup') return { x: P.pos.x, z: P.pos.z, stop: 7 };
    if (A.mode === 'deliver') return { x: P.pos.x, z: P.pos.z, stop: 11 };   // a squad from the base, coming to you
    if (A.mode === 'convoy') { let L = this.cur;
      // a column: each car follows the one in front of it (the first one follows you), not all of them the same spot
      if (L && L !== v && L.kind === 'car') { const col = this.list.filter((w) => w.ai?.mode === 'convoy' && w.kind === 'car' && !w.dead && w !== L).sort((p, q) => p.ai.cIdx - q.ai.cIdx), i = col.indexOf(v); if (i > 0 && (col[i - 1].ai.slowT || 0) < 2.5) L = col[i - 1]; }   // (one stopped ahead in the column: drive on to you, past it)
      A.lead = L;
      if (L && L !== v) { const back = L.kind === 'car' ? (L.D.L || 5) + 7 : 14; return { x: L.pos.x - Math.sin(L.yaw) * back, z: L.pos.z - Math.cos(L.yaw) * back, stop: L.kind === 'car' ? 6 : 12 }; } { const dx = v.pos.x - P.pos.x, dz = v.pos.z - P.pos.z, d = Math.hypot(dx, dz) || 1, k = Math.min(1, 13 / d); return { x: P.pos.x + dx * k, z: P.pos.z + dz * k, stop: 4 }; } }   // behind your vehicle; you got out: to you
    const m = G.teamMarker; if (m && G.time < m.t) return { x: m.x, z: m.z, stop: 12 };
    const o = G.hud.objPos(); if (o) return { x: o.x, z: o.z, stop: G.mission?.driveStop?.(o) ?? 30 };
    return null;
  }
  aiCtl(v, dt) {
    const G = this.G, A = v.ai, P = G.player;
    if (v.dead || !A.driver || A.driver.dead || v.seats[0].occ !== A.driver) { v.ai = null; v.stop(); return null; }
    if (v.kind === 'heli' && v !== this.cur) return this.heliAI(v, dt);
    if (!v.engineOn) v.start();
    A.t += dt;
    const hold = { thr: 0, steer: 0, hand: true };
    if (A.mode === 'pickup' && P.vehicle === v) { A.mode = 'board'; A.t = 0; }
    if (A.mode === 'convoy' && v.seats.some((x) => x.res)) {   // wait (briefly) for the others to get in; whoever is late takes the next car
      if (A.t < 6) return hold;
      let wait = false;
      for (const st of v.seats) if (st.res && !st.occ) { const a = st.res; if (A.t < 22 && a.pos.distanceTo(v.pos) < 25) { wait = true; continue; } st.res = null; if (a.board?.v === v) a.board = null; }
      if (wait) return hold;
    }
    if (A.mode === 'convoy' && this.cur) A.footT = 0;
    if (A.mode === 'convoy' && !this.cur) { const d0 = this.aiDest(v), dd = Math.hypot(d0.x - v.pos.x, d0.z - v.pos.z);   // you are on foot: pull up near you and get out
      A.footT = (A.footT || 0) + dt;   // stuck or held up on the way: after a while they get out where they are and run to you
      if ((dd < 14 && Math.abs(v.speed) < 1.5) || A.footT > 60 || (A.stuckN || 0) >= 4) { v.ai = null; v.stop(); const out = v.seats.filter((x) => x.occ && x.occ !== 'player').map((x) => x.occ); for (const a of out) this.unseat(a); if (out[0]) G.radio.say(out[0].who, 'יורדים, אנחנו איתך.', { local: true }); return hold; } }
    if (A.mode === 'board') {
      const pending = v.seats.some((x) => x.res); if ((pending && A.t < 14) || A.t < 1.5) return hold;
      A.mode = 'drive'; A.path = null; const d = this.aiDest(v);
      if (!d) { G.radio.say(A.driver.who, 'אין יעד. תסמן לי נקודה (פקודה 3) ואסע לשם.', { local: true }); A.mode = 'wait'; return hold; }
      G.radio.say(A.driver.who, line(A.driver.M, 'go'), { local: true });
    }
    if (A.mode === 'wait') { if (G.teamMarker && G.time < G.teamMarker.t) { A.mode = 'drive'; A.path = null; } return hold; }
    if (A.stopReq || A.mode === 'arrived') return hold;
    const d = this.aiDest(v); if (!d) return hold;
    const dist = Math.hypot(d.x - v.pos.x, d.z - v.pos.z);
    // a squad delivered: they get out next to you (and if the road beat them, they still arrive)
    if (A.mode === 'deliver' && (dist < d.stop && Math.abs(v.speed) < 1.5 || A.t > 150)) { const f = A.onArrive; v.ai = null; f?.(v, A.t > 150); return hold; }
    if (dist < d.stop) {
      if (A.mode === 'drive' && P.vehicle === v) { A.mode = 'arrived'; G.radio.say(A.driver.who, line(A.driver.M, 'arrive'), { local: true }); G.hud.toast('הגעתם', G.input.touch ? 'לחץ <b>יציאה</b> לרדת' : 'F לרדת מהרכב', 2.5); }
      return hold;
    }
    // follow a path to (at most) 220 m ahead, re-planned every few seconds
    // left far behind (and out of sight): it catches up, appearing on the road behind you
    const Lme = this.cur && this.cur.kind === 'car' ? this.cur : null, dMe = Math.hypot((Lme || P).pos.x - v.pos.x, (Lme || P).pos.z - v.pos.z);
    if (A.mode === 'convoy' && (Lme || !this.cur) && dMe > 300 && G.time > (A.jumpT || 0)) {
      A.jumpT = G.time + 8; const yw = Lme ? Lme.yaw : P.yaw + Math.PI, back = Lme ? 40 + (A.cIdx % 6) * 14 : 55 + (A.cIdx % 6) * 10, L = Lme || { pos: P.pos, yaw: yw, speed: 0 };
      const bx = L.pos.x - Math.sin(yw) * back, bz = L.pos.z - Math.cos(yw) * back, cam = G.camera.position;
      const seen = _v.set(bx - cam.x, 0, bz - cam.z).normalize().dot(new THREE.Vector3(0, 0, -1).applyQuaternion(G.camera.quaternion).setY(0).normalize()) > 0.3;
      if (!seen && (G.nav.cars || G.nav).freeAt(bx, bz)) { v.pos.set(bx, G.physics.groundAt(bx, bz, 1e9), bz); v.yaw = L.yaw; v.speed = Math.max(0, L.speed * 0.9); v.place?.(); A.path = null; return hold; }
    }
    if (!A.path || G.time > A.repath) {
      const k = Math.min(1, 220 / dist), tx = v.pos.x + (d.x - v.pos.x) * k, tz = v.pos.z + (d.z - v.pos.z) * k;
      // open ground straight to it: drive straight (no zig-zag along the grid); otherwise a path round the obstacles
      A.path = this.wideClear(v.pos.x, v.pos.z, tx, tz) ? [{ x: tx, z: tz }] : ((G.nav.cars || G.nav).path(v.pos.x, v.pos.z, tx, tz, 25000) || [{ x: tx, z: tz }]); A.pi = 0; A.repath = G.time + (A.mode === 'convoy' ? 1.0 : 2.5);
    }
    // look ahead along the path (further at speed): smooth lines instead of node to node
    while (A.pi < A.path.length - 1 && Math.hypot(A.path[A.pi].x - v.pos.x, A.path[A.pi].z - v.pos.z) < 8) A.pi++;
    // ...and skip ahead to a further point when the way there is clear for the whole width of the car
    if (Math.abs(v.speed) > 8) { const look = Math.abs(v.speed) * 0.7; let j = A.pi; while (j < A.path.length - 1 && Math.hypot(A.path[j + 1].x - v.pos.x, A.path[j + 1].z - v.pos.z) < look && this.wideClear(v.pos.x, v.pos.z, A.path[j + 1].x, A.path[j + 1].z)) j++; A.pi = j; }
    let t = A.path[A.pi] || d;
    if (A.detour) { if (G.time > A.detour.t || Math.hypot(A.detour.x - v.pos.x, A.detour.z - v.pos.z) < 3) A.detour = null; else t = A.detour; }
    const want = Math.atan2(t.x - v.pos.x, t.z - v.pos.z); let diff = want - v.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    // stuck against something: back up with the wheel the other way
    if (A.revT > 0) { A.revT -= dt; return { thr: -0.8, steer: diff > 0 ? 1 : -1, hand: false }; }
    A.slowT = Math.abs(v.speed) < 1 && A.mode === 'convoy' ? (A.slowT || 0) + dt : 0;
    A.stuck = (Math.abs(v.speed) < 0.7 && A.t > 2 && G.time - (A.pplT || -9) > 0.6) ? (A.stuck || 0) + dt : 0;   // waiting for people to pass is not being stuck
    if (A.stuck > 1.6) {
      // stuck again in the same place: back up further, then go round by the side with more room
      const same = A.lastStuck && Math.hypot(A.lastStuck.x - v.pos.x, A.lastStuck.z - v.pos.z) < 12; A.stuckN = same ? (A.stuckN || 0) + 1 : 0; A.lastStuck = { x: v.pos.x, z: v.pos.z };
      A.stuck = 0; A.revT = 1.8 + Math.min(3, A.stuckN) * 0.9; A.path = null;
      if (A.stuckN >= 1) { const ph = G.physics, best = [-1, 1].map((k) => { const a = v.yaw + k * Math.PI / 2, dx = Math.sin(a), dz = Math.cos(a), h = ph.ray(v.pos.x, v.pos.y + 1, v.pos.z, dx, 0, dz, 25, v.box); return { k, room: h ? h.t : 25, dx, dz }; }).sort((p, q) => q.room - p.room)[0];
        const r = Math.min(14, best.room - 3), f = -4; A.detour = { x: v.pos.x + best.dx * r + Math.sin(v.yaw) * f, z: v.pos.z + best.dz * r + Math.cos(v.yaw) * f, t: G.time + A.revT + 6 }; }
      return hold;
    }
    const L = this.cur, conv = A.mode === 'convoy' && L && L !== v, lsp = conv ? Math.abs(L.kind === 'car' ? L.speed : Math.hypot(L.vel.x, L.vel.z)) : 0;
    // in convoy: keep pace with you (a little faster while catching up), never ram you
    const vmax = conv ? Math.min(v.D.vmax, lsp + 6 + Math.max(0, dist - d.stop) * 0.5) : A.mode === 'convoy' ? Math.min(v.D.vmax * 0.85, dist > 40 ? 30 : 20) : Math.min(v.D.vmax * 0.6, 20), turn = Math.min(1, Math.abs(diff) / 1.1);
    const inBase = Math.abs(v.pos.x) < 150 && v.pos.z > -130 && v.pos.z < 135;   // slow among the tents and towers
    let spT = Math.min(inBase ? (conv ? 20 : 10) : 99, vmax) * (1 - turn * (conv && dist > 30 ? 0.55 : 0.75)); spT = Math.min(spT, (dist - d.stop) * 0.5 + 3 + lsp);
    if (conv) { const F = A.lead && !A.lead.dead ? A.lead : L, gap = Math.hypot(F.pos.x - v.pos.x, F.pos.z - v.pos.z) - (F.D?.L || 5) - 3; spT = Math.min(spT, Math.max(0, gap - 4) * 0.8 + lsp * 0.9); if (gap < 9) A.pplT = G.time; }   // held behind the car ahead: not stuck
    // people in the way (you on foot, the team getting out, anyone): slow down, and stop dead short of them
    { const fx = Math.sin(v.yaw), fz = Math.cos(v.yaw), hl = (v.D.L || 4.5) / 2, hw = (v.D.W || 2) / 2 + 0.9, reach = hl + 3 + Math.max(0, v.speed) * 1.1;
      const near = (x, z) => { const dx = x - v.pos.x, dz = z - v.pos.z, f = dx * fx + dz * fz, l = Math.abs(dx * fz - dz * fx); return f > 0 && f < reach && l < hw ? f - hl : null; };
      let free = 1e9; const P = G.player;
      if (!P.vehicle && !P.dead) { const f = near(P.pos.x, P.pos.z); if (f != null) free = Math.min(free, f); }
      for (const h of G.actors) { if (h.dead || h.seat || Math.abs(h.pos.x - v.pos.x) > 30 || Math.abs(h.pos.z - v.pos.z) > 30) continue; const f = near(h.pos.x, h.pos.z); if (f == null) continue; free = Math.min(free, f);
        // one of ours standing in the way of a car that wants to go: he steps aside
        const a = h.agent; if (a && a.team === 'blue' && !a.board && !a.script && !a.medicFor && f < 14 && G.time > (a.asideT || 0)) { a.asideT = G.time + 3; const sd = (h.pos.x - v.pos.x) * Math.cos(v.yaw) - (h.pos.z - v.pos.z) * Math.sin(v.yaw) >= 0 ? 1 : -1; a.goTo(h.pos.x + Math.cos(v.yaw) * sd * 4.5, h.pos.z - Math.sin(v.yaw) * sd * 4.5, 3.2); a.settled = null; } }
      if (free < 1e9) { spT = Math.min(spT, Math.max(0, free - 2.5) * 0.9); if (spT < 1) A.pplT = G.time; } }
    const sp = v.speed, thr = spT < 0.3 && sp > 0.5 ? -1 : sp < spT - 0.5 ? clamp((spT - sp) / (conv ? 2.5 : 4), conv ? 0.4 : 0.25, 1) : sp > spT + 2 ? -0.7 : 0.1;
    return { thr, steer: clamp(-diff * 2.0, -1, 1), hand: spT < 0.3 && Math.abs(sp) < 1 };
  }
  // the straight line from a to b is free for a car's width (centre and both sides)
  wideClear(ax, az, bx, bz, w = 2.4) {
    const nav = this.G.nav.cars || this.G.nav, d = Math.hypot(bx - ax, bz - az) || 1, ox = -(bz - az) / d * w, oz = (bx - ax) / d * w;
    return nav.line(ax, az, bx, bz) && nav.line(ax + ox, az + oz, bx + ox, bz + oz) && nav.line(ax - ox, az - oz, bx - ox, bz - oz);
  }
  // a helicopter flown by a teammate: it flies in formation with your aircraft (behind and to one side, at your
  // height, never low over the ground), and when you land - or get out - it lands close by and they jump out
  heliAI(v, dt) {
    const G = this.G, A = v.ai, P = G.player, ph = G.physics;
    if (!v.engineOn) v.start(); A.t += dt;
    const hold = { thr: 0, steer: 0, side: 0, up: 0, down: 0 };
    if (A.mode === 'convoy' && A.t < 30 && v.seats.some((x) => x.res)) return hold;   // the rest are still walking over and climbing in
    if (A.mode !== 'convoy') { A.mode = 'convoy'; }
    const L = this.cur && this.cur !== v ? this.cur : null;
    if (A.slot == null) A.slot = this.list.filter((w) => w.kind === 'heli' && w.ai && w !== v).length;
    const sd = A.slot % 2 ? 1 : -1, back = 35 + Math.floor(A.slot / 2) * 28, lat = 32 * sd;
    const lx = L ? L.pos.x : P.pos.x, lz = L ? L.pos.z : P.pos.z, lyaw = L ? L.yaw : P.yaw + Math.PI;
    const fx = Math.sin(lyaw), fz = Math.cos(lyaw), rx = -fz, rz = fx;
    const lAlt = L ? L.pos.y - ph.groundAt(lx, lz, L.pos.y + 1) : 0;
    const leadAir = !!L && L.kind !== 'car' && lAlt > 4;
    let T;
    if (leadAir) { T = { x: lx - fx * back + rx * lat, z: lz - fz * back + rz * lat }; A.lz = null; }
    else { if (!A.lz || Math.hypot(A.lz.cx - lx, A.lz.cz - lz) > 40) { const s = this.landSpot(lx - fx * 25 + rx * lat, lz - fz * 25 + rz * lat, v); A.lz = { ...s, cx: lx, cz: lz }; } T = A.lz; }
    const dx = T.x - v.pos.x, dz = T.z - v.pos.z, dist = Math.hypot(dx, dz) || 1e-3;
    // far behind your aircraft and not in view: it catches up
    if (leadAir && dist > 900) { v.pos.set(T.x, L.pos.y, T.z); v.vel.copy(L.vel); v.yaw = L.yaw; return hold; }
    const gHere = ph.groundAt(v.pos.x, v.pos.z, v.pos.y + 1), alt = v.pos.y - gHere;
    let ahead = gHere; for (const k of [20, 45, 80]) { const t = Math.min(1, k / dist); ahead = Math.max(ahead, ph.heightAt(v.pos.x + dx * t, v.pos.z + dz * t)); }
    const lvx = leadAir ? L.vel.x : 0, lvz = leadAir ? L.vel.z : 0;
    let k = Math.min(60, dist * 0.35); if (!leadAir && dist < 60) k = Math.min(k, dist * 0.22 + 0.5);
    const vx = dx / dist * k + lvx, vz = dz / dist * k + lvz;
    const ex = vx - v.vel.x, ez = vz - v.vel.z, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
    const thr = clamp((ex * sy + ez * cy) / 7, -1, 1), side = clamp((ex * -cy + ez * sy) / 7, -1, 1);
    const sp = Math.hypot(vx, vz), want = sp > 8 ? Math.atan2(vx, vz) : (leadAir ? lyaw : Math.atan2(lx - v.pos.x, lz - v.pos.z));
    let diff = want - v.yaw; diff = Math.atan2(Math.sin(diff), Math.cos(diff));
    // height: yours in the air (never under 30 m over the ground ahead); landing: down slowly once over the spot
    let yT;
    if (leadAir) yT = Math.max(L.pos.y + (sd > 0 ? 5 : -3), ahead + 30);
    else if (dist > 45) yT = Math.max(v.pos.y, ahead + 30);
    else yT = ph.groundAt(T.x, T.z, 1e9) - 2;
    let col = clamp((yT - v.pos.y) * 0.25, -1, 1);
    if (!leadAir && dist <= 45) { if (Math.hypot(v.vel.x, v.vel.z) > 7 && alt < 20) col = Math.max(col, 0); col = Math.max(col, alt < 10 ? -0.3 : -0.7); }
    // down: on foot, you - they get out and come with you
    if (!leadAir && !this.cur && v.landed && dist < 25) {
      v.ai = null; v.stop(); const out = v.seats.filter((x) => x.occ && x.occ !== 'player').map((x) => x.occ);
      for (const a of out) this.unseat(a); if (out[0]) G.radio.say(out[0].who, 'נחתנו, יורדים אליך.', { local: true }); return hold;
    }
    if (!leadAir && v.landed && dist < 25) return hold;   // landed beside your aircraft: waits on the ground
    return { thr, steer: clamp(-diff * 1.6, -1, 1), side, up: Math.max(0, col), down: Math.max(0, -col) };
  }
  // flat open ground for a helicopter near (x, z): no buildings or walls within the rotor, no slope
  landSpot(x, z, v) {
    const G = this.G, nav = G.nav.cars || G.nav, ph = G.physics;
    const ok = (px, pz) => { for (const [a, b] of [[0, 0], [8, 0], [-8, 0], [0, 8], [0, -8], [6, 6], [-6, -6], [6, -6], [-6, 6]]) if (!nav.freeAt(px + a, pz + b)) return false;
      const h0 = ph.groundAt(px, pz, 1e9); for (const [a, b] of [[7, 0], [-7, 0], [0, 7], [0, -7]]) if (Math.abs(ph.groundAt(px + a, pz + b, 1e9) - h0) > 1.2) return false;
      return !this.list.some((w) => w !== v && w.kind === 'heli' && Math.hypot(w.pos.x - px, w.pos.z - pz) < 20); };
    for (let r = 0; r < 120; r += 8) for (let i = 0; i < Math.max(1, Math.round(r / 4)); i++) { const a = i / Math.max(1, Math.round(r / 4)) * Math.PI * 2, px = x + Math.sin(a) * r, pz = z + Math.cos(a) * r; if (ok(px, pz)) return { x: px, z: pz }; }
    return { x, z };
  }
  // on foot: is a door close? show the prompt, F gets in
  nearby() {
    const G = this.G, P = G.player, hud = G.hud;
    let best = null, bd = 1e9;
    for (const v of this.list) {
      if (v.dead || (v.seats[0].occ && !(v.ai && v.kind === 'car'))) continue;
      if (v.ai && Math.abs(v.speed) > 2) continue;
      const dc = v.pos.distanceTo(P.pos); if (dc > 12) continue;
      for (let i = 0; i < v.doors.length; i++) { const e = v.entryWorld(i, _v), d = Math.hypot(e.x - P.pos.x, e.z - P.pos.z); if (d < bd) { bd = d; best = v; } }
      if (dc < (v.kind === 'car' ? 3.2 : 4.5) && dc < bd) { bd = Math.min(bd, dc); best = v; }
    }
    const reach = best && bd < 2.4;
    const verb = !best ? '' : best.kind === 'car' ? 'נהג ב' : 'הטס את ה';
    const pass = best?.ai ? best.seats.findIndex((s) => !s.occ && !s.driver) : 0;
    const txt = reach && pass >= 0 ? (best.ai ? `<b>F</b> עלה ל${best.name} — ${best.ai.driver.M.short} נוהג` : `<b>F</b> ${best.kind === 'car' ? 'היכנס ו' + verb : verb}${best.name}`) : '';
    const busy = hud._want && hud.setFrame === G.frameNo && hud.owner !== 'veh';   // the mission is asking for something here
    if (txt && !busy) { hud.prompt(txt, 'veh'); this.prompted = txt; }
    else if (this.prompted) { if (hud.owner === 'veh') hud.prompt(''); this.prompted = null; }
    if (reach && this.prompted && G.input.hit('KeyF')) { G.input.pressed.delete('KeyF'); this.enter(best, best.ai ? pass : 0); }
  }
  // ---------------------------------------------------------------- getting in
  enter(v, si = 0) {
    const G = this.G, P = G.player, cam = G.camera;
    if (v.dead || this.cur) return;
    const seat = v.seats[si]; if (!seat || (seat.occ && seat.occ !== 'player')) return;
    if (seat.res) { seat.res.board = null; seat.res = null; }
    seat.occ = 'player'; this.pSeat = si;
    this.cur = v; this.state = 'entering'; this.t = 0; P.vehicle = v; P.ads = false;
    this.from = { p: cam.position.clone(), q: cam.quaternion.clone() };
    this.camMode = this.camPref?.[v.kind] || 'cockpit'; this.look = { y: 0, p: 0, idle: 0 }; this.vz = this.camMode === 'cockpit' ? 0.45 : Math.max(0.6, this.vzPref?.[v.kind] || 1);
    v.openDoor(seat.door, 0.95);
    G.hud.prompt(''); this.prompted = null;
    if (si) G.hud.toast(v.name, `${v.ai?.driver?.M.short || 'הצוות'} נוהג · ${G.input.touch ? '<b>יציאה</b>' : 'F'} לעצור ולרדת`, 3); else G.hud.toast(v.name, (G.input.touch ? { car: 'המקל: גז, בלם והגה', heli: 'למעלה / למטה · המקל: קדימה וסיבוב', plane: 'מצערת+ עד 120 קמ״ש, ואז המקל למעלה' } : { car: 'W/S גז ובלם · A/D הגה', heli: 'Space עולה · C יורד · W/S קדימה ואחורה', plane: 'Space מצערת עד 120 קמ״ש, ואז W להמריא' })[v.kind], 3);
    this.ensureBody();
    // the team gets in with you
    this.later = G.time + 1.2;
  }
  ensureBody() {
    if (this.body || this.bodyP) return;
    const G = this.G; this.bodyP = true;
    const h = new Human(G, { body: 'Military_Male_01', team: 'blue', hp: 100 });
    h.load().then(() => { this.body = h; h.setVisible(false); h.setSeat(new THREE.Quaternion()); }).catch(() => {});
  }
  inside(dt) {
    const G = this.G, v = this.cur, I = G.input, cam = G.camera, P = G.player;
    this.t += dt;
    // keep you where the vehicle is (the team follows you, enemies see you there)
    v.seats[this.pSeat || 0].obj.getWorldPosition(_v); P.pos.set(_v.x, _v.y - 1.0, _v.z); P.vel.set(0, 0, 0); P.hSpeed = v.hspeed;
    const fHit = I.hit('KeyF'); I.pressed.delete('KeyF');   // F belongs to the vehicle while you are in one
    if (this.state === 'entering' && this.t > 0.9) { this.state = 'in'; if (!this.pSeat) v.start(); }
    if (this.state === 'in') {
      if (fHit) this.tryExit();
      if (this.wantOut && this.canExit(v)) { this.wantOut = false; this.tryExit(); }
      if (I.hit('KeyV')) this.toggleCam();
      if (I.hit('Equal') || I.hit('NumpadAdd')) this.setCamZoom(this.camZoom * 1.4); if (I.hit('Minus') || I.hit('NumpadSubtract')) this.setCamZoom(this.camZoom / 1.4);
      if (I.hit('KeyH')) G.audio.horn?.(v.pos.x, v.pos.y + 1, v.pos.z, v.type);
      if (I.hit('KeyL') && v.D.siren) this.toggleSiren();
      if (G.time > (this.later || 0)) { this.later = G.time + 1; this.boardTeam(); }
      if (v.kind !== 'car' && v.onGround === false && v.landed === false) this.flewOnce = true;
    }
    if (this.state === 'exiting' && this.t > 0.8) { this.finishExit(); return; }
    // cockpit / chase camera, with free look (mouse or drag), easing back ahead when you stop looking around
    const sens = (G.settings.sens || 1) * 0.0022;
    if (I.mx || I.my) this.look.idle = 0; else this.look.idle += dt;
    // all the way round: 360 degrees, behind you too (it only drifts back ahead after a long while of not looking, at speed)
    this.look.y -= I.mx * sens; this.look.y = Math.atan2(Math.sin(this.look.y), Math.cos(this.look.y)); this.look.p = clamp(this.look.p - I.my * sens, -1.3, 1.2);
    if (this.look.idle > 7 && v.hspeed > 6) { this.look.y = damp(this.look.y, 0, 0.8, dt); this.look.p = damp(this.look.p, this.camMode === 'chase' ? -0.15 : 0, 0.8, dt); }
    this.placeCamera(dt);
    if (this.body) this.body.setVisible(this.camMode === 'chase' && this.state === 'in');
    if (G.time > (this.dashT || 0) && this.camMode === 'cockpit') { this.dashT = G.time + 1 / 12; v.drawDash(); }
  }
  placeCamera(dt) {
    const G = this.G, v = this.cur, cam = G.camera;
    const want = this.camPose(v, dt);
    if (this.state === 'entering' || this.state === 'exiting') {
      const k = clamp(this.t / 0.85, 0, 1), e = k * k * (3 - 2 * k);
      const A = this.state === 'entering' ? this.from : want, B = this.state === 'entering' ? want : this.to;
      cam.position.lerpVectors(A.p, B.p, e); cam.quaternion.slerpQuaternions(A.q, B.q, e);
    } else { cam.position.copy(want.p); cam.quaternion.copy(want.q); }
    const fov = (G.settings.fov || 72) / Math.max(1, G.player.zoomMul || 1); cam.fov = damp(cam.fov, this.camMode === 'chase' ? fov + 4 + Math.min(10, v.hspeed * 0.12) : fov, 4, dt); cam.updateProjectionMatrix();
  }
  camPose(v) {
    const p = new THREE.Vector3(), q = new THREE.Quaternion();
    if (this.camMode === 'cockpit') {
      if (this.pSeat) { const so = v.seats[this.pSeat].obj.position, d0 = v.seats[0].obj.position; _w.set(v.eye.x + so.x - d0.x, v.eye.y + so.y - d0.y, v.eye.z + so.z - d0.z); v.toWorld(_w, p); } else v.toWorld(v.eye, p);
      v.body.getWorldQuaternion(q); q.multiply(_q2.setFromAxisAngle(UP, Math.PI)); _e.set(this.look.p, this.look.y, 0, 'YXZ'); q.multiply(_q.setFromEuler(_e));
    } else {
      const vz = Math.max(0.55, this.vz || 1), [d0, h] = v.D.cam, dist = d0 * vz, yaw = v.yaw + Math.PI + this.look.y, pt = clamp(-0.12 - Math.max(0, vz - 1) * 0.32 + this.look.p * 0.8, -1.2, 0.8);
      const tgt = _w.copy(v.pos).setY(v.pos.y + h * 0.6);
      p.set(tgt.x + Math.sin(yaw) * dist * Math.cos(pt), tgt.y + h * 0.5 - Math.sin(pt) * dist, tgt.z + Math.cos(yaw) * dist * Math.cos(pt));
      const g = this.G.physics.heightAt(p.x, p.z) + 0.8; if (p.y < g) p.y = g;
      if (this.chaseP) { this.chaseP.lerp(p, 1 - Math.exp(-12 * (this.G.dt || 0.016))); p.copy(this.chaseP); } else this.chaseP = p.clone();
      const m = new THREE.Matrix4().lookAt(p, tgt, UP); q.setFromRotationMatrix(m);
    }
    return { p, q };
  }
  // pinch / + - inside: closer goes into the cockpit, further pulls the outside camera back and up over the vehicle
  get camZoom() { return 1 / (this.vz || 1); }
  setCamZoom(z) {
    const v = this.cur; if (!v) return;
    this.vz = clamp(1 / z, 0.35, 2.6); const m = this.vz < 0.55 ? 'cockpit' : 'chase';
    if (m !== this.camMode) { this.camMode = m; this.chaseP = null; this.G.audio.ui?.('toggle'); }
    (this.camPref ||= {})[v.kind] = m; if (m === 'chase') (this.vzPref ||= {})[v.kind] = this.vz;
    this.G.hud.zoom?.(m === 'cockpit' ? 1 : 0.5, m === 'cockpit' ? 'תא נהג' : 'מבחוץ ×' + this.vz.toFixed(1));
  }
  toggleCam() { this.camMode = this.camMode === 'cockpit' ? 'chase' : 'cockpit'; this.vz = this.camMode === 'cockpit' ? 0.45 : 1; this.chaseP = null; (this.camPref ||= {})[this.cur.kind] = this.camMode; this.G.audio.ui?.('toggle'); }
  toggleSiren() {
    const v = this.cur; if (!v?.D.siren) return; v.siren = !v.siren;
    if (v.siren && !v.sirenSnd) v.sirenSnd = this.G.audio.siren?.() || null;
    this.G.audio.ui?.('toggle');
  }
  // ---------------------------------------------------------------- getting out
  canExit(v) { return v.kind === 'car' ? Math.abs(v.speed) < 3 : v.landed; }
  tryExit() {
    const G = this.G, v = this.cur;
    if (this.pSeat && !this.canExit(v)) { this.wantOut = true; if (v.ai) v.ai.stopReq = true; G.hud.toast('עוצרים...', `${v.ai?.driver?.M.short || 'הנהג'} עוצר בצד`, 1.5); return; }
    if (!this.canExit(v)) { G.hud.toast(v.kind === 'car' ? 'האט כדי לצאת' : 'נחת כדי לצאת', v.kind === 'car' ? 'עצור את הרכב קודם' : 'הנמך עד הקרקע ועצור', 1.8); G.audio.ui?.('error'); return; }
    const seat = v.seats[this.pSeat || 0];
    // a free spot beside a door (or behind)
    const ph = G.physics, P = G.player; let spot = null;
    for (const i of [seat.door, ...v.doors.keys()]) { const e = v.entryWorld(i, new THREE.Vector3()), r = ph.resolve(e.x, e.z, e.y, 1.7, 0.35, v.box); if (!r.hit) { spot = e; this.exitDoor = i; break; } }
    if (!spot) { spot = v.pos.clone().addScaledVector(v.fwd.clone().setY(0).normalize(), -(v.D.L || 8) / 2 - 1.5); spot.y = ph.groundAt(spot.x, spot.z, spot.y + 2); this.exitDoor = seat.door; }
    this.exitSpot = spot; this.state = 'exiting'; this.t = 0;
    v.openDoor(this.exitDoor, 1.1);
    const yaw = v.yaw + Math.PI; _e.set(0, yaw, 0, 'YXZ');
    this.to = { p: spot.clone().setY(spot.y + 1.64), q: new THREE.Quaternion().setFromEuler(_e) };
    if (this.camMode === 'chase') this.to.p.copy(spot).setY(spot.y + 1.64);
    if (v.kind === 'car') v.stop();
    v.ai = null;
  }
  finishExit() {
    const G = this.G, v = this.cur, P = G.player, s = this.exitSpot;
    P.vehicle = null; P.pos.copy(s); P.vel.set(0, 0, 0); P.yaw = v.yaw + Math.PI; P.pitch = 0; P.stance = 0;
    for (const st of v.seats) if (st.occ === 'player') st.occ = null;
    if (v.kind !== 'car') v.stop(); v.ai = null; this.pSeat = 0; this.wantOut = false;
    this.cur = null; this.state = null; this.body?.setVisible(false);
    G.vm.equip(P.cur);
    // the team gets out with you
    const out = v.seats.filter((x) => x.occ && x.occ !== 'player').map((x) => x.occ);
    for (const a of out) this.unseat(a);
    for (const a of G.mission?.team || []) if (a.board?.v === v) { a.board.seat.res = null; a.board = null; }
    if (out.length) { const a = out[0]; G.radio.say(a.who, pick(SAY.out), { local: true }); }
  }
  // out at once (mission restart, death, explosion)
  forceOut(silent) {
    const G = this.G, v = this.cur, P = G.player;
    for (const w of this.list) { for (const s of w.seats) { if (s.occ && s.occ !== 'player') this.unseat(s.occ, true); if (s.res) { s.res.board = null; s.res = null; } } if (w.ai) { w.ai = null; w.stop(); } }
    if (!v) return;
    const ps = v.seats[this.pSeat || 0]; for (const st of v.seats) if (st.occ === 'player') st.occ = null;
    if (!silent) { const e = v.entryWorld(ps.door, new THREE.Vector3()); P.pos.copy(e); }
    P.vehicle = null; this.cur = null; this.state = null; v.stop(); v.ai = null; this.pSeat = 0; this.wantOut = false; this.body?.setVisible(false);
  }
  edgeWarn() { if (this.cur && this.G.time > (this.edgeT || 0)) { this.edgeT = this.G.time + 6; this.G.hud.toast('קצה אזור הפעילות', 'פנה חזרה', 2.5); } }
  // ---------------------------------------------------------------- the team
  // teammates who follow you get into the free seats; they walk to their door and climb in
  // a car with our soldiers in it and nobody at the wheel (the driver never made it): one of them moves over and drives
  fixDriverless() {
    for (const w of this.list) {
      if (w.dead || w.ai || w === this.cur || w.kind === 'plane') continue;
      const d0 = w.seats[0]; if (d0.occ || (d0.res && !d0.res.dead && d0.res.board?.v === w)) continue;
      const riders = w.seats.filter((st) => st.occ && st.occ !== 'player' && st.occ.M); if (!riders.length) continue;
      const a = riders[0].occ; riders[0].occ = null; d0.res = null; this.seatIn(a, w, d0);
      w.ai = { driver: a, mode: 'convoy', t: 6, cIdx: (this.cIdx = (this.cIdx || 0) + 1) }; w.start();
    }
  }
  boardTeam() {
    const G = this.G, v = this.cur, M = G.mission; if (!v || !M || G.leader) return;
    // a seat held for someone who is dead, already sitting elsewhere or no longer coming: free it (an empty seat nobody can take)
    for (const w of this.list) for (const st of w.seats) { const a = st.res; if (a && (a.dead || a.seatedIn || a.board?.v !== w || a.board?.seat !== st)) st.res = null; }
    // driving off: whoever is still far from the door gives his seat back and takes a car of his own behind you
    if (Math.abs(v.speed ?? 0) > 4) for (const st of v.seats) if (st.res && !st.occ && st.res.pos.distanceTo(v.pos) > 30) { const a = st.res; st.res = null; if (a.board?.v === v) a.board = null; }
    // the nearest get in first (never a far one taking the seat of the man standing at the door)
    const cand = M.team.filter((a) => !a.dead && !a.offTeam && !a.roam && !a.script && !a.seatedIn && !a.board && a.order === 'follow' && a.pos.distanceTo(v.pos) < 120)
      .sort((p, q) => p.pos.distanceTo(v.pos) - q.pos.distanceTo(v.pos));
    for (const a of cand) {
      if (Math.abs(v.speed ?? 0) > 4 && a.pos.distanceTo(v.pos) > 30) { this.convoy(v); break; }
      const seat = v.seats.find((s) => !s.occ && !s.res && !s.driver); if (!seat) { this.convoy(v); break; }
      seat.res = a; a.board = { v, seat }; a.stop();
      if (!this.saidBoard || G.time - this.saidBoard > 8) { this.saidBoard = G.time; G.radio.say(a.who, pick(SAY.board), { local: a.pos.distanceTo(G.player.pos) < 15 }); }
    }
  }
  // no room left in your vehicle: the rest take a car of their own and drive behind you
  convoy(lead) {
    const G = this.G, M = G.mission;
    let left = M.team.filter((a) => !a.dead && !a.offTeam && !a.roam && !a.script && !a.seatedIn && !a.board && a.order === 'follow' && a.pos.distanceTo(lead.pos) < 220);
    if (!left.length) return;
    const kind = lead.kind === 'heli' || lead.kind === 'plane' ? 'heli' : 'car';   // in the air: the others take the helicopters and fly with you
    // everyone at once: as many cars as it takes, each with a driver and a full load
    let made = 0;
    // first the empty seats of the convoy cars still waiting to leave
    for (const w of this.list) {
      if (!left.length) break;
      if (w.dead || w === lead || w.kind !== kind || w.ai?.mode !== 'convoy' || Math.abs(w.speed || 0) > 2 || w.pos.distanceTo(left[0].pos) > 120) continue;
      for (const st of w.seats) { if (st.occ || st.res || st.driver || !left.length) continue; const a = left.reduce((b, x) => (x.pos.distanceTo(w.pos) < b.pos.distanceTo(w.pos) ? x : b)); st.res = a; a.board = { v: w, seat: st, convoy: true }; a.stop(); left = left.filter((x) => x !== a); }
    }
    while (left.length) {
      const c = left[0].pos, cost = (w) => w.pos.distanceTo(c) * (w.type === 'mrap' ? 1.3 : 1) - w.seats.length * 4;
      const cars = this.list.filter((w) => w.kind === kind && w !== lead && !w.dead && !w.ai && !w.seats.some((st) => st.occ || st.res) && w.pos.distanceTo(c) < (kind === 'heli' ? 250 : 160));
      if (!cars.length) { if (!made && G.time - (this.noCarT || -99) > 20) { this.noCarT = G.time; G.radio.say(left[0].who, 'אין מקום לכולנו ואין רכב פנוי. נחכה לך פה.', { local: true }); } return; }
      const w = cars.reduce((b, x) => (cost(x) < cost(b) ? x : b)), drv = left.reduce((b, x) => (x.pos.distanceTo(w.pos) < b.pos.distanceTo(w.pos) ? x : b));
      w.seats[0].res = drv; drv.board = { v: w, seat: w.seats[0], drive: true, convoy: true }; drv.stop();
      const took = [drv];
      for (const a of [...left].sort((p, q) => p.pos.distanceTo(w.pos) - q.pos.distanceTo(w.pos))) { if (a === drv) continue; const st = w.seats.find((x) => !x.occ && !x.res && !x.driver); if (!st) break; st.res = a; a.board = { v: w, seat: st, convoy: true }; a.stop(); took.push(a); }
      left = left.filter((a) => !took.includes(a)); made++;
    }
    const L0 = M.team.find((a) => a.board?.convoy && a.board.drive);
    if (L0 && G.time - (this.convoySaid || -99) > 15) { this.convoySaid = G.time; G.radio.say(L0.who, (lead.seats.some((st) => !st.occ && !st.res && !st.driver) ? '' : 'אין מקום אצלך — ') + (kind === 'heli' ? 'עולים למסוקים וטסים אחריך.' : made > 1 ? `לוקחים ${made} רכבים ונוסעים אחריך.` : 'לוקחים רכב ונוסעים אחריך.'), { local: L0.pos.distanceTo(G.player.pos) < 25 }); }
  }
  // called from a teammate's think() while boarding
  boardStep(a) {
    const G = this.G, B = a.board, v = B.v;
    if (v.dead || (v !== this.cur && !B.drive && !B.convoy) || a.dead || (B.seat.occ && B.seat.occ !== a)) { B.seat.res = null; a.board = null; return; }
    const e = v.entryWorld(B.seat.door, _v), d = Math.hypot(e.x - a.pos.x, e.z - a.pos.z);
    if (d > 90) { B.seat.res = null; a.board = null; return; }
    // the door is on the far side: walk round the nearer end of the vehicle first (never through it)
    const dx = a.pos.x - v.pos.x, dz = a.pos.z - v.pos.z, sy = Math.sin(v.yaw), cy = Math.cos(v.yaw);
    const lx = dx * cy - dz * sy, lz = dx * sy + dz * cy, ex = v.doors[B.seat.door]?.entry.x ?? 1, hw = (v.D.W || 2) / 2, hl = (v.D.L || 5) / 2;
    if (Math.sign(lx) !== Math.sign(ex) && Math.abs(lx) > 0.3 && v.kind !== 'heli') {
      // still alongside: to the corner on your own side; past the end: across to the door's side
      const cx = (Math.abs(lz) < hl + 0.4 ? Math.sign(lx) : Math.sign(ex)) * (hw + 1.0), cz = Math.sign(lz || 1) * (hl + 1.3);
      const wx = v.pos.x + cx * cy + cz * sy, wz = v.pos.z - cx * sy + cz * cy;
      a.goTo(wx, wz, 3.4);
    } else a.goTo(e.x, e.z, d > 6 ? 4.6 : 2.8);
    a.stance = 'stand';
    B.t = (B.t || 0) + (this.G.dt || 1 / 30); if (d < 3) B.near = (B.near || 0) + (this.G.dt || 1 / 30);
    if (d < 1.3 || (d < 2.6 && a.h.blocked) || B.near > 4 || (B.t > 20 && d < 12)) {
      const drive = B.drive; v.openDoor(B.seat.door, 0.8); this.seatIn(a, v, B.seat);
      if (drive && B.convoy) { v.ai = { driver: a, mode: 'convoy', t: 0, cIdx: (this.cIdx = (this.cIdx || 0) + 1) }; v.start(); return; }
      if (drive) { v.ai = { driver: a, mode: this.cur === v ? 'board' : 'pickup', t: 0 }; v.start(); G.radio.say(a.who, line(a.M, this.cur === v ? 'drive' : 'pickup'), { local: a.pos.distanceTo(G.player.pos) < 20 }); return; }
      const want = v.seats.filter((s) => s.res && s.occ !== s.res).length;
      if (!want) G.radio.say(a.who, pick(SAY.allIn[v.kind]), { local: true });
    }
  }
  seatIn(a, v, seat) {
    seat.occ = a; seat.res = null; a.board = null; a.seatedIn = v; a.seat = seat; a.stop();
    a.h.setSeat(new THREE.Quaternion()); v.seatHuman(a.h, seat);
  }
  unseat(a, quiet) {
    const v = a.seatedIn; if (!v) return;
    const seat = a.seat; if (seat) seat.occ = null;
    const ph = this.G.physics; let e = v.entryWorld(seat?.door ?? 0, new THREE.Vector3());
    for (let i = 0; i < 6; i++) { const r = ph.resolve(e.x, e.z, e.y, 1.7, 0.3, v.box); if (!r.hit) break; e.x += (Math.random() - 0.5) * 2; e.z += (Math.random() - 0.5) * 2; }
    a.h.setSeat(null); a.h.pos.set(e.x, ph.groundAt(e.x, e.z, e.y + 1), e.z); a.h.vel.set(0, 0, 0); a.h.root.position.copy(a.h.pos);
    a.seatedIn = null; a.seat = null; a.order = a.order || 'follow';
    if (!quiet) v.openDoor(seat?.door ?? 0, 0.7);
  }
  teamSay(kind) {
    const G = this.G, v = this.cur; if (!v || G.time - (this.sayT || 0) < 6) return;
    const a = v.seats.find((s) => s.occ && s.occ !== 'player')?.occ; if (!a) return;
    this.sayT = G.time; G.radio.say(a.who, pick(SAY[kind]), { local: true });
  }
  // grenades / explosions near vehicles
  blast(p, r, big = 1) { for (const v of this.list) { const d = v.pos.distanceTo(p); if (d < r + 2) v.damage(120 * big * (1 - d / (r + 2))); } }
  // HUD numbers for the vehicle panel
  readout() {
    const v = this.cur; if (!v) return null;
    if (v.kind === 'car' && this.pSeat) { const A = v.ai, d = A && this.aiDest(v); return { speed: Math.round(Math.abs(v.speed) * KMH), sub: A ? `${A.driver.M.short} נוהג · ${A.mode === 'board' ? 'מחכה שכולם יעלו' : A.mode === 'arrived' ? 'הגענו' : A.mode === 'wait' ? 'אין יעד — סמן נקודה' : d ? 'ליעד: ' + Math.round(Math.hypot(d.x - v.pos.x, d.z - v.pos.z)) + ' מ׳' : ''}` : 'נוסע', hull: v.hull / v.D.hull, pass: true }; }
    if (v.kind === 'car') return { speed: Math.round(Math.abs(v.speed) * KMH), sub: `הילוך ${v.gear}`, hull: v.hull / v.D.hull };
    if (v.kind === 'heli') return { speed: Math.round(Math.hypot(v.vel.x, v.vel.z) * KMH), sub: `גובה ${Math.round(v.alt || 0)} מ׳ · ${v.vs > 0.5 ? '▲' : v.vs < -0.5 ? '▼' : '■'} ${Math.abs(v.vs || 0).toFixed(1)} מ׳/ש · רוטור ${Math.round(v.rotor * 100)}%`, hull: v.hull / v.D.hull };
    return { speed: Math.round(v.speed * KMH), sub: `גובה ${Math.round(v.alt || 0)} מ׳ · מצערת ${Math.round(v.throttle * 100)}%${v.stall ? ' · ⚠ הזדקרות' : ''}`, hull: v.hull / v.D.hull };
  }
}
