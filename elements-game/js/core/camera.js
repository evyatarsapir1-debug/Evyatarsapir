// Professional third-person camera: orbit with mouse/touch, smooth follow with lag, zoom, over-the-shoulder framing
// while aiming spells, collision with terrain and buildings (never clips into walls), FOV kick when sprinting / dashing,
// impact shake, a first-person mode, cinematic shots for dialogue and an orbit mode for the character creator.
import * as THREE from 'three';
import { clamp, damp, dampAngle, lerp } from './util.js';

export class CameraRig {
  constructor(game) {
    this.game = game; this.cam = game.camera;
    this.yaw = Math.PI; this.pitch = 0.18; this.dist = 3.4; this.distWant = 3.4; this.mode = 'follow';
    this.focus = new THREE.Vector3(); this.pos = new THREE.Vector3(); this.look = new THREE.Vector3();
    this.shake = 0; this.fov = 62; this.aimK = 0; this.cine = null; this.orbit = null;
    this.sens = 1; this.invertY = false;
  }
  setFP(on) { this.mode = on ? 'fp' : 'follow'; }
  // a cinematic shot: camera at `pos`, looking at `look` (both Vector3), blended in
  setCine(pos, look) { this.cine = { pos: pos.clone(), look: look.clone() }; this.mode = 'cine'; }
  endCine() { this.mode = this.prevMode && this.prevMode !== 'cine' ? this.prevMode : 'follow'; this.cine = null; }
  setOrbit(center, radius, height) { this.orbit = { center: center.clone(), r: radius, h: height, a: 0, auto: true }; this.mode = 'orbit'; }
  update(dt, player, input) {
    const g = this.game, C = g.collision;
    // look input
    if (input && this.mode !== 'cine') {
      const s = 0.0024 * this.sens;
      this.yaw -= (input.mouse.dx + input.touch.lookDX * 2.2) * s;
      this.pitch += (input.mouse.dy + input.touch.lookDY * 2.2) * s * (this.invertY ? -1 : 1);
      this.pitch = clamp(this.pitch, -0.95, 1.2);
      if (input.mouse.wheel) this.distWant = clamp(this.distWant + input.mouse.wheel * 0.5, 1.4, 9);
    }
    if (this.mode === 'orbit' && this.orbit) {
      const O = this.orbit; if (O.sway) { O.t = (O.t || 0) + dt; O.a = O.home + Math.sin(O.t * 0.09) * O.sway; } else if (input && (input.mouse.dx || input.touch.lookDX)) O.auto = false;
      if (O.sway) { /* a slow, composed drift */ } else if (O.auto) O.a += dt * 0.15; else O.a = -this.yaw;
      const p = _v.set(O.center.x + Math.sin(O.a) * O.r, O.center.y + O.h, O.center.z + Math.cos(O.a) * O.r);
      this.pos.lerp(p, 1 - Math.exp(-dt * 6)); this.look.lerp(O.look || O.center, 1 - Math.exp(-dt * 6));
      this.cam.position.copy(this.pos); this.cam.lookAt(this.look); this._fov(dt, 40); return;
    }
    if (this.mode === 'cine' && this.cine) {
      // a scripted shot (the cinema director) is exact: cuts and dolly moves, its own lens
      if (this.cine.hard) { this.pos.copy(this.cine.pos); this.look.copy(this.cine.look); if (this.cine.cut) { this.cine.cut = false; this.fov = this.cine.fov || 42; } }
      else { this.pos.lerp(this.cine.pos, 1 - Math.exp(-dt * 3)); this.look.lerp(this.cine.look, 1 - Math.exp(-dt * 4)); }
      this.cam.position.copy(this.pos); this.cam.lookAt(this.look); this._fov(dt, this.cine.fov || 42); this._shake(dt); return;
    }
    // something huge the player steers (the water giant): the camera rides far behind and above it, turned by the usual look
    // input, always looking at its chest (no pulling in at walls: it stands taller than the houses)
    if (this.big && this.mode === 'follow') {
      const B = this.big; this.focus.lerp(B.focus, 1 - Math.exp(-dt * 5)); this.pitch = clamp(this.pitch, 0.08, 0.85);
      const cp = Math.cos(this.pitch), dir = _d.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);
      this.cam.position.copy(this.focus).addScaledVector(dir, B.dist || 34);
      const gy = g.terrain.heightAt(this.cam.position.x, this.cam.position.z) + 2; if (this.cam.position.y < gy) this.cam.position.y = gy;
      this.look.copy(this.focus); this.cam.lookAt(this.look); this.pos.copy(this.cam.position); this._fov(dt, 60); this._shake(dt); return;
    }
    if (!player) return;
    const ch = player.char;
    if (this.mode === 'fp') {
      const hp = ch ? ch.headPos : player.pos.clone().setY(player.pos.y + 1.65);
      this.cam.position.copy(hp).add(_v.set(-Math.sin(this.yaw) * 0.14, 0.06, -Math.cos(this.yaw) * 0.14));
      this.cam.rotation.order = 'YXZ'; this.cam.rotation.set(-this.pitch, this.yaw, 0);
      this._fov(dt, 72 + player.speedFov); this._shake(dt); this.pos.copy(this.cam.position); this.look.copy(this.cam.position).add(this.dir()); return;
    }
    // follow: focus a bit above the shoulders, lagging slightly behind fast motion
    const aim = player.aiming ? 1 : 0; this.aimK = damp(this.aimK, aim, 10, dt);
    const swim = player.state === 'swim' ? 0.6 : 0;
    this.rideK = damp(this.rideK || 0, player.mount ? 1 : 0, 3, dt);   // riding the bison: further back and higher, so it never hides the way ahead
    const fh = player.pos.y + (player.char?.height || 1.8) * 0.88 - swim - this.rideK * 1.28;   // riding: aimed at the saddle (it used to aim 1.5 m over the rider's head, which put the bison at the bottom of a phone screen, under the buttons)
    this.focus.x = damp(this.focus.x, player.pos.x, 18, dt); this.focus.z = damp(this.focus.z, player.pos.z, 18, dt); this.focus.y = damp(this.focus.y, fh, 9, dt);
    if (this.focus.distanceTo(player.pos) > 8) this.focus.set(player.pos.x, fh, player.pos.z);
    this.dist = damp(this.dist, lerp(this.distWant, 2.3, this.aimK) * (1 - 0.2 * (this.push || 0)) + this.rideK * 8, 8, dt);
    // a great power: the camera draws back and looks up a little, so the whole of it is in the picture, then comes home by itself
    this.wideT = Math.max(0, (this.wideT || 0) - dt); this.wide = damp(this.wide || 0, this.wideT > 0 && !player.mount ? 1 : 0, this.wideT > 0 ? 5 : 2.2, dt); const far = this.dist;   // (no drawing back by itself in a fight any more: the distance is only what the player sets)
    const cp = Math.cos(this.pitch), dir = _d.set(Math.sin(this.yaw) * cp, Math.sin(this.pitch), Math.cos(this.yaw) * cp);   // from focus towards camera
    const right = _r.set(-Math.cos(this.yaw), 0, Math.sin(this.yaw));
    const shoulder = lerp(0.35, 0.65, this.aimK);
    const pivot = _p.copy(this.focus).addScaledVector(right, -shoulder);
    // collision: pull the camera in when something is between
    const free = C.rayBlock(pivot, dir, far + 0.3);
    const d = Math.min(far, free - 0.2);
    this.cam.position.copy(pivot).addScaledVector(dir, Math.max(0.4, d));
    if (this.rideK > 0.01) this.cam.position.y += this.rideK * 1.2 * Math.min(1, d / far);   // riding: a little above the line, looking down past the rider, so the bison's back never hides him
    const gy = g.terrain.heightAt(this.cam.position.x, this.cam.position.z) + 0.35; if (this.cam.position.y < gy) this.cam.position.y = gy;
    const wy = g.terrain.waterAt(this.cam.position.x, this.cam.position.z); if (wy !== null && Math.abs(this.cam.position.y - wy) < 0.25) this.cam.position.y = wy + 0.25;
    this.look.copy(pivot).addScaledVector(dir, -10); this.look.y += this.wide * 1.9;
    this.cam.lookAt(this.look);
    this.pos.copy(this.cam.position);
    this._fov(dt, 62 + player.speedFov - this.aimK * 8 - (this.push || 0) * 9 + (this.wide || 0) * 13);
    this._shake(dt);
  }
  dir(out = new THREE.Vector3()) { return this.cam.getWorldDirection(out); }
  _fov(dt, want) { this.fov = damp(this.fov, want, 5, dt); if (Math.abs(this.cam.fov - this.fov) > 0.01) { this.cam.fov = this.fov; this.cam.updateProjectionMatrix(); } }
  _shake(dt) {
    if (this.shake <= 0.001) return;
    const s = this.shake * 0.12, t = performance.now() * 0.05;
    this.cam.position.x += Math.sin(t * 1.3) * s; this.cam.position.y += Math.sin(t * 1.7 + 1) * s; this.cam.position.z += Math.sin(t * 1.1 + 2) * s;
    this.shake = Math.max(0, this.shake - dt * 2.2);
  }
}
const _v = new THREE.Vector3(), _d = new THREE.Vector3(), _r = new THREE.Vector3(), _p = new THREE.Vector3();
