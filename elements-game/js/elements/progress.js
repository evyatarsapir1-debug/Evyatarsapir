// Progression: which elements you have awakened, experience and level per element, skill points, learned abilities
// and their ranks (each rank: more power, cheaper), the four equipped slots per element, unlocked combinations, and
// mastery counters for the journal.
import { ABILITIES, ELEMENTS, XP_CURVE, MAX_LEVEL, LOADOUTS, COMBOS, ORDER, MODES, ROLES, TRIALS, LADDER, SPECIAL_OF, GRAND_OF, UNLOCK_LEVELS } from './defs.js';

export class Progress {
  constructor(game) {
    this.game = game;
    this.reset('water');
  }
  reset(start) {
    this.start = start; this.active = start;
    this.el = {}; for (const e of ORDER) this.el[e] = { learned: e === start, xp: 0, lvl: 1, points: 0, uses: 0 };
    this.known = {};          // ability id -> rank (1..3)
    this.slots = JSON.parse(JSON.stringify(LOADOUTS));
    this.mode = { water: 'combat', fire: 'combat', earth: 'combat', air: 'combat' };
    this.calm = true;   // the Normal button: air uses its everyday buttons (power, flight, glider); false = the four air powers
    this.trials = {};
    this.combosUsed = {};
    this._grantFree(start);
  }
  // spells open by level along the element's ladder: level L knows the first L+1 (air also always has the double jump)
  _grantFree(e) {
    const L = LADDER[e], n = Math.min(L.length, this.el[e].lvl + 2), fresh = [];
    for (let i = 0; i < n; i++) if (!this.known[L[i]]) { this.known[L[i]] = 1; fresh.push(L[i]); }
    if (e === 'air') this.known.air_jump ||= 1;
    this.known[SPECIAL_OF[e]] ||= 1; this.known[GRAND_OF[e]] ||= 1;
    if (!this.selected || !this.known[this.selected]) this.selected = L[0];
    return fresh;
  }
  learnElement(e) {
    if (this.el[e].learned) return false;
    this.el[e].learned = true; this._grantFree(e);
    this.game.hud?.banner(`${ELEMENTS[e].glyph} התעורר יסוד חדש: ${ELEMENTS[e].he}`, `You awakened ${ELEMENTS[e].en}`);
    this.game.audio.play('level'); this.game.save?.auto();
    return true;
  }
  // the spells shown in the bar: every known active spell, element by element, in ladder order
  get spellbar() { const out = [], temp = this.avatarTemp(); for (const e of this.elementOrder) for (const id of LADDER[e]) if ((this.el[e].learned && this.known[id] || temp.includes(id)) && ABILITIES[id].kind !== 'passive') out.push(id); return out; }
  // starting element first, then the others in the order they awaken
  get elementOrder() { const rest = ['water', 'earth', 'fire', 'air'].filter((e) => e !== this.start); return [this.start, ...rest]; }
  // level of the starting element at which each locked element awakens
  unlockLevel(e) { const i = this.elementOrder.indexOf(e) - 1; return i >= 0 ? UNLOCK_LEVELS[i] : 1; }
  _checkUnlocks() { return; /* elements are now awakened by their teachers along the journey */ const L = this.el[this.start].lvl; for (const e of this.elementOrder.slice(1)) if (!this.el[e].learned && L >= this.unlockLevel(e)) this.learnElement(e); }
  // in the Avatar State every element answers: its first spells are usable even before the element awakens
  // (the power makes what he has learned stronger; it does not lend him elements no teacher has shown him yet)
  avatarTemp() { const out = []; return out; if (!this.game.avatar?.active) return out; for (const e of this.elementOrder) if (!this.el[e].learned) for (const id of LADDER[e].slice(0, 3)) if (ABILITIES[id].kind !== 'passive') out.push(id); return out; }
  canUse(id) { if (id === 'bloodbend' && this.el.water.learned) return true; return !!id && (!!this.known[id] || this.avatarTemp().includes(id) || (id === 'avatar_burst' && !!this.game.avatar?.active)); }
  select(id) { if (!this.canUse(id)) return false; this.selected = id; this.active = ABILITIES[id].el; return true; }
  get learned() { return ORDER.filter((e) => this.el[e].learned); }
  canLearn(id) { const A = ABILITIES[id]; const E = this.el[A.el]; return E.learned && !this.known[id] && E.lvl >= A.lvl && E.points > 0 && (!A.rare || this.rareUnlocked(id)); }
  // Bloodbending: only after the first chapter (the vision at the heartstone) and water level 5
  rareUnlocked(id) { return id === 'bloodbend' ? !!this.game.quests?.done('main1') && this.el.water.learned : true; }
  canRankUp(id) { const A = ABILITIES[id], E = this.el[A.el]; return this.known[id] && this.known[id] < 3 && E.points > 0 && A.kind !== 'passive' && E.lvl >= A.lvl + this.known[id]; }
  learn(id) {
    const A = ABILITIES[id], E = this.el[A.el];
    if (this.canLearn(id)) { E.points--; this.known[id] = 1; this.game.audio.play('pickup'); this.game.hud?.toast(`למדת: ${A.he}`); this._autoSlot(id); return true; }
    if (this.canRankUp(id)) { E.points--; this.known[id]++; this.game.audio.play('pickup'); this.game.hud?.toast(`${A.he} שודרג לדרגה ${this.known[id]}`); return true; }
    return false;
  }
  _autoSlot(id) {
    const A = ABILITIES[id]; if (A.kind === 'passive') return;
    const s = this.slots[A.el][A.mode]; const free = s.findIndex((x) => !x || !this.known[x]);
    if (free >= 0) s[free] = id;
  }
  // can this ability sit in a slot of that element and mode?
  fits(id, el, mode) { const A = ABILITIES[id]; return !!A && A.el === el && A.kind !== 'passive' && (A.mode === mode || A.both); }
  equip(el, mode, role, id) {
    if (!this.known[id] || !this.fits(id, el, mode)) return false;
    const s = this.slots[el][mode], o = s.indexOf(id); if (o >= 0) s[o] = s[role]; s[role] = id; return true;
  }
  // air combat mode (chosen with the Air button; the Normal button returns to the everyday buttons)
  // water in combat: the Power button and two more water buttons, like air's
  waterCombat() { return this.active === 'water' && this.activeMode !== 'special' && !!this.el.water?.learned && this.calm === false; }
  airCombat() { return this.active === 'air' && this.activeMode !== 'special' && !!this.el.air?.learned && this.calm === false; }
  // the glider belongs to the Normal button only (never with the air powers, another element or the Avatar State)
  gliderOK() { const g = this.game; return this.active === 'air' && this.calm !== false && !(g.avatar?.active && !g.cinema?.active); }
  get activeMode() { return this.mode[this.active] || 'combat'; }
  setMode(m, el = this.active) { if (!MODES[el][m]) return false; this.mode[el] = m; return true; }
  toggleMode() { return this.setMode(this.activeMode === 'combat' ? 'special' : 'combat'); }
  loadout(el = this.active, mode = this.mode[el]) { return this.slots[el][mode]; }
  slotAbility(role) { const id = this.loadout()?.[role]; return id && this.known[id] ? id : null; }
  has(id) { return !!this.known[id]; }
  rank(id) { return this.known[id] || 0; }
  power(id) { const A = ABILITIES[id], r = this.rank(id); let p = 1 + (r - 1) * 0.25 + (this.el[A.el].lvl - 1) * 0.06; if (A.el === 'fire' && this.start === 'fire') p *= 1.12; return p; }
  cost(id) { return ABILITIES[id].cost * (1 - (this.rank(id) - 1) * 0.12); }
  addXP(e, n) {
    const E = this.el[e]; if (!E.learned || E.lvl >= MAX_LEVEL) return;
    E.xp += n; let up = false;
    while (E.lvl < MAX_LEVEL && E.xp >= XP_CURVE(E.lvl)) { E.xp -= XP_CURVE(E.lvl); E.lvl++; E.points++; up = true; }
    this.game.hud?.xp(e, n);
    if (up) {
      this.game.hud?.banner(`${ELEMENTS[e].glyph} ${ELEMENTS[e].he} — רמה ${E.lvl}`, `${ELEMENTS[e].en} level ${E.lvl} · נקודת מיומנות חדשה (K)`);
      this.game.audio.play('level'); this.game.companion?.bark('levelup');
      this._checkUnlocks();
      // a new spell joins the spell bar
      const fresh = this._grantFree(e).filter((id) => ABILITIES[id].kind !== 'passive');
      if (fresh.length) { this.selected = fresh[0]; this.active = e; setTimeout(() => this.game.hud?.banner(`כשף חדש: ${fresh.map((id) => ABILITIES[id].he).join(', ')}`, 'עכשיו הוא המכה הרביעית בקומבו של כפתור הכוח'), 1800); this.game.hud?.spellsChanged?.(); }
      this.game.save?.auto();
    }
  }
  useAbility(e) { this.el[e].uses++; if (this.el[e].uses % 5 === 0) this.addXP(e, 2); }
  comboUnlocked(id) { const C = COMBOS[id]; if (this.game.avatar?.active) return true; return this.el[C.a].learned && this.el[C.b].learned && this.el[C.a].lvl >= 2 && this.el[C.b].lvl >= 2; }
  comboUsed(id) { if (!this.combosUsed[id]) { this.combosUsed[id] = 1; this.addXP(COMBOS[id].a, 40); this.addXP(COMBOS[id].b, 40); } else this.combosUsed[id]++; }
  setActive(e) { if (this.el[e]?.learned) { this.active = e; return true; } return false; }
  cycle(dir = 1) { const L = this.learned; if (L.length < 2) return false; const i = L.indexOf(this.active); this.active = L[(i + dir + L.length) % L.length]; return true; }
  // element mode training: progress towards a goal, reward experience and a skill point once
  trial(key, n = 1) {
    const T = TRIALS[key]; if (!T) return; const e = key.split('.')[0]; if (!this.el[e].learned) return;
    const t = this.trials[key] ||= { n: 0, done: false }; if (t.done) return;
    t.n = Math.min(T.goal, t.n + n);
    if (t.n >= T.goal) { t.done = true; this.el[e].points++; this.addXP(e, 80); this.game.hud?.banner(`אימון הושלם: ${T.he}`, `+1 נקודת מיומנות ב${ELEMENTS[e].he}`); this.game.audio.play('quest'); }
  }
  toJSON() { return { selected: this.selected, start: this.start, active: this.active, el: this.el, known: this.known, slots: this.slots, mode: this.mode, calm: this.calm, combosUsed: this.combosUsed, trials: this.trials }; }
  fromJSON(o) {
    Object.assign(this, JSON.parse(JSON.stringify(o)));
    // saves from before the mode system: 4 slots per element -> two loadouts of 5
    for (const e of ORDER) if (Array.isArray(this.slots?.[e]) || !this.slots?.[e]?.special) { this.slots ||= {}; this.slots[e] = JSON.parse(JSON.stringify(LOADOUTS[e])); }
    this.mode ||= { water: 'combat', fire: 'combat', earth: 'combat', air: 'combat' }; this.trials ||= {};
    for (const e of ORDER) if (this.el[e].learned) this._grantFree(e);
  }
}
