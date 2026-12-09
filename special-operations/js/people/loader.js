// Loads the real human models (Microsoft Rocketbox, MIT): glTF JSON wrapped as ES modules (hosted pages may forbid
// fetch but never module scripts), rebuilt into an in-memory GLB for GLTFLoader; textures load as plain images.
import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';

const BASE = './assets/people/web/';
const loader = new GLTFLoader();
loader.register((parser) => { parser.textureLoader = new THREE.TextureLoader(parser.options.manager); parser.textureLoader.setCrossOrigin('anonymous'); return { name: 'imgTextures' }; });

async function loadGltf(url) {
  const mod = await import(new URL(url, document.baseURI).href);
  const J = { ...mod.default, buffers: (mod.default.buffers || []).map((b) => ({ ...b })) };
  let bin = null; const buf = J.buffers[0];
  if (buf?.uri?.startsWith('data:')) { const s = atob(buf.uri.slice(buf.uri.indexOf(',') + 1)); bin = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) bin[i] = s.charCodeAt(i); delete buf.uri; }
  const js = new TextEncoder().encode(JSON.stringify(J));
  const jl = (js.length + 3) & ~3, bl = bin ? (bin.length + 3) & ~3 : 0;
  const out = new Uint8Array(12 + 8 + jl + (bin ? 8 + bl : 0)), dv = new DataView(out.buffer);
  dv.setUint32(0, 0x46546c67, true); dv.setUint32(4, 2, true); dv.setUint32(8, out.length, true);
  dv.setUint32(12, jl, true); dv.setUint32(16, 0x4e4f534a, true); out.fill(0x20, 20, 20 + jl); out.set(js, 20);
  if (bin) { const o = 20 + jl; dv.setUint32(o, bl, true); dv.setUint32(o + 4, 0x004e4942, true); out.set(bin, o + 8); }
  const base = url.slice(0, url.lastIndexOf('/') + 1);
  return new Promise((res, rej) => loader.parse(out.buffer, base, res, rej));
}
// walk / run clips carry forward travel in the root: take it out (the game moves people itself)
function stripRootMotion(clip) {
  for (const t of clip.tracks) {
    if (t.name !== 'Bip01.position') continue;
    const v = t.values, T = t.times, n = T.length; if (n < 2) continue;
    const t0 = T[0], span = (T[n - 1] - t0) || 1, dx = v[(n - 1) * 3] - v[0], dz = v[(n - 1) * 3 + 2] - v[2], x0 = v[0], z0 = v[2];
    for (let i = 0; i < n; i++) { const k = (T[i] - t0) / span; v[i * 3] -= x0 + dx * k; v[i * 3 + 2] -= z0 + dz * k; }
  }
}
const tpl = new Map();
let clipsP = null;
export function loadClips() {
  return (clipsP ||= loadGltf(BASE + 'anims.js').then((g) => { for (const c of g.animations) stripRootMotion(c); return Object.fromEntries(g.animations.map((a) => [a.name, a])); }));
}
export function loadAvatar(name) {
  if (tpl.has(name)) return tpl.get(name);
  const p = loadGltf(`${BASE}av/${name}.js`).then((g) => {
    g.scene.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; o.frustumCulled = false; for (const m of [o.material].flat()) { m.envMapIntensity = 0.6; } } });
    const hb = new THREE.Box3().setFromObject(g.scene), h = (hb.max.y - hb.min.y) * 0.01;
    return { scene: g.scene, k: h > 1 ? 1.8 / h : 1, name };
  });
  tpl.set(name, p); return p;
}
