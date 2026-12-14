// Particle engine for all elemental effects, weather details and ambience: thousands of soft sprites (flames, smoke,
// sparks, droplets, mist, dust, leaves, ice crystals, rock chips) with per-particle colour/size/alpha curves, drag,
// gravity, swirl and ground bounce. Two batches: additive (fire, energy, lightning glow) and alpha-blended (smoke, water,
// dust, leaves). Each batch is one draw call.
import * as THREE from 'three';

const SPRITE = { glow: 0, smoke: 1, flame: 2, spark: 3, drop: 4, leaf: 5, dust: 6, ring: 7, crystal: 8, chip: 9, streak: 10, swirl: 11 };
export { SPRITE };
const _c0 = new THREE.Color(), _c1 = new THREE.Color();

class Batch {
  constructor(max, additive, atlas, scene) {
    this.max = max; this.n = 0;
    this.P = new Float32Array(max * 3); this.V = new Float32Array(max * 3);
    this.life = new Float32Array(max); this.maxLife = new Float32Array(max);
    this.s0 = new Float32Array(max); this.s1 = new Float32Array(max);
    this.c0 = new Float32Array(max * 3); this.c1 = new Float32Array(max * 3);
    this.a0 = new Float32Array(max); this.a1 = new Float32Array(max);
    this.rot = new Float32Array(max); this.rotV = new Float32Array(max); this.spr = new Float32Array(max);
    this.drag = new Float32Array(max); this.grav = new Float32Array(max); this.swirl = new Float32Array(max); this.bounce = new Uint8Array(max);
    this.sx = new Float32Array(max); this.sz = new Float32Array(max);
    const g = new THREE.BufferGeometry();
    this.aPos = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.aCol = new THREE.BufferAttribute(new Float32Array(max * 4), 4).setUsage(THREE.DynamicDrawUsage);
    this.aSz = new THREE.BufferAttribute(new Float32Array(max * 3), 3).setUsage(THREE.DynamicDrawUsage); // size, rot, sprite
    g.setAttribute('position', this.aPos); g.setAttribute('aCol', this.aCol); g.setAttribute('aSz', this.aSz);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e7);
    this.mat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, blending: additive ? THREE.AdditiveBlending : THREE.NormalBlending,
      uniforms: { tAtlas: { value: atlas }, uScale: { value: 600 }, uFogColor: { value: new THREE.Color() }, uFogDensity: { value: 0 } },
      vertexShader: `attribute vec4 aCol; attribute vec3 aSz; uniform float uScale; varying vec4 vCol; varying float vRot; varying float vSpr; varying float vDist;
        void main(){ vCol = aCol; vRot = aSz.y; vSpr = aSz.z; vec4 mv = modelViewMatrix * vec4(position, 1.0); vDist = -mv.z;
          gl_PointSize = aSz.x * uScale / max(0.1, -mv.z); gl_Position = projectionMatrix * mv; if (aCol.a <= 0.001) gl_Position = vec4(2.0, 2.0, 2.0, 1.0); }`,
      fragmentShader: `uniform sampler2D tAtlas; uniform vec3 uFogColor; uniform float uFogDensity; varying vec4 vCol; varying float vRot; varying float vSpr; varying float vDist;
        void main(){ vec2 c = gl_PointCoord - 0.5; float s = sin(vRot), co = cos(vRot); c = vec2(c.x * co - c.y * s, c.x * s + c.y * co) + 0.5;
          vec2 cell = vec2(mod(vSpr, 4.0), floor(vSpr / 4.0)); vec4 t = texture2D(tAtlas, (cell + clamp(c, 0.0, 1.0)) / 4.0);
          ${additive ? 'float fog = exp(-uFogDensity * uFogDensity * vDist * vDist); gl_FragColor = vec4(vCol.rgb * t.rgb * t.a * vCol.a * fog, 1.0);' : 'float fog = 1.0 - exp(-uFogDensity * uFogDensity * vDist * vDist); gl_FragColor = vec4(mix(vCol.rgb * t.rgb, uFogColor, fog), t.a * vCol.a);'}
        }`,
    });
    this.points = new THREE.Points(g, this.mat); this.points.frustumCulled = false; this.points.renderOrder = additive ? 6 : 5; scene.add(this.points);
  }
  spawn() { if (this.n >= this.max) return -1; return this.n++; }
  kill(i) {
    const j = --this.n; if (i === j) return;
    const cp3 = (a) => { a[i * 3] = a[j * 3]; a[i * 3 + 1] = a[j * 3 + 1]; a[i * 3 + 2] = a[j * 3 + 2]; };
    cp3(this.P); cp3(this.V); cp3(this.c0); cp3(this.c1);
    for (const a of [this.life, this.maxLife, this.s0, this.s1, this.a0, this.a1, this.rot, this.rotV, this.spr, this.drag, this.grav, this.swirl, this.bounce, this.sx, this.sz]) a[i] = a[j];
  }
  update(dt, ground, wind) {
    const P = this.P, V = this.V;
    for (let i = this.n - 1; i >= 0; i--) {
      this.life[i] += dt; if (this.life[i] >= this.maxLife[i]) { this.kill(i); continue; }
      const k = i * 3, dr = Math.exp(-this.drag[i] * dt);
      V[k] = V[k] * dr + wind.x * dt * this.drag[i] * 0.3; V[k + 1] = V[k + 1] * dr - this.grav[i] * dt; V[k + 2] = V[k + 2] * dr + wind.z * dt * this.drag[i] * 0.3;
      if (this.swirl[i]) { const dx = P[k] - this.sx[i], dz = P[k + 2] - this.sz[i], s = this.swirl[i] * dt; V[k] += -dz * s; V[k + 2] += dx * s; }
      P[k] += V[k] * dt; P[k + 1] += V[k + 1] * dt; P[k + 2] += V[k + 2] * dt;
      if (this.bounce[i]) { const g = ground(P[k], P[k + 2]); if (P[k + 1] < g + 0.03) { P[k + 1] = g + 0.03; V[k + 1] = Math.abs(V[k + 1]) * 0.3; V[k] *= 0.6; V[k + 2] *= 0.6; } }
      this.rot[i] += this.rotV[i] * dt;
    }
    const pa = this.aPos.array, ca = this.aCol.array, sa = this.aSz.array;
    for (let i = 0; i < this.n; i++) {
      const t = this.life[i] / this.maxLife[i], k = i * 3, q = i * 4;
      pa[k] = P[k]; pa[k + 1] = P[k + 1]; pa[k + 2] = P[k + 2];
      ca[q] = this.c0[k] + (this.c1[k] - this.c0[k]) * t; ca[q + 1] = this.c0[k + 1] + (this.c1[k + 1] - this.c0[k + 1]) * t; ca[q + 2] = this.c0[k + 2] + (this.c1[k + 2] - this.c0[k + 2]) * t;
      const fin = Math.min(1, this.life[i] / Math.min(0.08, this.maxLife[i] * 0.2));
      ca[q + 3] = (this.a0[i] + (this.a1[i] - this.a0[i]) * t) * fin;
      sa[k] = this.s0[i] + (this.s1[i] - this.s0[i]) * t; sa[k + 1] = this.rot[i]; sa[k + 2] = this.spr[i];
    }
    for (let i = this.n; i < Math.min(this.max, this.n + 64); i++) ca[i * 4 + 3] = 0;
    this.aPos.needsUpdate = this.aCol.needsUpdate = this.aSz.needsUpdate = true;
    this.points.geometry.setDrawRange(0, this.n);
  }
}

