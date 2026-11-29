// Jobs (phone app "עבודות"): pick a job, work a shift, get paid for every task.
//   ice-cream delivery   - collect at the ice-cream shop, deliver to customers waiting on the street
//   clothes-shop clerk   - behind the counter: customers walk in, you serve them
//   gun-shop clerk       - the same at the gun shop
//   police officer       - (police uniform) calls: the suspect runs, you catch him and make the arrest
//   soldier              - (army uniform) a patrol through the checkpoints at the base
//   paramedic            - (medic uniform) an injured person on the street: you treat him and he gets back up
// All fictional game activities; the money goes into your account.
import * as THREE from 'three';
import { cellData } from '../world/worldGen.js';
import { interiorSpec } from '../world/interiors.js';
import { fmt } from './economy.js';

export const JOBS = [
  { id: 'icecream', name: 'שליח גלידה', icon: '🍦', desc: 'במדי שליח של "גלידת שקיעה": אוסף ומביא גלידות ללקוחות ברחוב', pay: 180, per: 'משלוח', n: 3, uniform: 'Delivery_Male_01',
    boss: 'עמי, בעל "גלידת שקיעה"', story: ['שמע, השליח שלי חולה והטלפון לא מפסיק לצלצל.', 'קח את הגלידות מהדלפק ותביא ללקוחות לפני שהן נמסות!', 'כל משלוח — כסף בכיס, ולקוחות מרוצים נותנים טיפ.'] },
  { id: 'clothes', name: 'מוכר בחנות בגדים', icon: '👕', desc: 'בחליפה: מחליף את המוכר במשמרת ומייעץ ללקוחות מה מתאים להם', pay: 150, per: 'לקוח', n: 4, uniform: 'Business_Male_02',
    boss: 'דנה, מנהלת החנות', story: ['ברוך הבא לצוות! יוסי סיים משמרת והוא מת ללכת הביתה.', 'תעמוד מאחורי הדלפק ותעזור ללקוחות לבחור — עצה טובה מוכרת.', 'מכירה טובה = עמלה וטיפ. בהצלחה!'] },
  { id: 'guns', name: 'מוכר בחנות נשקים', icon: '🔫', desc: 'בז׳קט של צוות החנות: מחליף את המוכר ומוכר ללקוחות — עם אחריות', pay: 220, per: 'לקוח', n: 4, uniform: 'Male_Adult_07',
    boss: 'צביקה, בעל חנות הנשקים', story: ['אצלי מוכרים רק באחריות — רישיון, הסבר בטיחות, הכול לפי הספר.', 'תיכנס מאחורי הדלפק (יש לך מפתח), תחליף את רוני ותשרת את הלקוחות.', 'לקוח שהבין מה הוא קונה — חוזר. ואתה מקבל עמלה.'] },
  { id: 'police', name: 'שוטר', icon: '🚓', desc: 'במדי משטרה: קריאות מהמוקד — חשודים בורחים, תופסים ועוצרים', pay: 450, per: 'מעצר', n: 3, uniform: 'Police_Male_01',
    boss: 'פקד מירי, מפקדת התחנה', story: ['קיבלת ניידת ומדים. היום אתה במשמרת סיור.', 'המוקד ישלח לך קריאות — חשודים שנמלטים מהזירה.', 'תפוס, תעצור, תשמור על העיר. כל מעצר נרשם לזכותך.'] },
  { id: 'army', name: 'חייל', icon: '🪖', desc: 'במדי צבא עם צוות: סיור בבסיס ומשימות נגד עבריינים חמושים בעיר', pay: 350, per: 'משימה', n: 3, uniform: 'Military_Male_01',
    boss: 'סמל רון, מפקד הצוות', story: ['קבל את הצוות שלך — שלושה לוחמים, הם הולכים אחריך.', 'קודם סיור בעמדות של הבסיס, ואז נקבל משימה.', 'עבריינים חמושים מטילים אימה על העיר — אנחנו נעצור אותם.'] },
  { id: 'rescue', name: 'פרמדיק', icon: '🚑', desc: 'במדי חובש: קריאות מהמוקד — מגיעים לפצוע, מטפלים בו ומצילים', pay: 400, per: 'הצלה', n: 3, uniform: 'Medical_Male_01',
    boss: 'ד״ר שירה, ראש צוות הצלה', story: ['ברוך הבא למשמרת. התיק עם הציוד אצלך.', 'כל קריאה — פצוע ברחוב. מגיעים מהר ומטפלים.', 'כל חיים שהצלת — שווים הכול. וגם משלמים טוב.'] },
];
const BY_ID = Object.fromEntries(JOBS.map((j) => [j.id, j]));
// shop conversations: [what you say, what the customer answers, good advice?]
const CLOTHES_TALK = [
  { ask: 'החולצה הזאת מתאימה לי?', answers: [['מתאימה לך מאוד, הצבע מחמיא לך', 'באמת? אז אני לוקח!', true], ['נסה מידה אחת יותר גדולה', 'צודק, זה יותר נוח. לוקח', true], ['לא יודע, אולי', 'אממ… טוב, אקח בכל זאת', false]] },
  { ask: 'מחפש ג׳ינס לעבודה, מה יש?', answers: [['הכחול הכהה — חזק ומתאים לכל דבר', 'מעולה, בדיוק מה שחיפשתי', true], ['יש מבצע: שניים במחיר אחד', 'וואו, אקח שניים!', true], ['תסתכל לבד', 'טוב… מצאתי משהו', false]] },
  { ask: 'איזה מעיל לחורף?', answers: [['המעיל המרופד — חם וקל', 'נשמע מושלם, אני לוקח', true], ['הקפוצ׳ון עם הבטנה, נוח ליום-יום', 'אהבתי, לוקח', true], ['כולם אותו דבר', 'אה… טוב', false]] },
];
const GUN_TALK = [
  { ask: 'מה מומלץ למתחיל?', answers: [['אקדח — קל ופשוט, עם תחמושת', 'מעולה, אקח אקדח', true], ['קודם קורס בטיחות ואז נבחר', 'אחראי מצידך. אקח את הבסיסי', true], ['תיקח הכי גדול', 'זה נראה לי מוגזם… טוב', false]] },
  { ask: 'כמה תחמושת צריך?', answers: [['שתי חפיסות זה מספיק לרוב', 'סבבה, שתיים', true], ['תתחיל באחת ותחזור אם צריך', 'הגיוני, תודה', true], ['כמה שבא לך', 'אממ… אחת', false]] },
];
const CASES = ['חשוד בגניבת ארנק ליד הכיכר', 'נהג שברח מתאונה, נראה רץ ברחוב', 'חשוד בפריצה לחנות מכולת', 'גנב אופניים בורח לכיוון הפארק', 'חשוד בהשחתת רכבים'];
const CALLS = ['רוכב אופנוע נפל בצומת', 'אישה החליקה ונפגעה ברגל', 'הולך רגל נפגע מקורקינט', 'עובד בניין נפל מסולם', 'רץ שהתמוטט מחום'];
const ORDERS = ['גביע וניל ותות למשפחה כהן', 'שלושה כדורים שוקולד לבן לבר-מצווה', 'גלידה בקופסה למשרד עורכי הדין', 'שני גביעים פיסטוק לזוג בפארק', 'מילקשייק תות לילדה עם יום הולדת'];
const PLACES = { icecream: 'גלידת שקיעה', clothes: /חנות בגדים|בגדי רחוב/, guns: 'חנות נשקים', police: 'תחנת משטרה', army: 'מפקדה', rescue: 'בית חולים' };   // the soldier reports at the base headquarters

