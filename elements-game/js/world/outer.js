// The wide world around the valley, streamed: terrain tiles (250 m, built by a worker) appear around the player as
// they travel and are let go behind them; a coarse landscape covers the rest out to the horizon (hidden wherever a
// detailed tile or the valley itself is drawn); trees grow on the tiles, with trunks you bump into.
import * as THREE from 'three';
import { OUTER_HALF, TILE, WORLD_HALF } from './layout.js';
import { heightAnalytic } from './height.js';

const NT = (OUTER_HALF * 2) / TILE;          // tiles per side (32)
const FAR_HALF = 4800, FAR_SEG = 192;        // the far landscape: ±4.8 km, 50 m cells
export class OuterLand {
  constructor(terrain) {
    this.T = terrain; this.tiles = new Map(); this.inflight = 0; this.queue = []; this.t = 0;
    const q = terrain.quality, coarse = matchMedia('(pointer: coarse)').matches;
    this.seg = q === 'high' && !coarse ? 50 : 40;
    this.radius = { low: 820, medium: 1050, high: 1300 }[q] || 1050; if (coarse) this.radius = Math.min(this.radius, 900);
    this.treeDensity = { low: 0.55, medium: 0.8, high: 1 }[q] || 0.8;
    // which tiles are drawn in detail (the far landscape is cut away there)
    this.mask = new THREE.DataTexture(new Uint8Array(NT * NT * 4), NT, NT, THREE.RGBAFormat); this.mask.magFilter = this.mask.minFilter = THREE.NearestFilter; this.mask.needsUpdate = true;
    this._index();
    try { this.worker = new Worker(new URL('./tileworker.js', import.meta.url), { type: 'module' }); this.worker.onmessage = (e) => this._got(e.data); this.worker.onerror = () => this._workerFailed(); }
    catch (e) { this.worker = null; }
    this._farMesh();
  }
  // the worker could not run here (an old browser or a blocked script): everything it had in hand is built on the main
  // thread instead, between frames
  _workerFailed() {
    if (!this.worker) return; try { this.worker.terminate(); } catch (e) { /* */ } this.worker = null;
    for (const t of this.tiles.values()) if (!t.mesh && t.sent) { this.inflight--; this._mainThread(t, true); }
    if (!this.far.visible) this._farMesh(true);
  }
  // ---- physics: the height anywhere outside the valley ----
  heightAt(x, z) {
    const i = Math.floor((x + OUTER_HALF) / TILE), j = Math.floor((z + OUTER_HALF) / TILE), t = this.tiles.get(i * 64 + j);
    if (!t?.Y) return heightAnalytic(x, z);
    const n = this.seg + 1, cs = TILE / this.seg, fx = Math.min(this.seg - 0.0001, (x - t.x0) / cs), fz = Math.min(this.seg - 0.0001, (z - t.z0) / cs);
    const a0 = fx | 0, b0 = fz | 0, u = fx - a0, v = fz - b0, Y = t.Y;
    const a = Y[b0 * n + a0], b = Y[b0 * n + a0 + 1], c = Y[(b0 + 1) * n + a0], d = Y[(b0 + 1) * n + a0 + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  // one index buffer for every tile: the grid plus a skirt hanging down along the edges (hides any crack between
  // neighbours or against the valley's own ground)
  _index() {
    const s = this.seg, n = s + 1, idx = [], top = n * n;
    for (let j = 0; j < s; j++) for (let i = 0; i < s; i++) { const a = j * n + i, b = a + n; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const edge = []; for (let i = 0; i < s; i++) edge.push(i); for (let j = 0; j < s; j++) edge.push(j * n + s); for (let i = s; i > 0; i--) edge.push(s * n + i); for (let j = s; j > 0; j--) edge.push(j * n);
    this.edge = edge;
    for (let e = 0; e < edge.length; e++) { const a = edge[e], b = edge[(e + 1) % edge.length], A = top + e, B = top + (e + 1) % edge.length; idx.push(a, A, b, b, A, B, a, b, A, b, B, A); }
    this.index = new THREE.BufferAttribute(new Uint32Array(idx), 1);
  }
  _farMesh(retry) {
    if (retry) { const n = FAR_SEG + 1; setTimeout(() => { const Y = new Float32Array(n * n), Nm = new Float32Array(n * n * 3), cs = FAR_HALF * 2 / FAR_SEG; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { Y[j * n + i] = heightAnalytic(-FAR_HALF + i * cs, -FAR_HALF + j * cs); Nm[(j * n + i) * 3 + 1] = 1; } this._fillFar(Y, Nm); }, 0); return; }
    const n = FAR_SEG + 1, geo = new THREE.PlaneGeometry(FAR_HALF * 2, FAR_HALF * 2, FAR_SEG, FAR_SEG); geo.rotateX(-Math.PI / 2);
    geo.setAttribute('aPath', new THREE.BufferAttribute(new Float32Array(n * n), 1));
    const mat = this.T.material.clone(), base = this.T.material.onBeforeCompile, mask = this.mask;
    mat.onBeforeCompile = (sh) => { base(sh); sh.uniforms.tMask = { value: mask };
      sh.fragmentShader = sh.fragmentShader.replace('void main() {', `uniform sampler2D tMask;
void main() {
  if (abs(vWPos.x) < ${WORLD_HALF - 1}.0 && abs(vWPos.z) < ${WORLD_HALF - 1}.0) discard;
  { vec2 tc = (vWPos.xz + ${OUTER_HALF}.0) / ${OUTER_HALF * 2}.0; if (tc.x > 0.0 && tc.x < 1.0 && tc.y > 0.0 && tc.y < 1.0 && texture2D(tMask, tc).r > 0.5) discard; }`); };
    mat.customProgramCacheKey = () => 'farland';
    this.far = new THREE.Mesh(geo, mat); this.far.receiveShadow = false; this.far.frustumCulled = false; this.far.visible = false; this.far.name = 'farland';
    this.T.scene.add(this.far);
    const fill = (Y, Nm) => { const p = geo.attributes.position, nr = geo.attributes.normal; for (let k = 0; k < n * n; k++) { p.setY(k, Y[k] - 0.4); nr.setXYZ(k, Nm[k * 3], Nm[k * 3 + 1], Nm[k * 3 + 2]); } p.needsUpdate = nr.needsUpdate = true; geo.computeBoundingSphere(); this.far.visible = true; this.farY = { Y, n, half: FAR_HALF }; };
    this._fillFar = fill;
    if (this.worker) this.worker.postMessage({ far: true, half: FAR_HALF, seg: FAR_SEG });
    else setTimeout(() => { const Y = new Float32Array(n * n), Nm = new Float32Array(n * n * 3), cs = FAR_HALF * 2 / FAR_SEG; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = -FAR_HALF + i * cs, z = -FAR_HALF + j * cs; Y[j * n + i] = heightAnalytic(x, z); Nm[(j * n + i) * 3 + 1] = 1; } fill(Y, Nm); }, 0);
  }
  _got(d) {
    if (d.far) { this._fillFar(d.Y, d.Nm); return; }
    this.inflight--;
    const t = this.tiles.get(d.key); if (!t || t.dead) return;
    this._build(t, d.Y, d.Nm, d.P, d.T);
  }
  _build(t, Y, Nm, P, T) {
    const s = this.seg, n = s + 1, cs = TILE / s, top = n * n, E = this.edge, cnt = top + E.length;
    const pos = new Float32Array(cnt * 3), nor = new Float32Array(cnt * 3), path = new Float32Array(cnt);
    for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i; pos[k * 3] = i * cs; pos[k * 3 + 1] = Y[k]; pos[k * 3 + 2] = j * cs; nor[k * 3] = Nm[k * 3]; nor[k * 3 + 1] = Nm[k * 3 + 1]; nor[k * 3 + 2] = Nm[k * 3 + 2]; path[k] = P[k]; }
    for (let e = 0; e < E.length; e++) { const k = E[e], o = top + e; pos[o * 3] = pos[k * 3]; pos[o * 3 + 1] = pos[k * 3 + 1] - 9; pos[o * 3 + 2] = pos[k * 3 + 2]; nor[o * 3 + 1] = 1; path[o] = path[k]; }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('normal', new THREE.BufferAttribute(nor, 3)); geo.setAttribute('aPath', new THREE.BufferAttribute(path, 1));
    geo.setIndex(this.index); geo.computeBoundingSphere();
    const m = new THREE.Mesh(geo, this.T.material); m.position.set(t.x0, 0, t.z0); m.receiveShadow = true; m.castShadow = false; m.name = 'tile';
    this.T.scene.add(m); t.mesh = m; t.Y = Y; t.trees = T;
    this._mark(t, 255);
    if (this.veg && T.length) this._treesIn(t);
  }
  _mark(t, v) { const d = this.mask.image.data, k = (t.j * NT + t.i) * 4; d[k] = v; this.mask.needsUpdate = true; }
  // ---- streaming ----
  update(dt, pos) {
    this.t -= dt; if (this.t > 0) { this._pump(); return; } this.t = 0.3;
    const R = this.radius, ci = (pos.x + OUTER_HALF) / TILE, cj = (pos.z + OUTER_HALF) / TILE, rt = R / TILE;
    const want = [];
    for (let j = Math.max(0, Math.floor(cj - rt)); j <= Math.min(NT - 1, Math.floor(cj + rt)); j++) for (let i = Math.max(0, Math.floor(ci - rt)); i <= Math.min(NT - 1, Math.floor(ci + rt)); i++) {
      const x0 = -OUTER_HALF + i * TILE, z0 = -OUTER_HALF + j * TILE;
      if (x0 >= -WORLD_HALF && x0 + TILE <= WORLD_HALF && z0 >= -WORLD_HALF && z0 + TILE <= WORLD_HALF) continue;   // the valley has its own ground
      const dx = Math.max(x0 - pos.x, 0, pos.x - x0 - TILE), dz = Math.max(z0 - pos.z, 0, pos.z - z0 - TILE), d = Math.hypot(dx, dz);
      if (d > R) continue;
      const key = i * 64 + j; if (!this.tiles.has(key)) want.push([d, key, i, j, x0, z0]);
    }
    want.sort((a, b) => a[0] - b[0]);
    for (const [, key, i, j, x0, z0] of want) { const t = { key, i, j, x0, z0 }; this.tiles.set(key, t); this.queue.push(t); }
    // let go of tiles far behind
    for (const t of this.tiles.values()) {
      const dx = Math.max(t.x0 - pos.x, 0, pos.x - t.x0 - TILE), dz = Math.max(t.z0 - pos.z, 0, pos.z - t.z0 - TILE);
      if (Math.hypot(dx, dz) > R + 320) this._drop(t);
    }
    this.queue.sort((a, b) => Math.hypot(a.x0 + TILE / 2 - pos.x, a.z0 + TILE / 2 - pos.z) - Math.hypot(b.x0 + TILE / 2 - pos.x, b.z0 + TILE / 2 - pos.z));
    this._pump();
    if (this.veg) this._treeLod(pos);
  }
  _pump() {
    while (this.queue.length && this.inflight < 2) {
      const t = this.queue.shift(); if (t.dead) continue;
      this.inflight++;
      t.sent = true;
      if (this.worker) this.worker.postMessage({ key: t.key, x0: t.x0, z0: t.z0, size: TILE, seg: this.seg, density: this.treeDensity });
      else this._mainThread(t);
    }
  }
  _mainThread(t, again) { if (again) this.inflight++;   // no worker: the same work here, one tile at a time between frames
    setTimeout(() => {
      const s = this.seg, n = s + 1, cs = TILE / s, Y = new Float32Array(n * n), Nm = new Float32Array(n * n * 3), P = new Float32Array(n * n);
      for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const k = j * n + i, x = t.x0 + i * cs, z = t.z0 + j * cs; Y[k] = heightAnalytic(x, z); const hl = heightAnalytic(x - cs, z), hr = heightAnalytic(x + cs, z), hd = heightAnalytic(x, z - cs), hu = heightAnalytic(x, z + cs); const l = Math.hypot(hl - hr, 2 * cs, hd - hu); Nm[k * 3] = (hl - hr) / l; Nm[k * 3 + 1] = 2 * cs / l; Nm[k * 3 + 2] = (hd - hu) / l; }
      this._got({ key: t.key, Y, Nm, P, T: new Float32Array(0) });
    }, 0);
  }
  _drop(t) {
    t.dead = true; this.tiles.delete(t.key);
    if (t.mesh) { this.T.scene.remove(t.mesh); t.mesh.geometry.dispose(); this._mark(t, 0); }
    if (t.cols) for (const c of t.cols) this.T.collision?.remove?.(c);
    this._treeDirty = true;
  }
  // ---- trees on the tiles (one pool of instanced meshes per tree kind, near and far detail) ----
  setVegetation(veg, collision) {
    this.veg = veg; this.T.collision = collision;
    const CAP_N = 1400, CAP_F = 7000;
    this.pool = veg.variants.map((v) => {
      const mk = (geo, mat, cap, shadow) => { const m = new THREE.InstancedMesh(geo, mat, cap); m.count = 0; m.castShadow = shadow; m.receiveShadow = true; m.frustumCulled = false; veg.game.scene.add(m); return m; };
      return { nearW: mk(v.wood, veg.barkMat, CAP_N, true), nearL: mk(v.leaf, v.leafMat, CAP_N, true), farW: mk(v.farWood, veg.barkMat, CAP_F, false), farL: mk(v.farLeaf, v.farMat, CAP_F, false) };
    });
    for (const t of this.tiles.values()) if (t.trees?.length) this._treesIn(t);
  }
  _treesIn(t) {
    const T = t.trees, C = this.T.collision; t.cols = [];
    for (let k = 0; k < T.length; k += 6) { const v = this.veg.variants[T[k + 3]]; if (C) t.cols.push(C.addCircle(T[k], T[k + 1], v.trunkR * T[k + 4], T[k + 2] - 1, T[k + 2] + v.height * T[k + 4], 'tree')); }
    this._treeDirty = true;
  }
  _treeLod(pos) {
    const moved = !this._lp || Math.hypot(pos.x - this._lp.x, pos.z - this._lp.z) > 25;
    if (!moved && !this._treeDirty) return; this._treeDirty = false; this._lp = { x: pos.x, z: pos.z };
    const near = 120 * (this.veg.Q?.viewDist || 1), far = 1100, m4 = this._m4 ||= new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const P = this.pool, cn = P.map(() => 0), cf = P.map(() => 0);
    for (const t of this.tiles.values()) { const T = t.trees; if (!T?.length || !t.mesh) continue;
      for (let k = 0; k < T.length; k += 6) {
        const d = Math.hypot(T[k] - pos.x, T[k + 1] - pos.z); if (d > far) continue;
        const vi = T[k + 3], I = P[vi]; p.set(T[k], T[k + 2] - 0.1, T[k + 1]); q.setFromAxisAngle(Y, T[k + 5]); sc.setScalar(T[k + 4]); m4.compose(p, q, sc);
        if (d < near) { if (cn[vi] < I.nearW.instanceMatrix.count) { I.nearW.setMatrixAt(cn[vi], m4); I.nearL.setMatrixAt(cn[vi], m4); cn[vi]++; } }
        else if (cf[vi] < I.farW.instanceMatrix.count) { I.farW.setMatrixAt(cf[vi], m4); I.farL.setMatrixAt(cf[vi], m4); cf[vi]++; }
      } }
    P.forEach((I, vi) => { I.nearW.count = I.nearL.count = cn[vi]; I.farW.count = I.farL.count = cf[vi]; for (const m of [I.nearW, I.nearL, I.farW, I.farL]) { const a = m.instanceMatrix; a.clearUpdateRanges(); if (m.count) { a.addUpdateRange(0, m.count * 16); a.needsUpdate = true; } } });   // only the trees in use are sent (the full pools are ~5 MB: a hitch every 25 m)
  }
  // everything the player can see is loaded around this point (used while a far journey is being prepared)
  ready(pos) { if (Math.abs(pos.x) > WORLD_HALF || Math.abs(pos.z) > WORLD_HALF) { const t = this.tiles.get(Math.floor((pos.x + OUTER_HALF) / TILE) * 64 + Math.floor((pos.z + OUTER_HALF) / TILE)); if (!t?.mesh) return false; } for (const t of this.tiles.values()) { const d = Math.hypot(t.x0 + TILE / 2 - pos.x, t.z0 + TILE / 2 - pos.z); if (d < 400 && !t.mesh) return false; } return true; }
}
