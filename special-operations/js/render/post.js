// Post-processing chain: world -> first-person view model (own depth, own FOV) -> bloom -> cinematic grade
// (filmic colour balance, vignette, film grain, slight chromatic aberration at the edges, damage / suppression
// desaturation) -> tone mapping + sRGB output.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTime: { value: 0 }, uVig: { value: 0.26 }, uGrain: { value: 0.01 }, uCA: { value: 0.0 }, uSharp: { value: 0.5 }, uPx: { value: new THREE.Vector2(1 / 1280, 1 / 720) }, uSat: { value: 1.0 }, uTint: { value: new THREE.Vector3(1, 1, 1) }, uHurt: { value: 0 }, uFlash: { value: 0 }, uNV: { value: 0 } },
  vertexShader: `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.); }`,
  fragmentShader: `
  uniform sampler2D tDiffuse; uniform float uTime, uVig, uGrain, uCA, uSat, uHurt, uFlash, uNV, uSharp; uniform vec3 uTint; uniform vec2 uPx; varying vec2 vUv;
  float rnd(vec2 p){ return fract(sin(dot(p, vec2(12.9898,78.233)) + uTime*7.13) * 43758.5453); }
  void main(){
    vec2 d = vUv - 0.5; float r2 = dot(d,d);
    vec2 off = d * (uCA + uHurt*0.006) * (0.5 + r2*4.);
    vec3 c = vec3(texture2D(tDiffuse, vUv + off).r, texture2D(tDiffuse, vUv).g, texture2D(tDiffuse, vUv - off).b);
    // sharpen (unsharp mask): crisp edges and textures, also when the resolution has been lowered
    vec3 nb = texture2D(tDiffuse, vUv + vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.)).rgb + texture2D(tDiffuse, vUv + vec2(0., uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0., uPx.y)).rgb;
    c = max(c + (c - nb * 0.25) * uSharp, 0.);
    // grade: slightly warm highlights, teal-ish shadows (very subtle), saturation control
    float l = dot(c, vec3(0.2126,0.7152,0.0722));
    vec3 shadowT = vec3(0.96, 1.0, 1.04), highT = vec3(1.04, 1.0, 0.95);
    c *= mix(shadowT, highT, smoothstep(0.05, 0.8, l));
    // a gentle S-curve: deeper shadows, clean highlights - less washed-out, more like a photo
    c = mix(c, c * c * (3.0 - 2.0 * clamp(c, 0., 1.)), 0.22);
    l = dot(c, vec3(0.2126,0.7152,0.0722));
    c = mix(vec3(l), c, uSat * 1.06 * (1.0 - uHurt*0.75));
    c *= uTint;
    // damage: red edge pulse
    c = mix(c, c * vec3(1.4, 0.35, 0.3), uHurt * smoothstep(0.08, 0.35, r2));
    // night vision
    if (uNV > 0.) { float nl = dot(c, vec3(0.3,0.59,0.11)) * 6.0; vec3 nv = vec3(0.25, 1.0, 0.35) * nl; c = mix(c, nv, uNV); }
    // vignette + grain
    c *= 1.0 - uVig * smoothstep(0.08, 0.7, r2 * 1.6);
    c += (rnd(vUv*vec2(1920.,1080.)) - 0.5) * uGrain * (0.4 + uNV*2.0);
    c += uFlash;
    gl_FragColor = vec4(max(c, 0.), 1.);
  }`,
};

export class Post {
  constructor(renderer, scene, camera, vmScene, vmCamera) {
    this.renderer = renderer;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: 4 });
    this.composer = new EffectComposer(renderer, rt);
    this.world = new RenderPass(scene, camera);
    this.vm = new RenderPass(vmScene, vmCamera); this.vm.clear = false; this.vm.clearDepth = true;
    this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / 2, size.y / 2), 0.22, 0.5, 0.94);
    this.grade = new ShaderPass(GradeShader);
    this.out = new OutputPass();
    for (const p of [this.world, this.vm, this.bloom, this.grade, this.out]) this.composer.addPass(p);
  }
  setQuality(q) {
    this.bloom.enabled = q !== 'low';
    this.composer.renderTarget1.samples = this.composer.renderTarget2.samples = q === 'low' ? 0 : 4;
  }
  setSize(w, h) { this.composer.setSize(w, h); const s = this.renderer.getDrawingBufferSize(new THREE.Vector2()); this.grade.uniforms.uPx.value.set(1 / s.x, 1 / s.y); }
  render(dt) { this.grade.uniforms.uTime.value += dt; this.composer.render(dt); }
  get U() { return this.grade.uniforms; }
}
