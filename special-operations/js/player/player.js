// The player in first person: movement (walk / sprint with stamina / crouch / prone / jump / lean around corners),
// collision with the world, footsteps per surface, the camera (eye height by stance, lean roll, landing dip, a
// subtle head bob, recoil kick), and the weapons (fire modes, ammo + reload, aim down sights, sniper scope with
// zoom, scope drift and hold-breath, bolt cycling, weapon switch).
import * as THREE from 'three';
import { WEAPONS } from '../game/weapons.js';

const EYE = [1.64, 1.12, 0.38], HEIGHT = [1.82, 1.3, 0.6], SPEED = [3.3, 1.9, 0.75];
const damp = THREE.MathUtils.damp;
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _q = new THREE.Quaternion(), _e = new THREE.Euler(0, 0, 0, 'YXZ');

export class Player {
  constructor(game) {
    this.game = game;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3();
    this.yaw = 0; this.pitch = 0; this.stance = 0; this.eye = EYE[0]; this.lean = 0; this.leanK = 0;
    this.health = 100; this.stamina = 1; this.breath = 1; this.grounded = true; this.stepPhase = 0; this.hSpeed = 0;
    this.recoilP = 0; this.recoilY = 0; this.kickP = 0; this.kickY = 0; this.land = 0; this.dead = false; this.fov = 72; this.zoomIdx = 0; this.scopeMag = 6;
    this.ammo = {}; this.inv = []; this.cur = null; this.fireT = 0; this.boltT = 0; this.reloadT = 0; this.mode = 0;
    this.lookDelta = { x: 0, y: 0 }; this.shade = 0; this.lastHurt = 0; this.kills = 0; this.shots = 0; this.hits = 0;
  }
  spawn(x, z, yaw, loadout) {
    const ph = this.game.physics; this.pos.set(x, ph.groundAt(x, z, 1e9), z); this.vel.set(0, 0, 0);
    this.yaw = yaw; this.pitch = 0; this.stance = 0; this.eye = EYE[0]; this.health = 100; this.dead = false; this.downed = false; this.stamina = 1; this.breath = 1;
    this.inv = [loadout.primary, loadout.third, loadout.secondary].filter(Boolean); this.ammo = {}; this.zoomMul = 1;
    for (const id of this.inv) { const W = WEAPONS[id]; this.ammo[id] = { mag: W.mag, res: W.reserve }; }
    this.cur = this.inv[0]; this.mode = 0; this.reloadT = 0; this.boltT = 0; this.kills = this.shots = this.hits = 0; this.grenades = 3; this.lastHurt = -99;
    this.game.vm.equip(this.cur);
  }
  get W() { return WEAPONS[this.cur]; }
  // straight into your hands (the armoury list): drawn as when you switch
  equipNow(id) { if (!this.inv.includes(id)) return; if (id !== this.cur) { this.cur = id; this.reloadT = 0; this.mode = 0; this.ads = false; this.game.vm.equip(id); this.fireT = 0.45; this.zoomIdx = 0; } }
  get eyePos() { return this.eyeW || this.game.camera.position; }   // the eyes (not the camera, which may be behind you)
  hurt(dmg, from) {
    if (this.dead || this.game.god) return;
    if (from?.team === 'blue') return;   // your own soldiers can't hurt you
    const G = this.game;
    if (this.downed) { this.downHits = (this.downHits || 0) + dmg * 0.45; G.hud?.hurt(from); if (this.downHits > 70 || dmg >= 400) { G.medic?.end(true); this.health = 0; this.dead = true; G.onPlayerDeath?.(); } return; }   // hit again while down
    if (G.time < (this.safeT || 0) && dmg < 400) return;   // just back on your feet
    this.health -= dmg * 0.45; this.lastHurt = G.time; G.hud?.hurt(from);   // tougher: you take a little under half of what a hit does
    G.audio.hurt();
    if (this.health <= 0) {
      // wounded, not dead: one of your soldiers comes and treats you (see Medic)
      if (G.medic?.canDown(dmg)) { G.medic.down(); return; }
      this.health = 0; this.dead = true; G.onPlayerDeath?.();
    }
  }
  update(dt) {
    const G = this.game, I = G.input, ph = G.physics, W = this.W, sens = (G.settings.sens || 1) * 0.0022;
    this.landedK = 0;
    // health comes back after a few seconds out of fire
    if (!this.dead && !this.downed && this.health < 100 && G.time - (this.lastHurt ?? -99) > 3.5) this.health = Math.min(100, this.health + 24 * dt);
    if (this.vehicle) { this.ads = false; this.sprinting = false; return; }   // driving / flying: the vehicle has the controls and the camera
    if (this.dead) { this.eye = damp(this.eye, 0.25, 3, dt); this.updateCamera(dt); return; }
    // down, wounded: you can look around (and see your medic working on you), nothing else
    if (this.downed) {
      const zk = G.camera.fov / this.fov; this.yaw -= I.mx * sens * zk; this.pitch = THREE.MathUtils.clamp(this.pitch - I.my * sens * zk, -1.2, 0.9);
      this.ads = false; this.sprinting = false; this.vel.set(0, this.vel.y, 0); this.eye = damp(this.eye, 0.5, 3, dt); this.updateCamera(dt); return;
    }
    // frag grenade (G)
    if (I.hit('KeyG') && this.grenades > 0 && !(G.ordersOpen || G.squadsOpen) && G.grenades && (this.nadeT ?? 0) <= G.time) {
      this.grenades--; this.nadeT = G.time + 1.5;
      // the throw itself: the hands do it (weapon down, pin, swing) and the grenade leaves the hand at the release
      const release = () => { const cp = Math.cos(this.pitch), d = new THREE.Vector3(-Math.sin(this.yaw) * cp, Math.sin(this.pitch), -Math.cos(this.yaw) * cp);
        G.grenades.throw(new THREE.Vector3(this.pos.x, this.pos.y + this.eye - 0.1, this.pos.z).addScaledVector(d, 0.5), d); };
      if (G.vm?.ready && !this.vehicle) { this.reloadT = 0; G.vm.s.reload = -1; this.fireT = Math.max(this.fireT || 0, 1.4); G.vm.throwNade(release); } else release();
      G.hud.toast('רימון!', `נשארו ${this.grenades}`, 1.2); G.audio.mech('equip');
    }
    // ---- look
    const zoomK = G.camera.fov / this.fov;
    let dx = I.mx * sens * zoomK, dy = I.my * sens * zoomK;
    this.yaw -= dx; this.pitch = THREE.MathUtils.clamp(this.pitch - dy, -1.45, 1.45);
    this.lookDelta.x = dx / Math.max(dt, 1e-3) * 0.016; this.lookDelta.y = dy / Math.max(dt, 1e-3) * 0.016;
    // ---- stance
    if (I.hit('KeyC') || I.hit('ControlLeft')) this.setStance(this.stance === 1 ? 0 : 1);
    if (I.hit('KeyZ')) this.setStance(this.stance === 2 ? 0 : 2);
    if (I.hit('Space')) { if (this.stance > 0) this.setStance(0); else if (this.grounded) { this.vel.y = 4.6; this.grounded = false; G.audio.step(this.surface(), 0, 0, 0, 1.3, true); } }
    // ---- move
    const f = THREE.MathUtils.clamp((I.down('KeyW') ? 1 : 0) - (I.down('KeyS') ? 1 : 0) - I.joyY, -1, 1), s = THREE.MathUtils.clamp((I.down('KeyD') ? 1 : 0) - (I.down('KeyA') ? 1 : 0) + I.joyX, -1, 1);
    this.strafe = s;
    const wantSprint = I.down('ShiftLeft') && f > 0 && this.stance === 0 && !this.ads && this.stamina > 0.05;
    if (wantSprint && this.reloadT > 0 && this.cur) { /* sprinting keeps reloading */ }
    this.sprinting = wantSprint && this.grounded;
    let sp = SPEED[this.stance] * (this.sprinting ? 1.85 : 1) * (this.ads ? 0.55 : 1) * (f < 0 ? 0.8 : 1);
    if (I.down('AltLeft')) sp *= 0.45;   // walk slowly (quiet)
    _d.set(s, 0, -f); if (_d.lengthSq() > 1) _d.normalize();
    _d.applyAxisAngle(_v.set(0, 1, 0), this.yaw).multiplyScalar(sp);
    const acc = this.grounded ? 12 : 2.2;
    this.vel.x = damp(this.vel.x, _d.x, acc, dt); this.vel.z = damp(this.vel.z, _d.z, acc, dt);
    this.stamina = THREE.MathUtils.clamp(this.stamina + (this.sprinting ? -dt / 9 : dt / 6), 0, 1);
    // ---- integrate + collide
    const h = HEIGHT[this.stance], r = this.stance === 2 ? 0.4 : 0.33;
    let nx = this.pos.x + this.vel.x * dt, nz = this.pos.z + this.vel.z * dt;
    const res = ph.resolve(nx, nz, this.pos.y, h, r); nx = res.x; nz = res.z;
    const ground = ph.groundAt(nx, nz, this.pos.y);
    if (ground - this.pos.y > 0.5) { nx = this.pos.x; nz = this.pos.z; }   // too high a step: blocked
    this.pos.x = nx; this.pos.z = nz;
    const g = ph.groundAt(this.pos.x, this.pos.z, this.pos.y);
    if (this.grounded && this.vel.y <= 0 && this.pos.y - g < 0.45) { this.pos.y = damp(this.pos.y, g, 30, dt); this.vel.y = 0; }
    else {
      this.vel.y -= 9.81 * dt; this.pos.y += this.vel.y * dt;
      const ceil = ph.ceilAt(this.pos.x, this.pos.z, this.pos.y + 0.1); if (this.pos.y + h > ceil) { this.pos.y = ceil - h; this.vel.y = Math.min(0, this.vel.y); }
      if (this.pos.y <= g) { if (!this.grounded) { const k = Math.min(1, Math.max(0, (-this.vel.y - 2) / 8)); this.land = 0.25 + k; this.landedK = this.land; if (-this.vel.y > 12) this.hurt((-this.vel.y - 12) * 8); G.audio.step(this.surface(), 0, 0, 0, 1.6, true); } this.pos.y = g; this.vel.y = 0; this.grounded = true; }
      else this.grounded = false;
    }
    if (this.pos.y < g - 0.2) this.pos.y = g;
    this.hSpeed = Math.hypot(this.vel.x, this.vel.z);
    // footsteps
    const prev = this.stepPhase; this.stepPhase = (this.stepPhase + this.hSpeed * dt / (this.sprinting ? 2.8 : 1.6)) % 1;
    if (this.grounded && this.hSpeed > 0.5 && (Math.floor(prev * 2) !== Math.floor(this.stepPhase * 2))) G.audio.step(this.surface(), 0, 0, 0, (this.sprinting ? 1.2 : 0.8) * (I.down('AltLeft') ? 0.3 : 1) * (this.stance ? 0.6 : 1), true);
    // ---- lean (Q / E): only standing or crouched
    const wantLean = this.stance < 2 ? (I.down('KeyE') ? 1 : 0) - (I.down('KeyQ') ? 1 : 0) : 0;
    this.lean = damp(this.lean, wantLean, 8, dt);
    // ---- weapons
    this.weapons(dt);
    this.updateCamera(dt);
  }
  setStance(n) {
    if (n < this.stance) { const c = this.game.physics.ceilAt(this.pos.x, this.pos.z, this.pos.y + 0.2); if (this.pos.y + HEIGHT[n] > c) return; }
    this.stance = n; this.game.audio.step('sand', 0, 0, 0, 0.6, true);
  }
  surface() { const b = this.game.physics.near(this.pos.x, this.pos.z, this.pos.x, this.pos.z).find((b) => Math.abs(b.y + b.hy - this.pos.y) < 0.08); return b ? (b.mat === 'rock' ? 'sand' : b.mat) : 'sand'; }
  weapons(dt) {
    const G = this.game, I = G.input, W = this.W, A = this.ammo[this.cur], vm = G.vm;
    this.fireT -= dt; this.boltT -= dt;
    // switch
    const nx = (this.inv.indexOf(this.cur) + 1) % this.inv.length;
    const want = (G.ordersOpen || G.squadsOpen) ? -1 : I.hit('Digit1') ? 0 : I.hit('Digit2') ? 1 : I.hit('Digit3') && this.inv.length > 2 ? 2 : I.hit('KeyX') || (I.wheel && !I.mouse(2)) ? nx : -1;
    if (I.hit('KeyI') && !G.ordersOpen && !G.squadsOpen) G.armory?.toggle();   // the armoury: every weapon, in a list
    if (want >= 0 && this.inv[want] && this.inv[want] !== this.cur && !(G.ordersOpen || G.squadsOpen)) { this.cur = this.inv[want]; this.reloadT = 0; this.mode = 0; vm.equip(this.cur); this.fireT = 0.45; this.zoomIdx = 0; G.hud?.toast(WEAPONS[this.cur].name, this.inv.map((id, i) => (id === this.cur ? '▶ ' : '') + WEAPONS[id].short).join(' · '), 1.1); return; }
    if (I.hit('Equal') || I.hit('NumpadAdd')) G.stepZoom(1); if (I.hit('Minus') || I.hit('NumpadSubtract')) G.stepZoom(-1);
    if (I.hit('KeyB')) { this.mode = (this.mode + 1) % W.modes.length; G.audio.click(1800, 0.2); }
    // reload
    if ((I.hit('KeyR') || (A.mag === 0 && I.click(0))) && A.mag < W.mag && A.res > 0 && this.reloadT <= 0) { this.reloadT = W.reload; vm.reload(W.reload); G.audio.mech('magOut'); this._magIn = false; G.squad?.onPlayerReload?.(); }
    if (this.reloadT > 0) {
      this.reloadT -= dt;
      if (!this._magIn && this.reloadT < W.reload * 0.35) { this._magIn = true; G.audio.mech('magIn'); }
      if (this.reloadT <= 0) { const n = Math.min(W.mag - A.mag, A.res); A.mag += n; A.res -= n; G.audio.mech(W.type === 'sniper' ? 'boltSniper' : 'bolt'); }
    }
    // aim
    this.ads = I.mouse(2) && !(G.vm?.s.nade >= 0) && !this.sprinting && this.reloadT <= 0 && !(G.ordersOpen || G.squadsOpen);
    if (W.type === 'sniper' && this.ads && I.wheel) G.stepZoom(I.wheel < 0 ? 1 : -1);
    // hold breath while scoped (Shift)
    this.holdBreath = this.ads && (W.type === 'sniper' || W.type === 'dmr') && I.down('ShiftLeft') && this.breath > 0.02;
    this.breath = THREE.MathUtils.clamp(this.breath + (this.holdBreath ? -dt / 6 : dt / 4), 0, 1);
    // fire
    const auto = W.modes[this.mode] === 'AUTO', trig = auto ? I.mouse(0) : I.click(0);
    if (trig && !(G.ordersOpen || G.squadsOpen) && this.fireT <= 0 && this.reloadT <= 0 && this.boltT <= 0 && !this.sprinting && vm.s.equip < 0.2) {
      if (A.mag > 0) { this.fire(); A.mag--; this.fireT = 60 / W.rpm; if (W.bolt) { this.boltT = W.bolt; setTimeout(() => { vm.bolt(W.bolt * 0.9); G.audio.mech('boltSniper'); }, 250); } }
      else if (I.click(0)) G.audio.click(3500, 0.3, 0.02);
    }
  }
  fire() {
    const G = this.game, W = this.W, cam = G.camera;
    // spread: moving / stance / aim
    const mv = Math.min(1, this.hSpeed / 3.5), st = [1, 0.7, 0.45][this.stance];
    let spread = (this.ads ? W.aimSpread : W.spread) * (1 + mv * 3) * st * (this.grounded ? 1 : 3);
    if (this.ads && W.type === 'sniper') spread = W.aimSpread * (1 + mv * 40);
    const dir = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion);
    // third person: the camera is behind your shoulder, so the bullet leaves your eyes toward what the crosshair is on
    const eye = this.tpD > 0.3 && this.eyeW ? this.eyeW : cam.position;
    if (eye !== cam.position) { const c = cam.position, h = G.physics.ray(c.x, c.y, c.z, dir.x, dir.y, dir.z, 400), t = Math.max(8, h ? h.t : 400); dir.set(c.x + dir.x * t - eye.x, c.y + dir.y * t - eye.y, c.z + dir.z * t - eye.z).normalize(); }
    // the scope is zeroed: the barrel points up just enough for the bullet to drop onto the crosshair at the zero range
    const R = (W.type === 'sniper' || W.type === 'dmr') ? (this.zero || 300) : 100, drop = Math.atan((0.5 * 9.81 * (R / W.vel) ** 2) / R);
    dir.applyAxisAngle(new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion), drop);
    dir.x += (Math.random() - 0.5) * 2 * spread; dir.y += (Math.random() - 0.5) * 2 * spread; dir.z += (Math.random() - 0.5) * 2 * spread; dir.normalize();
    // the bullet starts at the eye (where you aim), the tracer at the muzzle
    const muzzle = (eye !== cam.position ? G.tpBody?.muzzle() : G.vm.muzzleWorld(cam)) || eye.clone();
    // every shot of yours shows: a streak from the barrel to the hit, slow enough to see (a sniper round a touch faster).
    // Looking through the sight, the streak starts a little below the line of sight, where the barrel is
    const trFrom = this.ads ? eye.clone().addScaledVector(dir, 1.2).add(new THREE.Vector3(0, -0.07, 0).applyQuaternion(cam.quaternion)) : muzzle;
    G.ballistics.fire({ from: eye.clone(), dir, W, owner: 'player', tracerFrom: trFrom, tracer: 1, trSpeed: W.type === 'sniper' ? 420 : 240 });
    G.audio.shot(W.sound, 0, 0, 0, true);
    G.vm.fire(W); this.shots++;
    // camera recoil
    const k = W.recoil * (this.ads ? 0.7 : 1) * [1, 0.8, 0.6][this.stance];
    this.recoilP += k; this.recoilY += (Math.random() - 0.45) * k * 0.6;
    G.alertNoise?.(cam.position, W.type === 'sniper' ? 380 : 220);
    G.post.U.uFlash.value = this.ads && W.type === 'sniper' ? 0 : 0.03;
  }
  updateCamera(dt) {
    const G = this.game, cam = G.camera, W = this.W;
    this.eye = damp(this.eye, EYE[this.stance], 9, dt);
    this.land = damp(this.land, 0, 5, dt);
    // recoil: a kick that springs back - the view always returns to where you were aiming, so a long burst
    // does not climb away (on a phone you cannot pull the aim down while firing)
    this.kickP = (this.kickP || 0) + this.recoilP; this.kickY = (this.kickY || 0) + this.recoilY; this.recoilP = this.recoilY = 0;
    const back = 1 - Math.exp(-dt * (this.fireT > -0.05 ? 9 : 14)); this.kickP -= this.kickP * back; this.kickY -= this.kickY * back;
    // scope sway: a slow drift while scoped (holding breath steadies it), more when tired
    let swX = 0, swY = 0;
    if (this.ads && W && (W.type === 'sniper' || W.type === 'dmr')) {
      const t = G.time, a = 0;   // no drift: the crosshair stays exactly where you put it (wanted on a phone)
      swX = (Math.sin(t * 0.9) + Math.sin(t * 2.3) * 0.4) * a; swY = (Math.sin(t * 1.3 + 1) + Math.cos(t * 0.7) * 0.6) * a;
    }
    // head bob (subtle: most of the motion is in the weapon)
    const ph = this.stepPhase * Math.PI * 2, bob = this.grounded ? Math.min(1, this.hSpeed / 4) * (this.ads ? 0.2 : 1) : 0;
    const leanX = this.lean * 0.42, leanRoll = -this.lean * 0.18;
    _v.set(Math.cos(this.yaw) * leanX, 0, -Math.sin(this.yaw) * leanX);
    // block leaning into walls
    if (Math.abs(this.lean) > 0.05) { const h = G.physics.ray(this.pos.x, this.pos.y + this.eye, this.pos.z, Math.sign(this.lean) * Math.cos(this.yaw), 0, -Math.sign(this.lean) * Math.sin(this.yaw), Math.abs(leanX) + 0.2); if (h) _v.multiplyScalar(Math.max(0, (h.t - 0.2) / Math.abs(leanX))); }
    cam.position.set(this.pos.x + _v.x, this.pos.y + this.eye - this.land * 0.12 + Math.abs(Math.sin(ph)) * 0.025 * bob, this.pos.z + _v.z);
    _e.set(this.pitch + swY + this.kickP - this.land * 0.035 + (this.grounded ? 0 : THREE.MathUtils.clamp(this.vel.y, -6, 5) * 0.003), this.yaw + swX + this.kickY, leanRoll + Math.sin(ph) * 0.004 * bob, 'YXZ'); cam.quaternion.setFromEuler(_e);
    (this.eyeW ||= new THREE.Vector3()).copy(cam.position);
    // pinch out (zoom under 1): the camera pulls back over your shoulder and you see yourself; aiming brings it back to your eyes
    const zm0 = this.zoomMul || 1, tpWant = this.downed ? 2.8 : zm0 < 0.95 && !this.ads && !this.dead ? 1.5 + (0.95 - zm0) / 0.55 * 2.5 : 0;
    this.tpD = damp(this.tpD || 0, tpWant, tpWant ? 6 : 14, dt); if (this.tpD < 0.02 && !tpWant) this.tpD = 0;
    if (this.tpD > 0.02) {
      const k = Math.min(1, this.tpD / 1.5), b = _v.set(0, 0, 1).applyQuaternion(cam.quaternion), r = new THREE.Vector3(1, 0, 0).applyQuaternion(cam.quaternion).setY(0).normalize();
      const off = b.multiplyScalar(this.tpD).addScaledVector(r, 0.55 * k); off.y += 0.25 * k + (this.stance === 2 ? 0.5 * k : 0);
      const L = off.length(); off.divideScalar(L);
      const h = G.physics.ray(cam.position.x, cam.position.y, cam.position.z, off.x, off.y, off.z, L + 0.3);
      cam.position.addScaledVector(off, h ? Math.max(0.05, h.t - 0.3) : L);
    }
    // field of view: aim zoom, sniper scope magnification, wider when sprinting
    let fov = G.settings.fov || 72;
    const zm = Math.max(1, this.zoomMul || 1);   // pinch / +- zoom (under 1 is the camera behind you, not a wider lens)
    if (this.ads && W) fov = W.type === 'sniper' ? fov / (this.scopeMag || 6) : (W.optic === 'acog' || G.loadout?.optic === 'acog' && this.cur === G.loadout.primary ? fov / 2.2 : fov / 1.25) / zm;
    else fov /= zm;
    if (this.sprinting) fov *= 1.06;
    this.fov = G.settings.fov || 72;
    cam.fov = damp(cam.fov, fov, this.ads && W.type === 'sniper' ? 20 : 10, dt); cam.updateProjectionMatrix();
    // is the camera in shade (for the first-person lighting)
    if ((this._shT = (this._shT || 0) - dt) < 0) { this._shT = 0.15; const L = G.sky.lightDir, p = cam.position; this._shade = G.physics.ray(p.x, p.y, p.z, L.x, L.y, L.z, 80) ? 1 : 0; }
    this.shade = damp(this.shade, this._shade || 0, 6, dt);
  }
  // state for the view model
  vmState() { return { ads: this.ads, sprinting: this.sprinting, stance: this.stance, lean: this.lean, strafe: this.strafe || 0, lookDelta: this.lookDelta, hSpeed: this.hSpeed, grounded: this.grounded, stepPhase: this.stepPhase, stamina: this.stamina, holdBreath: this.holdBreath, landedK: this.takeLanding(), vy: this.grounded ? 0 : this.vel.y, lowered: false }; }
  takeLanding() { const k = this.landedK; this.landedK = 0; return k; }   // a one-off kick for the weapon, not a state
}
