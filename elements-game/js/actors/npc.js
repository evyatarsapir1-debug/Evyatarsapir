// People of the world. NPCs follow daily routines (walk between places, chat in pairs, sit on benches, work at the
// market, go home at night, hurry when it rains), turn their head to look at you, greet you, react to spells cast near
// them (surprised, they step back and comment), and can be talked to. The companion follows you through the world
// (never lost or stuck: it paths around obstacles and catches up), fights beside you with her own element, and comments
// on what happens.
import * as THREE from 'three';
import { clamp, damp, dampAngle, rand, pick } from '../core/util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();

const _sph = new THREE.Sphere();
export class NPC {
  constructor(game, char, o) {
    this.game = game; this.char = char; this.o = o; this.id = o.id; this.name = o.name; this.nameEn = o.nameEn || o.name;
    this.pos = new THREE.Vector3(o.x, 0, o.z); this.pos.y = game.collision.groundAt(o.x, o.z, 1e9); this.yaw = o.yaw || 0;
    this.vel = new THREE.Vector3(); this.speed = 0; this.path = []; this.wait = rand(1, 4); this.mode = 'idle';
    this.voice = o.voice || {}; this.home = o.home ? o.home.clone() : this.pos.clone(); this.routine = o.routine || [];
    this.reactT = 0; this.barkCD = 0; this.hidden = false; this.talking = false; this.team = 'npc';
    char.root.position.copy(this.pos); char.root.rotation.y = this.yaw; char.ground = (x, z) => game.collision.groundAt(x, z, this.pos.y + 0.6); char.footIK = true;
    this.alive = true; this.radius = 0.45;
  }
  get center() { return _c.copy(this.pos).setY(this.pos.y + 1); }
  // spells of the player push people: air (or any strong push) throws them a few metres; they land, get up and go back.
  // Thrown again and again (4 times within a minute) they do not get up: they fall unconscious, fade away, and are
  // back at home a while later (so nobody the story needs is lost for good).
  hit(dmg, el, dir, knock = 0, src) {
    if (!src?.isPlayer || this.hidden || this.talking || this.bent || this.downed || this === this.game.companion || this === this.game.companion2 || this.o.calm === 'story') return;
    if (this.flung && !this.flung.landed) return;   // already in the air: one throw at a time
    const k = el === 'air' ? Math.max(knock, 9) : knock;
    if (k < 4) { this.react(src.pos, el); return; }
    const d = dir.clone().setY(0); if (d.lengthSq() < 1e-4) d.set(Math.sin(src.yaw || 0), 0, Math.cos(src.yaw || 0)); d.normalize();
    const now = this.game.clock?.elapsedTime ?? performance.now() / 1000;
    this.throws = (this.throws || []).filter((t) => now - t < 60); this.throws.push(now);
    const kk = Math.min(k, 12);
    this.flung = { t: 0, vx: d.x * kk * 0.62, vz: d.z * kk * 0.62, vy: 4.2 + kk * 0.15, spin: (Math.random() - 0.5) * 4, landed: 0, fatal: this.throws.length >= 4 };
    this.mode = 'idle'; this.path = []; this.sitting = false; this.char.play(null); this.reactT = 6;
    if (this.barkCD <= 0) { this.barkCD = 10; this.say(pick(REACT.flung)); }
  }
  // knocked out: the body falls flat on its back, lies still, then fades away in a puff of dust
  _down() {
    const ch = this.char; this.downed = { t: 0 }; this.throws = []; this.mode = 'idle'; this.path = []; this.vel.set(0, 0, 0);
    ch.footIK = false; ch.root.rotation.order = 'YXZ'; ch.speaking = false; ch.lookTarget = null;
    this.game.audio.play('hurt', this.pos);
  }
  _downUpdate(dt) {
    const D = this.downed, ch = this.char, g = this.game; D.t += dt;
    if (D.t < 7) {
      const k = Math.min(1, D.t / 0.55), e = k * k;   // falling backwards, faster and faster
      ch.root.position.set(this.pos.x, this.pos.y + Math.sin(e * Math.PI / 2) * 0.12, this.pos.z); ch.root.rotation.set(-e * Math.PI / 2 * 0.97, this.yaw, 0);
      if (k >= 1 && !D.thud) { D.thud = true; g.magic.dust?.(this.pos.clone(), 0.9); g.audio.play('land', this.pos, 0.8); g.cam.shake = Math.max(g.cam.shake, 0.05); }
      ch.speed = 0; ch.grounded = true; ch.vy = 0; if (D.t < 1.2 || this.pos.distanceTo(g.player.pos) < 30) ch.update(D.t < 1.2 ? dt : dt * 0.25, g.camera);
      return;
    }
    if (!D.gone) {   // gone: back home later
      D.gone = true; g.particles.emit({ pos: this.pos.clone().add(_v.set(0, 0.3, 0)), count: 26, radius: 0.8, spread: 0.2, vel: new THREE.Vector3(0, 0.6, 0), life: [0.8, 1.6], size: [0.6, 1.6], color: 0xd8d0c0, alpha: [0.5, 0], sprite: 'dust', drag: 1.5 });
      this.hidden = true; ch.visible = false; ch.root.rotation.set(0, this.yaw, 0); ch.root.rotation.order = 'XYZ'; ch.footIK = true;
    }
    if (D.t > (this.o.stay ? 25 : 60)) {
      this.downed = null; this.hidden = false; ch.visible = true; this.atHome = false;
      const h = this.o.stay ? new THREE.Vector3(this.o.x, 0, this.o.z) : this.home.clone();
      this.pos.set(h.x, g.collision.groundAt(h.x, h.z, 1e9), h.z); if (this.o.stay) this.yaw = this.o.yaw || 0;
      ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw; this.mode = 'idle'; this.wait = 1; ch.play(this.o.stay ? this.o.idleClip || null : null);
    }
  }
  goTo(p, run = false) { this.path = [p.clone()]; this.run = run; this.mode = 'walk'; }
  // the story moves people on and off its stage
  setOffstage(off) { this.offstage = off; this.hidden = off; this.char.visible = !off; if (off) { this.path = []; this.vel.set(0, 0, 0); this.talking = false; } }
  placeAt(p, yaw) { this.pos.set(p.x, this.game.collision.groundAt(p.x, p.z, (p.y || 0) + 2), p.z); this.vel.set(0, 0, 0); this.path = []; if (yaw !== undefined) { this.yaw = this.faceYaw = yaw; if (this.o) this.o.yaw = yaw; } this.char.root.position.copy(this.pos); this.char.root.rotation.y = this.yaw; this.char.cape?.reset?.(); }
  // routine step: pick the next activity
  _next() {
    const g = this.game, night = g.sky.isNight, rain = g.sky.cur.rain > 0.4, R = this.routine;
    if (this.o.stay) { this.mode = 'idle'; this.wait = 6; this._face(this.o.yaw); this.char.play(this.o.idleClip || null); return; }
    if ((night || rain) && this.o.home && !this.atHome) { this.goTo(this.o.home, rain); this.toHome = true; return; }
    if (!night && !rain && this.atHome) { this.atHome = false; this.hidden = false; this.char.visible = true; }
    if (!R.length) { this.mode = 'idle'; this.wait = rand(3, 8); return; }
    const a = pick(R);
    if (a.type === 'go') { this.goTo(new THREE.Vector3(a.x + rand(-1.5, 1.5), 0, a.z + rand(-1.5, 1.5))); this.after = a.then; }
    else if (a.type === 'sit' && g.village.benches?.length) { const b = pick(g.village.benches); this.goTo(new THREE.Vector3(b.x + Math.sin(b.yaw) * 0.7, 0, b.z + Math.cos(b.yaw) * 0.7)); this.after = { clip: 'sit', yaw: b.yaw, t: rand(10, 25), y: b.y }; }
    else if (a.type === 'chat') { const other = g.npcs.find((n) => n !== this && n.o.chatty && !n.talking && n.mode === 'idle' && !n.hidden && n.pos.distanceTo(this.pos) < 30); if (other) { const mid = this.pos.clone().lerp(other.pos, 0.5); const d = _v.copy(other.pos).sub(this.pos).setY(0).normalize(); this.goTo(mid.clone().addScaledVector(d, -0.75)); this.after = { clip: 'talk', face: other, t: rand(8, 16) }; other.goTo(mid.clone().addScaledVector(d, 0.75)); other.after = { clip: 'look', face: this, t: rand(8, 16) }; } else { this.mode = 'idle'; this.wait = 3; } }
    else { this.mode = 'idle'; this.wait = rand(4, 10); this.char.play(pick([null, 'look', null])); }
  }
  _face(y) { if (y !== undefined) this.faceYaw = y; }
  react(pos, el) {
    if (this.reactT > 0 || this.hidden || this.o.calm) return;
    if (pos.distanceTo(this.pos) > 12) return;
    this.reactT = 5; this.char.play('nervous', 0.2); this.lookAt = pos.clone();
    const d = _v.copy(this.pos).sub(pos).setY(0).normalize(); this.path = [this.pos.clone().addScaledVector(d, 2.5)]; this.mode = 'walk'; this.run = false;
    if (this.barkCD <= 0) { this.barkCD = 12; this.say(pick(REACT[el] || REACT.any)); }
  }
  say(line, talk) { this.game.voice.bark(this, line[0], line[1], talk); }
  update(dt, player) {
    if (this.offstage) return;   // not part of the story's present moment (another era / not arrived yet)
    const g = this.game, ch = this.char;
    // a teacher travelling with the hero, sitting on the bison's back behind him
    if (this.carried) { const C = this.carried, B = C.b, q = B.seats[C.i]?.getWorldQuaternion(new THREE.Quaternion()); if (!q) { this.carried = null; return; }
      const seat = B.seatWorld(C.i, new THREE.Vector3()); ch.play('sit', 0.25); ch.grounded = true; ch.root.quaternion.copy(q); this.yaw = B.yaw;
      const off = ch._sitOff ||= new THREE.Vector3(0, 0.55, -0.1); if (ch.overrideW > 0.9) { const h = ch.bones.hips.getWorldPosition(new THREE.Vector3()); ch.root.worldToLocal(h); off.lerp(h, Math.min(1, dt * 4)); }
      this.pos.copy(seat).sub(new THREE.Vector3(off.x, off.y - 0.06, off.z).applyQuaternion(q)); ch.root.position.copy(this.pos); ch.speed = 0; ch.vy = 0; ch.update(dt, g.camera); return; }
    if (this.held) { ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw; ch.speed = this.heldSpeed || 0; ch.grounded = true; ch.vy = 0; ch.vel = this.vel.set(0, 0, 0); ch.update(dt, g.camera); return; }   // a scene carries them (standing in a boat)
    this.reactT -= dt; this.barkCD -= dt;
    if (this.downed) { this._downUpdate(dt); return; }
    if (this.hidden) { this.wait -= dt; if (this.wait < 0) this._next(); return; }
    if (this.bent) {   // held in the air by Bloodbending: the spell moves them, the body hangs and struggles
      const ch2 = this.char; ch2.root.position.copy(this.pos); ch2.root.rotation.y = this.yaw; ch2.speed = 0; ch2.grounded = false; ch2.vy = 0;
      ch2.lookTarget = player.char.headPos; ch2.speaking = false; ch2.update(dt, g.camera); this.vel.set(0, 0, 0); this.path = []; this.mode = 'idle'; this.wait = 2; return;
    }
    if (this.flung) {   // flying through the air after a gust, then landing and getting up
      const F = this.flung; F.t += dt;
      if (!F.landed) {
        F.vy -= 20 * dt; this.pos.x += F.vx * dt; this.pos.z += F.vz * dt; this.pos.y += F.vy * dt; this.yaw += F.spin * dt;
        g.collision.resolve(this.pos, 0.3, 1.7, 0.25);
        const gy = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6);
        if (this.pos.y <= gy && F.vy < 0) { this.pos.y = gy; F.landed = F.t; ch.play(F.fatal ? null : 'nervous', 0.15); g.magic.dust?.(this.pos.clone(), 0.8); g.audio.play('land', this.pos, 0.6); if (F.fatal) { this.flung = null; this._down(); return; } }
      } else if (F.t - F.landed > 1.6) { this.flung = null; this.mode = 'idle'; this.wait = 1; ch.play(null); if (this.o.stay) { this.goTo(this.home); this.after = { clip: this.o.idleClip }; } }
      ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw; ch.speed = 0; ch.grounded = !!F.landed; ch.vy = F.landed ? 0 : F.vy; ch.update(dt, g.camera);
      return;
    }
    const near = player.pos.distanceTo(this.pos);
    // far away: animate at a lower rate (cheap)
    this.skip = (this.skip || 0) + dt; const far = near > 45;
    // off screen (behind you / outside the view): 5 updates a second; middle distance: 30 a second - nobody sees the
    // difference, and the skeleton animation of every villager every frame was the biggest cost of a game step
    const seen = !g.viewFrustum || near < 6 || g.viewFrustum.intersectsSphere(_sph.set(_v2.copy(this.pos).setY(this.pos.y + 1), 1.4));
    const every = this.talking || near < 20 || g._remoteScene ? 0 : !seen ? 0.2 : far ? 0.1 : 1 / 31;
    if (this.skip < every) { return; } const sdt = Math.min(this.skip, 0.25); this.skip = 0;
    // in a conversation (the one talking to you, and anyone standing right by it): they stand still - no walking off,
    // no sliding on with the speed they had (the walk resumes where it was once the talk is over)
    if (this.talking || (g.dialogue.active && near < 8)) { this.speed = 0; this.vel.set(0, 0, 0); if (ch.override == null) ch.play(null); if (this.talking) this._face(Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z)); }
    else if (this.mode === 'walk' && this.path.length) {
      const t = this.path[0], d = _v.copy(t).sub(this.pos).setY(0), dist = d.length();
      if (dist < 0.4) { this.path.shift(); if (!this.path.length) this._arrive(); }
      else { const sp = this.run ? 3.6 : this.o.walkSpeed || 1.35; d.normalize(); this.vel.lerp(d.multiplyScalar(sp), 1 - Math.exp(-6 * sdt)); this._face(Math.atan2(this.vel.x, this.vel.z)); ch.play(null); }
    } else if (this.mode === 'busy') { this.wait -= sdt; this.vel.multiplyScalar(0.8); if (this.wait < 0) { this.mode = 'idle'; ch.play(null); this.wait = rand(2, 5); this.pos.y = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 1); } }
    else { this.vel.multiplyScalar(Math.exp(-8 * sdt)); this.wait -= sdt; if (this.wait < 0) this._next(); }
    if (this.mode !== 'busy' || !this.sitting) {
      this.pos.addScaledVector(this.vel, sdt);
      const before = this.pos.clone(); g.collision.resolve(this.pos, 0.3, 1.7, 0.5);
      if (this.mode === 'walk' && before.distanceTo(this.pos) > 0.01) { this.stuckT = (this.stuckT || 0) + sdt; if (this.stuckT > 1.5) { this.stuckT = 0; const side = _v2.set(-this.vel.z, 0, this.vel.x).normalize().multiplyScalar(rand(-2.5, 2.5)); this.path.unshift(this.pos.clone().add(side)); } } else this.stuckT = 0;
      this.pos.y = damp(this.pos.y, g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6), 20, sdt);
    }
    // look at the player when close (people notice you)
    const look = this.talkLook || this.talking ? (this.talkLook || player.char.headPos) : this.lookAt && this.reactT > 2 ? this.lookAt : near < 6 && !this.sitting ? player.char.headPos : null;
    ch.lookTarget = look;
    if (near < 4 && !this.greeted && !this.talking && this.o.greet && !g.dialogue.active && !g.quests.stageOf('main1')?.npc?.includes?.(this.id)) { this.greeted = true; this.say(pick(this.o.greet)); }
    if (near > 15) this.greeted = false;
    if (this.faceYaw !== undefined) this.yaw = dampAngle(this.yaw, this.faceYaw, 6, sdt);
    ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw;
    ch.speed = Math.hypot(this.vel.x, this.vel.z); ch.grounded = true;
    ch.update(sdt, g.camera);
  }
  _arrive() {
    this.vel.set(0, 0, 0); const a = this.after; this.after = null;
    if (this.toHome) { this.toHome = false; this.atHome = true; this.hidden = true; this.char.visible = false; this.wait = 20; return; }
    if (a?.clip) {
      this.mode = 'busy'; this.wait = a.t || 8; this.char.play(a.clip);
      if (a.clip === 'sit') { this.sitting = true; this._face(a.yaw); this.pos.y = a.y - 0.45; setTimeout(() => { this.sitting = false; }, (a.t || 8) * 1000); }
      if (a.face) this._face(Math.atan2(a.face.pos.x - this.pos.x, a.face.pos.z - this.pos.z));
      return;
    }
    this.mode = 'idle'; this.wait = rand(2, 6);
  }
}
const REACT = {
  fire: [['Careful with that flame!', 'זהירות עם האש הזאת!'], ['By the Four, that was close!', 'בשם הארבעה, זה היה קרוב!']],
  water: [['Hey! I just dried off!', 'היי! רק התייבשתי!'], ['The water listens to you…', 'המים מקשיבים לך…']],
  earth: [['The ground is shaking!', 'האדמה רועדת!'], ['Mind the cobblestones!', 'תיזהר על אבני הריצוף!']],
  air: [['Whoa, what a gust!', 'וואו, איזה משב!'], ['Hold on to your hats!', 'תחזיקו את הכובעים!']],
  any: [['Impressive… and terrifying.', 'מרשים… ומפחיד.']],
  flung: [['Waaah!', 'אאאאה!'], ['Put me down!', 'תוריד אותי!'], ['Not again!', 'שוב פעם?!'], ['Hey!', 'היי!']],
};

