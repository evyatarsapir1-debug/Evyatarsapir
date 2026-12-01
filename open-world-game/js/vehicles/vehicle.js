// Drivable vehicle: arcade physics with grip/drift, curb climbing, collision response and light visual damage.
import * as THREE from 'three';
import { VEHICLE_TYPES } from './vehicleTypes.js';
import { buildVehicleModel, ownGeometry } from './vehicleModels.js';
import { makeBox, updateBox, obbVs, verticalOverlap } from '../physics/collision.js';
import { heightAt, WATER_Y } from '../world/terrain.js';
import { clamp, damp } from '../core/mathx.js';

let nextId = 1;
const _q = [];
const tmpColor = new THREE.Color();
const DAMAGE_TINT = new THREE.Color(0x5a4a3a);

export class Vehicle {
  constructor(typeKey, color, x, z, heading, y = null) {
    this.id = nextId++;
    this.typeKey = typeKey;
    this.T = VEHICLE_TYPES[typeKey];
    this.color = color ?? this.T.colors[0];
    this.parts = buildVehicleModel(this.T, this.color);
    this.object = this.parts.root;
    this.object.userData.vehicle = this;
    this.x = x; this.z = z; this.y = y ?? heightAt(x, z); this.heading = heading;
    this.vx = 0; this.vz = 0; this.vy = 0;
    this.speed = 0;         // forward speed (m/s)
    this.steer = 0;
    this.wheelSpin = 0;
    this.doorAngle = 0; this.doorTarget = 0;
    this.damage = 0;
    this.driver = null;     // 'player' | 'ai' | null
    this.rotorSpeed = 0;
    this.pitch = 0; this.roll = 0;
    this.horn = false;
    this.lastImpact = 0;
    this.isHeli = this.T.kind === 'heli';
    this.isPlane = this.T.kind === 'plane';
    this.isAir = this.isHeli || this.isPlane;
    this.isBoat = this.T.kind === 'boat';
    this.isTwoWheel = this.T.kind === 'moto' || this.T.kind === 'bike';
    this.collider = makeBox(x, z, this.T.W / 2, this.T.L / 2, heading, this.y, this.y + this.T.H, 'vehicle');
    this.collider.owner = this;
    this.sync();
  }

  get forwardX() { return Math.sin(this.heading); }
  get forwardZ() { return Math.cos(this.heading); }

  // World position of the point next to the driver door where the player stands to get in
  doorPoint() {
    const side = this.isTwoWheel ? 0.9 : this.T.W / 2 + 0.75;
    const lz = this.isTwoWheel ? 0 : this.parts.doorZ ?? this.parts.seat.z;
    const c = Math.cos(this.heading), s = Math.sin(this.heading);
    // local +x maps to world (cos h, -sin h); local +z to (sin h, cos h)
    return { x: this.x + side * c + lz * s, z: this.z - side * s + lz * c };
  }
  // the driver's eyes in the world (first-person view); falls back to above the seat
  eyeWorld(out) {
    const e = this.parts.eye;
    if (!e) { this.seatWorld(out); out.y += this.isTwoWheel ? 1.55 : 1.18; return out; }
    this.object.updateMatrixWorld();
    return out.set(e.x, e.y, e.z).applyMatrix4((this.parts.body || this.object).matrixWorld);
  }
  // where the driver's hips go (real seat height); falls back to the seat point
  hipWorld(out) {
    if (this.autoRide && this.parts.hip) { this.object.updateMatrixWorld(); return out.set(-this.parts.hip.x, this.parts.hip.y, this.parts.hip.z).applyMatrix4((this.parts.body || this.object).matrixWorld); }   // riding as the passenger
    if (!this.parts.hip) return this.seatWorld(out);
    this.object.updateMatrixWorld();
    return out.copy(this.parts.hip).applyMatrix4((this.parts.body || this.object).matrixWorld);
  }
  seatWorld(out) {
    const p = this.parts.seat;
    this.object.updateMatrixWorld();
    return out.set(p.x, p.y, p.z).applyMatrix4((this.parts.body || this.object).matrixWorld);
  }

