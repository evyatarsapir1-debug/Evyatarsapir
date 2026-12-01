// Real interiors built inside the building's footprint (no teleport, no loading screen):
// door openings, inner walls, floors/ceilings, furniture, stairs to an upper floor, mall mezzanine,
// and a drivable multi-storey parking garage. Each spec yields colliders + walkable surfaces + render data.
import { makeBox, makeSurface } from '../physics/collision.js';
import { CURB_H, faceVector } from './layout.js';

const T = 0.3; // wall thickness
const CAFE = ['בולנז׳רי', 'פטיסרי', 'ביסטרו', 'קפה', 'גלידת', 'מאפיית', 'פיצה', 'בורגר', 'סושי', 'פלאפל', 'מסעדת', 'יין'];
const CLOTHES = ['בוטיק', 'חנות בגדים', 'אופנת', 'בגדי', 'נעלי', 'תכשיטי', 'משקפי', 'מספרת'];

// local frame of a building relative to its door face:
//  a = lateral coordinate (-L/2..L/2), b = depth from the inner face of the front wall (0..D)
function frame(b) {
  const [fx, fz] = faceVector(b.face);
  const alongX = fz !== 0;                  // door on n/s face -> lateral axis is x
  const L = (alongX ? b.w : b.d) - 2 * T;   // inner lateral size
  const D = (alongX ? b.d : b.w) - 2 * T;   // inner depth
  const half = (alongX ? b.d : b.w) / 2;
  const ox = b.x + fx * (half - T), oz = b.z + fz * (half - T); // inner front wall center
  const rx = -fz, rz = fx;                  // lateral direction
  const pt = (a, d) => [ox + rx * a - fx * d, oz + rz * a - fz * d];
  // world-space axis-aligned rect from local ranges
  const rect = (a0, a1, d0, d1) => {
    const p = pt(a0, d0), q = pt(a1, d1);
    return [Math.min(p[0], q[0]), Math.min(p[1], q[1]), Math.max(p[0], q[0]), Math.max(p[1], q[1])];
  };
  return { fx, fz, alongX, L, D, pt, rect, lateralAxis: alongX ? 'x' : 'z', depthAxis: alongX ? 'z' : 'x' };
}

function boxFromRect(r, y0, y1, color, mat = 'prop') {
  return { x: (r[0] + r[2]) / 2, z: (r[1] + r[3]) / 2, w: r[2] - r[0], d: r[3] - r[1], y: y0, h: y1 - y0, color, mat };
}
function colFromRect(r, y0, y1, tag) {
  return makeBox((r[0] + r[2]) / 2, (r[1] + r[3]) / 2, (r[2] - r[0]) / 2, (r[3] - r[1]) / 2, 0, y0, y1, tag);
}

// --------------------------------------------------------------------------- furniture library
// Each piece is a list of boxes in its own frame: u = across (width), v = towards its front, y = up.
// Box: [u0, u1, v0, v1, y0, y1, color, material?]
const WOOD = 0x7a5233, DARKWOOD = 0x4e3423, WHITE = 0xf2f0ec, STEEL = 0xc9ced3;
const shade = (c, k = 0.85) => { const r = ((c >> 16) & 255) * k, g = ((c >> 8) & 255) * k, b = (c & 255) * k; return (r << 16) | (g << 8) | b; };
export const PIECES = {
  sofa: (c = 0x4a6fa5) => [[-1, 1, -0.45, 0.45, 0, 0.42, c], [-1, 1, -0.45, -0.22, 0.42, 0.86, c], [-1, -0.82, -0.45, 0.45, 0.42, 0.62, c], [0.82, 1, -0.45, 0.45, 0.42, 0.62, c],
    [-0.8, -0.02, -0.22, 0.42, 0.42, 0.52, shade(c, 1.12)], [0.02, 0.8, -0.22, 0.42, 0.42, 0.52, shade(c, 1.12)]],
  armchair: (c = 0x8a5a44) => [[-0.45, 0.45, -0.42, 0.42, 0, 0.42, c], [-0.45, 0.45, -0.42, -0.22, 0.42, 0.85, c], [-0.45, -0.32, -0.42, 0.42, 0.42, 0.6, c], [0.32, 0.45, -0.42, 0.42, 0.42, 0.6, c]],
  bed: (c = 0x5d8aa8) => [[-0.8, 0.8, -1.05, 1.05, 0, 0.3, DARKWOOD], [-0.78, 0.78, -1.0, 1.02, 0.3, 0.52, 0xf7f7f7], [-0.81, 0.81, -0.25, 1.05, 0.5, 0.57, c],
    [-0.8, 0.8, -1.12, -1.02, 0, 1.05, DARKWOOD], [-0.62, -0.06, -0.96, -0.6, 0.52, 0.65, 0xffffff], [0.06, 0.62, -0.96, -0.6, 0.52, 0.65, 0xffffff]],
  nightstand: () => [[-0.25, 0.25, -0.22, 0.22, 0, 0.5, WOOD], [-0.1, 0.1, -0.1, 0.1, 0.5, 0.75, 0xfff3d6, 'lamp']],
  tv: () => [[-0.85, 0.85, -0.22, 0.22, 0, 0.48, 0x3a3a3a], [-0.08, 0.08, -0.06, 0.0, 0.48, 0.58, 0x222222], [-0.7, 0.7, -0.05, 0.0, 0.58, 1.38, 0x0b0e13], [-0.66, 0.66, 0.0, 0.01, 0.62, 1.34, 0x1d3b5a, 'screen']],
  kitchen: (len = 2.6) => {
    const h = len / 2, out = [[-h, h - 0.8, -0.31, 0.31, 0, 0.88, WHITE], [-h, h - 0.8, -0.32, 0.32, 0.88, 0.92, 0x3b3b3b],
      [-h + 0.4, -h + 1.0, -0.2, 0.2, 0.92, 0.94, 0x111111], [h - 0.78, h, -0.34, 0.34, 0, 1.85, 0xdfe3e6], [-h, h - 0.8, -0.31, -0.02, 1.5, 2.15, WHITE],
      [-h + 1.3, -h + 1.8, -0.15, 0.15, 0.92, 0.95, STEEL]];
    return out;
  },
  table: () => [[-0.7, 0.7, -0.42, 0.42, 0.72, 0.77, WOOD], ...[[-0.65, -0.58], [0.58, 0.65]].flatMap(([u0, u1]) => [[u0, u1, -0.38, -0.31, 0, 0.72, DARKWOOD], [u0, u1, 0.31, 0.38, 0, 0.72, DARKWOOD]]),
    [-0.22, 0.22, -0.95, -0.55, 0, 0.45, 0x2f2f2f], [-0.22, 0.22, -0.98, -0.92, 0.45, 0.9, 0x2f2f2f], [-0.22, 0.22, 0.55, 0.95, 0, 0.45, 0x2f2f2f], [-0.22, 0.22, 0.92, 0.98, 0.45, 0.9, 0x2f2f2f]],
  coffee: () => [[-0.55, 0.55, -0.3, 0.3, 0.38, 0.43, WOOD], [-0.5, 0.5, -0.25, 0.25, 0, 0.38, DARKWOOD]],
  wardrobe: (c = 0x8b6b4a) => [[-0.6, 0.6, -0.3, 0.3, 0, 2.05, c], [-0.01, 0.01, 0.3, 0.31, 0.1, 1.95, 0x2a2a2a], [-0.12, -0.08, 0.31, 0.34, 0.9, 1.2, STEEL], [0.08, 0.12, 0.31, 0.34, 0.9, 1.2, STEEL]],
  lamp: () => [[-0.16, 0.16, -0.16, 0.16, 0, 0.04, 0x333333], [-0.025, 0.025, -0.025, 0.025, 0, 1.45, 0x333333], [-0.2, 0.2, -0.2, 0.2, 1.4, 1.72, 0xfff3d6, 'lamp']],
  desk: () => [[-0.7, 0.7, -0.35, 0.35, 0.72, 0.76, 0xe8e4dc], [-0.68, -0.62, -0.3, 0.3, 0, 0.72, 0x555555], [0.62, 0.68, -0.3, 0.3, 0, 0.72, 0x555555],
    [-0.3, 0.3, -0.3, -0.25, 0.8, 1.15, 0x111418], [-0.27, 0.27, -0.25, -0.24, 0.83, 1.12, 0x2a5a8a, 'screen'], [-0.25, 0.25, 0.45, 0.9, 0, 0.48, 0x333333], [-0.25, 0.25, 0.85, 0.9, 0.48, 0.95, 0x333333]],
  chair: (c = 0x2f2f2f) => [[-0.22, 0.22, -0.22, 0.22, 0, 0.45, c], [-0.22, 0.22, -0.26, -0.2, 0.45, 0.92, c]],
  bench: (c = 0x6b4a2f) => [[-0.95, 0.95, -0.25, 0.25, 0.38, 0.45, c], [-0.95, 0.95, -0.27, -0.21, 0.45, 0.85, c], [-0.9, -0.82, -0.2, 0.2, 0, 0.38, 0x333333], [0.82, 0.9, -0.2, 0.2, 0, 0.38, 0x333333]],
  seatrow: (c = 0x2e5d8a) => [[-1.5, 1.5, -0.25, 0.25, 0.38, 0.45, c], [-1.5, 1.5, -0.28, -0.22, 0.45, 0.9, c], [-1.45, 1.45, -0.05, 0.05, 0, 0.38, 0x9aa0a6],
    ...[-1.5, -0.9, -0.3, 0.3, 0.9, 1.5].map((u) => [u - 0.03, u + 0.03, -0.25, 0.2, 0.45, 0.62, 0x9aa0a6])],
  plant: () => [[-0.2, 0.2, -0.2, 0.2, 0, 0.4, 0xb5653d], [-0.35, 0.35, -0.35, 0.35, 0.4, 1.2, 0x3f7a32]],
  rug: (c = 0x9b3d3d) => [[-1.1, 1.1, -0.75, 0.75, 0, 0.012, c]],
  bookcase: () => [[-0.5, 0.5, -0.18, 0.18, 0, 1.9, WOOD], ...[0.35, 0.8, 1.25].map((y, i) => [-0.45, 0.45, -0.12, 0.17, y, y + 0.3, [0xa33b3b, 0x2e6da4, 0x3f8f4f][i]])],
  mailboxes: () => [[-1.0, 1.0, -0.15, 0.15, 0.9, 1.8, 0x8c939a], ...[0, 1, 2, 3].map((i) => [-0.95 + i * 0.5, -0.55 + i * 0.5, 0.15, 0.16, 1.35, 1.7, 0x5b6168])],
  desk_reception: () => [[-1.3, 1.3, -0.4, 0.4, 0, 1.05, 0x6b5a4a], [-1.35, 1.35, -0.45, 0.45, 1.05, 1.1, 0xd8d2c8]],
};
// Where a person sits / lies on each piece: [u, v, seatHeight, kind, faceOffset(rad, relative to the piece's front)]
export const SEATS = {
  sofa: [[-0.5, -0.05, 0.42, 'sit', 0], [0.5, -0.05, 0.42, 'sit', 0]],
  armchair: [[0, -0.05, 0.42, 'sit', 0]],
  bed: [[0, 0.95, 0.52, 'sleep', 0]],
  chair: [[0, -0.02, 0.45, 'sit', 0]],
  table: [[0, -0.8, 0.45, 'sit', 0], [0, 0.8, 0.45, 'sit', Math.PI]],
  desk: [[0, 0.72, 0.48, 'sit', Math.PI]],
  bench: [[-0.45, -0.02, 0.45, 'sit', 0], [0.45, -0.02, 0.45, 'sit', 0]],
  seatrow: [[-1.2, -0.02, 0.45, 'sit', 0], [-0.6, -0.02, 0.45, 'sit', 0], [0, -0.02, 0.45, 'sit', 0], [0.6, -0.02, 0.45, 'sit', 0], [1.2, -0.02, 0.45, 'sit', 0]],
};
export const SEAT_LABEL = { sofa: 'ספה', armchair: 'כורסה', bed: 'מיטה', chair: 'כיסא', table: 'כיסא', desk: 'כיסא', bench: 'ספסל', seatrow: 'כיסא המתנה' };
const DIR_VEC = (F, dir) => dir === '-d' ? [F.fx, F.fz] : dir === '+a' ? [-F.fz, F.fx] : dir === '-a' ? [F.fz, -F.fx] : [-F.fx, -F.fz];

function mapUV(u0, u1, v0, v1, dir) {
  switch (dir) {
    case '-d': return [-u1, -u0, -v1, -v0];
    case '+a': return [v0, v1, -u1, -u0];
    case '-a': return [-v1, -v0, u0, u1];
    default: return [u0, u1, v0, v1];
  }
}
// place a furniture piece at local (a, d), floor height y, facing dir ('+d' | '-d' | '+a' | '-a')
function piece(F, spec, kind, a, d, y, dir = '+d', arg, solid = true) {
  let ma0 = Infinity, ma1 = -Infinity, md0 = Infinity, md1 = -Infinity, my = 0;
  for (const [u0, u1, v0, v1, ya, yb, col, mat] of PIECES[kind](arg)) {
    const [A0, A1, D0, D1] = mapUV(u0, u1, v0, v1, dir);
    spec.boxes.push(boxFromRect(F.rect(a + A0, a + A1, d + D0, d + D1), y + ya, y + yb, col, mat || 'prop'));
    ma0 = Math.min(ma0, A0); ma1 = Math.max(ma1, A1); md0 = Math.min(md0, D0); md1 = Math.max(md1, D1); my = Math.max(my, yb);
  }
  if (solid && kind !== 'rug') spec.colliders.push(colFromRect(F.rect(a + ma0 + 0.03, a + ma1 - 0.03, d + md0 + 0.03, d + md1 - 0.03), y - 0.1, y + my, 'furniture'));
  if (SEATS[kind]) {
    const [vx, vz] = DIR_VEC(F, dir);
    const yaw = Math.atan2(vx, vz);
    for (const [u, v, h, k, off] of SEATS[kind]) {
      const [A0, , D0] = mapUV(u, u, v, v, dir);
      const [x, z] = F.pt(a + A0, d + D0);
      (spec.seats ||= []).push({ x, z, y, seatH: h, yaw: yaw + off, kind: k, label: SEAT_LABEL[kind] });
    }
  }
}

// Outer walls as colliders, with a door opening on the front face
function shellColliders(b, top, door, out) {
  const x0 = b.x - b.w / 2, x1 = b.x + b.w / 2, z0 = b.z - b.d / 2, z1 = b.z + b.d / 2;
  const walls = {
    n: [x0, z0, x1, z0 + T], s: [x0, z1 - T, x1, z1], w: [x0, z0, x0 + T, z1], e: [x1 - T, z0, x1, z1],
  };
  for (const [f, r] of Object.entries(walls)) {
    if (f !== b.face) { out.push(colFromRect(r, 0, top)); continue; }
    const horiz = f === 'n' || f === 's';
    const c = horiz ? b.x : b.z, hw = door.w / 2;
    const lo = horiz ? r[0] : r[1], hi = horiz ? r[2] : r[3];
    const pieceA = horiz ? [lo, r[1], c - hw, r[3]] : [r[0], lo, r[2], c - hw];
    const pieceB = horiz ? [c + hw, r[1], hi, r[3]] : [r[0], c + hw, r[2], hi];
    out.push(colFromRect(pieceA, 0, top), colFromRect(pieceB, 0, top));
    out.push(colFromRect(r, CURB_H + door.h, top, 'lintel'));
  }
}

const DOORS = { workshop: [6.0, 4.2], bank: [2.6, 3.0], shop: [1.8, 2.6], house: [1.2, 2.2], hall: [3.0, 3.2], mall: [4, 3.4], apartment: [2.2, 2.7], tower: [2.2, 2.7], terminal: [8, 3.4], hangar: [46, 16], ctower: [1.8, 2.6], villa: [2.0, 2.5], library: [2.4, 2.8] };
export function doorFor(b) { const d = DOORS[b.interior]; return d ? { face: b.face, w: d[0], h: d[1] } : null; }

// The player's villa: an open, bright two-storey home. Ground floor: living room, dining, kitchen with island.
// Upstairs: master bedroom with a walk-in wardrobe (change clothes here), guest room, study and a lounge.
function villaSpec(b, F, spec, piece, lamp, furn, C, y0) {
  const L = F.L, D = F.D, hl = L / 2;
  const H1 = b.h / 2, y1 = y0 + H1, top = y0 + b.h;
  spec.door = { face: b.face, w: 2.0, h: 2.5 };
  shellColliders(b, top, spec.door, C);
  const dcol = colFromRect(F.rect(-1.0, 1.0, -0.25, -0.05), y0, y0 + 2.45, 'door');
  C.push(dcol);
  spec.doors = [{ hinge: F.pt(-1.0, -0.15), dir: [-F.fz, F.fx], w: 2.0, y: y0, color: 0x3b2a1e, front: true, col: dcol }];
  C.push(makeBox(b.x, b.z, b.w / 2 + 0.3, b.d / 2 + 0.3, 0, top, top + 0.4, 'roof'));
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1, wall: 0xf7f4ee, floor: 0xd9d2c5, ceil: 0xffffff, door: spec.door, b });
  // living room (left)
  piece(F, spec, 'rug', -7, 6.2, y0, '+d', 0xb9a58a, false);
  piece(F, spec, 'sofa', -7, 4.0, y0, '+d', 0xe9e4da);
  piece(F, spec, 'sofa', -10.2, 6.4, y0, '+a', 0xe9e4da);
  piece(F, spec, 'armchair', -3.8, 6.4, y0, '-a', 0x2f4f6f);
  piece(F, spec, 'coffee', -7, 6.0, y0, '+d');
  piece(F, spec, 'tv', -7, 8.6, y0, '-d');
  piece(F, spec, 'plant', -hl + 0.45, 0.45, y0); piece(F, spec, 'plant', -1.6, 0.45, y0); piece(F, spec, 'plant', 1.6, 0.45, y0);
  piece(F, spec, 'bookcase', -3.0, D - 0.25, y0, '-d'); piece(F, spec, 'bookcase', -4.05, D - 0.25, y0, '-d');
  // dining (right, middle) + kitchen along the back wall with an island
  piece(F, spec, 'table', 4.3, 5.4, y0, '+d'); piece(F, spec, 'table', 5.75, 5.4, y0, '+d');
  piece(F, spec, 'kitchen', 7.0, D - 0.35, y0, '-d', 4.6);
  furn(4.8, 9.2, D - 3.0, D - 2.2, y0, y0 + 0.92, 0xeeeae2);
  furn(4.75, 9.25, D - 3.05, D - 2.15, y0 + 0.92, y0 + 0.97, 0x2b2b2b, false);
  piece(F, spec, 'plant', hl - 0.45, 0.45, y0);
  for (const a of [-7, 0, 6]) for (const d of [3, 9]) lamp(a, d, y1 - 0.03);
  // stairs at the back left (like the house), rising along the lateral axis
  const run = Math.min(L - 3.2, H1 / 0.6);
  const sa0 = -hl + 0.1, sa1 = sa0 + run, sd0 = D - 1.35, sd1 = D;
  const sr = F.rect(sa0, sa1, sd0, sd1);
  const p0 = F.pt(sa0, 0), p1 = F.pt(sa1, 0);
  const axis = F.lateralAxis;
  const startMin = axis === 'x' ? p0[0] < p1[0] : p0[1] < p1[1];
  spec.surfaces.push(makeSurface(sr[0], sr[1], sr[2], sr[3], startMin ? y0 : y1, startMin ? y1 : y0, axis));
  spec.stairs.push({ rect: sr, y0, y1, axis, startMin, color: 0xcfc6b6 });
  const upper = [F.rect(-hl, hl, 0, sd0), F.rect(sa1, hl, sd0, D)];
  spec.rooms[spec.rooms.length - 1].ceilRects = upper;   // no ceiling over the stairwell
  for (const r of upper) {
    spec.surfaces.push(makeSurface(r[0], r[1], r[2], r[3], y1));
    spec.slabs.push({ rect: r, y: y1, color: 0xcbb79c, under: 0xffffff });
    C.push(colFromRect(r, y1 - 0.25, y1 - 0.02, 'slab'));
  }
  furn(sa0, sa1, sd0 - 0.08, sd0, y1, y1 + 0.95, 0xdedede, true);
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0: y1, y1: top, wall: 0xf3f0ea, floor: null, ceil: 0xffffff, door: null, b });
  // master bedroom (left front) + walk-in wardrobe
  piece(F, spec, 'rug', -7.5, 2.6, y1, '+d', 0x8c7a6b, false);
  piece(F, spec, 'bed', -7.5, 1.3, y1, '+d', 0xf0ebe3);
  piece(F, spec, 'nightstand', -8.85, 0.35, y1, '+d'); piece(F, spec, 'nightstand', -6.15, 0.35, y1, '+d');
  piece(F, spec, 'wardrobe', -hl + 0.4, 4.2, y1, '+a', 0xe8e1d4); piece(F, spec, 'wardrobe', -hl + 0.4, 5.45, y1, '+a', 0xe8e1d4); piece(F, spec, 'wardrobe', -hl + 0.4, 6.7, y1, '+a', 0xe8e1d4);
  spec.wardrobe = { pt: F.pt(-hl + 1.5, 5.45), y: y1 };
  // a second wardrobe downstairs, right by the front door (no need to go up to change clothes)
  piece(F, spec, 'wardrobe', 3.4, 0.35, y0, '+d', 0xe8e1d4);
  spec.wardrobes = [spec.wardrobe, { pt: F.pt(3.4, 1.3), y: y0 }];
  // study (middle front) + guest bedroom (right front) + upstairs lounge (back right)
  piece(F, spec, 'desk', -1.5, 0.45, y1, '+d'); piece(F, spec, 'chair', -1.5, 1.2, y1, '-d'); piece(F, spec, 'bookcase', 0.2, 0.25, y1, '+d');
  piece(F, spec, 'bed', 8.5, 1.3, y1, '+d', 0x7fa6c4); piece(F, spec, 'nightstand', 7.15, 0.35, y1, '+d'); piece(F, spec, 'wardrobe', hl - 0.4, 3.6, y1, '-a');
  piece(F, spec, 'sofa', 6.0, D - 4.6, y1, '-d', 0x5a6e7f); piece(F, spec, 'tv', 6.0, D - 7.6, y1, '+d'); piece(F, spec, 'coffee', 6.0, D - 5.8, y1, '+d');
  piece(F, spec, 'plant', hl - 0.45, D - 0.45, y1); piece(F, spec, 'lamp', -hl + 0.4, 0.4, y1);
  for (const a of [-7, 0, 6]) for (const d of [3, 9]) lamp(a, d, top - 0.03);
}

