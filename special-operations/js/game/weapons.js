// Weapons: stats + detailed procedural models (receiver, rails, optics, magazine, stock...). The same model is used in
// first person (high detail) and in the hands of the AI soldiers (lower detail). Barrel along -Z, origin at the grip.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { TEX } from '../world/textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export const WEAPONS = {
  carbine: { name: 'M4 קרבין', short: 'CARBINE', type: 'rifle', mag: 30, reserve: 210, rpm: 800, dmg: 34, spread: 0.008, aimSpread: 0.0008, recoil: 0.018, vel: 880, modes: ['AUTO', 'SEMI'], reload: 2.3, optic: 'reddot', range: 400, sound: 'rifle' },
  tavor: { name: 'X95 תבור', short: 'BULLPUP', type: 'rifle', mag: 30, reserve: 210, rpm: 850, dmg: 33, spread: 0.008, aimSpread: 0.0009, recoil: 0.016, vel: 870, modes: ['AUTO', 'SEMI'], reload: 2.1, optic: 'reddot', range: 380, sound: 'rifle', unlock: 1 },
  dmr: { name: 'SR-25 רובה סער', short: 'DMR', type: 'dmr', mag: 20, reserve: 100, rpm: 300, dmg: 60, spread: 0.01, aimSpread: 0.0004, recoil: 0.03, vel: 900, modes: ['SEMI'], reload: 2.6, optic: 'acog', range: 700, sound: 'dmr', unlock: 2 },
  sniper: { name: 'M24 רובה צלפים', short: 'SNIPER', type: 'sniper', mag: 5, reserve: 40, rpm: 45, dmg: 150, spread: 0.03, aimSpread: 0.00005, recoil: 0.06, vel: 820, modes: ['BOLT'], reload: 3.2, optic: 'scope', zoom: [6, 12], range: 1200, sound: 'sniper', bolt: 1.1 },
  pistol: { name: 'גלוק 17', short: 'PISTOL', type: 'pistol', mag: 17, reserve: 68, rpm: 400, dmg: 26, spread: 0.012, aimSpread: 0.002, recoil: 0.03, vel: 375, modes: ['SEMI'], reload: 1.6, optic: 'iron', range: 60, sound: 'pistol' },
};

const _mats = {};
function mats() {
  if (_mats.metal) return _mats;
  const G = TEX.gunMetal(), Pm = TEX.polymer(), F = TEX.fde();
  _mats.metal = new THREE.MeshStandardMaterial({ map: G.map, normalMap: G.normalMap, roughnessMap: G.roughnessMap, metalness: 0.85, roughness: 1, color: 0xffffff });
  _mats.poly = new THREE.MeshStandardMaterial({ map: Pm.map, normalMap: Pm.normalMap, roughness: 0.75, metalness: 0.05 });
  _mats.fde = new THREE.MeshStandardMaterial({ map: F.map, normalMap: F.normalMap, roughness: 0.8, metalness: 0.05 });
  _mats.dark = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5, metalness: 0.6 });
  _mats.lens = new THREE.MeshStandardMaterial({ color: 0x1b2a3a, roughness: 0.05, metalness: 1, envMapIntensity: 2 });
  _mats.dot = new THREE.MeshBasicMaterial({ color: 0xff3a1a, toneMapped: false });
  _mats.darkDS = new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.5, metalness: 0.6, side: THREE.DoubleSide });
  _mats.glassRD = new THREE.MeshStandardMaterial({ color: 0x9fd0ff, roughness: 0.02, metalness: 0.3, transparent: true, opacity: 0.12, depthWrite: false });
  _mats.brass = new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 1, roughness: 0.3 });
  _mats.wood = new THREE.MeshStandardMaterial({ color: 0x5a3c22, roughness: 0.55 });
  _mats.green = new THREE.MeshStandardMaterial({ color: 0x3f4433, roughness: 0.7, metalness: 0.2 });
  return _mats;
}
const rb = (w, h, d, r) => new RoundedBoxGeometry(w, h, d, 2, Math.min(r, w / 2 - 1e-4, h / 2 - 1e-4, d / 2 - 1e-4));
function cyl(r1, r2, len, seg = 16) { const g = new THREE.CylinderGeometry(r1, r2, len, seg); g.rotateX(Math.PI / 2); return g; }
function add(g, geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; }
function extrude(pts, depth, bevel = 0.002) {
  const s = new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(s, { depth, bevelEnabled: bevel > 0, bevelThickness: bevel, bevelSize: bevel, bevelSegments: 2, curveSegments: 6 });
  g.translate(0, 0, -depth / 2); g.rotateY(-Math.PI / 2); return g;   // profile (x, y): +x goes to the rear (+z)
}

