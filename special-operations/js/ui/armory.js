// The armoury: a box at the bottom of the screen with the weapon in your hands ("מחסן נשק"). Tap it and a list
// of every weapon opens - scroll it, tap one and it is in your hands (with full magazines); the one you hold is
// marked. On a computer the I key opens it. Taking a weapon you don't carry puts it in the place of the one in
// the same slot (the pistol for the pistol, a long gun for the long gun in your hands).
import { WEAPONS } from '../game/weapons.js';

const $ = (id) => document.getElementById(id);
const KIND = { rifle: 'רובה סער', dmr: 'רובה קלע', sniper: 'רובה צלפים', pistol: 'אקדח' };

export class Armory {
  constructor(G) {
    this.G = G; this.isOpen = false;
    const el = this.el = document.createElement('div'); el.id = 'armory';
    el.innerHTML = `<div class="ar-box"><div class="ar-head"><b>מחסן נשק</b><button class="ar-x" aria-label="סגור">✕</button></div><div class="ar-list"></div></div>`;
    document.body.appendChild(el);
    this.list = el.querySelector('.ar-list');
    // a tap on the dark around it closes it; a tap on a weapon takes it (a finger that scrolled the list takes nothing)
    let down = null;
    el.addEventListener('pointerdown', (e) => { e.stopPropagation(); down = { x: e.clientX, y: e.clientY, top: this.list.scrollTop }; });
    el.addEventListener('pointerup', (e) => {
      e.stopPropagation(); if (!down) return;
      const moved = Math.abs(e.clientY - down.y) > 10 || Math.abs(e.clientX - down.x) > 10 || Math.abs(this.list.scrollTop - down.top) > 4; down = null;
      if (moved) return;
      if (e.target === el || e.target.closest('.ar-x')) { this.close(); return; }
      const row = e.target.closest('.ar-row'); if (row) this.take(row.dataset.id);
    });
    // the list scrolls with the finger (the rest of the game catches every touch)
    this.list.addEventListener('touchmove', (e) => e.stopPropagation(), { passive: true });
    this.list.addEventListener('wheel', (e) => { e.stopPropagation(); }, { passive: true });
  }
  toggle() { this.isOpen ? this.close() : this.open(); }
  open() {
    const G = this.G, P = G.player;
    if (G.state !== 'playing' || P.vehicle || P.dead || P.downed) return;
    this.isOpen = true; G.armoryOpen = true; this.render(); this.el.classList.add('show');
    G.touch && (G.touch.aim = false); G.input.buttons &= ~1;
    if (!G.input.touch) G.input.unlock?.();
    G.audio.ui?.('select');
  }
  close() {
    if (!this.isOpen) return; const G = this.G;
    this.isOpen = false; G.armoryOpen = false; this.el.classList.remove('show');
    if (!G.input.touch && G.state === 'playing') G.input.lock?.();
  }
  render() {
    const P = this.G.player;
    this.list.innerHTML = Object.entries(WEAPONS).map(([id, W]) => {
      const a = P.ammo[id], has = P.inv.includes(id), cur = P.cur === id;
      const n = has && a ? `${a.mag}/${W.mag}` : `${W.mag}/${W.mag}`;
      return `<div class="ar-row${cur ? ' cur' : ''}" data-id="${id}"><span class="ar-n">${W.name}</span><span class="ar-k">${KIND[W.type] || ''}</span><span class="ar-a">${n}</span></div>`;
    }).join('');
    const c = this.list.querySelector('.cur'); if (c) this.list.scrollTop = Math.max(0, c.offsetTop - this.list.clientHeight / 2 + c.offsetHeight / 2);
  }
  // in your hands: one you carry is drawn; another one takes the place of the one in its slot, magazines full
  take(id) {
    const G = this.G, P = G.player, W = WEAPONS[id]; if (!W) return;
    if (!P.inv.includes(id)) {
      const pistol = W.type === 'pistol';
      let slot = P.inv.findIndex((x) => x === P.cur && (WEAPONS[x].type === 'pistol') === pistol);
      if (slot < 0) slot = P.inv.findIndex((x) => (WEAPONS[x].type === 'pistol') === pistol && x !== 'sniper');
      if (slot < 0) slot = P.inv.findIndex((x) => (WEAPONS[x].type === 'pistol') === pistol);
      if (slot < 0) { P.inv.push(id); } else P.inv[slot] = id;
      P.ammo[id] = { mag: W.mag, res: W.reserve };
    }
    P.equipNow?.(id);
    G.audio.mech?.('equip');
    this.close();
  }
  // the box at the bottom says what is in your hands
  update() {
    const b = this.btn || (this.btn = document.querySelector('#touch [data-a=depot]')); if (!b) return;
    const P = this.G.player, name = P.W ? (P.W.name || '') : '';
    if (name !== this._name) { this._name = name; b.innerHTML = `<small>מחסן נשק</small><span>${name}</span>`; }
    if (this.isOpen && (this.G.state !== 'playing' || P.vehicle || P.dead || P.downed)) this.close();
  }
}
