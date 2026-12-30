// Touch controls for phones / tablets: a movement joystick, drag anywhere else to look around, buttons for jump,
// the four ability slots, sprint, interact and switching element.
export function setupTouch(game) {
  const I = game.input, T = I.touch;
  if (!I.isTouch) return;
  document.body.classList.add('touch');
  const joy = document.getElementById('joy'), knob = document.getElementById('joyKnob');
  let joyId = null, cx = 0, cy = 0, lookId = null, lx = 0, ly = 0;
  joy.addEventListener('pointerdown', (e) => { joyId = e.pointerId; const r = joy.getBoundingClientRect(); cx = r.left + r.width / 2; cy = r.top + r.height / 2; joy.setPointerCapture(e.pointerId); move(e); });
  const move = (e) => { if (e.pointerId !== joyId) return; let dx = e.clientX - cx, dy = e.clientY - cy; const l = Math.hypot(dx, dy), m = 55; if (l > m) { dx *= m / l; dy *= m / l; } knob.style.transform = `translate(${dx}px,${dy}px)`; T.moveX = dx / m; T.moveY = -dy / m; T.active = true; };
  joy.addEventListener('pointermove', move);
  const end = (e) => { if (e.pointerId !== joyId) return; joyId = null; knob.style.transform = ''; T.moveX = T.moveY = 0; T.active = false; };
  joy.addEventListener('pointerup', end); joy.addEventListener('pointercancel', end);
  const cv = document.getElementById('game');
  // one finger on the picture turns the camera; two fingers pinch to zoom in / out
  const pts = new Map(); let pinch = 0;
  cv.addEventListener('pointerdown', (e) => { if (e.pointerType === 'mouse') return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2) { const [a, b] = [...pts.values()]; pinch = Math.hypot(a[0] - b[0], a[1] - b[1]); lookId = null; } else if (lookId === null) { lookId = e.pointerId; lx = e.clientX; ly = e.clientY; } });
  addEventListener('pointermove', (e) => { if (!pts.has(e.pointerId)) return; pts.set(e.pointerId, [e.clientX, e.clientY]); if (pts.size === 2 && pinch) { const [a, b] = [...pts.values()], d = Math.hypot(a[0] - b[0], a[1] - b[1]); game.cam.distWant = Math.min(9, Math.max(1.4, game.cam.distWant * pinch / Math.max(20, d))); pinch = d; } });
  const pend = (e) => { pts.delete(e.pointerId); if (pts.size < 2) pinch = 0; };
  addEventListener('pointerup', pend); addEventListener('pointercancel', pend);
  addEventListener('pointermove', (e) => { if (e.pointerId !== lookId) return; T.lookDX += e.clientX - lx; T.lookDY += e.clientY - ly; lx = e.clientX; ly = e.clientY; });
  const lend = (e) => { if (e.pointerId === lookId) lookId = null; };
  addEventListener('pointerup', lend); addEventListener('pointercancel', lend);
  document.querySelectorAll('#tbtns .tb').forEach((b) => {
    const k = b.dataset.b;
    b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation(); game.audio.start();
      // on the bison and gliding: sprint = UP, jump = DOWN
      const pl = game.player, upDown = !!(pl?.mount || pl?.gliding);
      if (k === 'jump' && upDown) T.flyDown = true;
      else if (k === 'sprint' && upDown) T.flyUp = true;
      else if (k === 'jump') { T.jump = true; T.jumpPressed = true; }
      else if (k.startsWith('cast')) T[k] = true;
      else if (k === 'sprint' && game.player?.flying) T.flyUp = true;   // flying: the sprint button is held to climb
      else if (k === 'sprint') { T.sprint = !T.sprint; b.style.background = T.sprint ? 'rgba(232,199,122,0.4)' : ''; }
      else if (k === 'interact') I.pressed.add('KeyE');
      else if (k === 'mode') T.modePressed = true;
      else if (k === 'wheel') { if (game.hud.wheelOpen) game.hud.closeWheel(false); else game.hud.openWheel(); }
    });
    const rel = () => { if (k === 'jump') { T.jump = false; T.flyDown = false; } if (k === 'sprint') T.flyUp = false; };
    b.addEventListener('pointerup', rel); b.addEventListener('pointercancel', rel); b.addEventListener('lostpointercapture', rel);
  });
  // tapping the "talk to..." prompt = E
  document.getElementById('prompt').addEventListener('pointerdown', (e) => { e.stopPropagation(); I.pressed.add('KeyE'); });
  // the per-frame "pressed" flags are cleared after each frame
  const endFrame = I.endFrame.bind(I);
  I.endFrame = () => { endFrame(); T.jumpPressed = false; T.cast0 = T.cast1 = T.cast2 = T.cast3 = T.cast4 = T.cast5 = false; T.modePressed = false; };
}