// A real clothes store: racks of hanging clothes, a shoe wall, hat stands, mannequins, a table of folded
// shirts and fitting rooms. All boxes in the shop's local frame (a = across, d = depth from the door).
const GARMENT = [0xc0392b, 0x2e86c1, 0xf2f2f2, 0x1d1d1f, 0x27ae60, 0xf1c40f, 0x8e44ad, 0xe67e22, 0x34495e, 0xd35480, 0x95a5a6, 0x6e4b3a, 0x1f2d4d, 0xc8b48a];
function clothesStore(F, spec, C, y0, L, D, hl, cw, furn) {
  const box = (a0, a1, d0, d1, ya, yb, color, mat = 'prop') => spec.boxes.push(boxFromRect(F.rect(a0, a1, d0, d1), y0 + ya, y0 + yb, color, mat));
  const solid = (a0, a1, d0, d1, h) => C.push(colFromRect(F.rect(a0, a1, d0, d1), y0, y0 + h));
  let k = 0;
  const dEnd = D - 1.8;                                         // racks stop before the fitting rooms
  // ---- shoe wall (left wall): four shelves of shoe pairs
  for (const sh of [0.25, 0.7, 1.15, 1.6]) box(-hl, -hl + 0.38, 1.0, dEnd, sh, sh + 0.03, 0xe8e2d6);
  box(-hl, -hl + 0.04, 1.0, dEnd, 0, 2.0, 0xd8cfc0);
  for (const sh of [0.25, 0.7, 1.15, 1.6]) for (let d = 1.25; d < dEnd - 0.2; d += 0.42) {
    const c = GARMENT[(k++ * 5) % GARMENT.length], boot = k % 5 === 0;
    for (const off of [-0.06, 0.06]) {
      box(-hl + 0.05, -hl + 0.33, d + off - 0.045, d + off + 0.045, sh + 0.03, sh + (boot ? 0.2 : 0.11), c);
      box(-hl + 0.05, -hl + 0.34, d + off - 0.047, d + off + 0.047, sh + 0.03, sh + 0.05, boot ? 0x2a1d14 : 0xf4f4f4);
    }
  }
  solid(-hl, -hl + 0.4, 1.0, dEnd, 2.0);
  // ---- clothes racks (rails with hangers), left half of the room so the walk to the counter stays clear
  for (let a = -hl + 1.5; a < -0.9; a += 1.45) {
    const d0 = 1.4, d1 = dEnd - 0.3;
    for (const d of [d0, d1]) box(a - 0.02, a + 0.02, d - 0.02, d + 0.02, 0, 1.6, 0xb8bec4, 'metal');
    box(a - 0.25, a + 0.25, d0 - 0.15, d0 + 0.15, 0, 0.03, 0x8a9096, 'metal'); box(a - 0.25, a + 0.25, d1 - 0.15, d1 + 0.15, 0, 0.03, 0x8a9096, 'metal');
    box(a - 0.015, a + 0.015, d0, d1, 1.56, 1.6, 0xc9ced3, 'metal');
    for (let d = d0 + 0.12; d < d1 - 0.08; d += 0.11) {
      const c = GARMENT[(k++ * 5 + 3) % GARMENT.length], pants = (k % 6) === 0, coat = (k % 9) === 0;
      box(a - 0.008, a + 0.008, d - 0.008, d + 0.008, 1.5, 1.57, 0x3b3b3b);                    // hook
      box(a - 0.2, a + 0.2, d - 0.01, d + 0.01, 1.47, 1.5, 0x6b4a2f);                           // hanger
      const yb = 1.47, ya = pants ? 0.55 : coat ? 0.6 : 0.85;
      box(a - (pants ? 0.17 : 0.23), a + (pants ? 0.17 : 0.23), d - 0.02, d + 0.02, ya, yb, c);
      if (!pants) box(a - 0.27, a + 0.27, d - 0.018, d + 0.018, yb - 0.32, yb - 0.04, c);       // shoulders/sleeves
    }
    solid(a - 0.28, a + 0.28, d0 - 0.15, d1 + 0.15, 1.6);
  }
  // ---- table of folded t-shirts by the entrance (right)
  const ta0 = Math.min(hl - 1.0, 1.0), ta1 = Math.min(hl - 0.3, 2.4);
  if (ta1 - ta0 > 0.8) {
    box(ta0, ta1, 1.0, 1.9, 0.72, 0.78, 0xd9c6a5); box(ta0 + 0.05, ta1 - 0.05, 1.05, 1.85, 0, 0.72, 0xc7b18c);
    for (let a = ta0 + 0.25; a < ta1 - 0.2; a += 0.38) for (const d of [1.22, 1.62]) {
      const n = 3 + ((k++) % 4);
      for (let i = 0; i < n; i++) box(a - 0.15, a + 0.15, d - 0.13, d + 0.13, 0.78 + i * 0.045, 0.78 + i * 0.045 + 0.04, GARMENT[(k + i * 3) % GARMENT.length]);
    }
    solid(ta0, ta1, 1.0, 1.9, 0.8);
  }
  // ---- the two most expensive pieces on show by the entrance: a black and a white hoodie under a spotlight
  [[0x1d1d1f, 1.15], [0xf2f2f2, 1.8]].forEach(([c, d]) => {
    const a = hl - 0.06;
    box(a - 0.02, a, d - 0.3, d + 0.3, 1.7, 1.73, 0x8a9096, 'metal');
    box(a - 0.07, a - 0.02, d - 0.22, d + 0.22, 1.0, 1.62, c);                        // body
    for (const s2 of [-1, 1]) box(a - 0.07, a - 0.02, d + s2 * 0.3 - 0.06, d + s2 * 0.3 + 0.06, 1.05, 1.58, c);   // sleeves
    box(a - 0.08, a - 0.03, d - 0.1, d + 0.1, 1.62, 1.75, c);                         // hood
    box(a - 0.075, a - 0.072, d - 0.08, d + 0.08, 1.2, 1.32, c === 0x1d1d1f ? 0x3a3a3a : 0xd9d9d9);   // pocket
  });
  spec.lamps.push((() => { const [x, z] = F.pt(hl - 0.6, 1.5); return { x, z, y: y0 + 2.6 }; })());
  // ---- hat stands (right wall, by the window) with hats on pegs
  const ha = hl - 0.25;
  for (let d = 2.4; d < Math.min(D - 3.4, 6.5); d += 0.55) for (const hy of [1.25, 1.65]) {
    const c = GARMENT[(k++ * 3) % GARMENT.length], fed = k % 3 === 0;
    box(ha - 0.02, ha + 0.25, d - 0.015, d + 0.015, hy - 0.02, hy, 0x8a9096, 'metal');
    box(ha - 0.28, ha - 0.02, d - 0.15, d + 0.15, hy, hy + 0.015, c);                          // brim
    box(ha - 0.22, ha - 0.08, d - 0.08, d + 0.08, hy + 0.015, hy + (fed ? 0.13 : 0.1), c);   // crown
    if (fed) box(ha - 0.225, ha - 0.075, d - 0.085, d + 0.085, hy + 0.02, hy + 0.045, 0x1d1d1f);
  }
  box(hl - 0.04, hl, 2.2, Math.min(D - 3.2, 6.7), 0.9, 2.0, 0xd8cfc0);
  // ---- mannequins in the shop window wearing outfits
  const manq = (a, d, top, bottom, hat) => {
    box(a - 0.2, a + 0.2, d - 0.2, d + 0.2, 0, 0.03, 0x555a60, 'metal');
    box(a - 0.02, a + 0.02, d - 0.02, d + 0.02, 0.03, 0.15, 0x8a9096, 'metal');
    for (const s of [-1, 1]) box(a + s * 0.09 - 0.06, a + s * 0.09 + 0.06, d - 0.07, d + 0.07, 0.15, 0.95, bottom);
    box(a - 0.19, a + 0.19, d - 0.11, d + 0.11, 0.95, 1.5, top);
    for (const s of [-1, 1]) box(a + s * 0.24 - 0.045, a + s * 0.24 + 0.045, d - 0.05, d + 0.05, 0.95, 1.48, top);
    box(a - 0.04, a + 0.04, d - 0.04, d + 0.04, 1.5, 1.56, 0xe9e4dc);
    box(a - 0.08, a + 0.08, d - 0.085, d + 0.085, 1.56, 1.78, 0xe9e4dc);
    if (hat) { box(a - 0.15, a + 0.15, d - 0.15, d + 0.15, 1.76, 1.775, hat); box(a - 0.09, a + 0.09, d - 0.09, d + 0.09, 1.775, 1.88, hat); }
    solid(a - 0.25, a + 0.25, d - 0.25, d + 0.25, 1.8);
  };
  manq(-hl + 0.75, 0.6, 0x1d1d1f, 0x1d1d1f, 0x1d1d1f);          // black suit + fedora
  if (hl > 2.6) manq(-hl + 1.65, 0.6, 0xc0392b, 0x2e86c1, null); // red tee + jeans
  if (hl > 3.2) manq(hl - 0.75, 0.6, 0xf1c40f, 0xc8b48a, 0x2e86c1);
  // ---- fitting rooms at the back-left (two cubicles with curtains)
  const fa0 = -hl, fw = Math.min(1.2, (L - cw - 2.2) / 2);
  if (fw > 0.8) for (let i = 0; i < 2; i++) {
    const a0 = fa0 + i * fw, a1 = a0 + fw;
    box(a1 - 0.04, a1, D - 1.5, D, 0, 2.1, 0xe8e2d6);
    box(a0 + 0.04, a1 - 0.04, D - 1.52, D - 1.48, 0.25, 2.05, i ? 0x7a1f2b : 0x1f4e79);
    box(a0 + 0.04, a1 - 0.04, D - 1.53, D - 1.47, 2.05, 2.09, 0xc9ced3, 'metal');
    box(a0 + 0.2, a1 - 0.2, D - 0.06, D - 0.02, 0.4, 1.9, 0xcfe3ef, 'glass');
  }
  // ---- entrance mat, plant
  box(-0.9, 0.9, 0.1, 1.0, 0, 0.012, 0x3a3f45);
  for (const [a, d] of [[hl - 0.35, D - 0.35]]) { box(a - 0.2, a + 0.2, d - 0.2, d + 0.2, 0, 0.4, 0xb5653d); box(a - 0.32, a + 0.32, d - 0.32, d + 0.32, 0.4, 1.2, 0x3f7a32); }
}

// Weapons shop: the back wall behind the seller is a display — pegboard with rifles, pistols and boxes on shelves.
function gunWall(F, spec, y0, H, hl, D, cw) {
  const box = (a0, a1, d0, d1, ya, yb, color, mat = 'prop') => spec.boxes.push(boxFromRect(F.rect(a0, a1, d0, d1), y0 + ya, y0 + yb, color, mat));
  const a0 = Math.max(-hl + 0.3, hl - cw - 2.2), a1 = hl - 0.15, dw = D - 0.03;   // right half of the back wall
  const top = Math.min(H - 0.25, 2.9);
  box(a0 - 0.08, a1, dw - 0.05, dw, 0.85, top + 0.08, 0x3a2f26);                     // dark wood frame
  box(a0, a1 - 0.05, dw - 0.06, dw - 0.05, 0.92, top, 0xa08a6c);                      // pegboard
  for (const y of [1.4, 1.95, 2.5]) { if (y > top - 0.15) continue; box(a0, a1 - 0.05, dw - 0.09, dw - 0.06, y - 0.02, y, 0x8a9096, 'metal'); }
  const steel = 0x24272b, poly = 0x1b1d20, wood = 0x6b4a2f;
  // rifles lying horizontally on pegs (barrel to the left), each: stock, receiver, magazine, barrel, scope sometimes
  let row = 0;
  for (const y of [1.2, 1.75, 2.3]) {
    if (y > top - 0.2) continue;
    for (let a = a0 + 0.15; a + 1.0 < a1; a += 1.15) {
      const sn = (row + Math.round(a * 3)) % 3 === 0, z0 = dw - 0.11, z1 = dw - 0.07;
      box(a + 0.62, a + 0.95, z0, z1, y - 0.06, y + 0.03, sn ? wood : poly);            // stock
      box(a + 0.32, a + 0.62, z0, z1, y - 0.04, y + 0.04, steel);                         // receiver
      box(a + 0.42, a + 0.5, z0, z1, y - 0.16, y - 0.04, poly);                           // magazine
      box(a + 0.55, a + 0.6, z0, z1, y - 0.12, y - 0.04, poly);                           // grip
      box(a + 0.1, a + 0.32, z0, z1, y - 0.03, y + 0.03, sn ? wood : poly);              // handguard
      box(a - 0.05, a + 0.1, z0 + 0.01, z1 - 0.01, y - 0.01, y + 0.01, steel);           // barrel
      if (sn) box(a + 0.3, a + 0.56, z0 + 0.005, z1 - 0.005, y + 0.05, y + 0.09, 0x111111); // scope
      for (const pa of [a + 0.2, a + 0.75]) box(pa - 0.01, pa + 0.01, dw - 0.07, dw - 0.05, y - 0.08, y - 0.06, 0xc9ced3, 'metal'); // pegs
    }
    row++;
  }
  // pistols on the lowest strip
  for (let a = a0 + 0.2; a + 0.25 < a1; a += 0.42) {
    const y = 1.0, z0 = dw - 0.1, z1 = dw - 0.07;
    box(a, a + 0.2, z0, z1, y, y + 0.045, steel);                                         // slide
    box(a + 0.13, a + 0.19, z0, z1, y - 0.1, y, poly);                                    // grip
  }
  // ammo boxes and a price sign on top
  for (let a = a0 + 0.1; a + 0.3 < a1; a += 0.5) box(a, a + 0.32, dw - 0.3, dw - 0.06, top + 0.08, top + 0.22, [0x6b7a3a, 0x8a3b2e, 0x2e4a6b][Math.floor(a * 7) % 3 & 3 % 3] || 0x6b7a3a);
  box(a0 + 0.2, Math.min(a1 - 0.2, a0 + 1.6), dw - 0.12, dw - 0.1, 0.55, 0.8, 0xc0392b);  // red sign strip
  spec.lamps.push(...[0.3, 0.7].map((k) => { const [x, z] = F.pt(a0 + (a1 - a0) * k, dw - 0.6); return { x, z, y: y0 + H - 0.03 }; }));
}

