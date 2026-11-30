// Game weapons (generic in-game items, no real-world specifications) and their mechanics: aiming from the camera
// (over-the-shoulder while you shoot), muzzle flashes and tracers, hits on people and vehicles, explosions that
// push and wreck cars, thrown grenades (with a real throwing animation) and placed charges.
import * as THREE from 'three';
import { segmentVsBox, verticalOverlap } from '../physics/collision.js';
import { heightAt } from '../world/terrain.js';

export const WEAPONS = {
  p7: { name: 'אקדח', kind: 'pistol', price: 1200, ammoPack: 30, ammoPrice: 80, rate: 3, damage: 9, pedDmg: 4, range: 90, color: 0x3a3f45, hold: 'pistol', mag: 12, reloadT: 1.35 },
  x4: { name: 'רובה סער', kind: 'rifle', price: 4800, ammoPack: 90, ammoPrice: 160, rate: 9, damage: 6, pedDmg: 3, range: 120, auto: true, color: 0x4a4f3a, hold: 'rifle', mag: 30, reloadT: 1.9 },
  nz: { name: 'רובה צלפים', kind: 'long', price: 7500, ammoPack: 12, ammoPrice: 140, rate: 0.9, damage: 34, pedDmg: 8, range: 260, color: 0x2f3b2a, hold: 'rifle', mag: 5, reloadT: 2.3 },
  hp: { name: 'מטול', kind: 'heavy', price: 14000, ammoPack: 6, ammoPrice: 600, rate: 0.7, damage: 60, range: 160, explosive: 6, color: 0x5a6148, hold: 'heavy', mag: 1, reloadT: 2.4 },
  gr: { name: 'רימון', kind: 'grenade', price: 50, ammoPack: 1, ammoPrice: 50, rate: 1.2, explosive: 7, damage: 70, thrown: true, color: 0x4f5a3c, hold: 'hand' },
  fc: { name: 'פצצה דו־צדדית', kind: 'charge', price: 80, ammoPack: 1, ammoPrice: 80, rate: 1, explosive: 8, damage: 80, thrown: true, sticky: true, fuse: 5, color: 0xb59a6a, hold: 'hand' },   // sticks where you put it, goes off by itself after 5 s
};
export const WEAPON_ORDER = ['p7', 'x4', 'nz', 'hp', 'gr', 'fc'];

const _q = [];
const _v = new THREE.Vector3(), _d = new THREE.Vector3();
const clamp01 = (x) => Math.max(0, Math.min(1, x));

