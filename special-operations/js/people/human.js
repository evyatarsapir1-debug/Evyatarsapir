// A person in the world: a real human model (Rocketbox) on the motion-captured clips, blended by speed (idle /
// walk / run / sprint / crouch), with a pose layer on top: both hands on the rifle by IK (low ready or aiming at a
// target, the upper body and head turned toward it), talking (the jaw moves on radio lines), hit reactions, and a
// fall when killed. Hit zones follow the bones (head / torso / limbs). Soldiers can wear another person's head
// under the helmet, so every member of the team has his own face.
import * as THREE from 'three';
import { Ragdoll } from './ragdoll.js';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { loadAvatar, loadClips } from './loader.js';
import { armBones, reachArm, curlFingers } from './ik.js';
import { buildWeapon } from '../game/weapons.js';
import { segRay } from '../game/ballistics.js';

const CLIPS = { idle: 'm_idle_neutral_01', walk: 'm_walk_neutral_01', run: 'm_run_neutral', sprint: 'm_run_fast_01', crouch: 'm_crouch_idle', look: 'm_idle_look_around_01', talk: 'm_gestic_talk_neutral_01', nervous: 'm_idle_nervous_01', sit: 'm_sit_chair_idle_neutral_01', wave: 'm_wave_01', phone: 'm_cell_phone_talk_01' };
const SPEEDS = { walk: 1.42, run: 3.7, sprint: 6.0 };
const damp = THREE.MathUtils.damp;
const V = () => new THREE.Vector3();
const _s = new THREE.Sphere(), _v = V(), _w = V(), _u = V(), _q = new THREE.Quaternion(), _m = new THREE.Matrix4();
const UP = new THREE.Vector3(0, 1, 0);

