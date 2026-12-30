// The siege of Iskarra (Chapter Four, between the battle on the quays and the admiral).
// While Arin held the quays, the Fire Nation's soldiers came in along the great canal and set the city on fire. On the
// canal bank lies the White Tide Fish, the city's sacred fish (the elders say it keeps the tide breathing) - killed.
// A woman of the city kneels by it: "There is no hope. That's it. We're going to die here." Arin answers - first in his
// own voice, and the voice turns slowly into the Avatar's: "No… there is hope." He steps down into the canal, the water
// rises round him into a giant of water with him glowing in its chest, and its arms sweep the soldiers off both banks
// and the bridge; its fists come down into the canal and the wave puts the fires out.
// Everything heavy (the soldiers, the woman, the fires, the giant's material) is made and drawn once while the screen is
// still black, so nothing new is built while the scene plays (that is where a phone stalls).
import * as THREE from 'three';
import { Soldier, fireBolt } from '../actors/soldier.js';
import { dress } from '../actors/attire.js';
import { rand, damp, dampAngle } from '../core/util.js';
import { SCENES } from './saga.js';
import { OUTER } from '../world/layout.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const O = OUTER.ncity;
const at = (x, z) => V(O.x + x, 0, O.z + z);
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const ss = (a, b, x) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };

// the great canal runs north through the middle of the city (x = 0); its water is at sea level
// (the scene plays on the open square before the palace, where the canal runs past it: no houses on this bank)
export const SIEGE = { canal: at(0, -138), bank: at(14.6, -138) };
const WOMAN = { name: 'אִילָנָה', nameEn: 'Ilana', voice: { g: 'f', pitch: 0.95, rate: 0.92, idx: 2 } };

// ---- living fire over the burning houses: one mesh of crossed flame sheets (the sanctum's fire, drawn the same way) ----
function makeBlaze(g, pts) {
  const lite = LITE || !!g.input?.isTouch, NP = 2, SX = 3, SY = 6;
  const mat = new THREE.ShaderMaterial({
    uniforms: { uT: { value: 0 }, uK: { value: 1 } }, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, fog: false,
    vertexShader: `attribute vec3 aC; attribute vec2 aR; varying vec2 vU; uniform float uT; uniform float uK;
      void main(){ vU = uv; vec3 p = position; float h = uv.y; p.x += sin(uT * 2.3 + p.y * 0.9 + aR.y) * 0.4 * h * h;
        float s = 0.35 + 0.65 * uK; p.x *= s; p.y *= s * (0.9 + 0.14 * sin(uT * 3.1 + aR.y * 1.7)); p.y += (s - 1.0) * 3.0;
        vec3 w = aC + vec3(p.x * cos(aR.x), p.y, -p.x * sin(aR.x)); gl_Position = projectionMatrix * modelViewMatrix * vec4(w, 1.0); }`,
    fragmentShader: `varying vec2 vU; uniform float uT; uniform float uK;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 uv = vU; float y = uv.y, x = (uv.x - 0.5) * 2.0;
        float w = (1.0 - y) * 0.95 + 0.08;
        if (abs(x) - 0.405 * (0.4 + y) > w) discard;
        float f = n(vec2(uv.x * 3.2, y * 2.2 - uT * 1.9)) * 0.55 + n(vec2(uv.x * 6.4 + 3.0, y * 4.4 - uT * 3.1)) * 0.3 + ${lite ? '0.08' : 'n(vec2(uv.x * 12.0, y * 8.0 - uT * 4.0)) * 0.15'};
        float shape = smoothstep(w, w * 0.35, abs(x) + (f - 0.45) * 0.9 * (0.4 + y));
        float body = shape * smoothstep(1.0, 0.25, y + (f - 0.5) * 0.55) * smoothstep(0.0, 0.08, y);
        vec3 col = mix(vec3(1.0, 0.95, 0.7), vec3(1.0, 0.5, 0.12), smoothstep(0.05, 0.45, y + (0.5 - f) * 0.3));
        col = mix(col, vec3(0.55, 0.08, 0.02), smoothstep(0.45, 0.9, y));
        float a = body * uK * ${lite ? '1.25' : '1.0'};
        if (a < 0.01) discard;
        gl_FragColor = vec4(col * (1.6 - y * 0.6) * a, a);
      }` });
  const pos = [], uvs = [], aC = [], aR = [], idx = [];
  pts.forEach((f, i) => {
    const sz = f.s || 1, H = 8 * sz, W = 5.5 * sz;
    for (let k = 0; k < NP; k++) {
      const cx = f.x, cy = f.y + H * 0.42, cz = f.z, yaw = k * Math.PI / NP + i, b = pos.length / 3;
      for (let r = 0; r <= SY; r++) for (let c = 0; c <= SX; c++) { const u = c / SX, v = r / SY; pos.push((u - 0.5) * W, (v - 0.5) * H, 0); uvs.push(u, v); aC.push(cx, cy, cz); aR.push(yaw, i * NP + k); }
      for (let r = 0; r < SY; r++) for (let c = 0; c < SX; c++) { const q = b + r * (SX + 1) + c; idx.push(q, q + 1, q + SX + 1, q + 1, q + SX + 2, q + SX + 1); }
    }
  });
  const geo = new THREE.BufferGeometry(), F = (a, n) => new THREE.Float32BufferAttribute(a, n);
  geo.setAttribute('position', F(pos, 3)); geo.setAttribute('uv', F(uvs, 2)); geo.setAttribute('aC', F(aC, 3)); geo.setAttribute('aR', F(aR, 2)); geo.setIndex(idx);
  const m = new THREE.Mesh(geo, mat); m.frustumCulled = false; m.renderOrder = 3; g.scene.add(m);
  return m;
}

// ---- the giant of water: a body of moving water (a surface that ripples and flows upward, the sky in it at the edges,
// foam streaks), shoulders, a head with two eyes of white light, two long arms with fists. Arin floats in its chest ----
function waterMat(U) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide,
    uniforms: { uT: { value: 0 }, uK: { value: 0 }, uA: { value: 0.35 }, uSun: { value: V(0.35, 0.85, 0.4).normalize() } },
    vertexShader: `uniform float uT; uniform float uA; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vec3 n = normalize(mat3(modelMatrix) * normal);
        float s = sin(w.y * 0.9 - uT * 3.6 + w.x * 0.5) * 0.6 + sin(w.y * 2.1 + uT * 4.7 + w.z * 0.8) * 0.3 + sin(w.x * 1.7 - uT * 2.2 + w.z * 1.3) * 0.25;
        w.xyz += n * s * uA; vN = n; vV = cameraPosition - w.xyz; vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float uT; uniform float uK; uniform vec3 uSun; varying vec3 vN; varying vec3 vV; varying vec3 vW;
      float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }
      void main(){
        vec2 q = vec2(vW.x * 0.35 + vW.z * 0.35, vW.y * 0.22 - uT * 1.1);
        float s1 = n(q * 1.0), s2 = n(q * 2.3 + vec2(5.0, -uT * 0.9)), s3 = n(q * 5.1 + vec2(9.0, -uT * 1.7));
        float s = s1 * 0.55 + s2 * 0.3 + s3 * 0.15;
        vec3 N = normalize(normalize(vN) + 0.5 * vec3(s1 - 0.5, s2 - 0.5, s3 - 0.5)), Vv = normalize(vV);
        float nv = clamp(abs(dot(N, Vv)), 0.0, 1.0), fr = 1.0 - nv; fr = fr * fr;
        vec3 col = mix(vec3(0.02, 0.16, 0.26), vec3(0.12, 0.52, 0.66), s);
        col = mix(col, vec3(0.62, 0.8, 0.94), clamp(0.08 + fr * 0.6, 0.0, 1.0));
        float sp = max(dot(reflect(-Vv, N), uSun), 0.0); sp *= sp; sp *= sp; sp *= sp; sp *= sp;
        col += vec3(1.0, 0.96, 0.9) * sp * 2.0;
        float foam = smoothstep(0.62, 0.9, s2 * 0.6 + s3 * 0.5);
        col = mix(col, vec3(0.92, 0.97, 1.0), foam * 0.8);
        col += vec3(0.25, 0.55, 0.85) * 0.25;   // the light of the Avatar inside it
        gl_FragColor = vec4(col, clamp((0.5 + fr * 0.4 + foam * 0.35 + sp) * uK, 0.0, 0.94));
      }` });
}
function makeGiant(g) {
  const M = waterMat(), G = new THREE.Group(), sph = new THREE.SphereGeometry(1, 20, 14), cap = new THREE.CapsuleGeometry(1, 1, 6, 14);
  const part = (geo, x, y, z, sx, sy, sz, parent = G) => { const m = new THREE.Mesh(geo, M); m.position.set(x, y, z); m.scale.set(sx, sy, sz); m.frustumCulled = false; m.renderOrder = 9; parent.add(m); return m; };
  // one body, turned on a lathe from its outline: rising wide out of the canal, a waist, the chest, broad shoulders,
  // the neck and the head - so it reads as one creature of water, not a heap of balls
  const prof = [[8.5, -2], [7.2, 0.5], [5.4, 3], [4.3, 5.5], [4.4, 8], [5.4, 10.5], [6.3, 13], [6.9, 14.6], [6.2, 15.8], [3.6, 16.7], [1.9, 17.3], [1.7, 18], [2.4, 18.8], [2.75, 20], [2.6, 21.3], [1.9, 22.4], [0.9, 23.1], [0.01, 23.3]];
  const body = part(new THREE.LatheGeometry(prof.map(([r, y]) => new THREE.Vector2(r, y)), 30), 0, 0, 0, 1, 1, 0.72);
  const head = { rotation: { x: 0 } };   // (the head is part of the body; it nods with the whole of it)
  const eyeM = new THREE.MeshBasicMaterial({ color: new THREE.Color(2.4, 2.8, 3.2), transparent: true, opacity: 0, depthWrite: false, toneMapped: false });
  const eyes = [-1, 1].map((s) => { const e = new THREE.Mesh(sph, eyeM); e.position.set(s * 0.95, 20.4, 1.85); e.scale.set(0.55, 0.3, 0.2); e.rotation.y = s * 0.3; e.renderOrder = 10; G.add(e); return e; });
  const arm = (s) => {
    const sh = new THREE.Group(); sh.position.set(s * 6.4, 14.8, 0); G.add(sh);
    part(sph, 0, 0, 0, 2.5, 2.5, 2.2, sh);
    part(cap, 0, -3.4, 0, 1.75, 3.1, 1.6, sh);
    const el = new THREE.Group(); el.position.set(0, -6.8, 0); sh.add(el);
    part(cap, 0, -3.0, 0, 1.45, 2.8, 1.4, el);
    part(sph, 0, -6.5, 0, 2.3, 2.5, 2.2, el);
    return { sh, el, s };
  };
  const arms = [arm(-1), arm(1)];
  G.visible = false; g.scene.add(G);
  return { G, M, eyeM, eyes, arms, head, body,
    fist(i) { const a = arms[i]; return a.el.localToWorld(V(0, -6.5, 0)); },
    dispose() { G.removeFromParent(); G.traverse((o) => { if (o.isMesh) o.geometry.dispose?.(); }); M.dispose(); eyeM.dispose(); } };
}

