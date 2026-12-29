// The spell system: casting (energy, cooldowns, body pose, release timing), and every ability of the four elements as
// real effects in the world - transparent refracting water that wobbles and splashes, crystal ice that grows and melts,
// fire with light, smoke, sparks and scorch marks, rocks torn from the ground that fly with weight and shatter, wind
// you can see through swirling streaks, dust and leaves. Spells hit enemies and targets, push the grass, raise solid
// walls/pillars you can stand on, and combine with each other (firestorm, steam, molten meteor, frost gale...).
import * as THREE from 'three';
import { ABILITIES, COMBOS } from './defs.js';
import { clamp, rand, lerp } from '../core/util.js';
import { ELEMENT_COLORS } from '../world/village.js';
import { WaterJet, jetMaterial } from './waterjet.js';
import { GRAND, bladeGeo, steelMaps } from './grand.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _v3 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const FIRE = { core: 0xffd080, hot: 0xff8a2a, red: 0xc0300a };


// ice: white frost veins and cracks running through blue-white glass, with small trapped bubbles (one shared canvas)
let _iceTex = null;
function iceTex() {
  if (_iceTex) return _iceTex;
  const N = 256, cv = document.createElement('canvas'); cv.width = cv.height = N; const x = cv.getContext('2d');
  const gr = x.createLinearGradient(0, 0, N, N); gr.addColorStop(0, '#e8f6ff'); gr.addColorStop(0.5, '#cfe9fb'); gr.addColorStop(1, '#e2f3ff'); x.fillStyle = gr; x.fillRect(0, 0, N, N);
  let r = 7; const rnd = () => ((r = (r * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 26; i++) {   // cracks: wandering lines that split
    let px = rnd() * N, py = rnd() * N, a = rnd() * 6.28; x.strokeStyle = `rgba(255,255,255,${0.35 + rnd() * 0.5})`; x.lineWidth = 0.6 + rnd() * 1.3; x.beginPath(); x.moveTo(px, py);
    for (let k = 0; k < 14; k++) { a += (rnd() - 0.5) * 0.9; px += Math.cos(a) * 7; py += Math.sin(a) * 7; x.lineTo(px, py); } x.stroke();
  }
  for (let i = 0; i < 70; i++) { const bx = rnd() * N, by = rnd() * N, br = 0.6 + rnd() * 2.2; x.fillStyle = `rgba(255,255,255,${0.25 + rnd() * 0.4})`; x.beginPath(); x.arc(bx, by, br, 0, 6.28); x.fill(); }   // bubbles
  for (let i = 0; i < 900; i++) { x.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '150,195,230'},${rnd() * 0.12})`; x.fillRect(rnd() * N, rnd() * N, 2, 2); }   // frost grain
  _iceTex = new THREE.CanvasTexture(cv); _iceTex.wrapS = _iceTex.wrapT = THREE.RepeatWrapping; _iceTex.colorSpace = THREE.SRGBColorSpace; _iceTex.anisotropy = 4;
  return _iceTex;
}

export class Magic {
  constructor(game) {
    this.game = game; this.fx = []; this.zones = []; this.lights = [];
    const scene = game.scene;
    for (let i = 0; i < (matchMedia('(pointer: coarse)').matches ? 2 : 4); i++) { const l = new THREE.PointLight(0xff8030, 0, 16, 2); l.userData.busy = false; scene.add(l); this.lights.push(l); }
    const q = game.settings.quality, trans = q !== 'low' && !matchMedia('(pointer: coarse)').matches;   // see-through refraction draws the whole world a second time while any of it is in view: never on phones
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
        : new THREE.MeshPhysicalMaterial({ color: 0x4aa8e4, transparent: true, opacity: 0.7, roughness: 0.03, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.02, envMapIntensity: 1.8, sheen: 0.5, sheenColor: new THREE.Color(0xbfe8ff) })),
      waterShell: wobble(trans ? new THREE.MeshPhysicalMaterial({ color: 0xcfeeff, transmission: 1, roughness: 0.03, thickness: 0.15, ior: 1.33, transparent: true, opacity: 0.9, side: THREE.DoubleSide, clearcoat: 1, envMapIntensity: 1.6 })
        : new THREE.MeshStandardMaterial({ color: 0x8fd0ff, transparent: true, opacity: 0.35, roughness: 0.05, side: THREE.DoubleSide }), 0.05),
      ice: trans ? new THREE.MeshPhysicalMaterial({ color: 0xd8f2ff, transmission: 0.92, roughness: 0.12, thickness: 1.2, ior: 1.31, attenuationColor: new THREE.Color(0x5aa8e0), attenuationDistance: 2.5, clearcoat: 1, envMapIntensity: 1.4, flatShading: true, bumpMap: iceTex(), bumpScale: 0.6 })
        : new THREE.MeshPhysicalMaterial({ color: 0xc4e6ff, map: iceTex(), bumpMap: iceTex(), bumpScale: 0.9, transparent: true, opacity: 0.86, roughness: 0.06, metalness: 0.05, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.6, sheen: 0.4, sheenColor: new THREE.Color(0x9fd4ff), flatShading: true }),   // (no see-through on phones: frosted veins, trapped bubbles and a wet glaze instead)
      fireCore: new THREE.MeshBasicMaterial({ color: new THREE.Color(4, 2.2, 0.8) }),
      lava: new THREE.MeshStandardMaterial({ color: 0x2a1408, emissive: new THREE.Color(1, 0.35, 0.05), emissiveIntensity: 3, roughness: 0.8 }),
      bolt: new THREE.MeshBasicMaterial({ color: new THREE.Color(3, 3.5, 6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false }),
      swirl: this._swirlMat(),
      jet: jetMaterial(this.U),   // flowing water streams (see waterjet.js)
      metal: (() => { const T = steelMaps(); return new THREE.MeshStandardMaterial({ color: 0xe6e9ee, map: T.map, roughnessMap: T.rough, metalness: 1, roughness: 1, envMapIntensity: 1.7 }); })(),   // worked steel (see grand.js)
      metalDark: new THREE.MeshStandardMaterial({ color: 0x5a5e66, metalness: 0.95, roughness: 0.35 }),
      heal: new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 1.8, 2.2), transparent: true, opacity: 0.6, blending: THREE.AdditiveBlending, depthWrite: false }),
      crack: new THREE.MeshStandardMaterial({ map: game.textures.get('crack'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 }),
      scorch: new THREE.MeshBasicMaterial({ map: game.textures.get('scorch'), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4 }),
    };
    this.rockGeos = game.vegetation.rockGeos; this.rockMat = game.vegetation.rockMat;
    this.blockGeo = new THREE.BoxGeometry(1, 1, 1);
    this.shardGeo = (() => { const g = new THREE.OctahedronGeometry(0.5, 0); g.scale(0.55, 2.2, 0.5); g.translate(0, 0.9, 0); return g; })();
    this.sphere = new THREE.SphereGeometry(1, 32, 24);
    this.bladeGeo = bladeGeo();
    this.plateGeo = new THREE.BoxGeometry(0.5, 0.75, 0.05); this.grandSetup();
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
    // second press of a held ability releases it (no cost)
    if (id === 'bloodbend' && caster.grip) { this.releaseGrip(caster); return true; }
    if (id === 'flight' && caster.flying) { caster.land?.(true); if (caster.flying) caster.descending = true; this.audio.play('glide', caster.pos); return true; }   // high up: float gently down to land
    if ((caster.cds[id] || 0) > 0) return false;
    if (A.kind === 'passive') return false;
    if (caster.energy !== undefined && caster.energy < A.cost) { if (caster.isPlayer) { this.game.hud?.flash('energy'); this.audio.play('nope'); } return false; }
    if (caster.energy !== undefined) caster.energy -= A.cost;
    caster.cds[id] = A.cd;
    const aim = caster.aim();
    if (caster.char) { caster.char.pose = { kind: A.pose, k: 0, dur: A.dur || 0.5, aim: aim.dir.clone().setY(clamp(aim.dir.y, -0.3, 0.4)).normalize() }; }
    if (caster.isPlayer) { caster.faceAim?.(aim.dir); this.game.progress?.useAbility(A.el); }
    caster.fxK = 0.8 + 0.2 * (caster.isPlayer ? this.game.progress.rank(id) || 1 : 1) + (caster.avatarCast ? 0.7 : 0);   // higher ranks: bigger, brighter effects
    const fn = this['_' + id]; if (fn) fn.call(this, caster, A, aim);
    return true;
  }
  // after `delay` seconds run fn (spells release at the right moment of the pose)
  later(delay, fn) { this.fx.push({ t: 0, update(dt) { this.t += dt; if (this.t >= delay) { fn(); return false; } return true; } }); }
  add(e) { this.fx.push(e); return e; }
  jet(o) { return this.add(new WaterJet(this, o)); }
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
  // the water whip: not a ball - a real stream of water lashes out of the hand at the target and splashes over it
  _water_whip(c, A, aim) {
    // fast tapping: no more than two whips of one bender in the air at once - the oldest lets go (its water still falls)
    const mine = this.fx.filter((o) => o instanceof WaterJet && o.o.owner === c && o.t < o.o.dur); if (mine.length >= 2) mine[0].t = mine[0].o.dur;
    if (mine.length) this.audio.play('waterCast', c.pos); else this.gatherWater(c, 0.25);   // (the rising drops only when the hands are free)
    const big = c.bigWater ? 1 : 0; c.bigWater = false;   // the third press of the Power combo: the same whip, a size bigger and harder
    this.later(0.2, () => {
      const k = (c.fxK || 1) * (big ? 1.45 : 1), dmg = A.dmg * c.power * (big ? 1.7 : 1);
      this.audio.play('waterStream', this._from(c)); if (big) this.audio.play('splash', this._from(c), 0.6);
      this.jet({ owner: c, dur: big ? 0.6 : 0.48, rate: big ? 95 : 80, speed: 28, w0: 0.11 * k, w1: 0.32 * k, h0: 0.1 * k, h1: 0.27 * k, grow: 0.45, gravity: 3, spread: 0.4, life: 0.95, splashK: 0.5, mist: 3, froth: 1,
        src: () => { const a = c.aim ? c.aim() : aim, from = this._from(c); return { pos: from, dir: this._dirTo(from, a) }; },
        onTarget: (t, p) => { t.hit?.(dmg, 'water', p.v.clone().setY(0).normalize(), big ? 6 : 3.5, c); this.splash(p.p.clone(), big ? 1.3 : 0.8); } });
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
    const n = kind === 'ice' ? 9 : kind === 'metal' ? 6 : 7;
    for (let i = 0; i < n; i++) {
      const s = (i / (n - 1) - 0.5) * W, px = center.x + right.x * s, pz = center.z + right.z * s, py = this.ground(px, pz);
      let m;
      if (kind === 'ice') { m = new THREE.Mesh(this.shardGeo, this.mat.ice); m.scale.set(rand(1, 1.6), rand(0.8, 1.3), rand(1, 1.5)); m.rotation.set(rand(-0.25, 0.25), rand(0, 6.28), rand(-0.25, 0.25)); }
      else if (kind === 'metal') { m = new THREE.Mesh(this.blockGeo, i % 2 ? this.mat.metal : this.mat.metalDark); m.scale.set(W / (n - 1) + 0.05, 3.2, 0.22); m.rotation.set(0, yaw, 0); for (const ry of [-1.2, 0, 1.2]) for (const rx of [-0.3, 0.3]) { const rv = new THREE.Mesh(this.sphere, this.mat.metalDark); rv.scale.set(0.04 / m.scale.x * 10, 0.04 / 3.2 * 10, 0.4); rv.position.set(rx / m.scale.x * 1, ry / 3.2, 0.5); rv.scale.set(0.05 / m.scale.x, 0.05 / 3.2, 0.3); m.add(rv); } }
      else { m = new THREE.Mesh(this.rockGeos[i % 4], this.rockMat); m.scale.set(rand(0.9, 1.2), rand(1.3, 1.7), rand(0.7, 0.9)); m.rotation.set(rand(-0.1, 0.1), yaw + rand(-0.3, 0.3), rand(-0.1, 0.1)); }
      m.castShadow = true; m.receiveShadow = true; m.position.set(px, py - 3, pz); g.scene.add(m);
      parts.push({ m, y0: py - 3.5, y1: py + (kind === 'ice' ? -0.2 : kind === 'metal' ? 1.55 : 0.6), delay: Math.abs(s) / W * 0.25 + i * 0.02, s0: m.scale.clone() });
      this.decal(this.mat.crack, new THREE.Vector3(px, py, pz), 2.2, 14);
    }
    const col = g.collision.addDynamic({ type: 'b', x: center.x, z: center.z, hx: W / 2 + 0.2, hz: 0.55, yaw, y0: base - 1, y1: base - 1, tag: kind + 'Wall', owner: c, fresh: true });
    this.dust(center, 1.4, kind === 'ice' ? 0xe0f0ff : 0x8a7a62); if (kind === 'metal') this.P.emit({ pos: center.clone().setY(base + 0.3), count: 40, spread: 2.2, velSpread: 4, vel: new THREE.Vector3(0, 4, 0), life: [0.3, 0.8], size: [0.07, 0.02], color: 0xffe0a0, intensity: 4, alpha: [1, 0], sprite: 'spark', add: true, gravity: 9, bounce: true });
    this.audio.play(kind === 'ice' ? 'ice' : 'earthRise', center); this.shake(kind === 'ice' ? 0.15 : 0.35, center);
    const z = { el: kind === 'ice' ? 'water' : 'earth', kind: 'wall', pos: center.clone().setY(base + 1.2), radius: 2.6, owner: c, tags: { ice: kind === 'ice', stone: kind === 'stone', metal: kind === 'metal' } }; this.zones.push(z);
    let t = 0; const life = kind === 'ice' ? 12 : 16;
    this.add({ update(dt) {
      t += dt;
      for (const p of parts) { const k = clamp((t - p.delay) / 0.35, 0, 1), e = 1 - Math.pow(1 - k, 3); const sink = t > life ? clamp((t - life) / 1.2, 0, 1) : 0; p.m.position.y = lerp(p.y0, p.y1, e) - sink * 3; if (kind === 'ice' && sink > 0) p.m.scale.copy(p.s0).multiplyScalar(1 - sink * 0.6); }
      col.y1 = base + clamp(t / 0.45, 0, 1) * (kind === 'metal' ? 3.15 : 2.4) - (t > life ? clamp((t - life) / 1.2, 0, 1) * 3.4 : 0); if (t > 0.6) col.fresh = false;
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
      this.audio.play('tide', c.pos, 1.2);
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
    const self = this, big = !!c.bigShot; c.bigShot = false;
    // flame gathers in the hand first
    const hand = () => this._from(c);
    let t0 = 0; this.add({ update: (dt) => { t0 += dt; this.P.emit({ pos: hand(), count: 3, spread: 0.05, life: [0.15, 0.3], size: [0.35, 0.1], color: FIRE.core, color1: FIRE.hot, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -2, exact: true }); return t0 < 0.15; } });
    this.audio.play('fireCast', c.pos);
    this.later(0.17, () => {
      const from = hand(), dir = this._dirTo(from, aim), core = new THREE.Mesh(this.sphere, this.mat.fireCore); const cs = big ? 0.34 : 0.18; core.scale.setScalar(cs);
      const molten = { v: false };
      this.projectile(c, {
        el: 'fire', from, dir, speed: big ? 20 : 26, dmg: A.dmg * c.power * (big ? 2.4 : 1), radius: big ? 0.6 : 0.35, mesh: core, target: aim.target, homing: 3, lightColor: 0xff8030, lightI: big ? 22 : 10, tags: { fire: true, fireball: true, big },
        animate: (m) => m.scale.setScalar(cs + Math.random() * cs * 0.3),
        trail: (pos, vel, dt, p) => self.fireTrail(pos, vel, p.tags.big ? 2 : 1),
        onHit: (where, t, p) => { const k = (p.tags.big ? 1.8 : 1) * (c.fxK || 1); self.explosion(where, k); self.hitSphere(where, 2.6 * k, A.dmg * c.power * k, 'fire', c, 5, { falloff: true }); },
      });
    });
  }
  _dash(c, dist, el) {
    const self = this, f = c.moveDir?.() || new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw));
    c.dash = { dir: f.clone(), speed: dist / 0.25, t: 0.25, el };
    this.audio.play('dash', c.pos); if (el === 'fire') this.audio.play('fireCast', c.pos, 0.6); else if (el === 'air') this.audio.play('airPush', c.pos, 0.7);   // each element's dash sounds like it: fire roars, air gusts
    const hitSet = new Set(); let t = 0;
    this.add({ update(dt) {
      t += dt; const p = c.pos.clone().add(_v.set(0, 1, 0));
      if (el === 'fire') { self.fireTrail(p, f.clone().multiplyScalar(-4), 2); self.hitSphere(p, 1.5, 12 * c.power, 'fire', c, 3, { exclude: hitSet }); }
      else if (el === 'water') { self.P.emit({ pos: c.pos.clone().add(_v.set(0, 0.25, 0)), count: 10, spread: 0.35, vel: f.clone().multiplyScalar(-2).setY(2.5), velSpread: 1.5, life: [0.4, 0.8], size: [0.1, 0.04], color: 0xdff2ff, alpha: [0.9, 0], sprite: 'drop', gravity: 9, bounce: true, exact: true }); self.P.emit({ pos: c.pos, count: 2, spread: 0.4, life: [0.6, 1.1], size: [0.6, 1.5], color: 0xeaf6ff, alpha: [0.35, 0], sprite: 'smoke', drag: 2, exact: true }); }
      else if (el === 'earth') { if (Math.random() < 0.5) self.P.emit({ pos: c.pos.clone(), count: 2, spread: 0.3, vel: new THREE.Vector3(0, 3, 0), velSpread: 1.5, life: [0.5, 0.9], size: [0.1, 0.07], color: 0x6a5a48, alpha: [1, 0.8], sprite: 'chip', gravity: 12, bounce: true, exact: true }); self.dust(c.pos, 0.25); }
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
    c.shield = { el, k: el === 'metal' ? 0.75 : el === 'earth' ? 0.65 : el === 'air' ? 0.5 : 0.45, until: A.time };
    const l = el === 'fire' ? this.light(0xff7020, 6, c.pos, 10) : null;
    const rocks = el === 'earth' || el === 'metal' ? Array.from({ length: el === 'metal' ? 8 : 10 }, (_, i) => { const m = el === 'metal' ? new THREE.Mesh(this.plateGeo, i % 2 ? this.mat.metal : this.mat.metalDark) : new THREE.Mesh(this.rockGeos[i % 4], this.rockMat); if (el !== 'metal') m.scale.setScalar(rand(0.12, 0.22)); m.castShadow = true; this.game.scene.add(m); if (el !== 'metal') this.dust(c.pos, 0.3); return m; }) : null;
    const swirl = el === 'air' ? new THREE.Mesh(new THREE.CylinderGeometry(1.1, 1.4, 2.2, 32, 1, true), this._swirlMat(new THREE.Color(0.95, 0.97, 1), 0.45)) : null;
    if (swirl) { swirl.material.uniforms.uSpeed.value = 5; this.game.scene.add(swirl); }
    this.audio.play(el === 'fire' ? 'fireCast' : el === 'earth' ? 'earthRise' : el === 'metal' ? 'ice' : 'airBlast', c.pos);
    const z = { el: el === 'metal' ? 'earth' : el, kind: 'shield', pos: new THREE.Vector3(), radius: 1.5, owner: c, tags: { [el]: true } }; this.zones.push(z);
    this.add({ update(dt) {
      t += dt; tick -= dt; const p = z.pos.copy(c.pos).add(_v.set(0, 1, 0));
      if (el === 'fire') {
        self.P.emit({ pos: c.pos.clone().add(_v.set(0, 0.2, 0)), count: 4, radius: 0.8, spread: 0.2, vel: new THREE.Vector3(0, 2, 0), life: [0.3, 0.7], size: [0.5, 0.1], color: FIRE.core, color1: FIRE.red, intensity: 2.5, alpha: [0.9, 0], sprite: 'flame', add: true, swirl: 5, swirlC: c.pos, gravity: -2, exact: true });
        if (l) { l.position.copy(p); l.intensity = 6 + Math.random() * 2; }
        if (tick <= 0) { tick = 0.5; self.hitSphere(p, 2.6, 8 * c.power, 'fire', c, 2); }
      } else if (el === 'metal') {
        // plates circle the body edge-on like a turning shield wall, glinting
        rocks.forEach((m, i) => { const a = t * 1.2 + (i / rocks.length) * Math.PI * 2; m.position.set(c.pos.x + Math.cos(a) * 0.95, c.pos.y + 0.9 + (i % 2) * 0.55, c.pos.z + Math.sin(a) * 0.95); m.rotation.set(0, -a + Math.PI / 2, 0); });
        if (Math.random() < 0.15) self.P.emit({ pos: rocks[(Math.random() * rocks.length) | 0].position, count: 2, spread: 0.1, velSpread: 1.5, life: [0.2, 0.4], size: [0.06, 0.02], color: 0xdde8ff, intensity: 3, alpha: [1, 0], sprite: 'spark', add: true, exact: true });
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
      if (t > A.time) { self.freeLight(l); rocks?.forEach((m) => { self.game.scene.remove(m); }); if (rocks && el !== 'metal') self.debris(c.pos.clone().add(_v.set(0, 1, 0)), 1); if (el === 'metal') self.audio.play('ice', c.pos); if (swirl) self.game.scene.remove(swirl); self.unzone(z); return false; }
      return true;
    } });
  }
  _heat_shield(c, A) { this._aura(c, A, 'fire'); }
  _ring(c, A, el) {
    const self = this, hitSet = new Set(); let t = 0;
    const center = c.pos.clone(); const l = el === 'fire' ? this.light(0xff6a1f, 25, center.clone().add(_up), 25) : null;
    this.audio.play(el === 'fire' ? 'fireWave' : 'quake', center); this.shake(el === 'fire' ? 0.3 : 0.8, center);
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
    const big = !!c.bigShot; c.bigShot = false;
    const rock = new THREE.Mesh(this.rockGeos[(Math.random() * 4) | 0], this.rockMat); const s = 0.42 * (c.fxK || 1) * (big ? 1.9 : 1); rock.scale.setScalar(s); rock.position.copy(start).setY(start.y - 0.6); rock.castShadow = true; this.game.scene.add(rock);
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
        el: 'earth', from, dir, speed: 24, dmg: A.dmg * c.power * (big ? 2.4 : 1), radius: big ? 0.9 : 0.5, mesh: m, target: aim.target, homing: 2.5, gravity: 2, tags: { rock: true, big },
        animate: (mm, dt2, p) => { mm.rotation.x += spin.x * dt2; mm.rotation.y += spin.y * dt2; if (p.tags.molten && !p.tags.mset) { p.tags.mset = true; mm.material = self.mat.lava; } },
        trail: (pos, vel, dt2, p) => { if (p.tags.molten) self.fireTrail(pos, vel, 1); else if (Math.random() < 0.4) self.P.emit({ pos, count: 1, spread: 0.2, life: [0.3, 0.6], size: [0.3, 0.8], color: 0x8a7a62, alpha: [0.3, 0], sprite: 'smoke', drag: 2, exact: true }); },
        onHit: (where, tt, p) => { const molten = p.tags.molten; if (p.tags.big) { self.debris(where, 2.4); self.dust(where, 2); self.shake(0.7, where); self.hitSphere(where, 3.5, A.dmg * c.power, 'earth', c, 10, { falloff: true, lift: 5 }); } self.debris(where, molten ? 1.6 : 1.2, molten); self.dust(where, 0.9); if (molten) self.explosion(where, 1.2); self.audio.play('earthHit', where); self.shake(0.35, where); self.hitSphere(where, molten ? 3 : 1.8, A.dmg * c.power * (molten ? 1.8 : 1), molten ? 'fire' : 'earth', c, 7, { falloff: true }); },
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
    const heavy = !!c.airHeavy; c.airHeavy = false; const H = heavy ? 2.2 : 1;
    if (heavy) { c.char && (c.char.pose = { kind: 'orb', k: 0.3, dur: 0.6 }); this.audio.play('airJump', c.pos); }
    this.later(heavy ? 0.22 : 0.15, () => {
      const self = this, from = this._from(c).lerp(this._from(c, 'L'), 0.5), dir = this._dirTo(from, aim);
      if (heavy) { this.audio.play('airBlast', from); this.shake(0.35, from); this.P.emit({ pos: from, count: 30, spread: 0.1, radial: 4, life: [0.3, 0.6], size: [0.1, 0.8], color: 0xffffff, alpha: [0.7, 0], sprite: 'streak', drag: 3 }); this.P.emit({ pos: from, count: 2, life: [0.4, 0.5], size: [0.5, 4], color: 0xffffff, alpha: [0.6, 0], sprite: 'ring' }); }
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.35, 0.12, 8, 32), this._swirlMat(new THREE.Color(1, 1, 1), 0.6));
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.5, 1.6, 24, 1, true), this._swirlMat(new THREE.Color(0.95, 0.97, 1), 0.35)); cone.rotation.x = -Math.PI / 2;
      const grp = new THREE.Group(); grp.add(ring); grp.add(cone);
      this.audio.play('airBlast', from);
      this.projectile(c, {
        el: 'air', from, dir, speed: heavy ? 26 : 32, dmg: A.dmg * c.power * H, radius: 0.7 * (heavy ? 1.8 : 1), mesh: grp, life: heavy ? 1.5 : 1.2, target: aim.target, homing: 2, tags: { air: true },
        animate: (m, dt, p) => { m.lookAt(_v.copy(p.pos).add(p.vel)); const k = (1 + p.t * 2.5) * (heavy ? 2 : 1); m.scale.setScalar(k); ring.rotation.z += dt * 10; ring.material.uniforms.uOpacity.value = 0.6 * (1 - p.t / 1.2); cone.material.uniforms.uOpacity.value = 0.35 * (1 - p.t / 1.2); self.game.vegetation.push(p.pos.x, p.pos.z, 2.5, 0.8); },
        trail: (pos, vel) => { self.P.emit({ pos, vel: vel.clone().multiplyScalar(0.3), count: 3, spread: 0.4, life: [0.2, 0.5], size: [0.08, 0.5], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', drag: 4, exact: true }); if (pos.y - self.ground(pos.x, pos.z) < 2) self.P.emit({ pos: _v.copy(pos).setY(self.ground(pos.x, pos.z) + 0.2), count: 2, spread: 0.6, vel: vel.clone().multiplyScalar(0.4).setY(1.5), life: [0.6, 1.2], size: [0.14, 0.1], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 8, drag: 1.5, gravity: 2, exact: true }); },
        onHit: (where, t) => { self.P.emit({ pos: where, count: 20, spread: 0.3, radial: 4, life: [0.4, 0.9], size: [0.15, 0.1], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 8, drag: 1.5, gravity: 2 }); self.P.emit({ pos: where, count: 8, spread: 0.3, radial: 3, life: [0.5, 1], size: [0.6, 2], color: 0xd8d4c8, alpha: [0.35, 0], sprite: 'dust', drag: 2 }); if (t) t.hit?.(A.dmg * c.power * H, 'air', dir.clone().setY(0).normalize(), A.knock * (heavy ? 2 : 1), c, heavy ? { lift: 5 } : {}); if (heavy) { self.hitSphere(where, 3.5, A.dmg * c.power, 'air', c, 12, { falloff: true, lift: 4 }); self.P.emit({ pos: where, count: 40, spread: 0.3, radial: 7, life: [0.5, 1], size: [0.8, 2.6], color: 0xe0e4e8, alpha: [0.45, 0], sprite: 'swirl', drag: 3 }); self.shake(0.4, where); } self.game.vegetation.push(where.x, where.z, heavy ? 6 : 3, 1); },
      });
    });
  }
  // ---------- glider combat ----------
  // a ring of wind that bursts out from the caster (glider spin, spin leap, dive strike landing)
  windRing(c, R, dmg, knock, lift = 2) {
    const p = c.pos.clone(); p.y = Math.max(p.y, this.ground(p.x, p.z)) + 0.6;
    this.hitSphere(p, R, dmg, 'air', c, knock, { falloff: true, lift });
    const ring = new THREE.Mesh(new THREE.TorusGeometry(1, 0.16, 8, 48), this._swirlMat(new THREE.Color(1, 1, 1), 0.55)); ring.rotation.x = Math.PI / 2; ring.position.copy(p); this.game.scene.add(ring);
    let t = 0; const self = this;
    this.add({ update(dt) { t += dt; const e = t / 0.45; ring.scale.setScalar(0.4 + e * R); ring.material.uniforms.uOpacity.value = 0.55 * (1 - e); if (e >= 1) { self.game.scene.remove(ring); ring.geometry.dispose(); ring.material.dispose(); return false; } return true; } });
    this.P.emit({ pos: p, count: 40, spread: 0.3, radial: R * 2.2, life: [0.35, 0.7], size: [0.1, 0.9], color: 0xffffff, alpha: [0.55, 0], sprite: 'streak', drag: 3 });
    this.P.emit({ pos: p.clone().setY(p.y - 0.5), count: 18, spread: R * 0.4, radial: R, life: [0.6, 1.1], size: [0.6, 2.2], color: 0xd8d4c8, alpha: [0.3, 0], sprite: 'dust', drag: 2 });
    this.audio.play('airBlast', p); this.shake(0.3, p); this.game.vegetation.push(p.x, p.z, R * 1.6, 1);
  }
  // a sweep of the glider staff: hits everything in a wide arc in front
  gliderSlash(c, dir, side, dmg) {
    const f = dir.clone().setY(0).normalize(), o = c.pos.clone().add(_v.set(0, 1, 0));
    for (const t of this.targets(c.team)) {
      const tp = t.center || t.pos, d = _v2.copy(tp).sub(o); d.y = 0; const L = d.length();
      if (L > 3.1 + (t.radius || 0.5) || Math.abs(tp.y - o.y) > 2.2) continue;
      if (L > 0.6 && d.normalize().dot(f) < 0.15) continue;
      t.hit?.(dmg, 'air', L > 0.01 ? d.clone() : f.clone(), 8, c, { lift: 1.5 });
    }
    const r = new THREE.Vector3(f.z, 0, -f.x).multiplyScalar(side);
    for (let i = 0; i < 9; i++) { const a = (i / 8 - 0.5) * 2.2, q = o.clone().addScaledVector(f, Math.cos(a) * 2.2).addScaledVector(r, Math.sin(a) * 2.2); this.P.emit({ pos: q, vel: r.clone().multiplyScalar(-6), count: 2, spread: 0.15, life: [0.15, 0.3], size: [0.06, 0.6], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 4, exact: true }); }
    this.game.vegetation.push(o.x + f.x * 2, o.z + f.z * 2, 3, 0.7);
  }
  // a blade of wind fired from the glider's nose while gliding
  gliderBolt(c, aim, dmg) {
    const self = this, from = c.pos.clone().add(_v.set(0, 0.9, 0)).addScaledVector(aim.dir, 1.2), dir = this._dirTo(from, aim);
    const m = new THREE.Mesh(new THREE.TorusGeometry(0.5, 0.08, 6, 28, Math.PI), this._swirlMat(new THREE.Color(1, 1, 1), 0.7));
    this.audio.play('airBlast', from);
    this.projectile(c, { el: 'air', from, dir, speed: 46, dmg, radius: 0.9, mesh: m, life: 1, target: aim.target, homing: 3, tags: { air: true },
      animate: (mm, dt, p) => { mm.lookAt(_v.copy(p.pos).add(p.vel)); mm.rotateX(Math.PI / 2); mm.scale.setScalar(1 + p.t * 1.5); mm.material.uniforms.uOpacity.value = 0.7 * (1 - p.t); },
      trail: (pos, vel) => self.P.emit({ pos, vel: vel.clone().multiplyScalar(0.2), count: 2, spread: 0.3, life: [0.15, 0.35], size: [0.06, 0.5], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', drag: 4, exact: true }),
      onHit: (where, t) => { if (t) t.hit?.(dmg, 'air', dir.clone().setY(0).normalize(), 9, c, { lift: 2 }); self.P.emit({ pos: where, count: 16, spread: 0.3, radial: 4, life: [0.3, 0.6], size: [0.1, 0.7], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', drag: 3 }); },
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
  // ================= LIGHTNING (fire, special mode) =================
  // a living bolt: jagged main channel + forks, re-shaped every few frames while it lasts, HDR white-blue (blooms)
  bolt(a, b, { w = 0.05, forks = 3, life = 0.35, color = new THREE.Color(3, 3.6, 7), light = 70, dist = 32 } = {}) {
    const self = this, g = this.game, grp = new THREE.Group(); g.scene.add(grp);
    const mat = this.mat.bolt.clone(); mat.color.copy(color);
    const build = () => {
      for (const m of grp.children) m.geometry.dispose(); grp.clear();
      const main = this._jag(a, b, 16, 0.07); grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(main), 48, w, 5), mat));
      grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(main), 48, w * 3.2, 5), this._glowMat ||= new THREE.MeshBasicMaterial({ color: new THREE.Color(0.25, 0.35, 0.9), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false })));
      for (let i = 0; i < forks; i++) { const from = main[2 + ((Math.random() * (main.length - 4)) | 0)], dir = b.clone().sub(a).normalize().add(new THREE.Vector3(rand(-1, 1), rand(-0.6, 0.6), rand(-1, 1))).normalize(), to = from.clone().addScaledVector(dir, a.distanceTo(b) * rand(0.15, 0.35)); grp.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(this._jag(from, to, 7, 0.1)), 16, w * 0.5, 4), mat)); }
    };
    build();
    const l = this.light(0xb8c8ff, light, a.clone().lerp(b, 0.7), dist); if (l) l.decay = 1.5;
    this.game.flash = Math.max(this.game.flash, 0.22);
    let t = 0, re = 0;
    this.add({ update(dt) {
      t += dt; re -= dt; if (re < 0) { re = 0.045; build(); }
      const fl = Math.random() < 0.25 ? 0.25 : 1; mat.opacity = fl * Math.max(0, 1 - t / life); if (l) l.intensity = light * fl * Math.max(0, 1 - t / life);
      if (t > life) { for (const m of grp.children) m.geometry.dispose(); g.scene.remove(grp); self.freeLight(l); return false; }
      return true;
    } });
    return grp;
  }
  _jag(a, b, n, amp) { const pts = [], d = b.clone().sub(a), L = d.length(); for (let i = 0; i <= n; i++) { const p = a.clone().addScaledVector(d, i / n); if (i && i < n) p.add(new THREE.Vector3(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(L * amp * Math.sin((i / n) * Math.PI))); pts.push(p); } return pts; }
  sparks(pos, n = 20, color = 0xc8d8ff) { this.P.emit({ pos, count: n, spread: 0.15, velSpread: 5, life: [0.15, 0.5], size: [0.09, 0.02], color, intensity: 5, alpha: [1, 0], sprite: 'spark', add: true, gravity: 6, bounce: true }); }
  _handsCharge(c, dur, color = 0xa8c0ff) {   // electricity crawling over both hands while charging
    const self = this; let t = 0;
    this.add({ update(dt) { t += dt; for (const s of ['R', 'L']) { const h = self._from(c, s); if (Math.random() < 0.7) self.P.emit({ pos: h, count: 2, spread: 0.06, velSpread: 1.2, life: [0.06, 0.16], size: [0.12, 0.02], color, intensity: 5, alpha: [1, 0], sprite: 'spark', add: true, exact: true }); if (Math.random() < 0.18) self.bolt(h, h.clone().add(new THREE.Vector3(rand(-0.3, 0.3), rand(-0.3, 0.3), rand(-0.3, 0.3))), { w: 0.008, forks: 0, life: 0.06, light: 0 }); } return t < dur; } });
    this.audio.play('dash', c.pos);
  }
  _lightning(c, A, aim) {
    this._handsCharge(c, 0.28);
    this.later(0.28, () => {
      const from = this._from(c); let tgt = aim.target;
      if (!tgt) { let best = 26; for (const t of this.targets(c.team)) { if (t.isMonolith) continue; const tp = t.center || t.pos, d = tp.distanceTo(c.pos), dot = _v.copy(tp).sub(c.pos).normalize().dot(aim.dir); if (d < best && dot > 0.55) { best = d; tgt = t; } } }
      let a = from, hit = new Set(), chain = [];
      if (!tgt) { const end = aim.point.clone(); this.bolt(a, end, { w: 0.045 }); this.sparks(end); this.audio.play('lightning', end); return; }
      // jumps to up to two more enemies close to the one it struck
      for (let k = 0; k < 3 && tgt; k++) {
        chain.push(tgt); hit.add(tgt);
        const end = (tgt.center || tgt.pos).clone(); this.bolt(a, end, { w: (k ? 0.03 : 0.05) * (c.fxK || 1), forks: (k ? 1 : 3) + Math.round(((c.fxK || 1) - 1) * 10), light: (k ? 35 : 70) * (c.fxK || 1) }); this.sparks(end, 25);
        tgt.hit?.(A.dmg * c.power * (k ? 0.7 : 1), 'fire', _v.copy(end).sub(a).setY(0).normalize(), 3, c, { shock: true, lightning: true });
        a = end; let next = null, bd = 9; for (const t of this.targets(c.team)) { if (hit.has(t) || t.isMonolith) continue; const d = (t.center || t.pos).distanceTo(end); if (d < bd) { bd = d; next = t; } } tgt = next;
      }
      this.audio.play('lightning', a); this.shake(0.3, a);
      if (c.isPlayer) this.game.progress.trial('fire.special', chain.length);
    });
  }
  // a bolt from the sky at a point (thunderstrike, storm call)
  skyBolt(p, dmg, owner, big = 1) {
    const top = p.clone().add(new THREE.Vector3(rand(-6, 6), 45, rand(-6, 6)));
    this.bolt(top, p, { w: 0.09 * big, forks: 5, life: 0.45, light: 140 * big, dist: 55 });
    this.game.flash = Math.max(this.game.flash, 0.35 * big);
    this.sparks(p, 50); this.decal(this.mat.scorch, p, 3.5 * big, 16);
    this.P.emit({ pos: p, count: 30, spread: 0.4, radial: 6, life: [0.4, 0.9], size: [0.8, 2.5], color: 0xd8dcff, alpha: [0.5, 0], sprite: 'dust', drag: 2.5 });
    this.P.emit({ pos: p.clone().setY(p.y + 0.3), count: 20, spread: 0.1, radial: 9, life: [0.25, 0.4], size: [0.4, 0.1], color: 0xc8d8ff, intensity: 4, alpha: [1, 0], sprite: 'glow', add: true, drag: 4 });
    this.audio.play('lightning', p); this.audio.play('thunder'); this.shake(0.6 * big, p);
    this.game.vegetation.push(p.x, p.z, 4, 1);
    const n = this.hitSphere(p, 2.8 * big, dmg, 'fire', owner, 6, { falloff: true, shock: true, lift: 3 });
    if (owner?.isPlayer && n) this.game.progress.trial('fire.special', n);
  }
  _thunderstrike(c, A, aim) {
    this._handsCharge(c, 0.4);
    // the sky darkens a little over the target
    const p = (aim.target ? (aim.target.center || aim.target.pos).clone() : aim.point.clone()); p.y = this.ground(p.x, p.z);
    this.P.emit({ pos: p.clone().setY(p.y + 0.2), count: 16, radius: 1.5, spread: 0.1, life: [0.4, 0.6], size: [0.1, 0.02], color: 0xb8c8ff, intensity: 4, alpha: [1, 0], sprite: 'spark', add: true, vel: new THREE.Vector3(0, 2, 0), exact: true });
    this.later(0.42, () => this.skyBolt(p, A.dmg * c.power, c));
  }
  _storm_call(c, A, aim) {
    // cinematic: the caster rises a little in a crackling aura, the world dims, then bolts rain on every enemy around
    const self = this, g = this.game; let t = 0, n = 0;
    this._handsCharge(c, 1.2);
    if (c.isPlayer) { g.cam.shake = 0.3; c.vy = Math.max(c.vy || 0, 4); c.grounded = false; c.state = c.flying ? c.state : 'air'; }
    const l = this.light(0x9fb4ff, 12, c.pos.clone().add(_up), 14);
    this.audio.play('thunder');
    this.add({ update(dt) {
      t += dt; if (l) { l.position.copy(c.pos).add(_up); l.intensity = 10 + Math.random() * 10; }
      self.P.emit({ pos: c.pos.clone().add(_v.set(0, 1, 0)), count: 3, radius: 0.8, spread: 0.6, life: [0.08, 0.2], size: [0.14, 0.02], color: 0xb8c8ff, intensity: 5, alpha: [1, 0], sprite: 'spark', add: true, exact: true });
      if (c.isPlayer) g.sky.flash = Math.max(g.sky.flash, Math.random() < 0.05 ? 0.6 : 0);
      if (t > 0.8 && n < 7 && t > 0.8 + n * 0.28) {
        const foes = self.targets(c.team).filter((x) => !x.isMonolith && (x.center || x.pos).distanceTo(c.pos) < 22);
        const tg = foes[n % Math.max(1, foes.length)];
        const p = tg ? (tg.center || tg.pos).clone() : c.pos.clone().add(new THREE.Vector3(rand(-12, 12), 0, rand(-12, 12)));
        p.y = self.ground(p.x, p.z); self.skyBolt(p, A.dmg * c.power, c, 1.1); n++;
      }
      if (t > 3) { self.freeLight(l); return false; }
      return true;
    } });
  }
  // ================= HEALING (water, special mode) =================
  _healRibbon(from, to, dur = 0.5) {   // a glowing water ribbon that spirals from the hands to who is healed
    const self = this; let t = 0;
    this.add({ update(dt) { t += dt; const k = Math.min(1, t / dur); for (let i = 0; i < 4; i++) { const s = Math.max(0, k - i * 0.05), p = from.clone().lerp(to(), s); p.y += Math.sin(s * Math.PI) * 0.5; const a = s * 14 + i; p.x += Math.cos(a) * 0.15; p.z += Math.sin(a) * 0.15; self.P.emit({ pos: p, count: 1, life: [0.25, 0.5], size: [0.16, 0.05], color: 0x8ff0ff, intensity: 2.5, alpha: [0.9, 0], sprite: 'glow', add: true, exact: true }); if (i === 0) self.P.emit({ pos: p, count: 1, life: [0.3, 0.6], size: [0.06, 0.03], color: 0xdff8ff, alpha: [0.9, 0], sprite: 'drop', gravity: 2, exact: true }); } return t < dur + 0.1; } });
  }
  _mend(c, A) {
    const g = this.game, allies = [g.player, g.companion?.inParty ? g.companion : null].filter((x) => x && x.pos.distanceTo(c.pos) < 12);
    const tgt = allies.sort((a, b) => a.hp / a.maxHp - b.hp / b.maxHp)[0] || c;
    this.gatherWater(c, 0.3);
    this.later(0.3, () => {
      const from = this._from(c).lerp(this._from(c, 'L'), 0.5);
      this._healRibbon(from, () => (tgt.center || tgt.pos).clone(), tgt === c ? 0.25 : 0.45);
      this.later(tgt === c ? 0.25 : 0.45, () => { this._healFx(tgt); const before = tgt.hp; tgt.hp = Math.min(tgt.maxHp, tgt.hp + A.heal * c.power); if (c.isPlayer) this.game.progress.trial('water.special', Math.round(tgt.hp - before)); });
    });
  }
  _healFx(t) {
    const p = (t.center || t.pos).clone();
    this.P.emit({ pos: p.clone().setY(t.pos.y + 0.2), count: 26, radius: 0.6, spread: 0.1, vel: new THREE.Vector3(0, 1.6, 0), life: [0.6, 1.2], size: [0.14, 0.04], color: 0x8ff0e0, intensity: 2.2, alpha: [1, 0], sprite: 'glow', add: true, swirl: 5, swirlC: t.pos, exact: true });
    this.P.emit({ pos: p, count: 8, spread: 0.3, life: [0.5, 0.9], size: [0.3, 0.1], color: 0xcffcff, intensity: 2, alpha: [0.8, 0], sprite: 'crystal', add: true, vel: new THREE.Vector3(0, 1, 0), exact: true });
    this.audio.play('pickup');
  }
  _heal_zone(c, A) {
    const self = this, g = this.game, p = c.pos.clone(); p.y = this.ground(p.x, p.z);
    this.gatherWater(c, 0.6);
    const ring = new THREE.Mesh(new THREE.RingGeometry(4.2, 4.6, 64), this.mat.heal.clone()); ring.rotation.x = -Math.PI / 2; ring.position.copy(p).setY(p.y + 0.08); g.scene.add(ring);
    const pool = new THREE.Mesh(new THREE.CircleGeometry(4.2, 48), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.5, 0.7), transparent: true, opacity: 0.25, blending: THREE.AdditiveBlending, depthWrite: false })); pool.rotation.x = -Math.PI / 2; pool.position.copy(p).setY(p.y + 0.07); g.scene.add(pool);
    const l = this.light(0x6fe8ff, 0, p.clone().setY(p.y + 1.2), 12);
    let t = 0, tick = 0, total = 0;
    this.audio.play('shield', p);
    this.add({ update(dt) {
      t += dt; tick -= dt; const k = Math.min(1, t * 2) * (t > A.time ? Math.max(0, 1 - (t - A.time) * 2) : 1);
      ring.scale.setScalar(0.3 + 0.7 * k); pool.scale.setScalar(0.3 + 0.7 * k); ring.material.opacity = 0.6 * k * (0.8 + Math.sin(t * 4) * 0.2); pool.material.opacity = 0.25 * k; ring.rotation.z += dt * 0.3;
      if (l) l.intensity = 6 * k;
      self.P.emit({ pos: p.clone().setY(p.y + 0.1), count: 3, radius: rand(0.5, 4), spread: 0.1, vel: new THREE.Vector3(0, rand(0.8, 1.8), 0), life: [1, 1.8], size: [0.12, 0.03], color: 0x8ff0ff, intensity: 2, alpha: [k, 0], sprite: 'glow', add: true, exact: true });
      if (Math.random() < 0.3) self.P.emit({ pos: p.clone().setY(p.y + 0.15), count: 1, radius: rand(0.5, 4), life: [0.8, 1.4], size: [0.07, 0.04], color: 0xdff8ff, alpha: [0.9 * k, 0], sprite: 'drop', vel: new THREE.Vector3(0, 1.2, 0), gravity: 1, exact: true });
      if (tick <= 0 && t < A.time) { tick = 0.5; for (const a of [g.player, g.companion]) if (a && Math.hypot(a.pos.x - p.x, a.pos.z - p.z) < 4.4 && a.hp < a.maxHp) { const b = a.hp; a.hp = Math.min(a.maxHp, a.hp + A.heal * 0.5 * c.power); total += a.hp - b; if (Math.random() < 0.5) self._healFx(a); } }
      if (t > A.time + 0.6) { g.scene.remove(ring); g.scene.remove(pool); self.freeLight(l); if (c.isPlayer) g.progress.trial('water.special', Math.round(total)); return false; }
      return true;
    } });
  }
  // ================= WATER / ICE combat =================
  _ice_spear(c, A, aim) {
    const self = this, spear = new THREE.Mesh(this.shardGeo, this.mat.ice); spear.scale.set(0.25, 0.9, 0.25); const sk = c.fxK || 1;
    this.gatherWater(c, 0.35); this.game.scene.add(spear);
    // the spear grows above the right hand, crystal by crystal
    let t = 0;
    this.add({ update: (dt) => {
      t += dt; const h = this._from(c); spear.position.copy(h).add(_v.set(0, 0.25, 0)); spear.scale.set(0.25 * sk, 0.9 * sk * Math.min(1, t / 0.35), 0.25 * sk); spear.rotation.set(0, c.yaw, 0.2);
      if (Math.random() < 0.6) this.P.emit({ pos: spear.position, count: 1, spread: 0.2, life: [0.3, 0.5], size: [0.12, 0.03], color: 0xe0f6ff, alpha: [1, 0], sprite: 'crystal', exact: true });
      if (t < 0.42) return true;
      this.game.scene.remove(spear);
      const from = this._from(c), dir = this._dirTo(from, aim), m = new THREE.Mesh(this.shardGeo, this.mat.ice); m.scale.set(0.25, 0.9, 0.25);
      this.audio.play('ice', from);
      this.projectile(c, { el: 'water', from, dir, speed: 38, dmg: A.dmg * c.power, radius: 0.35, mesh: m, target: aim.target, homing: 4, tags: { ice: true, water: true },
        animate: (mm, dt2, p) => mm.quaternion.setFromUnitVectors(_up, p.vel.clone().normalize()),
        trail: (pos) => this.P.emit({ pos, count: 2, spread: 0.06, life: [0.3, 0.6], size: [0.14, 0.04], color: 0xe0f6ff, alpha: [0.9, 0], sprite: 'crystal', exact: true }),
        onHit: (where, tt) => { this.P.emit({ pos: where, count: 30, spread: 0.2, velSpread: 4, life: [0.5, 1], size: [0.16, 0.05], color: 0xe0f6ff, alpha: [1, 0], sprite: 'crystal', gravity: 9, bounce: true }); this.audio.play('ice', where); if (tt) { tt.hit?.(A.dmg * c.power, 'water', dir.clone().setY(0).normalize(), 4, c, { slow: 3 }); if (c.isPlayer) this.game.progress.trial('water.combat'); } },
      });
      return false;
    } });
  }
  _tide_step(c) { this._dash(c, 8, 'water'); this.audio.play('splash', c.pos, 0.5); }
  // ================= FIRE combat =================
  _fire_wall(c, A, aim) {
    this.audio.play('fireWave', c.pos);
    this.later(0.35, () => {
      const self = this, g = this.game, f = aim.dir.clone().setY(0).normalize(), yaw = Math.atan2(f.x, f.z), right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
      const center = c.pos.clone().addScaledVector(f, 4.5); center.y = this.ground(center.x, center.z);
      const l = this.light(0xff6a1f, 22, center.clone().setY(center.y + 1.5), 18);
      const z = { el: 'fire', kind: 'wall', pos: center.clone().setY(center.y + 1), radius: 3.2, owner: c, tags: { fire: true } }; this.zones.push(z);
      for (let k = -3; k <= 3; k++) this.decal(this.mat.scorch, center.clone().addScaledVector(right, k * 0.9), 1.6, A.time + 4);
      let t = 0, tick = 0;
      this.add({ update(dt) {
        t += dt; tick -= dt; const k = Math.min(1, t * 3) * (t > A.time ? Math.max(0, 1 - (t - A.time) * 2) : 1);
        for (let i = 0; i < 9; i++) { const p = center.clone().addScaledVector(right, (i / 8 - 0.5) * 6.5 + rand(-0.3, 0.3)); p.y = self.ground(p.x, p.z) + 0.1; self.P.emit({ pos: p, count: 1, spread: 0.15, vel: new THREE.Vector3(0, 3.5 * k, 0), velSpread: 0.6, life: [0.4, 0.8], size: [1.3 * k, 0.3], color: 0xffd080, color1: 0xc0300a, intensity: 3, intensity1: 0.8, alpha: [1, 0], sprite: 'flame', add: true, drag: 1, gravity: -2, exact: true }); }
        if (Math.random() < 0.5) self.P.emit({ pos: center.clone().addScaledVector(right, rand(-3, 3)).setY(center.y + 2.5), count: 1, spread: 0.3, vel: new THREE.Vector3(0, 1.5, 0), life: [1.5, 2.5], size: [1, 3], color: 0x2c2622, color1: 0x5a5450, alpha: [0.35, 0], sprite: 'smoke', drag: 1, gravity: -0.6, exact: true });
        if (l) l.intensity = 22 * k * (0.85 + Math.random() * 0.3);
        // burns whatever crosses it and eats enemy bolts
        if (tick <= 0) { tick = 0.35; for (const tg of self.targets(c.team)) { const tp = tg.center || tg.pos, dx = tp.x - center.x, dz = tp.z - center.z, along = dx * right.x + dz * right.z, across = dx * f.x + dz * f.z; if (Math.abs(along) < 3.4 && Math.abs(across) < 1.1) tg.hit?.(A.dmg * c.power, 'fire', f.clone().multiplyScalar(Math.sign(across) || 1), 3, c); } }
        for (const b of g.enemyProj) if (b.alive && Math.abs((b.pos.x - center.x) * f.x + (b.pos.z - center.z) * f.z) < 0.8 && Math.abs((b.pos.x - center.x) * right.x + (b.pos.z - center.z) * right.z) < 3.4 && b.pos.y < center.y + 3) { b.alive = false; g.scene.remove(b.mesh); }
        if (t > A.time + 0.6) { self.freeLight(l); self.unzone(z); return false; }
        return true;
      } });
    });
  }
  // ================= EARTH combat =================
  _rock_wave(c, A, aim) {
    this.later(0.3, () => {
      const self = this, g = this.game, f = aim.dir.clone().setY(0).normalize(), hitSet = new Set(); let d = 1.5, t = 0;
      this.audio.play('earthRise', c.pos); this.shake(0.3, c.pos);
      const spikes = [];
      this.add({ update(dt) {
        t += dt;
        while (d < 1.5 + t * 16 && d < 14) {
          const p = c.pos.clone().addScaledVector(f, d).add(new THREE.Vector3(rand(-0.4, 0.4), 0, rand(-0.4, 0.4))); p.y = self.ground(p.x, p.z);
          const m = new THREE.Mesh(self.shardGeo, self.rockMat); const sc = 0.9 + d * 0.04; m.scale.set(sc * 1.4, sc * 1.1, sc * 1.4); m.position.copy(p).setY(p.y - 2); m.rotation.set(rand(-0.3, 0.3) + f.z * 0.3, rand(0, 6), rand(-0.3, 0.3) - f.x * 0.3); m.castShadow = true; g.scene.add(m);
          spikes.push({ m, y0: p.y - 2, y1: p.y - 0.2, t: 0 }); self.dust(p, 0.5); self.decal(self.mat.crack, p, 1.6, 8);
          const n = self.hitSphere(p.clone().setY(p.y + 1), 1.4, A.dmg * c.power, 'earth', c, 3, { exclude: hitSet, lift: 6 }); if (n && c.isPlayer) g.progress.trial('earth.combat', n);
          d += 1.1;
        }
        for (const s of spikes) { s.t += dt; const k = s.t < 0.15 ? s.t / 0.15 : s.t > 1.6 ? Math.max(0, 1 - (s.t - 1.6) / 0.6) : 1; s.m.position.y = s.y0 + (s.y1 - s.y0) * k; }
        if (t > 3) { for (const s of spikes) g.scene.remove(s.m); return false; }
        return true;
      } });
    });
  }
  _earth_step(c) {
    const p = c.pos.clone(); this._dash(c, 7.5, 'earth'); this.audio.play('earthRise', p, 0.4);
    const slab = new THREE.Mesh(this.blockGeo, this.rockMat); slab.scale.set(1.1, 0.2, 1.5); slab.position.copy(p).setY(p.y - 0.05); slab.rotation.y = c.yaw; slab.castShadow = true; this.game.scene.add(slab);
    let t = 0; this.add({ update: (dt) => { t += dt; slab.position.lerp(c.pos.clone().setY(c.pos.y - 0.08), Math.min(1, dt * 20)); if (t > 0.3) slab.position.y -= dt * 2; if (t > 0.8) { this.game.scene.remove(slab); this.debris(slab.position.clone(), 0.6); return false; } return true; } });
  }
  // ================= METAL (earth, special mode) =================
  _metal_shards(c, A, aim) {
    const self = this, g = this.game; c.shards ||= [];
    if (c.shards.length) {   // launch the next blade at the target
      const s = c.shards.shift(); const from = s.m.position.clone(); g.scene.remove(s.m);
      const dir = aim.point.clone().sub(from).normalize(), m = new THREE.Mesh(this.bladeGeo, this.mat.metal);
      this.audio.play('dash', from);
      this.projectile(c, { el: 'earth', from, dir, speed: 42, dmg: A.dmg * c.power, radius: 0.3, mesh: m, target: aim.target, homing: 6, tags: { metal: true },
        animate: (mm, dt, p) => { mm.lookAt(_v.copy(p.pos).add(p.vel)); },
        trail: (pos) => { if (Math.random() < 0.5) this.P.emit({ pos, count: 1, life: [0.1, 0.25], size: [0.05, 0.6], color: 0xdde8ff, alpha: [0.6, 0], sprite: 'streak', exact: true }); },
        onHit: (where, tt) => { this.sparks(where, 30, 0xffe0a0); this.audio.play('hit', where); if (tt) tt.hit?.(A.dmg * c.power, 'earth', dir.clone().setY(0).normalize(), 2, c); else this._stickBlade(where, dir); },
      });
      return;
    }
    // no blades yet: rip six of them out of the ground (they rise glowing hot, then cool and orbit)
    c.cds.metal_shards = 0.8; this.audio.play('earthRise', c.pos, 0.5);
    for (let i = 0; i < 6; i++) this._addShard(c, c.pos.clone().add(new THREE.Vector3(rand(-1.5, 1.5), 0, rand(-1.5, 1.5))));
    if (!c._shardFx) {
      c._shardFx = true;
      this.add({ update(dt) {
        const t = performance.now() * 0.001, L = c.shards || [];
        L.forEach((s, i) => {
          s.t += dt; const a = t * 1.8 + (i / Math.max(1, L.length)) * Math.PI * 2, rad = 1.0;
          const want = c.pos.clone().add(_v.set(Math.cos(a) * rad, 1.35 + Math.sin(t * 2 + i) * 0.12, Math.sin(a) * rad));
          s.m.position.lerp(want, Math.min(1, dt * (s.t < 0.6 ? 4 : 10))); s.m.lookAt(_v.copy(s.m.position).add(_v2.set(Math.cos(a) * 0.55, 1, Math.sin(a) * 0.55))); s.m.rotateZ(Math.PI / 2 + Math.sin(s.t * 2.1 + a) * 0.5);   // a crown of blades, points up and out, turning in the light
          if (s.hot) { const h = 1 - Math.min(1, s.t / 1.1); s.hot.emissiveIntensity = 1.5 * h * h; if (h <= 0) { s.m.material = self.mat.metal; s.hot.dispose(); s.hot = null; } else if (Math.random() < 0.25 * h) self.P.emit({ pos: s.m.position, count: 1, velSpread: 1, life: [0.2, 0.4], size: [0.05, 0.02], color: 0xffb060, intensity: 4, alpha: [1, 0], sprite: 'spark', add: true, gravity: 6, exact: true }); }
        });
        if (L.length) { c._shardIdle = (c._shardIdle || 0) + dt; if (c._shardIdle > 20) { for (const s of L) { g.scene.remove(s.m); self.sparks(s.m.position, 5, 0xffe0a0); } c.shards = []; } } else c._shardIdle = 0;
        return true;
      } });
    }
  }
  _addShard(c, from) {
    c.shards ||= []; if (c.shards.length >= 10) return;
    const m = new THREE.Mesh(this.bladeGeo, this.mat.metal); m.position.copy(from); m.position.y = this.ground(from.x, from.z); m.castShadow = true; this.game.scene.add(m);
    // the ore is torn out of the ground glowing, and cools to steel on the way up
    const hot = this.mat.metal.clone(); hot.emissive.setRGB(1, 0.2, 0.02); hot.color.setRGB(0.35, 0.2, 0.16); hot.emissiveIntensity = 1.5; m.material = hot;
    c.shards.push({ m, t: 0, hot }); c._shardIdle = 0;
    this.sparks(m.position, 8, 0xffd090); this.decal(this.mat.crack, m.position.clone(), 1.1, 5); this._burstGround(m.position.clone(), 0.28);
  }
  // a blade that missed stays stuck in what it struck, then sinks away
  _stickBlade(at, dir) {
    const g = this.game, m = new THREE.Mesh(this.bladeGeo, this.mat.metal); m.position.copy(at).addScaledVector(dir, -0.22); m.lookAt(_v.copy(at).add(dir)); m.castShadow = true; g.scene.add(m);
    let t = 0; this.add({ update(dt) { t += dt; if (t < 0.3) m.rotation.z += Math.sin(t * 60) * 0.02; if (t > 4) m.position.y -= dt * 0.5; if (t > 5.2) { g.scene.remove(m); return false; } return true; } });
  }
  _metal_pull(c, A, aim) {
    const self = this, g = this.game, f = aim.dir.clone().setY(0).normalize();
    this.audio.play('ice', c.pos);
    this.later(0.25, () => {
      const hands = this._from(c).lerp(this._from(c, 'L'), 0.5);
      // enemies in front are dragged towards you and briefly stunned
      for (const tg of this.targets(c.team)) { if (tg.isMonolith) continue; const tp = tg.center || tg.pos, to = _v.copy(tp).sub(c.pos), d = to.length(); if (d < 16 && d > 1.5 && to.setY(0).normalize().dot(f) > 0.6) { tg.hit?.(A.dmg * c.power, 'earth', f.clone().multiplyScalar(-1), Math.min(10, d * 0.7), c, { stun: 1.2 }); this._arc(hands, tp.clone()); } }
      // metal scrap lying in the world flies to your hands and becomes blades
      let pulled = 0;
      for (const s of g.scraps || []) {
        if (s.taken) continue; const d = s.m.position.distanceTo(c.pos); if (d > 22) continue; const to = _v.copy(s.m.position).sub(c.pos).setY(0).normalize(); if (to.dot(f) < 0.3) continue;
        s.taken = true; pulled++; this._arc(hands, s.m.position.clone());
        let t = 0; const start = s.m.position.clone();
        this.add({ update: (dt) => { t += dt; const k = Math.min(1, t / 0.6); s.m.position.lerpVectors(start, self._from(c), k * k); s.m.position.y += Math.sin(k * Math.PI) * 2; s.m.rotation.x += dt * 12; s.m.rotation.y += dt * 9; if (k >= 1) { g.scene.remove(s.m); for (let i = 0; i < 2; i++) self._addShard(c, c.pos.clone()); self.sparks(self._from(c), 15, 0xffe0a0); return false; } return true; } });
      }
      if (pulled) { g.hud?.toast(`🧲 משכת ${pulled} גרוטאות מתכת — הן הפכו ללהבים`); if (c.isPlayer) g.progress.trial('earth.special', pulled); }
    });
  }
  _arc(a, b) { this.bolt(a, b, { w: 0.012, forks: 0, life: 0.3, color: new THREE.Color(1.6, 2.2, 3.5), light: 6, dist: 8 }); }
  _metal_shield(c, A) { this._aura(c, A, 'metal'); }
  _metal_forge(c, A, aim) { this.later(0.4, () => { this._wall(c, aim, 'metal'); this.audio.play('earthHit', c.pos); }); }
  // ================= AIR combat & flight =================
  _air_orb(c, A, aim) {
    const self = this; this.audio.play('airJump', c.pos);
    // air gathers between the cupped hands
    let t0 = 0; this.add({ update: () => { t0 += 1 / 60; const h = this._from(c).lerp(this._from(c, 'L'), 0.5); this.P.emit({ pos: h, count: 3, radius: 0.5, life: [0.15, 0.25], size: [0.05, 0.3], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', swirl: 20, swirlC: h, velFn: (V, k) => { V[k] *= 0; }, exact: true }); return t0 < 0.3; } });
    this.later(0.33, () => {
      const from = this._from(c).lerp(this._from(c, 'L'), 0.5), dir = this._dirTo(from, aim);
      const orb = new THREE.Mesh(new THREE.SphereGeometry(0.45, 24, 16), this._swirlMat(new THREE.Color(1, 1, 1), 0.7)); orb.material.uniforms.uSpeed.value = 9;
      this.projectile(c, { el: 'air', from, dir, speed: 22, dmg: A.dmg * c.power, radius: 0.5, mesh: orb, target: aim.target, homing: 2.5, tags: { air: true },
        animate: (m, dt) => { m.rotation.y += dt * 14; m.rotation.x += dt * 5; },
        trail: (pos) => self.P.emit({ pos, count: 2, spread: 0.3, life: [0.2, 0.4], size: [0.05, 0.4], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', exact: true }),
        onHit: (where) => {
          // bursts into a small vortex: pulls in for a moment, then blasts everything out
          self.audio.play('airBlast', where); let t = 0, done = false;
          self.add({ update(dt) {
            t += dt; self.P.emit({ pos: where, count: 6, radius: 2.5 * (1 - t), spread: 0.3, life: [0.3, 0.5], size: [0.1, 0.07], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', swirl: 14, swirlC: where, rotV: 8, exact: true });
            if (t < 0.4) for (const tg of self.targets(c.team)) { const tp = tg.center || tg.pos, d = tp.distanceTo(where); if (d < 5 && d > 0.6) tg.hit?.(0, 'air', where.clone().sub(tp).setY(0).normalize(), 0.8, c, { quiet: true }); }
            if (t > 0.4 && !done) { done = true; const n = self.hitSphere(where, 4, A.dmg * c.power, 'air', c, 11, { falloff: true, lift: 4 }); if (n && c.isPlayer) self.game.progress.trial('air.combat', n); self.P.emit({ pos: where, count: 30, spread: 0.3, radial: 6, life: [0.4, 0.8], size: [0.6, 2], color: 0xe0e4e8, alpha: [0.4, 0], sprite: 'swirl', drag: 3 }); self.game.vegetation.push(where.x, where.z, 5, 1); self.shake(0.25, where); }
            return t < 0.6;
          } });
        },
      });
    });
  }
  // ================= AIRBENDING: the four combat powers (one per power button) =================
  // a short-lived mesh that plays out over `dur` seconds and is then freed (geometry and material)
  _fxMesh(mesh, dur, step) {
    const self = this; this.game.scene.add(mesh); let t = 0;
    this.add({ update(dt) { t += dt; const e = Math.min(1, t / dur); step(e, dt, t); if (e >= 1) { self.game.scene.remove(mesh); mesh.traverse((m) => { if (m.isMesh) { m.geometry.dispose(); m.material.dispose(); } }); return false; } return true; } });
    return mesh;
  }
  _hands(c) { return this._from(c).lerp(this._from(c, 'L'), 0.5); }
  _flatAim(c, aim) { const f = aim.dir.clone(); f.y = clamp(f.y, -0.15, 0.25); if (f.lengthSq() < 1e-4) f.set(Math.sin(c.yaw), 0, Math.cos(c.yaw)); return f.normalize(); }
  // targets in front of `from` along `f`, within range and the half-angle (cos)
  // aim assist for the air powers: with nothing aimed at, the nearest foe in front (within range) becomes the target
  _assist(c, aim, range, cosA = Math.cos(0.75)) {
    if (aim?.target) return aim;
    const from = c.pos.clone().setY(c.pos.y + 1), hits = this._inCone(c, from, this._flatAim(c, aim), range, cosA);
    if (!hits.length) return aim; hits.sort((a, b) => a.L - b.L); const t = hits[0].t;
    return { ...aim, target: t, point: (t.center || t.pos).clone() };
  }
  _inCone(c, from, f, range, cosA) {
    const out = [];
    for (const t of this.targets(c.team)) { const tp = t.center || t.pos, d = _v.copy(tp).sub(from); if (Math.abs(d.y) > 3.2) continue; d.y = 0; const L = d.length(); if (L > range + (t.radius || 0.5)) continue;
      const ff = _v2.copy(f).setY(0).normalize(); if (L > 0.8 && d.normalize().dot(ff) < cosA) continue; out.push({ t, L, dir: L > 0.01 ? d.clone() : ff.clone() }); }
    return out;
  }
  // POWER 1 - the push: both palms thrust out and a hard current of air rolls forward, raising dust and leaves
  _air_push(c, A, aim) {
    this.later(0.14, () => {
      const self = this, from = this._hands(c), f = this._flatAim(c, aim), k = c.fxK || 1, R = 9.5;
      this.audio.play('airPush', from); this.shake(0.22, from);
      // the current itself: three soft funnels of moving air one after another, widening as they travel
      for (let i = 0; i < 3; i++) this.later(i * 0.05, () => {
        const m = new THREE.Mesh(new THREE.ConeGeometry(0.55, 2.4, 28, 1, true), this._swirlMat(new THREE.Color(0.96, 0.98, 1), 0.42 - i * 0.08)); m.material.uniforms.uSpeed.value = 9;
        const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, -1, 0), f); m.quaternion.copy(q);
        this._fxMesh(m, 0.5, (e) => { m.position.copy(from).addScaledVector(f, 0.8 + e * R * 0.95); const s = 0.7 + e * 2.6 * k; m.scale.set(s, 1 + e * 1.4, s); m.material.uniforms.uOpacity.value = (0.42 - i * 0.08) * (1 - e * e); });
      });
      // streaks running with the wind, dust lifted off the ground along the path, leaves torn loose
      this.P.emit({ pos: from, vel: f.clone().multiplyScalar(16), velSpread: 2.5, count: 26, spread: 0.35, life: [0.25, 0.5], size: [0.06, 0.7], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 2.5 });
      for (let d = 1.5; d < R; d += 1.6) { const p = from.clone().addScaledVector(f, d); p.y = this.ground(p.x, p.z) + 0.15; if (p.y < from.y - 3.5) continue;
        this.later(d / 22, () => { self.P.emit({ pos: p, vel: f.clone().multiplyScalar(5).setY(0.8), count: 3, spread: 0.6, life: [0.6, 1.1], size: [0.6, 1.8], color: 0xd6cfc0, alpha: [0.32, 0], sprite: 'dust', drag: 1.8, exact: true });
          self.P.emit({ pos: p.clone().setY(p.y + 0.3), vel: f.clone().multiplyScalar(7).setY(2), count: 2, spread: 0.5, life: [0.7, 1.3], size: [0.12, 0.09], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 9, drag: 1.2, gravity: 2, exact: true });
          self.game.vegetation.push(p.x, p.z, 2.5, 0.9); }); }
      // the blow: everything in the current is shoved back, the nearest hardest
      const hits = this._inCone(c, from, f, R, 0.8);
      for (const h of hits) { const fall = clamp(1 - h.L / (R + 3), 0.35, 1); this.later(h.L / 26, () => { h.t.hit?.(A.dmg * c.power * fall, 'air', h.dir.clone().lerp(f, 0.5).setY(0).normalize(), 13 * fall + 4, c, { lift: 1.6 }); self.P.emit({ pos: (h.t.center || h.t.pos).clone(), count: 14, spread: 0.3, radial: 3, life: [0.3, 0.6], size: [0.08, 0.6], color: 0xffffff, alpha: [0.55, 0], sprite: 'streak', drag: 3 }); }); }
      if (hits.length && c.isPlayer) this.game.progress.trial('air.combat', hits.length);
    });
  }
  // POWER 2 - the vortex: the hands circle and a low, wide whirl of wind spins up where you aim; it throws
  // whoever stands in it off balance and out to the sides (a whirl of wind, not a towering tornado)
  _air_vortex(c, A, aim) {
    this.later(0.42, () => {
      aim = this._assist(c, c.aim ? c.aim() : aim, 14);
      const self = this, p = aim.point.clone(), o = c.pos.clone(), dd = _v.copy(p).sub(o).setY(0), L = dd.length();
      if (L > 14) p.copy(o).addScaledVector(dd.normalize(), 14); else if (L < 3) p.copy(o).addScaledVector(this._flatAim(c, aim).setY(0).normalize(), 5);
      p.y = this.ground(p.x, p.z);
      const grp = new THREE.Group(); grp.position.copy(p);
      const g1 = new THREE.CylinderGeometry(3.1, 1.5, 2.4, 40, 4, true); g1.translate(0, 1.2, 0);
      const m1 = new THREE.Mesh(g1, this._swirlMat(new THREE.Color(0.93, 0.95, 0.98), 0.5)); m1.material.uniforms.uSpeed.value = 7;
      const g2 = new THREE.CylinderGeometry(2.2, 1.0, 1.8, 36, 3, true); g2.translate(0, 0.9, 0);
      const m2 = new THREE.Mesh(g2, this._swirlMat(new THREE.Color(0.82, 0.79, 0.72), 0.32)); m2.material.uniforms.uSpeed.value = 10;
      const ring = new THREE.Mesh(new THREE.TorusGeometry(3.2, 0.14, 6, 48), this._swirlMat(new THREE.Color(1, 1, 1), 0.4)); ring.rotation.x = Math.PI / 2; ring.position.y = 0.15;
      grp.add(m1, m2, ring);
      const z = { el: 'air', kind: 'storm', pos: p.clone().setY(p.y + 1.2), radius: 3, owner: c, tags: { air: true } }; this.zones.push(z);
      this.audio.play('airVortex', p);
      let tick = 0; const DUR = 3.6, R = 3.6;
      this._fxMesh(grp, DUR, (e, dt, t) => {
        const k = Math.min(1, t * 2.5) * (t > DUR - 0.5 ? Math.max(0, (DUR - t) / 0.5) : 1);
        grp.scale.set(k, 0.4 + 0.6 * k, k); m1.rotation.y += dt * 5; m2.rotation.y -= dt * 7; ring.rotation.z += dt * 3;
        self.P.emit({ pos: p.clone().setY(p.y + 0.4), count: 2, radius: 2.6, spread: 0.3, vel: new THREE.Vector3(0, 1.4, 0), life: [0.8, 1.4], size: [0.12, 0.09], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', swirl: 9, swirlC: p, rotV: 8, drag: 0.6, gravity: -0.4, exact: true });
        if (Math.random() < 0.6) self.P.emit({ pos: p.clone().setY(p.y + 0.3), count: 2, radius: 2.4, spread: 0.4, vel: new THREE.Vector3(0, 0.8, 0), life: [0.8, 1.4], size: [0.8, 2.2], color: 0xd2cabb, alpha: [0.3, 0], sprite: 'dust', swirl: 7, swirlC: p, drag: 1, exact: true });
        tick -= dt;
        if (tick <= 0 && k > 0.4) { tick = 0.3;
          for (const tg of self.targets(c.team)) { const tp = tg.center || tg.pos, rx = tp.x - p.x, rz = tp.z - p.z, d = Math.hypot(rx, rz); if (d > R + (tg.radius || 0.5)) continue;
            // round and out: the whirl carries them sideways and flings them off its edge, staggering
            const out = _v2.set(rx, 0, rz); if (d < 0.2) out.set(1, 0, 0); out.normalize(); const tan = new THREE.Vector3(-out.z, 0, out.x), dir = tan.multiplyScalar(0.8).add(out).normalize();
            tg.hit?.(A.dmg * c.power, 'air', dir, 6.5, c, { lift: 1.1, stun: 0.6, quiet: d > R * 0.8 }); }
          self.game.vegetation.push(p.x, p.z, 4.5, 0.8); }
        z.pos.copy(p).setY(p.y + 1.2);
        if (e >= 1) self.unzone(z);
      });
    });
  }
  // POWER 3 - wind blades: three quick, thin crescents of compressed air, flicked from alternating hands
  _wind_blades(c, A, aim) {
    const self = this, f0 = this._flatAim(c, aim), side = new THREE.Vector3(f0.z, 0, -f0.x);
    [0, 1, 2].forEach((i) => this.later(0.1 + i * 0.13, () => {
      if (c.char) c.char.pose = { kind: i === 1 ? 'push' : 'throw', k: 0.25, dur: 0.3, aim: f0.clone() };
      const hand = this._from(c, i % 2 ? 'L' : 'R'), aimNow = this._assist(c, c.aim ? c.aim() : aim, 30), spread = (i - 1) * 0.07;
      const dir = this._dirTo(hand, aimNow).addScaledVector(side, spread).normalize();
      const m = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.045, 5, 30, Math.PI * 0.85), this._swirlMat(new THREE.Color(1, 1, 1), 0.85)); m.material.uniforms.uSpeed.value = 14; m.scale.set(1, 1, 0.25);
      const roll = (i - 1) * 0.5;
      this.audio.play('airBlade', hand, 0.9 + i * 0.12);
      this.projectile(c, { el: 'air', from: hand, dir, speed: 44, dmg: A.dmg * c.power, radius: 0.55, mesh: m, life: 0.9, target: aimNow.target, homing: 3.5, tags: { air: true },
        animate: (mm, dt, p) => { mm.lookAt(_v.copy(p.pos).add(p.vel)); mm.rotateX(Math.PI / 2); mm.rotateY(roll); mm.scale.set(1 + p.t * 0.8, 1 + p.t * 0.8, 0.25); mm.material.uniforms.uOpacity.value = 0.85 * (1 - p.t / 0.9); },
        trail: (pos, vel) => { self.P.emit({ pos, vel: vel.clone().multiplyScalar(0.12), count: 2, spread: 0.12, life: [0.12, 0.28], size: [0.04, 0.45], color: 0xffffff, alpha: [0.45, 0], sprite: 'streak', drag: 5, exact: true });
          if (pos.y - self.ground(pos.x, pos.z) < 1.6 && Math.random() < 0.5) self.P.emit({ pos: _v.copy(pos).setY(self.ground(pos.x, pos.z) + 0.1), count: 1, spread: 0.3, life: [0.5, 0.9], size: [0.4, 1.1], color: 0xd6cfc0, alpha: [0.25, 0], sprite: 'dust', drag: 2, exact: true }); },
        onHit: (where, t) => { if (t) t.hit?.(A.dmg * c.power, 'air', dir.clone().setY(0).normalize(), 5, c, { lift: 0.6 });
          self.P.emit({ pos: where, count: 14, spread: 0.2, radial: 4, life: [0.2, 0.45], size: [0.05, 0.5], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 4 });
          self.P.emit({ pos: where, count: 6, spread: 0.3, radial: 2.5, life: [0.6, 1], size: [0.12, 0.09], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 10, drag: 1.4, gravity: 2 }); },
      });
    }));
  }
  // POWER 4 - the great wave: the air is drawn in around the body, the arms gather it, then it is released in a
  // wide, heavy wall of wind that sweeps everything in front away to the front and the sides
  _air_wave(c, A, aim) {
    const self = this, GATHER = 0.8;
    this.audio.play('airGather', c.pos);
    // gathering: streaks and dust are pulled in from all around toward the hands, the ground stirs
    let gt = 0; this.add({ update(dt) { gt += dt; const h = self._hands(c);
      for (let i = 0; i < 3; i++) { const a = rand(0, Math.PI * 2), r = rand(2.2, 3.6), at = h.clone().add(_v.set(Math.cos(a) * r, rand(-1, 1), Math.sin(a) * r));
        self.P.emit({ pos: at, vel: h.clone().sub(at).multiplyScalar(2.6), count: 1, life: [0.3, 0.42], size: [0.05, 0.5], color: 0xffffff, alpha: [0, 0.6], sprite: 'streak', exact: true }); }
      if (Math.random() < 0.5) self.P.emit({ pos: c.pos.clone().setY(self.ground(c.pos.x, c.pos.z) + 0.2), count: 2, radius: 2.4, spread: 0.2, vel: new THREE.Vector3(0, 0.6, 0), life: [0.6, 1], size: [0.6, 1.8], color: 0xd6cfc0, alpha: [0.25, 0], sprite: 'dust', swirl: -6, swirlC: c.pos.clone(), drag: 1.2, exact: true });
      return gt < GATHER; } });
    this.later(GATHER, () => {
      const a2 = c.aim ? c.aim() : aim; if (c.char) c.char.pose = { kind: 'push', k: 0, dur: 0.55, aim: this._flatAim(c, a2) };
      const f = this._flatAim(c, a2).setY(0).normalize(), from = c.pos.clone().setY(c.pos.y + 1.0), R = 15, k = c.fxK || 1;
      this.audio.play('airWave', from); this.shake(0.6, from); this.game.flash = Math.max(this.game.flash || 0, 0.12);
      // the wall of wind: a wide arc that rolls forward and grows, with a second, lower arc of dust at its foot
      const yaw = Math.atan2(f.x, f.z);
      const mk = (op, col, h) => { const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.42, 8, 56, Math.PI * 0.8), this._swirlMat(col, op)); m.material.uniforms.uSpeed.value = 8; m.rotation.set(Math.PI / 2, 0, Math.PI * 0.1); m.scale.z = h; return m; };   // the arc lies flat, its middle pointing along local +z
      const wall = mk(0.55, new THREE.Color(0.96, 0.98, 1), 2.4), foot = mk(0.35, new THREE.Color(0.84, 0.8, 0.72), 1.2);
      const grp = new THREE.Group(); grp.add(wall, foot); grp.position.copy(from);
      grp.rotation.y = yaw; foot.position.y = -0.7;   // the group turns the arc to face the aim (an arc of 144 degrees)
      this._fxMesh(grp, 0.75, (e) => { const r = 1 + e * R; wall.scale.set(r, r, 2.6 * (1 - 0.3 * e) * k); foot.scale.set(r * 0.98, r * 0.98, 1.3); wall.material.uniforms.uOpacity.value = 0.55 * (1 - e * e); foot.material.uniforms.uOpacity.value = 0.35 * (1 - e);
        grp.position.y = self.ground(from.x + f.x * r, from.z + f.z * r) + 1.0; });
      // dust and leaves thrown up along the whole front as it passes
      for (let d = 1.5; d < R; d += 1.5) for (let s = -1; s <= 1; s += 0.5) { const ang = s * 1.1, dir = new THREE.Vector3(Math.sin(yaw + ang), 0, Math.cos(yaw + ang)), p = from.clone().addScaledVector(dir, d); p.y = this.ground(p.x, p.z) + 0.2;
        this.later(d / R * 0.75, () => { self.P.emit({ pos: p, vel: dir.clone().multiplyScalar(7).setY(1.2), count: 2, spread: 0.6, life: [0.7, 1.3], size: [0.8, 2.4], color: 0xd6cfc0, alpha: [0.32, 0], sprite: 'dust', drag: 1.6, exact: true });
          if (Math.random() < 0.6) self.P.emit({ pos: p.clone().setY(p.y + 0.4), vel: dir.clone().multiplyScalar(9).setY(3), count: 2, spread: 0.5, life: [0.8, 1.4], size: [0.12, 0.09], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 10, drag: 1, gravity: 2.5, exact: true });
          self.game.vegetation.push(p.x, p.z, 3, 1); }); }
      this.P.emit({ pos: from, count: 40, spread: 0.3, radial: 9, life: [0.3, 0.6], size: [0.08, 1], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 2 });
      // everything in front (a wide 130 degree arc) is swept away along the wave - forward and out to the sides
      const hits = this._inCone(c, from, f, R, Math.cos(1.15));
      for (const h of hits) { const fall = clamp(1 - h.L / (R + 4), 0.4, 1); this.later(h.L / R * 0.75, () => { h.t.hit?.(A.dmg * c.power * fall, 'air', h.dir.clone().setY(0).normalize(), 17 * fall + 4, c, { lift: 2.6 }); }); }
      if (hits.length && c.isPlayer) this.game.progress.trial('air.combat', hits.length);
    });
  }
  // the great wave, held: a steady stream of wind poured from both palms for `dur` seconds - one wall of wind after
  // another rolls out in front, so it reads as one continuous flow; everything in front is pushed back the whole time
  airWaveStream(c, dur = 3) {
    const self = this, A = ABILITIES.air_wave, R = 13, k = c.fxK || 1;
    this.audio.play('airWave', c.pos); this.shake(0.35, c.pos);
    let t = 0, spawn = 0, tick = 0, snd = 1;
    const arcMat = (op, col) => { const m = this._swirlMat(col, op); m.uniforms.uSpeed.value = 9; return m; };
    this.add({ update(dt) {
      t += dt; spawn -= dt; tick -= dt; snd -= dt;
      const a = c.aim ? c.aim() : null, f = a ? self._flatAim(c, a).setY(0).normalize() : new THREE.Vector3(Math.sin(c.yaw), 0, Math.cos(c.yaw));
      const from = c.pos.clone().setY(c.pos.y + 1.0), yaw = Math.atan2(f.x, f.z);
      if (c.char) c.char.pose = { kind: 'push', k: 0.6, dur: 0.3, aim: f.clone() };
      if (c.isPlayer) { c.stanceT = Math.max(c.stanceT || 0, 1); c.yaw = yaw; }
      // a new wall of wind every tenth of a second: overlapping, they read as one flow
      if (spawn <= 0 && t < dur) { spawn = 0.1;
        const m = new THREE.Mesh(new THREE.TorusGeometry(1, 0.38, 6, 32, Math.PI * 0.7), arcMat(0.42, new THREE.Color(0.96, 0.98, 1))); m.rotation.set(Math.PI / 2, 0, Math.PI * 0.15);
        const grp = new THREE.Group(); grp.add(m); grp.position.copy(from); grp.rotation.y = yaw; const o = from.clone(), dir = f.clone();
        self._fxMesh(grp, 0.55, (e) => { const r = 0.8 + e * R; m.scale.set(r, r, 2 * k); m.material.uniforms.uOpacity.value = 0.42 * (1 - e) * Math.min(1, e * 6);
          grp.position.set(o.x + dir.x * e * 2, self.ground(o.x + dir.x * r, o.z + dir.z * r) + 1.0, o.z + dir.z * e * 2); });
        self.P.emit({ pos: from.clone().addScaledVector(f, 0.8), vel: f.clone().multiplyScalar(22), count: 4, spread: 0.7, life: [0.35, 0.6], size: [0.06, 0.9], color: 0xffffff, alpha: [0.55, 0], sprite: 'streak', drag: 1.5, exact: true });
        const gp = from.clone().addScaledVector(f, 4 + Math.random() * 6); gp.y = self.ground(gp.x, gp.z) + 0.2;
        self.P.emit({ pos: gp, vel: f.clone().multiplyScalar(8).setY(1.5), count: 2, spread: 1, life: [0.7, 1.2], size: [0.8, 2.2], color: 0xd6cfc0, alpha: [0.3, 0], sprite: 'dust', drag: 1.2, exact: true });
        self.game.vegetation.push(gp.x, gp.z, 4, 1); }
      if (snd <= 0 && t < dur) { snd = 0.9; self.audio.play('airPush', c.pos); }
      // the push: everything in the stream is driven back, again and again
      if (tick <= 0 && t < dur) { tick = 0.25;
        const hits = self._inCone(c, from, f, R, Math.cos(0.7));
        for (const h of hits) { const fall = clamp(1 - h.L / (R + 4), 0.4, 1); h.t.hit?.(A.dmg * 0.18 * c.power * fall, 'air', f.clone().lerp(h.dir.clone().setY(0).normalize(), 0.3).normalize(), 7 * fall + 2, c, { lift: 0.5, quiet: true }); }
        if (hits.length && c.isPlayer) self.game.progress.trial('air.combat', hits.length); }
      if (t >= dur + 0.6) return false;
      return true; } });
  }
  _flight(c) {
    if (!c.takeOff) return;
    c.takeOff(); this.audio.play('airJump', c.pos); this.audio.play('glide', c.pos);
    this.P.emit({ pos: c.pos.clone(), count: 40, radius: 0.6, spread: 0.1, radial: 5, vel: new THREE.Vector3(0, -0.5, 0), life: [0.4, 0.8], size: [0.1, 0.9], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 3 });
    this.P.emit({ pos: c.pos.clone(), count: 14, radius: 0.5, radial: 3, life: [0.6, 1.2], size: [0.8, 2.4], color: 0xd8d4c8, alpha: [0.35, 0], sprite: 'dust', drag: 2 });
    this.game.vegetation.push(c.pos.x, c.pos.z, 5, 1);
  }
  flightFx(c, boost, dt) {   // wind wrapping around the flyer, streaks along the motion, a ring when boosting
    const v = _v2.set(c.vel.x, c.vy, c.vel.z), sp = v.length(), body = c.pos.clone().add(_v.set(0, 1.1, 0));
    if (Math.random() < 0.5 + sp * 0.03) this.P.emit({ pos: body, count: 1 + (sp > 12 ? 2 : 0), radius: 0.7, spread: 0.5, vel: v.clone().multiplyScalar(-0.4), life: [0.2, 0.45], size: [0.04, 0.5 + sp * 0.04], color: 0xffffff, alpha: [0.45, 0], sprite: 'streak', swirl: sp < 4 ? 6 : 0, swirlC: c.pos, exact: true });
    if (sp < 4 && Math.random() < 0.3) this.P.emit({ pos: c.pos.clone().add(_v.set(0, 0.2, 0)), count: 1, radius: 0.6, life: [0.5, 0.9], size: [0.4, 1.2], color: 0xe8ecf0, alpha: [0.2, 0], sprite: 'swirl', vel: new THREE.Vector3(0, -0.6, 0), exact: true });
    const gh = c.pos.y - this.game.terrain.heightAt(c.pos.x, c.pos.z); if (gh < 4) { this.game.vegetation.push(c.pos.x, c.pos.z, 3 - gh * 0.5, 0.8); if (Math.random() < 0.3) this.dust(_v.set(c.pos.x, this.ground(c.pos.x, c.pos.z), c.pos.z).clone(), 0.2); }
    // two trails of wind behind the feet and the hands at speed
    if (sp > 6 && c.char) { const B = c.char; for (const side of ['R', 'L']) { const h = B.handPos(side, _v3); this.P.emit({ pos: h, count: 1, spread: 0.02, vel: v.clone().multiplyScalar(-0.05), life: [0.25, 0.4], size: [0.05, 0.02], color: 0xffffff, alpha: [0.5, 0], sprite: 'glow', exact: true }); const ft = B.leg?.[side]?.c; if (ft) { ft.getWorldPosition(_v3); this.P.emit({ pos: _v3, count: 1, spread: 0.03, vel: v.clone().multiplyScalar(-0.08), life: [0.3, 0.55], size: [0.08, 0.03], color: 0xf0f6ff, alpha: [0.55, 0], sprite: 'glow', exact: true }); } } }
    if (boost) { c._ringT = (c._ringT || 0) - dt; if (c._ringT < 0) { c._ringT = 0.35; this.P.emit({ pos: body, count: 1, life: [0.4, 0.5], size: [0.6, 3], color: 0xffffff, alpha: [0.5, 0], sprite: 'ring', exact: true }); } }
  }
  landing(c) { this.P.emit({ pos: c.pos.clone(), count: 24, radius: 0.4, radial: 3, vel: new THREE.Vector3(0, 0.3, 0), life: [0.5, 1], size: [0.5, 1.6], color: 0xd8d0c0, alpha: [0.35, 0], sprite: 'dust', drag: 2 }); this.audio.play('land', c.pos, 0.5); this.game.vegetation.push(c.pos.x, c.pos.z, 3, 1); }
  // switching mode: a short flourish in that mode's look
  modeFlourish(c, el, mode) {
    const h = () => this._from(c).lerp(this._from(c, 'L'), 0.5), p = c.pos.clone().add(_v.set(0, 1.1, 0));
    const col = { water: mode === 'special' ? 0x8ff0e0 : 0x8fd0ff, fire: mode === 'special' ? 0xb8c8ff : 0xff8a3a, earth: mode === 'special' ? 0xdde4ee : 0x9a8a6a, air: 0xffffff }[el];
    const sprite = { water: 'drop', fire: mode === 'special' ? 'spark' : 'flame', earth: mode === 'special' ? 'spark' : 'chip', air: 'streak' }[el];
    this.P.emit({ pos: p, count: 30, radius: 0.7, spread: 0.3, life: [0.4, 0.8], size: [0.15, 0.04], color: col, intensity: el === 'earth' && mode === 'combat' ? 1 : 2.5, alpha: [1, 0], sprite, add: !(el === 'earth' && mode === 'combat'), swirl: 9, swirlC: c.pos, vel: new THREE.Vector3(0, 1.2, 0) });
    if (el === 'fire' && mode === 'special') this._handsCharge(c, 0.4);
  }
  // ================= BLOODBENDING (rare) =================
  _bloodbend(c, A, aim) {
    const g = this.game;
    // who is in front of the crosshair: enemies, or villagers (never the companion or the Keeper)
    const cand = [...g.enemies.filter((e) => e.alive), ...g.npcs.filter((n) => !n.hidden && !n.downed && n !== g.companion && n !== g.companion2 && n.o?.calm !== 'story' && n.id !== 'ivo')];
    // pick who is closest to the aim direction (horizontal, from the caster), within 18 m and a 35 degree cone
    const f = new THREE.Vector3(-Math.sin(g.cam.yaw), 0, -Math.cos(g.cam.yaw)); let best = null, bs = Infinity;
    for (const t of cand) { const to = _v.copy(t.pos).sub(c.pos).setY(0), d = to.length(); if (d > 18 || d < 1) continue; const cos = to.dot(f) / d; if (cos < 0.82) continue; const score = (1 - cos) * 40 + d; if (score < bs) { bs = score; best = t; } }
    // nobody in the aim: take the nearest person around (within 30 m) so the power always answers
    if (!best) for (const t of cand) { const d = t.pos.distanceTo(c.pos); if (d >= 1 && d < 30 && d < bs) { bs = d; best = t; } }
    if (!best) { c.cds.bloodbend = 0.3; c.energy += A.cost; g.hud?.toast('אין דמות בכוונת'); this.audio.play('nope'); c.char.pose = null; return; }
    const self = this, grip = c.grip = { t: 0, target: best, dist: Math.max(4, Math.min(12, best.pos.distanceTo(c.pos))), base: best.pos.clone(), lift: 0, released: false, side: 0 };
    best.bent = true; if (best.char) best.char.browUp = 1;
    c.char.pose = { kind: 'claw', k: 0, dur: 0.5, hold: true };
    const l = this.light(0xff2a3a, 0, best.pos.clone(), 10);
    this.audio.play('shield', best.pos);
    const hand = (s) => self._from(c, s);
    this.add({ update(dt) {
      const T = grip.target, rel = grip.released;
      grip.t += dt;
      if (!rel) {
        c.energy -= dt * 9; if (c.energy <= 0 || grip.t > A.time || !c.grip) { if (!grip.released) self.releaseGrip(c); }
        // the target follows where you look: up off the ground, side to side
        const f = _v.set(-Math.sin(g.cam.yaw), 0, -Math.cos(g.cam.yaw));
        const want = c.pos.clone().addScaledVector(f, grip.dist); want.y = self.ground(want.x, want.z);
        grip.lift = Math.min(1.8, grip.lift + dt * 3);
        T.pos.x += (want.x - T.pos.x) * Math.min(1, dt * 3); T.pos.z += (want.z - T.pos.z) * Math.min(1, dt * 3);
        T.pos.y = self.ground(T.pos.x, T.pos.z) + grip.lift + Math.sin(grip.t * 3) * 0.05;
        c.char.pose && (c.char.pose.aim = T.pos.clone().add(_v.set(0, 1, 0)).sub(c.pos.clone().add(_v2.set(0, 1.4, 0))).normalize());
        c.faceAim?.(T.pos.clone().sub(c.pos).setY(0).normalize());
      } else {
        grip.lift = Math.max(0, grip.lift - dt * 2.2); T.pos.y = self.ground(T.pos.x, T.pos.z) + grip.lift;
      }
      if (T.char) { T.char.bentK = Math.min(1, (T.char.bentK || 0) + dt * 3) * (rel ? Math.min(1, grip.lift / 0.5) : 1); T.char.play('nervous', 0.2); }
      if (T.stun !== undefined) { T.stun = 0.5; T.lift = grip.lift; T.vel?.multiplyScalar(0); }
      // crimson energy tendrils from both hands to the held body, and an aura around it
      const tc = (T.center || T.pos).clone(); if (!T.center) tc.y += 1;
      if (!rel) for (const s of ['R', 'L']) { const h = hand(s); for (let i = 0; i < 3; i++) { const k = Math.random(), p = h.clone().lerp(tc, k); p.y += Math.sin(k * Math.PI) * 0.4 + Math.sin(grip.t * 9 + k * 12) * 0.08; self.P.emit({ pos: p, count: 1, life: [0.1, 0.22], size: [0.12, 0.03], color: 0xff2440, intensity: 2.6, alpha: [0.9, 0], sprite: 'glow', add: true, exact: true }); } }
      self.P.emit({ pos: tc, count: rel ? 1 : 3, radius: 0.5, spread: 0.6, life: [0.3, 0.6], size: [0.14, 0.03], color: 0xff3a50, intensity: 2.4, alpha: [0.9, 0], sprite: 'glow', add: true, swirl: 7, swirlC: tc, vel: new THREE.Vector3(0, 0.4, 0), exact: true });
      if (l) { l.position.copy(tc); l.intensity = rel ? 4 * grip.lift : 7 + Math.sin(grip.t * 10) * 1.5; }
      if (rel && grip.lift <= 0) {
        T.bent = false; if (T.char) { T.char.bentK = 0; T.char.browUp = 0; T.char.play(null); }
        if (T.o && !T.o.calm) { T.reactT = 0; T.react?.(c.pos, 'any'); T.say?.(['What… what was that?! I couldn\'t move!', 'מה… מה זה היה?! לא יכולתי לזוז!']); }
        self.freeLight(l); return false;
      }
      return true;
    } });
  }
  releaseGrip(c) {
    const G = c.grip; if (!G || G.released) return; G.released = true; c.grip = null;
    if (c.char?.pose?.kind === 'claw') c.char.pose.hold = false;
    this.audio.play('glide', G.target.pos);
  }
  // ================= POWER COMBO: the third press - a rapid volley of small shots =================
  // the fourth Power press with air: the hands are drawn in and flung out wide - the wind leaves the palms and
  // spreads as a wave to the front, left and right (never behind), throwing back everyone it passes
  // the 4th air press: a sweep of wind out to both sides; held down it keeps blowing - fresh waves for three seconds
  airNova(c, aim, o = {}) {
    const g = this.game, P = this.P, f = aim.dir.clone().setY(0).normalize(), k = c.avatarCast ? 1.35 : 1, self = this;
    const DUR = o.dur || 0, GAP = 0.32;
    if (c.char) c.char.pose = { kind: 'spread', k: 0, dur: DUR ? DUR + 0.4 : 0.55, aim: f.clone() };
    c.faceAim?.(aim.dir);
    const SPAN = 1.4, R = 7.5 * k, T = 0.45;   // +-80 degrees, 7.5 m, in under half a second
    const dmg = (ABILITIES.air_blast?.dmg || 12) * 1.8 * (c.power || 1) * (DUR ? 0.45 : 1);
    const wave = (first) => {
      // each wave starts from where you are now and faces where you face now
      const fw = DUR ? new THREE.Vector3(Math.sin(c.yaw || 0), 0, Math.cos(c.yaw || 0)) : f, yaw0 = Math.atan2(fw.x, fw.z);
      const hR = this._from(c, 'R'), hL = this._from(c, 'L'), at = c.pos.clone(), hitSet = new Set();
      if (first || Math.random() < 0.5) this.audio.play('airBlast', hR); if (first) { this.audio.play('glide', hR); this.shake(0.35, at); } else this.shake(0.12, at);
      // a burst of air out of each palm, sweeping to its own side (bright and thick, so it reads clearly)
      for (const [h, s1] of [[hR, -1], [hL, 1]]) for (let i = 0; i < 18; i++) {
        const a = yaw0 + s1 * rand(0, SPAN), d = _v2.set(Math.sin(a), rand(-0.05, 0.12), Math.cos(a));
        P.emit({ pos: h.clone(), count: 1, spread: 0.05, vel: d.clone().multiplyScalar(rand(14, 20) * k), life: [0.3, 0.5], size: [0.08, rand(0.9, 1.5)], color: 0xffffff, alpha: [0.8, 0], sprite: 'streak', drag: 2.5, exact: true });
        if (i % 3 === 0) P.emit({ pos: h.clone(), count: 1, spread: 0.1, vel: d.clone().multiplyScalar(rand(8, 12) * k), life: [0.5, 0.8], size: [0.5, 2.2], color: 0xe4f2ff, alpha: [0.35, 0], sprite: 'smoke', drag: 2, exact: true });
      }
      P.emit({ pos: hR.clone().lerp(hL, 0.5), count: 1, life: [0.25, 0.35], size: [0.3, 2.6], color: 0xffffff, alpha: [0.55, 0], sprite: 'ring', exact: true });
      // two bright arcs of wind sweeping out across the whole width (the shape you see clearly from anywhere)
      if (!self._arcGeo) { self._arcGeo = new THREE.TorusGeometry(1, 0.05, 5, 48, SPAN * 2); self._arcGeo.rotateX(-Math.PI / 2); }
      const arcs = [0.55, 1.35].map((h, i) => { const m = new THREE.Mesh(self._arcGeo, self._swirlMat(new THREE.Color(1, 1, 1), 0.8)); m.position.set(at.x, at.y + h, at.z); m.rotation.y = yaw0 - Math.atan2(Math.cos(SPAN), -Math.sin(SPAN)); m.renderOrder = 4; g.scene.add(m); return m; });
      let t = 0;
      this.add({ update(dt) {
        t += dt; const e = Math.min(1, t / T), r = 0.8 + (1 - Math.pow(1 - e, 2)) * R, fade = 1 - e;
        // the front of the wave: streaks and white gusts low over the ground, dust and grass torn up as it passes
        const n = 12 + Math.round(r * 1.8);
        for (let i = 0; i < n; i++) {
          const a = yaw0 + (i / (n - 1) - 0.5) * 2 * SPAN + rand(-0.05, 0.05), d = _v2.set(Math.sin(a), 0, Math.cos(a));
          const px = at.x + d.x * r, pz = at.z + d.z * r, gy = Math.max(self.ground(px, pz), at.y - 1.2);
          if (Math.random() < 0.7) P.emit({ pos: new THREE.Vector3(px, gy + rand(0.3, 1.8), pz), count: 1, spread: 0.15, vel: d.clone().multiplyScalar(13 * k).setY(rand(-1, 0.5)), life: [0.25, 0.4], size: [0.08, 1.3], color: 0xffffff, alpha: [0.6 * fade + 0.2, 0], sprite: 'streak', drag: 2, exact: true });
          if (Math.random() < 0.18) P.emit({ pos: new THREE.Vector3(px, gy + rand(0.4, 1.4), pz), count: 1, spread: 0.2, vel: d.clone().multiplyScalar(7 * k), life: [0.4, 0.7], size: [0.8, 2.6], color: 0xeef6ff, alpha: [0.3 * fade + 0.05, 0], sprite: 'smoke', drag: 2, exact: true });
          if (Math.random() < 0.2) P.emit({ pos: new THREE.Vector3(px, gy + 0.15, pz), count: 1, spread: 0.2, vel: d.clone().multiplyScalar(5).setY(1), life: [0.5, 0.9], size: [0.6, 1.8], color: 0xd8d0c0, alpha: [0.3 * fade, 0], sprite: 'dust', drag: 2, exact: true });
          if (Math.random() < 0.05) P.emit({ pos: new THREE.Vector3(px, gy + 0.3, pz), count: 1, vel: d.clone().multiplyScalar(4).setY(2), life: [0.6, 1], size: [0.08, 0.06], color: 0x5a7a30, alpha: [0.9, 0], sprite: 'leaf', rotV: 8, drag: 1.5, exact: true });
        }
        if (Math.random() < 0.5) g.vegetation.push(at.x + fw.x * r * 0.6, at.z + fw.z * r * 0.6, r * 0.7, 1);
        for (const tg of self.targets(c.team)) {
          if (hitSet.has(tg)) continue; const tp = tg.center || tg.pos, to = _v.copy(tp).sub(at).setY(0), dd = to.length(); if (dd > r + 0.6 || dd < 0.3) continue;
          const ang = Math.atan2(Math.sin(Math.atan2(to.x, to.z) - yaw0), Math.cos(Math.atan2(to.x, to.z) - yaw0)); if (Math.abs(ang) > SPAN) continue;
          hitSet.add(tg); tg.hit?.(dmg, 'air', to.normalize().clone(), 12, c);
        }
        g.enemyProjectilesNear?.(at.clone().add(_v.set(0, 1, 0)).addScaledVector(fw, r * 0.6), r * 0.6, true);
        arcs.forEach((m, i) => { const rr = r * (i ? 0.85 : 1); m.scale.set(rr, 1 + e * 2, rr); m.material.uniforms.uOpacity.value = 0.85 * Math.pow(fade, 0.8); });
        if (t >= T) { for (const m of arcs) { g.scene.remove(m); m.material.dispose(); } return false; }
        return true;
      } });
    };
    this.later(0.2, () => {
      wave(true);
      if (!DUR) return;
      let t = 0, next = GAP;
      this.add({ update(dt) { t += dt; if (t >= next && t < DUR - 0.1) { next += GAP; if (!c.dead) wave(false); } return t < DUR; } });
    });
  }
  // the third power in the air: a storm of wind around you for three seconds - a spinning cyclone that throws
  // everything near you out to the sides and up into the sky, hitting again and again while it lasts
  airStorm(c, el = 'air', o = {}) {
    const g = this.game, P = this.P, self = this, k = (c.avatarCast ? 1.3 : 1) * (o.big ? 1.25 : 1), DUR = 3, R = 8 * k;
    const tint = new THREE.Color(ELEMENT_COLORS?.[el] ?? 0xffffff).lerp(new THREE.Color(1, 1, 1), el === 'air' ? 1 : 0.55);
    const dmg = (ABILITIES.air_blast?.dmg || 12) * 0.75 * (c.power || 1);
    this._stormGeo ||= [new THREE.TorusGeometry(1, 0.09, 6, 40), new THREE.CylinderGeometry(1, 0.35, 1, 24, 1, true)];
    const grp = new THREE.Group(), rings = [], funnel = new THREE.Mesh(this._stormGeo[1], this._swirlMat(tint.clone(), 0.0));
    funnel.position.y = 1.4; grp.add(funnel);
    for (let i = 0; i < 4; i++) { const m = new THREE.Mesh(this._stormGeo[0], this._swirlMat(tint.clone(), 0)); m.rotation.x = Math.PI / 2; grp.add(m); rings.push(m); }
    g.scene.add(grp);
    if (c.char) c.char.pose = { kind: 'spread', k: 0, dur: 0.6 };
    this.audio.play('airBlast', c.pos); this.audio.play('glide', c.pos); this.shake(0.45, c.pos);
    let t = 0, tick = 0, spin = 0;
    this.add({ update(dt) {
      t += dt; tick -= dt; spin += dt * 9;
      const at = c.pos, grow = Math.min(1, t / 0.35), fade = t > DUR - 0.5 ? Math.max(0, (DUR - t) / 0.5) : 1, r = R * grow;
      grp.position.set(at.x, at.y, at.z);
      // the funnel: wide at the top, narrow at your feet, spinning
      funnel.scale.set(r * 0.55, 4.5 * grow, r * 0.55); funnel.rotation.y = spin; funnel.material.uniforms.uOpacity.value = 0.22 * fade;
      rings.forEach((m, i) => {
        const ph = (t * 1.6 + i / rings.length) % 1;   // rings rolling outwards and upwards, one after another
        m.position.y = -0.5 + ph * 4.5; m.scale.setScalar(1 + ph * r); m.rotation.z = spin * (i % 2 ? -1 : 1);
        m.material.uniforms.uOpacity.value = 0.5 * (1 - ph) * fade;
      });
      // streaks spiralling out to the sides and up
      for (let i = 0; i < 6; i++) {
        const a = spin * 0.6 + rand(0, Math.PI * 2), rr = rand(0.6, r), d = _v2.set(Math.cos(a), 0, Math.sin(a));
        const tan = new THREE.Vector3(-d.z, 0, d.x);
        P.emit({ pos: new THREE.Vector3(at.x + d.x * rr, at.y + rand(-0.8, 3), at.z + d.z * rr), count: 1, spread: 0.1,
          vel: tan.multiplyScalar(14 * k).addScaledVector(d, 6).setY(rand(4, 9)), life: [0.3, 0.55], size: [0.06, rand(0.6, 1.2)],
          color: Math.random() < 0.6 ? 0xffffff : tint.getHex(), alpha: [0.55 * fade, 0], sprite: 'streak', drag: 2, exact: true });
      }
      const gy = self.ground(at.x, at.z);
      if (at.y - gy < 10 && Math.random() < 0.6) P.emit({ pos: new THREE.Vector3(at.x + rand(-r, r) * 0.7, gy + 0.2, at.z + rand(-r, r) * 0.7), count: 1, spread: 0.3, radial: 5, vel: new THREE.Vector3(0, 3, 0), life: [0.6, 1.1], size: [0.6, 2.2], color: 0xd8d0c0, alpha: [0.3 * fade, 0], sprite: 'dust', drag: 2, exact: true });
      if (at.y - gy < 10 && Math.random() < 0.15) g.vegetation.push(at.x, at.z, r * 1.2, 1);
      // a hit every few tenths of a second: thrown out to the sides and up into the air
      if (tick <= 0 && fade > 0.2) {
        tick = 0.3;
        self.hitSphere(at.clone().add(_v.set(0, 0.6, 0)), r, dmg, 'air', c, 9, { falloff: true, lift: 7 });
        g.enemyProjectilesNear?.(at.clone().add(_v.set(0, 1, 0)), r, true);
        if (Math.random() < 0.5) self.audio.play('glide', at);
      }
      if (t >= DUR) { g.scene.remove(grp); funnel.material.dispose(); rings.forEach((m) => m.material.dispose()); return false; }
      return true;
    } });
  }
  // water volley (third press): quick streams of water from one hand, then the other
  _waterVolley(c, aim) {
    const k = c.fxK || 1, dmg = 9 * (c.power || 1);
    this.audio.play('waterStream', c.pos);
    for (let i = 0; i < 4; i++) this.later(0.04 + i * 0.13, () => {
      const side = i % 2 ? 'L' : 'R';
      if (c.char) c.char.pose = { kind: i % 2 ? 'push' : 'throw', k: 0.3, dur: 0.25 };
      this.jet({ owner: c, dur: 0.12, rate: 80, speed: 30, w0: 0.045 * k, w1: 0.11 * k, h0: 0.045 * k, h1: 0.1 * k, grow: 0.4, gravity: 3, spread: 0.7, life: 0.8, splashK: 0.35, mist: 1,
        src: () => { const a = c.aim ? c.aim() : aim, from = this._from(c, side); return { pos: from, dir: this._dirTo(from, a) }; },
        onTarget: (t, p) => { t.hit?.(dmg, 'water', p.v.clone().setY(0).normalize(), 2, c); this.splash(p.p.clone(), 0.4); } });
    });
  }
  // the water finisher (fourth press): a huge waterfall pours out of both hands - a wide sheet of water in the
  // middle and a stream to each side, crashing down ahead and washing away everything in front (also from the air)
  waterFall(c, aim) {
    const g = this.game, P = this.P, k = c.avatarCast ? 1.35 : 1, f = aim.dir.clone().setY(0).normalize(), self = this;
    if (c.char) c.char.pose = { kind: 'spread', k: 0, dur: 0.6, aim: f.clone() };
    c.faceAim?.(aim.dir); this.gatherWater(c, 0.3);
    const dmg = (ABILITIES.tidal_wave?.dmg || 35) * 1.25 * (c.power || 1), hitAll = new Set();
    this.later(0.22, () => {
      const hR = this._from(c, 'R'), hL = this._from(c, 'L'), mid = hR.clone().lerp(hL, 0.5);
      this.audio.play('waterStream', mid); this.audio.play('splash', mid, 1.6); this.shake(0.4, c.pos);
      P.emit({ pos: mid, count: 40, spread: 0.2, velSpread: 3, vel: f.clone().multiplyScalar(9), life: [0.4, 0.8], size: [0.12, 0.05], color: 0xe6f6ff, alpha: [0.9, 0], sprite: 'drop', gravity: 9.8, exact: false });
      const aim0 = { dir: (c.aim ? c.aim() : aim).dir.clone() };
      const wave = (yawOff, side, w0, w1, h1, rate, spd) => this.jet({ owner: c, dur: 1.0, rate, speed: spd * k, w0: w0 * k, w1: w1 * k, h0: 0.14 * k, h1: h1 * k, grow: 0.8, gravity: 7, spread: 0.08, foam: 0.5, froth: 9, life: 1.5, maxPts: 84, splashK: 1.1 * k, splashEvery: 2, mist: 9,
        src: () => {
          const a = aim0, ff = a.dir.clone().setY(0).normalize(), rr = _v3.set(ff.z, 0, -ff.x);   // the direction is set when the water is released (turning the camera does not bend it)
          const from = side === 'R' ? self._from(c, 'R') : side === 'L' ? self._from(c, 'L') : self._from(c, 'R').lerp(self._from(c, 'L'), 0.5);
          const d = ff.clone().multiplyScalar(Math.cos(yawOff)).addScaledVector(rr, Math.sin(yawOff)); d.y = clamp(a.dir.y, -0.1, 0.25) + 0.3;
          return { pos: from.addScaledVector(ff, 0.25), dir: d.normalize() };
        },
        onTarget: (t, p) => { if (hitAll.has(t)) return; hitAll.add(t); t.hit?.(dmg, 'water', p.v.clone().setY(0).normalize(), 14, c, { lift: 3 }); this.splash(p.p.clone(), 1.2); } });
      wave(0, 'M', 0.3, 2.2, 0.55, 60, 20);        // the falls: a broad sheet straight ahead
      wave(0.5, 'L', 0.14, 1.1, 0.3, 50, 19);     // and a stream to each side (never behind)
      wave(-0.5, 'R', 0.14, 1.1, 0.3, 50, 19);
      g.flash = Math.max(g.flash || 0, 0.08);
    });
  }
  barrage(c, el, aim) {
    if (el === 'water') return this._waterVolley(c, aim);
    const self = this, n = 6;
    this.audio.play(el === 'fire' ? 'fireCast' : el === 'water' ? 'waterStream' : el === 'earth' ? 'earthRise' : 'airBlast', c.pos);
    for (let i = 0; i < n; i++) this.later(0.05 + i * 0.09, () => {
      const side = i % 2 ? 'L' : 'R', from = this._from(c, side), a = c.aim ? c.aim() : aim, dir = this._dirTo(from, a).add(new THREE.Vector3(rand(-0.04, 0.04), rand(-0.02, 0.03), rand(-0.04, 0.04))).normalize();
      if (c.char) c.char.pose = { kind: i % 2 ? 'push' : 'throw', k: 0.3, dur: 0.25 };
      let mesh = null;
      if (el === 'fire') { mesh = new THREE.Mesh(this.sphere, this.mat.fireCore); mesh.scale.setScalar(0.09); }
      else if (el === 'water') { mesh = new THREE.Mesh(this.sphere, this.mat.water); mesh.scale.set(0.1, 0.1, 0.2); }
      else if (el === 'earth') { mesh = new THREE.Mesh(this.rockGeos[i % 4], this.rockMat); mesh.scale.setScalar(0.13); }
      this.projectile(c, { el, from, dir, speed: 34, dmg: 7 * (c.power || 1), radius: 0.3, mesh, target: a.target, homing: 3, life: 1.4, tags: { [el]: true },
        animate: (m, dt, p) => { if (el === 'water') m.lookAt(_v.copy(p.pos).add(p.vel)); if (el === 'earth') { m.rotation.x += dt * 9; m.rotation.y += dt * 7; } },
        trail: (pos, vel) => {
          if (el === 'fire') self.fireTrail(pos, vel, 0.5);
          else if (el === 'water') self.P.emit({ pos, count: 1, spread: 0.05, life: [0.2, 0.4], size: [0.05, 0.02], color: 0xdff2ff, alpha: [0.8, 0], sprite: 'drop', gravity: 5, exact: true });
          else if (el === 'air') self.P.emit({ pos, vel: vel.clone().multiplyScalar(0.2), count: 2, spread: 0.12, life: [0.15, 0.3], size: [0.05, 0.45], color: 0xffffff, alpha: [0.55, 0], sprite: 'streak', exact: true });
          else if (Math.random() < 0.4) self.P.emit({ pos, count: 1, life: [0.2, 0.4], size: [0.2, 0.5], color: 0x8a7a62, alpha: [0.3, 0], sprite: 'smoke', exact: true });
        },
        onHit: (where, t) => {
          if (el === 'fire') self.P.emit({ pos: where, count: 14, spread: 0.1, radial: 2.5, life: [0.2, 0.45], size: [0.5, 0.1], color: 0xffd080, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, drag: 3 });
          else if (el === 'water') self.splash(where, 0.35);
          else if (el === 'air') self.P.emit({ pos: where, count: 8, spread: 0.2, radial: 3, life: [0.3, 0.6], size: [0.1, 0.07], color: 0x5a7a30, alpha: [1, 0], sprite: 'leaf', rotV: 8, drag: 2 });
          else self.debris(where, 0.4);
          if (t) t.hit?.(7 * (c.power || 1), el, dir.clone().setY(0).normalize(), el === 'air' ? 3 : 1, c);
        },
      });
    });
  }
  // ================= AVATAR STATE =================
  // every spell cast in the state flares blue-white with its element's colour at the hands
  avatarAccent(c, el) {
    const col = { water: 0x8fd0ff, fire: 0xffb070, earth: 0xd8c090, air: 0xffffff }[el];
    for (const s of ['R', 'L']) { const h = this._from(c, s); this.P.emit({ pos: h, count: 14, spread: 0.05, radial: 2.5, life: [0.2, 0.45], size: [0.2, 0.03], color: 0x7fc8ff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, drag: 3 }); this.P.emit({ pos: h, count: 8, spread: 0.05, radial: 1.5, life: [0.2, 0.4], size: [0.12, 0.03], color: col, intensity: 2.5, alpha: [1, 0], sprite: el === 'water' ? 'drop' : el === 'earth' ? 'chip' : el === 'air' ? 'streak' : 'flame', add: el !== 'earth', drag: 2 }); }
  }
  // the Special of the state: fire, water, earth and air burst out together around the hero
  _avatar_burst(c, A) {
    const self = this, g = this.game;
    this.later(0.45, () => {
      const E = c.isPlayer ? g.progress.el : null, has = (e) => !E || !!E[e]?.learned;   // only what he has learned
      if (has('fire')) this._ring(c, { ...A, dmg: A.dmg * 0.5 }, 'fire');
      if (has('earth')) this._ring(c, { ...A, dmg: A.dmg * 0.5 }, 'earth');
      const p = c.pos.clone(), wet = has('water'); if (wet) this.splash(p.clone().add(_v.set(0, 0.5, 0)), 2);
      // a wave of water rolls outward and a gale throws enemies up
      let t = 0; const hit = new Set();
      this.add({ update(dt) {
        t += dt; const r = 1 + t * 12, n = Math.round(r * 2.5);
        for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2 - t * 2, q = new THREE.Vector3(p.x + Math.cos(a) * r, 0, p.z + Math.sin(a) * r); q.y = self.ground(q.x, q.z) + 0.3; self.P.emit({ pos: q, count: 1, spread: 0.2, vel: new THREE.Vector3(Math.cos(a) * 3, 3, Math.sin(a) * 3), life: [0.4, 0.8], size: wet ? [0.14, 0.05] : [0.12, 0.9], color: 0xdff2ff, alpha: [wet ? 0.9 : 0.6, 0], sprite: wet ? 'drop' : 'streak', gravity: wet ? 9 : 0, exact: true }); if (i % 3 === 0) self.P.emit({ pos: q.clone().setY(q.y + 0.6), count: 1, spread: 0.3, vel: new THREE.Vector3(-Math.sin(a) * 4, 2, Math.cos(a) * 4), life: [0.3, 0.6], size: [0.06, 0.7], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', exact: true }); }
        for (const tg of self.targets(c.team)) { if (hit.has(tg) || tg.isMonolith) continue; const tp = tg.center || tg.pos; if (Math.hypot(tp.x - p.x, tp.z - p.z) < r) { hit.add(tg); tg.hit?.(A.dmg * c.power * 0.6, 'air', tp.clone().sub(p).setY(0).normalize(), 12, c, { lift: 7 }); } }
        g.vegetation.push(p.x, p.z, r, 1);
        return t < 0.8;
      } });
      this.audio.play('airBlast', p); this.audio.play('thunder'); g.flash = Math.max(g.flash, 0.3); this.shake(0.9, p);
      this.P.emit({ pos: p.clone().add(_v.set(0, 1, 0)), count: 6, life: [0.5, 0.8], size: [1, 12], color: 0x9fd8ff, intensity: 2, alpha: [0.9, 0], sprite: 'ring', add: true });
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
Object.assign(Magic.prototype, GRAND);   // the great powers (grand.js)
