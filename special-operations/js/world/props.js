// Props: vehicles, helicopter, towers, tents, barriers, palms... built from many shaped parts (bevelled boxes,
// lathes, extrusions) rather than plain cubes. Static ones go into the merged Builder; moving ones are Groups.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';

const rb = (w, h, d, r = 0.05, s = 2) => new RoundedBoxGeometry(w, h, d, s, Math.min(r, w / 2 - 0.001, h / 2 - 0.001, d / 2 - 0.001));
function wheelGeo(r, w) { const g = new THREE.CylinderGeometry(r, r, w, 24, 1); g.rotateZ(Math.PI / 2); return g; }
function hubGeo(r, w) { const g = new THREE.CylinderGeometry(r * 0.55, r * 0.55, w * 1.02, 10); g.rotateZ(Math.PI / 2); return g; }

// ---------------------------------------------------------------- static props (into the Builder)
export function sandbagWall(B, x0, z0, x1, z1, rows = 3, y0 = 0) {
  const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0);
  const g = rb(0.62, 0.17, 0.36, 0.07, 2);
  const n = Math.max(1, Math.round(L / 0.6));
  for (let r = 0; r < rows; r++) for (let i = 0; i < n - (r % 2); i++) {
    const t = (i + 0.5 + (r % 2) * 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    B.geo('sandbag', g, x, y0 + 0.085 + r * 0.16, z, yaw + (Math.random() - 0.5) * 0.1, 0, (Math.random() - 0.5) * 0.06);
  }
  const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2;
  B.physics.add(mx, y0 + rows * 0.08, mz, L / 2, rows * 0.08, 0.2, yaw, { mat: 'sand' });
}
export function hescoLine(B, x0, z0, x1, z1, h = 2.2, gaps = []) {
  const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), n = Math.round(L / 1.1);
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n, a = t * L; if (gaps.some(([g0, g1]) => a > g0 && a < g1)) continue;
    const x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t;
    B.box('hesco', x, h / 2, z, 1.08, h, 1.08, yaw, { collide: false, uv: 1.1 });
    B.box('hescoTop', x, h + 0.01, z, 1.0, 0.04, 1.0, yaw, { collide: false });
  }
  // colliders per run between gaps
  let cur = 0; const runs = [];
  for (const [g0, g1] of [...gaps].sort((p, q) => p[0] - q[0])) { runs.push([cur, g0]); cur = g1; } runs.push([cur, L]);
  for (const [a, b] of runs) if (b - a > 0.2) { const m = (a + b) / 2 / L; B.physics.add(x0 + (x1 - x0) * m, h / 2, z0 + (z1 - z0) * m, (b - a) / 2, h / 2, 0.55, yaw, { mat: 'sand' }); }
}
export function tWall(B, x, z, yaw, h = 3.6) {
  // concrete T-wall (blast wall): thin tall slab with a wide foot
  B.box('concrete', x, h / 2 + 0.35, z, 1.2, h - 0.7, 0.24, yaw, { collide: false, uv: 2 });
  B.box('concrete', x, 0.35, z, 1.2, 0.7, 0.9, yaw, { collide: false, uv: 2 });
  B.box('concreteDark', x, h - 0.02, z, 1.2, 0.08, 0.3, yaw, { collide: false });
}
export function tWallLine(B, x0, z0, x1, z1) {
  const L = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(-(z1 - z0), x1 - x0), n = Math.round(L / 1.22);
  for (let i = 0; i < n; i++) { const t = (i + 0.5) / n; tWall(B, x0 + (x1 - x0) * t, z0 + (z1 - z0) * t, yaw); }
  B.physics.add((x0 + x1) / 2, 1.8, (z0 + z1) / 2, L / 2, 1.8, 0.3, yaw, { mat: 'concrete' });
}
export function container(B, x, z, yaw, col = 'container', y = 0) {
  const W = 6.06, H = 2.59, D = 2.44;
  B.box(col, x, y + H / 2, z, W, H, D, yaw, { uv: 2.4, pmat: 'metal' });
  // frame posts + doors detail
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  for (const [lx, lz] of [[-W / 2, -D / 2], [W / 2, -D / 2], [-W / 2, D / 2], [W / 2, D / 2]]) { const [px, pz] = P(lx * 0.995, lz * 0.995); B.box('metalDark', px, y + H / 2, pz, 0.16, H + 0.02, 0.16, yaw, { collide: false }); }
  for (const k of [-1, 1]) { const [px, pz] = P(W / 2 + 0.02, k * 0.3); B.box('metalDark', px, y + H / 2, pz, 0.04, H * 0.9, 0.05, yaw, { collide: false }); }
}
export function barrel(B, x, z, col = 'olive', y = 0, tipped = false) {
  const g = new THREE.CylinderGeometry(0.29, 0.29, 0.88, 18, 1);
  if (tipped) { B.geo(col, g, x, y + 0.29, z, Math.random() * 3, 0, Math.PI / 2); B.physics.add(x, y + 0.29, z, 0.45, 0.29, 0.3, 0, { mat: 'metal' }); return; }
  B.geo(col, g, x, y + 0.44, z, Math.random() * 3);
  for (const hh of [0.3, 0.6]) B.geo('metalDark', new THREE.TorusGeometry(0.292, 0.012, 4, 20), x, y + hh, z, 0, Math.PI / 2);
  B.physics.add(x, y + 0.44, z, 0.29, 0.44, 0.29, 0, { mat: 'metal' });
}
export function crate(B, x, z, s = 1, yaw = 0, y = 0) {
  B.box('wood', x, y + 0.4 * s, z, 1.2 * s, 0.8 * s, 0.8 * s, yaw, { uv: 1, pmat: 'wood' });
  const c = Math.cos(yaw), si = Math.sin(yaw);
  for (const k of [-0.5, 0.5]) { const lx = k * 1.15 * s; B.box('olive', x + lx * c, y + 0.4 * s, z - lx * si, 0.06, 0.82 * s, 0.82 * s, yaw, { collide: false }); }
}
export function ammoBoxes(B, x, z, yaw) {
  for (let i = 0; i < 6; i++) { const l = (i % 3) * 0.32 - 0.32, yy = Math.floor(i / 3) * 0.19; const c = Math.cos(yaw), s = Math.sin(yaw); B.box('olive', x + l * c, 0.095 + yy, z - l * s, 0.3, 0.18, 0.15, yaw, { collide: false }); }
  B.physics.add(x, 0.2, z, 0.5, 0.2, 0.1, yaw, { mat: 'metal' });
}
export function pallet(B, x, z, yaw) { B.box('wood', x, 0.07, z, 1.2, 0.14, 1.0, yaw, { uv: 1 }); }
export function generator(B, x, z, yaw) {
  B.box('olive', x, 0.75, z, 2.4, 1.3, 1.1, yaw, { uv: 2 });
  const c = Math.cos(yaw), s = Math.sin(yaw);
  B.box('metalDark', x + 0.7 * c, 1.5, z - 0.7 * s, 0.4, 0.25, 0.6, yaw, { collide: false });
  B.geo('metalDark', new THREE.CylinderGeometry(0.06, 0.06, 0.8, 8), x - 0.8 * c, 1.8, z + 0.8 * s);
  B.box('black', x, 0.08, z, 2.6, 0.16, 1.2, yaw, { collide: false });
}
export function floodlight(B, x, z, yaw, lights) {
  B.geo('metalDark', new THREE.CylinderGeometry(0.08, 0.12, 7, 8), x, 3.5, z);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const k of [-0.5, 0.5]) { const px = x + k * c, pz = z - k * s; B.box('metalDark', px, 7.0, pz, 0.45, 0.35, 0.2, yaw, { collide: false }); B.box('lamp', px + s * 0.11, 7.0, pz + c * 0.11, 0.38, 0.28, 0.02, yaw, { collide: false }); }
  B.box('metalDark', x, 7.0, z, 1.2, 0.06, 0.06, yaw, { collide: false });
  B.physics.add(x, 3.5, z, 0.15, 3.5, 0.15, 0, { mat: 'metal' });
  lights?.push({ x: x + s * 1.2, y: 6.8, z: z + c * 1.2 });
}
export function portaJohn(B, x, z, yaw) {
  B.box('containerB', x, 1.15, z, 1.1, 2.3, 1.1, yaw, { uv: 1.2 });
  B.box('white', x, 2.33, z, 1.15, 0.08, 1.15, yaw, { collide: false });
}
export function waterTank(B, x, z) {
  B.geo('white', new THREE.CylinderGeometry(1.3, 1.3, 2.6, 24), x, 1.5, z);
  B.geo('metalDark', new THREE.CylinderGeometry(1.36, 1.36, 0.2, 24), x, 0.1, z);
  B.physics.add(x, 1.4, z, 1.2, 1.4, 1.2, 0, { mat: 'metal' });
}
export function antenna(B, x, z, h = 18) {
  for (let i = 0; i < 3; i++) { const a = i * 2.094; B.geo('metalDark', new THREE.CylinderGeometry(0.03, 0.03, h, 4), x + Math.cos(a) * 0.25, h / 2, z + Math.sin(a) * 0.25); }
  for (let y = 1; y < h; y += 1.2) B.geo('metalDark', new THREE.TorusGeometry(0.25, 0.015, 3, 3), x, y, z, 0, Math.PI / 2);
  B.geo('red', new THREE.SphereGeometry(0.12, 8, 6), x, h + 0.1, z);
  B.physics.add(x, h / 2, z, 0.3, h / 2, 0.3, 0, { mat: 'metal' });
}
export function camoNet(B, x, z, w, d, h, yaw, y0 = 0) {
  // sagging net on poles
  const g = new THREE.PlaneGeometry(w, d, 12, 12); g.rotateX(-Math.PI / 2);
  const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = p.getZ(i) / d * 2; p.setY(i, -0.5 * (1 - Math.abs(u) ** 2) * (1 - Math.abs(v) ** 2) - Math.random() * 0.08); }
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * w / 3, uv.getY(i) * d / 3);
  g.computeVertexNormals(); B.geo('camoNet', g, x, y0 + h, z, yaw);
  const c = Math.cos(yaw), s = Math.sin(yaw);
  for (const [lx, lz] of [[-w / 2, -d / 2], [w / 2, -d / 2], [-w / 2, d / 2], [w / 2, d / 2]]) B.geo('metalDark', new THREE.CylinderGeometry(0.04, 0.04, h, 5), x + lx * c + lz * s, y0 + h / 2, z - lx * s + lz * c);
}
// guard tower: steel legs, plywood cabin with sandbags, roof, stairs you can climb
export function guardTower(B, x, z, yaw, H = 4.2) {
  H = H || 4.2; const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  for (const [lx, lz] of [[-1.6, -1.6], [1.6, -1.6], [-1.6, 1.6], [1.6, 1.6]]) { const [px, pz] = P(lx, lz); B.box('metalDark', px, H / 2, pz, 0.2, H, 0.2, yaw, { pmat: 'metal' }); }
  // cross braces
  for (const k of [-1, 1]) { const [px, pz] = P(k * 1.6, 0); B.geo('metalDark', new THREE.BoxGeometry(0.06, 0.06, 4.6), px, H / 2, pz, yaw, 0.8); const [qx, qz] = P(0, k * 1.6); B.geo('metalDark', new THREE.BoxGeometry(4.6, 0.06, 0.06), qx, H / 2, qz, yaw, 0, 0.8); }
  B.box('wood', x, H, z, 3.6, 0.2, 3.6, yaw, { uv: 1.5 });   // floor
  // parapet of sandbags on plywood, an opening at the back for the stairs
  const [fx, fz] = P(0, -1.7); B.box('wood', fx, H + 0.6, fz, 3.6, 1.0, 0.12, yaw, { uv: 1.2 });
  for (const k of [-1, 1]) { const [px, pz] = P(k * 1.74, 0); B.box('wood', px, H + 0.6, pz, 0.12, 1.0, 3.6, yaw, { uv: 1.2 }); }
  const [bx, bz] = P(-0.8, 1.74); B.box('wood', bx, H + 0.6, bz, 2.0, 1.0, 0.12, yaw, { uv: 1.2 });
  sandbagWall(B, ...P(-1.6, -1.9), ...P(1.6, -1.9), 2, H + 1.1);
  for (const [lx, lz] of [[-1.7, -1.7], [1.7, -1.7], [-1.7, 1.7], [1.7, 1.7]]) { const [px, pz] = P(lx, lz); B.box('wood', px, H + 1.95, pz, 0.12, 2.1, 0.12, yaw, { collide: false }); }
  const [rx, rz] = P(0, 0); B.box('container', rx, H + 3.05, rz, 4.2, 0.1, 4.2, yaw, { collide: false, uv: 2 });
  // stairs (steps you can walk up), down the back side
  const nS = Math.ceil(H / 0.35), run = H * 0.86;
  for (let i = 0; i < nS; i++) { const t = i / nS, [px, pz] = P(1.0, 2.1 + (1 - t) * run); B.box('metal', px, (t + 1 / nS) * H - 0.08, pz, 1.0, 0.1, Math.max(0.36, run / nS + 0.05), yaw, { uv: 1 }); }
  for (const k of [0.5, 1.5]) { const [px, pz] = P(k, 2.1 + run / 2); B.geo('metalDark', new THREE.BoxGeometry(0.05, 0.05, Math.hypot(run, H)), px, H / 2 + 0.9, pz, yaw, -Math.atan2(H, run)); }
}
// military tent: arched canvas on frames, open front, cots inside
export function tent(B, x, z, yaw, L = 9, W = 5.2) {
  const H = 2.9, c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const arch = new THREE.CylinderGeometry(W / 2, W / 2, L, 20, 1, true, 0, Math.PI);
  arch.rotateZ(Math.PI / 2); arch.scale(1, H / (W / 2) * 0.62, 1); const uv = arch.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 4, uv.getY(i) * 2);
  B.geo('canvas', arch, x, 1.1, z, yaw);
  // straight side walls 1.1 m
  for (const k of [-1, 1]) { const [px, pz] = P(0, k * W / 2); B.box('canvas', px, 0.55, pz, L, 1.1, 0.04, yaw, { uv: 2, pmat: 'cloth' }); }
  // back wall (end cap)
  const cap = new THREE.CircleGeometry(W / 2, 20, 0, Math.PI); cap.scale(1, H / (W / 2) * 0.62, 1);
  const [ex, ez] = P(-L / 2, 0); B.geo('canvas', cap, ex, 1.1, ez, yaw + Math.PI / 2);
  B.box('canvas', ex, 0.55, ez, 0.04, 1.1, W, yaw, { uv: 2, pmat: 'cloth' });
  // front: half closed flaps (open doorway in the middle)
  for (const k of [-1, 1]) { const [px, pz] = P(L / 2, k * (W / 2 - 0.8)); B.box('canvas', px, 1.1, pz, 0.04, 2.2, 1.6, yaw, { uv: 2, pmat: 'cloth' }); }
  B.box('wood', x, 0.04, z, L, 0.08, W, yaw, { uv: 1.5, collide: false });
  // cots
  for (let i = 0; i < 4; i++) for (const k of [-1, 1]) {
    const [px, pz] = P(-L / 2 + 1.3 + i * 2, k * (W / 2 - 0.65));
    B.box('olive', px, 0.42, pz, 0.75, 0.06, 1.9, yaw + Math.PI / 2 * 0, { collide: false });
    B.box('metalDark', px, 0.2, pz, 0.7, 0.4, 0.04, yaw, { collide: false });
    if ((i + k) % 3 === 0) B.box('olive', px, 0.58, pz, 0.5, 0.26, 0.4, yaw, { collide: false });   // rucksack
  }
  // the roof keeps bullets/players out of the top
  B.physics.add(x, H + 0.3, z, L / 2, 0.3, W / 2, yaw, { mat: 'cloth', walk: false });
}
// palm tree
export function palm(B, x, z, h = 7 + Math.random() * 3, y = 0) {
  const lean = (Math.random() - 0.5) * 0.25, la = Math.random() * 6.28;
  const tg = new THREE.CylinderGeometry(0.17, 0.25, h, 10, 16); tg.translate(0, h / 2, 0);
  const tp = tg.attributes.position, bx = Math.cos(la) * Math.sin(lean) * h, bz = Math.sin(la) * Math.sin(lean) * h;
  for (let k = 0; k < tp.count; k++) { const yy = tp.getY(k), t = yy / h, ring = 1 + 0.07 * Math.abs(Math.sin(yy * 7)); tp.setXYZ(k, tp.getX(k) * ring + bx * t * t, yy, tp.getZ(k) * ring + bz * t * t); }
  tg.computeVertexNormals(); B.geo('palmTrunk', tg, x, y, z);
  const px = x + bx, pz = z + bz, py = y + h;
  for (let i = 0; i < 11; i++) {
    const a = i / 11 * 6.28 + Math.random() * 0.3, droop = 0.5 + Math.random() * 0.6, L = 3 + Math.random();
    const g = new THREE.PlaneGeometry(1.1, L, 1, 4); g.translate(0, L / 2, 0);
    const p = g.attributes.position; for (let k = 0; k < p.count; k++) { const yy = p.getY(k) / L; p.setZ(k, yy * yy * L * 0.5 * droop); }
    g.computeVertexNormals(); B.geo('leaf', g, px, py, pz, a, 0.55 + droop * 0.6, 0);
  }
  B.physics.add(x, h / 2, z, 0.25, h / 2, 0.25, 0, { mat: 'wood' });
}
export function powerPole(B, x, z, yaw) {
  B.geo('palmTrunk', new THREE.CylinderGeometry(0.11, 0.15, 8, 8), x, 4, z);
  B.box('wood', x, 7.6, z, 1.8, 0.1, 0.1, yaw, { collide: false });
  B.physics.add(x, 4, z, 0.15, 4, 0.15, 0, { mat: 'wood' });
}

