// Flowing water: a real stream of water poured out of the hands instead of balls.
// A jet is a chain of water parcels shot from a source with speed, spread and gravity; a tube is skinned over the chain
// every frame, so it arcs, falls, hits the ground and spreads like water from a hose (or, wide and flat, like a
// waterfall). The surface is drawn with its own shader: deep-to-shallow blue that flows along with the water, a sky
// reflection at grazing angles (Fresnel), sun glints on a rippling surface, white foam at the front, and a soft mist
// and droplets around it. The texture coordinate along the stream is fixed to each parcel, so the ripples travel with it.
import * as THREE from 'three';
import { rand } from '../core/util.js';

const K = 10, R = K + 1;   // ring segments (one extra vertex closes the seam of the texture)
const _t = new THREE.Vector3(), _s = new THREE.Vector3(), _u = new THREE.Vector3(), _q = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);

// body: how much of the water's own blue is seen (over bright snow a clear tube of water is lost)
export function jetMaterial(U, body = 0.1) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    uniforms: { uBody: { value: body }, uTime: U.uTime, uSun: { value: new THREE.Vector3(0.35, 0.85, 0.4).normalize() } },
    vertexShader: `attribute float aA; attribute float aF; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vA; varying float vF;
      void main(){ vUv = uv; vA = aA; vF = aF; vec4 w = modelMatrix * vec4(position, 1.0); vN = normalize(mat3(modelMatrix) * normal); vV = cameraPosition - w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uBody; uniform float uTime; uniform vec3 uSun; varying vec2 vUv; varying vec3 vN; varying vec3 vV; varying float vA; varying float vF;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        float a = vUv.x * 6.28318; vec2 c = vec2(cos(a), sin(a));
        float s1 = n(c * 1.7 + vec2(vUv.y * 2.2, uTime * 0.6)), s2 = n(c * 3.6 + vec2(vUv.y * 6.0 + 5.0, -uTime * 1.4)), s3 = n(c * 7.0 + vec2(vUv.y * 13.0 + 9.0, uTime * 2.3));
        float s = s1 * 0.55 + s2 * 0.3 + s3 * 0.15;
        vec3 N = normalize(normalize(vN) + 0.45 * vec3(s1 - 0.5, s2 - 0.5, s3 - 0.5));
        vec3 V = normalize(vV);
        float nv = clamp(abs(dot(N, V)), 0.0, 1.0), fr = 1.0 - nv; fr = fr * fr * fr;
        vec3 col = mix(vec3(0.01, 0.1, 0.15), vec3(0.06, 0.4, 0.46), s);          // looking into the water: deep to shallow
        col = mix(col, vec3(0.55, 0.72, 0.88), clamp(0.06 + fr * 0.55, 0.0, 1.0));   // the sky mirrored at grazing angles
        float sp = max(dot(reflect(-V, N), uSun), 0.0); sp *= sp; sp *= sp; sp *= sp; sp *= sp; sp *= sp;   // ^32: sun glints
        col += vec3(1.0, 0.96, 0.88) * sp * 3.0;
        float streak = n(vec2(c.x * 2.5 + c.y * 9.0, vUv.y * 1.2 - uTime * 0.2) );   // white streaks drawn out along the flow
        float foam = clamp(smoothstep(0.55, 0.85, s2 * 0.5 + s3 * 0.3 + streak * 0.2 + vF * 0.5) * (0.3 + vF * 1.1), 0.0, 1.0);
        col = mix(col, vec3(0.9, 0.96, 1.0), foam);
        gl_FragColor = vec4(col, clamp((0.42 + uBody + fr * 0.4 + foam * 0.55 + sp) * vA, 0.0, 1.0));
      }`,
  });
}

