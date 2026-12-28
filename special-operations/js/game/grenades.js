// Frag grenades: thrown in an arc, bounce off the ground and walls, explode after the fuse - blast damage with a
// line-of-sight check, dust, fire and a shake of the camera when close.
import * as THREE from 'three';

const _v = new THREE.Vector3(), _d = new THREE.Vector3();
let GEO = null, MAT = null;

export class Grenades {
  constructor(game) { this.G = game; this.list = []; }
  mk() { if (!GEO) { GEO = new THREE.SphereGeometry(0.045, 10, 8); GEO.scale(1, 1.3, 1); MAT = new THREE.MeshStandardMaterial({ color: 0x3d4630, roughness: 0.7, metalness: 0.3 }); } }
  warmMats() { this.mk(); const m = new THREE.Mesh(GEO, MAT); m.castShadow = true; return [m]; }   // its shader built at load (see warmShaders)
  throw(from, dir, owner = 'player') {
    this.mk();
    const m = new THREE.Mesh(GEO, MAT); m.castShadow = true; m.position.copy(from); this.G.scene.add(m);
    this.list.push({ m, v: dir.clone().multiplyScalar(15).add(_v.set(0, 3.2, 0)), t: 2.6, owner, spin: new THREE.Vector3(Math.random() * 9, Math.random() * 9, 0) });
    this.G.audio.mech('equip');
  }
  update(dt) {
    const G = this.G, ph = G.physics;
    for (let i = this.list.length - 1; i >= 0; i--) {
      const g = this.list[i], p = g.m.position;
      g.v.y -= 9.8 * dt;
      const step = g.v.length() * dt;
      if (step > 1e-4) {
        _d.copy(g.v).normalize();
        const h = ph.ray(p.x, p.y, p.z, _d.x, _d.y, _d.z, step + 0.05);
        if (h) {   // bounce off what it hit, losing most of its speed
          const n = _v.set(h.nx, h.ny ?? 0, h.nz); const vn = g.v.dot(n); g.v.addScaledVector(n, -1.6 * vn).multiplyScalar(0.45);
          p.addScaledVector(_d, Math.max(0, h.t - 0.06)); if (Math.abs(vn) > 2) G.audio.impact('metal', p.x, p.y, p.z);
        } else p.addScaledVector(g.v, dt);
      }
      const gy = ph.groundAt(p.x, p.z, p.y + 0.3) + 0.05;
      if (p.y < gy) { p.y = gy; if (g.v.y < -1.5) G.audio.impact('sand', p.x, p.y, p.z); g.v.y = Math.abs(g.v.y) * 0.3; g.v.x *= 0.6; g.v.z *= 0.6; }
      g.m.rotation.x += g.spin.x * dt; g.m.rotation.y += g.spin.y * dt;
      if ((g.t -= dt) <= 0) { this.explode(p.clone(), g.owner, 1); G.scene.remove(g.m); this.list.splice(i, 1); }
    }
  }
  // a blast at p: damage to people in the open within the radius, effects, noise
  explode(p, owner, big = 1, radius = 7.5) {
    const G = this.G;
    G.fx.explosion(p, big); G.audio.boom(p.x, p.y, p.z, big); G.vehicles?.blast(p, radius, big);
    // windows nearby blow out
    for (const q of G.world?.panes || []) if (!q.broken && Math.abs(q.x - p.x) < radius * 1.4 && Math.abs(q.z - p.z) < radius * 1.4 && Math.hypot(q.x - p.x, q.y - p.y, q.z - p.z) < radius * 1.4) { G.world.B.breakPane(q); const d = new p.constructor(q.x - p.x, 0, q.z - p.z).normalize(); G.fx.shatter(new p.constructor(q.x, q.y, q.z), d, q, G.physics.groundAt(q.x + d.x, q.z + d.z, q.y - 0.5)); }
    G.doors?.blast(p, radius * 0.6);
    G.alertNoise?.(p, 160);
    const eye = _v.set(p.x, p.y + 0.4, p.z);
    for (const h of G.actors) {
      if (h.dead || !h.chest || h.team === 'blue') continue;
      const c = h.chest(), d = c.distanceTo(p); if (d > radius) continue;
      if (!G.physics.clear(eye, c)) continue;
      h.damage(260 * big * (1 - d / radius) + 20, c.clone().sub(p).normalize(), 'torso', owner);
    }
    const P = G.player, cp = G.camera.position, dp = cp.distanceTo(p);
    if (!P.dead && dp < radius * 1.3 && G.physics.clear(eye, cp)) P.hurt(Math.max(0, 140 * big * (1 - dp / (radius * 1.3))), p);
    G.shake = Math.max(G.shake || 0, Math.min(1.2, 9 / Math.max(2, dp)) * big);
  }
  clear() { for (const g of this.list) this.G.scene.remove(g.m); this.list = []; }
}