export class Jobs {
  constructor(game) {
    this.game = game;
    this.cur = null;        // { id, done, step, ... }
    this._places = {};
    game.realPeople && (game.realPeople.uniform = () => (this.cur && BY_ID[this.cur.id].uniform) || null);
  }
  get job() { return this.cur && BY_ID[this.cur.id]; }
  _place(id) {
    if (this._places[id] !== undefined) return this._places[id];
    const m = PLACES[id]; let found = null;
    for (let i = -8; i < 22 && !found; i++) for (let j = -8; j < 22 && !found; j++) {
      const b = cellData(i, j).buildings.find((q) => (m instanceof RegExp ? m.test(q.sign || '') : q.sign === m));
      if (b) found = b;
    }
    if (found && !found.door) found.door = { x: found.x, z: found.z };   // buildings without an entrance of their own (the base HQ)
    return (this._places[id] = found);
  }
  _gps(x, z, name, r = 3) { this.game.gps.set({ x, z, name, radius: r, mission: true }, this.game.playerPos()); }
  _say(t, d = 2.6) { this.game.toast(t, d); }
  _ped(x, z, extra = {}) {
    const P = this.game.peds, p = P._add({ x, z, state: 'guard', yaw: 0, keep: true, homeSpot: { x, z, yaw: 0, state: 'guard', y: 0 }, phone: false, suitcase: false, ...extra });
    p.jobPed = true; p.walkOnly = true; P._colors(); return p;
  }
  _dropPed(p) { if (!p) return; const P = this.game.peds, i = P.peds.indexOf(p); if (i >= 0 && p.state !== 'dead') { p.state = 'walk'; p.timer = 8; p.keep = false; } }
  _spot(minD = 70, maxD = 200) {
    const g = this.game, pos = g.playerPos();
    for (let k = 0; k < 20; k++) { const a = Math.random() * Math.PI * 2, d = minD + Math.random() * (maxD - minD); const s = g.roadsideSpot(pos.x + Math.cos(a) * d, pos.z + Math.sin(a) * d); if (s) return s; }
    return { x: pos.x + 40, z: pos.z + 40 };
  }