// the White Tide Fish: long and silver-white, pale blue fins, a soft glow still fading from it; a black burn on its side
function makeFish(g, p, yaw) {
  const G = new THREE.Group(), body = new THREE.MeshStandardMaterial({ color: 0xe8eef2, roughness: 0.35, metalness: 0.25, emissive: 0x6aa8d8, emissiveIntensity: 0.25 });
  const fin = new THREE.MeshStandardMaterial({ color: 0x9fd0f0, roughness: 0.5, transparent: true, opacity: 0.85, side: THREE.DoubleSide, emissive: 0x3a78b0, emissiveIntensity: 0.3 });
  const b = new THREE.Mesh(new THREE.SphereGeometry(1, 18, 12), body); b.scale.set(0.34, 0.26, 0.95); G.add(b);
  const tri = (w, h) => { const s = new THREE.Shape(); s.moveTo(0, 0); s.lineTo(-w / 2, h); s.quadraticCurveTo(0, h * 0.7, w / 2, h); s.lineTo(0, 0); return new THREE.ShapeGeometry(s, 6); };
  const tail = new THREE.Mesh(tri(0.9, 0.75), fin); tail.rotation.set(-Math.PI / 2, 0, 0); tail.position.set(0, 0, -0.88); tail.rotation.y = 0; G.add(tail);
  const dors = new THREE.Mesh(tri(0.5, 0.42), fin); dors.position.set(0, 0.2, 0.05); dors.rotation.set(0, Math.PI / 2, Math.PI); dors.scale.y = -1; G.add(dors);
  for (const s of [-1, 1]) { const pf = new THREE.Mesh(tri(0.3, 0.32), fin); pf.position.set(s * 0.3, -0.06, 0.35); pf.rotation.set(-Math.PI / 2 - 0.4, 0, s * 0.9); G.add(pf); }
  const eye = new THREE.Mesh(new THREE.SphereGeometry(0.05, 8, 6), new THREE.MeshStandardMaterial({ color: 0x1a2230, roughness: 0.2 })); eye.position.set(0.25, 0.06, 0.7); G.add(eye);
  const burn = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 8), new THREE.MeshStandardMaterial({ color: 0x1a1412, roughness: 1 })); burn.scale.set(0.12, 0.17, 0.3); burn.position.set(0.24, 0.02, 0.05); G.add(burn);
  G.rotation.set(0, yaw, Math.PI / 2 * 0.92);   // lying on its side
  G.position.copy(p); G.position.y += 0.27; G.scale.setScalar(1.1);
  G.traverse((o) => { if (o.isMesh) o.castShadow = true; });
  g.scene.add(G);
  return { G, body, burn, dispose() { G.removeFromParent(); G.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose?.(); } }); } };
}

// the houses burning round the square by the canal: points on the roofs (where the ground the feet would stand on is
// well above the earth, a house is standing there)
export function siegeFires(g) {
  const gy = (x, z) => g.collision.groundAt(x, z, 1e9), rr = (a, b) => a + Math.random() * (b - a), roof = (x, z) => gy(x, z) - g.terrain.heightAt(x, z) > 2.5, fires = [];
  for (let i = 0; i < 400 && fires.length < (LITE ? 9 : 14); i++) { const s = i % 2 ? 1 : -1, x = O.x + s * rr(17, 75), z = O.z + rr(-175, -80);
    if (roof(x, z) && !fires.some((f) => Math.hypot(f.x - x, f.z - z) < 9)) fires.push({ x, y: gy(x, z) - 0.6, z, s: rr(1.1, 1.7) }); }
  return fires;
}
export const SIEGE_ON = { v: false, giant: false, left: 0, phase: 0, sunk: 0, center: null };   // the fight in the burning streets is on (the quest's objective reads it)

