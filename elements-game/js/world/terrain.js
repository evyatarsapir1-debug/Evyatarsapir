// Terrain of Sennvale: a deterministic height function (rolling hills, a lake basin, the Windmere Heights plateau with a
// cliff for the waterfall, flattened ground for the village / Circle of Four / shrine, trodden paths, a ring of high
// mountains) sampled into a 2 m height grid for physics, and drawn with a splat shader that blends grass, soil, rock
// (triplanar on cliffs), sand and snow with matching normal maps.
import * as THREE from 'three';
import { Simplex } from '../core/noise.js';
import { clamp, smoothstep, lerp, segDist } from '../core/util.js';
import { WORLD_HALF, PLACES, PATHS, STREAM, PLAY_RADIUS, SNOW, SNOW_S, coastZ, snowAt, OUTER_HALF } from './layout.js';
import { OUTER, ESEA_X } from './layout.js';
import { GRID, RES, heightRaw, heightAnalytic, pathWeight, polyDist, climate, roadWeight } from './height.js';
import { OuterLand } from './outer.js';
export { heightRaw, heightAnalytic, pathWeight };

const N2 = new Simplex(4242);

export class Terrain {
  constructor(scene, textures, quality) {
    this.scene = scene; this.tx = textures; this.quality = quality;
    this.H = new Float32Array((RES + 1) * (RES + 1));
    for (let j = 0; j <= RES; j++) for (let i = 0; i <= RES; i++) this.H[j * (RES + 1) + i] = heightAnalytic(-WORLD_HALF + i * GRID, -WORLD_HALF + j * GRID);
    this.streamPts = STREAM.map(([x, z]) => [x, z, heightRaw(x, z) - 0.75]);
    this.material = this._material();
    this._mesh();
    this.outer = new OuterLand(this);
    this._heightTexture();
  }
  // bilinear height from the grid (fast, used by physics every frame)
  heightAt(x, z) {
    if (x < -WORLD_HALF || x > WORLD_HALF || z < -WORLD_HALF || z > WORLD_HALF) return this.outer ? this.outer.heightAt(x, z) : heightAnalytic(x, z);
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
    if (Math.abs(x) > WORLD_HALF - 2 || Math.abs(z) > WORLD_HALF - 2) return this.heightAt(x, z) < 0 ? 0 : null;   // the wide world: seas, rivers and lakes all lie at sea level
    const L = PLACES.lake; if (Math.hypot(x - L.x, z - L.z) < L.r * 1.35 && this.heightAt(x, z) < 0) return 0;
    if (z > 200 && this.heightAt(x, z) < 0) return 0;   // the sea
    const [d, t] = polyDist(x, z, this.streamPts);
    if (d < 4.5) { const i = Math.min(this.streamPts.length - 2, Math.floor(t)), k = t - i; const y = lerp(this.streamPts[i][2], this.streamPts[i + 1][2], k); if (this.heightAt(x, z) < y) return y; }
    return null;
  }
  surfaceAt(x, z) {
    const h = this.heightAt(x, z), n = this.normalAt(x, z);
    if (Math.abs(x) > WORLD_HALF || Math.abs(z) > WORLD_HALF) { const c = climate(x, z); if (h < 1.6 || c.sand > 0.5) return 3; if (n.y < 0.8) return 2; if (roadWeight(x, z) > 0.5) return 2.2; return 1; }
    if (h < 1.6 && (z > 200 || Math.hypot(x - PLACES.lake.x, z - PLACES.lake.z) < PLACES.lake.r * 1.4)) return 3;   // sand
    if (n.y < 0.8) return 2;                                                                            // rock
    if (pathWeight(x, z) > 0.5) return 2.2;                                                             // trodden earth
    return 1;                                                                                            // grass
  }
  _material() {
    const T = this.tx, g = T.get('grass'), d = T.get('dirt'), r = T.get('rock'), s = T.get('sand');
    const m = new THREE.MeshStandardMaterial({ map: g.map, roughness: 0.95, metalness: 0 });
    const U = { tGrassN: { value: g.normal }, tDirt: { value: d.map }, tDirtN: { value: d.normal }, tRock: { value: r.map }, tRockN: { value: r.normal }, tSand: { value: s.map }, tSandN: { value: s.normal }, uScorch: { value: new THREE.Vector4(0, 0, 0, 0) }, uSnowZone: { value: new THREE.Vector4(SNOW.x, SNOW.z, SNOW.r, SNOW.blend) }, uSnowZone2: { value: new THREE.Vector4(SNOW_S.x, SNOW_S.z, SNOW_S.r, SNOW_S.blend) }, uAsh: { value: new THREE.Vector4(PLACES.fire.x, PLACES.fire.z, PLACES.volcano.x, PLACES.volcano.z) }, uSanct: { value: new THREE.Vector2(PLACES.sanctum.x, PLACES.sanctum.z) }, uDesert: { value: new THREE.Vector4(OUTER.desert.x, OUTER.desert.z, OUTER.desert.r * 0.5, OUTER.desert.r * 0.85) }, uIsles: { value: ESEA_X } };
    m.userData.U = U;
    m.onBeforeCompile = (sh) => {
      Object.assign(sh.uniforms, U);
      sh.vertexShader = sh.vertexShader
        .replace('#include <common>', '#include <common>\nattribute float aPath;\nvarying vec3 vWPos; varying vec3 vWN; varying float vPath;')
        .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz; vWN = normalize(mat3(modelMatrix) * objectNormal); vPath = aPath;');
      sh.fragmentShader = sh.fragmentShader
        .replace('#include <common>', `#include <common>
uniform sampler2D tGrassN, tDirt, tDirtN, tRock, tRockN, tSand, tSandN;
uniform vec4 uSnowZone, uSnowZone2, uAsh, uDesert; uniform vec2 uSanct; uniform float uIsles;
varying vec3 vWPos; varying vec3 vWN; varying float vPath;
vec3 gW; float gRock, gSand, gPath, gSnow, gWet;
float desertK;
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
  float ash = max(1.0 - smoothstep(${(PLACES.fire.r * 0.95).toFixed(1)}, ${(PLACES.fire.r * 0.95 + 55).toFixed(1)}, length(vWPos.xz - uAsh.xy) + (macro - 0.5) * 30.0), 1.0 - smoothstep(120.0, 200.0, length(vWPos.xz - uAsh.zw)));
  ash = max(ash, smoothstep(uIsles - 160.0, uIsles + 40.0, vWPos.x + (macro - 0.5) * 120.0) * 0.85);   // the Fire Isles: dark volcanic soil
  // the far north: everything under snow; the Saffron Waste: sand and dunes
  nz = max(nz, 1.0 - smoothstep(-2150.0, -1500.0, vWPos.z + (macro - 0.5) * 160.0 + (snPatch - 0.5) * 90.0));
  float desert = 1.0 - smoothstep(uDesert.z, uDesert.w, length(vWPos.xz - uDesert.xy) + (macro - 0.5) * 140.0);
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
  col = mix(col, sand * vec3(1.12, 0.98, 0.8), desert * (1.0 - gRock * 0.6));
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
    // drawn as 8 x 8 blocks that share the same vertices: only the blocks in view are drawn (and only the ones near you
    // in the shadow map) instead of the whole valley, twice, every frame. The ground itself is exactly the same.
    const g = this.mesh = new THREE.Group(), B = 8, src = geo.index.array, P = pos.array, v = new THREE.Vector3(); g.name = 'terrain';
    for (let bj = 0; bj < B; bj++) for (let bi = 0; bi < B; bi++) {
      const i0 = Math.round(bi * seg / B), i1 = Math.round((bi + 1) * seg / B), j0 = Math.round(bj * seg / B), j1 = Math.round((bj + 1) * seg / B), idx = new Uint32Array((i1 - i0) * (j1 - j0) * 6), box = new THREE.Box3();
      for (let j = j0, o = 0; j < j1; j++, o += (i1 - i0) * 6) idx.set(src.subarray((j * seg + i0) * 6, (j * seg + i1) * 6), o);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) box.expandByPoint(v.fromArray(P, (j * (seg + 1) + i) * 3));
      const b = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'uv', 'aPath']) b.setAttribute(k, geo.attributes[k]);
      b.setIndex(new THREE.BufferAttribute(idx, 1)); b.boundingBox = box; b.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(b, this.material); m.receiveShadow = true; m.castShadow = true; m.name = 'terrain'; g.add(m);
    }
    this.scene.add(g);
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
      if (Math.hypot(x - PLACES.fire.x, z - PLACES.fire.z) < PLACES.fire.r + 30) dens *= 0.15;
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
