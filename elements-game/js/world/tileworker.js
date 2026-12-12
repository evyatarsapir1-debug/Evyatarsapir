// Builds the wide world's ground off the main thread: heights, normals and road weights for one terrain tile (and
// where its trees stand), or the coarse far landscape out to the horizon.
import { heightAnalytic, roadWeight, climate } from './height.js';
import { Simplex } from '../core/noise.js';
import { OUTER, WORLD_HALF, PLACES } from './layout.js';
const NZ = new Simplex(77);
const SITES = [...Object.values(OUTER).filter((o) => o.r && o.kind !== 'zone' && o.kind !== 'lake'), ...['north', 'earth', 'south', 'fire', 'glacier'].map((k) => PLACES[k])];
function rnd32(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
function grid(x0, z0, size, seg, withRoads) {
  const n = seg + 1, cs = size / seg, H = new Float32Array((n + 2) * (n + 2));
  // one extra ring of samples around the tile, so the normals at the edges match the neighbours exactly
  for (let j = -1; j <= n; j++) for (let i = -1; i <= n; i++) H[(j + 1) * (n + 2) + i + 1] = heightAnalytic(x0 + i * cs, z0 + j * cs);
  const Y = new Float32Array(n * n), Nm = new Float32Array(n * n * 3), P = withRoads ? new Float32Array(n * n) : null;
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const k = j * n + i, at = (a, b) => H[(j + 1 + b) * (n + 2) + i + 1 + a];
    Y[k] = at(0, 0);
    let nx = at(-1, 0) - at(1, 0), ny = 2 * cs, nz = at(0, -1) - at(0, 1); const l = Math.hypot(nx, ny, nz); Nm[k * 3] = nx / l; Nm[k * 3 + 1] = ny / l; Nm[k * 3 + 2] = nz / l;
    if (P) P[k] = roadWeight(x0 + i * cs, z0 + j * cs);
  }
  return { Y, Nm, P };
}
function trees(x0, z0, size, Y, seg, density) {
  const n = seg + 1, cs = size / seg, r = rnd32(((x0 * 73856093) ^ (z0 * 19349663)) | 0), out = [];
  const want = Math.round(size * size / 900 * density);
  for (let t = 0; t < want; t++) {
    const x = x0 + r() * size, z = z0 + r() * size;
    if (Math.abs(x) < WORLD_HALF + 10 && Math.abs(z) < WORLD_HALF + 10) continue;
    const forest = NZ.fbm(x / 260, z / 260, 3) * 0.5 + 0.5;
    if (r() > Math.pow(Math.max(0, forest - 0.25) / 0.75, 1.3) * 1.25) continue;
    const i = Math.min(seg, Math.round((x - x0) / cs)), j = Math.min(seg, Math.round((z - z0) / cs)), h = Y[j * n + i];
    if (h < 1.8 || h > 230) continue;
    const hx = Y[j * n + Math.min(seg, i + 1)] - Y[j * n + Math.max(0, i - 1)], hz = Y[Math.min(seg, j + 1) * n + i] - Y[Math.max(0, j - 1) * n + i];
    if (Math.hypot(hx, hz) / (2 * cs) > 0.6) continue;   // too steep
    const c = climate(x, z); if (c.sand > 0.2) continue; if (c.ash && r() < 0.8) continue;
    if (roadWeight(x, z) > 0.05) continue;
    let near = false; for (const o of SITES) if (Math.hypot(x - o.x, z - o.z) < o.r + 25) { near = true; break; } if (near) continue;
    const pine = c.snow > 0.2 || h > 70 || r() < 0.35;
    out.push(x, z, h, pine ? 3 + ((r() * 2) | 0) : (r() * 3) | 0, 0.8 + r() * 0.65, r() * Math.PI * 2);
  }
  return new Float32Array(out);
}
self.onmessage = (e) => {
  const d = e.data;
  if (d.far) {   // the whole land, coarse
    const { Y, Nm } = grid(-d.half, -d.half, d.half * 2, d.seg, false);
    self.postMessage({ far: true, Y, Nm }, [Y.buffer, Nm.buffer]);
    return;
  }
  const { Y, Nm, P } = grid(d.x0, d.z0, d.size, d.seg, true);
  const T = trees(d.x0, d.z0, d.size, Y, d.seg, d.density);
  self.postMessage({ key: d.key, Y, Nm, P, T }, [Y.buffer, Nm.buffer, P.buffer, T.buffer]);
};
