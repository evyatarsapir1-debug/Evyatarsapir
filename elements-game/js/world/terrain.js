// Terrain of Sennvale: a deterministic height function (rolling hills, a lake basin, the Windmere Heights plateau with a
// cliff for the waterfall, flattened ground for the village / Circle of Four / shrine, trodden paths, a ring of high
// mountains) sampled into a 2 m height grid for physics, and drawn with a splat shader that blends grass, soil, rock
// (triplanar on cliffs), sand and snow with matching normal maps.
import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { clamp, smoothstep, lerp, segDist } from '../core/util.js';
import { WORLD_HALF, PLACES, PATHS, STREAM, PLAY_RADIUS, SNOW, SNOW_S, coastZ, snowAt } from './layout.js';

const N = new Simplex(1337), N2 = new Simplex(4242);
const GRID = 2;                              // physics height grid spacing (m)
const RES = Math.round((WORLD_HALF * 2) / GRID);

function flatten(h, target, x, z, cx, cz, r, blend) {
  const d = Math.hypot(x - cx, z - cz); if (d > r + blend) return h;
  return lerp(h, target, 1 - smoothstep(r, r + blend, d));
}
// a rock column: flat top of radius r at height top, sides falling away over `blend` metres (craggy)
function spire(h, x, z, cx, cz, top, r, blend) {
  const d = Math.hypot(x - cx, z - cz); if (d > r + blend + 6) return h;
  if (d <= r) return top;
  const n = N.noise(x * 0.11, z * 0.11) * 4 + N.ridged(x / 9, z / 9, 2) * 2.5;
  const k = 1 - smoothstep(r, r + blend, d + n);
  // ledges: the drop comes in steps
  const kk = Math.pow(k, 0.55), step = Math.floor(kk * 6) / 6, ks = lerp(kk, step, 0.35);
  return Math.max(h, lerp(h, top, ks));
}
// distance to a polyline
function polyDist(x, z, pts) {
  let best = 1e9, bt = 0;
  for (let i = 0; i < pts.length - 1; i++) { const [d, t] = segDist(x, z, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1]); if (d < best) { best = d; bt = i + t; } }
  return [best, bt];
}
// the natural landscape (no stream carving)
function baseH(x, z) {
  let h = 5 + N.fbm(x / 300, z / 300, 4) * 14 + N.fbm(x / 80, z / 80, 4) * 3.5;
  const hilly = smoothstep(-0.2, 0.6, N2.fbm(x / 400, z / 400, 2));
  return h + N.ridged(x / 140, z / 140, 4) * 9 * hilly;
}
// the level a region is built on: its own h, or the natural ground at its centre
const regionH = (R) => R.h ?? (R._h ??= baseH(R.x, R.z));
export function heightRaw(x, z) {
  const r = Math.hypot(x, z);
  let h = baseH(x, z);
  // mountains around the valley (and far away, smaller ranges for the horizon)
  const mr = smoothstep(PLAY_RADIUS - 30, 470, r) * (1 - smoothstep(1600, 3200, r) * 0.65);
  if (mr > 0) h += mr * (55 + N.ridged(x / 170, z / 170, 6) * 150 + N2.fbm(x / 600, z / 600, 3) * 40);
  // Windmere Heights plateau: a sharp cliff on the lake side (the waterfall), a long ramp from the west
  const H = PLACES.highland, dx = x - H.x, dz = z - H.z, d = Math.hypot(dx, dz) || 1;
  const steep = smoothstep(0.1, 0.6, dz / d) * smoothstep(-70, -25, dx);
  const blend = lerp(85, 9, steep);
  const target = H.h + N.fbm(x / 60, z / 60, 3) * 1.6;
  if (d < H.r + blend) h = Math.max(h, lerp(h, target, 1 - smoothstep(H.r, H.r + blend, d)));
  // (the Sky Sanctums float high in the air on islands of rock: no mountain holds them up; see floatrock.js) — the
  // northern one hangs over a valley cut into the mountains, so the peaks keep well clear of its rock
  { const A = PLACES.airN, d = Math.hypot(x - A.x, z - A.z); if (d < A.r + 140) h = Math.min(h, lerp(A.top - 70, h, smoothstep(A.r + 20, A.r + 140, d))); }
  // lake basin
  const L = PLACES.lake, ld = Math.hypot(x - L.x, z - L.z), ang = Math.atan2(z - L.z, x - L.x);
  const R = L.r + N.noise(Math.cos(ang) * 1.3 + 7, Math.sin(ang) * 1.3) * 12;
  if (ld < R * 1.5) {
    const prof = ld < R ? 0.9 - 9 * Math.pow(1 - ld / R, 0.65) : 0.9 + (ld - R) * 0.06;
    h = lerp(h, Math.min(h, prof), 1 - smoothstep(R * 0.92, R * 1.5, ld));
  }
  // places built on flattened ground
  const V = PLACES.village; h = flatten(h, V.h + N.fbm(x / 40, z / 40, 2) * 0.6, x, z, V.x, V.z, V.r, 45);
  const C = PLACES.circle; h = flatten(h, C.h, x, z, C.x, C.z, C.r, 40);
  const S = PLACES.shrine; h = flatten(h, S.h, x, z, S.x, S.z, S.r, 55);
  const G = PLACES.grove; h = flatten(h, 6 + N.fbm(x / 30, z / 30, 2) * 1.5, x, z, G.x, G.z, G.r, 40);
  // the four peoples' towns, the glacier, and Mount Ashfall (a volcano with a crater, beyond the eastern ridge)
  for (const k of ['north', 'earth', 'fire', 'glacier']) { const R = PLACES[k]; h = flatten(h, regionH(R) + N.fbm(x / 35, z / 35, 2) * 0.35, x, z, R.x, R.z, R.r, 40); }
  { const R = PLACES.south; h = flatten(h, R.h + N.fbm(x / 30, z / 30, 2) * 0.3, x, z, R.x, R.z, R.r, 22); }
  // the great southern sea: a sandy beach, then the sea floor falling away to the deep (the mountains end at the coast,
  // so the south lies open to the horizon); the western Sky Sanctum stands on a stack out in the water
  { const cz = coastZ(x) + N.noise(x / 90, 3.3) * 12 * smoothstep(25, 80, Math.abs(x - PLACES.south.x)), dz = z - cz;
    if (dz > -90) {
      const floor = dz < 0 ? 0.7 - dz * 0.07 : Math.max(0.7 - dz * 0.16, -24 + N.fbm(x / 70, z / 70, 2) * 3);
      h = lerp(h, Math.min(h, floor), smoothstep(-90, -10, dz));
    } }
  { const Vo = PLACES.volcano, vd = Math.hypot(x - Vo.x, z - Vo.z);
    if (vd < 190) { const top = 205, k = 1 - vd / 190; let cone = top * Math.pow(k, 1.6) + N.ridged(x / 40, z / 40, 3) * 10 * k; if (vd < 22) cone = top * Math.pow(1 - 22 / 190, 1.6) - (22 - vd) * 1.6; h = Math.max(h, cone); } }
  // paths: smoothed and slightly sunk
  for (const p of PATHS) { const [pd] = polyDist(x, z, p); if (pd < 5) h -= 0.22 * (1 - pd / 5); }
  return h;
}
// the stream carved into the plateau
function streamCarve(x, z, h) {
  const [d] = polyDist(x, z, STREAM);
  if (d > 8) return h;
  return h - 1.8 * (1 - smoothstep(1.5, 7, d));
}
export function heightAnalytic(x, z) { return streamCarve(x, z, heightRaw(x, z)); }
export function pathWeight(x, z) {
  let w = 0; for (const p of PATHS) { const [pd] = polyDist(x, z, p); w = Math.max(w, 1 - smoothstep(1.4, 3.4, pd + N.noise(x * 0.3, z * 0.3) * 0.8)); }
  return w;
}

