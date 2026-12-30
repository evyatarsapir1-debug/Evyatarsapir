// Soldiers of the Ashen Host, the army of the Cinder Throne: people in crimson and black with ash-grey masks who throw
// fire. They keep their distance, circle you, wind up (a glow in the hand you can see coming) and hurl fireballs you can
// dodge, block with a shield or knock away with wind. Air throws them off their feet, earth and water slow them down.
// When defeated they fall, lie still and vanish in a puff of ash (no gore). They fit the same enemy list as the Hollows.
import * as THREE from 'three';
import { clamp, damp, dampAngle, rand } from '../core/util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _sph = new THREE.Sphere();
const BODIES = ['Military_Male_01', 'Police_Male_01', 'Police_Male_02', 'Police_Male_03', 'Security_Male_01'];
let maskGeo = null, maskMat = null, boltMat = null;

export class Soldier {
  static async create(game, pos, o = {}) {
    const body = o.body || BODIES[(Math.random() * BODIES.length) | 0];
    const ch = await game.humans.make(o.head || body, body, { height: o.height || rand(1.76, 1.88), cape: o.cape, capeLen: o.capeLen });
    ch.recolorOutfit({ shirt: o.shirt ?? 0x6e1410, pants: o.pants ?? 0x18120f, boots: 0x0c0a09 });
    if (o.prep) try { o.prep(ch); } catch (e) { /* plain uniform */ }
    if (game.state.phase === 'playing') await game.presend(ch, pos);
    ch.addTo(game.scene);
    return new Soldier(game, ch, pos, o);
  }
  constructor(game, ch, pos, o) {
    this.game = game; this.char = ch; this.o = o; this.team = 'enemy'; this.alive = true; this.kind = 'soldier';
    this.maxHp = o.hp || 70; this.hp = this.maxHp; this.radius = 0.5; this.tag = o.tag || 'ash';
    this.pos = pos.clone(); this.pos.y = game.collision.groundAt(pos.x, pos.z, 1e9); this.vel = new THREE.Vector3(); this.vy = 0; this.yaw = o.yaw || 0;
    this.center = new THREE.Vector3(); this.state = 'idle'; this.atkT = rand(1.5, 3); this.stun = 0; this.slow = 0; this.t = rand(0, 9);
    this.passive = !!o.passive; this.goal = null; this.cds = {}; this.power = 1;
    ch.root.position.copy(this.pos); ch.ground = (x, z) => game.collision.groundAt(x, z, this.pos.y + 0.6); ch.footIK = true;
    // an ash-grey half mask over the face (only the shades wear it now - the Throne's soldiers show their eyes under the helm)
    if (o.mask && ch.bones.head) {
      maskGeo ||= new THREE.SphereGeometry(0.105, 14, 10, -Math.PI * 0.5, Math.PI, Math.PI * 0.32, Math.PI * 0.36);
      maskMat ||= new THREE.MeshStandardMaterial({ color: 0x8a8580, roughness: 0.55, metalness: 0.3 });
      const m = new THREE.Mesh(maskGeo, maskMat); this.mask = m; game.scene.add(m);
    }
    this.hand = new THREE.Vector3();
  }
  goTo(p, run = false) { this.goal = p.clone(); this.run = run; }
  hit(dmg, el, dir, knock = 0, src, opts = {}) {
    if (src && src !== this.game.player && src.inParty) dmg *= 0.45;   // (friends help, but the hero does most of the fighting)
    if (!this.alive || this.invuln) return;
    const d = dmg * (this.armor ?? 1) * (src?.isPlayer ? 3.8 : 1);   // three good blows put a soldier down (it took eight or ten)
    this.hp -= d; this.aggro = true;   // armor: a boss no ordinary blow can bring down
    if (src && !this.passive) this.state = 'hunt';
    const k = el === 'air' ? Math.max(knock, 6) : knock;
    if (k) { this.vel.addScaledVector(dir, k * 0.9); if (k > 5) { this.vy = Math.min(7, 2 + k * 0.35); this.stun = Math.max(this.stun, 0.9); } }
    if (opts.stun || opts.shock) this.stun = Math.max(this.stun, opts.stun || 0.8);
    if (opts.slow || el === 'water' || el === 'earth') this.slow = Math.max(this.slow, opts.slow || 1.2);
    this.charging = undefined; this.atk = null; this.flashT = 0.15;
    // the blow shows on the body: knocked back along it; a heavy one throws him off his feet (he gets up again)
    if (d > 0 || k) {
      const g = this.game, hd = dir && dir.lengthSq() > 1e-6 ? dir : _v3.set(this.pos.x - g.player.pos.x, 0, this.pos.z - g.player.pos.z).normalize();
      this.char.flinch?.(hd, 0.2 + Math.min(0.32, d * 0.012 + k * 0.03));
      if (k > 5 && this.hp > d * 0 && !this.downT) { this.downT = 1.7; this.downDir = hd.clone(); this.stun = Math.max(this.stun, 1.7); }
      if (!opts.quiet) impact(g, this.center, hd, el);
      if (src?.isPlayer && d > 0) g.cam.shake = Math.max(g.cam.shake || 0, Math.min(0.22, 0.06 + d * 0.004));
      if (src?.isPlayer && d > 0) { const heavy = k > 5 || d >= 25, last = this.hp <= 0;   // (no freeze of the picture on a blow any more: on a phone every hit read as a stutter)
        if (last || heavy) g.cam.fov -= last ? 2.5 : 1.5;   // the lens punches in a touch with the blow and springs back
        if (last || heavy) blowRing(g, this.center, el, last);
        if (last || heavy) g.cam.shake = Math.max(g.cam.shake || 0, last ? 0.35 : 0.26);
        if ((heavy || last) && (this._grunt || 0) < this.t) { this._grunt = this.t + 1.2; g.audio.play('hurt', this.center, 0.8); } }
    }
    if (d > 0 && !opts.quiet) { this.game.hud?.damage(this.center, d, el); this.game.audio.play('hit', this.center); }
    if (src?.isPlayer && d > 0) this.game.progress.addXP(this.game.progress.active, Math.round(d * 0.3));
    this.hurtT = 0.35;
    if (this.hp <= 0) this.die(src);
  }
  die(src) {
    if (!this.alive) return; this.alive = false; this.dieT = 0; const g = this.game;
    // he falls the way the blow sent him: flung on his back, or pitching forward when it took him from behind
    this.atk = null; this.char.pose = null; { const v = this.vel, fw = v.x * Math.sin(this.yaw) + v.z * Math.cos(this.yaw), L = Math.hypot(v.x, v.z); this.fallS = fw > 1 ? 1 : -1; if (L > 1) this.yaw = Math.atan2(v.x * this.fallS, v.z * this.fallS); if (L > 9) v.multiplyScalar(9 / L); this.dieX = this.char.root.rotation.x || 0; }
    g.audio.play('hurt', this.center); this.char.play(null); this.char.footIK = false; this.char.root.rotation.order = 'YXZ';
    g.onEnemyKilled?.(this, src);
  }
  remove() { this.alive = false; this.gone = true; this.char.removeFrom(this.game.scene); try { this.char.dispose?.(); } catch (e) { /* */ } if (this.mask) this.game.scene.remove(this.mask); }
  _targets() { const g = this.game; return [g.player, g.companion?.inParty ? g.companion : null, g.companion2?.inParty ? g.companion2 : null, ...(g.spar && (this._vsMonks ??= Math.random() < 0.6) ? g.spar.F.map((f) => f.a).filter((a) => !a.offstage) : [])].filter((t) => t && !t.dead && !t.seat); }   // (and some of them take on the monks who fight beside him)
  update(dt) {
    const g = this.game, ch = this.char; this.t += dt;
    if (this.gone) return false;
    if (!this.alive) {   // falls back, lies still, then a puff of ash
      this.dieT += dt; const k = Math.min(1, this.dieT / 0.6), e = k * k;
      if (this.dieT < 1.6) { const gy = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6); this.vy -= 20 * dt; this.pos.y = Math.max(gy, this.pos.y + this.vy * dt); if (this.pos.y <= gy) this.vy = 0; const fr = Math.exp(-(this.vy ? 0.6 : 5) * dt); this.vel.x *= fr; this.vel.z *= fr; this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt; g.collision.resolve(this.pos, 0.32, 1.7, 0.5); }
      const X = (this.fallS || -1) * Math.PI / 2 * 0.95, x0 = this.dieX * (this.fallS || -1) > 0 ? this.dieX : 0;
      ch.root.position.set(this.pos.x, this.pos.y + Math.sin(e * Math.PI / 2) * 0.12, this.pos.z); ch.root.rotation.set(x0 + (X - x0) * e, this.yaw, 0);
      if (k >= 1 && !this.thud) { this.thud = true; g.magic.dust?.(this.pos.clone(), 0.8); g.audio.play('land', this.pos, 0.7); }
      if (this.dieT < 1.2) { ch.speed = 0; ch.grounded = true; ch.update(dt, g.camera); }
      if (this.mask) this._mask();
      if (this.dieT > 2.6) {
        g.particles.emit({ pos: this.pos.clone().setY(this.pos.y + 0.3), count: 30, radius: 0.9, spread: 0.2, vel: new THREE.Vector3(0, 0.8, 0), life: [0.8, 1.6], size: [0.6, 1.8], color: 0x5a5450, alpha: [0.6, 0], sprite: 'smoke', drag: 1.5 });
        g.particles.emit({ pos: this.pos.clone().setY(this.pos.y + 0.5), count: 14, radius: 0.6, vel: new THREE.Vector3(0, 1.5, 0), life: [0.6, 1.2], size: [0.1, 0.02], color: 0xff7030, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true });
        this.remove(); return false;
      }
      return true;
    }
    if (this.bent) { this.center.set(this.pos.x, this.pos.y + 1.1, this.pos.z); ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw; ch.speed = 0; ch.grounded = false; ch.vy = 0; ch.update(dt, g.camera); if (this.mask) this._mask(); this.vy = 0; return true; }
    // terrified (the water giant rose): running away from it as fast as they can, nothing else
    if (this.flee) { const d = _v.copy(this.pos).sub(this.flee).setY(0); if (d.lengthSq() < 0.01) d.set(1, 0, 0); d.normalize(); this.yaw = dampAngle ? dampAngle(this.yaw, Math.atan2(d.x, d.z), 6, dt) : Math.atan2(d.x, d.z);
      this.pos.x += Math.sin(this.yaw) * 5.6 * dt; this.pos.z += Math.cos(this.yaw) * 5.6 * dt; g.collision.resolve(this.pos, 0.3, 1.7, 0.5); this.pos.y = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 1);
      this.center.set(this.pos.x, this.pos.y + 1.1, this.pos.z); ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw; ch.speed = 5.6; ch.grounded = true; ch.vy = 0; ch.update(dt, g.camera); if (this.mask) this._mask(); return true; }
    this.stun -= dt; this.slow -= dt; this.hurtT = (this.hurtT || 0) - dt;
    const P = g.player, tg = this._targets();
    let tgt = null, td = 1e9; for (const t of tg) { const d = t.pos.distanceTo(this.pos); if (d < td * (t === P ? 1 : 0.8)) { tgt = t; td = d; } }
    if (this.passive || g.dialogue?.active) tgt = null;   // (nobody attacks in the middle of a conversation)
    if (tgt && (td < 30 || this.aggro)) this.state = 'hunt'; else if (!this.passive && td > 50) { this.state = 'idle'; this.aggro = false; }
    const sp = (this.run ? 4.6 : 3.4) * (this.slow > 0 ? 0.45 : 1);
    let want = _v.set(0, 0, 0);
    if (this.stun > 0) { /* stunned: slide */ }
    else if (this.state === 'hunt' && tgt) {
      const to = _v2.copy(tgt.pos).sub(this.pos).setY(0), d = to.length(); to.normalize();
      // he fights like a man, not a gun on legs: now keeps off and circles, now presses in close, and changes his mind
      if ((this.roleT = (this.roleT ?? 0) - dt) < 0) { this.roleT = rand(2.6, 5); this.pref = Math.random() < 0.5 ? rand(3, 4.2) : rand(6.5, 9); this.dirS = Math.random() < 0.5 ? 1 : -1; }
      const pref = this.o.melee ? 1.8 : this.pref;
      if (d > pref + 2) want.copy(to).multiplyScalar(4.6); else if (d < pref - 3) want.copy(to).multiplyScalar(-2.6); else want.set(-to.z, 0, to.x).multiplyScalar(this.dirS * clamp(0.4 + Math.sin(this.t * 1.1 + this.pos.x), 0, 1) * 2.5);
      for (const e of g.enemies) if (e !== this && e.alive) { const dd = this.pos.distanceTo(e.pos); if (dd < 2.2) want.add(_v2.copy(this.pos).sub(e.pos).setY(0).normalize().multiplyScalar(2)); }
      if (this.slow > 0) want.multiplyScalar(0.45);
      this.faceYaw = Math.atan2(tgt.pos.x - this.pos.x, tgt.pos.z - this.pos.z);
      this.atkT -= dt;
      if (this.charging === undefined && !this.atk && this.atkT < 0 && d < 24) {
        let busy = 0; for (const e of g.enemies) if (e !== this && e.alive && (e.atk || e.charging !== undefined) && e.atkTarget === tgt) busy++;
        if (busy >= 2) this.atkT = rand(0.3, 0.8);   // two at a time; the others circle and wait for an opening
        else { const q = Math.random(); this.move = d < 4.6 && q < 0.6 ? 'fan' : q < 0.5 ? 'combo' : q < 0.72 ? 'kick' : 'single'; this.charging = this.move === 'combo' ? 0.38 : 0.5; this.atkTarget = tgt; this.side = 1; g.audio.play('fireCast', this.pos, 0.5); }
      }
    } else if (this.goal) {
      const to = _v2.copy(this.goal).sub(this.pos).setY(0), d = to.length();
      if (d < 0.6) { this.goal = null; if (this.goalYaw !== undefined) this.faceYaw = this.goalYaw; } else { want.copy(to.normalize()).multiplyScalar(sp); this.faceYaw = Math.atan2(to.x, to.z); }
    }
    if (this.charging !== undefined) {
      this.charging -= dt; want.multiplyScalar(0.2);
      if (ch.pose?.kind !== 'punch' || ch.pose.k > 0.26) ch.pose = { kind: 'punch', k: 0.1, dur: 0.6, side: 1 }; ch.pose.k = Math.min(ch.pose.k, 0.25);   // the fist drawn back at the hip, burning
      this._handPos(); g.particles.emit({ pos: this.hand, count: 2, radius: 0.08, life: [0.15, 0.35], size: [0.5, 0.1], color: 0xffc060, color1: 0xff4010, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, exact: true });
      if (this.charging <= 0) { this.charging = undefined; this.atkT = rand(1.9, 3.4); if (this.stun <= 0 && this.atkTarget) this.atk = { n: this.move === 'combo' ? (Math.random() < 0.5 ? 3 : 2) : 1, i: 0, t: 0 }; }
    }
    if (this.atk) {   // the blows themselves: one, or a quick left-right(-left), each with a step into it
      const A = this.atk, fan = this.move === 'fan', kick = fan || this.move === 'kick'; want.multiplyScalar(0.25); A.t -= dt;
      if (A.hit !== undefined && (A.hit -= dt) < 0) { A.hit = undefined; if (fan) this._fan(this.atkTarget); else this._throw(this.atkTarget, A.n > 1 ? 0.55 : 1, kick); }
      if (A.t <= 0) {
        if (A.i >= A.n || this.stun > 0) this.atk = null;
        else { const s1 = A.i % 2 ? -1 : 1; this.side = s1; A.i++; A.t = kick ? 0.7 : 0.34; A.hit = kick ? 0.24 : 0.13; ch.pose = { kind: kick ? 'kick' : 'punch', k: kick ? 0 : 0.2, dur: kick ? 0.62 : 0.42, side: s1 }; this.vel.x += Math.sin(this.yaw) * 1.8; this.vel.z += Math.cos(this.yaw) * 1.8; }
      }
    } else if (this.state === 'hunt' && tgt && this.charging === undefined && !ch.pose && this.stun <= 0 && !this.downT) ch.pose = { kind: 'guard', k: 0, dur: 0.5, hold: true, ph: this.pos.x };
    else if (ch.pose?.kind === 'guard' && (this.stun > 0 || this.state !== 'hunt')) ch.pose.hold = false;
    this.vel.x = damp(this.vel.x, want.x, this.stun > 0 ? 1.5 : 6, dt); this.vel.z = damp(this.vel.z, want.z, this.stun > 0 ? 1.5 : 6, dt);
    this.pos.x += this.vel.x * dt; this.pos.z += this.vel.z * dt;
    g.collision.resolve(this.pos, 0.32, 1.7, 0.5);
    const gy = g.collision.groundAt(this.pos.x, this.pos.z, this.pos.y + 0.6);
    this.vy -= 20 * dt; this.pos.y += this.vy * dt; if (this.pos.y <= gy) { if (this.vy < -6) g.magic.dust?.(this.pos.clone(), 0.5); this.pos.y = gy; this.vy = 0; }
    if (this.downT) { this.downT = Math.max(0, this.downT - dt); if (!this.downT) { ch.root.rotation.x = 0; ch.footIK = true; } }
    if (this.faceYaw !== undefined && !this.downT) this.yaw = dampAngle(this.yaw, this.faceYaw, 7, dt);
    this.center.set(this.pos.x, this.pos.y + 1.1, this.pos.z);
    // animation (cheaper when far and off screen)
    const near = P.pos.distanceTo(this.pos), seen = !g.viewFrustum || near < 8 || g.viewFrustum.intersectsSphere(_sph.set(this.center, 1.3));
    this.skip = (this.skip || 0) + dt; if (!seen && this.skip < 0.2) return true; const sdt = Math.min(this.skip, 0.25); this.skip = 0;
    if (near > 13 && g.input?.isTouch && (this._half = !this._half)) { this.skip = sdt; return true; }   // far off: every other frame is enough
    ch.root.position.copy(this.pos); ch.root.rotation.y = this.yaw;
    if (this.downT) {   // 0-0.35 s falling back, then lying, the last 0.5 s getting up
      const T = 1.7 - this.downT, fall = Math.min(1, T / 0.35), up = Math.min(1, Math.max(0, (0.5 - this.downT) / 0.5)), e = fall * fall * (1 - up * up * (3 - 2 * up));
      ch.root.rotation.order = 'YXZ'; ch.root.rotation.x = -1.42 * e; ch.footIK = false;
      if (fall >= 1 && !this._thudD) { this._thudD = true; g.magic.dust?.(this.pos.clone(), 0.6); g.audio.play('land', this.pos, 0.6); }
    } else this._thudD = false;
    ch.speed = Math.hypot(this.vel.x, this.vel.z); ch.grounded = this.vy === 0; ch.vy = this.vy; ch.vel = this.vel;
    ch.lookTarget = this.state === 'hunt' && tgt ? tgt.char?.headPos || null : this.lookAt || null;
    ch.update(sdt, g.camera);
    if (this.mask) this._mask();
    return true;
  }
  _mask() { const h = this.char.bones.head; if (!h) return; h.getWorldPosition(this.mask.position); const q = this.char.root.quaternion; this.mask.quaternion.copy(q); this.mask.position.add(_v.set(0, 0.035, 0.035).applyQuaternion(q)); if (!this.alive) this.mask.quaternion.copy(this.char.root.quaternion); }
  _handPos() { if (this.char.handPos) this.char.handPos((this.side || 1) > 0 ? 'R' : 'L', this.hand); else this.hand.copy(this.center).add(_v.set(Math.sin(this.yaw) * 0.5, 0.3, Math.cos(this.yaw) * 0.5)); }
  // close in: a high kick that throws a low sheet of flame before him
  _fan(tgt) {
    const g = this.game, a0 = this.yaw, at = this.pos.clone().setY(this.pos.y + 0.9);
    for (let i = -3; i <= 3; i++) { const a = a0 + i * 0.17, d = new THREE.Vector3(Math.sin(a), 0.04, Math.cos(a));
      g.particles.emit({ pos: at.clone().addScaledVector(d, 0.6), count: 4, radius: 0.15, vel: d.clone().multiplyScalar(11), velSpread: 1.4, life: [0.25, 0.5], size: [0.6, 1.5], color: 0xffe0a0, color1: 0xd03008, intensity: 3, alpha: [0.95, 0], sprite: 'flame', add: true, drag: 2.2 }); }
    g.particles.emit({ pos: at, count: 8, radius: 0.4, vel: new THREE.Vector3(Math.sin(a0) * 5, 1, Math.cos(a0) * 5), velSpread: 2, life: [0.4, 0.9], size: [0.05, 0.02], color: 0xffa040, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, gravity: 5 });
    g.audio.play('fireBoom', this.pos, 0.6);
    for (const t of this._targets()) { const dx = t.pos.x - this.pos.x, dz = t.pos.z - this.pos.z, d = Math.hypot(dx, dz); if (d > 5 || d < 0.01 || (dx * Math.sin(a0) + dz * Math.cos(a0)) / d < 0.72) continue; t.hurt?.((this.o.dmg || 11) * 0.8, 'fire', new THREE.Vector3(dx / d, 0, dz / d)); }
  }
  _throw(tgt, k = 1, kick = false) {
    const g = this.game; this._handPos();
    const aimP = tgt.center ? tgt.center.clone() : tgt.pos.clone().setY(tgt.pos.y + 1.1);
    if (tgt.vel) aimP.addScaledVector(tgt.vel, 0.35);
    const dir = aimP.clone().sub(this.hand).normalize(), atMonk = g.spar?.F.some((f) => f.a === tgt);
    if (atMonk) g.spar.threat(tgt, dir);
    fireBolt(g, kick ? this.hand.clone().setY(this.pos.y + 1).addScaledVector(dir, 0.5) : this.hand.clone(), dir, (this.o.dmg || 11) * k, this, 17, atMonk ? { target: aimP } : {});
  }
}

