// City services you can call from the phone - they really come to you:
//  police (100):    a patrol car drives over with the siren, two officers get out, look around, and drive off again
//  ambulance (101): an ambulance comes, a paramedic walks up to you, treats you if you are hurt (₪200), then they leave
//  taxi:            a taxi pulls up; get in (F), mark a place on the map and the driver takes you there - ₪40 a ride
import { Vehicle } from '../vehicles/vehicle.js';

const FARE = 40, CARE = 200;

export class Services {
  constructor(game) { this.g = game; this.calls = []; }

  // start a call; returns the line the dispatcher says on the phone
  call(kind) {
    const g = this.g, pos = g.playerPos();
    if (this.calls.some((c) => c.kind === kind && c.stage !== 'leave')) return kind === 'taxi' ? 'המונית כבר בדרך אליך.' : 'הצוות כבר בדרך אליך.';
    if (kind === 'police' && g.police.level) return 'משטרה, שלום. כבר רואים אותך — ניידות בדרך.';
    let s = null;
    for (let k = 0; k < 24 && !s; k++) { const a = Math.random() * Math.PI * 2, d = 110 + Math.random() * 60; s = g.roadsideSpot(pos.x + Math.cos(a) * d, pos.z + Math.sin(a) * d); }
    if (!s) return 'אין כרגע רכב פנוי באזור, נסה שוב בעוד רגע.';
    const type = kind === 'police' ? 'police' : kind === 'ambulance' ? 'ambulance' : kind === 'limo' ? 'limo' : 'taxi';
    const v = new Vehicle(type, kind === 'limo' ? 0x0b0b0c : undefined, s.x, s.z, s.heading);
    v.driver = 'service'; v.siren = kind !== 'taxi' && kind !== 'limo'; v.service = kind; v.fuel = 1;
    g.scene.add(v.object); g.vehicles.adopt(v); v.sync();
    const drv = g.peds.addDriver?.(v); if (drv) drv.keep = true;
    this.calls.push({ kind, v, stage: 'come', t: 0, crew: [], route: null });
    return { police: 'משטרה, שלום. ניידת יוצאת אליך עכשיו.', ambulance: 'אמבולנס יוצא אליך עכשיו — הצוות יבדוק אותך.', taxi: `מונית בדרך אליך. כשהיא מגיעה — היכנס (F) וסמן יעד במפה. נסיעה: ₪${FARE}.` }[kind];
  }

