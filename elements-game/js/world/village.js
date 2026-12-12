// Built places, all original designs: the village of Lumenreach (timber-framed stone houses with upturned tiled roofs,
// the Keeper's hall, a well, market stalls, lanterns that light at night, element banners), the Circle of Four training
// grounds (stone plaza with four elemental monoliths and training targets), the Old Pier on the lake and the ruins of
// the Broken Shrine. Every building is solid (collision boxes, walkable floors and steps).
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLACES } from './layout.js';

export const ELEMENT_COLORS = { water: 0x3fa9ff, fire: 0xff6a1f, earth: 0x9bd14a, air: 0xe8f4ff };

// world-scaled box uvs (texture repeats every `tile` metres on each face)
// A built thing made of many small static parts (a house: ~80-170 boxes, but only ~11 materials) is drawn as one
// mesh per material (and shadow setting) instead of one per part - identical on screen, a fraction of the draw calls
// (the village used to cost ~1000 draw calls a frame plus ~600 more in the shadow pass).
export function mergeStatic(g) {
  g.updateMatrix(); const buckets = new Map(), drop = [];
  for (const o of g.children) {
    if (!o.isMesh || o.children.length || Array.isArray(o.material)) continue;
    o.updateMatrix(); let geo = o.geometry.clone().applyMatrix4(o.matrix);
    for (const k of Object.keys(geo.attributes)) if (!['position', 'normal', 'uv'].includes(k)) geo.deleteAttribute(k);
    if (!geo.attributes.uv || !geo.attributes.normal) continue;
    if (geo.index) geo = geo.toNonIndexed();
    geo.morphAttributes = {};
    const key = o.material.uuid + (o.castShadow ? 's' : '') + (o.receiveShadow ? 'r' : '');
    (buckets.get(key) || buckets.set(key, { mat: o.material, cast: o.castShadow, recv: o.receiveShadow, geos: [] }).get(key)).geos.push(geo);
    drop.push(o);
  }
  const merged = [];
  for (const b of buckets.values()) {
    const geo = mergeGeometries(b.geos, false); b.geos.forEach((x) => x.dispose());
    if (!geo) { merged.forEach((m) => m.geometry.dispose()); return; }   // something did not fit: keep the parts as they are
    const m = new THREE.Mesh(geo, b.mat); m.castShadow = b.cast; m.receiveShadow = b.recv; merged.push(m);
  }
  for (const o of drop) { g.remove(o); o.geometry.dispose(); }
  for (const m of merged) g.add(m);
}
export function boxGeo(w, h, d, tile = 2) {
  const g = new THREE.BoxGeometry(w, h, d), uv = g.attributes.uv;
  const dims = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let f = 0; f < 6; f++) for (let k = 0; k < 4; k++) { const i = f * 4 + k; uv.setXY(i, uv.getX(i) * dims[f][0] / tile, uv.getY(i) * dims[f][1] / tile); }
  return g;
}
export function cylGeo(rt, rb, h, seg, tile = 2, open = false) {
  const g = new THREE.CylinderGeometry(rt, rb, h, seg, 1, open), uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * 2 * rb / tile, uv.getY(i) * h / tile);
  return g;
}

