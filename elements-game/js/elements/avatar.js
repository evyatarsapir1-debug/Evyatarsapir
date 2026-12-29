// Avatar State: the hero's rare state where all four elements answer at once.
// What really changes in the game while it is active:
//  - the eyes blaze with a strong blue light (glow sprites on the real eye bones, a blue light on the face)
//  - glowing markings appear on the head (an arrow from the crown down to the forehead) and along both arms to an
//    arrowhead on the back of each hand; they follow the skeleton every frame and draw themselves in on activation
//  - a blue energy aura around the body, the four elements orbiting it, a cool shift of the whole image
//  - all four elements usable, spells stronger and faster, the Special button becomes a four-element strike,
//    the hero moves faster and jumps higher, sound and voice deepen
// Limited by its own energy (shown on its button): a second press ends it early; it also ends when the energy runs out.
// After it ends it can be entered again 20 seconds later.
// The arrows on the arms and the backs of the hands are tattoos: always there in a dark blue, blazing in the state.
import * as THREE from 'three';
import { clamp, damp, rand } from '../core/util.js';
import { FourVoices } from './awakening.js';

const BLUE = new THREE.Color(0.55, 1.9, 4.2);   // HDR: blooms
const DUR = 28, COOL = 20;                       // seconds of state on a full charge / until it can be entered again after it ends
const INK = new THREE.Color(0x35517c);           // the tattoo ink: the same deep blue as the arrow on the head
const INK_GLOW = new THREE.Color(0.035, 0.05, 0.08);   // a touch of its own light, so in shade it stays blue (not black)
const _col = new THREE.Color();
const _v = new THREE.Vector3(), _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _w = new THREE.Vector3(); const _q = new THREE.Quaternion();

// a glowing line that always faces the camera (rebuilt from points every frame)
class Ribbon {
  constructor(scene, maxPts, width, mat, lit = false) {
    this.max = maxPts; this.w = width;
    const g = new THREE.BufferGeometry(); this.pos = new Float32Array(maxPts * 2 * 3); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3));
    if (lit) { this.nrm = new Float32Array(maxPts * 2 * 3).fill(0); for (let i = 1; i < this.nrm.length; i += 3) this.nrm[i] = 1; g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3)); }
    const idx = []; for (let i = 0; i < maxPts - 1; i++) { const k = i * 2; idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2); } g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; scene.add(this.mesh); this.g = g;
  }
  set(pts, cam, reveal = 1, nrms = null) {
    const n = Math.max(2, Math.min(pts.length, Math.ceil(pts.length * reveal))), P = this.pos, N = this.nrm;
    for (let i = 0; i < this.max; i++) {
      const j = Math.min(i, n - 1), p = pts[j], q = pts[Math.min(j + 1, n - 1)], o = pts[Math.max(j - 1, 0)];
      const t = _a.copy(q).sub(o).normalize(), view = N && nrms ? nrms[j] : _b.copy(cam).sub(p).normalize(), side = (N && nrms ? _c.crossVectors(view, t) : _c.crossVectors(t, view)).normalize();   // with normals: lying flat on the skin, wound so its front faces out along the normal (lit from the right side)
      const w = this.w * (j === n - 1 ? 0.3 : 1) * (i < n ? 1 : 0);
      P.set([p.x + side.x * w, p.y + side.y * w, p.z + side.z * w, p.x - side.x * w, p.y - side.y * w, p.z - side.z * w], i * 6);
      if (N && nrms) { const q2 = nrms[j]; N.set([q2.x, q2.y, q2.z, q2.x, q2.y, q2.z], i * 6); }
    }
    this.g.attributes.position.needsUpdate = true; if (N && nrms) this.g.attributes.normal.needsUpdate = true;
  }
  set visible(v) { this.mesh.visible = v; }
}
class Arrow {   // a small glowing arrowhead (triangle facing the camera)
  constructor(scene, mat) { const g = new THREE.BufferGeometry(); this.pos = new Float32Array(9); g.setAttribute('position', new THREE.BufferAttribute(this.pos, 3)); this.nrm = new Float32Array([0, 1, 0, 0, 1, 0, 0, 1, 0]); g.setAttribute('normal', new THREE.BufferAttribute(this.nrm, 3)); /* lit materials need a normal (without one the colour is NaN) */ g.setIndex([0, 1, 2]); this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 9; scene.add(this.mesh); this.g = g; }
  set(base, dir, size, cam, nrm = null) {
    const view = nrm ? _d.copy(nrm) : _d.copy(cam).sub(base).normalize(), side = (nrm ? _e.crossVectors(view, dir) : _e.crossVectors(dir, view)).normalize().multiplyScalar(size * 0.6);
    this.pos.set([base.x + dir.x * size, base.y + dir.y * size, base.z + dir.z * size, base.x + side.x, base.y + side.y, base.z + side.z, base.x - side.x, base.y - side.y, base.z - side.z]);
    for (let i = 0; i < 3; i++) this.nrm.set([view.x, view.y, view.z], i * 3);
    this.g.attributes.position.needsUpdate = true; this.g.attributes.normal.needsUpdate = true;
  }
  set visible(v) { this.mesh.visible = v; }
}