export class Terrain {
  constructor(scene, textures, quality) {
    this.scene = scene; this.tx = textures; this.quality = quality;
    this.H = new Float32Array((RES + 1) * (RES + 1));
    for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) this.H[j * (RES + 1) + i] = heightAnalytic(-WORLD_HALF + i * GRID, -WORLD_HALF + j * GRID);
    this.streamPts = STREAM.map(([x, z]) => [x, z, heightRaw(x, z) - 0.75]);
    this.material = this._material();
    this._mesh();
    this._ring();
    this._heightTexture();
  }
  // bilinear height from the grid (fast, used by physics every frame)
  heightAt(x, z) {
    const fx = clamp((x + WORLD_HALF) / GRID, 0, RES - 0.001), fz = clamp((z + WORLD_HALF) / GRID, 0, RES - 0.001);
    const i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, W = RES + 1, H = this.H;
    const a = H[j * W + i], b = H[j * W + i + 1], c = H[(j + 1) * W + i], d = H[(j + 1) * W + i + 1];
    return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
  }
  normalAt(x, z, out = new THREE.Vector3()) {
    const e = 1, hl = this.heightAt(x - e, z), hr = this.heightAt(x + e, z), hd = this.heightAt(x, z - e), hu = this.heightAt(x, z + e);
    return out.set(hl - hr, 2 * e, hd - hu).normalize();
  }
  // water surface height here, or null (the lake, and the stream on the heights)
  waterAt(x, z) {
    const L = PLACES.lake; if (Math.hypot(x - L.x, z - L.z) < L.r * 1.35 && this.heightAt(x, z) < 0) return 0;
    if (z > 200 && this.heightAt(x, z) < 0) return 0;   // the sea
    const [d, t] = polyDist(x, z, this.streamPts);
    if (d < 4.5) { const i = Math.min(this.streamPts.length - 2, Math.floor(t)), k = t - i; const y = lerp(this.streamPts[i][2], this.streamPts[i + 1][2], k); if (this.heightAt(x, z) < y) return y; }
    return null;
  }
  surfaceAt(x, z) {
    const h = this.heightAt(x, z), n = this.normalAt(x, z);
    if (h < 1.6 && (z > 200 || Math.hypot(x - PLACES.lake.x, z - PLACES.lake.z) < PLACES.lake.r * 1.4)) return 3;   // sand
    if (n.y < 0.8) return 2;                                                                            // rock
    if (pathWeight(x, z) > 0.5) return 2.2;                                                             // trodden earth
    return 1;                                                                                            // grass
  }
  _material() {
    const T = this.tx, g = T.get('grass'), d = T.get('dirt'), r = T.get('rock'), s = T.get('sand');
    const m = new THREE.MeshStandardMaterial({ map: g.map, roughness: 0.95, metalness: 0 });
    const U = { tGrassN: { value: g.normal }, tDirt: { value: d.map }, tDirtN: { value: d.normal }, tRock: { value: r.map }, tRockN: { value: r.normal }, tSand: { value: s.map }, tSandN: { value: s.normal }, uScorch: { value: new THREE.Vector4(0, 0, 0, 0) }, uSnowZone: { value: new THREE.Vector4(SNOW.x, SNOW.z, SNOW.r, SNOW.blend) }, uSnowZone2: { value: new THREE.Vector4(SNOW_S.x, SNOW_S.z, SNOW_S.r, SNOW_S.blend) }, uAsh: { value: new THREE.Vector4(PLACES.fire.x, PLACES.fire.z, PLACES.volcano.x, PLACES.volcano.z) }, uSanct: { value: new THREE.Vector2(PLACES.sanctum.x, PLACES.sanctum.z) } };
    m.userData.U = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPath;\nvarying vec3 vWPos; varying vec3 vWN; varying float vPath;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vPath = aPath;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tGrassN, tDirt, tDirtN, tRock, tRockN, tSand, tSandN;
uniform vec4 uSnowZone, uSnowZone2, uAsh; uniform vec2 uSanct;
varying vec3 vWPos; varying vec3 vWN; varying float vPath;
vec3 gW; float gRock, gSand, gPath, gSnow, gWet;
float hash12(vec2 p){ vec3 p3 = fract(vec3(p.xyx) * .1031); p3 += dot(p3, p3.yzx + 33.33); return fract((p3.x + p3.y) * p3.z); }
// texture with the tiling broken up (two rotated scales mixed by a macro pattern)
vec4 tex2(sampler2D t, vec2 uv){ vec4 a = texture2D(t, uv); vec4 b = texture2D(t, uv * 0.37 + vec2(0.31, 0.77)); float m = texture2D(tDirt, uv * 0.031).r; return mix(a, b, smoothstep(0.35, 0.65, m)); }
vec3 triRock(vec3 p, vec3 n, float sc){ vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x+w.y+w.z); return texture2D(tRock, p.zy*sc).rgb*w.x + texture2D(tRock, p.xz*sc).rgb*w.y + texture2D(tRock, p.xy*sc).rgb*w.z; }
vec3 triRockN(vec3 p, vec3 n, float sc){ vec3 w = pow(abs(n), vec3(4.0)); w /= (w.x+w.y+w.z);
  vec3 nx = texture2D(tRockN, p.zy*sc).xyz*2.0-1.0, ny = texture2D(tRockN, p.xz*sc).xyz*2.0-1.0, nz = texture2D(tRockN, p.xy*sc).xyz*2.0-1.0;
  return normalize(n + vec3(0.0, nx.y, nx.x)*w.x*sign(n.x) + vec3(ny.x, 0.0, ny.y)*w.y + vec3(nz.x, nz.y, 0.0)*w.z*sign(n.z)); }
