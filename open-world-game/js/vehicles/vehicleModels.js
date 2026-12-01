// Procedural vehicle models. Each model faces +Z, origin on the ground at the vehicle center.
// Returns references to animated parts: wheels (spin/steer), driver door (opens), rotors, damage panels.
import * as THREE from 'three';
import { mergeGeometries, mergeVertices } from 'three/addons/utils/BufferGeometryUtils.js';
import { GeoBuilder } from '../world/geoBuilder.js';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { airlinerGeometry, JET_MAT, LIVERIES, FY } from '../world/airliner.js';
import { fighterGeometry, FIGHTER_MAT, FIGHTER_FY, afterburner } from './fighterModel.js';
import { cabinOf, seatTexture, brandMaterial, numberMaterial } from './carStyles.js';

export const shared = {
  tire: new THREE.MeshStandardMaterial({ color: 0x1a1a1a, roughness: 0.9 }),
  rim: new THREE.MeshStandardMaterial({ color: 0xbfc5ca, metalness: 0.8, roughness: 0.3 }),
  glass: new THREE.MeshStandardMaterial({ color: 0x1b2630, metalness: 0.25, roughness: 0.04, transparent: true, opacity: 0.55, envMapIntensity: 0.8 }),   // clear enough to see who is inside
  dark: new THREE.MeshStandardMaterial({ color: 0x202224, roughness: 0.7 }),
  chrome: new THREE.MeshStandardMaterial({ color: 0xdddddd, metalness: 0.9, roughness: 0.2 }),
  head: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff5d0, emissiveIntensity: 0.4 }),
  tail: new THREE.MeshStandardMaterial({ color: 0x8b0000, emissive: 0xff1a1a, emissiveIntensity: 0.3 }),
  seat: new THREE.MeshStandardMaterial({ color: 0x2b2b2b, roughness: 0.8 }),
  yellow: new THREE.MeshStandardMaterial({ color: 0xffd400, emissive: 0x332a00 }),
  red: new THREE.MeshStandardMaterial({ color: 0xff2020, emissive: 0x880000 }),
  blue: new THREE.MeshStandardMaterial({ color: 0x2050ff, emissive: 0x001088 }),
  white: new THREE.MeshStandardMaterial({ color: 0xffffff }),
  wheel: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.6, metalness: 0.35 }),
  lod: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.45, metalness: 0.35 }),
  cabin: new THREE.MeshStandardMaterial({ color: 0x232427, roughness: 0.75 }),            // dashboard / trim plastic
  leather: new THREE.MeshStandardMaterial({ color: 0x3a3632, roughness: 0.55 }),           // seats
  stitch: new THREE.MeshStandardMaterial({ color: 0x5a524a, roughness: 0.6 }),
  gauge: new THREE.MeshStandardMaterial({ color: 0x0c1014, emissive: 0x2a6fa8, emissiveIntensity: 0.6, roughness: 0.3 }),
  screen: new THREE.MeshStandardMaterial({ color: 0x0a0d12, emissive: 0x3a7bd5, emissiveIntensity: 0.45, roughness: 0.2 }),
};
// Car interior seen through the windows and the open door: dashboard with gauges and a screen, a steering wheel on
// its column (turns with the steering), front seats with headrests, rear bench, centre console with gear lever,
// rear-view mirror. Seats sit on the floor line (top of the lower body).
const _cabMats = new Map();
function cabMats(C) {
  const k = JSON.stringify(C);
  if (_cabMats.has(k)) return _cabMats.get(k);
  const M = {
    dash: new THREE.MeshStandardMaterial({ color: C.dash, roughness: 0.7 }),
    trim: new THREE.MeshStandardMaterial({ color: C.trim, roughness: 0.55, metalness: C.trim === 0xd9c38a ? 0.6 : 0.1 }),
    seat: new THREE.MeshStandardMaterial({ color: C.seat, roughness: C.seatTex === 'leather' || C.seatTex === 'quilted' ? 0.5 : 0.85, map: seatTexture(C.seatTex) }),
    accent: new THREE.MeshStandardMaterial({ color: C.accent, metalness: 0.7, roughness: 0.3 }),
    wood: C.wood ? new THREE.MeshStandardMaterial({ color: C.wood, roughness: 0.35, metalness: 0.05 }) : null,
    vent: new THREE.MeshStandardMaterial({ color: 0x0d0d0e, roughness: 0.6 }),
  };
  _cabMats.set(k, M); return M;
}
// Car interior seen through the windows and from the driver's seat: a themed dashboard (per model) with a live
// instrument cluster and centre screen (drawn while you drive), vents, glovebox, pedals, gear selector, seats in
// leather / fabric / alcantara, door cards, sun visors, mirror and a dome light; the steering wheel turns.
function carInterior(parts, body, o) {
  const { W, clear, lowH, cabZ, cabL, cabH, rear, prof, T } = o, y = clear + lowH, S = shared;
  const C = cabinOf(T || {}), M = cabMats(C);
  const fz = cabZ + cabL * 0.02;
  // heights: y = window sill (top of the body); hip = where the driver's hips sit; fl = the footwell floor
  const hip = parts.hip ? parts.hip.y : y - 0.3, fl = parts.notch ? parts.notch[2] : y - 0.02;
  // room under the glass at z (height above the sill): the windshield and rear window slope in
  const H = prof ? prof.top - y - 0.06 : cabH * 0.9;
  const room = (z) => !prof ? H : z > prof.fT ? H * Math.max(0, (prof.fB - z) / (prof.fB - prof.fT)) : z < prof.rT ? H * Math.max(0, (z - prof.rB) / (prof.rT - prof.rB)) : H;
  const top = y + H;   // highest point inside (under the roof lining)
  const sport = C.seatTex === 'alcantara' || C.wheel === 'sport';
  // front seats: pedestal on the floor, cushion at hip height, backrest + headrest kept under the roof
  const cush = Math.max(fl + 0.08, hip - 0.04);
  const bh = Math.max(0.3, Math.min(0.62, top - 0.24 - cush)), hr = Math.max(0.1, Math.min(0.18, top - 0.04 - cush - bh));
  for (const sx of [-1, 1]) {
    const x = sx * W * 0.22;
    if (cush - 0.12 > fl + 0.02) m(box(0.36, cush - 0.12 - fl, 0.36), M.dash, body, x, (fl + cush - 0.12) / 2, fz, false);   // seat base
    m(box(0.48, 0.12, 0.5), M.seat, body, x, cush - 0.06, fz + 0.02, false);                                 // cushion
    m(box(0.48, bh, 0.12), M.seat, body, x, cush + bh / 2, fz - 0.27, false).rotation.x = -0.14;              // backrest
    if (sport || C.cage) for (const bx of [-0.22, 0.22]) m(box(0.07, bh * 0.8, 0.16), M.seat, body, x + bx, cush + bh * 0.42, fz - 0.25, false).rotation.x = -0.14;   // bolsters
    m(box(0.26, hr, 0.09), M.seat, body, x, cush + bh + hr / 2 + 0.01, fz - 0.33, false);                     // headrest
    m(box(0.03, bh * 0.86, 0.125), M.trim, body, x, cush + bh / 2, fz - 0.265, false).rotation.x = -0.14;     // centre seam / stripe
  }
  if (rear) {
    // rear bench (on the raised floor over the rear axle)
    let rz = cabZ - cabL * 0.3, rb = 0.5, rh = 0.14;
    const need = () => 0.08 + rb + rh + 0.03;
    while (room(rz - 0.34) < need() && rz < fz - 0.8) rz += 0.03;
    if (room(rz - 0.34) < need()) { const k = Math.max(0.45, (room(rz - 0.34) - 0.11) / (rb + rh)); rb *= k; rh *= k; }
    m(box(W * 0.7, 0.12, 0.46), M.seat, body, 0, y + 0.02, rz, false);
    m(box(W * 0.7, rb, 0.12), M.seat, body, 0, y + 0.06 + rb / 2, rz - 0.26, false).rotation.x = -0.15;
    for (const sx of [-1, 0, 1]) m(box(0.2, rh, 0.08), M.seat, body, sx * W * 0.24, y + 0.08 + rb + rh / 2, rz - 0.3, false);
  }
  // dashboard: from below the sill up to just above it, its face towards the driver
  const dDepth = 0.4;
  let dFront = cabZ + cabL * 0.44 + 0.21;
  while (room(dFront) < 0.13 && dFront > cabZ + cabL * 0.3 + dDepth) dFront -= 0.02;
  if (parts.notch) dFront = Math.max(dFront, parts.notch[0] + 0.12);
  const dz = dFront - dDepth / 2, face = dz - dDepth / 2, dTop = y + 0.09, dBot = Math.max(fl + 0.25, y - 0.3);
  m(box(W * 0.86, dTop - dBot, dDepth), M.dash, body, 0, (dTop + dBot) / 2, dz, false);
  m(box(W * 0.86, 0.04, dDepth * 0.75), M.dash, body, 0, dTop + 0.01, dz - 0.04, false).rotation.x = 0.2;   // soft top
  m(box(W * 0.8, 0.035, 0.02), M.wood || M.trim, body, 0, y - 0.07, face - 0.005, false);                   // trim strip across the dash
  // instrument cluster behind the wheel: its own plane so the live display can be drawn on it
  const cy = y + 0.02;
  if (C.cluster !== 'none') {
    m(box(0.4, 0.03, 0.14), M.dash, body, W * 0.22, cy + 0.085, face + 0.03, false);                         // hood over the gauges
    const cl = new THREE.Mesh(new THREE.PlaneGeometry(0.34, 0.13), new THREE.MeshBasicMaterial({ color: 0x10161c }));
    cl.position.set(W * 0.22, cy, face - 0.012); cl.rotation.set(0.3, Math.PI, 0); body.add(cl);
    parts.cluster = cl;
  }
  // centre screen (or a classic radio)
  if (C.screen !== 'none') {
    const [sw, sh] = C.screen === 'portrait' ? [0.27, 0.34] : C.screen === 'wide' ? [0.36, 0.15] : [0.22, 0.13];
    const sy = C.screen === 'portrait' ? y - 0.02 : y - 0.01;
    m(box(sw + 0.025, sh + 0.025, 0.02), S.dark, body, 0, sy, face - 0.004, false).rotation.x = 0.25;
    const sc = new THREE.Mesh(new THREE.PlaneGeometry(sw, sh), new THREE.MeshBasicMaterial({ color: 0x0d1420 }));
    sc.position.set(0, sy, face - 0.016); sc.rotation.set(0.25, Math.PI, 0); body.add(sc);
    parts.screen = sc; parts.screenSize = [sw, sh];
  } else {
    m(box(0.2, 0.06, 0.02), M.accent, body, 0, y - 0.04, face - 0.01, false);                                // chrome radio
    for (const k of [-0.07, 0.07]) m(new THREE.CylinderGeometry(0.014, 0.014, 0.02, 10), S.chrome, body, k, y - 0.04, face - 0.025, false).rotation.x = Math.PI / 2;
  }
  // air vents: round on classic / sport dashes, slatted otherwise
  for (const vx of [-W * 0.36, W * 0.36, -0.08, 0.08]) {
    const vy = vx === -0.08 || vx === 0.08 ? y - 0.2 : y - 0.03;
    if (C.wheel === 'classic' || sport) { const v = m(new THREE.CylinderGeometry(0.035, 0.035, 0.02, 14), M.vent, body, vx, vy, face - 0.008, false); v.rotation.x = Math.PI / 2; m(new THREE.TorusGeometry(0.036, 0.006, 6, 16), M.accent, body, vx, vy, face - 0.018, false); }
    else { m(box(0.1, 0.04, 0.012), M.vent, body, vx, vy, face - 0.006, false); for (let i = -1; i <= 1; i++) m(box(0.09, 0.004, 0.006), M.accent, body, vx, vy + i * 0.012, face - 0.013, false); }
  }
  // glovebox seam + handle on the passenger side
  m(box(0.36, 0.004, 0.006), S.dark, body, -W * 0.22, y - 0.12, face - 0.004, false);
  m(box(0.06, 0.012, 0.012), M.accent, body, -W * 0.22, y - 0.09, face - 0.01, false);
  // centre console, gear selector (a stalk on the electric car), cup holders, start button
  const conTop = Math.min(hip + 0.06, y - 0.06);
  m(box(0.2, conTop - fl, Math.max(0.3, face - fz + 0.1)), M.dash, body, 0, (conTop + fl) / 2, (face + fz - 0.1) / 2, false);
  m(box(0.16, 0.012, Math.max(0.25, face - fz)), M.wood || M.trim, body, 0, conTop + 0.006, (face + fz) / 2, false);
  for (const k of [-0.04, 0.04]) m(new THREE.CylinderGeometry(0.03, 0.03, 0.012, 12), M.vent, body, k, conTop + 0.012, fz + 0.05, false);
  if (C.brand !== 'volta') {
    m(new THREE.CylinderGeometry(0.012, 0.012, 0.14, 6), S.chrome, body, 0, conTop + 0.07, fz + 0.22, false);
    m(C.wheel === 'race' ? box(0.04, 0.06, 0.04) : new THREE.SphereGeometry(0.03, 8, 6), C.wheel === 'classic' ? M.accent : S.dark, body, 0, conTop + 0.15, fz + 0.22, false);
  }
  m(new THREE.CylinderGeometry(0.016, 0.016, 0.01, 12), S.red, body, W * 0.08, y - 0.1, face - 0.01, false).rotation.x = Math.PI / 2;   // start button
  // pedals in the footwell (two for automatics / electric, three for the classic and the race car)
  const pz = Math.min(fz + 0.82, (parts.notch ? parts.notch[0] : face) - 0.08), py = fl + 0.12;
  const peds = C.wheel === 'classic' || C.wheel === 'race' ? [0.1, 0, -0.1] : [0.06, -0.06];
  for (const k of peds) { const pd = m(box(k === peds[peds.length - 1] && peds.length === 2 ? 0.09 : 0.06, 0.1, 0.012), M.accent, body, W * 0.22 - k, py, pz, false); pd.rotation.x = 0.5; }
  // door card trim, rear-view mirror, dome light, the driver's eyes
  for (const sx of [-1, 1]) { m(box(0.012, 0.04, cabL * 0.5), M.wood || M.trim, body, sx * (W / 2 - 0.08), y - 0.08, fz + 0.15, false); m(box(0.012, 0.05, 0.22), M.seat, body, sx * (W / 2 - 0.085), hip + 0.18, fz + 0.1, false); }
  { let mz = cabZ + cabL * 0.4; while (room(mz) < H * 0.82 && mz > cabZ) mz -= 0.02; m(box(0.22, 0.06, 0.02), S.dark, body, 0, y + Math.min(cabH * 0.78, room(mz) - 0.06), mz, false); }
  if (!T?.convertible) { const dl = m(box(0.16, 0.015, 0.08), new THREE.MeshStandardMaterial({ color: 0xfff4dc, emissive: 0xfff0d0, emissiveIntensity: 0.05 }), body, 0, y + H - 0.01, cabZ, false); parts.domeLight = dl; }
  parts.eye = new THREE.Vector3(W * 0.22, hip + 0.74, fz - 0.06);
  if (C.grab) for (const sx of [-1, 1]) m(box(0.03, 0.03, 0.2), M.accent, body, sx * W * 0.3, y + 0.05, face - 0.02, false);   // grab handles (off-road)
  if (C.cage) {   // race roll cage behind the seats
    for (const sx of [-1, 1]) m(box(0.04, top - fl, 0.04), M.accent, body, sx * W * 0.36, (top + fl) / 2, fz - 0.45, false);
    m(box(W * 0.72, 0.04, 0.04), M.accent, body, 0, top - 0.04, fz - 0.45, false);
  }
  // steering wheel on a column (a group, so it can turn and is not merged with the body), in reach of the driver
  const colZ = Math.min(fz + 0.5, face - 0.12), colY = Math.min(hip + 0.42, y + 0.02), colLen = Math.max(0.24, face - colZ + 0.05);
  const col = new THREE.Group(); col.position.set(W * 0.22, colY, colZ); col.rotation.x = -1.15; body.add(col);
  m(new THREE.CylinderGeometry(0.025, 0.03, colLen, 8), M.dash, col, 0, -colLen / 2, 0, false);
  const wheel = new THREE.Group(); col.add(wheel);
  const R = C.wheel === 'classic' ? 0.2 : C.wheel === 'race' ? 0.15 : 0.17, thick = C.wheel === 'sport' || C.wheel === 'race' ? 0.026 : C.wheel === 'classic' ? 0.012 : 0.02;
  const rimMat = C.wheel === 'classic' ? M.trim : S.cabin;
  if (C.wheel === 'race') {   // flat-bottom wheel with a red top marker and shift paddles
    const rim = m(new THREE.TorusGeometry(R, thick, 8, 24, Math.PI * 1.5), M.seat, wheel, 0, 0, 0, false); rim.rotation.set(Math.PI / 2, 0, -Math.PI * 0.25);
    m(box(R * 1.3, thick * 2, thick * 2), M.seat, wheel, 0, 0, -R * 0.72, false);
    m(box(0.025, 0.03, 0.03), S.red, wheel, 0, 0, R, false);
    for (const sx of [-1, 1]) m(box(0.03, 0.01, 0.09), M.accent, wheel, sx * 0.11, -0.04, 0.02, false);
  } else {
    m(new THREE.TorusGeometry(R, thick, 8, 28), rimMat, wheel, 0, 0, 0, false).rotation.x = Math.PI / 2;
    if (C.wheel === 'sport') m(box(0.025, 0.01, 0.03), S.red, wheel, 0, 0.005, R, false);
  }
  const spokes = C.wheel === 'classic' ? [0, Math.PI * 2 / 3, Math.PI * 4 / 3] : [Math.PI / 2, -Math.PI / 2, Math.PI];
  for (const a of spokes) { const sp = m(box(R * 0.9, 0.012, C.wheel === 'classic' ? 0.012 : 0.03), C.wheel === 'classic' ? S.chrome : S.cabin, wheel, Math.cos(a) * R * 0.5, 0, Math.sin(a) * R * 0.5, false); sp.rotation.y = -a; }
  m(new THREE.CylinderGeometry(0.05, 0.05, 0.04, 16), S.cabin, wheel, 0, 0.005, 0, false);
  m(new THREE.CylinderGeometry(0.03, 0.03, 0.005, 16), brandMaterial(C.brand), wheel, 0, 0.028, 0, false);   // emblem on the hub
  parts.steerWheel = wheel;
  parts.cabinStyle = C;
}
const box = (w, h, d) => new THREE.BoxGeometry(w, h, d);
const MIRROR_GEO = new THREE.SphereGeometry(1, 14, 10);
const MIRROR_MAT = new THREE.MeshStandardMaterial({ color: 0xb9c4cc, metalness: 1, roughness: 0.05 });
const LENS_MAT = new THREE.MeshStandardMaterial({ color: 0xffffff, metalness: 0.3, roughness: 0.02, transparent: true, opacity: 0.25, depthWrite: false });
const GLASS_ROOF = new THREE.MeshStandardMaterial({ color: 0x141a20, metalness: 0.6, roughness: 0.05, transparent: true, opacity: 0.82 });
const _two = new Map();
// Model-specific exterior: spare wheel and flares (off-road), roof rails and chrome (luxury), chrome bumpers and fins
// (classic), wing / splitter / numbers (race), charge port (electric), two-tone roof (city car); plus an opening boot
// lid and windscreen wipers on every ordinary car.
function styleExtras(T, parts, body, paint, d) {
  const { W, L, H, clear, lowH, r, wb, cabZ, cabL, cabH } = d, top = clear + lowH, S = shared, prof = parts.prof;
  if (T.jeep) {
    const sp = new THREE.Mesh(wheelGeo(r, 0.26, 'offroad'), S.wheel); sp.position.set(0, top - 0.02, -L / 2 - 0.16); sp.rotation.y = Math.PI / 2; sp.castShadow = true; body.add(sp);
    m(box(0.2, 0.12, 0.12), S.dark, body, 0, top - 0.02, -L / 2 - 0.04, false);
    for (const sx of [-1, 1]) for (const az of [wb / 2, -wb / 2]) m(box(0.14, 0.07, r * 2.3), S.dark, body, sx * (W / 2 + 0.02), r * 2 + 0.05, az, false);   // fender flares
    for (const sx of [-1, 1]) { m(box(0.05, 0.05, cabL * 0.95), S.dark, body, sx * W * 0.36, H + 0.06, cabZ, false); for (const k of [-0.4, 0, 0.4]) m(box(0.04, 0.06, 0.04), S.dark, body, sx * W * 0.36, H + 0.02, cabZ + k * cabL, false); }   // roof rails
    m(box(W * 1.02, 0.14, 0.14), S.dark, body, 0, clear + 0.22, L / 2 + 0.08, false);                       // steel bumper
    for (const sx of [-1, 1]) m(box(0.18, 0.04, wb * 0.6), S.dark, body, sx * (W / 2 + 0.08), clear + 0.12, 0, false);   // side steps
    const sn = m(new THREE.CylinderGeometry(0.05, 0.05, cabH + 0.3, 8), S.dark, body, -(W / 2 + 0.02), top + (cabH + 0.3) / 2 - 0.25, cabZ + cabL * 0.45, false);   // snorkel
    m(box(0.1, 0.08, 0.14), S.dark, body, -(W / 2 + 0.02), top + cabH + 0.03, cabZ + cabL * 0.45, false);
  }
  if (T.luxsuv) {
    for (const sx of [-1, 1]) {
      m(box(0.05, 0.05, cabL * 0.9), S.chrome, body, sx * W * 0.37, H + 0.05, cabZ, false);
      m(box(0.015, 0.025, cabL * 0.95), S.chrome, body, sx * (W / 2 + 0.005), top + 0.01, cabZ, false);       // chrome belt line
      m(box(0.16, 0.05, wb * 0.75), S.dark, body, sx * (W / 2 + 0.06), clear + 0.1, 0, false);               // running boards
      m(box(0.018, 0.03, wb * 0.72), S.chrome, body, sx * (W / 2 + 0.14), clear + 0.12, 0, false);
    }
  }
  if (T.classic) {
    for (const z of [L / 2 + 0.1, -L / 2 - 0.1]) { m(rbox(W * 1.02, 0.12, 0.14, 0.05), S.chrome, body, 0, clear + 0.24, z, true); for (const sx of [-0.35, 0.35]) m(rbox(0.1, 0.16, 0.12, 0.04), S.chrome, body, sx * W, clear + 0.3, z + Math.sign(z) * 0.06, false); }
    for (const sx of [-1, 1]) {
      const fin = m(box(0.08, 0.2, 0.9), paint, body, sx * (W / 2 - 0.08), top + 0.04, -L / 2 + 0.5, true); fin.rotation.x = -0.12;   // tail fins
      m(box(0.012, 0.03, L * 0.75), S.chrome, body, sx * (W / 2 + 0.01), clear + lowH * 0.55, 0, false);   // side chrome spear
    }
    m(box(0.03, 0.08, 0.16), S.chrome, body, 0, top + 0.03, L / 2 - 0.25, false);                           // bonnet ornament
  }
  if (T.race) {
    for (const sx of [-0.32, 0.32]) m(box(0.04, 0.32, 0.14), S.dark, body, sx * W, top + 0.12, -L / 2 + 0.3, false);
    m(box(W * 1.05, 0.04, 0.42), S.dark, body, 0, top + 0.3, -L / 2 + 0.25, true);                         // rear wing
    for (const sx of [-1, 1]) m(box(0.02, 0.18, 0.46), S.dark, body, sx * W * 0.52, top + 0.27, -L / 2 + 0.25, false);
    m(box(W * 1.04, 0.03, 0.3), S.dark, body, 0, clear + 0.02, L / 2 + 0.05, false);                       // splitter
    m(box(W * 0.9, 0.12, 0.25), S.dark, body, 0, clear + 0.08, -L / 2 + 0.05, false);                     // diffuser
    for (const sx of [-1, 1]) {
      m(box(0.04, lowH * 0.4, 0.5), S.dark, body, sx * (W / 2 + 0.002), clear + lowH * 0.45, -wb * 0.2, false);   // side intakes
      const num = new THREE.Mesh(new THREE.CircleGeometry(0.24, 24), numberMaterial(T.raceNo || 7)); num.position.set(sx * (W / 2 + 0.03), clear + lowH * 0.55, 0.15); num.rotation.y = sx * Math.PI / 2; body.add(num);
    }
    for (const k of [-0.15, 0.15]) m(box(0.12, 0.01, 0.35), S.dark, body, k, top + 0.005, L * 0.28, false);   // bonnet vents
    m(box(0.2, 0.12, 0.4), S.dark, body, 0, H + 0.04, cabZ, false);                                         // roof air scoop
    m(box(0.06, 0.06, 0.1), S.red, body, 0, clear + 0.15, L / 2 + 0.16, false);                             // tow hook
  }
  if (T.electric) {
    m(box(0.012, 0.12, 0.12), S.dark, body, W / 2 + 0.002, clear + lowH * 0.7, -L / 2 + 0.55, false);     // charge port flap
  }
  if (T.roofColor != null && prof) {   // two-tone: a contrasting roof cap
    let mat = _two.get(T.roofColor); if (!mat) _two.set(T.roofColor, mat = new THREE.MeshStandardMaterial({ color: T.roofColor, roughness: 0.4 }));
    m(box(W * 0.74, 0.03, (prof.fT - prof.rT) * 0.96), mat, body, 0, prof.top + 0.05, (prof.fT + prof.rT) / 2, false);
  }
  // opening boot lid over a dark load space (not on vans, pickups and the off-roader with its spare wheel)
  if (!T.van && !T.pickup && !T.jeep) {
    const zf = prof ? prof.rB - 0.04 : cabZ - cabL / 2 - 0.05, zr = -L / 2 + 0.22, len = zf - zr;
    if (len > 0.3) {
      m(box(W * 0.72, 0.02, len * 0.9), S.dark, body, 0, top - 0.005, (zf + zr) / 2, false);
      const hinge = new THREE.Group(); hinge.position.set(0, top + 0.012, zf); body.add(hinge);
      m(box(W * 0.78, 0.03, len), paint, hinge, 0, 0, -len / 2, false);
      parts.trunk = hinge;
    }
  }
  // windscreen wipers: two arms lying on the glass, parked at its foot; they sweep up the glass in the rain
  if (prof && !T.convertible) {
    const n = new THREE.Vector3(0, prof.fB - prof.fT, prof.top - prof.base).normalize();
    parts.wipers = [];
    for (const px of [W * 0.3, -0.02]) {
      const g = new THREE.Group(); g.position.set(px, prof.base + 0.03, prof.fB - 0.06); g.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), n); body.add(g);
      const arm = new THREE.Group(); g.add(arm);
      m(box(0.55, 0.012, 0.018), S.dark, arm, -0.275, 0.01, 0, false);
      m(new THREE.CylinderGeometry(0.02, 0.02, 0.03, 8), S.dark, arm, 0, 0.01, 0, false);
      parts.wipers.push(arm);
    }
  }
}