  // controls: { throttle -1..1, steer -1..1 (positive = right), handbrake bool, lift -1..1 }
  update(dt, ctl, statics, others) {
    const T = this.T;
    if (this.isHeli) return this._updateHeli(dt, ctl, statics, others);
    if (this.isPlane) return this._updatePlane(dt, ctl, statics, others);
    if (this.isBoat) return this._updateBoat(dt, ctl, statics, others);
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = -fz, rz = fx; // right vector of the vehicle (facing +z, right is -x)
    let vf = this.vx * fx + this.vz * fz;
    let vs = this.vx * rx + this.vz * rz;
    const thr = this.inWater || this.wrecked || this.engineOff || this.fuel === 0 || this.display ? 0 : ctl.throttle || 0;
    const steerIn = ctl.steer || 0;
    const sf = 1 / (1 + Math.abs(vf) * (this.isTwoWheel ? 0.03 : 0.05));
    this.steer = damp(this.steer, steerIn * T.steerMax * sf, 8, dt);
    const dmgK = 1 - Math.min(this.damage, 100) / 400;
    if (thr > 0) {
      if (vf < -0.5) vf += T.brake * thr * dt;
      else vf += T.accel * dmgK * thr * Math.max(0.05, 1 - Math.max(0, vf) / T.maxSpeed) * dt;
    } else if (thr < 0) {
      if (vf > 0.5) vf += T.brake * thr * dt;
      else if (vf > -T.maxSpeed * 0.3) vf += T.accel * 0.6 * thr * dt;
    } else {
      const coast = 1.2 * dt;
      vf = Math.abs(vf) < coast ? 0 : vf - Math.sign(vf) * coast;
    }
    vf -= vf * Math.abs(vf) * 0.0009 * dt * 10;
    let grip = T.grip;
    if (ctl.handbrake) {
      const hb = 9 * dt;
      vf = Math.abs(vf) < hb ? 0 : vf - Math.sign(vf) * hb;
      grip *= 0.25;
    }
    vs *= Math.exp(-grip * dt);
    // yaw from bicycle model (positive steer turns right -> heading decreases)
    const yaw = -(vf / T.wheelbase) * Math.tan(this.steer);
    this.heading += yaw * dt;
    if (this.yawRate) { this.heading += this.yawRate * dt; this.yawRate *= Math.exp(-2.2 * dt); if (Math.abs(this.yawRate) < 0.02) this.yawRate = 0; }
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    this.vx = nfx * vf + (-nfz) * vs;
    this.vz = nfz * vf + nfx * vs;
    this.speed = vf;
    this.x += this.vx * dt; this.z += this.vz * dt;

    // ground following: average height under front & rear axle
    const hb = T.wheelbase / 2;
    const yr = this.y + 0.25;
    const gF = heightAt(this.x + nfx * hb, this.z + nfz * hb, yr), gR = heightAt(this.x - nfx * hb, this.z - nfz * hb, yr);
    let gy = Math.max(gF, gR, heightAt(this.x, this.z, yr));
    // deep water: the vehicle floats low and the engine floods
    this.inWater = gy < WATER_Y - 0.5;
    if (this.inWater) {
      gy = WATER_Y - 0.8;
      this.vx *= Math.exp(-2.5 * dt); this.vz *= Math.exp(-2.5 * dt);
    }
    if (gy < this.y - 0.05) { this.vy -= 18 * dt; this.y = Math.max(gy, this.y + this.vy * dt); }
    else { this.vy = 0; this.y = damp(this.y, gy, 18, dt); }
    this.pitch = damp(this.pitch, Math.atan2(gR - gF, T.wheelbase), 10, dt);
    if (this.isTwoWheel && this.driver === 'player') this.fallen = false;
    this.roll = damp(this.roll, this.fallen ? 1.35 : this.isTwoWheel ? clamp(-yaw * Math.abs(vf) * 0.06, -0.6, 0.6) : clamp(yaw * vf * 0.006, -0.06, 0.06), this.fallen ? 9 : 6, dt);

    this._collide(statics, others);
    this.wheelSpin += (vf / (this.parts.wheelR || 0.35)) * dt;
    this.sync(dt);
  }

