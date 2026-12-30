// Real human characters: rigged, textured people (Microsoft Rocketbox library, MIT licence) driven by motion-captured
// clips. On top of the clips:
//  - locomotion blending idle -> walk -> run -> sprint with phase sync and playback matched to the real ground speed
//    (no foot sliding), foot IK on slopes and steps
//  - a pose layer (two-bone IK for arms and legs) for everything the clips don't have: casting each element, jumping,
//    landing, gliding, swimming, holding a shield
//  - a face layer: blinking, eyes and head looking at a target, jaw / lips moving while speaking
//  - garments simulated as cloth (a cape with verlet physics that reacts to running, jumping, wind and air spells)
import * as THREE from 'three';
import { RENDER } from '../render/renderer.js';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { fetchRetry, importRetry } from '../core/net.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { clamp, lerp, damp } from '../core/util.js';

const BASE = './assets/people/web/';
// phones and tablets: people's textures at half size, from the start (a quarter of the memory; a phone closes the game otherwise)
export const LITE = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent) || (navigator.maxTouchPoints > 1 && /Mac/.test(navigator.platform));
// Models, pictures and materials used by more than one character: each belongs to the model it came from, which counts the
// living people made of it. A soldier who falls frees only what was his alone; what others still wear stays in the
// graphics memory (freeing it made the game send it all again at once: a freeze at every defeat).
const OWNER = new WeakMap(), KEEP = {};
export const keepShared = (r) => { if (r) OWNER.set(r, KEEP); return r; };
const own = (T, r) => { if (r && !OWNER.has(r)) { OWNER.set(r, T); T.res.push(r); } return r; };
export function shrinkTex(t, max = 256) {
  const im = t?.image; if (!im || t.userData.lite || !(im.width > max)) return; t.userData.lite = true;
  try { const c = document.createElement('canvas'), sc = max / Math.max(im.width, im.height); c.width = Math.max(1, Math.round(im.width * sc)); c.height = Math.max(1, Math.round(im.height * sc)); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); t.image = c; t.needsUpdate = true; } catch (e) { /* keep it */ }
}
export const HEADS = {   // face + hair choices for the hero (and the NPC cast)
  male: ['Male_Adult_05', 'Male_Adult_04', 'Male_Adult_06', 'Male_Adult_09', 'Male_Adult_12', 'Male_Adult_14', 'Male_Adult_02', 'Male_Adult_10'],
  female: ['Female_Adult_01', 'Female_Adult_04', 'Female_Adult_06', 'Female_Adult_09', 'Female_Adult_11', 'Female_Adult_13', 'Female_Adult_02', 'Female_Adult_07'],
};
export const BODIES = {   // clothes (a body from the library) - the most "traveller" looking outfits
  male: [['Male_Adult_09', 'בגדי מסע כהים'], ['Male_Adult_14', 'חולצת פשתן ומכנסי שטח'], ['Male_Adult_02', 'סוודר צמר ומכנס כהה'], ['Male_Adult_13', 'סוודר רקום'], ['Male_Adult_12', 'ז׳קט עבודה'], ['Male_Adult_05', 'בגדי כפר']],
  female: [['Female_Adult_04', 'בגדי מסע'], ['Female_Adult_09', 'שמלת כפר'], ['Female_Adult_13', 'ז׳קט וחגורה'], ['Female_Adult_06', 'בגדי אימונים'], ['Female_Adult_01', 'בגדי שוק'], ['Female_Adult_11', 'מעיל צמר']],
};
const CLIPS = {
  idle: ['m_idle_neutral_01', 'f_idle_neutral_01'], walk: ['m_walk_neutral_01', 'f_walk_neutral_01'], run: ['m_run_neutral', 'f_run_neutral'], sprint: ['m_run_fast_01', 'm_run_fast_01'],
  look: ['m_idle_look_around_01', 'f_idle_look_around_01'], talk: ['m_gestic_talk_neutral_01', 'f_gestic_talk_neutral_01'], sit: ['m_sit_chair_idle_neutral_01', 'f_sit_chair_idle_neutral_01'],
  nervous: ['m_idle_nervous_01', 'f_idle_nervous_01'], crouch: ['m_crouch_idle', 'm_crouch_idle'], wave: ['m_wave_01', 'f_wave_01'], phone: ['m_cell_phone_talk_01', 'm_cell_phone_talk_01'],
};
const LOCO = ['idle', 'walk', 'run', 'sprint'];

// hosted pages can block fetch(): glTF data is shipped as JS modules and re-packed into a GLB in memory
let fetchOk = null, probeP = null;   // null: not known yet; true: this host serves fetch(); false: it blocks it (modules only)
async function loadGltf(loader, url) {
  // read as text and parse (the text is freed afterwards); a module import is the fallback where a host blocks fetch —
  // but the browser keeps a module's whole source in memory for good (tens of MB for all the people)
  const href = new URL(url, document.baseURI).href;
  let mod = null;
  // a weak connection: each download is retried (with time limits and pauses) before anything gives up
  // Whether this host allows fetch() is found out once, with a small file: a dropped connection must never switch the
  // game to module imports, which keep every model's text in memory for good (on mobile data that filled an iPhone's
  // memory and the page was closed). Where fetch works, a failing download is only ever retried.
  if (fetchOk === null) fetchOk = await (probeP ||= fetchRetry(new URL('assets/voice/narration.json', document.baseURI).href, { tries: 4, timeout: 15000 }).then(() => true, () => false));
  if (fetchOk) { const t = await fetchRetry(href, { tries: 10, timeout: 60000 }); const a = t.indexOf('{'), b = t.lastIndexOf('}'); mod = { default: JSON.parse(t.slice(a, b + 1)) }; }
  else mod = await importRetry(href);
  const J = { ...mod.default, buffers: (mod.default.buffers || []).map((b) => ({ ...b })) };
  let bin = null; const buf = J.buffers[0];
  if (buf?.uri?.startsWith('data:')) { const s = atob(buf.uri.slice(buf.uri.indexOf(',') + 1)); bin = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i); delete buf.uri; }
  const js = new TextEncoder().encode(JSON.stringify(J)), jl = (js.length + 3) & ~3, bl = bin ? (bin.length + 3) & ~3 : 0;
  const out = new Uint8Array(20 + jl + (bin ? 8 + bl : 0)), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true); dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true);
  out.fill(0x20, 20, 20 + jl); out.set(js, 20);
  if (bin) { const o = 20 + jl; dv.setUint32(o, bl, true); dv.setUint32(o + 4, 0x004e4942, true); out.set(bin, o + 8); }
  // a loaded module is never freed by the browser: empty its exported object, or every model's data (megabytes of
  // base64 text) stays in memory for good, twice over — this alone filled a phone's memory as the world loaded
  try { const D = mod.default; for (const k of Object.keys(D)) delete D[k]; } catch (e) { /* frozen: nothing to free */ }
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  return new Promise((res, rej) => loader.parse(out.buffer, base, res, rej));
}
// measure how fast a clip travels (from its root motion), then remove the travel (the game moves people itself)
function rootSpeed(clip) {
  for (const t of clip.tracks) {
    if (t.name !== 'Bip01.position') continue;
    const v = t.values, n = t.times.length; if (n < 2) return 0;
    const dx = v[(n - 1) * 3] - v[0], dz = v[(n - 1) * 3 + 2] - v[2], dy = v[(n - 1) * 3 + 1] - v[1];
    return Math.max(Math.hypot(dx, dz), Math.hypot(dx, dy), Math.hypot(dy, dz)) * 0.01 / (t.times[n - 1] - t.times[0]);
  }
  return 0;
}
function stripRootMotion(clip) {
  for (const t of clip.tracks) {
    if (t.name !== 'Bip01.position') continue;
    const v = t.values, T = t.times, n = T.length; if (n < 2) continue;
    const span = (T[n - 1] - T[0]) || 1, d = [v[(n - 1) * 3] - v[0], v[(n - 1) * 3 + 1] - v[1], v[(n - 1) * 3 + 2] - v[2]];
    // the travel axis is the largest displacement that isn't the vertical bounce
    const s = [v[0], v[1], v[2]];
    for (let i = 0; i < n; i++) { const k = (T[i] - T[0]) / span; for (let a = 0; a < 3; a++) if (Math.abs(d[a]) > 20) v[i * 3 + a] -= s[a] + d[a] * k; }
  }
}

const _v1 = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _v4 = new THREE.Vector3(), _q1 = new THREE.Quaternion(), _q2 = new THREE.Quaternion();
const _s = new THREE.Vector3(), _e = new THREE.Vector3(), _h = new THREE.Vector3(), _t = new THREE.Vector3(), _d1 = new THREE.Vector3(), _d2 = new THREE.Vector3();
function aimBone(bone, from, to) {
  if (from.lengthSq() < 1e-8 || to.lengthSq() < 1e-8) return;
  _q1.setFromUnitVectors(from.normalize(), to.normalize());
  bone.getWorldQuaternion(_q2); _q2.premultiply(_q1);
  bone.parent.getWorldQuaternion(_q1); _q1.invert();
  bone.quaternion.copy(_q1.multiply(_q2)); bone.updateMatrixWorld(true);
}
// two-bone IK: put the end (hand / foot) at target, the middle joint bending towards pole; w blends with the clip
const _saveQ = [new THREE.Quaternion(), new THREE.Quaternion()], _qIK = new THREE.Quaternion();
export function reach(chain, target, pole, w = 1) {
  const { a, b, c } = chain; if (!a || !b || !c || w <= 0.001) return;
  _saveQ[0].copy(a.quaternion); _saveQ[1].copy(b.quaternion);
  a.getWorldPosition(_s); b.getWorldPosition(_e); c.getWorldPosition(_h);
  const la = _s.distanceTo(_e), lb = _e.distanceTo(_h), toT = _d2.copy(target).sub(_s), d = clamp(toT.length(), Math.abs(la - lb) + 0.01, la + lb - 0.002);
  toT.setLength(d);
  const ang = Math.acos(clamp((la * la + d * d - lb * lb) / (2 * la * d), -1, 1));
  const axis = _d1.crossVectors(toT, pole).normalize(); if (axis.lengthSq() < 1e-6) return;
  const mid = _t.copy(toT).normalize().applyAxisAngle(axis, ang).multiplyScalar(la).add(_s);
  aimBone(a, _v1.copy(_e).sub(_s), _v2.copy(mid).sub(_s));
  b.getWorldPosition(_e); c.getWorldPosition(_h);
  aimBone(b, _v1.copy(_h).sub(_e), _v2.copy(target).add(_v3.set(0, 0, 0)).sub(_e));
  if (w < 1) { _qIK.copy(a.quaternion); a.quaternion.slerpQuaternions(_saveQ[0], _qIK, w); _qIK.copy(b.quaternion); b.quaternion.slerpQuaternions(_saveQ[1], _qIK, w); a.updateMatrixWorld(true); }   // (slerping into the bone's own quaternion would just copy the saved pose back)
}

// ---------- cloth (verlet) ----------
class Cape {
  constructor(color, length = 1.15, width = 0.62) {
    this.cols = 9; this.rows = 13; this.len = length; this.w = width;
    const n = this.cols * this.rows; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.init = false;
    const geo = new THREE.PlaneGeometry(1, 1, this.cols - 1, this.rows - 1);
    this.geo = geo;
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 128, 128);
    for (let i = 0; i < 128; i += 2) { g.fillStyle = `rgba(0,0,0,${0.04 + Math.random() * 0.05})`; g.fillRect(0, i, 128, 1); g.fillRect(i, 0, 1, 128); }
    g.strokeStyle = 'rgba(255,230,160,0.9)'; g.lineWidth = 5; g.strokeRect(-4, 6, 136, 116);   // embroidered hem
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping;
    this.mat = new THREE.MeshStandardMaterial({ color, map: t, roughness: 0.92, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(geo, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
  }
  setColor(c) { this.mat.color.set(c); }
  // anchors: left / right shoulder points (world) + back direction, body capsule for collision
  step(dt, L, R, back, up, body, wind) {
    const C = this.cols, Rw = this.rows, p = this.p, o = this.o, segL = this.len / (Rw - 1), segW = this.w / (C - 1);
    if (!this.init) {
      for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) { const k = (j * C + i) * 3, t = i / (C - 1); const bo = 0.14 + j * 0.012, x = lerp(L.x, R.x, t) + back.x * bo, y = lerp(L.y, R.y, t) - j * segL, z = lerp(L.z, R.z, t) + back.z * bo; p[k] = o[k] = x; p[k + 1] = o[k + 1] = y; p[k + 2] = o[k + 2] = z; }
      this.init = true;
    }
    const h = Math.min(dt, 1 / 30), g = -9.8 * h * h, damping = 0.985;
    for (let j = 1; j < Rw; j++) for (let i = 0; i < C; i++) {
      const k = (j * C + i) * 3;
      for (let a = 0; a < 3; a++) { const cur = p[k + a], vel = (cur - o[k + a]) * damping; o[k + a] = cur; p[k + a] = cur + vel; }
      p[k + 1] += g;
      const flut = Math.sin(performance.now() * 0.004 + i * 0.7 + j * 0.5) * 0.4 + 1;
      p[k] += wind.x * h * h * flut * (j / Rw); p[k + 2] += wind.z * h * h * flut * (j / Rw); p[k + 1] += wind.y * h * h * (j / Rw);
    }
    // pin the top row along the shoulders (curved behind the neck)
    for (let i = 0; i < C; i++) { const t = i / (C - 1), k = i * 3, bulge = Math.sin(t * Math.PI) * 0.06; p[k] = lerp(L.x, R.x, t) + back.x * (0.04 + bulge); p[k + 1] = lerp(L.y, R.y, t) + 0.02; p[k + 2] = lerp(L.z, R.z, t) + back.z * (0.04 + bulge); }
    const sat = (a, b, rest) => {
      const ka = a * 3, kb = b * 3, dx = p[kb] - p[ka], dy = p[kb + 1] - p[ka + 1], dz = p[kb + 2] - p[ka + 2], d = Math.hypot(dx, dy, dz) || 1e-6, diff = (d - rest) / d;
      const pa = a >= C ? 0.5 : 0, pb = b >= C ? 0.5 : 0, s = pa + pb; if (!s) return;
      const fa = (pa / s) * diff, fb = (pb / s) * diff;
      p[ka] += dx * fa; p[ka + 1] += dy * fa; p[ka + 2] += dz * fa; p[kb] -= dx * fb; p[kb + 1] -= dy * fb; p[kb + 2] -= dz * fb;
    };
    for (let it = 0; it < 4; it++) {
      for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) {
        const a = j * C + i;
        if (i < C - 1) sat(a, a + 1, segW);
        if (j < Rw - 1) sat(a, a + C, segL);
        if (i < C - 1 && j < Rw - 1) { sat(a, a + C + 1, Math.hypot(segL, segW)); sat(a + 1, a + C, Math.hypot(segL, segW)); }
      }
      // keep out of the body (capsule spine) and above the ground
      for (let q = C; q < C * Rw; q++) {
        const k = q * 3;
        for (const cap of body) {
          const ax = cap.a.x, ay = cap.a.y, az = cap.a.z, bx = cap.b.x - ax, by = cap.b.y - ay, bz = cap.b.z - az, ll = bx * bx + by * by + bz * bz || 1;
          const t = clamp(((p[k] - ax) * bx + (p[k + 1] - ay) * by + (p[k + 2] - az) * bz) / ll, 0, 1);
          const cx = ax + bx * t, cy = ay + by * t, cz = az + bz * t, dx = p[k] - cx, dy = p[k + 1] - cy, dz = p[k + 2] - cz, d = Math.hypot(dx, dy, dz);
          if (d < cap.r) { const f = d > 1e-5 ? cap.r / d : 1; p[k] = cx + dx * f; p[k + 1] = cy + dy * f; p[k + 2] = cz + dz * f; if (d <= 1e-5) { p[k] += back.x * cap.r; p[k + 2] += back.z * cap.r; } }
        }
        if (p[k + 1] < body.ground + 0.03) p[k + 1] = body.ground + 0.03;
      }
    }
    // long-range attachment (keeps the cloth from stretching under strong motion)
    for (let j = 1; j < Rw; j++) for (let i = 0; i < C; i++) {
      const k = (j * C + i) * 3, a = i * 3, dx = p[k] - p[a], dy = p[k + 1] - p[a + 1], dz = p[k + 2] - p[a + 2], d = Math.hypot(dx, dy, dz), max = segL * j * 1.02;
      if (d > max) { const f = max / d; p[k] = p[a] + dx * f; p[k + 1] = p[a + 1] + dy * f; p[k + 2] = p[a + 2] + dz * f; }
    }
    const pos = this.geo.attributes.position;
    for (let j = 0; j < Rw; j++) for (let i = 0; i < C; i++) { const k = (j * C + i) * 3; pos.setXYZ(j * C + i, p[k], p[k + 1], p[k + 2]); }
    pos.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.computeBoundingSphere();
  }
  reset() { this.init = false; }
}