// returns { group, muzzle (Object3D), grip (right hand), fore (left hand), sight (eye point when aiming), mag, bolt, ejector, optic }
// in the soldiers' hands: one mesh per material (a couple of draw calls instead of 25), built once per model and shared
const _lo = new Map();
export function buildWeapon(id, hi = true, opt = {}) {
  if (hi) return buildWeapon0(id, true, opt);
  const key = id + '|' + !!opt.fde + '|' + (opt.optic || '');
  let T = _lo.get(key);
  if (!T) {
    const src = buildWeapon0(id, false, opt), g = src.group; g.updateMatrixWorld(true);
    const by = new Map(), out = new THREE.Group();
    g.traverse((o) => { if (!o.isMesh) return; let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
      for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
      if (!geo.attributes.normal) geo.computeVertexNormals(); if (!geo.attributes.uv) geo.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array(geo.attributes.position.count * 2), 2));
      geo.morphAttributes = {}; const m = Array.isArray(o.material) ? o.material[0] : o.material; (by.get(m) || by.set(m, []).get(m)).push(geo); });
    for (const [m, list] of by) { const geo = mergeGeometries(list, false); if (!geo) continue; const me = new THREE.Mesh(geo, m); me.castShadow = true; me.receiveShadow = false; out.add(me); }
    for (const [k, v] of Object.entries(src)) if (v?.isObject3D && k !== 'group' && !v.isMesh) { const o = new THREE.Object3D(); o.name = k; o.position.copy(v.position); o.quaternion.copy(v.quaternion); out.add(o); }
    T = { group: out, W: src.W }; _lo.set(key, T);
  }
  const g = T.group.clone(), R = {};
  for (const c of g.children) if (!c.isMesh && c.name) R[c.name] = c;
  return { group: g, W: T.W, ...R };
}
function buildWeapon0(id, hi = true, opt = {}) {
  const M = mats(), g = new THREE.Group(), W = WEAPONS[id], R = {};
  const seg = hi ? 20 : 8;
  const point = (name, x, y, z) => { const o = new THREE.Object3D(); o.name = name; o.position.set(x, y, z); g.add(o); return (R[name] = o); };
  if (W.type === 'pistol') {
    add(g, rb(0.03, 0.034, 0.19, 0.004), M.metal, 0, 0.068, -0.06);                  // slide
    for (let i = 0; i < 6; i++) add(g, new THREE.BoxGeometry(0.031, 0.022, 0.002), M.dark, 0, 0.072, 0.02 - i * 0.006);   // serrations
    add(g, rb(0.028, 0.03, 0.15, 0.004), M.poly, 0, 0.04, -0.045);                   // frame
    add(g, extrude([[0.0, 0.035], [0.035, 0.035], [0.045, -0.07], [0.005, -0.075], [-0.01, 0.0]], 0.026, 0.003), M.poly, 0, 0, 0.0);   // grip
    add(g, cyl(0.006, 0.006, 0.02, 8), M.dark, 0, 0.068, -0.157);
    add(g, new THREE.BoxGeometry(0.004, 0.008, 0.006), M.dark, 0, 0.089, -0.145);  // front sight
    add(g, new THREE.BoxGeometry(0.022, 0.008, 0.006), M.dark, 0, 0.089, 0.025);   // rear sight
    add(g, new THREE.TorusGeometry(0.018, 0.003, 6, 12, Math.PI), M.poly, 0, 0.018, -0.03, 0, Math.PI / 2, Math.PI);   // trigger guard
    point('muzzle', 0, 0.068, -0.17); point('grip', 0, 0, 0.0); point('fore', 0.0, -0.01, -0.005); point('sight', 0, 0.092, 0.06); point('eject', 0.02, 0.07, -0.03);
    R.mag = add(g, rb(0.022, 0.08, 0.028, 0.003), M.poly, 0, -0.03, 0.015, -0.25);
  } else if (W.type === 'sniper') {
    // bolt-action precision rifle: stock with cheek rest, heavy barrel, big scope, bipod
    const stock = extrude([[0.0, 0.03], [0.28, 0.035], [0.36, 0.02], [0.36, -0.11], [0.3, -0.1], [0.12, -0.05], [0.05, -0.08], [0.0, -0.08], [-0.03, -0.01], [-0.42, -0.01], [-0.42, 0.03]], 0.05, 0.008);
    add(g, stock, M.green, 0, 0, 0.0);
    add(g, rb(0.045, 0.05, 0.26, 0.01), M.metal, 0, 0.05, -0.06);                   // receiver
    add(g, cyl(0.014, 0.011, 0.62, seg), M.metal, 0, 0.055, -0.5);                  // heavy barrel
    add(g, cyl(0.016, 0.016, 0.06, seg), M.dark, 0, 0.055, -0.83);                  // muzzle brake
    R.bolt = add(g, cyl(0.007, 0.007, 0.07, 8), M.metal, 0.03, 0.06, 0.02, 0, 0, 0); R.bolt.rotation.set(0, Math.PI / 2, 0);
    add(g, new THREE.SphereGeometry(0.011, 10, 8), M.metal, 0.065, 0.06, 0.02);
    add(g, rb(0.05, 0.03, 0.06, 0.01), M.green, 0, 0.075, 0.2);                       // cheek rest
    add(g, rb(0.055, 0.09, 0.02, 0.006), M.dark, 0, -0.03, 0.36);                     // butt pad
    // scope
    add(g, cyl(0.016, 0.016, 0.3, seg), M.dark, 0, 0.115, -0.07);
    add(g, cyl(0.024, 0.017, 0.07, seg), M.dark, 0, 0.115, -0.25);
    add(g, cyl(0.02, 0.016, 0.06, seg), M.dark, 0, 0.115, 0.1);
    add(g, cyl(0.019, 0.019, 0.044, seg), M.dark, 0, 0.115, -0.07); add(g, cyl(0.017, 0.017, 0.044, 12), M.dark, 0, 0.142, -0.07).rotation.set(0, 0, 0);
    add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.03, 12), M.dark, 0, 0.145, -0.07); add(g, new THREE.CylinderGeometry(0.014, 0.014, 0.03, 12), M.dark, 0.03, 0.115, -0.07, 0, 0, Math.PI / 2);
    add(g, new THREE.CircleGeometry(0.022, 20), M.lens, 0, 0.115, -0.286, 0, Math.PI, 0);
    for (const z of [-0.14, 0.02]) add(g, rb(0.02, 0.04, 0.02, 0.004), M.metal, 0, 0.085, z);
    // bipod (folded)
    for (const k of [-1, 1]) add(g, cyl(0.004, 0.004, 0.2, 6), M.metal, k * 0.012, -0.0, -0.48);
    add(g, extrude([[0, 0.0], [0.012, 0], [0.012, -0.012], [0.0, -0.02]], 0.016, 0.002), M.metal, 0, -0.03, 0.06);   // trigger guard (simple)
    R.mag = add(g, rb(0.03, 0.05, 0.07, 0.004), M.dark, 0, 0.0, -0.08);
    point('muzzle', 0, 0.055, -0.86); point('grip', 0, -0.02, 0.06); point('fore', 0, 0.0, -0.33); point('sight', 0, 0.115, 0.26); point('eject', 0.03, 0.065, -0.03);
  } else {
    // AR-pattern carbine / DMR
    const L = W.type === 'dmr' ? 1.25 : 1;
    add(g, extrude([[0.08, 0.035], [-0.09, 0.035], [-0.1, 0.0], [-0.08, -0.025], [0.08, -0.025]], 0.032, 0.003), M.metal, 0, 0.055, -0.0);   // upper receiver
    add(g, extrude([[0.07, 0.0], [-0.07, 0.0], [-0.075, -0.03], [-0.02, -0.035], [0.07, -0.03]], 0.03, 0.003), M.metal, 0, 0.03, 0.01);       // lower
    add(g, rb(0.022, 0.012, 0.21, 0.003), M.dark, 0, 0.098, -0.03);                   // top rail
    if (hi) for (let i = 0; i < 26; i++) add(g, new THREE.BoxGeometry(0.023, 0.004, 0.004), M.dark, 0, 0.105, 0.065 - i * 0.0082 * L * (0.78 + 0.22 / L));
    // handguard (free-float, M-LOK style, FDE) with slots
    const hgL = 0.33 * L;
    add(g, cyl(0.022, 0.022, hgL, hi ? 8 : 6), opt.fde === false ? M.poly : M.fde, 0, 0.068, -0.08 - hgL / 2).rotation.z = Math.PI / 8;
    if (hi) for (let i = 0; i < 5; i++) for (const k of [-1, 1]) add(g, rb(0.003, 0.008, 0.03, 0.001), M.dark, k * 0.021, 0.068, -0.12 - i * 0.055 * L);
    add(g, rb(0.022, 0.01, hgL, 0.002), M.dark, 0, 0.093, -0.08 - hgL / 2);
    add(g, cyl(0.008, 0.008, 0.2 * L, seg), M.metal, 0, 0.068, -0.08 - hgL - 0.1 * L);         // barrel
    add(g, cyl(0.011, 0.01, 0.055, seg), M.dark, 0, 0.068, -0.08 - hgL - 0.2 * L - 0.02);       // flash hider
    if (hi) for (let i = 0; i < 4; i++) add(g, new THREE.BoxGeometry(0.023, 0.004, 0.012), M.dark, 0, 0.068, -0.08 - hgL - 0.2 * L - 0.02 + (i - 1.5) * 0.012);
    // pistol grip
    add(g, extrude([[0.0, 0.0], [0.028, 0.0], [0.05, -0.1], [0.02, -0.105], [-0.012, -0.012]], 0.028, 0.004), M.poly, 0, 0.02, 0.06);
    add(g, new THREE.TorusGeometry(0.02, 0.003, 6, 12, Math.PI), M.metal, 0, 0.02, 0.03, 0, Math.PI / 2, Math.PI);   // trigger guard
    add(g, new THREE.BoxGeometry(0.004, 0.018, 0.006), M.dark, 0, 0.016, 0.03).rotation.x = 0.4;                      // trigger
    // buffer tube + stock
    add(g, cyl(0.014, 0.014, 0.17, seg), M.dark, 0, 0.055, 0.16);
    add(g, extrude([[0.0, 0.02], [0.17, 0.02], [0.2, 0.025], [0.2, -0.09], [0.16, -0.085], [0.05, -0.02], [0.0, -0.018]], 0.044, 0.006), opt.fde === false ? M.poly : M.fde, 0, 0.045, 0.14);
    // charging handle, ejection port cover, forward assist
    add(g, rb(0.03, 0.008, 0.02, 0.002), M.dark, 0, 0.09, 0.075);
    add(g, new THREE.BoxGeometry(0.002, 0.016, 0.045), M.dark, 0.017, 0.06, -0.01);
    add(g, cyl(0.006, 0.006, 0.02, 8), M.metal, 0.016, 0.072, 0.045);
    // magazine (curved)
    const magG = extrude([[0.0, 0.0], [-0.06, 0.0], [-0.085, -0.17], [-0.035, -0.18], [0.0, -0.02]], 0.024, 0.003);
    R.mag = add(g, magG, W.type === 'dmr' ? M.dark : M.poly, 0, 0.02, -0.014);
    add(g, rb(0.028, 0.04, 0.035, 0.003), M.metal, 0, 0.0, -0.045);                    // mag well
    // optic
    const optic = opt.optic || W.optic;
    if (optic === 'reddot') {
      add(g, rb(0.032, 0.012, 0.05, 0.003), M.dark, 0, 0.11, -0.015);
      const tube = new THREE.CylinderGeometry(0.019, 0.019, 0.06, seg, 1, true); tube.rotateX(Math.PI / 2);
      add(g, tube, M.darkDS, 0, 0.135, -0.015);
      add(g, new THREE.TorusGeometry(0.019, 0.0025, 6, seg), M.dark, 0, 0.135, 0.015); add(g, new THREE.TorusGeometry(0.019, 0.0025, 6, seg), M.dark, 0, 0.135, -0.045);
      add(g, new THREE.CircleGeometry(0.0175, 18), M.glassRD, 0, 0.135, -0.04, 0, 0, 0);
      R.dot = add(g, new THREE.CircleGeometry(0.00035, 8), M.dot, 0, 0.135, -0.0395, 0, 0, 0);
      add(g, new THREE.CylinderGeometry(0.008, 0.008, 0.012, 10), M.dark, 0.022, 0.135, -0.015, 0, 0, Math.PI / 2);
      point('sight', 0, 0.135, 0.17);
    } else if (optic === 'acog') {
      add(g, rb(0.03, 0.014, 0.07, 0.003), M.dark, 0, 0.112, -0.01);
      add(g, cyl(0.016, 0.022, 0.15, seg), M.dark, 0, 0.14, -0.02);
      add(g, rb(0.034, 0.03, 0.05, 0.006), M.dark, 0, 0.14, -0.02);
      add(g, new THREE.CircleGeometry(0.02, 18), M.lens, 0, 0.14, -0.096, 0, Math.PI, 0);
      add(g, new THREE.CircleGeometry(0.014, 18), M.lens, 0, 0.14, 0.055, 0, 0, 0);
      point('sight', 0, 0.14, 0.16);
    } else {
      add(g, rb(0.02, 0.025, 0.02, 0.003), M.dark, 0, 0.115, 0.06);                    // rear sight
      add(g, new THREE.BoxGeometry(0.004, 0.03, 0.006), M.dark, 0, 0.11, -0.08 - hgL + 0.02);
      point('sight', 0, 0.125, 0.2);
    }
    // foregrip (angled) for the support hand
    add(g, extrude([[0.0, 0.0], [0.05, 0.0], [0.03, -0.04], [0.0, -0.04]], 0.024, 0.004), M.poly, 0, 0.045, -0.17 * L);
    // sling swivels / light
    if (hi) { add(g, cyl(0.012, 0.012, 0.07, 12), M.dark, -0.03, 0.07, -0.3 * L); add(g, new THREE.CircleGeometry(0.01, 12), M.lens, -0.03, 0.07, -0.3 * L - 0.036, 0, Math.PI, 0); }
    point('muzzle', 0, 0.068, -0.08 - hgL - 0.2 * L - 0.05); point('grip', 0, -0.02, 0.07); point('fore', 0, 0.045, -0.2 * L); point('eject', 0.02, 0.065, -0.01);
  }
  g.traverse((o) => { if (o.isMesh) { o.castShadow = !hi; o.receiveShadow = false; } });
  return { group: g, W, ...R };
}

