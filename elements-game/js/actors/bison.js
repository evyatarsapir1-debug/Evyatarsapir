// The flying sky bison: a huge, gentle, six-ton fantasy beast and the hero's own mount. It has no wings: it swims
// through the air with its broad flat tail, as a fish swims through water.
// Original design: a long, deep, round-shouldered bison body on four short pillar legs; thick white-and-pale-grey fur,
// long and shaggy on the head, the neck ruff, the chest, the belly and the legs; a broad friendly face with big round
// brown eyes, a wide soft muzzle, big drooping ears, two great pale horns curving out and up from the sides of the head;
// a blue arrow growing in the fur from the forehead down the whole spine to the tail, with matching blue chevrons on
// the forelegs and an arrowhead on the tail paddle.
// Everything is built in code (geometry + canvas textures) and animated procedurally: breathing, blinking, ears, a
// heavy walk and a rolling gallop, the crouch and tail-slam of the take-off, swimming through the sky with the tail
// (it beats harder to climb and steers like a rudder in turns), the legs paddling in flight, soft landings, the fur
// (shells + hair cards) moving in the wind.
// It lives in the world: you call it (it flies in from far away and lands near you on clear ground), it follows you on
// foot or in the air, takes orders (come / wait here / follow / go), and you and your companions ride it on a saddle
// with a seat for each of you.
import * as THREE from 'three';
import { RENDER } from '../render/renderer.js';
import { mergeParts } from '../core/mergeparts.js';
import { clamp, damp, dampAngle, angleDiff, lerp, smoothstep } from '../core/util.js';

const SC = 1.28;                           // the whole animal is modelled in "model metres" and scaled up by this
const BODY_Y = 2.0;                        // body centre above the hooves (model metres)
const WHITE = new THREE.Color(0.78, 0.77, 0.74), GREY = new THREE.Color(0.52, 0.52, 0.53), CREAM = new THREE.Color(0.8, 0.75, 0.66), BLUE = new THREE.Color(0.1, 0.36, 0.78);
const FACE = new THREE.Color(0.4, 0.31, 0.25), NOSE = new THREE.Color(0.2, 0.17, 0.17), PINK = new THREE.Color(0.72, 0.5, 0.5), HOOF = new THREE.Color(0.2, 0.18, 0.17);
const HEAD_AT = new THREE.Vector3(0, 0.32, 2.88);   // the head's pivot in the body
const TAIL_AT = new THREE.Vector3(0, 0.42, -2.42), TAIL_N = 6, TAIL_SEG = 0.42;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const MODE_HE = { come: 'בא אליך', wait: 'מחכה', follow: 'עוקב', leave: 'עף משם', ride: 'ברכיבה', arrive: 'בדרך אליך', away: '' };

// ---------- the blue arrow, grown into the fur ----------
// in body coordinates: an arrowhead on the forehead pointing at the nose, then a shaft down the neck and the spine
const ARROW_TIP = HEAD_AT.z + 0.74, ARROW_BASE = HEAD_AT.z - 0.12, ARROW_HW = 0.62, SHAFT_HW = 0.22;
function arrowMask(x, z, up) {
  if (up < 0.05) return 0;
  let hw;
  if (z > ARROW_TIP) return 0;
  if (z > ARROW_BASE) hw = ARROW_HW * (ARROW_TIP - z) / (ARROW_TIP - ARROW_BASE);     // the arrowhead
  else hw = SHAFT_HW;
  return smoothstep(hw + 0.05, hw - 0.04, Math.abs(x)) * smoothstep(0.05, 0.35, up);
}
// a little colour noise so the white coat is not flat
const hash = (x, y, z) => { const s = Math.sin(x * 127.1 + y * 311.7 + z * 74.7) * 43758.5453; return s - Math.floor(s); };
function coat(base, p) { const n = hash(Math.round(p.x * 6), Math.round(p.y * 6), Math.round(p.z * 6)); return base.clone().multiplyScalar(0.94 + n * 0.1); }

// ---------- textures ----------
function furTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 14000; i++) {
    const px = Math.random() * 512, py = Math.random() * 512, l = 150 + Math.random() * 105 | 0, a = Math.PI / 2 + (Math.random() - 0.5) * 0.45, L = 5 + Math.random() * 13;
    x.strokeStyle = `rgba(${l},${l},${l},${0.3 + Math.random() * 0.45})`; x.lineWidth = 0.5 + Math.random() * 1.1;
    for (const [ox, oy] of [[0, 0], [-512, 0], [0, -512], [-512, -512]]) { x.beginPath(); x.moveTo(px + ox, py + oy); x.quadraticCurveTo(px + ox + Math.cos(a) * L * 0.5 + 1.5, py + oy + Math.sin(a) * L * 0.5, px + ox + Math.cos(a) * L, py + oy + Math.sin(a) * L); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// strand cross-sections for the fur shells (white = a hair, its brightness = how long it is)
function strandTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 7000; i++) { const l = 80 + Math.random() * 175 | 0; x.fillStyle = `rgb(${l},${l},${l})`; const r = 0.6 + Math.random() * 1.1; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, r, r * 2.2, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// a lock of hair for the hair cards: many tapering strands growing from the bottom edge
function hairTexture() {
  const W = 64, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.clearRect(0, 0, W, H); x.lineCap = 'round';
  for (let i = 0; i < 70; i++) {
    const x0 = 6 + Math.random() * (W - 12), len = H * (0.55 + Math.random() * 0.45), bend = (Math.random() - 0.5) * 18, l = 205 + Math.random() * 50 | 0;
    for (let k = 0; k < 12; k++) {
      const t0 = k / 12, t1 = (k + 1) / 12;
      x.strokeStyle = `rgba(${l},${l},${l},${(1 - t0) * 0.85})`; x.lineWidth = (1 - t0) * 2.6 + 0.3;
      x.beginPath(); x.moveTo(x0 + bend * t0 * t0, H - len * t0); x.lineTo(x0 + bend * t1 * t1, H - len * t1); x.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
function blanketTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#7d1c18'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 3000; i++) { x.fillStyle = `rgba(0,0,0,${Math.random() * 0.12})`; x.fillRect(Math.random() * 256, Math.random() * 256, 2, 1); }
  x.strokeStyle = '#d9a640'; x.lineWidth = 10; x.strokeRect(10, 10, 236, 236); x.lineWidth = 3; x.strokeRect(26, 26, 204, 204);
  x.fillStyle = '#d9a640'; for (let i = 0; i < 8; i++) { const a = i / 8 * Math.PI * 2; x.beginPath(); x.arc(128 + Math.cos(a) * 46, 128 + Math.sin(a) * 46, 7, 0, 7); x.fill(); }
  x.beginPath(); x.arc(128, 128, 20, 0, 7); x.lineWidth = 4; x.stroke();
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}

// fur: the base coat plus shells pushed out along the normal (longer where the vertex says the fur is longer, drooping
// with gravity); the roots are shaded darker than the tips, the wind (and the flight speed) combs the shells back
function furMaterial(tex, U, shell = 0, strands = null) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.96, metalness: 0, bumpMap: tex, bumpScale: 1.4 });
  if (shell) { m.alphaMap = strands; m.alphaTest = 0.2 + shell * 0.42; m.bumpMap = null; }
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind; s.uniforms.uShell = { value: shell };
    s.vertexShader = 'uniform float uTime, uShell; uniform vec3 uWind; attribute float flen;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sh = uShell * 0.125 * flen;
      transformed += objectNormal * sh;
      transformed.y -= uShell * uShell * flen * 0.035;
      float wv = sin(uTime * 3.1 + position.x * 2.3 + position.z * 1.7) * 0.5 + 0.5;
      transformed += uWind * (uShell * uShell) * flen * (0.6 + 0.4 * wv) * 0.07;`);
    s.fragmentShader = 'uniform float uShell;\n' + s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.58, 1.08, uShell * uShell * (3.0 - 2.0 * uShell));   // deep at the roots, bright at the tips');
  };
  m.customProgramCacheKey = () => 'bisonfur2-' + shell;
  return m;
}
// the hair cards: locks of long hair (neck ruff, crown, cheeks, chest, belly fringe, legs, tail edges) that sway
function hairMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ map: hairTexture(), vertexColors: true, alphaTest: 0.32, side: THREE.DoubleSide, roughness: 0.95, alphaToCoverage: RENDER.msaa > 0 });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind;
    s.vertexShader = 'uniform float uTime; uniform vec3 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float hk = uv.y * uv.y;
      transformed += uWind * hk * 0.22;
      transformed.x += sin(uTime * 2.3 + position.x * 3.1 + position.z * 2.2) * 0.03 * hk;
      transformed.z += cos(uTime * 1.9 + position.y * 2.7 + position.x * 1.3) * 0.03 * hk;`);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', '#include <color_fragment>\n diffuseColor.rgb *= mix(0.72, 1.05, vMapUv.y);');
  };
  m.customProgramCacheKey = () => 'bisonhair';
  return m;
}
// deform a sphere: fn(p, unit, o) moves the vertex (p), returns its colour and may set o.f (the fur length there).
// polesZ: the sphere's poles point forward / back (hidden where the neck and tail join, not on the back)
const PHONE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
function blob(seg, fn, polesZ = false) {
  if (PHONE) seg = Math.max(14, Math.round(seg * 0.74));   // phones: about half the triangles (every fur layer draws them again)
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.66)); if (polesZ) g.rotateX(Math.PI / 2);
  const P = g.attributes.position, col = new Float32Array(P.count * 3), fl = new Float32Array(P.count), u = new THREE.Vector3(), p = new THREE.Vector3(), o = {};
  for (let i = 0; i < P.count; i++) { u.fromBufferAttribute(P, i); p.copy(u); o.f = 1; const c = fn(p, u, o); P.setXYZ(i, p.x, p.y, p.z); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; fl[i] = o.f; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.setAttribute('flen', new THREE.BufferAttribute(fl, 1)); g.computeVertexNormals(); return g;
}
function withFur(g, f = 1) { if (!g.attributes.flen) g.setAttribute('flen', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count).fill(f), 1)); return g; }
function colored(g, color) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }
// a horn: a tapering tube along a curve with growth rings near the base; pale ivory going honey-coloured to the tip
function hornGeo(points) {
  const seg = 30, rad = 12, curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, rad, false), P = g.attributes.position, c = new THREE.Vector3(), p = new THREE.Vector3();
  const col = new Float32Array(P.count * 3);
  for (let i = 0; i <= seg; i++) {
    const t = i / seg; curve.getPointAt(t, c);
    const r = lerp(0.135, 0.022, Math.pow(t, 0.85)) * (1 + 0.07 * Math.sin(t * 46) * (1 - smoothstep(0.3, 0.6, t)));
    const cc = new THREE.Color(0.5, 0.38, 0.27).lerp(new THREE.Color(0.13, 0.09, 0.07), smoothstep(0.35, 1, t)).multiplyScalar(1 - 0.12 * (Math.sin(t * 46) * 0.5 + 0.5) * (1 - smoothstep(0.3, 0.6, t)));
    for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.fromBufferAttribute(P, k).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, p.x, p.y, p.z); col.set([cc.r, cc.g, cc.b], k * 3); }
  }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
