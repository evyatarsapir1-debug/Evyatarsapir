// Bullets are real projectiles: muzzle velocity, gravity drop and time of flight (matters for the sniper at 300+ m),
// tested each step against the world (boxes + terrain) and against people's body parts (head, torso, limbs).
// Near misses make the supersonic snap and suppress you; hits raise dust, sparks, blood.
import * as THREE from 'three';

const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _d = new THREE.Vector3(), _c = new THREE.Vector3();
export class Ballistics {
  constructor(game) { this.game = game; this.list = []; }
  fire(o) {
    const v = o.dir.clone().multiplyScalar(o.W.vel);
    const B = { p: o.from.clone(), v, W: o.W, owner: o.owner, shooter: o.shooter, dist: 0, life: 3, snapped: false, dmgK: o.dmgK ?? 1 };
    this.list.push(B);
    // the tracer: from the muzzle to where the bullet will actually land (it stops at walls and the ground)
    if (o.tracer && Math.random() < o.tracer) {
      const f = o.from, d = o.dir, h = this.game.physics.ray(f.x, f.y, f.z, d.x, d.y, d.z, 600), to = f.clone().addScaledVector(d, h ? h.t : 600);
      this.game.fx.tracer(o.tracerFrom || f.clone().addScaledVector(d, 2), to, o.trSpeed || 700, o.owner === 'player');
    }
    return B;
  }
  update(dt) {
    const G = this.game, ph = G.physics, cam = G.camera.position;
    this.list = this.list.filter((B) => {
      let t = dt;
      while (t > 0) {
        const h = Math.min(t, 1 / 60); t -= h;
        B.v.y -= 9.81 * h;
        _a.copy(B.p); _d.copy(B.v).multiplyScalar(h); const L = _d.length(); _d.divideScalar(L);
        // world
        const wh = ph.ray(_a.x, _a.y, _a.z, _d.x, _d.y, _d.z, L);
        let best = wh ? wh.t : L, who = null, zone = null;
        // people
        for (const A of G.actors) {
          if (A.dead || A === B.shooter || A.noHit || (B.shooter?.team && B.shooter.team === A.team) || (B.owner === 'player' && A.team === 'blue')) continue;   // no friendly fire: nobody's bullets hurt his own side (you and your soldiers included)
          if (A.pos.distanceToSquared(_a) > (L + 3) * (L + 3) && A.pos.distanceToSquared(_b.copy(_a).addScaledVector(_d, L)) > 9) continue;
          const r = A.hitTest(_a, _d, best); if (r && r.t < best) { best = r.t; who = A; zone = r.zone; }
        }
        // the player
        if (B.owner !== 'player' && B.shooter?.team !== 'blue' && !G.player.dead) {
          const P = G.player, ph0 = _b.set(P.pos.x, P.pos.y + 0.3, P.pos.z), top = _c.set(P.pos.x, P.pos.y + P.eye, P.pos.z);
          const r = segRay(ph0, top, _a, _d, P.stance === 2 ? 0.3 : 0.28, best); if (r !== null && r < best) { best = r; who = 'player'; zone = 'torso'; }
          // near miss: closest approach to the camera
          if (!B.snapped) { const w = _b.copy(cam).sub(_a), k = THREE.MathUtils.clamp(w.dot(_d), 0, L), cl = _c.copy(_a).addScaledVector(_d, k).distanceTo(cam); if (cl < 3 && who !== 'player') { B.snapped = true; G.audio.snap(_c.x, _c.y, _c.z); G.player.suppress = Math.min(1, (G.player.suppress || 0) + 0.35); } }
        }
        // window glass: the bullet breaks it and flies on (a little slower)
        const panes = G.world?.panes;
        if (panes?.length) {
          const mx = _a.x + _d.x * L * 0.5, mz = _a.z + _d.z * L * 0.5, R = L * 0.5 + 2;
          for (const q of panes) {
            if (q.broken || Math.abs(q.x - mx) > R || Math.abs(q.z - mz) > R) continue;
            const den = _d.x * q.nx + _d.z * q.nz; if (Math.abs(den) < 1e-4) continue;
            const tq = ((q.x - _a.x) * q.nx + (q.z - _a.z) * q.nz) / den; if (tq < 0 || tq > best) continue;
            const hx = _a.x + _d.x * tq - q.x, hz = _a.z + _d.z * tq - q.z, hy = _a.y + _d.y * tq - q.y;
            if (Math.abs(hx * q.ux + hz * q.uz) > q.hw || Math.abs(hy) > q.hh) continue;
            const hp = _c.copy(_a).addScaledVector(_d, tq);
            G.world.B.breakPane(q); G.fx.shatter(hp, _d, q, ph.groundAt(hp.x, hp.z, hp.y - 0.5)); G.audio.glass?.(hp.x, hp.y, hp.z);
            B.v.multiplyScalar(0.92); B.dmgK *= 0.9; if (B.owner === 'player') G.onImpact?.(hp);
            G.alertNoise?.(hp.clone(), 25);
          }
        }
        if (wh || who) {
          const p = _a.clone().addScaledVector(_d, best);
          if (who === 'player') { G.player.hurt(B.W.dmg * 0.55 * B.dmgK, B.shooter); G.fx.impact(p, _d.clone().negate(), 'flesh'); return false; }
          if (who) {
            let dmg = B.W.dmg * B.dmgK * (zone === 'head' ? 4 : zone === 'limb' ? 0.6 : 1) * (B.dist > B.W.range ? 0.7 : 1);
            if (zone === 'limb' && who.hp > who.maxHp * 0.5) dmg = Math.min(dmg, who.hp - 12);   // an arm or a leg puts a healthy man down, it does not kill him
            const pw = B.W.dmg / 100 * (zone === 'head' ? 1.3 : 1);   // pistol ~0.3, rifle ~0.35-0.6, sniper 1.5
            G.fx.hitBlood(p, _d, pw, (x, z, y) => ph.groundAt(x, z, y)); G.audio.impact('flesh', p.x, p.y, p.z);
            who.damage(dmg, _d, zone, B.owner === 'player' ? 'player' : B.shooter, p, pw);
            if (B.owner === 'player') { G.player.hits++; G.hud?.hitmark(who.dead); }
            return false;
          }
          const n = new THREE.Vector3(wh.nx, wh.ny, wh.nz);
          G.fx.impact(p, n, wh.mat); G.audio.impact(wh.mat, p.x, p.y, p.z);
          if (wh.box?.veh) wh.box.veh.hit(B.W.dmg * B.dmgK);
          if (B.owner === 'player') G.onImpact?.(p);
          return false;
        }
        B.p.addScaledVector(_d, L); B.dist += L;
      }
      B.life -= dt; return B.life > 0 && B.p.y > -50;
    });
  }
}
// ray (o, unit d) vs capsule segment (a-b, radius r): returns t or null
export function segRay(a, b, o, d, r, maxT) {
  // closest points between the ray segment [o, o+d*maxT] and [a, b]
  const u = new THREE.Vector3().subVectors(b, a), w = new THREE.Vector3().subVectors(o, a);
  const A = d.dot(d), Bv = d.dot(u), C = u.dot(u), D = d.dot(w), E = u.dot(w), den = A * C - Bv * Bv;
  let s = den > 1e-8 ? (Bv * E - C * D) / den : 0; s = THREE.MathUtils.clamp(s, 0, maxT);
  let t = C > 1e-8 ? (Bv * s + E) / C : 0; t = THREE.MathUtils.clamp(t, 0, 1);
  s = THREE.MathUtils.clamp((t * Bv - D) / A, 0, maxT);
  const p = new THREE.Vector3().copy(o).addScaledVector(d, s), q = new THREE.Vector3().copy(a).addScaledVector(u, t);
  const dist = p.distanceTo(q); if (dist > r) return null;
  return Math.max(0, s - Math.sqrt(r * r - dist * dist));
}
