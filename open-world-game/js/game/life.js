// Life & wealth: from the street to a billion.
//   Level 1  חיי רחוב       - ₪1,000, plain clothes, no home: sleep on a park bench, find work
//   Level 2  מתחילים        - a regular job and a roof (rent the studio, buy a flat), the first cheap car
//   Level 3  מצליח          - a car, savings: businesses, rental investments and mortgages open up
//   Level 4  מיליונר        - ₪1M net worth + 3 businesses: penthouse, villa, companies, a personal assistant who walks with you
//   Level 5  מיליארדר       - ₪1B net worth: bodyguards, a personal driver and a limousine, mega projects
// Everything is a real system: needs (hunger, energy), sleeping (bench or your own bed), homes that are real buildings you
// walk into (bought at their door), businesses in real shops with employees, apartments and office floors to rent out,
// towers turned into hotels, companies you grow, a bank, career raises, and the people who follow you once you are rich.
// One game day = 24 real minutes (sky.js). All money is fictional game money.
import * as WG from '../world/worldGen.js';
import { VILLA } from '../world/layout.js';
import { fmt } from './economy.js';
import { JOBS } from './jobs.js';

// ------------------------------------------------------------------ levels
export const LEVELS = [
  { n: 1, name: 'חיי רחוב', icon: '🥾', need: 'מתחילים כאן: ₪1,000 בכיס, בלי בית' },
  { n: 2, name: 'מתחילים', icon: '🔑', need: '6 משימות בעבודה + קורת גג (שכירות או דירה)' },
  { n: 3, name: 'מצליח', icon: '📈', need: 'רכב משלך + שווי נקי ₪100,000' },
  { n: 4, name: 'מיליונר', icon: '💎', need: 'שווי נקי ₪1,000,000 + שלושה עסקים או נכסים מניבים' },
  { n: 5, name: 'מיליארדר', icon: '👑', need: 'שווי נקי ₪1,000,000,000' },
];
const UNLOCKS = {
  2: ['קניית דירה ראשונה', 'חליפות ובגדים טובים יותר', 'רכב ראשון'],
  3: ['קניית עסקים והעסקת עובדים', 'דירות להשקעה ומשכנתאות', 'בתים פרטיים'],
  4: ['פנטהאוז ווילת החוף', 'הקמת חברות ומלונות', 'עוזרת אישית שהולכת איתך', 'משרדים להשכרה'],
  5: ['צוות שומרי ראש', 'נהג אישי ולימוזינה', 'פרויקטי ענק'],
};