// rounded body panels (softer, car-like edges); the BufferGeometry stays indexed so parts can be merged
const rbox = (w, h, d, r) => { const g = new RoundedBoxGeometry(w, h, d, 3, Math.min(r, w / 2 - 0.01, h / 2 - 0.01, d / 2 - 0.01)); return g.index ? g : mergeVertices(g); };
const archCache = new Map();
// half-ring over a wheel (dark plastic arch)
const ARCH = (r) => { const k = r.toFixed(2); if (!archCache.has(k)) archCache.set(k, new THREE.TorusGeometry(r + 0.06, 0.055, 6, 14, Math.PI)); return archCache.get(k); };

function m(geo, mat, parent, x, y, z, cast = true) {
  const o = new THREE.Mesh(geo, mat);
  o.position.set(x, y, z); o.castShadow = cast; parent.add(o); return o;
}

const _rz = new THREE.Matrix4().makeRotationZ(Math.PI / 2);
const wheelCache = new Map();
function wheelGeo(r, w, style = '') {
  if (style) return wheelGeoStyled(r, w, style);
  const k = r.toFixed(2) + '_' + w.toFixed(2);
  if (wheelCache.has(k)) return wheelCache.get(k);
  const b = new GeoBuilder();
  b.addGeometry(new THREE.CylinderGeometry(r, r, w, 16), _rz, 0x1a1a1a);
  b.addGeometry(new THREE.CylinderGeometry(r * 0.62, r * 0.62, w + 0.01, 14), _rz, 0x2a2d30);
  b.addGeometry(new THREE.CylinderGeometry(r * 0.6, r * 0.6, w + 0.02, 14, 1, true), _rz, 0xc9ced3);
  for (const sx of [-1, 1]) {
    // hub + five spokes on each face
    b.addGeometry(new THREE.CylinderGeometry(r * 0.16, r * 0.16, 0.02, 8), new THREE.Matrix4().multiplyMatrices(new THREE.Matrix4().makeTranslation(sx * (w / 2 + 0.005), 0, 0), _rz), 0xd5d9dd);
    for (let i = 0; i < 5; i++) {
      const a = (i / 5) * Math.PI * 2;
      const m4 = new THREE.Matrix4().makeRotationX(a).premultiply(new THREE.Matrix4().makeTranslation(sx * (w / 2 + 0.004), 0, 0));
      m4.multiply(new THREE.Matrix4().makeTranslation(0, r * 0.32, 0));
      b.addGeometry(new THREE.BoxGeometry(0.02, r * 0.5, r * 0.13), m4, 0xc9ced3);
    }
  }
  const g = b.build();
  wheelCache.set(k, g);
  return g;
}
// model-specific wheels: aero discs (electric), chunky off-road tyres, whitewalls with a chrome cap (classic),
// ten-spoke centre-lock (race), multi-spoke (luxury)
function wheelGeoStyled(r, w, style) {
  const k = style + r.toFixed(2) + '_' + w.toFixed(2);
  if (wheelCache.has(k)) return wheelCache.get(k);
  const b = new GeoBuilder();
  const face = (sx, d = 0) => new THREE.Matrix4().makeTranslation(sx * (w / 2 + d), 0, 0);
  const rot = (m4) => m4.multiply(_rz);
  const tyre = style === 'offroad' ? 0x161616 : 0x1a1a1a, rimR = style === 'offroad' ? 0.55 : style === 'classic' ? 0.58 : 0.68;
  b.addGeometry(new THREE.CylinderGeometry(r, r, w, 22), _rz, tyre);
  if (style === 'offroad') for (let i = 0; i < 18; i++) { const a = (i / 18) * Math.PI * 2; b.addGeometry(new THREE.BoxGeometry(w * 1.02, 0.05, r * 0.22), new THREE.Matrix4().makeRotationX(a).multiply(new THREE.Matrix4().makeTranslation(0, r - 0.01, 0)), 0x121212); }
  b.addGeometry(new THREE.CylinderGeometry(r * rimR, r * rimR, w + 0.01, 18), _rz, style === 'race' ? 0x2a2a2a : 0x2a2d30);
  for (const sx of [-1, 1]) {
    if (style === 'classic') {
      b.addGeometry(new THREE.RingGeometry(r * 0.62, r * 0.86, 24), rot(face(sx, 0.003)).multiply(new THREE.Matrix4().makeRotationX(sx * Math.PI / 2)), 0xf4f1e8);   // whitewall
      b.addGeometry(new THREE.SphereGeometry(r * 0.55, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), face(sx, -0.02).multiply(new THREE.Matrix4().makeRotationZ(-sx * Math.PI / 2)).multiply(new THREE.Matrix4().makeScale(1, 0.25, 1)), 0xe6e9ec);   // chrome dome cap
    } else if (style === 'aero') {
      b.addGeometry(new THREE.CylinderGeometry(r * 0.66, r * 0.66, 0.02, 24), rot(face(sx, 0.004)), 0x9aa0a6);
      for (let i = 0; i < 5; i++) { const a = (i / 5) * Math.PI * 2; b.addGeometry(new THREE.BoxGeometry(0.012, r * 0.5, r * 0.05), face(sx, 0.012).multiply(new THREE.Matrix4().makeRotationX(a)).multiply(new THREE.Matrix4().makeTranslation(0, r * 0.35, 0)), 0x3a3d40); }
    } else {
      const n = style === 'race' ? 10 : style === 'lux' ? 12 : style === 'offroad' ? 6 : 5, col = style === 'race' ? 0xc9a440 : style === 'offroad' ? 0x3a3c3e : 0xd0d4d8;
      for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2; b.addGeometry(new THREE.BoxGeometry(0.022, r * rimR * 0.92, r * (style === 'offroad' ? 0.2 : 0.08)), face(sx, 0.004).multiply(new THREE.Matrix4().makeRotationX(a)).multiply(new THREE.Matrix4().makeTranslation(0, r * rimR * 0.46, 0)), col); }
      b.addGeometry(new THREE.CylinderGeometry(r * 0.17, r * 0.17, 0.03, 10), rot(face(sx, 0.006)), style === 'race' ? 0xd61a10 : 0xd5d9dd);
    }
  }
  const g = b.build(); wheelCache.set(k, g); return g;
}
function wheel(parent, x, y, z, r, w, front, style = '') {
  const pivot = new THREE.Group(); pivot.position.set(x, y, z); parent.add(pivot);
  const spin = new THREE.Group(); pivot.add(spin);
  const mesh = new THREE.Mesh(wheelGeo(r, w, style), shared.wheel);
  mesh.castShadow = true; spin.add(mesh);
  return { pivot, spin, front };
}

