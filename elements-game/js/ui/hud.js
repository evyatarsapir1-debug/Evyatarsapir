// The interface: HUD (health / energy / stamina, element selector, ability hotbar with cooldowns, crosshair, compass
// with quest marker, minimap, quest tracker, interaction prompt, toasts, banners, subtitles, combo / damage popups)
// and the pause menu (world map, quests & journal, skill tree with equip slots, inventory, companions, settings, saves).
import * as THREE from 'three';
import { ELEMENTS, ORDER, ABILITIES, XP_CURVE, COMBOS, MAX_LEVEL, MODES, ROLES, TRIALS, SPECIAL_OF, BASIC_OF, GRAND_OF } from '../elements/defs.js';
import { ITEMS } from '../game/quests.js';
import { PLACES, WORLD_HALF } from '../world/layout.js';

const $ = (s) => document.querySelector(s);
const ICON = { zone: '◌', grip: '✋', shards: '⟋', pull: '🧲', projectile: '➶', shield: '◍', wall: '▥', heal: '✚', toggle: '❄', cone: '◥', dash: '»', aoe: '◎', bolt: 'ϟ', pillar: '▲', storm: '🌀', passive: '✧' };
const KEYS = ROLES.map((r) => r.key);

export class HUD {
  constructor(game) {
    this.game = game; this.root = $('#hud'); this.t = 0;
    this.mm = $('#minimap').getContext('2d');
    this._mapImage();
    this._compass();
    $('#menuClose').onclick = () => game.closeMenu();
    $('#menuBtn').onclick = () => game.openMenu('map');
    // the bison: call it, then give it orders
    const bb = $('#btnBison'); bb.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); game.audio.start(); this.bisonButton(); });
    document.querySelectorAll('#bisonCmds [data-c]').forEach((b) => b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); game.bison?.command(b.dataset.c); this.bisonPanel(false); }));
    addEventListener('keydown', (e) => { if (!this.bisonOpen) return; const k = { Digit1: 'come', Digit2: 'wait', Digit3: 'follow', Digit4: 'leave', Digit5: 'dismount', KeyE: 'dismount' }[e.code]; if (k) { game.bison?.command(k); this.bisonPanel(false); } else if (e.code === 'KeyB' || e.code === 'Escape') this.bisonPanel(false); });
    document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => this.tab(b.dataset.t));
  }
  show(on) { this.root.classList.toggle('show', on); }
  bisonButton() {
    const B = this.game.bison; if (!B || this.game.state.phase !== 'playing' || this.game.dialogue?.active) return;
    if (!B.present) { B.summon(); return; }
    this.bisonPanel(!this.bisonOpen);
  }
  bisonPanel(on) {
    const g = this.game, P = $('#bisonCmds'); if (on === !!this.bisonOpen) return; this.bisonOpen = on; P.classList.toggle('show', on);
    if (on) { const m = g.bison.mode; P.querySelectorAll('[data-c]').forEach((b) => b.classList.toggle('on', b.dataset.c === m || (b.dataset.c === 'follow' && m === 'ride'))); P.querySelector('.bs').textContent = g.bison.modeLabel(); P.querySelector('[data-c=dismount]').style.display = g.player.mount ? '' : 'none'; P.querySelector('[data-c=dismount]').textContent = g.bison.air ? 'קפוץ/י מהביזון' : 'רד/י מהביזון'; if (!g.input.isTouch) { g.uiBlocking = true; document.exitPointerLock?.(); } }
    else if (!g.input.isTouch && g.uiBlocking && !$('#menu').classList.contains('show')) { g.uiBlocking = false; g.input.requestLock?.(); }
  }
  // ---------- map picture (shaded relief of the real terrain) ----------
  _mapImage() {
    const S = 512, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S), T = this.game.terrain;
    const R = 360;   // the map shows ±360 m
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = -R + (i / S) * 2 * R, z = -R + (j / S) * 2 * R, h = T.heightAt(x, z), hx = T.heightAt(x + 2, z), hz = T.heightAt(x, z + 2);
      const shade = Math.max(0.35, Math.min(1.3, 1 + (h - hx) * 0.25 + (h - hz) * 0.25));
      let col;
      const w = T.waterAt(x, z);
      if (w !== null) col = [40, 90, 120].map((v, k) => v + Math.max(-30, (h - w)) * [6, 6, 4][k]);
      else if (h < 1.6) col = [190, 176, 140];
      else if (h > 60) col = [200, 200, 205];
      else { const n = T.normalAt(x, z); col = n.y < 0.8 ? [118, 110, 98] : [86 + h * 0.6, 112 + h * 0.3, 60]; }
      const k = (j * S + i) * 4; img.data[k] = col[0] * shade; img.data[k + 1] = col[1] * shade; img.data[k + 2] = col[2] * shade; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    // paths and places
    g.strokeStyle = 'rgba(150,120,80,0.8)'; g.lineWidth = 2;
    const P = (x, z) => [(x + R) / (2 * R) * S, (z + R) / (2 * R) * S];
    for (const p of (this.game.layout.PATHS)) { g.beginPath(); p.forEach(([x, z], i) => { const [a, b] = P(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); }
    this.mapCanvas = c; this.mapR = R; this.mapS = S; this.P = P;
  }
  _compass() {
    const strip = $('#compassStrip'), dirs = [['N', 0], ['NE', 45], ['E', 90], ['SE', 135], ['S', 180], ['SW', 225], ['W', 270], ['NW', 315]];
    const W = 1440; let html = '';
    for (let rep = -1; rep <= 1; rep++) for (const [n, d] of dirs) html += `<span class="${n.length === 1 ? 'c' : ''}" style="left:${(d + rep * 360) * (W / 360)}px">${n === 'N' ? 'צ' : n === 'S' ? 'ד' : n === 'E' ? 'מז' : n === 'W' ? 'מע' : '·'}</span>`;
    strip.innerHTML = html; this.cw = W;
  }
  // ---------- hud elements ----------
  elementChanged() { this._els(); this._hot(true); this._modeChip(); this.spellsChanged?.(); }
  modeChanged() { this._hot(true); this._modeChip(true); }
  _els() {
    const P = this.game.progress, el = $('#elements');
    el.innerHTML = ORDER.filter((e) => P.el[e].learned).map((e, i) => `<div class="${P.active === e ? 'on' : ''}" style="--c:${ELEMENTS[e].color}" title="${ELEMENTS[e].he}">${ELEMENTS[e].glyph}<span class="n">${i + 1}</span><span class="m">${MODES[e][P.mode[e]].glyph}</span></div>`).join('');
  }
  _modeChip(flash) {
    const P = this.game.progress, e = P.active, m = P.activeMode, M = MODES[e][m], el = $('#modeChip');
    el.style.setProperty('--c', ELEMENTS[e].color);
    el.innerHTML = `<span class="mg">${M.glyph}</span><span>${ELEMENTS[e].he} · ${m === 'combat' ? 'מצב לחימה' : 'מצב מיוחד: ' + M.he}</span><b>${this.game.input.isTouch ? '' : 'X'}</b>`;
    el.classList.toggle('special', m === 'special');
    if (flash) { el.animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.18)', offset: 0.3 }, { transform: 'scale(1)' }], { duration: 450 }); }
    this._els();
  }
  _hot(force) {
    const P = this.game.progress, pl = this.game.player, key = P.active + P.activeMode + P.loadout().join() + Object.keys(P.known).length + (pl.flying ? 'f' : '') + (pl.grip ? 'g' : '') + (pl.shards?.length || 0);
    if (force || key !== this._hotKey) {
      this._hotKey = key;
      const mk = P.active + P.activeMode; if (mk !== this._modeKey) { this._modeKey = mk; this._modeChip(!force); }
      $('#hotbar').innerHTML = ROLES.map((R, i) => {
        const id = P.slotAbility(i), A = id && ABILITIES[id];
        let nm = A ? A.he : '—';
        if (id === 'flight' && pl.flying) nm = 'נחיתה'; if (id === 'bloodbend' && pl.grip) nm = 'שחרור'; if (id === 'metal_shards' && pl.shards?.length) nm = `שגר (${pl.shards.length})`;
        return `<div class="slot ${A ? 'c-' + A.el : 'empty'} r-${R.id}" data-i="${i}"><span class="k">${this.game.input.isTouch ? '' : R.key}</span><span class="role">${R.he}</span><span class="ic">${A ? ICON[A.kind] || '✦' : ''}</span><span class="nm">${nm}</span><div class="cd" style="transform:scaleY(0)"></div><span class="cdt"></span></div>`;
      }).join('');
      this.slotEls = [...document.querySelectorAll('#hotbar .slot')];
    }
    this.slotEls.forEach((s, i) => {
      const id = P.slotAbility(i); if (!id) return; const A = ABILITIES[id], cd = pl.cds[id] || 0;
      s.querySelector('.cd').style.transform = `scaleY(${cd > 0 ? Math.min(1, cd / A.cd) : 0})`; s.querySelector('.cdt').textContent = cd > 0.5 ? Math.ceil(cd) : '';
      s.classList.toggle('low', pl.energy < P.cost(id));
    });
  }
  // ---------- the spell bar (bottom centre): every spell you have, pick one, it is what the click casts ----------
  spellsChanged() { this._barKey = null; this._bar(); }
  comboStep(n) { $('#btnPower').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(0.9)' }, { transform: 'scale(1)' }], { duration: 180 });   // no forced page layout (that stalled every press)
    if (n === 4) this.game.cam.shake = Math.max(this.game.cam.shake, 0.15); }
  // the great power's button, above the special one: made here, filled as the element changes
  _grandBtn(hold) { const b = document.createElement('button'); b.id = 'btnGrand'; b.className = 'act sp2 gr'; b.style.display = 'none'; b.innerHTML = '<span class="ai"></span><span class="al"></span><span class="ak">B</span><span class="cd"></span>'; $('#btnSpecial').before(b); hold(b, 'grand'); return b; }
  grandCool(ms) { const b = $('#btnGrand'); b?.querySelector('.cd').animate([{ transform: 'scaleY(1)' }, { transform: 'scaleY(0)' }], { duration: ms }); b?.animate([{ transform: 'scale(1)' }, { transform: 'scale(0.88)' }, { transform: 'scale(1)' }], { duration: 220 }); }
  pulseAvatar() { $('#btnAvatar').animate?.([{ transform: 'scale(1)' }, { transform: 'scale(1.2)', offset: 0.4 }, { transform: 'scale(1)' }], { duration: 600 }); }
  // the glider button is a three-way switch: swipe left = draw it as a staff to fight with, swipe right = spread the
  // wings and fly, a plain tap (the middle) = fold it and put it away on the back. The icon follows the finger.
  _gliderSwitch(T) {
    const b = $('#btnGlider'), ic = b.querySelector('.ai'), lb = b.querySelector('.al'); let x0 = null, id = null;
    const pick = (dx) => dx < -18 ? 'staff' : dx > 18 ? 'open' : 'back';
    const NAME = { staff: 'מקל', open: 'פתוח', back: 'לגב' };
    b.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.game.audio.start(); const pl = this.game.player; if (pl?.mount) { pl.bisonRun = !pl.bisonRun; this._btnKey = null; return; }   /* on the bison this is the run button: tap = faster, tap again = back */ x0 = e.clientX; id = e.pointerId; try { b.setPointerCapture(id); } catch (_) {} b.classList.add('drag'); });
    b.addEventListener('pointermove', (e) => { if (x0 === null || e.pointerId !== id) return; const dx = e.clientX - x0; ic.style.transform = `translateX(${Math.max(-18, Math.min(18, dx))}px)`; lb.textContent = NAME[pick(dx)]; });
    const end = (e, ok) => { if (x0 === null || e.pointerId !== id) return; const dx = e.clientX - x0; x0 = null; ic.style.transform = ''; b.classList.remove('drag'); this._btnKey = null; if (ok) T.gliderMode = pick(dx); };
    b.addEventListener('pointerup', (e) => end(e, true)); b.addEventListener('pointercancel', (e) => end(e, false));
  }
  _bar() {
    const P = this.game.progress, pl = this.game.player, av = this.game.avatar;
    const SP = { air_blast: '🌬', wind_dash: '»', air_orb: '◯', flight: '🕊', wind_shield: '◍', cyclone: '🌪', water_whip: '〰', water_shield: '◍', ice_spear: '❄', mend: '✚', tide_step: '»', ice_wall: '▥', healing_tide: '✚', heal_zone: '◌', ice_path: '❅', tidal_wave: '🌊', bloodbend: '✋', fireball: '🔥', flame_dash: '»', fire_wave: '◥', heat_shield: '◍', lightning: 'ϟ', fire_wall: '▥', flame_ring: '◎', thunderstrike: '⚡', storm_call: '⛈', rock_throw: '🪨', stone_wall: '▥', rock_wave: '⛰', earth_step: '»', earth_pillar: '▲', metal_shards: '⟋', stone_armor: '◍', metal_pull: '🧲', quake: '◎', metal_shield: '🛡', metal_forge: '▦', lava_burst: '🌋' };
    if (!this._actInit) { this._actInit = true; const T = this.game.input.touch; const hold = (el, k) => el.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.game.audio.start(); T[k] = true; }); hold($('#btnPower'), 'cast0'); { const ib = $('#btnIce'); if (ib) hold(ib, 'ice'); } this._grandBtn(hold); { const pb = $('#btnPower'), dn = () => { T.cast0Held = true; }, up = () => { T.cast0Held = false; }; pb.addEventListener('pointerdown', dn); for (const ev of ['pointerup', 'pointercancel', 'pointerleave', 'lostpointercapture']) pb.addEventListener(ev, up); } hold($('#btnSpecial'), 'cast4'); hold($('#btnAir4'), 'cast3'); { const wb = $('#btnAir4'); wb.addEventListener('pointerdown', (e) => { T.cast3Held = true; try { wb.setPointerCapture?.(e.pointerId); } catch (_) {} }); for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) wb.addEventListener(ev, () => { T.cast3Held = false; }); } hold($('#btnAirB'), 'cast5'); hold($('#btnFly'), 'fly'); hold($('#btnAvatar'), 'avatar'); hold($('#btnSphere'), 'sphere'); hold($('#btnElement'), 'element'); this._gliderSwitch(T);
      // the shield stays up while its button is held
      const sb = $('#btnShield'); sb.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); this.game.audio.start(); T.shield = true; try { sb.setPointerCapture(e.pointerId); } catch (_) {} });
      for (const ev of ['pointerup', 'pointercancel', 'lostpointercapture']) sb.addEventListener(ev, () => { T.shield = false; }); }
    // the buttons are rewritten only when something they show has changed (no per-frame DOM work)
    const now = performance.now(), live = pl.lastPower && now - pl.lastPower < 1300, combo = live ? pl.combo : 0;
    const pid = BASIC_OF[P.active], sid = SPECIAL_OF[P.active];
    const ride = !!pl.mount; if (!ride) pl.bisonRun = false;
    const airC = P.airCombat(), glOK = P.gliderOK();   // the air buttons stay put in flight
    const key = [P.active, airC ? 1 : 0, P.waterCombat() ? 1 : 0, glOK ? 1 : 0, ride ? (pl.bisonRun ? 2 : 1) : 0, sid, pl.flying ? 1 : 0, combo, av ? Math.round(av.charge) : 0, av?.active ? 1 : 0, av ? Math.ceil(av.cool) : 0, pl.glider?.state || '', av?.available ? 1 : 0, av?.called ? 1 : 0, Math.ceil(pl.iceCd || 0)].join('|');
    if (key !== this._btnKey) {
      this._btnKey = key;
    const setBtn = (el, id) => { const A = id && ABILITIES[id]; el.style.setProperty('--c', A ? ELEMENTS[A.el].color : '#888'); el.querySelector('.ai').textContent = A ? (SP[id] || (id === 'avatar_burst' ? '✺' : ICON[A.kind]) || '✦') : '🔒'; el.classList.toggle('locked', !A); el.querySelector('.cd').style.transform = 'scaleY(0)'; el.title = A ? A.he : ''; };
      setBtn($('#btnPower'), pid); setBtn($('#btnSpecial'), sid);
      $('#btnPower').querySelectorAll('.dots i').forEach((d, i) => d.classList.toggle('on', i < combo));
      $('#btnPower .al').textContent = combo === 3 ? 'חזק!' : 'כוח'; $('#btnPower .cd').style.transform = 'scaleY(0)'; $('#btnPower').classList.remove('locked');
      $('#btnSpecial .al').textContent = sid === 'flight' && pl.flying ? 'נחיתה' : sid === 'avatar_burst' ? 'מכת אווטאר' : sid && ABILITIES[sid] ? ABILITIES[sid].he : 'מיוחד';
      { // air bending in combat mode: the four buttons are the four air powers
        const wC = P.waterCombat() && !ride, b4 = $('#btnAir4'), bb = $('#btnAirB'), gl = $('#btnGlider'); if (b4) { b4.style.display = airC || wC ? '' : 'none'; b4.classList.toggle('wt', wC); } if (bb) { bb.style.display = wC ? '' : 'none'; bb.classList.toggle('wt', wC); }   /* (the Wind Blades button is gone) */ if (gl) gl.style.display = glOK || ride ? '' : 'none';
        if (wC) { setBtn($('#btnPower'), 'water_whip'); $('#btnPower .ai').textContent = '🌊'; $('#btnPower .al').textContent = combo === 2 ? 'זרם!' : combo === 3 ? 'מזרקות!' : 'מים';
          if (b4) { setBtn(b4, 'water_whip'); b4.querySelector('.ai').textContent = '🌀'; b4.querySelector('.al').textContent = 'מערבולת'; }
          if (bb) { setBtn(bb, 'water_whip'); bb.querySelector('.ai').textContent = '🌊'; bb.querySelector('.al').textContent = 'גל גאות'; } }
        if (airC) { setBtn($('#btnPower'), 'air_push'); setBtn($('#btnSpecial'), 'air_vortex'); if (b4) setBtn(b4, 'air_wave'); 
          $('#btnPower .ai').textContent = '💨'; $('#btnPower .al').textContent = 'הדיפה'; $('#btnSpecial .ai').textContent = '🌪'; $('#btnSpecial .al').textContent = 'מערבולת'; if (b4) b4.querySelector('.ai').textContent = '🌊'; if (bb) bb.querySelector('.ai').textContent = '〰'; } }
      { // the great power of the element in hand
        const gb2 = $('#btnGrand'), gid = GRAND_OF[P.active], gs2 = pl.glider?.state, show = !!P.el[P.active]?.learned && !ride && !(P.active === 'air' && P.calm !== false) && !(gs2 === 'open' || gs2 === 'draw' || gs2 === 'staff' || gs2 === 'unfold');
        const gsI = pl.glider?.state, iceOn = P.active === 'water' && !!P.el.water?.learned && !ride && !(gsI === 'open' || gsI === 'draw' || gsI === 'staff' || gsI === 'unfold'), ib = $('#btnIce');
        if (ib) { ib.style.display = iceOn ? '' : 'none'; ib.classList.toggle('locked', iceOn && (pl.iceCd || 0) > 0); ib.querySelector('.cd').style.transform = `scaleY(${Math.min(1, (pl.iceCd || 0) / 2.5)})`; }
        if (gb2) { gb2.style.display = show ? '' : 'none'; gb2.classList.toggle('air', airC || iceOn); if (show) { setBtn(gb2, gid); gb2.querySelector('.ai').textContent = { air: '🌪', water: '🐙', fire: '🐉', earth: '⛰' }[P.active]; gb2.querySelector('.al').textContent = { air: 'טורנדו', water: 'זרועות', fire: 'נחש אש', earth: 'מכת הר' }[P.active]; } } }
      { // flight on its own button, first in the bottom row, for every element (on the bison the run button takes the place)
        const fb = $('#btnFly'), show = !!P.el.air?.learned && !ride;
        if (fb) { fb.style.display = show ? '' : 'none'; if (show) { setBtn(fb, 'flight'); fb.querySelector('.ai').textContent = pl.flying ? '⬇' : '🕊'; fb.querySelector('.al').textContent = pl.flying ? 'נחיתה' : 'תעופה'; } } }
      const gs = pl.glider?.state, gOpen = gs === 'open' || gs === 'draw' || gs === 'staff' || gs === 'unfold';
      if (gOpen) { $('#btnPower').style.setProperty('--c', '#e8b45a'); $('#btnPower .ai').textContent = '🪁'; $('#btnSpecial').style.setProperty('--c', '#e8b45a'); $('#btnSpecial .ai').textContent = '↻'; $('#btnSpecial .al').textContent = 'התחמקות'; $('#btnSpecial').classList.remove('locked'); }
      // air's own Special slot was flight - it has its own button, so it is not shown twice
      $('#actBtns').classList.toggle('gopen', gOpen);
      if (sid === 'flight' && !airC && !gOpen) $('#btnSpecial').style.display = 'none'; else if ($('#btnSpecial').style.display === 'none') $('#btnSpecial').style.display = '';
      const gb = $('#btnGlider'); if (gb) { gb.classList.toggle('on', gOpen); const gm = pl.glider?.mode || 'back'; if (!gb.classList.contains('drag')) gb.querySelector('.al').textContent = gm === 'staff' ? 'מקל' : gm === 'open' ? 'פתוח' : 'דאון'; gb.querySelectorAll('.sw i').forEach((d) => d.classList.toggle('on', d.dataset.m === gm));
        gb.classList.toggle('run', ride); gb.querySelector('.ai').textContent = ride ? '⏩' : '🪁'; if (ride) { gb.classList.toggle('on', !!pl.bisonRun); gb.querySelector('.al').textContent = 'ריצה'; } }
      if (av) { const b0 = $('#btnAvatar'), aw = av.available; if (b0.style.display !== (aw ? '' : 'none')) b0.style.display = aw ? '' : 'none'; const cl = !av.active && av.called; b0.classList.toggle('call', cl);
        let hn = this._avHint; if (!hn && cl) { hn = this._avHint = document.createElement('div'); hn.id = 'avHint'; hn.textContent = 'לחץ/י כאן — מצב אווטאר! ⬇'; document.body.appendChild(hn); }
        if (hn) { hn.style.display = cl ? '' : 'none'; if (cl) { const r = b0.getBoundingClientRect(); hn.style.left = (r.left + r.width / 2) + 'px'; hn.style.top = (r.top - 12) + 'px'; } } }
      if (av) { const b = $('#btnAvatar'), ch = av.charge / 100, ready = !av.active && (av.cool <= 0 || av.called); b.querySelector('.ring').style.background = `conic-gradient(${av.active ? '#7fd0ff' : ready ? '#5aa8ff' : '#55606e'} ${ch * 360}deg, rgba(255,255,255,0.08) 0)`; b.classList.toggle('on', av.active); b.classList.toggle('ready', ready); b.classList.toggle('locked', !av.active && !ready); b.querySelector('.al').textContent = av.active ? 'יציאה' : ready ? 'אווטאר' : `${Math.ceil(av.cool)}ש׳`; }
    }
    const G = this.game.guard;
    if (G) {
      const P2 = this.game.progress, els = ['air', 'fire', 'earth', 'water'].filter((e) => P2.el[e].learned).length;
      const avOn = !!this.game.avatar?.active;
      const airC2 = false;   // the air ball stays the shield in air mode too
      const gk = [P2.active, airC2 ? 1 : 0, G.shield && !G.shield.out ? 1 : 0, G.orb ? 1 : 0, Math.ceil(G.orbCd), els, avOn].join('|');
      if (gk !== this._guardKey) {
        this._guardKey = gk;
        const sb = $('#btnShield'), c = ELEMENTS[P2.active].color;
        sb.style.setProperty('--c', c); sb.querySelector('.ai').textContent = { air: '🌀', fire: '🔥', earth: '🪨', water: '🧊' }[P2.active]; sb.classList.toggle('on', !!(G.shield && !G.shield.out));
        sb.querySelector('.al').textContent = { air: 'כדור אוויר', fire: 'כדור אש', earth: 'קיר אדמה', water: 'קיר קרח' }[P2.active];
        if (airC2) { sb.querySelector('.al').textContent = 'מערבולת'; sb.querySelector('.ai').textContent = '🌪'; }
        $('#btnSphere').style.display = avOn ? '' : 'none';   // the Element Sphere is a power of the Avatar State only
        const ob = $('#btnSphere'), ready = !G.orb && G.orbCd <= 0, fr = G.orb ? 1 : 1 - G.orbCd / 4;
        ob.querySelector('.ring').style.background = `conic-gradient(${G.orb ? '#ffe9a0' : ready ? '#e8c77a' : '#55606e'} ${fr * 360}deg, rgba(255,255,255,0.08) 0)`;
        ob.classList.toggle('on', !!G.orb); ob.classList.toggle('ready', ready); ob.classList.toggle('locked', !G.orb && !ready);
        ob.querySelector('.al').textContent = G.orb ? 'הורדה' : ready ? 'יסודות' : `${Math.ceil(G.orbCd)}ש׳`;
        ob.querySelector('.ai').textContent = els >= 4 ? '✺' : '◉'; ob.title = `כדור היסודות (${els}/4)`;
      }
    }
    const vk = Math.round(pl.hp) + '|' + Math.round(pl.energy);
    if (vk !== this._vitKey) { this._vitKey = vk; $('#spellbar .sb-hp').style.setProperty('--w', (pl.hp / pl.maxHp * 100) + '%'); $('#spellbar .sb-en').style.setProperty('--w', (pl.energy / pl.maxEnergy * 100) + '%'); }
  }

  // a health bar over every enemy in the fight (hurt or hunting you, near, on screen); stronger foes have a gold frame
  _foeBars() {
    const g = this.game, L = $('#dmgLayer'); if (!L) return;
    const pool = this._fb ||= []; let n = 0;
    if (this.showFoeBars && !document.body.classList.contains("cinematic") && g.state.phase === "playing") {   // (off: no bars over the soldiers - the fight should look real)
      const cam = g.camera, W = innerWidth, H = innerHeight, v = this._fbV ||= g.player.pos.clone();
      for (const e of g.enemies) {
        if (!e.alive || !e.maxHp) continue;
        if (!(e.hp < e.maxHp || e.aggro || e.state === 'hunt')) continue;
        const d = e.pos.distanceTo(g.player.pos); if (d > 32) continue;
        v.copy(e.center || e.pos); v.y += e.kind === 'soldier' ? 0.95 : 1.0 * (e.radius || 0.6) + 0.6; v.project(cam);
        if (v.z > 1 || Math.abs(v.x) > 1.05 || Math.abs(v.y) > 1.05) continue;
        let b = pool[n]; if (!b) { b = document.createElement('div'); b.className = 'foebar'; b.innerHTML = '<i></i><b></b>'; L.appendChild(b); pool[n] = b; b._i = b.firstChild; b._b = b.lastChild; }
        n++;
        const f = Math.max(0, e.hp / e.maxHp), sc = Math.max(0.6, Math.min(1, 14 / Math.max(d, 1)));
        b.style.display = ''; b.style.transform = `translate3d(${((v.x + 1) / 2 * W).toFixed(1)}px,${((1 - v.y) / 2 * H).toFixed(1)}px,0) translate(-50%,-100%) scale(${sc.toFixed(2)})`;
        const big = e.maxHp >= 120 || (e.armor ?? 1) < 1; if (b._big !== big) { b._big = big; b.classList.toggle('big', big); }
        if (b._f !== f) { if (b._f !== undefined && f < b._f) { b._b.style.width = (b._f * 100) + '%'; b._b.style.opacity = '1'; clearTimeout(b._tm); b._tm = setTimeout(() => { b._b.style.width = (f * 100) + '%'; }, 260); } b._f = f; b._i.style.width = (f * 100) + '%'; b._i.style.background = f > 0.5 ? '#d8443a' : f > 0.25 ? '#e0832c' : '#f0c040'; }
      }
    }
    for (let i = n; i < pool.length; i++) if (pool[i].style.display !== 'none') { pool[i].style.display = 'none'; pool[i]._f = undefined; }
  }

  // energy gauge for the special modes (how much healing / flight / storm power is left)
  _meter() {
    const P = this.game.progress, pl = this.game.player, el = $('#modeMeter'), m = P.activeMode;
    const show = m === 'special' || pl.flying || pl.grip;
    el.style.display = show ? 'flex' : 'none'; if (!show) return;
    const k = pl.energy / pl.maxEnergy, c = pl.grip ? '#ff3a50' : ELEMENTS[P.active].color;
    const label = pl.grip ? 'אחיזה' : pl.flying ? 'תעופה' : MODES[P.active].special.he;
    el.querySelector('.ring').style.background = `conic-gradient(${c} ${k * 360}deg, rgba(255,255,255,0.08) 0)`;
    el.querySelector('.mv').textContent = Math.round(k * 100);
    el.querySelector('.ml').textContent = label;
  }
  // ---------- ability wheel: every element x mode, pick with the mouse direction (or tap) ----------
  openWheel() {
    const P = this.game.progress, W = $('#wheel'); if (this.wheelOpen) return; this.wheelOpen = true; this.wheelSel = null; this.wv = { x: 0, y: 0 };
    const opts = []; for (const e of ORDER) for (const m of ['combat', 'special']) opts.push({ e, m, ok: P.el[e].learned });
    this.wheelOpts = opts;
    W.querySelector('.ws').innerHTML = opts.map((o, i) => {
      const a = (i / opts.length) * Math.PI * 2 - Math.PI / 2 + Math.PI / opts.length, R = 150, M = MODES[o.e][o.m], ids = P.loadout(o.e, o.m).filter((id) => P.has(id));
      return `<button class="wseg ${o.ok ? '' : 'locked'} ${o.e === P.active && o.m === P.mode[o.e] ? 'cur' : ''}" data-i="${i}" style="--c:${ELEMENTS[o.e].color};left:calc(50% + ${Math.cos(a) * R}px);top:calc(50% + ${Math.sin(a) * R}px)">
        <span class="wg">${ELEMENTS[o.e].glyph}${M.glyph}</span><span class="wn">${ELEMENTS[o.e].he}</span><span class="wm">${o.m === 'combat' ? 'לחימה' : M.he}</span>${o.ok ? '' : '<span class="wl">🔒</span>'}</button>`;
    }).join('');
    W.querySelectorAll('.wseg').forEach((b) => { b.onpointerenter = () => this._wheelHover(+b.dataset.i); b.onclick = (ev) => { ev.stopPropagation(); this._wheelHover(+b.dataset.i); this.closeWheel(true); }; });
    W.classList.add('show'); this.game.timeScale = 0.15; this.game.audio.play('uiOpen');
    this._wheelHover(opts.findIndex((o) => o.e === P.active && o.m === P.mode[o.e]));
  }
  _wheelHover(i) {
    if (i < 0) return; this.wheelSel = i; const o = this.wheelOpts[i], P = this.game.progress;
    document.querySelectorAll('#wheel .wseg').forEach((b, k) => b.classList.toggle('sel', k === i));
    const C = $('#wheel .wc');
    if (!o.ok) { C.innerHTML = `<b>${ELEMENTS[o.e].he}</b><br><span>היסוד עוד לא התעורר</span>`; return; }
    C.innerHTML = `<b style="color:${ELEMENTS[o.e].color}">${ELEMENTS[o.e].he} · ${o.m === 'combat' ? 'לחימה' : MODES[o.e][o.m].he}</b>` + ROLES.map((R, k) => { const id = P.loadout(o.e, o.m)[k]; return `<div><i>${R.key}</i> ${id && P.has(id) ? ABILITIES[id].he : '—'}</div>`; }).join('');
  }
  wheelMove(dx, dy) { if (!this.wheelOpen) return; this.wv.x += dx; this.wv.y += dy; const L = Math.hypot(this.wv.x, this.wv.y); if (L > 40) { const a = Math.atan2(this.wv.y, this.wv.x) + Math.PI / 2; const n = this.wheelOpts.length; this._wheelHover(Math.floor((((a / (Math.PI * 2)) * n) % n + n) % n)); if (L > 120) { this.wv.x *= 120 / L; this.wv.y *= 120 / L; } } }
  closeWheel(apply) {
    if (!this.wheelOpen) return; this.wheelOpen = false; $('#wheel').classList.remove('show'); this.game.timeScale = 1;
    const o = this.wheelOpts[this.wheelSel], P = this.game.progress, pl = this.game.player;
    if (apply && o?.ok) { const changedEl = P.active !== o.e; P.setActive(o.e); P.setMode(o.m, o.e); this.elementChanged(); this.modeChanged(); pl.stanceT = 2; this.game.magic.modeFlourish(pl, o.e, o.m); if (changedEl || true) this.game.audio.play('ui'); }
  }
  // the four elements at the bottom centre: tap to switch, locked ones show who teaches them
  _elBar() {
    const P = this.game.progress, airC = P.airCombat(), key = ['air', 'fire', 'earth', 'water'].map((e) => (P.el[e].learned ? 1 : 0) + (P.active === e ? 2 : 0)).join('') + (airC ? 'c' : 'n');
    if (key === this._elKey) return; this._elKey = key;
    const box = $('#elBtns'); box.innerHTML = '';
    { // the Normal button, left of Air: the everyday buttons (power, flight, glider). Air = the four air powers
      const on = !!P.el.air?.learned, b = document.createElement('button');
      b.className = 'eb nm' + (on ? '' : ' lock') + (on && P.active === 'air' && !airC ? ' on' : ''); b.style.setProperty('--c', '#e9e4d6');
      b.innerHTML = `<span class="g">${on ? '🚶' : '🔒'}</span><span class="n">רגיל</span>`;
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.game.audio.start(); this.pickNormal(); });
      box.appendChild(b);
    }
    for (const e of ['air', 'fire', 'earth', 'water']) {
      const E = ELEMENTS[e], on = P.el[e].learned, b = document.createElement('button');
      b.className = 'eb' + (on ? '' : ' lock') + (P.active === e && (e !== 'air' || airC) ? ' on' : ''); b.style.setProperty('--c', E.color);
      b.innerHTML = `<span class="g">${on ? E.glyph : '🔒'}</span><span class="n">${E.he}</span>`;
      b.addEventListener('pointerdown', (ev) => { ev.preventDefault(); ev.stopPropagation(); this.game.audio.start(); this.pickElement(e); });
      box.appendChild(b);
    }
  }
  pickElement(e) {
    const g = this.game, P = g.progress;
    if (!P.el[e].learned) { this.toast(`🔒 ${ELEMENTS[e].he}: ${TEACHER_HE[e]} ילמד/תלמד אותך. עקוב/עקבי אחרי החץ`); g.audio.play('nope'); return; }
    if (e === 'air' && P.calm !== false) { P.calm = false; if (P.active === 'air' && P.activeMode === 'special') P.setMode('combat'); }   // Air = air combat mode
    else if (P.active === e) return;
    if (P.active === e) { this._elKey = null; this._btnKey = null; this._guardKey = null; g.audio.play('ui'); g.magic.modeFlourish?.(g.player, e, 'combat'); return; }
    P.setActive(e); g.player.combo = 0; g.player.stanceT = 1.5; this.elementChanged(); g.audio.play('ui'); g.magic.modeFlourish?.(g.player, e, 'combat');
  }
  // the Normal button: air with its everyday buttons (power combo, flight, glider, the air ball)
  pickNormal() {
    const g = this.game, P = g.progress;
    if (!P.el.air?.learned) { this.toast(`🔒 ${ELEMENTS.air.he}: ${TEACHER_HE.air} ילמד/תלמד אותך`); g.audio.play('nope'); return; }
    if (P.active === 'air' && P.calm !== false) return;
    P.calm = true; const was = P.active; if (was !== 'air') { P.setActive('air'); g.player.combo = 0; g.player.stanceT = 1.5; this.elementChanged(); }
    this._elKey = null; this._btnKey = null; this._guardKey = null; g.audio.play('ui');
  }
  // the guide: an arrow at the top that turns toward the next goal, with what to do and how far it is
  _guide() {
    const g = this.game, pl = g.player, m = g.quests.marker(), box = $('#guide');
    const txt = g.quests.tracked ? g.quests.label(g.quests.tracked) : '';
    if (!txt || g.dialogue?.active) { if (box.style.display !== 'none') box.style.display = 'none'; return; }
    if (box.style.display !== 'flex') box.style.display = 'flex';
    if (txt !== this._gTxt) { this._gTxt = txt; box.querySelector('.gt').textContent = txt; box.classList.remove('pulse'); void box.offsetWidth; box.classList.add('pulse'); }
    // no place to point at (e.g. call the bison): the task is still shown, without the arrow
    const arr = box.querySelector('.garr'), gd = box.querySelector('.gd');
    if (!m) { if (arr.style.visibility !== 'hidden') { arr.style.visibility = 'hidden'; gd.textContent = ''; this._gDist = ''; } return; }
    if (arr.style.visibility === 'hidden') arr.style.visibility = '';
    const dx = m.x - pl.pos.x, dz = m.z - pl.pos.z, d = Math.hypot(dx, dz), yw = g.cam.yaw;
    const f = dx * -Math.sin(yw) + dz * -Math.cos(yw), r = dx * Math.cos(yw) + dz * -Math.sin(yw);
    box.querySelector('.garr').style.transform = `rotate(${Math.atan2(r, f) - Math.PI / 2}rad)`;
    // the distance (metres, or kilometres when far) and about how long it takes to get there the way you travel now
    const spd = pl.mount ? 24 : pl.flying || pl.gliding ? 14 : 6.5, sec = d / spd;
    const dist = d < 8 ? 'כאן!' : d < 1000 ? `${Math.round(d / 10) * 10} מ׳` : `${(d / 1000).toFixed(1)} ק״מ`;
    const eta = d < 8 ? '' : sec < 60 ? ` · כ־${Math.max(5, Math.round(sec / 5) * 5)} שניות` : ` · כ־${Math.round(sec / 60)} דק׳`;
    const dt = dist + eta; if (dt !== this._gDist) { this._gDist = dt; box.querySelector('.gd').textContent = dt; }
  }
  update(dt) {
    // on the bison the jump button flies it up
    // the touch buttons change job: on the bison jump = up; flying, sprint = UP and jump = DOWN
    { const pl = this.game.player, md = pl?.mount || pl?.gliding ? 'ride' : pl?.flying ? 'fly' : 'ground';
      if (md !== this._jumpUp) {
        this._jumpUp = md; const jb = document.querySelector('#tbtns [data-b=jump]'), sb = document.querySelector('#tbtns [data-b=sprint]');
        // on the bison, gliding and flying: sprint = UP, jump = DOWN
        if (jb) jb.innerHTML = md !== 'ground' ? '⬇<small>למטה</small>' : '⤒<small>קפיצה</small>';
        if (sb) { sb.innerHTML = md !== 'ground' ? '⬆<small>למעלה</small>' : '⇧<small>ריצה</small>'; sb.style.background = md === 'ground' && this.game.input.touch.sprint ? 'rgba(232,199,122,0.4)' : ''; }
        const T0 = this.game.input.touch; T0.flyUp = false; T0.flyDown = false;
      } }
    this.t += dt; const g = this.game, pl = g.player;
    if (!this._elsDone) { this._els(); this._elsDone = true; }
    this._bar();
    this._elBar(); this._guide();
    this._foeBars();
    // crosshair (desktop only; on phones it is hidden by the stylesheet)
    if (!g.input.isTouch) { const ch = $('#crosshair'), show = g.cam.mode === 'fp' || pl.aiming || pl.combatT < 3 ? 'block' : 'none'; if (ch.style.display !== show) ch.style.display = show; if (ch.classList.contains('aim') !== !!pl.aiming) ch.classList.toggle('aim', pl.aiming); }
    // (the minimap, compass, clock and side vitals are hidden in this interface: nothing is drawn for them each frame)
    // prompt: touched only when it changes, so the page does not re-layout every frame
    const it = !g.dialogue.active && g.interactable, label = it ? it.label : '';
    if (label !== this._prLabel) { this._prLabel = label; const pr = $('#prompt'); if (it) { pr.style.display = 'block'; pr.innerHTML = `<b>E</b>${label}`; } else pr.style.display = 'none'; }
  }

  _minimap() {
    const c = this.mm, g = this.game, pl = g.player, S = 180, scale = 1.4;   // pixels per metre
    c.save(); c.clearRect(0, 0, S, S); c.beginPath(); c.arc(S / 2, S / 2, S / 2, 0, Math.PI * 2); c.clip();
    c.translate(S / 2, S / 2); const Y = g.cam.yaw, th = -Math.PI / 2 - Math.atan2(-Math.cos(Y), -Math.sin(Y)); c.rotate(th);
    const k = this.mapS / (2 * this.mapR);
    c.drawImage(this.mapCanvas, (-pl.pos.x - this.mapR) * scale, (-pl.pos.z - this.mapR) * scale, this.mapS / k * scale, this.mapS / k * scale);
    // people and markers
    const dot = (x, z, col, r = 3) => { c.fillStyle = col; c.beginPath(); c.arc((x - pl.pos.x) * scale, (z - pl.pos.z) * scale, r, 0, 7); c.fill(); };
    for (const n of g.npcs) if (!n.hidden) dot(n.pos.x, n.pos.z, n.id === 'rhea' ? '#ff9a5a' : n.o.villager ? 'rgba(255,255,255,0.6)' : '#e8c77a', n.o.villager ? 2 : 3.5);
    for (const e of g.enemies) if (e.alive) dot(e.pos.x, e.pos.z, '#b070ff', 3.5);
    const m = g.quests.marker(); if (m) { const dx = (m.x - pl.pos.x) * scale, dz = (m.z - pl.pos.z) * scale, d = Math.hypot(dx, dz), lim = S / 2 - 8; const f = d > lim ? lim / d : 1; c.fillStyle = '#e8c77a'; c.save(); c.translate(dx * f, dz * f); c.rotate(Math.PI / 4); c.fillRect(-5, -5, 10, 10); c.restore(); }
    c.restore();
    // the player arrow (always up)
    c.save(); c.translate(S / 2, S / 2); c.rotate(Math.atan2(Math.cos(pl.yaw), Math.sin(pl.yaw)) + th + Math.PI / 2); c.fillStyle = '#fff'; c.beginPath(); c.moveTo(0, -8); c.lineTo(5, 6); c.lineTo(0, 3); c.lineTo(-5, 6); c.closePath(); c.fill(); c.restore();
  }
  questUpdate() {
    const Q = this.game.quests, id = Q.tracked, el = $('#tracker');
    if (!id) { el.style.display = 'none'; return; }
    el.style.display = 'block'; el.querySelector('.tq').textContent = Q.defs[id].title; el.querySelector('.to').textContent = Q.label(id);
  }
  toast(text, sec = 3.5) { const d = document.createElement('div'); d.className = 'toast'; d.textContent = text; $('#toasts').appendChild(d); setTimeout(() => d.remove(), sec * 1000); while ($('#toasts').children.length > 5) $('#toasts').firstChild.remove(); }
  banner(a, b, sec = 4) { $('#qbanner').classList.remove('show'); const el = $('#banner'); el.querySelector('.b1').textContent = a; el.querySelector('.b2').textContent = b || ''; el.classList.add('show'); clearTimeout(this._bt); this._bt = setTimeout(() => el.classList.remove('show'), sec * 1000); }
  questBanner(a, b, c) { $('#banner').classList.remove('show'); const el = $('#qbanner'); el.querySelector('.q0').textContent = a; el.querySelector('.q1').textContent = b; el.querySelector('.q2').textContent = c || ''; el.classList.add('show'); clearTimeout(this._qt); this._qt = setTimeout(() => el.classList.remove('show'), 3800); this.questUpdate(); }
  combo(he, en) { const el = $('#combo'); el.innerHTML = `${he}<small>${en}</small>`; el.classList.add('show'); clearTimeout(this._ct); this._ct = setTimeout(() => el.classList.remove('show'), 1800); this.game.companion?.bark('combo'); }
  subtitle(name, en, he, sec = 4) { const el = $('#subtitle'), F = (t) => this.game.dialogue._fmt(t); el.innerHTML = `<div class="sn" style="direction:ltr">${name}</div>${he ? '' : `<div class="se">${F(en)}</div>`}<div class="sh" style="font-size:16px;color:#f4ecd8">${F(he || '')}</div>`; el.classList.add('show'); clearTimeout(this._st); this._st = setTimeout(() => el.classList.remove('show'), sec * 1000); }
  trial(time, n) { const el = $('#trialClock'); if (time == null) { el.style.display = 'none'; return; } el.style.display = 'block'; el.textContent = `⏱ ${time.toFixed(1)}  ·  ${n || 0}/8`; }
  hurt(k) { const el = $('#hurtFlash'); el.style.opacity = Math.min(1, 0.4 + k * 3); clearTimeout(this._ht); this._ht = setTimeout(() => el.style.opacity = 0, 250); }
  flash(what) { $(what === 'energy' ? '.vbar.en' : '.vbar.hp').animate?.([{ boxShadow: 'none' }, { boxShadow: '0 0 12px #fff' }, { boxShadow: 'none' }], { duration: 400, iterations: 2 }); }
  damage(pos, n, el) {
    if (!this.showFoeBars) return;   // (no floating numbers either: the hit itself shows it - the flinch, the sparks, the sound)
    const v = pos.clone().project(this.game.camera); if (v.z > 1) return;
    const d = document.createElement('div'); d.className = 'dmg'; d.textContent = Math.round(n);
    d.style.color = { water: '#8fd0ff', fire: '#ffb070', earth: '#c8e090', air: '#ffffff' }[el] || '#fff';
    d.style.left = ((v.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 30) + 'px'; d.style.top = ((-v.y * 0.5 + 0.5) * innerHeight - 20) + 'px';
    $('#dmgLayer').appendChild(d); setTimeout(() => d.remove(), 900);
  }
  // (no floating numbers over a fight: the hit itself shows it - the flinch, the sparks, the sound; the experience still counts)
  xp(e, n) { return; if (n < 3) return; const d = document.createElement('div'); d.className = 'xpf'; d.style.color = ELEMENTS[e].color; d.textContent = `+${n} ${ELEMENTS[e].he}`; d.style.left = (48 + Math.random() * 4) + '%'; $('#hud').appendChild(d); setTimeout(() => d.remove(), 1400); }
  // ---------- pause menu ----------
  tab(t) {
    this.curTab = t; document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    const B = $('#tabBody'); B.innerHTML = ''; this['_tab_' + t](B); this.game.audio.play('ui');
  }
  // the picture of the whole wide world (from the coarse far landscape), with the roads, rivers and places
  _worldImage() {
    const F = this.game.terrain.outer?.farY; if (!F) return null; if (this.worldCanvas) return this.worldCanvas;
    const L = this.game.layout, S = 720, R = L.OUTER_HALF + 200, c = document.createElement('canvas'); c.width = c.height = S; const g = c.getContext('2d'), img = g.createImageData(S, S);
    const at = (x, z) => { const fx = Math.max(0, Math.min(F.n - 1.001, (x + F.half) / (2 * F.half) * (F.n - 1))), fz = Math.max(0, Math.min(F.n - 1.001, (z + F.half) / (2 * F.half) * (F.n - 1))), i = fx | 0, j = fz | 0, u = fx - i, v = fz - j, Y = F.Y, n = F.n;
      return (Y[j * n + i] * (1 - u) + Y[j * n + i + 1] * u) * (1 - v) + (Y[(j + 1) * n + i] * (1 - u) + Y[(j + 1) * n + i + 1] * u) * v + 0.4; };
    const D = L.OUTER.desert;
    for (let j = 0; j < S; j++) for (let i = 0; i < S; i++) {
      const x = -R + (i / S) * 2 * R, z = -R + (j / S) * 2 * R, h = at(x, z), hx = at(x + 25, z), hz = at(x, z + 25);
      const shade = Math.max(0.4, Math.min(1.35, 1 + (h - hx) * 0.03 + (h - hz) * 0.03));
      let col;
      if (h < 0) col = [38 + Math.max(-30, h) * 0.6, 84 + Math.max(-30, h), 118 + Math.max(-30, h) * 0.5];
      else if (h < 1.6) col = [190, 176, 140];
      else if (z < -1800 + Math.sin(x / 300) * 80 || h > 150) col = [222, 226, 232];
      else if (Math.hypot(x - D.x, z - D.z) < D.r * 0.7) col = [206, 176, 118];
      else if (x > L.ESEA_X - 150) col = [92, 80, 72];
      else col = [86 + Math.min(60, h) * 0.6, 112 + Math.min(60, h) * 0.3, 60];
      const k = (j * S + i) * 4; img.data[k] = col[0] * shade; img.data[k + 1] = col[1] * shade; img.data[k + 2] = col[2] * shade; img.data[k + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    const P = (x, z) => [(x + R) / (2 * R) * S, (z + R) / (2 * R) * S];
    g.strokeStyle = 'rgba(160,125,80,0.9)'; g.lineWidth = 2;
    for (const p of L.ROADS) { g.beginPath(); p.forEach(([x, z], i) => { const [a, b] = P(x, z); i ? g.lineTo(a, b) : g.moveTo(a, b); }); g.stroke(); }
    g.strokeStyle = 'rgba(255,255,255,0.5)'; g.lineWidth = 1; const [a0, b0] = P(-500, -500), [a1] = P(500, 500); g.strokeRect(a0, b0, a1 - a0, a1 - a0);
    this.worldCanvas = c; this.worldR = R; return c;
  }
  _tab_map(B) {
    const pl0 = this.game.player.pos, W = this._worldImage();
    if (this.mapMode === undefined) this.mapMode = Math.max(Math.abs(pl0.x), Math.abs(pl0.z)) > 420 ? 'world' : 'valley';
    if (this.mapMode === 'world' && W) {
      const L = this.game.layout, places = Object.values(L.OUTER).filter((p) => p.kind !== 'zone' || p.name);
      B.innerHTML = `<div class="mapwrap"><canvas id="bigmap" width="720" height="720"></canvas><div class="legend"><button class="mbtn" id="mapToggle">מפת העמק</button>
        <div><span style="color:#fff">▲</span> את/ה</div><div><span style="color:#e8c77a">◆</span> יעד המשימה</div><hr style="border-color:var(--line);width:100%">
        <div>· עמק סנוויל (באמצע)</div>${places.map((p) => `<div>· ${p.name}</div>`).join('')}</div></div>`;
      const c = $('#bigmap'), g = c.getContext('2d'), S = 720, R = this.worldR, P = (x, z) => [(x + R) / (2 * R) * S, (z + R) / (2 * R) * S], pl = this.game.player;
      g.drawImage(W, 0, 0, S, S);
      g.font = '13px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.75)'; g.fillStyle = '#f2ead8';
      for (const p of places) { const [x, y] = P(p.x, p.z); const t = p.short || p.name.split(' — ')[0]; if (p.kind !== 'zone' && p.kind !== 'lake' && p.kind !== 'volcano' && p.kind !== 'peak') { g.fillRect(x - 2, y - 2, 4, 4); } g.strokeText(t, x, y - 6); g.fillText(t, x, y - 6); }
      { const [x, y] = P(0, 0); g.strokeText('סנוויל', x, y); g.fillText('סנוויל', x, y); }
      const m = this.game.quests.marker(); if (m) { const [x, y] = P(m.x, m.z); g.fillStyle = '#e8c77a'; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-6, -6, 12, 12); g.restore(); }
      const [px, py] = P(pl.pos.x, pl.pos.z); g.save(); g.translate(px, py); g.rotate(Math.PI - pl.yaw); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.restore();
      $('#mapToggle').onclick = () => { this.mapMode = 'valley'; this.tab('map'); };
      return;
    }
    B.innerHTML = `<div class="mapwrap"><canvas id="bigmap" width="720" height="720"></canvas><div class="legend">
      ${this._worldImage() ? '<button class="mbtn" id="mapToggle">מפת העולם</button>' : ''}<div><span style="color:#fff">▲</span> את/ה</div><div><span style="color:#ff9a5a">●</span> ריאה</div><div><span style="color:#e8c77a">◆</span> יעד המשימה</div><div><span style="color:#b070ff">●</span> חלולים</div><hr style="border-color:var(--line);width:100%">
      ${Object.values(PLACES).filter((p) => p.name).map((p) => `<div>· ${p.name}</div>`).join('')}</div></div>`;
    const c = $('#bigmap'), g = c.getContext('2d'), S = 720, R = this.mapR, P = (x, z) => [(x + R) / (2 * R) * S, (z + R) / (2 * R) * S], pl = this.game.player;
    g.drawImage(this.mapCanvas, 0, 0, S, S);
    g.font = '15px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.fillStyle = '#f2ead8';
    for (const p of Object.values(PLACES)) if (p.name) { const [x, y] = P(p.x, p.z); g.strokeText(p.short || p.name, x, y); g.fillText(p.short || p.name, x, y); }
    const m = this.game.quests.marker(); if (m) { const [x, y] = P(m.x, m.z); g.fillStyle = '#e8c77a'; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-7, -7, 14, 14); g.restore(); }
    for (const e of this.game.enemies) if (e.alive) { const [x, y] = P(e.pos.x, e.pos.z); g.fillStyle = '#b070ff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    const r = this.game.companion; if (r) { const [x, y] = P(r.pos.x, r.pos.z); g.fillStyle = '#ff9a5a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    const [px, py] = P(pl.pos.x, pl.pos.z); g.save(); g.translate(px, py); g.rotate(Math.PI - pl.yaw); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.restore();
    const tg = $('#mapToggle'); if (tg) tg.onclick = () => { this.mapMode = 'world'; this.tab('map'); };
  }
  _tab_quests(B) {
    const Q = this.game.quests;
    const cards = Object.entries(Q.state).sort((a, b) => (a[1].done - b[1].done)).map(([id, s]) => {
      const D = Q.defs[id];
      return `<div class="qcard ${s.done ? 'done' : ''} ${Q.tracked === id ? 'tracked' : ''}" data-id="${id}"><h4>${D.main ? '★ ' : ''}${D.title}</h4><div class="en">${D.titleEn}</div><div>${s.done ? 'הושלמה' : Q.label(id)}</div>${!s.done ? '<button class="mbtn" style="padding:4px 10px;font-size:12px;margin-top:6px">עקוב</button>' : ''}</div>`;
    }).join('') || '<p class="hint">אין משימות עדיין.</p>';
    const CH = this.game.chapters, CL = CH?.list || [];
    const sel = this.chapSel ?? CH?.index ?? -1, info = CL[sel];
    const chaps = CH?.on ? `<h3>הסיפור · פרקים</h3><div class="chapters">${CL.map((c, i) => `<div class="chap ${i === CH.index ? 'cur' : ''} ${CH.isDone(i) ? 'done' : ''} ${c.ready ? '' : 'lock'}" data-i="${i}"><div class="cl">${c.label}</div><div class="ct">${c.title}</div><div class="ce">${c.en}</div></div>`).join('')}</div>${info ? `<div class="chapInfo"><b>${info.label} · ${info.title}</b>${info.teacher ? ` — ${info.teacher}` : ''}<br>${info.summary}${!info.ready && info.beats ? `<ul>${info.beats.map((b) => `<li>${b}</li>`).join('')}</ul>` : ''}</div>` : ''}` : '';
    B.innerHTML = `${chaps}<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px"><div><h3>משימות</h3>${cards}</div><div><h3>יומן מסע</h3><div class="journal">${Q.log.map((l) => `<div>יום ${l.day} · ${l.t}</div>`).join('')}</div></div></div>`;
    B.querySelectorAll('.qcard button').forEach((b) => b.onclick = () => { Q.tracked = b.closest('.qcard').dataset.id; this.questUpdate(); this.tab('quests'); });
    B.querySelectorAll('.chap').forEach((b) => b.onclick = () => { this.chapSel = +b.dataset.i; this.tab('quests'); });
  }
  _tab_skills(B) {
    const P = this.game.progress, sel = this.skillEl && P.el[this.skillEl] ? this.skillEl : P.active, E = P.el[sel], C = ELEMENTS[sel];
    const card = (id, A, mode) => {
      const r = P.rank(id), can = P.canLearn(id), up = P.canRankUp(id), slot = P.loadout(sel, mode).indexOf(id), locked = A.rare && !P.rareUnlocked(id);
      const eq = r && A.kind !== 'passive' ? `<div class="eq">${ROLES.map((R, k) => `<button title="${R.he}" data-eq="${sel}|${mode}|${k}|${id}" class="${slot === k ? 'on' : ''}">${R.key}</button>`).join('')}</div>` : '';
      return `<div class="ab ${r ? 'known' : ''} ${!r && (E.lvl < A.lvl || locked) ? 'na' : ''} ${A.rare ? 'rare' : ''}"><div class="t"><span>${ICON[A.kind] || '✦'} ${A.he} <small>${A.en}</small></span><span class="r">${r ? '★'.repeat(r) + '☆'.repeat(3 - r) : locked ? '🔒 נדירה' : 'רמה ' + A.lvl}</span></div>
        <div class="d">${A.desc}</div><div class="st">${A.cost ? `✦ ${Math.round(P.cost(id))} אנרגיה` : ''}${A.cd ? ` · ⏱ ${A.cd}ש׳` : ''}${A.dmg ? ` · עוצמה ${Math.round(A.dmg * P.power(id))}` : ''}${A.heal ? ` · ריפוי ${Math.round(A.heal * P.power(id))}` : ''}${r && r < 3 ? ` · דרגה ${r + 1}: +25% עוצמה, ‎-12% אנרגיה, אפקט גדול יותר` : ''}</div>
        ${can ? `<button data-l="${id}">למד/י (נקודה 1)</button>` : up ? `<button data-l="${id}">שדרג/י לדרגה ${r + 1}</button>` : ''}${eq}</div>`;
    };
    const col = (mode) => {
      const M = MODES[sel][mode], ids = Object.entries(ABILITIES).filter(([, A]) => A.el === sel && (A.mode === mode || (A.both && mode === 'special')) && A.kind !== 'passive');
      const T = TRIALS[sel + '.' + mode], tr = P.trials[sel + '.' + mode];
      const lo = P.loadout(sel, mode);
      return `<div class="skillcol" style="--c:${C.color}"><h3><span>${M.glyph} ${mode === 'combat' ? 'מצב לחימה' : 'מצב מיוחד — ' + M.he}</span>${P.mode[sel] === mode && P.active === sel ? '<span class="r">פעיל</span>' : ''}</h3>
        <div class="loadout">${ROLES.map((R, k) => `<div><i>${R.key}</i><span>${R.he}</span><b>${lo[k] && P.has(lo[k]) ? ABILITIES[lo[k]].he : '—'}</b></div>`).join('')}</div>
        ${T ? `<div class="trial ${tr?.done ? 'done' : ''}">🎯 אימון: ${T.he} — ${tr?.done ? 'הושלם ✔' : `${tr?.n || 0}/${T.goal}`}</div>` : ''}
        ${ids.map(([id, A]) => card(id, A, mode)).join('')}</div>`;
    };
    const tabs = ORDER.map((e) => `<button class="${e === sel ? 'on' : ''}" data-el="${e}" style="--c:${ELEMENTS[e].color}">${ELEMENTS[e].glyph} ${ELEMENTS[e].he} ${P.el[e].learned ? '· ' + P.el[e].lvl : '🔒'}</button>`).join('');
    const need = XP_CURVE(E.lvl);
    const combos = Object.entries(COMBOS).map(([id, C2]) => `<div class="ab ${P.comboUnlocked(id) ? 'known' : 'na'}" style="--c:var(--gold)"><div class="t"><span>${ELEMENTS[C2.a].glyph}+${ELEMENTS[C2.b].glyph} ${C2.he}</span><span class="r">${P.comboUnlocked(id) ? (P.combosUsed[id] ? `×${P.combosUsed[id]}` : 'פתוח') : '🔒'}</span></div><div class="d">${C2.desc}</div></div>`).join('');
    B.innerHTML = `<div class="eltabs">${tabs}</div>
      ${E.learned ? `<div class="elhead" style="--c:${C.color}"><b>${C.glyph} ${C.he} · רמה ${E.lvl}</b><div class="xpbar"><i style="width:${E.lvl >= MAX_LEVEL ? 100 : E.xp / need * 100}%"></i></div><span class="hint">${E.lvl >= MAX_LEVEL ? 'רמה מקסימלית' : `${Math.floor(E.xp)}/${need} ניסיון`} · נקודות מיומנות: <b style="color:var(--gold)">${E.points}</b> · כפתורי ה־LMB/Q/F/C/R ליד כל יכולת קובעים איפה היא תופיע</span></div>
      <div class="skillcols two">${col('combat')}${col('special')}</div>` : `<p class="hint">${C.style}<br>היסוד הזה יתעורר במהלך הסיפור.</p>`}
      <div class="combos"><h3>שילובי יסודות</h3>${combos}</div>`;
    B.querySelectorAll('[data-el]').forEach((b) => b.onclick = () => { this.skillEl = b.dataset.el; this.tab('skills'); });
    B.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { P.learn(b.dataset.l); this.tab('skills'); this._hot(true); });
    B.querySelectorAll('[data-eq]').forEach((b) => b.onclick = () => { const [e, m, k, id] = b.dataset.eq.split('|'); P.equip(e, m, +k, id); this.tab('skills'); this._hot(true); });
  }
  _tab_inv(B) {
    const I = this.game.inv, st = this.game.state;
    const items = Object.entries(ITEMS).filter(([k]) => I.count(k) > 0 || k === 'amulet').map(([k, it]) => `<div class="item"><span class="ic">${it.icon}</span><div style="flex:1"><div><b>${it.he}</b> <span class="c">${k === 'amulet' ? '' : '×' + I.count(k)}</span></div><div class="hint" style="font-size:12px">${it.desc}</div>${k === 'draught' ? '<button class="mbtn" data-use="draught" style="padding:3px 10px;font-size:12px;margin-top:4px">שתה</button>' : ''}</div></div>`).join('');
    B.innerHTML = `<h3>מלאי</h3><div class="invgrid">${items}</div>
      <h3 style="margin-top:22px">מראה וציוד</h3><p class="hint">הבגדים שלך: ${st.hero.bodyName || ''}. חנויות בגדים, שריונות וגלימות נוספות יגיעו עם הערים בפרקים הבאים — כרגע אפשר להחליף את צבע הגלימה:</p>
      <div class="swatches" id="invCape"></div>`;
    B.querySelectorAll('[data-use]').forEach((b) => b.onclick = () => { I.use(b.dataset.use); this.tab('inv'); });
    const sw = $('#invCape'); for (const c of CAPE_COLORS) { const b = document.createElement('button'); b.style.background = '#' + c.toString(16).padStart(6, '0'); b.className = st.hero.cape === c ? 'on' : ''; b.onclick = () => { st.hero.cape = c; this.game.player.char.cape?.setColor(c); this.tab('inv'); }; sw.appendChild(b); }
  }
  _tab_party(B) {
    if (this.game.saga?.on) return this._tab_party_saga(B);
    const r = this.game.companion, st = this.game.state, hearts = Math.max(0, Math.min(5, Math.round(st.affinity / 2)));
    B.innerHTML = `<div class="party"><div class="pcard"><h3>ריאה סולוויין</h3><div class="hint">Rhea Solvane · מושבעת האש מאומת האש</div>
      <p>${r?.inParty ? '✔ מצטרפת אלייך למסע' : st.flags.rheaMet ? 'ממתינה ליד מעגל הארבעה' : 'עוד לא פגשת אותה'}</p>
      <div>קשר: <span class="hearts">${'♥'.repeat(hearts)}${'♡'.repeat(5 - hearts)}</span></div>
      <p class="hint">יסוד: אש · כדורי אש וגלי אש. עליזה, נועזת, מחפשת את אחיה שנעלם במקדש הר הגעש.</p>
      ${st.flags.rheaMet ? `<button class="mbtn" id="rheaToggle">${r?.inParty ? 'בקש ממנה לחכות' : 'צרף אותה למסע'}</button>` : ''}</div>
      <div class="pcard" style="opacity:0.45"><h3>חברים נוספים</h3><p class="hint">עוד חברים יצטרפו במסע — לוחם/ת אדמה מהמכרות, נווד/ת אוויר מרמת האוויר ומרפא/ה מאזור המים.</p></div></div>`;
    const b = $('#rheaToggle'); if (b) b.onclick = () => { r.inParty ? r.leave() : (r.join(), r.teleportNear()); this.tab('party'); };
  }
  _tab_party_saga(B) {
    const g = this.game, met = g.saga.met() && !g.saga.isPast();
    const cards = [
      [g.companion, 'מִירָה', 'Mira · מכשפת מים צעירה משבט המים הצפוני', 'חכמה ואמיצה. מחפשת את אמא שלה, שנלקחה ממפרץ קוראן. יסוד: מים — זרמים, מגן קרח וריפוי.', 'f'],
      [g.companion2, 'נָאוֹר', 'Naor Reedwick · שרטט מפות וחוקר', 'אמיץ, סקרן ומדבר הרבה. רוצה לשרטט את כל העולם. נלחם בחנית ובקלע.', 'm'],
    ];
    B.innerHTML = `<div class="party">${cards.map(([n, he, en, d, gd], i) => `<div class="pcard"><h3>${he}</h3><div class="hint">${en}</div>
      <p>${!met ? 'עוד לא פגשת' : n?.inParty ? (gd === 'f' ? '✔ מצטרפת אלייך למסע' : '✔ מצטרף אלייך למסע') : 'ממתין/ה כאן'}</p>
      <p class="hint">${d}</p>${met && n ? `<button class="mbtn" data-pi="${i}">${n.inParty ? 'בקש/י לחכות' : 'צרף/י למסע'}</button>` : ''}</div>`).join('')}
      <div class="pcard"><h3>🦬 הביזון</h3><div class="hint">The bison · ביזון השמיים</div><p class="hint">החבר הכי ותיק של ארין. B לקריאה.</p></div></div>`;
    B.querySelectorAll('[data-pi]').forEach((b) => { b.onclick = () => { const n = cards[+b.dataset.pi][0]; n.inParty ? n.leave() : (n.join(), n.teleportNear()); this.tab('party'); }; });
  }
  _tab_settings(B) {
    const S = this.game.settings, A = this.game.audio;
    B.innerHTML = `<div class="row"><label>איכות גרפיקה</label><select id="sQ"><option value="low">נמוכה (טלפון)</option><option value="medium">בינונית</option><option value="high">גבוהה</option></select><span class="hint">(נטען מחדש)</span></div>
      <div class="row"><label>עוצמה כללית</label><input type="range" id="sVol" min="0" max="1" step="0.05"></div>
      <div class="row"><label>מוזיקה</label><input type="range" id="sMus" min="0" max="1" step="0.05"></div>
      <div class="row"><label>אפקטים</label><input type="range" id="sSfx" min="0" max="1" step="0.05"></div>
      <div class="row"><label>דיבוב קולי</label><select id="sVoice"><option value="1">פעיל</option><option value="0">כבוי (כתוביות בלבד)</option></select></div>
      <div class="row"><label>רגישות עכבר</label><input type="range" id="sSens" min="0.3" max="2.5" step="0.05"></div>
      <div class="row"><label>היפוך ציר אנכי</label><select id="sInv"><option value="0">לא</option><option value="1">כן</option></select></div>
      <div class="row"><label>מצלמה</label><select id="sCam"><option value="follow">גוף שלישי</option><option value="fp">גוף ראשון</option></select><span class="hint">(גם מקש V)</span></div>
      <div class="row"><label>מזג אוויר (בדיקה)</label><select id="sW"><option value="">אוטומטי</option><option value="clear">בהיר</option><option value="cloudy">מעונן</option><option value="rain">גשם</option><option value="storm">סערה</option><option value="fog">ערפל</option></select></div>
      <div class="row"><label>שעה ביום (בדיקה)</label><input type="range" id="sTime" min="0" max="24" step="0.25"></div>
      <h3>מקשים</h3><div class="keys"><div><b>WASD</b> תנועה</div><div><b>עכבר</b> מצלמה · גלגלת מרחק</div><div><b>לחיצה</b> כשף ראשי</div><div><b>כפתור ימני</b> כיוון</div><div><b>Q / F / R</b> יכולות</div><div><b>1-4 / Tab</b> החלפת יסוד</div><div><b>Shift</b> ריצה מהירה</div><div><b>Ctrl / Z</b> הליכה</div><div><b>רווח</b> קפיצה / קפיצה כפולה / גלישה</div><div><b>C</b> התחמקות</div><div><b>E</b> דיבור / פעולה</div><div><b>H</b> שיקוי ריפוי</div><div><b>V</b> גוף ראשון</div><div><b>M / J / K / I</b> מפה / יומן / יכולות / מלאי</div><div><b>Esc</b> תפריט</div></div>`;
    const bind = (id, get, set) => { const el = $(id); el.value = get(); el.oninput = el.onchange = () => { set(el.value); this.game.saveSettings(); }; };
    bind('#sQ', () => S.quality, (v) => { S.quality = v; this.game.saveSettings(); this.toast('השינוי ייכנס לתוקף בטעינה הבאה'); });
    bind('#sVol', () => A.vol.master, (v) => { A.vol.master = +v; A.applyVolumes(); S.vol = A.vol; });
    bind('#sMus', () => A.vol.music, (v) => { A.vol.music = +v; A.applyVolumes(); S.vol = A.vol; });
    bind('#sSfx', () => A.vol.sfx, (v) => { A.vol.sfx = +v; A.applyVolumes(); S.vol = A.vol; });
    bind('#sVoice', () => this.game.voice.enabled ? '1' : '0', (v) => { this.game.voice.enabled = v === '1'; S.voice = this.game.voice.enabled; });
    bind('#sSens', () => this.game.cam.sens, (v) => { this.game.cam.sens = +v; S.sens = +v; });
    bind('#sInv', () => this.game.cam.invertY ? '1' : '0', (v) => { this.game.cam.invertY = v === '1'; S.invertY = this.game.cam.invertY; });
    bind('#sCam', () => this.game.cam.mode === 'fp' ? 'fp' : 'follow', (v) => this.game.setFP(v === 'fp'));
    bind('#sW', () => '', (v) => { if (v) this.game.sky.setWeather(v); this.game.sky.weatherTimer = v ? 99999 : 60; });
    bind('#sTime', () => this.game.sky.time, (v) => { this.game.sky.time = +v; this.game.sky.envTimer = 0; });
  }
  _tab_system(B) {
    const g = this.game, info = g.save.info();
    B.innerHTML = `<h3>שמירה</h3><p class="hint">המשחק נשמר אוטומטית בכל התקדמות במשימה ובכל דקה. ${info ? `שמירה אחרונה: ${info}` : ''}</p>
      <div class="row"><button id="sysSave" class="mbtn primary">שמור עכשיו</button><button id="sysLoad" class="mbtn">טען שמירה אחרונה</button><button id="sysTitle" class="mbtn">חזרה למסך הפתיחה</button></div>
      <h3>על הגרסה</h3><p class="hint">ELEMENTS · פרק 1 (גרסה ראשונה שאפשר לשחק בה): עמק סנוויל — כפר לומנריץ׳, מעגל הארבעה, אגם מירומיר, מפל הכסף, רמת האוויר והמקדש השבור.
      ארבעת היסודות עם 24 יכולות ו־6 שילובים, משימה ראשית, משימות צד, חברה למסע, אויבים, מזג אוויר ומחזור יום ולילה.</p>`;
    $('#sysSave').onclick = () => { g.save.write(); this.toast('המשחק נשמר'); this.tab('system'); };
    $('#sysLoad').onclick = () => { location.reload(); };
    $('#sysTitle').onclick = () => { g.save.write(); location.reload(); };
  }
}
export const CAPE_COLORS = [0x8a2a1c, 0x24324a, 0x2f5a3a, 0x5a3a6a, 0x6a5232, 0x2a2a2e, 0xb8a888, 0x1f5a6a];
const TEACHER_HE = { air: 'השומר איבו', water: 'טובין, מורה המים במזח', earth: 'בראם, מורה האדמה במעגל', fire: 'ריאה, מורת האש' };
const WEATHER_HE = { clear: 'בהיר', cloudy: 'מעונן', rain: 'גשם', storm: 'סערה', fog: 'ערפל' };
