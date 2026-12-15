// Collision world: oriented boxes (yaw only) + the terrain height field. Bodies are vertical capsules (circle in xz,
// a height range in y). Bullets are rays tested against the same boxes (slab test in the box's own frame).
// A spatial hash keeps queries cheap with thousands of boxes.
export class Physics {
  constructor(heightAt) {
    this.heightAt = heightAt;
    this.boxes = []; this.grid = new Map(); this.cell = 8; this.dyn = [];
  }
  // a moving box (a vehicle): not in the hash, every query looks at the short list; place() moves it
  addDynamic(o = {}) {
    const b = { x: 0, y: -1e5, z: 0, hx: o.hx || 1, hy: o.hy || 1, hz: o.hz || 1, c: 1, s: 0, yaw: 0, mat: o.mat || 'metal', pen: 0, walk: false, cover: true, id: -1, tag: o.tag, veh: o.veh, minX: 0, maxX: 0, minZ: 0, maxZ: 0, dyn: true };
    this.dyn.push(b); return b;
  }
  place(b, x, y, z, yaw) {
    b.x = x; b.y = y; b.z = z; b.yaw = yaw; b.c = Math.cos(yaw); b.s = Math.sin(yaw);
    const r = Math.hypot(b.hx, b.hz); b.minX = x - r; b.maxX = x + r; b.minZ = z - r; b.maxZ = z + r;
  }
  removeDynamic(b) { const i = this.dyn.indexOf(b); if (i >= 0) this.dyn.splice(i, 1); }
  // centre (x, y, z) is the box centre; hx/hy/hz are half sizes; yaw in radians. mat: 'sand' | 'concrete' | 'metal' | 'wood' | 'flesh'...
  add(x, y, z, hx, hy, hz, yaw = 0, o = {}) {
    const b = { x, y, z, hx, hy, hz, c: Math.cos(yaw), s: Math.sin(yaw), yaw, mat: o.mat || 'concrete', pen: o.pen || 0, walk: o.walk !== false, cover: o.cover !== false, id: this.boxes.length, tag: o.tag };
    const r = Math.hypot(hx, hz);
    b.minX = x - r; b.maxX = x + r; b.minZ = z - r; b.maxZ = z + r;
    this.boxes.push(b);
    const C = this.cell;
    for (let i = Math.floor(b.minX / C); i <= Math.floor(b.maxX / C); i++) for (let j = Math.floor(b.minZ / C); j <= Math.floor(b.maxZ / C); j++) {
      const k = i * 73856093 ^ j * 19349663; let L = this.grid.get(k); if (!L) this.grid.set(k, L = []); L.push(b);
    }
    return b;
  }
  // take a box out of the world (a breached door): it stays in the hash but can no longer be hit or stood on
  remove(b) { if (b) { b.y = -1e5; b.hy = 0.01; } }
  near(x0, z0, x1, z1, out = []) {
    out.length = 0; const C = this.cell, seen = (this._seen = (this._seen || 0) + 1);
    for (let i = Math.floor(Math.min(x0, x1) / C); i <= Math.floor(Math.max(x0, x1) / C); i++) for (let j = Math.floor(Math.min(z0, z1) / C); j <= Math.floor(Math.max(z0, z1) / C); j++) {
      const L = this.grid.get(i * 73856093 ^ j * 19349663); if (!L) continue;
      for (const b of L) if (b._q !== seen) { b._q = seen; out.push(b); }
    }
    const ax = Math.min(x0, x1), bx = Math.max(x0, x1), az = Math.min(z0, z1), bz = Math.max(z0, z1);
    for (const b of this.dyn) if (b.maxX >= ax && b.minX <= bx && b.maxZ >= az && b.minZ <= bz) out.push(b);
    return out;
  }
  // ground height under a point: terrain or the top of a walkable box (only tops below y + step)
  groundAt(x, z, y = 1e9, step = 0.45) {
    let g = this.heightAt(x, z);
    for (const b of this.near(x, z, x, z, this._ng || (this._ng = []))) {
      if (!b.walk) continue;
      const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) > b.hx || Math.abs(lz) > b.hz) continue;
      const top = b.y + b.hy; if (top <= y + step && top > g) g = top;
    }
    return g;
  }
  // ceiling over a point (lowest box bottom above y)
  ceilAt(x, z, y) {
    let c = 1e9;
    for (const b of this.near(x, z, x, z, this._nc || (this._nc = []))) {
      const dx = x - b.x, dz = z - b.z, lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
      if (Math.abs(lx) > b.hx || Math.abs(lz) > b.hz) continue;
      const bot = b.y - b.hy; if (bot >= y && bot < c) c = bot;
    }
    return c;
  }
  // push a vertical capsule (feet y, height h, radius r) out of every box it overlaps; returns {x, z, hit}
  resolve(x, z, y, h, r, ignore) {
    let hit = false; this.lastHit = null;
    for (let it = 0; it < 3; it++) {
      let moved = false;
      for (const b of this.near(x - r, z - r, x + r, z + r, this._nr || (this._nr = []))) {
        if (b === ignore || (ignore?.has && ignore.has(b))) continue;
        if (y + h <= b.y - b.hy || y + 0.4 >= b.y + b.hy) continue;   // over it (can step up) or under it
        const dx = x - b.x, dz = z - b.z;
        let lx = dx * b.c - dz * b.s, lz = dx * b.s + dz * b.c;
        const cx = Math.max(-b.hx, Math.min(b.hx, lx)), cz = Math.max(-b.hz, Math.min(b.hz, lz));
        let ox = lx - cx, oz = lz - cz, d2 = ox * ox + oz * oz;
        if (d2 >= r * r) continue;
        if (d2 < 1e-8) {   // centre inside: out through the nearest face
          const px = b.hx - Math.abs(lx), pz = b.hz - Math.abs(lz);
          if (px < pz) lx = Math.sign(lx || 1) * (b.hx + r); else lz = Math.sign(lz || 1) * (b.hz + r);
        } else { const d = Math.sqrt(d2), k = (r - d) / d; lx += ox * k; lz += oz * k; }
        x = b.x + lx * b.c + lz * b.s; z = b.z - lx * b.s + lz * b.c; hit = moved = true; this.lastHit = b;
      }
      if (!moved) break;
    }
    return { x, z, hit };
  }
  // ray against boxes (+ terrain by marching); returns { t, box, nx, ny, nz, mat } or null
  ray(ox, oy, oz, dx, dy, dz, maxT, ignore) {
    let best = maxT, hitB = null, nX = 0, nY = 0, nZ = 0;
    // walk the grid cells along the ray (coarse: test the boxes near segments of 16 m)
    const seg = 16, n = Math.ceil(maxT / seg), list = this._nray || (this._nray = []);
    for (let s = 0; s < n && s * seg < best; s++) {
      const t0 = s * seg, t1 = Math.min(maxT, t0 + seg);
      this.near(ox + dx * t0, oz + dz * t0, ox + dx * t1, oz + dz * t1, list);
      for (const b of list) {
        if (b === ignore || (ignore?.has && ignore.has(b))) continue;
        const px = ox - b.x, pz = oz - b.z;
        const lox = px * b.c - pz * b.s, loz = px * b.s + pz * b.c, loy = oy - b.y;
        const ldx = dx * b.c - dz * b.s, ldz = dx * b.s + dz * b.c, ldy = dy;
        let tmin = -1e9, tmax = 1e9, ax = 0;
        const sl = (o, d, h, a) => {
          if (Math.abs(d) < 1e-9) return Math.abs(o) <= h;
          let ta = (-h - o) / d, tb = (h - o) / d; if (ta > tb) { const q = ta; ta = tb; tb = q; }
          if (ta > tmin) { tmin = ta; ax = a * (d > 0 ? -1 : 1); } if (tb < tmax) tmax = tb; return tmin <= tmax;
        };
        if (!sl(lox, ldx, b.hx, 1) || !sl(loy, ldy, b.hy, 2) || !sl(loz, ldz, b.hz, 3)) continue;
        if (tmin < 0 || tmin >= best) continue;
        best = tmin; hitB = b;
        const a = Math.abs(ax), sg = Math.sign(ax);
        if (a === 2) { nX = 0; nY = sg; nZ = 0; } else if (a === 1) { nX = sg * b.c; nY = 0; nZ = -sg * b.s; } else { nX = sg * b.s; nY = 0; nZ = sg * b.c; }
      }
      if (hitB) break;
    }
    // terrain
    const step = 0.5; let tt = 0, last = oy - this.heightAt(ox, oz);
    const lim = Math.min(best, maxT);
    while (tt < lim) {
      tt += step; const px = ox + dx * tt, py = oy + dy * tt, pz = oz + dz * tt, hh = py - this.heightAt(px, pz);
      if (hh < 0) { const f = last / (last - hh); const t = tt - step + step * f; if (t < best) return { t, box: null, nx: 0, ny: 1, nz: 0, mat: 'sand' }; break; }
      last = hh; if (tt > 60 && dy > 0.02) break;
    }
    return hitB ? { t: best, box: hitB, nx: nX, ny: nY, nz: nZ, mat: hitB.mat } : null;
  }
  // line of sight between two points
  clear(a, b, ignore) {
    const dx = b.x - a.x, dy = b.y - a.y, dz = b.z - a.z, L = Math.hypot(dx, dy, dz); if (L < 1e-3) return true;
    const h = this.ray(a.x, a.y, a.z, dx / L, dy / L, dz / L, L - 0.3, ignore); return !h;
  }
}