export class Village {
  constructor(game) {
    this.game = game; this.scene = game.scene; this.col = game.collision; this.T = game.terrain;
    const tx = game.textures;
    const S = tx.get('stone'), R = tx.get('roof'), P = tx.get('plaster'), W = tx.get('wood');
    this.M = {
      stone: new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normal, roughness: 0.92 }),
      roof: new THREE.MeshStandardMaterial({ map: R.map, normalMap: R.normal, roughness: 0.75 }),
      roofBlue: new THREE.MeshStandardMaterial({ map: R.map, normalMap: R.normal, roughness: 0.75, color: 0x7f9fc0 }),
      plaster: new THREE.MeshStandardMaterial({ map: P.map, normalMap: P.normal, roughness: 0.95 }),
      wood: new THREE.MeshStandardMaterial({ map: W.map, normalMap: W.normal, roughness: 0.8 }),
      beam: new THREE.MeshStandardMaterial({ map: W.map, normalMap: W.normal, roughness: 0.8, color: 0x5a4636 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x223040, roughness: 0.15, metalness: 0.3, emissive: 0xffa040, emissiveIntensity: 0 }),
      iron: new THREE.MeshStandardMaterial({ color: 0x2b2b2e, metalness: 0.85, roughness: 0.45 }),
      cloth: [0xa0352a, 0x2f6e8f, 0x6b8f3a, 0xd8c79a].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.9, side: THREE.DoubleSide })),
      lamp: new THREE.MeshStandardMaterial({ color: 0xffd9a0, emissive: 0xffa040, emissiveIntensity: 0 }),
      bright: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.6 }),
    };
    this.lanterns = []; this.windows = []; this.targets = []; this.spots = {}; this.monoliths = {};
    this.lights = []; for (let i = 0; i < (matchMedia('(pointer: coarse)').matches ? 2 : 5); i++) { const l = new THREE.PointLight(0xffa860, 0, 18, 2); this.scene.add(l); this.lights.push(l); }
    this.game.noGrow = [];
    this._village();
    this._circle();
    this._pier();
    this._shrine();
    this.lightTimer = 0;
  }
  add(mesh, shadow = true) { mesh.castShadow = shadow; mesh.receiveShadow = true; this.scene.add(mesh); return mesh; }
  ground(x, z) { return this.T.heightAt(x, z); }
  // ---------- a timber-framed house ----------
  house(x, z, yaw, w, d, opts = {}) {
    const g = new THREE.Group(), M = { ...this.M, ...(opts.mats || {}) }, rnd = mulberry32(Math.round(x * 13 + z * 7));
    const base = Math.min(this.ground(x - w / 2, z - d / 2), this.ground(x + w / 2, z + d / 2), this.ground(x - w / 2, z + d / 2), this.ground(x + w / 2, z - d / 2), this.ground(x, z)) - 0.3;
    const top = Math.max(this.ground(x - w / 2, z - d / 2), this.ground(x + w / 2, z + d / 2), this.ground(x - w / 2, z + d / 2), this.ground(x + w / 2, z - d / 2), this.ground(x, z));
    const floors = opts.floors || 1, fh = 3, plinth = top - base + 0.5;
    const m = (geo, mat, px, py, pz, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, mat); o.position.set(px, py, pz); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; g.add(o); return o; };
    // stone plinth and ground floor
    m(boxGeo(w + 0.3, plinth, d + 0.3, 2.2), M.stone, 0, plinth / 2, 0);
    const wallH = floors * fh, y0 = plinth;
    m(boxGeo(w, fh, d, 2.2), floors > 1 || opts.stoneGround ? M.stone : M.plaster, 0, y0 + fh / 2, 0);
    if (floors > 1) m(boxGeo(w + 0.4, fh * (floors - 1), d + 0.4, 2), M.plaster, 0, y0 + fh + fh * (floors - 1) / 2, 0);
    // timber frame: corner posts, floor bands, braces
    const bw = 0.2, ew = (floors > 1 ? 0.2 : 0) + w / 2, ed = (floors > 1 ? 0.2 : 0) + d / 2;
    const frameY0 = floors > 1 ? y0 + fh : y0, frameH = floors > 1 ? fh * (floors - 1) : fh;
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) m(boxGeo(bw, frameH, bw, 1), M.beam, sx * ew, frameY0 + frameH / 2, sz * ed);
    for (let f = 0; f <= (floors > 1 ? floors - 1 : 1); f++) {
      const by = frameY0 + f * fh - (f ? 0.1 : -0.1);
      m(boxGeo(w + (floors > 1 ? 0.45 : 0.05), 0.18, bw, 1), M.beam, 0, by, ed); m(boxGeo(w + (floors > 1 ? 0.45 : 0.05), 0.18, bw, 1), M.beam, 0, by, -ed);
      m(boxGeo(bw, 0.18, d + (floors > 1 ? 0.45 : 0.05), 1), M.beam, ew, by, 0); m(boxGeo(bw, 0.18, d + (floors > 1 ? 0.45 : 0.05), 1), M.beam, -ew, by, 0);
    }
    // vertical studs + diagonal braces on the long sides
    const studs = Math.max(2, Math.round(w / 1.6));
    for (let i = 1; i < studs; i++) { const sx = -w / 2 + (i / studs) * w; for (const sz of [-1, 1]) m(boxGeo(0.14, frameH - 0.2, 0.12, 1), M.beam, sx * (ew / (w / 2)), frameY0 + frameH / 2, sz * (ed + 0.02)); }
    for (const sz of [-1, 1]) for (const sx of [-1, 1]) { const L = Math.hypot(w / studs, frameH - 0.3); const b = m(boxGeo(0.12, L, 0.1, 1), M.beam, sx * (ew - w / studs / 2), frameY0 + frameH / 2, sz * (ed + 0.03)); b.rotation.z = sx * Math.atan2(w / studs, frameH - 0.3); }
    // windows (glow at night) and the door
    const winY = y0 + 1.6;
    const addWin = (px, py, pz, ry) => {
      const fr = m(boxGeo(0.95, 1.15, 0.12, 1), M.beam, px, py, pz, 0, ry); fr.castShadow = false;
      const gl = m(new THREE.PlaneGeometry(0.75, 0.95), M.glass, px + Math.sin(ry) * 0.07, py, pz + Math.cos(ry) * 0.07, 0, ry); gl.castShadow = false;
      const mul = m(boxGeo(0.06, 0.95, 0.06, 1), M.beam, px + Math.sin(ry) * 0.09, py, pz + Math.cos(ry) * 0.09, 0, ry); mul.castShadow = false;
      const sill = m(boxGeo(1.1, 0.08, 0.25, 1), M.stone, px + Math.sin(ry) * 0.1, py - 0.62, pz + Math.cos(ry) * 0.1, 0, ry);
      // flower box under some windows
      if (rnd() < 0.5) { m(boxGeo(0.9, 0.2, 0.22, 1), M.wood, px + Math.sin(ry) * 0.2, py - 0.78, pz + Math.cos(ry) * 0.2, 0, ry); for (let k = 0; k < 5; k++) { const fl = m(new THREE.SphereGeometry(0.07, 6, 4), this.M.cloth[(k + 1) % 4], px + Math.sin(ry) * 0.2 + Math.cos(ry) * (k - 2) * 0.17, py - 0.62, pz + Math.cos(ry) * 0.2 - Math.sin(ry) * (k - 2) * 0.17); fl.castShadow = false; } }
      this.windows.push(gl);
    };
    for (let f = 0; f < floors; f++) {
      const wy = winY + f * fh, n = Math.max(1, Math.floor(w / 3));
      for (let i = 0; i < n; i++) { const px = -w / 2 + (i + 0.5) * (w / n); if (f === 0 && Math.abs(px) < 1) continue; addWin(px, wy, d / 2 + (f ? 0.2 : 0) + 0.02, 0); addWin(px, wy, -d / 2 - (f ? 0.2 : 0) - 0.02, Math.PI); }
      if (d > 4) { addWin(w / 2 + (f ? 0.2 : 0) + 0.02, wy, 0, Math.PI / 2); addWin(-w / 2 - (f ? 0.2 : 0) - 0.02, wy, 0, -Math.PI / 2); }
    }
    m(boxGeo(1.25, 2.35, 0.15, 1), M.beam, 0, y0 + 1.15, d / 2 + 0.03);
    m(boxGeo(1.0, 2.15, 0.1, 1.2), M.wood, 0, y0 + 1.07, d / 2 + 0.08);
    const knob = m(new THREE.SphereGeometry(0.04, 8, 6), M.iron, 0.35, y0 + 1.05, d / 2 + 0.16);
    // steps up to the door
    const steps = Math.max(1, Math.ceil((plinth - 0.1) / 0.25));
    for (let s = 0; s < steps; s++) { const sh = plinth - s * 0.25; if (sh <= 0) break; m(boxGeo(1.6, 0.25, 0.4, 1), M.stone, 0, sh - 0.125 - (top - base) * 0, d / 2 + 0.35 + s * 0.4); }
    // roof: two slopes with overhang, gables, ridge, upturned eaves
    const rh = opts.roofH || Math.max(2.2, d * 0.55), oh = 0.7, slopeL = Math.hypot(d / 2 + oh, rh), ang = Math.atan2(rh, d / 2 + oh), roofY = y0 + wallH + (floors > 1 ? 0 : 0);
    const roofMat = opts.roofMat || (opts.blueRoof ? M.roofBlue : M.roof);
    for (const s of [-1, 1]) {
      const r = m(boxGeo(w + oh * 2 + (floors > 1 ? 0.4 : 0), 0.18, slopeL, 1.6), roofMat, 0, roofY + rh / 2 - 0.05, s * (d / 4 + oh / 2 - 0.1));
      r.rotation.x = s * ang;
      // upturned eave tips (a fantasy touch)
      const tip = m(boxGeo(w + oh * 2 + 0.6, 0.12, 0.6, 1.6), roofMat, 0, roofY - 0.18, s * (d / 2 + oh + 0.1)); tip.rotation.x = -s * 0.35;
    }
    const gable = new THREE.Shape(); gable.moveTo(-d / 2, 0); gable.lineTo(d / 2, 0); gable.lineTo(0, rh - 0.1); gable.lineTo(-d / 2, 0);
    for (const sx of [-1, 1]) { const gg = new THREE.ShapeGeometry(gable); const gm = m(gg, M.plaster, sx * (w / 2 + (floors > 1 ? 0.2 : 0)), roofY, 0, 0, sx * Math.PI / 2); gm.material = M.plaster; const uv = gg.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) / 2, uv.getY(i) / 2);
      m(boxGeo(0.16, rh, 0.16, 1), M.beam, sx * (w / 2 + 0.25), roofY + rh / 2 - 0.1, 0); }
    m(boxGeo(w + oh * 2 + 0.5, 0.25, 0.3, 1), M.beam, 0, roofY + rh, 0);
    // ridge end ornaments (carved spirals), chimney
    for (const sx of [-1, 1]) { const orn = m(new THREE.TorusGeometry(0.22, 0.06, 6, 12, Math.PI * 1.4), M.beam, sx * (w / 2 + oh + 0.25), roofY + rh + 0.2, 0, 0, Math.PI / 2); }
    if (opts.chimney !== false) { const cx = w / 2 - 0.9; m(boxGeo(0.8, rh + 1.6, 0.8, 1), M.stone, cx, roofY + rh * 0.5 + 0.6, -d / 4); this.smokes = this.smokes || []; g.updateMatrixWorld(); }
    mergeStatic(g);   // ~80-170 separate parts -> one mesh per material: the same house in a handful of draw calls
    g.position.set(x, base, z); g.rotation.y = yaw; this.scene.add(g); g.updateMatrixWorld(true);
    if (opts.chimney !== false) { const v = new THREE.Vector3(w / 2 - 0.9, roofY + rh + 1.5, -d / 4).applyMatrix4(g.matrixWorld); this.smokes.push(v); }
    // collision: walls (solid), and the steps
    this.col.addBox(x, z, w / 2 + 0.15, d / 2 + 0.15, yaw, base - 1, base + y0 + wallH + rh, 'house');
    const doorW = new THREE.Vector3(0, 0, d / 2 + 0.9).applyAxisAngle(new THREE.Vector3(0, 1, 0), yaw);
    this.game.noGrow.push([x, z, Math.max(w, d) * 0.8]);
    this.T.clearGrass(x, z, Math.max(w, d) * 0.75);
    return { g, door: new THREE.Vector3(x + doorW.x, top, z + doorW.z), top: base + y0 };
  }
  lantern(x, z, h = 2.6) {
    const y = this.ground(x, z), M = this.M, g = new THREE.Group();
    const post = new THREE.Mesh(cylGeo(0.07, 0.09, h, 8, 1), M.beam); post.position.y = h / 2; g.add(post);
    const arm = new THREE.Mesh(boxGeo(0.5, 0.06, 0.06, 1), M.iron); arm.position.set(0.22, h - 0.1, 0); g.add(arm);
    const cage = new THREE.Mesh(new THREE.CylinderGeometry(0.12, 0.16, 0.36, 6, 1, true), M.iron); cage.material = M.iron; cage.position.set(0.42, h - 0.4, 0); g.add(cage);
    const bulb = new THREE.Mesh(new THREE.SphereGeometry(0.1, 10, 8), M.lamp); bulb.position.set(0.42, h - 0.42, 0); g.add(bulb);
    const cap = new THREE.Mesh(new THREE.ConeGeometry(0.2, 0.18, 6), M.iron); cap.position.set(0.42, h - 0.14, 0); g.add(cap);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, y, z); this.scene.add(g);
    this.col.addCircle(x, z, 0.12, y, y + h, 'post');
    this.lanterns.push(new THREE.Vector3(x + 0.42, y + h - 0.42, z));
  }
  barrel(x, z) { const y = this.ground(x, z), b = new THREE.Mesh(cylGeo(0.32, 0.28, 0.9, 12, 1), this.M.wood); b.position.set(x, y + 0.45, z); this.add(b); for (const hy of [0.15, 0.75]) { const r = new THREE.Mesh(new THREE.TorusGeometry(0.31, 0.02, 4, 16), this.M.iron); r.rotation.x = Math.PI / 2; r.position.set(x, y + hy, z); this.add(r, false); } this.col.addCircle(x, z, 0.33, y, y + 0.9, 'barrel'); }
  crate(x, z, s = 0.7, yaw = 0) { const y = this.ground(x, z), c = new THREE.Mesh(boxGeo(s, s, s, 0.7), this.M.wood); c.position.set(x, y + s / 2, z); c.rotation.y = yaw; this.add(c); this.col.addBox(x, z, s / 2, s / 2, yaw, y, y + s, 'crate'); }
  stall(x, z, yaw, ci) {
    const g = new THREE.Group(), M = this.M, y = this.ground(x, z);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const p = new THREE.Mesh(cylGeo(0.06, 0.06, 2.4, 6, 1), M.beam); p.position.set(sx * 1.3, 1.2, sz * 0.8); g.add(p); }
    const table = new THREE.Mesh(boxGeo(2.6, 0.1, 1.4, 1), M.wood); table.position.y = 0.9; g.add(table);
    const front = new THREE.Mesh(boxGeo(2.6, 0.8, 0.06, 1), M.wood); front.position.set(0, 0.5, 0.7); g.add(front);
    const canopy = new THREE.Mesh(new THREE.PlaneGeometry(3, 2.1, 6, 4), M.cloth[ci % 4]); canopy.rotation.x = -Math.PI / 2 + 0.25; canopy.position.y = 2.45;
    const cp = canopy.geometry.attributes.position; for (let i = 0; i < cp.count; i++) cp.setZ(i, Math.sin(cp.getX(i) * 2) * 0.05 - Math.abs(cp.getY(i)) * 0.05); canopy.geometry.computeVertexNormals(); g.add(canopy);
    // goods: fruit, pots
    const r = mulberry32(ci + 5);
    for (let k = 0; k < 14; k++) { const o = new THREE.Mesh(new THREE.SphereGeometry(0.07 + r() * 0.04, 8, 6), new THREE.MeshStandardMaterial({ color: [0xc8452c, 0xe0a030, 0x8ab040, 0x9a5ac8][(r() * 4) | 0], roughness: 0.5 })); o.position.set((r() - 0.5) * 2.2, 1.0, (r() - 0.5) * 1.0); g.add(o); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, y, z); g.rotation.y = yaw; this.scene.add(g);
    this.col.addBox(x, z, 1.35, 0.75, yaw, y, y + 1, 'stall');
  }
  banner(x, z, color, h = 5) {
    const y = this.ground(x, z), M = this.M, g = new THREE.Group();
    const p = new THREE.Mesh(cylGeo(0.06, 0.08, h, 8, 1), M.beam); p.position.y = h / 2; g.add(p);
    const bar = new THREE.Mesh(cylGeo(0.03, 0.03, 1.2, 6, 1), M.beam); bar.rotation.z = Math.PI / 2; bar.position.set(0.5, h - 0.2, 0); g.add(bar);
    const geo = new THREE.PlaneGeometry(1.0, 2.2, 6, 12); geo.translate(0.5, -1.1, 0);
    const mat = new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide, emissive: color, emissiveIntensity: 0.05 });
    const cloth = new THREE.Mesh(geo, mat); cloth.position.set(0, h - 0.22, 0); g.add(cloth);
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, y, z); g.rotation.y = Math.random() * 6; this.scene.add(g);
    (this.banners ||= []).push({ cloth, base: geo.attributes.position.array.slice(), phase: Math.random() * 6 });
    this.col.addCircle(x, z, 0.1, y, y + h, 'post');
  }
  _village() {
    const V = PLACES.village, M = this.M;
    // the Keeper's hall (two floors, blue roof) and the houses around the square
    const hall = this.house(V.x - 4, V.z - 26, 0, 12, 8, { floors: 2, blueRoof: true, roofH: 4 });
    this.spots.hallDoor = hall.door;
    const homes = [
      [V.x - 26, V.z - 10, Math.PI / 2, 8, 6, { floors: 2 }], [V.x + 18, V.z - 14, -Math.PI / 2 + 0.2, 7, 6, {}], [V.x - 28, V.z + 16, Math.PI / 2 - 0.15, 7, 5.5, {}],
      [V.x + 20, V.z + 14, -Math.PI / 2, 9, 6, { floors: 2 }], [V.x - 6, V.z + 30, Math.PI, 8, 6, {}], [V.x + 38, V.z - 2, -Math.PI / 2 - 0.1, 6.5, 5, {}],
      [V.x - 46, V.z + 2, Math.PI / 2 + 0.1, 7, 5.5, { floors: 2 }], [V.x + 12, V.z + 36, Math.PI + 0.3, 6, 5, {}], [V.x - 30, V.z - 36, 0.4, 6.5, 5, {}],
    ];
    this.houses = homes.map((h) => this.house(...h));
    // central well
    const wx = V.x, wz = V.z, wy = this.ground(wx, wz);
    const ring = new THREE.Mesh(cylGeo(1.1, 1.2, 0.9, 20, 1.2, true), M.stone); ring.position.set(wx, wy + 0.45, wz); ring.material.side = THREE.DoubleSide; this.add(ring);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(1.15, 0.13, 8, 24), M.stone); rim.rotation.x = Math.PI / 2; rim.position.set(wx, wy + 0.9, wz); this.add(rim);
    const wat = new THREE.Mesh(new THREE.CircleGeometry(1.05, 20), new THREE.MeshStandardMaterial({ color: 0x0c2a33, roughness: 0.05, metalness: 0.4 })); wat.rotation.x = -Math.PI / 2; wat.position.set(wx, wy + 0.3, wz); this.add(wat, false);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(boxGeo(0.16, 2.2, 0.16, 1), M.beam); p.position.set(wx + s * 1.05, wy + 1.6, wz); this.add(p); }
    const roofW = new THREE.Mesh(new THREE.ConeGeometry(1.7, 1.1, 4), M.roof); roofW.rotation.y = Math.PI / 4; roofW.position.set(wx, wy + 3.2, wz); this.add(roofW);
    const axle = new THREE.Mesh(cylGeo(0.05, 0.05, 2.2, 6, 1), M.beam); axle.rotation.z = Math.PI / 2; axle.position.set(wx, wy + 2.3, wz); this.add(axle);
    const bucket = new THREE.Mesh(cylGeo(0.16, 0.12, 0.28, 10, 1), M.wood); bucket.position.set(wx, wy + 1.7, wz); this.add(bucket);
    this.col.addCircle(wx, wz, 1.3, wy, wy + 0.95, 'well');
    this.spots.well = new THREE.Vector3(wx, wy, wz);
    // paved square around the well
    const pave = new THREE.Mesh(new THREE.CircleGeometry(9, 40), new THREE.MeshStandardMaterial({ map: this.game.textures.get('stone').map, normalMap: this.game.textures.get('stone').normal, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2 }));
    const pg = pave.geometry, pp = pg.attributes.position, puv = pg.attributes.uv;
    for (let i = 0; i < pp.count; i++) { puv.setXY(i, pp.getX(i) / 2.5, pp.getY(i) / 2.5); }
    pave.rotation.x = -Math.PI / 2; pave.position.set(wx, wy + 0.04, wz); pave.receiveShadow = true; this.scene.add(pave);
    this.T.clearGrass(wx, wz, 9);
    // market
    this.stall(V.x + 8, V.z + 4, -Math.PI / 2, 0); this.stall(V.x + 7, V.z - 5, -Math.PI / 2 - 0.2, 1); this.stall(V.x - 9, V.z + 6, Math.PI / 2, 2);
    this.spots.stall = new THREE.Vector3(V.x + 6.4, this.ground(V.x + 6.4, V.z + 4), V.z + 4);
    for (const [x, z] of [[V.x + 11, V.z + 7], [V.x + 11.5, V.z + 6.2], [V.x - 12, V.z + 3], [V.x + 23, V.z - 19], [V.x - 30, V.z + 21]]) this.barrel(x, z);
    for (const [x, z, s] of [[V.x + 11, V.z - 8, 0.7], [V.x + 11.3, V.z - 7, 0.55], [V.x - 12, V.z + 9, 0.8], [V.x - 23, V.z - 14, 0.7]]) this.crate(x, z, s, Math.random());
    // lanterns along the square and paths, banners in the four element colours
    for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2 + 0.2; this.lantern(V.x + Math.cos(a) * 12, V.z + Math.sin(a) * 12); }
    for (const [x, z] of [[V.x - 30, V.z - 4], [V.x - 18, V.z + 30], [V.x + 30, V.z + 26], [V.x - 70, V.z + 40]]) this.lantern(x, z);
    const ec = Object.values(ELEMENT_COLORS); [[V.x - 10, V.z - 18], [V.x + 4, V.z - 18], [V.x - 14, V.z + 14], [V.x + 14, V.z + 12]].forEach(([x, z], i) => this.banner(x, z, ec[i]));
    // fences along the village edge
    this._fence([[V.x + 30, V.z + 30], [V.x + 45, V.z + 18], [V.x + 52, V.z]]);
    this._fence([[V.x - 40, V.z + 30], [V.x - 52, V.z + 20]]);
    // benches
    this.bench(V.x - 4, V.z + 8, 0); this.bench(V.x + 5, V.z - 9, Math.PI);
  }
  bench(x, z, yaw) {
    const y = this.ground(x, z), g = new THREE.Group(), M = this.M;
    const seat = new THREE.Mesh(boxGeo(1.8, 0.08, 0.45, 1), M.wood); seat.position.y = 0.45; g.add(seat);
    const back = new THREE.Mesh(boxGeo(1.8, 0.4, 0.06, 1), M.wood); back.position.set(0, 0.75, -0.2); back.rotation.x = -0.15; g.add(back);
    for (const s of [-0.75, 0.75]) { const l = new THREE.Mesh(boxGeo(0.08, 0.45, 0.4, 1), M.beam); l.position.set(s, 0.22, 0); g.add(l); }
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, y, z); g.rotation.y = yaw; this.scene.add(g);
    this.col.addBox(x, z, 0.9, 0.25, yaw, y, y + 0.5, 'bench');
    (this.benches ||= []).push({ x, z, y: y + 0.45, yaw });
  }
  _fence(pts) {
    const M = this.M;
    for (let i = 0; i < pts.length - 1; i++) {
      const [ax, az] = pts[i], [bx, bz] = pts[i + 1], L = Math.hypot(bx - ax, bz - az), n = Math.ceil(L / 2.2), yaw = Math.atan2(bx - ax, bz - az);
      for (let k = 0; k <= n; k++) { const x = ax + (bx - ax) * k / n, z = az + (bz - az) * k / n, y = this.ground(x, z); const p = new THREE.Mesh(boxGeo(0.12, 1.2, 0.12, 1), M.beam); p.position.set(x, y + 0.5, z); this.add(p); }
      for (const hy of [0.45, 0.9]) for (let k = 0; k < n; k++) {
        const x0 = ax + (bx - ax) * k / n, z0 = az + (bz - az) * k / n, x1 = ax + (bx - ax) * (k + 1) / n, z1 = az + (bz - az) * (k + 1) / n, y0 = this.ground(x0, z0), y1 = this.ground(x1, z1);
        const r = new THREE.Mesh(boxGeo(0.06, 0.1, Math.hypot(x1 - x0, z1 - z0, y1 - y0), 1), M.wood); r.position.set((x0 + x1) / 2, (y0 + y1) / 2 + hy, (z0 + z1) / 2); r.rotation.order = 'YXZ'; r.rotation.y = yaw; r.rotation.x = -Math.atan2(y1 - y0, Math.hypot(x1 - x0, z1 - z0)); this.add(r);
      }
      this.col.addBox((ax + bx) / 2, (az + bz) / 2, 0.08, L / 2, yaw, -100, this.ground((ax + bx) / 2, (az + bz) / 2) + 1.1, 'fence');
    }
  }
  // ---------- Circle of Four ----------
  _circle() {
    const C = PLACES.circle, M = this.M, y = C.h;
    const plaza = new THREE.Mesh(cylGeo(C.r - 4, C.r - 3, 0.6, 64, 2.5), M.stone); plaza.position.set(C.x, y + 0.0, C.z);
    const top = plaza.geometry; const uv = top.attributes.uv, pp = top.attributes.position, nn = top.attributes.normal;
    for (let i = 0; i < uv.count; i++) if (Math.abs(nn.getY(i)) > 0.9) uv.setXY(i, pp.getX(i) / 2.5, pp.getZ(i) / 2.5);
    this.add(plaza);
    // inner ring inlay and the central dais with the four-element sigil
    const inner = new THREE.Mesh(new THREE.RingGeometry(9, 9.6, 64), new THREE.MeshStandardMaterial({ color: 0x8a7a5c, roughness: 0.4, metalness: 0.6, polygonOffset: true, polygonOffsetFactor: -2 })); inner.rotation.x = -Math.PI / 2; inner.position.set(C.x, y + 0.31, C.z); this.add(inner, false);
    const dais = new THREE.Mesh(cylGeo(4, 4.5, 0.5, 32, 2), M.stone); dais.position.set(C.x, y + 0.55, C.z); this.add(dais);
    this.col.addCircle(C.x, C.z, C.r - 3.2, y - 2, y + 0.3, 'plaza'); this.col.addCircle(C.x, C.z, 4.4, y, y + 0.8, 'dais');
    const sig = document.createElement('canvas'); sig.width = sig.height = 512; const sg = sig.getContext('2d');
    sg.translate(256, 256); sg.strokeStyle = '#e8d8a8'; sg.lineWidth = 10; sg.beginPath(); sg.arc(0, 0, 230, 0, 7); sg.stroke(); sg.lineWidth = 6; sg.beginPath(); sg.arc(0, 0, 150, 0, 7); sg.stroke();
    const cols = ['#3fa9ff', '#ff6a1f', '#9bd14a', '#e8f4ff'];
    for (let i = 0; i < 4; i++) { sg.save(); sg.rotate(i * Math.PI / 2); sg.fillStyle = cols[i]; sg.beginPath(); sg.arc(0, -190, 30, 0, 7); sg.fill(); sg.strokeStyle = '#e8d8a8'; sg.lineWidth = 6; sg.beginPath(); sg.moveTo(0, -150); sg.lineTo(0, -60); sg.stroke(); sg.restore(); }
    const st = new THREE.CanvasTexture(sig); st.colorSpace = THREE.SRGBColorSpace;
    this.sigilMat = new THREE.MeshStandardMaterial({ map: st, transparent: true, emissive: 0xffffff, emissiveMap: st, emissiveIntensity: 0.2, roughness: 0.5, polygonOffset: true, polygonOffsetFactor: -2 });
    const sigil = new THREE.Mesh(new THREE.CircleGeometry(4, 48), this.sigilMat); sigil.rotation.x = -Math.PI / 2; sigil.position.set(C.x, y + 0.81, C.z); this.add(sigil, false);
    // four monoliths: water (north), fire (south), earth (west), air (east)
    const order = [['water', 0, -1], ['fire', 0, 1], ['earth', -1, 0], ['air', 1, 0]];
    for (const [el, dx, dz] of order) {
      const mx = C.x + dx * 19, mz = C.z + dz * 19, g = new THREE.Group(), col = ELEMENT_COLORS[el];
      const base = new THREE.Mesh(boxGeo(2.4, 0.8, 2.4, 1.2), M.stone); base.position.y = 0.7; g.add(base);
      const shaft = new THREE.Mesh(cylGeo(0.55, 0.85, 6, 6, 1.5), M.stone); shaft.position.y = 4.1; g.add(shaft);
      const runeMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.6, roughness: 0.3 });
      // glowing runes carved around the shaft (a sleeve with a glyph texture)
      runeMat.map = this._runeTex(el); runeMat.emissiveMap = runeMat.map; runeMat.transparent = true; runeMat.alphaTest = 0.35; runeMat.color.set(0x2e2a26); runeMat.depthWrite = false; runeMat.polygonOffset = true; runeMat.polygonOffsetFactor = -2;
      const sleeve = new THREE.Mesh(new THREE.CylinderGeometry(0.56, 0.86, 6, 6, 1, true), runeMat); sleeve.position.y = 4.1; sleeve.scale.set(1.012, 1, 1.012); sleeve.castShadow = false; g.add(sleeve);
      const bowl = new THREE.Mesh(new THREE.SphereGeometry(1, 20, 10, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.stone); bowl.material = M.stone; bowl.position.y = 7.6; bowl.scale.set(1, 0.5, 1); g.add(bowl);
      const rim = new THREE.Mesh(new THREE.TorusGeometry(1, 0.1, 8, 24), M.iron); rim.rotation.x = Math.PI / 2; rim.position.y = 7.6; g.add(rim);
      g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      g.position.set(mx, y, mz); this.scene.add(g);
      this.col.addBox(mx, mz, 1.2, 1.2, 0, y - 1, y + 1.1, 'monolith'); this.col.addCircle(mx, mz, 0.85, y, y + 7.8, 'monolith');
      this.monoliths[el] = { pos: new THREE.Vector3(mx, y + 8, mz), runeMat, lit: false, el };
    }
    // training targets around the plaza
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2 + Math.PI / 8, tx = C.x + Math.cos(a) * 13, tz = C.z + Math.sin(a) * 13;
      this.targets.push(this.target(tx, tz, Math.atan2(C.x - tx, C.z - tz)));
    }
    // steps / entrance arch on the path side
    const ax = C.x + 18, az = C.z + 20, ay = this.ground(ax, az);
    for (const s of [-1, 1]) { const p = new THREE.Mesh(cylGeo(0.45, 0.55, 6, 8, 1.5), M.stone); const px = ax + s * 2.5 * 0.7, pz = az - s * 2.5 * 0.7; p.position.set(px, y + 3, pz); this.add(p); this.col.addCircle(px, pz, 0.55, y - 2, y + 6, 'arch'); }
    const lintel = new THREE.Mesh(boxGeo(6.4, 0.7, 1.1, 1.5), M.stone); lintel.position.set(ax, y + 6.2, az); lintel.rotation.y = Math.PI / 4; this.add(lintel);
    this.spots.circle = new THREE.Vector3(C.x, y + 0.8, C.z);
    this.spots.circleMentor = new THREE.Vector3(C.x + 2.5, y + 0.8, C.z + 5.5);
    for (let i = 0; i < 4; i++) { const a = i / 4 * Math.PI * 2 + Math.PI / 4; this.lantern(C.x + Math.cos(a) * 25, C.z + Math.sin(a) * 25, 3); }
  }
  _runeTex(el) {
    const c = document.createElement('canvas'); c.width = 512; c.height = 512; const g = c.getContext('2d'), r = mulberry32(el.length * 31 + el.charCodeAt(0));
    g.strokeStyle = '#fff'; g.lineCap = 'round'; g.lineJoin = 'round';
    for (let face = 0; face < 6; face++) {
      const cx = (face + 0.5) * (512 / 6);
      for (let row = 0; row < 4; row++) {
        const cy = 70 + row * 110; g.lineWidth = 5; g.beginPath();
        const n = 3 + ((r() * 3) | 0); let x = cx + (r() - 0.5) * 30, y = cy - 30; g.moveTo(x, y);
        for (let k = 0; k < n; k++) { x = cx + (r() - 0.5) * 44; y = cy - 30 + (k + 1) * (60 / n); if (r() < 0.3) g.moveTo(x, y); else g.lineTo(x, y); }
        g.stroke(); if (r() < 0.6) { g.beginPath(); g.arc(cx, cy + 40, 6, 0, 7); g.stroke(); }
      }
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
  }
  target(x, z, yaw) {
    const y = this.ground(x, z), g = new THREE.Group(), M = this.M;
    const post = new THREE.Mesh(cylGeo(0.12, 0.14, 1.6, 8, 1), M.beam); post.position.y = 0.8; g.add(post);
    const pivot = new THREE.Group(); pivot.position.y = 1.5; g.add(pivot);
    const straw = new THREE.MeshStandardMaterial({ color: 0xc8a860, roughness: 1 });
    const disc = new THREE.Mesh(new THREE.CylinderGeometry(0.6, 0.6, 0.25, 24), straw); disc.rotation.x = Math.PI / 2; disc.position.y = 0.45; pivot.add(disc);
    const rings = [0xf2ead8, 0xc23a2a, 0xf2ead8, 0xc23a2a].map((c, i) => { const r = new THREE.Mesh(new THREE.CircleGeometry(0.55 - i * 0.13, 24), new THREE.MeshStandardMaterial({ color: c, roughness: 0.9 })); r.position.set(0, 0.45, 0.13 + i * 0.002); pivot.add(r); return r; });
    g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
    g.position.set(x, y, z); g.rotation.y = yaw; this.scene.add(g);
    this.col.addCircle(x, z, 0.3, y, y + 2.4, 'target');
    return { g, pivot, pos: new THREE.Vector3(x, y + 1.95, z), wobble: 0, wobV: 0, hits: 0, rings, ringMat: rings[1].material };
  }
  // ---------- Old Pier ----------
  _pier() {
    const D = PLACES.dock, M = this.M, L = 26, yaw = Math.atan2(PLACES.lake.x - D.x, PLACES.lake.z - D.z);
    const fx = Math.sin(yaw), fz = Math.cos(yaw);
    const sx = D.x - fx * 4, sz = D.z - fz * 4, y = 1.1;
    const deck = new THREE.Mesh(boxGeo(2.6, 0.18, L, 1.2), M.wood); deck.position.set(sx + fx * L / 2, y, sz + fz * L / 2); deck.rotation.y = yaw; this.add(deck);
    for (let k = 0; k <= L; k += 3) for (const s of [-1, 1]) {
      const px = sx + fx * k + fz * s * 1.2, pz = sz + fz * k - fx * s * 1.2, gy = this.ground(px, pz);
      const post = new THREE.Mesh(cylGeo(0.12, 0.14, y - gy + 1.2, 8, 1), M.beam); post.position.set(px, (y + gy) / 2 + 0.5, pz); this.add(post);
    }
    this.col.addBox(sx + fx * L / 2, sz + fz * L / 2, 1.3, L / 2, yaw, -5, y + 0.09, 'pier');
    // a small moored boat
    const bx = sx + fx * (L - 4) + fz * 2.6, bz = sz + fz * (L - 4) - fx * 2.6;
    const hull = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.wood); hull.material = M.wood; hull.scale.set(0.9, 0.45, 2.4); hull.rotation.y = yaw; hull.position.set(bx, 0.35, bz); this.add(hull);
    this.boat = hull; this.spots.pier = new THREE.Vector3(sx + fx * (L - 2), y + 0.1, sz + fz * (L - 2));
    this.spots.pierStart = new THREE.Vector3(sx + fx * 2, y + 0.1, sz + fz * 2);
    this.lantern(sx + fx * L + fz * 1.1, sz + fz * L - fx * 1.1, 2.2);
  }
  // ---------- Broken Shrine ----------
  _shrine() {
    const S = PLACES.shrine, M = this.M, y = S.h, r = mulberry32(3);
    const base = new THREE.Mesh(boxGeo(22, 1.2, 22, 2.2), M.stone); base.position.set(S.x, y - 0.1, S.z); base.rotation.y = 0.3; this.add(base);
    this.col.addBox(S.x, S.z, 11, 11, 0.3, y - 3, y + 0.5, 'shrine');
    for (let i = 0; i < 10; i++) {
      const a = (i / 10) * Math.PI * 2, cx = S.x + Math.cos(a + 0.3) * 8.5, cz = S.z + Math.sin(a + 0.3) * 8.5;
      const h = r() < 0.4 ? 1 + r() * 2 : 5 + r() * 2;
      const col = new THREE.Mesh(cylGeo(0.55, 0.65, h, 10, 1.5), M.stone); col.position.set(cx, y + 0.5 + h / 2, cz); col.rotation.z = (r() - 0.5) * 0.08; this.add(col);
      this.col.addCircle(cx, cz, 0.65, y, y + 0.5 + h, 'column');
      if (h < 3) { const piece = new THREE.Mesh(cylGeo(0.55, 0.55, 2.2, 10, 1.5), M.stone); piece.position.set(cx + Math.cos(a) * 2, y + 0.9, cz + Math.sin(a) * 2); piece.rotation.set(Math.PI / 2, a, 0); this.add(piece); }
    }
    // the altar with the cracked heartstone (dark until the quest restores it)
    const alt = new THREE.Mesh(boxGeo(3, 1.2, 1.8, 1.2), M.stone); alt.position.set(S.x, y + 1.1, S.z); alt.rotation.y = 0.3; this.add(alt);
    this.col.addBox(S.x, S.z, 1.5, 0.9, 0.3, y, y + 1.7, 'altar');
    this.heartMat = new THREE.MeshPhysicalMaterial({ color: 0x302838, emissive: 0x6a3cff, emissiveIntensity: 0.15, roughness: 0.1, metalness: 0.1 });   // (no refraction: this one small gem made the whole world be drawn twice whenever the shrine was anywhere in view)
    const crystal = new THREE.Mesh(new THREE.OctahedronGeometry(0.6, 0), this.heartMat); crystal.scale.set(0.8, 1.5, 0.8); crystal.position.set(S.x, y + 2.8, S.z); this.add(crystal);
    this.heart = crystal; this.spots.shrine = new THREE.Vector3(S.x, y + 0.5, S.z + 5);
  }
  update(dt, t, focus) {
    const night = 1 - this.game.sky.dayFactor;
    this.M.glass.emissiveIntensity = night * 1.6; this.M.lamp.emissiveIntensity = night * 6;
    // the nearest lanterns get the few real point lights
    this.lightTimer -= dt;
    if (this.lightTimer < 0) {
      this.lightTimer = 0.5;
      const sorted = this.lanterns.slice().sort((a, b) => a.distanceToSquared(focus) - b.distanceToSquared(focus));
      this.lights.forEach((l, i) => { const p = sorted[i]; if (p) l.position.copy(p); l.userData.on = !!p && p.distanceTo(focus) < 60; });
    }
    for (const l of this.lights) l.intensity = l.userData.on ? night * 9 * (0.92 + Math.sin(t * 13 + l.position.x) * 0.04) : 0;
    // banners flutter
    if (this.banners) for (const b of this.banners) {
      const a = b.cloth.geometry.attributes.position, wind = 0.3 + this.game.sky.cur.wind;
      for (let i = 0; i < a.count; i++) { const x0 = b.base[i * 3], y0 = b.base[i * 3 + 1], k = x0 / 1.0; a.setZ(i, Math.sin(t * 3 + x0 * 3 + y0 * 1.5 + b.phase) * 0.12 * k * wind + Math.sin(t * 7 + y0 * 4) * 0.03 * k); }
      a.needsUpdate = true; b.cloth.geometry.computeVertexNormals();
    }
    // target wobble (spring)
    for (const T of this.targets) { T.wobV += (-T.wobble * 60 - T.wobV * 6) * dt; T.wobble += T.wobV * dt; T.pivot.rotation.x = T.wobble; }
    this.sigilMat.emissiveIntensity = 0.2 + Math.sin(t * 1.5) * 0.1 + night * 0.6;
  }
}
