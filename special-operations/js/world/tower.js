// The town quarter east of the village: a three-storey apartment block (stairwell in the middle, two apartments a
// floor, three rooms each) and a row of houses with three rooms. Real glass in the windows (bullets go through and
// it shatters), and a small walking graph per building so the AI climbs the stairs floor by floor, room by room
// (the desert nav grid is flat and knows nothing of upper floors).
import * as THREE from 'three';
import { PLACES, heightAt } from './terrain.js';
import * as P from './props.js';

// ------------------------------------------------------------------------------------------- walking graph
export class Building {
  constructor(name, cx, cz, hx, hz) { this.name = name; this.cx = cx; this.cz = cz; this.hx = hx; this.hz = hz; this.nodes = []; this.byId = {}; this.rooms = []; this.entry = null; }
  node(id, x, z, y) { const n = { id, x: this.cx + x, z: this.cz + z, y, nb: [] }; this.nodes.push(n); this.byId[id] = n; return n; }
  link(a, b) { const A = this.byId[a], B = this.byId[b]; if (!A || !B) throw new Error('graph ' + a + ' ' + b); A.nb.push(B); B.nb.push(A); }
  inside(x, z, m = 0.3) { return Math.abs(x - this.cx) < this.hx + m && Math.abs(z - this.cz) < this.hz + m; }
  // the node closest to a point (on its floor), preferring one in plain sight
  nearest(p, ph) {
    const c = this.nodes.map((n) => [Math.hypot(n.x - p.x, n.z - p.z) + Math.abs(n.y - p.y) * 3, n]).sort((a, b) => a[0] - b[0]);
    for (let i = 0; i < Math.min(5, c.length); i++) { const n = c[i][1]; if (Math.abs(n.y - p.y) < 1.2 && ph.clear({ x: p.x, y: p.y + 1.0, z: p.z }, { x: n.x, y: n.y + 1.0, z: n.z })) return n; }
    return c[0][1];
  }
  // shortest node path (Dijkstra; a few dozen nodes)
  graph(a, b) {
    const dist = new Map([[a, 0]]), prev = new Map(), open = new Set([a]);
    while (open.size) {
      let u = null, du = 1e9; for (const n of open) { const d = dist.get(n); if (d < du) { du = d; u = n; } }
      open.delete(u); if (u === b) break;
      for (const v of u.nb) { const d = du + Math.hypot(v.x - u.x, v.z - u.z, (v.y - u.y) * 1.5); if (d < (dist.get(v) ?? 1e9)) { dist.set(v, d); prev.set(v, u); open.add(v); } }
    }
    const out = []; let c = b; while (c) { out.push(c); if (c === a) break; c = prev.get(c); }
    return out.reverse();
  }
  // a walk from p to q (either may be outside: the desert grid takes over at the door)
  route(p, q, nav, ph) {
    const inP = this.inside(p.x, p.z), inQ = this.inside(q.x, q.z), E = this.entry, pts = [];
    const add = (L) => { for (const n of L) pts.push({ x: n.x, z: n.z, y: n.y }); };
    if (!inP && !inQ) return nav.path(p.x, p.z, q.x, q.z);
    const s = inP ? this.nearest(p, ph) : E, t = inQ ? this.nearest(q, ph) : E;
    if (!inP) for (const w of nav.path(p.x, p.z, E.x, E.z)) pts.push({ x: w.x, z: w.z, y: E.y });
    add(this.graph(s, t).filter((n, i) => !(i === 0 && inP && Math.hypot(n.x - p.x, n.z - p.z) < 0.6)));
    if (!inQ) for (const w of nav.path(E.x, E.z, q.x, q.z)) pts.push({ x: w.x, z: w.z });
    else if (Math.abs(t.y - q.y) < 1.2 && ph.clear({ x: t.x, y: t.y + 1.0, z: t.z }, { x: q.x, y: q.y + 1.0, z: q.z })) pts.push({ x: q.x, z: q.z, y: q.y });
    return pts.length ? pts : [{ x: q.x, z: q.z, y: q.y }];
  }
}

