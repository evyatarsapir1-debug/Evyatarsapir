// Sky, sun, moon, stars, clouds, fog and lighting through a full day/night cycle, plus weather (clear, cloudy, rain,
// storm with lightning, fog). The physically based sky (Preetham model) is also rendered into an environment map that
// lights and reflects on every material, refreshed as the sun moves.
import * as THREE from 'three';
import { Sky } from 'three/addons/objects/Sky.js';
import { clamp, smoothstep, lerp, rand } from '../core/util.js';
import { OUTER } from '../world/layout.js';

const _c = new THREE.Color();
export const WEATHERS = ['clear', 'cloudy', 'rain', 'storm', 'fog'];
const W = {           // cloud cover, rain, fog density, wind, light dim
  clear:  { cover: 0.25, rain: 0, fog: 0.00055, wind: 0.3, dim: 1 },
  cloudy: { cover: 0.7, rain: 0, fog: 0.0008, wind: 0.5, dim: 0.75 },
  rain:   { cover: 0.9, rain: 0.8, fog: 0.0016, wind: 0.7, dim: 0.5 },
  storm:  { cover: 1, rain: 1, fog: 0.0022, wind: 1, dim: 0.35 },
  fog:    { cover: 0.55, rain: 0, fog: 0.006, wind: 0.15, dim: 0.7 },
};

