// HUD: compass with the objective bearing, objective text + distance + an on-screen marker, team status, ammo and fire
// mode, health, radio feed, hit markers, a red pulse toward where damage came from, sniper scope overlay with range
// and zero, the squad order menu, prompts, toasts, cinematic bars.
import * as THREE from 'three';

const $ = (id) => document.getElementById(id);
const DIRS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
export const ORDERS = [['1', 'עקבו אחריי', '➜'], ['2', 'המתינו כאן', '✋'], ['3', 'התקדמו לנקודה', '⌖'], ['4', 'התכנסו לידי', '◎'], ['5', 'חזרו אליי', '↩'], ['6', 'תקפו', '✦'], ['7', 'פריצה לבית', '⇥'], ['8', 'נהג — אסוף אותי', '🚙'], ['9', 'תגבורת מהבסיס', '✚']];
const _p = new THREE.Vector3();
export class HUD {
  constructor(game) {
    this.G = game; this.el = $('hud'); this.strip = $('compassStrip'); this.hitT = 0; this.dmg = 0; this.toastT = 0;
    // compass ticks every 15 degrees over 2 turns
    let h = ''; for (let d = -360; d <= 720; d += 15) { const n = ((d % 360) + 360) % 360, big = n % 45 === 0; h += `<span style="left:${d * 2}px" class="${big ? 'big' : ''}">${big ? DIRS[n / 45] : n % 90 === 0 ? '' : '·'}</span>`; }
    h += '<span class="obj" id="cObj">◆</span>';
    this.strip.innerHTML = h;
  }
  show(v) { this.el.classList.toggle('show', v); }
  objective(title, text, quiet) {
    $('objective').style.display = text ? '' : 'none';
    $('oTitle').textContent = this.G.input.touch || !text ? '' : title; $('oText').textContent = this.G.input.touch ? String(text).replace(/\(F\)/g, '(כפתור פעולה)').replace(/\bF\b/g, 'פעולה') : text;
    if (!quiet) { const e = $('objective'); e.classList.remove('new'); void e.offsetWidth; e.classList.add('new'); this.G.audio.ui?.('objective'); this.resetAway(); if (text) this.toast('משימה', $('oText').textContent, 4); }
  }
  // prompts are collected during the frame and shown once (whoever asks last this frame wins; owner says who)
  prompt(html, owner = null) { if (html && owner !== 'veh' && this.G.player.vehicle) return; if (this.G.input.touch) html = html.replace('<b>F</b>', '<b>פעולה</b>'); this._want = html; this.owner = owner; if (html) this.setFrame = this.G.frameNo; }
  // forget how close you got to the objective (new objective, back at the base, mission again): no stale "moving away"
  resetAway() { this.minD = 1e9; this.awayOn = false; this.awayTurn = null; this.objKey = undefined; $('away').classList.remove('show'); $('oDist').classList.remove('away'); }
  toast(t, sub = '', dur = 3) { $('toast').innerHTML = t + (sub ? `<small>${sub}</small>` : ''); $('toast').style.opacity = 1; this.toastT = dur; }
  hitmark(kill) { const e = $('hitmark'); e.className = kill ? 'kill' : ''; e.style.opacity = 1; this.hitT = kill ? 0.45 : 0.2; this.G.audio.hit(); }
  hurt(from) { this.dmg = Math.min(1, this.dmg + 0.45); }
  cine(on, big = '', small = '') { $('cine').classList.toggle('show', on); $('cineText').innerHTML = on ? `${small}<big>${big}</big>` : ''; }
  fade(v) { $('fade').style.opacity = v; }
  squads(open, list, pick) {
    let e = $('squadMenu'); if (!e) { e = document.createElement('div'); e.id = 'squadMenu'; document.body.appendChild(e);
      e.addEventListener('pointerup', (ev) => { const b = ev.target.closest('[data-k]'); if (b && !b.disabled) { ev.preventDefault(); this._pick?.(+b.dataset.k); } }); }
    this._pick = pick; e.classList.toggle('show', open); if (!open) return;
    const P = this.G.player.pos;
    e.innerHTML = `<div class="sm-h">צוותים — מי איתך?<button data-k="0" class="sm-x">✕</button></div>` + list.map((g, i) => { const live = g.list.filter((a) => !a.dead), d = live[0] ? Math.round(live[0].pos.distanceTo(P)) : 0, st = g.joined ? 'איתך' : g.coming ? 'בדרך אליך' : !live.length ? 'אין' : '', off = !!st;
      return `<div class="sm-row"><div class="sm-n"><b>חוליית ${g.name}</b><span>${live.length} לוחמים${off ? ' · ' + st : ' · ' + d + ' מ׳'}</span></div>${g.joined || g.coming ? `<button data-k="${100 + i}" class="sm-leave">👋 עזיבה</button>` : `<button data-k="${i * 2 + 1}" ${off ? 'disabled' : ''}>🚙 ברכב<i>${i * 2 + 1}</i></button><button data-k="${i * 2 + 2}" ${off ? 'disabled' : ''}>🏃 ברגל<i>${i * 2 + 2}</i></button>`}</div>`; }).join('');
  }
  orders(open) { const e = $('orders'); e.classList.toggle("show", open); $("hud").classList.toggle("ordOpen", open); if (open) e.innerHTML = ORDERS.map(([k, t, ic]) => `<div><i>${ic}</i><b>${k}</b>${t}</div>`).join(''); }
  update(dt) {
    const G = this.G, P = G.player, cam = G.camera;
    // compass
    const cd = _p.set(0, 0, -1).applyQuaternion(cam.quaternion), camYaw = Math.atan2(-cd.x, -cd.z);
    const yawDeg = ((-camYaw * 180 / Math.PI) % 360 + 360) % 360;
    this.strip.style.left = `${210 - yawDeg * 2}px`;
    const M = G.mission, tgt = this.objPos();
    const co = $('cObj');
    if (tgt) { const b = ((Math.atan2(tgt.x - cam.position.x, -(tgt.z - cam.position.z)) * 180 / Math.PI) + 360) % 360; let rel = b - yawDeg; rel = ((rel + 540) % 360) - 180; co.style.left = `${(yawDeg + rel) * 2}px`; co.style.display = ''; }
    else co.style.display = 'none';
    // objective distance + marker: on the target when you can see it, on the edge of the screen (an arrow toward it)
    // when it is to the side or behind you
    const mk = $('marker'), cp = cam.position;
    if (tgt) {
      const d = Math.hypot(tgt.x - cp.x, tgt.z - cp.z), dt0 = `${Math.round(d)} מ׳`; $('oDist').textContent = this.awayOn && G.input.touch && this.awayTurn ? `↩ מתרחק מהיעד · ${this.awayTurn} · ${dt0}` : dt0;
      const v = _p.set(tgt.x, (tgt.y ?? G.physics.groundAt(tgt.x, tgt.z, 1e9)) + 2.2, tgt.z).project(cam);
      const scoped = P.ads && P.W?.type === 'sniper';
      if (scoped) mk.style.display = 'none';
      else {
        mk.style.display = 'block';
        const W = innerWidth, H = innerHeight, m = 46;
        if (v.z < 1 && Math.abs(v.x) < 0.94 && Math.abs(v.y) < 0.9) { mk.className = ''; mk.style.left = `${(v.x * 0.5 + 0.5) * W}px`; mk.style.top = `${(-v.y * 0.5 + 0.5) * H}px`; mk.style.transform = ''; this.mkHtml(mk, `<span>${dt0}</span>`); }
        else {
          // direction in screen space (behind you: mirrored)
          let sx = v.x, sy = v.y; if (v.z > 1) { sx = -sx; sy = -sy; } if (Math.abs(sx) < 1e-3 && Math.abs(sy) < 1e-3) sy = -1;
          const a = Math.atan2(-sy, sx), cx = W / 2, cy = H / 2, kx = (W / 2 - m) / Math.abs(Math.cos(a) || 1e-6), ky = (H / 2 - m) / Math.abs(Math.sin(a) || 1e-6), k = Math.min(kx, ky);
          mk.className = 'edge'; mk.style.left = `${cx + Math.cos(a) * k}px`; mk.style.top = `${cy + Math.sin(a) * k}px`;
          this.mkHtml(mk, `<i style="transform:rotate(${a}rad)"></i><span>${dt0}</span>`, a);
        }
      }
      // moving away from the objective: say so, and which way to turn
      const key = M?.objTarget; if (key !== this.objKey) { this.objKey = key; this.minD = d; if (this.awayOn) $('away').classList.remove('show'); this.awayOn = false; }
      this.minD = Math.min(this.minD ?? d, d);
      const away = d > 45 && d > this.minD + 35;
      if (away !== this.awayOn) { this.awayOn = away; if (!away) $('oDist').classList.remove('away'); $('away').classList.toggle('show', away); if (away) G.audio.ui?.('away'); if (!away) this.minD = d; }
      if (away && (this.awayT = (this.awayT || 0) - dt) < 0) {
        this.awayT = 0.3;
        const b = Math.atan2(tgt.x - cp.x, -(tgt.z - cp.z)) * 180 / Math.PI, rel = ((b - yawDeg + 540) % 360) - 180;
        const turn = Math.abs(rel) < 25 ? 'המשך ישר' : Math.abs(rel) > 140 ? 'הסתובב אחורה' : rel > 0 ? 'פנה ימינה' : 'פנה שמאלה';
        $('away').innerHTML = `<b>אתה מתרחק מהיעד</b><span>${turn} · ${dt0}</span>`;
        this.awayTurn = turn; if (G.input.touch) $('oDist').classList.add('away');
      }
    } else { $('oDist').textContent = ''; mk.style.display = 'none'; if (this.awayOn) { this.awayOn = false; $('away').classList.remove('show'); } }
    // the prompt (collected during the frame)
    if ((this._want ?? '') !== (this._p ?? '')) { $('prompt').innerHTML = this._want || ''; this._p = this._want || ''; }
    // driving / flying: the vehicle panel instead of the weapon
    const R = G.vehicles?.readout();
    this.el.classList.toggle('inveh', !!R);
    if (R) {
      const vh = G.vehicles.cur, kind = vh.kind;
      const hint = R.pass ? (G.input.touch ? '' : 'נוסע · F לעצור ולרדת · V מצלמה · T פקודות') : G.input.touch ? '' : { car: 'W/S גז·בלם · A/D הגה · Space בלם יד · H צופר' + (vh.D.siren ? ' · L סירנה' : '') + ' · V מצלמה · F יציאה', heli: 'Space עלייה · C ירידה · W/S קדימה·אחורה · A/D סיבוב · Q/E הצידה · V מצלמה · F יציאה (על הקרקע)', plane: 'Space/C מצערת · W/S אף למעלה·למטה · A/D הטיה · V מצלמה · F יציאה (בעצירה)' }[kind];
      const html = `<div class="v-name">${vh.name}</div><div class="v-speed">${R.speed}<small>קמ״ש</small></div><div class="v-sub">${R.sub}</div><div class="v-hull"><i style="width:${Math.max(0, R.hull * 100)}%;background:${R.hull < 0.3 ? '#d2483c' : '#e8e4d8'}"></i></div>${hint ? `<div class="v-hint">${hint}</div>` : ''}`;
      if (html !== this._vh) { $('veh').innerHTML = html; this._vh = html; }
    }
    // ammo
    const W = P.W, A = P.ammo[P.cur];
    if (W && A) { $('aName').textContent = W.short; $('aMag').textContent = A.mag; $('aRes').textContent = '/ ' + A.res; $('aMode').textContent = P.reloadT > 0 ? 'טוען...' : W.modes[P.mode] + (W.type === 'sniper' ? `  ·  ZERO ${P.zero || 300}m` : '') + (P.grenades ? `  ·  GRENADE ×${P.grenades}` : ''); }
    $('hFill').style.width = `${P.health}%`; $('hFill').style.background = P.health < 35 ? '#d2483c' : '#e8e4d8';
    // crosshair: hidden when aiming, spread with movement
    const cr = $('cross'), sp = 6 + Math.min(1, P.hSpeed / 4) * 14 + (P.stance === 0 ? 4 : 0) + (P.grounded ? 0 : 12);
    cr.style.setProperty('--sp', sp + 'px'); cr.style.opacity = P.ads || P.sprinting || G.cinematic || P.vehicle ? 0 : 0.85;
    // sniper scope
    const scoped = P.ads && W?.type === 'sniper' && cam.fov < (G.settings.fov || 72) / 3;
    $('scope').classList.toggle('show', !!scoped); $('prompt').style.visibility = scoped ? 'hidden' : '';
    if (scoped) {
      const h = G.physics.ray(cam.position.x, cam.position.y, cam.position.z, ...new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion).toArray(), 1500);
      let rt = h ? h.t : 1e9; { const o = cam.position, d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion); for (const a of G.actors) { if (a.dead || a.pos.distanceTo(o) > Math.min(rt, 1500) + 2) continue; const r = a.hitTest(o, d, Math.min(rt, 1500)); if (r && r.t < rt) rt = r.t; } }
      $('scRng').textContent = rt < 1e9 ? Math.round(rt) + 'm' : '';
      $('scInfo').textContent = `${Math.round(P.scopeMag || 6)}x   RNG ${h ? Math.round(h.t) + 'm' : '----'}   ZERO ${P.zero || 300}m   ${P.holdBreath ? 'BREATH ' + Math.round(P.breath * 100) + '%' : ''}`;
    }
    // team
    const team0 = (M?.team || []).filter((a) => !a.offTeam || a.M?.id === 'omer'), more = team0.length > 6 ? team0.slice(6).filter((a) => !a.dead).length : 0, team = team0.slice(0, 6);
    const sq = (more ? [...team, { more }] : team).map((a) => a.more ? `<div class="sq"><span>+${a.more} לוחמים</span></div>` : `<div class="sq ${a.dead ? 'dead' : ''}"><span>${a.M.short}</span><div class="bar"><i style="width:${Math.max(0, a.h.hp / a.h.maxHp * 100)}%"></i></div><span class="st">${a.dead ? 'נפגע' : a.target ? 'בקרב' : a.reloadT > 0 ? 'טוען' : a.order === 'hold' ? 'עומד' : a.path ? 'בתנועה' : ''}</span></div>`).join('');
    if (sq !== this._sq) { $('squadHud').innerHTML = sq; this._sq = sq; }
    // timers
    if (this.hitT > 0) { this.hitT -= dt; if (this.hitT <= 0) $('hitmark').style.opacity = 0; }
    this.dmg = Math.max(0, this.dmg - dt * 0.8); $('damage').style.opacity = Math.max(this.dmg, P.health < 30 ? 0.35 + Math.sin(G.time * 4) * 0.1 : 0);
    if (this.toastT > 0) { this.toastT -= dt; if (this.toastT <= 0) $('toast').style.opacity = 0; }
  }
  // zoom level readout (pinch): a small badge that fades
  zoom(z, label) { const e = $('zoomBadge'); if (!e) return; e.textContent = label ? label : z < 0.95 ? 'מבט מאחור' : z < 1.05 ? '1×' : z.toFixed(1) + '×'; e.classList.add('show'); clearTimeout(this._zbT); this._zbT = setTimeout(() => e.classList.remove('show'), 900); }
  mkHtml(mk, h) { if (mk._h !== h) { mk.innerHTML = h; mk._h = h; } }
  objPos() {
    const M = this.G.mission; if (!M?.objTarget) return null;
    const list = Array.isArray(M.objTarget) ? M.objTarget : [M.objTarget];
    const alive = list.filter((t) => !t.dead); if (!alive.length) return null;
    // the nearest one (or the average of a group)
    if (alive.length > 2) { const c = new THREE.Vector3(); for (const a of alive) c.add(a.pos); return c.divideScalar(alive.length); }
    const P = this.G.player.pos; return alive.reduce((b, a) => (!b || a.pos.distanceTo(P) < b.distanceTo(P) ? a.pos : b), null);
  }
}
