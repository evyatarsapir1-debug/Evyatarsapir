// The Four Voices: the picture of Arin's awakening, made for ELEMENTS. A great seal opens on the ground beneath him, its
// four quarters answering one after another, each with its own emblem, colour and note (tide, stone, ember, gale). From
// each quarter a veil of light climbs and winds round the others, until the four close over him like a flower bud - and
// burst open. Stones lift off the ground while it gathers. Two light meshes and one small set of stones: the same cost
// on every frame, made (and their shaders built) with the world, so nothing is loaded when it begins.
import * as THREE from 'three';
import { clamp, damp, rand } from '../core/util.js';

const VOICES = [
  { el: 'water', c: new THREE.Color(0.16, 0.62, 1.0), f: 196.0, sprite: 'drop', snd: 'waterSoft' },
  { el: 'earth', c: new THREE.Color(0.42, 0.78, 0.2), f: 246.9, sprite: 'chip', snd: 'land' },
  { el: 'fire', c: new THREE.Color(1.0, 0.34, 0.07), f: 293.7, sprite: 'flame', snd: 'fireCast' },
  { el: 'air', c: new THREE.Color(0.95, 0.88, 0.66), f: 370.0, sprite: 'streak', snd: 'airJump' },
];
const STONES = 12, R = 2.7;
const VERT = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }';
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _z = new THREE.Vector3(0, 0, 1), _up = new THREE.Vector3(0, 1, 0);

