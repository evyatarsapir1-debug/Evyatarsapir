// The city park (block 6,7) as the test area for the realism pass: dense grass that moves in the wind, flower beds,
// bushes and rocks, and puddles on the surrounding streets when it rains (they fill up with the rain and dry after).
// Built only while you are near, as a few instanced meshes (cheap to draw).
import * as THREE from 'three';
import { cellData } from './worldGen.js';
import { heightAt } from './terrain.js';

const PARK = { ix: 6, iz: 7 };
const RANGE = 330;

function rng(seed) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
// wind on an instanced mesh: the blade / leaf bends with its own height, phase from where the instance stands
function windy(mat, wind, amount) {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, wind);
    sh.vertexShader = 'uniform float uTime; uniform float uWind;\n' + sh.vertexShader.replace('#include <begin_vertex>', `#include <begin_vertex>
      { vec3 ip = vec3(0.0);
        #ifdef USE_INSTANCING
          ip = instanceMatrix[3].xyz;
        #endif
        float ph = ip.x * 0.55 + ip.z * 0.37;
        float g = sin(uTime * 2.1 + ph) * 0.6 + sin(uTime * 3.7 + ph * 1.9) * 0.3 + sin(uTime * 0.7 + ip.x * 0.05) * 0.5;
        float k = max(0.0, transformed.y) * ${amount.toFixed(3)} * uWind;
        transformed.x += g * k; transformed.z += g * k * 0.6; }`);
  };
  return mat;
}

export class TestPark {
  constructor(game) { this.g = game; this.group = null; this.wet = 0; }