// Gun store laid out like a real one (all models and brands are made up): checker floor, drop ceiling with
// fluorescent panels, slatwall on the back and side walls full of displayed pieces, an L-shaped glass counter with
// the clerk behind it, aisle shelving with ammo boxes and cases, brand signs and posters.
function gunStore(F, spec, C, y0, H, L, D, hl, furn) {
  const box = (a0, a1, d0, d1, ya, yb, color, m = 'prop') => spec.boxes.push(boxFromRect(F.rect(Math.min(a0, a1), Math.max(a0, a1), Math.min(d0, d1), Math.max(d0, d1)), y0 + ya, y0 + yb, color, m));
  const solid = (a0, a1, d0, d1, ya, yb) => C.push(colFromRect(F.rect(a0, a1, d0, d1), y0 + ya - 0.1, y0 + yb));
  const sign = (a, d, y, w, name, nx, nz) => { const [x, z] = F.pt(a, d); spec.signs.push({ x, y: y0 + y, z, nx, nz, w, name }); };
  const steel = 0x24272b, poly = 0x1b1d20, wood = 0x6b4a2f, tan = 0x9c8a6a, od = 0x4f5a32;
  // floor: black & white checker tiles (the white is the floor itself)
  const T = 0.5;
  for (let a = -hl, i = 0; a < hl - 0.01; a += T, i++) for (let d = 0, j = 0; d < D - 0.01; d += T, j++) if ((i + j) % 2) box(a, Math.min(hl, a + T), d, Math.min(D, d + T), 0.021, 0.026, 0x2b2b2d);
  // drop ceiling grid + long fluorescent panels + an AC vent
  const yc = H - 0.02;
  for (let a = -hl + 0.6; a < hl; a += 0.6) box(a - 0.015, a + 0.015, 0, D, yc - 0.03, yc, 0xc9c9c4, 'metal');
  for (let d = 0.6; d < D; d += 0.6) box(-hl, hl, d - 0.015, d + 0.015, yc - 0.03, yc, 0xc9c9c4, 'metal');
  for (let d = 1.5; d < D - 0.5; d += 2.4) for (const a of [-hl * 0.45, hl * 0.45]) box(a - 0.6, a + 0.6, d - 0.13, d + 0.13, yc - 0.06, yc - 0.03, 0xffffff, 'lamp');
  box(-0.4, 0.4, D * 0.5 - 0.3, D * 0.5 + 0.3, yc - 0.05, yc - 0.03, 0xe8e8e4);
  for (let k = -2; k <= 2; k++) box(-0.36, 0.36, D * 0.5 + k * 0.1 - 0.015, D * 0.5 + k * 0.1 + 0.015, yc - 0.06, yc - 0.05, 0x9a9a96);
  // walls: tiled lower band + slatwall (horizontal grooves) on the back and right walls
  const top = Math.min(H - 0.35, 2.9), dw = D - 0.02, aw = hl - 0.02;
  box(-hl, hl, dw - 0.04, dw, 0.03, top, 0xcfc4b0);                                      // back slatwall panel
  box(aw - 0.04, aw, 1.2, D, 0.03, top, 0xcfc4b0);                                        // right slatwall panel
  for (let y = 0.25; y < top; y += 0.15) { box(-hl, hl, dw - 0.05, dw - 0.04, y, y + 0.012, 0x8e8372); box(aw - 0.05, aw - 0.04, 1.2, D, y, y + 0.012, 0x8e8372); }
  // --- displayed pieces on the back wall (silhouettes only, no working parts)
  const rifle = (a, y, z0, z1, kind) => {        // lying horizontally, barrel towards -a
    const st = kind === 1 ? wood : poly;
    box(a + 0.62, a + 0.95, z0, z1, y - 0.07, y + 0.03, st); box(a + 0.32, a + 0.62, z0, z1, y - 0.04, y + 0.045, steel);
    box(a + 0.42, a + 0.5, z0, z1, y - 0.17, y - 0.04, kind === 2 ? 0x2b2b2b : poly); box(a + 0.56, a + 0.61, z0, z1, y - 0.13, y - 0.04, poly);
    box(a + 0.08, a + 0.32, z0, z1, y - 0.035, y + 0.035, kind === 1 ? wood : poly); box(a - 0.1, a + 0.08, z0 + 0.008, z1 - 0.008, y - 0.012, y + 0.012, steel);
    if (kind === 2) box(a + 0.3, a + 0.56, z0 + 0.004, z1 - 0.004, y + 0.05, y + 0.1, 0x111111);
  };
  const pistol = (a, y, z0, z1, c = steel) => { box(a, a + 0.2, z0, z1, y, y + 0.045, c); box(a + 0.13, a + 0.19, z0, z1, y - 0.11, y, poly); };
  const smg = (a, y, z0, z1) => { box(a, a + 0.38, z0, z1, y - 0.04, y + 0.05, poly); box(a + 0.22, a + 0.28, z0, z1, y - 0.22, y - 0.04, 0x2b2b2b); box(a + 0.32, a + 0.37, z0, z1, y - 0.14, y - 0.04, poly); box(a - 0.08, a, z0 + 0.008, z1 - 0.008, y - 0.01, y + 0.015, steel); };
  const bz0 = dw - 0.11, bz1 = dw - 0.065;
  let n = 0;
  for (const y of [2.35, 1.85]) { if (y > top - 0.2) continue; for (let a = -hl + 0.5; a + 1.05 < hl - 0.3; a += 1.25, n++) rifle(a, y, bz0, bz1, n % 3); }
  for (let a = -hl + 0.45, k = 0; a + 0.45 < hl - 0.3; a += (k % 3 === 2 ? 0.55 : 0.42), k++) k % 3 === 2 ? smg(a, 1.4, bz0, bz1) : pistol(a, 1.38, bz0, bz1, k % 4 === 1 ? 0x8a8f94 : steel);
  // red ammo-box shelf on the back wall under the pieces
  box(-hl + 0.2, hl - 0.2, dw - 0.32, dw - 0.04, 1.08, 1.11, 0x8a9096, 'metal');
  // grenades and two-sided sticky charges on the shelf, spaced out (game items, invented look)
  const grenade = (a, d, y) => { box(a - 0.045, a + 0.045, d - 0.045, d + 0.045, y, y + 0.1, 0x4f5a32); box(a - 0.02, a + 0.02, d - 0.02, d + 0.02, y + 0.1, y + 0.13, 0x8a9096, 'metal'); box(a + 0.015, a + 0.06, d - 0.008, d + 0.008, y + 0.07, y + 0.12, 0x8a9096, 'metal'); };
  const sticky = (a, d, y) => { box(a - 0.09, a + 0.09, d - 0.06, d + 0.06, y, y + 0.05, 0xb59a6a); box(a - 0.09, a + 0.09, d - 0.012, d + 0.012, y + 0.05, y + 0.056, 0xc0392b); box(a - 0.03, a + 0.03, d - 0.03, d + 0.03, y + 0.05, y + 0.075, 0x1d1d1f); };
  for (let a = -hl + 0.45, k = 0; a + 0.2 < hl - 0.3; a += 0.42, k++) (k % 3 === 2 ? sticky : grenade)(a, dw - 0.18, 1.11);
  // --- right wall: rows of shelves with ammo boxes, pistols on the slatwall between them
  for (const y of [0.45, 0.95, 1.45]) {
    box(aw - 0.36, aw - 0.04, 1.3, D - 0.2, y, y + 0.03, 0x8a9096, 'metal');
    for (let d = 1.55, k = 0; d + 0.2 < D - 0.3; d += 0.5, k++) (((k + Math.round(y * 2)) % 3 === 0) ? sticky : grenade)(aw - 0.2, d, y + 0.03);
  }
  for (let d = 1.6, k = 0; d + 0.3 < D - 0.3; d += 0.55, k++) { const [z0, z1] = [aw - 0.1, aw - 0.06]; spec.boxes.push(boxFromRect(F.rect(z0, z1, d, d + 0.2), y0 + 2.05, y0 + 2.095, steel)); spec.boxes.push(boxFromRect(F.rect(z0, z1, d + 0.13, d + 0.19), y0 + 1.94, y0 + 2.05, poly)); }
  solid(aw - 0.38, hl, 1.2, D, 0, 1.6);
  // --- L-shaped glass display counter, clerk behind it (back corridor closed by a half door)
  const cA0 = Math.max(-hl + 2.6, -0.6), cA1 = hl - 1.4, cd0 = D - 2.05, cd1 = cd0 + 0.6;   // part parallel to the back wall
  const cb0 = Math.max(2.4, D * 0.35);                                                       // part along the right side
  const counter = (a0, a1, d0, d1) => {
    box(a0, a1, d0, d1, 0, 0.55, 0xd9d9d6); box(a0, a1, d0, d1, 0.55, 0.6, 0x9aa0a6, 'metal');
    box(a0 + 0.03, a1 - 0.03, d0 + 0.03, d1 - 0.03, 0.6, 0.98, 0xbfe0ea, 'glass'); box(a0, a1, d0, d1, 0.98, 1.0, 0xcfe7ef, 'glass');
    box(a0 + 0.05, a1 - 0.05, d0 + 0.05, d1 - 0.05, 0.6, 0.62, 0x1d1d1f);                     // black felt under the glass
    solid(a0, a1, d0, d1, 0, 1.0);
  };
  counter(cA0, cA1, cd0, cd1);
  counter(cA1 - 0.6, cA1, cb0, cd0);
  box(cA1, aw - 0.38, cb0, cb0 + 0.06, 0, 0.95, 0xd9d9d6); solid(cA1, aw - 0.38, cb0, cb0 + 0.06, 0, 0.95);   // closes the corridor behind the side counter
  // pieces lying in the display (under the glass)
  for (let a = cA0 + 0.15; a + 0.25 < cA1 - 0.65; a += 0.38) { box(a, a + 0.2, cd0 + 0.25, cd0 + 0.32, 0.625, 0.65, steel); box(a + 0.14, a + 0.2, cd0 + 0.32, cd0 + 0.43, 0.625, 0.648, poly); }
  for (let d = cb0 + 0.25, k = 0; d + 0.3 < cd0; d += 0.5, k++) (k % 2 ? sticky : grenade)(cA1 - 0.3, d, 0.625);
  // on top: an open hard case, the till and a card reader
  box(cA0 + 0.25, cA0 + 0.85, cd0 + 0.08, cd0 + 0.48, 1.0, 1.08, 0x1d1d1f); box(cA0 + 0.27, cA0 + 0.83, cd0 + 0.1, cd0 + 0.46, 1.08, 1.085, 0x5a5a5a);
  box(cA0 + 0.25, cA0 + 0.85, cd0 + 0.44, cd0 + 0.5, 1.08, 1.45, 0x1d1d1f);
  box(cA1 - 1.3, cA1 - 0.9, cd0 + 0.1, cd0 + 0.45, 1.0, 1.12, 0x2b2b2b); box(cA1 - 1.28, cA1 - 0.92, cd0 + 0.3, cd0 + 0.33, 1.12, 1.35, 0x111111);
  box(cA1 - 1.25, cA1 - 0.95, cd0 + 0.28, cd0 + 0.3, 1.15, 1.32, 0x3fa7d6, 'lamp');
  // half door into the back of the counter: kicked open to reach the seller (see robbery.js)
  const gcol = colFromRect(F.rect(cA0 - 0.06, cA0, cd1, D - 0.05), y0 - 0.1, y0 + 0.95, 'gate'); C.push(gcol);
  spec.gate = { col: gcol, hinge: F.pt(cA0 - 0.03, D - 0.05), tip: F.pt(cA0 - 0.03, cd1), y: y0, h: 0.95 };
  spec.counter = { pt: F.pt((cA0 + cA1) / 2 - 0.3, cd0 - 0.6), keeper: F.pt((cA0 + cA1) / 2 - 0.3, cd1 + 0.55), yaw: Math.atan2(F.fx, F.fz), y: y0 };
  // --- left wall: tall open shelving with cases and boxes; aisle gondola in the middle
  const shelfUnit = (a0, a1, d0, d1, hgt, faceSign) => {
    box(a0, a1, d0, d1, 0, 0.12, 0x6f6a62);
    for (let y = 0.12; y < hgt; y += 0.48) {
      box(a0, a1, d0, d1, y, y + 0.025, 0xb9b2a6);
      const along = Math.abs(d1 - d0) > Math.abs(a1 - a0);
      const len = along ? d1 - d0 : a1 - a0;
      for (let u = 0.05, k = 0; u + 0.18 < len; u += 0.24, k++) {
        const hh = [0.16, 0.22, 0.12, 0.3, 0.18][(k + Math.round(y * 5)) % 5], c = [od, 0xb3261e, 0x1d1d1f, tan, 0x2e7d32, 0xd4a017][(k * 7 + Math.round(y * 9)) % 6];
        if (along) box(a0 + 0.04, a1 - 0.04, d0 + u, d0 + u + 0.2, y + 0.025, y + 0.025 + hh, c); else box(a0 + u, a0 + u + 0.2, d0 + 0.04, d1 - 0.04, y + 0.025, y + 0.025 + hh, c);
      }
    }
    box(a0, a1, d0, d1, hgt, hgt + 0.03, 0x6f6a62);
    solid(a0, a1, d0, d1, 0, hgt);
  };
  void shelfUnit;
  // vests on display (left wall): black, grey, green, pink - each on a torso stand with a price-tag colour strip
  const vd1 = Math.min(D - 0.8, 6.4);
  box(-hl, -hl + 0.04, 1.2, vd1, 0.05, 2.3, 0xcfc4b0);
  box(-hl + 0.04, -hl + 0.5, 1.2, vd1, 0.0, 0.35, 0x3a2f26); solid(-hl, -hl + 0.5, 1.2, vd1, 0, 0.35);
  [0x1b1b1d, 0x7d8288, 0x3f7a35, 0xe86aa8].forEach((c, i) => {
    const d = 1.75 + i * 1.15; if (d + 0.5 > D - 0.8) return;
    const a = -hl + 0.27;
    box(a - 0.03, a + 0.03, d - 0.03, d + 0.03, 0.35, 1.05, 0x8a9096, 'metal');
    box(a - 0.13, a + 0.13, d - 0.22, d + 0.22, 1.05, 1.62, 0xe9e4dc);
    box(a - 0.16, a + 0.16, d - 0.25, d + 0.25, 1.1, 1.58, c);
    for (const s2 of [-1, 1]) box(a - 0.15, a + 0.15, d + s2 * 0.18 - 0.05, d + s2 * 0.18 + 0.05, 1.58, 1.72, c);
    box(a + 0.16, a + 0.17, d - 0.12, d + 0.12, 1.3, 1.4, 0x111111);
    box(a - 0.05, a + 0.05, d - 0.2, d + 0.2, 0.25, 0.33, [0x8a8a8a, 0xcfcfcf, 0xd4a017, 0xe86aa8][i]);
  });
  // ammo cans + crates on the floor
  for (let k = 0; k < 3; k++) box(aw - 0.9 - k * 0.38, aw - 0.58 - k * 0.38, 0.8, 1.1, 0, 0.22 + (k % 2) * 0.22, od);
  box(-hl + 0.7, -hl + 1.3, D - 0.55, D - 0.05, 0, 0.45, 0x8a6a3e); box(-hl + 0.7, -hl + 1.3, D - 0.55, D - 0.05, 0.45, 0.47, 0x6b4a2f); solid(-hl + 0.7, -hl + 1.3, D - 0.55, D - 0.05, 0, 0.47);
  // brand signs, posters, a clock and a camera dome (all invented brands)
  sign(-hl * 0.5, dw - 0.1, top + 0.2, 2.4, 'נץ שטח', F.fx, F.fz);
  sign(hl * 0.45, dw - 0.1, top + 0.2, 2.4, 'טיטאן ציוד', F.fx, F.fz);
  sign(0, dw - 0.1, 0.78, 1.6, 'מבצע השבוע', F.fx, F.fz);
  for (const [a, c] of [[-hl + 1.2, 0x1f3a6b], [-hl + 2.6, 0xb3261e]]) if (a < hl - 1) box(a - 0.35, a + 0.35, 0.05, 0.08, 1.7, 2.45, c);   // posters by the door (front wall, inside)
  box(0.9, 1.3, dw - 0.07, dw - 0.05, top - 0.1, top + 0.3, 0xf4f4f4); box(1.05, 1.15, dw - 0.08, dw - 0.07, top + 0.04, top + 0.16, 0x111111);   // clock face
  box(hl - 0.6, hl - 0.4, 0.4, 0.6, yc - 0.12, yc - 0.03, 0x1d1d1f);   // camera dome
  spec.lamps.push(...[0.25, 0.75].map((k) => { const [x, z] = F.pt(-hl + L * k, D - 1.0); return { x, z, y: y0 + H - 0.03 }; }));
}

