// Navigation grid (1 m cells) over the whole play area, rasterised from the collision boxes and the terrain slope;
// A* with an octile heuristic, then string-pulled so paths are natural straight runs, not grid zig-zags.
import { heightAt } from '../world/terrain.js';

export class Nav {
  constructor(physics, x0 = -480, z0 = -880, W = 860, H = 1040) {
    this.x0 = x0; this.z0 = z0; this.W = W; this.H = H; this.ph = physics;
    const g = this.grid = new Uint8Array(W * H);
    // steep terrain
    for (let j = 0; j < H; j += 1) for (let i = 0; i < W; i += 1) {
      const x = x0 + i + 0.5, z = z0 + j + 0.5, s = Math.hypot(heightAt(x + 0.7, z) - heightAt(x - 0.7, z), heightAt(x, z + 0.7) - heightAt(x, z - 0.7)) / 1.4;
      if (s > 0.85) g[j * W + i] = 1;
    }
    // obstacles: boxes that stand in the walking band
    const R = 0.38;
    for (const b of physics.boxes) {
      const gy = heightAt(b.x, b.z), bot = b.y - b.hy, top = b.y + b.hy;
      if (top < gy + 0.45 || bot > gy + 1.7) continue;   // a floor/step, or overhead
      const r = Math.hypot(b.hx, b.hz) + R;
      for (let z = Math.floor(b.z - r); z <= Math.ceil(b.z + r); z++) for (let x = Math.floor(b.x - r); x <= Math.ceil(b.x + r); x++) {
        const cx = x + 0.5, cz = z + 0.5, dx = cx - b.x, dz = cz - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
        if (Math.abs(lx) > b.hx + R || Math.abs(lz) > b.hz + R) continue;
        const i = x - x0, j = z - z0; if (i < 0 || j < 0 || i >= W || j >= H) continue; g[j * W + i] = 1;
      }
    }
  }
  cell(x, z) { return [Math.floor(x - this.x0), Math.floor(z - this.z0)]; }
  free(i, j) { return i >= 0 && j >= 0 && i < this.W && j < this.H && !this.grid[j * this.W + i]; }
  freeAt(x, z) { const [i, j] = this.cell(x, z); return this.free(i, j); }
  // grid line of sight (walkable straight line)
  line(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.5);
    for (let k = 1; k < n; k++) { const t = k / n; if (!this.freeAt(ax + (bx - ax) * t, az + (bz - az) * t)) return false; }
    return true;
  }
  nearestFree(x, z) {
    let [i, j] = this.cell(x, z); if (this.free(i, j)) return [i, j];
    for (let r = 1; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && this.free(i + di, j + dj)) return [i + di, j + dj];
    return [i, j];
  }
  path(ax, az, bx, bz, maxNodes = 40000) {
    if (this.line(ax, az, bx, bz)) return [{ x: bx, z: bz }];
    const W = this.W, [si, sj] = this.nearestFree(ax, az), [ti, tj] = this.nearestFree(bx, bz);
    const start = sj * W + si, goal = tj * W + ti;
    const gS = new Map(), came = new Map(), heap = [], closed = new Set();
    const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    const push = (n, f) => { heap.push([f, n]); let k = heap.length - 1; while (k > 0) { const p = (k - 1) >> 1; if (heap[p][0] <= heap[k][0]) break; [heap[p], heap[k]] = [heap[k], heap[p]]; k = p; } };
    const pop = () => { const top = heap[0], last = heap.pop(); if (heap.length) { heap[0] = last; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = k; if (l < heap.length && heap[l][0] < heap[m][0]) m = l; if (r < heap.length && heap[r][0] < heap[m][0]) m = r; if (m === k) break; [heap[m], heap[k]] = [heap[k], heap[m]]; k = m; } } return top[1]; };
    gS.set(start, 0); push(start, h(si, sj));
    let n = 0, found = false, bestN = start, bestH = 1e9;
    while (heap.length && n++ < maxNodes) {
      const c = pop(); if (closed.has(c)) continue; closed.add(c);
      if (c === goal) { found = true; break; }
      const ci = c % W, cj = (c - ci) / W, gc = gS.get(c);
      const hh = h(ci, cj); if (hh < bestH) { bestH = hh; bestN = c; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (!this.free(ni, nj)) continue;
        if (di && dj && (!this.free(ci + di, cj) || !this.free(ci, cj + dj))) continue;   // no corner cutting
        const nn = nj * W + ni, ng = gc + (di && dj ? 1.4142 : 1);
        if (ng < (gS.get(nn) ?? 1e9)) { gS.set(nn, ng); came.set(nn, c); push(nn, ng + h(ni, nj)); }
      }
    }
    let c = found ? goal : bestN; const cells = [];
    while (c !== undefined && c !== start) { cells.push(c); c = came.get(c); }
    cells.reverse();
    const pts = cells.map((k) => ({ x: this.x0 + (k % W) + 0.5, z: this.z0 + Math.floor(k / W) + 0.5 }));
    if (found) pts.push({ x: bx, z: bz });
    // string pulling
    const out = []; let ox = ax, oz = az, i = 0;
    while (i < pts.length) {
      let j = pts.length - 1; while (j > i && !this.line(ox, oz, pts[j].x, pts[j].z)) j--;
      out.push(pts[j]); ox = pts[j].x; oz = pts[j].z; i = j + 1;
    }
    return out;
  }
}