// a ball of fire thrown by the Host (also used by the scenes): flies straight, burns whoever it touches, bursts on walls
// where a blow lands: a burst that belongs to the element (embers and smoke, a splash, chips of stone and dust, a
// ring of blown dust) and a short flash of light for fire
// a heavy blow: a crisp ring in the element's own colour and a spray of bright splinters
const RING = { fire: 0xff9040, water: 0x7fd0ff, ice: 0xbfe8ff, earth: 0xc8b080, air: 0xf4f8ff };
function blowRing(g, at, el, last) {
  const P = g.particles, c = RING[el] ?? 0xffffff;
  P.emit({ pos: at, count: last ? 2 : 1, life: [0.22, 0.34], size: [0.3, last ? 4.2 : 2.8], color: c, intensity: 1.8, alpha: [0.8, 0], sprite: 'ring', add: true, exact: true });
  P.emit({ pos: at, count: last ? 16 : 9, spread: 0.1, radial: last ? 9 : 6, life: [0.18, 0.4], size: [0.1, 0.02], color: c, intensity: 2.6, alpha: [1, 0], sprite: 'spark', add: true, drag: 4, gravity: 5 });
}
export function impact(g, at, dir, el) {
  const P = g.particles, d = dir || new THREE.Vector3(0, 0, 1), fw = d.clone().setY(0.3).normalize();
  if (el === 'fire') {
    P.emit({ pos: at, count: 18, radius: 0.15, vel: fw.clone().multiplyScalar(3), velSpread: 3, life: [0.2, 0.45], size: [0.7, 0.1], color: 0xffd080, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, drag: 3 });
    P.emit({ pos: at, count: 12, radius: 0.1, vel: fw.clone().multiplyScalar(4).setY(2), velSpread: 3, life: [0.5, 1.1], size: [0.06, 0.02], color: 0xffa040, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, gravity: 6 });
    P.emit({ pos: at, count: 4, radius: 0.2, vel: new THREE.Vector3(0, 1.2, 0), life: [0.8, 1.5], size: [0.4, 1.4], color: 0x2a2420, alpha: [0.4, 0], sprite: 'smoke', drag: 1.2 });
    const L = g.magic.light?.(0xff8a40, 2.6, at, 7); if (L) setTimeout(() => g.magic.freeLight(L), 140);
  } else if (el === 'water' || el === 'ice') {
    P.emit({ pos: at, count: 26, radius: 0.2, vel: fw.clone().multiplyScalar(4).setY(1.5), velSpread: 3, life: [0.4, 0.8], size: [0.12, 0.3], color: 0xd8f2ff, alpha: [0.85, 0], sprite: 'drop', gravity: 11 });
    P.emit({ pos: at, count: 6, radius: 0.3, radial: 2, life: [0.4, 0.8], size: [0.5, 1.2], color: 0xffffff, alpha: [0.4, 0], sprite: 'smoke', drag: 2 });
  } else if (el === 'earth') {
    P.emit({ pos: at, count: 14, radius: 0.2, vel: fw.clone().multiplyScalar(4).setY(3), velSpread: 3, life: [0.6, 1.1], size: [0.08, 0.16], color: 0x7a6650, alpha: [1, 0.8], sprite: 'chip', gravity: 14 });
    P.emit({ pos: at, count: 10, radius: 0.35, radial: 2.5, life: [0.6, 1.2], size: [0.6, 1.6], color: 0x9a8a70, alpha: [0.45, 0], sprite: 'dust', drag: 2 });
  } else {
    P.emit({ pos: at, count: 16, radius: 0.25, vel: fw.clone().multiplyScalar(6), velSpread: 2, life: [0.25, 0.5], size: [0.05, 0.9], color: 0xf2f8ff, alpha: [0.6, 0], sprite: 'streak', drag: 2 });
    P.emit({ pos: at.clone().setY(at.y - 0.9), count: 10, radius: 0.5, radial: 3, life: [0.5, 1], size: [0.6, 1.4], color: 0xcfc6b4, alpha: [0.35, 0], sprite: 'dust', drag: 2.2 });
  }
}

