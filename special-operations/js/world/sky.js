// Sky, sun and atmosphere: a physically inspired sky dome (Rayleigh-like gradient, Mie glow around the sun, horizon haze
// that matches the distance fog), the sun as a shadow-casting directional light, a hemisphere fill, and an environment
// map baked from the same sky so every metal, lens and skin reflects the actual sky of the mission.
import * as THREE from 'three';

// time-of-day presets (sun elevation / azimuth in degrees, colours, fog)
export const TIMES = {
  dawn:  { el: 7, az: 100, sun: 0xffb27a, sunI: 2.6, sky: 0x6f8fb8, hor: 0xe8b590, ground: 0x6b5a46, hemiI: 0.55, fog: 0xc9a88c, fogD: 0.0021, exp: 0.95, haze: 1.6, stars: 0 },
  morning: { el: 24, az: 115, sun: 0xffe2bc, sunI: 3.4, sky: 0x5f93cf, hor: 0xd9dcd8, ground: 0x8a7556, hemiI: 0.7, fog: 0xcfd2cc, fogD: 0.0013, exp: 1.0, haze: 1.0, stars: 0 },
  noon:  { el: 62, az: 160, sun: 0xfff4e4, sunI: 4.0, sky: 0x4c86c8, hor: 0xd8dde0, ground: 0x9a8462, hemiI: 0.8, fog: 0xd6d9d8, fogD: 0.0011, exp: 0.9, haze: 0.9, stars: 0 },
  dusk:  { el: 5, az: 255, sun: 0xff9550, sunI: 2.4, sky: 0x4a5f8f, hor: 0xf09a5e, ground: 0x5d4a3a, hemiI: 0.45, fog: 0xb98a6c, fogD: 0.0022, exp: 1.0, haze: 1.8, stars: 0.1 },
  night: { el: -12, az: 300, sun: 0x9fb4ff, sunI: 0.35, sky: 0x0a1024, hor: 0x1a2236, ground: 0x0d0e10, hemiI: 0.25, fog: 0x0d1220, fogD: 0.0018, exp: 1.4, haze: 0.6, stars: 1, moon: true },
};