  _updateHeli(dt, ctl, statics, others) {
    const T = this.T;
    const engine = this.driver ? 1 : 0;
    this.rotorSpeed = damp(this.rotorSpeed, engine, 0.8, dt);
    const ground = Math.max(heightAt(this.x, this.z, this.y + 0.3), this.roofY || -100);
    const powered = this.rotorSpeed > 0.85;
    const lift = ctl.lift || 0;
    let targetVy = powered ? lift * 7 : -4;
    if (!powered && this.y <= ground + 0.05) targetVy = 0;
    this.vy = damp(this.vy, targetVy, 2.5, dt);
    this.y += this.vy * dt;
    const airborne = this.y > ground + 0.3;
    if (this.y < ground) { this.y = ground; this.vy = Math.max(0, this.vy); }
    if (this.y > 1100) { this.y = 1100; this.vy = Math.min(0, this.vy); }   // high enough to jump out above the clouds
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const rx = -fz, rz = fx;
    let vf = this.vx * fx + this.vz * fz, vs = this.vx * rx + this.vz * rz;
    if (airborne) {
      vf += (ctl.throttle || 0) * T.accel * dt;
      vf = clamp(vf, -T.maxSpeed * 0.4, T.maxSpeed);
      this.heading += -(ctl.steer || 0) * 1.3 * dt;
    } else { vf *= Math.exp(-6 * dt); }
    vf *= Math.exp(-0.35 * dt);
    vs *= Math.exp(-T.grip * dt);
    this.vx = fx * vf + rx * vs; this.vz = fz * vf + rz * vs;
    this.speed = vf;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.pitch = damp(this.pitch, -(ctl.throttle || 0) * 0.18 * (airborne ? 1 : 0), 3, dt);
    this.roll = damp(this.roll, (ctl.steer || 0) * 0.15 * (airborne ? 1 : 0), 3, dt);
    this._collide(statics, others);
    if (this.parts.rotor) this.parts.rotor.rotation.y += this.rotorSpeed * 28 * dt;
    if (this.parts.tailRotor) this.parts.tailRotor.rotation.x += this.rotorSpeed * 40 * dt;
    this.sync(dt);
  }