// ---- sculpted car body -----------------------------------------------------------------------------------------
const TUCK = 0.16;   // how much the glasshouse leans in towards the roof (fraction of its half width)
const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// extrude a side profile (z forward, y up) across the car's width, centred, with rounded edges
function extrudeSide(shape, width, bevel, curveSeg = 10, steps = 1, bevelSeg = 3) {
  const depth = Math.max(0.02, width - bevel * 2);
  const g = new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: true, bevelThickness: bevel, bevelSize: bevel * 0.9, bevelSegments: bevelSeg, curveSegments: curveSeg, steps });
  g.translate(0, 0, -depth / 2);
  g.rotateY(-Math.PI / 2);   // profile x -> car z, extrusion -> car x
  return g;
}
function finish(g) { g.deleteAttribute('uv'); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2)); const out = mergeVertices(g); out.computeVertexNormals(); return out; }
// the lower shell: bumper-to-bumper side profile with the wheel openings cut into it
function carShell(T, W, L, clear, lowH, r, wb, sporty, notch) {
  const SH = T.shape || {};
  const bv = SH.bevel ?? 0.1, ins = bv * 0.9;   // the rounded edge grows the outline by ins, so draw it inset by that much
  const y0 = clear + ins, yT = clear + lowH - ins, zF = L / 2 - ins, zR = -L / 2 + ins, R = r + 0.08 + ins;
  const s = new THREE.Shape();
  const nose = SH.nose ?? (sporty ? 0.34 : 0.24), tail = SH.tail ?? (sporty ? 0.22 : 0.16), hoodDrop = SH.hoodDrop ?? (sporty ? 0.14 : T.van ? 0.04 : 0.08);
  s.moveTo(zR + 0.22, y0);
  const arch = (cz) => {   // over the wheel: an arc from the bottom line, over the top, back down
    const b = Math.asin(Math.min(0.99, Math.max(-0.99, (y0 - r) / R)));
    const a0 = Math.PI - b, a1 = b, n = 12;
    s.lineTo(cz + Math.cos(a0) * R, y0);
    for (let i = 0; i <= n; i++) { const a = a0 + (a1 - a0) * (i / n); s.lineTo(cz + Math.cos(a) * R, r + Math.sin(a) * R); }
  };
  arch(-wb / 2); arch(wb / 2);
  s.lineTo(zF - 0.24, y0);
  s.quadraticCurveTo(zF + 0.02, y0, zF, y0 + 0.2);                       // front bumper bottom
  const rake = SH.rake ?? (SH.bevel != null && SH.bevel < 0.05 ? 0.02 : 0.13);   // the face leans back (not a flat wall)
  s.lineTo(zF - rake, yT - nose);
  s.quadraticCurveTo(zF - rake - 0.02, yT - hoodDrop, zF - rake - 0.3, yT - hoodDrop * 0.85);   // rounded nose into the bonnet
  if (notch) {
    // the cabin is hollow: the bonnet runs to the dashboard, the body drops to the floor of the footwell, and rises
    // again behind the front seats (the door panels close the sides)
    const [zA, zB, fl] = notch;
    s.quadraticCurveTo(zA + (zF - zA) * 0.3, yT + 0.015, zA, yT);
    s.lineTo(zA, fl); s.lineTo(zB, fl); s.lineTo(zB, yT);
  } else s.quadraticCurveTo(zF * 0.25, yT + 0.015, 0, yT);                // bonnet rises to the windshield
  s.lineTo(zR + 0.35, yT - 0.01);                                         // boot lid
  s.quadraticCurveTo(zR + rake * 0.6 + 0.02, yT - 0.03, zR + rake * 0.6, yT - tail);   // rounded tail, leaning forward
  s.lineTo(zR, y0 + 0.2);
  s.quadraticCurveTo(zR + 0.02, y0, zR + 0.22, y0);
  const boxy = (SH.endRound ?? 1) < 0.03;
  const g = extrudeSide(s, W, bv, 12, boxy ? 1 : 6, boxy ? 3 : 5);
  const p = g.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const end = ss(0.72, 1.0, Math.abs(z) / (L / 2));                    // plan view: the corners round off
    const shoulder = ss(yT - 0.22, yT, y);                               // tucks in towards the top edge
    const sill = ss(y0 + 0.12, y0, y);                                   // and a little at the sill
    const mid = Math.sin(Math.PI * Math.min(1, Math.max(0, (y - y0) / (yT - y0))));   // sides bow out a little between sill and shoulder
    p.setX(i, x * (1 - (SH.endRound ?? 0.11) * end * end - (SH.shoulder ?? 0.05) * shoulder - 0.035 * sill + (boxy ? 0 : 0.012 * mid)));
    if (!boxy && y > yT - 0.3) p.setY(i, y + 0.04 * ss(yT - 0.3, yT, y) * (1 - Math.min(1, (x / (W / 2)) ** 2)));   // crowned bonnet and boot
  }
  return finish(g);
}
// glass cabin + roof + pillar geometry
function glassHouse(T, W, base, cabZ, cabL, cabH, sporty) {
  const SH = T.shape || {}, top = base + cabH * 0.93, Wg = W * (SH.glassW ?? 0.84);
  const fB = cabZ + cabL / 2 + (SH.ws ?? (sporty ? 0.35 : T.van ? 0.05 : 0.22));   // windshield foot (raked forward over the bonnet)
  const fT = cabZ + cabL * (SH.wsTop ?? (T.van ? 0.42 : sporty ? 0.16 : 0.26));       // roof front
  const rT = cabZ - cabL * (SH.rTop ?? (T.van ? 0.47 : sporty ? 0.3 : 0.3));         // roof rear
  const rB = cabZ - cabL / 2 - (SH.rFoot ?? (sporty ? 0.3 : T.van ? 0.0 : 0.1));       // rear window foot
  const s = new THREE.Shape();
  s.moveTo(rB, base - 0.02); s.lineTo(fB, base - 0.02);
  s.quadraticCurveTo(fB - (fB - fT) * 0.35, base + cabH * 0.55, fT, top);
  s.lineTo(rT, top);
  s.quadraticCurveTo(rB + (rT - rB) * 0.15, base + cabH * 0.5, rB, base - 0.02);
  const tuck = SH.tuck ?? TUCK;
  const lean = (g) => { const p = g.attributes.position; for (let i = 0; i < p.count; i++) { const k = Math.min(1, Math.max(0, (p.getY(i) - base) / cabH)); p.setX(i, p.getX(i) * (1 - tuck * Math.pow(k, 1.4))); if (k > 0.75) p.setY(i, p.getY(i) + 0.035 * (k - 0.75) * 4 * (1 - Math.min(1, (p.getX(i) / (Wg / 2)) ** 2))); } return g; };
  const glass = finish(lean(extrudeSide(s, Wg, 0.08, 12, 4, 4)));
  // roof skin: a thin panel following the roof line, slightly proud of the glass
  const rs = new THREE.Shape();
  const fT2 = fT + (fB - fT) * 0.06, rT2 = rT - (rT - rB) * 0.06;
  rs.moveTo(rT2, top - 0.07); rs.lineTo(fT2, top - 0.07); rs.quadraticCurveTo(fT + 0.02, top + 0.03, fT - 0.15, top + 0.035);
  rs.lineTo(rT + 0.15, top + 0.035); rs.quadraticCurveTo(rT - 0.02, top + 0.03, rT2, top - 0.07);
  const roof = finish(lean(extrudeSide(rs, Wg + 0.03, 0.04, 8, 4)));
  // pillars: A (windshield edges), B (between the doors), C (rear window edges), on both sides
  const pillars = [];
  const hx = (y) => (Wg / 2 + 0.012) * (1 - tuck * Math.min(1, Math.max(0, (y - base) / cabH)));
  for (const sx of [-1, 1]) {
    pillars.push([[sx * hx(base), base, fB - 0.04], [sx * hx(top), top, fT]]);
    pillars.push([[sx * hx(base), base, rB + 0.04], [sx * hx(top), top, rT]]);
    const bz = cabZ + (sporty || T.pickup ? -cabL * 0.15 : cabL * 0.02);
    if (!sporty && !T.pickup) pillars.push([[sx * hx(base), base, bz], [sx * hx(top), top, bz]]);
  }
  const pillar = (a, b) => {
    const A = new THREE.Vector3(...a), B = new THREE.Vector3(...b), len = A.distanceTo(B);
    const g = new THREE.BoxGeometry(0.05, len, 0.09);
    const q = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize());
    g.applyQuaternion(q); g.translate((A.x + B.x) / 2, (A.y + B.y) / 2, (A.z + B.z) / 2);
    return g;
  };
  return { glass, roof, pillars, pillar, prof: { fB, fT, rT, rB, base, top } };
}

