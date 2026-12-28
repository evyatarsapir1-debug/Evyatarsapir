// Keyboard, mouse (pointer lock) and touch input, unified into one state the game reads every frame.
export class Input {
  constructor(canvas) {
    this.canvas = canvas;
    this.keys = new Set();       // held keys (KeyboardEvent.code)
    this.pressed = new Set();    // pressed this frame
    this.mouse = { dx: 0, dy: 0, wheel: 0, left: false, right: false, leftPressed: false, rightPressed: false };
    this.touch = { active: false, moveX: 0, moveY: 0, lookDX: 0, lookDY: 0 };
    this.locked = false;
    this.enabled = true;
    this.isTouch = matchMedia('(pointer: coarse)').matches || 'ontouchstart' in window;
    addEventListener('keydown', (e) => {
      if (e.target && /INPUT|TEXTAREA/.test(e.target.tagName)) return;
      if (!this.keys.has(e.code)) this.pressed.add(e.code);
      this.keys.add(e.code);
      if (['Space', 'Tab', 'ArrowUp', 'ArrowDown'].includes(e.code)) e.preventDefault();
    });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('blur', () => { this.keys.clear(); this.mouse.left = this.mouse.right = false; });
    addEventListener('touchstart', () => { this.lastTouch = performance.now(); }, { passive: true, capture: true });
    canvas.addEventListener('mousedown', (e) => {
      if (this.isTouch && (performance.now() - (this.lastTouch || -1e9) < 1500 || matchMedia('(pointer: coarse)').matches)) return;
      if (this.wantLock && !this.locked && !this.isTouch) { canvas.requestPointerLock?.(); }
      if (e.button === 0) { this.mouse.left = true; this.mouse.leftPressed = true; }
      if (e.button === 2) { this.mouse.right = true; this.mouse.rightPressed = true; }
    });
    addEventListener('mouseup', (e) => { if (e.button === 0) this.mouse.left = false; if (e.button === 2) this.mouse.right = false; });
    canvas.addEventListener('contextmenu', (e) => e.preventDefault());
    addEventListener('mousemove', (e) => { if (this.locked || this.dragLook) { this.mouse.dx += e.movementX; this.mouse.dy += e.movementY; } });
    canvas.addEventListener('wheel', (e) => { this.mouse.wheel += Math.sign(e.deltaY); e.preventDefault(); }, { passive: false });
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; });
  }
  requestLock() { if (!this.isTouch && !this.locked) this.canvas.requestPointerLock?.(); }
  releaseLock() { if (this.locked) document.exitPointerLock?.(); }
  down(code) { return this.enabled && this.keys.has(code); }
  hit(code) { return this.enabled && this.pressed.has(code); }
  // movement vector from WASD / arrows / joystick (x = right, y = forward)
  move() {
    if (!this.enabled) return [0, 0];
    let x = 0, y = 0;
    if (this.keys.has('KeyW') || this.keys.has('ArrowUp')) y += 1;
    if (this.keys.has('KeyS') || this.keys.has('ArrowDown')) y -= 1;
    if (this.keys.has('KeyD') || this.keys.has('ArrowRight')) x += 1;
    if (this.keys.has('KeyA') || this.keys.has('ArrowLeft')) x -= 1;
    if (this.touch.active) { x += this.touch.moveX; y += this.touch.moveY; }
    const l = Math.hypot(x, y); if (l > 1) { x /= l; y /= l; }
    return [x, y];
  }
  endFrame() {
    this.pressed.clear();
    this.mouse.dx = this.mouse.dy = this.mouse.wheel = 0;
    this.mouse.leftPressed = this.mouse.rightPressed = false;
    this.touch.lookDX = this.touch.lookDY = 0;
    this.touch.cast0 = this.touch.cast3 = this.touch.cast4 = this.touch.cast5 = this.touch.grand = this.touch.fly = this.touch.avatar = this.touch.element = this.touch.sphere = this.touch.glider = this.touch.bison = this.touch.ice = false; this.touch.gliderMode = null;   // the on-screen Power / Special buttons (mouse or touch)
  }
}