const skyVert = `varying vec3 vDir; void main(){ vDir = normalize((modelMatrix * vec4(position,0.)).xyz); vec4 p = projectionMatrix * modelViewMatrix * vec4(position,1.); gl_Position = p.xyww; }`;
const skyFrag = `
uniform vec3 uSky, uHor, uSunCol, uSunDir, uGround; uniform float uHaze, uStars, uTime, uSunVis;
varying vec3 vDir;
float h(vec3 p){ p = fract(p*0.3183099+.1); p*=17.; return fract(p.x*p.y*p.z*(p.x+p.y+p.z)); }
float n3(vec3 x){ vec3 i=floor(x), f=fract(x); f=f*f*(3.-2.*f);
  return mix(mix(mix(h(i),h(i+vec3(1,0,0)),f.x),mix(h(i+vec3(0,1,0)),h(i+vec3(1,1,0)),f.x),f.y),mix(mix(h(i+vec3(0,0,1)),h(i+vec3(1,0,1)),f.x),mix(h(i+vec3(0,1,1)),h(i+vec3(1,1,1)),f.x),f.y),f.z); }
void main(){
  vec3 d = normalize(vDir); float y = d.y;
  float t = pow(clamp(y,0.,1.), 0.45);
  vec3 col = mix(uHor, uSky, t);
  // haze band on the horizon, warmer toward the sun
  float sd = max(dot(d, uSunDir), 0.);
  col = mix(col, uHor * (1.0 + 0.5*pow(sd,4.)) , exp(-max(y,0.)*12./uHaze) * 0.6);
  // mie glow + disc
  col += uSunCol * (pow(sd, 8.) * 0.35 + pow(sd, 64.) * 0.7) * uHaze * 0.6 * uSunVis;
  col += uSunCol * smoothstep(0.9993, 0.99965, sd) * 22. * uSunVis;
  // high thin clouds
  vec2 cp = d.xz / max(y, 0.04) * 0.6 + vec2(uTime*0.004, 0.);
  float c = n3(vec3(cp*1.3, 1.)) * 0.6 + n3(vec3(cp*3.1, 2.)) * 0.3 + n3(vec3(cp*7., 3.)) * 0.1;
  c = smoothstep(0.55, 0.85, c) * smoothstep(0.0, 0.25, y) * 0.55;
  vec3 cc = mix(uHor*1.05, vec3(1.), 0.4) + uSunCol * pow(sd, 6.) * 0.6;
  col = mix(col, cc, c * (1.0 - uStars*0.85));
  // stars
  if (uStars > 0.) { vec3 sp = floor(d*420.); float s = step(0.9975, h(sp)) * smoothstep(0.02, 0.3, y); col += vec3(s) * uStars * (0.6 + 0.4*sin(uTime*3. + h(sp)*50.)); }
  // below the horizon: ground colour fading into haze
  col = mix(col, mix(uHor, uGround, 0.5), smoothstep(0.0, -0.08, y));
  gl_FragColor = vec4(col, 1.);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

export class Sky {
  constructor(scene, renderer) {
    this.scene = scene; this.renderer = renderer;
    this.uni = { uSky: { value: new THREE.Color() }, uHor: { value: new THREE.Color() }, uSunCol: { value: new THREE.Color() }, uSunDir: { value: new THREE.Vector3() }, uGround: { value: new THREE.Color() }, uHaze: { value: 1 }, uStars: { value: 0 }, uTime: { value: 0 }, uSunVis: { value: 1 } };
    this.mat = new THREE.ShaderMaterial({ vertexShader: skyVert, fragmentShader: skyFrag, uniforms: this.uni, side: THREE.BackSide, depthWrite: false, toneMapped: true });
    this.dome = new THREE.Mesh(new THREE.SphereGeometry(4000, 48, 24), this.mat); this.dome.frustumCulled = false; this.dome.renderOrder = -10;
    scene.add(this.dome);
    this.sun = new THREE.DirectionalLight(0xffffff, 3); this.sun.castShadow = true;
    this.sun.shadow.bias = -0.0002; this.sun.shadow.normalBias = 0.035;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0xffffff, 0x444444, 0.6); scene.add(this.hemi);
    this.sunDir = new THREE.Vector3();
    this.fog = new THREE.FogExp2(0xcccccc, 0.0015); scene.fog = this.fog;
  }
  setShadowQuality(q) {
    const S = { low: [1024, 60], medium: [2048, 80], high: [2048, 90], ultra: [4096, 110] }[q] || [2048, 80];
    this.sun.shadow.mapSize.set(S[0], S[0]); this.shadowR = S[1];
    const c = this.sun.shadow.camera; c.left = -S[1]; c.right = S[1]; c.top = S[1]; c.bottom = -S[1]; c.near = 1; c.far = 600; c.updateProjectionMatrix();
    this.sun.shadow.map?.dispose(); this.sun.shadow.map = null;
  }
  set(name) {
    const T = TIMES[name] || TIMES.morning; this.time = name; this.T = T;
    const el = THREE.MathUtils.degToRad(T.el), az = THREE.MathUtils.degToRad(T.az);
    this.sunDir.set(Math.sin(az) * Math.cos(el), Math.sin(el), -Math.cos(az) * Math.cos(el)).normalize();
    // at night the "sun" is the moon (light from above, cool)
    const lightDir = T.el < 0 ? new THREE.Vector3(-0.3, 0.8, -0.4).normalize() : this.sunDir;
    this.lightDir = lightDir;
    this.uni.uSky.value.setHex(T.sky); this.uni.uHor.value.setHex(T.hor); this.uni.uGround.value.setHex(T.ground);
    this.uni.uSunCol.value.setHex(T.sun); this.uni.uSunDir.value.copy(this.sunDir); this.uni.uHaze.value = T.haze; this.uni.uStars.value = T.stars; this.uni.uSunVis.value = T.el < -2 ? 0 : 1;
    this.sun.color.setHex(T.sun); this.sun.intensity = T.sunI;
    this.hemi.color.setHex(T.sky).lerp(new THREE.Color(T.hor), 0.5); this.hemi.groundColor.setHex(T.ground); this.hemi.intensity = T.hemiI;
    this.fog.color.setHex(T.fog); this.fog.density = T.fogD * 0.75;   // clearer distance: haze only far away
    this.renderer.toneMappingExposure = T.exp;
    this.bakeEnv();
  }
  // environment map from the sky (reflections + image based light)
  bakeEnv() {
    const pm = new THREE.PMREMGenerator(this.renderer), sc = new THREE.Scene();
    const dome = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 16), this.mat); sc.add(dome);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 24), new THREE.MeshBasicMaterial({ color: new THREE.Color(this.T.ground).multiplyScalar(0.9) })); ground.rotation.x = -Math.PI / 2; ground.position.y = -2; sc.add(ground);
    const rt = pm.fromScene(sc, 0.02);
    this.envMap?.dispose(); this.envMap = rt.texture; this.scene.environment = this.envMap;
    this.scene.environmentIntensity = this.T.el < 0 ? 0.25 : 0.55;
    pm.dispose(); ground.geometry.dispose();
  }
  update(dt, camPos) {
    this.uni.uTime.value += dt;
    this.dome.position.copy(camPos);
    // the shadow box follows the camera (snapped to texels to avoid shimmering)
    const r = this.shadowR || 80, step = (r * 2) / this.sun.shadow.mapSize.x;
    const tx = Math.round(camPos.x / step) * step, tz = Math.round(camPos.z / step) * step;
    this.sun.target.position.set(tx, 0, tz);
    this.sun.position.set(tx + this.lightDir.x * 300, this.lightDir.y * 300, tz + this.lightDir.z * 300);
  }
}