// ---------- a short mantle (poncho) over the shoulders: a ring of cloth hung from the collar, simulated with
// verlet physics, draping over the shoulders and arms and swinging with every move ----------
class Mantle {
  constructor(color, length = 0.44) {
    this.cols = 22; this.rows = 9; this.len = length;
    const n = this.cols * this.rows; this.p = new Float32Array(n * 3); this.o = new Float32Array(n * 3); this.init = false;
    // geometry has one extra seam column (same particles as the first) so the texture wraps cleanly
    this.geo = new THREE.PlaneGeometry(1, 1, this.cols, this.rows - 1);
    const c = document.createElement('canvas'); c.width = 512; c.height = 256; const g = c.getContext('2d');
    g.fillStyle = '#fff'; g.fillRect(0, 0, 512, 256);
    for (let y = 0; y < 256; y += 2) { g.fillStyle = `rgba(0,0,0,${0.03 + Math.random() * 0.04})`; g.fillRect(0, y, 512, 1); }
    for (let x = 0; x < 512; x += 2) { g.fillStyle = `rgba(0,0,0,${0.02 + Math.random() * 0.03})`; g.fillRect(x, 0, 1, 256); }
    g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, 0, 512, 7); g.fillRect(0, 246, 512, 10);            // collar band and hem
    // small yellow clasps down the front of the collar (front = both ends of the texture)
    const clasp = (x, y) => { g.fillStyle = '#f2c23a'; g.fillRect(x - 13, y, 26, 6); g.fillRect(x - 3, y - 3, 6, 12); g.fillStyle = 'rgba(120,70,0,0.6)'; g.fillRect(x - 13, y + 5, 26, 1); };
    for (const x of [8, 504]) for (const y of [14, 32, 50]) clasp(x, y);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshStandardMaterial({ color, map: t, roughness: 0.9, side: THREE.DoubleSide });
    this.mesh = new THREE.Mesh(this.geo, this.mat); this.mesh.frustumCulled = false; this.mesh.castShadow = true; this.mesh.receiveShadow = true;
  }
  reset() { this.init = false; }
  // ring: collar points (world, cols of them, starting at the front), down: body down direction, body: capsules
  step(dt, ring, down, body, wind) {
    const C = this.cols, R = this.rows, p = this.p, o = this.o, segL = this.len / (R - 1);
    const neckC = ring.reduce((a, q) => a.add(q), new THREE.Vector3()).divideScalar(C);
    if (!this.init) {
      for (let j = 0; j < R; j++) for (let i = 0; i < C; i++) { const k = (j * C + i) * 3, q = ring[i], out = new THREE.Vector3().subVectors(q, neckC).normalize().multiplyScalar(j * 0.03); p[k] = o[k] = q.x + out.x + down.x * j * segL; p[k + 1] = o[k + 1] = q.y + down.y * j * segL; p[k + 2] = o[k + 2] = q.z + out.z + down.z * j * segL; }
      this.init = true;
    }
    const h = Math.min(dt, 1 / 30), gy = -9.8 * h * h;
    for (let j = 1; j < R; j++) for (let i = 0; i < C; i++) {
      const k = (j * C + i) * 3;
      for (let a = 0; a < 3; a++) { const cur = p[k + a], vel = (cur - o[k + a]) * 0.97; o[k + a] = cur; p[k + a] = cur + vel; }
      p[k + 1] += gy; const fl = (j / R) * h * h; p[k] += wind.x * fl; p[k + 1] += wind.y * fl; p[k + 2] += wind.z * fl;
    }
    for (let i = 0; i < C; i++) { const k = i * 3; p[k] = ring[i].x; p[k + 1] = ring[i].y; p[k + 2] = ring[i].z; }
    const per0 = ring.reduce((s, q, i) => s + q.distanceTo(ring[(i + 1) % C]), 0) / C;
    const sat = (a, b, rest, maxOnly) => {
      const ka = a * 3, kb = b * 3, dx = p[kb] - p[ka], dy = p[kb + 1] - p[ka + 1], dz = p[kb + 2] - p[ka + 2], d = Math.hypot(dx, dy, dz) || 1e-6;
      if (maxOnly && d < rest) return; const diff = (d - rest) / d, wa = a >= C ? 0.5 : 0, wb = b >= C ? 0.5 : 0, s = wa + wb; if (!s) return;
      const fa = wa / s * diff, fb = wb / s * diff; p[ka] += dx * fa; p[ka + 1] += dy * fa; p[ka + 2] += dz * fa; p[kb] -= dx * fb; p[kb + 1] -= dy * fb; p[kb + 2] -= dz * fb;
    };
    for (let it = 0; it < 4; it++) {
      for (let j = 0; j < R; j++) {
        const around = per0 * (1 + j * 0.42);   // the mantle flares out towards the hem
        for (let i = 0; i < C; i++) { const a = j * C + i, b = j * C + (i + 1) % C; sat(a, b, around, true); if (j < R - 1) { sat(a, a + C, segL); sat(a, j * C + C + (i + 1) % C, Math.hypot(segL, around), true); } }
      }
      for (let q = C; q < C * R; q++) {
        const k = q * 3;
        for (const cap of body) {
          const ax = cap.a.x, ay = cap.a.y, az = cap.a.z, bx = cap.b.x - ax, by = cap.b.y - ay, bz = cap.b.z - az, ll = bx * bx + by * by + bz * bz || 1;
          const t = clamp(((p[k] - ax) * bx + (p[k + 1] - ay) * by + (p[k + 2] - az) * bz) / ll, 0, 1);
          const cx = ax + bx * t, cy = ay + by * t, cz = az + bz * t, dx = p[k] - cx, dy = p[k + 1] - cy, dz = p[k + 2] - cz, d = Math.hypot(dx, dy, dz);
          if (d < cap.r) { const f = d > 1e-5 ? cap.r / d : 1; p[k] = cx + dx * f; p[k + 1] = cy + dy * f; p[k + 2] = cz + dz * f; }
        }
      }
    }
    for (let j = 1; j < R; j++) for (let i = 0; i < C; i++) { const k = (j * C + i) * 3, a = i * 3, dx = p[k] - p[a], dy = p[k + 1] - p[a + 1], dz = p[k + 2] - p[a + 2], d = Math.hypot(dx, dy, dz), mx = segL * j * 1.04; if (d > mx) { const f = mx / d; p[k] = p[a] + dx * f; p[k + 1] = p[a + 1] + dy * f; p[k + 2] = p[a + 2] + dz * f; } }
    const pos = this.geo.attributes.position;
    for (let j = 0; j < R; j++) for (let i = 0; i <= C; i++) { const k = (j * C + (i % C)) * 3; pos.setXYZ(j * (C + 1) + i, p[k], p[k + 1], p[k + 2]); }
    pos.needsUpdate = true; this.geo.computeVertexNormals(); this.geo.computeBoundingSphere();
  }
}

// a texture image that fails to arrive (a weak connection) is asked for again a few times, with pauses, before giving up
class RetryTextureLoader extends THREE.TextureLoader {
  load(url, onLoad, onProgress, onError) {
    let i = 0; const attempt = () => super.load(i ? `${url}${url.includes('?') ? '&' : '?'}r=${i}` : url, onLoad, onProgress, (e) => { if (++i < 6) setTimeout(attempt, Math.min(12000, 800 * 2 ** i)); else onError?.(e); });
    attempt();
  }
}
export class Humans {
  constructor(game) {
    this.game = game;
    this.loader = new GLTFLoader();
    this.loader.register((parser) => { parser.textureLoader = new RetryTextureLoader(parser.options.manager); parser.textureLoader.setCrossOrigin('anonymous'); return { name: 'imgTextures' }; });
    this.tpl = new Map(); this.pending = new Map(); this.sharp = new Set(['Male_Adult_09']); this.clips = null; this.speeds = {};
  }
  async init() {
    const g = await loadGltf(this.loader, BASE + 'anims.js');
    for (const c of g.animations) { c.tracks = c.tracks.filter((t) => !t.name.startsWith('MotionExtractionHelper')); this.speeds[c.name] = rootSpeed(c); stripRootMotion(c); }
    this.clips = Object.fromEntries(g.animations.map((a) => [a.name, a]));
  }
  load(name) {
    if (this.tpl.has(name)) return Promise.resolve(this.tpl.get(name));
    if (this.pending.has(name)) return this.pending.get(name);
    const p = loadGltf(this.loader, `${BASE}av/${name}.js`).then((g) => {
      g.scene.traverse((o) => {
        if (o.isMesh) {
          o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false;
          if (!LITE && o.material && !Array.isArray(o.material) && /_head$/.test(o.material.name)) { const m0 = o.material, pm = new THREE.MeshPhysicalMaterial(); THREE.MeshStandardMaterial.prototype.copy.call(pm, m0); pm.name = m0.name; pm.defines = { STANDARD: "", PHYSICAL: "" }; pm.sheen = 0.35; pm.sheenRoughness = 0.55; pm.sheenColor = new THREE.Color(1, 0.62, 0.5); o.material = pm; }   // skin: a soft warm sheen at grazing angles
          for (const m of [o.material].flat()) { if (LITE) { /* phones: no relief maps on people (a third of their texture memory; invisible at phone size) */ for (const k of ['normalMap', 'roughnessMap', 'metalnessMap', 'aoMap']) if (m[k]) { m[k].dispose?.(); m[k] = null; } m.needsUpdate = true; } if (LITE) for (const k of ['map', 'emissiveMap', 'alphaMap']) shrinkTex(m[k], k === 'map' && /_head|_opacity/.test(m.name) && this.sharp.has(name) ? 512 : 256); /* phones: the hero's face stays sharp; everyone else's at 256 (memory) */ if (/opacity/.test(m.name)) { m.alphaTest = 0.4; m.transparent = false; m.side = THREE.DoubleSide; m.alphaToCoverage = RENDER.msaa > 0; /* soft hair strands with MSAA */ } m.envMapIntensity = 0.8; if (/head/.test(m.name)) m.roughness = Math.min(m.roughness ?? 0.6, 0.6); }
        }
      });
      const hb = new THREE.Box3().setFromObject(g.scene), h = (hb.max.y - hb.min.y) * 0.01;
      const T = { scene: g.scene, female: name.includes('Female'), k: h > 1 ? 1 / h : 1 };
      T.users = 0; T.res = []; T.painted = new Map();
      g.scene.traverse((o) => { if (!o.isMesh) return; own(T, o.geometry); for (const m of [o.material].flat()) { if (!m) continue; for (const k in m) if (m[k]?.isTexture) own(T, m[k]); own(T, m); } });
      this.tpl.set(name, T); return T;
    });
    p.catch(() => this.pending.delete(name));   // a download that failed is tried afresh the next time someone needs it
    this.pending.set(name, p); return p;
  }
  // a person: head (face + hair) from one model, clothes from another, height in metres
  async make(head, body = head, opts = {}) {
    // a model that fails to load is replaced by one that did (the person still appears; the game never stops on it)
    const ok = async (n) => { try { await this.load(n); return n; } catch (e) { console.warn('model failed', n, e); const alt = [...this.tpl.keys()].find((k) => this.tpl.get(k).female === /Female/.test(n)) || [...this.tpl.keys()][0]; if (!alt) throw e; return alt; } };
    [head, body] = await Promise.all([ok(head), ok(body)]);
    return new Character(this, head, body, opts);
  }
}

