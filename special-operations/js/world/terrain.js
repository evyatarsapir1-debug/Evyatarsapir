// Desert terrain: rolling dunes, a rocky ridge (the sniper's overwatch), a dry riverbed (wadi) the team moves along,
// a dirt road from the base to the village, flattened ground under the base and the village. One height grid feeds
// both the mesh and the physics, so feet, bullets and AI all stand on exactly what you see.
// The material blends sand / rock (by slope) / dirt (roads, tracks) per pixel with a macro variation to hide tiling.
import * as THREE from 'three';
import { fbm2, TEX } from './textures.js';

export const MAP = { size: 1600, cx: -100, cz: -300 };   // terrain square (centre)
// places in the world (metres; -z is north)
export const PLACES = {
  base: { x: 0, z: 0, r: 190 },
  village: { x: 40, z: -640, r: 125, h: 3.0 },
  ridge: { x: -330, z: -560 },          // sniper overwatch, on the ridge top
  wadi: [[60, -120], [110, -250], [90, -380], [120, -500], [85, -560]],
  road: [[0, -70], [-6, -200], [10, -330], [-4, -460], [20, -540], [36, -585]],
  lz: { x: 200, z: -470 },               // landing zone (exfil)
  depot: { x: 235, z: -240 },            // the enemy weapons depot (raid mission)
  airstrip: { x: 120, z: 235, len: 760, w: 26 },   // runway south of the base (runs east-west)
  camp: { x: -430, z: -200, h: 4 },            // enemy camp in the western desert (open world)
  radar: { x: 470, z: -80, h: 11 },             // enemy antenna post on the eastern hills (open world)
  city: { x: 205, z: -587, h: 3, hx: 75, hz: 40 },   // the town east of the village: a main street with apartment blocks and houses (hostages in six of them)
};
const smooth = (e0, e1, x) => { const t = Math.max(0, Math.min(1, (x - e0) / (e1 - e0))); return t * t * (3 - 2 * t); };
function segDist(px, pz, P) {
  let best = 1e9, bt = 0;
  for (let i = 0; i < P.length - 1; i++) {
    const [ax, az] = P[i], [bx, bz] = P[i + 1], dx = bx - ax, dz = bz - az, L = dx * dx + dz * dz;
    const t = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / L)), qx = ax + dx * t - px, qz = az + dz * t - pz, d = Math.hypot(qx, qz);
    if (d < best) { best = d; bt = i + t; }
  }
  return [best, bt];
}
// the analytic height (the mesh/physics use a grid sampled from it)
export function rawHeight(x, z) {
  let h = fbm2(x / 260, z / 260, 4, 3) * 22 - 8;                       // big dunes
  h += Math.pow(fbm2(x / 70 + 9, z / 90, 3, 5), 2) * 7;                 // dune crests
  h += fbm2(x / 14, z / 14, 2, 7) * 0.6;                                // small bumps
  // the ridge: a long rocky spine NW of the village, steep on the village side
  const [rd, rt] = segDist(x, z, [[-520, -260], [-420, -420], [-330, -560], [-300, -720], [-330, -900]]);
  const ridgeH = 34 + fbm2(rt * 0.8, 3, 3, 11) * 14, rock = fbm2(x / 18, z / 18, 4, 13);
  h += ridgeH * Math.exp(-(rd * rd) / (2 * 55 * 55)) + (rock - 0.5) * 9 * Math.exp(-(rd * rd) / (2 * 70 * 70));
  // wadi: a dry riverbed 3 m deep
  const [wd] = segDist(x, z, PLACES.wadi);
  h -= 3.2 * (1 - smooth(6, 20, wd));
  return h;
}
let _grid = null;
export function buildHeights(res) {
  const N = res + 1, S = MAP.size, H = new Float32Array(N * N), step = S / res, x0 = MAP.cx - S / 2, z0 = MAP.cz - S / 2;
  const ridgeTop = rawHeight(PLACES.ridge.x, PLACES.ridge.z);
  for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
    const x = x0 + i * step, z = z0 + j * step; let h = rawHeight(x, z);
    // flat base pad
    const bd = Math.max(Math.abs(x - PLACES.base.x) - 152, Math.abs(z - PLACES.base.z) - 137, 0);
    h = h + (0 - h) * (1 - smooth(0, 45, bd));
    // weapons depot pad
    const dd = Math.max(Math.abs(x - PLACES.depot.x) - 50, Math.abs(z - PLACES.depot.z) - 40, 0);
    h = h + (0 - h) * (1 - smooth(0, 40, dd));
    // open-world outposts: flat pads
    for (const O of [PLACES.camp, PLACES.radar]) { const od = Math.max(Math.abs(x - O.x) - 32, Math.abs(z - O.z) - 28, 0); h = h + (O.h - h) * (1 - smooth(0, 55, od)); }
    { const O = PLACES.city, od = Math.max(Math.abs(x - O.x) - O.hx, Math.abs(z - O.z) - O.hz, 0); h = h + (O.h - h) * (1 - smooth(0, 50, od)); }
    // airstrip: a long flat strip
    { const A = PLACES.airstrip, ad = Math.max(Math.abs(x - A.x) - A.len / 2 - 25, Math.abs(z - A.z) - A.w / 2 - 14, 0); h = h + (0 - h) * (1 - smooth(0, 45, ad)); }
    // village plateau
    const vd = Math.hypot(x - PLACES.village.x, z - PLACES.village.z);
    h = h + (PLACES.village.h - h) * (1 - smooth(PLACES.village.r - 20, PLACES.village.r + 40, vd));
    // sniper ledge
    const sd = Math.hypot(x - PLACES.ridge.x, z - PLACES.ridge.z);
    h = h + (ridgeTop - 0.5 - h) * (1 - smooth(5, 16, sd));
    // ...and the slope in front of it falls away, so a prone shooter has a clear line to the village
    { const fa = Math.atan2(PLACES.village.x - PLACES.ridge.x, PLACES.village.z - PLACES.ridge.z), dx = x - PLACES.ridge.x, dz = z - PLACES.ridge.z;
      const f = dx * Math.sin(fa) + dz * Math.cos(fa), l = Math.abs(dx * Math.cos(fa) - dz * Math.sin(fa));
      if (f > 1.5 && f < 90 && l < 30) { const cap = ridgeTop - 0.5 - 0.25 - (f - 1.5) * 0.22, k = 1 - smooth(10, 30, l); if (h > cap) h = h + (cap - h) * k; } }
    // LZ flat
    const ld = Math.hypot(x - PLACES.lz.x, z - PLACES.lz.z); h = h + (rawHeight(PLACES.lz.x, PLACES.lz.z) - h) * (1 - smooth(10, 30, ld));
    // road: follow a smoothed height, carved into the dunes
    const [rd] = segDist(x, z, PLACES.road);
    if (rd < 30) { const sm = (rawHeight(x - 12, z) + rawHeight(x + 12, z) + rawHeight(x, z - 12) + rawHeight(x, z + 12)) / 4 * 0.5; h = h + (sm - h) * (1 - smooth(4, 26, rd)); }
    H[j * N + i] = h;
  }
  // base and village must still match after the road blend
  _grid = { H, N, step, x0, z0 };
  return _grid;
}
export function heightAt(x, z) {
  const G = _grid; if (!G) return rawHeight(x, z);
  const fx = (x - G.x0) / G.step, fz = (z - G.z0) / G.step;
  const i = Math.max(0, Math.min(G.N - 2, Math.floor(fx))), j = Math.max(0, Math.min(G.N - 2, Math.floor(fz)));
  const u = Math.max(0, Math.min(1, fx - i)), v = Math.max(0, Math.min(1, fz - j)), H = G.H, N = G.N;
  // same triangle split as PlaneGeometry (a-b-d / b-c-d)
  const h00 = H[j * N + i], h10 = H[j * N + i + 1], h01 = H[(j + 1) * N + i], h11 = H[(j + 1) * N + i + 1];
  if (u + v <= 1) return h00 + (h10 - h00) * u + (h01 - h00) * v;
  return h11 + (h01 - h11) * (1 - u) + (h10 - h11) * (1 - v);
}
export function normalAt(x, z, out = new THREE.Vector3()) { const e = 1; return out.set(heightAt(x - e, z) - heightAt(x + e, z), 2 * e, heightAt(x, z - e) - heightAt(x, z + e)).normalize(); }

