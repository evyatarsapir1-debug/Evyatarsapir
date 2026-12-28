// On-screen controls for phones and tablets: a floating stick on the left half to move (push it to the edge to
// run), drag anywhere on the right half to look, and buttons for fire, aim, reload, stance, jump, use, weapon,
// and - when they apply - scope zoom, hold breath, zeroing and squad orders. They feed the same Input the
// keyboard and mouse do, so the game itself does not know the difference.
const $ = (id) => document.getElementById(id);
const LOOK = 1.7;     // look speed: radians per screen pixel are the mouse's times this

export class Touch {
  constructor(game) {
    const G = this.G = game, I = this.I = game.input;
    this.on = I.touch;
    document.body.classList.toggle('touch', this.on);
    if (!this.on) return;
    const el = this.el = document.createElement('div'); el.id = 'touch';
    el.innerHTML = `
      <div id="tStick"><i></i></div>
      <button data-a="pause" class="t-s" style="left:14px;top:12px">❚❚</button>
      <button data-a="orders" class="t-p t-noscope" style="left:70px;top:15px">פקודות</button>
      <button data-a="squads" class="t-p t-noscope" style="left:146px;top:15px">צוותים</button>
      <button data-a="zdn" class="t-s t-scope t-foot" style="left:70px;top:12px">−</button>
      <button data-a="zup" class="t-s t-scope t-foot" style="left:126px;top:12px">+</button>
      <button data-a="fire" class="t-big t-foot" style="right:16px;bottom:16px">ירי</button>
      <button data-a="reload" class="t-m t-foot" style="right:33px;bottom:124px">טעינה</button>
      <button data-a="nade" class="t-m t-foot" style="right:33px;bottom:196px">רימון</button>
      <button data-a="aim" class="t-m t-foot" style="right:122px;bottom:30px">כוונת</button>
      <button data-a="jump" class="t-m t-noscope t-foot" style="right:122px;bottom:124px">קפיצה</button>
      <button data-a="prone" class="t-m t-noscope t-foot" style="right:122px;bottom:196px">שכיבה</button>
      <button data-a="switch" class="t-m t-noscope t-foot" style="right:204px;bottom:30px">החלף<br>נשק</button>
      <button data-a="sout" class="t-m t-scope t-foot t-pm" style="right:204px;bottom:30px">−</button>
      <button data-a="sin" class="t-m t-scope t-foot t-pm" style="right:204px;bottom:110px">+</button>
      <button data-a="use" class="t-ctx t-noscope t-foot"></button>
      <button data-a="depot" class="t-depot t-noscope t-foot"><small>מחסן נשק</small><span></span></button>
      <button data-a="vmain" class="t-big t-veh" style="right:16px;bottom:16px">בלם</button>
      <button data-a="valt" class="t-m t-veh" style="right:122px;bottom:30px">צופר</button>
      <button data-a="vcam" class="t-m t-veh" style="right:33px;bottom:124px">מצלמה</button>
      <button data-a="vexit" class="t-m t-veh" style="right:33px;bottom:196px">יציאה</button>
      <button data-a="vextra" class="t-m t-veh" style="right:122px;bottom:124px">סירנה</button>`;
    document.body.appendChild(el);
    this.stick = { id: null, x: 0, y: 0 }; this.looks = new Map(); this.aim = false;
    const R = 62;   // stick radius in px
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      // the squad orders menu (under this layer) takes taps while it is open
      if (G.ordersOpen) { const items = [...document.querySelectorAll('#orders > div')], o = items.findIndex((n) => { const r = n.getBoundingClientRect(); return e.clientX >= r.left - 4 && e.clientX <= r.right + 4 && e.clientY >= r.top - 4 && e.clientY <= r.bottom + 4; });
        if (o >= 0) { I.tap('Digit' + (o + 1)); G.audio.ui?.('select'); return; } }
      const b = e.target.closest('button');
      if (b) { this.button(b.dataset.a, true, e); if (b.dataset.a === 'fire') this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY, btn: true }); return; }
      if (e.clientX < innerWidth * 0.42 && this.stick.id === null) {
        this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
        const s = $('tStick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on');
      } else {
        this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
        // a second finger on the view: pinch to zoom
        const fingers = [...this.looks.entries()].filter(([, l]) => !l.btn);
        if (fingers.length === 2) { const [a, b2] = fingers; this.pinch = { a: a[0], b: b2[0], d0: Math.hypot(a[1].x - b2[1].x, a[1].y - b2[1].y) || 1, z0: G.zoomNow() }; }
      }
      try { el.setPointerCapture(e.pointerId); } catch {}
    });
    el.addEventListener('pointermove', (e) => {
      if (e.pointerId === this.stick.id) {
        let dx = e.clientX - this.stick.x, dy = e.clientY - this.stick.y; const d = Math.hypot(dx, dy);
        if (d > R) { dx *= R / d; dy *= R / d; }
        I.joyX = dx / R; I.joyY = dy / R;
        $('tStick').firstElementChild.style.transform = `translate(${dx}px,${dy}px)`;
      }
      const L = this.looks.get(e.pointerId);
      const pin = this.pinch && (e.pointerId === this.pinch.a || e.pointerId === this.pinch.b);
      if (L && pin) {
        L.x = e.clientX; L.y = e.clientY; const A = this.looks.get(this.pinch.a), B = this.looks.get(this.pinch.b);
        if (A && B) G.setZoom(this.pinch.z0 * Math.hypot(A.x - B.x, A.y - B.y) / this.pinch.d0);
      } else if (L) { I.mx += (e.clientX - L.x) * LOOK; I.my += (e.clientY - L.y) * LOOK; L.x = e.clientX; L.y = e.clientY; }
    });
    const up = (e) => {
      if (e.pointerId === this.stick.id) { this.stick.id = null; I.joyX = I.joyY = 0; $('tStick').classList.remove('on'); $('tStick').firstElementChild.style.transform = ''; }
      this.looks.delete(e.pointerId);
      if (this.pinch && (e.pointerId === this.pinch.a || e.pointerId === this.pinch.b)) this.pinch = null;
      const b = this.held?.get(e.pointerId); if (b) { this.button(b, false, e); this.held.delete(e.pointerId); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    // never a stuck stick or button: when the last finger leaves the screen (or the page loses focus, or the pointer
    // is lost without its 'up' - a system gesture, an overlay), everything is let go
    const releaseAll = () => {
      this.stick.id = null; I.joyX = I.joyY = 0; $('tStick').classList.remove('on'); $('tStick').firstElementChild.style.transform = '';
      this.looks.clear(); this.pinch = null;
      for (const [id, b] of [...this.held]) { this.button(b, false); this.held.delete(id); }
      I.buttons &= ~1; const V = G.vehicles; if (V?.btn) { V.btn.gas = V.btn.brake = V.btn.up = V.btn.down = false; }
    };
    this.releaseAll = releaseAll;
    document.addEventListener('touchend', (e) => { if (!e.touches.length) releaseAll(); }, { capture: true, passive: true });
    document.addEventListener('touchcancel', (e) => { if (!e.touches.length) releaseAll(); }, { capture: true, passive: true });
    el.addEventListener('lostpointercapture', (e) => { if (e.pointerId === this.stick.id) up(e); });
    addEventListener('blur', releaseAll); document.addEventListener('visibilitychange', () => { if (document.hidden) releaseAll(); });
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.held = new Map();
  }
  button(a, down, e) {
    const G = this.G, I = this.I, P = G.player;
    if (down && e) this.held.set(e.pointerId, a);
    if (a === 'fire') { if (down) { I.buttons |= 1; I.clicks.add(0); } else I.buttons &= ~1; return; }
    if (a === 'breath') { if (down) I.keys.add('ShiftLeft'); else I.keys.delete('ShiftLeft'); return; }
    // vehicle controls: the big button and the one beside it are held (brake / climb / throttle), or tapped (horn)
    if (a === 'vmain' || a === 'valt') {   // car: gas (big) + brake beside it, held
      const V = G.vehicles, kind = V.cur?.kind, key = a === 'vmain' ? (kind === 'car' ? 'gas' : 'up') : (kind === 'car' ? 'brake' : 'down');
      if (key) V.btn[key] = down; else if (down) I.tap('KeyH');
      if (down) G.audio.ui?.('btn'); return;
    }
    if (!down) return;
    G.audio.init?.();
    if (['aim', 'orders', 'squads', 'pause', 'use', 'sin', 'sout', 'zup', 'zdn', 'vcam', 'vexit', 'vextra', 'switch'].includes(a)) G.audio.ui?.(a === 'aim' || a === 'vcam' ? 'toggle' : 'btn');
    switch (a) {
      case 'vcam': I.tap('KeyV'); break;
      case 'vexit': I.tap('KeyF'); break;
      case 'vextra': I.tap(G.vehicles.cur?.D.siren ? 'KeyL' : 'KeyH'); break;   // siren on the police car, the horn on the others
      case 'aim': this.aim = !this.aim; break;
      case 'reload': I.tap('KeyR'); break;
      case 'jump': I.tap('Space'); break;
      case 'prone': I.tap('KeyZ'); break;
      case 'use': I.tap('KeyF'); break;
      case 'nade': I.tap('KeyG'); break;
      case 'orders': I.tap('KeyT'); break;
      case 'squads': I.tap('KeyY'); break;
      case 'sin': I.tap('Equal'); break;     // scope closer
      case 'sout': I.tap('Minus'); break;    // scope further
      case 'zup': I.tap('PageUp'); break;
      case 'zdn': I.tap('PageDown'); break;
      case 'switch': I.tap('KeyX'); this.aim = false; break;
      case 'pause': this.aim = false; G.pause(true); break;
      case 'depot': this.aim = false; G.armory?.toggle(); break;   // the armoury list
    }
  }
  // every frame: show the controls only while playing, keep the aim toggle and auto-run in step
  update() {
    this.G.armory?.update();
    if (!this.on) return;
    const G = this.G, I = this.I, P = G.player, playing = G.state === 'playing';
    this.el.classList.toggle('show', playing);
    if (!playing) { if (this.stick.id !== null || this.held.size || I.joyX || I.joyY) this.releaseAll?.(); return; }
    // in a vehicle: the driving / flying buttons replace the weapon ones
    const V = G.vehicles, veh = V?.cur;
    this.el.classList.toggle('veh', !!veh);
    if (veh) {
      this.aim = false; I.buttons &= ~4; I.keys.delete('ShiftLeft');
      const L = { car: ['גז', 'בלם<br>אחורה', veh.D.siren ? 'סירנה' : 'צופר'], heli: ['למעלה', 'למטה', ''], plane: ['מצערת<br>+', 'מצערת<br>−', ''] }[veh.kind], key = veh.type;
      if (this.vkind !== key) { this.vkind = key; const q = (n) => this.el.querySelector(`[data-a=${n}]`); q('vmain').innerHTML = L[0]; q('valt').innerHTML = L[1]; q('vextra').innerHTML = L[2]; q('vextra').style.display = L[2] ? '' : 'none'; }
      this.el.querySelector('[data-a=vextra]').classList.toggle('on', !!veh.siren);
      this.el.classList.toggle('pass', !!V.pSeat);
      this.el.querySelector('[data-a=orders]').style.display = (G.commander || G.missionDef?.free) ? '' : 'none';
      return;
    }
    if (this.vkind) { this.vkind = null; V.btn.up = V.btn.down = V.btn.brake = V.btn.gas = false; }
    if (P.reloadT > 0) this.aim = false;
    // the sight only with the aim button; firing from the hip stays from the hip. Drag the fire button to aim while you shoot
    if (this.aim) I.buttons |= 4; else I.buttons &= ~4;
    // push the stick to the edge (forward) to run - unless aiming, where Shift means hold breath
    const run = !this.aim && !(I.buttons & 1) && I.joyY < -0.9 && Math.abs(I.joyX) < 0.5;
    if (run) I.keys.add('ShiftLeft'); else if (![...this.held.values()].includes('breath')) I.keys.delete('ShiftLeft');
    const W = P.W, scoped = this.aim && W && (W.type === 'sniper' || W.type === 'dmr');
    this.el.classList.toggle('scoped', !!scoped);
    this.el.querySelector('[data-a=aim]').classList.toggle('on', this.aim);
    // one clear button in the middle, only when there is something to do here - and it says exactly what
    const pt = $('prompt').textContent.replace(/^\s*(פעולה|F)\s*/, '').replace(/\s*\(.*?\)\s*/g, ' ').trim(), ub = this.el.querySelector('[data-a=use]');
    if (pt !== this._pt) {
      this._pt = pt; ub.classList.toggle('show', !!pt);
      const heli = /מסוק|הטס/.test(pt), car = /היכנס|נהג ב|עלה ל|הטס/.test(pt);
      const m = pt.match(/דבר עם (\S+)/), sq = pt.match(/צרף את חוליית (\S+)/);
      ub.textContent = !pt ? '' : car ? (heli ? '🚁 עלייה למסוק' : /מטוס/.test(pt) ? '✈️ עלייה למטוס' : '🚙 כניסה לרכב') : m ? `💬 דבר עם ${m[1]}` : sq ? `➕ צרף את חוליית ${sq[1]}` : /שחרר/.test(pt) ? '🔓 שחרר חטופים' : pt.length > 22 ? pt.slice(0, 21) + '…' : pt;
    }
    this.el.querySelector('[data-a=orders]').style.display = (G.commander || G.missionDef?.free) && !scoped ? '' : 'none';
  }
}