export class WaterJet {
  // o: { src() -> {pos, dir}, dur, speed, rate, w0, w1, h0, h1, grow, gravity, spread, life, owner, onTarget(t, parcel), hitEvery, maxPts, mist }
  constructor(magic, o) {
    this.mg = magic; this.o = o; this.t = 0; this.acc = 1; this.ser = 0; this.pts = []; this.hits = new Map(); this.splashT = 0;
    const M = this.M = o.maxPts || 42, g = new THREE.BufferGeometry();
    this.P = new Float32Array(M * R * 3); this.N = new Float32Array(M * R * 3); this.UV = new Float32Array(M * R * 2); this.A = new Float32Array(M * R); this.F = new Float32Array(M * R);
    g.setAttribute('position', new THREE.BufferAttribute(this.P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(this.N, 3)); g.setAttribute('uv', new THREE.BufferAttribute(this.UV, 2));
    g.setAttribute('aA', new THREE.BufferAttribute(this.A, 1)); g.setAttribute('aF', new THREE.BufferAttribute(this.F, 1));
    const idx = []; for (let i = 0; i < M - 1; i++) for (let j = 0; j < K; j++) { const a = i * R + j, b = a + 1, c = a + R, d = c + 1; idx.push(a, c, b, b, c, d); }
    g.setIndex(idx); g.setDrawRange(0, 0); this.g = g;
    this.mesh = new THREE.Mesh(g, magic.mat.jet); this.mesh.frustumCulled = false; this.mesh.renderOrder = 8; magic.game.scene.add(this.mesh);
  }
  get head() { return this.pts[0]?.p; }
  _emit(dt) {
    const o = this.o, s = o.src(); if (!s) return;
    const v = s.dir.clone().multiplyScalar(o.speed * rand(0.94, 1.06));
    if (o.spread) v.add(_q.set(rand(-1, 1), rand(-1, 1), rand(-1, 1)).multiplyScalar(o.spread));
    this.pts.push({ p: s.pos.clone(), v, age: 0, land: -1, ser: this.ser++ });
    if (this.pts.length > this.M) this.pts.shift();
  }
  update(dt) {
    const o = this.o, mg = this.mg, g = mg.game, P = mg.P; this.t += dt;
    if (this.t < o.dur) { this.acc += dt * o.rate; while (this.acc >= 1) { this.acc -= 1; this._emit(dt); } }
    // the water moves: it flies, falls, lands and spreads out over the ground
    for (const p of this.pts) {
      p.age += dt;
      if (p.land < 0) {
        p.v.y -= (o.gravity ?? 9.8) * dt; p.v.multiplyScalar(1 - dt * 0.25); p.p.addScaledVector(p.v, dt);
        const gy = mg.ground(p.p.x, p.p.z), wy = g.terrain.waterAt(p.p.x, p.p.z), top = Math.max(gy, wy ?? -1e9);
        if (p.p.y < top + 0.05 || mg._solidAt(p.p, o.owner)) {
          p.land = 0; p.p.y = Math.max(p.p.y, top + 0.05); p.v.y = 0; p.v.multiplyScalar(0.35);
          this.splashT -= 1;
          if (this.splashT <= 0) { this.splashT = o.splashEvery || 3; const k = (o.splashK || 0.5); mg.splash(p.p.clone(), k); if (wy === null) g.vegetation.push(p.p.x, p.p.z, 1.5 * k + 0.5, 0.7); o.onLand?.(p); }
        }
      } else { p.land += dt; p.p.addScaledVector(p.v, dt); p.v.multiplyScalar(1 - dt * 3); }
    }
    const life = o.life || 1.2; this.pts = this.pts.filter((p) => p.age < life && p.land < 0.35);
    // who the water hits: knocked back along the flow
    if (o.onTarget) for (const tg of mg.targets(o.owner.team)) {
      const last = this.hits.get(tg); if (last !== undefined && (o.hitEvery == null || this.t - last < o.hitEvery)) continue;
      const tp = tg.center || tg.pos, tr = tg.radius || 0.5;
      for (const p of this.pts) { const w = this._w(p); if (p.p.distanceTo(tp) < w + tr + 0.15) { this.hits.set(tg, this.t); o.onTarget(tg, p); break; } }
    }
    if (this.pts.length && Math.random() < 0.5) g.enemyProjectilesNear?.(this.pts[0].p, this._w(this.pts[0]) + 0.6, true);
    // droplets and mist thrown off the stream
    for (let i = 0; i < (o.mist || 2); i++) {
      const p = this.pts[(Math.random() * this.pts.length) | 0]; if (!p || p.land >= 0) continue; const w = this._w(p);
      P.emit({ pos: p.p.clone().add(_q.set(rand(-w, w), rand(-w * 0.5, w * 0.5), rand(-w, w))), count: 1, vel: p.v.clone().multiplyScalar(0.55).add(_q.set(rand(-1.5, 1.5), rand(0, 2), rand(-1.5, 1.5))), life: [0.35, 0.7], size: [0.06, 0.025], color: 0xe6f6ff, alpha: [0.9, 0], sprite: 'drop', gravity: 9.8, drag: 0.4, exact: true });
      if (Math.random() < 0.3) P.emit({ pos: p.p.clone(), count: 1, vel: p.v.clone().multiplyScalar(0.25), life: [0.5, 1], size: [w * 1.2, w * 3.5], color: 0xeef8ff, alpha: [0.22, 0], sprite: 'smoke', drag: 2, exact: true });
    }
    // froth: white, aerated water riding along with a big stream (the falls look white, not glassy)
    if (o.froth) for (let i = 0; i < o.froth; i++) {
      const p = this.pts[(Math.random() * this.pts.length) | 0]; if (!p) continue; const w = this._w(p);
      P.emit({ pos: p.p.clone().add(_q.set(rand(-w, w) * 0.8, rand(-0.1, 0.25), rand(-w, w) * 0.8)), count: 1, vel: p.v.clone().multiplyScalar(p.land >= 0 ? 0.3 : 0.85).add(_q.set(rand(-0.6, 0.6), rand(0, 1), rand(-0.6, 0.6))), life: [0.25, 0.5], size: [w * 0.5 + 0.2, w * 1.1 + 0.4], color: 0xf4fbff, color1: 0xdaeef8, alpha: [0.55, 0], sprite: 'smoke', drag: 1.5, gravity: p.land >= 0 ? 0 : 4, exact: true });
    }
    this._build();
    if (this.t >= o.dur && !this.pts.length) { g.scene.remove(this.mesh); this.g.dispose(); return false; }
    return true;
  }
  gapAt(i) {
    const pts = this.pts, o = this.o, max = (o.speed / o.rate) * 3.5 + 0.6;
    return (i > 0 && pts[i].p.distanceTo(pts[i - 1].p) > max + this._w(pts[i])) || (i < pts.length - 1 && pts[i].p.distanceTo(pts[i + 1].p) > max + this._w(pts[i]));
  }
  _w(p) { const o = this.o, e = Math.min(1, p.age / (o.grow || 0.5)); return (o.w0 + (o.w1 - o.w0) * e) * (p.land >= 0 ? 1 + p.land * 3 : 1); }
  _build() {
    const o = this.o, pts = this.pts, n = pts.length, life = o.life || 1.2;
    if (n < 2) { this.g.setDrawRange(0, 0); return; }
    for (let i = 0; i < n; i++) {
      const p = pts[i], a = pts[Math.max(0, i - 1)].p, b = pts[Math.min(n - 1, i + 1)].p;
      _t.copy(b).sub(a); if (_t.lengthSq() < 1e-8) _t.copy(p.v); _t.normalize();
      _s.crossVectors(_t, _up); if (_s.lengthSq() < 1e-4) _s.set(1, 0, 0); _s.normalize(); _u.crossVectors(_s, _t).normalize();
      const e = Math.min(1, p.age / (o.grow || 0.5));
      let rx = this._w(p), ry = (o.h0 + (o.h1 - o.h0) * e) * (p.land >= 0 ? Math.max(0.15, 1 - p.land * 2.5) : 1);
      if (this.round) ry = rx; const tip = i === 0 ? 0.35 : i === 1 ? 0.75 : 1; rx *= tip; ry *= tip;   // the rounded front of the water
      const gap = this.gapAt(i);   // two parcels far apart (the source swung round): no water stretched between them
      const fade = (gap ? 0 : 1) * Math.min(1, (life - p.age) / 0.25) * (p.land >= 0 ? Math.max(0, 1 - p.land / 0.35) : 1);
      const foam = Math.min(1, (o.foam || 0) + (i < 2 ? 0.7 : 0) + p.age / life * 0.5 + (p.land >= 0 ? 0.8 : 0));
      for (let j = 0; j <= K; j++) {
        const th = (j / K) * Math.PI * 2, c = Math.cos(th), s = Math.sin(th), vi = i * R + j;
        this.P[vi * 3] = p.p.x + _s.x * c * rx + _u.x * s * ry; this.P[vi * 3 + 1] = p.p.y + _s.y * c * rx + _u.y * s * ry; this.P[vi * 3 + 2] = p.p.z + _s.z * c * rx + _u.z * s * ry;
        let nx = _s.x * c / rx + _u.x * s / ry, ny = _s.y * c / rx + _u.y * s / ry, nz = _s.z * c / rx + _u.z * s / ry; const nl = Math.hypot(nx, ny, nz) || 1;
        this.N[vi * 3] = nx / nl; this.N[vi * 3 + 1] = ny / nl; this.N[vi * 3 + 2] = nz / nl;
        this.UV[vi * 2] = j / K; this.UV[vi * 2 + 1] = p.ser * 0.22;
        this.A[vi] = fade; this.F[vi] = foam;
      }
    }
    const G = this.g.attributes; for (const k of ['position', 'normal', 'uv', 'aA', 'aF']) G[k].needsUpdate = true;
    this.g.setDrawRange(0, (n - 1) * K * 6);
  }
}

// a living ribbon of water led by the hand (the lessons): the front goes where it is led and the rest follows its path,
// thick in front and drawn out to nothing at the tail. let go(), it breaks up and falls
export class WaterRibbon extends WaterJet {
  constructor(magic, o = {}) { super(magic, { speed: 1, rate: 1, w0: o.w || 0.085, w1: o.w || 0.085, h0: o.w || 0.085, h1: o.w || 0.085, life: 9, dur: 1e9, foam: 0.02, maxPts: o.n || 34 }); this.round = true; this.mesh.material = magic.mat.ribbon ||= jetMaterial({ uTime: magic.mat.jet.uniforms.uTime }, 0.42); }
  gapAt() { return false; }
  _w(p) { const i = this.pts.indexOf(p), k = i / Math.max(1, this.pts.length - 1); return this.o.w0 * (0.02 + 0.98 * Math.sqrt(1 - k * k)) * (1 + 0.16 * Math.sin(this.t * 9 - i * 0.9)); }
  lead(at, dt) {
    const g = this.mg.game; this.t += dt; const h = this.pts[0];
    if (!h || h.p.distanceTo(at) > 0.075) { const d = h ? at.clone().sub(h.p) : new THREE.Vector3(), steps = Math.min(6, Math.max(1, Math.ceil(d.length() / 0.1))); for (let s = 1; s <= steps; s++) this.pts.unshift({ p: h ? h.p.clone().addScaledVector(d, s / steps) : at.clone(), v: d.clone().normalize(), age: 0.6, land: -1, ser: -(this.ser++) }); while (this.pts.length > this.M) this.pts.pop(); }
    else h.p.copy(at);
    if (this.pts.length && Math.random() < 0.5) { const p = this.pts[(Math.random() * this.pts.length) | 0]; g.particles.emit({ pos: p.p, count: 1, spread: 0.06, vel: p.v, velSpread: 0.4, life: [0.35, 0.6], size: [0.05, 0.02], color: 0xe6f6ff, alpha: [0.9, 0], sprite: 'drop', gravity: 8, exact: true }); }
    this._build();
  }
  // it comes apart: every bit of it drops and splashes
  letGo(push = null) {
    const g = this.mg.game; this.pts.forEach((p, i) => { if (i % 2) return; g.particles.emit({ pos: p.p, count: 3, spread: 0.08, vel: push || _up.clone().multiplyScalar(0.4), velSpread: 0.8, life: [0.6, 1], size: [0.14, 0.06], color: 0xd8f0ff, alpha: [0.95, 0.2], sprite: 'drop', gravity: 11, exact: true }); });
    if (this.pts[0]) this.mg.splash(this.pts[0].p.clone(), 0.5); this.pts.length = 0; this._build();
  }
  remove() { this.mg.game.scene.remove(this.mesh); this.g.dispose(); }
}
