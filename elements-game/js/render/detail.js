// Phones: things too small to see are not drawn. A far-off buckle, a person's ear at two hundred metres, the bison's
// claws across the valley each cost the phone as much as a whole hillside, though they cover two or three dots of the
// screen. Every mesh is measured now and then (a few dozen a frame, so the work is never felt) by how large it looks:
// under about five dots it rests, and what would throw only a speck of shadow throws none. That also evens out the
// frames on which the shadows are redrawn, which used to take nearly twice as long as the others (a steady judder).
import * as THREE from 'three';

const HIDE = 0.0048, SHOW = 0.0058, CAST_OFF = 0.02, CAST_ON = 0.024;   // radius / distance
const _v = new THREE.Vector3(), _m = new THREE.Matrix4(), _f = new THREE.Frustum(), _s = new THREE.Sphere();

export class Detail {
  constructor(game) { this.game = game; this.list = []; this.i = 0; this.t = 0; this.known = new WeakMap(); this.last = new THREE.Vector3(1e9, 0, 0); }
  _collect() {
    const L = this.list = [];
    this.game.scene.traverse((o) => {
      if (!o.isMesh || o.isInstancedMesh || !o.geometry) return;
      if (!o.frustumCulled && !o.isSkinnedMesh) return;                        // its bounds are not to be trusted
      const m = Array.isArray(o.material) ? o.material[0] : o.material; if (!m || m.isShaderMaterial) return;
      let k = this.known.get(o);
      if (!k) { if (!o.isSkinnedMesh && !o.geometry.boundingSphere) o.geometry.computeBoundingSphere(); this.known.set(o, k = { cast: o.castShadow, hid: false, dim: false }); }
      L.push(o, k);
    });
    this.i = 0;
  }
  _judge(o, k, cam, zoom) {
    let r; if (o.isSkinnedMesh) { _v.setFromMatrixPosition(o.matrixWorld); r = 1; } else { const s = o.geometry.boundingSphere; if (!s) return; _v.copy(s.center).applyMatrix4(o.matrixWorld); r = s.radius * o.matrixWorld.getMaxScaleOnAxis(); }
    const d = Math.max(0.1, _v.distanceTo(cam)), a = r / d;
    const seen = a * zoom * (d > 450 ? 0.5 : 1);   // in the far haze, sooner
    if (k.hid ? seen > SHOW : seen < HIDE) { k.hid = !k.hid; if (k.hid) o.layers.disable(0); else o.layers.enable(0); }
    if (k.cast) { const off = r < 0.1 || (k.dim ? a < CAST_ON : a < CAST_OFF); if (off !== k.dim) { k.dim = off; o.castShadow = !off; } }
  }
  update(dt) {
    const c = this.game.camera, p = c.position, zoom = 0.6 / Math.tan(c.fov * Math.PI / 360);
    const B = this.game.bison;
    if (B?.root.visible) {
      _v.copy(B.root.position); const d = _v.distanceTo(p); let n = d / zoom < 45 ? 0 : d / zoom < 130 ? 1 : 2;
      if (d > 30) { c.updateMatrixWorld(); _f.setFromProjectionMatrix(_m.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)); _s.set(_v, 14); if (!_f.intersectsSphere(_s)) n = 3; }
      B.lod(n);
    }
    if ((this.t -= dt) <= 0) { this.t = 2.5; this._collect(); }
    const L = this.list, cut = this.last.distanceToSquared(p) > 64; this.last.copy(p);       // the picture jumped elsewhere: all at once
    let n = cut ? L.length / 2 : Math.min(L.length / 2, 130);
    while (n-- > 0) { if (this.i >= L.length) this.i = 0; this._judge(L[this.i], L[this.i + 1], p, zoom); this.i += 2; }
  }
  // everything back as it was (before the one full drawing that prepares all shaders)
  showAll() { this.game.bison?.lod(0); const L = this.list; for (let i = 0; i < L.length; i += 2) { const o = L[i], k = L[i + 1]; if (k.hid) { k.hid = false; o.layers.enable(0); } if (k.dim) { k.dim = false; o.castShadow = k.cast; } } this.last.set(1e9, 0, 0); }
}
