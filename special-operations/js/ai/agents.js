// AI for everyone who isn't you. One Agent drives one Human: it walks paths from the nav grid, sees (field of view +
// line of sight, staggered checks), hears gunfire, remembers where it last saw a threat, takes cover (points where a
// wall stands between it and the threat), and shoots in short bursts whose accuracy improves as it settles its aim.
// Teammates follow you in formation, obey orders (follow / hold / move / attack / breach), run mission scripts and
// talk on the radio in their own style. Enemies idle, patrol, guard, investigate noises and fight from cover.
import * as THREE from 'three';
import { WEAPONS } from '../game/weapons.js';
import { line, bearing } from '../game/unit.js';

const _v = new THREE.Vector3(), _w = new THREE.Vector3(), _c = new THREE.Vector3();
// the flash of an enemy scope catching the light: the warning that a sniper is aiming at you
let GLINT_MAT = null;
function glintSprite() {
  if (!GLINT_MAT) { const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,1)'); g.addColorStop(0.15, 'rgba(255,250,220,0.9)'); g.addColorStop(1, 'rgba(255,240,200,0)'); x.fillStyle = g; x.fillRect(0, 0, 64, 64); x.fillStyle = 'rgba(255,255,255,0.8)'; x.fillRect(0, 31, 64, 2); x.fillRect(31, 0, 2, 64);
    GLINT_MAT = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(c), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, sizeAttenuation: false }); }
  const s = new THREE.Sprite(GLINT_MAT); s.scale.setScalar(0.05); s.renderOrder = 9; return s;
}
const rnd = (a, b) => a + Math.random() * (b - a);

