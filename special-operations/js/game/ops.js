// Operations in the open world. No missions: the sector is yours. When you and your army close in on an enemy
// position, the picture goes widescreen for a short briefing (spoken in English, Hebrew subtitles, can be skipped).
// Then the team takes a start line near the target and goes in - and there is nothing to choose: you go in with
// them, or stay out and cover them with the sniper rifle, just by doing it. Hostages are held in rooms behind shut
// doors (the apartment blocks, the houses on the main street): breach, clear the room, free them. When the place
// is clear: a short debrief, the hostages are taken out, the team comes back to you.
import * as THREE from 'three';
import { heightAt } from '../world/terrain.js';
import { Hostage } from '../ai/agents.js';
import { Human } from '../people/human.js';
import { HQ } from './unit.js';

const $ = (id) => document.getElementById(id);
const rnd = (a, b) => a + Math.random() * (b - a);
const pick = (a) => a[Math.floor(Math.random() * a.length)];

// what each position is, in English (spoken) and Hebrew (subtitles)
const BRIEF = {
  cp: { en: 'NORTH ROAD CHECKPOINT', lines: [['hq', 'Scorpion, Eagle. Armed checkpoint on the north road. Six hostiles behind sandbags.', 'עקרב, כאן נשר. מחסום חמוש על הכביש הצפוני. שישה מחבלים מאחורי שקי חול.'], ['hq', 'They control the only road to the village. Clear it.', 'הם שולטים בכביש היחיד לכפר. נקו אותו.']] },
  camp: { en: 'WESTERN DESERT CAMP', lines: [['hq', 'Scorpion, Eagle. Enemy camp in the western desert. Nine fighters, a watchtower and vehicles.', 'עקרב, כאן נשר. מחנה אויב במדבר המערבי. תשעה לוחמים, מגדל שמירה ורכבים.'], ['hq', 'Take out the tower guard first, or he wakes the whole camp.', 'תורידו קודם את השומר במגדל, אחרת הוא מעיר את כל המחנה.']] },
  depot: { en: 'THE WEAPONS DEPOT', lines: [['hq', 'Eagle to Scorpion. That is the weapons depot. Twelve guards, two towers, a sniper on the roof.', 'נשר לעקרב. זה מחסן הנשק. שנים־עשר שומרים, שני מגדלים, צלף על הגג.'], ['hq', 'That is where the rockets come from. Shut it down.', 'משם מגיעות הרקטות. סגרו את המקום.']] },
  radar: { en: 'ANTENNA POST — EAST HILLS', lines: [['hq', 'Scorpion, antenna post on the eastern hills. There is a sniper in the tower. Watch for the glint.', 'עקרב, עמדת האנטנה בגבעות המזרחיות. יש צלף במגדל. חפשו את הנצנוץ.'], ['hq', 'Seven hostiles. Take the antenna and they are blind.', 'שבעה מחבלים. בלי האנטנה — הם עיוורים.']] },
  ridge: { en: 'SNIPER NEST — WEST RIDGE', lines: [['hq', 'Scorpion, sniper nest on the western ridge. Two shooters and a spotter. They see everything.', 'עקרב, קן צלפים ברכס המערבי. שני צלפים ותצפיתן. הם רואים הכל.'], ['hq', 'Move cover to cover. Do not give them a clean shot.', 'תתקדמו ממחסה למחסה. אל תתנו להם ירייה נקייה.']] },
  village: { en: 'KAFR SAHIL', lines: [['hq', 'Eagle to Scorpion. Kafr Sahil, their stronghold. Fifteen fighters between the houses, lookouts on the roofs.', 'נשר לעקרב. כפר סאחל, המעוז שלהם. חמישה־עשר לוחמים בין הבתים, תצפיתנים על הגגות.'], ['hq', 'Drop the lookouts from range, then go house to house.', 'הורידו את התצפיתנים מרחוק, ואז בית אחרי בית.']] },
  tower: { en: 'APARTMENT BLOCK — HOSTAGE RESCUE', lines: [['hq', 'Scorpion, Eagle. Apartment block in the town quarter. They are holding twelve hostages on three floors.', 'עקרב, כאן נשר. בניין מגורים ברובע העירוני. הם מחזיקים שנים־עשר חטופים בשלוש קומות.'], ['hq', 'Two apartments on every floor, five gunmen in each. The stairs are guarded.', 'שתי דירות בכל קומה, חמישה חמושים בכל אחת. המדרגות שמורות.'], ['hq', 'Bring them home. All of them.', 'תחזירו אותם הביתה. את כולם.']] },
  houses: { en: 'MAIN STREET — HOSTAGE RESCUE', lines: [['hq', 'Scorpion, two houses on the main street. Hostages in every room. Two in each, with two guards.', 'עקרב, שני בתים ברחוב הראשי. חטופים בכל חדר. שניים בכל חדר, עם שני שומרים.'], ['hq', 'Go in fast. Watch your fire near the hostages.', 'נכנסים מהר. זהירות באש ליד החטופים.']] },
  tower2: { en: 'SOUTH BLOCK — HOSTAGE RESCUE', lines: [['hq', 'Scorpion, Eagle. The block across the street. Four floors, sixteen hostages, the doors are shut.', 'עקרב, כאן נשר. הבניין מעבר לרחוב. ארבע קומות, שישה־עשר חטופים, הדלתות סגורות.'], ['hq', 'Breach every door, clear every room. Up the stairs, floor by floor.', 'פורצים כל דלת, מטהרים כל חדר. במדרגות למעלה, קומה אחרי קומה.']] },
  houses2: { en: 'ACROSS THE STREET — HOSTAGE RESCUE', lines: [['hq', 'Scorpion, two more houses across the street. Hostages in every room, the doors are locked.', 'עקרב, עוד שני בתים מעבר לרחוב. חטופים בכל חדר, הדלתות נעולות.'], ['hq', 'Kick them in and go. Fast and clean.', 'בועטים בדלת ונכנסים. מהר ונקי.']] },
};
const ASK = [['lead', 'Copy, Eagle. We move to the start line and go in. Boss, join us inside, or cover us from out here. Your call.', 'קיבלתי, נשר. אנחנו בקו הזינוק ונכנסים. המפקד — תצטרף אלינו פנימה, או תחפה עלינו מבחוץ. איך שתרצה.'],
  ['lead', 'Roger. We are going in. Come with us, or get on the rifle and watch the windows.', 'רוג׳ר. אנחנו נכנסים. בוא איתנו, או קח את הרובה ותשמור על החלונות.']];

