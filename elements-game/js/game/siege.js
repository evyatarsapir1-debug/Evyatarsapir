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
import { rand } from '../core/util.js';
import { OUTER } from '../world/layout.js';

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
  return { G, body, dispose() { G.removeFromParent(); G.traverse((o) => { if (o.isMesh) { o.geometry.dispose(); o.material.dispose?.(); } }); } };
}

// the houses burning round the square by the canal: points on the roofs (where the ground the feet would stand on is
// well above the earth, a house is standing there)
export function siegeFires(g) {
  const gy = (x, z) => g.collision.groundAt(x, z, 1e9), rr = (a, b) => a + Math.random() * (b - a), roof = (x, z) => gy(x, z) - g.terrain.heightAt(x, z) > 2.5, fires = [];
  for (let i = 0; i < 400 && fires.length < (LITE ? 9 : 14); i++) { const s = i % 2 ? 1 : -1, x = O.x + s * rr(17, 75), z = O.z + rr(-175, -80);
    if (roof(x, z) && !fires.some((f) => Math.hypot(f.x - x, f.z - z) < 9)) fires.push({ x, y: gy(x, z) - 0.6, z, s: rr(1.1, 1.7) }); }
  return fires;
}
export const SIEGE_ON = { v: false };   // the fight in the burning streets is on (the quest's objective reads it)