const win = (at, w = 1.3, h = 1.3, sill = 0.9) => ({ at, w, h, sill, frame: 'metalDark', glass: true });
const door = (at, w = 1.1, h = 2.15) => ({ at, w, h });

// ------------------------------------------------------------------------------------------- the town
export function buildTown(world, B) {
  const C = PLACES.city, out = [];
  const Y0 = C.h + 0.15;
  // streets: an asphalt road through the quarter, pavements, street lights, parked cars
  B.geo('asphalt', new THREE.PlaneGeometry(112, 9).rotateX(-Math.PI / 2), C.x, C.h + 0.03, C.z + 16);
  B.geo('asphalt', new THREE.PlaneGeometry(7, 34).rotateX(-Math.PI / 2), C.x + 2, C.h + 0.031, C.z - 4);
  for (const k of [-1, 1]) B.box('concrete', C.x, C.h + 0.08, C.z + 16 + k * 5.4, 112, 0.16, 1.8, 0, { collide: false, uv: 2 });
  for (let x = C.x - 50; x <= C.x + 50; x += 12) B.geo('white', new THREE.PlaneGeometry(4, 0.22).rotateX(-Math.PI / 2), x, C.h + 0.045, C.z + 16);
  for (const x of [C.x - 44, C.x - 20, C.x + 22, C.x + 46]) streetLight(B, x, C.z + 21.6, C.h);
  world.cars.push({ t: 'civcar', x: C.x - 30, z: C.z + 19.2, yaw: Math.PI / 2, color: 0x8a1e1a }, { t: 'civcar', x: C.x + 36, z: C.z + 12.8, yaw: -Math.PI / 2, color: 0xd8d6cf }, { t: 'civcar', x: C.x + 14, z: C.z + 19.2, yaw: Math.PI / 2, color: 0x2c3e55 });
  // the apartment block (entrance to the south, on the street)
  out.push(tower(world, B, C.x + 22, C.z - 4, Y0));
  // two houses with three rooms each, west of the block
  out.push(house3(world, B, C.x - 34, C.z + 1, Y0, 'בית מערבי', 'plasterR'));
  out.push(house3(world, B, C.x - 12, C.z + 1, Y0, 'בית מזרחי', 'plaster'));
  // dressing between the buildings
  P.barrel(B, C.x - 23, C.z + 8, 'containerB', C.h); P.barrel(B, C.x - 22.3, C.z + 8.6, 'red', C.h);
  P.crate(B, C.x + 6, C.z + 6, 0.9, 0.3, C.h); P.crate(B, C.x + 7.2, C.z + 6.5, 0.9, -0.2, C.h);
  return out;
}

function streetLight(B, x, z, y) {
  B.box('metalDark', x, y + 3.2, z, 0.14, 6.4, 0.14, 0, { pmat: 'metal' });
  B.box('metalDark', x, y + 6.3, z - 0.8, 0.1, 0.1, 1.7, 0, { collide: false });
  B.box('lamp', x, y + 6.22, z - 1.5, 0.35, 0.08, 0.5, 0, { collide: false });
}

