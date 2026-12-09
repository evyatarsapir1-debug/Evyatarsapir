// The world of the campaign: FOB Gideon (the unit's forward base, every building enterable), the desert, the ridge
// and the village of Kafr Sahil where the missions take place.
import * as THREE from 'three';
import { Builder } from './builder.js';
import * as P from './props.js';
import { buildTerrain, heightAt, PLACES } from './terrain.js';
import { TEX } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s = (s ^ (s >>> 16)) >>> 0)) / 4294967296); }

export class World {
  constructor(game) {
    this.game = game; this.scene = game.scene; this.physics = game.physics;
    this.lights = []; this.covers = []; this.dynamic = [];
    this.spots = {};       // named positions for missions
  }
  build(quality) {
    const S = this.scene;
    buildTerrain(S, quality);
    const B = this.B = new Builder(S, this.physics);
    this.buildBase(B);
    this.buildVillage(B);
    this.buildDesert(B, quality);
    B.finish();
    this.scatter(quality);
  }
  // --------------------------------------------------------------------------------------- FOB Gideon
  buildBase(B) {
    const X0 = -85, X1 = 85, Z0 = -75, Z1 = 75;
    // perimeter (north gate in the middle, south service gate)
    P.hescoLine(B, X0, Z0, X1, Z0, 2.2, [[78, 92]]);
    P.hescoLine(B, X1, Z0, X1, Z1);
    P.hescoLine(B, X1, Z1, X0, Z1, 2.2, [[100, 108]]);
    P.hescoLine(B, X0, Z1, X0, Z0);
    // corner towers (front faces outward)
    P.guardTower(B, -79, -69, 0); P.guardTower(B, 79, -69, 0); P.guardTower(B, 79, 69, Math.PI); P.guardTower(B, -79, 69, Math.PI);
    P.guardTower(B, 14, -69, 0);
    // gate: booth, barrier arm, sandbags, the sign
    B.box('plasterW', -10.5, 1.3, -70, 2.4, 2.6, 2.4, 0, { uv: 2 });
    B.box('dark', -10.5, 1.5, -71.21, 1.0, 0.8, 0.02, 0, { collide: false });
    B.box('concreteDark', -10.5, 2.65, -70, 2.8, 0.12, 2.8, 0, { collide: false });
    B.box('stripe', 0, 1.0, -73, 12, 0.12, 0.12, 0, { collide: false, uv: 1 });
    P.sandbagWall(B, -9, -78, -4, -80, 3); P.sandbagWall(B, 4, -80, 9, -78, 3);
    const sign = new THREE.PlaneGeometry(4.2, 1.05); B.geo('sign', sign, -14, 3.2, -75.6, Math.PI);
    B.geo('sign', sign, -14, 3.2, -75.6 + 0.02, 0);
    B.box('metalDark', -16, 1.6, -75.6, 0.1, 3.2, 0.1, 0, { collide: false }); B.box('metalDark', -12, 1.6, -75.6, 0.1, 3.2, 0.1, 0, { collide: false });
    // concrete barriers zig-zag outside the gate
    for (const [x, z] of [[-6, -86], [6, -94], [-6, -102]]) for (let i = 0; i < 3; i++) P.tWall(B, x + (i - 1) * 1.22, z, 0, 1.2);
    for (const [x, z] of [[-6, -86], [6, -94], [-6, -102]]) this.physics.add(x, 0.6, z, 1.83, 0.6, 0.45, 0, { mat: 'concrete' });

    // TOC (tactical operations centre): prefab building inside T-walls, real interior
    this.buildTOC(B, -32, -18);
    // barracks tents
    for (let i = 0; i < 4; i++) P.tent(B, 30 + i * 9.5, 30, Math.PI / 2, 10, 5.4);
    // mess hall / briefing tent (bigger)
    P.tent(B, -45, 40, 0, 16, 7);
    // motor pool: containers, MRAPs under camo nets
    P.container(B, -72, 15, Math.PI / 2, 'containerG'); P.container(B, -72, 22, Math.PI / 2, 'container'); P.container(B, -72, 22, Math.PI / 2, 'containerR', 2.6);
    P.container(B, -72, 29, Math.PI / 2, 'containerB'); P.container(B, -72, 50, Math.PI / 2, 'container'); P.container(B, -64, 62, 0, 'containerG'); P.container(B, -56, 62, 0, 'containerR');
    P.mrap(B, 22, -48, Math.PI / 2, 'tan'); P.mrap(B, 30, -48, Math.PI / 2, 'tan'); P.mrap(B, 38, -48, Math.PI / 2, 'olive');
    P.camoNet(B, 30, -48, 26, 9, 4.6, 0);
    P.mrap(B, -48, 8, 0.1, 'tan'); P.pickup(B, -56, -4, 1.2, 'olive');
    this.spots.convoy = [{ x: 22, z: -48 }, { x: 30, z: -48 }, { x: 38, z: -48 }];
    // fuel + generators + water
    P.generator(B, -60, -40, 0); P.generator(B, 60, 10, Math.PI / 2); P.waterTank(B, 70, 50); P.waterTank(B, 70, 56);
    for (let i = 0; i < 9; i++) P.barrel(B, -66 + (i % 3) * 0.66, -52 + Math.floor(i / 3) * 0.66, i % 4 ? 'olive' : 'containerB');
    P.barrel(B, -63, -48, 'olive', 0, true);
    for (let i = 0; i < 5; i++) P.crate(B, 10 + i * 1.4, 12, 1, 0);
    P.crate(B, 11, 12, 0.8, 0.2, 0.8); P.crate(B, 14, 13.4, 1, 1.3);
    P.ammoBoxes(B, 17, 15, 0.3); P.pallet(B, 20, 12, 0.1);
    P.portaJohn(B, 64, 64, 0); P.portaJohn(B, 62.6, 64, 0); P.portaJohn(B, 61.2, 64, 0);
    P.antenna(B, -40, -32, 22); P.antenna(B, -24, -32, 14);
    for (const [x, z, y] of [[-55, -60, 0], [55, -60, 0], [-55, 60, Math.PI], [55, 60, Math.PI], [0, 0, 0.6]]) P.floodlight(B, x, z, y, this.lights);
    // flag
    B.geo('metal', new THREE.CylinderGeometry(0.05, 0.07, 9, 8), 0, 4.5, 0); this.physics.add(0, 4.5, 0, 0.1, 4.5, 0.1, 0, { mat: 'metal' });
    const fg = new THREE.PlaneGeometry(1.8, 1.3, 10, 4); this.flag = new THREE.Mesh(fg, B.mat('flagIL')); this.flag.position.set(0.92, 8.2, 0); this.flag.castShadow = true; this.scene.add(this.flag);
    // helipad + helicopter
    B.geo('helipad', new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), 52, 0.04, -24);
    this.heli = P.helicopter(); this.heli.position.set(52, 0.02, -24); this.heli.rotation.y = -0.6; this.scene.add(this.heli);
    this.physics.add(52, 1.9, -24, 1.5, 1.9, 4, -0.6, { mat: 'metal', walk: false, tag: 'heli' });
    this.physics.add(52 - Math.sin(-0.6) * 9.5, 2.5, -24 - Math.cos(-0.6) * 9.5, 0.5, 0.6, 3.8, -0.6, { mat: 'metal', walk: false });
    // sandbag fighting positions & bunkers on the perimeter
    for (const [x, z, a] of [[-40, -69, 0], [40, -69, 0], [79, 0, Math.PI / 2], [-79, 0, -Math.PI / 2]]) {
      const c = Math.cos(a), s = Math.sin(a); P.sandbagWall(B, x - 2 * c, z + 2 * s, x + 2 * c, z - 2 * s, 4);
    }
    // gym corner: pull-up bar, tyres
    B.box('metalDark', 64, 1.25, 30, 0.08, 2.5, 0.08, 0); B.box('metalDark', 66, 1.25, 30, 0.08, 2.5, 0.08, 0); B.box('metal', 65, 2.45, 30, 2, 0.05, 0.05, 0, { collide: false });
    for (let i = 0; i < 3; i++) B.geo('tire', new THREE.TorusGeometry(0.55, 0.2, 10, 20), 68 + i * 1.6, 0.2, 34, 0, Math.PI / 2);
    this.spots.spawnBase = { x: -20, z: -8, yaw: Math.PI * 0.75 };
    this.spots.briefing = { x: -45, z: 40 };
  }
  buildTOC(B, x, z) {
    const W = 18, D = 11, H = 3.4;
    const x0 = x - W / 2, x1 = x + W / 2, z0 = z - D / 2, z1 = z + D / 2;
    // floor slab + walls with a door (east) and windows
    B.box('concreteDark', x, 0.1, z, W + 0.4, 0.2, D + 0.4, 0, { uv: 3 });
    const win = (at) => ({ at, w: 1.2, h: 0.9, sill: 1.1, frame: 'metalDark' });
    B.wall('tan', x0, z0, x1, z0, 0.2, H, 0.2, [win(3), win(8), win(13)]);
    B.wall('tan', x0, z1, x1, z1, 0.2, H, 0.2, [win(4), win(14)]);
    B.wall('tan', x0, z0, x0, z1, 0.2, H, 0.2, []);
    B.wall('tan', x1, z0, x1, z1, 0.2, H, 0.2, [{ at: 5.5, w: 1.3, h: 2.2 }]);
    // glass in the windows
    for (const wx of [3, 8, 13]) B.box('glass', x0 + wx, 1.75, z0, 1.2, 0.9, 0.03, 0, { collide: false });
    for (const wx of [4, 14]) B.box('glass', x0 + wx, 1.75, z1, 1.2, 0.9, 0.03, 0, { collide: false });
    // roof
    B.box('concreteDark', x, H + 0.32, z, W + 0.6, 0.25, D + 0.6, 0, { uv: 3 });
    B.box('white', x, H + 0.14, z, W - 0.4, 0.06, D - 0.4, 0, { collide: false });   // ceiling panels
    for (const k of [-5, 0, 5]) B.box('lamp', x + k, H + 0.1, z, 1.2, 0.03, 0.3, 0, { collide: false });
    P.generator(B, x - 4, z1 + 1.4, 0);
    B.box('white', x + 5, H + 0.8, z, 1.6, 0.7, 1.0, 0, { collide: false });   // AC on the roof
    // interior: operations tables with screens, map board, radios, chairs
    for (let i = 0; i < 3; i++) {
      const tx = x0 + 3.2 + i * 4.6, tz = z0 + 2.0;
      B.box('wood', tx, 0.95, tz, 3.4, 0.06, 1.0, 0, { uv: 1 });
      for (const k of [-1.5, 1.5]) B.box('metalDark', tx + k, 0.55, tz, 0.06, 0.8, 0.9, 0, { collide: false });
      for (const k of [-0.9, 0.3]) { B.box('black', tx + k, 1.28, tz - 0.25, 0.75, 0.48, 0.04, 0, { collide: false }); B.box(i % 2 ? 'screenB' : 'screen', tx + k, 1.28, tz - 0.225, 0.7, 0.42, 0.01, 0, { collide: false }); }
      B.box('black', tx + 1.2, 1.03, tz + 0.1, 0.4, 0.1, 0.3, 0, { collide: false });
      // chairs
      for (const k of [-0.9, 0.6]) { B.box('black', tx + k, 0.5, tz + 0.9, 0.5, 0.08, 0.5, 0, { collide: false }); B.box('black', tx + k, 0.85, tz + 1.13, 0.5, 0.6, 0.06, 0, { collide: false }); }
      this.physics.add(tx, 0.5, tz, 1.7, 0.5, 0.5, 0, { mat: 'wood' });
    }
    // the big map on the back wall + a large screen
    B.geo('map', new THREE.PlaneGeometry(4.2, 2.1), x - 3, 1.9, z1 - 0.12, Math.PI);
    B.box('black', x + 4, 2.0, z1 - 0.15, 2.6, 1.5, 0.06, 0, { collide: false }); B.box('screenB', x + 4, 2.0, z1 - 0.19, 2.45, 1.35, 0.01, 0, { collide: false });
    // briefing table in the middle with the terrain model
    B.box('wood', x - 1, 0.85, z + 1.8, 3.4, 0.08, 1.8, 0, { uv: 1 }); this.physics.add(x - 1, 0.45, z + 1.8, 1.7, 0.45, 0.9, 0, { mat: 'wood' });
    B.box('tan', x - 1, 0.93, z + 1.8, 3.0, 0.06, 1.5, 0, { collide: false });
    // radio rack
    for (let i = 0; i < 4; i++) { B.box('olive', x1 - 0.5, 0.3 + i * 0.42, z - 3.5, 0.6, 0.36, 1.0, 0, { collide: i === 0 }); B.box('screen', x1 - 0.81, 0.3 + i * 0.42, z - 3.6, 0.01, 0.08, 0.25, 0, { collide: false }); }
    // T-walls around, with a gap in front of the door
    P.tWallLine(B, x0 - 2, z0 - 2.5, x1 + 2.5, z0 - 2.5);
    P.tWallLine(B, x0 - 2.5, z0 - 2, x0 - 2.5, z1 + 2);
    P.tWallLine(B, x0 - 2, z1 + 3.2, x1 + 2.5, z1 + 3.2);
    P.tWallLine(B, x1 + 3, z0 - 2, x1 + 3, z - 0.5);
    P.tWallLine(B, x1 + 3, z + 2.8, x1 + 3, z1 + 3);
    this.lights.push({ x, y: H - 0.2, z, indoor: true });
    this.spots.toc = { x: x + 3, z: z + 1 };
  }
  // --------------------------------------------------------------------------------------- the village
  buildVillage(B) {
    const V = PLACES.village, h = V.h, r = rng(4242);
    this.vill = { compounds: [], roofs: [], doors: [] };
    // compound grid with alleys; the HVT compound (hostage) near the north-west of the centre
    const cells = [];
    for (let i = -3; i <= 3; i++) for (let j = -3; j <= 3; j++) {
      const cx = V.x + i * 30 + (r() - 0.5) * 5, cz = V.z + j * 30 + (r() - 0.5) * 5;
      if (Math.hypot(cx - V.x, cz - V.z) > 105) continue;
      if (i === 0 && j === 0) { this.spots.square = { x: cx, z: cz }; continue; }   // village square
      if (r() < 0.12) continue;
      cells.push([cx, cz, i, j]);
    }
    for (const [cx, cz, i, j] of cells) {
      const hvt = i === -1 && j === -1;
      this.compound(B, cx, cz, h, r, hvt, i, j);
    }
    // the square: a well, market stalls, palms, a wrecked car
    const sq = this.spots.square;
    B.geo('plaster', new THREE.CylinderGeometry(1.1, 1.2, 0.9, 20, 1, true), sq.x, h + 0.45, sq.z); this.physics.add(sq.x, h + 0.45, sq.z, 1.0, 0.45, 1.0, 0, { mat: 'plaster' });
    B.geo('dark', new THREE.CircleGeometry(1.0, 16).rotateX(-Math.PI / 2), sq.x, h + 0.7, sq.z);
    for (let k = 0; k < 4; k++) {
      const a = k * 1.57 + 0.4, sx = sq.x + Math.cos(a) * 8, sz = sq.z + Math.sin(a) * 8;
      B.box('wood', sx, h + 0.45, sz, 2.2, 0.9, 1.0, -a, { uv: 1 });
      const aw = new THREE.PlaneGeometry(2.8, 1.8, 4, 4); const pp = aw.attributes.position; for (let q = 0; q < pp.count; q++) pp.setZ(q, Math.sin((pp.getY(q) / 1.8 + 0.5) * Math.PI) * 0.15);
      aw.computeVertexNormals(); B.geo('cloth', aw, sx, h + 2.2, sz, -a, -1.3);
      for (const q of [-1.3, 1.3]) B.geo('palmTrunk', new THREE.CylinderGeometry(0.04, 0.04, 2.3, 5), sx + Math.cos(-a) * q, h + 1.15, sz - Math.sin(-a) * q);
    }
    P.palm(B, sq.x + 12, sq.z - 6, 8, h); P.palm(B, sq.x - 11, sq.z + 9, 9, h); P.palm(B, sq.x - 13, sq.z - 12, 7, h);
    P.pickup(B, sq.x + 4, sq.z + 13, 0.4, 'white', h, true);
    P.pickup(B, V.x - 70, V.z + 75, 2.2, 'containerB', h);
    P.pickup(B, V.x + 62, V.z - 15, -0.3, 'white', h);
    // power line along the main street
    for (let k = -4; k <= 4; k++) P.powerPole(B, V.x - 16, V.z + k * 25, 0);
    this.wires = [];
    const wm = new THREE.LineBasicMaterial({ color: 0x151515 });
    for (let k = -4; k < 4; k++) for (const o of [-0.8, 0.8]) {
      const pts = []; for (let q = 0; q <= 12; q++) { const t = q / 12; pts.push(new THREE.Vector3(V.x - 16 + o, h + 7.6 - Math.sin(t * Math.PI) * 0.9, V.z + (k + t) * 25)); }
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wm));
    }
    // date palm grove east of the village
    for (let k = 0; k < 26; k++) { const a = r() * 6.28, d = 120 + r() * 60; const px = V.x + 60 + Math.cos(a) * d * 0.4, pz = V.z + Math.sin(a) * d * 0.8; P.palm(B, px, pz, 6 + r() * 4, heightAt(px, pz)); }
    // water tower
    const wtx = V.x + 70, wtz = V.z + 40;
    for (const [lx, lz] of [[-1.5, -1.5], [1.5, -1.5], [-1.5, 1.5], [1.5, 1.5]]) B.box('metalDark', wtx + lx, h + 5, wtz + lz, 0.18, 10, 0.18, 0);
    B.geo('metal', new THREE.CylinderGeometry(2.6, 2.6, 3.2, 20), wtx, h + 11.6, wtz); this.physics.add(wtx, h + 11.6, wtz, 2.4, 1.6, 2.4, 0, { mat: 'metal' });
  }
  // one family compound: outer wall with a gate, a house (or two), maybe an outdoor staircase to the roof
  compound(B, cx, cz, h, r, hvt, ci, cj) {
    const S = hvt ? 24 : 16 + Math.floor(r() * 6), wallH = 2.5, th = 0.35;
    const x0 = cx - S / 2, x1 = cx + S / 2, z0 = cz - S / 2, z1 = cz + S / 2;
    // the gate faces the village square (side toward the centre)
    const V = PLACES.village, gateSide = Math.abs(cx - V.x) > Math.abs(cz - V.z) ? (cx > V.x ? 'w' : 'e') : (cz > V.z ? 'n' : 's');
    const gAt = S / 2 + (r() - 0.5) * 4;
    const gate = (side) => side === gateSide ? [{ at: gAt, w: 3.0, h: 2.4 }] : [];
    const gpos = { n: [x0 + gAt, z0, 0, -1], s: [x0 + gAt, z1, 0, 1], w: [x0, z0 + gAt, -1, 0], e: [x1, z0 + gAt, 1, 0] }[gateSide];
    if (hvt) this.spots.hvtGate = { x: gpos[0], z: gpos[1], ox: gpos[2], oz: gpos[3] };
    const mat = r() < 0.5 ? 'plaster' : (r() < 0.5 ? 'plasterR' : 'plaster');
    B.wall(mat, x0, z0, x1, z0, h, wallH, th, gate('n'));
    B.wall(mat, x0, z1, x1, z1, h, wallH, th, gate('s'));
    B.wall(mat, x0, z0, x0, z1, h, wallH, th, gate('w'));
    B.wall(mat, x1, z0, x1, z1, h, wallH, th, gate('e'));
    const C = { x: cx, z: cz, S, hvt, gateSide, houses: [] };
    // the house: against the back wall (opposite the gate)
    const back = { n: [0, 1], s: [0, -1], w: [1, 0], e: [-1, 0] }[gateSide];
    const hw = hvt ? 13 : 7 + Math.floor(r() * 4), hd = hvt ? 9 : 5.5 + Math.floor(r() * 3), floors = hvt ? 1 : (r() < 0.35 ? 2 : 1);
    const hx = cx + back[0] * (S / 2 - hd / 2 - th - 0.4), hz = cz + back[1] * (S / 2 - hd / 2 - th - 0.4);
    const rot = back[0] !== 0;   // house long side along z when the back is east/west
    const H = this.house(B, hx, hz, rot ? hd : hw, rot ? hw : hd, h, floors, gateSide, r, hvt, mat);
    C.houses.push(H);
    // a small outbuilding / animal pen in a front corner
    if (!hvt && r() < 0.6) {
      const ox = cx - back[0] * (S / 2 - 2.2) + (back[1] !== 0 ? (S / 2 - 2.5) : 0), oz = cz - back[1] * (S / 2 - 2.2) + (back[0] !== 0 ? (S / 2 - 2.5) : 0);
      B.box(mat, ox, h + 0.9, oz, 3, 1.8, 3, 0, { uv: 2, pmat: 'plaster' }); B.box('wood', ox, h + 1.85, oz, 3.4, 0.1, 3.4, 0, { uv: 1 });
    }
    // courtyard clutter
    for (let k = 0; k < 3; k++) { const px = cx + (r() - 0.5) * S * 0.5, pz = cz + (r() - 0.5) * S * 0.5; if (Math.hypot(px - hx, pz - hz) > 5) (r() < 0.5 ? P.barrel(B, px, pz, 'containerB', h) : P.crate(B, px, pz, 0.8, r() * 3, h)); }
    if (r() < 0.5) P.palm(B, cx - back[0] * S * 0.3 + (r() - 0.5) * 4, cz - back[1] * S * 0.3 + (r() - 0.5) * 4, 6 + r() * 3, h);
    // cover spots: inside the wall corners near the gate and along the walls
    this.vill.compounds.push(C);
  }
  // a mud-brick house: thick walls, a doorway, real window openings, flat roof with a parapet, rooms inside
  house(B, x, z, w, d, h, floors, gateSide, r, hvt, mat) {
    const th = 0.35, FH = 3.0, x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
    const frontSide = gateSide;  // the door faces the gate (the courtyard)
    const win = (at) => ({ at, w: 0.8, h: 0.9, sill: 1.1, frame: 'wood' });
    const sideLen = { n: w, s: w, w: d, e: d };
    const H = { x, z, w, d, floors, top: h + FH * floors + 0.25, door: null, rooms: [] };
    for (let f = 0; f < floors; f++) {
      const y0 = h + f * FH;
      const holes = (side) => {
        const L = sideLen[side], list = [];
        if (f === 0 && side === frontSide) { list.push({ at: L * 0.32, w: 1.1, h: 2.1 }); list.push(win(L * 0.72)); }
        else if (L > 6) { list.push(win(L * 0.3)); list.push(win(L * 0.7)); } else list.push(win(L * 0.5));
        return list;
      };
      B.wall(mat, x0, z0, x1, z0, y0, FH, th, holes('n'));
      B.wall(mat, x0, z1, x1, z1, y0, FH, th, holes('s'));
      B.wall(mat, x0, z0, x0, z1, y0, FH, th, holes('w'));
      B.wall(mat, x1, z0, x1, z1, y0, FH, th, holes('e'));
      B.box('wood', x, y0 + FH - 0.05, z, w - 0.1, 0.06, d - 0.1, 0, { collide: false, uv: 1.2 });   // ceiling beams/boards
      for (let k = -2; k <= 2; k++) B.box('palmTrunk', x + (w > d ? k * w / 5.2 : 0), y0 + FH - 0.14, z + (w > d ? 0 : k * d / 5.2), w > d ? 0.14 : w - 0.2, 0.14, w > d ? d - 0.2 : 0.14, 0, { collide: false });
      B.box('concreteDark', x, y0 + FH + 0.1, z, w + 0.1, 0.2, d + 0.1, 0, { uv: 3, pmat: 'concrete' });   // slab (= floor above / roof)
    }
    // door position (world) for AI breach
    const dAt = sideLen[frontSide] * 0.32, out = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] }[frontSide];
    const dpos = { n: [x0 + dAt, z0], s: [x0 + dAt, z1], w: [x0, z0 + dAt], e: [x1, z0 + dAt] }[frontSide];
    H.door = { x: dpos[0], z: dpos[1], ox: out[0], oz: out[1], y: h };
    // parapet around the roof
    const top = h + FH * floors + 0.2, ph = 0.7;
    B.wall(mat, x0, z0, x1, z0, top, ph, 0.25); B.wall(mat, x0, z1, x1, z1, top, ph, 0.25);
    B.wall(mat, x0, z0, x0, z1, top, ph, 0.25); B.wall(mat, x1, z0, x1, z1, top, ph, 0.25);
    this.vill.roofs.push({ x, z, y: top, w, d });
    // outdoor staircase up to the roof (on the side, from the courtyard)
    if (floors === 1 || r() < 0.7) {
      const side = (frontSide === 'n' || frontSide === 's') ? 1 : 0, steps = Math.round((top - h) / 0.25);
      const runLen = steps * 0.3;
      for (let k = 0; k < steps; k++) {
        const t = k / steps, sy = h + (k + 1) * (top - h) / steps;
        if (side) { const sx = x1 + 0.6, sz = (frontSide === 'n' ? z0 + 0.2 + runLen : z1 - 0.2 - runLen) + (frontSide === 'n' ? -1 : 1) * t * runLen; B.box(mat, sx, (h + sy) / 2, sz, 1.0, sy - h, 0.32, 0, { uv: 2, pmat: 'plaster' }); }
        else { const sz = z1 + 0.6, sx = (frontSide === 'w' ? x0 + 0.2 + runLen : x1 - 0.2 - runLen) + (frontSide === 'w' ? -1 : 1) * t * runLen; B.box(mat, sx, (h + sy) / 2, sz, 0.32, sy - h, 1.0, 0, { uv: 2, pmat: 'plaster' }); }
      }
    }
    // interior: rugs, cushions along the walls, a low table; HVT house: two rooms (interior wall with a doorway)
    B.geo('rug', new THREE.PlaneGeometry(Math.min(3, w - 1.5), Math.min(2, d - 1.5)).rotateX(-Math.PI / 2), x, h + 0.02, z);
    for (const k of [-1, 1]) B.box('cushion', x + (w > d ? 0 : k * (w / 2 - 0.6)), h + 0.18, z + (w > d ? k * (d / 2 - 0.6) : 0), w > d ? w * 0.6 : 0.6, 0.35, w > d ? 0.6 : d * 0.6, 0, { collide: false });
    B.box('wood', x + 0.6, h + 0.25, z + 0.3, 0.8, 0.06, 0.6, 0, { collide: false });
    if (hvt) {
      // inner wall splitting the house, doorway in the middle; the hostage is held in the back room
      if (w > d) B.wall(mat, x + w * 0.1, z0, x + w * 0.1, z1, h, FH, 0.25, [{ at: d / 2, w: 1.0, h: 2.05 }]);
      else B.wall(mat, x0, z + d * 0.1, x1, z + d * 0.1, h, FH, 0.25, [{ at: w / 2, w: 1.0, h: 2.05 }]);
      H.backRoom = w > d ? { x: x + w * 0.32, z } : { x, z: z + d * 0.32 };
      for (let k = 0; k < 4; k++) P.crate(B, x - w * 0.3 + (k % 2) * 1.3, z + (k < 2 ? -1 : 1) * (d / 2 - 0.8), 0.7, 0, h);
      this.spots.hostage = H.backRoom; this.spots.hvtDoor = H.door; this.spots.hvtHouse = H;
    }
    return H;
  }
  // --------------------------------------------------------------------------------------- desert features
  buildDesert(B) {
    // the sniper's nest on the ridge: sandbags, camo net, a ghillie tarp
    const R = PLACES.ridge, y = heightAt(R.x, R.z);
    const V = PLACES.village, a = Math.atan2(V.x - R.x, V.z - R.z), fx = Math.sin(a), fz = Math.cos(a), rx = fz, rz = -fx;
    P.sandbagWall(B, R.x + fx * 1.1 - rx * 1.5, R.z + fz * 1.1 - rz * 1.5, R.x + fx * 1.1 + rx * 1.5, R.z + fz * 1.1 + rz * 1.5, 1, y - 0.06);
    P.sandbagWall(B, R.x + fx * 0.6 - rx * 2.2, R.z + fz * 0.6 - rz * 2.2, R.x - fx * 1.5 - rx * 2.2, R.z - fz * 1.5 - rz * 2.2, 2, y - 0.05);
    P.sandbagWall(B, R.x + fx * 0.6 + rx * 2.2, R.z + fz * 0.6 + rz * 2.2, R.x - fx * 1.5 + rx * 2.2, R.z - fz * 1.5 + rz * 2.2, 2, y - 0.05);
    P.camoNet(B, R.x - fx * 1.2, R.z - fz * 1.2, 5, 5, 1.5, a, y);
    this.spots.sniper = { x: R.x, z: R.z, yaw: a, y };
    // ruins of an old checkpoint on the road
    const cx = -2, cz = -300, cy = heightAt(cx, cz);
    B.wall('plaster', cx + 6, cz - 4, cx + 12, cz - 4, cy, 2.2, 0.3, [{ at: 2.5, w: 0.9, h: 0.8, sill: 1.0 }]);
    B.wall('plaster', cx + 12, cz - 4, cx + 12, cz + 2, cy, 1.4, 0.3);
    P.pickup(B, cx - 6, cz + 6, 2.6, 'metalDark', cy, true);
    // LZ marker panels
    const L = PLACES.lz, ly = heightAt(L.x, L.z);
    for (const [dx, dz] of [[-6, -6], [6, -6], [-6, 6], [6, 6]]) B.box('red', L.x + dx, ly + 0.03, L.z + dz, 1.2, 0.04, 0.6, 0, { collide: false });
  }
  // rocks, shrubs and grass scattered on the terrain (instanced)
  scatter(quality) {
    const S = this.scene, r = rng(99);
    const nRock = { low: 500, medium: 900, high: 1400, ultra: 2000 }[quality] || 900;
    const nBush = { low: 700, medium: 1400, high: 2400, ultra: 3600 }[quality] || 1400;
    const nGrass = { low: 1500, medium: 4000, high: 8000, ultra: 14000 }[quality] || 4000;
    const avoid = (x, z) => (Math.abs(x) < 92 && Math.abs(z) < 82) || Math.hypot(x - PLACES.village.x, z - PLACES.village.z) < 112 || Math.hypot(x - PLACES.ridge.x, z - PLACES.ridge.z) < 9;
    // rocks: deformed icosahedra
    const rg = new THREE.IcosahedronGeometry(1, 2), p = rg.attributes.position;
    for (let i = 0; i < p.count; i++) { const v = new THREE.Vector3().fromBufferAttribute(p, i); const n = 0.75 + Math.sin(v.x * 3.1) * 0.12 + Math.sin(v.y * 4.7 + 1) * 0.1 + Math.sin(v.z * 5.3) * 0.08; v.multiplyScalar(n); v.y *= 0.65; p.setXYZ(i, v.x, v.y, v.z); }
    rg.computeVertexNormals();
    const T = TEX.rock(), rm = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughness: 0.92, color: 0xd8c8b0 });
    const rocks = new THREE.InstancedMesh(rg, rm, nRock), m = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), sc = new THREE.Vector3(), ps = new THREE.Vector3();
    let n = 0;
    for (let i = 0; i < nRock * 3 && n < nRock; i++) {
      const x = -500 + r() * 900, z = -900 + r() * 1000; if (avoid(x, z)) continue;
      const nearRidge = Math.exp(-Math.pow((x + 380 + (z + 560) * 0.3) / 120, 2));
      if (r() > 0.25 + nearRidge * 0.75) continue;
      const s = (0.3 + Math.pow(r(), 3) * 2.8) * (1 + nearRidge);
      e.set(r() * 0.4, r() * 6.28, r() * 0.4); q.setFromEuler(e); sc.set(s * (0.8 + r() * 0.6), s * (0.6 + r() * 0.5), s * (0.8 + r() * 0.6)); ps.set(x, heightAt(x, z) - s * 0.2, z);
      m.compose(ps, q, sc); rocks.setMatrixAt(n++, m);
      if (s > 0.9) this.physics.add(x, ps.y + s * 0.3, z, s * 0.7, s * 0.4, s * 0.7, e.y, { mat: 'rock' });
    }
    rocks.count = n; rocks.castShadow = true; rocks.receiveShadow = true; S.add(rocks);
    // shrubs: crossed alpha cards
    const bg = new THREE.PlaneGeometry(1.6, 1.2); bg.translate(0, 0.6, 0); const bg2 = bg.clone().rotateY(Math.PI / 2);
    const bushG = mergeGeometries([bg, bg2]);
    const bm = new THREE.MeshStandardMaterial({ map: TEX.bush().map, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 1 });
    const bushes = new THREE.InstancedMesh(bushG, bm, nBush); n = 0;
    for (let i = 0; i < nBush * 3 && n < nBush; i++) {
      const x = -500 + r() * 900, z = -900 + r() * 1000; if (avoid(x, z)) continue;
      const s = 0.5 + r() * 1.1; e.set(0, r() * 6.28, 0); q.setFromEuler(e); sc.set(s, s * (0.7 + r() * 0.5), s); ps.set(x, heightAt(x, z) - 0.05, z); m.compose(ps, q, sc); bushes.setMatrixAt(n++, m);
    }
    bushes.count = n; bushes.castShadow = true; S.add(bushes);
    // grass tufts near the base, the road, the ridge and the village (where the camera spends its time)
    const gg = new THREE.PlaneGeometry(0.8, 0.5); gg.translate(0, 0.25, 0); const gGeo = mergeGeometries([gg, gg.clone().rotateY(1.05), gg.clone().rotateY(2.1)]);
    const gm = new THREE.MeshStandardMaterial({ map: TEX.grass().map, alphaTest: 0.4, side: THREE.DoubleSide, roughness: 1 });
    const grass = new THREE.InstancedMesh(gGeo, gm, nGrass); n = 0;
    const centres = [[0, -150, 200], [PLACES.ridge.x, PLACES.ridge.z, 120], [PLACES.village.x, PLACES.village.z, 200], [90, -380, 150]];
    for (let i = 0; i < nGrass * 2 && n < nGrass; i++) {
      const C = centres[i % centres.length], a = r() * 6.28, d = Math.sqrt(r()) * C[2], x = C[0] + Math.cos(a) * d, z = C[1] + Math.sin(a) * d;
      if ((Math.abs(x) < 86 && Math.abs(z) < 76) || Math.hypot(x - PLACES.village.x, z - PLACES.village.z) < 100) continue;
      const s = 0.6 + r() * 0.9; e.set(0, r() * 6.28, 0); q.setFromEuler(e); sc.set(s, s, s); ps.set(x, heightAt(x, z) - 0.03, z); m.compose(ps, q, sc); grass.setMatrixAt(n++, m);
    }
    grass.count = n; S.add(grass);
  }
  update(dt, t) {
    // flag waving
    if (this.flag) {
      const p = this.flag.geometry.attributes.position; if (!this._f0) this._f0 = Float32Array.from(p.array);
      for (let i = 0; i < p.count; i++) { const x0 = this._f0[i * 3] + 0.9, k = x0 / 1.8; p.setZ(i, Math.sin(t * 5 - x0 * 3.2) * 0.12 * k + Math.sin(t * 8.3 - x0 * 6) * 0.03 * k); }
      p.needsUpdate = true; this.flag.geometry.computeVertexNormals();
    }
  }
}