export class Ops {
  constructor(game, mission) {
    this.G = game; this.M = mission; this.active = null; this.t0 = game.time; this.film = game.film; this.mode = null;
  }
  get team() { return this.M.team.filter((a) => !a.dead); }
  lead() { return this.team[0]; }
  // ------------------------------------------------------------------------------------------- the opening
  intro() {
    if (this.G.quiet) return;
    const G = this.G, L = this.lead(), sp = G.world.spots.spawnBase;
    const shots = [aerial(sp.x + 10, sp.z - 20, 1.2, 120, 60, 70, 34), this.teamShot()];
    this.film.play({
      tag: 'SECTOR 7 · OPEN WORLD', shots,
      lines: [['hq', 'Scorpion, this is Eagle. No set missions today. The whole sector is yours.', 'עקרב, כאן נשר. אין משימות היום. כל הגזרה שלכם.', 0],
        ['hq', 'Hostile positions are on your map. Pick a target and move out. We will brief you on the way.', 'עמדות האויב מסומנות לכם במפה. בחרו יעד וצאו. נתדרך אתכם בדרך.', 0],
        ['lead', 'You heard the man. Vehicles are out back. Let\'s go to work.', 'שמעתם אותו. הרכבים מאחורה. יאללה לעבודה.', 1]],
      who: { lead: L },
    }, () => {});
  }
  // ------------------------------------------------------------------------------------------- each frame
  update(dt) {
    const G = this.G, P = G.player, M = this.M;
    if (G.state !== 'playing' || P.dead) return;
    // F frees the hostages of the room you stand in (every frame, not only on the slower checks below)
    if (this._prR && !P.vehicle && G.input.hit('KeyF')) { G.input.pressed.delete('KeyF'); const R = this._prR; this._prR = null; this._pr = false; G.hud.prompt(''); if (!R.freed) this.free(R, 'player'); }
    if ((this.tk = (this.tk || 0) - dt) > 0) return; this.tk = 0.25;
    const A = this.active;
    if (A) this.track(A, dt);
    if (window.__test && !window.__opsTest) return;
    if (G.time - this.t0 < 12 || this.busy) return;
    const inBase = Math.abs(P.pos.x) < 150 && P.pos.z > -130 && P.pos.z < 135;
    if (inBase || (A && Math.hypot(A.z.x - P.pos.x, A.z.z - P.pos.z) < 450)) return;   // still busy at the last one
    // the nearest position you are closing in on
    let best = null, bd = 1e9;
    for (const z of M.zones) {
      if (z === A?.z || z.state === 'clear' || z.briefed) continue;
      const d = Math.hypot(z.x - P.pos.x, z.z - P.pos.z), trig = z.lazy ? 330 : Math.min(z.act - 20, 360);
      if (d < trig && d < bd) { bd = d; best = z; }
    }
    if (!best) return;
    if (A) this.abandon(A);
    this.brief(best);
  }
  // ------------------------------------------------------------------------------------------- the briefing
  async brief(z) {
    const G = this.G, M = this.M; z.briefed = true; this.busy = true;
    const B = BRIEF[z.id] || { en: z.name, lines: [['hq', 'Scorpion, enemy position ahead. Clear it.', `עקרב, עמדת אויב לפניכם: ${z.name}. נקו אותה.`]] };
    const ready = z.state === 'idle' ? M.populate(z) : Promise.resolve();
    const A = this.active = { z, mode: null, t0: G.time, freed: 0, lost: 0, rooms: [] };
    const Y = z.y ?? heightAt(z.x, z.z);
    const shots = [aerial(z.x, z.z, Math.atan2(G.player.pos.x - z.x, G.player.pos.z - z.z) + 0.6, z.lazy ? 110 : 170, z.lazy ? 55 : 80, z.lazy ? 60 : 100, z.lazy ? 30 : 45, Y), this.teamShot()];
    const lines = B.lines.map((l) => [...l, 0]).concat([[...pick(ASK), 1]]);
    // the quiet open world: no film, no words - the place fills up and the team goes with you
    if (G.quiet) { await ready; this.busy = false; A.rooms = z.rooms || []; A.hunt = { list: z.list }; await this.goIn(A); return; }
    G.audio.ui?.('objective');
    await new Promise((res) => this.film.play({
      tag: `OPERATION · ${B.en}`, shots, lines,
      who: { lead: this.lead() },
    }, (choice) => res(choice))).then(async () => {
      await ready; this.busy = false;
      A.rooms = z.rooms || []; A.hunt = { list: z.list };
      await this.goIn(A);
    });
  }
  // no choice to make: the team takes the start line and goes in; you join them inside, or cover them from where
  // you are (the sniper rifle is in your kit) - just by what you do
  async goIn(A) {
    const G = this.G, P = G.player, z = A.z; A.mode = 'free';
    // the team stays with you, whatever happens: they come in behind you and fight beside you. To send them in on
    // their own there are the orders (T)
    for (const a of this.team) { a.huntOp = A.hunt; if (a.order === 'hold' || a.order === 'move') { a.order = 'follow'; a.settled = null; } }
    if (!P.inv.includes('sniper')) P.inv.push('sniper');
    if (!P.ammo.sniper) P.ammo.sniper = { mag: 5, res: 40 };
    A.spot = this.overwatch(z);
    if (!G.quiet) G.hud.toast('🪖 הצוות איתך', A.rooms.length ? 'חסל את המחבלים ושחרר את החטופים — הצוות בא אחריך' : 'חסל את המחבלים — הצוות בא אחריך', 4);
  }
  goTeam(A) {
    const G = this.G, L = this.lead(); A.mode = 'team';
    for (const a of this.team) { a.huntOp = A.hunt; }

  }
  // you take the high ground with the rifle; the team goes in
  async goSniper(A) {
    const G = this.G, P = G.player, V = G.vehicles, z = A.z; A.mode = 'sniper';
    const spot = this.overwatch(z);
    await this.film.fade(true);
    V.forceOut(true);
    P.pos.set(spot.x, G.physics.groundAt(spot.x, spot.z), spot.z); P.vel.set(0, 0, 0);
    P.yaw = Math.atan2(-(spot.tx - spot.x), -(spot.tz - spot.z)); P.pitch = Math.atan2(spot.ty - (P.pos.y + 1.05), Math.hypot(spot.tx - spot.x, spot.tz - spot.z));
    if (!P.inv.includes('sniper')) { P.inv.push('sniper'); }
    if (!P.ammo.sniper) P.ammo.sniper = { mag: 5, res: 40 };
    P.cur = 'sniper'; P.reloadT = 0; P.mode = 0; G.vm.equip('sniper'); P.setStance(spot.prone ? 2 : 1);
    // the team: out of the cars, to a start line close to the target
    const st = this.stagePoint(z, spot), team = this.team;
    team.forEach((a, i) => {
      if (a.seatedIn) V.unseat(a, true); if (a.board) { a.board.seat.res = null; a.board = null; }
      a.script = null; a.breach = null; a.returning = false; a.huntOp = A.hunt;
      a.h.setPos(st.x + (i % 3 - 1) * 1.6, st.z + Math.floor(i / 3) * 1.6, Math.atan2(z.x - st.x, z.z - st.z));
      a.order = 'hold'; a.holdAt = { x: a.pos.x, z: a.pos.z }; a.holdFace = Math.atan2(z.x - st.x, z.z - st.z); a.stop();
    });
    A.goT = G.time + 7; A.stage = st;
    await this.film.fade(false);
    G.hud.toast('🎯 עמדת צליפה', `${Math.round(Math.hypot(spot.tx - spot.x, spot.tz - spot.z))} מ׳ מהיעד · הצוות מתקדם בעוד רגע`, 3.5);
    const L = this.lead(); if (L) G.radio.say(L.who, 'אנחנו בקו הזינוק. תגיד כשאתה בעמדה — בעוד כמה שניות אנחנו זזים. תוריד לנו כל מי שמרים ראש.');
  }
  // high ground 170 – 280 m out with the most gunmen in plain view
  overwatch(z) {
    const G = this.G, ph = G.physics, nav = G.nav, Y = z.y ?? heightAt(z.x, z.z);
    const live = z.list.filter((e) => !e.dead), tg = (live.length ? live : [{ pos: new THREE.Vector3(z.x, Y, z.z) }]).slice(0, 14).map((e) => ({ x: e.pos.x, y: e.pos.y + 1.2, z: e.pos.z }));
    let best = null;
    for (let i = 0; i < 36; i++) for (const R of [180, 230, 280]) {
      const a = i / 36 * Math.PI * 2, x = z.x + Math.sin(a) * R, zz = z.z + Math.cos(a) * R;
      if (!nav.freeAt(x, zz) || (Math.abs(x) < 160 && zz > -140 && zz < 145) || G.world.buildings?.some((b) => b.inside(x, zz, 3))) continue;
      const y = heightAt(x, zz); let vis = 0;
      // flat enough to lie or kneel on (on a dune face the view would dig into the sand)
      if (Math.max(...[[2.5, 0], [-2.5, 0], [0, 2.5], [0, -2.5], [1.8, 1.8], [-1.8, -1.8]].map(([a, b]) => Math.abs(heightAt(x + a, zz + b) - y))) > 0.6) continue;
      for (const t of tg) if (ph.clear({ x, y: y + 1.05, z: zz }, t)) vis++;
      const s = vis * 10 + (y - Y) * 0.5 - R * 0.01;
      if (!best || s > best.s) best = { s, x, z: zz, prone: false };
    }
    const c = tg.reduce((o, t) => ({ x: o.x + t.x / tg.length, y: o.y + t.y / tg.length, z: o.z + t.z / tg.length }), { x: 0, y: 0, z: 0 });
    if (!best) { const P = G.player.pos, a = Math.atan2(P.x - z.x, P.z - z.z); best = { x: z.x + Math.sin(a) * 200, z: z.z + Math.cos(a) * 200, prone: false }; }
    return { ...best, tx: c.x, ty: c.y, tz: c.z };
  }
  // where the team waits for the go: close, but out of sight of every gunman
  stagePoint(z, spot) {
    const G = this.G, nav = G.nav, ph = G.physics, a0 = Math.atan2(spot.x - z.x, spot.z - z.z), live = z.list.filter((e) => !e.dead);
    let fall = null;
    for (const R of z.lazy ? [40, 55, 70, 90] : [z.r + 40, z.r + 65, z.r + 95, z.r + 130]) for (const da of [0.5, -0.5, 0.9, -0.9, 0, 1.4, -1.4, 2, -2]) {
      const x = z.x + Math.sin(a0 + da) * R, zz = z.z + Math.cos(a0 + da) * R;
      if (!nav.freeAt(x, zz) || !nav.freeAt(x + 2, zz) || !nav.freeAt(x, zz + 2) || G.world.buildings?.some((b) => b.inside(x, zz, 2))) continue;
      const y = ph.groundAt(x, zz);
      if (live.every((e) => { const q = e.h.eyePos(new THREE.Vector3()); return Math.hypot(q.x - x, q.z - zz) > Math.min(240, e.view + 12) || !ph.clear(q, { x, y: y + 1.0, z: zz }); })) return { x, z: zz };
      fall ||= { x, z: zz };
    }
    return fall || { x: z.x + Math.sin(a0) * 60, z: z.z + Math.cos(a0) * 60 };
  }
  // ------------------------------------------------------------------------------------------- during it
  track(A, dt) {
    const G = this.G, P = G.player, z = A.z;
    // sniper mode: the team goes in
    if (A.goT && G.time > A.goT) {
      A.goT = 0; const L = this.lead();
      for (const a of this.team) { a.order = 'hunt'; a.huntOp = A.hunt; a.prey = null; }
      if (L) G.radio.say(L.who, A.rooms.length ? 'נכנסים.' : 'מתקדמים.');
    }
    // hostages: a room whose guards are all down can be freed (by you, F, or by a teammate who gets there)
    let prompt = null;
    for (const R of A.rooms) {
      if (R.freed || !R.hostages.length) continue;
      if (R.guards.some((e) => !e.dead)) continue;
      const near = (p) => R.hostages.some((h) => !h.dead && Math.hypot(h.pos.x - p.x, h.pos.z - p.z) < 2.8 && Math.abs(h.pos.y - p.y) < 1.6);
      if (!P.vehicle && near(P.pos)) { prompt = R; continue; }
      const mate = this.team.find((a) => near(a.pos)); if (mate) this.free(R, mate);
    }
    this._prR = prompt;
    if (prompt) { G.hud.prompt(`<b>F</b> 🔓 שחרר את החטופים (${prompt.hostages.filter((h) => !h.dead).length})`); this._pr = true; }
    else if (this._pr) { this._pr = false; if (!G.hud.owner) G.hud.prompt(''); }
    // the status line (top right): what is left
    const alive = z.list.filter((e) => !e.dead).length, H = A.rooms.flatMap((r) => r.hostages), held = H.filter((h) => !h.dead && h.agent.state === 'captive').length;
    const txt = `${z.name} · ${alive ? `${alive} מחבלים` : 'נקי'}${H.length ? ` · חטופים: ${H.length - held - A.lost}/${H.length} שוחררו` : ''}`;
    if (txt !== this._txt && !G.quiet) { this._txt = txt; G.hud.objective('מבצע', txt, true); this.M.obj = txt; this.M.objTarget = alive ? z.list.filter((e) => !e.dead) : null; }
    // done: every gunman down (the team frees whoever is still held)
    if (!alive && z.list.length && !A.done) {
      A.done = true; for (const R of A.rooms) if (!R.freed && R.hostages.some((h) => !h.dead)) this.free(R, this.lead() || 'player', true);
      setTimeout(() => this.debrief(A), 2500);
    }
    // gone far away (or down and back at the base): the operation is off until you come back
    if (Math.hypot(z.x - P.pos.x, z.z - P.pos.z) > 950 && !A.done) this.abandon(A);
  }
  free(R, by, quiet) {
    const G = this.G; R.freed = true;
    for (const h of R.hostages) { if (h.dead) continue; const a = h.agent; a.state = by === 'player' ? 'follow' : 'safe'; a.leader = by === 'player' ? G.playerProxy : null; h.gesture = null; this.active && this.active.freed++; }
    if (quiet || G.quiet) return;
    G.audio.ui?.('objective');
    G.hud.toast('🔓 חטופים שוחררו', R.name, 2.5);

  }
  abandon(A) {
    this._prR = null;
    const z = A.z; z.briefed = false; this.active = null; this._txt = null; this.G.hud.objective('', '', true); this.M.objTarget = null;
    if (z.lazy) this.M.unpopulate(z);
  }
  // ------------------------------------------------------------------------------------------- the debrief
  debrief(A) {
    const G = this.G, z = A.z; if (this.active !== A) return;
    if (G.state !== 'playing') { setTimeout(() => this.debrief(A), 1000); return; }
    const H = A.rooms.flatMap((r) => r.hostages), saved = H.filter((h) => !h.dead).length;
    const lines = [['hq', 'Eagle to Scorpion. Good work. The position is clear.', 'נשר לעקרב. עבודה טובה. העמדה נקייה.', 0]];
    if (H.length) lines.push(saved === H.length ? ['hq', `All ${saved} hostages are out and safe. Outstanding work.`, `כל ${saved} החטופים בחוץ ובטוחים. עבודה מצוינת.`, 0] : ['hq', `${saved} of ${H.length} hostages are out. We will take it from here.`, `${saved} מתוך ${H.length} חטופים בחוץ. מכאן אנחנו ממשיכים.`, 0]);
    lines.push(['lead', pick([["That's how it's done. Where to next, boss?", 'ככה עושים את זה. לאן עכשיו, המפקד?'], ['Clean job. Let\'s keep moving.', 'עבודה נקייה. ממשיכים לזוז.'], ['Everybody okay? Good. Next one.', 'כולם בסדר? יופי. ליעד הבא.']]).concat([1]).flat()].flat());
    const Y = z.y ?? heightAt(z.x, z.z), hs = H.find((h) => !h.dead);
    const end = (choice) => {
      // the hostages are taken out; the team comes back to you
      for (const h of H) { const k = G.actors.indexOf(h); if (k < 0) continue; G.actors.splice(k, 1); const i = G.agents.indexOf(h.agent); if (i >= 0) G.agents.splice(i, 1); h.dispose(); }
      for (const R of A.rooms) R.hostages = [];
      this.active = null; this._prR = null; this._txt = null; G.hud.objective('', '', true); this.M.objTarget = null;
      const P = G.player, team = this.team;
      for (const a of team) { a.order = 'follow'; a.huntOp = null; a.settled = null; a.goal = null; a.returning = true; }   // they come back to you
    };
    if (G.quiet) { end(); return; }   // the quiet open world: no film - the freed hostages are led away, the team comes back
    const shots = [hs ? closeShot(hs) : aerial(z.x, z.z, 2.4, 90, 40, 60, 26, Y), this.teamShot()];
    this.film.play({ tag: `${BRIEF[z.id]?.en || z.name} · CLEAR`, shots, lines, who: { lead: this.lead() } }, end);
  }
  // ------------------------------------------------------------------------------------------- shots
  teamShot() {
    const G = this.G, mates = this.team.filter((a) => !a.seatedIn && a.pos.distanceTo(G.player.pos) < 40);
    if (mates.length) {
      const m = mates[0], e = m.h.eyePos(new THREE.Vector3()), y = m.h.yaw, fx = Math.sin(y), fz = Math.cos(y);
      const p0 = [e.x + fx * 2.6 + fz * 0.9, e.y + 0.1, e.z + fz * 2.6 - fx * 0.9], p1 = [e.x + fx * 2.0 + fz * 0.5, e.y + 0.05, e.z + fz * 2.0 - fx * 0.5];
      return { p0, p1, l0: [e.x, e.y - 0.05, e.z], l1: [e.x, e.y - 0.02, e.z], fov: 42, speaker: m };
    }
    const v = G.player.vehicle, c = v ? v.pos : G.player.pos, a = (v ? v.yaw : G.player.yaw) + 2.4;
    return { p0: [c.x + Math.sin(a) * 9, c.y + 2.6, c.z + Math.cos(a) * 9], p1: [c.x + Math.sin(a + 0.5) * 7.5, c.y + 2.2, c.z + Math.cos(a + 0.5) * 7.5], l0: [c.x, c.y + 1.2, c.z], l1: [c.x, c.y + 1.2, c.z], fov: 48 };
  }
}
function aerial(x, z, a, R0, H0, R1, H1, Y = heightAt(x, z)) {
  return { p0: [x + Math.sin(a) * R0, Y + H0, z + Math.cos(a) * R0], p1: [x + Math.sin(a + 0.45) * R1, Y + H1, z + Math.cos(a + 0.45) * R1], l0: [x, Y + 3, z], l1: [x, Y + 4, z], fov: 45 };
}
function closeShot(h) {
  const p = h.pos, y = h.yaw, fx = Math.sin(y), fz = Math.cos(y);
  return { p0: [p.x + fx * 2.2 + fz * 0.8, p.y + 1.5, p.z + fz * 2.2 - fx * 0.8], p1: [p.x + fx * 1.7 + fz * 0.4, p.y + 1.4, p.z + fz * 1.7 - fx * 0.4], l0: [p.x, p.y + 0.9, p.z], l1: [p.x, p.y + 1.0, p.z], fov: 50 };
}

