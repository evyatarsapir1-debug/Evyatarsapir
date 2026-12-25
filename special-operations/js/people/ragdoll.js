// A ragdoll for the dead: the body's joints become particles (Verlet) held together by the bone lengths, a stiff
// torso and a few limits (the head doesn't fold into the chest, knees bend forward, elbows backward). Gravity, the
// push of the bullet and whatever he was doing carry it: he crumples, twists, falls against walls, down stairs or
// off a roof. Each frame the skeleton is turned to follow the particles. After a few seconds it sleeps.
import * as THREE from 'three';

const V = () => new THREE.Vector3();
const _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _qa = new THREE.Quaternion(), _m = new THREE.Matrix4(), _a = V(), _b = V(), _c = V(), _d = V();
const G_ACC = -9.8, H = 1 / 60;
// particle: bone key, radius
const PTS = [['pelvis', 0.12], ['chest', 0.13], ['neck', 0.07], ['head', 0.11], ['lsh', 0.07], ['lel', 0.05], ['lha', 0.05], ['rsh', 0.07], ['rel', 0.05], ['rha', 0.05], ['lhip', 0.09], ['lkn', 0.07], ['lft', 0.06], ['rhip', 0.09], ['rkn', 0.07], ['rft', 0.06]];
const IX = Object.fromEntries(PTS.map(([k], i) => [k, i]));

