// Procedural PBR textures: every surface gets a colour map and a normal map (derived from its own height field),
// generated once on canvases at load time - no image downloads, tileable, detailed up close.
import * as THREE from 'three';

// ---- tileable value noise / fbm ---------------------------------------------------------------------------------
function hash(x, y, s) { let h = (x * 374761393 + y * 668265263 + s * 1442695041) | 0; h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967295; }
function vnoise(x, y, per, s) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf), m = (a) => ((a % per) + per) % per;
  const a = hash(m(xi), m(yi), s), b = hash(m(xi + 1), m(yi), s), c = hash(m(xi), m(yi + 1), s), d = hash(m(xi + 1), m(yi + 1), s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm(x, y, per, oct = 5, s = 1, gain = 0.5) {
  let sum = 0, amp = 1, norm = 0, f = 1;
  for (let i = 0; i < oct; i++) { sum += vnoise(x * f, y * f, per * f, s + i * 17) * amp; norm += amp; amp *= gain; f *= 2; }
  return sum / norm;
}
// non tileable noise for the world (terrain heights)
export function noise2(x, y, s = 0) {
  const xi = Math.floor(x), yi = Math.floor(y), xf = x - xi, yf = y - yi;
  const u = xf * xf * (3 - 2 * xf), v = yf * yf * (3 - 2 * yf);
  const a = hash(xi, yi, s), b = hash(xi + 1, yi, s), c = hash(xi, yi + 1, s), d = hash(xi + 1, yi + 1, s);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}
export function fbm2(x, y, oct = 5, s = 0) { let sum = 0, amp = 1, n = 0, f = 1; for (let i = 0; i < oct; i++) { sum += noise2(x * f, y * f, s + i * 31) * amp; n += amp; amp *= 0.5; f *= 2.03; } return sum / n; }

let MAX_ANISO = 8;
export function setAniso(n) { MAX_ANISO = n; }

// build colour + normal (+ roughness) textures from a per-pixel function returning [r,g,b,height,rough]
function make(size, fn, { normalStrength = 2, repeat = 1, srgb = true } = {}) {
  const N = size, H = new Float32Array(N * N), R = new Float32Array(N * N);
  const cc = document.createElement('canvas'); cc.width = cc.height = N;
  const cx = cc.getContext('2d'), img = cx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const o = fn(x / N, y / N, x, y), i = y * N + x;
    img.data[i * 4] = o[0]; img.data[i * 4 + 1] = o[1]; img.data[i * 4 + 2] = o[2]; img.data[i * 4 + 3] = 255;
    H[i] = o[3] ?? 0.5; R[i] = o[4] ?? 0.8;
  }
  cx.putImageData(img, 0, 0);
  const nc = document.createElement('canvas'); nc.width = nc.height = N;
  const nx = nc.getContext('2d'), nimg = nx.createImageData(N, N);
  const rc = document.createElement('canvas'); rc.width = rc.height = N;
  const rx = rc.getContext('2d'), rimg = rx.createImageData(N, N);
  for (let y = 0; y < N; y++) for (let x = 0; x < N; x++) {
    const i = y * N + x, l = H[y * N + ((x - 1 + N) % N)], r = H[y * N + ((x + 1) % N)], u = H[((y - 1 + N) % N) * N + x], d = H[((y + 1) % N) * N + x];
    let dx = (l - r) * normalStrength, dy = (u - d) * normalStrength, dz = 1; const len = Math.hypot(dx, dy, dz); dx /= len; dy /= len; dz /= len;
    nimg.data[i * 4] = (dx * 0.5 + 0.5) * 255; nimg.data[i * 4 + 1] = (dy * 0.5 + 0.5) * 255; nimg.data[i * 4 + 2] = (dz * 0.5 + 0.5) * 255; nimg.data[i * 4 + 3] = 255;
    const rv = Math.max(0, Math.min(1, R[i])) * 255; rimg.data[i * 4] = rv; rimg.data[i * 4 + 1] = rv; rimg.data[i * 4 + 2] = rv; rimg.data[i * 4 + 3] = 255;
  }
  nx.putImageData(nimg, 0, 0); rx.putImageData(rimg, 0, 0);
  const tex = (c, s) => { const t = new THREE.CanvasTexture(c); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); t.anisotropy = MAX_ANISO; if (s) t.colorSpace = THREE.SRGBColorSpace; t.generateMipmaps = true; t.minFilter = THREE.LinearMipmapLinearFilter; return t; };
  return { map: tex(cc, srgb), normalMap: tex(nc, false), roughnessMap: tex(rc, false) };
}
const cl = (v) => Math.max(0, Math.min(255, v));
const mix = (a, b, t) => a + (b - a) * t;

