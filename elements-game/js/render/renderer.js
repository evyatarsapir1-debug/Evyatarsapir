// WebGL renderer + post-processing chain: HDR scene -> bloom (glowing fire, sparks, lightning) -> ACES filmic tone
// mapping -> anti-aliasing. Quality presets scale resolution, shadows, grass density and effects.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
import { FXAAShader } from 'three/addons/shaders/FXAAShader.js';

export const QUALITY = {
  low:    { pixelRatio: 0.75, bloom: false, aa: 'fxaa', grass: 0.35, trees: 0.5, viewDist: 0.6 },
  medium: { pixelRatio: 1.0, bloom: true, aa: 'fxaa', grass: 0.7, trees: 0.8, viewDist: 0.85 },
  high:   { pixelRatio: 1.5, bloom: true, aa: 'fxaa', grass: 1.0, trees: 1.0, viewDist: 1 },
};
// phones: less grass and fewer distant trees (the GPU there is many times slower)
if (typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches) for (const [k, f] of [['low', 0.7], ['medium', 0.6], ['high', 0.7]]) { QUALITY[k].grass *= f; QUALITY[k].trees *= 0.8; QUALITY[k].viewDist *= 0.9; }
// a gentle colour grade + vignette (cinematic look)
const GradeShader = {
  uniforms: { tDiffuse: { value: null }, uTexel: { value: new THREE.Vector2(1 / 1024, 1 / 1024) }, uSharp: { value: 0.35 }, uVig: { value: 0.32 }, uSat: { value: 1.08 }, uHurt: { value: 0 }, uFlash: { value: 0 }, uAvatar: { value: 0 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
  fragmentShader: `uniform sampler2D tDiffuse; uniform vec2 uTexel; uniform float uSharp, uVig, uSat, uHurt, uFlash, uAvatar; varying vec2 vUv;
    void main(){ vec4 c = texture2D(tDiffuse, vUv);
      // light sharpening: crisper detail after the upscale
      vec3 nb = texture2D(tDiffuse, vUv + vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uTexel.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, uTexel.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uTexel.y)).rgb;
      c.rgb = max(c.rgb + (c.rgb - nb * 0.25) * uSharp, 0.0); float l = dot(c.rgb, vec3(0.299,0.587,0.114)); c.rgb = mix(vec3(l), c.rgb, uSat);
      c.rgb = mix(c.rgb, c.rgb * vec3(1.03, 1.0, 0.96), 0.5);
      vec2 d = vUv - 0.5; float v = 1.0 - dot(d, d) * uVig * 2.2; c.rgb *= v;
      c.rgb = mix(c.rgb, vec3(0.6, 0.05, 0.03), uHurt * smoothstep(0.15, 0.7, length(d)));
      // Avatar State: a cool, charged look with a faint blue edge
      float la = dot(c.rgb, vec3(0.299,0.587,0.114)); c.rgb = mix(c.rgb, mix(vec3(la), c.rgb, 1.15) * vec3(0.88, 0.97, 1.12), uAvatar * 0.7);
      c.rgb += uAvatar * vec3(0.0, 0.05, 0.14) * smoothstep(0.25, 0.75, length(d));
      c.rgb += uFlash * vec3(0.8, 0.85, 1.0);
      gl_FragColor = c; }`,
};

export function createRenderer(canvas, quality) {
  const Q = QUALITY[quality] || QUALITY.medium;
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false });
  // phones have dense screens: rendering at 1x CSS pixels looks blurry there, so they get more pixels
  const coarse = matchMedia('(pointer: coarse)').matches, pr = coarse ? { low: 1.1, medium: 1.35, high: 1.75 }[quality] || 1.35 : Q.pixelRatio;
  renderer.setPixelRatio(Math.min(devicePixelRatio, pr));
  renderer.setSize(innerWidth, innerHeight);
  renderer.shadowMap.enabled = true; renderer.shadowMap.type = coarse ? THREE.PCFShadowMap : THREE.PCFSoftShadowMap;   // phones: the soft filter costs too much
  if (coarse) renderer.shadowMap.autoUpdate = false;   // phones redraw the shadows every other frame (see Post.draw)
  renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 0.55;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  return renderer;
}

export class Post {
  constructor(renderer, scene, camera, quality) {
    this.renderer = renderer; this.Q = QUALITY[quality] || QUALITY.medium;
    const size = renderer.getDrawingBufferSize(new THREE.Vector2());
    const rt = new THREE.WebGLRenderTarget(size.x, size.y, { type: THREE.HalfFloatType, samples: quality === 'high' ? 4 : 0 });
    this.composer = new EffectComposer(renderer, rt);
    this.render = new RenderPass(scene, camera); this.composer.addPass(this.render);
    this.coarse = matchMedia('(pointer: coarse)').matches; this.frameN = 0;
    if (this.Q.bloom) { const d = this.coarse ? 4 : 2; this.bloom = new UnrealBloomPass(new THREE.Vector2(size.x / d, size.y / d), 0.35, 0.55, 0.92); this.composer.addPass(this.bloom); }
    this.composer.addPass(new OutputPass());
    this.grade = new ShaderPass(GradeShader); this.composer.addPass(this.grade); this.grade.uniforms.uTexel.value.set(1 / size.x, 1 / size.y);
    if (this.Q.aa === 'fxaa' && quality !== 'high' && !this.coarse) {   // phones: dense screens need no FXAA pass
      this.fxaa = new ShaderPass(FXAAShader); this._fx(size); this.composer.addPass(this.fxaa); }
    addEventListener('resize', () => this.resize());
  }
  _fx(size) { if (this.fxaa) this.fxaa.material.uniforms.resolution.value.set(1 / size.x, 1 / size.y); this.grade?.uniforms.uTexel.value.set(1 / size.x, 1 / size.y); }
  resize() {
    const r = this.renderer; r.setSize(innerWidth, innerHeight); this.composer.setSize(innerWidth, innerHeight);
    this._fx(r.getDrawingBufferSize(new THREE.Vector2()));
  }
  setCamera(cam) { this.render.camera = cam; }
  draw() { if (this.coarse && (this.frameN++ & 1) === 0) this.renderer.shadowMap.needsUpdate = true; this.composer.render(); }
}
