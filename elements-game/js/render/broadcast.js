// The vision window: a second camera that shows another place live, inside a glowing frame over the picture (the
// Fourfold Seal's vision - Arin, over the sea, sees what is happening at the Sanctum at that very moment).
// It has its own shots (like the cinema's: from / look, moving, following someone, orbiting) and is drawn after the
// main picture into its own rectangle of the screen.
import * as THREE from 'three';
import { clamp, lerp } from '../core/util.js';

const ease = (k) => k * k * (3 - 2 * k);

export class Broadcast {
  constructor(game) {
    this.game = game; this.on = false; this.cam = new THREE.PerspectiveCamera(45, 16 / 9, 0.1, 6000); this.S = null; this.onUpdate = null;
    const el = this.el = document.createElement('div'); el.id = 'bcast';
    el.innerHTML = '<div class="bc-win"></div><div class="bc-scan"></div><div class="bc-glow"></div><div class="bc-lbl"><i></i><span></span></div><div class="bc-card"></div>';
    document.body.appendChild(el);
  }
  open(label = '') {
    this.on = true; this.el.querySelector('.bc-lbl span').textContent = label;
    this.el.classList.remove('closing'); this.el.classList.add('show'); this.game.audio.play('gateOpen', null, 0.25);
  }
  close() { this.el.classList.add('closing'); this.el.classList.remove('show'); setTimeout(() => { if (!this.el.classList.contains('show')) this.on = false; }, 700); this.onUpdate = null; this.S = null; }
  // a short title inside the window ("That same night, at Windmere…")
  async card(text, sec = 2.6) { const c = this.el.querySelector('.bc-card'); c.textContent = text; c.classList.add('show'); await new Promise((r) => setTimeout(r, sec * 1000)); c.classList.remove('show'); }
  fade(o) { this.el.querySelector('.bc-win').style.opacity = o; }   // the window's own picture to black and back
  flash() { const g = this.el.querySelector('.bc-glow'); g.classList.remove('hit'); void g.offsetWidth; g.classList.add('hit'); }
  shake() { this.el.classList.remove('shake'); void this.el.offsetWidth; this.el.classList.add('shake'); }
  shot(from, look, o = {}) {
    const V = (p) => (p ? p.clone() : null);
    this.S = { from: V(from), look: V(look), to: V(o.to), lookTo: V(o.lookTo), dur: o.dur || 4, t: 0, fov: o.fov || 45, follow: o.follow, off: V(o.off), orbit: o.orbit };
    this._apply(0);
  }
  orbit(center, r, h, a0, sweep, o = {}) { const c = center.clone(); this.shot(c, c, { ...o, orbit: { c, r, h, a0, sweep } }); }
  _apply(dt) {
    const S = this.S, g = this.game; if (!S) return;
    S.t += dt; const k = ease(clamp(S.t / S.dur, 0, 1));
    let pos, look;
    if (S.orbit) { const O = S.orbit, a = O.a0 + O.sweep * k; pos = new THREE.Vector3(O.c.x + Math.sin(a) * O.r, O.c.y + O.h, O.c.z + Math.cos(a) * O.r); look = O.c.clone(); }
    else { pos = S.to ? S.from.clone().lerp(S.to, k) : S.from.clone(); look = S.lookTo ? S.look.clone().lerp(S.lookTo, k) : S.look.clone(); }
    if (S.follow) { const f = S.follow.char?.headPos || S.follow.pos; look = f.clone().add(S.look); if (S.off) pos = S.follow.pos.clone().add(S.off); }
    const gy = g.terrain.heightAt(pos.x, pos.z) + 0.4; if (pos.y < gy) pos.y = gy;
    this.cam.position.copy(pos); this.cam.lookAt(look);
    if (Math.abs(this.cam.fov - S.fov) > 0.01) { this.cam.fov = S.fov; this.cam.updateProjectionMatrix(); }
  }
  update(dt) { if (!this.on) return; this._apply(dt); this.onUpdate?.(dt); }
  // drawn after the main picture, into the window's rectangle (the sky dome is moved to this camera for the draw)
  draw() {
    if (!this.on || !this.S) return;
    const g = this.game, R = g.renderer, win = this.el.querySelector('.bc-win'), r = win.getBoundingClientRect(), H = R.domElement.clientHeight, W = R.domElement.clientWidth;
    if (r.width < 8 || r.height < 8) return;
    const asp = r.width / r.height; if (Math.abs(this.cam.aspect - asp) > 0.001) { this.cam.aspect = asp; this.cam.updateProjectionMatrix(); }
    const sk = g.sky, moved = [sk.sky, sk.stars, sk.clouds].filter(Boolean), keep = moved.map((o) => o.position.clone());
    for (const o of moved) o.position.copy(this.cam.position); if (sk.clouds) sk.clouds.position.y = 0;
    const rainC = sk.rainMat?.uniforms?.uC?.value, rc0 = rainC?.clone(); rainC?.copy(this.cam.position);
    try {
      R.setRenderTarget(null); R.setScissorTest(true);
      const x = r.left, y = H - r.bottom; R.setScissor(x, y, r.width, r.height); R.setViewport(x, y, r.width, r.height);
      R.clear(); R.render(g.scene, this.cam);
    } catch (e) { console.warn('broadcast', e); }
    finally {
      R.setScissorTest(false); R.setViewport(0, 0, W, H);
      moved.forEach((o, i) => o.position.copy(keep[i])); if (rc0) rainC.copy(rc0);
    }
  }
}

// a stand-in for the cinema, so that a whole scene can be played inside the vision window while the real camera
// stays where it is (lines, subtitles and voices are the cinema's own)
export function visionDirector(c, B) {
  const D = {
    get skipping() { return c.skipping; },
    wait: (s) => c.wait(s), say: (...a) => c.say(...a), narrate: (...a) => c.narrate(...a), mood: (m) => c.mood(m),
    rel: (...a) => c.rel(...a), head: (...a) => c.head(...a),
    shot: (from, look, o) => B.shot(from, look, o), orbit: (...a) => B.orbit(...a),
    closeUp(a, to = null, side = 1) {
      const h = c.head(a, -0.04);
      if (to) { const th = c.head(to), d = h.clone().sub(th).setY(0).normalize(), r = new THREE.Vector3(-d.z, 0, d.x); const p = th.clone().addScaledVector(d, -0.7).addScaledVector(r, 0.45 * side); p.y += 0.06; B.shot(p, h, { fov: 38 }); }
      else { const p = c.rel(a, 0.45 * side, 0, 1.6); p.y = h.y + 0.04; B.shot(p, h, { fov: 38, to: c.rel(a, 0.3 * side, 0, 1.3).setY(h.y + 0.03), dur: 6 }); }
    },
    async card(t1, t2 = '', t3 = '', sec = 3) { if (c.skipping) return; await B.card([t1, t2, t3].filter(Boolean).join(' · '), sec); },
    async fade(o, sec = 1) { B.fade(1 - o); await c.wait(sec); },
    black() { B.fade(0); },
    flash() { B.flash(); c.game.flash = Math.max(c.game.flash, 0.08); },
    shake() { B.shake(); },
    set onUpdate(f) { B.onUpdate = f; }, get onUpdate() { return B.onUpdate; },
    after: (f) => c.after(f), vision: true, game: c.game,
  };
  return D;
}
