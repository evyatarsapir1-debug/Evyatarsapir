// Water: the lake (real planar reflections of the world, refraction-like depth colouring from the terrain heights,
// sun glints, shoreline foam, ripples from footsteps and spells), the stream on the heights (flowing surface) and the
// Silverfall waterfall (animated falling sheet + foam pool; mist/spray particles come from the particle system).
import * as THREE from 'three';
import { Reflector } from 'three/addons/objects/Reflector.js';
import { PLACES, WORLD_HALF, coastZ } from './layout.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const MAX_RIPPLES = 12;
const common = `
  uniform sampler2D tNormal, tHeight; uniform float uTime, uHalf, uFogDensity; uniform vec3 uSun, uSunCol, uFogColor, uCamPos, uDeep, uShallow, uSkyCol;
  uniform vec4 uRip[${MAX_RIPPLES}];
  float terrainH(vec2 xz){ vec2 uv = (xz + uHalf) / (2.0 * uHalf); vec2 ts = vec2(textureSize(tHeight, 0)); vec2 p = uv * ts - 0.5; vec2 f = fract(p); ivec2 i = ivec2(floor(p));
    float a = texelFetch(tHeight, clamp(i, ivec2(0), ivec2(ts) - 1), 0).r, b = texelFetch(tHeight, clamp(i + ivec2(1,0), ivec2(0), ivec2(ts) - 1), 0).r;
    float c = texelFetch(tHeight, clamp(i + ivec2(0,1), ivec2(0), ivec2(ts) - 1), 0).r, d = texelFetch(tHeight, clamp(i + ivec2(1,1), ivec2(0), ivec2(ts) - 1), 0).r;
    return mix(mix(a, b, f.x), mix(c, d, f.x), f.y); }
  vec3 waterNormal(vec2 p, vec2 flow){
    vec3 n1 = texture2D(tNormal, p * 0.045 + flow * uTime * 0.6 + vec2(uTime * 0.012, uTime * 0.008)).xyz * 2.0 - 1.0;
    vec3 n2 = texture2D(tNormal, p * 0.11 + flow * uTime * 1.1 - vec2(uTime * 0.017, -uTime * 0.011)).xyz * 2.0 - 1.0;
    vec3 n3 = texture2D(tNormal, p * 0.6 + flow * uTime * 2.0 + vec2(uTime * 0.04, uTime * 0.03)).xyz * 2.0 - 1.0;
    vec3 n = vec3(n1.xy + n2.xy + n3.xy * 0.5, n1.z * n2.z * 2.0);
    // ripples (expanding rings)
    for (int i = 0; i < ${MAX_RIPPLES}; i++) { vec4 r = uRip[i]; if (r.w <= 0.0) continue; float age = uTime - r.z; if (age < 0.0 || age > 4.0) continue;
      vec2 d = p - r.xy; float dist = length(d); float rad = age * 3.2; float ring = exp(-pow((dist - rad) * 1.6, 2.0)) * r.w * (1.0 - age / 4.0);
      n.xy += normalize(d + 0.0001) * sin((dist - rad) * 9.0) * ring * 2.5; }
    return normalize(vec3(n.x, n.z * 3.0, n.y));
  }`;

