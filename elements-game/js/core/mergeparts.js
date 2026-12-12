// A moving thing built of many small parts (the bison, the glider): under each joint, the parts that never move against
// each other and share a material become one mesh. It looks exactly the same and costs a fraction of the draw calls.
// Layers drawn over the same shape (the fur shells) keep sharing one geometry, so no memory is spent on copies.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export function mergeParts(root, keep = () => false) {
  const joints = []; root.traverse((o) => { if (o.children.length > 1) joints.push(o); });
  const made = new Map(), old = new Set();
  for (const J of joints) {
    const sets = new Map();
    for (const o of J.children) {
      if (!o.isMesh || o.isSkinnedMesh || o.isInstancedMesh || o.children.length || !o.visible || Array.isArray(o.material) || Object.keys(o.geometry.morphAttributes).length || keep(o)) continue;
      const g = o.geometry, key = [o.material.uuid, o.castShadow, o.receiveShadow, o.renderOrder, o.frustumCulled, !!g.index, ...Object.entries(g.attributes).map(([n, a]) => n + a.itemSize + a.array.constructor.name + a.normalized).sort()].join();
      (sets.get(key) || sets.set(key, []).get(key)).push(o);
    }
    for (const list of sets.values()) {
      if (list.length < 2) continue;
      for (const o of list) o.updateMatrix();
      const id = list.map((o) => o.geometry.uuid + o.matrix.elements.join()).join('|'); let geo = made.get(id);
      if (!geo) { const parts = list.map((o) => o.geometry.clone().applyMatrix4(o.matrix)); geo = mergeGeometries(parts, false); if (!geo) continue; made.set(id, geo); }
      const a = list[0], m = new THREE.Mesh(geo, a.material); m.castShadow = a.castShadow; m.receiveShadow = a.receiveShadow; m.renderOrder = a.renderOrder; m.frustumCulled = a.frustumCulled;
      for (const o of list) { J.remove(o); old.add(o.geometry); } J.add(m);
    }
  }
  root.traverse((o) => { if (o.geometry) old.delete(o.geometry); }); for (const g of old) g.dispose();
}