// ---- the part you play: when the quays are held, the city is found burning. Arin runs through the streets to the
// great canal and stops the soldiers setting it on fire; when the last of them falls, the scene by the canal follows,
// and after it the admiral comes ashore ----
export class SiegePlay {
  constructor(game) { this.game = game; this.on = false; this.starting = false; this.ending = false; this.foes = []; this.fires = null; this.blaze = null; this.t = 0; }
  begin() { if (this.on || this.starting || this.ending) return; this.starting = true; this.game.saga.scene('siegeOpen').finally(() => { this.starting = false; }); }
  update(dt) {
    const g = this.game; if (this.giantOn && this.gs) { try { this._giant(dt); } catch (e) { console.warn('giant', e); } return; }
    if (!this.blaze) return;
    this.t += dt; this.blaze.material.uniforms.uT.value = this.t;
    if (Math.random() < 0.4 && this.fires?.length) { const f = this.fires[(Math.random() * this.fires.length) | 0]; g.particles.emit({ pos: V(f.x, f.y + 5 * f.s, f.z), count: 1, radius: 1, vel: V(0.6, 2.6, 0.3), life: [2.2, 3.6], size: [2.5, 6], color: 0x2a2420, alpha: [0.5, 0], sprite: 'smoke', drag: 0.25 }); }
    if (!this.on || g.cinema.active || g.player.dead) return;
    if (!this.foes.some((e) => e.alive)) { this.on = false; SIEGE_ON.v = false; this.ending = true; g.hud?.questUpdate();
      g.saga.scene('siege').finally(() => { this.ending = false; }); }
  }
  // ---- the water giant, yours to move: walk it through the city to the sea and break the fleet ----
  startGiant(made, o) {
    const g = this.game, hero = g.player, GI = made.giant, G = GI.G;
    this.gs = { made, o, GI, G, pos: G.position.clone(), yaw: G.rotation.y, spd: 0, walk: 0, t: 0, atk: null, side: 1, shown: 0, hitT: 0 };
    this.giantOn = true; SIEGE_ON.giant = true; SIEGE_ON.left = made.ships.length; SIEGE_ON.phase = 1; SIEGE_ON.sunk = 0; SIEGE_ON.center = made.fleetC?.clone() || null;
    hero.scripted = true; hero.scriptSpeed = 0; hero.char.pose = { kind: 'spread', k: 1, dur: 0.1, hold: true };
    g.cam.big = { focus: G.localToWorld(V(0, 13, 0)), dist: 40 }; g.cam.mode = 'follow'; g.cam.yaw = G.rotation.y + Math.PI; g.cam.pitch = 0.32;
    g.hud?.banner('ענק המים', 'לך/לכי אל הצי · כוח = סילון מים · B = שתי הידיים למטה · טבע/י שתי ספינות', 5.5);
    g.hud?.questUpdate(); document.body.classList.add('giantMode');   // (only the giant's own two buttons on the screen)
  }
  _giant(dt) {
    const g = this.game, S = this.gs, GI = S.GI, G = S.G, hero = g.player, I = g.input, T = I.touch, made = S.made, A = g.avatar;
    const locked = g.cinema.active || g.dialogue?.active || g.uiBlocking; S.t += dt;
    S.o.base?.(dt);   // the fires, the smoke, the ships sailing
    // walking: the joystick, as for Arin himself (relative to the camera)
    const [mx, my] = locked ? [0, 0] : I.move(), cy = g.cam.yaw;
    let wx = -Math.sin(cy) * my + Math.cos(cy) * mx, wz = -Math.cos(cy) * my - Math.sin(cy) * mx; const mag = Math.min(1, Math.hypot(wx, wz));
    if (mag > 0.05) S.yaw = dampAngle(S.yaw, Math.atan2(wx, wz), 2.4, dt);
    const busy = S.atk ? 0.35 : 1;
    S.spd = damp(S.spd, mag * busy * ((!locked && (I.down('ShiftLeft') || T.sprint)) ? 17 : 12), 3, dt);
    S.pos.x += Math.sin(S.yaw) * S.spd * dt; S.pos.z += Math.cos(S.yaw) * S.spd * dt;
    { const dx = S.pos.x - O.x, dz = S.pos.z - (O.z - 200), d = Math.hypot(dx, dz); if (d > 330) { S.pos.x = O.x + dx / d * 330; S.pos.z = O.z - 200 + dz / d * 330; } }   // (the city and its harbour)
    const wy = g.terrain.waterAt(S.pos.x, S.pos.z), gy0 = wy !== null ? Math.max(wy, g.terrain.heightAt(S.pos.x, S.pos.z)) : g.terrain.heightAt(S.pos.x, S.pos.z);   // (on the water it stands on the surface: it is the water)
    S.pos.y = damp(S.pos.y, gy0 - 0.8, 4, dt);
    G.position.copy(S.pos); G.rotation.y = S.yaw; G.scale.setScalar(1.3);
    GI.M.uniforms.uT.value += dt; GI.M.uniforms.uK.value = 1; GI.eyeM.opacity = 1;
    // its stride: a heavy sway of the body, the arms swinging
    S.walk += dt * S.spd * 0.32; const sw = Math.sin(S.walk), k = Math.min(1, S.spd / 6);
    GI.body.rotation.z = sw * 0.05 * k; GI.body.rotation.x = 0.05 * k;
    // blows: Power - one arm sweeps across in front; B (or jump) - both fists come down
    if (!locked && !S.atk) {
      const atC = SIEGE_ON.phase === 2 && SIEGE_ON.center && Math.hypot(S.pos.x - SIEGE_ON.center.x, S.pos.z - SIEGE_ON.center.z) < 40;
      if (atC && (I.mouse.leftPressed || T.cast0 || I.hit('KeyB') || T.grand || I.hit('Space') || T.jumpPressed)) { S.atk = { kind: 'tsunami', t: 0, hit: false }; SIEGE_ON.phase = 3; g.hud?.questUpdate(); g.audio.play('waterStream', S.pos); g.audio.play('thunder', null, 0.7); }
      else if (I.mouse.leftPressed || T.cast0) { S.side = -S.side; S.atk = { kind: 'jet', t: 0, s: S.side, hit: false, ships: new Set() }; g.audio.play('waterStream', S.pos); }
      else if (I.hit('KeyB') || T.grand || I.hit('Space') || T.jumpPressed) { S.atk = { kind: 'slam', t: 0, hit: false }; g.audio.play('waterStream', S.pos); }
    }
    for (const a of GI.arms) {
      let x = -0.15 + Math.sin(S.walk + (a.s > 0 ? 0 : Math.PI)) * 0.35 * k, y = 0, z = a.s * 0.25, el = -0.2;
      const P = S.atk;
      if (P?.kind === 'sweep' && a.s === P.s) { const on = ss(0, 0.25, P.t) * (1 - ss(0.75, 1.0, P.t)), w = ss(0.2, 0.6, P.t); x = -0.15 - 0.85 * on; y = on * (a.s > 0 ? 1.3 - 2.3 * w : -1.3 + 2.3 * w); z = a.s * 0.25 * (1 - on); el = -0.35 * on; }
      if (P?.kind === 'jet' && a.s === P.s) { const on = ss(0, 0.22, P.t) * (1 - ss(0.82, 1.0, P.t)); x = -0.15 - 1.4 * on; y = 0; z = a.s * 0.25 * (1 - 0.6 * on); el = -0.05 * on; }
      if (P?.kind === 'tsunami') { const upk = ss(0, 0.3, P.t) * (1 - ss(0.75, 1, P.t)); x = -0.15 - 2.9 * upk; y = 0; z = a.s * (0.25 + 0.5 * upk); el = 0; }
      if (P?.kind === 'slam') { const upk = ss(0, 0.35, P.t) * (1 - ss(0.4, 0.6, P.t)), dn = ss(0.4, 0.6, P.t) * (1 - ss(0.95, 1.25, P.t)); x = -0.15 - 2.7 * upk - 0.75 * dn; y = 0; z = a.s * 0.18; el = -0.35 * dn; }
      a.sh.rotation.set(x, y, z); a.el.rotation.set(el, 0, 0);
    }
    if (S.atk) { const P = S.atk; P.t += dt / (P.kind === 'slam' ? 1.3 : P.kind === 'tsunami' ? 2.4 : 1.3);
      if (P.kind === 'jet') this._jet(dt, P);
      if (P.kind === 'tsunami' && !P.hit && P.t >= 0.35) { P.hit = true; this._tsunami(); }
      const hitAt = P.kind === 'slam' ? 0.55 : 9;
      if (!P.hit && P.t >= hitAt) { P.hit = true;
        const f = V(Math.sin(S.yaw), 0, Math.cos(S.yaw)), c0 = S.pos.clone().addScaledVector(f, P.kind === 'slam' ? 13 : 10); c0.y = 0.3;
        const R = P.kind === 'slam' ? 18 : 16;
        g.cinema.shake?.(P.kind === 'slam' ? 1.0 : 0.6); g.audio.play('splash', c0); if (P.kind === 'slam') g.audio.play('thunder', null, 0.5);
        g.particles.emit({ pos: c0, count: LITE ? 40 : 80, radius: 3, radial: 12, vel: V(0, 8, 0), velSpread: 3, life: [0.8, 1.8], size: [1, 3.2], color: 0xf4faff, alpha: [0.85, 0], sprite: 'dust', drag: 0.6 });
        for (const e of g.enemies) if (e.alive && e.pos.distanceTo(c0) < R + 2) { e.invuln = false; const d = e.pos.clone().sub(S.pos).setY(0).normalize(); e.hit(999, 'water', d, 14, null, { quiet: true }); e.vel?.set(d.x * 15, 0, d.z * 15); e.vy = 10; }
        for (const sh of made.ships) { if (sh.sinkT >= 0 || !sh.o.parent) continue; if (Math.hypot(sh.o.position.x - c0.x, sh.o.position.z - c0.z) < R + 16) { sh.hp -= P.kind === 'slam' ? 2 : 1; g.audio.play('crack', sh.o.position); g.magic.splash?.(sh.o.position.clone(), 3);
            if (sh.hp <= 0) this._sunk(sh); } }
        // the fires near the blow go out in steam
        made.fireK = Math.max(0, made.fireK - 0.08);
      }
      if (P.t >= 1) S.atk = null;
    }
    // Arin, in its chest, glowing through the water
    const ch = G.localToWorld(V(0, 11.5, 0.3)); hero.pos.lerp(V(ch.x, ch.y - 1.0, ch.z), Math.min(1, dt * 6)); hero.yaw = S.yaw; hero.vel.set(0, 0, 0); hero.lastHurt = 0; hero.hp = hero.maxHp;
    if (A) { if (!A.active && !A.waking && !A._closing) A.begin(); A.charge = 100; } hero.char.eyesClosed = 0; hero.char.browDown = 1;
    if (Math.random() < 0.5) g.particles.emit({ pos: ch, count: 1, life: [0.3, 0.5], size: [2.2, 3.6], color: 0x9fd8ff, intensity: 2.4, alpha: [0.45, 0], sprite: 'glow', add: true, exact: true });
    if (S.spd > 1 && Math.random() < 0.7) g.particles.emit({ pos: V(S.pos.x, 0.3, S.pos.z), count: 3, radius: 4, vel: V(0, 3, 0), velSpread: 2, life: [0.6, 1.2], size: [1, 2.5], color: 0xf2f8ff, alpha: [0.7, 0], sprite: 'dust', drag: 0.8 });
    g.cam.big.focus.copy(G.localToWorld(V(0, 13, 0)));
    // the wave: it runs out over the sea and throws every ship it meets into the air
    if (S.wave) this._waveTick(dt);
    // every ship sunk: the end of it
    if (!S.done && made.ships.length && made.ships.every((q) => q.sinkT >= 0 || q.fly) && (!S.wave || S.wave.r > S.wave.max * 0.8)) { S.done = true; this.giantOn = false; this.ending = true;
      g.saga.scene('siegeEnd').then(() => g.saga.scene('admiral')).finally(() => { this.ending = false; }); }
  }
  // a ship goes down; two of them, and the rest wait for the wave
  _sunk(sh) {
    const g = this.game, made = this.gs.made; if (sh.sinkT >= 0 || sh.fly) return; sh.sinkT = 0; g.audio.play('shatter', sh.o.position); g.magic.splash?.(sh.o.position.clone(), 4);
    SIEGE_ON.left = made.ships.filter((q) => q.sinkT < 0 && !q.fly).length; SIEGE_ON.sunk++;
    if (SIEGE_ON.phase === 1 && SIEGE_ON.sunk >= 2) { SIEGE_ON.phase = 2; g.hud?.banner('עכשיו — הצונאמי!', 'לך/לכי למרכז הצי ולחץ/י כוח: גל ענק על כל הספינות', 5); }
    else g.hud?.toast(`⚓ ספינה טבעה!`);
    g.hud?.questUpdate();
  }
  // Power: a jet of water out of the giant's hand, down onto the ground ahead - soldiers swept off, a ship struck hard
  _jet(dt, P) {
    const g = this.game, S = this.gs, G = S.G, made = S.made; if (P.t < 0.22 || P.t > 0.85) return;
    const H = G.localToWorld(V(P.s * 3.2, 14.5, 9)), f = V(Math.sin(S.yaw), 0, Math.cos(S.yaw)), Tg = S.pos.clone().addScaledVector(f, 34); Tg.y = Math.max(0, g.terrain.heightAt(Tg.x, Tg.z));
    const d = Tg.clone().sub(H), L = d.length(); d.multiplyScalar(1 / L);
    g.particles.emit({ pos: H, count: LITE ? 3 : 6, radius: 0.8, vel: d.clone().multiplyScalar(46), velSpread: 2.5, life: [0.55, 0.8], size: [1.4, 3.4], color: 0xeaf6ff, alpha: [0.85, 0.1], sprite: 'dust', drag: 0.1 });
    if (Math.random() < (LITE ? 0.35 : 0.7)) g.particles.emit({ pos: Tg, count: LITE ? 4 : 8, radius: 2.5, radial: 9, vel: V(0, 7, 0), velSpread: 3, life: [0.6, 1.3], size: [1, 2.8], color: 0xf4faff, alpha: [0.8, 0], sprite: 'dust', drag: 0.6 });
    S.hitT -= dt; if (S.hitT > 0) return; S.hitT = 0.1;
    const q = new THREE.Vector3();
    for (const e of g.enemies) { if (!e.alive) continue; q.copy(e.pos).sub(H); const t = Math.max(0, Math.min(L, q.dot(d))); const near = H.clone().addScaledVector(d, t);
      if (near.distanceTo(e.pos) < 5 || e.pos.distanceTo(Tg) < 9) { e.invuln = false; e.flee = null; e.hit(999, 'water', f, 16, null, { quiet: true }); e.vel?.set(f.x * 18, 0, f.z * 18); e.vy = 9; } }
    for (const sh of made.ships) { if (sh.sinkT >= 0 || sh.fly || !sh.o.parent || P.ships.has(sh)) continue;
      if (Math.hypot(sh.o.position.x - Tg.x, sh.o.position.z - Tg.z) < 24) { P.ships.add(sh); sh.hp -= 1; g.audio.play('crack', sh.o.position); g.magic.splash?.(sh.o.position.clone(), 3); g.cinema.shake?.(0.35); if (sh.hp <= 0) this._sunk(sh); } }
    made.fireK = Math.max(0, made.fireK - dt * 0.15);
  }
  // the great wave, from the middle of the fleet outward
  _tsunami() {
    const g = this.game, S = this.gs, W = S.made.wave; g.cinema.shake?.(1.2); g.audio.play('splash', S.pos); g.audio.play('waterStream', S.pos); g.audio.play('thunder', null, 0.9);
    S.wave = { r: 4, max: 230, c: S.pos.clone() };
    if (W) { W.visible = true; W.position.set(S.pos.x, 0, S.pos.z); }
    g.cam.big.dist = 62;
  }
  _waveTick(dt) {
    const g = this.game, S = this.gs, w = S.wave, W = S.made.wave; w.r += dt * (w.r < 60 ? 38 : 30);
    const k = Math.min(1, w.r / w.max), h = 15 * (1 - k * 0.7);
    if (W) { W.scale.set(w.r, h, w.r); W.material.opacity = 0.75 * (1 - ss(0.75, 1, k)); if (k >= 1) W.visible = false; }
    if (k < 1) for (let i = 0; i < (LITE ? 3 : 7); i++) { const a = Math.random() * 6.283; g.particles.emit({ pos: V(w.c.x + Math.cos(a) * w.r, h * 0.9, w.c.z + Math.sin(a) * w.r), count: 1, vel: V(Math.cos(a) * 14, 5, Math.sin(a) * 14), velSpread: 2, life: [0.6, 1.2], size: [2, 4.5], color: 0xf4faff, alpha: [0.85, 0], sprite: 'dust', drag: 0.5 }); }
    for (const sh of S.made.ships) { if (sh.sinkT >= 0 || sh.fly || !sh.o.parent) continue; const d = Math.hypot(sh.o.position.x - w.c.x, sh.o.position.z - w.c.z);
      if (d < w.r) { const ax = (sh.o.position.x - w.c.x) / Math.max(1, d), az = (sh.o.position.z - w.c.z) / Math.max(1, d);
        sh.fly = { vy: rand(20, 28), vx: ax * rand(12, 18), vz: az * rand(12, 18), sx: rand(-1.4, 1.4), sz: rand(-1.8, 1.8) }; g.audio.play('crack', sh.o.position);
        SIEGE_ON.left = S.made.ships.filter((q) => q.sinkT < 0 && !q.fly).length; g.hud?.questUpdate(); } }
    for (const e of g.enemies) if (e.alive && e.tag === 'siege' && Math.hypot(e.pos.x - w.c.x, e.pos.z - w.c.z) < w.r) { e.invuln = false; e.hit(999, 'water', V(0, 0, 1), 10, null, { quiet: true }); }
  }
  clear(fires = false) {
    const g = this.game; for (const e of this.foes) { try { if (!e.gone) e.remove(); } catch (er) { /* */ } } this.foes = [];
    if (fires && this.blaze) { this.blaze.removeFromParent(); this.blaze.geometry.dispose(); this.blaze.material.dispose(); this.blaze = null; this.fires = null; }
  }
}


