// Falling snow around the camera in the snowy lands (Corran Bay and the southern coast, Ilvaris and the snowfield of
// the north). One draw call, no work on the CPU: the flakes live in a box that travels with the camera, and the
// vertex shader moves them (falling, drifting, swaying) and wraps them around inside the box.
import * as THREE from 'three';
import { SNOW, SNOW_S, PLACES } from './layout.js';

const LITE = matchMedia('(pointer: coarse)').matches;
const BOX = 46;

export class Snowfall {
  constructor(game) {
    this.game = game; this.k = 0;
    const n = LITE ? 900 : 2200, pos = new Float32Array(n * 3), rnd = new Float32Array(n);
    for (let i = 0; i < n; i++) { pos[i * 3] = Math.random(); pos[i * 3 + 1] = Math.random(); pos[i * 3 + 2] = Math.random(); rnd[i] = Math.random(); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.BufferAttribute(pos, 3)); geo.setAttribute('rnd', new THREE.BufferAttribute(rnd, 1));
    geo.boundingSphere = new THREE.Sphere(new THREE.Vector3(), 1e6);
    this.U = { uTime: { value: 0 }, uCam: { value: new THREE.Vector3() }, uK: { value: 0 }, uWind: { value: new THREE.Vector2(0.6, 0.2) }, uPx: { value: 1 } };
    const mat = new THREE.ShaderMaterial({
      uniforms: this.U, transparent: true, depthWrite: false,
      vertexShader: `
        attribute float rnd; uniform float uTime; uniform vec3 uCam; uniform vec2 uWind; uniform float uPx; varying float vA;
        void main() {
          float B = ${BOX.toFixed(1)};
          vec3 p = position * B;
          float fall = 0.9 + rnd * 0.9;
          p.y -= uTime * fall; p.x += uTime * uWind.x + sin(uTime * (0.6 + rnd) + rnd * 40.0) * 0.6; p.z += uTime * uWind.y + cos(uTime * (0.5 + rnd) + rnd * 20.0) * 0.6;
          // wrap into the box centred on the camera
          vec3 o = uCam - vec3(B * 0.5, B * 0.35, B * 0.5);
          p = o + mod(p - o, B);
          vec4 mv = modelViewMatrix * vec4(p, 1.0);
          float d = -mv.z; vA = smoothstep(B * 0.5, B * 0.3, length(p.xz - uCam.xz)) * smoothstep(0.3, 1.5, d);
          gl_PointSize = uPx * (1.4 + rnd * 2.2) * 30.0 / max(d, 0.5);
          gl_Position = projectionMatrix * mv;
        }`,
      fragmentShader: `
        uniform float uK; varying float vA;
        void main() { vec2 c = gl_PointCoord - 0.5; float r = dot(c, c); if (r > 0.25) discard; gl_FragColor = vec4(vec3(0.96, 0.98, 1.0), (1.0 - r * 4.0) * 0.85 * uK * vA); }`,
    });
    this.pts = new THREE.Points(geo, mat); this.pts.frustumCulled = false; this.pts.renderOrder = 8; this.pts.visible = false; game.scene.add(this.pts);
  }
  // how snowy it is where the camera is (0..1)
  amount(p) {
    let k = 0;
    const at = (c, r, b) => { const d = Math.hypot(p.x - c.x, p.z - c.z); return 1 - Math.min(1, Math.max(0, (d - r) / b)); };
    k = Math.max(k, at(SNOW_S, SNOW_S.r + 60, 90), at(PLACES.south, 120, 80), at(SNOW, SNOW.r + 40, 70), at(PLACES.north, 90, 70));
    return k;
  }
  update(dt) {
    const g = this.game, cam = g.camera; if (!cam) return;
    const under = g.player?.state === 'swim' && cam.position.y < (g.terrain?.waterAt?.(cam.position.x, cam.position.z) ?? -1e9);
    const want = under ? 0 : this.amount(cam.position) * (g.saga?.noSnow ? 0 : 1);
    this.k += (want - this.k) * Math.min(1, dt * 0.8);
    this.pts.visible = this.k > 0.02;
    if (!this.pts.visible) return;
    this.U.uTime.value += dt; this.U.uCam.value.copy(cam.position); this.U.uK.value = this.k;
    this.U.uPx.value = (g.renderer?.getPixelRatio?.() || 1) * (innerHeight / 700);
    const w = g.sky?.cur?.wind ?? 0.4; this.U.uWind.value.set(0.4 + w * 1.6, 0.15 + w * 0.5);
  }
}