export class Particles {
  constructor(game) {
    this.game = game; const atlas = game.textures.get('sprites'), q = game.settings.quality;
    const max = q === 'low' ? 3000 : q === 'medium' ? 6000 : 10000;
    this.add = new Batch(max, true, atlas, game.scene);
    this.alpha = new Batch(max, false, atlas, game.scene);
    this.wind = new THREE.Vector3();
    this.mul = q === 'low' ? 0.5 : q === 'medium' ? 0.8 : 1;
  }
  get points() { return [this.add.points, this.alpha.points]; }
  // o: { pos, vel, spread, velSpread, count, life:[a,b], size:[s0,s1], color, color1, alpha:[a0,a1], sprite, drag, gravity, add, rotV, swirl, swirlC, bounce, radius }
  emit(o) {
    const B = o.add ? this.add : this.alpha, n = Math.max(1, Math.round((o.count || 1) * (o.exact ? 1 : this.mul)));
    _c0.set(o.color ?? 0xffffff); _c1.set(o.color1 ?? o.color ?? 0xffffff);
    if (o.intensity) { _c0.multiplyScalar(o.intensity); _c1.multiplyScalar(o.intensity1 ?? o.intensity); }
    const sp = o.spread || 0, vs = o.velSpread || 0, L = o.life || [1, 1], S = o.size || [0.3, 0.3], A = o.alpha || [1, 0], r = o.radius || 0;
    for (let c = 0; c < n; c++) {
      const i = B.spawn(); if (i < 0) return; const k = i * 3;
      let ox = (Math.random() - 0.5) * 2 * sp, oy = (Math.random() - 0.5) * 2 * sp, oz = (Math.random() - 0.5) * 2 * sp;
      if (r) { const a = Math.random() * Math.PI * 2; ox += Math.cos(a) * r; oz += Math.sin(a) * r; }
      B.P[k] = o.pos.x + ox; B.P[k + 1] = o.pos.y + oy; B.P[k + 2] = o.pos.z + oz;
      const v = o.vel || _zero;
      B.V[k] = v.x + (Math.random() - 0.5) * 2 * vs; B.V[k + 1] = v.y + (Math.random() - 0.5) * 2 * vs; B.V[k + 2] = v.z + (Math.random() - 0.5) * 2 * vs;
      if (o.radial) { const len = Math.hypot(ox, oy, oz) || 1; B.V[k] += ox / len * o.radial; B.V[k + 1] += oy / len * o.radial; B.V[k + 2] += oz / len * o.radial; }
      if (o.velFn) o.velFn(B.V, k, ox, oy, oz);
      B.life[i] = 0; B.maxLife[i] = L[0] + Math.random() * (L[1] - L[0]);
      const sj = o.sizeJitter ?? 0.3, sm = 1 + (Math.random() - 0.5) * 2 * sj; B.s0[i] = S[0] * sm; B.s1[i] = S[1] * sm;
      B.c0[k] = _c0.r; B.c0[k + 1] = _c0.g; B.c0[k + 2] = _c0.b; B.c1[k] = _c1.r; B.c1[k + 1] = _c1.g; B.c1[k + 2] = _c1.b;
      B.a0[i] = A[0]; B.a1[i] = A[1];
      B.rot[i] = Math.random() * Math.PI * 2; B.rotV[i] = (Math.random() - 0.5) * 2 * (o.rotV ?? 1);
      B.spr[i] = SPRITE[o.sprite || 'glow'] ?? 0; B.drag[i] = o.drag ?? 1; B.grav[i] = o.gravity ?? 0; B.bounce[i] = o.bounce ? 1 : 0;
      B.swirl[i] = o.swirl || 0; if (o.swirlC) { B.sx[i] = o.swirlC.x; B.sz[i] = o.swirlC.z; } else { B.sx[i] = o.pos.x; B.sz[i] = o.pos.z; }
    }
  }
  update(dt) {
    const g = this.game, ground = (x, z) => g.terrain.heightAt(x, z), fog = g.scene.fog;
    const w = g.sky.cur.wind; this.wind.set(w * 3, 0, w * 1.2);
    const scale = g.renderer.domElement.height / (2 * Math.tan((g.camera.fov * Math.PI / 180) / 2));
    for (const B of [this.add, this.alpha]) { B.update(dt, ground, this.wind); B.mat.uniforms.uScale.value = scale; B.mat.uniforms.uFogColor.value.copy(fog.color); B.mat.uniforms.uFogDensity.value = fog.density; }
  }
}
const _zero = new THREE.Vector3();
