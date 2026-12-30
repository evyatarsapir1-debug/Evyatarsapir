// The great powers. Every element has one on its own button (above the special one) and two that close the Power combo:
//   earth: The Falling Mountain  | marching stone towers, the closing ring of towers
//   fire:  The Fire Serpent      | pillars of fire, the fire whirl
//   water: The Eight Arms        | spouts bursting from the ground, the falls that freeze into a mountain of ice
//   air:   The Great Tornado     | three twisters, the sky falling
// Everything is built from shared geometry and materials that are compiled behind the loading screen (see grandWarm),
// and every loop frees what it made, so casting one never stalls a frame. These are methods of Magic (mixed in there).
import * as THREE from 'three';
import { clamp, rand, lerp } from '../core/util.js';
import { WaterRibbon } from './waterjet.js';

const _v = new THREE.Vector3(), _v2 = new THREE.Vector3(), _up = new THREE.Vector3(0, 1, 0);
const LITE = matchMedia('(pointer: coarse)').matches;
const outBack = (k) => { const x = k - 1; return 1 + 2.2 * x * x * x + 1.2 * x * x; };   // rises a little past its height, then settles
const ss = (a, b, x) => { const k = clamp((x - a) / (b - a), 0, 1); return k * k * (3 - 2 * k); };

// ---------- shapes ----------
// a tower of stone as the earth pushes it up: five rough blocks stacked a little askew, chipped edges, flat faces
function towerGeo(seed, H = 4.2, R = 0.72) {
  let s = seed * 9301 + 49297; const rnd = () => (s = (s * 9301 + 49297) % 233280) / 233280;
  const V = [], N = 7, blocks = 5; let y = -1.2, ox = 0, oz = 0;
  const tri = (a, b, c) => V.push(...a, ...b, ...c), quad = (a, b, c, d) => { tri(a, b, c); tri(a, c, d); };
  for (let b = 0; b < blocks; b++) {
    const k = b / (blocks - 1), h = (H + 1.2) / blocks * (0.85 + rnd() * 0.3), r = R * (1.12 - k * 0.38) * (0.94 + rnd() * 0.14), a0 = rnd() * 6.28, rings = [];
    ox += (rnd() - 0.5) * 0.12; oz += (rnd() - 0.5) * 0.12;
    const jag = Array.from({ length: N }, () => 0.86 + rnd() * 0.26);
    for (const [t, m] of [[0, 0.86], [0.1, 1], [0.55, 1.03], [0.88, 0.98], [1, 0.84]]) rings.push(Array.from({ length: N }, (_, i) => { const a = a0 + i / N * 6.283, q = r * m * jag[i] * (0.97 + rnd() * 0.06); return [ox + Math.cos(a) * q, y + t * h + (b === blocks - 1 && t === 1 ? (rnd() - 0.3) * 0.28 : (rnd() - 0.5) * 0.05), oz + Math.sin(a) * q]; }));
    for (let j = 0; j < rings.length - 1; j++) for (let i = 0; i < N; i++) { const n = (i + 1) % N; quad(rings[j][i], rings[j + 1][i], rings[j + 1][n], rings[j][n]); }
    const top = rings[4], c = [ox, y + h + (b === blocks - 1 ? 0.16 : 0), oz]; for (let i = 0; i < N; i++) tri(c, top[(i + 1) % N], top[i]);
    const bot = rings[0], c2 = [ox, y, oz]; for (let i = 0; i < N; i++) tri(c2, bot[i], bot[(i + 1) % N]);
    y += h * 0.97;
  }
  const g = new THREE.BufferGeometry(), p = new Float32Array(V); g.setAttribute('position', new THREE.BufferAttribute(p, 3));
  const uv = new Float32Array(p.length / 3 * 2); for (let i = 0; i < uv.length / 2; i++) { uv[i * 2] = (Math.atan2(p[i * 3 + 2], p[i * 3]) / 6.283 + 0.5) * 3; uv[i * 2 + 1] = p[i * 3 + 1] * 0.5; }
  g.setAttribute('uv', new THREE.BufferAttribute(uv, 2)); g.computeVertexNormals(); return g;
}
// a forged blade: a leaf with a raised spine and ground edges, a narrow neck, a short tang with a ring
export function bladeGeo() {
  const V = [], U = [], sec = [[0.5, 0.002, 0.001], [0.36, 0.034, 0.009], [0.16, 0.07, 0.017], [0.02, 0.088, 0.021], [-0.07, 0.06, 0.019], [-0.11, 0.02, 0.015], [-0.25, 0.016, 0.014], [-0.26, 0.032, 0.026], [-0.3, 0.03, 0.024]];
  const ring = ([z, w, t]) => [[w, 0, z], [w * 0.45, t * 0.8, z], [0, t, z], [-w * 0.45, t * 0.8, z], [-w, 0, z], [-w * 0.45, -t * 0.8, z], [0, -t, z], [w * 0.45, -t * 0.8, z]];
  const put = (p) => { V.push(...p); U.push(p[0] * 5 + 0.5, p[2] * 1.1 + 0.5); };
  for (let s = 0; s < sec.length - 1; s++) { const A = ring(sec[s]), B = ring(sec[s + 1]); for (let i = 0; i < 8; i++) { const n = (i + 1) % 8; put(A[i]); put(A[n]); put(B[n]); put(A[i]); put(B[n]); put(B[i]); } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(new Float32Array(V), 3)); g.setAttribute('uv', new THREE.BufferAttribute(new Float32Array(U), 2)); g.computeVertexNormals(); return g;
}
// worked steel: brushed along the blade, scratched, a little soot left in the hollows. The same drawing gives the colour and the shine
export function steelMaps() {
  const S = LITE ? 128 : 256, mk = () => { const c = document.createElement('canvas'); c.width = c.height = S; return c; }, c = mk(), r = mk(), x = c.getContext('2d'), y = r.getContext('2d');
  x.fillStyle = '#b9bec6'; x.fillRect(0, 0, S, S); y.fillStyle = 'rgb(70,70,70)'; y.fillRect(0, 0, S, S);
  for (let i = 0; i < S * 5; i++) { const px = Math.random() * S, py = Math.random() * S, l = 10 + Math.random() * S * 0.4, w = Math.random() < 0.5; x.fillStyle = `rgba(${w ? '235,240,248' : '70,74,82'},${Math.random() * 0.16})`; x.fillRect(px, py, 1, l); y.fillStyle = `rgba(${w ? '30,30,30' : '150,150,150'},${Math.random() * 0.2})`; y.fillRect(px, py, 1, l); }
  for (let i = 0; i < 34; i++) { const px = Math.random() * S, py = Math.random() * S, q = 4 + Math.random() * S * 0.1, g = x.createRadialGradient(px, py, 0, px, py, q); g.addColorStop(0, 'rgba(48,44,46,0.34)'); g.addColorStop(1, 'rgba(48,44,46,0)'); x.fillStyle = g; x.fillRect(px - q, py - q, q * 2, q * 2); const h = y.createRadialGradient(px, py, 0, px, py, q); h.addColorStop(0, 'rgba(190,190,190,0.5)'); h.addColorStop(1, 'rgba(190,190,190,0)'); y.fillStyle = h; y.fillRect(px - q, py - q, q * 2, q * 2); }
  for (let i = 0; i < 22; i++) { x.strokeStyle = 'rgba(250,252,255,0.5)'; x.lineWidth = 0.7; x.beginPath(); const px = Math.random() * S, py = Math.random() * S; x.moveTo(px, py); x.lineTo(px + rand(-26, 26), py + rand(-26, 26)); x.stroke(); }
  const t = new THREE.CanvasTexture(c), u = new THREE.CanvasTexture(r); t.colorSpace = THREE.SRGBColorSpace; for (const m of [t, u]) { m.wrapS = m.wrapT = THREE.RepeatWrapping; m.anisotropy = 4; } return { map: t, rough: u };
}
// the body of a real tornado: narrow and bent at the foot, opening out into the cloud
function funnelGeo(H, r0, r1, seed) {
  const g = new THREE.CylinderGeometry(1, 1, H, 28, 14, true), p = g.attributes.position;
  for (let i = 0; i < p.count; i++) { const k = p.getY(i) / H + 0.5, r = r0 + (r1 - r0) * Math.pow(k, 1.9), bx = Math.sin(k * 3.1 + seed) * 0.55 * k, bz = Math.cos(k * 2.4 + seed) * 0.4 * k; p.setXYZ(i, p.getX(i) * r + bx, k * H, p.getZ(i) * r + bz); }
  g.computeVertexNormals(); return g;
}