`)
        .replace('#include <map_fragment>', `
  vec3 Nw = normalize(vWN); float slope = 1.0 - Nw.y; vec2 uv = vWPos.xz;
  float macro = texture2D(tDirt, uv * 0.004).r;
  gRock = smoothstep(0.24, 0.42, slope + (macro - 0.5) * 0.12);
  gSand = (1.0 - smoothstep(0.9, 2.4, vWPos.y + (macro-0.5)*1.5)) * (1.0 - gRock);
  gPath = vPath * (1.0 - gRock) * (1.0 - gSand);
  // the snowfield of the north: snow on everything that is not a cliff, and a much lower snow line behind it
  // (the edge breaks up into drifts and bare patches: no hard line between the snow and the forest)
  float snPatch = texture2D(tDirt, uv * 0.021).r * 0.6 + texture2D(tSand, uv * 0.067).r * 0.4;
  float nz = 1.0 - smoothstep(uSnowZone.z, uSnowZone.z + uSnowZone.w, length(vWPos.xz - uSnowZone.xy) + (macro - 0.5) * 40.0 + (snPatch - 0.5) * 46.0);
  nz = max(nz, 1.0 - smoothstep(uSnowZone2.z, uSnowZone2.z + uSnowZone2.w, length(vWPos.xz - uSnowZone2.xy) + (macro - 0.5) * 40.0 + (snPatch - 0.5) * 46.0));
  float nFar = 1.0 - smoothstep(0.0, 160.0, length(vWPos.xz - uSnowZone.xy) - uSnowZone.z);
  // ash: dark volcanic soil around Cinderhold and on Mount Ashfall (no snow there)
  float ash = max(1.0 - smoothstep(40.0, 95.0, length(vWPos.xz - uAsh.xy) + (macro - 0.5) * 30.0), 1.0 - smoothstep(120.0, 200.0, length(vWPos.xz - uAsh.zw)));
  // snow settles on ledges and gentle slopes; steep faces stay bare rock (crisp ridges instead of white smears)
  float bigM = texture2D(tDirt, uv * 0.0011).r;
  gSnow = smoothstep(mix(62.0, 22.0, nFar), mix(90.0, 40.0, nFar), vWPos.y + macro * 20.0 + (bigM - 0.5) * 30.0) * smoothstep(0.5 + (snPatch - 0.5) * 0.2, 0.18, slope);
  gSnow = max(gSnow, nz * smoothstep(0.75, 0.3, slope)) * (1.0 - ash);
  gSnow *= smoothstep(38.0, 70.0, length(vWPos.xz - uSanct));   // Windmere's spire: bare rock and grass, no snow
  gWet = (1.0 - smoothstep(0.0, 0.7, vWPos.y)) ;
  vec3 grass = tex2(map, uv * 0.18).rgb;
  vec3 grass2 = tex2(map, uv * 0.05).rgb;
  grass = mix(grass, grass2, 0.4);
  grass *= mix(vec3(1.05, 1.0, 0.85), vec3(0.85, 1.0, 0.9), macro);                     // drier / lusher patches
  vec3 dirt = tex2(tDirt, uv * 0.22).rgb;
  vec3 sand = tex2(tSand, uv * 0.2).rgb;
  vec3 rock = triRock(vWPos, Nw, 0.07);
  // big strata and colour bands on the mountains (the small rock texture alone greys out with distance)
  rock *= mix(0.72, 1.18, bigM) * mix(vec3(1.04, 0.98, 0.92), vec3(0.92, 0.96, 1.02), texture2D(tSand, uv * 0.0023 + vec2(0.0, vWPos.y * 0.004)).r);
  vec3 col = grass;
  col = mix(col, dirt, gPath);
  col = mix(col, sand, gSand);
  col = mix(col, rock, gRock);
  col = mix(col, mix(dirt, rock, 0.5) * vec3(0.32, 0.29, 0.28), ash * (1.0 - gSand));
  col = mix(col, vec3(0.92, 0.94, 0.98) * (0.94 + texture2D(tSand, uv * 0.11).r * 0.08), gSnow);
  col *= mix(1.0, 0.62, gWet);
  diffuseColor.rgb *= col;