// Where a bullet lands on the body: a head shot kills on the spot; the chest, belly, shoulder, arm or leg wound the
// person (they keep fighting, hurt) until enough hits take them down. No health bars.
export function bodyZone(p, hy, lat) {
  if (p.state === 'knocked' || p.state === 'dead') return 'vital';      // lying on the ground: any shot finishes it
  const H = 1.8 * (p.modelApp?.height || 1), f = hy / H;
  if (f >= 0.85) return 'head';
  if (f >= 0.62 && lat < 0.11) return 'vital';                          // neck / heart
  if (f >= 0.7) return 'shoulder';
  if (f >= 0.5) return lat > 0.2 ? 'arm' : 'belly';
  return 'leg';
}
export class WeaponSystem {
  constructor(scene, statics) {
    this.scene = scene; this.statics = statics;
    this.cool = 0;
    this.tracers = [];
    this.fx = [];
    this.projectiles = [];
    this.charges = [];
    this.flash = new THREE.PointLight(0xffaa55, 0, 30, 2);
    scene.add(this.flash);
    this.tracerMat = new THREE.LineBasicMaterial({ color: 0xffffff, transparent: true });
    this.fireMat = new THREE.MeshBasicMaterial({ color: 0xffa040, transparent: true, depthWrite: false });
    this.smokeMat = new THREE.MeshLambertMaterial({ color: 0x555555, transparent: true, depthWrite: false });
    this.sphere = new THREE.SphereGeometry(1, 14, 10);
    this.gunMeshes = {};
    // realistic shot effects: glowing tracer streaks, ejected brass, impact sparks, bullet holes, muzzle smoke
    this.tracerGeo = new THREE.CylinderGeometry(1, 1, 1, 5, 1, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
    this.addMat = new THREE.MeshBasicMaterial({ color: 0xffe3a0, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    this.brassGeo = new THREE.CylinderGeometry(0.006, 0.006, 0.024, 6);
    this.brassMat = new THREE.MeshStandardMaterial({ color: 0xc9a227, metalness: 0.9, roughness: 0.3 });
    this.holeGeo = new THREE.CircleGeometry(0.035, 8);
    this.holeMat = new THREE.MeshBasicMaterial({ color: 0x15130f, transparent: true, opacity: 0.85, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
    this.sparkGeo = new THREE.BoxGeometry(0.012, 0.012, 0.06);
    this.casings = []; this.holes = []; this.sparks = [];
    this.burning = [];
    // realistic fire: a soft flame sprite texture (additive), a pool of orange lights for burning cars
    this.flameTex = (() => {
      const c = document.createElement('canvas'); c.width = 64; c.height = 128; const x = c.getContext('2d');
      const g = x.createRadialGradient(32, 92, 2, 32, 80, 60);
      g.addColorStop(0, 'rgba(255,250,220,1)'); g.addColorStop(0.2, 'rgba(255,200,80,0.95)'); g.addColorStop(0.5, 'rgba(255,110,20,0.6)'); g.addColorStop(1, 'rgba(120,20,0,0)');
      x.fillStyle = g; x.beginPath(); x.moveTo(32, 2); x.bezierCurveTo(60, 50, 64, 100, 32, 126); x.bezierCurveTo(0, 100, 4, 50, 32, 2); x.fill();
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
    })();
    this.fireLights = [0, 1].map(() => { const l = new THREE.PointLight(0xff7a2a, 0, 16, 1.6); scene.add(l); return l; });
  }

  // brass shell flying out of the right side of the gun
  _eject(player) {
    if (!this.gunInner) return;
    const p = new THREE.Vector3(0, -0.25, 0.05).applyMatrix4(this.gunInner.matrixWorld);
    const fx = Math.sin(player.facing), fz = Math.cos(player.facing), rx = -fz, rz = fx;
    const m = new THREE.Mesh(this.brassGeo, this.brassMat); m.position.copy(p); this.scene.add(m);
    this.casings.push({ obj: m, v: new THREE.Vector3(rx * (1.6 + Math.random()) - fx * 0.4, 2 + Math.random(), rz * (1.6 + Math.random()) - fz * 0.4), spin: new THREE.Vector3(Math.random() * 20, Math.random() * 20, 0), t: 4 });
    if (this.casings.length > 40) { const c = this.casings.shift(); this.scene.remove(c.obj); }
  }
  // what the bullet hits: hole (walls, ground, cars), sparks, dust
  _impact(point, dir, hard) {
    const n = dir.clone().negate();
    const hole = new THREE.Mesh(this.holeGeo, this.holeMat.clone());
    hole.position.copy(point).addScaledVector(n, 0.02); hole.lookAt(point.clone().addScaledVector(n, 1));
    this.scene.add(hole); this.holes.push({ obj: hole, t: 25 });
    if (this.holes.length > 50) { const h = this.holes.shift(); this.scene.remove(h.obj); }
    const k = hard ? 7 : 4;
    for (let i = 0; i < k; i++) {
      const sp = new THREE.Mesh(this.sparkGeo, this.addMat.clone());
      sp.material.color.setHex(hard ? 0xffd27a : 0xd8cfb8);
      sp.position.copy(point).addScaledVector(n, 0.05);
      const v = n.clone().multiplyScalar(2 + Math.random() * 3).add(new THREE.Vector3((Math.random() - 0.5) * 4, Math.random() * 3, (Math.random() - 0.5) * 4));
      sp.lookAt(sp.position.clone().add(v)); this.scene.add(sp);
      this.sparks.push({ obj: sp, v, t: 0.25 + Math.random() * 0.2 });
    }
  }

  // realistic hand-held model in the player's right hand (barrel along +z from the hand at y = -0.3)
  attachGun(player, id) {
    const hand = player.model.arms[1].elbow;
    if (this.holstering) { this.holstering.mount.parent?.remove(this.holstering.mount); this.holstering = null; player.holsterK = 0; }
    if (this.gun && !id && player.state === 'foot') { this.holstering = { mount: this.gun, t: 0.32 }; this.gun = null; }   // put it away with a short animation
    if (this.gun) { this.gun.parent?.remove(this.gun); this.gun = null; this.gunInner = null; }
    this.gunMag = null; this.gunSlide = null; this.gunBolt = null; this.leftFingers = null; this.reloading = null; player.reloadK = 0;
    if (!id) { player.drawK = 1; return; }
    const W = WEAPONS[id];
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x24272b, metalness: 0.75, roughness: 0.35 });
    const poly = new THREE.MeshStandardMaterial({ color: 0x1b1d20, metalness: 0.1, roughness: 0.7 });
    const furn = new THREE.MeshStandardMaterial({ color: W.kind === 'long' ? 0x5b4630 : 0x2c2f33, metalness: 0.1, roughness: 0.6 });
    const glass = new THREE.MeshStandardMaterial({ color: 0x1d3b52, metalness: 0.9, roughness: 0.1 });
    const add = (geo, m, x, y, z, rx = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.x = rx; o.castShadow = true; g.add(o); return o; };
    const bx = (w, h, d) => new THREE.BoxGeometry(w, h, d), cy = (r, l, n = 10) => new THREE.CylinderGeometry(r, r, l, n).rotateX(Math.PI / 2);
    let muzzle = 0.3;
    if (W.kind === 'grenade') {
      add(new THREE.SphereGeometry(0.05, 12, 10), new THREE.MeshStandardMaterial({ color: 0x4f5a3c, roughness: 0.6 }), 0, -0.31, 0.03).scale.set(1, 1.25, 1);
      add(bx(0.02, 0.04, 0.02), steel, 0, -0.25, 0.03); add(new THREE.TorusGeometry(0.014, 0.003, 4, 10), steel, 0.02, -0.24, 0.03);
    } else if (W.kind === 'charge') {
      add(bx(0.16, 0.08, 0.11), new THREE.MeshStandardMaterial({ color: 0x8a6f4a, roughness: 0.8 }), 0, -0.3, 0.04);
      add(bx(0.05, 0.03, 0.04), new THREE.MeshStandardMaterial({ color: 0x1d1d1f, emissive: 0xff2020, emissiveIntensity: 0.6 }), 0, -0.25, 0.04);
    } else if (W.kind === 'pistol') {
      const slide = add(bx(0.034, 0.042, 0.19), steel, 0, -0.262, 0.07);   // slide (kicks back on every shot)
      for (let i = 0; i < 5; i++) { const sr = new THREE.Mesh(bx(0.036, 0.03, 0.004), poly); sr.position.set(0, 0, -0.07 + i * 0.008); slide.add(sr); }   // rear grip serrations
      const port = new THREE.Mesh(bx(0.002, 0.016, 0.04), poly); port.position.set(0.018, 0.006, 0.02); slide.add(port);   // ejection port
      const sf = new THREE.Mesh(bx(0.006, 0.01, 0.01), steel); sf.position.set(0, 0.025, 0.08); slide.add(sf);           // front sight
      const sb = new THREE.Mesh(bx(0.016, 0.01, 0.01), steel); sb.position.set(0, 0.025, -0.085); slide.add(sb);         // rear sight
      add(bx(0.03, 0.03, 0.15), poly, 0, -0.293, 0.065);                   // frame
      add(bx(0.026, 0.01, 0.05), poly, 0, -0.308, 0.12);                   // accessory rail
      add(bx(0.031, 0.11, 0.05), poly, 0, -0.34, -0.005, 0.22);            // grip
      for (let i = 0; i < 4; i++) add(bx(0.033, 0.004, 0.044), steel, 0, -0.305 - i * 0.022, -0.012 + i * 0.005, 0.22);   // grip texture lines
      add(bx(0.006, 0.03, 0.05), steel, 0, -0.318, 0.04);                  // trigger guard
      add(bx(0.004, 0.018, 0.006), steel, 0, -0.312, 0.035, 0.3);          // trigger
      add(bx(0.01, 0.014, 0.012), steel, 0, -0.248, -0.03);                // hammer
      add(cy(0.008, 0.02), steel, 0, -0.262, 0.17);                        // muzzle
      this.gunMag = add(bx(0.026, 0.11, 0.04), steel, 0, -0.35, -0.008, 0.22);   // magazine in the grip (drops out on reload)
      add(bx(0.034, 0.012, 0.054), poly, 0, -0.402, -0.02, 0.22);          // magazine base plate
      this.gunSlide = slide;
      muzzle = 0.18;
    } else if (W.kind === 'heavy') {
      add(cy(0.055, 0.95, 14), new THREE.MeshStandardMaterial({ color: 0x5a6148, roughness: 0.6 }), 0, -0.26, 0.2);
      add(cy(0.07, 0.12, 14), poly, 0, -0.26, 0.66); add(cy(0.065, 0.1, 14), poly, 0, -0.26, -0.27);
      add(bx(0.03, 0.1, 0.04), poly, 0, -0.33, 0.0, 0.2); add(bx(0.03, 0.09, 0.04), poly, 0, -0.33, 0.25, 0.1);
      add(bx(0.03, 0.05, 0.08), steel, 0.05, -0.2, 0.12);                  // sight
      add(cy(0.012, 0.03), glass, 0.05, -0.2, 0.17);                      // sight lens
      add(bx(0.11, 0.02, 0.1), poly, 0, -0.2, -0.12);                     // shoulder rest
      for (const z of [-0.1, 0.5]) add(new THREE.TorusGeometry(0.058, 0.006, 5, 14), steel, 0, -0.26, z);   // tube bands
      // the projectile's nose sits in the front of the tube (gone after the shot, back on reload)
      this.gunMag = add(new THREE.ConeGeometry(0.05, 0.16, 12).rotateX(Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6b6f4f, roughness: 0.5 }), 0, -0.26, 0.76);
      muzzle = 0.72;
    } else {
      const long = W.kind === 'long';
      add(bx(0.045, 0.07, 0.3), steel, 0, -0.27, 0.08);                    // receiver
      add(bx(0.002, 0.022, 0.06), poly, 0.0235, -0.262, 0.1);              // ejection port
      add(bx(0.05, 0.055, long ? 0.26 : 0.2), furn, 0, -0.275, long ? 0.36 : 0.32); // handguard / fore-end
      if (!long) for (let i = 0; i < 6; i++) add(bx(0.052, 0.008, 0.012), poly, 0, -0.245, 0.24 + i * 0.03);   // top rail ridges
      add(cy(0.011, long ? 0.42 : 0.28), steel, 0, -0.262, long ? 0.66 : 0.55);     // barrel
      add(cy(0.016, 0.05), steel, 0, -0.262, long ? 0.88 : 0.7);           // muzzle device
      add(bx(0.03, 0.09, 0.045), poly, 0, -0.33, -0.01, 0.3);              // pistol grip
      add(bx(0.006, 0.03, 0.05), steel, 0, -0.31, 0.03);                   // trigger guard
      add(bx(0.004, 0.018, 0.006), steel, 0, -0.305, 0.03, 0.3);           // trigger
      add(bx(0.04, 0.075, 0.27), furn, 0, -0.285, -0.2);                   // stock
      add(bx(0.044, 0.09, 0.03), poly, 0, -0.285, -0.335);                 // butt pad
      add(bx(0.008, 0.012, 0.03), steel, -0.024, -0.29, -0.3);             // sling swivel
      this.gunBolt = add(long ? new THREE.SphereGeometry(0.012, 8, 6) : bx(0.03, 0.012, 0.02), steel, long ? 0.04 : 0, long ? -0.255 : -0.236, long ? -0.01 : -0.06);   // bolt knob / charging handle
      if (!long) { this.gunMag = add(bx(0.03, 0.13, 0.055), poly, 0, -0.355, 0.14, 0.25); add(bx(0.012, 0.035, 0.012), steel, 0, -0.218, 0.42); add(bx(0.02, 0.025, 0.04), steel, 0, -0.226, 0.0); }
      else { this.gunMag = add(bx(0.03, 0.06, 0.05), poly, 0, -0.32, 0.13); add(cy(0.022, 0.26), steel, 0, -0.205, 0.08); add(cy(0.027, 0.05), glass, 0, -0.205, 0.22); add(cy(0.025, 0.05), glass, 0, -0.205, -0.06); for (const z of [0.0, 0.16]) add(bx(0.02, 0.03, 0.02), steel, 0, -0.228, z);
        for (const sx of [-1, 1]) add(bx(0.008, 0.008, 0.16), steel, sx * 0.015, -0.31, 0.5);   // folded bipod legs
      }
      muzzle = long ? 0.92 : 0.73;
    }
    // fingers wrapped around the grip (and the support hand's fingers on the fore-end for two-handed weapons)
    if (!W.thrown && !W.placed) {
      const skin = player.model.mats.skin;
      const fg = (w, h, d) => new THREE.BoxGeometry(w, h, d);
      const gz = W.kind === 'pistol' ? -0.005 : W.kind === 'heavy' ? 0.0 : -0.01, tilt = W.kind === 'pistol' ? 0.22 : 0.3;
      const rf = new THREE.Group(); rf.position.set(0, -0.33, gz); rf.rotation.x = tilt; g.add(rf);
      for (let i = 0; i < 3; i++) { const f = new THREE.Mesh(fg(0.042, 0.017, 0.022), skin); f.position.set(0, -0.006 - i * 0.02, 0.028); rf.add(f); }   // middle, ring, little finger
      const th = new THREE.Mesh(fg(0.016, 0.018, 0.05), skin); th.position.set(-0.022, 0.012, 0.0); rf.add(th);    // thumb along the left side
      const trig = new THREE.Mesh(fg(0.014, 0.014, 0.045), skin); trig.position.set(0.006, 0.03, 0.045); trig.rotation.x = -tilt; rf.add(trig);   // index finger on the trigger
      this.leftFingers = null;
      if (W.hold === 'rifle' || W.hold === 'heavy') {
        const lf = new THREE.Group(); lf.position.set(0, -0.3, W.kind === 'heavy' ? 0.25 : W.kind === 'long' ? 0.36 : 0.3); g.add(lf);
        for (let i = 0; i < 4; i++) { const f = new THREE.Mesh(fg(0.064, 0.015, 0.017), skin); f.position.set(0.004, 0, -0.03 + i * 0.02); lf.add(f); }   // fingers curl under the fore-end
        const lt = new THREE.Mesh(fg(0.015, 0.05, 0.02), skin); lt.position.set(-0.03, 0.03, 0); lf.add(lt);   // thumb up the left side
        this.leftFingers = lf;
      }
    }
    // muzzle flash (hidden until a shot)
    if (!W.thrown && !W.placed) {
      const fm = new THREE.MeshBasicMaterial({ color: 0xffd27a, transparent: true, opacity: 0.95, blending: THREE.AdditiveBlending, depthWrite: false });
      const f = new THREE.Group(); f.position.set(0, -0.262, muzzle + 0.03);
      const cone = new THREE.Mesh(new THREE.ConeGeometry(0.045, 0.22, 7).rotateX(Math.PI / 2).translate(0, 0, 0.1), fm); f.add(cone);
      const star = new THREE.Mesh(new THREE.PlaneGeometry(0.2, 0.2), fm); f.add(star);
      const star2 = star.clone(); star2.rotation.y = Math.PI / 2; f.add(star2);
      f.visible = false; g.add(f); this.muzzleFlash = f;
    } else this.muzzleFlash = null;
    // the model is built with the barrel along +z; turn it so the barrel follows the forearm (forearm = -y of the elbow)
    const mount = new THREE.Group(); mount.position.set(0, -0.29, 0.015); mount.rotation.x = Math.PI / 2;
    g.position.set(0, 0.29, 0); mount.add(g);
    hand.add(mount);
    this.gun = mount; this.gunInner = g; this.gunMuzzle = muzzle;
    this.magRest = this.gunMag?.position.clone(); this.slideRest = this.gunSlide?.position.clone(); this.boltRest = this.gunBolt?.position.clone();
    // draw: the weapon comes out of the holster / off the back into the hands
    this.drawDur = W.hold === 'pistol' || W.hold === 'hand' ? 0.42 : 0.6; this.drawT = this.drawDur; player.drawK = 0; mount.visible = false;
    this.audio?.mech('draw');
    const inv = this.lastCtx?.econ?.weapons?.[id];
    if (inv && W.mag && inv.mag === undefined) inv.mag = Math.min(inv.ammo, W.mag);
    if (W.kind === 'heavy' && inv && !inv.mag && this.gunMag) this.gunMag.visible = false;
  }

  // reload: only for magazine weapons, when the magazine isn't full and there is spare ammunition
  startReload(id, inv) {
    const W = WEAPONS[id];
    if (!W?.mag || this.reloading || !this.gun) return false;
    if (inv.mag === undefined) inv.mag = Math.min(inv.ammo, W.mag);
    if (inv.mag >= W.mag || inv.ammo <= inv.mag) return false;
    this.reloading = { t: 0, dur: W.reloadT, id };
    return true;
  }
  _dropMag() {
    // the empty magazine falls out of the gun and bounces on the ground
    const m = this.gunMag; if (!m) return;
    m.updateWorldMatrix(true, false);
    const c = new THREE.Mesh(m.geometry, m.material); m.matrixWorld.decompose(c.position, c.quaternion, c.scale);
    this.scene.add(c);
    this.casings.push({ obj: c, v: new THREE.Vector3((Math.random() - 0.5) * 0.6, -0.5, (Math.random() - 0.5) * 0.6), spin: new THREE.Vector3(Math.random() * 6, Math.random() * 6, 0), t: 8 });
    if (this.casings.length > 40) { const o = this.casings.shift(); this.scene.remove(o.obj); }
  }

  // ray from the camera; returns { point, vehicle?, ped? }
  _ray(origin, dir, range, vehicles, peds, ignore) {
    let best = range, hit = null;
    const ex = origin.x + dir.x * range, ey = origin.y + dir.y * range, ez = origin.z + dir.z * range;
    this.statics.query(Math.min(origin.x, ex) - 1, Math.min(origin.z, ez) - 1, Math.max(origin.x, ex) + 1, Math.max(origin.z, ez) + 1, _q);
    for (const c of _q) {
      if (c.off || c.tag === 'water') continue;
      const t = segmentVsBox(origin.x, origin.y, origin.z, ex, ey, ez, c, 0) * range;
      if (t < best) { best = t; hit = null; }
    }
    for (const v of vehicles) {
      if (v === ignore) continue;
      const t = segmentVsBox(origin.x, origin.y, origin.z, ex, ey, ez, v.collider, 0) * range;
      if (t < best) { best = t; hit = { vehicle: v }; }
    }
    for (const p of peds) {
      // vertical cylinder test
      const ox = p.x - origin.x, oz = p.z - origin.z;
      const t = ox * dir.x + oz * dir.z;
      if (t < 0 || t > best) continue;
      const cx = origin.x + dir.x * t - p.x, cz = origin.z + dir.z * t - p.z;
      const y = origin.y + dir.y * t;
      if (cx * cx + cz * cz < 0.25 && y > p.y && y < p.y + 1.85) {
        // where on the body: height up the body and how far off its centre line (sideways, in the person's own frame)
        const yaw = p.state === 'knocked' || p.state === 'dead' ? (p.fallYaw ?? p.yaw ?? 0) : (p.yaw ?? 0);
        best = t; hit = { ped: p, zone: bodyZone(p, y - p.y, Math.abs(cx * Math.cos(yaw) - cz * Math.sin(yaw))) };
      }
    }
    // ground
    for (let s = 2; s < best; s += 2) {
      const y = origin.y + dir.y * s;
      if (y < heightAt(origin.x + dir.x * s, origin.z + dir.z * s, y + 0.5)) { best = s; hit = null; break; }
    }
    return { dist: best, point: new THREE.Vector3(origin.x + dir.x * best, origin.y + dir.y * best, origin.z + dir.z * best), ...(hit || {}) };
  }

  _tracer(a, b, color) {
    // a short glowing streak that races from the muzzle to the target
    const len = a.distanceTo(b);
    const m = new THREE.Mesh(this.tracerGeo, this.addMat.clone()); m.material.color.setHex(color);
    m.position.copy(a); m.lookAt(b); m.scale.set(0.012, 0.012, Math.min(len, 6));
    this.scene.add(m);
    this.tracers.push({ obj: m, t: 0.08, a: a.clone(), b: b.clone(), len, streak: true });
    // muzzle smoke wisp
    const sm = new THREE.Mesh(this.sphere, this.smokeMat.clone()); sm.material.color.setHex(0xbdb8ae);
    sm.position.copy(a); sm.scale.setScalar(0.05); this.scene.add(sm);
    this.fx.push({ obj: sm, t: 0.7, life: 0.7, grow: 0.35, rise: 0.25, type: 'smoke' });
    // dust puff where the bullet hits
    const s = new THREE.Mesh(this.sphere, this.smokeMat.clone()); s.material.color.setHex(0x9a958c);
    s.position.copy(b); s.scale.setScalar(0.12); this.scene.add(s);
    this.fx.push({ obj: s, t: 0.6, life: 0.6, grow: 0.9, rise: 0.4, type: 'smoke' });
  }

  // a shot fired by someone else (police, soldiers, gangs): the same look as yours - muzzle flash + light at the
  // gun, a tracer streak, an impact puff where it lands, and the gunshot sound. Game effect only.
  npcShot(from, to, kind = 'pistol', audio) {
    this._tracer(from, to, 0xffd9a0);
    this._spark(from, 0xffc060, kind === 'rifle' ? 0.12 : 0.09, 0.06);
    this.flash.position.copy(from); this.flash.intensity = Math.max(this.flash.intensity, 14); this._flashT = Math.max(this._flashT || 0, 0.06);
    _d.subVectors(to, from).normalize();
    this._impact(to, _d, false);
    audio?.gunshot?.(kind === 'rifle' ? 'rifle' : 'pistol');
  }
  // a car window shatters: the glass turns to a few loose shards falling out, the frame stays (game effect)
  _shatter(v, p) {
    if (!v.glassBroken) {
      v.glassBroken = true;
      let gm = v._glassMat;
      if (!gm) { gm = v._glassMat = new THREE.MeshStandardMaterial({ color: 0x2c3c4a, metalness: 0.5, roughness: 0.06, transparent: true, opacity: 0.36 }); v.parts.body.traverse((o) => { if (o.isMesh && o.material?.transparent && o.material.opacity < 0.9 && o.material.metalness >= 0.5) o.material = gm; }); }
      gm.userData.op0 = gm.userData.op0 ?? gm.opacity; gm.userData.broken = true; gm.opacity = 0.07;
      for (let i = 0; i < 16; i++) {
        const s = new THREE.Mesh(new THREE.BoxGeometry(0.03 + Math.random() * 0.05, 0.004, 0.03 + Math.random() * 0.05), new THREE.MeshStandardMaterial({ color: 0xcfe6f2, transparent: true, opacity: 0.7, metalness: 0.4, roughness: 0.1 }));
        s.position.copy(p); this.scene.add(s);
        this.casings.push({ obj: s, t: 4, v: new THREE.Vector3((Math.random() - 0.5) * 3, Math.random() * 2, (Math.random() - 0.5) * 3), spin: new THREE.Vector3(Math.random() * 10, Math.random() * 10, 0), debris: true });
      }
    }
    this._spark(p, 0xe8f6ff, 0.05, 0.08);
  }
  _spark(p, color, size, life) {
    const m = this.fireMat.clone(); m.color.setHex(color);
    const s = new THREE.Mesh(this.sphere, m);
    s.position.copy(p); s.scale.setScalar(size);
    this.scene.add(s);
    this.fx.push({ obj: s, t: life, life, grow: size * 2, type: 'spark' });
  }

  _flame(p, size, life, vx = 0, vy = 1.2, vz = 0) {
    const m = new THREE.SpriteMaterial({ map: this.flameTex, color: 0xffffff, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false });
    const s = new THREE.Sprite(m); s.position.copy(p); s.scale.set(size * 0.6, size, 1); this.scene.add(s);
    this.fx.push({ obj: s, t: life, life, size, vel: new THREE.Vector3(vx, vy, vz), type: 'flame' });
  }
  // a plane hitting the sea: a column of white spray, a ring of foam, a short burst of fire and smoke
  splash(p, size = 1) {
    this._spark(p, 0xffb040, 1.2 * size, 0.4);
    for (let i = 0; i < 6; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * 2.5 * size; this._flame(new THREE.Vector3(p.x + Math.cos(a) * r, p.y + 0.4 + Math.random(), p.z + Math.sin(a) * r), 2.2 * size, 0.7 + Math.random() * 0.4, 0, 2.5, 0); }
    const white = new THREE.MeshBasicMaterial({ color: 0xf4f8fa, transparent: true, depthWrite: false });
    for (let i = 0; i < 26; i++) {
      const s = new THREE.Mesh(this.sphere, white.clone()), a = Math.random() * Math.PI * 2, r = Math.random() * 3 * size;
      s.position.set(p.x + Math.cos(a) * r, p.y + 0.3, p.z + Math.sin(a) * r); s.scale.setScalar(0.6 + Math.random() * 1.2 * size); this.scene.add(s);
      this.fx.push({ obj: s, t: 1.6 + Math.random(), life: 2.4, grow: 1.6 * size, rise: 6 + Math.random() * 9 * size, type: 'smoke' });   // spray thrown up high
    }
    const ring = new THREE.Mesh(new THREE.RingGeometry(1.6, 2.4, 40), new THREE.MeshBasicMaterial({ color: 0xe4eef2, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide }));
    ring.rotation.x = -Math.PI / 2; ring.position.set(p.x, p.y + 0.06, p.z); this.scene.add(ring);
    this.fx.push({ obj: ring, t: 4, life: 4, grow: 4 * size, rise: 0, type: 'smoke' });
    for (let i = 0; i < 5; i++) { const s = new THREE.Mesh(this.sphere, this.smokeMat.clone()); s.material.color.setHex(0x3a3a3a); s.position.set(p.x + (Math.random() - 0.5) * 3, p.y + 1, p.z + (Math.random() - 0.5) * 3); s.scale.setScalar(1.2 * size); this.scene.add(s); this.fx.push({ obj: s, t: 5, life: 5, grow: 2.5 * size, rise: 3, type: 'smoke' }); }
  }
  explode(p, radius, damage, ctx) {
    this._spark(p, 0xffb040, radius * 0.3, 0.5);
    // fireball: a burst of flames rolling outwards and up, burning debris, a scorch mark
    for (let i = 0; i < 14; i++) { const a = Math.random() * Math.PI * 2, r = Math.random() * radius * 0.35; this._flame(new THREE.Vector3(p.x + Math.cos(a) * r, p.y + 0.2 + Math.random() * 1.2, p.z + Math.sin(a) * r), radius * (0.55 + Math.random() * 0.45), 0.6 + Math.random() * 0.5, Math.cos(a) * 3, 2.5 + Math.random() * 3, Math.sin(a) * 3); }
    for (let i = 0; i < 9; i++) {
      const d = new THREE.Mesh(new THREE.BoxGeometry(0.12 + Math.random() * 0.2, 0.06 + Math.random() * 0.1, 0.1 + Math.random() * 0.2), new THREE.MeshStandardMaterial({ color: 0x2a2622, roughness: 0.9 }));
      d.position.copy(p).add(new THREE.Vector3(0, 0.4, 0)); d.castShadow = true; this.scene.add(d);
      const a = Math.random() * Math.PI * 2, sp = 5 + Math.random() * 7;
      this.casings.push({ obj: d, t: 6, v: new THREE.Vector3(Math.cos(a) * sp, 5 + Math.random() * 6, Math.sin(a) * sp), spin: new THREE.Vector3(Math.random() * 12, Math.random() * 12, 0), debris: true });
    }
    const sc = new THREE.Mesh(new THREE.CircleGeometry(radius * 0.4, 20), new THREE.MeshBasicMaterial({ color: 0x0c0a08, transparent: true, opacity: 0.55, depthWrite: false }));
    sc.rotation.x = -Math.PI / 2; sc.position.set(p.x, heightAt(p.x, p.z, p.y + 0.5) + 0.03, p.z); this.scene.add(sc);
    this.fx.push({ obj: sc, t: 40, life: 40, type: 'scorch' });
    for (let i = 0; i < 7; i++) {
      const s = new THREE.Mesh(this.sphere, this.smokeMat.clone());
      s.position.set(p.x + (Math.random() - 0.5) * radius * 0.5, p.y + Math.random(), p.z + (Math.random() - 0.5) * radius * 0.5);
      s.scale.setScalar(radius * 0.18);
      this.scene.add(s);
      this.fx.push({ obj: s, t: 2.5, life: 2.5, grow: radius * 0.5, rise: 1.5 + Math.random(), type: 'smoke' });
    }
    this.flash.position.copy(p); this.flash.intensity = 60; this._flashT = 0.25;
    ctx.onShake?.(Math.min(1, radius / Math.max(4, p.distanceTo(ctx.camera.position) * 0.6)));
    for (const v of ctx.vehicles) {
      const dx = v.x - p.x, dz = v.z - p.z, d = Math.hypot(dx, dz);
      if (d > radius) continue;
      const k = 1 - d / radius, L = d || 1;
      v.vx += (dx / L) * 14 * k * (2000 / Math.max(800, v.T.mass)); v.vz += (dz / L) * 14 * k * (2000 / Math.max(800, v.T.mass));
      v.bumped = 1.5;
      v.addDamage(damage * k * 1.6, -dx / L, -dz / L);
      if (d < radius * 0.55) v.damage = 100;   // direct hit: the vehicle is destroyed
      if (v.damage >= 100 && !v.wrecked) {
        v.wreck?.();
        // destroyed: blown up a little, then it burns for a while (fire + black smoke)
        if (!v.ai) { v.vy = 6; v.y += 0.3; }
        if (v.ai) { v.ai.cruise = 0; v.ai.baseCruise = 0; }
        this.burning.push({ v, t: 25 });
        ctx.onCrime?.(v.T.police ? 'copHit' : 'explosion', v.x, v.z);
        ctx.onShake?.(0.4);
      }
    }
    for (const ped of ctx.peds) {
      const d = Math.hypot(ped.x - p.x, ped.z - p.z);
      if (d < radius * 0.7 && ctx.hitPed) ctx.hitPed(ped, 8);
      else if (d < radius * 1.4) ctx.scare?.(ped, p, true);
      else if (d < 40) ctx.scare?.(ped, p, false);
    }
    const pl = ctx.player;
    const dp = Math.hypot(pl.x - p.x, pl.z - p.z);
    if (dp < radius) { ctx.hurtPlayer?.(Math.round(45 * (1 - dp / radius))); if (pl.state === 'foot') { pl.vx += (pl.x - p.x) / (dp || 1) * 6; pl.vz += (pl.z - p.z) / (dp || 1) * 6; pl.vy = 4; pl.grounded = false; } }
  }

  // trigger held / pressed this frame
  _bombHud() {
    let el = this._bombEl;
    if (!el) { el = this._bombEl = document.createElement('div'); el.id = 'bombTimer'; document.getElementById('hud')?.appendChild(el); }
    const t = this.charges.length ? Math.min(...this.charges.map((c) => c.t)) : null;
    el.classList.toggle('show', t !== null);
    if (t !== null) { const txt = `💣 ${Math.ceil(t)}`; if (el.textContent !== txt) el.textContent = txt; }
  }
  update(dt, ctx) {
    const { player, econ, input, camera } = ctx;
    this.lastCtx = ctx;
    this.cool -= dt;
    const id = econ.equipped;
    const canUse = id && player.state === 'foot' && econ.weapons[id];
    if (canUse) {
      const W = WEAPONS[id], inv = econ.weapons[id];
      if (W.mag && inv.mag === undefined) inv.mag = Math.min(inv.ammo, W.mag);
      if (inv.mag > inv.ammo) inv.mag = inv.ammo;
      const want = W.auto ? input.isHeld('fire') : input.wasPressed('fire');
      if (want && this.cool <= 0) {
        if (inv.ammo > 0 && (!W.mag || inv.mag > 0) && !this.reloading && !(this.drawT > this.drawDur * 0.4)) {
          inv.ammo--; if (W.mag) inv.mag--;
          this.kickT = 0.07;                                       // slide / bolt snaps back
          if (W.mag && inv.mag === 0 && inv.ammo > 0) this.autoReloadT = 0.35;   // empty: reload by itself
          if (W.kind === 'heavy' && this.gunMag) this.gunMag.visible = false;
          this.cool = 1 / W.rate;
          player.firing = 0.35; player.aimT = 2.5;
          camera.getWorldDirection(_d);
          // gentle aim assist (touch screens): snap to a person right next to the crosshair
          if (!W.thrown && !W.placed && !W.explosive && W.kind !== 'long') {   // no assist for the launcher or the scoped rifle
            let best = 0.12, tgt = null;
            const C = camera.position;
            for (const ped of ctx.peds) {
              if (ped.state === 'dead') continue;
              _v.set(ped.x - C.x, ped.y + 1.25 - C.y, ped.z - C.z);
              const L = _v.length(); if (L > W.range) continue;
              const ang = Math.acos(Math.min(1, _v.dot(_d) / L));
              if (ang < best) {
                best = ang;
                // the point of the crosshair ray at the person's distance, pulled onto the body (not to its centre)
                const t = _v.dot(_d), px = C.x + _d.x * t, py = C.y + _d.y * t, pz = C.z + _d.z * t;
                let ox = px - ped.x, oz = pz - ped.z; const ol = Math.hypot(ox, oz), k = ol > 0.2 ? 0.2 / ol : 1; ox *= k; oz *= k;
                const ty = Math.min(ped.y + 1.75, Math.max(ped.y + 0.15, py));
                tgt = new THREE.Vector3(ped.x + ox - C.x, ty - C.y, ped.z + oz - C.z).normalize();
              }
            }
            if (tgt) _d.copy(tgt);
          }
          player.facing = Math.atan2(_d.x, _d.z);
          const origin = new THREE.Vector3(player.x + _d.x * 0.5, player.y + 1.45, player.z + _d.z * 0.5);
          if (W.thrown) {
            // wind up and throw: the grenade leaves the hand at the end of the arm swing
            player.throwT = 0.55;
            this.pendingThrow = { t: 0.3, W, dir: _d.clone() };
            this.cool = Math.max(this.cool, 0.6);
          } else if (W.placed) {
            // two-sided sticky charge: sticks to the wall / door / car in front of you (or the floor), 5 s fuse
            const s = new THREE.Group();
            s.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), new THREE.MeshStandardMaterial({ color: 0xb59a6a, roughness: 0.8 })));
            const strip = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.065), new THREE.MeshStandardMaterial({ color: 0xc0392b })); s.add(strip);
            const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.07), new THREE.MeshBasicMaterial({ color: 0xff2a2a })); led.position.y = 0.05; s.add(led);
            const fx = Math.sin(player.facing), fz = Math.cos(player.facing);
            const from = new THREE.Vector3(player.x, player.y + 1.0, player.z), hit = this._ray(from, new THREE.Vector3(fx, 0, fz), 1.4, ctx.vehicles, [], null);
            const dist = hit.point ? hit.point.distanceTo(from) : 99;
            let stuck = null;
            if (dist < 1.35) { s.position.copy(hit.point).addScaledVector(new THREE.Vector3(fx, 0, fz), -0.04); s.rotation.y = player.facing; if (hit.vehicle) stuck = { v: hit.vehicle, ox: s.position.x - hit.vehicle.x, oy: s.position.y - hit.vehicle.y, oz: s.position.z - hit.vehicle.z, h: hit.vehicle.heading }; }
            else { s.position.set(player.x + fx * 0.7, heightAt(player.x, player.z, player.y + 0.3) + 0.04, player.z + fz * 0.7); s.rotation.set(-Math.PI / 2, 0, player.facing); }
            this.scene.add(s); this.charges.push({ obj: s, t: W.fuse || 5, W, led, stuck });
            ctx.message?.(dist < 1.35 ? 'הפצצה הודבקה — 5 שניות, תתרחק!' : 'הפצצה הונחה — 5 שניות, תתרחק!');
          } else {
            const camPos = camera.position.clone();
            const r = this._ray(camPos, _d, W.range + 8, ctx.vehicles, ctx.peds, null);
            // muzzle in world space
            const muzzle = new THREE.Vector3();
            if (this.gunInner) { this.gunInner.updateWorldMatrix(true, false); muzzle.set(0, -0.262, this.gunMuzzle || 0.3).applyMatrix4(this.gunInner.matrixWorld); } else muzzle.copy(origin);
            this._tracer(muzzle, r.point, 0xffd9a0);
            if (!W.explosive) { this._eject(player); if (!r.ped) this._impact(r.point, _d, !!r.vehicle); }
            player.recoil = W.kind === 'long' ? 1 : W.kind === 'pistol' ? 0.55 : 0.35;
            if (this.muzzleFlash) { this.muzzleFlash.visible = true; this.muzzleFlash.rotation.z = Math.random() * 3; this.muzzleFlash.scale.setScalar(0.8 + Math.random() * 0.5); this._mfT = 0.05; }
            this.flash.position.copy(muzzle); this.flash.intensity = 18; this._flashT = 0.06;
            ctx.onShot?.(W);
            ctx.onCrime?.('gunfire', player.x, player.z);
            ctx.onShake?.(W.kind === 'long' ? 0.18 : W.kind === 'rifle' ? 0.06 : 0.1);
            ctx.onRecoil?.(W.kind === 'long' ? 0.05 : W.kind === 'pistol' ? 0.025 : 0.012);
            if (W.explosive) this.explode(r.point, W.explosive, W.damage, ctx);
            else if (r.vehicle) {
              r.vehicle.addDamage(W.damage, -_d.x, -_d.z); if (r.vehicle.damage >= 100) r.vehicle.wreck?.();
              const v = r.vehicle;
              if (r.point.y > v.y + v.T.H * 0.55 && !v.isAir) { this._shatter(v, r.point); if (v.driverPed) ctx.hitDriver?.(v); }   // through the window
            }
            if (r.ped) ctx.hitPed?.(r.ped, W.pedDmg || 4, r.zone);
            for (const ped of ctx.peds) if (ped !== r.ped && Math.hypot(ped.x - player.x, ped.z - player.z) < 35) ctx.scare?.(ped, origin, false);
          }
        } else if (input.wasPressed('fire') && !this.reloading && !(this.drawT > 0)) {
          if (inv.ammo <= 0) { this.audio?.mech('dry'); ctx.message?.('נגמרה התחמושת — אפשר לקנות עוד בחנות'); }
          else if (W.mag && inv.mag <= 0) this.startReload(id, inv);
        }
      }
    }
    if (canUse && input.wasPressed('reload') && this.startReload(id, econ.weapons[id])) player.aimT = 0;
    if (this.autoReloadT > 0) { this.autoReloadT -= dt; if (this.autoReloadT <= 0 && canUse) this.startReload(id, econ.weapons[id]); }
    // draw animation: the weapon appears in the hand part-way through the movement
    if (this.drawT > 0) {
      this.drawT -= dt; player.drawK = clamp01(1 - this.drawT / this.drawDur);
      if (this.gun) this.gun.visible = player.drawK > 0.3;
    } else player.drawK = 1;
    if (this.holstering) {
      this.holstering.t -= dt; player.holsterK = Math.max(0, this.holstering.t / 0.32);
      if (this.holstering.t <= 0) { this.holstering.mount.parent?.remove(this.holstering.mount); this.holstering = null; player.holsterK = 0; }
    }
    // reload sequence
    const R = this.reloading;
    if (R) {
      const W = WEAPONS[R.id], inv = econ.weapons[R.id];
      if (!canUse || id !== R.id) { this.reloading = null; player.reloadK = 0; if (this.gunMag) { this.gunMag.visible = true; this.gunMag.position.copy(this.magRest); } if (this.leftFingers) this.leftFingers.visible = true; }
      else {
        R.t += dt; const k = Math.min(1, R.t / R.dur); player.reloadK = k;
        if (this.leftFingers) this.leftFingers.visible = k < 0.12 || k > 0.95;
        if (!R.out && k > 0.3) { R.out = true; if (W.kind !== 'heavy') this._dropMag(); if (this.gunMag) this.gunMag.visible = false; this.audio?.mech('out'); }
        if (!R.in && k > 0.6) { R.in = true; if (this.gunMag) this.gunMag.visible = true; }
        if (R.in && this.gunMag && this.magRest) {   // the new magazine slides up into place
          const u = clamp01((k - 0.6) / 0.12); this.gunMag.position.copy(this.magRest);
          if (W.kind === 'heavy') this.gunMag.position.z += (1 - u) * 0.25; else this.gunMag.position.y -= (1 - u) * 0.09;
          if (u >= 1 && !R.click) { R.click = true; this.audio?.mech('in'); }
        }
        if (!R.rack && k > 0.84 && W.kind !== 'heavy') { R.rack = true; this.kickT = 0.16; this.audio?.mech('rack'); }
        if (R.t >= R.dur) { inv.mag = Math.min(W.mag, inv.ammo); this.reloading = null; player.reloadK = 0; if (this.leftFingers) this.leftFingers.visible = true; }
      }
    }
    // slide / bolt movement (shot or racking during the reload)
    if (this.kickT > 0) this.kickT -= dt;
    const kk = this.kickT > 0 ? 1 : 0;
    if (this.gunSlide && this.slideRest) this.gunSlide.position.z = this.slideRest.z - kk * 0.035;
    if (this.gunBolt && this.boltRest) this.gunBolt.position.z = this.boltRest.z - kk * 0.06;
    // support hand: IK puts the left hand on the fore-end (rifles, launcher) or around the grip (pistol, aimed)
    if (this.gun && this.gunInner && player.state === 'foot' && player.armed) {
      const W = WEAPONS[econ.equipped];
      const two = W && (W.hold === 'rifle' || W.hold === 'heavy'), pistolAim = W?.hold === 'pistol' && (player.firing > 0 || player.aimT > 0);
      const want = (two || pistolAim) && !this.reloading && this.gun.visible ? 1 : 0;
      this.ikW = (this.ikW || 0) + (want - (this.ikW || 0)) * Math.min(1, dt * 12);
      if (this.ikW > 0.01) {
        this.gunInner.updateWorldMatrix(true, false);
        if (two) _v.set(-0.03, -0.335, W.kind === 'heavy' ? 0.25 : W.kind === 'long' ? 0.36 : 0.3); else _v.set(-0.05, -0.355, -0.01);
        _v.applyMatrix4(this.gunInner.matrixWorld);
        player.model.reachLeft(_v, this.ikW * Math.min(1, player.drawK ?? 1));
      }
    } else this.ikW = 0;
    if (player.firing > 0) player.firing -= dt;
    if (player.aimT > 0) player.aimT -= dt;
    if (player.recoil > 0) player.recoil = Math.max(0, player.recoil - dt * 6);
    if (player.throwT > 0) player.throwT -= dt;
    if (canUse && input.isHeld('fire')) player.aimT = Math.max(player.aimT || 0, 0.6);
    if (this._mfT > 0) { this._mfT -= dt; if (this._mfT <= 0 && this.muzzleFlash) this.muzzleFlash.visible = false; }
    // grenade released from the hand
    if (this.pendingThrow) {
      this.pendingThrow.t -= dt;
      if (this.pendingThrow.t <= 0) {
        const { W, dir } = this.pendingThrow; this.pendingThrow = null;
        const hand = new THREE.Vector3(); const rh = player.realBody && this.game?.realPeople?.me?.B?.R?.hand; (rh || player.model.arms[1].hand).getWorldPosition(hand);
        let vel = new THREE.Vector3(dir.x * 15, Math.max(4.5, dir.y * 14 + 5.5), dir.z * 15);
        // aimed throw: a car (or person) near the crosshair within 25 m gets exactly the arc that lands on it
        { const hx = Math.hypot(dir.x, dir.z) || 1, ux = dir.x / hx, uz = dir.z / hx; let best = null, bs = 0.32;
          for (const t of [...ctx.vehicles.filter((v) => !v.isAir || !v.airborne), ...ctx.peds.filter((q) => q.state !== 'dead' && !q.car)]) {
            const dx = t.x - hand.x, dz = t.z - hand.z, d = Math.hypot(dx, dz); if (d < 1.5 || d > 25) continue;
            const off = Math.abs(Math.atan2(dx * uz - dz * ux, dx * ux + dz * uz)); if (off < bs) { bs = off; best = { x: t.x, z: t.z, y: (t.y || 0) + (t.T ? t.T.H * 0.75 : 1.0), d }; } }
          if (best) { const T = 0.45 + best.d * 0.035; vel = new THREE.Vector3((best.x - hand.x) / T, (best.y - hand.y + 9 * T * T) / T, (best.z - hand.z) / T); } }
        if (W.sticky) {
          // sticky two-sided bomb: flies and sticks to the first thing it hits (car, wall or ground), then 5 s
          const s = new THREE.Group();
          s.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.06), new THREE.MeshStandardMaterial({ color: 0xb59a6a, roughness: 0.8 })));
          s.add(new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.03, 0.065), new THREE.MeshStandardMaterial({ color: 0xc0392b })));
          const led = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.03, 0.07), new THREE.MeshBasicMaterial({ color: 0xff2a2a })); led.position.y = 0.05; s.add(led);
          s.position.copy(hand); this.scene.add(s);
          this.charges.push({ obj: s, t: W.fuse || 5, W, led, stuck: null, flying: { v: vel } });
          ctx.message?.('הפצצה נזרקה — 5 שניות!');
        } else {
          const s = new THREE.Mesh(new THREE.SphereGeometry(0.07, 10, 8), new THREE.MeshStandardMaterial({ color: 0x4f5a3c, roughness: 0.6 }));
          s.scale.set(1, 1.25, 1); s.position.copy(hand); this.scene.add(s);
          this.projectiles.push({ obj: s, v: vel, fuse: 2.2, W, spin: 8 });
        }
        if (this.gun) this.gun.visible = false; this._regrow = 0.5;
      }
    }
    if (this._regrow > 0) { this._regrow -= dt; if (this._regrow <= 0 && this.gun) this.gun.visible = true; }
    // projectiles (grenades)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.v.y -= 18 * dt;
      const a0 = pr.obj.position.clone();
      pr.obj.position.addScaledVector(pr.v, dt);
      // walls / roofs / furniture: it bounces off (never through)
      { const o = pr.obj.position; this.statics.query(Math.min(a0.x, o.x) - 0.3, Math.min(a0.z, o.z) - 0.3, Math.max(a0.x, o.x) + 0.3, Math.max(a0.z, o.z) + 0.3, _q);
        let hitT = 1, hc = null;
        for (const s of _q) { if (s.off || s.tag === 'water') continue; const t = segmentVsBox(a0.x, a0.y, a0.z, o.x, o.y, o.z, s, 0.07); if (t < hitT) { hitT = t; hc = s; } }
        if (hc) {
          o.lerpVectors(a0, o, Math.max(0, hitT - 0.02));
          if (a0.y >= (hc.y1 ?? 99) - 0.05 && pr.v.y < 0) { o.y = hc.y1 + 0.08; pr.v.y = Math.abs(pr.v.y) * 0.3; pr.v.x *= 0.6; pr.v.z *= 0.6; }   // landed on top
          else { pr.v.x *= -0.35; pr.v.z *= -0.35; pr.v.y *= 0.6; }                                                                          // hit a wall: back off it
        } }
      for (const v of ctx.vehicles) { const q = pr.obj.position; if (Math.abs(v.x - q.x) > 4 || Math.abs(v.z - q.z) > 5) continue; if (q.y > v.y && q.y < v.y + v.T.H && segmentVsBox(q.x - pr.v.x * dt, q.y, q.z - pr.v.z * dt, q.x, q.y, q.z, v.collider, 0.05) < 1) { pr.v.x *= -0.35; pr.v.z *= -0.35; pr.obj.position.addScaledVector(pr.v, dt * 2); } else if (q.y > v.y + v.T.H - 0.15 && q.y < v.y + v.T.H + 0.2 && verticalOverlap(q.y - 0.3, q.y, v.collider) && segmentVsBox(q.x, q.y + 0.3, q.z, q.x, q.y - 0.3, q.z, v.collider, 0.05) < 1 && pr.v.y < 0) { pr.v.y = Math.abs(pr.v.y) * 0.3; pr.v.x *= 0.6; pr.v.z *= 0.6; } }
      if (pr.spin) { pr.obj.rotation.x += pr.spin * dt; pr.obj.rotation.z += pr.spin * 0.6 * dt; }
      const g = heightAt(pr.obj.position.x, pr.obj.position.z, pr.obj.position.y + 0.3);
      if (pr.obj.position.y < g + 0.09) { pr.obj.position.y = g + 0.09; pr.v.y = Math.abs(pr.v.y) * 0.35; pr.v.x *= 0.6; pr.v.z *= 0.6; }
      pr.fuse -= dt;
      if (pr.fuse <= 0) { this.scene.remove(pr.obj); this.explode(pr.obj.position.clone(), pr.W.explosive, pr.W.damage, ctx); this.projectiles.splice(i, 1); }
    }
    // sticky charges: count down (blinking light, a small timer on screen), then go off
    for (let i = this.charges.length - 1; i >= 0; i--) {
      const c = this.charges[i]; c.t -= dt;
      if (c.flying) {
        const o = c.obj.position, a = o.clone();
        c.flying.v.y -= 18 * dt; o.addScaledVector(c.flying.v, dt); c.obj.rotation.x += 9 * dt; c.obj.rotation.y += 5 * dt;
        let hitT = 1, hitV = null, hitStatic = false;
        for (const v of ctx.vehicles) { if (Math.abs(v.x - o.x) > 8 || Math.abs(v.z - o.z) > 8) continue; const t = segmentVsBox(a.x, a.y, a.z, o.x, o.y, o.z, v.collider, 0.05); if (t < hitT) { hitT = t; hitV = v; } }
        this.statics.query(Math.min(a.x, o.x) - 0.5, Math.min(a.z, o.z) - 0.5, Math.max(a.x, o.x) + 0.5, Math.max(a.z, o.z) + 0.5, _q);
        for (const s of _q) { if (s.off || s.tag === 'water') continue; const t = segmentVsBox(a.x, a.y, a.z, o.x, o.y, o.z, s, 0.02); if (t < hitT) { hitT = t; hitV = null; hitStatic = true; } }
        let hitP = null;
        for (const q of ctx.peds) { if (q.state === 'dead' || q.car || Math.abs(q.x - o.x) > 3 || Math.abs(q.z - o.z) > 3) continue;
          const dx = q.x - o.x, dz = q.z - o.z; if (Math.hypot(dx, dz) < 0.32 && o.y > (q.y || 0) + 0.3 && o.y < (q.y || 0) + 1.8) { hitP = q; hitT = Math.min(hitT, 0.99); hitV = null; hitStatic = false; break; } }
        const gy = heightAt(o.x, o.z, o.y + 0.3);
        if (hitT < 1 || o.y < gy + 0.04) {
          if (hitT < 1) o.lerpVectors(a, o, hitT);
          else o.y = gy + 0.04;
          c.obj.rotation.set(hitT < 1 && !hitV ? 0 : -Math.PI / 2, Math.atan2(c.flying.v.x, c.flying.v.z), 0);
          if (hitV) c.stuck = { v: hitV, ox: o.x - hitV.x, oy: o.y - hitV.y, oz: o.z - hitV.z, h: hitV.heading };
          if (hitP) c.stuckPed = { p: hitP, ox: o.x - hitP.x, oy: o.y - (hitP.y || 0), oz: o.z - hitP.z };
          c.flying = null; this._spark(o.clone(), 0xffffff, 0.05, 0.08);
          ctx.message?.(hitV ? 'הפצצה נדבקה לרכב!' : hitP ? 'הפצצה נדבקה עליו!' : hitStatic ? 'הפצצה נדבקה לקיר!' : 'הפצצה נדבקה לרצפה!');
        }
      }
      if (c.stuckPed) { const q = c.stuckPed.p; c.obj.position.set(q.x + c.stuckPed.ox, (q.y || 0) + c.stuckPed.oy, q.z + c.stuckPed.oz); }
      if (c.stuck) { const v = c.stuck.v, da = v.heading - c.stuck.h, cs = Math.cos(da), sn = Math.sin(da); c.obj.position.set(v.x + c.stuck.ox * cs + c.stuck.oz * sn, v.y + c.stuck.oy, v.z - c.stuck.ox * sn + c.stuck.oz * cs); c.obj.rotation.y += 0; }
      c.led.visible = (c.t % (c.t < 1.5 ? 0.25 : 0.6)) < (c.t < 1.5 ? 0.12 : 0.3);
      if (c.t <= 0) { this.scene.remove(c.obj); this.explode(c.obj.position.clone(), c.W.explosive, c.W.damage, ctx); this.charges.splice(i, 1); }
    }
    this._bombHud();
    for (let i = this.tracers.length - 1; i >= 0; i--) {
      const t = this.tracers[i]; t.t -= dt;
      if (t.streak) {
        const k = 1 - Math.max(0, t.t) / 0.08;                     // 0 -> 1 as the bullet travels
        t.obj.position.lerpVectors(t.a, t.b, Math.min(1, k * 1.15)); t.obj.lookAt(t.b);
        t.obj.material.opacity = Math.max(0, t.t / 0.08);
        if (t.t <= 0) { this.scene.remove(t.obj); this.tracers.splice(i, 1); }
        continue;
      }
      t.obj.material.opacity = Math.max(0, t.t / 0.09);
      if (t.t <= 0) { this.scene.remove(t.obj); t.obj.geometry.dispose(); this.tracers.splice(i, 1); }
    }
    for (let i = this.fx.length - 1; i >= 0; i--) {
      const f = this.fx[i]; f.t -= dt;
      const k = 1 - f.t / f.life;
      if (f.type === 'flame') {
        // a tongue of fire: rises, slows, flickers, turns from white-yellow to deep red and fades
        f.obj.position.addScaledVector(f.vel, dt); f.vel.multiplyScalar(Math.pow(0.15, dt));
        const sz = f.size * (0.55 + k * 0.9) * (0.88 + Math.random() * 0.24);
        f.obj.scale.set(sz * 0.62, sz, 1);
        f.obj.material.opacity = k < 0.12 ? k / 0.12 : Math.max(0, 1 - (k - 0.12) / 0.88);
        f.obj.material.color.setRGB(1, 1 - k * 0.55, 1 - k * 0.95);
      } else if (f.type === 'scorch') f.obj.material.opacity = 0.55 * Math.min(1, f.t / 6);
      else {
        f.obj.scale.setScalar(Math.max(0.01, f.obj.scale.x + f.grow * dt));
        f.obj.material.opacity = (f.type === 'smoke' ? 0.55 : 1) * (1 - k);
      }
      if (f.rise) f.obj.position.y += f.rise * dt;
      if (f.t <= 0) { this.scene.remove(f.obj); this.fx.splice(i, 1); }
    }
    // wrecked vehicles burning: the two nearest fires light up their surroundings (flickering orange glow)
    { const near = this.burning.filter((b) => b.t > 6 && !b.v.removed).sort((a, c) => ctx.camera.position.distanceTo(a.v.object.position) - ctx.camera.position.distanceTo(c.v.object.position));
      this.fireLights.forEach((l, k) => { const b = near[k]; if (!b) { l.intensity = 0; return; } l.position.set(b.v.x, b.v.y + b.v.T.H + 0.6, b.v.z); l.intensity = 9 + Math.sin(performance.now() * 0.023 + k) * 2.5 + Math.random() * 2; }); }
    for (let i = this.burning.length - 1; i >= 0; i--) {
      const b = this.burning[i]; b.t -= dt;
      if (b.t <= 0 || b.v.removed) { this.burning.splice(i, 1); continue; }
      b.acc = (b.acc || 0) + dt;
      if (b.acc > 0.07) {
        b.acc = 0;
        const p = new THREE.Vector3(b.v.x + (Math.random() - 0.5) * b.v.T.W * 0.6, b.v.y + b.v.T.H * 0.7, b.v.z + (Math.random() - 0.5) * b.v.T.L * 0.5);
        if (b.t > 6) { this._flame(p, 1.5 + Math.random() * 1.3, 0.55 + Math.random() * 0.4, (Math.random() - 0.5) * 0.4, 1.5 + Math.random(), (Math.random() - 0.5) * 0.4); if (Math.random() < 0.3) this._spark(p, 0xffb83a, 0.12, 0.25); }
        const sm = new THREE.Mesh(this.sphere, this.smokeMat.clone()); sm.material.color.setHex(0x222222);
        sm.position.copy(p); sm.scale.setScalar(0.5); this.scene.add(sm);
        this.fx.push({ obj: sm, t: 3, life: 3, grow: 1.4, rise: 2.5, type: 'smoke' });
      }
    }
    // brass casings, sparks, bullet holes
    for (let i = this.casings.length - 1; i >= 0; i--) {
      const c = this.casings[i]; c.t -= dt;
      if (c.v) {
        c.v.y -= 15 * dt; c.obj.position.addScaledVector(c.v, dt);
        c.obj.rotation.x += c.spin.x * dt; c.obj.rotation.y += c.spin.y * dt;
        const gy = heightAt(c.obj.position.x, c.obj.position.z, c.obj.position.y + 0.2) + 0.006;
        if (c.obj.position.y < gy) { c.obj.position.y = gy; if (Math.abs(c.v.y) > 1.2) { c.v.y = -c.v.y * 0.35; c.v.x *= 0.5; c.v.z *= 0.5; } else { c.v = null; c.obj.rotation.set(0, Math.random() * 6, Math.PI / 2); } }
      }
      if (c.t <= 0) { this.scene.remove(c.obj); this.casings.splice(i, 1); }
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const sp = this.sparks[i]; sp.t -= dt; sp.v.y -= 9 * dt; sp.obj.position.addScaledVector(sp.v, dt); sp.obj.material.opacity = Math.max(0, sp.t * 3);
      if (sp.t <= 0) { this.scene.remove(sp.obj); this.sparks.splice(i, 1); }
    }
    for (let i = this.holes.length - 1; i >= 0; i--) { const h = this.holes[i]; h.t -= dt; if (h.t < 3) h.obj.material.opacity = Math.max(0, h.t / 3) * 0.85; if (h.t <= 0) { this.scene.remove(h.obj); this.holes.splice(i, 1); } }
    if (this._flashT > 0) { this._flashT -= dt; this.flash.intensity = Math.max(0, this._flashT / 0.25) * 60; }
  }
}
