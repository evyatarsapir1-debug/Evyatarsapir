// The Hollows: spirits emptied of their element, the enemies of the first chapter. Original procedural creatures: a
// shifting shell of dark glass with violet light beneath it, glowing eyes, smoky tendrils trailing behind.
//  - Wisp: floats, keeps its distance, charges and fires shadow bolts you can dodge or block with walls / wind.
//  - Stalker: big and heavy, closes in and slams the ground (telegraphed), knocked around by earth and air.
// They react to every element: knocked back, lifted, stunned by steam, slowed by ice / mud, flash when hit, and
// dissolve into light that flows into the hero (experience) when defeated. Non-graphic fantasy combat.
import * as THREE from 'three';
import { clamp, damp, rand } from '../core/util.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3();
let shellMat = null;
function makeShellMat() {
  return new THREE.ShaderMaterial({
    uniforms: { uTime: { value: 0 }, uFlash: { value: 0 }, uCharge: { value: 0 } },
    vertexShader: `uniform float uTime; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ vec3 p = position; float n = sin(p.x * 6.0 + uTime * 3.0) * sin(p.y * 5.0 + uTime * 2.3) * sin(p.z * 7.0 + uTime * 2.7);
        p += normal * n * 0.08; vP = position; vec4 mv = modelViewMatrix * vec4(p, 1.0); vN = normalize(normalMatrix * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }`,
    fragmentShader: `uniform float uTime, uFlash, uCharge; varying vec3 vN; varying vec3 vV; varying vec3 vP;
      void main(){ float f = pow(1.0 - max(dot(vN, vV), 0.0), 2.5);
        float veins = smoothstep(0.75, 1.0, sin(vP.x * 14.0 + sin(vP.y * 9.0 + uTime) * 2.0) * sin(vP.z * 12.0 + uTime * 0.7));
        vec3 base = vec3(0.025, 0.02, 0.04);
        vec3 glow = vec3(0.55, 0.25, 1.4) * (f * 1.6 + veins * 0.8) + vec3(1.6, 0.4, 2.2) * uCharge * f * 2.0;
        gl_FragColor = vec4(base + glow + vec3(uFlash * 3.0), 0.96); }`,
    transparent: true,
  });
}

