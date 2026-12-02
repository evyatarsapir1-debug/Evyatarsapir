// The sound of the world around you (all synthesized, no files):
//  - footsteps on every step of the animation, different on asphalt, pavement, grass, sand, indoor floors and water,
//    louder when you run; a thud when you land (heavier after a big fall)
//  - beds that follow where you are: the city's hum (busier by day), waves near the sea, wind in open places, rain
//    (muffled indoors), birds in parks and gardens by day
//  - passing cars heard in 3D: the nearest few traffic cars each have an engine voice placed where the car is, so
//    you hear them come from the left or right and fade as they drive away
import { cellKind, shoreDist } from '../world/worldGen.js';
import { ROAD_HALF, SIDEWALK } from '../world/layout.js';

const URBANISH = new Set(['D', 'S', 'C', 'A', 'G', 'M', 'T', 'p', 'm', 'I', 'K', 'L']);
const GREEN = new Set(['P', 'H', 'V', 'F', 'W', 'O', 'h']);
const mod = (a, n) => ((a % n) + n) % n;

export class Ambience {
  constructor(game) { this.g = game; this.ready = false; this.voices = []; this.birdT = 2; this.lastPhase = 0; this.landT = null; this.stepDist = 0; }

  _init() {
    const A = this.g.audio, ctx = A.ctx; if (!ctx || !A.master) return false;
    this.ctx = ctx; this.out = ctx.createGain(); this.out.gain.value = 1; this.out.connect(A.master);
    const len = ctx.sampleRate * 2;
    const white = ctx.createBuffer(1, len, ctx.sampleRate), wd = white.getChannelData(0);
    for (let i = 0; i < len; i++) wd[i] = Math.random() * 2 - 1;
    const brown = ctx.createBuffer(1, len, ctx.sampleRate), bd = brown.getChannelData(0);
    let last = 0; for (let i = 0; i < len; i++) { last = (last + 0.02 * (Math.random() * 2 - 1)) / 1.02; bd[i] = last * 3.5; }
    this.white = white;
    const bed = (buf, type, freq, q) => {
      const src = ctx.createBufferSource(); src.buffer = buf; src.loop = true;
      const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
      const gn = ctx.createGain(); gn.gain.value = 0;
      src.connect(f); f.connect(gn); gn.connect(this.out); src.start();
      return { gn, f };
    };
    this.city = bed(brown, 'lowpass', 320);
    this.waves = bed(white, 'bandpass', 520, 0.6);
    this.rain = bed(white, 'highpass', 1700);
    this.wind = bed(brown, 'bandpass', 380, 0.5);
    // 3 engine voices for the nearest passing cars (placed in 3D)
    for (let i = 0; i < 3; i++) {
      const o = ctx.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 50;
      const o2 = ctx.createOscillator(); o2.type = 'square'; o2.frequency.value = 25;
      const f = ctx.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380;
      const gn = ctx.createGain(); gn.gain.value = 0;
      const pan = ctx.createPanner(); pan.panningModel = 'HRTF'; pan.distanceModel = 'inverse'; pan.refDistance = 6; pan.rolloffFactor = 1.3; pan.maxDistance = 120;
      o.connect(f); o2.connect(f); f.connect(gn); gn.connect(pan); pan.connect(this.out); o.start(); o2.start();
      this.voices.push({ o, o2, f, gn, pan, car: null });
    }
    this.ready = true; return true;
  }

  // what you are walking on
  surfaceAt(x, z) {
    const g = this.g, P = g.player;
    if (P.swimming) return 'water';
    if (this._indoor) return 'floor';
    const ix = Math.floor(x / 100), iz = Math.floor(z / 100), k = cellKind(ix, iz);
    if (k === 'Q' || k === 'B' || k === 'Y' || k === 'Z') return shoreDist(x, z) < 50 || k !== 'Q' ? 'sand' : 'water';
    const lx = mod(x, 100), lz = mod(z, 100), dEdge = Math.min(lx, 100 - lx, lz, 100 - lz);
    if (dEdge < ROAD_HALF) return 'asphalt';
    if (dEdge < ROAD_HALF + SIDEWALK + 0.5) return 'tile';
    if (k === 'P') return Math.abs(lx - 50) < 2.5 || Math.abs(lz - 50) < 2.5 ? 'tile' : 'grass';
    if (GREEN.has(k)) return 'grass';
    if (k === 'X' || k === 'j') return 'asphalt';
    return 'tile';
  }

