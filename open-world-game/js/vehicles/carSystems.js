// Systems of the car you drive: engine on / off, fuel (or battery charge for electric cars), headlights (auto / on /
// off), brake and reverse lights, the dome light, windscreen wipers in the rain, the opening boot, and the live
// dashboard: an instrument cluster and a centre screen drawn every few frames with the real speed, rpm, gear, fuel
// or charge, range, time, compass and the radio station.
import * as THREE from 'three';
import { shared } from './vehicleModels.js';
import { STATIONS } from '../core/audio.js';

const HEAD_ON = 2.2, HEAD_OFF = 0.25, TAIL_IDLE = 0.35, TAIL_LIT = 1.1, TAIL_BRAKE = 3.2;
const isCar = (v) => v && v.T.kind === 'car' && !v.T.mil;

// every car gets fuel when first seen; electric cars store charge in the same 0..1 field
export function fuelOf(v) { if (v.fuel == null) v.fuel = 0.55 + Math.random() * 0.4; return v.fuel; }

export class CarSystems {
  constructor(game) { this.g = game; this.lightsMode = 'auto'; this.t = 0; this.cur = null; }

  // per-car copies of the light materials, so one car's brake lights don't light up every car of that model
  _own(v) {
    if (v._sys) return v._sys;
    const P = v.parts, S = { head: null, tail: null };
    if (P.headLights?.length) { S.head = shared.head.clone(); for (const o of P.headLights) o.material = S.head; }
    if (P.brakeLights?.length) { S.tail = shared.tail.clone(); for (const o of P.brakeLights) o.material = S.tail; }
    if (P.domeLight) { S.dome = P.domeLight.material = P.domeLight.material.clone(); }
    return (v._sys = S);
  }

  toggleEngine(v) {
    if (!v) return;
    v.engineOff = !v.engineOff;
    if (!v.engineOff && fuelOf(v) <= 0) { v.engineOff = true; return v.T.electric ? '🔋 הסוללה ריקה — טען בתחנת דלק' : '⛽ אין דלק — תדלק בתחנת דלק'; }
    this.g.audio.mech?.(v.engineOff ? 'off' : 'start');
    return v.engineOff ? '🔑 המנוע כבוי' : v.T.electric ? '⚡ המערכת מוכנה לנסיעה' : '🔑 המנוע הותנע';
  }
  toggleLights() {
    this.lightsMode = this.lightsMode === 'auto' ? 'on' : this.lightsMode === 'on' ? 'off' : 'auto';
    return { auto: '💡 אורות: אוטומטי', on: '💡 אורות: דלוקים', off: '💡 אורות: כבויים' }[this.lightsMode];
  }
  toggleTrunk(v) {
    if (!v?.parts.trunk) return 'לרכב הזה אין תא מטען שנפתח';
    v.trunkOpen = !v.trunkOpen;
    this.g.audio.mech?.('door');
    return v.trunkOpen ? '🧳 תא המטען פתוח' : 'תא המטען נסגר';
  }

