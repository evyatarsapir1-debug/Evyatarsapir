// A deliberate tap anywhere on the screen (a quick touch or click that barely moves - not a drag of the camera or the
// stick, and not a press on a button) - used to move a conversation on by one line.
export function onTap(cb) {
  let sx = 0, sy = 0, st = 0, ok = false;
  addEventListener('pointerdown', (e) => { ok = !e.target.closest?.('button, .choice, a, input, select, #touchUI, .stick, .act'); sx = e.clientX; sy = e.clientY; st = performance.now(); }, { capture: true, passive: true });
  addEventListener('pointerup', (e) => { if (!ok) return; ok = false; if (performance.now() - st > 450 || Math.hypot(e.clientX - sx, e.clientY - sy) > 14) return; cb(e); }, { capture: true, passive: true });
  addEventListener('keydown', (e) => { if ((e.code === 'Space' || e.code === 'Enter') && !e.repeat) cb(e); });
}
