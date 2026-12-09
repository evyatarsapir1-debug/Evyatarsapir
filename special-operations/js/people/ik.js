// Arm IK for the Rocketbox (3ds Max Biped) skeleton. Measured bone frames: local X runs along each bone (toward the
// child), the elbow hinges about local Z, the palm faces local +Y, fingers curl about local Z (positive = into the palm).
// Bones are posed by giving them a full world orientation (a basis), so elbows hinge cleanly and wrists don't twist.
import * as THREE from 'three';

const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _qp = new THREE.Quaternion(), _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3();
const _a = new THREE.Vector3(), _b = new THREE.Vector3(), _c = new THREE.Vector3(), _d = new THREE.Vector3(), _e = new THREE.Vector3(), _t = new THREE.Vector3();

// world orientation for a bone: local X along xDir, local Y as close as possible to yHint
export function setBasis(bone, xDir, yHint) {
  _x.copy(xDir).normalize(); _z.crossVectors(_x, yHint).normalize(); _y.crossVectors(_z, _x).normalize();
  _m.makeBasis(_x, _y, _z); _q.setFromRotationMatrix(_m);
  bone.parent.getWorldQuaternion(_qp); _qp.invert();
  bone.quaternion.copy(_qp.multiply(_q)); bone.updateMatrixWorld(true);
}
// put a bone's origin at a world position (moves its whole chain - used for the first-person shoulders)
export function setBoneWorldPos(bone, p) { _t.copy(p); bone.parent.worldToLocal(_t); bone.position.copy(_t); bone.updateMatrixWorld(true); }

// two-bone arm: shoulder stays, hand reaches target; elbow bends toward 'pole' (a world direction);
// then the hand gets the orientation (fingerDir, palmDir)
export function reachArm(A, target, pole, fingerDir, palmDir) {
  const { up, fo, ha } = A; if (!up || !fo || !ha) return;
  up.getWorldPosition(_a); fo.getWorldPosition(_b); ha.getWorldPosition(_c);
  const L1 = A.L1 ??= _a.distanceTo(_b), L2 = A.L2 ??= _b.distanceTo(_c);
  _d.copy(target).sub(_a); let d = _d.length(); d = Math.max(0.05, Math.min(L1 + L2 - 1e-4, d)); _d.setLength(d);
  // elbow position: in the plane of (shoulder->target, pole)
  const cosA = (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d), sinA = Math.sqrt(Math.max(0, 1 - cosA * cosA));
  const dir = _t.copy(_d).normalize();
  _e.copy(pole).addScaledVector(dir, -pole.dot(dir)).normalize();   // pole component perpendicular to the reach
  const elbow = _b.copy(_a).addScaledVector(dir, cosA * L1).addScaledVector(_e, sinA * L1);
  const handP = _c.copy(_a).add(_d);
  const uDir = new THREE.Vector3().subVectors(elbow, _a).normalize(), fDir = new THREE.Vector3().subVectors(handP, elbow).normalize();
  // hinge axis Z = -(u x f); the bone's Y = Z x X
  let hinge = new THREE.Vector3().crossVectors(uDir, fDir).negate();
  if (hinge.lengthSq() < 1e-8) hinge.copy(_e).cross(dir).negate();
  hinge.normalize();
  setBasis(up, uDir, new THREE.Vector3().crossVectors(hinge, uDir));
  setBasis(fo, fDir, new THREE.Vector3().crossVectors(hinge, fDir));
  if (fingerDir) setBasis(ha, fingerDir, palmDir);
}
// finger curl (0 open .. 1 fist) for one hand; thumb separately
export function curlFingers(F, k, thumb = 0.3, spread = 0) {
  for (const f of F.fingers) {
    for (let j = 0; j < f.length; j++) {
      const b = f[j]; if (!b) continue;
      if (F.reset) b.quaternion.copy(b.userData.q0 ??= b.quaternion.clone());
      b.rotateZ(k * (j === 0 ? 1.15 : 1.35));
      if (j === 0 && spread) b.rotateY(spread * (f.idx - 2) * 0.08);
    }
  }
  for (let j = 0; j < F.thumb.length; j++) { const b = F.thumb[j]; if (!b) continue; if (F.reset) b.quaternion.copy(b.userData.q0 ??= b.quaternion.clone()); b.rotateZ(thumb * (j ? 0.6 : 0.25)); }
}
export function armBones(model, side) {
  const g = (n) => model.getObjectByName(`Bip01_${side}_${n}`);
  const A = { cl: g('Clavicle'), up: g('UpperArm'), fo: g('Forearm'), ha: g('Hand') };
  A.fingers = []; for (let i = 1; i <= 4; i++) { const f = [g(`Finger${i}`), g(`Finger${i}1`), g(`Finger${i}2`)]; f.idx = i; A.fingers.push(f); }
  A.thumb = [g('Finger0'), g('Finger01'), g('Finger02')];
  return A;
}
