// Procedural sound: every sound in the game is synthesized live with the Web Audio API (no recorded files needed):
// ambience (wind, lake shore, waterfall, birds by day, crickets by night, rain), 3D positioned effects for each element,
// footsteps by surface, UI sounds, and generative background music that becomes more intense in combat.
import { clamp, rand, pick } from './util.js';

export class Audio {
  constructor() {
    this.ctx = null; this.ready = false;
    this.vol = { master: 0.8, music: 0.5, sfx: 0.9, amb: 0.7 };
    this.combat = 0;
  }
  // browsers only allow audio after a user gesture
  start() {
    if (this.ctx) { this.ctx.resume?.(); return; }
    const AC = window.AudioContext || window.webkitAudioContext; if (!AC) return;
    const c = this.ctx = new AC();
    this.master = c.createGain(); this.master.connect(c.destination);
    this.comp = c.createDynamicsCompressor(); this.comp.threshold.value = -14; this.comp.ratio.value = 4; this.comp.connect(this.master);
    this.sfx = c.createGain(); this.sfx.connect(this.comp);
    this.music = c.createGain(); this.music.connect(this.comp);
    this.amb = c.createGain(); this.amb.connect(this.comp);
    this.reverb = c.createConvolver(); this.reverb.buffer = this._impulse(3.2, 2.4);
    this.revSend = c.createGain(); this.revSend.gain.value = 0.35; this.revSend.connect(this.reverb); this.reverb.connect(this.comp);
    this.white = this._noise('white'); this.pink = this._noise('pink'); this.brown = this._noise('brown');
    this.applyVolumes();
    this._ambience();
    this._musicInit();
    this.ready = true;
    // the iPhone stops the game's sound by itself (a call, another app, the screen locked, a voice clip starting) and
    // it never came back: every touch, and coming back to the game, starts it again
    const wake = () => { if (this.ctx && this.ctx.state !== 'running' && !document.hidden) { try { this.ctx.resume(); } catch (e) { /* */ } } };
    for (const ev of ['pointerdown', 'touchend', 'click', 'keydown']) addEventListener(ev, wake, { capture: true, passive: true });
    document.addEventListener('visibilitychange', wake); addEventListener('focus', wake); addEventListener('pageshow', wake);
    c.onstatechange = () => { if (c.state !== 'running') setTimeout(wake, 300); };
  }
  applyVolumes() {
    if (!this.ctx) return;
    this.master.gain.value = this.vol.master; this.music.gain.value = this.vol.music * 0.55;
    this.sfx.gain.value = this.vol.sfx; this.amb.gain.value = this.vol.amb;
  }
  _impulse(sec, decay) {
    const c = this.ctx, n = c.sampleRate * sec, b = c.createBuffer(2, n, c.sampleRate);
    for (let ch = 0; ch < 2; ch++) { const d = b.getChannelData(ch); for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, decay); }
    return b;
  }
  _noise(kind) {
    const c = this.ctx, n = c.sampleRate * 3, b = c.createBuffer(1, n, c.sampleRate), d = b.getChannelData(0);
    let b0 = 0, b1 = 0, b2 = 0, b3 = 0, b4 = 0, b5 = 0, b6 = 0, last = 0;
    for (let i = 0; i < n; i++) {
      const w = Math.random() * 2 - 1;
      if (kind === 'white') d[i] = w;
      else if (kind === 'pink') { b0 = 0.99886 * b0 + w * 0.0555179; b1 = 0.99332 * b1 + w * 0.0750759; b2 = 0.969 * b2 + w * 0.153852; b3 = 0.8665 * b3 + w * 0.3104856; b4 = 0.55 * b4 + w * 0.5329522; b5 = -0.7616 * b5 - w * 0.016898; d[i] = (b0 + b1 + b2 + b3 + b4 + b5 + b6 + w * 0.5362) * 0.11; b6 = w * 0.115926; }
      else { last = (last + 0.02 * w) / 1.02; d[i] = last * 3.5; }
    }
    return b;
  }
  _loop(buf, dest) { const s = this.ctx.createBufferSource(); s.buffer = buf; s.loop = true; s.loopStart = Math.random(); s.connect(dest); s.start(0, Math.random() * 2); return s; }
  _ambience() {
    const c = this.ctx;
    const mk = (buf, type, f, q) => { const g = c.createGain(); g.gain.value = 0; const flt = c.createBiquadFilter(); flt.type = type; flt.frequency.value = f; flt.Q.value = q; this._loop(buf, flt); flt.connect(g); g.connect(this.amb); return { g, flt }; };
    this.windA = mk(this.brown, 'bandpass', 420, 0.6);
    this.windB = mk(this.pink, 'bandpass', 1400, 1.4);
    this.shore = mk(this.pink, 'lowpass', 900, 0.4);
    this.fall = mk(this.white, 'lowpass', 2400, 0.3);
    this.rain = mk(this.white, 'highpass', 2600, 0.2);
    this.fireLoop = mk(this.brown, 'lowpass', 300, 0.8);
    this.nextBird = 2; this.nextCricket = 1; this.t = 0;
  }
  // called every frame with what the listener hears around them
  update(dt, env, cam) {
    if (!this.ready) return;
    const c = this.ctx, now = c.currentTime; this.t += dt;
    const L = c.listener;
    if (cam) {
      const p = cam.position, f = cam.getWorldDirection(this._f || (this._f = cam.position.clone()));
      if (L.positionX) { L.positionX.setTargetAtTime(p.x, now, 0.05); L.positionY.setTargetAtTime(p.y, now, 0.05); L.positionZ.setTargetAtTime(p.z, now, 0.05); L.forwardX.setTargetAtTime(f.x, now, 0.05); L.forwardY.setTargetAtTime(f.y, now, 0.05); L.forwardZ.setTargetAtTime(f.z, now, 0.05); L.upX.value = 0; L.upY.value = 1; L.upZ.value = 0; }
      else { L.setPosition(p.x, p.y, p.z); L.setOrientation(f.x, f.y, f.z, 0, 1, 0); }
    }
    const mu = this.muffle ? 0.12 : 1;   // under water: the storm above is only a far murmur
    const set = (n, v, tc = 0.4) => n.g.gain.setTargetAtTime(v * mu, now, tc);
    const gust = 0.5 + 0.5 * Math.sin(this.t * 0.31) * Math.sin(this.t * 0.17 + 1);
    set(this.windA, (0.05 + env.wind * 0.18 + env.altitude * 0.004) * (0.6 + gust * 0.6));
    this.windB.flt.frequency.setTargetAtTime(900 + gust * 900 + env.speed * 40, now, 0.3);
    set(this.windB, (0.01 + env.wind * 0.05 + Math.min(env.speed, 20) * 0.006) * (0.4 + gust));
    set(this.shore, clamp(1 - env.waterDist / 40, 0, 1) * 0.09);
    set(this.fall, clamp(1 - env.fallDist / 110, 0, 1) ** 2 * 0.5);
    set(this.rain, env.rain * 0.1, 1.2);   // heard, but soft (it was tiring)
    set(this.fireLoop, clamp(env.fire, 0, 1) * 0.35, 0.2);
    // birds by day, crickets by night
    this.nextBird -= dt;
    if (this.nextBird < 0) { this.nextBird = rand(1.5, 6) / Math.max(0.2, env.day); if (env.day > 0.35 && env.rain < 0.5) this._bird(); }
    this.nextCricket -= dt;
    if (this.nextCricket < 0) { this.nextCricket = rand(0.4, 1.6); if (env.day < 0.25) this._cricket(); }
    // music
    this.combat += ((env.combat ? 1 : 0) - this.combat) * Math.min(1, dt * 0.6);
    this._musicTick(dt, env);
  }
  _bird() {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), p = this._pan(rand(-1, 1));
    const base = rand(2200, 4200), n = (rand(2, 6)) | 0;
    o.type = 'sine'; g.gain.value = 0;
    for (let i = 0; i < n; i++) {
      const s = t + i * rand(0.08, 0.16);
      o.frequency.setValueAtTime(base * rand(0.9, 1.1), s); o.frequency.exponentialRampToValueAtTime(base * rand(1.2, 1.6), s + 0.06);
      g.gain.setValueAtTime(0, s); g.gain.linearRampToValueAtTime(0.03, s + 0.015); g.gain.linearRampToValueAtTime(0, s + 0.07);
    }
    o.connect(g); g.connect(p); p.connect(this.amb); g.connect(this.revSend); o.start(t); o.stop(t + n * 0.2 + 0.2);
  }
  _cricket() {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), g = c.createGain(), p = this._pan(rand(-1, 1));
    o.frequency.value = rand(4200, 4800); g.gain.value = 0;
    for (let i = 0; i < 4; i++) { const s = t + i * 0.05; g.gain.setValueAtTime(0.012, s); g.gain.setValueAtTime(0, s + 0.025); }
    o.connect(g); g.connect(p); p.connect(this.amb); o.start(t); o.stop(t + 0.3);
  }
  _pan(v) { const p = this.ctx.createStereoPanner ? this.ctx.createStereoPanner() : this.ctx.createGain(); if (p.pan) p.pan.value = v; return p; }
  // a 3D positioned output node (sound coming from a place in the world)
  _at(pos) {
    if (!pos) return this.sfx;
    const p = this.ctx.createPanner(); p.panningModel = 'equalpower';   // (HRTF costs far more per sound on phones)
    p.distanceModel = 'inverse'; p.refDistance = 4; p.rolloffFactor = 1.1; p.maxDistance = 300;
    if (p.positionX) { p.positionX.value = pos.x; p.positionY.value = pos.y; p.positionZ.value = pos.z; } else p.setPosition(pos.x, pos.y, pos.z);
    p.connect(this.sfx); p.connect(this.revSend); return p;
  }
  // at most ~40 short sounds alive at once: fast tapping used to start hundreds of audio nodes in a few seconds, and an
  // iPhone's sound engine gave up under them - after that the game was silent (a sound past the limit is just skipped)
  _room() { if ((this._live || 0) > 40) return false; this._live = (this._live || 0) + 1; this._freed ||= () => { this._live = Math.max(0, this._live - 1); }; return true; }
  // a crowd cheering far off: a swell of voices (noise shaped like many throats) with shouts rising through it
  cheer(dur = 4) {
    if (!this.ctx) return; try {
      this._burst(this.pink, { type: 'bandpass', f: 900, f2: 1300, q: 0.7, dur, vol: 0.32, attack: 0.6 });
      this._burst(this.pink, { type: 'bandpass', f: 2200, f2: 1800, q: 1.2, dur: dur * 0.8, vol: 0.14, attack: 0.4, delay: 0.3 });
      for (let i = 0; i < 14; i++) { const f = 230 + Math.random() * 260; this._tone({ type: 'sawtooth', f, f2: f * (1.2 + Math.random() * 0.3), dur: 0.35 + Math.random() * 0.4, vol: 0.018, attack: 0.05, delay: Math.random() * dur * 0.8 }); }
    } catch (e) { /* quiet */ } }
  _burst(buf, { type = 'lowpass', f = 1000, f2 = null, q = 1, dur = 0.3, vol = 0.5, attack = 0.005, pos = null, rate = 1, delay = 0 }) {
    if (!this._room()) return;
    const c = this.ctx, t = c.currentTime + delay, s = c.createBufferSource(), flt = c.createBiquadFilter(), g = c.createGain();
    s.buffer = buf; s.playbackRate.value = rate; flt.type = type; flt.frequency.setValueAtTime(f, t); flt.Q.value = q;
    if (f2) flt.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    s.onended = this._freed; s.connect(flt); flt.connect(g); g.connect(this._at(pos)); s.start(t, Math.random() * 2); s.stop(t + dur + 0.05);
  }
  _tone({ type = 'sine', f = 440, f2 = null, dur = 0.3, vol = 0.2, pos = null, attack = 0.01, delay = 0 }) {
    if (!this._room()) return;
    const c = this.ctx, t = c.currentTime + delay, o = c.createOscillator(), g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f, t); if (f2) o.frequency.exponentialRampToValueAtTime(f2, t + dur);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0008, t + dur);
    o.onended = this._freed; o.connect(g); g.connect(this._at(pos)); o.start(t); o.stop(t + dur + 0.05);
  }
  // fire's crackle: tiny sharp pops scattered over a stretch of time
  _crackle(pos, n, span, vol) { for (let i = 0; i < n; i++) this._burst(this.white, { type: 'highpass', f: rand(2500, 5500), dur: rand(0.015, 0.05), vol: vol * rand(0.4, 1), attack: 0.002, delay: Math.random() * span, pos }); }
  // breaking stone: short knocks and cracks of different pitch
  _stones(pos, n, span, vol) { for (let i = 0; i < n; i++) this._burst(this.white, { type: 'bandpass', f: rand(600, 2600), q: rand(2, 6), dur: rand(0.04, 0.12), vol: vol * rand(0.5, 1), attack: 0.002, delay: Math.random() * span, pos }); }
  _bubbles(pos, n, vol) { for (let i = 0; i < n; i++) this._tone({ type: 'sine', f: 300 + Math.random() * 500, f2: 800 + Math.random() * 800, dur: 0.06 + Math.random() * 0.05, vol, delay: 0.05 + Math.random() * 0.4, pos }); }
  // a great bison's bellow: a deep, rough, chesty moan (two voices a fifth apart, the pitch climbing then sagging),
  // the throat "growl" from a fast tremble of the volume, the mouth shaping it through two formants, and breath behind it
  _bellow(pos, k = 1, dur = 2.4) {
    const c = this.ctx, t = c.currentTime, out = c.createGain(); out.gain.value = 1; out.connect(this._at(pos));
    const env = c.createGain(); env.gain.setValueAtTime(0, t); env.gain.linearRampToValueAtTime(0.32 * k, t + 0.35); env.gain.setValueAtTime(0.32 * k, t + dur * 0.55); env.gain.exponentialRampToValueAtTime(0.001, t + dur);
    const growl = c.createGain(); growl.gain.value = 0.65; const lfo = c.createOscillator(), lfoG = c.createGain(); lfo.frequency.setValueAtTime(19, t); lfo.frequency.linearRampToValueAtTime(26, t + dur); lfoG.gain.value = 0.35; lfo.connect(lfoG); lfoG.connect(growl.gain);
    const f1 = c.createBiquadFilter(); f1.type = 'bandpass'; f1.frequency.setValueAtTime(320, t); f1.frequency.linearRampToValueAtTime(520, t + dur * 0.4); f1.frequency.linearRampToValueAtTime(300, t + dur); f1.Q.value = 2.2;
    const f2 = c.createBiquadFilter(); f2.type = 'bandpass'; f2.frequency.setValueAtTime(900, t); f2.frequency.linearRampToValueAtTime(1150, t + dur * 0.4); f2.frequency.linearRampToValueAtTime(800, t + dur); f2.Q.value = 3;
    const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1800;
    const mix = c.createGain(); mix.gain.value = 1;
    for (const [mul, type, vol] of [[1, 'sawtooth', 0.9], [1.5, 'sawtooth', 0.35], [0.5, 'triangle', 0.7], [2.02, 'sawtooth', 0.5], [3.05, 'sawtooth', 0.3]]) {
      const o = c.createOscillator(), g = c.createGain(); o.type = type; g.gain.value = vol;
      o.frequency.setValueAtTime(62 * mul, t); o.frequency.exponentialRampToValueAtTime(96 * mul, t + dur * 0.35); o.frequency.exponentialRampToValueAtTime(70 * mul, t + dur * 0.8); o.frequency.exponentialRampToValueAtTime(52 * mul, t + dur);
      const vib = c.createOscillator(), vg = c.createGain(); vib.frequency.value = 5.5; vg.gain.value = 2.2 * mul; vib.connect(vg); vg.connect(o.frequency); vib.start(t); vib.stop(t + dur + 0.1);
      o.connect(g); g.connect(mix); o.start(t); o.stop(t + dur + 0.1);
    }
    mix.connect(growl); growl.connect(f1); growl.connect(f2); const body = c.createGain(); body.gain.value = 0.55; growl.connect(body);
    f1.connect(lp); f2.connect(lp); body.connect(lp); lp.connect(env); env.connect(out); lfo.start(t); lfo.stop(t + dur + 0.1);
    this._burst(this.pink, { type: 'bandpass', f: 520, f2: 260, q: 0.8, dur: dur * 0.95, vol: 0.12 * k, attack: 0.3, pos });   // the breath
    this._burst(this.brown, { f: 180, dur: dur, vol: 0.18 * k, attack: 0.25, pos });                                          // the chest
  }
  play(name, pos = null, k = 1) {
    if (!this.ready) return;
    if (this.ctx.state !== 'running' && !document.hidden && (this._wk = (this._wk || 0) + 1) % 8 === 0) try { this.ctx.resume(); } catch (e) { /* */ }   // (sound stopped by the phone: keep asking for it back)
    // the same sound many times in a few frames (fast tapping, a jet hitting many people) is heard as one: dozens of
    // audio nodes started at once stall phones
    if (name !== 'step') { const T = this._last ||= new Map(), now = this.ctx.currentTime, l = T.get(name); if (l !== undefined && now - l < 0.06) return; T.set(name, now); }
    const W = this.white, P = this.pink, B = this.brown;
    switch (name) {
      case 'step': this._burst(k > 1.5 ? P : B, { f: k > 1.5 ? 1800 : 700, q: 0.7, dur: 0.12, vol: 0.18 * Math.min(1.4, k), pos }); break; // k: surface (1 grass, 2 stone, 3 sand)
      case 'stepWater': this._burst(W, { type: 'bandpass', f: 1200, f2: 500, q: 1, dur: 0.25, vol: 0.2, pos }); break;
      case 'jump': this._burst(P, { type: 'bandpass', f: 600, f2: 1200, dur: 0.18, vol: 0.12, pos }); break;
      case 'land': this._burst(B, { f: 500, dur: 0.22, vol: 0.35 * k, pos }); break;
      case 'splash': this._burst(W, { type: 'bandpass', f: 2200, f2: 400, q: 0.6, dur: 0.7 * k, vol: 0.4 * k, pos }); this._burst(B, { f: 300, dur: 0.4, vol: 0.3 * k, pos }); break;
      case 'waterCast': this._burst(W, { type: 'bandpass', f: 600, f2: 2400, q: 1.5, dur: 0.6, vol: 0.2, attack: 0.15, pos }); this._burst(P, { type: 'lowpass', f: 900, f2: 500, dur: 0.7, vol: 0.18, attack: 0.1, pos }); this._bubbles(pos, 5, 0.03); break;   // water gathered: a soft flowing swell with a few bubbles
      case 'waterStream': this._burst(P, { type: 'bandpass', f: 1600, f2: 800, q: 0.8, dur: 0.9, vol: 0.26, attack: 0.05, pos }); this._burst(W, { type: 'bandpass', f: 2400, f2: 1100, q: 2.5, dur: 0.8, vol: 0.1, attack: 0.08, delay: 0.05, pos }); this._bubbles(pos, 4, 0.025); break;   // a rushing, gurgling stream
      case 'ice': for (let i = 0; i < 6; i++) this._tone({ type: 'triangle', f: rand(1800, 4200), f2: rand(900, 1600), dur: 0.25, vol: 0.05, pos, delay: i * 0.04 }); this._burst(W, { type: 'highpass', f: 3500, dur: 0.5, vol: 0.2, pos }); break;
      case 'shield': this._burst(P, { type: 'bandpass', f: 300, f2: 900, q: 2, dur: 1.2, vol: 0.25, attack: 0.3, pos }); break;
      case 'fireCast': this._burst(B, { f: 200, f2: 1600, dur: 0.5, vol: 0.45, attack: 0.04, pos }); this._burst(W, { type: 'bandpass', f: 900, f2: 300, dur: 0.6, vol: 0.15, pos }); this._crackle(pos, 7, 0.5, 0.11); break;   // a flare of flame with its crackle
      case 'fireBoom': this._burst(B, { f: 900, f2: 60, dur: 1.4, vol: 0.9, pos }); this._burst(W, { f: 3000, f2: 200, dur: 0.8, vol: 0.3, pos }); for (let i = 0; i < 8; i++) this._burst(W, { type: 'highpass', f: 3000, dur: 0.04, vol: 0.12, pos, attack: 0.002 + i * 0.03 }); break;
      case 'fireWave': this._burst(B, { f: 150, f2: 1200, dur: 1.3, vol: 0.6, attack: 0.2, pos }); this._burst(P, { type: 'bandpass', f: 400, f2: 1400, q: 0.7, dur: 1.4, vol: 0.3, attack: 0.25, pos }); this._crackle(pos, 16, 1.3, 0.12); break;   // a roaring sheet of fire, popping and crackling
      case 'dash': this._burst(P, { type: 'bandpass', f: 400, f2: 2500, q: 1, dur: 0.35, vol: 0.4, pos }); break;
      case 'earthRise': this._burst(B, { f: 120, f2: 60, dur: 1.2, vol: 0.85, attack: 0.1, pos }); this._burst(P, { f: 500, dur: 0.8, vol: 0.18, pos }); this._stones(pos, 8, 0.7, 0.16); break;   // rock torn up: a grinding rumble and cracking stone
      case 'earthHit': this._burst(B, { f: 600, f2: 50, dur: 0.9, vol: 1.0, pos }); this._burst(W, { f: 1500, dur: 0.25, vol: 0.25, pos }); this._stones(pos, 10, 0.5, 0.2); break;   // a heavy impact, stone shards scattering
      case 'airBlast': this._burst(P, { type: 'bandpass', f: 300, f2: 3000, q: 0.7, dur: 0.6, vol: 0.55, attack: 0.03, pos }); break;
      // the four air powers each sound their own way
      case 'airPush':   // a short, solid gust: a thump of air and a hiss that rushes away
        this._burst(B, { f: 260, f2: 90, dur: 0.35, vol: 0.55, attack: 0.01, pos }); this._burst(P, { type: 'bandpass', f: 700, f2: 2600, q: 0.8, dur: 0.5, vol: 0.5, attack: 0.02, pos }); this._burst(W, { type: 'highpass', f: 2500, f2: 6000, dur: 0.3, vol: 0.12, delay: 0.05, pos }); break;
      case 'airVortex':   // a swirling roar that wavers up and down as it spins
        for (let i = 0; i < 6; i++) this._burst(P, { type: 'bandpass', f: i % 2 ? 1500 : 450, f2: i % 2 ? 450 : 1500, q: 2.2, dur: 0.75, vol: 0.28, attack: 0.18, delay: i * 0.5, pos });
        this._burst(B, { f: 140, f2: 220, dur: 3.2, vol: 0.35, attack: 0.5, pos }); break;
      case 'airBlade':   // a thin, sharp whistle-swish (a blade of air cutting by)
        this._burst(W, { type: 'bandpass', f: 4200 * k, f2: 1400 * k, q: 6, dur: 0.22, vol: 0.32, attack: 0.008, pos }); this._tone({ type: 'sine', f: 2600 * k, f2: 900 * k, dur: 0.16, vol: 0.035, pos }); break;
      case 'airGather':   // the air drawn in around the hands: a rising hollow inhale
        this._burst(P, { type: 'bandpass', f: 250, f2: 1800, q: 3, dur: 0.85, vol: 0.32, attack: 0.6, pos }); this._burst(B, { f: 90, f2: 160, dur: 0.85, vol: 0.25, attack: 0.5, pos }); break;
      case 'airWave':   // the great wave: a heavy boom of wind and a long roar sweeping outward
        this._burst(B, { f: 420, f2: 45, dur: 1.4, vol: 1.0, attack: 0.01, pos }); this._burst(P, { type: 'bandpass', f: 500, f2: 3200, q: 0.6, dur: 1.6, vol: 0.6, attack: 0.04, pos }); this._burst(W, { type: 'bandpass', f: 1800, f2: 600, q: 0.7, dur: 1.9, vol: 0.3, attack: 0.15, delay: 0.1, pos }); break;
      case 'quake': this._burst(B, { f: 90, f2: 35, dur: 2.6, vol: 1.0 * k, attack: 0.15, pos }); this._burst(B, { f: 260, f2: 70, dur: 1.2, vol: 0.6 * k, attack: 0.02, pos }); this._stones(pos, 16, 1.8, 0.16); break;   // the ground shaking: a deep long rumble
      case 'tide': this._burst(B, { f: 180, f2: 70, dur: 2.2, vol: 0.8 * k, attack: 0.5, pos }); this._burst(P, { type: 'bandpass', f: 400, f2: 1600, q: 0.6, dur: 2.0, vol: 0.4 * k, attack: 0.6, pos }); this._burst(W, { type: 'bandpass', f: 2600, f2: 700, q: 0.7, dur: 1.2, vol: 0.35 * k, attack: 0.05, delay: 1.0, pos }); break;   // a deep wave rising and breaking
      case 'waterSoft': this._burst(W, { type: 'bandpass', f: 1400, f2: 700, q: 1.4, dur: 0.3, vol: 0.16, attack: 0.02, pos }); this._bubbles(pos, 2, 0.02); break;   // a small water attack: a soft slap
      case 'gateOpen':   // heavy timber doors: a long low wooden groan and the rattle of the iron straps
        this._tone({ type: 'sawtooth', f: 62, f2: 48, dur: 2.0, vol: 0.07, attack: 0.3, pos }); this._burst(B, { type: 'bandpass', f: 180, f2: 120, q: 3, dur: 2.2, vol: 0.45, attack: 0.4, pos }); this._burst(P, { type: 'bandpass', f: 700, f2: 420, q: 6, dur: 1.4, vol: 0.12, attack: 0.5, delay: 0.3, pos }); this._stones(pos, 4, 1.6, 0.06); break;
      case 'gateClose': this._burst(B, { type: 'bandpass', f: 150, f2: 110, q: 3, dur: 1.8, vol: 0.4, attack: 0.3, pos }); this._burst(P, { type: 'bandpass', f: 620, f2: 380, q: 6, dur: 1.2, vol: 0.1, attack: 0.4, pos }); break;
      case 'gateThud': this._burst(B, { f: 260, f2: 50, dur: 0.9, vol: 0.9, attack: 0.005, pos }); this._burst(W, { type: 'bandpass', f: 900, q: 2, dur: 0.12, vol: 0.2, pos }); break;
      case 'airJump': this._burst(P, { type: 'bandpass', f: 500, f2: 2000, q: 0.8, dur: 0.4, vol: 0.4, pos }); break;
      case 'bisonWhistle': this._tone({ type: 'sine', f: 1500, f2: 2300, dur: 0.22, vol: 0.12, pos }); this._tone({ type: 'sine', f: 1700, f2: 2600, dur: 0.3, vol: 0.12, pos, delay: 0.3 }); break;
      case 'bisonRoar': this._bellow(pos, k, 3.1); this._burst(P, { type: 'bandpass', f: 700, f2: 380, q: 0.7, dur: 2.6, vol: 0.28 * k, attack: 0.22, pos }); this._burst(W, { type: 'bandpass', f: 1500, f2: 700, q: 1.2, dur: 1.9, vol: 0.07 * k, attack: 0.3, pos, delay: 0.1 }); this._tone({ type: 'sine', f: 46, f2: 30, dur: 2.4, vol: 0.3, attack: 0.2, pos }); break;
      // a huge wet sneeze: two quick sniffs, the breath drawn in, the blast, and the lips flapping after it
      case 'bisonSneeze': this._burst(P, { type: 'bandpass', f: 900, f2: 1500, q: 2, dur: 0.16, vol: 0.2, attack: 0.1, pos }); this._burst(P, { type: 'bandpass', f: 1000, f2: 1900, q: 2, dur: 0.18, vol: 0.24, attack: 0.12, pos, delay: 0.24 }); this._burst(W, { type: 'bandpass', f: 2600, f2: 500, q: 0.5, dur: 0.5, vol: 0.9, attack: 0.006, pos, delay: 0.7 }); this._burst(B, { f: 500, f2: 120, dur: 0.45, vol: 0.9, attack: 0.006, pos, delay: 0.7 }); for (let i = 0; i < 6; i++) this._burst(P, { type: 'bandpass', f: 420 - i * 30, q: 1.5, dur: 0.06, vol: 0.3 - i * 0.04, attack: 0.006, pos, delay: 1.06 + i * 0.065 }); this._bubbles(pos, 7, 0.05); this._burst(P, { type: 'bandpass', f: 500, f2: 900, q: 0.8, dur: 0.65, vol: 0.12, attack: 0.55, pos }); this._burst(W, { type: 'bandpass', f: 1500, f2: 400, q: 0.6, dur: 0.6, vol: 0.55, attack: 0.01, pos, delay: 0.7 }); this._tone({ type: 'sawtooth', f: 120, f2: 70, dur: 0.35, vol: 0.12, attack: 0.01, pos, delay: 0.7 }); break;
      case 'bisonCall': this._tone({ type: 'sawtooth', f: 95, f2: 140, dur: 0.9 * Math.sqrt(k), vol: 0.22 * k, attack: 0.25, pos }); this._tone({ type: 'sawtooth', f: 140, f2: 82, dur: 1.4 * Math.sqrt(k), vol: 0.2 * k, attack: 0.2, pos, delay: 0.8 }); this._burst(B, { f: 260, dur: 2.0, vol: 0.18 * k, attack: 0.4, pos }); break;
      case 'bisonSnort': this._burst(P, { type: 'bandpass', f: 700, f2: 300, q: 1.2, dur: 0.45, vol: 0.35, attack: 0.02, pos }); this._tone({ type: 'sawtooth', f: 80, f2: 60, dur: 0.3, vol: 0.08, pos }); break;
      case 'bisonFlap': this._burst(B, { f: 320, f2: 140, dur: 0.55, vol: 0.45 * k, attack: 0.12, pos }); this._burst(P, { type: 'bandpass', f: 900, f2: 400, q: 0.7, dur: 0.4, vol: 0.12 * k, attack: 0.1, pos }); break;
      case 'bisonLand': this._burst(B, { f: 160, dur: 0.6, vol: 0.7, pos }); this._burst(P, { type: 'bandpass', f: 500, f2: 200, dur: 0.8, vol: 0.25, pos }); break;
      case 'bisonStep': this._burst(B, { f: 220, dur: 0.18, vol: 0.28 * Math.min(1.6, k), pos }); break;
      case 'gliderDraw': this._burst(P, { type: 'bandpass', f: 300, f2: 1400, q: 1.2, dur: 0.35, vol: 0.22, pos }); this._tone({ type: 'triangle', f: 180, f2: 120, dur: 0.12, vol: 0.06, pos }); break;
      case 'gliderOpen': this._burst(W, { type: 'bandpass', f: 1800, f2: 500, q: 1.4, dur: 0.22, vol: 0.4, pos }); this._burst(B, { f: 220, dur: 0.18, vol: 0.3, pos }); this._tone({ type: 'square', f: 900, f2: 700, dur: 0.04, vol: 0.04, pos, delay: 0.05 }); break;
      case 'gliderClose': this._burst(P, { type: 'bandpass', f: 1200, f2: 400, q: 1, dur: 0.3, vol: 0.25, pos }); this._tone({ type: 'square', f: 700, f2: 900, dur: 0.04, vol: 0.04, pos, delay: 0.12 }); break;
      case 'gliderStrap': this._burst(B, { f: 260, dur: 0.15, vol: 0.3, pos }); this._tone({ type: 'triangle', f: 260, f2: 200, dur: 0.08, vol: 0.05, pos }); break;
      case 'gliderSwing': this._burst(P, { type: 'bandpass', f: 500, f2: 2600, q: 1.6, dur: 0.28, vol: 0.32, pos }); break;
      case 'glide': this._burst(P, { type: 'bandpass', f: 800, f2: 500, dur: 0.8, vol: 0.15, attack: 0.2, pos }); break;
      case 'lightning': this._burst(W, { f: 6000, f2: 300, dur: 0.6, vol: 0.7 * k, pos }); this._burst(B, { f: 200, f2: 40, dur: 1.8, vol: 0.8 * k, pos, attack: 0.05 }); break;
      case 'hit': this._burst(B, { f: 900, f2: 120, dur: 0.25, vol: 0.5, pos }); break;
      case 'hurt': this._tone({ type: 'sawtooth', f: 180, f2: 90, dur: 0.25, vol: 0.12 }); break;
      case 'enemy': this._tone({ type: 'sawtooth', f: rand(70, 90), f2: 40, dur: 1.2, vol: 0.2, pos }); this._burst(W, { type: 'bandpass', f: 500, q: 6, dur: 1, vol: 0.15, pos, attack: 0.3 }); break;
      case 'enemyDie': this._tone({ type: 'sine', f: 200, f2: 1600, dur: 0.9, vol: 0.18, pos }); this._burst(W, { type: 'highpass', f: 2000, f2: 8000, dur: 0.9, vol: 0.15, pos }); break;
      case 'ui': this._tone({ type: 'sine', f: 880, dur: 0.08, vol: 0.06 }); break;
      case 'uiOpen': this._tone({ type: 'sine', f: 520, f2: 780, dur: 0.15, vol: 0.06 }); break;
      case 'pickup': [0, 4, 7].forEach((s, i) => this._tone({ type: 'sine', f: 660 * 2 ** (s / 12), dur: 0.35, vol: 0.07, delay: i * 0.06 })); break;
      case 'quest': [0, 7, 12, 16].forEach((s, i) => this._tone({ type: 'triangle', f: 392 * 2 ** (s / 12), dur: 1.2, vol: 0.09, delay: i * 0.12 })); break;
      case 'level': [0, 4, 7, 12, 16, 19].forEach((s, i) => this._tone({ type: 'triangle', f: 330 * 2 ** (s / 12), dur: 1.6, vol: 0.08, delay: i * 0.09 })); break;
      case 'nope': this._tone({ type: 'square', f: 160, dur: 0.12, vol: 0.05 }); break;
      case 'bubbles': for (let i = 0; i < 4; i++) this._tone({ type: 'sine', f: 380 + Math.random() * 500, f2: 900 + Math.random() * 700, dur: 0.07 + Math.random() * 0.05, vol: 0.025 * k, delay: i * (0.05 + Math.random() * 0.12), pos }); break;
      case 'swimStroke': this._burst(W, { type: 'bandpass', f: 900, f2: 400, q: 1, dur: 0.4, vol: 0.13, pos }); break;
      // the power breaks out: a sucked-in breath, a deep hit, a dark choir on a chord that never settles, a far bell
      case 'avatarOn': this._burst(P, { type: 'bandpass', f: 300, f2: 5200, q: 1.1, dur: 0.75, vol: 0.5, attack: 0.65 });
        this._tone({ type: 'sine', f: 120, f2: 34, dur: 1.6, vol: 0.55, attack: 0.01, delay: 0.6 }); this._burst(B, { f: 900, f2: 70, dur: 1.8, vol: 1.0, attack: 0.01, delay: 0.6 }); this._burst(W, { type: 'highpass', f: 2400, dur: 0.5, vol: 0.16, attack: 0.005, delay: 0.6 });
        this._choir([38, 45, 50, 51, 57, 62, 63], 5.2, 0.5, 0.62); [62, 63, 69, 75].forEach((n, i) => this._tone({ type: 'sine', f: this._mtof(n + 12), dur: 4.2, vol: 0.03, attack: 0.01, delay: 0.65 + i * 0.02 })); break;
      case 'avatarOff': this._burst(this.pink, { type: 'bandpass', f: 2000, f2: 200, q: 0.8, dur: 1.4, vol: 0.35, attack: 0.05 }); this._tone({ type: 'sine', f: 330, f2: 110, dur: 1.4, vol: 0.1 }); break;
      case 'gong': [1, 2.76, 5.4].forEach((m, i) => this._tone({ type: 'sine', f: 88 * m, f2: 86 * m, dur: 4.5 - i, vol: 0.32 / (i + 1), attack: 0.01, pos })); this._burst(B, { f: 400, f2: 80, dur: 0.5, vol: 0.4, pos }); break;
      case 'crack': this._burst(W, { type: 'bandpass', f: 3500, f2: 1200, q: 2, dur: 0.18, vol: 0.5, pos }); this._tone({ type: 'triangle', f: rand(2400, 3800), f2: 900, dur: 0.3, vol: 0.12, pos }); break;
      case 'shatter': for (let i = 0; i < 10; i++) this._tone({ type: 'triangle', f: rand(1600, 5200), f2: rand(600, 1400), dur: rand(0.3, 1.1), vol: 0.1, delay: i * 0.03, pos }); this._burst(W, { f: 5000, f2: 800, dur: 1.2, vol: 0.6, pos }); this._burst(B, { f: 300, f2: 60, dur: 0.8, vol: 0.6, pos }); break;
      case 'thunder': this._burst(B, { f: 300, f2: 30, dur: 4, vol: 0.9 * k, attack: 0.1 }); break;
    }
  }
  // voices without words: each note is two slightly detuned throats shaped by the vowel "oh" turning into "ah"
  _choir(notes, dur, vol = 0.3, delay = 0, attack = null) {
    if (!this.ready) return null; const c = this.ctx, t = c.currentTime + delay, out = c.createGain(), at = attack ?? dur * 0.14;
    out.gain.setValueAtTime(0, t); out.gain.linearRampToValueAtTime(vol, t + at); out.gain.setValueAtTime(vol, t + Math.max(at, dur * 0.5)); out.gain.linearRampToValueAtTime(0, t + dur); out.connect(this.sfx); out.connect(this.revSend);
    const F = [[420, 760, 1], [820, 1180, 0.5], [2450, 2700, 0.12]].map(([a, b, k]) => { const f = c.createBiquadFilter(), g = c.createGain(); f.type = 'bandpass'; f.Q.value = 5; f.frequency.setValueAtTime(a, t); f.frequency.linearRampToValueAtTime(b, t + dur * 0.6); g.gain.value = k; f.connect(g); g.connect(out); return f; });
    for (const n of notes) for (const d of [-9, 8]) { const o = c.createOscillator(), g = c.createGain(), v = c.createOscillator(), vg = c.createGain(); o.type = 'sawtooth'; o.frequency.value = this._mtof(n); o.detune.value = d; g.gain.value = 0.5 / notes.length;
      v.frequency.value = 4.3 + Math.random() * 1.2; vg.gain.value = 9; v.connect(vg); vg.connect(o.detune); o.connect(g); for (const f of F) g.connect(f); o.start(t); v.start(t); o.stop(t + dur + 0.1); v.stop(t + dur + 0.1); }
    return out;
  }
  // the awakening: something enormous is coming. A heart beating faster and harder, a low note that slides upward, voices
  // a half-step apart rubbing against each other, whispers of wind - no calm chord anywhere
  avatarRise(dur = 5.5) {
    if (!this.ready) return; const P = this.pink, B = this.brown;
    for (let t = 0, gap = 0.95; t < dur - 0.15; t += gap, gap = Math.max(0.3, gap * 0.87)) { const k = 0.35 + 0.65 * t / dur;
      this._tone({ type: 'sine', f: 78, f2: 40, dur: 0.22, vol: 0.5 * k, attack: 0.008, delay: t }); this._burst(B, { f: 260, f2: 80, dur: 0.16, vol: 0.55 * k, attack: 0.004, delay: t });
      this._tone({ type: 'sine', f: 66, f2: 36, dur: 0.2, vol: 0.32 * k, attack: 0.008, delay: t + Math.min(0.2, gap * 0.35) }); }
    this._tone({ type: 'sawtooth', f: 36.7, f2: 73.4, dur: dur + 0.4, vol: 0.09, attack: dur * 0.9 }); this._tone({ type: 'sawtooth', f: 38.9, f2: 77.8, dur: dur + 0.4, vol: 0.07, attack: dur * 0.9 });
    this._choir([50, 51, 57], dur + 0.5, 0.2, 0, dur * 0.6); this._choir([62, 63, 68], dur * 0.65, 0.16, dur * 0.4, dur * 0.5);
    this._burst(P, { type: 'bandpass', f: 500, f2: 3800, q: 2.2, dur: dur + 0.2, vol: 0.2, attack: dur * 0.9 });
    for (let i = 0; i < 5; i++) this._burst(P, { type: 'bandpass', f: rand(1800, 3600), q: 7, dur: rand(0.35, 0.7), vol: 0.1, attack: 0.2, delay: dur * (0.15 + i * 0.16) });
  }
  // the Avatar's voice: a recorded line made deep and huge - slowed, thickened with a growl (the voice beaten some forty
  // times a second), more voices a breath behind it, driven hard, a rumble under it and a long echo. It is worked out
  // ahead into a recording of its own, so it plays the same way as every other voice (also on a silenced iPhone)
  async avatarVoice(data, rate = 0.82) {
    const sr = this.ctx.sampleRate, OC = window.OfflineAudioContext || window.webkitOfflineAudioContext, dec = (c) => new Promise((r, j) => { const p = c.decodeAudioData(data, r, j); p?.catch?.(j); });
    const buf = await dec(this.ctx), dur = buf.duration / rate, c = new OC(1, Math.ceil((dur + 0.9) * sr), sr), t = 0.02;
    const low = c.createBiquadFilter(); low.type = 'lowshelf'; low.frequency.value = 260; low.gain.value = 8; const hi = c.createBiquadFilter(); hi.type = 'peaking'; hi.frequency.value = 2300; hi.Q.value = 0.8; hi.gain.value = 6;
    const curve = (k) => { const cv = new Float32Array(1024); for (let i = 0; i < 1024; i++) cv[i] = Math.tanh((i / 511.5 - 1) * k) / Math.tanh(k); return cv; };
    const pre = c.createGain(), sh = c.createWaveShaper(), lim = c.createWaveShaper(), out = c.createGain(); pre.gain.value = 1.15; sh.curve = curve(2); lim.curve = curve(1.4); out.gain.value = 0.95;
    pre.connect(sh); sh.connect(low); low.connect(hi); const mix = c.createGain(); mix.gain.value = 0.75; hi.connect(mix); mix.connect(lim); lim.connect(out); out.connect(c.destination);
    const rev = c.createConvolver(), rg = c.createGain(); rev.buffer = this.reverb.buffer; rg.gain.value = 0.5; hi.connect(rev); rev.connect(rg); rg.connect(mix);
    const lay = (r, g, delay, growl) => { const s = c.createBufferSource(), v = c.createGain(); s.buffer = buf; s.playbackRate.value = rate * r; v.gain.value = g; s.connect(v); v.connect(pre); s.start(t + delay);
      if (growl) { const o = c.createOscillator(), d = c.createGain(); o.type = 'sawtooth'; o.frequency.setValueAtTime(34, t); o.frequency.linearRampToValueAtTime(44, t + dur); d.gain.value = g * 0.85; o.connect(d); d.connect(v.gain); o.start(t); } };
    lay(1, 0.85, 0); lay(0.985, 0.7, 0.018, true); lay(1.018, 0.4, 0.045); lay(0.955, 0.45, 0.03, true);
    { const n = c.createBufferSource(), f = c.createBiquadFilter(), g = c.createGain(); n.buffer = this.brown; n.loop = true; f.type = 'lowpass'; f.frequency.value = 170; g.gain.setValueAtTime(0, 0); g.gain.linearRampToValueAtTime(0.5, 0.2); g.gain.setValueAtTime(0.5, dur); g.gain.linearRampToValueAtTime(0, dur + 0.8); n.connect(f); f.connect(g); g.connect(mix); n.start(0); }
    const R = await new Promise((r, j) => { c.oncomplete = (e) => r(e.renderedBuffer); const p = c.startRendering(); p?.then?.(r, j); }), d = R.getChannelData(0), N = d.length, W = new DataView(new ArrayBuffer(44 + N * 2)); let mx = 0.01; for (let i = 0; i < N; i++) mx = Math.max(mx, Math.abs(d[i]));
    const S = (o, x) => { for (let i = 0; i < x.length; i++) W.setUint8(o + i, x.charCodeAt(i)); }; S(0, 'RIFF'); W.setUint32(4, 36 + N * 2, true); S(8, 'WAVEfmt '); W.setUint32(16, 16, true); W.setUint16(20, 1, true); W.setUint16(22, 1, true); W.setUint32(24, sr, true); W.setUint32(28, sr * 2, true); W.setUint16(32, 2, true); W.setUint16(34, 16, true); S(36, 'data'); W.setUint32(40, N * 2, true);
    const k = 32000 / mx; for (let i = 0; i < N; i++) W.setInt16(44 + i * 2, d[i] * k, true);
    return { url: URL.createObjectURL(new Blob([W.buffer], { type: 'audio/wav' })), dur: dur + 0.9, rate };
  }
  // while someone speaks, the wind, the rain and the thunder draw back so the words are heard
  duck(on) { if (!this.ready) return; const t = this.ctx.currentTime; this.amb.gain.setTargetAtTime(this.vol.amb * (on ? 0.35 : 1), t, 0.25); this.sfx.gain.setTargetAtTime(this.vol.sfx * (on ? 0.7 : 1), t, 0.25); }
  // while the Avatar State lasts (k = 0..1): a dark, uneasy drone - two low notes beating against each other, a far choir
  // holding a half-step, the pulse of the power underneath
  avatarDrone(k) {
    if (!this.ready) return; const c = this.ctx;
    if (!this._drone) {
      const g = c.createGain(); g.gain.value = 0; g.connect(this.sfx); g.connect(this.revSend);
      for (const [f, d] of [[36.7, 0], [55, -6], [58.3, 4], [110, 3], [116.5, -3]]) { const o = c.createOscillator(); o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = d; const lp = c.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 420; o.connect(lp); lp.connect(g); o.start(); }
      const ch = c.createGain(); ch.gain.value = 0.4; const bp = c.createBiquadFilter(); bp.type = 'bandpass'; bp.frequency.value = 1250; bp.Q.value = 6; this._loop(this.pink, bp); bp.connect(ch); ch.connect(g);
      { const f = c.createBiquadFilter(), vg = c.createGain(); f.type = 'bandpass'; f.frequency.value = 640; f.Q.value = 4; vg.gain.value = 0.5; f.connect(vg); vg.connect(g); for (const n of [293.7, 311.1, 440]) { const o = c.createOscillator(), l = c.createOscillator(), lg = c.createGain(); o.type = 'sawtooth'; o.frequency.value = n; l.frequency.value = 0.21 + n / 4000; lg.gain.value = 16; l.connect(lg); lg.connect(o.detune); o.connect(f); o.start(); l.start(); }
        const sw = c.createOscillator(), sg = c.createGain(), pu = c.createOscillator(), pg = c.createGain(); sw.frequency.value = 0.13; sg.gain.value = 0.3; sw.connect(sg); sg.connect(vg.gain); sw.start(); pu.frequency.value = 46; pg.gain.value = 0.9; const pl = c.createOscillator(), plg = c.createGain(); pl.frequency.value = 1.6; plg.gain.value = 0.9; pl.connect(plg); plg.connect(pg.gain); pu.connect(pg); pg.connect(g); pu.start(); pl.start(); }
      this._drone = g;
    }
    this._drone.gain.setTargetAtTime(k * 0.16, c.currentTime, 0.3);
    this.music.gain.setTargetAtTime(this.vol.music * 0.55 * (1 - k * 0.6), c.currentTime, 0.5);
  }
  // ---------- generative music ----------
  _musicInit() {
    // D dorian, slow chord changes; harp-like arpeggios; drums only in combat
    this.chords = [[50, 57, 62, 65], [48, 55, 60, 64], [53, 60, 65, 69], [55, 62, 67, 70], [45, 52, 57, 60]];
    this.chordI = 0; this.nextChord = 0; this.nextNote = 1; this.nextBeat = 0; this.beat = 0;
    this.padBus = this.ctx.createGain(); this.padBus.gain.value = 0.5;
    const lp = this.ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.frequency.value = 1400; this.padBus.connect(lp); lp.connect(this.music); lp.connect(this.revSend);
  }
  _mtof(m) { return 440 * 2 ** ((m - 69) / 12); }
  _pad(notes, dur) {
    const c = this.ctx, t = c.currentTime;
    for (const n of notes) for (const det of [-6, 6]) {
      const o = c.createOscillator(), g = c.createGain(); o.type = 'sawtooth'; o.frequency.value = this._mtof(n); o.detune.value = det;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(0.018, t + dur * 0.35); g.gain.linearRampToValueAtTime(0, t + dur);
      o.connect(g); g.connect(this.padBus); o.start(t); o.stop(t + dur + 0.1);
    }
  }
  _pluck(m, vol = 0.06) {
    const c = this.ctx, t = c.currentTime, o = c.createOscillator(), o2 = c.createOscillator(), g = c.createGain();
    o.type = 'triangle'; o.frequency.value = this._mtof(m); o2.type = 'sine'; o2.frequency.value = this._mtof(m + 12);
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.005); g.gain.exponentialRampToValueAtTime(0.0005, t + 2.2);
    o.connect(g); o2.connect(g); g.connect(this.music); g.connect(this.revSend); o.start(t); o2.start(t); o.stop(t + 2.3); o2.stop(t + 2.3);
  }
  _drum(kind) {
    if (kind === 'kick') this._tone({ type: 'sine', f: 120, f2: 40, dur: 0.35, vol: 0.35 * this.combat });
    else this._burst(this.white, { type: 'bandpass', f: 1800, q: 0.8, dur: 0.12, vol: 0.12 * this.combat });
  }
  // the story sets a mood for its scenes and chapters (its own chords, pace and drums); null = the world's own music
  setMood(name) {
    const M = MOODS[name] || null; this.moodName = M ? name : null; if (M === this.mood) return;
    this.mood = M; this.nextChord = 0; this.nextNote = 0.5; this.chordI = 0;
    if (this.ctx && M?.swell) this._tone({ type: 'sine', f: this._mtof(M.chords[0][0] - 12), dur: 4, vol: 0.12, attack: 1.2 });
  }
  _musicTick(dt, env) {
    if (this.vol.music <= 0) return;
    this.nextChord -= dt; this.nextNote -= dt; this.nextBeat -= dt;
    const M = this.mood, chords = M?.chords || this.chords, fight = Math.max(this.combat, M?.drums || 0);
    const spd = M ? M.spd : this.combat > 0.3 ? 0.5 : 1;
    if (this.nextChord <= 0) { this.chordI = M ? (this.chordI + 1) % chords.length : (this.chordI + 1 + ((Math.random() * 2) | 0)) % chords.length; this.nextChord = 9 * spd; this._pad(chords[this.chordI % chords.length], 10 * spd); }
    if (this.nextNote <= 0) {
      const ch = chords[this.chordI % chords.length];
      this._pluck(pick(ch) + (Math.random() < 0.5 ? 12 : 24), (env.day > 0.3 ? 0.045 : 0.03) * (M?.pluck ?? 1));
      this.nextNote = M ? rand(M.notes[0], M.notes[1]) : (this.combat > 0.3 ? rand(0.18, 0.35) : rand(0.6, 2.4));
    }
    if (fight > 0.05 && this.nextBeat <= 0) { this.beat++; const c = this.combat; this.combat = fight; this._drum(this.beat % 2 ? 'snare' : 'kick'); if (M?.drums && this.beat % 4 === 0) this._tone({ type: 'sine', f: 70, f2: 35, dur: 0.6, vol: 0.3 * fight }); this.combat = c; this.nextBeat = M?.beat || 0.32; }
  }
}
// the story's moods (MIDI notes per chord)
const MOODS = {
  sanctum: { chords: [[60, 64, 67, 71], [62, 66, 69, 74], [55, 62, 66, 71], [57, 64, 67, 71]], spd: 1.1, notes: [0.35, 1.3], pluck: 1.2 },   // bright, airy (lydian)
  mystery: { chords: [[50, 57, 60, 65], [46, 53, 58, 62], [48, 55, 58, 63], [45, 52, 57, 60]], spd: 1.4, notes: [1.2, 3], pluck: 0.8, swell: true },
  tension: { chords: [[45, 52, 55, 60], [44, 51, 56, 59], [46, 53, 56, 61], [45, 51, 55, 60]], spd: 0.55, notes: [0.3, 0.8], drums: 0.25, beat: 0.6 },
  battle: { chords: [[45, 52, 57, 60], [41, 48, 53, 57], [43, 50, 55, 58], [40, 47, 52, 56]], spd: 0.45, notes: [0.16, 0.32], drums: 1, beat: 0.28, swell: true },
  sad: { chords: [[45, 52, 57, 60], [41, 48, 53, 57], [48, 55, 60, 64], [43, 50, 55, 59]], spd: 1.6, notes: [1.4, 3.2], pluck: 0.9 },
  hope: { chords: [[50, 57, 62, 66], [47, 54, 59, 62], [43, 50, 55, 59], [45, 52, 57, 61]], spd: 1.1, notes: [0.45, 1.4], pluck: 1.1, swell: true },
  // the regions: each people its own colour of sound
  north: { chords: [[52, 59, 64, 66], [48, 55, 62, 64], [50, 57, 62, 69], [47, 54, 59, 66]], spd: 1.5, notes: [0.9, 2.6], pluck: 1.0, swell: true },          // cold, open fifths, sparse bells
  south: { chords: [[55, 62, 67, 71], [52, 59, 64, 67], [48, 55, 60, 64], [50, 57, 62, 66]], spd: 1.2, notes: [0.4, 1.2], pluck: 1.1 },                       // gentle, rolling like waves
  earth: { chords: [[43, 50, 55, 62], [45, 52, 57, 64], [41, 48, 53, 60], [43, 50, 57, 62]], spd: 1.0, notes: [0.5, 1.1], pluck: 0.9, drums: 0.12, beat: 0.9 }, // low, steady, pentatonic
  fire: { chords: [[45, 46, 52, 57], [43, 46, 50, 55], [41, 45, 48, 53], [44, 45, 51, 56]], spd: 0.8, notes: [0.25, 0.6], pluck: 1.0, drums: 0.35, beat: 0.5 },  // phrygian, war drums
  epic: { chords: [[50, 57, 62, 65], [46, 53, 58, 62], [48, 55, 60, 64], [45, 52, 57, 61]], spd: 0.6, notes: [0.2, 0.4], drums: 0.7, beat: 0.36, swell: true },
};