`)
        .replace('#include <roughnessmap_fragment>', `float roughnessFactor = roughness; roughnessFactor = mix(0.95, 0.82, gRock); roughnessFactor = mix(roughnessFactor, 0.35, gWet); roughnessFactor = mix(roughnessFactor, 0.5, gSnow);`)
        .replace('#include <normal_fragment_maps>', `
  {
    vec3 ng = texture2D(tGrassN, uv * 0.18).xyz * 2.0 - 1.0;
    vec3 nd = texture2D(tDirtN, uv * 0.22).xyz * 2.0 - 1.0;
    vec3 ns = texture2D(tSandN, uv * 0.2).xyz * 2.0 - 1.0;
    vec3 tn = mix(mix(mix(ng, nd, gPath), ns, gSand), vec3(0.0,0.0,1.0), gSnow);
    vec3 nW = normalize(Nw + vec3(tn.x, 0.0, tn.y) * 0.9);
    nW = normalize(mix(nW, triRockN(vWPos, Nw, 0.07), gRock));
    normal = normalize((viewMatrix * vec4(nW, 0.0)).xyz);
  }
`);
    };
    return m;
  }
  _mesh() {
    const seg = { low: 220, medium: 340, high: 480 }[this.quality] || 340, S = WORLD_HALF * 2;
    const geo = new THREE.PlaneGeometry(S, S, seg, seg); geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position, path = new Float32Array(pos.count);
    for (let i = 0; i < pos.count; i++) { const x = pos.getX(i), z = pos.getZ(i); pos.setY(i, this.heightAt(x, z)); path[i] = pathWeight(x, z); }
    geo.setAttribute('aPath', new THREE.BufferAttribute(path, 1));
    geo.computeVertexNormals();
    const m = this.mesh = new THREE.Mesh(geo, this.material);
    m.receiveShadow = true; m.castShadow = true; m.name = 'terrain';
    this.scene.add(m);
  }
  // distant mountains out to the horizon (same shader, analytic heights)
  _ring() {
    const rings = 72, segs = 320, /* fine enough for crisp ridgelines on the horizon (~23k vertices) */ pos = [], idx = [], path = [];
    for (let j = 0; j <= rings; j++) {
      const r = 440 * Math.pow(3600 / 440, j / rings);
      for (let i = 0; i <= segs; i++) {
        const a = (i / segs) * Math.PI * 2, x = Math.cos(a) * r, z = Math.sin(a) * r;
        let y = heightRaw(x, z); if (Math.abs(x) < WORLD_HALF - 4 && Math.abs(z) < WORLD_HALF - 4) y -= 6;   // hidden under the main terrain
        pos.push(x, y, z); path.push(0);
      }
    }
    for (let j = 0; j < rings; j++) for (let i = 0; i < segs; i++) { const a = j * (segs + 1) + i, b = a + segs + 1; idx.push(a, b, a + 1, b, b + 1, a + 1); }
    const geo = new THREE.BufferGeometry(); geo.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); geo.setAttribute('aPath', new THREE.Float32BufferAttribute(path, 1)); geo.setIndex(idx); geo.computeVertexNormals();
    const m = new THREE.Mesh(geo, this.material); m.receiveShadow = true; this.scene.add(m); this.ring = m;
  }
  // heights + "can grass grow here" as a float texture for the GPU grass
  _heightTexture() {
    const S = 512, data = new Float32Array(S * S * 4);
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = -WORLD_HALF + (i + 0.5) / S * WORLD_HALF * 2, z = -WORLD_HALF + (j + 0.5) / S * WORLD_HALF * 2;
      const h = this.heightAt(x, z), n = this.normalAt(x, z), k = (j * S + i) * 4;
      let dens = smoothstep(0.78, 0.9, n.y) * smoothstep(1.4, 2.6, h) * (1 - smoothstep(55, 70, h)) * (1 - pathWeight(x, z) * 0.95);
      const P = [PLACES.circle, PLACES.north, PLACES.earth, PLACES.fire, PLACES.glacier]; for (const p of P) if (Math.hypot(x - p.x, z - p.z) < p.r - 4) dens = 0;
      dens *= 1 - smoothstep(0.08, 0.6, snowAt(x, z));   // grass thins out gradually into the snow
      if (Math.hypot(x - PLACES.fire.x, z - PLACES.fire.z) < 80) dens *= 0.15;
      data[k] = h; data[k + 1] = dens; data[k + 2] = N2.fbm(x / 50, z / 50, 2) * 0.5 + 0.5; data[k + 3] = 1;
    }
    const t = new THREE.DataTexture(data, S, S, THREE.RGBAFormat, THREE.FloatType);
    t.magFilter = THREE.NearestFilter; t.minFilter = THREE.NearestFilter; t.needsUpdate = true;
    this.heightTex = t;
  }
  // grass / props can be removed around a building
  clearGrass(x, z, r) {
    const t = this.heightTex, S = 512, d = t.image.data;
    const i0 = Math.floor((x - r + WORLD_HALF) / (WORLD_HALF * 2) * S), i1 = Math.ceil((x + r + WORLD_HALF) / (WORLD_HALF * 2) * S);
    const j0 = Math.floor((z - r + WORLD_HALF) / (WORLD_HALF * 2) * S), j1 = Math.ceil((z + r + WORLD_HALF) / (WORLD_HALF * 2) * S);
    for (let j = Math.max(0, j0); j <= Math.min(S - 1, j1); j++) for (let i = Math.max(0, i0); i <= Math.min(S - 1, i1); i++) d[(j * S + i) * 4 + 1] = 0;
    t.needsUpdate = true;
  }
}