// ---- the siege fleet: warships out at sea, sailing in towards the harbour; each one takes a couple of blows from the giant ----
// (one warship is built, its parts merged into one mesh per material, and the fleet is copies of it: fifteen ships
// for the draw calls of two or three, so the screen does not stall when the whole fleet is in view)
function fleetModel(g) {
  const src = SCENES.makeWarship.call(g.saga); src.removeFromParent(); src.updateMatrixWorld(true);
  const groups = new Map();
  src.traverse((o) => { if (!o.isMesh || Array.isArray(o.material)) return; let geo = o.geometry.index ? o.geometry.toNonIndexed() : o.geometry.clone(); geo.applyMatrix4(o.matrixWorld);
    const keep = ['position', 'normal', 'uv', 'color'].filter((n) => geo.attributes[n]); for (const n of Object.keys(geo.attributes)) if (!keep.includes(n)) geo.deleteAttribute(n);
    if (!geo.attributes.normal) geo.computeVertexNormals();
    const key = o.material.uuid + '|' + keep.join(','); if (!groups.has(key)) groups.set(key, { m: o.material, list: [] }); groups.get(key).list.push(geo); });
  const out = new THREE.Group();
  for (const { m, list } of groups.values()) { let mg = null; try { mg = mergeGeometries(list); } catch (e) { mg = null; } if (!mg) continue; for (const q of list) q.dispose(); const me = new THREE.Mesh(mg, m); me.castShadow = false; me.receiveShadow = false; out.add(me); }
  src.traverse((o) => { if (o.isMesh) o.geometry.dispose(); });
  return out;
}
export const FLEET_C = () => at(40, -330);
function siegeShips(g) {
  const T = g.terrain, out = [], C = FLEET_C(), M = fleetModel(g), n = 15;
  // three rows of five round the middle of the fleet, a little uneven
  for (let i = 0; i < n; i++) { const row = Math.floor(i / 5), col = i % 5;
    let p = V(C.x + (col - 2) * 46 + (row % 2) * 18 + rand(-6, 6), 0, C.z + (row - 1) * 52 + rand(-6, 6));
    for (let k = 0; k < 10 && T.waterAt(p.x, p.z) === null; k++) p.z -= 15;   // out on the water
    const o = M.clone(); o.position.set(p.x, 0, p.z - 70); o.rotation.y = rand(-0.15, 0.15); g.scene.add(o);
    out.push({ o, goal: p, hp: 2, sinkT: -1, ph: rand(0, 6), fly: null }); }
  out.model = M;
  return out;
}
function sailShips(ships, dt) {
  const tt = performance.now() / 1000;
  for (const s of ships) { const o = s.o; if (!o.parent) continue;
    if (s.fly) { const F = s.fly; F.vy -= 16 * dt; o.position.x += F.vx * dt; o.position.z += F.vz * dt; o.position.y += F.vy * dt; o.rotation.x += F.sx * dt; o.rotation.z += F.sz * dt;
      if (F.vy < 0 && o.position.y < 0) { s.fly = null; s.sinkT = 2; o.position.y = 0; } continue; }
    if (s.sinkT >= 0) { s.sinkT += dt; o.position.y -= dt * (0.6 + s.sinkT * 0.9); o.rotation.z += dt * 0.12 * (s.ph > 3 ? 1 : -1); o.rotation.x += dt * 0.05; if (s.sinkT > 7) o.removeFromParent(); continue; }
    const d = s.goal.z - o.position.z; if (d > 0.5) o.position.z += Math.min(d, dt * 3.2);
    o.position.y = Math.sin(tt * 0.7 + s.ph) * 0.08; o.rotation.z = Math.sin(tt * 0.9 + s.ph) * 0.015; }
}
// everything the siege made goes away; he is put back on the quays, where the admiral is coming ashore
function siegeCleanup(g, saga, made, R, T) {
  const hero = g.player, ch4 = saga.ch4;
  for (const s of made.foes) { try { if (!s.gone) s.remove(); } catch (e) { /* */ } }
  g.enemies = g.enemies.filter((e) => e.tag !== 'siege');
  if (made.woman) { ch4.actors = ch4.actors.filter((a) => a !== made.woman); made.woman.char.removeFrom(g.scene); try { made.woman.char.dispose?.(); } catch (e) { /* */ } made.woman = null; }
  if (made.blaze) { made.blaze.removeFromParent(); made.blaze.geometry.dispose(); made.blaze.material.dispose(); made.blaze = null; }
  made.giant?.dispose(); made.giant = null; made.fish?.dispose(); made.fish = null; if (made.light) { g.magic.freeLight(made.light); made.light = null; }
  for (const s of made.ships || []) s.o.removeFromParent(); if (made.ships?.model) made.ships.model.traverse((o) => { if (o.isMesh) o.geometry.dispose(); }); made.ships = [];
  if (made.wave) { made.wave.removeFromParent(); made.wave.geometry.dispose(); made.wave.material.dispose(); made.wave = null; }
  if (made.admiral) { made.admiral.removeFrom(g.scene); try { made.admiral.dispose?.(); } catch (e) { /* */ } made.admiral = null; }
  SIEGE_ON.phase = 0; SIEGE_ON.center = null;
  g.sky.fireGlow = 0; saga.avatarQuiet?.(); g.cam.big = null; document.body.classList.remove('giantMode');
  for (const n of [R, T]) if (n) n.held = false;
  hero.scripted = false; hero.scriptSpeed = 0; hero.char.pose = null; hero.char.browDown = 0; hero.char.browUp = 0; hero.char.smile = 0; hero.char.eyesClosed = 0; hero.char.play(null, 0.3);
  hero.hp = Math.max(hero.hp, hero.maxHp * 0.6);
  const h = V(O.x + 55, 0, O.z - 196); hero.place(h.x, h.z, Math.PI); for (const [n, k] of [[R, 1.6], [T, -1.6]]) n?.placeAt?.(h.clone().add(V(k, 0, 1.8)), Math.PI);
}

