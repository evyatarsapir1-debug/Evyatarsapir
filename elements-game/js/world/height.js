// The height of the land everywhere (no three.js here, so the terrain worker can use it too): the valley of Sennvale
// in the middle (hills, the lake, the Windmere Heights, the towns), the ring of mountains around it with passes, and
// the wide world beyond (the northern range, rivers, lakes, the Saffron Waste, the polar and eastern seas, the Fire Isles).
import { Simplex } from '../core/noise.js';
import { clamp, smoothstep, lerp, segDist } from '../core/util.js';
import { WORLD_HALF, PLACES, PATHS, STREAM, PLAY_RADIUS, SNOW, SNOW_S, coastZ, snowAt, PASSES, OUTER, NRANGE, NSEA_Z, ESEA_X, ISLES, RIVERS, ROADS } from './layout.js';

const N = new Simplex(1337), N2 = new Simplex(4242);
export const GRID = 2;                              // physics height grid spacing (m)
export const RES = Math.round((WORLD_HALF * 2) / GRID);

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
// the peoples' towns lie out beyond the ring of mountains: around each one the mountains fall back to open country
const TOWNS = ['north', 'earth', 'south', 'fire'];
function townOpen(x, z) { let k = 1; for (const t of TOWNS) { const R = PLACES[t], d = Math.hypot(x - R.x, z - R.z); if (d < R.r + 260) k = Math.min(k, smoothstep(R.r + 30, R.r + 260, d)); } return k; }
function flattenTowns(h, x, z) {
  for (const k of ['north', 'earth', 'glacier']) { const R = PLACES[k]; h = flatten(h, regionH(R) + N.fbm(x / 35, z / 35, 2) * 0.35, x, z, R.x, R.z, R.r, 60); }
  { const F = PLACES.fire; h = flatten(h, F.h + N.fbm(x / 35, z / 35, 2) * 0.35, x, z, F.x, F.z, F.r + 2, 70); }
  return h;
}
// distance to a polyline
export function polyDist(x, z, pts) {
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
  if (r > 1050) return outerH(x, z);
  // the ring of mountains, with passes out to the wide world
  let mr = smoothstep(PLAY_RADIUS - 30, 470, r) * (1 - smoothstep(640, 980, r));
  if (mr > 0) { mr *= 1 - passK(x, z, r) * 0.93; mr *= townOpen(x, z); h += mr * (55 + N.ridged(x / 170, z / 170, 6) * 150 + N2.fbm(x / 600, z / 600, 3) * 40); }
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
  { const R = PLACES.south; h = flatten(h, R.h + N.fbm(x / 30, z / 30, 2) * 0.3, x, z, R.x, R.z, R.r, 22); }
  // the great southern sea: a sandy beach, then the sea floor falling away to the deep (the mountains end at the coast,
  // so the south lies open to the horizon); the western Sky Sanctum stands on a stack out in the water
  { const cz = coastZ(x) + N.noise(x / 90, 3.3) * 12 * smoothstep(25, 80, Math.abs(x - PLACES.south.x)), dz = z - cz;
    if (dz > -90) {
      const floor = dz < 0 ? 0.7 - dz * 0.07 : Math.max(0.7 - dz * 0.16, -24 + N.fbm(x / 70, z / 70, 2) * 3);
      h = lerp(h, Math.min(h, floor), smoothstep(-90, -10, dz));
    } }
  { const Vo = PLACES.volcano, vd = Math.hypot(x - Vo.x, z - Vo.z);
    if (vd < 190) { const top = 205, k = 1 - vd / 190; let cone = top * Math.pow(k, 1.6) + N.ridged(x / 40, z / 40, 3) * 10 * k; if (vd < 22) cone = top * Math.pow(1 - 22 / 190, 1.6) - (22 - vd) * 1.6;
      // Cinderhold stands on the open lowland at the volcano's foot, not up on its flank: the cone rises only beyond the town
      const F = PLACES.fire; cone *= smoothstep(F.r + 10, F.r + 80, Math.hypot(x - F.x, z - F.z)); h = Math.max(h, cone); } }
  // Cinderhold: level ground at the height of the land around it (the lake shore to the west), streets and walls on the earth itself
  h = flattenTowns(h, x, z);
  // paths: smoothed and slightly sunk
  for (const p of PATHS) { const [pd] = polyDist(x, z, p); if (pd < 5) h -= 0.22 * (1 - pd / 5); }
  if (r > 700) h = lerp(h, outerH(x, z), smoothstep(700, 1050, r));
  if (r > 300) { const k = passK(x, z, r); if (k > 0) h = lerp(h, Math.min(h, passFloor(x, z)), k * 0.85); }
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


// ---------------- the wide world ----------------
// how much a pass opens the mountain ring here (0..1)
const PASS_ROADS = ROADS.filter((R) => Math.hypot(R[0][0], R[0][1]) < 420);
function passK(x, z, r) {
  if (r < 240) return 0;
  let k = 0;
  for (const R of PASS_ROADS) { const [d] = polyDist(x, z, R); if (d < 160) k = Math.max(k, 1 - smoothstep(30, 110, d + N.noise(x / 90, z / 90) * 12)); }
  return k * smoothstep(240, 330, r) * (1 - smoothstep(880, 1040, r));
}
const VILL = Object.values(OUTER).filter((o) => o.r && ['water', 'earth', 'fire', 'village', 'secret'].includes(o.kind));
const siteH = (o) => o.h ?? (o._h ??= Math.max(4, outerBase(o.x, o.z)));
function outerBase(x, z) {
  let h = 12 + N.fbm(x / 700, z / 700, 4) * 20 + N.fbm(x / 150, z / 150, 3) * 4.5;
  const hilly = smoothstep(-0.1, 0.6, N2.fbm(x / 900 + 5, z / 900, 2));
  return h + N.ridged(x / 260, z / 260, 4) * 48 * hilly;
}
// signed distance into the sea (positive = water): the polar sea, the eastern sea around the isles, the southern sea
export function seaS(x, z) {
  const sN = (NSEA_Z + N.noise(x / 420, 7.1) * 130) - z;
  let sI = 1e9; for (const I of ISLES) { const d = Math.hypot(x - I.x, z - I.z), a = Math.atan2(z - I.z, x - I.x); sI = Math.min(sI, d - I.r - N.noise(Math.cos(a) * 1.7 + I.x, Math.sin(a) * 1.7) * I.r * 0.28); }
  const sE = Math.min(x - (ESEA_X + N.noise(z / 380, 3.7) * 160), sI);
  const sS = z - coastZ(x) - N.noise(x / 300, 9.3) * 40;
  return Math.max(sN, sE, sS);
}
export function outerH(x, z) {
  let h = outerBase(x, z);
  // the northern range: a wall of high peaks across the land, one deep pass for the north road
  { const R = NRANGE, k = smoothstep(R.z0 - 260, R.z0 + 40, z) * (1 - smoothstep(R.z1 - 40, R.z1 + 260, z));
    if (k > 0) { const pass = 1 - smoothstep(R.passW, R.passW + 140, Math.abs(x - R.passX - N.noise(z / 300, 1.3) * 45));
      h += k * (1 - pass * 0.9) * (80 + N.ridged(x / 220, z / 220, 5) * 300 + N2.fbm(x / 500, z / 500, 3) * 60); } }
  // Hawk's Peak: a lone needle of rock (a high place, hard to reach but by air)
  { const P = OUTER.peakE; h = spire(h, x, z, P.x, P.z, P.top, P.r, 190); }
  // the Cloud Hermitage: a ledge cut into the peak's western flank, high above the land
  { const o = OUTER.hermit; h = flatten(h, o.h + N.fbm(x / 30, z / 30, 2) * 0.3, x, z, o.x, o.z, o.r, 40); }
  // the Saffron Waste: long dunes
  { const D = OUTER.desert, d = Math.hypot(x - D.x, z - D.z); if (d < D.r) {
    const k = 1 - smoothstep(D.r * 0.55, D.r, d), w = N.noise(x / 260, z / 260) * 3;
    const dune = Math.pow(Math.sin((x * 0.8 + z * 0.35) / 34 + w) * 0.5 + 0.5, 2) * 8 + N.fbm(x / 380, z / 380, 2) * 7;
    h = lerp(h, 9 + dune, k); } }
  // Lake Veyl
  { const L = OUTER.lakeV, d = Math.hypot(x - L.x, z - L.z), a = Math.atan2(z - L.z, x - L.x), R = L.r + N.noise(Math.cos(a) * 1.4 + 3, Math.sin(a) * 1.4) * 50;
    if (d < R * 1.6) { const prof = d < R ? 0.8 - 12 * Math.pow(1 - d / R, 0.6) : 0.8 + (d - R) * 0.07; h = lerp(h, Math.min(h, prof), 1 - smoothstep(R * 0.95, R * 1.6, d)); } }
  // rivers, carved below the sea's level (the water fills them)
  // a road's bed: gentle ground along the roads (no ridges or cliffs on the way)
  { let rd = 1e9; for (const p of ROADS) rd = Math.min(rd, polyDist(x, z, p)[0]);
    if (rd < 80) h = lerp(h, 12 + N.fbm(x / 700, z / 700, 4) * 20 + N.fbm(x / 150, z / 150, 3) * 2, (1 - smoothstep(14, 80, rd)) * 0.92); }
  for (const Rv of RIVERS) { const [d] = polyDist(x, z, Rv); if (d < 70) { const w = 13 + N.noise(x / 200, z / 200) * 4; h = lerp(h, Math.min(h, -2.6), 1 - smoothstep(w, w + 45, d)); } }
  // towns and villages on level ground
  for (const o of VILL) h = flatten(h, siteH(o) + N.fbm(x / 40, z / 40, 2) * 0.4, x, z, o.x, o.z, o.r, o.r > 150 ? 90 : 45);
  // the four peoples' towns out beyond the valley's mountains (the south's Corran Bay is levelled by the valley's own coast)
  h = flattenTowns(h, x, z);
  // Iskarra's canals: a cross of canals and a ring canal, cut down to the sea's level
  { const o = OUTER.ncity, dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz), R = o.r * 0.9;
    if (d < R + 30) { const c = Math.min(dz < 0 ? Math.abs(dx) : 99, Math.abs(dz), Math.abs(d - R * 0.55)); /* the southern avenue from the gate stays dry */ if (c < 13) h = lerp(h, -2.4, (1 - smoothstep(6.5, 10.5, c)) * (1 - smoothstep(R - 2, R + 30, d))); } }
  // the seas
  { const s = seaS(x, z); if (s > -220) { const floor = s < 0 ? 0.8 - s * 0.06 : Math.max(0.8 - s * 0.14, -30 + N.fbm(x / 80, z / 80, 2) * 3); h = lerp(h, Math.min(h, floor), smoothstep(-220, -20, s)); } }
  // the volcanoes of the Fire Isles
  for (const [vx, vz, top, R] of [[OUTER.volE.x, OUTER.volE.z, 420, 380], [ISLES[2].x + 90, ISLES[2].z + 110, 170, 200]]) {
    const d = Math.hypot(x - vx, z - vz); if (d < R) { const k = 1 - d / R; let c = top * Math.pow(k, 1.5) + N.ridged(x / 50, z / 50, 3) * 14 * k; const cr = R * 0.09; if (d < cr) c = top * Math.pow(1 - cr / R, 1.5) - (cr - d) * 1.4; h = Math.max(h, c); } }
  // the roads: smoothed and slightly sunk
  for (const p of ROADS) { const [pd] = polyDist(x, z, p); if (pd < 7) h -= 0.25 * (1 - pd / 7); }
  return h;
}
// the floor of a pass: gently rising ground, no peaks
function passFloor(x, z) { return 6 + N.fbm(x / 200, z / 200, 3) * 5; }
export function roadWeight(x, z) {
  let w = 0; for (const p of ROADS) { const [pd] = polyDist(x, z, p); if (pd < 8) w = Math.max(w, 1 - smoothstep(2.2, 4.6, pd + N.noise(x * 0.3, z * 0.3) * 0.8)); }
  return Math.max(w, townWeight(x, z));
}
// the trodden streets and squares inside the towns (no grass, no wild trees between the houses); the northern city keeps its snow
const STREETS = ['ecap', 'etown', 'fcap', 'fport', 'ffort', 'v1', 'v2', 'v3', 'v5'].map((k) => OUTER[k]);
function townWeight(x, z) {
  for (const o of STREETS) { const dx = x - o.x, dz = z - o.z, R = o.r; if (Math.abs(dx) > R || Math.abs(dz) > R) continue;
    const d = Math.hypot(dx, dz), n = N.noise(x * 0.06, z * 0.06);
    return o.r > 100 ? (1 - smoothstep(R * 0.9, R * 0.97, d)) * smoothstep(-0.55, -0.2, n) : (1 - smoothstep(R * 0.34, R * 0.46, d + n * 7)); }
  return 0;
}
// the land's climate here: snow of the far north, the desert's sand, the Fire Isles' ash
export function climate(x, z) {
  const D = OUTER.desert;
  return { snow: smoothstep(-1500, -2100, z), sand: 1 - smoothstep(D.r * 0.5, D.r * 0.85, Math.hypot(x - D.x, z - D.z)), ash: x > ESEA_X - 100 ? 1 : 0 };
}