// =========================================================================================== the film player
// Letterbox bars, a moving camera, English speech (the browser's voices) with Hebrew subtitles, a skip button,
// and a panel of choices at the end. The world stands still meanwhile (people still breathe).
export class Film {
  constructor(game) {
    this.G = game; this.on = false;
    const el = this.el = document.createElement('div'); el.id = 'film';
    el.innerHTML = '<div class="fb t"></div><div class="fb b"></div><div id="filmTag"></div><div id="filmSub"><b id="filmWho"></b><span id="filmHe"></span><small id="filmEn"></small></div><button id="filmSkip">דלג ⏭</button><div id="filmEnd"></div><div id="filmFade"></div>';
    document.body.appendChild(el);
    $('filmSkip').addEventListener('click', (e) => { e.stopPropagation(); this.skip(); });
    if (window.speechSynthesis) { speechSynthesis.getVoices(); speechSynthesis.onvoiceschanged = () => speechSynthesis.getVoices(); }
  }
  play(o, onEnd) {
    const G = this.G; this.o = o; this.onEnd = onEnd; this.on = true; this.t = 0; this.li = -1; this.lt = 0; this.phase = 'play';
    this.lines = o.lines.map(([who, en, he, shot]) => ({ who, en, he, shot: shot ?? 0, dur: Math.max(2.6, 0.9 + en.split(/\s+/).length * 0.4) }));
    // how long each shot lasts (the lines on it)
    this.span = o.shots.map((_, i) => this.lines.filter((l) => Math.min(l.shot, o.shots.length - 1) === i).reduce((s, l) => s + l.dur, 0) || 3);
    this.prevState = G.state; G.state = 'film'; this.fov0 = G.camera.fov;
    G.input.unlock(); document.body.classList.add('film');
    window.speechSynthesis?.cancel(); G.radio.clear?.();
    for (const a of G.agents) a.h.wish.set(0, 0, 0);
    $('filmTag').textContent = o.tag || ''; $('filmEnd').innerHTML = ''; $('filmEnd').classList.remove('show'); $('filmSkip').style.display = '';
    $('filmWho').textContent = ''; $('filmHe').textContent = ''; $('filmEn').textContent = '';
    this.el.classList.add('show'); requestAnimationFrame(() => this.el.classList.add('in'));
    this.next();
  }
  speakerName(k) { const L = this.o.who?.lead; return k === 'hq' ? 'נשר — חמ״ל' : L ? `${L.M.short} (${L.M.call})` : 'עקרב'; }
  next() {
    this.li++; this.lt = 0; this.spoken = false;
    const l = this.lines[this.li]; if (!l) { this.toEnd(); return; }
    $('filmWho').textContent = this.speakerName(l.who); $('filmHe').textContent = l.he; $('filmEn').textContent = l.en;
    $('filmSub').classList.remove('pop'); void $('filmSub').offsetWidth; $('filmSub').classList.add('pop');
    const L = this.o.who?.lead; if (l.who === 'lead' && L) L.h.say(l.dur * 0.9);
    this.say(l);
  }
  say(l) {
    const S = window.speechSynthesis; this.tts = false; if (!S || window.__test || this.G.settings.vol <= 0) return;
    const vs = S.getVoices().filter((v) => /^en[-_]/i.test(v.lang)); if (!vs.length) return;
    const pref = l.who === 'hq' ? vs.find((v) => /male|daniel|david|george|guy|uk|gb/i.test(v.name + v.lang)) : vs.find((v) => /us/i.test(v.lang));
    const u = new SpeechSynthesisUtterance(l.en); u.voice = pref || vs[0]; u.lang = u.voice.lang;
    u.rate = l.who === 'hq' ? 0.98 : 1.04; u.pitch = l.who === 'hq' ? 0.82 : 1.0; u.volume = Math.min(1, (this.G.settings.vol ?? 0.8) * 1.2);
    u.onend = () => { if (this.lines[this.li] === l) this.spoken = true; }; this.tts = true;
    S.speak(u);
  }
  skip() { if (this.phase !== 'play') return; window.speechSynthesis?.cancel(); this.toEnd(); }
  toEnd() {
    this.phase = 'end'; $('filmSkip').style.display = 'none';
    const E = this.o.end; if (!E) { this.finish(null); return; }
    $('filmSub').classList.remove('pop'); $('filmHe').textContent = ''; $('filmEn').textContent = ''; $('filmWho').textContent = '';
    const el = $('filmEnd');
    el.innerHTML = (E.title ? `<h3>${E.title}</h3>` : '') + `<div class="fe-b">${E.buttons.map(([k, t, s], i) => `<button data-k="${k}" class="${i === 0 ? 'primary' : ''}"><span>${t}</span><small>${s}</small><i>${this.G.input.touch ? '' : i + 1}</i></button>`).join('')}</div>`;
    el.querySelectorAll('button').forEach((b) => b.addEventListener('click', (e) => { e.stopPropagation(); this.finish(b.dataset.k); }));
    el.classList.add('show');
  }
  finish(choice, silent) {
    const G = this.G; if (!this.on) return; this.on = false;
    window.speechSynthesis?.cancel();
    this.el.classList.remove('in', 'show'); document.body.classList.remove('film');
    G.camera.fov = this.fov0; G.camera.updateProjectionMatrix();
    if (silent) return;
    if (G.state === 'film') G.state = 'playing';
    G.input.lock();
    const f = this.onEnd; this.onEnd = null; f?.(choice);
  }
  // a fade to black (and back) around a jump in place
  fade(on) { return new Promise((res) => { $('filmFade').classList.toggle('on', on); document.body.classList.toggle('fading', on); setTimeout(res, window.__test ? 10 : 650); }); }
  frame(dt) {
    const G = this.G, I = G.input; this.t += dt;
    if (this.phase === 'play') {
      this.lt += dt; const l = this.lines[this.li];
      if (I.hit('Enter') || I.hit('Space') || I.hit('Escape')) this.skip();
      else if (l && ((this.lt >= l.dur && (!this.tts || this.spoken)) || this.lt >= l.dur * 1.8 + 1)) this.next();
    } else if (this.phase === 'end') {
      const bs = this.o.end?.buttons || [];
      ['Digit1', 'Digit2', 'Digit3'].forEach((c, i) => { if (I.hit(c) && bs[i]) this.finish(bs[i][0]); });
      if (I.hit('Enter') && bs[0]) this.finish(bs[0][0]);
    }
    if (!this.on) return;
    // camera: the shot of the line being spoken, eased along its move
    const S = this.o.shots, l = this.lines[Math.min(this.li, this.lines.length - 1)], si = Math.min(l?.shot ?? 0, S.length - 1), sh = S[si];
    if (sh) {
      if (this._si !== si) { this._si = si; this.st = 0; }
      this.st += dt; const k = Math.min(1, this.st / (this.span[si] + 1.5)), e = k * k * (3 - 2 * k);
      const c = G.camera, L = (a, b) => a + (b - a) * e;
      c.position.set(L(sh.p0[0], sh.p1[0]), L(sh.p0[1], sh.p1[1]), L(sh.p0[2], sh.p1[2]));
      c.lookAt(L(sh.l0[0], sh.l1[0]), L(sh.l0[1], sh.l1[1]), L(sh.l0[2], sh.l1[2]));
      if (c.fov !== sh.fov) { c.fov = sh.fov; c.updateProjectionMatrix(); }
      if (sh.speaker) { sh.speaker.h.aimAt = null; sh.speaker.h.lookAt = c.position.clone(); }
    }
    G.vm.root.visible = false;
    const cp = G.camera.position; G.cullPeople();
    for (const h of G.actors) h.update(dt, h.pos.distanceTo(cp) > 70);
    G.render(dt);
  }
}