  // ------------------------------------------------------------------ start / stop
  start(id) {
    const J = BY_ID[id]; if (!J) return 'עבודה לא ידועה';
    if (this.cur) this.stop(true);
    const b = this._place(id);
    if (!b) return `לא מצאתי את ${PLACES[id]} במפה`;
    this.cur = { id, done: 0, earned: 0, step: 'goto', b, t: 0 };
    const where = id === 'army' ? b : b;
    this._gps(where.door.x, where.door.z, `${J.icon} ${J.name}`, 6);
    this.game.realPeople?._load?.(J.uniform);   // the work clothes go on right away
    this._say(`${J.icon} התחלת עבודה: ${J.name} — לבשת את בגדי העבודה. סע ל${b.sign} (מסומן ב-GPS). העבודה נמשכת עד שתסיים אותה בטלפון`, 4.5);
    J.story.forEach((line, k) => this._later(this.cur, () => this._say(`💬 ${J.boss}: ${line}`, 3.6), 4700 + k * 3800));
    return null;
  }
  stop(quiet) {
    const C = this.cur; if (!C) return;
    for (const p of [C.ped, ...(C.peds || [])]) this._dropPed(p);
    for (const p of [...(C.squad || []), ...(C.crims || [])]) this._dropPedGone(p);
    const J = BY_ID[C.id];
    this.game.econ.jobs ||= {}; const st = (this.game.econ.jobs[C.id] ||= { shifts: 0, earned: 0 }); st.shifts++; st.earned += C.earned;
    this.cur = null; this.game.gps.clear(); this.game.save?.();
    if (C.keeperOff) { this.game.peds.offShift?.delete(C.keeperOff); }   // the regular clerk comes back
    this._closeTalk();
    if (!quiet) this._say(`${J.icon} המשמרת הסתיימה: ${C.done} ${J.per}${C.done === 1 ? '' : 'ים'} · הרווחת ${fmt(C.earned)} · חזרת לבגדים שלך`, 4);
  }
  _pay(note) {
    const C = this.cur, J = BY_ID[C.id];
    C.done++; C.earned += J.pay; this.game.econ.earn(J.pay, `${J.name}`);
    this._say(`${J.icon} ${note} +${fmt(J.pay)} · ${C.done} ${J.per}${C.done === 1 ? '' : 'ים'}`, 2.6);
    // every few tasks: a bonus from the boss - and the work goes on until you end it in the phone
    if (C.done % J.n === 0) { const bonus = Math.round(J.pay * 0.6); this.game.econ.earn(bonus, 'בונוס'); C.earned += bonus; this._later(C, () => this._say(`🏆 ${J.boss}: עבודה מצוינת! בונוס ${fmt(bonus)} · הרווחת עד עכשיו ${fmt(C.earned)}`, 3.5), 2700); }
    return true;
  }