// ---- the part you play: when the quays are held, the city is found burning. Arin runs through the streets to the
// great canal and stops the soldiers setting it on fire; when the last of them falls, the scene by the canal follows,
// and after it the admiral comes ashore ----
export class SiegePlay {
  constructor(game) { this.game = game; this.on = false; this.starting = false; this.ending = false; this.foes = []; this.fires = null; this.blaze = null; this.t = 0; }
  begin() { if (this.on || this.starting || this.ending) return; this.starting = true; this.game.saga.scene('siegeOpen').finally(() => { this.starting = false; }); }
  update(dt) {
    const g = this.game; if (!this.blaze) return;
    this.t += dt; this.blaze.material.uniforms.uT.value = this.t;
    if (Math.random() < 0.4 && this.fires?.length) { const f = this.fires[(Math.random() * this.fires.length) | 0]; g.particles.emit({ pos: V(f.x, f.y + 5 * f.s, f.z), count: 1, radius: 1, vel: V(0.6, 2.6, 0.3), life: [2.2, 3.6], size: [2.5, 6], color: 0x2a2420, alpha: [0.5, 0], sprite: 'smoke', drag: 0.25 }); }
    if (!this.on || g.cinema.active || g.player.dead) return;
    if (!this.foes.some((e) => e.alive)) { this.on = false; SIEGE_ON.v = false; this.ending = true; g.hud?.questUpdate();
      g.saga.scene('siege').then(() => g.saga.scene('admiral')).finally(() => { this.ending = false; }); }
  }
  clear(fires = false) {
    const g = this.game; for (const e of this.foes) { try { if (!e.gone) e.remove(); } catch (er) { /* */ } } this.foes = [];
    if (fires && this.blaze) { this.blaze.removeFromParent(); this.blaze.geometry.dispose(); this.blaze.material.dispose(); this.blaze = null; this.fires = null; }
  }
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
  const made = { foes: [], woman: null, blaze: null, giant: null, fish: null, light: null };
  const ctr = SIEGE.canal.clone();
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
    hero.place(bank.x + 0.6, bank.z, -Math.PI / 2); hero.scripted = true; hero.vel.set(0, 0, 0); hero.lastHurt = 99; hero.hp = Math.max(hero.hp, hero.maxHp * 0.6);
    const fw = V(-1, 0, 0), sd = V(0, 0, 1);   // facing the canal (west); "sd" runs along the bank
    for (const [n, k] of [[R, -3.2], [T, -4.6]]) n?.placeAt?.(bank.clone().add(V(4.2, 0, k)), -Math.PI / 2 - 0.3);
    for (const n of [R, T]) if (n) n.held = true;   // (they stay where they are put: no running off after the soldiers in the middle of the scene)
    // the fires among the houses on both banks, and a few right by the water
    // the same fires as in the fight in the streets (one set of flames: the fight's own is let go behind the black)
    const SP = saga.ch4?.siegePlay, fires = SP?.fires?.length ? SP.fires : siegeFires(g); SP?.clear(true);
    made.blaze = makeBlaze(g, fires);
    // the sacred fish on the bank at the water's edge
    made.fish = makeFish(g, V(SIEGE.edge + 0.7, gy(SIEGE.edge + 0.7, bank.z + 0.4), bank.z + 0.4), 0.3); made.fish.G.scale.setScalar(0.8);
    // the woman of Iskarra, on her knees beside it
    try { const w = await g.humans.make('Female_Adult_09', 'Female_Adult_09', { height: 1.64 }); try { dress(w, 'north', 'citizen'); } catch (e) { /* plain */ }
      await g.presend(w, bank); w.addTo(g.scene);
      made.woman = { char: w, pos: V(bank.x - 0.4, gy(bank.x - 0.4, bank.z + 1.6), bank.z + 1.6), yaw: -Math.PI / 2 - 0.5, vel: V(0, 0, 0), ...WOMAN }; ch4.actors.push(made.woman); w.play('crouch', 0.01);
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
    // the giant: made now and drawn once (it and the fire compile here, in the dark, not in the middle of the scene)
    made.giant = makeGiant(g); const GI = made.giant; GI.G.position.copy(ctr).setY(-0.8); GI.G.rotation.y = Math.PI / 2; GI.G.scale.setScalar(0.02); GI.G.visible = true; GI.M.uniforms.uK.value = 0.01;
    try { g.renderer.compile(g.scene, g.camera); } catch (e) { /* drawn on the first frame then */ }
    await c.wait(0.15); GI.G.visible = false;
    made.light = g.magic.light(0xff7a30, 2.2, bank.clone().add(V(4, 4, -6)), 30);

    // ---- every frame: the fire, the smoke, the glow in the sky ----
    let fireK = 1, tt = 0;
    const base = (dt) => { tt += dt; const B = made.blaze; if (B) { B.material.uniforms.uT.value = tt; B.material.uniforms.uK.value = fireK; B.visible = fireK > 0.02; }
      g.sky.fireGlow = 0.85 * fireK; if (made.light) made.light.intensity = 2.2 * fireK * (0.8 + 0.2 * Math.sin(tt * 13) * Math.sin(tt * 7.1));
      if (fireK > 0.05 && Math.random() < 0.55) { const f = fires[(Math.random() * fires.length) | 0]; g.particles.emit({ pos: V(f.x, f.y + 5 * f.s, f.z), count: 1, radius: 1, vel: V(0.6, 2.6, 0.3), life: [2.2, 3.6], size: [2.5, 6], color: 0x2a2420, alpha: [0.5 * fireK, 0], sprite: 'smoke', drag: 0.25 }); }
      if (fireK > 0.05 && Math.random() < 0.3) { const f = fires[(Math.random() * fires.length) | 0]; g.particles.emit({ pos: V(f.x, f.y + 2, f.z), count: 2, radius: 1.5, vel: V(0, 3, 0), velSpread: 1.2, life: [0.8, 1.6], size: [0.08, 0.02], color: 0xffa040, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true }); }
      if (made.fish) made.fish.body.emissiveIntensity = Math.max(0.04, made.fish.body.emissiveIntensity - dt * 0.02); };
    c.onUpdate = base;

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

    // ---- 3. the answer: his own voice first, turning slowly into the Avatar's ----
    g.audio._tone?.({ type: 'sine', f: 55, dur: 8, vol: 0.12, attack: 2 });
    hero.char.browUp = 0; hero.char.eyesClosed = 1;
    { const hy = hero.char.headPos.y; c.shot(hero.pos.clone().addScaledVector(fw, 1.6).addScaledVector(sd, 0.5).setY(hy + 0.05), hero.char.headPos.clone(), { to: hero.pos.clone().addScaledVector(fw, 1.15).addScaledVector(sd, 0.3).setY(hy + 0.02), dur: 7, fov: 34, glide: 1.2 }); }
    if (A) { A.wake(4.5, true); if (A.waking) A.waking.cap = 0.3; }
    await c.wait(0.8);
    await c.say(hero, 'No…', 'לא…', { anim: null, look: false });
    if (A?.waking) A.waking.cap = 0.75; hero.char.browDown = 1;
    await c.wait(0.9);
    hero.char.eyesClosed = 0; c.flash(0.25); g.audio.play('airBlast', hero.pos);
    if (A?.waking) A.waking.cap = 1; else if (A && !A.active) A.begin();
    await c.say(hero, 'There is hope!', 'יש תקווה!', { anim: null, boom: true, look: false });
    // he stands - slowly, no jump
    hero.char.play(null, 1.4); hero.char.pose = { kind: 'spread', k: 0, dur: 1.2, hold: true };
    c.shot(hero.pos.clone().addScaledVector(fw, 5).addScaledVector(sd, -3).setY(bank.y + 1.4), hero.pos.clone().setY(bank.y + 1.3), { to: hero.pos.clone().addScaledVector(fw, 6).addScaledVector(sd, -3.6).setY(bank.y + 1.8), dur: 4, fov: 46, glide: 1.4 });
    await c.wait(1.6);
    { const b1 = c.onUpdate; c.onUpdate = (dt) => { b1(dt); if (A) { if (!A.active && !A.waking && !A._closing) A.begin(); A.charge = 100; } hero.char.eyesClosed = 0; }; }

    // ---- 4. down into the canal ----
    const p0 = hero.pos.clone(), p1 = V(ctr.x + 4, -0.9, ctr.z); let jt = -1; const sink = { k: 0 };
    { const b2 = c.onUpdate; c.onUpdate = (dt) => { b2(dt); if (jt >= 0 && jt < 1) { jt = Math.min(1, jt + dt / 1.1); const e = ss(0, 1, jt); hero.pos.lerpVectors(p0, p1, e); hero.pos.y = p0.y + (p1.y - p0.y) * e + Math.sin(jt * Math.PI) * 3.0; hero.yaw = -Math.PI / 2; } }; }
    c.shot(V(ctr.x - 2, 6.5, ctr.z + 18), V(ctr.x + 7, 1.5, ctr.z), { to: V(ctr.x - 3, 6, ctr.z + 16), dur: 5, fov: 46, glide: 1.0 });
    jt = 0; await c.wait(1.1);
    g.magic.splash?.(V(p1.x, 0, p1.z), 2.2); g.audio.play('splash', p1);
    hero.char.pose = { kind: 'raise', k: 0, dur: 1.0, hold: true };
    // the water turns round him
    { const b3 = c.onUpdate; c.onUpdate = (dt) => { b3(dt); sink.k = Math.min(1, sink.k + dt * 0.8); if (Math.random() < 0.9) { const a = Math.random() * 6.28, r = 2 + 5 * Math.random(); g.particles.emit({ pos: V(ctr.x + Math.cos(a) * r, 0.2, ctr.z + Math.sin(a) * r), count: 2, vel: V(-Math.sin(a) * 6, 2 + 4 * sink.k, Math.cos(a) * 6), life: [0.6, 1.2], size: [0.5, 1.6], color: 0xe8f4ff, alpha: [0.8, 0], sprite: 'dust', drag: 1 }); } }; }
    g.audio.play('waterStream', ctr); c.shake(0.3);
    await c.wait(1.4);

    // ---- 5. the giant rises, with him in its chest ----
    const GI2 = made.giant, G = GI2.G; G.visible = true; G.scale.setScalar(0.05); const t0 = performance.now(); let gt = 0, flungE = false, flungW = false, slam = false;
    const chest = () => G.localToWorld(V(0, 11.5, 0.3));
    const fling = (pred, dirX) => { for (const s of made.foes) if (s.alive && pred(s)) { s.invuln = false; const d = V(dirX, 0, rand(-0.4, 0.4)).normalize(); s.hit(999, 'water', d, 14, null, { quiet: true }); s.vel.set(d.x * 15, 0, d.z * 15); s.vy = 10 + rand(0, 3); g.magic.splash?.(s.pos.clone(), 1.2); } };
    // the arms (each turns at the shoulder: out to the side, then up or forward, then round the body): they hang while it
    // rises; both go up in a roar; the right arm sweeps the east bank; it turns to the west; the left arm sweeps the
    // west bank and the bridge; both fists come down into the canal
    for (const a of GI2.arms) a.sh.rotation.order = 'YXZ';
    const pose = (t) => {
      const up = ss(2.5, 3.2, t) * (1 - ss(3.5, 3.9, t)), slUp = ss(6.6, 7.0, t) * (1 - ss(7.15, 7.45, t)), slDn = ss(7.15, 7.45, t);
      for (const a of GI2.arms) {
        const first = a.s > 0, on = first ? ss(3.6, 3.95, t) * (1 - ss(4.75, 5.1, t)) : ss(5.6, 5.9, t) * (1 - ss(6.45, 6.75, t));
        const sw = first ? ss(3.95, 4.7, t) : ss(5.85, 6.5, t), phi = first ? 1.3 - 2.3 * sw : -1.3 + 2.3 * sw;
        let x = -0.15 - 2.55 * up - 0.75 * on, y = on * phi, z = a.s * (0.25 + 0.15 * up) * (1 - on);
        if (t > 6.5) { x = -0.15 - 2.7 * slUp - 0.75 * slDn * (1 - slUp); y = 0; z = a.s * 0.18 * (1 - slDn); }
        a.sh.rotation.set(x, y, z); a.el.rotation.set(-0.35 * (on + slDn) - 0.15 * up, 0, 0);
      }
      GI2.body.rotation.x = -0.06 * up + 0.08 * slDn;
      return Math.PI / 2 + Math.PI * ss(4.95, 5.65, t);   // which way it faces
    };
    { const b4 = c.onUpdate; c.onUpdate = (dt) => { b4(dt);
        gt = (performance.now() - t0) / 1000 / (g.debugSlow || 1);   // (real time: the giant keeps step with the scene even when frames are slow)
        const rise = ss(0, 2.8, gt), down = ss(9.2, 10.4, gt);
        const sc = 1.3 * (0.05 + 0.95 * rise); G.scale.set(sc, sc * (1 - 0.92 * down), sc);
        G.position.y = -0.8 - 1.5 * down;
        GI2.M.uniforms.uT.value = gt; GI2.M.uniforms.uK.value = Math.min(1, rise * 1.4) * (1 - down);
        GI2.eyeM.opacity = ss(2.0, 2.8, gt) * (1 - down);
        const face = pose(gt); G.rotation.y = face + Math.sin(gt * 0.7) * 0.04;
        if (!down) { const p = chest(); hero.pos.lerp(V(p.x, p.y - 1.0, p.z), Math.min(1, dt * 3)); hero.yaw = face; hero.vel.set(0, 0, 0); }
        // the Avatar's light in its chest, beating like a heart (it shows him there through the water)
        if (rise > 0.5 && !down && Math.random() < 0.6) { const p = chest(); g.particles.emit({ pos: p, count: 1, life: [0.3, 0.5], size: [2.2, 3.6 + Math.sin(gt * 6) * 0.8], color: 0x9fd8ff, intensity: 2.4, alpha: [0.45, 0], sprite: 'glow', add: true, exact: true }); }
        if (Math.random() < 0.9 * (1 - down)) { const a = Math.random() * 6.28, r = 6 + Math.random() * 2; g.particles.emit({ pos: V(ctr.x + Math.cos(a) * r, 0.3, ctr.z + Math.sin(a) * r), count: 2, vel: V(Math.cos(a) * 3, 3 + Math.random() * 3, Math.sin(a) * 3), life: [0.6, 1.3], size: [0.8, 2.4], color: 0xf2f8ff, alpha: [0.7, 0], sprite: 'dust', drag: 0.8 }); }
        for (const i of [0, 1]) if (Math.random() < 0.35 * (1 - down) && rise > 0.6) { const f = GI2.fist(i); g.particles.emit({ pos: f, count: 2, radius: 1.6, vel: V(0, -2, 0), velSpread: 2, life: [0.5, 1], size: [0.4, 1.2], color: 0xe8f4ff, alpha: [0.7, 0], sprite: 'dust', drag: 1 }); }
        // the sweeps throw the soldiers off the banks; the fists in the canal put the fires out
        if (!flungE && gt > 4.3) { flungE = true; fling((s) => s.pos.x > ctr.x + 6, 1); c.shake(0.6); g.audio.play('splash', ctr); g.audio.play('waterStream', ctr); }
        if (!flungW && gt > 6.15) { flungW = true; fling((s) => s.pos.x < ctr.x + 6, -1); c.shake(0.6); g.audio.play('splash', ctr); }
        if (!slam && gt > 7.45) { slam = true; fling(() => true, 1); c.shake(1); c.flash(0.3); g.audio.play('stomp', ctr); g.audio.play('splash', ctr); g.audio.play('thunder', null, 0.6);
          g.particles.emit({ pos: V(ctr.x, 0.5, ctr.z), count: LITE ? 60 : 110, radius: 4, radial: 16, vel: V(0, 9, 0), velSpread: 4, life: [1, 2.2], size: [1, 3.5], color: 0xf4faff, alpha: [0.85, 0], sprite: 'dust', drag: 0.6 }); }
        if (slam) fireK = Math.max(0, fireK - dt * 0.45);
        if (slam && fireK > 0.1 && Math.random() < 0.5) { const f = fires[(Math.random() * fires.length) | 0]; g.particles.emit({ pos: V(f.x, f.y + 1, f.z), count: 2, radius: 1.5, vel: V(0, 2.2, 0), life: [1.5, 2.6], size: [2, 5], color: 0xe4e8ec, alpha: [0.5, 0], sprite: 'smoke', drag: 0.4 }); }   // steam where the water falls on the fires
      }; }
    g.audio.play('splash', ctr); g.audio.play('waterStream', ctr);
    c.shot(V(ctr.x + 24, 2.2, ctr.z + 16), V(ctr.x, 9, ctr.z), { to: V(ctr.x + 28, 3.2, ctr.z + 20), lookTo: V(ctr.x, 13, ctr.z), dur: 4, fov: 58 });
    while (gt < 2.7 && !c.skipping) await c.wait(0.1);
    g.audio.play('avatarOn', ctr); g.audio.play('thunder', null, 0.8); c.shake(0.7);
    // a soldier sees it
    const sv = made.foes.find((s) => s.alive && s.pos.x > ctr.x + 6);
    if (sv) { sv.yaw = Math.atan2(ctr.x - sv.pos.x, ctr.z - sv.pos.z); c.shot(c.rel(sv, 0.8, 1.3, -2.2), V(ctr.x, 14, ctr.z), { fov: 48, dur: 3, to: c.rel(sv, 1.0, 1.1, -2.6) }); await c.say(sv, 'Run! RUN!', 'לברוח! לברוח!', { anim: null, face: 'surprised', hold: 0.05 }); }
    // the sweeps, from up on the east bank
    c.shot(V(ctr.x + 32, 9, ctr.z + 10), V(ctr.x + 4, 9, ctr.z), { to: V(ctr.x + 36, 12, ctr.z + 2), lookTo: V(ctr.x, 8, ctr.z), dur: 6, fov: 62 });
    while (gt < 7.0 && !c.skipping) await c.wait(0.1);
    c.shot(V(ctr.x + 2, 7, ctr.z + 36), V(ctr.x, 8, ctr.z), { to: V(ctr.x + 3, 9, ctr.z + 40), dur: 4, fov: 58 });
    while (gt < 9.0 && !c.skipping) await c.wait(0.1);
    // it falls back into the canal; he is left on the bank, breathing hard
    c.shot(V(ctr.x + 20, 4, ctr.z + 18), V(ctr.x, 4, ctr.z), { to: V(ctr.x + 22, 5, ctr.z + 22), dur: 3, fov: 54 });
    while (gt < 10.2 && !c.skipping) await c.wait(0.1);
    g.audio.play('splash', ctr); c.shake(0.4);
    await c.fade(1, 0.5);
    G.visible = false; fireK = 0;
    if (A) saga.avatarQuiet?.(); hero.char.pose = null; hero.char.browDown = 0; hero.char.eyesClosed = 0;
    hero.place(bank.x + 0.4, bank.z - 0.8, -Math.PI / 2); hero.char.play('crouch', 0.01);
    if (made.woman) { made.woman.yaw = Math.atan2(hero.pos.x - made.woman.pos.x, hero.pos.z - made.woman.pos.z); }
    c.shot(hero.pos.clone().add(V(-2.6, 1.2, 1.8)), hero.pos.clone().setY(hero.pos.y + 0.8), { to: hero.pos.clone().add(V(-2.2, 1.1, 1.4)), dur: 6, fov: 42 });
    await c.fade(0, 0.6);
    c.mood('hope');
    if (made.woman) { c.closeUp(made.woman); await c.say(made.woman, 'You… There was hope.', 'אתה… באמת הייתה תקווה.', { anim: null, face: 'smile' }); }
    if (T) { T.placeAt?.(hero.pos.clone().add(V(1.6, 0, 1.9)), Math.atan2(-1.6, -1.9)); c.closeUp(T); await c.say(T, 'Note to self: never, ever make Arin angry.', 'תזכורת לעצמי: אף פעם, אבל אף פעם, לא לעצבן את ארין.', { anim: null, face: 'surprised' }); }
    await c.fade(1, 0.6);
  } finally {
    // everything the scene made goes away; he is put back on the quays, where the admiral is coming ashore
    c.onUpdate = null;
    for (const s of made.foes) { try { if (!s.gone) s.remove(); } catch (e) { /* */ } }
    g.enemies = g.enemies.filter((e) => e.tag !== 'siege');
    if (made.woman) { ch4.actors = ch4.actors.filter((a) => a !== made.woman); made.woman.char.removeFrom(g.scene); try { made.woman.char.dispose?.(); } catch (e) { /* */ } }
    if (made.blaze) { made.blaze.removeFromParent(); made.blaze.geometry.dispose(); made.blaze.material.dispose(); }
    made.giant?.dispose(); made.fish?.dispose(); if (made.light) g.magic.freeLight(made.light);
    g.sky.fireGlow = 0; saga.avatarQuiet?.();
    for (const n of [R, T]) if (n) n.held = false;
    hero.scripted = false; hero.char.pose = null; hero.char.browDown = 0; hero.char.browUp = 0; hero.char.eyesClosed = 0; hero.char.play(null, 0.3);
    hero.hp = Math.max(hero.hp, hero.maxHp * 0.6);
    const h = ch4 && g.terrain ? V(O.x + 55, 0, O.z - 196) : null;
    if (h) { hero.place(h.x, h.z, Math.PI); for (const [n, k] of [[R, 1.6], [T, -1.6]]) n?.placeAt?.(h.clone().add(V(k, 0, 1.8)), Math.PI); }
    g.flag?.('c4Siege', 1);
  }
  // (the screen comes back by itself as the scene ends, and the admiral's scene follows on at once, on the quays)
}
