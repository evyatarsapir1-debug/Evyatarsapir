// A real fight between two groups: every monk picks an opponent, runs at him, strikes with the wind, circles, steps out
// of the way of the fire or turns it aside - and the soldiers close in, throw fire, are thrown down and get up again.
// Nobody stands in line. Used by the burning of the Sanctum (a scene) and by the playable attack beside Arin.
import * as THREE from 'three';
import { rand, clamp } from '../core/util.js';
import { fireBolt } from '../actors/soldier.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

export class Spar {
  // o.area {x, z, r}: they stay inside it; o.scene: the soldiers are moved from here too (they are passive in a scene);
  // o.dmg: what a monk's blow takes; o.max: how many of the fighters act at the same time at most
  constructor(game, o = {}) { this.game = game; this.o = o; this.F = []; this.lane = 0; this.t = 0; this.shots = []; }
  // a = { pos, yaw, char }: a person of the world (has goTo) or a bare figure a scene moves (moved from here)
  monk(a) { if (a && !this.F.some((f) => f.a === a)) this.F.push({ a, raw: !a.goTo, t: rand(0.1, 0.9), next: 'close', foe: null, goal: null, side: Math.random() < 0.5 ? 1 : -1 }); return this; }
  clear() { for (const f of this.F) { f.goal = null; if (f.raw) f.a.char.speed = 0; } this.F.length = 0; this.foeT = null; }
  _in(p) { const A = this.o.area; if (A) { const dx = p.x - A.x, dz = p.z - A.z, d = Math.hypot(dx, dz); if (d > A.r) { p.x = A.x + dx / d * A.r; p.z = A.z + dz / d * A.r; } if (this.lane && Math.abs(p.x - A.x) < this.lane) p.x = A.x + (p.x < A.x ? -1 : 1) * this.lane; } return p; }
  _go(f, p, run = true) { this._in(p); if (f.raw) { f.goal = p; f.run = run; } else f.a.goTo(p, run); f.until = this.t + 2.2; }
  _moving(f) { return f.raw ? !!f.goal : f.a.mode === 'walk' && f.a.path?.length > 0 && this.t < f.until; }
  _face(f, p) { const y = Math.atan2(p.x - f.a.pos.x, p.z - f.a.pos.z); if (f.raw) f.yaw = y; else f.a.faceYaw = y; return y; }
  // the fight breaks off: everyone falls back to his place in a line
  rally(place) { this.o.area = null; this.o.scene = false; this.lane = 0; this.F.forEach((f, i) => { f.hold = true; f.wardAt = 0; this._go(f, place(i)); f.until = this.t + 4; }); }
  // a burst of wind thrown from the hands
  gust(a, dir, k = 1) {
    const g = this.game, at = a.pos.clone().setY(a.pos.y + 1.2);
    a.char.pose = { kind: Math.random() < 0.5 ? 'push' : 'spread', k: 0, dur: 0.6, aim: dir.clone().setY(0.05) };
    g.particles.emit({ pos: at.clone().addScaledVector(dir, 0.6), count: 30 * k | 0, radius: 0.4, spread: 0.3, vel: dir.clone().multiplyScalar(14).setY(0.4), life: [0.3, 0.7], size: [0.1, 1.2], color: 0xf2f8ff, alpha: [0.6, 0], sprite: 'streak', drag: 1 });
    g.particles.emit({ pos: at.clone().addScaledVector(dir, 0.8), count: 7, radius: 0.35, spread: 0.3, vel: dir.clone().multiplyScalar(10).setY(0.3), life: [0.4, 0.8], size: [0.5, 2.4], color: 0xe4eef8, alpha: [0.28, 0], sprite: 'smoke', drag: 1 });
    if ((this._snd || 0) < this.t) { this._snd = this.t + 0.16; g.audio.play('airBlast', a.pos, 0.6); }
  }
  // the wind spun round him turns the fire aside
  ward(a) {
    const c0 = a.pos.clone().setY(a.pos.y + 1.1), g = this.game; a.char.pose = { kind: 'orb', k: 0, dur: 0.7 };
    g.particles.emit({ pos: c0, count: 36, radius: 1.3, life: [0.35, 0.7], size: [0.15, 0.9], color: 0xeaf4ff, alpha: [0.55, 0], sprite: 'streak', swirl: 10, swirlC: c0 }); g.audio.play('airBlast', a.pos, 0.35);
  }
  // fire comes at this monk: half the time a quick step to the side, otherwise turned away with the wind
  threat(a, dir) {
    const f = this.F.find((x) => x.a === a); if (!f) return;
    if (Math.random() < 0.6) { const s = Math.random() < 0.5 ? 1 : -1; this._go(f, a.pos.clone().add(V(dir.z * s * 2.4, 0, -dir.x * s * 2.4))); f.t = 0.75; f.next = 'close'; f.wardAt = 0; }
    else { f.wardAt = this.t + 0.28; f.t = 0.95; }
  }
  update(dt, foes) {
    const g = this.game; this.t += dt; const E = foes.filter((e) => e.alive && !e.gone);
    for (const s of this.shots) s.t -= dt; while (this.shots.length && this.shots[0].t <= 0) this.shots.shift().f();
    for (const f of this.F) {
      const a = f.a; if (a.offstage || a.downed || a.flung || a.talking) continue;
      if (f.raw) this._rawMove(f, dt);
      if (f.hold) continue;
      if (f.wardAt && this.t > f.wardAt) { f.wardAt = 0; this.ward(a); }
      if (!f.foe || !f.foe.alive || f.foe.gone || flat(f.foe.pos, a.pos) > 24 || (f.keep -= dt) < 0) {   // the nearest one nobody else is busy with
        let best = null, bd = 1e9; for (const e of E) { const d = flat(e.pos, a.pos) + this.F.filter((x) => x !== f && x.foe === e).length * 5; if (d < bd) { bd = d; best = e; } }
        f.foe = best && flat(best.pos, a.pos) < 22 ? best : null; f.keep = rand(4, 7);
      }
      const e = f.foe; if (!e) continue;
      const d = flat(e.pos, a.pos), dir = V(e.pos.x - a.pos.x, 0, e.pos.z - a.pos.z).normalize();
      if (!this._moving(f)) this._face(f, e.pos);
      f.t -= dt; if (f.t > 0) continue;
      if (f.next === 'strike' && d < 6.5 && !(e.downT > 0)) {
        const y = this._face(f, e.pos); if (!f.raw) { a.path = []; a.yaw = y; } else { f.goal = null; a.yaw = y; }
        this.gust(a, dir); const at = this.t + 0.2;
        this.shots.push({ t: 0.2, at, f: () => { if (!e.alive || e.gone) return; if ((e._sparT || 0) > this.t) { e.char.flinch?.(dir, 0.3); e.vel?.addScaledVector(dir, 2.5); return; } e._sparT = this.t + (this.o.down || 3); e.hit(e.hp > 12 ? this.o.dmg || 0 : 0, 'air', dir, rand(7, 10), null, { quiet: true }); } });   /* (thrown down, but not again and again; the last blow is left to Arin) */
        f.next = Math.random() < 0.45 ? 'circle' : 'close'; f.t = rand(0.55, 0.95);
      } else if (d > 5 || f.next === 'close') {   // run in, at a slant
        const s = f.side = Math.random() < 0.7 ? f.side : -f.side, r = rand(2.6, 3.8), off = V(-dir.x * r + dir.z * s * 1.5, 0, -dir.z * r - dir.x * s * 1.5);
        this._go(f, e.pos.clone().add(off)); f.next = 'strike'; f.t = clamp(d / 4.2, 0.45, 1.7);
      } else {   // round him, never still
        const s = f.side, an = Math.atan2(a.pos.x - e.pos.x, a.pos.z - e.pos.z) + s * rand(0.7, 1.4), r = rand(3.2, 5);
        this._go(f, V(e.pos.x + Math.sin(an) * r, a.pos.y, e.pos.z + Math.cos(an) * r)); f.next = 'strike'; f.t = rand(0.7, 1.2);
      }
    }
    if (this.o.scene) this._foes(dt, E);
  }
  _rawMove(f, dt) {
    const a = f.a, g = this.game; let sp = 0;
    if (f.goal) { const d = V(f.goal.x - a.pos.x, 0, f.goal.z - a.pos.z), L = d.length(); if (L < 0.35 || this.t > f.until) f.goal = null; else { d.normalize(); sp = f.run ? 3.9 : 1.5; a.pos.addScaledVector(d, Math.min(L, sp * dt)); f.yaw = Math.atan2(d.x, d.z); g.collision.resolve(a.pos, 0.32, 1.7, 0.5); } }
    a.pos.y = g.collision.groundAt(a.pos.x, a.pos.z, a.pos.y + 0.8);
    if (f.yaw !== undefined) { const q = Math.atan2(Math.sin(f.yaw - a.yaw), Math.cos(f.yaw - a.yaw)); a.yaw += q * Math.min(1, dt * 9); }
    f.sp = (f.sp || 0) + (sp - (f.sp || 0)) * Math.min(1, dt * 9); a.char.speed = f.sp; a.char.grounded = true;
  }
  // in a scene the soldiers have no will of their own: close in, throw fire, change place
  _foes(dt, E) {
    const T = this.foeT ||= new Map(), M = this.F.map((f) => f.a);
    for (const e of E) {
      let s = T.get(e); if (!s) T.set(e, s = { t: rand(0.3, 1.8), thr: false }); if (e.stun > 0 || e.downT > 0) { s.t = Math.max(s.t, 0.5); e.goal = null; continue; }
      let m = null, bd = 1e9; for (const a of M) { const d = flat(a.pos, e.pos); if (d < bd && !a.offstage) { bd = d; m = a; } } if (!m) continue;
      if (!e.goal) { e.faceYaw = Math.atan2(m.pos.x - e.pos.x, m.pos.z - e.pos.z); e.lookAt = m.char.headPos; }
      if ((s.t -= dt) > 0) continue;
      const dir = V(m.pos.x - e.pos.x, 0, m.pos.z - e.pos.z).normalize();
      if (s.thr) {
        s.thr = false; s.t = rand(0.7, 1.5); e.goal = null; e.faceYaw = Math.atan2(dir.x, dir.z); e.char.pose = { kind: Math.random() < 0.5 ? 'push' : 'throw', k: 0, dur: 0.6, aim: dir };
        const from = e.pos.clone().setY(e.pos.y + 1.45).addScaledVector(dir, 0.5), tgt = m.pos.clone().setY(m.pos.y + 1.1);
        fireBolt(this.game, from, tgt.clone().sub(from).normalize(), 0, null, 19, { scene: true, target: tgt, life: 1.2 }); this.threat(m, dir);
      } else {
        const an = Math.atan2(e.pos.x - m.pos.x, e.pos.z - m.pos.z) + rand(-1.1, 1.1), r = rand(4, 7); e.goalYaw = undefined;
        e.goTo(this._in(V(m.pos.x + Math.sin(an) * r, 0, m.pos.z + Math.cos(an) * r)), true); s.thr = true; s.t = rand(0.6, 1.3);
      }
    }
  }
}