  // ------------------------------------------------------------------ the button on screen (E / "פעולה")
  promptFor(p) {
    const C = this.cur; if (!C || C.busy || this._talkEl || p.state !== 'foot') return null;
    const g = this.game, near = (x, z, r) => Math.hypot(p.x - x, p.z - z) < r;
    if (C.step === 'pickup' && near(C.pick[0], C.pick[1], 2.6)) return { text: '🍦 קח את הגלידות', action: () => { C.step = 'deliver'; this._nextCustomer(); } };
    if (C.step === 'deliver' && C.ped && near(C.ped.x, C.ped.z, 2.4)) return { text: '🍦 מסור את הגלידה', action: () => { g.peds.say(C.ped, ['תודה רבה!', 'וואו, עוד קרה!', 'מעולה, תודה!'][C.done % 3], 2); this._dropPed(C.ped); C.ped = null; if (this._pay('גלידה נמסרה')) this._nextCustomer(); } };
    if (C.step === 'handover' && near(C.keeper[0], C.keeper[1], 2.6)) return { text: '🤝 החלף משמרת', action: () => this._handover() };
    if (C.step === 'shop' && C.ped && C.ped.atCounter && near(C.keeper[0], C.keeper[1], 1.8)) return { text: '🛍️ שרת את הלקוח', action: () => this._talk() };
    if (C.step === 'chase' && C.ped && near(C.ped.x, C.ped.z, 2.4)) return { text: '🚓 עצור אותו', action: () => { const q = C.ped; q.state = 'surrender'; q.timer = 4; q.copChase = false; g.peds.say(q, 'בסדר, בסדר! אני נכנע', 2); setTimeout(() => this._dropPedGone(q), 3500); C.ped = null; if (this._pay('החשוד נעצר')) this._later(C, () => this._nextCall(), 2500); } };
    if (C.step === 'treat' && C.ped && near(C.ped.x, C.ped.z, 2.4)) return { text: '🚑 טפל בפצוע', action: () => { C.busy = { t: 0, dur: 3, done: () => { const q = C.ped; q.wounded = false; q.state = 'getup'; q.timer = 0.9; g.peds.say(q, 'תודה... הצלת אותי', 2.5); setTimeout(() => this._dropPed(q), 2000); C.ped = null; if (this._pay('הפצוע טופל')) this._later(C, () => this._nextCall(), 2500); } }; this._say('מטפל בפצוע…', 3); } };
    return null;
  }
  // the clerk on duty hands the shift over to you, says bye and walks out of the shop
  _handover() {
    const C = this.cur, g = this.game, P = g.peds;
    const k = P.peds.find((q) => q.shopKey && q.state === 'shopkeeper' && Math.hypot(q.x - C.keeper[0], q.z - C.keeper[1]) < 2.5);
    if (k) {
      (P.offShift ||= new Set()).add(k.shopKey); C.keeperOff = k.shopKey;
      P.say(k, ['סוף סוף! המשמרת שלך, בהצלחה', 'הקופה שלך, אני הולך הביתה', 'יאללה, תודה שהחלפת אותי'][Math.floor(Math.random() * 3)], 2.8);
      k.shopKey = null; k.keep = false; k.state = 'follow'; k.walkOnly = true; k.followTo = { x: C.door[0], z: C.door[1] }; C.leaving = k;
    }
    C.step = 'shop'; C.nextT = 2.5; g.gps.clear();
    this._say(`${BY_ID[C.id].icon} אתה במשמרת. לקוחות נכנסים — שרת אותם ותייעץ להם`, 3);
  }
  // serving: the customer asks, you answer (good advice sells more, and they tip)
  _talk() {
    const C = this.cur, g = this.game, q = C.ped; if (!q || this._talkEl) return;
    const D = C.id === 'guns' ? GUN_TALK : CLOTHES_TALK, T = D[Math.floor(Math.random() * D.length)];
    g.peds.say(q, T.ask, 4);
    const el = document.createElement('div'); el.id = 'jobTalk';
    el.innerHTML = `<div class="jt-box"><div class="jt-q">👤 ${T.ask}</div>${T.answers.map((a, i) => `<button type="button" data-i="${i}">${a[0]}</button>`).join('')}</div>`;
    document.body.appendChild(el); this._talkEl = el;
    el.querySelectorAll('button').forEach((b) => b.addEventListener('pointerdown', (e) => {
      e.preventDefault(); e.stopPropagation();
      const [, reply, good] = T.answers[+b.dataset.i]; this._closeTalk();
      g.peds.say(q, reply, 2.6);
      C.busy = { t: 0, dur: 1.6, done: () => {
        q.followTo = { x: C.door[0], z: C.door[1] }; q.state = 'follow'; q.leaving = true; C.leaving = q; C.ped = null;
        if (good) { const tip = C.id === 'guns' ? 60 : 40; g.econ.earn(tip, 'טיפ'); C.earned += tip; }
        if (this._pay(good ? 'מכירה + טיפ' : 'מכירה')) C.nextT = 3;
      } };
    }));
  }
  _closeTalk() { if (this._talkEl) { this._talkEl.remove(); this._talkEl = null; } }
  // a delayed step that only runs if the same shift is still on
  _later(C, f, ms) { setTimeout(() => { if (this.cur === C) f(); }, ms); }
  _dropPedGone(q) { const P = this.game.peds, i = P.peds.indexOf(q); if (i >= 0) P.peds.splice(i, 1); P._colors(); }