// ---------------------------------------------------------------- vehicles (static, into the Builder)
// armoured patrol vehicle (MRAP style): V-hull, armoured cab with thick windows, big tyres, turret ring
export function mrap(B, x, z, yaw, col = 'tan', y = 0) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const wr = 0.6;
  for (const [lx, lz] of [[-1.9, -1.1], [1.9, -1.1], [-1.9, 1.1], [1.9, 1.1]]) { const [px, pz] = P(lx, lz); B.geo('tire', wheelGeo(wr, 0.45), px, y + wr, pz, yaw); B.geo('metalDark', hubGeo(wr, 0.45), px, y + wr, pz, yaw); }
  // hull
  const [hx, hz] = P(0, 0);
  B.geo(col, rb(5.8, 1.1, 2.5, 0.12), hx, y + 1.45, hz, yaw);
  B.geo('metalDark', rb(4.6, 0.5, 1.4, 0.08), hx, y + 0.75, hz, yaw);
  // cab + troop compartment
  const [cx, cz] = P(-0.3, 0); B.geo(col, rb(4.4, 1.35, 2.45, 0.14), cx, y + 2.65, cz, yaw);
  const [nx, nz] = P(2.35, 0); B.geo(col, rb(1.2, 0.9, 2.3, 0.12), nx, y + 2.25, nz, yaw, 0, 0, -0.25);
  // windows
  const [wx, wz] = P(1.86, 0); B.geo('glass', rb(0.06, 0.6, 2.1, 0.02), wx, y + 2.95, wz, yaw, 0, 0, -0.2);
  for (const k of [-1, 1]) { const [sx, sz] = P(0.9, k * 1.24); B.box('glass', sx, y + 2.95, sz, 1.4, 0.55, 0.05, yaw, { collide: false }); }
  // turret ring + gun shield
  const [tx, tz] = P(-0.6, 0); B.geo('metalDark', new THREE.CylinderGeometry(0.75, 0.75, 0.2, 18), tx, y + 3.43, tz);
  const [gx, gz] = P(-0.2, 0); B.box(col, gx, y + 3.85, gz, 0.08, 0.7, 1.4, yaw, { collide: false });
  const [bx, bz] = P(0.4, 0); B.geo('metalDark', new THREE.CylinderGeometry(0.04, 0.04, 1.3, 8), bx, y + 3.75, bz, yaw, 0, Math.PI / 2);
  // bumper, lights, spare
  const [fx, fz] = P(2.95, 0); B.box('metalDark', fx, y + 1.1, fz, 0.15, 0.3, 2.6, yaw, { collide: false });
  for (const k of [-1, 1]) { const [lx, lz] = P(2.98, k * 0.9); B.box('lamp', lx, y + 1.65, lz, 0.04, 0.16, 0.25, yaw, { collide: false }); }
  const [rx, rz] = P(-2.95, 0.5); B.geo('tire', wheelGeo(0.55, 0.35), rx, y + 2.4, rz, yaw + Math.PI / 2);
  B.physics.add(hx, y + 1.7, hz, 3.0, 1.7, 1.3, yaw, { mat: 'metal', walk: false });
}
// civilian / technical pickup truck
export function pickup(B, x, z, yaw, col = 'white', y = 0, wreck = false) {
  const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
  const wr = 0.38;
  for (const [lx, lz] of [[-1.55, -0.8], [1.45, -0.8], [-1.55, 0.8], [1.45, 0.8]]) { const [px, pz] = P(lx, lz); if (!wreck) B.geo('tire', wheelGeo(wr, 0.26), px, y + wr, pz, yaw); }
  const k = wreck ? -0.25 : 0, mat = wreck ? 'metalDark' : col;
  const [hx, hz] = P(0, 0); B.geo(mat, rb(4.9, 0.55, 1.8, 0.08), hx, y + 0.78 + k, hz, yaw);
  const [cx, cz] = P(0.65, 0); B.geo(mat, rb(1.7, 0.75, 1.72, 0.18), cx, y + 1.4 + k, cz, yaw);
  const [wx, wz] = P(1.45, 0); B.geo('glass', rb(0.05, 0.55, 1.5, 0.02), wx, y + 1.45 + k, wz, yaw, 0, 0, -0.5);
  for (const q of [-1, 1]) { const [sx, sz] = P(0.6, q * 0.86); B.box('glass', sx, y + 1.45 + k, sz, 1.3, 0.45, 0.03, yaw, { collide: false }); }
  // bed walls
  for (const q of [-1, 1]) { const [sx, sz] = P(-1.35, q * 0.87); B.box(mat, sx, y + 1.25 + k, sz, 2.1, 0.4, 0.06, yaw, { collide: false }); }
  const [tx, tz] = P(-2.42, 0); B.box(mat, tx, y + 1.25 + k, tz, 0.06, 0.4, 1.8, yaw, { collide: false });
  B.physics.add(hx, y + 0.9, hz, 2.5, 0.9, 0.95, yaw, { mat: 'metal', walk: false });
}