export class Agent {
  constructor(game, human, o = {}) {
    this.G = game; this.h = human; this.team = o.team || human.team; this.W = WEAPONS[o.weapon || human.o.weapon || 'carbine'];
    this.path = null; this.pi = 0; this.goal = null; this.runSpeed = 1.4; this.stance = 'stand';
    this.target = null; this.lastSeen = null; this.lastSeenT = -99; this.seeT = 0; this.fireT = rnd(0.5, 1.5); this.burst = 0; this.aimSettle = 0;
    this.ammo = this.W.mag; this.reloadT = 0; this.coverT = 0; this.cover = null; this.mode = 'idle'; this.alert = 0;
    this.view = o.view ?? 85; this.fov = o.fov ?? 1.1; this.acc = o.acc ?? 1; this.react = o.react ?? 0.5; this.thinkT = rnd(0, 0.3);
    human.agent = this;
    human.onHurt = (d, from) => this.hurt(d, from);
  }
  get pos() { return this.h.pos; }
  get dead() { return this.h.dead; }
  // ---------------------------------------------------------------- movement
  goTo(x, z, speed = 1.4, stance, y) {
    // in or into a building with floors: its own walking graph (stairs, landings, doors); y says which floor
    const Bs = this.G.world.buildings, Bd = Bs && Bs.find((b) => b.inside(x, z) || b.inside(this.pos.x, this.pos.z));
    if (Bd && y == null) y = Bd.inside(x, z) ? (this.team === 'red' ? this.pos.y : this.G.leaderPos().y) : undefined;
    if (this.goal && Math.hypot(this.goal.x - x, this.goal.z - z) < 0.6 && Math.abs((this.goal.y ?? 0) - (y ?? 0)) < 1.2 && this.path) { this.runSpeed = speed; return; }
    // a search that found no way there: not again at once for the same place (it would run every frame)
    if (this.noWay && this.G.time < this.noWay.t && Math.hypot(this.noWay.x - x, this.noWay.z - z) < 6) { this.runSpeed = speed; return; }
    // a time budget for route searches each frame, for everyone together: the rest wait a frame or two (keeping the
    // way they were going) - never a frame frozen while thirty soldiers each look for the way out of the base
    const G = this.G; if (G.navFrame !== G.time) { G.navFrame = G.time; G.navMs = 0; }
    if (!Bd && G.navMs > 5 && this.path) { this.runSpeed = speed; return; }   // (one with no way to go yet always gets his search)
    this.goal = { x, z, y }; this.runSpeed = speed; if (stance) this.stance = stance;
    const t0 = performance.now();
    this.path = Bd ? Bd.route(this.pos, { x, z, y: y ?? this.pos.y }, this.G.nav, this.G.physics) : this.G.nav.path(this.pos.x, this.pos.z, x, z); this.pi = 0; this.stuckT = 0;
    G.navMs += performance.now() - t0;
    // how far it really is on foot (round the walls, through the gate) - not the straight line
    { let L = 0, ox = this.pos.x, oz = this.pos.z; for (const q of this.path || []) { L += Math.hypot(q.x - ox, q.z - oz); ox = q.x; oz = q.z; } this.pathLen = L; }
    if (!Bd && !this.G.nav.lastFound) this.noWay = { x, z, t: this.G.time + 1.5 }; else this.noWay = null;
  }
  stop() { this.path = null; this.goal = null; this.h.wish.set(0, 0, 0); }
  arrived(r = 0.8) { return !this.goal || (Math.hypot(this.goal.x - this.pos.x, this.goal.z - this.pos.z) < r && (this.goal.y == null || Math.abs(this.goal.y - this.pos.y) < 1.4)); }
  steer(dt) {
    const h = this.h;
    if (!this.path || this.pi >= this.path.length) { h.wish.set(0, 0, 0); if (this.path) this.path = null; return; }
    const p = this.path[this.pi], dx = p.x - h.pos.x, dz = p.z - h.pos.z, d = Math.hypot(dx, dz);
    const last = this.pi === this.path.length - 1;
    if (d < (last ? 0.5 : p.y != null ? 0.6 : p.door ? 0.4 : 1.0) && (p.y == null || Math.abs(p.y - h.pos.y) < 1.0)) { this.pi++; if (this.pi >= this.path.length) { h.wish.set(0, 0, 0); this.path = null; } return; }
    let sp = this.runSpeed * (this.stance === 'crouch' ? 0.62 : 1); if (last && d < 2) sp *= Math.max(0.35, d / 2);
    h.wish.set(dx / d * sp, 0, dz / d * sp);
    // keep apart from other people
    for (const o of this.G.actors) { if (o === h || o.dead || Math.abs(o.pos.y - h.pos.y) > 1.5) continue; const ox = h.pos.x - o.pos.x, oz = h.pos.z - o.pos.z, od = ox * ox + oz * oz; if (od < 1.1 && od > 1e-4) { const k = (1.1 - od) * 1.6; h.wish.x += ox * k; h.wish.z += oz * k; } }
    // stuck detection: re-path
    this.stuckT = h.speed < 0.2 ? (this.stuckT || 0) + dt : 0;
    // inside a building: wedged on a stair (not moving for real) - stand up on it; still nothing - step to the next point
    if (p.y != null && dt > 0) {
      const lp = this._lp || (this._lp = { x: h.pos.x, z: h.pos.z, t: 0 });
      if (Math.hypot(h.pos.x - lp.x, h.pos.z - lp.z) > 0.25) { lp.x = h.pos.x; lp.z = h.pos.z; lp.t = 0; }
      else if ((lp.t += dt) > 2.5) { const g = this.G.physics.groundAt(h.pos.x, h.pos.z, h.pos.y + 0.75); if (g > h.pos.y + 0.05) h.pos.y = g; if (lp.t > 5 && d < 3) { h.pos.set(p.x, p.y, p.z); lp.t = 0; } }
    }
    if (this.stuckT > 1.5 && this.goal) { const g = this.goal, k = g.y != null ? 0.3 : 1; this.goal = null; this.goTo(g.x + rnd(-k, k), g.z + rnd(-k, k), this.runSpeed, undefined, g.y); }
  }
  // ---------------------------------------------------------------- senses
  hostiles() {
    const G = this.G, out = [];
    if (this.team === 'red') { if (!G.player.dead && G.playerActive && (!G.player.downed || G.player.pos.distanceTo(this.pos) < 7)) out.push(G.playerProxy); for (const a of G.actors) if (!a.dead && a.team === 'blue' && !a.seat) out.push(a); }
    else for (const a of G.actors) if (!a.dead && a.team === 'red' && !a.surrendered && !a.seat) out.push(a);
    return out;
  }
  canSee(t, range = this.view) {
    const e = this.h.eyePos(_v), tp = t.chest(_w), d = e.distanceTo(tp);
    if (d > range) return false;
    // field of view (wide when alert)
    const yaw = this.h.yaw, fx = Math.sin(yaw), fz = Math.cos(yaw), dx = (tp.x - e.x) / d, dz = (tp.z - e.z) / d;
    const fov = this.alert > 0.5 ? 1.9 : this.fov;
    if (d > 6 && Math.acos(Math.max(-1, Math.min(1, fx * dx + fz * dz))) > fov) return false;
    // concealment: prone / crouched targets far away are hard to see
    const scoped = this.W.type === 'sniper';
    const inVeh = t.isPlayer && this.G.player.vehicle;
    if (t.isPlayer && !inVeh && this.G.player.stance === 2 && d > (scoped ? 260 : 60)) return false;
    if (t.isPlayer && !inVeh && this.G.player.stance === 1 && d > (scoped ? 500 : 140)) return false;
    return this.G.physics.clear(e, tp, inVeh ? inVeh.box : null);   // in a vehicle: they see (and shoot at) the vehicle
  }
  perceive(dt) {
    if ((this.thinkT -= dt) > 0) return; this.thinkT = rnd(0.2, 0.35);
    let best = null, bd = 1e9;
    for (const t of this.hostiles()) { const d = t.pos.distanceTo(this.pos); if (d < bd && this.canSee(t)) { bd = d; best = t; } }
    if (best) {
      if (this.target !== best) { this.aimSettle = 0; this.onSpot?.(best, bd); if (this.team === 'red' && !this.target) this.fireT = Math.max(this.fireT, this.react * rnd(0.7, 1.2)); }   // surprised: a moment before the first shot
      this.target = best; this.lastSeen = best.pos.clone(); this.lastSeenT = this.G.time; this.alert = 1;
    } else if (this.target && (this.G.time - this.lastSeenT > 0.6 || this.target.dead)) this.target = null;
  }
  hear(p, radius) { if (this.dead) return; const d = p.distanceTo(this.pos); if (d < radius) { this.alert = Math.max(this.alert, 1 - d / radius * 0.5); if (!this.target) this.noise = p.clone(); } }
  // ---------------------------------------------------------------- combat
  shoot(dt) {
    const h = this.h, t = this.target;
    if (this.reloadT > 0) { this.reloadT -= dt; if (this.reloadT <= 0) this.ammo = this.W.mag; h.aimAt = null; return; }
    if (!t || t.dead) { h.aimAt = null; return; }
    const tp = t.chest(new THREE.Vector3()); if (t.isPlayer) tp.y -= 0.15;
    h.aimAt = tp;
    if (h.aimK < 0.85 || h.speed > 2.2) return;
    this.aimSettle = Math.min(1, this.aimSettle + dt / (0.8 + this.react));
    if (this.team === 'blue' && this.order === 'hunt' && tp.distanceTo(h.pos) < 10) this.aimSettle = Math.max(this.aimSettle, 0.85);   // room clearing: quick, close shots
    if (this.W.type === 'sniper' && this.team === 'red') {   // a sniper lines up the shot: the glint gives him away first
      this.snipeT = (this.snipeT || 0) + dt; this.glintOn = true;
      if (!this.warned) { this.warned = true; this.G.mission?.onSniper?.(this); }
      if (this.snipeT < 2.6) return;
    }
    if ((this.fireT -= dt) > 0) return;
    if (this.ammo <= 0) { this.reloadT = this.W.reload * 1.2; this.onReload?.(); return; }
    // burst
    if (this.burst <= 0) this.burst = this.W.type === 'sniper' || this.W.type === 'dmr' ? 1 : Math.round(rnd(2, 5));
    this.burst--; this.ammo--;
    this.fireT = this.burst > 0 ? 60 / this.W.rpm * rnd(1, 1.4) : rnd(0.6, 1.6) * (this.team === 'red' ? 1.2 : 0.9);
    const m = h.muzzle(new THREE.Vector3()), e = h.eyePos(new THREE.Vector3()), d = e.distanceTo(tp);
    // inaccuracy: a miss radius that shrinks as the aim settles, grows with distance, target motion and suppression
    const tv = t.isPlayer ? this.G.player.hSpeed : t.speed || 0;
    const miss = (0.25 + d * 0.022) * (1.6 - this.aimSettle) * (1 + tv * 0.25) * (1 + (this.suppress || 0)) / this.acc * (t.isPlayer && this.G.player.stance ? 1.3 : 1) * (this.h.downed ? 1.8 : 1);
    const aim = tp.clone().add(_c.set(rnd(-1, 1), rnd(-0.7, 1), rnd(-1, 1)).multiplyScalar(miss));
    const dir = aim.sub(e).normalize();
    this.G.ballistics.fire({ from: e.clone().addScaledVector(dir, 0.6), dir, W: this.W, owner: this.team, shooter: h, tracerFrom: m, tracer: this.team === 'red' ? 0.3 : 0.2, dmgK: this.team === 'red' ? (this.G.diff?.dmg ?? 1) * (this.W.type === 'sniper' ? (t.isPlayer ? 0.42 : 0.5) : 1) : 1 });
    if (this.W.type === 'sniper') this.snipeT = 0.9;   // the next shot comes quicker, but not at once
    this.G.fx.flash(m, this.W.type === 'sniper' ? 1.3 : 0.8, true); if (h.gun) h.gun.mflash = 0.05;
    this.G.audio.shot(this.W.sound, m.x, m.y, m.z); this.lastShotT = this.G.time;
    this.G.alertNoise(m, 160, this);
    h.flinch = Math.max(h.flinch, 0.15);
  }
  // a spot near here where a wall/rock is between us and the threat (and from where we can still pop up)
  findCover(threat, maxR = 14) {
    const G = this.G, ph = G.physics, best = { s: 1e9, p: null };
    for (let i = 0; i < 28; i++) {
      const a = rnd(0, 6.28), r = rnd(1.5, maxR), x = this.pos.x + Math.cos(a) * r, z = this.pos.z + Math.sin(a) * r;
      if (!G.nav.freeAt(x, z)) continue;
      const y = ph.groundAt(x, z, this.pos.y + 1);
      if (Math.abs(y - this.pos.y) > 2.5) continue;
      const lo = _v.set(x, y + 0.8, z), dx = threat.x - x, dz = threat.z - z, dy = threat.y - lo.y, L = Math.hypot(dx, dy, dz);
      const hit = ph.ray(lo.x, lo.y, lo.z, dx / L, dy / L, dz / L, Math.min(L, 6));
      if (!hit || hit.t > 2.5) continue;
      if (G.actors.some((o) => o !== this.h && !o.dead && o.agent?.cover && Math.hypot(o.agent.cover.x - x, o.agent.cover.z - z) < 1.2)) continue;
      const s = r + (hit.t * 2) - (this.team === 'blue' ? 0 : 0);
      if (s < best.s) { best.s = s; best.p = { x, z }; }
    }
    return best.p;
  }
  hurt(d, from) {
    this.alert = 1; this.suppress = Math.min(1, (this.suppress || 0) + 0.5); this.coverT = 0;
    if (from && from !== 'player' && from.pos && !this.target) { this.lastSeen = from.pos.clone(); }
    if (from === 'player' && this.team === 'red' && !this.target) this.lastSeen = this.G.player.pos.clone();
  }
  update(dt) {
    if (this.glint || (this.W.type === 'sniper' && this.team === 'red')) this.updateGlint(dt);
    if (this.dead) return;
    if (this.seatedIn) { this.target = null; this.h.aimAt = null; this.h.wish.set(0, 0, 0); return; }   // riding in a vehicle
    if (this.stunT > 0) { this.stunT -= dt; this.target = null; this.h.aimAt = null; this.h.wish.set(0, 0, 0); this.h.wantCrouch = true; this.h.gesture = 'nervous'; this.steer(0); return; }   // a flashbang: blind and deaf for a few seconds
    this.suppress = Math.max(0, (this.suppress || 0) - dt * 0.3);
    this.perceive(dt); this.think(dt); this.steer(dt);
    this.h.wantCrouch = this.stance === 'crouch';
  }
  updateGlint(dt) {
    const G = this.G;
    if (!this.glint) { this.glint = glintSprite(); G.scene.add(this.glint); }
    const on = !this.dead && this.glintOn && this.h.aimAt && this.target;
    this.glintOn = false;
    if (!on) { this.glint.visible = false; if (!this.target) this.snipeT = 0; if (this.dead && this.glint.parent) G.scene.remove(this.glint); return; }
    const e = this.h.eyePos(_v), f = this.h.aimAt; _c.copy(f).sub(e).normalize();
    this.glint.position.copy(e).addScaledVector(_c, 0.55);
    const k = 0.5 + 0.5 * Math.sin(G.time * 9);
    this.glint.visible = true; this.glint.scale.setScalar(0.05 + 0.07 * k * Math.min(1, (this.snipeT || 0) / 1.5));
  }
  think() {}
}