export async function siegeOpenScene(c, g, saga) {
  const SP = saga.ch4.siegePlay, R = g.companion?.inParty ? g.companion : null, gy = (x, z) => g.collision.groundAt(x, z, 1e9);
  await c.fade(1, 0.8);
  c.mood('battle');
  g.sky.time = 6.6; g.sky.envTimer = 0; g.sky.setWeather('fog'); g.sky.weatherTimer = 99999;
  SP.clear(true);
  SP.fires = siegeFires(g); SP.blaze = makeBlaze(g, SP.fires);
  // the soldiers by the canal (made now, behind the black, not in the middle of the fight)
  const spots = [[24, -128], [29, -146], [21, -156], [33, -136]].slice(0, LITE ? 3 : 4);
  for (const [x0, z0] of spots) {
    let x = x0, z = z0; for (let k = 0; k < 12 && (gy(O.x + x, O.z + z) - g.terrain.heightAt(O.x + x, O.z + z) > 0.6 || g.terrain.heightAt(O.x + x, O.z + z) < 1); k++) z += (k % 2 ? 1 : -1) * k * 1.5;
    try { const off = SP.foes.length === 0; const s = await Soldier.create(g, at(x, z), { tag: 'siege', hp: off ? 120 : 75, dmg: 8, yaw: 0.8, passive: true, cape: off ? 0x1a0c0a : undefined, capeLen: 1.1 });
      try { dress(s.char, 'fire', off ? 'officer' : 'soldier'); } catch (e) { /* plain */ }
      g.enemies.push(s); SP.foes.push(s);
    } catch (e) { console.warn('siege soldier', e); }
  }
  try { g.renderer.compile(g.scene, g.camera); } catch (e) { /* */ }
  const ctr = SIEGE.canal;
  c.shot(ctr.clone().add(V(-30, 26, 40)), ctr.clone().add(V(10, 4, -20)), { to: ctr.clone().add(V(-18, 18, 24)), dur: 9, fov: 52 });
  await c.fade(0, 1.0);
  g.audio.play('fireBoom', ctr); c.shake(0.3);
  for (let i = 0; i < 3; i++) { const s = SP.foes[i % Math.max(1, SP.foes.length)], f = SP.fires[(i * 3) % Math.max(1, SP.fires.length)]; if (s && f) { const from = s.pos.clone().setY(s.pos.y + 1.4); fireBolt(g, from, V(f.x, f.y + 2, f.z).sub(from).normalize(), 0, null, 26, { life: 3, scene: true }); } }
  await c.narrate('While Arin held the quays, the soldiers came in along the great canal. Iskarra was burning.', 'בזמן שארין החזיק את הרציפים, החיילים חדרו לאורך התעלה הגדולה. איסקרה בערה.');
  if (R) { c.closeUp(R); await c.say(R, "Arin! They came in by the canal - the whole city is on fire!", 'ארין! הם נכנסו דרך התעלה — כל העיר בוערת!', { anim: null, face: 'concern' }); }
  c.after(() => { for (const s of SP.foes) { s.passive = false; s.aggro = true; s.state = 'hunt'; } SP.on = true; SIEGE_ON.v = true;
    g.hud?.banner('העיר בוערת!', 'רוץ/רוצי לתעלה הגדולה ועצור/עצרי את החיילים ששורפים אותה', 4.5); g.hud?.questUpdate(); });
}

