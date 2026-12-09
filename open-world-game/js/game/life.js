// Life & wealth: the "work your way up" layer.
//   - needs: hunger and energy drop with the game clock; food fills you up, sleep (in a bed you own or rent) restores energy
//   - homes: you start in a small rented studio; save up, buy a flat, a house, a penthouse, and finally the beach villa
//     (every home is a real building in the city with a real interior you walk into; bought on the spot, at its door)
//   - businesses: buy real shops in the city (at their door), upgrade them, collect their profit every game day
//   - companies: once you own a few businesses you can found companies that earn much more
//   - bank: savings with daily interest, mortgages for homes (deposit + daily payments)
//   - career: every job gets a raise the more tasks you do in it
// One game day = 24 real minutes (sky.js). All money is fictional game money.
import * as WG from '../world/worldGen.js';
import { VILLA } from '../world/layout.js';
import { fmt } from './economy.js';
import { JOBS } from './jobs.js';

// ------------------------------------------------------------------ data
// anchor: the home picked is the building of that kind nearest to this point (the world is deterministic, so it is always the same one)
export const HOMES = [
  { id: 'studio', name: 'דירת חדר שכורה', icon: '🛏️', kind: 'apartment', anchor: [530, 545], rent: 90, price: 0, tier: 0,
    desc: 'חדר עם מיטה, ספה ומטבחון בבניין מגורים ליד כיכר העירייה. שכירות יומית.' },
  { id: 'flat', name: 'דירת 3 חדרים — רמת הים', icon: '🏢', kind: 'apartment', anchor: [420, 700], price: 240000, tier: 1,
    desc: 'סלון, מטבח, חדר שינה. בניין עם מעלית. הבית הראשון שבאמת שלך.' },
  { id: 'house', name: 'בית פרטי — שכונת הגפנים', icon: '🏡', kind: 'house', anchor: [250, 150], price: 780000, tier: 2,
    desc: 'בית עם חצר ושתי קומות בשכונה שקטה.' },
  { id: 'modern', name: 'בית מודרני — ליד החוף', icon: '🏘️', kind: 'house', anchor: [770, 880], price: 1650000, tier: 3,
    desc: 'בית גדול קרוב לטיילת, חניה לכמה רכבים.' },
  { id: 'penthouse', name: 'פנטהאוז — רובע המגדלים', icon: '🌆', kind: 'tower', anchor: [500, 400], price: 3900000, tier: 4,
    desc: 'הקומה העליונה במגדל במרכז העיר, נוף על כל לוס אנטוס.' },
  { id: 'villa', name: 'וילת החוף — אחוזה עם בריכה', icon: '🏰', kind: 'villa', price: 7500000, tier: 5,
    desc: 'שתי קומות זכוכית, בריכה, מיטות שיזוף, חדר ארונות, שני רכבי יוקרה בחניה.' },
];
// businesses: real shops in the city (the instance nearest to the city centre with that sign)
export const BIZ = [
  { id: 'cafe', sign: 'קפה גלים', name: 'בית קפה "קפה גלים"', icon: '☕', price: 18000, income: 650 },
  { id: 'falafel', sign: 'פלאפל הכיכר', name: 'פלאפל הכיכר', icon: '🧆', price: 42000, income: 1400 },
  { id: 'bakery', sign: 'מאפיית הבוקר', name: 'מאפיית הבוקר', icon: '🥐', price: 65000, income: 2000 },
  { id: 'icecream', sign: 'גלידת שקיעה', name: 'גלידת שקיעה', icon: '🍦', price: 90000, income: 2700 },
  { id: 'market', sign: 'סופר השכונה', name: 'סופר השכונה', icon: '🛒', price: 150000, income: 4300 },
  { id: 'garage', sign: 'מוסך לוס אנטוס', name: 'מוסך לוס אנטוס', icon: '🔧', price: 220000, income: 6200 },
  { id: 'clothes', sign: 'חנות בגדים', name: 'חנות בגדים — מרכז העיר', icon: '👕', price: 300000, income: 8200 },
  { id: 'gas', sign: 'דלק+', name: 'תחנת דלק "דלק+"', icon: '⛽', price: 520000, income: 13500 },
  { id: 'gym', sign: 'חדר כושר אנרגיה', name: 'חדר כושר "אנרגיה"', icon: '🏋️', price: 700000, income: 17500 },
  { id: 'dealer', sign: 'סוכנות רכב', name: 'סוכנות הרכב של העיר', icon: '🚗', price: 1300000, income: 30000 },
];
export const COMPANIES = [
  { id: 'realestate', name: 'חברת נדל״ן', icon: '🏗️', price: 4000000, income: 85000, needBiz: 3, desc: 'קונה, משפצת ומשכירה דירות בכל העיר' },
  { id: 'logistics', name: 'חברת הובלות ולוגיסטיקה', icon: '🚚', price: 7500000, income: 150000, needBiz: 5, desc: 'צי משאיות, מחסנים בנמל ומשלוחים' },
  { id: 'tech', name: 'חברת הייטק', icon: '💻', price: 15000000, income: 310000, needBiz: 7, desc: 'אפליקציות ושירותי ענן — הצמיחה הכי גדולה' },
  { id: 'airline', name: 'חברת תעופה', icon: '✈️', price: 40000000, income: 780000, needBiz: 10, desc: 'טיסות מנמל התעופה לוס אנטוס לבל־ריב ולעולם' },
];
export const STATUS = [
  [0, 'מתחיל מאפס'], [15000, 'עובד קשה'], [120000, 'מעמד ביניים'], [600000, 'אמיד'], [1500000, 'מיליונר'], [8000000, 'עשיר מאוד'], [30000000, 'איל הון'], [100000000, 'אימפריה'],
];
const UPGRADE = [1, 1.45, 1.95, 2.6];          // income multiplier per business level (1..4)
const BANK_RATE = 0.002;                         // savings interest per game day
const MORTGAGE_DOWN = 0.3, MORTGAGE_DAYS = 100, MORTGAGE_RATE = 1.12;   // 30% now, the rest + 12% over 100 game days
const TAX_RATE = 0.0002;                         // property upkeep per game day (of the price)

