// Keyboard + mouse (pointer lock). keys: held codes; pressed: codes pressed since the last frame (consumed by the game).
export class Input {
  constructor(canvas) {
    this.keys = new Set(); this.pressed = new Set(); this.mx = 0; this.my = 0; this.buttons = 0; this.clicks = new Set(); this.wheel = 0;
    this.canvas = canvas; this.locked = false;
    addEventListener('keydown', (e) => { if (e.repeat) return; this.keys.add(e.code); this.pressed.add(e.code); if (['Tab', 'Space'].includes(e.code) && this.locked) e.preventDefault(); });
    addEventListener('keyup', (e) => this.keys.delete(e.code));
    addEventListener('mousemove', (e) => { if (this.locked) { this.mx += e.movementX; this.my += e.movementY; } });
    addEventListener('mousedown', (e) => { if (!this.locked) return; this.buttons |= 1 << e.button; this.clicks.add(e.button); });
    addEventListener('mouseup', (e) => { this.buttons &= ~(1 << e.button); });
    addEventListener('wheel', (e) => { if (this.locked) this.wheel += Math.sign(e.deltaY); }, { passive: true });
    addEventListener('contextmenu', (e) => e.preventDefault());
    document.addEventListener('pointerlockchange', () => { this.locked = document.pointerLockElement === canvas; if (!this.locked) { this.keys.clear(); this.buttons = 0; } this.onLock?.(this.locked); });
    addEventListener('blur', () => { this.keys.clear(); this.buttons = 0; });
  }
  lock() { try { const p = this.canvas.requestPointerLock({ unadjustedMovement: true }); p?.catch?.(() => this.canvas.requestPointerLock()); } catch (e) { this.canvas.requestPointerLock(); } }
  unlock() { if (document.pointerLockElement) document.exitPointerLock(); }
  down(code) { return this.keys.has(code); }
  hit(code) { return this.pressed.has(code); }
  mouse(b) { return (this.buttons & (1 << b)) !== 0; }
  click(b) { return this.clicks.has(b); }
  endFrame() { this.pressed.clear(); this.clicks.clear(); this.mx = 0; this.my = 0; this.wheel = 0; }
}