  _noise(at, dur, type, freq, q, vol, rate = 1) {
    const ctx = this.ctx, src = ctx.createBufferSource(); src.buffer = this.white; src.playbackRate.value = rate;
    const f = ctx.createBiquadFilter(); f.type = type; f.frequency.value = freq; if (q) f.Q.value = q;
    const gn = ctx.createGain(); gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(vol, at + 0.006); gn.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    src.connect(f); f.connect(gn); gn.connect(this.out); src.start(at, Math.random()); src.stop(at + dur + 0.05);
  }
  _thump(at, freq, dur, vol) {
    const ctx = this.ctx, o = ctx.createOscillator(); o.frequency.setValueAtTime(freq, at); o.frequency.exponentialRampToValueAtTime(freq * 0.5, at + dur);
    const gn = ctx.createGain(); gn.gain.setValueAtTime(vol, at); gn.gain.exponentialRampToValueAtTime(0.0008, at + dur);
    o.connect(gn); gn.connect(this.out); o.start(at); o.stop(at + dur + 0.02);
  }
  footstep(surface, k) {
    const t = this.ctx.currentTime, r = 0.9 + Math.random() * 0.2, v = 0.55 + 0.45 * k;
    switch (surface) {
      case 'asphalt': this._noise(t, 0.06, 'bandpass', 1300 * r, 1.1, 0.16 * v); this._thump(t, 95 * r, 0.07, 0.1 * v); break;
      case 'tile': this._noise(t, 0.045, 'bandpass', 2600 * r, 2.2, 0.17 * v); this._thump(t, 130 * r, 0.05, 0.08 * v); break;
      case 'grass': this._noise(t, 0.1, 'lowpass', 1100 * r, 0.7, 0.13 * v); this._noise(t + 0.03, 0.08, 'bandpass', 3200 * r, 0.8, 0.03 * v); break;
      case 'sand': this._noise(t, 0.14, 'lowpass', 600 * r, 0.6, 0.15 * v); break;
      case 'floor': this._noise(t, 0.05, 'bandpass', 1700 * r, 3, 0.14 * v); this._thump(t, 150 * r, 0.06, 0.1 * v); break;
      case 'water': this._noise(t, 0.22, 'bandpass', 1000 * r, 0.8, 0.18 * v); break;
    }
  }
  _chirp() {
    const ctx = this.ctx, t = ctx.currentTime, n = 2 + Math.floor(Math.random() * 4), base = 2200 + Math.random() * 1800;
    const pan = ctx.createStereoPanner ? ctx.createStereoPanner() : null; if (pan) pan.pan.value = Math.random() * 1.6 - 0.8;
    for (let i = 0; i < n; i++) {
      const at = t + i * (0.09 + Math.random() * 0.05), o = ctx.createOscillator(), gn = ctx.createGain();
      o.frequency.setValueAtTime(base, at); o.frequency.exponentialRampToValueAtTime(base * (1.25 + Math.random() * 0.4), at + 0.06);
      gn.gain.setValueAtTime(0, at); gn.gain.linearRampToValueAtTime(0.035, at + 0.01); gn.gain.exponentialRampToValueAtTime(0.0005, at + 0.08);
      o.connect(gn); gn.connect(pan || this.out); o.start(at); o.stop(at + 0.1);
    }
    if (pan) pan.connect(this.out);
  }