// ======================================================================================= teammates
export class Teammate extends Agent {
  constructor(game, human, member, o = {}) {
    super(game, human, { team: 'blue', acc: o.acc ?? 1.6, react: 0.35, view: o.view ?? 140, ...o });
    this.M = member; this.order = 'follow'; this.slot = o.slot ?? 0; this.barkT = 0; this.script = null; this.lastKillBark = 0;
    this.who = { name: member.short, call: member.call, voice: member.voice, pitch: member.pitch, rate: member.rate, human };
  }
  // the soldiers talk little: a call now and then in a fight, never a stream of chatter (one voice at a time,
  // half a minute between calls across the whole team)
  bark(kind, vars, o = {}) {
    if (kind === 'sector' || kind === 'reload') return;
    const G = this.G; if (G.time - (G.lastBark ?? -99) < (kind === 'contact' ? 25 : 40)) return; G.lastBark = G.time;
    if (this.G.time < this.barkT && !o.force) return;
    this.barkT = this.G.time + (o.cool ?? 7);
    this.G.radio.say(this.who, line(this.M, kind, vars), { local: o.local ?? (this.pos.distanceTo(this.G.player.pos) < 12 && this.G.playerActive) });
  }
  onSpot(t, d) { if (this.G.time - (this.G.lastContact || -99) > 6) { this.G.lastContact = this.G.time; this.bark('contact', { dir: bearing(this.pos.x, this.pos.z, t.pos.x, t.pos.z), dist: Math.round(d / 5) * 5 }, { cool: 5 }); } }
  onReload() { if (Math.random() < 0.35) this.bark('reload', {}, { cool: 12 }); }
  onKill() { if (this.G.time - this.lastKillBark > 4 && Math.random() < 0.6) { this.lastKillBark = this.G.time; this.bark('kill', {}, { cool: 3, force: true }); } }
  think(dt) {
    const G = this.G, P = G.player;
    if (this.board) { this.h.aimAt = null; G.vehicles.boardStep(this); return; }   // getting into your vehicle
    if (this.medicFor) return;   // running to you / treating you (see Medic)
    if (this.target) this.shoot(dt); else { this.h.aimAt = null; }
    // the player shooting nearby makes the team look where you look
    if (this.script) { this.runScript(dt); return; }
    const leaderPos = G.leaderPos(), lyaw = G.leaderYaw();
    if (this.order === 'hold') {
      const far = this.holdAt ? Math.hypot(this.holdAt.x - this.pos.x, this.holdAt.z - this.pos.z) : 0;
      if (this.holdAt && far > (this.holdRun ? 0.7 : 1.5) && (!this.path || this.holdRun)) this.goTo(this.holdAt.x, this.holdAt.z, this.holdRun && far > 2 ? 4.4 : 2.5);
      if (far < 1 && this.holdFace != null && !this.target) { this.h.faceYaw = this.holdFace; this.stance = 'crouch'; }
      this.stance = this.target || this.alert > 0.5 || (this.holdRun && far < 1) ? 'crouch' : this.stance; return;
    }
    if (this.order === 'move' && this.moveTo) { if (!this.goal || Math.hypot(this.goal.x - this.moveTo.x, this.goal.z - this.moveTo.z) > 1) this.goTo(this.moveTo.x + this.slotOff().x * 0.5, this.moveTo.z + this.slotOff().z * 0.5, 3.4); if (this.arrived(1.5)) { this.order = 'hold'; this.holdAt = { x: this.pos.x, z: this.pos.z }; } return; }
    if (this.order === 'breach' && this.breach) { this.doBreach(dt); return; }
    if (this.order === 'hunt') { this.hunt(dt); return; }
    // ordered back to you: run, don't stop to fight
    if (this.returning) {
      const L = G.leaderPos(), d0 = Math.hypot(L.x - this.pos.x, L.z - this.pos.z);
      if (d0 < 4) this.returning = false;
      else { if (!this.path || !this.goal || Math.hypot(this.goal.x - L.x, this.goal.z - L.z) > 3) this.goTo(L.x, L.z, 5.2); else this.runSpeed = 5.2; this.stance = 'stand'; return; }
    }
    // in a fight: take cover near the formation slot, shoot from there
    // ...but on 'follow' they never lose you: once you move on (or you're inside a building), they come with you, shooting as they go
    const lead = Math.hypot(leaderPos.x - this.pos.x, leaderPos.z - this.pos.z), stay = this.order !== 'follow' || (lead < 12 && Math.abs(leaderPos.y - this.pos.y) < 1.5 && G.leaderSpeed() < 1.2 && !G.world.buildings?.some((b) => b.inside(leaderPos.x, leaderPos.z)));
    if (this.target && this.order !== 'attack' && stay) {
      if ((this.coverT -= dt) <= 0) { this.coverT = rnd(4, 7); const c = this.findCover(this.target.pos.clone().setY(this.target.pos.y + 1.2), 10); if (c) { this.cover = c; this.goTo(c.x, c.z, 3.8); } }
      this.stance = this.path ? 'stand' : 'crouch'; return;
    }
    if (this.order === 'attack' && (this.target || this.lastSeen)) {
      const t = this.target ? this.target.pos : this.lastSeen;
      if ((this.coverT -= dt) <= 0) { this.coverT = rnd(3, 5); const towards = _v.copy(t).sub(this.pos).setY(0); const d = towards.length(); towards.normalize(); const step = Math.min(d - 8, 12); if (step > 1) { const c = { x: this.pos.x + towards.x * step + rnd(-3, 3), z: this.pos.z + towards.z * step + rnd(-3, 3) }; this.goTo(c.x, c.z, 3.8); } }
      this.stance = this.path ? 'stand' : 'crouch'; return;
    }
    this.follow(dt, leaderPos, lyaw);
  }
  // follow, with a mind of its own. Moving off: a loose wedge behind the way you are WALKING (not where you look,
  // so turning round never sends them behind your back). Stopped, or walking towards them: each one stays where he
  // is, or picks a spot near you on his own side - behind cover if there is some - and watches his own sector.
  // They keep out of your line of fire and step aside if you walk into them.
  // the way round is long (a wall between us, the gate on the other side): run, don't stroll
  walkFar() { const L = this.path ? this.pathLen || 0 : 0; if (L > 16) this.runSpeed = Math.max(this.runSpeed, 6); else if (L > 8) this.runSpeed = Math.max(this.runSpeed, 4.4); }
  // a place on your side of the walls: free to stand on, and a clear straight walk from you to it
  sameSide(x, z, L) { const N = this.G.nav; return N.freeAt(x, z) && N.line(L.x, L.z, x, z); }
  follow(dt, L, lyaw) {
    const G = this.G, P = G.player, lsp = G.leaderSpeed(), hv = G.leader ? (G.leadVel || { x: 0, z: 0 }) : P.vehicle ? { x: 0, z: 0 } : P.vel;
    // inside a building with floors: no formation, just stay close behind you, up and down the stairs
    const Bd = !P.vehicle && G.world.buildings?.find((b) => b.inside(L.x, L.z) || b.inside(this.pos.x, this.pos.z));
    if (Bd) {
      const d = Math.hypot(L.x - this.pos.x, L.z - this.pos.z), dy = Math.abs(L.y - this.pos.y); this.settled = null;
      if (d > 3.2 || dy > 1.5) { if (!this.path || !this.goal || Math.hypot(this.goal.x - L.x, this.goal.z - L.z) > 1.5 || Math.abs((this.goal.y ?? 0) - L.y) > 1.2) this.goTo(L.x, L.z, d > 8 || dy > 1.5 ? 4.4 : 2.6, undefined, L.y); }
      else if (this.path && d < 2.4) this.stop();
      this.stance = G.leaderStance() >= 1 ? 'crouch' : 'stand'; return;
    }
    const rx = this.pos.x - L.x, rz = this.pos.z - L.z, dl = Math.hypot(rx, rz);
    const towards = lsp > 0.8 && (hv.x * rx + hv.z * rz) / (lsp * Math.max(dl, 0.1)) > 0.35;   // you are walking at him
    const moving = lsp > 1.0 && !(towards && dl < 14);
    this.stance = G.leaderStance() >= 1 ? 'crouch' : 'stand';
    if (moving) {
      this.settled = null;
      // my place in the wedge - only if it is on your side of the walls (a clear walk from you to it); else right behind you
      const off = this.slotOff(); let tx = L.x + off.x, tz = L.z + off.z;
      if (!this.sameSide(tx, tz, L)) { const hy0 = G.leadHeading ?? lyaw, bx = L.x + Math.sin(hy0) * (1.8 + this.slot * 0.9), bz = L.z + Math.cos(hy0) * (1.8 + this.slot * 0.9); if (this.sameSide(bx, bz, L)) { tx = bx; tz = bz; } else { tx = L.x; tz = L.z; } }
      const d = Math.hypot(tx - this.pos.x, tz - this.pos.z);
      // already in a decent place beside / behind you and keeping up: don't shuffle about
      const hy = G.leadHeading ?? lyaw, ahead = rx * -Math.sin(hy) + rz * -Math.cos(hy);
      const okBand = dl > 2.2 && dl < 8.5 && ahead < 1.5;
      if (d > (okBand ? 4.5 : 2.2)) { const sp = d > 14 ? 6.2 : d > 8 || lsp > 4 ? Math.max(4.6, Math.min(6.2, lsp + 0.6)) : lsp > 2 ? 3.6 : 1.8; if (!this.path || Math.hypot(this.goal.x - tx, this.goal.z - tz) > 2) this.goTo(tx, tz, sp); else this.runSpeed = sp; this.walkFar(); }
      else if (okBand && this.path && d < 3) { this.runSpeed = Math.max(1.4, lsp); }
    } else {
      // stopped: choose (or keep) a spot of my own
      const S = this.settled;
      if (!S || Math.hypot(S.cx - L.x, S.cz - L.z) > 10 || dl > 16) {
        let b = dl > 0.5 ? Math.atan2(rx, rz) : (this.slot % 2 ? 1 : -1) * 2.2 + lyaw;
        // spread out: don't take a side a mate is already watching
        for (const o of G.mission?.team || []) if (o !== this && o.settled && !o.dead) { let db = Math.atan2(o.settled.x - L.x, o.settled.z - L.z) - b; db = Math.atan2(Math.sin(db), Math.cos(db)); if (Math.abs(db) < 0.7) b += (db > 0 ? -1 : 1) * (0.9 - Math.abs(db)); }
        const r = THREE.MathUtils.clamp(dl, 3.2, 7);
        // a spot on your side of the walls (in the same room as you, not outside its wall): other bearings, closer, if not
        let x = L.x + Math.sin(b) * r, z = L.z + Math.cos(b) * r;
        if (!this.sameSide(x, z, L)) {
          let ok = false;
          for (const rr of [r, 2.6, 1.8]) { for (let k = 1; k <= 8 && !ok; k++) { const bb = b + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * 0.75; const xx = L.x + Math.sin(bb) * rr, zz = L.z + Math.cos(bb) * rr; if (this.sameSide(xx, zz, L)) { x = xx; z = zz; b = bb; ok = true; } } if (ok) break; }
          if (!ok) { x = L.x; z = L.z; }
        }
        // cover facing outwards, close to that spot
        const c = this.findCoverNear?.(x, z, L.x + Math.sin(b) * 40, L.z + Math.cos(b) * 40);
        if (c && this.sameSide(c.x, c.z, L)) { x = c.x; z = c.z; }
        // where I stand now is good enough? stay (no running round you) - not if a wall is between us
        if (dl >= 2.5 && dl <= 9 && Math.hypot(x - this.pos.x, z - this.pos.z) < 2.5 && this.sameSide(this.pos.x, this.pos.z, L)) { x = this.pos.x; z = this.pos.z; }
        this.settled = { x, z, face: b, cx: L.x, cz: L.z, cover: !!c };
        if (Math.random() < 0.25 && G.time - (G.lastSectorBark || -99) > 25) { G.lastSectorBark = G.time; this.bark('sector', { dir: bearing(L.x, L.z, L.x + Math.sin(b) * 10, L.z + Math.cos(b) * 10) }, { cool: 20 }); }
      }
      const T = this.settled, dT = Math.hypot(T.x - this.pos.x, T.z - this.pos.z);
      if (dT > 1.0) { if (!this.path || !this.goal || Math.hypot(this.goal.x - T.x, this.goal.z - T.z) > 1.5) this.goTo(T.x, T.z, dT > 16 ? 6 : dT > 8 ? 4.4 : 2.4); this.walkFar(); }
      else if (!this.path) { this.h.faceYaw = T.face + Math.PI; if (T.cover || this.alert > 0.3) this.stance = 'crouch'; }
    }
    // personal space: you walk into me -> I step aside (to the side away from where you are heading)
    if (dl < 1.5 && lsp > 0.6) { const sx = -hv.z / lsp, sz = hv.x / lsp, k = (sx * rx + sz * rz) >= 0 ? 1 : -1; this.goTo(this.pos.x + sx * k * 2.2, this.pos.z + sz * k * 2.2, 3.2); if (this.settled) { this.settled.x = this.pos.x + sx * k * 2.2; this.settled.z = this.pos.z + sz * k * 2.2; } }
    // never stand in your line of fire while you aim or shoot
    if ((P.ads || G.input.mouse(0)) && !P.vehicle && !G.leader) {
      const fx = -Math.sin(P.yaw), fz = -Math.cos(P.yaw), px = this.pos.x - P.pos.x, pz = this.pos.z - P.pos.z, along = px * fx + pz * fz, side = px * fz - pz * fx;
      if (along > 0.5 && along < 40 && Math.abs(side) < 1.2) { const k = side >= 0 ? 1 : -1, nx = this.pos.x + fz * k * 2.5, nz = this.pos.z - fx * k * 2.5; this.goTo(nx, nz, 3.6); if (this.settled) { this.settled.x = nx; this.settled.z = nz; } if (G.time - (this.losBark || -99) > 12) { this.losBark = G.time; this.bark('clearLine', {}, { cool: 10 }); } }
    }
    if (!this.path) this.h.lookAt = this.alert > 0.3 && this.lastSeen ? this.lastSeen.clone().setY(this.lastSeen.y + 1.5) : null;
  }
  // clear a position: go after the nearest gunman still standing (floor by floor in a building), stop and shoot
  // when one is in sight, free the hostages in a room once it is clear (the operation does that)
  hunt(dt) {
    const H = this.huntOp; if (!H) { this.order = 'follow'; return; }
    const left = H.list.filter((e) => !e.dead);
    if (!left.length) { this.order = 'follow'; this.huntOp = null; return; }
    if ((this.huntT = (this.huntT || 0) - dt) <= 0 || !this.prey || this.prey.dead) {
      this.huntT = 1.5;
      this.prey = left.reduce((b, e) => { const d = Math.hypot(e.pos.x - this.pos.x, e.pos.z - this.pos.z) + Math.abs(e.pos.y - this.pos.y) * 6; return !b || d < b[0] ? [d, e] : b; }, null)[1];
    }
    const e = this.prey, d = this.pos.distanceTo(e.pos);
    // the next one is in a building and I am still outside: run for the door, no standing about in the open
    const Bs = this.G.world.buildings, inB = Bs?.find((b) => b.inside(e.pos.x, e.pos.z)), outside = inB && !inB.inside(this.pos.x, this.pos.z, 0.5);
    // someone in sight: stop and fight (in a doorway, crouched)
    if (!outside && this.target && !this.target.dead && this.h.aimK > 0.4 && this.pos.distanceTo(this.target.pos) < 45) { this.h.wish.set(0, 0, 0); this.path = null; this.stance = 'crouch'; return; }
    // about to go into a room with gunmen: a flashbang first (the whole team, once every few seconds)
    if (d < 12 && Math.abs(e.pos.y - this.pos.y) < 2.2 && this.G.time > (H.flashT || 0)) { H.flashT = this.G.time + 6; this.flashbang(e.pos); }
    const sp = d > 25 || outside ? 4.8 : 3.2, off = this.slot % 4;
    const gx = e.pos.x + (off % 2 ? 0.6 : -0.6) * (off > 1 ? 1 : 0.4), gz = e.pos.z + (off > 1 ? 0.6 : -0.6) * (off % 2 ? 0.4 : 1);
    if (!this.path || !this.goal || Math.hypot(this.goal.x - e.pos.x, this.goal.z - e.pos.z) > 2.5 || Math.abs((this.goal.y ?? 0) - e.pos.y) > 1.2) this.goTo(d < 6 ? e.pos.x : gx, d < 6 ? e.pos.z : gz, sp, 'stand', e.pos.y);
    this.stance = 'stand';
  }
  flashbang(p) {
    const G = this.G, q = p.clone().setY(p.y + 1.0);
    if (G.time - (G.lastFlashCall ?? -99) > 45) { G.lastFlashCall = G.time; G.radio.say(this.who, 'פלאש!', { local: this.pos.distanceTo(G.player.pos) < 14, pri: true, dur: 1.0 }); }
    const bang = () => {
      G.fx.puff(q.x, q.y, q.z, 'smoke', 8, 0.6, 1.2, 1.4, 2.2); G.fx.flashLight.position.copy(q); G.fx.flashLight.intensity = 90;
      G.audio.boom(q.x, q.y, q.z, 0.35);
      for (const a of G.agents) if (a.team === 'red' && !a.dead && Math.hypot(a.pos.x - q.x, a.pos.z - q.z) < 7.5 && Math.abs(a.pos.y - p.y) < 2.2) a.stunT = 4 + Math.random();
      const P = G.player, dp = Math.hypot(P.pos.x - q.x, P.pos.z - q.z); if (dp < 6 && Math.abs(P.pos.y - p.y) < 2.2) G.post.U.uFlash.value = Math.max(G.post.U.uFlash.value, 0.6 * (1 - dp / 6));
    };
    if (G.mission?.later) G.mission.later(0.9, bang); else bang();
  }
  // a spot near (x, z) with something between it and a point out there
  findCoverNear(x, z, tx, tz) {
    const G = this.G, ph = G.physics; let best = null, bs = 1e9;
    for (let i = 0; i < 10; i++) {
      const a = rnd(0, 6.28), r = rnd(0, 3.5), cx = x + Math.cos(a) * r, cz = z + Math.sin(a) * r;
      if (!G.nav.freeAt(cx, cz)) continue;
      const y = ph.groundAt(cx, cz, this.pos.y + 1), dx = tx - cx, dz = tz - cz, L = Math.hypot(dx, dz);
      const hit = ph.ray(cx, y + 0.7, cz, dx / L, 0, dz / L, 2.2); if (!hit || hit.t < 0.5) continue;
      if (G.mission?.team.some((o) => o !== this && o.settled && Math.hypot(o.settled.x - cx, o.settled.z - cz) < 1.5)) continue;
      const sc = r + hit.t; if (sc < bs) { bs = sc; best = { x: cx, z: cz }; }
    }
    return best;
  }
  slotOff() {
    const G = this.G, yaw = G.leadHeading ?? G.leaderYaw(), S = [[-1.8, 3.2], [1.9, 4.4], [-2.2, 6.0], [2.1, 7.4], [-2.8, 9.0], [2.7, 10.4], [-3.2, 12.0], [3.1, 13.4], [-3.6, 15.0], [3.5, 16.4], [-4.0, 18.0], [3.9, 19.4]][this.slot % 12];
    const fx = -Math.sin(yaw), fz = -Math.cos(yaw), rx = Math.cos(yaw), rz = -Math.sin(yaw);   // leader forward / right
    return { x: rx * S[0] - fx * S[1], z: rz * S[0] - fz * S[1] };
  }
  // breach: stack beside the door, the first goes in, the next follows, clear the room
  doBreach(dt) {
    const B = this.breach, door = B.door, n = B.team.indexOf(this);
    const side = n % 2 ? 1 : -1, ox = door.oz, oz = -door.ox;   // along the wall
    if (B.phase === 'stack') {
      const sx = door.x + door.ox * 1.0 + ox * side * (1.1 + Math.floor(n / 2) * 0.8), sz = door.z + door.oz * 1.0 + oz * side * (1.1 + Math.floor(n / 2) * 0.8);
      this.goTo(sx, sz, 3.2); this.stance = 'crouch'; this.h.faceYaw = Math.atan2(-door.ox, -door.oz);
      if (this.arrived(0.7)) B.ready.add(this);
    } else if (B.phase === 'enter') {
      const t = (this.G.time - B.t0) - n * 0.7;
      if (t > 0) { const ix = door.x - door.ox * (2.2 + n * 0.3) + ox * (n % 2 ? 1.2 : -1.2) * (n > 0 ? 1 : 0), iz = door.z - door.oz * (2.2 + n * 0.3) + oz * (n % 2 ? 1.2 : -1.2) * (n > 0 ? 1 : 0); this.goTo(ix, iz, 3.6); this.stance = 'stand'; }
    }
  }
  runScript(dt) {
    const S = this.script; if (!S || this.dead) return;
    const step = S.steps[S.i]; if (!step) { this.script = null; return; }
    if (step.go) { if (!S.started) { S.started = true; this.goTo(step.go[0], step.go[1], step.speed || 1.6, step.stance || 'stand'); } this.stance = this.target && !this.path ? 'crouch' : (step.stance || 'stand'); if (this.target && step.fight !== false) { this.h.wish.multiplyScalar(this.h.aimK > 0.5 ? 0.25 : 1); } if (this.arrived(step.r || 1.2)) { S.i++; S.started = false; } }
    else if (step.wait) { this.stance = step.stance || 'crouch'; this.h.faceYaw = step.face ?? this.h.faceYaw; if (this.G.flags[step.wait]) { S.i++; S.started = false; } }
    else if (step.do) { step.do(this); S.i++; }
  }
}

