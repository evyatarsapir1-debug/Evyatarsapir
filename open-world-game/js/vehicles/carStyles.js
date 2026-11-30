// Per-model look: body proportions, lights / grille style, exterior extras, and the cockpit theme
// (dashboard and trim colours, seat material, instrument cluster, centre screen, steering wheel, brand emblem).
// All makes and names are fictional; nothing copies a real manufacturer's logo or trade dress.
import * as THREE from 'three';

// brands: an original letter mark on a coloured roundel (steering wheel hub, grille, boot)
export const BRANDS = {
  aurel: { mark: 'A', bg: '#1d2b44', fg: '#e8edf5' },   // everyday cars
  volta: { mark: 'V', bg: '#0e1116', fg: '#7fd3ff' },   // electric
  sela:  { mark: 'ס', bg: '#2f3a1f', fg: '#e9d9a6' },   // off-road
  atlas: { mark: 'Λ', bg: '#121212', fg: '#d9c38a' },   // luxury
  pulsar:{ mark: 'P', bg: '#b3160f', fg: '#ffffff' },   // sport / race
  retro: { mark: 'R', bg: '#f2ead8', fg: '#7a1a1a' },   // classic
  pitz:  { mark: 'פ', bg: '#ffcc33', fg: '#1b1b1b' },   // city car
};

// cockpit themes. cluster: 'digital' | 'analog'; screen: 'portrait' | 'wide' | 'small' | 'none';
// wheel: 'round' | 'sport' | 'race' | 'classic'; seat: 'leather' | 'quilted' | 'fabric' | 'alcantara' | 'vinyl'
export const CABINS = {
  default: { dash: 0x232427, trim: 0x2d2f33, seat: 0x3a3632, seatTex: 'fabric', accent: 0x8a8f96, cluster: 'digital', screen: 'small', wheel: 'round', brand: 'aurel' },
  ev:      { dash: 0xe9e6df, trim: 0x2b2b2b, seat: 0xf1efe9, seatTex: 'leather', accent: 0xc0c4c8, cluster: 'none', screen: 'portrait', wheel: 'round', brand: 'volta', wood: 0x6b4a2e },
  jeep:    { dash: 0x1c1d1a, trim: 0x3d3f36, seat: 0x4a4636, seatTex: 'fabric', accent: 0xb28a3a, cluster: 'analog', screen: 'small', wheel: 'round', brand: 'sela', grab: true },
  luxsuv:  { dash: 0x2a1d16, trim: 0x8a6a45, seat: 0xc9b08a, seatTex: 'quilted', accent: 0xd9c38a, cluster: 'digital', screen: 'wide', wheel: 'round', brand: 'atlas', wood: 0x5a3a22 },
  classic: { dash: 0x7a1a1a, trim: 0xe6dcc6, seat: 0xb8302a, seatTex: 'vinyl', accent: 0xd9d9d9, cluster: 'analog', screen: 'none', wheel: 'classic', brand: 'retro' },
  race:    { dash: 0x141414, trim: 0x1f1f1f, seat: 0x1a1a1a, seatTex: 'alcantara', accent: 0xd61a10, cluster: 'digital', screen: 'none', wheel: 'race', brand: 'pulsar', cage: true },
  mini:    { dash: 0x2e2e33, trim: 0xffcc33, seat: 0x5b6470, seatTex: 'fabric', accent: 0xffcc33, cluster: 'digital', screen: 'small', wheel: 'round', brand: 'pitz' },
  sports:  { dash: 0x1a1a1a, trim: 0x2a2a2a, seat: 0x7a1010, seatTex: 'leather', accent: 0xd61a10, cluster: 'digital', screen: 'wide', wheel: 'sport', brand: 'pulsar' },
  luxury:  { dash: 0x1e1a17, trim: 0x6b4a2e, seat: 0xd8cdb8, seatTex: 'quilted', accent: 0xd9c38a, cluster: 'digital', screen: 'wide', wheel: 'round', brand: 'atlas', wood: 0x5a3a22 },
};
export function cabinOf(T) { return CABINS[T.cabin] || (T.maxSpeed > 60 ? CABINS.sports : T.name?.includes('יוקרה') ? CABINS.luxury : CABINS.default); }