// the people of a hostage position: guards in the rooms (they hold their ground), hostages on the floor
export async function populateRooms(M, z, buildings) {
  const G = M.G, jobs = [], rooms = [];
  for (const B of buildings) G.doors?.closeIn(B);
  for (const B of buildings) for (const R of B.rooms) {
    const room = { name: R.name, guards: [], hostages: [], freed: false }; rooms.push(room);
    for (const [x, zz, face] of R.guards) jobs.push(M.spawnEnemy(x, zz, { y: R.y, roof: true, kind: 'guard', face, yaw: face, view: 26, acc: 0.62, react: 1.1, gesture: Math.random() < 0.5 ? 'look' : 'nervous' }).then((a) => { room.guards.push(a); return a; }));
    for (const [x, zz, face] of R.hostages) jobs.push(spawnCaptive(M, x, zz, R.y, face).then((h) => { room.hostages.push(h); return null; }));
  }
  for (const B of buildings) for (const [x, zz, y, face] of B.stairGuards || []) jobs.push(M.spawnEnemy(x, zz, { y, roof: true, kind: 'guard', face, yaw: face, view: 22, acc: 0.62, react: 1.1, gesture: 'look' }));
  const out = (await Promise.all(jobs)).filter(Boolean);
  z.rooms = rooms;
  return out;
}
// hostages held at an open-air position (the depot, the desert camps): a group sitting on the ground, two guards over them.
// The same room record as in the town buildings, so the briefing, freeing them (F) and the debrief all work alike
export async function captiveGroup(M, z, x, zz, y, n, face = 0) {
  const room = { name: z.name, guards: [], hostages: [], freed: false }, c = Math.cos(face), s = Math.sin(face);
  const jobs = [];
  for (let i = 0; i < n; i++) { const o = (i - (n - 1) / 2) * 0.95; jobs.push(spawnCaptive(M, x + c * o, zz - s * o, y, face).then((h) => { room.hostages.push(h); return null; })); }
  for (const k of [-1, 1]) jobs.push(M.spawnEnemy(x + c * k * 2.4 + Math.sin(face) * 1.6, zz - s * k * 2.4 + Math.cos(face) * 1.6, { y, kind: 'guard', face, yaw: face, view: 40, acc: 0.6, react: 1.1, gesture: 'nervous' }).then((a) => { room.guards.push(a); return a; }));
  const out = (await Promise.all(jobs)).filter(Boolean);
  (z.rooms ||= []).push(room);
  return out;
}
const CIV = ['Business_Male_01', 'Male_Adult_08', 'Male_Adult_14', 'Business_Male_01'];
async function spawnCaptive(M, x, z, y, face) {
  const G = M.G; let h = new Human(G, { body: pick(CIV), team: 'civ', hp: 100, name: 'חטוף' });
  try { await h.load(); } catch (e) { h = new Human(G, { body: 'Business_Male_01', team: 'civ', hp: 100, name: 'חטוף' }); await h.load(); }
  h.setPos(x, z, face); h.pos.y = y;
  const a = new Hostage(G, h); h.agent = a;
  h.onDeath = () => { const A = M.ops?.active; if (A) A.lost++; G.hud.toast('חטוף נפגע', 'זהירות באש ליד החטופים', 2.5); };
  G.actors.push(h); G.agents.push(a);
  return h;
}
