// Clothes of the four peoples. Every person is dressed by culture and by role: the colours of the robe, shirt, trousers
// and boots (painted onto the body's own clothes, so the folds and seams stay), and pieces worn on top that follow the
// body as it moves (fur collars and parka hoods in the north, bead necklaces and sashes by the southern sea, brimmed
// helmets and shoulder plates for the stone city's guards, crested helmets and gold for the officers of the Cinder
// Throne). Leaders, teachers, warriors and townsfolk of the same people look related but never the same.
// All designs are original.
import * as THREE from 'three';
import { keepShared } from './humans.js';

// ---- palettes: culture -> role -> colours + pieces ----
export const SIGN = { show: true };   // name signs over heads: not in the story scenes (cinema.js)
export const ATTIRE = {
  north: {   // Tide-Clan of Ilvaris: deep blue, ice blue, white and silver; thick furs
    leader:  { shirt: 0x1c3a66, pants: 0xdfe8f0, boots: 0x3a2c22, cape: 0x16294a, capeLen: 1.3, acc: ['furCollar', 'circlet', 'belt'], fur: 0xe9e4da, metal: 0xc8d4e0, belt: 0x8fa8c0 },
    teacher: { shirt: 0x2a5a8c, pants: 0x1c2f4a, boots: 0x3a2c22, cape: 0x9ec4e0, capeLen: 1.15, acc: ['furCollar', 'beads', 'belt'], fur: 0xd8d2c6, metal: 0x9ec8f0, belt: 0xc8d4e0 },
    warrior: { shirt: 0x1a3050, pants: 0x14202e, boots: 0x2a201a, acc: ['hood', 'furCollar', 'belt', 'pauldrons'], fur: 0xcfc6b6, metal: 0xaab6c4, belt: 0x5a4632, armor: 0x8c9aa8 },
    citizen: { shirt: 0x4a7aa8, pants: 0x2a3a52, boots: 0x3a2c22, acc: ['hood', 'furCollar'], fur: 0xb8ab98, belt: 0x5a4632 },
    child:   { shirt: 0x6a9ac8, pants: 0x2a3a52, boots: 0x3a2c22, acc: ['hood'], fur: 0xe9e4da },
    mage:    { shirt: 0x2c6aa0, pants: 0x1a2c44, boots: 0x3a2c22, cape: 0xbfd8ea, capeLen: 0.9, acc: ['furCollar', 'beads', 'belt'], fur: 0xf0ece4, metal: 0x7fc0ff, belt: 0xdfe8f0 },
  },
  south: {   // Tide-Clan of Corran Bay: sea blue, sand, white; light coats, sashes, shell beads
    leader:  { shirt: 0x2a6e9a, pants: 0xe8dcc0, boots: 0x5a4030, cape: 0x1e4e70, capeLen: 1.2, acc: ['sash', 'beads', 'circlet'], sash: 0xdfe8f0, metal: 0xe0e6ea },
    teacher: { shirt: 0x3c86b0, pants: 0x204a66, boots: 0x5a4030, acc: ['sash', 'beads'], sash: 0xe8dcc0, metal: 0x9fd6ff },
    warrior: { shirt: 0x1e4e70, pants: 0x183448, boots: 0x3a2a1e, acc: ['sash', 'pauldrons'], sash: 0xc8d4e0, armor: 0x6e8496 },
    citizen: { shirt: 0x5a9ac0, pants: 0x8a7a5e, boots: 0x5a4030, acc: ['sash', 'wideHat'], sash: 0x2a6e9a, hat: 0xc8b07a },
    mage:    { shirt: 0x2a6a9a, pants: 0x24405a, boots: 0x4a3626, cape: 0x9fc8e0, capeLen: 0.85, acc: ['beads', 'sash', 'furCollar'], fur: 0xe8e2d6, metal: 0x7fc0ff, sash: 0xe8eef2 },
    hunter:  { shirt: 0x1e4e70, pants: 0x3a3428, boots: 0x3a2a1e, acc: ['furCollar', 'belt', 'beads'], fur: 0x8a6a4a, belt: 0x3a2a1a, metal: 0xd8d0c0 },
    child:   { shirt: 0x7ab8d8, pants: 0x8a7a5e, boots: 0x5a4030, acc: ['beads'], metal: 0xe8f0f4 },
  },
  earth: {   // Varo-Dun: green, dark green, brown and gold; sturdy coats, belts, plated guards in one uniform
    leader:  { shirt: 0x2e5a26, pants: 0x3a2e1e, boots: 0x2a1e14, cape: 0x1e3a18, capeLen: 1.35, acc: ['crownEarth', 'belt', 'sash'], metal: 0xd8b040, belt: 0xd8b040, sash: 0xc89a30 },
    teacher: { shirt: 0x5a6a2a, pants: 0x4a3a24, boots: 0x2a1e14, acc: ['belt', 'sash'], belt: 0x3a2a1a, sash: 0x8a6a2a },
    soldier: { shirt: 0x3a6a2a, pants: 0x2a3a1e, boots: 0x1e160e, acc: ['helmEarth', 'pauldrons', 'belt'], metal: 0x6e7a4a, armor: 0x4e6a36, belt: 0x3a2a1a },
    citizen: { shirt: 0x6a8a3a, pants: 0x5a4632, boots: 0x3a2a1c, acc: ['belt', 'wideHat'], belt: 0x5a4030, hat: 0xb89a5a },
    merchant:{ shirt: 0x7a6a2a, pants: 0x3a5a2a, boots: 0x3a2a1c, acc: ['sash', 'cap'], sash: 0xd8b040, hat: 0x2e4a22 },
  },
  fire: {    // Cinder Throne: red, dark red, black, gold; armour by rank
    leader:  { shirt: 0x5a0c08, pants: 0x0e0a08, boots: 0x0a0806, cape: 0x120806, capeLen: 1.5, acc: ['helmFire', 'spikePauldrons', 'crownFire', 'belt', 'flameEmblem', 'tag'], metal: 0xd8a640, armor: 0x1a1210, belt: 0xd8a640, trim: 0xb01a10 },
    officer: { shirt: 0x7a1410, pants: 0x141010, boots: 0x0c0a09, cape: 0x1a0c0a, capeLen: 1.2, acc: ['helmFire', 'spikePauldrons', 'belt', 'flameEmblem', 'tag'], metal: 0xb08a3a, armor: 0x161010, belt: 0xb08a3a, trim: 0xa0140e },
    soldier: { shirt: 0x6e1410, pants: 0x18120f, boots: 0x0c0a09, acc: ['helmFire', 'spikePauldrons', 'belt', 'flameEmblem'], metal: 0x3a3230, armor: 0x161212, belt: 0x2a1e18, trim: 0x8a120c },
    citizen: { shirt: 0x8a3a24, pants: 0x2a1e18, boots: 0x1e1610, acc: ['sash'], sash: 0x1a1210 },
  },
  air: {     // the Sky Orders: saffron, yellow, light brown and white
    elder:   { shirt: 0xd8701a, pants: 0xf2e6c8, boots: 0x6e4428, acc: ['beads'], metal: 0x8a5a30 },
    teacher: { shirt: 0xe08a1e, pants: 0xf0c040, boots: 0x6e4428, acc: ['sash'], sash: 0xf2e6c8 },
    monk:    { shirt: 0xe8901c, pants: 0xf0c040, boots: 0x6e4428 },
    novice:  { shirt: 0xf0b030, pants: 0xc8a070, boots: 0x6e4428 },
  },
};