const HUNGER_PER_H = 100 / 16, ENERGY_PER_H = 100 / 20;

export class Life {
  constructor(game) {
    this.g = game; this.reset(true);
    this._located = false; this.homes = []; this.biz = [];
  }
  reset(fresh) {
    this.s = {
      v: 1, day: 1, home: 'studio', owned: { studio: 'rent' }, mortgages: {}, biz: {}, comp: {}, bank: 0, debt: 0,
      hunger: 85, energy: 90, jobTasks: {}, earnedJobs: 0, ledger: [], goals: {}, lastHour: null,
    };
    if (!fresh) return;
  }
  toJSON() { return this.s; }
  load(o, hadSave) {
    this.reset(true);
    if (o && o.v) { Object.assign(this.s, o); return; }
    // an older saved game (before the life update) already lived in the villa: keep it so nothing is taken away
    if (hadSave) { this.s.owned = { villa: 'own' }; this.s.home = 'villa'; }
  }

  // ------------------------------------------------------------------ places in the world
  _locate() {
    if (this._located) return;
    this._located = true;
    const cands = { apartment: [], house: [], tower: [] };
    for (let i = 0; i < 10; i++) for (let j = 0; j < 20; j++) {
      let c; try { c = WG.cellData(i, j); } catch { continue; }
      for (const b of c.buildings) {
        if (cands[b.interior] && !b.mil) cands[b.interior].push(b);
        for (const B of BIZ) if (b.sign === B.sign) (B._all ||= []).push(b);
      }
    }
    const used = new Set();
    const nearest = (list, [x, z]) => list.filter((b) => !used.has(b)).sort((a, b) => Math.hypot(a.x - x, a.z - z) - Math.hypot(b.x - x, b.z - z))[0];
    const out = (b) => { const dx = b.door.x - b.x, dz = b.door.z - b.z, L = Math.hypot(dx, dz) || 1; return { x: b.door.x + dx / L * 1.6, z: b.door.z + dz / L * 1.6 }; };
    this.homes = HOMES.map((H) => {
      if (H.kind === 'villa') { const b = WG.cellData(VILLA.bx, VILLA.bz).buildings.find((q) => q.villa) || { ...VILLA }; return { ...H, b, door: { x: VILLA.door.x, z: VILLA.door.z - 1.6 } }; }
      const b = nearest(cands[H.kind], H.anchor); if (!b) return null; used.add(b);
      return { ...H, b, door: out(b) };
    }).filter(Boolean);
    this.biz = BIZ.map((B) => {
      const b = (B._all || []).filter((q) => q.interior === 'shop' || q.interior === 'workshop').sort((a, c) => Math.hypot(a.x - 550, a.z - 545) - Math.hypot(c.x - 550, c.z - 545))[0] || (B._all || [])[0];
      return b ? { ...B, b, door: out(b) } : null;
    }).filter(Boolean);
  }
  home(id = this.s.home) { this._locate(); return this.homes.find((h) => h.id === id); }
  homeDoor() { const h = this.home(); return h ? h.door : { x: VILLA.door.x, z: VILLA.door.z - 1.6 }; }
  owns(id) { return this.s.owned[id] === 'own' || this.s.owned[id] === 'mortgage'; }
  ownsVilla() { return this.owns('villa'); }
  inside(b, p) { return b && Math.abs(p.x - b.x) < b.w / 2 + 0.2 && Math.abs(p.z - b.z) < b.d / 2 + 0.2; }
  // the home (owned or rented) you are standing in, if any
  myHomeHere(p = this.g.player) { this._locate(); return this.homes.find((h) => this.s.owned[h.id] && this.inside(h.b, p)); }

  // ------------------------------------------------------------------ money helpers
  cashAndBank() { return this.g.econ.money + this.s.bank; }
  // big payments: cash first, then the bank account
  payBig(amount, what) {
    const E = this.g.econ;
    if (this.cashAndBank() < amount) return false;
    const fromCash = Math.min(E.money, amount);
    E.pay(fromCash, what);
    this.s.bank -= amount - fromCash;
    this._led(-amount, what);
    return true;
  }
  _led(amount, what) { this.s.ledger.unshift({ d: this.s.day, what, amount: Math.round(amount) }); this.s.ledger.length = Math.min(this.s.ledger.length, 40); }
  bizIncome(id) { const B = this.biz.find((b) => b.id === id) || BIZ.find((b) => b.id === id), o = this.s.biz[id]; return o ? Math.round(B.income * UPGRADE[o.lvl - 1]) : 0; }
  dailyIncome() {
    let n = 0;
    for (const id in this.s.biz) n += this.bizIncome(id);
    for (const id in this.s.comp) n += COMPANIES.find((c) => c.id === id).income;
    return n;
  }
  dailyCosts() {
    let n = 0;
    for (const H of HOMES) {
      const st = this.s.owned[H.id];
      if (st === 'rent') n += H.rent;
      if (st === 'own' || st === 'mortgage') n += Math.round(H.price * TAX_RATE);
      if (this.s.mortgages[H.id]) n += this.s.mortgages[H.id].daily;
    }
    return n;
  }
  netWorth() {
    let n = this.g.econ.money + this.s.bank - this.s.debt;
    for (const H of HOMES) if (this.owns(H.id)) n += H.price - (this.s.mortgages[H.id]?.left || 0);
    for (const id in this.s.biz) { const B = BIZ.find((b) => b.id === id); n += B.price * (1 + (this.s.biz[id].lvl - 1) * 0.5); }
    for (const id in this.s.comp) n += COMPANIES.find((c) => c.id === id).price;
    for (const c of this.g.econ.ownedCars) n += Math.round((carPrice(c.type) || 0) * 0.7);
    return Math.round(n);
  }
  status() { const w = this.netWorth(); let s = STATUS[0][1]; for (const [m, n] of STATUS) if (w >= m) s = n; return s; }
  nextStatus() { const w = this.netWorth(); return STATUS.find(([m]) => m > w); }

