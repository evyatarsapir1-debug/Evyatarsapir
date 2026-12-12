// Vegetation: GPU grass (tens of thousands of blade clumps around the camera, placed from the terrain height texture,
// bending in the wind and parting around the player and spells, with wildflowers), procedurally grown trees (broadleaf
// with real branching + leaf cards, and pines) swaying in the wind with near/far detail levels, boulders and bushes.
import * as THREE from 'three';
import { RENDER } from '../render/renderer.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { mulberry32, smoothstep, clamp } from '../core/util.js';
import { Simplex } from '../core/noise.js';
import { PLACES, WORLD_HALF, PLAY_RADIUS, SNOW, snowAt } from './layout.js';
import { pathWeight } from './terrain.js';
import { QUALITY } from '../render/renderer.js';

const NZ = new Simplex(777);
const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
// only the instances in use are sent to the graphics chip
const sendUsed = (m) => { const a = m.instanceMatrix; a.clearUpdateRanges(); if (m.count) { a.addUpdateRange(0, m.count * 16); a.needsUpdate = true; } };
export const windUniforms = { uTime: { value: 0 }, uWind: { value: 0.4 }, uPlayer: { value: new THREE.Vector3(0, -999, 0) }, uPush: { value: new THREE.Vector4(0, 0, 0, 0) } };