// ---- shared geometry and materials ----
const GEO = {}, MAT = new Map();
const geo = (k, f) => GEO[k] ||= keepShared(f());
// hair: thousands of fine strands, light and dark, running along the length (a beard, a fur trim: no longer one smooth
// plastic colour) - drawn once, shared by every hairy thing
let _hairTex = null;
function hairTex() {
  if (_hairTex) return _hairTex;
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#ececec'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 2600; i++) { const px = Math.random() * 256, l = 150 + Math.random() * 105 | 0, L = 30 + Math.random() * 90, py = Math.random() * 256, bend = (Math.random() - 0.5) * 6;
    x.strokeStyle = `rgba(${l},${l},${l},${0.35 + Math.random() * 0.5})`; x.lineWidth = 0.6 + Math.random() * 1.2;
    for (const oy of [0, -256, 256]) { x.beginPath(); x.moveTo(px, py + oy); x.quadraticCurveTo(px + bend, py + oy + L / 2, px + bend * 0.4, py + oy + L); x.stroke(); } }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 1.5); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_hairTex = t);
}
function mat(color, kind = 'cloth') {
  const key = kind + color; if (MAT.has(key)) return MAT.get(key);
  const o = { color, roughness: 0.85, metalness: 0 };
  if (kind === 'fur') { const h = hairTex(); Object.assign(o, { roughness: 0.82, flatShading: false, map: h, bumpMap: h, bumpScale: 2.2 }); }
  if (kind === 'metal') Object.assign(o, { roughness: 0.35, metalness: 0.85 });
  if (kind === 'armor') Object.assign(o, { roughness: 0.55, metalness: 0.45 });
  if (kind === 'straw') Object.assign(o, { roughness: 0.95 });
  const m = new THREE.MeshStandardMaterial(o); if (kind === 'fur') m.userData.fur = true; keepShared(m); MAT.set(key, m); return m;
}
// a lumpy fur ring (a torus whose surface is broken up so it reads as fur, not a tube)
function furRing(R, r) {
  const g = new THREE.TorusGeometry(R, r, 8, 22), p = g.attributes.position, v = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n = 1 + (Math.sin(v.x * 61 + v.y * 37) * Math.cos(v.z * 53 + v.x * 17)) * 0.22; const c = Math.hypot(v.x, v.y) || 1; const kx = v.x / c * R, ky = v.y / c * R; p.setXYZ(i, kx + (v.x - kx) * n, ky + (v.y - ky) * n, v.z * n); }
  g.computeVertexNormals(); return g;
}

