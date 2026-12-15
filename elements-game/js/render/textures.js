// Procedural, tileable PBR textures generated at load time (colour + normal + roughness maps), so the game needs no
// downloaded image files: grass, soil, rock, sand, bark, cut stone, roof tiles, plaster, planks, leaves and particle sprites.
import * as THREE from 'three';
import { mulberry32 } from '../core/util.js';

// periodic value noise on an N-cell grid (tiles seamlessly)
function makeLattice(n, seed) { const r = mulberry32(seed), a = new Float32Array(n * n); for (let i = 0; i < a.length; i++) a[i] = r(); return a; }
function vnoise(L, n, x, y) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const x0 = ((xi % n) + n) % n, y0 = ((yi % n) + n) % n, x1 = (x0 + 1) % n, y1 = (y0 + 1) % n;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = L[y0 * n + x0], b = L[y0 * n + x1], c = L[y1 * n + x0], d = L[y1 * n + x1];
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
// fbm field S×S, base frequency f cells across, octaves
export function field(S, f, oct, seed, ridged = false) {
  const out = new Float32Array(S * S), lats = [];
  for (let o = 0; o < oct; o++) lats.push(makeLattice(f << o, seed + o * 101));
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let s = 0, a = 1, n = 0;
    for (let o = 0; o < oct; o++) {
      const cells = f << o; let v = vnoise(lats[o], cells, (x / S) * cells, (y / S) * cells);
      if (ridged) v = 1 - Math.abs(v * 2 - 1);
      s += v * a; n += a; a *= 0.5;
    }
    out[y * S + x] = s / n;
  }
  return out;
}
// worley (cellular) distance field - for stones, cracks, scales
export function cells(S, n, seed) {
  const r = mulberry32(seed), pts = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) pts.push([(i + r()) / n, (j + r()) / n, r()]);
  const F1 = new Float32Array(S * S), F2 = new Float32Array(S * S), ID = new Float32Array(S * S);
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    const px = x / S, py = y / S, ci = Math.floor(px * n), cj = Math.floor(py * n); let d1 = 9, d2 = 9, id = 0;
    for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
      const ii = (ci + di + n) % n, jj = (cj + dj + n) % n, p = pts[jj * n + ii];
      let dx = p[0] + Math.floor((ci + di) / n) * 0 - px, dy = p[1] - py;
      dx -= Math.round(dx); dy -= Math.round(dy);
      const d = Math.hypot(dx, dy);
      if (d < d1) { d2 = d1; d1 = d; id = p[2]; } else if (d < d2) d2 = d;
    }
    F1[y * S + x] = d1 * n; F2[y * S + x] = d2 * n; ID[y * S + x] = id;
  }
  return { F1, F2, ID };
}
function toCanvas(S, fn) {
  const c = document.createElement('canvas'); c.width = c.height = S;
  const ctx = c.getContext('2d'), img = ctx.createImageData(S, S), d = img.data;
  for (let i = 0; i < S * S; i++) { const [r, g, b, a = 255] = fn(i); d[i * 4] = r; d[i * 4 + 1] = g; d[i * 4 + 2] = b; d[i * 4 + 3] = a; }
  ctx.putImageData(img, 0, 0); return c;
}
function normalFrom(S, H, strength) {
  return toCanvas(S, (i) => {
    const x = i % S, y = (i / S) | 0;
    const l = H[y * S + ((x - 1 + S) % S)], r = H[y * S + ((x + 1) % S)], u = H[((y - 1 + S) % S) * S + x], dn = H[((y + 1) % S) * S + x];
    const k = strength * S / 512; let nx = (l - r) * k, ny = (u - dn) * k, nz = 1; const len = Math.hypot(nx, ny, nz); nx /= len; ny /= len; nz /= len;
    return [(nx * 0.5 + 0.5) * 255, (ny * 0.5 + 0.5) * 255, (nz * 0.5 + 0.5) * 255];
  });
}
// the sharpest texture filtering the GPU offers (set from the renderer at boot): keeps the ground and walls crisp at
// grazing angles and in the distance instead of melting into a blur
export const TEX = { aniso: 8 };
function tex(canvas, srgb = true, repeat = true) {
  const t = new THREE.CanvasTexture(canvas);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = TEX.aniso; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter;
  t.needsUpdate = true; return t;
}
const mix = (a, b, t) => a + (b - a) * t;
const cl = (v) => (v < 0 ? 0 : v > 255 ? 255 : v);
function pal(t, stops) { // stops: [[t,[r,g,b]],...]
  if (t <= stops[0][0]) return stops[0][1];
  for (let i = 1; i < stops.length; i++) if (t <= stops[i][0]) { const [t0, c0] = stops[i - 1], [t1, c1] = stops[i], k = (t - t0) / (t1 - t0); return [mix(c0[0], c1[0], k), mix(c0[1], c1[1], k), mix(c0[2], c1[2], k)]; }
  return stops[stops.length - 1][1];
}