  // ------------------------------------------------------------------ per job
  _arrive() {
    const C = this.cur, g = this.game, J = BY_ID[C.id], b = C.b;
    if (C.id === 'icecream') {
      const S = interiorSpec(b), c = S.counter; C.pick = c ? c.pt : [b.door.x, b.door.z];
      C.step = 'pickup'; this._gps(C.pick[0], C.pick[1], 'קח את הגלידות מהדלפק', 2); this._say('🍦 היכנס ואסוף את הגלידות מהדלפק', 3);
    } else if (C.id === 'clothes' || C.id === 'guns') {
      const S = interiorSpec(b), c = S.counter; if (!c) { this._say('אין דלפק בחנות הזאת', 3); return this.stop(true); }
      C.keeper = c.keeper; C.counter = c.pt; C.door = [b.door.x, b.door.z]; C.step = 'handover'; C.nextT = 1;
      this._gps(c.keeper[0], c.keeper[1], 'החלף את המוכר מאחורי הדלפק', 1.5); this._say(`${J.icon} גש מאחורי הדלפק והחלף את המוכר במשמרת`, 3);
    } else if (C.id === 'army') {
      const cx = b.x, cz = b.z; C.points = [0, 1, 2, 3].map((k) => { const a = k * Math.PI / 2 + 0.4, s = g.roadsideSpot(cx + Math.cos(a) * 45, cz + Math.sin(a) * 45); return s ? [s.x, s.z] : [cx + Math.cos(a) * 40, cz + Math.sin(a) * 40]; });
      C.step = 'patrol'; C.pi = 0; this._gps(C.points[0][0], C.points[0][1], 'עמדה 1', 4); this._say('🪖 הצוות איתך. התחל סיור: עמדות בבסיס, מסומנות ב-GPS', 3);
      this._squad();
    } else { C.step = 'call'; this._nextCall(); }
  }
  // the soldier's team: three soldiers who follow you and fight with you
  _squad() {
    const C = this.cur, g = this.game, pos = g.playerPos(); C.squad = [];
    for (let k = 0; k < 3; k++) {
      const q = this._ped(pos.x - 2 + k * 2, pos.z - 3, { state: 'follow' });
      Object.assign(q.app, { soldier: true, gun: true, shirt: 0x4b5320, pants: 0x4b5320, long: false }); q.walkOnly = false; q.squad = true; q.weaponKind = 'rifle'; q.hp = q.maxHp = 30; q.temper = 'fight';
      C.squad.push(q);
    }
    g.peds._colors(); g.peds.say(C.squad[0], 'צוות מוכן, המפקד! אנחנו אחריך', 2.5);
  }
  _squadTick(dt, pos) {
    const C = this.cur, g = this.game, facing = pos.facing ?? 0, crims = (C.crims || []).filter((q) => q.state !== 'dead' && C.engaged);
    C.squad = C.squad.filter((q) => g.peds.peds.includes(q));
    C.squad.forEach((q, k) => {
      if (q.state === 'dead' || q.state === 'knocked') return;
      const t = crims.reduce((b, c) => (!b || Math.hypot(c.x - q.x, c.z - q.z) < Math.hypot(b.x - q.x, b.z - q.z) ? c : b), null);
      if (t && Math.hypot(t.x - q.x, t.z - q.z) < 40) {
        q.state = 'gangFight'; q.target = t; q.gunOut = true;
        q.shotT = (q.shotT ?? Math.random()) - dt;
        if (q.shotT <= 0 && q.pose === 'aimGun') {
          q.shotT = 0.8 + Math.random() * 0.6; q.recoilT = 0.12;
          g.weapons.npcShot(new THREE.Vector3(q.x + Math.sin(q.yaw) * 0.5, q.y + 1.4, q.z + Math.cos(q.yaw) * 0.5), new THREE.Vector3(t.x, t.y + 1.2, t.z), 'rifle', g.audio);
          if (Math.random() < 0.4) g.peds.shot(t, q, Math.random() < 0.2 ? 'head' : 'belly');
        }
        // the criminals shoot back at the soldiers too (soldiers are tough)
        if (Math.random() < dt * 0.15) g.peds.shot(q, t, 'arm');
        return;
      }
      const bx = -Math.sin(facing), bz = -Math.cos(facing), rx = Math.cos(facing), rz = -Math.sin(facing), side = k - 1;
      q.state = 'follow'; q.gunOut = false; q.target = null;
      q.followTo = { x: pos.x + bx * (2.2 + Math.abs(side) * 0.8) + rx * side * 1.6, z: pos.z + bz * (2.2 + Math.abs(side) * 0.8) + rz * side * 1.6, yaw: facing };
      if (Math.hypot(q.x - pos.x, q.z - pos.z) > 70) { q.x = q.followTo.x; q.z = q.followTo.z; }
    });
  }
  // armed criminals somewhere in town: the team goes in
  _raid() {
    const C = this.cur, g = this.game; if (!C || C.id !== 'army') return;
    const s = this._spot(90, 170), n = 3 + Math.floor(Math.random() * 2);
    C.crims = [];
    for (let k = 0; k < n; k++) {
      const q = this._ped(s.x + (k % 2 ? 2 : -2) * Math.ceil(k / 2), s.z + (k % 3 - 1) * 1.8, { state: 'guard' });
      Object.assign(q.app, { gun: true, shirt: 0x222222, pants: 0x1a1a1a, long: false }); q.walkOnly = false; q.criminal = true; q.weaponKind = 'pistol'; q.temper = 'fight';
      C.crims.push(q);
    }
    g.peds._colors(); C.step = 'raid'; C.engaged = false;
    this._gps(s.x, s.z, `💥 ${n} עבריינים חמושים`, 8);
    this._say(`📻 מפקדה: ${['כנופיה חמושה שדדה משאית', 'עבריינים חמושים מתבצרים בחניון', 'יריות ברחוב — חוליה חמושה'][Math.floor(Math.random() * 3)]}. ${n} חשודים — מסומן ב-GPS. קדימה, צוות!`, 4);
  }
  _nextCustomer() {
    const C = this.cur, s = this._spot(60, 170);
    C.ped = this._ped(s.x, s.z); C.ped.yaw = Math.random() * 6.28;
    this._gps(s.x, s.z, `🍦 לקוח ${C.done + 1}/${BY_ID.icecream.n}`, 3);
    this._say(`🍦 הזמנה חדשה: ${ORDERS[C.done % ORDERS.length]} — מסומן ב-GPS`, 2.8);
  }
  _nextCall() {
    const C = this.cur; if (!C) return;
    const s = this._spot(70, 190);
    if (C.id === 'police') {
      C.ped = this._ped(s.x, s.z); C.ped.walkOnly = false; C.step = 'chase'; C.ped.suspect = true;
      this._gps(s.x, s.z, '🚓 קריאה: חשוד', 6); this._say(`📻 מוקד: ${CASES[C.done % CASES.length]} — מסומן ב-GPS. תפוס אותו!`, 3.6);
    } else if (C.id === 'rescue') {
      C.ped = this._ped(s.x, s.z, { state: 'knocked', timer: 9999 }); C.ped.wounded = 'leg'; C.ped.fallYaw = Math.random() * 6.28; C.step = 'treat';
      this._gps(s.x, s.z, '🚑 פצוע', 4); this._say(`🚑 מוקד: ${CALLS[C.done % CALLS.length]} — מסומן ב-GPS`, 3.6);
    }
  }