export async function siegeScene(c, g, saga) {
  const hero = g.player, A = g.avatar, R = g.companion?.inParty ? g.companion : null, T = g.companion2?.inParty ? g.companion2 : null, ch4 = saga.ch4;
  const gy = (x, z) => g.collision.groundAt(x, z, 1e9);
  const made = { foes: [], woman: null, blaze: null, giant: null, fish: null, light: null, ships: [] };
  const ctr = SIEGE.canal.clone(); let ok = false;
  const SP = saga.ch4?.siegePlay;
  await c.fade(1, 0.8);
  c.mood('battle');
  try {
    // ---- the set, built behind the black screen ----
    g.sky.time = 6.6; g.sky.envTimer = 0; g.sky.setWeather('fog'); g.sky.weatherTimer = 99999;
    saga.ch4.clearFoes?.();
    if (hero.mount) hero.mount.dismount(true);
    // the bank: the first firm ground east of the water
    // (past the stone kerb along the water's edge: the first stretch of flat, open ground, so nobody stands on the kerb
    // and nothing stands between them)
    const bank = SIEGE.bank.clone(); { const flat = (x) => Math.abs(gy(O.x + x, bank.z) - g.terrain.heightAt(O.x + x, bank.z)) < 0.15 && g.terrain.heightAt(O.x + x, bank.z) > 1.2;
      let x0 = 14; for (let x = 9; x < 26; x += 0.25) if (flat(x) && flat(x + 0.75) && flat(x + 1.5) && flat(x + 2.5)) { x0 = x; break; }
      bank.x = O.x + x0 + 1.9; SIEGE.edge = O.x + x0; }
    bank.y = gy(bank.x, bank.z);
    { const Ch = g.npcById?.chief; if (Ch && Ch.pos.distanceTo(bank) < 40) Ch.placeAt?.(V(O.x + 51, gy(O.x + 51, O.z - 192), O.z - 192), Math.PI); }   // (the Chief holds the quays meanwhile)
    hero.place(bank.x + 14, bank.z - 14, -Math.PI / 2); hero.scripted = true; hero.vel.set(0, 0, 0); hero.lastHurt = 99; hero.hp = Math.max(hero.hp, hero.maxHp * 0.6);
    const fw = V(-1, 0, 0), sd = V(0, 0, 1);   // facing the canal (west); "sd" runs along the bank
    for (const [n, k] of [[R, -3.2], [T, -4.6]]) n?.placeAt?.(bank.clone().add(V(4.2, 0, k)), -Math.PI / 2 - 0.3);
    for (const n of [R, T]) if (n) n.held = true;   // (they stay where they are put: no running off after the soldiers in the middle of the scene)
    // the fires among the houses on both banks, and a few right by the water
    // the same fires as in the fight in the streets (one set of flames: the fight's own is let go behind the black)
    const fires = SP?.fires?.length ? SP.fires : siegeFires(g); SP?.clear(true);
    made.blaze = makeBlaze(g, fires);
    // the sacred fish on the bank at the water's edge
    made.fish = makeFish(g, V(SIEGE.edge + 0.7, gy(SIEGE.edge + 0.7, bank.z + 0.4), bank.z + 0.4), 0.3); made.fish.G.scale.setScalar(0.8);
    made.fish.body.emissiveIntensity = 0.95; made.fish.burn.visible = false;   // (alive still, when the admiral comes for it)
    // the admiral, by the fish, a knife in his hand (he goes back to his ship after; he comes ashore at the end)
    try { const a = await g.humans.make('Male_Adult_07', 'Male_Adult_07', { height: 1.9, cape: 0x120806, capeLen: 1.5 }); a.recolorOutfit?.({ shirt: 0x6e1410, pants: 0x18120f, boots: 0x0c0a09 }); try { dress(a, 'fire', 'officer'); } catch (e) { /* plain */ }
      const kn = new THREE.Group(), bl = new THREE.Mesh(new THREE.BoxGeometry(0.035, 0.3, 0.012), new THREE.MeshStandardMaterial({ color: 0xd8dde2, metalness: 0.9, roughness: 0.25 })), hd = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.12, 0.035), new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 0.8 }));
      bl.position.y = 0.21; kn.add(bl, hd); kn.rotation.set(0, 0, Math.PI); a.arm?.R?.c?.add(kn); kn.scale.setScalar(1 / Math.max(0.01, a.arm?.R?.c?.getWorldScale(V(0, 0, 0)).x || 1));
      await g.presend(a, bank); a.addTo(g.scene); made.admiral = a;
      const fp = made.fish.G.position; made.admA = { char: a, pos: V(fp.x + 0.75, fp.y - 0.27, fp.z - 0.3), yaw: Math.atan2(-0.75, 0.3), vel: V(0, 0, 0), name: 'האדמירל קיידרין', nameEn: 'Admiral Kaydrin', voice: { g: 'm', pitch: 0.7, rate: 0.9, idx: 5 } }; ch4.actors.push(made.admA);
    } catch (e) { console.warn('siege admiral', e); }
    // the woman of Iskarra, on her knees beside it
    try { const w = await g.humans.make('Female_Adult_09', 'Female_Adult_09', { height: 1.64 }); try { dress(w, 'north', 'citizen'); } catch (e) { /* plain */ }
      await g.presend(w, bank); w.addTo(g.scene);
      made.woman = { char: w, pos: V(bank.x - 0.4, gy(bank.x - 0.4, bank.z + 1.6), bank.z + 1.6), yaw: -Math.PI / 2 - 0.5, vel: V(0, 0, 0), ...WOMAN }; ch4.actors.push(made.woman); w.play('crouch', 0.01); w.root.visible = false;   // (she comes to the fish after the admiral has gone)
    } catch (e) { console.warn('siege woman', e); }
    // the soldiers: on this bank, the far bank and the bridge
    const spots = [[24, -126, -1.9], [27, -150, -1.3], [-19, -132, 1.6], [21, -158, -1.1], [-21, -150, 1.4], [30, -134, -1.6]].slice(0, LITE ? 4 : 6);
    for (const [x0, z0, yaw] of spots) {
      // on open ground (not on a roof): stepped outward from the canal until there is some
      let x = x0, z = z0; for (let k = 0; k < 12 && (gy(O.x + x, O.z + z) - g.terrain.heightAt(O.x + x, O.z + z) > 0.6 || g.terrain.heightAt(O.x + x, O.z + z) < 1); k++) { z += (k % 2 ? 1 : -1) * k * 1.5; }
      try { const p = at(x, z), s = await Soldier.create(g, p, { tag: 'siege', hp: 60, dmg: 0, yaw, passive: true, capeLen: 1.1 });
        try { dress(s.char, 'fire', 'soldier'); } catch (e) { /* plain */ }
        s.passive = true; s.aggro = false; s.invuln = true; g.enemies.push(s); made.foes.push(s);
      } catch (e) { console.warn('siege soldier', e); }
    }
    // the fleet: warships sailing in from the open sea towards the harbour (they keep coming while you play)
    made.ships = siegeShips(g); made.fleetC = FLEET_C();
    // the great wave, made now (a ring of water that runs out over the sea), shown only when it comes
    { const wm = new THREE.MeshStandardMaterial({ color: 0x8fcbe8, roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.75, side: THREE.DoubleSide, emissive: 0x2a5a78, emissiveIntensity: 0.35, depthWrite: false });
      const wg = new THREE.CylinderGeometry(1, 1.04, 1, LITE ? 48 : 80, 1, true); wg.translate(0, 0.5, 0); made.wave = new THREE.Mesh(wg, wm); made.wave.scale.set(30, 10, 30); made.wave.position.copy(made.fleetC); g.scene.add(made.wave); }
    // the giant: made now and drawn once (it and the fire compile here, in the dark, not in the middle of the scene)
    made.giant = makeGiant(g); const GI = made.giant; GI.G.position.copy(ctr).setY(-0.8); GI.G.rotation.y = Math.PI / 2; GI.G.scale.setScalar(0.02); GI.G.visible = true; GI.M.uniforms.uK.value = 0.01;
    try { g.renderer.compile(g.scene, g.camera); } catch (e) { /* drawn on the first frame then */ }
    await c.wait(0.15); GI.G.visible = false; if (made.wave) made.wave.visible = false;
    made.light = g.magic.light(0xff7a30, 2.2, bank.clone().add(V(4, 4, -6)), 30);

    // ---- every frame: the fire, the smoke, the glow in the sky ----
    made.fireK = 1; let tt = 0;
    const base = (dt) => { tt += dt; const fireK = made.fireK; const B = made.blaze; if (B) { B.material.uniforms.uT.value = tt; B.material.uniforms.uK.value = fireK; B.visible = fireK > 0.02; }
      g.sky.fireGlow = 0.85 * fireK; if (made.light) made.light.intensity = 2.2 * fireK * (0.8 + 0.2 * Math.sin(tt * 13) * Math.sin(tt * 7.1));
      if (fireK > 0.05 && Math.random() < 0.55) { const f = fires[(Math.random() * fires.length) | 0]; g.particles.emit({ pos: V(f.x, f.y + 5 * f.s, f.z), count: 1, radius: 1, vel: V(0.6, 2.6, 0.3), life: [2.2, 3.6], size: [2.5, 6], color: 0x2a2420, alpha: [0.5 * fireK, 0], sprite: 'smoke', drag: 0.25 }); }
      if (fireK > 0.05 && Math.random() < 0.3) { const f = fires[(Math.random() * fires.length) | 0]; g.particles.emit({ pos: V(f.x, f.y + 2, f.z), count: 2, radius: 1.5, vel: V(0, 3, 0), velSpread: 1.2, life: [0.8, 1.6], size: [0.08, 0.02], color: 0xffa040, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true }); }
      sailShips(made.ships, dt);
      if (made.fish) made.fish.body.emissiveIntensity = Math.max(0.04, made.fish.body.emissiveIntensity - dt * 0.02); };
    c.onUpdate = base;

    // ---- 0. the fleet comes in out of the fog ----
    { const S0 = made.ships[0]?.o.position || at(0, -330); c.shot(V(S0.x + 70, 16, S0.z + 120), V(S0.x, 6, S0.z), { to: V(S0.x + 50, 12, S0.z + 95), dur: 6, fov: 50 }); }
    await c.fade(0, 1.0); g.audio.play('gong', null, 0.9);
    await c.narrate('Out of the fog came the fleet - more ships than Iskarra had ever seen.', 'מתוך הערפל הגיע הצי — יותר ספינות משאיסקרה ראתה אי פעם.');
    await c.fade(1, 0.5);
    // ---- 0b. by the great canal, the admiral himself comes for the Tide Fish ----
    if (made.admA) { const A0 = made.admA, F = made.fish, fp = F.G.position.clone();
      const side = V(Math.cos(0.3), 0, -Math.sin(0.3));
      A0.char.play('crouch', 0.01);   // (down on one knee over it)
      // the camera goes where nothing stands between it and the two of them (the bank slopes: from the water side the snow
      // hid the admiral), on his front side, a little above them, looking down at the knife and the fish
      const tg = fp.clone().lerp(A0.pos, 0.5).setY(Math.max(fp.y, A0.pos.y) + 0.7), face = V(-Math.sin(A0.yaw), 0, -Math.cos(A0.yaw));
      const clearShot = (r, h) => { let best = null, bs = -1e9;
        for (let i = 0; i < 16; i++) { const a = i / 16 * Math.PI * 2, d = V(Math.cos(a), 0, Math.sin(a)), p = tg.clone().addScaledVector(d, r);
          const gy = g.collision.groundAt(p.x, p.z, tg.y + 30); p.y = Math.max(gy + 1.3, tg.y + h); let clear = 9;
          for (let k = 1; k < 10; k++) { const q = p.clone().lerp(tg, k / 10); clear = Math.min(clear, q.y - g.collision.groundAt(q.x, q.z, q.y + 30)); }
          const sc = Math.min(clear, 1.2) * 4 - d.dot(face) * 1.5 - Math.max(0, p.y - tg.y - h) * 0.8; if (sc > bs) { bs = sc; best = p; } }
        return best; };
      const cs1 = clearShot(3.6, 1.1), cs2 = cs1.clone().lerp(tg, 0.2);
      c.shot(cs1, tg, { to: cs2, dur: 7, fov: 44, glide: 1.2 });
      let flop = 0; { const b0 = c.onUpdate; c.onUpdate = (dt) => { b0(dt); flop += dt; if (F.body.emissiveIntensity > 0.5) F.G.rotation.z = Math.PI / 2 * 0.92 + Math.sin(flop * 9) * 0.06; }; }
      await c.fade(0, 0.6);
      await c.say(A0, 'So this is the spirit of their sea.', 'אז זו רוח הים שלהם.', { anim: null });
      await c.say(A0, 'Without it, their water is just water.', 'בלעדיה, המים שלהם הם סתם מים.', { anim: null });
      A0.char.pose = { kind: 'push', k: 0, dur: 0.3, hand: 'R', aim: V(-0.7, -0.7, 0.1).normalize() }; await c.wait(0.35);
      g.audio.play('crack', fp); g.audio.play('hit', fp); c.shake(0.25); c.flash?.(0.12);
      F.burn.visible = true; g.particles.emit({ pos: fp.clone().setY(fp.y + 0.2), count: 26, radius: 0.3, radial: 3, vel: V(0, 1.5, 0), life: [0.5, 1.1], size: [0.2, 0.6], color: 0x9fd8ff, intensity: 2.2, alpha: [0.9, 0], sprite: 'glow', add: true });
      { const b0 = c.onUpdate; c.onUpdate = (dt) => { b0(dt); F.body.emissiveIntensity = Math.max(0.06, F.body.emissiveIntensity - dt * 0.45); }; }
      await c.wait(1.6); A0.char.pose = null; A0.char.play(null, 0.6);
      { const cs3 = cs1.clone().lerp(fp, 0.45); cs3.y = Math.max(cs3.y, g.collision.groundAt(cs3.x, cs3.z, cs3.y + 30) + 1.0); c.shot(cs3, fp.clone().setY(fp.y + 0.1), { fov: 38, dur: 3.5, to: cs3.clone().lerp(fp, 0.15) }); }
      await c.wait(2.4);
      await c.fade(1, 0.5);
      ch4.actors = ch4.actors.filter((a) => a !== A0); made.admiral?.removeFrom(g.scene); F.G.rotation.z = Math.PI / 2 * 0.92; F.body.emissiveIntensity = 0.25; }
    // Arin comes to the canal now, and the woman is by the fish
    hero.place(bank.x + 0.6, bank.z, -Math.PI / 2); hero.scripted = true; if (made.woman) made.woman.char.root.visible = true;
    // ---- 1. the city burning ----
    c.shot(ctr.clone().add(V(-30, 26, 40)), ctr.clone().add(V(10, 4, -20)), { to: ctr.clone().add(V(-18, 18, 24)), dur: 9, fov: 52 });
    await c.fade(0, 1.0);
    g.audio.play('fireBoom', ctr); c.shake(0.3);
    for (let i = 0; i < 3; i++) { const s = made.foes[i % Math.max(1, made.foes.length)], f = fires[(i * 3) % fires.length]; if (s) { const from = s.pos.clone().setY(s.pos.y + 1.4); fireBolt(g, from, V(f.x, f.y + 2, f.z).sub(from).normalize(), 0, null, 26, { life: 3, scene: true }); s.char.play?.('punch', 0.2); } }
    await c.wait(2.4);   // (more of them came along the canal)

    // ---- 2. by the water: the sacred fish, and the woman ----
    hero.char.play('crouch', 0.6); hero.char.browUp = 1;
    c.shot(hero.pos.clone().addScaledVector(fw, 3.6).addScaledVector(sd, 2.6).setY(bank.y + 1.3), made.fish.G.position.clone().setY(bank.y + 0.4), { to: hero.pos.clone().addScaledVector(fw, 3.0).addScaledVector(sd, 2.0).setY(bank.y + 1.1), dur: 7, fov: 44, glide: 1.4 });
    await c.wait(1.2);
    await c.say(hero, 'The Tide Fish… They killed it.', 'דג הגאות… הם הרגו אותו.', { anim: null, face: 'concern' });
    if (made.woman) { const W = made.woman; c.shot(c.rel(W, -0.5, 0.95, 1.5), c.head(W), { fov: 36, to: c.rel(W, -0.4, 0.9, 1.2), dur: 6, glide: 1.0 });
      await c.say(W, "There is no hope. That's it. We're going to die here.", 'אין תקווה. זהו. אנחנו נמות פה.', { anim: null, face: 'concern' }); }

    // ---- 3. the answer: he gets up, slowly; his hands close into fists; his own voice first, then the Avatar's ----
    g.audio._tone?.({ type: 'sine', f: 55, dur: 9, vol: 0.12, attack: 2 });
    hero.char.browUp = 0; hero.char.play(null, 1.6);
    hero.char.pose = { kind: 'fists', k: 0, dur: 1.6, hold: true, fist: 1 };
    c.shot(hero.pos.clone().addScaledVector(fw, 3.2).addScaledVector(sd, -1.6).setY(bank.y + 1.0), hero.pos.clone().setY(bank.y + 1.2), { to: hero.pos.clone().addScaledVector(fw, 3.0).addScaledVector(sd, -1.2).setY(bank.y + 1.5), lookTo: hero.pos.clone().setY(bank.y + 1.55), dur: 3.2, fov: 42, glide: 1.2 });
    await c.wait(2.4);
    // his face, standing (the camera at his own height, over the water side: the kerb no longer covers him)
    hero.char.browDown = 1; hero.char.smile = -0.6;
    const face = () => { const h = hero.char.headPos; return { from: h.clone().addScaledVector(fw, 1.05).addScaledVector(sd, 0.18).setY(h.y + 0.03), at: h.clone().setY(h.y - 0.02) }; };
    { const F = face(); c.shot(F.from, F.at, { to: F.from.clone().addScaledVector(fw, -0.25), lookTo: F.at, dur: 7, fov: 34, glide: 1.4 }); }
    if (A) A.wake(2.4, true);   // the eyes and the arrows begin to glow as he speaks - fully, both eyes
    await c.wait(0.6);
    await c.say(hero, 'No…', 'לא…', { anim: null, look: false, face: 'angry' });
    await c.wait(0.5);
    c.flash(0.3); g.audio.play('airBlast', hero.pos); c.shake(0.35);
    if (A && !A.active) A.begin(); if (A) A.charge = 100;
    { const F = face(); c.shot(F.from.clone().addScaledVector(fw, 0.25), F.at, { to: F.from.clone().addScaledVector(fw, -0.1), lookTo: F.at, dur: 4, fov: 30, glide: 1.0 }); }
    await c.say(hero, 'There is hope!', 'יש תקווה!', { anim: null, boom: true, look: false, face: 'angry' });
    { const b1 = c.onUpdate; c.onUpdate = (dt) => { b1(dt); if (A) { if (!A.active && !A.waking && !A._closing) A.begin(); A.charge = 100; } hero.char.eyesClosed = 0; hero.char.browDown = 1; }; }

    // ---- 4. one step off the bank and he stands ON the water; then he dives, head first, and it closes over him ----
    // (seen from out over the canal, high enough that the stone kerb never comes between the camera and him)
    const wY = g.terrain.waterAt(ctr.x, ctr.z) ?? 0, p0 = hero.pos.clone(), w1 = V(ctr.x + 2.2, wY + 0.02, hero.pos.z), p1 = V(ctr.x + 0.6, wY - 3.2, hero.pos.z);
    let wt = -1, dv = -1;
    { const b2 = c.onUpdate; c.onUpdate = (dt) => { b2(dt); hero.yaw = -Math.PI / 2;
        if (wt >= 0 && wt < 1) { wt = Math.min(1, wt + dt / 1.0); const e = ss(0, 1, wt); hero.pos.lerpVectors(p0, w1, e); hero.pos.y = p0.y + (w1.y - p0.y) * e + Math.sin(Math.PI * wt) * 1.3; if (wt >= 1) { g.audio.play('splash', w1, 0.35); g.particles.emit({ pos: w1.clone(), count: 14, radius: 0.5, radial: 4, vel: V(0, 1.4, 0), life: [0.4, 0.8], size: [0.3, 0.8], color: 0xeef6ff, alpha: [0.8, 0], sprite: 'dust', drag: 1 }); } }
        else if (wt >= 1 && dv < 0) { hero.pos.copy(w1); if (Math.random() < 0.25) { const a = Math.random() * 6.28; g.particles.emit({ pos: V(w1.x + Math.cos(a) * 0.5, wY + 0.05, w1.z + Math.sin(a) * 0.5), count: 1, vel: V(Math.cos(a) * 1.6, 0.2, Math.sin(a) * 1.6), life: [0.6, 1], size: [0.3, 0.6], color: 0xeef6ff, alpha: [0.6, 0], sprite: 'dust', drag: 1 }); } }
        if (dv >= 0 && dv < 1) { dv = Math.min(1, dv + dt / 1.1); const up = Math.sin(Math.PI * Math.min(1, dv / 0.45)) * 1.1 * (dv < 0.45 ? 1 : 0), e = ss(0.3, 1, dv);
          hero.pos.lerpVectors(w1, p1, e); hero.pos.y = w1.y + (p1.y - w1.y) * e + up; if (hero.char.model) hero.char.model.rotation.x = 1.75 * ss(0.15, 0.6, dv);
          if (dv > 0.5 && !c._splashed) { c._splashed = true; g.audio.play('splash', w1, 0.8); g.particles.emit({ pos: w1.clone().setY(wY + 0.1), count: LITE ? 30 : 50, radius: 0.6, radial: 5, vel: V(0, 5, 0), velSpread: 2, life: [0.6, 1.2], size: [0.3, 1.0], color: 0xf2f8ff, alpha: [0.85, 0], sprite: 'dust', drag: 0.8 }); }
          if (dv >= 1) hero.char.root.visible = false; } }; }
    hero.char.pose = { kind: 'fists', k: 1, dur: 0.1, hold: true, fist: 1 };
    { const cx = ctr.x - 9, cz = hero.pos.z + 11, cyy = Math.max(gy(cx, cz), wY) + 4.2; c.shot(V(cx, cyy, cz), w1.clone().setY(wY + 1.1), { to: V(cx + 1, cyy - 0.6, cz - 1.5), lookTo: w1.clone().setY(wY + 0.6), dur: 6.5, fov: 46, glide: 1.0 }); }
    wt = 0; await c.wait(1.4);
    await c.wait(1.6);   // standing on the water, fists closed, the eyes glowing
    hero.char.pose = null; dv = 0; await c.wait(1.6); hero.scriptSpeed = 0;
    // the water turns round the place where he went down
    const sink = { k: 0 };
    { const b3 = c.onUpdate; c.onUpdate = (dt) => { b3(dt); sink.k = Math.min(1, sink.k + dt * 0.5); if (Math.random() < 0.9) { const a = Math.random() * 6.28, r = 2 + 5 * Math.random(); g.particles.emit({ pos: V(ctr.x + Math.cos(a) * r, 0.2, ctr.z + Math.sin(a) * r), count: 2, vel: V(-Math.sin(a) * 6, 2 + 4 * sink.k, Math.cos(a) * 6), life: [0.6, 1.2], size: [0.5, 1.6], color: 0xf0f8ff, alpha: [0.7, 0], sprite: 'dust', drag: 0.8 }); } }; }
    g.audio.play('waterStream', ctr); c.shake(0.3);
    // everyone stops and stares
    if (made.woman) { const W = made.woman; W.yaw = Math.atan2(ctr.x - W.pos.x, ctr.z - W.pos.z); c.shot(c.rel(W, 0.5, 0.75, 1.6), c.head(W), { fov: 38, dur: 3.5 });
      await c.say(W, 'What… what is happening?', 'מה… מה קורה?', { anim: null, face: 'surprised' }); }

    // ---- 5. the giant rises - slowly - with him in its chest ----
    const GI2 = made.giant, G = GI2.G; G.visible = true; G.scale.setScalar(0.05); const t0 = performance.now(); let gt = 0;
    const chest = () => G.localToWorld(V(0, 11.5, 0.3));
    for (const a of GI2.arms) a.sh.rotation.order = 'YXZ';
    { const b4 = c.onUpdate; c.onUpdate = (dt) => { b4(dt);
        gt = (performance.now() - t0) / 1000 / (g.debugSlow || 1);
        const rise = ss(0, 5.5, gt), up = ss(5.2, 6.0, gt) * (1 - ss(6.6, 7.2, gt));
        const sc = 1.3 * (0.05 + 0.95 * rise); G.scale.setScalar(sc); G.position.y = -0.8;
        GI2.M.uniforms.uT.value = gt; GI2.M.uniforms.uK.value = Math.min(1, rise * 1.4); GI2.eyeM.opacity = ss(3.5, 5, gt);
        for (const a of GI2.arms) { a.sh.rotation.set(-0.15 - 2.55 * up, 0, a.s * (0.25 + 0.15 * up)); a.el.rotation.set(-0.15 * up, 0, 0); }
        G.rotation.y = Math.PI / 2 + Math.sin(gt * 0.7) * 0.04;
        const p = chest(); hero.pos.lerp(V(p.x, p.y - 1.0, p.z), Math.min(1, dt * 3)); hero.yaw = G.rotation.y; hero.vel.set(0, 0, 0);
        if (rise > 0.5 && Math.random() < 0.6) g.particles.emit({ pos: p, count: 1, life: [0.3, 0.5], size: [2.2, 3.6 + Math.sin(gt * 6) * 0.8], color: 0x9fd8ff, intensity: 2.4, alpha: [0.45, 0], sprite: 'glow', add: true, exact: true });
        if (Math.random() < 0.9) { const a = Math.random() * 6.28, r = 6 + Math.random() * 2; g.particles.emit({ pos: V(ctr.x + Math.cos(a) * r, 0.3, ctr.z + Math.sin(a) * r), count: 2, vel: V(Math.cos(a) * 3, 3 + Math.random() * 3, Math.sin(a) * 3), life: [0.6, 1.3], size: [0.8, 2.4], color: 0xf2f8ff, alpha: [0.7, 0], sprite: 'dust', drag: 0.8 }); }
      }; }
    hero.char.root.visible = true; if (hero.char.model) hero.char.model.rotation.x = 0;
    const svx = made.foes.find((q) => q.alive && q.pos.x > ctr.x + 6);
    for (const q of made.foes) if (q !== svx) { q.flee = ctr.clone(); q.invuln = false; }
    g.audio.play('splash', ctr); g.audio.play('waterStream', ctr);
    c.shot(V(ctr.x + 24, 2.2, ctr.z + 16), V(ctr.x, 6, ctr.z), { to: V(ctr.x + 30, 3.4, ctr.z + 22), lookTo: V(ctr.x, 14, ctr.z), dur: 6, fov: 58, glide: 1.4 });
    while (gt < 3.4 && !c.skipping) await c.wait(0.1);
    // the faces on the banks
    const sv = made.foes.find((s) => s.alive && s.pos.x > ctr.x + 6);
    if (sv) { sv.yaw = Math.atan2(ctr.x - sv.pos.x, ctr.z - sv.pos.z); c.shot(c.rel(sv, 0.8, 1.3, -2.2), V(ctr.x, 14, ctr.z), { fov: 48, dur: 3, to: c.rel(sv, 1.0, 1.1, -2.6) }); await c.say(sv, 'Run! RUN!', 'לברוח! לברוח!', { anim: null, face: 'surprised', hold: 0.05 }); }
    for (const q of made.foes) { q.flee = ctr.clone(); q.invuln = false; }
    while (gt < 5.2 && !c.skipping) await c.wait(0.1);
    g.audio.play('avatarOn', ctr); g.audio.play('thunder', null, 0.8); c.shake(0.8);
    c.shot(V(ctr.x + 34, 6, ctr.z + 14), V(ctr.x, 12, ctr.z), { to: V(ctr.x + 38, 9, ctr.z + 6), lookTo: V(ctr.x, 15, ctr.z), dur: 3, fov: 60 });
    while (gt < 7.2 && !c.skipping) await c.wait(0.1);
    // from here on, it is yours to move
    ok = true;
    c.after(() => SP.startGiant(made, { bank, fires, fw, sd, base, R, T }));
  } finally {
    if (!ok) siegeCleanup(g, saga, made, R, T);
  }
  // (the screen comes back by itself as the scene ends, and the admiral's scene follows on at once, on the quays)
}

