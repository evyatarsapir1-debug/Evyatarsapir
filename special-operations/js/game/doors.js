// Doors in the town's buildings: closed until somebody opens them. You kick one in (F at the door), the team
// breaches the doors on their way (they stop at it for a moment, then kick it in), a grenade blows the doors near
// it off their hinges. The gunmen behind a kicked-in door are caught by surprise for a moment; the gunmen open
// the doors they walk through quietly. A shut door stops people and bullets' line of sight like a wall.
import * as THREE from 'three';

const rnd = (a, b) => a + Math.random() * (b - a);
const _v = new THREE.Vector3();

export class Doors {
  constructor(G) { this.G = G; this.list = G.world.B?.doors || []; this.moving = new Set(); this._pr = false; }
  near(p, r = 1.6) {
    let best = null, bd = r;
    for (const d of this.list) {
      if (d.open || Math.abs(p.y - d.y) > 1.6 || Math.abs(p.x - d.x) > r + 1 || Math.abs(p.z - d.z) > r + 1) continue;
      const dx = p.x - d.x, dz = p.z - d.z, along = Math.abs(dx * d.ux + dz * d.uz), across = Math.abs(dx * d.nx + dz * d.nz);
      if (along > d.w / 2 + 0.35) continue;
      if (across < bd) { bd = across; best = d; }
    }
    return best;
  }
  // how: 'kick' (you / the team), 'blast' (a grenade), 'open' (quietly, by hand)
  breach(d, from, how = 'kick', by) {
    if (!d || d.open) return; const G = this.G; d.open = true; d.how = how;
    G.physics.remove(d.box);
    // it swings away from whoever opens it
    const side = ((from.x - d.x) * d.nx + (from.z - d.z) * d.nz) > 0 ? 1 : -1;
    d.want = side * (how === 'blast' ? 1.75 : how === 'kick' ? 1.62 : 1.45); d.vel = how === 'open' ? 0 : side * (how === 'blast' ? 22 : 14); d.spring = how === 'open' ? 5 : 0;
    this.moving.add(d);
    const y = d.y + 1;
    if (how === 'open') { G.audio.door?.(true, d.x, y, d.z); return; }
    G.audio.thud?.(d.x, y, d.z, how === 'blast' ? 1 : 0.85); G.audio.impact?.('wood', d.x, y, d.z); G.audio.door?.(true, d.x, y, d.z);
    G.fx.puff?.(d.x, y, d.z, 'dust', 8, 0.6, 1.2, 1.4);
    G.alertNoise?.(_v.set(d.x, y, d.z), how === 'blast' ? 40 : 22);
    // the people on the other side: a moment of surprise before they can shoot
    for (const a of G.agents) if (a.team === 'red' && !a.dead && Math.abs(a.pos.y - d.y) < 2 && Math.hypot(a.pos.x - d.x, a.pos.z - d.z) < 6.5) a.fireT = Math.max(a.fireT || 0, rnd(0.7, 1.3));
    if (by === 'player') G.shake = Math.max(G.shake || 0, 0.35);
  }
  nearestShut(p, r) { let best = null, bd = r; for (const d of this.list) { if (d.open || Math.abs(p.y - d.y) > 2) continue; const k = Math.hypot(p.x - d.x, p.z - d.z); if (k < bd) { bd = k; best = d; } } return best; }
  // shut again (a building filled with gunmen again)
  close(d) { d.open = false; d.ang = 0; d.want = 0; this.moving.delete(d); d.box.y = d.y + d.h / 2; d.box.hy = d.h / 2; this.G.world.B.setDoor(d, 0); }
  closeIn(bld) { for (const d of this.list) if (d.open && bld.inside(d.x, d.z, 0.6)) this.close(d); }
  // a grenade: every door around is blown open
  blast(p, r) { for (const d of this.list) if (!d.open && Math.abs(p.y - d.y - 1) < r && Math.hypot(p.x - d.x, p.z - d.z) < r) this.breach(d, p, 'blast'); }
  update(dt) {
    const G = this.G, B = G.world.B;
    // swinging leaves: a fast swing, a little bounce off the stop
    for (const d of this.moving) {
      if (d.spring) { d.ang += (d.want - d.ang) * Math.min(1, dt * d.spring); if (Math.abs(d.want - d.ang) < 0.01) { d.ang = d.want; this.moving.delete(d); } }
      else { d.ang += d.vel * dt; if (Math.abs(d.ang) >= Math.abs(d.want)) { d.ang = d.want; d.spring = 6; d.want *= 0.93; } }   // hits the stop, bounces back a little
      B.setDoor(d, d.ang);
    }
    if (!this.list.length || G.state !== 'playing') return;
    // the AI: the team kicks in the doors on its way, the gunmen open them by hand
    if ((this.aiT = (this.aiT || 0) - dt) <= 0) {
      this.aiT = 0.1;
      for (const a of G.agents) {
        if (a.dead || a.seatedIn || !a.path) continue;
        const d = this.near(a.pos, 0.95); if (!d) { a.doorT = 0; continue; }
        if (a.team === 'blue') { a.doorT = (a.doorT || 0) + 0.1; a.h.wish.set(0, 0, 0); if (a.doorT > 0.6) { this.breach(d, a.pos, 'kick', a); a.doorT = 0; } }
        else this.breach(d, a.pos, 'open', a);
      }
    }
    // you: F at a shut door kicks it in
    const P = G.player, el = document.getElementById('prompt');
    const d = !P.vehicle && !P.dead ? this.near(P.pos, 1.5) : null;
    if (d && (!el.textContent || this._pr)) {
      if (!this._pr) { G.hud.prompt('<b>F</b> 🚪 פרוץ את הדלת'); this._pr = true; }
      if (G.input.hit('KeyF')) { G.input.pressed.delete('KeyF'); this.breach(d, P.pos, 'kick', 'player'); G.vm?.kick?.(); G.hud.prompt(''); this._pr = false; }
    } else if (this._pr) { this._pr = false; if (/פרוץ את הדלת/.test(el.textContent)) G.hud.prompt(''); }
  }
}