  // dt; v = the car you drive (or null); ctl = its controls this frame; night 0..1; rain 0..1
  update(dt, v, ctl, night, rain) {
    this.t += dt;
    const g = this.g;
    if (this.cur && this.cur !== v) this._park(this.cur);
    this.cur = isCar(v) || v?.isTwoWheel ? v : null;
    // every car's boot and doors keep animating (also parked ones you opened)
    for (const c of g.vehicles?.kept || []) if (c.parts.trunk) c.parts.trunk.rotation.x = THREE.MathUtils.damp(c.parts.trunk.rotation.x, c.trunkOpen ? 1.15 : 0, 6, dt);
    if (v && v.parts.trunk && !g.vehicles?.kept?.includes(v)) v.parts.trunk.rotation.x = THREE.MathUtils.damp(v.parts.trunk.rotation.x, v.trunkOpen ? 1.15 : 0, 6, dt);
    if (!this.cur) return;
    const S = this._own(v);
    fuelOf(v);
    const on = !v.engineOff && v.fuel > 0;
    // fuel / charge: a full tank lasts about 25 minutes of hard driving; idling uses a little
    if (on) {
      const thr = Math.abs(ctl?.throttle || 0);
      v.fuel = Math.max(0, v.fuel - dt * (0.00002 + thr * 0.00065 * (v.T.accel / 9)));
      if (v.fuel <= 0) { v.engineOff = true; g.toast(v.T.electric ? '🔋 הסוללה התרוקנה — הרכב נעצר. טען בתחנת דלק' : '⛽ נגמר הדלק — הרכב נעצר. תדלק בתחנת דלק', 4); }
    }
    // lights
    const headOn = on && (this.lightsMode === 'on' || (this.lightsMode === 'auto' && night > 0.3));
    v.headOn = headOn;
    if (S.head) S.head.emissiveIntensity = headOn ? HEAD_ON : HEAD_OFF;
    const braking = on && ((ctl?.throttle < -0.1 && v.speed > 0.5) || ctl?.handbrake);
    if (S.tail) { S.tail.emissiveIntensity = braking ? TAIL_BRAKE : headOn ? TAIL_LIT : TAIL_IDLE; S.tail.emissive.setHex(v.speed < -0.3 && on ? 0xfff2e0 : 0xff1a1a); }
    if (S.dome) S.dome.emissiveIntensity = v.doorAngle > 0.2 ? 1.6 : 0.05;
    // wipers sweep in the rain (faster in heavy rain), and park at the foot of the glass
    if (v.parts.wipers) {
      const sweep = on && rain > 0.15;
      v._wp = sweep ? (v._wp || 0) + dt * (1.6 + rain * 1.6) : 0;
      const a = sweep ? -(1 - Math.cos(v._wp * Math.PI)) * 0.78 : 0;
      for (const w of v.parts.wipers) w.rotation.y = THREE.MathUtils.damp(w.rotation.y, a, sweep ? 30 : 6, dt);
    }
    // the dashboard, about ten times a second
    if ((this._dt = (this._dt || 0) + dt) > 0.1) { this._dt = 0; this._drawDash(v, on); }
  }
  _park(v) {
    if (v._sys?.head) v._sys.head.emissiveIntensity = HEAD_OFF;
    if (v._sys?.tail) { v._sys.tail.emissiveIntensity = TAIL_IDLE; v._sys.tail.emissive.setHex(0xff1a1a); }
    if (v._dash) this._drawDash(v, false);
  }