export class Vegetation {
  constructor(game) {
    this.game = game; this.Q = QUALITY[game.settings.quality] || QUALITY.medium;
    this.trees = []; this.lodTimer = 0;
    this._grass();
    this._treeVariants();
    this._placeTrees();
    this._rocks();
    this._bushes();
  }
  // ---------------- grass ----------------
  _grass() {
    const q = this.game.settings.quality;
    // phones: a smaller, slightly sparser field with simpler blades (about a seventh of the triangles; it fades out the same way)
    const R = PHONE ? (q === 'high' ? 36 : q === 'medium' ? 29 : 20) : q === 'high' ? 48 : q === 'medium' ? 36 : 24, sp = PHONE ? (q === 'high' ? 0.5 : q === 'medium' ? 0.58 : 0.72) : q === 'high' ? 0.42 : q === 'medium' ? 0.5 : 0.68, SEG = PHONE ? 2 : 4;
    const n = Math.floor((R * 2) / sp); this.grassR = R; this.grassSp = sp;
    // one clump: 5 curved, tapered blades
    const blade = [], r = mulberry32(5);
    for (let b = 0; b < 5; b++) {
      const a = r() * Math.PI * 2, ox = Math.cos(a) * r() * 0.18, oz = Math.sin(a) * r() * 0.18, rot = r() * Math.PI, h = 0.28 + r() * 0.34, w = 0.03 + r() * 0.018, lean = (r() - 0.5) * 0.4;
      const seg = SEG;
      for (let s = 0; s <= seg; s++) {
        const t = s / seg, ww = w * (1 - t * 0.92), y = h * t, bend = lean * t * t;
        for (const side of [-1, 1]) {
          const lx = side * ww, lz = bend;
          blade.push(ox + lx * Math.cos(rot) - lz * Math.sin(rot), y, oz + lx * Math.sin(rot) + lz * Math.cos(rot), t, b / 5, Math.cos(rot + Math.PI / 2), Math.sin(rot + Math.PI / 2));
        }
      }
    }
    const verts = blade.length / 7, pos = new Float32Array(verts * 3), uv = new Float32Array(verts * 2), nrm = new Float32Array(verts * 3), idx = [];
    for (let i = 0; i < verts; i++) { pos.set(blade.slice(i * 7, i * 7 + 3), i * 3); uv.set([blade[i * 7 + 3], blade[i * 7 + 4]], i * 2); nrm.set([blade[i * 7 + 5], 0.6, blade[i * 7 + 6]], i * 3); }
    for (let b = 0; b < 5; b++) for (let s = 0; s < SEG; s++) { const k = b * (SEG + 1) * 2 + s * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    const geo = new THREE.InstancedBufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); geo.setAttribute('normal', new THREE.BufferAttribute(nrm, 3)); geo.setIndex(idx);
    // clumps from the middle outwards, without the corners of the square (grass there is always invisible)
    const cells = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) { const x = i - n / 2, y = j - n / 2, d = Math.hypot(x, y); if (d * sp < R + sp * 2) cells.push([x, y, d]); }
    cells.sort((a, b) => a[2] - b[2]); this._cellD = Float32Array.from(cells, (c) => c[2] * sp); const off = new Float32Array(cells.length * 2); cells.forEach((c, i) => { off[i * 2] = c[0]; off[i * 2 + 1] = c[1]; });
    geo.setAttribute('aCell', new THREE.InstancedBufferAttribute(off, 2)); geo.instanceCount = cells.length;
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    const T = this.game.terrain;
    const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.85, side: THREE.DoubleSide });
    const U = { ...windUniforms, tHeight: { value: T.heightTex }, uCenter: { value: new THREE.Vector2() }, uSp: { value: sp }, uR: { value: R }, uHalf: { value: WORLD_HALF } };
    mat.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', `#include <common>
        attribute vec2 aCell; uniform sampler2D tHeight; uniform vec2 uCenter; uniform float uSp, uR, uHalf, uTime, uWind; uniform vec3 uPlayer; uniform vec4 uPush;
        varying float vT; varying vec3 vTint; varying float vFlower;
        float hh(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233))) * 43758.5453); }
        vec4 hData(vec2 xz){ vec2 ts = vec2(textureSize(tHeight, 0)); vec2 p = (xz + uHalf) / (2.0 * uHalf) * ts - 0.5; vec2 f = fract(p); ivec2 i = ivec2(floor(p)); ivec2 m = ivec2(ts) - 1;
          vec4 a = texelFetch(tHeight, clamp(i, ivec2(0), m), 0), b = texelFetch(tHeight, clamp(i + ivec2(1,0), ivec2(0), m), 0), c = texelFetch(tHeight, clamp(i + ivec2(0,1), ivec2(0), m), 0), d = texelFetch(tHeight, clamp(i + ivec2(1,1), ivec2(0), m), 0);
          return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }`)
        .replace('#include <begin_vertex>', `
        vec2 cellW = (floor(uCenter / uSp) + aCell);
        float r1 = hh(cellW), r2 = hh(cellW + 17.3), r3 = hh(cellW + 41.7);
        vec2 base = (cellW + vec2(r1, r2)) * uSp;
        vec4 hd = hData(base);
        float d = length(base - uCenter);
        float keep = step(r3, hd.g) * smoothstep(uR, uR * 0.7, d) * step(max(abs(base.x), abs(base.y)), uHalf - 2.0);   // (no grass blades outside the valley's height map)
        float sc = keep * (0.55 + r1 * 0.55) * mix(0.7, 1.2, hd.b);
        float ang = r2 * 6.2831;
        vec3 transformed = vec3(position.x * cos(ang) - position.z * sin(ang), position.y, position.x * sin(ang) + position.z * cos(ang)) * sc;
        float t = uv.x; vT = t;
        // wind: big slow gusts + flutter
        float gust = sin(base.x * 0.07 + uTime * 1.3) * cos(base.y * 0.05 + uTime * 0.9) * 0.5 + 0.5;
        float w = (0.15 + uWind * 0.6) * (0.4 + gust) * t * t;
        transformed.x += w * 0.55 + sin(uTime * 4.0 + base.x * 2.0 + uv.y * 3.0) * 0.03 * t;
        transformed.z += w * 0.3;
        // pushed away by the player and spells
        vec2 toP = base - uPlayer.xz; float pd = length(toP);
        float pk = smoothstep(1.1, 0.0, pd) * step(abs(uPlayer.y - hd.r), 1.5);
        transformed.xz += normalize(toP + 0.001) * pk * t * 0.5; transformed.y *= 1.0 - pk * 0.45;
        vec2 toS = base - uPush.xy; float sd = length(toS); float sk = smoothstep(uPush.z, 0.0, sd) * uPush.w;
        transformed.xz += normalize(toS + 0.001) * sk * t * 0.9; transformed.y *= 1.0 - sk * 0.6;
        transformed += vec3(base.x, hd.r - 0.05, base.y);
        vFlower = step(0.985, hh(cellW + 3.3)) * step(0.7, uv.y) * step(0.8, t);
        vTint = mix(vec3(0.42, 0.62, 0.2), vec3(0.62, 0.66, 0.28), hd.b * 0.8 + r3 * 0.2);`)
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = normalize(vec3(normal.x * 0.4, 1.0, normal.z * 0.4));');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying float vT; varying vec3 vTint; varying float vFlower;')
        .replace('#include <color_fragment>', `#include <color_fragment>
          vec3 gc = mix(vec3(0.05, 0.1, 0.02), vTint * 0.62, smoothstep(0.0, 1.0, vT));
          gc = mix(gc, vec3(0.95, 0.85, 0.35) * 0.9, vFlower);
          diffuseColor.rgb *= gc;`)
        .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.08 * vT;');
    };
    this.grassU = U;
    const m = this.grass = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.receiveShadow = true; m.renderOrder = 1;
    this.game.scene.add(m);
  }
  // a phone that cannot keep up: the field of grass gets smaller (k = part of its full radius)
  thin(k) { const R = this.grassR * k, g = this.grass.geometry; let n = this._cellD.findIndex((d) => d > R + this.grassSp * 2); if (n < 0) n = this._cellD.length; g.instanceCount = n; this.grassU.uR.value = R; }
  // ---------------- trees ----------------
  _branchGeo(segs) {   // segs: [{a:Vector3, b:Vector3, r0, r1}]
    const parts = [];
    for (const s of segs) {
      const len = s.a.distanceTo(s.b), g = new THREE.CylinderGeometry(s.r1, s.r0, len, s.r0 > 0.15 ? 9 : 6, 1, true);
      g.translate(0, len / 2, 0);
      const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), s.b.clone().sub(s.a).normalize());
      g.applyQuaternion(q); g.translate(s.a.x, s.a.y, s.a.z);
      // bark uv: around x, along y in metres
      const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 2, uv.getY(i) * len * 0.5);
      parts.push(g);
    }
    return mergeGeometries(parts.map((p) => p.toNonIndexed()));
  }
  _leafCard(c, size, rnd, normalFrom) {
    const g = new THREE.PlaneGeometry(size, size);
    g.rotateX(rnd() * Math.PI); g.rotateY(rnd() * Math.PI * 2); g.rotateZ(rnd() * Math.PI);
    g.translate(c.x, c.y, c.z);
    // normals point away from the crown centre: soft, volumetric lighting of the foliage
    const p = g.attributes.position, n = g.attributes.normal;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)).sub(normalFrom).normalize(); n.setXYZ(i, v.x, v.y, v.z); }
    // per-card shade (inner leaves darker): stored in uv2-like colour attribute
    const d = c.distanceTo(normalFrom), col = new Float32Array(p.count * 3).fill(0.75 + Math.min(0.35, d * 0.06));
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    return g.toNonIndexed();
  }
  _broadleaf(seed) {
    const rnd = mulberry32(seed), segs = [], leaves = [];
    const crown = new THREE.Vector3(0, 0, 0);
    const grow = (a, dir, len, r, depth) => {
      const b = a.clone().addScaledVector(dir, len);
      segs.push({ a, b, r0: r, r1: r * 0.68 });
      if (depth === 0) { leaves.push(b); return; }
      const n = depth === 3 ? 4 : 3;
      for (let i = 0; i < n; i++) {
        const nd = dir.clone().applyAxisAngle(new THREE.Vector3(0, 1, 0), (i / n) * Math.PI * 2 + rnd() * 1.2).add(new THREE.Vector3((rnd() - 0.5) * 0.8, 0.35 + rnd() * 0.4, (rnd() - 0.5) * 0.8));
        const tilt = new THREE.Vector3(Math.cos(i / n * 6.28 + rnd()), 0, Math.sin(i / n * 6.28 + rnd())).multiplyScalar(0.7);
        nd.add(tilt).normalize();
        grow(b.clone().addScaledVector(dir, -len * rnd() * 0.25), nd, len * (0.62 + rnd() * 0.15), r * 0.62, depth - 1);
      }
    };
    const trunkH = 3 + rnd() * 1.5;
    grow(new THREE.Vector3(0, -0.3, 0), new THREE.Vector3((rnd() - 0.5) * 0.1, 1, (rnd() - 0.5) * 0.1).normalize(), trunkH, 0.32 + rnd() * 0.08, 3);
    for (const l of leaves) crown.add(l); crown.divideScalar(leaves.length);
    const cards = [];
    for (const l of leaves) for (let k = 0; k < 6; k++) { const c = l.clone().add(new THREE.Vector3((rnd() - 0.5) * 1.6, (rnd() - 0.3) * 1.1, (rnd() - 0.5) * 1.6)); cards.push(this._leafCard(c, 1.5 + rnd() * 0.8, rnd, crown)); }
    // fill the crown interior a little
    for (let k = 0; k < 14; k++) { const c = crown.clone().add(new THREE.Vector3((rnd() - 0.5) * 3, (rnd() - 0.5) * 2, (rnd() - 0.5) * 3)); cards.push(this._leafCard(c, 1.8, rnd, crown)); }
    return { wood: this._branchGeo(segs), leaf: mergeGeometries(cards), crown, height: crown.y + 2.5, trunkR: 0.35 };
  }
  _pine(seed) {
    const rnd = mulberry32(seed), H = 9 + rnd() * 4, segs = [{ a: new THREE.Vector3(0, -0.3, 0), b: new THREE.Vector3(0, H, 0), r0: 0.3, r1: 0.04 }], cards = [];
    const center = new THREE.Vector3(0, H * 0.55, 0);
    // a full, dense conifer: many whorls of drooping branches, each carrying three overlapping needle cards, so the
    // trunk is hidden inside the crown (it used to read as a bare pole with a few sprigs)
    const tiers = 15;
    for (let t = 0; t < tiers; t++) {
      const y = 1.8 + (t / tiers) * (H - 2.2) + (rnd() - 0.5) * 0.25, rad = (1 - t / tiers) * 2.9 + 0.45, n = 9 - Math.floor(t / 4);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + rnd() * 0.9, dir = new THREE.Vector3(Math.cos(a), -0.28 - rnd() * 0.12, Math.sin(a));
        const s = new THREE.Vector3(0, y, 0), e = s.clone().addScaledVector(dir, rad);
        segs.push({ a: s, b: e, r0: 0.06, r1: 0.02 });
        // needle cards along the branch, drooping
        for (let k = 0; k < 3; k++) {
          const g = new THREE.PlaneGeometry(rad * 1.15, 1.25); g.translate(rad * 0.55, 0, 0);
          g.rotateX([-0.35, 0.55, 1.4][k]); g.rotateZ(-0.28); g.rotateY(-a); g.translate(0, y, 0);
          const p = g.attributes.position, nn = g.attributes.normal;
          for (let v = 0; v < p.count; v++) { const d = new THREE.Vector3(p.getX(v), p.getY(v) - y + 0.5, p.getZ(v)).normalize(); nn.setXYZ(v, d.x, d.y, d.z); }
          g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(p.count * 3).fill(0.62 + t / tiers * 0.45 + (k === 2 ? -0.08 : 0)), 3));
          cards.push(g.toNonIndexed());
        }
      }
    }
    return { wood: this._branchGeo(segs), leaf: mergeGeometries(cards), crown: center, height: H, trunkR: 0.3, pine: true };
  }
  _foliageMaterial(map) {
    const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8, vertexColors: true, alphaToCoverage: RENDER.msaa > 0 });   // smooth leaf edges with MSAA (no jagged cut-outs)
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, windUniforms);
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime, uWind; uniform vec4 uPush;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          #ifdef USE_INSTANCING
          vec3 ip = vec3(instanceMatrix[3][0], instanceMatrix[3][1], instanceMatrix[3][2]);
          // a blast of wind nearby: the crown is shoved away from it and shakes
          vec2 away = ip.xz - uPush.xy; float pd = length(away); float pk = smoothstep(uPush.z * 1.8 + 3.0, 0.0, pd) * uPush.w;
          if (pk > 0.001) { vec3 ld = inverse(mat3(instanceMatrix)) * vec3(away / max(pd, 0.01), 0.0).xzy; ld = vec3(ld.x, 0.0, ld.z); float hh = max(0.0, position.y);
            transformed += ld * pk * hh * 0.09 * (0.75 + 0.35 * sin(uTime * 14.0 + hh)); transformed.y -= pk * hh * hh * 0.004; }
          #else
          vec3 ip = vec3(0.0);
          #endif
          float sway = (0.04 + uWind * 0.1) * max(0.0, position.y) * 0.12;
          transformed.x += sin(uTime * 1.2 + ip.x * 0.3 + ip.z * 0.2) * sway + sin(uTime * 5.0 + position.x * 3.0 + position.y * 2.0) * 0.04 * (0.4 + uWind);
          transformed.z += cos(uTime * 1.0 + ip.z * 0.3) * sway * 0.6;`);
      sh.fragmentShader = sh.fragmentShader.replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n totalEmissiveRadiance += diffuseColor.rgb * 0.06;');
    };
    return m;
  }
  _treeVariants() {
    const T = this.game.textures, bark = T.get('bark');
    this.barkMat = new THREE.MeshStandardMaterial({ map: bark.map, normalMap: bark.normal, roughness: 0.95 });
    const leafMat = this._foliageMaterial(T.get('leaves').map), needleMat = this._foliageMaterial(T.get('needles').map);
    this.variants = [];
    for (let i = 0; i < 3; i++) { const v = this._broadleaf(100 + i * 7); v.leafMat = leafMat; this.variants.push(v); }
    for (let i = 0; i < 2; i++) { const v = this._pine(300 + i * 11); v.leafMat = needleMat; this.variants.push(v); }
    // far versions: a few big leaf cards + a stick (cheap)
    for (const v of this.variants) {
      const r = mulberry32(9), cards = [];
      if (v.pine) { for (let k = 0; k < 6; k++) { const g = new THREE.ConeGeometry(2.6 - k * 0.38, 2.4, 7, 1, true); g.translate(0, 2.5 + k * 1.3 * (v.height / 12), 0); g.setAttribute('color', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 3).fill(0.75), 3)); g.deleteAttribute('uv'); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2).fill(0.5), 2)); cards.push(g.toNonIndexed()); } }
      else for (let k = 0; k < 12; k++) cards.push(this._leafCard(v.crown.clone().add(new THREE.Vector3((r() - 0.5) * 3.6, (r() - 0.5) * 2.4, (r() - 0.5) * 3.6)), 3.2, r, v.crown));
      v.farLeaf = mergeGeometries(cards);
      v.farWood = new THREE.CylinderGeometry(0.12, 0.32, v.pine ? v.height : 4, 5, 1, true).translate(0, (v.pine ? v.height : 4) / 2 - 0.3, 0);
      v.farMat = v.pine ? new THREE.MeshStandardMaterial({ color: 0x2c4a26, roughness: 0.9, vertexColors: true }) : v.leafMat;
    }
  }
  _placeTrees() {
    const g = this.game, T = g.terrain, rnd = mulberry32(2024), want = Math.round(2600 * this.Q.trees), pts = [];
    let tries = 0;
    while (pts.length < want && tries++ < want * 30) {
      const x = (rnd() * 2 - 1) * 440, z = (rnd() * 2 - 1) * 440;
      const r = Math.hypot(x, z); if (r > 460) continue;
      const forest = NZ.fbm(x / 160, z / 160, 3) * 0.5 + 0.5;
      if (rnd() > smoothstep(0.42, 0.7, forest) * 0.9 + 0.04) continue;
      const h = T.heightAt(x, z); if (h < 1.8 || h > 110) continue;
      const n = T.normalAt(x, z); if (n.y < 0.82) continue;
      if (pathWeight(x, z) > 0.1) continue;
      if (this.blocked(x, z)) continue;
      if (T.waterAt(x, z) !== null) continue;
      const sn = snowAt(x, z); if (sn > 0.02 && rnd() < sn * 0.88) continue;   // the forest thins out into the snow
      const pine = sn > 0.12 || h > 22 || (r > PLAY_RADIUS - 40) ? rnd() < 0.8 + sn : rnd() < 0.3;
      const vi = pine ? 3 + ((rnd() * 2) | 0) : (rnd() * 3) | 0;
      pts.push({ x, z, y: h, vi, s: 0.75 + rnd() * 0.6, rot: rnd() * Math.PI * 2 });
    }
    this.treeList = pts;
    for (const p of pts) { const v = this.variants[p.vi]; p.col = g.collision.addCircle(p.x, p.z, v.trunkR * p.s, p.y - 1, p.y + v.height * p.s, 'tree'); }
    // instanced meshes per variant: near (full detail) and far
    this.inst = this.variants.map((v, i) => {
      const count = pts.filter((p) => p.vi === i).length;
      const mk = (geo, mat, shadow) => { const m = new THREE.InstancedMesh(geo, mat, Math.max(1, count)); m.castShadow = shadow; m.receiveShadow = true; m.count = 0; m.frustumCulled = false; g.scene.add(m); return m; };
      return { nearW: mk(v.wood, this.barkMat, true), nearL: mk(v.leaf, v.leafMat, true), farW: mk(v.farWood, this.barkMat, false), farL: mk(v.farLeaf, v.farMat, false), list: pts.filter((p) => p.vi === i) };
    });
    this._lod(new THREE.Vector3(0, 0, 0));
  }
  // places where nothing should grow (buildings, plazas)
  blocked(x, z) {
    const V = PLACES.village, C = PLACES.circle, S = PLACES.shrine, D = PLACES.dock;
    if (Math.hypot(x - V.x, z - V.z) < V.r + 6) return true;
    if (Math.hypot(x - C.x, z - C.z) < C.r + 10) return true;
    if (Math.hypot(x - S.x, z - S.z) < S.r + 4) return true;
    if (Math.hypot(x - D.x, z - D.z) < 14) return true;
    if (Math.hypot(x - PLACES.falls.x, z - PLACES.falls.z) < 14) return true;
    if (PLACES.sanctum && Math.hypot(x - PLACES.sanctum.x, z - PLACES.sanctum.z) < PLACES.sanctum.r + 6) return true;
    for (const k of ['north', 'south', 'earth', 'fire', 'glacier']) { const R = PLACES[k]; if (Math.hypot(x - R.x, z - R.z) < R.r + 8) return true; }
    if (Math.hypot(x - PLACES.fire.x, z - PLACES.fire.z) < PLACES.fire.r + 30 && (((Math.sin(x * 12.9898 + z * 78.233) * 43758.5453) % 1) + 1) % 1 < 0.85) return true;
    for (const b of this.game.noGrow || []) if (Math.hypot(x - b[0], z - b[1]) < b[2]) return true;
    return false;
  }
  _lod(cam) {
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p = new THREE.Vector3(), Y = new THREE.Vector3(0, 1, 0);
    const near = 110 * this.Q.viewDist, far = 900;
    for (const I of this.inst) {
      let ni = 0, fi = 0;
      for (const t of I.list) {
        const d = Math.hypot(t.x - cam.x, t.z - cam.z); if (d > far) continue;
        q.setFromAxisAngle(Y, t.rot); sc.setScalar(t.s); p.set(t.x, t.y, t.z); m4.compose(p, q, sc);
        if (d < near) { I.nearW.setMatrixAt(ni, m4); I.nearL.setMatrixAt(ni, m4); ni++; } else { I.farW.setMatrixAt(fi, m4); I.farL.setMatrixAt(fi, m4); fi++; }
      }
      I.nearW.count = I.nearL.count = ni; I.farW.count = I.farL.count = fi;
      for (const m of [I.nearW, I.nearL, I.farW, I.farL]) sendUsed(m);
    }
  }
  // ---------------- rocks & bushes ----------------
  _rockGeo(seed, detail = 3) {
    const g = new THREE.IcosahedronGeometry(1, detail), p = g.attributes.position, s = new Simplex(seed), r = mulberry32(seed);
    const sx = 0.8 + r() * 0.6, sy = 0.5 + r() * 0.4, sz = 0.8 + r() * 0.5;
    for (let i = 0; i < p.count; i++) {
      const v = new THREE.Vector3(p.getX(i), p.getY(i), p.getZ(i)); const n = s.fbm(v.x * 1.3, v.y * 1.3 + v.z, 4) * 0.35 + s.noise(v.x * 4, v.z * 4 + v.y) * 0.06;
      v.multiplyScalar(1 + n); v.y = Math.max(v.y, -0.35); v.x *= sx; v.y *= sy; v.z *= sz; p.setXYZ(i, v.x, v.y, v.z);
    }
    g.computeVertexNormals(); return g;
  }
  _rocks() {
    const g = this.game, T = g.terrain, tx = g.textures.get('rock'), rnd = mulberry32(55);
    this.rockMat = new THREE.MeshStandardMaterial({ map: tx.map, normalMap: tx.normal, roughness: 0.9, color: 0xd8d2c8 });
    this.rockMat.onBeforeCompile = (sh) => {   // triplanar mapping (no stretched texture on the lumpy rocks)
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN;').replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\n vTP = position * 0.6; vTN = normal;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec3 vTP; varying vec3 vTN;')
        .replace('#include <map_fragment>', 'vec3 tw = pow(abs(vTN), vec3(4.0)); tw /= tw.x + tw.y + tw.z; vec4 tc = texture2D(map, vTP.zy) * tw.x + texture2D(map, vTP.xz) * tw.y + texture2D(map, vTP.xy) * tw.z; diffuseColor *= tc;')
        .replace('#include <normal_fragment_maps>', '');
    };
    this.rockGeos = [0, 1, 2, 3].map((i) => this._rockGeo(900 + i, PHONE ? 2 : 3));
    const want = Math.round(700 * this.Q.trees), lists = [[], [], [], []];
    for (let k = 0; k < want * 6 && lists.flat().length < want; k++) {
      const x = (rnd() * 2 - 1) * 450, z = (rnd() * 2 - 1) * 450;
      const n = T.normalAt(x, z), h = T.heightAt(x, z); const rocky = n.y < 0.9 || NZ.fbm(x / 60, z / 60, 2) > 0.35;
      if (!rocky && rnd() > 0.15) continue; if (this.blocked(x, z) || pathWeight(x, z) > 0.2) continue;
      const big = rnd() < 0.12, s = big ? 2.5 + rnd() * 3 : 0.3 + rnd() * 1.1;
      lists[(rnd() * 4) | 0].push({ x, z, y: h - s * 0.15, s, rot: rnd() * 6.28, tilt: (rnd() - 0.5) * 0.4 });
    }
    // a few boulders by the lake shore and the falls
    this.rocks = lists.map((L, i) => {
      const m = new THREE.InstancedMesh(this.rockGeos[i], this.rockMat, Math.max(1, L.length)), m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler();
      L.forEach((r, j) => { e.set(r.tilt, r.rot, r.tilt * 0.5); q.setFromEuler(e); m4.compose(new THREE.Vector3(r.x, r.y, r.z), q, new THREE.Vector3(r.s, r.s, r.s)); m.setMatrixAt(j, m4); if (r.s > 0.7) g.collision.addCircle(r.x, r.z, r.s * 0.9, r.y - 1, r.y + r.s * 0.6, 'rock'); });
      m.castShadow = true; m.receiveShadow = true; g.scene.add(m); this._near(m, L.map((r) => [r.x, r.z, r.s > 2 ? 420 : 60 + r.s * 110])); return m;
    });
  }
  _bushes() {
    const g = this.game, T = g.terrain, rnd = mulberry32(77), cards = [], c0 = new THREE.Vector3(0, 0.5, 0);
    for (let k = 0; k < 9; k++) cards.push(this._leafCard(new THREE.Vector3((rnd() - 0.5) * 1.2, 0.3 + rnd() * 0.6, (rnd() - 0.5) * 1.2), 1.1, rnd, c0));
    const geo = mergeGeometries(cards), list = [];
    const want = Math.round(1400 * this.Q.trees);
    for (let k = 0; k < want * 5 && list.length < want; k++) {
      const x = (rnd() * 2 - 1) * 420, z = (rnd() * 2 - 1) * 420, h = T.heightAt(x, z);
      if (h < 1.5 || T.normalAt(x, z).y < 0.85 || this.blocked(x, z) || pathWeight(x, z) > 0.1) continue;
      if (rnd() > NZ.fbm(x / 90, z / 90, 2) * 0.5 + 0.55) continue;
      if (rnd() < snowAt(x, z) * 1.1) continue;
      list.push([x, h, z, 0.6 + rnd() * 0.8, rnd() * 6.28]);
    }
    const m = new THREE.InstancedMesh(geo, this.variants[0].leafMat, list.length), m4 = new THREE.Matrix4(), q = new THREE.Quaternion();
    list.forEach((b, i) => { q.setFromAxisAngle(new THREE.Vector3(0, 1, 0), b[4]); m4.compose(new THREE.Vector3(b[0], b[1] - 0.1, b[2]), q, new THREE.Vector3(b[3], b[3], b[3])); m.setMatrixAt(i, m4); });
    m.castShadow = true; m.receiveShadow = true; g.scene.add(m); this.bushes = m; this._near(m, list.map((b) => [b[0], b[2], 130]));
  }
  // phones: of the stones and bushes of the whole valley only those near enough to be seen are drawn ([x, z, how far])
  _near(mesh, at) { if (!PHONE) return; mesh.frustumCulled = false; (this._nearL ||= []).push({ mesh, at, all: mesh.instanceMatrix.array.slice() }); }
  _nearUpdate(cam) {
    for (const { mesh, at, all } of this._nearL || []) { const A = mesh.instanceMatrix.array; let n = 0;
      for (let i = 0; i < at.length; i++) { const p = at[i]; if (Math.hypot(p[0] - cam.x, p[1] - cam.z) > p[2]) continue; for (let k = 0; k < 16; k++) A[n * 16 + k] = all[i * 16 + k]; n++; }
      mesh.count = n; sendUsed(mesh); }
  }
  update(dt, cam, player) {
    windUniforms.uTime.value += dt;
    windUniforms.uWind.value = this.game.sky.cur.wind;
    if (player) windUniforms.uPlayer.value.copy(player);
    const p = windUniforms.uPush.value; p.w = Math.max(0, p.w - dt * 0.8);
    this.grassU.uCenter.value.set(cam.x, cam.z);
    this.lodTimer -= dt; if (this.lodTimer < 0) { this.lodTimer = 0.6; const L = this._lodAt; if (!L || Math.hypot(cam.x - L.x, cam.z - L.z) > 5) { this._lodAt = { x: cam.x, z: cam.z }; this._lod(cam); this._nearUpdate(cam); } }   // (standing still: nothing to redo)
  }
  // a spell flattens the grass around a point for a moment
  push(x, z, r, k = 1) { windUniforms.uPush.value.set(x, z, r, k); }
}
