// Third-person orbit camera (swipe / drag to rotate, pinch / wheel to zoom), chase camera for vehicles,
// first-person driver view, and wall avoidance so the camera never ends up inside a building.
import * as THREE from 'three';
import { segmentVsBox } from '../physics/collision.js';
import { heightAt } from '../world/terrain.js';
import { clamp, damp, dampAngle } from '../core/mathx.js';

const _q = [];
const _qx = new THREE.Quaternion(), _qy = new THREE.Quaternion(), _X = new THREE.Vector3(1, 0, 0), _Y = new THREE.Vector3(0, 1, 0);

export class CameraRig {
  constructor(camera, statics) {
    this.camera = camera; this.statics = statics;
    this.yaw = 0; this.pitch = 0.28; this.dist = 4.6;
    this.curDist = 4.6;
    this.mode = 'chase'; // 'chase' | 'first'
    this.idle = 10;
    this.shake = 0;
    this.sensitivity = 1; this.invertY = false;
    this.target = new THREE.Vector3();
    this.smoothTarget = new THREE.Vector3();
    this.first = true;
  }

  toggleMode() { this.mode = this.mode === 'chase' ? 'first' : 'chase'; }

  update(dt, input, player) {
    const sens = 0.0042 * this.sensitivity * (this.camera.fov / 62);   // slower look when zoomed in
    const dx = input.lookDX, dy = input.lookDY * (this.invertY ? -1 : 1);
    if (dx || dy) this.idle = 0; else this.idle += dt;
    this.yaw -= dx * sens;
    this.pitch = clamp(this.pitch + dy * sens, -0.35, 1.25);
    if (input.zoom) this.dist = clamp(this.dist + input.zoom * 0.5, 2.2, 14);

    const v = player.state === 'driving' || player.state === 'entering' && player.seq?.phase === 'close' ? player.vehicle : null;
    let tx, ty, tz, dist, lam = 14;
    if (v) {
      const L = v.T.L;
      if (!(this.mode === 'first' && (v.isPlane || v.parts.eye)) && Math.abs(this.camera.fov - 62) > 0.05) { this.camera.fov = damp(this.camera.fov, 62, 8, dt); this.camera.updateProjectionMatrix(); }
      dist = clamp(this.dist, 2.2, 14) * 0.6 + L * 0.9 + 2.2;
      if (v.isHeli) dist += 4;
      if (v.isPlane) dist = clamp(this.dist, 2.2, 14) * 0.8 + (v.T.fighter ? 13 : 30);
      tx = v.x; ty = v.y + v.T.H * 0.85 + 0.6; tz = v.z;
      // auto-align behind the vehicle when the player is not looking around
      const moving = Math.abs(v.speed) > 1.5;
      if (this.idle > 1.2 && (moving || v.isAir)) {
        const behind = v.speed < -1 ? v.heading + Math.PI : v.heading;
        this.yaw = dampAngle(this.yaw, behind, 2.8, dt);
        this.pitch = damp(this.pitch, v.isPlane ? 0.16 - v.pitch * 0.8 : v.isHeli ? 0.32 : 0.2, 2, dt);
      }
      lam = 20;
    } else {
      dist = this.dist * (player.realBody ? 0.91 : 1);   // the real body is 1.80 m (the old figure 1.97): same framing
      // indoors: find the ceiling above the player and keep a close, level camera under it
      this.ceiling = null;
      this.statics.query(player.x - 0.5, player.z - 0.5, player.x + 0.5, player.z + 0.5, _q);
      for (const c of _q) {
        if ((c.tag === 'slab' || c.tag === 'roof') && c.y0 > player.y + 1.6 && (this.ceiling === null || c.y0 < this.ceiling)) {
          const dx = player.x - c.x, dz = player.z - c.z;
          if (Math.abs(dx * c.c - dz * c.s) < c.hw && Math.abs(dx * c.s + dz * c.c) < c.hd) this.ceiling = c.y0;
        }
      }
      if (this.ceiling !== null) { dist = Math.min(dist, 3.2); this.pitch = Math.min(this.pitch, 0.42); }
      tx = player.x; ty = player.y + 1.55; tz = player.z;
      // follow the ground, not every hop: while you are in the air the camera rises only part of the way, so a jump
      // reads as a jump instead of the whole view bouncing; a landing dips it a little (more after a big fall)
      if (player.state === 'foot' && !player.swimming && !player.parachute && !player.skydive) {
        if (player.grounded) this.groundY = player.y; else this.groundY ??= player.y;
        const up = player.y - this.groundY;
        if (!player.grounded && up > 0 && up < 6) ty = this.groundY + 1.55 + up * 0.45;
        if (player.landed && player.landed.t !== this._landT) { this._landT = player.landed.t; this.dip = Math.max(this.dip || 0, 0.12 + player.landed.k * 0.35); }
        // a little look-ahead where you are heading, and a slightly wider, further lens when you sprint
        const sp = Math.hypot(player.vx || 0, player.vz || 0);
        tx += (player.vx || 0) * 0.12; tz += (player.vz || 0) * 0.12;
        this.runK = damp(this.runK || 0, sp > 4.5 ? Math.min(1, (sp - 4.5) / 2) : 0, 3, dt);
        dist += this.runK * 0.6;
      } else this.groundY = null;
      if (this.dip > 0) { ty -= this.dip; this.dip = damp(this.dip, 0, 7, dt); if (this.dip < 0.005) this.dip = 0; }
      if (player.state === 'sitting') ty -= 0.45;
      if (player.state === 'riding') { ty -= 0.45; dist = Math.max(dist, 7); lam = 30; this.ceiling = null; }
      // aiming a weapon: over-the-right-shoulder camera, the body turns with the crosshair
      this.aimK = damp(this.aimK || 0, player.armed && player.aimT > 0 && player.state === 'foot' ? 1 : 0, 8, dt);
      this.scopeK = damp(this.scopeK || 0, this.aimMode === 'scope' ? 1 : 0, 10, dt);
      const fovWant = this.aimMode === 'scope' ? 14 : this.aimMode === 'aim' ? 44 : 62 + 8 * (this.skyK || 0) + 5 * (this.runK || 0);   // wider while skydiving / sprinting
      if (Math.abs(this.camera.fov - fovWant) > 0.05) { this.camera.fov = damp(this.camera.fov, fovWant, 10, dt); this.camera.updateProjectionMatrix(); }
      if (this.aimK > 0.01) {
        const k = this.aimK, rx = -Math.cos(this.yaw), rz = Math.sin(this.yaw);
        const zoomed = this.aimMode === 'aim';
        tx += rx * (zoomed ? 0.85 : 0.55) * k; tz += rz * (zoomed ? 0.85 : 0.55) * k; ty += 0.15 * k;
        dist = dist + (Math.min(dist, zoomed ? 3.6 : 2.6) - dist) * k;
        if (player.aimT > 0) { player.facing = dampAngle(player.facing, this.yaw, 18, dt); player.aimPitch = clamp(-(this.pitch - 0.15) * 0.9, -0.8, 0.9); }
        lam = 24;
      }
      // gentle auto-follow while walking
      if (this.idle > 2 && player.speed > 1) this.yaw = dampAngle(this.yaw, player.facing, 0.8, dt);
      // free fall: above and behind you looking down at the ground far below, a wider lens, the wind shaking it
      this.skyK = damp(this.skyK || 0, player.skydive ? 1 : player.parachute ? 0.45 : 0, 3, dt);
      if (this.skyK > 0.01) {
        const k = this.skyK;
        dist += ((player.skydive ? 4.6 : 9.5) - dist) * k; ty += (player.skydive ? -0.9 : 2.2) * k; lam = 30; this.ceiling = null;   // under the canopy: frame you and the wing
        if (this.idle > 0.6) { this.yaw = dampAngle(this.yaw, player.facing, 2.2, dt); this.pitch = damp(this.pitch, player.skydive ? 0.62 : 0.22, 2, dt); }
        if (player.skydive) this.shake = Math.max(this.shake, Math.min(0.22, Math.abs(player.vy) / 260));
      }
    }
    this.target.set(tx, ty, tz);
    if (this.first) { this.smoothTarget.copy(this.target); this.first = false; }
    this.smoothTarget.x = damp(this.smoothTarget.x, tx, lam, dt);
    this.smoothTarget.y = damp(this.smoothTarget.y, ty, lam * 0.6, dt);
    this.smoothTarget.z = damp(this.smoothTarget.z, tz, lam, dt);
    const T = this.smoothTarget;

    const cam = this.camera;
    if (v && this.mode === 'first' && v.isPlane && this.flight) {
      // cockpit view: the camera sits at the pilot's eyes and banks / pitches with the plane; drag to look around
      v.object.updateMatrixWorld();
      this.flight.eye(v, cam.position);
      if (this.idle > 1.2) { this.lookYaw = damp(this.lookYaw || 0, 0, 3, dt); this.lookPitch = damp(this.lookPitch || 0, 0, 3, dt); }
      else { this.lookYaw = clamp((this.lookYaw || 0) - dx * sens, -2.2, 2.2); this.lookPitch = clamp((this.lookPitch || 0) - dy * sens, -0.7, 0.6); }
      (v.parts.body || v.object).getWorldQuaternion(cam.quaternion);
      cam.quaternion.multiply(_qy.setFromAxisAngle(_Y, Math.PI + this.lookYaw)).multiply(_qx.setFromAxisAngle(_X, this.lookPitch - 0.06));
      if (Math.abs(cam.fov - 70) > 0.05) { cam.fov = damp(cam.fov, 70, 8, dt); cam.updateProjectionMatrix(); }
      if (this.shake > 0) { this.shake = Math.max(0, this.shake - dt * 2.5); cam.position.x += (Math.random() - 0.5) * this.shake * 0.1; cam.position.y += (Math.random() - 0.5) * this.shake * 0.1; }
      player.object.visible = false;
      return;
    }
    player.hideHead = false;
    if (v && this.mode === 'first') {
      v.object.updateMatrixWorld();
      const fx = Math.sin(v.heading), fz = Math.cos(v.heading);
      if (player.realBody && player.realHead && v.parts.eye && !v.isTwoWheel) { player.realHead.getWorldPosition(cam.position); cam.position.x += fx * 0.12; cam.position.z += fz * 0.12; cam.position.y += 0.06; player.hideHead = true; }
      else if (v.parts.eye) v.eyeWorld(cam.position);
      else { const seat = v.seatWorld(new THREE.Vector3()), head = v.isTwoWheel ? 1.55 : 1.18; cam.position.set(seat.x + fx * 0.1, seat.y + head, seat.z + fz * 0.1); }
      if (Math.abs(this.camera.fov - 72) > 0.05) { this.camera.fov = damp(this.camera.fov, 72, 8, dt); this.camera.updateProjectionMatrix(); }   // a wider view from the driver's seat
      const lookYaw = this.idle > 1.2 ? v.heading : this.yaw;
      if (this.idle > 1.2) this.yaw = dampAngle(this.yaw, v.heading, 4, dt);
      cam.lookAt(cam.position.x + Math.sin(lookYaw) * 10, cam.position.y - (v.parts.eye ? 0.9 : 0.6) + (0.2 - this.pitch) * 4, cam.position.z + Math.cos(lookYaw) * 10);
      player.object.visible = false;
      return;
    }
    player.object.visible = !(v && (v.isPlane || v.T.enclosed));   // the pilot sits inside the closed cockpit; a real-person model may stand in for the figure

    const cp = Math.cos(this.pitch);
    const dirX = -Math.sin(this.yaw) * cp, dirY = Math.sin(this.pitch), dirZ = -Math.cos(this.yaw) * cp;
    // collision: shorten the boom if something blocks the view
    const ex = T.x + dirX * dist, ey = T.y + dirY * dist, ez = T.z + dirZ * dist;
    let t = 1;
    this.statics.query(Math.min(T.x, ex) - 1, Math.min(T.z, ez) - 1, Math.max(T.x, ex) + 1, Math.max(T.z, ez) + 1, _q);
    for (const c of _q) {
      if (c.tag === 'water' || c.tag === 'furniture' || c.off) continue;
      if (c.type === 'circle' && c.r < 0.5) continue; // ignore thin poles
      const h = segmentVsBox(T.x, T.y, T.z, ex, ey, ez, c, 0.25);
      if (h < t) t = h;
    }
    const want = Math.max(1.0, dist * t - 0.2);
    this.curDist = want < this.curDist ? want : damp(this.curDist, want, 4, dt);
    let px = T.x + dirX * this.curDist, py = T.y + dirY * this.curDist, pz = T.z + dirZ * this.curDist;
    py = Math.max(py, heightAt(px, pz, py) + 0.3);
    if (!v && this.ceiling !== null) py = Math.min(py, this.ceiling - 0.25);
    if (this.shake > 0) {
      // a smooth tremor (layered waves), not random jitter every frame
      this.shake = Math.max(0, this.shake - dt * 2.5);
      const s = this.shake * 0.22, t = performance.now() / 1000;
      px += (Math.sin(t * 31) * 0.6 + Math.sin(t * 57 + 1.3) * 0.4) * s; py += (Math.sin(t * 27 + 2.1) * 0.6 + Math.sin(t * 61) * 0.4) * s; pz += (Math.sin(t * 35 + 0.7) * 0.6 + Math.sin(t * 49 + 2.9) * 0.4) * s;
    }
    if (!v && this.scopeK > 0.5 && player.state === 'foot') {
      const cp2 = Math.cos(this.pitch);
      const ex2 = player.x + Math.sin(this.yaw) * 0.3, ey2 = player.y + 1.62, ez2 = player.z + Math.cos(this.yaw) * 0.3;
      cam.position.set(ex2, ey2, ez2);
      cam.lookAt(ex2 + Math.sin(this.yaw) * cp2 * 10, ey2 - Math.sin(this.pitch - 0.15) * 10, ez2 + Math.cos(this.yaw) * cp2 * 10);
      player.object.visible = false;
      return;
    }
    cam.position.set(px, py, pz);
    cam.lookAt(T.x, T.y, T.z);
  }
}
