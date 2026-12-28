// First-person view model: the soldier's real arms (cut from the Rocketbox soldier: sleeves, gloves/hands with
// fingers, skinned on the real skeleton) holding a detailed weapon. Hands are placed by IK on the weapon's grip and
// handguard and the fingers wrap around them. On top: weapon sway (lags behind the mouse), walk / sprint bob,
// breathing, recoil (kick + recovery), aim-down-sights blend, reload with the magazine actually leaving the gun in the
// left hand, bolt cycling, weapon switch, lean. Rendered in its own scene with its own FOV (no clipping into walls).
import * as THREE from 'three';
import { clone as skeletonClone } from 'three/addons/utils/SkeletonUtils.js';
import { loadAvatar } from '../people/loader.js';
import { armBones, reachArm, curlFingers, setBoneWorldPos } from '../people/ik.js';
import { buildWeapon, muzzleFlash, WEAPONS } from '../game/weapons.js';

const ARM_BONES = /UpperArm|Forearm|_Hand|Finger/;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const damp = THREE.MathUtils.damp, lerp = THREE.MathUtils.lerp;
// the hands during a grenade throw (camera space: x right, y up, -z forward), at moments of the throw (0..1)
const NADE_R = [[0.17, [0.24, -0.46, -0.22]], [0.3, [0.11, -0.17, -0.36]], [0.5, [0.1, -0.15, -0.36]], [0.63, [0.27, 0.0, -0.06]], [0.72, [0.08, -0.04, -0.6]], [0.86, [0.22, -0.46, -0.3]]];
const NADE_L = [[0.17, [-0.26, -0.48, -0.22]], [0.32, [-0.04, -0.18, -0.34]], [0.42, [0.06, -0.12, -0.36]], [0.53, [-0.17, -0.09, -0.3]], [0.64, [-0.16, -0.08, -0.48]], [0.76, [-0.2, -0.3, -0.32]], [0.86, [-0.26, -0.48, -0.22]]];
const ease = (t) => t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;