// hair cards grown on a geometry: pick(p, n) says how likely a lock grows there (0-1); each lock grows out along the
// surface normal, falls with gravity and combs back, and takes the colour of the coat where it grows
function hairCards(geo, n, pick, o) {
  const P = geo.attributes.position, N = geo.attributes.normal, C = geo.attributes.color, cnt = P.count;
  const pos = [], nor = [], uv = [], col = [], idx = [];
  const p = new THREE.Vector3(), nm = new THREE.Vector3(), d = new THREE.Vector3(), s = new THREE.Vector3(), a = new THREE.Vector3(), b = new THREE.Vector3(), cc = new THREE.Color();
  let made = 0;
  for (let tries = 0; made < n && tries < n * 40; tries++) {
    const i = Math.random() * cnt | 0; p.fromBufferAttribute(P, i); nm.fromBufferAttribute(N, i);
    if (Math.random() > pick(p, nm)) continue;
    cc.fromBufferAttribute(C, i);
    const len = o.len * 0.75 * (0.65 + Math.random() * 0.7), w = (o.w || 0.16) * 1.3 * (0.7 + Math.random() * 0.6);
    d.copy(nm).multiplyScalar((o.out ?? 1) * 0.55).add(_v3.set((Math.random() - 0.5) * 0.5, -(o.down ?? 0.5), -(o.back ?? 0.3))).normalize();
    s.crossVectors(d, nm); if (s.lengthSq() < 1e-4) s.set(1, 0, 0); s.normalize().applyAxisAngle(d, (Math.random() - 0.5) * 1.2);
    const base = pos.length / 3; a.copy(p).addScaledVector(nm, -0.03);
    for (let r = 0; r <= 2; r++) {
      const t = r / 2; b.copy(a).addScaledVector(d, len * t); b.y -= len * t * t * ((o.droop ?? 0.35) + 0.15); b.addScaledVector(nm, -len * t * t * 0.12);
      const ww = w * (1 - t * 0.35);
      for (const side of [-1, 1]) { pos.push(b.x + s.x * ww * side * 0.5, b.y + s.y * ww * side * 0.5, b.z + s.z * ww * side * 0.5); nor.push(nm.x, nm.y, nm.z); uv.push(side < 0 ? 0 : 1, t); col.push(cc.r, cc.g, cc.b); }
    }
    for (let r = 0; r < 2; r++) { const k = base + r * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    made++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setIndex(idx);
  return g;
}

// a rope whose two ends move (the reins): a sagging curve re-skinned every frame
class Rope {
  constructor(mat, n = 14, r = 0.022) {
    this.n = n; this.r = r; const K = 5, pos = new Float32Array((n + 1) * K * 3), idx = [];
    for (let i = 0; i < n; i++) for (let j = 0; j < K; j++) { const a = i * K + j, b = i * K + (j + 1) % K, c2 = a + K, d = b + K; idx.push(a, c2, b, b, c2, d); }
    this.g = new THREE.BufferGeometry(); this.g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); this.g.setIndex(idx);
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.K = K;
  }
  set(a, b, sag) {
    const P = this.g.attributes.position, K = this.K, t = new THREE.Vector3(), n1 = new THREE.Vector3(), n2 = new THREE.Vector3(), c = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0);
    t.subVectors(b, a).normalize(); n1.crossVectors(t, up).normalize(); if (n1.lengthSq() < 0.5) n1.set(1, 0, 0); n2.crossVectors(n1, t);
    for (let i = 0; i <= this.n; i++) {
      const s = i / this.n; c.lerpVectors(a, b, s); c.y -= Math.sin(Math.PI * s) * sag;
      for (let j = 0; j < K; j++) { const an = j / K * Math.PI * 2; P.setXYZ(i * K + j, c.x + (n1.x * Math.cos(an) + n2.x * Math.sin(an)) * this.r, c.y + (n1.y * Math.cos(an) + n2.y * Math.sin(an)) * this.r, c.z + (n1.z * Math.cos(an) + n2.z * Math.sin(an)) * this.r); }
    }
    P.needsUpdate = true; this.g.computeVertexNormals(); this.g.computeBoundingSphere();
  }
}

