// Collision world: the terrain height field plus solid shapes - vertical cylinders (tree trunks, rocks, pillars,
// people) and oriented boxes with a top you can stand on (houses, walls, platforms, stone walls / ice / earth pillars
// raised by spells). Static shapes live in a spatial hash; spell shapes are dynamic and can move up and down.
const CELL = 16;
export class Collision {
  constructor(terrain) {
    this.terrain = terrain; this.grid = new Map(); this.dynamic = new Set();
  }
  _key(i, j) { return i * 73856093 ^ j * 19349663; }
  _cells(s, fn) {
    const r = s.r ?? Math.hypot(s.hx, s.hz);
    for (let i = Math.floor((s.x - r) / CELL); i <= Math.floor((s.x + r) / CELL); i++) for (let j = Math.floor((s.z - r) / CELL); j <= Math.floor((s.z + r) / CELL); j++) fn(this._key(i, j));
  }
  // cylinder: {x,z,r,y0,y1}
  addCircle(x, z, r, y0 = -100, y1 = 1000, tag = null) { const s = { type: 'c', x, z, r, y0, y1, tag }; this._add(s); return s; }
  // box: centre x,z, half sizes hx,hz, rotation yaw, bottom y0 / top y1 (top is walkable)
  addBox(x, z, hx, hz, yaw, y0, y1, tag = null) { const s = { type: 'b', x, z, hx, hz, yaw, c: Math.cos(yaw), s: Math.sin(yaw), y0, y1, tag }; this._add(s); return s; }
  _add(s) { this._cells(s, (k) => { let a = this.grid.get(k); if (!a) this.grid.set(k, a = []); a.push(s); }); }
  remove(s) { this._cells(s, (k) => { const a = this.grid.get(k); if (!a) return; const i = a.indexOf(s); if (i >= 0) a.splice(i, 1); if (!a.length) this.grid.delete(k); }); }
  addDynamic(s) { if (s.type === 'b') { s.c = Math.cos(s.yaw); s.s = Math.sin(s.yaw); } this.dynamic.add(s); return s; }
  removeDynamic(s) { this.dynamic.delete(s); }
  near(x, z, out = []) {
    out.length = 0; const a = this.grid.get(this._key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (a) for (const s of a) out.push(s);
    for (const s of this.dynamic) out.push(s);
    return out;
  }
  // box-local coordinates
  _local(s, x, z) { const dx = x - s.x, dz = z - s.z; return [dx * s.c - dz * s.s, dx * s.s + dz * s.c]; }
  // highest walkable surface under (x,z) not above y + step
  groundAt(x, z, y = 1e9, step = 0.6, r = 0) {
    let g = this.terrain.heightAt(x, z), hit = null;
    for (const s of this.near(x, z, _tmp)) {
      if (s.y1 > y + step || s.y1 <= g) continue;
      if (s.type === 'c') { if (Math.hypot(x - s.x, z - s.z) < s.r + r * 0.3) { g = s.y1; hit = s; } }
      else { const [lx, lz] = this._local(s, x, z); if (Math.abs(lx) < s.hx + r * 0.3 && Math.abs(lz) < s.hz + r * 0.3) { g = s.y1; hit = s; } }
    }
    this.lastGround = hit; return g;
  }
  // push a vertical capsule (feet y, height h, radius r) out of solids; returns true if it hit something
  resolve(p, r, h = 1.8, step = 0.45) {
    let hit = false;
    for (const s of this.near(p.x, p.z, _tmp)) {
      if (s.y1 <= p.y + step || s.y0 >= p.y + h) continue;      // can step onto it / it is above
      if (s.type === 'c') {
        const dx = p.x - s.x, dz = p.z - s.z, d = Math.hypot(dx, dz), m = s.r + r;
        if (d < m && d > 1e-5) { p.x = s.x + (dx / d) * m; p.z = s.z + (dz / d) * m; hit = true; this.lastWall = s; }
      } else {
        const [lx, lz] = this._local(s, p.x, p.z), ex = s.hx + r, ez = s.hz + r;
        if (Math.abs(lx) < ex && Math.abs(lz) < ez) {
          const px = ex - Math.abs(lx), pz = ez - Math.abs(lz);
          let nx = lx, nz = lz; if (px < pz) nx = Math.sign(lx) * ex; else nz = Math.sign(lz) * ez;
          // back to world
          p.x = s.x + nx * s.c + nz * s.s; p.z = s.z - nx * s.s + nz * s.c; hit = true; this.lastWall = s;
        }
      }
    }
    return hit;
  }
  // a ray (for the camera) against boxes and cylinders, 2.5D: returns the distance to the first hit, or maxD
  rayBlock(o, d, maxD) {
    let best = maxD;
    const steps = Math.ceil(maxD / 0.5);
    for (let i = 1; i <= steps; i++) {
      const t = (i / steps) * maxD, x = o.x + d.x * t, y = o.y + d.y * t, z = o.z + d.z * t;
      if (y < this.terrain.heightAt(x, z) + 0.25) return Math.max(0.3, t - 0.5);
      for (const s of this.near(x, z, _tmp)) {
        if (y < s.y0 || y > s.y1 || s.noCam) continue;
        if (s.type === 'c') { if (s.r > 0.6 && Math.hypot(x - s.x, z - s.z) < s.r) return Math.max(0.3, t - 0.4); }
        else { const [lx, lz] = this._local(s, x, z); if (Math.abs(lx) < s.hx && Math.abs(lz) < s.hz) return Math.max(0.3, t - 0.4); }
      }
    }
    return best;
  }
}
const _tmp = [];