// ---------------- companion ----------------
export class Companion extends NPC {
  constructor(game, char, o) {
    super(game, char, o);
    this.inParty = false; this.hp = 100; this.maxHp = 100; this.team = 'player'; this.el = o.el || 'fire'; this.cd = 0; this.affinity = 0;
    this.yv = 0; this.lostT = 0; this.barks = o.barks || {}; this.lastBark = {}; this.shield = null; this.power = 0.5; this.cds = {};   // (half strength: they help, the hero does the fighting)
    char.cape && (char.cape.mesh.visible = true);
  }
  join() { this.inParty = true; this.o.stay = false; this.mode = 'follow'; }
  leave() { this.unseat(); this.inParty = false; this.mode = 'idle'; }
  bark(kind) {
    return;   // companions speak only in scenes and when spoken to (no unprompted remarks)
    const L = this.barks[kind]; if (!L || !this.inParty) return;
    const now = performance.now(); if (now - (this.lastBark[kind] || 0) < 25000 || this.game.dialogue.active) return;
    this.lastBark[kind] = now; this.say(pick(L));
  }
  teleportNear() {
    if (this.seat) return;
    const p = this.game.player; const back = _v.set(-Math.sin(p.yaw), 0, -Math.cos(p.yaw)).multiplyScalar(2.5).add(p.pos);
    this.pos.set(back.x, this.game.collision.groundAt(back.x, back.z, p.pos.y + 2), back.z); this.vel.set(0, 0, 0); this.char.cape?.reset();
  }
  hurt(d) { this.hp = Math.max(1, this.hp - d * (this.shield ? 0.5 : 1)); if (this.hp < 40) this.bark('lowhp'); }
  // no element: a boomerang - thrown flat and spinning, it curves out to the foe, strikes, and comes back to his hand
  _sling(t) {
    const g = this.game; if (!t) return; this.char.pose = { kind: 'throw', k: 0, dur: 0.45, aim: new THREE.Vector3(Math.sin(this.yaw), 0.1, Math.cos(this.yaw)) };
    const from = this.pos.clone().setY(this.pos.y + 1.4), to = (t.center || t.pos).clone(), dist = from.distanceTo(to), out = Math.max(0.35, dist / 20);
    const side = new THREE.Vector3(to.z - from.z, 0, -(to.x - from.x)).normalize().multiplyScalar(Math.min(4, dist * 0.3));
    const B = new THREE.Group(), m = _boomMat ||= new THREE.MeshStandardMaterial({ color: 0x8a5a2e, roughness: 0.7 });
    for (const s of [1, -1]) { const arm = new THREE.Mesh(_boomGeo ||= new THREE.BoxGeometry(0.34, 0.025, 0.07), m); arm.position.set(0.15 * s, 0, 0.08); arm.rotation.y = -0.5 * s; B.add(arm); }
    g.scene.add(B); g.audio.play('dash', from, 0.4);
    let k = 0, hit = false, back = false; const P = new THREE.Vector3();
    g.magic.add({ update: (dt) => {
      B.rotation.y += dt * 22; B.rotation.z = 0.25;
      if (!back) { k += dt / out; const e = Math.min(1, k); P.lerpVectors(from, t.alive ? (t.center || t.pos) : to, e).addScaledVector(side, Math.sin(e * Math.PI)); }
      else { k += dt / out; const home = this.pos.clone().setY(this.pos.y + 1.4), e = Math.min(1, k); P.lerpVectors(to, home, e).addScaledVector(side, -Math.sin(e * Math.PI) * 0.8); if (e >= 1) { g.scene.remove(B); return false; } }
      B.position.copy(P);
      if (!back && k >= 1) { if (!hit && t.alive) { hit = true; t.hit?.(9, 'earth', P.clone().sub(from).setY(0).normalize(), 2, this, { stun: 0.4 }); } to.copy(P); back = true; k = 0; }
      return true; } });
  }
  aim() { const t = this.target; const from = this.pos.clone().setY(this.pos.y + 1.35); const point = t ? (t.center || t.pos).clone() : from.clone().add(new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw)).multiplyScalar(10)); return { from, dir: point.clone().sub(from).normalize(), point, target: t }; }
  // riding the bison with the hero: climb up to her own seat, sit, get off when it lands and the hero is off
  board(b, i) { this.seat = { b, i, t: 0, from: this.pos.clone() }; this.vel.set(0, 0, 0); }
  unseat() {
    const S = this.seat; if (!S) return; this.seat = null; const b = S.b, side = new THREE.Vector3(Math.cos(b.yaw), 0, -Math.sin(b.yaw)).multiplyScalar(3.2);
    const x = b.pos.x + side.x, z = b.pos.z + side.z; this.pos.set(x, this.game.collision.groundAt(x, z, b.pos.y + 3), z); this.yv = 0;
    this.char.stillClip = null;
    this.char.play(null); this.char.root.quaternion.identity(); this.char.cape?.reset?.();
  }
  _seated(dt) {
    const S = this.seat, B = S.b, ch = this.char, g = this.game;
    if (!B.present || (!B.rider && !B.air) || !this.inParty) { this.unseat(); return; }
    const seat = B.seatWorld(S.i, new THREE.Vector3()), q = B.seats[S.i].getWorldQuaternion(new THREE.Quaternion());
    S.t = Math.min(1, S.t + dt / 0.9); const e = S.t * S.t * (3 - 2 * S.t);
    if (S.t < 1) { this.pos.lerpVectors(S.from, seat, e); this.pos.y += Math.sin(Math.PI * e) * 1.5; this.yaw = dampAngle(this.yaw, B.yaw, 6, dt); ch.root.quaternion.setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw); ch.grounded = e > 0.9; if (e > 0.7) ch.play('sit', 0.25); }
    else {
      ch.play('sit', 0.25); ch.grounded = true; S.st = (S.st || 0) + dt; ch.stillClip = S.st > 0.7 ? 'sit' : null;   // (held still in the saddle)
      const off = ch._sitOff ||= new THREE.Vector3(0, 0.55, -0.1);
      if (ch.overrideW > 0.9) { const h = ch.bones.hips.getWorldPosition(new THREE.Vector3()); ch.root.worldToLocal(h); off.lerp(h, Math.min(1, dt * 4)); }
      ch.root.quaternion.copy(q); this.yaw = B.yaw;
      this.pos.copy(seat).sub(new THREE.Vector3(off.x, off.y - 0.06, off.z).applyQuaternion(q));
    }
    this.vel.copy(B.vel); this.target = null;
    ch.root.position.copy(this.pos); ch.speed = 0; ch.vy = 0; ch.vel = this.vel; ch.lookTarget = null;
    ch.update(dt, g.camera); this.energy = 100;
  }
  update(dt, player) {
    if (this.offstage) return;
    if (this.seat) return this._seated(dt);
    if (!this.inParty || this.held) return super.update(dt, player);
    const g = this.game, ch = this.char;
    this.hp = Math.min(this.maxHp, this.hp + dt * 3); this.cd -= dt; for (const k in this.cds) this.cds[k] -= dt;
    // combat: pick the nearest enemy near the player and use her element
    // (no fighting while anyone is talking: not in a scene, not in a conversation - nobody throws water at a speaker)
    const talk = g.cinema.active || g.dialogue.active;
    const enemies = talk ? [] : g.enemies.filter((e) => e.alive && !e.passive && e.pos.distanceTo(player.pos) < 22);
    this.target = enemies.sort((a, b) => a.pos.distanceTo(this.pos) - b.pos.distanceTo(this.pos))[0] || null;
    let goal;
    const behind = _v.set(-Math.sin(player.yaw), 0, -Math.cos(player.yaw)), side = _v2.set(Math.cos(player.yaw), 0, -Math.sin(player.yaw));
    if (this.target) {
      const tp = this.target.pos, d = tp.distanceTo(this.pos);
      goal = d > 11 ? tp.clone().lerp(this.pos, 9 / d) : d < 5 ? this.pos.clone().add(this.pos.clone().sub(tp).setY(0).normalize().multiplyScalar(2)) : this.pos.clone();
      if (this.cd <= 0 && d < 16) { this.cd = rand(7, 10.5); this.yaw = Math.atan2(tp.x - this.pos.x, tp.z - this.pos.z); this.faceYaw = this.yaw; if (this.el === 'sling') this._sling(this.target); else g.magic.cast(this, this.el === 'fire' ? (Math.random() < 0.25 && !this.cds.fire_wave ? 'fire_wave' : 'fireball') : 'water_whip'); }
      if (!this.fightBarked) { this.fightBarked = true; this.bark('combat'); }
      // out of the shot: never stand between the camera and the hero (or right beside the camera) while he fights -
      // a friend who drifts into that wedge steps out sideways, to the nearer side
      { const cp = g.camera.position, fx = player.pos.x - cp.x, fz = player.pos.z - cp.z, L = Math.hypot(fx, fz) || 1, ux = fx / L, uz = fz / L;
        const chk = (q) => { const rx = q.x - cp.x, rz = q.z - cp.z, along = rx * ux + rz * uz, across = rx * -uz + rz * ux; return { along, across, bad: along > -1.5 && along < L + 2.5 && Math.abs(across) < 1.6 + 0.35 * Math.max(0, along) }; };
        for (const q of [goal, this.pos]) { const C = chk(q); if (!C.bad) continue; const sgn = C.across >= 0 ? 1 : -1, need = 1.8 + 0.35 * Math.max(0, C.along) + 1.2;
          goal = q.clone(); goal.x += -uz * sgn * (need - Math.abs(C.across)); goal.z += ux * sgn * (need - Math.abs(C.across)); if (C.along < L + 2) { goal.x += ux * 2; goal.z += uz * 2; } break; } }
    } else {
      this.fightBarked = false;
      // a loose leash, like real friends walking with you: inside ~6 m they stay where they are (stepping back and
      // forth does not send them running around you, and you can turn and talk to them); only when the hero gets
      // farther do they walk after him, approaching from where they stand, and stop a few metres short, side by side
      const pv = player.vel, ps = Math.hypot(pv.x, pv.z), pd0 = Math.hypot(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
      const sideOff = this.o.side ?? -1.6;
      const inTalk = g.dialogue.active && (this.talking || pd0 < 9);
      if (inTalk) {
        // in a conversation: stay close by, turned to the hero - no strolling off or looking around mid-talk
        this._stroll = false; this._idleT = 0; this._walk = false;
        if (pd0 > 4.2) { const toMe = _v2.set(this.pos.x - player.pos.x, 0, this.pos.z - player.pos.z).normalize(); if (!this._hold || this._hold.distanceTo(player.pos) > 4) this._hold = player.pos.clone().addScaledVector(toMe, 2.6); goal = this._hold; }
        else { this._hold = null; goal = this.pos.clone(); }
        this.faceYaw = Math.atan2(player.pos.x - this.pos.x, player.pos.z - this.pos.z);
      } else if (this._walk ? pd0 > 4.2 : pd0 > (ps > 4 ? 5.8 : 7.2)) {
        this._walk = true; this._stroll = false; this._idleT = 0; const toMe = _v2.set(this.pos.x - player.pos.x, 0, this.pos.z - player.pos.z).normalize();
        goal = player.pos.clone().addScaledVector(toMe, 3.6).addScaledVector(_c.set(toMe.z, 0, -toMe.x), sideOff * 0.6);   // (a little room around the hero: not in his way, not in the picture)
        this._hold = null;
      } else {
        this._walk = false;
        // too close (the hero walked into them): step aside a little
        if (pd0 < 1.8) { this._stroll = false; if (!this._hold) this._hold = this.pos.clone().add(_v2.set(this.pos.x - player.pos.x, 0, this.pos.z - player.pos.z).normalize().multiplyScalar(2)); goal = this._hold; }
        else {
          // a life of their own while the hero stands about: now and then a few slow steps to look at something nearby
          this._idleT = (this._idleT || 0) + dt; if (this._hold && !this._stroll) this._hold = null;
          if (!this._hold && this._idleT > 7 + (this.o.side > 0 ? 3 : 0) && Math.random() < dt * 0.25) {
            const a = Math.random() * Math.PI * 2, w = player.pos.clone().add(_v2.set(Math.cos(a), 0, Math.sin(a)).multiplyScalar(3.5 + Math.random() * 2.5));
            this._hold = w; this._stroll = true; this._idleT = 0;
          }
          goal = this._hold && this._stroll ? this._hold : this.pos.clone();
          if (this._hold && this._stroll && this._hold.distanceTo(this.pos) < 0.9) { this._hold = null; this._stroll = false; this.faceYaw = Math.random() * Math.PI * 2; }
        }
      }
    }
    // a gentle reminder of what comes next, now and then, when nothing is happening (only the one who leads the talk)
    if (this === g.companion && !this.target && !g.dialogue.active && !g.cinema?.active && g.quests.tracked) {
      const lab = g.quests.label(g.quests.tracked); if (lab !== this._hintLab) { this._hintLab = lab; this._hintT = 0; }
      this._hintT = (this._hintT || 0) + dt;
      if (this._hintT > 70 && lab) { this._hintT = 0; const he = 'לא לשכוח מה עכשיו: ' + lab; g.hud?.subtitle(this.nameEn, '', he, 6); g.voice.speak(this, "Don't forget what we need to do next.", { interrupt: false }); }
    }
    const toGoal = _v.copy(goal).sub(this.pos).setY(0), dist = toGoal.length(), pd = player.pos.distanceTo(this.pos);
    // catch up if left behind or stuck (out of the camera's view)
    if (pd > 40 || (this.lostT > 3 && pd > 8)) { this.teleportNear(); this.lostT = 0; }
    let want = dist > 0.8 ? Math.min(dist * 1.6, pd > 10 ? 7.5 : player.vel.length() > 5 ? 7 : 4.3) : 0; if (this._stroll) want = Math.min(want, 1.2);
    if (dist > 0.01) toGoal.normalize();
    this.vel.x = damp(this.vel.x, toGoal.x * want, 7, dt); this.vel.z = damp(this.vel.z, toGoal.z * want, 7, dt);
    if (this.dash) { this.vel.copy(this.dash.dir).multiplyScalar(this.dash.speed); this.dash.t -= dt; if (this.dash.t <= 0) this.dash = null; }
    const before = this.pos.clone(); this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    g.collision.resolve(this.pos, 0.32, 1.7, 0.55);
    const moved = before.distanceTo(this.pos), wanted = want * dt;
    if (wanted > 0.02 && moved < wanted * 0.3) { this.lostT += dt; const s = _v2.set(-toGoal.z, 0, toGoal.x).multiplyScalar(this.sideSign ||= 1); this.pos.addScaledVector(s, dt * 3); if (this.lostT > 1.2) this.sideSign *= -1; } else this.lostT = Math.max(0, this.lostT - dt);
    // jump / fall like the player (follows over walls and pillars)
    const gy = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6), wy = g.terrain.waterAt(this.pos.x, this.pos.z);
    this.yv -= 21 * dt; this.pos.y += this.yv * dt;
    const swim = wy !== null && wy - gy > 1.35;
    if (swim) { this.pos.y = damp(this.pos.y, wy - 1.28, 6, dt); this.yv = 0; }
    else if (this.pos.y <= gy) { this.pos.y = gy; this.yv = 0; } else if (this.pos.y - gy < 0.45 && this.yv <= 0) { this.pos.y = gy; this.yv = 0; }
    if (gy > this.pos.y + 0.5 && gy < this.pos.y + 3 && want > 0) this.yv = 8;
    const sp = Math.hypot(this.vel.x, this.vel.z);
    if (!this.target || sp > 1) this.yaw = dampAngle(this.yaw, sp > 0.3 ? Math.atan2(this.vel.x, this.vel.z) : this.faceYaw ?? this.yaw, 8, dt);
    ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw; ch.speed = sp; ch.grounded = this.yv === 0; ch.vy = this.yv; ch.vel = this.vel;
    ch.swimK = damp(ch.swimK, swim ? 1 : 0, 6, dt); if (ch.swimK < 0.01) ch.swimK = 0;
    ch.windV.set(g.sky.cur.wind * 3, 0, g.sky.cur.wind * 1.5);
    ch.lookTarget = this.talkLook ? this.talkLook : this.talking ? player.char.headPos : this.target ? this.target.center : pd < 5 && sp < 0.5 ? player.char.headPos : null;
    ch.update(dt, g.camera);
    this.energy = 100;
  }
}
const _c = new THREE.Vector3(); let _boomMat, _boomGeo, _stoneMat = null;
