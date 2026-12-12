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
      <button data-a="pause" class="t-s" style="left:12px;top:10px">❚❚</button>
      <button data-a="help" class="t-s" style="left:68px;top:10px">?</button>
      <button data-a="orders" class="t-p" style="left:124px;top:14px">פקודות</button>
      <button data-a="fire" class="t-big" style="right:16px;bottom:16px">ירי</button>
      <button data-a="aim" style="right:122px;bottom:14px">כוונת</button>
      <button data-a="reload" style="right:30px;bottom:122px">טעינה</button>
      <button data-a="prone" class="t-p" style="right:122px;bottom:94px">שכיבה</button>
      <button data-a="crouch" class="t-p" style="right:198px;bottom:14px">כריעה</button>
      <button data-a="jump" class="t-p" style="right:198px;bottom:62px">קפיצה</button>
      <button data-a="switch" class="t-p" style="right:198px;bottom:110px">החלף נשק</button>
      <button data-a="nade" class="t-p" style="right:30px;bottom:198px">רימון</button>
      <button data-a="use" class="t-use" style="right:276px;bottom:100px">פעולה</button>
      <button data-a="breath" class="t-scope" style="right:276px;bottom:14px">נשימה</button>
      <button data-a="zoom" class="t-p t-scope" style="right:362px;bottom:14px">זום</button>
      <button data-a="zup" class="t-s t-scope" style="right:362px;bottom:62px">+</button>
      <button data-a="zdn" class="t-s t-scope" style="right:414px;bottom:62px">−</button>`;
    document.body.appendChild(el);
    this.stick = { id: null, x: 0, y: 0 }; this.looks = new Map(); this.aim = false;
    const R = 62;   // stick radius in px
    el.addEventListener('pointerdown', (e) => {
      e.preventDefault();
      // the squad orders menu (under this layer) takes taps while it is open
      if (G.ordersOpen) { const o = document.elementsFromPoint(e.clientX, e.clientY).find((n) => n.parentElement?.id === 'orders'); if (o) { I.tap('Digit' + ([...o.parentElement.children].indexOf(o) + 1)); return; } }
      const b = e.target.closest('button');
      if (b) { this.button(b.dataset.a, true, e); if (b.dataset.a === 'fire') this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY }); return; }
      if (e.clientX < innerWidth * 0.42 && this.stick.id === null) {
        this.stick = { id: e.pointerId, x: e.clientX, y: e.clientY };
        const s = $('tStick'); s.style.left = e.clientX + 'px'; s.style.top = e.clientY + 'px'; s.classList.add('on');
      } else this.looks.set(e.pointerId, { x: e.clientX, y: e.clientY });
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
      if (L) { I.mx += (e.clientX - L.x) * LOOK; I.my += (e.clientY - L.y) * LOOK; L.x = e.clientX; L.y = e.clientY; }
    });
    const up = (e) => {
      if (e.pointerId === this.stick.id) { this.stick.id = null; I.joyX = I.joyY = 0; $('tStick').classList.remove('on'); $('tStick').firstElementChild.style.transform = ''; }
      this.looks.delete(e.pointerId);
      const b = this.held?.get(e.pointerId); if (b) { this.button(b, false, e); this.held.delete(e.pointerId); }
    };
    el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
    el.addEventListener('contextmenu', (e) => e.preventDefault());
    this.held = new Map();
  }
  button(a, down, e) {
    const G = this.G, I = this.I, P = G.player;
    if (down && e) this.held.set(e.pointerId, a);
    if (a === 'fire') { if (down) { I.buttons |= 1; I.clicks.add(0); } else I.buttons &= ~1; return; }
    if (a === 'breath') { if (down) I.keys.add('ShiftLeft'); else I.keys.delete('ShiftLeft'); return; }
    if (!down) return;
    G.audio.init?.();
    switch (a) {
      case 'aim': this.aim = !this.aim; break;
      case 'reload': I.tap('KeyR'); break;
      case 'jump': I.tap('Space'); break;
      case 'crouch': I.tap('KeyC'); break;
      case 'prone': I.tap('KeyZ'); break;
      case 'use': I.tap('KeyF'); break;
      case 'nade': I.tap('KeyG'); break;
      case 'orders': I.tap('KeyT'); break;
      case 'zoom': I.wheel += 1; break;
      case 'zup': I.tap('PageUp'); break;
      case 'zdn': I.tap('PageDown'); break;
      case 'switch': I.tap(P.inv.indexOf(P.cur) === 0 ? 'Digit2' : 'Digit1'); this.aim = false; break;
      case 'pause': this.aim = false; G.pause(true); break;
      case 'help': this.aim = false; G.showHowTo(true); break;
    }
  }
  // every frame: show the controls only while playing, keep the aim toggle and auto-run in step
  update() {
    if (!this.on) return;
    const G = this.G, I = this.I, P = G.player, playing = G.state === 'playing';
    this.el.classList.toggle('show', playing);
    if (!playing) { I.joyX = I.joyY = 0; this.stick.id = null; return; }
    if (P.reloadT > 0) this.aim = false;
    if (this.aim) I.buttons |= 4; else I.buttons &= ~4;
    // push the stick to the edge (forward) to run - unless aiming, where Shift means hold breath
    const run = !this.aim && I.joyY < -0.9 && Math.abs(I.joyX) < 0.5;
    if (run) I.keys.add('ShiftLeft'); else if (![...this.held.values()].includes('breath')) I.keys.delete('ShiftLeft');
    const W = P.W, scoped = this.aim && W && (W.type === 'sniper' || W.type === 'dmr');
    this.el.classList.toggle('scoped', !!scoped);
    this.el.querySelector('[data-a=aim]').classList.toggle('on', this.aim);
    this.el.querySelector('[data-a=use]').classList.toggle('hot', !!$('prompt').textContent.trim());
    this.el.querySelector('[data-a=orders]').style.display = G.commander || G.missionDef?.free ? '' : 'none';
  }
}
