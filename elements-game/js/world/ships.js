// Ships that really sail: the Fire Navy's iron ships patrolling between the Fire Isles and the eastern coast, merchant
// sailboats crossing to Ashport, and fishing boats off Iskarra. Each follows its own looping course at its own speed,
// rocking on the swell, smoke rising from the iron stacks. Far away ones are not drawn.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { OUTER, ISLES, ESEA_X } from './layout.js';
import { heightAnalytic } from './height.js';
import { hullGeometry, sailGeometry, shipTexture } from './shipkit.js';

const COURSES = [
  { kind: 'iron', speed: 7, pts: [[2150, -300], [2400, 900], [3000, 1150], [3700, 700], [3800, -400], [3100, -700], [2400, -600]] },
  { kind: 'iron', speed: 6, pts: [[3800, -400], [3100, -700], [2400, -600], [2150, -300], [2400, 900], [3000, 1150], [3700, 700]] },
  { kind: 'iron', speed: 8, pts: [[2200, -1400], [2900, -1600], [3300, -1100], [2900, -500], [2250, -800]] },
  { kind: 'sail', speed: 9, pts: [[2080, 620], [2350, -200], [2500, -900], [2620, -980], [2350, -400], [2120, 400]] },
  { kind: 'sail', speed: 8, pts: [[2100, 700], [2600, 1600], [3300, 1700], [3600, 1500], [3000, 1300], [2300, 1000]] },
  { kind: 'fish', speed: 4, pts: [[-400, -3480], [100, -3600], [500, -3520], [200, -3450], [-200, -3430]] },
  { kind: 'fish', speed: 3.5, pts: [[-700, -3500], [-1100, -3650], [-1500, -3550], [-1000, -3460]] },
];
function hullGeo(L, W, H) {   // a real lofted hull (bow toward +z), its gunwale at y = H, keel at y = -H
  return [hullGeometry({ L: L * 1.15, B: W * 2, D: H * 2, draft: H, sheer: H * 0.35, stern: 0.7, flare: 0.08, round: 0.5, bilge: 2.4, ring: 8, stations: 20 })];
}
export class Ships {
  constructor(game) {
    this.game = game; this.list = [];
    const iron = new THREE.MeshStandardMaterial({ map: shipTexture('iron'), roughness: 0.6, metalness: 0.45, side: THREE.DoubleSide }), red = new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.85, side: THREE.DoubleSide });
    const wood = new THREE.MeshStandardMaterial({ map: shipTexture('planks'), roughness: 0.88, side: THREE.DoubleSide }), sail = new THREE.MeshStandardMaterial({ map: shipTexture('sail'), roughness: 0.9, side: THREE.DoubleSide });
    const box = (w, h, d, x, y, z) => { const b = new THREE.BoxGeometry(w, h, d); b.translate(x, y, z); return b; };
    const cyl = (r, h, x, y, z) => { const c = new THREE.CylinderGeometry(r, r * 1.1, h, 8); c.translate(x, y, z); return c; };
    // iron warship (~35 m): hull, deck house, bridge, smoke stack
    this.parts = {
      iron: [[mergeGeometries([...hullGeo(32, 5.5, 3.2), box(8, 0.5, 30, 0, 3.1, 0), box(6, 5, 8, 0, 5.6, -6), box(4.6, 3, 5, 0, 9.6, -7), cyl(1.2, 9, 0, 9.5, -11)]), iron],
        [mergeGeometries([(() => { const f = new THREE.PlaneGeometry(3.6, 2); f.translate(1.8, 14.5, -7); return f; })(), box(0.05, 3, 2.6, 3.06, 6, -6), box(0.05, 3, 2.6, -3.06, 6, -6)]), red]],
      sail: [[mergeGeometries([...hullGeo(14, 2.6, 1.6), box(0.25, 12, 0.25, 0, 7, 0.5), box(0.15, 0.15, 6, 0, 4, -1.5)]), wood],
        [(() => { const s = sailGeometry(5.4, 9, 0.12); s.rotateY(Math.PI / 2); s.translate(0, 8, -1.2); return s; })(), sail]],
      fish: [[mergeGeometries([...hullGeo(8, 1.6, 1.1), box(0.15, 6, 0.15, 0, 3.6, 0.3)]), wood],
        [(() => { const s = sailGeometry(3, 4.5, 0.12); s.rotateY(Math.PI / 2); s.translate(0, 4, -0.6); return s; })(), sail]],
    };
    for (const c of COURSES) {
      const grp = new THREE.Group();
      for (const [geo, mat] of this.parts[c.kind]) { const m = new THREE.Mesh(geo, mat); m.castShadow = true; m.receiveShadow = true; grp.add(m); }
      grp.visible = false; game.scene.add(grp);
      // the course, kept out at sea: points every 60 m, any that fall on land pushed out into deep water
      const raw = []; c.pts.forEach(([x, z], i) => { const [x2, z2] = c.pts[(i + 1) % c.pts.length], n = Math.max(1, Math.ceil(Math.hypot(x2 - x, z2 - z) / 60)); for (let k = 0; k < n; k++) raw.push([x + (x2 - x) * k / n, z + (z2 - z) * k / n]); });
      for (const q of raw) for (let it = 0; it < 80 && heightAnalytic(q[0], q[1]) > -3; it++) {
        if (q[1] < -3000) { q[1] -= 15; continue; }
        let best = null, bd = 1e9; for (const I of ISLES) { const d = Math.hypot(q[0] - I.x, q[1] - I.z) - I.r; if (d < bd) { bd = d; best = I; } }
        if (q[0] < ESEA_X + 200 && bd > 150) { q[0] += 15; continue; }
        const dx = q[0] - best.x, dz = q[1] - best.z, l = Math.hypot(dx, dz) || 1; q[0] += dx / l * 15; q[1] += dz / l * 15;
      }
      const pts = raw.map(([x, z], i) => { const a = raw[(i + raw.length - 1) % raw.length], b = raw[(i + 1) % raw.length]; return new THREE.Vector3((a[0] + x * 2 + b[0]) / 4, 0, (a[1] + z * 2 + b[1]) / 4); }); let len = 0; const seg = pts.map((p, i) => { const l = p.distanceTo(pts[(i + 1) % pts.length]); len += l; return l; });
      this.list.push({ ...c, grp, pts, seg, len, s: Math.random() * len, ph: Math.random() * 6 });
    }
  }
  // where along its course a ship is (distance travelled s), and which way it faces
  _at(S, s, out) {
    s = ((s % S.len) + S.len) % S.len; let i = 0; while (s > S.seg[i]) { s -= S.seg[i]; i++; }
    const a = S.pts[i], b = S.pts[(i + 1) % S.pts.length], k = s / S.seg[i]; out.copy(a).lerp(b, k);
    return Math.atan2(b.x - a.x, b.z - a.z);
  }
  update(dt) {
    const cam = this.game.camera.position, t = performance.now() / 1000, p = this._p ||= new THREE.Vector3(), q = this._q ||= new THREE.Vector3();
    for (const S of this.list) {
      S.s += S.speed * dt;
      const yaw = this._at(S, S.s, p), d = Math.hypot(p.x - cam.x, p.z - cam.z);
      S.grp.visible = d < 2600; if (!S.grp.visible) continue;
      // turn smoothly at the corners: face a point a little ahead
      this._at(S, S.s + 30, q); const ty = Math.atan2(q.x - p.x, q.z - p.z);
      const sea = this.game.water?.waveH ? this.game.water.waveH(p.x, p.z) : 0;
      S.grp.position.set(p.x, sea - 0.6 + Math.sin(t * 0.8 + S.ph) * 0.25, p.z);
      S.grp.rotation.set(Math.sin(t * 0.6 + S.ph) * 0.03, ty || yaw, Math.sin(t * 0.9 + S.ph) * 0.04, 'YXZ');
    }
  }
}
