// Quest engine: quests made of stages (talk to someone, reach a place, hit targets, awaken a monolith, defeat enemies,
// collect things, interact, timed trials), progress tracking, world markers, journal entries, rewards, autosave.
import * as THREE from 'three';

export class Quests {
  constructor(game, defs) { this.game = game; this.defs = defs; this.state = {}; this.tracked = null; this.log = []; }
  get active() { return Object.entries(this.state).filter(([, s]) => !s.done).map(([id]) => id); }
  stageOf(id) { const s = this.state[id]; return s && !s.done ? this.defs[id].stages[s.stage] : null; }
  is(id, stage) { const s = this.state[id]; return !!s && !s.done && s.stage === stage; }
  done(id) { return !!this.state[id]?.done; }
  started(id) { return !!this.state[id]; }
  start(id) {
    if (this.state[id]) return; const D = this.defs[id];
    this.state[id] = { stage: 0, n: 0, done: false };
    if (!this.tracked || D.main) this.tracked = id;
    this.game.hud?.questBanner('משימה חדשה', D.title, D.titleEn); this.game.audio.play('quest');
    this.journal(`התחלת: ${D.title}`);
    this._enter(id); this.game.save?.auto();
  }
  _enter(id) { const st = this.stageOf(id); if (!st) return; st.onStart?.(this.game); if (st.journal) this.journal(st.journal); this.game.hud?.questUpdate(); }
  advance(id) {
    const s = this.state[id], D = this.defs[id]; if (!s || s.done) return;
    D.stages[s.stage].onDone?.(this.game);
    s.stage++; s.n = 0;
    if (s.stage >= D.stages.length) return this.complete(id);
    this.game.audio.play('pickup'); this.game.hud?.toast('✓ ' + (D.stages[s.stage - 1].text || ''));
    this._enter(id); this.game.save?.auto();
  }
  complete(id) {
    const s = this.state[id], D = this.defs[id]; s.done = true;
    const R = D.reward || {};
    if (R.xp) for (const e of this.game.progress.learned) this.game.progress.addXP(e, R.xp);
    if (R.items) for (const [k, n] of Object.entries(R.items)) this.game.inv.add(k, n);
    this.game.hud?.questBanner('המשימה הושלמה', D.title, D.titleEn); this.game.audio.play('quest');
    this.journal(`השלמת: ${D.title}`);
    if (this.tracked === id) this.tracked = this._best();
    D.onComplete?.(this.game); this.game.hud?.questUpdate(); this.game.save?.auto();
  }
  // the quest to follow: the story's main quest first, then any other
  _best() { const A = this.active; return A.find((q) => this.defs[q]?.main) || A[0] || null; }
  journal(t) { this.log.unshift({ t, day: Math.floor(this.game.state.day || 1), time: this.game.sky?.time || 0 }); if (this.log.length > 60) this.log.pop(); }
  // world events feed the active stages
  event(type, data = {}) {
    for (const id of this.active) {
      const st = this.stageOf(id); if (!st || st.type !== type) continue;
      const s = this.state[id];
      if ((type === 'hits' || type === 'cast') && (st.el && data.el !== st.el)) continue;
      if (type === 'light' && data.el !== (st.el?.(this.game) ?? data.el)) continue;
      if (type === 'kill' && st.tag && data.tag !== st.tag) continue;
      if (type === 'collect' && data.item !== st.item) continue;
      if (type === 'interact' && data.id !== st.id) continue;
      if (type === 'talk' && data.id !== st.npc) continue;
      s.n += data.n || 1;
      if (s.n >= (st.count || 1)) this.advance(id); else this.game.hud?.questUpdate();
    }
  }
  // what a stage shows: text with progress
  label(id) { const st = this.stageOf(id), s = this.state[id]; if (!st) return ''; return st.count > 1 ? `${st.text} (${s.n}/${st.count})` : st.text; }
  marker(id = this.tracked) { const st = id && this.stageOf(id); return st?.marker ? st.marker(this.game) : null; }
  update(dt) {
    const g = this.game, p = g.player.pos;
    if (!this.tracked || !this.stageOf(this.tracked)) { const b = this._best(); if (b !== this.tracked) { this.tracked = b; g.hud?.questUpdate(); } }
    for (const id of this.active) {
      const st = this.stageOf(id);
      if (st?.type === 'reach') { const m = st.marker(g); if (m && Math.hypot(p.x - m.x, p.z - m.z) < (st.r || 6)) this.advance(id); }
      if (st?.type === 'trial') st.tick?.(g, dt, this.state[id]);
      if (st?.check && st.check(g)) this.advance(id);
    }
  }
  toJSON() { return { state: this.state, tracked: this.tracked, log: this.log }; }
  // hooks = false: only the data; the stages' onLoad hooks then run with runLoadHooks(), once the world around them is
  // set up (the story's own setup would otherwise move everyone the hooks just placed)
  fromJSON(o, hooks = true) { this.state = o.state || {}; this.tracked = o.tracked; this.log = o.log || []; if (hooks) this.runLoadHooks(); }
  runLoadHooks() { for (const id of this.active) { try { this.stageOf(id)?.onLoad?.(this.game); } catch (e) { console.warn('quest onLoad', id, e); } } }
}

export class Inventory {
  constructor(game) { this.game = game; this.items = {}; }
  add(k, n = 1) { this.items[k] = (this.items[k] || 0) + n; this.game.hud?.toast(`+${n} ${ITEMS[k]?.he || k}`); this.game.audio.play('pickup'); this.game.quests?.event('collect', { item: k, n }); }
  take(k, n = 1) { if ((this.items[k] || 0) < n) return false; this.items[k] -= n; return true; }
  count(k) { return this.items[k] || 0; }
  use(k) {
    if (k === 'draught' && this.take('draught')) { this.game.player.heal(55); this.game.player.energy = Math.min(100, this.game.player.energy + 30); this.game.hud?.toast('שתית שיקוי ריפוי: +55 בריאות'); this.game.audio.play('pickup'); return true; }
    return false;
  }
}
export const ITEMS = {
  moonpetal: { he: 'עלה ירח', en: 'Moonpetal', icon: '🌸', desc: 'פרח שזוהר באור כסוף. המרפאה מירה משתמשת בו לשיקויים.' },
  draught: { he: 'שיקוי ריפוי', en: 'Healing Draught', icon: '🧪', desc: 'מחזיר 55 בריאות ו־30 אנרגיה. מקש H.' },
  amulet: { he: 'קמע החותם הרביעי', en: 'Fourfold Seal', icon: '🔶', desc: 'הקמע הסדוק שנמצא איתך על חוף האגם. הוא מגיב ליסודות.' },
};