// ------------------------------------------------------------------------------------------- the apartment block
// 20 x 12 m, three floors of 3.4 m. Stairwell in the middle (x -2..2): flight 1 runs north on the west side,
// a half landing, flight 2 comes back south on the east side to the next floor. Each floor: a west and an east
// apartment, each a living room (south) and two rooms (north), doors off the stair landing.
function tower(world, B, cx, cz, Y0) {
  const FH = 3.4, NF = 3, r = FH / 16, t = 0.625, HX = 10, HZ = 6, th = 0.25, ith = 0.14;
  const T = new Building('מגדל המגורים', cx, cz, HX, HZ); T.Y0 = Y0; T.FH = FH; T.floors = NF; T.kind = 'tower';
  const X = (x) => cx + x, Z = (z) => cz + z;
  const ext = 'plasterW', inn = 'plasterW';
  // foundation / ground floor
  B.box('concrete', cx, Y0 - 0.7, cz, HX * 2 + 0.6, 1.4, HZ * 2 + 0.6, 0, { uv: 2.5 });
  B.box('concrete', cx, Y0 - 0.12, Z(HZ + 1.2), 3.4, 0.24, 2.0, 0, { uv: 2 });   // entrance step
  for (let f = 0; f < NF; f++) {
    const y0 = Y0 + f * FH;
    // outer walls with windows (south: entrance on the ground floor, the stair landing window above)
    const south = f === 0 ? [win(2), win(5.5), door(10, 1.6, 2.35), win(14.5), win(18)] : [win(2), win(5.5), win(10, 1.0, 1.0, 1.2), win(14.5), win(18)];
    B.wall(ext, X(-HX), Z(HZ), X(HX), Z(HZ), y0, FH, th, south);
    B.wall(ext, X(-HX), Z(-HZ), X(HX), Z(-HZ), y0, FH, th, [win(2), win(6), win(11, 0.9, 0.9, 1.9), win(14), win(18)]);
    B.wall(ext, X(-HX), Z(-HZ), X(-HX), Z(HZ), y0, FH, th, [win(3), win(9)]);
    B.wall(ext, X(HX), Z(-HZ), X(HX), Z(HZ), y0, FH, th, [win(3), win(9)]);
    // the stairwell walls (doors to both apartments off the landing) and the wall between the two flights
    B.wall(inn, X(-2), Z(-HZ), X(-2), Z(HZ), y0, FH, ith, [door(9.8)]);
    B.wall(inn, X(2), Z(-HZ), X(2), Z(HZ), y0, FH, ith, [door(9.8)]);
    B.wall(inn, X(0), Z(-3.5), X(0), Z(1.5), y0, FH, 0.16);
    // apartments: a wall between the living room and the two rooms (a door to each), a wall between the rooms
    for (const s of [-1, 1]) {
      B.wall(inn, X(s * 2), Z(0), X(s * HX), Z(0), y0, FH, ith, [door(2), door(6)]);
      B.wall(inn, X(s * 6), Z(-HZ), X(s * 6), Z(0), y0, FH, ith);
      furnish(B, X, Z, s, y0);
    }
    // concrete band at each slab (outside)
    for (const [bx, bz, bw, bd] of [[0, HZ + 0.06, HX * 2 + 0.5, 0.14], [0, -HZ - 0.06, HX * 2 + 0.5, 0.14], [HX + 0.06, 0, 0.14, HZ * 2 + 0.3], [-HX - 0.06, 0, 0.14, HZ * 2 + 0.3]]) B.box('concrete', X(bx), y0 + FH - 0.12, Z(bz), bw, 0.3, bd, 0, { collide: false, uv: 2 });
    // the stairs of this floor
    const solid = f === 0;
    for (let k = 1; k <= 8; k++) {
      const top = y0 + k * r, h = solid ? top - y0 + 0.02 : 0.35;
      B.box('concrete', X(-1), top - h / 2, Z(1.5 - (k - 0.5) * t), 1.84, h, t, 0, { uv: 1.5 });
    }
    { const top = y0 + 8 * r, h = solid ? top - y0 + 0.02 : 0.35; B.box('concrete', cx, top - h / 2, Z(-4.69), 3.84, h, 2.37, 0, { uv: 1.5 }); }
    for (let k = 1; k <= 8; k++) { const top = y0 + (8 + k) * r; B.box('concrete', X(1), top - 0.175, Z(-3.5 + (k - 0.5) * t), 1.84, 0.35, t, 0, { uv: 1.5 }); }
    if (solid) B.box('concrete', X(1), y0 + 0.9, Z(-1), 1.84, 1.8, 5, 0, { uv: 1.5 });   // the cupboard under the first flight back
  }
  // floor slabs (and the roof): everything but the stairwell opening
  for (let L = 1; L <= NF; L++) {
    const y = Y0 + L * FH - 0.13;
    B.box('concreteDark', X(-6.1), y, cz, 8.2, 0.26, HZ * 2 + 0.2, 0, { uv: 3, pmat: 'concrete' });
    B.box('concreteDark', X(6.1), y, cz, 8.2, 0.26, HZ * 2 + 0.2, 0, { uv: 3, pmat: 'concrete' });
    B.box('concreteDark', cx, y, Z(3.85), 4, 0.26, 4.7, 0, { uv: 3, pmat: 'concrete' });
    // floor tiles (just a lighter top) for the floors people walk on
    if (L < NF) for (const s of [-1, 1]) B.geo('concrete', new THREE.PlaneGeometry(7.6, 11.6).rotateX(-Math.PI / 2), X(s * 6), y + 0.135, cz);
  }
  for (const s of [-1, 1]) B.geo('concrete', new THREE.PlaneGeometry(7.6, 11.6).rotateX(-Math.PI / 2), X(s * 6), Y0 + 0.012, cz);
  // the roof: parapet, a rail round the stair opening, water tanks, aerials, AC units
  const top = Y0 + NF * FH;
  for (const [a, b, c, d] of [[-HX, -HZ, HX, -HZ], [-HX, HZ, HX, HZ], [-HX, -HZ, -HX, HZ], [HX, -HZ, HX, HZ]]) B.wall(ext, X(a), Z(b), X(c), Z(d), top, 0.9, 0.25);
  B.wall('metalDark', X(-2), Z(1.5), X(-0.1), Z(1.5), top, 1.0, 0.06); B.wall('metalDark', X(-2), Z(-HZ), X(-2), Z(1.5), top, 1.0, 0.06); B.wall('metalDark', X(2), Z(-HZ), X(2), Z(1.5), top, 1.0, 0.06);
  B.wall('metalDark', X(0), Z(-3.5), X(0), Z(1.5), top, 1.0, 0.06);
  for (const [x, z] of [[-7, -3], [-4.5, -3], [6, -3.5]]) { B.geo('white', new THREE.CylinderGeometry(0.6, 0.6, 1.3, 16), X(x), top + 0.95, Z(z)); B.box('metalDark', X(x), top + 0.15, Z(z), 1.3, 0.3, 1.3, 0, { collide: false }); }
  for (const [x, z] of [[-6, 3], [5, 2.5], [8, 3.5]]) B.box('white', X(x), top + 0.4, Z(z), 0.9, 0.7, 0.6, 0.3, { uv: 1 });
  B.box('metalDark', X(8.5), top + 2.5, Z(-4.5), 0.06, 5, 0.06, 0, { collide: false });
  // outside: balconies on the south front, AC units and the entrance canopy, the block's number
  for (let f = 1; f < NF; f++) for (const x of [-6.25, 6.25]) {
    const y = Y0 + f * FH; B.box('concrete', X(x), y - 0.1, Z(HZ + 0.75), 2.0, 0.2, 1.5, 0, { uv: 2 });
    B.box('metalDark', X(x), y + 0.5, Z(HZ + 1.45), 2.0, 1.0, 0.05, 0, { collide: false }); for (const q of [-0.97, 0.97]) B.box('metalDark', X(x + q), y + 0.5, Z(HZ + 0.75), 0.05, 1.0, 1.5, 0, { collide: false });
  }
  for (let f = 0; f < NF; f++) for (const x of [-8.5, 8.5]) B.box('white', X(x), Y0 + f * FH + 2.4, Z(-HZ - 0.4), 0.9, 0.6, 0.45, 0, { collide: false, uv: 1 });
  B.box('concrete', cx, Y0 + 2.6, Z(HZ + 1.1), 3.2, 0.14, 2.0, 0, { uv: 2 });
  // the walking graph
  const lv = (f) => Y0 + f * FH;
  T.entry = T.node('E', 0, HZ + 2.3, Y0);
  for (let f = 0; f < NF; f++) {
    const y = lv(f), m = y + 8 * r;
    T.node('C' + f, 0, 3.8, y); T.node('S1a' + f, -1, 2.3, y); T.node('S1b' + f, -1, -3.1, m); T.node('M' + f, 0, -4.7, m); T.node('S2a' + f, 1, -3.1, m); T.node('S2b' + f, 1, 2.3, y + FH);
    T.link('C' + f, 'S1a' + f); T.link('S1a' + f, 'S1b' + f); T.link('S1b' + f, 'M' + f); T.link('M' + f, 'S2a' + f); T.link('S2a' + f, 'S2b' + f);
    if (f > 0) T.link('S2b' + (f - 1), 'C' + f);
    for (const [s, k] of [[-1, 'W'], [1, 'E']]) {
      const p = k + f;
      T.node(p + 'd', s * 2.9, 3.8, y); T.node(p + 'L', s * 6, 2.8, y); T.node(p + 'Ad', s * 8, 0.6, y); T.node(p + 'A', s * 8, -2.6, y); T.node(p + 'Bd', s * 4, 0.6, y); T.node(p + 'B', s * 4, -2.6, y);
      T.link('C' + f, p + 'd'); T.link(p + 'd', p + 'L'); T.link(p + 'L', p + 'Ad'); T.link(p + 'Ad', p + 'A'); T.link(p + 'L', p + 'Bd'); T.link(p + 'Bd', p + 'B');
      // who is held where: two hostages in the back room, five gunmen in the apartment
      T.rooms.push({
        name: `${f === 0 ? 'קומת קרקע' : 'קומה ' + f}, דירה ${k === 'W' ? 'מערבית' : 'מזרחית'}`, floor: f, y,
        hostages: [[X(s * 8.9), Z(-5.1), 0], [X(s * 7.3), Z(-5.2), 0]],
        guards: [[X(s * 7.0), Z(-2.3), atan(s * 1, 2.3)], [X(s * 9.0), Z(-1.2), atan(-s * 1, 1.5)], [X(s * 4.2), Z(-4.4), atan(0, 1)], [X(s * 5.0), Z(4.4), atan(-s, -0.4)], [X(s * 8.6), Z(2.0), atan(-s, 0.6)]],
        free: [X(s * 8), Z(-3.4)],
      });
    }
  }
  T.link('E', 'C0');
  T.stairGuards = [[cx, Z(-4.9), lv(0) + 8 * r, 0], [cx, Z(-4.9), lv(1) + 8 * r, 0]];
  T.door = { x: cx, z: Z(HZ), ox: 0, oz: 1, y: Y0 };
  return T;
}
const atan = (x, z) => Math.atan2(x, z);