  // Arcade flight model for the passenger jet. Ground: taxi with nose-wheel steering, brakes and a slow pushback.
  // Air: throttle sets thrust, `lift` pitches the nose, steering banks into a turn; too slow = it sinks.
  _updatePlane(dt, ctl, statics, others) {
    const T = this.T, ROTATE = 58, STALL = 46;
    const ground = Math.max(heightAt(this.x, this.z, this.y + 0.5), WATER_Y - 0.2);
    const onGround = this.y <= ground + 0.05;
    const thr = this.driver && !this.ditched ? (ctl.throttle || 0) : 0;
    const lift = this.driver && !this.ditched ? (ctl.lift || 0) : 0;
    // flown by you: a lower top speed and softer responses so it stays easy to control
    const overWater = heightAt(this.x, this.z, this.y + 0.5) < WATER_Y - 0.5;   // out at sea: no landing behaviour, keep flying
    const mine = this.driver === 'player', VMAX = mine ? (T.fighter ? 90 : 70) : T.maxSpeed;
    let v = this.speed;
    // throttle lever (0..100%): gas moves it up, brake moves it down; the engines spool towards it
    this.throttleSet = clamp((this.throttleSet || 0) + thr * (thr < 0 ? 0.9 : 0.5) * dt, 0, 1);
    // the speed only goes up while you press "+ speed": let go and the engine drops to idle. Up high the plane then
    // holds the speed it has; below 25 m (landing) it slows down gradually by itself. The autopilot is not affected.
    if (this.driver === 'player' && !this.autoPilot) {
      if (thr > 0) { this._gas = true; if (!onGround) { this.throttleSet = 1; this.thrust = 1; } }
      else if (this._gas) { this._gas = false; this.throttleSet = Math.min(this.throttleSet, 0.25); }
      const agl = this.y - ground;
      if (onGround || thr !== 0 || (agl < 25 && !overWater)) this.holdSpeed = null;
      else if (this.holdSpeed == null) this.holdSpeed = this.speed;
    } else this.holdSpeed = null;
    this.airbrake = thr < 0 || !!this.forceAirbrake;
    if (!this.driver) this.throttleSet = 0;
    this.thrust = damp(this.thrust || 0, this.throttleSet, 0.9, dt);
    if (!(onGround && this.throttleSet < 0.3)) v += T.accel * this.thrust * dt;   // on the ground, a low throttle is idle
    v -= v * Math.abs(v) * (T.accel / (VMAX * VMAX)) * dt;
    if (onGround) {
      // wheel brakes once the throttle is at idle and you keep pulling back
      if (thr < 0 && this.throttleSet === 0) v = v > 0.3 ? Math.max(0, v - T.brake * 2.2 * -thr * dt) : Math.max(-4, v - 1.5 * dt);   // stopped + brake held = slow reverse (taxi back)
      else if (this.throttleSet < 0.3 && !this.autoTaxi) v -= Math.sign(v) * Math.min(Math.abs(v), (Math.abs(v) > 6 ? 7 : 2) * dt);   // wheel brakes + air brakes after touchdown   // rolls to a stop after landing
      if (ctl.handbrake) v -= Math.sign(v) * Math.min(Math.abs(v), 14 * dt);
      // nose-wheel steering, less effective at speed
      const steer = (ctl.steer || 0) * T.steerMax / (1 + Math.abs(v) * 0.06);
      this.steer = damp(this.steer, steer, 6, dt);
      this.heading += -(v / T.wheelbase) * Math.tan(this.steer) * dt;
      this.roll = damp(this.roll, 0, 4, dt);
      // rotation: pull up once fast enough
      const wantPitch = v > ROTATE * 0.92 && lift > 0 ? 0.16 : 0;
      this.pitch = damp(this.pitch, -wantPitch, wantPitch ? 1.2 : 4, dt);
      this.vy = v > ROTATE && -this.pitch > 0.1 ? 2 : 0;
    } else {
      // pitch with the climb/descend controls, otherwise ease back towards gentle level flight
      const p0 = -this.pitch;
      const ag = T.agility || 1;
      let pt = clamp(p0 + lift * (mine ? 0.34 : 0.5) * ag * dt, -0.3 - (ag - 1) * 0.2, 0.27 + (ag - 1) * 0.25);
      if (!lift) pt = damp(pt, clamp(pt, -0.05, 0.08), 0.6, dt);
      this.pitch = -pt;
      // bank and turn
      // stick right: the right wing dips (positive roll) and the plane turns right (heading decreases)
      this.roll = damp(this.roll, (ctl.steer || 0) * (mine ? 0.5 + (ag - 1) * 0.25 : 0.62 + (ag - 1) * 0.35), (mine ? 1.5 : 2.2) * ag, dt);
      this.heading -= Math.tan(this.roll) * (mine ? 15 : 19) * ag / Math.max(25, v) * dt;
      this.steer = 0;
      // gravity along the flight path, lift vs. stall
      v -= Math.sin(pt) * 9.8 * 0.55 * dt;
      if (this.airbrake) v -= (T.fighter ? 14 : 8) * dt;   // brake in the air = air brakes: the speed drops quickly
      const L = clamp((v - STALL) / 14, 0, 1);
      let targetVy = v * Math.sin(pt) * L - (1 - L) * 14;
      // landing assist (ground effect): close to the ground with flying speed, the sink rate is gently limited
      const agl = this.y - ground;
      if (agl < 25 && L > 0.6) targetVy = Math.max(targetVy, -1.6 - agl * 0.3);
      // landing approach: engine low and the stick not pulled back -> settle gently onto the ground
      if (agl < 30 && this.throttleSet < 0.4 && lift <= 0 && !overWater) targetVy = Math.min(targetVy, -1.0 - agl * 0.06);
      // easy landing: close to the ground the wings level out and the nose flares a little by itself
      if (agl < 18 && this.vy < 0.5) {
        this.roll = damp(this.roll, 0, 3, dt);
        if (!lift) this.pitch = damp(this.pitch, -0.05, 1.5, dt);
      }
      this.vy = damp(this.vy, targetVy, L > 0.5 ? 3 : 1.2, dt);
      if (L < 0.5) this.pitch = damp(this.pitch, 0.12, 0.8, dt); // nose drops in a stall
    }
    if (this.holdSpeed != null && !onGround) { v = this.holdSpeed; this.thrust = damp(this.thrust || 0, 0.55, 1, dt); }
    v = clamp(v, onGround ? (thr < 0 ? -4 : Math.min(0, v)) : 18, mine ? VMAX : T.maxSpeed * 1.08);   // reverse only while braking on the ground; in the air it keeps a gliding speed
    this.speed = v;
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const hv = v * Math.cos(this.pitch);
    this.vx = fx * hv; this.vz = fz * hv;
    this.x += this.vx * dt; this.z += this.vz * dt;
    this.y += this.vy * dt;
    if (this.y > 900) { this.y = 900; this.vy = Math.min(0, this.vy); }
    const g2 = Math.max(heightAt(this.x, this.z, this.y + 0.5), WATER_Y - 0.2);
    // crashed into the sea: a big splash (and a burst of fire), the plane stops, floats a moment and slowly goes under;
    // you can climb out and swim
    const seaBelow = heightAt(this.x, this.z, this.y + 0.5) < WATER_Y - 0.5;
    if (!this.ditched && seaBelow && this.y < g2 + 0.2 && (-this.vy > 4 || this.speed > 32 || this.pitch < -0.18)) {
      this.ditched = true; this.sinkY = 0; this.ditchEvt = { x: this.x, y: WATER_Y, z: this.z, s: Math.max(-this.vy, this.speed * 0.4) };
      this.speed *= 0.15; this.vy = 0; this.thrust = 0; this.throttleSet = 0; this.addDamage(60, 0, 1);
    }
    if (this.ditched) {
      this.speed = this.speed * Math.exp(-1.6 * dt); this.thrust = 0; this.throttleSet = 0;
      const cap = Math.min(T.fighter ? 4.2 : 4.6, WATER_Y - 0.25 - heightAt(this.x, this.z, this.y) - 0.1);
      this.sinkY = Math.min(cap, this.sinkY + dt * (this.sinkY < 0.4 ? 0.05 : 0.14));
      if (this.sinkY >= cap - 1e-3 && this.speed < 0.05) this.sunk = true;   // resting on the sea floor   // floats a few seconds, then sinks
      const fx2 = Math.sin(this.heading), fz2 = Math.cos(this.heading);
      this.x += fx2 * this.speed * dt; this.z += fz2 * this.speed * dt;
      this.y = WATER_Y - 0.25 - this.sinkY + Math.sin(performance.now() * 0.0012) * 0.06;
      this.pitch = damp(this.pitch, -0.12 - this.sinkY * 0.04, 1.2, dt); this.roll = damp(this.roll, 0.12, 0.8, dt);
      this.vx = fx2 * this.speed; this.vz = fz2 * this.speed; this.vy = 0;
      this.airborne = false; this.inWater = true;
      updateBox(this.collider, this.x, this.z, this.heading); this.collider.y0 = this.y; this.collider.y1 = this.y + T.H;
      this.sync(dt);
      return;
    }
    if (this.y < g2) {
      // touchdown: soft landings roll on, hard ones are a crash
      const sink = -this.vy;
      if (sink > 11 || (sink > 5 && -this.pitch < -0.25)) { this.lastImpact = Math.max(this.lastImpact, sink * 2.2); this.addDamage(sink * 6, 0, 1); }
      this.y = g2; this.vy = 0;
      if (-this.pitch > 0) this.pitch = damp(this.pitch, 0, 3, dt);
      this.roll = 0;
    }
    this.airborne = this.y > g2 + 0.3;
    this.inWater = !this.airborne && g2 <= WATER_Y - 0.15 && heightAt(this.x, this.z, this.y + 0.5) < WATER_Y - 0.5;
    if (this.inWater) this.speed *= Math.exp(-0.3 * dt);   // touched the sea: it floats on the surface and can power up and take off again (never stuck)
    this.roofY = -100;
    this._collide(statics, others);
    this.sync(dt);
  }