export class Hollow {
  constructor(game, kind, pos) {
    this.game = game; this.kind = kind; this.team = 'enemy'; this.alive = true;
    const big = kind === 'stalker';
    this.maxHp = big ? 160 : 55; this.hp = this.maxHp; this.radius = big ? 1.1 : 0.55; this.speed = big ? 3.2 : 4.2;
    this.pos = pos.clone(); this.home = pos.clone(); this.vel = new THREE.Vector3(); this.y = big ? 1.4 : 2.0; this.t = rand(0, 10);
    this.state = 'idle'; this.atkT = rand(1.5, 3); this.stun = 0; this.slow = 0; this.lift = 0; this.liftV = 0; this.flash = 0;
    shellMat ||= makeShellMat();
    this.mat = shellMat.clone(); this.mat.uniforms.uTime = shellMat.uniforms.uTime;
    const g = this.group = new THREE.Group();
    const geo = new THREE.IcosahedronGeometry(big ? 0.95 : 0.5, 3); if (big) geo.scale(1, 1.15, 1.25);
    this.shell = new THREE.Mesh(geo, this.mat); g.add(this.shell);
    // horns / shards on the stalker, a crown of shards on the wisp
    const shardMat = new THREE.MeshStandardMaterial({ color: 0x0a0812, roughness: 0.2, metalness: 0.6, emissive: 0x2a0a50, emissiveIntensity: 0.6 });
    const n = big ? 7 : 5;
    for (let i = 0; i < n; i++) { const s = new THREE.Mesh(new THREE.ConeGeometry(big ? 0.12 : 0.06, big ? 0.8 : 0.35, 5), shardMat); const a = (i / n) * Math.PI * 2; s.position.set(Math.cos(a) * (big ? 0.6 : 0.3), big ? 0.75 : 0.35, Math.sin(a) * (big ? 0.6 : 0.3) - (big ? 0.2 : 0)); s.rotation.set(Math.sin(a) * 0.6 - 0.3, 0, -Math.cos(a) * 0.6); g.add(s); }
    const eyeMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 1.6, 5) });
    for (const s of [-1, 1]) { const e = new THREE.Mesh(new THREE.SphereGeometry(big ? 0.09 : 0.05, 8, 6), eyeMat); e.scale.set(1.4, 0.7, 1); e.position.set(s * (big ? 0.28 : 0.15), big ? 0.25 : 0.1, big ? 1.1 : 0.45); g.add(e); }
    if (big) { // heavy arms of shadow glass
      this.arms = [-1, 1].map((s) => { const a = new THREE.Mesh(new THREE.CapsuleGeometry(0.22, 1.1, 4, 8), this.mat); a.position.set(s * 1.0, -0.4, 0.3); a.rotation.z = s * 0.3; g.add(a); return a; });
    }
    g.traverse((o) => { if (o.isMesh) o.castShadow = true; });
    game.scene.add(g);
    this.center = new THREE.Vector3();
    this.light = null;
  }
  hit(dmg, el, dir, knock = 0, src, opts = {}) {
    if (!this.alive) return;
    const resist = this.kind === 'stalker' && el === 'fire' ? 0.8 : 1, bonus = this.kind === 'wisp' && el === 'air' ? 1.2 : 1;
    const d = dmg * resist * bonus; this.hp -= d; this.flash = 1; this.aggro = true;
    if (knock) this.vel.addScaledVector(dir, knock * (this.kind === 'stalker' ? 0.45 : 1));
    if (opts.lift) { this.liftV = opts.lift * (this.kind === 'stalker' ? 0.5 : 1); }
    if (opts.stun) this.stun = Math.max(this.stun, opts.stun);
    if (opts.slow) this.slow = Math.max(this.slow, opts.slow);
    if (opts.shock) this.stun = Math.max(this.stun, 0.8);
    if (d > 0 && !opts.quiet) { this.game.hud?.damage(this.center, d, el); this.game.audio.play('hit', this.center); }
    if (src?.isPlayer && d > 0) this.game.progress.addXP(this.game.progress.active, Math.round(d * 0.3));
    if (this.hp <= 0) this.die(src);
  }
  die(src) {
    this.alive = false; const g = this.game, p = this.center.clone();
    g.audio.play('enemyDie', p);
    g.particles.emit({ pos: p, count: 60, spread: 0.4, radial: 3, life: [0.6, 1.4], size: [0.6, 0.1], color: 0xb070ff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, drag: 2 });
    g.particles.emit({ pos: p, count: 26, spread: 0.6, radial: 1.5, life: [1, 2.2], size: [1, 3], color: 0x1a1020, color1: 0x403050, alpha: [0.7, 0], sprite: 'smoke', drag: 1.5, gravity: -0.5 });
    // light motes flow into the hero (experience)
    const mot = { t: 0, pts: Array.from({ length: 12 }, () => ({ p: p.clone(), v: new THREE.Vector3(rand(-3, 3), rand(1, 4), rand(-3, 3)) })) };
    g.magic.add({ update: (dt) => { mot.t += dt; const tgt = g.player.center; for (const m of mot.pts) { const to = _v.copy(tgt).sub(m.p); m.v.lerp(to.normalize().multiplyScalar(14), Math.min(1, dt * (mot.t * 3))); m.p.addScaledVector(m.v, dt); g.particles.emit({ pos: m.p, count: 1, life: [0.2, 0.35], size: [0.25, 0.05], color: 0xd0b0ff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, exact: true }); } return mot.t < 1.4; } });
    this.dissolve = 0;
    g.onEnemyKilled?.(this, src);
  }
  update(dt) {
    const g = this.game; this.t += dt;
    if (!this.alive) { this.dissolve += dt * 2; this.group.scale.setScalar(Math.max(0.001, 1 - this.dissolve)); this.group.position.y += dt * 1.5; if (this.dissolve >= 1) { g.scene.remove(this.group); return false; } return true; }
    this.flash = Math.max(0, this.flash - dt * 5); this.mat.uniforms.uFlash.value = this.flash;
    this.stun -= dt; this.slow -= dt;
    const P = g.player, comp = g.companion?.inParty ? g.companion : null;
    // target: player or companion (whichever is closer)
    let tgt = P, td = P.pos.distanceTo(this.pos); if (comp) { const cd = comp.pos.distanceTo(this.pos); if (cd < td * 0.7) { tgt = comp; td = cd; } }
    if (P.dead) { tgt = null; }
    if (tgt && (td < 26 || this.aggro)) this.state = 'hunt'; else if (td > 45) { this.state = 'idle'; this.aggro = false; }
    const sp = this.speed * (this.slow > 0 ? 0.4 : 1);
    if (this.stun > 0) { this.vel.multiplyScalar(Math.exp(-3 * dt)); }
    else if (this.state === 'hunt' && tgt) {
      const to = _v.copy(tgt.pos).sub(this.pos).setY(0), d = to.length(); to.normalize();
      const pref = this.kind === 'wisp' ? 9 : 1.6;
      let want = d > pref + 1 ? to.clone().multiplyScalar(sp) : d < pref - 2 ? to.clone().multiplyScalar(-sp * 0.7) : new THREE.Vector3(-to.z, 0, to.x).multiplyScalar(Math.sin(this.t * 0.7) * sp * 0.6);
      // keep apart from other Hollows
      for (const o of g.enemies) if (o !== this && o.alive) { const dd = this.pos.distanceTo(o.pos); if (dd < 2.5) want.add(_v2.copy(this.pos).sub(o.pos).setY(0).normalize().multiplyScalar(2)); }
      if (this.charging === undefined) this.vel.lerp(want, 1 - Math.exp(-2.5 * dt));
      this.yaw = Math.atan2(to.x, to.z);
      this.atkT -= dt;
      if (this.atkT < 0 && d < (this.kind === 'wisp' ? 20 : 3.2)) this._attack(tgt);
    } else {
      const to = _v.copy(this.home).sub(this.pos).setY(0); if (to.length() > 6) this.vel.lerp(to.normalize().multiplyScalar(1.5), dt); else this.vel.multiplyScalar(Math.exp(-dt));
      this.yaw = (this.yaw || 0) + dt * 0.3;
    }
    if (this.charging !== undefined) { this.charging -= dt; this.mat.uniforms.uCharge.value = 1 - Math.max(0, this.charging) / this.chargeDur; if (this.charging <= 0) { this.charging = undefined; this.mat.uniforms.uCharge.value = 0; this._release(); } }
    this.pos.addScaledVector(this.vel, dt);
    g.collision.resolve(this.pos, this.radius, 2.5, 0.2);
    const gy = g.terrain.heightAt(this.pos.x, this.pos.z);
    this.liftV -= 12 * dt; this.lift = Math.max(0, this.lift + this.liftV * dt); if (this.lift === 0) this.liftV = Math.max(0, this.liftV);
    this.pos.y = Math.max(gy, g.terrain.waterAt(this.pos.x, this.pos.z) ?? -99);
    const bob = Math.sin(this.t * 2.2) * (this.kind === 'wisp' ? 0.25 : 0.08);
    this.group.position.set(this.pos.x, this.pos.y + this.y + bob + this.lift, this.pos.z);
    this.group.rotation.y = this.yaw || 0; this.group.rotation.x = this.stun > 0 ? Math.sin(this.t * 10) * 0.2 : this.vel.length() * 0.03;
    if (this.arms) this.arms.forEach((a, i) => { a.rotation.x = this.charging !== undefined ? -1.6 * this.mat.uniforms.uCharge.value : Math.sin(this.t * 3 + i * 3) * 0.3; });
    this.center.copy(this.group.position);
    // trailing smoke tendrils
    if (Math.random() < 0.7) g.particles.emit({ pos: this.center.clone().add(_v.set(0, -0.2, 0)), count: this.kind === 'stalker' ? 3 : 2, spread: this.radius * 0.6, vel: this.vel.clone().multiplyScalar(-0.2).setY(-0.3), life: [0.6, 1.2], size: [this.radius * 1.2, this.radius * 0.3], color: 0x120a1c, color1: 0x2a1a40, alpha: [0.6, 0], sprite: 'smoke', drag: 1.5, exact: true });
    if (Math.random() < 0.3) g.particles.emit({ pos: this.center, count: 1, spread: this.radius, life: [0.5, 1], size: [0.12, 0.02], color: 0xa060ff, intensity: 2, alpha: [1, 0], sprite: 'glow', add: true, vel: new THREE.Vector3(0, 0.5, 0), exact: true });
    return true;
  }
  _attack(tgt) {
    this.atkTarget = tgt; this.chargeDur = this.kind === 'wisp' ? 0.6 : 0.8; this.charging = this.chargeDur;
    this.atkT = this.kind === 'wisp' ? rand(2.2, 3.4) : rand(2.6, 3.6);
    this.game.audio.play('enemy', this.center);
  }
  _release() {
    const g = this.game, tgt = this.atkTarget; if (!tgt || this.stun > 0) return;
    if (this.kind === 'wisp') {
      const from = this.center.clone(), aimP = tgt.center.clone().addScaledVector(tgt.vel || _v.set(0, 0, 0), 0.3), dir = aimP.sub(from).normalize();
      g.enemyBolt(from, dir, 12, this);
    } else {
      // ground slam
      const p = this.pos.clone().add(_v.set(Math.sin(this.yaw) * 1.4, 0, Math.cos(this.yaw) * 1.4));
      g.magic.dust(p, 1.2, 0x2a1a30); g.magic.decal(g.magic.mat.crack, p, 4, 6); g.audio.play('earthHit', p); g.magic.shake(0.4, p);
      g.particles.emit({ pos: p, count: 30, spread: 0.3, radial: 5, life: [0.4, 0.8], size: [0.5, 0.1], color: 0x9050ff, intensity: 2, alpha: [1, 0], sprite: 'glow', add: true, drag: 3 });
      for (const t of [g.player, g.companion?.inParty ? g.companion : null]) if (t && t.pos.distanceTo(p) < 2.8) { const dir = t.pos.clone().sub(p).setY(0).normalize(); if (t === g.player) { t.hurt(22, 'shadow', dir.multiplyScalar(2)); t.vy = 5; t.grounded = false; t.state = 'air'; } else t.hurt(22); }
    }
  }
}