function furnish(B, X, Z, s, y) {
  const nc = { collide: false };
  // living room: sofa, low table, a kitchen counter along the core wall
  B.box('cushion', X(s * 6.5), y + 0.25, Z(5.3), 2.6, 0.5, 0.8, 0, nc); B.box('cushion', X(s * 6.5), y + 0.6, Z(5.65), 2.6, 0.5, 0.2, 0, nc);
  B.box('wood', X(s * 6.3), y + 0.22, Z(3.8), 1.2, 0.06, 0.7, 0, nc);
  B.box('white', X(s * 2.5), y + 0.45, Z(1.8), 0.6, 0.9, 2.4, 0, nc); B.box('metalDark', X(s * 2.5), y + 0.92, Z(1.8), 0.62, 0.04, 2.42, 0, nc);
  B.geo('rug', new THREE.PlaneGeometry(2.4, 1.6).rotateX(-Math.PI / 2), X(s * 6.3), y + 0.02, Z(3.6));
  // the back room: mattresses on the floor where the hostages are held; the other room: a bed and a wardrobe
  B.box('cloth', X(s * 8.2), y + 0.08, Z(-4.9), 2.4, 0.16, 1.0, 0, nc);
  B.box('cloth', X(s * 3.8), y + 0.25, Z(-4.6), 1.0, 0.5, 2.0, 0, nc); B.box('wood', X(s * 5.4), y + 1.0, Z(-1.0), 0.6, 2.0, 1.2, 0, nc);
}