export class ViewModel {
  constructor(game) {
    this.game = game; this.scene = game.vmScene; this.cam = game.vmCamera;
    this.root = new THREE.Group(); this.scene.add(this.root);
    this.gunPivot = new THREE.Group(); this.root.add(this.gunPivot);
    this.weapons = {}; this.cur = null; this.ready = false;
    this.sun = new THREE.DirectionalLight(0xffffff, 2.5); this.scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcc8d6, 0x6b5a46, 0.6); this.scene.add(this.hemi);
    this.flashLight = new THREE.PointLight(0xffb060, 0, 4, 2); this.scene.add(this.flashLight);
    this.s = { ads: 0, sprint: 0, swayX: 0, swayY: 0, swayR: 0, bob: 0, bobAmp: 0, kick: 0, kickR: 0, kickX: 0, breathe: 0, reload: -1, nade: -1, equip: 0, bolt: -1, lean: 0, crouch: 0, land: 0, inspect: 0, lower: 0, prone: 0 };
    this.vel = new THREE.Vector2();
  }
  async init(loadout) {
    const T = await loadAvatar('Military_Male_01');
    const model = skeletonClone(T.scene);
    model.scale.setScalar(0.01 * T.k); model.rotation.y = Math.PI;   // face -Z (the camera's forward)
    // keep only the arm triangles of the body (sleeves, gloves, hands)
    model.traverse((o) => {
      if (!o.isSkinnedMesh) return;
      const mname = [o.material].flat()[0].name;
      if (!/body/.test(mname)) { o.visible = false; return; }
      const g = o.geometry.clone(), si = g.attributes.skinIndex, sw = g.attributes.skinWeight, idx = g.index.array, bones = o.skeleton.bones;
      const keep = [];
      const armV = (v) => { let best = 0, bi = 0; for (let k = 0; k < 4; k++) { const w = sw.getComponent(v, k); if (w > best) { best = w; bi = si.getComponent(v, k); } } return ARM_BONES.test(bones[bi]?.name || ''); };
      for (let t = 0; t < idx.length; t += 3) if (armV(idx[t]) && armV(idx[t + 1]) && armV(idx[t + 2])) keep.push(idx[t], idx[t + 1], idx[t + 2]);
      g.setIndex(keep); o.geometry = g; o.castShadow = false; o.receiveShadow = false; o.frustumCulled = false;
      o.material = [o.material].flat()[0].clone(); o.material.envMapIntensity = 0.7;
    });
    this.model = model; this.root.add(model);
    this.R = armBones(model, 'R'); this.L = armBones(model, 'L'); this.R.reset = this.L.reset = true;
    // place the body so its shoulders sit just below / behind the eye (the camera); each frame the clavicles fine-tune
    model.updateMatrixWorld(true);
    const ru = this.R.up.getWorldPosition(V(0, 0, 0)), lu = this.L.up.getWorldPosition(V(0, 0, 0)), mid = ru.add(lu).multiplyScalar(0.5);
    model.position.sub(mid).add(V(0.02, -0.25, 0.02)); model.updateMatrixWorld(true);
    for (const id of [loadout.primary, loadout.secondary]) this.addWeapon(id, loadout);
    this.flash = muzzleFlash(1); this.scene.add(this.flash);
    this.ready = true;
  }
  addWeapon(id, loadout) {
    if (this.weapons[id]) return;
    const w = buildWeapon(id, true, { optic: id === loadout.primary ? loadout.optic : undefined });
    w.group.visible = false; this.gunPivot.add(w.group);
    w.magHome = w.mag ? { p: w.mag.position.clone(), q: w.mag.quaternion.clone() } : null;
    this.weapons[id] = w;
  }
  equip(id) {
    for (const k in this.weapons) this.weapons[k].group.visible = k === id;
    this.cur = this.weapons[id]; this.curId = id; this.s.equip = 1; this.s.reload = -1;
    this.game.audio.mech('equip');
  }
  // events from the weapon logic
  fire(W) {
    const s = this.s, k = W.type === 'sniper' ? 2.2 : W.type === 'dmr' ? 1.5 : W.type === 'pistol' ? 1.2 : 1;
    s.kick += 0.03 * k * (1 - s.ads * 0.45); s.kickR += 0.06 * k * (1 - s.ads * 0.5); s.kickX += (Math.random() - 0.5) * 0.02 * k;
    this.flashT = 0.045; this.flash.rotation.z = Math.random() * 6.28; this.flash.scale.setScalar(0.8 + Math.random() * 0.5 * k);
  }
  reload(dur) { this.s.reload = 0; this.reloadDur = dur; }
  bolt(dur) { this.s.bolt = 0; this.boltDur = dur; }
  get busy() { return this.s.reload >= 0 || this.s.equip > 0.3 || this.s.nade >= 0; }
  // a frag grenade: the weapon goes down, the right hand brings up the grenade, the left pulls the pin, the arm
  // swings back and throws (onRelease is the moment it leaves the hand), and the weapon comes back up
  prepNade() { if (!this.nadeM) this.throwNade(null, true); }   // the hand grenade built at load, hidden (no hitch on the first throw)
  throwNade(onRelease, prepOnly) {
    if (!this.nadeM) {
      const g = new THREE.Group(), od = new THREE.MeshStandardMaterial({ color: 0x47503a, roughness: 0.65, metalness: 0.25 }), mt = new THREE.MeshStandardMaterial({ color: 0x9a9a92, roughness: 0.35, metalness: 0.85 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(0.03, 16, 12).scale(1, 1.25, 1), od); g.add(body);
      const top = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.013, 0.022, 12), mt); top.position.y = 0.042; g.add(top);
      const spoon = new THREE.Mesh(new THREE.BoxGeometry(0.012, 0.07, 0.006), mt); spoon.position.set(0, 0.015, 0.03); spoon.rotation.x = -0.12; g.add(spoon);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.012, 0.0018, 6, 16), mt); ring.position.set(0.018, 0.045, 0); ring.rotation.y = Math.PI / 2;
      this.nadeM = g; this.ringM = ring; g.visible = ring.visible = false; this.root.add(g, ring);
    }
    if (prepOnly) return;
    this.s.nade = 0; this.nadeCb = onRelease; this.nadeRel = false; this.nadePin = false;
  }
  // ------------------------------------------------------------------------------------------------ per frame
  update(dt, P) {
    if (!this.ready || !this.cur) return;
    const s = this.s, w = this.cur, W = w.W, id = this.curId;
    // inputs from the player state
    s.ads = damp(s.ads, P.ads ? 1 : 0, W.type === 'sniper' ? 9 : 12, dt);
    s.sprint = damp(s.sprint, P.sprinting && !P.ads ? 1 : 0, 8, dt);
    s.crouch = damp(s.crouch, P.stance === 1 ? 1 : 0, 8, dt);
    s.prone = damp(s.prone, P.stance === 2 ? 1 : 0, 6, dt);
    s.lean = damp(s.lean, P.lean, 8, dt);
    s.lower = damp(s.lower, P.lowered ? 1 : 0, 6, dt);
    s.equip = Math.max(0, s.equip - dt * 2.6);
    // sway: the weapon lags behind the look direction
    const md = P.lookDelta || { x: 0, y: 0 }, sw = 1 - s.ads * 0.75;
    s.swayX = damp(s.swayX, THREE.MathUtils.clamp(-md.x * 0.9, -0.08, 0.08) * sw, 7, dt);
    s.swayY = damp(s.swayY, THREE.MathUtils.clamp(md.y * 0.9, -0.06, 0.06) * sw, 7, dt);
    s.swayR = damp(s.swayR, THREE.MathUtils.clamp(-md.x * 1.6, -0.18, 0.18) * sw + P.strafe * 0.05 * (1 - s.ads), 6, dt);
    // walk bob (figure eight, driven by the step phase)
    const spd = P.hSpeed || 0;
    s.bobAmp = damp(s.bobAmp, P.grounded ? Math.min(1, spd / 4) : 0, 6, dt);
    const ph = (P.stepPhase || 0) * Math.PI * 2, ba = s.bobAmp * (1 - s.ads * 0.85) * (1 + s.sprint * 0.8);
    s.breathe += dt * (P.breath ? 0.6 : 1.4 + (1 - (P.stamina ?? 1)) * 2.2);
    const br = Math.sin(s.breathe) * (P.holdBreath ? 0.1 : 1) * (1 - s.ads * 0.6);
    s.land = damp(s.land, 0, 6, dt); if (P.landedK) s.land = Math.max(s.land, P.landedK);
    // in the air: going up the weapon lags down, coming down it floats up, then lands with a dip
    s.air = damp(s.air || 0, THREE.MathUtils.clamp((P.vy || 0) / 4.6, -1, 1), 10, dt);
    // recoil recovery
    s.kick = damp(s.kick, 0, 14, dt); s.kickR = damp(s.kickR, 0, 10, dt); s.kickX = damp(s.kickX, 0, 10, dt);
    // ---- base pose: hip / aim / sprint / reload, in camera space (x right, y up, -z forward)
    const hip = W.type === 'pistol' ? V(0.12, -0.15, -0.38) : W.type === 'sniper' ? V(0.15, -0.19, -0.4) : V(0.15, -0.17, -0.36);
    const sight = w.sight.position, ads = V(-sight.x, -sight.y, -sight.z + (W.type === 'sniper' ? 0.0 : W.type === 'pistol' ? -0.4 : 0.02));   // a pistol is aimed at arm's length (isosceles): rear sight ~45 cm from the eye
    const pos = hip.clone().lerp(ads, ease(s.ads));
    const rot = new THREE.Euler(0, 0.05 * (1 - s.ads), 0, 'YXZ');
    // sprint: weapon swung across the chest, muzzle down-left
    pos.add(V(-0.06 * s.sprint, -0.05 * s.sprint, 0.04 * s.sprint)); rot.x -= 0.5 * s.sprint; rot.y += 0.75 * s.sprint; rot.z += 0.35 * s.sprint;
    // lowered (near walls / safe): muzzle down
    rot.x -= 0.6 * s.lower; pos.y -= 0.05 * s.lower;
    // bob + breathe + sway + landing
    pos.x += Math.sin(ph) * 0.012 * ba + s.swayX * 0.5; pos.y += -Math.abs(Math.cos(ph)) * 0.014 * ba + br * 0.0025 + s.swayY * 0.4 - s.land * 0.04;
    pos.y -= s.air * 0.022 * (1 - s.ads * 0.7); rot.x -= s.air * 0.06 * (1 - s.ads * 0.7);
    rot.z += Math.sin(ph) * 0.02 * ba + s.swayR + s.lean * -0.12 * (1 - s.ads * 0.5); rot.x += br * 0.004 + s.swayY * 0.8 - s.land * 0.05; rot.y += s.swayX * 1.2;
    // recoil: back + up + random roll
    pos.z += s.kick; pos.y += s.kick * 0.15; rot.x += s.kickR; rot.z += s.kickX; rot.y += s.kickX * 0.4;
    // equip: comes up from below
    const eq = ease(s.equip); pos.y -= eq * 0.3; rot.x -= eq * 0.9;
    // grenade: the weapon drops out of the picture while the hands are busy with the grenade
    let nk = 0, nt = -1;
    if (s.nade >= 0) {
      s.nade += dt / 1.35; nt = s.nade;
      nk = nt < 0.18 ? ease(nt / 0.18) : nt < 0.82 ? 1 : 1 - ease(Math.min(1, (nt - 0.82) / 0.18));
      if (nt >= 0.45 && !this.nadePin) { this.nadePin = true; this.game.audio.click(3600, 0.3, 0.02); }
      if (nt >= 0.7 && !this.nadeRel) { this.nadeRel = true; const f = this.nadeCb; this.nadeCb = null; f?.(); }
      if (nt >= 1) { s.nade = -1; nk = 0; nt = -1; }
      w.group.visible = !(nt > 0.17 && nt < 0.84);
    }
    pos.y -= nk * 0.42; rot.x -= nk * 1.0; pos.x += nk * 0.04;
    // crouch / prone: a little lower and canted
    pos.y -= s.crouch * 0.01; rot.z += s.prone * 0.05;
    // reload: tilt the weapon, the left hand swaps the magazine
    let magHand = false, magOut = 0, lhOverride = null;
    if (s.reload >= 0) {
      s.reload += dt / this.reloadDur; const t = s.reload;
      const tilt = Math.sin(Math.min(1, t * 1.15) * Math.PI);
      rot.z += tilt * 0.55; rot.x += tilt * 0.18; rot.y -= tilt * 0.2; pos.x -= tilt * 0.04; pos.y -= tilt * 0.02; pos.z -= tilt * 0.02;
      // phases: 0-.18 hand to mag, .18-.42 mag out and away (down), .42-.62 new mag comes up, .62-.75 insert, .75-.9 slap/charge
      if (w.mag) {
        if (t < 0.18) { lhOverride = { k: t / 0.18, target: 'mag' }; }
        else if (t < 0.42) { magHand = true; magOut = (t - 0.18) / 0.24; }
        else if (t < 0.62) { magHand = true; magOut = 1 - (t - 0.42) / 0.2; }
        else if (t < 0.75) { magHand = true; magOut = 0; lhOverride = { k: 1, target: 'mag', push: (t - 0.62) / 0.13 }; }
        else if (t < 0.92) { lhOverride = { k: 1 - (t - 0.75) / 0.17, target: 'bolt' }; }
      }
      if (t >= 1) { s.reload = -1; }
    }
    // bolt action cycling (sniper): right hand leaves the grip to work the bolt
    let rhBolt = 0;
    if (s.bolt >= 0) { s.bolt += dt / this.boltDur; rhBolt = Math.sin(Math.min(1, s.bolt) * Math.PI); rot.z += rhBolt * 0.12; if (w.bolt) w.bolt.position.z = 0.02 + Math.sin(Math.min(1, s.bolt) * Math.PI) * 0.08; if (s.bolt >= 1) s.bolt = -1; }
    this.gunPivot.position.copy(pos); this.gunPivot.rotation.copy(rot);
    // the magazine leaves the weapon in the left hand
    if (w.mag && w.magHome) {
      if (magHand) { w.mag.position.copy(w.magHome.p).add(V(0.0, -0.12 * Math.min(1, magOut * 2) - Math.max(0, magOut - 0.5) * 0.5, 0.03 * magOut)); w.mag.visible = magOut < 0.95; }
      else { w.mag.position.copy(w.magHome.p); w.mag.visible = true; }
    }
    this.root.updateMatrixWorld(true);
    // ---- arms: shoulders sit below/behind the eye; hands IK to the weapon
    const crouchK = s.crouch;
    const pa = W.type === 'pistol' ? s.ads : 0;   // pistol aimed: both shoulders square and pushed forward, arms almost straight
    this.shoulder(this.R, V(0.19 - s.ads * 0.07 - pa * 0.01, -0.245 + crouchK * 0.01 - pa * 0.02, 0.1 - s.ads * 0.03 - pa * 0.1));
    this.shoulder(this.L, V(-0.15 + s.ads * 0.02 - pa * 0.02, -0.25 - pa * 0.02, -0.08 - s.ads * 0.02 + pa * 0.06));
    const wq = new THREE.Quaternion(); w.group.getWorldQuaternion(wq);
    const wx = V(1, 0, 0).applyQuaternion(wq), wy = V(0, 1, 0).applyQuaternion(wq), wz = V(0, 0, 1).applyQuaternion(wq), fwd = wz.clone().negate();
    // right hand on the pistol grip: fingers forward around the grip, palm to the left, thumb up
    const grip = w.grip.getWorldPosition(V(0, 0, 0));
    let rFinger = fwd.clone().addScaledVector(wy, -0.35).normalize(), rPalm = wx.clone().negate();
    let rTarget = grip.clone().addScaledVector(rFinger, -0.07).addScaledVector(wx, 0.028).addScaledVector(wy, 0.035);
    if (W.type === 'pistol') { rFinger = fwd.clone().addScaledVector(wy, 0.1).normalize(); rTarget = grip.clone().addScaledVector(rFinger, -0.075).addScaledVector(wx, 0.026).addScaledVector(wy, -0.012 - pa * 0.02); }   // a low wrist under a high grip: the slide and sights stay clear
    if (W.type === 'sniper' && rhBolt > 0) { const bp = w.bolt.getWorldPosition(V(0, 0, 0)).addScaledVector(wx, 0.05); rTarget.lerp(bp.addScaledVector(wy, -0.02), rhBolt); rFinger.lerp(wx.clone().negate().addScaledVector(fwd, 0.3), rhBolt).normalize(); rPalm.lerp(wy.clone().negate(), rhBolt).normalize(); }
    const hold = nt > 0.17 && nt < 0.86;
    if (hold) {
      const kf = (K) => { let i = 0; while (i < K.length - 2 && nt > K[i + 1][0]) i++; const [t0, a] = K[i], [t1, b] = K[i + 1], k = THREE.MathUtils.clamp((nt - t0) / (t1 - t0), 0, 1), e = k * k * (3 - 2 * k); return V(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e); };
      rTarget = kf(NADE_R); rFinger = V(-0.1, 0.35, -1).normalize(); rPalm = V(-1, 0.1, 0);
      if (nt > 0.56 && nt < 0.7) { rFinger = V(0, 0.9, -0.4).normalize(); rPalm = V(-0.6, 0, -0.8).normalize(); }   // cocked back: the hand behind the grenade
    }
    reachArm(this.R, rTarget, V(0.9, -1, 0.3).normalize(), rFinger, rPalm);
    curlFingers(this.R, hold ? (nt < 0.7 ? 0.95 : 0.25) : 0.82 - rhBolt * 0.3, 0.9);
    if (this.nadeM) {
      const showN = hold && nt < 0.7, showR = hold && nt > 0.2;
      this.nadeM.visible = showN; this.ringM.visible = showR;
      if (showN) { const hp = this.R.ha.getWorldPosition(V(0, 0, 0)); this.nadeM.position.copy(hp).add(V(-0.035, 0.01, -0.06)); this.nadeM.rotation.set(0.25, 0, -0.2); }
      if (showR) { if (nt < 0.45 && showN) { this.ringM.position.copy(this.nadeM.position).add(V(0.016, 0.047, 0)); } else { const lp = this.L.ha.getWorldPosition(V(0, 0, 0)); this.ringM.position.copy(lp).add(V(0.05, 0.0, -0.05)); } }
    }
    // trigger finger straighter (index = finger 1)
    if (this.R.fingers[0][0]) { this.R.fingers[0][0].rotateZ(-0.45); this.R.fingers[0][1]?.rotateZ(-0.35); }
    // left hand: under the handguard (palm up, fingers wrap the right side), or on the magazine during reload
    const fore = w.fore.getWorldPosition(V(0, 0, 0));
    let lFinger = wx.clone().addScaledVector(fwd, 0.35).normalize(), lPalm = wy.clone();
    let lTarget = fore.clone().addScaledVector(wy, -0.045).addScaledVector(wx, -0.055).addScaledVector(wz, 0.03);
    if (W.type === 'pistol') { lTarget = grip.clone().addScaledVector(wx, -0.045).addScaledVector(wy, -0.035 - pa * 0.02).addScaledVector(fwd, -0.03); lFinger = fwd.clone().addScaledVector(wy, -0.5).addScaledVector(wx, 0.4).normalize(); lPalm = wx.clone(); }
    if (magHand || lhOverride) {
      const mp = (w.mag || w.group).getWorldPosition(V(0, 0, 0)).addScaledVector(wy, -0.06).addScaledVector(wx, -0.03);
      let tgt = mp, k = lhOverride ? lhOverride.k : 1;
      if (lhOverride?.target === 'bolt') { tgt = w.group.localToWorld(V(-0.02, 0.09, 0.08)); }
      if (lhOverride?.push) tgt = mp.clone().addScaledVector(wy, 0.02 * (1 - lhOverride.push));
      lTarget.lerp(tgt, ease(Math.min(1, k)));
      lFinger.lerp(fwd.clone().addScaledVector(wy, -0.6).addScaledVector(wx, 0.3), k).normalize(); lPalm.lerp(wx.clone(), k).normalize();
    }
    if (hold) { const K = NADE_L; let i = 0; while (i < K.length - 2 && nt > K[i + 1][0]) i++; const [t0, a] = K[i], [t1, b] = K[i + 1], k = THREE.MathUtils.clamp((nt - t0) / (t1 - t0), 0, 1), e = k * k * (3 - 2 * k);
      lTarget = V(a[0] + (b[0] - a[0]) * e, a[1] + (b[1] - a[1]) * e, a[2] + (b[2] - a[2]) * e); lFinger = V(0.9, 0.25, -0.5).normalize(); lPalm = V(0, -1, 0.2).normalize();
      if (nt > 0.56) { lFinger = V(0.2, 0.1, -1).normalize(); lPalm = V(0.3, -1, 0).normalize(); } }   // the free arm points the way
    reachArm(this.L, lTarget, V(-0.8, -1, 0.1).normalize(), lFinger, lPalm);
    curlFingers(this.L, hold ? (nt > 0.4 && nt < 0.56 ? 0.9 : 0.55) : magHand ? 0.6 : 0.72, 0.5);
    // muzzle flash + light
    if (this.flashT > 0) {
      this.flashT -= dt; const m = w.muzzle.getWorldPosition(V(0, 0, 0)); this.flash.position.copy(m); this.flash.quaternion.copy(wq); this.flash.visible = true;
      this.flashLight.position.copy(m); this.flashLight.intensity = 6;
    } else { this.flash.visible = false; this.flashLight.intensity = 0; }
    // hide the model entirely while looking through a sniper scope
    this.root.visible = !(W.type === 'sniper' && s.ads > 0.92);
  }
  // move the clavicle so that the shoulder joint lands on p (the skin around the shoulder follows smoothly)
  shoulder(A, p) {
    A.cl.position.copy(A.cl.userData.p0 ??= A.cl.position.clone()); A.cl.updateMatrixWorld(true);
    const cur = A.up.getWorldPosition(V(0, 0, 0)), clw = A.cl.getWorldPosition(V(0, 0, 0));
    setBoneWorldPos(A.cl, clw.add(p.clone().sub(cur)));
  }
  // lighting follows the world: the sun's direction in camera space, dimmed when you stand in shade
  light(sky, camQuat, shade) {
    const d = sky.lightDir.clone().applyQuaternion(camQuat.clone().invert());
    this.sun.position.copy(d).multiplyScalar(5); this.sun.target.position.set(0, 0, 0);
    this.sun.color.copy(sky.sun.color); this.sun.intensity = sky.sun.intensity * (1 - shade * 0.85);
    this.hemi.color.copy(sky.hemi.color); this.hemi.groundColor.copy(sky.hemi.groundColor); this.hemi.intensity = sky.hemi.intensity * (1.1 - shade * 0.3);
    this.scene.environment = sky.envMap; this.scene.environmentIntensity = sky.scene.environmentIntensity * (1 - shade * 0.4);
  }
  muzzleWorld(camera) { if (!this.cur) return null; const p = this.cur.muzzle.getWorldPosition(V(0, 0, 0)); return p.applyMatrix4(camera.matrixWorld); }
}
