// The Windmere Sanctum: the home of the Sky Orders on Windmere Heights. One set, two eras:
//  - 'intact' (the prologue, a hundred years ago): white towers, slate-blue roofs, saffron banners, singing wind chimes,
//    a bison stable and a melon garden;
//  - 'ruined' (the present): broken walls, a snapped tower, rubble and moss, and a small memorial where the Elder fell.
// Also holds the props the story uses there: the chime targets (air training), the flight rings and the fire of the attack.
import * as THREE from 'three';
import { PLACES } from './layout.js';
import { boxGeo, cylGeo as cylRaw, mergeStatic } from './village.js';
// cylinders with flat, evenly tiled caps (the caps of the plain version get squashed texture coordinates, which turns
// the stone's normal map black on the terraces)
function cylGeo(rt, rb, h, seg, tile = 2, open = false) {
  const g = cylRaw(rt, rb, h, seg, tile, open), uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) > 0.99) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
  return g;
}
import { rand, mulberry32 } from '../core/util.js';
import { cloudBank } from './clouds.js';
import { floatingRock } from './floatrock.js';

const _v = new THREE.Vector3();

export class Sanctum {
  constructor(game) {
    this.game = game; const S = PLACES.sanctum, T = game.terrain, M = game.village.M;
    this.c = new THREE.Vector3(S.x, 0, S.z);
    // it floats high above Windmere Heights on an island of rock (no mountain under it)
    const base = PLACES.highland.h + S.rise;
    this.base = base; const B = base, col = game.collision;
    this.root = new THREE.Group(); this.root.position.set(S.x, 0, S.z); game.scene.add(this.root);
    // the Sanctum stands above the clouds: banks of cloud drift around the spire below the terraces
    cloudBank(game.scene, S.x, S.z, 40, 110, B - 40, B - 12, 30, 3);
    // materials: the village's (same shaders), and weathered copies for the ruins
    const stone = M.stone, plaster = M.plaster, roof = M.roofBlue, wood = M.beam;
    const oldStone = stone.clone(); oldStone.color.setHex(0x8f8c82);
    const oldPlaster = plaster.clone(); oldPlaster.color.setHex(0x9a958a);
    const moss = new THREE.MeshStandardMaterial({ color: 0x4d6b34, roughness: 1 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x14100c, roughness: 1 });
    const gold = new THREE.MeshStandardMaterial({ color: 0xd8a640, metalness: 0.8, roughness: 0.35 });
    const saffron = new THREE.MeshStandardMaterial({ color: 0xe8901c, roughness: 0.9, side: THREE.DoubleSide });
    const hay = new THREE.MeshStandardMaterial({ color: 0xc9a650, roughness: 1 });
    this.mats = { stone, plaster, oldStone, oldPlaster };
    const common = new THREE.Group(), intact = new THREE.Group(), ruin = new THREE.Group();
    for (const g of [common, intact, ruin]) this.root.add(g);
    this.intactG = intact; this.ruinG = ruin;
    const add = (grp, geo, mat, x, y, z, ry = 0, shadow = true) => { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.y = ry; m.castShadow = shadow; m.receiveShadow = true; grp.add(m); return m; };

    // ---- three stone terraces (each a step of 45 cm, so you can walk up) ----
    const tiers = [[25, B + 0.45], [16, B + 0.9], [9.5, B + 1.35]];
    for (const [r, top] of tiers) {
      add(common, cylGeo(r, r + 0.3, 5, 24, 3), stone, 0, top - 2.5, 0, 0, false);
      add(common, cylGeo(r + 0.05, r + 0.05, 0.12, 24, 3), oldStone, 0, top - 0.04, 0, 0, false);
      col.addCircle(S.x, S.z, r - 0.4, top - 6, top, 'sanctum');
    }
    this.top = tiers.map((t) => t[1]);
    const T1 = tiers[0][1], T3 = tiers[2][1];

    // ---- the tower of the winds ----
    const TH = 20, TWX = 1.3, TWY = 1.75, n0i = intact.children.length, n0r = ruin.children.length;   // (built at the old size, then scaled up: a far mightier tower)
    add(intact, cylGeo(3.2, 3.6, TH, 20, 2.5), plaster, 0, T3 + TH / 2, 0);
    for (const h of [4.5, 9, 15]) add(intact, new THREE.TorusGeometry(3.45, 0.18, 6, 28), stone, 0, T3 + h, 0).rotation.x = Math.PI / 2;
    add(intact, cylGeo(4.7, 4.7, 0.35, 24, 2), stone, 0, T3 + 9.2, 0); add(intact, cylGeo(4.9, 4.9, 0.4, 24, 2), stone, 0, T3 + TH - 0.1, 0);
    add(intact, new THREE.ConeGeometry(6, 8, 20), roof, 0, T3 + TH + 3.9, 0);
    add(intact, new THREE.CylinderGeometry(0.08, 0.12, 3, 6), gold, 0, T3 + TH + 8.8, 0);
    add(intact, new THREE.SphereGeometry(0.4, 12, 8), gold, 0, T3 + TH + 10.4, 0);
    for (let i = 0; i < 6; i++) { const a = i / 6 * Math.PI * 2 + 0.5; add(intact, boxGeo(0.7, 1.4, 0.3), dark, Math.sin(a) * 3.35, T3 + 6.5, Math.cos(a) * 3.35, a, false); add(intact, boxGeo(0.6, 1.1, 0.3), dark, Math.sin(a + 0.5) * 3.15, T3 + 11, Math.cos(a + 0.5) * 3.15, a + 0.5, false); }
    add(intact, boxGeo(1.6, 2.6, 0.4), dark, 0, T3 + 1.3, 3.45, 0, false);   // door, facing south
    // the ruined tower: snapped at a third of its height, jagged edge, moss at the foot
    { const g = cylGeo(3.3, 3.6, 5.2, 20, 2.5, true), p = g.attributes.position, rr = mulberry32(7);
      for (let i = 0; i < p.count; i++) if (p.getY(i) > 0) p.setY(i, p.getY(i) + rr() * 2.4 - 0.4); g.computeVertexNormals();
      const m = add(ruin, g, oldPlaster, 0, T3 + 2.6, 0); m.material = oldPlaster; oldPlaster.side = THREE.DoubleSide; }
    add(ruin, boxGeo(1.6, 2.6, 0.4), dark, 0, T3 + 1.3, 3.45, 0, false);
    { const regroup = (grp, n0, sy) => { const tw = new THREE.Group(); tw.position.y = T3; tw.scale.set(TWX, sy, TWX); for (const m of grp.children.slice(n0)) { m.position.y -= T3; tw.add(m); } grp.add(tw); };
      regroup(intact, n0i, TWY); regroup(ruin, n0r, 2.1); }   // the ruin: a much taller broken stump
    col.addCircle(S.x, S.z, 3.55 * TWX, T3 - 0.2, T3 + TH * TWY, 'sanctum');
    this.towerTop = T3 + TH * TWY;

    // ---- four halls: kitchen, dormitory, library, meditation hall ----
    this.halls = [];
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2, x = Math.sin(a) * 19, z = Math.cos(a) * 19, yaw = Math.atan2(-x, -z);
      const W = 7, H = 4.2, D = 6;
      add(common, boxGeo(W + 0.6, 0.5, D + 0.6), stone, x, T1 + 0.25, z, yaw);
      add(intact, boxGeo(W, H, D), plaster, x, T1 + 0.5 + H / 2, z, yaw);
      const rf = add(intact, new THREE.ConeGeometry(5.9, 3.2, 4), roof, x, T1 + 0.5 + H + 1.6, z, yaw + Math.PI / 4); rf.scale.set(1, 1, D / W);
      add(intact, boxGeo(0.4, 0.4, 0.4), gold, x, T1 + 0.5 + H + 3.3, z, yaw);
      const dx = Math.sin(yaw), dz = Math.cos(yaw);
      add(intact, boxGeo(1.4, 2.4, 0.2), dark, x + dx * (D / 2 + 0.05), T1 + 1.7, z + dz * (D / 2 + 0.05), yaw, false);
      // ruins: broken walls of uneven height, no roof
      for (const [lx, lz, w, d, h] of [[0, -D / 2 + 0.25, W, 0.5, 2.6], [-W / 2 + 0.25, 0, 0.5, D, 1.7], [W / 2 - 0.25, 0.6, 0.5, D - 1.2, 3.1], [-1.9, D / 2 - 0.25, 3.2, 0.5, 1.2]]) {
        const wx = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), wz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw);
        add(ruin, boxGeo(w, h, d), oldPlaster, wx, T1 + 0.5 + h / 2, wz, yaw);
      }
      col.addBox(S.x + x, S.z + z, W / 2, D / 2, yaw, T1, T1 + 0.5 + H, 'sanctum');
      this.halls.push({ x, z, yaw, door: new THREE.Vector3(S.x + x + dx * (D / 2 + 1.4), 0, S.z + z + dz * (D / 2 + 1.4)), roofY: T1 + H + 1.5 });
    }

    // ---- the gate of winds (south): two pillars and a stone ring ----
    for (const s of [-1, 1]) { add(common, cylGeo(0.75, 0.85, 6.4, 12, 2), stone, s * 3.9, T1 + 3.2, 24.3); col.addCircle(S.x + s * 3.9, S.z + 24.3, 0.85, T1 - 1, T1 + 6.4, 'sanctum'); }
    add(intact, new THREE.TorusGeometry(3.6, 0.32, 8, 40), stone, 0, T1 + 6.4, 24.3);
    { const t = add(ruin, new THREE.TorusGeometry(3.6, 0.32, 8, 40, Math.PI * 0.55), oldStone, 0, T1 + 6.4, 24.3); t.rotation.z = 0.2; }

    // ---- the bison stable (west) ----
    { const x = -19.5, z = 0;
      for (const [px, pz] of [[-3, -4], [3, -4], [-3, 4], [3, 4]]) { add(intact, cylGeo(0.18, 0.2, 4.2, 8, 1), wood, x + px, T1 + 2.1, z + pz); col.addCircle(S.x + x + px, S.z + z + pz, 0.25, T1, T1 + 4.2, 'sanctum'); }
      const r = add(intact, boxGeo(7.4, 0.3, 9.4), roof, x, T1 + 4.35, z); r.rotation.z = 0.12;
      for (let k = 0; k < 4; k++) add(intact, cylGeo(0.55, 0.55, 1.1, 10, 1), hay, x - 1.8 + (k % 2) * 0.9, T1 + 0.55, z - 3 + k * 0.7).rotation.z = Math.PI / 2;
      add(ruin, cylGeo(0.18, 0.2, 2.2, 8, 1), wood, x - 3, T1 + 1.1, z - 4); { const p = add(ruin, cylGeo(0.18, 0.2, 4, 8, 1), wood, x + 1, T1 + 0.25, z + 3); p.rotation.z = Math.PI / 2; } }
    this.stableSpot = new THREE.Vector3(S.x - 19.5, T1, S.z);

    // ---- rubble, moss and scorch marks (ruins) ----
    { const rr = mulberry32(31), geo = new THREE.DodecahedronGeometry(1, 0);
      for (let k = 0; k < 46; k++) { const a = rr() * 6.28, d = 4 + rr() * 20, s = 0.25 + rr() * 0.7, m = add(ruin, geo, rr() < 0.25 ? moss : oldStone, Math.sin(a) * d, (d < 9.5 ? T3 : d < 16 ? tiers[1][1] : T1) + s * 0.4, Math.cos(a) * d, rr() * 6, s > 0.6); m.scale.set(s * (0.8 + rr() * 0.6), s * 0.7, s); m.rotation.x = rr(); }
      for (let k = 0; k < 6; k++) { const a = rr() * 6.28, d = 6 + rr() * 14, p = add(ruin, cylGeo(0.5, 0.5, 2.5 + rr() * 2, 10, 2), oldStone, Math.sin(a) * d, T1 + 0.5, Math.cos(a) * d, rr() * 6); p.rotation.z = Math.PI / 2; }
      const scorch = new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.45, depthWrite: false, map: game.textures.get('scorch') });
      for (let k = 0; k < 7; k++) { const a = rr() * 6.28, d = rr() * 20, m = new THREE.Mesh(new THREE.PlaneGeometry(5, 5), scorch); m.rotation.x = -Math.PI / 2; m.position.set(Math.sin(a) * d, (d < 9.5 ? T3 : d < 16 ? tiers[1][1] : T1) + 0.03, Math.cos(a) * d); m.renderOrder = 1; this.root.add(m); (this.scorch ||= []).push(m); } }
    // the memorial: a stone at the tower door with the Elder's wind chime, softly glowing
    { const mx = 0, mz = 6.2;
      // Elder Sefa's grave: a rounded headstone with the wind sign, a low grassy mound before it, a ring of pebbles
      add(ruin, boxGeo(1.0, 1.25, 0.24), oldStone, mx, T3 + 0.62, mz);
      { const cg = new THREE.CylinderGeometry(0.5, 0.5, 0.24, 18, 1, false, 0, Math.PI); cg.rotateX(Math.PI / 2); cg.rotateZ(Math.PI / 2); add(ruin, cg, oldStone, mx, T3 + 1.245, mz); }
      { const sign = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.025, 6, 24, Math.PI * 1.6), new THREE.MeshStandardMaterial({ color: 0x6fa8d8, emissive: 0x2a5a88, emissiveIntensity: 0.6, roughness: 0.6 })); sign.position.set(mx, T3 + 0.85, mz + 0.125); ruin.add(sign); }
      const mound = add(ruin, new THREE.SphereGeometry(1, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), moss, mx, T3 - 0.02, mz + 1.15, 0, false); mound.scale.set(0.62, 0.32, 0.95);
      { const peb = new THREE.DodecahedronGeometry(0.09, 0); for (let k = 0; k < 16; k++) { const a = k / 16 * Math.PI * 2; add(ruin, peb, k % 3 ? oldStone : stone, mx + Math.cos(a) * 0.78, T3 + 0.04, mz + 1.15 + Math.sin(a) * 1.1, a, false); } }
      this.graveTop = T3 + 1.3;
      this.memorialMat = new THREE.MeshStandardMaterial({ color: 0xbfdfff, emissive: 0x6fb4ff, emissiveIntensity: 1.6, metalness: 0.6, roughness: 0.3 });
      const ch = this.memorial = new THREE.Group(); ch.position.set(mx, T3 + 1.62, mz + 0.05); this.root.add(ch);
      for (let k = 0; k < 4; k++) { const t = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, 0.28 + k * 0.06, 6), this.memorialMat); t.position.set(-0.12 + k * 0.08, -0.05 - k * 0.03, 0); ch.add(t); }
      this.memorialPos = new THREE.Vector3(S.x + mx, T3, S.z + mz); }

    // ---- banners (animated, intact only) ----
    this.banners = [];
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + Math.PI / 8, x = Math.sin(a) * 23.6, z = Math.cos(a) * 23.6;
      add(intact, cylGeo(0.07, 0.09, 7, 6, 1), wood, x, T1 + 3.5, z, 0, false);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 3.6, 1, 6), saffron); b.geometry.translate(0.58, -1.9, 0);
      b.position.set(S.x + x, T1 + 6.9, S.z + z); b.rotation.y = a; b.castShadow = true; game.scene.add(b); this.banners.push(b);
    }

    // ---- wind chimes: the targets of the morning drills ----
    this.chimes = []; this.targets = [];
    const post = cylGeo(0.06, 0.07, 2.6, 6, 1), bar = new THREE.BoxGeometry(1.1, 0.08, 0.08), tube = new THREE.CylinderGeometry(0.035, 0.035, 1, 8);
    for (let i = 0; i < 8; i++) {
      const a = i / 8 * Math.PI * 2 + Math.PI / 8, r = 12.5, x = Math.sin(a) * r, z = Math.cos(a) * r, y = tiers[1][1];
      const g = new THREE.Group(); g.position.set(S.x + x, y, S.z + z); g.rotation.y = a; game.scene.add(g);
      const mat = new THREE.MeshStandardMaterial({ color: 0xb8c4cc, metalness: 0.85, roughness: 0.3, emissive: 0x9fd8ff, emissiveIntensity: 0 });
      for (const s of [-0.5, 0.5]) { const p = new THREE.Mesh(post, wood); p.position.set(s, 1.3, 0); p.castShadow = true; g.add(p); }
      const cb = new THREE.Mesh(bar, wood); cb.position.y = 2.55; g.add(cb);
      const tubes = [];
      for (let k = 0; k < 5; k++) { const t = new THREE.Mesh(tube, mat), L = 0.55 + k * 0.1; t.scale.y = L; t.position.set(-0.36 + k * 0.18, 2.5 - L / 2, 0); g.add(t); tubes.push(t); }
      const C = { g, mat, tubes, lit: false, glow: 0, swing: 0, i };
      const tgt = { pos: g.position.clone(), center: g.position.clone().setY(y + 1.9), radius: 0.9, isChime: true,
        hit: (d, el, dir, k, src) => this._chimeHit(C, el, src) };
      C.tgt = tgt; this.chimes.push(C); this.targets.push(tgt); this.intactExtra = (this.intactExtra || []).concat(g);
    }

    // ---- the sky-melon garden (east, between the halls) ----
    this.melons = [];
    add(intact, boxGeo(5, 0.25, 7), dark, 20.5, T1 + 0.12, 0, 0, false);
    { const mg = new THREE.SphereGeometry(0.38, 14, 10), mm = new THREE.MeshStandardMaterial({ color: 0x7ab048, roughness: 0.55 }), leaf = new THREE.MeshStandardMaterial({ color: 0x3f7a2a, roughness: 0.9, side: THREE.DoubleSide });
      for (let k = 0; k < 6; k++) { const x = 19 + (k % 2) * 2.6, z = -2.6 + Math.floor(k / 2) * 2.6, m = new THREE.Mesh(mg, mm); m.scale.set(1, 0.85, 1.15); m.position.set(S.x + x, T1 + 0.55, S.z + z); m.castShadow = true; game.scene.add(m);
        const l = new THREE.Mesh(new THREE.CircleGeometry(0.5, 6), leaf); l.rotation.x = -Math.PI / 2; l.position.set(0, -0.3, 0); m.add(l);
        this.melons.push({ m, pos: m.position.clone(), taken: false, i: k }); } }

    // ---- flight rings (shown during the flight lesson) ----
    this.rings = [];
    const ringMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(1.3, 1.8, 2.6), transparent: true, opacity: 0.75, depthWrite: false, blending: THREE.AdditiveBlending });
    [[-40, 18, 30], [-62, 26, -18], [-20, 32, -60], [38, 26, -52], [58, 20, 12]].forEach(([x, y, z], i) => {
      const m = new THREE.Mesh(new THREE.TorusGeometry(5, 0.28, 8, 48), ringMat.clone()); m.position.set(S.x + x, B + y, S.z + z); m.visible = false; game.scene.add(m);
      this.rings.push({ m, pos: m.position, done: false, i });
    });

    // ---- the outer ring: a great lower terrace around everything, with towers and two-storey halls all the way round,
    // so the Sanctum is a whole city of the Sky Orders, not one courtyard ----
    const T0 = B, RO = 44; this.outer = [];
    add(common, cylGeo(RO, RO - 1.5, 6, 40, 3), stone, 0, T0 - 3, 0, 0, false);
    floatingRock(game.scene, game.terrain.tx, S.x, S.z, T0 - 5.5, RO - 1, 36, 3);
    add(common, cylGeo(RO + 0.05, RO + 0.05, 0.12, 40, 3), oldStone, 0, T0 - 0.04, 0, 0, false);
    col.addCircle(S.x, S.z, RO - 0.4, T0 - 30, T0, 'sanctum');
    // a low parapet along the rim, open at the south where the road comes up
    for (let i = 0; i < 64; i++) { const a = (i + 0.5) / 64 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.12) continue;
      add(common, boxGeo(3.6, 0.9, 0.5), stone, Math.sin(a) * (RO - 0.4), T0 + 0.45, Math.cos(a) * (RO - 0.4), a, false); }
    for (let i = 0; i < 12; i++) {
      const a = (i + 0.5) / 12 * Math.PI * 2, R = 35, x = Math.sin(a) * R, z = Math.cos(a) * R, yaw = Math.atan2(-x, -z);
      if (i % 2 === 0) {   // a slender tower with a blue spire and a saffron banner
        const h = 12 + (i % 4) * 2.5;
        add(common, cylGeo(2.6, 2.8, 0.5, 16, 2), stone, x, T0 + 0.25, z);
        add(intact, cylGeo(1.8, 2.1, h, 16, 2.5), plaster, x, T0 + 0.5 + h / 2, z);
        for (const k of [0.35, 0.7]) add(intact, new THREE.TorusGeometry(2.0, 0.13, 6, 20), stone, x, T0 + h * k, z).rotation.x = Math.PI / 2;
        add(intact, cylGeo(2.6, 2.6, 0.3, 16, 2), stone, x, T0 + 0.5 + h, z);
        add(intact, new THREE.ConeGeometry(3, 5.5, 16), roof, x, T0 + 0.5 + h + 2.9, z);
        add(intact, new THREE.SphereGeometry(0.26, 10, 8), gold, x, T0 + 0.5 + h + 5.9, z);
        add(intact, boxGeo(1.1, 2, 0.3), dark, x + Math.sin(yaw) * 1.95, T0 + 1.5, z + Math.cos(yaw) * 1.95, yaw, false);
        { const g = cylGeo(1.9, 2.1, 3.4, 16, 2.5, true), pp = g.attributes.position, rr = mulberry32(50 + i); for (let q = 0; q < pp.count; q++) if (pp.getY(q) > 0) pp.setY(q, pp.getY(q) + rr() * 1.8 - 0.3); g.computeVertexNormals(); add(ruin, g, oldPlaster, x, T0 + 2.2, z); }
        col.addCircle(S.x + x, S.z + z, 2.1, T0, T0 + h, 'sanctum');
        this.outer.push(new THREE.Vector3(S.x + x, T0 + h + 2, S.z + z));
      } else {             // a two-storey hall, its upper floor smaller, each with its own sweeping roof
        const W = 9, D = 7, H1 = 4, H2 = 3;
        add(common, boxGeo(W + 0.8, 0.5, D + 0.8), stone, x, T0 + 0.25, z, yaw);
        add(intact, boxGeo(W, H1, D), plaster, x, T0 + 0.5 + H1 / 2, z, yaw);
        { const r1 = add(intact, new THREE.ConeGeometry(7.4, 1.6, 4), roof, x, T0 + 0.5 + H1 + 0.6, z, yaw + Math.PI / 4); r1.scale.set(1, 1, D / W); }
        add(intact, boxGeo(W * 0.62, H2, D * 0.62), plaster, x, T0 + 0.5 + H1 + 1.2 + H2 / 2, z, yaw);
        { const r2 = add(intact, new THREE.ConeGeometry(5, 2.8, 4), roof, x, T0 + 0.5 + H1 + 1.2 + H2 + 1.4, z, yaw + Math.PI / 4); r2.scale.set(1, 1, D / W); }
        add(intact, boxGeo(0.35, 0.35, 0.35), gold, x, T0 + 0.5 + H1 + 1.2 + H2 + 2.9, z, yaw);
        add(intact, boxGeo(1.6, 2.6, 0.2), dark, x + Math.sin(yaw) * (D / 2 + 0.05), T0 + 1.8, z + Math.cos(yaw) * (D / 2 + 0.05), yaw, false);
        for (const [lx, lz, w, d, h] of [[0, -D / 2 + 0.25, W, 0.5, 2.2], [-W / 2 + 0.25, 0, 0.5, D, 1.4], [W / 2 - 0.25, 0.4, 0.5, D - 1, 2.8]]) {
          const wx = x + lx * Math.cos(yaw) + lz * Math.sin(yaw), wz = z - lx * Math.sin(yaw) + lz * Math.cos(yaw); add(ruin, boxGeo(w, h, d), oldPlaster, wx, T0 + 0.5 + h / 2, wz, yaw); }
        col.addBox(S.x + x, S.z + z, W / 2, D / 2, yaw, T0, T0 + 0.5 + H1 + H2 + 1.2, 'sanctum');
        this.outer.push(new THREE.Vector3(S.x + x, T0 + H1 + H2 + 2, S.z + z));
      }
    }
    // banners on tall poles all round the outer terrace
    for (let i = 0; i < 12; i++) { const a = i / 12 * Math.PI * 2, x = Math.sin(a) * 41, z = Math.cos(a) * 41;
      add(intact, cylGeo(0.08, 0.1, 9, 6, 1), wood, x, T0 + 4.5, z, 0, false);
      const b = new THREE.Mesh(new THREE.PlaneGeometry(1.2, 4.2, 1, 6), saffron); b.geometry.translate(0.62, -2.2, 0); b.position.set(S.x + x, T0 + 8.9, S.z + z); b.rotation.y = a; b.castShadow = true; game.scene.add(b); this.banners.push(b); }

    // ---- the great outer terrace: one step lower, out to 82 m - wide open lawns of stone where a bison can land, with
    // great towers and long halls around the rim (so the Sanctum is a true city in the sky) ----
    { const T00 = T0 - 0.45, R2 = 82;
      add(common, cylGeo(R2, R2 - 2, 7, 64, 3), stone, 0, T00 - 3.5, 0, 0, false);
      add(common, cylGeo(R2 + 0.05, R2 + 0.05, 0.12, 64, 3), oldStone, 0, T00 - 0.04, 0, 0, false);
      floatingRock(game.scene, game.terrain.tx, S.x, S.z, T00 - 6.5, R2 - 1, 58, 5);
      col.addCircle(S.x, S.z, R2 - 0.5, T00 - 40, T00, 'sanctum');
      for (let i = 0; i < 96; i++) { const a = (i + 0.5) / 96 * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.1) continue;
        add(common, boxGeo(5.2, 1.0, 0.6), stone, Math.sin(a) * (R2 - 0.5), T00 + 0.5, Math.cos(a) * (R2 - 0.5), a, false); }
      for (let i = 0; i < 16; i++) {
        const a = (i + 0.25) / 16 * Math.PI * 2, R = 74, x = Math.sin(a) * R, z = Math.cos(a) * R, yaw = Math.atan2(-x, -z);
        if (Math.abs(Math.atan2(Math.sin(a), Math.cos(a))) < 0.2) continue;   // the south stays open (the way up, and the view)
        if (i % 2 === 0) {   // a great tower: tall white walls, rings of stone, a steep blue spire, a golden finial
          const h = 20 + (i % 3) * 4, rw = 3.4;
          add(common, cylGeo(rw + 0.9, rw + 1.1, 0.6, 20, 2), stone, x, T00 + 0.3, z);
          add(intact, cylGeo(rw, rw + 0.4, h, 20, 2.5), plaster, x, T00 + 0.6 + h / 2, z);
          for (const k of [0.3, 0.6, 0.9]) add(intact, new THREE.TorusGeometry(rw + 0.25, 0.18, 6, 24), stone, x, T00 + h * k, z).rotation.x = Math.PI / 2;
          add(intact, cylGeo(rw + 1.1, rw + 1.1, 0.4, 20, 2), stone, x, T00 + 0.6 + h, z);
          add(intact, new THREE.ConeGeometry(rw + 1.6, 9, 20), roof, x, T00 + 0.6 + h + 4.7, z);
          add(intact, new THREE.SphereGeometry(0.4, 10, 8), gold, x, T00 + 0.6 + h + 9.6, z);
          add(intact, boxGeo(1.5, 2.8, 0.3), dark, x + Math.sin(yaw) * (rw + 0.25), T00 + 2, z + Math.cos(yaw) * (rw + 0.25), yaw, false);
          for (let w = 0; w < 4; w++) { const wa = yaw + (w - 1.5) * 0.7; add(intact, boxGeo(0.7, 1.3, 0.3), dark, x + Math.sin(wa) * (rw + 0.15), T00 + h * 0.72, z + Math.cos(wa) * (rw + 0.15), wa, false); }
          { const g = cylGeo(rw, rw + 0.4, 6, 20, 2.5, true), pp = g.attributes.position, rr = mulberry32(90 + i); for (let q = 0; q < pp.count; q++) if (pp.getY(q) > 0) pp.setY(q, pp.getY(q) + rr() * 3 - 0.5); g.computeVertexNormals(); add(ruin, g, oldPlaster, x, T00 + 3.6, z); }
          col.addCircle(S.x + x, S.z + z, rw + 0.4, T00, T00 + h, 'sanctum');
          this.outer.push(new THREE.Vector3(S.x + x, T00 + h + 2, S.z + z));
        } else {             // a long hall with a sweeping two-tier roof
          const W = 14, D = 8, H1 = 5;
          add(common, boxGeo(W + 1, 0.5, D + 1), stone, x, T00 + 0.25, z, yaw);
          add(intact, boxGeo(W, H1, D), plaster, x, T00 + 0.5 + H1 / 2, z, yaw);
          { const r1 = add(intact, new THREE.ConeGeometry(W * 0.78, 3.6, 4), roof, x, T00 + 0.5 + H1 + 1.6, z, yaw + Math.PI / 4); r1.scale.set(1, 1, D / W); }
          add(intact, boxGeo(2, 3, 0.2), dark, x + Math.sin(yaw) * (D / 2 + 0.05), T00 + 2, z + Math.cos(yaw) * (D / 2 + 0.05), yaw, false);
          for (const [lx, w, h] of [[-W / 2 + 0.3, 0.6, 2.4], [W / 2 - 0.3, 0.6, 3.2], [0, W * 0.6, 1.4]]) { const wx = x + lx * Math.cos(yaw), wz = z - lx * Math.sin(yaw); add(ruin, boxGeo(w, h, lx === 0 ? 0.6 : D), oldPlaster, wx, T00 + 0.5 + h / 2, wz, yaw); }
          col.addBox(S.x + x, S.z + z, W / 2, D / 2, yaw, T00, T00 + 0.5 + H1 + 3, 'sanctum');
          this.outer.push(new THREE.Vector3(S.x + x, T00 + H1 + 3, S.z + z));
        }
      }
      // saffron banners on tall poles round the great terrace
      for (let i = 0; i < 20; i++) { const a = (i + 0.5) / 20 * Math.PI * 2, x = Math.sin(a) * 60, z = Math.cos(a) * 60;
        add(intact, cylGeo(0.1, 0.12, 11, 6, 1), wood, x, T00 + 5.5, z, 0, false);
        const bn = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 5, 1, 6), saffron); bn.geometry.translate(0.72, -2.6, 0); bn.position.set(S.x + x, T00 + 10.9, S.z + z); bn.rotation.y = a; bn.castShadow = true; intact.add(bn); bn.position.sub(this.root.position); this.banners.push(bn); }
    }
    // fire of the attack: points on roofs and the tower where flames rise
    this.fires = [...this.halls.map((h) => new THREE.Vector3(S.x + h.x, h.roofY, S.z + h.z)), new THREE.Vector3(S.x, T3 + TH * TWY + 1, S.z), new THREE.Vector3(S.x - 19.5, T1 + 4, S.z), ...this.outer];
    this.burning = 0;

    for (const g of [common, intact, ruin]) mergeStatic(g);
    // named places for people and scenes (world positions, on the floor)
    const at = (x, z, y) => new THREE.Vector3(S.x + x, y, S.z + z);
    this.spots = {
      door: at(0, 5.6, T3), court: at(0, 8.4, T3), ring: at(0, 13.6, tiers[1][1]), gate: at(0, 22, T1), outside: at(0, 38, B), outerGate: at(0, 41, B),
      kitchen: this.halls[0].door.clone().setY(T1), dorm: this.halls[3].door.clone().setY(T1), library: this.halls[1].door.clone().setY(T1), stable: at(-15, 0, T1), garden: at(17.5, 0, T1),
      slope: at(0, 41, T0),   // the rim of the outer terrace (the soldiers climb up on ropes)
    };
    this.state = null; this.setState('ruined');
  }
  setState(s) {
    if (this.state === s) return; this.state = s; const ok = s === 'intact';
    this.intactG.visible = ok; this.ruinG.visible = !ok; this.memorial.visible = !ok; for (const m of this.scorch) m.visible = !ok;
    for (const b of this.banners) b.visible = ok; for (const c of this.chimes) c.g.visible = ok; for (const m of this.melons) m.m.visible = ok && !m.taken;
  }
  resetChimes() { for (const c of this.chimes) { c.lit = false; c.glow = 0; c.mat.emissiveIntensity = 0; } }
  _chimeHit(C, el, src) {
    if (this.state !== 'intact' || !src?.isPlayer) return;
    C.swing = 1; C.glow = 1;
    const g = this.game, f = [523, 587, 659, 784, 880, 988, 1047, 1175][C.i];
    g.audio._tone?.({ type: 'sine', f, dur: 1.6, vol: 0.12, pos: C.tgt.center }); g.audio._tone?.({ type: 'triangle', f: f * 1.5, dur: 1.1, vol: 0.05, pos: C.tgt.center, delay: 0.05 });
    if (el !== 'air' || C.lit) return;
    C.lit = true; g.particles.emit({ pos: C.tgt.center, count: 24, spread: 0.3, radial: 2.5, life: [0.5, 1], size: [0.25, 0.04], color: 0xcfeaff, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true, drag: 3 });
    g.quests.event('interact', { id: 'chime' });
  }
  showRings(on) { for (const r of this.rings) { r.m.visible = on && !r.done; if (!on) r.done = false; } }
  burn(k) { this.burning = k; if (k > 0) this._flames(); if (this.flameG) this.flameG.visible = k > 0.01; }
  // big living flames over each blaze: crossed sheets of animated fire (noise rising and licking upward, hot white at
  // the root, orange, then dark red tips), additive, swaying in the wind - plus a flickering light at the worst blazes.
  // All of them are ONE mesh (they were 99 separate ones, built the moment the attack began: the game froze there and
  // then ran heavy); it is built behind the loading screen (main.js _warmAll) and only switched on at night.
  _flames() {
    if (this.flameG) return;
    const g = this.game, lite = !!g.input?.isTouch, NP = lite ? 2 : 3, SX = 3, SY = 8;
    const mat = this.flameMat = new THREE.ShaderMaterial({
      uniforms: { uT: { value: 0 }, uK: { value: 0 }, uB: { value: 0 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
      vertexShader: `attribute vec3 aC; attribute vec2 aR; varying vec2 vU; uniform float uT; uniform float uB;
        void main(){ vU = uv; vec3 p = position; float h = uv.y; p.x += sin(uT * 2.3 + p.y * 0.9) * 0.35 * h * h;
          float s = 0.55 + 0.45 * min(1.0, uB * 1.4 - mod(aR.y, 5.0) * 0.08); p.x *= s; p.y *= s * (0.92 + 0.12 * sin(uT * 3.1 + aR.y * 1.7));
          vec3 w = aC + vec3(p.x * cos(aR.x), p.y, -p.x * sin(aR.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0); }`,
      fragmentShader: `varying vec2 vU; uniform float uT; uniform float uK;
        float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
        float fbm(vec2 p){ float v = 0.0, a = 0.5; for (int i = 0; i < ${lite ? 3 : 4}; i++) { v += a * n(p); p *= 2.07; a *= 0.5; } return v; }
        void main(){
          vec2 uv = vU; float y = uv.y, x = (uv.x - 0.5) * 2.0;
          float w = (1.0 - y) * 0.95 + 0.08;                    // the body narrows upward
          if (abs(x) - 0.405 * (0.4 + y) > w) discard;          // outside any flame: skip the costly noise
          float t = uT;
          float f = fbm(vec2(uv.x * 3.2, y * 2.2 - t * 1.9)) * 0.75 + ${lite ? 'n(vec2(uv.x * 7.0 + 3.0, y * 4.5 - t * 3.1)) * 0.32' : 'fbm(vec2(uv.x * 7.0 + 3.0, y * 4.5 - t * 3.1)) * 0.35'};
          float shape = smoothstep(w, w * 0.35, abs(x) + (f - 0.45) * 0.9 * (0.4 + y));
          float body = shape * smoothstep(1.0, 0.25, y + (f - 0.5) * 0.55) * smoothstep(0.0, 0.08, y);
          vec3 col = mix(vec3(1.0, 0.95, 0.7), vec3(1.0, 0.5, 0.12), smoothstep(0.05, 0.45, y + (0.5 - f) * 0.3));
          col = mix(col, vec3(0.55, 0.08, 0.02), smoothstep(0.45, 0.9, y));
          float a = body * uK${lite ? ' * 1.25' : ''};
          if (a < 0.01) discard;
          gl_FragColor = vec4(col * (1.6 - y * 0.6) * a, a);
        }` });
    const pos = [], uvs = [], aC = [], aR = [], idx = [];
    for (const [i, f] of this.fires.entries()) {
      const sz = i % 3 === 0 ? 1.25 : 1, H = 7.5 * sz, W = 5 * sz;
      for (let k = 0; k < NP; k++) {
        const cx = f.x + rand(-0.6, 0.6), cy = f.y + H * 0.42, cz = f.z + rand(-0.6, 0.6), yaw = k * Math.PI / NP + i, b = pos.length / 3;
        for (let r = 0; r <= SY; r++) for (let c = 0; c <= SX; c++) { const u = c / SX, v = r / SY; pos.push((u - 0.5) * W, (v - 0.5) * H, 0); uvs.push(u, v); aC.push(cx, cy, cz); aR.push(yaw, i * NP + k); }
        for (let r = 0; r < SY; r++) for (let c = 0; c < SX; c++) { const q = b + r * (SX + 1) + c; idx.push(q, q + 1, q + SX + 1, q + 1, q + SX + 2, q + SX + 1); }
      }
    }
    const geo = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
    geo.setAttribute('position', F(pos, 3)); geo.setAttribute('uv', F(uvs, 2)); geo.setAttribute('aC', F(aC, 3)); geo.setAttribute('aR', F(aR, 2)); geo.setIndex(idx);
    const m = this.flameG = new THREE.Mesh(geo, mat); m.name = 'flames'; m.frustumCulled = false; m.renderOrder = 3; m.visible = false; g.scene.add(m);
  }
  update(dt, t) {
    const g = this.game, p = g.player?.pos; if (!p) return;
    const near = Math.hypot(p.x - this.c.x, p.z - this.c.z) < 260; if (!near && !this.burning) { if (g.sky) g.sky.fireGlow = 0; return; }
    if (this.state === 'intact') {
      const w = g.sky?.cur?.wind || 0.3;
      for (let i = 0; i < this.banners.length; i++) { const b = this.banners[i]; b.rotation.x = Math.sin(t * 1.7 + i) * 0.12 * (0.5 + w); b.rotation.z = Math.sin(t * 1.1 + i * 2) * 0.05; }
      for (const C of this.chimes) {
        C.swing = Math.max(0, C.swing - dt * 0.6); C.glow = Math.max(C.lit ? 0.35 : 0, C.glow - dt * 1.2);
        C.mat.emissiveIntensity = C.glow * 2.2;
        C.tubes.forEach((tb, k) => { tb.rotation.z = Math.sin(t * (3 + k * 0.7) + k) * (0.04 + C.swing * 0.35); });
      }
    } else if (this.memorial.visible) { this.memorial.rotation.y += dt * 0.4; this.memorialMat.emissiveIntensity = 1.3 + Math.sin(t * 2) * 0.4; }
    for (const r of this.rings) if (r.m.visible) { r.m.rotation.y += dt * 0.6; r.m.material.opacity = 0.55 + Math.sin(t * 3 + r.i) * 0.2; }
    if (g.sky) { const e = g.cinema?.active ? g.camera.position : p, d = Math.hypot(e.x - this.c.x, e.z - this.c.z), want = this.burning * Math.max(0, Math.min(1, (160 - d) / 80)); g.sky.fireGlow = (g.sky.fireGlow || 0) + (want - (g.sky.fireGlow || 0)) * Math.min(1, dt * 1.5); }
    if (this.flameG) { const k = this.burning, U = this.flameMat.uniforms; this.flameG.visible = k > 0.01; U.uT.value = t; U.uB.value = k; U.uK.value += (Math.min(1, k * 1.3) - U.uK.value) * Math.min(1, dt * 0.8); }
    if (this.burning > 0 && dt > 0) {
      // sparks, glow and smoke: so many a second (never more because the frames are slow), full near you and thinner far
      // away - big soft smoke over 33 roofs at once was what weighed a phone down all through the night battle
      const P = g.particles, lite = !!g.input?.isTouch, cam = g.camera.position, R = (n, k) => { const x = n * k * dt; return (x | 0) + (Math.random() < x % 1 ? 1 : 0); };
      for (const f of this.fires) {
        const d = f.distanceTo(cam), k = this.burning * (lite ? (d < 28 ? 0.55 : d < 55 ? 0.25 : 0.1) : d < 70 ? 0.9 : 0.5);
        // the glow of each blaze (a soft halo of light over the flames) and embers swirling up in the heat
        for (let c = R(15, k); c > 0; c--) P.emit({ pos: _v.set(f.x + rand(-1, 1), f.y + rand(0, 1.2), f.z + rand(-1, 1)), count: 1, radius: 0.5, vel: _fv.set(0, 0.6, 0), life: [0.5, 0.9], size: [7, 9], color: 0xff7a28, intensity: 1.4, alpha: [lite ? 0.3 : 0.22, 0], sprite: 'glow', add: true, exact: true });
        for (let c = R(21, k); c > 0; c--) P.emit({ pos: _v.set(f.x + rand(-2.5, 2.5), f.y + rand(0, 2), f.z + rand(-2.5, 2.5)), count: 3, radius: 1.5, vel: _fv.set(rand(-1.5, 1.5), 5.5, rand(-1.5, 1.5)), velSpread: 2.2, life: [1.2, 2.6], size: [0.09, 0.02], color: 0xffc050, color1: 0xff5010, intensity: 3.5, alpha: [1, 0], sprite: 'glow', add: true, drag: 0.4, gravity: -0.6 });
        for (let c = R(48, k); c > 0; c--) P.emit({ pos: _v.set(f.x + rand(-2, 2), f.y + rand(-1, 0.5), f.z + rand(-2, 2)), count: 2, radius: 1.2, spread: 0.3, vel: _fv.set(0, 3, 0), life: [0.5, 1.1], size: [1.8, 0.4], color: 0xffc070, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -2 });
        for (let c = R(lite ? 7 : 18, k); c > 0; c--) P.emit({ pos: _v.set(f.x, f.y + 1.5, f.z), count: 1, radius: 1.5, vel: _fv.set(rand(-0.5, 0.5), 2.2, rand(-0.5, 0.5)), life: [2.5, 4], size: [2.5, 7], color: 0x1c1410, color1: 0x403630, alpha: [0.55, 0], sprite: 'smoke', drag: 0.5, gravity: -0.4 });
        for (let c = R(18, k); c > 0; c--) P.emit({ pos: f, count: 2, radius: 2, vel: _fv.set(0, 4, 0), life: [1, 2], size: [0.12, 0.03], color: 0xffa040, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, drag: 0.6, gravity: -1 });
      }
    }
  }
}
const _fv = new THREE.Vector3();