const _FD = new THREE.Vector3(), _FU = new THREE.Vector3(), _FQ = new THREE.Quaternion(), _FQi = new THREE.Quaternion(), _FR = new THREE.Quaternion(), _FT = new THREE.Quaternion();
export class Character {
  constructor(H, head, body, opts) {
    this.H = H; this.head = head; this.body = body; this.opts = opts;
    const T = H.tpl.get(body), model = skeletonClone(T.scene), root = new THREE.Group();
    this.height = opts.height || (T.female ? 1.68 : 1.8);
    model.scale.setScalar(0.01 * T.k * this.height); root.add(model);
    this.root = root; this.model = model; this.female = T.female; this._tpls = [...new Set([T, H.tpl.get(head)])]; for (const t of this._tpls) t.users++;
    if (head !== body) this._swapHead(head);
    this.mixer = new THREE.AnimationMixer(model);
    const g = H.tpl.get(head).female ? 1 : 0; this.g = g;
    this.actions = {}; this.nat = {};
    for (const [k, pair] of Object.entries(CLIPS)) { const c = H.clips[pair[g]] || H.clips[pair[0]]; if (!c) continue; const a = this.mixer.clipAction(c); a.play(); a.setEffectiveWeight(0); this.actions[k] = a; this.nat[k] = H.speeds[c.name] || 0; }
    this.nat.walk ||= 1.4; this.nat.run ||= 3.6; this.nat.sprint ||= 6;
    { const hk = (this.height || 1.8) / 1.8; for (const k of ['walk', 'run', 'sprint']) this.nat[k] *= hk; }   // a smaller body takes shorter, quicker steps
    this.w = { idle: 1 }; this.phase = 0; this.override = null; this.overrideW = 0;
    const bone = (n) => model.getObjectByName(n);
    this.bones = {
      hips: bone('Bip01_Pelvis'), root: bone('Bip01'), spine: bone('Bip01_Spine1'), spine2: bone('Bip01_Spine2'), neck: bone('Bip01_Neck'), head: bone('Bip01_Head'),
      jaw: bone('Bip01_MJaw'), lipB: bone('Bip01_MBottomLip'), eyeL: bone('Bip01_LEye'), eyeR: bone('Bip01_REye'),
      blink: ['Bip01_LEyeBlinkTop', 'Bip01_REyeBlinkTop'].map(bone), blinkB: ['Bip01_LEyeBlinkBottom', 'Bip01_REyeBlinkBottom'].map(bone),
      brows: ['Bip01_LInnerEyebrow', 'Bip01_RInnerEyebrow'].map(bone), corners: ['Bip01_LMouthCorner', 'Bip01_RMouthCorner'].map(bone),
      clavL: bone('Bip01_L_Clavicle'), clavR: bone('Bip01_R_Clavicle'),
    };
    this.arm = { R: { a: bone('Bip01_R_UpperArm'), b: bone('Bip01_R_Forearm'), c: bone('Bip01_R_Hand') }, L: { a: bone('Bip01_L_UpperArm'), b: bone('Bip01_L_Forearm'), c: bone('Bip01_L_Hand') } };
    this.leg = { R: { a: bone('Bip01_R_Thigh'), b: bone('Bip01_R_Calf'), c: bone('Bip01_R_Foot') }, L: { a: bone('Bip01_L_Thigh'), b: bone('Bip01_L_Calf'), c: bone('Bip01_L_Foot') } };
    // face rest pose (the layer adds to it)
    // finger joints, for closing the hands into fists (pose.fist / fingerCurl)
    this.fingers = []; this.model.traverse((o) => { const m = /^Bip01_([LR])_Finger(\d)(\d?)$/.exec(o.name); if (m) this.fingers.push({ b: o, q0: o.quaternion.clone(), thumb: m[2] === '0', side: m[1] }); });
    this.faceRest = new Map(); for (const b of [this.bones.jaw, this.bones.lipB, ...this.bones.blink, ...this.bones.blinkB, ...this.bones.brows, ...this.bones.corners]) if (b) this.faceRest.set(b, { q: b.quaternion.clone(), p: b.position.clone() });
    this._catchlights();
    this.blinkT = 2 + Math.random() * 3; this.blinkK = 0; this.talkK = 0; this.speaking = false; this.mouth = 0;
    this.lookTarget = null; this.lookK = 0; this.headQ = new THREE.Quaternion();
    this.pose = null;      // { kind, k, hand: 'R'|'L'|'both' }
    this.airK = 0; this.swimK = 0; this.glideK = 0; this.landK = 0; this.leanK = 0; this.crouchK = 0;
    this.speed = 0; this.grounded = true; this.vy = 0;
    this.footIK = !!opts.footIK; this.ground = null;
    if (opts.cape) { this.cape = new Cape(opts.cape, opts.capeLen || (this.female ? 1.0 : 1.12)); }
    if (opts.mantle) { this.mantle = new Mantle(opts.mantle, opts.mantleLen || 0.42 * (this.height / 1.55)); }
    this.windV = new THREE.Vector3();
  }
  // a small bright reflection on each eye (the wet cornea catching the light): eyes look alive, not painted
  _catchlights() {
    const B = this.bones; if (!B.eyeL || !B.eyeR || !B.head) return;
    CATCH_MAT ||= (() => { const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d'), gr = x.createRadialGradient(16, 16, 0, 16, 16, 16); gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.35, 'rgba(255,255,255,0.75)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
      return new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), color: new THREE.Color(1.6, 1.6, 1.7), transparent: true, depthWrite: false, opacity: 0.75, fog: false, toneMapped: false }); })();
    this.model.updateMatrixWorld(true);
    const hd = B.head.getWorldPosition(new THREE.Vector3()), eL = B.eyeL.getWorldPosition(new THREE.Vector3()), eR = B.eyeR.getWorldPosition(new THREE.Vector3());
    const fwd = eL.clone().add(eR).multiplyScalar(0.5).sub(hd), upW = new THREE.Vector3(0, 1, 0); fwd.addScaledVector(upW, -fwd.dot(upW)).normalize();
    const side = new THREE.Vector3().crossVectors(upW, fwd), ipd = eL.distanceTo(eR) || 0.063, r = 0.0118 * ipd / 0.063;
    this.catch = [];
    for (const [bone, w] of [[B.eyeL, eL], [B.eyeR, eR]]) {
      const sp = new THREE.Sprite(CATCH_MAT), at = w.clone().addScaledVector(fwd, r * 2.0).addScaledVector(upW, r * 0.32).addScaledVector(side, r * 0.25);
      bone.worldToLocal(at); sp.position.copy(at); const bs = bone.getWorldScale(new THREE.Vector3()).x || 1; sp.scale.setScalar(0.0042 * ipd / 0.063 / bs); sp.renderOrder = 3; sp.frustumCulled = false; bone.add(sp); this.catch.push(sp);
    }
    // closed lids that truly cover the eye (held shut in a scene, eg. under the sea): a skin-coloured shell just over each
    // eyeball, fixed to the head (not the eye, which turns), shown only while the eyes are held shut
    this.lidCaps = [];
    for (const w of [eL, eR]) {
      const m = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12), new THREE.MeshStandardMaterial({ color: 0xd9a27e, roughness: 0.62 }));
      const at = w.clone().addScaledVector(fwd, r * 0.27); B.head.worldToLocal(at); m.position.copy(at);
      const hs = B.head.getWorldScale(new THREE.Vector3()).x || 1; m.scale.set(r * 1.94 / hs, r * 1.66 / hs, r * 1.86 / hs);   // (smaller than this, the eyeball shone through and shut eyes looked wide open)
      // the line of the lashes, curving down across the closed lid (the head's own axes: x up, y forward, z to the side)
      LASH_GEO ||= new THREE.TubeGeometry(new THREE.CatmullRomCurve3(Array.from({ length: 9 }, (_, i) => { const a = (i / 8 - 0.5) * 1.9; return new THREE.Vector3(-0.2 - 0.2 * Math.cos(a * 1.3), Math.cos(a) * 0.96, Math.sin(a) * 0.96).normalize().multiplyScalar(1.005); })), 16, 0.035, 5);
      m.add(new THREE.Mesh(LASH_GEO, LASH_MAT ||= new THREE.MeshStandardMaterial({ color: 0x2a1a14, roughness: 0.9 })));
      m.visible = false; m.frustumCulled = false; B.head.add(m); this.lidCaps.push(m);
    }
  }
  // the skin just round the eyes, read once from this face's own texture (a shut lid in one fixed tone looked like a pale
  // patch on a dark face)
  _lidSkin() {
    try {
      let mesh = null; this.model.traverse((o) => { if (o.isSkinnedMesh && o.visible && /_head/.test([o.material].flat()[0]?.name || '') && [o.material].flat()[0].map?.image) mesh ||= o; }); if (!mesh) return null;
      const sk = mesh.skeleton, at = (b) => { const i = sk.bones.indexOf(b); return i < 0 ? null : new THREE.Vector3().setFromMatrixPosition(sk.boneInverses[i].clone().invert()); };
      const eL = at(this.bones.eyeL), eR = at(this.bones.eyeR); if (!eL || !eR) return null;
      const u = eL.distanceTo(eR), P = mesh.geometry.attributes.position, U = mesh.geometry.attributes.uv, M = [mesh.material].flat()[0], img = M.map.image, v = new THREE.Vector3();
      const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d', { willReadFrequently: true }); x.drawImage(img, 0, 0, N, N); const D = x.getImageData(0, 0, N, N).data, L = [];
      for (let k = 0; k < P.count; k++) { v.fromBufferAttribute(P, k).applyMatrix4(mesh.bindMatrix); const d = Math.min(v.distanceTo(eL), v.distanceTo(eR)) / u; if (d < 0.33 || d > 0.6) continue;
        const px = Math.min(N - 1, Math.max(0, ((U.getX(k) % 1 + 1) % 1) * N | 0)), ty = (U.getY(k) % 1 + 1) % 1, py = Math.min(N - 1, Math.max(0, (M.map.flipY ? 1 - ty : ty) * N | 0)), i = (py * N + px) * 4; L.push([D[i], D[i + 1], D[i + 2]]); }
      if (L.length < 6) return null;
      L.sort((a, b) => a[0] + a[1] + a[2] - b[0] - b[1] - b[2]); const q = L[(L.length * 0.6) | 0];   // past the dark of brows and lashes
      return new THREE.Color().setRGB(q[0] / 255, q[1] / 255, q[2] / 255, THREE.SRGBColorSpace).multiply(M.color);
    } catch (e) { return null; }
  }
  _swapHead(head) {
    const H = this.H.tpl.get(head);
    const isHead = (m) => /_head|_opacity/.test([m.material].flat()[0]?.name || '');
    const bodyMeshes = []; this.model.traverse((o) => { if (o.isSkinnedMesh) bodyMeshes.push(o); });
    for (const m of bodyMeshes) if (isHead(m)) m.visible = false;
    const host = bodyMeshes.find((m) => !isHead(m)) || bodyMeshes[0];
    const src = skeletonClone(H.scene), bones = {}; this.model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const add = []; src.traverse((o) => { if (o.isSkinnedMesh && isHead(o)) add.push(o); });
    for (const m of add) {
      const sk = m.skeleton, nb = sk.bones.map((b) => bones[b.name] || b);
      m.removeFromParent(); (host?.parent || this.model).add(m);
      m.bind(new THREE.Skeleton(nb, sk.boneInverses), m.bindMatrix);
      m.castShadow = true; m.frustumCulled = false;
    }
  }
  // the hero's look: the hair is shaved off (hair cards above the brow removed) and a scalp in his own skin
  // tone is fitted to his skull, with an arrow tattoo from the back of the head down to the forehead. The tattoo
  // is part of the scalp's texture; in the Avatar State it is lit from within (emissive), see setTattooGlow().
  makeBald(tattoo = true) {
    const B = this.bones; if (!B.head || !B.neck) return;
    this.root.updateMatrixWorld(true);
    const head = B.head.getWorldPosition(new THREE.Vector3()), neck = B.neck.getWorldPosition(new THREE.Vector3());
    const eL = (B.eyeL || B.head).getWorldPosition(new THREE.Vector3()), eR = (B.eyeR || B.head).getWorldPosition(new THREE.Vector3());
    const up = head.clone().sub(neck).normalize(), eyes = eL.clone().add(eR).multiplyScalar(0.5);
    const fwd = eyes.clone().sub(head); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    const side = new THREE.Vector3().crossVectors(up, fwd).normalize();
    const eyeH = eyes.clone().sub(head).dot(up), v = new THREE.Vector3();
    const heads = [], hair = []; this.model.traverse((o) => { if (!o.isSkinnedMesh || !o.visible) return; const n = [o.material].flat()[0]?.name || ''; if (/_head/.test(n)) heads.push(o); if (/_opacity/.test(n)) hair.push(o); });
    // shave: drop every hair triangle above the eyebrows
    for (const m of hair) {
      m.geometry = m.geometry.clone(); const g = m.geometry, idx = g.index; if (!idx) continue;
      const above = new Uint8Array(g.attributes.position.count);
      const bL = eL.clone().addScaledVector(up, 0.028), bR = eR.clone().addScaledVector(up, 0.028);
      for (let i = 0; i < above.length; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const keep = v.distanceTo(eL) < 0.045 || v.distanceTo(eR) < 0.045 || v.distanceTo(bL) < 0.045 || v.distanceTo(bR) < 0.045; above[i] = keep ? 0 : 1; }
      const a = idx.array; for (let t = 0; t < a.length; t += 3) if (above[a[t]] || above[a[t + 1]] || above[a[t + 2]]) a[t] = a[t + 1] = a[t + 2] = a[t];
      idx.needsUpdate = true;
    }
    // fit an ellipsoid cap to the scalp, and read the skin tone at the forehead
    let hmax = -1, smax = 0, fmin = 1, fmax = -1, best = 1e9, skinUV = null, skinMap = null;
    const brow = eyes.clone().addScaledVector(up, 0.035);
    // several places on the face to read the skin tone from (forehead, temples, cheeks): one point can fall on a highlight or a shadow
    const SAMP = [brow, eyes.clone().addScaledVector(up, 0.05), eyes.clone().addScaledVector(up, -0.035).addScaledVector(side, 0.035), eyes.clone().addScaledVector(up, -0.035).addScaledVector(side, -0.035), eyes.clone().addScaledVector(up, 0.03).addScaledVector(side, 0.04), eyes.clone().addScaledVector(up, 0.03).addScaledVector(side, -0.04)], sBest = SAMP.map(() => 1e9), sUV = SAMP.map(() => null);
    for (const m of heads) {
      const g = m.geometry, uv = g.attributes.uv;
      for (let i = 0; i < g.attributes.position.count; i++) {
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
        const db = v.distanceTo(brow); if (db < best && uv) { best = db; skinUV = [uv.getX(i), uv.getY(i)]; skinMap = [m.material].flat()[0].map; }
        if (uv) for (let s2 = 0; s2 < SAMP.length; s2++) { const dd = v.distanceTo(SAMP[s2]); if (dd < sBest[s2]) { sBest[s2] = dd; sUV[s2] = [uv.getX(i), uv.getY(i)]; } }
        const d = v.sub(head), h = d.dot(up); if (h < eyeH + 0.015) continue;
        hmax = Math.max(hmax, h); smax = Math.max(smax, Math.abs(d.dot(side))); const f = d.dot(fwd); fmin = Math.min(fmin, f); fmax = Math.max(fmax, f);
      }
    }
    if (hmax < 0) return;
    // the measured shape still carries the volume of the hair: a real skull is lower, narrower and shorter at the back,
    // so the crown comes down, the sides come in and the back moves forward (the forehead stays where it is)
    { const c0 = eyeH + 0.004, ipd = eL.distanceTo(eR) || 0.06, sc = ipd / 0.063;
      // a round skull: the dome as wide as the temples (no step where the cap meets the face), only a little taller than
      // it is wide (a taller dome came to a point seen from the front) and not much longer than wide (no egg at the back)
      smax = Math.min(smax * 0.98, 0.08 * sc);
      // the crown a little higher than before (a flat-topped cap read as a squashed head): a real skull rises about
      // 1.15x its half-width above the eye line, rounding over evenly
      hmax = c0 + Math.min((hmax - c0) * 0.9, 0.106 * sc, smax * 1.16);
      const rfh = Math.min((fmax - fmin) / 2 * 0.9, 0.09 * sc, smax * 1.22); fmin = fmax - 2 * rfh; }
    let skin = new THREE.Color(0xc89a7c);
    try { const img = skinMap?.image; if (img && skinUV) { const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0); const L = []; for (const u of [skinUV, ...sUV.filter((u, k) => u && sBest[k] < 0.02)]) { const px = x.getImageData(Math.max(0, Math.floor(u[0] * (img.width - 1)) - 3), Math.max(0, Math.floor((skinMap.flipY ? 1 - u[1] : u[1]) * (img.height - 1)) - 3), 7, 7).data; for (let k = 0; k < 49; k++) L.push([px[k * 4], px[k * 4 + 1], px[k * 4 + 2]]); }
          L.sort((a2, b2) => (a2[0] + a2[1] + a2[2]) - (b2[0] + b2[1] + b2[2])); const mid = L.slice(Math.floor(L.length * 0.25), Math.ceil(L.length * 0.75)); let r = 0, gg = 0, b = 0; for (const q2 of mid) { r += q2[0]; gg += q2[1]; b += q2[2]; } const n2 = mid.length || 1; skin = new THREE.Color(`rgb(${r / n2 | 0},${gg / n2 | 0},${b / n2 | 0})`); /* the middle half by brightness: no highlights, no shadows */ } } catch (e) { /* keep the default tone */ }
    // the hair painted into the head texture (back and sides of the head) is repainted in skin tone, triangle by triangle
    try { this._repaintScalp(heads, head, up, fwd, eyeH, (fmin + fmax) / 2, skin, side, smax); } catch (e) { console.warn('scalp repaint', e); }
    // the ponytail modelled into the head mesh (skinned to the head bone, hanging behind the neck) is cut away
    for (const m of heads) {
      const g = m.geometry, idx = g.index; if (!idx) continue; const si = g.attributes.skinIndex, sw = g.attributes.skinWeight;
      const tail = new Uint8Array(g.attributes.position.count);
      for (const i of new Set(idx.array)) {
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); { const d = v.clone().sub(head), h = d.dot(up) - eyeH, f = d.dot(fwd); if (h < -0.15 && f < -0.068) { tail[i] = 1; continue; } }
        let bw = 0, bb = 0; for (let j = 0; j < 4; j++) { const w = sw.getComponent(i, j); if (w > bw) { bw = w; bb = si.getComponent(i, j); } }
        if (m.skeleton.bones[bb] !== B.head) continue;
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const d = v.sub(head), h = d.dot(up) - eyeH, f = d.dot(fwd);
        if (h < -0.13 && f < -0.06) tail[i] = 1;
      }
      const a = idx.array.slice(); for (let t = 0; t < a.length; t += 3) if (tail[a[t]] && tail[a[t + 1]] && tail[a[t + 2]]) a[t] = a[t + 1] = a[t + 2] = a[t];   // only whole tail triangles: the edge stays closed (no hole at the nape)
      g.setIndex(new THREE.BufferAttribute(a, 1));
    }
    // the scalp cap's ellipsoid (the same numbers as below): the head under it is pressed just inside it, so nothing pokes through
    { const ch0 = eyeH + 0.004, rf0 = (fmax - fmin) / 2 * 1.06, RF = window.__capRf ?? 0.86, tilt = window.__capTilt ?? 0.22;
      this._capE = { c: head.clone().addScaledVector(up, ch0).addScaledVector(fwd, (fmin + fmax) / 2 + rf0 * (1 - RF) * 0.6), side: side.clone(), up: up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(fwd, Math.sin(tilt)), fw: fwd.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt)), rs: smax * 1.045, ry: (hmax - ch0) * 1.045 * (window.__capRy ?? 0.96), rf: rf0 * RF }; }
    try { this._smoothBackOfHead(heads, head, up, fwd, side, eyeH, (fmin + fmax) / 2, smax, (fmax - fmin) / 2, hmax); } catch (e) { console.warn('head smoothing', e); }
    try { this._plugHoles(heads, head, up, fwd, eyeH, (fmin + fmax) / 2, skin); } catch (e) { console.warn('plug', e); }
    this.skinMats = heads.map((m) => m.material); this.skinColor = skin.clone();
    const ch = eyeH + 0.004, cf = (fmin + fmax) / 2, rs = smax * 1.045, ry = (hmax - ch) * 1.045, rf = (fmax - fmin) / 2 * 1.06;
    // scalp texture: skin with fine pores; the tattoo (map) and its light (emissive map) share one drawing
    const TH = 2.25, K = 1.5 / TH;   // the cap spans 0..TH from the crown; K maps the old 0..1.5 layout onto it
    const W = 512, H = 256, cm = document.createElement('canvas'); cm.width = W; cm.height = H; const x = cm.getContext('2d');
    x.fillStyle = `#${skin.clone().multiplyScalar(0.93).getHexString()}`; x.fillRect(0, 0, W, H);
    for (let i = 0; i < 2600; i++) { x.fillStyle = `rgba(${Math.random() < 0.5 ? '0,0,0' : '255,255,255'},${Math.random() * 0.04})`; x.fillRect(Math.random() * W, Math.random() * H, 2, 2); }
    const g2 = x.createLinearGradient(0, 0, 0, H); g2.addColorStop(0, 'rgba(255,255,255,0.05)'); g2.addColorStop(1, 'rgba(0,0,0,0.08)'); x.fillStyle = g2; x.fillRect(0, 0, W, H);
    // the arrow is one broad band of even width over the whole head (on the round map a band of even width has to widen
    // towards the crown: half width in u = w / sin(angle from the crown)), ending in a clean arrowhead on the forehead
    const drawArrow = (ctx, col, glow) => {
      ctx.fillStyle = col; if (glow) { ctx.shadowColor = col; ctx.shadowBlur = 8; }
      const band = (u, th0, th1, w) => { const L = [], n = 40; for (let i = 0; i <= n; i++) { const th = th0 + (th1 - th0) * i / n, ww = typeof w === 'function' ? w(i / n) : w; L.push([Math.min(0.25, ww / Math.max(0.02, Math.sin(Math.min(th, Math.PI - 0.4))) / 6.283) * W, th / TH * H]); } ctx.beginPath(); L.forEach(([q, y], i) => ctx[i ? 'lineTo' : 'moveTo'](u * W - q, y)); for (const [q, y] of L.reverse()) ctx.lineTo(u * W + q, y); ctx.closePath(); ctx.fill(); };
      band(0.25, 0, 0.8, 0.125); band(0.75, 0, TH * 0.93, 0.125);   // over the crown, and down the back of the head to the nape
      band(0.25, 0.74, 1.28, (k) => 0.4 * (1 - k));   // the arrowhead
    };
    if (tattoo) { x.filter = 'blur(1.2px)'; drawArrow(x, 'rgba(40,78,132,0.86)'); x.filter = 'none'; }
    for (let i = 0; i < 900; i++) { const px = (Math.random() < 0.5 ? 0.25 : 0.75) * W + (Math.random() - 0.5) * 14, py = Math.random() * H * 0.9; x.fillStyle = `rgba(${Math.random() < 0.5 ? '20,30,50' : '255,230,210'},${Math.random() * 0.12})`; x.fillRect(px, py, 2, 2); }
    const ce = document.createElement('canvas'); ce.width = W; ce.height = H; const xe = ce.getContext('2d'); xe.fillStyle = '#000'; xe.fillRect(0, 0, W, H); if (tattoo) drawArrow(xe, '#ffffff', true);
    // a freshly shaved scalp: the faint blue-grey shadow of the hair roots, densest on the crown and the back, none at the forehead edge
    for (let i = 0; i < 9000; i++) { const py = Math.random() * H, fade = Math.min(1, py / (H * 0.12)) * (1 - THREE.MathUtils.smoothstep(py / H, 0.78, 0.98)); if (Math.random() > fade) continue; x.fillStyle = `rgba(58,52,58,${0.05 + Math.random() * 0.07})`; x.fillRect(Math.random() * W, py, 1, 1); }
    const tMap = new THREE.CanvasTexture(cm); tMap.colorSpace = THREE.SRGBColorSpace;
    // skin relief: pores and tiny bumps (a normal map from a noise height field) and a roughness that varies, so the
    // light breaks up over the scalp like on real skin instead of a smooth plastic shine
    { const NW = LITE ? 128 : 256, NH = NW / 2, hgt = new Float32Array(NW * NH);
      for (let k = 0; k < NW * NH * 0.18; k++) { const i = (Math.random() * NW * NH) | 0; hgt[i] -= 0.6 + Math.random() * 0.6; }   // pores
      for (let pass = 0; pass < 2; pass++) for (let y = 0; y < NH; y++) for (let xx = 0; xx < NW; xx++) { const i = y * NW + xx; hgt[i] = hgt[i] * 0.6 + (hgt[y * NW + (xx + 1) % NW] + hgt[y * NW + (xx + NW - 1) % NW] + hgt[Math.min(NH - 1, y + 1) * NW + xx] + hgt[Math.max(0, y - 1) * NW + xx]) * 0.1 + (Math.random() - 0.5) * 0.08; }
      const cn = document.createElement('canvas'); cn.width = NW; cn.height = NH; const xn = cn.getContext('2d'), D = xn.createImageData(NW, NH);
      const cr = document.createElement('canvas'); cr.width = NW; cr.height = NH; const xr = cr.getContext('2d'), R = xr.createImageData(NW, NH);
      for (let y = 0; y < NH; y++) for (let xx = 0; xx < NW; xx++) { const i = y * NW + xx, dx = hgt[y * NW + (xx + 1) % NW] - hgt[y * NW + (xx + NW - 1) % NW], dy = hgt[Math.min(NH - 1, y + 1) * NW + xx] - hgt[Math.max(0, y - 1) * NW + xx];
        const nx = -dx * 1.6, ny = -dy * 1.6, l = Math.hypot(nx, ny, 1); D.data[i * 4] = (nx / l * 0.5 + 0.5) * 255; D.data[i * 4 + 1] = (ny / l * 0.5 + 0.5) * 255; D.data[i * 4 + 2] = (1 / l * 0.5 + 0.5) * 255; D.data[i * 4 + 3] = 255;
        const r = 160 + hgt[i] * -60 + (Math.random() - 0.5) * 30; R.data[i * 4] = R.data[i * 4 + 1] = R.data[i * 4 + 2] = Math.max(90, Math.min(235, r)); R.data[i * 4 + 3] = 255; }
      xn.putImageData(D, 0, 0); xr.putImageData(R, 0, 0);
      this._capN = new THREE.CanvasTexture(cn); this._capR = new THREE.CanvasTexture(cr);
      for (const t of [this._capN, this._capR]) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(3, 3); } } const tE = new THREE.CanvasTexture(ce); tE.colorSpace = THREE.SRGBColorSpace;
    // the cap's lower edge fades into the real skin so no seam shows around the head
    const ca = document.createElement('canvas'); ca.width = 8; ca.height = 256; const xa = ca.getContext('2d'); const ga = xa.createLinearGradient(0, 0, 0, 256); ga.addColorStop(0, '#fff'); ga.addColorStop(0.9, "#fff"); ga.addColorStop(1, '#000'); xa.fillStyle = ga; xa.fillRect(0, 0, 8, 256);
    const tA = new THREE.CanvasTexture(ca);
    const mat = new THREE.MeshStandardMaterial({ alphaMap: tA, transparent: true, map: tMap, emissiveMap: tE, emissive: new THREE.Color(0.5, 1.7, 4), emissiveIntensity: 0, roughness: Math.max(0.62, [heads[0]?.material].flat()[0]?.roughness ?? 0.7), metalness: 0, normalMap: this._capN, normalScale: new THREE.Vector2(0.1, 0.1), roughnessMap: this._capR });
    // below the equator the cap only continues at the back, down over the skull to the nape
    const capG = new THREE.SphereGeometry(1, 48, 32, 0, Math.PI * 2, 0, TH), cp = capG.attributes.position, stretch = Math.max(1, 0.13 / ry);
    for (let i = 0; i < cp.count; i++) { const y = cp.getY(i); if (y >= 0) continue; const r = Math.hypot(cp.getX(i), cp.getZ(i)) || 1, back = THREE.MathUtils.smoothstep(-cp.getZ(i) / r, 0.05, 0.75); cp.setY(i, y * back * stretch); }
    // the cap is tilted forward with the skull, but below its equator the head itself curves in to the neck untilted: there the
    // tilt is undone step by step, so the back of the cap follows the round skull down to the nape (with the tilt it stood out
    // behind the head like a shelf and the back looked flat)
    { const t = window.__capTilt ?? 0.22, ryL = ry * (window.__capRy ?? 0.96), rfL = rf * (window.__capRf ?? 0.86), c = Math.cos(t), sn = Math.sin(t);
      for (let i = 0; i < cp.count; i++) { const y = cp.getY(i); if (y >= 0) continue; const z = cp.getZ(i), Y = y * ryL, Z = z * rfL, b = THREE.MathUtils.smoothstep(-y, 0, 0.45);
        cp.setY(i, THREE.MathUtils.lerp(y, (c * Y + sn * Z) / ryL, b)); cp.setZ(i, THREE.MathUtils.lerp(z, (-sn * Y + c * Z) / rfL, b)); } }
    // a real skull is widest above and behind the ears (a plain ellipsoid looked narrow, like a pillar, from behind): the sides
    // and the back swell there by a few per cent, and not at all at the temples and the forehead, where the cap meets the face
    { const W1 = window.__capW ?? 0.085, B1 = window.__capB ?? 0.05; for (let i = 0; i < cp.count; i++) { const X = cp.getX(i), Yv = cp.getY(i), Z = cp.getZ(i), r = Math.hypot(X, Z); if (r < 1e-5) continue;
        const back = THREE.MathUtils.smoothstep(-Z / r, -0.1, 0.6), bell = Yv > 0 ? Math.sqrt(Math.max(0, 1 - Math.pow(Math.abs(Yv - 0.3) / 0.75, 2))) : 0.917 * (1 - THREE.MathUtils.smoothstep(-Yv, 0.05, 0.75));
        cp.setX(i, X * (1 + W1 * back * bell)); if (Z < 0) cp.setZ(i, Z * (1 + B1 * back * bell)); } }
    // at the front the cap ends higher, on the forehead, and fades out there: no rim over the brows and eyes
    const cAl = new Float32Array(cp.count * 4).fill(1), HP = Math.PI / 2;
    for (let i = 0; i < cp.count; i++) {
      const y = cp.getY(i), r0 = Math.hypot(cp.getX(i), cp.getZ(i)) || 1, sd = THREE.MathUtils.smoothstep(cp.getZ(i) / r0, -0.62, -0.12);   // sd: the sides and the front (not the back)
      if (y < 0) { cAl[i * 4 + 3] = 1 - sd; continue; }   // no rim of the cap standing out over the ears
      const r = Math.hypot(cp.getX(i), cp.getZ(i)); if (r < 1e-5) continue;
      const fr = THREE.MathUtils.smoothstep(cp.getZ(i) / r, 0.15, 0.75), th = Math.atan2(r, y), th2 = th * (1 - 0.17 * fr), sk = 1 - 0.055 * fr * THREE.MathUtils.smoothstep(th / HP, 0.45, 1);   // ...and tucks in to the forehead (no ridge in profile)
      cp.setXYZ(i, cp.getX(i) / r * Math.sin(th2) * sk, Math.cos(th2) * sk, cp.getZ(i) / r * Math.sin(th2) * sk);
      cAl[i * 4 + 3] = (1 - fr * THREE.MathUtils.smoothstep(th / HP, 0.62, 1)) * (1 - sd * THREE.MathUtils.smoothstep(th / HP, 0.66, 0.97));   // a long, soft fade into the forehead: no line where the scalp meets the face
    }
    capG.setAttribute('color', new THREE.BufferAttribute(cAl, 4)); mat.vertexColors = true;
    capG.computeVertexNormals();
    const cap = new THREE.Mesh(capG, mat); cap.castShadow = true; cap.receiveShadow = true;
    // the skull's axis leans forward of the neck line (the neck is tilted, the crown sits above the ears): without this the
    // dome leaned back and the head looked like an egg in profile
    const tilt = window.__capTilt ?? 0.22, upT = up.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(fwd, Math.sin(tilt)), fwT = fwd.clone().multiplyScalar(Math.cos(tilt)).addScaledVector(up, -Math.sin(tilt));
    const M = new THREE.Matrix4().makeBasis(side.clone().multiplyScalar(rs), upT.multiplyScalar(ry * (window.__capRy ?? 0.96)), fwT.multiplyScalar(rf * (window.__capRf ?? 0.86)));
    this._capDbg = { rs, ry, rf, ch, cf, ipd: eL.distanceTo(eR) };
    M.setPosition(head.clone().addScaledVector(up, ch).addScaledVector(fwd, cf + rf * (1 - (window.__capRf ?? 0.86)) * 0.6));
    M.premultiply(new THREE.Matrix4().copy(B.head.matrixWorld).invert());
    M.decompose(cap.position, cap.quaternion, cap.scale);
    B.head.add(cap); this.cap = cap;
    // a skin-coloured back of the skull just inside the head: any gap the model had under its hair shows skin, not darkness
    { const ig = capG.clone(); ig.deleteAttribute('color'); const ip = ig.attributes.position; for (let i = 0; i < ip.count; i++) { if (ip.getY(i) < 0) ip.setY(i, ip.getY(i) * 0.97); const X = ip.getX(i), Z = ip.getZ(i), q = 1 - 0.1 * THREE.MathUtils.smoothstep(Z / (Math.hypot(X, Z) || 1), -0.75, -0.3); ip.setXYZ(i, X * q, ip.getY(i) * (0.5 + q / 2), Z * q); }   /* at the sides and the front it keeps well inside the head */ const im = new THREE.MeshStandardMaterial({ color: skin.clone().multiplyScalar(0.9), roughness: 0.75, metalness: 0 });
      const inner = new THREE.Mesh(ig, im); inner.position.copy(cap.position); inner.quaternion.copy(cap.quaternion); inner.scale.copy(cap.scale).multiplyScalar(0.955); inner.castShadow = false; B.head.add(inner); this.capInner = inner; }
  }
  // openings the model had in the back of the head (hidden under its hair): find their edges (edges used by one
  // triangle only, with the UV seams welded) and close each with a small patch of skin
  _plugHoles(heads, head, up, fwd, eyeH, fmid, skin) {
    const v = new THREE.Vector3(), pts = new Map(), edge = new Map(), q = (p) => `${Math.round(p.x * 4e3)},${Math.round(p.y * 4e3)},${Math.round(p.z * 4e3)}`;
    for (const m of heads) { const g = m.geometry, idx = g.index; if (!idx) continue; const a = idx.array, wk = new Array(g.attributes.position.count);
      const W = (i) => { if (wk[i] === undefined) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const k = q(v); wk[i] = k; if (!pts.has(k)) pts.set(k, v.clone()); } return wk[i]; };
      for (let t = 0; t < a.length; t += 3) { const A = a[t], Bv = a[t + 1], C = a[t + 2]; if (A === Bv && Bv === C) continue; const ks = [W(A), W(Bv), W(C)]; if (ks[0] === ks[1] || ks[1] === ks[2] || ks[0] === ks[2]) continue;
        for (let e = 0; e < 3; e++) { const k1 = ks[e], k2 = ks[(e + 1) % 3], ek = k1 < k2 ? k1 + '|' + k2 : k2 + '|' + k1; edge.set(ek, (edge.get(ek) || 0) + 1); } } }
    // boundary points at the back of the skull, between the ears' height and the crown
    const bp = []; for (const [ek, n] of edge) { if (n !== 1) continue; for (const k of ek.split('|')) { const p = pts.get(k), d = p.clone().sub(head), h = d.dot(up) - eyeH, f = d.dot(fwd); if (f < fmid - 0.03 && h > -0.17 && h < 0.08) bp.push(p); } }
    if (!bp.length) return;
    // group them into holes
    const groups = []; for (const p of bp) { let gr = groups.find((G) => G.c.distanceTo(p) < 0.03); if (!gr) groups.push(gr = { c: p.clone(), ps: [] }); gr.ps.push(p); gr.c.set(0, 0, 0); for (const x of gr.ps) gr.c.add(x); gr.c.divideScalar(gr.ps.length); }
    const B = this.bones, inv = new THREE.Matrix4().copy(B.head.matrixWorld).invert(), hs = B.head.getWorldScale(new THREE.Vector3()).x || 1;
    const mat = new THREE.MeshStandardMaterial({ color: skin.clone().multiplyScalar(0.92), roughness: 0.72, metalness: 0 });
    for (const G of groups) { if (G.ps.length < 3) continue; let r = 0; for (const p of G.ps) r = Math.max(r, p.distanceTo(G.c)); if (r > 0.035) continue;
      const toC = head.clone().addScaledVector(up, eyeH - 0.03).sub(G.c).normalize(), c = G.c.clone().addScaledVector(toC, r * 0.32);   // a thin lens just under the surface: it fills the gap, never bulges
      const plug = new THREE.Mesh(new THREE.SphereGeometry(1, 16, 10), mat); plug.position.copy(c.applyMatrix4(inv));
      const qw = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), toC), qb = B.head.getWorldQuaternion(new THREE.Quaternion()).invert(); plug.quaternion.copy(qb.multiply(qw));
      plug.scale.set(r * 1.35 / hs, r * 1.35 / hs, r * 0.4 / hs); B.head.add(plug); (this.plugs ||= []).push(plug); }
  }
  _repaintScalp(heads, head, up, fwd, eyeH, fmid, skin, side, smax) {
    const v = new THREE.Vector3(), done = new Map();
    // colour goes to skin, and the normal map (which carries the hair strands' relief) goes flat
    const slots = [['map', `#${skin.getHexString()}`], ['normalMap', 'rgb(128,128,255)']];
    for (const m of heads) {
      const mat = [m.material].flat()[0];
      if (!m.material.__cloned) { m.material = mat.clone(); m.material.__cloned = true; }
      const g = m.geometry, uv = g.attributes.uv, idx = g.index; if (!uv || !idx) continue;
      const scalp = new Uint8Array(g.attributes.position.count);
      for (let i = 0; i < scalp.length; i++) {
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const d = v.sub(head), h = d.dot(up), f = d.dot(fwd);
        // top of the head above the brows, and the back of the head down to the nape (but never the face)
        // ...and the sideburns in front of the ears
        const sd = Math.abs(d.dot(side));
        scalp[i] = (h > eyeH + 0.022) || (f < fmid + 0.012 && h > eyeH - 0.32) || (sd > smax * 0.78 && h > eyeH - 0.06 && f < fmid + 0.05) ? 1 : 0;
      }
      for (const [slot, fill] of slots) {
        const map = mat[slot], img = map?.image; if (!img) continue;
        let entry = done.get(map);
        if (!entry) {
          const c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
          const t = new THREE.CanvasTexture(c); t.colorSpace = map.colorSpace; t.flipY = map.flipY; t.wrapS = map.wrapS; t.wrapT = map.wrapT; t.anisotropy = map.anisotropy;
          entry = { c, x, tex: t }; done.set(map, entry);
        }
        const { c, x } = entry, W = c.width, H = c.height, a = idx.array, Y = (t) => (map.flipY ? 1 - t : t) * H;
        x.fillStyle = fill; x.strokeStyle = fill; x.lineWidth = 2;
        for (let t = 0; t < a.length; t += 3) {
          const i0 = a[t], i1 = a[t + 1], i2 = a[t + 2]; if (!(scalp[i0] && scalp[i1] && scalp[i2])) continue;
          x.beginPath(); x.moveTo(uv.getX(i0) * W, Y(uv.getY(i0))); x.lineTo(uv.getX(i1) * W, Y(uv.getY(i1))); x.lineTo(uv.getX(i2) * W, Y(uv.getY(i2))); x.closePath(); x.fill(); x.stroke();
        }
        m.material[slot] = entry.tex; entry.tex.needsUpdate = true; m.material.needsUpdate = true;
      }
    }
  }
  // clothes: the body texture is recoloured part by part (shirt / trousers / boots), keeping the fabric's own shading
  recolorOutfit({ shirt = 0xf2c040, pants = 0xf0c038, boots = 0x6e4428, sleeveless = false } = {}) {
    const skinC = this.skinColor ? this.skinColor.getHex() : 0xd9a27e;
    this.root.updateMatrixWorld(true);
    const lf = this.leg.L.c.getWorldPosition(new THREE.Vector3()), lc = this.leg.L.b.getWorldPosition(new THREE.Vector3());
    const bootTop = lf.y + (lc.y - lf.y) * 0.62, v = new THREE.Vector3(), si = new THREE.Vector4(), sw = new THREE.Vector4();
    this.model.traverse((m) => {
      if (!m.isSkinnedMesh || !m.visible) return; const mat = [m.material].flat()[0]; if (!/_body/.test(mat?.name || '') || !mat.map?.image) return;
      // the same clothes were painted before (soldiers all wear the same): use that picture, painting takes a long moment
      const T = sleeveless || this.fairHands ? null : this.H.tpl.get(this.body), pk = [mat.name, mat.map.image.width, shirt, pants, boots, skinC].join(), had = T && OWNER.get(mat.map) === T && T.painted.get(pk);
      if (had) { m.material = mat.clone(); m.material.map = had; m.material.needsUpdate = true; return; }
      const img = mat.map.image, W = img.width, H = img.height, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
      const g = m.geometry, uv = g.attributes.uv, idx = g.index; if (!uv || !idx) return;
      const bones = m.skeleton.bones, cls = new Uint8Array(g.attributes.position.count);
      for (let i = 0; i < cls.length; i++) {
        si.fromBufferAttribute(g.attributes.skinIndex, i); sw.fromBufferAttribute(g.attributes.skinWeight, i);
        let bi = si.x, bw = sw.x; if (sw.y > bw) { bi = si.y; bw = sw.y; } if (sw.z > bw) { bi = si.z; bw = sw.z; } if (sw.w > bw) { bi = si.w; }
        const n = bones[bi]?.name || ''; m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld);
        if (/Foot|Toe/.test(n) || (/Calf/.test(n) && v.y < bootTop)) cls[i] = 3;
        else if (/Pelvis|Thigh|Calf/.test(n) || (/^Bip01$/.test(n))) cls[i] = 2;
        else if (sleeveless && /UpperArm|Forearm/.test(n)) cls[i] = 5;   // a sleeveless top: bare arms
        else if (/Spine|Clavicle|UpperArm|Forearm/.test(n)) cls[i] = 1;   // long sleeves down to the wrists
        else if (/Neck/.test(n)) cls[i] = 4;   // neck: skin, but the dark collar of the shirt is recoloured
        else if (this.fairHands && /Hand|Finger/.test(n)) cls[i] = 6;   // a fair-skinned character: the hands in his own fair skin
      }
      // a mask per part, painted triangle by triangle in texture space
      const masks = [1, 2, 3, 4, 5, 6].map(() => { const k = document.createElement('canvas'); k.width = W; k.height = H; return k; }), Y = (t) => (mat.map.flipY ? 1 - t : t) * H, a = idx.array;
      for (let t = 0; t < a.length; t += 3) {
        const c0 = cls[a[t]], c1 = cls[a[t + 1]], c2 = cls[a[t + 2]], cc = (c0 === c1 || c0 === c2 ? c0 : c1 === c2 ? c1 : c0 && c1 && c2 ? c0 : 6) || 6;   // (6: hands and head, left as they are)
        const mx = masks[cc - 1].getContext('2d'); mx.fillStyle = '#fff'; mx.strokeStyle = '#fff'; mx.lineWidth = 2; mx.beginPath();
        mx.moveTo(uv.getX(a[t]) * W, Y(uv.getY(a[t]))); mx.lineTo(uv.getX(a[t + 1]) * W, Y(uv.getY(a[t + 1]))); mx.lineTo(uv.getX(a[t + 2]) * W, Y(uv.getY(a[t + 2]))); mx.closePath(); mx.fill(); mx.stroke();
      }
      const D = x.getImageData(0, 0, W, H), px = D.data, cols = [shirt, pants, boots, shirt].map((h) => new THREE.Color(h).convertSRGBToLinear()).concat([(() => { const c = new THREE.Color(skinC), l = c.r * 0.2126 + c.g * 0.7152 + c.b * 0.0722; return c.lerp(new THREE.Color(l, l, l), -0.06).multiplyScalar(1.1); })()]); cols[3] = cols[4].clone(); cols[5] = cols[4].clone();   // the neck: bare skin (the dark collar used to be painted in the shirt colour, so the head seemed to sit right on the shoulders)   // skin: converted once; the forehead sample is a touch darker and warmer than it renders on the arm, so the arms get a little more warmth and light to look the same as the head
      // the gaps between the painted parts (a hem, a seam) take the colour of the nearest part: a strip of the original
      // jeans used to show round the waist
      const MD = masks.map((mk) => mk.getContext('2d').getImageData(0, 0, W, H).data);
      { let gap = []; for (let i = 0; i < W * H; i++) { let on = false; for (const md of MD) if (md[i * 4] > 128) { on = true; break; } if (!on) gap.push(i); }
        for (let it = 0, N = Math.ceil(W / 28); it < N && gap.length; it++) { const left = [], add = []; for (const i of gap) { let f = -1; const X = i % W; for (const j of [X ? i - 1 : i, X < W - 1 ? i + 1 : i, i - W, i + W]) { if (j < 0 || j >= W * H) continue; for (let c2 = 0; c2 < MD.length; c2++) if (MD[c2][j * 4] > 128) { f = c2; break; } if (f >= 0) break; } if (f >= 0) add.push(i, f); else left.push(i); }
          if (!add.length) break; for (let k = 0; k < add.length; k += 2) MD[add[k + 1]][add[k] * 4] = 255; gap = left; } }
      MD.forEach((md, ci) => {
         let sum = 0, sum2 = 0, n = 0;
        const only = ci === 3 ? (i) => (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) / 255 < 0.2 : () => true;   // collar: only the dark fabric
        for (let i = 0; i < md.length; i += 4) if (md[i] > 128 && only(i)) { const L = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) / 255; sum += L; sum2 += L * L; n++; }
        if (!n) return; const mean = sum / n, sd = Math.max(0.025, Math.sqrt(Math.max(0, sum2 / n - mean * mean))), C = cols[ci], base = ci >= 3 ? 1 : ci === 2 ? 0.85 : 0.86, con = ci >= 3 ? 0.02 : 0.11;   // skin: almost no fabric folds
        for (let i = 0; i < md.length; i += 4) if (md[i] > 128 && only(i)) {
          const L = (px[i] * 0.299 + px[i + 1] * 0.587 + px[i + 2] * 0.114) / 255, s = Math.min(1.25, Math.max(0.35, base + (L - mean) / sd * con));
          px[i] = Math.min(255, Math.pow(C.r * s, 1 / 2.2) * 255); px[i + 1] = Math.min(255, Math.pow(C.g * s, 1 / 2.2) * 255); px[i + 2] = Math.min(255, Math.pow(C.b * s, 1 / 2.2) * 255);
        }
      });
      x.putImageData(D, 0, 0);
      // bare arms: the cloth wrinkles in the normal map go flat there
      let nTex = null;
      if (sleeveless && mat.normalMap?.image) { const ni = mat.normalMap.image, nc = document.createElement('canvas'); nc.width = ni.width; nc.height = ni.height; const nx = nc.getContext('2d'); nx.drawImage(ni, 0, 0); nx.globalCompositeOperation = 'source-over'; const tmp = document.createElement('canvas'); tmp.width = nc.width; tmp.height = nc.height; const tx = tmp.getContext('2d'); tx.drawImage(masks[4], 0, 0, nc.width, nc.height); tx.globalCompositeOperation = 'source-in'; tx.fillStyle = 'rgb(128,128,255)'; tx.fillRect(0, 0, nc.width, nc.height); nx.drawImage(tmp, 0, 0); nTex = new THREE.CanvasTexture(nc); nTex.flipY = mat.normalMap.flipY; nTex.colorSpace = mat.normalMap.colorSpace; }
      const t2 = new THREE.CanvasTexture(c); t2.colorSpace = mat.map.colorSpace; t2.flipY = mat.map.flipY; t2.anisotropy = 8; if (T && OWNER.get(mat.map) === T) { T.painted.set(pk, own(T, t2)); if (LITE) t2.userData.lite = true; }
      m.material = mat.clone(); m.material.map = t2; if (nTex) m.material.normalMap = nTex; m.material.needsUpdate = true;
    });
  }
  // a younger build: slightly larger head for the body (the whole body is scaled down by the height)
  // a sturdier build: wider and deeper, same height
  // fair skin (a pale northern face): the head texture is lightened toward a fair tone, keeping its own shading, and the
  // hands are painted in the same tone by recolorOutfit (call before makeBald / dress, so the scalp and neck match)
  fairSkin(target = 0xf2d6c4) {
    const T = new THREE.Color(target), tr = (target >> 16) & 255, tg = (target >> 8) & 255, tb = target & 255;   // the texture's own (sRGB) values
    this.model.traverse((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) { if (!/_head$/.test(m.name || '') || !m.map?.image || m.userData.fair) continue;
      try { const img = m.map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height), a = d.data; let r = 0, g = 0, b = 0, n = 0;
        // the skin's mean colour: warm mid-tone pixels (not hair, not the dark background)
        for (let i = 0; i < a.length; i += 16) { const R = a[i], G = a[i + 1], B = a[i + 2]; if (R > 70 && R > G && G > B && R - B > 20 && R < 250) { r += R; g += G; b += B; n++; } }
        if (!n) continue; const kr = Math.min(3, tr / (r / n)), kg = Math.min(3, tg / (g / n)), kb = Math.min(3, tb / (b / n));
        for (let i = 0; i < a.length; i += 4) { a[i] = Math.min(255, a[i] * kr); a[i + 1] = Math.min(255, a[i + 1] * kg); a[i + 2] = Math.min(255, a[i + 2] * kb); }
        x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = m.map.colorSpace; t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT; t.anisotropy = 8;
        const nm = m.clone(); nm.map = t; nm.userData.fair = 1; if (Array.isArray(o.material)) o.material = o.material.map((q) => q === m ? nm : q); else o.material = nm; } catch (e) { /* keep the tone */ } } });
    this.skinColor = T.clone(); this.fairHands = true;
  }
  // grey hair for the old: the hair cards' texture (and the eyebrows/beard drawn with it) washed to silver
  greyHair(k = 0.85) {
    this.model.traverse((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) { if (!/_opacity/.test(m.name || '') || !m.map?.image || m.userData.grey) continue;
      try { const img = m.map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height), a = d.data;
        for (let i = 0; i < a.length; i += 4) { const l = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255, gv = (0.42 + 0.36 * l) * 255; a[i] += (gv - a[i]) * k; a[i + 1] += (gv - a[i + 1]) * k; a[i + 2] += (gv * 1.02 - a[i + 2]) * k; }
        x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = m.map.colorSpace; t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT;
        const nm = m.clone(); nm.map = t; nm.userData.grey = 1; if (Array.isArray(o.material)) o.material = o.material.map((q) => q === m ? nm : q); else o.material = nm; } catch (e) { /* keep the colour */ } } });
  }
  // black hair: the hair cards' texture darkened to a deep, glossy black (the strands keep their light and shade)
  blackHair() {
    this.model.traverse((o) => { if (!o.isMesh) return; for (const m of [o.material].flat()) { if (!/_opacity/.test(m.name || '') || !m.map?.image || m.userData.black) continue;
      try { const img = m.map.image, c = document.createElement('canvas'); c.width = img.width; c.height = img.height; const x = c.getContext('2d'); x.drawImage(img, 0, 0);
        const d = x.getImageData(0, 0, c.width, c.height), a = d.data;
        for (let i = 0; i < a.length; i += 4) { const l = (a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11) / 255, gv = (0.035 + 0.13 * l) * 255; a[i] = gv; a[i + 1] = gv * 0.97; a[i + 2] = gv * 0.95; }
        x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = m.map.colorSpace; t.flipY = m.map.flipY; t.wrapS = m.map.wrapS; t.wrapT = m.map.wrapT;
        const nm = m.clone(); nm.map = t; nm.color?.set(0xffffff); nm.userData.black = 1; if (Array.isArray(o.material)) o.material = o.material.map((q) => q === m ? nm : q); else o.material = nm; } catch (e) { /* keep the colour */ } } });
  }
  broaden(k = 1.12) {
    this.root.scale.set(k, 1, k); this.root.updateMatrixWorld(true);
    // the head keeps its own shape: undo the widening on its two horizontal axes
    const h = this.bones.head; if (!h) return;
    const e = h.matrixWorld.elements, up = [0, 1, 2].map((i) => Math.abs(e[i * 4 + 1]) / Math.hypot(e[i * 4], e[i * 4 + 1], e[i * 4 + 2])), ui = up.indexOf(Math.max(...up));
    const sc = h.scale.toArray(); for (let i = 0; i < 3; i++) if (i !== ui) sc[i] /= k; h.scale.fromArray(sc); this.root.updateMatrixWorld(true);
  }
  // a short cape on the back only (shoulders to the small of the back), so it never gets in the way
  addHalfCape(scene, color = 0xe8962c) { this.cape = new Cape(color, 0.42, 0.56); this.cape.mesh.castShadow = false; scene.add(this.cape.mesh); }
  youthful(k = 1.07) { if (this.bones.head) { this.bones.head.scale.setScalar(k); this.root.updateMatrixWorld(true); } }
  // Avatar State on the face: the arrow blazes, the skin takes a cool blue light
  // the hair volume modelled into the back of the head (a bump behind the head) is pressed onto a round skull
  _smoothBackOfHead(heads, head, up, fwd, side, eyeH, fmid, rs, rf, hmax) {
    const v = new THREE.Vector3(), si = new THREE.Vector4(), sw = new THREE.Vector4(), S = new THREE.Matrix4(), A = new THREE.Matrix4(), T = new THREE.Matrix4(), e = new Float32Array(16);
    // a shell just inside the scalp cap (above eye level) and a round skull below it at the back
    const ch = eyeH + 0.004, ryUp = (hmax - ch) * 0.985, ryDown = 0.112, E = this._capE;
    for (const m of heads) {
      m.geometry = m.geometry.clone(); const g = m.geometry, P = g.attributes.position, N0 = g.attributes.normal?.array.slice(), mv = new Uint8Array(P.count); let moved = 0;
      for (let i = 0; i < P.count; i++) {
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const d = v.clone().sub(head), h = d.dot(up), f = d.dot(fwd), sd = d.dot(side);
        const top = h > eyeH + 0.022, temple = E && !top && h > eyeH + 0.01 && Math.abs(sd) > E.rs * 0.6;   // temple: the sideburn's bulge above the ear
        if (h < eyeH - 0.2 || (!top && !temple && f > fmid - 0.005)) continue;
        let target;
        if (E && h > ch) {   // above eye level: just inside the scalp cap itself
          const rel = v.clone().sub(E.c), K = 0.965, nx = rel.dot(E.side) / (E.rs * K), ny = rel.dot(E.up) / (E.ry * K), nz = rel.dot(E.fw) / (E.rf * K), q = nx * nx + ny * ny + nz * nz;
          if (q <= 1) continue; const k = K / Math.sqrt(q);
          target = E.c.clone().addScaledVector(E.side, nx * E.rs * k).addScaledVector(E.up, ny * E.ry * k).addScaledVector(E.fw, nz * E.rf * k);
        } else {
          const rfB = E ? E.rf * 0.97 : rf * 0.985, fmB = E ? E.c.clone().sub(head).dot(fwd) : fmid;
          const ry = h > ch ? ryUp : ryDown, nx = sd / (rs * 0.985), ny = (h - ch) / ry, nz = (f - fmB) / rfB, q = nx * nx + ny * ny + nz * nz;
          if (q <= 1) continue;
          const k = 1 / Math.sqrt(q); target = head.clone().addScaledVector(side, sd * k).addScaledVector(up, ch + (h - ch) * k).addScaledVector(fwd, fmB + (f - fmB) * k);
        }
        // fade the reshaping out towards its edges (behind the ears, down the neck) so no folds or spikes form there
        const SS = THREE.MathUtils.smoothstep, w = top || temple ? 1 : SS(fmid - 0.005 - f, 0, 0.045) * SS(h - (eyeH - 0.2), 0, 0.06); if (w < 0.999) target.lerp(v, 1 - w);
        // invert this vertex's skinning (world = W * Binv * sum(w * bone * boneInv) * B * p) to move it in bind space
        si.fromBufferAttribute(g.attributes.skinIndex, i); sw.fromBufferAttribute(g.attributes.skinWeight, i); e.fill(0);
        for (let j = 0; j < 4; j++) { const w = sw.getComponent(j); if (!w) continue; const b = si.getComponent(j); T.multiplyMatrices(m.skeleton.bones[b].matrixWorld, m.skeleton.boneInverses[b]); for (let q2 = 0; q2 < 16; q2++) e[q2] += T.elements[q2] * w; }
        S.fromArray(e); A.copy(m.matrixWorld).multiply(m.bindMatrixInverse).multiply(S).multiply(m.bindMatrix);
        target.applyMatrix4(A.invert()); P.setXYZ(i, target.x, target.y, target.z); moved++; mv[i] = 1;
      }
      if (moved) { P.needsUpdate = true; g.computeVertexNormals(); if (N0) { const N = g.attributes.normal.array; for (let i = 0; i < mv.length; i++) if (!mv[i]) { N[i * 3] = N0[i * 3]; N[i * 3 + 1] = N0[i * 3 + 1]; N[i * 3 + 2] = N0[i * 3 + 2]; } } }   // only the reshaped back of the head gets new normals: the face keeps its smooth modelled ones
      // smooth shading across the model's split vertices (UV seams): average the normals of vertices at the same place
      if (moved) { const N = g.attributes.normal, key = (k) => `${Math.round(P.getX(k) * 2e3)},${Math.round(P.getY(k) * 2e3)},${Math.round(P.getZ(k) * 2e3)}`, acc = new Map();
        for (let k = 0; k < P.count; k++) { const kk = key(k); let a = acc.get(kk); if (!a) acc.set(kk, a = [0, 0, 0]); a[0] += N.getX(k); a[1] += N.getY(k); a[2] += N.getZ(k); }
        for (let k = 0; k < P.count; k++) if (mv[k]) { const a = acc.get(key(k)), l = Math.hypot(a[0], a[1], a[2]) || 1; N.setXYZ(k, a[0] / l, a[1] / l, a[2] / l); } N.needsUpdate = true; }
    }
  }
  setTattooGlow(k) {
    if (this.cap) { this.cap.material.emissiveIntensity = k * 3.4; this.cap.material.emissive.setRGB(0.7, 1.9, 4); }
    for (const m of this.skinMats || []) { if (!m.userData.av) { m.userData.av = 1; m.emissive = new THREE.Color(0.18, 0.42, 1); } m.emissiveIntensity = k * 0.035; }
    if (this.cap) { this.cap.material.color.setRGB(1 - 0.42 * k, 1 - 0.24 * k, 1 - 0.04 * k); if (this.capInner) { const c = this.capInner.material; (c.userData.c0 ||= c.color.clone()); c.color.copy(c.userData.c0); c.color.r *= 1 - 0.42 * k; c.color.g *= 1 - 0.24 * k; c.color.b *= 1 - 0.04 * k; } }
    for (const m of this.skinMats || []) m.color.setRGB(1 - 0.42 * k, 1 - 0.24 * k, 1 - 0.04 * k);
    if (this.lidCaps && this.skinColor) for (const m of this.lidCaps) m.material.color.copy(this.skinColor).multiplyScalar(0.86).multiply(_lidTint.setRGB(1 - 0.42 * k, 1 - 0.24 * k, 1 - 0.04 * k));   // the lids take the same cool light as the face
  }
  // a high stand collar (red-orange outside, ochre lining) and three toggle buttons down the chest
  addCollar(outer = 0xc4532a, inner = 0xc99a3a) {
    const B = this.bones; if (!B.neck || !B.spine2) return; this.root.updateMatrixWorld(true);
    const k = this.height / 1.55, nk = B.neck.getWorldPosition(new THREE.Vector3()), hd = B.head.getWorldPosition(new THREE.Vector3());
    const up = hd.clone().sub(nk).normalize(), eL = (B.eyeL || B.head).getWorldPosition(new THREE.Vector3()), eR = (B.eyeR || B.head).getWorldPosition(new THREE.Vector3());
    const fwd = eL.add(eR).multiplyScalar(0.5).sub(hd); fwd.addScaledVector(up, -fwd.dot(up)).normalize(); const side = new THREE.Vector3().crossVectors(up, fwd).normalize();
    // the toggles follow the torso (chest bone to neck), each one set on the chest surface at its own height
    const sp = B.spine2.getWorldPosition(new THREE.Vector3()), tUp = nk.clone().sub(sp).normalize(), tF = fwd.clone().addScaledVector(tUp, -fwd.dot(tUp)).normalize();
    const ys = [0, 1, 2].map((t) => -0.07 * k - t * 0.042 * k), depth = ys.map(() => 0.06 * k), v = new THREE.Vector3();
    this.model.traverse((m) => { if (!m.isSkinnedMesh || !/_body/.test([m.material].flat()[0]?.name || '')) return; for (const i of new Set(m.geometry.index ? m.geometry.index.array : [])) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const d = v.sub(nk); if (Math.abs(d.dot(side)) > 0.02) continue; const h = d.dot(tUp); ys.forEach((y, t) => { if (Math.abs(h - y) < 0.014 * k) depth[t] = Math.max(depth[t], d.dot(tF)); }); } });
    const grp = new THREE.Group(), mo = new THREE.MeshStandardMaterial({ color: outer, roughness: 0.85, side: THREE.FrontSide }), mi = new THREE.MeshStandardMaterial({ color: inner, roughness: 0.8, side: THREE.BackSide });
    const geo = new THREE.CylinderGeometry(0.083 * k, 0.07 * k, 0.07 * k, 28, 1, true, 0.42, Math.PI * 2 - 0.84);
    const o = new THREE.Mesh(geo, mo), i2 = new THREE.Mesh(geo, mi); i2.scale.setScalar(0.97); o.castShadow = true; grp.add(o, i2);
    const rim = new THREE.Mesh(new THREE.TorusGeometry(0.083 * k, 0.005 * k, 6, 28, Math.PI * 2 - 0.84), new THREE.MeshStandardMaterial({ color: inner, roughness: 0.7 })); rim.rotation.x = Math.PI / 2; rim.rotation.z = Math.PI / 2 + 0.42; rim.position.y = 0.035 * k; grp.add(rim);
    const knotM = new THREE.MeshStandardMaterial({ color: 0xd4a246, roughness: 0.55, metalness: 0.2 }), loopM = new THREE.MeshStandardMaterial({ color: 0xc28a34, roughness: 0.7 });
    for (let t = 0; t < 3; t++) {
      const y = ys[t], bar = new THREE.Mesh(new THREE.CapsuleGeometry(0.006 * k, 0.036 * k, 3, 6), loopM); bar.rotation.z = Math.PI / 2; bar.position.set(0, y, depth[t] + 0.003); grp.add(bar);
      const knot = new THREE.Mesh(new THREE.SphereGeometry(0.009 * k, 10, 8), knotM); knot.position.set(0, y, depth[t] + 0.008); grp.add(knot);
    }
    grp.traverse((m) => { if (m.isMesh) m.castShadow = true; });
    // frame: X side, Y up, Z forward, at the base of the neck; then hung on the chest bone so it follows the body
    const side2 = new THREE.Vector3().crossVectors(tUp, tF).normalize(), M = new THREE.Matrix4().makeBasis(side2, tUp, tF); M.setPosition(nk.clone().addScaledVector(tUp, -0.012 * k));
    M.premultiply(new THREE.Matrix4().copy(B.spine2.matrixWorld).invert()); M.decompose(grp.position, grp.quaternion, grp.scale);
    // the toggles were placed relative to the neck; chestF is measured from the neck too, so they sit on the chest
    B.spine2.add(grp); this.collar = grp;
  }
  addTo(scene) { scene.add(this.root); if (this.cape) scene.add(this.cape.mesh); if (this.mantle) scene.add(this.mantle.mesh); }
  removeFrom(scene) { scene.remove(this.root); if (this.cape) scene.remove(this.cape.mesh); if (this.mantle) scene.remove(this.mantle.mesh); }
  // gone for good: free its GPU memory too (painted clothes, cloned heads, capes) — phones run out of memory otherwise.
  // (What other living characters share stays; the last one of his kind takes the shared things with him.)
  dispose() {
    if (this._gone) return; this._gone = true; const last = []; for (const t of this._tpls) if (--t.users <= 0) { t.users = 0; last.push(t); }
    this.root.removeFromParent(); this.cape?.mesh.removeFromParent(); this.mantle?.mesh.removeFromParent();
    const seen = new Set(), free = (o) => { if (!o || seen.has(o) || OWNER.has(o)) return; seen.add(o); o.dispose?.(); };
    for (const t of last) for (const r of t.res) r.dispose?.();
    const each = (o) => { if (o.isSprite) return; free(o.geometry); if (o.skeleton) free(o.skeleton);
      for (const m of o.material ? (Array.isArray(o.material) ? o.material : [o.material]) : []) { for (const k in m) { const t = m[k]; if (t && t.isTexture) free(t); } free(m); } };
    this.root.traverse(each); if (this.cape) this.cape.mesh.traverse(each); if (this.mantle) this.mantle.mesh.traverse(each);
  }
  set visible(v) { this.root.visible = v; if (this.cape) this.cape.mesh.visible = v; if (this.mantle) this.mantle.mesh.visible = v; }
  resetCloth() { this.cape?.reset(); this.mantle?.reset(); }
  get visible() { return this.root.visible; }
  // play a full-body clip on top of locomotion (talk, wave, sit, look...) or null to go back
  play(name, fade = 0.3) { if (this.override === name) return; this.prevOverride = this.override; this.override = name; this.overrideFade = fade; if (name && this.actions[name]) { this.actions[name].reset(); this.actions[name].play(); } }
  get headPos() { return this.bones.head.getWorldPosition(new THREE.Vector3()); }
  handPos(side = 'R', out = new THREE.Vector3()) { return this.arm[side].c.getWorldPosition(out); }
  // ---------- per-frame ----------
  update(dt, cam) {
    const A = this.actions, s = this.speed;
    // the head turns of the last frame (look-at, looking ahead under the glider) are undone first, so they never add up
    if (this._headQ && this.bones.head) this.bones.head.quaternion.copy(this._headQ);
    // locomotion weights by speed
    const nw = this.nat.walk, nr = this.nat.run, ns = this.nat.sprint;
    let w = { idle: 0, walk: 0, run: 0, sprint: 0 };
    if (s < 0.15) w.idle = 1;
    else if (s < nw) { const t = clamp((s - 0.15) / (nw * 0.6), 0, 1); w.idle = 1 - t; w.walk = t; }
    else if (s < nw * 1.9) w.walk = 1;   // a brisk walk is still a walk (quicker steps), not half a run
    else if (s < nr) { const t = clamp((s - nw * 1.9) / (nr - nw * 1.9), 0, 1); w.walk = 1 - t; w.run = t; }
    else { const t = clamp((s - nr) / (ns - nr), 0, 1); w.run = 1 - t; w.sprint = t; }
    if (!this.grounded && !this.swimK) { w = { idle: 0, walk: 0, run: 1, sprint: 0 }; }
    // phase sync: one shared step cycle, stride blended between the gaits
    const strideOf = (k) => this.nat[k] * A[k].getClip().duration;
    let stride = 0, sw = 0; for (const k of ['walk', 'run', 'sprint']) { stride += strideOf(k) * w[k]; sw += w[k]; }
    stride = sw > 0 ? stride / sw : strideOf('walk');
    if (this.grounded || this.swimK > 0.5) this.phase = (this.phase + dt * Math.max(s, this.swimK > 0.5 ? 0.9 : 0) / Math.max(0.3, stride)) % 1;
    else if (this.phaseFreeze == null) this.phaseFreeze = this.phase;
    if (this.grounded) this.phaseFreeze = null;
    const ph = this.grounded || this.swimK > 0.5 ? this.phase : (this.phaseFreeze ?? 0.3);
    // overrides (talk, sit...) fade over locomotion
    const ow = this.override ? 1 : 0; this.overrideW = damp(this.overrideW, ow, 1 / Math.max(0.05, this.overrideFade || 0.3) * 1.5, dt);
    for (const k of LOCO) {
      this.w[k] = damp(this.w[k] || 0, w[k], 10, dt);
      const a = A[k]; a.timeScale = 0; a.time = k === 'idle' ? (a.time + dt) % a.getClip().duration : ph * a.getClip().duration;
      a.setEffectiveWeight(this.w[k] * (1 - this.overrideW));
    }
    if (A.idle) A.idle.time = (this._idleT = ((this._idleT || 0) + dt) % A.idle.getClip().duration);
    if (this.override) this.shown = this.override;
    for (const k of Object.keys(A)) {
      if (LOCO.includes(k)) continue;
      const a = A[k]; a.timeScale = this.stillClip === k ? 0 : 1; a.setEffectiveWeight(this.shown === k ? this.overrideW : 0);   // (stillClip: a pose held still - sitting in the saddle)
    }
    // landing crouch
    if (A.crouch && !this.override) { A.crouch.timeScale = 1; A.crouch.setEffectiveWeight(clamp(this.landK + this.crouchK, 0, 1)); }
    this.mixer.update(dt);
    this.landK = Math.max(0, this.landK - dt * 3.5);
    this.root.updateMatrixWorld(true);
    this._bodyLayer(dt);
    this._poseLayer(dt);
    this._flinchLayer(dt);
    this._faceLayer(dt, cam);
    if (this.footIK && this.grounded && !this.swimK && this.ground && !(this.pose?.hold && this.pose.kind === 'lotus') && this.pose?.kind !== 'kick' && !this.noFootIK) this._footIK();
    if (this.mantle) { this.mantle.mesh.visible = this.visible; this._mantle(dt); }
    if (this.cape) { this.cape.mesh.visible = this.visible && this.swimK < 0.4; if (this.cape.mesh.visible) this._cape(dt); else this.cape.reset(); }
  }
  // a blow lands: the body is knocked back along the hit - the spine and neck bend away, the head snaps - in a quick
  // jolt (70 ms) that eases out (dir: the direction the blow travels, world space)
  flinch(dir, amt = 0.3, dur = 0.38) {
    if (!dir) return; const d = _FD.set(dir.x, 0, dir.z); if (d.lengthSq() < 1e-6) return; d.normalize();
    this._fl = { t: 0, a: Math.min(0.6, amt), dur, axis: new THREE.Vector3(0, 1, 0).cross(d).normalize(), tw: (Math.random() - 0.5) * 0.6 };
  }
  _flinchLayer(dt) {
    const F = this._fl; if (!F) return; F.t += dt;
    if (F.t > F.dur + 0.07) { this._fl = null; return; }
    const k = F.t < 0.07 ? F.t / 0.07 : 1 - (F.t - 0.07) / F.dur, e = k * k * (3 - 2 * k) * F.a, B = this.bones;
    for (const [b, w, tw] of [[B.spine, 0.42, 0], [B.spine2, 0.34, 0.5], [B.neck, 0.2, 0], [B.head, 0.32, 1]]) {
      if (!b?.parent) continue;
      b.parent.getWorldQuaternion(_FQ); _FQi.copy(_FQ).invert();
      _FR.setFromAxisAngle(F.axis, e * w); if (tw) _FR.multiply(_FT.setFromAxisAngle(_FU.set(0, 1, 0), F.tw * e * tw));   // and a little twist
      b.quaternion.premultiply(_FQi.multiply(_FR).multiply(_FQ));
    }
    B.spine?.updateMatrixWorld(true);
  }
  // whole-body tilts: swimming (horizontal), gliding (leaning forward), leaning into turns / sprint
  _bodyLayer(dt) {
    const m = this.model, sw = this.swimK, gl = this.glideK;
    m.rotation.order = 'YXZ';
    const fk = this.flyK || 0, fsp = Math.min(1, (this.flySpeed || 0) / 15);
    // flying: upright when hovering, stretched out flat like an arrow at speed (nose up a little when climbing)
    this.flyPitch = damp(this.flyPitch || 0, fk * (fsp * 1.42 - clamp((this.flyVy || 0) * 0.04, -0.15, 0.35)), 4, dt);
    // hanging under the glider: leaning forward a little; diving leans it further, climbing / slowing down lets it
    // swing back towards upright (a pendulum under the wing)
    const hk = this.hangK || 0, hs = this.hangSpeed || 0;
    this.hangPitch = damp(this.hangPitch || 0, hk * clamp(0.3 + (this.hangDive || 0) * 0.75 + (hs - 12) * 0.012, 0.08, 0.95), 3, dt);
    m.rotation.x = sw * 1.25 + gl * 0.55 + this.leanK + this.flyPitch + this.hangPitch + (this.bentK || 0) * 0.15;
    const fp = this.flyPitch || 0, hp = this.hangPitch;   // flying tilts the body about the hips; hanging about the shoulders (the hands stay up on the bar)
    m.position.y = sw * 0.9 + 0.95 * (1 - Math.cos(fp)) + 1.45 * (1 - Math.cos(hp)) - (this.pose?.kind === 'lift' ? Math.sin(Math.min(1, this.pose.k) * Math.PI) * 0.12 : 0);
    m.position.z = -sw * 0.2 - 0.95 * Math.sin(fp) - 1.45 * Math.sin(hp);
    m.rotation.z = this.turnLean || 0;
    if (sw || gl || this.leanK || this.flyPitch || this.hangPitch || this.bentK) this.root.updateMatrixWorld(true);
  }
  // feet pointed in line with the shins (toes trailing behind) instead of standing at a right angle - flat feet
  // hanging off straight legs made the whole body look folded in the air
  _pointFeet(w, belly) {
    if (w <= 0.01) return;
    for (const L of [this.leg.R, this.leg.L]) {
      const foot = L.c, toe = this._toe?.get(foot) ?? (this._toe ||= new Map()).set(foot, foot.children.find((c) => /Toe/i.test(c.name)) || null).get(foot);
      if (!toe || !foot.parent) continue;
      const fp = foot.getWorldPosition(_v1), cur = toe.getWorldPosition(_v2).sub(fp).normalize();
      const want = fp.clone().sub(L.b.getWorldPosition(_v3)).normalize().addScaledVector(belly, 0.25).normalize();   // along the shin, toes a touch towards the belly side
      _q1.setFromUnitVectors(cur, want); _q2.identity().slerp(_q1, w);
      foot.getWorldQuaternion(_qIK).premultiply(_q2);
      foot.parent.getWorldQuaternion(_saveQ[0]).invert(); foot.quaternion.copy(_saveQ[0].multiply(_qIK));
      foot.updateMatrixWorld(true);
    }
  }
  _legLen() {
    if (this._LL) return this._LL;
    const L = this.leg.R, a = L.a.getWorldPosition(new THREE.Vector3()), b = L.b.getWorldPosition(new THREE.Vector3()), c = L.c.getWorldPosition(new THREE.Vector3());
    const len = a.distanceTo(b) + b.distanceTo(c);
    return len > 0.3 ? (this._LL = len) : 0.85;
  }
  // the body's own axes: forward, right, up. They follow the whole body, not only its heading - a body lying tilted in
  // the water (or leaning in a seat) keeps its arms and legs placed along itself instead of being pulled toward the
  // world's "down", which folded the back. (Standing upright this is exactly the heading-only frame.)
  _frame() {
    const r0 = this.root;
    if (!this.bodyFrame || (Math.abs(r0.rotation.x) < 1e-4 && Math.abs(r0.rotation.z) < 1e-4)) {   // (only where a scene asks for it: the sea)
      const yaw = r0.rotation.y; return { f: _F.set(Math.sin(yaw), 0, Math.cos(yaw)), r: _R.set(-Math.cos(yaw), 0, Math.sin(yaw)), u: _U.set(0, 1, 0) }; }
    const q = r0.quaternion; return { f: _F.set(0, 0, 1).applyQuaternion(q), r: _R.set(-1, 0, 0).applyQuaternion(q), u: _U.set(0, 1, 0).applyQuaternion(q) };
  }
  // the shoulders turn about the spine (a punch comes from the hips); the shoulder points given are measured again
  _twist(an, sR, sL) {
    const b = this.bones.spine; if (!b?.parent || Math.abs(an) < 1e-3) return;
    b.parent.getWorldQuaternion(_FQ); _FQi.copy(_FQ).invert(); _FR.setFromAxisAngle(_FU.set(0, 1, 0), an); b.quaternion.premultiply(_FQi.multiply(_FR).multiply(_FQ)); b.updateMatrixWorld(true);
    if (this.bones.head?.parent) { const h = this.bones.head; h.parent.getWorldQuaternion(_FQ); _FQi.copy(_FQ).invert(); _FR.setFromAxisAngle(_FU.set(0, 1, 0), -an * 0.85); h.quaternion.premultiply(_FQi.multiply(_FR).multiply(_FQ)); h.updateMatrixWorld(true); }   // (the eyes stay on the enemy)
    this.arm.R.a.getWorldPosition(sR); this.arm.L.a.getWorldPosition(sL);
  }
  // a low fighting stance: the left foot ahead, the right behind, the knees bent
  _stance(w) {
    if (w < 0.02 || !this.grounded) return; const LL = this._legLen(), { f, r, u } = this._frame();
    const foot = this.root.position.y; this.model.position.y -= 0.085 * w; this.root.updateMatrixWorld(true); const hp = this.bones.hips.getWorldPosition(_PE), dy = Math.max(-LL * 0.97, foot + 0.09 - hp.y);
    reach(this.leg.L, _PT.copy(hp).addScaledVector(f, 0.26).addScaledVector(r, -0.12).addScaledVector(u, dy), _PG.copy(f), w); reach(this.leg.R, _PT.copy(hp).addScaledVector(f, -0.26).addScaledVector(r, 0.15).addScaledVector(u, dy), _PG.copy(f).addScaledVector(r, 0.4), w);
  }
  _poseLayer(dt) {
    const P = this.pose, { f, r, u } = this._frame();
    const sR = this.arm.R.a.getWorldPosition(_PA), sL = this.arm.L.a.getWorldPosition(_PB);
    const chest = _PC.copy(sR).add(sL).multiplyScalar(0.5);
    const T = (base, df, du, dr) => _PT.copy(base).addScaledVector(f, df).addScaledVector(u, du).addScaledVector(r, dr);
    const poleR = _PR.copy(r).multiplyScalar(0.6).addScaledVector(u, -1).addScaledVector(f, -0.3), poleL = _PL.copy(r).multiplyScalar(-0.6).addScaledVector(u, -1).addScaledVector(f, -0.3);
    // swimming: arms stroke in turns
    if (this.swimK > 0.3) {
      const ph = this.phase * Math.PI * 2, wv = this.swimK;
      const fw = this.model.rotation.x;   // body pitched: forward of the body is "down" now
      const fwd = _PD.copy(f).multiplyScalar(Math.cos(fw * 0.4)).addScaledVector(u, 0.1);
      reach(this.arm.R, T(sR, 0.45 * Math.cos(ph), -0.15 + 0.15 * Math.sin(ph), 0.05).addScaledVector(fwd, 0.15), poleR, wv);
      reach(this.arm.L, T(sL, 0.45 * Math.cos(ph + Math.PI), -0.15 + 0.15 * Math.sin(ph + Math.PI), -0.05).addScaledVector(fwd, 0.15), poleL, wv);
      return;
    }
    if (this.glideK > 0.3) {
      reach(this.arm.R, T(sR, 0.1, 0.05, 0.6), _PR.copy(u).addScaledVector(f, -0.5), this.glideK);
      reach(this.arm.L, T(sL, 0.1, 0.05, -0.6), _PL.copy(u).addScaledVector(f, -0.5), this.glideK);
    }
    // flying: the limbs follow the tilted body - at speed arms swept back along the sides and legs straight behind,
    // like an arrow; hovering, arms spread for balance and legs hanging loose
    if ((this.flyK || 0) > 0.3) {
      const k = this.flyK, fsp = Math.min(1, (this.flySpeed || 0) / 14), t = performance.now() * 0.002, p = this.flyPitch || 0;
      const bu = _PF.copy(u).multiplyScalar(Math.cos(p)).addScaledVector(f, Math.sin(p));          // the body's "up" (head direction)
      const bf = _PG.copy(f).multiplyScalar(Math.cos(p)).addScaledVector(u, -Math.sin(p));         // the belly side
      const hips = this.bones.hips.getWorldPosition(_PE);
      const arm = (sh, s1) => _PT.copy(sh).addScaledVector(bu, lerp(-0.22 + Math.sin(t + s1) * 0.04, -0.56, fsp)).addScaledVector(r, s1 * lerp(0.4, 0.17, fsp)).addScaledVector(bf, lerp(0.12, -0.06, fsp));
      // flying with purpose (speeding, taking off or coming in to land): the right arm reaches straight out ahead
      // of the head, fist leading the way, the left arm along the side
      // (only when flying forward - rising straight up the arms stay down at the sides)
      const lead = clamp((fsp - 0.2) * 2.2, 0, 1);
      const A = this.arm.R, armLen = A.a.getWorldPosition(_PK).distanceTo(A.b.getWorldPosition(_PM)) + _PM.distanceTo(A.c.getWorldPosition(_PK));
      const fist = _PH.copy(bu).addScaledVector(bf, 0.1).addScaledVector(r, -0.06).normalize().multiplyScalar(armLen * 1.04).add(sR);   // a straight arm, fully stretched out ahead
      const armR = arm(sR, 1).lerp(fist, lead), poleUp = _PI.copy(bf).multiplyScalar(-1).addScaledVector(r, 0.3).addScaledVector(bu, -0.2);
      reach(this.arm.R, armR, poleUp, k);
      const armL = arm(sL, -1), side = _PJ.copy(sL).addScaledVector(bu, -0.55).addScaledVector(r, -0.13).addScaledVector(bf, -0.02);
      reach(this.arm.L, armL.lerp(side, lead * 0.8), _PL.copy(r).multiplyScalar(-1).addScaledVector(bu, -0.4).addScaledVector(bf, -1), k);
      // legs measured from the rig (not fixed metres) so they stay straight and long whatever the hero's height -
      // fixed targets shorter than the leg made the knees buckle and the body look folded
      const LL = this._legLen(), legOut = LL * lerp(0.95, 0.99, fsp);
      const leg = (s1, ph) => _PT.copy(hips).addScaledVector(bu, -legOut).addScaledVector(r, s1 * 0.08).addScaledVector(bf, lerp(0.06, 0, fsp) + Math.sin(t * (1.3 + fsp * 2) + ph) * lerp(0.05, 0.025, fsp));
      reach(this.leg.R, leg(1, 0), bf, k * 0.95);
      reach(this.leg.L, leg(-1, 2), bf, k * 0.95);
      this._pointFeet(k * lerp(0.6, 1, fsp), bf);
      if (!P) return;
    }
    // hanging under the glider (the arms are on the bar - the glider sets them): the legs trail behind and below,
    // knees softly bent, loose in the wind; they swing back further in a dive and drop under you when slowing down
    if ((this.hangK || 0) > 0.05) {
      const k = this.hangK, p = this.model.rotation.x, t = performance.now() * 0.0018, hs = clamp((this.hangSpeed || 0) / 25, 0, 1);
      const bu = _PF.copy(u).multiplyScalar(Math.cos(p)).addScaledVector(f, Math.sin(p)), bf = _PG.copy(f).multiplyScalar(Math.cos(p)).addScaledVector(u, -Math.sin(p));
      const hips = this.bones.hips.getWorldPosition(_PE), lean = this.turnLean || 0;
      const LL = this._legLen();
      const leg = (s1, ph, back) => _PT.copy(hips).addScaledVector(bu, -LL * lerp(0.93, 0.97, hs)).addScaledVector(r, s1 * 0.1 + lean * 0.05).addScaledVector(bf, -back - 0.06 * hs + Math.sin(t * (1.2 + hs) + ph) * 0.04);
      reach(this.leg.R, leg(1, 0, 0.16), bf, k * 0.95);
      reach(this.leg.L, leg(-1, 2.1, 0.06), bf, k * 0.95);
      this._pointFeet(k * 0.75, bf);
      if (!P) return;
    }
    // held by Bloodbending: arms pulled out stiffly, legs dangling, small struggling twitches
    if ((this.bentK || 0) > 0.05) {
      const k = this.bentK, t = performance.now() * 0.006, hips = this.bones.hips.getWorldPosition(_PE);
      reach(this.arm.R, T(sR, 0.05 + Math.sin(t) * 0.05, -0.2, 0.55), poleR, k); reach(this.arm.L, T(sL, 0.05 + Math.sin(t + 2) * 0.05, -0.2, -0.55), poleL, k);
      reach(this.leg.R, _PT.copy(hips).addScaledVector(u, -0.85).addScaledVector(r, 0.12).addScaledVector(f, Math.sin(t * 1.3) * 0.12), _PG.copy(f), k);
      reach(this.leg.L, _PT.copy(hips).addScaledVector(u, -0.85).addScaledVector(r, -0.12).addScaledVector(f, Math.sin(t * 1.3 + 1.5) * 0.12), _PG.copy(f), k);
      return;
    }
    // jump / fall: legs tucked (IK), arms out for balance
    if (!this.grounded && !this.glideK && !((this.flyK || 0) > 0.3) && !((this.hangK || 0) > 0.05)) {
      const hips = this.bones.hips.getWorldPosition(_PE), up = this.vy > 0;
      const k = clamp(Math.abs(this.vy) / 6, 0.3, 1);
      const lr = _PF.copy(r);
      reach(this.leg.R, _PT.copy(hips).addScaledVector(lr, 0.12).addScaledVector(u, up ? -0.55 : -0.75).addScaledVector(f, up ? 0.28 : 0.12), _PG.copy(f), k);
      reach(this.leg.L, _PT.copy(hips).addScaledVector(lr, -0.12).addScaledVector(u, up ? -0.82 : -0.7).addScaledVector(f, up ? -0.18 : -0.05), _PG.copy(f), k);
      if (!P) { reach(this.arm.R, T(sR, 0.15, -0.25, 0.32), poleR, 0.7 * k); reach(this.arm.L, T(sL, -0.05, -0.25, -0.32), poleL, 0.7 * k); }
    }
    this.fingerCurl = 0; if (!P) return;
    P.k += dt / (P.dur || 0.5);
    const k = Math.min(1, P.k), out = P.hold ? 1 : Math.min(1, (1 - Math.max(0, P.k - 1) * 3));
    if (P.k > 1 && !P.hold && out <= 0) { this.pose = null; return; }
    const w = Math.min(1, P.k * 6) * Math.max(0, out);
    const aim = P.aim ? _PD.copy(P.aim) : _PD.copy(f).addScaledVector(u, 0.05);
    const ease = 1 - Math.pow(1 - k, 3);
    switch (P.kind) {
      case 'push': {     // both palms thrust forward (fire / air blast)
        const d = 0.18 + ease * 0.42;
        reach(this.arm.R, _PT.copy(chest).addScaledVector(aim, d).addScaledVector(r, 0.12).addScaledVector(u, -0.05), poleR, w);
        reach(this.arm.L, _PT.copy(chest).addScaledVector(aim, d).addScaledVector(r, -0.12).addScaledVector(u, -0.05), poleL, w);
        break;
      }
      case 'throw': {    // one-handed: draw back then whip forward (water / fireball / rock)
        const back = k < 0.35, kk = back ? k / 0.35 : (k - 0.35) / 0.65;
        const tgt = back ? T(sR, -0.25 * kk, 0.2 * kk, 0.15) : _PT.copy(sR).addScaledVector(aim, 0.25 + 0.4 * kk).addScaledVector(u, 0.12 - 0.15 * kk);
        reach(this.arm.R, tgt, poleR, w);
        reach(this.arm.L, T(sL, 0.3, -0.15, 0.1), poleL, w * 0.8);
        break;
      }
      case 'lift': {     // earth: palms up, raising from low to high
        const yy = -0.55 + ease * 0.95;
        reach(this.arm.R, T(chest, 0.42, yy, 0.22), poleR, w); reach(this.arm.L, T(chest, 0.42, yy, -0.22), poleL, w);
        break;
      }
      case 'slam': {     // earth wall / pillar: arms up then driven down
        const yy = k < 0.4 ? 0.1 + k * 1.2 : 0.58 - (k - 0.4) * 1.9;
        reach(this.arm.R, T(chest, 0.45, yy, 0.2), poleR, w); reach(this.arm.L, T(chest, 0.45, yy, -0.2), poleL, w);
        break;
      }
      case 'sweep': {    // water: both hands draw a circle in front of the body
        const a = k * Math.PI * 2 * (P.turns || 1);
        reach(this.arm.R, T(chest, 0.38 + Math.cos(a) * 0.08, -0.05 + Math.sin(a) * 0.22, 0.18 + Math.cos(a) * 0.12), poleR, w);
        reach(this.arm.L, T(chest, 0.38 + Math.cos(a + 1) * 0.08, -0.05 + Math.sin(a + 1) * 0.22, -0.18 - Math.cos(a) * 0.12), poleL, w);
        break;
      }
      case 'brace': {    // walking into a gale: one forearm up before the face, the other arm back for balance, buffeted
        const a = P.amt ?? 1, tb = performance.now() * 0.011, j = Math.sin(tb) * 0.04 + Math.sin(tb * 2.3) * 0.025;
        reach(this.arm.R, T(chest, 0.34 + j, 0.1 + j * 0.5, -0.1), _PR.copy(r).multiplyScalar(1.2).addScaledVector(u, -0.4).addScaledVector(f, 0.2), w * a); reach(this.arm.L, T(chest, -0.12 - j, -0.32, -0.38), poleL, w * a);
        break;
      }
      case 'shield': {   // forearms raised in front
        reach(this.arm.R, T(chest, 0.35, 0.2, 0.08), poleR, w); reach(this.arm.L, T(chest, 0.35, 0.2, -0.08), poleL, w);
        break;
      }
      case 'spread': {   // air strike: both hands drawn in to the chest, then flung forward and out wide to both sides
        const pull = k < 0.35, kk = pull ? k / 0.35 : (k - 0.35) / 0.65, e2 = 1 - Math.pow(1 - kk, 3);
        if (pull) { reach(this.arm.R, T(chest, 0.18, -0.05 - 0.1 * kk, 0.1), poleR, w); reach(this.arm.L, T(chest, 0.18, -0.05 - 0.1 * kk, -0.1), poleL, w); }
        else { reach(this.arm.R, T(chest, 0.18 + 0.32 * e2, -0.15 + 0.2 * e2, 0.1 + 0.42 * e2), poleR, w); reach(this.arm.L, T(chest, 0.18 + 0.32 * e2, -0.15 + 0.2 * e2, -0.1 - 0.42 * e2), poleL, w); }
        break;
      }
      case 'raise': {    // both arms high (summon / call)
        reach(this.arm.R, T(sR, 0.15, 0.55, 0.15), poleR, w); reach(this.arm.L, T(sL, 0.15, 0.55, -0.15), poleL, w);
        break;
      }
      case 'stomp': {    // earth: arms low and wide (pillar under the feet)
        reach(this.arm.R, T(sR, 0.15, -0.35, 0.35), poleR, w); reach(this.arm.L, T(sL, 0.15, -0.35, -0.35), poleL, w);
        break;
      }
      case 'channel': {  // hands held forward
        reach(this.arm.R, _PT.copy(chest).addScaledVector(aim, 0.45).addScaledVector(r, 0.15), poleR, w); reach(this.arm.L, _PT.copy(chest).addScaledVector(aim, 0.45).addScaledVector(r, -0.15), poleL, w);
        break;
      }
      case 'spear': {    // ice spear: the right hand goes up behind the head (the spear forms there), then a javelin throw
        const kk = k < 0.55 ? k / 0.55 : (k - 0.55) / 0.45;
        const tgt = k < 0.55 ? T(sR, -0.15 * kk, 0.35 + 0.15 * kk, 0.1) : _PT.copy(sR).addScaledVector(aim, 0.2 + 0.45 * kk).addScaledVector(u, 0.45 - 0.45 * kk);
        reach(this.arm.R, tgt, _PR.copy(r).addScaledVector(u, -0.3).addScaledVector(f, -0.6), w);
        reach(this.arm.L, _PT.copy(chest).addScaledVector(aim, 0.4).addScaledVector(r, -0.2).addScaledVector(u, -0.05), poleL, w * 0.9);
        break;
      }
      case 'claw': {     // bloodbending: both hands reach out, fingers curled, held tense
        const tremble = Math.sin(performance.now() * 0.03) * 0.012;
        reach(this.arm.R, _PT.copy(chest).addScaledVector(aim, 0.5).addScaledVector(r, 0.22).addScaledVector(u, 0.05 + tremble), poleR, w);
        reach(this.arm.L, _PT.copy(chest).addScaledVector(aim, 0.45).addScaledVector(r, -0.22).addScaledVector(u, -0.02 - tremble), poleL, w);
        break;
      }
      case 'pull': {     // magnetism: hands out wide then dragged in to the chest
        const kk = ease;
        reach(this.arm.R, T(chest, lerp(0.55, 0.22, kk), 0.0, lerp(0.35, 0.15, kk)), poleR, w); reach(this.arm.L, T(chest, lerp(0.55, 0.22, kk), 0.0, lerp(-0.35, -0.15, kk)), poleL, w);
        break;
      }
      case 'wall': {     // palms rise from the ground to above the head, spreading apart
        const yy = -0.6 + ease * 1.0, spread = 0.18 + ease * 0.22;
        reach(this.arm.R, T(chest, 0.4, yy, spread), poleR, w); reach(this.arm.L, T(chest, 0.4, yy, -spread), poleL, w);
        break;
      }
      case 'orb': {      // hands cup together compressing the air, then push it away
        const kk = k < 0.6 ? k / 0.6 : 1, push = k < 0.6 ? 0 : (k - 0.6) / 0.4, gap = 0.22 - kk * 0.12;
        reach(this.arm.R, _PT.copy(chest).addScaledVector(aim, 0.28 + push * 0.35).addScaledVector(r, gap), poleR, w); reach(this.arm.L, _PT.copy(chest).addScaledVector(aim, 0.28 + push * 0.35).addScaledVector(r, -gap), poleL, w);
        break;
      }
      case 'heal': {     // palms open, up, near the chest, gently circling
        const a = performance.now() * 0.004;
        reach(this.arm.R, T(chest, 0.32 + Math.sin(a) * 0.03, -0.12 + Math.cos(a) * 0.03, 0.2), poleR, w); reach(this.arm.L, T(chest, 0.32 + Math.sin(a + 1) * 0.03, -0.12 + Math.cos(a + 1) * 0.03, -0.2), poleL, w);
        break;
      }
      // ---- hand to hand: a low side-on stance with the fists up, punches driven from the hips, a high kick ----
      case 'guard': {
        const tb = performance.now() * 0.005 + (P.ph || 0), bob = Math.sin(tb) * 0.02, still = clamp(1 - this.speed / 1.2, 0, 1) * w;
        this._stance(still); this._twist(-0.45 * w, sR, sL);
        reach(this.arm.R, T(sR, 0.24, -0.12 + bob, -0.1), poleR, w * 0.9); reach(this.arm.L, T(sL, 0.42, 0.02 + bob, 0.12), poleL, w * 0.9); this.fingerCurl = w;
        break;
      }
      case 'punch': {
        const s1 = P.side || 1, wind = k < 0.28 ? k / 0.28 : 1, dr = k < 0.28 ? 0 : 1 - Math.pow(1 - Math.min(1, (k - 0.28) / 0.3), 3), back = clamp((k - 0.7) / 0.3, 0, 1), d = dr * (1 - back * 0.5);
        this._stance(clamp(1 - this.speed / 2.5, 0, 1) * w); this._twist(s1 * (-0.35 * wind * (1 - dr) + 0.6 * d) * w, sR, sL);
        const A1 = s1 > 0 ? this.arm.R : this.arm.L, A2 = s1 > 0 ? this.arm.L : this.arm.R, S1 = s1 > 0 ? sR : sL, S2 = s1 > 0 ? sL : sR;
        reach(A1, _PT.copy(S1).addScaledVector(aim, -0.06 + 0.66 * d).addScaledVector(u, -0.3 * (1 - d)).addScaledVector(r, s1 * 0.1 * (1 - d) - s1 * 0.1 * d), s1 > 0 ? poleR : poleL, w);
        reach(A2, T(S2, 0.12 - 0.08 * d, -0.3, -s1 * -0.02), s1 > 0 ? poleL : poleR, w * 0.9); this.fingerCurl = w;
        break;
      }
      case 'kick': {
        const s1 = P.side || 1, up = Math.sin(Math.PI * clamp((k - 0.12) / 0.75, 0, 1)), a = up * 1.75, LL = this._legLen(), hips = this.bones.hips;
        this.model.rotation.x -= 0.3 * up * w; this.root.updateMatrixWorld(true);
        const hp = hips.getWorldPosition(_PE), L1 = s1 > 0 ? this.leg.R : this.leg.L;
        reach(L1, _PT.copy(hp).addScaledVector(f, Math.sin(a) * LL * 0.97).addScaledVector(u, -Math.cos(a) * LL * 0.97).addScaledVector(r, s1 * 0.08), _PG.copy(f).addScaledVector(u, 0.5), w);
        this.arm.R.a.getWorldPosition(sR); this.arm.L.a.getWorldPosition(sL);
        reach(this.arm.R, T(sR, 0.12 - 0.2 * up, -0.22, 0.18 + 0.18 * up), poleR, w); reach(this.arm.L, T(sL, 0.25, -0.15, -0.1 - 0.15 * up), poleL, w); this.fingerCurl = w;
        break;
      }
      case 'gather': {   // the power rising: the arms open slowly, low at the sides, palms forward, the chest lifted to it
        const a = P.amt ?? 1, tb = performance.now() * 0.02, j = Math.sin(tb) * 0.008 * a;
        reach(this.arm.R, T(sR, 0.06 + 0.12 * a, -0.5 + 0.16 * a + j, 0.12 + 0.28 * a), poleR, w); reach(this.arm.L, T(sL, 0.06 + 0.12 * a, -0.5 + 0.16 * a - j, -0.12 - 0.28 * a), poleL, w); this.fingerCurl = 0.25;
        break;
      }
      case 'fists': {    // the salute before the storm inside: right fist pressed into the left palm before the chest
        reach(this.arm.R, T(chest, 0.3 * ease + 0.06, -0.06, 0.03), poleR, w);
        reach(this.arm.L, T(chest, 0.32 * ease + 0.07, -0.04, -0.05), poleL, w);
        break;
      }
      case 'lotus': {    // seated meditation (floating): legs crossed, knees wide, the backs of the hands resting on the knees
        const hips = this.bones.hips.getWorldPosition(_PE), LL = this._legLen();
        // a true lotus: the thighs open flat to the sides, the knees wide and low, the shins crossed in front, each foot
        // drawn in over the other leg near hip height (not kneeling)
        reach(this.leg.R, _PT.copy(hips).addScaledVector(u, -LL * 0.1).addScaledVector(r, -0.12).addScaledVector(f, LL * 0.3), _PF.copy(r).addScaledVector(f, 0.35).addScaledVector(u, -0.3), w);
        reach(this.leg.L, _PT.copy(hips).addScaledVector(u, -LL * 0.16).addScaledVector(r, 0.12).addScaledVector(f, LL * 0.34), _PG.copy(r).multiplyScalar(-1).addScaledVector(f, 0.35).addScaledVector(u, -0.3), w);
        // pose.fist (0..1): the open hands close into fists and are drawn in tight before the belly, trembling with power
        const fk = this.pose.fist || 0, tr = 0;   // (held perfectly still: no trembling)
        this.fingerCurl = fk;
        // ...and as they close, the two fists come together before the chest and press knuckle to knuckle
        const fe = fk * fk * (3 - 2 * fk), gap = 0.05;   // wrist to the middle: close enough that the two fists really press together (knuckle to knuckle, no air between them)
        reach(this.arm.R, _PT.copy(hips).addScaledVector(u, -0.1 + 0.46 * fe + tr).addScaledVector(r, 0.34 - (0.34 - gap) * fe).addScaledVector(f, 0.36 - 0.04 * fe), poleR, w);
        reach(this.arm.L, _PT.copy(hips).addScaledVector(u, -0.1 + 0.46 * fe - tr).addScaledVector(r, -0.34 + (0.34 - gap) * fe).addScaledVector(f, 0.36 - 0.04 * fe), poleL, w);
        break;
      }
      case 'strike': {   // lightning from the sky: the right arm thrust up, then brought down to point
        const up = k < 0.5;
        reach(this.arm.R, up ? T(sR, 0.05, 0.6, 0.05) : _PT.copy(sR).addScaledVector(aim, 0.6), poleR, w);
        reach(this.arm.L, T(sL, 0.2, -0.25, -0.25), poleL, w * 0.8);
        break;
      }
      case 'rod': {      // a fishing rod held in both hands, low over the side of the boat; P.lift (0..1) jerks it up (a bite)
        const L = P.lift || 0;
        reach(this.arm.R, _PT.copy(chest).addScaledVector(aim, 0.34 - 0.1 * L).addScaledVector(r, 0.08).addScaledVector(u, -0.2 + 0.32 * L), poleR, w);
        reach(this.arm.L, _PT.copy(chest).addScaledVector(aim, 0.18 - 0.08 * L).addScaledVector(r, -0.02).addScaledVector(u, -0.26 + 0.22 * L), poleL, w);
        break;
      }
      case 'point': {
        reach(this.arm.R, _PT.copy(sR).addScaledVector(aim, 0.6), poleR, w);
        break;
      }
      // ---- the fall into the sea ----
      case 'fallSea': {  // thrown through the air: arms flung out and grabbing at nothing, legs bicycling, the body loose
        const t = performance.now() * 0.001, hips = this.bones.hips.getWorldPosition(_PE), LL = this._legLen(), a = P.panic ?? 1;
        reach(this.arm.R, T(sR, 0.12 + Math.sin(t * 5.1) * 0.12 * a, 0.28 + Math.sin(t * 3.7) * 0.2 * a, 0.42), poleR, w);
        reach(this.arm.L, T(sL, 0.08 + Math.sin(t * 4.6 + 1.3) * 0.12 * a, 0.22 + Math.sin(t * 3.3 + 2) * 0.2 * a, -0.42), poleL, w);
        reach(this.leg.R, _PT.copy(hips).addScaledVector(u, -LL * (0.78 + Math.sin(t * 6) * 0.1 * a)).addScaledVector(r, 0.14).addScaledVector(f, 0.16 + Math.cos(t * 6) * 0.18 * a), _PG.copy(f), w);
        reach(this.leg.L, _PT.copy(hips).addScaledVector(u, -LL * (0.78 + Math.sin(t * 6 + Math.PI) * 0.1 * a)).addScaledVector(r, -0.14).addScaledVector(f, 0.16 + Math.cos(t * 6 + Math.PI) * 0.18 * a), _PG.copy(f), w);
        break;
      }
      case 'tread': {    // fighting to stay up: the arms beat down on the water in turns and reach for the air, the legs kick
        const t = performance.now() * 0.001, sp = 5.2 * (P.speed ?? 1), hips = this.bones.hips.getWorldPosition(_PE), LL = this._legLen(), tire = P.tire ?? 0;
        const stroke = (ph, side) => { const c = Math.cos(t * sp + ph), sn = Math.sin(t * sp + ph); const reachUp = Math.max(0, sn) * (0.55 - 0.35 * tire); return T(side > 0 ? sR : sL, 0.22 + c * 0.16, -0.08 + reachUp + Math.min(0, sn) * 0.12, side * (0.38 + c * 0.1)); };
        reach(this.arm.R, stroke(0, 1), _PR.copy(r).multiplyScalar(0.5).addScaledVector(u, -0.6).addScaledVector(f, -0.5), w);
        reach(this.arm.L, stroke(Math.PI * 0.85, -1), _PL.copy(r).multiplyScalar(-0.5).addScaledVector(u, -0.6).addScaledVector(f, -0.5), w);
        const kick = (ph, side) => _PT.copy(hips).addScaledVector(u, -LL * (0.86 + Math.sin(t * sp * 1.3 + ph) * 0.07)).addScaledVector(r, side * 0.13).addScaledVector(f, 0.05 + Math.cos(t * sp * 1.3 + ph) * 0.2);
        reach(this.leg.R, kick(0, 1), _PG.copy(f), w); reach(this.leg.L, kick(Math.PI, -1), _PG.copy(f), w);
        this.fingerCurl = 0.25;
        break;
      }
      case 'drown': {    // the strength gone: sinking slowly, the arms floating loose, legs hanging and swaying with the current
        const t = performance.now() * 0.001, hips = this.bones.hips.getWorldPosition(_PE), LL = this._legLen(), cur = P.current ?? 0.5;
        // the arms simply float, loose and a little forward of the body, below the shoulders - no reaching, no fighting
        reach(this.arm.R, T(sR, 0.16 + Math.sin(t * 0.5) * 0.04 * cur, -0.2 + Math.sin(t * 0.6) * 0.04 * cur, 0.24 + Math.sin(t * 0.45 + 1) * 0.04 * cur), poleR, w);
        reach(this.arm.L, T(sL, 0.13 + Math.sin(t * 0.55 + 2) * 0.04 * cur, -0.24 + Math.sin(t * 0.5 + 1) * 0.04 * cur, -0.22 - Math.sin(t * 0.4) * 0.04 * cur), poleL, w);
        reach(this.leg.R, _PT.copy(hips).addScaledVector(u, -LL * 0.9).addScaledVector(r, 0.1).addScaledVector(f, -0.06 + Math.sin(t * 0.7) * 0.1 * cur), _PG.copy(f), w);
        reach(this.leg.L, _PT.copy(hips).addScaledVector(u, -LL * 0.86).addScaledVector(r, -0.1).addScaledVector(f, 0.08 + Math.sin(t * 0.7 + 1.7) * 0.1 * cur), _PG.copy(f), w);
        this.fingerCurl = 0.1;
        break;
      }
    }
  }
  _faceLayer(dt, cam) {
    const B = this.bones;
    if (B.head) (this._headQ ||= new THREE.Quaternion()).copy(B.head.quaternion);   // the animated head, before the turns below
    // head / eyes towards the look target (limited)
    if (B.head && B.neck) {
      const want = this.lookTarget ? 1 : 0; this.lookK = damp(this.lookK, want, 4, dt);
      if (this.lookK > 0.01 && this.lookTarget) {
        const hp = B.head.getWorldPosition(_v4), to = _v1.copy(this.lookTarget).sub(hp); const { f } = this._frame();
        const yawTo = Math.atan2(to.x, to.z) - this.root.rotation.y; let yd = Math.atan2(Math.sin(yawTo), Math.cos(yawTo));
        yd = clamp(yd, -1.1, 1.1); const pitch = clamp(Math.atan2(to.y, Math.hypot(to.x, to.z)), -0.5, 0.5);
        _q1.setFromEuler(_eul.set(-pitch * this.lookK * 0.8, yd * this.lookK * 0.78, 0, 'YXZ'));
        B.head.getWorldQuaternion(_q2); _q2.premultiply(_q1);
        B.head.parent.getWorldQuaternion(_q1); _q1.invert(); B.head.quaternion.copy(_q1.multiply(_q2));
        B.neck.updateMatrixWorld(true);
      }
    }
    // hanging under the glider with the body leaning forward: the head comes up to look ahead where you fly
    if (B.head && (this.hangPitch || 0) > 0.01) {
      const yaw = this.root.rotation.y; _q1.setFromAxisAngle(_v1.set(Math.cos(yaw), 0, -Math.sin(yaw)), -this.hangPitch * 0.75);
      B.head.getWorldQuaternion(_q2); _q2.premultiply(_q1);
      B.head.parent.getWorldQuaternion(_q1); _q1.invert(); B.head.quaternion.copy(_q1.multiply(_q2)); B.head.updateMatrixWorld(true);
    }
    // blinking
    this.blinkT -= dt; if (this.blinkT < 0) { this.blinkT = 2 + Math.random() * 4; this.blinkK = 1; }
    this.blinkK = Math.max(0, this.blinkK - dt * 9);
    const bk = Math.max(Math.sin(Math.min(1, this.blinkK) * Math.PI), this.eyesClosed || 0, this.avatarLids ? 1 : 0);   // (the Avatar State: lids held over the eyes)
    if (this.catch) { const vis = bk < 0.35 && this.root.visible; for (const c of this.catch) c.visible = vis; }
    if (this.lidCaps) { const on = (this.eyesClosed || 0) > 0.5 || !!this.avatarLids; if (on && !this._lidCol) { this._lidCol = 1; const sk = this.skinColor || this._lidSkin(); if (sk) for (const m of this.lidCaps) m.material.color.copy(sk).multiplyScalar(0.94); } for (const m of this.lidCaps) m.visible = on; }   // eyesClosed: held shut (entering the Avatar State)
    // the lids: the upper one comes down ~1.1 cm, the lower one up ~0.3 cm (scaled with the face) - measured once in the
    // lid bone's own parent space, so it shuts properly whatever the head is doing
    if (!this._lid) { this._lid = new Map(); const eL = B.eyeL?.getWorldPosition(new THREE.Vector3()), eR = B.eyeR?.getWorldPosition(new THREE.Vector3());
      const fk = eL && eR ? THREE.MathUtils.clamp(eL.distanceTo(eR) / 0.06, 0.75, 1.3) : 1;
      for (const [list, amt] of [[B.blink, -0.011], [B.blinkB, 0.003]]) for (const lb of list) if (lb?.parent) {
        lb.parent.updateMatrixWorld(true); const m3 = new THREE.Matrix3().setFromMatrix4(new THREE.Matrix4().copy(lb.parent.matrixWorld).invert());
        this._lid.set(lb, new THREE.Vector3(0, amt * fk, 0).applyMatrix3(m3)); } }
    for (const lb of [...B.blink, ...B.blinkB]) if (lb) { const R = this.faceRest.get(lb); lb.position.copy(R.p); const d = this._lid.get(lb); if (d) lb.position.addScaledVector(d, bk); }
    // fists: every finger joint bends in (the thumb less), over whatever the animation does
    const fc = this.fingerCurl || 0;
    if (fc > 0.01 || this._fcOn) { this._fcOn = fc > 0.01;
      for (const F of this.fingers) { F.b.quaternion.copy(F.q0); if (fc > 0.01) F.b.quaternion.multiply(_q1.setFromAxisAngle(_AXZ, (F.thumb ? 0.55 : 1.45) * fc * FCURL)); } }
    // speaking: jaw and lower lip move with a syllable rhythm (or with the voice's word boundaries)
    const target = this.speaking && this.lipAmp != null ? Math.min(1, this.lipAmp * 1.15) : this.speaking ? (0.35 + 0.65 * Math.abs(Math.sin(performance.now() * 0.018 + Math.sin(performance.now() * 0.007) * 2))) * (this.wordPulse > 0 ? 1 : 0.6) : 0;
    this.wordPulse = Math.max(0, (this.wordPulse || 0) - dt);
    this.mouth = damp(this.mouth, target, 18, dt);
    if (B.jaw) { const R = this.faceRest.get(B.jaw); B.jaw.quaternion.copy(R.q).multiply(_q1.setFromAxisAngle(_AXZ, this.mouth * 0.22)); }
    if (B.lipB) { const R = this.faceRest.get(B.lipB); B.lipB.position.copy(R.p); B.lipB.position.x += this.mouth * 0.25; }
    for (const b of B.corners) if (b) { const R = this.faceRest.get(b); b.position.copy(R.p); b.position.y += (this.smile || 0) * 0.3; }
    for (const b of B.brows) if (b) { const R = this.faceRest.get(b); b.position.copy(R.p); b.position.y += (this.browUp || 0) * 0.35 - (this.browDown || 0) * 0.3; }   // browDown: a hard, angry frown
  }
  // feet on uneven ground: lower the hips to the lower foot, then plant each foot with IK
  _footIK() {
    const G = this.ground; if (!G) return;
    const fr = this.leg.R.c.getWorldPosition(_v1), fl = this.leg.L.c.getWorldPosition(_v2), base = this.root.position.y;
    const hr = G(fr.x, fr.z) - base, hl = G(fl.x, fl.z) - base;
    const drop = Math.min(0, Math.min(hr, hl)); if (Math.abs(hr) < 0.02 && Math.abs(hl) < 0.02) return;
    if (drop < -0.005) { this.model.position.y += Math.max(drop, -0.35); this.root.updateMatrixWorld(true); }
    const { f } = this._frame();
    for (const [side, h] of [['R', hr], ['L', hl]]) {
      const c = this.leg[side].c.getWorldPosition(_v3);
      const want = base + h + (c.y - base - this.model.position.y) ; // keep the clip's foot lift
      if (Math.abs(want - c.y) > 0.01) reach(this.leg[side], _v4.set(c.x, Math.max(want, base + h + 0.08), c.z), f, 1);
    }
  }
  _mantle(dt) {
    const B = this.bones, nk = B.neck.getWorldPosition(_CC), hd = B.head.getWorldPosition(_CE), sp = B.spine2.getWorldPosition(_CF);
    const up = _CA.copy(hd).sub(nk).normalize(), down = _CB.copy(up).negate();
    const eL = (B.eyeL || B.head).getWorldPosition(new THREE.Vector3()), eR = (B.eyeR || B.head).getWorldPosition(new THREE.Vector3());
    const fwd = eL.add(eR).multiplyScalar(0.5).sub(hd); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    const side = new THREE.Vector3().crossVectors(up, fwd).normalize(), C = this.mantle.cols, k = this.height / 1.55;
    const base = nk.clone().addScaledVector(down, 0.03 * k).addScaledVector(fwd, -0.005);
    const ring = []; for (let i = 0; i < C; i++) { const a = (i / C) * Math.PI * 2; ring.push(base.clone().addScaledVector(fwd, Math.cos(a) * 0.09 * k).addScaledVector(side, Math.sin(a) * 0.1 * k)); }
    const sR = this.arm.R.a.getWorldPosition(new THREE.Vector3()), sL = this.arm.L.a.getWorldPosition(new THREE.Vector3()), eRb = this.arm.R.b.getWorldPosition(new THREE.Vector3()), eLb = this.arm.L.b.getWorldPosition(new THREE.Vector3()), hips = B.hips.getWorldPosition(new THREE.Vector3());
    const body = [
      { a: nk.clone().addScaledVector(down, 0.07 * k), b: hips.clone().addScaledVector(up, 0.1 * k), r: 0.175 * k },
      { a: sp.clone().addScaledVector(fwd, 0.05 * k), b: hips.clone().addScaledVector(fwd, 0.04 * k).addScaledVector(up, 0.12 * k), r: 0.15 * k },
      { a: nk.clone().addScaledVector(down, 0.02 * k), b: sR.clone().addScaledVector(side, -0.03 * k), r: 0.1 * k }, { a: nk.clone().addScaledVector(down, 0.02 * k), b: sL.clone().addScaledVector(side, 0.03 * k), r: 0.1 * k },
      { a: sR, b: eRb, r: 0.09 * k }, { a: sL, b: eLb, r: 0.09 * k },
    ];
    const wind = _CI.copy(this.windV).addScaledVector(this.vel || _ZERO, -2.6);
    this.mantle.step(dt, ring, down, body, wind);
  }
  _cape(dt) {
    const B = this.bones, cl = B.clavL || this.arm.L.a, cr = B.clavR || this.arm.R.a;
    const L = this.arm.L.a.getWorldPosition(_CA), R = this.arm.R.a.getWorldPosition(_CB);
    const nk = B.neck.getWorldPosition(_CC);
    // a little inwards from the shoulder joints, at collar height
    L.lerp(nk, 0.25).y += 0.04; R.lerp(nk, 0.25).y += 0.04;
    const { f } = this._frame();
    const back = _CD.copy(f).negate();
    if (this.swimK > 0.3) back.set(0, 1, 0);
    const spineTop = B.spine2.getWorldPosition(_CE).addScaledVector(f, -0.02), hips = B.hips.getWorldPosition(_CF);
    const kr = this.leg.R.b.getWorldPosition(_CG), kl = this.leg.L.b.getWorldPosition(_CH);
    const body = [
      { a: spineTop, b: hips, r: 0.2 },
      { a: hips.clone().addScaledVector(this._frame().r, 0.1), b: kr, r: 0.13 },
      { a: hips.clone().addScaledVector(this._frame().r, -0.1), b: kl, r: 0.13 },
    ];
    body.ground = this.root.position.y;
    // relative wind = world wind - own velocity
    const wind = _CI.copy(this.windV).addScaledVector(this.vel || _ZERO, -2.4);
    this.cape.step(dt, L, R, back, _U, body, wind);
    // if a sudden turn left the cloth in front of the chest, let it fall again behind the back
    { const p = this.cape.p, C = this.cape.cols, j = (this.cape.rows - 1) * C + (C >> 1), k = j * 3; const hp = B.hips.getWorldPosition(_CF); if ((p[k] - hp.x) * f.x + (p[k + 2] - hp.z) * f.z > 0.12) this.cape.reset(); }
  }
}
const _F = new THREE.Vector3(), _R = new THREE.Vector3(), _U = new THREE.Vector3(0, 1, 0), _ZERO = new THREE.Vector3(), _AXZ = new THREE.Vector3(0, 0, 1), _eul = new THREE.Euler();
const FCURL = 1;
const _lidTint = new THREE.Color();
let LASH_GEO = null, LASH_MAT = null;
let CATCH_MAT = null;   // the direction a finger joint bends to close the hand
const _PA = new THREE.Vector3(), _PB = new THREE.Vector3(), _PC = new THREE.Vector3(), _PD = new THREE.Vector3(), _PE = new THREE.Vector3(), _PF = new THREE.Vector3(), _PG = new THREE.Vector3(), _PT = new THREE.Vector3(), _PR = new THREE.Vector3(), _PL = new THREE.Vector3(), _PH = new THREE.Vector3(), _PI = new THREE.Vector3(), _PJ = new THREE.Vector3(), _PK = new THREE.Vector3(), _PM = new THREE.Vector3();
const _CA = new THREE.Vector3(), _CB = new THREE.Vector3(), _CC = new THREE.Vector3(), _CD = new THREE.Vector3(), _CE = new THREE.Vector3(), _CF = new THREE.Vector3(), _CG = new THREE.Vector3(), _CH = new THREE.Vector3(), _CI = new THREE.Vector3();
