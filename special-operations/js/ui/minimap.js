// The minimap: a top-down map of the whole area drawn once (terrain shading, roads, the runway, every building and
// wall from the collision world, place names), shown as a round radar that turns with you (your view is always
// up). On it: you, your team, enemies who have shown themselves (shooting, or seen by the team), vehicles, the
// objective (pinned to the rim with an arrow when it is farther than the map shows) and a squad move order.
import * as THREE from 'three';
import { MAP, PLACES, heightAt } from '../world/terrain.js';

const RES = 1024;
export class Minimap {
  constructor(G) {
    this.G = G; this.el = document.getElementById('minimap'); this.ctx = this.el.getContext('2d'); this.t = 0; this.range = 140;
    this.bg = null;
  }
  // the static map image: 1600 m on 1024 px
  build() {
    const c = document.createElement('canvas'); c.width = c.height = RES; const x = c.getContext('2d'), G = this.G;
    const S = MAP.size, x0 = MAP.cx - S / 2, z0 = MAP.cz - S / 2, k = RES / S;
    const N = 256, step = S / N, img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const wx = x0 + (i + 0.5) * step, wz = z0 + (j + 0.5) * step, h = heightAt(wx, wz), hx = heightAt(wx + 3, wz) - h, hz = heightAt(wx, wz + 3) - h;
      const shade = Math.max(-1, Math.min(1, (-hx - hz) * 0.25)), sl = Math.min(1, Math.hypot(hx, hz) / 3);
      let r = 150 + h * 1.2 + shade * 30, g = 128 + h * 1.0 + shade * 26, b = 92 + h * 0.6 + shade * 20;
      r = r * (1 - sl * 0.25); g = g * (1 - sl * 0.28); b = b * (1 - sl * 0.2);
      const o = (j * N + i) * 4; img.data[o] = r; img.data[o + 1] = g; img.data[o + 2] = b; img.data[o + 3] = 255;
    }
    const tmp = document.createElement('canvas'); tmp.width = tmp.height = N; tmp.getContext('2d').putImageData(img, 0, 0);
    x.imageSmoothingEnabled = true; x.drawImage(tmp, 0, 0, RES, RES);
    const W = (px, pz) => [(px - x0) * k, (pz - z0) * k];
    // the road, the wadi
    const line = (pts, col, w) => { x.strokeStyle = col; x.lineWidth = w; x.lineJoin = 'round'; x.beginPath(); pts.forEach(([px, pz], i) => { const [a, b] = W(px, pz); i ? x.lineTo(a, b) : x.moveTo(a, b); }); x.stroke(); };
    line(PLACES.wadi, 'rgba(110,90,60,.55)', 9); line(PLACES.road, 'rgba(90,72,52,.9)', 4);
    // the runway
    const A = PLACES.airstrip; { const [a, b] = W(A.x - A.len / 2, A.z - A.w / 2); x.fillStyle = '#3c3c3a'; x.fillRect(a, b, A.len * k, A.w * k); x.fillStyle = '#ddd'; for (let i = 0; i < A.len; i += 30) x.fillRect(a + i * k, b + A.w * k / 2 - 0.5, 8 * k, 1); }
    // every wall / building / big object in the collision world
    for (const bx of G.physics.boxes) {
      if (bx.y + bx.hy < 0.6 || bx.y < -100 || bx.hx * bx.hz < 0.15) continue;
      const [cx, cz] = W(bx.x, bx.z), tall = bx.y + bx.hy;
      x.save(); x.translate(cx, cz); x.rotate(-bx.yaw);
      x.fillStyle = tall > 2.5 ? 'rgba(70,64,56,.95)' : 'rgba(96,88,74,.85)'; x.fillRect(-bx.hx * k, -bx.hz * k, Math.max(1, bx.hx * 2 * k), Math.max(1, bx.hz * 2 * k));
      x.restore();
    }
    // names
    x.font = 'bold 13px Arial'; x.textAlign = 'center'; x.fillStyle = 'rgba(255,240,210,.9)'; x.strokeStyle = 'rgba(0,0,0,.6)'; x.lineWidth = 3;
    for (const [t, px, pz] of [['בסיס גדעון', 0, -95], ['כפר סאחל', PLACES.village.x, PLACES.village.z - 140], ['מחסן הנשק', PLACES.depot.x, PLACES.depot.z - 60], ['מסלול', A.x, A.z + 36], ['הרכס', PLACES.ridge.x - 40, PLACES.ridge.z], ['מחנה', PLACES.camp.x, PLACES.camp.z - 50], ['אנטנה', PLACES.radar.x, PLACES.radar.z - 45], ['מחסום', -4, -330]]) { const [a, b] = W(px, pz); x.strokeText(t, a, b); x.fillText(t, a, b); }
    this.bg = c; this.k = k; this.x0 = x0; this.z0 = z0;
  }
  update(dt) {
    const G = this.G; if (!this.bg) return;
    if ((this.t -= dt) > 0) return; this.t = 1 / 20;
    const c = this.el, x = this.ctx, w = c.width, r = w / 2, P = G.player, cam = G.camera;
    const v = G.vehicles?.cur, want = v ? (v.kind === 'car' ? 230 : 520) : 140; this.range += (want - this.range) * 0.08;
    const s = r / this.range;   // px per metre on the minimap
    const d = new THREE.Vector3(0, 0, -1).applyQuaternion(cam.quaternion), yaw = Math.atan2(-d.x, -d.z);
    const px = cam.position.x, pz = cam.position.z;
    x.clearRect(0, 0, w, w); x.save(); x.beginPath(); x.arc(r, r, r - 2, 0, Math.PI * 2); x.clip();
    x.fillStyle = '#2a261f'; x.fillRect(0, 0, w, w);
    x.translate(r, r); x.rotate(yaw); x.scale(s / this.k, s / this.k); x.translate(-(px - this.x0) * this.k, -(pz - this.z0) * this.k);
    x.globalAlpha = 0.92; x.drawImage(this.bg, 0, 0); x.globalAlpha = 1;
    x.restore();
    // a world point to the minimap (and whether it is off the edge)
    const cs = Math.cos(yaw), sn = Math.sin(yaw);
    const M = (wx, wz) => { const dx = (wx - px) * s, dz = (wz - pz) * s; return [r + dx * cs - dz * sn, r + dx * sn + dz * cs]; };
    const dot = (wx, wz, col, rad = 3.2, ring) => { const [a, b] = M(wx, wz); if (Math.hypot(a - r, b - r) > r - 4) return; x.fillStyle = col; x.beginPath(); x.arc(a, b, rad, 0, Math.PI * 2); x.fill(); if (ring) { x.strokeStyle = ring; x.lineWidth = 1.2; x.stroke(); } };
    // vehicles
    for (const vh of G.vehicles?.list || []) { if (vh === v) continue; const [a, b] = M(vh.pos.x, vh.pos.z); if (Math.hypot(a - r, b - r) > r - 6) continue; x.save(); x.translate(a, b); x.rotate(yaw - vh.yaw); x.fillStyle = vh.dead ? 'rgba(80,80,80,.8)' : 'rgba(235,235,225,.9)'; if (vh.kind === 'car') x.fillRect(-2.5, -4.5, 5, 9); else { x.fillRect(-1.2, -6, 2.4, 12); x.fillRect(-6, -1.2, 12, 2.4); } x.restore(); }
    // enemies that gave themselves away: firing, or engaged by your team
    const M2 = G.mission;
    if (M2) {
      const spotted = new Set(); for (const a of M2.team) if (!a.dead && a.target && a.target.agent) spotted.add(a.target.agent);
      for (const e of M2.enemies) if (!e.dead && (spotted.has(e) || G.time - (e.lastShotT || -99) < 2.5)) dot(e.pos.x, e.pos.z, '#e0402f', 3.4, 'rgba(0,0,0,.5)');
      for (const a of M2.team) if (!a.dead && !a.seatedIn && !a.offTeam) dot(a.pos.x, a.pos.z, '#58a6ff', 3.4, 'rgba(0,0,0,.5)');
      if (M2.hostage && !M2.hostage.dead) dot(M2.hostage.pos.x, M2.hostage.pos.z, '#ffffff', 3);
    }
    // open world: enemy positions (red = held by the enemy, green = cleared), pinned to the rim when far
    for (const z of M2?.zones || []) {
      let [a, b] = M(z.x, z.z); const dd = Math.hypot(a - r, b - r), lim = r - 6, col = z.state === 'clear' ? '#5fbf6a' : '#e0402f';
      if (dd > lim) { if (z.state === 'clear') continue; const ang = Math.atan2(b - r, a - r); a = r + Math.cos(ang) * lim; b = r + Math.sin(ang) * lim; x.fillStyle = col; x.beginPath(); x.arc(a, b, z === M2.cur ? 4 : 2.6, 0, Math.PI * 2); x.fill(); continue; }
      x.strokeStyle = col; x.lineWidth = 2; x.setLineDash(z.state === 'clear' ? [] : [4, 3]); x.beginPath(); x.arc(a, b, Math.max(5, z.r * s), 0, Math.PI * 2); x.stroke(); x.setLineDash([]);
      if (z.state === 'clear') { x.fillStyle = col; x.font = 'bold 12px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('✓', a, b); }
    }
    // a squad move order
    const tm = G.teamMarker; if (tm && G.time < tm.t) { const [a, b] = M(tm.x, tm.z); x.strokeStyle = '#58a6ff'; x.lineWidth = 2; x.beginPath(); x.moveTo(a - 4, b - 4); x.lineTo(a + 4, b + 4); x.moveTo(a + 4, b - 4); x.lineTo(a - 4, b + 4); x.stroke(); }
    // the objective: a diamond, pinned to the rim with an arrow when out of range
    const T = G.hud.objPos();
    if (T) {
      let [a, b] = M(T.x, T.z); const dd = Math.hypot(a - r, b - r), lim = r - 9;
      x.fillStyle = '#ffd36b'; x.strokeStyle = '#000'; x.lineWidth = 1.2;
      if (dd > lim) { const ang = Math.atan2(b - r, a - r); a = r + Math.cos(ang) * lim; b = r + Math.sin(ang) * lim; x.save(); x.translate(a, b); x.rotate(ang); x.beginPath(); x.moveTo(7, 0); x.lineTo(-5, -6); x.lineTo(-5, 6); x.closePath(); x.fill(); x.stroke(); x.restore(); }
      else { x.save(); x.translate(a, b); x.rotate(Math.PI / 4); x.fillRect(-4.5, -4.5, 9, 9); x.strokeRect(-4.5, -4.5, 9, 9); x.restore(); }
    }
    // you
    x.save(); x.translate(r, r); x.fillStyle = '#fff'; x.strokeStyle = '#000'; x.lineWidth = 1.5; x.beginPath(); x.moveTo(0, -7); x.lineTo(5, 6); x.lineTo(0, 3); x.lineTo(-5, 6); x.closePath(); x.fill(); x.stroke(); x.restore();
    // north on the rim, the range
    const na = -Math.PI / 2 + yaw, nx = r + Math.cos(na) * (r - 9), ny = r + Math.sin(na) * (r - 9);
    x.fillStyle = '#d6b15e'; x.font = 'bold 11px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText('N', nx, ny);
    x.strokeStyle = 'rgba(214,177,94,.7)'; x.lineWidth = 2; x.beginPath(); x.arc(r, r, r - 1.5, 0, Math.PI * 2); x.stroke();
  }
}