export class FourVoices {
  constructor(game) {
    this.game = game; this.k = 0; this.lit = [0, 0, 0, 0]; this.t = 0; this.burst = 9; this.done = 0;
    const cols = VOICES.map((v) => v.c);
    const common = { transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide };
    this.U = { uT: { value: 0 }, uK: { value: 0 }, uLit: { value: new THREE.Vector4() }, uOpen: { value: 0 }, uC: { value: cols.map((c) => c.clone()) }, uE: { value: new THREE.Vector4(3, 3, 3, 3) } };   // uE: which element answers in each quarter
    // the seal: rims, hour marks and an emblem in each quarter, drawn by the shader (sharp at any distance, no picture)
    this.seal = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ ...common, uniforms: this.U, polygonOffset: true, polygonOffsetFactor: -6, polygonOffsetUnits: -6, vertexShader: VERT, fragmentShader: `
      uniform float uT, uK, uOpen; uniform vec4 uLit, uE; uniform vec3 uC[4]; varying vec2 vUv;
      float ln(float d, float w){ return smoothstep(w, 0.0, abs(d)) + 0.28 * smoothstep(w * 5.0, 0.0, abs(d)); }
      void main(){
        vec2 p = vUv * 2.0 - 1.0; float r = length(p); if (r > 1.0 || uK < 0.003) discard;
        float a = atan(p.y, p.x) / 6.28318 + 0.5, q = a * 4.0; int i = int(min(3.0, floor(q))); float f = fract(q);
        float lit = i == 0 ? uLit.x : i == 1 ? uLit.y : i == 2 ? uLit.z : uLit.w; vec3 c = i == 0 ? uC[0] : i == 1 ? uC[1] : i == 2 ? uC[2] : uC[3];
        float sweep = smoothstep(0.0, 0.12, lit * 1.12 - f);                       // the light runs along its quarter
        float gap = smoothstep(0.0, 0.03, f) * smoothstep(1.0, 0.97, f);
        float g = ln(r - 0.93, 0.012) + 0.7 * ln(r - 0.86, 0.006) + 0.8 * ln(r - 0.42, 0.009);
        float tk = abs(fract(a * 48.0 + uT * 0.12) - 0.5); g += 0.8 * smoothstep(0.36, 0.5, tk) * step(0.865, r) * step(r, 0.925);
        float ang = (f - 0.5) * 1.5708; vec2 e = vec2(r * sin(ang), r * cos(ang) - 0.64);   // the quarter's own frame, at its middle
        float m = 0.0; int el = int((i == 0 ? uE.x : i == 1 ? uE.y : i == 2 ? uE.z : uE.w) + 0.5);
        if (el == 0) { for (int k = 0; k < 3; k++) { float y = e.y + 0.09 - float(k) * 0.09 - 0.026 * sin(e.x * 26.0 + uT * 2.0 + float(k)); m += ln(y, 0.011) * smoothstep(0.19, 0.12, abs(e.x)); } }
        else if (el == 1) { float d = abs(e.x) * 0.9 + abs(e.y); m = ln(d - 0.15, 0.011) + ln(d - 0.075, 0.009); }
        else if (el == 2) { float w = 0.1 * sqrt(max(0.0, 1.0 - smoothstep(-0.14, 0.17, e.y))); m = ln(abs(e.x + 0.02 * sin(e.y * 24.0 - uT * 5.0)) - w, 0.012) * smoothstep(0.17, 0.13, abs(e.y)); }
        else { float rr = length(e), sp = fract(atan(e.y, e.x) / 6.28318 - rr * 9.0 + uT * 0.35); m = smoothstep(0.17, 0.0, abs(sp - 0.5)) * smoothstep(0.17, 0.13, rr); }
        g = (g + m * 1.25) * gap * sweep + 0.1 * sweep * smoothstep(0.25, 0.9, r);
        g += uOpen * 1.6 * exp(-pow((r - (1.0 - uOpen)) * 9.0, 2.0));              // a ring of light racing outwards
        gl_FragColor = vec4(mix(c, vec3(1.0), 0.18 * m) * g * 1.7 * uK, 1.0); }` }));
    this.seal.renderOrder = 4;
    // the veils: one open bell of light, its four coloured bands winding upwards
    const geo = new THREE.CylinderGeometry(1, 1, 1, 40, 14, true); geo.translate(0, 0.5, 0);
    this.veil = new THREE.Mesh(geo, new THREE.ShaderMaterial({ ...common, uniforms: this.U,
      vertexShader: `uniform float uK, uOpen, uT; varying vec2 vUv; varying float vN;
        void main(){ vUv = uv; float h = uv.y, bud = mix(1.25, 0.16, smoothstep(0.0, 1.0, h)) + 0.5 * sin(h * 3.1416) * 0.75;
          float rad = bud * (1.0 + uOpen * (0.8 + 3.2 * h)); vec3 p = vec3(position.x * rad, position.y * 3.3 * (1.0 - 0.45 * uOpen), position.z * rad);
          vec4 mv = modelViewMatrix * vec4(p, 1.0); vec3 n = normalize(normalMatrix * vec3(position.x, 0.25, position.z)); vN = abs(dot(n, normalize(-mv.xyz))); gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform float uT, uK, uOpen; uniform vec4 uLit; uniform vec3 uC[4]; varying vec2 vUv; varying float vN;
        float h1(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n2(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h1(i), h1(i + vec2(1,0)), f.x), mix(h1(i + vec2(0,1)), h1(i + vec2(1,1)), f.x), f.y); }
        void main(){ if (uK < 0.003) discard; float q = fract(vUv.x + vUv.y * 0.55 - uT * 0.11) * 4.0; int i = int(min(3.0, floor(q))); float f = fract(q);
          float lit = i == 0 ? uLit.x : i == 1 ? uLit.y : i == 2 ? uLit.z : uLit.w; vec3 c = i == 0 ? uC[0] : i == 1 ? uC[1] : i == 2 ? uC[2] : uC[3];
          float top = lit * uK * 1.15, band = pow(max(0.0, sin(f * 3.1416)), 2.4), fl = 0.45 + 0.75 * n2(vec2(q * 5.0, vUv.y * 7.0 - uT * 3.2));
          float body = smoothstep(top, top - 0.3, vUv.y) * smoothstep(0.0, 0.07, vUv.y), rim = smoothstep(0.07, 0.0, abs(vUv.y - top + 0.1)) * step(0.02, top);
          float edge = mix(1.0, 0.35, vN);                                        // clearer in front, so the hero is always seen through it
          gl_FragColor = vec4(c * (band * fl * body * 0.75 + rim * band * 0.9) * edge * (1.0 - uOpen) * smoothstep(0.0, 0.2, uK), 1.0); }` }));
    this.veil.frustumCulled = false; this.veil.renderOrder = 8;
    this.stones = new THREE.InstancedMesh(game.magic.rockGeos[2], game.magic.rockMat, STONES); this.stones.frustumCulled = false; this.stones.castShadow = false;
    this.S = Array.from({ length: STONES }, (_, i) => ({ a: i / STONES * Math.PI * 2 + rand(-0.2, 0.2), r: rand(1.5, 2.6), s: rand(0.05, 0.14), h: rand(0.5, 1.7), w: rand(0.5, 1.6), v: 0, y: 0 }));
    for (const m of this.meshes()) { m.visible = false; game.scene.add(m); } this.seal.visible = this.veil.visible = false;
  }
  meshes() { return [this.stones]; }
  begin(pos) {
    this.set(); this.lit = [0, 0, 0, 0]; this.rung = 0; this.k = 0; this.burst = 9; this.on = true; this.t = 0; for (const s of this.S) { s.y = 0; s.v = 0; }
    this.place(pos); this.game.audio.play('gong', pos, 0.6);
  }
  // only the elements he has learned answer: at first the air alone fills the whole seal (no stones, no fire), and every
  // new teacher adds a quarter of its own
  set() {
    const E = this.game.progress?.el || {}; let have = [0, 1, 2, 3].filter((i) => E[VOICES[i].el]?.learned); if (!have.length) have = [3];
    this.map = [0, 1, 2, 3].map((i) => (have.includes(i) ? i : have[i % have.length])); this.earth = have.includes(1);
    this.U.uE.value.fromArray(this.map); this.map.forEach((v, i) => { const c = this.U.uC.value[i].copy(VOICES[v].c); if (v === 3 && i % 2) c.setRGB(0.5, 0.82, 1.0); });   // (air: pale gold and sky blue in turn)
  }
  place(pos) {
    const g = this.game, gy = g.collision.groundAt(pos.x, pos.z, pos.y + 0.6), n = g.terrain.normalAt(pos.x, pos.z);
    this.y = pos.y - gy > 3 ? pos.y - 0.05 : gy + 0.06;                          // high in the air the seal opens under his feet
    const flat = Math.abs(gy - g.terrain.heightAt(pos.x, pos.z)) > 0.15 || pos.y - gy > 3;   // on a floor: level; on the land: along the slope
    this.seal.position.set(pos.x, this.y, pos.z); this.seal.quaternion.setFromUnitVectors(_z, flat ? _up : n); this.at = new THREE.Vector3(pos.x, this.y, pos.z);
  }
  // w: how far the awakening has come (0..1)
  gather(w, dt, pos) {
    const g = this.game, P = g.particles; if (!this.on) this.begin(pos); if (!this.at || pos.distanceTo(this.at) > 0.05) this.place(pos);
    this.k = Math.max(this.k, clamp(w * 1.5, 0, 1));
    VOICES.forEach((V0, i) => { const V = VOICES[this.map[i]];
      const s0 = 0.05 + i * 0.17; this.lit[i] = clamp((w - s0) / 0.24, 0, 1);
      if (w >= s0 && this.rung === i) {   // this voice answers: its note, and its element rising from its own quarter
        this.rung++; const a = -(i + 0.5) / 4 * Math.PI * 2 + Math.PI, at = new THREE.Vector3(pos.x + Math.cos(a) * R * 0.66, this.y + 0.1, pos.z + Math.sin(a) * R * 0.66);
        if (g.audio.ready) { g.audio._tone?.({ type: 'triangle', f: V0.f, dur: 2.6, vol: 0.09, attack: 0.05, pos: at }); g.audio._tone?.({ type: 'sine', f: V0.f * 2.01, dur: 1.8, vol: 0.035, attack: 0.1, delay: 0.06, pos: at }); } g.audio.play(V.snd, at, 0.7);
        P.emit({ pos: at, count: 16, spread: 0.35, velSpread: 0.6, vel: new THREE.Vector3(0, 2.6, 0), life: [0.5, 1.0], size: V.el === 'fire' ? [0.55, 0.1] : V.el === 'earth' ? [0.09, 0.05] : [0.14, 0.3], color: V.el === 'earth' ? 0x9a8a6a : V.c, intensity: V.el === 'earth' ? 1 : 2, alpha: [0.9, 0], sprite: V.sprite, add: V.el === 'fire', gravity: V.el === 'air' ? -1 : 4, swirl: V.el === 'air' ? 8 : 1.5, swirlC: pos });
        if (g.cam) g.cam.shake = Math.max(g.cam.shake, 0.06 + i * 0.03);
      }
    });
    this._w = w;
  }
  open() { if (!this.on) return; this.burst = 0; this.lit = [1, 1, 1, 1]; this.k = 1; for (const s of this.S) s.v = rand(3, 6); }
  stop() { this.on = false; }   // broken off (the hero fell)
  update(dt, active, pos) {
    if (!this.on && this.k < 0.004) { for (const m of this.meshes()) m.visible = false; return; }
    this.t += dt; this.burst += dt; const open = this.burst < 9 ? clamp(this.burst / 0.75, 0, 1) : 0;
    if (this.burst < 9 && this.burst > 1.1) this.on = false;
    if (!this.on) this.k = damp(this.k, 0, 2.2, dt);
    const U = this.U; U.uT.value = this.t; U.uK.value = this.k; U.uOpen.value = 1 - Math.pow(1 - open, 3); U.uLit.value.fromArray(this.lit);
    const at = this.at; this.seal.scale.setScalar(R * (1 + 0.5 * U.uOpen.value)); this.seal.visible = false;   // (no drawn circle and no bud of light closing over him any more: only wind, dust and light on his skin)
    this.veil.visible = false; this.veil.position.set(pos.x, this.y, pos.z);
    // the stones: they tremble, lift and circle; at the burst they are flung out and fall back
    const lift = this.burst < 9 ? 0 : clamp(((this._w || 0) - 0.35) / 0.6, 0, 1); this.stones.visible = this.earth && (lift > 0.01 || this.burst < 1.1) && this.on;
    if (this.stones.visible) {
      this.S.forEach((s, i) => {
        if (this.burst < 9) { s.v -= 13 * dt; s.y = Math.max(0, s.y + s.v * dt); } else s.y = damp(s.y, lift * s.h + Math.sin(this.t * 2 + i) * 0.05 * lift, 3, dt);
        const a = s.a + this.t * 0.35 * s.w * (0.3 + lift), r = s.r + (this.burst < 9 ? this.burst * 6 : -0.5 * lift);
        const sc = s.s * (this.burst < 9 ? Math.max(0.001, 1 - this.burst / 1.1) : Math.min(1, lift * 6));
        _m.compose(_p.set(at.x + Math.cos(a) * r, this.y + s.y, at.z + Math.sin(a) * r), _q.setFromEuler(_e.set(this.t * s.w + i, this.t * 0.7 * s.w, i)), _s.setScalar(sc)); this.stones.setMatrixAt(i, _m);
      });
      this.stones.instanceMatrix.needsUpdate = true;
    }
  }
}
