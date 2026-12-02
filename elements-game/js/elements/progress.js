// Progression: which elements you have awakened, experience and level per element, skill points, learned abilities
// and their ranks (each rank: more power, cheaper), the four equipped slots per element, unlocked combinations, and
// mastery counters for the journal.
import { ABILITIES, ELEMENTS, XP_CURVE, MAX_LEVEL, LOADOUTS, COMBOS, ORDER, MODES, ROLES, TRIALS } from './defs.js';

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
    this.trials = {};
    this.combosUsed = {};
    this._grantFree(start);
  }
  _grantFree(e) { for (const [id, A] of Object.entries(ABILITIES)) if (A.el === e && A.lvl <= 1) this.known[id] ||= 1; }
  learnElement(e) {
    if (this.el[e].learned) return false;
    this.el[e].learned = true; this._grantFree(e);
    this.game.hud?.banner(`${ELEMENTS[e].glyph} התעורר יסוד חדש: ${ELEMENTS[e].he}`, `You awakened ${ELEMENTS[e].en}`);
    this.game.audio.play('level'); this.game.save?.auto();
    return true;
  }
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
      const nowAvail = Object.entries(ABILITIES).filter(([, A]) => A.el === e && A.lvl === E.lvl).map(([, A]) => A.he);
      if (nowAvail.length) setTimeout(() => this.game.hud?.toast(`יכולת חדשה זמינה ללימוד: ${nowAvail.join(', ')}`), 2500);
      this.game.save?.auto();
    }
  }
  useAbility(e) { this.el[e].uses++; if (this.el[e].uses % 5 === 0) this.addXP(e, 2); }
  comboUnlocked(id) { const C = COMBOS[id]; return this.el[C.a].learned && this.el[C.b].learned && this.el[C.a].lvl >= 2 && this.el[C.b].lvl >= 2; }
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
  toJSON() { return { start: this.start, active: this.active, el: this.el, known: this.known, slots: this.slots, mode: this.mode, combosUsed: this.combosUsed, trials: this.trials }; }
  fromJSON(o) {
    Object.assign(this, JSON.parse(JSON.stringify(o)));
    // saves from before the mode system: 4 slots per element -> two loadouts of 5
    for (const e of ORDER) if (Array.isArray(this.slots?.[e]) || !this.slots?.[e]?.special) { this.slots ||= {}; this.slots[e] = JSON.parse(JSON.stringify(LOADOUTS[e])); }
    this.mode ||= { water: 'combat', fire: 'combat', earth: 'combat', air: 'combat' }; this.trials ||= {};
    for (const e of ORDER) if (this.el[e].learned) this._grantFree(e);
  }
}