export class Bison {
  constructor(game) {
    this.game = game; const U = this.U = { uTime: { value: 0 }, uWind: { value: new THREE.Vector3() } };
    const phone = matchMedia('(pointer: coarse)').matches, SHELLS = phone ? 4 : 8, HAIR = phone ? 0.55 : 1;
    const fur = furTexture(), strands = strandTexture(); fur.repeat.set(4, 3); strands.repeat.set(38, 24);   // (fine, dense hairs)
    const furM = furMaterial(fur, U), shellM = Array.from({ length: SHELLS }, (_, k) => furMaterial(fur, U, (k + 1) / SHELLS, strands));
    const hairM = hairMaterial(U);
    this.mats = [furM, ...shellM, hairM];
    const root = this.root = new THREE.Group(); root.name = 'bison';
    const scaleG = this.scaleG = new THREE.Group(); scaleG.scale.setScalar(SC); root.add(scaleG);
    const body = this.body = new THREE.Group(); body.position.y = BODY_Y; scaleG.add(body);
    const addFur = (geo, parent, shells = true) => { withFur(geo); const m = new THREE.Mesh(geo, furM); m.castShadow = true; m.receiveShadow = true; parent.add(m); if (shells) for (const s of shellM) { const o = new THREE.Mesh(geo, s); o.castShadow = false; parent.add(o); } return m; };
    const addHair = (geo, parent, n, pick, o) => { const m = new THREE.Mesh(hairCards(geo, Math.round(n * HAIR), pick, o), hairM); m.castShadow = !phone; m.frustumCulled = false; parent.add(m); return m; };

    // ---- the body: long, deep and round; a broad, almost flat back (room for a saddle), full shoulders, a low
    // belly; white on the back, pale grey on the lower flanks, creamy underneath ----
    const torso = blob(96, (p, u, o) => {
      const x = u.x, y = u.y, z = u.z;
      let X = x * 1.24, Y = y * 1.04, Z = z * 2.6;
      if (y > 0) { X *= 1 + 0.07 * y; Y = y * 0.94 - 0.1 * y * y * y; } else Y *= 1.04 + 0.1 * Math.exp(-(z * z) / 0.3);
      const sh = Math.exp(-((z - 0.42) ** 2) / 0.1);                 // the shoulders: a little higher and fuller
      if (y > 0) Y += 0.16 * y * sh; X *= 1 + 0.07 * sh;
      if (z < -0.55) X *= 1 - 0.07 * (-z - 0.55);                    // a rounded rump
      p.set(X, Y, Z);
      o.f = 1 + 0.9 * smoothstep(-0.55, -0.95, y) + 0.7 * smoothstep(0.55, 0.95, z);   // a shaggy belly and chest
      let c = coat(WHITE, p).lerp(GREY, smoothstep(0.15, -0.75, y) * 0.45).lerp(CREAM, smoothstep(-0.7, -0.98, y) * 0.5);
      return c.lerp(BLUE, arrowMask(X, Z, y));
    }, true);
    this.torso = addFur(torso, body);
    addHair(torso, body, 160, (p) => (p.y < -0.72 ? 1 : 0), { len: 0.42, w: 0.2, out: 0.25, down: 1, back: 0.1, droop: 0.1 });                     // belly fringe
    addHair(torso, body, 150, (p) => (p.z > 1.55 && p.y < 0.55 ? 1 : 0), { len: 0.48, w: 0.2, out: 1, down: 0.9, back: 0.2 });                        // chest
    addHair(torso, body, 90, (p) => (p.z > 0.6 && p.z < 1.8 && p.y > 0.5 && Math.abs(p.x) > 0.5 ? 0.8 : 0), { len: 0.32, w: 0.16, out: 1, down: 0.5, back: 0.6 });   // shoulders
    // ---- the neck: short and thick, buried in a long ruff ----
    const neck = blob(48, (p, u, o) => { p.set(u.x * 1.0, u.y * 0.98 + (u.y > 0 ? 0.08 * u.y : 0), u.z * 0.8); p.add(_v.set(0, 0.28, 2.18)); o.f = 1.9; return coat(WHITE, p).lerp(GREY, smoothstep(0, -0.9, u.y) * 0.3).lerp(BLUE, arrowMask(p.x, p.z, u.y)); });
    addFur(neck, body);
    addHair(neck, body, 260, (p, n) => (n.z > -0.4 ? 0.9 : 0.3), { len: 0.55, w: 0.22, out: 1, down: 0.6, back: 0.55, droop: 0.4 });

    // ---- the head: broad and round, a wide soft muzzle, a fluffy crown ----
    const head = this.head = new THREE.Group(); head.position.copy(HEAD_AT); head.scale.setScalar(1.14); body.add(head);
    const H = (p) => _v.copy(p).add(HEAD_AT);   // head point -> body point (for the arrow)
    const skull = blob(72, (p, u, o) => {
      let X = u.x * 0.84, Y = u.y * 0.74, Z = u.z * 0.78;
      if (u.y > 0) X *= 1 + 0.06 * u.y;                              // a broad brow
      if (Z > 0.2) { const t = (Z - 0.2) / 0.58; Y -= 0.12 * t * t; }
      p.set(X, Y, Z);
      const face = smoothstep(0.25, 0.5, u.z) * smoothstep(0.3, 0.12, u.y) * smoothstep(0.82, 0.55, Math.abs(u.x));   // the face below the brow
      o.f = lerp(0.7 + 0.8 * smoothstep(0.3, 0.8, u.y) + 0.5 * smoothstep(0.5, 0.9, Math.abs(u.x)) * smoothstep(0.3, -0.4, u.y), 0.25, face);
      const q = H(p), up = u.y > 0.12 ? Math.max(u.y, u.y * 0.4 + u.z * 0.75) : 0;
      return coat(WHITE, p).lerp(GREY, smoothstep(-0.1, -0.9, u.y) * 0.25).lerp(coat(FACE, p), face).lerp(BLUE, arrowMask(q.x, q.z, up) * (1 - face));
    }, true);
    addFur(skull, head);
    addHair(skull, head, 80, (p) => (p.y > 0.45 && p.z < 0.45 ? 1 : 0), { len: 0.3, w: 0.18, out: 1, down: 0.15, back: 0.7, droop: 0.2 });                // the crown
    addHair(skull, head, 70, (p) => (Math.abs(p.x) > 0.6 && p.y < 0.05 && p.z < 0.45 ? 1 : 0), { len: 0.3, w: 0.16, out: 1, down: 0.6, back: 0.35 });  // cheeks
    // the fur cap: a thick fluffy forelock over the brow with the arrow on it, its fringe hanging over the eyes
    const cap = blob(48, (p, u, o) => {
      const X = u.x * 0.86, Y = u.y * 0.5 * (u.y < 0 ? 0.7 : 1), Z = u.z * 0.62;
      p.set(X, Y, Z); p.add(_v.set(0, 0.32, 0.24)); o.f = 1.5 + 0.5 * smoothstep(0.2, 0.9, u.z);
      // the arrow: its shaft over the top of the cap, the arrowhead down its front pointing at the nose
      let m = 0;
      if (u.z > 0.3) { const t = clamp((u.y + 0.6) / 1.15, 0, 1), hw = 0.62 * t; m = u.y > -0.6 ? smoothstep(hw + 0.04, hw - 0.03, Math.abs(X)) : 0; }
      else if (u.y > 0.15) m = smoothstep(SHAFT_HW + 0.04, SHAFT_HW - 0.03, Math.abs(X));
      return coat(WHITE, p).lerp(BLUE, m);
    }, true);
    addFur(cap, head);
    addHair(cap, head, 110, (p, n) => (p.z > 0.6 && n.y < 0.2 && n.z > 0.3 && Math.abs(p.x) > 0.12 ? 1 : 0), { len: 0.2, w: 0.2, out: 0.4, down: 1, back: -0.2, droop: 0.4 });
    addHair(cap, head, 70, (p) => (p.y > 0.55 && Math.abs(p.x) > 0.3 ? 1 : 0), { len: 0.26, w: 0.2, out: 1, down: 0.2, back: 0.6 });
    // the muzzle: wide, soft, short-haired, a big dark nose pad with flared nostrils
    const muzzle = blob(48, (p, u, o) => {
      let X = u.x * 0.7, Y = u.y * 0.44, Z = u.z * 0.4;
      if (u.z > 0) { Z *= 0.75; X *= 1 + 0.08 * u.z; }                      // a flat, broad front
      if (u.y < 0) X *= 1 + 0.12 * -u.y;                                     // full, drooping lips
      p.set(X, Y, Z); p.add(_v.set(0, -0.3, 0.6)); o.f = 0.22;
      return coat(FACE, p).multiplyScalar(lerp(0.85, 1.1, smoothstep(-0.8, 0.6, u.y)));
    });
    const snout = this.snout = new THREE.Group(); head.add(snout);   // the muzzle, nose and upper lip lift together when the mouth opens wide (they used to hang over it and hide it)
    addFur(muzzle, snout);
    const noseM = new THREE.MeshStandardMaterial({ color: new THREE.Color(0.09, 0.075, 0.07), roughness: 0.32, metalness: 0, bumpScale: 0.5 });
    const nose = new THREE.Mesh(new THREE.SphereGeometry(1, 28, 16), noseM); nose.scale.set(0.5, 0.17, 0.08); nose.position.set(0, -0.15, 0.9); nose.rotation.x = -0.4; nose.castShadow = true; snout.add(nose);
    const nostrilM = new THREE.MeshStandardMaterial({ color: 0x050404, roughness: 0.9 });
    for (const s of [-1, 1]) { const n = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 10), nostrilM); n.scale.set(0.1, 0.045, 0.04); n.position.set(s * 0.25, -0.175, 0.955); n.rotation.y = s * 0.45; n.rotation.z = s * 0.5; snout.add(n); }
    // a gentle smile: the line of the mouth under the nose and the cleft of the upper lip
    { const lineM = new THREE.MeshStandardMaterial({ color: 0x1e1512, roughness: 0.8 });
      const smile = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-0.58, -0.36, 0.66), new THREE.Vector3(-0.3, -0.47, 0.86), new THREE.Vector3(0, -0.43, 0.91), new THREE.Vector3(0.3, -0.47, 0.86), new THREE.Vector3(0.58, -0.36, 0.66)]), 24, 0.013, 5);
      snout.add(new THREE.Mesh(smile, lineM));
      snout.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(0, -0.22, 0.925), new THREE.Vector3(0, -0.33, 0.93), new THREE.Vector3(0, -0.43, 0.912)]), 8, 0.01, 5), lineM));
      // soft folds of skin across the chin and the throat
      const foldM = new THREE.MeshStandardMaterial({ color: FACE.clone().multiplyScalar(0.7), roughness: 0.9 });
      for (let k = 0; k < 3; k++) { const y = -0.7 - k * 0.1, z = 0.62 - k * 0.12, w = 0.5 + k * 0.06; const f = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([new THREE.Vector3(-w, y + 0.08, z - 0.22), new THREE.Vector3(-w * 0.5, y, z - 0.03), new THREE.Vector3(0, y - 0.02, z), new THREE.Vector3(w * 0.5, y, z - 0.03), new THREE.Vector3(w, y + 0.08, z - 0.22)]), 20, 0.03, 6); head.add(new THREE.Mesh(f, foldM)); } }
    // the mouth: a lower jaw that opens (calls, snorts, a friendly yawn) over a dark mouth
    const mouthIn = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), new THREE.MeshStandardMaterial({ color: 0x5a2a2a, roughness: 0.7 })); mouthIn.scale.set(0.5, 0.1, 0.28); mouthIn.position.set(0, -0.56, 0.66); head.add(mouthIn);
    const jaw = this.jaw = new THREE.Group(); jaw.position.set(0, -0.56, 0.4); head.add(jaw);
    const jawG = blob(32, (p, u, o) => { p.set(u.x * 0.6, u.y * 0.16, u.z * 0.36); p.add(_v.set(0, -0.03, 0.26)); o.f = 0.3; return coat(FACE, p).multiplyScalar(0.9); }); addFur(jawG, jaw);
    addHair(jawG, jaw, 40, (p) => (p.y < -0.1 ? 1 : 0), { len: 0.26, w: 0.15, out: 0.4, down: 1, back: 0.3 });   // a short beard under the chin
    // inside it: a dark red throat that opens up behind the jaw, a broad tongue and blunt grass-eater's teeth, above and
    // below (shown only while the mouth is really open: a roar, a sneeze)
    { const mouth = this.mouth = []; const add = (m, par) => { m.visible = false; par.add(m); mouth.push(m); return m; };
      const throat = add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0x3a0c0c, roughness: 0.6, side: THREE.DoubleSide })), head); throat.scale.set(0.5, 0.36, 0.2); throat.position.set(0, -0.8, 0.5); this.throat = throat;
      const tongue = add(new THREE.Mesh(new THREE.SphereGeometry(1, 20, 12), new THREE.MeshStandardMaterial({ color: 0xc0505a, roughness: 0.35 })), jaw); tongue.scale.set(0.3, 0.07, 0.34); tongue.position.set(0, 0.15, 0.28); tongue.rotation.x = -0.12; this.tongue = tongue;
      const toothM = new THREE.MeshStandardMaterial({ color: 0xe6d9ba, roughness: 0.4 }), box = new THREE.CylinderGeometry(0.82, 1, 2, 7, 1);
      for (const [par, y, z0] of [[snout, -0.66, 0.6], [jaw, 0.13, 0.2]]) { const T = new THREE.InstancedMesh(box, toothM, 8), M = new THREE.Matrix4(); T.frustumCulled = false;
        for (let i = 0; i < 8; i++) { const a = (i / 7 - 0.5) * 2.1; M.makeScale(0.066, 0.055, 0.04).setPosition(Math.sin(a) * 0.46, y, z0 + Math.cos(a) * 0.3 - 0.02); T.setMatrixAt(i, M); } add(T, par); } }
    // eyes: big, round and kind - white, a warm brown iris, a big pupil, a wet glint; fur eyelids that blink
    const scleraM = new THREE.MeshStandardMaterial({ color: 0xf2eee6, roughness: 0.3 }), irisM = new THREE.MeshStandardMaterial({ color: 0x2e1a0e, roughness: 0.3 }), pupilM = new THREE.MeshStandardMaterial({ color: 0x050505, roughness: 0.2 });
    const glintM = new THREE.MeshBasicMaterial({ color: 0xffffff }), corneaM = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.04, metalness: 0.1, transparent: true, opacity: 0.18 });
    this.lids = [];
    for (const s of [-1, 1]) {
      const eye = new THREE.Group(); eye.position.set(s * 0.56, 0.08, 0.5); eye.rotation.y = s * 0.66; eye.scale.setScalar(0.92); head.add(eye);
      eye.add(new THREE.Mesh(new THREE.SphereGeometry(0.13, 20, 14), scleraM));
      const iris = new THREE.Mesh(new THREE.CircleGeometry(0.088, 24), irisM); iris.position.z = 0.122; eye.add(iris);
      const pupil = new THREE.Mesh(new THREE.CircleGeometry(0.05, 20), pupilM); pupil.position.z = 0.1235; eye.add(pupil);
      const gl = new THREE.Mesh(new THREE.CircleGeometry(0.018, 10), glintM); gl.position.set(0.03, 0.035, 0.1245); eye.add(gl);
      eye.add(new THREE.Mesh(new THREE.SphereGeometry(0.134, 20, 14), corneaM));
      const lidG = colored(new THREE.SphereGeometry(0.146, 20, 10, 0, Math.PI * 2, 0, Math.PI * 0.5), FACE.clone().multiplyScalar(0.85)); withFur(lidG, 0.35);
      const lid = new THREE.Mesh(lidG, furM); eye.add(lid); lid.rotation.x = -0.35; this.lids.push(lid);
      const low = new THREE.Mesh(withFur(colored(new THREE.SphereGeometry(0.144, 20, 8, 0, Math.PI * 2, 0, Math.PI * 0.42), FACE.clone().multiplyScalar(0.9)), 0.35), furM); low.rotation.x = Math.PI + 0.55; eye.add(low);
      // a soft brow ridge of fur over each eye
      const brow = blob(16, (p, u, o) => { p.set(u.x * 0.22, u.y * 0.08, u.z * 0.14); o.f = 0.5; return coat(FACE, p); }); brow.translate(s * 0.55, 0.2, 0.52); const bm = addFur(brow, head); bm.rotation.z = 0;
    }
    // ears: big, soft and drooping, pink inside; they flick, perk up and lie back in flight
    this.ears = [];
    for (const s of [-1, 1]) {
      const ear = new THREE.Group(); ear.position.set(s * 0.74, 0.2, -0.2); head.add(ear);
      const outer = blob(24, (p, u, o) => { const t = clamp((u.x * s + 1) / 2, 0, 1); p.set(u.x * 0.34, u.y * 0.2 * (1 - 0.6 * t * t), u.z * 0.06); p.x += s * 0.32; o.f = 0.6; return coat(WHITE, p); });
      addFur(outer, ear);
      const inner = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), new THREE.MeshStandardMaterial({ color: PINK, roughness: 0.75 })); inner.scale.set(0.25, 0.11, 0.03); inner.position.set(s * 0.33, 0, 0.045); ear.add(inner);
      addHair(outer, ear, 16, (p) => (Math.abs(p.x) > 0.5 ? 1 : 0), { len: 0.16, w: 0.1, out: 0.6, down: 0.6, back: 0 });
      ear.rotation.z = -s * 0.55; this.ears.push({ g: ear, s });
    }
    // horns: from the upper sides of the head, out sideways, then sweeping up and a little back, tips turning in
    for (const s of [-1, 1]) {
      const g = hornGeo([new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.3, 0.04, 0), new THREE.Vector3(s * 0.58, 0.22, -0.04), new THREE.Vector3(s * 0.7, 0.52, -0.1), new THREE.Vector3(s * 0.64, 0.82, -0.17), new THREE.Vector3(s * 0.48, 1.0, -0.2)]);
      const hm = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42 })); hm.position.set(s * 0.56, 0.42, -0.08); hm.castShadow = true; head.add(hm);
      const ring = blob(16, (p, u, o) => { p.set(u.x * 0.17, u.y * 0.17, u.z * 0.17); o.f = 1.3; return coat(WHITE, p); }); ring.translate(s * 0.58, 0.42, -0.08); addFur(ring, head);   // fur bunched round the base
    }

    // ---- legs: four short, thick pillars, shaggy all the way down, a long cuff of hair over each wide cloven hoof;
    // blue chevrons on the front of the forelegs ----
    this.legs = [];
    const legGeo = (r0, r1, L, chevron, flen) => {
      const g = new THREE.CylinderGeometry(r1, r0, L, 22, 6); g.translate(0, -L / 2, 0);
      const P = g.attributes.position, col = new Float32Array(P.count * 3);
      for (let i = 0; i < P.count; i++) { const x = P.getX(i), y = P.getY(i), z = P.getZ(i); let c = coat(WHITE, _v.set(x, y, z)).lerp(GREY, 0.25);
        if (chevron && z > 0.1) { const cy = -0.62 + Math.abs(x) * 0.85, d = Math.abs(y - cy); c.lerp(BLUE, smoothstep(0.09, 0.04, d) * smoothstep(0.1, 0.25, z)); }
        col.set([c.r, c.g, c.b], i * 3); }
      g.setAttribute('color', new THREE.BufferAttribute(col, 3)); withFur(g, flen); return g;
    };
    const hoofM = new THREE.MeshStandardMaterial({ color: HOOF, roughness: 0.5 });
    for (const [x, z, front] of [[0.76, 1.5, 1], [-0.76, 1.5, 1], [0.74, -1.62, 0], [-0.74, -1.62, 0]]) {
      const hip = new THREE.Group(); hip.position.set(x, -0.28, z); body.add(hip);
      const up = legGeo(front ? 0.36 : 0.34, front ? 0.5 : 0.47, 0.92, front, 1.6); addFur(up, hip);
      addHair(up, hip, 55, (p) => (p.y < -0.15 ? 1 : 0.3), { len: 0.34, w: 0.18, out: 0.8, down: 1, back: 0.1 });
      const knee = new THREE.Group(); knee.position.y = -0.92; hip.add(knee);
      const lo = legGeo(0.31, 0.35, 0.5, false, 1.3); addFur(lo, knee);
      addHair(lo, knee, 60, (p) => (p.y < -0.22 ? 1 : 0.15), { len: 0.36, w: 0.2, out: 0.35, down: 1, back: 0.05, droop: 0.1 });   // the cuff over the hoof
      const foot = new THREE.Group(); foot.position.y = -0.5; knee.add(foot);
      for (const sd of [-1, 1]) { const h = new THREE.Mesh(new THREE.CylinderGeometry(0.15, 0.18, 0.2, 14, 1, false, 0, Math.PI), hoofM); h.rotation.y = sd > 0 ? 0 : Math.PI; h.position.set(sd * 0.02, -0.1, 0.03); h.scale.set(1, 1, 1.35); h.castShadow = true; foot.add(h); }
      this.legs.push({ hip, knee, foot, front, ph: (front ? 0 : Math.PI) + (x > 0 ? 0 : Math.PI), x });
    }

    // ---- the tail: long, broad and flat - the bison's flying fin. It hangs down on the ground and streams out behind
    // in flight, beating up and down to swim through the air and turning like a rudder. Fringed with long hair, the
    // blue arrow running down it to an arrowhead on the paddle ----
    this.tail = []; let parent = body;
    for (let i = 0; i < TAIL_N; i++) {
      const g = new THREE.Group(); if (i === 0) g.position.copy(TAIL_AT); else g.position.set(0, 0, -TAIL_SEG); parent.add(g);
      const t0 = i / (TAIL_N - 1), hw = lerp(0.3, 0.86, smoothstep(0, 0.75, t0)) * (i === TAIL_N - 1 ? 0.92 : 1), th = lerp(0.2, 0.1, t0);
      const sg = blob(28, (p, u, o) => {
        p.set(u.x * hw, u.y * th, u.z * 0.3 - TAIL_SEG / 2);
        if (i === TAIL_N - 1 && u.z < 0) { p.z = -TAIL_SEG / 2 + u.z * 0.42; p.x *= 1 - 0.5 * u.z * u.z; }   // the rounded end of the paddle
        o.f = 1 + 0.5 * smoothstep(0.6, 1, Math.abs(u.x));
        const along = i * TAIL_SEG - p.z, end = TAIL_N * TAIL_SEG + 0.1;                         // distance down the tail
        let m = 0;
        if (u.y > 0) { const head0 = end - 0.95, w = along > head0 ? 0.62 * (end - along) / 0.95 : 0.16; m = smoothstep(w + 0.05, w - 0.04, Math.abs(p.x)) * smoothstep(0.05, 0.4, u.y); if (along > head0 - 0.06 && along < head0 && Math.abs(p.x) > 0.16) m = 0; }
        return coat(WHITE, p).lerp(GREY, smoothstep(0, -0.9, u.y) * 0.3).lerp(BLUE, m);
      });
      const m = addFur(sg, g); void m;
      addHair(sg, g, 16, (p) => (Math.abs(p.x) > hw * 0.75 ? 1 : 0), { len: 0.16 + t0 * 0.06, w: 0.16, out: 0.6, down: 0.15, back: 0.8, droop: 0.2 });
      this.tail.push(g); parent = g;
    }

    // ---- the saddle: a red blanket draped over the back, three leather seats, a low wooden rail, girth straps ----
    body.updateMatrixWorld(true); root.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), torsoMesh = this.torso;
    const topAt = (x, z) => { const o = body.localToWorld(new THREE.Vector3(x, 5, z)); ray.set(o, down); const h = ray.intersectObject(torsoMesh, false)[0]; return h ? body.worldToLocal(h.point.clone()).y : 0.95; };
    const blanket = new THREE.PlaneGeometry(1.6, 2.7, 16, 18); blanket.rotateX(-Math.PI / 2);
    { const P = blanket.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i) - 0.1, X = x * (1 + 0.3 * Math.abs(x)); P.setXYZ(i, X, topAt(X, z) + 0.16, z); } blanket.computeVertexNormals(); }
    const bm = new THREE.Mesh(blanket, new THREE.MeshStandardMaterial({ map: blanketTexture(), roughness: 0.9, side: THREE.DoubleSide })); bm.receiveShadow = true; bm.castShadow = true; body.add(bm);
    const leather = new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.6 }), wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.7 }), brass = new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.35, metalness: 0.8 });
    this.seats = [];
    for (const [z, back] of [[0.7, 0], [-0.05, 1], [-0.8, 1]]) {
      const y = topAt(0, z) + 0.16, cush = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), leather); cush.scale.set(0.36, 0.09, 0.3); cush.position.set(0, y + 0.06, z); cush.castShadow = true; body.add(cush);
      if (back) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.32, 0.06), leather); b.position.set(0, y + 0.24, z - 0.3); b.rotation.x = -0.18; b.castShadow = true; body.add(b); }
      const seat = new THREE.Object3D(); seat.position.set(0, y + 0.14, z); seat.scale.setScalar(1 / SC); body.add(seat); this.seats.push(seat);
    }
    // three more places on the blanket, for the teachers who travel with him (no cushion: they sit on the blanket itself)
    for (const [x, z] of [[-0.46, -0.42], [0.46, -0.42], [0, -1.42]]) { const seat = new THREE.Object3D(); seat.position.set(x, topAt(x, z) + 0.12, z); seat.scale.setScalar(1 / SC); body.add(seat); this.seats.push(seat); }
    // the rail: posts at the corners and the middle of each side, a bar along the top
    const railY = (x, z) => topAt(x, z) + 0.5, posts = [];
    for (const z of [1.05, 0.2, -1.2]) for (const s of [-1, 1]) { const x = s * 0.74, y0 = topAt(x, z); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, railY(x, z) - y0 + 0.05, 6), wood); p.position.set(x, (y0 + railY(x, z)) / 2, z); p.castShadow = true; body.add(p); posts.push(new THREE.Vector3(x, railY(x, z), z)); }
    for (const s of [-1, 1]) { const pts = posts.filter((p) => Math.sign(p.x) === s).sort((a, b) => b.z - a.z); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.032, 6); const m = new THREE.Mesh(g, wood); m.castShadow = true; body.add(m); for (const p of pts) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), brass); k.position.copy(p); body.add(k); } }
    { const back = posts.filter((p) => p.z < -1); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([back[0], new THREE.Vector3(0, back[0].y + 0.06, back[0].z - 0.05), back[1]]), 10, 0.032, 6); body.add(new THREE.Mesh(g, wood)); }
    // girth straps around the barrel (over the fur)
    for (const z of [0.3, -0.95]) {
      let mx = 0, my0 = 9, my1 = -9; const P = torso.attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i) - z) < 0.12) { mx = Math.max(mx, Math.abs(P.getX(i))); my0 = Math.min(my0, P.getY(i)); my1 = Math.max(my1, P.getY(i)); }
      const t = new THREE.Mesh(new THREE.TorusGeometry(1, 0.045, 6, 64), leather); t.scale.set(mx + 0.07, (my1 - my0) / 2 + 0.07, 1); t.position.set(0, (my1 + my0) / 2, z); body.add(t);
    }
    // reins: from a bridle round the muzzle to the front of the driver's seat
    const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.028, 6, 40), leather); bridle.scale.set(1.5, 0.66, 1); bridle.position.set(0, -0.3, 0.6); head.add(bridle);
    this.reins = [new Rope(leather), new Rope(leather)]; for (const r of this.reins) root.add(r.mesh);
    this.reinA = [new THREE.Vector3(0.76, -0.3, 0.6), new THREE.Vector3(-0.76, -0.3, 0.6)]; this.reinB = [new THREE.Vector3(0.28, topAt(0.28, 1.1) + 0.32, 1.1), new THREE.Vector3(-0.28, topAt(-0.28, 1.1) + 0.32, 1.1)];
    root.traverse((o) => { if (o.isMesh) o.frustumCulled = false; });
    { const moving = new Set([...this.lids, ...this.reins.map((r) => r.mesh)]); mergeParts(root, (o) => moving.has(o)); this.torso = null; }
    this._lod = 0; this._shells = new Set([...shellM]);

    // ---- state ----
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.vy = 0; this.yaw = 0; this.air = false;
    this.mode = 'away'; this.target = null; this.spot = null; this.t = 0; this.gait = 0; this.flap = 0; this.airK = 0; this.turn = 0; this.gSpeed = 0; this.lastYaw = 0; this.stuck = 0;
    this.rider = null; this.pitch = 0; this.roll = 0; this.landT = 0; this.callT = 0; this.flapSnd = 0; this.stepSnd = [0, 0, 0, 0];
    this.solid = { type: 'c', x: 0, z: 0, r: 2.1, y0: 0, y1: 0, tag: 'bison' };
    root.visible = false; game.scene.add(root);
  }
  // how much of him is drawn: 0 all; 1 without the fine layers of fur; 2 only the large parts; 3 nothing (out of the picture)
  lod(n) {
    if (n === this._lod) return; this._lod = n;
    this.root.traverse((o) => { if (!o.isMesh) return; if (o.userData.lodR === undefined) { if (!o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); o.userData.lodR = o.geometry.boundingSphere.radius * o.matrixWorld.getMaxScaleOnAxis(); }
      const off = n === 3 || (n >= 1 && (this._shells.has(o.material) || o.userData.lodR < 0.25)) || (n === 2 && o.userData.lodR < 0.7); if (off) o.layers.disable(0); else o.layers.enable(0); });
  }
  get present() { return this.mode !== 'away'; }
  get grounded() { return !this.air; }
  meshes() { const out = []; this.root.traverse((o) => { if (o.isMesh) out.push(o); }); return out; }
  seatWorld(i, out = new THREE.Vector3()) { return this.seats[i].getWorldPosition(out); }
  // ---------- commands ----------
  summon() {
    const g = this.game, p = g.player.pos; if (this.present) return this.command('come');
    // it comes from far away, from where you are looking, so you can watch it arrive
    const f = g.cam.dir(new THREE.Vector3()).setY(0); if (f.lengthSq() < 0.01) f.set(0, 0, 1); f.normalize();
    const side = new THREE.Vector3(f.z, 0, -f.x);
    this.pos.copy(p).addScaledVector(f, 150).addScaledVector(side, 30); this.pos.x = Math.max(-4300, Math.min(4300, this.pos.x)); this.pos.z = Math.max(-4300, Math.min(4300, this.pos.z));
    this.pos.y = Math.max(g.terrain.heightAt(this.pos.x, this.pos.z), p.y) + 45;
    this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this.vel.set(Math.sin(this.yaw) * 20, 0, Math.cos(this.yaw) * 20); this.vy = 0; this.gSpeed = 20;
    this.air = true; this.airK = 1; this.mode = 'arrive'; this.spot = null; this.root.visible = true;
    g.audio.play('bisonWhistle', p); setTimeout(() => g.audio.play('bisonCall', this.pos), 900);
    g.hud?.toast('🦬 הביזון שמע את הקריאה שלך ובא בדרך'); g.save?.auto();
  }
  command(c) {
    if (this.noMount && c !== 'dismount') { this.game.hud?.toast('🦬 הביזון לכוד מתחת לקורות הבוערות — שחרר/י אותו!'); return; }
    const g = this.game, H = g.hud;
    if (!this.present) { if (c !== 'leave') this.summon(); return; }
    if (c === 'dismount') { this.dismount(); return; }
    if (this.rider && c !== 'follow') { H?.toast('רד/י מהביזון קודם'); return; }
    if (c === 'come') { this.mode = 'come'; this.spot = null; H?.toast('🦬 הביזון בא אליך'); g.audio.play('bisonWhistle', g.player.pos); }
    else if (c === 'wait') { this.mode = 'wait'; this.spot = this.air ? this.findSpot(this.pos, 0) : null; H?.toast('🦬 הביזון מחכה כאן'); g.audio.play('bisonSnort', this.pos); }
    else if (c === 'follow') { this.mode = this.rider ? 'ride' : 'follow'; this.spot = null; H?.toast('🦬 הביזון עוקב אחריך'); g.audio.play('bisonSnort', this.pos); }
    else if (c === 'leave') { this.mode = 'leave'; this.t = 0; for (const n of [g.companion, g.companion2]) if (n?.seat?.b === this) n.unseat?.(); if (!this.air) this.takeOff(9); H?.toast('🦬 הביזון עף משם — קרא/י לו כשתצטרך/י'); g.audio.play('bisonCall', this.pos); }
    this.mouthT = 0.9; g.save?.auto();
  }
  // standing between the camera and you (or right on top of you)?
  _blocksView() {
    const g = this.game, cam = g.camera.position, p = g.player.pos, b = this.pos;
    const ax = p.x - cam.x, az = p.z - cam.z, L2 = ax * ax + az * az || 1, t = ((b.x - cam.x) * ax + (b.z - cam.z) * az) / L2;
    if (t < -0.1 || t > 1.15) return Math.hypot(b.x - p.x, b.z - p.z) < 5;
    const qx = cam.x + ax * t - b.x, qz = cam.z + az * t - b.z; return Math.hypot(qx, qz) < 4.2;
  }
  // a talk or a scene is on and the bison is not in it (a scene that uses it moves it itself: by hand, by a script,
  // by its own controls, or it has a rider). In a scene it only steps aside while it is just tagging along.
  _busy() {
    const g = this.game; if (this.rider || this.scripted || this.autoCtl || this.inScene || this.noMount) return false;
    if (g.cinema?.active) return this.mode === 'follow' || this.mode === 'come' || this._hid;
    if (g.dialogue?.active) return ['follow', 'come', 'wait'].includes(this.mode) || this._hid;
    return false;
  }
  // out of the picture: a quiet place on the ground behind the camera, out of sight; while it might still be seen it is
  // simply not drawn (the cut into the conversation hides the change), and it stands there grazing until it is over
  _offstage(dt) {
    const g = this.game, C = g.collision, pl = g.player;
    if (!this._hid) { this._hid = { mode: this.mode, pos: this.pos.clone(), yaw: this.yaw }; this.spot = null; }
    const seen = (p) => { const d = p.distanceTo(g.camera.position); return d < 140 && this._seenAt(p); };
    if (!this._hidSpot || seen(this._hidSpot)) {
      const f = new THREE.Vector3(); g.camera.getWorldDirection(f); f.y = 0; if (f.lengthSq() < 1e-4) f.set(0, 0, 1); f.normalize();
      let best = null;
      for (const [back, sideK] of [[32, 0], [32, 14], [32, -14], [45, 0], [26, 22], [26, -22], [60, 0]]) {
        const q = g.camera.position.clone().addScaledVector(f, -back).add(new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(sideK)); q.y = 0;
        const sp = this.findSpot(q, 0); if (!seen(sp)) { best = sp; break; }
      }
      this._hidSpot = best;
    }
    if (this._hidSpot && (this.pos.distanceTo(this._hidSpot) > 2 || this.air)) {
      if (!this.root.visible || !seen(this.pos)) {   // moved only while nobody can see it happen
        this.pos.copy(this._hidSpot); this.air = false; this.airK = 0; this.vel.set(0, 0, 0); this.vy = 0; this.gSpeed = 0;
        this.yaw = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
      }
    }
    this.root.visible = !seen(this.pos);
    C.removeDynamic(this.solid); this.vel.set(0, 0, 0); this.gSpeed = 0;
    this._anim(dt);
  }
  _seenAt(p) { const g = this.game, cam = g.camera; cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); const fr = this._fr ||= new THREE.Frustum(); fr.setFromProjectionMatrix(_m); const sp = this._sph ||= new THREE.Sphere(new THREE.Vector3(), 5); sp.center.copy(p); sp.center.y += 2; return fr.intersectsSphere(sp); }
  // the talk or the scene is over: back to what it was doing (waiting where you left it; following from where it is)
  _return() {
    const H = this._hid; this._hid = null; this._hidSpot = null; this.root.visible = true;
    if (H.mode === 'wait') { this.pos.copy(H.pos); this.yaw = H.yaw; this.mode = 'wait'; }
    else this.mode = 'follow';
    this.fAnchor = null;
  }
  // is there a fight near you? then where the bison waits it out (kept until the fight moves away from it)
  _combatSpot(pp) {
    const g = this.game; let n = 0, cx = 0, cz = 0, near = 1e9;
    for (const e of g.enemies) { if (!e.alive || e.passive || !(e.state === 'hunt' || e.aggro)) continue; const d = Math.hypot(e.pos.x - pp.x, e.pos.z - pp.z); if (d > 40) continue; n++; cx += e.pos.x; cz += e.pos.z; }
    if (!n) { this._cSpot = null; return false; }
    cx /= n; cz /= n;
    const S = this._cSpot;
    if (S) { for (const e of g.enemies) if (e.alive && !e.passive) near = Math.min(near, Math.hypot(e.pos.x - S.x, e.pos.z - S.z)); }
    if (!S || near < 12 || Math.hypot(S.x - pp.x, S.z - pp.z) > 36) {
      const away = _v.set(pp.x - cx, 0, pp.z - cz); if (away.lengthSq() < 1) away.set(this.pos.x - pp.x, 0, this.pos.z - pp.z); if (away.lengthSq() < 1) away.set(0, 0, 1); away.normalize();
      this._cSpot = this.findSpot(_v2.set(pp.x + away.x * 22, 0, pp.z + away.z * 22), 0);
    }
    return true;
  }
  modeLabel() { return MODE_HE[this.mode] || ''; }
  // a clear, flat, dry place for a big animal to land near a point (no water, roofs, trees or walls)
  // somewhere to stand near c: flat enough, dry, clear of houses and walls. It looks anywhere in the world (it used to
  // look only near the old valley: everywhere else it found nothing and came down right on you - on a roof, a cliff or
  // into the water). First flat ground; on a mountain, where there is none, a gentler slope will do; and failing even
  // that, the least steep dry place round about - never the water and never inside a house
  findSpot(c, rMin = 6) {
    const g = this.game, C = g.collision, T = g.terrain, tmp = [], half = 4300;
    const radii = [rMin, 7, 9, 12, 15, 19, 24, 30, 38, 48, 60, 75];
    // you stand on something built high above the land (the Sanctum's terraces float over the heights): the spot is
    // looked for on that floor, at your own level - not on the ground far below it
    const up = c.y != null && c.y - T.heightAt(c.x, c.z) > 8, hAt = up ? (x, z) => C.groundAt(x, z, c.y + 3) : (x, z) => T.heightAt(x, z);
    let best = null, bestBad = Infinity;
    for (const [ny, flat, room] of [[0.86, 0.9, 3.8], [0.74, 1.8, 2.8]]) {
      for (const r of radii) {
        if (r < rMin) continue;
        for (let k = 0; k < 14; k++) {
          const a = k / 14 * Math.PI * 2 + r * 0.7, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
          if (Math.abs(x) > half || Math.abs(z) > half || T.waterAt(x, z) !== null) continue;
          const h = hAt(x, z), n = up ? 1 : T.normalAt(x, z).y; if (up && Math.abs(h - c.y) > 4) continue;
          let ok = n >= ny, bump = 0, wet = false;
          for (const [dx, dz] of [[3.4, 0], [-3.4, 0], [0, 3.4], [0, -3.4], [2.4, 2.4], [-2.4, -2.4]]) { bump = Math.max(bump, Math.abs(hAt(x + dx, z + dz) - h)); if (T.waterAt(x + dx, z + dz) !== null) wet = true; }
          if (wet) continue;
          let clear = true;
          for (const s of C.near(x, z, tmp)) {
            if (s === this.solid || s.y1 < h + 0.4) continue;
            if (s.type === 'c') { if (Math.hypot(x - s.x, z - s.z) < s.r + room) { clear = false; break; } }
            else { const [lx, lz] = C._local(s, x, z); if (Math.abs(lx) < s.hx + room && Math.abs(lz) < s.hz + room) { clear = false; break; } }
          }
          if (!clear) continue;
          if (ok && bump <= flat) return new THREE.Vector3(x, h, z);
          const bad = (1 - n) * 10 + bump + r * 0.02; if (bad < bestBad) { bestBad = bad; best = new THREE.Vector3(x, h, z); }
        }
      }
    }
    return best || new THREE.Vector3(c.x, up ? c.y : T.heightAt(c.x, c.z), c.z);
  }
  // a big sneeze at someone (at: a world point - their face)
  sneeze(at) { this.sneezeT = 0; this._snzOut = false; this._snzAt = at ? at.clone() : null; this.game.audio.play('bisonSneeze', this.pos); }
  // a long, loud roar: the head goes up and the jaw opens wide
  roar(dur = 3, loud = 2.6) { this.roarT = this._roarDur = dur; this.game.audio.play('bisonRoar', this.pos, loud); }
  takeOff(vy = 8) { if (this.air) return; this.air = true; this.vy = vy; this.landT = 0; this.launchT = 1; this.mouthT = 0.6; this.game.audio.play('bisonFlap', this.pos, 1.4); this._dust(1.2); this.game.collision.removeDynamic(this.solid); }
  land() {
    if (!this.air) return; this.air = false; this.vy = 0; this.landT = 1;
    this.game.audio.play('bisonLand', this.pos); this._dust(1.6);
    const d = this.pos.distanceTo(this.game.camera.position); if (d < 25) this.game.cam.shake = Math.max(this.game.cam.shake, 0.25 * (1 - d / 25));
  }
  _dust(k) { const P = this.game.particles, p = this.pos.clone(); p.y = this.game.terrain.heightAt(p.x, p.z) + 0.2; P.emit({ pos: p, count: 30 * k | 0, spread: 2, radial: 6 * k, vel: new THREE.Vector3(0, 0.8, 0), life: [0.8, 1.6], size: [1, 3.5], color: 0xb8a888, alpha: [0.35, 0], sprite: 'dust', drag: 2 }); this.game.vegetation.push(p.x, p.z, 8, 1); }
  // ---------- riding ----------
  canMount(p) { return this.present && !this.noMount && !['arrive', 'leave'].includes(this.mode) && !this.rider && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 6 && Math.abs(p.y - this.pos.y) < 4.5; }
  mount(pl) {
    const g = this.game;
    if (pl.glider && pl.glider.state !== 'back') { if (pl.gliding) pl._endGlide(); pl.glider.forceStow(); }
    if (pl.flying) pl.land(false);
    this.rider = pl; pl.mount = this; pl.boardT = 0; pl.boardFrom = pl.pos.clone(); this.mode = 'ride'; this.gSpeed = 0;
    g.collision.removeDynamic(this.solid); g.audio.play('bisonSnort', this.pos);
    const r = g.companion; if (r?.inParty && !r.seat && !r.downed && r.pos.distanceTo(this.pos) < 25) r.board?.(this, 1);
    const r2 = g.companion2; if (r2?.inParty && !r2.seat && !r2.downed && r2.pos.distanceTo(this.pos) < 25) r2.board?.(this, 2);
    // every time he climbs on, before they fly: the old air nomads' word to a bison
    if (pl === g.player && !g.cinema?.active && !g.dialogue?.active) setTimeout(() => { if (this.rider !== pl || g.cinema?.active) return; g.hud?.subtitle(g.state?.hero?.name || 'Arin', 'Yip yip!', 'יִפּ יִפּ!', 1.8); g.voice?.speak(pl, 'Yip yip!', { interrupt: false }); }, 450);
    g.hud?.toast('🦬 ⬆ למעלה — המראה וטיפוס · ⬇ למטה — ירידה · ירידה בתפריט הביזון 🦬');
  }
  dismount(force = false) {
    const g = this.game, pl = this.rider; if (!pl) return; if (pl.char) pl.char.stillClip = null;
    this.rider = null; pl.mount = null; pl.char.play(null); pl.char.root.quaternion.identity(); pl.char.root.rotation.y = pl.yaw;
    this.mode = 'follow';
    if (force) return;
    const sideV = _v.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(-3.9);   // off the left side
    if (!this.air) { const x = this.pos.x + sideV.x, z = this.pos.z + sideV.z; pl.place(x, z, this.yaw); g.collision.resolve(pl.pos, 0.36, 1.75, 0.55); pl.grounded = true; pl.state = 'ground'; pl.char.landK = 0.5; }
    else { this.seatWorld(0, pl.pos); pl.pos.add(sideV.multiplyScalar(0.5)); pl.vel.copy(this.vel); pl.vy = 2; pl.grounded = false; pl.state = 'air'; pl.jumpFrom = null; if (pl.glider && g.progress.gliderOK()) g.hud?.toast('פתח/י את הדאון! (F)'); }
    g.audio.play('jump', pl.pos);
  }
  // the rider's controls: on the ground walk / gallop where you steer, jump takes off; in the air fly where you steer,
  // climbing and diving with the camera (and Space / Ctrl), and come down to land by descending onto open ground
  drive(dt, c) {
    if (this.autoCtl) c = this.autoCtl;   // a scene flies the bison (and its rider) along a set course
    const T = this.game.terrain; this._ctl = c;
    if (!this.air) {
      if (c.jumpPressed || c.jumpHeld) { this.takeOff(9); return; }   // jump = up into the sky
      const spd = c.mag > 0.1 ? (c.run ? 17 : c.sprint ? 13 : 6.5) * c.mag : 0;
      if (c.mag > 0.1) { const want = Math.atan2(c.wish.x, c.wish.z), d = angleDiff(this.yaw, want); this.yaw += clamp(d, -1, 1) * Math.min(1, dt * (c.sprint ? 2 : 2.6)); }
      this.gSpeed = damp(this.gSpeed, spd, 2.2, dt);
      this.vel.set(Math.sin(this.yaw) * this.gSpeed, 0, Math.cos(this.yaw) * this.gSpeed);
    } else {
      const cruise = c.run ? 31 : c.sprint ? 21 : 12.5, spd = c.mag > 0.1 ? cruise * Math.max(0.5, c.mag) : 3;
      if (c.mag > 0.1) { const want = Math.atan2(c.wish.x, c.wish.z), d = angleDiff(this.yaw, want); this.yaw += clamp(d, -1, 1) * Math.min(1, dt * 1.7); }
      this.gSpeed = damp(this.gSpeed, spd, c.run ? 1.8 : 1.1, dt);
      if (c.run && this.gSpeed > 20 && Math.random() < dt * 30) { const r = () => Math.random() - 0.5, d = this.vel.clone().normalize(); this.game.particles.emit({ pos: this.pos.clone().addScaledVector(d, 9).add(new THREE.Vector3(r() * 12, 2 + r() * 7, r() * 12)), count: 1, vel: d.multiplyScalar(-14), life: [0.25, 0.5], size: [0.08, 1.2], color: 0xf2f8ff, alpha: [0.4, 0], sprite: 'streak' }); }   // the wind rushing past
      this.vel.set(Math.sin(this.yaw) * this.gSpeed, 0, Math.cos(this.yaw) * this.gSpeed);
      const vyT = (c.jumpHeld ? 8 : 0) + (c.down ? -9 : 0) + (c.mag > 0.1 ? clamp(-Math.sin(c.camPitch - 0.22) * this.gSpeed * 0.6, -14, 10) : 0);
      this.vy = damp(this.vy, vyT, 2.2, dt);
      const top = T.heightAt(this.pos.x, this.pos.z) + 3000; if (this.pos.y > top && this.vy > 0) this.vy = 0;
    }
  }
  // ---------- autonomous movement ----------
  // ground: walk / gallop to a point; air: fly there (and land on a spot, if given)
  _walkTo(dt, goal, speed) {
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, d = Math.hypot(dx, dz);
    const want = d > 0.5 ? Math.atan2(dx, dz) : this.yaw, diff = angleDiff(this.yaw, want);
    if (speed > 0.1) this.yaw += clamp(diff, -1, 1) * Math.min(1, dt * 2.4);
    const sp = speed * clamp(1 - Math.abs(diff) / 2.2, 0.15, 1) * clamp(d / 3, 0, 1);
    this.gSpeed = damp(this.gSpeed, sp, 2.5, dt); this.vel.set(Math.sin(this.yaw) * this.gSpeed, 0, Math.cos(this.yaw) * this.gSpeed);
    return d;
  }
  _flyTo(dt, goal, speed, landAt = false) {
    const dx = goal.x - this.pos.x, dz = goal.z - this.pos.z, d = Math.hypot(dx, dz);
    const want = Math.atan2(dx, dz); if (d > 1.5) this.yaw += clamp(angleDiff(this.yaw, want), -1, 1) * Math.min(1, dt * 1.6);
    const sp = landAt ? Math.min(speed, Math.max(3, d * 0.75)) : speed * clamp(d / 10, 0.25, 1);
    this.gSpeed = damp(this.gSpeed, sp, 1.4, dt); const k = clamp(1 - Math.abs(angleDiff(this.yaw, want)) / 2.5, 0.35, 1);
    this.vel.set(Math.sin(this.yaw) * this.gSpeed * k, 0, Math.cos(this.yaw) * this.gSpeed * k);
    // height: cruise high when far, come down in a long glide when close
    const gy = goal.y, wantY = landAt ? gy + (d > 6 ? clamp(d * 0.35, 0, 40) : -1) : gy;
    this.vy = damp(this.vy, clamp((wantY - this.pos.y) * 0.9, -9, 9), 1.8, dt);
    return d;
  }
  update(dt) {
    if (!this.present) return;
    const g = this.game, pl = g.player, T = g.terrain, C = g.collision; this.t += dt; this.U.uTime.value += dt;
    if (this.scripted) { this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; if (!this.still) { const l = this._lp ||= this.pos.clone(), d = Math.max(dt, 1e-3), vx = (this.pos.x - l.x) / d, vz = (this.pos.z - l.z) / d, f = Math.hypot(vx, vz) > 40 ? 0 : 1; this.vel.set(damp(this.vel.x, vx * f, 4, dt), 0, damp(this.vel.z, vz * f, 4, dt)); l.copy(this.pos); this._anim(dt); } return; }   // a scene moves it by hand
    const pp = pl.pos, pd = Math.hypot(pp.x - this.pos.x, pp.z - this.pos.z);
    this.callT -= dt;
    // a conversation or a story scene it has no part in: it keeps out of the picture (see _offstage)
    if (this._busy()) { this._offstage(dt); return; } else if (this._hid) this._return();
    switch (this.mode) {
      case 'ride': {
        if (!this.rider) { this.mode = 'follow'; break; }
        break;   // driven by the rider (Player calls drive())
      }
      case 'arrive': case 'come': {
        if (!this.spot || (this.mode === 'come' && this.spot.distanceTo(pp) > 26)) this.spot = this.findSpot(pp, 6);
        if (!this.air && pd > 30) this.takeOff(9);
        if (this.air) { const d = this._flyTo(dt, this.spot, pd > 120 ? 34 : 22, true); if (d < 2.5 && this.pos.y - this.spot.y < 1.5) { this.land(); } }
        else { const d = this._walkTo(dt, this.spot, pd > 14 ? 11 : 5); if (d < 1.5) { this.vel.set(0, 0, 0); this.gSpeed = 0; } }
        if (!this.air && this.mode === 'arrive') { this.mode = 'follow'; g.audio.play('bisonCall', this.pos); g.hud?.toast(pd > 16 ? `🦬 הביזון נחת במקום הקרוב שיש בו מקום לעמוד (${Math.round(pd)} מ׳ ממך) — אפשר לעלות עליו (E)` : '🦬 הביזון הגיע — אפשר לעלות עליו (E)'); }
        else if (!this.air && this.mode === 'come' && (Math.hypot(this.spot.x - this.pos.x, this.spot.z - this.pos.z) < 2 || pd < 8 || this.stuck > 1.5)) { this.mode = 'follow'; this.spot = null; this.fAnchor = null; }   // arrived: it stays with you
        if (this.mode === 'arrive' && pd < 70 && this.callT < 0) { this.callT = 99; g.audio.play('bisonCall', this.pos); }
        break;
      }
      case 'script': {   // moved by a story scene: walk / fly to a set point (or stand still)
        const S = this.script || {};
        if (S.goal) {
          if (S.fly && !this.air) this.takeOff(9);
          if (this.air) { const d = this._flyTo(dt, S.goal, S.speed || 16, !!S.land); if (S.land && d < 2.5 && this.pos.y - S.goal.y < 1.5) { this.land(); S.goal = null; } }
          else if (this._walkTo(dt, S.goal, S.speed || 4) < 1) { this.vel.set(0, 0, 0); this.gSpeed = 0; S.goal = null; if (S.yaw !== undefined) this.yaw = S.yaw; }
        } else if (!this.air) { this.gSpeed = damp(this.gSpeed, 0, 4, dt); this.vel.set(Math.sin(this.yaw) * this.gSpeed, 0, Math.cos(this.yaw) * this.gSpeed); }
        else { this.vel.multiplyScalar(Math.exp(-dt)); this.vy = damp(this.vy, 0, 2, dt); }
        break;
      }
      case 'wait': {
        if (pd < 14 && this._combatSpot(pp)) { this.mode = 'follow'; break; }   // waiting right in the middle of a fight: it steps out of the way
        if (this.air) { this.spot ||= this.findSpot(this.pos, 0); if (this._flyTo(dt, this.spot, 14, true) < 2.5 && this.pos.y - this.spot.y < 1.5) { this.land(); this.spot = null; } }
        else { this.gSpeed = damp(this.gSpeed, 0, 4, dt); this.vel.set(Math.sin(this.yaw) * this.gSpeed, 0, Math.cos(this.yaw) * this.gSpeed); }
        break;
      }
      case 'leave': {
        if (!this.air) this.takeOff(9);
        const away = _v.set(this.pos.x - pp.x, 0, this.pos.z - pp.z); if (away.lengthSq() < 1) away.set(0, 0, 1); away.normalize();
        const goal = _v2.copy(this.pos).addScaledVector(away, 40); goal.y = T.heightAt(this.pos.x, this.pos.z) + 70;
        this._flyTo(dt, goal, 26);
        if (this.t > 14 || pd > 220) { this.mode = 'away'; this.root.visible = false; C.removeDynamic(this.solid); g.save?.auto(); return; }
        break;
      }
      default: {   // follow
        this.mode = 'follow';
        const pAir = pl.flying || pl.gliding || (pl.pos.y - C.groundAt(pp.x, pp.z, pp.y + 0.5) > 5);
        const fx = Math.sin(pl.yaw), fz = Math.cos(pl.yaw), side = this.followSide ||= 1;
        if (pAir) {
          // fly alongside you, a little behind and to the side
          if (!this.air) this.takeOff(9);
          const goal = _v2.set(pp.x - fx * 4 + fz * 8 * side, pp.y + 1, pp.z - fz * 4 - fx * 8 * side);
          const ps = Math.hypot(pl.vel.x, pl.vel.z); this._flyTo(dt, goal, Math.max(10, ps * 1.25 + 4));
          this.vy = damp(this.vy, clamp((goal.y - this.pos.y) * 1.2 + pl.vy * 0.8, -14, 14), 2.5, dt);
        } else if (this._combatSpot(pp)) {
          // a fight around you: it keeps out of it - a clear place about 22 m away, on the side away from the enemies,
          // and stands there (no circling, no blocking); the summon call still brings it straight to you
          const cs = this._cSpot, cd = Math.hypot(cs.x - this.pos.x, cs.z - this.pos.z);
          if (this.air || cd > 26) { if (!this.air) this.takeOff(9); if (this._flyTo(dt, cs, 16, true) < 2.5 && this.pos.y - cs.y < 1.5) this.land(); }
          else if (cd > 1.8) this._walkTo(dt, cs, cd > 6 ? 7 : 3.5);
          else { this.gSpeed = damp(this.gSpeed, 0, 4, dt); this.vel.set(Math.sin(this.yaw) * this.gSpeed, 0, Math.cos(this.yaw) * this.gSpeed); }
        } else if (pd > 34 || (this.air && pd > 12)) {
          // too far to walk: fly over and land beside you
          if (!this.spot || this.spot.distanceTo(pp) > 18) this.spot = this.findSpot(pp, 7);
          if (!this.air) this.takeOff(9);
          if (this._flyTo(dt, this.spot, pd > 120 ? 34 : 22, true) < 2.5 && this.pos.y - this.spot.y < 1.5) { this.land(); this.spot = null; }
        } else if (this.air) {
          if (!this.spot) this.spot = this.findSpot(this.pos, 0);
          if (this._flyTo(dt, this.spot, 12, true) < 2.5 && this.pos.y - this.spot.y < 1.5) { this.land(); this.spot = null; }
        } else {
          // on foot: a good way off to the side (about 11 m), out of the camera's view of you, never pressing close.
          // The place is chosen once and kept while you stay around (no circling as you turn); a new one only when you
          // have walked on, when it got too near or too far, or when it stands between the camera and you.
          const cf = _v3; g.camera.getWorldDirection(cf); cf.y = 0; if (cf.lengthSq() < 1e-4) cf.set(fx, 0, fz); cf.normalize();
          const cr = { x: -cf.z, z: cf.x };   // the camera's right (on the ground)
          const blocking = this._blocksView();
          const A = this.fAnchor, moved = A ? Math.hypot(pp.x - A.p.x, pp.z - A.p.z) : 1e9;
          if (!A || moved > 7 || pd < 8 || pd > 22 || blocking) {
            const curSide = Math.sign((this.pos.x - pp.x) * cr.x + (this.pos.z - pp.z) * cr.z) || side;
            const sd2 = blocking && A ? -A.side : curSide;
            this.fAnchor = { p: pp.clone(), side: sd2, goal: new THREE.Vector3(pp.x + cr.x * 11 * sd2, pp.y, pp.z + cr.z * 11 * sd2) };
            this.followSide = sd2;
          }
          const goal = _v2.copy(this.fAnchor.goal);
          const gd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z), ps = Math.hypot(pl.vel.x, pl.vel.z);
          const speed = gd < 1.8 ? 0 : clamp(Math.max(ps * 1.05, gd > 12 ? 11 : gd > 6 ? 6 : 3.2), 0, 14);
          this._walkTo(dt, goal, speed);
          if (this.stuck > 2.5) { this.stuck = 0; this.takeOff(9); this.spot = this.findSpot(pp, 7); }
        }
        break;
      }
    }
    // ---- integrate ----
    const prev = this.pos.clone();
    if (this.air) {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vy * dt;
      const gy = C.groundAt(this.pos.x, this.pos.z, 1e9), th = T.heightAt(this.pos.x, this.pos.z), wy = T.waterAt(this.pos.x, this.pos.z);
      // a wide built floor (the Sanctum's terraces, high on its floating rock) is somewhere to land, not a roof
      const pad = gy > th + 0.3 && C.lastGround?.tag === 'sanctum' && C.lastGround.r > 6;
      const roof = gy > th + 0.3 && !pad, floor = Math.max(gy + (roof ? 1.6 : 0), wy !== null && !pad ? wy + 1.2 : -1e9);
      if (this.pos.y < floor) { this.pos.y = floor; this.vy = Math.max(this.vy, 0); }
      // touching down: on open dry ground, descending, not asked to climb
      const ridden = !!this.rider, c = this._ctl;
      if (ridden && this.pos.y - floor < 0.35 && !roof && (wy === null || pad) && this.vy <= 0.2 && !(c && c.jumpHeld)) this.land();
      if (!this.air) this.pos.y = pad ? gy : th;
    } else {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      C.removeDynamic(this.solid); C.resolve(this.pos, 1.9, 4, 0.9);
      const gy = C.groundAt(this.pos.x, this.pos.z, this.pos.y + 1.2, 0.9), wy = T.waterAt(this.pos.x, this.pos.z);
      this.pos.y = damp(this.pos.y, gy, 12, dt);
      if (wy !== null && wy - gy > 0.9) { this.takeOff(5); }   // deep water: it lifts off and hovers over it
      const want = this.gSpeed * dt, moved = Math.hypot(this.pos.x - prev.x, this.pos.z - prev.z);
      if (want > 0.02 && moved < want * 0.3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    }
    this.pos.x = Math.max(-4400, Math.min(4400, this.pos.x)); this.pos.z = Math.max(-4400, Math.min(4400, this.pos.z));
    // a solid body you bump into (and can even stand on) while it stands on the ground without a rider
    const S = this.solid; if (!this.air && !this.rider) { S.x = this.pos.x; S.z = this.pos.z; S.y0 = this.pos.y; S.y1 = this.pos.y + (BODY_Y + 1.15) * SC; C.addDynamic(S); } else C.removeDynamic(S);
    this._anim(dt);
  }
  // ---------- procedural animation ----------
  _anim(dt) {
    const g = this.game, sp = Math.hypot(this.vel.x, this.vel.z), air = this.air, t = this.t;
    this.accel = damp(this.accel || 0, (sp - (this._lsp ?? sp)) / Math.max(dt, 1e-3), 3, dt); this._lsp = sp;
    this.airK = damp(this.airK, air ? 1 : 0, air ? 2.6 : 3.5, dt);
    const turn = angleDiff(this.lastYaw, this.yaw) / Math.max(dt, 1e-3); this.lastYaw = this.yaw; this.turn = damp(this.turn, turn, 5, dt);
    this.landT = Math.max(0, this.landT - dt * 1.4); this.launchT = Math.max(0, (this.launchT || 0) - dt * 1.3);
    const R = this.root; R.position.copy(this.pos); R.rotation.y = this.yaw;
    const ak = this.airK, gk = 1 - ak;
    // ---- the gait: a heavy, swaying walk whose stride lengthens into a rolling gallop ----
    const gallop = smoothstep(6.5, 11, sp); this.gait += dt * (sp / lerp(3.4, 6, gallop)) * Math.PI * 2 * gk;
    const spk = clamp(sp / 5, 0, 1) * gk, breathe = Math.sin(t * 1.15);
    const walkSway = Math.sin(this.gait) * 0.045 * spk * (1 - gallop);           // the weight rolls from side to side with the steps
    const bob = Math.abs(Math.sin(this.gait)) * 0.06 * spk * (1 - gallop) + (Math.sin(this.gait * 2) * 0.5 + 0.5) * 0.14 * gallop * spk;
    // take-off: a crouch, then the spring up (launchT 1 -> 0); landing: the weight sinks into the legs
    const crouch = this.launchT > 0.75 ? (1 - this.launchT) / 0.25 : this.launchT / 0.75;
    this.body.position.y = BODY_Y + bob + breathe * 0.02 - this.landT * 0.28 - crouch * 0.22 * (this.launchT > 0.5 ? 1 : 0.3) + ak * 0.05;
    this.body.scale.set(1 + breathe * 0.01, 1 + breathe * 0.012, 1);
    // ---- attitude: in flight nose up climbing, down diving, banking into turns; galloping rocks fore and aft ----
    const pitchT = air ? -clamp(this.vy * 0.04, -0.3, 0.3) - this.launchT * 0.25 : -Math.sin(this.gait * 2) * 0.05 * gallop * spk;
    this.pitch = damp(this.pitch, pitchT, 2.5, dt);
    this.roll = damp(this.roll, air ? clamp(-this.turn * 0.4, -0.45, 0.45) + Math.sin(t * 0.6) * 0.02 : clamp(-this.turn * 0.05, -0.06, 0.06) + walkSway, air ? 2.2 : 5, dt);
    this.body.rotation.set(this.pitch, 0, this.roll);
    // ---- legs: diagonal pairs walking; galloping, front and back pairs together; in flight they paddle slowly through
    // the air, trailing back with speed; landing, reached forward for the ground ----
    const flyK = clamp(sp / 18, 0, 1);
    for (const [k, L] of this.legs.entries()) {
      const ph = this.gait + L.ph + (gallop > 0.5 ? (L.front ? 0 : 0.7) : 0), s = Math.sin(ph), lift = Math.max(0, Math.cos(ph));
      const amp = lerp(0.36, 0.7, gallop) * spk;
      let hx = s * amp, kx = lift * amp * (L.front ? 1.3 : -1.0);
      // in the air: slow paddling, offset per leg, folding back as it speeds up
      const pad = Math.sin(t * 1.6 + k * 1.7), fh = (L.front ? 0.25 : -0.35) - flyK * (L.front ? 0.55 : 0.5) + pad * 0.18 * (1 - flyK * 0.6), fkx = (L.front ? 0.55 : -0.6) + Math.max(0, pad) * 0.3 * (L.front ? 1 : -1);
      hx = lerp(hx, fh, ak) + this.landT * (L.front ? -0.25 : 0.2) + crouch * (L.front ? 0.18 : -0.22) * (this.launchT > 0.5 ? 1 : 0);
      kx = lerp(kx, fkx, ak) + this.landT * (L.front ? 0.35 : -0.35) + crouch * (L.front ? -0.35 : 0.4) * (this.launchT > 0.5 ? 1 : 0);
      L.hip.rotation.x = hx; L.knee.rotation.x = kx; L.foot.rotation.x = -(hx + kx) * gk * 0.8 + ak * (L.front ? 0.5 : 0.4);   // the hoof stays flat on the ground
      L.hip.rotation.z = (L.x > 0 ? -1 : 1) * ak * 0.06;
      // footfalls (only near the camera)
      const planted = Math.cos(ph) < 0;
      if (!air && spk > 0.2 && planted && !this.stepSnd[k] && this.pos.distanceTo(g.camera.position) < 40) g.audio.play('bisonStep', this.pos, 0.7 + gallop);
      this.stepSnd[k] = planted ? 1 : 0;
    }
    // ---- the tail: the flying fin. Ground: hangs down in a curve, swishing lazily. Air: streams out behind and beats
    // up and down in a wave that runs to the tip (harder and faster to climb, to speed up and when hovering slowly),
    // turns opposite to the steer like a rudder and tilts into the turn ----
    const thrust = air ? clamp(0.35 + this.vy * 0.06 + Math.max(0, this.accel || 0) * 0.08 + (sp < 6 ? 0.4 : 0) + this.launchT, 0.2, 1.3) : 0;
    this.thrustK = damp(this.thrustK || 0, thrust, 2, dt);
    this.beat = (this.beat || 0) + dt * Math.PI * 2 * lerp(0.55, 1.25, clamp(this.thrustK, 0, 1)) * ak;
    const amp = lerp(0.1, 0.32, clamp(this.thrustK, 0, 1.2)) * ak, rud = clamp(this.turn * 0.35, -0.5, 0.5);
    for (const [i, s] of this.tail.entries()) {
      const k = i / (this.tail.length - 1);
      const gx = i === 0 ? -1.15 : 0.12 + k * 0.06, gy = Math.sin(t * 1.3 - i * 0.55) * (0.05 + k * 0.05);
      const ax = (i === 0 ? 0.12 : 0) + Math.sin(this.beat - i * 0.75) * amp * (0.45 + k * 0.6);
      s.rotation.x = lerp(gx, ax, ak) - this.launchT * (i === 0 ? 0.6 : 0) * Math.sin(Math.min(1, (1 - this.launchT) * 3) * Math.PI);
      s.rotation.y = lerp(gy, -rud * (0.25 + k * 0.4), ak);
      s.rotation.z = lerp(0, rud * 0.5 * (0.5 + k), ak);
    }
    // the downstroke of a strong beat: a whoosh and a puff of wind off the paddle
    const ds = Math.sin(this.beat);
    if (air && this.thrustK > 0.45 && !g.saga?._uw) {
      const down = ds > 0.97;
      if (down && !this.flapSnd) {
        if (this.pos.distanceTo(g.camera.position) < 70) g.audio.play('bisonFlap', this.pos, clamp(this.thrustK, 0.4, 1.2));
        const tip = this.tail[this.tail.length - 1].localToWorld(_v.set(0, 0, -0.4));
        g.particles.emit({ pos: tip, count: 6, spread: 0.8, vel: _v2.set(0, -3, 0).applyQuaternion(R.quaternion), radial: 1.5, life: [0.5, 0.9], size: [0.8, 2.6], color: 0xe6f2ff, alpha: [0.22, 0], sprite: 'swirl', drag: 1.5 });
      }
      this.flapSnd = down ? 1 : 0;
    }
    // wind and a faint sky-blue shimmer streaming off the body in flight
    if (air && sp > 7 && Math.random() < 0.6) {
      const side = Math.random() < 0.5 ? 1 : -1, p = this.body.localToWorld(_v.set(side * 1.3, Math.random() * 0.8 - 0.2, (Math.random() - 0.3) * 4));
      g.particles.emit({ pos: p, count: 1, vel: _v2.set(-this.vel.x * 0.25, 0, -this.vel.z * 0.25), life: [0.25, 0.5], size: [0.05, 0.9], color: Math.random() < 0.3 ? 0xa8d4ff : 0xffffff, alpha: [0.4, 0], sprite: 'streak', exact: true });
    }
    // ---- the head: looks at you when you are near and it stands still (and greets you when you come up), raised in
    // flight, nods with the gait; blinks; ears flick, perk up when it looks at you, lie back in flight; the jaw opens
    // for calls, snorts and a friendly greeting ----
    const pl = g.player, pdist = this.pos.distanceTo(pl.pos), near = !air && sp < 1.2 && pdist < 16 && !this.rider;
    if (near && pdist < 9 && !this._close && t - (this.greetT || -99) > 20) { this.greetT = t; this.mouthT = 0.9; this.perkT = 2.5; if (pdist < 30) g.audio.play('bisonSnort', this.pos, 0.7); }
    this._close = near && pdist < 11;
    const toP = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z);
    const lookY = near ? clamp(angleDiff(this.yaw, toP), -0.75, 0.75) : clamp(-this.turn * 0.3, -0.45, 0.45);
    const lookX = near ? clamp(-Math.atan2(pl.pos.y + 1.5 - (this.pos.y + 3.3), Math.max(1, pdist)) * 0.6, -0.25, 0.3) : 0;
    // a sneeze (head back drawing breath, then a sharp jerk forward, mouth open) or a roar (head up, jaw wide)
    let hX = 0, jX = 0, hK = 2.8;
    if (this.sneezeT !== undefined) { const s = this.sneezeT += dt;
      if (s < 0.7) { const n = s / 0.7; hX = -0.42 * n + Math.sin(s * 26) * 0.03 * n; jX = 0.3 * n * n; hK = 8; }
      else if (s < 0.95) { hX = this._snzAt ? 0.95 : 0.46;   // right down into his face
        jX = 0.6; hK = 26;
        if (!this._snzOut) { this._snzOut = true; const nose = this.head.localToWorld(new THREE.Vector3(0, -0.15, 1.05)), to = this._snzAt ? this._snzAt.clone().sub(nose) : this.head.localToWorld(new THREE.Vector3(0, -0.4, 3)).sub(nose), L = to.length(); to.normalize();
          const P = g.particles;
          P.emit({ pos: nose, vel: to.clone().multiplyScalar(Math.max(4, L * 2.4)), count: 90, spread: 0.35, velSpread: 0.35, life: [0.4, 0.9], size: [0.25, 1.1], color: 0xf4f8fb, alpha: [0.75, 0], sprite: 'smoke', drag: 2.2 });
          P.emit({ pos: nose, vel: to.clone().multiplyScalar(Math.max(5, L * 3)).setY(to.y * L * 3 + 1.2), count: 60, spread: 0.2, velSpread: 0.45, life: [0.5, 0.9], size: [0.03, 0.07], color: 0xdff2ff, alpha: [0.9, 0], sprite: 'glow', gravity: 9, drag: 0.6 });
          P.emit({ pos: nose, vel: to.clone().multiplyScalar(Math.max(6, L * 3.2)).setY(to.y * L * 3 + 1), count: 70, spread: 0.3, velSpread: 1.6, life: [0.5, 0.95], size: [0.11, 0.05], color: 0xdaf2ff, intensity: 1.2, alpha: [1, 0.1], sprite: 'drop', gravity: 8, drag: 0.5, exact: true }); } }
      else if (s < 1.6) { hX = (this._snzAt ? 0.6 : 0) * (1 - (s - 0.95) / 0.65) + 0.38 * (1 - (s - 0.95) / 0.65); jX = 0.2 * (1 - (s - 0.95) / 0.65); hK = 6; }
      else { this.sneezeT = undefined; this._snzOut = false; } }
    // the blast goes on for a good half second: wet, thick and impossible to miss, a cone from the nostrils into the face
    if (this.sneezeT > 0.74 && this.sneezeT < 1.3 && this._snzAt) { const n = this.head.localToWorld(new THREE.Vector3(0, -0.2, 1.75)), d = this._snzAt.clone().sub(n), L = Math.max(0.8, d.length()); d.normalize(); const v = Math.max(8, L * 4.5);
      g.particles.emit({ pos: n, count: 5, spread: 0.22, vel: d.clone().multiplyScalar(v).setY(d.y * v + 0.9), velSpread: 1.5, life: [0.5, 0.9], size: [0.12, 0.2], color: 0xb4cf86, alpha: [0.95, 0.3], sprite: 'drop', gravity: 7, drag: 0.4, exact: true });
      g.particles.emit({ pos: n, count: 3, spread: 0.25, vel: d.clone().multiplyScalar(v * 0.9), velSpread: 1.1, life: [0.35, 0.65], size: [0.3, 1.5], color: 0xc9d6bd, alpha: [0.5, 0], sprite: 'smoke', drag: 1.2, exact: true }); }
    if (this.roarT > 0) { this.roarT -= dt; const e = Math.min(1, this.roarT / 0.35, ((this._roarDur || 2) - this.roarT) / 0.3); hX = -0.42 * e + Math.sin(t * 31) * 0.025 * e; jX = (1.12 + Math.sin(t * 24) * 0.05) * e; hK = 9;
      // the roar itself can be seen: breath and spray torn out of the wide-open mouth
      if (e > 0.5 && Math.random() < dt * 40) { const m = this.head.localToWorld(new THREE.Vector3(0, -0.5, 1.15)), d = this.head.localToWorld(new THREE.Vector3(0, -0.75, 4)).sub(m).normalize();
        g.particles.emit({ pos: m, count: 3, spread: 0.25, vel: d.clone().multiplyScalar(11), velSpread: 2, life: [0.35, 0.7], size: [0.25, 1.9], color: 0xeef6fc, alpha: [0.32, 0], sprite: 'smoke', drag: 1.6, exact: true });
        g.particles.emit({ pos: m, count: 3, spread: 0.3, vel: d.multiplyScalar(13), velSpread: 3, life: [0.4, 0.8], size: [0.05, 0.1], color: 0xe6f4ff, alpha: [0.8, 0], sprite: 'drop', gravity: 7, exact: true }); } }
    this.head.rotation.y = damp(this.head.rotation.y, lookY, 2.6, dt);
    this.head.rotation.x = damp(this.head.rotation.x, hX + (air ? -0.16 + this.pitch * -0.4 : 0.06) + lookX + Math.sin(this.gait * 2) * 0.06 * spk + Math.sin(t * 0.37) * 0.03 - (this.perkT > 0 ? 0.08 : 0), hK, dt);
    this.head.rotation.z = damp(this.head.rotation.z, near ? Math.sin(t * 0.5) * 0.06 + (this.perkT > 0 ? 0.08 : 0) : -this.roll * 0.3, 2, dt);   // a curious tilt
    this.perkT = Math.max(0, (this.perkT || 0) - dt);
    // blinking
    this.blinkT = (this.blinkT ?? 2) - dt; if (this.blinkT < -0.16) this.blinkT = 2.5 + Math.random() * 4;
    const bl = this.blinkT < 0 ? Math.sin((-this.blinkT / 0.16) * Math.PI) : 0, sleepy = !air && sp < 0.3 && !near ? 0.18 + Math.max(0, Math.sin(t * 0.13)) * 0.2 : 0;
    for (const l of this.lids) l.rotation.x = lerp(-0.1, 1.45, clamp(Math.max(bl, sleepy), 0, 1));
    // ears
    for (const [i, E] of this.ears.entries()) {
      const flick = Math.max(0, Math.sin(t * 0.8 + i * 2.3) - 0.95) * 14, perk = this.perkT > 0 || near ? 1 : 0;
      E.g.rotation.z = damp(E.g.rotation.z, -E.s * (0.55 - perk * 0.3 - ak * 0.1) + E.s * flick * 0.25, 5, dt);
      E.g.rotation.y = damp(E.g.rotation.y, E.s * (ak * 0.7 - perk * 0.15), 4, dt);
    }
    // the jaw
    this.mouthT = Math.max(0, (this.mouthT || 0) - dt);
    this.jaw.rotation.x = damp(this.jaw.rotation.x, Math.max(jX, this.mouthT > 0 ? Math.sin(Math.min(1, this.mouthT / 0.9) * Math.PI) * 0.32 : 0) + breathe * 0.012 + 0.01, jX > 0.3 ? 14 : 8, dt);
    { const o = clamp((this.jaw.rotation.x - 0.12) / 0.8, 0, 1), on = o > 0.02; if (this.mouth[0].visible !== on) for (const m of this.mouth) m.visible = on; this.jaw.position.y = -0.56 - 0.16 * o; { const r = 0.46 * o, c = Math.cos(r), sn = Math.sin(r), py = -0.1, pz = 0.2; this.snout.rotation.x = -r; this.snout.position.set(0, py - (py * c + pz * sn) + 0.05 * o, pz - (pz * c - py * sn)); } if (on) { this.throat.scale.y = 0.16 + 0.26 * o; this.throat.position.y = -0.64 - 0.2 * o; this.tongue.rotation.x = -0.12 - 0.12 * o + Math.sin(t * 27) * 0.05 * o; } }
    // fur combed back by the wind of flight (and the weather)
    this.U.uWind.value.set((g.sky?.cur?.wind || 0) * 0.6, -0.15, -clamp(sp / 20, 0, 1.4) - 0.08);
    // reins
    R.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) { const a = this.head.localToWorld(_v.copy(this.reinA[i])), b = this.body.localToWorld(_v2.copy(this.reinB[i])); R.worldToLocal(a); R.worldToLocal(b); this.reins[i].set(a, b, 0.25); }
  }
  // ---------- save ----------
  toJSON() { return { mode: this.mode === 'script' ? 'wait' : this.mode === 'arrive' || this.mode === 'come' || this.mode === 'ride' ? 'follow' : this.mode === 'leave' ? 'away' : this.mode, pos: [this.pos.x, this.pos.z, this.yaw] }; }
  fromJSON(S) {
    if (!S || S.mode === 'away' || !S.pos) return;
    const p = new THREE.Vector3(S.pos[0], 0, S.pos[1]); const spot = this.findSpot(p, 0);
    this.pos.copy(spot); this.yaw = S.pos[2] || 0; this.lastYaw = this.yaw; this.air = false; this.airK = 0; this.mode = S.mode; this.root.visible = true; this.vel.set(0, 0, 0);
  }
}
