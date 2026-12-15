// The hero's glider: a carved wooden staff with two folding fabric wings and a small tail, carried folded across the
// back and drawn into the hands to fly on the wind.
//  - On the back it follows the spine bone every frame (it moves with the body and every animation, like real gear).
//  - Drawing: the right hand reaches over the shoulder, takes the staff, brings it round to the front and the wings
//    snap open (ribs swing out on their hinges, the cloth fills). Stowing is the same backwards.
//  - Open, it is held in both hands (two-bone IK on the staff grips): carried in front on the ground, lying under the
//    body in flight. The cloth billows and flutters with speed (in the vertex shader).
// The flight model, the combat moves and the button live in the player (player.js); this file is the object itself.
import * as THREE from 'three';
import { mergeParts } from '../core/mergeparts.js';
import { reach } from './humans.js';
import { clamp, damp, lerp } from '../core/util.js';

const L = 1.62;                    // staff length (m)
const TOP = 1.52, ROOT = 0.74;     // the wings hinge on the staff between these heights
const HANDLE = 1.0, HDROP = 0.1, HW = 0.2;   // the hand bar: where on the staff, how far below it, half its width
const BACK_K = 0.7;                // folded on the back it is carried smaller (strapped tight), so it hides less of the view
const NU = 9, NV = 6;              // cloth grid per wing (root -> tip, leading -> trailing edge)
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _q2 = new THREE.Quaternion(), _m = new THREE.Matrix4(), _s = new THREE.Vector3();
const smooth = (t) => t * t * (3 - 2 * t);