  // ------------------------------------------------------------------ career: raises with experience
  jobMult(id) { return 1 + Math.min(0.75, Math.floor((this.s.jobTasks[id] || 0) / 4) * 0.15); }
  jobLevel(id) { return 1 + Math.min(5, Math.floor((this.s.jobTasks[id] || 0) / 4)); }
  onJobTask(id, pay) {
    const before = this.jobLevel(id);
    this.s.jobTasks[id] = (this.s.jobTasks[id] || 0) + 1; this.s.earnedJobs += pay;
    if (this.jobLevel(id) > before) this.g.toast(`📈 קיבלת העלאה! דרגה ${this.jobLevel(id)} — שכר +${Math.round((this.jobMult(id) - 1) * 100)}%`, 3.5);
  }

  // ------------------------------------------------------------------ buying
  buyHome(id, mortgage) {
    const H = this.home(id); if (!H || this.owns(id)) return 'כבר שלך';
    if (mortgage) {
      const down = Math.round(H.price * MORTGAGE_DOWN), loan = H.price - down;
      if (Object.keys(this.s.mortgages).length) return 'אפשר רק משכנתא אחת בכל פעם';
      if (this.dailyIncome() < loan * MORTGAGE_RATE / MORTGAGE_DAYS * 0.5) return `הבנק דורש הכנסה יומית מעסקים של ${fmt(loan * MORTGAGE_RATE / MORTGAGE_DAYS * 0.5)} לפחות`;
      if (!this.payBig(down, `מקדמה: ${H.name}`)) return `חסר כסף למקדמה (${fmt(down)})`;
      this.s.mortgages[id] = { left: Math.round(loan * MORTGAGE_RATE), daily: Math.round(loan * MORTGAGE_RATE / MORTGAGE_DAYS) };
      this.s.owned[id] = 'mortgage';
    } else {
      if (!this.payBig(H.price, `קניית ${H.name}`)) return `חסר ${fmt(H.price - this.cashAndBank())}`;
      this.s.owned[id] = 'own';
    }
    // moving up: the new home becomes your home, the rented studio is given back
    if (H.tier > (this.home()?.tier ?? -1)) this.s.home = id;
    if (this.s.owned.studio === 'rent' && id !== 'studio') delete this.s.owned.studio;
    this._goal('home_' + id);
    this.g.landmarksDirty?.();
    this.g.save();
    return `🔑 ${H.name} — שלך! ${this.s.home === id ? 'זה הבית החדש שלך: הרכבים שלך יחכו כאן, ופה ישנים.' : ''}`;
  }
  sellHome(id) {
    const H = this.home(id); if (!this.owns(id)) return null;
    const m = this.s.mortgages[id], get = Math.round(H.price * 0.85) - (m?.left || 0);
    delete this.s.owned[id]; delete this.s.mortgages[id];
    this.g.econ.earn(Math.max(0, get), `מכירת ${H.name}`); this._led(get, `מכירת ${H.name}`);
    if (this.s.home === id) {
      const best = this.homes.filter((h) => this.s.owned[h.id]).sort((a, b) => b.tier - a.tier)[0];
      if (best) this.s.home = best.id; else { this.s.owned.studio = 'rent'; this.s.home = 'studio'; }
    }
    this.g.landmarksDirty?.(); this.g.save();
    return `נמכר ב־${fmt(get)}${m ? ' (אחרי סגירת המשכנתא)' : ''}`;
  }
  rentStudio() { if (this.s.owned.studio) return null; this.s.owned.studio = 'rent'; if (!this.home()?.id || !this.s.owned[this.s.home]) this.s.home = 'studio'; this.g.landmarksDirty?.(); this.g.save(); return 'שכרת את דירת החדר'; }
  setHome(id) { if (!this.s.owned[id]) return null; this.s.home = id; this.g.landmarksDirty?.(); this.g.save(); return `${this.home(id).name} — הבית הראשי שלך`; }
  buyBiz(id) {
    const B = this.biz.find((b) => b.id === id); if (!B || this.s.biz[id]) return null;
    if (!this.payBig(B.price, `קניית ${B.name}`)) return `חסר ${fmt(B.price - this.cashAndBank())}`;
    this.s.biz[id] = { lvl: 1, since: this.s.day, earned: 0 };
    this._goal('biz1'); if (Object.keys(this.s.biz).length >= 3) this._goal('biz3');
    this.g.save();
    return `💼 ${B.name} — שלך! הרווח (${fmt(B.income)} ליום) נכנס לחשבון כל בוקר`;
  }
  upgradeBiz(id) {
    const B = this.biz.find((b) => b.id === id), o = this.s.biz[id]; if (!o || o.lvl >= UPGRADE.length) return null;
    const cost = Math.round(B.price * 0.5 * o.lvl);
    if (!this.payBig(cost, `שדרוג ${B.name}`)) return `השדרוג עולה ${fmt(cost)}`;
    o.lvl++; this.g.save();
    return `${B.name} שודרג לרמה ${o.lvl} — רווח יומי ${fmt(this.bizIncome(id))}`;
  }
  sellBiz(id) {
    const B = this.biz.find((b) => b.id === id), o = this.s.biz[id]; if (!o) return null;
    const get = Math.round(B.price * (1 + (o.lvl - 1) * 0.5) * 0.8);
    delete this.s.biz[id]; this.g.econ.earn(get, `מכירת ${B.name}`); this._led(get, `מכירת ${B.name}`); this.g.save();
    return `נמכר ב־${fmt(get)}`;
  }
  foundCompany(id) {
    const C = COMPANIES.find((c) => c.id === id); if (this.s.comp[id]) return null;
    if (Object.keys(this.s.biz).length < C.needBiz) return `צריך ${C.needBiz} עסקים לפחות`;
    if (!this.payBig(C.price, `הקמת ${C.name}`)) return `חסר ${fmt(C.price - this.cashAndBank())}`;
    this.s.comp[id] = { since: this.s.day }; this._goal('company'); this.g.save();
    return `🏢 הקמת ${C.name}! רווח ${fmt(C.income)} ליום`;
  }
  deposit(n) { const E = this.g.econ; n = Math.min(n, E.money); if (n <= 0) return null; E.money -= n; this.s.bank += n; this.g.save(); return `הפקדת ${fmt(n)} — ריבית ${(BANK_RATE * 100).toFixed(1)}% ליום`; }
  withdraw(n) { n = Math.min(n, this.s.bank); if (n <= 0) return null; this.s.bank -= n; this.g.econ.money += n; this.g.save(); return `משכת ${fmt(n)}`; }
  payMortgage(id) {
    const m = this.s.mortgages[id]; if (!m) return null;
    if (!this.payBig(m.left, 'סגירת משכנתא')) return `צריך ${fmt(m.left)} כדי לסגור`;
    delete this.s.mortgages[id]; this.s.owned[id] = 'own'; this.g.save();
    return 'המשכנתא נסגרה — הבית שלך לגמרי';
  }