  // drive car c towards (gx, gz) along the streets (the police route finder + pure pursuit); returns the distance left
  _drive(c, gx, gz, dt, vWant, all) {
    const g = this.g, P = g.police;
    c.routeT = (c.routeT || 0) - dt;
    const dGoal = Math.hypot(gx - c.x, gz - c.z);
    if (dGoal > 30 && (!c.route || c.routeT <= 0 || !c.route.length)) {
      const r = P._route(c.x, c.z, gx, gz); c.routeT = 2.5;
      if (r && r.length > 1) { const a = r[0], b2 = r[1], sx = b2.x - a.x, sz = b2.z - a.z, u = ((c.x - a.x) * sx + (c.z - a.z) * sz) / (sx * sx + sz * sz || 1); if (u > 0.05 && u < 1) { c.lastNode = a; r.shift(); } }
      c.route = r;
    }
    let tx = gx, tz = gz, corner = false;
    if (dGoal > 30 && c.route && c.route.length) {
      // a junction counts as reached when close, or once the car has driven past it along the street
      const passed = (n) => { const pv = c.lastNode; if (!pv) return false; const sx = n.x - pv.x, sz = n.z - pv.z, L2 = sx * sx + sz * sz || 1; return ((c.x - pv.x) * sx + (c.z - pv.z) * sz) / L2 > 0.97; };
      while (c.route.length && (Math.hypot(c.route[0].x - c.x, c.route[0].z - c.z) < 14 || passed(c.route[0]))) c.lastNode = c.route.shift();
      if (c.route.length) {
        // pure pursuit: from the car's spot on the street, aim 12 m further along the route
        const n0 = c.route[0], pv = c.lastNode;
        let ax = c.x, az = c.z;
        if (pv) { const sx = n0.x - pv.x, sz = n0.z - pv.z, L2 = sx * sx + sz * sz || 1, u = Math.max(0, Math.min(1, ((c.x - pv.x) * sx + (c.z - pv.z) * sz) / L2)); ax = pv.x + sx * u; az = pv.z + sz * u; }
        let left = 12; tx = n0.x; tz = n0.z;
        for (const q of [n0, ...c.route.slice(1, 3)]) { const seg = Math.hypot(q.x - ax, q.z - az); if (seg >= left) { tx = ax + (q.x - ax) * left / seg; tz = az + (q.z - az) * left / seg; break; } left -= seg; ax = q.x; az = q.z; tx = q.x; tz = q.z; }
        const n1 = c.route[1];
        if (n1 && pv) { const a1 = Math.atan2(n0.x - pv.x, n0.z - pv.z), a2 = Math.atan2(n1.x - n0.x, n1.z - n0.z); corner = Math.abs(Math.atan2(Math.sin(a2 - a1), Math.cos(a2 - a1))) > 0.6 && Math.hypot(n0.x - c.x, n0.z - c.z) < 30; }
      }
    }
    const dx = tx - c.x, dz = tz - c.z;
    let e = Math.atan2(dx, dz) - c.heading; e = Math.atan2(Math.sin(e), Math.cos(e));
    const want = dGoal < 15 ? 0 : Math.abs(e) > 0.9 ? 6 : corner ? 9 : Math.min(vWant, 3 + (dGoal - 15) * 0.4), sp = c.speed;
    const ctl = { throttle: sp < want - 1 ? (Math.abs(e) > 1.4 ? 0.5 : 1) : sp > want + 1.5 ? -0.8 : 0.1, steer: Math.max(-1, Math.min(1, -e * 2.2)), handbrake: false };
    if (want === 0) { ctl.throttle = sp > 0.2 ? -1 : 0; ctl.handbrake = Math.abs(sp) < 2; }   // pull up and stop (never creep into you)
    c.update(dt, ctl, g.statics, all);
    // stuck: back up and try again
    c.stuck = Math.abs(c.speed) < 0.8 && want > 0 ? (c.stuck || 0) + dt : 0;
    if (c.stuck > 1.5 && c.stuck < 3.5) c.update(dt, { throttle: -1, steer: ctl.steer > 0 ? -1 : 1 }, g.statics, all);
    if (c.stuck > 3.5) {
      c.stuck = 0; c.route = null; c.stuckN = (c.stuckN || 0) + 1;
      // stuck again and again while you can't see it: it takes another street (moves to a free spot nearer you)
      const pos = g.playerPos();
      if (c.stuckN >= 3 && Math.hypot(c.x - pos.x, c.z - pos.z) > 60) {
        for (let k = 0; k < 12; k++) { const a = Math.random() * Math.PI * 2, d = 70 + Math.random() * 30, sp2 = g.roadsideSpot(pos.x + Math.cos(a) * d, pos.z + Math.sin(a) * d); if (sp2) { c.x = sp2.x; c.z = sp2.z; c.heading = sp2.heading; c.speed = 0; c.vx = c.vz = 0; c.sync(); c.stuckN = 0; c.lastNode = null; break; } }
      }
    }
    return dGoal;
  }