// ---- small canvas textures (made once, shared) -------------------------------------------------------------------
const texCache = new Map();
function canvasTex(key, w, h, draw, repeat) {
  if (texCache.has(key)) return texCache.get(key);
  const c = document.createElement('canvas'); c.width = w; c.height = h; draw(c.getContext('2d'), w, h);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(repeat, repeat); }
  texCache.set(key, t); return t;
}
// seat upholstery: a greyscale pattern multiplied by the seat colour
export function seatTexture(kind) {
  return canvasTex('seat_' + kind, 128, 128, (x, w, h) => {
    x.fillStyle = '#d8d8d8'; x.fillRect(0, 0, w, h);
    if (kind === 'quilted') {   // diamond quilting with stitch lines
      x.strokeStyle = '#8a8a8a'; x.lineWidth = 3;
      for (let i = -h; i < w + h; i += 32) { x.beginPath(); x.moveTo(i, 0); x.lineTo(i + h, h); x.stroke(); x.beginPath(); x.moveTo(i + h, 0); x.lineTo(i, h); x.stroke(); }
      x.setLineDash([3, 4]); x.strokeStyle = '#f4f4f4'; x.lineWidth = 1;
      for (let i = -h; i < w + h; i += 32) { x.beginPath(); x.moveTo(i + 3, 0); x.lineTo(i + h + 3, h); x.stroke(); }
    } else if (kind === 'fabric') {   // woven cloth
      for (let y = 0; y < h; y += 2) for (let i = 0; i < w; i += 2) { const v = 190 + ((i + y) % 4 ? 18 : -18) + Math.random() * 20; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(i, y, 2, 2); }
    } else if (kind === 'alcantara') {   // suede with a racing stripe
      for (let i = 0; i < 1800; i++) { const v = 150 + Math.random() * 60; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 2, 2); }
      x.fillStyle = '#ffffff'; x.fillRect(w / 2 - 6, 0, 12, h);
    } else if (kind === 'vinyl') {   // pleated bench vinyl
      for (let y = 0; y < h; y += 16) { x.fillStyle = '#efefef'; x.fillRect(0, y, w, 12); x.fillStyle = '#9a9a9a'; x.fillRect(0, y + 12, w, 4); }
    } else {   // leather: fine grain with perforated centre panel
      for (let i = 0; i < 2600; i++) { const v = 195 + Math.random() * 40; x.fillStyle = `rgb(${v},${v},${v})`; x.fillRect(Math.random() * w, Math.random() * h, 1.5, 1.5); }
      x.fillStyle = '#9c9c9c'; for (let y = 8; y < h; y += 8) for (let i = 36; i < w - 36; i += 8) x.fillRect(i, y, 2, 2);
      x.strokeStyle = '#7a7a7a'; x.lineWidth = 2; x.strokeRect(30, -2, w - 60, h + 4);
    }
  }, 3);
}
// the brand roundel (grille, boot lid, steering wheel hub)
export function brandTexture(brand) {
  const B = BRANDS[brand] || BRANDS.aurel;
  return canvasTex('brand_' + brand, 128, 128, (x, w) => {
    x.fillStyle = '#c9ced3'; x.beginPath(); x.arc(64, 64, 62, 0, Math.PI * 2); x.fill();
    x.fillStyle = B.bg; x.beginPath(); x.arc(64, 64, 54, 0, Math.PI * 2); x.fill();
    x.fillStyle = B.fg; x.font = 'bold 66px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(B.mark, 64, 68);
  });
}
const brandMats = new Map();
export function brandMaterial(brand) {
  if (!brandMats.has(brand)) brandMats.set(brand, new THREE.MeshStandardMaterial({ map: brandTexture(brand), metalness: 0.4, roughness: 0.3 }));
  return brandMats.get(brand);
}
// race livery: a white roundel with a number
export function numberMaterial(n) {
  return new THREE.MeshStandardMaterial({ transparent: true, roughness: 0.4, map: canvasTex('num_' + n, 128, 128, (x) => {
    x.fillStyle = '#ffffff'; x.beginPath(); x.arc(64, 64, 60, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#111111'; x.font = 'bold 78px Arial'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.fillText(String(n), 64, 70);
  }) });
}