  // Boats and jet skis: float on the water, plane over it at speed, lean into turns, can't go onto land.
  _updateBoat(dt, ctl, statics, others) {
    const T = this.T, fx = Math.sin(this.heading), fz = Math.cos(this.heading), rx = -fz, rz = fx;
    let vf = this.vx * fx + this.vz * fz, vs = this.vx * rx + this.vz * rz;
    const thr = this.driver ? (ctl.throttle || 0) : 0;
    if (thr > 0) vf += T.accel * thr * Math.max(0.05, 1 - vf / T.maxSpeed) * dt;
    else if (thr < 0) vf += (vf > 0.5 ? T.brake : T.accel * 0.4) * thr * dt;
    vf -= vf * (0.25 + Math.abs(vf) * 0.012) * dt;                     // water drag
    vs *= Math.exp(-T.grip * dt);                                          // slides a little in turns
    const rudder = (ctl.steer || 0) * T.steerMax * Math.min(1, Math.abs(vf) / 4) * Math.sign(vf || 1);
    this.steer = damp(this.steer, ctl.steer || 0, 6, dt);
    this.heading -= rudder * dt;
    const nfx = Math.sin(this.heading), nfz = Math.cos(this.heading);
    this.vx = nfx * vf + (-nfz) * vs; this.vz = nfz * vf + nfx * vs;
    // land check ahead: the hull needs water under it
    const nx = this.x + this.vx * dt, nz = this.z + this.vz * dt;
    const probe = (x, z) => heightAt(x, z, WATER_Y) > WATER_Y - 0.45;
    const bowX = nx + nfx * T.L * 0.45, bowZ = nz + nfz * T.L * 0.45, sternX = nx - nfx * T.L * 0.45, sternZ = nz - nfz * T.L * 0.45;
    if (probe(bowX, bowZ) || probe(sternX, sternZ)) {
      if (Math.abs(vf) > 4) { this.lastImpact = Math.max(this.lastImpact, Math.abs(vf) * 0.6); }
      this.vx *= -0.2; this.vz *= -0.2; vf *= -0.2;
    } else { this.x = nx; this.z = nz; }
    this.speed = vf;
    // floating: waves, bow lifts when planing, lean into turns
    const t = performance.now() * 0.001, k = Math.min(1, Math.abs(vf) / T.maxSpeed);
    const wave = Math.sin(t * 1.6 + this.x * 0.15) * 0.06 + Math.sin(t * 2.3 + this.z * 0.21) * 0.04;
    this.y = damp(this.y, WATER_Y - (T.jetski ? 0.12 : 0.08) + wave + k * 0.15, 6, dt);
    this.pitch = damp(this.pitch, -k * (T.jetski ? 0.1 : 0.16) + Math.sin(t * 1.9 + this.x) * 0.025 * (1 - k), 4, dt);
    this.roll = damp(this.roll, rudder * k * (T.jetski ? 0.35 : 0.12) + Math.sin(t * 1.4 + this.z) * 0.03, 4, dt);
    this.inWater = false;
    this._collide(statics, others);
    this.sync(dt);
    // spray behind the boat
    this.wake = k;
  }