let _slot = Promise.resolve();
function slot() { const p = _slot.then(() => new Promise((r) => setTimeout(r, window.__test ? 0 : 14))); _slot = p; return p; }
export class Human {
  constructor(game, o) {
    this.game = game; this.o = o;
    this.name = o.name || ''; this.team = o.team || 'civ'; this.hp = this.maxHp = o.hp ?? 100;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.wish = new THREE.Vector3();
    this.yaw = 0; this.faceYaw = null; this.speed = 0; this.crouch = 0; this.wantCrouch = false;
    this.aimAt = null; this.aimK = 0; this.lookAt = null; this.dead = false; this.ready = false;
    this.gesture = null; this.talkT = 0; this.flinch = 0; this.fallT = 0; this.visible = true;
    this.root = new THREE.Group(); game.scene.add(this.root);
    this.w = { idle: 1, walk: 0, run: 0, sprint: 0, crouch: 0, gest: 0 };
  }
  async load() {
    const o = this.o, [T, clips] = await Promise.all([loadAvatar(o.body), loadClips()]);
    await slot();   // many people at once (a building filling up): one by one, so the picture never freezes
    const model = this.model = skeletonClone(T.scene); model.scale.setScalar(0.01 * T.k * (o.scale || 1));
    this.lod = new THREE.Group(); this.root.add(this.lod); this.lod.add(model);
    if (o.head && o.head !== o.body) await this.swapHead(o.head);
    model.traverse((m) => { if (m.isSkinnedMesh) { m.castShadow = true; m.receiveShadow = true; m.frustumCulled = false; } });
    if (o.noHelmet) model.traverse((m) => { if (m.isMesh && /helmet/.test([m.material].flat()[0]?.name)) m.visible = false; });
    this.mixer = new THREE.AnimationMixer(model); this.A = {};
    for (const [k, n] of Object.entries(CLIPS)) if (clips[n]) { const a = this.A[k] = this.mixer.clipAction(clips[n]); a.play(); a.setEffectiveWeight(k === 'idle' ? 1 : 0); }
    // random start in each clip: a group of people never moves in sync
    for (const a of Object.values(this.A)) a.time = Math.random() * a.getClip().duration;
    const b = (n) => model.getObjectByName(n);
    this.B = { head: b('Bip01_Head'), neck: b('Bip01_Neck'), spine: b('Bip01_Spine'), spine1: b('Bip01_Spine1'), spine2: b('Bip01_Spine2'), pelvis: b('Bip01_Pelvis'), jaw: b('Bip01_MJaw'),
      lt: b('Bip01_L_Thigh'), lc: b('Bip01_L_Calf'), lf: b('Bip01_L_Foot'), rt: b('Bip01_R_Thigh'), rc: b('Bip01_R_Calf'), rf: b('Bip01_R_Foot'), lu: b('Bip01_L_UpperArm'), lfo: b('Bip01_L_Forearm'), lh: b('Bip01_L_Hand'), ru: b('Bip01_R_UpperArm'), rfo: b('Bip01_R_Forearm'), rh: b('Bip01_R_Hand') };
    this.R = armBones(model, 'R'); this.L = armBones(model, 'L');
    if (o.weapon) { this.gun = buildWeapon(o.weapon, false, { fde: o.team === 'blue' }); this.gunHold = new THREE.Group(); this.gunHold.add(this.gun.group); this.game.scene.add(this.gunHold); }
    this.meshes = []; model.traverse((m) => { if (m.isSkinnedMesh) this.meshes.push(m); }); this.inView = true; this.shadowOn = true;
    this.ready = true;
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    return this;
  }
  // another person's face under this body's helmet (same skeleton names)
  async swapHead(headName) {
    const H = await loadAvatar(headName), src = skeletonClone(H.scene), bones = {};
    this.model.traverse((o) => { if (o.isBone) bones[o.name] = o; });
    const isHead = (m) => /_head|_opacity/.test([m.material].flat()[0]?.name || '');
    let host = null;
    this.model.traverse((o) => { if (o.isSkinnedMesh) { if (/_head/.test([o.material].flat()[0]?.name || '')) o.visible = false; else host ||= o; } });
    const add = []; src.traverse((o) => { if (o.isSkinnedMesh && isHead(o)) add.push(o); });
    for (const m of add) {
      const sk = m.skeleton, nb = sk.bones.map((b) => bones[b.name] || b);
      m.removeFromParent(); (host?.parent || this.model).add(m);
      m.bind(new THREE.Skeleton(nb, sk.boneInverses), m.bindMatrix);
      // hair would poke through the helmet: keep the opacity layer (eyelashes / brows) only near the face
      if (/_opacity/.test([m.material].flat()[0]?.name || '') && !this.o.noHelmet) m.visible = false;
    }
  }
  setPos(x, z, yaw) { this.pos.set(x, this.game.physics.groundAt(x, z, 1e9), z); if (yaw != null) this.yaw = yaw; if (this.ready) { this.root.position.copy(this.pos); this.root.rotation.y = this.yaw; } }
  get eye() { return _v.set(this.pos.x, this.pos.y + (this.crouch > 0.5 ? 1.05 : 1.62), this.pos.z); }
  eyePos(out = V()) { if (this.B?.head) { this.B.head.getWorldPosition(out); out.y += 0.07; return out; } return out.copy(this.pos).setY(this.pos.y + 1.6); }
  chest(out = V()) { return out.set(this.pos.x, this.pos.y + (this.crouch > 0.5 ? 0.9 : 1.3), this.pos.z); }
  say(dur) { this.talkT = Math.max(this.talkT, dur); }
  // ------------------------------------------------------------------------------------------- per frame
  // what the camera sees of him: off screen (or very far) he is not drawn, his animation runs slowly, and only
  // the people close by cast a shadow - a street full of people stays smooth
  cull(fr, cp) {
    if (!this.ready) return;
    const d = this.pos.distanceTo(cp); _s.center.set(this.pos.x, this.pos.y + 0.9, this.pos.z); _s.radius = 1.6;
    const v = d < 3 || (d < 700 && fr.intersectsSphere(_s));
    if (v !== this.inView) { this.inView = v; this.lod.visible = v; if (this.gunHold) this.gunHold.visible = v; }
    const sh = d < 55; if (sh !== this.shadowOn) { this.shadowOn = sh; for (const m of this.meshes) m.castShadow = sh; if (this.gun) this.gun.group.traverse((m) => { if (m.isMesh) m.castShadow = sh; }); }
    this.lodIv = !v ? 0.25 : d < 18 ? 0 : d < 45 ? 1 / 20 : d < 120 ? 0.1 : 0.2;
  }
  update(dt, far) {
    if (!this.ready) return;
    if (this.lodIv != null) far = this.lodIv; else far = far ? 0.1 : 0;
    const G = this.game, ph = G.physics;
    if (this.dead) { this.updateDeath(dt); return; }
    if (this.seat) { this.updateSeated(dt); return; }
    // footsteps you can hear (people near the listener)
    if (this.speed > 0.6 && !this.silent) { const ph0 = this.stepPh || 0; this.stepPh = (ph0 + this.speed * dt / (this.speed > 4 ? 2.6 : 1.5)) % 1; if (Math.floor(ph0 * 2) !== Math.floor(this.stepPh * 2)) { const A = G.audio, L = A.listener, d = Math.hypot(this.pos.x - L.x, this.pos.z - L.z); if (d < 28) A.step(this.pos.y - G.physics.heightAt(this.pos.x, this.pos.z) > 0.12 ? 'concrete' : 'sand', this.pos.x, this.pos.y + 0.05, this.pos.z, (this.crouch > 0.5 ? 0.35 : 0.6) * Math.min(1.3, this.speed / 3)); } }
    // movement toward the wished velocity (AI sets wish); down on the ground, he does not walk
    if (this.downed) { this.wish.set(0, 0, 0); this.wantCrouch = true; }
    const acc = 7;
    this.vel.x = damp(this.vel.x, this.wish.x, acc, dt); this.vel.z = damp(this.vel.z, this.wish.z, acc, dt);
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    if (!this.noCollide) { const r = ph.resolve(nx, nz, this.pos.y, 1.7, 0.3); nx = r.x; nz = r.z; this.blocked = r.hit; }
    const g = ph.groundAt(nx, nz, this.pos.y + 0.2);
    if (g - this.pos.y < 0.6) { this.pos.x = nx; this.pos.z = nz; this.pos.y = damp(this.pos.y, g, 14, dt); if (g > this.pos.y) this.pos.y = Math.max(this.pos.y, g - 0.1); }   // up a stair: never lag behind the step
    this.speed = Math.hypot(this.vel.x, this.vel.z);
    // facing: toward the aim target, or the travel direction
    let fy = this.faceYaw;
    if (this.aimAt) fy = Math.atan2(this.aimAt.x - this.pos.x, this.aimAt.z - this.pos.z);
    else if (this.speed > 0.4) fy = Math.atan2(this.vel.x, this.vel.z);
    if (fy != null) { let d = fy - this.yaw; d = Math.atan2(Math.sin(d), Math.cos(d)); this.yaw += d * Math.min(1, dt * (this.aimAt ? 9 : 6)); }
    this.root.position.copy(this.pos); this.root.rotation.y = this.yaw;
    if (this.kick) { this.root.position.add(this.kick); this.kick.multiplyScalar(Math.max(0, 1 - dt * 9)); if (this.kick.lengthSq() < 1e-6) this.kick = null; }
    if (this.downed) {
      this.downT += dt; const k = Math.min(1, this.downT / 0.6), e = k * k * (3 - 2 * k);
      this.root.position.y -= 0.36 * e; this.root.rotation.set(0, this.yaw, 0); this.root.rotateX(-0.22 * e);   // sitting back on the ground
      if (!this.downPool && this.downT > 1.2) { this.downPool = true; this.game.fx?.pool(this.pos.x, this.game.physics.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5), this.pos.z, 0.9, 12); }
    }
    // animation (far away: lower rate)
    this.acc = (this.acc || 0) + dt; if (far && this.acc < far) return;
    const adt = this.acc; this.acc = 0;
    this.crouch = damp(this.crouch, this.wantCrouch ? 1 : 0, 6, adt);
    this.blend(adt);
    this.mixer.update(adt);
    this.root.updateMatrixWorld(true);
    this.poseLayer(adt);
  }
  blend(dt) {
    const s = this.speed, W = this.w, t = { idle: 0, walk: 0, run: 0, sprint: 0, crouch: 0 };
    const mv = s < 0.15 ? 0 : 1;
    if (s < 0.15) t.idle = 1;
    else if (s < SPEEDS.walk * 1.15) t.walk = 1;
    else if (s < SPEEDS.run) { const k = (s - SPEEDS.walk * 1.15) / (SPEEDS.run - SPEEDS.walk * 1.15); t.walk = 1 - k; t.run = k; }
    else if (s < SPEEDS.sprint) { const k = (s - SPEEDS.run) / (SPEEDS.sprint - SPEEDS.run); t.run = 1 - k; t.sprint = k; }
    else t.sprint = 1;
    // crouched: the crouch pose blended into the gait (a low, careful walk)
    const c = this.crouch;
    for (const k of ['idle', 'walk', 'run', 'sprint']) t[k] *= 1 - c * (mv ? 0.55 : 1);
    t.crouch = c * (mv ? 0.55 : 1);
    // gestures replace idle when standing (talking, looking around, nervous...)
    const gest = this.gesture && s < 0.15 && c < 0.5 ? this.gesture : null;
    for (const k of ['talk', 'look', 'nervous', 'sit', 'wave', 'phone']) { const a = this.A[k]; if (!a) continue; const want = k === gest ? 1 : 0; W[k] = damp(W[k] || 0, want, 4, dt); }
    const gw = gest ? W[gest] : 0;
    for (const k of ['idle', 'walk', 'run', 'sprint', 'crouch']) W[k] = damp(W[k], t[k] * (k === 'idle' ? 1 - gw : 1), 8, dt);
    for (const k in this.A) { this.A[k].setEffectiveWeight(W[k] || 0); }
    // gait speed matched to the ground speed (feet don't slide)
    const gs = (k) => this.A[k] && this.A[k].setEffectiveTimeScale(Math.max(0.5, s / SPEEDS[k]));
    gs('walk'); gs('run'); gs('sprint');
  }
  // after the clips: the hands on the weapon, torso/head toward the target, jaw when talking, flinch
  poseLayer(dt) {
    const B = this.B, yaw = this.yaw, fwd = _v.set(Math.sin(yaw), 0, Math.cos(yaw)), right = _w.set(-Math.cos(yaw), 0, Math.sin(yaw));
    this.aimK = damp(this.aimK, this.aimAt ? 1 : 0, 7, dt);
    // look / aim: torso pitch + head
    let pitch = 0;
    const tgt = this.aimAt || this.lookAt;
    if (tgt) { const e = this.eyePos(_u); pitch = Math.atan2(tgt.y - e.y, Math.hypot(tgt.x - e.x, tgt.z - e.z)); }
    if (B.spine2 && Math.abs(pitch) > 0.01) { const ax = right.clone(); _q.setFromAxisAngle(ax, -pitch * 0.35 * (this.aimK || 0.6)); const wq = B.spine2.getWorldQuaternion(new THREE.Quaternion()).premultiply(_q); const pq = B.spine2.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); B.spine2.quaternion.copy(pq.multiply(wq)); B.spine2.updateMatrixWorld(true); }
    if (B.head && this.lookAt && !this.aimAt) {
      const e = this.eyePos(V()), d = this.lookAt.clone().sub(e); let hy = Math.atan2(d.x, d.z) - yaw; hy = Math.atan2(Math.sin(hy), Math.cos(hy)); hy = THREE.MathUtils.clamp(hy, -1.1, 1.1);
      this.headYaw = damp(this.headYaw || 0, hy, 5, dt);
      _q.setFromAxisAngle(UP, this.headYaw * 0.7); const wq = B.head.getWorldQuaternion(new THREE.Quaternion()).premultiply(_q); const pq = B.head.parent.getWorldQuaternion(new THREE.Quaternion()).invert(); B.head.quaternion.copy(pq.multiply(wq)); B.head.updateMatrixWorld(true);
    }
    // jaw while talking
    if (this.talkT > 0) { this.talkT -= dt; if (B.jaw) B.jaw.rotateZ(Math.max(0, Math.sin(this.game.time * 17) * Math.sin(this.game.time * 5.3)) * 0.2); }
    // flinch when hit
    if (this.flinch > 0) { this.flinch -= dt * 3; if (B.spine1) B.spine1.rotateZ(-this.flinch * 0.25); }
    if (!this.gun) return;
    // ---- the rifle
    const G = this.gun, g = G.group, sprinting = this.speed > 4.5;
    const shoulder = B.ru.getWorldPosition(V()), eye = this.eyePos(V());
    let dir;
    const aim = this.aimK > 0.5 && !sprinting;
    if (aim && this.aimAt) dir = this.aimAt.clone().sub(eye).normalize();
    else dir = fwd.clone().multiplyScalar(Math.cos(0.42)).add(_u.set(0, -Math.sin(0.42), 0)).addScaledVector(right, -0.22).normalize();
    this.gunDir = this.gunDir ? this.gunDir.lerp(dir, Math.min(1, dt * 12)).normalize() : dir.clone();
    const sight = G.sight.position;
    let P;
    if (aim) P = eye.clone().addScaledVector(right, 0.01).addScaledVector(this.gunDir, 0.1);
    else P = shoulder.clone().addScaledVector(right, -0.1).addScaledVector(fwd, 0.3).add(_u.set(0, -0.24, 0));
    g.position.copy(P); g.lookAt(P.clone().sub(this.gunDir));
    g.updateMatrixWorld(true);
    if (aim) { const sp = G.sight.getWorldPosition(V()), want = eye.clone().addScaledVector(this.gunDir, 0.13).addScaledVector(right, 0.005); g.position.add(want.sub(sp)); }
    g.updateMatrixWorld(true);
    g.getWorldQuaternion(_q);
    const wx = V().set(1, 0, 0).applyQuaternion(_q), wy = V().set(0, 1, 0).applyQuaternion(_q), wf = V().set(0, 0, -1).applyQuaternion(_q);
    const grip = G.grip.getWorldPosition(V()), fore = G.fore.getWorldPosition(V());
    const rFinger = wf.clone().addScaledVector(wy, -0.35).normalize();
    reachArm(this.R, grip.clone().addScaledVector(rFinger, -0.07).addScaledVector(wx, 0.028).addScaledVector(wy, 0.035), right.clone().multiplyScalar(0.7).add(_u.set(0, -1, 0)).normalize(), rFinger, wx.clone().negate());
    reachArm(this.L, fore.clone().addScaledVector(wy, -0.045).addScaledVector(wx, -0.055), right.clone().multiplyScalar(-0.5).add(_u.set(0, -1, 0)).normalize(), wx.clone().addScaledVector(wf, 0.35).normalize(), wy.clone());
    curlFingers(this.R, 0.75, 0.8); curlFingers(this.L, 0.7, 0.4);
    if (G.mflash > 0) G.mflash -= dt;
  }
  muzzle(out = V()) { return this.gun ? this.gun.muzzle.getWorldPosition(out) : this.eyePos(out); }
  // ------------------------------------------------------------------------------------------- damage
  hitTest(o, d, maxT) {
    if (!this.ready || this.dead) return null;
    const B = this.B, p = (b) => b.getWorldPosition(V());
    let best = null;
    const test = (a, b, r, zone) => { const t = segRay(a, b, o, d, r, maxT); if (t !== null && (!best || t < best.t)) best = { t, zone }; };
    const hd = p(B.head); test(hd, hd.clone().add(_u.set(0, 0.16, 0)), 0.11, 'head');
    test(p(B.pelvis), p(B.neck), 0.19, 'torso');
    test(p(B.lt), p(B.lc), 0.085, 'limb'); test(p(B.lc), p(B.lf), 0.07, 'limb'); test(p(B.rt), p(B.rc), 0.085, 'limb'); test(p(B.rc), p(B.rf), 0.07, 'limb');
    test(p(B.lu), p(B.lfo), 0.06, 'limb'); test(p(B.lfo), p(B.lh), 0.05, 'limb'); test(p(B.ru), p(B.rfo), 0.06, 'limb'); test(p(B.rfo), p(B.rh), 0.05, 'limb');
    return best;
  }
  damage(dmg, dir, zone, from, p, power = 0.5) {
    if (this.dead) return;
    if (this.team === 'blue' && this.game.mission?.ops) dmg *= 0.3;   // your army in the open world: tougher than the gunmen
    this.hp -= dmg; this.flinch = 1; this.lastHit = { dir: dir.clone(), zone, from, t: this.game.time, power };
    // the wound stays on him, the body jolts with the hit (harder for a heavy round)
    if (p && this.B) { const W = this.wounds || (this.wounds = []); if (W.length < 6) { const bone = this.nearestBone(p); const m = this.game.fx?.wound(bone, p, dir); if (m) W.push(m); } }
    this.kick = (this.kick || new THREE.Vector3()).set(dir.x, 0, dir.z).normalize().multiplyScalar(0.06 + 0.12 * Math.min(1.5, power));
    this.onHurt?.(dmg, from, zone);
    if (this.hp <= 0) { this.die(dir, from, zone); return; }
    // shot in the leg (or badly hurt): he goes down - sits on the ground clutching the wound, still dangerous
    const leg = p && p.y - this.pos.y < 0.95 && !this.seat;
    if (!this.downed && this.team === 'red' && !this.seat && (leg && Math.random() < 0.8 || this.hp < this.maxHp * 0.3 && Math.random() < 0.5)) { this.downed = true; this.downT = 0; this.downAt = p ? p.clone() : null; }
  }
  nearestBone(p) {
    let best = null, bd = 1e9; const v = V();
    for (const k of ['head', 'neck', 'spine', 'spine1', 'spine2', 'pelvis', 'lt', 'lc', 'rt', 'rc', 'lu', 'lfo', 'ru', 'rfo']) { const b = this.B[k]; if (!b) continue; b.getWorldPosition(v); const d = v.distanceToSquared(p); if (d < bd) { bd = d; best = b; } }
    return best;
  }
  die(dir, from, zone) {
    this.dead = true; this.hp = 0; this.fallT = 0; this.diedAt = this.game.time; this.wish.set(0, 0, 0); this.vel.set(0, 0, 0);
    this.fallDir = dir ? new THREE.Vector3(dir.x, 0, dir.z).normalize() : new THREE.Vector3(Math.sin(this.yaw + Math.PI), 0, Math.cos(this.yaw + Math.PI));
    // fall forward or backward relative to the body (whichever the bullet pushes)
    this.fallBack = this.fallDir.dot(_v.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))) < 0;
    this.headshot = zone === 'head'; this.fallK = 1 + Math.min(1, (this.lastHit?.power || 0.5) * 0.6); this.pooled = false;
    // the body goes limp: a ragdoll takes over from the animation (pushed by the bullet, carried by his own motion)
    try { const r = this.B && this.R?.ha && new Ragdoll(this, { d: this.fallDir, l: 1.0 + Math.min(1.6, (this.lastHit?.power || 0.5) * 1.6) }, zone); this.rag = r?.ok ? r : null; } catch (e) { this.rag = null; }
    this.onDeath?.(from, zone);
    if (this.gun) { this.dropGun = { p: this.gun.group.position.clone(), q: this.gun.group.quaternion.clone(), v: new THREE.Vector3((Math.random() - 0.5), 1.2, (Math.random() - 0.5)), t: 0 }; }
  }
  updateDeath(dt) {
    if (this.rag) {
      this.fallT += dt; this.rag.update(dt);
      if (!this.pooled && (this.rag.asleep || this.fallT > 1.6)) { this.pooled = true; const c = this.rag.center(V()); this.game.fx?.pool(c.x, this.game.physics.groundAt(c.x, c.z, c.y + 0.5), c.z, 1.3 + Math.random() * 0.6, 8); }
      this.dropGunStep(dt); return;
    }
    if (this.fallT > 3) return;
    this.fallT += dt; const t = this.fallT;
    // once he is on the ground, blood spreads under him
    if (!this.pooled && t > 0.9 && this.B?.spine1) { this.pooled = true; const c = this.B.spine1.getWorldPosition(V()); this.game.fx?.pool(c.x, this.game.physics.groundAt(c.x, c.z, c.y + 0.5), c.z, 1.3 + Math.random() * 0.6, 8); }
    // knees buckle (crouch clip), then the whole body topples onto the ground
    const k1 = Math.min(1, t / 0.32);
    for (const k in this.A) this.A[k].setEffectiveWeight(k === 'crouch' ? k1 : k === 'idle' ? 1 - k1 : 0);
    this.mixer.update(dt * 0.6);
    const k2 = THREE.MathUtils.clamp((t - 0.18) / 0.55, 0, 1), fall = k2 * k2 * (this.headshot ? 1.15 : 1);
    const ang = Math.min(1, fall) * (Math.PI / 2 - 0.12) * (this.fallBack ? -1 : 1);
    this.root.rotation.set(0, 0, 0); this.root.rotation.y = this.yaw; this.root.rotateX(ang);
    const drop = Math.min(1, fall) * 0.28 * (this.fallK || 1); this.root.position.set(this.pos.x - Math.sin(this.yaw) * drop * (this.fallBack ? 1 : -1), this.pos.y - k1 * 0.05 + Math.min(1, fall) * 0.05, this.pos.z - Math.cos(this.yaw) * drop * (this.fallBack ? 1 : -1));
    this.root.updateMatrixWorld(true);
    // arms go limp: they hang toward the ground
    for (const A of [this.R, this.L]) { const s = A.up.getWorldPosition(V()); reachArm(A, s.clone().add(_u.set((Math.random() - 0.5) * 0.02, -0.5, 0)).addScaledVector(this.fallDir, 0.2), this.fallDir.clone().negate(), null, null); }
    this.dropGunStep(dt);
  }
  dropGunStep(dt) {
    if (this.dropGun) {
      const D = this.dropGun; if (D.rest) return; D.t += dt; if (D.t > 3) D.rest = true; const g = this.game.physics.groundAt(D.p.x, D.p.z, D.p.y) + 0.03;
      if (D.p.y > g) { D.v.y -= 9.8 * dt; D.p.addScaledVector(D.v, dt); if (D.p.y < g) D.p.y = g; }
      this.gun.group.position.copy(D.p); this.gun.group.quaternion.slerp(_q.setFromEuler(new THREE.Euler(0, this.yaw, Math.PI / 2)), Math.min(1, dt * 4));
    }
  }
  // sitting in a vehicle: the vehicle places us every frame (pos, seatQ); the sitting clip, no rifle in the hands
  updateSeated(dt) {
    this.vel.set(0, 0, 0); this.speed = 0; this.wish.set(0, 0, 0); this.crouch = 0; this.gesture = 'sit'; this.aimK = 0;
    this.root.position.copy(this.pos); if (this.seatQ) this.root.quaternion.copy(this.seatQ);
    if (this.gun) this.gun.group.visible = false;
    this.blend(dt); this.mixer.update(dt); this.root.updateMatrixWorld(true);
    if (this.talkT > 0) { this.talkT -= dt; if (this.B.jaw) this.B.jaw.rotateZ(Math.max(0, Math.sin(this.game.time * 17) * Math.sin(this.game.time * 5.3)) * 0.2); }
  }
  setSeat(q) {
    if (q) { this.seat = true; this.seatQ = q; this.noHit = true; this.noCollide = true; }
    else { this.seat = false; this.seatQ = null; this.noHit = false; this.noCollide = false; this.gesture = null; this.root.rotation.set(0, this.yaw, 0); if (this.gun) this.gun.group.visible = this.visible; }
  }
  setVisible(v) { if (this.visible === v) return; this.visible = v; this.root.visible = v; if (this.gun) this.gun.group.visible = v; }
  dispose() { this.game.scene.remove(this.root); if (this.gun) this.gun.group.removeFromParent(); this.gunHold?.removeFromParent(); this.mixer?.stopAllAction(); }
}