  update(dt) {
    const C = this.cur; if (!C) return;
    const g = this.game, pos = g.playerPos();
    if (C.busy) { C.busy.t += dt; if (C.busy.t >= C.busy.dur) { const f = C.busy.done; C.busy = null; f(); } return; }
    if (C.step === 'goto') {
      const b = C.b, r = C.id === 'army' ? 40 : C.id === 'police' || C.id === 'rescue' ? 25 : 6;
      if (Math.hypot(pos.x - b.door.x, pos.z - b.door.z) < r || C.id === 'police' || C.id === 'rescue') this._arrive();
      return;
    }
    if (C.step === 'shop') {
      // customers come in through the door and walk to the counter; served ones walk out
      if (C.leaving && Math.hypot(C.leaving.x - C.door[0], C.leaving.z - C.door[1]) < 1.2) { this._dropPedGone(C.leaving); C.leaving = null; }
      if (!C.ped) { C.nextT -= dt; if (C.nextT <= 0) { C.ped = this._ped(C.door[0], C.door[1], { state: 'follow' }); C.ped.followTo = { x: C.counter[0], z: C.counter[1] }; } }
      else if (!C.ped.atCounter && Math.hypot(C.ped.x - C.counter[0], C.ped.z - C.counter[1]) < 1.1) { C.ped.atCounter = true; C.ped.state = 'guard'; C.ped.homeSpot = { x: C.ped.x, z: C.ped.z, yaw: Math.atan2(C.keeper[0] - C.ped.x, C.keeper[1] - C.ped.z), state: 'guard', y: C.ped.y }; g.peds.say(C.ped, ['שלום! אפשר עזרה?', 'יש לכם את זה במידה אחרת?', 'אני רוצה לקנות'][C.done % 3], 2.5); }
    }
    if (C.step === 'chase' && C.ped) {
      const q = C.ped, d = Math.hypot(q.x - pos.x, q.z - pos.z);
      if (d < 22 && q.state !== 'flee' && q.state !== 'surrender') { q.state = 'flee'; q.timer = 60; q.fleeFrom = [pos.x, pos.z]; g.peds.say(q, 'משטרה?! ברחתי!', 1.6); }
      if (q.state === 'flee') q.fleeFrom = [pos.x, pos.z];
      g.gps.dest && (g.gps.dest.x = q.x, g.gps.dest.z = q.z);
    }
    if (C.squad) this._squadTick(dt, pos);
    if (C.step === 'patrol') {
      const pt = C.points[C.pi];
      if (Math.hypot(pos.x - pt[0], pos.z - pt[1]) < 5) {
        C.pi++; g.econ.earn(80, 'סיור'); C.earned += 80;
        if (C.pi >= 2) { this._say('📻 מפקדה: עמדות תקינות. יש משימה בשבילכם!', 2.6); this._later(C, () => this._raid(), 2600); C.step = 'brief'; }
        else { this._say(`🪖 עמדה ${C.pi} נבדקה — הכול שקט (+₪80)`, 2.4); const n = C.points[C.pi]; this._gps(n[0], n[1], `עמדה ${C.pi + 1}`, 4); }
      }
    }
    if (C.step === 'raid') {
      const alive = C.crims.filter((q) => q.state !== 'dead' && g.peds.peds.includes(q));
      const near = alive.some((q) => Math.hypot(q.x - pos.x, q.z - pos.z) < 45);
      if (near && !C.engaged) { C.engaged = true; this._say('💥 מגע! הצוות פותח באש — תפסו מחסה!', 2.6); for (const q of alive) { q.state = 'copChase'; q.copChase = true; q.gunOut = true; q.angryT = 999; g.peds.say(q, ['צבא! תירו!', 'לא ניכנע!', 'תברחו!'][Math.floor(Math.random() * 3)], 1.8); } }
      if (alive.length) { const q = alive[0]; g.gps.dest && (g.gps.dest.x = q.x, g.gps.dest.z = q.z); }
      else { C.step = 'patrol'; C.pi = 0; C.engaged = false; C.crims = []; this._pay('המשימה הושלמה — העבריינים נוטרלו'); this._later(C, () => { this._say('📻 מפקדה: חזרו לסיור בבסיס.', 2.6); const n = C.points[0]; this._gps(n[0], n[1], 'עמדה 1', 4); }, 3000); }
    }
  }
}