  // ------------------------------------------------------------------ the day
  // runs once per game day (at midnight, or when you sleep through it)
  settle() {
    const E = this.g.econ, S = this.s;
    S.day++;
    let inc = 0, cost = 0;
    for (const id in S.biz) { const B = BIZ.find((b) => b.id === id); const n = Math.round(this.bizIncome(id) * (0.85 + Math.random() * 0.3)); S.biz[id].earned = (S.biz[id].earned || 0) + n; inc += n; this._led(n, B.name); }
    for (const id in S.comp) { const C = COMPANIES.find((c) => c.id === id); const n = Math.round(C.income * (0.8 + Math.random() * 0.4)); inc += n; this._led(n, C.name); }
    const interest = Math.round(S.bank * BANK_RATE); if (interest) { S.bank += interest; this._led(interest, 'ריבית בבנק'); }
    for (const H of HOMES) {
      const st = S.owned[H.id];
      if (st === 'rent') { cost += H.rent; this._led(-H.rent, `שכירות: ${H.name}`); }
      if (st === 'own' || st === 'mortgage') { const t = Math.round(H.price * TAX_RATE); if (t) { cost += t; this._led(-t, `ארנונה ואחזקה: ${H.name}`); } }
      const m = S.mortgages[H.id];
      if (m) { const p = Math.min(m.daily, m.left); m.left -= p; cost += p; this._led(-p, `משכנתא: ${H.name}`); if (m.left <= 0) { delete S.mortgages[H.id]; S.owned[H.id] = 'own'; this.g.toast(`🎉 סיימת לשלם את המשכנתא על ${H.name}!`, 4); } }
    }
    E.money += inc;
    // pay the bills: cash, then bank, otherwise it becomes debt (paid back first thing next time)
    let due = cost + S.debt; S.debt = 0;
    const c1 = Math.min(E.money, due); E.money -= c1; due -= c1;
    const c2 = Math.min(S.bank, due); S.bank -= c2; due -= c2;
    S.debt = due;
    // evicted from the rented studio after running up too much debt on it
    if (S.debt > 0 && S.owned.studio === 'rent' && S.debt > HOMES[0].rent * 4) { delete S.owned.studio; if (S.home === 'studio') S.home = this.homes.find((h) => this.owns(h.id))?.id || null; this.g.toast('📄 פונית מדירת החדר — לא שילמת שכירות. אפשר לשכור שוב בתפריט "חיים ועושר".', 5); this.g.landmarksDirty?.(); }
    this.lastDay = { day: S.day, inc, cost, debt: S.debt };
    this._checkGoals();
    return this.lastDay;
  }
  // lie down in your own bed, then: sleep until 7:00 (or a short nap during the day)
  sleep() {
    const g = this.g, env = g.env, h = env.hour;
    const night = h >= 19 || h < 7;
    const hours = night ? ((7 - h + 24) % 24 || 8) : 3;
    const fade = document.getElementById('fade');
    fade?.classList.add('on');
    g.player.sleepBusy = true;
    setTimeout(() => {
      const crosses = h + hours >= 24;
      env.hour = (h + hours) % 24; this.s.lastHour = env.hour;
      this.s.energy = night ? 100 : Math.min(100, this.s.energy + 35);
      this.s.hunger = Math.max(5, this.s.hunger - hours * 2.2);
      g.econ.heal(night ? 60 : 20);
      const d = crosses ? this.settle() : null;
      g.save();
      fade?.classList.remove('on');
      g.player.sleepBusy = false;
      g.toast(night ? `☀️ בוקר טוב! יום ${this.s.day}${d ? ` · הכנסות ${fmt(d.inc)} · הוצאות ${fmt(d.cost)}${d.debt ? ` · חוב ${fmt(d.debt)}` : ''}` : ''}` : '😌 מנוחת צהריים — יותר אנרגיה', 5);
    }, 1100);
  }

