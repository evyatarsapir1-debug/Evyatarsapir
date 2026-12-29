// The cinema director: scripted scenes between the playable parts. A scene is an async script that moves the camera
import { onTap } from '../ui/tap.js';
// (cuts, dolly moves, orbits and tracking shots), has people speak (English voice + subtitles in English and Hebrew),
// fades to and from black, shows title cards, sets the music's mood and fires effects. The player can tap to hurry a
// line along, or skip the whole scene: skipping runs the rest of the script instantly, so the world still ends up in
// the right state (who stands where, what burns, which quest is next).
import * as THREE from 'three';
import { clamp, lerp } from '../core/util.js';
import { SIGN } from '../actors/attire.js';
import { mustRead } from './dialogue.js';

const $ = (s) => document.querySelector(s);
const ease = (k) => k * k * (3 - 2 * k);
export const NARRATOR = { name: '', narrator: true, voice: { g: 'm', pitch: 0.72, rate: 0.86, idx: 3 } };

export class Cinema {
  constructor(game) {
    this.game = game; this.active = false; this.skipping = false; this.lock = false; this.wakers = new Set(); this.shotK = null;
    this.fadeEl = $('#cineFade'); this.cardEl = $('#titleCard'); this.skipEl = $('#skipCine'); this.subEl = $('#cineSub');
    // no skip button: a tap anywhere on the screen moves the scene on by one line (never the whole scene)
    // (story scenes cannot be hurried at all: every line plays to its end)
    // the skip button (top right): in a conversation, and in a story scene too, it moves on to the next line (never the
    // whole scene at once, and only by the button: a tap on the screen does nothing). The Avatar State's moments and the
    // lines that must be seen (the opening) cannot be skipped: there the button is not shown.
    // Taps are spaced out: a burst of taps moves on one line at a time (it used to cut the voice off for good)
    const press = (e) => { e.stopPropagation(); e.preventDefault(); const D = game.dialogue, now = performance.now();
      if (!this._skipShown || now - (this._lastPress || 0) < 600) return; this._lastPress = now;
      if (this.active) { this.skipLine(); return; }
      if (D?.active && D._skipRes) { D._skipRes._t0 = 0; D._skipRes(true); } };
    this.skipEl.addEventListener('pointerdown', (e) => e.stopPropagation(), true);
    this.skipEl.addEventListener('touchstart', (e) => e.stopPropagation(), { capture: true, passive: true });
    this.skipEl.onclick = press;
    addEventListener('keydown', (e) => { if (this.active && (e.code === 'Escape' || e.code === 'Backspace')) { e.preventDefault(); e.stopImmediatePropagation(); } }, true);
  }
  // run a scene; resolves when it is over (or skipped)
  async play(script) {
    const g = this.game; while (g._holdScenes) await new Promise((r) => setTimeout(r, 100));   // (a saved game is still setting up behind the loading screen: the scene waits to be seen)
    if (this.active) { await this.idle(); }
    this.active = true; this.skipping = false; this.keepBlack = false; this.lock = false; g.input.releaseLock();
    document.body.classList.add('cinematic', 'cine'); SIGN.show = false;
    g.cam.prevMode = 'follow'; const wasHud = g.hud;
    try { await script(this); }
    catch (e) { console.error('scene', e); }
    finally {
      this.shotK = null; this.onUpdate = null; g.voice.stop(); this.subEl.classList.remove('show');
      for (const a of this.speakers || []) if (a?.char) { a.char.speaking = false; if (a !== g.player) a.char.play(null); }
      this.speakers = new Set(); this._gazeOff(); this._lastWho = null;
      this.cardEl.classList.remove('show');
      document.body.classList.remove('cinematic', 'cine'); SIGN.show = true; g.cam.endCine(); g.cam.mode = 'follow';
      if (!this.keepBlack) this._fadeTo(0, this.skipping ? 0.35 : 0.8);
      this.active = false; this.skipping = false;
      if (g.state.phase === 'playing' && g.input.wantLock) g.input.requestLock();
      wasHud?.questUpdate();
      for (const f of this._after || []) f(); this._after = [];
    }
  }
  // the Avatar State in a story moment (waking, blazing, or still closing) can never be skipped: no button, no tap
  get avatarHeld() { const A = this.game.avatar; return !!A && (this.active || !!this.game.dialogue?.active) && (A.active || !!A.waking || A._closing > 0); }
  get locked() { return this.lock || this.avatarHeld; }
  idle() { return new Promise((res) => { const w = setInterval(() => { if (!this.active) { clearInterval(w); res(); } }, 100); }); }
  skip() { if (!this.active || this.skipping || this.locked) return;   // lock: lines that must be seen (the opening)
  this.skipping = true; this.game.voice.stop(); for (const w of this.wakers) w(); this.wakers.clear(); this.game.audio.play('ui'); }
  // skip just the current line / pause: the scene goes on from the next moment
  // only the line being spoken is cut short - never the timed waits of the action around it (cutting those made the
  // scene run ahead of itself: people jumping before they had landed, the camera ahead of the story, stalls)
  skipLine() { if (!this.active || this.skipping || this.locked || !this._line || this._line.must) return; this.game.voice.stop(); const w = this._line.wake; this._line = null; w(); this.game.audio.play('ui'); }
  // ---- timing ----
  wait(sec) {
    if (this.skipping || sec <= 0) return Promise.resolve();
    return new Promise((res) => { const t = setTimeout(() => { this.wakers.delete(w); res(); }, sec * 1000); const w = () => { clearTimeout(t); res(); }; this.wakers.add(w); });
  }
  // scenes are never cut short: no tap, key or button hurries a line (on a phone every touch used to skip ahead, so
  // the opening flew past unheard). Only the scene itself ends a line (stop() / the end of the voice).
  _tap() {
    return new Promise((res) => { const done = () => { this.wakers.delete(done); res(); }; this.wakers.add(done); this._tapDone = done; });
  }
  // ---- picture ----
  _fadeTo(o, sec) { const f = this.fadeEl; f.style.transition = `opacity ${Math.max(0.01, sec)}s ease`; f.style.opacity = o; }
  async fade(o, sec = 1) { this._fadeTo(o, this.skipping ? 0.01 : sec); await this.wait(sec); }
  black() { this._fadeTo(1, 0.01); }
  async card(t1, t2 = '', t3 = '', sec = 3.8) {
    const C = this.cardEl; C.querySelector('.t1').textContent = t1; C.querySelector('.t2').textContent = t2; C.querySelector('.t3').textContent = t3;
    if (this.skipping) return;
    C.classList.add('show'); this.game.audio.play('level'); await this.wait(sec); C.classList.remove('show'); await this.wait(0.9);
  }
  // camera: a shot from `from` looking at `look`; with `to` / `lookTo` the camera moves there over `dur` seconds.
  // `follow`: an actor whose position the look point (and optionally the camera) tracks
  shot(from, look, o = {}) {
    const V = (p) => (p instanceof THREE.Vector3 ? p.clone() : p ? new THREE.Vector3(...p) : null);
    // o.glide (seconds): no cut - the lens travels on from where it is now into the new shot
    const C0 = this.game.cam.cine, g0 = o.glide && C0 ? { pos: C0.pos.clone(), look: C0.look.clone(), fov: C0.fov || o.fov || 42 } : null;
    this.shotK = { from: V(from), look: V(look), to: V(o.to), lookTo: V(o.lookTo), dur: o.dur || 4, t: 0, fov: o.fov || 42, fov2: o.fov2, follow: o.follow, off: V(o.off), orbit: o.orbit, lin: o.linear, glide: g0 ? o.glide : 0, g0 };
    if (g0) { this._applyShot(0); return; }
    this.game.cam.setCine(this.shotK.from, this.shotK.look); this.game.cam.cine.hard = true; this.game.cam.cine.fov = this.shotK.fov; this.game.cam.cine.cut = true;
    this._applyShot(0);
  }
  // an orbit around a point: radius, height, start angle, sweep (radians) over dur
  orbit(center, r, h, a0, sweep, o = {}) {
    const c = center.clone(); this.shot(c, c, { ...o, orbit: { c, r, h, a0, sweep } });
  }
  _applyShot(dt) {
    const S = this.shotK, g = this.game; if (!S) return;
    S.t += dt; const k0 = clamp(S.t / S.dur, 0, 1), k = S.lin ? k0 : ease(k0);
    let pos, look;
    if (S.orbit) { const O = S.orbit, a = O.a0 + O.sweep * k; pos = new THREE.Vector3(O.c.x + Math.sin(a) * O.r, O.c.y + O.h, O.c.z + Math.cos(a) * O.r); look = O.c.clone(); }
    else { pos = S.to ? S.from.clone().lerp(S.to, k) : S.from.clone(); look = S.lookTo ? S.look.clone().lerp(S.lookTo, k) : S.look.clone(); }
    if (S.follow) { const f = S.follow.char?.headPos || S.follow.pos; const base = S.follow.pos; look = f.clone().add(S.look); if (S.off) pos = base.clone().add(S.off); }
    if (S.ride) { const hy = this.head(S.ride.a, -0.04).y - S.ride.y, b = Math.max(-1.5, Math.min(1.5, Math.abs(hy) < 0.06 ? 0 : hy - Math.sign(hy) * 0.06)); S.rideY = S.rideY === undefined ? b : S.rideY + (b - S.rideY) * Math.min(1, dt * 8); pos.y += S.rideY; look.y += S.rideY; }
    if (S.g0) { const q = ease(clamp(S.t / S.glide, 0, 1)); if (q >= 1) S.g0 = null; else { pos = S.g0.pos.clone().lerp(pos, q); look = S.g0.look.clone().lerp(look, q); S._gq = q; } }
    let gy = g.terrain.heightAt(pos.x, pos.z) + 0.4;
    // over a stormy sea, keep the lens above the swell (unless the scene is under the water)
    if (!g.underwater && g.water?.storm > 0.02 && g.water.isSea?.(pos.x, pos.z)) gy = Math.max(gy, g.water.waveH(pos.x, pos.z) + 1.1);
    if (pos.y < gy) pos.y = gy;
    // the one followed walks right up to the lens: hold the view instead of swinging round
    if (S.follow && Math.hypot(look.x - pos.x, look.z - pos.z) < 1.1 && S.dir) look.copy(pos).add(S.dir); else if (S.follow) S.dir = look.clone().sub(pos);
    const C = g.cam.cine; if (!C) return; C.pos.copy(pos); C.look.copy(look); C.hard = true; C.fov = S.fov2 ? lerp(S.fov, S.fov2, k) : S.fov; if (S.g0) C.fov = lerp(S.g0.fov, C.fov, S._gq || 0);
  }
  update(dt) {
    const D = this.game.dialogue, show = !this.avatarHeld && (this.active ? !this.lock && !this.skipping && !!this._line && !this._line.must : !!D?.active && !!D._skipRes);   // (not while answers are on offer)
    if (show !== this._skipShown) { this._skipShown = show; this.skipEl.classList.toggle('show', show); }
    if (!this.active) return; this._applyShot(dt); this.onUpdate?.(dt); this._gazeTick(dt); }
  // a camera position relative to an actor: right / up / forward of where they face
  rel(a, x, y, z) { const yaw = a.yaw ?? 0, p = a.pos; return new THREE.Vector3(p.x + Math.cos(yaw) * x + Math.sin(yaw) * z, p.y + y, p.z - Math.sin(yaw) * x + Math.cos(yaw) * z); }
  head(a, dy = 0) { const h = a.char?.headPos ? a.char.headPos.clone() : a.pos.clone().setY(a.pos.y + 1.6); h.y += dy; return h; }
  // a close shot of someone talking (over the shoulder of `to`, or a clean single)
  closeUp(a, to = null, side = 1) {
    const h = this.head(a, -0.04);
    if (to) { const th = this.head(to), d = h.clone().sub(th).setY(0).normalize(), r = new THREE.Vector3(-d.z, 0, d.x); const p = th.clone().addScaledVector(d, -0.7).addScaledVector(r, 0.45 * side); p.y += 0.06; this.shot(p, h, { fov: 38 }); }
    else { const p = this.rel(a, 0.35 * side, 0, 1.25); p.y = h.y + 0.02; this.shot(p, h, { fov: 36, to: this.rel(a, 0.25 * side, 0, 1.05).setY(h.y + 0.02), dur: 6 }); }
    this.shotK.ride = { a, y: h.y };   // on a rocking deck the face goes up and down: the lens with it (it used to slide out of the picture)
  }
  // ---- who looks at whom ----
  // people in a talk look at each other: the speaker at the one spoken to (o.to, else whoever spoke before, else the
  // nearest), everybody else near at the speaker; those standing turned away turn round to them
  _gazeSet(who, o = {}) {
    this._gazeOff(); if (!who?.char || !who.pos || o.look === false) return;
    const g = this.game, ok = (a) => a && a.char && a.pos && a.char.visible !== false && !a.offstage && !a.downed && !((a.char.eyesClosed || 0) > 0.5);
    const near = [...new Set([...(this.speakers || []), g.player, g.companion, g.companion2])].filter((a) => a !== who && ok(a) && a.pos.distanceTo(who.pos) < 9);
    const to = ok(o.to) ? o.to : near.includes(this._lastWho) ? this._lastWho : near.sort((a, b) => a.pos.distanceTo(who.pos) - b.pos.distanceTo(who.pos))[0];
    this._lastWho = who; this._gaze = { who: ok(who) ? who : null, spk: who, to, near };
    for (const a of near) {   // the bodies (not those a scene moves by hand, sits on the bison or holds in a pose)
      if (a.held || a.scripted || a.mount || a.seat || a.char.pose?.hold || (a !== g.player && a.faceYaw === undefined)) continue;
      const y = Math.atan2(who.pos.x - a.pos.x, who.pos.z - a.pos.z), d = Math.atan2(Math.sin(y - a.yaw), Math.cos(y - a.yaw));
      if (Math.abs(d) > 0.7) { if (a === g.player) this._gaze.turn = y; else a.faceYaw = y; }
    }
  }
  _gazeTick(dt) {
    const G = this._gaze; if (!G) return; const at = (a, p) => { a.talkLook = p; a.char.lookTarget = p; };
    const h = G.spk.char.headPos; for (const a of G.near) at(a, h);
    if (G.who && G.to?.char) at(G.who, G.to.char.headPos);
    if (G.turn !== undefined) { const p = this.game.player; if (p.scripted || p.mount) G.turn = undefined; else p.yaw += Math.atan2(Math.sin(G.turn - p.yaw), Math.cos(G.turn - p.yaw)) * (1 - Math.exp(-5 * dt)); }
  }
  _gazeOff() { const G = this._gaze; if (!G) return; this._gaze = null; for (const a of [G.spk, ...G.near]) { a.talkLook = null; if (a.char) a.char.lookTarget = null; } }
  // ---- sound ----
  mood(m) { this.game.audio.setMood?.(m); }
  // someone speaks: English voice, subtitles in both languages; waits for the line (a tap hurries it)
  async say(who, en, he, o = {}) {
    if (this.skipping) return;
    const g = this.game, name = who === g.player ? g.state.hero.name : who?.nameEn || who?.name || '';
        const F = (t) => g.dialogue._fmt(t); this.subEl.innerHTML = `${name ? `<div class="sn">${name}</div>` : ''}${he ? '' : `<div class="se">${F(en)}</div>`}<div class="sh">${F(he || '')}</div>`; this.subEl.classList.add('show');
    if (o.boom) { this.shake(0.5); g.sky.flash = Math.max(g.sky.flash || 0, 0.35); }
    this.subEl.classList.toggle('boom', !!o.boom);   // the Avatar's voice: many voices at once
    (this.speakers ||= new Set()).add(who); this._gazeSet(who, o);
    if (who?.char && who !== g.player && o.anim !== null) who.char.play(o.anim || 'talk', 0.4);
    if (who?.char) { who.char.smile = o.face === 'smile' ? 1 : 0; who.char.browUp = o.face === 'surprised' || o.face === 'concern' ? 1 : 0; who.char.browDown = o.face === 'angry' ? 1 : 0; }   // angry: a hard frown
    const tap = this._tap(), line = this._line = { wake: this._tapDone, must: mustRead(en, he) };
    await Promise.race([g.dialogue._voiced(g.voice.speak(who || NARRATOR, en, { he: F(he || ''), boom: o.boom }), F(he || en)).then(() => this.wait(o.hold ?? 0.2)), tap]);
    if (this._line === line) this._line = null; this.wakers.delete(line.wake);   // (as long as the voice; the reading time only when there is no voice)
    g.voice.stop(); this.subEl.classList.remove('show');
    if (who?.char && who !== g.player && o.anim !== null && !o.keep) who.char.play(null, 0.5);
  }
  narrate(en, he, o = {}) { return this.say(NARRATOR, en, he, { ...o, anim: null }); }
  // ---- effects ----
  flash(k = 1) { this.game.flash = Math.max(this.game.flash, k); }
  shake(k = 0.5) { this.game.cam.shake = Math.max(this.game.cam.shake, k); }
  after(f) { (this._after ||= []).push(f); }
}
