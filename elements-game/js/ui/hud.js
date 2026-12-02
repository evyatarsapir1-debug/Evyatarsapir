// The interface: HUD (health / energy / stamina, element selector, ability hotbar with cooldowns, crosshair, compass
// with quest marker, minimap, quest tracker, interaction prompt, toasts, banners, subtitles, combo / damage popups)
// and the pause menu (world map, quests & journal, skill tree with equip slots, inventory, companions, settings, saves).
import * as THREE from 'three';
import { ELEMENTS, ORDER, ABILITIES, XP_CURVE, COMBOS, MAX_LEVEL } from '../elements/defs.js';
import { ITEMS } from '../game/quests.js';
import { PLACES, WORLD_HALF } from '../world/layout.js';

const $ = (s) => document.querySelector(s);
const ICON = { projectile: '➶', shield: '◍', wall: '▥', heal: '✚', toggle: '❄', cone: '◥', dash: '»', aoe: '◎', bolt: 'ϟ', pillar: '▲', storm: '🌀', passive: '✧' };
const KEYS = ['LMB', 'Q', 'F', 'R'];

export class HUD {
  constructor(game) {
    this.game = game; this.root = $('#hud'); this.t = 0;
    this.mm = $('#minimap').getContext('2d');
    this._mapImage();
    this._compass();
    $('#menuClose').onclick = () => game.closeMenu();
    $('#menuBtn').onclick = () => game.openMenu('map');
    document.querySelectorAll('#tabs button').forEach((b) => b.onclick = () => this.tab(b.dataset.t));
  }
  show(on) { this.root.classList.toggle('show', on); }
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
  elementChanged() { this._els(); this._hot(true); }
  _els() {
    const P = this.game.progress, el = $('#elements');
    el.innerHTML = ORDER.filter((e) => P.el[e].learned).map((e, i) => `<div class="${P.active === e ? 'on' : ''}" style="--c:${ELEMENTS[e].color}" title="${ELEMENTS[e].he}">${ELEMENTS[e].glyph}<span class="n">${i + 1}</span></div>`).join('');
  }
  _hot(force) {
    const P = this.game.progress, pl = this.game.player, key = P.active + P.slots[P.active].join() + Object.keys(P.known).length;
    if (force || key !== this._hotKey) {
      this._hotKey = key;
      $('#hotbar').innerHTML = [0, 1, 2, 3].map((i) => {
        const id = P.slotAbility(i), A = id && ABILITIES[id];
        return `<div class="slot ${A ? 'c-' + A.el : 'empty'}" data-i="${i}"><span class="k">${this.game.input.isTouch ? '' : KEYS[i]}</span><span class="ic">${A ? ICON[A.kind] || '✦' : ''}</span><span class="nm">${A ? A.he : '—'}</span><div class="cd" style="transform:scaleY(0)"></div><span class="cdt"></span></div>`;
      }).join('');
      this.slotEls = [...document.querySelectorAll('#hotbar .slot')];
    }
    this.slotEls.forEach((s, i) => {
      const id = P.slotAbility(i); if (!id) return; const A = ABILITIES[id], cd = pl.cds[id] || 0;
      s.querySelector('.cd').style.transform = `scaleY(${cd > 0 ? cd / A.cd : 0})`; s.querySelector('.cdt').textContent = cd > 0.5 ? Math.ceil(cd) : '';
      s.classList.toggle('low', pl.energy < P.cost(id));
    });
  }
  update(dt) {
    this.t += dt; const g = this.game, pl = g.player;
    $('.vbar.hp i').style.width = (pl.hp / pl.maxHp * 100) + '%';
    $('.vbar.en i').style.width = (pl.energy / pl.maxEnergy * 100) + '%';
    $('.vbar.sta i').style.width = pl.stamina + '%';
    $('.vrow.st').style.opacity = pl.stamina < 99 ? 1 : 0;
    if (!this._elsDone) { this._els(); this._elsDone = true; }
    this._hot();
    // crosshair
    const ch = $('#crosshair'); ch.classList.toggle('aim', pl.aiming); ch.style.display = g.cam.mode === 'fp' || pl.aiming || pl.combatT < 3 ? 'block' : 'none';
    // clock
    const t = g.sky.time, hh = Math.floor(t), mm = Math.floor((t - hh) * 60);
    $('#clock').textContent = `${g.sky.isNight ? '☾' : '☀'} ${String(hh).padStart(2, '0')}:${String(mm).padStart(2, '0')} · ${WEATHER_HE[g.sky.weather]}`;
    // compass
    const yawDeg = ((Math.atan2(-Math.sin(g.cam.yaw), Math.cos(g.cam.yaw)) * 180 / Math.PI) + 360) % 360;   // heading: 0 = north (-z), clockwise
    const cwrap = $('#compass').clientWidth;
    $('#compassStrip').style.left = (cwrap / 2 - yawDeg * (this.cw / 360)) + 'px';
    const m = g.quests.marker(), mk = $('#compassMark');
    if (m) {
      const a = (Math.atan2(m.x - pl.pos.x, -(m.z - pl.pos.z)) * 180 / Math.PI + 360) % 360;
      let d = a - yawDeg; d = ((d + 540) % 360) - 180;
      mk.style.display = 'block'; mk.style.left = Math.max(0, Math.min(cwrap, cwrap / 2 + d * (this.cw / 360))) + 'px';
      mk.textContent = `◆ ${Math.round(Math.hypot(m.x - pl.pos.x, m.z - pl.pos.z))}m`;
    } else mk.style.display = 'none';
    this._minimap();
    // prompt
    const it = g.interactable; const pr = $('#prompt');
    if (it && !g.dialogue.active) { pr.style.display = 'block'; pr.innerHTML = `<b>${g.input.isTouch ? 'E' : 'E'}</b>${it.label}`; } else pr.style.display = 'none';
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
  banner(a, b, sec = 4) { const el = $('#banner'); el.querySelector('.b1').textContent = a; el.querySelector('.b2').textContent = b || ''; el.classList.add('show'); clearTimeout(this._bt); this._bt = setTimeout(() => el.classList.remove('show'), sec * 1000); }
  questBanner(a, b, c) { const el = $('#qbanner'); el.querySelector('.q0').textContent = a; el.querySelector('.q1').textContent = b; el.querySelector('.q2').textContent = c || ''; el.classList.add('show'); clearTimeout(this._qt); this._qt = setTimeout(() => el.classList.remove('show'), 3800); this.questUpdate(); }
  combo(he, en) { const el = $('#combo'); el.innerHTML = `${he}<small>${en}</small>`; el.classList.add('show'); clearTimeout(this._ct); this._ct = setTimeout(() => el.classList.remove('show'), 1800); this.game.companion?.bark('combo'); }
  subtitle(name, en, he, sec = 4) { const el = $('#subtitle'); el.innerHTML = `<div class="se"><span class="sn">${name}:</span> ${this.game.dialogue._fmt(en)}</div><div class="sh">${this.game.dialogue._fmt(he || '')}</div>`; el.classList.add('show'); clearTimeout(this._st); this._st = setTimeout(() => el.classList.remove('show'), sec * 1000); }
  trial(time, n) { const el = $('#trialClock'); if (time == null) { el.style.display = 'none'; return; } el.style.display = 'block'; el.textContent = `⏱ ${time.toFixed(1)}  ·  ${n || 0}/8`; }
  hurt(k) { const el = $('#hurtFlash'); el.style.opacity = Math.min(1, 0.4 + k * 3); clearTimeout(this._ht); this._ht = setTimeout(() => el.style.opacity = 0, 250); }
  flash(what) { const el = $(what === 'energy' ? '.vbar.en' : '.vbar.hp'); el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash'); }
  damage(pos, n, el) {
    const v = pos.clone().project(this.game.camera); if (v.z > 1) return;
    const d = document.createElement('div'); d.className = 'dmg'; d.textContent = Math.round(n);
    d.style.color = { water: '#8fd0ff', fire: '#ffb070', earth: '#c8e090', air: '#ffffff' }[el] || '#fff';
    d.style.left = ((v.x * 0.5 + 0.5) * innerWidth + (Math.random() - 0.5) * 30) + 'px'; d.style.top = ((-v.y * 0.5 + 0.5) * innerHeight - 20) + 'px';
    $('#dmgLayer').appendChild(d); setTimeout(() => d.remove(), 900);
  }
  xp(e, n) { if (n < 3) return; const d = document.createElement('div'); d.className = 'xpf'; d.style.color = ELEMENTS[e].color; d.textContent = `+${n} ${ELEMENTS[e].he}`; d.style.left = (48 + Math.random() * 4) + '%'; $('#hud').appendChild(d); setTimeout(() => d.remove(), 1400); }
  // ---------- pause menu ----------
  tab(t) {
    this.curTab = t; document.querySelectorAll('#tabs button').forEach((b) => b.classList.toggle('on', b.dataset.t === t));
    const B = $('#tabBody'); B.innerHTML = ''; this['_tab_' + t](B); this.game.audio.play('ui');
  }
  _tab_map(B) {
    B.innerHTML = `<div class="mapwrap"><canvas id="bigmap" width="720" height="720"></canvas><div class="legend">
      <div><span style="color:#fff">▲</span> את/ה</div><div><span style="color:#ff9a5a">●</span> ריאה</div><div><span style="color:#e8c77a">◆</span> יעד המשימה</div><div><span style="color:#b070ff">●</span> חלולים</div><hr style="border-color:var(--line);width:100%">
      ${Object.values(PLACES).filter((p) => p.name).map((p) => `<div>· ${p.name}</div>`).join('')}</div></div>`;
    const c = $('#bigmap'), g = c.getContext('2d'), S = 720, R = this.mapR, P = (x, z) => [(x + R) / (2 * R) * S, (z + R) / (2 * R) * S], pl = this.game.player;
    g.drawImage(this.mapCanvas, 0, 0, S, S);
    g.font = '15px sans-serif'; g.textAlign = 'center'; g.lineWidth = 3; g.strokeStyle = 'rgba(0,0,0,0.7)'; g.fillStyle = '#f2ead8';
    for (const p of Object.values(PLACES)) if (p.name) { const [x, y] = P(p.x, p.z); g.strokeText(p.name, x, y); g.fillText(p.name, x, y); }
    const m = this.game.quests.marker(); if (m) { const [x, y] = P(m.x, m.z); g.fillStyle = '#e8c77a'; g.save(); g.translate(x, y); g.rotate(Math.PI / 4); g.fillRect(-7, -7, 14, 14); g.restore(); }
    for (const e of this.game.enemies) if (e.alive) { const [x, y] = P(e.pos.x, e.pos.z); g.fillStyle = '#b070ff'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    const r = this.game.companion; if (r) { const [x, y] = P(r.pos.x, r.pos.z); g.fillStyle = '#ff9a5a'; g.beginPath(); g.arc(x, y, 5, 0, 7); g.fill(); }
    const [px, py] = P(pl.pos.x, pl.pos.z); g.save(); g.translate(px, py); g.rotate(Math.PI - pl.yaw); g.fillStyle = '#fff'; g.beginPath(); g.moveTo(0, -11); g.lineTo(7, 8); g.lineTo(0, 4); g.lineTo(-7, 8); g.closePath(); g.fill(); g.restore();
  }
  _tab_quests(B) {
    const Q = this.game.quests;
    const cards = Object.entries(Q.state).sort((a, b) => (a[1].done - b[1].done)).map(([id, s]) => {
      const D = Q.defs[id];
      return `<div class="qcard ${s.done ? 'done' : ''} ${Q.tracked === id ? 'tracked' : ''}" data-id="${id}"><h4>${D.main ? '★ ' : ''}${D.title}</h4><div class="en">${D.titleEn}</div><div>${s.done ? 'הושלמה' : Q.label(id)}</div>${!s.done ? '<button class="mbtn" style="padding:4px 10px;font-size:12px;margin-top:6px">עקוב</button>' : ''}</div>`;
    }).join('') || '<p class="hint">אין משימות עדיין.</p>';
    B.innerHTML = `<div style="display:grid;grid-template-columns:1fr 1fr;gap:20px"><div><h3>משימות</h3>${cards}</div><div><h3>יומן מסע</h3><div class="journal">${Q.log.map((l) => `<div>יום ${l.day} · ${l.t}</div>`).join('')}</div></div></div>`;
    B.querySelectorAll('.qcard button').forEach((b) => b.onclick = () => { Q.tracked = b.closest('.qcard').dataset.id; this.questUpdate(); this.tab('quests'); });
  }
  _tab_skills(B) {
    const P = this.game.progress;
    const col = (e) => {
      const E = P.el[e], C = ELEMENTS[e];
      const abs = Object.entries(ABILITIES).filter(([, A]) => A.el === e).map(([id, A]) => {
        const r = P.rank(id), can = P.canLearn(id), up = P.canRankUp(id), slot = P.slots[e].indexOf(id);
        const eq = r && A.kind !== 'passive' ? `<div class="eq">${[0, 1, 2, 3].map((s) => `<button data-eq="${e}|${s}|${id}" class="${slot === s ? 'on' : ''}">${KEYS[s]}</button>`).join('')}</div>` : '';
        return `<div class="ab ${r ? 'known' : ''} ${!r && E.lvl < A.lvl ? 'na' : ''}"><div class="t"><span>${ICON[A.kind] || '✦'} ${A.he}</span><span class="r">${r ? '★'.repeat(r) : 'רמה ' + A.lvl}</span></div><div class="d">${A.desc}${A.cost ? ` · ${Math.round(P.cost(id))} אנרגיה` : ''}${A.cd ? ` · ${A.cd}ש׳` : ''}</div>${can ? `<button data-l="${id}">למד (נקודה 1)</button>` : up ? `<button data-l="${id}">שדרג לדרגה ${r + 1}</button>` : ''}${eq}</div>`;
      }).join('');
      const need = XP_CURVE(E.lvl);
      return `<div class="skillcol ${E.learned ? '' : 'locked'}" style="--c:${C.color}"><h3><span>${C.glyph} ${C.he}</span><span>${E.learned ? 'רמה ' + E.lvl : '🔒'}</span></h3>
        ${E.learned ? `<div class="xpbar"><i style="width:${E.lvl >= MAX_LEVEL ? 100 : E.xp / need * 100}%"></i></div><div class="hint" style="font-size:12px;margin-bottom:6px">${E.lvl >= MAX_LEVEL ? 'רמה מקסימלית' : `${Math.floor(E.xp)}/${need} ניסיון`} · נקודות: <b style="color:var(--gold)">${E.points}</b></div>` : `<div class="hint" style="font-size:12px;margin-bottom:6px">${C.style}<br>יתעורר במהלך הסיפור.</div>`}
        ${abs}</div>`;
    };
    const combos = Object.entries(COMBOS).map(([id, C]) => `<div class="ab ${P.comboUnlocked(id) ? 'known' : 'na'}" style="--c:var(--gold)"><div class="t"><span>${ELEMENTS[C.a].glyph}+${ELEMENTS[C.b].glyph} ${C.he}</span><span class="r">${P.comboUnlocked(id) ? (P.combosUsed[id] ? `×${P.combosUsed[id]}` : 'פתוח') : '🔒'}</span></div><div class="d">${C.desc}${P.comboUnlocked(id) ? '' : ` (דורש ${ELEMENTS[C.a].he} ו${ELEMENTS[C.b].he} ברמה 2)`}</div></div>`).join('');
    B.innerHTML = `<div class="skillcols">${ORDER.map(col).join('')}</div><div class="combos"><h3>שילובי יסודות</h3>${combos}</div>`;
    B.querySelectorAll('[data-l]').forEach((b) => b.onclick = () => { P.learn(b.dataset.l); this.tab('skills'); this._hot(true); });
    B.querySelectorAll('[data-eq]').forEach((b) => b.onclick = () => { const [e, s, id] = b.dataset.eq.split('|'); P.equip(e, +s, id); this.tab('skills'); this._hot(true); });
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
    const r = this.game.companion, st = this.game.state, hearts = Math.max(0, Math.min(5, Math.round(st.affinity / 2)));
    B.innerHTML = `<div class="party"><div class="pcard"><h3>ריאה סולוויין</h3><div class="hint">Rhea Solvane · מושבעת האש מחוף הגחלים</div>
      <p>${r?.inParty ? '✔ מצטרפת אלייך למסע' : st.flags.rheaMet ? 'ממתינה ליד מעגל הארבעה' : 'עוד לא פגשת אותה'}</p>
      <div>קשר: <span class="hearts">${'♥'.repeat(hearts)}${'♡'.repeat(5 - hearts)}</span></div>
      <p class="hint">יסוד: אש · כדורי אש וגלי אש. עליזה, נועזת, מחפשת את אחיה שנעלם במקדש הר הגעש.</p>
      ${st.flags.rheaMet ? `<button class="mbtn" id="rheaToggle">${r?.inParty ? 'בקש ממנה לחכות' : 'צרף אותה למסע'}</button>` : ''}</div>
      <div class="pcard" style="opacity:0.45"><h3>חברים נוספים</h3><p class="hint">עוד חברים יצטרפו במסע — לוחם/ת אדמה מהמכרות, נווד/ת אוויר מרמת הרוחות ומרפא/ה מאזור המים.</p></div></div>`;
    const b = $('#rheaToggle'); if (b) b.onclick = () => { r.inParty ? r.leave() : (r.join(), r.teleportNear()); this.tab('party'); };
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
      <h3>על הגרסה</h3><p class="hint">ELEMENTS · פרק 1 (גרסה ראשונה שאפשר לשחק בה): עמק סנוויל — כפר לומנריץ׳, מעגל הארבעה, אגם מירומיר, מפל הכסף, רמת הרוחות והמקדש השבור.
      ארבעת היסודות עם 24 יכולות ו־6 שילובים, משימה ראשית, משימות צד, חברה למסע, אויבים, מזג אוויר ומחזור יום ולילה.</p>`;
    $('#sysSave').onclick = () => { g.save.write(); this.toast('המשחק נשמר'); this.tab('system'); };
    $('#sysLoad').onclick = () => { location.reload(); };
    $('#sysTitle').onclick = () => { g.save.write(); location.reload(); };
  }
}
export const CAPE_COLORS = [0x8a2a1c, 0x24324a, 0x2f5a3a, 0x5a3a6a, 0x6a5232, 0x2a2a2e, 0xb8a888, 0x1f5a6a];
const WEATHER_HE = { clear: 'בהיר', cloudy: 'מעונן', rain: 'גשם', storm: 'סערה', fog: 'ערפל' };
