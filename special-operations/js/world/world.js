// The world of the campaign: FOB Gideon (the unit's forward base, every building enterable), the desert, the ridge
// and the village of Kafr Sahil where the missions take place.
import * as THREE from 'three';
import { Builder } from './builder.js';
import * as P from './props.js';
import { buildTerrain, heightAt, PLACES } from './terrain.js';
import { TEX } from './textures.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { buildTown } from './tower.js';

function rng(seed) { let s = seed >>> 0 || 1; return () => ((s = Math.imul(s ^ (s >>> 15), 2246822507) ^ Math.imul(s ^ (s >>> 13), 3266489909), (s = (s ^ (s >>> 16)) >>> 0)) / 4294967296); }

export class World {
  constructor(game) {
    this.game = game; this.scene = game.scene; this.physics = game.physics;
    this.lights = []; this.covers = []; this.dynamic = [];
    this.spots = {};       // named positions for missions
    this.cars = [];        // parked vehicles anyone can get in and drive (made by the vehicle system)
  }
  build(quality) {
    const S = this.scene;
    buildTerrain(S, quality);
    const B = this.B = new Builder(S, this.physics);
    this.buildBase(B);
    this.buildVillage(B);
    this.buildings = buildTown(this, B); this.tower = this.buildings[0];
    this.buildDesert(B, quality);
    this.buildDepot(B);
    this.buildAirstrip(B);
    this.buildOutposts(B);
    B.finish(); this.panes = B.panes;
    this.scatter(quality);
  }
  // --------------------------------------------------------------------------------------- open-world outposts
  // An enemy camp in the western desert (tents, a camo-netted vehicle park, containers, a guard tower, sandbag
  // positions) and an antenna post on the eastern hills (mast, generator, bunkered sandbag ring, tower).
  buildOutposts(B0) {
    const C = PLACES.camp, R = PLACES.radar, S = this.spots;
    // the props are made for ground level 0: lift them onto a pad at height Y
    const lift = (Y) => ({ box: (m, x, y, z, ...r) => B0.box(m, x, y + Y, z, ...r), geo: (m, g, x = 0, y = 0, z = 0, ...r) => B0.geo(m, g, x, y + Y, z, ...r), physics: { add: (x, y, z, ...r) => B0.physics.add(x, y + Y, z, ...r) } });
    let B = lift(C.h);
    // --- the camp
    P.tent(B, C.x - 10, C.z - 8, 0.15); P.tent(B, C.x + 6, C.z - 12, -0.1, 8, 5);
    P.camoNet(B, C.x + 12, C.z + 9, 12, 8, 2.8, 0.2);
    this.cars.push({ t: 'civcar', x: C.x + 9, z: C.z + 8, yaw: 1.75 + Math.PI / 2, color: 0xe6e3da }, { t: 'jeep', x: C.x + 15, z: C.z + 10, yaw: 1.4 + Math.PI / 2, color: 0x4a4a44 });
    P.container(B, C.x - 18, C.z + 10, 0.4, 'containerR'); P.container(B, C.x - 13, C.z + 16, 1.3, 'containerG');
    P.guardTower(B, C.x + 22, C.z - 20, -0.7);
    P.sandbagWall(B, C.x - 26, C.z - 24, C.x - 14, C.z - 26, 3); P.sandbagWall(B, C.x + 24, C.z + 2, C.x + 26, C.z + 14, 3);
    P.sandbagWall(B, C.x - 4, C.z + 22, C.x + 6, C.z + 22, 3); P.sandbagWall(B, C.x - 30, C.z, C.x - 30, C.z + 10, 3);
    for (const [dx, dz] of [[-2, 4], [-1.3, 4.6], [-2.5, 5.2], [3, -2]]) P.barrel(B, C.x + dx, C.z + dz, dx > 0 ? 'red' : 'olive');
    P.crate(B, C.x + 1, C.z + 6, 1, 0.3); P.crate(B, C.x + 2.6, C.z + 6.4, 1, -0.2); P.crate(B, C.x + 1.7, C.z + 6.2, 0.8, 0.1, 0.8);
    P.generator(B, C.x - 4, C.z - 16, 0.15); P.antenna(B, C.x - 6, C.z - 20, 12);
    // --- the antenna post
    B = lift(R.h);
    P.antenna(B, R.x, R.z, 24); P.generator(B, R.x + 4, R.z + 2, 1.57); P.container(B, R.x - 8, R.z + 4, 1.57, 'container');
    P.guardTower(B, R.x + 14, R.z - 12, 0.6);
    const ring = 12; for (let i = 0; i < 8; i++) { if (i === 2) continue; const a0 = i / 8 * Math.PI * 2, a1 = (i + 0.8) / 8 * Math.PI * 2; P.sandbagWall(B, R.x + Math.cos(a0) * ring, R.z + Math.sin(a0) * ring, R.x + Math.cos(a1) * ring, R.z + Math.sin(a1) * ring, 3); }
    P.camoNet(B, R.x - 3, R.z - 6, 7, 6, 2.4, 0.3); P.crate(B, R.x - 2, R.z - 6, 1, 0.2); P.crate(B, R.x - 4, R.z - 5, 1, -0.3); P.barrel(B, R.x + 6, R.z - 4, 'olive');
    this.cars.push({ t: 'civcar', x: R.x - 20, z: R.z + 14, yaw: 0.9 + Math.PI / 2, color: 0xd9d4c6 });
    S.camp = { x: C.x, z: C.z, tower: { x: C.x + 22, z: C.z - 20, y: C.h + 4.3 } };
    S.radar = { x: R.x, z: R.z, tower: { x: R.x + 14, z: R.z - 12, y: R.h + 4.3 } };
    // a few sandbags at the old road checkpoint
    B = B0;
    const hy = (x, z) => heightAt(x, z) - 0.05;
    P.sandbagWall(B, -12, -296, -12, -288, 3, hy(-12, -292)); P.sandbagWall(B, -16, -306, -10, -308, 2, hy(-13, -307));
    P.barrel(B, -9, -292, 'red', hy(-9, -292)); P.barrel(B, -9.6, -291.3, 'olive', hy(-9.6, -291.3));
  }

