// Contact shadows: a soft dark patch on the ground under every person and vehicle close to the camera. The sun's
// shadow map is too coarse to show where a foot or a tyre meets the ground - without this people seem to float.
// One instanced mesh, one draw call.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _p = new THREE.Vector3(), _s = new THREE.Vector3(), _e = new THREE.Euler(), UP = new THREE.Vector3(0, 1, 0);
export class ContactShadows {
  constructor(game, max = 140) {
    this.G = game; this.max = max;
    const c = document.createElement('canvas'); c.width = c.height = 64; const x = c.getContext('2d');
    const gr = x.createRadialGradient(32, 32, 0, 32, 32, 32); gr.addColorStop(0, 'rgba(0,0,0,1)'); gr.addColorStop(0.45, 'rgba(0,0,0,0.75)'); gr.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = gr; x.fillRect(0, 0, 64, 64);
    const tex = new THREE.CanvasTexture(c);
    const mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, opacity: 0.5, color: 0x000000, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2, fog: true });
    const m = this.mesh = new THREE.InstancedMesh(new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2), mat, max);
    m.frustumCulled = false; m.renderOrder = 1; m.count = 0; m.name = 'contactShadows'; game.scene.add(m);
  }
  update() {
    const G = this.G, ph = G.physics, cp = G.camera.position, m = this.mesh; let n = 0;
    const put = (x, y, z, sx, sz, yaw, k = 1) => {
      if (n >= this.max) return; _e.set(0, yaw, 0); _q.setFromEuler(_e); _p.set(x, y + 0.03, z); _s.set(sx * k, 1, sz * k); _m.compose(_p, _q, _s); m.setMatrixAt(n++, _m);
    };
    for (const h of G.actors) {
      if (!h.ready || h.seat || h.inView === false || !h.lod?.visible) continue;
      const d = Math.abs(h.pos.x - cp.x) + Math.abs(h.pos.z - cp.z); if (d > 90) continue;
      const g = ph.groundAt(h.pos.x, h.pos.z, h.pos.y + 0.3); if (h.pos.y - g > 0.6) continue;
      if (h.dead) { if (h.rag) { const c = h.rag.center(); put(c.x, ph.groundAt(c.x, c.z, c.y + 0.3), c.z, 1.1, 1.6, h.yaw); } else put(h.pos.x, g, h.pos.z, 1.0, 1.9, h.yaw); }
      else put(h.pos.x, g, h.pos.z, 0.95, 0.95, h.yaw, h.crouch > 0.5 ? 1.1 : 1);
    }
    for (const v of G.vehicles?.list || []) {
      if (!v.group.visible || v.kind === 'plane') continue;
      const d = Math.abs(v.pos.x - cp.x) + Math.abs(v.pos.z - cp.z); if (d > 160) continue;
      const g = ph.groundAt(v.pos.x, v.pos.z, v.pos.y + 0.5), hgt = v.pos.y - g; if (hgt > 6) continue;
      const D = v.D, sc = D.sc || 1, k = Math.max(0.3, 1 - hgt / 6);
      if (v.kind === 'heli') put(v.pos.x, g, v.pos.z, 3.4, 9, v.yaw, k);
      else put(v.pos.x, g, v.pos.z, ((D.W || 2) + 0.7) * sc, ((D.L || 4.5) + 0.9) * sc, v.yaw);
    }
    m.count = n; m.instanceMatrix.needsUpdate = true;
  }
}
