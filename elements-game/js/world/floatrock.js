// A floating island: the craggy underside of rock that a Sky Sanctum stands on, hanging in the air with nothing
// beneath it, and a few smaller stones drifting around it. The flat top is hidden under the temple's own terraces.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

let _mat = null;
function rockMat(tx) {
  if (_mat) return _mat;
  const r = tx?.get?.('rock');
  _mat = new THREE.MeshStandardMaterial({ color: 0x9a948a, roughness: 0.95, map: r?.map || null, normalMap: r?.normal || null, flatShading: false });
  return _mat;
}
// an upside-down, broken cone: radius r at topY, narrowing to a ragged point `depth` below
function underside(r, depth, rnd, segs = 40, rows = 12) {
  const g = new THREE.CylinderGeometry(r, r * 0.05, depth, segs, rows, false), p = g.attributes.position;
  const bumps = Array.from({ length: 7 }, () => [rnd() * 6.28, 0.6 + rnd() * 1.4, rnd() * 0.25]);
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i), k = 0.5 - y / depth;   // 0 at the top, 1 at the tip
    if (y > depth / 2 - 1e-3) continue;                                        // keep the top rim and cap flat
    const a = Math.atan2(z, x);
    let s = 1; for (const [ph, f, amp] of bumps) s += Math.sin(a * f * 3 + ph + k * 4) * amp * 0.5;
    s += (rnd() - 0.5) * 0.18;
    const step = Math.floor(k * 6) / 6, ky = THREE.MathUtils.lerp(k, step, 0.4);   // ledges
    p.setX(i, x * s); p.setZ(i, z * s); p.setY(i, depth / 2 - ky * depth + (rnd() - 0.5) * depth * 0.03);
  }
  g.translate(0, -depth / 2, 0);
  // texture coordinates around the rock, tiled by its size
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * r * 0.4, uv.getY(i) * depth * 0.12);
  g.computeVertexNormals();
  return g;
}
export function floatingRock(scene, tx, x, z, topY, r, depth, seed = 1) {
  const rnd = mulberry32(seed * 7919 + 13), mat = rockMat(tx), grp = new THREE.Group(); grp.position.set(x, topY, z);
  const grassMat = new THREE.MeshStandardMaterial({ color: 0x5d7a3c, roughness: 1 });
  const main = new THREE.Mesh(underside(r, depth, rnd), mat); main.castShadow = true; main.receiveShadow = true; grp.add(main);
  // smaller stones hanging around the island, some close under the rim, some further out
  for (let i = 0; i < 9; i++) {
    const a = rnd() * 6.28, d = r * (0.95 + rnd() * 0.7), rr = r * (0.05 + rnd() * 0.1);
    const m = new THREE.Mesh(underside(rr, rr * (1.8 + rnd() * 1.4), rnd, 12, 4), mat);
    m.position.set(Math.cos(a) * d, -depth * (0.15 + rnd() * 0.45), Math.sin(a) * d); m.rotation.y = rnd() * 6.28; m.castShadow = true;
    // a thin cap of grass on top
    const cap = new THREE.Mesh(new THREE.CylinderGeometry(rr * 1.02, rr * 1.02, rr * 0.12, 12), grassMat);
    cap.position.y = rr * 0.06; m.add(cap); grp.add(m);
  }
  scene.add(grp);
  grp.updateMatrixWorld(true);
  return grp;
}
