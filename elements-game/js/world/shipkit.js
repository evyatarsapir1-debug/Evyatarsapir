// Ship-building kit: real lofted hulls instead of stretched spheres and cylinders.
// A hull is built station by station from stern to bow: each cross-section is a rounded "U" (flat-ish bottom, flaring
// sides), the half-breadth narrows to a sharp stem at the bow and a squared transom at the stern, and the gunwale line
// rises toward the ends (sheer). UVs run along the length (u) and down the side (v), so plank / plate textures line up.
import * as THREE from 'three';

const ss = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
// opts: L length, B beam, D depth (gunwale above keel), draft (how much is under the water line, y=0 is the water)
//   sheer: rise of the gunwale at the ends, stern: transom width (0..1 of beam), canoe: pointed both ends
export function hullGeometry(o) {
  const L = o.L, B = o.B, D = o.D, draft = o.draft ?? D * 0.45, sheer = o.sheer ?? D * 0.25, stern = o.canoe ? 0 : (o.stern ?? 0.7);
  const NS = o.stations ?? 28, NR = o.ring ?? 10, pos = [], uv = [], idx = [], cols = [];
  const half = (t) => {   // half-breadth along the length (t: 0 stern .. 1 bow)
    const bow = Math.pow(Math.max(0, 1 - ss(0.55, 1, t)), 0.8) * (1 - ss(0.97, 1, t) * 0.0);
    const aft = o.canoe ? Math.pow(ss(0, 0.45, t), 0.8) : stern + (1 - stern) * ss(0, 0.35, t);
    return (B / 2) * Math.min(bow, aft) + 0.004;
  };
  const sheerAt = (t) => sheer * (Math.pow(Math.abs(t - 0.45) / 0.55, 2) * (t > 0.45 ? 1.15 : (o.canoe ? 1.15 : 0.55)));
  const keelAt = (t) => -draft + (o.canoe ? 0.6 : 0.25) * draft * (Math.pow(ss(0.75, 1.02, t), 1.5) + (o.canoe ? Math.pow(ss(0.25, -0.02, t), 1.5) : 0.15 * ss(0.12, 0, t)));
  for (let i = 0; i <= NS; i++) {
    const t = i / NS, z = -L / 2 + t * L, w = half(t), top = D - draft + sheerAt(t), keel = keelAt(t), h = top - keel;
    for (let j = 0; j <= NR * 2; j++) {   // round the section: starboard gunwale -> keel -> port gunwale
      const a = j / (NR * 2), s = a < 0.5 ? 1 : -1, k = Math.abs(a - 0.5) * 2;   // k: 1 at gunwale, 0 at keel
      const flare = 1 + (o.flare ?? 0.06) * k * k;
      const x = s * w * flare * Math.pow(Math.sin(k * Math.PI / 2), o.round ?? 0.55);
      const y = keel + h * (1 - Math.pow(1 - k, o.bilge ?? 2.2));
      pos.push(x, y, z); uv.push(t * L / 4, a * (h * 2 + w) / 2.2);
      if (o.boot) { const wl = Math.abs(y - (o.bootY ?? 0.15)) < (o.bootH ?? 0.45), c = y < (o.bootY ?? 0.15) - (o.bootH ?? 0.45) ? o.below : wl ? o.boot : o.above; cols.push(c.r, c.g, c.b); }
    }
  }
  const R = NR * 2 + 1;
  for (let i = 0; i < NS; i++) for (let j = 0; j < R - 1; j++) { const a = i * R + j, b = a + R; idx.push(a, b, a + 1, b, b + 1, a + 1); }
  // the transom (flat stern board)
  if (!o.canoe) { const base = pos.length / 3; let cx = 0, cy = 0; for (let j = 0; j < R; j++) { cx += pos[j * 3]; cy += pos[j * 3 + 1]; }
    pos.push(cx / R, cy / R, -L / 2); uv.push(0, 0); if (o.boot) cols.push(o.above.r, o.above.g, o.above.b); for (let j = 0; j < R - 1; j++) idx.push(base, j + 1, j); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  if (o.boot) g.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
  g.setIndex(idx); g.computeVertexNormals();
  g.userData = { half, sheerAt, top: (t) => D - draft + sheerAt(t), L, B, D, draft };
  return g;
}
// a deck that fits inside the gunwale (slightly below it)
export function deckGeometry(hull, drop = 0.12, from = 0.02, to = 0.96, flatY = null) {
  const U = hull.userData, N = 24, pos = [], uv = [], idx = [];
  for (let i = 0; i <= N; i++) { const t = from + (to - from) * i / N, z = -U.L / 2 + t * U.L, w = U.half(t) * 0.97, y = flatY ?? (U.top(t) - drop);
    pos.push(-w, y, z, w, y, z); uv.push(0, t * U.L / 2, w / 1, t * U.L / 2); }
  for (let i = 0; i < N; i++) { const a = i * 2; idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3); }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals(); return g;
}
// a rail along both gunwales: posts and a top rail (merged boxes)
export function railGeometry(hull, height = 0.9, from = 0.06, to = 0.9, posts = 18, thick = 0.05) {
  const U = hull.userData, parts = [];
  for (const s of [-1, 1]) {
    let prev = null;
    for (let i = 0; i <= posts; i++) { const t = from + (to - from) * i / posts, z = -U.L / 2 + t * U.L, x = s * U.half(t) * 1.02, y = U.top(t);
      const p = new THREE.BoxGeometry(thick, height, thick); p.translate(x, y + height / 2, z); parts.push(p);
      const cur = new THREE.Vector3(x, y + height, z);
      if (prev) { const d = cur.clone().sub(prev), r = new THREE.BoxGeometry(thick * 1.3, thick * 1.3, d.length() + thick); r.lookAt(d); r.translate((cur.x + prev.x) / 2, (cur.y + prev.y) / 2, (cur.z + prev.z) / 2); parts.push(r);
        const r2 = r.clone(); r2.translate(0, -height * 0.5, 0); parts.push(r2); }
      prev = cur; }
  }
  return parts;
}
// textures (canvas, made once)
const _tex = {};
export function shipTexture(kind) {
  if (_tex[kind]) return _tex[kind];
  const c = document.createElement('canvas'); c.width = 256; c.height = 256; const x = c.getContext('2d');
  const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
  if (kind === 'iron') {   // riveted plates, rust streaks, a red boot-top stripe drawn by the hull's own v
    x.fillStyle = '#34302d'; x.fillRect(0, 0, 256, 256);
    for (let py = 0; py < 256; py += 32) for (let px = (py / 32) % 2 ? -32 : 0; px < 256; px += 64) {
      const l = 44 + rnd() * 14; x.fillStyle = `rgb(${l + 4},${l},${l - 3})`; x.fillRect(px + 1, py + 1, 62, 30);
      x.fillStyle = 'rgba(0,0,0,0.5)'; for (let r = 0; r < 8; r++) { x.fillRect(px + 4 + r * 8, py + 3, 2, 2); x.fillRect(px + 4 + r * 8, py + 27, 2, 2); } }
    for (let i = 0; i < 40; i++) { const sx = rnd() * 256, sy = rnd() * 256, gr = x.createLinearGradient(0, sy, 0, sy + 40 + rnd() * 50); gr.addColorStop(0, 'rgba(120,60,30,0.35)'); gr.addColorStop(1, 'rgba(120,60,30,0)'); x.fillStyle = gr; x.fillRect(sx, sy, 2 + rnd() * 3, 90); }
  } else if (kind === 'deck') {   // planks running fore and aft
    x.fillStyle = '#6b5640'; x.fillRect(0, 0, 256, 256);
    for (let px = 0; px < 256; px += 16) { const l = 90 + rnd() * 30; x.fillStyle = `rgb(${l},${l * 0.78},${l * 0.55})`; x.fillRect(px + 1, 0, 14, 256);
      x.fillStyle = 'rgba(20,12,6,0.7)'; x.fillRect(px, 0, 1, 256); const j = rnd() * 256; x.fillRect(px, j, 16, 1); }
  } else if (kind === 'iDeck') {   // dark iron deck with tread lines
    x.fillStyle = '#3a3532'; x.fillRect(0, 0, 256, 256);
    for (let px = 0; px < 256; px += 32) { x.fillStyle = 'rgba(0,0,0,0.35)'; x.fillRect(px, 0, 2, 256); }
    for (let i = 0; i < 300; i++) { x.fillStyle = `rgba(${rnd() > 0.5 ? '255,255,255' : '0,0,0'},0.05)`; x.fillRect(rnd() * 256, rnd() * 256, 3, 3); }
  } else if (kind === 'planks' || kind === 'canoe') {   // clinker planks along the hull (v runs down the side)
    const base = kind === 'canoe' ? [150, 108, 70] : [120, 84, 52];
    x.fillStyle = `rgb(${base})`; x.fillRect(0, 0, 256, 256);
    for (let py = 0; py < 256; py += 21) { const l = 0.85 + rnd() * 0.25; x.fillStyle = `rgb(${base.map((v) => Math.round(v * l))})`; x.fillRect(0, py + 1, 256, 19);
      x.fillStyle = 'rgba(30,18,8,0.75)'; x.fillRect(0, py, 256, 2); x.fillStyle = 'rgba(255,230,190,0.12)'; x.fillRect(0, py + 2, 256, 1);
      for (let k = 0; k < 6; k++) { x.fillStyle = 'rgba(40,24,10,0.18)'; x.fillRect(rnd() * 256, py + 4 + rnd() * 12, 30 + rnd() * 60, 1); } }
    if (kind === 'canoe') { x.fillStyle = 'rgba(40,90,140,0.9)'; x.fillRect(0, 0, 256, 9); x.fillStyle = 'rgba(230,220,200,0.9)'; for (let px = 4; px < 256; px += 22) { x.beginPath(); x.moveTo(px, 3); x.lineTo(px + 8, 3); x.lineTo(px + 4, 8); x.fill(); } }
  } else if (kind === 'windows') {   // superstructure: plates with a row of lit portholes
    x.fillStyle = '#2f2b29'; x.fillRect(0, 0, 256, 256); x.fillStyle = 'rgba(0,0,0,0.4)'; for (let py = 0; py < 256; py += 64) x.fillRect(0, py, 256, 2);
    for (let px = 16; px < 256; px += 32) { x.fillStyle = '#1a1716'; x.beginPath(); x.arc(px, 96, 9, 0, 7); x.fill(); x.fillStyle = '#ffb35a'; x.beginPath(); x.arc(px, 96, 6, 0, 7); x.fill(); }
  } else if (kind === 'sail') {   // canvas cloth with seams and a little dirt toward the foot
    x.fillStyle = '#e9e1cc'; x.fillRect(0, 0, 256, 256);
    for (let px = 0; px < 256; px += 28) { x.fillStyle = 'rgba(120,100,70,0.25)'; x.fillRect(px, 0, 2, 256); }
    const gr = x.createLinearGradient(0, 0, 0, 256); gr.addColorStop(0, 'rgba(0,0,0,0)'); gr.addColorStop(1, 'rgba(90,70,40,0.25)'); x.fillStyle = gr; x.fillRect(0, 0, 256, 256);
  }
  const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  return (_tex[kind] = t);
}
// a sail that bellies in the wind: a plane bent into a curve (w across, h tall, depth of the belly)
export function sailGeometry(w, h, belly = 0.12, segs = 8) {
  const g = new THREE.PlaneGeometry(w, h, segs, segs), P = g.attributes.position;
  for (let i = 0; i < P.count; i++) { const u = P.getX(i) / w + 0.5, v = P.getY(i) / h + 0.5; P.setZ(i, Math.sin(u * Math.PI) * (0.6 + 0.4 * Math.sin(v * Math.PI)) * belly * w); }
  g.computeVertexNormals(); return g;
}
// a water-line skirt: a thin dark band right at the water, so the hull seems to sit IN the sea and not on it
export function wakeFoam(L, B) {
  const g = new THREE.RingGeometry(0.5, 1, 32, 1); g.rotateX(-Math.PI / 2); g.scale(B * 0.62, 1, L * 0.55);
  return new THREE.Mesh(g, new THREE.MeshBasicMaterial({ color: 0xe8f2f6, transparent: true, opacity: 0.35, depthWrite: false }));
}