// ------------------------------------------------------------------------------------------- a house, 3 rooms
// 14 x 9 m: a hall along the front (door in the middle), three rooms along the back, each off the hall.
function house3(world, B, cx, cz, Y0, name, mat) {
  const HX = 7, HZ = 4.5, FH = 3.2, th = 0.3, ith = 0.15, X = (x) => cx + x, Z = (z) => cz + z;
  const H = new Building(name, cx, cz, HX, HZ); H.Y0 = Y0; H.FH = FH; H.floors = 1; H.kind = 'house';
  B.box('concrete', cx, Y0 - 0.6, cz, HX * 2 + 0.5, 1.2, HZ * 2 + 0.5, 0, { uv: 2.5 });
  B.box('concrete', cx, Y0 - 0.1, Z(HZ + 0.9), 2.6, 0.2, 1.6, 0, { uv: 2 });
  B.wall(mat, X(-HX), Z(HZ), X(HX), Z(HZ), Y0, FH, th, [win(2.5), door(7, 1.4, 2.2), win(11.5)]);
  B.wall(mat, X(-HX), Z(-HZ), X(HX), Z(-HZ), Y0, FH, th, [win(2.3, 1.1), win(7, 1.1), win(11.7, 1.1)]);
  B.wall(mat, X(-HX), Z(-HZ), X(-HX), Z(HZ), Y0, FH, th, [win(3)]);
  B.wall(mat, X(HX), Z(-HZ), X(HX), Z(HZ), Y0, FH, th, [win(3)]);
  B.wall('plasterW', X(-HX), Z(1.5), X(HX), Z(1.5), Y0, FH, ith, [door(2.33, 1.2), door(7, 1.2), door(11.67, 1.2)]);
  for (const x of [-2.33, 2.33]) B.wall('plasterW', X(x), Z(-HZ), X(x), Z(1.5), Y0, FH, ith);
  B.box('concreteDark', cx, Y0 + FH + 0.1, cz, HX * 2 + 0.3, 0.2, HZ * 2 + 0.3, 0, { uv: 3, pmat: 'concrete' });
  for (const [a, b, c, d] of [[-HX, -HZ, HX, -HZ], [-HX, HZ, HX, HZ], [-HX, -HZ, -HX, HZ], [HX, -HZ, HX, HZ]]) B.wall(mat, X(a), Z(b), X(c), Z(d), Y0 + FH + 0.2, 0.6, 0.22);
  B.geo('concrete', new THREE.PlaneGeometry(13.4, 8.4).rotateX(-Math.PI / 2), cx, Y0 + 0.012, cz);
  B.box('wood', X(0), Y0 + 2.35, Z(HZ + 0.6), 2.4, 0.08, 1.2, 0, { collide: false });   // porch roof
  for (const x of [-4.67, 0, 4.67]) { B.box('cloth', X(x + 0.4), Y0 + 0.08, Z(-3.7), 2.2, 0.16, 0.9, 0, { collide: false }); B.geo('rug', new THREE.PlaneGeometry(1.8, 1.2).rotateX(-Math.PI / 2), X(x), Y0 + 0.02, Z(-1.2)); }
  B.box('cushion', X(-5), Y0 + 0.25, Z(3.9), 2.4, 0.5, 0.7, 0, { collide: false });
  H.entry = H.node('E', 0, HZ + 2.0, Y0);
  H.node('D', 0, 3.0, Y0); H.link('E', 'D');
  for (const [i, x] of [[0, -4.67], [1, 0], [2, 4.67]]) {
    H.node('h' + i, x, 3.0, Y0); H.node('d' + i, x, 1.5, Y0); H.node('r' + i, x, -1.4, Y0);
    if (i !== 1) H.link('D', 'h' + i); H.link('h' + i, 'd' + i); H.link('d' + i, 'r' + i);
    if (i === 1) H.link('D', 'h1');
    H.rooms.push({ name: `${name}, חדר ${i + 1}`, floor: 0, y: Y0,
      hostages: [[X(x - 0.6), Z(-3.8), 0], [X(x + 0.8), Z(-3.9), 0]],
      guards: [[X(x - 1.2), Z(0.2), Math.PI], [X(x + 1.4), Z(-1.6), atan(-1, 1.5)]],
      free: [X(x), Z(-2.6)] });
  }
  H.door = { x: cx, z: Z(HZ), ox: 0, oz: 1, y: Y0 };
  return H;
}