// ---- the end of it: the last ship goes down, the giant falls back into the sea, and he is on the bank again ----
export async function siegeEndScene(c, g, saga) {
  const SP = saga.ch4.siegePlay, S = SP.gs, made = S.made, o = S.o, hero = g.player, GI = made.giant, G = GI.G, R = o.R, T = o.T, bank = o.bank;
  const gy0 = (x, z) => g.collision.groundAt(x, z, 1e9);
  SP.giantOn = false; SIEGE_ON.giant = false;
  document.body.classList.remove('giantMode');
  try {
    c.mood('epic');
    let down = 0; const t0 = performance.now();
    c.onUpdate = (dt) => { o.base(dt); const t = (performance.now() - t0) / 1000;
      if (t > 2.6) { down = ss(2.6, 5.0, t); G.scale.set(1.3, 1.3 * (1 - 0.92 * down), 1.3); G.position.y = S.pos.y - 1.5 * down; GI.M.uniforms.uK.value = 1 - down; GI.eyeM.opacity = 1 - down; made.fireK = Math.max(0, made.fireK - dt * 0.4); }
      if (down < 0.95) { const ch = G.localToWorld(V(0, 11.5, 0.3)); hero.pos.set(ch.x, ch.y - 1, ch.z); } };
    const sh = made.fleetC || made.ships[made.ships.length - 1]?.o.position || S.pos;
    c.shot(S.pos.clone().add(V(-36, 20, 30)), sh.clone().setY(4), { to: S.pos.clone().add(V(-30, 16, 26)), lookTo: S.pos.clone().setY(10), dur: 5, fov: 56 });
    await c.wait(2.6);
    g.audio.play('splash', S.pos); g.audio.play('waterStream', S.pos); c.shake(0.6);
    await c.wait(2.4);
    g.particles.emit({ pos: S.pos.clone().setY(0.5), count: LITE ? 60 : 110, radius: 5, radial: 14, vel: V(0, 8, 0), velSpread: 4, life: [1, 2.2], size: [1, 3.5], color: 0xf4faff, alpha: [0.85, 0], sprite: 'dust', drag: 0.6 });
    // the water lets him go: a long arc of water carries him back over the city and sets him down on the bank where he stood
    G.visible = false; made.fireK = 0;
    saga.avatarQuiet?.(); hero.char.pose = { kind: 'spread', k: 1, dur: 0.3, hold: true }; hero.char.browDown = 0; hero.char.smile = 0; hero.char.eyesClosed = 1;
    const from = hero.pos.clone(), dest = V(bank.x + 0.4, gy0(bank.x + 0.4, bank.z - 0.8), bank.z - 0.8), far = from.distanceTo(dest), dur = Math.min(4.2, 1.8 + far / 70), top = Math.min(60, 12 + far * 0.22);
    let at0 = 0;
    c.onUpdate = (dt) => { o.base(dt); at0 = Math.min(1, at0 + dt / dur); const e = ss(0, 1, at0);
      hero.pos.lerpVectors(from, dest, e); hero.pos.y += Math.sin(Math.PI * e) * top; hero.yaw = Math.atan2(dest.x - from.x, dest.z - from.z);
      if (at0 < 1) { g.particles.emit({ pos: hero.pos.clone().setY(hero.pos.y + 0.6), count: LITE ? 2 : 4, radius: 0.8, vel: V(0, -1, 0), velSpread: 1.5, life: [0.6, 1.1], size: [0.8, 2.0], color: 0xeaf6ff, alpha: [0.8, 0], sprite: 'dust', drag: 0.6 }); } };
    { const mid = from.clone().lerp(dest, 0.65).setY(top * 0.7), cam = dest.clone().add(V(-9, 6, 9)); c.shot(cam, mid, { lookTo: dest.clone().setY(dest.y + 1), dur: dur, fov: 58 }); }
    await c.wait(dur);
    g.audio.play('splash', dest); c.shake(0.3); g.particles.emit({ pos: dest.clone().setY(dest.y + 0.3), count: LITE ? 30 : 50, radius: 1, radial: 6, vel: V(0, 3, 0), velSpread: 2, life: [0.6, 1.2], size: [0.4, 1.2], color: 0xf2f8ff, alpha: [0.8, 0], sprite: 'dust', drag: 0.8 });
    c.onUpdate = (dt) => o.base(dt);
    hero.char.pose = null; hero.char.eyesClosed = 0;
    hero.scripted = true; hero.place(dest.x, dest.z, -Math.PI / 2); hero.scripted = true; hero.char.play('crouch', 0.2);
    if (made.woman) made.woman.yaw = Math.atan2(hero.pos.x - made.woman.pos.x, hero.pos.z - made.woman.pos.z);
    c.shot(hero.pos.clone().add(V(-2.6, 1.2, 1.8)), hero.pos.clone().setY(hero.pos.y + 0.8), { to: hero.pos.clone().add(V(-2.2, 1.1, 1.4)), dur: 6, fov: 42 });
    await c.wait(1.0);
    c.mood('hope');
    if (made.woman) { c.closeUp(made.woman); await c.say(made.woman, 'You… There was hope.', 'אתה… באמת הייתה תקווה.', { anim: null, face: 'smile' }); }
    if (T) { T.placeAt?.(hero.pos.clone().add(V(1.6, 0, 1.9)), Math.atan2(-1.6, -1.9)); c.closeUp(T); await c.say(T, 'Note to self: never, ever make Arin angry.', 'תזכורת לעצמי: אף פעם, אבל אף פעם, לא לעצבן את ארין.', { anim: null, face: 'surprised' }); }
    await c.fade(1, 0.6);
  } finally {
    c.onUpdate = null; SP.gs = null; siegeCleanup(g, saga, made, R, T); g.flag?.('c4Siege', 1); g.hud?.questUpdate();
  }
}
