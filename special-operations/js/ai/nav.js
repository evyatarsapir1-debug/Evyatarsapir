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
    // doorways: the cells straight through each one are walkable again. In a grid of 1 m cells, with the walls grown by
    // a body's width, a 1 m doorway had no free cell left - and the door leaf itself is a box: every door was a wall,
    // the way into a house was never found and they walked into the wall beside it. (The door is opened / kicked in
    // when they get to it - game/doors.js.) A route through a doorway is pulled to its middle line (see line / path)
    this.doorCells = new Map();
    const carGrid = g.slice();   // (cars: the map without the doorways - a doorway is for people, not for a jeep)
    for (const D of physics.gaps || []) {
      if (Math.abs(D.y - heightAt(D.x, D.z)) > 0.7) continue;   // an upper floor / a roof: their own walking graph
      const reach = D.th / 2 + 1.3;
      for (let t = -reach; t <= reach + 1e-6; t += 0.25) {
        const i = Math.floor(D.x + D.nx * t - x0), j = Math.floor(D.z + D.nz * t - z0); if (i < 0 || j < 0 || i >= W || j >= H) continue;
        const k = j * W + i; g[k] = 0; if (!this.doorCells.has(k)) this.doorCells.set(k, D);
      }
    }
    // the same searches for the vehicles, on their own map (no doorways); the search arrays and their stamp are shared
    const N = W * H; this.gS = new Float32Array(N); this.came = new Int32Array(N); this.seen = new Uint32Array(N); this.hf = new Float32Array(1 << 16); this.hn = new Int32Array(1 << 16); this.stampBox = { v: 0 };
    this.cars = Object.create(this); this.cars.grid = carGrid; this.cars.doorCells = new Map();
  }
  cell(x, z) { return [Math.floor(x - this.x0), Math.floor(z - this.z0)]; }
  free(i, j) { return i >= 0 && j >= 0 && i < this.W && j < this.H && !this.grid[j * this.W + i]; }
  // outside the map (the open desert beyond the play area) there is nothing to bump into
  inMap(x, z) { const i = Math.floor(x - this.x0), j = Math.floor(z - this.z0); return i >= 0 && j >= 0 && i < this.W && j < this.H; }
  freeAt(x, z) { if (!this.inMap(x, z)) return true; const [i, j] = this.cell(x, z); return this.free(i, j); }
  // grid line of sight (walkable straight line)
  // (through a doorway only near its middle line: not a straight run that cuts the door post)
  line(ax, az, bx, bz) {
    const d = Math.hypot(bx - ax, bz - az), n = Math.ceil(d / 0.25), DC = this.doorCells;
    for (let k = 1; k < n; k++) {
      const t = k / n, x = ax + (bx - ax) * t, z = az + (bz - az) * t, i = Math.floor(x - this.x0), j = Math.floor(z - this.z0);
      if (i < 0 || j < 0 || i >= this.W || j >= this.H) continue;   // beyond the map: open desert
      if (!this.free(i, j)) return false;
      if (DC.size) { const D = DC.get(j * this.W + i); if (D && Math.abs((x - D.x) * D.ux + (z - D.z) * D.uz) > Math.max(0.06, D.w / 2 - 0.34)) return false; }
    }
    return true;
  }
  nearestFree(x, z) {
    let [i, j] = this.cell(x, z); if (this.free(i, j)) return [i, j];
    for (let r = 1; r < 8; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && this.free(i + di, j + dj)) return [i + di, j + dj];
    return [i, j];
  }
  path(ax, az, bx, bz, maxNodes = 150000) {
    if (this.line(ax, az, bx, bz)) { this.lastFound = true; return [{ x: bx, z: bz }]; }
    // from / to beyond the map: straight there (a cell index past the edge wrapped round to the next row - a way
    // to the far side of the map, 800 m off)
    if (!this.inMap(ax, az) || !this.inMap(bx, bz)) { this.lastFound = true; return [{ x: bx, z: bz }]; }
    const W = this.W, N = W * this.H, [si, sj] = this.nearestFree(ax, az), [ti, tj] = this.nearestFree(bx, bz);
    if (!this.free(si, sj) || !this.free(ti, tj)) { this.lastFound = false; return [{ x: bx, z: bz }]; }   // walled in all round: no search
    const start = sj * W + si, goal = tj * W + ti;
    // typed arrays, reused between searches (a stamp says which entries belong to this search): no Map/Set garbage,
    // several times faster - a long way round (out of the base through a gate) no longer stalls the frame
    const gS = this.gS, came = this.came, seen = this.seen, st = (this.stampBox.v += 2), CL = st + 1;   // seen[n] === st: open, === st+1: closed
    let hf = this.hf, hn = this.hn, hl = 0;
    const h = (i, j) => { const dx = Math.abs(i - ti), dz = Math.abs(j - tj); return (dx + dz) + (1.4142 - 2) * Math.min(dx, dz); };
    const push = (n, f) => {
      if (hl >= hf.length) { const a = new Float32Array(hf.length * 2), b = new Int32Array(hf.length * 2); a.set(hf); b.set(hn); this.hf = hf = a; this.hn = hn = b; }
      let k = hl++; while (k > 0) { const p = (k - 1) >> 1; if (hf[p] <= f) break; hf[k] = hf[p]; hn[k] = hn[p]; k = p; } hf[k] = f; hn[k] = n;
    };
    const pop = () => {
      const top = hn[0]; hl--; if (hl > 0) { const f = hf[hl], n = hn[hl]; let k = 0; for (;;) { const l = 2 * k + 1, r = l + 1; let m = -1, mf = f; if (l < hl && hf[l] < mf) { m = l; mf = hf[l]; } if (r < hl && hf[r] < mf) { m = r; mf = hf[r]; } if (m < 0) break; hf[k] = hf[m]; hn[k] = hn[m]; k = m; } hf[k] = f; hn[k] = n; }
      return top;
    };
    seen[start] = st; gS[start] = 0; came[start] = -1; push(start, h(si, sj));
    let n = 0, found = false, bestN = start, bestH = 1e9;
    while (hl && n++ < maxNodes) {
      const c = pop(); if (seen[c] === CL) continue; seen[c] = CL;
      if (c === goal) { found = true; break; }
      const ci = c % W, cj = (c - ci) / W, gc = gS[c];
      const hh = h(ci, cj); if (hh < bestH) { bestH = hh; bestN = c; }
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const ni = ci + di, nj = cj + dj; if (!this.free(ni, nj)) continue;
        if (di && dj && (!this.free(ci + di, cj) || !this.free(ci, cj + dj))) continue;   // no corner cutting
        const nn = nj * W + ni; if (seen[nn] === CL) continue;
        const ng = gc + (di && dj ? 1.4142 : 1);
        if (seen[nn] !== st || ng < gS[nn]) { seen[nn] = st; gS[nn] = ng; came[nn] = c; push(nn, ng + h(ni, nj)); }
      }
    }
    this.lastFound = found;
    let c = found ? goal : bestN; const cells = [];
    while (c >= 0 && c !== start && cells.length < 20000) { cells.push(c); c = came[c]; }
    cells.reverse();
    const DC = this.doorCells, pts = cells.map((k) => { const x = this.x0 + (k % W) + 0.5, z = this.z0 + Math.floor(k / W) + 0.5, D = DC.get(k);
      if (!D) return { x, z };
      const t = (x - D.x) * D.nx + (z - D.z) * D.nz; return { x: D.x + D.nx * t, z: D.z + D.nz * t, door: true };   // on the doorway's middle line
    });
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
