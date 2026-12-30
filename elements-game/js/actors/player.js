// The hero: movement (walk / run / sprint with stamina, jumping with momentum, coyote time, landing, stepping onto
// ledges and stairs, sliding off steep slopes, swimming, element movement: double jump and gliding on the wind, dashes,
// riding an earth pillar, walking on frozen water), health / energy, taking hits, casting from the equipped slots,
// interacting with people and things, and the element "stance" effects on the hands.
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, angleDiff, rand } from '../core/util.js';
import { ABILITIES, ELEMENTS, SPECIAL_OF, BASIC_OF, GRAND_OF, LADDER } from '../elements/defs.js';
import { impact } from './soldier.js';

const FINISHERS = new Set(['cone', 'aoe', 'storm', 'bolt']);   // big area spells; before any is learned the finisher is a heavy version of the basic shot
const WALK = 0.95, STROLL = 1.7, RUN = 3.2, SPRINT = 4.4, SWIM = 2.4, GRAV = 21, JUMP = 7.4;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _f = new THREE.Vector3(), _q0 = new THREE.Quaternion(), _up0 = new THREE.Vector3(0, 1, 0);

export class Player {
  constructor(game, char) {
    this.game = game; this.char = char; this.team = 'player'; this.isPlayer = true;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.vy = 0;
    this.state = 'ground'; this.grounded = true; this.coyote = 0; this.jumpsUsed = 0; this.jumpBuffer = 0;
    this.hp = 100; this.maxHp = 100; this.energy = 100; this.maxEnergy = 100; this.stamina = 100;
    this.cds = {}; this.shield = null; this.dash = null; this.ride = null; this.frostWalk = false;
    this.aiming = false; this.castFace = 0; this.speedFov = 0; this.walkToggle = false; this.lastHurt = 99;
    this.stepPhase = 0; this.iceTimer = 0; this.stanceT = 0; this.dead = false; this.combatT = 99; this.power = 1;
    this.gliding = false; this.gSpeed = 0; this.gGamma = 0; this.gSide = 0; this.iframes = 0; this.dodgeCd = 0; this.spin = null; this.spinA = 0; this.roll = null; this.dive = null; this.mount = null;
    char.footIK = true; char.ground = (x, z) => game.collision.groundAt(x, z, this.pos.y + 0.6);
  }
  get center() { return _c.copy(this.pos).setY(this.pos.y + 1.0); }
  get radius() { return 0.4; }
  place(x, z, yaw = 0) { if (this.mount) this.mount.dismount(true); this.pos.set(x, this.game.collision.groundAt(x, z, 1e9), z); this.yaw = yaw; this.vel.set(0, 0, 0); this.vy = 0; this.char.root.position.copy(this.pos); this.char.root.rotation.y = yaw; this.char.resetCloth?.(); }
  moveDir() { const v = _v2.set(this.vel.x, 0, this.vel.z); if (v.lengthSq() > 0.5) return v.normalize().clone(); return new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)); }
  faceAim(dir) { this.yaw = Math.atan2(dir.x, dir.z); this.castFace = 0.6; }
  launch(v) { if (this.ride === null) { this.vy = v; this.grounded = false; this.state = 'air'; } }
  // where the crosshair points: camera ray against targets, terrain and solids (with a little aim assist)
  aim() {
    const g = this.game, cam = g.camera, from = cam.position.clone(), dir = g.cam.dir(new THREE.Vector3());
    let best = null, bestA = 0.12;
    for (const t of g.hittables('player')) {
      const tp = t.center || t.pos, to = _v.copy(tp).sub(from), d = to.length(); if (d > 60 || d < 1) continue;
      const a = Math.acos(clamp(to.dot(dir) / d, -1, 1)); if (a < bestA * (1 + 6 / d)) { bestA = a; best = t; }
    }
    let point;
    if (best) point = (best.center || best.pos).clone();
    else {
      point = from.clone().addScaledVector(dir, 60);
      for (let t = 2; t < 60; t += 0.6) { const p = _v.copy(from).addScaledVector(dir, t); if (p.y < g.terrain.heightAt(p.x, p.z) || g.magic._solidAt(p, this)) { point = p.clone(); break; } }
    }
    const handFrom = this.pos.clone().setY(this.pos.y + 1.35);
    // if aiming at nothing in front of the player (camera looking down at them), aim forward instead
    const d = point.clone().sub(handFrom); if (d.dot(_f.set(Math.sin(this.yaw), 0, Math.cos(this.yaw))) < -0.5 && !this.aiming) point = handFrom.clone().add(_f.multiplyScalar(20));
    return { from: handFrom, dir: point.clone().sub(handFrom).normalize(), point, target: best };
  }
  hurt(dmg, el, dir) {
    if (this.dead || this.iframes > 0) return;   // mid-dodge
    if (this.game.guard?.blocks(dir)) return;   // the shield / the element sphere stopped it
    let k = 1; if (this.shield) k -= this.shield.k; if (this.game.progress.start === 'earth') k *= 0.85;
    const d = dmg * Math.max(0.1, k); this.hp -= d; this.lastHurt = 0; this.combatT = 0;
    this.game.hud?.hurt(d / this.maxHp); this.game.audio.play('hurt'); this.game.cam.shake = Math.max(this.game.cam.shake, 0.25);
    if (dir) { this.vel.addScaledVector(dir, 3); }
    // the blow shows: he reels back along it, and it bursts where it struck
    if (!this.mount) this.char.flinch?.(dir || new THREE.Vector3(-Math.sin(this.yaw), 0, -Math.cos(this.yaw)), 0.22 + Math.min(0.3, d * 0.012));
    try { impact(this.game, this.char.headPos.clone().setY(this.pos.y + 1.15), dir, el); } catch (e) { /* */ }
    if (this.hp <= 0) this.die();
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  die() {
    if (this.game.saga?.interceptDefeat?.()) return;   // a defeat the story turns into something else (the Avatar State wakes)
    if (this.mount) this.mount.dismount();
    this.dead = true; this.hp = 0; const sp = this.game.saga?.respawnPoint?.(); this.game.hud?.banner('איבדת את ההכרה…', sp ? 'The monks carry you back to the courtyard' : 'Rhea and the Keeper bring you back to Lumenreach'); this.game.audio.play('hurt');
    setTimeout(() => { const s = sp || this.game.village.spots.well; this.place(s.x + (sp ? 0 : 3), s.z + 3, 0); this.hp = this.maxHp; this.energy = this.maxEnergy; this.dead = false; this.game.companion?.inParty && this.game.companion.teleportNear(); this.game.companion2?.inParty && this.game.companion2.teleportNear(); }, 3000);
  }
  update(dt, input) {
    this._dt = dt; if (this.waveStream > 0) this.waveStream -= dt;
    const g = this.game, C = g.collision, T = g.terrain, ch = this.char, P = g.progress;
    if (!this.scripted && ch.noFootIK) ch.noFootIK = false;
    if (this.dead) { this.vel.set(0, 0, 0); ch.speed = 0; ch.update(dt, g.camera); return; }
    if (this.scripted) { this.vel.set(0, 0, 0); this.vy = 0; ch.speed = this.scriptSpeed || 0; ch.swimK = 0; ch.glideK = 0; ch.flyK = 0; ch.grounded = true; ch.noFootIK = true; ch.vy = 0; if (ch.model) ch.model.rotation.x = 0; ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw; ch.update(dt, g.camera); return; }   // a scene moves the hero by hand (sinking in the lake)
    const locked = g.uiBlocking || g.dialogue?.active || g.hud?.wheelOpen || g.cinema?.active;
    // ---------- input ----------
    let [mx, my] = locked ? [0, 0] : input.move();
    if (!this.flying && !this.gliding && (input.hit('ControlLeft') || input.hit('KeyZ'))) this.walkToggle = !this.walkToggle;
    const sprintHeld = !locked && (input.down('ShiftLeft') || input.down('ShiftRight') || input.touch.sprint);
    this.aiming = !locked && (input.mouse.right || input.touch.aim);
    const cy = g.cam.yaw, fwd = _f.set(-Math.sin(cy), 0, -Math.cos(cy)), right = _v.set(Math.cos(cy), 0, -Math.sin(cy));
    const wish = new THREE.Vector3().addScaledVector(fwd, my).addScaledVector(right, mx);
    const mag = Math.min(1, wish.length()); if (mag > 0.01) wish.normalize();
    if (this.mount) { this._riding(dt, input, locked, wish, mag, sprintHeld); return; }
    const inWater = this.state === 'swim';
    // walking is the default; the run button (or Shift) makes it a fast run
    const canSprint = sprintHeld && mag > 0.3;
    let target = inWater ? (canSprint ? SWIM * 1.6 : SWIM) : this.walkToggle ? WALK : canSprint ? SPRINT : STROLL;
    if (P.start === 'air' && !inWater) target *= 1.06;
    if (g.avatar?.active) target *= 1.35;   // Avatar State: faster, lighter
    if (g.guard?.rooted) target = 0; else if (g.guard?.shield) target *= 0.5;
    if (this.glider?.isOpen && !this.gliding) target *= 0.78;   // carrying the open glider   // standing behind a wall / walking slowly inside a ball
    target *= mag;
    if (canSprint && this.grounded) this.stamina = Math.max(0, this.stamina - dt * 14); else this.stamina = Math.min(100, this.stamina + dt * 18);
    // ---------- casting ----------
    if (!locked) {
      // two buttons only: POWER (click / the big button) casts the chosen spell, SPECIAL (R / its button) the element's special
      const T = input.touch;
      // POWER: a four-press combo for every element - two light shots, a rapid volley, then a heavy blow
      const airMode = P.airCombat();   // air combat mode: the glider slot is the wind blades
      this._gliderRule();
      if (!airMode && (input.hit('KeyF') || T.glider)) this.toggleGlider();
      if (!airMode && T.gliderMode) this.setGlider(T.gliderMode);
      const airB = !this.glider?.inHand && (this._airButtons(input, T) || this._waterButtons(input, T));   // air: four powers, one per power button (water: its own)
      if (!airB && (input.mouse.leftPressed || T.cast0)) { if (this.glider?.inHand) this._gliderCombo(); else this.powerCombo(); }
      // water: the ice on its own button (X): the sea freezes round the target
      this.iceCd = Math.max(0, (this.iceCd || 0) - dt);
      if (P.active === 'water' && P.el.water?.learned && !this.glider?.inHand && (input.hit('KeyX') || T.ice)) { if (this.iceCd <= 0) { this.iceCd = 2.2; this._waterMove('iceDiscs'); } }
      // the 4th air press waits a moment: let go quickly = the burst of wind to the sides (as before); hold it =
      // a storm of wind to every side for three seconds
      if (this.airHold) {
        const H = this.airHold, held = input.mouse.left || T.cast0Held; H.t += dt;
        if (H.t >= 0.32 && held) { this.airHold = null; this.stanceT = 3.5; this.combatT = 0; g.magic.airNova(this, this.aim(), { dur: 3 }); g.quests?.event('cast', { el: 'air' }); g.hud?.comboStep?.(4); this.lastPower = performance.now(); }
        else if (!held || H.t > 1.5 || P.active !== 'air') { this.airHold = null; if (P.active === 'air') { this._closing('air'); g.hud?.comboStep?.(4); this.lastPower = performance.now(); } }
      }
      if (input.hit('Tab') || T.element) { if (P.cycle(1)) { g.hud?.elementChanged(); this.stanceT = 1.5; g.audio.play('ui'); this.combo = 0; } }
      if (!(airB && P.airCombat()) && (input.hit('KeyR') || T.cast4)) { if (this.glider?.inHand) this._gliderDodge(mx); else { const id = SPECIAL_OF[P.active]; this.castId(id, true); } }   // also in the Avatar State: the element's own special (air = flight)   // the special always answers: no cost, no lock
      if ((input.hit('KeyB') || T.grand) && !this.glider?.inHand && !(P.active === 'air' && P.calm !== false)) this.castGrand();   // the great power of the element
      if (input.hit('KeyT') || T.avatar) g.avatar?.press();
      if ((input.hit('KeyV') || T.fly) && P.el.air?.learned) this.castId('flight', true);   // the flight button: any element
      // number keys pick a spell from the spell bar (1-9, 0 = tenth)
      // keys 1-4 pick the element (air, fire, earth, water), like the bar at the bottom
      ['air', 'fire', 'earth', 'water'].forEach((e, k) => { if (input.hit('Digit' + (k + 1))) g.hud?.pickElement?.(e); });
    }
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);
    this.iframes = Math.max(0, this.iframes - dt); this.dodgeCd = Math.max(0, this.dodgeCd - dt);
    this.energy = Math.min(this.maxEnergy, this.energy + dt * (this.combatT < 4 ? 6 : 11));
    this.lastHurt += dt; this.combatT += dt;
    if (this.lastHurt > 6) this.hp = Math.min(this.maxHp, this.hp + dt * (P.start === 'water' ? 4 : 2.5));
    if (this.frostWalk) { this.energy -= dt * 2.5; if (this.energy <= 0) { this.frostWalk = false; g.hud?.toast('האנרגיה נגמרה — שביל הקרח נעלם'); } }
    // ---------- horizontal velocity ----------
    const accel = this.grounded ? (target > 0.1 ? 11 : 13) : inWater ? 4 : 2.6;
    const hv = new THREE.Vector3(this.vel.x, 0, this.vel.z), want = wish.clone().multiplyScalar(target);
    if (this.state === 'glide') { want.copy(wish).multiplyScalar(8.5 * Math.max(0.6, mag)); if (mag < 0.1) want.set(Math.sin(this.yaw) * 7, 0, Math.cos(this.yaw) * 7); }
    hv.lerp(want, 1 - Math.exp(-accel * dt));
    if (this.dash) { hv.copy(this.dash.dir).multiplyScalar(this.dash.speed); this.dash.t -= dt; if (this.dash.el !== 'air' && !this.grounded) this.vy = Math.max(this.vy, 0); if (this.dash.el === 'air') this.vy = 0.5; if (this.dash.t <= 0) { hv.multiplyScalar(0.45); this.dash = null; } }
    this.vel.x = hv.x; this.vel.z = hv.z;
    // ---------- vertical ----------
    if (!locked && (input.hit('Space') || input.touch.jumpPressed)) this.jumpBuffer = 0.15; else this.jumpBuffer -= dt;
    const jumpHeld = !locked && (input.down('Space') || input.touch.jump);
    this.coyote = this.grounded ? 0.12 : this.coyote - dt;
    if (this.gliding) this._glide(dt, input, locked, wish, mag, sprintHeld, jumpHeld);
    else if (this.flying) this._fly(dt, input, locked, mx, my, sprintHeld);
    else if (this.ride) { this.pos.y = this.ride.y1; this.vy = 0; this.grounded = true; this.state = 'ground'; }
    else if (g.guard?.orb) {   // floating inside the element sphere
      const gy0 = C.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6), wy0 = T.waterAt(this.pos.x, this.pos.z), base = Math.max(gy0, wy0 ?? -1e9);
      this.pos.y = damp(this.pos.y, base + 1.1 + Math.sin(performance.now() * 0.002) * 0.08, 3, dt); this.vy = 0; this.grounded = false; this.state = 'air'; this.jumpBuffer = 0;
    }
    else if (inWater) {
      // float at the surface
      const wy = T.waterAt(this.pos.x, this.pos.z);
      this.vy = 0; if (wy !== null) this.pos.y = damp(this.pos.y, wy - 1.28, 6, dt);
      if (this.jumpBuffer > 0 && wy !== null) { this.jumpBuffer = 0; this.vy = 5.5; this.state = 'air'; this.grounded = false; this.pos.y = wy - 0.9; g.magic.splash(this.pos.clone().setY(wy), 0.6); }
    } else {
      if (this.jumpBuffer > 0 && (this.grounded || this.coyote > 0)) {
        this.jumpBuffer = 0; this.vy = (JUMP + (this.grounded && hv.length() > 6 ? 0.6 : 0)) * (g.avatar?.active ? 1.25 : 1); this.grounded = false; this.coyote = 0; this.jumpsUsed = 0; this.state = 'air'; this.jumpFrom = this.pos.y; this.jumpHold = 0; this.boosting = false;
        g.audio.play('jump', this.pos); this.char.landK = 0;
        if (this.glider?.isOpen) { this.vy = 9.5 * (g.avatar?.active ? 1.25 : 1); this.liftOff = 0.25; g.audio.play('airJump', this.pos); g.particles.emit({ pos: this.pos.clone(), count: 26, radius: 0.6, spread: 0.1, radial: 4, vel: new THREE.Vector3(0, -1, 0), life: [0.3, 0.6], size: [0.1, 0.8], color: 0xffffff, alpha: [0.55, 0], sprite: 'streak', drag: 3 }); g.vegetation.push(this.pos.x, this.pos.z, 3, 0.8); }
      }
      // (no second or third jump in mid-air any more: a jump is just a jump. Airbending is only ever the power buttons)
      // (holding jump no longer floats or launches flight: jumps are just jumps - flight is the Special button)
      if (this.state === 'glide') this.state = this.grounded ? 'ground' : 'air';
      { if (this.boosting && !jumpHeld) this.boosting = false; this.vy -= GRAV * dt * (this.vy < 0 ? 1.25 : jumpHeld ? 1 : 1.4); }   // snappier fall, variable jump height
    }
    this.liftOff = Math.max(0, (this.liftOff || 0) - dt);
    // the wings spread on the ground: you stay standing with it open - a jump then lifts you off on it and you glide
    if (this.glider?.justOpened) this.glider.justOpened = false;
    if (this.gliding && !this.glider?.isOpen) this._endGlide();   // wings folded in mid-air: you drop (and can fold right back out)
    if (this.spinHop && (this.grounded || this.jumpBuffer > 0 || this.mount || this.state === 'swim')) this.spinHop = false;   // the spin hop: no glide unless you ask for one
    if (this.glider?.isOpen && !this.spinHop && !this.gliding && !this.grounded && !this.flying && !this.mount && this.state !== 'swim' && this.vy < (this.liftOff > 0 ? -99 : 4)) this._startGlide();
    // ---------- integrate + collide ----------
    const prevY = this.pos.y, wasGrounded = this.grounded, fallV = this.vy;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vy * dt;
    // steep terrain pushes you down the slope
    const n = T.normalAt(this.pos.x, this.pos.z);
    if (this.grounded && n.y < 0.68 && !C.lastGround) { this.vel.x += n.x * 14 * dt; this.vel.z += n.z * 14 * dt; }
    C.resolve(this.pos, 0.36, 1.75, this.grounded ? 0.55 : 0.25);
    // world edge (the mountains)
    this.pos.x = Math.max(-4400, Math.min(4400, this.pos.x)); this.pos.z = Math.max(-4400, Math.min(4400, this.pos.z));   // the edge of the wide world (open sea)
    // frost walk: ice under the feet on water
    const wy = T.waterAt(this.pos.x, this.pos.z);
    if (this.frostWalk && wy !== null && this.pos.y >= wy - 0.6 && this.state !== 'swim') { this.iceTimer -= dt; if (this.iceTimer <= 0) { this.iceTimer = 0.18; this._ice(wy); } }
    let gy = C.groundAt(this.pos.x, this.pos.z, Math.max(prevY, this.pos.y) + 0.05, 0.55, 0.36);
    if (this.flying) {
      // flying: never below the ground; touching down slowly = landing
      const wyF = T.waterAt(this.pos.x, this.pos.z);
      if (this.pos.y < gy) this.pos.y = gy;
      const descending = this.flyV.y <= 0.3 && !(input.down('Space') || input.down('ShiftLeft') || input.touch.flyUp);
      if (wyF !== null && this.pos.y < wyF - 0.4) { this.flying = false; g.hud?.toast('נחתת במים'); }
      else if (this.pos.y - gy < 0.35 && descending && this.vy <= 0.3) this.land(true);
      else { this.grounded = false; this.state = 'fly'; }
    } else if (!this.ride) {
      if (this.pos.y <= gy + 0.02 && this.vy <= 0.5) {
        if (!this.grounded && this.state !== 'swim') { if (this.gliding) { this._endGlide(); this._land(Math.max(fallV, -7)); this.char.landK = 0.6; this.glider?.foldToStaff(); } else this._land(fallV); }
        // smooth step up onto ledges/stairs
        this.pos.y = gy - this.pos.y < 0.6 && gy > this.pos.y ? damp(this.pos.y, gy, 25, dt) : gy;
        if (this.pos.y < gy) this.pos.y = gy;
        this.vy = 0; this.grounded = true; if (this.state === 'air' || this.state === 'glide') this.state = 'ground';
      } else if (this.grounded && this.pos.y - gy < 0.45 && this.vy <= 0) { this.pos.y = gy; this.vy = 0; }      // stick to the ground going downhill / down steps
      else { this.grounded = false; if (this.state === 'ground') this.state = 'air'; }
    }
    // ledge vault: running into a waist-high edge lifts you onto it
    if (C.lastWall && mag > 0.5 && this.state !== 'swim') {
      const s = C.lastWall; C.lastWall = null; const top = s.y1;
      if (top - this.pos.y > 0.5 && top - this.pos.y < 1.6 && (s.type === 'b' || s.r > 0.6) && s.tag !== 'tree' && s.tag !== 'house') { const ahead = this.pos.clone().addScaledVector(wish, 0.6); if (C.groundAt(ahead.x, ahead.z, top + 0.1) >= top - 0.05) { this.vy = Math.sqrt(2 * GRAV * (top - this.pos.y + 0.3)); this.grounded = false; this.state = 'air'; this.char.pose = { kind: 'slam', k: 0.35, dur: 0.5 }; } }
    }
    // swimming
    if (wy !== null && !this.ride && !this.flying) {
      const depth = wy - gy;
      if (depth > 1.35 && this.pos.y < wy - 1.15 && !(this.frostWalk && this.pos.y >= wy - 0.3)) { if (this.gliding) this._endGlide(); if (this.glider && this.glider.state !== 'back') this.glider.forceStow(); if (this.state !== 'swim') { g.magic.splash(this.pos.clone().setY(wy), Math.min(1.5, 0.4 + Math.abs(this.vy) * 0.1)); } this.state = 'swim'; this.grounded = false; this.jumpsUsed = 0; }
      else if (this.state === 'swim' && (depth < 1.25)) { this.state = 'ground'; }
    } else if (this.state === 'swim') this.state = 'ground';
    // ---------- facing ----------
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.castFace -= dt;
    if (this.aiming || this.castFace > 0) { this.yaw = dampAngle(this.yaw, this.aiming ? g.cam.yaw + Math.PI : this.yaw, 16, dt); }
    else if (sp > 0.4 && !this.gliding) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), this.grounded ? 10 : 4, dt);
    // spinning with the glider (swings, spins, the spin leap)
    if (this.spin) { const S = this.spin; S.t += dt; const e = Math.min(1, S.t / S.dur), k = e * e * (3 - 2 * e); this.spinA = S.swing ? S.a * Math.sin(Math.PI * e) : S.a * k; if (e >= 1) { this.spin = null; this.spinA = 0; } }
    // ---------- character ----------
    ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw + this.spinA;
    const turn = this._lastYaw !== undefined ? angleDiff(this._lastYaw, this.yaw) / Math.max(dt, 1e-3) : 0; this._lastYaw = this.yaw;
    const air = this.flying || this.gliding; ch.turnLean = damp(ch.turnLean || 0, air ? clamp(-turn * sp * 0.03, -0.7, 0.7) : clamp(-turn * sp * 0.012, -0.18, 0.18), air ? 4 : 6, dt);   // banking into turns in flight
    if (this.roll) { const R = this.roll; R.t += dt; const e = Math.min(1, R.t / R.dur); ch.turnLean = R.s * Math.PI * 2 * e * e * (3 - 2 * e); if (e >= 1) { this.roll = null; ch.turnLean = 0; } }   // barrel roll
    ch.leanK = damp(ch.leanK, sp > RUN + 0.5 && this.grounded ? 0.12 : 0, 5, dt);
    ch.speed = this.state === 'swim' ? sp : this.grounded ? sp : sp;
    const hover = !!g.guard?.orb && !this.flying;   // floating calmly inside the element sphere: standing pose, arms down, no foot planting
    ch.grounded = this.grounded || this.state === 'swim' || hover; ch.footIK = !hover; ch.vy = hover ? 0 : this.vy;
    ch.swimK = damp(ch.swimK, this.state === 'swim' ? 1 : 0, 6, dt); if (ch.swimK < 0.01) ch.swimK = 0;
    ch.glideK = damp(ch.glideK, this.state === 'glide' ? 1 : 0, 6, dt); if (ch.glideK < 0.01) ch.glideK = 0;
    ch.flyK = damp(ch.flyK || 0, this.flying ? 1 : 0, 4, dt); if (ch.flyK < 0.01) ch.flyK = 0;
    ch.hangK = damp(ch.hangK || 0, this.gliding ? 1 : 0, 4.5, dt); if (ch.hangK < 0.005) ch.hangK = 0;   // hanging under the glider
    ch.hangDive = this.gliding ? -this.gGamma + (this.dive ? 0.4 : 0) : 0; ch.hangSpeed = this.gliding ? this.gSpeed : 0;
    ch.flySpeed = Math.hypot(this.vel.x, this.vel.z); ch.flyVy = this.vy;
    if (this.flying || this.gliding) ch.grounded = false;
    ch.vel = this.flying || this.gliding ? _fv.set(this.vel.x, this.vy, this.vel.z) : this.vel; ch.windV.set(g.sky.cur.wind * 3, 0, g.sky.cur.wind * 1.5);
    if (this.shield?.el === 'air') ch.windV.set(Math.sin(performance.now() * 0.01) * 8, 4, Math.cos(performance.now() * 0.01) * 8);
    ch.lookTarget = this.aiming ? this.aim().point : this.talkLook || g.lookAtForPlayer?.() || null;   // in a conversation: whoever is speaking
    ch.update(dt, g.camera);
    this.glider?.update(dt);   // after the body: the glider rides on the spine / sits in the hands
    this.speedFov = damp(this.speedFov, (sp > RUN + 1 ? 6 : 0) + (this.dash ? 10 : 0) + (this.state === 'glide' ? 8 : 0) + (this.flying ? Math.min(14, sp * 0.45) : 0) + (this.gliding ? Math.min(16, this.gSpeed * 0.5) : 0), 4, dt);
    // ---------- footsteps ----------
    if (this.grounded && sp > 0.5) {
      const ph = ch.phase, prev = this.stepPhase; this.stepPhase = ph;
      if ((prev < 0.5 && ph >= 0.5) || (prev > ph)) {
        const surf = T.surfaceAt(this.pos.x, this.pos.z), onWood = C.lastGround && /pier|plaza|dais|shrine|house|bench/.test(C.lastGround.tag || '');
        if (wy !== null && wy > this.pos.y - 0.4) { g.audio.play('stepWater', this.pos); g.water.ripple(this.pos.x, this.pos.z, 0.5); g.particles.emit({ pos: this.pos.clone().setY(wy), count: 6, spread: 0.15, velSpread: 1, vel: new THREE.Vector3(0, 1.6, 0), life: [0.3, 0.6], size: [0.06, 0.03], color: 0xdff0ff, alpha: [0.8, 0], sprite: 'drop', gravity: 9, exact: true }); }
        else g.audio.play('step', null, onWood ? 2 : surf);
        if (sp > RUN && (surf === 2.2 || surf === 3)) g.particles.emit({ pos: this.pos.clone(), count: 2, spread: 0.2, vel: new THREE.Vector3(0, 0.4, 0), life: [0.6, 1.2], size: [0.3, 0.9], color: surf === 3 ? 0xc8b48a : 0x8a7a62, alpha: [0.35, 0], sprite: 'dust', drag: 2, exact: true });
      }
    } else if (this.state === 'swim' && sp > 0.3) { const ph = ch.phase, prev = this.stepPhase; this.stepPhase = ph; if (prev > ph || (prev < 0.5 && ph >= 0.5)) { g.audio.play('swimStroke', this.pos); g.water.ripple(this.pos.x, this.pos.z, 0.7); } }
    // ---------- element stance (effects on the hands) ----------
    this.stanceT = Math.max(0, this.stanceT - dt);
    if ((this.stanceT > 0 || this.aiming || this.combatT < 3) && !inWater) this._stance(dt);
    g.vegetation.grassU && (g.vegetation.grassU.uPlayer.value.copy(this.pos));
  }
  // AIR (combat mode, picked with the Air button): Power = push, the flight slot = vortex, the glider slot = wind
  // blades, the button beside Jump = the great wave. The air ball (Q / its button) stays the shield.
  // Returns false in normal mode, while flying, or for any other element (their buttons are untouched).
  // water in combat: Power = two big whips, then a torrent, then spouts from the ground; two more buttons: the whirlpool
  // (G) and the tidal wave (C); the ice button throws discs of ice
  _waterButtons(input, T) {
    const g = this.game, P = g.progress; if (!P.waterCombat()) return false;
    if (input.mouse.leftPressed || T.cast0) {
      const now = performance.now(); this.combo = this.lastPower && now - this.lastPower < 1300 ? this.combo % 4 + 1 : 1; this.lastPower = now;
      if (this.combo <= 2) { this.bigWater = true; this.castId('water_whip', true); } else this._waterMove(this.combo === 3 ? 'waterTorrent' : 'waterSpouts'); g.hud?.comboStep?.(this.combo); }
    this.wCd = Math.max(0, (this.wCd || 0) - (this._dt || 0.016)); this.tCd = Math.max(0, (this.tCd || 0) - (this._dt || 0.016));
    if ((input.hit('KeyG') || T.cast3) && this.wCd <= 0) { this.wCd = 1.6; this._waterMove('waterWhirl'); }
    if ((input.hit('KeyC') || T.cast5) && this.tCd <= 0) { this.tCd = 3.5; const A = ABILITIES.tidal_wave, aim = this.aim(); this.power = g.progress.power('water_whip') * (g.avatar?.active ? 2.1 : 1) * 1.2; this.faceAim(aim.dir); this.stanceT = 2.5; this.combatT = 0; if (this.char) this.char.pose = { kind: 'push', k: 0, dur: 0.9, aim: aim.dir.clone() }; g.magic._tidal_wave(this, A, aim); g.progress.useAbility('water'); g.quests?.event('cast', { el: 'water' }); }
    return true;
  }
  _waterMove(fn) {
    const g = this.game, M = g.magic, av = !!g.avatar?.active; this.power = g.progress.power('water_whip') * (av ? 2.1 : 1) * 1.25; this.avatarCast = av; this.fxK = av ? 1.5 : 1;
    const aim = this.aim(); this.faceAim(aim.dir); this.stanceT = 2.5; this.combatT = 0;
    M[fn](this, aim); g.progress.useAbility('water'); g.quests?.event('cast', { el: 'water' }); if (av) M.avatarAccent?.(this, 'water');
  }
  _airButtons(input, T) {
    const P = this.game.progress; if (!P.airCombat()) { this.waveHold = null; return false; }   // the same four powers on the ground and in flight
    if (input.mouse.leftPressed || T.cast0) {   // two pushes, then the twisters, then the sky falls
      const now = performance.now(); this.combo = this.lastPower && now - this.lastPower < 1300 ? this.combo % 4 + 1 : 1; this.lastPower = now;
      if (this.combo <= 2) this.castId('air_push'); else this._closing('air'); this.game.hud?.comboStep?.(this.combo); }
    if (input.hit('KeyR') || T.cast4) this.castId('air_vortex');
    if (input.hit('KeyF') || T.cast5) this.castId('wind_blades');
    // the great wave: a tap = one big wave; held = a steady stream of wind for three seconds
    if ((input.hit('KeyX') || T.cast3) && !this.waveHold && !(this.waveStream > 0)) this.waveHold = { t: 0 };
    if (this.waveHold) { const H = this.waveHold, held = input.down('KeyX') || T.cast3Held; H.t += this._dt || 0.016;
      if (held && H.t >= 0.3) { this.waveHold = null; this.waveStream = 3; this.stanceT = 3.5; this.combatT = 0; this.game.magic.airWaveStream(this, 3); this.game.quests?.event('cast', { el: 'air' }); }
      else if (!held) { this.waveHold = null; this.castId('air_wave'); } }
    return true;
  }
  powerCombo() {
    if (this.airHold) return;   // still deciding tap / hold on the 4th air press
    const g = this.game, P = g.progress, el = P.active, now = performance.now();
    this.combo = this.lastPower && now - this.lastPower < 1300 ? this.combo % (el === 'water' ? 3 : 4) + 1 : 1; this.lastPower = now;
    const basic = BASIC_OF[el], aim = this.aim();
    if (this.combo <= 2) { this.bigWater = false; this.castId(basic, true); }
    // water: three whips - two plain ones and a third a size bigger (the ice has its own button beside this one; the
    // whip itself reads the flag when it leaves the hand, a moment later)
    else if (el === 'water') { this.bigWater = true; this.castId(basic, true); }
    // (up in the air too: the third power is a volley straight ahead, not a whirl around the hero)
    else if (this.combo === 3) { this._closing(el); this.cds[basic] = 0; }
    else if (el !== 'air') { this._closing(el); this.cds[basic] = 0; }
    else {
      // air: a huge burst of wind to every side
      if (el === 'water') { this.stanceT = 2.5; this.combatT = 0; g.magic.waterFall(this, aim); g.quests?.event('cast', { el }); g.hud?.comboStep?.(4); return; }   // water: a great waterfall from both hands
      if (el === 'air') { this.airHold = { t: 0 }; if (this.char) this.char.pose = { kind: 'raise', k: 0, dur: 0.4 }; return; }   // tap or hold: decided over the next frames (see update)
      // the finisher: the strongest attack spell this element has learned (each new spell makes it bigger)
      const fin = [...LADDER[el]].reverse().find((id) => P.known[id] && id !== basic && FINISHERS.has(ABILITIES[id].kind));
      if (fin) { this.castId(fin, true); g.hud?.comboStep?.(4); return; }
      if (el === 'air') this.airHeavy = true; else if (el === 'water') { this.castId('tidal_wave', true); g.hud?.comboStep?.(4); return; } else this.bigShot = true;
      this.castId(basic, true);
    }
    g.hud?.comboStep?.(this.combo);
  }
  // the last two presses of the Power combo: each element's two great closing moves (see elements/grand.js)
  _closing(el) {
    const g = this.game, M = g.magic, av = !!g.avatar?.active; if (this.state === 'swim' && el !== 'water') { g.hud?.toast('אי אפשר להטיל את זה בזמן שחייה'); return; }
    const id = BASIC_OF[el]; this.power = g.progress.power(id) * (av ? 2.1 : 1); this.avatarCast = av; this.fxK = av ? 1.5 : 1;
    const aim = this.aim(); this.faceAim(aim.dir); this.stanceT = 2.5; this.combatT = 0; g.cam.wideT = this.combo === 3 ? 0.9 : 2.1;
    M[{ earth: ['earthTowers', 'earthRing'], fire: ['firePillars', 'fireWhirl'], water: ['waterSpouts', 'waterFreeze'], air: ['airTwisters', 'airFall'] }[el][this.combo === 3 ? 0 : 1]](this, aim);
    g.progress.useAbility(el); g.quests?.event('cast', { el }); if (av) M.avatarAccent(this, el);
  }
  // the great power (its own button): ready again after a few breaths
  castGrand() {
    const g = this.game, el = g.progress.active, id = GRAND_OF[el], now = performance.now(), CD = g.avatar?.active ? 2600 : 4500;
    if (now < (this.grandAt || 0)) return; if (this.state === 'swim' && el !== 'water') { g.hud?.toast('אי אפשר להטיל את זה בזמן שחייה'); return; }
    g.cam.wideT = { earth: 2.5, fire: 2.3, water: 3.2, air: 4 }[el]; this.castId(id, true); this.grandAt = now + CD; g.hud?.grandCool?.(CD);
  }
  switchMode() {
    const g = this.game, P = g.progress;
    P.toggleMode(); g.hud?.modeChanged(); this.stanceT = 2; g.audio.play('uiOpen');
    // a short flourish in the element's colour so the change is felt
    this.char.pose = { kind: P.activeMode === 'special' ? 'raise' : 'shield', k: 0, dur: 0.45 };
    g.magic.modeFlourish(this, P.active, P.activeMode);
  }
  // ---------- flight (air, special mode) ----------
  takeOff() {
    this.flying = true; this.grounded = false; this.state = 'fly'; this.ride = null; this.dash = null;
    this.flyV = new THREE.Vector3(this.vel.x, Math.max(6, this.vy), this.vel.z); this.flyDist = 0; this.descending = false;
  }
  land(soft) {
    if (!this.flying) return; this.flying = false; this.flyV?.set(0, 0, 0); this.superJump = true; this.jumpFrom = null; this.jumpBuffer = 0;   // no fall damage after flying
    if (soft && this.pos.y - this.game.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5) < 0.5) { this.grounded = true; this.state = 'ground'; this.vy = 0; this._land(-4); this.game.magic.landing(this); }
    else { this.state = 'air'; this.grounded = false; }
  }
  _fly(dt, input, locked, mx, my, sprintHeld) {
    const g = this.game, cy = g.cam.yaw, cp = g.cam.pitch - 0.3;   // the follow camera looks a little down: level flight when it rests
    const look = _v2.set(-Math.sin(cy) * Math.cos(cp), -Math.sin(cp), -Math.cos(cy) * Math.cos(cp)).normalize();
    const right = new THREE.Vector3(Math.cos(cy), 0, -Math.sin(cy));
    // flying at full speed is the normal flight now (no need to hold sprint)
    const boost = !locked && my > 0.1;
    const speed = 17;
    const want = new THREE.Vector3().addScaledVector(look, my).addScaledVector(right, mx);
    if (want.lengthSq() > 1) want.normalize(); want.multiplyScalar(speed);
    // controls in the air: sprint (Shift / the sprint button) or Space = UP, the jump button (touch) / Ctrl / Z = DOWN
    // holding up climbs (faster the longer it is held); holding down dives; a short tap on down floats you gently down to land
    const up = !locked && (input.down('Space') || input.down('ShiftLeft') || input.down('ShiftRight') || input.touch.flyUp);
    const down = !locked && (input.touch.jump || input.down('ControlLeft') || input.down('KeyZ'));
    if (up) { this.upHold = (this.upHold || 0) + dt; this.descending = false; } else this.upHold = 0;
    if (down) this.downHold = (this.downHold || 0) + dt;
    else { if (this.downHold > 0 && this.downHold < 0.22) this.descending = true; this.downHold = 0; }
    if (up) { want.x *= 0.55; want.z *= 0.55; want.y = lerp(3, 8, clamp(this.upHold / 1.2, 0, 1)); }
    else if (down && this.downHold >= 0.22) { want.x *= 0.6; want.z *= 0.6; want.y = -lerp(4, 10, clamp((this.downHold - 0.22) / 1, 0, 1)); this.descending = false; }
    else if (this.descending) want.y = Math.min(want.y, -3.2);
    this.liftT = (this.liftT || 0) - dt;
    if (this.liftT <= 0) this.flyV.lerp(want, 1 - Math.exp(-2.4 * dt));
    const idle = want.lengthSq() < 0.1;
    this.vel.x = this.flyV.x; this.vel.z = this.flyV.z; this.vy = this.flyV.y + (idle ? Math.sin(performance.now() * 0.0025) * 0.25 : 0);
    // ceiling: the air thins out high above the valley
    const top = g.terrain.heightAt(this.pos.x, this.pos.z) + 3000;   // no real ceiling: hold jump and keep rising
    if (this.pos.y > top) { if (this.vy > 0) { this.vy = 0; this.flyV.y = Math.min(0, this.flyV.y); } this.pos.y = damp(this.pos.y, top, 4, dt); }
    // touching the ground while coming down = landing
    const gy = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    // coming down near the ground: slow to a soft touch-down on a cushion of air
    const agl = this.pos.y - gy;
    if (this.vy < 0 && agl < 5) { const lim = -lerp(0.9, 4, clamp(agl / 5, 0, 1)); if (this.flyV.y < lim) this.flyV.y = damp(this.flyV.y, lim, 6, dt); this.vy = Math.max(this.vy, lim); if (agl < 2.5 && Math.random() < 0.5) g.particles.emit({ pos: _v.set(this.pos.x, gy + 0.1, this.pos.z), count: 3, spread: 0.6, radial: 3, vel: new THREE.Vector3(0, 0.4, 0), life: [0.5, 0.9], size: [0.3, 1.4], color: 0xd8d0c0, alpha: [0.3, 0], sprite: 'dust', drag: 2 }); if (agl < 2.5) g.vegetation.push(this.pos.x, this.pos.z, 3, 0.6); }
    if (this.liftT <= 0 && this.vy <= 0.5 && agl < 0.25) { this.descending = false; this.land(true); return; }
    this.flyDist += Math.hypot(this.vel.x, this.vel.z, this.vy) * dt;
    if (this.flyDist > 25) { g.progress.trial('air.special', Math.floor(this.flyDist)); this.flyDist -= Math.floor(this.flyDist); }
    if (!locked && this.vel.lengthSq() > 1) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 6, dt);
    g.magic.flightFx(this, boost, dt);
  }
  // ---------- riding the bison ----------
  // the bison carries you: you sit in the driver's seat, steer it, can still throw your element's basic spell
  _riding(dt, input, locked, wish, mag, sprintHeld) {
    const g = this.game, B = this.mount, ch = this.char, P = g.progress, T = input.touch;
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);
    this.energy = Math.min(this.maxEnergy, this.energy + dt * 11); this.stamina = Math.min(100, this.stamina + dt * 18); this.lastHurt += dt; this.combatT += dt; this.iframes = 0;
    if (this.lastHurt > 6) this.hp = Math.min(this.maxHp, this.hp + dt * 2.5);
    if (!locked) {
      if (!this._airButtons(input, T) && (input.mouse.leftPressed || T.cast0)) { const id = BASIC_OF[P.active]; if (id) this.castId(id); }   // in the saddle too: the four air powers
      if (input.hit('Tab') || T.element) { if (P.cycle(1)) { g.hud?.elementChanged(); g.audio.play('ui'); } }
      if (input.hit('KeyF')) this.bisonRun = !this.bisonRun;   // the glider's button (F) makes the bison run
      if (input.hit('KeyT') || T.avatar) g.avatar?.press();
    }
    const jumpHeld = !locked && (input.down('Space') || T.jump), jumpPressed = !locked && (input.hit('Space') || T.jumpPressed);
    const boarding = this.boardT < 1;
    const tUp = !locked && !!input.touch.flyUp, tUpP = tUp && !this._tUpPrev; this._tUpPrev = tUp;   // touch: sprint = up, jump = down
    B.drive(dt, { wish, mag: boarding ? 0 : mag, sprint: (sprintHeld && !input.touch.flyUp) || !!this.bisonRun, run: !!this.bisonRun, jumpHeld: !boarding && (jumpHeld || tUp), jumpPressed: !boarding && (jumpPressed || tUpP), down: !locked && (input.down('ControlLeft') || input.down('KeyZ') || input.touch.flyDown), camPitch: g.cam.pitch });
    // climbing up: a hop up the flank onto the seat, then sitting down
    const seat = B.seatWorld(0, _v2);
    B.seats[0].getWorldQuaternion(_q0);
    if (boarding) {
      this.boardT = Math.min(1, this.boardT + dt / 0.85); const e = this.boardT * this.boardT * (3 - 2 * this.boardT);
      this.pos.lerpVectors(this.boardFrom, seat, e); this.pos.y += Math.sin(Math.PI * e) * 1.4; ch.grounded = e > 0.9; ch.vy = e < 0.5 ? 6 : -3; ch.speed = 0;
      if (this.boardT >= 1) { g.audio.play('land', this.pos, 0.5); this._sitT = 0; }
      this.yaw = dampAngle(this.yaw, B.yaw, 8, dt); ch.root.quaternion.setFromAxisAngle(_up0, this.yaw);
      if (e > 0.7) ch.play('sit', 0.25);
    } else {
      ch.play('sit', 0.25); ch.grounded = true; ch.vy = 0; ch.speed = 0;
      // the sitting clip is a recorded idle (someone shifting on a chair): in the saddle it is held still once he has sat down
      ch.stillClip = this._sitT > 0.7 ? 'sit' : null;
      // hips on the cushion: keep measuring where the sitting clip puts the hips and cancel it out
      const off = ch._sitOff ||= new THREE.Vector3(0, 0.55, -0.1);
      // measured only while settling into the saddle; then frozen, so casting, turning or a hit never slides him on the seat
      this._sitT = (this._sitT || 0) + dt;
      if (ch.overrideW > 0.9 && this._sitT < 1.4 && !ch.pose) { const h = ch.bones.hips.getWorldPosition(_v); ch.root.worldToLocal(h); off.lerp(h, Math.min(1, dt * 4)); }
      ch.root.quaternion.copy(_q0); this.yaw = B.yaw;
      this.pos.copy(seat).sub(_v.set(off.x, off.y - 0.06, off.z).applyQuaternion(_q0));
    }
    this.vel.copy(B.vel); this.vy = B.vy; this.grounded = !B.air; this.state = 'ride'; this.flying = false; this.gliding = false;
    ch.root.position.copy(this.pos); ch.flyK = 0; ch.hangK = 0; ch.turnLean = 0; ch.vel = this.vel;
    ch.update(dt, g.camera);
    this.glider?.update(dt);
    const sp = B.vel.length(); this.speedFov = damp(this.speedFov, B.air ? Math.min(14, sp * 0.4) : sp > 9 ? 5 : 0, 3, dt);
  }
  // the bison moves after him in the frame: put him back on the seat where it is now (otherwise he slid back on it
  // the faster it flew - a frame's travel behind)
  _reseat() {
    const B = this.mount, ch = this.char, off = ch?._sitOff; if (!B || !off || this.state !== 'ride' || (this.boardT ?? 1) < 1 || this.dead) return;
    const seat = B.seatWorld(0, _v2); B.seats[0].getWorldQuaternion(_q0);
    this.pos.copy(seat).sub(_v.set(off.x, off.y - 0.06, off.z).applyQuaternion(_q0)); ch.root.position.copy(this.pos); ch.root.quaternion.copy(_q0);
  }
  // ---------- the glider ----------
  toggleGlider() {
    const g = this.game, G = this.glider; if (!G || this.dead || !g.progress.gliderOK()) return;
    if (this.mount) { g.hud?.toast('אי אפשר לפתוח את הדאון בזמן רכיבה'); return; }
    if (this.state === 'swim') { g.hud?.toast('אי אפשר לפתוח את הדאון במים'); return; }
    const fromFlight = G.state === 'back' && this.flying;
    if (fromFlight) this.land(false);   // from air-flight straight onto the open glider (no staff step)
    const quick = !this.grounded || this.combatT < 4;            // in a fight or in the air it comes out fast
    if (G.toggle(quick, fromFlight) && G.state === 'stow' && this.gliding) this._endGlide();
  }
  // the glider switch on the button: swipe left = staff, right = open, tap (the middle) = away on the back
  // leaving the Normal button with the glider out: it goes away; in mid-air your own flight carries on from the wing
  _gliderRule() {
    const G = this.glider; if (!G || G.state === 'back' || this.game.progress.gliderOK()) return;
    const air = this.gliding; if (air) this._endGlide(); G.forceStow(); this.spinHop = false;
    if (air && this.game.progress.el.air?.learned) this.takeOff();
  }
  setGlider(m) {
    const g = this.game, G = this.glider; if (!G || this.dead || !g.progress.gliderOK()) return;
    if (this.mount) { g.hud?.toast('אי אפשר לפתוח את הדאון בזמן רכיבה'); return; }
    if (this.state === 'swim' && m !== 'back') { g.hud?.toast('אי אפשר לפתוח את הדאון במים'); return; }
    if (m === 'back' && G.mode === 'back') { g.hud?.toast('גלול/י את כפתור הדאון: שמאלה = מקל · ימינה = דאון פתוח'); return; }
    if (m === 'open' && this.flying) this.land(false);   // from air-flight straight onto the glider
    G.setMode(m, !this.grounded || this.combatT < 4);
  }
  _startGlide() {
    const h = Math.hypot(this.vel.x, this.vel.z);
    this.gliding = true; this.state = 'glider'; this.grounded = false; this.dash = null;
    this.gHead = h > 1 ? Math.atan2(this.vel.x, this.vel.z) : this.yaw; this.gSpeed = Math.max(9, h + 3); this.gGamma = clamp(Math.atan2(this.vy, Math.max(1, h)), -0.5, 0.45); this.gSide = 0;
    this.game.audio.play('glide', this.pos);
  }
  _endGlide() { this.gliding = false; this.dive = null; this.roll = null; if (this.state === 'glider') this.state = this.grounded ? 'ground' : 'air'; }
  // glider flight: you fly where you steer; the glide angle follows the camera (look down = dive and speed up,
  // look up = climb and slow down), jump = an updraft of air under the wings, run = a gust behind you, Ctrl/Z = dive
  _glide(dt, input, locked, wish, mag, sprintHeld, jumpHeld) {
    const g = this.game, av = !!g.avatar?.active;
    if (!locked && mag > 0.2) { const want = Math.atan2(wish.x, wish.z), d = Math.atan2(Math.sin(want - this.gHead), Math.cos(want - this.gHead)); this.gHead += clamp(d, -1, 1) * Math.min(1, dt * 2.6); }
    const diveKey = !locked && (input.down('ControlLeft') || input.down('KeyZ') || input.touch.flyDown);
    if (input.touch.flyUp) jumpHeld = true;   // touch: sprint = up (an updraft)
    let gt = clamp(-(g.cam.pitch - 0.28) * 0.95, -0.8, 0.32) - (diveKey ? 0.5 : 0);
    if (this.dive) { this.dive.t += dt; gt = -1.1; }
    if (this.gSpeed < 7.5) gt = Math.min(gt, -0.4);   // too slow: the nose drops (no stalling in mid-air)
    this.gGamma = damp(this.gGamma, gt, this.dive ? 5 : 2.4, dt);
    const updraft = jumpHeld && !locked && this.energy > 1 && !this.dive, gust = sprintHeld && !locked && this.energy > 1 && !this.dive;
    if (updraft) { this.energy -= dt * 7; if (Math.random() < 0.5) g.particles.emit({ pos: this.pos.clone().add(_v2.set(0, 0.6, 0)), count: 2, spread: 0.6, vel: new THREE.Vector3(0, 4, 0), life: [0.3, 0.5], size: [0.05, 0.7], color: 0xffffff, alpha: [0.4, 0], sprite: 'streak', exact: true }); }
    if (gust) this.energy -= dt * 6;
    const acc = -9.8 * Math.sin(this.gGamma) - 0.0042 * this.gSpeed * this.gSpeed + (gust ? 9 : 0) + (av ? 2 : 0);
    this.gSpeed = clamp(this.gSpeed + acc * dt, 5, this.dive ? 34 : 28);
    const hs = this.gSpeed * Math.cos(this.gGamma);
    this.gSide = damp(this.gSide, 0, 3, dt);
    const fx = Math.sin(this.gHead), fz = Math.cos(this.gHead);
    this.vel.x = fx * hs + fz * this.gSide; this.vel.z = fz * hs - fx * this.gSide;
    this.vy = this.gSpeed * Math.sin(this.gGamma) - 0.55 + (updraft ? 7.5 : 0);
    this.yaw = dampAngle(this.yaw, this.gHead, 8, dt);
    // the air thins out high above the land
    const top = g.terrain.heightAt(this.pos.x, this.pos.z) + (av ? 150 : 60);
    if (this.pos.y > top && this.vy > 0) this.vy = 0;
    // the dive strike: a plunge that ends in a blast of wind on the ground, and you swoop back up
    const gy = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (this.dive && (this.pos.y - gy < 1.4 || this.dive.t > 2.2)) {
      if (this.pos.y - gy < 1.4) { const pw = (ABILITIES.air_blast.dmg || 10) * (g.progress.power('air_blast') || 1) * (av ? 2.1 : 1); g.magic.windRing(this, 5.2, pw * 2.4, 14, 5); g.cam.shake = Math.max(g.cam.shake, 0.5); }
      this.dive = null; this.gGamma = 0.55; this.gSpeed = Math.max(this.gSpeed * 0.75, 16);
    }
    this.grounded = false; this.state = 'glider';
  }
  // the Power button with the glider open: on the ground staff swings, a spin and a spin leap; in the air wind
  // blasts from the glider's nose and, on the fourth press, a dive strike
  _gliderCombo() {
    const g = this.game, P = g.progress, now = performance.now(), av = !!g.avatar?.active;
    if (this.glider.busy) return;
    this.combo = this.lastPower && now - this.lastPower < 1300 ? this.combo % 4 + 1 : 1; this.lastPower = now;
    const aim = this.aim(), pw = (ABILITIES.air_blast.dmg || 10) * (P.power('air_blast') || 1) * (av ? 2.1 : 1);
    this.combatT = 0; this.stanceT = 2;
    if (this.gliding) {
      if (this.combo < 4) { g.magic.gliderBolt(this, aim, pw * 1.1); }
      else { this.dive = { t: 0 }; this.gSpeed = Math.max(this.gSpeed, 22); g.audio.play('airBlast', this.pos); }
    } else if (this.combo <= 2) {
      const s = this.combo === 1 ? 1 : -1; this.faceAim(aim.dir); this.spin = { t: 0, dur: 0.34, a: s * 1.5, swing: true };
      if (!this.grounded && this.state !== 'swim') this.vy = Math.max(this.vy, 0.5);   // striking in mid-air: a short hang in the swing
      g.audio.play('gliderSwing', this.pos); g.magic.later(0.1, () => g.magic.gliderSlash(this, aim.dir, s, pw * 1.25));
    } else if (this.combo === 3) {
      this.spin = { t: 0, dur: 0.5, a: Math.PI * 2 }; if (!this.grounded && this.state !== 'swim') this.vy = Math.max(this.vy, 1); g.audio.play('gliderSwing', this.pos); g.magic.later(0.16, () => g.magic.windRing(this, 3.9, pw * 1.5, 10, 2));
    } else if (!this.glider.isOpen) {
      // folded staff: a whirling finisher - on the ground a hop, in the air it holds you up for a moment (no flying)
      this.spin = { t: 0, dur: 0.55, a: Math.PI * 3 };
      if (this.grounded) { this.vy = 7 * (av ? 1.2 : 1); this.grounded = false; this.state = 'air'; } else this.vy = Math.max(this.vy, 2.5);
      g.audio.play('gliderSwing', this.pos); g.magic.windRing(this, 4.6, pw * 2, 12, 4);
    } else {
      // the spin leap: a whirl that throws everyone back and carries you up into the air, already gliding
      // on the ground: a spinning hop straight up that lands where it started (it used to throw you up into a glide
      // and carry you off - off the Sanctum's terraces); tap jump in the air to open into a glide from it
      const onGround = this.grounded;
      this.spin = { t: 0, dur: 0.6, a: Math.PI * 3 }; this.vy = (onGround ? 8 : 12.5) * (av ? 1.2 : 1); this.grounded = false; this.state = 'air'; this.liftOff = 0.35;
      if (onGround) { this.spinHop = true; this.vel.x *= 0.2; this.vel.z *= 0.2; }
      g.audio.play('airJump', this.pos); g.audio.play('gliderSwing', this.pos); g.magic.windRing(this, 4.8, pw * 2, 13, 6);
    }
    g.quests?.event('cast', { el: 'air' }); g.hud?.comboStep?.(this.combo);
  }
  // the Special button with the glider open: a barrel roll in the air, a spinning hop aside on the ground
  _gliderDodge(mx) {
    const g = this.game; if (this.dodgeCd > 0 || this.glider.busy) return;
    this.dodgeCd = 0.85; this.iframes = 0.5; const s = mx < -0.2 ? -1 : 1;
    g.audio.play('dash', this.pos); g.audio.play('gliderSwing', this.pos);
    if (this.gliding) { this.roll = { t: 0, dur: 0.55, s }; this.gSide = s * 11; }
    else { const r = new THREE.Vector3(Math.cos(this.yaw), 0, -Math.sin(this.yaw)).multiplyScalar(-s); this.dash = { dir: r, speed: 11, t: 0.24, el: 'air' }; this.spin = { t: 0, dur: 0.42, a: Math.PI * 2 * s }; }
    g.particles.emit({ pos: this.pos.clone().add(_v2.set(0, 1, 0)), count: 18, spread: 0.5, radial: 3, life: [0.3, 0.55], size: [0.05, 0.7], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', drag: 3 });
  }
  castId(id, power = false) {
    const g = this.game, P = g.progress, A = ABILITIES[id];
    if (power) this.cds[id] = Math.min(this.cds[id] || 0, 0);
    if (id === 'air_blast') this.airHeavyNext = this.airHeavy;   // the Power button never waits for a recharge
    if (this.state === 'swim' && A.el !== 'water') { g.hud?.toast('אי אפשר להטיל את זה בזמן שחייה'); return; }
    const av = !!g.avatar?.active;
    this.power = (P.known[id] ? P.power(id) : 1) * (av ? 2.1 : 1); this.avatarCast = av;   // the Avatar State: every spell much stronger
    const savedCost = A.cost; A.cost = av || power ? 0 : P.cost(id);   // in the Avatar State the state's own energy pays
    this.airHeavy = id === 'air_blast' && !!this.airHeavyNext; this.airHeavyNext = false;
    const ok = g.magic.cast(this, id);
    A.cost = savedCost;
    if (ok && power) this.cds[id] = Math.min(this.cds[id], 0.28);   // just enough to stop one press firing twice
    if (ok) this.cds[id] = Math.min(this.cds[id] || 0, 0.35);   // no recharging: every power is ready again right away
    if (ok) g.quests?.event('cast', { el: A.el });
    if (ok) { this.stanceT = 2.5; this.combatT = Math.min(this.combatT, 2); if (av) { this.cds[id] *= 0.5; g.magic.avatarAccent(this, A.el); } }
  }
  _land(v) {
    const g = this.game, k = clamp(-v / 14, 0, 1);
    this.char.landK = k * 0.9;
    if (v < -3) { g.audio.play('land', this.pos, 0.4 + k); g.particles.emit({ pos: this.pos.clone(), count: 10 * k + 2, radius: 0.3, radial: 1.5, vel: new THREE.Vector3(0, 0.3, 0), life: [0.5, 1], size: [0.4, 1.2], color: 0x8a7a62, alpha: [0.35 * k, 0], sprite: 'dust', drag: 2 }); }
    this.superJump = false; this.jumpFrom = null; this.boosting = false;
    if (v < -9) g.cam.shake = Math.max(g.cam.shake, k * 0.3);
    this.jumpsUsed = 0;
  }
  _ice(wy) {
    const g = this.game, M = g.magic, pos = this.pos.clone().addScaledVector(this.moveDir(), 0.8);
    const m = new THREE.Mesh(this._iceGeo ||= new THREE.CylinderGeometry(1.5, 1.3, 0.28, 9), M.mat.ice); m.position.set(pos.x, wy - 0.12, pos.z); m.rotation.y = rand(0, 6); m.receiveShadow = true; g.scene.add(m);
    const col = g.collision.addDynamic({ type: 'c', x: pos.x, z: pos.z, r: 1.45, y0: wy - 1, y1: wy + 0.02, tag: 'ice', noCam: true });
    g.particles.emit({ pos: pos.clone().setY(wy + 0.1), count: 6, radius: 1.2, life: [0.4, 0.9], size: [0.12, 0.04], color: 0xe8f8ff, alpha: [1, 0], sprite: 'crystal', vel: new THREE.Vector3(0, 0.6, 0), exact: true });
    let t = 0; M.add({ update: (dt) => { t += dt; if (t > 5) m.scale.setScalar(Math.max(0.01, 1 - (t - 5))); if (t > 6) { g.scene.remove(m); g.collision.removeDynamic(col); return false; } return true; } });
  }
  _stance(dt) {
    const g = this.game, e = g.progress.active, P = g.particles, ch = this.char;
    if (Math.random() > 0.55) return;
    for (const side of ['R', 'L']) {
      const h = ch.handPos(side, _v2);
      if (e === 'fire') P.emit({ pos: h, count: 2, spread: 0.03, vel: new THREE.Vector3(0, 0.9, 0), life: [0.15, 0.35], size: [0.18, 0.04], color: 0xffd080, color1: 0xff4010, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -2, exact: true });
      else if (e === 'water') P.emit({ pos: h, count: 1, radius: 0.12, spread: 0.02, life: [0.4, 0.7], size: [0.05, 0.03], color: 0xdff2ff, alpha: [0.9, 0], sprite: 'drop', swirl: 12, swirlC: h.clone(), gravity: 0.5, exact: true });
      else if (e === 'earth') P.emit({ pos: h.clone().setY(h.y - 0.1), count: 1, radius: 0.15, life: [0.6, 1], size: [0.05, 0.05], color: 0x7a6a58, alpha: [1, 1], sprite: 'chip', swirl: 5, swirlC: h.clone(), vel: new THREE.Vector3(0, 0.15, 0), exact: true });
      else if (e === 'air') P.emit({ pos: h, count: 1, radius: 0.15, life: [0.3, 0.6], size: [0.04, 0.3], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', swirl: 14, swirlC: h.clone(), exact: true });
    }
  }
}
const _c = new THREE.Vector3(), _fv = new THREE.Vector3();