  // ------------------------------------------------------------------ goals: the road from nothing to an empire
  goals() {
    const E = this.g.econ, S = this.s;
    return [
      { id: 'job', text: 'לעבוד במשמרת ראשונה (טלפון ← עבודות)', done: S.earnedJobs > 0 },
      { id: 'save10', text: 'לחסוך ₪10,000', done: this.cashAndBank() >= 10000 || !!S.goals.save10 },
      { id: 'car', text: 'לקנות רכב ראשון (סוכנות הרכב)', done: E.ownedCars.length > 0 },
      { id: 'biz1', text: 'לקנות עסק ראשון', done: !!S.goals.biz1 || Object.keys(S.biz).length > 0 },
      { id: 'flat', text: 'לקנות דירה משלך', done: HOMES.some((H) => H.tier >= 1 && this.owns(H.id)) },
      { id: 'biz3', text: 'שלושה עסקים', done: Object.keys(S.biz).length >= 3 },
      { id: 'mil', text: 'שווי נקי של מיליון', done: this.netWorth() >= 1e6 || !!S.goals.mil },
      { id: 'company', text: 'להקים חברה', done: Object.keys(S.comp).length > 0 },
      { id: 'villa', text: 'לקנות את וילת החוף', done: this.ownsVilla() },
      { id: 'empire', text: 'שווי נקי של 100 מיליון — אימפריה', done: this.netWorth() >= 1e8 },
    ];
  }
  _goal(id) { this.s.goals[id] = true; }
  _checkGoals() {
    for (const G of this.goals()) if (G.done && !this.s.goals['ok_' + G.id]) { this.s.goals['ok_' + G.id] = true; if (G.id === 'save10' || G.id === 'mil') this.s.goals[G.id] = true; this.g.toast(`🏅 יעד הושג: ${G.text}`, 3.5); }
  }

  // ------------------------------------------------------------------ every frame
  update(dt) {
    const g = this.g, S = this.s, p = g.player, h = g.env.hour;
    if (S.lastHour == null) S.lastHour = h;
    let dh = h - S.lastHour; if (dh < -12) { dh += 24; this.settleAndTell(); }
    S.lastHour = h;
    if (dh > 0 && dh < 2) {
      const lying = p.state === 'sitting' && p.seq?.seat.kind === 'sleep', sitting = p.state === 'sitting' && !lying;
      const running = p.state === 'foot' && Math.hypot(p.vx || 0, p.vz || 0) > 4.5;
      S.hunger = Math.max(0, S.hunger - dh * HUNGER_PER_H);
      S.energy = Math.min(100, Math.max(0, S.energy + dh * (lying ? 14 : sitting ? 3 : -ENERGY_PER_H * (running ? 1.8 : 1))));
      if (S.hunger <= 0) g.hurt?.(dh * 10, 'רעב');
    }
    p.tired = S.energy < 8;
    // warnings, once each time a need drops low
    const warn = (k, on, msg) => { if (on && !this['_w' + k]) { this['_w' + k] = true; g.toast(msg, 3.5); } if (!on) this['_w' + k] = false; };
    warn('h', S.hunger < 20, '🍔 אתה רעב — תאכל משהו (חנויות אוכל, מסעדות, הציוד)');
    warn('e', S.energy < 15, '😴 אתה עייף — לך לישון במיטה בבית. בלי אנרגיה אי אפשר לרוץ');
    // offer a full night's sleep when you lie down in your own bed
    p.sleepOffer = p.state === 'sitting' && p.seq?.seat.kind === 'sleep' && !!this.myHomeHere(p);
    this._t = (this._t || 0) - dt;
    if (this._t <= 0) { this._t = 1; this._checkGoals(); this.hud(); }
  }
  settleAndTell() { const d = this.settle(); this.g.toast(`📅 יום ${this.s.day} · עסקים ${fmt(d.inc)} · הוצאות ${fmt(d.cost)}${d.debt ? ` · חוב ${fmt(d.debt)}` : ''}`, 4.5); this.g.save(); }
  onEat(id, F) {
    this.s.hunger = Math.min(100, this.s.hunger + (id === 'drink' ? 4 : F.heal * 1.4 + 6));
    if (id === 'coffee' || id === 'shake' || id === 'drink') this.s.energy = Math.min(100, this.s.energy + (id === 'coffee' ? 18 : 6));
  }