const cache = {};
const Q = { low: 256, medium: 512, high: 512, ultra: 1024 };
let QS = 512;
export function setTexQuality(q) { QS = Q[q] || 512; }

export const TEX = {
  sand() {
    return cache.sand ||= make(QS, (u, v) => {
      const big = fbm(u * 4, v * 4, 4, 4, 3), ripple = Math.sin((u * 40 + fbm(u * 6, v * 6, 6, 3, 9) * 6) * Math.PI * 2) * 0.5 + 0.5;
      const grain = hash(Math.floor(u * QS), Math.floor(v * QS), 5), peb = hash(Math.floor(u * QS / 3), Math.floor(v * QS / 3), 8) > 0.985 ? 1 : 0;
      const t = big * 0.7 + grain * 0.3;
      let r = mix(176, 214, t), g = mix(140, 178, t), b = mix(98, 128, t);
      if (peb) { r *= 0.62; g *= 0.6; b *= 0.58; }
      return [cl(r), cl(g), cl(b), ripple * 0.25 + grain * 0.35 + big * 0.3 + peb * 0.6, 0.92 + grain * 0.08];
    }, { normalStrength: 3 });
  },
  rock() {
    return cache.rock ||= make(QS, (u, v) => {
      const n = fbm(u * 6, v * 6, 6, 6, 21), cr = Math.abs(fbm(u * 3, v * 8, 3, 4, 33) - 0.5) < 0.02 ? 1 : 0, g = hash(Math.floor(u * QS), Math.floor(v * QS), 2);
      const t = n * 0.8 + g * 0.2;
      return [cl(mix(110, 168, t) - cr * 50), cl(mix(92, 142, t) - cr * 45), cl(mix(74, 112, t) - cr * 40), n - cr * 0.4 + g * 0.1, 0.85];
    }, { normalStrength: 5 });
  },
  dirt() {
    return cache.dirt ||= make(QS, (u, v) => {
      const n = fbm(u * 5, v * 5, 5, 5, 41), g = hash(Math.floor(u * QS), Math.floor(v * QS), 4), tr = (Math.abs(Math.sin(v * Math.PI * 8 + n * 2)) < 0.08 ? 1 : 0);
      const t = n * 0.75 + g * 0.25;
      return [cl(mix(120, 158, t) - tr * 18), cl(mix(98, 128, t) - tr * 16), cl(mix(72, 92, t) - tr * 12), n * 0.6 + g * 0.3 - tr * 0.2, 0.95];
    }, { normalStrength: 3 });
  },
  concrete() {
    return cache.concrete ||= make(QS, (u, v) => {
      const n = fbm(u * 8, v * 8, 8, 5, 51), g = hash(Math.floor(u * QS), Math.floor(v * QS), 6), stain = fbm(u * 2, v * 2, 2, 3, 55);
      const seam = (u * 4 % 1 < 0.004 || v * 4 % 1 < 0.004) ? 1 : 0, pit = g > 0.993 ? 1 : 0;
      const t = n * 0.5 + g * 0.2 + stain * 0.3;
      return [cl(mix(122, 172, t) - seam * 40 - pit * 40), cl(mix(118, 166, t) - seam * 40 - pit * 40), cl(mix(108, 154, t) - seam * 38 - pit * 40), 0.5 + n * 0.2 - seam * 0.5 - pit * 0.4, 0.88];
    }, { normalStrength: 2.5 });
  },
  asphalt() {
    return cache.asphalt ||= make(QS, (u, v) => {
      const g = hash(Math.floor(u * QS), Math.floor(v * QS), 7), n = fbm(u * 6, v * 6, 6, 4, 61), agg = g > 0.82 ? (g - 0.82) * 4 : 0;
      const t = n * 0.6 + agg;
      return [cl(52 + t * 50), cl(52 + t * 48), cl(50 + t * 46), g * 0.6 + n * 0.3, 0.9 - agg * 0.3];
    }, { normalStrength: 2.5 });
  },
  hesco() {
    // HESCO barrier: tan geotextile behind a welded steel mesh
    return cache.hesco ||= make(QS, (u, v) => {
      const n = fbm(u * 6, v * 6, 6, 4, 71), g = hash(Math.floor(u * QS), Math.floor(v * QS), 9);
      const gx = (u * 8) % 1, gy = (v * 8) % 1, wire = (gx < 0.035 || gy < 0.035) ? 1 : 0;
      const bulge = Math.sin(gx * Math.PI) * Math.sin(gy * Math.PI);
      const dirt = fbm(u * 3, v * 1.5, 3, 4, 77) * (1 - v * 0.6);
      let r = mix(168, 196, n) - dirt * 40, gg = mix(150, 176, n) - dirt * 38, b = mix(112, 132, n) - dirt * 30;
      if (wire) { r = 92 + g * 30; gg = 90 + g * 28; b = 84 + g * 26; }
      return [cl(r + g * 10), cl(gg + g * 10), cl(b + g * 8), wire ? 0.9 : bulge * 0.5 + g * 0.1, wire ? 0.45 : 0.95];
    }, { normalStrength: 4 });
  },
  canvas() {
    // tent canvas, olive drab
    return cache.canvas ||= make(QS, (u, v) => {
      const weave = (Math.sin(u * QS * 1.6) * Math.sin(v * QS * 1.6)) * 0.5 + 0.5, n = fbm(u * 4, v * 4, 4, 4, 81), g = hash(Math.floor(u * QS), Math.floor(v * QS), 3);
      const seam = Math.abs((u * 3) % 1 - 0.5) < 0.006 ? 1 : 0;
      return [cl(mix(86, 112, n) + weave * 8 - seam * 20 + g * 6), cl(mix(90, 112, n) + weave * 8 - seam * 20 + g * 6), cl(mix(62, 78, n) + weave * 6 - seam * 16), weave * 0.3 + n * 0.3 - seam * 0.4, 0.95];
    }, { normalStrength: 2 });
  },
  metal() {
    // corrugated, painted, scratched
    return cache.metal ||= make(QS, (u, v) => {
      const cor = Math.sin(u * Math.PI * 2 * 16) * 0.5 + 0.5, n = fbm(u * 5, v * 5, 5, 5, 91), g = hash(Math.floor(u * QS), Math.floor(v * QS), 1);
      const scratch = Math.abs(fbm(u * 2, v * 30, 2, 3, 95) - 0.5) < 0.01 ? 1 : 0, rust = Math.max(0, fbm(u * 4, v * 4, 4, 5, 99) - 0.62) * 3;
      const base = 205 - n * 40;
      return [cl(base - rust * 60 + scratch * 30), cl(base - rust * 100 + scratch * 30), cl(base - rust * 130 + scratch * 30), cor * 0.7 + rust * 0.2, 0.55 + rust * 0.4 - scratch * 0.2 + g * 0.05];
    }, { normalStrength: 6, srgb: true });
  },
  plaster() {
    // mud-brick plaster of village houses
    return cache.plaster ||= make(QS, (u, v) => {
      const n = fbm(u * 5, v * 5, 5, 6, 111), g = hash(Math.floor(u * QS), Math.floor(v * QS), 13);
      const bx = (u * 6 + (Math.floor(v * 12) % 2) * 0.5) % 1, by = (v * 12) % 1, brick = (bx < 0.04 || by < 0.06) ? 1 : 0;
      const peel = fbm(u * 2, v * 2, 2, 6, 117) > 0.7 ? 1 : 0, show = peel && brick;
      const stain = Math.max(0, 0.45 - v) * fbm(u * 10, v * 2, 10, 3, 119);
      const t = n * 0.7 + g * 0.3;
      return [cl(mix(170, 206, t) - show * 40 - stain * 60 + (peel ? -14 : 0)), cl(mix(142, 176, t) - show * 36 - stain * 56 + (peel ? -16 : 0)), cl(mix(108, 134, t) - show * 30 - stain * 46 + (peel ? -16 : 0)), n * 0.4 + (peel ? -0.2 : 0.1) - show * 0.2 + g * 0.08, 0.95];
    }, { normalStrength: 3 });
  },
  wood() {
    return cache.wood ||= make(QS, (u, v) => {
      const plank = Math.floor(u * 6), rnd = hash(plank, 0, 5), ring = Math.sin((v * 30 + fbm(u * 6, v * 2, 6, 3, 121) * 8 + rnd * 9) * Math.PI) * 0.5 + 0.5;
      const gap = (u * 6) % 1 < 0.03 ? 1 : 0, g = hash(Math.floor(u * QS), Math.floor(v * QS), 11);
      const t = ring * 0.5 + rnd * 0.3 + g * 0.2;
      return [cl(mix(96, 150, t) - gap * 60), cl(mix(72, 114, t) - gap * 50), cl(mix(48, 76, t) - gap * 40), ring * 0.3 - gap * 0.6, 0.8];
    }, { normalStrength: 2 });
  },
  sandbag() {
    return cache.sandbag ||= make(QS, (u, v) => {
      const row = Math.floor(v * 4), off = row % 2 ? 0.5 : 0, bx = (u * 2 + off) % 1, by = (v * 4) % 1;
      const pillow = Math.pow(Math.sin(bx * Math.PI), 0.4) * Math.pow(Math.sin(by * Math.PI), 0.5);
      const weave = (Math.sin(u * QS * 2) * Math.sin(v * QS * 2)) * 0.5 + 0.5, n = fbm(u * 6, v * 6, 6, 4, 131), g = hash(Math.floor(u * QS), Math.floor(v * QS), 12);
      const sh = 0.55 + pillow * 0.45;
      return [cl((mix(150, 186, n) + weave * 8 + g * 8) * sh), cl((mix(132, 162, n) + weave * 8 + g * 8) * sh), cl((mix(96, 118, n) + weave * 6) * sh), pillow * 0.8 + weave * 0.05, 0.95];
    }, { normalStrength: 4 });
  },
  camoNet() {
    // alpha mask camouflage netting
    if (cache.camoNet) return cache.camoNet;
    // leafy garnish in patches, with the knotted net showing through the gaps (soft edges, no blocky holes)
    const N = 512, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d'), img = x.createImageData(N, N);
    for (let j = 0; j < N; j++) for (let i = 0; i < N; i++) {
      const u = i / N, v = j / N, n = fbm(u * 6, v * 6, 6, 4, 141), k = (j * N + i) * 4, h = fbm(u * 14, v * 14, 14, 3, 143), leaf = fbm(u * 40, v * 40, 40, 2, 147);
      const gx = Math.abs(((i + j) % 22) - 11), gy = Math.abs(((i - j + 1100) % 22) - 11), strand = Math.min(gx, gy) < 1.3;
      const cover = Math.min(1, Math.max(0, (0.62 - h) * 9 + (leaf - 0.5) * 2.2));
      const a = Math.max(cover, strand ? 0.9 : 0), sh = 0.85 + leaf * 0.3;
      const col = cover < 0.3 && strand ? [64, 60, 44] : n > 0.55 ? [150, 128, 88] : n > 0.45 ? [118, 104, 72] : [88, 84, 56];
      img.data[k] = Math.min(255, col[0] * sh); img.data[k + 1] = Math.min(255, col[1] * sh); img.data[k + 2] = Math.min(255, col[2] * sh); img.data[k + 3] = Math.round(a * 255);
    }
    x.putImageData(img, 0, 0); const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = MAX_ANISO;
    return (cache.camoNet = { map: t });
  },
  bush() {
    // dry desert shrub (alpha cards)
    if (cache.bush) return cache.bush;
    const N = 256, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
    const rnd = (() => { let s = 7; return () => (s = (s * 16807) % 2147483647) / 2147483647; })();
    const branch = (px, py, ang, len, w, d) => {
      const ex = px + Math.cos(ang) * len, ey = py + Math.sin(ang) * len;
      x.strokeStyle = `rgb(${90 + d * 12},${74 + d * 10},${52 + d * 6})`; x.lineWidth = w; x.beginPath(); x.moveTo(px, py); x.lineTo(ex, ey); x.stroke();
      if (d > 0) { for (let i = 0; i < 3; i++) branch(ex, ey, ang + (rnd() - 0.5) * 1.3, len * (0.6 + rnd() * 0.2), w * 0.65, d - 1); }
      else { for (let i = 0; i < 4; i++) { x.fillStyle = `rgba(${110 + rnd() * 50},${110 + rnd() * 40},${60 + rnd() * 30},0.95)`; x.beginPath(); x.arc(ex + (rnd() - 0.5) * 8, ey + (rnd() - 0.5) * 8, 2 + rnd() * 3, 0, 7); x.fill(); } }
    };
    for (let i = 0; i < 7; i++) branch(128 + (rnd() - 0.5) * 30, 255, -Math.PI / 2 + (rnd() - 0.5) * 1.6, 50 + rnd() * 25, 5, 4);
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (cache.bush = { map: t });
  },
  grass() {
    if (cache.grass) return cache.grass;
    const N = 128, c = document.createElement('canvas'); c.width = c.height = N; const x = c.getContext('2d');
    for (let i = 0; i < 46; i++) {
      const bx = 10 + Math.random() * 108, h = 50 + Math.random() * 70, lean = (Math.random() - 0.5) * 40, t = Math.random();
      x.strokeStyle = `rgb(${140 + t * 60},${126 + t * 50},${70 + t * 30})`; x.lineWidth = 1.5 + Math.random() * 1.5;
      x.beginPath(); x.moveTo(bx, 128); x.quadraticCurveTo(bx + lean * 0.3, 128 - h * 0.6, bx + lean, 128 - h); x.stroke();
    }
    const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace;
    return (cache.grass = { map: t });
  },
  gunMetal() {
    return cache.gunMetal ||= make(Math.max(256, QS), (u, v) => {
      const g = hash(Math.floor(u * 256), Math.floor(v * 256), 17), n = fbm(u * 8, v * 8, 8, 4, 151), wear = Math.max(0, fbm(u * 5, v * 5, 5, 5, 157) - 0.66) * 3;
      const t = 30 + n * 12 + g * 6 + wear * 70;
      return [cl(t), cl(t + 1), cl(t + 3), g * 0.25 + n * 0.2, 0.42 - wear * 0.2 + g * 0.08];
    }, { normalStrength: 1.2 });
  },
  polymer() {
    return cache.polymer ||= make(Math.max(256, QS), (u, v) => {
      const g = hash(Math.floor(u * 256), Math.floor(v * 256), 19), n = fbm(u * 10, v * 10, 10, 3, 161), stip = hash(Math.floor(u * 96), Math.floor(v * 96), 23);
      const t = 26 + n * 8 + g * 6;
      return [cl(t), cl(t), cl(t + 2), stip * 0.5 + g * 0.2, 0.7 + g * 0.1];
    }, { normalStrength: 1.6 });
  },
  fde() {
    // flat dark earth polymer (stock, grip, handguard)
    return cache.fde ||= make(Math.max(256, QS), (u, v) => {
      const g = hash(Math.floor(u * 256), Math.floor(v * 256), 29), n = fbm(u * 10, v * 10, 10, 3, 171), dirt = fbm(u * 4, v * 4, 4, 4, 173);
      return [cl(128 + n * 14 + g * 8 - dirt * 22), cl(108 + n * 12 + g * 8 - dirt * 20), cl(80 + n * 10 + g * 6 - dirt * 16), g * 0.3 + n * 0.2, 0.75];
    }, { normalStrength: 1.4 });
  },
};

// a material with the three maps and world scale (metres per texture tile)
export function pbr(name, opts = {}) {
  const T = TEX[name]();
  const m = new THREE.MeshStandardMaterial({ map: T.map, normalMap: T.normalMap, roughnessMap: T.roughnessMap, roughness: opts.roughness ?? 1, metalness: opts.metalness ?? 0, color: opts.color ?? 0xffffff, side: opts.side ?? THREE.FrontSide });
  if (opts.normalScale) m.normalScale.set(opts.normalScale, opts.normalScale);
  return m;
}
// set UVs of a box so textures keep a world scale (metres per tile) on every face
export function boxUV(geo, scale = 1) {
  const pos = geo.attributes.position, nor = geo.attributes.normal, uv = geo.attributes.uv;
  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i), nx = Math.abs(nor.getX(i)), ny = Math.abs(nor.getY(i));
    if (ny > 0.5) uv.setXY(i, x / scale, z / scale); else if (nx > 0.5) uv.setXY(i, z / scale, y / scale); else uv.setXY(i, x / scale, y / scale);
  }
  uv.needsUpdate = true; return geo;
}
