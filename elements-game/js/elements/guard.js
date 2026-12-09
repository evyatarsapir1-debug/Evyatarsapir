// Protection for the hero:
//  - the SHIELD button (hold it): the shield of the chosen element stays up while the button is held.
//      air   = a ball of swirling wind around the body
//      fire  = a ball of flame around the body
//      earth = a curved wall of rock torn up from the ground in front
//      water = a curved wall of ice in front
//    The balls stop every hit from any side; the walls stop hits coming from the front. Enemy bolts that touch a
//    shield are destroyed. While a wall is up the hero stands still behind it.
//  - the ELEMENT SPHERE (its own button, shown only in the Avatar State): the hero rises a little inside a sphere made of every element learned so far
//    (only air at the start: a ball of wind; fire adds a ring of flame, earth orbiting rocks, water a ring of water).
//    Nothing hurts the hero inside it and enemies who come close are thrown back. 12 seconds, then 25 seconds to return.
// Every mesh is made once at the start (hidden), so raising a shield never compiles a shader mid-game.
import * as THREE from 'three';
import { clamp, rand } from '../core/util.js';

const ORB_CD = 4;
const _v = new THREE.Vector3(), _f = new THREE.Vector3();
const NOISE = `float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
  float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }`;

// a see-through shell: swirling wind streaks, or rising flames (seamless: the noise is read from the turning position)
function shellMat(U, fire) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: fire ? THREE.AdditiveBlending : THREE.NormalBlending,
    uniforms: { uTime: U.uTime, uOp: { value: 1 } },
    vertexShader: `varying vec3 vN, vV, vP; void main(){ vec4 wp = modelMatrix * vec4(position, 1.0); vP = position; vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float uTime, uOp; varying vec3 vN, vV, vP; ${NOISE}
      void main(){
        float fr = 1.0 - clamp(abs(dot(normalize(vN), normalize(vV))), 0.0, 1.0); fr *= fr;   // (pow of a tiny negative = NaN, which bloom spreads over the whole screen)
        ${fire ? `
        float t = uTime * 2.6; vec3 p = vP;
        float s = n(vec2(p.x * 3.0 + p.z * 2.0, p.y * 3.0 - t)) * 0.6 + n(vec2(p.z * 6.0 - p.x * 2.0, p.y * 7.0 - t * 1.7)) * 0.4;
        float flame = smoothstep(0.35, 0.85, s);
        vec3 col = mix(vec3(1.2, 0.18, 0.02), vec3(2.4, 1.1, 0.25), flame);
        gl_FragColor = vec4(col, clamp((0.03 + fr * 0.55 + flame * 0.35) * uOp, 0.0, 1.0));` : `
        float a = uTime * 3.2; vec3 p = vec3(vP.x * cos(a) - vP.z * sin(a), vP.y, vP.x * sin(a) + vP.z * cos(a));
        float s = n(vec2(p.x * 2.5 + p.y * 1.5, p.z * 2.5 - p.y * 6.0)) * 0.6 + n(vec2(p.z * 5.0 + p.y * 3.0, p.x * 5.0 - p.y * 9.0)) * 0.4;
        float streak = smoothstep(0.55, 0.85, s);
        gl_FragColor = vec4(vec3(0.92, 0.96, 1.0), clamp((0.06 + fr * 0.45 + streak * 0.5) * uOp, 0.0, 1.0));`}
      }`,
  });
}

