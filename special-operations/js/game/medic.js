// Wounded, not dead: a hit that would kill you puts you down on the ground instead. The nearest of your soldiers
// runs over under fire, kneels by you and treats you (you watch it from outside your body), then you get up and
// carry on where you are. Nobody near enough to reach you in time - or a second bad hit while you're down - and
// it ends as before.
import * as THREE from 'three';

const DOWN_MAX = 50;     // seconds you can hold on without help
const TREAT = 6;         // seconds of treatment once the medic kneels by you
const LINES = {
  call: ['חובש! נפגעתי!', 'נפגעתי! מישהו!'],
  coming: ['מחזיק מעמד, אני בא אליך!', 'אני בדרך אליך, תחזיק!', 'מכסים עליי — אני רץ אליו!'],
  start: ['אני פה. תסתכל עליי, זה שטחי.', 'אני מטפל בך, אל תזוז.', 'חוסם עורקים... מחזיק. נשום.'],
  done: ['זהו, חבוש. אתה בסדר, קום.', 'סיימתי. ממשיכים — תישאר נמוך.', 'עצרתי את הדימום. יאללה, קום.'],
};
const pick = (a) => a[Math.floor(Math.random() * a.length)];

export class Medic {
  constructor(G) { this.G = G; this.kit = null; }
  // the player would die from this hit: can he go down instead?
  canDown(dmg) {
    const G = this.G, P = G.player, M = G.mission;
    if (P.downed || P.vehicle || dmg >= 400 || !M?.team || M.done) return false;
    return !!this.pickMedic();
  }
  pickMedic() {
    const G = this.G, P = G.player, M = G.mission;
    let best = null, bd = 260;
    for (const a of M.team) { if (a.dead || a.offTeam || a.h.downed) continue; const d = a.pos.distanceTo(P.pos) + (a.seatedIn ? 40 : 0); if (d < bd) { bd = d; best = a; } }
    return best;
  }
  down() {
    const G = this.G, P = G.player;
    P.pitch = Math.min(P.pitch, -0.55);   // the camera comes out over you, looking down at you on the ground
    P.downed = true; P.health = 1; P.downAt = G.time; P.downHits = 0; P.ads = false; P.sprinting = false; P.vel.set(0, 0, 0);
    this.t = 0; this.treatT = 0; this.medic = null; this.said = 0;
    G.hud.toast('🩸 נפגעת!', 'אתה על הקרקע — חובש בדרך אליך', 4); G.audio.ui?.('alarm');
    this.assign();
  }
  assign() {
    const G = this.G, P = G.player, V = G.vehicles, a = this.pickMedic(); this.medic = a; if (!a) return;
    if (a.seatedIn) { const v = a.seatedIn; if (v.ai?.driver === a) { v.ai = null; v.stop(); } V.unseat(a, true); }
    if (a.board) { a.board.seat.res = null; a.board = null; }
    a.script = null; a.breach = null; a.medicFor = true; a.stop();
    G.radio.say(a.who, pick(LINES.coming), { local: a.pos.distanceTo(P.pos) < 30 });
  }
  update(dt) {
    const G = this.G, P = G.player; if (!P.downed) return;
    if (P.dead) { this.end(false); return; }
    this.t += dt;
    let a = this.medic;
    if (!a || a.dead || !G.mission?.team.includes(a)) { a = null; this.treatT = 0; this.hideKit(); if (this.t < DOWN_MAX - 8) this.assign(); a = this.medic; }
    const left = Math.max(0, DOWN_MAX - this.t);
    if (!a || left <= 0) { if (left <= 0 || !a) { this.bleedOut(); return; } }
    // the medic: run to a spot beside you, kneel, treat
    const side = new THREE.Vector3(Math.cos(P.yaw), 0, -Math.sin(P.yaw)), spot = { x: P.pos.x + side.x * 1.15, z: P.pos.z + side.z * 1.15 };
    const d = Math.hypot(a.pos.x - spot.x, a.pos.z - spot.z);
    if (d > 1.2 && this.treatT === 0) {
      a.goTo(spot.x, spot.z, d > 6 ? 5.6 : 2.2, 'stand'); a.medicT = G.time;
      G.hud.prompt(`🩸 <b>${a.M.short}</b> רץ אליך · ${Math.round(d)} מ׳ · מחזיק עוד ${Math.ceil(left)} שנ׳`, 'medic');
    } else {
      if (this.treatT === 0) { a.stop(); G.radio.say(a.who, pick(LINES.start), { local: true }); this.showKit(a); G.audio.mech?.('equip'); }
      this.treatT += dt; a.medicT = G.time;
      a.h.pos.x += (spot.x - a.h.pos.x) * Math.min(1, dt * 4); a.h.pos.z += (spot.z - a.h.pos.z) * Math.min(1, dt * 4);   // kneeling right beside you
      a.h.wish.set(0, 0, 0); a.stance = 'crouch'; a.h.wantCrouch = true; a.target = null;
      const dir = Math.atan2(P.pos.x - a.pos.x, P.pos.z - a.pos.z); a.h.faceYaw = dir;
      // the hands at work: leaning over the wound, a little up and down
      a.h.aimAt = (a._mAim ||= new THREE.Vector3()).set(P.pos.x, P.pos.y + 0.35 + Math.sin(G.time * 5) * 0.12, P.pos.z);
      if (a.h.gun) a.h.gun.group.visible = false;
      if (Math.random() < dt * 1.5) G.audio.click?.(1400 + Math.random() * 800, 0.06, 0.02);   // packaging, tape
      const k = Math.min(1, this.treatT / TREAT);
      G.hud.prompt(`🩹 <b>${a.M.short}</b> מטפל בך · ${Math.round(k * 100)}%`, 'medic');
      if (k >= 1) this.revive(a);
    }
  }
  warmMats() { this.buildKit(); return [this.kit.clone()]; }
  buildKit() {
    if (this.kit) return;
    const g = new THREE.Group(), box = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.14, 0.24), new THREE.MeshStandardMaterial({ color: 0x3b4a2c, roughness: 0.8 }));
    const cross = new THREE.Mesh(new THREE.PlaneGeometry(0.12, 0.12), new THREE.MeshBasicMaterial({ map: crossTex() })); cross.rotation.x = -Math.PI / 2; cross.position.y = 0.071;
    const roll = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.05, 0.1, 10), new THREE.MeshStandardMaterial({ color: 0xeeeeea, roughness: 0.9 })); roll.rotation.z = Math.PI / 2; roll.position.set(0.28, -0.02, 0.05);
    box.castShadow = true; g.add(box, cross, roll); this.kit = g;
  }
  showKit(a) {
    const G = this.G, P = G.player;
    this.buildKit();
    const x = (a.pos.x + P.pos.x) / 2 + Math.sin(P.yaw) * 0.45, z = (a.pos.z + P.pos.z) / 2 + Math.cos(P.yaw) * 0.45;
    this.kit.position.set(x, G.physics.groundAt(x, z, P.pos.y + 1) + 0.07, z); this.kit.rotation.y = Math.random() * 6;
    G.scene.add(this.kit);
  }
  hideKit() { this.kit?.removeFromParent(); }
  revive(a) {
    const G = this.G, P = G.player;
    P.downed = false; P.health = 60; P.lastHurt = G.time; P.safeT = G.time + 2.5; P.stance = 1;
    if (a) { a.medicFor = false; if (a.h.gun) a.h.gun.group.visible = true; a.h.aimAt = null; G.radio.say(a.who, pick(LINES.done), { local: true }); }
    G.hud.prompt('', 'medic'); G.hud.prompt(''); G.hud.toast('✓ טופלת', 'ממשיכים', 2.5); G.audio.ui?.('objective');
    setTimeout(() => this.hideKit(), 20000);
  }
  bleedOut() {
    const G = this.G, P = G.player;
    this.end(true); P.health = 0; P.dead = true; G.onPlayerDeath?.();
  }
  end(dead) {
    const G = this.G, P = G.player, a = this.medic;
    P.downed = false; this.hideKit(); G.hud.prompt('', 'medic'); G.hud.prompt('');
    if (a) { a.medicFor = false; if (a.h.gun) a.h.gun.group.visible = true; }
    this.medic = null;
  }
}
let _ct = null;
function crossTex() {
  if (_ct) return _ct;
  const c = document.createElement('canvas'); c.width = c.height = 32; const x = c.getContext('2d');
  x.fillStyle = '#f2f2ee'; x.fillRect(0, 0, 32, 32); x.fillStyle = '#c4161c'; x.fillRect(12, 4, 8, 24); x.fillRect(4, 12, 24, 8);
  return (_ct = new THREE.CanvasTexture(c));
}
