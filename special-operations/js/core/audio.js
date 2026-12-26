// Synthesized sound (no audio files): gunshots built from a sharp crack + body thump + a long desert echo tail that
// arrives later the farther away the shot is (speed of sound), supersonic bullet snaps near you, footsteps per
// surface, radio squelch + band-limited radio voice, wind, helicopter rotor, impacts. 3D panning per source.
export class Audio {
  constructor() { this.ctx = null; this.vol = 0.8; this.listener = { x: 0, y: 0, z: 0, yaw: 0 }; }
  init() {
    if (window.__noAudio) return;   // (headless tests: their audio clock barely moves, sounds never end)
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    const C = this.ctx = new (window.AudioContext || window.webkitAudioContext)();
    this.master = C.createGain(); this.master.gain.value = this.vol;
    const comp = C.createDynamicsCompressor(); comp.threshold.value = -14; comp.ratio.value = 4; comp.attack.value = 0.003; comp.release.value = 0.25;
    this.master.connect(comp).connect(C.destination);
    // everything that happens out in the world goes through one bus: inside a closed vehicle it is muffled
    this.world = C.createGain(); this.worldLP = C.createBiquadFilter(); this.worldLP.type = 'lowpass'; this.worldLP.frequency.value = 20000; this.world.connect(this.worldLP).connect(this.master);
    // a convolution reverb (generated impulse: open desert / courtyards) and a short bright one for rooms
    this.verb = C.createConvolver(); this.verb.buffer = this._impulse(2.8, 2.2);
    this.verbIn = C.createGain(); this.verbIn.gain.value = 0.5; this.verbIn.connect(this.verb).connect(this.master);
    this.verb2 = C.createConvolver(); this.verb2.buffer = this._impulse(0.75, 3.2);
    this.verbIn2 = C.createGain(); this.verbIn2.gain.value = 0; this.verbIn2.connect(this.verb2).connect(this.master);
    this.env = 0;
    this.noise = this._noiseBuf(2);
    this._wind();
  }
  setVolume(v) { this.vol = v; if (this.master) this.master.gain.value = v; }
  _noiseBuf(sec) { const C = this.ctx, b = C.createBuffer(1, C.sampleRate * sec, C.sampleRate), d = b.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1; return b; }
  _impulse(sec, decay) {
    const C = this.ctx, n = C.sampleRate * sec, b = C.createBuffer(2, n, C.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) { const t = i / n; d[i] = (Math.random() * 2 - 1) * Math.pow(1 - t, decay) * (t < 0.02 ? t / 0.02 : 1) * (0.6 + 0.4 * Math.sin(i * 0.0007 + ch)); } }
    return b;
  }
  // a positioned output: air absorbs the highs with distance, then 3D panning, then the world bus
  _pan(x, y, z) {
    const C = this.ctx, p = C.createPanner(); p.panningModel = 'HRTF'; p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = 0.9; p.maxDistance = 3000;
    if (!Number.isFinite(x + y + z)) x = y = z = 0; p.positionX.value = x; p.positionY.value = y; p.positionZ.value = z; p.connect(this.world);
    const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = Math.max(1200, 20000 / (1 + this.dist(x, y, z) / 90)); lp.Q.value = 0.5; lp.connect(p); lp.panner = p;
    return lp;
  }
  // the space around the listener: 0 open desert .. 1 inside a room (short bright echo); muffle: inside a closed vehicle
  setEnv(indoor, muffle) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    this.env = indoor;
    this.verbIn.gain.setTargetAtTime(0.5 * (1 - indoor * 0.6), t, 0.3); this.verbIn2.gain.setTargetAtTime(indoor * 0.85, t, 0.3);
    this.worldLP.frequency.setTargetAtTime(muffle ? 1500 : 20000, t, 0.15);
  }
  // a random factor so no sound is played exactly the same twice
  _r(k = 0.08) { return 1 + (Math.random() * 2 - 1) * k; }
  setListener(x, y, z, yaw) {
    if (!this.ctx || !Number.isFinite(x + y + z + yaw)) return; const L = this.ctx.listener, t = this.ctx.currentTime;
    this.listener = { x, y, z, yaw };
    if (L.positionX) { L.positionX.setValueAtTime(x, t); L.positionY.setValueAtTime(y, t); L.positionZ.setValueAtTime(z, t); L.forwardX.setValueAtTime(-Math.sin(yaw), t); L.forwardY.setValueAtTime(0, t); L.forwardZ.setValueAtTime(-Math.cos(yaw), t); L.upX.setValueAtTime(0, t); L.upY.setValueAtTime(1, t); L.upZ.setValueAtTime(0, t); }
    else { L.setPosition(x, y, z); L.setOrientation(-Math.sin(yaw), 0, -Math.cos(yaw), 0, 1, 0); }
  }
  _src(dur, f0, f1, type = 'bandpass', q = 1) {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.noise; s.playbackRate.value = 1; const f = C.createBiquadFilter(); f.type = type; f.Q.value = q;
    const t = C.currentTime; f.frequency.setValueAtTime(f0, t); f.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    s.connect(f); s.start(t, Math.random()); s.stop(t + dur + 0.05); return f;
  }
  _env(node, t0, a, peak, dur, out) { const g = this.ctx.createGain(); g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(peak, t0 + a); g.gain.exponentialRampToValueAtTime(0.0008, t0 + dur); node.connect(g); g.connect(out); return g; }
  dist(x, y, z) { const L = this.listener; return Math.hypot(x - L.x, y - L.y, z - L.z); }
  // a gunshot at a point (self = your own weapon: dry and loud, centred)
  shot(kind, x, y, z, self = false, suppressed = false) {
    if (!this.ctx) return; const C = this.ctx;
    const d = self ? 0 : this.dist(x, y, z), delay = self ? 0 : d / 343, t0 = C.currentTime + delay;
    // a big firefight: dozens of shots a second would choke the phone's audio (stutter). Your own always sound;
    // the others share a budget - the near ones first, the far ones dropped when it's busy, simplified when far
    if (!self) {
      const now = C.currentTime; if (now - (this._vT || 0) > 0.25) { this._vT = now; this._vN = 0; }
      const n = ++this._vN; if ((n > 6 && d > 80) || (n > 12 && d > 25) || n > 18 || d > 1100) return;
    }
    const thin = !self && d > 220;
    const out = self ? this.master : this._pan(x, y, z);
    const big = { sniper: 1.4, dmr: 1.2, rifle: 1, pistol: 0.7, mg: 1.1 }[kind] || 1, far = Math.min(1, d / 400), R = this._r(0.1);
    const vol = (self ? 0.9 : 1.6) * big * (suppressed ? 0.25 : 1) * this._r(0.08) * (1 + this.env * 0.35);
    // crack (high, lost with distance)
    const C1 = C.createBufferSource(); C1.buffer = this.noise; const hp = C.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = (1400 - far * 1100) * R;
    const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 9000 - far * 7600;
    if (!thin) { C1.connect(hp).connect(lp); this._env(lp, t0, 0.0008, vol * (1 - far * 0.6), 0.09 + big * 0.03, out); C1.start(t0, Math.random()); C1.stop(t0 + 0.3); }
    // body thump
    const o = C.createOscillator(); o.type = 'sine'; o.frequency.setValueAtTime(140 * (1.2 - big * 0.2) * this._r(0.08), t0); o.frequency.exponentialRampToValueAtTime(42, t0 + 0.16);
    this._env(o, t0, 0.001, vol * 0.9, 0.22, out); o.start(t0); o.stop(t0 + 0.3);
    // low noise boom
    const C2 = C.createBufferSource(); C2.buffer = this.noise; const lp2 = C.createBiquadFilter(); lp2.type = 'lowpass'; lp2.frequency.value = 700 - far * 400;
    C2.connect(lp2); this._env(lp2, t0, 0.002, vol * 0.8, 0.35 + big * 0.2, out); C2.start(t0, Math.random()); C2.stop(t0 + 0.8);
    // echo off the terrain / walls: through the reverb
    const send = C.createGain(); send.gain.value = (self ? 0.35 : 0.6) * big * (0.6 + far * 0.8); lp2.connect(send).connect(this.verbIn); send.connect(this.verbIn2);
    // distant rolling echo
    if (big >= 1 && !suppressed && !thin) { const C3 = C.createBufferSource(); C3.buffer = this.noise; const bp = C.createBiquadFilter(); bp.type = 'lowpass'; bp.frequency.value = 500; C3.connect(bp); this._env(bp, t0 + 0.25 + Math.random() * 0.2, 0.08, vol * 0.12, 1.6, this.master); C3.start(t0 + 0.2, Math.random()); C3.stop(t0 + 2.2); }
    // mechanical click for your own weapon
    if (self) { const k = this._src(0.03, 3200, 2000, 'bandpass', 4); this._env(k, t0 + 0.01, 0.001, 0.25, 0.04, this.master); }
  }
  // an explosion: the shot model at a much bigger size, plus a long low rumble
  boom(x, y, z, big = 1) {
    if (!this.ctx) return; const C = this.ctx, d = this.dist(x, y, z), t0 = C.currentTime + d / 343, out = this._pan(x, y, z);
    this.shot('sniper', x, y, z); this.shot('dmr', x + 1, y, z);
    const n = C.createBufferSource(); n.buffer = this.noise; n.loop = true; const lp = C.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 260;
    n.connect(lp); this._env(lp, t0, 0.01, 2.4 * big, 2.4, out); n.start(t0); n.stop(t0 + 3);
    const o = C.createOscillator(); o.frequency.setValueAtTime(70, t0); o.frequency.exponentialRampToValueAtTime(24, t0 + 1.2); this._env(o, t0, 0.005, 1.6 * big, 1.3, out); o.start(t0); o.stop(t0 + 1.5);
  }
  // a bullet passing close by: supersonic snap + whizz
  snap(x, y, z) {
    if (!this.ctx) return; const out = this._pan(x, y, z), t = this.ctx.currentTime;
    const n = this._src(0.05, 4500, 2500, 'highpass', 0.7); this._env(n, t, 0.0005, 1.2, 0.05, out);
    const w = this._src(0.18, 2600, 700, 'bandpass', 6); this._env(w, t, 0.01, 0.4, 0.2, out);
  }
  impact(mat, x, y, z) {
    if (!this.ctx || this.dist(x, y, z) > 120) return; const out = this._pan(x, y, z), t = this.ctx.currentTime;
    if (mat === 'metal') { const o = this.ctx.createOscillator(); o.type = 'triangle'; o.frequency.value = 1800 + Math.random() * 1600; this._env(o, t, 0.001, 0.25, 0.25, out); o.start(t); o.stop(t + 0.3); }
    const f0 = { sand: 900, concrete: 2400, plaster: 1500, wood: 1100, flesh: 500, metal: 3000, cloth: 700 }[mat] || 1500;
    const n = this._src(0.08, f0 * 2, f0, 'bandpass', 1.5); this._env(n, t, 0.001, mat === 'flesh' ? 0.6 : 0.4, 0.1, out);
  }
  // a window shattering: a sharp crack, then tinkling pieces
  glass(x, y, z) {
    if (!this.ctx || this.dist(x, y, z) > 150) return; const out = this._pan(x, y, z), t = this.ctx.currentTime;
    const n = this._src(0.25, 7000, 3500, 'highpass', 0.7); this._env(n, t, 0.001, 0.7, 0.25, out);
    for (let i = 0; i < 9; i++) { const o = this.ctx.createOscillator(); o.type = 'sine'; o.frequency.value = 3500 + Math.random() * 5000; const dt = 0.05 + Math.random() * 0.5; this._env(o, t + dt, 0.001, 0.06 + Math.random() * 0.06, 0.06, out); o.start(t + dt); o.stop(t + dt + 0.1); }
  }
  step(surface, x, y, z, vol = 1, self = false) {
    if (!this.ctx) return; const t = this.ctx.currentTime, out = self ? this.master : this._pan(x, y, z);
    const S = { sand: [700, 300, 0.12, 0.5], concrete: [2400, 900, 0.07, 0.4], wood: [900, 300, 0.08, 0.5], metal: [3000, 1200, 0.1, 0.35], plaster: [1800, 700, 0.07, 0.4] }[surface] || [900, 400, 0.1, 0.45];
    const f = this._r(0.15), v = vol * this._r(0.15) * (self ? 0.35 : 0.8);
    const n = this._src(S[2], S[0] * f, S[1] * f, 'bandpass', 0.9); this._env(n, t, 0.004, S[3] * v * 0.7, S[2], out);
    const n2 = this._src(S[2] * 0.8, S[0] * f * 1.25, S[1] * f, 'bandpass', 1.1); this._env(n2, t + 0.035 + Math.random() * 0.03, 0.003, S[3] * v * 0.55, S[2] * 0.8, out);
    if (surface === 'sand') { const n2 = this._src(0.16, 4000, 2000, 'highpass', 0.5); this._env(n2, t + 0.02, 0.02, 0.05 * vol, 0.16, out); }
    // gear rattle
    if (self && Math.random() < 0.5) { const g = this._src(0.05, 5200, 3800, 'bandpass', 8); this._env(g, t + 0.03, 0.002, 0.05 * vol, 0.05, out); }
  }
  click(f = 2500, v = 0.2, d = 0.03) { if (!this.ctx) return; const n = this._src(d, f, f * 0.7, 'bandpass', 5); this._env(n, this.ctx.currentTime, 0.001, v, d, this.master); }
  // reload sounds: mag out, mag in, bolt
  mech(kind) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const P = { magOut: [[0, 1800, 0.3, 0.05], [0.04, 900, 0.2, 0.08]], magIn: [[0, 1300, 0.35, 0.04], [0.05, 2600, 0.45, 0.03]], bolt: [[0, 2200, 0.4, 0.03], [0.12, 1600, 0.45, 0.04], [0.24, 2800, 0.35, 0.03]], boltSniper: [[0, 1500, 0.35, 0.05], [0.18, 1100, 0.3, 0.06], [0.38, 1700, 0.35, 0.05], [0.55, 2500, 0.4, 0.03]], equip: [[0, 900, 0.2, 0.1], [0.08, 2200, 0.15, 0.04]] }[kind] || [];
    for (const [dt, f, v, d] of P) { const n = this._src(d, f, f * 0.6, 'bandpass', 3); this._env(n, t + dt, 0.001, v, d, this.master); }
  }
  // radio: squelch in and out around a message
  squelch(out = false) {
    if (!this.ctx) return; const t = this.ctx.currentTime;
    const n = this._src(out ? 0.12 : 0.08, 3000, 2600, 'bandpass', 1.2); this._env(n, t, 0.002, 0.12, out ? 0.12 : 0.08, this.master);
    const o = this.ctx.createOscillator(); o.frequency.value = out ? 1200 : 1600; this._env(o, t, 0.002, 0.05, 0.06, this.master); o.start(t); o.stop(t + 0.08);
  }
  // radio voice: speech synthesis (if the browser has a Hebrew voice) - the subtitles carry the words either way
  say(text, voiceIdx = 0, rate = 1.05, pitch = 1) {
    if (!this.voiceOn || !window.speechSynthesis) return;
    const vs = speechSynthesis.getVoices(), he = vs.filter((v) => /^he|iw/i.test(v.lang));
    if (!he.length) return;
    const u = new SpeechSynthesisUtterance(text); u.voice = he[voiceIdx % he.length]; u.lang = u.voice.lang; u.rate = rate; u.pitch = pitch; u.volume = Math.min(1, this.vol * 1.2);
    speechSynthesis.speak(u);
  }
  _wind() {
    const C = this.ctx, s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 380; const g = C.createGain(); g.gain.value = 0.05;
    const lfo = C.createOscillator(); lfo.frequency.value = 0.09; const lg = C.createGain(); lg.gain.value = 220; lfo.connect(lg).connect(f.frequency); lfo.start();
    s.connect(f).connect(g).connect(this.master); s.start(); this.windGain = g;
  }
  // a looping engine / rotor sound, positioned (returns a handle with set(x,y,z,level))
  loop(kind) {
    if (!this.ctx) return { set() {}, stop() {} };
    const C = this.ctx, out = this._pan(0, 0, 0), g = C.createGain(); g.gain.value = 0; g.connect(out);
    const nodes = [];
    if (kind === 'rotor') {
      const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 300;
      const am = C.createGain(); const lfo = C.createOscillator(); lfo.frequency.value = 18; const lg = C.createGain(); lg.gain.value = 0.5; am.gain.value = 0.6; lfo.connect(lg).connect(am.gain);
      s.connect(f).connect(am).connect(g); s.start(); lfo.start(); nodes.push(s, lfo);
      const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 90; const of = C.createBiquadFilter(); of.type = 'lowpass'; of.frequency.value = 400; const og = C.createGain(); og.gain.value = 0.08; o.connect(of).connect(og).connect(g); o.start(); nodes.push(o);
    } else {
      const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 55; const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 260; o.connect(f).connect(g); o.start(); nodes.push(o);
    }
    return { set: (x, y, z, lv) => { if (!Number.isFinite(x + y + z + lv)) return; const t = C.currentTime, P = out.panner; P.positionX.setValueAtTime(x, t); P.positionY.setValueAtTime(y, t); P.positionZ.setValueAtTime(z, t); g.gain.setTargetAtTime(lv, t, 0.2); }, stop: () => { for (const n of nodes) try { n.stop(); } catch (e) { } g.disconnect(); } };
  }
  // ---------------------------------------------------------------------------------------------- interface
  // clicks for buttons and menus: short, tactile, each kind its own; tiny random detune so they never feel canned
  ui(kind = 'click') {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, r = this._r(0.04), out = this.master;
    const tone = (f, t0, d, v, type = 'sine', f1) => { const o = C.createOscillator(); o.type = type; o.frequency.setValueAtTime(f * r, t0); if (f1) o.frequency.exponentialRampToValueAtTime(f1 * r, t0 + d); this._env(o, t0, 0.003, v, d, out); o.start(t0); o.stop(t0 + d + 0.05); };
    const tick = (f, t0, v, d = 0.025) => { const n = this._src(d, f * r, f * 0.7 * r, 'bandpass', 3); this._env(n, t0, 0.0008, v, d, out); };
    switch (kind) {
      case 'click': tick(3200, t, 0.22); tone(1400, t, 0.03, 0.05); break;
      case 'select': tick(2600, t, 0.18); tone(880, t, 0.06, 0.06); tone(1320, t + 0.05, 0.08, 0.05); break;
      case 'back': tick(2200, t, 0.16); tone(1100, t, 0.06, 0.05); tone(740, t + 0.05, 0.08, 0.05); break;
      case 'start': tone(110, t, 0.35, 0.3, 'sine', 70); tick(1800, t, 0.3, 0.05); tick(3400, t + 0.08, 0.25); tone(660, t + 0.1, 0.25, 0.06, 'triangle', 990); break;
      case 'equip': this.mech('equip'); tick(4200, t + 0.12, 0.12, 0.04); break;
      case 'toggle': tick(2900, t, 0.2, 0.02); tick(1900, t + 0.04, 0.14, 0.02); break;
      case 'btn': tick(2600, t, 0.08, 0.018); break;
      case 'order': this.squelch(false); tick(1500, t + 0.02, 0.12, 0.04); break;
      case 'objective': tone(660, t, 0.18, 0.07); tone(990, t + 0.14, 0.3, 0.07); tone(1320, t + 0.28, 0.35, 0.04); break;
      case 'away': tone(520, t, 0.16, 0.05, 'triangle'); tone(390, t + 0.16, 0.22, 0.05, 'triangle'); break;
      case 'error': tone(180, t, 0.18, 0.12, 'square'); break;
    }
  }
  // the hiss and crackle of the radio while someone talks
  radioBed(dur) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, s = C.createBufferSource(); s.buffer = this.noise; s.loop = true;
    const f = C.createBiquadFilter(); f.type = 'bandpass'; f.frequency.value = 2200; f.Q.value = 0.8; const g = C.createGain(); g.gain.value = 0;
    s.connect(f).connect(g).connect(this.master); s.start(t, Math.random()); s.stop(t + dur + 0.2);
    g.gain.setTargetAtTime(0.018, t, 0.03); g.gain.setTargetAtTime(0, t + dur, 0.05);
    for (let k = 0.2; k < dur; k += 0.15 + Math.random() * 0.5) g.gain.setValueAtTime(0.018 + Math.random() * 0.03, t + k);
  }
  // ---------------------------------------------------------------------------------------------- vehicles
  door(open, x, y, z) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, out = this._pan(x, y + 1, z), r = this._r(0.06);
    if (open) { const k = this._src(0.03, 2600 * r, 1800, 'bandpass', 4); this._env(k, t, 0.001, 0.4, 0.03, out); const c = this._src(0.22, 900 * r, 1400, 'bandpass', 6); this._env(c, t + 0.04, 0.04, 0.12, 0.22, out); }
    else { const o = C.createOscillator(); o.frequency.setValueAtTime(95 * r, t); o.frequency.exponentialRampToValueAtTime(45, t + 0.12); this._env(o, t, 0.002, 0.7, 0.16, out); o.start(t); o.stop(t + 0.2); const n = this._src(0.08, 500 * r, 200, 'lowpass', 1); this._env(n, t, 0.001, 0.5, 0.09, out); const k = this._src(0.025, 3000 * r, 2000, 'bandpass', 4); this._env(k, t + 0.01, 0.001, 0.3, 0.025, out); }
  }
  starter(x, y, z, diesel) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, out = this._pan(x, y + 0.8, z);
    for (let i = 0; i < 8; i++) { const n = this._src(0.06, (diesel ? 500 : 800) * this._r(0.1), 300, 'lowpass', 1); this._env(n, t + i * 0.085, 0.004, 0.35, 0.07, out); }
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.setValueAtTime(150, t); o.frequency.linearRampToValueAtTime(220, t + 0.7); const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 600; o.connect(f); this._env(f, t, 0.02, 0.08, 0.75, out); o.start(t); o.stop(t + 0.8);
  }
  horn(x, y, z, type) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, out = this._pan(x, y, z), f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2200; f.connect(out);
    const fr = type === 'mrap' ? [300, 375] : type === 'police' ? [440, 554] : [400, 500];
    for (const fq of fr) { const o = C.createOscillator(); o.type = 'square'; o.frequency.value = fq; const g = C.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.12, t + 0.02); g.gain.setValueAtTime(0.12, t + 0.45); g.gain.linearRampToValueAtTime(0, t + 0.5); o.connect(g).connect(f); o.start(t); o.stop(t + 0.55); }
  }
  thud(x, y, z, k = 0.5) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, out = this._pan(x, y, z);
    const o = C.createOscillator(); o.frequency.setValueAtTime(70 * this._r(0.1), t); o.frequency.exponentialRampToValueAtTime(35, t + 0.2); this._env(o, t, 0.002, 0.9 * k, 0.25, out); o.start(t); o.stop(t + 0.3);
    const n = this._src(0.15, 600, 150, 'lowpass', 1); this._env(n, t, 0.002, 0.6 * k, 0.15, out);
    const s = this._src(0.12, 3000, 1500, 'bandpass', 2); this._env(s, t + 0.01, 0.002, 0.15 * k, 0.12, out);
  }
  crash(x, y, z, k = 0.6) {
    if (!this.ctx) return; const C = this.ctx, t = C.currentTime, out = this._pan(x, y, z);
    this.thud(x, y, z, k);
    const n = this._src(0.45, 1800, 300, 'lowpass', 0.7); this._env(n, t, 0.003, 1.2 * k, 0.45, out);
    for (let i = 0; i < 4; i++) { const o = C.createOscillator(); o.type = 'triangle'; o.frequency.value = 500 + Math.random() * 1400; this._env(o, t + Math.random() * 0.05, 0.002, 0.08 * k, 0.4 + Math.random() * 0.4, out); o.start(t); o.stop(t + 0.9); }
    if (k > 0.5) for (let i = 0; i < 6; i++) { const o = C.createOscillator(); o.frequency.value = 4000 + Math.random() * 4000; this._env(o, t + 0.03 + Math.random() * 0.3, 0.001, 0.04, 0.08, out); o.start(t); o.stop(t + 0.5); }
  }
  // a running engine / rotor: returns a handle with set(x, y, z, state) and stop()
  engine(kind, cyl = 4) {
    if (!this.ctx) return null;
    const C = this.ctx, t0 = C.currentTime, nodes = [];
    const ext = C.createGain(); ext.gain.value = 0; const outP = this._pan(0, 0, 0); ext.connect(outP);
    const intG = C.createGain(); intG.gain.value = 0; const intLP = C.createBiquadFilter(); intLP.type = 'lowpass'; intLP.frequency.value = 1200; intG.connect(intLP).connect(this.master);
    const mix = C.createGain(); mix.connect(ext); mix.connect(intG);
    const osc = (type, f) => { const o = C.createOscillator(); o.type = type; o.frequency.value = f; o.start(t0); nodes.push(o); return o; };
    const noise = () => { const s = C.createBufferSource(); s.buffer = this.noise; s.loop = true; s.start(t0, Math.random() * 1.5); nodes.push(s); return s; };
    const filt = (type, f, q = 1) => { const b = C.createBiquadFilter(); b.type = type; b.frequency.value = f; b.Q.value = q; return b; };
    const gain = (v) => { const g = C.createGain(); g.gain.value = v; return g; };
    const H = { kind };
    if (kind === 'heli') {
      // blade slap: filtered noise gated by a sharp pulse at the blade-pass rate, a low thump with it, turbine whine
      const lfo = osc('square', 20), sh = C.createWaveShaper(); const cv = new Float32Array(256); for (let i = 0; i < 256; i++) { const x = i / 127.5 - 1; cv[i] = x > 0.6 ? 1 : 0; } sh.curve = cv; lfo.connect(sh);
      const slapG = gain(0), slapLv = gain(0); sh.connect(slapG.gain); noise().connect(filt('lowpass', 900, 0.7)).connect(slapG).connect(slapLv).connect(mix);
      const th = osc('sine', 48), thG = gain(0), thLv = gain(0); sh.connect(thG.gain); th.connect(thG).connect(thLv).connect(mix);
      const wh = osc('sine', 5200), whG = gain(0); wh.connect(whG).connect(mix); const wh2 = osc('sine', 7600); wh2.connect(whG);
      const tr = osc('sawtooth', 110), trF = filt('lowpass', 500), trG = gain(0); tr.connect(trF).connect(trG).connect(mix);
      const wind = noise(), wF = filt('bandpass', 700, 0.5), wG = gain(0); wind.connect(wF).connect(wG).connect(mix);
      H.set = (st) => { const t = C.currentTime, r = st.rpm; lfo.frequency.setTargetAtTime(Math.max(1, 22 * r), t, 0.2); th.frequency.setTargetAtTime(30 + 25 * r, t, 0.2); wh.frequency.setTargetAtTime(2400 + 3200 * r, t, 0.3); wh2.frequency.setTargetAtTime(3600 + 4400 * r, t, 0.3); tr.frequency.setTargetAtTime(30 + 90 * r, t, 0.2);
        slapLv.gain.setTargetAtTime(r * r * (0.5 + st.load * 0.35), t, 0.2); thLv.gain.setTargetAtTime(r * 0.45, t, 0.2);
        H.lv = { wh: r * 0.03, tr: r * 0.05, wind: Math.min(0.25, (st.speed / 60) ** 2 * 0.25) }; whG.gain.setTargetAtTime(H.lv.wh, t, 0.2); trG.gain.setTargetAtTime(H.lv.tr, t, 0.2); wG.gain.setTargetAtTime(H.lv.wind, t, 0.3); };
    } else {
      // piston engine: firing-rate oscillators through a soft clipper and a tone filter, pulsed at the firing rate;
      // intake roar with load, tyres on the ground and wind with speed
      const o1 = osc('sawtooth', 30), o2 = osc('square', 15), o3 = osc('sawtooth', 60); o3.detune.value = 7;
      const g2 = gain(0.35), g3 = gain(0.25), pre = gain(1); o1.connect(pre); o2.connect(g2).connect(pre); o3.connect(g3).connect(pre);
      const sh = C.createWaveShaper(); const cv = new Float32Array(512); for (let i = 0; i < 512; i++) { const x = i / 255.5 - 1; cv[i] = Math.tanh(x * 2.2); } sh.curve = cv;
      const tone = filt('lowpass', 400, 0.9), am = gain(0.8), amL = osc('sine', 15), amD = gain(0.25); amL.connect(amD).connect(am.gain);
      const lvl = gain(0); pre.connect(sh).connect(tone).connect(am).connect(lvl).connect(mix);
      const intake = noise(), iF = filt('bandpass', 900, 1.2), iG = gain(0); intake.connect(iF).connect(iG).connect(mix);
      const road = noise(), rF = filt('lowpass', 400, 0.7), rG = gain(0); road.connect(rF).connect(rG).connect(mix);
      const wind = noise(), wF = filt('bandpass', 1100, 0.5), wG = gain(0); wind.connect(wF).connect(wG).connect(mix);
      let clat = null; if (kind === 'diesel') { const cn = noise(), cF = filt('highpass', 2500, 0.7), cG = gain(0); cn.connect(cF).connect(cG).connect(mix); amD.connect(cG.gain); clat = cG; }
      H.set = (st) => {
        const t = C.currentTime, rpm = kind === 'plane' ? 700 + st.rpm * 1900 : st.rpm, f = Math.max(5, rpm / 60 * (kind === 'plane' ? 2 : cyl / 2));
        o1.frequency.setTargetAtTime(f, t, 0.05); o2.frequency.setTargetAtTime(f / 2, t, 0.05); o3.frequency.setTargetAtTime(f * 2, t, 0.05); amL.frequency.setTargetAtTime(f / (kind === 'plane' ? 1 : 2), t, 0.05);
        const k = st.k, ld = st.load, on = rpm > 60 ? 1 : 0;
        tone.frequency.setTargetAtTime((kind === 'diesel' ? 200 : 260) + k * 1600 + ld * 700, t, 0.08);
        lvl.gain.setTargetAtTime(on * (0.14 + k * 0.22 + ld * 0.1) * (kind === 'plane' ? 1.3 : 1), t, 0.08);
        iG.gain.setTargetAtTime(on * ld * k * 0.07, t, 0.1); iF.frequency.setTargetAtTime(500 + k * 1500, t, 0.1);
        rG.gain.setTargetAtTime(kind === 'plane' ? 0 : Math.min(0.22, st.speed * 0.008), t, 0.1); rF.frequency.setTargetAtTime(250 + st.speed * 15, t, 0.1);
        wG.gain.setTargetAtTime(Math.min(0.3, (st.speed / (kind === 'plane' ? 70 : 40)) ** 2 * 0.25), t, 0.2);
        if (clat) clat.gain.setTargetAtTime(on * 0.03 * (0.5 + k), t, 0.1);
      };
    }
    let dead = false;
    return {
      set: (x, y, z, st) => {
        if (dead || !Number.isFinite(x + y + z)) return; const t = C.currentTime, P = outP.panner;
        P.positionX.setValueAtTime(x, t); P.positionY.setValueAtTime(y, t); P.positionZ.setValueAtTime(z, t);
        outP.frequency.setTargetAtTime(Math.max(1200, 20000 / (1 + this.dist(x, y, z) / 90)), t, 0.2);
        H.set(st);
        const loud = kind === 'heli' ? 1.6 : kind === 'plane' ? 1.3 : kind === 'diesel' ? 1.25 : 1;
        ext.gain.setTargetAtTime((st.inside ? 0.12 : 1) * loud, t, 0.15); intG.gain.setTargetAtTime(st.inside ? loud * 1.1 : 0, t, 0.15);
        intLP.frequency.setTargetAtTime(st.closed ? 900 : 2600, t, 0.2);
      },
      stop: () => { if (dead) return; dead = true; const t = C.currentTime; ext.gain.setTargetAtTime(0, t, 0.1); intG.gain.setTargetAtTime(0, t, 0.1); for (const n of nodes) try { n.stop(t + 0.5); } catch (e) { } setTimeout(() => { try { mix.disconnect(); ext.disconnect(); intG.disconnect(); } catch (e) { } }, 700); },
    };
  }
  // police siren (wail): a sweeping tone; heard inside muffled
  siren() {
    if (!this.ctx) return null; const C = this.ctx, t = C.currentTime;
    const o = C.createOscillator(); o.type = 'sawtooth'; o.frequency.value = 950; const lfo = C.createOscillator(); lfo.type = 'triangle'; lfo.frequency.value = 0.23; const lg = C.createGain(); lg.gain.value = 420; lfo.connect(lg).connect(o.frequency);
    const f = C.createBiquadFilter(); f.type = 'lowpass'; f.frequency.value = 2600; const g = C.createGain(); g.gain.value = 0; o.connect(f).connect(g);
    const outP = this._pan(0, 0, 0); const ext = C.createGain(); ext.gain.value = 0; g.connect(ext).connect(outP); const ins = C.createGain(); ins.gain.value = 0; const il = C.createBiquadFilter(); il.type = 'lowpass'; il.frequency.value = 1400; g.connect(ins).connect(il).connect(this.master);
    o.start(t); lfo.start(t); g.gain.setTargetAtTime(0.11, t, 0.05);
    let dead = false;
    return { set: (x, y, z, inside) => { if (dead) return; const tt = C.currentTime, P = outP.panner; P.positionX.setValueAtTime(x, tt); P.positionY.setValueAtTime(y, tt); P.positionZ.setValueAtTime(z, tt); ext.gain.setTargetAtTime(inside ? 0.1 : 1.4, tt, 0.1); ins.gain.setTargetAtTime(inside ? 0.6 : 0, tt, 0.1); },
      stop: () => { if (dead) return; dead = true; const tt = C.currentTime; g.gain.setTargetAtTime(0, tt, 0.05); o.stop(tt + 0.3); lfo.stop(tt + 0.3); } };
  }
  hit() { if (!this.ctx) return; const o = this.ctx.createOscillator(), t = this.ctx.currentTime; o.frequency.value = 1900; this._env(o, t, 0.001, 0.06, 0.05, this.master); o.start(t); o.stop(t + 0.06); }
  hurt() { if (!this.ctx) return; const n = this._src(0.25, 300, 120, 'lowpass', 1); this._env(n, this.ctx.currentTime, 0.005, 0.6, 0.25, this.master); }
  heartbeat(v) { if (!this.ctx || !(v > 0)) return; const t = this.ctx.currentTime; for (const d of [0, 0.22]) { const o = this.ctx.createOscillator(); o.frequency.setValueAtTime(70, t + d); o.frequency.exponentialRampToValueAtTime(40, t + d + 0.12); this._env(o, t + d, 0.01, 0.4 * v, 0.15, this.master); o.start(t + d); o.stop(t + d + 0.2); } }
}