  _build() {
    const g = this.g, cd = cellData(PARK.ix, PARK.iz), ox = PARK.ix * 100, oz = PARK.iz * 100, cx = ox + 50, cz = oz + 50;
    const wind = g.mats.foliage?.userData.wind || { uTime: { value: 0 }, uWind: { value: 1 } };
    this.wind = wind;
    const R = rng(4242), G = new THREE.Group(); G.name = 'testPark';
    const trees = cd.props.filter((p) => p.kind === 'tree'), pond = cd.props.find((p) => p.kind === 'pond'), benches = cd.props.filter((p) => p.kind === 'bench');
    const free = (x, z, pad = 0.6) => {
      if (Math.abs(x - cx) < 2.6 + pad || Math.abs(z - cz) < 2.6 + pad) return false;          // the paths
      if (x < ox + 11 || x > ox + 89 || z < oz + 11 || z > oz + 89) return false;               // sidewalk edge
      if (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r + 1.2) return false;
      for (const t of trees) if (Math.hypot(x - t.x, z - t.z) < 0.55 + pad * 0.5) return false;
      for (const b of benches) if (Math.hypot(x - b.x, z - b.z) < 1.6) return false;
      return true;
    };
    const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), s = new THREE.Vector3(), pv = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), col = new THREE.Color();
    // ---- grass: tufts of thin blades of different heights, leaning out a little, dark at the root and light at the tip
    {
      const geo = new THREE.BufferGeometry(), P = [], C = [], RB = rng(77);
      for (let k = 0; k < 9; k++) {
        const a = RB() * 6.28, r = RB() * 0.07, bx = Math.cos(a) * r, bz = Math.sin(a) * r, h = 0.16 + RB() * 0.22, w = 0.012 + RB() * 0.01;
        const lean = 0.05 + RB() * 0.08, tx = bx + Math.cos(a) * lean, tz = bz + Math.sin(a) * lean, px = -Math.sin(a) * w, pz = Math.cos(a) * w;
        P.push(bx - px, 0, bz - pz, bx + px, 0, bz + pz, tx, h, tz);
        const tip = 0.85 + RB() * 0.3; C.push(0.3, 0.38, 0.25, 0.3, 0.38, 0.25, tip, tip, tip * 0.8);
      }
      geo.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); geo.setAttribute('color', new THREE.Float32BufferAttribute(C, 3)); geo.computeVertexNormals();
      const mat = windy(new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide, roughness: 0.95 }), wind, 0.5);
      const N = 16000, mesh = new THREE.InstancedMesh(geo, mat, N); let n = 0;
      for (let i = 0; i < N * 3 && n < N; i++) {
        const x = ox + R() * 100, z = oz + R() * 100; if (!free(x, z, 0.15)) continue;
        const sc = 0.8 + R() * 0.7; pv.set(x, heightAt(x, z, 2) + 0.005, z); q.setFromAxisAngle(up, R() * 6.28); s.set(sc, sc * (0.7 + R() * 0.7), sc);
        mesh.setMatrixAt(n, m4.compose(pv, q, s)); col.setHSL(0.21 + R() * 0.08, 0.4 + R() * 0.2, 0.36 + R() * 0.16); mesh.setColorAt(n, col); n++;
      }
      mesh.count = n; mesh.receiveShadow = true; mesh.frustumCulled = false; G.add(mesh);
    }
    // ---- flower beds along the paths: stems with coloured heads (several colours per bed)
    {
      const stem = new THREE.CylinderGeometry(0.008, 0.01, 0.32, 4).translate(0, 0.16, 0), head = new THREE.IcosahedronGeometry(0.045, 0).translate(0, 0.34, 0);
      const geo = mergeTwo(stem, head);
      const mat = windy(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), wind, 0.25);
      const N = 1400, mesh = new THREE.InstancedMesh(geo, mat, N); let n = 0;
      const palettes = [[0xe63946, 0xffb703, 0xffffff], [0x9b5de5, 0xf15bb5, 0xfee440], [0xff7b00, 0xffd60a, 0xe63946], [0x4895ef, 0xffffff, 0xf72585]];
      const beds = []; for (const d of [-14, 14]) for (const along of [-30, -18, 18, 30]) { beds.push({ x: cx + along, z: cz + d * 0.36, w: 7, d: 1.6 }); beds.push({ x: cx + d * 0.36, z: cz + along, w: 1.6, d: 7 }); }
      beds.forEach((b, bi) => {
        const pal = palettes[bi % palettes.length];
        for (let i = 0; i < 90 && n < N; i++) {
          const x = b.x + (R() - 0.5) * b.w, z = b.z + (R() - 0.5) * b.d; if (pond && Math.hypot(x - pond.x, z - pond.z) < pond.r + 1) continue;
          pv.set(x, heightAt(x, z, 2) + 0.01, z); const sc = 0.8 + R() * 0.6; q.setFromAxisAngle(up, R() * 6.28); s.set(sc, sc, sc);
          mesh.setMatrixAt(n, m4.compose(pv, q, s)); mesh.setColorAt(n, col.setHex(pal[Math.floor(R() * pal.length)])); n++;
        }
      });
      // a dark soil strip under each bed
      const soil = new THREE.MeshStandardMaterial({ color: 0x3b2a1e, roughness: 1 });
      for (const b of beds) { const m = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.3, 0.04, b.d + 0.3), soil); m.position.set(b.x, heightAt(b.x, b.z, 2) + 0.015, b.z); m.receiveShadow = true; G.add(m); }
      mesh.count = n; mesh.frustumCulled = false; G.add(mesh);
    }
    // ---- bushes (lumpy leaf balls, several greens) along the edges and around the pond
    {
      const geo = new THREE.IcosahedronGeometry(1, 2), p = geo.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const n2 = Math.sin(v.x * 6 + v.y * 3) * 0.5 + Math.sin(v.y * 7 - v.z * 4) * 0.3 + Math.sin(v.z * 9 + v.x * 5) * 0.2; v.multiplyScalar(1 + n2 * 0.18); p.setXYZ(i, v.x, v.y, v.z); }
      geo.computeVertexNormals();
      const mat = windy(new THREE.MeshStandardMaterial({ roughness: 0.85 }), wind, 0.05);
      const N = 90, mesh = new THREE.InstancedMesh(geo, mat, N); let n = 0;
      for (let i = 0; i < 600 && n < N; i++) {
        const edge = R() < 0.7, t = R();
        let x, z;
        if (edge) { const side = Math.floor(R() * 4); x = side < 2 ? ox + 13 + t * 74 : side === 2 ? ox + 13 : ox + 87; z = side < 2 ? (side ? oz + 87 : oz + 13) : oz + 13 + t * 74; }
        else if (pond) { const a = R() * 6.28; x = pond.x + Math.cos(a) * (pond.r + 2); z = pond.z + Math.sin(a) * (pond.r + 2); }
        else continue;
        if (!free(x, z, 0.8)) continue;
        const sc = 0.55 + R() * 0.6; pv.set(x, heightAt(x, z, 2) + sc * 0.55, z); q.setFromAxisAngle(up, R() * 6.28); s.set(sc * 1.2, sc * 0.85, sc * 1.1);
        mesh.setMatrixAt(n, m4.compose(pv, q, s)); col.setHSL(0.26 + R() * 0.06, 0.4 + R() * 0.2, 0.2 + R() * 0.1); mesh.setColorAt(n, col); n++;
      }
      mesh.count = n; mesh.castShadow = true; mesh.receiveShadow = true; G.add(mesh);
    }
    // ---- rocks: a few weathered boulders in the grass and at the pond
    {
      const geo = new THREE.DodecahedronGeometry(1, 1), p = geo.attributes.position, v = new THREE.Vector3();
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); v.multiplyScalar(1 + Math.sin(v.x * 4 + v.z * 3) * 0.12 + Math.sin(v.y * 5) * 0.08); p.setXYZ(i, v.x, v.y * 0.7, v.z); }
      geo.computeVertexNormals();
      const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ roughness: 0.95 }), 30); let n = 0;
      for (let i = 0; i < 300 && n < 30; i++) {
        let x = ox + 14 + R() * 72, z = oz + 14 + R() * 72;
        if (pond && R() < 0.5) { const a = R() * 6.28; x = pond.x + Math.cos(a) * (pond.r + 0.6); z = pond.z + Math.sin(a) * (pond.r + 0.6); }
        else if (!free(x, z, 0.5)) continue;
        const sc = 0.25 + R() * 0.5; pv.set(x, heightAt(x, z, 2) + sc * 0.2, z); q.setFromEuler(new THREE.Euler(R() * 0.4, R() * 6.28, R() * 0.4)); s.set(sc, sc, sc);
        mesh.setMatrixAt(n, m4.compose(pv, q, s)); col.setHSL(0.08, 0.05 + R() * 0.05, 0.42 + R() * 0.15); mesh.setColorAt(n, col); n++;
      }
      mesh.count = n; mesh.castShadow = true; mesh.receiveShadow = true; G.add(mesh);
    }
    // ---- puddles on the streets around the park (seen only in the rain)
    {
      this.puddleMat = new THREE.MeshStandardMaterial({ color: 0x6f7c86, roughness: 0.03, metalness: 0.92, vertexColors: true, transparent: true, opacity: 0, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, envMapIntensity: 2.0 });   // still water: it mirrors the sky
      // irregular puddles with soft edges: a solid middle and an outer ring that fades out into the asphalt
      const puddleGeo = (seed) => {
        const RR = rng(seed), K = 26, P = [0, 0, 0], C = [1, 1, 1, 1], idx = [];
        const ph = [RR() * 6.28, RR() * 6.28, RR() * 6.28];
        const rad = (a) => 1 + 0.22 * Math.sin(a * 2 + ph[0]) + 0.12 * Math.sin(a * 3 + ph[1]) + 0.07 * Math.sin(a * 5 + ph[2]);
        for (let i = 0; i < K; i++) { const a = (i / K) * Math.PI * 2, r = rad(a); P.push(Math.cos(a) * r * 0.72, 0, Math.sin(a) * r * 0.72); C.push(1, 1, 1, 1); }
        for (let i = 0; i < K; i++) { const a = (i / K) * Math.PI * 2, r = rad(a); P.push(Math.cos(a) * r, 0, Math.sin(a) * r); C.push(1, 1, 1, 0); }
        for (let i = 0; i < K; i++) { const j = (i + 1) % K; idx.push(0, 1 + j, 1 + i, 1 + i, 1 + j, 1 + K + j, 1 + i, 1 + K + j, 1 + K + i); }
        const g2 = new THREE.BufferGeometry(); g2.setAttribute('position', new THREE.Float32BufferAttribute(P, 3)); g2.setAttribute('color', new THREE.Float32BufferAttribute(C, 4)); g2.setIndex(idx); g2.computeVertexNormals();
        return g2;
      };
      const shapes = [puddleGeo(11), puddleGeo(23), puddleGeo(37), puddleGeo(51)];
      const pts = [];
      for (let k = 0; k < 40; k++) {
        const side = k % 4, t = R();
        const x = side < 2 ? ox - 10 + t * 120 : (side === 2 ? ox : ox + 100) + (R() - 0.5) * 10, z = side < 2 ? (side ? oz + 100 : oz) + (R() - 0.5) * 10 : oz - 10 + t * 120;
        pts.push([x, z]);
      }
      for (const [x, z] of pts) { const m = new THREE.Mesh(shapes[Math.floor(R() * shapes.length)], this.puddleMat); m.position.set(x, heightAt(x, z, 2) + 0.025, z); m.scale.set(0.6 + R() * 1.6, 1, 0.4 + R() * 1.1); m.rotation.y = R() * 3; m.receiveShadow = true; G.add(m); }
    }
    g.scene.add(G); this.group = G;
  }

  update(dt) {
    const g = this.g, P = g.playerPos(), d = Math.hypot(P.x - (PARK.ix * 100 + 50), P.z - (PARK.iz * 100 + 50));
    if (d < RANGE && !this.group) this._build();
    else if (d > RANGE + 80 && this.group) { g.scene.remove(this.group); this.group.traverse((o) => { if (o.isMesh) { o.geometry.dispose?.(); } }); this.group = null; }
    // puddles fill up with the rain and slowly dry afterwards
    const rain = g.env?.w?.rain || 0;
    this.wet = rain > 0.15 ? Math.min(1, this.wet + dt * 0.05 * rain) : Math.max(0, this.wet - dt * 0.006);
    if (this.puddleMat) this.puddleMat.opacity = this.wet * 0.85;
  }
}

function mergeTwo(a, b) {
  const out = new THREE.BufferGeometry(), pa = a.toNonIndexed(), pb = b.toNonIndexed();
  const n1 = pa.attributes.position.count, n2 = pb.attributes.position.count;
  const P = new Float32Array((n1 + n2) * 3), N = new Float32Array((n1 + n2) * 3), C = new Float32Array((n1 + n2) * 3);
  P.set(pa.attributes.position.array, 0); P.set(pb.attributes.position.array, n1 * 3);
  pa.computeVertexNormals(); pb.computeVertexNormals(); N.set(pa.attributes.normal.array, 0); N.set(pb.attributes.normal.array, n1 * 3);
  for (let i = 0; i < n1; i++) C.set([0.25, 0.45, 0.2], i * 3);   // green stem (the head takes the instance colour)
  for (let i = n1; i < n1 + n2; i++) C.set([1, 1, 1], i * 3);
  out.setAttribute('position', new THREE.BufferAttribute(P, 3)); out.setAttribute('normal', new THREE.BufferAttribute(N, 3)); out.setAttribute('color', new THREE.BufferAttribute(C, 3));
  return out;
}