export function fireBolt(g, from, dir, dmg, owner, speed = 17, opts = {}) {
  boltMat ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 1.3, 0.35) });
  // no ball: a living tongue of fire - a hot white-yellow heart, a plume of flame streaming behind it, and smoke
  const core = new THREE.Mesh(g.magic.sphere, boltMat); core.scale.setScalar(opts.big ? 0.2 : 0.08); core.visible = false; g.scene.add(core);
  const b = { pos: from.clone(), vel: dir.clone().multiplyScalar(speed), t: 0, mesh: core, alive: true, fire: true };
  g.enemyProj.push(b); g.audio.play('fireCast', from, 0.6);
  const big = !!opts.big, K = big ? 2 : 1, back = dir.clone().multiplyScalar(-speed * 0.22), prev = from.clone(), tmp = new THREE.Vector3();
  // the burst from the hand: a short cone of flame thrown forward
  g.particles.emit({ pos: from, count: 14 * K, radius: 0.15, vel: dir.clone().multiplyScalar(speed * 0.35), spread: 0.1, velSpread: speed * 0.09, life: [0.18, 0.4], size: [0.9 * K, 0.15], color: 0xfff0b0, color1: 0xe04010, intensity: 3.2, alpha: [1, 0], sprite: 'flame', add: true, drag: 2.5 });
  b.update = (dt) => {
    b.t += dt; prev.copy(b.pos); b.pos.addScaledVector(b.vel, dt); core.position.copy(b.pos);
    const grow = Math.min(1, b.t * 5 + 0.35);
    for (let s2 = 0; s2 < 3; s2++) { tmp.copy(prev).lerp(b.pos, (s2 + 1) / 3);
      g.particles.emit({ pos: tmp, count: big ? 4 : 2, radius: (big ? 0.55 : 0.22) * grow, vel: back, spread: 0.12, velSpread: 0.9, life: [0.22, 0.5], size: [(big ? 2.6 : 1.15) * grow, 0.2], color: 0xffc860, color1: 0xc8280a, intensity: 3, alpha: [0.95, 0], sprite: 'flame', add: true, exact: true });
      g.particles.emit({ pos: tmp, count: 1, radius: 0.05, life: [0.08, 0.16], size: [(big ? 1.1 : 0.5) * grow, 0.1], color: 0xfff8e0, color1: 0xffc060, intensity: 4, alpha: [1, 0], sprite: 'glow', add: true, exact: true }); }
    if (Math.random() < (big ? 0.7 : 0.35)) g.particles.emit({ pos: b.pos, count: 1, radius: 0.3 * K, vel: new THREE.Vector3(0, 1.2, 0), life: [0.6, 1.2], size: [0.4 * K, 1.6 * K], color: 0x2a2220, alpha: [0.35, 0], sprite: 'smoke', drag: 1 });
    let hit = null;
    if (!opts.scene) for (const t of [g.player, g.companion?.inParty ? g.companion : null, g.companion2?.inParty ? g.companion2 : null]) if (t && !t.seat && (t.center || t.pos).distanceTo(b.pos) < 0.8) hit = t;
    const gy = g.collision.groundAt(b.pos.x, b.pos.z, b.pos.y + 0.3);
    if (hit || b.t > (opts.life || 3) || b.pos.y < gy || (!opts.scene && g.magic._solidAt?.(b.pos, null)) || (opts.target && b.pos.distanceTo(opts.target) < 1.2)) {
      if (hit) hit.hurt(dmg, 'fire', b.vel.clone().setY(0).normalize());
      const k = opts.big ? 2.6 : 1.3;
      g.particles.emit({ pos: b.pos, count: 22 * k | 0, radius: 0.2, radial: 4 * k, life: [0.3, 0.7], size: [1.2 * k, 0.2], color: 0xffd080, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, drag: 3 });
      g.particles.emit({ pos: b.pos, count: 8 * k | 0, radius: 0.4, radial: 1.2, vel: new THREE.Vector3(0, 1, 0), life: [1, 2], size: [1, 3 * k], color: 0x2a2018, alpha: [0.5, 0], sprite: 'smoke', drag: 1.2 });
      g.audio.play('fireBoom', b.pos, opts.big ? 1.2 : 0.7); if (opts.big) g.magic.shake?.(0.35, b.pos);
      b.alive = false;
    }
    if (!b.alive) g.scene.remove(core);
    return b.alive;
  };
  return b;
}
