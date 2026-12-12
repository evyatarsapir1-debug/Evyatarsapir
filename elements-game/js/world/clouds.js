// Cloud banks: soft billboards that float around the Sky Sanctums below their terraces, so the temples look as if they
// stand above the clouds. They drift slowly around their centre and take the colour of the sky (white by day, grey-blue
// at night, warm at dusk).
import * as THREE from 'three';

let tex = null;
const banks = [];
function cloudTex() {
  if (tex) return tex;
  const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const x = c.getContext('2d');
  // a few overlapping soft blobs: a puffy cloud, not a disc
  for (const [cx, cy, r, a] of [[64, 70, 46, 0.55], [42, 72, 30, 0.45], [88, 74, 32, 0.45], [62, 52, 30, 0.4], [80, 58, 22, 0.35]]) {
    const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(255,255,255,${a})`); g.addColorStop(0.6, `rgba(255,255,255,${a * 0.45})`); g.addColorStop(1, 'rgba(255,255,255,0)');
    x.fillStyle = g; x.fillRect(0, 0, S, S);
  }
  tex = new THREE.CanvasTexture(c); tex.colorSpace = THREE.SRGBColorSpace; return tex;
}
// a ring of clouds around (cx, cz), between radii r0..r1 and heights y0..y1
export function cloudBank(scene, cx, cz, r0, r1, y0, y1, n = 22, seed = 1) {
  let s = seed * 9301 + 49297; const rnd = () => ((s = (s * 9301 + 49297) % 233280) / 233280);
  const grp = new THREE.Group(); grp.position.set(cx, 0, cz); scene.add(grp);
  const mat = new THREE.SpriteMaterial({ map: cloudTex(), transparent: true, depthWrite: false, fog: true, opacity: 0.9 });
  const items = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + rnd() * 0.4, r = r0 + rnd() * (r1 - r0), y = y0 + rnd() * (y1 - y0), sc = 22 + rnd() * 30;
    const sp = new THREE.Sprite(mat); sp.position.set(Math.cos(a) * r, y, Math.sin(a) * r); sp.scale.set(sc * 1.6, sc, 1); sp.renderOrder = 2; grp.add(sp);
    items.push({ sp, a, r, y, ph: rnd() * 6.28 });
  }
  const b = { grp, mat, items, spin: (rnd() - 0.5) * 0.012 + 0.006 };
  banks.push(b); return b;
}
// every frame: drift, and match the light of the sky
const _c = new THREE.Color();
export function updateClouds(dt, sky) {
  if (!banks.length) return;
  const day = sky?.dayFactor ?? 1, t = performance.now() / 1000;
  _c.setRGB(0.28 + 0.72 * day, 0.32 + 0.68 * day, 0.42 + 0.58 * day);
  for (const b of banks) {
    b.mat.color.copy(_c); b.grp.rotation.y += b.spin * dt;
    for (const it of b.items) it.sp.position.y = it.y + Math.sin(t * 0.2 + it.ph) * 1.2;
  }
}