  update(dt, all) {
    const g = this.g, P = g.player, pos = g.playerPos();
    for (const C of [...this.calls]) {
      const v = C.v; C.t += dt;
      if (v.removed || v.wrecked) { this._end(C); continue; }
      // you took the wheel yourself (not as a taxi passenger): it is your car now, the call is over
      if (P.vehicle === v && !v.autoRide) { for (const p of C.crew) { const i = g.peds.peds.indexOf(p); if (i >= 0) g.peds.peds.splice(i, 1); } if (v.driverPed) { const i = g.peds.peds.indexOf(v.driverPed); if (i >= 0) g.peds.peds.splice(i, 1); v.driverPed = null; } v.siren = false; this.calls.splice(this.calls.indexOf(C), 1); continue; }
      if (P.vehicle !== v) v.driver = 'service';
      if (C.stage === 'come') {
        // drive to you; give up (and leave) after 2.5 minutes stuck somewhere
        const d = this._drive(v, pos.x, pos.z, dt, C.kind === 'taxi' || C.kind === 'limo' ? 15 : 20, all);
        if (d < 17 && Math.abs(v.speed) < 0.5) { C.stage = 'here'; C.t = 0; v.siren = false; this._arrived(C); }
        else if (C.t > 150) { C.stage = 'leave'; C.t = 0; }
      } else if (C.stage === 'here') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, g.statics, all);
        if (C.kind === 'taxi' || C.kind === 'limo') {
          if (P.vehicle === v && P.state === 'driving') { C.stage = 'ride'; C.t = 0; C.dest = null; }
          else if (C.t > 90) { C.stage = 'leave'; C.t = 0; g.toast('המונית לא חיכתה יותר ונסעה', 2.5); }
        } else this._crewTick(C, dt, pos);
      } else if (C.stage === 'ride') {
        // you sit in the taxi: wait for a destination on the map, then drive there
        const dest = g.gps.dest;
        if (!dest) {
          v.update(dt, { throttle: 0, steer: 0, handbrake: true }, g.statics, all);
          if (!C.asked) { C.asked = true; g.toast('לאן נוסעים? סמן יעד במפה 🗺️', 3); }
        } else {
          if (!C.dest || C.dest.x !== dest.x || C.dest.z !== dest.z) { C.dest = { x: dest.x, z: dest.z, name: dest.name }; v.route = null; C.asked = false; }
          const d = this._drive(v, dest.x, dest.z, dt, 16, all);
          if (d < 17 && Math.abs(v.speed) < 0.5) { C.stage = 'drop'; C.t = 0; }
        }
        if (P.vehicle !== v) this._pay(C);   // you got out on the way
      } else if (C.stage === 'drop') {
        v.update(dt, { throttle: 0, steer: 0, handbrake: true }, g.statics, all);
        if (!C.told) { C.told = true; g.toast(C.kind === 'limo' ? 'הנהג: ״הגענו, אדוני.״ — אפשר לצאת (F)' : `הגענו! ₪${FARE} — אפשר לצאת (F)`, 3); }
        if (P.vehicle !== v) this._pay(C);
      } else if (C.stage === 'leave') {
        // drive away down the street and disappear out of sight
        if (!C.away) { const a = Math.random() * Math.PI * 2; C.away = { x: v.x + Math.cos(a) * 400, z: v.z + Math.sin(a) * 400 }; v.route = null; v.siren = false; }
        this._drive(v, C.away.x, C.away.z, dt, 14, all);
        if ((C.t > 6 && Math.hypot(v.x - pos.x, v.z - pos.z) > 160) || C.t > 60) this._end(C);
      }
    }
  }

  _arrived(C) {
    const g = this.g, v = C.v;
    if (C.kind === 'taxi' || C.kind === 'limo') { v.autoRide = true; g.toast(C.kind === 'limo' ? '🚘 הנהג שלך הגיע עם הלימוזינה — היכנס (F) וסמן יעד במפה' : '🚕 המונית הגיעה — היכנס (F)', 3.5); return; }
    // the crew gets out: police look around, a paramedic walks up to you
    const n = 2;
    for (let i = 0; i < n; i++) {
      const sx = (i ? -1 : 1) * 2.2, x = v.x + Math.cos(v.heading) * sx, z = v.z - Math.sin(v.heading) * sx;
      let p = null;
      if (C.kind === 'police') p = g.peds.addCop?.(x, z, false, true);
      else { p = g.peds._add({ x, z, state: 'walk', ix: Math.floor(x / 100), iz: Math.floor(z / 100), corner: 0, dir: 1, phone: false, suitcase: false }); if (p) { p.app.top = 0xf2f2f2; p.app.topColor = 0xf2f2f2; p.app.pants = 0x2a3a5a; } }
      if (!p) continue;
      p.keep = true; p.walkOnly = true; p.serviceCrew = true;
      C.crew.push(p);
    }
    g.peds._colors?.();
    C.lookT = 0;
  }

  // the crew on foot: walk to you / around the area for a while, say what they found, get back in and drive off
  _crewTick(C, dt, pos) {
    const g = this.g, v = C.v;
    C.lookT += dt;
    C.crew.forEach((p, i) => {
      if (p.state === 'dead') return;
      // walking points: to you (the paramedic / the first officer), around the car (the second officer)
      const tx = i === 0 ? pos.x + 1.2 : v.x + Math.sin(C.lookT * 0.4 + i) * 9, tz = i === 0 ? pos.z + 1.2 : v.z + Math.cos(C.lookT * 0.4 + i) * 9;
      p.state = 'wander'; p.pts = [[tx, tz], [tx + 0.3, tz + 0.2]]; p.wi = 0; p.timer = 99;
    });
    if (C.lookT > 6 && !C.done) {
      C.done = true;
      const lead = C.crew[0];
      if (C.kind === 'ambulance') {
        if (g.econ.health < 100) {
          if (g.econ.pay(CARE, 'טיפול רפואי')) { g.econ.health = 100; lead && g.peds.say(lead, 'טיפלנו בך — אתה בסדר עכשיו', 2.6); }
          else { g.econ.health = Math.max(g.econ.health, 70); lead && g.peds.say(lead, 'חבשנו אותך. תנוח קצת', 2.6); }
        } else lead && g.peds.say(lead, 'הכל נראה בסדר. שמור על עצמך!', 2.6);
      } else lead && g.peds.say(lead, 'בדקנו את האזור — הכל שקט כאן', 2.6);
    }
    if (C.lookT > 11) {
      for (const p of C.crew) { const i = g.peds.peds.indexOf(p); if (i >= 0) g.peds.peds.splice(i, 1); }
      g.peds._colors?.(); C.crew = [];
      C.stage = 'leave'; C.t = 0;
    }
  }

  _pay(C) {
    if (C.paid) return;
    C.paid = true;
    const g = this.g;
    if (C.kind !== 'limo' && (C.dest || C.stage === 'drop')) { g.econ.pay(Math.min(FARE, g.econ.money), 'מונית'); }
    C.v.autoRide = false; C.stage = 'leave'; C.t = 0;
  }
  // you left the taxi (F): pay and let it go
  leftRide(v) { const C = this.calls.find((c) => c.v === v); if (C && (C.stage === 'ride' || C.stage === 'drop' || C.stage === 'here')) { if (C.stage !== 'here') this._pay(C); else { C.v.autoRide = false; } } }

  _end(C) {
    const g = this.g, v = C.v;
    for (const p of C.crew) { const i = g.peds.peds.indexOf(p); if (i >= 0) g.peds.peds.splice(i, 1); }
    if (v.driverPed) { const i = g.peds.peds.indexOf(v.driverPed); if (i >= 0) g.peds.peds.splice(i, 1); v.driverPed = null; }
    g.peds._colors?.();
    if (g.player.vehicle !== v) { g.scene.remove(v.object); const k = g.vehicles.kept.indexOf(v); if (k >= 0) g.vehicles.kept.splice(k, 1); v.removed = true; }
    this.calls.splice(this.calls.indexOf(C), 1);
  }
}
