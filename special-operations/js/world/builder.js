// Static geometry builder: every box / shape is collected per material and merged into one mesh per material at the
// end (few draw calls for thousands of parts), with world-scaled UVs, and optionally registered as a collider.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { pbr, TEX } from './textures.js';
const pbrMap = (k) => TEX[k]().map;

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
export class Builder {
  constructor(scene, physics) {
    this.scene = scene; this.physics = physics; this.parts = new Map(); this.mats = {}; this.panes = []; this.doors = [];
  }
  mat(key) {
    if (this.mats[key]) return this.mats[key];
    const M = MATS[key]; if (!M) throw new Error('no material ' + key);
    return (this.mats[key] = M());
  }
  // add a geometry (already in local units) with a transform
  geo(matKey, g, x = 0, y = 0, z = 0, ry = 0, rx = 0, rz = 0, sx = 1, sy = 1, sz = 1) {
    _e.set(rx, ry, rz, 'YXZ'); _q.setFromEuler(_e); _p.set(x, y, z); _s.set(sx, sy, sz);
    _m.compose(_p, _q, _s); g = g.index ? g.toNonIndexed() : g.clone(); g.applyMatrix4(_m);
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'uv'].includes(k)) g.deleteAttribute(k);
    if (!g.attributes.uv) g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
    let L = this.parts.get(matKey); if (!L) this.parts.set(matKey, L = []); L.push(g);
    return g;
  }
  // a box with world-scale UVs; collide: register in physics (o.mat = sound/impact material)
  box(matKey, x, y, z, w, h, d, yaw = 0, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv, pos = g.attributes.position, nor = g.attributes.normal, sc = o.uv ?? UVS[matKey] ?? 2;
    for (let i = 0; i < pos.count; i++) {
      const px = pos.getX(i) + (o.uvOff ? x : 0), py = pos.getY(i) + y, pz = pos.getZ(i) + (o.uvOff ? z : 0), nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
      if (ny > 0.5) uv.setXY(i, px / sc, pz / sc); else if (nx > 0.5) uv.setXY(i, pz / sc, py / sc); else uv.setXY(i, px / sc, py / sc);
    }
    this.geo(matKey, g, x, y, z, yaw);
    if (o.collide !== false && this.physics) this.physics.add(x, y, z, w / 2, h / 2, d / 2, yaw, { mat: o.pmat || PMAT[matKey] || 'concrete', walk: o.walk, cover: o.cover, tag: o.tag });
  }
  // a wall from (x0,z0) to (x1,z1) with optional openings [{at (m from start), w, h, sill}] - doors and windows
  wall(matKey, x0, z0, x1, z1, y0, h, th, holes = [], o = {}) {
    const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), dx = (x1 - x0) / L, dz = (z1 - z0) / L;
    const seg = (a, b, yb, ht) => { if (b - a < 0.01 || ht < 0.01) return; const m = (a + b) / 2; this.box(matKey, x0 + dx * m, yb + ht / 2, z0 + dz * m, b - a, ht, th, yaw, o); };
    const hs = [...holes].sort((p, q) => p.at - q.at); let cur = 0;
    for (const H of hs) {
      const a = H.at - H.w / 2, b = H.at + H.w / 2, sill = H.sill || 0;
      seg(cur, a, y0, h);
      // a doorway (on the floor, a person's height): remembered for the walking map, so people find their way through it
      if (sill < 0.3 && H.h >= 1.8) { const m = (a + b) / 2; (this.physics.gaps ||= []).push({ x: x0 + dx * m, z: z0 + dz * m, y: y0 + sill, ux: dx, uz: dz, nx: -dz, nz: dx, w: H.w, th }); }
      if (sill > 0) seg(a, b, y0, sill);
      seg(a, b, y0 + sill + H.h, h - sill - H.h);
      if (H.frame && o.frame !== false) {   // dark recess inside a window (glassless) / door frame
        const m = (a + b) / 2; this.box(H.frame, x0 + dx * m, y0 + sill + H.h + 0.04, z0 + dz * m, b - a + 0.12, 0.08, th + 0.06, yaw, { collide: false });
      }
      // a glass pane in the window: drawn as one instance of the town's glass, shot through and shattered (Ballistics)
      if (H.glass) { const m = (a + b) / 2; this.box(H.frame || 'metalDark', x0 + dx * m, y0 + sill - 0.03, z0 + dz * m, b - a + 0.06, 0.06, th + 0.08, yaw, { collide: false }); this.panes.push({ x: x0 + dx * m, y: y0 + sill + H.h / 2, z: z0 + dz * m, ux: dx, uz: dz, nx: -dz, nz: dx, hw: (b - a) / 2, hh: H.h / 2, yaw, broken: false }); }
      // a door leaf in the doorway (closed; kicked in / blown open in the game - see game/doors.js)
      if (H.leaf) { const m = (a + b) / 2, w = H.w - 0.06, hx = x0 + dx * (m - w / 2), hz = z0 + dz * (m - w / 2);
        const D = { x: x0 + dx * m, z: z0 + dz * m, y: y0, w, h: H.h - 0.04, th: 0.06, yaw, hx, hz, ux: dx, uz: dz, nx: -dz, nz: dx, ang: 0, want: 0, open: false };
        D.box = this.physics.add(D.x, y0 + D.h / 2, D.z, w / 2, D.h / 2, 0.05, yaw, { mat: 'wood', walk: false, tag: 'door' }); D.box.door = D; this.doors.push(D); }
      cur = b;
    }
    seg(cur, L, y0, h);
  }
  finish() {
    for (const [k, L] of this.parts) {
      const g = mergeGeometries(L, false); if (!g) continue; L.forEach((x) => x.dispose());
      g.computeBoundingSphere();
      const mesh = new THREE.Mesh(g, this.mat(k)); mesh.castShadow = !NOSHADOW.has(k); mesh.receiveShadow = true; mesh.name = 'static:' + k;
      this.scene.add(mesh);
    }
    this.parts.clear(); this.finishDoors();
    // all the window glass: one instanced mesh; a shattered pane is scaled to nothing
    if (this.panes.length && !this.glassMesh) {
      const P = this.panes, m = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ color: 0x9fb3bc, metalness: 0.15, roughness: 0.04, transparent: true, opacity: 0.32, side: THREE.DoubleSide, depthWrite: false, envMapIntensity: 1.6 }), P.length);
      P.forEach((p, i) => { p.i = i; _e.set(0, p.yaw, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(p.x, p.y, p.z); _s.set(p.hw * 2, p.hh * 2, 1); _m.compose(_p, _q, _s); m.setMatrixAt(i, _m); });
      m.instanceMatrix.needsUpdate = true; m.computeBoundingSphere(); m.renderOrder = 2; m.name = 'glass'; this.scene.add(m); this.glassMesh = m;
    }
  }
  // door leaves: one instanced mesh (a dark wooden door with a metal handle strip) - each swings on its hinge
  finishDoors() {
    if (!this.doors.length || this.doorMesh) return;
    const g = new THREE.BoxGeometry(1, 1, 1).translate(0.5, 0.5, 0), uv = g.attributes.uv;
    const m = new THREE.InstancedMesh(g, pbr('wood', { color: 0x6e4a30, roughness: 0.75 }), this.doors.length);
    m.castShadow = true; m.receiveShadow = true; m.name = 'doors'; this.doorMesh = m;
    this.doors.forEach((d, i) => { d.i = i; this.setDoor(d, 0); });
    m.computeBoundingSphere(); this.scene.add(m);
  }
  setDoor(d, ang) {
    d.ang = ang; _e.set(0, d.yaw + ang, 0, 'YXZ'); _q.setFromEuler(_e); _p.set(d.hx, d.y, d.hz); _s.set(d.w, d.h, d.th);
    _m.compose(_p, _q, _s); this.doorMesh.setMatrixAt(d.i, _m); this.doorMesh.instanceMatrix.needsUpdate = true;
  }
  // shatter a pane (bullet, blast): it disappears from the instanced glass
  breakPane(p) { if (p.broken) return; p.broken = true; _m.makeScale(0, 0, 0); this.glassMesh.setMatrixAt(p.i, _m); this.glassMesh.instanceMatrix.needsUpdate = true; }
}
const UVS = { plaster: 3.5, plasterR: 3.5, plasterW: 3, tan: 3, concreteDark: 3, concrete: 2.5 };
const NOSHADOW = new Set(['decal', 'glow', 'screen', 'lamp', 'glass']);
// physics material for impacts / sounds
const PMAT = { hesco: 'sand', sandbag: 'sand', plaster: 'plaster', wood: 'wood', metal: 'metal', metalDark: 'metal', container: 'metal', containerG: 'metal', containerR: 'metal', containerB: 'metal', canvas: 'cloth', concrete: 'concrete', asphalt: 'concrete', glass: 'glass' };
const std = (o) => () => new THREE.MeshStandardMaterial(o);
export const MATS = {
  hesco: () => pbr('hesco', { normalScale: 1.4 }),
  hescoTop: () => pbr('sand', { color: 0xd8c4a0 }),
  sandbag: () => pbr('sandbag', { normalScale: 1.5 }),
  concrete: () => pbr('concrete'),
  concreteDark: () => pbr('concrete', { color: 0x8a8a86 }),
  asphalt: () => pbr('asphalt'),
  plaster: () => pbr('plaster', { normalScale: 1.2 }),
  plasterW: () => pbr('plaster', { color: 0xf2ebe0 }),
  plasterR: () => pbr('plaster', { color: 0xe7c2a0 }),
  wood: () => pbr('wood'),
  canvas: () => pbr('canvas', { side: THREE.DoubleSide }),
  container: () => pbr('metal', { color: 0xb49a72, metalness: 0.45 }),
  containerG: () => pbr('metal', { color: 0x6b7752, metalness: 0.45 }),
  containerR: () => pbr('metal', { color: 0x8d4a35, metalness: 0.45 }),
  containerB: () => pbr('metal', { color: 0x4f6478, metalness: 0.45 }),
  metal: () => pbr('metal', { color: 0x9a9a92, metalness: 0.7 }),
  metalDark: () => new THREE.MeshStandardMaterial({ color: 0x3a3b38, metalness: 0.7, roughness: 0.5 }),
  olive: () => pbr('metal', { color: 0x6d6a4c, metalness: 0.35 }),
  tan: () => pbr('metal', { color: 0xbca784, metalness: 0.3 }),
  tire: std({ color: 0x1b1b1b, roughness: 0.92 }),
  black: std({ color: 0x0c0c0c, roughness: 0.6 }),
  dark: std({ color: 0x050505, roughness: 1 }),          // shadowed openings
  winDark: () => new THREE.MeshStandardMaterial({ color: 0x1a2228, metalness: 0.55, roughness: 0.12, envMapIntensity: 1.4 }),   // window glass of the closed buildings (a reflective dark pane)
  glass: () => new THREE.MeshStandardMaterial({ color: 0x223038, metalness: 0.9, roughness: 0.08, transparent: true, opacity: 0.55 }),
  screen: () => new THREE.MeshStandardMaterial({ color: 0x0a1a12, emissive: 0x3fbf7f, emissiveIntensity: 1.3, roughness: 0.3 }),
  screenB: () => new THREE.MeshStandardMaterial({ color: 0x0a0f1a, emissive: 0x4f8fdf, emissiveIntensity: 1.3, roughness: 0.3 }),
  lamp: () => new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xfff0c8, emissiveIntensity: 3 }),
  red: std({ color: 0x8c2a22, roughness: 0.6 }),
  white: std({ color: 0xe6e3da, roughness: 0.7 }),
  yellow: std({ color: 0xd3a521, roughness: 0.6 }),
  rug: () => { const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#7a2420'; x.fillRect(0, 0, 128, 128); x.strokeStyle = '#d8b46a'; x.lineWidth = 6; x.strokeRect(10, 10, 108, 108); x.strokeStyle = '#1e2a4a'; x.lineWidth = 4; x.strokeRect(22, 22, 84, 84); for (let i = 0; i < 6; i++) { x.fillStyle = i % 2 ? '#d8b46a' : '#1e2a4a'; x.beginPath(); x.moveTo(64, 34 + i * 4); x.lineTo(94 - i * 4, 64); x.lineTo(64, 94 - i * 4); x.lineTo(34 + i * 4, 64); x.fill(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 1 }); },
  cushion: std({ color: 0x5c3b2a, roughness: 1 }),
  cloth: std({ color: 0x8a7a60, roughness: 1, side: THREE.DoubleSide }),
  map: () => { const c = document.createElement('canvas'); c.width = 512; c.height = 256; const x = c.getContext('2d'); x.fillStyle = '#d9cfb0'; x.fillRect(0, 0, 512, 256); for (let i = 0; i < 40; i++) { x.strokeStyle = `rgba(120,90,50,${0.2 + Math.random() * 0.3})`; x.beginPath(); x.arc(Math.random() * 512, Math.random() * 256, 10 + Math.random() * 60, 0, 7); x.stroke(); } x.strokeStyle = '#333'; x.lineWidth = 0.5; for (let i = 0; i < 512; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i, 256); x.stroke(); } for (let i = 0; i < 256; i += 32) { x.beginPath(); x.moveTo(0, i); x.lineTo(512, i); x.stroke(); } x.strokeStyle = '#c0392b'; x.lineWidth = 3; x.beginPath(); x.moveTo(250, 220); x.lineTo(262, 150); x.lineTo(280, 60); x.stroke(); x.fillStyle = '#2255aa'; x.beginPath(); x.arc(280, 52, 8, 0, 7); x.fill(); x.fillStyle = '#c0392b'; x.font = 'bold 16px sans-serif'; x.fillText('OBJ HAWK', 292, 50); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); },
  flagIL: () => { const c = document.createElement('canvas'); c.width = 220; c.height = 160; const x = c.getContext('2d'); x.fillStyle = '#fff'; x.fillRect(0, 0, 220, 160); x.fillStyle = '#0038b8'; x.fillRect(0, 15, 220, 25); x.fillRect(0, 120, 220, 25); x.strokeStyle = '#0038b8'; x.lineWidth = 6; const tri = (s) => { x.beginPath(); x.moveTo(110, 80 - 30 * s); x.lineTo(110 + 26, 80 + 15 * s); x.lineTo(110 - 26, 80 + 15 * s); x.closePath(); x.stroke(); }; tri(1); tri(-1); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9, side: THREE.DoubleSide }); },
  camoNet: () => { const m = new THREE.MeshStandardMaterial({ map: pbrMap('camoNet'), alphaTest: 0.45, alphaToCoverage: true, side: THREE.DoubleSide, roughness: 1 }); return m; },
  heliBody: () => pbr('metal', { color: 0x56583f, metalness: 0.25 }),
  palmTrunk: () => pbr('wood', { color: 0x9a8566 }),
  leaf: () => { const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d'); x.strokeStyle = '#5b6a2e'; x.lineWidth = 3; x.beginPath(); x.moveTo(32, 256); x.quadraticCurveTo(36, 120, 32, 0); x.stroke(); for (let i = 0; i < 46; i++) { const y = 250 - i * 5.4, w = 30 * Math.sin((i / 46) * Math.PI) + 4; const g = 90 + Math.random() * 40; x.strokeStyle = `rgb(${g * 0.75},${g},${g * 0.45})`; x.lineWidth = 2; x.beginPath(); x.moveTo(33, y); x.lineTo(33 - w, y - 10); x.moveTo(33, y); x.lineTo(33 + w, y - 10); x.stroke(); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 0.9 }); },
  stripe: () => { const c = document.createElement('canvas'); c.width = 64; c.height = 8; const x = c.getContext('2d'); for (let i = 0; i < 8; i++) { x.fillStyle = i % 2 ? '#c92a1e' : '#f2efe6'; x.fillRect(i * 8, 0, 8, 8); } const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.6 }); },
  helipad: () => { const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d'); x.fillStyle = '#7d7a72'; x.fillRect(0, 0, 512, 512); for (let i = 0; i < 4000; i++) { x.fillStyle = `rgba(${Math.random() > 0.5 ? 255 : 0},${Math.random() > 0.5 ? 255 : 0},0,0.04)`; x.fillRect(Math.random() * 512, Math.random() * 512, 3, 3); } x.strokeStyle = '#e8e0c8'; x.lineWidth = 14; x.beginPath(); x.arc(256, 256, 200, 0, 7); x.stroke(); x.fillStyle = '#e8e0c8'; x.fillRect(176, 146, 34, 220); x.fillRect(302, 146, 34, 220); x.fillRect(176, 240, 160, 32); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.9 }); },
  sign: () => { const c = document.createElement('canvas'); c.width = 512; c.height = 128; const x = c.getContext('2d'); x.fillStyle = '#2f3a22'; x.fillRect(0, 0, 512, 128); x.strokeStyle = '#d6b15e'; x.lineWidth = 6; x.strokeRect(8, 8, 496, 112); x.fillStyle = '#f2efe6'; x.font = 'bold 44px sans-serif'; x.textAlign = 'center'; x.fillText('בסיס גדעון', 256, 62); x.font = '24px sans-serif'; x.fillStyle = '#d6b15e'; x.fillText('FOB GIDEON — יחידה 7', 256, 100); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.7 }); },
};