export class Ragdoll {
  constructor(h, push, hitZone) {
    this.h = h; const B = h.B, R = h.R, L = h.L, G = h.game;
    h.root.updateMatrixWorld(true);
    const bone = { pelvis: B.pelvis, chest: B.spine2, neck: B.neck, head: B.head, lsh: L.up, lel: L.fo, lha: L.ha, rsh: R.up, rel: R.fo, rha: R.ha, lhip: B.lt, lkn: B.lc, lft: B.lf, rhip: B.rt, rkn: B.rc, rft: B.rf };
    this.ok = Object.values(bone).every(Boolean) && B.spine && B.spine1 && L.cl && R.cl; if (!this.ok) return;
    this.x = PTS.map(([k]) => bone[k].getWorldPosition(V())); this.r = PTS.map(([, r]) => r);
    // the head particle sits in the middle of the head, not at the neck joint
    { const n = this.x[IX.neck], hd = this.x[IX.head], up = _a.subVectors(hd, n).normalize(); hd.addScaledVector(up, 0.09); }
    this.x0 = this.x.map((p) => p.clone());
    // start velocity: what he was doing + the bullet's push (harder at the part that was hit)
    const v = h.vel.clone().multiplyScalar(0.8), hitK = { head: 'head', torso: 'chest' }[hitZone] || null;
    this.p = this.x.map((p, i) => { const k = PTS[i][0]; const s = (k === hitK ? 2.6 : k === 'chest' || k === 'neck' || k === 'head' ? 1.1 : 0.55) * push.l; return p.clone().sub(_a.copy(v).addScaledVector(push.d, s).multiplyScalar(H)); });
    // a little randomness: nobody falls the same way twice
    for (const p of this.p) p.add(_a.set((Math.random() - 0.5) * 0.004, 0, (Math.random() - 0.5) * 0.004));
    // constraints: [a, b, rest, kind] kind 0 = rigid, 1 = at least, 2 = soft
    const C = this.C = [], d = (a, b) => this.x[IX[a]].distanceTo(this.x[IX[b]]);
    const rigid = (a, b) => C.push([IX[a], IX[b], d(a, b), 0]), least = (a, b, k) => C.push([IX[a], IX[b], d(a, b) * k, 1]), soft = (a, b) => C.push([IX[a], IX[b], d(a, b), 2]);
    for (const g of [['pelvis', 'lhip', 'rhip', 'chest'], ['chest', 'neck', 'lsh', 'rsh']]) for (let i = 0; i < g.length; i++) for (let j = i + 1; j < g.length; j++) rigid(g[i], g[j]);
    soft('pelvis', 'neck'); least('pelvis', 'neck', 0.9); soft('lhip', 'lsh'); soft('rhip', 'rsh');
    rigid('neck', 'head'); least('chest', 'head', 0.92); least('lsh', 'head', 0.85); least('rsh', 'head', 0.85);
    for (const s of ['l', 'r']) { rigid(s + 'sh', s + 'el'); rigid(s + 'el', s + 'ha'); least(s + 'sh', s + 'ha', 0.3); rigid(s + 'hip', s + 'kn'); rigid(s + 'kn', s + 'ft'); least(s + 'hip', s + 'ft', 0.4); least(s + 'ft', 'pelvis', 0.4); }
    least('lkn', 'rkn', 0.6); least('lft', 'rft', 0.4); least('lha', 'rha', 0.3);
    // the pose at death (world): bone orientations, directions, the torso frames
    const wq = (b) => b.getWorldQuaternion(new THREE.Quaternion());
    this.bones = { pelvis: B.pelvis, spine: B.spine, spine1: B.spine1, spine2: B.spine2, neck: B.neck, head: B.head, lcl: L.cl, rcl: R.cl, lup: L.up, lfo: L.fo, lha: L.ha, rup: R.up, rfo: R.fo, rha: R.ha, lth: B.lt, lca: B.lc, lfo2: B.lf, rth: B.rt, rca: B.rc, rfo3: B.rf };
    this.q0 = Object.fromEntries(Object.entries(this.bones).map(([k, b]) => [k, wq(b)]));
    this.lo0 = this.frame('lhip', 'rhip', 'pelvis', 'chest', new THREE.Quaternion()); this.up0 = this.frame('lsh', 'rsh', 'chest', 'neck', new THREE.Quaternion());
    this.fwd0 = _a.set(Math.sin(h.yaw), 0, Math.cos(h.yaw)).clone();
    this.t = 0; this.acc = 0; this.still = 0; this.asleep = false; this.G = G;
  }
  // an orthonormal frame from a left->right and a down->up pair of particles
  frame(l, r, lo, hi, out) {
    const x = _b.subVectors(this.x[IX[r]], this.x[IX[l]]).normalize(), y = _c.subVectors(this.x[IX[hi]], this.x[IX[lo]]); y.addScaledVector(x, -y.dot(x)).normalize();
    const z = _d.crossVectors(x, y); _m.makeBasis(x, y, z); return out.setFromRotationMatrix(_m);
  }
  update(dt) {
    if (!this.ok || this.asleep) return;
    this.t += dt; this.acc = Math.min(this.acc + dt, 0.1);
    const ph = this.G.physics, X = this.x, P = this.p, n = X.length;
    while (this.acc >= H) {
      this.acc -= H; let energy = 0;
      for (let i = 0; i < n; i++) {
        const x = X[i], p = P[i], vx = (x.x - p.x) * 0.992, vy = (x.y - p.y) * 0.992, vz = (x.z - p.z) * 0.992;
        energy += vx * vx + vy * vy + vz * vz; p.copy(x); x.x += vx; x.y += vy + G_ACC * H * H; x.z += vz;
      }
      for (let it = 0; it < 7; it++) {
        for (const [a, b, rest, kind] of this.C) {
          const A = X[a], B = X[b], dx = B.x - A.x, dy = B.y - A.y, dz = B.z - A.z, L = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1e-6;
          if (kind === 1 && L >= rest) continue;
          const k = (L - rest) / L * (kind === 2 ? 0.15 : 0.5);
          A.x += dx * k; A.y += dy * k; A.z += dz * k; B.x -= dx * k; B.y -= dy * k; B.z -= dz * k;
        }
        this.joints();
        // the ground (and floors, stairs, roofs): no sinking; on the ground it slides to a stop
        for (let i = 0; i < n; i++) {
          const x = X[i], r = this.r[i], g = ph.groundAt(x.x, x.z, x.y + 0.25) + r;
          if (x.y < g) {
            // the body meets the ground: a heavy thud and a puff of dust (once, when the torso lands)
            if ((i === 0 || i === 1) && !this.landed && (P[i].y - x.y) / H > 1.2) { this.landed = true; const v = (P[i].y - x.y) / H; this.G.audio.thud?.(x.x, g, x.z, Math.min(1, v / 5)); this.G.fx?.puff(x.x, g - r + 0.05, x.z, 'sand', 6, 0.5, 1.4, 1.2, 0.4); }
            x.y = g; const p = P[i]; p.x = x.x - (x.x - p.x) * 0.55; p.z = x.z - (x.z - p.z) * 0.55; if (p.y < x.y) p.y = x.y - (x.y - p.y) * 0.2; }
        }
      }
      // walls: pushed out of whatever box it fell into
      for (let i = 0; i < n; i += 1) { const x = X[i], r = this.r[i], q = ph.resolve(x.x, x.z, x.y - r, r * 2, r); x.x = q.x; x.z = q.z; }
      this.still = energy < 2.5e-6 * n ? this.still + H : 0;
      if ((this.still > 0.6 && this.t > 1.2) || this.t > 6) { this.asleep = true; break; }
    }
    this.pose();
  }
  // knees bend forward and elbows backward (mirrored back when the simulation folds them the wrong way)
  joints() {
    const X = this.x, f = this.fwdNow();
    const fix = (a, m, b, sign) => { const A = X[IX[a]], M = X[IX[m]], Bp = X[IX[b]], mid = _a.addVectors(A, Bp).multiplyScalar(0.5), off = _b.subVectors(M, mid), axis = _c.subVectors(Bp, A).normalize();
      const fp = _d.copy(f).addScaledVector(axis, -f.dot(axis)); if (fp.lengthSq() < 1e-6) return; fp.normalize(); const s = off.dot(fp); if (s * sign < 0) M.addScaledVector(fp, -2 * s); };
    fix('lhip', 'lkn', 'lft', 1); fix('rhip', 'rkn', 'rft', 1); fix('lsh', 'lel', 'lha', -1); fix('rsh', 'rel', 'rha', -1);
  }
  fwdNow() { this.frame('lhip', 'rhip', 'pelvis', 'chest', _qa); return this._f = (this._f || V()).copy(this.fwd0).applyQuaternion(_q.copy(this.lo0).invert()).applyQuaternion(_qa); }
  // the skeleton follows the particles
  pose() {
    const X = this.x, X0 = this.x0, b = this.bones, q0 = this.q0;
    const Rl = this.frame('lhip', 'rhip', 'pelvis', 'chest', new THREE.Quaternion()).multiply(_q.copy(this.lo0).invert());
    const Ru = this.frame('lsh', 'rsh', 'chest', 'neck', new THREE.Quaternion()).multiply(_q.copy(this.up0).invert());
    const set = (bone, w) => { bone.parent.getWorldQuaternion(_qp); bone.quaternion.copy(_qp.invert().multiply(w)); bone.updateMatrixWorld(true); };
    const rot = (R, k) => R.clone().multiply(q0[k]);
    // the pelvis: placed and turned
    { const pb = b.pelvis; _a.copy(X[IX.pelvis]); pb.parent.worldToLocal(_a); pb.position.copy(_a); set(pb, rot(Rl, 'pelvis')); }
    set(b.spine, rot(Rl.clone().slerp(Ru, 0.25), 'spine')); set(b.spine1, rot(Rl.clone().slerp(Ru, 0.6), 'spine1')); set(b.spine2, rot(Ru, 'spine2'));
    set(b.neck, rot(Ru, 'neck'));
    const aim = (R, k, from, to) => { const d0 = _b.subVectors(X0[IX[to]], X0[IX[from]]).applyQuaternion(R).normalize(), d1 = _c.subVectors(X[IX[to]], X[IX[from]]).normalize(); const Q = new THREE.Quaternion().setFromUnitVectors(d0, d1).multiply(R); set(b[k], Q.clone().multiply(q0[k])); return Q; };
    aim(Ru, 'head', 'neck', 'head');
    for (const s of ['l', 'r']) {
      set(b[s + 'cl'], rot(Ru, s + 'cl'));
      const Rua = aim(Ru, s + 'up', s + 'sh', s + 'el'), Rfa = aim(Rua, s + 'fo', s + 'el', s + 'ha'); set(b[s + 'ha'], rot(Rfa, s + 'ha'));
      const Rth = aim(Rl, s + 'th', s + 'hip', s + 'kn'), Rca = aim(Rth, s + 'ca', s + 'kn', s + 'ft'); set(b[s === 'l' ? 'lfo2' : 'rfo3'], rot(Rca, s === 'l' ? 'lfo2' : 'rfo3'));
    }
  }
  center(out = V()) { return out.copy(this.x[IX.chest]); }
}