  // --------------------------------------------------------------------------------------- the airstrip
  // a runway south of the base: asphalt, painted markings, a hangar, a small control tower and a windsock
  buildAirstrip(B) {
    const A = PLACES.airstrip, x0 = A.x - A.len / 2, x1 = A.x + A.len / 2;
    B.geo('asphalt', new THREE.PlaneGeometry(A.len, A.w).rotateX(-Math.PI / 2), A.x, 0.03, A.z);
    // edge lines, centre dashes, threshold bars and runway numbers (as bars)
    for (const k of [-1, 1]) B.geo('white', new THREE.PlaneGeometry(A.len - 4, 0.35).rotateX(-Math.PI / 2), A.x, 0.045, A.z + k * (A.w / 2 - 0.8));
    for (let x = x0 + 50; x < x1 - 50; x += 30) B.geo('white', new THREE.PlaneGeometry(15, 0.5).rotateX(-Math.PI / 2), x, 0.045, A.z);
    for (const [xe, k] of [[x0 + 6, 1], [x1 - 6, -1]]) for (let i = -5; i <= 5; i++) if (i) B.geo('white', new THREE.PlaneGeometry(14, 1.1).rotateX(-Math.PI / 2), xe + k * 7, 0.045, A.z + i * 1.9);
    // taxiway to the apron and the hangar at the west end
    B.geo('asphalt', new THREE.PlaneGeometry(14, 40).rotateX(-Math.PI / 2), x0 + 40, 0.025, A.z + 33);
    B.geo('asphalt', new THREE.PlaneGeometry(60, 34).rotateX(-Math.PI / 2), x0 + 40, 0.028, A.z + 66);
    const hx = x0 + 40, hz = A.z + 78, HW = 26, HD = 20, HH = 8;
    B.wall('metal', hx - HW / 2, hz + HD / 2, hx + HW / 2, hz + HD / 2, 0, HH, 0.25);
    B.wall('metal', hx - HW / 2, hz - HD / 2, hx - HW / 2, hz + HD / 2, 0, HH, 0.25);
    B.wall('metal', hx + HW / 2, hz - HD / 2, hx + HW / 2, hz + HD / 2, 0, HH, 0.25);
    // curved roof from segments
    for (let i = 0; i < 10; i++) { const a0 = Math.PI * i / 10, a1 = Math.PI * (i + 1) / 10, am = (a0 + a1) / 2, r = HW / 2;
      B.geo('metal', new THREE.BoxGeometry(Math.PI * r / 10 * 1.02, 0.12, HD + 0.4), hx + Math.cos(am) * r, HH + Math.sin(am) * 4, hz, 0, 0, am - Math.PI / 2); }
    this.physics.add(hx, HH + 2.5, hz, HW / 2, 2.5, HD / 2, 0, { mat: 'metal', walk: false });
    for (let i = 0; i < 3; i++) P.crate(B, hx - 9 + i * 1.5, hz + 6, 1, 0.1);
    P.barrel(B, hx + 9, hz + 7); P.barrel(B, hx + 9.7, hz + 7.4, 'containerB'); P.generator(B, hx + 8, hz - 5, 0);
    // control tower
    const tx = x0 + 80, tz = A.z + 60;
    B.box('concrete', tx, 4, tz, 4, 8, 4, 0, { uv: 2 });
    B.box('glass', tx, 9.2, tz, 4.6, 2.4, 4.6, 0, { collide: false }); B.box('concreteDark', tx, 10.5, tz, 5.2, 0.25, 5.2, 0, { collide: false });
    P.antenna(B, tx + 1.5, tz + 1.5, 6);
    // windsock
    B.geo('metalDark', new THREE.CylinderGeometry(0.05, 0.07, 6, 6), x0 + 110, 3, A.z - 22); this.physics.add(x0 + 110, 3, A.z - 22, 0.1, 3, 0.1, 0, { mat: 'metal' });
    B.geo('stripe', new THREE.CylinderGeometry(0.35, 0.12, 2.6, 10, 1, true).rotateZ(Math.PI / 2), x0 + 111.3, 5.8, A.z - 22);
    // runway lights
    for (let x = x0 + 10; x < x1; x += 40) for (const k of [-1, 1]) B.geo('lamp', new THREE.CylinderGeometry(0.08, 0.1, 0.3, 6), x, 0.15, A.z + k * (A.w / 2 + 0.6));
    this.spots.plane = { x: x0 + 40, z: A.z + 60, yaw: Math.PI };
  }
  // --------------------------------------------------------------------------------------- FOB Gideon
  buildBase(B) {
    // FOB Gideon, enlarged: the old camp is the inner core, the new perimeter runs far out round it - a high wall of
    // stacked HESCO (two tiers, 4.4 m) with a guard tower every 60 m or so, a main gate north and a service gate south
    const X0 = -150, X1 = 150, Z0 = -130, Z1 = 135, WH = 4.4;
    this.baseRect = { X0, X1, Z0, Z1 };
    P.hescoLine(B, X0, Z0, X1, Z0, WH, [[137, 163]]);
    P.hescoLine(B, X1, Z0, X1, Z1, WH);
    P.hescoLine(B, X1, Z1, X0, Z1, WH, [[160, 178]]);
    P.hescoLine(B, X0, Z1, X0, Z0, WH);
    // towers: corners, both sides of the gates and along the walls (front faces outward)
    const T = (x, z, a) => P.guardTower(B, x, z, a, 6.2);
    for (const [x, z, a] of [[X0 + 6, Z0 + 6, 0], [X1 - 6, Z0 + 6, 0], [X1 - 6, Z1 - 6, Math.PI], [X0 + 6, Z1 - 6, Math.PI], [-26, Z0 + 6, 0], [26, Z0 + 6, 0], [-80, Z0 + 6, 0], [80, Z0 + 6, 0],
      [X1 - 6, -60, -Math.PI / 2], [X1 - 6, 0, -Math.PI / 2], [X1 - 6, 65, -Math.PI / 2], [X0 + 6, -60, Math.PI / 2], [X0 + 6, 0, Math.PI / 2], [X0 + 6, 65, Math.PI / 2], [-70, Z1 - 6, Math.PI], [40, Z1 - 6, Math.PI], [100, Z1 - 6, Math.PI]]) T(x, z, a);
    this.spots.baseTowers = [[X0 + 6, Z0 + 6], [X1 - 6, Z0 + 6], [X1 - 6, Z1 - 6], [X0 + 6, Z1 - 6], [-26, Z0 + 6], [26, Z0 + 6], [-80, Z0 + 6], [80, Z0 + 6], [X1 - 6, 0], [X0 + 6, 0]].map(([x, z]) => ({ x, z, y: 6.2 }));
    // the main gate: heavy barriers zig-zag outside it, a booth and sandbags inside
    P.sandbagWall(B, -18, Z0 + 10, -12, Z0 + 12, 3); P.sandbagWall(B, 12, Z0 + 12, 18, Z0 + 10, 3);
    B.box('plasterW', 20, 1.3, Z0 + 9, 2.4, 2.6, 2.4, 0, { uv: 2 }); B.box('concreteDark', 20, 2.65, Z0 + 9, 2.8, 0.12, 2.8, 0, { collide: false });
    B.box('stripe', 0, 1.0, Z0 + 3, 24, 0.12, 0.12, 0, { collide: false, uv: 1 });
    for (const [x, z] of [[-6, Z0 - 12], [6, Z0 - 20], [-6, Z0 - 28]]) { for (let i = 0; i < 3; i++) P.tWall(B, x + (i - 1) * 1.22, z, 0, 1.2); this.physics.add(x, 0.6, z, 1.83, 0.6, 0.45, 0, { mat: 'concrete' }); }
    // T-walls along the inside of the north wall by the gate (blast protection)
    for (let x = -40; x <= 40; x += 1.25) if (Math.abs(x) > 24) P.tWall(B, x, Z0 + 3.2, 0, 3.2);
    // the new quarters: barracks rows in the west, a second motor pool, ammo bunkers, the helicopter line in the east
    for (const xx of [-128, -112]) for (const zz of [-95, -80, -65, 45, 60, 75]) P.tent(B, xx, zz, Math.PI / 2, 10, 5.4);
    for (let i = 0; i < 6; i++) P.container(B, -138, -20 + i * 7, Math.PI / 2, ['containerG', 'container', 'containerB'][i % 3]);
    // the second motor pool, south-west: parked nose east, a clear run out along the south road of the camp
    P.camoNet(B, -118, 112, 12, 36, 4.6, 0);
    for (const [z, c] of [[98, 0x5b6142], [105, 0x67664a], [112, 0x5b6142]]) this.cars.push({ t: 'jeep', x: -118, z, yaw: Math.PI / 2, color: c });
    for (const z of [120, 128]) this.cars.push({ t: 'mrap', x: -118, z, yaw: Math.PI / 2, color: 0xbca784 });
    for (const [x, z] of [[60, 105], [72, 105], [84, 105]]) { P.sandbagWall(B, x - 3, z - 3, x + 3, z - 3, 3); P.container(B, x, z + 1, 0, 'containerG'); }
    for (const [x, z] of [[110, -60], [110, -12]]) B.geo('helipad', new THREE.PlaneGeometry(18, 18).rotateX(-Math.PI / 2), x, 0.04, z);
    this.spots.helis = [{ x: 110, z: -60, yaw: -Math.PI / 2 }, { x: 110, z: -12, yaw: -Math.PI / 2 }];
    P.container(B, 132, 40, 0, 'containerB'); P.container(B, 132, 48, 0, 'container'); P.generator(B, 125, 60, 0);
    for (const [x, z, y] of [[-120, -110, 0], [120, -110, 0], [-120, 115, Math.PI], [120, 115, Math.PI], [0, -110, 0], [-130, 0, Math.PI / 2], [130, 0, -Math.PI / 2]]) P.floodlight(B, x, z, y, this.lights);
    // gate: booth, barrier arm, sandbags, the sign
    B.box('plasterW', -10.5, 1.3, -70, 2.4, 2.6, 2.4, 0, { uv: 2 });
    B.box('dark', -10.5, 1.5, -71.21, 1.0, 0.8, 0.02, 0, { collide: false });
    B.box('concreteDark', -10.5, 2.65, -70, 2.8, 0.12, 2.8, 0, { collide: false });
    B.box('stripe', 0, 1.0, -73, 12, 0.12, 0.12, 0, { collide: false, uv: 1 });
    P.sandbagWall(B, -9, -78, -4, -80, 3); P.sandbagWall(B, 4, -80, 9, -78, 3);
    const sign = new THREE.PlaneGeometry(4.2, 1.05); B.geo('sign', sign, -14, 3.2, -75.6, Math.PI);
    B.geo('sign', sign, -14, 3.2, -75.6 + 0.02, 0);
    B.box('metalDark', -16, 1.6, -75.6, 0.1, 3.2, 0.1, 0, { collide: false }); B.box('metalDark', -12, 1.6, -75.6, 0.1, 3.2, 0.1, 0, { collide: false });

    // TOC (tactical operations centre): prefab building inside T-walls, real interior
    this.buildTOC(B, -32, -18);
    // barracks tents
    for (let i = 0; i < 4; i++) P.tent(B, 30 + i * 9.5, 30, Math.PI / 2, 10, 5.4);
    // mess hall / briefing tent (bigger)
    P.tent(B, -45, 40, 0, 16, 7);
    // motor pool: containers, MRAPs under camo nets
    P.container(B, -72, 15, Math.PI / 2, 'containerG'); P.container(B, -72, 22, Math.PI / 2, 'container'); P.container(B, -72, 22, Math.PI / 2, 'containerR', 2.6);
    P.container(B, -72, 29, Math.PI / 2, 'containerB'); P.container(B, -72, 50, Math.PI / 2, 'container'); P.container(B, -64, 62, 0, 'containerG'); P.container(B, -56, 62, 0, 'containerR');
    for (const [x, c] of [[22, 0xbca784], [30, 0xbca784], [38, 0x5f6248]]) this.cars.push({ t: 'mrap', x, z: -48, yaw: Math.PI, color: c });
    P.camoNet(B, 30, -48, 26, 9, 4.6, 0);
    this.cars.push({ t: 'mrap', x: -48, z: 8, yaw: 0.1 + Math.PI / 2 }, { t: 'jeep', x: -56, z: -4, yaw: 1.2 + Math.PI / 2, color: 0x5b6142 });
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
    this.heliBoxes = [this.physics.add(52, 1.9, -24, 1.5, 1.9, 4, -0.6, { mat: 'metal', walk: false, tag: 'heli' }),
      this.physics.add(52 - Math.sin(-0.6) * 9.5, 2.5, -24 - Math.cos(-0.6) * 9.5, 0.5, 0.6, 3.8, -0.6, { mat: 'metal', walk: false })];
    // sandbag fighting positions & bunkers on the perimeter
    for (const [x, z, a] of [[-50, -123, 0], [50, -123, 0], [143, -30, Math.PI / 2], [-143, -30, -Math.PI / 2], [143, 35, Math.PI / 2], [-143, 35, -Math.PI / 2]]) {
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
    this.cars.push({ t: 'civcar', x: V.x - 70, z: V.z + 75, yaw: 2.2 + Math.PI / 2, color: 0x2f4f7a }, { t: 'civcar', x: V.x + 62, z: V.z - 15, yaw: -0.3 + Math.PI / 2, color: 0xe6e3da });
    // power line along the main street
    for (let k = -4; k <= 4; k++) P.powerPole(B, V.x - 16, V.z + k * 25, 0);
    this.wires = [];
    const wm = new THREE.LineBasicMaterial({ color: 0x151515 });
    for (let k = -4; k < 4; k++) for (const o of [-0.8, 0.8]) {
      const pts = []; for (let q = 0; q <= 12; q++) { const t = q / 12; pts.push(new THREE.Vector3(V.x - 16 + o, h + 7.6 - Math.sin(t * Math.PI) * 0.9, V.z + (k + t) * 25)); }
      this.scene.add(new THREE.Line(new THREE.BufferGeometry().setFromPoints(pts), wm));
    }
    // date palm grove east of the village
    for (let k = 0; k < 26; k++) { const a = r() * 6.28, d = 120 + r() * 60; const px = V.x + 60 + Math.cos(a) * d * 0.4, pz = V.z + Math.sin(a) * d * 0.8; if (Math.abs(px - PLACES.city.x) < PLACES.city.hx + 6 && Math.abs(pz - PLACES.city.z) < PLACES.city.hz + 6) continue; P.palm(B, px, pz, 6 + r() * 4, heightAt(px, pz)); }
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
    const win = (at) => ({ at, w: 0.8, h: 0.9, sill: 1.1, frame: 'wood', glass: true });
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
  // --------------------------------------------------------------------------------------- the weapons depot
  // An enemy logistics compound east of the road: a walled yard with two guard towers, trucks, containers and
  // crates for cover, and a big warehouse (shelving rows, an armoury cage with weapons on tables, an office,
  // the ammunition cache) that you get into by blowing its door.
  buildDepot(B) {
    const { x: X, z: Z } = PLACES.depot, S = this.spots;
    const WX = 44, WZ = 34, WH = 2.8;
    // perimeter: concrete wall, main gate south (toward the base), a vehicle gate north
    B.wall('concrete', X - WX, Z + WZ, X + WX, Z + WZ, 0, WH, 0.35, [{ at: WX, w: 7, h: WH }]);
    B.wall('concrete', X - WX, Z - WZ, X + WX, Z - WZ, 0, WH, 0.35, [{ at: WX + 22, w: 6, h: WH }]);
    B.wall('concrete', X - WX, Z - WZ, X - WX, Z + WZ, 0, WH, 0.35);
    B.wall('concrete', X + WX, Z - WZ, X + WX, Z + WZ, 0, WH, 0.35);
    for (const k of [-1, 1]) { B.box('concreteDark', X + k * 4.1, 1.8, Z + WZ, 1.0, 3.6, 1.0, 0, { uv: 1 }); B.box('concreteDark', X + 22 + k * 3.6, 1.8, Z - WZ, 0.9, 3.6, 0.9, 0, { uv: 1 }); }
    B.box('red', X - 3.2, 3.2, Z + WZ + 0.5, 1.6, 0.6, 0.05, 0, { collide: false });   // warning sign at the gate
    // the gate barrier and a sandbag post outside it
    B.box('yellow', X + 1.2, 1.0, Z + WZ + 1.6, 5.2, 0.12, 0.12, 0, { collide: false });
    P.sandbagWall(B, X - 9, Z + WZ + 4, X - 5, Z + WZ + 4, 3, 0); P.sandbagWall(B, X + 5, Z + WZ + 4, X + 9, Z + WZ + 4, 3, 0);
    // guard towers in two corners
    P.guardTower(B, X - WX + 4, Z + WZ - 4, Math.PI); P.guardTower(B, X + WX - 4, Z - WZ + 4, 0);
    S.depotTowers = [{ x: X - WX + 4, z: Z + WZ - 4, y: 4.3 }, { x: X + WX - 4, z: Z - WZ + 4, y: 4.3 }];
    // the warehouse
    const hx0 = X - 15, hx1 = X + 15, hz0 = Z - 18, hz1 = Z, H = 6.6;
    B.box('concreteDark', X, 0.06, (hz0 + hz1) / 2, 30.4, 0.12, 18.4, 0, { uv: 3 });
    const hi = (at) => ({ at, w: 2.0, h: 0.8, sill: 4.6, frame: 'metalDark' });
    // south wall: the personnel door (breached) and the big roller door (shut)
    B.wall('container', hx0, hz1, hx1, hz1, 0, H, 0.3, [{ at: 6, w: 1.3, h: 2.3 }, { at: 19, w: 5, h: 4.6 }, hi(2), hi(12), hi(27)], { uv: 2.4 });
    B.box('containerG', X + 4, 2.3, hz1, 5.0, 4.6, 0.12, 0, { uv: 2, pmat: 'metal' });           // roller door, shut
    for (let i = 0; i < 9; i++) B.box('metalDark', X + 4, 0.3 + i * 0.5, hz1 + 0.08, 5.0, 0.04, 0.03, 0, { collide: false });
    B.box('yellow', X + 4, 4.75, hz1 + 0.2, 5.4, 0.3, 0.3, 0, { collide: false });
    B.wall('container', hx0, hz0, hx1, hz0, 0, H, 0.3, [hi(4), hi(15), hi(26)], { uv: 2.4 });
    B.wall('container', hx0, hz0, hx0, hz1, 0, H, 0.3, [hi(5), hi(13)], { uv: 2.4 });
    B.wall('container', hx1, hz0, hx1, hz1, 0, H, 0.3, [hi(5), hi(13)], { uv: 2.4 });
    for (const [wx, wz, w, d] of [[X - 9, hz1, 2, 0.03], [X + 1, hz1, 2, 0.03], [X + 12, hz1, 2, 0.03], [X - 11, hz0, 2, 0.03], [X, hz0, 2, 0.03], [X + 11, hz0, 2, 0.03]]) B.box('glass', wx, 5.0, wz, w, 0.8, d, 0, { collide: false });
    // roof with trusses and hanging lamps
    B.box('metalDark', X, H + 0.15, (hz0 + hz1) / 2, 31, 0.3, 19, 0, { uv: 4 });
    for (let i = 0; i < 6; i++) { const tx = hx0 + 2.5 + i * 5; B.box('metalDark', tx, H - 0.35, (hz0 + hz1) / 2, 0.2, 0.5, 18, 0, { collide: false }); }
    for (const [lx, lz] of [[-9, -12], [0, -12], [9, -12], [-9, -5], [0, -5], [9, -5]]) B.box('lamp', X + lx, H - 0.7, Z + lz, 1.4, 0.06, 0.3, 0, { collide: false });
    this.depotLights = [[X - 6, -6], [X + 7, -6], [X, -13]].map(([lx, lz]) => { const L = new THREE.PointLight(0xffd9a0, 18, 22, 1.6); L.position.set(lx, H - 1, Z + lz); L.visible = false; this.scene.add(L); return L; });   // switched on by the depot mission only
    // the door: a frame, the door panel itself is the mission's (it gets blown)
    S.depotDoor = { x: hx0 + 6, y: 0, z: hz1, ox: 0, oz: 1, w: 1.3, h: 2.3 };
    B.box('metalDark', hx0 + 6, 2.38, hz1, 1.5, 0.16, 0.4, 0, { collide: false });
    // interior: the armoury cage in the north-west corner (fence + door gap), weapon tables inside
    const cx0 = hx0 + 0.2, cx1 = hx0 + 9, cz0 = hz0 + 0.2, cz1 = hz0 + 7;
    B.wall('metalDark', cx0, cz1, cx1, cz1, 0, 2.6, 0.06, [{ at: 6.5, w: 1.4, h: 2.3 }], { uv: 1 });
    B.wall('metalDark', cx1, cz0, cx1, cz1, 0, 2.6, 0.06, [], { uv: 1 });
    for (let i = 0; i < 12; i++) B.box('black', cx0 + 0.4 + i * 0.75, 1.3, cz1 + 0.04, 0.03, 2.5, 0.03, 0, { collide: false });
    S.depotWeapons = [];
    for (const [tx, tz, id] of [[cx0 + 2.0, cz0 + 1.4, 'tavor'], [cx0 + 4.6, cz0 + 1.4, 'dmr'], [cx0 + 7.2, cz0 + 1.4, 'carbine']]) {
      B.box('wood', tx, 0.85, tz, 2.0, 0.08, 0.9, 0, { uv: 1 }); for (const [a, b] of [[-0.9, -0.38], [0.9, -0.38], [-0.9, 0.38], [0.9, 0.38]]) B.box('metalDark', tx + a, 0.42, tz + b, 0.06, 0.84, 0.06, 0, { collide: false });
      B.physics.add(tx, 0.45, tz, 1.0, 0.45, 0.45, 0, { mat: 'wood' });
      S.depotWeapons.push({ x: tx, z: tz, y: 0.9, id });
    }
    // gun racks on the cage's back wall (decor) and ammo crates inside
    for (let i = 0; i < 3; i++) { const rx = cx0 + 1.5 + i * 3; B.box('wood', rx, 1.0, cz0 + 0.25, 2.2, 0.08, 0.3, 0, { collide: false }); B.box('wood', rx, 1.8, cz0 + 0.25, 2.2, 0.08, 0.3, 0, { collide: false }); for (let k = 0; k < 6; k++) B.box('black', rx - 0.9 + k * 0.36, 1.4, cz0 + 0.32, 0.06, 1.0, 0.05, 0.12, { collide: false }); }
    S.depotAmmo = [{ x: cx0 + 2, z: cz1 - 1.0 }, { x: hx1 - 3, z: hz1 - 2.5 }];
    for (const a of S.depotAmmo) P.ammoBoxes(B, a.x, a.z, 0);
    // office in the north-east corner
    const ox0 = hx1 - 8, oz1 = hz0 + 6;
    B.wall('plasterW', ox0, hz0 + 0.2, ox0, oz1, 0, 3.0, 0.15, [{ at: 4, w: 1.0, h: 2.1 }]);
    B.wall('plasterW', ox0, oz1, hx1 - 0.2, oz1, 0, 3.0, 0.15, [{ at: 3.5, w: 1.2, h: 0.9, sill: 1.0, frame: 'metalDark' }]);
    B.box('wood', hx1 - 4, 0.75, hz0 + 2.5, 2.2, 0.06, 1.0, 0, { uv: 1 }); B.physics.add(hx1 - 4, 0.38, hz0 + 2.5, 1.1, 0.38, 0.5, 0, { mat: 'wood' });
    B.box('screen', hx1 - 4, 1.05, hz0 + 2.2, 0.6, 0.38, 0.04, 0, { collide: false }); B.box('map', hx1 - 0.3, 1.8, hz0 + 3, 0.04, 1.2, 1.8, 0, { collide: false });
    // shelving rows across the hall (cover), loaded with crates
    for (const rz of [hz0 + 9.5, hz0 + 13.2]) for (const [r0, r1] of [[hx0 + 3, hx0 + 11], [hx0 + 14, hx1 - 3]]) {
      const L = r1 - r0, mx = (r0 + r1) / 2;
      for (let i = 0; i <= Math.round(L / 2.5); i++) for (const k of [-0.45, 0.45]) B.box('yellow', r0 + i * (L / Math.round(L / 2.5)), 1.4, rz + k, 0.08, 2.8, 0.08, 0, { collide: false });
      for (const y of [0.15, 1.2, 2.25]) B.box('metal', mx, y, rz, L, 0.06, 1.0, 0, { collide: false, uv: 1 });
      B.physics.add(mx, 1.4, rz, L / 2, 1.4, 0.5, 0, { mat: 'metal', pen: 0.3 });
      for (let i = 0; i < L / 1.1; i++) for (const y of [0.18, 1.23, 2.28]) if (Math.sin(i * 7.1 + y * 13 + rz) > -0.3) B.box(Math.sin(i * 3 + y) > 0.2 ? 'wood' : 'olive', r0 + 0.6 + i * 1.1, y + 0.3, rz + Math.sin(i + y) * 0.1, 0.9, 0.6, 0.75, Math.sin(i * 5) * 0.1, { collide: false, uv: 1 });
    }
    // the ammunition cache: the mission blows it up
    S.depotCache = { x: X + 5, z: hz1 - 3.2 };
    for (let i = 0; i < 8; i++) P.crate(B, S.depotCache.x - 2.4 + (i % 4) * 1.3, S.depotCache.z - 0.5 + Math.floor(i / 4) * 0.95, 1, 0, 0);
    for (let i = 0; i < 4; i++) P.crate(B, S.depotCache.x - 1.8 + i * 1.3, S.depotCache.z, 0.9, 0.05, 0.8);
    for (let i = 0; i < 4; i++) B.box('red', S.depotCache.x - 2.4 + i * 1.3, 0.55, S.depotCache.z + 0.95, 0.5, 0.25, 0.02, 0, { collide: false });
    for (let i = 0; i < 5; i++) P.barrel(B, hx1 - 1.2, hz1 - 6 - i * 0.75, i % 2 ? 'olive' : 'red');
    // the yard: trucks, containers, pallets, barrels, sandbags - cover all the way from the gate to the door
    this.cars.push({ t: 'civcar', x: X - 20, z: Z + 12, yaw: 0.4 + Math.PI / 2, color: 0xe6e3da }, { t: 'jeep', x: X + 18, z: Z + 20, yaw: -0.3 + Math.PI / 2, color: 0xa48d68 });
    P.container(B, X - 30, Z - 8, Math.PI / 2, 'containerG'); P.container(B, X - 30, Z + 2, Math.PI / 2, 'containerR');
    P.container(B, X + 28, Z + 6, 0.1, 'containerB'); P.container(B, X + 30, Z - 20, Math.PI / 2, 'container');
    for (const [px, pz] of [[X - 8, Z + 16], [X - 6, Z + 17.2], [X + 9, Z + 9], [X + 26, Z + 26], [X - 34, Z + 24], [X - 14, Z + 25]]) P.crate(B, px, pz, 1, Math.random() * 0.6);
    for (const [px, pz] of [[X + 10, Z + 22], [X + 10.8, Z + 22.6], [X - 24, Z - 22], [X - 23.2, Z - 21.4], [X + 36, Z - 6]]) P.barrel(B, px, pz, Math.random() < 0.5 ? 'olive' : 'red');
    P.sandbagWall(B, X - 4, Z + 7, X + 2, Z + 7, 3, 0); P.sandbagWall(B, X + 12, Z + 14, X + 16, Z + 12, 3, 0);
    P.generator(B, X - 17, Z - 3, 0.2); P.pallet(B, X + 21, Z + 2, 0.3); P.pallet(B, X + 22, Z + 3.5, 0.1);
    P.floodlight(B, X - 40, Z + 30, -0.8, this.lights); P.floodlight(B, X + 40, Z - 30, 2.4, this.lights);
    S.depotGate = { x: X, z: Z + WZ }; S.depotNorthGate = { x: X + 22, z: Z - WZ };
    S.depotStart = { x: X - 18, z: Z + WZ + 70, yaw: Math.atan2(18, -70) + Math.PI };
    S.depotExfil = { x: X - 60, z: Z + WZ + 40 };
    S.depotYard = [[X - 20, Z + 18], [X + 15, Z + 18], [X - 24, Z - 14], [X + 22, Z - 10], [X - 6, Z + 24], [X + 34, Z + 14], [X - 34, Z + 12]];
    S.depotInside = [[X - 4, Z - 2.5], [X + 10, Z - 6], [X - 8, Z - 11.5], [X + 8, Z - 11.5], [hx1 - 4, hz0 + 3.5], [hx0 + 4, hz0 + 4], [X + 1, Z - 15.5]];
    S.depotRect = { x0: hx0, x1: hx1, z0: hz0, z1: hz1 };
  }
  // rocks, shrubs and grass scattered on the terrain (instanced)
  scatter(quality) {
    const S = this.scene, r = rng(99);
    const nRock = { low: 500, medium: 900, high: 1400, ultra: 2000 }[quality] || 900;
    const nBush = { low: 700, medium: 1400, high: 2400, ultra: 3600 }[quality] || 1400;
    const nGrass = { low: 1500, medium: 4000, high: 8000, ultra: 14000 }[quality] || 4000;
    const avoid = (x, z) => (Math.abs(x) < 156 && z > -136 && z < 141) || (Math.abs(x - PLACES.city.x) < PLACES.city.hx + 8 && Math.abs(z - PLACES.city.z) < PLACES.city.hz + 8) || Math.hypot(x - PLACES.village.x, z - PLACES.village.z) < 112 || Math.hypot(x - PLACES.ridge.x, z - PLACES.ridge.z) < 9 || (Math.abs(x - PLACES.depot.x) < 60 && Math.abs(z - PLACES.depot.z) < 50) || (Math.abs(x - PLACES.airstrip.x) < PLACES.airstrip.len / 2 + 30 && Math.abs(z - PLACES.airstrip.z) < 30) || (Math.abs(x - PLACES.airstrip.x + PLACES.airstrip.len / 2 - 40) < 40 && z > PLACES.airstrip.z && z < PLACES.airstrip.z + 100) || (x > -26 && x < -12 && z > 70 && z < PLACES.airstrip.z) || (Math.abs(x - PLACES.camp.x) < 45 && Math.abs(z - PLACES.camp.z) < 40) || (Math.abs(x - PLACES.radar.x) < 45 && Math.abs(z - PLACES.radar.z) < 40);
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
      if ((Math.abs(x) < 86 && Math.abs(z) < 76) || Math.hypot(x - PLACES.village.x, z - PLACES.village.z) < 100 || (Math.abs(x - PLACES.city.x) < PLACES.city.hx + 4 && Math.abs(z - PLACES.city.z) < PLACES.city.hz + 4)) continue;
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
