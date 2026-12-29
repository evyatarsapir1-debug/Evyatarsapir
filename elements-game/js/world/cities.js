// The great cities and villages of the wide world, each built in its own people's style when the player comes near
// (and let go again when they travel far away, so the phone's memory holds only what is around):
//  - Iskarra: the Northern Tide-Clan's capital on the polar sea. Walls of packed ice, canals with ice bridges, domed
//    snow houses and long halls, a palace of ice with crystal spires on the harbour.
//  - Bar Torrem: the Earth Realm's walled capital. A vast outer wall with four gatehouses, an inner wall around the
//    upper city and the palace, wide avenues, a market square, green-roofed houses by the hundred.
//  - Gravelmoor: a smaller walled earth town on the river road.
//  - Pyrrhos: the Fire Capital on Ember Isle under Mount Wrath. Basalt walls, red-roofed tiered houses, the Fire
//    Lord's palace on high terraces, a harbour; Ashport and the Blackflame Fortress on the other isles.
//  - Villages on the roads: farms, fences, a well, a few houses.
// Some houses in every town can be walked into (a doorway, a room inside, the roof lifts away while you are in it).
// Townsfolk walk the streets and greet you; guards stand at the gates.
import * as THREE from 'three';
import { OUTER, ROADS } from './layout.js';
import { boxGeo, cylGeo, mergeStatic } from './village.js';
import { mulberry32 } from '../core/util.js';
import { NPC } from '../actors/npc.js';
import { dress, ATTIRE } from '../actors/attire.js';
import { LITE } from '../actors/humans.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const HEADS_F = ['Female_Adult_01', 'Female_Adult_03', 'Female_Adult_04', 'Female_Adult_05', 'Female_Adult_06', 'Female_Adult_12', 'Female_Adult_13', 'Female_Adult_14'];
const HEADS_M = ['Male_Adult_01', 'Male_Adult_02', 'Male_Adult_03', 'Male_Adult_06', 'Male_Adult_07', 'Male_Adult_10', 'Male_Adult_13', 'Male_Adult_14'];
// what townsfolk say when you talk to them (recorded voices: a man's and a woman's for each line)
export const TOWN_TALK = {
  water: [["The canals freeze over every winter. Then the whole city skates to market.", 'התעלות קופאות בכל חורף. ואז כל העיר מחליקה לשוק.'], ["The Chieftain's palace was raised from the sea ice in a single night, they say.", 'אומרים שארמון הצ׳יף הורם מקרח הים בלילה אחד.'], ['Fire ships have been seen past the northern ice. Stay watchful.', 'ראו ספינות אש מעבר לקרח הצפוני. תישאר ערני.'], ['Welcome to Iskarra, traveller. Warm yourself by the lamps.', 'ברוך הבא לאיסקרה, נוסע. התחמם ליד המנורות.']],
  earth: [['Inside these walls, nothing can touch us. That is what the nobles say.', 'בתוך החומות האלה שום דבר לא יכול לגעת בנו. ככה אומרים האצילים.'], ['Fresh cabbages! Best in the Earth Realm!', 'כרובים טריים! הכי טובים בממלכת האדמה!'], ['The upper city is closed to common folk. You need a pass.', 'העיר העליונה סגורה לפשוטי העם. צריך אישור.'], ['They say the Fire Lord wants these walls more than anything.', 'אומרים ששליט האש רוצה את החומות האלה יותר מכל דבר.']],
  fire: [['Glory to the Fire Lord. May his flame never fade.', 'תהילה לשליט האש. שהלהבה שלו לא תדעך לעולם.'], ['The fleet sails again at the new moon. Everyone is talking about it.', 'הצי מפליג שוב במולד הירח. כולם מדברים על זה.'], ['You are not from the isles, are you? Keep your head down.', 'אתה לא מהאיים, נכון? תשמור על פרופיל נמוך.'], ['Mount Wrath has been rumbling all week.', 'הר הזעם רועם כל השבוע.']],
  village: [['Not many travellers come this way anymore.', 'לא הרבה נוסעים עוברים פה בזמן האחרון.'], ['The road is safer by day. Mind the wolves at night.', 'הדרך בטוחה יותר ביום. תיזהר מהזאבים בלילה.'], ['Rest here a while, the well water is cold and sweet.', 'תנוח פה קצת, המים בבאר קרים ומתוקים.'], ['Good harvest this year, thank the spirits.', 'יבול טוב השנה, תודה לרוחות.']],
};
const CH = 85;   // the side of a town's square (m)
// a sweeping hipped roof: eight points round the eaves (the corners curl up), a hollow slope to the ridge, dark soffit
function hipGeo(w, d, h, lift = 0.5) {
  const E = [[-1, -1], [0, -1], [1, -1], [1, 0], [1, 1], [0, 1], [-1, 1], [-1, 0]], rl = Math.abs(w - d) * 0.45 + 0.12, long = w >= d, P = [], U = [];
  const ring = E.map(([a, b]) => { const c = a && b, e = [a * w / 2 * (c ? 1.03 : 1), c ? lift : 0, b * d / 2 * (c ? 1.03 : 1)], t = long ? [a * rl, h, 0] : [0, h, b * rl]; return [e, [e[0] * 0.5 + t[0] * 0.5, h * 0.36 + (c ? lift * 0.3 : 0), e[2] * 0.5 + t[2] * 0.5], t]; });
  const put = (p, side, v) => { P.push(...p); U.push((side ? p[2] : p[0]) / 2, v); };
  for (let i = 0; i < 8; i++) { const A = ring[i], B = ring[(i + 1) % 8], side = i === 2 || i === 3 || i === 6 || i === 7, sl = Math.min(w, d) / 4;
    for (let k = 0; k < 2; k++) { const v0 = k * sl / 2 * 1.2, v1 = (k + 1) * sl / 2 * 1.2; put(B[k], side, v0); put(A[k], side, v0); put(A[k + 1], side, v1); put(B[k], side, v0); put(A[k + 1], side, v1); put(B[k + 1], side, v1); }
    put([0, 0.1, 0], side, 0); put(A[0], side, 0.4); put(B[0], side, 0.4); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
// a steep two-sided roof (thatch) with closed ends, ridge along x
function gableGeo(w, d, h) {
  const a = w / 2, b = d / 2, P = [], U = [], tri = (...p) => { for (const q of p) { P.push(...q); U.push(q[0] / 2 + q[2] * 0.01, (q[1] + Math.abs(q[2])) / 2); } }, L = [-a, 0, b], R = [a, 0, b], L2 = [-a, 0, -b], R2 = [a, 0, -b], T = [-a * 0.94, h, 0], S = [a * 0.94, h, 0];
  tri(L, R, S); tri(L, S, T); tri(R2, L2, T); tri(R2, T, S); tri(L2, L, T); tri(R, R2, S); tri(L, L2, R2); tri(L, R2, R);
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.computeVertexNormals(); return g;
}
// a ragged clump of leaves
function leafGeo(r, seed) { const g = new THREE.IcosahedronGeometry(r, 1), p = g.attributes.position; for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.86 + 0.28 * Math.abs(Math.sin(x * 12.9 / r + y * 78.2 / r + z * 37.7 / r + seed) * 43.7 % 1); p.setXYZ(i, x * k, y * k * 0.78, z * k); } g.computeVertexNormals(); return g; }
// the arched entrance passage of a snow house (along z)
function tunnelGeo(r, len) { const g = new THREE.CylinderGeometry(r, r, len, 10, 1, false, Math.PI / 2, Math.PI); g.rotateX(Math.PI / 2); g.rotateZ(Math.PI); if (new THREE.Vector3().fromBufferAttribute(g.attributes.position, 3).y < -0.01) g.rotateZ(Math.PI); return g; }
export class Cities {
  constructor(game) {
    this.game = game; this.T = game.terrain; this.col = game.collision; this.scene = game.scene; this.built = {}; this.t = 0;
    const tx = game.textures, S = tx.get('stone'), R = tx.get('roof'), P = tx.get('plaster'), W = tx.get('wood'), M0 = game.regions?.M || game.village.M;
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.M = {
      ...M0,
      earthWall: std({ map: S.map, normalMap: S.normal, color: 0xb6a68a, roughness: 0.92 }),
      earthHouse: std({ map: P.map, normalMap: P.normal, color: 0xd9c9a4, roughness: 0.95 }),
      greenRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0x4f8f58, roughness: 0.6 }),
      fireWall: M0.basalt || std({ map: S.map, normalMap: S.normal, color: 0x4a4240, roughness: 0.88 }),
      // the Fire Nation: old plaster blackened by soot and ash, dark glazed tiles - stone and smoke, not painted toys
      fireHouse: std({ map: P.map, normalMap: P.normal, color: 0x5e4038, roughness: 0.96, normalScale: new THREE.Vector2(1.6, 1.6) }),
      fireRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0x6e1c16, roughness: 0.55, metalness: 0.15, normalScale: new THREE.Vector2(1.5, 1.5) }),
      redRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0xb23a2e, roughness: 0.6 }),
      gold: M0.gold || std({ color: 0xd8a640, metalness: 0.85, roughness: 0.32 }),
      ice: M0.iceBlock || std({ color: 0xe2f2ff, roughness: 0.3 }),
      snowHouse: M0.snow || std({ color: 0xf2f6fc, roughness: 0.62 }),
      crystal: M0.crystal || std({ color: 0xbfe8ff, roughness: 0.05, emissive: 0x2a6a9a, emissiveIntensity: 0.45 }),
      wood: std({ map: W.map, normalMap: W.normal, color: 0x8a6a4a, roughness: 0.9 }),
      floor: std({ map: W.map, normalMap: W.normal, color: 0x6a5038, roughness: 0.9 }),
      thatch: std({ map: tx.grey('roof', 190), normalMap: R.normal, color: 0xc9a65c, roughness: 1 }),
      cloth: std({ color: 0xc8a050, roughness: 0.95, side: THREE.DoubleSide }),
      clothB: std({ color: 0x3f6aa4, roughness: 0.95, side: THREE.DoubleSide }),
      clothR: std({ color: 0x9a2418, roughness: 0.95, side: THREE.DoubleSide }),
      field: std({ color: 0x8a9a3a, roughness: 1 }),
      // the cities' own cloth, stone, timber and tiles
      earthDark: std({ map: S.map, normalMap: S.normal, color: 0x8a7a62, roughness: 0.95 }), earthTrim: std({ map: P.map, normalMap: P.normal, color: 0xcdbf9e, roughness: 0.9 }), earthRed: std({ map: P.map, normalMap: P.normal, color: 0xa8533c, roughness: 0.9 }),
      cream: std({ map: P.map, normalMap: P.normal, color: 0xeee2c6, roughness: 0.95 }), brownRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0x93714c, roughness: 0.8 }), pillar: std({ map: W.map, normalMap: W.normal, color: 0x9c4430, roughness: 0.6 }), jade: std({ color: 0x3f9a6c, roughness: 0.2 }),
      fireDark: std({ map: S.map, normalMap: S.normal, color: 0x322c2c, roughness: 0.9 }), fireTrim: std({ map: P.map, normalMap: P.normal, color: 0x463632, roughness: 0.9 }), fireCream: std({ map: P.map, normalMap: P.normal, color: 0x8a6c54, roughness: 0.94 }), darkRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0x6e332c, roughness: 0.7 }), blackWood: std({ map: W.map, normalMap: W.normal, color: 0x2e221e, roughness: 0.7 }),
      iceWhite: std({ map: tx.grey('plaster', 232), normalMap: P.normal, color: 0xe6f4ff, roughness: 0.4 }), iceDeep: std({ map: tx.grey('stone', 222), normalMap: S.normal, color: 0x86bce4, roughness: 0.32 }), iceTrim: std({ color: 0x5f93bb, roughness: 0.45 }), iceLine: std({ color: 0xb9cfe0, roughness: 0.6 }), iceRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0x5f9fd0, roughness: 0.4 }), fall: std({ color: 0xd8f0ff, roughness: 0.12, emissive: 0x2a5878, emissiveIntensity: 0.35 }),
      pave: std({ map: S.map, normalMap: S.normal, color: 0xc9b994, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }), paveF: std({ map: S.map, normalMap: S.normal, color: 0x7c6a62, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }),
      hide: std({ map: tx.grey('plaster', 215), normalMap: P.normal, color: 0xc0a27c, roughness: 1, side: THREE.DoubleSide }), clay: std({ color: 0xa8643c, roughness: 0.8 }), soil: std({ color: 0x5a4430, roughness: 1 }), wheat: std({ color: 0xcfae58, roughness: 1 }), woodD: std({ map: W.map, normalMap: W.normal, color: 0x5c4330, roughness: 0.85 }), pondB: std({ color: 0x3f7f9c, roughness: 0.08, metalness: 0.2 }),
      leaf: std({ color: 0x5f8f3c, roughness: 1 }), leafD: std({ color: 0x3f6e34, roughness: 1 }), leafR: std({ color: 0xb0482c, roughness: 1 }), leafR2: std({ color: 0x8c3022, roughness: 1 }), fruitR: std({ color: 0xc23a2a, roughness: 0.6 }), fruitG: std({ color: 0x7fae3c, roughness: 0.6 }), fruitO: std({ color: 0xe0922e, roughness: 0.6 }),
      clothG: std({ color: 0x3c6b3a, roughness: 0.95, side: THREE.DoubleSide }), win: std({ color: 0x3a2c1c, emissive: 0xffb458, emissiveIntensity: 0.25, roughness: 0.4 }), lantern: std({ color: 0xe8c070, emissive: 0xffa040, emissiveIntensity: 0.5, roughness: 0.7 }), lanternR: std({ color: 0xd04a2a, emissive: 0xff5a20, emissiveIntensity: 0.5, roughness: 0.7 }), lamp: std({ color: 0xdff2ff, emissive: 0x7fc8ff, emissiveIntensity: 0.6, roughness: 0.2 }), flame: new THREE.MeshBasicMaterial({ color: 0xff8a2c, toneMapped: false }),
    };
    for (const m of Object.values(this.M)) for (const q of [m.map, m.normalMap]) if (q) game.renderer?.initTexture?.(q);   // sent to the graphics chip now, not at the first sight of a city
    this.winK = -1; this.rooms = [];   // houses you can walk into: {x, z, hx, hz, yaw, roof}
  }
  gy(x, z) { return this.T.heightAt(x, z); }
  // ---- pieces of a town: each piece belongs to a square of the town (CH m), so only the squares in view are drawn ----
  _chunk(C, x, z) { const i = Math.floor((x - C.o.x) / CH), j = Math.floor((z - C.o.z) / CH), k = i + ',' + j; let q = C.chunks.get(k);
    if (!q) C.chunks.set(k, q = { x: C.o.x + (i + 0.5) * CH, z: C.o.z + (j + 0.5) * CH, parts: new THREE.Group(), base: null, todo: [], det: null }); return q; }
  // small things seen only from near (windows, lamps, stalls, fences): made when the hero comes close, let go when he leaves
  detail(C, x, z, fn) { this._chunk(C, x, z).todo.push(fn); }
  // ---- building blocks (y = bottom); every solid piece is remembered so the town can be taken down again ----
  _mesh(C, geo, mat, x, y, z, ry = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = shadow && !C.into; m.receiveShadow = true; (C.into || this._chunk(C, x, z).parts).add(m); return m; }
  box(C, w, h, d, mat, x, y, z, ry = 0, solid = true, tile = 2) { const m = this._mesh(C, boxGeo(w, h, d, tile), mat, x, y + h / 2, z, ry); if (solid && !C.into) C.cols.push(this.col.addBox(x, z, w / 2, d / 2, ry, y - 1, y + h, 'city')); return m; }
  cyl(C, rt, rb, h, mat, x, y, z, seg = 10, solid = true) { const m = this._mesh(C, cylGeo(rt, rb, h, seg, 2), mat, x, y + h / 2, z); if (solid && !C.into) C.cols.push(this.col.addCircle(x, z, Math.max(rt, rb), y - 1, y + h, 'city')); return m; }
  cone(C, r, h, mat, x, y, z, seg = 4, ry = Math.PI / 4) { return this._mesh(C, new THREE.ConeGeometry(r, h, seg), mat, x, y + h / 2, z, ry); }
  dome(C, r, mat, x, y, z) { return this._mesh(C, new THREE.SphereGeometry(r, 14, 7, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, y, z); }
  ball(C, r, mat, x, y, z, sy = 1) { const m = this._mesh(C, new THREE.SphereGeometry(r, 7, 5), mat, x, y, z); m.scale.y = sy; return m; }
  // a sweeping tiled roof over w x d: eaves that curl up at the corners, hollow slopes, a straight ridge
  hip(C, w, d, h, mat, x, y, z, ry, lift = 0.5) { return this._mesh(C, hipGeo(w, d, h, lift), mat, x, y, z, ry); }
  gable(C, w, d, h, mat, x, y, z, ry) { return this._mesh(C, gableGeo(w, d, h), mat, x, y, z, ry); }
  // a set of axes standing at (x, z) and turned by yaw (its front looks along +z)
  at(C, x, z, yaw, y = this.gy(x, z)) {
    const c = Math.cos(yaw), s = Math.sin(yaw), P = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c], T = this;
    return { P, y, yaw,
      box: (w, h, d, m, lx, ly, lz, solid = false, tile = 2, r = 0) => { const [px, pz] = P(lx, lz); return T.box(C, w, h, d, m, px, y + ly, pz, yaw + r, solid, tile); },
      cyl: (rt, rb, h, m, lx, ly, lz, seg = 8, solid = false) => { const [px, pz] = P(lx, lz); return T.cyl(C, rt, rb, h, m, px, y + ly, pz, seg, solid); },
      hip: (w, d, h, m, lx, ly, lz, lift, r = 0) => { const [px, pz] = P(lx, lz); return T.hip(C, w, d, h, m, px, y + ly, pz, yaw + r, lift); },
      gable: (w, d, h, m, lx, ly, lz, r = 0) => { const [px, pz] = P(lx, lz); return T.gable(C, w, d, h, m, px, y + ly, pz, yaw + r); },
      cone: (r, h, m, lx, ly, lz, seg = 8) => { const [px, pz] = P(lx, lz); return T.cone(C, r, h, m, px, y + ly, pz, seg, yaw); },
      ball: (r, m, lx, ly, lz, sy) => { const [px, pz] = P(lx, lz); return T.ball(C, r, m, px, y + ly, pz, sy); },
      geo: (g, m, lx, ly, lz, r = 0, sh = true) => { const [px, pz] = P(lx, lz); return T._mesh(C, g, m, px, y + ly, pz, yaw + r, sh); } };
  }
  // ---------------- houses ----------------
  // S: { wall, roof, trim, base, win, door, kind: 'hip'|'thatch'|'dome'|'flat'|'tent'|'ice', lift, floors }
  house(C, x, z, yaw, w, d, h, S, enter = false) {
    const M = this.M, y = this.gy(x, z) - 0.3, A = this.at(C, x, z, yaw, y), K = S.kind, fl = S.floors || 1, rr = mulberry32(((x * 31) | 0) ^ ((z * 17) | 0));
    if (K === 'dome') return this._snowHut(C, x, z, yaw, w, S, enter);
    if (K === 'tent') return this._tent(C, x, z, yaw, w, S);
    if (enter) C.entered = (C.entered || 0) + 1;
    A.box(w + 0.7, 1.1, d + 0.7, S.base, 0, -0.65, 0);   // the footing
    let top = h;
    if (!enter) { A.box(w, h, d, S.wall, 0, 0, 0, true); }
    else {
      const t = 0.35, door = 1.8;
      for (const [lx, lz, ww, dd] of [[0, -d / 2, w, t], [-w / 2, 0, t, d], [w / 2, 0, t, d], [-(w + door) / 4 - 0.05, d / 2, (w - door) / 2, t], [(w + door) / 4 + 0.05, d / 2, (w - door) / 2, t]]) A.box(ww, h, dd, S.wall, lx, 0, lz, true);
      A.box(door + 0.2, h - 2.6, t, S.wall, 0, 2.6, d / 2);   // over the door
      A.box(w - 0.4, 0.3, d - 0.4, M.floor, 0, 0.18, 0);
      // inside: a table, a bed, a hearth glowing, shelves
      A.box(1.6, 0.85, 0.9, M.wood, -w * 0.2, 0.3, -d * 0.15, true); A.box(1.1, 0.55, 2.1, M.cloth, w * 0.28, 0.3, -d * 0.3, true); A.box(0.9, 0.5, 0.9, M.glow, -w * 0.38, 0.3, -d * 0.4); A.box(w * 0.5, 1.8, 0.4, M.wood, 0, 0.3, -d / 2 + 0.45, true);
    }
    const roofs = [], ov = S.over ?? 1.5;
    const cap = (rw, rd, ry, rh) => {
      if (K === 'thatch') { roofs.push(A.gable(rw + ov, rd + ov, rh, S.roof, 0, ry, 0)); }
      else if (K === 'flat') { roofs.push(A.box(rw + 0.5, 0.35, rd + 0.5, S.roof, 0, ry, 0)); for (const s of [-1, 1]) { roofs.push(A.box(rw + 0.5, 0.5, 0.3, S.roof, 0, ry + 0.3, s * (rd / 2 + 0.1))); roofs.push(A.box(0.3, 0.5, rd, S.roof, s * (rw / 2 + 0.1), ry + 0.3, 0)); } }
      else { roofs.push(A.hip(rw + ov * 1.6, rd + ov * 1.6, rh, S.roof, 0, ry, 0, S.lift ?? 0.5)); const L = Math.abs(rw - rd) * 0.9 + 0.5; roofs.push(rw >= rd ? A.box(L, 0.3, 0.32, S.trim, 0, ry + rh - 0.12, 0) : A.box(0.32, 0.3, L, S.trim, 0, ry + rh - 0.12, 0)); }
    };
    if (fl > 1 && !enter) {   // an upper floor, set back, with its own eaves below it
      A.hip(w + 2.2, d + 2.2, 1.5, S.roof, 0, h, 0, (S.lift ?? 0.5) * 0.8); const uw = w * 0.78, ud = d * 0.78, uh = h * 0.8; A.box(uw, uh + 0.8, ud, S.wall, 0, h, 0, true); top = h + uh + 0.8; cap(uw, ud, top, Math.min(uw, ud) * 0.42);
    } else cap(w, d, h, Math.min(w, d) * (K === 'thatch' ? 0.55 : 0.4));
    if (enter) { C.rooms.push({ x, z, hx: w / 2 - 0.2, hz: d / 2 - 0.2, yaw, roof: roofs }); C.keep.push(...roofs); for (const m of roofs) m.removeFromParent(), C.g.add(m); }
    const r1 = rr(), r2 = rr(), r3 = rr();
    this.detail(C, x, z, () => {
      const B = this.at(C, x, z, yaw, y), f = d / 2 + 0.06;
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(0.24, h, 0.24, S.trim, sx * w / 2, 0, sz * d / 2);      // corner posts
      if (S.beams) { for (const s of [-1, 1]) { B.box(w, 0.18, 0.12, S.trim, 0, h * 0.52, s * f); B.box(0.12, 0.18, d, S.trim, s * (w / 2 + 0.06), h * 0.52, 0); } }
      for (const s of [-1, 1]) B.box(w + 0.2, 0.22, 0.2, S.trim, 0, h - 0.22, s * f);
      if (!enter) { B.box(1.5, 2.35, 0.16, S.trim, 0, 0.25, f); B.box(1.16, 2.1, 0.12, S.door, 0, 0.3, f + 0.06); }
      else { for (const s of [-1, 1]) B.box(0.2, 2.6, 0.3, S.trim, s * 1.0, 0.1, f); B.box(2.3, 0.22, 0.36, S.trim, 0, 2.6, f); }
      B.box(2.0, 0.28, 1.0, S.base, 0, 0.05, f + 0.6);                                                              // the doorstep
      const win = (lx, ly, lz, side) => { const [ww, wd] = side ? [0.1, 1.05] : [1.05, 0.1]; B.box(ww + (side ? 0.04 : 0.24), 1.2, wd + (side ? 0.24 : 0.04), S.trim, lx, ly - 0.1, lz); B.box(ww + (side ? 0.08 : 0), 1.0, wd + (side ? 0 : 0.08), M.win, lx, ly, lz); B.box(side ? ww + 0.12 : 0.07, 1.0, side ? 0.07 : wd + 0.12, S.trim, lx, ly, lz); };
      for (const s of [-1, 1]) if (w > 5.4) win(s * w * 0.33, 1.2, f, false);
      win(w / 2 + 0.06, 1.3, 0, true); win(-w / 2 - 0.06, 1.3, 0, true);
      if (fl > 1 && !enter) { const uw = w * 0.78, uf = d * 0.39 + 0.06; for (const s of [-1, 0, 1]) win(s * uw * 0.3, h + 1.7, uf, false); }
      // life by the door: a lantern, jars, a bench, washing or crates
      B.cyl(0.14, 0.18, 0.4, S.lamp || M.lantern, 1.15, 2.1, f + 0.35, 7); B.box(0.06, 0.06, 0.5, S.trim, 1.15, 2.52, f + 0.2);
      if (r1 < 0.55) { B.cyl(0.3, 0.22, 0.7, M.clay, -1.5, 0, f + 0.6, 8); B.cyl(0.22, 0.16, 0.5, M.clay, -2.1, 0, f + 0.5, 8); } else B.box(1.5, 0.42, 0.45, M.wood, -w * 0.33, 0.1, f + 0.5);
      if (r2 < 0.35) { B.box(0.8, 0.8, 0.8, M.wood, w / 2 + 0.9, 0.2, -d * 0.2); B.box(0.6, 0.6, 0.6, M.wood, w / 2 + 0.85, 1.0, -d * 0.2, false, 2, 0.4); }
      if (S.chimney && r3 < 0.6) B.box(0.7, 2.2, 0.7, S.base, w * 0.28, h + 0.4, -d * 0.18);
    });
    return roofs;
  }
  // a round house of packed snow: rings of cut blocks, an entrance tunnel, a smoke hole, a hide over the door
  _snowHut(C, x, z, yaw, w, S, enter) {
    const M = this.M, y = this.gy(x, z) - 0.25, A = this.at(C, x, z, yaw, y), r = w * 0.56;
    A.cyl(r, r + 0.25, 1.0, M.ice, 0, -0.2, 0, 16, true); A.geo(new THREE.SphereGeometry(r, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), M.snowHouse, 0, 0.75, 0).scale.y = 0.86;
    A.geo(tunnelGeo(1.25, 2.4), M.snowHouse, 0, 0.35, r + 0.5); A.box(2.2, 0.9, 2.0, M.ice, 0, -0.25, r + 0.5, true);
    this.detail(C, x, z, () => { const B = this.at(C, x, z, yaw, y);
      for (const [k, yy] of [[0.955, 1.35], [0.8, 2.15], [0.55, 2.8]].map(([k, v]) => [k, 0.75 + (v - 0.75) * r / 3.6])) B.geo(new THREE.TorusGeometry(r * k + 0.03, 0.045, 4, 22).rotateX(Math.PI / 2), M.iceLine, 0, yy, 0, 0, false);
      B.geo(new THREE.TorusGeometry(1.22, 0.13, 5, 12, Math.PI), M.bone || S.trim, 0, 0.4, r + 1.72); B.box(1.5, 1.45, 0.08, M.clothB, 0, 0.1, r + 1.6);
      B.cyl(0.32, 0.4, 0.5, M.ice, 0, 0.7 + r * 0.85, 0, 8); B.box(0.1, 1.9, 0.1, S.trim, 1.9, 0, r + 1.4); B.cyl(0.16, 0.16, 0.34, M.lamp, 1.9, 1.85, r + 1.4, 6);
      B.box(1.0, 0.3, 2.2, M.wood, -r - 0.9, 0.15, 0.4); for (const s of [-1, 1]) B.box(0.08, 0.1, 2.6, S.trim, -r - 0.9 + s * 0.45, 0, 0.4); B.ball(0.5, M.fur, -r - 0.9, 0.65, 0.2, 0.55); });
    return [];
  }
  // a tent of hides on leaning poles
  _tent(C, x, z, yaw, w, S) {
    const M = this.M, y = this.gy(x, z) - 0.1, A = this.at(C, x, z, yaw, y), r = w * 0.5, h = w * 0.82;
    A.geo(new THREE.ConeGeometry(r, h, 9, 1, true), M.hide, 0, h / 2, 0); A.cyl(r * 1.04, r * 1.1, 0.35, M.snowHouse, 0, 0, 0, 9); C.cols.push(this.col.addCircle(x, z, r * 0.82, y - 1, y + h, 'city'));
    this.detail(C, x, z, () => { const B = this.at(C, x, z, yaw, y);
      for (let k = 0; k < 5; k++) { const a = k / 5 * 6.28, m = B.cyl(0.05, 0.06, 1.5, S.trim, Math.sin(a) * 0.22, h - 0.35, Math.cos(a) * 0.22, 5); m.rotation.set(Math.cos(a) * 0.35, 0, -Math.sin(a) * 0.35); }
      B.geo(new THREE.CylinderGeometry(r * 0.62, r * 0.74, 0.5, 9, 1, true), M.clothB, 0, h * 0.32, 0, 0, false); const f = B.box(1.1, 1.9, 0.08, M.clothB, 0, 0.1, r * 0.83); f.rotation.x = -0.5; f.rotation.order = 'YXZ'; });
    return [];
  }
  tree(C, x, z, kind = 'round', s = 1) { const M = this.M, y = this.gy(x, z);
    this.detail(C, x, z, () => { const B = this.at(C, x, z, x * 3 + z, y);
      if (kind === 'palm') { B.cyl(0.14, 0.24, 4.6 * s, M.wood, 0, 0, 0, 6); for (let k = 0; k < 7; k++) { const m = B.box(0.5, 0.06, 2.6 * s, M.leaf, Math.sin(k * 0.9) * 1.1 * s, 4.5 * s, Math.cos(k * 0.9) * 1.1 * s, false, 2, k * 0.9); m.rotation.order = 'YXZ'; m.rotation.x = 0.4; } }
      else if (kind === 'pine') { B.cyl(0.12, 0.2, 1.4 * s, M.wood, 0, 0, 0, 6); for (let k = 0; k < 3; k++) B.cone((1.7 - k * 0.45) * s, 2.0 * s, M.leafD, 0, (0.9 + k * 1.15) * s, 0, 7); }
      else { const r = kind === 'red', q = B.cyl(0.13 * s, 0.26 * s, 2.6 * s, M.woodD, 0, 0, 0, 6); q.rotation.z = 0.06;
        for (const [a, d, h, k] of [[0, 0, 3.7, 1.25], [0.4, 1.1, 3.0, 1.0], [2.3, 1.15, 2.8, 0.95], [4.2, 1.1, 3.15, 1.0], [5.5, 0.8, 2.55, 0.8], [3.2, 0.6, 3.5, 0.9]]) B.geo(leafGeo(k * s, h * 7 + x), (k * 20 | 0) % 2 ? (r ? M.leafR2 : M.leafD) : (r ? M.leafR : M.leaf), Math.cos(a) * d * s, h * s, Math.sin(a) * d * s, a); } }); }
  // a lamp on a post
  post(C, x, z, style) { const M = this.M, y = this.gy(x, z);
    this.detail(C, x, z, () => { const B = this.at(C, x, z, 0, y);
      if (style === 'ice') { B.cyl(0.16, 0.28, 1.7, M.ice, 0, 0, 0, 6); B.geo(new THREE.OctahedronGeometry(0.34), M.lamp, 0, 2.05, 0); }
      else if (style === 'fire') { B.cyl(0.15, 0.28, 1.3, M.fireWall, 0, 0, 0, 6); B.cyl(0.55, 0.28, 0.45, M.iron, 0, 1.3, 0, 8); B.cone(0.36, 0.9, M.flame, 0, 1.65, 0, 6); }
      else { B.box(0.14, 2.9, 0.14, M.beam, 0, 0, 0); B.box(0.9, 0.1, 0.1, M.beam, 0.35, 2.7, 0); B.cyl(0.2, 0.2, 0.46, M.lantern, 0.7, 2.15, 0, 7); B.cyl(0.05, 0.28, 0.14, M.beam, 0.7, 2.6, 0, 7); } }); }
  stall(C, x, z, yaw, k) { const M = this.M, y = this.gy(x, z); C.cols.push(this.col.addBox(x, z, 1.5, 0.8, yaw, y - 1, y + 1, 'city'));
    this.detail(C, x, z, () => { const B = this.at(C, x, z, yaw, y), aw = [M.cloth, M.clothG, M.clothR, M.clothB][k % 4];
      B.box(3, 0.95, 1.5, M.wood, 0, 0, 0); for (const sx of [-1, 1]) for (const sz of [-1, 1]) B.box(0.1, sz > 0 ? 2.3 : 2.8, 0.1, M.beam, sx * 1.55, 0, sz * 1.1);
      const r = B.box(3.7, 0.08, 2.9, aw, 0, 2.5, 0); r.rotation.order = 'YXZ'; r.rotation.x = 0.19; for (let q = 0; q < 6; q++) B.box(0.3, 0.3, 0.05, q % 2 ? aw : M.bright, -1.5 + q * 0.6, 2.0, 1.42);
      const goods = [M.fruitR, M.fruitG, M.fruitO, M.clay]; for (let q = 0; q < 4; q++) { B.box(0.62, 0.14, 1.1, M.beam, -1.05 + q * 0.7, 0.95, 0); for (let n = 0; n < 4; n++) B.ball(0.14, goods[(q + k) % 4], -1.17 + q * 0.7 + (n % 2) * 0.24, 1.16, -0.25 + (n >> 1) * 0.42); } }); }
  statue(C, x, z, yaw, mat, s = 1) {   // a standing guardian in long robes, hands on a staff
    const A = this.at(C, x, z, yaw); A.box(3 * s, 1.6 * s, 3 * s, mat, 0, -0.3, 0, true); A.cyl(0.62 * s, 1.15 * s, 3.4 * s, mat, 0, 1.3 * s, 0, 9); A.cyl(0.85 * s, 0.7 * s, 1.0 * s, mat, 0, 4.6 * s, 0, 9); A.ball(0.55 * s, mat, 0, 6.15 * s, 0, 1.15); A.cyl(0.1 * s, 0.1 * s, 5.4 * s, mat, 0, 1.3 * s, 1.0 * s, 6); for (const q of [-1, 1]) A.box(0.32 * s, 1.5 * s, 0.42 * s, mat, q * 0.62 * s, 3.6 * s, 0.55 * s); }
  // ---------------- walls ----------------
  // a paved way from a to b, w wide, lying on the ground (laid in short lengths so each belongs to its square)
  *pave(C, ax, az, bx, bz, w, mat) {
    const L = Math.hypot(bx - ax, bz - az), n = Math.max(1, Math.round(L / 24)), ux = (bx - ax) / L, uz = (bz - az) / L, sl = L / n;
    for (let i = 0; i < n; i++) { const mx = ax + ux * (i + 0.5) * sl, mz = az + uz * (i + 0.5) * sl, P = [], U = [], I = [], nl = 6, nw = 4;
      for (let a = 0; a <= nl; a++) for (let b = 0; b <= nw; b++) { const s = (a / nl - 0.5) * sl, t = (b / nw - 0.5) * w, x = mx + ux * s - uz * t, z = mz + uz * s + ux * t; P.push(x - mx, this.gy(x, z) + 0.07, z - mz); U.push(t / 3, (s + i * sl) / 3); }
      for (let a = 0; a < nl; a++) for (let b = 0; b < nw; b++) { const q = a * (nw + 1) + b; I.push(q, q + 1, q + nw + 1, q + 1, q + nw + 2, q + nw + 1); }
      const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(U, 2)); g.setIndex(I); g.computeVertexNormals(); if (g.attributes.normal.getY(0) < 0) { for (let k = 0; k < I.length; k += 3) { const t = I[k]; I[k] = I[k + 1]; I[k + 1] = t; } g.setIndex(I); g.computeVertexNormals(); }
      this._mesh(C, g, mat, mx, 0, mz, 0, false); yield; }
  }
  _steep(x, z, r = 7) { const a = this.gy(x - r, z), b = this.gy(x + r, z), c = this.gy(x, z - r), d = this.gy(x, z + r); return Math.max(a, b, c, d) - Math.min(a, b, c, d) > r * 0.55; }
  // a ring of wall with a walk, battlements, towers, and a gatehouse at each of the given angles
  *wall(C, cx, cz, R, h, thick, S, gates, sides = 48, every = 4) {
    const seg = (Math.PI * 2 * R) / sides, M = this.M, gap = 8 / R, angd = (a, b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)));
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5) / sides * Math.PI * 2; if (gates.some((g) => angd(a, g) < gap + Math.PI / sides * 0.2)) continue;
      const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R; if (this._steep(x, z, 11) || this.gy(x, z) < -4) continue; const A = this.at(C, x, z, Math.atan2(Math.cos(a), Math.sin(a)), this.gy(x, z) - 1.5);
      A.box(seg + 0.5, h + 1.5, thick, S.wall, 0, 0, 0, true, 3); A.box(seg + 0.5, 1.9, thick + 0.9, S.base, 0, 0, 0); A.box(seg + 0.6, 0.45, thick + 0.7, S.trim, 0, h + 0.6, 0);
      const n = Math.max(3, Math.round(seg / 3.4)); for (let k = 0; k < n; k++) A.box(seg / n * 0.55, 1.0, 0.55, S.wall, -seg / 2 + (k + 0.5) * seg / n, h + 1.5, thick / 2);
      if (i % every === 0) { const tw = thick * 1.9;
        if (S.round) { A.cyl(tw * 0.6, tw * 0.74, h + 5, S.wall, 0, 0, 0, 12, true); A.cyl(tw * 0.72, tw * 0.72, 0.5, S.trim, 0, h + 4.6, 0, 12); A.cone(tw * 0.78, tw * 1.05, S.roof, 0, h + 5.1, 0, 12); }
        else { A.box(tw, h + 5, tw, S.wall, 0, 0, 0, true, 3); A.box(tw + 0.5, 0.5, tw + 0.5, S.trim, 0, h + 4.7, 0); A.hip(tw + 2.6, tw + 2.6, tw * 0.5, S.roof, 0, h + 5.2, 0, 0.6); A.box(0.3, 1.1, 0.3, M.gold, 0, h + 5 + tw * 0.5, 0); } }
      if (i % 3 === 0) yield;
    }
    for (const g of gates) { this._gatehouse(C, cx + Math.cos(g) * R, cz + Math.sin(g) * R, Math.atan2(Math.cos(g), Math.sin(g)), h, thick, S); yield; }
  }
  _gatehouse(C, x, z, yaw, h, thick, S) {
    const A = this.at(C, x, z, yaw, this.gy(x, z) - 1.2), M = this.M, t = thick + 2.4;
    for (const s of [-1, 1]) { if (S.round) { A.cyl(3.4, 4.0, h + 7, S.wall, s * 8.6, 0, 0, 14, true); A.cone(4.4, 6.5, S.roof, s * 8.6, h + 7, 0, 12); A.cyl(3.9, 3.9, 0.6, S.trim, s * 8.6, h + 6.5, 0, 14); }
      else { A.box(6.4, h + 3.5, t + 1.5, S.wall, s * 8.4, 0, 0, true, 3); A.hip(9.4, t + 5, 3, S.roof, s * 8.4, h + 3.5, 0, 0.8); } }
    A.box(11, h * 0.34, t, S.wall, 0, h * 0.78, 0, false, 3); A.geo(new THREE.TorusGeometry(5, 0.55, 6, 18, Math.PI), S.trim, 0, h * 0.36, t / 2); A.geo(new THREE.TorusGeometry(5, 0.55, 6, 18, Math.PI), S.trim, 0, h * 0.36, -t / 2);
    if (!S.round) { A.box(17, 4.2, t - 0.6, S.hall || S.wall, 0, h + 1.4, 0); A.hip(21, t + 4.2, 2.2, S.roof, 0, h + 5.2, 0, 1); A.box(12.5, 2.6, t - 2, S.hall || S.wall, 0, h + 6.6, 0); A.hip(16.5, t + 2.6, 3.6, S.roof, 0, h + 9.0, 0, 1.1); A.box(6, 0.4, 0.45, M.gold, 0, h + 12.4, 0); for (let k = -2; k <= 2; k++) for (const s of [-1, 1]) A.cyl(0.28, 0.28, 3.9, S.pillar || S.trim, k * 3.4, h + 1.4, s * (t / 2 + 0.1), 7); }
    else { A.box(13, 1.6, t + 0.4, S.trim, 0, h * 1.1, 0); for (const k of [-1, 0, 1]) A.geo(new THREE.OctahedronGeometry(1), M.crystal, k * 3.4, h * 1.1 + 2.6, 0).scale.y = 2.2; }
    for (const s of [-1, 1]) { const b = A.box(1.7, h * 0.55, 0.1, S.flag, s * 8.5, h * 0.4, t / 2 + (S.round ? 2.2 : 0.95)); b.castShadow = false; A.geo(new THREE.TorusGeometry(0.5, 0.1, 5, 14), M.gold, s * 8.5, h * 0.76, t / 2 + (S.round ? 2.3 : 1.05)); }
  }
  // the gate angles: where the roads reach the town
  gatesOf(o) {
    const out = [];
    for (const R of ROADS) for (const p of [R[0], R[R.length - 1]]) { const d = Math.hypot(p[0] - o.x, p[1] - o.z); if (d < o.r * 1.6) { const q = p === R[0] ? R[1] : R[R.length - 2]; const a = Math.atan2(q[1] - o.z, q[0] - o.x); if (!out.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.5)) out.push(a); } }
    if (!out.length) out.push(Math.PI / 2);
    return out;
  }
  _new(key) { const g = new THREE.Group(); this.scene.add(g); return { key, g, cols: [], rooms: [], keep: [], people: [], chunks: new Map(), o: OUTER[key], ready: false }; }
  // houses in rings round the middle, their fronts on the ring streets; the avenues from the gates stay open
  *_rings(C, cx, cz, r0, r1, gates, o) {
    const rr = o.rr; let row = 0;
    for (let r = r0; r < r1; r += row % 2 ? 11.5 : 17, row++) {
      const n = Math.floor(Math.PI * 2 * r / o.arc), out = row % 2 === 0;
      for (let i = 0; i < n; i++) {
        const a = (i + (row >> 1) * 0.37) / n * Math.PI * 2, x = cx + Math.cos(a) * r, z = cz + Math.sin(a) * r, g = rr();
        if (gates.some((b) => { const q = Math.atan2(Math.sin(a - b), Math.cos(a - b)); return Math.cos(q) > 0 && Math.abs(Math.sin(q)) * r < o.avenue; }) || o.skip?.(x, z)) continue;
        if (g < 0.07) { this.tree(C, x, z, o.tree, 1 + rr() * 0.5); this.tree(C, x + 3, z - 2, o.tree, 0.8 + rr() * 0.4); continue; }
        const yaw = Math.atan2(Math.cos(a), Math.sin(a)) + (out ? Math.PI : 0);
        o.house(x, z, yaw, r, i); yield;
      }
    }
    // the avenues: lamps and trees on both sides
    for (const b of gates) for (let r = r0; r < r1; r += 15) for (const s of [-1, 1]) { const x = cx + Math.cos(b) * r - Math.sin(b) * s * (o.avenue - 2.4), z = cz + Math.sin(b) * r + Math.cos(b) * s * (o.avenue - 2.4); if (o.skip?.(x, z)) continue; if (Math.round(r / 15) % 2) this.post(C, x, z, o.lamp); else this.tree(C, x, z, o.tree, 1.1); }
  }
  // ================= the cities =================
  *_earthCity(C, big) {
    const o = C.o, M = this.M, rr = mulberry32(o.x | 0), R = o.r * 0.92, gates = this.gatesOf(o), G0 = gates[0];
    const W = { wall: M.earthWall, base: M.earthDark, trim: M.earthTrim, roof: M.greenRoof, hall: M.earthHouse, pillar: M.pillar, flag: M.clothG };
    yield* this.wall(C, o.x, o.z, R, big ? 15 : 8, big ? 5 : 3, W, gates, big ? 72 : 36, big ? 6 : 4);
    const pr = big ? R * 0.27 : R * 0.24, mr = R * 0.6;
    if (big) { yield* this.wall(C, o.x, o.z, mr, 10, 3.2, W, gates, 56, 7); yield* this.wall(C, o.x, o.z, pr, 9, 3, { ...W, wall: M.earthRed }, [G0], 28, 4); }
    const yawP = Math.atan2(Math.cos(G0), Math.sin(G0)); yield* this._earthPalace(C, o.x, o.z, yawP, big);
    const low = { wall: M.earthHouse, roof: M.brownRoof, trim: M.beam, base: M.earthDark, door: M.wood, kind: 'hip', lift: 0.35, beams: true, chimney: true }, mid = { ...low, roof: M.greenRoof, lift: 0.5 }, rich = { ...mid, wall: M.cream, trim: M.pillar, door: M.beam, lift: 0.7, floors: 2 };
    const mk = [o.x + Math.cos(G0 + 0.55) * R * 0.44, o.z + Math.sin(G0 + 0.55) * R * 0.44];
    yield* this._rings(C, o.x, o.z, pr + 15, R - 14, gates, { rr, arc: big ? 16.5 : 14, avenue: big ? 11 : 7, tree: 'round', lamp: 'wood',
      skip: (x, z) => { const d = Math.hypot(x - o.x, z - o.z); return (big && Math.abs(d - mr) < 11) || (big && Math.hypot(x - mk[0], z - mk[1]) < 34); },
      house: (x, z, yaw, r) => { const S = big ? (r < mr ? (rr() < 0.55 ? rich : mid) : (rr() < 0.4 ? mid : low)) : (rr() < 0.5 ? mid : low), w = 8 + rr() * 3.6, d = 6.4 + rr() * 2; const en = S !== rich && (C.entered || 0) < 14 && rr() < 0.05; this.house(C, x, z, yaw, w, d, 3.5 + rr() * 0.7, S, en); } });
    for (const g of gates) yield* this.pave(C, o.x + Math.cos(g) * (R + 12), o.z + Math.sin(g) * (R + 12), o.x + Math.cos(g) * (g === G0 ? (big ? 44 : 22) : pr + 6), o.z + Math.sin(g) * (g === G0 ? (big ? 44 : 22) : pr + 6), big ? 15 : 9, M.pave);
    if (big) { yield* this.pave(C, mk[0] - 30, mk[1], mk[0] + 30, mk[1], 60, M.pave); yield* this.pave(C, mk[0], mk[1], o.x + Math.cos(G0) * R * 0.4, o.z + Math.sin(G0) * R * 0.4, 8, M.pave); }
    // the market square: two rings of stalls round a fountain
    const sq = big ? mk : [o.x + Math.cos(G0) * pr * 1.25, o.z + Math.sin(G0) * pr * 1.25];
    if (big) { for (let k = 0; k < 18; k++) { const a = k / 18 * 6.283; this.stall(C, sq[0] + Math.cos(a) * 24, sq[1] + Math.sin(a) * 24, Math.atan2(-Math.cos(a), -Math.sin(a)), k); } for (let k = 0; k < 8; k++) { const a = k / 8 * 6.283 + 0.2; this.stall(C, sq[0] + Math.cos(a) * 13, sq[1] + Math.sin(a) * 13, Math.atan2(Math.cos(a), Math.sin(a)), k + 1); }
      const F = this.at(C, sq[0], sq[1], 0); F.cyl(4, 4.3, 0.9, M.earthTrim, 0, -0.1, 0, 18, true); F.cyl(3.5, 3.5, 0.1, M.pondB, 0, 0.82, 0, 18); F.cyl(0.6, 0.9, 2.6, M.earthTrim, 0, 0, 0, 10); F.cyl(1.7, 0.6, 0.5, M.earthTrim, 0, 2.5, 0, 12); F.ball(0.55, M.jade, 0, 3.5, 0); }
    else for (let k = 0; k < 6; k++) this.stall(C, sq[0] + (k - 2.5) * 4.4 * -Math.sin(G0), sq[1] + (k - 2.5) * 4.4 * Math.cos(G0), yawP, k);
    for (const s of [-1, 1]) { const q = pr + 12; this.statue(C, o.x + Math.cos(G0) * q - Math.sin(G0) * s * 15, o.z + Math.sin(G0) * q + Math.cos(G0) * s * 15, yawP, M.earthTrim, big ? 1.5 : 1); }
    C.spots = { plaza: V(sq[0] + 8, 0, sq[1] + 8), gate: gates.map((g) => V(o.x + Math.cos(g) * (R - 8), 0, o.z + Math.sin(g) * (R - 8))) };
  }
  // the palace of the Earth Realm: three stone terraces, a broad stair, a hall of red pillars under two great roofs,
  // four corner pavilions and long side halls round the court
  *_earthPalace(C, x, z, yaw, big) {
    const M = this.M, k = big ? 1 : 0.5, A = this.at(C, x, z, yaw, this.gy(x, z) - 0.6), T = 2.6 * (big ? 1 : 0.8);
    for (let t = 0; t < 3; t++) { const w = (74 - t * 11) * k, d = (60 - t * 10) * k; A.box(w, T + 0.6, d, M.earthTrim, 0, t * T, -5 * k, true, 3); A.box(w + 0.6, 0.35, d + 0.6, M.earthWall, 0, (t + 1) * T + 0.4, -5 * k);
      for (let q = 0; q <= 14; q++) for (const s of [-1, 1]) A.box(0.35, 0.9, 0.35, M.cream, (q / 14 - 0.5) * (w - 0.8), (t + 1) * T + 0.7, -5 * k + s * (d / 2 - 0.3)); yield; }
    const top = T * 3 + 0.6; for (let s = 0; s < 14; s++) A.box(15 * k, top * (1 - s / 14), 1.15, M.cream, 0, 0, (25 * k) - 5 * k - 4 * k + s * 1.1, true);
    const H = 8 * (big ? 1 : 0.65), hw = 38 * k, hd = 22 * k; A.box(hw, H, hd, M.earthRed, 0, top, -7 * k, true, 3); yield;
    for (let q = 0; q < 10; q++) for (const s of [-1, 1]) A.cyl(0.55 * k + 0.1, 0.62 * k + 0.1, H, M.pillar, (q / 9 - 0.5) * (hw + 4 * k), top, -7 * k + s * (hd / 2 + 2.4 * k), 10);
    A.hip(hw + 13 * k, hd + 13 * k, 4.4 * k + 0.6, M.greenRoof, 0, top + H, -7 * k, 2 * k); A.box(hw * 0.7, 5 * k + 1, hd * 0.66, M.earthRed, 0, top + H + 2 * k, -7 * k); A.hip(hw * 0.7 + 10 * k, hd * 0.66 + 10 * k, 7 * k, M.greenRoof, 0, top + H + 7 * k + 0.6, -7 * k, 2.2 * k);
    const rt = top + H + 14 * k + 0.4; A.box(hw * 0.34, 0.8 * k, 0.9 * k, M.gold, 0, rt, -7 * k); for (const s of [-1, 1]) A.cone(0.9 * k, 3 * k, M.gold, s * hw * 0.18, rt, -7 * k, 6); A.ball(1.5 * k, M.jade, 0, rt + 2 * k, -7 * k); yield;
    A.box(5 * k, 6 * k, 0.4, M.beam, 0, top, -7 * k + hd / 2 + 0.1); A.box(7 * k, 1.1 * k, 0.5, M.gold, 0, top + 6.2 * k, -7 * k + hd / 2 + 0.1); for (const s of [-1, 1]) { A.box(2 * k, 6 * k, 0.12, M.clothG, s * 9 * k, top + 1, -7 * k + hd / 2 + 2.9 * k); }
    for (const sx of [-1, 1]) for (const sz of [-1, 1]) { const px = sx * 46 * k, pz = -5 * k + sz * 33 * k; A.box(9 * k, 9 * k, 9 * k, M.earthTrim, px, 0, pz, true, 3); A.hip(15 * k, 15 * k, 3 * k, M.greenRoof, px, 9 * k, pz, 1.4 * k); A.box(6 * k, 4 * k, 6 * k, M.earthRed, px, 11 * k, pz); A.hip(11 * k, 11 * k, 4.4 * k, M.greenRoof, px, 15 * k, pz, 1.4 * k); A.cone(0.5, 2, M.gold, px, 19 * k, pz, 6); yield; }
    for (const s of [-1, 1]) { A.box(8 * k, 5 * k, 44 * k, M.cream, s * 46 * k, 0, -5 * k, true, 3); A.hip(13 * k, 50 * k, 3.6 * k, M.greenRoof, s * 46 * k, 5 * k, -5 * k, 1.2 * k); }
    if (big) for (let q = 0; q < 10; q++) { const [tx, tz] = A.P((q % 2 ? 1 : -1) * (16 + (q >> 1) * 5.5), 40); this.tree(C, tx, tz, 'round', 1.3); this.post(C, ...A.P((q % 2 ? 1 : -1) * 12, 30 + (q >> 1) * 7), 'wood'); }
  }
  *_waterCity(C) {
    const o = C.o, M = this.M, rr = mulberry32(911), R = o.r * 0.9, gates = this.gatesOf(o);
    const W = { wall: M.ice, base: M.iceDeep, trim: M.snowHouse, roof: M.iceRoof, flag: M.clothB, round: true };
    yield* this.wall(C, o.x, o.z, R, 14, 4.4, W, gates, 64, 4);
    yield* this._icePalace(C, o.x, o.z - R * 0.62);
    const px = o.x, pz = o.z - R * 0.62, rc = R * 0.55;
    const canal = (x, z, w = 14) => { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); return (dz < 0 && Math.abs(dx) < w) || Math.abs(dz) < w || Math.abs(d - rc) < w; };
    const opens = [[30, 28, 20], [24, -138, 14], [-60, -215, 18], [55, -212, 24], [0, 150, 12]];
    const skip = (x, z) => canal(x, z, 15.5) || Math.hypot(x - px, z - pz) < 46 || opens.some(([ax, az, ar]) => Math.hypot(x - o.x - ax, z - o.z - az) < ar + 4);
    const hall = { wall: M.ice, roof: M.iceRoof, trim: M.iceTrim, base: M.iceDeep, door: M.clothB, lamp: M.lamp, kind: 'hip', lift: 0.8, over: 1.3 }, high = { ...hall, floors: 2, wall: M.iceWhite }, hut = { kind: 'dome', trim: M.beam };
    yield* this._rings(C, o.x, o.z, 24, R - 13, gates, { rr, arc: 15.5, avenue: 9, tree: 'pine', lamp: 'ice', skip,
      house: (x, z, yaw, r) => { const q = rr(); if (q < 0.26) this.house(C, x, z, yaw, 6.4 + rr(), 6.4, 2.4, hut); else if (q > 0.93) this._iceTower(C, x, z, yaw); else this.house(C, x, z, yaw, 8 + rr() * 3, 6.6 + rr() * 1.4, 3.6, q > 0.6 ? high : hall, (C.entered || 0) < 12 && q < 0.31); } });
    // ice bridges over the canals (walkable): an arch of blocks under the deck, parapets, a lamp at each corner
    const bridge = (bx, bz, yaw, len) => { const A0 = this.at(C, bx, bz, yaw, 0), e = [A0.P(0, len / 2 + 1), A0.P(0, -len / 2 - 1)].map(([x, z]) => this.gy(x, z)), y = Math.max(...e, 1.2), B = this.at(C, bx, bz, yaw, y - 0.6);
      B.box(6, 0.75, len, M.iceWhite, 0, 0, 0, true); for (const s of [-1, 1]) { B.box(0.4, 1.0, len, M.ice, s * 3, 0.7, 0, true); B.geo(new THREE.TorusGeometry(len * 0.31, 0.55, 5, 16, Math.PI).rotateY(Math.PI / 2), M.iceDeep, s * 2.6, -len * 0.31 - 0.1, 0); for (const q of [-1, 1]) { B.cyl(0.4, 0.5, 2.2, M.ice, s * 3, 0.6, q * len / 2, 8); B.geo(new THREE.OctahedronGeometry(0.42), M.lamp, s * 3, 3.2, q * len / 2); } } };
    for (const [bx, bz, yaw] of [[o.x + R * 0.3, o.z, 0], [o.x - R * 0.3, o.z, 0], [o.x, o.z - R * 0.3, Math.PI / 2], [o.x + R * 0.75, o.z, 0], [o.x - R * 0.75, o.z, 0], [o.x, o.z, 0]]) { bridge(bx, bz, yaw, 27); yield; }
    for (const g of [...gates, 0.4, 2.2, 4.0, 5.4]) bridge(o.x + Math.cos(g) * rc, o.z + Math.sin(g) * rc, Math.atan2(Math.cos(g), Math.sin(g)), 27);
    yield;
    // the quays: kerbs of white ice and lamps along the water, long boats moored below
    const quay = (x, z, yaw, n) => { if (Math.hypot(x - px, z - pz) < 40 || this.gy(x, z) < 2) return; const y = this.gy(x, z), A = this.at(C, x, z, yaw, y - 0.3); A.box(0.8, 0.85, 9.6, M.iceWhite, 0, 0, 0); if (n % 2 === 0) this.post(C, x, z, 'ice'); };
    for (let q = 14; q < R - 12; q += 10) { const n = (q / 10) | 0; for (const s of [-1, 1]) { for (const e of [-1, 1]) if (Math.abs(q - rc) > 13 && Math.abs(q - R * 0.3) > 5 && Math.abs(q - R * 0.75) > 5) quay(o.x + e * q, o.z + s * 12, Math.PI / 2, n); if (Math.abs(q - rc) > 13 && Math.abs(q - R * 0.3) > 5) quay(o.x + s * 12, o.z - q, 0, n); } if (n % 4 === 0) yield; }
    for (let i = 0; i < 90; i++) { const a = i / 90 * 6.2832; for (const s of [-1, 1]) { const x = o.x + Math.cos(a) * (rc + s * 12), z = o.z + Math.sin(a) * (rc + s * 12); if (Math.abs(z - o.z) < 14 || (z < o.z && Math.abs(x - o.x) < 14) || [...gates, 0.4, 2.2, 4.0, 5.4].some((g) => Math.abs(Math.sin(a - g)) * rc < 5 && Math.cos(a - g) > 0)) continue; quay(x, z, -a, i); } if (i % 9 === 0) yield; }
    for (let i = 0; i < 16; i++) { const a = i / 16 * 6.283 + 0.15, x = o.x + Math.cos(a) * (rc + 4), z = o.z + Math.sin(a) * (rc + 4); this._longBoat(C, x, z, -a); } for (const [x, z, r] of [[60, 3, 1.57], [120, -3, 1.57], [-80, 3, 1.57], [-3, -60, 0], [4, -110, 0]]) this._longBoat(C, o.x + x, o.z + z, r);
    // the training plaza by the great canal: a ring of pillars round a frozen pool
    { const x = o.x + 30, z = o.z + 40; for (let k = 0; k < 8; k++) { const a = k / 8 * 3.4 - 0.1; const qx = o.x + 30 + Math.cos(a) * 17, qz = o.z + 28 + Math.sin(a) * 17; const A = this.at(C, qx, qz, 0); A.cyl(0.7, 0.9, 5, M.iceWhite, 0, -0.2, 0, 9, true); A.geo(new THREE.OctahedronGeometry(0.8), M.lamp, 0, 5.7, 0); } void x; void z; }
    C.spots = { plaza: V(o.x + 20, 0, o.z + 20), gate: gates.map((g) => V(o.x + Math.cos(g) * (R - 8), 0, o.z + Math.sin(g) * (R - 8))) };
  }
  _longBoat(C, x, z, yaw) { const M = this.M; this.detail(C, x, z, () => { const A = this.at(C, x, z, yaw, 0.15); const h = A.geo(new THREE.SphereGeometry(1, 10, 5, 0, Math.PI * 2, Math.PI / 2, Math.PI / 2), M.woodD, 0, 0.35, 0); h.scale.set(0.85, 0.8, 3.6); A.box(1.2, 0.08, 5.2, M.wood, 0, 0.18, 0); for (const s of [-1, 1]) { const p = A.cyl(0.07, 0.12, 1.2, M.woodD, 0, 0.2, s * 3.4, 6); p.rotation.x = s * 0.4; } A.box(0.8, 0.45, 0.9, M.clothB, 0, 0.25, 1.1); }); }
  _iceTower(C, x, z, yaw) { const M = this.M, A = this.at(C, x, z, yaw, this.gy(x, z) - 0.4); A.cyl(3.2, 3.9, 1.4, M.iceDeep, 0, 0, 0, 12, true); A.cyl(2.5, 3.0, 9, M.iceWhite, 0, 1, 0, 12, true); A.cyl(3.2, 3.0, 0.7, M.snowHouse, 0, 9.6, 0, 12); A.cyl(1.9, 2.1, 5, M.ice, 0, 10, 0, 12); A.cone(2.7, 5.5, M.iceRoof, 0, 14.8, 0, 12); A.geo(new THREE.OctahedronGeometry(0.7), M.crystal, 0, 21, 0).scale.y = 2;
    this.detail(C, x, z, () => { const B = this.at(C, x, z, yaw, A.y); for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; B.box(0.7, 1.4, 0.2, M.win, Math.sin(a) * 2.72, 5.5, Math.cos(a) * 2.72, false, 2, a); B.box(0.5, 1.1, 0.2, M.win, Math.sin(a) * 2.0, 11.6, Math.cos(a) * 2.0, false, 2, a); } B.box(1.4, 2.3, 0.2, M.clothB, 0, 1.2, 3.1); }); }
  // the palace of the northern chiefs on the great canal: stepped terraces with arcades, frozen falls between them, a
  // nave with a tall spire and eight lesser ones
  *_icePalace(C, x, z) {
    const M = this.M, A = this.at(C, x, z, 0, this.gy(x + 16, z + 20) - 0.6), steps = [[58, 44, 6], [44, 33, 6], [30, 23, 7]]; let y = 0;
    for (const [w, d, h] of steps) { A.box(w, h, d, M.ice, 0, y, 0, true, 3); A.box(w + 1, 0.7, d + 1, M.snowHouse, 0, y + h - 0.3, 0);
      const n = Math.round(w / 6.5); for (let k = 0; k < n; k++) { const lx = (k + 0.5) / n * w - w / 2; if (Math.abs(lx) < 5) continue; A.geo(new THREE.TorusGeometry(1.9, 0.35, 5, 12, Math.PI), M.iceWhite, lx, y + h * 0.42, d / 2 + 0.1); A.box(3.2, h * 0.42, 0.2, M.iceDeep, lx, y + 0.1, d / 2 + 0.05); for (const s of [-1, 1]) A.box(0.6, h * 0.45, 0.5, M.iceWhite, lx + s * 1.9, y, d / 2 + 0.1); }
      for (const s of [-1, 1]) { const f = A.box(4.2, h + 0.4, 0.5, M.fall, s * w * 0.38, y, d / 2 + 0.5); f.castShadow = false; }
      y += h; yield; }
    for (let s = 0; s < 22; s++) A.box(9, 19 * (1 - s / 22), 1.0, M.iceWhite, 0, 0, 12 + s * 0.95, true);
    A.box(20, 9, 15, M.iceWhite, 0, y, -1, true, 3); A.hip(26, 21, 7, M.iceRoof, 0, y + 9, -1, 2); A.geo(new THREE.TorusGeometry(3.2, 0.5, 6, 18, Math.PI), M.ice, 0, y + 3.6, 6.8); A.box(5.4, 5, 0.3, M.clothB, 0, y, 6.6); yield;
    A.cyl(3.0, 4.2, 22, M.ice, 0, y + 6, -3, 14); A.cyl(3.7, 3.7, 0.8, M.snowHouse, 0, y + 27.5, -3, 14); A.cone(3.6, 17, M.iceRoof, 0, y + 28, -3, 12); A.geo(new THREE.OctahedronGeometry(1.3), M.crystal, 0, y + 47, -3).scale.y = 2.4;
    for (const [lx, lz, h] of [[-27, 20, 24], [27, 20, 24], [-27, -20, 28], [27, -20, 28], [-19, 14, 32], [19, 14, 32], [-13, -11, 38], [13, -11, 38]]) { A.cyl(1.7, 2.3, h, M.iceWhite, lx, 0, lz, 10, true); A.cyl(2.3, 2.0, 0.6, M.snowHouse, lx, h - 0.2, lz, 10); A.cone(2.2, 8, M.iceRoof, lx, h + 0.3, lz, 10); A.geo(new THREE.OctahedronGeometry(0.55), M.crystal, lx, h + 9, lz).scale.y = 2; }
    for (const s of [-1, 1]) { A.box(2.2, 9, 0.12, M.clothB, s * 7, y - 1.5, 11.9); A.geo(new THREE.TorusGeometry(0.75, 0.12, 5, 16), M.iceWhite, s * 7, y + 5, 12.05); A.box(13, 0.9, 1.8, M.snowHouse, s * 23, 22, 17, false, 2, s * 0.64); } yield;
  }
  *_fireCity(C, kind) {
    const o = C.o, M = this.M, rr = mulberry32(o.z | 0), R = o.r * 0.9, gates = this.gatesOf(o), cap = kind === 'cap';
    const W = { wall: M.fireWall, base: M.fireDark, trim: M.fireTrim, roof: M.fireRoof, hall: M.fireHouse, pillar: M.blackWood, flag: M.clothR };
    if (kind !== 'port') yield* this.wall(C, o.x, o.z, R, kind === 'fort' ? 16 : 13, 4, W, gates, kind === 'fort' ? 28 : 56, 4);
    const px = o.x - (cap ? 10 : 0), pz = o.z + (cap ? 30 : 0);   // (clear of the volcano's foot)
    if (kind !== 'port') yield* this._firePalace(C, px, pz, cap);
    const low = { wall: M.fireHouse, roof: M.fireRoof, trim: M.blackWood, base: M.fireDark, door: M.blackWood, lamp: M.lanternR, kind: 'hip', lift: 0.9, over: 1.2, beams: true, chimney: true }, tall = { ...low, floors: 2, wall: M.fireCream, lift: 1.1 }, dark = { ...low, roof: M.darkRoof };
    yield* this._rings(C, o.x, o.z, kind === 'fort' ? 40 : 20, R - 13, gates, { rr, arc: 15, avenue: 9, tree: cap ? 'red' : 'pine', lamp: 'fire',
      skip: (x, z) => Math.hypot(x - px, z - pz) < (cap ? 66 : kind === 'fort' ? 30 : 16) || this.gy(x, z) < 1.6 || this._steep(x, z),
      house: (x, z, yaw) => { const q = rr(); if (q > 0.95) this._pagoda(C, x, z, yaw, 4, 5.4); else this.house(C, x, z, yaw, 7.6 + rr() * 3, 6.4 + rr() * 1.6, 3.5, q < 0.4 ? low : q < 0.62 ? dark : tall, (C.entered || 0) < 12 && q < 0.06); } });
    if (kind === 'port') { for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283, x = o.x + Math.cos(a) * 11, z = o.z + Math.sin(a) * 11; this.stall(C, x, z, Math.atan2(-Math.cos(a), -Math.sin(a)), k + 2); }
      for (let k = 0; k < 14; k++) { const a = rr() * 6.283, r = R * (0.7 + rr() * 0.35), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r; if (this.gy(x, z) < 1.2) continue; const A = this.at(C, x, z, rr() * 6); if (k % 3 === 0) { A.box(1.6, 13, 1.6, M.iron, 0, -0.5, 0, true); const j = A.box(0.9, 0.9, 12, M.iron, 0, 12, 4.5); j.rotation.order = 'YXZ'; j.rotation.x = -0.28; A.box(0.08, 7, 0.08, M.iron, 0, 6.6, 9.4); A.box(1.6, 1.4, 1.6, M.wood, 0, 5.2, 9.4); } else { A.box(2.4, 2.2, 2.4, M.wood, 0, 0, 0, true); A.box(1.7, 1.6, 1.7, M.woodD, 0.2, 2.2, 0.1, true); A.cyl(0.7, 0.7, 1.5, M.woodD, 2.2, 0, 0.6, 9, true); } } }
    for (const g of gates) yield* this.pave(C, o.x + Math.cos(g) * (R + 12), o.z + Math.sin(g) * (R + 12), o.x + Math.cos(g) * (cap ? 62 : kind === 'fort' ? 34 : 16), o.z + Math.sin(g) * (cap ? 62 : kind === 'fort' ? 34 : 16), 12, M.paveF);
    if (kind === 'port') yield* this.pave(C, o.x - 17, o.z, o.x + 17, o.z, 34, M.paveF); else if (cap) yield* this.pave(C, px - 34, pz - 56, px + 34, pz - 56, 26, M.paveF);
    // tall fire bowls at the gates and by the palace
    for (const g of gates) for (const s of [-1, 1]) { const x = o.x + Math.cos(g) * (R - 12) - Math.sin(g) * 13 * s, z = o.z + Math.sin(g) * (R - 12) + Math.cos(g) * 13 * s; if (this.gy(x, z) < 1.4) continue; const A = this.at(C, x, z, 0); A.cyl(1.0, 1.7, 7, M.fireDark, 0, -0.3, 0, 6, true); A.cyl(2.1, 1.0, 1.4, M.iron, 0, 6.7, 0, 10); A.cone(1.4, 3.6, M.flame, 0, 7.6, 0, 7); }
    C.spots = { plaza: V(px, 0, pz - (cap ? 58 : kind === 'fort' ? -34 : 0)), gate: gates.map((g) => V(o.x + Math.cos(g) * (R - 8), 0, o.z + Math.sin(g) * (R - 8))) };
  }
  // a tower of many roofs, each smaller than the one below
  _pagoda(C, x, z, yaw, n, w0) { const M = this.M, A = this.at(C, x, z, yaw, this.gy(x, z) - 0.4); A.box(w0 + 2.4, 1.2, w0 + 2.4, M.fireDark, 0, 0, 0, true); let y = 1.1, w = w0; for (let k = 0; k < n; k++) { const h = 3.3 - k * 0.25; A.box(w, h, w, k % 2 ? M.fireCream : M.fireHouse, 0, y, 0, k === 0); A.hip(w + 3, w + 3, 1.5, M.fireRoof, 0, y + h, 0, 1.0); y += h + 0.9; w *= 0.84; } A.hip(w + 2.4, w + 2.4, 2.6, M.fireRoof, 0, y - 0.9, 0, 1.0); A.cone(0.35, 3.2, M.gold, 0, y + 1, 0, 6);
    this.detail(C, x, z, () => { const B = this.at(C, x, z, yaw, A.y); let yy = 1.1, ww = w0; for (let k = 0; k < n; k++) { const h = 3.3 - k * 0.25; for (let q = 0; q < 4; q++) { const a = q * Math.PI / 2, f = ww / 2 + 0.05; B.box(ww * 0.4, 1.2, 0.12, M.win, Math.sin(a) * f, yy + 1, Math.cos(a) * f, false, 2, a); B.box(0.1, 1.2, 0.2, M.blackWood, Math.sin(a) * f, yy + 1, Math.cos(a) * f, false, 2, a); B.cyl(0.16, 0.16, 0.42, M.lanternR, Math.sin(a + 0.785) * (ww * 0.72 + 1.4), yy + h + 0.2, Math.cos(a + 0.785) * (ww * 0.72 + 1.4), 6); } yy += h + 0.9; ww *= 0.84; } }); }
  // the Fire Lord's palace / a fortress keep: black terraces, a long stair between fire bowls, a spreading hall and over
  // it a tower of five roofs crowned by a golden flame
  *_firePalace(C, x, z, big) {
    const M = this.M, k = big ? 1 : 0.55, A = this.at(C, x, z, big ? Math.PI : 0, this.gy(x, z) - 0.6), T = 5 * (big ? 1 : 0.8);
    for (let t = 0; t < 3; t++) { const w = (84 - t * 16) * k, d = (62 - t * 12) * k; A.box(w, T, d, M.fireWall, 0, t * T, 0, true, 3); A.box(w + 1, 0.6, d + 1, M.fireTrim, 0, (t + 1) * T - 0.3, 0); A.box(w + 1.6, 1.6, d + 1.6, M.fireDark, 0, t * T, 0);
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) { A.cyl(1.3 * k, 0.7 * k, 1 * k, M.iron, sx * (w / 2 - 1.6 * k), (t + 1) * T + 0.2, sz * (d / 2 - 1.6 * k), 8); A.cone(0.9 * k, 2.2 * k, M.flame, sx * (w / 2 - 1.6 * k), (t + 1) * T + 0.9 * k, sz * (d / 2 - 1.6 * k), 6); } yield; }
    const top = T * 3; for (let s = 0; s < 24; s++) A.box(13 * k, top * (1 - s / 24), 1.05, M.fireTrim, 0, 0, 18 * k + s * (big ? 1.0 : 0.62), true);
    const H = 7 * k + 1; A.box(40 * k, H, 24 * k, M.fireHouse, 0, top, -2 * k, true, 3); for (let q = 0; q < 10; q++) for (const s of [-1, 1]) A.cyl(0.6 * k, 0.65 * k, H, M.blackWood, (q / 9 - 0.5) * 44 * k, top, -2 * k + s * 14.4 * k, 9);
    A.hip(54 * k, 38 * k, 6 * k, M.fireRoof, 0, top + H, -2 * k, 3 * k); yield;
    let y = top + H + 3 * k, w = 20 * k; for (let t = 0; t < 5; t++) { const h = (6.4 - t * 0.5) * k; A.box(w, h + 1, w * 0.86, t % 2 ? M.fireCream : M.fireHouse, 0, y, -2 * k); A.box(w + 0.5, 0.5, w * 0.86 + 0.5, M.gold, 0, y + h * 0.72, -2 * k); A.hip(w + 9 * k, w * 0.86 + 9 * k, 3.4 * k, M.fireRoof, 0, y + h, -2 * k, 2.3 * k); for (const s of [-1, 1]) A.box(w * 0.5, h * 0.34, 0.25, M.win, 0, y + h * 0.3, -2 * k + s * (w * 0.43 + 0.1)); y += h + 1.7 * k; w *= 0.82; yield; }
    A.cone(1.7 * k, 9 * k, M.gold, 0, y, -2 * k, 6); for (const s of [-1, 1]) { const f = A.cone(1.0 * k, 5 * k, M.gold, s * 1.3 * k, y + 0.5, -2 * k, 5); f.rotation.z = -s * 0.35; }
    A.box(6 * k, 5.4 * k, 0.4, M.blackWood, 0, top, 10.1 * k); for (const s of [-1, 1]) { A.box(2.4 * k, 6.4 * k, 0.14, M.clothR, s * 10 * k, top + 0.6, 12.6 * k + 2.4 * k); const [tx, tz] = A.P(s * 52 * k, -12 * k); if (big) { this._pagoda(C, tx, tz, 0, 5, 7); const [ux, uz] = A.P(s * 50, 24); this._pagoda(C, ux, uz, 0, 3, 5.5); } yield; }
    if (big) for (const s of [-1, 1]) { const [sx, sz] = A.P(s * 11, 46); this.statue(C, sx, sz, A.yaw, M.fireTrim, 1.4); }
  }
  *_village(C) {
    const o = C.o, M = this.M, rr = mulberry32((o.x * 7 + o.z) | 0), snowy = o.z < -1300, sandy = o.key === 'oasis', n = 11 + ((rr() * 4) | 0);
    const S = snowy ? { kind: 'dome', trim: M.beam } : sandy ? { wall: M.earthHouse, roof: M.earthHouse, trim: M.woodD, base: M.earthTrim, door: M.clothR, kind: 'flat' } : { wall: M.cream, roof: M.thatch, trim: M.beam, base: M.earthDark, door: M.wood, kind: 'thatch', beams: true, chimney: true, over: 1.4 };
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + rr() * 0.25, r = o.r * (k % 2 ? 0.48 : 0.72) + rr() * 3, x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r, yaw = -a - Math.PI / 2;
      if (snowy && k % 3 === 1) this.house(C, x, z, yaw, 5.4, 5, 2.4, { kind: 'tent', trim: M.beam }); else this.house(C, x, z, yaw, 6.4 + rr() * 2, 5.6 + rr() * 1.4, 3, S, !snowy && k % 4 === 0);
      if (!snowy) { const gx = o.x + Math.cos(a) * (r + 8), gz = o.z + Math.sin(a) * (r + 8), y = this.gy(gx, gz); this.detail(C, gx, gz, () => { const B = this.at(C, gx, gz, yaw, y); for (const [fx, fz, fw, q] of [[0, 3, 8, 0], [0, -3, 8, 0], [4, 0, 6, 1], [-4, 0, 6, 1]]) for (const hy of [0.45, 0.95]) B.box(q ? 0.08 : fw, 0.1, q ? fw : 0.08, M.wood, fx, hy, fz); for (let p = 0; p < 6; p++) B.box(0.14, 1.2, 0.14, M.beam, (p % 3 - 1) * 4, 0, p < 3 ? 3 : -3); if (!sandy) for (let q = 0; q < 4; q++) { B.box(7, 0.16, 0.6, M.soil, 0, 0, -2.1 + q * 1.4); for (let p = 0; p < 7; p++) B.ball(0.24, q % 2 ? M.leaf : M.leafD, -3 + p, 0.3, -2.1 + q * 1.4); } }); }
      yield; }
    // the well under its little roof, and the square round it
    { const y = this.gy(o.x, o.z), A = this.at(C, o.x, o.z, 0.4, y); if (snowy) { for (let k = 0; k < 9; k++) { const a = k / 9 * 6.283; A.ball(0.35, M.earthDark, Math.cos(a) * 1.3, 0.1, Math.sin(a) * 1.3); } A.cone(0.75, 1.6, M.flame, 0, 0.1, 0, 7); C.cols.push(this.col.addCircle(o.x, o.z, 1.4, y - 1, y + 1, 'city')); for (let k = 0; k < 5; k++) { const a = k / 5 * 6.283 + 0.3; A.box(1.8, 0.45, 0.5, M.wood, Math.cos(a) * 3.4, 0, Math.sin(a) * 3.4, true, 2, -a + 1.57); } }
      else { A.cyl(1.2, 1.35, 1, M.earthTrim, 0, 0, 0, 12, true); A.cyl(0.95, 0.95, 0.05, M.pondB, 0, 0.8, 0, 12); for (const s of [-1, 1]) A.box(0.18, 2.8, 0.18, M.beam, s * 1.2, 0, 0); A.gable(3.6, 2.4, 1.1, sandy ? M.wood : M.thatch, 0, 2.7, 0); A.cyl(0.1, 0.1, 2.4, M.wood, 0, 2.3, 0, 6).rotation.z = Math.PI / 2; } }
    for (let k = 0; k < 3; k++) this.stall(C, o.x + 7 + k * 4.2, o.z - 6, 0.1, k + (o.x & 3));
    for (let k = 0; k < 14; k++) { const a = rr() * 6.28, r = o.r * (0.9 + rr() * 0.35); this.tree(C, o.x + Math.cos(a) * r, o.z + Math.sin(a) * r, snowy ? 'pine' : sandy ? 'palm' : 'round', 1 + rr() * 0.8); }
    for (let k = 0; k < 6; k++) { const a = k / 6 * 6.28 + 0.4; this.post(C, o.x + Math.cos(a) * o.r * 0.3, o.z + Math.sin(a) * o.r * 0.3, snowy ? 'ice' : 'wood'); }
    if (!snowy && !sandy) for (let k = 0; k < 3; k++) { const a = rr() * 6.28, x = o.x + Math.cos(a) * (o.r + 25), z = o.z + Math.sin(a) * (o.r + 25), y = this.gy(x, z); this.box(C, 22, 0.25, 14, M.field, x, y - 0.12, z, a, false); this.detail(C, x, z, () => { const B = this.at(C, x, z, a, y); for (let q = 0; q < 8; q++) B.box(20, 0.75, 0.35, M.wheat, 0, 0.05, -6 + q * 1.7); for (let q = 0; q < 2; q++) { B.cyl(1.1, 1.3, 1.3, M.wheat, 13, 0, -4 + q * 5, 9); B.cone(1.4, 1.2, M.wheat, 13, 1.3, -4 + q * 5, 9); } }); }
    C.spots = { plaza: V(o.x + 4, 0, o.z + 4), gate: [] };
  }
  // the Cloud Hermitage: Sage Elun's stone hut, a meditation stone in a ring of four little shrines (water, earth, fire,
  // air), prayer flags in the wind, steps down the ledge
  _hermitage(C) {
    const o = C.o, M = this.M, y0 = this.gy(o.x, o.z);
    this.house(C, o.x - 14, o.z - 12, 0.6, 7, 6, 3.2, { wall: M.earthWall, roof: M.redRoof, trim: M.beam, base: M.earthDark, door: M.wood, kind: 'hip', lift: 0.8, beams: true, chimney: true }, true);
    const sx = o.x + 6, sz = o.z + 4, sy = this.gy(sx, sz);
    this.cyl(C, 2.4, 2.7, 0.55, M.earthWall, sx, sy - 0.2, sz, 16);   // the meditation stone
    for (let k = 0; k < 4; k++) { const a = k / 4 * Math.PI * 2 + 0.4, x = sx + Math.cos(a) * 7, z = sz + Math.sin(a) * 7, y = this.gy(x, z);
      this.cyl(C, 0.7, 0.8, 1.1, M.earthWall, x, y - 0.2, z, 8);
      if (k === 0) this.cyl(C, 0.62, 0.62, 0.12, M.ice, x, y + 0.86, z, 12, false);
      else if (k === 1) this.box(C, 0.7, 0.7, 0.7, M.earthWall, x, y + 0.9, z, 0.5, false);
      else if (k === 2) this.cyl(C, 0.5, 0.3, 0.3, M.glow, x, y + 0.9, z, 10, false);
      else { this.box(C, 0.12, 3.2, 0.12, M.wood, x, y + 0.9, z, 0, false); this.box(C, 1.2, 0.08, 0.08, M.wood, x, y + 3.9, z, 0, false); } }
    // prayer flags strung between poles round the ledge
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2, x = o.x + Math.cos(a) * (o.r - 6), z = o.z + Math.sin(a) * (o.r - 6), y = this.gy(x, z);
      this.box(C, 0.18, 4.5, 0.18, M.wood, x, y - 0.2, z, 0);
      const a2 = (k + 1) / 6 * Math.PI * 2, x2 = o.x + Math.cos(a2) * (o.r - 6), z2 = o.z + Math.sin(a2) * (o.r - 6), L = Math.hypot(x2 - x, z2 - z);
      for (let f = 1; f < 8; f++) { const t = f / 8; this.box(C, 0.5, 0.6, 0.03, [M.cloth, M.redRoof, M.glow, M.ice][f % 4], x + (x2 - x) * t, y + 3.2 - Math.sin(t * Math.PI) * 0.8, z + (z2 - z) * t, -Math.atan2(z2 - z, x2 - x), false); }
      void L; }
    C.spots = { plaza: V(sx, 0, sz), gate: [] };
  }
  // a town is raised a little at a time (a few ms each frame), far off, long before anyone gets there: coming near a
  // great city never holds the game up
  *_make(C) {
    const key = C.key, o = C.o;
    if (key === 'ecap') yield* this._earthCity(C, true); else if (key === 'etown') yield* this._earthCity(C, false);
    else if (key === 'ncity') yield* this._waterCity(C);
    else if (key === 'fcap') yield* this._fireCity(C, 'cap'); else if (key === 'fport') yield* this._fireCity(C, 'port'); else if (key === 'ffort') yield* this._fireCity(C, 'fort');
    else if (o.kind === 'hermit') this._hermitage(C);
    else yield* this._village(C);
    yield;
    for (const q of C.chunks.values()) { yield* this._melt(q.parts); q.base = q.parts; q.parts = new THREE.Group(); C.g.add(q.base); yield; }
  }
  // many parts -> one mesh per material, a material at a time
  *_melt(grp) {
    const by = new Map(); for (const m of [...grp.children]) { const k = m.material.uuid + (m.castShadow ? 's' : ''); (by.get(k) || by.set(k, []).get(k)).push(m); }
    for (const all of by.values()) for (let i = 0; i < all.length; i += 130) { const list = all.slice(i, i + 130), t = new THREE.Group(); for (const m of list) { grp.remove(m); t.add(m); } mergeStatic(t); for (const m of [...t.children]) { t.remove(m); m.updateMatrix(); m.matrixAutoUpdate = false; grp.add(m); } yield; }
  }
  _build(key) {
    const C = this._new(key); C.o.key = key; this.built[key] = C; C.it = this._make(C);
  }
  _work(C, ms) {
    const t0 = performance.now();
    try { do { if (C.it.next().done) { C.it = null; C.ready = true; C.g.traverse((m) => { if (m.isMesh) { m.matrixAutoUpdate = false; m.updateMatrix(); } }); this.rooms.push(...C.rooms); this._people(C); return; } } while (performance.now() - t0 < ms); }
    catch (e) { console.warn('town ' + C.key, e); C.it = null; C.ready = true; C.spots ||= { plaza: V(C.o.x, 0, C.o.z), gate: [] }; }
  }
  // the near detail of the squares round the hero
  *_detail(C, q) { const t = new THREE.Group(); C.into = t; try { const n = 0; for (const f of q.todo) { C.into = t; f(); C.into = null; void n; yield; } } finally { C.into = null; } yield* this._melt(t); if (this.built[C.key] === C) { q.det = t; C.g.add(t); } }
  _details(C, p) {
    if (C.dj) { const t0 = performance.now(); try { do { if (C.dj.next().done) { C.dj = null; break; } } while (performance.now() - t0 < 1.6); } catch (e) { console.warn('town detail', e); C.dj = null; } return; }
    const on = LITE ? 105 : 150; let best = null, bd = 1e9;
    for (const q of C.chunks.values()) { const d = Math.max(Math.abs(p.x - q.x), Math.abs(p.z - q.z)); if (q.det) { if (d > on + 60) { C.g.remove(q.det); q.det.traverse((m) => m.geometry?.dispose()); q.det = null; } } else if (q.todo.length && d < on && d < bd) { bd = d; best = q; } }
    if (best) C.dj = this._detail(C, best);
  }
  _drop(key) {
    const C = this.built[key]; if (!C) return; delete this.built[key]; C.it = C.dj = null;
    this.scene.remove(C.g); C.g.traverse((m) => { if (m.isMesh) m.geometry.dispose(); }); for (const q of C.chunks.values()) q.parts.traverse((m) => m.geometry?.dispose());
    for (const s of C.cols) this.col.remove(s);
    this.rooms = this.rooms.filter((r) => !C.rooms.includes(r));
    const g = this.game; for (const n of C.people) { n.dead = true; n.char?.removeFrom?.(g.scene); n.char?.dispose?.(); delete g.npcById[n.id]; const i = g.npcs.indexOf(n); if (i >= 0) g.npcs.splice(i, 1); }
    C.people.length = 0;
  }
  // townsfolk and guards (fewer on phones)
  async _people(C) {
    if (C.o.kind === 'hermit') return;   // only the Sage lives here
    const g = this.game, o = C.o, kind = o.kind === 'village' ? 'village' : o.kind, att = { water: 'north', earth: 'earth', fire: 'fire', village: 'earth' }[kind] || 'earth';
    const n = LITE ? (o.r > 150 ? 4 : 2) : (o.r > 150 ? 9 : 4), rr = mulberry32((o.x + o.z) | 0);
    for (let k = 0; k < n; k++) {
      if (this.built[C.key] !== C) return;
      const fem = k % 2 === 1, head = (fem ? HEADS_F : HEADS_M)[(rr() * 8) | 0], role = k === 0 && C.spots.gate.length ? (att === 'fire' ? 'soldier' : att === 'earth' ? 'soldier' : 'warrior') : (att === 'earth' && k === 1 ? 'merchant' : 'citizen');
      try {
        const A0 = ATTIRE[att][role] || ATTIRE[att].citizen, c = await g.humans.make(head, head, { height: fem ? 1.62 : 1.74, cape: A0.cape, capeLen: A0.capeLen });
        if (this.built[C.key] !== C) { c.dispose?.(); return; }   // the town was let go meanwhile
        dress(c, att, ATTIRE[att][role] ? role : 'citizen'); await g.presend(c, g.player.pos); if (this.built[C.key] !== C) { c.removeFrom?.(g.scene); c.dispose?.(); return; } c.addTo(g.scene);
        const p = role === 'soldier' || role === 'warrior' ? C.spots.gate[0] : C.spots.plaza.clone().add(V((rr() - 0.5) * o.r * 0.5, 0, (rr() - 0.5) * o.r * 0.5));
        const lines = TOWN_TALK[kind] || TOWN_TALK.village;
        const npc = new NPC(g, c, { id: `${C.key}_${k}`, name: fem ? 'תושבת' : 'תושב', nameEn: fem ? 'Townswoman' : 'Townsman', x: p.x, z: p.z, yaw: rr() * 6, stay: role === 'soldier' || role === 'warrior', calm: true, voice: { g: fem ? 'f' : 'm', pitch: 1, rate: 1 }, greet: [lines[k % lines.length]], townsfolk: true });
        npc.cityRoam = role !== 'soldier' && role !== 'warrior' ? { c: C.spots.plaza, r: o.r * 0.6 } : null;
        g.npcs.push(npc); g.npcById[npc.id] = npc; C.people.push(npc);
      } catch (e) { console.warn('townsfolk', e); }
      await new Promise((r) => setTimeout(r, 60));
    }
  }
  update(dt) {
    const p = this.game.player?.pos; if (!p) return;
    this.t -= dt;
    if (this.t <= 0) { this.t = 1;
      for (const [key, o] of Object.entries(OUTER)) {
        if (!o.r || o.kind === 'zone' || o.kind === 'lake' || o.kind === 'secret' || o.kind === 'peak' || o.kind === 'volcano') continue;
        const d = Math.hypot(p.x - o.x, p.z - o.z);
        if (!this.built[key] && d < o.r + (o.r > 150 ? 900 : 600)) { this._build(key); break; }   // one town per second at most
        if (this.built[key] && d > o.r + 1300) this._drop(key);
      }
      // the townsfolk stroll between the streets
      for (const C of Object.values(this.built)) for (const n of C.people) if (n.cityRoam && n.mode === 'idle' && !n.talking && Math.random() < 0.35) { const a = Math.random() * 6.28, r = Math.random() * n.cityRoam.r; n.goTo(V(n.cityRoam.c.x + Math.cos(a) * r, 0, n.cityRoam.c.z + Math.sin(a) * r)); }
    }
    // towns under way: a few ms a frame; standing at the gate already (a scene that starts there): at once
    for (const C of Object.values(this.built)) { if (C.it) { const d = Math.hypot(p.x - C.o.x, p.z - C.o.z); this._work(C, d < C.o.r + 70 ? 1e9 : d < C.o.r + 260 ? 6 : 2.2); break; } if (Math.hypot(p.x - C.o.x, p.z - C.o.z) < C.o.r + 220) this._details(C, p); }
    // windows and lanterns light up as the dark comes down
    { const s = this.game.sky, k = s?.isNight ? 1 : 0; this.winK = this.winK < 0 ? k : this.winK + (k - this.winK) * Math.min(1, dt * 0.5); const M = this.M; M.win.emissiveIntensity = 0.2 + 1.5 * this.winK; M.lantern.emissiveIntensity = M.lanternR.emissiveIntensity = 0.4 + 1.6 * this.winK; M.lamp.emissiveIntensity = 0.45 + 1.1 * this.winK; }
    // inside a house: its roof lifts away
    for (const r of this.rooms) { const dx = p.x - r.x, dz = p.z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c; const inside = Math.abs(lx) < r.hx && Math.abs(lz) < r.hz; if (r.roof[0].visible === inside) for (const m of r.roof) m.visible = !inside; }
  }
}