const NOISE = `float h(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f * f * (3.0 - 2.0 * f); return mix(mix(h(i), h(i + vec2(1, 0)), f.x), mix(h(i + vec2(0, 1)), h(i + vec2(1, 1)), f.x), f.y); }`;
// the wall of a tornado: torn bands of dust and cloud winding up round it, brown with earth at the foot and pale at the top,
// thick where one looks along the wall and thin in the middle, ragged at both ends
function windMaterial(time) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide,
    uniforms: { uTime: time, uOpacity: { value: 0 }, uSpeed: { value: 5 }, uLit: { value: new THREE.Color(0.7, 0.75, 0.8) }, uDust: { value: 1 } },
    vertexShader: 'varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec4 m = modelViewMatrix * vec4(position, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }',
    fragmentShader: `uniform float uTime, uOpacity, uSpeed, uDust; uniform vec3 uLit; varying vec2 vUv; varying vec3 vN, vV; ${NOISE}
      void main(){ float y = vUv.y, a = vUv.x * 6.28318 + y * 5.0 + uTime * uSpeed; vec2 c = vec2(cos(a), sin(a));
        float b = n(c * 1.4 + vec2(y * 9.0 - uTime * 1.2, 3.0)), d = n(c * 3.2 + vec2(y * 22.0 - uTime * 2.4, 11.0)), e = n(c * 7.0 + vec2(y * 46.0 - uTime * 4.0, 23.0));
        float s = b * 0.5 + d * 0.32 + e * 0.18, nv = abs(dot(normalize(vN), normalize(vV)));
        float body = smoothstep(0.28, 0.56, s) * 0.72 + 0.28, rim = smoothstep(0.0, 0.35, nv);
        float ends = smoothstep(0.0, 0.05, y + (s - 0.5) * 0.06) * (1.0 - smoothstep(0.6, 1.0, y + (b - 0.5) * 0.5));
        vec3 dust = mix(vec3(0.2, 0.145, 0.09), vec3(0.36, 0.37, 0.39), smoothstep(0.0, 0.6, y + (1.0 - uDust)));
        vec3 col = dust * uLit * (0.45 + 1.0 * s) * (0.8 + 0.5 * c.x * 0.5);
        gl_FragColor = vec4(col * 1.25, clamp(body * rim * ends * mix(1.0, 0.72, nv) * uOpacity, 0.0, 1.0)); }` });
}
// the body of the fire serpent, skinned over its path: burning from within, scales of darker flame sliding back along it,
// its outline licked into tongues
function serpentMaterial(time) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.FrontSide, uniforms: { uTime: time },
    vertexShader: `attribute float aA; uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; varying float vA; ${NOISE}
      void main(){ vUv = uv; vA = aA; float a = uv.x * 6.28318; float l = n(vec2(cos(a), sin(a)) * 2.2 + vec2(uv.y * 3.0 + uTime * 5.0, uTime * 3.0)); vec3 q = position + normal * (l * l * 0.26 - 0.04); vN = normal; vV = cameraPosition - q; gl_Position = projectionMatrix * viewMatrix * vec4(q, 1.0); }`,
    fragmentShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; varying float vA; ${NOISE}
      void main(){ float a = vUv.x * 6.28318; vec2 c = vec2(cos(a), sin(a));
        float s = n(c * 2.0 + vec2(vUv.y * 4.0 + uTime * 4.0, uTime)) * 0.55 + n(c * 5.0 + vec2(vUv.y * 11.0 + uTime * 8.0, 7.0)) * 0.45;
        float nv = clamp(dot(normalize(vN), normalize(vV)), 0.0, 1.0), heat = clamp(nv * 0.75 + (s - 0.45) * 1.3, 0.0, 1.0);
        vec3 col = mix(vec3(0.55, 0.05, 0.0), vec3(1.5, 0.36, 0.03), smoothstep(0.0, 0.5, heat)); col = mix(col, vec3(2.3, 1.25, 0.34), smoothstep(0.5, 1.0, heat));
        gl_FragColor = vec4(col, smoothstep(0.05, 0.4, nv + (s - 0.4) * 0.8) * vA); }` });
}

// a standing wall of flame (the whirl of fire, the pillars): tongues torn upwards as they wind round, hottest at the foot
function fireWallMaterial(time) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, side: THREE.DoubleSide, uniforms: { uTime: time, uOpacity: { value: 0 }, uSpeed: { value: 4 } },
    vertexShader: `uniform float uTime; varying vec2 vUv; varying vec3 vN, vV; void main(){ vUv = uv; vec3 q = position; q.x += sin(uv.y * 9.0 - uTime * 7.0) * 0.14 * uv.y; q.z += cos(uv.y * 7.0 - uTime * 6.0) * 0.14 * uv.y; vec4 m = modelViewMatrix * vec4(q, 1.0); vN = normalMatrix * normal; vV = -m.xyz; gl_Position = projectionMatrix * m; }`,
    fragmentShader: `uniform float uTime, uOpacity, uSpeed; varying vec2 vUv; varying vec3 vN, vV; ${NOISE}
      void main(){ float y = vUv.y, a = vUv.x * 6.28318 + y * 3.4 + uTime * uSpeed; vec2 c = vec2(cos(a), sin(a));
        float b = n(c * 1.6 + vec2(y * 4.0 - uTime * 3.6, 3.0)), d = n(c * 3.6 + vec2(y * 8.0 - uTime * 6.5, 11.0)), e = n(c * 8.0 + vec2(y * 17.0 - uTime * 10.0, 23.0));
        float s = b * 0.5 + d * 0.32 + e * 0.18, nv = abs(dot(normalize(vN), normalize(vV))), f = s - y * 0.4 + 0.12;
        float al = smoothstep(0.26, 0.46, f) * smoothstep(0.0, 0.4, nv) * smoothstep(0.0, 0.04, y) * (1.0 - smoothstep(0.75, 1.0, y));
        vec3 col = mix(vec3(0.5, 0.04, 0.0), vec3(1.6, 0.4, 0.04), smoothstep(0.28, 0.48, f)); col = mix(col, vec3(2.3, 1.3, 0.4), smoothstep(0.48, 0.72, f));
        gl_FragColor = vec4(col, clamp(al * uOpacity, 0.0, 1.0)); }` });
}

export const GRAND = {  grandSetup() {
    this.towerGeos = [1, 2, 3].map((s) => towerGeo(s * 17)); this.funnelGeos = [funnelGeo(11, 0.5, 3.6, 0), funnelGeo(11, 0.32, 2.5, 1.7)]; this.twistGeo = funnelGeo(4.2, 0.22, 1.05, 0.6);
    this.boulderGeo = this.rockGeos[1];
    this.mat.wind = windMaterial(this.U.uTime); this.mat.serpent = serpentMaterial(this.U.uTime); this.mat.fireWall = fireWallMaterial(this.U.uTime);
    this.windRing0 = new THREE.TorusGeometry(1, 0.1, 6, 40);
  },
  // everything the great powers are drawn with, once, behind the loading screen
  grandWarm(at) {
    const G = new THREE.Group(), add = (g, m) => { const o = new THREE.Mesh(g, m); o.castShadow = o.receiveShadow = true; o.position.copy(at); G.add(o); };
    for (const g of this.towerGeos) add(g, this.rockMat); for (const g of this.rockGeos) add(g, this.rockMat); add(this.bladeGeo, this.mat.metal); add(this.shardGeo, this.mat.ice);
    for (const g of [...this.funnelGeos, this.twistGeo, this.windRing0]) { add(g, this.mat.swirl); add(g, this.mat.wind); add(g, this.mat.fireWall); }
    return G;
  },
  // a wall of wind of its own (the shader is shared; dust 0..1 = how much earth it carries), lit like the air round it
  _windMat(speed, dust) { const m = this.mat.wind.clone(), f = this.game.scene.fog?.color; m.uniforms.uTime = this.U.uTime; m.uniforms.uSpeed.value = speed; m.uniforms.uDust.value = dust; if (f) { const l = clamp((f.r + f.g + f.b) / 3 * 1.5, 0.06, 1.05); m.uniforms.uLit.value.setRGB(l, l, l); } return m; },
  _fireWall(geo, speed) { const m = new THREE.Mesh(geo, this.mat.fireWall.clone()); m.material.uniforms.uTime = this.U.uTime; m.material.uniforms.uSpeed.value = speed; m.renderOrder = 4; this.game.scene.add(m); return m; },
  // where a power lands: the foe in front (aim assist), or a spot ahead of the caster; always on the floor, never on top
  // of something that was raised a moment ago
  _floor(c, x, z) { const T = this.game.terrain.heightAt(x, z); return this.game.collision.groundAt(x, z, c.flying || c.mount || c.grounded === false ? T + 2.5 : c.pos.y + 1.2); },
  _spot(c, aim, range = 14, rest = 8) {
    const a = this._assist(c, aim, range), f = this._flatAim(c, aim).setY(0).normalize(), p = new THREE.Vector3();
    if (a.target) { p.copy(a.target.center || a.target.pos); const d = _v.copy(p).sub(c.pos).setY(0); if (d.length() > range) p.copy(c.pos).addScaledVector(d.normalize(), range); } else p.copy(c.pos).addScaledVector(f, rest);
    p.y = this._floor(c, p.x, p.z); const d = p.clone().sub(c.pos).setY(0); return { p, f: d.lengthSq() > 0.2 ? d.normalize() : f, d: Math.hypot(p.x - c.pos.x, p.z - c.pos.z), target: a.target };
  },
  _gk(c) { return c.avatarCast ? 1.3 : 1; },
  _pose(c, kind, dur, aim) { if (c.char) c.char.pose = { kind, k: 0, dur, aim: aim?.dir?.clone() }; if (aim) c.faceAim?.(aim.dir); },
  // earth thrown up where something breaks out of the ground: clods, chips, and a low skirt of dust
  _burstGround(p, k = 1) {
    const P = this.P;
    P.emit({ pos: p, count: 16 * k, radius: 0.5 * k, spread: 0.15, radial: 2.4, vel: _v.set(0, 5.5, 0), velSpread: 1.8, life: [0.6, 1.2], size: [0.17, 0.1], color: 0x5c4c3c, alpha: [1, 0.8], sprite: 'chip', gravity: 13, drag: 0.3, bounce: true });
    P.emit({ pos: _v2.copy(p).setY(p.y + 0.15), count: 12 * k, radius: 0.5 * k, spread: 0.2, radial: 3.2, vel: _v.set(0, 0.9, 0), life: [0.8, 1.7], size: [0.7 * k, 2.5 * k], color: 0x86755e, color1: 0xa89a84, alpha: [0.5, 0], sprite: 'smoke', drag: 2.2 });
  },
  // one tower: breaks out of the ground in a fifth of a second, stands, then crumbles back into it
  _tower(c, p, o = {}) {
    const self = this, g = this.game, s = o.s || 1, hold = o.hold || 1.7, H = 4.2 * s, up = o.up || 0.2;
    const m = new THREE.Mesh(this.towerGeos[(Math.random() * 3) | 0], this.rockMat); m.scale.set(s, s * (o.tall || 1), s); m.castShadow = m.receiveShadow = true;
    m.rotation.set(o.lx || rand(-0.05, 0.05), rand(0, 6.28), o.lz || rand(-0.05, 0.05), 'YXZ'); if (o.lean) { m.quaternion.setFromAxisAngle(o.lean, o.leanA || 0.3).multiply(new THREE.Quaternion().setFromAxisAngle(_up, rand(0, 6.28))); }
    m.position.copy(p).setY(p.y - H * (o.tall || 1) - 0.4); g.scene.add(m);
    this.decal(this.mat.crack, p, 2.6 * s, 7); this._burstGround(p, s); this.audio.play('earthRise', p, 0.6 + s * 0.3); this.shake(0.22 * s, p);
    const col = o.solid === false ? null : g.collision.addDynamic({ type: 'c', x: p.x, z: p.z, r: 0.62 * s, y0: p.y - 1, y1: p.y - 1, tag: 'pillar', owner: c, fresh: true });
    const n = this.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 1.5 * s, (o.dmg || 14) * (c.power || 1), 'earth', c, o.knock ?? 4, { exclude: o.hit, lift: o.lift ?? 7 }); if (n && c.isPlayer) g.progress.trial('earth.combat', n);
    let t = 0, gone = false; const y1 = p.y, y0 = p.y - H * (o.tall || 1) - 0.4;
    this.add({ update(dt) {
      t += dt; const k = clamp(t / up, 0, 1), sink = clamp((t - hold) / 0.7, 0, 1), e = k < 1 ? outBack(k) : 1;
      m.position.y = lerp(y0, y1, e) - sink * sink * (H * (o.tall || 1) + 0.6); if (sink > 0) { m.position.x = p.x + rand(-0.03, 0.03); m.position.z = p.z + rand(-0.03, 0.03); }
      if (col) col.y1 = sink > 0.25 ? p.y - 1 : p.y + H * (o.tall || 1) * 0.94 * k;
      // grit running down its sides while it moves
      if ((t < 0.5 || sink > 0) && Math.random() < 0.7) self.P.emit({ pos: _v.set(p.x, p.y + rand(0.2, H * 0.8) * (1 - sink), p.z), count: 2, radius: 0.6 * s, spread: 0.1, life: [0.4, 0.8], size: [0.09, 0.06], color: 0x6e5e4c, alpha: [1, 0.6], sprite: 'chip', gravity: 11, exact: true });
      if (sink > 0 && !gone) { gone = true; self.P.emit({ pos: _v.copy(p).setY(p.y + 0.3), count: 14 * s, radius: 0.7 * s, radial: 2, spread: 0.3, vel: _v2.set(0, 0.8, 0), life: [0.9, 1.8], size: [0.9 * s, 3 * s], color: 0x8a7a64, alpha: [0.5, 0], sprite: 'smoke', drag: 2 }); if (o.sound !== false) self.audio.play('earthHit', p, 0.5); }
      if (sink >= 1) { g.scene.remove(m); if (col) g.collision.removeDynamic(col); return false; }
      return true;
    } });
    return m;
  },
  // ================= EARTH =================
  // combo, third: towers of stone march out of the ground towards the enemy, each taller than the last
  earthTowers(c, aim) {
    const S = this._spot(c, aim, 13, 9), k = this._gk(c), n = 5, hit = new Set(), side = new THREE.Vector3(S.f.z, 0, -S.f.x); this._pose(c, 'lift', 0.7, aim);
    const D = Math.max(4, S.d), pts = []; for (let i = 0; i < n; i++) { const d = lerp(2, D, i / (n - 1)), p = c.pos.clone().addScaledVector(S.f, d).addScaledVector(side, i === n - 1 ? 0 : (i % 2 ? 0.75 : -0.75)); p.y = this._floor(c, p.x, p.z); pts.push(p); }
    pts.forEach((p, i) => this.later(0.14 + i * 0.085, () => this._tower(c, p, { s: (0.55 + i * 0.12) * k, dmg: 9 + i * 2, hit, hold: 1.5 + i * 0.12, sound: i === n - 1 })));
  },
  // combo, fourth: a ring of great towers closes over the enemy like a hand, and one more breaks out from under him
  earthRing(c, aim) {
    const g = this.game, S = this._spot(c, aim, 14, 8), k = this._gk(c), p = S.p, n = 7, R = 2.9 * k; this._pose(c, 'slam', 0.9, aim);
    const at = []; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.3, q = new THREE.Vector3(p.x + Math.cos(a) * R, 0, p.z + Math.sin(a) * R); q.y = this._floor(c, q.x, q.z); if (q.distanceTo(c.pos) > 1.3) at.push([q, a]); }
    this.audio.play('quake', p, 0.8); this.decal(this.mat.crack, p, 8 * k, 9);
    at.forEach(([q, a], i) => this.later(0.18 + i * 0.045, () => this._tower(c, q, { s: 0.92 * k, dmg: 8, lift: 2, knock: 0, hold: 1.9, lean: new THREE.Vector3(Math.sin(-a), 0, Math.cos(a)).normalize(), leanA: 0.34, sound: i === 0 })));
    this.later(0.72, () => { this._tower(c, p, { s: 1.25 * k, tall: 1.12, up: 0.16, dmg: 34, lift: 11, knock: 3, hold: 1.5 }); this.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 3.4 * k, 16 * (c.power || 1), 'earth', c, 5, { falloff: true, lift: 6 }); this.debris(_v.copy(p).setY(p.y + 0.6).clone(), 1.8); this.shake(0.8, p); this.audio.play('earthHit', p, 1.2); g.vegetation.push(p.x, p.z, 6, 1); });
  },
  // the great power: pieces of the ground are torn out all round, fly together over his head into one mountain of rock,
  // hang there for a moment - and fall on the enemy
  _earth_mountain(c, A, aim) {
    const self = this, g = this.game, k = this._gk(c), S = this._spot(c, aim, 20, 11), n = 11, core = new THREE.Group(), parts = [], T1 = 1.0, T2 = 1.3, T3 = 1.85;
    const top = () => _v2.set(c.pos.x, c.pos.y + 3.7 * k, c.pos.z).addScaledVector(S.f, 1.1);
    this._pose(c, 'raise', 1.5, aim); this.audio.play('quake', c.pos); this.shake(0.4, c.pos); core.visible = false; g.scene.add(core);
    const big = new THREE.Mesh(this.boulderGeo, this.rockMat); big.scale.set(1.25 * k, 1.1 * k, 1.2 * k); big.castShadow = big.receiveShadow = true; core.add(big);
    for (let i = 0; i < n; i++) {
      const a = i / n * 6.283 + rand(-0.2, 0.2), r = rand(2.3, 4.2), p = new THREE.Vector3(c.pos.x + Math.cos(a) * r, 0, c.pos.z + Math.sin(a) * r); p.y = this._floor(c, p.x, p.z);
      const m = new THREE.Mesh(this.rockGeos[i % 4], this.rockMat), s = rand(0.42, 0.8) * k, dir = new THREE.Vector3(Math.cos(i * 2.4), Math.sin(i * 1.7) * 0.8, Math.sin(i * 2.4)).normalize().multiplyScalar(0.85 * k);
      m.scale.setScalar(s); m.position.copy(p).setY(p.y - s); m.castShadow = m.receiveShadow = true; g.scene.add(m); parts.push({ m, p, s, dir, d: i * 0.035, w: new THREE.Vector3(rand(-3, 3), rand(-3, 3), rand(-3, 3)), b: false });
    }
    let t = 0, thrown = false; const from = new THREE.Vector3(), vel = new THREE.Vector3();
    this.add({ update(dt) {
      t += dt; const C = top();
      if (!thrown) {
        for (const q of parts) {
          const e = clamp((t - q.d) / (T1 - q.d), 0, 1); if (e <= 0) continue; if (!q.b) { q.b = true; self.decal(self.mat.crack, q.p, 2.4 * q.s, 6); self._burstGround(q.p, 0.6); if (parts.indexOf(q) % 4 === 0) self.audio.play('earthRise', q.p, 0.7); }
          // first straight up out of its hole, then curving in over his head
          const rise = ss(0, 0.45, e), inn = ss(0.3, 1, e); q.m.position.set(lerp(q.p.x, C.x + q.dir.x, inn), lerp(lerp(q.p.y - q.s, q.p.y + 2.2, rise), C.y + q.dir.y, inn), lerp(q.p.z, C.z + q.dir.z, inn));
          if (e < 1) { q.m.rotation.x += q.w.x * dt; q.m.rotation.y += q.w.y * dt; }
          if (Math.random() < 0.35 && e < 1) self.P.emit({ pos: q.m.position, count: 1, spread: q.s * 0.6, life: [0.5, 0.9], size: [0.1, 0.07], color: 0x64543f, alpha: [1, 0.7], sprite: 'chip', gravity: 11, exact: true });
        }
        if (t > T1 - 0.12 && !core.visible) { core.visible = true; self.audio.play('earthHit', C, 1); self.shake(0.45, C); self._burstGround(C.clone(), 1.2); }
        core.position.copy(C); if (core.visible) core.position.y += Math.sin(t * 30) * 0.02;
        if (Math.random() < 0.6 && t > 0.5) self.P.emit({ pos: C, count: 1, spread: 1.1 * k, life: [0.6, 1.1], size: [0.4, 1.2], color: 0x8a7a64, alpha: [0.3, 0], sprite: 'smoke', drag: 1, gravity: 1.5, exact: true });
        if (t >= T2) { thrown = true; from.copy(C); for (const q of parts) { g.scene.remove(q.m); q.m.position.sub(C); core.add(q.m); } self._pose(c, 'slam', 0.6, aim); self.audio.play('airVortex', C, 0.7); if (S.target?.alive !== false && S.target) { const q = S.target.center || S.target.pos; S.p.set(q.x, self._floor(c, q.x, q.z), q.z); } }
        return true;
      }
      const e = clamp((t - T2) / (T3 - T2), 0, 1), x = e * e * 0.35 + e * 0.65; vel.copy(core.position);
      core.position.lerpVectors(from, _v.copy(S.p).setY(S.p.y + 0.5), x); core.position.y += Math.sin(x * Math.PI) * 2.6; core.rotation.x += dt * 3.2 * S.f.z; core.rotation.z -= dt * 3.2 * S.f.x;
      self.P.emit({ pos: core.position, count: 2, spread: 1, life: [0.5, 1], size: [0.8, 2], color: 0x8a7a64, alpha: [0.35, 0], sprite: 'smoke', drag: 1.5, exact: true });
      if (e < 1) return true;
      g.scene.remove(core); self._mountainLands(c, A, S.p.clone(), k); return false;
    } });
  },
  _mountainLands(c, A, p, k) {
    const g = this.game, P = this.P; this.audio.play('earthHit', p, 1.5); this.audio.play('quake', p, 1.2); this.audio.play('thunder', p, 0.5); this.shake(1.1, p);
    this.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 5.2 * k, A.dmg * (c.power || 1), 'earth', c, 9, { falloff: true, lift: 9 });
    this.decal(this.mat.crack, p, 11 * k, 14); this.debris(_v.copy(p).setY(p.y + 0.8).clone(), 2.6); this.debris(_v.copy(p).setY(p.y + 1.4).clone(), 1.8);
    P.emit({ pos: _v.copy(p).setY(p.y + 0.3), count: 46, radius: 1, spread: 0.3, radial: 9, vel: _v2.set(0, 0.8, 0), life: [1, 2.2], size: [1.4, 5], color: 0x86765f, color1: 0xb0a28c, alpha: [0.6, 0], sprite: 'smoke', drag: 2.2 });
    P.emit({ pos: p, count: 60, radius: 0.8, radial: 5, vel: _v2.set(0, 9, 0), velSpread: 3, life: [0.8, 1.7], size: [0.2, 0.12], color: 0x5c4c3c, alpha: [1, 0.7], sprite: 'chip', gravity: 14, bounce: true });
    g.vegetation.push(p.x, p.z, 9 * k, 1);
    // the ground is driven up all round the blow
    const n = 8; for (let i = 0; i < n; i++) { const a = i / n * 6.283 + 0.2, q = new THREE.Vector3(p.x + Math.cos(a) * 3.1 * k, 0, p.z + Math.sin(a) * 3.1 * k); q.y = this._floor(c, q.x, q.z); if (q.distanceTo(c.pos) < 1.6) continue; this.later(0.03 + (i % 3) * 0.03, () => this._tower(c, q, { s: rand(0.4, 0.6) * k, dmg: 0.1, knock: 0, lift: 0, solid: false, hold: 2.1, up: 0.14, sound: false, lean: new THREE.Vector3(Math.sin(a), 0, -Math.cos(a)).normalize(), leanA: 0.55 })); }
  },
  // ================= FIRE =================
  // fire standing up from a point on the ground: a burning column with its smoke and embers
  _fireColumn(c, p, o = {}) {
    const self = this, k = o.k || 1, dur = o.dur || 0.55, H = o.h || 4.5, wall = this._fireWall(this.twistGeo, 3); let t = 0; wall.position.copy(p); wall.scale.setScalar(0.01);
    this.decal(this.mat.scorch, p, 2.6 * k, 8); this.audio.play('fireBoom', p, 0.55); this.shake(0.2 * k, p);
    this.P.emit({ pos: p, count: 14 * k, radius: 0.3, radial: 4, vel: _v.set(0, 6, 0), velSpread: 2, life: [0.5, 1.2], size: [0.1, 0.03], color: 0xffc070, intensity: 4, alpha: [1, 0], sprite: 'spark', add: true, gravity: 8, bounce: true });
    this.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 1.6 * k, (o.dmg || 12) * (c.power || 1), 'fire', c, 4, { exclude: o.hit, lift: 6 });
    this.add({ update(dt) {
      t += dt; const e = Math.min(1, t / 0.1) * (1 - ss(dur * 0.65, dur, t)), n = LITE ? 3 : 5; wall.scale.set(0.95 * k, H / 4.2 * (0.3 + 0.7 * e), 0.95 * k); wall.material.uniforms.uOpacity.value = e;
      for (let i = 0; i < n; i++) self.P.emit({ pos: _v.set(p.x, p.y + rand(0, 0.5), p.z), count: 1, radius: 0.28 * k, spread: 0.14, vel: _v2.set(0, rand(0.55, 1) * H * 3.1 * e, 0), velSpread: 0.6, life: [0.26, 0.46], size: [1.25 * k, 0.55 * k], color: 0xffd080, color1: 0xc0300a, intensity: 2.6, intensity1: 0.9, alpha: [e, 0], sprite: 'flame', add: true, drag: 2.2, exact: true });
      if (Math.random() < 0.4) self.P.emit({ pos: _v.set(p.x, p.y + H * 0.8, p.z), count: 1, spread: 0.4, vel: _v2.set(0, 2.4, 0), life: [0.9, 1.7], size: [1 * k, 3 * k], color: 0x2c2622, color1: 0x645c56, alpha: [0.4 * e, 0], sprite: 'smoke', drag: 1, exact: true });
      if (t < dur) return true; self.game.scene.remove(wall); wall.material.dispose(); return false;
    } });
  },
  // combo, third: pillars of fire break out one after another along the ground to the enemy
  firePillars(c, aim) {
    const S = this._spot(c, aim, 14, 10), k = this._gk(c), n = 5, hit = new Set(); this._pose(c, 'push', 0.5, aim); this.audio.play('fireWave', c.pos);
    const l = this.light(0xff7a2a, 26, c.pos.clone().setY(c.pos.y + 2), 20); let t = 0, D = Math.max(4, S.d);
    for (let i = 0; i < n; i++) { const p = c.pos.clone().addScaledVector(S.f, lerp(2.2, D, i / (n - 1))).addScaledVector(_v.set(S.f.z, 0, -S.f.x), i === n - 1 ? 0 : i % 2 ? 1 : -1); p.y = this._floor(c, p.x, p.z); this.later(0.12 + i * 0.1, () => { if (l) l.position.copy(p).setY(p.y + 2); this._fireColumn(c, p, { k: (0.75 + i * 0.1) * k, h: 3.8 + i * 0.6, dmg: 10 + i * 2, hit, dur: 0.75 + i * 0.07 }); }); }
    if (l) this.add({ update: (dt) => { t += dt; l.intensity = 26 * Math.max(0, 1 - t / 1.4) * rand(0.8, 1.1); if (t > 1.4) { this.freeLight(l); return false; } return true; } });
  },
  // combo, fourth: a whirl of fire round the enemy - two sheets of flame winding up round each other into the sky
  fireWhirl(c, aim) {
    const self = this, g = this.game, S = this._spot(c, aim, 14, 8), k = this._gk(c), p = S.p, DUR = 2.3, H = 6.5 * k, W = [this._fireWall(this.funnelGeos[0], 5), this._fireWall(this.funnelGeos[1], 8)]; for (const m of W) { m.position.copy(p); m.scale.setScalar(0.01); } this._pose(c, 'raise', 0.8, aim); this.audio.play('fireCast', c.pos);
    const l = this.light(0xff6a1f, 0, p.clone().setY(p.y + 2.5), 26); let t = -0.25, tick = 0, spin = 0, snd = 0;
    this.add({ update(dt) {
      t += dt; if (t < 0) return true; tick -= dt; snd -= dt; spin += dt * 8.5; const e = ss(0, 0.45, t) * (1 - ss(DUR - 0.5, DUR, t)), n = LITE ? 8 : 13; W.forEach((m, i) => { m.scale.set(k * (i ? 0.62 : 0.7) * (0.4 + 0.6 * e), H / 11 * (0.15 + 0.85 * e), k * (i ? 0.62 : 0.7) * (0.4 + 0.6 * e)); m.material.uniforms.uOpacity.value = e; });
      if (snd <= 0) { snd = 0.75; self.audio.play('fireWave', p, 0.8); }
      if (l) l.intensity = 34 * e * rand(0.82, 1.1);
      for (let i = 0; i < n; i++) {
        const y = Math.pow(Math.random(), 1.25), arm = i % 2 ? Math.PI : 0, a = spin + arm - y * 5.2 + rand(-0.35, 0.35), r = (0.45 + y * 1.75) * k * (0.5 + 0.5 * e), w = 9;
        self.P.emit({ pos: _v.set(p.x + Math.cos(a) * r, p.y + 0.1 + y * H * e, p.z + Math.sin(a) * r), count: 1, spread: 0.08, vel: _v2.set(-Math.sin(a) * w * r * 0.55, 2.6 + y * 2, Math.cos(a) * w * r * 0.55), life: [0.22, 0.4], size: [(0.95 + y * 0.7) * k, 0.5 * k], color: 0xffc870, color1: 0xb82a08, intensity: 2.4, intensity1: 0.8, alpha: [0.95 * e, 0], sprite: 'flame', add: true, drag: 0.6, swirl: 9, swirlC: p, exact: true });
      }
      if (Math.random() < 0.6) self.P.emit({ pos: _v.set(p.x, p.y + rand(0, H), p.z), count: 2, radius: 1.8 * k, vel: _v2.set(0, 4, 0), life: [0.8, 1.5], size: [0.08, 0.03], color: 0xffb060, intensity: 4, alpha: [e, 0], sprite: 'spark', add: true, swirl: 7, swirlC: p, drag: 0.4, exact: true });
      if (Math.random() < 0.5) self.P.emit({ pos: _v.set(p.x, p.y + H * 0.95, p.z), count: 1, spread: 0.9, vel: _v2.set(0, 2.2, 0), life: [1.2, 2.2], size: [1.6, 4.5], color: 0x2a2421, color1: 0x6a625c, alpha: [0.4 * e, 0], sprite: 'smoke', swirl: 3, swirlC: p, drag: 1, exact: true });
      if (Math.random() < 0.5) self.P.emit({ pos: _v.set(p.x, p.y + 0.2, p.z), count: 1, radius: 2.6 * k, vel: _v2.set(0, 0.6, 0), life: [0.5, 0.9], size: [0.6, 1.6], color: 0xb8a288, alpha: [0.3 * e, 0], sprite: 'smoke', swirl: 9, swirlC: p, exact: true });
      if (tick <= 0 && e > 0.3) { tick = 0.28; for (const tg of self.targets(c.team)) { const tp = tg.center || tg.pos, dx = p.x - tp.x, dz = p.z - tp.z, d = Math.hypot(dx, dz); if (d < 5.5 * k && Math.abs(tp.y - p.y) < 6) tg.hit?.((d < 2.6 * k ? 9 : 2) * (c.power || 1), 'fire', new THREE.Vector3(dx, 0, dz).normalize(), d < 1.2 ? 0 : 3, c, { lift: d < 2.6 * k ? 3 : 0, quiet: d >= 2.6 * k }); } g.vegetation.push(p.x, p.z, 5, 1); }
      if (t >= DUR) { for (const m of W) { g.scene.remove(m); m.material.dispose(); } self.freeLight(l); return false; }
      return true;
    } }); this.decal(this.mat.scorch, p, 5 * k, 12);
  },
  // the great power: a serpent of living fire winds up round him, rears over his head, and dives on the enemy
  _fire_dragon(c, A, aim) {
    const self = this, g = this.game, k = this._gk(c), S = this._spot(c, aim, 24, 14), T1 = 0.95, T2 = 1.95, N = LITE ? 26 : 38, path = [], head = new THREE.Vector3(), dir = new THREE.Vector3(0, 1, 0), last = new THREE.Vector3(), o = c.pos.clone(), f = S.f.clone(), side = new THREE.Vector3(f.z, 0, -f.x), a0 = Math.atan2(-f.z, -f.x);
    this._pose(c, 'raise', 1.1, aim); this.audio.play('fireCast', c.pos); this.audio.play('fireWave', c.pos, 1.2); const l = this.light(0xff7a2a, 0, c.pos.clone().add(_up), 26);
    const body = new WaterRibbon(this, { w: 0.27 * k, n: 62 }); body.mesh.material = this.mat.serpent;
    const A1 = new THREE.Vector3(), curve = (t) => {   // where the head is at time t
      if (t < T1) { const e = t / T1, a = a0 + e * 11, r = (1.25 + Math.sin(e * Math.PI) * 0.75) * k; return head.set(o.x + Math.cos(a) * r, o.y + 0.3 + e * e * 3.2 * k, o.z + Math.sin(a) * r); }
      const e = clamp((t - T1) / (T2 - T1), 0, 1), x = e * e * (2.2 - 1.2 * e); A1.copy(o).addScaledVector(f, 1.5).addScaledVector(side, 1.2).setY(o.y + 5.6 * k); const B = _v.copy(S.p).setY(S.p.y + 0.6);
      const ia = 1 - x; head.set(0, 0, 0).addScaledVector(end, ia * ia).addScaledVector(A1, 2 * ia * x).addScaledVector(B, x * x); head.addScaledVector(side, Math.sin(e * 9) * 0.7 * (1 - e)); return head;
    };
    const end = curve(T1 - 1e-4).clone(); let t = 0, boom = false, snd = 0, serial = 0; last.copy(curve(0));
    this.add({ update(dt) {
      const prev = t; t += dt; snd -= dt; if (snd <= 0 && !boom) { snd = 0.5; self.audio.play('fireWave', head, 0.7); }
      if (!boom) {
        if (S.target && S.target.alive !== false && t < T2 - 0.1) { const q = S.target.center || S.target.pos; S.p.x = q.x; S.p.z = q.z; }
        const sub = Math.max(1, Math.ceil(dt / 0.012)); for (let i = 1; i <= sub; i++) { curve(prev + dt * i / sub); if (head.distanceTo(last) > 0.16) { dir.copy(head).sub(last).normalize(); last.copy(head); path.unshift({ p: head.clone(), d: dir.clone(), v: dir, age: 0.6, land: -1, ser: -(serial++) }); } } while (path.length > 62) path.pop();
        if (t > T1 && prev <= T1) { self._pose(c, 'push', 0.7, aim); self.audio.play('bisonRoar', head, 0.5); self.audio.play('airVortex', head, 0.8); }
        if (t >= T2) { boom = true; self._dragonLands(c, A, S.p.clone(), k); }
      } else for (let i = 0; i < Math.ceil(dt * 150); i++) path.shift();   // the body pours on into the blow
      body.t = t; body.pts = path; body._build();
      const L = path.length; if (l) { l.position.copy(L ? path[0].p : S.p); l.intensity = 16 * Math.min(1, t * 3) * rand(0.85, 1.1) * (boom ? L / 62 : 1); }
      // the body: tongues of fire laid along the path, thick behind the head, thin at the tail, always licking backwards
      if (L > 2) {
        for (let i = 0; i < N; i++) { const u = Math.pow(Math.random(), 1.1), q = path[(u * (L - 1)) | 0], w = (0.27 * (1 - u * 0.85) + 0.05) * k; self.P.emit({ pos: q.p, count: 1, spread: w * 0.75, vel: _v2.copy(q.d).multiplyScalar(-2.2).setY(-q.d.y * 2.2 + 1.2), velSpread: 0.7, life: [0.14, 0.28], size: [w * 2.9, w * 1.2], color: 0xffa040, color1: 0xb02404, intensity: 1.5, intensity1: 0.7, alpha: [0.5, 0], sprite: 'flame', add: true, drag: 1.5, exact: true }); }
        if (Math.random() < 0.8) { const q = path[(Math.random() * L) | 0]; self.P.emit({ pos: q.p, count: 1, spread: 0.3, vel: _v2.set(0, 0.8, 0), velSpread: 1.6, life: [0.5, 1.2], size: [0.07, 0.03], color: 0xffb060, intensity: 4, alpha: [1, 0], sprite: 'spark', add: true, gravity: 1, exact: true }); self.P.emit({ pos: q.p, count: 1, spread: 0.2, vel: _v2.set(0, 1.4, 0), life: [0.7, 1.3], size: [0.5, 1.9], color: 0x2c2622, color1: 0x6a625c, alpha: [0.26, 0], sprite: 'smoke', drag: 1, exact: true }); }
        // the head: a white-hot skull, two horns of flame swept back, two burning eyes, an open jaw
        if (!boom) { const h = path[0], s = _v.crossVectors(h.d, _up); if (s.lengthSq() < 0.01) s.copy(side); s.normalize(); const hs = s.clone(), u = new THREE.Vector3().crossVectors(hs, h.d).normalize();
          self.P.emit({ pos: h.p, count: 3, spread: 0.14 * k, vel: _v2.copy(h.d).multiplyScalar(3), life: [0.1, 0.18], size: [1.0 * k, 0.7 * k], color: 0xffc070, color1: 0xff6a1a, intensity: 1.9, alpha: [1, 0], sprite: 'flame', add: true, exact: true });
          for (const z of [1, -1]) { const q = h.p.clone().addScaledVector(hs, z * 0.26 * k).addScaledVector(u, 0.3 * k);
            self.P.emit({ pos: q, count: 2, spread: 0.04, vel: _v2.copy(h.d).multiplyScalar(-7).addScaledVector(u, 4).addScaledVector(hs, z * 2.2), life: [0.14, 0.22], size: [0.75 * k, 0.25 * k], color: 0xffd080, color1: 0xe04a10, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, exact: true });
            self.P.emit({ pos: q.addScaledVector(h.d, 0.32 * k).addScaledVector(u, -0.12 * k), count: 1, life: [0.05, 0.08], size: [0.2 * k, 0.16 * k], color: 0xffffff, intensity: 6, alpha: [1, 0.6], sprite: 'glow', add: true, exact: true, sizeJitter: 0 }); }
          for (const z of [0.5, -0.7]) self.P.emit({ pos: h.p.clone().addScaledVector(h.d, 0.5 * k).addScaledVector(u, z * 0.3 * k), count: 1, spread: 0.06, vel: _v2.copy(h.d).multiplyScalar(5).addScaledVector(u, z * 3), life: [0.1, 0.16], size: [0.85 * k, 0.3 * k], color: 0xffd488, color1: 0xff5a10, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, exact: true }); }
      }
      if (boom && path.length < 3) { body.remove(); self.freeLight(l); return false; }
      return true;
    } });
  },
  _dragonLands(c, A, p, k) {
    this.explosion(_v.copy(p).setY(p.y + 0.5).clone(), 1.9 * k); this.decal(this.mat.scorch, p, 8 * k, 16); this.shake(0.9, p); this.audio.play('thunder', p, 0.4);
    this.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 4.8 * k, A.dmg * (c.power || 1), 'fire', c, 10, { falloff: true, lift: 7 });
    const self = this; let t = 0; this.add({ update(dt) { t += dt; const r = 0.6 + t * 11; for (let i = 0; i < (LITE ? 9 : 14); i++) { const a = Math.random() * 6.283; self.P.emit({ pos: _v.set(p.x + Math.cos(a) * r, p.y + 0.15, p.z + Math.sin(a) * r), count: 1, spread: 0.2, vel: _v2.set(Math.cos(a) * 5, 3.2, Math.sin(a) * 5), life: [0.25, 0.5], size: [1.3 * k, 0.4], color: 0xffc870, color1: 0xb82a08, intensity: 2.4, alpha: [1 - t * 1.8, 0], sprite: 'flame', add: true, drag: 2, exact: true }); } return t < 0.45; } });
    for (let i = 0; i < 4; i++) { const a = i * 1.57 + 0.5, q = new THREE.Vector3(p.x + Math.cos(a) * 2.4 * k, 0, p.z + Math.sin(a) * 2.4 * k); q.y = this._floor(c, q.x, q.z); this.later(0.12 + i * 0.05, () => this._fireColumn(c, q, { k: 0.7 * k, h: 2.6, dmg: 4, dur: 0.6 })); }
  },
  // ================= WATER =================
  // combo, third: the water under the ground bursts up in spouts, one after another, the last under the enemy
  waterSpouts(c, aim) {
    const S = this._spot(c, aim, 13, 9), k = this._gk(c), n = LITE ? 3 : 4, hit = new Set(), D = Math.max(4, S.d); this._pose(c, 'lift', 0.6, aim); this.gatherWater(c, 0.25);
    for (let i = 0; i < n; i++) { const p = c.pos.clone().addScaledVector(S.f, lerp(2.6, D, i / (n - 1))).addScaledVector(_v.set(S.f.z, 0, -S.f.x), i === n - 1 ? 0 : i % 2 ? 1 : -1); p.y = this._floor(c, p.x, p.z); this.later(0.16 + i * 0.13, () => {
      const s = (0.75 + i * 0.16) * k; this.audio.play('waterStream', p, 0.8); this.audio.play('splash', p, 1); this.shake(0.18, p); this.decal(this.mat.crack, p, 2 * s, 5);
      this.P.emit({ pos: p, count: 22, radius: 0.35, radial: 3.4, vel: _v.set(0, 6, 0), velSpread: 1.6, life: [0.6, 1.1], size: [0.13, 0.05], color: 0xdff2ff, alpha: [0.95, 0.2], sprite: 'drop', gravity: 11 });
      this.jet({ owner: c, dur: 0.5, rate: 46, speed: 10.5 * Math.sqrt(s), w0: 0.3 * s, w1: 0.5 * s, h0: 0.3 * s, h1: 0.46 * s, grow: 0.5, gravity: 13, spread: 0.5, foam: 0.55, froth: LITE ? 4 : 6, life: 1.25, maxPts: 40, splashK: 0.7, splashEvery: 7, mist: 4, src: () => ({ pos: _v2.set(p.x + rand(-0.05, 0.05), p.y + 0.05, p.z + rand(-0.05, 0.05)), dir: _v.set(rand(-0.06, 0.06) + S.f.x * 0.07, 1, rand(-0.06, 0.06) + S.f.z * 0.07).normalize() }) });
      this.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 1.6 * s, (10 + i * 3) * (c.power || 1), 'water', c, 4, { exclude: hit, lift: 8 });
    }); }
  },
  // combo, fourth: the falls pour from both hands - and where they land the water freezes into a mountain of ice
  // the ice button: only ice - a fan of ice spears thrown from the hands, then a crown of ice bursting out of the ground
  // where they land (no water at all)
  waterFreeze(c, aim) {
    const S = this._spot(c, aim, 12, 7.5), k = this._gk(c), from = this._from(c), d = this._dirTo(from, aim), side = new THREE.Vector3(d.z, 0, -d.x).normalize();
    this._pose(c, 'push', 0.5, aim); this.audio.play('ice', from, 1);
    const n = LITE ? 5 : 7;
    for (let i = 0; i < n; i++) this.later(i * 0.05, () => {
      const m = new THREE.Mesh(this.shardGeo, this.mat.ice); m.scale.set(0.32 * k, 0.5 * k, 0.32 * k);
      const dir = d.clone().addScaledVector(side, (i - (n - 1) / 2) * 0.09).normalize();
      m.quaternion.setFromUnitVectors(_up, dir); m.geometry === this.shardGeo && m.position.copy(this._from(c));
      this.projectile(c, { el: 'water', from: this._from(c), dir, speed: 34, dmg: 14 * (c.power || 1), radius: 0.35, mesh: m, life: 1.1, tags: { ice: true },
        onHit: (where) => { this.P.emit({ pos: where.clone ? where.clone() : this._from(c), count: 6, velSpread: 3, life: [0.3, 0.6], size: [0.08, 0.03], color: 0xeaf8ff, intensity: 1.4, alpha: [1, 0], sprite: 'crystal', gravity: 6 }); this.audio.play('shatter', where, 0.35); } });
    });
    this.later(0.45, () => this._iceMountain(c, S.p, k));
  },
  // ---- the water powers of the Power button and the two water buttons ----
  // a torrent: a thick river of water poured from both hands for a second, that drives the enemy back
  waterTorrent(c, aim) {
    const k = this._gk(c) * (c.fxK || 1), last = new Map(); this._pose(c, 'push', 1.1, aim); this.gatherWater(c, 0.35);
    this.later(0.22, () => {
      this.audio.play('waterStream', this._from(c), 1); this.audio.play('splash', this._from(c), 0.8);
      this.jet({ owner: c, dur: 1.05, rate: LITE ? 70 : 110, speed: 30, w0: 0.2 * k, w1: 0.75 * k, h0: 0.18 * k, h1: 0.6 * k, grow: 0.5, gravity: 2.5, spread: 0.3, life: 1.0, splashK: 0.8, splashEvery: 5, mist: 5, froth: 2,
        src: () => { const a = c.aim ? c.aim() : aim, from = this._from(c); return { pos: from, dir: this._dirTo(from, a) }; },
        onTarget: (t, pp) => { const now = performance.now(); if (now - (last.get(t) || 0) < 230) return; last.set(t, now); t.hit?.(9 * (c.power || 1), 'water', pp.v.clone().setY(0).normalize(), 5.5, c); this.splash(pp.p.clone(), 1.1); } });
    });
  },
  // a whirlpool: the water rises from the ground and spins round the hero in a wide ring, throwing everyone near outward
  waterWhirl(c, aim) {
    const self = this, k = this._gk(c) * (c.fxK || 1), R = 3.4 * k; this._pose(c, 'lift', 1.0, aim); this.gatherWater(c, 0.5);
    this.audio.play('tide', c.pos, 0.9); this.audio.play('waterStream', c.pos, 0.9);
    let t = 0, hits = 0; this.add({ update(dt) {
      t += dt; const p = c.pos, spin = t * 9;
      for (let i = 0; i < (LITE ? 6 : 10); i++) { const a = spin + i / (LITE ? 6 : 10) * Math.PI * 2, r = R * (0.75 + 0.25 * Math.sin(t * 5 + i)), y = p.y + 0.2 + (i % 3) * 0.45 + Math.sin(t * 4 + i) * 0.2;
        self.P.emit({ pos: _v.set(p.x + Math.cos(a) * r, y, p.z + Math.sin(a) * r), count: 1, spread: 0.12, vel: _v2.set(-Math.sin(a) * 7, 1.2, Math.cos(a) * 7), life: [0.35, 0.6], size: [0.32 * k, 0.1], color: 0xcfeeff, color1: 0x4aa0e0, alpha: [0.9, 0], sprite: 'drop', gravity: 3 }); }
      if (Math.random() < dt * 8) self.P.emit({ pos: _v.set(p.x, p.y + 0.1, p.z), count: 6, radius: R * 0.9, radial: 2, vel: _v2.set(0, 2.5, 0), life: [0.4, 0.8], size: [0.12, 0.04], color: 0xeaf6ff, alpha: [0.9, 0], sprite: 'drop', gravity: 9 });
      for (const when of [0.3, 0.75, 1.2]) if (hits < 3 && t >= when && hits === [0.3, 0.75, 1.2].indexOf(when)) { hits++; self.hitSphere(_v.copy(p).setY(p.y + 1).clone(), R + 0.8, 11 * (c.power || 1), 'water', c, 7, { lift: 4 }); self.shake?.(0.12, p); }
      return t < 1.45; } });
  },
  // the ice button: discs of clear ice, spinning flat as they fly, one after another - they slice in, slow the enemy,
  // and where the last one strikes a crown of ice bursts up (works on the ground and in the air)
  iceDiscs(c, aim) {
    const k = this._gk(c) * (c.fxK || 1), n = 3, target = aim.target, S = this._spot(c, aim, 14, 8); this._pose(c, 'push', 0.6, aim); this.audio.play('ice', this._from(c), 1);
    const geo = this._discGeo ||= (() => { const g = new THREE.CylinderGeometry(0.46, 0.46, 0.05, 28, 1); const e = new THREE.CylinderGeometry(0.47, 0.47, 0.018, 28, 1, true); return [g, e]; })();
    for (let i = 0; i < n; i++) this.later(0.08 + i * 0.14, () => {
      const from = this._from(c), side = (i - 1) * 0.08, base = this._dirTo(from, aim), dir = base.clone().add(_v.set(base.z * side, 0.02, -base.x * side)).normalize();
      const m = new THREE.Group(), body = new THREE.Mesh(geo[0], this.mat.ice), rim = new THREE.Mesh(geo[1], this.mat.ice); rim.scale.set(1, 1, 1); m.add(body, rim); m.scale.setScalar(k * (i === n - 1 ? 1.2 : 1));
      this.audio.play('ice', from, 0.6);
      this.projectile(c, { el: 'water', from, dir, speed: 36, dmg: 0, radius: 0.5 * k, mesh: m, life: 1.3, target, homing: 5, tags: { ice: true },
        animate: (mm, dt) => { mm.rotation.y += dt * 30; mm.rotation.z = 0.12; },
        trail: (pos) => { if (Math.random() < 0.7) this.P.emit({ pos, count: 1, spread: 0.15, life: [0.25, 0.5], size: [0.12, 0.03], color: 0xe6f8ff, alpha: [1, 0], sprite: 'crystal', exact: true }); },
        onHit: (where, tt) => { this.P.emit({ pos: where, count: 24, spread: 0.25, velSpread: 5, life: [0.4, 0.9], size: [0.15, 0.04], color: 0xe6f8ff, intensity: 1.5, alpha: [1, 0], sprite: 'crystal', gravity: 9, bounce: true }); this.audio.play('shatter', where, 0.5);
          if (tt) tt.hit?.(22 * (c.power || 1), 'water', dir.clone().setY(0).normalize(), 4, c, { slow: 3 }); } });
    });
    this.later(0.62, () => this._iceMountain(c, target?.alive !== false && target ? (target.pos.clone ? target.pos.clone() : S.p) : S.p, k));
  },
  _iceMountain(c, p, k = 1) {
    const self = this, g = this.game, L = [], n = LITE ? 11 : 15; this.audio.play('ice', p, 1.3); this.audio.play('crack', p); this.shake(0.5, p);
    for (let i = 0; i < n; i++) {
      const r = i ? 0.45 + Math.sqrt(i / n) * 2.1 : 0, a = i * 2.4, q = new THREE.Vector3(p.x + Math.cos(a) * r * k, 0, p.z + Math.sin(a) * r * k); q.y = this._floor(c, q.x, q.z);
      const m = new THREE.Mesh(this.shardGeo, this.mat.ice), h = (i ? lerp(2.3, 0.9, r / 2.6) * rand(0.8, 1.15) : 2.9) * k; m.castShadow = true; m.position.copy(q).setY(q.y - 0.15);
      m.quaternion.setFromAxisAngle(_v.set(Math.sin(a), 0, -Math.cos(a)).normalize(), r * 0.24).multiply(new THREE.Quaternion().setFromAxisAngle(_up, rand(0, 6.28))); m.scale.setScalar(0.01); g.scene.add(m); L.push({ m, h, w: rand(1.3, 1.9) * k * (i ? 1 : 1.35), d: r * 0.07 });
    }
    this.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 3.4 * k, 26 * (c.power || 1), 'water', c, 2, { falloff: true, stun: 1.6, slow: 3 });
    this.P.emit({ pos: _v.copy(p).setY(p.y + 0.4), count: 26, radius: 1.4, radial: 3, vel: _v2.set(0, 1.4, 0), life: [0.8, 1.6], size: [0.8, 2.8], color: 0xe8f6ff, alpha: [0.45, 0], sprite: 'smoke', drag: 2 });
    let t = 0, broke = false; this.add({ update(dt) {
      t += dt; for (const q of L) { const e = clamp((t - q.d) / 0.16, 0, 1), b = e < 1 ? outBack(e) : 1; q.m.scale.set(q.w * (0.4 + 0.6 * e), Math.max(0.01, q.h * b), q.w * (0.4 + 0.6 * e)); }
      if (t < 1.9 && Math.random() < 0.35) self.P.emit({ pos: _v.set(p.x, p.y + rand(0.3, 3), p.z), count: 1, radius: rand(0.3, 1.8), life: [0.5, 1], size: [0.09, 0.02], color: 0xf2fbff, intensity: 1.6, alpha: [1, 0], sprite: 'crystal', vel: _v2.set(0, -0.4, 0), exact: true });
      if (t > 1.9 && !broke) { broke = true; self.audio.play('shatter', p, 1); self.shake(0.35, p); for (const q of L) { g.scene.remove(q.m); self.P.emit({ pos: _v.copy(q.m.position).setY(q.m.position.y + q.h * 0.8), count: LITE ? 5 : 8, spread: 0.4, velSpread: 3.4, vel: _v2.set(0, 2.5, 0), life: [0.6, 1.2], size: [0.26, 0.1], color: 0xdff3ff, alpha: [1, 0.2], sprite: 'crystal', gravity: 11, bounce: true, rotV: 8 }); } self.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 3.6 * k, 12 * (c.power || 1), 'water', c, 8, { falloff: true, lift: 4 }); }
      return !broke;
    } });
  },
  // the great power: arms of water grow out of the ground round him, sway over his head, and lash out at everyone near
  _water_arms(c, A, aim) {
    const self = this, g = this.game, k = this._gk(c), n = LITE ? 6 : 8, M = LITE ? 18 : 24, DUR = 3.4, arms = [], f = this._flatAim(c, aim).setY(0).normalize(), side = new THREE.Vector3(f.z, 0, -f.x);
    this._pose(c, 'raise', 0.9, aim); this.gatherWater(c, 0.45); this.audio.play('tide', c.pos, 1); this.audio.play('waterStream', c.pos);
    for (let i = 0; i < n; i++) { const r = new WaterRibbon(this, { w: 0.2 * k, n: M }); for (let j = 0; j < M; j++) r.pts.push({ p: new THREE.Vector3(), v: new THREE.Vector3(0, 1, 0), age: 0.6, land: -1, ser: j }); arms.push({ r, a: i / n * 6.283 + 0.35, hitT: -1, tg: null, at: new THREE.Vector3(), ph: rand(0, 6) }); }
    let t = 0, next = 0.65, who = 0; const base = new THREE.Vector3(), tip = new THREE.Vector3(), mid = new THREE.Vector3(), strike = 0.42;
    const reach = () => { const L = []; for (const q of self.targets(c.team)) { const d = (q.center || q.pos).distanceTo(c.pos); if (d < 10 * k) L.push([d, q]); } return L.sort((a, b) => a[0] - b[0]).map((x) => x[1]); };
    this.add({ update(dt) {
      t += dt; const grow = ss(0, 0.55, t), end = ss(DUR - 0.35, DUR, t); if (c.isPlayer) c.stanceT = Math.max(c.stanceT || 0, 0.6);
      const gy = c.flying || c.mount ? c.pos.y - 0.4 : self._floor(c, c.pos.x, c.pos.z);
      if (t >= next && t < DUR - strike) {   // the next arm lashes out: at someone near, or straight ahead
        next += 0.24; const L = reach(), tg = L.length ? L[who % L.length] : null, want = tg ? (tg.center || tg.pos).clone() : c.pos.clone().addScaledVector(f, rand(4.5, 7)).addScaledVector(side, rand(-3, 3)).setY(gy + 0.3);
        let best = null, bd = 9; const wa = Math.atan2(want.z - c.pos.z, want.x - c.pos.x); for (const q of arms) if (q.hitT < 0) { const d = Math.abs(Math.atan2(Math.sin(q.a - wa), Math.cos(q.a - wa))); if (d < bd) { bd = d; best = q; } }
        if (best) { best.hitT = 0; best.tg = tg; best.at.copy(want); best.done = false; who++; self.audio.play('waterCast', c.pos, 0.5); if (c.char) c.char.pose = { kind: who % 2 ? 'throw' : 'push', k: 0.15, dur: 0.32, aim: want.clone().sub(c.pos).setY(0).normalize() }; }
      }
      arms.forEach((q) => {
        base.set(c.pos.x + Math.cos(q.a) * 0.75, gy, c.pos.z + Math.sin(q.a) * 0.75); const sw = Math.sin(t * 2.6 + q.ph), H = 2.9 * k * grow * (1 - end);
        mid.set(c.pos.x + Math.cos(q.a) * 1.9 * k * grow, gy + H * 1.05, c.pos.z + Math.sin(q.a) * 1.9 * k * grow);
        tip.set(c.pos.x + Math.cos(q.a + sw * 0.35) * 2.5 * k * grow, gy + H * (0.72 + 0.16 * Math.sin(t * 3.4 + q.ph)), c.pos.z + Math.sin(q.a + sw * 0.35) * 2.5 * k * grow);
        let lash = 0; if (q.hitT >= 0) { q.hitT += dt; const e = q.hitT / strike; if (q.tg && e < 0.45) q.at.copy(q.tg.center || q.tg.pos);
          lash = e < 0.45 ? Math.pow(e / 0.45, 2.2) : 1 - ss(0.5, 1.5, e); tip.lerp(q.at, lash); mid.lerp(_v.copy(q.at).lerp(base, 0.5).setY(Math.max(q.at.y, gy) + 1.7), lash * 0.9);
          if (e >= 0.45 && !q.done) { q.done = true; self.splash(q.at.clone(), 0.75); self.shake(0.14, q.at); self.hitSphere(q.at, 1.5 * k, A.dmg * (c.power || 1), 'water', c, 7, { lift: 2.5 }); }
          if (e >= 1.5) q.hitT = -1; }
        const pts = q.r.pts; for (let j = 0; j < M; j++) { const u = j / (M - 1), iu = 1 - u, P = pts[j], wig = Math.sin(u * 7 - t * 7 + q.ph) * 0.1 * u * (1 - lash * 0.7);
          P.p.set(0, 0, 0).addScaledVector(base, iu * iu).addScaledVector(mid, 2 * iu * u).addScaledVector(tip, u * u); P.p.x += -Math.sin(q.a) * wig; P.p.z += Math.cos(q.a) * wig; P.p.y += wig * 0.5; P.ser = j - t * 16; }
        q.r.t = t; q.r._build();
        if (Math.random() < 0.4) { const z = pts[(Math.random() * M) | 0].p; self.P.emit({ pos: z, count: 1, spread: 0.1, vel: _v2.set(0, 0.4, 0), velSpread: 0.6, life: [0.4, 0.7], size: [0.07, 0.03], color: 0xe6f6ff, alpha: [0.9, 0], sprite: 'drop', gravity: 9, exact: true }); }
      });
      if (Math.random() < 0.5) self.P.emit({ pos: _v.set(c.pos.x, gy + 0.1, c.pos.z), count: 2, radius: 0.8, radial: 1.6, vel: _v2.set(0, 0.8, 0), life: [0.4, 0.8], size: [0.4, 1.1], color: 0xeaf6ff, alpha: [0.35, 0], sprite: 'smoke', drag: 2, exact: true });
      if (t >= DUR) { arms.forEach((q) => q.r.remove()); self.splash(c.pos.clone().setY(gy + 0.2), 1.2); return false; }
      return true;
    } });
  },
  // ================= AIR =================
  // what the wind carries: dust and torn leaves wound round the column; it is these that make the wind visible
  _windBody(p, H, r0, r1, spin, n, a, k = 1) {
    for (let i = 0; i < n; i++) { const y = Math.random(), r = (r0 + (r1 - r0) * Math.pow(y, 1.8)) * rand(0.85, 1.15), q = spin + Math.random() * 6.283, w = lerp(13, 8, y), dust = Math.random() < 0.62; _v.set(p.x + Math.cos(q) * r, p.y + 0.1 + y * H, p.z + Math.sin(q) * r); _v2.set(-Math.sin(q) * w, 2.2, Math.cos(q) * w);
      this.P.emit(dust ? { pos: _v, count: 1, spread: 0.1, vel: _v2, life: [0.3, 0.6], size: [(0.5 + y) * k, (1.1 + y * 1.9) * k], color: y < 0.35 ? 0x8a785e : 0x98968f, color1: 0xb4b2ac, alpha: [0.34 * a, 0], sprite: 'smoke', swirl: 12 / Math.max(0.6, r), swirlC: p, drag: 0.4, exact: true } : { pos: _v, count: 1, vel: _v2, life: [0.22, 0.4], size: [0.05, 0.75 * k], color: 0xf2f6fa, alpha: [0.4 * a, 0], sprite: 'streak', swirl: 12 / Math.max(0.6, r), swirlC: p, drag: 0.3, exact: true }); }
  },
  // combo, third: three small twisters let go side by side, weaving over the ground and throwing everyone up
  airTwisters(c, aim) {
    const self = this, g = this.game, k = this._gk(c), f = this._flatAim(c, aim).setY(0).normalize(), S = this._spot(c, aim, 14, 10), L = [], DUR = 1.5; this._pose(c, 'spread', 0.6, aim); this.audio.play('airVortex', c.pos, 0.9); if (S.target) f.copy(S.f);
    for (let i = -1; i <= 1; i++) { const d = f.clone().applyAxisAngle(_up, i * 0.3), m = new THREE.Mesh(this.twistGeo, this._windMat(7, 0.45)); m.renderOrder = 4; g.scene.add(m); L.push({ d, m, i, hit: new Set(), s: new THREE.Vector3(f.z, 0, -f.x), p: new THREE.Vector3() }); }
    let t = -0.16; this.add({ update(dt) {
      t += dt; if (t < 0) return true; const e = ss(0, 0.2, t) * (1 - ss(DUR - 0.35, DUR, t));
      for (const q of L) { const r = 1.5 + t * 8.5; q.p.copy(c0).addScaledVector(q.d, r).addScaledVector(q.s, Math.sin(t * 6 + q.i * 2) * 0.55); q.p.y = self._floor(c, q.p.x, q.p.z); q.m.position.copy(q.p); q.m.rotation.y -= dt * 12; q.m.scale.setScalar(k * (0.45 + 0.6 * e)); q.m.material.uniforms.uOpacity.value = 0.95 * e;
        self._windBody(q.p, 3.6 * k, 0.25, 0.95 * k, t * 9, LITE ? 3 : 4, e, 0.6); if (Math.random() < 0.3) self.P.emit({ pos: _v.copy(q.p).setY(q.p.y + 0.3), count: 1, radius: 0.6, vel: _v2.set(0, 3, 0), life: [0.6, 1.1], size: [0.14, 0.1], color: 0x6a7a38, alpha: [1, 0], sprite: 'leaf', swirl: 11, swirlC: q.p, rotV: 8, exact: true });
        if (e > 0.2) self.hitSphere(_v.copy(q.p).setY(q.p.y + 1).clone(), 1.2 * k, 17 * (c.power || 1), 'air', c, 4, { exclude: q.hit, lift: 9 }); if (Math.random() < 0.15) g.vegetation.push(q.p.x, q.p.z, 2.5, 1); }
      if (t >= DUR) { for (const q of L) { g.scene.remove(q.m); q.m.material.dispose(); } return false; }
      return true;
    } }); const c0 = c.pos.clone();
  },
  // combo, fourth: the sky comes down - a column of air falls on the enemy and bursts outwards along the ground
  airFall(c, aim) {
    const self = this, g = this.game, k = this._gk(c), S = this._spot(c, aim, 15, 8), p = S.p, H = 13, T = 0.42, rings = []; this._pose(c, 'raise', 0.5, aim); this.audio.play('airGather', c.pos); this.later(0.28, () => this._pose(c, 'slam', 0.45, aim));
    for (let i = 0; i < 3; i++) { const m = new THREE.Mesh(this.windRing0, this._swirlMat(new THREE.Color(0.96, 0.98, 1), 0)); m.rotation.x = Math.PI / 2; m.renderOrder = 4; m.position.copy(p); g.scene.add(m); rings.push(m); }
    let t = -0.2, hit = false; this.add({ update(dt) {
      t += dt; if (t < 0) return true; const e = Math.min(1, t / T), y = H * (1 - e * e);
      if (!hit) {
        for (let i = 0; i < (LITE ? 9 : 14); i++) { const a = Math.random() * 6.283, r = Math.sqrt(Math.random()) * 1.7 * k; self.P.emit({ pos: _v.set(p.x + Math.cos(a) * r, p.y + y + rand(0, 4), p.z + Math.sin(a) * r), count: 1, vel: _v2.set(0, -30, 0), life: [0.12, 0.24], size: [0.07, 1.7], color: 0xf4f8fc, alpha: [0.6, 0], sprite: 'streak', exact: true }); if (i % 3 === 0) self.P.emit({ pos: _v, count: 1, vel: _v2.set(0, -16, 0), life: [0.25, 0.45], size: [0.9, 2.4], color: 0xdfe6ec, alpha: [0.3, 0], sprite: 'smoke', drag: 1, exact: true }); }
        rings.forEach((m, i) => { m.position.y = p.y + y + i * 1.6; m.scale.setScalar((1.5 + i * 0.35) * k); m.material.uniforms.uOpacity.value = 0.5 * e; });
        if (e >= 1) { hit = true; t = T; self.audio.play('airWave', p, 1.1); self.audio.play('airBlast', p); self.shake(0.75, p); self.decal(self.mat.crack, p, 4.5 * k, 7); g.vegetation.push(p.x, p.z, 9, 1);
          self.hitSphere(_v.copy(p).setY(p.y + 1).clone(), 4.4 * k, 34 * (c.power || 1), 'air', c, 13, { falloff: true, lift: 6 });
          self.P.emit({ pos: _v.copy(p).setY(p.y + 0.25), count: 40, radius: 0.8, radial: 13, spread: 0.1, vel: _v2.set(0, 0.5, 0), life: [0.7, 1.5], size: [0.9, 3.8], color: 0xb4a68e, color1: 0xd8d0c2, alpha: [0.5, 0], sprite: 'smoke', drag: 2.6 });
          self.P.emit({ pos: _v.copy(p).setY(p.y + 0.5), count: 46, radius: 0.7, radial: 22, spread: 0.2, life: [0.3, 0.55], size: [0.07, 1.4], color: 0xffffff, alpha: [0.65, 0], sprite: 'streak', drag: 2.5 }); self.P.emit({ pos: p, count: 18, radius: 0.8, radial: 7, vel: _v2.set(0, 5, 0), life: [0.8, 1.6], size: [0.14, 0.1], color: 0x6a7a38, alpha: [1, 0], sprite: 'leaf', rotV: 8, drag: 1.2, gravity: 4 }); }
        return true;
      }
      const o = clamp((t - T) / 0.5, 0, 1); rings.forEach((m, i) => { const r = (1 + (1 - Math.pow(1 - o, 2)) * (6.5 - i * 1.4)) * k; m.position.y = p.y + 0.35 + i * 0.35; m.scale.set(r, r, r * (1 - o) + 0.6); m.material.uniforms.uOpacity.value = 0.6 * (1 - o); });
      if (o >= 1) { for (const m of rings) { g.scene.remove(m); m.material.dispose(); } return false; }
      return true;
    } });
  },
  // the great power: a tornado as tall as a tower, dark with the dust it tears up, walks over the enemies and lifts them
  _great_tornado(c, A, aim) {
    const self = this, g = this.game, k = this._gk(c), S = this._spot(c, aim, 16, 9), f = S.f.clone(), p = c.pos.clone().addScaledVector(f, Math.min(S.d, 5)), DUR = 4.2, H = 11 * k, rocks = []; this._pose(c, 'raise', 1.1, aim); this.audio.play('airGather', c.pos); p.y = this._floor(c, p.x, p.z);
    const mk = (geo, dust, sp) => { const m = new THREE.Mesh(geo, this._windMat(sp, dust)); m.renderOrder = 4; g.scene.add(m); return m; }, F = [mk(this.funnelGeos[0], 0.9, 4), mk(this.funnelGeos[1], 1, 7)];
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(this.rockGeos[i % 4], this.rockMat); m.scale.setScalar(rand(0.1, 0.26)); m.castShadow = true; m.visible = false; g.scene.add(m); rocks.push({ m, y: rand(0.1, 0.75), a: rand(0, 6.28), w: rand(4.5, 7), r: rand(0.9, 1.4) }); }
    let t = -0.3, tick = 0, snd = 0, spin = 0; this.add({ update(dt) {
      t += dt; if (t < 0) return true; tick -= dt; snd -= dt; spin += dt * 7; const e = ss(0, 0.7, t) * (1 - ss(DUR - 0.7, DUR, t)); if (snd <= 0 && t < DUR - 0.8) { snd = 0.85; self.audio.play('airVortex', p, 1.1); self.audio.play('airWave', p, 0.5); }
      if (t > 0.5) { let v = f; if (S.target && S.target.alive !== false) { const q = S.target.center || S.target.pos; v = _v2.set(q.x - p.x, 0, q.z - p.z); if (v.length() < 1) v.multiplyScalar(0.2); else v.normalize(); } p.addScaledVector(v, dt * 2.8); } p.x += Math.sin(t * 2.2) * dt * 0.8; p.z += Math.cos(t * 1.8) * dt * 0.8; p.y = self._floor(c, p.x, p.z);
      F.forEach((m, i) => { m.position.copy(p); m.rotation.y = -spin * (i ? 1.5 : 1); m.scale.set(k * (0.35 + 0.65 * e), k * (0.2 + 0.8 * e), k * (0.35 + 0.65 * e)); m.material.uniforms.uOpacity.value = e; });
      self._windBody(p, H * (0.2 + 0.8 * e), 0.7, 3.2 * k, spin, LITE ? 12 : 18, e, 1.15);
      // the skirt of dust and earth where it touches the ground
      self.P.emit({ pos: _v.copy(p).setY(p.y + 0.2), count: 2, radius: 1.3 * k, spread: 0.3, radial: 2, vel: _v2.set(0, 1.4, 0), life: [0.6, 1.2], size: [1, 3], color: 0x8c7c64, color1: 0xb0a48e, alpha: [0.45 * e, 0], sprite: 'smoke', swirl: 9, swirlC: p, drag: 1.2, exact: true });
      if (Math.random() < 0.6) self.P.emit({ pos: _v.copy(p).setY(p.y + 0.3), count: 1, radius: 1.5, vel: _v2.set(0, 5, 0), life: [0.9, 1.7], size: [0.16, 0.11], color: Math.random() < 0.5 ? 0x6a7a38 : 0x7a5a34, alpha: [1, 0], sprite: 'leaf', swirl: 9, swirlC: p, rotV: 9, drag: 0.4, exact: true });
      for (const q of rocks) { q.a += dt * q.w; q.y += dt * 0.09; if (q.y > 0.85) q.y = 0.05; const r = (0.7 + 2.6 * Math.pow(q.y, 1.6)) * q.r * k; q.m.visible = e > 0.15; q.m.position.set(p.x + Math.cos(q.a) * r, p.y + 0.3 + q.y * H * 0.8 * e, p.z + Math.sin(q.a) * r); q.m.rotation.x += dt * 6; q.m.rotation.y += dt * 5; }
      if (tick <= 0 && e > 0.3) { tick = 0.25; g.vegetation.push(p.x, p.z, 8, 1); self.shake(0.22, p);
        for (const tg of self.targets(c.team)) { const tp = tg.center || tg.pos, dx = p.x - tp.x, dz = p.z - tp.z, d = Math.hypot(dx, dz); if (d > 8.5 * k) continue; const inn = d < 3 * k; _v.set(dx, 0, dz).normalize(); tg.hit?.(inn ? A.dmg * (c.power || 1) : 0, 'air', new THREE.Vector3(_v.x * 0.7 - _v.z * 0.7, 0, _v.z * 0.7 + _v.x * 0.7), inn ? 2 : 4, c, { lift: inn ? 6 : 0, quiet: !inn }); } g.enemyProjectilesNear?.(_v.copy(p).setY(p.y + 1.5).clone(), 3.5, true); }
      if (t >= DUR) { for (const m of F) { g.scene.remove(m); m.material.dispose(); } for (const q of rocks) { if (q.m.visible) self._burstGround(q.m.position.clone(), 0.15); g.scene.remove(q.m); } return false; }
      return true;
    } });
  },
};