// A shop with real stock on its shelves: wall shelving and aisle gondolas packed with products, and for the
// electronics / equipment store the things it actually sells - flashlights, parachute packs, repair kits, a fridge
// of snacks and drinks, TVs - each with a section sign. Books, toys and pharmacy shops get matching shelves.
function stockedShop(F, spec, C, y0, H, L, D, hl, cw, sign) {
  const box = (a0, a1, d0, d1, ya, yb, color, m = 'prop') => spec.boxes.push(boxFromRect(F.rect(Math.min(a0, a1), Math.max(a0, a1), Math.min(d0, d1), Math.max(d0, d1)), y0 + ya, y0 + yb, color, m));
  const solid = (a0, a1, d0, d1, h) => C.push(colFromRect(F.rect(a0, a1, d0, d1), y0 - 0.1, y0 + h));
  const label = (a, d, y, w, name, back = false) => { const [x, z] = F.pt(a, d); spec.signs.push({ x, y: y0 + y, z, nx: back ? -F.fx : F.fx, nz: back ? -F.fz : F.fz, w, name }); };
  const type = /ספרים/.test(sign) ? 'books' : /צעצועי/.test(sign) ? 'toys' : /פארם/.test(sign) ? 'pharm' : 'equip';
  const PAL = { books: [0x7b1f1f, 0x1f4d8a, 0x2e7d32, 0x5a3a7a, 0xc8a24a, 0x2b2b2b, 0x8a5a2b, 0x1e5a5a],
    toys: [0xe74c3c, 0xf1c40f, 0x3498db, 0x2ecc71, 0x9b59b6, 0xe67e22, 0xff6fa8, 0x1abc9c],
    pharm: [0xf4f4f4, 0x2e9e5a, 0xe8f0f8, 0x3a7bd5, 0xf2f2f2, 0xd9534f, 0xeeeeee, 0x7fbf7f],
    equip: [0x1d1d1f, 0x2f3338, 0xe8e8e8, 0x1f4d8a, 0xd4a017, 0xc0392b, 0x4a4f55, 0xf2f2f2] }[type];
  let k = 0;
  const pick = () => PAL[(k++ * 7 + (k >> 2)) % PAL.length];
  // products on one shelf board: `along` = 'd' (shelf runs into the room) or 'a' (runs across)
  const fill = (u0, u1, v0, v1, y, along) => {
    for (let u = u0 + 0.04; u < u1 - 0.12;) {
      const w = type === 'books' ? 0.035 + (k % 3) * 0.012 : type === 'pharm' ? 0.07 : 0.1 + (k % 4) * 0.035, h = type === 'books' ? 0.2 + (k % 5) * 0.025 : type === 'toys' ? 0.14 + (k % 4) * 0.06 : 0.1 + (k % 4) * 0.05;
      const dv = (v1 - v0) * (type === 'books' ? 0.8 : 0.7);
      if (along === 'd') box(v0 + 0.03, v0 + 0.03 + dv, u, u + w, y, y + h, pick()); else box(u, u + w, v0 + 0.03, v0 + 0.03 + dv, y, y + h, pick());
      u += w + (type === 'books' ? 0.004 : 0.025);
    }
  };
  // electronics on the shelves, one kind per board: boxed TVs, speakers, laptops, phones on stands. `face` = which
  // side of the board faces the aisle (+1: the far edge, -1: the near edge)
  const fillEquip = (u0, u1, v0, v1, y, along, face, lvl) => {
    const kind = lvl % 4, put = (uA, uB, vA, vB, ya, yb, c, m) => along === 'd' ? box(vA, vB, uA, uB, ya, yb, c, m) : box(uA, uB, vA, vB, ya, yb, c, m);
    const vF = face > 0 ? v1 - 0.04 : v0 + 0.04, inward = -face;   // front plane of the products
    const step = [0.62, 0.32, 0.46, 0.22][kind];
    for (let u = u0 + 0.06; u + step - 0.06 < u1; u += step) {
      const w = step - 0.08;
      if (kind === 0) { put(u, u + w, vF + inward * 0.14, vF, y, y + 0.36, 0xd9d4c8); put(u + 0.05, u + w - 0.05, vF - face * 0.002, vF + face * 0.002, y + 0.06, y + 0.3, 0x2a5fa8); }           // boxed TV with the screen printed on the box
      else if (kind === 1) { put(u, u + w, vF + inward * 0.18, vF, y, y + 0.34, 0x1d1d1f); put(u + 0.04, u + w - 0.04, vF - face * 0.002, vF + face * 0.002, y + 0.05, y + 0.29, 0x3a3d42); }   // speaker with grille
      else if (kind === 2) { put(u, u + w, vF + inward * 0.26, vF, y, y + 0.02, 0x9aa0a6, 'metal'); put(u, u + w, vF + inward * 0.27, vF + inward * 0.25, y + 0.02, y + 0.24, 0x2b2b2b); put(u + 0.02, u + w - 0.02, vF + inward * 0.249, vF + inward * 0.247, y + 0.04, y + 0.22, 0x3a7bd5, 'lamp'); }   // open laptop, screen on
      else { put(u + 0.03, u + w - 0.03, vF + inward * 0.06, vF, y, y + 0.04, 0x5f646b, 'metal'); put(u + 0.05, u + w - 0.05, vF + inward * 0.04, vF + inward * 0.02, y + 0.04, y + 0.2, 0x111111); put(u + 0.06, u + w - 0.06, vF + inward * 0.019, vF + inward * 0.017, y + 0.05, y + 0.19, 0x2e9e5a, 'lamp'); }   // phone on a stand
    }
  };
  const levels = [0.12, 0.55, 0.98, 1.41], topY = 1.84;
  const unit = (a0, a1, d0, d1, along, face = 1) => {   // a shelving unit with four stocked boards
    box(a0, a1, d0, d1, 0, 0.1, 0x5f646b, 'metal');
    levels.forEach((y, li) => {
      box(a0, a1, d0, d1, y - 0.02, y, 0xcfd3d6, 'metal');
      if (type === 'equip') along === 'd' ? fillEquip(d0, d1, a0, a1, y, 'd', face, li) : fillEquip(a0, a1, d0, d1, y, 'a', face, li);
      else along === 'd' ? fill(d0, d1, a0, a1, y, 'd') : fill(a0, a1, d0, d1, y, 'a');
    });
    box(a0, a1, d0, d1, topY, topY + 0.03, 0x5f646b, 'metal');
    solid(a0, a1, d0, d1, topY);
  };
  const dBack = D - 0.45, aCounter = hl - cw - 1.0;
  // left wall shelving (into the room) and back wall shelving (across, up to the counter)
  box(-hl, -hl + 0.03, 0.9, D - 0.3, 0, topY + 0.1, 0x8e959c, 'metal');
  unit(-hl + 0.03, -hl + 0.45, 0.9, D - 0.6, 'd', 1);
  if (aCounter - (-hl + 0.7) > 1) unit(-hl + 0.7, aCounter, dBack, D - 0.02, 'a', -1);
  // aisle gondolas, stocked on both sides
  for (let a = -hl + 2.1; a + 0.8 < aCounter - 0.4; a += 2.3) {
    const d0 = 1.9, d1 = Math.max(d0 + 1.5, D - 3.0);
    unit(a, a + 0.38, d0, d1, 'd', -1); unit(a + 0.42, a + 0.8, d0, d1, 'd', 1);
    box(a + 0.37, a + 0.43, d0, d1, 0, topY, 0xb8bec4, 'metal');
  }
  if (type !== 'equip') { label(-hl + 0.3, (D - 0.6) / 2, 2.15, 2.2, sign, false); return; }
  // ---- equipment / electronics: the things it sells, by sections on the right wall
  const aw = hl - 0.03, d0 = 1.0;
  // parachute packs on wall hooks
  const d1 = d0 + 0.2;
  for (let i = 0; i < 4; i++) { const d = d1 + i * 0.45, c = [0x4f5a32, 0xe67e22, 0x2e3b4a, 0x4f5a32][i];
    box(aw - 0.3, aw - 0.05, d, d + 0.36, 0.95, 1.6, c); box(aw - 0.33, aw - 0.3, d + 0.06, d + 0.1, 0.95, 1.6, 0x111111); box(aw - 0.33, aw - 0.3, d + 0.26, d + 0.3, 0.95, 1.6, 0x111111); box(aw - 0.22, aw - 0.12, d + 0.1, d + 0.26, 1.6, 1.68, 0x8a9096, 'metal'); }
  label(aw - 0.05, d1 + 0.9, 2.15, 1.5, 'מצנחים', true);
  // repair kits: red cases with a white cross, stacked on a low shelf
  const d2 = d1 + 2.0;
  if (d2 + 1.2 < D - 2.6) {
    box(aw - 0.45, aw, d2, d2 + 1.2, 0, 0.5, 0x5f646b, 'metal');
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) { const d = d2 + 0.08 + i * 0.37, y = 0.5 + j * 0.2;
      box(aw - 0.42, aw - 0.06, d, d + 0.32, y, y + 0.18, 0xc0392b); box(aw - 0.43, aw - 0.42, d + 0.13, d + 0.19, y + 0.03, y + 0.15, 0xf4f4f4); box(aw - 0.43, aw - 0.42, d + 0.06, d + 0.26, y + 0.07, y + 0.11, 0xf4f4f4); }
    solid(aw - 0.45, aw, d2, d2 + 1.2, 0.9);
    label(aw - 0.05, d2 + 0.6, 2.15, 1.6, 'ערכות תיקון', true);
  }
  // snacks & drinks fridge by the entrance (glass door, lit, bottles and cans inside)
  const fa = Math.max(-hl + 1.3, -0.4);
  box(fa, fa + 1.2, 0.05, 0.75, 0, 2.0, 0xdfe4e8, 'metal');
  for (const y of [0.35, 0.8, 1.25, 1.7]) { box(fa + 0.05, fa + 1.15, 0.2, 0.7, y - 0.02, y, 0xbfc5ca, 'metal'); for (let a = fa + 0.1; a < fa + 1.1; a += 0.09) box(a, a + 0.06, 0.3, 0.38, y, y + (k % 2 ? 0.24 : 0.14), [0xc0392b, 0x2e86c1, 0x27ae60, 0xf1c40f, 0xe67e22, 0x1d1d1f][(k++) % 6]); }
  box(fa + 0.05, fa + 1.15, 0.72, 0.74, 0.1, 1.95, 0xd6eef7, 'glass');
  box(fa + 0.08, fa + 1.12, 0.12, 0.14, 1.9, 1.94, 0xffffff, 'lamp');
  solid(fa, fa + 1.2, 0.05, 0.75, 2.0);
  label(fa + 0.6, 0.78, 2.15, 1.8, 'חטיפים ושתייה', false);
  // TVs and screens on the back wall above the shelving, a "electronics" sign
  if (aCounter - (-hl + 0.7) > 2) for (let a = -hl + 1.0; a + 1.0 < aCounter; a += 1.25) { box(a, a + 1.0, D - 0.06, D - 0.03, 2.05, 2.62, 0x111111); box(a + 0.04, a + 0.96, D - 0.065, D - 0.06, 2.09, 2.58, [0x3a7bd5, 0x2e9e5a, 0xd4a017][Math.round(a * 3) & 1 ? 1 : 0], 'lamp'); }
  label(-hl + 0.3, (D - 0.6) / 2, 2.15, 2.2, 'מוצרי חשמל', false);
}
// barber shop: chairs facing mirrors, a wash basin, product shelf
function barberShop(F, spec, C, y0, L, D, hl) {
  const box = (a0, a1, d0, d1, ya, yb, color, m = 'prop') => spec.boxes.push(boxFromRect(F.rect(a0, a1, d0, d1), y0 + ya, y0 + yb, color, m));
  box(-hl, -hl + 0.04, 1.0, D - 2.6, 0.9, 2.0, 0xd6eef7, 'glass');   // mirror wall
  for (let d = 1.6; d < D - 3.0; d += 1.5) {
    box(-hl + 0.6, -hl + 1.2, d - 0.3, d + 0.3, 0.42, 0.55, 0x1d1d1f); box(-hl + 0.6, -hl + 0.72, d - 0.3, d + 0.3, 0.55, 1.15, 0x1d1d1f);
    box(-hl + 0.85, -hl + 0.95, d - 0.06, d + 0.06, 0, 0.42, 0xc9ced3, 'metal'); box(-hl + 0.7, -hl + 1.1, d - 0.25, d + 0.25, 0, 0.03, 0x8a9096, 'metal');
    box(-hl + 0.04, -hl + 0.4, d - 0.4, d + 0.4, 0.85, 0.9, 0xeeeae2);
    for (let i = 0; i < 4; i++) box(-hl + 0.1, -hl + 0.16, d - 0.3 + i * 0.18, d - 0.24 + i * 0.18, 0.9, 1.05, [0x2e86c1, 0xc0392b, 0xf2f2f2, 0x1d1d1f][i]);
    C.push(colFromRect(F.rect(-hl + 0.6, -hl + 1.2, d - 0.3, d + 0.3), y0 - 0.1, y0 + 1.15));
  }
}

// jewellery shop: dark wood showcases with glass tops along the walls and an island in the middle, gold and silver
// pieces on velvet inside (watches, chains, bracelets); every showcase can be smashed in a robbery
function jewelryStore(F, spec, y0, L, D, hl, furn) {
  Object.assign(spec.rooms[spec.rooms.length - 1], { floor: 0xe9e4da, wall: 0xf6f1e7, ceil: 0xffffff });
  spec.cases = [];
  const GOLD = [0xd4af37, 0xe6c35c, 0xc8ccd2, 0xd8dde2, 0xb8860b];
  const showcase = (a0, a1, d0, d1) => {
    furn(a0, a1, d0, d1, y0, y0 + 0.88, 0x2b1f18);                                        // wooden base
    furn(a0 + 0.04, a1 - 0.04, d0 + 0.04, d1 - 0.04, y0 + 0.88, y0 + 0.9, 0x5a1020, false); // red velvet
    furn(a0 + 0.02, a1 - 0.02, d0 + 0.02, d1 - 0.02, y0 + 0.9, y0 + 1.22, 0xd6eef7, false, 'glass');   // glass top
    // pieces on the velvet: watches (round), chains, bracelets
    const n = Math.max(2, Math.round(Math.max(a1 - a0, d1 - d0) / 0.45));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, pa = a1 - a0 > d1 - d0 ? a0 + (a1 - a0) * t : (a0 + a1) / 2, pd = a1 - a0 > d1 - d0 ? (d0 + d1) / 2 : d0 + (d1 - d0) * t;
      furn(pa - 0.07, pa + 0.07, pd - 0.05, pd + 0.05, y0 + 0.9, y0 + 0.93, GOLD[i % GOLD.length], false);
    }
    const [x, z] = F.pt((a0 + a1) / 2, (d0 + d1) / 2);
    spec.cases.push({ x, z, y: y0 + 1.0 });
  };
  const len = Math.min(D - 5, 6);
  showcase(-hl + 0.3, -hl + 0.95, 1.6, 1.6 + len);                       // left wall
  if (hl > 3) showcase(hl - 0.95, hl - 0.3, 1.6, 1.6 + Math.min(len, D - 6.5));   // right wall (the till is further back)
  if (L > 6) showcase(-1.0, 1.0, D * 0.42 - 0.35, D * 0.42 + 0.35);      // island in the middle
  furn(-hl + 0.05, -hl + 0.1, 1.0, D - 1.2, y0 + 1.3, y0 + 2.4, 0xd6eef7, false, 'glass');   // mirror wall
}
export function interiorSpec(b) {
  if (b._spec) return b._spec;
  const F = frame(b);
  const y0 = CURB_H;
  const spec = { colliders: [], surfaces: [], boxes: [], rooms: [], stairs: [], slabs: [], lamps: [], signs: [], door: null };
  const C = spec.colliders;
  const furn = (a0, a1, d0, d1, ya, yb, color, solid = true, mat = 'prop') => {
    const r = F.rect(a0, a1, d0, d1);
    spec.boxes.push(boxFromRect(r, ya, yb, color, mat));
    if (solid) C.push(colFromRect(r, ya - 0.1, yb));
  };
  const lamp = (a, d, y) => { const [x, z] = F.pt(a, d); spec.lamps.push({ x, z, y }); };
  const L = F.L, D = F.D, hl = L / 2;

  if (b.interior === 'shop') {
    const H = b.storefront ? Math.min(4.2, b.h) : Math.min(3.6, b.h);
    spec.door = { face: b.face, w: 1.8, h: 2.6 };
    shellColliders(b, y0 + H, spec.door, C);
    if (b.h > H) C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, y0 + H, y0 + b.h));
    spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + H, wall: 0xf1ece2, floor: 0xd9cbb0, ceil: 0xf7f7f7, door: spec.door, b });
    if (b.sign === 'סוכנות רכב' && L >= 30 && D >= 14) {
      // car showroom: a bright hall with display cars on podiums (one on a turntable) - walk around them, open the
      // boot, sit in the driver's seat, buy the one you like
      Object.assign(spec.rooms[spec.rooms.length - 1], { floor: 0xf3f3f1, wall: 0xe9ecef, ceil: 0xffffff });
      spec.display = [];
      const picks = ['volta', 'atlas', 'sela', 'retro', 'pulsar', 'pitz'];
      const slots = [[-hl + 6, D * 0.42], [-hl + 15, D * 0.62], [-hl + 24, D * 0.42], [hl - 24, D * 0.42], [hl - 15, D * 0.62], [hl - 7, D * 0.36]];
      slots.forEach(([a, d], i) => {
        const [x, z] = F.pt(a, d); spec.display.push({ type: picks[i], x, z, turn: i === 0 });
        furn(a - 3.1, a + 3.1, d - 3.1, d + 3.1, y0, y0 + 0.06, i === 0 ? 0x2b2f36 : 0xd9dde2, false);   // podium
        lamp(a, d, y0 + H - 0.2);
      });
      for (const [a, d, t] of [[-hl + 3, D - 3, 'cruiser'], [-hl + 6.5, D - 3, 'dirt']]) { const [x, z] = F.pt(a, d); spec.display.push({ type: t, x, z }); }
      furn(-hl + 0.3, hl - 0.3, D - 0.35, D - 0.15, y0 + 1.2, y0 + 2.6, 0x1d2b44, false);   // brand wall
    }
    const isCafe = CAFE.some((k) => b.sign?.includes(k)), isClothes = CLOTHES.some((k) => b.sign?.includes(k));
    // counter near the back
    const cw = Math.min(3.2, L * 0.4);
    const gunShop = /חנות נשקים/.test(b.sign || '') && L >= 6 && D >= 6;
    if (gunShop) {
      // a compact shop room inside the bigger building (real gun stores are small and packed)
      const Ls = Math.min(L, 10), Ds = Math.min(D, 11), hs = Ls / 2, room = spec.rooms[spec.rooms.length - 1];
      Object.assign(room, { rect: F.rect(-hs, hs, 0, Ds), floor: 0xf2f0ea, wall: 0xece6da });
      if (Ds < D) C.push(colFromRect(F.rect(-hs, hs, Ds, Ds + 0.2), y0 - 0.1, y0 + H));
      if (hs < hl) for (const sg of [-1, 1]) C.push(colFromRect(F.rect(sg < 0 ? -hs - 0.2 : hs, sg < 0 ? -hs : hs + 0.2, 0, Ds), y0 - 0.1, y0 + H));
      gunStore(F, spec, C, y0, H, Ls, Ds, hs, furn);
    }
    else {
      spec.counter = { pt: F.pt(hl - cw / 2 - 0.6, D - 2.9), keeper: F.pt(hl - cw / 2 - 0.6, D - 1.0), yaw: Math.atan2(F.fx, F.fz), y: y0 };
      furn(hl - cw - 0.6, hl - 0.6, D - 2.2, D - 1.5, y0, y0 + 1.05, 0x7a5233);
      furn(hl - cw - 0.6, hl - 0.6, D - 2.25, D - 1.45, y0 + 1.05, y0 + 1.1, 0xd8d2c8, false);
      if (/חנות נשקים/.test(b.sign || '')) gunWall(F, spec, y0, H, hl, D, cw);
    }
    if (gunShop) { /* laid out above */ } else if (isCafe) {
      const n = Math.max(1, Math.min(4, Math.floor((L - 2) / 2.6)));
      for (let i = 0; i < n; i++) for (const dd of [2.2, 4.6]) {
        if (dd > D - 3) continue;
        const a = -hl + 1.6 + i * 2.6;
        furn(a - 0.45, a + 0.45, dd - 0.45, dd + 0.45, y0, y0 + 0.75, 0x6b4a2f);
        piece(F, spec, 'chair', a, dd - 0.8, y0, '+d', 0x2f2f2f, false);
        piece(F, spec, 'chair', a, dd + 0.8, y0, '-d', 0x2f2f2f, false);
      }
    } else if (b.sign === 'חנות תכשיטים') {
      jewelryStore(F, spec, y0, L, D, hl, furn);
    } else if (/מספרת/.test(b.sign || '')) {
      barberShop(F, spec, C, y0, L, D, hl);
    } else if (isClothes && !/משקפי/.test(b.sign || '')) {
      clothesStore(F, spec, C, y0, L, D, hl, cw, furn);   // every clothes / shoes / boutique / jewellery shop is a real clothes store
    } else if (spec.display) {
      /* the car showroom: laid out above */
    } else if (b.sign === 'תיקון רכבים') {
      // repair shop: a car lift, a tool wall, tyre stacks and a workbench
      const la = -hl + Math.min(4, L * 0.3), ld = Math.min(D - 3.5, 4.5);
      furn(la - 1.4, la - 1.2, ld - 2.4, ld + 2.4, y0, y0 + 1.9, 0x3a3f45); furn(la + 1.2, la + 1.4, ld - 2.4, ld + 2.4, y0, y0 + 1.9, 0x3a3f45);   // lift posts
      furn(la - 1.3, la + 1.3, ld - 2.2, ld + 2.2, y0 + 1.3, y0 + 1.4, 0xd0a020, false);   // lift arms
      furn(-hl + 0.1, -hl + 0.3, 1, D - 1, y0 + 0.9, y0 + 2.3, 0x8a4f2a, false);           // tool wall
      for (let i = 0; i < 3; i++) furn(hl - 1.6 - i * 0.9, hl - 0.9 - i * 0.9, 0.6, 1.3, y0, y0 + 0.9, 0x1d1d1d);   // tyre stacks
      furn(-1.2, 1.2, D - 1.0, D - 0.4, y0, y0 + 0.9, 0x6b6f75);                            // workbench
    } else {
      stockedShop(F, spec, C, y0, H, L, D, hl, cw, b.sign || '');
    }
    if (!gunShop) for (let d = 1.8; d < D; d += 3.5) lamp(0, d, y0 + H - 0.03);
  } else if (b.interior === 'house') {
    const two = b.h >= 5.6;
    const H1 = two ? b.h / 2 : b.h;
    const top = y0 + b.h;
    spec.door = { face: b.face, w: 1.2, h: 2.2 };
    shellColliders(b, top, spec.door, C);
    const dcol = colFromRect(F.rect(-0.6, 0.6, -0.25, -0.05), y0, y0 + 2.15, 'door');
    C.push(dcol);
    spec.doors = [{ hinge: F.pt(-0.6, -0.15), dir: [-F.fz, F.fx], w: 1.2, y: y0, color: 0x5a3b26, front: true, col: dcol }];
    C.push(makeBox(b.x, b.z, b.w / 2 + 0.5, b.d / 2 + 0.5, 0, top, top + Math.min(b.w, b.d) * 0.35, 'roof'));
    spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + H1, wall: 0xf3e9d8, floor: 0xb38a5c, ceil: 0xfafafa, door: spec.door, b });
    // ground floor: living room, kitchen, dining
    piece(F, spec, 'rug', -hl + 2.2, 2.7, y0, '+d', 0x8c3b3b, false);
    piece(F, spec, 'sofa', -hl + 2.2, 1.25, y0, '+d', 0x4a6fa5);
    piece(F, spec, 'coffee', -hl + 2.2, 2.6, y0, '+d');
    piece(F, spec, 'tv', -hl + 2.2, Math.min(D - 2.0, 4.6), y0, '-d');
    piece(F, spec, 'kitchen', hl - 0.35, Math.min(D - 2.4, 2.9), y0, '-a', Math.min(D - 2.6, 3.4));
    piece(F, spec, 'table', 1.2, D * 0.5, y0, '+d');
    piece(F, spec, 'armchair', -hl + 4.0, 2.4, y0, '-a', 0x8a5a44);
    piece(F, spec, 'plant', -hl + 0.45, 0.45, y0);
    piece(F, spec, 'bookcase', hl - 1.5, D - 0.25, y0, '-d');
    spec.home = { pt: F.pt(-hl + 2.2, 1.3), yaw: Math.atan2(-F.fx, -F.fz), y: y0, sit: true };
    lamp(0, D * 0.4, y0 + H1 - 0.03);
    if (two) {
      const y1 = y0 + H1;
      const run = Math.min(L - 3.2, H1 / 0.6);
      const sa0 = -hl + 0.1, sa1 = sa0 + run, sd0 = D - 1.25, sd1 = D;
      const sr = F.rect(sa0, sa1, sd0, sd1);
      // stairs rise along the lateral axis from sa0 (ground) to sa1 (upper floor)
      const p0 = F.pt(sa0, 0), p1 = F.pt(sa1, 0);
      const axis = F.lateralAxis;
      const startMin = axis === 'x' ? p0[0] < p1[0] : p0[1] < p1[1];
      const s = makeSurface(sr[0], sr[1], sr[2], sr[3], startMin ? y0 : y1, startMin ? y1 : y0, axis);
      spec.surfaces.push(s);
      spec.stairs.push({ rect: sr, y0, y1, axis, startMin, color: 0x9c7650 });
      // upper floor slab (minus the stair opening)
      const pieces = [F.rect(-hl, hl, 0, sd0), F.rect(sa1, hl, sd0, D)];
      spec.rooms[spec.rooms.length - 1].ceilRects = pieces;   // stairwell open to the floor above
      for (const r of pieces) {
        spec.surfaces.push(makeSurface(r[0], r[1], r[2], r[3], y1));
        spec.slabs.push({ rect: r, y: y1, color: 0xb38a5c, under: 0xfafafa });
        C.push(colFromRect(r, y1 - 0.25, y1 - 0.02, 'slab'));
      }
      // railing around the stair opening
      furn(sa0, sa1, sd0 - 0.08, sd0, y1, y1 + 0.95, 0x6b4a2f, true);
      spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0: y1, y1: top, wall: 0xe9eef3, floor: null, ceil: 0xfafafa, door: null, b });
      // bedroom
      piece(F, spec, 'bed', hl - 1.3, 1.25, y1, '+d', 0x5d8aa8);
      piece(F, spec, 'nightstand', hl - 2.45, 0.35, y1, '+d');
      piece(F, spec, 'wardrobe', -hl + 0.95, 0.4, y1, '+d');
      piece(F, spec, 'lamp', -hl + 0.4, D - 2.0, y1);
      piece(F, spec, 'desk', 0.4, 0.45, y1, '+d');
      lamp(0, D * 0.4, top - 0.03);
    }
  } else if (b.interior === 'villa') {
    villaSpec(b, F, spec, piece, lamp, furn, C, y0);
  } else if (b.interior === 'library') {
    const H = Math.min(5.2, b.h);
    spec.door = { face: b.face, w: 2.4, h: 2.8 };
    shellColliders(b, y0 + H, spec.door, C);
    if (b.h > H) C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, y0 + H, y0 + b.h));
    spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + H, wall: 0xf0e6d2, floor: 0x9c6b43, ceil: 0xf7f3ea, door: spec.door, b });
    // librarian's desk by the entrance
    piece(F, spec, 'desk_reception', hl - 2.4, 2.2, y0, '+d');
    spec.counter = { pt: F.pt(hl - 2.4, 1.1), keeper: F.pt(hl - 2.4, 3.0), yaw: Math.atan2(F.fx, F.fz), y: y0 };
    // rows of tall bookcases (both faces) along the back half
    for (let a = -hl + 1.2; a < hl - 0.8; a += 1.05) {
      for (let d = Math.max(5.5, D * 0.45); d < D - 1.2; d += 2.6) { piece(F, spec, 'bookcase', a, d, y0, '+d'); piece(F, spec, 'bookcase', a, d + 0.38, y0, '-d'); }
    }
    for (let a = -hl + 1.0; a < hl - 0.8; a += 1.05) piece(F, spec, 'bookcase', a, D - 0.25, y0, '-d');
    // reading tables, armchairs, rugs and plants at the front
    for (let a = -hl + 2.2; a < hl - 5; a += 3.4) { piece(F, spec, 'table', a, Math.min(3.4, D * 0.3), y0, '+d'); }
    piece(F, spec, 'rug', -hl + 2.4, 1.4, y0, '+d', 0x2e5d8a, false);
    piece(F, spec, 'armchair', -hl + 1.6, 1.2, y0, '+a', 0x7a3b2e); piece(F, spec, 'armchair', -hl + 3.2, 1.2, y0, '-a', 0x7a3b2e);
    piece(F, spec, 'plant', -hl + 0.45, 0.45, y0); piece(F, spec, 'plant', hl - 0.45, 0.45, y0);
    for (let a = -hl + 3; a < hl; a += 6) for (let d = 2.5; d < D; d += 5) lamp(a, d, y0 + H - 0.03);
  } else if (b.interior === 'hall' && (b.police || b.hospital)) {
    apartmentSpec(b, F, spec, piece, lamp, furn, { kind: b.police ? 'police' : 'hospital' });
  } else if (b.interior === 'hall') {
    const H = Math.min(b.h, 7);
    spec.door = { face: b.face, w: 3.0, h: 3.2 };
    shellColliders(b, y0 + H, spec.door, C);
    if (b.h > H) C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, y0 + H, y0 + b.h));
    spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + H, wall: 0xe6e1d6, floor: 0xcfc8bb, ceil: 0xf2f2f2, door: spec.door, b });
    furn(-2, 2, D * 0.55, D * 0.55 + 1, y0, y0 + 1.1, 0x5a6e7f); // info desk
    spec.counter = { pt: F.pt(0, D * 0.55 - 0.9), keeper: F.pt(0, D * 0.55 + 1.7), yaw: Math.atan2(F.fx, F.fz), y: y0 };
    for (let a = -hl + 4; a < hl - 3; a += 6) for (const dd of [D * 0.25, D * 0.8]) {
      if (dd < 2 || dd > D - 1.5) continue;
      furn(a - 0.3, a + 0.3, dd - 0.3, dd + 0.3, y0, y0 + H, 0xd8d2c6); // pillars
    }
    for (let a = -hl + 3; a < hl - 4; a += 5) piece(F, spec, 'bench', a, D * 0.4, y0, '+d');
    for (let a = -hl + 3; a < hl; a += 7) for (let d = 3; d < D; d += 7) lamp(a, d, y0 + H - 0.03);
  } else if (b.interior === 'workshop') {
    workshopSpec(b, F, spec, piece, lamp, furn);
  } else if (b.interior === 'bank') {
    bankSpec(b, F, spec, piece, lamp, furn);
  } else if (b.interior === 'apartment' || b.interior === 'tower') {
    apartmentSpec(b, F, spec, piece, lamp, furn);
  } else if (b.interior === 'terminal') {
    terminalSpec(b, F, spec, piece, lamp, furn);
  } else if (b.interior === 'hangar') {
    hangarSpec(b, F, spec, piece, lamp, furn);
  } else if (b.interior === 'ctower') {
    ctowerSpec(b, F, spec, piece, lamp, furn);
  } else if (b.interior === 'mall') {
    const H1 = 5, top = y0 + b.h - 0.5;
    spec.door = { face: b.face, w: 4, h: 3.4 };
    shellColliders(b, top, spec.door, C);
    C.push(colFromRect(F.rect(-hl, hl, 0, D), top, top + 0.5, 'slab'));
    spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: top, wall: 0xeeeae2, floor: 0xe4ddd0, ceil: 0xfafafa, door: spec.door, b });
    const ym = y0 + H1, dm = D / 2;
    // mezzanine (back half) + central staircase
    const mz = F.rect(-hl, hl, dm, D);
    spec.surfaces.push(makeSurface(mz[0], mz[1], mz[2], mz[3], ym));
    spec.slabs.push({ rect: mz, y: ym, color: 0xe4ddd0, under: 0xf5f5f5 });
    C.push(colFromRect(mz, ym - 0.3, ym - 0.02, 'slab'));
    const sr = F.rect(-1.8, 1.8, dm - H1 / 0.6, dm);
    const pa = F.pt(0, dm - H1 / 0.6), pb = F.pt(0, dm);
    const axis = F.depthAxis, startMin = axis === 'x' ? pa[0] < pb[0] : pa[1] < pb[1];
    spec.surfaces.push(makeSurface(sr[0], sr[1], sr[2], sr[3], startMin ? y0 : ym, startMin ? ym : y0, axis));
    spec.stairs.push({ rect: sr, y0, y1: ym, axis, startMin, color: 0xbdb5a6 });
    // glass railing along the mezzanine edge (open at the stairs)
    furn(-hl, -1.8, dm - 0.1, dm, ym, ym + 1.0, 0xbfd9e6, true, 'glass');
    furn(1.8, hl, dm - 0.1, dm, ym, ym + 1.0, 0xbfd9e6, true, 'glass');
    // shop units along the back wall on both levels, with signs
    const names = ['חנות בגדים', 'נעלי הצעד', 'אלקטרו פלוס', 'תכשיטי אור', 'צעצועי קשת', 'ספרים ועוד', 'בורגר חוף', 'גלידת שקיעה'];
    let k = 0;
    for (const [ya, yb] of [[y0, y0 + H1 - 0.4], [ym, top - 1]]) {
      for (let a = -hl + 1; a + 7 < hl; a += 8.5) {
        furn(a, a + 7, D - 3, D, ya, yb, [0xd7c4a3, 0xb7c9d6, 0xd6b7b7, 0xc6d6b7][k % 4]);
        const [x, z] = F.pt(a + 3.5, D - 3.05);
        spec.signs.push({ x, y: yb - 1.0, z, nx: F.fx, nz: F.fz, w: 4, name: names[k % names.length] });
        k++;
      }
    }
    // benches and planters on the ground floor
    for (let a = -hl + 4; a < hl - 4; a += 9) { piece(F, spec, 'bench', a + 1, 3.3, y0, '+d'); piece(F, spec, 'plant', a + 3.5, 3.5, y0); }
    for (let a = -hl + 4; a < hl; a += 8) for (const d of [3, dm - 2, dm + 3, D - 5]) lamp(a, d, d < dm ? top - 0.03 : ym - 0.33);
  }
  b._spec = spec;
  return spec;
}