const LakeShader = {
  uniforms: {
    color: { value: null }, tDiffuse: { value: null }, textureMatrix: { value: null },
    tNormal: { value: null }, tHeight: { value: null }, uTime: { value: 0 }, uHalf: { value: WORLD_HALF }, uFogDensity: { value: 0.0006 },
    uSun: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color(1, 1, 1) }, uFogColor: { value: new THREE.Color() }, uCamPos: { value: new THREE.Vector3() },
    uDeep: { value: new THREE.Color(0.02, 0.09, 0.11) }, uShallow: { value: new THREE.Color(0.12, 0.3, 0.28) }, uSkyCol: { value: new THREE.Color(0.6, 0.7, 0.8) }, uZenith: { value: new THREE.Color(0.25, 0.45, 0.75) },
    uRip: { value: Array.from({ length: MAX_RIPPLES }, () => new THREE.Vector4()) }, uReflect: { value: 1 },
  },
  vertexShader: `uniform mat4 textureMatrix; varying vec4 vUvR; varying vec3 vW;
    void main(){ vUvR = textureMatrix * vec4(position, 1.0); vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }`,
  fragmentShader: `uniform sampler2D tDiffuse; uniform float uReflect; uniform vec3 uZenith; varying vec4 vUvR; varying vec3 vW; ${common}
    void main(){
      vec3 N = waterNormal(vW.xz, vec2(0.0));
      vec3 V = normalize(uCamPos - vW); float dist = length(uCamPos - vW);
      float depth = max(0.0, vW.y - terrainH(vW.xz));
      // reflection (planar mirror, distorted by the waves)
      vec4 uv = vUvR; uv.xy += N.xz * 1.6 * min(1.0, 30.0 / (dist + 10.0)) * uv.w * 0.06;
      float fres0 = pow(1.0 - max(dot(V, N), 0.0), 3.0);
      vec3 refl = mix(mix(uZenith, uSkyCol, fres0) * 0.75, texture2DProj(tDiffuse, uv).rgb, uReflect);
      float fres = 0.02 + 0.98 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
      vec3 water = mix(uShallow, uDeep, 1.0 - exp(-depth * vec3(0.42, 0.26, 0.2)));   // (red fades first with depth, then green: clear shallows, deep blue-green)
      water += uShallow * 0.35 * pow(max(dot(-V, uSun), 0.0), 4.0) * smoothstep(0.0, 0.6, N.y) * max(uSun.y, 0.0);   // sun through the water when looking towards it
      // light scattered in the water
      water *= 0.5 + 0.5 * max(uSun.y, 0.0);
      vec3 col = mix(water, refl, clamp(fres * mix(0.85, 1.05, uReflect) + 0.06, 0.0, 1.0));
      vec3 H = normalize(uSun + V); float spec = pow(max(dot(N, H), 0.0), 480.0) * 6.0 + pow(max(dot(N, H), 0.0), 60.0) * 0.25;
      col += uSunCol * spec * smoothstep(-0.05, 0.1, uSun.y);
      // shoreline foam
      float fn = texture2D(tNormal, vW.xz * 0.35 + uTime * 0.03).r;
      float foam = smoothstep(0.6, 0.0, depth) * smoothstep(0.45, 0.75, fn + sin(depth * 12.0 - uTime * 2.0) * 0.15);
      col = mix(col, vec3(0.9) * (0.4 + 0.6 * max(uSun.y, 0.1)), foam * 0.7);
      float alpha = clamp(mix(0.25, 1.0, smoothstep(0.0, 2.2, depth)) + fres * 0.5 + foam, 0.0, 1.0);
      float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist);
      col = mix(col, uFogColor, fog);
      gl_FragColor = vec4(col, alpha);
    }`,
};