  // ---- live instruments -------------------------------------------------------------------------------------------
  _canvas(v, key, mesh, w, h) {
    v._dash ||= {};
    if (!v._dash[key]) {
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
      mesh.material = new THREE.MeshBasicMaterial({ map: t, toneMapped: false });
      v._dash[key] = { c, x: c.getContext('2d'), t };
    }
    return v._dash[key];
  }
  _drawDash(v, on) {
    const P = v.parts, C = P.cabinStyle || {};
    const kmh = Math.abs(v.speed) * 3.6, top = v.T.maxSpeed * 3.6, ev = !!v.T.electric;
    const rpm = ev ? 0 : on ? Math.min(1, 0.12 + ((kmh / top) * 5 % 1) * 0.75 + Math.abs(this.g.player.controls?.throttle || 0) * 0.1) : 0;
    const gear = !on ? 'P' : v.speed < -0.3 ? 'R' : kmh < 1 ? (ev ? 'P' : 'N') : ev ? 'D' : String(Math.min(6, 1 + Math.floor((kmh / top) * 5.5)));
    const fuel = v.fuel ?? 1, range = Math.round(fuel * (ev ? 480 : 620));
    const accent = '#' + new THREE.Color(C.accent ?? 0x8a8f96).getHexString();
    if (P.cluster) {
      const D = this._canvas(v, 'cl', P.cluster, 512, 196), x = D.x, W = 512, H = 196;
      x.fillStyle = '#05080b'; x.fillRect(0, 0, W, H);
      if (on) {
        if (C.cluster === 'analog') {
          // two round dials (speed, rpm) with needles, fuel gauge between them
          const dial = (cx, val, max, label, ticks) => {
            x.strokeStyle = '#d8d2c2'; x.lineWidth = 3; x.beginPath(); x.arc(cx, 104, 84, Math.PI * 0.75, Math.PI * 2.25); x.stroke();
            x.fillStyle = '#d8d2c2'; x.font = '14px Arial'; x.textAlign = 'center';
            for (let i = 0; i <= ticks; i++) { const a = Math.PI * 0.75 + (i / ticks) * Math.PI * 1.5; x.fillRect(cx + Math.cos(a) * 74 - 1, 104 + Math.sin(a) * 74 - 1, 3, 3); x.fillText(String(Math.round((max / ticks) * i)), cx + Math.cos(a) * 58, 109 + Math.sin(a) * 58); }
            const a = Math.PI * 0.75 + Math.min(1, val / max) * Math.PI * 1.5;
            x.strokeStyle = '#ff5a2a'; x.lineWidth = 4; x.beginPath(); x.moveTo(cx, 104); x.lineTo(cx + Math.cos(a) * 76, 104 + Math.sin(a) * 76); x.stroke();
            x.fillStyle = '#ccc'; x.font = '13px Arial'; x.fillText(label, cx, 150);
          };
          dial(110, kmh, Math.ceil(top / 20) * 20, 'קמ״ש', 8); dial(402, rpm * 8, 8, 'x1000', 8);
          x.fillStyle = '#d8d2c2'; x.font = 'bold 30px Arial'; x.textAlign = 'center'; x.fillText(gear, 256, 80);
          x.fillStyle = '#333'; x.fillRect(206, 120, 100, 12); x.fillStyle = fuel < 0.15 ? '#ff3b30' : '#e8c35a'; x.fillRect(206, 120, 100 * fuel, 12);
          x.fillStyle = '#ccc'; x.font = '13px Arial'; x.fillText(ev ? '🔋' : '⛽', 256, 152);
        } else {
          // digital: big speed in the middle, rpm / power arc, gear, fuel or charge bar, range, lights
          x.strokeStyle = '#1e2a33'; x.lineWidth = 12; x.beginPath(); x.arc(256, 150, 120, Math.PI * 1.05, Math.PI * 1.95); x.stroke();
          x.strokeStyle = accent; x.beginPath(); x.arc(256, 150, 120, Math.PI * 1.05, Math.PI * (1.05 + 0.9 * (ev ? Math.min(1, Math.abs(this.g.player.controls?.throttle || 0)) : rpm))); x.stroke();
          x.fillStyle = '#ffffff'; x.font = 'bold 74px Arial'; x.textAlign = 'center'; x.fillText(String(Math.round(kmh)), 256, 140);
          x.font = '18px Arial'; x.fillStyle = '#9fb3c2'; x.fillText('קמ״ש', 256, 168);
          x.font = 'bold 34px Arial'; x.fillStyle = accent; x.fillText(gear, 60, 110);
          x.fillStyle = '#1e2a33'; x.fillRect(380, 96, 100, 12); x.fillStyle = fuel < 0.15 ? '#ff3b30' : ev ? '#3ddc84' : '#e8c35a'; x.fillRect(380, 96, 100 * fuel, 12);
          x.fillStyle = '#9fb3c2'; x.font = '16px Arial'; x.fillText(`${ev ? '🔋' : '⛽'} ${Math.round(fuel * 100)}% · ${range} ק״מ`, 430, 132);
          if (v.headOn) { x.fillStyle = '#3ddc84'; x.font = '18px Arial'; x.fillText('💡', 60, 150); }
        }
      }
      D.t.needsUpdate = true;
    }
    if (P.screen) {
      const [sw, sh] = P.screenSize || [0.22, 0.13], W = 384, H = Math.round(384 * sh / sw);
      const D = this._canvas(v, 'sc', P.screen, W, H), x = D.x;
      x.fillStyle = '#070b12'; x.fillRect(0, 0, W, H);
      if (on) {
        // map-style navigation: the street grid turning with the car, you in the middle, a compass
        const mapH = Math.round(H * (H > W ? 0.62 : 0.68));
        x.save(); x.beginPath(); x.rect(0, 0, W, mapH); x.clip();
        x.fillStyle = '#16202c'; x.fillRect(0, 0, W, mapH);
        x.translate(W / 2, mapH * 0.62); x.rotate(v.heading + Math.PI);
        const s = 1.2, ox = v.x % 100, oz = v.z % 100;
        x.strokeStyle = '#3a4a5c'; x.lineWidth = 9;
        for (let k = -4; k <= 4; k++) { x.beginPath(); x.moveTo((k * 100 - ox) * s, -600); x.lineTo((k * 100 - ox) * s, 600); x.stroke(); x.beginPath(); x.moveTo(-600, (k * 100 - oz) * s); x.lineTo(600, (k * 100 - oz) * s); x.stroke(); }
        x.restore();
        x.fillStyle = accent; x.beginPath(); x.moveTo(W / 2, mapH * 0.62 - 14); x.lineTo(W / 2 - 10, mapH * 0.62 + 10); x.lineTo(W / 2 + 10, mapH * 0.62 + 10); x.fill();
        const dirs = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
        const deg = ((Math.PI - v.heading) * 180 / Math.PI + 720) % 360;
        x.fillStyle = 'rgba(0,0,0,.55)'; x.fillRect(0, 0, W, 34);
        x.fillStyle = '#fff'; x.font = '18px Arial'; x.textAlign = 'center'; x.fillText(`${dirs[Math.round(deg / 45) % 8]} · ${Math.round(kmh)} קמ״ש`, W / 2, 24);
        // media strip: time, radio station, charge / fuel
        const r = this.g.radio, st = r && r.station >= 0 ? STATIONS[r.station] : null;
        const hh = Math.floor(this.g.env.hour), mm = Math.floor((this.g.env.hour % 1) * 60);
        x.fillStyle = '#0d1520'; x.fillRect(0, mapH, W, H - mapH);
        x.fillStyle = '#fff'; x.font = 'bold 22px Arial'; x.textAlign = 'right'; x.fillText(`${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')}`, W - 14, mapH + 32);
        x.textAlign = 'left'; x.font = '18px Arial'; x.fillStyle = '#9fb3c2'; x.fillText(st ? `🎵 ${st.name}` : '🎵 רדיו כבוי', 14, mapH + 30);
        x.fillStyle = fuel < 0.15 ? '#ff3b30' : ev ? '#3ddc84' : '#e8c35a'; x.fillRect(14, mapH + 46, (W - 28) * fuel, 8);
        x.fillStyle = '#9fb3c2'; x.font = '15px Arial'; x.fillText(`${ev ? 'טעינה' : 'דלק'} ${Math.round(fuel * 100)}% · טווח ${range} ק״מ`, 14, mapH + 76);
        if (H > W) { x.fillStyle = '#9fb3c2'; x.font = '15px Arial'; x.textAlign = 'center'; x.fillText(`🌡 ${Math.round(18 + 8 * Math.sin((this.g.env.hour - 9) / 24 * Math.PI * 2))}° · ${v.headOn ? 'אורות דלוקים' : 'אורות כבויים'}`, W / 2, H - 20); }
      } else { x.fillStyle = '#1f2a36'; x.font = '20px Arial'; x.textAlign = 'center'; x.fillText(v.T.name, W / 2, H / 2); }
      D.t.needsUpdate = true;
    }
  }
}