// a muzzle flash (star-shaped additive sprite cluster), shown for a frame or two
const _flashTex = (() => {
  let t = null;
  return () => {
    if (t) return t;
    const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
    const gr = x.createRadialGradient(64, 64, 0, 64, 64, 64); gr.addColorStop(0, 'rgba(255,250,220,1)'); gr.addColorStop(0.2, 'rgba(255,200,90,0.9)'); gr.addColorStop(0.5, 'rgba(255,120,30,0.35)'); gr.addColorStop(1, 'rgba(255,80,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 128, 128);
    x.globalCompositeOperation = 'lighter';
    for (let i = 0; i < 7; i++) { const a = i / 7 * 6.28 + Math.random() * 0.4; x.strokeStyle = 'rgba(255,210,120,0.55)'; x.lineWidth = 5; x.beginPath(); x.moveTo(64, 64); x.lineTo(64 + Math.cos(a) * 62, 64 + Math.sin(a) * 62); x.stroke(); }
    return (t = new THREE.CanvasTexture(c));
  };
})();
export function muzzleFlash(scale = 1) {
  const g = new THREE.Group(), mat = new THREE.MeshBasicMaterial({ map: _flashTex(), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true, toneMapped: false, color: 0xffffff, side: THREE.DoubleSide });
  const front = new THREE.Mesh(new THREE.PlaneGeometry(0.16 * scale, 0.16 * scale), mat); g.add(front);
  for (const r of [0, Math.PI / 2]) { const s = new THREE.Mesh(new THREE.PlaneGeometry(0.1 * scale, 0.3 * scale), mat); s.rotation.set(Math.PI / 2, r, 0); s.position.z = -0.12 * scale; g.add(s); }
  g.visible = false; g.renderOrder = 10; return g;
}
