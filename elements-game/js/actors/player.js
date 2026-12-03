// The hero: movement (walk / run / sprint with stamina, jumping with momentum, coyote time, landing, stepping onto
// ledges and stairs, sliding off steep slopes, swimming, element movement: double jump and gliding on the wind, dashes,
// riding an earth pillar, walking on frozen water), health / energy, taking hits, casting from the equipped slots,
// interacting with people and things, and the element "stance" effects on the hands.
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp, angleDiff, rand } from '../core/util.js';
import { ABILITIES, ELEMENTS, SPECIAL_OF, BASIC_OF, LADDER } from '../elements/defs.js';

const FINISHERS = new Set(['cone', 'aoe', 'storm', 'bolt']);   // big area spells; before any is learned the finisher is a heavy version of the basic shot
const WALK = 1.7, STROLL = 2.5, RUN = 4.3, SPRINT = 7.6, SWIM = 2.4, GRAV = 21, JUMP = 7.4;
const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _f = new THREE.Vector3();

export class Player {
  constructor(game, char) {
    this.game = game; this.char = char; this.team = 'player'; this.isPlayer = true;
    this.pos = new THREE.Vector3(); this.vel = new THREE.Vector3(); this.yaw = 0; this.vy = 0;
    this.state = 'ground'; this.grounded = true; this.coyote = 0; this.jumpsUsed = 0; this.jumpBuffer = 0;
    this.hp = 100; this.maxHp = 100; this.energy = 100; this.maxEnergy = 100; this.stamina = 100;
    this.cds = {}; this.shield = null; this.dash = null; this.ride = null; this.frostWalk = false;
    this.aiming = false; this.castFace = 0; this.speedFov = 0; this.walkToggle = false; this.lastHurt = 99;
    this.stepPhase = 0; this.iceTimer = 0; this.stanceT = 0; this.dead = false; this.combatT = 99; this.power = 1;
    char.footIK = true; char.ground = (x, z) => game.collision.groundAt(x, z, this.pos.y + 0.6);
  }
  get center() { return _c.copy(this.pos).setY(this.pos.y + 1.0); }
  get radius() { return 0.4; }
  place(x, z, yaw = 0) { this.pos.set(x, this.game.collision.groundAt(x, z, 1e9), z); this.yaw = yaw; this.vel.set(0, 0, 0); this.vy = 0; this.char.root.position.copy(this.pos); this.char.root.rotation.y = yaw; this.char.resetCloth?.(); }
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
    if (this.dead) return;
    if (this.game.guard?.blocks(dir)) return;   // the shield / the element sphere stopped it
    let k = 1; if (this.shield) k -= this.shield.k; if (this.game.progress.start === 'earth') k *= 0.85;
    const d = dmg * Math.max(0.1, k); this.hp -= d; this.lastHurt = 0; this.combatT = 0;
    this.game.hud?.hurt(d / this.maxHp); this.game.audio.play('hurt'); this.game.cam.shake = Math.max(this.game.cam.shake, 0.25);
    if (dir) { this.vel.addScaledVector(dir, 3); }
    if (this.hp <= 0) this.die();
  }
  heal(n) { this.hp = Math.min(this.maxHp, this.hp + n); }
  die() {
    this.dead = true; this.hp = 0; this.game.hud?.banner('איבדת את ההכרה…', 'Rhea and the Keeper bring you back to Lumenreach'); this.game.audio.play('hurt');
    setTimeout(() => { const s = this.game.village.spots.well; this.place(s.x + 3, s.z + 3, 0); this.hp = this.maxHp; this.energy = this.maxEnergy; this.dead = false; this.game.companion?.teleportNear(); }, 3000);
  }
  update(dt, input) {
    const g = this.game, C = g.collision, T = g.terrain, ch = this.char, P = g.progress;
    if (this.dead) { this.vel.set(0, 0, 0); ch.speed = 0; ch.update(dt, g.camera); return; }
    const locked = g.uiBlocking || g.dialogue?.active || g.hud?.wheelOpen;
    // ---------- input ----------
    let [mx, my] = locked ? [0, 0] : input.move();
    if (!this.flying && (input.hit('ControlLeft') || input.hit('KeyZ'))) this.walkToggle = !this.walkToggle;
    const sprintHeld = !locked && (input.down('ShiftLeft') || input.down('ShiftRight') || input.touch.sprint);
    this.aiming = !locked && (input.mouse.right || input.touch.aim);
    const cy = g.cam.yaw, fwd = _f.set(-Math.sin(cy), 0, -Math.cos(cy)), right = _v.set(Math.cos(cy), 0, -Math.sin(cy));
    const wish = new THREE.Vector3().addScaledVector(fwd, my).addScaledVector(right, mx);
    const mag = Math.min(1, wish.length()); if (mag > 0.01) wish.normalize();
    const inWater = this.state === 'swim';
    // walking is the default; the run button (or Shift) makes it a fast run
    const canSprint = sprintHeld && mag > 0.3;
    let target = inWater ? (canSprint ? SWIM * 1.6 : SWIM) : this.walkToggle ? WALK : canSprint ? SPRINT : STROLL;
    if (P.start === 'air' && !inWater) target *= 1.06;
    if (g.avatar?.active) target *= 1.35;   // Avatar State: faster, lighter
    if (g.guard?.rooted) target = 0; else if (g.guard?.shield) target *= 0.5;   // standing behind a wall / walking slowly inside a ball
    target *= mag;
    if (canSprint && this.grounded) this.stamina = Math.max(0, this.stamina - dt * 14); else this.stamina = Math.min(100, this.stamina + dt * 18);
    // ---------- casting ----------
    if (!locked) {
      // two buttons only: POWER (click / the big button) casts the chosen spell, SPECIAL (R / its button) the element's special
      const T = input.touch;
      // POWER: a four-press combo for every element - two light shots, a rapid volley, then a heavy blow
      if (input.mouse.leftPressed || T.cast0) this.powerCombo();
      if (input.hit('Tab') || T.element) { if (P.cycle(1)) { g.hud?.elementChanged(); this.stanceT = 1.5; g.audio.play('ui'); this.combo = 0; } }
      if (input.hit('KeyR') || T.cast4) { const id = SPECIAL_OF[P.active]; this.castId(id, true); }   // also in the Avatar State: the element's own special (air = flight)   // the special always answers: no cost, no lock
      if (input.hit('KeyT') || T.avatar) g.avatar?.press();
      // number keys pick a spell from the spell bar (1-9, 0 = tenth)
      // keys 1-4 pick the element (air, fire, earth, water), like the bar at the bottom
      ['air', 'fire', 'earth', 'water'].forEach((e, k) => { if (input.hit('Digit' + (k + 1))) g.hud?.pickElement?.(e); });
    }
    for (const k in this.cds) this.cds[k] = Math.max(0, this.cds[k] - dt);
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
    if (this.flying) this._fly(dt, input, locked, mx, my, sprintHeld);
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
      } else if (this.jumpBuffer > 0 && !this.grounded && P.has('air_jump') && this.jumpsUsed < 1 && this.energy >= 6 && this.state !== 'glide') {
        this.jumpBuffer = 0; this.jumpsUsed++; this.energy -= 6; this.vy = JUMP * 1.05; P.useAbility('air');
        g.audio.play('airJump', this.pos);
        g.particles.emit({ pos: this.pos.clone(), count: 24, radius: 0.5, spread: 0.1, radial: 3, vel: new THREE.Vector3(0, -1, 0), life: [0.3, 0.6], size: [0.1, 0.7], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 3 });
        g.particles.emit({ pos: this.pos.clone(), count: 10, radius: 0.3, radial: 2, life: [0.5, 1], size: [0.5, 1.6], color: 0xe8ecf0, alpha: [0.35, 0], sprite: 'swirl', drag: 2 });
      }
      // gliding: hold jump while falling (air element)
      if (!this.grounded && jumpHeld && this.vy < 0 && P.has('glide') && this.jumpBuffer <= 0) { if (this.state !== 'glide') g.audio.play('glide', this.pos); this.state = 'glide'; }
      if (this.state === 'glide' && (!jumpHeld || this.grounded)) this.state = this.grounded ? 'ground' : 'air';
      if (this.state === 'glide') { this.vy = Math.max(this.vy - GRAV * 0.25 * dt, -2.0); if (Math.random() < 0.6) g.particles.emit({ pos: this.pos.clone().add(_v2.set(0, 1.2, 0)), vel: this.vel.clone().multiplyScalar(-0.3), count: 2, spread: 0.8, life: [0.3, 0.6], size: [0.06, 0.6], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', drag: 2, exact: true }); }
      // holding jump launches you into real flight: you shoot up, then fly where the crosshair points
      else if (jumpHeld && this.jumpFrom != null && (this.jumpHold += dt) > 0.28) {
        this.takeOff(); this.flyV.y = 15; this.liftT = 0.45; this.superJump = true;
        g.audio.play('airJump', this.pos); g.audio.play('glide', this.pos); g.magic._flight && g.magic.P.emit({ pos: this.pos.clone(), count: 40, radius: 0.6, spread: 0.1, radial: 6, vel: new THREE.Vector3(0, -1, 0), life: [0.4, 0.8], size: [0.1, 0.9], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 3 });
        g.vegetation.push(this.pos.x, this.pos.z, 5, 1);
      }
      else { if (this.boosting && !jumpHeld) this.boosting = false; this.vy -= GRAV * dt * (this.vy < 0 ? 1.25 : jumpHeld ? 1 : 1.4); }   // snappier fall, variable jump height
    }
    // ---------- integrate + collide ----------
    const prevY = this.pos.y, wasGrounded = this.grounded, fallV = this.vy;
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; this.pos.y += this.vy * dt;
    // steep terrain pushes you down the slope
    const n = T.normalAt(this.pos.x, this.pos.z);
    if (this.grounded && n.y < 0.68 && !C.lastGround) { this.vel.x += n.x * 14 * dt; this.vel.z += n.z * 14 * dt; }
    C.resolve(this.pos, 0.36, 1.75, this.grounded ? 0.55 : 0.25);
    // world edge (the mountains)
    const r = Math.hypot(this.pos.x, this.pos.z); if (r > 455) { this.pos.x *= 455 / r; this.pos.z *= 455 / r; }
    // frost walk: ice under the feet on water
    const wy = T.waterAt(this.pos.x, this.pos.z);
    if (this.frostWalk && wy !== null && this.pos.y >= wy - 0.6 && this.state !== 'swim') { this.iceTimer -= dt; if (this.iceTimer <= 0) { this.iceTimer = 0.18; this._ice(wy); } }
    let gy = C.groundAt(this.pos.x, this.pos.z, Math.max(prevY, this.pos.y) + 0.05, 0.55, 0.36);
    if (this.flying) {
      // flying: never below the ground; touching down slowly = landing
      const wyF = T.waterAt(this.pos.x, this.pos.z);
      if (this.pos.y < gy) this.pos.y = gy;
      const descending = this.flyV.y <= 0.3 && !(input.down('Space') || input.touch.jump);
      if (wyF !== null && this.pos.y < wyF - 0.4) { this.flying = false; g.hud?.toast('נחתת במים'); }
      else if (this.pos.y - gy < 0.35 && descending && this.vy <= 0.3) this.land(true);
      else { this.grounded = false; this.state = 'fly'; }
    } else if (!this.ride) {
      if (this.pos.y <= gy + 0.02 && this.vy <= 0.5) {
        if (!this.grounded && this.state !== 'swim') this._land(fallV);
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
      if (depth > 1.35 && this.pos.y < wy - 1.15 && !(this.frostWalk && this.pos.y >= wy - 0.3)) { if (this.state !== 'swim') { g.magic.splash(this.pos.clone().setY(wy), Math.min(1.5, 0.4 + Math.abs(this.vy) * 0.1)); } this.state = 'swim'; this.grounded = false; this.jumpsUsed = 0; }
      else if (this.state === 'swim' && (depth < 1.25)) { this.state = 'ground'; }
    } else if (this.state === 'swim') this.state = 'ground';
    // ---------- facing ----------
    const sp = Math.hypot(this.vel.x, this.vel.z);
    this.castFace -= dt;
    if (this.aiming || this.castFace > 0) { this.yaw = dampAngle(this.yaw, this.aiming ? g.cam.yaw + Math.PI : this.yaw, 16, dt); }
    else if (sp > 0.4) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), this.grounded ? 10 : 4, dt);
    // ---------- character ----------
    ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw;
    const turn = this._lastYaw !== undefined ? angleDiff(this._lastYaw, this.yaw) / Math.max(dt, 1e-3) : 0; this._lastYaw = this.yaw;
    ch.turnLean = damp(ch.turnLean || 0, this.flying ? clamp(-turn * sp * 0.03, -0.6, 0.6) : clamp(-turn * sp * 0.012, -0.18, 0.18), this.flying ? 4 : 6, dt);   // banking into turns in flight
    ch.leanK = damp(ch.leanK, sp > RUN + 0.5 && this.grounded ? 0.12 : 0, 5, dt);
    ch.speed = this.state === 'swim' ? sp : this.grounded ? sp : sp;
    const hover = !!g.guard?.orb && !this.flying;   // floating calmly inside the element sphere: standing pose, arms down, no foot planting
    ch.grounded = this.grounded || this.state === 'swim' || hover; ch.footIK = !hover; ch.vy = hover ? 0 : this.vy;
    ch.swimK = damp(ch.swimK, this.state === 'swim' ? 1 : 0, 6, dt); if (ch.swimK < 0.01) ch.swimK = 0;
    ch.glideK = damp(ch.glideK, this.state === 'glide' ? 1 : 0, 6, dt); if (ch.glideK < 0.01) ch.glideK = 0;
    ch.flyK = damp(ch.flyK || 0, this.flying ? 1 : 0, 4, dt); if (ch.flyK < 0.01) ch.flyK = 0;
    ch.flySpeed = Math.hypot(this.vel.x, this.vel.z); ch.flyVy = this.vy;
    if (this.flying) ch.grounded = false;
    ch.vel = this.flying ? _fv.set(this.vel.x, this.vy, this.vel.z) : this.vel; ch.windV.set(g.sky.cur.wind * 3, 0, g.sky.cur.wind * 1.5);
    if (this.shield?.el === 'air') ch.windV.set(Math.sin(performance.now() * 0.01) * 8, 4, Math.cos(performance.now() * 0.01) * 8);
    ch.lookTarget = this.aiming ? this.aim().point : g.lookAtForPlayer?.() || null;
    ch.update(dt, g.camera);
    this.speedFov = damp(this.speedFov, (sp > RUN + 1 ? 6 : 0) + (this.dash ? 10 : 0) + (this.state === 'glide' ? 8 : 0) + (this.flying ? Math.min(14, sp * 0.45) : 0), 4, dt);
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
  powerCombo() {
    const g = this.game, P = g.progress, el = P.active, now = performance.now();
    this.combo = this.lastPower && now - this.lastPower < 1300 ? this.combo % 4 + 1 : 1; this.lastPower = now;
    const basic = BASIC_OF[el], aim = this.aim();
    if (this.combo <= 2) this.castId(basic, true);
    else if (this.combo === 3) { this.faceAim(aim.dir); this.stanceT = 2.5; this.combatT = 0; g.magic.barrage(this, el, aim); this.cds[basic] = 0; }
    else {
      // air: a huge burst of wind to every side
      if (el === 'water') { this.stanceT = 2.5; this.combatT = 0; g.magic.waterFall(this, aim); g.quests?.event('cast', { el }); g.hud?.comboStep?.(4); return; }   // water: a great waterfall from both hands
      if (el === 'air') { this.stanceT = 2.5; this.combatT = 0; g.magic.airNova(this, aim); g.quests?.event('cast', { el }); g.hud?.comboStep?.(4); return; }
      // the finisher: the strongest attack spell this element has learned (each new spell makes it bigger)
      const fin = [...LADDER[el]].reverse().find((id) => P.known[id] && id !== basic && FINISHERS.has(ABILITIES[id].kind));
      if (fin) { this.castId(fin, true); g.hud?.comboStep?.(4); return; }
      if (el === 'air') this.airHeavy = true; else if (el === 'water') { this.castId('tidal_wave', true); g.hud?.comboStep?.(4); return; } else this.bigShot = true;
      this.castId(basic, true);
    }
    g.hud?.comboStep?.(this.combo);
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
    this.flyV = new THREE.Vector3(this.vel.x, Math.max(6, this.vy), this.vel.z); this.flyDist = 0;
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
    const boost = !locked && sprintHeld && my > 0.1;
    const speed = boost ? 30 : 16;
    const want = new THREE.Vector3().addScaledVector(look, my).addScaledVector(right, mx);
    if (want.lengthSq() > 1) want.normalize(); want.multiplyScalar(speed);
    const up = !locked && (input.down('Space') || input.touch.jump);
    // a short tap on jump while flying lets go (you drop and land softly); holding it climbs
    if (up) this.upHold = (this.upHold || 0) + dt; else { if (this.upHold > 0 && this.upHold < 0.2 && !(this.liftT > 0)) { this.upHold = 0; this.land(false); return; } this.upHold = 0; }
    if (up) want.y += 9;
    if (!locked && (input.down('ControlLeft') || input.down('KeyZ'))) want.y -= 9;
    this.liftT = (this.liftT || 0) - dt;
    if (this.liftT <= 0) this.flyV.lerp(want, 1 - Math.exp(-(boost ? 1.6 : 2.2) * dt));
    const idle = want.lengthSq() < 0.1;
    this.vel.x = this.flyV.x; this.vel.z = this.flyV.z; this.vy = this.flyV.y + (idle ? Math.sin(performance.now() * 0.0025) * 0.25 : 0);
    // ceiling: the air thins out high above the valley
    const top = g.terrain.heightAt(this.pos.x, this.pos.z) + (g.avatar?.active ? 150 : 10);   // only the Avatar State flies higher than 10 m
    if (this.pos.y > top) { if (this.vy > 0) { this.vy = 0; this.flyV.y = Math.min(0, this.flyV.y); } this.pos.y = damp(this.pos.y, top, 4, dt); }
    // touching the ground while coming down = landing
    const gy = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.5);
    if (this.liftT <= 0 && this.vy <= 0.5 && this.pos.y - gy < 0.25) { this.land(true); return; }
    this.flyDist += Math.hypot(this.vel.x, this.vel.z, this.vy) * dt;
    if (this.flyDist > 25) { g.progress.trial('air.special', Math.floor(this.flyDist)); this.flyDist -= Math.floor(this.flyDist); }
    if (!locked && this.vel.lengthSq() > 1) this.yaw = dampAngle(this.yaw, Math.atan2(this.vel.x, this.vel.z), 6, dt);
    g.magic.flightFx(this, boost, dt);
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