// --------------------------------------------------------------------------- airport terminal
// Check-in hall with islands, agents and baggage belts; flight boards; café, duty free and fashion shops with counters;
// restrooms; baggage-claim carousel; gate lounge with rows of seats facing a glass wall over the apron.
function terminalSpec(b, F, spec, piece, lamp, furn) {
  const C = spec.colliders, y0 = CURB_H, L = F.L, D = F.D, hl = L / 2, H = 12;
  spec.door = { face: b.face, w: 8, h: 3.4 };
  shellColliders(b, y0 + H, spec.door, C);
  C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, y0 + H, y0 + b.h));
  C.push(colFromRect(F.rect(-hl, hl, 0, D), y0 + H - 0.2, y0 + H, 'slab'));
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + H, wall: 0xeef0f2, floor: 0xd9dcde, ceil: 0xf4f5f6, door: spec.door, b, glassBack: true });
  spec.counters = []; spec.staff = []; spec.belts = []; spec.boards = []; spec.wander = { points: [], n: 18 };
  const sign = (a, d, y, w, name, back = false) => { const [x, z] = F.pt(a, d); spec.signs.push({ x, y, z, nx: back ? -F.fx : F.fx, nz: back ? -F.fz : F.fz, w, name }); };
  const wp = (a, d) => spec.wander.points.push(F.pt(a, d));
  // structural columns
  for (let a = -hl + 15; a < hl - 5; a += 25) for (const d of [16, 33]) furn(a - 0.4, a + 0.4, d - 0.4, d + 0.4, y0, y0 + H, 0xdfe2e5);
  // check-in islands
  ['A', 'B', 'C'].forEach((n, i) => {
    const ac = -55 + i * 40;
    furn(ac - 7, ac + 7, 9.6, 10.4, y0, y0 + 1.05, 0x5b6876);                 // counter
    furn(ac - 7.1, ac + 7.1, 9.55, 10.45, y0 + 1.05, y0 + 1.1, 0xe0e3e6, false);
    furn(ac - 7, ac + 7, 12.0, 12.8, y0, y0 + 0.55, 0x2a2d31);                 // baggage belt
    spec.belts.push({ path: [F.pt(ac - 7, 12.4), F.pt(ac + 7, 12.4)], y: y0 + 0.55, loop: false });
    furn(ac - 7, ac + 7, 13.0, 13.2, y0, y0 + 2.6, 0x9aa3ad);                  // partition behind the belt
    for (let k = -2; k <= 2; k += 2) {
      spec.staff.push({ pt: F.pt(ac + k * 2.2, 11.2), yaw: Math.atan2(F.fx, F.fz), y: y0 });
      piece(F, spec, 'chair', ac + k * 2.2, 11.4, y0, '-d', 0x333333, false);
    }
    sign(ac, 9.5, y0 + 3.4, 5, 'צ׳ק-אין');
    wp(ac - 4, 6); wp(ac + 4, 6);
  });
  // flight information boards
  for (const a of [-80, 70]) spec.boards.push({ ...Object.fromEntries([['x', F.pt(a, 15.6)[0]], ['z', F.pt(a, 15.6)[1]]]), y: y0 + 4.2, w: 9, h: 4.4, nx: F.fx, nz: F.fz });
  // café
  const cafe = -75;
  furn(cafe - 6, cafe + 2, 26, 27, y0, y0 + 1.05, 0x7a5233);
  spec.counters.push({ pt: F.pt(cafe - 2, 25), keeper: F.pt(cafe - 2, 27.8), yaw: Math.atan2(F.fx, F.fz), y: y0, name: 'קפה טרמינל' });
  sign(cafe - 2, 25.9, y0 + 3.2, 5, 'קפה טרמינל');
  for (let i = 0; i < 3; i++) { piece(F, spec, 'table', cafe - 6 + i * 3.6, 21.5, y0, '+d'); }
  wp(cafe, 22);
  // duty free + fashion
  const shop = (ac, name, colors) => {
    furn(ac - 6, ac + 6, 27.5, 28, y0, y0 + 2.4, 0x8f98a2);
    for (let k = -1; k <= 1; k++) furn(ac + k * 3.5 - 1.2, ac + k * 3.5 + 1.2, 21.5, 22.2, y0, y0 + 1.6, colors[(k + 3) % colors.length]);
    furn(ac + 3, ac + 6, 25.2, 26, y0, y0 + 1.05, 0x5b6876);
    spec.counters.push({ pt: F.pt(ac + 4.5, 24.4), keeper: F.pt(ac + 4.5, 26.6), yaw: Math.atan2(F.fx, F.fz), y: y0, name });
    sign(ac, 27.4, y0 + 3.4, 6, name);
    wp(ac, 20);
  };
  shop(-45, 'דיוטי פרי', [0xc0392b, 0x8e44ad, 0x2e86c1]);
  shop(-20, 'חנות בגדים', [0x27ae60, 0xf1c40f, 0xe67e22]);
  // restrooms (real room with a door and stalls)
  const ra0 = 52, ra1 = 68;
  const wallR = (a0, a1, d0, d1) => { const r = F.rect(a0, a1, d0, d1); spec.boxes.push(boxFromRect(r, y0, y0 + 3.2, 0xd5e1ea, 'wall')); C.push(colFromRect(r, y0, y0 + 3.2)); };
  wallR(ra0, ra0 + 0.15, 20, 29); wallR(ra1 - 0.15, ra1, 20, 29); wallR(ra0, ra1, 28.85, 29);
  wallR(ra0, 58.5, 20, 20.15); wallR(61.5, ra1, 20, 20.15);
  spec.boxes.push(boxFromRect(F.rect(ra0, ra1, 20, 29), y0 + 3.2, y0 + 3.3, 0xf2f2f2, 'wall'));
  for (let k = 0; k < 4; k++) { const a = ra0 + 1 + k * 3.6; furn(a, a + 0.08, 25.5, 28.8, y0, y0 + 2.1, 0x7f8c8d); furn(a + 0.6, a + 1.4, 28.2, 28.8, y0, y0 + 0.45, 0xffffff); }
  for (let k = 0; k < 3; k++) furn(ra0 + 2 + k * 4, ra0 + 3.2 + k * 4, 20.2, 20.7, y0 + 0.8, y0 + 0.95, 0xffffff);
  sign(60, 19.9, y0 + 3.6, 4, 'שירותים');
  // baggage claim carousel (oval loop)
  const cx = 30, cd = 36, cr = 2.2, cl = 6;
  furn(cx - cl, cx + cl, cd - cr, cd + cr, y0, y0 + 0.45, 0x2a2d31);
  furn(cx - cl + 0.6, cx + cl - 0.6, cd - cr + 0.6, cd + cr - 0.6, y0 + 0.45, y0 + 0.9, 0x9aa3ad);
  const loop = [];
  for (let i = 0; i < 24; i++) { const t = i / 24 * Math.PI * 2; loop.push(F.pt(cx + Math.cos(t) * (cl - 0.4), cd + Math.sin(t) * (cr - 0.35))); }
  spec.belts.push({ path: loop, y: y0 + 0.45, loop: true });
  sign(cx, cd - cr - 0.2, y0 + 3.4, 5, 'מסוע מזוודות');
  wp(cx, cd - 4); wp(cx - 8, cd);
  // gate lounge: seat rows facing the glass wall, gate desks and signs
  [-60, 0, 60].forEach((ga, i) => {
    for (const d of [41, 44]) for (const o of [-7, -3.5, 3.5, 7]) piece(F, spec, 'seatrow', ga + o, d, y0, '+d', [0x2e5d8a, 0x8a2e3b, 0x2e8a5d][i]);
    furn(ga + 10, ga + 13, 46.5, 47.4, y0, y0 + 1.05, 0x5b6876);
    spec.staff.push({ pt: F.pt(ga + 11.5, 48.1), yaw: Math.atan2(F.fx, F.fz), y: y0 });
    sign(ga + 11.5, 47.5, y0 + 3.2, 3.2, `שער ${i + 1}`);
    wp(ga, 38); wp(ga + 9, 45);
  });
  // plants and benches near the entrance
  for (const a of [-30, 30]) { piece(F, spec, 'bench', a, 3, y0, '+d'); piece(F, spec, 'plant', a + 3, 2.5, y0); }
  for (let a = -hl + 6; a < hl; a += 12) for (const d of [5, 17, 30, 42]) lamp(a, d, y0 + H - 0.05);
  for (const a of [-20, 0, 20]) wp(a, 3);
  // taxi drivers waiting at the kerb outside
  spec.outdoor = [];
  for (let k = 0; k < 3; k++) { const [x, z] = [-343 + k * 14, 509.2]; spec.outdoor.push({ pt: [x, z], yaw: Math.PI, y: 0 }); }
}

function hangarSpec(b, F, spec, piece, lamp, furn) {
  const C = spec.colliders, y0 = CURB_H, L = F.L, D = F.D, hl = L / 2, H = 20;
  spec.door = { face: b.face, w: 46, h: 16 };
  shellColliders(b, y0 + H, spec.door, C);
  C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, y0 + H, y0 + b.h));
  C.push(colFromRect(F.rect(-hl, hl, 0, D), y0 + H - 0.2, y0 + H, 'slab'));
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + H, wall: 0xc9ced3, floor: 0x9aa0a6, ceil: 0xb8bec4, door: spec.door, b });
  const [cx, cz] = F.pt(0, D * 0.5);
  spec.plane = { x: cx, z: cz, heading: Math.atan2(F.fx, F.fz) };   // a parked airliner in maintenance
  C.push(colFromRect(F.rect(-2.2, 2.2, D * 0.5 - 19, D * 0.5 + 19), 0, 5.5), colFromRect(F.rect(-17, 17, D * 0.5 - 2, D * 0.5 + 1.5), 2.2, 3.4));
  for (const a of [-hl + 4, hl - 4]) for (let d = 6; d < D - 4; d += 9) furn(a - 1, a + 1, d - 0.5, d + 0.5, y0, y0 + 1.2, 0xd35400);
  furn(-hl + 1, -hl + 7, D - 3, D - 1, y0, y0 + 2.2, 0x5b6876);
  piece(F, spec, 'desk', hl - 6, D - 3, y0, '-d');
  spec.counters = []; spec.staff = [{ pt: F.pt(hl - 6, D - 2), yaw: Math.atan2(F.fx, F.fz), y: y0 }];
  for (let a = -hl + 8; a < hl; a += 16) for (let d = 8; d < D; d += 14) lamp(a, d, y0 + H - 0.05);
}