  nearDoor(p) { if (p.state !== 'foot') return false; this._locate(); return [...this.homes, ...this.biz].some((D) => Math.hypot(p.x - D.door.x, p.z - D.door.z) < 2.6); }
  // door prompts: buy a home / a business on the spot
  promptFor(p) {
    if (p.state !== 'foot' || p.y > 2) return null;
    this._locate();
    for (const H of this.homes) {
      if (Math.hypot(p.x - H.door.x, p.z - H.door.z) > 2.6) continue;
      const st = this.s.owned[H.id];
      if (st) return { text: `${H.icon} ${H.name} — ${st === 'rent' ? 'שכור' : 'שלך'}`, action: () => this.open('homes', H.id) };
      return { text: `🏷️ למכירה: ${H.name} · ${fmt(H.price)}`, action: () => this.open('homes', H.id) };
    }
    for (const B of this.biz) {
      if (Math.hypot(p.x - B.door.x, p.z - B.door.z) > 2.6) continue;
      const o = this.s.biz[B.id];
      return { text: o ? `💼 ${B.name} — העסק שלך (רמה ${o.lvl})` : `💼 לקנות את העסק: ${B.name} · ${fmt(B.price)}`, action: () => this.open('biz', B.id) };
    }
    return null;
  }

  // map icons for homes and businesses
  landmarks() {
    this._locate();
    const L = [];
    for (const H of this.homes) {
      const st = this.s.owned[H.id], mine = H.id === this.s.home && st;
      L.push({ short: mine ? 'הבית שלי' : st ? H.name.split(' —')[0] : `למכירה ${short(H.price)}`, name: `${H.name}${st ? (st === 'rent' ? ' (שכור)' : ' (שלך)') : ` — למכירה ${fmt(H.price)}`}`, icon: mine ? '🏠' : st ? '🔑' : '🏷', color: mine ? '#e0533b' : st ? '#b5651d' : '#5c6b73', x: H.door.x, z: H.door.z, minor: !st && H.tier > 1 });
    }
    for (const B of this.biz) { const o = this.s.biz[B.id]; L.push({ short: o ? `${B.name.split(' ')[0]} (שלך)` : `עסק ${short(B.price)}`, name: `${B.name}${o ? ' — העסק שלך' : ` — עסק למכירה ${fmt(B.price)}`}`, icon: o ? '💼' : '🏪', color: o ? '#1e8449' : '#566573', x: B.door.x, z: B.door.z, minor: !o }); }
    return L;
  }

  // ------------------------------------------------------------------ HUD: hunger + energy under the money
  hud() {
    let el = document.getElementById('needs');
    if (!el) {
      el = document.createElement('div'); el.id = 'needs';
      el.innerHTML = '<div class="need" title="רעב"><span>🍔</span><b><i id="needH"></i></b></div><div class="need" title="אנרגיה"><span>⚡</span><b><i id="needE"></i></b></div><div id="netw"></div>';
      document.getElementById('stats')?.appendChild(el);
    }
    const H = document.getElementById('needH'), E = document.getElementById('needE');
    H.style.width = this.s.hunger + '%'; E.style.width = this.s.energy + '%';
    H.classList.toggle('low', this.s.hunger < 20); E.classList.toggle('low', this.s.energy < 15);
    const nw = document.getElementById('netw'), txt = `${this.status()} · יום ${this.s.day}${this.s.bank ? ` · 🏦 ${short(this.s.bank)}` : ''}`;
    if (nw.textContent !== txt) nw.textContent = txt;
  }