export class Water {
  constructor(game) {
    this.game = game; const scene = game.scene, T = game.textures, tn = T.get('waterNormal');
    this.ripples = []; this.ripI = 0; this.time = 0;
    const q = game.settings.quality;
    const L = PLACES.lake, geo = new THREE.CircleGeometry(L.r * 1.45, 96);
    const res = q === 'high' ? 1024 : q === 'medium' ? 512 : 256;
    const lake = this.lake = new Reflector(geo, { textureWidth: res, textureHeight: res, clipBias: 0.003, shader: LakeShader, multisample: 0 });
    lake.rotation.x = -Math.PI / 2; lake.position.set(L.x, 0, L.z);
    const U = this.U = lake.material.uniforms;
    U.tNormal.value = tn; U.tHeight.value = game.terrain.heightTex; U.uReflect.value = q === 'low' || game.input?.isTouch ? 0 : 1;   // phones: no second render of the world for the mirror
    lake.material.transparent = true; lake.material.depthWrite = true;
    lake.renderOrder = 2;
    // the reflection skips the grass and particles (much cheaper, and invisible in waves anyway)
    const orig = lake.onBeforeRender, self = this;
    lake.onBeforeRender = function (r, s, c) {
      if (q === 'low' || game.input?.isTouch || self._skip) return;
      self._skip = true; const hidden = game.reflectionHide?.() || [];
      // the mirror reuses this frame's shadow map (it was just drawn for the main view) instead of drawing it again
      const SM = r.shadowMap, au = SM.autoUpdate, nu = SM.needsUpdate; SM.autoUpdate = false; SM.needsUpdate = false;
      try { orig.call(this, r, s, c); } finally { SM.autoUpdate = au; SM.needsUpdate = nu; }
      for (const o of hidden) o.visible = true; self._skip = false;
    };
    scene.add(lake);
    this._ocean(scene);
    this._stream(scene, tn);
    this._waterfall(scene);
  }
  // the great southern sea: one wide sheet out to the horizon (the lake's shading, without the mirror), and near the
  // camera a moving sheet of real waves that rises with the weather (a storm throws metres-high swells)
  _ocean(scene) {
    const U = this.U, shared = {}; for (const k in U) shared[k] = U[k];
    const frag = LakeShader.fragmentShader.replace('float depth = max(0.0, vW.y - terrainH(vW.xz));',
      'float depth = max(0.0, vW.y - terrainH(vW.xz)); depth = max(depth, smoothstep(480.0, 560.0, max(abs(vW.x), abs(vW.z))) * 30.0);');
    const mat = new THREE.ShaderMaterial({ uniforms: { ...shared, uReflect: { value: 0 }, textureMatrix: { value: new THREE.Matrix4() }, tDiffuse: { value: null } }, vertexShader: LakeShader.vertexShader, fragmentShader: frag, transparent: true });
    // the sea all around the wide world (south of the valley, and everywhere outside it: the polar sea, the eastern sea,
    // the rivers and lakes, all at sea level; the land hides it wherever the ground is higher)
    const rect = (x0, x1, z0, z1) => { const g = new THREE.PlaneGeometry(x1 - x0, z1 - z0); g.rotateX(-Math.PI / 2); g.translate((x0 + x1) / 2, 0, (z0 + z1) / 2); return g; };
    const E = 6000, parts = [rect(-E, E, 212, E), rect(-E, E, -E, -500), rect(-E, -500, -500, 212), rect(500, E, -500, 212)];
    const geo = mergeGeometries(parts);
    this.ocean = new THREE.Mesh(geo, mat); this.ocean.renderOrder = 2; this.ocean.frustumCulled = false; scene.add(this.ocean);
    // storm waves (a 2 m grid around the camera; the sum of a few long swells, the same in JS for floating things)
    this.waveU = { uAmp: { value: 0 }, uWT: { value: 0 }, uFlash: { value: 0 } };
    const wg = new THREE.PlaneGeometry(300, 300, 150, 150); wg.rotateX(-Math.PI / 2);
    const WAVE = `float wv(vec2 p, float t, out vec2 d){ float h = 0.0; d = vec2(0.0);
        vec2 k1 = vec2(0.075, 0.032); float a1 = sin(dot(p, k1) + t * 1.05); h += a1; d += k1 * cos(dot(p, k1) + t * 1.05);
        vec2 k2 = vec2(-0.048, 0.088); h += sin(dot(p, k2) + t * 1.35) * 0.6; d += k2 * cos(dot(p, k2) + t * 1.35) * 0.6;
        vec2 k3 = vec2(0.15, -0.11); h += sin(dot(p, k3) + t * 2.1) * 0.28; d += k3 * cos(dot(p, k3) + t * 2.1) * 0.28;
        vec2 k4 = vec2(0.23, 0.19); h += sin(dot(p, k4) + t * 2.8) * 0.14; d += k4 * cos(dot(p, k4) + t * 2.8) * 0.14;
        return h; }`;
    this.wavesMat = new THREE.ShaderMaterial({
      transparent: true, uniforms: { ...shared, ...this.waveU },
      vertexShader: `uniform float uAmp, uWT; varying vec3 vW; varying vec3 vNw; varying float vH; ${WAVE}
        void main(){ vec4 w = modelMatrix * vec4(position, 1.0); float e = 1.0 - smoothstep(95.0, 148.0, length(position.xz));
          vec2 d; float h = wv(w.xz, uWT, d); float a = uAmp * e;
          w.y = h * a - uAmp * 1.25 * (1.0 - e); vH = h * e; vW = w.xyz; vNw = normalize(vec3(-d.x * a, 1.0, -d.y * a));
          gl_Position = projectionMatrix * viewMatrix * w; }`,
      fragmentShader: `uniform float uFlash; varying vec3 vNw; varying float vH; ${common}
        varying vec3 vW;
        void main(){
          vec3 N = normalize(vNw + waterNormal(vW.xz, vec2(0.0)) * vec3(0.35, 0.0, 0.35));
          vec3 V = normalize(uCamPos - vW); float dist = length(uCamPos - vW);
          float fres = 0.03 + 0.97 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
          vec3 deep = uDeep * 1.6 + vec3(0.0, 0.015, 0.02), crest = uShallow * 1.4;
          vec3 col = mix(deep, crest, smoothstep(0.2, 1.6, vH));
          col += crest * 0.6 * smoothstep(0.6, 1.7, vH) * pow(max(dot(-V, uSun), 0.0), 3.0);   // light through the thin wave tops
          col = mix(col, uSkyCol * 0.8, clamp(fres, 0.0, 1.0));
          vec3 H = normalize(uSun + V); col += uSunCol * pow(max(dot(N, H), 0.0), 120.0) * 1.5 * smoothstep(-0.05, 0.1, uSun.y);
          float fn = texture2D(tNormal, vW.xz * 0.08 + uTime * 0.02).r;
          float fn2 = texture2D(tNormal, vW.xz * 0.23 - uTime * 0.03).g;
          float foam = smoothstep(1.5, 2.0, vH + fn * 0.35) * smoothstep(0.42, 0.72, fn2);   // white only on the breaking crests
          col = mix(col, vec3(0.8, 0.86, 0.92) * (0.3 + 0.7 * max(uSun.y, 0.12)), foam * 0.6);
          col += vec3(0.5, 0.6, 0.8) * uFlash * 0.35;
          float fog = 1.0 - exp(-uFogDensity * uFogDensity * dist * dist); col = mix(col, uFogColor, fog);
          gl_FragColor = vec4(col, 0.97);
        }`,
    });
    this.waves = new THREE.Mesh(wg, this.wavesMat); this.waves.renderOrder = 2; this.waves.frustumCulled = false; this.waves.visible = false; scene.add(this.waves);
    this.storm = 0; this.stormTarget = 0;
  }
  // the height of the storm sea at (x, z) right now (matches the shader)
  waveH(x, z) {
    const t = this.waveU.uWT.value, a = this.waveU.uAmp.value; if (a <= 0) return 0;
    const f = (kx, kz, w, A) => Math.sin(x * kx + z * kz + t * w) * A;
    return a * (f(0.075, 0.032, 1.05, 1) + f(-0.048, 0.088, 1.35, 0.6) + f(0.15, -0.11, 2.1, 0.28) + f(0.23, 0.19, 2.8, 0.14));
  }
  // swells: 0 calm .. 1 a full storm (eased)
  setSea(k) { this.stormTarget = k; }
  isSea(x, z) { return z > coastZ(x) - 10; }
  ripple(x, z, strength = 1) {
    const r = this.U.uRip.value[this.ripI]; this.ripI = (this.ripI + 1) % MAX_RIPPLES;
    r.set(x, z, this.time, strength);
  }
  _stream(scene, tn) {
    const pts = this.game.terrain.streamPts, pos = [], uv = [], idx = [];
    // densify the polyline
    const P = []; for (let i = 0; i < pts.length - 1; i++) for (let k = 0; k < 8; k++) { const t = k / 8; P.push([pts[i][0] + (pts[i + 1][0] - pts[i][0]) * t, pts[i][1] + (pts[i + 1][1] - pts[i][1]) * t, pts[i][2] + (pts[i + 1][2] - pts[i][2]) * t]); }
    P.push(pts[pts.length - 1]);
    let acc = 0;
    for (let i = 0; i < P.length; i++) {
      const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], dx = b[0] - a[0], dz = b[1] - a[1], l = Math.hypot(dx, dz) || 1, nx = -dz / l, nz = dx / l, w = 4.2;
      if (i > 0) acc += Math.hypot(P[i][0] - P[i - 1][0], P[i][1] - P[i - 1][1]);
      pos.push(P[i][0] + nx * w, P[i][2], P[i][1] + nz * w, P[i][0] - nx * w, P[i][2], P[i][1] - nz * w); uv.push(0, acc, 1, acc);
      if (i < P.length - 1) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); }
    }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx);
    const U = this.U;
    this.streamMat = new THREE.ShaderMaterial({
      transparent: true, uniforms: { ...U, tNormal: { value: tn }, tHeight: U.tHeight },
      vertexShader: 'varying vec3 vW; varying vec2 vUv; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `varying vec3 vW; varying vec2 vUv; ${common}
        void main(){
          vec3 N = normalize(vec3(texture2D(tNormal, vec2(vUv.x * 0.3, vUv.y * 0.08 - uTime * 0.45)).xy * 2.0 - 1.0, 1.0).xzy + vec3(0.0, 1.5, 0.0));
          vec3 V = normalize(uCamPos - vW); float fres = 0.04 + 0.96 * pow(1.0 - max(dot(V, N), 0.0), 5.0);
          vec3 col = mix(uShallow * 1.2, uSkyCol, fres);
          vec3 H = normalize(uSun + V); col += uSunCol * pow(max(dot(N, H), 0.0), 200.0) * 3.0 * smoothstep(-0.05, 0.1, uSun.y);
          float foam = smoothstep(0.62, 0.8, texture2D(tNormal, vec2(vUv.x * 0.5, vUv.y * 0.15 - uTime * 0.6)).r) * 0.5;
          col = mix(col, vec3(0.85), foam);
          float edge = smoothstep(0.0, 0.18, vUv.x) * smoothstep(1.0, 0.82, vUv.x);
          float dist = length(uCamPos - vW); col = mix(col, uFogColor, 1.0 - exp(-uFogDensity * uFogDensity * dist * dist));
          gl_FragColor = vec4(col, (0.7 + fres * 0.3) * edge);
        }`,
    });
    this.stream = new THREE.Mesh(geo, this.streamMat); this.stream.renderOrder = 2; scene.add(this.stream);
  }
  _waterfall(scene) {
    const F = PLACES.falls, top = this.game.terrain.streamPts.at(-1)[2], g = this.game.terrain;
    // the falling sheet follows the real cliff face (found from the terrain), thrown a little outward at the lip
    const W = 7, rows = 32, cols = 12, pos = [], uv = [], idx = [];
    for (let j = 0; j <= rows; j++) {
      const t = j / rows, y = top + 0.15 - t * (top + 0.6);
      for (let i = 0; i <= cols; i++) {
        const s = i / cols - 0.5, x = F.x + s * W * (0.75 + t * 0.55);
        let face = F.z - 10; while (face < F.z + 14 && g.heightAt(x, face) > y - 0.2) face += 0.2;
        const z = face + 0.5 + Math.sqrt(t) * 1.2 + Math.sin(s * 9 + t * 6) * 0.15;
        pos.push(x, y, z); uv.push(i / cols, t);
      }
    }
    for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) { const a = j * (cols + 1) + i, b = a + cols + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); geo.setIndex(idx); geo.computeVertexNormals();
    this.fallMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: this.U.uTime, uSunCol: this.U.uSunCol, uSun: this.U.uSun, tNormal: { value: this.U.tNormal.value }, uFogColor: this.U.uFogColor, uFogDensity: this.U.uFogDensity, uCamPos: this.U.uCamPos },
      vertexShader: 'varying vec2 vUv; varying vec3 vW; void main(){ vUv = uv; vW = (modelMatrix * vec4(position,1.0)).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `uniform float uTime, uFogDensity; uniform vec3 uSunCol, uSun, uFogColor, uCamPos; uniform sampler2D tNormal; varying vec2 vUv; varying vec3 vW;
        void main(){
          float s1 = texture2D(tNormal, vec2(vUv.x * 2.0, vUv.y * 0.6 - uTime * 1.4)).r;
          float s2 = texture2D(tNormal, vec2(vUv.x * 4.5 + 0.3, vUv.y * 1.2 - uTime * 2.3)).g;
          float streak = smoothstep(0.35, 0.8, s1 * 0.6 + s2 * 0.6);
          float en = texture2D(tNormal, vec2(vUv.y * 1.5 - uTime * 0.5, vUv.x * 0.3)).b;
          float edge = smoothstep(0.0, 0.18 + en * 0.15, vUv.x) * smoothstep(1.0, 0.82 - en * 0.15, vUv.x);
          vec3 base = mix(vec3(0.45, 0.6, 0.62), vec3(0.95, 0.97, 1.0), streak);
          base *= 0.35 + 0.65 * max(uSun.y, 0.05) + 0.1;
          float a = (0.5 + streak * 0.5) * edge * smoothstep(1.0, 0.9, vUv.y) * smoothstep(0.0, 0.04, vUv.y);
          float dist = length(uCamPos - vW); base = mix(base, uFogColor, 1.0 - exp(-uFogDensity * uFogDensity * dist * dist));
          gl_FragColor = vec4(base, a);
        }`,
    });
    this.fall = new THREE.Mesh(geo, this.fallMat); this.fall.renderOrder = 3; scene.add(this.fall);
    const lastRow = pos.length / 3 - cols - 1, bz = pos[lastRow * 3 + 2 + Math.floor(cols / 2) * 3];
    this.fallBase = new THREE.Vector3(F.x, 0.2, bz + 0.5);
    this.fallTop = new THREE.Vector3(F.x, top, pos[Math.floor(cols / 2) * 3 + 2] - 1.5);
  }
  update(dt) {
    this.time += dt; const g = this.game, U = this.U, sky = g.sky;
    U.uTime.value = this.time; U.uSun.value.copy(sky.sunDir.y > -0.05 ? sky.sunDir : sky.sunDir.clone().negate());
    U.uSunCol.value.copy(sky.sun.color).multiplyScalar(Math.min(1.5, sky.sun.intensity / 2.2));
    U.uFogColor.value.copy(g.scene.fog.color); U.uFogDensity.value = g.scene.fog.density; U.uCamPos.value.copy(g.camera.position);
    U.uSkyCol.value.copy(g.scene.fog.color).multiplyScalar(1.05);
    U.uZenith.value.setRGB(0.2, 0.38, 0.7).multiplyScalar(0.15 + 0.85 * sky.dayFactor).lerp(g.scene.fog.color, sky.cur.cover * 0.6);
    const d = sky.dayFactor; U.uDeep.value.setRGB(0.015 * d + 0.004, 0.07 * d + 0.01, 0.09 * d + 0.015); U.uShallow.value.setRGB(0.1 * d + 0.01, 0.26 * d + 0.02, 0.25 * d + 0.03);
    this.streamMat.uniforms.uTime.value = this.time;
    // the sea: swells follow the storm (a scene can call them up), the wave sheet follows the camera
    this.storm += (this.stormTarget - this.storm) * Math.min(1, dt * 0.8);
    const W = this.waveU; W.uWT.value += dt; W.uAmp.value = this.storm * 1.7; W.uFlash.value = g.sky.flash || 0;
    const cp = g.camera.position; this.waves.visible = this.storm > 0.02 && cp.z > 150 && !g.underwater; this.ocean.visible = !g.underwater;
    if (this.waves.visible) this.waves.position.set(Math.round(cp.x / 2) * 2, 0, Math.round(cp.z / 2) * 2);
    this.ocean.position.y = this.waves.visible ? -W.uAmp.value * 1.25 : 0;
  }
}