export class SkySystem {
  constructor(game) {
    this.game = game; const scene = game.scene, R = game.renderer;
    this.time = 9.5;            // hours
    this.daySpeed = 24 / (28 * 60);   // one full day in 28 real minutes
    this.weather = 'clear'; this.cur = { ...W.clear }; this.weatherTimer = rand(240, 480);
    this.sky = new Sky(); this.sky.scale.setScalar(9000); scene.add(this.sky);
    const u = this.sky.material.uniforms; u.turbidity.value = 4; u.rayleigh.value = 1.4; u.mieCoefficient.value = 0.004; u.mieDirectionalG.value = 0.86;
    this.sunDir = new THREE.Vector3();
    // sun (and moon) light with shadows that follow the player
    const q = game.settings.quality;
    this.sun = new THREE.DirectionalLight(0xffffff, 3);
    this.sun.castShadow = q !== 'low' || true;
    const ss = game.input?.isTouch ? (q === 'high' ? 2048 : 1024) : q === 'high' ? 4096 : q === 'medium' ? 2048 : 1024;   // phones: 1024 (a quarter of the shadow work; high keeps 2048)
    this.sun.shadow.mapSize.set(ss, ss);
    const sc = this.sun.shadow.camera; sc.left = -70; sc.right = 70; sc.top = 70; sc.bottom = -70; sc.near = 1; sc.far = 600;
    this.sun.shadow.bias = -0.0004; this.sun.shadow.normalBias = 0.6;
    scene.add(this.sun); scene.add(this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xbcd4ff, 0x4a4030, 0.6); scene.add(this.hemi);
    scene.fog = new THREE.FogExp2(0xbfd0e0, 0.0006);
    this._clouds(scene); this._stars(scene); this._moon(scene); this._rain(scene);
    // environment map from the sky
    this.pmrem = new THREE.PMREMGenerator(R);
    // a small lighting map: the sky light is soft anyway, and a 64-128 px cube costs a fraction of the default 256 px
    // one - so refreshing it never makes a frame stutter (it used to at dusk, when the light changes fastest)
    { const px = matchMedia('(pointer: coarse)').matches ? 64 : 128, P = this.pmrem; P._setSize = function () { THREE.PMREMGenerator.prototype._setSize.call(this, px); }; }
    this.envScene = new THREE.Scene(); this.envSky = new Sky(); this.envSky.scale.setScalar(1000); this.envScene.add(this.envSky);
    // three.js draws each refresh's backdrop with a throw-away material and frees it afterwards, so its shader was
    // deleted and compiled again every time; a twin that never goes away keeps that shader alive (an invisible speck
    // inside the near plane, never culled)
    { const keep = new THREE.Mesh(new THREE.BoxGeometry(0.001, 0.001, 0.001), new THREE.MeshBasicMaterial({ side: THREE.BackSide, depthWrite: false, depthTest: false })); keep.frustumCulled = false; this.envScene.add(keep); }
    this.envTimer = 0; this.envRT = null;
    this.flash = 0; this.nextBolt = 5;
  }
  _clouds(scene) {
    const geo = new THREE.SphereGeometry(4000, 48, 24, 0, Math.PI * 2, 0, Math.PI * 0.5);
    this.cloudMat = new THREE.ShaderMaterial({
      transparent: true, depthWrite: false, side: THREE.BackSide, fog: false,
      uniforms: { uTime: { value: 0 }, uCover: { value: 0.3 }, uSun: { value: new THREE.Vector3() }, uLight: { value: new THREE.Color(1, 1, 1) }, uShade: { value: new THREE.Color(0.6, 0.65, 0.7) }, uWind: { value: new THREE.Vector2(0.004, 0.002) } },
      vertexShader: 'varying vec3 vDir; void main(){ vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: `
        uniform float uTime, uCover; uniform vec3 uSun, uLight, uShade; uniform vec2 uWind; varying vec3 vDir;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1,311.7)))*43758.5453); }
        float n(vec2 p){ vec2 i=floor(p), f=fract(p); f=f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x), mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x), f.y); }
        float fbm(vec2 p){ float s=0.0, a=0.5; for(int i=0;i<6;i++){ s+=a*n(p); p=p*2.03+vec2(1.7,9.2); a*=0.5; } return s; }
        void main(){
          if (vDir.y < 0.0) discard;
          vec2 uv = vDir.xz / (vDir.y + 0.12) * 1.6 + uWind * uTime;
          float d = fbm(uv) ; float d2 = fbm(uv * 2.3 + 3.1);
          float c = smoothstep(1.0 - uCover - 0.05, 1.0 - uCover + 0.35, d * 0.75 + d2 * 0.35);
          // light through the cloud: brighter on the sun side and at the thin edges
          float sunAmt = pow(max(dot(normalize(vDir), uSun), 0.0), 8.0);
          float thick = smoothstep(0.3, 1.0, c);
          // self-shadowing: more cloud between this point and the sun means a darker, rounder underside (real volume)
          vec2 toSun = normalize(uSun.xz + vec2(1e-4)) * 0.18;
          float cs = smoothstep(1.0 - uCover - 0.05, 1.0 - uCover + 0.35, fbm(uv + toSun) * 0.75 + d2 * 0.35);
          float shadow = clamp((cs - c) * 2.2 + thick * 0.35, 0.0, 1.0);
          vec3 col = mix(uLight, uShade, clamp(thick * 0.6 + shadow * 0.55, 0.0, 1.0)) + uLight * sunAmt * (1.0 - thick) * 0.6;
          col += uLight * 0.18 * smoothstep(0.02, 0.0, cs - c) * (1.0 - thick);   // bright silver rims facing the sun
          float fade = smoothstep(0.0, 0.18, vDir.y);
          gl_FragColor = vec4(col, c * fade * 0.95);
        }`,
    });
    this.clouds = new THREE.Mesh(geo, this.cloudMat); this.clouds.renderOrder = -1; this.clouds.frustumCulled = false; scene.add(this.clouds);
  }
  _stars(scene) {
    const n = 2500, p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { const u = Math.random() * 2 - 1, a = Math.random() * Math.PI * 2, r = Math.sqrt(1 - u * u); p.set([Math.cos(a) * r * 3800, Math.abs(u) * 3800, Math.sin(a) * r * 3800], i * 3); s[i] = Math.random(); }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.starMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, fog: false, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0 }, uT: { value: 0 } },
      vertexShader: 'attribute float aS; uniform float uT; varying float vA; void main(){ vA = 0.4 + 0.6 * fract(aS * 91.7 + sin(uT * (1.0 + aS * 3.0)) * 0.2); gl_PointSize = 1.0 + aS * 2.2; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: 'uniform float uA; varying float vA; void main(){ float d = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(0.85,0.9,1.0), uA * vA * smoothstep(0.5, 0.0, d)); }' });
    this.stars = new THREE.Points(g, this.starMat); this.stars.frustumCulled = false; scene.add(this.stars);
  }
  _moon(scene) {
    const c = document.createElement('canvas'); c.width = c.height = 128; const g = c.getContext('2d');
    const gr = g.createRadialGradient(64, 64, 20, 64, 64, 64); gr.addColorStop(0, 'rgba(255,255,245,1)'); gr.addColorStop(0.45, 'rgba(240,240,230,1)'); gr.addColorStop(0.5, 'rgba(200,210,255,0.25)'); gr.addColorStop(1, 'rgba(200,210,255,0)');
    g.fillStyle = gr; g.fillRect(0, 0, 128, 128); g.fillStyle = 'rgba(160,160,150,0.35)'; for (const [x, y, r] of [[52, 50, 9], [74, 70, 7], [60, 78, 5], [78, 48, 4]]) { g.beginPath(); g.arc(x, y, r, 0, 7); g.fill(); }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    this.moon = new THREE.Sprite(new THREE.SpriteMaterial({ map: t, fog: false, depthWrite: false, transparent: true })); this.moon.scale.setScalar(260); scene.add(this.moon);
  }
  _rain(scene) {
    const n = this.game.settings.quality === 'low' ? 2500 : 7000, geo = new THREE.BufferGeometry(), p = new Float32Array(n * 3), s = new Float32Array(n);
    for (let i = 0; i < n; i++) { p.set([rand(-30, 30), rand(0, 30), rand(-30, 30)], i * 3); s[i] = Math.random(); }
    geo.setAttribute('position', new THREE.BufferAttribute(p, 3)); geo.setAttribute('aS', new THREE.BufferAttribute(s, 1));
    this.rainMat = new THREE.ShaderMaterial({ transparent: true, depthWrite: false, uniforms: { uT: { value: 0 }, uA: { value: 0 }, uC: { value: new THREE.Vector3() }, uWind: { value: new THREE.Vector2(2, 1) } },
      vertexShader: `attribute float aS; uniform float uT; uniform vec3 uC; uniform vec2 uWind; varying float vA;
        void main(){ vec3 p = position; p.y = mod(p.y - uT * (14.0 + aS * 6.0), 30.0); p.xz += uWind * (30.0 - p.y) * 0.04;
          p.x = mod(p.x - uC.x + 30.0, 60.0) - 30.0 + uC.x; p.z = mod(p.z - uC.z + 30.0, 60.0) - 30.0 + uC.z; p.y += uC.y - 10.0;
          vec4 mv = modelViewMatrix * vec4(p,1.0); gl_PointSize = clamp(40.0 / -mv.z, 1.0, 6.0); vA = 0.25 + aS * 0.35; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: 'uniform float uA; varying float vA; void main(){ vec2 c = gl_PointCoord - 0.5; float a = smoothstep(0.08, 0.0, abs(c.x)) * smoothstep(0.5, 0.1, abs(c.y)); gl_FragColor = vec4(0.75,0.8,0.88, a * vA * uA); }' });
    this.rainPts = new THREE.Points(geo, this.rainMat); this.rainPts.frustumCulled = false; scene.add(this.rainPts);
  }
  setWeather(w) { if (W[w]) { this.weather = w; this.weatherTimer = rand(240, 520); } }
  get dayFactor() { return clamp(this.sunDir.y * 3 + 0.25, 0, 1); }
  get isNight() { return this.sunDir.y < -0.05; }
  update(dt, focus) {
    const g = this.game;
    this.time = (this.time + dt * this.daySpeed) % 24;
    // weather drifts by itself
    this.weatherTimer -= dt;
    if (this.weatherTimer < 0) { const r = Math.random(); this.setWeather(r < 0.45 ? 'clear' : r < 0.7 ? 'cloudy' : r < 0.85 ? 'rain' : r < 0.93 ? 'fog' : 'storm'); }
    const T = W[this.weather], k = Math.min(1, dt * 0.08);
    for (const key in T) this.cur[key] = lerp(this.cur[key], T[key], key === 'rain' ? Math.min(1, dt * 0.15) : k);
    const C = this.cur;
    // sun path: rises east (+x), sets west, tilted south
    const a = ((this.time - 6) / 12) * Math.PI;
    this.sunDir.set(Math.cos(a), Math.sin(a), -0.35).normalize();
    const sunUp = this.sunDir.y, day = smoothstep(-0.12, 0.25, sunUp), dusk = smoothstep(0.35, 0.02, Math.abs(sunUp)) * smoothstep(-0.2, 0.0, sunUp);
    const u = this.sky.material.uniforms;
    u.sunPosition.value.copy(this.sunDir);
    u.turbidity.value = lerp(3.5, 12, C.cover * 0.8); u.rayleigh.value = lerp(1.2, 3.2, dusk) * lerp(1, 0.4, C.cover * C.dim < 1 ? C.cover * 0.6 : 0);
    // the sky mesh darkens at night (Preetham alone stays too bright)
    this.sky.material.uniforms.up.value.set(0, 1, 0);
    // lights
    const moonUp = -sunUp, night = 1 - day;
    const lightDir = sunUp > -0.05 ? this.sunDir : _tmp.copy(this.sunDir).negate();
    // the light's box of shadows: as the sun sinks (and the moon rises) the light lies almost flat, and a box 600 m long
    // swept up half the map - everything in it was drawn again for shadows, just as the dark came down. Low light: a short
    // box and never flatter than ~12 degrees; high light: the full one
    const le = Math.abs(lightDir.y), ld = lerp(95, 250, smoothstep(0.2, 0.65, le)), sd = _sd.copy(lightDir); if (sd.y < 0.21) { sd.y = 0.21; sd.normalize(); }
    const shC = this.sun.shadow.camera, far = Math.round(ld + 110); if (Math.abs(shC.far - far) >= 4) { shC.far = far; shC.updateProjectionMatrix(); this.sun.shadow.bias = -0.24 / (far - 1); }
    // snap the shadow centre to texels to avoid swimming
    const sz = 140 / this.sun.shadow.mapSize.x * 2;
    this.sun.target.position.set(Math.round(focus.x / sz) * sz, Math.round(focus.y / sz) * sz, Math.round(focus.z / sz) * sz);
    this.sun.position.copy(this.sun.target.position).addScaledVector(sd, ld);
    if (sunUp > -0.05) {
      _c.setRGB(1, lerp(0.55, 0.96, smoothstep(0.0, 0.35, sunUp)), lerp(0.3, 0.9, smoothstep(0.0, 0.4, sunUp)));
      this.sun.color.copy(_c); this.sun.intensity = 3.2 * smoothstep(-0.05, 0.12, sunUp) * C.dim;
    } else { this.sun.color.setRGB(0.55, 0.68, 1); this.sun.intensity = 1.35 * smoothstep(-0.05, 0.3, moonUp) * lerp(1, 0.5, C.cover); }   // moonlight: dark, but you can still see
    this.hemi.intensity = lerp(0.62, 0.75, day) * lerp(1, 0.85, C.cover);
    this.hemi.color.setRGB(lerp(0.42, 0.7, day), lerp(0.52, 0.8, day), lerp(0.85, 1, day));
    this.hemi.groundColor.setRGB(lerp(0.12, 0.3, day), lerp(0.13, 0.26, day), lerp(0.18, 0.2, day));
    // a burning place nearby: its orange light flickers on everything around (no extra lights: the sky light is tinted)
    if (this.fireGlow > 0.01) { const fl = this.fireGlow * (0.85 + Math.sin(performance.now() * 0.013) * 0.08 + Math.sin(performance.now() * 0.031) * 0.07);
      this.hemi.color.r += 0.55 * fl; this.hemi.color.g += 0.2 * fl; this.hemi.color.b -= 0.15 * fl; this.hemi.groundColor.r += 0.75 * fl; this.hemi.groundColor.g += 0.28 * fl; this.hemi.intensity += 0.25 * fl; }
    // the lands of the Fire Nation: a dark, ash-laden sky - the light dim and red through the smoke of the volcanoes and
    // the forges, a brown haze, ash drifting down (eases in over a few hundred metres as you come near)
    let ashW = 0; if (focus) for (const key of ['fcap', 'fport', 'ffort']) { const R = OUTER[key]; if (R) ashW = Math.max(ashW, smoothstep(R.r + 650, R.r + 120, Math.hypot(focus.x - R.x, focus.z - R.z))); }
    if (g.underwater) ashW = 0;
    this.ash = lerp(this.ash || 0, ashW, Math.min(1, dt * 0.6)); const ash = this.ash;
    if (ash > 0.01) {
      this.sun.intensity *= 1 - 0.5 * ash; this.sun.color.lerp(_c2.setRGB(1, 0.5, 0.32), 0.6 * ash);
      this.hemi.intensity *= 1 - 0.28 * ash; this.hemi.color.lerp(_c2.setRGB(0.55, 0.36, 0.3), 0.7 * ash); this.hemi.groundColor.lerp(_c2.setRGB(0.24, 0.1, 0.06), 0.6 * ash);
      u.turbidity.value += 9 * ash; u.rayleigh.value *= 1 - 0.6 * ash;
    }
    // fog colour follows the horizon
    const fogDay = _c.setRGB(0.68, 0.78, 0.88).lerp(_c2.setRGB(0.95, 0.62, 0.42), dusk * 0.7);
    fogDay.lerp(_c2.setRGB(0.5, 0.53, 0.56), C.cover * 0.6 * (1 - dusk * 0.5));
    const fogCol = fogDay.lerp(_c2.setRGB(0.09, 0.12, 0.2), night);
    g.scene.fog.color.copy(fogCol); g.scene.fog.density = C.fog * lerp(1.4, 1, day);
    if (ash > 0.01) { fogCol.lerp(_c2.setRGB(lerp(0.09, 0.3, day), lerp(0.05, 0.19, day), lerp(0.04, 0.15, day)), 0.85 * ash); g.scene.fog.color.copy(fogCol); g.scene.fog.density *= 1 + 2.2 * ash;
      this._ashT = (this._ashT || 0) - dt;   // the ash itself, falling slowly round the player
      if (this._ashT < 0 && g.particles && !g.cinema?.active) { this._ashT = 0.12; const p = focus; g.particles.emit({ pos: new THREE.Vector3(p.x, p.y + 9, p.z), count: Math.round(3 * ash), radius: 14, spread: 6, vel: new THREE.Vector3(C.wind * 0.8, -0.7, C.wind * 0.3), velSpread: 0.25, life: [6, 9], size: [0.07, 0.05], color: 0x5c5450, alpha: [0.85, 0], rotV: 1.5 }); }
    }
    this.exposure = lerp(0.88, 0.62, day) * lerp(1, 1.15, C.cover);   // the eye adapts at night
    if (g.underwater) { const U = g.underwater; g.scene.fog.color.setRGB(U.r, U.g, U.b); g.scene.fog.density = U.density; this.exposure = U.exposure ?? 0.9; }   // a scene under the lake
    // sky dome visibility (fade the bright Preetham sky at night, so stars show)
    this.sky.material.uniforms.mieCoefficient.value = lerp(0.002, 0.008, dusk);
    this.sky.visible = true;
    // clouds
    const cu = this.cloudMat.uniforms; cu.uTime.value += dt; cu.uCover.value = C.cover; cu.uSun.value.copy(this.sunDir);
    cu.uLight.value.setRGB(lerp(0.15, 1, day), lerp(0.17, lerp(0.95, 0.75, dusk), day), lerp(0.25, lerp(0.92, 0.6, dusk), day)).multiplyScalar(lerp(1, 0.6, C.rain));
    cu.uShade.value.setRGB(lerp(0.05, 0.55, day), lerp(0.06, 0.58, day), lerp(0.1, 0.64, day)).multiplyScalar(lerp(1, 0.55, C.rain));
    if (ash > 0.01) { cu.uLight.value.multiplyScalar(1 - 0.5 * ash); cu.uShade.value.lerp(_c2.setRGB(0.12, 0.08, 0.07), 0.6 * ash); cu.uCover.value = Math.min(1, C.cover + 0.55 * ash); }
    cu.uWind.value.set(0.004 + C.wind * 0.01, 0.002);
    this.clouds.position.copy(g.camera.position).setY(0);
    this.sky.position.copy(g.camera.position);
    this.starMat.uniforms.uA.value = smoothstep(0.1, -0.15, sunUp) * (1 - C.cover * 0.9); this.starMat.uniforms.uT.value += dt;
    this.stars.position.copy(g.camera.position);
    this.moon.position.copy(g.camera.position).addScaledVector(_tmp.copy(this.sunDir).negate(), 3500); this.moon.material.opacity = smoothstep(0.05, -0.1, sunUp) * (1 - C.cover * 0.8);
    // night: darken the sky dome itself
    this.nightDim = night;
    // rain
    const rm = this.rainMat.uniforms; rm.uT.value += dt; rm.uA.value = C.rain; rm.uC.value.copy(g.camera.position); rm.uWind.value.set(1.5 + C.wind * 5, 0.8 + C.wind * 2);
    this.rainPts.visible = C.rain > 0.02;
    // lightning in storms
    this.flash = Math.max(0, this.flash - dt * 4);
    if (this.weather === 'storm' && C.rain > 0.6) { this.nextBolt -= dt; if (this.nextBolt < 0) { this.nextBolt = rand(6, 18); this.flash = 1; setTimeout(() => g.audio.play('thunder'), rand(300, 1800)); } }
    if (this.flash > 0) { this.hemi.intensity += this.flash * 2.5; }
    // the lighting map: a smooth blend of the two nearest precomputed times of day (see _envBlend)
    this._envBlend();
    const envI = lerp(0.05, 0.55, this.dayFactor) * lerp(1, 0.6, this.cur.cover);
    g.scene.environmentIntensity = this._envInit ? lerp(g.scene.environmentIntensity, envI, Math.min(1, dt * 2)) : envI; this._envInit = true;
  }
  // The lighting map (the sky's light on every surface) used to be rebuilt from the sky every time the sun moved a
  // little in height. The sun's height changes fastest at the horizon, so those rebuilds - some 30 render passes
  // each - piled up exactly at sunset and sunrise and made the game stutter there (and only there).
  // Now the maps for 14 times of day are rendered ONCE while loading; during play the two nearest are blended into
  // one live map with a single tiny pass. Same look, changing continuously instead of in steps, and no rebuilds.
  _envKeys() {
    const P = this.pmrem, eu = this.envSky.material.uniforms, gD = this.sky.material.uniforms.mieDirectionalG.value;
    const TIMES = [4.5, 5.5, 6, 6.5, 7, 8, 9.5, 12, 14.5, 16, 17, 17.5, 18, 18.5, 19.5];
    let night = null;
    this.envKeys = TIMES.map((t, i) => {
      if (night && (i === TIMES.length - 1)) return { t, rt: night };   // 19.5 and 4.5 are both deep night: one map
      const a = ((t - 6) / 12) * Math.PI, d = new THREE.Vector3(Math.cos(a), Math.sin(a), -0.35).normalize();
      if (i === 0) d.set(Math.cos(Math.PI * 1.5), -0.5, -0.35);   // midnight sky (the sun far below, clamped as before)
      const up = d.y, dusk = smoothstep(0.35, 0.02, Math.abs(up)) * smoothstep(-0.2, 0.0, up);
      eu.turbidity.value = lerp(3.5, 12, 0.3 * 0.8); eu.rayleigh.value = lerp(1.2, 3.2, dusk) * lerp(1, 0.4, 0.18);
      eu.mieCoefficient.value = lerp(0.002, 0.008, dusk); eu.mieDirectionalG.value = gD;
      eu.sunPosition.value.copy(d.y > -0.1 ? d : d.setY(-0.1));
      const rt = P.fromScene(this.envScene, 0, 0.1, 2000);
      if (i === 0) night = rt;
      return { t, rt };
    });
    const k0 = this.envKeys[0].rt;
    this.envRT = k0.clone(); this.envRT.depthBuffer = false; this.envRT.texture.mapping = k0.texture.mapping;
    this._blendMat = new THREE.ShaderMaterial({
      uniforms: { tA: { value: null }, tB: { value: null }, uK: { value: 0 }, uSize: { value: new THREE.Vector2(k0.width, k0.height) } },
      vertexShader: 'void main(){ gl_Position = vec4(position.xy, 0.0, 1.0); }',
      fragmentShader: 'uniform sampler2D tA, tB; uniform float uK; uniform vec2 uSize; void main(){ vec2 uv = gl_FragCoord.xy / uSize; gl_FragColor = mix(texture2D(tA, uv), texture2D(tB, uv), uK); }',
      depthTest: false, depthWrite: false, blending: THREE.NoBlending, toneMapped: false,
    });
    const tri = new THREE.BufferGeometry(); tri.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    this._blendMesh = new THREE.Mesh(tri, this._blendMat); this._blendMesh.frustumCulled = false;
    this._blendScene = new THREE.Scene(); this._blendScene.add(this._blendMesh); this._blendCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    this.game.scene.environment = this.envRT.texture;   // never replaced afterwards: no material ever has to update
    this._envLast = null;
  }
  _envBlend(force) {
    if (!this.envKeys) this._envKeys();
    const K = this.envKeys, t = this.time; let i = K.length - 1;
    for (let j = 0; j < K.length; j++) if (K[j].t <= t) i = j;
    const A = t < K[0].t ? K[K.length - 1] : K[i], B = t < K[0].t ? K[0] : K[(i + 1) % K.length];
    let span = B.t - A.t; if (span <= 0) span += 24; let dt = t - A.t; if (dt < 0) dt += 24;
    const k = smoothstep(0, 1, clamp(dt / span, 0, 1));
    const L = this._envLast;
    if (!force && L && L.a === A.rt && L.b === B.rt && Math.abs(L.k - k) < 0.004) return;   // nothing visible changed: skip the pass
    this._envLast = { a: A.rt, b: B.rt, k };
    const R = this.pmrem._renderer, rt0 = R.getRenderTarget(), ac = R.autoClear;
    this._blendMat.uniforms.tA.value = A.rt.texture; this._blendMat.uniforms.tB.value = B.rt.texture; this._blendMat.uniforms.uK.value = k;
    R.autoClear = false; R.setRenderTarget(this.envRT); R.render(this._blendScene, this._blendCam); R.setRenderTarget(rt0); R.autoClear = ac;
  }
  _env() { this._envBlend(true); }   // kept for callers that ask for a refresh (e.g. after jumping the clock)
  // values the audio and gameplay read
  env() { return { day: this.dayFactor, rain: this.cur.rain, wind: this.cur.wind, cover: this.cur.cover }; }
}
const _tmp = new THREE.Vector3(), _sd = new THREE.Vector3(), _c2 = new THREE.Color();
