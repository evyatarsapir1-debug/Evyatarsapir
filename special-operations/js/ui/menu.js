// Main menu, campaign / mission select, briefing with role choice, loadout & uniform, the unit, settings.
import { MISSIONS, ROLES } from '../game/missions.js';
import { TEAM, rankOf } from '../game/unit.js';
import { WEAPONS } from '../game/weapons.js';

const $ = (id) => document.getElementById(id);
export const PRIMARY = ['carbine', 'tavor', 'dmr'];
export const OPTICS = { reddot: 'כוונת השלכה (Red Dot)', acog: 'כוונת מגדילה 2.2x' };
export const UNIFORMS = { acu: ['ACU דיגיטלי', 0xffffff], desert: ['מדבר', 0xf0d6b0], night: ['לילה', 0x8a8f98] };

export class Menu {
  constructor(game) {
    this.G = game;
    document.querySelectorAll('.menu-list button').forEach((b) => b.addEventListener('click', () => this.go(b.dataset.go, b)));
    $('bBack').onclick = () => { this.show(); };
    $('bStart').onclick = () => this.start();
    $('hStart').onclick = () => this.openWorld();
    for (const [id, k, f] of [['setQuality', 'quality'], ['setSens', 'sens', parseFloat], ['setVol', 'vol', parseFloat], ['setFov', 'fov', parseFloat]]) {
      const e = $(id); e.value = game.settings[k]; e.onchange = () => { game.settings[k] = f ? f(e.value) : e.value; game.saveSettings(); if (k === 'quality') game.toast?.('איכות הגרפיקה תתעדכן בטעינה הבאה'); };
    }
    $('setVoice').checked = !!game.settings.voice; $('setVoice').onchange = () => { game.settings.voice = $('setVoice').checked; game.audio.voiceOn = game.settings.voice; game.saveSettings(); };
  }
  show() {
    const G = this.G;
    ['menu'].forEach((s) => $(s).classList.add('show')); $('briefing').classList.remove('show');
    $('rankLine').innerHTML = `דרגה: <b>${rankOf(G.progress.xp)}</b> · ${G.progress.xp} XP · משימות: ${Object.keys(G.progress.done).length}`;
    this.go('home');
  }
  // the game: one open world (free play with operations)
  openWorld() { this.hide(); this.G.startMission(MISSIONS.find((m) => m.id === 'sandbox'), 'operator'); }
  hide() { $('menu').classList.remove('show'); $('briefing').classList.remove('show'); }
  go(what, btn) {
    const G = this.G; G.audio.init();
    document.querySelectorAll('.menu-list button').forEach((b) => b.classList.toggle('on', b.dataset.go === what));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('show'));
    if (what === 'freeroam') { this.brief(MISSIONS.find((m) => m.id === 'base')); return; }
    if (what === 'open' || what === 'sandbox') { this.openWorld(); return; }
    $('p-' + what)?.classList.add('show');
    if (what === 'campaign') {
      $('missionList').innerHTML = MISSIONS.filter((m) => !m.free && !m.open).map((m) => {
        const locked = m.unlockAfter && !G.progress.done[m.unlockAfter];
        return `<div class="mission ${locked ? 'locked' : ''}" data-id="${m.id}"><div class="num">${m.n}</div><div><div class="t">${m.title}</div><div class="d">${m.place} · ${m.timeName}</div>${G.progress.done[m.id] ? '<div class="done">✓ הושלמה</div>' : ''}</div><div class="tag">${locked ? '🔒 נעולה' : m.tag}</div></div>`;
      }).join('') + `<div class="mission locked"><div class="num">04</div><div><div class="t">משמר העיר</div><div class="d">ימ"מ — סיור, מחסום וחילוץ בני ערובה בעיר (שוטר) · בשלב הבא</div></div><div class="tag">🔒 שלב 6</div></div>
        <div class="mission locked"><div class="num">05</div><div><div class="t">עוף 6</div><div class="d">הטסת מסוק, הכנסה ותמיכה אווירית (טייס) · בשלב הבא</div></div><div class="tag">🔒 שלב 6</div></div>`;
      $('missionList').querySelectorAll('.mission[data-id]').forEach((e) => e.onclick = () => { const m = MISSIONS.find((x) => x.id === e.dataset.id); if (!(m.unlockAfter && !G.progress.done[m.unlockAfter])) this.brief(m); });
    }
    if (what === 'loadout') this.loadout();
    if (what === 'unit') $('unitList').innerHTML = TEAM.map((m) => `<div class="member"><div class="n">${m.name}</div><div class="cs">${m.call}</div><div class="r">${m.role}</div><p>${m.bio}</p></div>`).join('') + `<div class="member"><div class="n">אתה</div><div class="cs">${rankOf(G.progress.xp)}</div><div class="r">צלף / לוחם / מפקד — לפי המשימה</div><p>הוצבת לצוות עקרב לפני חודשיים. הלילה המבצע הראשון שלך.</p></div>`;
  }
  loadout() {
    const G = this.G, L = G.loadout, P = G.progress;
    const unlocked = (id) => !WEAPONS[id].unlock || P.unlocks?.[id];
    const grp = (title, key, opts) => `<div class="lo-group"><h4>${title}</h4><div class="lo-opts">${opts.map(([v, t, sub, lock]) => `<div class="lo-opt ${L[key] === v ? 'on' : ''} ${lock ? 'locked' : ''}" data-k="${key}" data-v="${v}" data-lock="${lock ? 1 : ''}"><span>${t}</span><small>${lock ? '🔒 ' + lock : sub}</small></div>`).join('')}</div></div>`;
    $('loadout').innerHTML =
      grp('נשק ראשי (לוחם / מפקד)', 'primary', PRIMARY.map((id) => [id, WEAPONS[id].name, `${WEAPONS[id].mag} כדורים · ${WEAPONS[id].modes.join('/')}`, unlocked(id) ? '' : (id === 'tavor' ? 'השלם את "עין הנץ"' : 'השלם את "פריצה"')])) +
      grp('כוונת', 'optic', Object.entries(OPTICS).map(([k, t]) => [k, t, k === 'acog' ? 'לטווחים בינוניים' : 'מהירה, לטווח קצר'])) +
      grp('מדים', 'uniform', Object.entries(UNIFORMS).map(([k, [t]]) => [k, t, ''])) +
      grp('נשק משני', 'secondary', [['pistol', WEAPONS.pistol.name, '17 כדורים']]) +
      `<div class="lo-group"><h4>צלף (קבוע)</h4><div class="lo-opts"><div class="lo-opt on"><span>${WEAPONS.sniper.name}</span><small>כוונת 6x/12x</small></div></div></div>`;
    $('loadout').querySelectorAll('.lo-opt[data-k]').forEach((e) => e.onclick = () => { if (e.dataset.lock) return; L[e.dataset.k] = e.dataset.v; G.saveProgress(); this.loadout(); });
  }
  brief(m) {
    const G = this.G; this.m = m; this.role = m.roles[0];
    $('menu').classList.remove('show'); $('briefing').classList.add('show');
    $('bCode').textContent = m.code; $('bTitle').textContent = m.title; $('bMeta').textContent = `${m.place} · ${m.timeName}`;
    $('bText').textContent = m.text; $('bObj').innerHTML = m.obj.map((o) => `<li>${o}</li>`).join('');
    const roles = [...m.roles, ...(m.free || m.open ? [] : ['police', 'pilot'])];
    const draw = () => { $('bRoles').innerHTML = roles.map((r) => { const R = ROLES[r], lock = R.locked || !m.roles.includes(r); return `<div class="role ${this.role === r ? 'on' : ''} ${lock ? 'locked' : ''}" data-r="${r}">${R.name}<small>${lock && !R.locked ? 'לא זמין במשימה זו' : R.desc}</small></div>`; }).join('');
      $('bRoles').querySelectorAll('.role').forEach((e) => e.onclick = () => { const r = e.dataset.r; if (ROLES[r].locked || !m.roles.includes(r)) return; this.role = r; draw(); }); };
    draw();
  }
  start() { this.hide(); this.G.startMission(this.m, this.role); }
}