export class Textures {
  constructor(quality = 'medium') {
    this.S = quality === 'low' ? 256 : 512;
    // the ground under your feet fills most of the screen: on computers it gets twice the detail (1024)
    const phone = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
    this.SG = quality === 'low' ? 256 : phone ? 512 : 1024;
    this.cache = {};
  }
  // the same picture without its own colour, brought to a given mean brightness: a surface that takes any tint truly
  // (white ice from stone, green or blue glaze from the red tiles)
  grey(name, mean = 205) {
    const k = name + ':' + mean; if (this.cache[k]) return this.cache[k];
    const src = this.get(name).map, im = src.image, c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0);
    const d = x.getImageData(0, 0, c.width, c.height), a = d.data; let s = 0; for (let i = 0; i < a.length; i += 4) { const v = a[i] * 0.3 + a[i + 1] * 0.59 + a[i + 2] * 0.11; a[i] = v; s += v; }
    const m = s / (a.length / 4), f = Math.min(1.6, mean / Math.max(20, m)); for (let i = 0; i < a.length; i += 4) { const v = mean + (a[i] - m) * f; a[i] = a[i + 1] = a[i + 2] = v < 0 ? 0 : v > 255 ? 255 : v; a[i + 3] = 255; }
    x.putImageData(d, 0, 0); const t = new THREE.CanvasTexture(c); t.wrapS = src.wrapS; t.wrapT = src.wrapT; t.repeat.copy(src.repeat); t.colorSpace = src.colorSpace; t.anisotropy = src.anisotropy; t.flipY = src.flipY; return this.cache[k] = t;
  }
  get(name) { return this.cache[name] ||= this['_' + name](); }
  // ground set: { map, normal } each
  _grass() {
    const S = this.SG, A = field(S, 8, 5, 11), B = field(S, 32, 3, 12), C = field(S, 4, 3, 13);
    const map = toCanvas(S, (i) => { const blade = B[i], t = A[i] * 0.7 + C[i] * 0.3; const c = pal(t, [[0.3, [58, 78, 30]], [0.5, [86, 110, 44]], [0.7, [118, 128, 58]]]); const k = 0.75 + blade * 0.45; return [cl(c[0] * k), cl(c[1] * k), cl(c[2] * k)]; });
    const H = new Float32Array(S * S); for (let i = 0; i < H.length; i++) H[i] = B[i] * 0.7 + A[i] * 0.3;
    return { map: tex(map), normal: tex(normalFrom(S, H, 2.5), false) };
  }
  _dirt() {
    const S = this.SG, A = field(S, 6, 6, 21), P = cells(S, 24, 22), B = field(S, 48, 2, 23);
    const H = new Float32Array(S * S);
    const map = toCanvas(S, (i) => {
      const peb = Math.max(0, 1 - P.F1[i] * 2.2), t = A[i];
      H[i] = t * 0.6 + peb * 0.5 + B[i] * 0.15;
      let c = pal(t, [[0.3, [72, 54, 38]], [0.55, [104, 80, 56]], [0.8, [128, 104, 76]]]);
      if (peb > 0.2) c = pal(P.ID[i], [[0, [120, 112, 100]], [1, [150, 140, 122]]]).map((v, j) => mix(c[j], v, Math.min(1, (peb - 0.2) * 3)));
      const k = 0.85 + B[i] * 0.3; return [cl(c[0] * k), cl(c[1] * k), cl(c[2] * k)];
    });
    return { map: tex(map), normal: tex(normalFrom(S, H, 4), false) };
  }
  _rock() {
    const S = this.SG, A = field(S, 4, 6, 31), R = field(S, 8, 5, 32, true), P = cells(S, 10, 33);
    const H = new Float32Array(S * S);
    const map = toCanvas(S, (i) => {
      const crack = Math.min(1, (P.F2[i] - P.F1[i]) * 22 + R[i] * 0.4), t = A[i] * 0.55 + R[i] * 0.45;
      H[i] = t * 0.9 + crack * 0.15;
      const c = pal(t, [[0.25, [74, 72, 68]], [0.5, [116, 110, 102]], [0.75, [150, 144, 132]]]);
      const k = 0.72 + crack * 0.28, moss = Math.max(0, A[i] - 0.62) * 3;
      return [cl(mix(c[0] * k, 70, moss)), cl(mix(c[1] * k, 92, moss)), cl(mix(c[2] * k, 44, moss))];
    });
    return { map: tex(map), normal: tex(normalFrom(S, H, 6), false) };
  }
  _sand() {
    const S = this.SG, A = field(S, 8, 5, 41), B = field(S, 64, 2, 42);
    const H = new Float32Array(S * S);
    const map = toCanvas(S, (i) => { H[i] = A[i] * 0.5 + B[i] * 0.5; const c = pal(A[i], [[0.3, [168, 150, 116]], [0.7, [204, 186, 148]]]); const k = 0.9 + B[i] * 0.2; return [cl(c[0] * k), cl(c[1] * k), cl(c[2] * k)]; });
    return { map: tex(map), normal: tex(normalFrom(S, H, 1.5), false) };
  }
  _bark() {
    const S = this.S, A = field(S, 4, 4, 51), F = new Float32Array(S * S);
    const L = makeLattice(64, 52);
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) { const v = vnoise(L, 64, (x / S) * 16, (y / S) * 2 + A[y * S + x] * 3); F[y * S + x] = Math.pow(1 - Math.abs(v * 2 - 1), 3); }
    const map = toCanvas(S, (i) => { const t = F[i] * 0.7 + A[i] * 0.3; const c = pal(t, [[0.2, [42, 32, 24]], [0.6, [86, 68, 50]], [1, [120, 100, 78]]]); return c; });
    return { map: tex(map), normal: tex(normalFrom(S, F, 5), false) };
  }
  // cut stone blocks (walls, plaza, temple)
  _stone() {
    const S = this.S, A = field(S, 8, 5, 61), B = field(S, 32, 3, 62), rows = 6, H = new Float32Array(S * S);
    const r = mulberry32(63), shade = []; for (let i = 0; i < 200; i++) shade.push(0.75 + r() * 0.4);
    const map = toCanvas(S, (i) => {
      const x = i % S, y = (i / S) | 0, row = Math.floor((y / S) * rows), off = row % 2 ? 0.5 : 0, cols = 3;
      const u = ((x / S) * cols + off) % cols, ci = Math.floor(u), fu = u - ci, fv = (y / S) * rows - row;
      const edge = Math.min(fu, 1 - fu, (fv) * cols / rows * 1.0, (1 - fv) * cols / rows);
      const mortar = edge < 0.025 + A[i] * 0.015;
      const bev = Math.min(1, edge * 30);
      H[i] = mortar ? 0 : 0.5 + bev * 0.3 + B[i] * 0.2;
      if (mortar) return [cl(92 + B[i] * 20), cl(86 + B[i] * 20), cl(76 + B[i] * 20)];
      const s = shade[(row * 7 + ci * 13) % 200], c = pal(A[i], [[0.3, [128, 120, 106]], [0.7, [170, 160, 140]]]);
      return [cl(c[0] * s * (0.85 + B[i] * 0.3)), cl(c[1] * s * (0.85 + B[i] * 0.3)), cl(c[2] * s * (0.85 + B[i] * 0.3))];
    });
    return { map: tex(map), normal: tex(normalFrom(S, H, 5), false) };
  }
  _roof() {
    const S = this.S, A = field(S, 8, 4, 71), rows = 10, cols = 8, H = new Float32Array(S * S), r = mulberry32(72), sh = []; for (let i = 0; i < 400; i++) sh.push(0.7 + r() * 0.5);
    const map = toCanvas(S, (i) => {
      const x = i % S, y = (i / S) | 0, row = Math.floor((y / S) * rows), fv = (y / S) * rows - row, off = row % 2 ? 0.5 : 0;
      const u = (x / S) * cols + off, ci = Math.floor(u), fu = u - ci;
      const curve = Math.sin(fu * Math.PI); H[i] = curve * 0.6 + fv * 0.4;
      const gap = fu < 0.04 || fu > 0.96 || fv > 0.94;
      const s = sh[(row * 17 + ci * 5) % 400] * (0.6 + 0.4 * fv) * (gap ? 0.4 : 1);
      const c = pal(A[i], [[0.3, [110, 52, 36]], [0.7, [150, 78, 52]]]);
      return [cl(c[0] * s), cl(c[1] * s), cl(c[2] * s)];
    });
    return { map: tex(map), normal: tex(normalFrom(S, H, 4), false) };
  }
  _plaster() {
    const S = this.S, A = field(S, 6, 5, 81), B = field(S, 48, 2, 82), H = new Float32Array(S * S);
    const map = toCanvas(S, (i) => { H[i] = A[i] * 0.3 + B[i] * 0.4; const c = pal(A[i], [[0.3, [196, 184, 160]], [0.7, [226, 216, 194]]]); const k = 0.92 + B[i] * 0.14; return [cl(c[0] * k), cl(c[1] * k), cl(c[2] * k)]; });
    return { map: tex(map), normal: tex(normalFrom(S, H, 1.6), false) };
  }
  _wood() {
    const S = this.S, A = field(S, 4, 4, 91), L = makeLattice(32, 92), planks = 4, H = new Float32Array(S * S), r = mulberry32(93), sh = []; for (let i = 0; i < 64; i++) sh.push(0.75 + r() * 0.4);
    const map = toCanvas(S, (i) => {
      const x = i % S, y = (i / S) | 0, p = Math.floor((x / S) * planks), fu = (x / S) * planks - p;
      const grain = vnoise(L, 32, (x / S) * 32 + A[i] * 4, (y / S) * 2 + p * 3.7);
      const ring = Math.abs(Math.sin(grain * 18)); H[i] = ring * 0.3 + (fu < 0.03 || fu > 0.97 ? 0 : 0.6);
      const s = sh[p] * (fu < 0.03 || fu > 0.97 ? 0.45 : 1) * (0.85 + ring * 0.2);
      return [cl(118 * s), cl(84 * s), cl(54 * s)];
    });
    return { map: tex(map), normal: tex(normalFrom(S, H, 3), false) };
  }
  // a cluster of leaves on transparent background (tree foliage cards)
  _leaves() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = mulberry32(101);
    for (let i = 0; i < 160; i++) {
      const a = r() * Math.PI * 2, d = Math.sqrt(r()) * S * 0.42, x = S / 2 + Math.cos(a) * d, y = S / 2 + Math.sin(a) * d;
      const L = 14 + r() * 12, w = L * 0.45, rot = r() * Math.PI * 2, sh = 0.6 + r() * 0.5;
      g.save(); g.translate(x, y); g.rotate(rot);
      g.fillStyle = `rgb(${(60 + r() * 40) * sh | 0},${(96 + r() * 50) * sh | 0},${(30 + r() * 20) * sh | 0})`;
      g.beginPath(); g.moveTo(0, -L / 2); g.quadraticCurveTo(w, 0, 0, L / 2); g.quadraticCurveTo(-w, 0, 0, -L / 2); g.fill();
      g.strokeStyle = 'rgba(30,50,15,0.5)'; g.lineWidth = 0.8; g.beginPath(); g.moveTo(0, -L / 2); g.lineTo(0, L / 2); g.stroke();
      g.restore();
    }
    const t = tex(c, true, false); return { map: t };
  }
  _needles() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = mulberry32(111);
    g.lineCap = 'round';
    for (let b = 0; b < 7; b++) {
      const by = S * (0.12 + b * 0.12), len = S * (0.48 - Math.abs(b - 3) * 0.05);
      g.strokeStyle = 'rgb(60,44,30)'; g.lineWidth = 3; g.beginPath(); g.moveTo(S / 2 - len / 2, by); g.lineTo(S / 2 + len / 2, by); g.stroke();
      for (let i = 0; i < 70; i++) { const x = S / 2 - len / 2 + r() * len, sg = r() < 0.5 ? -1 : 1, L = 10 + r() * 12, sh = 0.6 + r() * 0.5; g.strokeStyle = `rgb(${34 * sh | 0},${(70 + r() * 30) * sh | 0},${40 * sh | 0})`; g.lineWidth = 1.6; g.beginPath(); g.moveTo(x, by); g.lineTo(x + r() * 6 - 3, by + sg * L); g.stroke(); }
    }
    return { map: tex(c, true, false) };
  }
  // particle sprite atlas (4×4): soft dot, smoke puff, flame, spark, droplet, leaf, dust, ring, star...
  _sprites() {
    const S = 512, T = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = mulberry32(121);
    const cell = (i, fn) => { g.save(); g.translate((i % 4) * T, Math.floor(i / 4) * T); fn(g); g.restore(); };
    const radial = (stops) => { const gr = g.createRadialGradient(T / 2, T / 2, 0, T / 2, T / 2, T / 2); stops.forEach(([o, col]) => gr.addColorStop(o, col)); g.fillStyle = gr; g.fillRect(0, 0, T, T); };
    cell(0, () => radial([[0, 'rgba(255,255,255,1)'], [0.4, 'rgba(255,255,255,0.5)'], [1, 'rgba(255,255,255,0)']]));          // 0 soft glow
    cell(1, () => { for (let k = 0; k < 14; k++) { const x = T / 2 + (r() - 0.5) * T * 0.4, y = T / 2 + (r() - 0.5) * T * 0.4, rr = T * (0.15 + r() * 0.18); const gr = g.createRadialGradient(x, y, 0, x, y, rr); gr.addColorStop(0, 'rgba(255,255,255,0.35)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, T, T); } }); // 1 smoke
    cell(2, () => { for (let k = 0; k < 10; k++) { const x = T / 2 + (r() - 0.5) * T * 0.25, y = T * (0.45 + r() * 0.2), rr = T * (0.12 + r() * 0.2); const gr = g.createRadialGradient(x, y, 0, x, y - rr * 0.6, rr * 1.4); gr.addColorStop(0, 'rgba(255,255,255,0.6)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.ellipse(x, y - rr * 0.4, rr * 0.7, rr * 1.4, 0, 0, Math.PI * 2); g.fill(); } }); // 2 flame tongue
    cell(3, () => { radial([[0, 'rgba(255,255,255,1)'], [0.12, 'rgba(255,255,255,0.9)'], [0.3, 'rgba(255,255,255,0.1)'], [1, 'rgba(255,255,255,0)']]); });  // 3 spark
    cell(4, () => { const gr = g.createRadialGradient(T * 0.42, T * 0.4, 2, T / 2, T / 2, T * 0.38); gr.addColorStop(0, 'rgba(255,255,255,0.95)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.35)'); gr.addColorStop(0.85, 'rgba(255,255,255,0.7)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.beginPath(); g.arc(T / 2, T / 2, T * 0.38, 0, Math.PI * 2); g.fill(); }); // 4 droplet
    cell(5, () => { g.translate(T / 2, T / 2); g.rotate(0.6); g.fillStyle = 'rgba(255,255,255,1)'; g.beginPath(); g.moveTo(0, -T * 0.4); g.quadraticCurveTo(T * 0.28, 0, 0, T * 0.4); g.quadraticCurveTo(-T * 0.28, 0, 0, -T * 0.4); g.fill(); g.strokeStyle = 'rgba(120,120,120,0.6)'; g.lineWidth = 3; g.beginPath(); g.moveTo(0, -T * 0.4); g.lineTo(0, T * 0.4); g.stroke(); }); // 5 leaf
    cell(6, () => { for (let k = 0; k < 40; k++) { const a = r() * 6.28, d = r() * T * 0.35; g.fillStyle = `rgba(255,255,255,${0.15 + r() * 0.3})`; g.beginPath(); g.arc(T / 2 + Math.cos(a) * d, T / 2 + Math.sin(a) * d, 2 + r() * 8, 0, 6.28); g.fill(); } }); // 6 dust
    cell(7, () => { g.strokeStyle = 'rgba(255,255,255,0.9)'; g.lineWidth = 8; g.filter = 'blur(4px)'; g.beginPath(); g.arc(T / 2, T / 2, T * 0.36, 0, Math.PI * 2); g.stroke(); }); // 7 ring
    cell(8, () => { g.translate(T / 2, T / 2); g.fillStyle = 'rgba(255,255,255,1)'; for (let k = 0; k < 6; k++) { g.rotate(Math.PI / 3); g.fillRect(-2, 0, 4, T * 0.42); } g.translate(-T / 2, -T / 2); radial([[0, 'rgba(255,255,255,0.6)'], [0.3, 'rgba(255,255,255,0)']]); }); // 8 snow/ice crystal
    cell(9, () => { g.fillStyle = 'rgba(255,255,255,0.9)'; g.beginPath(); for (let k = 0; k < 7; k++) { const a = k / 7 * 6.28, d = T * (0.25 + r() * 0.15); g.lineTo(T / 2 + Math.cos(a) * d, T / 2 + Math.sin(a) * d); } g.fill(); }); // 9 rock chip
    cell(10, () => { g.translate(T / 2, T / 2); g.scale(0.075, 1); const gr = g.createRadialGradient(0, 0, 0, 0, 0, T / 2); gr.addColorStop(0, 'rgba(255,255,255,0.9)'); gr.addColorStop(0.45, 'rgba(255,255,255,0.4)'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(-T / 2, -T / 2, T, T); }); // 10 streak (rain, wind)
    cell(11, () => { for (let k = 0; k < 6; k++) { g.strokeStyle = `rgba(255,255,255,${0.2 + r() * 0.3})`; g.lineWidth = 2 + r() * 4; g.beginPath(); g.arc(T / 2, T / 2, T * (0.15 + k * 0.05), r() * 6, r() * 6 + 2.5); g.stroke(); } }); // 11 swirl
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.flipY = false; /* the cells are counted from the top: upside down, flames, glow and smoke came out as empty cells */ t.needsUpdate = true; return t;
  }
  // a tileable water normal map (for the lake and the stream)
  _waterNormal() {
    const S = 256, A = field(S, 8, 4, 131), B = field(S, 16, 3, 132), H = new Float32Array(S * S);
    for (let i = 0; i < H.length; i++) H[i] = A[i] * 0.6 + B[i] * 0.4;
    const t = tex(normalFrom(S, H, 6), false); return t;
  }
  // a ground crack decal (earthbending), transparent
  _crack() {
    const S = 256, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), r = mulberry32(141);
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(30,22,14,0.55)'); gr.addColorStop(0.5, 'rgba(40,30,20,0.2)'); gr.addColorStop(1, 'rgba(40,30,20,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    g.strokeStyle = 'rgba(12,8,4,0.95)'; g.lineCap = 'round';
    const branch = (x, y, a, len, w) => { if (w < 0.6 || len < 6) return; g.lineWidth = w; g.beginPath(); g.moveTo(x, y); let cx = x, cy = y; for (let i = 0; i < 4; i++) { a += (r() - 0.5) * 0.8; cx += Math.cos(a) * len / 4; cy += Math.sin(a) * len / 4; g.lineTo(cx, cy); } g.stroke(); branch(cx, cy, a + (r() - 0.5) * 1.4, len * 0.65, w * 0.7); if (r() < 0.6) branch(cx, cy, a + (r() - 0.5) * 2, len * 0.5, w * 0.55); };
    for (let k = 0; k < 9; k++) branch(S / 2, S / 2, (k / 9) * Math.PI * 2 + r() * 0.4, S * 0.3, 2.6);
    return tex(c, true, false);
  }
  _scorch() {
    const S = 128, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d');
    const gr = g.createRadialGradient(S / 2, S / 2, 0, S / 2, S / 2, S / 2); gr.addColorStop(0, 'rgba(10,8,6,0.9)'); gr.addColorStop(0.6, 'rgba(20,14,10,0.5)'); gr.addColorStop(1, 'rgba(0,0,0,0)'); g.fillStyle = gr; g.fillRect(0, 0, S, S);
    return tex(c, true, false);
  }
}