// control tower: lobby + elevator straight up to the glass cab with radar consoles
function ctowerSpec(b, F, spec, piece, lamp, furn) {
  const C = spec.colliders, y0 = CURB_H, L = F.L, D = F.D, hl = L / 2;
  const top = y0 + b.h - 4.2;
  spec.door = { face: b.face, w: 1.8, h: 2.6 };
  shellColliders(b, y0 + b.h, spec.door, C);
  C.push(colFromRect(F.rect(-hl, hl, 0, D), y0 + b.h - 0.4, y0 + b.h, 'slab'));
  const sa0 = hl - 2.6, sd0 = D / 2 - 1.4, sd1 = D / 2 + 1.4;
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + 3.6, wall: 0xe6e1d6, floor: 0xc8c2b6, ceil: 0xf2f2f2, door: spec.door, b });
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0: top, y1: y0 + b.h - 0.4, wall: 0xdfe5ea, floor: null, ceil: 0xf2f2f2, door: null, b, glassAll: true });
  // lobby ceiling and cab floor (with the shaft opening)
  for (const [y, r] of [[y0 + 3.6, null], [top, true]]) {
    for (const rr of [F.rect(-hl, sa0, 0, D), F.rect(sa0, hl, 0, sd0), F.rect(sa0, hl, sd1, D)]) {
      if (r) { spec.surfaces.push(makeSurface(rr[0], rr[1], rr[2], rr[3], y)); spec.slabs.push({ rect: rr, y, color: 0x6b7480, under: 0xf2f2f2 }); }
      else spec.slabs.push({ rect: rr, y: y + 0.25, color: 0xf2f2f2, under: 0xf2f2f2 });
      C.push(colFromRect(rr, y - 0.25, y - 0.02, 'slab'));
    }
  }
  // the solid core between lobby and cab (only the shaft runs through it)
  C.push(colFromRect(F.rect(-hl, sa0, 0, D), y0 + 3.6, top - 0.3));
  const floors = [y0, top];
  const wallBox = (a0, a1, d0, d1, ya, yb) => { const r = F.rect(a0, a1, d0, d1); spec.boxes.push(boxFromRect(r, ya, yb, 0xb8b2a6, 'wall')); C.push(colFromRect(r, ya, yb)); };
  // shaft: full-height side walls, front wall with a door opening at each served floor
  const yTopShaft = top + 3.2;
  wallBox(sa0, hl, sd0 - 0.07, sd0 + 0.07, y0, yTopShaft); wallBox(sa0, hl, sd1 - 0.07, sd1 + 0.07, y0, yTopShaft);
  wallBox(sa0 - 0.07, sa0 + 0.07, sd0, D / 2 - 0.6, y0, yTopShaft); wallBox(sa0 - 0.07, sa0 + 0.07, D / 2 + 0.6, sd1, y0, yTopShaft);
  wallBox(sa0 - 0.07, sa0 + 0.07, D / 2 - 0.6, D / 2 + 0.6, y0 + 2.3, top);
  wallBox(sa0 - 0.07, sa0 + 0.07, D / 2 - 0.6, D / 2 + 0.6, top + 2.3, yTopShaft);
  furn(-2, 1, 1.5, 2.3, y0, y0 + 1.05, 0x5a6e7f);
  spec.staff = [{ pt: F.pt(-0.5, 3), yaw: Math.atan2(F.fx, F.fz), y: y0 }];
  // cab: consoles along the windows, controllers and radar screens
  furn(-hl + 0.3, hl - 3, 0.3, 1.1, top, top + 0.95, 0x3b4148);
  furn(-hl + 0.3, -hl + 1.1, 1.1, D - 0.3, top, top + 0.95, 0x3b4148);
  for (const a of [-3, 0, 3]) { furn(a - 0.6, a + 0.6, 0.5, 0.55, top + 0.95, top + 1.5, 0x1d4f2a, true, 'lamp'); piece(F, spec, 'chair', a, 1.7, top, '-d', 0x222222, false); }
  spec.staff.push({ pt: F.pt(-3, 1.75), yaw: Math.atan2(F.fx, F.fz), y: top, sit: true }, { pt: F.pt(3, 1.75), yaw: Math.atan2(F.fx, F.fz), y: top, sit: true });
  lamp(0, D / 2, y0 + 3.55); lamp(-2, D / 2, y0 + b.h - 0.45);
  const [rx, rz] = [-F.fz, F.fx];
  const ldoors = floors.map((y) => { const c = colFromRect(F.rect(sa0 - 0.08, sa0 + 0.08, D / 2 - 0.6, D / 2 + 0.6), y, y + 2.3, 'ldoor'); C.push(c); return c; });
  spec.floors = floors;
  spec.elevator = {
    floors, ldoors, cabin: F.rect(sa0 + 0.12, hl - 0.05, sd0 + 0.1, sd1 - 0.1), shaft: F.rect(sa0, hl, sd0, sd1),
    doorPt: F.pt(sa0 - 0.9, D / 2), doorCenter: F.pt(sa0, D / 2), insidePt: F.pt((sa0 + hl) / 2, D / 2),
    out: [-rx, -rz], lat: [-F.fx, -F.fz], width: 1.2, height: 2.3, labels: ['לובי', 'חדר פיקוח'],
  };
}

// --------------------------------------------------------------------------- garage workshop (car customisation)
// A real workshop you drive into: a turntable bay in the middle (your car goes there for paint, rims, body kits and
// tuning), a two-post lift with a car on it, tool walls, red tool chests, tyre racks, a workbench, a paint booth,
// a reception counter (repairs) and mechanics. Turntable, tyres, drums and the lifted car are 3D objects added by
// the garage system (game/tuning.js).
function workshopSpec(b, F, spec, piece, lamp, furn) {
  const C = spec.colliders, y0 = CURB_H, L = F.L, D = F.D, hl = L / 2;
  const H = Math.min(b.h - 0.3, 7);
  spec.door = { face: b.face, w: 6.0, h: 4.2 };
  shellColliders(b, y0 + H, spec.door, C);
  if (b.h > H) C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, y0 + H, y0 + b.h));
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: y0 + H, wall: 0xd9dbdd, floor: 0x7d8186, ceil: 0xe9ebec, door: spec.door, b });
  const yaw = Math.atan2(F.fx, F.fz);                    // facing out of the door
  const bayD = Math.min(D * 0.48, 12);
  // wall band (dark lower half), floor markings around the bay and the driving lane
  furn(-hl, hl, D - 0.06, D, y0, y0 + 1.2, 0x3b4148, false);
  for (const sx of [-1, 1]) furn(sx * hl - 0.03, sx * hl + 0.03, 0, D, y0, y0 + 1.2, 0x3b4148, false);
  const Y = 0xf2c230, mk = (a0, a1, d0, d1) => furn(a0, a1, d0, d1, y0 + 0.005, y0 + 0.015, Y, false);
  mk(-3.6, 3.6, bayD - 3.6, bayD - 3.45); mk(-3.6, 3.6, bayD + 3.45, bayD + 3.6); mk(-3.6, -3.45, bayD - 3.6, bayD + 3.6); mk(3.45, 3.6, bayD - 3.6, bayD + 3.6);
  for (let d = 0.5; d < bayD - 4; d += 1.6) { mk(-3.05, -2.95, d, d + 0.8); mk(2.95, 3.05, d, d + 0.8); }
  // two-post lift on the left with its arms (the raised car is added by the garage system)
  const la = -hl + 5.2;
  for (const sd of [-1.7, 1.7]) {
    furn(la - 1.75, la - 1.35, bayD + sd - 0.2, bayD + sd + 0.2, y0, y0 + 4.2, 0xc0392b);
    furn(la + 1.35, la + 1.75, bayD + sd - 0.2, bayD + sd + 0.2, y0, y0 + 4.2, 0xc0392b);
  }
  furn(la - 1.8, la + 1.8, bayD - 2.0, bayD - 1.4, y0 + 4.2, y0 + 4.4, 0x7a1f17, false);
  furn(la - 1.8, la + 1.8, bayD + 1.4, bayD + 2.0, y0 + 4.2, y0 + 4.4, 0x7a1f17, false);
  for (const sd of [-1.7, 1.7]) furn(la - 1.3, la + 1.3, bayD + sd - 0.08, bayD + sd + 0.08, y0 + 1.6, y0 + 1.7, 0x4a4f55, false, 'metal');
  // tool wall (pegboard + tools) along the back
  furn(-hl + 1, hl - 1, D - 0.12, D - 0.06, y0 + 1.25, y0 + 3.2, 0x5a5f66, false);
  for (let a = -hl + 1.4; a < hl - 1.4; a += 0.55) {
    const k = Math.floor((a + 50) * 3) % 4;
    furn(a, a + (k === 0 ? 0.06 : 0.04), D - 0.2, D - 0.13, y0 + 1.6 + (k % 2) * 0.6, y0 + 1.95 + (k % 2) * 0.6 + k * 0.1, [0xc9ced3, 0x2e86c1, 0xc0392b, 0x9aa0a6][k], false, 'metal');
  }
  // red tool chests with drawers
  for (const a of [hl - 7, hl - 5.2, -2.5, 2.5]) {
    furn(a - 0.8, a + 0.8, D - 1.0, D - 0.3, y0, y0 + 1.05, 0xb3261e);
    for (let k = 0; k < 4; k++) furn(a - 0.75, a + 0.75, D - 1.02, D - 1.0, y0 + 0.15 + k * 0.22, y0 + 0.17 + k * 0.22, 0x2a2a2a, false, 'metal');
  }
  // workbench with a vice + monitor, right side
  furn(hl - 1.0, hl - 0.3, D * 0.45, D * 0.45 + 3.2, y0, y0 + 0.92, 0x6b5a4a);
  furn(hl - 0.9, hl - 0.4, D * 0.45 + 0.4, D * 0.45 + 0.7, y0 + 0.92, y0 + 1.1, 0x3a3f45, false, 'metal');
  furn(hl - 0.7, hl - 0.55, D * 0.45 + 1.5, D * 0.45 + 2.1, y0 + 0.95, y0 + 1.35, 0x111418, false);
  furn(hl - 0.71, hl - 0.7, D * 0.45 + 1.55, D * 0.45 + 2.05, y0 + 1.0, y0 + 1.3, 0x2a5a8a, false, 'screen');
  // paint booth (back right): translucent curtains + bright lights
  const pa0 = hl - 9, pa1 = hl - 1.2, pd0 = D - 7.5, pd1 = D - 1.4;
  furn(pa0, pa0 + 0.05, pd0, pd1, y0, y0 + 3.4, 0xdfe9ef, true, 'glass');
  furn(pa0, pa1, pd0, pd0 + 0.05, y0 + 2.4, y0 + 3.4, 0xdfe9ef, false, 'glass');
  for (let a = pa0 + 1; a < pa1; a += 2) furn(a - 0.6, a + 0.6, (pd0 + pd1) / 2 - 0.1, (pd0 + pd1) / 2 + 0.1, y0 + 3.3, y0 + 3.36, 0xffffff, false, 'lamp');
  // reception counter by the door (repairs and quick services, as before)
  furn(hl - 4.8, hl - 1.2, 1.6, 2.3, y0, y0 + 1.05, 0x3a3f45);
  furn(hl - 4.8, hl - 1.2, 1.55, 2.35, y0 + 1.05, y0 + 1.1, 0xd8d2c8, false);
  spec.counter = { pt: F.pt(hl - 3, 1.0), keeper: F.pt(hl - 3, 3.0), yaw, y: y0 };
  // mechanics at work
  spec.staff = [{ pt: F.pt(hl - 1.7, D * 0.45 + 1.0), yaw: Math.atan2(-F.fz, F.fx), y: y0, mech: true }, { pt: F.pt(la + 2.4, bayD + 2.6), yaw: Math.atan2(F.fx, F.fz), y: y0, mech: true }];
  for (let a = -hl + 4; a < hl; a += 7) for (let d = 3; d < D; d += 6) lamp(a, d, y0 + H - 0.05);
  // garage props placed by the garage system
  spec.workshop = {
    bay: { pt: F.pt(0, bayD), y: y0, yaw }, lift: { pt: F.pt(la, bayD), y: y0 + 1.75, yaw },
    tires: [...Array(10)].map((_, i) => ({ pt: F.pt(-hl + 0.5, 3 + i * 0.36), y: y0 })), drums: [F.pt(hl - 0.7, D * 0.25), F.pt(hl - 1.4, D * 0.25), F.pt(hl - 0.7, D * 0.25 + 0.75)],
    out: [F.fx, F.fz], lat: [-F.fz, F.fx], y: y0, rect: F.rect(-hl, hl, 0, D),
  };
}

