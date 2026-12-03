// The flying bison: a huge, gentle four-legged sky beast with feathered wings, the hero's own mount.
// Original design: an ash-grey shaggy bison with a deep umber mane over the hump and head, curved ivory horns, a
// lion-like tail tuft and great grey feathered wings that fold along its flanks when it walks.
// Everything is built in code (geometry + canvas textures) and animated procedurally: breathing, trot, gallop,
// take-off, wing beats, gliding, banking, landing, fur moving in the wind.
// It lives in the world: you call it (it flies in from far away and lands near you on clear ground), it follows you on
// foot or in the air, takes orders (come / wait here / follow / go), and you and your companions ride it on a saddle
// with a seat for each of you.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { clamp, damp, dampAngle, angleDiff, lerp, smoothstep } from '../core/util.js';

const BODY_Y = 2.08;                       // body centre above the hooves
const ASH = new THREE.Color(0.6, 0.58, 0.55), MANE = new THREE.Color(0.25, 0.18, 0.14), MUZZLE = new THREE.Color(0.66, 0.62, 0.57), NOSE = new THREE.Color(0.12, 0.1, 0.1);
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const MODE_HE = { come: 'בא אליך', wait: 'מחכה', follow: 'עוקב', leave: 'עף משם', ride: 'ברכיבה', arrive: 'בדרך אליך', away: '' };

