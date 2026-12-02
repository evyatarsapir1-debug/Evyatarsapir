// The spell system: casting (energy, cooldowns, body pose, release timing), and every ability of the four elements as
// real effects in the world - transparent refracting water that wobbles and splashes, crystal ice that grows and melts,
// fire with light, smoke, sparks and scorch marks, rocks torn from the ground that fly with weight and shatter, wind
// you can see through swirling streaks, dust and leaves. Spells hit enemies and targets, push the grass, raise solid
// walls/pillars you can stand on, and combine with each other (firestorm, steam, molten meteor, frost gale...).
import * as THREE from 'three';
import { ABILITIES, COMBOS } from './defs.js';
import { clamp, rand, lerp } from '../core/util.js';
import { ELEMENT_COLORS } from '../world/village.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const FIRE = { core: 0xffd080, hot: 0xff8a2a, red: 0xc0300a };

export class Magic {
  constructor(game) {
    this.game = game; this.fx = []; this.zones = []; this.lights = [];
    const scene = game.scene;
    for (let i = 0; i < 4; i++) { const l = new THREE.PointLight(0xff8030, 0, 16, 2); l.userData.busy = false; scene.add(l); this.lights.push(l); }
    const q = game.settings.quality, trans = q !== 'low';
    this.time = 0;
    this.U = { uTime: { value: 0 } };
    const wobble = (m, amp = 0.08) => {
      m.onBeforeCompile = (sh) => {
        sh.uniforms.uTime = this.U.uTime;
        sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nuniform float uTime;')
          .replace('#include <begin_vertex>', `#include <begin_vertex>
            float wb = sin(position.x * 5.0 + uTime * 7.0) * sin(position.y * 6.0 + uTime * 5.3) * sin(position.z * 5.5 + uTime * 6.1);
            transformed += normal * wb * ${amp.toFixed(3)};`);
      };
      return m;
    };
    this.mat = {
      water: wobble(trans ? new THREE.MeshPhysicalMaterial({ color: 0xbfe6ff, transmission: 1, roughness: 0.04, thickness: 0.8, ior: 1.33, attenuationColor: new THREE.Color(0x2f8fd0), attenuationDistance: 1.5, clearcoat: 1, clearcoatRoughness: 0.05, specularIntensity: 1, envMapIntensity: 1.5 })
        : new THREE.MeshStandardMaterial({ color: 0x5ab4ee, transparent: true, opacity: 0.65, roughness: 0.05, metalness: 0.1 })),
      waterShell: wobble(trans ? new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, transmission: 1, roughness: 0.03, thickness: 0.15, ior: 1.33, transparent: true, opacity: 0.9, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 1.6 })
        : new THREE.MeshStandardMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide }), 0.05),
      ice: trans ? new THREE.MeshPhysicalMaterial({ color: 0xd8f2ff, transmission: 0.92, roughness: 0.12, thickness: 1.2, ior: 1.31, attenuationColor: new THREE.Color(0x5aa8e0), attenuationDistance: 2.5, clearcoat: 1, envMapIntensity: 1.4, flatShading: true })
        : new THREE.MeshStandardMaterial({ color: 0xbfe4ff, transparent: true, opacity: 0.8, roughness: 0.1, flatShading: true }),
      fireCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) }),
      lava: new THREE.MeshStandardMaterial({ color: 0x2a1408, emissive: new THREE.Color(1, 0.35, 0.05), emissiveIntensity: 3, roughness: 0.8 }),
      bolt: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.5, 6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      swirl: this._swirlMat(),
      crack: new THREE.MeshStandardMaterial({ map: game.textures.get('crack'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 }),
      scorch: new THREE.MeshBasicMaterial({ map: game.textures.get('scorch'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    };
    this.rockGeos = game.vegetation.rockGeos; this.rockMat = game.vegetation.rockMat;
    this.blockGeo = new THREE.BoxGeometry(1, 1, 1);
    this.shardGeo = (() => { const g = new THREE.OctahedronGeometry(0.5, 0); g.scale(0.55, 2.2, 0.5); g.translate(0, 0.9, 0); return g; })();
    this.sphere = new THREE.SphereGeometry(1, 32, 24);
  }
  _swirlMat(color = new THREE.Color(1, 1, 1), opacity = 0.5) {
    return new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.NormalBlending,
      uniforms: { uTime: this.U?.uTime || { value: 0 }, uColor: { value: color }, uOpacity: { value: opacity }, uSpeed: { value: 3 } },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime, uOpacity, uSpeed; uniform vec3 uColor; varying vec2 vUv;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        void main(){ vec2 uv = vec2(vUv.x * 6.0 - uTime * uSpeed, vUv.y * 3.0 + vUv.x * 2.0);
          float s = n(uv * vec2(1.0, 4.0)) * 0.6 + n(uv * vec2(2.0, 9.0) + 3.0) * 0.4;
          float streak = smoothstep(0.55, 0.9, s);
          float edge = smoothstep(0.0, 0.25, vUv.y) * smoothstep(1.0, 0.7, vUv.y);
          gl_FragColor = vec4(uColor, streak * edge * uOpacity); }`,
    });
  }
  light(color, intensity, pos, dist = 16) { const l = this.lights.find((x) => !x.userData.busy); if (!l) return null; l.userData.busy = true; l.color.set(color); l.intensity = intensity; l.distance = dist; l.position.copy(pos); return l; }
  freeLight(l) { if (l) { l.userData.busy = false; l.intensity = 0; } }
  get P() { return this.game.particles; }
  get audio() { return this.game.audio; }
  ground(x, z) { return this.game.collision.groundAt(x, z, 1e9); }
  // ---------- casting ----------
  // caster: { pos, yaw, char, energy, cds{}, isPlayer, aim() -> {from, dir, point, target} }
  cast(caster, id) {
    const A = ABILITIES[id]; if (!A) return false;
    caster.cds ||= {};
    if ((caster.cds[id] || 0) > 0) return false;
    if (A.kind === 'passive') return false;
    if (caster.energy !== undefined && caster.energy < A.cost) { if (caster.isPlayer) { this.game.hud?.flash('energy'); this.audio.play('nope'); } return false; }
    if (caster.energy !== undefined) caster.energy -= A.cost;
    caster.cds[id] = A.cd;
    const aim = caster.aim();
    if (caster.char) { caster.char.pose = { kind: A.pose, k: 0, dur: A.dur || 0.5, aim: aim.dir.clone().setY(clamp(aim.dir.y, -0.3, 0.4)).normalize() }; }
    if (caster.isPlayer) { caster.faceAim?.(aim.dir); this.game.progress?.useAbility(A.el); }
    const fn = this['_' + id]; if (fn) fn.call(this, caster, A, aim);
    return true;
  }
  // after `delay` seconds run fn (spells release at the right moment of the pose)
  later(delay, fn) { this.fx.push({ t: 0, update(dt) { this.t += dt; if (this.t >= delay) { fn(); return false; } return true; } }); }
  add(e) { this.fx.push(e); return e; }
  unzone(z) { const i = this.zones.indexOf(z); if (i >= 0) this.zones.splice(i, 1); }
  // ---------- targets & damage ----------
  targets(team) { return this.game.hittables(team); }
  hitSphere(pos, r, dmg, el, owner, knock = 0, opts = {}) {
    let n = 0;
    for (const t of this.targets(owner?.team)) {
      if (opts.exclude?.has(t)) continue;
      const tp = t.center || t.pos, d = tp.distanceTo(pos);
      if (d < r + (t.radius || 0.5)) {
        const dir = _v.copy(tp).sub(pos).setY(0); if (dir.lengthSq() < 1e-4) dir.set(Math.sin(owner?.yaw || 0), 0, Math.cos(owner?.yaw || 0)); dir.normalize();
        t.hit?.(dmg * (opts.falloff ? clamp(1 - d / (r + 1), 0.3, 1) : 1), el, dir.clone(), knock, owner, opts); n++; opts.exclude?.add(t);
      }
    }
    return n;
  }
  shake(k, pos) { const c = this.game.cam; if (!c) return; const d = pos ? pos.distanceTo(this.game.camera.position) : 0; c.shake = Math.max(c.shake, k * clamp(1 - d / 40, 0, 1)); }
  decal(mat, pos, size, life = 8, rot = Math.random() * 6.28) {
    const n = this.game.terrain.normalAt(pos.x, pos.z), m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat.clone());
    m.position.set(pos.x, this.ground(pos.x, pos.z) + 0.06, pos.z); m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), n); m.rotateZ(rot); m.renderOrder = 1;
    this.game.scene.add(m); const self = this;
    this.add({ t: 0, update(dt) { this.t += dt; m.material.opacity = clamp((life - this.t) / 2, 0, 1); if (this.t > life) { self.game.scene.remove(m); m.geometry.dispose(); m.material.dispose(); return false; } return true; } });
    return m;
  }
  // ---------- generic projectile ----------
  projectile(caster, o) {
    const self = this, g = this.game;
    const p = { el: o.el, kind: 'projectile', pos: o.from.clone(), vel: o.dir.clone().multiplyScalar(o.speed), t: 0, life: o.life || 2.5, radius: o.radius || 0.4, owner: caster, mesh: o.mesh, light: o.lightColor ? this.light(o.lightColor, o.lightI || 6, o.from) : null, tags: o.tags || {}, dmg: o.dmg, gravity: o.gravity || 0, alive: true };
    if (p.mesh) g.scene.add(p.mesh);
    this.zones.push(p);
    p.update = function (dt) {
      if (!this.alive) return false;
      this.t += dt; this.vel.y -= this.gravity * dt;
      // homing assist toward the aimed target
      if (o.target && o.target.alive !== false) { const tp = o.target.center || o.target.pos; const want = _v.copy(tp).sub(this.pos).normalize().multiplyScalar(this.vel.length()); this.vel.lerp(want, Math.min(1, dt * (o.homing || 3))); }
      const step = _v2.copy(this.vel).multiplyScalar(dt), steps = Math.ceil(step.length() / 0.4);
      for (let s = 0; s < steps; s++) {
        this.pos.addScaledVector(step, 1 / steps);
        // hit something?
        let hitT = null;
        for (const t of self.targets(caster.team)) { const tp = t.center || t.pos; if (tp.distanceTo(this.pos) < this.radius + (t.radius || 0.5)) { hitT = t; break; } }
        const gy = self.game.terrain.heightAt(this.pos.x, this.pos.z), wy = self.game.terrain.waterAt(this.pos.x, this.pos.z);
        const solid = self._solidAt(this.pos, caster);
        if (hitT || this.pos.y < gy || solid || (wy !== null && this.pos.y < wy && o.el !== 'water') || this.t > this.life) {
          const where = hitT ? (hitT.center || hitT.pos).clone() : this.pos.clone();
          if (this.pos.y < gy) where.y = gy;
          this.alive = false; o.onHit?.(where, hitT, this); if (hitT) o.onTarget?.(hitT, this);
          return this.cleanup();
        }
      }
      if (this.mesh) { this.mesh.position.copy(this.pos); o.animate?.(this.mesh, dt, this); }
      if (this.light) this.light.position.copy(this.pos);
      o.trail?.(this.pos, this.vel, dt, this);
      return true;
    };
    p.cleanup = function () { if (this.mesh) g.scene.remove(this.mesh); self.freeLight(this.light); self.unzone(this); return false; };
    return this.add(p);
  }
  _solidAt(pos, caster) {
    for (const s of this.game.collision.near(pos.x, pos.z, [])) {
      if (pos.y < s.y0 || pos.y > s.y1 || s.tag === 'plaza' || s.tag === 'pier' || s.tag === 'shrine' || s.tag === 'dais') continue;
      if (s.owner === caster && s.fresh) continue;
      if (s.type === 'c') { if (Math.hypot(pos.x - s.x, pos.z - s.z) < s.r) return s; }
      else { const dx = pos.x - s.x, dz = pos.z - s.z, lx = dx * s.c - dz * s.s, lz = dx * s.s + dz * s.c; if (Math.abs(lx) < s.hx && Math.abs(lz) < s.hz) return s; }
    }
    return null;
  }
  _from(caster, side = 'R') { return caster.char ? caster.char.handPos(side, new THREE.Vector3()) : caster.pos.clone().add(new THREE.Vector3(0, 1.3, 0)); }
  _dirTo(from, aim) { return aim.point.clone().sub(from).normalize(); }
  // ---------- effects shared ----------
  splash(pos, k = 1) {
    const P = this.P;
    P.emit({ pos, count: 40 * k, spread: 0.2, velSpread: 3 * k, vel: new THREE.Vector3(0, 3.5 * k, 0), life: [0.5, 1.1], size: [0.12, 0.05], color: 0xd8f0ff, alpha: [0.9, 0], sprite: 'drop', gravity: 9.8, drag: 0.4, bounce: true });
    P.emit({ pos, count: 14 * k, spread: 0.4, velSpread: 1.2, vel: new THREE.Vector3(0, 1, 0), life: [0.6, 1.2], size: [0.5 * k, 1.6 * k], color: 0xeaf6ff, alpha: [0.5, 0], sprite: 'smoke', drag: 2 });
    const w = this.game.terrain.waterAt(pos.x, pos.z); if (w !== null && Math.abs(pos.y - w) < 1.5) this.game.water.ripple(pos.x, pos.z, 1.2 * k);
    this.audio.play('splash', pos, Math.min(1.5, k));
  }
  explosion(pos, k = 1, el = 'fire') {
    const P = this.P, l = this.light(0xff9040, 30 * k, pos.clone().add(_up), 22);
    if (l) { let t = 0; this.add({ update: (dt) => { t += dt; l.intensity = 30 * k * Math.max(0, 1 - t / 0.5); if (t > 0.5) { this.freeLight(l); return false; } return true; } }); }
    P.emit({ pos, count: 60 * k, spread: 0.3, radial: 5 * k, velSpread: 1.5, life: [0.3, 0.7], size: [1.2 * k, 2.4 * k], color: FIRE.core, color1: FIRE.red, intensity: 3, intensity1: 1, alpha: [1, 0], sprite: 'flame', add: true, drag: 3, gravity: -2 });
    P.emit({ pos, count: 30 * k, spread: 0.5, radial: 2, velSpread: 1, vel: new THREE.Vector3(0, 2, 0), life: [1.2, 2.6], size: [1.2 * k, 4 * k], color: 0x3a3430, color1: 0x77706a, alpha: [0.7, 0], sprite: 'smoke', drag: 1.2, gravity: -0.8 });
    P.emit({ pos, count: 40 * k, spread: 0.2, velSpread: 7 * k, vel: new THREE.Vector3(0, 4, 0), life: [0.5, 1.4], size: [0.12, 0.04], color: 0xffc070, intensity: 4, alpha: [1, 0], sprite: 'spark', add: true, gravity: 9.8, drag: 0.6, bounce: true });
    if (pos.y - this.ground(pos.x, pos.z) < 1.5) this.decal(this.mat.scorch, pos, 3 * k, 14);
    this.game.vegetation.push(pos.x, pos.z, 4 * k, 1);
    this.audio.play('fireBoom', pos); this.shake(0.5 * k, pos);
  }
  dust(pos, k = 1, color = 0x8a7a62) {
    this.P.emit({ pos, count: 26 * k, spread: 0.6 * k, radial: 2.2 * k, vel: new THREE.Vector3(0, 0.8, 0), life: [1, 2.2], size: [0.8 * k, 3 * k], color, color1: 0xa89880, alpha: [0.55, 0], sprite: 'smoke', drag: 1.8 });
  }
  debris(pos, k = 1, molten = false) {
    const g = this.game, n = Math.round(6 * k), pieces = [];
    for (let i = 0; i < n; i++) {
      const m = new THREE.Mesh(this.rockGeos[i % 4], molten ? this.mat.lava : this.rockMat); const s = rand(0.08, 0.22) * k; m.scale.setScalar(s); m.position.copy(pos); m.castShadow = true; g.scene.add(m);
      pieces.push({ m, v: new THREE.Vector3(rand(-1, 1), rand(0.6, 1.4), rand(-1, 1)).multiplyScalar(rand(3, 7)), w: new THREE.Vector3(rand(-8, 8), rand(-8, 8), rand(-8, 8)), s });
    }
    this.P.emit({ pos, count: 24 * k, spread: 0.3, velSpread: 5, vel: new THREE.Vector3(0, 4, 0), life: [0.6, 1.4], size: [0.12, 0.08], color: molten ? 0xff7020 : 0x7a6a58, intensity: molten ? 3 : 1, alpha: [1, 0.6], sprite: 'chip', gravity: 12, drag: 0.3, bounce: true, add: molten });
    let t = 0;
    this.add({ update: (dt) => {
      t += dt;
      for (const p of pieces) {
        p.v.y -= 15 * dt; p.m.position.addScaledVector(p.v, dt); p.m.rotation.x += p.w.x * dt; p.m.rotation.y += p.w.y * dt;
        const gy = this.ground(p.m.position.x, p.m.position.z) + p.s * 0.4; if (p.m.position.y < gy) { p.m.position.y = gy; p.v.y = Math.abs(p.v.y) * 0.35; p.v.x *= 0.6; p.v.z *= 0.6; p.w.multiplyScalar(0.6); }
        if (t > 3) p.m.scale.setScalar(p.s * Math.max(0, 1 - (t - 3)));
      }
      if (t > 4) { for (const p of pieces) g.scene.remove(p.m); return false; }
      return true;
    } });
  }
  // gather water from around the caster towards the hands (water casts)
  gatherWater(caster, dur = 0.4) {
    const hand = this._from(caster), src = this.game.terrain.waterAt(caster.pos.x, caster.pos.z) !== null;
    for (let i = 0; i < 18; i++) {
      const a = Math.random() * Math.PI * 2, d = rand(1.2, 2.6), from = new THREE.Vector3(caster.pos.x + Math.cos(a) * d, this.ground(caster.pos.x + Math.cos(a) * d, caster.pos.z + Math.sin(a) * d) + 0.1, caster.pos.z + Math.sin(a) * d);
      const vel = hand.clone().sub(from).divideScalar(dur);
      this.P.emit({ pos: from, vel, count: src ? 4 : 2, spread: 0.1, life: [dur * 0.9, dur], size: [0.08, 0.16], color: 0xcfeaff, alpha: [0.2, 0.9], sprite: 'drop', drag: 0, exact: true });
    }
    this.audio.play('waterCast', caster.pos);
  }
  // ================= WATER =================
  _water_whip(c, A, aim) {
    this.gatherWater(c, 0.25);
    this.later(0.22, () => {
      const from = this._from(c), dir = this._dirTo(from, aim);
      const blob = new THREE.Group(), core = new THREE.Mesh(this.sphere, this.mat.water); core.scale.set(0.22, 0.22, 0.42); blob.add(core);
      const tail = []; for (let i = 0; i < 6; i++) { const t = new THREE.Mesh(this.sphere, this.mat.water); t.scale.setScalar(0.17 - i * 0.022); this.game.scene.add(t); tail.push(t); }
      const hist = [];
      this.audio.play('waterStream', from);
      this.projectile(c, {
        el: 'water', from, dir, speed: 30, dmg: A.dmg * c.power, radius: 0.35, mesh: blob, target: aim.target, homing: 4, tags: { water: true },
        animate: (m, dt, p) => { m.lookAt(_v.copy(p.pos).add(p.vel)); hist.unshift(p.pos.clone()); if (hist.length > 18) hist.pop(); tail.forEach((t, i) => { const h = hist[Math.min(hist.length - 1, (i + 1) * 3)]; if (h) t.position.copy(h); }); },
        trail: (pos, vel, dt) => this.P.emit({ pos, vel: vel.clone().multiplyScalar(0.1), count: 3, spread: 0.12, velSpread: 0.6, life: [0.3, 0.6], size: [0.07, 0.03], color: 0xdff2ff, alpha: [0.8, 0], sprite: 'drop', gravity: 6, drag: 0.5 }),
        onHit: (where, t) => { for (const tt of tail) this.game.scene.remove(tt); this.splash(where, 0.9); if (t) t.hit?.(A.dmg * c.power, 'water', _v3.copy(dir).setY(0).normalize(), 3, c); this.game.vegetation.push(where.x, where.z, 1.5, 0.6); },
      });
    });
  }
  _water_shield(c, A) {
    this.gatherWater(c, 0.5);
    const self = this, m = new THREE.Mesh(new THREE.SphereGeometry(1.15, 48, 32), this.mat.waterShell); m.renderOrder = 4;
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1.0, 0.09, 12, 48), this.mat.water);
    this.game.scene.add(m); this.game.scene.add(ring); this.audio.play('shield', c.pos);
    c.shield = { el: 'water', k: 0.7, until: A.time };
    const z = { el: 'water', kind: 'shield', pos: new THREE.Vector3(), radius: 1.3, owner: c, tags: { water: true } }; this.zones.push(z);
    let t = 0;
    this.add({ update(dt) {
      t += dt; const k = Math.min(1, t * 2.5), out = t > A.time ? Math.max(0, 1 - (t - A.time) * 3) : 1;
      z.pos.copy(c.pos).add(_v.set(0, 1.0, 0)); m.position.copy(z.pos); ring.position.copy(z.pos);
      m.scale.setScalar(k * out); ring.scale.setScalar(k * out * (1 + Math.sin(t * 3) * 0.05)); ring.rotation.set(t * 2.1, t * 1.3, t * 0.7);
      if (Math.random() < 0.5) self.P.emit({ pos: z.pos, count: 2, radius: 1.1, spread: 0.6, vel: new THREE.Vector3(0, -0.5, 0), life: [0.4, 0.8], size: [0.06, 0.03], color: 0xdff2ff, alpha: [0.8, 0], sprite: 'drop', gravity: 5, swirl: 3, exact: true });
      if (c.shield && t > A.time) c.shield = null;
      if (out <= 0) { self.game.scene.remove(m); self.game.scene.remove(ring); self.splash(z.pos.clone().setY(c.pos.y + 0.2), 1.2); self.unzone(z); return false; }
      return true;
    } });
  }
  _wall(c, aim, kind) {
    const self = this, g = this.game, f = _v.copy(aim.dir).setY(0).normalize(), yaw = Math.atan2(f.x, f.z);
    const center = c.pos.clone().addScaledVector(f, 3.2), base = this.ground(center.x, center.z);
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw)), parts = [], W = 5;
    const n = kind === 'ice' ? 9 : 7;
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1) - 0.5) * W, px = center.x + right.x * s, pz = center.z + right.z * s, py = this.ground(px, pz);
      let m;
      if (kind === 'ice') { m = new THREE.Mesh(this.shardGeo, this.mat.ice); m.scale.set(rand(1, 1.6), rand(0.8, 1.3), rand(1, 1.5)); m.rotation.set(rand(-0.25, 0.25), rand(0, 6.28), rand(-0.25, 0.25)); }
      else { m = new THREE.Mesh(this.rockGeos[i % 4], this.rockMat); m.scale.set(rand(0.9, 1.2), rand(1.3, 1.7), rand(0.7, 0.9)); m.rotation.set(rand(-0.1, 0.1), yaw + rand(-0.3, 0.3), rand(-0.1, 0.1)); }
      m.castShadow = true; m.receiveShadow = true; m.position.set(px, py - 3, pz); g.scene.add(m);
      parts.push({ m, y0: py - 3, y1: py + (kind === 'ice' ? -0.2 : 0.6), delay: Math.abs(s) / W * 0.25 + i * 0.02, s0: m.scale.clone() });
      this.decal(this.mat.crack, new THREE.Vector3(px, py, pz), 2.2, 14);
    }
    const col = g.collision.addDynamic({ type: 'b', x: center.x, z: center.z, hx: W / 2 + 0.2, hz: 0.55, yaw, y0: base - 1, y1: base - 1, tag: kind + 'Wall', owner: c, fresh: true });
    this.dust(center, 1.4, kind === 'ice' ? 0xe0f0ff : 0x8a7a62);
    this.audio.play(kind === 'ice' ? 'ice' : 'earthRise', center); this.shake(kind === 'ice' ? 0.15 : 0.35, center);
    const z = { el: kind === 'ice' ? 'water' : 'earth', kind: 'wall', pos: center.clone().setY(base + 1.2), radius: 2.6, owner: c, tags: { ice: kind === 'ice', stone: kind !== 'ice' } }; this.zones.push(z);
    let t = 0; const life = kind === 'ice' ? 12 : 16;
    this.add({ update(dt) {
      t += dt;
      for (const p of parts) { const k = clamp((t - p.delay) / 0.35, 0, 1), e = 1 - Math.pow(1 - k, 3); const sink = t > life ? clamp((t - life) / 1.2, 0, 1) : 0; p.m.position.y = lerp(p.y0, p.y1, e) - sink * 3; if (kind === 'ice' && sink > 0) p.m.scale.copy(p.s0).multiplyScalar(1 - sink * 0.6); }
      col.y1 = base + clamp(t / 0.45, 0, 1) * 2.4 - (t > life ? clamp((t - life) / 1.2, 0, 1) * 3.4 : 0); if (t > 0.6) col.fresh = false;
      if (t > life && kind === 'ice' && Math.random() < 0.6) self.P.emit({ pos: z.pos, count: 2, spread: 2, life: [0.4, 0.8], size: [0.06, 0.03], color: 0xdff2ff, alpha: [0.8, 0], sprite: 'drop', gravity: 9, exact: true });
      if (t > life + 1.3) { for (const p of parts) g.scene.remove(p.m); g.collision.removeDynamic(col); self.unzone(z); return false; }
      return true;
    } });
    return z;
  }
  _ice_wall(c, A, aim) { this.later(0.35, () => this._wall(c, aim, 'ice')); }
  _healing_tide(c, A) {
    this.gatherWater(c, 0.6); const self = this; let t = 0, healed = false;
    this.audio.play('shield', c.pos);
    this.add({ update(dt) {
      t += dt; const p = c.pos.clone().add(_v.set(0, 0.2 + t * 0.8, 0));
      self.P.emit({ pos: p, count: 6, radius: 1.0, spread: 0.1, life: [0.6, 1], size: [0.15, 0.05], color: 0x8ff0e0, intensity: 2, alpha: [0.9, 0], sprite: 'glow', add: true, swirl: 6, swirlC: c.pos, vel: new THREE.Vector3(0, 1.2, 0), exact: true });
      self.P.emit({ pos: p, count: 3, radius: 0.9, life: [0.5, 0.9], size: [0.08, 0.04], color: 0xdff8ff, alpha: [0.9, 0], sprite: 'drop', swirl: 6, swirlC: c.pos, vel: new THREE.Vector3(0, 0.8, 0), exact: true });
      if (t > 0.8 && !healed) { healed = true; self.game.healAround(c, 8, A.heal); }
      return t < 1.4;
    } });
  }
  _ice_path(c) { c.frostWalk = !c.frostWalk; this.audio.play('ice', c.pos); this.game.hud?.toast(c.frostWalk ? '❄ שביל קרח פעיל' : 'שביל קרח כבוי'); }
  _tidal_wave(c, A, aim) {
    this.gatherWater(c, 0.6);
    this.later(0.45, () => {
      const self = this, f = aim.dir.clone().setY(0).normalize(), yaw = Math.atan2(f.x, f.z);
      const geo = new THREE.CylinderGeometry(5, 5, 2.4, 32, 6, true, -0.7, 1.4); geo.translate(0, 1.2, 0);
      const pp = geo.attributes.position; for (let i = 0; i < pp.count; i++) { const y = pp.getY(i) / 2.4; const r = 1 + y * y * 0.25; pp.setX(i, pp.getX(i) * r); pp.setZ(i, pp.getZ(i) * r); } geo.computeVertexNormals();
      const m = new THREE.Mesh(geo, this.mat.water); m.rotation.y = yaw + Math.PI / 2 - Math.PI / 2; this.game.scene.add(m);
      const hitSet = new Set(); let t = 0; const z = { el: 'water', kind: 'cone', pos: new THREE.Vector3(), radius: 4, owner: c, tags: { water: true } }; this.zones.push(z);
      this.audio.play('splash', c.pos, 1.5);
      this.add({ update(dt) {
        t += dt; const d = t * 14, r = 2 + d * 0.5; z.pos.copy(c.pos).addScaledVector(f, d).setY(c.pos.y + 1);
        m.position.copy(c.pos).addScaledVector(f, -3 + d * 0.2); m.position.y = self.ground(z.pos.x, z.pos.z) - 0.2; m.scale.set(0.4 + d * 0.12, Math.sin(Math.min(1, t * 1.5) * Math.PI) * 1.2 + 0.1, 0.4 + d * 0.12); m.rotation.y = yaw;
        self.hitSphere(z.pos, r, A.dmg * c.power, 'water', c, 10, { exclude: hitSet });
        self.P.emit({ pos: z.pos, count: 10, spread: r * 0.6, velSpread: 2, vel: f.clone().multiplyScalar(8).setY(3), life: [0.5, 1], size: [0.15, 0.06], color: 0xe6f6ff, alpha: [0.9, 0], sprite: 'drop', gravity: 9, exact: true });
        self.P.emit({ pos: z.pos, count: 4, spread: r * 0.5, vel: f.clone().multiplyScalar(5), life: [0.6, 1.2], size: [1, 2.5], color: 0xf0f8ff, alpha: [0.45, 0], sprite: 'smoke', drag: 2, exact: true });
        self.game.vegetation.push(z.pos.x, z.pos.z, r, 1);
        if (t > 1.1) { self.game.scene.remove(m); self.unzone(z); return false; }
        return true;
      } });
    });
  }
  // ================= FIRE =================
  fireTrail(pos, vel, k = 1) {
    const P = this.P;
    P.emit({ pos, vel: vel.clone().multiplyScalar(0.05).setY(0.6), count: 5 * k, spread: 0.12 * k, velSpread: 0.4, life: [0.18, 0.45], size: [0.7 * k, 0.15], color: FIRE.core, color1: FIRE.red, intensity: 3, intensity1: 0.8, alpha: [1, 0], sprite: 'flame', add: true, drag: 2, gravity: -3 });
    P.emit({ pos, count: 1.5 * k, spread: 0.15, vel: new THREE.Vector3(0, 0.8, 0), life: [0.8, 1.6], size: [0.4, 1.4], color: 0x2c2622, color1: 0x5a5450, alpha: [0.35, 0], sprite: 'smoke', drag: 1.5, gravity: -1 });
    if (Math.random() < 0.5) P.emit({ pos, count: 1, spread: 0.1, velSpread: 2, life: [0.4, 0.9], size: [0.06, 0.02], color: 0xffd080, intensity: 4, alpha: [1, 0], sprite: 'spark', add: true, gravity: -1, drag: 1, exact: true });
  }
  _fireball(c, A, aim) {
    const self = this;
    // flame gathers in the hand first
    const hand = () => this._from(c);
    let t0 = 0; this.add({ update: (dt) => { t0 += dt; this.P.emit({ pos: hand(), count: 3, spread: 0.05, life: [0.15, 0.3], size: [0.35, 0.1], color: FIRE.core, color1: FIRE.hot, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -2, exact: true }); return t0 < 0.15; } });
    this.audio.play('fireCast', c.pos);
    this.later(0.17, () => {
      const from = hand(), dir = this._dirTo(from, aim), core = new THREE.Mesh(this.sphere, this.mat.fireCore); core.scale.setScalar(0.18);
      const molten = { v: false };
      this.projectile(c, {
        el: 'fire', from, dir, speed: 26, dmg: A.dmg * c.power, radius: 0.35, mesh: core, target: aim.target, homing: 3, lightColor: 0xff8030, lightI: 10, tags: { fire: true, fireball: true },
        animate: (m) => m.scale.setScalar(0.18 + Math.random() * 0.05),
        trail: (pos, vel, dt, p) => self.fireTrail(pos, vel, p.tags.big ? 2 : 1),
        onHit: (where, t, p) => { const k = p.tags.big ? 1.8 : 1; self.explosion(where, k); self.hitSphere(where, 2.6 * k, A.dmg * c.power * k, 'fire', c, 5, { falloff: true }); },
      });
    });
  }
  _dash(c, dist, el) {
    const self = this, f = c.moveDir?.() || new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw));
    c.dash = { dir: f.clone(), speed: dist / 0.25, t: 0.25, el };
    this.audio.play('dash', c.pos);
    const hitSet = new Set(); let t = 0;
    this.add({ update(dt) {
      t += dt; const p = c.pos.clone().add(_v.set(0, 1, 0));
      if (el === 'fire') { self.fireTrail(p, f.clone().multiplyScalar(-4), 2); self.hitSphere(p, 1.5, 12 * c.power, 'fire', c, 3, { exclude: hitSet }); }
      else { self.P.emit({ pos: p, count: 6, spread: 0.5, vel: f.clone().multiplyScalar(-3), life: [0.3, 0.6], size: [0.08, 0.6], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 3, exact: true }); self.P.emit({ pos: c.pos, count: 2, spread: 0.6, life: [0.5, 1], size: [0.6, 1.6], color: 0xd8d0c0, alpha: [0.3, 0], sprite: 'dust', drag: 2, exact: true }); }
      return t < 0.3;
    } });
  }
  _flame_dash(c) { this._dash(c, 9, 'fire'); }
  _fire_wave(c, A, aim) {
    this.audio.play('fireWave', c.pos);
    this.later(0.25, () => {
      const self = this, f = aim.dir.clone().setY(0).normalize(), yaw = Math.atan2(f.x, f.z), hitSet = new Set(); let t = 0;
      const l = this.light(0xff7020, 20, c.pos.clone().add(_up), 20);
      const z = { el: 'fire', kind: 'cone', pos: new THREE.Vector3(), radius: 3, owner: c, tags: { fire: true } }; this.zones.push(z);
      this.add({ update(dt) {
        t += dt; const d = 1 + t * 13;
        for (let i = 0; i < 7; i++) {
          const a = yaw + (i / 6 - 0.5) * 1.1, p = c.pos.clone().add(_v.set(Math.sin(a) * d, 0, Math.cos(a) * d)); p.y = self.ground(p.x, p.z) + 0.4;
          self.P.emit({ pos: p, count: 3, spread: 0.4, vel: new THREE.Vector3(Math.sin(a) * 4, 2, Math.cos(a) * 4), life: [0.3, 0.6], size: [1.3, 0.3], color: FIRE.core, color1: FIRE.red, intensity: 3, intensity1: 0.8, alpha: [1, 0], sprite: 'flame', add: true, drag: 2, gravity: -3, exact: true });
          if (i % 2 === 0) self.P.emit({ pos: p, count: 1, spread: 0.4, vel: new THREE.Vector3(0, 1.5, 0), life: [1, 2], size: [0.8, 2.4], color: 0x2c2622, color1: 0x5a5450, alpha: [0.3, 0], sprite: 'smoke', drag: 1.3, gravity: -1, exact: true });
        }
        z.pos.copy(c.pos).add(_v.set(Math.sin(yaw) * d, 1, Math.cos(yaw) * d)); z.radius = d * 0.5;
        if (l) l.position.copy(z.pos);
        for (const tg of self.targets(c.team)) { if (hitSet.has(tg)) continue; const tp = tg.center || tg.pos, to = _v2.copy(tp).sub(c.pos); const dd = Math.hypot(to.x, to.z); if (dd < d + 0.6 && dd > d - 2.5) { const ang = Math.abs(Math.atan2(Math.sin(Math.atan2(to.x, to.z) - yaw), Math.cos(Math.atan2(to.x, to.z) - yaw))); if (ang < 0.6) { hitSet.add(tg); tg.hit?.(A.dmg * c.power, 'fire', to.setY(0).normalize(), 4, c); } } }
        if (t > 0.75) { self.freeLight(l); self.unzone(z); for (let k = 0; k < 4; k++) self.decal(self.mat.scorch, c.pos.clone().add(_v.set(Math.sin(yaw + (k - 1.5) * 0.3) * (4 + k * 1.5), 0, Math.cos(yaw + (k - 1.5) * 0.3) * (4 + k * 1.5))), 2.5, 10); return false; }
        return true;
      } });
    });
  }
  _aura(c, A, el) {
    const self = this; let t = 0, tick = 0;
    c.shield = { el, k: el === 'earth' ? 0.65 : el === 'air' ? 0.5 : 0.45, until: A.time };
    const l = el === 'fire' ? this.light(0xff7020, 6, c.pos, 10) : null;
    const rocks = el === 'earth' ? Array.from({ length: 10 }, (_, i) => { const m = new THREE.Mesh(this.rockGeos[i % 4], this.rockMat); m.scale.setScalar(rand(0.12, 0.22)); m.castShadow = true; this.game.scene.add(m); this.dust(c.pos, 0.3); return m; }) : null;
    const swirl = el === 'air' ? new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 32, 1, true), this._swirlMat(new THREE.Color(0.95, 0.97, 1), 0.45)) : null;
    if (swirl) { swirl.material.uniforms.uSpeed.value = 5; this.game.scene.add(swirl); }
    this.audio.play(el === 'fire' ? 'fireCast' : el === 'earth' ? 'earthRise' : 'airBlast', c.pos);
    const z = { el, kind: 'shield', pos: new THREE.Vector3(), radius: 1.5, owner: c, tags: { [el]: true } }; this.zones.push(z);
    this.add({ update(dt) {
      t += dt; tick -= dt; const p = z.pos.copy(c.pos).add(_v.set(0, 1, 0));
      if (el === 'fire') {
        self.P.emit({ pos: c.pos.clone().add(_v.set(0, 0.2, 0)), count: 4, radius: 0.8, spread: 0.2, vel: new THREE.Vector3(0, 2, 0), life: [0.3, 0.7], size: [0.5, 0.1], color: FIRE.core, color1: FIRE.red, intensity: 2.5, alpha: [0.9, 0], sprite: 'flame', add: true, swirl: 5, swirlC: c.pos, gravity: -2, exact: true });
        if (l) { l.position.copy(p); l.intensity = 6 + Math.random() * 2; }
        if (tick <= 0) { tick = 0.5; self.hitSphere(p, 2.6, 8 * c.power, 'fire', c, 2); }
      } else if (el === 'earth') {
        rocks.forEach((m, i) => { const a = t * 1.6 + (i / rocks.length) * Math.PI * 2; m.position.set(c.pos.x + Math.cos(a) * 1.0, c.pos.y + 0.5 + (i % 3) * 0.55 + Math.sin(t * 2 + i) * 0.1, c.pos.z + Math.sin(a) * 1.0); m.rotation.set(t + i, t * 1.3, 0); });
      } else if (el === 'air') {
        swirl.position.copy(c.pos).setY(c.pos.y + 1.1); swirl.rotation.y = t * 4;
        self.P.emit({ pos: c.pos.clone().add(_v.set(0, 0.6, 0)), count: 2, radius: 1.3, spread: 0.6, life: [0.4, 0.8], size: [0.1, 0.07], color: 0x5a7a30, alpha: [0.9, 0], sprite: 'leaf', swirl: 9, swirlC: c.pos, vel: new THREE.Vector3(0, 1.5, 0), rotV: 6, exact: true });
        // push enemies and destroy their bolts
        if (tick <= 0) { tick = 0.3; for (const tg of self.targets(c.team)) { const tp = tg.center || tg.pos; if (tp.distanceTo(p) < 3.2) tg.hit?.(2, 'air', tp.clone().sub(p).setY(0).normalize(), 6, c); } }
        self.game.enemyProjectilesNear?.(p, 2, true);
      }
      if (c.shield && t > A.time) c.shield = null;
      if (t > A.time) { self.freeLight(l); rocks?.forEach((m) => { self.game.scene.remove(m); }); if (rocks) self.debris(c.pos.clone().add(_v.set(0, 1, 0)), 1); if (swirl) self.game.scene.remove(swirl); self.unzone(z); return false; }
      return true;
    } });
  }
  _heat_shield(c, A) { this._aura(c, A, 'fire'); }
  _ring(c, A, el) {
    const self = this, hitSet = new Set(); let t = 0;
    const center = c.pos.clone(); const l = el === 'fire' ? this.light(0xff6a1f, 25, center.clone().add(_up), 25) : null;
    this.audio.play(el === 'fire' ? 'fireWave' : 'earthHit', center); this.shake(el === 'fire' ? 0.3 : 0.8, center);
    if (el === 'earth') { this.decal(this.mat.crack, center, 12, 14); this.dust(center, 2.5); }
    const z = { el, kind: 'aoe', pos: center.clone().setY(center.y + 0.5), radius: 1, owner: c, tags: { [el]: true, quakeZone: el === 'earth' } }; this.zones.push(z);
    this.add({ update(dt) {
      t += dt; const r = 1 + t * 11; z.radius = r;
      const n = Math.round(r * 3);
      for (let i = 0; i < n; i++) {
        const a = (i / n) * Math.PI * 2 + t * 3, p = new THREE.Vector3(center.x + Math.cos(a) * r, 0, center.z + Math.sin(a) * r); p.y = self.ground(p.x, p.z) + 0.2;
        if (el === 'fire') self.P.emit({ pos: p, count: 1, spread: 0.2, vel: new THREE.Vector3(Math.cos(a) * 2, 2.2, Math.sin(a) * 2), life: [0.3, 0.6], size: [1.1, 0.2], color: FIRE.core, color1: FIRE.red, intensity: 3, intensity1: 0.8, alpha: [1, 0], sprite: 'flame', add: true, drag: 2, gravity: -3, exact: true });
        else if (Math.random() < 0.35) self.P.emit({ pos: p, count: 1, spread: 0.3, vel: new THREE.Vector3(0, 4, 0), velSpread: 1.5, life: [0.6, 1.2], size: [0.14, 0.1], color: 0x6a5a48, alpha: [1, 0.8], sprite: 'chip', gravity: 12, bounce: true, exact: true });
      }
      if (el === 'earth' && Math.random() < 0.4) self.dust(new THREE.Vector3(center.x + rand(-r, r), center.y, center.z + rand(-r, r)), 0.4);
      for (const tg of self.targets(c.team)) { if (hitSet.has(tg)) continue; const tp = tg.center || tg.pos, d = Math.hypot(tp.x - center.x, tp.z - center.z); if (d < r + 0.5) { hitSet.add(tg); tg.hit?.(A.dmg * c.power, el, _v2.copy(tp).sub(center).setY(0).normalize(), el === 'earth' ? 3 : 6, c, { lift: el === 'earth' ? 6 : 0 }); } }
      if (l) l.intensity = 25 * Math.max(0, 1 - t / 0.8);
      self.game.vegetation.push(center.x, center.z, r, 1);
      if (t > 0.75) { self.freeLight(l); setTimeout(() => self.unzone(z), 4000); return false; }
      return true;
    } });
  }
  _flame_ring(c, A) { this.later(0.35, () => this._ring(c, A, 'fire')); }
  _lightning(c, A, aim) {
    const self = this; this.later(0.3, () => {
      const from = this._from(c); let tgt = aim.target;
      if (!tgt) { let best = 26; for (const t of this.targets(c.team)) { const tp = t.center || t.pos, d = tp.distanceTo(c.pos); const dot = _v.copy(tp).sub(c.pos).normalize().dot(aim.dir); if (d < best && dot > 0.6) { best = d; tgt = t; } } }
      const end = tgt ? (tgt.center || tgt.pos).clone() : aim.point.clone();
      const bolts = [this._boltMesh(from, end, 0.06)]; if (tgt) bolts.push(this._boltMesh(from, end, 0.03));
      const l = this.light(0xaabfff, 60, end, 30);
      this.audio.play('lightning', end); this.shake(0.4, end); this.game.flash = 0.25;
      if (tgt) { tgt.hit?.(A.dmg * c.power, 'fire', _v.copy(end).sub(from).setY(0).normalize(), 5, c, { shock: true }); }
      this.P.emit({ pos: end, count: 30, spread: 0.2, velSpread: 6, life: [0.2, 0.6], size: [0.1, 0.03], color: 0xc8d8ff, intensity: 5, alpha: [1, 0], sprite: 'spark', add: true, gravity: 6, bounce: true });
      let t = 0; this.add({ update(dt) { t += dt; for (const b of bolts) { b.material.opacity = Math.random() < 0.3 ? 0.2 : 1 - t / 0.35; } if (l) l.intensity = 60 * (1 - t / 0.35) * (Math.random() * 0.5 + 0.5);
        if (t > 0.35) { for (const b of bolts) { self.game.scene.remove(b); b.geometry.dispose(); } self.freeLight(l); return false; } return true; } });
    });
  }
  _boltMesh(a, b, w) {
    const pts = [], n = 14, d = b.clone().sub(a);
    for (let i = 0; i <= n; i++) { const p = a.clone().addScaledVector(d, i / n); if (i && i < n) p.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(d.length() * 0.04)); pts.push(p); }
    const geo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, w, 5, false);
    const m = new THREE.Mesh(geo, this.mat.bolt.clone()); this.game.scene.add(m); return m;
  }
  // ================= EARTH =================
  _rock_throw(c, A, aim) {
    const self = this, f = aim.dir.clone().setY(0).normalize(), start = c.pos.clone().addScaledVector(f, 1.6);
    start.y = this.ground(start.x, start.z);
    const rock = new THREE.Mesh(this.rockGeos[(Math.random() * 4) | 0], this.rockMat); const s = 0.42; rock.scale.setScalar(s); rock.position.copy(start).setY(start.y - 0.6); rock.castShadow = true; this.game.scene.add(rock);
    this.decal(this.mat.crack, start, 1.8, 10); this.dust(start, 0.6); this.audio.play('earthRise', start, 0.6); this.shake(0.12, start);
    this.P.emit({ pos: start, count: 10, spread: 0.3, vel: new THREE.Vector3(0, 3, 0), velSpread: 1.5, life: [0.5, 1], size: [0.1, 0.07], color: 0x6a5a48, alpha: [1, 0.8], sprite: 'chip', gravity: 12, bounce: true });
    let t = 0; const hoverY = c.pos.y + 1.35;
    this.add({ update: (dt) => {
      t += dt; const k = clamp(t / 0.45, 0, 1), e = 1 - Math.pow(1 - k, 3);
      const hp = c.pos.clone().addScaledVector(f, 1.1); rock.position.set(lerp(start.x, hp.x, e), lerp(start.y - 0.6, hoverY, e) + Math.sin(t * 9) * 0.03, lerp(start.z, hp.z, e)); rock.rotation.y += dt * 2;
      if (Math.random() < 0.4) this.P.emit({ pos: rock.position, count: 1, spread: 0.2, vel: new THREE.Vector3(0, -1, 0), life: [0.4, 0.8], size: [0.06, 0.04], color: 0x6a5a48, alpha: [1, 0.5], sprite: 'chip', gravity: 9, exact: true });
      if (t < 0.55) return true;
      this.game.scene.remove(rock);
      const from = rock.position.clone(), dir = this._dirTo(from, aim);
      const m = rock.clone(); const spin = new THREE.Vector3(rand(-6, 6), rand(-6, 6), rand(-6, 6));
      this.audio.play('dash', from);
      this.projectile(c, {
        el: 'earth', from, dir, speed: 24, dmg: A.dmg * c.power, radius: 0.5, mesh: m, target: aim.target, homing: 2.5, gravity: 2, tags: { rock: true },
        animate: (mm, dt2, p) => { mm.rotation.x += spin.x * dt2; mm.rotation.y += spin.y * dt2; if (p.tags.molten && !p.tags.mset) { p.tags.mset = true; mm.material = self.mat.lava; } },
        trail: (pos, vel, dt2, p) => { if (p.tags.molten) self.fireTrail(pos, vel, 1); else if (Math.random() < 0.4) self.P.emit({ pos, count: 1, spread: 0.2, life: [0.3, 0.6], size: [0.3, 0.8], color: 0x8a7a62, alpha: [0.3, 0], sprite: 'smoke', drag: 2, exact: true }); },
        onHit: (where, tt, p) => { const molten = p.tags.molten; self.debris(where, molten ? 1.6 : 1.2, molten); self.dust(where, 0.9); if (molten) self.explosion(where, 1.2); self.audio.play('earthHit', where); self.shake(0.35, where); self.hitSphere(where, molten ? 3 : 1.8, A.dmg * c.power * (molten ? 1.8 : 1), molten ? 'fire' : 'earth', c, 7, { falloff: true }); },
      });
      return false;
    } });
  }
  _stone_wall(c, A, aim) { this.later(0.4, () => this._wall(c, aim, 'stone')); }
  _earth_pillar(c) {
    const self = this, g = this.game;
    const onTop = !aimFar(c), pos = c.pos.clone();
    if (!onTop) { const f = new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw)); pos.addScaledVector(f, 2.5); }
    const base = this.ground(pos.x, pos.z), H = 6;
    const geo = new THREE.CylinderGeometry(0.85, 1.05, H, 6, 4); geo.translate(0, -H / 2, 0);
    const pp = geo.attributes.position; for (let i = 0; i < pp.count; i++) { const n = Math.sin(pp.getY(i) * 3 + pp.getX(i) * 5) * 0.06; pp.setX(i, pp.getX(i) * (1 + n)); pp.setZ(i, pp.getZ(i) * (1 + n)); } geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: g.textures.get('rock').map, normalMap: g.textures.get('rock').normal, roughness: 0.9 })); m.castShadow = true; m.receiveShadow = true; m.position.set(pos.x, base, pos.z); g.scene.add(m);
    const col = g.collision.addDynamic({ type: 'c', x: pos.x, z: pos.z, r: 0.95, y0: base - 1, y1: base, tag: 'pillar', owner: c });
    this.decal(this.mat.crack, pos, 3.5, 14); this.dust(pos, 1.2); this.audio.play('earthRise', pos); this.shake(0.4, pos);
    if (Math.hypot(c.pos.x - pos.x, c.pos.z - pos.z) < 1.1) c.ride = col;
    let t = 0;
    this.add({ update(dt) {
      t += dt; const k = clamp(t / 0.35, 0, 1), e = 1 - Math.pow(1 - k, 2), sink = t > 10 ? clamp((t - 10) / 1.5, 0, 1) : 0;
      const top = base + e * H - sink * (H + 0.5); m.position.y = top; col.y1 = top;
      if (k < 1 && Math.random() < 0.6) self.P.emit({ pos, count: 2, radius: 1, spread: 0.2, vel: new THREE.Vector3(0, 2, 0), velSpread: 2, life: [0.5, 1], size: [0.1, 0.07], color: 0x6a5a48, alpha: [1, 0.8], sprite: 'chip', gravity: 12, bounce: true, exact: true });
      if (k >= 1 && c.ride === col) { c.ride = null; if (c.launch) c.launch(5); }
      if (t > 11.6) { g.scene.remove(m); g.collision.removeDynamic(col); return false; }
      return true;
    } });
    function aimFar() { return false; }
  }
  _stone_armor(c, A) { this._aura(c, A, 'earth'); }
  _quake(c, A) { this.later(0.45, () => this._ring(c, A, 'earth')); }
  _lava_burst(c, A, aim) {
    const self = this; this.later(0.45, () => {
      const p = aim.point.clone(); p.y = this.ground(p.x, p.z);
      const crack = this.decal(this.mat.crack, p, 6, 6); const glow = this.decal(new THREE.MeshBasicMaterial({ map: this.game.textures.get('crack'), color: new THREE.Color(3, 1, 0.2), transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, polygonOffset: true, polygonOffsetFactor: -5 }), p, 5.5, 5);
      const l = this.light(0xff5010, 20, p.clone().add(_up), 18); let t = 0, tick = 0;
      this.audio.play('earthRise', p); this.shake(0.5, p);
      const z = { el: 'earth', kind: 'storm', pos: p.clone().setY(p.y + 1), radius: 3, owner: c, tags: { fire: true, lava: true } }; this.zones.push(z);
      this.add({ update(dt) {
        t += dt; tick -= dt;
        self.P.emit({ pos: p, count: 6, radius: 0.6, spread: 0.3, vel: new THREE.Vector3(0, 9, 0), velSpread: 2.5, life: [0.6, 1.3], size: [0.35, 0.15], color: 0xffb050, color1: 0xa02000, intensity: 3, intensity1: 1, alpha: [1, 0.6], sprite: 'glow', add: true, gravity: 12, bounce: true, exact: true });
        self.P.emit({ pos: p, count: 2, spread: 1, vel: new THREE.Vector3(0, 2.5, 0), life: [1.5, 3], size: [1.5, 4], color: 0x2a2420, color1: 0x5a5450, alpha: [0.5, 0], sprite: 'smoke', drag: 1, gravity: -0.8, exact: true });
        if (l) l.intensity = 18 + Math.random() * 6;
        if (tick <= 0) { tick = 0.4; self.hitSphere(z.pos, 3.2, A.dmg * c.power * 0.3, 'fire', c, 2, { lift: 3 }); if (Math.random() < 0.6) self.debris(p.clone().add(_v.set(0, 0.5, 0)), 0.8, true); }
        if (t > 3.2) { self.freeLight(l); self.unzone(z); return false; }
        return true;
      } });
    });
  }
  // ================= AIR =================
  _air_blast(c, A, aim) {
    this.later(0.15, () => {
      const self = this, from = this._from(c).lerp(this._from(c, 'L'), 0.5), dir = this._dirTo(from, aim);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 8, 32), this._swirlMat(new THREE.Color(1, 1, 1), 0.6));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 24, 1, true), this._swirlMat(new THREE.Color(0.95, 0.97, 1), 0.35)); cone.rotation.x = -Math.PI / 2;
      const grp = new THREE.Group(); grp.add(ring); grp.add(cone);
      this.audio.play('airBlast', from);
      this.projectile(c, {
        el: 'air', from, dir, speed: 32, dmg: A.dmg * c.power, radius: 0.7, mesh: grp, life: 1.2, target: aim.target, homing: 2, tags: { air: true },
        animate: (m, dt, p) => { m.lookAt(_v.copy(p.pos).add(p.vel)); const k = 1 + p.t * 2.5; m.scale.setScalar(k); ring.rotation.z += dt * 10; ring.material.uniforms.uOpacity.value = 0.6 * (1 - p.t / 1.2); cone.material.uniforms.uOpacity.value = 0.35 * (1 - p.t / 1.2); self.game.vegetation.push(p.pos.x, p.pos.z, 2.5, 0.8); },
        trail: (pos, vel) => { self.P.emit({ pos, vel: vel.clone().multiplyScalar(0.3), count: 3, spread: 0.4, life: [0.2, 0.5], size: [0.08, 0.5], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', drag: 4, exact: true }); if (pos.y - self.ground(pos.x, pos.z) < 2) self.P.emit({ pos: _v.copy(pos).setY(self.ground(pos.x, pos.z) + 0.2), count: 2, spread: 0.6, vel: vel.clone().multiplyScalar(0.4).setY(1.5), life: [0.6, 1.2], size: [0.14, 0.1], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 8, drag: 1.5, gravity: 2, exact: true }); },
        onHit: (where, t) => { self.P.emit({ pos: where, count: 20, spread: 0.3, radial: 4, life: [0.4, 0.9], size: [0.15, 0.1], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 8, drag: 1.5, gravity: 2 }); self.P.emit({ pos: where, count: 8, spread: 0.3, radial: 3, life: [0.5, 1], size: [0.6, 2], color: 0xd8d4c8, alpha: [0.35, 0], sprite: 'dust', drag: 2 }); if (t) t.hit?.(A.dmg * c.power, 'air', dir.clone().setY(0).normalize(), A.knock, c); self.game.vegetation.push(where.x, where.z, 3, 1); },
      });
    });
  }
  _wind_dash(c) { this._dash(c, 7, 'air'); }
  _wind_shield(c, A) { this._aura(c, A, 'air'); }
  _cyclone(c, A, aim) {
    this.later(0.4, () => {
      const self = this, p = aim.point.clone(); p.y = this.ground(p.x, p.z);
      const geo = new THREE.CylinderGeometry(2.2, 0.35, 7, 40, 8, true); geo.translate(0, 3.5, 0);
      const mat = this._swirlMat(new THREE.Color(0.9, 0.92, 0.95), 0.55); mat.uniforms.uSpeed.value = 6;
      const m = new THREE.Mesh(geo, mat); const m2 = new THREE.Mesh(geo, this._swirlMat(new THREE.Color(0.75, 0.72, 0.65), 0.35)); m2.scale.set(0.7, 1, 0.7); m2.material.uniforms.uSpeed.value = 9;
      const grp = new THREE.Group(); grp.add(m); grp.add(m2); grp.position.copy(p); this.game.scene.add(grp);
      const f = aim.dir.clone().setY(0).normalize(); let t = 0, tick = 0;
      const z = { el: 'air', kind: 'storm', pos: p.clone().setY(p.y + 2), radius: 2.6, owner: c, tags: { air: true, cyclone: true } }; this.zones.push(z);
      this.audio.play('airBlast', p);
      this.add({ update(dt) {
        t += dt; tick -= dt; const k = Math.min(1, t * 2) * (t > 4 ? Math.max(0, 1 - (t - 4) * 2) : 1);
        p.addScaledVector(f, dt * 2); p.y = self.ground(p.x, p.z); grp.position.copy(p); grp.scale.set(k, k, k); grp.rotation.y += dt * 4; z.pos.copy(p).setY(p.y + 2);
        const fire = z.tags.fire, sand = z.tags.sand;
        self.P.emit({ pos: p.clone().setY(p.y + 0.3), count: 4, radius: 2, spread: 0.3, vel: new THREE.Vector3(0, 3, 0), life: [0.8, 1.6], size: [0.15, 0.1], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', swirl: 10, swirlC: p, rotV: 8, drag: 0.5, gravity: -1, exact: true });
        self.P.emit({ pos: p.clone().setY(p.y + 0.5), count: sand ? 8 : 2, radius: 1.5, spread: 0.5, vel: new THREE.Vector3(0, 2, 0), life: [0.8, 1.5], size: [1, 3], color: sand ? 0xc0a070 : 0xd0c8b8, alpha: [sand ? 0.6 : 0.3, 0], sprite: 'dust', swirl: 8, swirlC: p, drag: 1, exact: true });
        if (fire) { self.P.emit({ pos: p.clone().setY(p.y + rand(0, 6)), count: 8, radius: 1.2, spread: 0.3, vel: new THREE.Vector3(0, 3, 0), life: [0.3, 0.7], size: [1.4, 0.4], color: FIRE.core, color1: FIRE.red, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, swirl: 9, swirlC: p, exact: true }); m.material.uniforms.uColor.value.setRGB(1, 0.5, 0.2); }
        if (tick <= 0) {
          tick = 0.25;
          for (const tg of self.targets(c.team)) { const tp = tg.center || tg.pos; const d = Math.hypot(tp.x - p.x, tp.z - p.z); if (d < 7) { const pull = _v2.set(p.x - tp.x, 0, p.z - tp.z).normalize(); tg.hit?.(d < 2.5 ? A.dmg * c.power * (fire ? 3 : 1) : 0, fire ? 'fire' : 'air', pull, d < 2.5 ? 0 : 3, c, { lift: d < 2.5 ? 4 : 0, quiet: d >= 2.5 }); } }
        }
        self.game.vegetation.push(p.x, p.z, 4, 1);
        if (t > 4.6) { self.game.scene.remove(grp); self.unzone(z); return false; }
        return true;
      } });
    });
  }
  // ================= COMBINATIONS =================
  _combos() {
    const P = this.game.progress; if (!P) return;
    const Z = this.zones;
    for (let i = 0; i < Z.length; i++) for (let j = i + 1; j < Z.length; j++) {
      const a = Z[i], b = Z[j]; if (a.combined || b.combined) continue;
      if (a.pos.distanceTo(b.pos) > (a.radius || 0.5) + (b.radius || 0.5)) continue;
      const has = (z, tag) => z.tags?.[tag] || z.el === tag;
      const pair = (x, y) => (has(a, x) && has(b, y)) ? [a, b] : (has(b, x) && has(a, y)) ? [b, a] : null;
      let m;
      if ((m = pair('fire', 'air')) && P.comboUnlocked('firestorm')) {
        const [f, w] = m; if (w.tags.cyclone) { w.tags.fire = true; this._comboFx('firestorm', w.pos); f.alive = false; f.cleanup?.(); f.combined = true; }
        else if (w.kind === 'projectile' && f.kind === 'projectile') { this._spawnFirestorm(f.pos.clone(), w.owner); f.alive = false; w.alive = false; f.cleanup(); w.cleanup(); this._comboFx('firestorm', f.pos); }
        else continue;
        return;
      }
      if ((m = pair('rock', 'fire')) && P.comboUnlocked('magma')) { const [r] = m; if (!r.tags.molten) { r.tags.molten = true; this._comboFx('magma', r.pos); } continue; }
      if ((m = pair('water', 'fire')) && P.comboUnlocked('steam')) {
        const [w, f] = m; if (w.tags.steamed && f.tags.steamed) continue; w.tags.steamed = f.tags.steamed = true;
        const p = w.pos.clone().lerp(f.pos, 0.5); this._steam(p, w.owner || f.owner); this._comboFx('steam', p);
        if (w.kind === 'projectile') { w.alive = false; w.cleanup(); } if (f.kind === 'projectile') { f.alive = false; f.cleanup(); }
        return;
      }
      if ((m = pair('air', 'water')) && P.comboUnlocked('frost')) {
        const [w, wt] = m; if (w.kind !== 'projectile' || w.tags.frosted) continue; w.tags.frosted = true; this._frost(w.pos.clone(), w.vel.clone().normalize(), w.owner); this._comboFx('frost', w.pos); continue;
      }
      if ((m = pair('air', 'quakeZone')) && P.comboUnlocked('sandstorm')) { const [w] = m; if (w.tags.cyclone && !w.tags.sand) { w.tags.sand = true; this._comboFx('sandstorm', w.pos); } continue; }
      if ((m = pair('water', 'stone')) && P.comboUnlocked('mud')) { const [w, s] = m; if (w.tags.mudded) continue; w.tags.mudded = true; this._mud(s.pos.clone(), w.owner); this._comboFx('mud', s.pos); continue; }
    }
  }
  _comboFx(id, pos) {
    const C = COMBOS[id]; this.game.hud?.combo(C.he, C.en); this.game.progress?.comboUsed(id);
    this.P.emit({ pos, count: 30, spread: 0.3, radial: 4, life: [0.4, 0.8], size: [0.4, 0.1], color: 0xffffff, intensity: 3, alpha: [1, 0], sprite: 'crystal', add: true, drag: 2 });
  }
  _spawnFirestorm(pos, owner) {
    const fake = { pos: owner.pos, team: owner.team, power: owner.power || 1, aim: () => ({ dir: new THREE.Vector3(Math.sin(owner.yaw), 0, Math.cos(owner.yaw)), point: pos }) };
    this._cyclone(fake, ABILITIES.cyclone, fake.aim());
    setTimeout(() => { const z = this.zones.at(-1); if (z?.tags?.cyclone) z.tags.fire = true; }, 450);
  }
  _steam(p, owner) {
    this.audio.play('waterCast', p); const self = this; let t = 0, hit = false;
    this.add({ update(dt) {
      t += dt;
      self.P.emit({ pos: p, count: 10, spread: 1.2, radial: 3, vel: new THREE.Vector3(0, 1.5, 0), life: [1.5, 3], size: [1.5, 5], color: 0xffffff, color1: 0xdde4ea, alpha: [0.6, 0], sprite: 'smoke', drag: 1.2, gravity: -0.6, exact: true });
      if (!hit) { hit = true; self.hitSphere(p, 5, 20 * (owner?.power || 1), 'water', owner, 2, { stun: 2.5 }); }
      return t < 1;
    } });
  }
  _frost(p, dir, owner) {
    this.audio.play('ice', p);
    for (let i = 0; i < 6; i++) {
      const d = dir.clone().applyAxisAngle(_up, (i / 5 - 0.5) * 0.9).setY(rand(-0.05, 0.1)).normalize(), m = new THREE.Mesh(this.shardGeo, this.mat.ice); m.scale.setScalar(0.25);
      this.projectile(owner, { el: 'water', from: p.clone(), dir: d, speed: 28, dmg: 12 * (owner?.power || 1), radius: 0.3, mesh: m, life: 1.4, tags: { ice: true },
        animate: (mm, dt, pp) => { mm.quaternion.setFromUnitVectors(_up, pp.vel.clone().normalize()); },
        trail: (pos) => this.P.emit({ pos, count: 1, spread: 0.1, life: [0.3, 0.6], size: [0.15, 0.05], color: 0xe0f6ff, alpha: [0.9, 0], sprite: 'crystal', exact: true }),
        onHit: (where, t) => { this.P.emit({ pos: where, count: 14, spread: 0.2, velSpread: 3, life: [0.4, 0.8], size: [0.12, 0.04], color: 0xe0f6ff, alpha: [1, 0], sprite: 'crystal', gravity: 8, bounce: true }); if (t) t.hit?.(12 * (owner?.power || 1), 'water', d, 2, owner, { slow: 3 }); } });
    }
  }
  _mud(p, owner) {
    const self = this; let t = 0; const decal = this.decal(new THREE.MeshStandardMaterial({ color: 0x3a2a1a, roughness: 0.3, transparent: true, map: this.game.textures.get('scorch'), depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }), p, 7, 8);
    this.add({ update(dt) { t += dt; if (Math.random() < 0.3) for (const tg of self.targets(owner?.team)) { const tp = tg.center || tg.pos; if (Math.hypot(tp.x - p.x, tp.z - p.z) < 3.5) tg.hit?.(0, 'earth', _v.set(0, 0, 0), 0, owner, { slow: 1, quiet: true }); } return t < 7; } });
  }
  update(dt) {
    this.time += dt; this.U.uTime.value = this.time;
    for (let i = this.fx.length - 1; i >= 0; i--) { const e = this.fx[i]; let keep; try { keep = e.update(dt); } catch (err) { console.error(err); keep = false; } if (!keep) this.fx.splice(i, 1); }
    this._combos();
  }
}