// --------------------------------------------------------------------------- banks
// Every bank: a lobby with customers and waiting seats, a teller counter with glass screens, staff desks with
// computers, a security room with a wall of camera monitors, and a big vault behind a thick wall with a round door
// (the door itself is animated by the heist system). Two banks have upper floors served by an elevator.
// Styles: classic (marble + columns, 2 floors), harbor (bright glass), local (small branch), gold (dark luxury, 3 floors).
function bankSpec(b, F, spec, piece, lamp, furn) {
  const C = spec.colliders, y0 = CURB_H, L = F.L, D = F.D, hl = L / 2, K = b.bank.style;
  const PAL = {
    classic: { wall: 0xebe2cf, floor: 0xd9d1c1, ceil: 0xf6f3ec, wood: 0x5e3f2a, accent: 0xb8964a, seat: 0x7a2e2e },
    harbor: { wall: 0xeaf0f3, floor: 0xc9d3da, ceil: 0xfafcfd, wood: 0xd9d3c7, accent: 0x2e86c1, seat: 0x2e5d8a },
    local: { wall: 0xf1e8d8, floor: 0xb58d64, ceil: 0xf7f4ee, wood: 0x7a5233, accent: 0x2e7d4f, seat: 0x2e7d4f },
    gold: { wall: 0x33302b, floor: 0xe6dcc4, ceil: 0x2a2825, wood: 0x2b211a, accent: 0xd4af37, seat: 0x1f1f1f },
  }[K];
  const nFl = K === 'classic' ? 2 : K === 'gold' ? 3 : 1;
  const H1 = K === 'local' ? 4.0 : K === 'harbor' ? 5.5 : 5.2, FH = 4.0;
  const floors = [y0]; for (let k = 1; k < nFl; k++) floors.push(y0 + H1 + (k - 1) * FH);
  const topIn = nFl > 1 ? floors[nFl - 1] + FH : y0 + H1;
  spec.door = { face: b.face, w: 2.6, h: 3.0 };
  spec.doors = [];
  shellColliders(b, topIn, spec.door, C);
  if (y0 + b.h > topIn + 0.3) C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, topIn, y0 + b.h + 1));
  else C.push(colFromRect(F.rect(-hl, hl, 0, D), topIn - 0.25, topIn, 'slab'));
  const WT = 0.16;
  const wallBox = (a0, a1, d0, d1, ya, yb, color = PAL.wall, mat = 'wall') => { const r = F.rect(a0, a1, d0, d1); spec.boxes.push(boxFromRect(r, ya, yb, color, mat)); C.push(colFromRect(r, ya, yb)); };
  // wall across (lateral) at depth dc with door openings [{a, w, door}]
  const wallA = (a0, a1, dc, ya, yb, gaps, color = PAL.wall) => {
    let a = a0;
    for (const g of [...gaps].sort((p, q) => p.a - q.a)) {
      if (g.a - g.w / 2 > a) wallBox(a, g.a - g.w / 2, dc - WT / 2, dc + WT / 2, ya, yb, color);
      wallBox(g.a - g.w / 2, g.a + g.w / 2, dc - WT / 2, dc + WT / 2, ya + 2.4, yb, color);
      if (g.door) { const col = colFromRect(F.rect(g.a - g.w / 2, g.a + g.w / 2, dc - 0.06, dc + 0.06), ya, ya + 2.15, 'door'); C.push(col); spec.doors.push({ hinge: F.pt(g.a - g.w / 2, dc), dir: [-F.fz, F.fx], w: g.w, y: ya, color: g.color || 0x5a4030, col }); }
      a = g.a + g.w / 2;
    }
    if (a1 > a) wallBox(a, a1, dc - WT / 2, dc + WT / 2, ya, yb, color);
  };
  const wallD = (d0, d1, ac, ya, yb, gaps = [], color = PAL.wall) => {
    let d = d0;
    for (const g of [...gaps].sort((p, q) => p.d - q.d)) {
      if (g.d - g.w / 2 > d) wallBox(ac - WT / 2, ac + WT / 2, d, g.d - g.w / 2, ya, yb, color);
      wallBox(ac - WT / 2, ac + WT / 2, g.d - g.w / 2, g.d + g.w / 2, ya + 2.4, yb, color);
      if (g.door) { const col = colFromRect(F.rect(ac - 0.06, ac + 0.06, g.d - g.w / 2, g.d + g.w / 2), ya, ya + 2.15, 'door'); C.push(col); spec.doors.push({ hinge: F.pt(ac, g.d - g.w / 2), dir: [-F.fx, -F.fz], w: g.w, y: ya, color: g.color || 0x5a4030, col }); }
      d = g.d + g.w / 2;
    }
    if (d1 > d) wallBox(ac - WT / 2, ac + WT / 2, d, d1, ya, yb, color);
  };
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: floors[1] ?? topIn, wall: PAL.wall, floor: PAL.floor, ceil: PAL.ceil, door: spec.door, b });
  const info = { style: K, floors, alarms: [], drawers: [], loot: [] };
  // ---- elevator (multi-storey banks) in the front-left corner, opening towards the lobby
  let sa1 = -hl;                                   // lateral end of the elevator shaft
  if (nFl > 1) {
    const sa0 = -hl, sw = 2.5, sd0 = 1.2, sd1 = sd0 + 2.6; sa1 = sa0 + sw;
    const yTop = topIn;
    wallBox(sa0, sa1, sd0 - WT / 2, sd0 + WT / 2, y0, yTop, 0xb8b2a6); wallBox(sa0, sa1, sd1 - WT / 2, sd1 + WT / 2, y0, yTop, 0xb8b2a6);
    for (const y of floors) {
      wallBox(sa1 - WT / 2, sa1 + WT / 2, sd0, (sd0 + sd1) / 2 - 0.6, y, y + (y === y0 ? H1 : FH), 0xb8b2a6);
      wallBox(sa1 - WT / 2, sa1 + WT / 2, (sd0 + sd1) / 2 + 0.6, sd1, y, y + (y === y0 ? H1 : FH), 0xb8b2a6);
      wallBox(sa1 - WT / 2, sa1 + WT / 2, (sd0 + sd1) / 2 - 0.6, (sd0 + sd1) / 2 + 0.6, y + 2.3, y + (y === y0 ? H1 : FH), 0xb8b2a6);
    }
    const ldoors = floors.map((y) => { const c = colFromRect(F.rect(sa1 - 0.08, sa1 + 0.08, (sd0 + sd1) / 2 - 0.6, (sd0 + sd1) / 2 + 0.6), y, y + 2.3, 'ldoor'); C.push(c); return c; });
    // upper floor slabs with the shaft opening
    for (let k = 1; k < nFl; k++) {
      const y = floors[k];
      for (const r of [F.rect(sa1, hl, 0, D), F.rect(-hl, sa1, 0, sd0), F.rect(-hl, sa1, sd1, D)]) {
        spec.surfaces.push(makeSurface(r[0], r[1], r[2], r[3], y));
        spec.slabs.push({ rect: r, y, color: PAL.floor, under: PAL.ceil });
        C.push(colFromRect(r, y - 0.25, y - 0.02, 'slab'));
      }
      spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0: y, y1: y + FH, wall: PAL.wall, floor: null, ceil: PAL.ceil, door: null, b });
    }
    const [rx, rz] = [-F.fz, F.fx];
    spec.floors = floors;
    spec.elevator = {
      floors, ldoors, cabin: F.rect(sa0 + 0.08, sa1 - 0.12, sd0 + 0.1, sd1 - 0.1), shaft: F.rect(sa0, sa1, sd0, sd1),
      doorPt: F.pt(sa1 + 0.9, (sd0 + sd1) / 2), doorCenter: F.pt(sa1, (sd0 + sd1) / 2), insidePt: F.pt((sa0 + sa1) / 2, (sd0 + sd1) / 2),
      out: [rx, rz], lat: [-F.fx, -F.fz], width: 1.2, height: 2.3,
      labels: K === 'gold' ? ['לובי', 'אבטחה', 'אוצר'] : ['לובי', 'הנהלה'],
    };
  }
  // ---- ground floor: lobby, teller counter, staff desks
  const dc = K === 'local' ? D * 0.46 : D * 0.42;       // counter line
  const dBack = K === 'local' ? D * 0.68 : D * 0.64;     // back partition (security + vault behind it)
  const yG = y0, HG = floors[1] ? floors[1] - y0 : H1;
  // marble columns (classic) / glass fins (harbor) / gold-trimmed pillars (gold)
  if (K !== 'local') for (let a = sa1 + 3; a < hl - 2; a += 6.5) for (const dd of [2.2, dc - 1.4]) {
    if (dd < 1.5) continue;
    furn(a - 0.35, a + 0.35, dd - 0.35, dd + 0.35, yG, yG + HG, K === 'gold' ? 0x1e1c19 : K === 'harbor' ? 0xdfe9ef : 0xf1ebdf, true, K === 'harbor' ? 'glass' : 'prop');
    if (K === 'gold') { furn(a - 0.38, a + 0.38, dd - 0.38, dd + 0.38, yG + 0.02, yG + 0.18, PAL.accent, false); furn(a - 0.38, a + 0.38, dd - 0.38, dd + 0.38, yG + HG - 0.25, yG + HG - 0.05, PAL.accent, false); }
  }
  // waiting area, plants, rug, info desk
  const aL = sa1 + 1.5;
  piece(F, spec, 'rug', (aL + hl) / 2 - 1, dc * 0.45, yG, '+d', K === 'gold' ? 0x5a1f1f : K === 'classic' ? 0x7a2e2e : 0x2e5d8a, false);
  for (let a = aL + 1.5; a < hl - 5; a += 3.6) piece(F, spec, 'seatrow', a, Math.max(2.2, dc * 0.5), yG, '+d', PAL.seat);
  piece(F, spec, 'plant', aL, 0.7, yG); piece(F, spec, 'plant', hl - 0.6, 0.7, yG);
  if (K !== 'local') { piece(F, spec, 'desk_reception', hl - 2.4, 1.9, yG, '+d'); (spec.staff ||= []).push({ pt: F.pt(hl - 2.4, 2.8), yaw: Math.atan2(F.fx, F.fz), y: yG }); }
  // the heist starts at the entrance
  info.start = { pt: F.pt(0, 1.4), y: yG };
  // local frame so the heist can tell where the player is (lobby / behind the counter / back rooms)
  // teller counter across the hall, glass screens above it, a gate at the right end to walk behind
  const ca0 = aL - 0.5, ca1 = hl - 1.8;
  info.frame = { o: F.pt(0, 0), f: [F.fx, F.fz], r: [-F.fz, F.fx], dc, ca0, ca1, hl, D };
  furn(ca0, ca1, dc, dc + 0.8, yG, yG + 1.08, PAL.wood);
  furn(ca0, ca1, dc - 0.05, dc + 0.85, yG + 1.08, yG + 1.14, K === 'gold' ? PAL.accent : 0xd8d2c8, false);
  furn(ca0, ca1, dc + 0.36, dc + 0.42, yG + 1.14, yG + 2.1, 0xcfe3ef, true, 'glass');
  const nT = Math.max(2, Math.min(5, Math.floor((ca1 - ca0) / 3)));
  spec.counters = [];
  for (let i = 0; i < nT; i++) {
    const a = ca0 + (i + 0.5) * (ca1 - ca0) / nT;
    furn(a - 0.35, a + 0.35, dc + 0.45, dc + 0.75, yG + 1.14, yG + 1.5, 0x111418);      // teller monitor
    furn(a - 0.32, a + 0.32, dc + 0.44, dc + 0.45, yG + 1.17, yG + 1.47, 0x2a5a8a, false, 'screen');
    spec.counters.push({ pt: F.pt(a, dc - 0.6), keeper: F.pt(a, dc + 1.4), yaw: Math.atan2(F.fx, F.fz), y: yG });
    info.drawers.push({ pt: F.pt(a, dc + 1.15), y: yG, pile: { pt: F.pt(a + 0.62, dc + 0.62), y: yG + 1.14, h: 0.1, yaw: Math.atan2(F.fx, F.fz), kind: 'drawer' } });   // cash by the till, behind the glass
  }
  // staff desks with computers behind the counter
  for (let a = ca0 + 1.6; a < ca1 - 0.5 && dBack - dc > 4; a += 3.4) {
    piece(F, spec, 'desk', a, dc + 2.9, yG, '-d');
    (spec.staff ||= []).push({ pt: F.pt(a, dc + 2.9 - 0.72), yaw: Math.atan2(-F.fx, -F.fz) + Math.PI, y: yG, sit: true });
  }
  // ---- back partition: security room (left) and vault room (right) behind it
  const vw = K === 'gold' ? 0 : Math.min(L * 0.5, K === 'local' ? 7 : 11);   // vault room width (gold: the vault is upstairs)
  const secW = K === 'local' ? 4.2 : 5.2;
  const secA0 = -hl, secA1 = -hl + secW;
  const vA1 = hl, vA0 = hl - vw;
  const gaps = [{ a: (secA0 + secA1) / 2 + 0.6, w: 1.1, door: true, color: 0x3a3f45 }];
  if (vw) gaps.push({ a: (vA0 + vA1) / 2, w: 2.4 });
  if (vw && vA0 - secA1 > 3) gaps.push({ a: (secA1 + vA0) / 2, w: 1.1, door: true });   // staff room
  if (!vw) gaps.push({ a: 0, w: 1.1, door: true });
  wallA(-hl, hl, dBack, yG, yG + HG, gaps);
  if (vw) wallD(dBack, D, vA0, yG, yG + HG);
  wallD(dBack, D, secA1, yG, yG + HG);
  const secRoom = (a0, a1, d0, d1, y, h) => {
    // camera monitors on the back wall, console desk, chair, server rack
    for (let r = 0; r < 2; r++) for (let c = 0; c < 3; c++) {
      const aa = a0 + 0.6 + c * ((a1 - a0 - 1.2) / 3), yy = y + 1.25 + r * 0.62;
      furn(aa, aa + (a1 - a0 - 1.2) / 3 - 0.08, d1 - 0.12, d1 - 0.04, yy, yy + 0.55, 0x0d1014, false);
      furn(aa + 0.04, aa + (a1 - a0 - 1.2) / 3 - 0.12, d1 - 0.13, d1 - 0.12, yy + 0.04, yy + 0.51, [0x3c6e5a, 0x3a5a7a, 0x5a6a7a][(r + c) % 3], false, 'screen');
    }
    furn(a0 + 0.4, a1 - 0.4, d1 - 1.3, d1 - 0.7, y, y + 0.78, 0x2c3036);
    piece(F, spec, 'chair', (a0 + a1) / 2, d1 - 1.75, y, '+d', 0x1f1f1f, false);
    furn(a0 + 0.1, a0 + 0.7, d0 + 0.3, d0 + 1.0, y, y + 2.0, 0x1b1d22);
    for (let k = 0; k < 6; k++) furn(a0 + 0.12, a0 + 0.13, d0 + 0.35, d0 + 0.95, y + 0.3 + k * 0.28, y + 0.36 + k * 0.28, k % 2 ? 0x4cff8a : 0xff4c4c, false, 'lamp');
    (spec.staff ||= []).push({ pt: F.pt((a0 + a1) / 2, d1 - 1.75), yaw: Math.atan2(-F.fx, -F.fz), y, sit: true, guard: true });
    lamp((a0 + a1) / 2, (d0 + d1) / 2, y + h - 0.05);
    return { pt: F.pt((a0 + a1) / 2, d1 - 1.4), y };
  };
  const vaultRoom = (a0, a1, d0, d1, y, h, big) => {
    // thick steel walls around the vault, a round opening facing the corridor; deposit boxes + money inside
    const vd0 = d0 + 2.4, va = (a0 + a1) / 2, T2 = 0.5, steel = 0x5b6168;
    wallBox(a0 + 0.3, va - 1.25, vd0, vd0 + T2, y, y + h, steel, 'metal');
    wallBox(va + 1.25, a1 - 0.3, vd0, vd0 + T2, y, y + h, steel, 'metal');
    wallBox(va - 1.25, va + 1.25, vd0, vd0 + T2, y + 2.7, y + h, steel, 'metal');
    wallBox(a0 + 0.3, a0 + 0.3 + T2, vd0, d1, y, y + h, steel, 'metal');
    wallBox(a1 - 0.3 - T2, a1 - 0.3, vd0, d1, y, y + h, steel, 'metal');
    // frame around the door
    furn(va - 1.35, va + 1.35, vd0 - 0.08, vd0, y + 2.6, y + 2.85, 0x8a9096, false, 'metal');
    const doorCol = colFromRect(F.rect(va - 1.25, va + 1.25, vd0, vd0 + T2), y, y + 2.7, 'vaultdoor'); C.push(doorCol);
    // inside: walls of safe-deposit boxes, money on pallets, gold bars on a table
    const ia0 = a0 + 0.3 + T2, ia1 = a1 - 0.3 - T2;
    for (const side of [ia0, ia1 - 0.4]) for (let r = 0; r < 5; r++) for (let c = 0; c < Math.floor((d1 - vd0 - 1.2) / 0.5); c++) {
      const dd = vd0 + T2 + 0.4 + c * 0.5, yy = y + 0.3 + r * 0.42;
      furn(side, side + 0.4, dd, dd + 0.46, yy, yy + 0.38, (r + c) % 2 ? 0x9aa0a6 : 0x8b9197, false, 'metal');
    }
    const loot = [];
    const nP = big ? 3 : 2;
    for (let i = 0; i < nP; i++) {
      const la = ia0 + 1.4 + i * ((ia1 - ia0 - 2.8) / Math.max(1, nP - 1)), ld = (vd0 + d1) / 2 + 0.4;
      furn(la - 0.6, la + 0.6, ld - 0.4, ld + 0.4, y, y + 0.15, 0x7a5a33);                                // pallet
      // the money on the pallet is a separate object (it vanishes into your bag when you take it)
      loot.push({ pt: F.pt(la, ld - 0.9), y, pile: { pt: F.pt(la, ld), y: y + 0.15, h: big ? 0.8 : 0.55, yaw: Math.atan2(F.fx, F.fz), kind: 'cash' } });
    }
    if (big || K === 'classic') {
      const ga = va, gd = d1 - 0.8;
      furn(ga - 0.9, ga + 0.9, gd - 0.35, gd + 0.35, y, y + 0.8, 0x2b2b2b);
      loot.push({ pt: F.pt(ga, gd - 0.9), y, gold: true, pile: { pt: F.pt(ga, gd), y: y + 0.8, h: 0.1, yaw: Math.atan2(F.fx, F.fz), kind: 'gold' } });
    }
    lamp(va, (vd0 + d1) / 2, y + h - 0.05); lamp(va, d0 + 1.0, y + h - 0.05);
    info.alarms.push({ pt: F.pt(va, vd0 - 0.2), y: y + 2.9 });
    // inner bar gate across the vault (opened with a code at its keypad) between the door and the money
    // set back from the door (room to walk in after it opens), in front of the money; keypad in the middle of the bars
    const ldMin = (vd0 + d1) / 2 + 0.4 - 0.9;                     // where you stand to take the nearest money
    const gd = Math.max(vd0 + T2 + 0.9, Math.min(vd0 + T2 + 2.3, ldMin - 0.9)), gh = Math.min(h - 0.1, 2.6);
    const gateCol = colFromRect(F.rect(ia0, ia1, gd - 0.06, gd + 0.06), y, y + gh, 'vaultgate'); C.push(gateCol);
    const gate = { p0: F.pt(ia0, gd), p1: F.pt(ia1, gd), y, h: gh, col: gateCol, pad: F.pt(va, gd - 0.75), padWall: F.pt(va, gd - 0.08) };
    return { center: F.pt(va, vd0 + T2 / 2), hingeA: va - 1.25, d: vd0, y, col: doorCol, out: [F.fx, F.fz], lat: [-F.fz, F.fx], loot, outside: F.pt(va, vd0 - 1.6), gate };
  };
  // security room on the ground floor (harbor, local), manager's office upstairs (classic), security upstairs (gold)
  if (K === 'harbor' || K === 'local') info.security = secRoom(secA0, secA1, dBack, D, yG, HG);
  else { piece(F, spec, 'desk', (secA0 + secA1) / 2, D - 1.5, yG, '-d'); piece(F, spec, 'bookcase', secA0 + 0.6, dBack + 0.4, yG, '+d'); lamp((secA0 + secA1) / 2, (dBack + D) / 2, yG + HG - 0.05); }
  if (vw) info.vault = vaultRoom(vA0, vA1, dBack, D, yG, HG, false);
  // middle back room: staff kitchen / archive
  if (vw && vA0 - secA1 > 3) { piece(F, spec, 'table', (secA1 + vA0) / 2, (dBack + D) / 2, yG, '+d'); piece(F, spec, 'bookcase', (secA1 + vA0) / 2, D - 0.3, yG, '-d'); }
  lamp((sa1 + hl) / 2, dc * 0.5, yG + HG - 0.05); lamp((sa1 + hl) / 2 - 6, dc * 0.5, yG + HG - 0.05); lamp((sa1 + hl) / 2, dc + 2.5, yG + HG - 0.05);
  info.alarms.push({ pt: F.pt(0, 0.6), y: yG + HG - 0.4 }, { pt: F.pt(hl - 1, dc - 1), y: yG + HG - 0.4 });
  // customers in the lobby and guards patrolling it
  const lp = [F.pt(aL + 1, 1.5), F.pt(hl - 2, 1.6), F.pt(0, dc - 1.2), F.pt(aL + 2, dc - 1.4), F.pt(hl - 3, dc - 1.4)];
  spec.wander = { points: lp, n: K === 'local' ? 3 : K === 'gold' ? 4 : 5 };
  // two armed security guards standing at the entrance, one each side of the door, facing whoever comes in; they carry
  // the vault keys
  spec.doorGuards = [-1, 1].map((sx) => ({ pt: F.pt(sx * 1.9, 1.0), yaw: Math.atan2(-F.fx, -F.fz), y: yG }));
  // ---- upper floors
  if (K === 'classic') {
    const y = floors[1];
    // offices along the front, manager's office + security room at the back
    for (let a = sa1 + 2; a < hl - 1.5; a += 3.4) { piece(F, spec, 'desk', a, 2.2, y, '+d'); spec.staff.push({ pt: F.pt(a, 2.2 + 0.72), yaw: Math.atan2(F.fx, F.fz), y, sit: true }); }
    wallA(-hl, hl, D * 0.55, y, y + FH, [{ a: -hl + 3.2, w: 1.1, door: true, color: 0x3a3f45 }, { a: hl - 3.5, w: 1.1, door: true }]);
    wallD(D * 0.55, D, 0, y, y + FH);
    info.security = secRoom(-hl, 0, D * 0.55, D, y, FH);
    // manager's office: big desk, armchairs, wall safe with the vault code
    piece(F, spec, 'desk', hl / 2, D - 1.6, y, '-d'); piece(F, spec, 'armchair', hl / 2 - 1.2, D * 0.55 + 1.2, y, '+d', 0x5e3f2a); piece(F, spec, 'armchair', hl / 2 + 1.2, D * 0.55 + 1.2, y, '+d', 0x5e3f2a);
    furn(hl - 1.0, hl - 0.2, D - 1.2, D - 0.4, y + 0.9, y + 1.7, 0x3a3f45, true, 'metal');   // wall safe
    info.manager = { pt: F.pt(hl - 1.6, D - 0.9), y };
    for (let a = -hl + 3; a < hl; a += 6) lamp(a, D * 0.3, y + FH - 0.05);
    lamp(hl / 2, D * 0.78, y + FH - 0.05);
  }
  if (K === 'gold') {
    // floor 1: security centre + offices; floor 2: the treasury vault
    const y1 = floors[1], y2 = floors[2];
    for (let a = sa1 + 2; a < hl - 1.5; a += 3.4) { piece(F, spec, 'desk', a, 2.2, y1, '+d'); spec.staff.push({ pt: F.pt(a, 2.2 + 0.72), yaw: Math.atan2(F.fx, F.fz), y: y1, sit: true }); }
    wallA(-hl, hl, D * 0.5, y1, y1 + FH, [{ a: -hl + 4, w: 1.1, door: true, color: 0x2a2a2a }]);
    info.security = secRoom(-hl, hl * 0.2, D * 0.5, D, y1, FH);
    for (let a = -hl + 3; a < hl; a += 6) lamp(a, D * 0.25, y1 + FH - 0.05);
    // treasury: a wide hall with the biggest vault
    info.vault = vaultRoom(-hl * 0.45, hl - 0.5, D * 0.3, D, y2, FH, true);
    for (let a = sa1 + 2; a < hl - 2; a += 5) piece(F, spec, 'plant', a, 0.6, y2);
    for (let a = -hl + 3; a < hl; a += 6) lamp(a, D * 0.2, y2 + FH - 0.05);
    info.alarms.push({ pt: F.pt(0, 0.6), y: y1 + FH - 0.4 }, { pt: F.pt(0, 0.6), y: y2 + FH - 0.4 });
  }
  if (K === 'classic') info.alarms.push({ pt: F.pt(0, 0.6), y: floors[1] + FH - 0.4 });
  // two more armed guards in front of the vault door
  if (info.vault) { const v = info.vault; for (const sx of [-1, 1]) (spec.doorGuards ||= []).push({ pt: [v.outside[0] + v.lat[0] * sx * 1.5, v.outside[1] + v.lat[1] * sx * 1.5], yaw: Math.atan2(-v.out[0], -v.out[1]), y: v.y, vault: true }); }
  spec.bank = info;
}