  _collide(statics, others) {
    const c = this.collider;
    for (let iter = 0; iter < 2; iter++) {
      updateBox(c, this.x, this.z, this.heading);
      c.y0 = this.y + 0.15; c.y1 = this.y + this.T.H;
      const R = Math.max(this.T.L, this.T.W) / 2 + 1;
      statics.query(this.x - R, this.z - R, this.x + R, this.z + R, _q);
      let any = false;
      this.roofY = -100;
      for (const s of _q) {
        if (s.off || s.tag === 'slab') continue;
        if (!verticalOverlap(c.y0, c.y1, s)) continue;
        const r = obbVs(c, s);
        if (!r.hit) continue;
        // helicopters can settle on top of buildings and rocks
        if (this.isHeli && this.y > s.y1 - 1.6 && s.y1 < 400) {
          this.roofY = Math.max(this.roofY, s.y1);
          if (this.y < s.y1) { this.y = s.y1; this.vy = Math.max(0, this.vy); }
          continue;
        }
        any = true;
        this._resolve(r.nx, r.nz, r.depth, 1);
      }
      if (others) for (const o of others) {
        if (o === this || !o.object.visible) continue;
        if (Math.abs(o.x - this.x) > 14 || Math.abs(o.z - this.z) > 14) continue;
        if (!verticalOverlap(c.y0, c.y1, o.collider)) continue;
        updateBox(o.collider, o.x, o.z, o.heading);
        const r = obbVs(c, o.collider);
        if (!r.hit) continue;
        any = true;
        const total = this.T.mass + o.T.mass;
        const share = o.T.mass / total;
        const nx = r.nx, nz = r.nz, depth = r.depth;
        const rel = (this.vx - o.vx) * nx + (this.vz - o.vz) * nz;   // closing speed BEFORE this car is stopped
        this._resolve(nx, nz, depth * share, share * 2);
        // push the other vehicle and transfer some momentum
        o.x -= nx * depth * (1 - share); o.z -= nz * depth * (1 - share);
        if (rel < 0) {
          const j = -rel * (this.T.mass / total) * 0.8;
          o.vx -= nx * j; o.vz -= nz * j;
          const hit = Math.abs(rel);
          o.bumped = hit > 8 ? 5 : 1.5;                                   // a real crash: the other car stops for a while
          o.addDamage(hit * 2, -nx, -nz);
          // the hit car spins around depending on where it was struck; this car twists a little too
          const ofx = Math.sin(o.heading), ofz = Math.cos(o.heading), side = Math.sign(ofx * nz - ofz * nx) || 1;
          o.yawRate = (o.yawRate || 0) + side * Math.min(3.2, hit * 0.22) * (this.T.mass / total) * 1.6;
          this.yawRate = (this.yawRate || 0) - side * Math.min(2, hit * 0.12) * share;
          if (hit > 5) { const ev = { s: hit, x: (this.x + o.x) / 2, y: Math.max(this.y, o.y) + 0.7, z: (this.z + o.z) / 2, a: this, b: o }; this.crashEvt = ev; o.crashEvt = ev; }
        }
      }
      if (!any) break;
    }
  }

