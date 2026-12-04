// Saving and loading: position, time of day, weather, hero appearance, elements / levels / abilities / slots, quests and
// journal, story choices and flags, companion and relationship, inventory. Autosaves on progress and every minute.
const KEY = 'elements_save_v1';
export class Save {
  constructor(game) { this.game = game; this.timer = 60; }
  exists() { try { return !!localStorage.getItem(KEY); } catch { return false; } }
  read() { try { return JSON.parse(localStorage.getItem(KEY)); } catch { return null; } }
  info() { const s = this.read(); if (!s) return ''; return new Date(s.savedAt).toLocaleString('he-IL'); }
  data() {
    const g = this.game, p = g.player;
    return {
      v: 1, savedAt: Date.now(), state: g.state, progress: g.progress.toJSON(), quests: g.quests.toJSON(), inv: g.inv.items,
      pos: p.mount ? [p.mount.pos.x - Math.cos(p.mount.yaw) * 3, g.terrain.heightAt(p.mount.pos.x, p.mount.pos.z), p.mount.pos.z + Math.sin(p.mount.yaw) * 3, p.yaw] : [p.pos.x, p.pos.y, p.pos.z, p.yaw],
      bison: g.bison?.toJSON(), avatarCool: g.avatar?.cool, hp: p.hp, time: g.sky.time, weather: g.sky.weather,
      companion: { inParty: g.companion?.inParty, pos: g.companion ? [g.companion.pos.x, g.companion.pos.z] : null },
      companion2: g.companion2 ? { inParty: g.companion2.inParty } : null,
      ivo: g.ivoAt || 'village', monoliths: Object.fromEntries(Object.entries(g.village.monoliths).map(([k, m]) => [k, m.lit])), heart: g.state.flags.heartLit || 0,
    };
  }
  write() { if (!this.game.player || this.game.state.phase !== 'playing') return; try { localStorage.setItem(KEY, JSON.stringify(this.data())); } catch (e) { console.warn('save failed', e); } }
  auto() { clearTimeout(this._t); this._t = setTimeout(() => this.write(), 400); }
  update(dt) { this.timer -= dt; if (this.timer < 0) { this.timer = 60; this.write(); } }
  clear() { try { localStorage.removeItem(KEY); } catch {} }
}