// ---- dressing a character ----
// pieces are placed in the bind pose relative to the bones, then attached to them (they move with the animation)
const _p = new THREE.Vector3(), _q = new THREE.Quaternion();
export function dress(char, culture, role, extra = {}) {
  const A = { ...(ATTIRE[culture]?.[role] || {}), ...extra };
  if (A.shirt != null) char.recolorOutfit({ shirt: A.shirt, pants: A.pants, boots: A.boots, sleeveless: A.sleeveless });
  for (const k of A.acc || []) { try { PIECES[k]?.(char, A); } catch (e) { console.warn('attire', k, e); } }
  char.attire = { culture, role };
  return A;
}
function bonePos(char, b) { char.root.updateMatrixWorld(true); b.getWorldPosition(_p); return char.root.worldToLocal(_p.clone()); }
function attach(char, bone, mesh, pos, rot = null) {
  if (!bone) return null;
  char.root.updateMatrixWorld(true);
  mesh.position.copy(pos); if (rot) mesh.rotation.copy(rot);
  char.root.add(mesh); mesh.updateMatrixWorld(true); bone.attach(mesh);
  mesh.castShadow = true; mesh.receiveShadow = true; mesh.frustumCulled = false;
  (char.pieces ||= []).push(mesh);
  return mesh;
}
// sizes follow the body (a child's collar is smaller)
const S = (char) => (char.height || 1.75) / 1.75;
const PIECES = {
  furCollar(char, A) {
    const B = char.bones, s = S(char); if (!B.neck) return;
    const p = bonePos(char, B.neck); p.y -= 0.03 * s; p.z -= 0.005;
    const m = new THREE.Mesh(geo('furRing', () => furRing(0.135, 0.06)), mat(A.fur ?? 0xe0dacc, 'fur'));
    m.scale.set(s * 1.05, s, s * 0.95); attach(char, B.spine2 || B.neck, m, p, new THREE.Euler(Math.PI / 2, 0, 0));
  },
  hood(char, A) {   // a parka hood down on the back, with a fur rim
    const B = char.bones, s = S(char); if (!B.neck) return;
    const p = bonePos(char, B.neck); p.y += 0.02 * s; p.z -= 0.1 * s;
    const m = new THREE.Mesh(geo('hood', () => new THREE.SphereGeometry(0.13, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.55)), mat(A.shirt ?? 0x335577));
    m.scale.set(s * 1.1, s * 0.75, s * 0.9); attach(char, B.spine2 || B.neck, m, p, new THREE.Euler(-2.1, 0, 0));
    const r = new THREE.Mesh(geo('furRingS', () => furRing(0.11, 0.035)), mat(A.fur ?? 0xd8d0c0, 'fur'));
    r.scale.setScalar(s); attach(char, B.spine2 || B.neck, r, p.clone().add(new THREE.Vector3(0, 0.05 * s, -0.04 * s)), new THREE.Euler(0.45, 0, 0));
  },
  beads(char, A) {
    const B = char.bones, s = S(char); if (!B.neck) return;
    const p = bonePos(char, B.neck); p.y -= 0.07 * s; p.z += 0.02 * s;
    const g = geo('beads', () => { const parts = []; for (let i = 0; i < 15; i++) { const a = -0.9 + (i / 14) * 1.8 + Math.PI / 2; const b = new THREE.SphereGeometry(0.014, 6, 5); b.translate(Math.cos(a) * 0.1, -Math.sin(a) * 0.07 + 0.07, Math.sin(a) * 0.075); parts.push(b); } return mergeAll(parts); });
    const m = new THREE.Mesh(g, mat(A.metal ?? 0x9fd6ff, 'metal')); m.scale.setScalar(s); attach(char, B.spine2 || B.neck, m, p);
  },
  belt(char, A) {
    const B = char.bones, s = S(char); if (!B.spine) return;
    const p = bonePos(char, B.hips || B.spine); p.y += 0.1 * s;
    const m = new THREE.Mesh(geo('belt', () => new THREE.TorusGeometry(0.155, 0.022, 4, 24)), mat(A.belt ?? 0x4a3424));
    m.scale.set(s * 1.05, s * 0.72, s); attach(char, B.hips || B.spine, m, p, new THREE.Euler(Math.PI / 2, 0, 0));
    const buckle = new THREE.Mesh(geo('buckle', () => new THREE.BoxGeometry(0.06, 0.05, 0.02)), mat(A.metal ?? 0xb08a3a, 'metal'));
    attach(char, B.hips || B.spine, buckle, p.clone().add(new THREE.Vector3(0, 0, 0.115 * s)));
  },
  sash(char, A) {   // a wide cloth band across the chest, from one shoulder to the other hip
    const B = char.bones, s = S(char); if (!B.spine2) return;
    const p = bonePos(char, B.spine); p.y += 0.12 * s;
    const m = new THREE.Mesh(geo('sash', () => new THREE.TorusGeometry(0.175, 0.03, 4, 26)), mat(A.sash ?? 0xe8dcc0));
    m.scale.set(s * 0.95, s * 0.75, s * 1.0); attach(char, B.spine2, m, p, new THREE.Euler(Math.PI / 2, 0.55, 0));
  },
  pauldrons(char, A) {
    const s = S(char);
    for (const side of ['L', 'R']) {
      const up = char.arm[side]?.a, cl = side === 'L' ? char.bones.clavL : char.bones.clavR; if (!up || !cl) continue;
      const p = bonePos(char, up); p.y += 0.05 * s;
      const m = new THREE.Mesh(geo('pauld', () => new THREE.SphereGeometry(0.085, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45)), mat(A.armor ?? 0x55606a, 'armor'));
      m.scale.set(s * 1.15, s * 0.7, s * 1.05); attach(char, cl, m, p, new THREE.Euler(0, 0, side === 'L' ? 0.35 : -0.35));
      const rim = new THREE.Mesh(geo('pauldRim', () => new THREE.TorusGeometry(0.083, 0.008, 4, 18)), mat(A.metal ?? 0x8a7a50, 'metal'));
      rim.scale.set(s * 1.15, s * 1.05, s); attach(char, cl, rim, p.clone().add(new THREE.Vector3(0, -0.003, 0)), new THREE.Euler(Math.PI / 2, side === 'L' ? -0.35 : 0.35, 0));
    }
  },
  helmEarth(char, A) {   // a round cap with a broad brim and a raised ridge
    const B = char.bones, s = S(char); if (!B.head) return;
    const p = bonePos(char, B.head); p.y += 0.11 * s; p.z += 0.005;
    attach(char, B.head, sc(new THREE.Mesh(geo('heCap', () => new THREE.SphereGeometry(0.115, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.5)), mat(A.armor ?? 0x4e6a36, 'armor')), s, 1, 0.85), p);
    attach(char, B.head, sc(new THREE.Mesh(geo('heBrim', () => new THREE.CylinderGeometry(0.19, 0.2, 0.012, 22)), mat(A.armor ?? 0x4e6a36, 'armor')), s), p.clone().add(new THREE.Vector3(0, 0.0, 0)));
    attach(char, B.head, sc(new THREE.Mesh(geo('heRidge', () => new THREE.BoxGeometry(0.02, 0.03, 0.2)), mat(A.metal ?? 0x8a8a5a, 'metal')), s), p.clone().add(new THREE.Vector3(0, 0.1 * s, 0)));
  },
  helmFire(char, A) {    // the Throne's helm: a raised skull-cap with a brow ridge, a flame plate on the front, a crest and a neck guard - the face stays open
    const B = char.bones, s = S(char); if (!B.head) return;
    const p = bonePos(char, B.head); p.y += 0.135 * s; p.z -= 0.012 * s;
    const arm = mat(A.armor ?? 0x2a2220, 'armor'), gold = mat(A.metal ?? 0xb08a3a, 'metal');
    attach(char, B.head, sc(new THREE.Mesh(geo('hfCap2', () => new THREE.SphereGeometry(0.118, 16, 10, 0, Math.PI * 2, 0, Math.PI * 0.42)), arm), s, 1.06, 0.98), p);
    attach(char, B.head, sc(new THREE.Mesh(geo('hfBand', () => new THREE.TorusGeometry(0.106, 0.012, 5, 24)), A.trim ? mat(A.trim) : gold), s, 1.06, 0.98), p.clone().add(new THREE.Vector3(0, -0.028 * s, 0)), new THREE.Euler(Math.PI / 2, 0, 0));
    const plate = new THREE.Mesh(geo('hfPlate', () => { const sh = new THREE.Shape(); sh.moveTo(0, 0.085); sh.lineTo(0.022, 0.03); sh.lineTo(0.05, 0.05); sh.lineTo(0.036, -0.005); sh.lineTo(-0.036, -0.005); sh.lineTo(-0.05, 0.05); sh.lineTo(-0.022, 0.03); sh.closePath(); return new THREE.ExtrudeGeometry(sh, { depth: 0.008, bevelEnabled: false }); }), gold);
    attach(char, B.head, sc(plate, s), p.clone().add(new THREE.Vector3(0, -0.02 * s, 0.1 * s)), new THREE.Euler(-0.25, 0, 0));
    const crest = new THREE.Mesh(geo('hfCrest2', () => { const g = new THREE.ConeGeometry(0.026, 0.22, 4); g.rotateX(-Math.PI / 2 - 0.55); g.translate(0, 0.075, -0.06); return g; }), gold);
    attach(char, B.head, sc(crest, s), p);
    const guard = new THREE.Mesh(geo('hfGuard', () => new THREE.CylinderGeometry(0.112, 0.13, 0.09, 14, 1, true, Math.PI * 0.62, Math.PI * 0.76)), arm);
    guard.material.side = THREE.DoubleSide; attach(char, B.head, sc(guard, s), p.clone().add(new THREE.Vector3(0, -0.075 * s, -0.008 * s)));
    for (const sx of [-1, 1]) attach(char, B.head, sc(new THREE.Mesh(geo('hfCheek2', () => new THREE.BoxGeometry(0.016, 0.075, 0.05)), arm), s), p.clone().add(new THREE.Vector3(sx * 0.108 * s, -0.085 * s, -0.012 * s)));
  },
  circlet(char, A) {
    const B = char.bones, s = S(char); if (!B.head) return;
    const p = bonePos(char, B.head); p.y += 0.115 * s; p.z += 0.005;
    attach(char, B.head, sc(new THREE.Mesh(geo('circ', () => new THREE.TorusGeometry(0.098, 0.007, 5, 26)), mat(A.metal ?? 0xc8d4e0, 'metal')), s, 1, 1.12), p, new THREE.Euler(Math.PI / 2 + 0.12, 0, 0));
    attach(char, B.head, sc(new THREE.Mesh(geo('gem', () => new THREE.OctahedronGeometry(0.016)), new THREE.MeshStandardMaterial({ color: 0x9fd8ff, emissive: 0x2a6aa0, emissiveIntensity: 0.6, metalness: 0.3, roughness: 0.15 })), s), p.clone().add(new THREE.Vector3(0, 0.01 * s, 0.105 * s)));
  },
  headband(char, A) {   // a cloth band round the forehead, tied at the back, the two ends hanging down
    const B = char.bones, s = S(char); if (!B.head) return; const cm = mat(A.band ?? 0x3f7a2a, 'cloth');
    const p = bonePos(char, B.head); p.y += 0.1 * s; p.z += 0.004;
    attach(char, B.head, sc(new THREE.Mesh(geo('hband', () => new THREE.CylinderGeometry(0.1, 0.104, 0.028, 22, 1, true)), cm), s, 1, 1.1), p, new THREE.Euler(0.12, 0, 0));
    for (const k of [-1, 1]) attach(char, B.head, sc(new THREE.Mesh(geo('hbandEnd', () => { const g = new THREE.BoxGeometry(0.022, 0.12, 0.005); g.translate(0, -0.06, 0); return g; }), cm), s), p.clone().add(new THREE.Vector3(k * 0.012 * s, -0.005 * s, -0.112 * s)), new THREE.Euler(-0.25, 0, k * 0.18));
  },
  bob(char, A) {        // short straight black hair cut level at the jaw, with a straight fringe over the brows
    const B = char.bones, s = S(char); if (!B.head || !B.eyeL || !B.eyeR) return; const hm = mat(A.hair ?? 0x0c0a09, 'fur');
    const eL = bonePos(char, B.eyeL), eR = bonePos(char, B.eyeR), hd = bonePos(char, B.head), em = eL.clone().add(eR).multiplyScalar(0.5);
    const fwd = em.clone().sub(hd).setY(0).normalize(), yaw = Math.atan2(fwd.x, fwd.z), rot = new THREE.Euler(0, yaw, 0);
    const c = em.clone().addScaledVector(fwd, -0.072 * s); c.y += 0.03 * s; const R = 0.106 * s;
    // the crown of the head, down to just above the brows
    const cap = new THREE.Mesh(geo('bobCap', () => new THREE.SphereGeometry(1, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5)), hm); cap.scale.set(R * 1.02, R * 1.08, R * 1.12);
    attach(char, B.head, cap, c, rot);
    // the sides and the back, falling straight to the jaw (open in front for the face)
    const h = 0.105 * s, side = new THREE.Mesh(geo('bobSide', () => { const g = new THREE.CylinderGeometry(1, 1.06, 1, 26, 3, true, Math.PI * 0.24, Math.PI * 1.52); g.translate(0, -0.5, 0); return g; }), hm);
    side.scale.set(R * 1.04, h, R * 1.13); attach(char, B.head, side, c.clone(), rot);
    // the inside of the shell, so it is not seen through from the front
    const inner = new THREE.Mesh(geo('bobSideIn', () => { const g = new THREE.CylinderGeometry(1, 1.06, 1, 26, 1, true, Math.PI * 0.24, Math.PI * 1.52); g.translate(0, -0.5, 0); g.scale(-1, 1, 1); return g; }), hm);
    inner.scale.copy(side.scale).multiplyScalar(0.985); attach(char, B.head, inner, c.clone(), rot);
  },
  blush(char, A) {      // a faint rosy flush on the cheeks: two soft round patches just over the skin, under the eyes
    const B = char.bones, s = S(char); if (!B.head || !B.eyeL || !B.eyeR) return;
    const eL = bonePos(char, B.eyeL), eR = bonePos(char, B.eyeR), hd = bonePos(char, B.head), em = eL.clone().add(eR).multiplyScalar(0.5);
    const fwd = em.clone().sub(hd).setY(0).normalize(), side = eL.clone().sub(eR).setY(0).normalize();
    const tex = geo('blushTex', () => { const cv = document.createElement('canvas'); cv.width = cv.height = 64; const x = cv.getContext('2d'), gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64); return new THREE.CanvasTexture(cv); });
    const m = new THREE.MeshBasicMaterial({ map: tex, color: A.blush ?? 0xe0707a, transparent: true, opacity: A.blushK ?? 0.22, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 });
    for (const [e, k] of [[eL, 1], [eR, -1]]) {
      const p = e.clone().addScaledVector(side, 0.012 * k * s).addScaledVector(fwd, 0.004 * s); p.y -= 0.036 * s;
      const q = new THREE.Mesh(geo('blushQ', () => new THREE.PlaneGeometry(1, 1)), m); q.scale.set(0.036 * s, 0.026 * s, 1);
      attach(char, B.head, q, p, new THREE.Euler(0, Math.atan2(fwd.x + side.x * k * 0.55, fwd.z + side.z * k * 0.55), 0));
    }
  },
  crownEarth(char, A) {  // a squared gold band with five short blocks
    const B = char.bones, s = S(char); if (!B.head) return;
    const p = bonePos(char, B.head); p.y += 0.15 * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('ceBand', () => new THREE.CylinderGeometry(0.1, 0.1, 0.03, 8, 1, true)), mat(A.metal ?? 0xd8b040, 'metal')), s), p);
    for (let i = 0; i < 5; i++) { const a = -0.8 + i * 0.4; attach(char, B.head, sc(new THREE.Mesh(geo('ceBlk', () => new THREE.BoxGeometry(0.022, 0.035, 0.012)), mat(A.metal ?? 0xd8b040, 'metal')), s), p.clone().add(new THREE.Vector3(Math.sin(a) * 0.1 * s, 0.03 * s, Math.cos(a) * 0.1 * s)), new THREE.Euler(0, a, 0)); }
  },
  crownFire(char, A) {   // a single tall gold flame above the helmet's brow
    const B = char.bones, s = S(char); if (!B.head) return;
    const p = bonePos(char, B.head); p.y += 0.2 * s; p.z += 0.07 * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('cfFlame', () => { const g = new THREE.ConeGeometry(0.028, 0.13, 5); g.translate(0, 0.04, 0); return g; }), mat(A.metal ?? 0xd8a640, 'metal')), s), p, new THREE.Euler(-0.2, 0, 0));
  },
  topknot(char, A) {     // a shaved head with one tied knot of hair at the crown and a long ponytail falling down the back
    const B = char.bones, s = S(char); if (!B.head) return; const hm = mat(A.hair ?? 0x161210, 'fur');
    char.root.updateMatrixWorld(true);
    // on the scalp itself (the cap fitted by makeBald), just behind the crown
    const onCap = (x, y, z) => char.cap ? char.root.worldToLocal(char.cap.localToWorld(new THREE.Vector3(x, y, z))) : (() => { const p = bonePos(char, B.head); p.y += 0.12 * s * y; p.z += 0.1 * s * z; return p; })();
    const p = onCap(0, 0.66, -0.68), back = onCap(0, 0.3, -0.9);
    attach(char, B.head, sc(new THREE.Mesh(geo('tkKnot', () => new THREE.SphereGeometry(0.04, 12, 8)), hm), s), p);
    attach(char, B.head, sc(new THREE.Mesh(geo('tkBand', () => new THREE.CylinderGeometry(0.02, 0.024, 0.026, 10)), mat(A.metal ?? 0xd8a640, 'metal')), s), p.clone().lerp(back, 0.35), new THREE.Euler(1.0, 0, 0));
    // the tail: from the knot, back and down along the back of the head, a little past the nape
    const tail = new THREE.Mesh(geo('tkTail2', () => { const g = new THREE.CylinderGeometry(0.026, 0.008, 0.34, 8, 6); g.translate(0, -0.17, 0); const P = g.attributes.position;
      for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setZ(i, P.getZ(i) - 0.5 * y * y); } g.computeVertexNormals(); return g; }), hm);
    attach(char, B.head, sc(tail, s), p.clone().lerp(back, 0.5), new THREE.Euler(0.6, 0, 0));
  },
  scar(char, A) {        // an old burn scar around the left eye
    const B = char.bones, s = S(char); if (!B.head || !B.eyeL) return;
    char.root.updateMatrixWorld(true);
    const eL = bonePos(char, B.eyeL), eR = B.eyeR ? bonePos(char, B.eyeR) : eL.clone(), hd = bonePos(char, B.head);
    const fwd = eL.clone().add(eR).multiplyScalar(0.5).sub(hd); fwd.y = 0; fwd.normalize(); const out = eL.clone().sub(eR).setY(0).normalize();
    const tex = geo('scarTex', () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
      const gr = x.createRadialGradient(64, 62, 6, 64, 64, 60); gr.addColorStop(0, 'rgba(126,34,28,0.96)'); gr.addColorStop(0.5, 'rgba(150,48,38,0.92)'); gr.addColorStop(0.78, 'rgba(172,72,56,0.78)'); gr.addColorStop(1, 'rgba(176,86,68,0)'); x.fillStyle = gr; x.beginPath(); for (let k = 0; k <= 40; k++) { const a = k / 40 * 6.283, r = 1 + 0.07 * Math.sin(a * 5 + 1) + 0.05 * Math.sin(a * 9); x.lineTo(64 + Math.cos(a) * 60 * r, 64 + Math.sin(a) * 52 * r); } x.fill();
      for (let i = 0; i < 46; i++) { const a = Math.random() * 6.28, r = 10 + Math.random() * 38, X = 64 + Math.cos(a) * r, Y = 64 + Math.sin(a) * r * 0.85; x.strokeStyle = i % 2 ? 'rgba(206,120,98,0.5)' : 'rgba(84,18,16,0.5)'; x.lineWidth = 1 + Math.random() * 2; x.beginPath(); x.moveTo(X, Y); x.quadraticCurveTo(X + Math.random() * 14 - 7, Y + Math.random() * 10 - 5, X + Math.random() * 24 - 12, Y + Math.random() * 12 - 6); x.stroke(); }   // puckered skin
      for (let i = 0; i < 260; i++) { const a = Math.random() * 6.28, r = Math.random() * 44; x.fillStyle = `rgba(${120 + Math.random() * 60 | 0},${50 + Math.random() * 30 | 0},${40 + Math.random() * 20 | 0},${Math.random() * 0.35})`; x.fillRect(64 + Math.cos(a) * r, 64 + Math.sin(a) * r * 0.85, 3, 2); }
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
    const m = new THREE.Mesh(geo('scarG', () => (() => { const g = new THREE.PlaneGeometry(0.076, 0.07, 12, 10), P = g.attributes.position; for (let k = 0; k < P.count; k++) { const X = P.getX(k), Y = P.getY(k); P.setZ(k, -8 * X * X - 4 * Y * Y); } g.computeVertexNormals(); return g; })()), new THREE.MeshStandardMaterial({ map: tex, transparent: true, depthWrite: false, roughness: 0.55, polygonOffset: true, polygonOffsetFactor: -4 }));
    const at = eL.clone().addScaledVector(fwd, 0.026).addScaledVector(out, 0.014); at.y += 0.006;
    m.scale.setScalar(s); m.position.copy(at); m.lookAt(at.clone().add(fwd.clone().addScaledVector(out, 0.35)));
    attach(char, B.head, m, at, m.rotation.clone()); m.castShadow = false; m.renderOrder = 2;
  },

  // ---- the main cast's own pieces ----
  drape(char, A) {      // a monk's outer robe: a broad band of cloth from one shoulder, across chest and back, to the other hip
    const B = char.bones, s = S(char); if (!B.spine2 || !B.neck || !B.eyeL) return;
    const hips = bonePos(char, B.hips || B.spine), neck = bonePos(char, B.neck), hd = bonePos(char, B.head);
    const eL = bonePos(char, B.eyeL), eR = B.eyeR ? bonePos(char, B.eyeR) : eL.clone();
    const fwd = eL.clone().add(eR).multiplyScalar(0.5).sub(hd).setY(0).normalize(), side = eL.clone().sub(eR).setY(0).normalize();
    const c = hips.clone().lerp(neck, 0.5); c.addScaledVector(fwd, 0.01 * s);
    const d = new THREE.Vector3(0, 1, 0).addScaledVector(side, -0.62).normalize();   // up over the right shoulder, down to the left hip
    const n = new THREE.Vector3().crossVectors(d, fwd).normalize();
    const a = Math.hypot(neck.y - hips.y, 0.2) * 0.62, bb = 0.135 * s, W = 0.07 * s, N = 48, pos = [], idx = [];
    // the band is laid ON the body: every point of it (and both its edges) is pressed onto the real skin/clothes surface
    // just under it, found by a ray from outside, so it hugs chest, back and shoulder instead of floating round them
    char.model.updateMatrixWorld(true); const skins = []; char.model.traverse((o) => { if (o.isSkinnedMesh && o.visible) skins.push(o); });
    // the skinned body is read ONCE (every vertex near the torso, in the root's space); each point of the band is then
    // pushed out along its ray to the outermost body vertex lying close to that ray - fast (no mesh ray-casts)
    const R = char.root, inv = new THREE.Matrix4().copy(R.matrixWorld).invert(), v = new THREE.Vector3(), near = [], lim = (a + 0.12 * s) ** 2;
    for (const m of skins) { const P = m.geometry.attributes.position; for (let k = 0; k < P.count; k += 1) { m.getVertexPosition(k, v); v.applyMatrix4(m.matrixWorld).applyMatrix4(inv); if (v.distanceToSquared(c) < lim) near.push(v.x, v.y, v.z); } }
    const lift = 0.01 * s, tol = 0.022 * s, surf = (q) => {
      const dir = q.clone().sub(c); const L = dir.length(); if (L < 1e-4 || !near.length) return q; dir.divideScalar(L);
      let best = -1; for (let k = 0; k < near.length; k += 3) { const x = near[k] - c.x, y = near[k + 1] - c.y, z = near[k + 2] - c.z, t = x * dir.x + y * dir.y + z * dir.z;
        if (t <= 0 || t > L * 1.5) continue; const px = x - dir.x * t, py = y - dir.y * t, pz = z - dir.z * t; if (px * px + py * py + pz * pz < tol * tol && t > best) best = t; }
      return best > 0 ? c.clone().addScaledVector(dir, best + lift) : q; };
    const rows = [];
    for (let i = 0; i <= N; i++) { const t = i / N * Math.PI * 2, p = c.clone().addScaledVector(d, Math.cos(t) * a).addScaledVector(fwd, Math.sin(t) * bb * (1 + 0.12 * Math.sin(t)));
      rows.push([-1, 1].map((w) => surf(p.clone().addScaledVector(n, w * W)))); }
    // a light smoothing along the band (no little kinks where a fold of the shirt caught a ray)
    for (let pass = 0; pass < 2; pass++) for (let e = 0; e < 2; e++) { const src = rows.map((r) => r[e].clone());
      for (let i = 0; i <= N; i++) { const pr = src[(i + N - 1) % N], nx = src[(i + 1) % N]; rows[i][e].copy(src[i]).multiplyScalar(0.5).addScaledVector(pr, 0.25).addScaledVector(nx, 0.25); } }
    rows[N] = rows[0];
    for (const r of rows) for (const q of r) pos.push(q.x - c.x, q.y - c.y, q.z - c.z);
    for (let i = 0; i < N; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
    const m = new THREE.Mesh(g, mat(A.drape ?? 0xd8681a)); m.material.side = THREE.DoubleSide;
    attach(char, B.spine2, m, c);
  },
  sashTails(char, A) {  // a wide sash knotted at the waist, its two long ends hanging at the side
    const B = char.bones, s = S(char); if (!B.spine) return; const bone = B.hips || B.spine;
    const p = bonePos(char, bone); p.y += 0.1 * s;
    const m = new THREE.Mesh(geo('sashBand', () => new THREE.TorusGeometry(0.158, 0.034, 5, 24)), mat(A.sash ?? 0x7a2e1a));
    m.scale.set(s * 1.06, s * 0.75, s); attach(char, bone, m, p, new THREE.Euler(Math.PI / 2, 0, 0));
    const knot = p.clone().add(new THREE.Vector3(0.12 * s, 0, 0.07 * s));
    attach(char, bone, sc(new THREE.Mesh(geo('sashKnot', () => new THREE.SphereGeometry(0.035, 8, 6)), mat(A.sash ?? 0x7a2e1a)), s, 1, 0.8), knot);
    for (const [k, len, rz] of [[0, 0.5, 0.18], [1, 0.4, 0.38]]) {
      const t = new THREE.Mesh(geo('sashTail' + k, () => { const g = new THREE.PlaneGeometry(0.075, len, 1, 5); g.translate(0, -len / 2, 0); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = -P.getY(i) / len; P.setX(i, P.getX(i) * (1 + y * 0.6)); P.setZ(i, Math.sin(y * 3 + k) * 0.03); } return g; }), mat(A.sash ?? 0x7a2e1a));
      t.material.side = THREE.DoubleSide; t.scale.setScalar(s); attach(char, bone, t, knot.clone().add(new THREE.Vector3(0.01 * k, -0.01, 0)), new THREE.Euler(0.1, 0.4, rz));
    }
  },
  braid(char, A) {      // one long braid from the back of the head down between the shoulder blades
    const B = char.bones, s = S(char); if (!B.head) return; const hm = mat(A.hair ?? 0x2a1a12, 'fur');
    const p0 = bonePos(char, B.head); p0.y += 0.02 * s; p0.z -= 0.09 * s;
    for (let i = 0; i < 11; i++) { const k = i / 10, r = (0.032 - k * 0.014) * s;
      const q = p0.clone().add(new THREE.Vector3(0, -k * 0.42 * s, -Math.sin(k * 1.6) * 0.05 * s));
      attach(char, B.head, sc(new THREE.Mesh(geo('braidBead', () => new THREE.SphereGeometry(1, 8, 6)), hm), r / s * s, 1, 1.35), q); }
    attach(char, B.head, sc(new THREE.Mesh(geo('braidTie', () => new THREE.CylinderGeometry(0.014, 0.014, 0.02, 8)), mat(A.metal ?? 0x7fc0ff, 'metal')), s), p0.clone().add(new THREE.Vector3(0, -0.4 * s, -0.04 * s)));
  },
  pendant(char, A) {    // a cloth choker with a carved blue stone
    const B = char.bones, s = S(char); if (!B.neck) return;
    const p = bonePos(char, B.neck); p.y += 0.0 * s;
    attach(char, B.neck, sc(new THREE.Mesh(geo('choker', () => new THREE.TorusGeometry(0.058, 0.009, 5, 22)), mat(0x1a2a3a)), s, 1.05, 1), p, new THREE.Euler(Math.PI / 2 + 0.25, 0, 0));
    attach(char, B.neck, sc(new THREE.Mesh(geo('pendStone', () => new THREE.CylinderGeometry(0.016, 0.016, 0.006, 14)), new THREE.MeshStandardMaterial({ color: 0x5ab0e8, emissive: 0x103050, emissiveIntensity: 0.4, roughness: 0.3, metalness: 0.2 })), s), p.clone().add(new THREE.Vector3(0, -0.02 * s, 0.06 * s)), new THREE.Euler(Math.PI / 2 - 0.2, 0, 0));
  },
  bracers(char, A) {    // leather guards on both forearms
    const s = S(char);
    for (const side of ['L', 'R']) {
      const f = char.arm[side]?.b, h = char.arm[side]?.c; if (!f || !h) continue;
      const a = bonePos(char, f), b = bonePos(char, h), mid = a.clone().lerp(b, 0.62), dir = b.clone().sub(a).normalize();
      const m = new THREE.Mesh(geo('bracer', () => new THREE.CylinderGeometry(0.05, 0.056, 0.14, 10)), mat(A.bracer ?? 0x6a5236, 'armor'));
      m.scale.setScalar(s); const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir);
      attach(char, f, m, mid, new THREE.Euler().setFromQuaternion(q));
    }
  },
  tail(char, A) {       // hair pulled back into one short tail at the crown
    const B = char.bones, s = S(char); if (!B.head) return; const hm = mat(A.hair ?? 0x1a120c, 'fur');
    const p = bonePos(char, B.head); p.y += 0.15 * s; p.z -= 0.07 * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('tlKnot', () => new THREE.SphereGeometry(0.045, 10, 8)), hm), s, 1, 1.2), p);
    const t = new THREE.Mesh(geo('tlTail', () => { const g = new THREE.CylinderGeometry(0.022, 0.006, 0.15, 8, 4); g.translate(0, -0.075, 0); const P = g.attributes.position; for (let i = 0; i < P.count; i++) { const y = P.getY(i); P.setZ(i, P.getZ(i) - 0.8 * y * y); } g.computeVertexNormals(); return g; }), hm);
    attach(char, B.head, sc(t, s), p.clone().add(new THREE.Vector3(0, 0.01, -0.02 * s)), new THREE.Euler(0.9, 0, 0));
  },
  beard(char, A) {      // a neat, full grey beard that follows the jaw, a short point at the chin, a soft moustache
    const B = char.bones, s = S(char); if (!B.head || !B.eyeL) return; const bm = mat(A.beard ?? 0x9a968e, 'fur'); bm.side = THREE.DoubleSide;
    const eL = bonePos(char, B.eyeL), eR = B.eyeR ? bonePos(char, B.eyeR) : eL.clone(), mid = eL.clone().add(eR).multiplyScalar(0.5), hd = bonePos(char, B.head);
    const fwd = mid.clone().sub(hd); fwd.y = 0; fwd.normalize(); const yaw = Math.atan2(fwd.x, fwd.z);
    // (the head model has its own beard, washed grey with the hair) - only a short, neat point under the chin, close to the skin
    const c = mid.clone().addScaledVector(fwd, 0.0 * s); c.y -= 0.135 * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('beardPt', () => { const g = new THREE.SphereGeometry(1, 14, 10); const P = g.attributes.position;
      for (let k = 0; k < P.count; k++) { const y = P.getY(k); if (y < 0) { const t = -y; P.setX(k, P.getX(k) * (1 - 0.55 * t)); P.setZ(k, P.getZ(k) * (1 - 0.4 * t)); } }
      g.scale(0.03, 0.04, 0.022); g.computeVertexNormals(); return g; }), bm), s), c, new THREE.Euler(0.15, yaw, 0));
    // the moustache: a soft arc over the mouth, drooping into the beard at both ends
    const mo = mid.clone().addScaledVector(fwd, 0.004 * s); mo.y -= 0.07 * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('mous', () => { const g = new THREE.TorusGeometry(0.022, 0.005, 6, 14, Math.PI); g.scale(1.1, 0.7, 0.8); return g; }), bm), s), mo, new THREE.Euler(0, yaw, 0));
  },
  longBeard(char, A) {  // an old master's beard: long, full and white, flowing from the jaw down over the chest, with long moustache tails
    const B = char.bones, s = S(char); if (!B.head || !B.eyeL) return; const bm = mat(A.beard ?? 0xe4e0d8, 'fur'); bm.side = THREE.DoubleSide;
    const eL = bonePos(char, B.eyeL), eR = B.eyeR ? bonePos(char, B.eyeR) : eL.clone(), mid = eL.clone().add(eR).multiplyScalar(0.5), hd = bonePos(char, B.head);
    const fwd = mid.clone().sub(hd); fwd.y = 0; fwd.normalize(); const yaw = Math.atan2(fwd.x, fwd.z);
    // the beard: wide at the jaw, narrowing to a soft point a hand's length below the chin, curving a little forward
    const c = mid.clone().addScaledVector(fwd, (A.beardF || 0) * 0.5 * s - 0.01 * s); c.y -= (A.beardF ? 0.088 : 0.1) * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('beardLong', () => { const g = new THREE.CylinderGeometry(0.058, 0.004, 0.26, 16, 10, true); g.translate(0, -0.13, 0); const P = g.attributes.position;
      for (let k = 0; k < P.count; k++) { const y = -P.getY(k) / 0.26, x = P.getX(k), z = P.getZ(k);
        P.setX(k, x * (1 + 0.25 * Math.sin(y * Math.PI) )); P.setZ(k, z * (0.62 - 0.2 * y) + 0.035 * y * y + 0.012 * Math.sin(x * 60)); }
      g.computeVertexNormals(); return g; }), bm), s, 1, A.beardLen || 1), c, new THREE.Euler(0.12, yaw, 0));
    // a full moustache whose ends hang down past the chin
    const mo = mid.clone().addScaledVector(fwd, (0.006 + (A.beardF || 0)) * s); mo.y -= (A.beardF ? 0.062 : 0.072) * s;   // beardF: how far this face's lips stand out in front of the eyes
    if (A.beardF) {   // a full moustache: two thick locks from under the nose, sweeping out past the corners of the mouth and down into the beard
      const r = new THREE.Vector3(fwd.z, 0, -fwd.x);
      for (const sd of [-1, 1]) {
        const lobe = new THREE.Mesh(geo('mousLobe' + sd, () => { const c = new THREE.CatmullRomCurve3([[0, 0, 0], [0.013, 0.001, 0.002], [0.026, -0.006, -0.003], [0.035, -0.022, -0.01], [0.038, -0.05, -0.012], [0.034, -0.085, -0.004]].map(([x, y, z]) => new THREE.Vector3(x * sd, y, z))), g = new THREE.TubeGeometry(c, 18, 1, 8), P = g.attributes.position, N = g.attributes.normal;
          for (let i = 0; i <= 18; i++) { const u = i / 18, q = c.getPointAt(u), w = 0.0085 * Math.sin(Math.PI * Math.min(1, 0.28 + u * 0.72)) + 0.0012; for (let j = 0; j <= 8; j++) { const k = i * 9 + j; P.setXYZ(k, q.x + N.getX(k) * w, q.y + N.getY(k) * w, q.z + N.getZ(k) * w); } } g.computeVertexNormals(); return g; }), bm);
        attach(char, B.head, sc(lobe, s), mo.clone().addScaledVector(r, 0.001 * s * sd), new THREE.Euler(0, yaw, 0));
      }
    } else for (const sd of [-1, 1]) {
      const t = new THREE.Mesh(geo('mousTail', () => { const g = new THREE.CylinderGeometry(0.008, 0.002, 0.14, 6, 6); g.translate(0, -0.07, 0); const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const y = -P.getY(k); P.setX(k, P.getX(k) + 0.3 * y * y); } g.computeVertexNormals(); return g; }), bm);
      const at = mo.clone(); const r = new THREE.Vector3(fwd.z, 0, -fwd.x); at.addScaledVector(r, 0.018 * s * sd);
      attach(char, B.head, sc(t, s), at, new THREE.Euler(0, yaw + (sd > 0 ? 0 : Math.PI), -0.15));
    }
    if (!A.beardF) attach(char, B.head, sc(new THREE.Mesh(geo('mous', () => { const g = new THREE.TorusGeometry(0.022, 0.005, 6, 14, Math.PI); g.scale(1.1, 0.7, 0.8); return g; }), bm), s * 1.15), mo, new THREE.Euler(0, yaw, 0));
    // heavy white brows
    for (const e of [eL, eR]) { const b = e.clone().addScaledVector(fwd, 0.012 * s); b.y += 0.026 * s;
      attach(char, B.head, sc(new THREE.Mesh(geo('brow', () => { const g = new THREE.CapsuleGeometry(0.006, 0.026, 3, 6); g.rotateZ(Math.PI / 2); return g; }), bm), s), b, new THREE.Euler(0, yaw, 0)); }
  },
  collar(char, A) {     // a high stiff collar edged in gold
    const B = char.bones, s = S(char); if (!B.neck) return;
    const p = bonePos(char, B.neck); p.y -= 0.01 * s;
    attach(char, B.spine2 || B.neck, sc(new THREE.Mesh(geo('collarC', () => new THREE.CylinderGeometry(0.075, 0.09, 0.07, 18, 1, true)), mat(A.collar ?? 0x3a0c0a)), s), p);
    attach(char, B.spine2 || B.neck, sc(new THREE.Mesh(geo('collarR', () => new THREE.TorusGeometry(0.075, 0.006, 4, 22)), mat(A.metal ?? 0xc89a3a, 'metal')), s), p.clone().add(new THREE.Vector3(0, 0.035 * s, 0)), new THREE.Euler(Math.PI / 2, 0, 0));
  },

  // ---- the armies of the Cinder Throne ----
  spikePauldrons(char, A) {   // angular black shoulder plates rising to a sharp point, edged in red
    const s = S(char);
    for (const side of ['L', 'R']) {
      const up = char.arm[side]?.a, cl = side === 'L' ? char.bones.clavL : char.bones.clavR; if (!up || !cl) continue;
      const sd = side === 'L' ? 1 : -1, p = bonePos(char, up); p.y += 0.055 * s;
      const plate = new THREE.Mesh(geo('spkPlate', () => { const g = new THREE.CylinderGeometry(0.05, 0.1, 0.07, 4, 1); g.rotateY(Math.PI / 4); g.scale(1.25, 1, 1); return g; }), mat(A.armor ?? 0x141010, 'armor'));
      plate.scale.setScalar(s); attach(char, cl, plate, p, new THREE.Euler(0, 0, sd * 0.45));
      const spike = new THREE.Mesh(geo('spkSpike', () => { const g = new THREE.ConeGeometry(0.045, 0.16, 4); g.translate(0, 0.08, 0); return g; }), mat(A.armor ?? 0x141010, 'armor'));
      spike.scale.setScalar(s); attach(char, cl, spike, p.clone().add(new THREE.Vector3(sd * 0.03 * s, 0.03 * s, 0)), new THREE.Euler(0, Math.PI / 4, sd * 0.75));
      const rim = new THREE.Mesh(geo('spkRim', () => { const g = new THREE.CylinderGeometry(0.103, 0.103, 0.014, 4, 1, true); g.rotateY(Math.PI / 4); g.scale(1.25, 1, 1); return g; }), mat(A.trim ?? 0xa0140e));
      rim.material.side = THREE.DoubleSide; rim.scale.setScalar(s); attach(char, cl, rim, p.clone().add(new THREE.Vector3(0, -0.035 * s, 0)), new THREE.Euler(0, 0, sd * 0.45));
    }
  },
  flameEmblem(char, A) {      // the Throne's sign on the chest: a yellow flame
    const B = char.bones, s = S(char); if (!B.spine2) return;
    let fwd = new THREE.Vector3(0, 0, 1);
    if (B.eyeL && B.head) { const eL = bonePos(char, B.eyeL), eR = B.eyeR ? bonePos(char, B.eyeR) : eL.clone(); const f = eL.add(eR).multiplyScalar(0.5).sub(bonePos(char, B.head)).setY(0); if (f.lengthSq() > 1e-6) fwd = f.normalize(); }
    const p = bonePos(char, B.spine2); p.y -= 0.02 * s; p.addScaledVector(fwd, 0.135 * s);
    const tex = geo('flameTex', () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#f2c230'; x.strokeStyle = '#7a4a08'; x.lineWidth = 4;
      x.beginPath(); x.moveTo(64, 8); x.bezierCurveTo(78, 40, 104, 52, 100, 84); x.bezierCurveTo(98, 108, 80, 120, 64, 120); x.bezierCurveTo(48, 120, 30, 108, 28, 84); x.bezierCurveTo(26, 64, 44, 56, 48, 34); x.bezierCurveTo(54, 50, 58, 56, 62, 60); x.bezierCurveTo(64, 40, 60, 24, 64, 8); x.closePath(); x.fill(); x.stroke();
      x.fillStyle = '#5a0c08'; x.beginPath(); x.moveTo(64, 70); x.bezierCurveTo(74, 86, 78, 96, 64, 108); x.bezierCurveTo(50, 96, 54, 86, 64, 70); x.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
    const m = new THREE.Mesh(geo('flameG', () => new THREE.PlaneGeometry(0.09, 0.09)), new THREE.MeshStandardMaterial({ map: tex, transparent: true, alphaTest: 0.3, roughness: 0.5, metalness: 0.3, emissive: 0x3a2a00, polygonOffset: true, polygonOffsetFactor: -4 }));
    m.scale.setScalar(s); m.position.copy(p); m.lookAt(p.clone().add(fwd)); attach(char, B.spine2, m, p, m.rotation.clone()); m.castShadow = false;
  },
  tag(char, A) {              // a yellow name sign floating over the head ("אומת האש")
    const B = char.bones, s = S(char); if (!B.head) return;
    const text = A.tagText || 'אומת האש', key = 'tagTex' + text;
    const tex = geo(key, () => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.direction = 'rtl'; x.textAlign = 'center'; x.textBaseline = 'middle';
      x.font = 'bold 64px "Rubik", "Arial Hebrew", Arial, sans-serif'; x.lineWidth = 10; x.strokeStyle = 'rgba(40,8,4,0.9)'; x.strokeText(text, 256, 66); x.fillStyle = '#ffd23a'; x.fillText(text, 256, 66);
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t; });
    const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, transparent: true, depthWrite: false }));
    sp.onBeforeRender = () => { sp.material.opacity = SIGN.show ? 1 : 0; };
    sp.scale.set(0.9 * s, 0.225 * s, 1); const p = bonePos(char, B.head); p.y += 0.42 * s;
    attach(char, B.head, sp, p); sp.castShadow = false; sp.renderOrder = 5;
  },
  wideHat(char, A) {     // a woven sun hat
    const B = char.bones, s = S(char); if (!B.head) return;
    const p = bonePos(char, B.head); p.y += 0.17 * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('wHat', () => new THREE.ConeGeometry(0.27, 0.13, 20, 1, true)), mat(A.hat ?? 0xc8b07a, 'straw')), s), p);
    attach(char, B.head, sc(new THREE.Mesh(geo('wHatIn', () => new THREE.CylinderGeometry(0.1, 0.105, 0.05, 16)), mat(A.hat ?? 0xc8b07a, 'straw')), s), p.clone().add(new THREE.Vector3(0, -0.04 * s, 0)));
  },
  cap(char, A) {         // a soft merchant's cap
    const B = char.bones, s = S(char); if (!B.head) return;
    const p = bonePos(char, B.head); p.y += 0.12 * s;
    attach(char, B.head, sc(new THREE.Mesh(geo('cap', () => new THREE.CylinderGeometry(0.1, 0.108, 0.07, 14)), mat(A.hat ?? 0x2e4a22)), s), p);
  },
};
function sc(m, s, sx = 1, sy = 1) { m.scale.set(s * sx, s * sy, s * sx); return m; }
function mergeAll(parts) {
  let n = 0; for (const g of parts) n += g.index ? g.index.count : g.attributes.position.count;
  const pos = [], nor = [];
  for (const g0 of parts) { const g = g0.index ? g0.toNonIndexed() : g0; pos.push(...g.attributes.position.array); nor.push(...g.attributes.normal.array); }
  const out = new THREE.BufferGeometry(); out.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); out.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return out;
}