// ======================================================================================= enemies
export class Enemy extends Agent {
  constructor(game, human, o = {}) {
    super(game, human, { team: 'red', acc: o.acc ?? 0.9, react: o.react ?? 0.7, view: o.view ?? 90, fov: 1.0, ...o });
    this.kind = o.kind || 'guard'; this.patrol = o.patrol || null; this.pSpeed = o.speed; this.pWait = o.wait; this.pIdx = 0; this.home = o.home || { x: human.pos.x, z: human.pos.z }; this.waitT = 0;
    this.roof = o.roof || false; this.lookout = !!o.lookout; this.gesture = o.gesture || null; human.gesture = this.gesture;
    this.sniperAware = 0;
  }
  think(dt) {
    const G = this.G, h = this.h;
    if (this.target) {
      this.mode = 'combat'; this.shoot(dt); h.gesture = null;
      if (!this.roof && (this.coverT -= dt) <= 0) {
        this.coverT = rnd(4, 8);
        const tp = this.target.pos.clone().setY(this.target.pos.y + 1.3), d = tp.distanceTo(this.pos);
        const c = d > 15 || Math.random() < 0.6 ? this.findCover(tp, 12) : null;
        if (c) this.goTo(c.x, c.z, rnd(3.2, 4.4)); else if (d > 30 && Math.random() < 0.4) { const k = 0.3; this.goTo(this.pos.x + (tp.x - this.pos.x) * k + rnd(-4, 4), this.pos.z + (tp.z - this.pos.z) * k + rnd(-4, 4), 3.6); }
      }
      this.stance = this.roof || (!this.path && Math.random() < 0.002 + (this.suppress || 0) * 0.02) ? 'crouch' : this.path ? 'stand' : this.stance;
      return;
    }
    h.aimAt = null;
    // lost contact: go look where it was
    if (this.lastSeen && G.time - this.lastSeenT < 20 && this.mode === 'combat') {
      if (!this.roof && !this.path && Math.random() < 0.02) this.goTo(this.lastSeen.x + rnd(-6, 6), this.lastSeen.z + rnd(-6, 6), 2.8);
      h.lookAt = this.lastSeen.clone().setY(this.lastSeen.y + 1.5); this.stance = 'crouch'; return;
    }
    if (this.noise) {   // heard something: turn to it, walk toward it carefully if close
      this.mode = 'alert'; h.gesture = null; h.lookAt = this.noise.clone().setY(this.noise.y + 1.5); h.faceYaw = Math.atan2(this.noise.x - this.pos.x, this.noise.z - this.pos.z);
      if (!this.roof && this.noise.distanceTo(this.pos) < 60 && !this.path && Math.random() < 0.01) this.goTo((this.noise.x + this.pos.x) / 2, (this.noise.z + this.pos.z) / 2, 2.2);
      if ((this.alertT = (this.alertT || 0) + dt) > 25) { this.noise = null; this.alertT = 0; }
      this.stance = this.alert > 0.7 ? 'crouch' : 'stand'; return;
    }
    // idle routine
    if (this.kind === 'patrol' && this.patrol) {
      if (!this.path) { if ((this.waitT -= dt) <= 0) { const p = this.patrol[this.pIdx = (this.pIdx + 1) % this.patrol.length]; this.goTo(p[0], p[1], this.pSpeed || 1.25); this.waitT = this.pWait ?? rnd(3, 8); } }
    } else if (!this.path && this.home && Math.hypot(this.home.x - this.pos.x, this.home.z - this.pos.z) > 2) this.goTo(this.home.x, this.home.z, 1.3);
    else if (!this.path) { h.gesture = this.gesture || (Math.random() < 0.002 ? 'look' : h.gesture); if (this.faceHome != null) h.faceYaw = this.faceHome; }
  }
}