  _resolve(nx, nz, depth, k) {
    this.x += nx * depth; this.z += nz * depth;
    const vn = this.vx * nx + this.vz * nz;
    if (vn < 0) {
      const bounce = 1.25;
      this.vx -= nx * vn * bounce * Math.min(1, k);
      this.vz -= nz * vn * bounce * Math.min(1, k);
      const impact = -vn;
      if (impact > 2) this.addDamage(impact * 2.2, nx, nz);
      this.lastImpact = Math.max(this.lastImpact, impact);
      if (impact > 6 && !this.crashEvt) this.crashEvt = { s: impact, x: this.x - nx * this.T.W * 0.4, y: this.y + 0.7, z: this.z - nz * this.T.W * 0.4, a: this };
    }
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    this.speed = this.vx * fx + this.vz * fz;
  }

  addDamage(amount, nx, nz) {
    if (amount < 3) return;
    this.damage = Math.min(100, this.damage + amount);
    const P = this.parts.panels;
    // normal points away from the obstacle: obstacle is in direction -n. Front hit if -n aligns with forward.
    const fx = Math.sin(this.heading), fz = Math.cos(this.heading);
    const front = -(nx * fx + nz * fz);
    const dent = Math.min(0.12, this.damage / 600);
    if (front > 0.5 && P.front) { P.front.position.z = P.front.userData.z0 ??= P.front.position.z; P.front.position.z -= dent; P.front.rotation.y = (Math.random() - 0.5) * dent * 2; }
    if (front < -0.5 && P.rear) { P.rear.userData.z0 ??= P.rear.position.z; P.rear.position.z = P.rear.userData.z0 + dent; P.rear.rotation.y = (Math.random() - 0.5) * dent * 2; }
    tmpColor.copy(this.parts.baseColor).lerp(DAMAGE_TINT, this.damage / 300);
    this.parts.paint.color.copy(tmpColor);
    if (this.damage > 60) for (const l of this.parts.lights) l.visible = false;
    this._dent(amount, nx, nz);
  }
  // crumple the painted body where it was hit: vertices near the impact point are pushed in (with a little
  // random crinkle), more for harder hits, up to a limit. Undone by a repair.
  _dent(amount, nx, nz) {
    const d = this.parts.dims; if (!d) return;
    const c = Math.cos(-this.heading), s = Math.sin(-this.heading);
    const wx = -nx, wz = -nz, lx = wx * c + wz * s, lz = -wx * s + wz * c, L = Math.hypot(lx, lz) || 1;   // towards the obstacle, in the car's own frame
    const ux = lx / L, uz = lz / L;
    const px = ux * d.W / 2, pz = uz * d.L / 2, py = d.clear + d.lowH * 0.6, R = 1.25, push = Math.min(0.16, amount / 160);
    this._dentSum = (this._dentSum || 0) + push; if (this._dentSum > 0.9) return;   // crushed enough
    this.parts.body.traverse((o) => {
      if (!o.isMesh || o.material !== this.parts.paint || !o.geometry?.attributes?.position) return;
      ownGeometry(o);
      const g = o.geometry, pos = g.attributes.position;
      if (!g.userData.orig) g.userData.orig = pos.array.slice();
      let moved = false;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), dd = Math.hypot(x - px, (y - py) * 1.3, z - pz);
        if (dd > R) continue;
        const k = (1 - dd / R) ** 2 * push, j = (Math.sin(x * 37 + z * 53) * 0.5 + 0.5) * 0.35 + 0.65;
        pos.setXYZ(i, x - ux * k * j, y - k * 0.25 * j, z - uz * k * j); moved = true;
      }
      if (moved) { pos.needsUpdate = true; g.computeVertexNormals(); }
    });
  }

  repair() {
    this.damage = 0; this.wrecked = false; this.glassBroken = false; this._dentSum = 0;
    this.parts.body.traverse((o) => { const g = o.geometry; if (g?.userData?.orig) { g.attributes.position.array.set(g.userData.orig); g.attributes.position.needsUpdate = true; g.computeVertexNormals(); } });
    if (this._glassMat && this._glassMat.userData.broken) { this._glassMat.opacity = this._glassMat.userData.op0; this._glassMat.userData.broken = false; }
    this.parts.paint.color.copy(this.parts.baseColor);
    for (const l of this.parts.lights) l.visible = true;
    const P = this.parts.panels;
    for (const k of ['front', 'rear']) if (P[k] && P[k].userData.z0 !== undefined) { P[k].position.z = P[k].userData.z0; P[k].rotation.y = 0; }
  }

  // distance level of detail: one merged mesh far away, full animated rig up close
  setFar(far) {
    if (this._far === far || this.isPlane) return;
    this._far = far;
    this.parts.body.visible = !far;
    for (const w of this.parts.wheels) w.pivot.visible = !far;
    this.parts.lod.visible = far;
  }

  wreck() {
    if (this.wrecked) return;
    this.wrecked = true; this.damage = 100;
    this.parts.paint.color.setHex(0x2b2622);
    for (const l of this.parts.lights) l.visible = false;
  }
  upgradeEngine() {
    this.tune = Math.min(3, (this.tune || 0) + 1);
    this.T = { ...this.T, accel: this.T.accel * 1.15, maxSpeed: this.T.maxSpeed * 1.15 };
  }
  rebuildLod() {
    // recolor the merged distance model to the new paint
    const lod = this.parts.lod;
    if (!lod) return;
    ownGeometry(lod);
    const col = lod.geometry.attributes.color, c = this.parts.baseColor;
    const old = this._lodPaint || this.parts.lodPaint;
    if (!old) return;
    for (let i = 0; i < col.count; i++) if (Math.abs(col.getX(i) - old.r) < 0.01 && Math.abs(col.getY(i) - old.g) < 0.01 && Math.abs(col.getZ(i) - old.b) < 0.01) col.setXYZ(i, c.r, c.g, c.b);
    col.needsUpdate = true;
    this._lodPaint = c.clone();
  }

  setColor(hex) { this.color = hex; this.parts.baseColor.set(hex); this.parts.paint.color.set(hex); }

  sync(dt = 0) {
    const o = this.object;
    o.position.set(this.x, this.y, this.z);
    o.rotation.set(0, this.heading, 0);
    this.parts.body.rotation.set(this.pitch, 0, this.roll);
    if (this.isPlane && this.parts.flame) {
      // afterburner glow grows with the engine
      const th = this.thrust || 0, f = this.parts.flame;
      f.visible = th > 0.05; f.scale.set(0.8 + th * 0.4, 0.8 + th * 0.4, 0.4 + th * 2.4 * (0.9 + Math.random() * 0.2));
      f.children[0].material.opacity = 0.35 + th * 0.55;
    }
    if (this.isPlane) {
      const g = this.parts.jetMesh;
      const want = this.airborne && this.y - heightAt(this.x, this.z, this.y) > 25 ? this.parts.cleanGeo : this.parts.gearGeo;
      if (g.geometry !== want) g.geometry = want;
    }
    for (const w of this.parts.wheels) {
      w.spin.rotation.x = this.wheelSpin;
      if (w.front) w.pivot.rotation.y = -this.steer;
    }
    if (this.parts.steerWheel) this.parts.steerWheel.rotation.y = this.steer * 4;   // the steering wheel turns with the front wheels
    if (this.isTwoWheel) { for (const w of this.parts.wheels) w.pivot.rotation.z = this.roll; }
    if (this.parts.door) {
      this.doorAngle = damp(this.doorAngle, this.doorTarget, 9, dt || 0.016);
      this.parts.door.rotation.y = -this.doorAngle * 1.1 * (this.isHeli ? 1 : 1);
    }
    if (this.parts.sirenR) {
      // realistic double-flash pattern: red-red ... blue-blue, each car slightly out of step with the others
      this.flashOff ??= Math.random();
      const ph = (performance.now() / 1000 * 1.6 + this.flashOff) % 1;
      const r = (ph < 0.08 || (ph > 0.16 && ph < 0.24)), b = ((ph > 0.5 && ph < 0.58) || (ph > 0.66 && ph < 0.74));
      this.parts.sirenR.material.emissiveIntensity = this.siren ? (r ? 4 : 0.08) : 0.15;
      this.parts.sirenB.material.emissiveIntensity = this.siren ? (b ? 4 : 0.08) : 0.15;
    }
    if (this.lastImpact > 0) this.lastImpact = Math.max(0, this.lastImpact - (dt || 0) * 10);
    if (this.bumped > 0) this.bumped -= dt || 0;
    updateBox(this.collider, this.x, this.z, this.heading);
    this.collider.y0 = this.y; this.collider.y1 = this.y + this.T.H;
  }
}