export class Guard {
  constructor(game) {
    this.game = game; const M = game.magic, s = game.scene;
    this.shield = null; this.orb = null; this.orbCd = 0;
    const sph = new THREE.SphereGeometry(1, 40, 28);
    this.airMat = shellMat(M.U, false); this.fireMat = shellMat(M.U, true);
    this.airBall = new THREE.Mesh(sph, this.airMat); this.fireBall = new THREE.Mesh(sph, this.fireMat);
    this.airBall.renderOrder = this.fireBall.renderOrder = 5;
    // the walls: an arc of rock slabs / ice crystals that rise from the ground
    this.rocks = Array.from({ length: 6 }, (_, i) => { const m = new THREE.Mesh(M.rockGeos[i % 4], M.rockMat); m.castShadow = true; return m; });
    this.ice = Array.from({ length: 7 }, () => new THREE.Mesh(M.shardGeo, M.mat.ice));
    // the element sphere: its own wind ball, a ring of flame, a ring of water and orbiting rocks
    this.orbAir = new THREE.Mesh(sph, this.airMat); this.orbAir.renderOrder = 5;
    this.orbFire = new THREE.Mesh(new THREE.TorusGeometry(1.75, 0.17, 12, 72), this.fireMat);
    this.orbWater = new THREE.Mesh(new THREE.TorusGeometry(1.62, 0.075, 14, 72), M.mat.water);
    this.orbRocks = Array.from({ length: 8 }, (_, i) => { const m = new THREE.Mesh(M.rockGeos[i % 4], M.rockMat); m.scale.setScalar(rand(0.16, 0.26)); m.castShadow = true; return m; });
    for (const m of this.meshes()) { m.visible = false; m.frustumCulled = false; s.add(m); }
  }
  meshes() { return [this.airBall, this.fireBall, ...this.rocks, ...this.ice, this.orbAir, this.orbFire, this.orbWater, ...this.orbRocks]; }
  get player() { return this.game.player; }
  // the hero stands still behind a wall
  get rooted() { return this.shield?.kind === 'wall'; }
  // is a hit coming along `dir` (from the attacker toward the hero) stopped?
  blocks(dir) {
    if (this.orb) { this._spark(dir); return true; }
    const S = this.shield; if (!S || S.t < 0.08) return false;
    if (S.kind === 'ball') { this._spark(dir); return true; }
    if (!dir || dir.x * S.f.x + dir.z * S.f.z < 0.25) { this._spark(dir); return true; }   // the attacker is in front of the wall
    return false;
  }
  _spark(dir) {
    const g = this.game, p = this.player, S = this.shield, el = this.orb ? 'air' : S?.el || 'air';
    const at = p.center.clone(); if (dir) at.addScaledVector(_v.copy(dir).setY(0).normalize(), S?.kind === 'wall' ? -1.2 : -1.3);
    const col = { air: 0xffffff, fire: 0xffa040, earth: 0x9a8a6a, water: 0xdff4ff }[el];
    g.particles.emit({ pos: at, count: 16, spread: 0.2, radial: 3, life: [0.2, 0.45], size: [0.25, 0.04], color: col, intensity: el === 'earth' ? 1 : 2.5, alpha: [1, 0], sprite: el === 'earth' ? 'chip' : el === 'water' ? 'crystal' : 'glow', add: el !== 'earth', drag: 3 });
    g.audio.play(el === 'earth' ? 'earthRise' : el === 'water' ? 'ice' : 'shield', at); g.cam.shake = Math.max(g.cam.shake, 0.08);
  }
  // ---------- the Shield button ----------
  raise(el) {
    const g = this.game, p = this.player, kind = el === 'earth' || el === 'water' ? 'wall' : 'ball';
    const f = new THREE.Vector3(-Math.sin(g.cam.yaw), 0, -Math.cos(g.cam.yaw)).normalize();
    this.shield = { el, kind, t: 0, out: 0, f, at: p.pos.clone() };
    p.char.pose = { kind: 'shield', k: 0, dur: 0.35, hold: true };
    if (kind === 'wall') {
      p.yaw = Math.atan2(f.x, f.z); p.castFace = 0.5; p.vel.set(0, p.vel.y, 0);
      const list = el === 'earth' ? this.rocks : this.ice, n = list.length, yaw = p.yaw;
      this.shield.parts = list.map((m, i) => {
        const a = yaw + (i / (n - 1) - 0.5) * 2.1, r = 1.35, x = p.pos.x + Math.sin(a) * r, z = p.pos.z + Math.cos(a) * r, gy = g.collision.groundAt(x, z, p.pos.y + 1.5);
        if (el === 'earth') { m.scale.set(rand(0.75, 0.95), rand(1.5, 1.8), rand(0.5, 0.65)); m.rotation.set(rand(-0.12, 0.05), a + rand(-0.2, 0.2), rand(-0.1, 0.1)); }
        else { m.scale.set(rand(0.9, 1.25), rand(0.85, 1.05), rand(0.9, 1.2)); m.rotation.set(rand(-0.3, -0.05) * Math.cos(0), a, rand(-0.2, 0.2)); }
        m.position.set(x, gy - 2.4, z); m.visible = true;
        return { m, x, z, y0: gy - 2.4, y1: gy + (el === 'earth' ? 0.45 : -0.15), d: Math.abs(i / (n - 1) - 0.5) * 0.12 };
      });
      const c = p.pos.clone().addScaledVector(f, 1.3);
      g.magic.dust(c, 1.1, el === 'water' ? 0xe0f0ff : 0x8a7a62); g.audio.play(el === 'water' ? 'ice' : 'earthRise', c); g.magic.shake(0.2, c);
      if (el === 'earth') g.magic.decal(g.magic.mat.crack, c, 2.6, 6);
    } else {
      const ball = el === 'fire' ? this.fireBall : this.airBall; ball.visible = true; ball.scale.setScalar(0.01); this.shield.ball = ball;
      g.audio.play(el === 'fire' ? 'fireCast' : 'airBlast', p.pos); g.audio.play('shield', p.pos);
      if (el === 'air') g.vegetation.push(p.pos.x, p.pos.z, 4, 0.8);
    }
  }
  lower() {
    const S = this.shield; if (!S || S.out) return; S.out = 0.001;
    const p = this.player; if (p.char.pose?.kind === 'shield') p.char.pose.hold = false;
    if (S.kind === 'wall') this.game.audio.play(S.el === 'water' ? 'ice' : 'earthRise', p.pos);
  }
  _shieldUpdate(dt) {
    const g = this.game, p = this.player, S = this.shield; S.t += dt; if (S.out) S.out += dt;
    const k = S.out ? clamp(1 - S.out / 0.35, 0, 1) : clamp(S.t / 0.22, 0, 1), e = 1 - Math.pow(1 - k, 3);
    if (S.kind === 'ball') {
      const c = _v.copy(p.pos).setY(p.pos.y + 1.0); S.ball.position.copy(c); S.ball.scale.setScalar(1.3 * (0.2 + 0.8 * e)); S.ball.rotation.y += dt * 2;
      (S.el === 'fire' ? this.fireMat : this.airMat).uniforms.uOp.value = e;
      if (S.el === 'fire' && Math.random() < 0.7) g.particles.emit({ pos: c, count: 2, radius: 1.25, spread: 0.1, vel: new THREE.Vector3(0, 1.5, 0), life: [0.25, 0.5], size: [0.35, 0.08], color: 0xffd080, color1: 0xc0300a, intensity: 2.5, alpha: [0.9, 0], sprite: 'flame', add: true, gravity: -2, exact: true });
      if (S.el === 'air' && Math.random() < 0.5) g.particles.emit({ pos: c, count: 1, radius: 1.25, spread: 0.2, life: [0.3, 0.6], size: [0.05, 0.5], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', swirl: 12, swirlC: p.pos, exact: true });
      if (!S.out) g.enemyProjectilesNear?.(c, 1.7, true);
      if (S.out && k <= 0) { S.ball.visible = false; this.shield = null; }
    } else {
      for (const q of S.parts) { const kk = S.out ? k : clamp((S.t - q.d) / 0.22, 0, 1), ee = 1 - Math.pow(1 - kk, 3); q.m.position.y = q.y0 + (q.y1 - q.y0) * ee; }
      if (!S.out) g.enemyProjectilesNear?.(_f.copy(S.at).addScaledVector(S.f, 1.3).setY(S.at.y + 1.1), 1.8, true);
      if (S.out && k <= 0) { for (const q of S.parts) q.m.visible = false; if (S.el === 'water') g.magic.splash?.(S.at.clone().addScaledVector(S.f, 1.3), 0.6); this.shield = null; }
      // walking away (pushed, falling) lowers the wall
      if (!S.out && p.pos.distanceTo(S.at) > 1.2) this.lower();
    }
  }
  // ---------- the Element Sphere ----------
  pressOrb() {
    const g = this.game, p = this.player;
    if (this.orb) { this.endOrb(); return; }
    if (!g.avatar?.active) { g.hud?.toast('כדור היסודות עובד רק במצב אווטאר'); g.audio.play('nope'); return; }
    if (this.orbCd > 0) { g.hud?.toast(`כדור היסודות יחזור בעוד ${Math.ceil(this.orbCd)} שניות`); g.audio.play('nope'); return; }
    if (p.dead || g.dialogue?.active) return;
    if (this.shield) { this.lower(); this.shield.out = 1; this._shieldUpdate(0); }
    const P = g.progress, els = ['air', 'fire', 'earth', 'water'].filter((e) => P.el[e].learned);
    if (!els.length) els.push('air');
    this.orb = { t: 0, els, tick: 0 };
    if (!p.flying) { p.pos.y += 0.35; p.vy = 0; p.grounded = false; p.state = 'air'; }
    p.char.pose = { kind: 'sweep', k: 0, dur: 0.8 };   // a moment of arms up to raise it, then they come down and the sphere stays
    this._camWas = g.cam.distWant; g.cam.distWant = Math.max(g.cam.distWant, 5.6);   // step the camera back so the whole sphere is seen
    g.audio.play('avatarOn', p.pos); g.audio.play('airBlast', p.pos); g.cam.shake = Math.max(g.cam.shake, 0.3); g.vegetation.push(p.pos.x, p.pos.z, 7, 1);
    g.particles.emit({ pos: p.pos.clone().add(_v.set(0, 0.2, 0)), count: 50, radius: 0.6, radial: 8, life: [0.5, 1.1], size: [0.8, 2.6], color: 0xd8e4f0, alpha: [0.45, 0], sprite: 'dust', drag: 2.5 });
    const names = { air: 'אוויר', fire: 'אש', earth: 'אדמה', water: 'מים' };
    g.hud?.banner('כדור היסודות', els.length === 4 ? 'כל ארבעת היסודות מגנים עליך' : `${els.map((e) => names[e]).join(' · ')} — כל יסוד שתלמד/י יצטרף לכדור`, 2.2);
    for (const m of [this.orbAir, this.orbFire, this.orbWater, ...this.orbRocks]) m.visible = false;
    this.orbAir.visible = true; this.orbFire.visible = els.includes('fire'); this.orbWater.visible = els.includes('water'); for (const m of this.orbRocks) m.visible = els.includes('earth');
  }
  endOrb() {
    const g = this.game, p = this.player; if (!this.orb) return; this.orb = null; this.orbCd = ORB_CD;
    for (const m of [this.orbAir, this.orbFire, this.orbWater, ...this.orbRocks]) m.visible = false;
    if (this._camWas) { g.cam.distWant = this._camWas; this._camWas = 0; }
    if (p.char.pose?.kind === 'raise') p.char.pose.hold = false;
    g.particles.emit({ pos: p.center.clone(), count: 40, radius: 1.4, radial: 4, life: [0.3, 0.7], size: [0.06, 0.6], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', drag: 2 });
    g.audio.play('avatarOff', p.pos);
  }
  _orbUpdate(dt) {
    const g = this.game, p = this.player, O = this.orb; O.t += dt; O.tick -= dt;
    const grow = clamp(O.t / 0.4, 0, 1), k = 1 - Math.pow(1 - grow, 3);
    const c = _v.copy(p.pos).setY(p.pos.y + 1.0), t = O.t;
    this.orbAir.position.copy(c); this.orbAir.scale.setScalar(1.55 * (0.3 + 0.7 * k)); this.airMat.uniforms.uOp.value = k;
    if (this.orbFire.visible) { this.orbFire.position.copy(c); this.orbFire.scale.setScalar(k); this.orbFire.rotation.set(Math.PI / 2 + Math.sin(t * 0.8) * 0.12, 0, t * 3); this.fireMat.uniforms.uOp.value = k; }
    if (this.orbWater.visible) { this.orbWater.position.copy(c); this.orbWater.scale.setScalar(k); this.orbWater.rotation.set(0.9, t * 1.4, 0.6 + t * 0.9); if (Math.random() < 0.4) g.particles.emit({ pos: c, count: 1, radius: 1.6, life: [0.3, 0.6], size: [0.06, 0.03], color: 0xdff2ff, alpha: [0.8, 0], sprite: 'drop', gravity: 4, exact: true }); }
    this.orbRocks.forEach((m, i) => { if (!m.visible) return; const a = t * 2.2 + (i / 8) * Math.PI * 2, tilt = (i % 2 ? 0.5 : -0.5); m.position.set(c.x + Math.cos(a) * 1.85 * k, c.y + Math.sin(a) * tilt * 1.4 * k, c.z + Math.sin(a) * 1.85 * k); m.rotation.set(t * 2 + i, t * 1.4, 0); });
    if (this.orbFire.visible && Math.random() < 0.8) g.particles.emit({ pos: c, count: 2, radius: 1.75, spread: 0.1, vel: new THREE.Vector3(0, 1.2, 0), life: [0.2, 0.45], size: [0.35, 0.08], color: 0xffd080, color1: 0xc0300a, intensity: 2.5, alpha: [0.9, 0], sprite: 'flame', add: true, gravity: -2, exact: true });
    if (Math.random() < 0.6) g.particles.emit({ pos: c, count: 1, radius: 1.5, spread: 0.2, life: [0.3, 0.6], size: [0.05, 0.6], color: 0xffffff, alpha: [0.5, 0], sprite: 'streak', swirl: 12, swirlC: p.pos, exact: true });
    // nothing gets through: enemy bolts burst on it, and enemies who come close are thrown back
    g.enemyProjectilesNear?.(c, 2.2, true);
    if (O.tick <= 0) {
      O.tick = 0.35; const el = O.els[(Math.random() * O.els.length) | 0];
      for (const e of g.enemies) { if (!e.alive) continue; const tp = e.center || e.pos, d = tp.distanceTo(c); if (d < 3.4) e.hit?.(5 + O.els.length * 3, el, tp.clone().sub(c).setY(0).normalize(), 8, p); }
      g.vegetation.push(p.pos.x, p.pos.z, 3.5, 0.6);
    }
    // it stays until the button is pressed again (or the Avatar State ends)
  }
  update(dt, input, locked) {
    const g = this.game, p = this.player; if (!p) return;
    this.orbCd = Math.max(0, this.orbCd - dt);
    const T = input.touch;
    if (!locked && (input.hit('KeyG') || T.sphere)) this.pressOrb();
    const P0 = g.progress, airCombat = P0.active === 'air' && P0.activeMode !== 'special' && P0.el.air?.learned;   // air: the Shield button is the vortex power
    const held = !locked && !p.dead && !this.orb && !airCombat && (input.down('KeyQ') || T.shield);
    if (held && !this.shield) this.raise(g.progress.active);
    else if (!held && this.shield && !this.shield.out && this.shield.t > 0.3) this.lower();
    else if (held && this.shield?.out) { /* let it finish sinking, then a new one rises */ }
    if (this.shield) this._shieldUpdate(dt);
    if (this.orb) { if (p.dead || !g.avatar?.active) this.endOrb(); else this._orbUpdate(dt); }   // the sphere belongs to the Avatar State
    if (!this.shield && !this.orb) { this.airMat.uniforms.uOp.value = 0; this.fireMat.uniforms.uOp.value = 0; }
  }
}