// Merge the static meshes of the body by material (fewer draw calls) and build a one-mesh LOD for distance.
function optimize(parts) {
  const body = parts.body;
  const keep = new Set([...Object.values(parts.panels), parts.sirenR, parts.sirenB, parts.cluster, parts.screen, parts.domeLight, ...(parts.brakeLights || []), ...(parts.headLights || [])].filter(Boolean));
  const groups = new Map();
  for (const o of [...body.children]) {
    if (!o.isMesh || keep.has(o)) continue;
    if (!groups.has(o.material)) groups.set(o.material, []);
    groups.get(o.material).push(o);
  }
  for (const [mat, list] of groups) {
    if (list.length < 2) continue;
    const geos = list.map((o) => { o.updateMatrix(); return o.geometry.index ? o.geometry.clone().applyMatrix4(o.matrix) : o.geometry.clone().applyMatrix4(o.matrix); });
    const merged = mergeGeometries(geos.map((g) => (g.index ? g : g)), false);
    if (!merged) continue;
    const mesh = new THREE.Mesh(merged, mat);
    mesh.castShadow = list.some((o) => o.castShadow);
    for (const o of list) { body.remove(o); o.geometry.dispose(); }
    geos.forEach((g) => g.dispose());
    body.add(mesh);
    if (mat === shared.head) parts.lights = [mesh];
  }
  // LOD: everything in one vertex-colored mesh
  const lb = new GeoBuilder();
  parts.root.updateMatrixWorld(true);
  parts.root.traverse((o) => {
    if (!o.isMesh) return;
    const c = o.material === shared.wheel ? 0x202020 : o.material.color ? o.material.color.getHex() : 0x888888;
    lb.addGeometry(o.geometry, o.matrixWorld, c);
  });
  parts.lodPaint = parts.paint.color.clone();
  const lod = new THREE.Mesh(lb.build(), shared.lod);
  lod.castShadow = true; lod.visible = false;
  parts.root.add(lod);
  parts.lod = lod;
}

// Flyable passenger jet: the same detailed model as the airport planes, gear swaps out when retracted.
function buildJet(color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const livery = LIVERIES[(color | 0) % LIVERIES.length] || LIVERIES[0];
  const mesh = new THREE.Mesh(airlinerGeometry(livery, true), JET_MAT);
  mesh.castShadow = true; body.add(mesh);
  const paint = new THREE.MeshStandardMaterial({ color: 0xffffff });
  return {
    root: g, body, paint, baseColor: new THREE.Color(0xffffff), wheels: [], door: null, rotor: null, tailRotor: null, panels: {}, lights: [],
    seat: new THREE.Vector3(0.55, FY - 0.55, 16.2), doorZ: 13.4, seatMode: 'drive', doorSide: 1, glassParts: [], wheelR: 0.6,
    jetMesh: mesh, gearGeo: mesh.geometry, cleanGeo: airlinerGeometry(livery, false), lod: null, shared: true,
  };
}

function buildFighter(color) {
  const g = new THREE.Group(), body = new THREE.Group(); g.add(body);
  const col = color ?? 0x6f7a80;
  const mesh = new THREE.Mesh(fighterGeometry(col, true), FIGHTER_MAT); mesh.castShadow = true; body.add(mesh);
  const flame = afterburner(); flame.scale.set(1, 1, 0.01); flame.visible = false; body.add(flame);
  return {
    root: g, body, paint: new THREE.MeshStandardMaterial({ color: col }), baseColor: new THREE.Color(col), wheels: [], door: null, rotor: null, tailRotor: null, panels: {}, lights: [],
    seat: new THREE.Vector3(0, FIGHTER_FY - 0.1, 3.2), doorZ: 3.2, seatMode: 'drive', doorSide: 1, glassParts: [], wheelR: 0.35,
    jetMesh: mesh, gearGeo: mesh.geometry, cleanGeo: fighterGeometry(col, false), flame, lod: null, shared: true,
  };
}

// Military ground vehicles (olive, matte): tank with a turret that turns, 8-wheel APC, jeep, covered truck.
function milModel(T, parts, g, body, paint) {
  const L = T.L, W = T.W, H = T.H;
  paint.roughness = 0.85; paint.metalness = 0.15; paint.clearcoat = 0;   // matte military paint
  const olive = paint, dark = new THREE.MeshStandardMaterial({ color: 0x2a2d24, roughness: 0.9 });
  const track = new THREE.MeshStandardMaterial({ color: 0x1d1e1a, roughness: 0.95 });
  const canvas = new THREE.MeshStandardMaterial({ color: 0x6b6a4a, roughness: 1 });
  if (T.mil === 'tank') {
    // hull, sloped glacis, tracks with road wheels, side skirts, turret with long barrel, hatch, smoke launchers
    m(box(W - 0.9, 0.9, L - 0.8), olive, body, 0, 1.15, 0);
    const gl = m(box(W - 0.9, 0.12, 1.6), olive, body, 0, 1.38, L / 2 - 0.9); gl.rotation.x = -0.35;
    for (const sx of [-1, 1]) {
      m(box(0.7, 0.9, L), track, body, sx * (W / 2 - 0.35), 0.48, 0);
      m(box(0.75, 0.55, L - 0.6), olive, body, sx * (W / 2 - 0.35), 1.15, 0);          // skirt
      for (let k = 0; k < 6; k++) parts.wheels.push(wheel(g, sx * (W / 2 - 0.35), 0.42, -L / 2 + 1.0 + k * (L - 2) / 5, 0.36, 0.5, false));
    }
    m(box(W - 0.6, 0.12, 0.9), dark, body, 0, 1.62, -L / 2 + 0.6);                     // engine deck grille
    const turret = new THREE.Group(); turret.position.set(0, 1.62, -0.3); body.add(turret);
    m(box(2.5, 0.75, 3.2), olive, turret, 0, 0.38, 0);
    const front = m(box(2.3, 0.6, 0.9), olive, turret, 0, 0.36, 1.9); front.rotation.x = 0.2;
    const mantlet = m(box(0.8, 0.5, 0.5), olive, turret, 0, 0.38, 2.1);
    const barrel = new THREE.Group(); barrel.position.set(0, 0.4, 2.2); turret.add(barrel);
    m(new THREE.CylinderGeometry(0.11, 0.13, 4.6, 12).rotateX(Math.PI / 2), olive, barrel, 0, 0, 2.3);
    m(new THREE.CylinderGeometry(0.17, 0.17, 0.5, 12).rotateX(Math.PI / 2), dark, barrel, 0, 0, 2.6);   // fume extractor
    m(new THREE.CylinderGeometry(0.15, 0.15, 0.25, 12).rotateX(Math.PI / 2), dark, barrel, 0, 0, 4.55); // muzzle
    m(new THREE.CylinderGeometry(0.35, 0.35, 0.12, 14), olive, turret, -0.5, 0.82, -0.5);              // hatch
    m(new THREE.CylinderGeometry(0.035, 0.035, 2.2, 6), dark, turret, 0.9, 1.6, -1.2);                 // antenna
    for (const sx of [-1, 1]) for (let k = 0; k < 3; k++) m(new THREE.CylinderGeometry(0.06, 0.06, 0.3, 8).rotateX(Math.PI / 2 - 0.4), dark, turret, sx * (1.05 + k * 0.08), 0.65, 1.0 - k * 0.15);
    m(box(1.6, 0.5, 0.6), olive, turret, 0, 0.35, -1.85);                                               // bustle
    // track links on top of the tracks, drive sprocket and idler, mudguards, storage boxes, exhausts, tow hooks
    for (const sx of [-1, 1]) {
      for (let z = -L / 2 + 0.2; z < L / 2 - 0.1; z += 0.32) m(box(0.72, 0.05, 0.14), dark, body, sx * (W / 2 - 0.35), 0.95, z);
      for (const [z, r] of [[-L / 2 + 0.35, 0.42], [L / 2 - 0.35, 0.36]]) m(new THREE.CylinderGeometry(r, r, 0.6, 10).rotateZ(Math.PI / 2), dark, body, sx * (W / 2 - 0.35), 0.55, z);
      m(box(0.8, 0.06, 0.9), olive, body, sx * (W / 2 - 0.35), 1.46, L / 2 - 0.45);
      for (let k = 0; k < 3; k++) m(box(0.5, 0.35, 0.9), olive, body, sx * (W / 2 - 0.25), 1.6, -0.6 - k * 1.0);
    }
    for (const sx of [-0.7, 0.7]) m(box(0.5, 0.2, 0.06), dark, body, sx, 1.25, -L / 2 + 0.38);
    for (const sx of [-0.9, 0.9]) m(box(0.18, 0.18, 0.3), dark, body, sx, 0.9, L / 2 - 0.25);
    // turret: commander's cupola with periscopes + roof machine gun, gunner's sight, basket on the bustle
    const cup = m(new THREE.CylinderGeometry(0.42, 0.46, 0.32, 14), olive, turret, 0.55, 0.92, -0.3);
    for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; m(box(0.12, 0.08, 0.06), shared.glass, turret, 0.55 + Math.sin(a) * 0.42, 0.98, -0.3 + Math.cos(a) * 0.42, false).rotation.y = a; }
    m(new THREE.CylinderGeometry(0.035, 0.035, 0.9, 6).rotateX(Math.PI / 2), dark, turret, 0.55, 1.22, 0.15);
    m(box(0.12, 0.16, 0.3), dark, turret, 0.55, 1.15, -0.1);
    m(box(0.35, 0.3, 0.35), olive, turret, -0.75, 0.9, 0.9);
    m(box(0.25, 0.15, 0.06), shared.glass, turret, -0.75, 0.95, 1.08, false);
    for (const sx of [-0.8, 0, 0.8]) m(box(0.04, 0.35, 0.04), dark, turret, sx, 0.75, -2.15);
    m(box(1.7, 0.04, 0.04), dark, turret, 0, 0.92, -2.15);
    parts.turret = turret; parts.barrel = barrel; parts.muzzleZ = 4.7;
    parts.seat.set(0, 1.1, 0); parts.wheelR = 0.36;
    for (const sx of [-1, 1]) parts.lights.push(m(box(0.2, 0.12, 0.08), shared.head, body, sx * (W / 2 - 0.9), 1.45, L / 2 - 0.3, false));
  } else if (T.mil === 'apc') {
    m(box(W, 1.3, L - 0.6), olive, body, 0, 1.35, -0.2);
    const nose = m(box(W, 0.12, 1.8), olive, body, 0, 1.55, L / 2 - 0.95); nose.rotation.x = -0.6;
    m(box(W - 0.3, 0.1, L - 1.6), olive, body, 0, 2.05, -0.5);
    m(box(0.9, 0.5, 1.0), olive, body, 0.3, 2.35, 0.3);                                  // small turret
    m(new THREE.CylinderGeometry(0.05, 0.05, 1.3, 8).rotateX(Math.PI / 2), dark, body, 0.3, 2.45, 1.2);
    for (const sx of [-1, 1]) m(box(0.06, 0.25, 0.6), shared.glass, body, sx * (W / 2 + 0.01), 1.75, L / 2 - 1.9, false);
    m(box(1.2, 1.1, 0.06), dark, body, 0, 1.35, -L / 2 + 0.08);                          // rear door
    for (let k = 0; k < 4; k++) for (const sx of [-1, 1]) parts.wheels.push(wheel(g, sx * (W / 2 - 0.25), 0.55, L / 2 - 1.3 - k * 1.35, 0.55, 0.42, k < 2));
    for (const sx of [-1, 1]) parts.lights.push(m(box(0.25, 0.14, 0.06), shared.head, body, sx * (W / 2 - 0.4), 1.4, L / 2 - 0.25, false));
    parts.seat.set(0.5, 1.2, L / 2 - 1.6); parts.wheelR = 0.55;
  } else if (T.mil === 'jeep') {
    m(box(W, 0.8, L), olive, body, 0, 0.95, 0);
    m(box(W * 0.98, 0.08, L * 0.32), olive, body, 0, 1.38, L * 0.32);
    m(box(W * 0.9, 0.5, 0.05), shared.glass, body, 0, 1.6, L * 0.12, false).rotation.x = -0.25;
    m(box(W * 0.94, 0.05, L * 0.55), canvas, body, 0, 2.0, -L * 0.18);                  // soft top
    for (const sx of [-1, 1]) for (const sz of [0.12, -0.45]) m(box(0.05, 0.65, 0.05), dark, body, sx * W * 0.45, 1.67, L * sz);
    m(new THREE.CylinderGeometry(0.36, 0.36, 0.22, 14).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), track, body, 0, 1.15, -L / 2 - 0.1); // spare wheel
    m(box(W * 0.5, 0.35, 0.05), dark, body, 0, 0.95, L / 2 + 0.02);
    for (const sx of [-1, 1]) parts.lights.push(m(new THREE.CylinderGeometry(0.1, 0.1, 0.06, 10).rotateX(Math.PI / 2), shared.head, body, sx * W * 0.33, 1.15, L / 2 + 0.03, false));
    for (const [sx, z, f] of [[-1, T.wheelbase / 2, true], [1, T.wheelbase / 2, true], [-1, -T.wheelbase / 2, false], [1, -T.wheelbase / 2, false]]) parts.wheels.push(wheel(g, sx * (W / 2 - 0.12), 0.42, z, 0.42, 0.3, f));
    parts.seat.set(W * 0.22, 0.75, 0.0); parts.wheelR = 0.42;
  } else {
    // covered truck
    m(box(W, 1.6, 2.2), olive, body, 0, 1.75, L / 2 - 1.1);
    m(box(W - 0.1, 0.7, 0.05), shared.glass, body, 0, 2.15, L / 2 + 0.01, false);
    m(box(W, 0.3, L - 2.2), dark, body, 0, 1.1, -1.1);
    const tarp = m(new THREE.CylinderGeometry(W / 2, W / 2, L - 2.4, 16, 1, false, 0, Math.PI).rotateZ(Math.PI / 2).rotateY(Math.PI / 2), canvas, body, 0, 2.1, -1.2);
    m(box(W, 1.0, L - 2.4), canvas, body, 0, 1.75, -1.2);
    for (const sx of [-1, 1]) parts.lights.push(m(box(0.25, 0.14, 0.06), shared.head, body, sx * (W / 2 - 0.3), 1.2, L / 2 + 0.01, false));
    for (const [sx, z, f] of [[-1, T.wheelbase / 2, true], [1, T.wheelbase / 2, true], [-1, -T.wheelbase / 2, false], [1, -T.wheelbase / 2, false], [-1, -T.wheelbase / 2 - 1.3, false], [1, -T.wheelbase / 2 - 1.3, false]]) parts.wheels.push(wheel(g, sx * (W / 2 - 0.15), 0.52, z, 0.52, 0.35, f));
    parts.seat.set(0.55, 1.35, L / 2 - 1.1); parts.wheelR = 0.52;
  }
  parts.panels.front = m(box(W * 0.8, 0.2, 0.12), dark, body, 0, 0.7, L / 2 + 0.02);
  parts.panels.rear = m(box(W * 0.8, 0.2, 0.12), dark, body, 0, 0.7, -L / 2 - 0.02);
}