// the hostage: sits scared until freed, then follows his rescuer (crouched, quick)
export class Hostage extends Agent {
  constructor(game, human) { super(game, human, { team: 'civ' }); this.state = 'captive'; human.gesture = 'nervous'; this.leader = null; }
  perceive() {}
  think() {
    const h = this.h;
    if (this.state === 'captive') { this.stance = 'crouch'; h.gesture = 'nervous'; return; }
    if (this.state === 'follow' && this.leader) {
      const L = this.leader.pos ?? this.leader, d = Math.hypot(L.x - this.pos.x, L.z - this.pos.z);
      if ((d > 2.5 || Math.abs(L.y - this.pos.y) > 1.5) && (!this.path || Math.hypot(this.goal.x - L.x, this.goal.z - L.z) > 2 || Math.abs((this.goal.y ?? L.y) - L.y) > 1.2)) this.goTo(L.x, L.z, d > 6 ? 4.2 : 2.6, undefined, L.y);
      else if (d <= 2.5 && this.path && Math.abs(L.y - this.pos.y) < 1.5) this.stop();
      this.stance = this.G.combatNear ? 'crouch' : 'stand'; h.gesture = null;
    }
    if (this.state === 'board') { this.stance = 'stand'; }
    if (this.state === 'safe') { this.stance = 'stand'; h.gesture = h.gesture || 'look'; }
  }
}
