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
export class Cities {
  constructor(game) {
    this.game = game; this.T = game.terrain; this.col = game.collision; this.scene = game.scene; this.built = {}; this.t = 0;
    const tx = game.textures, S = tx.get('stone'), R = tx.get('roof'), P = tx.get('plaster'), W = tx.get('wood'), M0 = game.regions?.M || game.village.M;
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.M = {
      ...M0,
      earthWall: std({ map: S.map, normalMap: S.normal, color: 0xb6a68a, roughness: 0.92 }),
      earthHouse: std({ map: P.map, normalMap: P.normal, color: 0xd9c9a4, roughness: 0.95 }),
      greenRoof: M0.greenRoof || std({ map: R.map, normalMap: R.normal, color: 0x6a9a50, roughness: 0.7 }),
      fireWall: M0.basalt || std({ map: S.map, normalMap: S.normal, color: 0x4a4240, roughness: 0.88 }),
      fireHouse: std({ map: P.map, normalMap: P.normal, color: 0x8a5a48, roughness: 0.92 }),
      redRoof: M0.redRoof || std({ map: R.map, normalMap: R.normal, color: 0xc0423a, roughness: 0.65 }),
      gold: M0.gold || std({ color: 0xd8a640, metalness: 0.85, roughness: 0.32 }),
      ice: M0.iceBlock || std({ color: 0xe2f2ff, roughness: 0.3 }),
      snowHouse: M0.snow || std({ color: 0xf2f6fc, roughness: 0.62 }),
      crystal: M0.crystal || std({ color: 0xbfe8ff, roughness: 0.05, emissive: 0x2a6a9a, emissiveIntensity: 0.45 }),
      wood: std({ map: W.map, normalMap: W.normal, color: 0x8a6a4a, roughness: 0.9 }),
      floor: std({ map: W.map, normalMap: W.normal, color: 0x6a5038, roughness: 0.9 }),
      thatch: std({ map: R.map, normalMap: R.normal, color: 0xb89a5a, roughness: 1 }),
      cloth: std({ color: 0xc8a050, roughness: 0.95, side: THREE.DoubleSide }),
      clothB: std({ color: 0x3f6aa4, roughness: 0.95, side: THREE.DoubleSide }),
      clothR: std({ color: 0x9a2418, roughness: 0.95, side: THREE.DoubleSide }),
      field: std({ color: 0x8a9a3a, roughness: 1 }),
      glow: std({ color: 0x331a10, emissive: 0xffa040, emissiveIntensity: 1.2 }),
    };
    this.rooms = [];   // houses you can walk into: {x, z, hx, hz, yaw, roof}
  }
  gy(x, z) { return this.T.heightAt(x, z); }
  // ---- building blocks (y = bottom); every solid piece is remembered so the town can be taken down again ----
  _mesh(C, geo, mat, x, y, z, ry = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; C.g.add(m); return m; }
  box(C, w, h, d, mat, x, y, z, ry = 0, solid = true, tile = 2) { const m = this._mesh(C, boxGeo(w, h, d, tile), mat, x, y + h / 2, z, ry); if (solid) C.cols.push(this.col.addBox(x, z, w / 2, d / 2, ry, y - 1, y + h, 'city')); return m; }
  cyl(C, rt, rb, h, mat, x, y, z, seg = 10, solid = true) { const m = this._mesh(C, cylGeo(rt, rb, h, seg, 2), mat, x, y + h / 2, z); if (solid) C.cols.push(this.col.addCircle(x, z, Math.max(rt, rb), y - 1, y + h, 'city')); return m; }
  cone(C, r, h, mat, x, y, z, seg = 4, ry = Math.PI / 4) { return this._mesh(C, new THREE.ConeGeometry(r, h, seg), mat, x, y + h / 2, z, ry); }
  dome(C, r, mat, x, y, z) { return this._mesh(C, new THREE.SphereGeometry(r, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), mat, x, y, z); }
  // a gable roof (a prism) over w x d, ridge along the long side
  gable(C, w, d, h, mat, x, y, z, ry) {
    const g = new THREE.CylinderGeometry(1, 1, 1, 3, 1); g.rotateZ(Math.PI / 2); g.rotateY(Math.PI / 2); g.scale(w * 0.62, h, d + 0.6);   // a triangular prism, apex up
    g.translate(0, h * 0.5, 0);
    return this._mesh(C, g, mat, x, y, z, ry);
  }
  // a house: solid, or (enterable) four walls with a doorway, a floor and a few things inside; the roof lifts away
  // while the player is inside
  house(C, x, z, yaw, w, d, h, wall, roof, style, enter = false) {
    const y = this.gy(x, z) - 0.3, c = Math.cos(yaw), s = Math.sin(yaw), at = (lx, lz) => [x + lx * c + lz * s, z - lx * s + lz * c];
    if (!enter) this.box(C, w, h, d, wall, x, y, z, yaw);
    else {
      const t = 0.35, door = 1.8;
      for (const [lx, lz, ww, dd] of [[0, -d / 2, w, t], [-w / 2, 0, t, d], [w / 2, 0, t, d], [-(w + door) / 4 - 0.05, d / 2, (w - door) / 2, t], [(w + door) / 4 + 0.05, d / 2, (w - door) / 2, t]]) { const [px, pz] = at(lx, lz); this.box(C, ww, h, dd, wall, px, y, pz, yaw); }
      { const [px, pz] = at(0, d / 2); this.box(C, door + 0.2, h - 2.6, t, wall, px, y + 2.6, pz, yaw, false); }   // over the door
      this.box(C, w - 0.4, 0.3, d - 0.4, this.M.floor, x, y, z, yaw, false);
      // inside: a table, a bed, a hearth glowing, shelves
      { const [px, pz] = at(-w * 0.2, -d * 0.15); this.box(C, 1.6, 0.85, 0.9, this.M.wood, px, y + 0.3, pz, yaw); }
      { const [px, pz] = at(w * 0.28, -d * 0.3); this.box(C, 1.1, 0.55, 2.1, this.M.cloth, px, y + 0.3, pz, yaw); }
      { const [px, pz] = at(-w * 0.38, -d * 0.4); this.box(C, 0.9, 0.5, 0.9, this.M.glow, px, y + 0.3, pz, yaw, false); }
      { const [px, pz] = at(0, -d / 2 + 0.45); this.box(C, w * 0.5, 1.8, 0.4, this.M.wood, px, y + 0.3, pz, yaw); }
    }
    const top = y + h; let r;
    if (style === 'dome') r = this.dome(C, Math.min(w, d) * 0.62, roof, x, top - 0.6, z);
    else if (style === 'pagoda') { const a = this._mesh(C, new THREE.ConeGeometry(Math.max(w, d) * 0.82, h * 0.55, 4), roof, x, top + h * 0.27, z, Math.PI / 4 + yaw), b = this._mesh(C, new THREE.ConeGeometry(Math.max(w, d) * 0.45, h * 0.4, 4), roof, x, top + h * 0.62, z, Math.PI / 4 + yaw); r = [a, b]; }
    else if (style === 'flat') r = this.box(C, w + 0.5, 0.4, d + 0.5, roof, x, top, z, yaw, false);
    else r = this.gable(C, w + 0.6, d, h * 0.5, roof, x, top, z, yaw);
    if (enter) { r = [r].flat(); C.rooms.push({ x, z, hx: w / 2 - 0.2, hz: d / 2 - 0.2, yaw, roof: r }); C.keep.push(...r); }
    return r;
  }
  // a ring of wall with towers and gatehouses (gates at the given angles)
  wall(C, cx, cz, R, h, thick, mat, gates, towerMat, sides = 48) {
    const seg = (Math.PI * 2 * R) / sides;
    for (let i = 0; i < sides; i++) {
      const a = (i + 0.5) / sides * Math.PI * 2;
      if (gates.some((g) => Math.abs(Math.atan2(Math.sin(a - g), Math.cos(a - g))) < (5 / R) + 0.5 / sides * Math.PI * 2 * 0.6)) continue;
      const x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, y = this.gy(x, z) - 1;
      this.box(C, seg + 0.4, h + 1, thick, mat, x, y, z, -a + Math.PI / 2, true, 3);
      if (i % 4 === 0) { this.cyl(C, thick * 0.95, thick * 1.1, h + 4, towerMat, x, y, z, 10); this.cone(C, thick * 1.3, 3.5, towerMat === this.M.ice ? this.M.crystal : this.M.redRoof === towerMat ? this.M.redRoof : towerMat, x, y + h + 4, z, 10); }
    }
    for (const g of gates) for (const sd of [-1, 1]) { const a = g + sd * (6.5 / R), x = cx + Math.cos(a) * R, z = cz + Math.sin(a) * R, y = this.gy(x, z) - 1; this.cyl(C, thick * 1.1, thick * 1.25, h + 6, towerMat, x, y, z, 10); }
    for (const g of gates) { const x = cx + Math.cos(g) * R, z = cz + Math.sin(g) * R, y = this.gy(x, z) - 1; this.box(C, 13, 2.2, thick + 0.4, mat, x, y + h + 1.6, z, -g + Math.PI / 2, false); }
  }
  // the gate angles: where the roads reach the town
  gatesOf(o) {
    const out = [];
    for (const R of ROADS) for (const p of [R[0], R[R.length - 1]]) { const d = Math.hypot(p[0] - o.x, p[1] - o.z); if (d < o.r * 1.6) { const q = p === R[0] ? R[1] : R[R.length - 2]; const a = Math.atan2(q[1] - o.z, q[0] - o.x); if (!out.some((b) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b))) < 0.5)) out.push(a); } }
    if (!out.length) out.push(Math.PI / 2);
    return out;
  }
  _new(key) { const g = new THREE.Group(); this.scene.add(g); return { key, g, cols: [], rooms: [], keep: [], people: [], o: OUTER[key] }; }
  // ================= the cities =================
  _earthCity(C, big) {
    const o = C.o, M = this.M, rr = mulberry32(o.x | 0), R = o.r * 0.92, gates = this.gatesOf(o);
    this.wall(C, o.x, o.z, R, big ? 13 : 8, big ? 4 : 2.6, M.earthWall, gates, M.earthWall, big ? 72 : 36);
    // the upper city: an inner wall and the palace
    const pr = big ? R * 0.28 : R * 0.22;
    if (big) this.wall(C, o.x, o.z, pr, 9, 2.6, M.earthWall, [gates[0]], M.earthWall, 28);
    const py = this.gy(o.x, o.z) - 0.5;
    for (let k = 0; k < (big ? 3 : 2); k++) { const s = (big ? 46 : 22) * (1 - k * 0.28); this.box(C, s, big ? 7 : 5, s * 0.75, M.earthWall, o.x, py + k * (big ? 7 : 5), o.z, 0); this.gable(C, s + 2, s * 0.75 + 1, 4, M.greenRoof, o.x, py + (k + 1) * (big ? 7 : 5), o.z, 0); }
    // avenues from each gate to the palace; houses fill the blocks between
    const onAvenue = (x, z) => gates.some((g) => { const dx = x - o.x, dz = z - o.z, along = dx * Math.cos(g) + dz * Math.sin(g), across = Math.abs(-dx * Math.sin(g) + dz * Math.cos(g)); return along > 0 && across < (big ? 9 : 6); });
    const step = big ? 15 : 13; let n = 0;
    for (let gx = -R; gx <= R; gx += step) for (let gz = -R; gz <= R; gz += step) {
      const x = o.x + gx + (rr() - 0.5) * 3, z = o.z + gz + (rr() - 0.5) * 3, d = Math.hypot(x - o.x, z - o.z);
      if (d > R - 9 || d < pr + 10 || onAvenue(x, z)) continue;
      if (big && Math.hypot(x - (o.x + R * 0.55), z - o.z) < 34) continue;   // the market square
      if (rr() < 0.12) continue;
      const w = 7 + rr() * 4, dd = 6 + rr() * 3, h = 4 + rr() * (d < R * 0.5 ? 4 : 2), yaw = Math.round(rr() * 2) * Math.PI / 2;
      this.house(C, x, z, yaw, w, dd, h, M.earthHouse, M.greenRoof, 'gable', n++ % 7 === 0);
    }
    // the market: stalls with awnings
    if (big) for (let k = 0; k < 14; k++) { const a = k / 14 * Math.PI * 2, x = o.x + R * 0.55 + Math.cos(a) * 22, z = o.z + Math.sin(a) * 22, y = this.gy(x, z); this.box(C, 3, 1, 1.6, M.wood, x, y, z, -a); this.box(C, 3.6, 0.1, 2.6, k % 2 ? M.cloth : M.clothB, x, y + 2.4, z, -a, false); for (const sd of [-1, 1]) this.cyl(C, 0.07, 0.07, 2.4, M.wood, x + Math.cos(-a) * 1.6 * sd, y, z - Math.sin(-a) * 1.6 * sd, 5, false); }
    C.spots = { plaza: V(o.x + R * 0.55, 0, o.z), gate: gates.map((g) => V(o.x + Math.cos(g) * (R - 6), 0, o.z + Math.sin(g) * (R - 6))) };
  }
  _waterCity(C) {
    const o = C.o, M = this.M, rr = mulberry32(911), R = o.r * 0.9, gates = this.gatesOf(o);
    this.wall(C, o.x, o.z, R, 10, 3.4, M.ice, gates, M.ice, 64);
    // the palace of ice on the harbour side (north), crystal spires
    const px = o.x, pz = o.z - R * 0.62, py = this.gy(px, pz) - 0.5;
    this.box(C, 44, 10, 30, M.ice, px, py, pz, 0); this.box(C, 30, 8, 20, M.ice, px, py + 10, pz, 0); this.box(C, 16, 6, 12, M.ice, px, py + 18, pz, 0);
    for (const [dx, dz, h] of [[-20, -13, 30], [20, -13, 30], [-20, 13, 24], [20, 13, 24], [0, 0, 38]]) { this.cyl(C, 2.2, 2.6, h, M.ice, px + dx, py, pz + dz, 10); this.cone(C, 2.8, 9, M.crystal, px + dx, py + h, pz + dz, 8); }
    // houses: domes and long halls between the canals (the canals are cut into the ground; see height.js)
    const canal = (x, z) => { const dx = x - o.x, dz = z - o.z, d = Math.hypot(dx, dz); return (dz < 0 && Math.abs(dx) < 10) || Math.abs(dz) < 10 || Math.abs(d - R * 0.55) < 10; };
    let n = 0;
    for (let gx = -R; gx <= R; gx += 13) for (let gz = -R; gz <= R; gz += 13) {
      const x = o.x + gx + (rr() - 0.5) * 3, z = o.z + gz + (rr() - 0.5) * 3, d = Math.hypot(x - o.x, z - o.z);
      if (d > R - 8 || canal(x, z) || Math.hypot(x - px, z - pz) < 34 || rr() < 0.15) continue;
      // open ground: the training plaza by the great canal, the square before the palace, the western quay and the harbour
      if ([[30, 28, 18], [24, -138, 12], [-60, -215, 16], [55, -212, 22]].some(([ax, az, ar]) => Math.hypot(x - o.x - ax, z - o.z - az) < ar)) continue;
      if (rr() < 0.55) this.house(C, x, z, 0, 6.5, 6.5, 2.4, M.snowHouse, M.snowHouse, 'dome', n++ % 6 === 0);
      else this.house(C, x, z, Math.round(rr()) * Math.PI / 2, 10, 6, 3.2, M.ice, M.snowHouse, 'flat', n++ % 6 === 0);
    }
    // ice bridges over the canals (walkable)
    for (const [bx, bz, yaw] of [[o.x + R * 0.3, o.z, 0], [o.x - R * 0.3, o.z, 0], [o.x, o.z - R * 0.3, Math.PI / 2], [o.x + R * 0.75, o.z, 0], [o.x - R * 0.75, o.z, 0]]) {
      const y = Math.max(this.gy(bx + 14, bz), this.gy(bx - 14, bz), this.gy(bx, bz + 14), this.gy(bx, bz - 14), 1.2);
      this.box(C, 5, 0.8, 26, M.ice, bx, y - 0.6, bz, yaw);
    }
    for (const [a, rad] of [[0.4, R * 0.55], [2.2, R * 0.55], [4.0, R * 0.55], [5.4, R * 0.55]]) { const bx = o.x + Math.cos(a) * rad, bz = o.z + Math.sin(a) * rad; this.box(C, 26, 0.8, 5, M.ice, bx, Math.max(1.2, this.gy(bx, bz) + 2) - 0.6, bz, -a + Math.PI / 2); }
    C.spots = { plaza: V(o.x + 20, 0, o.z + 20), gate: gates.map((g) => V(o.x + Math.cos(g) * (R - 6), 0, o.z + Math.sin(g) * (R - 6))) };
  }
  _fireCity(C, kind) {
    const o = C.o, M = this.M, rr = mulberry32(o.z | 0), R = o.r * 0.9, gates = this.gatesOf(o);
    if (kind !== 'port') this.wall(C, o.x, o.z, R, kind === 'fort' ? 14 : 11, 3.6, M.fireWall, gates, M.fireWall, kind === 'fort' ? 28 : 56);
    // the palace / the keep: high terraces, red tiered roofs, gold
    const px = o.x + (kind === 'cap' ? R * 0.2 : 0), pz = o.z + (kind === 'cap' ? R * 0.45 : 0), py = this.gy(px, pz) - 0.5;
    if (kind !== 'port') {
      const big = kind === 'cap';
      for (let k = 0; k < (big ? 4 : 2); k++) { const s = (big ? 64 : 30) * (1 - k * 0.22); this.box(C, s, big ? 6 : 8, s * 0.7, M.fireWall, px, py + k * (big ? 6 : 8), pz, 0); }
      const ty = py + (big ? 24 : 16);
      for (let k = 0; k < 3; k++) { const s = (big ? 30 : 16) * (1 - k * 0.25); this.box(C, s * 0.8, 5, s * 0.6, M.fireHouse, px, ty + k * 7, pz, 0); this.cone(C, s * 0.75, 3.5, M.redRoof, px, ty + k * 7 + 5, pz, 4); }
      this.cone(C, 1.2, 6, M.gold, px, ty + 21, pz, 6);
      // the great stair up the terraces
      for (let k = 0; k < (big ? 12 : 8); k++) this.box(C, 12, 0.5 + k * 2, 2, M.fireWall, px, py, pz + (big ? 64 * 0.35 : 30 * 0.35) + 2 + (big ? 11 : 7) * 2 - k * 2, 0);
    }
    let n = 0; const step = 14;
    for (let gx = -R; gx <= R; gx += step) for (let gz = -R; gz <= R; gz += step) {
      const x = o.x + gx + (rr() - 0.5) * 3, z = o.z + gz + (rr() - 0.5) * 3, d = Math.hypot(x - o.x, z - o.z);
      if (d > R - 8 || Math.hypot(x - px, z - pz) < (kind === 'cap' ? 52 : 26) || rr() < 0.18) continue;
      if (gates.some((g) => { const dx = x - o.x, dz = z - o.z; return dx * Math.cos(g) + dz * Math.sin(g) > 0 && Math.abs(-dx * Math.sin(g) + dz * Math.cos(g)) < 8; })) continue;
      if (this.gy(x, z) < 1.5) continue;
      this.house(C, x, z, Math.round(rr() * 2) * Math.PI / 2, 7 + rr() * 3, 6 + rr() * 2, 4 + rr() * 2, M.fireHouse, M.redRoof, 'pagoda', n++ % 7 === 0);
    }
    // braziers along the avenues
    for (const g of gates) for (let k = 1; k < 6; k++) for (const sd of [-1, 1]) { const x = o.x + Math.cos(g) * R * k / 6 - Math.sin(g) * 7 * sd, z = o.z + Math.sin(g) * R * k / 6 + Math.cos(g) * 7 * sd, y = this.gy(x, z); this.cyl(C, 0.15, 0.25, 1.3, M.fireWall, x, y, z, 6); this._mesh(C, new THREE.CylinderGeometry(0.55, 0.3, 0.5, 8), M.glow, x, y + 1.5, z); }
    C.spots = { plaza: V(o.x, 0, o.z), gate: gates.map((g) => V(o.x + Math.cos(g) * (R - 6), 0, o.z + Math.sin(g) * (R - 6))) };
  }
  _village(C) {
    const o = C.o, M = this.M, rr = mulberry32((o.x * 7 + o.z) | 0), snowy = o.z < -1300, sandy = o.kind === 'village' && o.key === 'oasis';
    const n = 6 + ((rr() * 4) | 0);
    for (let k = 0; k < n; k++) { const a = k / n * Math.PI * 2 + rr() * 0.3, r = o.r * (0.45 + rr() * 0.35), x = o.x + Math.cos(a) * r, z = o.z + Math.sin(a) * r;
      if (snowy) this.house(C, x, z, -a - Math.PI / 2, 6, 6, 2.4, M.snowHouse, M.snowHouse, 'dome', k % 3 === 0);
      else this.house(C, x, z, -a - Math.PI / 2, 6 + rr() * 2, 5 + rr() * 2, 3, M.earthHouse, sandy ? M.earthHouse : M.thatch, sandy ? 'flat' : 'gable', k % 3 === 0); }
    const y = this.gy(o.x, o.z); this.cyl(C, 1.2, 1.3, 1, M.earthWall, o.x, y, o.z, 12); this.box(C, 0.2, 2.2, 0.2, M.wood, o.x - 1, y, o.z, 0, false); this.box(C, 0.2, 2.2, 0.2, M.wood, o.x + 1, y, o.z, 0, false); this.box(C, 2.6, 0.2, 0.3, M.wood, o.x, y + 2.2, o.z, 0, false);
    if (!snowy && !sandy) for (let k = 0; k < 3; k++) { const a = rr() * 6.28, x = o.x + Math.cos(a) * (o.r + 25), z = o.z + Math.sin(a) * (o.r + 25); this.box(C, 22, 0.25, 14, M.field, x, this.gy(x, z) - 0.15, z, a, false); }
    C.spots = { plaza: V(o.x + 4, 0, o.z + 4), gate: [] };
  }
  // the Cloud Hermitage: Sage Elun's stone hut, a meditation stone in a ring of four little shrines (water, earth, fire,
  // air), prayer flags in the wind, steps down the ledge
  _hermitage(C) {
    const o = C.o, M = this.M, y0 = this.gy(o.x, o.z);
    this.house(C, o.x - 14, o.z - 12, 0.6, 7, 6, 3.2, M.earthWall, M.redRoof, 'pagoda', true);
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
  _build(key) {
    const C = this._new(key), o = C.o; o.key = key;
    if (key === 'ecap') this._earthCity(C, true); else if (key === 'etown') this._earthCity(C, false);
    else if (key === 'ncity') this._waterCity(C);
    else if (key === 'fcap') this._fireCity(C, 'cap'); else if (key === 'fport') this._fireCity(C, 'port'); else if (key === 'ffort') this._fireCity(C, 'fort');
    else if (o.kind === 'hermit') this._hermitage(C);
    else this._village(C);
    // merge everything that does not need to move (the roofs of the rooms stay separate)
    const keep = new Set(C.keep); const moving = C.g.children.filter((m) => keep.has(m)); for (const m of moving) C.g.remove(m);
    mergeStatic(C.g); for (const m of moving) C.g.add(m);
    C.g.traverse((m) => { if (m.isMesh) { m.matrixAutoUpdate = false; m.updateMatrix(); } });
    this.rooms.push(...C.rooms);
    this.built[key] = C;
    this._people(C);
  }
  _drop(key) {
    const C = this.built[key]; if (!C) return; delete this.built[key];
    this.scene.remove(C.g); C.g.traverse((m) => { if (m.isMesh) m.geometry.dispose(); });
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
        dress(c, att, ATTIRE[att][role] ? role : 'citizen'); c.addTo(g.scene);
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
        if (!this.built[key] && d < o.r + 700) { this._build(key); break; }   // one town per second at most
        if (this.built[key] && d > o.r + 1300) this._drop(key);
      }
      // the townsfolk stroll between the streets
      for (const C of Object.values(this.built)) for (const n of C.people) if (n.cityRoam && n.mode === 'idle' && !n.talking && Math.random() < 0.35) { const a = Math.random() * 6.28, r = Math.random() * n.cityRoam.r; n.goTo(V(n.cityRoam.c.x + Math.cos(a) * r, 0, n.cityRoam.c.z + Math.sin(a) * r)); }
    }
    // inside a house: its roof lifts away
    for (const r of this.rooms) { const dx = p.x - r.x, dz = p.z - r.z, c = Math.cos(r.yaw), s = Math.sin(r.yaw), lx = dx * c - dz * s, lz = dx * s + dz * c; const inside = Math.abs(lx) < r.hx && Math.abs(lz) < r.hz; if (r.roof[0].visible === inside) for (const m of r.roof) m.visible = !inside; }
  }
}