  update(dt, night) {
    const g = this.g;
    if (!this.ready && !this._init()) return;
    const P = g.player, ctx = this.ctx, t = ctx.currentTime, cam = g.camera;
    // the listener is the camera
    const L = ctx.listener, fw = cam.getWorldDirection(this._fw ||= cam.position.clone());
    if (L.positionX) { L.positionX.value = cam.position.x; L.positionY.value = cam.position.y; L.positionZ.value = cam.position.z; L.forwardX.value = fw.x; L.forwardY.value = fw.y; L.forwardZ.value = fw.z; L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
    else { L.setPosition(cam.position.x, cam.position.y, cam.position.z); L.setOrientation(fw.x, fw.y, fw.z, 0, 1, 0); }
    // where you are
    const x = P.x, z = P.z;
    let indoor = false;
    for (const I of g.interiors?.loaded?.values?.() || []) { const b = I.b; if (Math.abs(x - b.x) < b.w / 2 && Math.abs(z - b.z) < b.d / 2 && P.y < b.h + 0.5) { indoor = true; break; } }
    this._indoor = indoor && !P.vehicle;
    const k = cellKind(Math.floor(x / 100), Math.floor(z / 100));
    const urban = URBANISH.has(k) ? 1 : GREEN.has(k) ? 0.45 : 0.15;
    // the sea: how close the nearest open water is (looked up around you every half second)
    this.seaT = (this.seaT || 0) - dt;
    if (this.seaT <= 0) {
      this.seaT = 0.5; let near = 999;
      if (k === 'Q') near = 0;
      else for (const d of [15, 35, 60, 90]) { for (let a = 0; a < 8; a++) { const qx = x + Math.cos(a * Math.PI / 4) * d, qz = z + Math.sin(a * Math.PI / 4) * d; if (cellKind(Math.floor(qx / 100), Math.floor(qz / 100)) === 'Q') { near = d; break; } } if (near < 999) break; }
      this.seaNear = near;
    }
    const sea = Math.max(0, 1 - this.seaNear / 120);
    const rain = g.env?.w?.rain || 0, hour = g.env?.hour ?? 12, day = hour > 6 && hour < 19.5;
    const height = Math.max(0, P.y - 2) / 60;
    const muffle = this._indoor ? 0.25 : 1;
    const set = (bed, v, f) => { bed.gn.gain.setTargetAtTime(v, t, 0.5); if (f) bed.f.frequency.setTargetAtTime(f, t, 0.5); };
    set(this.city, urban * (day ? 0.075 : 0.045) * muffle);
    set(this.waves, sea * (0.05 + 0.03 * Math.sin(t * 0.45) + 0.02 * Math.sin(t * 0.17)) * muffle);
    set(this.rain, rain * 0.09 * (this._indoor ? 0.3 : 1), this._indoor ? 900 : 1700);
    set(this.wind, (0.008 + (1 - urban) * 0.012 + sea * 0.01 + Math.min(0.05, height * 0.05) + rain * 0.02) * muffle);
    // birds in parks and gardens by day
    this.birdT -= dt;
    if (this.birdT <= 0) { this.birdT = 1.2 + Math.random() * 4; if (day && rain < 0.2 && !this._indoor && GREEN.has(k)) this._chirp(); }
    // footsteps: on each foot strike of the animation (phase 0 and 0.5), or every 0.8 m without the real body
    if (P.state === 'foot' && (P.grounded || P.swimming) && !P.vehicle) {
      const sp = Math.hypot(P.vx || 0, P.vz || 0);
      const surf = this.surfaceAt(x, z), loud = Math.min(1, sp / 6);
      if (P.realBody && P.stepPhase != null) {
        const ph = P.stepPhase, prev = this.lastPhase;
        if (sp > 0.35 && ((prev < 0.5 && ph >= 0.5) || ph < prev)) this.footstep(surf, loud);
        this.lastPhase = ph;
      } else if (sp > 0.35) { this.stepDist += sp * dt; if (this.stepDist > 0.8 + sp * 0.08) { this.stepDist = 0; this.footstep(surf, loud); } }
    }
    // landing
    if (P.landed && P.landed.t !== this.landT) {
      this.landT = P.landed.t; const h = P.landed.k;
      this._thump(t, 70, 0.12 + h * 0.1, 0.18 + h * 0.25); this._noise(t, 0.08 + h * 0.08, 'lowpass', 700, 0.7, 0.12 + h * 0.15);
    }
    // passing cars in 3D: the three nearest moving traffic cars
    const cars = (g.traffic?.cars || []).filter((c) => !c.removed && Math.abs(c.speed || 0) > 1).map((c) => [c, (c.x - cam.position.x) ** 2 + (c.z - cam.position.z) ** 2]).filter((q) => q[1] < 70 * 70).sort((a, b) => a[1] - b[1]).slice(0, 3).map((q) => q[0]);
    this.voices.forEach((V, i) => {
      const c = cars[i];
      if (!c) { V.gn.gain.setTargetAtTime(0, t, 0.3); return; }
      const s = Math.abs(c.speed);
      if (V.pan.positionX) { V.pan.positionX.value = c.x; V.pan.positionY.value = (c.y || 0) + 0.6; V.pan.positionZ.value = c.z; } else V.pan.setPosition(c.x, (c.y || 0) + 0.6, c.z);
      V.o.frequency.setTargetAtTime(38 + s * 2.4, t, 0.2); V.o2.frequency.setTargetAtTime(19 + s * 1.2, t, 0.2);
      V.gn.gain.setTargetAtTime((0.05 + Math.min(0.06, s * 0.004)) * muffle, t, 0.3);
    });
  }
}