// --------------------------------------------------------------------------- apartment buildings & towers
// police station / hospital room types
const ROOM_NAME = { cells: 'תאי מעצר', interrogation: 'חדר חקירות', training: 'כיתת הדרכה', office: 'משרד', ward: 'חדר אשפוז', er: 'מיון' };
// police: ground floor - holding cells, interrogation, an office; upstairs - training classrooms and offices.
// hospital: ground floor - emergency treatment bays; upstairs - wards
function roomKind(kind, floor, i) {
  if (kind === 'hospital') return floor === 0 ? 'er' : 'ward';
  if (floor === 0) return ['cells', 'interrogation', 'cells', 'office', 'interrogation'][i % 5];
  return ['training', 'office', 'office', 'training'][i % 4];
}
// Lobby + elevator on the ground floor, then on every floor a central corridor with apartments on both sides.
// Each apartment has a living room (sofa, TV, kitchen, table) and a bedroom (bed, wardrobe, lamp).
export const FLOOR_H = 3.2;
function apartmentSpec(b, F, spec, piece, lamp, furn, opts = {}) {
  const C = spec.colliders, y0 = CURB_H, L = F.L, D = F.D, hl = L / 2, KIND = opts.kind;
  const usable = b.tower && b.setback ? b.h * 0.62 : b.h;
  const nF = Math.max(2, Math.min(KIND === 'police' ? 3 : 6, Math.floor((usable - 0.5) / FLOOR_H))); // every elevator serves up to 6 floors (ק + 5)
  const topY = y0 + nF * FLOOR_H;
  spec.door = { face: b.face, w: 2.2, h: 2.7 };
  spec.doors = []; spec.floorRanges = [];
  const mark = () => ({ b: spec.boxes.length, l: spec.lamps.length, s: spec.slabs.length, d: spec.doors.length });
  shellColliders(b, topY, spec.door, C);
  C.push(makeBox(b.x, b.z, b.w / 2, b.d / 2, 0, topY, y0 + b.h + 1));
  spec.rooms.push({ rect: F.rect(-hl, hl, 0, D), y0, y1: topY, wall: 0xeee8dc, floor: 0xc7b79c, ceil: 0xf6f6f6, door: spec.door, b });
  const cd0 = D / 2 - 1.0, cd1 = D / 2 + 1.0;            // corridor band
  const sa0 = hl - 2.6, sd0 = cd0 - 0.4, sd1 = cd1 + 0.4; // elevator shaft
  const WT = 0.14, wallC = 0xe7e1d6, corrC = 0xd9d2c4;
  const floors = [];
  for (let k = 0; k < nF; k++) floors.push(y0 + k * FLOOR_H);
  spec.floors = floors;
  const wallBox = (a0, a1, d0, d1, ya, yb, color) => {
    const r = F.rect(a0, a1, d0, d1);
    spec.boxes.push(boxFromRect(r, ya, yb, color, 'wall'));
    C.push(colFromRect(r, ya, yb));
  };
  // wall along the lateral axis at depth dc, from a0 to a1, with door gaps [{a, w}]
  const wallA = (a0, a1, dc, ya, yb, gaps, color) => {
    let a = a0;
    for (const g of [...gaps].sort((p, q) => p.a - q.a)) {
      if (g.a - g.w / 2 > a) wallBox(a, g.a - g.w / 2, dc - WT / 2, dc + WT / 2, ya, yb, color);
      wallBox(g.a - g.w / 2, g.a + g.w / 2, dc - WT / 2, dc + WT / 2, ya + 2.25, yb, color);
      // a real apartment door in the opening: closed (solid) until you open it
      const col = colFromRect(F.rect(g.a - g.w / 2, g.a + g.w / 2, dc - 0.06, dc + 0.06), ya, ya + 2.15, 'door');
      C.push(col);
      spec.doors.push({ hinge: F.pt(g.a - g.w / 2, dc), dir: [-F.fz, F.fx], w: g.w, y: ya, color: 0x6b4a2f, col });
      a = g.a + g.w / 2;
    }
    if (a1 > a) wallBox(a, a1, dc - WT / 2, dc + WT / 2, ya, yb, color);
  };
  const wallD = (d0, d1, ac, ya, yb, color) => wallBox(ac - WT / 2, ac + WT / 2, d0, d1, ya, yb, color);
  // units along the lateral axis
  const nU = Math.max(1, Math.round(L / (KIND ? 7.5 : 10)));   // police / hospital: smaller rooms
  const uw = L / nU;
  const units = [];
  for (let i = 0; i < nU; i++) units.push([-hl + i * uw, -hl + (i + 1) * uw]);
  spec.homes = [];
  // a sign over the door, on the corridor side of the wall, facing the corridor
  const roomSign = (a, dCor, y, s, name) => { const [x, z] = F.pt(a, dCor + s * 0.09); spec.signs.push({ x, y: y + 2.45, z, nx: -F.fx * s, nz: -F.fz * s, w: 1.3, name }); };
  let roomNo = 0;
  const furnishUnit = (u0, u1, dFac, dCor, y, k, office) => {
    // dFac: depth of the facade wall, dCor: depth of the corridor wall
    const s = Math.sign(dCor - dFac), um = (u0 + u1) / 2;
    const inward = s > 0 ? '+d' : '-d', back = s > 0 ? '-d' : '+d';
    const lm = (u0 + um) / 2, bm = (um + u1) / 2;
    const depth = Math.abs(dCor - dFac);
    const at = (t) => dFac + s * t;
    if (KIND) {
      // police station / hospital rooms: the door in the middle of the corridor wall, a sign over it
      const kind = roomKind(KIND, Math.round((y - y0) / FLOOR_H), roomNo++), mid = um;
      const pole = (a, d, h, c = 0xcfd4d8) => furn(a - 0.025, a + 0.025, d - 0.025, d + 0.025, y, y + h, c, false, 'metal');
      if (kind === 'cells') {
        // two holding cells behind steel bars (locked), each with a bunk and a toilet
        const bd = at(depth - 1.3);
        for (let a = u0 + 0.1; a < u1 - 0.05; a += 0.16) furn(a - 0.02, a + 0.02, bd - 0.02, bd + 0.02, y, y + 2.4, 0x5e646b, false, 'metal');
        for (const yy of [0.1, 1.2, 2.35]) furn(u0, u1, bd - 0.03, bd + 0.03, y + yy - 0.03, y + yy + 0.03, 0x5e646b, false, 'metal');
        C.push(colFromRect(F.rect(u0, u1, Math.min(bd - 0.05, bd + 0.05), Math.max(bd - 0.05, bd + 0.05)), y, y + 2.4));
        wallD(dFac, bd, um, y, y + FLOOR_H - 0.25, 0xd5d0c6);
        for (const c of [(u0 + um) / 2, (um + u1) / 2]) { furn(c - 0.9, c + 0.3, at(0.1), at(0.8), y, y + 0.45, 0x8a8f96); furn(c + 0.6, c + 1.0, at(0.15), at(0.6), y, y + 0.42, 0xe8e8e8); }
        piece(F, spec, 'bench', mid, at(depth - 0.6), y, inward, 0x4a4f55);
      } else if (kind === 'interrogation') {
        piece(F, spec, 'table', mid, at(depth * 0.45), y, '+a');
        piece(F, spec, 'chair', mid - 1.0, at(depth * 0.45), y, '+a'); piece(F, spec, 'chair', mid + 1.0, at(depth * 0.45), y, '-a');
        furn(u0 + 0.02, u0 + 0.08, at(1.0), at(depth - 1.0), y + 0.9, y + 2.1, 0x1a2230, false, 'glass');   // one-way mirror
        pole(mid, at(depth * 0.45), 0.02);
      } else if (kind === 'training') {
        // classroom: a whiteboard and rows of desks with chairs (you can sit and learn)
        furn(u0 + 0.6, u1 - 0.6, at(0.05), at(0.1), y + 0.9, y + 2.1, 0xf6f6f6, false);
        for (let r = 0; r < 2; r++) for (const c of [um - 1.3, um + 1.3]) { piece(F, spec, 'desk', c, at(2.0 + r * 1.6), y, inward); piece(F, spec, 'chair', c, at(2.65 + r * 1.6), y, back); }
        piece(F, spec, 'desk', um, at(0.8), y, back);
      } else if (kind === 'office') {
        piece(F, spec, 'desk', lm, at(1.3), y, back); piece(F, spec, 'chair', lm, at(0.6), y, inward);
        piece(F, spec, 'desk', bm, at(1.3), y, back); piece(F, spec, 'chair', bm, at(0.6), y, inward);
        piece(F, spec, 'bookcase', u1 - 0.45, at(depth - 0.9), y, '-a'); piece(F, spec, 'plant', u0 + 0.45, at(depth - 0.6), y);
      } else {
        // hospital: a ward with two beds (monitor, drip stand, chair, curtain between) or an emergency treatment bay
        const er = kind === 'er', beds = er ? [um] : [lm, bm];
        for (const c of beds) {
          piece(F, spec, 'bed', c, at(1.25), y, inward, er ? 0x9cc7d9 : 0xbfd8e6);
          pole(c + 0.95, at(0.5), 1.85); furn(c + 0.88, c + 1.02, at(0.45), at(0.55), y + 1.55, y + 1.75, 0xbfe3f2, false);   // drip
          pole(c - 1.0, at(0.35), 1.2, 0x555b61); furn(c - 1.2, c - 0.8, at(0.3), at(0.42), y + 1.2, y + 1.5, 0x22303a, false);   // monitor
          if (!er) piece(F, spec, 'chair', c + 0.95, at(2.6), y, inward, 0x5b7f9a);
        }
        if (!er) furn(um - 0.03, um + 0.03, at(0.2), at(2.4), y + 0.15, y + 2.1, 0x9fc9b8, false);   // curtain between the beds
        else { furn(u0 + 0.3, u0 + 0.9, at(depth - 1.2), at(depth - 0.4), y, y + 1.0, 0xdfe3e6); piece(F, spec, 'chair', um + 1.4, at(2.4), y, inward, 0x5b7f9a); }
      }
      roomSign(mid, dCor, y, s, ROOM_NAME[kind]);
      lamp(lm, at(depth * 0.5), y + FLOOR_H - 0.28); lamp(bm, at(depth * 0.5), y + FLOOR_H - 0.28);
      return { lm: mid, s };
    }
    if (office) {
      piece(F, spec, 'desk', lm, at(1.3), y, back);
      piece(F, spec, 'desk', bm, at(1.3), y, back);
      piece(F, spec, 'plant', u0 + 0.5, at(0.5), y);
      piece(F, spec, 'bookcase', bm, at(depth - 0.45), y, back);
    } else {
      piece(F, spec, 'rug', lm, at(depth * 0.45), y, '+d', 0x7d5a8c, false);
      piece(F, spec, 'sofa', lm, at(0.75), y, inward, [0x4a6fa5, 0x8a5a44, 0x5b7f5a, 0x7a6f66][k % 4]);
      piece(F, spec, 'coffee', lm, at(1.9), y, inward);
      if (uw > 6.5) piece(F, spec, 'armchair', lm + 1.4, at(1.9), y, '-a', 0x8a6a4a);   // beside the coffee table, facing it (clear of the sofa)
      if (depth > 5.5) piece(F, spec, 'tv', lm, at(depth - 2.0), y, back);
      piece(F, spec, 'kitchen', u0 + 0.38, at(depth * 0.5), y, '+a', Math.min(depth - 2.6, 3.0));
      piece(F, spec, 'bed', bm, at(1.2), y, inward, [0x5d8aa8, 0xa86f5d, 0x6d9a6a][k % 3]);
      piece(F, spec, 'wardrobe', u1 - 0.4, at(depth - 1.9), y, '-a');
      piece(F, spec, 'lamp', u1 - 0.35, at(0.35), y);
      spec.homes.push({ pt: F.pt(lm, at(0.85)), yaw: Math.atan2(-F.fx * s, -F.fz * s), y, floor: k, sit: true });
    }
    lamp(lm, at(depth * 0.5), y + FLOOR_H - 0.28);
    lamp(bm, at(depth * 0.5), y + FLOOR_H - 0.28);
    return { lm, s };
  };
  for (let k = 0; k < nF; k++) {
    const y = floors[k], yb = y + FLOOR_H - 0.25;
    const office = b.tower && nF >= 5 && k === 1;   // towers: an office floor low down, homes above
    const fr = mark();
    // slab of this floor (k>0) with the shaft opening, plus the corridor floor tint
    if (k > 0) {
      const pieces = [F.rect(-hl, sa0, 0, D), F.rect(sa0, hl, 0, sd0), F.rect(sa0, hl, sd1, D)];
      for (const r of pieces) {
        spec.surfaces.push(makeSurface(r[0], r[1], r[2], r[3], y));
        spec.slabs.push({ rect: r, y, color: 0xc7b79c, under: 0xf6f6f6 });
        C.push(colFromRect(r, y - 0.25, y - 0.02, 'slab'));
      }
    }
    spec.boxes.push(boxFromRect(F.rect(-hl, sa0, cd0, cd1), y + 0.025, y + 0.035, corrC, 'wall'));
    // elevator shaft walls (doors are dynamic)
    wallA(sa0, hl, sd0, y, y + FLOOR_H, [], 0xb8b2a6);
    wallA(sa0, hl, sd1, y, y + FLOOR_H, [], 0xb8b2a6);
    wallBox(sa0 - WT / 2, sa0 + WT / 2, sd0, D / 2 - 0.6, y, y + FLOOR_H, 0xb8b2a6);
    wallBox(sa0 - WT / 2, sa0 + WT / 2, D / 2 + 0.6, sd1, y, y + FLOOR_H, 0xb8b2a6);
    wallBox(sa0 - WT / 2, sa0 + WT / 2, D / 2 - 0.6, D / 2 + 0.6, y + 2.3, y + FLOOR_H, 0xb8b2a6);
    lamp(-hl / 2, D / 2, yb - 0.03); lamp(hl / 2 - 1.5, D / 2, yb - 0.03);
    // back band: apartments on every floor
    const backGaps = [];
    units.forEach(([u0, u1], i) => {
      const { lm } = furnishUnit(u0, u1, D, cd1, y, k * 7 + i, office);
      backGaps.push({ a: lm, w: 1.0 });
      if (i > 0) wallD(cd1, D, u0, y, yb, wallC);
    });
    wallA(-hl, sa0, cd1, y, yb, backGaps, wallC);
    if (k === 0 && KIND) {
      // reception and waiting area across the front
      piece(F, spec, 'desk_reception', hl / 2, 1.6, y, '+d');
      spec.counter = { pt: F.pt(hl / 2, 0.6), keeper: F.pt(hl / 2, 2.4), yaw: Math.atan2(F.fx, F.fz), y: y0, lobby: true };
      for (let a = -hl + 3; a < hl / 2 - 3; a += 3.6) piece(F, spec, 'seatrow', a, 2.6, y, '-d', KIND === 'police' ? 0x2b3e5c : 0x5b8fb0);
      piece(F, spec, 'plant', -hl + 0.6, 0.6, y); piece(F, spec, 'plant', hl - 0.6, 0.6, y);
      const [sx, sz] = F.pt(hl / 2, 3.05); spec.signs.push({ x: sx, y: y + 2.5, z: sz, nx: -F.fx, nz: -F.fz, w: 2.2, name: KIND === 'police' ? 'קבלת קהל' : 'קבלה · מיון' });
    } else if (k === 0) {
      // lobby across the whole front band
      piece(F, spec, 'sofa', -hl / 2, 1.0, y, '+d', 0x5a6e7f);
      piece(F, spec, 'plant', -hl + 0.6, 0.6, y); piece(F, spec, 'plant', hl - 0.6, 0.6, y);
      piece(F, spec, 'mailboxes', -hl + 1.4, cd0 - 0.4, y, '+d');
      piece(F, spec, b.tower ? 'desk_reception' : 'armchair', hl / 2, 1.6, y, '+d');
      spec.counter = { pt: F.pt(hl / 2, 0.6), keeper: F.pt(hl / 2, 2.4), yaw: Math.atan2(F.fx, F.fz), y: y0, lobby: true };
    } else {
      const frontGaps = [];
      units.forEach(([u0, u1], i) => {
        const { lm } = furnishUnit(u0, u1, 0, cd0, y, k * 5 + i, office);
        frontGaps.push({ a: lm, w: 1.0 });
        if (i > 0) wallD(0, cd0, u0, y, yb, wallC);
      });
      wallA(-hl, sa0, cd0, y, yb, frontGaps, wallC);
    }
    spec.floorRanges.push({ k, start: fr, end: mark() });
  }
  // top ceiling
  const topR = F.rect(-hl, hl, 0, D);
  C.push(colFromRect(topR, topY - 0.25, topY, 'slab'));
  // elevator description (world space)
  const [rx, rz] = [-F.fz, F.fx];
  const ldoors = floors.map((y) => {
    const c = colFromRect(F.rect(sa0 - 0.08, sa0 + 0.08, D / 2 - 0.6, D / 2 + 0.6), y, y + 2.3, 'ldoor');
    C.push(c);
    return c;
  });
  spec.elevator = {
    floors, ldoors,
    cabin: F.rect(sa0 + 0.12, hl - 0.05, sd0 + 0.1, sd1 - 0.1),
    shaft: F.rect(sa0, hl, sd0, sd1),
    doorPt: F.pt(sa0 - 0.9, D / 2), doorCenter: F.pt(sa0, D / 2),
    insidePt: F.pt((sa0 + hl) / 2, D / 2),
    out: [-rx, -rz],          // world direction from the shaft towards the corridor
    lat: [-F.fx, -F.fz],      // world direction along the door (depth axis)
    width: 1.2, height: 2.3,
  };
}

// --------------------------------------------------------------------------- parking garage
export function garageSpec(g) {
  if (g._spec) return g._spec;
  const spec = { colliders: [], surfaces: [], parking: [], slabs: [], ramps: [], walls: [], pillars: [] };
  const C = spec.colliders;
  const x0 = g.x - g.w / 2, x1 = g.x + g.w / 2, z0 = g.z - g.d / 2, z1 = g.z + g.d / 2;
  const lv = (k) => CURB_H + k * g.levelH;
  const rz0 = g.z - 14, rz1 = g.z + 8;            // ramp z-range
  const W0 = [x0 + 1, x0 + 8], E0 = [x1 - 8, x1 - 1]; // west / east ramp strips
  const entrance = [g.x + 6, g.x + 18];               // ground floor opening on the north wall
  const wall = (r, ya, yb, tag) => { C.push(colFromRect(r, ya, yb, tag)); spec.walls.push({ rect: r, y0: ya, y1: yb }); };
  for (let k = 0; k < g.levels; k++) {
    const y = lv(k);
    // floor slab with ramp openings
    let pieces;
    if (k === 0) pieces = [];
    else if (k % 2 === 1) pieces = [[x0, z0, x1, rz0], [x0, rz1, x1, z1], [W0[1] + 0.5, rz0, x1, rz1]]; // hole over west strip
    else pieces = [[x0, z0, x1, rz0], [x0, rz1, x1, z1], [x0, rz0, E0[0] - 0.5, rz1]];                 // hole over east strip
    if (k === g.levels - 1 && k % 2 === 0) pieces = [[x0, z0, x1, rz0], [x0, rz1, x1, z1], [x0, rz0, E0[0] - 0.5, rz1]];
    for (const r of pieces) {
      spec.surfaces.push(makeSurface(r[0], r[1], r[2], r[3], y));
      spec.slabs.push({ rect: r, y });
      C.push(colFromRect(r, y - 0.35, y - 0.05, 'slab'));
    }
    // perimeter parapets (ground level: north wall has the vehicle entrance)
    const py0 = y, py1 = y + 1.05;
    if (k === 0) {
      wall([x0, z0, entrance[0], z0 + 0.3], py0 - 0.15, py1);
      wall([entrance[1], z0, x1, z0 + 0.3], py0 - 0.15, py1);
    } else wall([x0, z0, x1, z0 + 0.3], py0, py1);
    wall([x0, z1 - 0.3, x1, z1], py0 - (k ? 0 : 0.15), py1);
    wall([x0, z0, x0 + 0.3, z1], py0 - (k ? 0 : 0.15), py1);
    wall([x1 - 0.3, z0, x1, z1], py0 - (k ? 0 : 0.15), py1);
    // ramp from level k to k+1: odd ramps on the west strip going south, even on the east strip going north
    if (k < g.levels - 1) {
      const westRamp = k % 2 === 0;
      const sx = westRamp ? W0 : E0;
      const ya = y, yb = lv(k + 1);
      // west ramp: low end at north (rz0); east ramp: low end at south (rz1)
      const s = westRamp ? makeSurface(sx[0], rz0, sx[1], rz1, ya, yb, 'z') : makeSurface(sx[0], rz1, sx[1], rz0, ya, yb, 'z');
      spec.surfaces.push(s);
      spec.ramps.push({ x0: sx[0], x1: sx[1], z0: rz0, z1: rz1, ya, yb, lowAtNorth: westRamp });
      // inner side wall of the ramp (stops cars driving under / off the ramp sideways), plus rail at the hole's far end above
      const inner = westRamp ? [sx[1], rz0, sx[1] + 0.4, rz1] : [sx[0] - 0.4, rz0, sx[0], rz1];
      wall(inner, ya, yb + 1.05);
      const endRail = westRamp ? [x0, rz0 - 0.4, sx[1] + 0.4, rz0] : [sx[0] - 0.4, rz1, x1, rz1 + 0.4];
      wall(endRail, yb, yb + 1.05);
    }
    // pillars and parking bays
    for (let px = x0 + 12; px < x1 - 12; px += 10.8) {
      for (const pz of [g.z - 8, g.z + 8]) {
        if (k < g.levels - 1 || true) {
          C.push(makeBox(px, pz, 0.3, 0.3, 0, y, y + g.levelH));
          spec.pillars.push({ x: px, z: pz, y0: y, y1: k < g.levels - 1 ? lv(k + 1) : y + 1 });
        }
        for (const o of [2.1, 5.4, 8.7]) if (px + o < x1 - 10) spec.parking.push({ x: px + o, z: pz, rot: 0, y, garage: true });
      }
    }
  }
  g._spec = spec;
  return spec;
}