function woodTexture() {
  const c = document.createElement('canvas'); c.width = 64; c.height = 512; const x = c.getContext('2d');
  x.fillStyle = '#7b4d2a'; x.fillRect(0, 0, 64, 512);
  for (let i = 0; i < 70; i++) { x.strokeStyle = `rgba(${Math.random() < 0.5 ? '40,22,10' : '160,110,70'},${0.1 + Math.random() * 0.2})`; x.lineWidth = 1 + Math.random() * 2; const px = Math.random() * 64; x.beginPath(); x.moveTo(px, 0); for (let y = 0; y <= 512; y += 32) x.lineTo(px + Math.sin(y * 0.02 + i) * 3, y); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; return t;
}
// the sail cloth: woven cream canvas, a saffron band along the leading edge and the tip, darker stitched seams along
// the ribs and a small emblem of three wind curls
function clothTexture() {
  const W = 512, H = 256, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#e8d9b8'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < W; i += 3) { x.fillStyle = `rgba(120,90,50,${0.03 + Math.random() * 0.04})`; x.fillRect(i, 0, 1, H); }
  for (let j = 0; j < H; j += 3) { x.fillStyle = `rgba(120,90,50,${0.03 + Math.random() * 0.04})`; x.fillRect(0, j, W, 1); }
  // u (x) runs root -> tip, v (y) leading -> trailing
  const g = x.createLinearGradient(0, 0, 0, H * 0.3); g.addColorStop(0, '#d9822b'); g.addColorStop(0.75, '#d9822b'); g.addColorStop(1, 'rgba(217,130,43,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H * 0.3);
  const g2 = x.createLinearGradient(W * 0.82, 0, W, 0); g2.addColorStop(0, 'rgba(178,58,30,0)'); g2.addColorStop(0.35, '#b23a1e'); g2.addColorStop(1, '#8f2a14'); x.fillStyle = g2; x.fillRect(W * 0.82, 0, W * 0.18, H);
  x.strokeStyle = 'rgba(90,55,25,0.55)'; x.lineWidth = 2; x.setLineDash([5, 4]);
  for (const v of [0.02, 0.98]) { x.beginPath(); x.moveTo(0, v * H); x.lineTo(W, v * H); x.stroke(); }
  x.beginPath(); x.moveTo(0, H * 0.5); x.lineTo(W, H * 0.5); x.stroke(); x.setLineDash([]);
  x.strokeStyle = 'rgba(150,50,25,0.85)'; x.lineWidth = 7; x.lineCap = 'round';
  for (let k = 0; k < 3; k++) { const cx = W * 0.42 + k * 46, cy = H * 0.58 - k * 10; x.beginPath(); x.arc(cx, cy, 20 - k * 3, Math.PI * 0.9, Math.PI * 2.3); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return t;
}

export class Glider {
  constructor(game, player) {
    this.game = game; this.player = player; this.char = player.char;
    this.state = 'back'; this.t = 0; this.held = 0; this.wing = 0; this.quick = false; this.flutter = 0.1;
    this.U = { uTime: { value: 0 }, uFlutter: { value: 0.1 } };
    const root = this.root = new THREE.Group(); root.name = 'glider';
    // ---- staff: wood with leather grips and brass end caps ----
    const wood = new THREE.MeshStandardMaterial({ map: woodTexture(), color: 0xffffff, roughness: 0.55, metalness: 0 });
    const brass = new THREE.MeshStandardMaterial({ color: 0xc9a24a, roughness: 0.32, metalness: 0.85 });
    const leather = new THREE.MeshStandardMaterial({ color: 0x4a2e1c, roughness: 0.8 });
    const ribMat0 = new THREE.MeshStandardMaterial({ color: 0x5e3a1f, roughness: 0.6 });
    const staff = new THREE.Mesh(new THREE.CylinderGeometry(0.017, 0.021, L, 10, 1), wood); staff.position.y = L / 2; root.add(staff);
    for (const [y, h] of [[0.3, 0.16], [0.62, 0.12]]) { const w = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, h, 10), leather); w.position.y = y; root.add(w); }
    for (const y of [0.012, L - 0.012]) { const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.026, 0.022, 0.05, 10), brass); cap.position.y = y; root.add(cap); }
    for (const y of [ROOT, TOP]) { const hinge = new THREE.Mesh(new THREE.TorusGeometry(0.026, 0.009, 6, 12), brass); hinge.position.y = y; hinge.rotation.x = Math.PI / 2; root.add(hinge); }
    // ---- the hand bar: a crossbar hanging just under the staff at the centre of lift, with two leather grips.
    // Gliding, the hero hangs from it by both hands. It folds flat against the staff with the wings. ----
    const bar = this.bar = new THREE.Group(); bar.position.set(0, HANDLE, 0); root.add(bar);
    const strut = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, HDROP, 6), wood); strut.rotation.x = Math.PI / 2; strut.position.z = -HDROP / 2; bar.add(strut);
    const cross = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, HW * 2 + 0.12, 8), wood); cross.rotation.z = Math.PI / 2; cross.position.z = -HDROP; bar.add(cross);
    for (const s of [1, -1]) {
      const w = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 0.11, 8), leather); w.rotation.z = Math.PI / 2; w.position.set(s * HW, 0, -HDROP); bar.add(w);
      const cap = new THREE.Mesh(new THREE.SphereGeometry(0.019, 8, 6), brass); cap.position.set(s * (HW + 0.065), 0, -HDROP); bar.add(cap);
      const brace = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 5), ribMat0); bar.add(brace);
      const a = new THREE.Vector3(0, 0.12 * s, 0), b = new THREE.Vector3(s * HW * 0.7, 0, -HDROP); this._seg(brace, a, b, 0.006);
    }
    // ---- wings: cloth panels on hinged ribs ----
    const clothMat = this.clothMat = new THREE.MeshStandardMaterial({ map: clothTexture(), roughness: 0.85, side: THREE.DoubleSide });
    clothMat.onBeforeCompile = (sh) => {
      sh.uniforms.uTime = this.U.uTime; sh.uniforms.uFlutter = this.U.uFlutter;
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime; uniform float uFlutter;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>
          float fl = sin(uv.x * 9.0 - uTime * 17.0 + uv.y * 3.0) * 0.6 + sin(uv.x * 23.0 - uTime * 29.0) * 0.4;
          transformed += normal * fl * uFlutter * 0.03 * uv.x * uv.y;`);   // the trailing edge and the tip shiver in the wind
    };
    const ribMat = new THREE.MeshStandardMaterial({ color: 0x5e3a1f, roughness: 0.6 });
    this.panels = [];
    const mkPanel = (side, tail) => {
      const g = new THREE.BufferGeometry(), n = NU * NV, pos = new Float32Array(n * 3), uv = new Float32Array(n * 2), idx = [];
      for (let i = 0; i < NU; i++) for (let j = 0; j < NV; j++) { uv[(i * NV + j) * 2] = i / (NU - 1); uv[(i * NV + j) * 2 + 1] = j / (NV - 1); }
      for (let i = 0; i < NU - 1; i++) for (let j = 0; j < NV - 1; j++) { const a = i * NV + j, b = a + NV, c = a + 1, d = b + 1; idx.push(a, b, c, c, b, d); }
      g.setAttribute('position', new THREE.BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.setIndex(idx);
      const m = new THREE.Mesh(g, clothMat); m.castShadow = true; m.frustumCulled = false; root.add(m);
      const ribs = [0, 1, 2].map((k) => { const r = new THREE.Mesh(new THREE.CylinderGeometry(1, 1, 1, 6), k === 0 ? wood : ribMat); r.castShadow = true; root.add(r); return r; });
      const P = { side, tail, m, g, ribs }; this.panels.push(P); return P;
    };
    mkPanel(1, false); mkPanel(-1, false); mkPanel(1, true); mkPanel(-1, true);
    root.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.frustumCulled = false; } });
    mergeParts(root, (o) => o.material === clothMat || o.geometry.parameters?.radiusTop === 1);   // (the cloth and the ribs are reshaped as it opens)
    game.scene.add(root);
    this._fold(0); this.lastWing = -1;
  }
  get isOpen() { return this.state === 'open'; }
  get isStaff() { return this.state === 'staff'; }
  get inHand() { return this.state === 'staff' || this.state === 'open' || this.state === 'unfold' || this.state === 'fold'; }   // a weapon in the hands (folded staff or open)
  get busy() { return this.state === 'draw' || this.state === 'stow' || this.state === 'unfold' || this.state === 'fold'; }
  // landed from a glide: let go of the hand bar and fold the wings back into a staff (stays in the hands)
  foldToStaff() { if (this.state !== 'open') return; this.state = 'fold'; this.t = 0; this.wing0 = this.wing; this.game.audio.play('gliderClose', this.player.pos); }
  // press the button: 1st press draws it as a folded staff (a fighting stick, no flying), the 2nd spreads the wings
  // (now it flies), the 3rd folds it and puts it away. quick = in a fight / in the air: twice as fast.
  // full = draw and open in one go (from air-flight straight onto the glider)
  toggle(quick = false, full = false) {
    if (this.busy) return false;
    this.quick = quick; this.t = 0;
    if (this.state === 'back') { this.state = 'draw'; this.full = full; this.game.audio.play('gliderDraw', this.player.pos); return true; }
    if (this.state === 'staff') { this.state = 'unfold'; return true; }
    if (this.state === 'open') { this.state = 'stow'; this.wing0 = this.wing; this.game.audio.play('gliderClose', this.player.pos); return true; }
    return false;
  }
  forceStow() { this.state = 'back'; this.held = 0; this.wing = 0; this.t = 0; this.full = false; this._snapped = false; this.want = null; }
  // go straight to a mode: 'back' (folded away on the back), 'staff' (in the hands, folded: a fighting stick) or
  // 'open' (wings spread: flying). Asked while it is still moving, it goes there as soon as the move ends.
  get mode() { return this.state === 'draw' ? (this.full ? 'open' : 'staff') : this.state === 'unfold' ? 'open' : this.state === 'fold' ? 'staff' : this.state === 'stow' ? 'back' : this.state; }
  setMode(m, quick = false) {
    if (this.busy) { this.want = m === this.mode ? null : m; this.wantQuick = quick; return true; }
    this.want = null; const cur = this.state;
    if (m === cur) return false;
    this.quick = quick; this.t = 0; this.wing0 = this.wing;
    if (m === 'back') { this.state = 'stow'; this.game.audio.play('gliderClose', this.player.pos); }
    else if (cur === 'back') { this.state = 'draw'; this.full = m === 'open'; this.game.audio.play('gliderDraw', this.player.pos); }
    else if (m === 'open') this.state = 'unfold';
    else { this.state = 'fold'; this.game.audio.play('gliderClose', this.player.pos); }
    return true;
  }
  // ---- the wings at fold amount f (0 folded along the staff, 1 spread) ----
  _fold(f) {
    for (const P of this.panels) {
      const s = P.side, tail = P.tail;
      const T = tail ? _a.set(0, 0.36, 0) : _a.set(0, TOP, 0), B = tail ? _b.set(0, 0.06, 0) : _b.set(0, ROOT, 0);
      // the wingtip swings on an arc about the top hinge, from lying along the staff to spread out wide
      const open = tail ? new THREE.Vector2(0.34 * s, -0.3) : new THREE.Vector2(1.04 * s, -0.42), shut = tail ? new THREE.Vector2(0.02 * s, -0.26) : new THREE.Vector2(0.04 * s, -0.74);
      const a0 = Math.atan2(shut.y, shut.x), a1 = Math.atan2(open.y, open.x); let da = a1 - a0; if (da > Math.PI) da -= Math.PI * 2; if (da < -Math.PI) da += Math.PI * 2;
      const ang = a0 + da * f, len = lerp(shut.length(), open.length(), f);
      const W = _c.set(T.x + Math.cos(ang) * len, T.y + Math.sin(ang) * len, 0.02 * (1 - f));
      const pos = P.g.attributes.position.array;
      for (let i = 0; i < NU; i++) {
        const u = i / (NU - 1);
        for (let j = 0; j < NV; j++) {
          const v = j / (NV - 1), k = (i * NV + j) * 3;
          const lead = _d.copy(T).lerp(W, u), trail = _s.copy(B).lerp(W, u);
          trail.y += Math.sin(Math.PI * u) * 0.1 * f * (tail ? 0.4 : 1);       // a scalloped (curved-in) trailing edge
          const p = lead.lerp(trail, v);
          p.z += Math.sin(Math.PI * u) * Math.sin(Math.PI * v) * 0.075 * f * (tail ? 0.4 : 1);   // the cloth fills with air
          p.z += (1 - f) * 0.018 * (i % 2 ? 1 : -1) * Math.sin(Math.PI * v);   // folded: pleats
          pos[k] = p.x; pos[k + 1] = p.y; pos[k + 2] = p.z;
        }
      }
      P.g.attributes.position.needsUpdate = true; P.g.computeVertexNormals(); P.g.computeBoundingSphere();
      // ribs: leading edge, trailing edge, and a batten through the middle of the cloth
      const mid = _s.copy(B).lerp(W, 0.5); mid.y += 0.05 * f;
      this._seg(P.ribs[0], T, W, tail ? 0.006 : 0.011); this._seg(P.ribs[1], B, W, tail ? 0.005 : 0.008); this._seg(P.ribs[2], T, mid, 0.006);
    }
  }
  _seg(m, a, b, r) { const dir = new THREE.Vector3().subVectors(b, a), len = Math.max(1e-4, dir.length()); m.position.copy(a).addScaledVector(dir, 0.5); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.divideScalar(len)); m.scale.set(r, len, r); }
  // the body's frame from its bones (follows any pose, lean, pitch or roll)
  _body() {
    const B = this.char.bones, A = this.char.arm;
    const sR = A.R.a.getWorldPosition(new THREE.Vector3()), sL = A.L.a.getWorldPosition(new THREE.Vector3());
    const neck = B.neck.getWorldPosition(new THREE.Vector3()), hips = B.hips.getWorldPosition(new THREE.Vector3());
    const up = neck.clone().sub(hips).normalize(), right = sR.clone().sub(sL); right.addScaledVector(up, -right.dot(up)).normalize();
    const fwd = new THREE.Vector3().crossVectors(up, right).normalize();
    return { chest: sR.clone().add(sL).multiplyScalar(0.5), up, right, fwd, neck, hips };
  }
  // world transform (staff bottom, staff direction, cloth normal) on the back and in the hands
  _backXf(Bf) {
    const spine = (this.char.bones.spine2 || this.char.bones.spine).getWorldPosition(new THREE.Vector3());
    // diagonal across the back, strapped flat against it: low on the left hip, up past the right shoulder blade
    const dir = Bf.up.clone().multiplyScalar(0.95).addScaledVector(Bf.right, 0.3).addScaledVector(Bf.fwd, 0.07).normalize();
    const n = Bf.fwd.clone().negate(); n.addScaledVector(dir, -n.dot(dir)).normalize();
    const c = spine.addScaledVector(Bf.fwd, -0.125).addScaledVector(Bf.up, 0.0);
    return { s: c.addScaledVector(dir, -L * 0.48 * BACK_K), dir, n };
  }
  _holdXf(Bf) {
    // on the ground: carried in front, nose up, the wings above the head
    const dir = Bf.fwd.clone().multiplyScalar(0.9).addScaledVector(Bf.up, 0.42).normalize();
    const s = Bf.chest.clone().addScaledVector(Bf.up, -0.36).addScaledVector(Bf.fwd, 0.16);
    const n = Bf.up.clone(); n.addScaledVector(dir, -n.dot(dir)).normalize();
    return { s, dir, n };
  }
  // gliding: the wing is overhead, level with the air (it pitches with the glide angle and banks into turns), the
  // staff pointing where you fly and the hand bar right above the shoulders - the body hangs from it.
  // The wing is placed from the shoulders + world up (not the body's up): the body swings under it like a pendulum.
  _hangXf(Bf) {
    const p = this.player, ch = this.char, yaw = p.yaw, gam = clamp((p.gliding ? p.gGamma : 0) * 0.55, -0.6, 0.3) + 0.07;
    const dir = new THREE.Vector3(Math.sin(yaw) * Math.cos(gam), Math.sin(gam), Math.cos(yaw) * Math.cos(gam));
    const n = new THREE.Vector3(0, 1, 0); n.addScaledVector(dir, -n.dot(dir)).normalize(); n.applyAxisAngle(dir, (ch.turnLean || 0) * 0.85);
    const sc = (ch.height || 1.78) / 1.8;
    // the bar: above the shoulders by a little less than an arm (elbows soft, carrying the weight), a touch ahead
    const bar = Bf.chest.clone().addScaledVector(n, 0.45 * sc).addScaledVector(dir, 0.04);
    const s = bar.addScaledVector(dir, -HANDLE).addScaledVector(n, HDROP);   // from the grips back to the staff's foot
    return { s, dir, n };
  }
  _apply(xf) {
    const y = xf.dir, z = xf.n, x = new THREE.Vector3().crossVectors(y, z).normalize();
    _m.makeBasis(x, y, z); this.root.quaternion.setFromRotationMatrix(_m); this.root.position.copy(xf.s);
  }
  // the grip points on the staff (world)
  grip(k) { return this.root.localToWorld(new THREE.Vector3(0, k, 0)); }
  update(dt) {
    const ch = this.char, g = this.game, sp = this.quick ? 2 : 1;
    this.root.visible = ch.visible !== false && !this.player.dead && !g.cinema?.active && g.progress.gliderOK();   // only in Normal play: not in the story scenes
    this.U.uTime.value += dt;
    this.t += dt * sp;
    // the draw: reach over the shoulder (0-0.3), bring it round into both hands (0.3-0.6), still folded: a staff
    if (this.state === 'draw') {
      this.held = smooth(clamp((this.t - 0.28) / 0.32, 0, 1)); this.wing = 0;
      if (this.t >= 0.6) { this.held = 1; this.t = 0; this.state = this.full ? 'unfold' : 'staff'; this.full = false; if (this.state === 'staff') g.audio.play('gliderStrap', this.player.pos); }
    } else if (this.state === 'unfold') {
      // the wings spring open on their hinges and fill with air
      this.held = 1; this.wing = smooth(clamp(this.t / 0.3, 0, 1));
      if (!this._snapped) { this._snapped = true; g.audio.play('gliderOpen', this.player.pos); }
      if (this.t >= 0.3) { this.state = 'open'; this.wing = 1; this._snapped = false; this.justOpened = true; this._puff(); }
    } else if (this.state === 'fold') {
      this.held = 1; this.wing = (this.wing0 ?? 1) * (1 - smooth(clamp(this.t / 0.3, 0, 1)));
      if (this.t >= 0.3) { this.state = 'staff'; this.wing = 0; }
    } else if (this.state === 'stow') {
      // wings fold in (0-0.3), back over the shoulder (0.3-0.65)
      this.wing = (this.wing0 ?? 1) * (1 - smooth(clamp(this.t / 0.3, 0, 1))); this.held = 1 - smooth(clamp((this.t - 0.3) / 0.35, 0, 1));
      if (this.t >= 0.65) { this.state = 'back'; this.held = 0; this.wing = 0; g.audio.play('gliderStrap', this.player.pos); }
    }
    if (this.want && !this.busy) { const w = this.want; this.want = null; this.setMode(w, this.wantQuick); }   // a mode asked for mid-move
    if (Math.abs(this.wing - this.lastWing) > 0.002) { this._fold(this.wing); this.lastWing = this.wing; }
    // place it: on the back, in the hands, or on the way between
    const Bf = this._body(), back = this._backXf(Bf), hk = clamp(ch.hangK || 0, 0, 1);
    let hold = this._holdXf(Bf);
    if (hk > 0.001) {
      // from carrying it in front to holding it up overhead: swing it up on an arc in front of the face
      const hg = this._hangXf(Bf), arc = Math.sin(hk * Math.PI) * 0.3;
      hold = { s: hold.s.lerp(hg.s, hk).addScaledVector(Bf.fwd, arc), dir: hold.dir.lerp(hg.dir, hk).normalize(), n: hold.n.lerp(hg.n, hk).normalize() };
      hold.n.addScaledVector(hold.dir, -hold.n.dot(hold.dir)).normalize();
    }
    this.bar.scale.set(Math.max(0.02, this.wing), 1, Math.max(0.02, this.wing));
    let xf = back;
    if (this.held > 0) {
      // on the way round it swings out to the right side of the body
      const k = this.held, arc = Math.sin(k * Math.PI) * 0.35;
      xf = { s: back.s.clone().lerp(hold.s, k).addScaledVector(Bf.right, arc), dir: back.dir.clone().lerp(hold.dir, k).normalize(), n: back.n.clone().lerp(hold.n, k).normalize() };
      xf.n.addScaledVector(xf.dir, -xf.n.dot(xf.dir)).normalize();
    }
    this.root.scale.setScalar(lerp(BACK_K, 1, this.held));
    this._apply(xf); this.root.updateMatrixWorld(true);
    // hands: the right hand fetches it from the back, then both hands hold the grips
    const pre = this.state === 'draw' ? smooth(clamp(this.t / 0.28, 0, 1)) : this.state === 'stow' ? 1 - smooth(clamp((this.t - 0.6) / 0.05, 0, 1)) : 0;
    const both = this.inHand ? 1 : this.held;
    const poleR = Bf.right.clone().addScaledVector(Bf.up, -0.8).addScaledVector(Bf.fwd, -0.2), poleL = Bf.right.clone().negate().addScaledVector(Bf.up, -0.8).addScaledVector(Bf.fwd, -0.2);
    // hanging: both hands up on the bar's grips, elbows out to the sides and a little forward
    const gR = this.grip(lerp(1.36, 0.62, this.held)), gL = this.grip(0.3);
    if (hk > 0.001) {
      gR.lerp(this.root.localToWorld(_a.set(HW, HANDLE, -HDROP)), hk); gL.lerp(this.root.localToWorld(_a.set(-HW, HANDLE, -HDROP)), hk);
      poleR.lerp(_b.copy(Bf.right).addScaledVector(Bf.fwd, 0.35).addScaledVector(Bf.up, -0.15), hk); poleL.lerp(_c.copy(Bf.right).negate().addScaledVector(Bf.fwd, 0.35).addScaledVector(Bf.up, -0.15), hk);
    }
    if (Math.max(pre, both) > 0.01) reach(ch.arm.R, gR, poleR, Math.max(pre, both));   // on the back it is taken by the end over the shoulder
    if (both > 0.01) reach(ch.arm.L, gL, poleL, both);
    // the cloth: still on the ground, alive in flight
    const v = this.player.vel.length() + Math.abs(this.player.vy) * 0.5;
    this.flutter = damp(this.flutter, this.state === 'open' ? clamp(0.12 + v / 22, 0, 1.2) : 0.05, 4, dt); this.U.uFlutter.value = this.flutter * this.wing;
    // wind streaming off the wingtips at speed
    if (this.player.gliding && v > 9 && Math.random() < 0.7) for (const s of [1, -1]) {
      const tip = this.root.localToWorld(new THREE.Vector3(1.0 * s, 1.1, 0));
      g.particles.emit({ pos: tip, count: 1, vel: this.player.vel.clone().multiplyScalar(-0.15), life: [0.2, 0.4], size: [0.03, 0.5], color: 0xffffff, alpha: [0.45, 0], sprite: 'streak', exact: true });
    }
  }
  // strapped on the back, it is laid on him once more after everything that carries him has moved (the bison's saddle, a
  // scene): placed only with his own step it trailed behind in the air, a frame late, all the way over the sea
  follow() { if (this.game.cinema?.active) this.root.visible = false; if (this.state !== 'back' || !this.root.visible) return; this.char.root.updateMatrixWorld(true); this._apply(this._backXf(this._body())); this.root.updateMatrixWorld(true); }
  _puff() {
    const g = this.game, c = this.root.localToWorld(new THREE.Vector3(0, 1.1, 0.1));
    g.particles.emit({ pos: c, count: 14, spread: 0.4, radial: 2.5, life: [0.3, 0.6], size: [0.05, 0.6], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', drag: 3 });
    g.particles.emit({ pos: c, count: 5, spread: 0.6, radial: 1, life: [0.5, 0.9], size: [0.4, 1.4], color: 0xe8ecf0, alpha: [0.25, 0], sprite: 'swirl', drag: 2 });
  }
  meshes() { const out = []; this.root.traverse((o) => { if (o.isMesh) out.push(o); }); return out; }
}