// police livery: a blue band with white "משטרה" lettering and a blue / yellow checker line (canvas textures)
let _band = null;
let _amb = null;
function ambulanceBand() {
  if (_amb) return _amb;
  const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, transparent: true }); };
  const side = mk(1024, 160, (g, w) => { g.fillStyle = '#d0141a'; g.fillRect(0, 8, w, 40); g.fillRect(0, 118, w, 28); g.fillStyle = '#d0141a'; g.font = 'bold 60px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText('אמבולנס', w / 2, 84); g.font = 'bold 30px Arial'; g.fillText('101', w * 0.12, 84); g.fillText('לוס אנטוס', w * 0.86, 84); });
  const back = mk(512, 128, (g, w, h) => { g.fillStyle = '#d0141a'; g.font = 'bold 80px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText('אמבולנס', w / 2, h / 2); });
  return (_amb = { side, back });
}
function policeBand() {
  if (_band) return _band;
  const mk = (w, h, draw) => { const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4; return new THREE.MeshStandardMaterial({ map: t, roughness: 0.4, metalness: 0.2, polygonOffset: true, polygonOffsetFactor: -2, transparent: true }); };
  const side = mk(1024, 128, (g, w, h) => {
    g.fillStyle = '#123a9c'; g.fillRect(0, 10, w, 74);
    const s = 18; for (let x = 0; x < w; x += s) { g.fillStyle = (x / s) % 2 ? '#123a9c' : '#f2d12e'; g.fillRect(x, 90, s, 16); g.fillStyle = (x / s) % 2 ? '#f2d12e' : '#123a9c'; g.fillRect(x, 106, s, 16); }
    g.fillStyle = '#fff'; g.font = 'bold 58px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl';
    g.fillText('משטרה', w / 2, 49);
    g.font = 'bold 26px Arial'; g.fillText('100', w * 0.13, 49); g.fillText('לוס אנטוס', w * 0.86, 49);
  });
  const hood = mk(512, 128, (g, w, h) => { g.clearRect(0, 0, w, h); g.fillStyle = '#123a9c'; g.font = 'bold 84px Arial'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.direction = 'rtl'; g.fillText('משטרה', w / 2, h / 2); });
  return (_band = { side, hood });
}

// Building a car from scratch (sculpted body, wheels, interior, distance model) costs 25-50 ms - parked and traffic cars
// spawning while you drive made the game stutter. Each type+colour is now built once and later cars are cheap clones:
// the meshes share geometry (a dent or a repaint first gives that car its own copy), every car gets its own materials.
const _modelCache = new WeakMap();   // vehicle type -> built template (never shown itself)
let _sharedMats = null;
function _cloneParts(src) {
  _sharedMats ||= new Set(Object.values(shared).filter((m) => m?.isMaterial));
  const root = src.root.clone(true), om = new Map(), mm = new Map(), a = [], b = [];
  src.root.traverse((o) => a.push(o)); root.traverse((o) => b.push(o));
  a.forEach((o, i) => om.set(o, b[i]));
  const cm = (m) => { if (!m) return m; if (Array.isArray(m)) return m.map(cm); if (_sharedMats.has(m)) return m; let n = mm.get(m); if (!n) { n = m.clone(); mm.set(m, n); } return n; };
  for (const o of b) { if (o.material) o.material = cm(o.material); if (o.geometry) o.userData.sharedGeo = true; }
  const map = (v) => {
    if (v == null || typeof v !== 'object') return v;
    if (v.isObject3D) return om.get(v) ?? v;
    if (v.isMaterial) return cm(v);
    if (v.isColor || v.isVector3) return v.clone();
    if (Array.isArray(v)) return v.map(map);
    if (v.constructor === Object) { const o = {}; for (const k in v) o[k] = map(v[k]); return o; }
    return v;
  };
  const out = {}; for (const k in src) out[k] = map(src[k]);
  return out;
}
// a car about to change its own geometry (dent, recolour of the distance model) takes a private copy first
export function ownGeometry(o) {
  if (!o.userData.sharedGeo || !o.geometry) return;
  o.geometry = o.geometry.clone(); delete o.geometry.userData.orig; o.userData.sharedGeo = false;
}
// build a type's template ahead of time (the loading screen does this, so the first car of each kind doesn't stutter)
export function prewarmVehicleModel(type) { if (type.kind !== 'plane' && !_modelCache.has(type)) _modelCache.set(type, _buildVehicleModel(type, type.colors?.[0] ?? 0x888888)); }
export function buildVehicleModel(type, color) {
  if (type.kind === 'plane') return _buildVehicleModel(type, color);
  // one template per type; another paint colour is just a recolour of the clone (paint + the distance model's vertex colours)
  let tpl = _modelCache.get(type);
  if (!tpl) { tpl = _buildVehicleModel(type, color); _modelCache.set(type, tpl); }
  const P = _cloneParts(tpl);
  if (color != null && P.paint.color.getHex() !== new THREE.Color(color).getHex()) {
    const c = new THREE.Color(color), old = P.lodPaint;
    P.paint.color.copy(c); P.baseColor.copy(c);
    if (P.lod && old) {
      ownGeometry(P.lod);
      const col = P.lod.geometry.attributes.color;
      if (col) { for (let i = 0; i < col.count; i++) if (Math.abs(col.getX(i) - old.r) < 0.01 && Math.abs(col.getY(i) - old.g) < 0.01 && Math.abs(col.getZ(i) - old.b) < 0.01) col.setXYZ(i, c.r, c.g, c.b); col.needsUpdate = true; }
      P.lodPaint = c.clone();
    }
  }
  return P;
}
function _buildVehicleModel(type, color) {
  if (type.kind === 'plane') return type.fighter ? buildFighter(color) : buildJet(color);
  const T = type, g = new THREE.Group();
  const body = new THREE.Group(); g.add(body);
  // car paint: metallic base under a glossy clear coat that mirrors the street and sky
  const paint = new THREE.MeshPhysicalMaterial({ color, metalness: 0.5, roughness: 0.38, clearcoat: 1, clearcoatRoughness: 0.06, envMapIntensity: 1.15 });
  const parts = { root: g, body, paint, baseColor: new THREE.Color(color), wheels: [], door: null, rotor: null, tailRotor: null, panels: {}, lights: [], seat: new THREE.Vector3(), seatMode: 'drive', doorSide: 1, glassParts: [] };
  const L = T.L, W = T.W, H = T.H;

  if (T.mil) {
    milModel(T, parts, g, body, paint);
  } else if (T.kind === 'car') {
    const r = T.wheelR ?? (T.bus || T.truck ? 0.5 : (T.offroad ? 0.42 : 0.36));
    const clear = T.clear ?? r * 0.55;
    const wb = T.wheelbase;
    if (T.bus) {
      m(box(W, H - clear - 0.2, L), paint, body, 0, clear + (H - clear) / 2, 0);
      const band = m(box(W + 0.02, 0.9, L - 1.2), shared.glass, body, 0, H - 1.1, -0.2);
      parts.glassParts.push(band);
      m(box(W - 0.2, 1.3, 0.05), shared.glass, body, 0, H - 1.2, L / 2 + 0.01);
      parts.seat.set(0.7, 1.15, L / 2 - 1.3);
      parts.doorSide = 1;
      parts.panels.front = m(box(W, 0.4, 0.15), shared.dark, body, 0, clear + 0.25, L / 2 + 0.05);
      parts.panels.rear = m(box(W, 0.4, 0.15), shared.dark, body, 0, clear + 0.25, -L / 2 - 0.05);
    } else if (T.truck) {
      const cabL = 2.2;
      m(box(W, H * 0.75, cabL), paint, body, 0, clear + H * 0.4, L / 2 - cabL / 2);
      parts.glassParts.push(m(box(W - 0.1, 0.8, 0.05), shared.glass, body, 0, clear + H * 0.62, L / 2 + 0.01));
      if (T.tank) {
        const tank = m(new THREE.CylinderGeometry(1.05, 1.05, L - cabL - 0.6, 18), new THREE.MeshStandardMaterial({ color: 0xd9dde1, metalness: 0.6, roughness: 0.3 }), body, 0, clear + 1.55, -cabL / 2 - 0.15);
        tank.rotation.x = Math.PI / 2;
        m(box(W, 0.3, L - cabL - 0.4), shared.dark, body, 0, clear + 0.5, -cabL / 2 - 0.15);
      } else m(box(W, H - 0.3, L - cabL - 0.3), new THREE.MeshStandardMaterial({ color: 0xdfe4e8, roughness: 0.6 }), body, 0, clear + (H - 0.3) / 2 + 0.2, -cabL / 2 - 0.15);
      parts.seat.set(0.55, 1.35, L / 2 - 1.1);
      parts.panels.front = m(box(W, 0.35, 0.15), shared.dark, body, 0, clear + 0.25, L / 2 + 0.05);
      parts.panels.rear = m(box(W, 0.3, 0.15), shared.dark, body, 0, clear + 0.2, -L / 2 - 0.05);
    } else {
      const lowH = H * (T.lowK ?? (T.van ? 0.4 : 0.48));
      const sporty = (T.maxSpeed > 60 || T.coupe) && !T.notSporty;
      // cabin (glass) + roof — shaped per body style
      let cabL = L * (sporty ? 0.42 : 0.5), cabH = H - lowH - clear, cabZ = sporty ? -L * 0.06 : -L * 0.05;
      if (T.pickup) { cabL = L * 0.36; cabZ = L * 0.05; }
      if (T.van) { cabL = L * 0.8; cabZ = -L * 0.08; }
      if (T.cabL) cabL = L * T.cabL; if (T.cabZ != null) cabZ = L * T.cabZ;
      // lower body: one sculpted shell - real side profile (rounded nose and tail, a hood that rises to the windshield,
      // cut-outs over the wheels), rounded edges, narrower at the ends and tucked in at the shoulder line
      // the hollow front cabin: footwell floor, between the dashboard and the backs of the front seats, clear of the
      // wheel arches; the driver's hips sit at a real seat height (lower in low cars, so the head stays under the roof)
      const beltY = clear + lowH, roofTop = beltY + (H - lowH - clear) * 0.93, Rr = r + 0.08 + 0.063;
      const fzS = cabZ + cabL * 0.02;
      const zA = Math.min(cabZ + cabL * 0.44 - 0.12, wb / 2 - Rr - 0.03), zB = Math.max(fzS - 0.55, -wb / 2 + Rr + 0.03, -L / 2 + 0.6);
      const hipY = Math.min(clear + 0.3, roofTop - 0.98), floorY = Math.max(clear + 0.1, Math.min(clear + 0.18, hipY - 0.14));
      const notch = !T.bus && !T.truck && zA - zB > 0.6 && beltY - floorY > 0.25 ? [zA, zB, floorY] : null;
      parts.hip = new THREE.Vector3(W * 0.22, hipY, fzS);
      const lower = m(carShell(T, W, L, clear, lowH, r, wb, sporty, notch), paint, body, 0, 0, 0);
      if (notch) {
        m(box(W - 0.12, 0.02, zA - zB), shared.dark, body, 0, floorY + 0.012, (zA + zB) / 2, false);   // carpet
        // fixed side panels: the whole passenger side, and on the driver side the parts the opening door doesn't cover
        const hz = cabZ + cabL * 0.42, dl0 = cabL * 0.62, ph = beltY - floorY + 0.06, py = (beltY + floorY) / 2 - 0.02;
        const side = (sx, z0, z1) => { if (z1 - z0 > 0.04) m(box(0.06, ph, z1 - z0), paint, body, sx * (W / 2 - 0.045), py, (z0 + z1) / 2); };
        side(-1, zB, zA); side(1, zB, Math.min(zA, hz - dl0)); side(1, Math.max(zB, hz), zA);
        parts.notch = notch;
      }
      lower.receiveShadow = true;
      if (T.convertible) {
        // open top: only a raked windshield, seats and a roll bar
        m(box(W * 0.86, cabH * 0.55, 0.05), shared.glass, body, 0, clear + lowH + cabH * 0.27, cabZ + cabL * 0.45, false).rotation.x = -0.35;
        m(box(W * 0.84, 0.08, 0.08), paint, body, 0, clear + lowH + cabH * 0.55, cabZ - cabL * 0.35);
        carInterior(parts, body, { W, clear, lowH, cabZ, cabL, cabH, rear: false, T });
      } else {
        // glasshouse: raked windshield and rear window, roof panel and pillars in body colour
        const G = glassHouse(T, W, clear + lowH, cabZ, cabL, cabH, sporty);
        const cab = m(G.glass, shared.glass, body, 0, 0, 0, false);
        parts.glassParts.push(cab);
        m(G.roof, T.glassRoof ? GLASS_ROOF : paint, body, 0, 0, 0);
        for (const [a, b] of G.pillars) m(G.pillar(a, b), paint, body, 0, 0, 0, false);
        if (T.van) for (const sx of [-1, 1]) m(box(0.04, cabH * 0.75, cabL * 0.55), paint, body, sx * W * 0.395, clear + lowH + cabH * 0.42, cabZ - cabL * 0.2);
        carInterior(parts, body, { W, clear, lowH, cabZ, cabL, cabH, rear: !sporty && !T.pickup && cabL > 1.9 && !T.race, prof: G.prof, T });
        parts.prof = G.prof;
      }
      if (T.pickup) {
        // open cargo bed behind the cab
        const bedL = L * 0.42, bz = -L / 2 + bedL / 2;
        m(box(W, 0.45, 0.08), paint, body, 0, clear + lowH + 0.22, -L / 2 + 0.04);
        for (const sx of [-1, 1]) m(box(0.08, 0.45, bedL), paint, body, sx * (W / 2 - 0.04), clear + lowH + 0.22, bz);
        m(box(W - 0.2, 0.04, bedL - 0.1), shared.dark, body, 0, clear + lowH + 0.01, bz);
      }
      if (T.spoiler) {
        for (const sx of [-0.5, 0.5]) m(box(0.06, 0.3, 0.08), shared.dark, body, sx * W * 0.7, clear + lowH + 0.15, -L / 2 + 0.25);
        m(box(W * 0.95, 0.05, 0.35), shared.dark, body, 0, clear + lowH + 0.32, -L / 2 + 0.25);
      }
      if (T.scoop) {
        m(box(W * 0.3, 0.12, L * 0.18), shared.dark, body, 0, clear + lowH + 0.08, L * 0.28);
        for (const sx of [-0.12, 0.12]) m(box(0.12, 0.012, L * 0.98), shared.white, body, sx, clear + lowH + 0.005, 0);
      }
      parts.seat.set(W * 0.22, clear + lowH * 0.5 - 0.42, cabZ + cabL * 0.05);
      parts.dims = { W, L, H, clear, lowH, r, wb, cabZ, cabL, cabH, wheelW: 0.24 };   // used by the garage (body kits, rims)
      // driver door (left side for left-hand drive = +x)
      const hinge = new THREE.Group();
      hinge.position.set(W / 2 + 0.005, clear, cabZ + cabL * 0.42);
      body.add(hinge);
      const dl = cabL * 0.62;
      m(box(0.05, lowH, dl), paint, hinge, 0.01, lowH / 2, -dl / 2);
      const lean = T.convertible ? 0 : W * 0.42 * TUCK / cabH, dw = m(box(0.03, cabH * 0.78, dl * 0.95), shared.glass, hinge, T.convertible ? 0 : -(W / 2 - W * 0.42 * (1 - TUCK * 0.42)) + 0.01, lowH + cabH * 0.42, -dl / 2, false);
      dw.rotation.z = Math.atan(lean);
      parts.glassParts.push(dw);
      m(box(0.05, 0.04, 0.18), shared.chrome, hinge, 0.04, lowH * 0.75, -dl * 0.8);
      m(box(0.02, lowH * 0.8, dl * 0.92), shared.cabin, hinge, -0.025, lowH * 0.52, -dl / 2, false);      // inner door panel
      m(box(0.05, 0.04, dl * 0.5), shared.leather, hinge, -0.045, lowH * 0.78, -dl * 0.45, false);   // armrest
      parts.door = hinge;
      // lights: their own meshes (kept apart when the body is merged) so headlights, brake and reverse lights can work
      parts.headLights = []; parts.brakeLights = [];
      const LS = T.lights || 'default';
      for (const sx of [-1, 1]) {
        if (LS === 'round') {
          const hl = m(new THREE.CylinderGeometry(0.11, 0.11, 0.05, 20), shared.head, body, sx * (W / 2 - 0.3), clear + lowH * 0.66, L / 2 + 0.02, false); hl.rotation.x = Math.PI / 2;
          m(new THREE.TorusGeometry(0.115, 0.018, 6, 20), shared.chrome, body, sx * (W / 2 - 0.3), clear + lowH * 0.66, L / 2 + 0.045, false);
          parts.headLights.push(hl);
          const tl = m(new THREE.CylinderGeometry(0.07, 0.07, 0.04, 16), shared.tail, body, sx * (W / 2 - 0.25), clear + lowH * 0.62, -L / 2 - 0.02, false); tl.rotation.x = Math.PI / 2;
          parts.brakeLights.push(tl);
        } else if (LS === 'bar') {
          parts.headLights.push(m(rbox(0.42, 0.05, 0.05, 0.02), shared.head, body, sx * (W / 2 - 0.3), clear + lowH * 0.72, L / 2 - 0.02, false));
          parts.brakeLights.push(m(rbox(0.4, 0.06, 0.05, 0.02), shared.tail, body, sx * (W / 2 - 0.3), clear + lowH * 0.72, -L / 2 + 0.01, false));
        } else {
          const hl = m(rbox(0.38, 0.11, 0.1, 0.045), shared.head, body, sx * (W / 2 - 0.37), clear + lowH * 0.62, L / 2 - 0.1, false); hl.rotation.y = -sx * 0.28;   // swept back around the corner
          parts.headLights.push(hl);
          const hc = m(rbox(0.4, 0.125, 0.11, 0.05), LENS_MAT, body, sx * (W / 2 - 0.37), clear + lowH * 0.62, L / 2 - 0.09, false); hc.rotation.y = -sx * 0.28;   // clear cover
          const tl = m(rbox(0.38, 0.1, 0.1, 0.04), shared.tail, body, sx * (W / 2 - 0.36), clear + lowH * 0.66, -L / 2 + 0.1, false); tl.rotation.y = sx * 0.26;
          parts.brakeLights.push(tl);
        }
      }
      if (LS === 'bar') {   // full-width light strips front and rear (electric)
        parts.headLights.push(m(box(W * 0.5, 0.015, 0.02), shared.head, body, 0, clear + lowH * 0.74, L / 2 - 0.02, false));
        parts.brakeLights.push(m(box(W * 0.5, 0.025, 0.02), shared.tail, body, 0, clear + lowH * 0.74, -L / 2 + 0.01, false));
      }
      parts.lights.push(...parts.headLights);
      // ---- body details: door seams + handles on both sides, mirrors, grille, wheel arches, side skirts
      const fourDoor = !(sporty || T.convertible || T.pickup || T.van || T.kind === 'bike');
      const dz0 = cabZ + cabL * 0.42, dzMid = cabZ - cabL * 0.2 + (fourDoor ? 0.12 : -0.15), dz1 = fourDoor ? cabZ - cabL * 0.48 : dzMid;
      for (const sx of [-1, 1]) {
        const x = sx * (W / 2 + 0.004);
        for (const z of fourDoor ? [dz0, dzMid, dz1] : [dz0, dzMid]) m(box(0.012, lowH * 0.82, 0.022), shared.dark, body, x, clear + lowH * 0.52, z, false);
        m(box(0.012, 0.02, (dz0 - dz1)), shared.dark, body, x, clear + lowH * 0.1, (dz0 + dz1) / 2, false);
        // handles (the driver side has its own on the opening door)
        if (sx < 0) m(box(0.04, 0.035, 0.17), shared.chrome, body, x - sx * 0.01, clear + lowH * 0.75, dz0 - 0.32, false);
        if (fourDoor) m(box(0.04, 0.035, 0.17), shared.chrome, body, x + sx * 0.01, clear + lowH * 0.75, dzMid - 0.3, false);
        // side mirror
        const my = clear + lowH + 0.08, mz = cabZ + cabL * 0.47;
        m(rbox(0.16, 0.04, 0.07, 0.015), paint, body, sx * (W / 2 + 0.06), my, mz, false);                 // arm
        const hous = m(MIRROR_GEO, paint, body, sx * (W / 2 + 0.17), my + 0.05, mz, false);              // rounded housing
        hous.scale.set(0.11, 0.075, 0.12);
        const mg = m(new THREE.CircleGeometry(0.06, 16), MIRROR_MAT, body, sx * (W / 2 + 0.17), my + 0.05, mz - 0.07, false); mg.rotation.y = Math.PI; mg.scale.set(1.35, 0.9, 1);
        // side skirt
        m(box(0.05, 0.08, wb * 0.62), shared.dark, body, sx * (W / 2 + 0.01), clear + 0.04, 0, false);
        // wheel arches
        for (const az of [wb / 2, -wb / 2]) {
          const arch = m(ARCH(r), shared.dark, body, sx * (W / 2 - 0.02), r, az, false);
          arch.rotation.y = Math.PI / 2;
        }
      }
      const RK = (T.shape?.rake ?? (T.shape?.bevel != null && T.shape.bevel < 0.05 ? 0.02 : 0.13)) * 0.6;   // the face leans back: the grille sits on it
      // grille (per model) + lower intake + brand roundel on the nose and the boot
      const GS = T.grille || 'default';
      if (GS === 'chrome') {   // big upright luxury grille with chrome slats
        m(box(W * 0.5, lowH * 0.42, 0.04), shared.dark, body, 0, clear + lowH * 0.58, (L / 2 - RK) + 0.012, false);
        for (let i = 0; i < 6; i++) m(box(W * 0.5, 0.015, 0.05), shared.chrome, body, 0, clear + lowH * (0.4 + i * 0.07), (L / 2 - RK) + 0.02, false);
        m(box(W * 0.52, lowH * 0.44, 0.03), shared.chrome, body, 0, clear + lowH * 0.58, (L / 2 - RK) + 0.008, false);
      } else if (GS === 'bars') {   // off-road: horizontal bars between the round lamps
        for (let i = 0; i < 4; i++) m(box(W * 0.42, 0.035, 0.04), shared.dark, body, 0, clear + lowH * (0.5 + i * 0.09), (L / 2 - RK) + 0.02, false);
      } else if (GS === 'classic') {   // wide chrome mouth
        m(box(W * 0.62, lowH * 0.22, 0.03), shared.dark, body, 0, clear + lowH * 0.5, (L / 2 - RK) + 0.012, false);
        for (let i = 0; i < 9; i++) m(box(0.015, lowH * 0.22, 0.04), shared.chrome, body, (i - 4) * W * 0.07, clear + lowH * 0.5, (L / 2 - RK) + 0.02, false);
      } else if (GS !== 'none') {
        m(box(W * 0.46, lowH * 0.26, 0.03), shared.dark, body, 0, clear + lowH * 0.56, (L / 2 - RK) + 0.012, false);
        m(box(W * 0.46, 0.025, 0.035), shared.chrome, body, 0, clear + lowH * 0.56, (L / 2 - RK) + 0.02, false);
      }
      if (!T.race) m(box(W * 0.6, lowH * 0.1, 0.03), shared.dark, body, 0, clear + lowH * 0.12, (L / 2 - RK) + 0.04, false);
      { const br = brandMaterial(cabinOf(T).brand), d1 = new THREE.CylinderGeometry(0.06, 0.06, 0.01, 18);
        m(d1, br, body, 0, clear + lowH * (GS === 'none' ? 0.7 : 0.72), (L / 2 - RK) + 0.04, false).rotation.x = Math.PI / 2;
        const bk = m(d1, br, body, 0, clear + lowH * 0.82, -L / 2 - 0.03, false); bk.rotation.x = -Math.PI / 2; }
      // rear window frame line + third brake light
      if (!T.convertible) m(box(W * 0.25, 0.04, 0.03), shared.tail, body, 0, clear + lowH + cabH * 0.9, cabZ - cabL * (sporty ? 0.33 : 0.33) - 0.02, false);
      const bumperMat = T.electric || T.luxsuv || T.race || T.cabin === 'mini' ? paint : shared.dark;   // modern cars: body-coloured bumpers
      parts.panels.front = m(rbox(W * 0.9, lowH * 0.22, 0.12, 0.05), bumperMat, body, 0, clear + lowH * 0.2, L / 2 - 0.01);
      parts.panels.rear = m(rbox(W * 0.9, lowH * 0.22, 0.12, 0.05), bumperMat, body, 0, clear + lowH * 0.2, -L / 2 + 0.01);
      m(box(0.5, 0.08, 0.02), shared.white, body, 0, clear + lowH * 0.3, -L / 2 - 0.06); // plate
      m(box(0.5, 0.08, 0.02), shared.white, body, 0, clear + lowH * 0.3, L / 2 + 0.06);
      if (T.taxi) {
        m(box(0.6, 0.18, 0.25), shared.yellow, body, 0, H + 0.08, cabZ);
        m(box(W + 0.01, 0.08, L * 0.6), shared.dark, body, 0, clear + lowH * 0.6, 0);
      }
      if (T.ambulance) {
        // ambulance: red / white flashing bar, a red stripe with the word on both sides and the back
        const lr = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1a1a, emissiveIntensity: 0.15, roughness: 0.3 });
        const lw = new THREE.MeshStandardMaterial({ color: 0x8a8f99, emissive: 0xdfe8ff, emissiveIntensity: 0.15, roughness: 0.3 });
        m(box(W * 0.8, 0.07, 0.3), shared.dark, body, 0, H + 0.035, cabZ + cabL * 0.42);
        parts.sirenR = m(box(0.5, 0.12, 0.25), lr, body, -0.3, H + 0.12, cabZ + cabL * 0.42);
        parts.sirenB = m(box(0.5, 0.12, 0.25), lw, body, 0.3, H + 0.12, cabZ + cabL * 0.42);
        for (const sx of [-1, 1]) m(box(0.12, 0.12, 0.12), lr, body, sx * (W / 2 - 0.1), H - 0.06, -L / 2 + 0.08, false);
        const band = ambulanceBand();
        for (const sx of [-1, 1]) { const pl = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.8, 0.55), band.side); pl.position.set(sx * (W / 2 + 0.05), clear + lowH * 0.75, -0.1); pl.rotation.y = sx * Math.PI / 2; body.add(pl); }
        const bk = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.8, 0.35), band.back); bk.position.set(0, clear + lowH * 1.3, -L / 2 - 0.03); bk.rotation.y = Math.PI; body.add(bk);
      }
      if (T.police) {
        // each patrol car has its own light materials so the lights flash independently
        const lr = new THREE.MeshStandardMaterial({ color: 0x5a0000, emissive: 0xff1a1a, emissiveIntensity: 0.15, roughness: 0.3 });
        const lb = new THREE.MeshStandardMaterial({ color: 0x00104f, emissive: 0x2060ff, emissiveIntensity: 0.15, roughness: 0.3 });
        // light bar: black base, red / blue segments, a small white centre light
        m(box(W * 0.84, 0.07, 0.34), shared.dark, body, 0, H + 0.035, cabZ);
        parts.sirenR = m(box(0.34, 0.11, 0.27), lr, body, -0.21, H + 0.12, cabZ); m(box(0.18, 0.1, 0.25), lr, body, -0.55, H + 0.115, cabZ);
        parts.sirenB = m(box(0.34, 0.11, 0.27), lb, body, 0.21, H + 0.12, cabZ); m(box(0.18, 0.1, 0.25), lb, body, 0.55, H + 0.115, cabZ);
        m(box(0.07, 0.09, 0.27), shared.white, body, 0, H + 0.11, cabZ);
        // grille strobes (flash with the bar)
        m(box(0.12, 0.05, 0.03), lr, body, -0.32, clear + lowH * 0.56, L / 2 + 0.03, false); m(box(0.12, 0.05, 0.03), lb, body, 0.32, clear + lowH * 0.56, L / 2 + 0.03, false);
        // livery: blue band with "משטרה" on both doors, checker line, lettering on the bonnet
        const band = policeBand();
        for (const sx of [-1, 1]) {
          const pl = new THREE.Mesh(new THREE.PlaneGeometry(L * 0.7, lowH * 0.42), band.side); pl.position.set(sx * (W / 2 + 0.05), clear + lowH * 0.58, -0.05); pl.rotation.y = sx * Math.PI / 2; body.add(pl);
        }
        const hood = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.55, 0.2), band.hood); hood.position.set(0, clear + lowH - 0.035, L / 2 - 0.55); hood.rotation.x = -Math.PI / 2; body.add(hood);
        // push bar + antenna
        for (const sx of [-1, 1]) m(box(0.05, 0.34, 0.05), shared.dark, body, sx * 0.33, clear + 0.28, L / 2 + 0.16, false);
        m(box(0.76, 0.045, 0.05), shared.dark, body, 0, clear + 0.42, L / 2 + 0.16, false); m(box(0.76, 0.045, 0.05), shared.dark, body, 0, clear + 0.16, L / 2 + 0.16, false);
        m(new THREE.CylinderGeometry(0.006, 0.006, 0.7, 4), shared.dark, body, 0.35, clear + lowH + 0.35, -L / 2 + 0.4, false);
      }
    }
    if (!T.bus && !T.truck && T.kind === 'car') styleExtras(T, parts, body, paint, parts.dims);
    const fz = wb / 2, rz = -wb / 2, wx = W / 2 - (T.bus || T.truck ? 0.12 : 0.1);   // wheels fill the arches
    for (const [sx, z, front] of [[-1, fz, true], [1, fz, true], [-1, rz, false], [1, rz, false]]) {
      parts.wheels.push(wheel(g, sx * wx, r, z, r, T.tireW ?? 0.26, front, T.rims || ''));
      if (T.bus || T.truck) if (!front) parts.wheels.push(wheel(g, sx * wx, r, z - 1.3, r, 0.24, false));
    }
    parts.wheelR = r;
  } else if (T.kind === 'moto' || T.kind === 'bike') {
    const bike = T.kind === 'bike';
    const BS = T.bikeStyle || '';
    const r = bike ? 0.34 : BS === 'dirt' ? 0.37 : BS === 'cruiser' ? 0.34 : 0.32;
    const frameMat = paint;
    const cyl = (r1, r2, h, n = 12) => new THREE.CylinderGeometry(r1, r2, h, n);
    const rx = (o, a) => { o.rotation.x = a; return o; };
    if (BS === 'cruiser') {
      // cruiser: long and low - teardrop tank, deep fenders, V-twin with chrome, raked forks, big round lamp,
      // pull-back bars, twin pipes, leather saddlebags, backrest and floorboards
      const tank = m(new THREE.SphereGeometry(0.24, 16, 10), frameMat, body, 0, 0.88, 0.25); tank.scale.set(0.95, 0.6, 1.5);
      m(box(0.32, 0.09, 0.5), shared.seat, body, 0, 0.72, -0.2); m(box(0.26, 0.08, 0.22), shared.seat, body, 0, 0.78, -0.5);
      const sb = m(box(0.26, 0.42, 0.03), shared.chrome, body, 0, 1.0, -0.66, false); sb.rotation.x = -0.15;   // sissy bar
      m(box(0.22, 0.2, 0.06), shared.seat, body, 0, 1.08, -0.64);                                              // backrest pad
      for (const sx of [-1, 1]) { const bag = m(rbox(0.16, 0.3, 0.42, 0.06), shared.seat, body, sx * 0.27, 0.62, -0.62); bag.castShadow = true; }   // saddlebags
      m(box(0.26, 0.34, 0.42), shared.dark, body, 0, 0.5, 0.08);
      for (const [sx, a] of [[-0.1, 0.5], [0.1, -0.5]]) { const c2 = m(cyl(0.075, 0.075, 0.3), shared.chrome, body, sx, 0.68, 0.08 + sx); c2.rotation.x = a; }   // V-twin
      for (const sx of [0.18, 0.24]) rx(m(cyl(0.04, 0.045, 1.1), shared.chrome, body, sx, 0.34 + (sx - 0.18) * 1.2, -0.38), Math.PI / 2 - 0.06);   // twin pipes
      for (const sx of [-0.09, 0.09]) rx(m(cyl(0.028, 0.028, 0.95), shared.chrome, body, sx, 0.66, 0.78), -0.55);   // raked forks
      m(box(0.82, 0.03, 0.03), shared.chrome, body, 0, 1.12, 0.52);
      for (const sx of [-0.4, 0.4]) { m(box(0.035, 0.05, 0.12), shared.dark, body, sx, 1.1, 0.44); m(box(0.012, 0.18, 0.012), shared.chrome, body, sx * 0.8, 1.2, 0.5); m(new THREE.SphereGeometry(0.04, 10, 6), shared.chrome, body, sx * 0.8, 1.3, 0.5); }
      const hl = m(cyl(0.12, 0.1, 0.12, 18), shared.chrome, body, 0, 0.98, 0.86); hl.rotation.x = Math.PI / 2;
      parts.lights.push(m(new THREE.CircleGeometry(0.1, 18), shared.head, body, 0, 0.98, 0.925, false));
      rx(m(box(0.18, 0.05, 0.5), frameMat, body, 0, 0.7, 0.92), -0.35);                                      // deep front fender
      rx(m(box(0.24, 0.05, 0.62), frameMat, body, 0, 0.66, -0.9), 0.55);                                      // rear fender
      m(box(0.16, 0.06, 0.04), shared.tail, body, 0, 0.82, -1.16, false);
      for (const sx of [-0.3, 0.3]) m(box(0.14, 0.02, 0.28), shared.dark, body, sx, 0.3, 0.3);                 // floorboards
      parts.seat.set(0, 0.1, -0.2); parts.hip = new THREE.Vector3(0, 0.82, -0.22);
    } else if (BS === 'dirt') {
      // dirt bike: tall and slim - number board, high fender, plastic shrouds, long forks, upswept pipe, wide bars
      m(box(0.22, 0.08, 0.72), shared.seat, body, 0, 1.0, -0.2);
      for (const sx of [-1, 1]) { const sh = m(box(0.04, 0.24, 0.38), frameMat, body, sx * 0.14, 0.95, 0.2); sh.rotation.x = -0.2; }   // radiator shrouds
      m(box(0.2, 0.18, 0.3), frameMat, body, 0, 0.98, 0.18);                                                  // tank
      m(box(0.22, 0.28, 0.3), shared.dark, body, 0, 0.55, 0.02);
      rx(m(cyl(0.024, 0.024, 0.95), shared.dark, body, 0, 0.66, 0.1), 0.6);                                    // frame tube
      rx(m(cyl(0.035, 0.04, 0.7), shared.chrome, body, 0.15, 0.85, -0.45), Math.PI / 2 + 0.5);                // upswept pipe
      for (const sx of [-0.07, 0.07]) rx(m(cyl(0.03, 0.03, 0.95), shared.dark, body, sx, 0.75, 0.6), -0.45); // long forks
      m(box(0.8, 0.03, 0.03), shared.dark, body, 0, 1.2, 0.48);
      for (const sx of [-0.38, 0.38]) m(box(0.035, 0.05, 0.11), shared.dark, body, sx, 1.2, 0.48);
      const nb = m(box(0.26, 0.22, 0.02), shared.white, body, 0, 1.05, 0.62, false); nb.rotation.x = -0.3;    // number board
      const no = new THREE.Mesh(new THREE.PlaneGeometry(0.16, 0.16), numberMaterial(7)); no.position.set(0, 1.05, 0.64); no.rotation.x = -0.3; body.add(no);
      parts.lights.push(m(box(0.1, 0.05, 0.02), shared.head, body, 0, 0.95, 0.66, false));
      rx(m(box(0.13, 0.025, 0.5), frameMat, body, 0, 0.92, 0.78), 0.15);                                     // high front fender
      rx(m(box(0.14, 0.025, 0.5), frameMat, body, 0, 1.0, -0.75), 0.35);                                      // rear fender
      m(box(0.08, 0.04, 0.03), shared.tail, body, 0, 1.04, -0.98, false);
      for (const sx of [-0.18, 0.18]) m(box(0.08, 0.025, 0.05), shared.dark, body, sx, 0.42, -0.08);
      parts.seat.set(0, 0.38, -0.2); parts.hip = new THREE.Vector3(0, 1.08, -0.18);
    } else if (bike) {
      const tube = (len) => new THREE.CylinderGeometry(0.025, 0.025, len, 6);
      const a = m(tube(0.75), frameMat, body, 0, 0.6, 0.05); a.rotation.x = Math.PI / 2.4;
      const b2 = m(tube(0.6), frameMat, body, 0, 0.55, -0.22); b2.rotation.x = -0.3;
      const c = m(tube(0.55), frameMat, body, 0, 0.78, 0.02); c.rotation.x = Math.PI / 2;
      m(box(0.18, 0.05, 0.26), shared.seat, body, 0, 0.92, -0.28);
      m(box(0.55, 0.03, 0.03), shared.dark, body, 0, 1.0, 0.45);
      parts.seat.set(0, 0.32, -0.25); parts.hip = new THREE.Vector3(0, 0.99, -0.28);
    } else {
      // sport motorcycle: tank, seat, tail, engine block, exhaust, forks, round headlight, screen, mirrors, fenders
      const tank = m(new THREE.SphereGeometry(0.22, 14, 10), frameMat, body, 0, 0.93, 0.18); tank.scale.set(0.95, 0.62, 1.35);
      m(box(0.26, 0.09, 0.56), shared.seat, body, 0, 0.92, -0.3);                       // seat
      const tail = m(box(0.22, 0.12, 0.34), frameMat, body, 0, 0.99, -0.62); tail.rotation.x = -0.25;   // tail cowl
      m(box(0.3, 0.32, 0.46), shared.dark, body, 0, 0.55, 0.05);                         // engine
      for (const sx of [-0.09, 0.09]) rx(m(cyl(0.06, 0.06, 0.24), shared.chrome, body, sx, 0.72, 0.2), 0.35); // cylinders
      m(box(0.06, 0.1, 0.92), shared.dark, body, 0, 0.66, 0.04);                         // frame spine
      rx(m(box(0.05, 0.06, 0.62), shared.dark, body, 0.1, 0.4, -0.4), 0.12);             // swing arm
      rx(m(cyl(0.045, 0.055, 0.8), shared.chrome, body, 0.17, 0.42, -0.32), Math.PI / 2 - 0.12); // exhaust
      m(cyl(0.06, 0.06, 0.08), shared.dark, body, 0.17, 0.47, -0.74).rotation.x = Math.PI / 2;
      for (const sx of [-0.07, 0.07]) rx(m(cyl(0.022, 0.022, 0.78), shared.chrome, body, sx, 0.68, 0.62), -0.42); // forks
      m(box(0.12, 0.06, 0.16), shared.dark, body, 0, 1.0, 0.52);                         // steering head
      m(box(0.72, 0.035, 0.035), shared.chrome, body, 0, 1.06, 0.48);                    // handlebar
      for (const sx of [-0.36, 0.36]) m(box(0.035, 0.05, 0.1), shared.dark, body, sx, 1.06, 0.48);   // grips
      for (const sx of [-0.3, 0.3]) { m(box(0.012, 0.16, 0.012), shared.dark, body, sx, 1.14, 0.48); m(box(0.08, 0.05, 0.02), shared.glass, body, sx, 1.22, 0.49); } // mirrors
      const hl = m(cyl(0.085, 0.085, 0.07, 16), shared.chrome, body, 0, 0.98, 0.66); hl.rotation.x = Math.PI / 2;
      parts.lights.push(rx(m(new THREE.CircleGeometry(0.072, 16), shared.head, body, 0, 0.98, 0.7, false), 0));
      const scr = m(box(0.26, 0.2, 0.012), shared.glass, body, 0, 1.13, 0.6, false); scr.rotation.x = -0.45;
      rx(m(box(0.12, 0.03, 0.38), frameMat, body, 0, 0.66, 0.72), -0.2);                 // front fender
      rx(m(box(0.14, 0.03, 0.3), frameMat, body, 0, 0.7, -0.78), 0.5);                   // rear hugger
      m(box(0.14, 0.06, 0.04), shared.tail, body, 0, 0.98, -0.8, false);                 // tail light
      for (const sx of [-0.2, 0.2]) m(box(0.08, 0.025, 0.04), shared.chrome, body, sx, 0.4, -0.08);  // foot pegs
      parts.seat.set(0, 0.3, -0.28); parts.hip = new THREE.Vector3(0, 1.0, -0.3);
    }
    parts.seatMode = 'ride';
    for (const [z, front] of [[T.wheelbase / 2, true], [-T.wheelbase / 2, false]]) {
      const w = wheel(g, 0, r, z, r, bike ? 0.05 : BS === 'cruiser' ? (front ? 0.14 : 0.2) : BS === 'dirt' ? 0.1 : 0.14, front, BS === 'dirt' ? 'offroad' : BS === 'cruiser' ? 'lux' : '');
      parts.wheels.push(w);
    }
    parts.wheelR = r;
  } else if (T.kind === 'boat') {
    // hulls float with the waterline at y = 0 of the model; the vehicle y is kept at the water surface
    const white = new THREE.MeshStandardMaterial({ color: 0xf4f6f8, metalness: 0.2, roughness: 0.35 });
    const hullGeo = (len, wid, h, bowK) => {
      // tapered hull: wide at the stern, pointed at the bow, V-shaped bottom
      const sh = new THREE.Shape();
      sh.moveTo(-wid / 2, -len / 2); sh.lineTo(wid / 2, -len / 2); sh.lineTo(wid / 2, len * (0.5 - bowK));
      sh.quadraticCurveTo(wid / 2, len / 2, 0, len / 2); sh.quadraticCurveTo(-wid / 2, len / 2, -wid / 2, len * (0.5 - bowK)); sh.closePath();
      const g2 = new THREE.ExtrudeGeometry(sh, { depth: h, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.08, bevelSegments: 2, curveSegments: 10 });
      g2.rotateX(Math.PI / 2); g2.translate(0, h - 0.35, 0);
      return mergeVertices(g2);   // indexed, like every other part (so parts can be merged)
    };
    if (T.jetski) {
      m(hullGeo(L, W, 0.55, 0.3), paint, body, 0, 0, 0);
      m(box(W * 0.6, 0.2, L * 0.35), white, body, 0, 0.28, -0.05);                       // deck
      const seat = m(box(0.42, 0.18, 1.0), shared.seat, body, 0, 0.42, -0.45);
      const hood = m(new THREE.SphereGeometry(0.45, 12, 8), paint, body, 0, 0.32, 0.6); hood.scale.set(1.1, 0.55, 1.4);
      m(box(0.08, 0.32, 0.08), shared.dark, body, 0, 0.62, 0.42).rotation.x = -0.5;     // steering column
      m(box(0.7, 0.04, 0.04), shared.chrome, body, 0, 0.78, 0.36);                        // handlebar
      for (const sx of [-0.35, 0.35]) m(box(0.05, 0.06, 0.1), shared.dark, body, sx, 0.78, 0.36);
      m(box(0.18, 0.06, 0.12), shared.dark, body, 0, 0.0, -L / 2 + 0.05);                // jet nozzle
      parts.seat.set(0, 0.04, -0.4); parts.seatMode = 'ride'; parts.hip = new THREE.Vector3(0, 0.55, -0.42);
    } else {
      m(hullGeo(L, W, 0.85, 0.33), white, body, 0, 0, 0);
      m(box(W + 0.04, 0.16, L * 0.86), paint, body, 0, 0.12, -L * 0.04);                 // coloured stripe
      m(box(W - 0.3, 0.06, L * 0.62), new THREE.MeshStandardMaterial({ color: 0xc8a876, roughness: 0.6 }), body, 0, 0.42, -L * 0.12); // teak deck
      for (const sx of [-1, 1]) m(box(0.08, 0.28, L * 0.6), white, body, sx * (W / 2 - 0.08), 0.58, -L * 0.12); // gunwales
      m(box(W * 0.75, 0.55, 0.06), shared.glass, body, 0, 0.82, L * 0.18, false).rotation.x = -0.45; // windshield
      m(box(0.6, 0.5, 0.5), white, body, 0.45, 0.68, L * 0.06);                          // console
      m(new THREE.TorusGeometry(0.17, 0.025, 6, 14), shared.dark, body, 0.45, 0.98, L * 0.03).rotation.x = -0.9; // wheel
      for (const sx of [-0.45, 0.45]) m(box(0.5, 0.35, 0.5), shared.seat, body, sx, 0.6, -L * 0.18); // seats
      m(box(W - 0.4, 0.35, 0.6), shared.seat, body, 0, 0.6, -L * 0.38);                   // rear bench
      const mot = m(box(0.45, 0.75, 0.45), shared.dark, body, 0, 0.55, -L / 2 - 0.2);    // outboard motor
      m(box(0.12, 0.6, 0.18), shared.dark, body, 0, 0.0, -L / 2 - 0.25);
      for (const sx of [-1, 1]) m(box(0.04, 0.04, L * 0.4), shared.chrome, body, sx * (W / 2 - 0.08), 0.95, L * 0.05); // rails
      parts.lights.push(m(box(0.1, 0.06, 0.06), shared.head, body, 0, 0.75, L / 2 - 0.4, false));
      parts.seat.set(0.45, 0.42, -L * 0.03); parts.seatMode = 'drive';
    }
    parts.wheelR = 0;
  } else if (T.kind === 'heli') {
    const cab = m(new THREE.SphereGeometry(1.25, 16, 12), paint, body, 0, 1.55, 1.0);
    cab.scale.set(0.95, 0.95, 1.5);
    const glass = m(new THREE.SphereGeometry(1.1, 16, 12, 0, Math.PI * 2, 0, Math.PI / 2), shared.glass, body, 0, 1.75, 1.7, false);
    glass.rotation.x = Math.PI / 2.2; glass.scale.set(0.95, 0.9, 1.0);
    parts.glassParts.push(glass);
    const boom = m(new THREE.CylinderGeometry(0.18, 0.32, 5, 8), paint, body, 0, 1.8, -3.0);
    boom.rotation.x = Math.PI / 2;
    m(box(0.08, 1.2, 0.8), paint, body, 0, 2.3, -5.3);
    for (const sx of [-1, 1]) {
      m(box(0.08, 0.08, 3.2), shared.dark, body, sx * 0.9, 0.08, 0.8);
      for (const z of [0, 1.8]) m(box(0.06, 0.5, 0.06), shared.dark, body, sx * 0.75, 0.33, z);
    }
    const rotor = new THREE.Group(); rotor.position.set(0, 2.95, 0.6); body.add(rotor);
    m(new THREE.CylinderGeometry(0.15, 0.15, 0.35, 8), shared.dark, rotor, 0, -0.15, 0);
    for (const a of [0, Math.PI / 2]) { const bl = m(box(9.2, 0.04, 0.28), shared.dark, rotor, 0, 0, 0); bl.rotation.y = a; }
    parts.rotor = rotor;
    const tr = new THREE.Group(); tr.position.set(0.12, 2.3, -5.5); body.add(tr);
    m(box(0.03, 1.4, 0.14), shared.dark, tr, 0, 0, 0);
    parts.tailRotor = tr;
    parts.seat.set(0.4, 0.95, 1.2);
    // simple door (left)
    const hinge = new THREE.Group(); hinge.position.set(1.1, 0.8, 1.9); body.add(hinge);
    m(box(0.05, 1.2, 1.1), paint, hinge, 0.02, 0.6, -0.55);
    parts.door = hinge;
    parts.wheelR = 0;
  }
  g.traverse((o) => { if (o.isMesh) o.receiveShadow = false; });
  optimize(parts);
  return parts;
}
