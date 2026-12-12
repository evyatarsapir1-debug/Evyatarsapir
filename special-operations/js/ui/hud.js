// HUD: compass with the objective bearing, objective text + distance + an on-screen marker, team status, ammo and fire
// mode, health, radio feed, hit markers, a red pulse toward where damage came from, sniper scope overlay with range
// and zero, the squad order menu, prompts, toasts, cinematic bars.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export class HUD {
  constructor(game) {
    this.G = game; this.el = $('hud'); this.strip = $('compassStrip'); this.hitT = 0; this.dmg = 0; this.toastT = 0;
    // compass ticks every 15 degrees over 2 turns
    let h = ''; for (let d = -360; d <= 720; d += 15) { const n = ((d % 360) + 360) % 360, big = n % 45 === 0; h += `<span style="left:${d * 2}px" class="${big ? 'big' : ''}">${big ? DIRS[n / 45] : n % 90 === 0 ? '' : '·'}</span>`; }
    h += '<span class="obj" id="cObj">◆</span>';
    this.strip.innerHTML = h;
  }
  show(v) { this.el.classList.toggle('show', v); }
  objective(title, text) { $('oTitle').textContent = title; $('oText').textContent = text; }
  prompt(html) { if (this.G.input.touch) html = html.replace('<b>F</b>', '<b>פעולה</b>'); if (this._p !== html) { $('prompt').innerHTML = html; this._p = html; } }
  toast(t, sub = '', dur = 3) { $('toast').innerHTML = t + (sub ? `<small>${sub}</small>` : ''); $('toast').style.opacity = 1; this.toastT = dur; }
  hitmark(kill) { const e = $('hitmark'); e.className = kill ? 'kill' : ''; e.style.opacity = 1; this.hitT = kill ? 0.45 : 0.2; this.G.audio.hit(); }
  hurt(from) { this.dmg = Math.min(1, this.dmg + 0.45); }
  cine(on, big = '', small = '') { $('cine').classList.toggle('show', on); $('cineText').innerHTML = on ? `${small}<big>${big}</big>` : ''; }
  fade(v) { $('fade').style.opacity = v; }
  orders(open) { const e = $('orders'); e.classList.toggle('show', open); if (open) e.innerHTML = [['1', 'עקבו אחריי'], ['2', 'עמדו במקום'], ['3', 'התקדמו לנקודה'], ['4', 'תקפו'], ['5', 'פריצה לבית']].map(([k, t]) => `<div><b>${k}</b>${t}</div>`).join(''); }
  update(dt) {
    const G = this.G, P = G.player, cam = G.camera;
    // compass
    const yawDeg = ((-P.yaw * 180 / Math.PI) % 360 + 360) % 360;
    this.strip.style.left = `${210 - yawDeg * 2}px`;
    const M = G.mission, tgt = this.objPos();
    const co = $('cObj');
    if (tgt) { const b = ((Math.atan2(tgt.x - P.pos.x, -(tgt.z - P.pos.z)) * 180 / Math.PI) + 360) % 360; let rel = b - yawDeg; rel = ((rel + 540) % 360) - 180; co.style.left = `${(yawDeg + rel) * 2}px`; co.style.display = ''; }
    else co.style.display = 'none';
    // objective distance + marker
    const mk = $('marker');
    if (tgt) {
      const d = Math.hypot(tgt.x - P.pos.x, tgt.z - P.pos.z); $('oDist').textContent = `${Math.round(d)} מ׳`;
      const v = new THREE.Vector3(tgt.x, (tgt.y ?? G.physics.groundAt(tgt.x, tgt.z, 1e9)) + 2.2, tgt.z).project(cam);
      if (v.z < 1 && Math.abs(v.x) < 1 && Math.abs(v.y) < 1 && !(P.ads && P.W.type === 'sniper')) { mk.style.display = 'block'; mk.style.left = `${(v.x * 0.5 + 0.5) * innerWidth}px`; mk.style.top = `${(-v.y * 0.5 + 0.5) * innerHeight}px`; mk.innerHTML = `<span>${Math.round(d)} מ׳</span>`; }
      else mk.style.display = 'none';
    } else { $('oDist').textContent = ''; mk.style.display = 'none'; }
    // ammo
    const W = P.W, A = P.ammo[P.cur];
    if (W && A) { $('aName').textContent = W.short; $('aMag').textContent = A.mag; $('aRes').textContent = '/ ' + A.res; $('aMode').textContent = P.reloadT > 0 ? 'טוען...' : W.modes[P.mode] + (W.type === 'sniper' ? `  ·  ZERO ${P.zero || 300}m` : '') + (P.grenades ? `  ·  GRENADE ×${P.grenades}` : ''); }
    $('hFill').style.width = `${P.health}%`; $('hFill').style.background = P.health < 35 ? '#d2483c' : '#e8e4d8';
    // crosshair: hidden when aiming, spread with movement
    const cr = $('cross'), sp = 6 + Math.min(1, P.hSpeed / 4) * 14 + (P.stance === 0 ? 4 : 0) + (P.grounded ? 0 : 12);
    cr.style.setProperty('--sp', sp + 'px'); cr.style.opacity = P.ads || P.sprinting || G.cinematic ? 0 : 0.85;
    // sniper scope
    const scoped = P.ads && W?.type === 'sniper' && cam.fov < (G.settings.fov || 72) / 3;
    $('scope').classList.toggle('show', !!scoped); $('prompt').style.visibility = scoped ? 'hidden' : '';
    if (scoped) {
      const h = G.physics.ray(cam.position.x, cam.position.y, cam.position.z, ...new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).toArray(), 1500);
      $('scInfo').textContent = `${W.zoom[P.zoomIdx]}x   RNG ${h ? Math.round(h.t) + 'm' : '----'}   ZERO ${P.zero || 300}m   ${P.holdBreath ? 'BREATH ' + Math.round(P.breath * 100) + '%' : ''}`;
    }
    // team
    const team = (M?.team || []).filter((a) => !a.offTeam || a.M?.id === 'omer');
    const sq = team.map((a) => `<div class="sq ${a.dead ? 'dead' : ''}"><span>${a.M.short}</span><div class="bar"><i style="width:${Math.max(0, a.h.hp / a.h.maxHp * 100)}%"></i></div><span class="st">${a.dead ? 'נפגע' : a.target ? 'בקרב' : a.reloadT > 0 ? 'טוען' : a.order === 'hold' ? 'עומד' : a.path ? 'בתנועה' : ''}</span></div>`).join('');
    if (sq !== this._sq) { $('squadHud').innerHTML = sq; this._sq = sq; }
    // timers
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) $('hitmark').style.opacity = 0; }
    this.dmg = Math.max(0, this.dmg - dt * 0.8); $('damage').style.opacity = Math.max(this.dmg, P.health < 30 ? 0.35 + Math.sin(G.time * 4) * 0.1 : 0);
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').style.opacity = 0; }
  }
  objPos() {
    const M = this.G.mission; if (!M?.objTarget) return null;
    const list = Array.isArray(M.objTarget) ? M.objTarget : [M.objTarget];
    const alive = list.filter((t) => !t.dead); if (!alive.length) return null;
    // the nearest one (or the average of a group)
    if (alive.length > 2) { const c = new THREE.Vector3(); for (const a of alive) c.add(a.pos); return c.divideScalar(alive.length); }
    const P = this.G.player.pos; return alive.reduce((b, a) => (!b || a.pos.distanceTo(P) < b.distanceTo(P) ? a.pos : b), null);
  }
}