export class AvatarState {
  constructor(game) {
    this.game = game; this.active = false; this.k = 0; this.reveal = 0; this.charge = 100; this.t = 0; this.intro = 0;
    const s = game.scene;
    this.mat = new THREE.MeshBasicMaterial({ color: BLUE, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.glowMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.15, 0.55, 1.4), transparent: true, opacity: 0.35, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    this.lines = {}; this.glows = {};
    // the arm tattoos: lit like the skin (a normal per point), the ink colour turning into blazing blue in the state
    this.inkMat = new THREE.MeshLambertMaterial({ color: INK.clone(), emissive: new THREE.Color(0, 0, 0), side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
    for (const k of ['armR', 'armL', 'head']) { this.lines[k] = new Ribbon(s, 24, k === 'head' ? 0.0065 : 0.012, k === 'head' ? this.mat : this.inkMat, k !== 'head'); this.glows[k] = new Ribbon(s, 24, k === 'head' ? 0.024 : 0.016, this.glowMat, k !== 'head'); }
    this.arrows = { R: new Arrow(s, this.inkMat), L: new Arrow(s, this.inkMat), head: new Arrow(s, this.mat) };
    this.cool = 0;
    // eyes: two small blazing sprites on the eye bones and a soft horizontal flare
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d'); const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.25, 'rgba(160,220,255,0.9)'); gr.addColorStop(1, 'rgba(40,120,255,0)'); x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    // the eye itself: a flat, even light that fills the whole eye (no dark pupil left), soft at the rim - not a blinding star
    const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const x2 = c2.getContext('2d'); const g2 = x2.createRadialGradient(32, 32, 0, 32, 32, 32);
    g2.addColorStop(0, 'rgba(240,250,255,1)'); g2.addColorStop(0.55, 'rgba(205,236,255,1)'); g2.addColorStop(0.8, 'rgba(150,210,255,1)'); g2.addColorStop(1, 'rgba(90,160,255,0)'); x2.fillStyle = g2; x2.fillRect(0, 0, 64, 64);
    const eyeTex = new THREE.CanvasTexture(c2);
    this.eyes = [0, 1].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, color: new THREE.Color(0.92, 1.0, 1.08), depthWrite: false, depthTest: false, transparent: true })); sp.renderOrder = 10; s.add(sp); return sp; });
    this.flares = [0, 1].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(0.25, 0.7, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0.18 })); sp.renderOrder = 10; s.add(sp); return sp; });
    // lights exist from the start (no shader recompiles when the state begins): face and body
    this.faceLight = new THREE.PointLight(0x5ab8ff, 0, 2.2, 2); if (!matchMedia('(pointer: coarse)').matches) s.add(this.faceLight);   // phones: the body light is enough
    this.bodyLight = new THREE.PointLight(0x3a8cff, 0, 7, 2); s.add(this.bodyLight);
    // the four elements orbiting the body
    const M = game.magic.mat;
    this.orbs = [
      { el: 'water', m: new THREE.Mesh(new THREE.SphereGeometry(0.09, 20, 14), M.water), c: 0x8fd0ff },
      { el: 'fire', m: new THREE.Mesh(new THREE.SphereGeometry(0.032, 12, 8), M.fireCore), c: 0xff8a3a },
      { el: 'earth', m: new THREE.Mesh(game.magic.rockGeos[1], game.magic.rockMat), c: 0x9a8a6a },
      { el: 'air', m: new THREE.Mesh(new THREE.TorusGeometry(0.07, 0.018, 8, 20), game.magic._swirlMat(new THREE.Color(1, 1, 1), 0.9)), c: 0xffffff },
    ];
    this.orbs[2].m.scale.setScalar(0.09);
    for (const o of this.orbs) { o.m.visible = false; s.add(o.m); }
    this.voices = new FourVoices(game);   // the seal and the four veils of the awakening
    this._hide();
  }
  get player() { return this.game.player; }
  // woken yet? (in the storm at sea; old saves from after it count too). The scenes of the story use it; the player
  // cannot call it up until a teacher has shown the way
  get awake() { const g = this.game, Q = g.quests; if (!g.state.flags.avatarAwake && (Q?.started?.('n_awake') || Q?.done?.('n_awake'))) g.state.flags.avatarAwake = true; return !!g.state.flags.avatarAwake; }
  // the player can enter it only: when the story calls for it (the Sage's lesson, the great battle), and - once mastered -
  // when the danger is truly great (many enemies close around). Never before Sage Elun's teaching.
  get learned() { return this.game.state.flags.avatarLvl || 0; }
  get mastered() { return !!this.game.state.flags.avatarMaster; }
  get called() { const g = this.game; if (g.avatarCall) return true; const Q = g.quests; return !!Q?.active.some((id) => { const st = Q.stageOf(id); return st?.type === 'avatar' || st?.avatarOK; }); }
  danger() { const g = this.game, p = this.player?.pos; if (!p) return false; let n = 0, near = 0; for (const e of g.enemies) if (e.alive && !e.passive) { const d = e.pos.distanceTo(p); if (d < 26) n++; if (d < 18) near++; } return n >= 4 || (near >= 2 && this.player.hp < this.player.maxHp * 0.35); }
  get available() { if (this.game?.state?.flags?.avatarLost && !this.active) return false; return this.active || this.called || this.mastered; }   // (broken by the Sovereign's lightning in Chapter Ten, until it wakes again)   // once mastered: your own choice, any time (the cooldown still applies)
  // the button: start it, or (while active) leave it
  press() {
    const g = this.game;
    if (this.active) { this.end(); return; }   // a second press leaves the state
    if (!this.available) {
      g.hud?.toast(!this.learned ? 'הכוח הזה עוד ישן בתוכך — רק מורה אמיתי יוכל לעורר אותו' : this.mastered ? 'מצב האווטאר מתעורר רק כשהסכנה באמת גדולה' : 'עוד לא. החכם אֵלוּן יגיד לך מתי');
      g.audio.play('nope'); return;
    }
    if (this.cool > 0 && !this.called) { g.hud?.toast(`מצב האווטאר יחזור בעוד ${Math.ceil(this.cool)} שניות`); g.audio.play('nope'); g.hud?.pulseAvatar?.(); return; }
    if (g.dialogue?.active || this.player?.dead || this.waking) return;
    this.wake(1.7);   // quick, but still seen: the eyes light at once
  }
  // the power wakes slowly (the button, and the scenes that ask for it): the eyes begin to shine, the arrows on the head
  // and arms light up, blue energy gathers round the body and is drawn into it, the light spreads and grows, the wind
  // rises - and only then the full state breaks out (the same state, powers and timer as always)
  //   dur: seconds of real time; scripted: a scene's own awakening (no banner, no blast that hits, nothing for the quests
  //   to count) - kept apart from the button so the player's own choice is never touched by a scene
  wake(dur = 5.5, scripted = false) {
    const g = this.game, p = this.player; if (this.active || this.waking || this._closing || !p) return;
    this.waking = { t: 0, dur: Math.max(0.3, dur), scripted, n: 0 }; if (!scripted) p.char.eyesClosed = 0; this.voices.begin(p.pos);
    g.audio.avatarRise?.(this.waking.dur);   // a heartbeat, voices from far away, the tension climbing
  }
  _wakeTick(rdt) {
    const g = this.game, p = this.player, W = this.waking, now = performance.now();
    W.t += Math.min(0.5, W.last ? (now - W.last) / 1000 : rdt); W.last = now; if (W.cap) W.t = Math.min(W.t, W.dur * W.cap);   // (a scene can hold it half woken while he speaks)
    // real time: the awakening keeps step with the scene even when frames are slow
    const w = Math.min(1, W.t / W.dur), ss = (a, b) => { const x = clamp((w - a) / (b - a), 0, 1); return x * x * (3 - 2 * x); };
    // it starts at the head: the arrow on the head lights first, the light runs down into the arms, the blue energy
    // gathers, the wind rises - and only at the very end the eyes fill with light
    const own = !W.scripted, tatK = ss(0, own ? 0.45 : 0.3), armK = ss(0.15, own ? 0.75 : 0.55), auraK = ss(0.3, 0.85), windK = ss(own ? 0.05 : 0.5, 1), eyesK = own ? ss(0.04, 0.34) : ss(0.16, 0.32);
    // (by the button it takes three seconds: the arrows fill with light, the wind turns round him faster and faster and
    // lifts the dust and the leaves, his arms open, and slowly the eyes fill - then it breaks loose)
    if (own) { const ch = p.char; if (!ch.pose || ch.pose.kind === 'gather') { ch.pose ||= { kind: 'gather', k: 0, dur: 1.2, hold: true }; ch.pose.amt = ss(0, 0.9); }
      const q = p.pos, sp = 5 + 9 * windK; if (Math.random() < 0.35 + 0.6 * windK) g.particles.emit({ pos: q.clone().setY(q.y + 0.1), count: 2, radius: 1.5 + windK, vel: new THREE.Vector3(0, 0.5 + 2.2 * windK, 0), life: [0.7, 1.3], size: [0.5, 1.7], color: 0xd8d2c6, alpha: [0.2, 0], sprite: 'smoke', swirl: sp * 0.6, swirlC: q.clone(), drag: 0.5 });
      if (Math.random() < 0.3 * windK) g.particles.emit({ pos: q.clone().setY(q.y + 0.2), count: 1, radius: 1.7, vel: new THREE.Vector3(0, 1 + 2.4 * windK, 0), life: [1, 1.8], size: [0.11, 0.08], color: Math.random() < 0.5 ? 0x8a9a4a : 0xb08a50, alpha: [0.95, 0], sprite: 'leaf', swirl: sp * 0.7, swirlC: q.clone(), drag: 0.2, rotV: 7 }); }   // the eyes: about a second after the arrow
    W.eyes = eyesK; W.tat = tatK; W.arm = armK;
    if (p.dead) { this.waking = null; p.char.pose = null; this.voices.stop(); if (g.cam) g.cam.push = 0; return; }
    this.voices.gather(w, rdt, p.pos); if (!W.scripted) g.cam.push = ss(0.1, 1);   // the camera draws slowly nearer
    const P = g.particles, base = p.pos, mid = base.clone().add(_v.set(0, 1.05, 0));
    // blue energy gathering from the air and drawn into the body
    const nE = auraK * 3.2 * (W.scripted ? 1 : 0.8);
    for (let i = 0; i < nE; i++) { if (Math.random() > nE - i) break;
      const a = rand(0, Math.PI * 2), r = rand(1.1, 2.1), y = rand(-0.6, 0.9), at = mid.clone().add(_v.set(Math.cos(a) * r, y, Math.sin(a) * r));
      const vel = mid.clone().sub(at).multiplyScalar(rand(1.1, 1.6));
      P.emit({ pos: at, count: 1, vel, life: [0.55, 0.75], size: [0.03, 0.11], color: 0x7fc8ff, intensity: 2.2 + auraK, alpha: [0, 0.9 * auraK], sprite: 'glow', add: true, exact: true }); }
    // the inner light: a soft pulse at the chest growing stronger
    if (auraK > 0.05 && Math.random() < 0.35) P.emit({ pos: mid, count: 1, life: [0.25, 0.4], size: [0.35 * auraK, 0.9 * auraK], color: 0x9fd8ff, intensity: 1.2 + 1.5 * auraK, alpha: [0.35 * auraK, 0], sprite: 'glow', add: true, exact: true });
    // the wind: pale streaks rising round the body, no dust, no earth: only air
    if (windK > 0.02 && Math.random() < 0.7) P.emit({ pos: base.clone().add(_v.set(0, 0.2, 0)), count: 2, radius: 0.9 + windK * 0.5, spread: 0.05, vel: new THREE.Vector3(0, 1.2 + 2.2 * windK, 0), life: [0.5, 0.9], size: [0.04, 0.45], color: 0xe8f4ff, alpha: [0.35 * windK, 0], sprite: 'streak', swirl: 6 + 6 * windK, swirlC: base.clone(), drag: 0.6 });
    if (!W.scripted && windK > 0.3 && W.n++ % 20 === 0) { g.vegetation?.push?.(base.x, base.z, 3 + 4 * windK, 0.4 * windK); }
    g.cam && (g.cam.shake = Math.max(g.cam.shake || 0, 0.04 * windK));
    if (w >= 1) { this.waking = null; this._boom(W.scripted); }
  }
  // entering: the hero shuts his eyes for a moment (the world goes quiet), then - boom - they open blazing
  begin() {
    const g = this.game, p = this.player; if (this._closing) return;
    this._closing = 0.4; p.char.eyesClosed = 1;
    g.particles.emit({ pos: p.pos.clone().add(_v.set(0, 1, 0)), count: 26, radius: 1.6, spread: 0.1, vel: new THREE.Vector3(0, 0.4, 0), life: [0.35, 0.45], size: [0.1, 0.02], color: 0x8fd0ff, intensity: 2, alpha: [0, 1], sprite: 'glow', add: true, swirl: -6, swirlC: p.pos.clone(), drag: 1 });
    g.audio.play('glide', p.pos);
  }
  _boom(scripted = false) {
    const g = this.game, p = this.player; this.waking = null; this.active = true; this.intro = 1.6; this.t = 0; this.charge = 100; this.cool = 0; if (!scripted) p.char.eyesClosed = 0;   // (a scene opens the eyes itself, when it chooses)
    if (p.char.pose?.kind === 'gather') p.char.pose = { kind: 'spread', k: 0.2, dur: 0.7 };
    g.audio.play('avatarOn', p.pos); this.voices.open(); g.cam.push = 0;
    if (!scripted) { g.cam.fov += 16; if ((g.timeScale || 1) === 1) { g.timeScale = 0.4; this._slow = 0.5; } }   // the lens leaps back, and for half a second the world hangs still
    g.cam.shake = Math.max(g.cam.shake, 0.45); g.flash = Math.max(g.flash, 0.45); this.k = Math.max(this.k, 0.35); this.reveal = Math.max(this.reveal, 0.4);
    const P = g.particles, at = p.pos.clone().add(_v.set(0, 1, 0));
    P.emit({ pos: p.pos.clone().add(_v.set(0, 0.2, 0)), count: 70, radius: 0.5, spread: 0.1, radial: 14, life: [0.35, 0.8], size: [0.14, 0.03], color: 0x8fd0ff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, drag: 3 });
    P.emit({ pos: p.pos.clone(), count: 46, radius: 0.6, radial: 9, life: [0.8, 1.6], size: [1, 3.2], color: 0xd8e4f0, alpha: [0.45, 0], sprite: 'smoke', drag: 2.5 });
    P.emit({ pos: p.pos.clone().add(_v.set(0, 0.15, 0)), count: 40, radius: 0.8, radial: 13, life: [0.6, 1.2], size: [0.8, 2.8], color: 0xd8d2c6, alpha: [0.34, 0], sprite: 'smoke', drag: 2.4 });   // the dust of the ground thrown outwards (no ring of light round him)
    // pillar of light
    P.emit({ pos: p.pos.clone().add(_v.set(0, 0.5, 0)), count: 50, radius: 0.8, spread: 0.05, vel: new THREE.Vector3(0, 14, 0), life: [0.35, 0.7], size: [0.12, 1.4], color: 0xbfe6ff, intensity: 3.5, alpha: [1, 0], sprite: 'streak', add: true, drag: 0.5 });
    // a wind vortex rising round the body
    P.emit({ pos: p.pos.clone().add(_v.set(0, 0.3, 0)), count: 60, radius: 1.3, spread: 0.05, vel: new THREE.Vector3(0, 3.5, 0), life: [0.6, 1.1], size: [0.06, 0.7], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', swirl: 10, swirlC: p.pos.clone(), drag: 0.6 });
    g.vegetation.push(p.pos.x, p.pos.z, 9, 1); g.magic.shake(0.6, p.pos); g.audio.play('airBlast', p.pos);
    if (scripted) { g.quests?.event('avatar'); g.hud?.spellsChanged?.(); return; }   // a scene's awakening: the picture and the sound, nothing that hits or announces
    for (const t of g.hittables('player')) { if (t.isMonolith) continue; const tp = t.center || t.pos; const d = tp.distanceTo(p.pos); if (d < 7) t.hit?.(10, 'air', tp.clone().sub(p.pos).setY(0).normalize(), 9, p, { lift: 3 }); }
    { const N = { water: 'המים', fire: 'האש', earth: 'האדמה', air: 'האוויר' }, L = g.progress.learned.map((e) => N[e]); g.hud?.banner('מצב האווטאר', L.length >= 4 ? 'כל ארבעת היסודות עונים לך' : L.length > 1 ? L.slice(0, -1).join(', ') + ' ו' + L[L.length - 1] + ' עונים לך' : (L[0] || 'האוויר') + ' עונה לך', 2.5); }
    g.quests?.event('avatar');
    g.hud?.spellsChanged?.();
  }
  end() {
    const g = this.game, p = this.player; this.active = false; this.cool = COOL;
    g.audio.play('avatarOff', p.pos);
    g.particles.emit({ pos: p.pos.clone().add(_v.set(0, 1.2, 0)), count: 40, radius: 0.4, spread: 0.3, vel: new THREE.Vector3(0, 1.2, 0), life: [0.6, 1.2], size: [0.2, 0.04], color: 0x8fd0ff, intensity: 2, alpha: [1, 0], sprite: 'glow', add: true, drag: 1.5 });
    const P = g.progress; if (P.selected && !P.known[P.selected]) P.selected = P.spellbar[0];
    if (!P.el[P.active].learned) P.active = P.start;
    g.hud?.toast(`מצב האווטאר הסתיים — יחזור בעוד ${COOL} שניות`); g.hud?.spellsChanged?.();
  }
  _hide() { this.player?.char?.setTattooGlow?.(0); if (this.player?.char) this.player.char.avatarLids = false; for (const r of [this.lines.head, ...Object.values(this.glows), this.arrows.head]) r.visible = false; for (const e of [...this.eyes, ...this.flares]) e.visible = false; for (const o of this.orbs) o.m.visible = false; this.faceLight.intensity = 0; this.bodyLight.intensity = 0; }
  update(dt) {
    const g = this.game, p = this.player; if (!p) return;
    const rdt = dt / (g.timeScale || 1);   // real time, unaffected by the slow motion
    if (this._slow > 0) { this._slow -= rdt; if (this._slow <= 0 && g.timeScale === 0.4) g.timeScale = 1; }
    this.t += dt; this.intro = Math.max(0, this.intro - dt);
    if (this._cine > 0) { this._cine -= rdt; const ch = p.char, hd = ch.bones.head.getWorldPosition(new THREE.Vector3()); if (g.cam.cine) g.cam.cine.look.copy(hd).add(_v.set(0, -0.1, 0)); if (this._cine <= 0 && g.cam.mode === 'cine' && !g.dialogue?.active) g.cam.endCine(); }
    if (this.waking) this._wakeTick(rdt);
    this.voices.update(rdt, this.active, p.pos);
    if (this._closing > 0) { this._closing -= rdt; if (this._closing <= 0) { this._closing = 0; if (!p.dead) this._boom(); else p.char.eyesClosed = 0; } }
    if (this.active) { this.charge = Math.max(0, this.charge - dt * 100 / DUR); if (this.charge <= 0) this.end(); }
    else { this.cool = Math.max(0, this.cool - dt); this.charge = 100 * (1 - this.cool / COOL); }
    const Wk = this.waking;
    this.k = Wk ? damp(this.k, 0.62 * clamp((Wk.t / Wk.dur - 0.4) / 0.6, 0, 1), 4, rdt) : damp(this.k, this.active ? 1 : 0, this.active ? 5 : 1.5, dt);
    this.reveal = Wk ? Math.max(this.reveal, Wk.tat || 0) : this.active ? Math.min(1, this.reveal + dt * 3) : Math.max(0, this.reveal - dt * 0.9);
    const k = this.k, ch = p.char;
    // the grade of the whole picture shifts cool while the state lasts
    const G = g.post?.grade?.uniforms; if (G?.uAvatar) G.uAvatar.value = k;
    g.audio.avatarDrone?.(k);
    const pulse = 0.85 + Math.sin(this.t * 6) * 0.15, inten = k * pulse;
    if (Wk) { const tk = Wk.arm || 0; this._arms(Math.max(k, tk * 0.9), Math.max(inten, tk * pulse * 0.8)); } else this._arms(k, inten);   // the tattoos are always on the arms
    if (k < 0.01 && this.reveal <= 0 && !(Wk && Wk.eyes > 0.01)) { this._hide(); return; }
    const cam = g.camera.position, B = ch.bones, fp = g.cam.mode === 'fp';
    this.mat.opacity = Math.min(1, inten * 1.1); this.glowMat.opacity = 0.35 * inten;
    // ---- head: crown arrow down to the forehead ----
    const head = B.head.getWorldPosition(new THREE.Vector3()), neck = B.neck.getWorldPosition(new THREE.Vector3());
    const eL = B.eyeL ? B.eyeL.getWorldPosition(new THREE.Vector3()) : head.clone(), eR = B.eyeR ? B.eyeR.getWorldPosition(new THREE.Vector3()) : head.clone();
    const up = head.clone().sub(neck).normalize(), eyes = eL.clone().add(eR).multiplyScalar(0.5);
    const fwd = eyes.clone().sub(head); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    const c = head.clone().addScaledVector(up, 0.075), R = 0.128, hp = [];
    for (let i = 0; i <= 20; i++) { const th = (-95 + (i / 20) * 165) * Math.PI / 180; hp.push(c.clone().addScaledVector(up, Math.cos(th) * R).addScaledVector(fwd, Math.sin(th) * R)); }
    const showHead = !fp;
    // with the tattooed scalp the head arrow is lit on the skin itself; the floating line is only a fallback
    const tattoo = !!ch.cap; ch.setTattooGlow?.(this.reveal * pulse);
    this.lines.head.set(hp, cam, this.reveal); this.glows.head.set(hp, cam, this.reveal); this.lines.head.visible = this.glows.head.visible = showHead && !tattoo;
    const hTip = hp[hp.length - 1], hDir = hTip.clone().sub(hp[hp.length - 3]).normalize();
    this.arrows.head.set(hTip, hDir, 0.032, cam); this.arrows.head.visible = showHead && !tattoo && this.reveal > 0.95;
    // ---- eyes: blazing blue ----
    // drawn over the face (never lost inside the eye sockets), fading out as the face turns away from the camera
    const face = clamp((_v.copy(cam).sub(eyes).normalize().dot(fwd) + 0.25) / 0.45, 0, 1);
    [eL, eR].forEach((e, i) => {
      const pe = e.clone().addScaledVector(fwd, 0.03).addScaledVector(up, 0.003);
      this.eyes[i].position.copy(pe); const sideV = clamp(_v.copy(cam).sub(e).normalize().dot(_w.copy(e).sub(eyes).normalize()) * 2.2 + 1.35, 0, 1);   // the eye on the far side of a turned face is behind the nose: its light is not drawn over the cheek
      const ek = clamp(Wk ? Wk.eyes : this.active ? Math.max(k, 0.95) : k, 0, 1), fk = ek, shut = (p.char.eyesClosed || 0) > 0.5;
      const dm = clamp(cam.distanceTo(pe) / 3.2, 1, 3.4);   /* far away (a wide shot, up in the sky) the light still fills the eyes */ const sh = 1;   /* both eyes the same size and strength (the far one used to be smaller and dimmer: one eye looked weak) */ this.eyes[i].scale.set(0.06 * dm * (0.9 + 0.1 * ek) * sh, 0.042 * dm * (0.9 + 0.1 * ek) * sh, 1);   /* the far eye, seen edge-on, is narrower */ this.eyes[i].material.opacity = Math.min(1, ek * 2) * Math.min(1, face * 2); this.eyes[i].material.depthTest = sideV < 0.3;   /* the far eye of a turned face keeps its light too, hidden by the nose only where the nose is in front */   /* a glowing disc over the whole eye: no eyeball, no pupil seen through it */   /* the whole eye covered in a soft, even light */ this.eyes[i].visible = !fp && !shut && ek > 0.02 && face > 0.01; p.char.avatarLids = !fp && ek > 0.35;   /* (and the eye under the light is shut, so no pupil ever shows at its edge) */
      this.flares[i].position.copy(pe); this.flares[i].scale.set(0.11 * dm * fk * (0.9 + 0.1 * pulse), 0.03 * dm * fk, 1); this.flares[i].material.opacity = 0.5 * fk * face;   /* light pouring out of the eyes */ this.flares[i].visible = !fp && fk > 0.02 && face > 0.01 && (p.char.eyesClosed || 0) <= 0.5;
    });
    // ---- light on the face and body ----
    this.faceLight.position.copy(eyes).addScaledVector(fwd, 0.25); this.faceLight.intensity = 0.25 * inten;
    this.bodyLight.position.copy(p.pos).add(_v.set(0, 1.1, 0)); this.bodyLight.intensity = 2.2 * inten;
    // ---- aura and the four elements in orbit ----
    const P = g.particles, base = p.pos;
    if (k > 0.05 && Math.random() < 0.9) {
      P.emit({ pos: base.clone().add(_v.set(0, rand(0.1, 1.7), 0)), count: 2, radius: rand(0.35, 0.6), spread: 0.05, vel: new THREE.Vector3(0, rand(0.5, 1.4), 0), life: [0.4, 0.9], size: [0.12 * k, 0.02], color: 0x7fc8ff, intensity: 2.4, alpha: [k, 0], sprite: 'glow', add: true, swirl: 5, swirlC: base, exact: true });
      if (p.vel.length() > 3 && Math.random() < 0.6) P.emit({ pos: base.clone().add(_v.set(0, 1, 0)), count: 2, spread: 0.3, vel: p.vel.clone().multiplyScalar(-0.2), life: [0.25, 0.45], size: [0.4, 0.1], color: 0x8fd0ff, intensity: 1.6, alpha: [0.6 * k, 0], sprite: 'glow', add: true, exact: true });
    }
    // (the orbit shows only once more than one of them would circle him: a single lone water ball hanging round him is gone)
    const nOrb = this.orbs.filter((o) => o.el !== 'air' && g.progress?.el[o.el]?.learned).length;
    this.orbs.forEach((o, i) => {
      const a = this.t * 1.7 + (i / 4) * Math.PI * 2, r = 0.95 * k;
      o.m.visible = k > 0.08 && nOrb > 1 && o.el !== 'air' && !!g.progress?.el[o.el]?.learned;   // (the air is the wind itself round him: no ring floating by his face)
      o.m.position.set(base.x + Math.cos(a) * r, base.y + 1.15 + Math.sin(this.t * 2 + i) * 0.25, base.z + Math.sin(a) * r);
      o.m.rotation.set(this.t * 2, this.t * 3, 0);
      if (o.m.visible && Math.random() < 0.5) P.emit({ pos: o.m.position, count: 1, life: [0.2, 0.4], size: [0.1, 0.02], color: o.c, intensity: o.el === 'earth' ? 1 : 2, alpha: [0.8, 0], sprite: o.el === 'water' ? 'drop' : o.el === 'fire' ? 'flame' : o.el === 'earth' ? 'chip' : 'streak', add: o.el !== 'earth', exact: true });
    });
  }
  // the arrows on the arms: from the shoulder, over the elbow and forearm, to an arrowhead on the back of the hand
  _arms(k, inten) {
    const g = this.game, ch = this.player.char, cam = g.camera.position, show = ch.visible !== false && !this.player.dead;
    for (const r of [this.lines.armR, this.lines.armL, this.arrows.R, this.arrows.L]) r.visible = show;
    this.glows.armR.visible = this.glows.armL.visible = show && k > 0.02;
    if (!show) return;
    ch.root.updateMatrixWorld(true);
    this.inkMat.color.copy(INK).lerp(_col.setRGB(0.58, 0.82, 1), Math.min(1, k * 1.2)); this.inkMat.emissive.copy(BLUE).multiplyScalar(0.8 * inten).add(INK_GLOW);   // blazing like the head arrow
    const wide = ch.root.scale.x;   // the broadened body has thicker arms
    // the tattoo is measured once on the resting arm (down the outer side, from the top of the shoulder to the back of
    // the hand) and stored in each bone's own space: from then on it moves with the arm like ink on the skin
    if (!this._tat || this._tatCh !== ch) { this._tatCh = ch; this._tat = { R: this._measure(ch, 'R', wide), L: this._measure(ch, 'L', wide) }; }   // (measured again if the hero's body was rebuilt)
    this._tatF = (this._tatF || 0) + 1;   // the skin's bone matrices are brought up to date once per frame
    for (const side of ['R', 'L']) {
      const T = this._tat[side], pts = [], nr = [];
      for (const q of T) {
        if (q.m) {   // glued to a vertex of the skinned body: it moves exactly as the skin does (no sliding over the elbow)
          if (q.m.skeleton && q.m.skeleton._tatF !== this._tatF) { q.m.skeleton._tatF = this._tatF; q.m.skeleton.update(); }
          q.m.getVertexPosition(q.vi, _v).applyMatrix4(q.m.matrixWorld); q.b.getWorldQuaternion(_q); pts.push(_v.add(_c.copy(q.dl).applyQuaternion(_q)).clone());
        } else pts.push(q.b.localToWorld(_v.copy(q.p)).clone());
        nr.push(_a.copy(q.n).transformDirection(q.b.matrixWorld).clone());
      }
      this.lines['arm' + side].set(pts, cam, 1, nr);
      if (k > 0.02) this.glows['arm' + side].set(pts, cam, Math.max(0.05, this.reveal), nr);
      const tip = pts[pts.length - 1], dir = tip.clone().sub(pts[pts.length - 3]).normalize();
      this.arrows[side].set(tip, dir, 0.05, cam, nr[nr.length - 1]);
    }
  }
  // how far the skin is from the bone along `n` at point q: the outermost vertex of the real (skinned) body there
  _skinDepth(ch, q, axis, n) {
    const v = new THREE.Vector3(), rel = new THREE.Vector3(); let best = -1;
    ch.model.traverse((m) => {
      if (!m.isSkinnedMesh || (ch.skinMats || []).includes(m.material) || m === ch.cap) return;
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) {
        m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); rel.copy(v).sub(q);
        const along = rel.dot(axis); if (Math.abs(along) > 0.02) continue;
        rel.addScaledVector(axis, -along); const dn = rel.dot(n); if (dn <= 0 || dn > 0.12) continue;
        if (rel.addScaledVector(n, -dn).length() > 0.018) continue;   // only vertices straight out along n
        if (dn > best) best = dn;
      }
    });
    return best > 0 ? best : null;
  }
  _nearVertex(ch, w) {
    const v = new THREE.Vector3(); let best = null, bd = 0.03 * 0.03;
    ch.model.traverse((m) => {
      if (!m.isSkinnedMesh || (ch.skinMats || []).includes(m.material) || m === ch.cap) return;
      const P = m.geometry.attributes.position;
      for (let i = 0; i < P.count; i++) { m.getVertexPosition(i, v); v.applyMatrix4(m.matrixWorld); const d = v.distanceToSquared(w); if (d < bd) { bd = d; best = { m, i, p: v.clone() }; } }
    });
    return best;
  }
  _measure(ch, side, wide) {
    ch.model.updateMatrixWorld(true); ch.model.traverse((m) => { if (m.isSkinnedMesh) m.skeleton.update(); });   // the skin's bone matrices in step with the bones now (they are otherwise only updated when drawn)
    const A = ch.arm[side], sh = A.a.getWorldPosition(new THREE.Vector3()), el = A.b.getWorldPosition(new THREE.Vector3()), hd = A.c.getWorldPosition(new THREE.Vector3());
    const fing = ch.model.getObjectByName(`Bip01_${side}_Finger2`) || A.c, ft = fing.getWorldPosition(new THREE.Vector3());
    const other = ch.arm[side === 'R' ? 'L' : 'R'].a.getWorldPosition(new THREE.Vector3());
    const lat = sh.clone().sub(other).setY(0).normalize();   // straight out to the side of the body
    // one straight direction per bone (upper arm, forearm, hand), so the line runs straight along each
    const segs = [[sh, el, A.a], [el, hd, A.b], [hd, ft, A.c]].map(([p0, p1, bone]) => {
      const axis = p1.clone().sub(p0).normalize();
      const n = Math.abs(lat.dot(axis)) > 0.7 ? new THREE.Vector3(0, 1, 0) : lat.clone();   // arm held out sideways (T-pose): its top is the side that faces out when it hangs
      n.addScaledVector(axis, -n.dot(axis)); if (n.lengthSq() < 1e-4) n.set(0, 1, 0); n.normalize();
      return { axis, n, bone };
    });
    const raw = [];
    for (let i = 0; i <= 7; i++) raw.push([sh.clone().lerp(el, 0.02 + i * 0.98 / 7), 0.05 * wide, 0]);
    for (let i = 1; i <= 8; i++) raw.push([el.clone().lerp(hd, i / 8 * 0.96), (0.045 - i * 0.0022) * wide, 1]);
    // the line ends at the wrist (the arrowhead sits on the wrist, pointing to the hand) - nothing on the hand itself
    // how deep the skin is at each point, then smoothed (median, then average) so bumps in the mesh make no zigzag
    let d = raw.map(([q, r, si]) => { const v = this._skinDepth(ch, q, segs[si].axis, segs[si].n); return v != null ? clamp(v, r * 0.2, r * 1.5) : r; });
    const med = d.map((_, i) => { const w = [d[Math.max(0, i - 1)], d[i], d[Math.min(d.length - 1, i + 1)]].sort((x, y) => x - y); return w[1]; });
    // each segment becomes a perfectly straight line: a least-squares line through its depths, raised just enough
    // that it hardly sinks under the skin anywhere along it (but never floated more than 3 mm for one bump)
    d = med.slice();
    for (let s = 0; s < 3; s++) {
      const ix = raw.map((r, i) => (r[2] === s ? i : -1)).filter((i) => i >= 0), n = ix.length; if (n < 2) continue;
      let sx = 0, sy = 0, sxx = 0, sxy = 0; ix.forEach((i, t) => { sx += t; sy += med[i]; sxx += t * t; sxy += t * med[i]; });
      const b = (n * sxy - sx * sy) / (n * sxx - sx * sx || 1), a = (sy - b * sx) / n;
      let lift = 0; ix.forEach((i, t) => { lift = Math.max(lift, med[i] - 0.0015 - (a + b * t)); });
      lift = Math.min(lift, 0.003); ix.forEach((i, t) => { d[i] = a + b * t + lift; });
    }
    return raw.map(([q, , si], i) => {
      const S = segs[si], w = q.clone().addScaledVector(S.n, d[i] + 0.0003);   // right on the skin
      const inv = new THREE.Matrix4().copy(S.bone.matrixWorld).invert();
      // the nearest vertex of the skinned body: the point is kept as that vertex plus a tiny offset in the bone's frame
      const near = this._nearVertex(ch, w), bq = S.bone.getWorldQuaternion(new THREE.Quaternion()).invert();
      const out = { b: S.bone, n: S.n.clone().transformDirection(inv) };
      if (near) { out.m = near.m; out.vi = near.i; out.dl = w.clone().sub(near.p).applyQuaternion(bq); }
      out.p = w.applyMatrix4(inv);
      return out;
    });
  }
  toJSON() { return { charge: this.charge, cool: this.cool }; }
}