export function buildTerrain(scene, quality) {
  const res = { low: 300, medium: 420, high: 560, ultra: 700 }[quality] || 420;
  const G = buildHeights(res), N = G.N;
  const geo = new THREE.PlaneGeometry(MAP.size, MAP.size, res, res); geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position, blend = new Float32Array(pos.count * 3), uv = geo.attributes.uv;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k) + MAP.cx, z = pos.getZ(k) + MAP.cz;
    pos.setXYZ(k, x, 0, z);
    // geometry vertex order: rows from -z to +z after rotation? (PlaneGeometry rows go +y -> -y, rotated: -z -> +z)
    const i = Math.round((x - G.x0) / G.step), j = Math.round((z - G.z0) / G.step);
    pos.setY(k, G.H[j * N + i]);
    uv.setXY(k, x / 5, z / 5);
  }
  geo.computeVertexNormals();
  const nor = geo.attributes.normal;
  for (let k = 0; k < pos.count; k++) {
    const x = pos.getX(k), z = pos.getZ(k), ny = nor.getY(k);
    const rock = smooth(0.9, 0.72, ny) + Math.max(0, fbm2(x / 30, z / 30, 3, 51) - 0.68) * 2 * smooth(0.97, 0.85, ny);
    const [rd] = segDist(x, z, PLACES.road), [wd] = segDist(x, z, PLACES.wadi);
    const vd = Math.hypot(x - PLACES.village.x, z - PLACES.village.z), bd = Math.max(Math.abs(x) - 80, Math.abs(z) - 70, 0);
    const dirt = Math.max(1 - smooth(2.5, 5.5, rd), (1 - smooth(4, 10, wd)) * 0.7, (1 - smooth(70, 120, vd)) * 0.55 * fbm2(x / 12, z / 12, 3, 61) * 1.8, (1 - smooth(0, 14, bd)) * 0.6);
    const dark = fbm2(x / 120, z / 120, 3, 71);
    blend[k * 3] = Math.min(1, rock); blend[k * 3 + 1] = Math.min(1, dirt); blend[k * 3 + 2] = dark;
  }
  geo.setAttribute('blend', new THREE.BufferAttribute(blend, 3));
  const S = TEX.sand(), R = TEX.rock(), D = TEX.dirt();
  for (const t of [S.map, S.normalMap, S.roughnessMap]) t.repeat.set(1, 1);
  const mat = new THREE.MeshStandardMaterial({ map: S.map, normalMap: S.normalMap, roughness: 1, metalness: 0 });
  mat.normalScale.set(1.2, 1.2);
  mat.onBeforeCompile = (sh) => {
    sh.uniforms.rockMap = { value: R.map }; sh.uniforms.rockN = { value: R.normalMap }; sh.uniforms.dirtMap = { value: D.map }; sh.uniforms.dirtN = { value: D.normalMap };
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec3 blend; varying vec3 vBlend; varying vec2 vWuv;')
      .replace('#include <uv_vertex>', '#include <uv_vertex>\nvBlend = blend; vWuv = uv;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform sampler2D rockMap, rockN, dirtMap, dirtN; varying vec3 vBlend; varying vec2 vWuv;')
      .replace('#include <map_fragment>', `
        vec4 sandC = texture2D(map, vWuv);
        vec4 sandFar = texture2D(map, vWuv * 0.073 + 0.31);
        vec4 rockC = texture2D(rockMap, vWuv * 0.6);
        vec4 dirtC = texture2D(dirtMap, vWuv * 0.8);
        vec3 col = mix(sandC.rgb, sandC.rgb * sandFar.rgb * 1.9, 0.55);
        col = mix(col, dirtC.rgb, vBlend.y);
        col = mix(col, rockC.rgb * mix(0.85, 1.1, sandFar.r), vBlend.x);
        col *= mix(0.86, 1.08, vBlend.z);
        diffuseColor.rgb *= col;`)
      .replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;',
        'vec3 mapN = mix(mix(texture2D(normalMap, vWuv).xyz, texture2D(dirtN, vWuv*0.8).xyz, vBlend.y), texture2D(rockN, vWuv*0.6).xyz, vBlend.x) * 2.0 - 1.0;'))
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = mix(0.97, 0.86, vBlend.x);');
  };
  const mesh = new THREE.Mesh(geo, mat); mesh.receiveShadow = true; mesh.castShadow = false; mesh.name = 'terrain';
  scene.add(mesh);
  // far desert out to the horizon (low detail, same shader feel)
  const far = new THREE.Mesh(new THREE.RingGeometry(MAP.size * 0.49, 5000, 64, 8), new THREE.MeshStandardMaterial({ color: 0xc7a47a, roughness: 1 }));
  far.rotation.x = -Math.PI / 2; far.position.set(MAP.cx, -6, MAP.cz); far.receiveShadow = false; scene.add(far);
  // a skirt so the edge of the detailed square does not show a gap
  const skirt = new THREE.Mesh(new THREE.PlaneGeometry(MAP.size * 1.2, MAP.size * 1.2), far.material); skirt.rotation.x = -Math.PI / 2; skirt.position.set(MAP.cx, -7, MAP.cz); scene.add(skirt);
  return mesh;
}