// ---------------------------------------------------------------- the helicopter (a Group: rotors spin)
// painted skin for the helicopter: matte olive with panel seams, rivet rows, exhaust soot and worn edges
let heliSkinTex = null;
function heliSkin() {
  if (heliSkinTex) return heliSkinTex;
  const W = 1024, H = 512, c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d');
  x.fillStyle = '#4f5340'; x.fillRect(0, 0, W, H);
  for (let i = 0; i < 2600; i++) { const a = Math.random(); x.fillStyle = `rgba(${a < 0.5 ? '30,32,22' : '120,124,96'},${0.03 + Math.random() * 0.05})`; const r = 4 + Math.random() * 30; x.beginPath(); x.arc(Math.random() * W, Math.random() * H, r, 0, 7); x.fill(); }
  x.strokeStyle = 'rgba(20,22,15,.55)'; x.lineWidth = 1.6;
  for (const u of [0.08, 0.2, 0.33, 0.47, 0.6, 0.73, 0.86]) { x.beginPath(); x.moveTo(u * W, 0); x.lineTo(u * W, H); x.stroke(); }
  for (const v of [0.18, 0.42, 0.62, 0.84]) { x.beginPath(); x.moveTo(0, v * H); x.lineTo(W, v * H); x.stroke(); }
  x.fillStyle = 'rgba(18,20,14,.6)'; for (const u of [0.08, 0.2, 0.33, 0.47, 0.6, 0.73, 0.86]) for (let y = 4; y < H; y += 9) { x.beginPath(); x.arc(u * W + 5, y, 1.1, 0, 7); x.fill(); }
  // access hatches
  x.strokeStyle = 'rgba(15,16,11,.7)'; x.lineWidth = 2; for (let k = 0; k < 9; k++) { const w = 40 + Math.random() * 60, h = 24 + Math.random() * 40; x.strokeRect(Math.random() * (W - w), Math.random() * (H - h), w, h); }
  // worn paint along the edges, soot near the top
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(0.45, 'rgba(0,0,0,0)'); g.addColorStop(0.5, 'rgba(10,10,8,.22)'); g.addColorStop(0.56, 'rgba(0,0,0,0)'); x.fillStyle = g; x.fillRect(0, 0, W, H);
  heliSkinTex = new THREE.CanvasTexture(c); heliSkinTex.colorSpace = THREE.SRGBColorSpace; heliSkinTex.anisotropy = 8; heliSkinTex.wrapS = heliSkinTex.wrapT = THREE.RepeatWrapping;
  return heliSkinTex;
}
export function helicopter() {
  const g = new THREE.Group(), M = (c, m = 0.3, r = 0.55) => new THREE.MeshStandardMaterial({ color: c, metalness: m, roughness: r });
  const body = new THREE.MeshStandardMaterial({ color: 0xffffff, map: heliSkin(), metalness: 0.25, roughness: 0.62 });
  const dark = M(0x1d1e1c, 0.5, 0.5), metal = M(0x5a5d58, 0.8, 0.35), rubber = M(0x151515, 0, 0.9);
  const glass = new THREE.MeshStandardMaterial({ color: 0x1b2a33, metalness: 0.95, roughness: 0.04, transparent: true, opacity: 0.62, envMapIntensity: 1.6 });
  const add = (geo, mat, x, y, z, rx = 0, ry = 0, rz = 0) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); g.add(m); return m; };
  // fuselage: a smooth lathe profile, squashed into a body (flatter belly, taller cabin)
  const prof = [[0, -6.4], [0.3, -6.25], [0.8, -5.75], [1.15, -4.8], [1.33, -3.4], [1.42, -1.6], [1.44, 0], [1.42, 1.3], [1.3, 2.3], [1.08, 3.0], [0.75, 3.42], [0.35, 3.62], [0, 3.66]].map(([r, y]) => new THREE.Vector2(r, y));
  const fg = new THREE.LatheGeometry(prof, 48); fg.rotateX(Math.PI / 2); fg.scale(1.0, 1.1, 1);
  { const p = fg.attributes.position; for (let i = 0; i < p.count; i++) { const y = p.getY(i); if (y < -0.2) p.setY(i, y * 0.82); } fg.computeVertexNormals(); }   // flat floor
  const fus = add(fg, body, 0, 1.9, 0);
  // tail boom (tapered) with a dorsal spine, fin, stabiliser, tail rotor gearbox
  add(new THREE.CylinderGeometry(0.24, 0.5, 7.5, 20), body, 0, 2.55, -9.4, Math.PI / 2);
  add(rb(0.22, 0.3, 6.5, 0.1), body, 0, 2.95, -8.8, -0.04);
  const fin = add(rb(0.14, 2.3, 1.35, 0.06), body, 0, 3.6, -13.0, -0.35);
  add(rb(3.4, 0.09, 0.75, 0.04), body, 0, 2.5, -12.2);
  for (const k of [-1, 1]) add(rb(0.06, 0.45, 0.6, 0.02), body, k * 1.7, 2.6, -12.2);
  add(new THREE.CylinderGeometry(0.16, 0.2, 0.45, 12), metal, 0.12, 3.9, -13.4, 0, 0, Math.PI / 2);
  // cockpit glass: windscreen + chin windows + side windows, with frames
  const cg = add(new THREE.SphereGeometry(1.25, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2), glass, 0, 2.25, 2.4, Math.PI / 2 - 0.3); cg.scale.set(1.05, 0.85, 1.4);
  for (const k of [-1, 1]) { add(new THREE.CircleGeometry(0.32, 16), glass, k * 0.45, 1.05, 3.05, -0.9, k * 0.25); add(rb(0.04, 0.75, 1.0, 0.02), glass, k * 1.39, 2.35, 1.55, 0, 0, k * 0.08); add(rb(0.04, 0.45, 0.55, 0.02), glass, k * 1.43, 2.35, -1.55); }
  add(rb(0.07, 0.07, 1.6, 0.02), dark, 0, 2.95, 2.55, -0.65);
  // engine cowling with intakes and exhausts, main rotor mast fairing
  add(rb(1.55, 0.8, 4.3, 0.32), body, 0, 3.55, -0.9);
  for (const k of [-1, 1]) {
    add(new THREE.CylinderGeometry(0.26, 0.26, 0.12, 16), dark, k * 0.55, 3.6, 1.28, Math.PI / 2);
    const ex = add(new THREE.CylinderGeometry(0.22, 0.27, 0.7, 14, 1, true), dark, k * 0.88, 3.62, -2.5, 0, 0, Math.PI / 2 - k * 0.4); ex.material = M(0x111111, 0.6, 0.6);
  }
  add(new THREE.CylinderGeometry(0.36, 0.5, 0.45, 16), body, 0, 4.05, -0.5);
  // cabin doors (slide open) with windows, door frames, grab rails, external steps
  const doors = []; for (const k of [-1, 1]) {
    const d = new THREE.Group(); d.position.set(k * 1.45, 1.9, 0.2); g.add(d); doors.push(d);
    const pnl = new THREE.Mesh(rb(0.06, 1.65, 1.95, 0.03), body); d.add(pnl); const w = new THREE.Mesh(rb(0.03, 0.5, 0.75, 0.02), glass); w.position.set(k * 0.035, 0.35, 0); d.add(w);
    add(rb(0.05, 0.05, 2.1, 0.02), metal, k * 1.47, 2.85, 0.2); add(rb(0.04, 0.04, 1.2, 0.015), metal, k * 1.5, 2.3, -1.35);
  }
  // stub wings with external tanks (sideways, above the doors)
  for (const k of [-1, 1]) {
    add(rb(1.4, 0.1, 0.7, 0.04), body, k * 2.05, 2.9, -1.4, 0, 0, k * -0.12);
    const tank = add(new THREE.CapsuleGeometry(0.26, 1.6, 6, 14), body, k * 2.45, 2.45, -1.4, Math.PI / 2); tank.scale.set(1, 1, 1);
    add(rb(0.06, 0.35, 0.18, 0.02), dark, k * 2.45, 2.75, -1.4);
  }
  // nose sensor turret, landing light, pitot tubes, wire cutters, antennas
  add(new THREE.SphereGeometry(0.24, 18, 12), dark, 0, 0.95, 3.25);
  add(new THREE.CylinderGeometry(0.11, 0.11, 0.08, 14), glass, 0, 0.95, 3.48, Math.PI / 2);
  const ll = add(new THREE.CircleGeometry(0.1, 14), new THREE.MeshBasicMaterial({ color: 0xfff2d0 }), 0.35, 0.86, 2.6, Math.PI / 2 + 0.3);
  for (const k of [-1, 1]) add(new THREE.CylinderGeometry(0.012, 0.012, 0.6, 6), metal, k * 0.6, 2.2, 3.5, Math.PI / 2 - 0.2);
  add(rb(0.04, 0.6, 0.12, 0.01), metal, 0, 3.15, 2.45, 0.5); add(rb(0.04, 0.5, 0.1, 0.01), metal, 0, 0.6, 2.5, -0.4);
  for (const [z, h] of [[-3.2, 0.5], [-5.2, 0.35]]) add(new THREE.CylinderGeometry(0.015, 0.02, h, 6), metal, 0, 3.4 + h / 2 + 0.2, z);
  add(rb(0.05, 0.25, 0.4, 0.02), metal, 0, 0.45, -1.8);
  // skids on struts, with steps
  for (const k of [-1, 1]) {
    const sk = add(new THREE.CapsuleGeometry(0.065, 6.0, 4, 10), metal, k * 1.35, 0.07, 0.4, Math.PI / 2);
    add(new THREE.TorusGeometry(0.3, 0.065, 8, 12, Math.PI / 2), metal, k * 1.35, 0.37, 3.4, 0, Math.PI / 2, Math.PI);
    for (const zz of [-1.2, 1.8]) add(new THREE.CylinderGeometry(0.055, 0.055, 1.3, 8), metal, k * 1.2, 0.6, zz, 0, 0, k * 0.3);
    add(rb(0.35, 0.04, 0.5, 0.01), dark, k * 1.35, 0.45, 0.6);
  }
  // main rotor (4 tapered blades with tips) + tail rotor
  const rotor = new THREE.Group(); rotor.position.set(0, 4.35, -0.5); g.add(rotor);
  const hub = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.38, 0.38, 16), dark); rotor.add(hub);
  const cap = new THREE.Mesh(new THREE.SphereGeometry(0.22, 12, 8, 0, Math.PI * 2, 0, Math.PI / 2), metal); cap.position.y = 0.18; rotor.add(cap);
  const bladeG = new THREE.BoxGeometry(0.52, 0.05, 7.8); { const p = bladeG.attributes.position; for (let i = 0; i < p.count; i++) { const z = p.getZ(i); if (z > 3.4) p.setX(i, p.getX(i) * 0.55); } bladeG.computeVertexNormals(); }
  for (let i = 0; i < 4; i++) {
    const arm = new THREE.Group(); arm.rotation.y = i * Math.PI / 2; rotor.add(arm);
    const b = new THREE.Mesh(bladeG, dark); b.position.z = 4.0; b.rotation.z = 0.06; arm.add(b);
    const tip = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.052, 0.35), M(0xc9c24a, 0.2, 0.6)); tip.position.z = 7.75; arm.add(tip);
    const grip = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 0.6, 8), metal); grip.rotation.x = Math.PI / 2; grip.position.z = 0.4; arm.add(grip);
  }
  const blur = new THREE.Mesh(new THREE.CircleGeometry(8, 48), new THREE.MeshBasicMaterial({ color: 0x222222, transparent: true, opacity: 0, depthWrite: false })); blur.rotation.x = -Math.PI / 2; rotor.add(blur);
  const trotor = new THREE.Group(); trotor.position.set(0.32, 3.9, -13.4); g.add(trotor);
  for (let i = 0; i < 4; i++) { const b = new THREE.Mesh(rb(0.06, 1.5, 0.2, 0.02), dark); b.position.y = 0.75; const arm = new THREE.Group(); arm.rotation.x = i * Math.PI / 2; arm.add(b); trotor.add(arm); }
  // nav lights + anti-collision
  const red = add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0xff2020 }), -2.75, 2.85, -1.4);
  add(new THREE.SphereGeometry(0.07, 8, 6), new THREE.MeshBasicMaterial({ color: 0x20ff40 }), 2.75, 2.85, -1.4);
  add(new THREE.SphereGeometry(0.06, 8, 6), new THREE.MeshBasicMaterial({ color: 0xffffff }), 0, 3.3, -13.75);
  g.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
  blur.castShadow = false; ll.castShadow = false; red.castShadow = false;
  g.userData = { rotor, trotor, blur, spin: 0, fus, glass: cg, doors, body, dark };
  return g;
}
export function spinHeli(h, dt, rpm) {
  const U = h.userData; U.spin = rpm;
  U.rotor.rotation.y += dt * rpm * 0.6; U.trotor.rotation.x += dt * rpm * 2.6;
  U.blur.material.opacity = Math.min(0.35, rpm * 0.012);
}