// ---------- textures ----------
function furTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#a4a4a4'; x.fillRect(0, 0, 512, 512);
  for (let i = 0; i < 9000; i++) {
    const px = Math.random() * 512, py = Math.random() * 512, l = 105 + Math.random() * 130 | 0, a = Math.PI / 2 + (Math.random() - 0.5) * 0.5, L = 6 + Math.random() * 14;
    x.strokeStyle = `rgba(${l},${l},${l},${0.35 + Math.random() * 0.4})`; x.lineWidth = 0.6 + Math.random() * 1.4;
    x.beginPath(); x.moveTo(px, py); x.quadraticCurveTo(px + Math.cos(a) * L * 0.5 + 2, py + Math.sin(a) * L * 0.5, px + Math.cos(a) * L, py + Math.sin(a) * L); x.stroke();
    if (px > 490 || py > 490) { x.beginPath(); x.moveTo(px - 512, py - 512); x.lineTo(px - 512 + Math.cos(a) * L, py - 512 + Math.sin(a) * L); x.stroke(); }
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}
// strand cross-sections for the fur shells (white = a hair, its brightness = how long it is)
function strandTexture() {
  const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
  x.fillStyle = '#000'; x.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 5200; i++) { const l = 90 + Math.random() * 165 | 0; x.fillStyle = `rgb(${l},${l},${l})`; const r = 0.8 + Math.random() * 1.4; x.beginPath(); x.ellipse(Math.random() * 256, Math.random() * 256, r, r * 1.8, 0, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
function featherTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 256; const x = c.getContext('2d');
  x.clearRect(0, 0, 64, 256);
  // vane outline: narrow at the quill (bottom), rounded tip (top)
  const g = x.createLinearGradient(0, 256, 0, 0); g.addColorStop(0, '#9a9ca2'); g.addColorStop(0.55, '#c9cbd0'); g.addColorStop(0.86, '#eceef0'); g.addColorStop(1, '#5b5d63');
  x.fillStyle = g; x.beginPath(); x.moveTo(32, 256); x.bezierCurveTo(4, 200, 2, 60, 26, 4); x.quadraticCurveTo(32, 0, 40, 6); x.bezierCurveTo(62, 70, 58, 200, 32, 256); x.fill();
  // barbs
  x.globalCompositeOperation = 'source-atop';
  for (let y = 250; y > 4; y -= 3) { x.strokeStyle = `rgba(40,40,48,${0.08 + Math.random() * 0.1})`; x.lineWidth = 1; x.beginPath(); x.moveTo(32, y); x.lineTo(2, y - 14); x.moveTo(32, y); x.lineTo(62, y - 14); x.stroke(); }
  x.globalCompositeOperation = 'source-over';
  x.strokeStyle = '#efe9dc'; x.lineWidth = 2; x.beginPath(); x.moveTo(32, 256); x.lineTo(32, 8); x.stroke();   // the quill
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

// fur: the base coat plus shells pushed out along the normal; the wind (and the flight speed) combs them back
function furMaterial(tex, U, shell = 0, strands = null) {
  const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, roughness: 0.95, metalness: 0, bumpMap: tex, bumpScale: 1.2 });
  if (shell) { m.alphaMap = strands; m.alphaTest = 0.25 + shell * 0.35; m.bumpMap = null; }
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = U.uTime; s.uniforms.uWind = U.uWind; s.uniforms.uShell = { value: shell };
    s.vertexShader = 'uniform float uTime, uShell; uniform vec3 uWind;\n' + s.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      float sh = uShell * 0.06;
      transformed += objectNormal * sh;
      float wv = sin(uTime * 3.1 + position.x * 2.3 + position.z * 1.7) * 0.5 + 0.5;
      transformed += uWind * (uShell * uShell) * (0.6 + 0.4 * wv) * 0.06;`);
  };
  m.customProgramCacheKey = () => 'bisonfur' + shell;
  return m;
}
// deform a sphere: fn(p, unit) moves the vertex (p) and returns its colour
function blob(seg, fn) {
  const g = new THREE.SphereGeometry(1, seg, Math.round(seg * 0.66)), P = g.attributes.position, col = new Float32Array(P.count * 3), u = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i < P.count; i++) { u.fromBufferAttribute(P, i); p.copy(u); const c = fn(p, u); P.setXYZ(i, p.x, p.y, p.z); col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b; }
  g.setAttribute('color', new THREE.BufferAttribute(col, 3)); g.computeVertexNormals(); return g;
}
function taperedTube(points, r0, r1, seg = 24, rad = 10) {
  const curve = new THREE.CatmullRomCurve3(points), g = new THREE.TubeGeometry(curve, seg, 1, rad, false), P = g.attributes.position, c = new THREE.Vector3(), p = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) { curve.getPointAt(i / seg, c); const r = lerp(r0, r1, Math.pow(i / seg, 0.8)); for (let j = 0; j <= rad; j++) { const k = i * (rad + 1) + j; p.fromBufferAttribute(P, k).sub(c).multiplyScalar(r).add(c); P.setXYZ(k, p.x, p.y, p.z); } }
  g.computeVertexNormals(); return g;
}
function colored(g, color) { const n = g.attributes.position.count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) { a[i * 3] = color.r; a[i * 3 + 1] = color.g; a[i * 3 + 2] = color.b; } g.setAttribute('color', new THREE.BufferAttribute(a, 3)); return g; }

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
    const phone = matchMedia('(pointer: coarse)').matches, SHELLS = phone ? 2 : 3;
    const fur = furTexture(), strands = strandTexture(); fur.repeat.set(3, 2); strands.repeat.set(16, 9);
    const furM = furMaterial(fur, U), shellM = [1, 2, 3].slice(0, SHELLS).map((k) => furMaterial(fur, U, k / SHELLS, strands));
    this.mats = [furM, ...shellM];
    const root = this.root = new THREE.Group(); root.name = 'bison';
    const body = this.body = new THREE.Group(); body.position.y = BODY_Y; root.add(body);
    const addFur = (geo, parent, shells = true) => { const m = new THREE.Mesh(geo, furM); m.castShadow = true; m.receiveShadow = true; parent.add(m); if (shells) for (const s of shellM) { const o = new THREE.Mesh(geo, s); o.castShadow = false; parent.add(o); } return m; };

    // ---- the body: a long barrel with a high hump over the shoulders, the mane darker over the hump ----
    const torso = blob(56, (p, u) => {
      const z = u.z, x = u.x, y = u.y;
      let X = x * 1.1 * (1 - 0.16 * smoothstep(0, -1, z)), Y = y * (y > 0 ? 0.96 : 0.94), Z = z * 2.6;
      const sh = Math.exp(-((z - 0.38) ** 2) / 0.09);
      if (y > 0) Y += y * 0.72 * sh * (1 - 0.3 * Math.abs(x)); else Y += y * 0.3 * Math.exp(-((z - 0.45) ** 2) / 0.12);
      X *= 1 + 0.16 * sh;
      Y -= 0.12 * smoothstep(0, -1, z) * (y > 0 ? 1 : 0);   // the back slopes down to the rump
      p.set(X, Y, Z);
      const mane = smoothstep(-0.1, 0.35, z) * smoothstep(-0.7, 0.1, y) + smoothstep(0.25, 0.7, y) * smoothstep(-0.4, 0.1, z) * 0.6;
      return ASH.clone().lerp(MANE, clamp(mane, 0, 1)).multiplyScalar(y < -0.5 ? 1.08 : 1);
    });
    this.torso = addFur(torso, body);
    const neck = blob(32, (p, u) => { p.set(u.x * 0.78, u.y * 0.85 + (u.y > 0 ? 0.12 * u.y : 0), u.z * 0.75); return MANE.clone().lerp(ASH, smoothstep(0.2, -0.9, u.y) * 0.3); }); neck.translate(0, 0.3, 1.95); addFur(neck, body);
    // ---- the head: broad skull, short wide muzzle, a dark beard under the jaw ----
    const head = this.head = new THREE.Group(); head.position.set(0, 0.42, 2.42); body.add(head);
    const skull = blob(40, (p, u) => {
      let X = u.x * 0.66, Y = u.y * 0.62, Z = u.z * 0.72; let t = 0;
      if (Z > 0) { t = Z / 0.72; Z *= 1 + 0.5 * t; Y = Y * (1 - 0.22 * t) - 0.14 * t * t; X *= 1 - 0.18 * t; }
      p.set(X, Y, Z);
      if (t > 0.94 && u.y > -0.5 && u.y < 0.35) return NOSE;
      if (t > 0.62) return MUZZLE.clone().lerp(ASH, 0.3);
      return ASH.clone().lerp(MANE, smoothstep(0.1, 0.7, u.y) * (1 - t));
    });
    addFur(skull, head);
    const beard = blob(20, (p, u) => { p.set(u.x * 0.36, u.y * 0.42 - (u.y < 0 ? 0.12 * u.y * u.y : 0), u.z * 0.42); return MANE; }); beard.translate(0, -0.52, 0.18); addFur(beard, head);
    const eyeM = new THREE.MeshStandardMaterial({ color: 0x1a1210, roughness: 0.15, metalness: 0 });
    for (const s of [-1, 1]) {
      const e = new THREE.Mesh(new THREE.SphereGeometry(0.075, 14, 10), eyeM); e.position.set(s * 0.47, 0.13, 0.42); head.add(e);
      const lid = new THREE.Mesh(colored(new THREE.SphereGeometry(0.095, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.45), MANE), furM); lid.position.copy(e.position); lid.rotation.x = -0.25; head.add(lid);
      // ears: flat, drooping, flick now and then
      const ear = new THREE.Group(); ear.position.set(s * 0.56, 0.28, -0.1); head.add(ear);
      const eg = colored(new THREE.SphereGeometry(1, 14, 10), MANE.clone().lerp(ASH, 0.4)); eg.scale(0.26, 0.05, 0.13); eg.translate(s * 0.22, 0, 0); const em = new THREE.Mesh(eg, furM); em.castShadow = true; ear.add(em); ear.rotation.z = -s * 0.45;
      (this.ears ||= []).push(ear);
      // horns: out from the brow, curving up and forward, ivory darkening to the tip
      const horn = taperedTube([new THREE.Vector3(0, 0, 0), new THREE.Vector3(s * 0.32, 0.1, -0.06), new THREE.Vector3(s * 0.58, 0.32, 0.06), new THREE.Vector3(s * 0.62, 0.58, 0.32), new THREE.Vector3(s * 0.52, 0.74, 0.5)], 0.11, 0.012);
      const hc = new Float32Array(horn.attributes.position.count * 3); for (let i = 0; i < horn.attributes.position.count; i++) { const k = Math.floor(i / 11) / 24, c = new THREE.Color(0.93, 0.89, 0.8).lerp(new THREE.Color(0.35, 0.3, 0.26), smoothstep(0.55, 1, k)); hc.set([c.r, c.g, c.b], i * 3); } horn.setAttribute('color', new THREE.BufferAttribute(hc, 3));
      const hm = new THREE.Mesh(horn, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45 })); hm.position.set(s * 0.32, 0.36, 0.02); hm.castShadow = true; head.add(hm);
    }
    // ---- legs: thick and shaggy at the top, feathered fetlocks, dark hooves ----
    this.legs = [];
    const legGeo = (r0, r1, L, c) => { const g = colored(new THREE.CylinderGeometry(r1, r0, L, 14, 3), c); g.translate(0, -L / 2, 0); return g; };
    for (const [x, z, front] of [[0.72, 1.38, 1], [-0.72, 1.38, 1], [0.7, -1.55, 0], [-0.7, -1.55, 0]]) {
      const hip = new THREE.Group(); hip.position.set(x, -0.62, z); body.add(hip);
      addFur(legGeo(front ? 0.27 : 0.25, front ? 0.42 : 0.36, 0.72, front ? ASH.clone().lerp(MANE, 0.55) : ASH), hip, false);
      const knee = new THREE.Group(); knee.position.y = -0.72; hip.add(knee);
      addFur(legGeo(0.15, 0.2, 0.6, ASH), knee, false);
      const fet = new THREE.Mesh(colored(new THREE.CylinderGeometry(0.17, 0.25, 0.28, 12, 1, true), MANE.clone().lerp(ASH, 0.3)), furM); fet.position.y = -0.5; knee.add(fet);
      const hoof = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 0.14, 12), new THREE.MeshStandardMaterial({ color: 0x23201d, roughness: 0.5 })); hoof.position.y = -0.67; hoof.castShadow = true; knee.add(hoof);
      this.legs.push({ hip, knee, front, ph: (front ? 0 : Math.PI) + (x > 0 ? 0 : Math.PI), x });
    }
    // ---- tail: a swinging chain ending in a dark tuft ----
    this.tail = []; let parent = body; const tailBase = new THREE.Vector3(0, 0.45, -2.48);
    for (let i = 0; i < 6; i++) {
      const g = new THREE.Group(); if (i === 0) g.position.copy(tailBase); else g.position.set(0, 0, -0.2); parent.add(g);
      const sg = colored(new THREE.CylinderGeometry(0.07 - i * 0.006, 0.08 - i * 0.006, 0.22, 8), ASH); sg.rotateX(Math.PI / 2); sg.translate(0, 0, -0.1); const m = new THREE.Mesh(sg, furM); m.castShadow = true; g.add(m);
      this.tail.push(g); parent = g;
    }
    const tuft = blob(16, (p, u) => { p.set(u.x * 0.12, u.y * 0.12, u.z * 0.26 - 0.22 - 0.06 * (u.z < 0 ? u.z * u.z : 0)); return MANE; }); addFur(tuft, parent);

    // ---- wings: arm + hand, each fringed with layered feathers; they fold along the flanks on the ground ----
    const featherM = new THREE.MeshStandardMaterial({ map: featherTexture(), alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.8 });
    const feathers = (n, x0, x1, len0, len1, ang0, ang1, w, y = 0) => {
      const parts = [];
      for (let i = 0; i < n; i++) {
        const s = i / Math.max(1, n - 1), L = lerp(len0, len1, s), g = new THREE.PlaneGeometry(w, L, 1, 5);
        g.translate(0, L / 2, 0); g.rotateX(-Math.PI / 2);   // lies flat, quill at the origin, the vane trailing back (-Z)
        const P = g.attributes.position; for (let k = 0; k < P.count; k++) { const t = -P.getZ(k) / L; P.setY(k, P.getY(k) - 0.12 * t * t * L * 0.3); }   // a gentle droop
        g.rotateY(lerp(ang0, ang1, s)); g.translate(lerp(x0, x1, s), y + i * 0.002, 0); parts.push(g);
      }
      const m = new THREE.Mesh(mergeGeometries(parts), featherM); m.castShadow = true; return m;
    };
    this.wings = [];
    for (const side of [1, -1]) {
      const sideRoot = new THREE.Group(); sideRoot.position.set(side * 1.08, 0.6, 0.9); sideRoot.scale.x = side; body.add(sideRoot);
      const yawG = new THREE.Group(); sideRoot.add(yawG); const flapG = new THREE.Group(); yawG.add(flapG); const twist = new THREE.Group(); flapG.add(twist);
      const arm = colored(new THREE.CylinderGeometry(0.1, 0.17, 2.0, 10), ASH); arm.rotateZ(-Math.PI / 2); arm.translate(1.0, 0, 0); addFur(arm, twist, false);
      const fe = [feathers(9, 0.25, 1.95, 1.25, 1.55, 0.05, -0.05, 0.36, -0.02), feathers(8, 0.2, 1.9, 0.6, 0.7, 0.08, 0, 0.3, 0.05)];   // flight feathers + coverts
      twist.add(fe[0], fe[1]);
      const elbow = new THREE.Group(); elbow.position.x = 2.0; twist.add(elbow);
      const hand = colored(new THREE.CylinderGeometry(0.05, 0.1, 2.1, 8), ASH); hand.rotateZ(-Math.PI / 2); hand.translate(1.05, 0, 0); addFur(hand, elbow, false);
      fe.push(feathers(10, 0.05, 2.15, 1.55, 2.25, -0.08, -1.15, 0.34, -0.02), feathers(8, 0.0, 1.7, 0.55, 0.75, -0.05, -0.6, 0.28, 0.05));
      elbow.add(fe[2], fe[3]);
      this.wings.push({ side, yawG, flapG, twist, elbow, fe });
    }

    // ---- the saddle: a red blanket draped over the back, three leather seats, a low wooden rail, girth straps ----
    body.updateMatrixWorld(true);
    const ray = new THREE.Raycaster(), down = new THREE.Vector3(0, -1, 0), torsoMesh = this.torso;
    const topAt = (x, z) => { ray.set(new THREE.Vector3(x, 5, z), down); const h = ray.intersectObject(torsoMesh, false)[0]; return h ? h.point.y - BODY_Y : 0.9; };
    const blanket = new THREE.PlaneGeometry(1.9, 2.5, 14, 16); blanket.rotateX(-Math.PI / 2);
    { const P = blanket.attributes.position; for (let i = 0; i < P.count; i++) { const x = P.getX(i), z = P.getZ(i) - 0.15; P.setXYZ(i, x * (1 + 0.25 * Math.abs(x)), topAt(x * (1 + 0.25 * Math.abs(x)), z) + 0.12, z); } blanket.computeVertexNormals(); }
    const bm = new THREE.Mesh(blanket, new THREE.MeshStandardMaterial({ map: blanketTexture(), roughness: 0.9, side: THREE.DoubleSide })); bm.receiveShadow = true; bm.castShadow = true; body.add(bm);
    const leather = new THREE.MeshStandardMaterial({ color: 0x5a3820, roughness: 0.6 }), wood = new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.7 }), brass = new THREE.MeshStandardMaterial({ color: 0xc8a050, roughness: 0.35, metalness: 0.8 });
    this.seats = [];
    for (const [z, back] of [[0.62, 0], [-0.1, 1], [-0.78, 1]]) {
      const y = topAt(0, z) + 0.12, cush = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 10), leather); cush.scale.set(0.34, 0.09, 0.3); cush.position.set(0, y + 0.06, z); cush.castShadow = true; body.add(cush);
      if (back) { const b = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.32, 0.06), leather); b.position.set(0, y + 0.24, z - 0.3); b.rotation.x = -0.18; b.castShadow = true; body.add(b); }
      const seat = new THREE.Object3D(); seat.position.set(0, y + 0.14, z); body.add(seat); this.seats.push(seat);
    }
    // the rail: posts at the corners and the middle of each side, a bar along the top
    const railY = (x, z) => topAt(x, z) + 0.5, posts = [];
    for (const z of [0.95, 0.15, -1.15]) for (const s of [-1, 1]) { const x = s * 0.62, y0 = topAt(x, z); const p = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.035, railY(x, z) - y0 + 0.05, 6), wood); p.position.set(x, (y0 + railY(x, z)) / 2, z); p.castShadow = true; body.add(p); posts.push(new THREE.Vector3(x, railY(x, z), z)); }
    for (const s of [-1, 1]) { const pts = posts.filter((p) => Math.sign(p.x) === s).sort((a, b) => b.z - a.z); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 16, 0.032, 6); const m = new THREE.Mesh(g, wood); m.castShadow = true; body.add(m); for (const p of pts) { const k = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), brass); k.position.copy(p); body.add(k); } }
    { const back = posts.filter((p) => p.z < -1); const g = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([back[0], new THREE.Vector3(0, back[0].y + 0.06, back[0].z - 0.05), back[1]]), 10, 0.032, 6); body.add(new THREE.Mesh(g, wood)); }
    // girth straps around the barrel
    for (const z of [0.25, -0.9]) {
      let mx = 0, my0 = 9, my1 = -9; const P = torso.attributes.position; for (let i = 0; i < P.count; i++) if (Math.abs(P.getZ(i) - z) < 0.12) { mx = Math.max(mx, Math.abs(P.getX(i))); my0 = Math.min(my0, P.getY(i)); my1 = Math.max(my1, P.getY(i)); }
      const t = new THREE.Mesh(new THREE.TorusGeometry(1, 0.04, 6, 56), leather); t.scale.set(mx + 0.09, (my1 - my0) / 2 + 0.09, 1); t.position.set(0, (my1 + my0) / 2, z); body.add(t);
    }
    // reins: from the bridle at the muzzle to the front of the driver's seat
    const bridle = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.025, 6, 32), leather); bridle.scale.set(0.95, 0.8, 1); bridle.position.set(0, -0.12, 0.58); head.add(bridle);
    this.reins = [new Rope(leather), new Rope(leather)]; for (const r of this.reins) root.add(r.mesh);
    this.reinA = [new THREE.Vector3(0.42, -0.14, 0.6), new THREE.Vector3(-0.42, -0.14, 0.6)]; this.reinB = [new THREE.Vector3(0.26, topAt(0.26, 1.0) + 0.3, 1.0), new THREE.Vector3(-0.26, topAt(-0.26, 1.0) + 0.3, 1.0)];
    root.traverse((o) => { if (o.isMesh) o.frustumCulled = o.frustumCulled && true; });

    // ---- state ----
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.vy = 0; this.yaw = 0; this.air = false;
    this.mode = 'away'; this.target = null; this.spot = null; this.t = 0; this.gait = 0; this.flap = 0; this.airK = 0; this.wingK = 0; this.turn = 0; this.gSpeed = 0; this.lastYaw = 0; this.stuck = 0;
    this.rider = null; this.pitch = 0; this.roll = 0; this.landT = 0; this.callT = 0; this.flapSnd = 0; this.stepSnd = [0, 0, 0, 0];
    this.solid = { type: 'c', x: 0, z: 0, r: 1.5, y0: 0, y1: 0, tag: 'bison' };
    root.visible = false; game.scene.add(root);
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
    this.pos.copy(p).addScaledVector(f, 150).addScaledVector(side, 30); const r = Math.hypot(this.pos.x, this.pos.z); if (r > 430) this.pos.multiplyScalar(430 / r);
    this.pos.y = Math.max(g.terrain.heightAt(this.pos.x, this.pos.z), p.y) + 45;
    this.yaw = Math.atan2(p.x - this.pos.x, p.z - this.pos.z); this.vel.set(Math.sin(this.yaw) * 20, 0, Math.cos(this.yaw) * 20); this.vy = 0; this.gSpeed = 20;
    this.air = true; this.airK = this.wingK = 1; this.mode = 'arrive'; this.spot = null; this.root.visible = true;
    g.audio.play('bisonWhistle', p); setTimeout(() => g.audio.play('bisonCall', this.pos), 900);
    g.hud?.toast('🦬 הביזון שמע את הקריאה שלך ובא בדרך'); g.save?.auto();
  }
  command(c) {
    const g = this.game, H = g.hud;
    if (!this.present) { if (c !== 'leave') this.summon(); return; }
    if (c === 'dismount') { this.dismount(); return; }
    if (this.rider && c !== 'follow') { H?.toast('רד/י מהביזון קודם'); return; }
    if (c === 'come') { this.mode = 'come'; this.spot = null; H?.toast('🦬 הביזון בא אליך'); g.audio.play('bisonWhistle', g.player.pos); }
    else if (c === 'wait') { this.mode = 'wait'; this.spot = this.air ? this.findSpot(this.pos, 0) : null; H?.toast('🦬 הביזון מחכה כאן'); g.audio.play('bisonSnort', this.pos); }
    else if (c === 'follow') { this.mode = this.rider ? 'ride' : 'follow'; this.spot = null; H?.toast('🦬 הביזון עוקב אחריך'); g.audio.play('bisonSnort', this.pos); }
    else if (c === 'leave') { this.mode = 'leave'; this.t = 0; for (const n of [g.companion]) if (n?.seat?.b === this) n.unseat?.(); if (!this.air) this.takeOff(9); H?.toast('🦬 הביזון עף משם — קרא/י לו כשתצטרך/י'); g.audio.play('bisonCall', this.pos); }
    g.save?.auto();
  }
  modeLabel() { return MODE_HE[this.mode] || ''; }
  // a clear, flat, dry place for a big animal to land near a point (no water, roofs, trees or walls)
  findSpot(c, rMin = 6) {
    const g = this.game, C = g.collision, T = g.terrain, tmp = [];
    for (const r of [rMin, 7, 9, 12, 15, 19, 24, 30, 38]) {
      if (r < rMin) continue;
      for (let k = 0; k < 14; k++) {
        const a = k / 14 * Math.PI * 2 + r * 0.7, x = c.x + Math.cos(a) * r, z = c.z + Math.sin(a) * r;
        if (Math.hypot(x, z) > 430 || T.waterAt(x, z) !== null) continue;
        const h = T.heightAt(x, z); if (T.normalAt(x, z).y < 0.86) continue;
        let ok = true;
        for (const [dx, dz] of [[2.6, 0], [-2.6, 0], [0, 2.6], [0, -2.6]]) { const hh = T.heightAt(x + dx, z + dz); if (Math.abs(hh - h) > 0.9 || T.waterAt(x + dx, z + dz) !== null) { ok = false; break; } }
        if (!ok) continue;
        for (const s of C.near(x, z, tmp)) {
          if (s === this.solid || s.y1 < h + 0.4) continue;
          if (s.type === 'c') { if (Math.hypot(x - s.x, z - s.z) < s.r + 3) { ok = false; break; } }
          else { const [lx, lz] = C._local(s, x, z); if (Math.abs(lx) < s.hx + 3 && Math.abs(lz) < s.hz + 3) { ok = false; break; } }
        }
        if (ok) return new THREE.Vector3(x, h, z);
      }
    }
    return new THREE.Vector3(c.x, T.heightAt(c.x, c.z), c.z);
  }
  takeOff(vy = 8) { if (this.air) return; this.air = true; this.vy = vy; this.landT = 0; this.game.audio.play('bisonFlap', this.pos, 1.4); this._dust(1.2); this.game.collision.removeDynamic(this.solid); }
  land() {
    if (!this.air) return; this.air = false; this.vy = 0; this.landT = 1;
    this.game.audio.play('bisonLand', this.pos); this._dust(1.6);
    const d = this.pos.distanceTo(this.game.camera.position); if (d < 25) this.game.cam.shake = Math.max(this.game.cam.shake, 0.25 * (1 - d / 25));
  }
  _dust(k) { const P = this.game.particles, p = this.pos.clone(); p.y = this.game.terrain.heightAt(p.x, p.z) + 0.2; P.emit({ pos: p, count: 30 * k | 0, spread: 2, radial: 6 * k, vel: new THREE.Vector3(0, 0.8, 0), life: [0.8, 1.6], size: [1, 3.5], color: 0xb8a888, alpha: [0.35, 0], sprite: 'dust', drag: 2 }); this.game.vegetation.push(p.x, p.z, 8, 1); }
  // ---------- riding ----------
  canMount(p) { return this.present && !['arrive', 'leave'].includes(this.mode) && !this.rider && Math.hypot(p.x - this.pos.x, p.z - this.pos.z) < 4.6 && Math.abs(p.y - this.pos.y) < 3.5; }
  mount(pl) {
    const g = this.game;
    if (pl.glider && pl.glider.state !== 'back') { if (pl.gliding) pl._endGlide(); pl.glider.forceStow(); }
    if (pl.flying) pl.land(false);
    this.rider = pl; pl.mount = this; pl.boardT = 0; pl.boardFrom = pl.pos.clone(); this.mode = 'ride'; this.gSpeed = 0;
    g.collision.removeDynamic(this.solid); g.audio.play('bisonSnort', this.pos);
    const r = g.companion; if (r?.inParty && !r.seat && !r.downed && r.pos.distanceTo(this.pos) < 25) r.board?.(this, 1);
    g.hud?.toast('🦬 קפיצה — המראה למעלה · ריצה — מהר יותר · ירידה בתפריט הביזון 🦬');
  }
  dismount(force = false) {
    const g = this.game, pl = this.rider; if (!pl) return;
    this.rider = null; pl.mount = null; pl.char.play(null); pl.char.root.quaternion.identity(); pl.char.root.rotation.y = pl.yaw;
    this.mode = 'follow';
    if (force) return;
    const sideV = _v.set(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(-3);   // off the left side
    if (!this.air) { const x = this.pos.x + sideV.x, z = this.pos.z + sideV.z; pl.place(x, z, this.yaw); g.collision.resolve(pl.pos, 0.36, 1.75, 0.55); pl.grounded = true; pl.state = 'ground'; pl.char.landK = 0.5; }
    else { this.seatWorld(0, pl.pos); pl.pos.add(sideV.multiplyScalar(0.5)); pl.vel.copy(this.vel); pl.vy = 2; pl.grounded = false; pl.state = 'air'; pl.jumpFrom = null; if (pl.glider) g.hud?.toast('פתח/י את הדאון! (F)'); }
    g.audio.play('jump', pl.pos);
  }
  // the rider's controls: on the ground walk / gallop where you steer, jump takes off; in the air fly where you steer,
  // climbing and diving with the camera (and Space / Ctrl), and come down to land by descending onto open ground
  drive(dt, c) {
    const T = this.game.terrain; this._ctl = c;
    if (!this.air) {
      if (c.jumpPressed || c.jumpHeld) { this.takeOff(9); return; }   // jump = up into the sky
      const spd = c.mag > 0.1 ? (c.sprint ? 13 : 6.5) * c.mag : 0;
      if (c.mag > 0.1) { const want = Math.atan2(c.wish.x, c.wish.z), d = angleDiff(this.yaw, want); this.yaw += clamp(d, -1, 1) * Math.min(1, dt * (c.sprint ? 2 : 2.6)); }
      this.gSpeed = damp(this.gSpeed, spd, 2.2, dt);
      this.vel.set(Math.sin(this.yaw) * this.gSpeed, 0, Math.cos(this.yaw) * this.gSpeed);
    } else {
      const cruise = c.sprint ? 21 : 12.5, spd = c.mag > 0.1 ? cruise * Math.max(0.5, c.mag) : 3;
      if (c.mag > 0.1) { const want = Math.atan2(c.wish.x, c.wish.z), d = angleDiff(this.yaw, want); this.yaw += clamp(d, -1, 1) * Math.min(1, dt * 1.7); }
      this.gSpeed = damp(this.gSpeed, spd, 1.1, dt);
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
    const pp = pl.pos, pd = Math.hypot(pp.x - this.pos.x, pp.z - this.pos.z);
    this.callT -= dt;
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
        if (!this.air && this.mode === 'arrive') { this.mode = 'follow'; g.audio.play('bisonCall', this.pos); g.hud?.toast('🦬 הביזון הגיע — אפשר לעלות עליו (E)'); }
        else if (!this.air && this.mode === 'come' && Math.hypot(this.spot.x - this.pos.x, this.spot.z - this.pos.z) < 2) { this.mode = 'wait'; this.spot = null; }
        if (this.mode === 'arrive' && pd < 70 && this.callT < 0) { this.callT = 99; g.audio.play('bisonCall', this.pos); }
        break;
      }
      case 'wait': {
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
        } else if (pd > 34 || (this.air && pd > 12)) {
          // too far to walk: fly over and land beside you
          if (!this.spot || this.spot.distanceTo(pp) > 18) this.spot = this.findSpot(pp, 7);
          if (!this.air) this.takeOff(9);
          if (this._flyTo(dt, this.spot, pd > 120 ? 34 : 22, true) < 2.5 && this.pos.y - this.spot.y < 1.5) { this.land(); this.spot = null; }
        } else if (this.air) {
          if (!this.spot) this.spot = this.findSpot(this.pos, 0);
          if (this._flyTo(dt, this.spot, 12, true) < 2.5 && this.pos.y - this.spot.y < 1.5) { this.land(); this.spot = null; }
        } else {
          // on foot: keep a few strides behind, to the side; match your pace; stand still with you
          const goal = _v2.set(pp.x - fx * 5 + fz * 4.5 * side, pp.y, pp.z - fz * 5 - fx * 4.5 * side);
          const gd = Math.hypot(goal.x - this.pos.x, goal.z - this.pos.z), ps = Math.hypot(pl.vel.x, pl.vel.z);
          const speed = gd < 2.5 && ps < 1 ? 0 : clamp(Math.max(ps * 1.1, gd > 10 ? 12 : gd > 5 ? 6.5 : 3.5), 0, 14);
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
      const roof = gy > th + 0.3, floor = Math.max(gy + (roof ? 1.6 : 0), wy !== null ? wy + 1.2 : -1e9);
      if (this.pos.y < floor) { this.pos.y = floor; this.vy = Math.max(this.vy, 0); }
      // touching down: on open dry ground, descending, not asked to climb
      const ridden = !!this.rider, c = this._ctl;
      if (ridden && this.pos.y - floor < 0.35 && !roof && wy === null && this.vy <= 0.2 && !(c && c.jumpHeld)) this.land();
      if (!this.air) this.pos.y = th;
    } else {
      this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
      C.removeDynamic(this.solid); C.resolve(this.pos, 1.4, 3, 0.9);
      const gy = C.groundAt(this.pos.x, this.pos.z, this.pos.y + 1.2, 0.9), wy = T.waterAt(this.pos.x, this.pos.z);
      this.pos.y = damp(this.pos.y, gy, 12, dt);
      if (wy !== null && wy - gy > 0.9) { this.takeOff(5); }   // deep water: it lifts off and hovers over it
      const want = this.gSpeed * dt, moved = Math.hypot(this.pos.x - prev.x, this.pos.z - prev.z);
      if (want > 0.02 && moved < want * 0.3) this.stuck += dt; else this.stuck = Math.max(0, this.stuck - dt);
    }
    const r = Math.hypot(this.pos.x, this.pos.z); if (r > 452) { this.pos.x *= 452 / r; this.pos.z *= 452 / r; }
    // a solid body you bump into (and can even stand on) while it stands on the ground without a rider
    const S = this.solid; if (!this.air && !this.rider) { S.x = this.pos.x; S.z = this.pos.z; S.y0 = this.pos.y; S.y1 = this.pos.y + BODY_Y + 1.0; C.addDynamic(S); } else C.removeDynamic(S);
    this._anim(dt);
  }
  // ---------- procedural animation ----------
  _anim(dt) {
    const g = this.game, sp = Math.hypot(this.vel.x, this.vel.z), air = this.air;
    this.airK = damp(this.airK, air ? 1 : 0, air ? 3 : 4, dt); this.wingK = damp(this.wingK, air ? 1 : 0, air ? 5 : 2.2, dt);
    const turn = angleDiff(this.lastYaw, this.yaw) / Math.max(dt, 1e-3); this.lastYaw = this.yaw; this.turn = damp(this.turn, turn, 5, dt);
    this.landT = Math.max(0, this.landT - dt * 1.6);
    const R = this.root; R.position.copy(this.pos); R.rotation.y = this.yaw;
    // the gait: a trot whose stride lengthens into a gallop
    const gallop = smoothstep(7, 12, sp); this.gait += dt * (sp / lerp(2.4, 4.2, gallop)) * Math.PI * 2 * (1 - this.airK);
    const spk = clamp(sp / 6, 0, 1) * (1 - this.airK);
    const breathe = Math.sin(this.t * 1.3);
    const bob = Math.abs(Math.sin(this.gait)) * 0.07 * spk + Math.sin(this.gait * 2) * 0.05 * gallop * spk;
    this.body.position.y = BODY_Y + bob + breathe * 0.015 - this.landT * 0.25 + this.airK * 0.1;
    this.body.scale.set(1 + breathe * 0.008, 1 + breathe * 0.01, 1);
    // flight attitude: nose up climbing, down diving, banking into turns
    const pitchT = air ? -clamp(this.vy * 0.045, -0.35, 0.35) : -Math.sin(this.gait * 2) * 0.03 * gallop * spk;
    this.pitch = damp(this.pitch, pitchT, 3, dt); this.roll = damp(this.roll, air ? clamp(-this.turn * 0.35, -0.5, 0.5) : clamp(-this.turn * 0.06, -0.08, 0.08), 3, dt);
    this.body.rotation.set(this.pitch, 0, this.roll);
    // legs: diagonal pairs on the ground, tucked under in flight
    for (const L of this.legs) {
      const ph = this.gait + L.ph + (gallop > 0.5 ? (L.front ? 0 : 0.6) : 0), s = Math.sin(ph), lift = Math.max(0, Math.cos(ph));
      const amp = lerp(0.45, 0.75, gallop) * spk;
      let hx = s * amp + (L.front ? 0 : -0.06), kx = lift * amp * (L.front ? 1.4 : -0.9) + (L.front ? 0 : 0.14);
      hx = lerp(hx, L.front ? 0.95 : -0.55, this.airK) + (L.front ? 0 : 0) + this.landT * (L.front ? -0.15 : 0.15);
      kx = lerp(kx, L.front ? 1.6 : -0.9, this.airK) + this.landT * (L.front ? 0.3 : -0.3);
      L.hip.rotation.x = hx; L.knee.rotation.x = kx;
      // footfall sounds (only close to the camera)
      const k = this.legs.indexOf(L), planted = Math.cos(ph) < 0;
      if (!air && spk > 0.2 && planted && !this.stepSnd[k] && this.pos.distanceTo(g.camera.position) < 35) g.audio.play('bisonStep', this.pos, 0.6 + gallop);
      this.stepSnd[k] = planted ? 1 : 0;
    }
    // wings: folded along the flanks on the ground; in the air slow powerful beats, held out to glide when fast and level
    const climb = air ? clamp(0.6 + this.vy * 0.12 - (sp - 14) * 0.04, 0, 1) : 0, beat = air ? Math.max(climb, this.landT ? 1 : 0, sp < 8 ? 1 : 0) : 0;
    this.flapK = damp(this.flapK || 0, beat, 2, dt);
    this.flap += dt * Math.PI * 2 * lerp(0.75, 1.2, this.flapK) * this.wingK;
    const fs = Math.sin(this.flap), wk = this.wingK;
    for (const W of this.wings) {
      for (const [i, m] of W.fe.entries()) m.scale.z = lerp(i % 2 ? 0.8 : 0.52, 1, smoothstep(0, 0.5, wk));   // folded: the feathers lie close, overlapping
      W.yawG.rotation.y = lerp(1.36, -0.06 + fs * 0.08 * this.flapK, wk);
      W.flapG.rotation.z = lerp(-0.32 + breathe * 0.01, 0.1 + fs * 0.62 * this.flapK + (1 - this.flapK) * Math.sin(this.t * 1.7) * 0.04 + (W.side * this.roll) * 0.25, wk);
      W.twist.rotation.x = lerp(-1.45, fs * 0.12 * this.flapK, wk);
      W.elbow.rotation.y = lerp(-2.55, Math.sin(this.flap - 0.7) * 0.32 * this.flapK - 0.02, wk); W.elbow.rotation.x = lerp(Math.PI, 0, smoothstep(0.15, 0.6, wk));   // the hand folds back under the arm, its feathers still hanging down
    }
    if (air && this.flapK > 0.4) { const down = fs < -0.95; if (down && !this.flapSnd && this.pos.distanceTo(g.camera.position) < 60) g.audio.play('bisonFlap', this.pos, this.flapK); this.flapSnd = down ? 1 : 0; }
    // head: looks at you when you are near and it stands still, raised in flight, nods with the gait
    const pl = g.player, toP = Math.atan2(pl.pos.x - this.pos.x, pl.pos.z - this.pos.z), look = !air && sp < 1 && this.pos.distanceTo(pl.pos) < 14 && !this.rider ? clamp(angleDiff(this.yaw, toP), -0.6, 0.6) : clamp(-this.turn * 0.25, -0.4, 0.4);
    this.head.rotation.y = damp(this.head.rotation.y, look, 3, dt);
    this.head.rotation.x = damp(this.head.rotation.x, (air ? -0.18 : 0.06) + Math.sin(this.gait * 2) * 0.05 * spk + Math.sin(this.t * 0.4) * 0.03, 3, dt);
    for (const [i, e] of this.ears.entries()) { const s = i ? -1 : 1, flick = Math.max(0, Math.sin(this.t * 0.7 + i * 2.1) - 0.96) * 12; e.rotation.z = -s * (0.45 - this.airK * 0.35) + s * flick * 0.4; e.rotation.y = s * this.airK * 0.4; }
    // tail: lazy swish, streams out behind in flight
    for (const [i, t] of this.tail.entries()) { t.rotation.y = Math.sin(this.t * 1.6 - i * 0.6) * (0.12 + i * 0.03) * (1 - this.airK * 0.7); t.rotation.x = lerp(i ? -0.26 : -0.5, (i ? 0.02 : 0.25) + Math.sin(this.t * 4 - i) * 0.03, this.airK); }
    // fur combed back by the wind of flight
    this.U.uWind.value.set(g.sky?.cur?.wind * 0.6 || 0, -0.2, -clamp(sp / 22, 0, 1.4) - 0.1);
    // reins
    R.updateMatrixWorld(true);
    for (let i = 0; i < 2; i++) { const a = this.head.localToWorld(_v.copy(this.reinA[i])), b = this.body.localToWorld(_v2.copy(this.reinB[i])); R.worldToLocal(a); R.worldToLocal(b); this.reins[i].set(a, b, 0.18); }
  }
  // ---------- save ----------
  toJSON() { return { mode: this.mode === 'arrive' || this.mode === 'come' || this.mode === 'ride' ? 'follow' : this.mode === 'leave' ? 'away' : this.mode, pos: [this.pos.x, this.pos.z, this.yaw] }; }
  fromJSON(S) {
    if (!S || S.mode === 'away' || !S.pos) return;
    const p = new THREE.Vector3(S.pos[0], 0, S.pos[1]); const spot = this.findSpot(p, 0);
    this.pos.copy(spot); this.yaw = S.pos[2] || 0; this.lastYaw = this.yaw; this.air = false; this.airK = this.wingK = 0; this.mode = S.mode; this.root.visible = true; this.vel.set(0, 0, 0);
  }
}