  // ------------------------------------------------------------------ the "life & wealth" panel
  _ui() {
    if (this.el) return;
    const btn = document.createElement('button'); btn.id = 'lifeBtn'; btn.type = 'button'; btn.setAttribute('aria-label', 'חיים ועושר'); btn.textContent = '💼';
    document.getElementById('hud').appendChild(btn);
    btn.addEventListener('pointerdown', (e) => { e.preventDefault(); e.stopPropagation(); if (this.g.state === 'playing') this.open(); });
    const el = document.createElement('div'); el.id = 'lifePanel'; el.className = 'panel-overlay';
    el.innerHTML = `<div class="creator-panel life"><div class="shead"><h2>חיים ועושר</h2><button class="mbtn" data-close type="button">סגור</button></div>
      <div class="ltabs">${[['me', '📊 אני'], ['homes', '🏠 נדל״ן'], ['biz', '💼 עסקים'], ['bank', '🏦 בנק'], ['cars', '🚗 רכבים']].map(([k, t]) => `<button type="button" data-tab="${k}">${t}</button>`).join('')}</div>
      <div class="smsg"></div><div class="items"></div></div>`;
    document.body.appendChild(el); this.el = el;
    el.addEventListener('click', (e) => {
      if (e.target === el || e.target.closest('[data-close]')) return this.close();
      const t = e.target.closest('[data-tab]'); if (t) { this.tab = t.dataset.tab; this.focus = null; this.msg(''); this.render(); }
    });
  }
  open(tab = 'me', focus = null) {
    this._ui(); this._locate();
    if (this.g.state !== 'playing') return;
    this.g.state = 'life'; this.tab = tab; this.focus = focus; this.msg('');
    this.el.classList.add('show'); this.render();
  }
  close() { this.el?.classList.remove('show'); if (this.g.state === 'life') { this.g.state = 'playing'; this.g.input.endFrame(); this.g.clock.getDelta(); } }
  msg(t) { const m = this.el?.querySelector('.smsg'); if (m) m.textContent = t; }
  render() {
    const g = this.g, E = g.econ, S = this.s, list = this.el.querySelector('.items');
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    list.innerHTML = '';
    const sec = (t) => { const d = document.createElement('div'); d.className = 'lsec'; d.textContent = t; list.appendChild(d); };
    const row = (name, desc, label, fn, disabled, hl) => {
      const r = document.createElement('div'); r.className = 'srow' + (hl ? ' lhl' : '');
      r.innerHTML = `<div class="sname"><b>${name}</b>${desc ? `<small>${desc}</small>` : ''}</div>`;
      if (label) for (const [lab, f, dis] of Array.isArray(label) ? label : [[label, fn, disabled]]) {
        const b = document.createElement('button'); b.className = 'sbuy'; b.type = 'button'; b.textContent = lab; b.disabled = !!dis;
        b.onclick = () => { const m = f(); if (m) this.msg(m); if (this.el.classList.contains('show')) this.render(); };
        r.appendChild(b);
      }
      list.appendChild(r); if (hl) setTimeout(() => r.scrollIntoView({ block: 'center' }), 0);
    };
    const nav = (pt, name) => () => { g.gps.set({ x: pt.x, z: pt.z, name, radius: 4 }, g.playerPos()); this.close(); g.toast(`📍 ${name} — מסומן במפה`, 2.5); return null; };
    const near = (pt) => { const P = g.playerPos(); return Math.hypot(P.x - pt.x, P.z - pt.z) < 6 && g.player.state === 'foot'; };
    const ns = this.nextStatus();
    if (this.tab === 'me') {
      sec('המצב שלי');
      row(`💰 מזומן ${fmt(E.money)} · 🏦 בנק ${fmt(S.bank)}${S.debt ? ` · חוב ${fmt(S.debt)}` : ''}`, `שווי נקי ${fmt(this.netWorth())} · ${this.status()}${ns ? ` · הבא: "${ns[1]}" ב־${fmt(ns[0])}` : ''}`);
      row(`📅 יום ${S.day} · ${g.env.clockText}`, `הכנסה יומית מעסקים ${fmt(this.dailyIncome())} · הוצאות קבועות ${fmt(this.dailyCosts())} ליום`);
      row(`🍔 רעב ${Math.round(S.hunger)}% · ⚡ אנרגיה ${Math.round(S.energy)}% · ❤ ${Math.round(E.health)}%`, 'אוכלים מהציוד או בחנויות אוכל. ישנים במיטה בבית (נשכבים עליה ← "לישון עד הבוקר")');
      const H = this.home();
      row(H ? `${H.icon} הבית: ${H.name}` : '🏚️ אין לך בית', H ? 'לחץ כדי לסמן את הדרך הביתה' : 'אפשר לשכור דירת חדר בלשונית נדל״ן', H ? 'נווט' : null, H ? nav(H.door, H.name) : null);
      if (this.myHomeHere()) row('👕 ארון בגדים', 'אתה בבית — אפשר להחליף לכל בגד שקנית', 'לפתוח', () => { this.close(); g.openShop('wardrobe', 'הבית שלי'); return null; });
      sec('הקריירה שלי');
      const jobsDone = Object.entries(S.jobTasks);
      if (!jobsDone.length) row('עוד לא עבדת', 'פותחים את הטלפון ← "עבודות" ובוחרים משמרת. כל 4 משימות באותה עבודה = העלאה של 15%');
      for (const [id, n] of jobsDone) { const J = JOBS.find((j) => j.id === id); row(`${J?.icon || '💼'} ${J?.name || id} — דרגה ${this.jobLevel(id)}`, `${n} משימות · שכר +${Math.round((this.jobMult(id) - 1) * 100)}%`); }
      row('סך הכול הרווחת מעבודה', fmt(S.earnedJobs));
      sec('הדרך למעלה');
      for (const G of this.goals()) row(`${G.done ? '✅' : '⬜'} ${G.text}`, '');
      sec('תנועות אחרונות');
      if (!S.ledger.length) row('אין עדיין', '');
      for (const L of S.ledger.slice(0, 10)) row(`${L.amount >= 0 ? '+' : '−'}${fmt(Math.abs(L.amount))}`, `יום ${L.d} · ${L.what}`);
    } else if (this.tab === 'homes') {
      sec(`נדל״ן · יש לך ${fmt(this.cashAndBank())} (מזומן + בנק)`);
      for (const H of this.homes) {
        const st = S.owned[H.id], m = S.mortgages[H.id], here = near(H.door), isHome = S.home === H.id && st;
        const head = `${H.icon} ${H.name}${isHome ? ' · 🏠 הבית הראשי' : ''}`;
        let desc = H.desc + (H.price ? ` · מחיר ${fmt(H.price)} · אחזקה ${fmt(Math.round(H.price * TAX_RATE))}/יום` : ` · שכירות ${fmt(H.rent)}/יום`);
        if (m) desc += ` · משכנתא: נשאר ${fmt(m.left)} (${fmt(m.daily)}/יום)`;
        const acts = [['נווט', nav(H.door, H.name)]];
        if (H.id === 'studio') {
          if (!st) acts.push(['לשכור', () => this.rentStudio()]);
          else if (!isHome) acts.push(['לגור כאן', () => this.setHome(H.id)]);
        } else if (!st) {
          const down = Math.round(H.price * MORTGAGE_DOWN);
          acts.push([here ? `לקנות ${short(H.price)}` : 'קונים בדלת', () => this.buyHome(H.id, false), !here]);
          if (here) acts.push([`משכנתא ${short(down)}`, () => this.buyHome(H.id, true)]);
        } else {
          if (!isHome) acts.push(['לגור כאן', () => this.setHome(H.id)]);
          if (m) acts.push([`לסגור ${short(m.left)}`, () => this.payMortgage(H.id)]);
          acts.push([`למכור ${short(H.price * 0.85 - (m?.left || 0))}`, () => (confirm(`למכור את ${H.name}?`) ? this.sellHome(H.id) : null)]);
        }
        row(head, (st ? (st === 'rent' ? '🔑 שכור · ' : '🔑 שלך · ') : here ? '📍 אתה בדלת · ' : '') + desc, acts, null, false, this.focus === H.id);
      }
      row('איך קונים?', 'מגיעים לדלת הבניין (נווט), לוחצים E / "פעולה" ובוחרים: מזומן מלא, או משכנתא — 30% עכשיו והיתרה ב־100 ימים (+12%). הבנק נותן משכנתא רק עם הכנסה מעסקים.');
    } else if (this.tab === 'biz') {
      sec(`עסקים · הכנסה יומית ${fmt(this.dailyIncome())}`);
      for (const B of this.biz) {
        const o = S.biz[B.id], here = near(B.door);
        const acts = [['נווט', nav(B.door, B.name)]];
        if (!o) acts.push([here ? `לקנות ${short(B.price)}` : 'קונים בדלת', () => this.buyBiz(B.id), !here]);
        else {
          if (o.lvl < UPGRADE.length) acts.push([`שדרוג ${short(B.price * 0.5 * o.lvl)}`, () => this.upgradeBiz(B.id)]);
          acts.push(['למכור', () => (confirm(`למכור את ${B.name}?`) ? this.sellBiz(B.id) : null)]);
        }
        row(`${B.icon} ${B.name}${o ? ` · רמה ${o.lvl}` : ''}`, o ? `שלך · רווח ${fmt(this.bizIncome(B.id))}/יום · הרווחת ממנו ${fmt(o.earned || 0)}${o.lvl < UPGRADE.length ? ` · אחרי שדרוג ${fmt(Math.round(B.income * UPGRADE[o.lvl]))}/יום` : ''}` : `מחיר ${fmt(B.price)} · רווח ~${fmt(B.income)} ליום · מחזיר את עצמו בכ־${Math.round(B.price / B.income)} ימים`, acts, null, false, this.focus === B.id);
      }
      sec('חברות — אחרי שיש לך כמה עסקים');
      const nb = Object.keys(S.biz).length;
      for (const C of COMPANIES) {
        const o = S.comp[C.id];
        row(`${C.icon} ${C.name}`, o ? `שלך מאז יום ${o.since} · רווח ~${fmt(C.income)}/יום` : `${C.desc} · ${fmt(C.price)} · ~${fmt(C.income)}/יום · דורש ${C.needBiz} עסקים (יש ${nb})`, o ? null : `להקים ${short(C.price)}`, () => this.foundCompany(C.id), nb < C.needBiz);
      }
    } else if (this.tab === 'bank') {
      sec(`🏦 הבנק המרכזי · ריבית ${(BANK_RATE * 100).toFixed(1)}% ליום על החיסכון`);
      row(`בחשבון: ${fmt(S.bank)}`, `מזומן עליך: ${fmt(E.money)}${S.debt ? ` · חוב: ${fmt(S.debt)}` : ''}. כסף בבנק לא הולך לאיבוד אם מתעלפים, ומשמש לקניות גדולות.`);
      const amt = [1000, 10000, 100000];
      row('להפקיד', '', [...amt.map((a) => [short(a), () => this.deposit(a), E.money < a]), ['הכול', () => this.deposit(E.money), E.money <= 0]]);
      row('למשוך', '', [...amt.map((a) => [short(a), () => this.withdraw(a), S.bank < a]), ['הכול', () => this.withdraw(S.bank), S.bank <= 0]]);
      for (const id in S.mortgages) { const m = S.mortgages[id], H = this.home(id); row(`משכנתא: ${H.name}`, `נשאר ${fmt(m.left)} · ${fmt(m.daily)} ליום`, `לסגור ${short(m.left)}`, () => this.payMortgage(id), this.cashAndBank() < m.left); }
    } else if (this.tab === 'cars') {
      sec(`הרכבים שלי (${E.ownedCars.length})`);
      if (!E.ownedCars.length) row('אין לך עדיין רכב', 'סוכנות הרכב מוכרת מאופניים (₪600) ועד מכוניות על. רכב ראשון זול: האצ׳בק ₪12,000', 'נווט לסוכנות', () => { const B = this.biz.find((b) => b.id === 'dealer'); return B ? nav(B.door, 'סוכנות רכב')() : null; });
      const kept = g.vehicles.kept || [];
      for (const c of E.ownedCars) {
        const v = kept.find((q) => q.ownedRef === c), T = g.vehicleTypes[c.type];
        row(`🚗 ${T?.name || c.type}`, v ? `${Math.round(Math.hypot(v.x - g.playerPos().x, v.z - g.playerPos().z))} מ׳ ממך · נזק ${Math.round(v.damage)}%` : 'מחכה ליד הבית', v ? [['נווט', nav(v, T.name)], ['גרר אליי ₪200', () => g.deliverVehicle(v), g.player.state !== 'foot']] : null);
      }
    }
  }
}

const short = (n) => { n = Math.round(n); return n >= 1e6 ? '₪' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? '₪' + Math.round(n / 1e3) + 'K' : fmt(n); };
const CAR_PRICES = { pitz: 14000, volta: 95000, sela: 52000, atlas: 160000, retro: 75000, pulsar: 650000, cruiser: 24000, dirt: 11000, hatch: 12000, sedan: 18000, taxi: 22000, van: 30000, pickup: 36000, coupe: 38000, suv: 45000, convertible: 60000, muscle: 70000, luxury: 85000, sports: 140000, moto: 15000, bicycle: 600, hyper: 900000, heli: 400000 };
export const carPrice = (t) => CAR_PRICES[t];