// ------------------------------------------------------------------ homes (real buildings, real interiors)
// anchor: the building of that kind nearest to this point (the world is deterministic, so it is always the same one)
export const HOMES = [
  { id: 'studio', name: 'דירת חדר שכורה', icon: '🛏️', kind: 'apartment', anchor: [530, 545], rent: 90, price: 0, tier: 0, lvl: 1,
    desc: 'חדר עם מיטה, ספה ומטבחון בבניין מגורים ליד כיכר העירייה. שכירות יומית.' },
  { id: 'flat', name: 'דירת 3 חדרים — רמת הים', icon: '🏢', kind: 'apartment', anchor: [420, 700], price: 240000, tier: 1, lvl: 2,
    desc: 'סלון, מטבח, חדר שינה. בניין עם מעלית. הבית הראשון שבאמת שלך.' },
  { id: 'house', name: 'בית פרטי — שכונת הגפנים', icon: '🏡', kind: 'house', anchor: [250, 150], price: 780000, tier: 2, lvl: 3,
    desc: 'בית עם חצר ושתי קומות בשכונה שקטה.' },
  { id: 'modern', name: 'בית מודרני — ליד החוף', icon: '🏘️', kind: 'house', anchor: [770, 880], price: 1650000, tier: 3, lvl: 3,
    desc: 'בית גדול קרוב לטיילת, חניה לכמה רכבים.' },
  { id: 'penthouse', name: 'פנטהאוז — רובע המגדלים', icon: '🌆', kind: 'tower', anchor: [500, 400], price: 3900000, tier: 4, lvl: 4,
    desc: 'הקומה העליונה במגדל במרכז העיר, נוף על כל לוס אנטוס.' },
  { id: 'villa', name: 'וילת החוף — אחוזה עם בריכה', icon: '🏰', kind: 'villa', price: 7500000, tier: 5, lvl: 4,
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
// rental investments: apartment buildings (buy flats one by one, or the whole building), office floors in towers
const RENT_BUILDINGS = [
  { id: 'rb1', name: 'בניין "הדקלים"', anchor: [150, 330], units: 8, unit: 190000 },
  { id: 'rb2', name: 'בניין "שדרות הים"', anchor: [880, 560], units: 10, unit: 260000 },
  { id: 'rb3', name: 'בניין "גני העיר"', anchor: [620, 960], units: 12, unit: 310000 },
  { id: 'rb4', name: 'מגדל מגורים "אופק"', anchor: [180, 1250], units: 16, unit: 420000, lvl: 4 },
];
const RENT_YIELD = 0.0045;                    // rent per game day, of the flat's price
const OFFICES = [
  { id: 'of1', name: 'קומת משרדים — מגדל העסקים', anchor: [600, 360], floors: 6, floor: 6000000, rent: 33000 },
  { id: 'of2', name: 'קומת משרדים — מגדל הזכוכית', anchor: [420, 470], floors: 8, floor: 9500000, rent: 54000 },
];
// hotels: a tower in the city is bought, renovated (takes game days) and opened as a hotel
const HOTELS = [
  { id: 'h1', name: 'מלון בוטיק "גלים"', anchor: [720, 300], price: 40000000, days: 3, income: 230000, staff: 40 },
  { id: 'h2', name: 'מלון "גרנד לוס אנטוס"', anchor: [380, 330], price: 220000000, days: 6, income: 1150000, staff: 180 },
  { id: 'h3', name: 'אתר נופש "קו החוף"', anchor: [560, 1300], price: 900000000, days: 10, income: 4400000, staff: 650, lvl: 5 },
];
export const COMPANIES = [
  { id: 'realestate', name: 'חברת נדל״ן', icon: '🏗️', price: 4000000, income: 85000, needBiz: 3, desc: 'קונה, משפצת ומשכירה דירות בכל העיר' },
  { id: 'logistics', name: 'חברת הובלות ולוגיסטיקה', icon: '🚚', price: 7500000, income: 150000, needBiz: 5, desc: 'צי משאיות, מחסנים בנמל ומשלוחים' },
  { id: 'tech', name: 'חברת הייטק', icon: '💻', price: 15000000, income: 310000, needBiz: 7, desc: 'אפליקציות ושירותי ענן — הצמיחה הכי גדולה' },
  { id: 'airline', name: 'חברת תעופה', icon: '✈️', price: 40000000, income: 780000, needBiz: 10, desc: 'טיסות מנמל התעופה לוס אנטוס לבל־ריב ולעולם' },
  { id: 'conglomerate', name: 'קונצרן "לוס אנטוס החזקות"', icon: '🏛️', price: 300000000, income: 5200000, needBiz: 10, lvl: 5, desc: 'בנקים, ביטוח, נמל ותקשורת — אימפריה' },
];
const COMP_MAX = 6;                           // expansions: each doubles the company's profit and value
const STAFF_MAX = 6;                          // employees per business: each +22% profit, salary 12% of the base profit
const STATUS = [[0, 'חסר בית'], [5000, 'עובד קשה'], [120000, 'מעמד ביניים'], [600000, 'אמיד'], [1500000, 'מיליונר'], [50000000, 'עשיר מאוד'], [1000000000, 'מיליארדר'], [10000000000, 'איל הון']];
const UPGRADE = [1, 1.45, 1.95, 2.6];         // business profit multiplier per level (1..4)
const BANK_RATE = 0.002;                      // savings interest per game day
const MORTGAGE_DOWN = 0.3, MORTGAGE_DAYS = 100, MORTGAGE_RATE = 1.12;
const TAX_RATE = 0.0002;                      // property upkeep per game day (of the price)
const HUNGER_PER_H = 100 / 16, ENERGY_PER_H = 100 / 20;
// the people who work for you once you are rich (daily salary)
const ASSISTANT = { cost: 2500, lvl: 4 }, GUARDS = { cost: 18000, n: 4, lvl: 5 }, DRIVER = { cost: 4000, lvl: 5 };
// clothes: the real outfits in the clothes shop open with the levels (price decides)
export const outfitLevel = (price) => (price <= 700 ? 1 : price <= 1400 ? 2 : 3);
export const START_OUTFIT = 'Male_Adult_14';  // plain grey shirt and khaki trousers

export class Life {
  constructor(game) { this.g = game; this.reset(); this._located = false; this.homes = []; this.biz = []; this.entourage = []; }
  reset() {
    this.s = {
      v: 2, day: 1, level: 1, home: null, owned: {}, mortgages: {}, biz: {}, comp: {}, rent: {}, offices: {}, hotels: {},
      bank: 0, debt: 0, hunger: 70, energy: 75, jobTasks: {}, earnedJobs: 0, ledger: [], goals: {}, lastHour: null,
      staff: { assistant: false, guards: false, driver: false },
    };
  }
  toJSON() { return this.s; }
  load(o, hadSave) {
    this.reset();
    if (o && o.v) {
      Object.assign(this.s, o);
      for (const k of ['rent', 'offices', 'hotels', 'comp', 'biz', 'mortgages', 'owned', 'goals', 'jobTasks']) this.s[k] ||= {};
      this.s.staff ||= { assistant: false, guards: false, driver: false };
      if (o.v < 2) { this.s.level = 1; this.s.v = 2; this._checkLevel(true); }
      for (const id in this.s.comp) this.s.comp[id].lvl ||= 1;
      for (const id in this.s.biz) this.s.biz[id].staff ||= 0;
      return;
    }
    // an older saved game (before the life update) lived in the villa: keep it so nothing is taken away
    if (hadSave) { this.s.owned = { villa: 'own' }; this.s.home = 'villa'; this._checkLevel(true); }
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
    const nearest = (list, [x, z]) => { const b = list.filter((q) => !used.has(q)).sort((a, c) => Math.hypot(a.x - x, a.z - z) - Math.hypot(c.x - x, c.z - z))[0]; if (b) used.add(b); return b; };
    const out = (b) => { const dx = b.door.x - b.x, dz = b.door.z - b.z, L = Math.hypot(dx, dz) || 1; return { x: b.door.x + dx / L * 1.6, z: b.door.z + dz / L * 1.6 }; };
    this.homes = HOMES.map((H) => {
      if (H.kind === 'villa') { const b = WG.cellData(VILLA.bx, VILLA.bz).buildings.find((q) => q.villa) || { ...VILLA }; return { ...H, b, door: { x: VILLA.door.x, z: VILLA.door.z - 1.6 } }; }
      const b = nearest(cands[H.kind], H.anchor); return b ? { ...H, b, door: out(b) } : null;
    }).filter(Boolean);
    this.biz = BIZ.map((B) => {
      const b = (B._all || []).filter((q) => q.interior === 'shop' || q.interior === 'workshop').sort((a, c) => Math.hypot(a.x - 550, a.z - 545) - Math.hypot(c.x - 550, c.z - 545))[0] || (B._all || [])[0];
      return b ? { ...B, b, door: out(b) } : null;
    }).filter(Boolean);
    const place = (list, kind) => list.map((R) => { const b = nearest(cands[kind], R.anchor); return b ? { ...R, b, door: out(b) } : null; }).filter(Boolean);
    this.rentals = place(RENT_BUILDINGS, 'apartment');
    this.offices = place(OFFICES, 'tower');
    this.hotels = place(HOTELS, 'tower');
  }
  home(id = this.s.home) { this._locate(); return id ? this.homes.find((h) => h.id === id) : null; }
  hasHome() { return !!(this.s.home && this.s.owned[this.s.home]); }
  // where your cars wait: your home, or the city square while you have none
  homeDoor() { const h = this.hasHome() && this.home(); return h ? h.door : { x: 530, z: 545 }; }
  owns(id) { return this.s.owned[id] === 'own' || this.s.owned[id] === 'mortgage'; }
  ownsVilla() { return this.owns('villa'); }
  inside(b, p) { return b && Math.abs(p.x - b.x) < b.w / 2 + 0.2 && Math.abs(p.z - b.z) < b.d / 2 + 0.2; }
  myHomeHere(p = this.g.player) { this._locate(); return this.homes.find((h) => this.s.owned[h.id] && this.inside(h.b, p)); }
  level() { return this.s.level; }
  levelInfo(n = this.s.level) { return LEVELS[n - 1]; }

  // ------------------------------------------------------------------ money
  cashAndBank() { return this.g.econ.money + this.s.bank; }
  payBig(amount, what) {
    const E = this.g.econ;
    if (this.cashAndBank() < amount) return false;
    const fromCash = Math.min(E.money, amount);
    E.pay(fromCash, what);
    this.s.bank -= amount - fromCash;
    this._led(-amount, what);
    return true;
  }
  _led(amount, what) { this.s.ledger.unshift({ d: this.s.day, what, amount: Math.round(amount) }); this.s.ledger.length = Math.min(this.s.ledger.length, 50); }
  staffCost(id) { const B = BIZ.find((b) => b.id === id); return Math.round(B.income * 0.12); }
  bizIncome(id) { const B = BIZ.find((b) => b.id === id), o = this.s.biz[id]; return o ? Math.round(B.income * UPGRADE[o.lvl - 1] * (1 + 0.22 * (o.staff || 0))) : 0; }
  compIncome(id) { const C = COMPANIES.find((c) => c.id === id), o = this.s.comp[id]; return o ? C.income * 2 ** (o.lvl - 1) : 0; }
  compValue(id) { const C = COMPANIES.find((c) => c.id === id), o = this.s.comp[id]; return o ? C.price * 2 ** (o.lvl - 1) : 0; }
  rentIncome() {
    let n = 0;
    this._locate();
    for (const R of this.rentals) { const k = this.s.rent[R.id] || 0; n += k * R.unit * RENT_YIELD * (k >= R.units ? 1.15 : 1); }
    for (const O of this.offices) n += (this.s.offices[O.id] || 0) * O.rent;
    for (const H of this.hotels) { const o = this.s.hotels[H.id]; if (o && o.open) n += H.income; }
    return Math.round(n);
  }
  dailyIncome() {
    let n = this.rentIncome();
    for (const id in this.s.biz) n += this.bizIncome(id);
    for (const id in this.s.comp) n += this.compIncome(id);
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
    for (const id in this.s.biz) n += this.staffCost(id) * (this.s.biz[id].staff || 0);
    const S = this.s.staff; if (S.assistant) n += ASSISTANT.cost; if (S.guards) n += GUARDS.cost; if (S.driver) n += DRIVER.cost;
    return n;
  }
  propertyValue() {
    let n = 0;
    this._locate();
    for (const H of HOMES) if (this.owns(H.id)) n += H.price - (this.s.mortgages[H.id]?.left || 0);
    for (const R of this.rentals) n += (this.s.rent[R.id] || 0) * R.unit;
    for (const O of this.offices) n += (this.s.offices[O.id] || 0) * O.floor;
    for (const H of this.hotels) if (this.s.hotels[H.id]) n += H.price * (this.s.hotels[H.id].open ? 1.25 : 1);
    return n;
  }
  netWorth() {
    let n = this.g.econ.money + this.s.bank - this.s.debt + this.propertyValue();
    for (const id in this.s.biz) { const B = BIZ.find((b) => b.id === id); n += B.price * (1 + (this.s.biz[id].lvl - 1) * 0.5); }
    for (const id in this.s.comp) n += this.compValue(id);
    for (const c of this.g.econ.ownedCars) n += Math.round((carPrice(c.type) || 0) * 0.7);
    return Math.round(n);
  }
  status() { const w = this.netWorth(); let s = STATUS[0][1]; for (const [m, n] of STATUS) if (w >= m) s = n; return this.hasHome() || w >= 5000 ? s : 'חסר בית'; }
  incomeAssets() { return Object.keys(this.s.biz).length + Object.values(this.s.rent).reduce((a, b) => a + (b > 0 ? 1 : 0), 0) + Object.values(this.s.offices).reduce((a, b) => a + (b > 0 ? 1 : 0), 0) + Object.keys(this.s.hotels).length; }
  totalTasks() { return Object.values(this.s.jobTasks).reduce((a, b) => a + b, 0); }

  // ------------------------------------------------------------------ levels
  levelReady(n) {
    const w = this.netWorth();
    if (n === 2) return this.totalTasks() >= 6 && this.hasHome();
    if (n === 3) return this.g.econ.ownedCars.length > 0 && w >= 100000;
    if (n === 4) return w >= 1000000 && this.incomeAssets() >= 3;
    if (n === 5) return w >= 1000000000;
    return true;
  }
  levelProgress() {
    const n = this.s.level + 1; if (n > 5) return null;
    const w = this.netWorth(), t = this.totalTasks();
    const parts = n === 2 ? [[Math.min(1, t / 6), `עבודה ${Math.min(t, 6)}/6`], [this.hasHome() ? 1 : 0, this.hasHome() ? 'יש בית ✓' : 'אין בית']]
      : n === 3 ? [[this.g.econ.ownedCars.length ? 1 : 0, this.g.econ.ownedCars.length ? 'רכב ✓' : 'אין רכב'], [Math.min(1, w / 1e5), `${short(w)}/₪100K`]]
      : n === 4 ? [[Math.min(1, w / 1e6), `${short(w)}/₪1M`], [Math.min(1, this.incomeAssets() / 3), `נכסים מניבים ${Math.min(3, this.incomeAssets())}/3`]]
      : [[Math.min(1, w / 1e9), `${short(w)}/₪1B`]];
    return { n, k: parts.reduce((a, p) => a + p[0], 0) / parts.length, parts };
  }
  _checkLevel(silent) {
    while (this.s.level < 5 && this.levelReady(this.s.level + 1)) {
      this.s.level++;
      if (!silent) this._levelUp(this.s.level);
    }
  }
  _levelUp(n) {
    const L = LEVELS[n - 1];
    this.g.audio?.coin?.();
    let el = document.getElementById('levelUp');
    if (!el) { el = document.createElement('div'); el.id = 'levelUp'; document.body.appendChild(el); el.addEventListener('pointerdown', () => el.classList.remove('show')); }
    el.innerHTML = `<div class="lu-in"><small>עלית רמה</small><b>${L.icon} רמה ${n} — ${L.name}</b><ul>${(UNLOCKS[n] || []).map((u) => `<li>נפתח: ${u}</li>`).join('')}</ul></div>`;
    el.classList.remove('show'); void el.offsetWidth; el.classList.add('show');
    clearTimeout(this._luT); this._luT = setTimeout(() => el.classList.remove('show'), 6500);
    this.g.save();
  }
  needLevel(n, what) { return this.s.level >= n ? null : `🔒 ${what} נפתח ברמה ${n} (${LEVELS[n - 1].name})`; }

  // ------------------------------------------------------------------ career
  jobMult(id) { return 1 + Math.min(0.75, Math.floor((this.s.jobTasks[id] || 0) / 4) * 0.15); }
  jobLevel(id) { return 1 + Math.min(5, Math.floor((this.s.jobTasks[id] || 0) / 4)); }
  onJobTask(id, pay) {
    const before = this.jobLevel(id);
    this.s.jobTasks[id] = (this.s.jobTasks[id] || 0) + 1; this.s.earnedJobs += pay;
    if (this.jobLevel(id) > before) this.g.toast(`📈 קיבלת העלאה! דרגה ${this.jobLevel(id)} — שכר +${Math.round((this.jobMult(id) - 1) * 100)}%`, 3.5);
    if (this.totalTasks() === 6 && !this.hasHome()) setTimeout(() => this.g.toast('📄 יש לך תלושי שכר — עכשיו בעל הבית מוכן להשכיר לך את דירת החדר (💼 ← נדל״ן)', 5), 3500);
  }

  // ------------------------------------------------------------------ homes
  buyHome(id, mortgage) {
    const H = this.home(id); if (!H || this.owns(id)) return 'כבר שלך';
    const lock = this.needLevel(H.lvl, H.name); if (lock) return lock;
    if (mortgage) {
      const lk = this.needLevel(3, 'משכנתא'); if (lk) return lk;
      const down = Math.round(H.price * MORTGAGE_DOWN), loan = H.price - down;
      if (Object.keys(this.s.mortgages).length) return 'אפשר רק משכנתא אחת בכל פעם';
      if (this.dailyIncome() < loan * MORTGAGE_RATE / MORTGAGE_DAYS * 0.5) return `הבנק דורש הכנסה יומית פסיבית של ${fmt(loan * MORTGAGE_RATE / MORTGAGE_DAYS * 0.5)} לפחות`;
      if (!this.payBig(down, `מקדמה: ${H.name}`)) return `חסר כסף למקדמה (${fmt(down)})`;
      this.s.mortgages[id] = { left: Math.round(loan * MORTGAGE_RATE), daily: Math.round(loan * MORTGAGE_RATE / MORTGAGE_DAYS) };
      this.s.owned[id] = 'mortgage';
    } else {
      if (!this.payBig(H.price, `קניית ${H.name}`)) return `חסר ${fmt(H.price - this.cashAndBank())}`;
      this.s.owned[id] = 'own';
    }
    if (!this.hasHome() || H.tier > (this.home()?.tier ?? -1)) this.s.home = id;
    if (this.s.owned.studio === 'rent') delete this.s.owned.studio;
    this._after();
    return `🔑 ${H.name} — שלך! ${this.s.home === id ? 'זה הבית החדש שלך: כאן ישנים, כאן הארון, ולכאן מגיעים הרכבים.' : ''}`;
  }
  sellHome(id) {
    const H = this.home(id); if (!this.owns(id)) return null;
    const m = this.s.mortgages[id], get = Math.round(H.price * 0.85) - (m?.left || 0);
    delete this.s.owned[id]; delete this.s.mortgages[id];
    this.g.econ.earn(Math.max(0, get), `מכירת ${H.name}`); this._led(get, `מכירת ${H.name}`);
    if (this.s.home === id) this.s.home = this.homes.filter((h) => this.s.owned[h.id]).sort((a, b) => b.tier - a.tier)[0]?.id || null;
    this._after();
    return `נמכר ב־${fmt(get)}${m ? ' (אחרי סגירת המשכנתא)' : ''}${this.hasHome() ? '' : ' — אין לך עכשיו בית'}`;
  }
  // the landlord wants pay slips and a deposit of 5 days' rent
  rentStudio() {
    if (this.s.owned.studio) return null;
    const fav = this.g.story?.has('landlord');   // Miriam's son: no pay slips, a small deposit
    if (!fav && this.totalTasks() < 6) return `בעל הבית: "תביא תלושי שכר — קודם תעבוד קצת" (${this.totalTasks()}/6 משימות בעבודה)`;
    const dep = HOMES[0].rent * (fav ? 1 : 5);
    if (!this.payBig(dep, 'פיקדון ושכירות ראשונה')) return `צריך ${fmt(dep)} לפיקדון`;
    this.s.owned.studio = 'rent'; if (!this.hasHome()) this.s.home = 'studio';
    this._after();
    return '🔑 שכרת את דירת החדר! יש לך מיטה, מקלחת וארון — ישנים פה עכשיו';
  }
  setHome(id) { if (!this.s.owned[id]) return null; this.s.home = id; this._after(); return `${this.home(id).name} — הבית הראשי שלך`; }

  // ------------------------------------------------------------------ businesses and employees
  // the story changes some prices: the café deal you negotiated, Victor's grip on it, the logistics company he sold off
  bizPrice(B) {
    const S = this.g.story;
    if (B.id === 'cafe' && S?.has('cafeDeal')) return 9000;
    if (B.id === 'cafe' && S?.has('cafeExpensive')) return 30000;
    return B.price;
  }
  buyBiz(id) {
    const B = this.biz.find((b) => b.id === id); if (!B || this.s.biz[id]) return null;
    const lock = this.needLevel(3, 'קניית עסקים'); if (lock) return lock;
    if (id === 'cafe' && this.g.story?.has('victorCafe') && !this.g.story.s.done.fall) return 'ויקטור מרקוביץ קנה את קפה גלים — הוא לא מוכר (עדיין)';
    const price = this.bizPrice(B);
    if (!this.payBig(price, `קניית ${B.name}`)) return `חסר ${fmt(price - this.cashAndBank())}`;
    this.s.biz[id] = { lvl: 1, since: this.s.day, earned: 0, staff: 0 };
    this._after();
    return `💼 ${B.name} — שלך! הרווח (${fmt(B.income)} ליום) נכנס לחשבון כל בוקר. אפשר להעסיק עובדים.`;
  }
  upgradeBiz(id) {
    const B = this.biz.find((b) => b.id === id), o = this.s.biz[id]; if (!o || o.lvl >= UPGRADE.length) return null;
    const cost = Math.round(B.price * 0.5 * o.lvl);
    if (!this.payBig(cost, `שדרוג ${B.name}`)) return `השדרוג עולה ${fmt(cost)}`;
    o.lvl++; this._after();
    return `${B.name} שודרג לרמה ${o.lvl} — רווח יומי ${fmt(this.bizIncome(id))}`;
  }
  hire(id, d) {
    const o = this.s.biz[id]; if (!o) return null;
    o.staff = Math.max(0, Math.min(STAFF_MAX, (o.staff || 0) + d)); this._after();
    return d > 0 ? `👤 גייסת עובד/ת (${o.staff} עובדים, משכורת ${fmt(this.staffCost(id))} ליום כל אחד)` : `פיטרת עובד (${o.staff} נשארו)`;
  }
  sellBiz(id) {
    const B = this.biz.find((b) => b.id === id), o = this.s.biz[id]; if (!o) return null;
    const get = Math.round(B.price * (1 + (o.lvl - 1) * 0.5) * 0.8);
    delete this.s.biz[id]; this.g.econ.earn(get, `מכירת ${B.name}`); this._led(get, `מכירת ${B.name}`); this._after();
    return `נמכר ב־${fmt(get)}`;
  }
  foundCompany(id) {
    const C = COMPANIES.find((c) => c.id === id); if (this.s.comp[id]) return null;
    const lock = this.needLevel(C.lvl || 4, C.name); if (lock) return lock;
    if (Object.keys(this.s.biz).length < C.needBiz) return `צריך ${C.needBiz} עסקים לפחות`;
    const cp = id === 'logistics' && this.g.story?.has('buyLogistics') ? C.price / 2 : C.price;   // Victor's fire sale
    if (!this.payBig(cp, `הקמת ${C.name}`)) return `חסר ${fmt(cp - this.cashAndBank())}`;
    this.s.comp[id] = { since: this.s.day, lvl: 1 }; this._after();
    return `🏢 הקמת ${C.name}! רווח ${fmt(C.income)} ליום`;
  }
  expandCompany(id) {
    const C = COMPANIES.find((c) => c.id === id), o = this.s.comp[id]; if (!o || o.lvl >= COMP_MAX) return null;
    const cost = this.compValue(id);
    if (!this.payBig(cost, `הרחבת ${C.name}`)) return `ההרחבה עולה ${fmt(cost)}`;
    o.lvl++; this._after();
    return `🚀 ${C.name} גדלה לשלב ${o.lvl}: רווח ${fmt(this.compIncome(id))} ליום, שווי ${fmt(this.compValue(id))}`;
  }

  // ------------------------------------------------------------------ real estate investments
  buyFlat(id) {
    const R = this.rentals.find((r) => r.id === id), k = this.s.rent[id] || 0; if (!R || k >= R.units) return null;
    const lock = this.needLevel(R.lvl || 3, 'דירות להשקעה'); if (lock) return lock;
    if (!this.payBig(R.unit, `דירה להשקעה: ${R.name}`)) return `דירה עולה ${fmt(R.unit)}`;
    this.s.rent[id] = k + 1; this._after();
    return `🏢 קנית דירה ב${R.name} (${k + 1}/${R.units}) — שוכרים נכנסים, ${fmt(R.unit * RENT_YIELD)} ליום${k + 1 === R.units ? ' · כל הבניין שלך! +15% שכירות' : ''}`;
  }
  buyBuilding(id) {
    const R = this.rentals.find((r) => r.id === id), k = this.s.rent[id] || 0; if (!R || k >= R.units) return null;
    const lock = this.needLevel(4, 'קניית בניין שלם'); if (lock) return lock;
    const cost = (R.units - k) * R.unit;
    if (!this.payBig(cost, `קניית ${R.name}`)) return `כל הדירות שנשארו עולות ${fmt(cost)}`;
    this.s.rent[id] = R.units; this._after();
    return `🏙️ ${R.name} כולו שלך — ${R.units} דירות מושכרות`;
  }
  sellFlat(id) {
    const R = this.rentals.find((r) => r.id === id), k = this.s.rent[id] || 0; if (!k) return null;
    this.s.rent[id] = k - 1; const get = Math.round(R.unit * 0.92); this.g.econ.earn(get, `מכירת דירה: ${R.name}`); this._led(get, `מכירת דירה: ${R.name}`); this._after();
    return `מכרת דירה ב־${fmt(get)}`;
  }
  buyOffice(id) {
    const O = this.offices.find((o) => o.id === id), k = this.s.offices[id] || 0; if (!O || k >= O.floors) return null;
    const lock = this.needLevel(4, 'משרדים להשכרה'); if (lock) return lock;
    if (!this.payBig(O.floor, `קומת משרדים: ${O.name}`)) return `קומה עולה ${fmt(O.floor)}`;
    this.s.offices[id] = k + 1; this._after();
    return `🏢 קומה ${k + 1}/${O.floors} שלך — חברה שוכרת אותה ב־${fmt(O.rent)} ליום`;
  }
  buildHotel(id) {
    const H = this.hotels.find((h) => h.id === id); if (!H || this.s.hotels[id]) return null;
    const lock = this.needLevel(H.lvl || 4, 'מלונות'); if (lock) return lock;
    if (!this.payBig(H.price, `מלון: ${H.name}`)) return `חסר ${fmt(H.price - this.cashAndBank())}`;
    this.s.hotels[id] = { open: false, left: H.days, since: this.s.day }; this._after();
    return `🏗️ קנית את המגדל — השיפוץ ל${H.name} לוקח ${H.days} ימים, אחר כך הוא נפתח עם ${H.staff} עובדים`;
  }

  // ------------------------------------------------------------------ people who work for you
  setStaff(k, on) {
    const S = this.s.staff, need = { assistant: ASSISTANT.lvl, guards: GUARDS.lvl, driver: DRIVER.lvl }[k];
    if (on) { const lock = this.needLevel(need, { assistant: 'עוזרת אישית', guards: 'שומרי ראש', driver: 'נהג אישי' }[k]); if (lock) return lock; }
    S[k] = !!on; this._syncEntourage(); this.g.save();
    return on ? { assistant: '👩‍💼 נועה, העוזרת האישית שלך, בדרך אליך', guards: '🕴️ צוות של 4 שומרי ראש מצטרף אליך', driver: '🚘 יש לך נהג אישי — "קרא לנהג" והלימוזינה מגיעה' }[k] : 'סיימת את ההעסקה';
  }
  callDriver() {
    if (!this.s.staff.driver) return 'אין לך נהג אישי';
    if (this.g.player.state !== 'foot') return 'צריך לצאת מהרכב קודם';
    const r = this.g.services.call('limo'); return typeof r === 'string' ? r : '🚘 הנהג בדרך עם הלימוזינה';
  }
  orderFood() {
    if (!this.s.staff.assistant) return null;
    if (!this.g.econ.pay(140, 'משלוח אוכל')) return 'אין מספיק מזומן (₪140)';
    setTimeout(() => { this.g.econ.addFood('meal'); this.g.econ.addFood('coffee'); this.g.toast('🛵 נועה: "המשלוח הגיע — ארוחה וקפה בציוד שלך"', 3); this.g.save(); }, 15000);
    return 'נועה: "הזמנתי לך ארוחה וקפה, יגיע בעוד רבע שעה"';
  }
  // the assistant (and the bodyguards) walk with you: real people with the business / security clothes
  _syncEntourage() {
    const g = this.g, P = g.peds; if (!P) return;
    const want = [];
    if (this.s.staff.assistant) want.push('assistant');
    if (this.s.staff.guards) for (let i = 0; i < GUARDS.n; i++) want.push('guard' + i);
    this.entourage = this.entourage.filter((q) => { const keep = want.includes(q.role) && P.peds.includes(q) && q.state !== 'dead'; if (!keep && P.peds.includes(q) && !want.includes(q.role)) P.peds.splice(P.peds.indexOf(q), 1); return keep; });
    const pos = g.playerPos();
    for (const role of want) {
      if (this.entourage.some((q) => q.role === role)) continue;
      const q = P._add?.({ x: pos.x - 2 - Math.random() * 2, z: pos.z - 2 - Math.random() * 2, state: 'follow', yaw: 0, keep: true, phone: false, suitcase: false });
      if (!q) continue;
      q.role = role; q.keep = true; q.walkOnly = false; q.entourage = true; q.temper = 'call';
      if (role === 'assistant') { q.app.long = true; q.rpAvatar = 'Business_Female_01'; q.app.shirt = 0x1d2b3a; q.app.pants = 0x1d2b3a; }
      else { q.rpAvatar = 'Security_Male_01'; q.app.shirt = 0x111111; q.app.pants = 0x111111; q.hp = q.maxHp = 40; }
      this.entourage.push(q);
    }
    P._colors?.();
  }
  _entourageTick(dt) {
    const g = this.g, pos = g.playerPos(), p = g.player, facing = pos.facing ?? 0;
    if (this.entourage.length !== (this.s.staff.assistant ? 1 : 0) + (this.s.staff.guards ? GUARDS.n : 0)) this._syncEntourage();
    const bx = -Math.sin(facing), bz = -Math.cos(facing), rx = Math.cos(facing), rz = -Math.sin(facing);
    const inCar = p.state !== 'foot' && p.state !== 'sitting';
    this.entourage.forEach((q) => {
      if (q.state === 'dead' || q.state === 'knocked') return;
      // spots around you: the assistant at your side, the guards at the four corners
      const k = q.role === 'assistant' ? [0.2, 1.3] : [[-2.2, 1.6], [-2.2, -1.6], [1.4, 2.0], [1.4, -2.0]][+q.role.slice(5)];
      const tx = pos.x + bx * -k[0] + rx * k[1], tz = pos.z + bz * -k[0] + rz * k[1];
      q.state = 'follow'; q.followTo = { x: tx, z: tz, yaw: facing };
      q.run = Math.hypot(q.x - tx, q.z - tz) > 6;
      // they come with you: when you drive off they catch up at the next stop
      if (Math.hypot(q.x - pos.x, q.z - pos.z) > (inCar ? 25 : 60)) { q.x = tx; q.z = tz; q.y = pos.y; q.hidden = inCar; }
      q.hidden = inCar && Math.hypot(q.x - pos.x, q.z - pos.z) < 30;
    });
    // the assistant speaks up when you need something
    this._asT = (this._asT || 30) - dt;
    const A = this.entourage.find((q) => q.role === 'assistant');
    if (A && this._asT <= 0 && !inCar) {
      this._asT = 45 + Math.random() * 30;
      const S = this.s, line = S.hunger < 30 ? 'אתה רעב — להזמין לך אוכל? (💼 ← אני)' : S.energy < 25 ? 'כדאי לישון קצת, מחר יום עמוס' : `היום העסקים יכניסו בערך ${fmt(this.dailyIncome())}`;
      g.peds.say?.(A, line, 3);
    }
  }

  // ------------------------------------------------------------------ the day
  settle() {
    const E = this.g.econ, S = this.s;
    S.day++;
    let inc = 0, cost = 0;
    for (const id in S.biz) { const B = BIZ.find((b) => b.id === id); const n = Math.round(this.bizIncome(id) * (0.85 + Math.random() * 0.3)); S.biz[id].earned = (S.biz[id].earned || 0) + n; inc += n; this._led(n, B.name); const st = this.staffCost(id) * (S.biz[id].staff || 0); if (st) { cost += st; this._led(-st, `משכורות: ${B.name}`); } }
    for (const id in S.comp) { const C = COMPANIES.find((c) => c.id === id); const n = Math.round(this.compIncome(id) * (0.8 + Math.random() * 0.4)); inc += n; this._led(n, C.name); }
    this._locate();
    for (const R of this.rentals) { const k = S.rent[R.id] || 0; if (k) { const n = Math.round(k * R.unit * RENT_YIELD * (k >= R.units ? 1.15 : 1)); inc += n; this._led(n, `שכירות: ${R.name}`); } }
    for (const O of this.offices) { const k = S.offices[O.id] || 0; if (k) { inc += k * O.rent; this._led(k * O.rent, `משרדים: ${O.name}`); } }
    for (const H of this.hotels) {
      const o = S.hotels[H.id]; if (!o) continue;
      if (!o.open) { o.left--; if (o.left <= 0) { o.open = true; this.g.toast(`🏨 ${H.name} נפתח! ${H.staff} עובדים, אורחים ראשונים נכנסים`, 5); } }
      else { const n = Math.round(H.income * (0.85 + Math.random() * 0.3)); inc += n; this._led(n, H.name); }
    }
    const interest = Math.round(S.bank * BANK_RATE); if (interest) { S.bank += interest; this._led(interest, 'ריבית בבנק'); }
    for (const H of HOMES) {
      const st = S.owned[H.id];
      if (st === 'rent') { cost += H.rent; this._led(-H.rent, `שכירות: ${H.name}`); }
      if (st === 'own' || st === 'mortgage') { const t = Math.round(H.price * TAX_RATE); if (t) { cost += t; this._led(-t, `ארנונה ואחזקה: ${H.name}`); } }
      const m = S.mortgages[H.id];
      if (m) { const p = Math.min(m.daily, m.left); m.left -= p; cost += p; this._led(-p, `משכנתא: ${H.name}`); if (m.left <= 0) { delete S.mortgages[H.id]; S.owned[H.id] = 'own'; this.g.toast(`🎉 סיימת לשלם את המשכנתא על ${H.name}!`, 4); } }
    }
    for (const [k, C, nm] of [['assistant', ASSISTANT, 'עוזרת אישית'], ['guards', GUARDS, 'שומרי ראש'], ['driver', DRIVER, 'נהג אישי']]) if (S.staff[k]) { cost += C.cost; this._led(-C.cost, nm); }
    E.money += inc;
    let due = cost + S.debt; S.debt = 0;
    const c1 = Math.min(E.money, due); E.money -= c1; due -= c1;
    const c2 = Math.min(S.bank, due); S.bank -= c2; due -= c2;
    S.debt = due;
    if (S.debt > 0 && S.owned.studio === 'rent' && S.debt > HOMES[0].rent * 4) { delete S.owned.studio; if (S.home === 'studio') S.home = this.homes.find((h) => this.owns(h.id))?.id || null; this.g.toast('📄 פונית מדירת החדר — לא שילמת שכירות. חזרת לרחוב.', 5); this.g.landmarksDirty?.(); }
    // the assistant puts spare cash in the bank (cash on you can be stolen)
    if (S.staff.assistant && E.money > 20000) { const n = E.money - 20000; E.money -= n; S.bank += n; this._led(0, `העוזרת הפקידה ${fmt(n)} בבנק`); }
    this.lastDay = { day: S.day, inc, cost, debt: S.debt };
    this._checkLevel();
    return this.lastDay;
  }
  // sleep: your own bed (until 7:00, full energy) or a park bench (rough: less rest, and someone may steal your cash)
  sleep(kind = 'bed') {
    const g = this.g, env = g.env, h = env.hour, rough = kind === 'bench';
    const night = h >= 19 || h < 7;
    const hours = night ? ((7 - h + 24) % 24 || 8) : 3;
    const fade = document.getElementById('fade');
    fade?.classList.add('on');
    g.player.sleepBusy = true;
    setTimeout(() => {
      const crosses = h + hours >= 24;
      env.hour = (h + hours) % 24; this.s.lastHour = env.hour;
      this.s.energy = rough ? Math.min(100, Math.max(this.s.energy, 0) + (night ? 55 : 20)) : night ? 100 : Math.min(100, this.s.energy + 35);
      this.s.hunger = Math.max(5, this.s.hunger - hours * 2.2);
      g.econ.heal(rough ? 10 : night ? 60 : 20);
      let stolen = 0;
      if (rough && night && g.econ.money > 50 && Math.random() < 0.3) { stolen = Math.round(g.econ.money * 0.4); g.econ.money -= stolen; this._led(-stolen, 'נגנב בזמן שינה ברחוב'); }
      const d = crosses ? this.settle() : null;
      g.save();
      fade?.classList.remove('on');
      g.player.sleepBusy = false;
      const day = d ? ` · יום ${this.s.day} · הכנסות ${fmt(d.inc)} · הוצאות ${fmt(d.cost)}${d.debt ? ` · חוב ${fmt(d.debt)}` : ''}` : '';
      if (rough) g.toast(`${night ? '🥶 לילה קר על הספסל — ישנת חלקית' : '😪 נמנמת על הספסל'}${stolen ? ` · מישהו גנב לך ${fmt(stolen)} מהכיס! (כסף בבנק לא נגנב)` : ''}${day}`, 6);
      else g.toast(night ? `☀️ בוקר טוב!${day}` : '😌 מנוחת צהריים — יותר אנרגיה', 5);
    }, 1100);
  }

  goals() {
    const E = this.g.econ, S = this.s;
    return [
      { text: 'למצוא עבודה ולעבוד משמרת (טלפון ← עבודות)', done: S.earnedJobs > 0 },
      { text: 'לשכור דירת חדר — לא לישון יותר ברחוב', done: this.hasHome() || this.s.level >= 2 },
      { text: 'לקנות רכב ראשון (סוכנות הרכב)', done: E.ownedCars.length > 0 },
      { text: 'לקנות דירה משלך', done: HOMES.some((H) => H.tier >= 1 && this.owns(H.id)) },
      { text: 'לפתוח עסק ראשון', done: Object.keys(S.biz).length > 0 },
      { text: 'דירה להשקעה שמכניסה שכירות', done: Object.values(S.rent).some((k) => k > 0) },
      { text: 'מיליון ראשון', done: this.s.level >= 4 },
      { text: 'להקים חברה', done: Object.keys(S.comp).length > 0 },
      { text: 'לגור בווילת החוף', done: this.ownsVilla() },
      { text: 'לפתוח מלון', done: Object.values(S.hotels).some((o) => o.open) },
      { text: 'מיליארד — מהאנשים העשירים בעיר', done: this.s.level >= 5 },
    ];
  }
  _after() { this._checkLevel(); this.g.landmarksDirty?.(); this.g.save(); }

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
    const warn = (k, on, msg) => { if (on && !this['_w' + k]) { this['_w' + k] = true; g.toast(msg, 3.5); } if (!on) this['_w' + k] = false; };
    warn('h', S.hunger < 20, '🍔 אתה רעב — תאכל משהו (פלאפל, פיצה, מכולת — ואז "ציוד")');
    warn('e', S.energy < 15, this.hasHome() ? '😴 אתה עייף — לך לישון במיטה בבית' : '😴 אתה עייף — אין לך בית: אפשר לישון על ספסל בפארק (עלול להיגנב לך כסף)');
    // sleep offers: your own bed, or a bench while you have no home
    const seat = p.state === 'sitting' ? p.seq?.seat : null;
    p.sleepOffer = seat ? (seat.kind === 'sleep' && this.myHomeHere(p) ? 'bed' : seat.label === 'ספסל' && !this.hasHome() ? 'bench' : null) : null;
    if (this.entourage.length || S.staff.assistant || S.staff.guards) this._entourageTick(dt);
    this._t = (this._t || 0) - dt;
    if (this._t <= 0) { this._t = 1; this._checkLevel(); this.hud(); }
  }
  settleAndTell() { const d = this.settle(); this.g.toast(`📅 יום ${this.s.day} · הכנסות ${fmt(d.inc)} · הוצאות ${fmt(d.cost)}${d.debt ? ` · חוב ${fmt(d.debt)}` : ''}`, 4.5); this.g.save(); }
  onEat(id, F) {
    this.s.hunger = Math.min(100, this.s.hunger + (id === 'drink' ? 4 : F.heal * 1.4 + 6));
    if (id === 'coffee' || id === 'shake' || id === 'drink') this.s.energy = Math.min(100, this.s.energy + (id === 'coffee' ? 18 : 6));
  }

  nearDoor(p) { if (p.state !== 'foot') return false; this._locate(); return this._doors().some((D) => Math.hypot(p.x - D.door.x, p.z - D.door.z) < 2.6); }
  _doors() { return [...this.homes, ...this.biz, ...this.rentals, ...this.offices, ...this.hotels]; }
  promptFor(p) {
    if (p.state !== 'foot' || p.y > 2) return null;
    this._locate();
    const near = (D) => Math.hypot(p.x - D.door.x, p.z - D.door.z) < 2.6;
    for (const H of this.homes) if (near(H)) {
      const st = this.s.owned[H.id];
      if (st) return { text: `${H.icon} ${H.name} — ${st === 'rent' ? 'שכור' : 'שלך'}`, action: () => this.open('homes', H.id) };
      return { text: H.id === 'studio' ? `🏷️ להשכרה: ${H.name} · ${fmt(H.rent)} ליום` : `🏷️ למכירה: ${H.name} · ${fmt(H.price)}`, action: () => this.open('homes', H.id) };
    }
    for (const B of this.biz) if (near(B)) { const o = this.s.biz[B.id]; return { text: o ? `💼 ${B.name} — העסק שלך (רמה ${o.lvl}, ${o.staff || 0} עובדים)` : `💼 עסק למכירה: ${B.name} · ${fmt(this.bizPrice(B))}`, action: () => this.open('biz', B.id) }; }
    for (const R of [...this.rentals, ...this.offices]) if (near(R)) return { text: `🏢 ${R.name} — השקעה (${this.s.rent[R.id] || this.s.offices[R.id] || 0} שלך)`, action: () => this.open('invest', R.id) };
    for (const H of this.hotels) if (near(H)) { const o = this.s.hotels[H.id]; return { text: o ? `🏨 ${H.name} — ${o.open ? 'המלון שלך' : `בשיפוץ, עוד ${o.left} ימים`}` : `🏨 מגדל להפוך למלון: ${H.name} · ${fmt(H.price)}`, action: () => this.open('invest', H.id) }; }
    return null;
  }

  landmarks() {
    this._locate();
    const L = [];
    for (const H of this.homes) {
      const st = this.s.owned[H.id], mine = H.id === this.s.home && st;
      L.push({ short: mine ? 'הבית שלי' : st ? H.name.split(' —')[0] : H.id === 'studio' ? 'דירה להשכרה' : `למכירה ${short(H.price)}`, name: `${H.name}${st ? (st === 'rent' ? ' (שכור)' : ' (שלך)') : H.id === 'studio' ? ` — להשכרה ${fmt(H.rent)} ליום` : ` — למכירה ${fmt(H.price)}`}`, icon: mine ? '🏠' : st ? '🔑' : '🏷', color: mine ? '#e0533b' : st ? '#b5651d' : '#5c6b73', x: H.door.x, z: H.door.z, minor: !st && H.tier > 1 });
    }
    for (const B of this.biz) { const o = this.s.biz[B.id]; L.push({ short: o ? `${B.name.split(' ')[0]} (שלך)` : `עסק ${short(B.price)}`, name: `${B.name}${o ? ' — העסק שלך' : ` — עסק למכירה ${fmt(B.price)}`}`, icon: o ? '💼' : '🏪', color: o ? '#1e8449' : '#566573', x: B.door.x, z: B.door.z, minor: !o }); }
    for (const H of this.hotels) { const o = this.s.hotels[H.id]; if (o) L.push({ short: H.name.split(' ').slice(0, 2).join(' '), name: `${H.name}${o.open ? ' — המלון שלך' : ' — בשיפוץ'}`, icon: '🏨', color: '#7d3c98', x: H.door.x, z: H.door.z }); }
    for (const R of this.rentals) if (this.s.rent[R.id]) L.push({ short: R.name.replace('בניין ', ''), name: `${R.name} — ${this.s.rent[R.id]} דירות שלך`, icon: '🏢', color: '#1f618d', x: R.door.x, z: R.door.z, minor: true });
    return L;
  }

  // ------------------------------------------------------------------ HUD
  hud() {
    let el = document.getElementById('needs');
    if (!el) {
      el = document.createElement('div'); el.id = 'needs';
      el.innerHTML = '<div class="need" title="רעב"><span>🍔</span><b><i id="needH"></i></b></div><div class="need" title="אנרגיה"><span>⚡</span><b><i id="needE"></i></b></div><div id="lvlChip"><em></em><b><i></i></b></div><div id="netw"></div>';
      document.getElementById('stats')?.appendChild(el);
    }
    const H = document.getElementById('needH'), E = document.getElementById('needE');
    H.style.width = this.s.hunger + '%'; E.style.width = this.s.energy + '%';
    H.classList.toggle('low', this.s.hunger < 20); E.classList.toggle('low', this.s.energy < 15);
    const L = this.levelInfo(), pr = this.levelProgress(), chip = document.getElementById('lvlChip');
    const t = `${L.icon} רמה ${L.n} · ${L.name}`; if (chip.firstChild.textContent !== t) chip.firstChild.textContent = t;
    chip.querySelector('i').style.width = Math.round((pr ? pr.k : 1) * 100) + '%';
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
      <div class="ltabs">${[['story', '📖 סיפור'], ['me', '📊 אני'], ['homes', '🏠 בתים'], ['biz', '💼 עסקים'], ['invest', '🏙️ השקעות'], ['people', '🕴️ צוות'], ['bank', '🏦 בנק'], ['cars', '🚗 רכבים']].map(([k, t]) => `<button type="button" data-tab="${k}">${t}</button>`).join('')}</div>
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
    const g = this.g, E = g.econ, S = this.s, list = this.el.querySelector('.items'), lv = S.level;
    this.el.querySelectorAll('[data-tab]').forEach((b) => b.classList.toggle('on', b.dataset.tab === this.tab));
    list.innerHTML = '';
    const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
    const sec = (t) => { const d = document.createElement('div'); d.className = 'lsec'; d.textContent = t; list.appendChild(d); };
    const row = (name, desc, label, fn, disabled, hl) => {
      const r = document.createElement('div'); r.className = 'srow' + (hl ? ' lhl' : '');
      r.innerHTML = `<div class="sname"><b>${esc(name)}</b>${desc ? `<small>${esc(desc)}</small>` : ''}</div>`;
      if (label) for (const [lab, f, dis] of Array.isArray(label) ? label : [[label, fn, disabled]]) {
        const b = document.createElement('button'); b.className = 'sbuy'; b.type = 'button'; b.textContent = lab; b.disabled = !!dis;
        b.onclick = () => { const m = f(); if (m) this.msg(m); if (this.el.classList.contains('show')) this.render(); };
        r.appendChild(b);
      }
      list.appendChild(r); if (hl) setTimeout(() => r.scrollIntoView({ block: 'center' }), 0);
    };
    const nav = (pt, name) => () => { g.gps.set({ x: pt.x, z: pt.z, name, radius: 4 }, g.playerPos()); this.close(); g.toast(`📍 ${name} — מסומן במפה`, 2.5); return null; };
    const near = (pt) => { const P = g.playerPos(); return Math.hypot(P.x - pt.x, P.z - pt.z) < 6 && g.player.state === 'foot'; };
    const lock = (n) => (lv >= n ? '' : `🔒 רמה ${n} · `);
    if (this.tab === 'story') g.story.journal(sec, row, nav);
    else if (this.tab === 'me') {
      const L = this.levelInfo(), pr = this.levelProgress();
      sec(`${L.icon} רמה ${L.n} — ${L.name}`);
      if (pr) row(`הבא: רמה ${pr.n} — ${LEVELS[pr.n - 1].name} (${Math.round(pr.k * 100)}%)`, `${LEVELS[pr.n - 1].need} · ${pr.parts.map((x) => x[1]).join(' · ')} · נפתח: ${(UNLOCKS[pr.n] || []).join(', ')}`);
      else row('הגעת לפסגה 👑', 'מהאנשים העשירים בלוס אנטוס');
      row(`💰 מזומן ${fmt(E.money)} · 🏦 בנק ${fmt(S.bank)}${S.debt ? ` · חוב ${fmt(S.debt)}` : ''}`, `שווי נקי ${fmt(this.netWorth())} · ${this.status()}`);
      row(`📅 יום ${S.day} · ${g.env.clockText}`, `הכנסה פסיבית ${fmt(this.dailyIncome())} ליום · הוצאות קבועות ${fmt(this.dailyCosts())} ליום`);
      row(`🍔 רעב ${Math.round(S.hunger)}% · ⚡ אנרגיה ${Math.round(S.energy)}% · ❤ ${Math.round(E.health)}%`, this.hasHome() ? 'ישנים במיטה בבית: נשכבים עליה ← "לישון עד הבוקר"' : 'אין לך בית: יושבים על ספסל בפארק ← "לישון על הספסל" (שינה חלקית, ויכולים לגנוב לך כסף מהכיס)');
      const H = this.hasHome() && this.home();
      row(H ? `${H.icon} הבית: ${H.name}` : '🥾 אין לך בית', H ? 'לחץ כדי לסמן את הדרך הביתה' : 'אחרי 6 משימות בעבודה אפשר לשכור דירת חדר (לשונית בתים)', H ? 'נווט' : null, H ? nav(H.door, H.name) : null);
      if (this.myHomeHere()) row('👕 ארון בגדים', 'אתה בבית — אפשר להחליף לכל בגד שקנית', 'לפתוח', () => { this.close(); g.openShop('wardrobe', 'הבית שלי'); return null; });
      if (S.staff.assistant) row('👩‍💼 נועה — הזמנת אוכל', 'ארוחה וקפה במשלוח עד אליך (₪140)', 'להזמין', () => this.orderFood());
      if (S.staff.driver) row('🚘 קרא לנהג', 'הלימוזינה מגיעה אליך, נכנסים, ומסמנים יעד במפה', 'לקרוא', () => { const m = this.callDriver(); this.close(); g.toast(m, 3); return null; });
      sec('הקריירה שלי');
      const jobsDone = Object.entries(S.jobTasks);
      if (!jobsDone.length) row('עוד לא עבדת', 'פותחים את הטלפון ← "עבודות" ובוחרים משמרת. כל 4 משימות באותה עבודה = העלאה של 15%');
      for (const [id, n] of jobsDone) { const J = JOBS.find((j) => j.id === id); row(`${J?.icon || '💼'} ${J?.name || id} — דרגה ${this.jobLevel(id)}`, `${n} משימות · שכר +${Math.round((this.jobMult(id) - 1) * 100)}%`); }
      row('סך הכול הרווחת מעבודה', fmt(S.earnedJobs));
      sec('הדרך מהרחוב למיליארד');
      for (const G of this.goals()) row(`${G.done ? '✅' : '⬜'} ${G.text}`, '');
      sec('תנועות אחרונות');
      if (!S.ledger.length) row('אין עדיין', '');
      for (const L2 of S.ledger.slice(0, 12)) row(`${L2.amount >= 0 ? '+' : '−'}${fmt(Math.abs(L2.amount))}`, `יום ${L2.d} · ${L2.what}`);
    } else if (this.tab === 'homes') {
      sec(`בתים · יש לך ${fmt(this.cashAndBank())} (מזומן + בנק)`);
      for (const H of this.homes) {
        const st = S.owned[H.id], m = S.mortgages[H.id], here = near(H.door), isHome = S.home === H.id && st;
        let desc = lock(H.lvl) + H.desc + (H.price ? ` · מחיר ${fmt(H.price)} · אחזקה ${fmt(Math.round(H.price * TAX_RATE))}/יום` : ` · שכירות ${fmt(H.rent)}/יום + פיקדון ${fmt(H.rent * 5)} · דורש 6 משימות בעבודה`);
        if (m) desc += ` · משכנתא: נשאר ${fmt(m.left)} (${fmt(m.daily)}/יום)`;
        const acts = [['נווט', nav(H.door, H.name)]];
        if (H.id === 'studio') { if (!st) acts.push(['לשכור', () => this.rentStudio()]); else if (!isHome) acts.push(['לגור כאן', () => this.setHome(H.id)]); }
        else if (!st) {
          acts.push([here ? `לקנות ${short(H.price)}` : 'קונים בדלת', () => this.buyHome(H.id, false), !here || lv < H.lvl]);
          if (here && lv >= 3) acts.push([`משכנתא ${short(H.price * MORTGAGE_DOWN)}`, () => this.buyHome(H.id, true)]);
        } else {
          if (!isHome) acts.push(['לגור כאן', () => this.setHome(H.id)]);
          if (m) acts.push([`לסגור ${short(m.left)}`, () => this.payMortgage(H.id)]);
          acts.push([`למכור ${short(H.price * 0.85 - (m?.left || 0))}`, () => this.sellHome(H.id)]);
        }
        row(`${H.icon} ${H.name}${isHome ? ' · 🏠 הבית הראשי' : ''}`, (st ? (st === 'rent' ? '🔑 שכור · ' : '🔑 שלך · ') : here ? '📍 אתה בדלת · ' : '') + desc, acts, null, false, this.focus === H.id);
      }
      row('איך קונים?', 'מגיעים לדלת הבניין (נווט), לוחצים E / "פעולה". משכנתא (מרמה 3): 30% עכשיו והיתרה ב־100 ימים (+12%), רק עם הכנסה פסיבית.');
    } else if (this.tab === 'biz') {
      sec(`עסקים · ${lock(3)}רווח יומי ${fmt(Object.keys(S.biz).reduce((a, id) => a + this.bizIncome(id), 0))}`);
      for (const B of this.biz) {
        const o = S.biz[B.id], here = near(B.door);
        const acts = [['נווט', nav(B.door, B.name)]];
        if (!o) acts.push([here ? `לקנות ${short(this.bizPrice(B))}` : 'קונים בדלת', () => this.buyBiz(B.id), !here || lv < 3]);
        else {
          acts.push(['+ עובד', () => this.hire(B.id, 1), (o.staff || 0) >= STAFF_MAX], ['− עובד', () => this.hire(B.id, -1), !o.staff]);
          if (o.lvl < UPGRADE.length) acts.push([`שדרוג ${short(B.price * 0.5 * o.lvl)}`, () => this.upgradeBiz(B.id)]);
          acts.push(['למכור', () => this.sellBiz(B.id)]);
        }
        row(`${B.icon} ${B.name}${o ? ` · רמה ${o.lvl} · ${o.staff || 0} עובדים` : ''}`, o ? `רווח ${fmt(this.bizIncome(B.id))}/יום · משכורות ${fmt(this.staffCost(B.id) * (o.staff || 0))}/יום · הרווחת ממנו ${fmt(o.earned || 0)} · עובד נוסף: +22% רווח תמורת ${fmt(this.staffCost(B.id))}/יום` : `${lock(3)}מחיר ${fmt(B.price)} · רווח ~${fmt(B.income)} ליום · מחזיר את עצמו בכ־${Math.round(B.price / B.income)} ימים`, acts, null, false, this.focus === B.id);
      }
      sec(`חברות · ${lock(4)}כל הרחבה מכפילה רווח ושווי`);
      const nb = Object.keys(S.biz).length;
      for (const C of COMPANIES) {
        const o = S.comp[C.id];
        if (o) row(`${C.icon} ${C.name} · שלב ${o.lvl}/${COMP_MAX}`, `רווח ~${fmt(this.compIncome(C.id))}/יום · שווי ${fmt(this.compValue(C.id))} · ${Math.round(40 * 2 ** (o.lvl - 1) * C.price / 4e6)} עובדים`, o.lvl < COMP_MAX ? `להרחיב ${short(this.compValue(C.id))}` : null, () => this.expandCompany(C.id), this.cashAndBank() < this.compValue(C.id));
        else row(`${C.icon} ${C.name}`, `${lock(C.lvl || 4)}${C.desc} · ${fmt(C.price)} · ~${fmt(C.income)}/יום · דורש ${C.needBiz} עסקים (יש ${nb})`, `להקים ${short(C.price)}`, () => this.foundCompany(C.id), nb < C.needBiz || lv < (C.lvl || 4));
      }
    } else if (this.tab === 'invest') {
      sec(`נדל״ן מניב · ${lock(3)}שכירות ${fmt(this.rentIncome())} ליום`);
      for (const R of this.rentals) {
        const k = S.rent[R.id] || 0, hl = this.focus === R.id;
        row(`🏢 ${R.name} — ${k}/${R.units} דירות שלך`, `${lock(R.lvl || 3)}דירה ${fmt(R.unit)} · שכירות ${fmt(R.unit * RENT_YIELD)} ליום · כל הבניין: +15%`, [['נווט', nav(R.door, R.name)], [`דירה ${short(R.unit)}`, () => this.buyFlat(R.id), k >= R.units || lv < (R.lvl || 3)], [`כל הבניין ${short((R.units - k) * R.unit)}`, () => this.buyBuilding(R.id), k >= R.units || lv < 4], ['למכור דירה', () => this.sellFlat(R.id), !k]], null, false, hl);
      }
      sec(`משרדים להשכרה · ${lock(4)}`);
      for (const O of this.offices) { const k = S.offices[O.id] || 0; row(`🏙️ ${O.name} — ${k}/${O.floors} קומות`, `${lock(4)}קומה ${fmt(O.floor)} · שכירות ${fmt(O.rent)} ליום`, [['נווט', nav(O.door, O.name)], [`קומה ${short(O.floor)}`, () => this.buyOffice(O.id), k >= O.floors || lv < 4]], null, false, this.focus === O.id); }
      sec(`מלונות · ${lock(4)}קונים מגדל, משפצים, פותחים`);
      for (const H of this.hotels) {
        const o = S.hotels[H.id];
        row(`🏨 ${H.name}`, o ? (o.open ? `פתוח · ${H.staff} עובדים · ~${fmt(H.income)} ליום` : `בשיפוץ — נפתח בעוד ${o.left} ימים`) : `${lock(H.lvl || 4)}${fmt(H.price)} · שיפוץ ${H.days} ימים · ~${fmt(H.income)} ליום · ${H.staff} עובדים`, o ? [['נווט', nav(H.door, H.name)]] : [['נווט', nav(H.door, H.name)], [`לקנות ${short(H.price)}`, () => this.buildHotel(H.id), lv < (H.lvl || 4)]], null, false, this.focus === H.id);
      }
    } else if (this.tab === 'people') {
      sec('אנשים שעובדים בשבילך');
      const st = S.staff;
      row(`👩‍💼 עוזרת אישית — נועה${st.assistant ? ' · עובדת אצלך' : ''}`, `${lock(ASSISTANT.lvl)}הולכת לצידך, מזמינה אוכל, מזכירה לך לאכול ולישון, ומפקידה כל לילה מזומן מעל ₪20K בבנק · ${fmt(ASSISTANT.cost)} ליום`, st.assistant ? 'לסיים' : 'להעסיק', () => this.setStaff('assistant', !st.assistant), !st.assistant && lv < ASSISTANT.lvl);
      row(`🕴️ צוות שומרי ראש (4)${st.guards ? ' · איתך' : ''}`, `${lock(GUARDS.lvl)}ארבעה מאבטחים בחליפות שחורות שהולכים סביבך לכל מקום · ${fmt(GUARDS.cost)} ליום`, st.guards ? 'לסיים' : 'להעסיק', () => this.setStaff('guards', !st.guards), !st.guards && lv < GUARDS.lvl);
      row(`🚘 נהג אישי ולימוזינה${st.driver ? ' · זמין' : ''}`, `${lock(DRIVER.lvl)}לימוזינה שחורה מגיעה כשקוראים, ונוסעת לכל יעד שמסמנים במפה · ${fmt(DRIVER.cost)} ליום`, st.driver ? [['לקרוא', () => { const m = this.callDriver(); this.close(); g.toast(m, 3); return null; }], ['לסיים', () => this.setStaff('driver', false)]] : 'להעסיק', () => this.setStaff('driver', true), !st.driver && lv < DRIVER.lvl);
      sec('עובדים בעסקים שלך');
      const totalStaff = Object.values(S.biz).reduce((a, o) => a + (o.staff || 0), 0) + Object.keys(S.hotels).reduce((a, id) => a + (S.hotels[id].open ? HOTELS.find((h) => h.id === id).staff : 0), 0);
      row(`👥 ${totalStaff} עובדים`, 'מגייסים ומפטרים בלשונית עסקים; צוות המלונות מגיע עם הפתיחה');
    } else if (this.tab === 'bank') {
      sec(`🏦 הבנק · ריבית ${(BANK_RATE * 100).toFixed(1)}% ליום על החיסכון`);
      row(`בחשבון: ${fmt(S.bank)}`, `מזומן עליך: ${fmt(E.money)}${S.debt ? ` · חוב: ${fmt(S.debt)}` : ''}. כסף בבנק לא נגנב ולא הולך לאיבוד, ומשמש לקניות גדולות.`);
      const amt = [500, 10000, 1000000];
      row('להפקיד', '', [...amt.map((a) => [short(a), () => this.deposit(a), E.money < a]), ['הכול', () => this.deposit(E.money), E.money <= 0]]);
      row('למשוך', '', [...amt.map((a) => [short(a), () => this.withdraw(a), S.bank < a]), ['הכול', () => this.withdraw(S.bank), S.bank <= 0]]);
      for (const id in S.mortgages) { const m = S.mortgages[id], H = this.home(id); row(`משכנתא: ${H.name}`, `נשאר ${fmt(m.left)} · ${fmt(m.daily)} ליום`, `לסגור ${short(m.left)}`, () => this.payMortgage(id), this.cashAndBank() < m.left); }
    } else if (this.tab === 'cars') {
      sec(`הרכבים שלי (${E.ownedCars.length})`);
      if (!E.ownedCars.length) row('אין לך עדיין רכב', 'סוכנות הרכב: אופניים ₪600, אופנוע שטח ₪11,000, האצ׳בק ₪12,000 — ועד מכוניות על ולימוזינה', 'נווט לסוכנות', () => { const B = this.biz.find((b) => b.id === 'dealer'); return B ? nav(B.door, 'סוכנות רכב')() : null; });
      const kept = g.vehicles.kept || [];
      for (const c of E.ownedCars) {
        const v = kept.find((q) => q.ownedRef === c), T = g.vehicleTypes[c.type];
        row(`🚗 ${T?.name || c.type}`, v ? `${Math.round(Math.hypot(v.x - g.playerPos().x, v.z - g.playerPos().z))} מ׳ ממך · נזק ${Math.round(v.damage)}%` : 'מחכה ליד הבית', v ? [['נווט', nav(v, T.name)], ['גרר אליי ₪200', () => g.deliverVehicle(v), g.player.state !== 'foot']] : null);
      }
    }
  }
  deposit(n) { const E = this.g.econ; n = Math.min(n, E.money); if (n <= 0) return null; E.money -= n; this.s.bank += n; this.g.save(); return `הפקדת ${fmt(n)} — ריבית ${(BANK_RATE * 100).toFixed(1)}% ליום`; }
  withdraw(n) { n = Math.min(n, this.s.bank); if (n <= 0) return null; this.s.bank -= n; this.g.econ.money += n; this.g.save(); return `משכת ${fmt(n)}`; }
  payMortgage(id) {
    const m = this.s.mortgages[id]; if (!m) return null;
    if (!this.payBig(m.left, 'סגירת משכנתא')) return `צריך ${fmt(m.left)} כדי לסגור`;
    delete this.s.mortgages[id]; this.s.owned[id] = 'own'; this.g.save();
    return 'המשכנתא נסגרה — הבית שלך לגמרי';
  }
}

const short = (n) => { n = Math.round(n); return n >= 1e9 ? '₪' + (n / 1e9).toFixed(n >= 1e10 ? 0 : 1).replace(/\.0$/, '') + 'B' : n >= 1e6 ? '₪' + (n / 1e6).toFixed(n >= 1e7 ? 0 : 1).replace(/\.0$/, '') + 'M' : n >= 1e4 ? '₪' + Math.round(n / 1e3) + 'K' : fmt(n); };
const CAR_PRICES = { pitz: 14000, volta: 95000, sela: 52000, atlas: 160000, retro: 75000, pulsar: 650000, cruiser: 24000, dirt: 11000, hatch: 12000, sedan: 18000, taxi: 22000, van: 30000, pickup: 36000, coupe: 38000, suv: 45000, convertible: 60000, muscle: 70000, luxury: 85000, sports: 140000, moto: 15000, bicycle: 600, hyper: 900000, heli: 400000, limo: 450000 };
export const carPrice = (t) => CAR_PRICES[t];
// dealership: cars open with the levels (the cheap ones from the start)
export const carLevel = (price) => (price <= 25000 ? 1 : price <= 100000 ? 2 : price <= 200000 ? 3 : 4);
