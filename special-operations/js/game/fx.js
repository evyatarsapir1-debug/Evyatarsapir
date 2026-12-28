// Visual effects: soft particle puffs (dust, plaster, blood mist, smoke), sparks, bullet-hole decals, tracers,
// shell casings that bounce, distant muzzle flashes (with a short light). Pooled - nothing allocated per shot.
import * as THREE from 'three';

function puffTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 32); g.addColorStop(0, 'rgba(255,255,255,0.9)'); g.addColorStop(0.4, 'rgba(255,255,255,0.45)'); g.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 40; i++) { x.fillStyle = `rgba(255,255,255,${Math.random() * 0.15})`; x.beginPath(); x.arc(32 + (Math.random() - 0.5) * 30, 32 + (Math.random() - 0.5) * 30, 3 + Math.random() * 6, 0, 7); x.fill(); }
  const t = new THREE.CanvasTexture(c); return t;
}
function holeTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(0,0,0,1)'); g.addColorStop(0.18, 'rgba(10,8,6,0.95)'); g.addColorStop(0.3, 'rgba(40,32,24,0.6)'); g.addColorStop(1, 'rgba(60,50,40,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  for (let i = 0; i < 8; i++) { const a = Math.random() * 6.28; x.strokeStyle = 'rgba(20,16,12,0.5)'; x.lineWidth = 1; x.beginPath(); x.moveTo(32, 32); x.lineTo(32 + Math.cos(a) * (10 + Math.random() * 16), 32 + Math.sin(a) * (10 + Math.random() * 16)); x.stroke(); }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// blood on the ground: an irregular splash (drops around it), dark and wet
function bloodTex(pool) {
  const c = document.createElement('canvas'); c.width = c.height = 128; const x = c.getContext('2d');
  const blob = (cx, cy, r, a) => { const g = x.createRadialGradient(cx, cy, 0, cx, cy, r); g.addColorStop(0, `rgba(120,8,5,${a})`); g.addColorStop(0.75, `rgba(140,14,8,${a * 0.92})`); g.addColorStop(1, 'rgba(130,10,6,0)'); x.fillStyle = g; x.beginPath(); x.arc(cx, cy, r, 0, 7); x.fill(); };
  if (pool) { for (let i = 0; i < 9; i++) blob(64 + (Math.random() - 0.5) * 34, 64 + (Math.random() - 0.5) * 34, 22 + Math.random() * 18, 0.95); }
  else { blob(64, 64, 20, 0.95); for (let i = 0; i < 26; i++) { const a = Math.random() * 6.28, d = 14 + Math.random() * 44; blob(64 + Math.cos(a) * d, 64 + Math.sin(a) * d * 0.7, 2 + Math.random() * 6 * (1 - d / 70), 0.9); } }
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
// a bullet wound on clothing: a dark hole with the cloth soaked around it
function woundTex() {
  const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
  const g = x.createRadialGradient(32, 32, 0, 32, 32, 30); g.addColorStop(0, 'rgba(20,0,0,1)'); g.addColorStop(0.15, 'rgba(60,2,2,1)'); g.addColorStop(0.45, 'rgba(110,10,8,0.85)'); g.addColorStop(1, 'rgba(100,8,6,0)');
  x.fillStyle = g; x.fillRect(0, 0, 64, 64);
  x.fillStyle = 'rgba(95,8,6,0.8)'; for (let i = 0; i < 3; i++) { const w = 3 + Math.random() * 3; x.fillRect(32 - w / 2 + (Math.random() - 0.5) * 10, 34, w, 12 + Math.random() * 18); }   // runs down
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; return t;
}
const COLORS = { sand: 0xc7a77c, rock: 0xa89478, concrete: 0xb8b4aa, plaster: 0xd2b98e, wood: 0x8a6a48, metal: 0x9a9a9a, cloth: 0x6f6a50, flesh: 0x6a0c08, mist: 0x8a1410, glass: 0xdddddd, smoke: 0x8a8580, fire: 0xffa040, soot: 0x2a2724 };

export class FX {
  constructor(scene) {
    this.scene = scene;
    // particles: one instanced quad mesh, camera-facing (billboard in the vertex shader), per-instance colour + alpha
    const N = this.N = 900;
    const geo = new THREE.InstancedBufferGeometry(); const q = new THREE.PlaneGeometry(1, 1);
    geo.index = q.index; geo.setAttribute('position', q.attributes.position); geo.setAttribute('uv', q.attributes.uv);
    this.pPos = new Float32Array(N * 3); this.pVel = new Float32Array(N * 3); this.pCol = new Float32Array(N * 4); this.pSize = new Float32Array(N * 2); this.pLife = new Float32Array(N * 2); this.pKind = new Uint8Array(N);
    geo.setAttribute('iPos', new THREE.InstancedBufferAttribute(this.pPos, 3)); geo.setAttribute('iCol', new THREE.InstancedBufferAttribute(this.pCol, 4)); geo.setAttribute('iSize', new THREE.InstancedBufferAttribute(this.pSize, 2));
    const mat = new THREE.ShaderMaterial({
      uniforms: { map: { value: puffTex() }, fogColor: { value: new THREE.Color() }, fogDensity: { value: 0 } },
      vertexShader: `attribute vec3 iPos; attribute vec4 iCol; attribute vec2 iSize; varying vec2 vUv; varying vec4 vCol; varying float vFog;
        void main(){
          // a spent slot draws nothing (it used to be rasterised, invisible, at its last size: big smoke = the whole screen)
          if (iCol.a <= 0.002) { gl_Position = vec4(2.0, 2.0, 2.0, 1.0); vUv = uv; vCol = vec4(0.0); vFog = 0.0; return; }
          vUv = uv; vCol = iCol; vec4 mv = modelViewMatrix * vec4(iPos, 1.0); float c = cos(iSize.y), s = sin(iSize.y); vec2 p = vec2(position.x*c - position.y*s, position.x*s + position.y*c);
          float d = -mv.z;
          // smoke right on the lens fades out (and is never bigger than the view): no screen-filling layers
          vCol.a *= clamp((d - 0.4) / 2.2, 0.0, 1.0);
          mv.xy += p * min(iSize.x, max(0.3, d * 0.9)); vFog = d; gl_Position = projectionMatrix * mv; }`,
      fragmentShader: `uniform sampler2D map; uniform vec3 fogColor; uniform float fogDensity; varying vec2 vUv; varying vec4 vCol; varying float vFog;
        void main(){ vec4 t = texture2D(map, vUv); float f = 1.0 - exp(-fogDensity*fogDensity*vFog*vFog); vec3 c = mix(vCol.rgb, fogColor, f); gl_FragColor = vec4(c, t.a * vCol.a); if (gl_FragColor.a < 0.01) discard; }`,
      transparent: true, depthWrite: false,
    });
    this.pMesh = new THREE.Mesh(geo, mat); this.pMesh.frustumCulled = false; this.pMesh.renderOrder = 5; scene.add(this.pMesh);
    this.pNext = 0; geo.instanceCount = N; for (let i = 0; i < N; i++) this.pCol[i * 4 + 3] = 0;
    // sparks: additive points
    this.sparks = []; const sg = new THREE.BufferGeometry(); this.sPos = new Float32Array(300 * 3); sg.setAttribute('position', new THREE.BufferAttribute(this.sPos, 3));
    this.sMesh = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffc070, size: 0.05, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false })); this.sMesh.frustumCulled = false; scene.add(this.sMesh);
    // glass shards: small bright flecks that fly on with the bullet, fall and lie on the floor a while
    this.shards = []; const shg = new THREE.BufferGeometry(); this.shPos = new Float32Array(500 * 3); shg.setAttribute('position', new THREE.BufferAttribute(this.shPos, 3));
    this.shMesh = new THREE.Points(shg, new THREE.PointsMaterial({ color: 0xe4eef2, size: 0.035, transparent: true, opacity: 0.85, depthWrite: false })); this.shMesh.frustumCulled = false; scene.add(this.shMesh);
    // decals: instanced quads
    const DN = this.DN = 400; this.decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1), new THREE.MeshStandardMaterial({ map: holeTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, roughness: 1 }), DN);
    this.decals.count = 0; this.dNext = 0; this.decals.frustumCulled = false; scene.add(this.decals);
    // tracers: stretched glowing lines
    this.tracers = []; this.trMat = new THREE.MeshBasicMaterial({ color: 0xffd9a0, transparent: true, opacity: 0.9, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.trMat2 = new THREE.MeshBasicMaterial({ color: 0xfff0b8, transparent: true, opacity: 0.95, depthWrite: false, toneMapped: false, fog: false });
    this.trGeo = new THREE.CylinderGeometry(0.012, 0.012, 1, 4, 1, true); this.trGeo.rotateX(Math.PI / 2); this.trGeo.translate(0, 0, -0.5);
    // shell casings
    this.shells = []; this.shellGeo = new THREE.CylinderGeometry(0.005, 0.005, 0.045, 6); this.shellMat = new THREE.MeshStandardMaterial({ color: 0xc8a050, metalness: 1, roughness: 0.3 });
    // muzzle flashes of other shooters: sprites + a shared light
    this.flashes = []; const ft = puffTex();
    this.flashMat = new THREE.SpriteMaterial({ map: ft, color: 0xffc070, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false });
    this.flashLight = new THREE.PointLight(0xffa050, 0, 14, 2); scene.add(this.flashLight);
    this._m = new THREE.Matrix4(); this._q = new THREE.Quaternion(); this._s = new THREE.Vector3(); this._n = new THREE.Vector3();
    // blood on the ground: splashes behind a hit, pools that spread under the fallen (wet: shiny)
    const bl = (pool) => new THREE.MeshStandardMaterial({ map: bloodTex(pool), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, roughness: 0.3, metalness: 0, color: 0xb02018, envMapIntensity: 0.4 });
    this.splats = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), bl(false), 160); this.splats.count = 0; this.sNext = 0; this.splats.frustumCulled = false; scene.add(this.splats);
    this.poolMesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), bl(true), 60); this.poolMesh.count = 0; this.poolNext = 0; this.poolMesh.frustumCulled = false; scene.add(this.poolMesh);
    this.pools = []; this.woundMat = new THREE.MeshStandardMaterial({ map: woundTex(), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -6, roughness: 0.35 }); this.woundGeo = new THREE.PlaneGeometry(1, 1);
  }
  // a person is hit: a red mist where the bullet goes in and a spray out the back (bigger for heavier rounds), drops falling,
  // splashes on the ground behind; power ~0.3 (pistol) .. 1.5 (sniper)
  hitBlood(p, dir, power, groundAt) {
    const k = Math.max(0.25, Math.min(1.6, power));
    this.puff(p.x, p.y, p.z, 'mist', Math.round(4 + 5 * k), 0.18 + 0.2 * k, 0.8 + k, 0.6 + 0.45 * k, 0.4);
    for (let i = 0; i < Math.round(6 + 10 * k); i++) {   // the spray through and out the back
      const j = this.pNext = (this.pNext + 1) % this.N, s = (0.5 + Math.random()) * (2.5 + 4 * k);
      this.pPos[j * 3] = p.x; this.pPos[j * 3 + 1] = p.y; this.pPos[j * 3 + 2] = p.z;
      this.pVel[j * 3] = dir.x * s + (Math.random() - 0.5) * 2; this.pVel[j * 3 + 1] = dir.y * s + Math.random() * 1.2; this.pVel[j * 3 + 2] = dir.z * s + (Math.random() - 0.5) * 2;
      this.pCol[j * 4] = 0.42; this.pCol[j * 4 + 1] = 0.03; this.pCol[j * 4 + 2] = 0.02; this.pCol[j * 4 + 3] = 1;
      this.pSize[j * 2] = 0.05 + Math.random() * 0.08 * k; this.pSize[j * 2 + 1] = Math.random() * 6.28; this.pLife[j * 2] = 0; this.pLife[j * 2 + 1] = 0.5 + Math.random() * 0.4; this.pKind[j] = 1;
    }
    if (!groundAt) return;
    const n = 1 + Math.round(k * 1.5);
    for (let i = 0; i < n; i++) { const d = 0.6 + Math.random() * (1 + 2 * k), x = p.x + dir.x * d + (Math.random() - 0.5) * 0.6, z = p.z + dir.z * d + (Math.random() - 0.5) * 0.6, y = groundAt(x, z, p.y); if (p.y - y < 3) this.splat(x, y, z, 0.35 + Math.random() * 0.4 * k); }
  }
  // lying on the ground: turned to its slope (a flat stain on a dune would sink into it)
  flatQ(x, y, z, spin) {
    const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), spin), G = this.groundAt; if (!G) return q;
    const d = 0.4, hx = G(x + d, z, y + 1) - G(x - d, z, y + 1), hz = G(x, z + d, y + 1) - G(x, z - d, y + 1);
    if (Math.abs(hx) > 0.6 || Math.abs(hz) > 0.6) return q;   // an edge (a wall, a step): keep it flat
    const n = new THREE.Vector3(-hx, 2 * d, -hz).normalize(); return new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n).multiply(q);
  }
  splat(x, y, z, s) {
    const k = this.sNext = (this.sNext + 1) % 160; this.splats.count = Math.max(this.splats.count, k + 1);
    this._q.copy(this.flatQ(x, y, z, Math.random() * 6.28)); this._s.set(s, 1, s * (0.7 + Math.random() * 0.5));
    this._m.compose(new THREE.Vector3(x, y + 0.03, z), this._q, this._s); this.splats.setMatrixAt(k, this._m); this.splats.instanceMatrix.needsUpdate = true;
  }
  // a pool that spreads slowly under someone lying down (or sitting wounded)
  pool(x, y, z, size = 1.4, dur = 7) {
    const k = this.poolNext = (this.poolNext + 1) % 60; this.poolMesh.count = Math.max(this.poolMesh.count, k + 1);
    this.pools = this.pools.filter((P) => P.k !== k);
    this._m.makeScale(0.001, 1, 0.001).setPosition(x, y, z); this.poolMesh.setMatrixAt(k, this._m); this.poolMesh.instanceMatrix.needsUpdate = true;
    this.pools.push({ k, p: new THREE.Vector3(x, y + 0.025 + k * 0.0003, z), q: this.flatQ(x, y, z, Math.random() * 6.28), size, dur, t: 0, a: 0.6 + Math.random() * 0.5 });
  }
  // the wound stays on the body: a small decal stuck to the nearest bone, so it moves with him
  wound(bone, p, dir) {
    if (!bone) return null;
    const m = new THREE.Mesh(this.woundGeo, this.woundMat); m.renderOrder = 2;
    bone.updateMatrixWorld(true); const ws = new THREE.Vector3(); bone.getWorldScale(ws);
    m.position.copy(bone.worldToLocal(p.clone().addScaledVector(dir, -0.02)));
    const bq = new THREE.Quaternion(); bone.getWorldQuaternion(bq); const wq = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), dir.clone().negate());
    m.quaternion.copy(bq.invert().multiply(wq)); m.scale.setScalar((0.09 + Math.random() * 0.04) / (ws.x || 1)); bone.add(m); return m;
  }
  puff(x, y, z, kind, n = 6, size = 0.4, speed = 1.2, life = 1.4, up = 0.6) {
    const col = new THREE.Color(COLORS[kind] ?? COLORS.sand);
    for (let i = 0; i < n; i++) {
      const k = this.pNext = (this.pNext + 1) % this.N;
      this.pPos[k * 3] = x; this.pPos[k * 3 + 1] = y; this.pPos[k * 3 + 2] = z;
      this.pVel[k * 3] = (Math.random() - 0.5) * speed; this.pVel[k * 3 + 1] = Math.random() * speed * up; this.pVel[k * 3 + 2] = (Math.random() - 0.5) * speed;
      const v = 0.85 + Math.random() * 0.3; this.pCol[k * 4] = col.r * v; this.pCol[k * 4 + 1] = col.g * v; this.pCol[k * 4 + 2] = col.b * v; this.pCol[k * 4 + 3] = 1;
      this.pSize[k * 2] = size * (0.6 + Math.random() * 0.8); this.pSize[k * 2 + 1] = Math.random() * 6.28;
      this.pLife[k * 2] = 0; this.pLife[k * 2 + 1] = life * (0.6 + Math.random() * 0.8); this.pKind[k] = kind === 'flesh' ? 1 : kind === 'smoke' ? 2 : kind === 'mist' ? 3 : 0;
    }
  }
  impact(p, n, mat) {
    const kind = mat || 'sand';
    if (kind === 'flesh') { this.puff(p.x, p.y, p.z, 'flesh', 7, 0.18, 1.4, 0.45, 0.3); return; }
    const dustN = kind === 'sand' ? 9 : 6, sz = kind === 'sand' ? 0.45 : 0.3;
    this.puff(p.x + n.x * 0.05, p.y + n.y * 0.05, p.z + n.z * 0.05, kind, dustN, sz, 1.6, kind === 'sand' ? 1.6 : 1.0, 0.8);
    if (kind === 'metal' || kind === 'concrete' || kind === 'rock') for (let i = 0; i < 8; i++) this.sparks.push({ p: p.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 6 + n.x * 4, Math.random() * 4 + n.y * 3, (Math.random() - 0.5) * 6 + n.z * 4), t: 0.25 + Math.random() * 0.2 });
    // decal (not on sand: the dust is enough, and the terrain is huge)
    if (kind !== 'sand' && kind !== 'cloth') {
      const k = this.dNext = (this.dNext + 1) % this.DN; this.decals.count = Math.max(this.decals.count, k + 1);
      this._n.copy(n); this._q.setFromUnitVectors(new THREE.Vector3(0, 0, 1), this._n);
      const r = new THREE.Quaternion().setFromAxisAngle(this._n, Math.random() * 6.28); this._q.premultiply(r);
      const s = kind === 'metal' ? 0.05 : 0.09 + Math.random() * 0.05; this._s.set(s, s, s);
      this._m.compose(p.clone().addScaledVector(n, 0.005), this._q, this._s); this.decals.setMatrixAt(k, this._m); this.decals.instanceMatrix.needsUpdate = true;
    }
  }
  // a window shattered at p (bullet direction d), the pieces fall to floorY
  shatter(p, d, pane, floorY) {
    this.puff(p.x, p.y, p.z, 'glass', 6, 0.22, 1.3, 0.5, 0.5);
    for (let i = 0; i < 40; i++) {
      const u = (Math.random() - 0.5) * 2 * pane.hw, v = (Math.random() - 0.5) * 2 * pane.hh, k = Math.random() < 0.75 ? 1 : -0.4;
      this.shards.push({ p: new THREE.Vector3(pane.x + pane.ux * u, pane.y + v, pane.z + pane.uz * u), v: new THREE.Vector3(d.x * k * (1 + Math.random() * 3) + (Math.random() - 0.5), Math.random() * 1.5 - 0.3, d.z * k * (1 + Math.random() * 3) + (Math.random() - 0.5)), f: floorY + 0.01, t: 6 + Math.random() * 4 });
    }
    if (this.shards.length > 500) this.shards.splice(0, this.shards.length - 500);
  }
  tracer(from, to, speed = 700, mine = false) {
    const m = new THREE.Mesh(this.trGeo, mine ? this.trMat2 : this.trMat); const d = to.clone().sub(from), L = d.length(); if (L < 2) return;
    // your own: a short, bright streak you can follow to the target (starting a little ahead of the barrel)
    const len = mine ? Math.min(22, L * 0.5) : Math.min(14, L * 0.2);
    m.position.copy(from); m.lookAt(to); m.scale.set(mine ? 1.6 : 1, mine ? 1.6 : 1, len); m.renderOrder = 3; this.scene.add(m);
    this.tracers.push({ m, from: from.clone(), dir: d.normalize(), L, t: mine ? 0.5 : 0, speed, len });
  }
  shell(p, v) {
    const m = this.shells.length > 40 ? this.shells.shift().m : new THREE.Mesh(this.shellGeo, this.shellMat);
    m.position.copy(p); m.castShadow = false; this.scene.add(m); this.shells.push({ m, v: v.clone(), t: 3, spin: new THREE.Vector3(Math.random() * 20, Math.random() * 20, 0) });
  }
  // a blast: fireball, flying dust and soot, sparks, a big flash
  explosion(p, big = 1) {
    this.flash(p, 3.5 * big, true);
    this.puff(p.x, p.y + 0.5, p.z, 'fire', Math.round(14 * big), 0.9 * big, 7 * big, 0.5, 1.2);
    this.puff(p.x, p.y + 0.6, p.z, 'soot', Math.round(18 * big), 1.3 * big, 4.5 * big, 3.2, 1.4);
    this.puff(p.x, p.y + 0.2, p.z, 'sand', Math.round(14 * big), 1.0 * big, 7 * big, 2.0, 0.6);
    for (let i = 0; i < 26 * big; i++) this.sparks.push({ p: p.clone(), v: new THREE.Vector3((Math.random() - 0.5) * 22, Math.random() * 14, (Math.random() - 0.5) * 22), t: 0.4 + Math.random() * 0.5 });
  }
  flash(p, scale = 1, light = true) {
    const s = new THREE.Sprite(this.flashMat); s.position.copy(p); s.scale.setScalar(0.5 * scale); this.scene.add(s); this.flashes.push({ s, t: 0.05 });
    if (light) { this.flashLight.position.copy(p); this.flashLight.intensity = 25; }
    this.puff(p.x, p.y, p.z, 'smoke', 2, 0.25, 0.4, 0.8, 0.5);
  }
  update(dt, heightAt, fog) {
    const M = this.pMesh.material.uniforms; if (fog) { M.fogColor.value.copy(fog.color); M.fogDensity.value = fog.density; }
    if (!(dt > 0)) return;   // a still frame (paused): nothing moves, nothing ages
    for (let k = 0; k < this.N; k++) {
      if (this.pCol[k * 4 + 3] <= 0) continue;
      const L = this.pLife; L[k * 2] += dt; const t = L[k * 2] / L[k * 2 + 1];
      if (t >= 1) { this.pCol[k * 4 + 3] = 0; continue; }
      const kind = this.pKind[k], drag = kind === 1 ? 1.2 : kind === 3 ? 3.2 : 1.8;
      this.pVel[k * 3] *= 1 - dt * drag; this.pVel[k * 3 + 1] = this.pVel[k * 3 + 1] * (1 - dt * drag) - (kind === 1 ? 9 : kind === 3 ? 0.35 : -0.05) * dt; this.pVel[k * 3 + 2] *= 1 - dt * drag;
      this.pPos[k * 3] += this.pVel[k * 3] * dt + (kind === 0 ? 0.15 * dt : 0); this.pPos[k * 3 + 1] += this.pVel[k * 3 + 1] * dt; this.pPos[k * 3 + 2] += this.pVel[k * 3 + 2] * dt;
      { const sz = this.pSize[k * 2], cap = kind === 2 ? 5.5 : kind === 1 ? 0.6 : kind === 3 ? 2.2 : 4; this.pSize[k * 2] = Math.min(cap, sz * (1 + dt * (kind === 1 ? 0.1 : kind === 3 ? 1.1 : 0.9) * Math.max(0.15, 1 - sz / cap))); }   // grows and slows (a cloud, not an exponential)
      this.pSize[k * 2 + 1] += dt * 0.3;
      this.pCol[k * 4 + 3] = (kind === 1 ? 1 - t * t : (1 - t) * (1 - t)) * (kind === 1 ? 0.95 : kind === 3 ? 0.7 : 0.75) * Math.min(1, t * 12);
    }
    const g = this.pMesh.geometry; g.attributes.iPos.needsUpdate = g.attributes.iCol.needsUpdate = g.attributes.iSize.needsUpdate = true;
    // sparks
    let si = 0; this.sparks = this.sparks.filter((s) => (s.t -= dt) > 0);
    for (const s of this.sparks) { s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if (si < 300) { this.sPos[si * 3] = s.p.x; this.sPos[si * 3 + 1] = s.p.y; this.sPos[si * 3 + 2] = s.p.z; si++; } }
    this.sMesh.geometry.setDrawRange(0, si); this.sMesh.geometry.attributes.position.needsUpdate = true;
    // glass shards
    if (this.shards.length) { let n = 0; this.shards = this.shards.filter((s) => (s.t -= dt) > 0);
      for (const s of this.shards) { if (s.p.y > s.f) { s.v.y -= 9.8 * dt; s.p.addScaledVector(s.v, dt); if (s.p.y <= s.f) { s.p.y = s.f; s.v.set(0, 0, 0); } } this.shPos[n * 3] = s.p.x; this.shPos[n * 3 + 1] = s.p.y; this.shPos[n * 3 + 2] = s.p.z; n++; }
      this.shMesh.geometry.setDrawRange(0, n); this.shMesh.geometry.attributes.position.needsUpdate = true; } else this.shMesh.geometry.setDrawRange(0, 0);
    // tracers fly
    this.tracers = this.tracers.filter((T) => { T.t += dt * T.speed; if (T.t > T.L + (T.len || 0) * 0.5) { this.scene.remove(T.m); return false; } T.m.position.copy(T.from).addScaledVector(T.dir, Math.min(T.t, T.L)); if (T.len) { T.m.scale.z = Math.max(0.05, Math.min(T.len, T.t - 0.15, T.L - T.t + T.len * 0.5)); const w = Math.max(1.6, (this.cam ? T.m.position.distanceTo(this.cam.position) : 20) * 0.12); T.m.scale.x = T.m.scale.y = w; } return true; });
    // shells
    for (const S of this.shells) { if (S.t <= 0) continue; S.t -= dt; S.v.y -= 9.8 * dt; S.m.position.addScaledVector(S.v, dt); S.m.rotation.x += S.spin.x * dt; S.m.rotation.y += S.spin.y * dt; const h = heightAt(S.m.position.x, S.m.position.z); if (S.m.position.y < h + 0.005) { S.m.position.y = h + 0.005; S.v.y = Math.abs(S.v.y) * 0.3; S.v.x *= 0.5; S.v.z *= 0.5; S.spin.multiplyScalar(0.5); } }
    // pools spread (fast at first, then slower)
    if (this.pools.length) { for (const P of this.pools) { if (P.t >= P.dur) continue; P.t = Math.min(P.dur, P.t + dt); const e = 1 - Math.pow(1 - P.t / P.dur, 2.2), s = 0.05 + P.size * e; this._s.set(s, 1, s * P.a); this._m.compose(P.p, P.q, this._s); this.poolMesh.setMatrixAt(P.k, this._m); } this.poolMesh.instanceMatrix.needsUpdate = true; }
    // flashes
    this.flashes = this.flashes.filter((f) => { f.t -= dt; if (f.t <= 0) { this.scene.remove(f.s); return false; } return true; });
    this.flashLight.intensity = Math.max(0, this.flashLight.intensity - dt * 600);
  }
}
