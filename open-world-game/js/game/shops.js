// Shops: every enterable shop has a counter with a shopkeeper. Walk up to the counter and press E (or tap the button)
// to open the store. Catalogue depends on the kind of shop (from its sign).
import { WEAPONS, WEAPON_ORDER } from './weapons.js';
import { fmt, FOODS, VESTS } from './economy.js';
import { OUTFITS } from '../npc/realPeople.js';
import { carLevel, outfitLevel } from './life.js';
import { TOP_STYLES, TOP_NAMES, BOTTOM_STYLES, BOTTOM_NAMES, HAIR_STYLES, HAIR_NAMES, HAIR_COLORS, CLOTH_COLORS, SHOE_COLORS } from '../character/characterModel.js';

const KINDS = [
  ['weapons', ['חנות נשקים', 'ארסנל']],
  ['mechanic', ['מוסך', 'תיקון רכבים']],
  ['dealer', ['סוכנות רכב']],
  ['barber', ['מספרת']],
  ['jewelry', ['חנות תכשיטים']],
  ['clothes', ['בוטיק', 'חנות בגדים', 'אופנת', 'בגדי', 'נעלי', 'תכשיטי']],
  ['equipment', ['אלקטרו', 'משקפי', 'פארם', 'צעצועי', 'ספרים', 'חדר כושר', 'דיוטי פרי']],
  ['food', ['בולנז׳רי', 'פטיסרי', 'ביסטרו', 'קפה טרמינל', 'קפה', 'פיצה', 'בורגר', 'פלאפל', 'מאפיית', 'סושי', 'גלידת', 'מסעדת', 'מכולת', 'סופר', 'יין', 'דלק+', 'פרחי']],
];
export const KIND_NAMES = { jewelry: 'חנות תכשיטים — שעונים, שרשראות וצמידים', dealer: 'סוכנות רכב — קניית רכבים', wardrobe: 'ארון בגדים', weapons: 'נשקים ותחמושת', mechanic: 'מוסך', barber: 'מספרה', clothes: 'חנות בגדים', equipment: 'חנות ציוד', food: 'אוכל ושתייה' };
export function shopKind(sign) {
  if (!sign) return null;
  for (const [k, words] of KINDS) if (words.some((w) => sign.includes(w))) return k;
  return null;
}

// the jewellery (fictional items): 600 to 5,000
export const JEWELS = [
  { id: 'watch-gold', icon: '⌚', name: 'שעון זהב קלאסי', desc: 'זהב 18 קראט, רצועת זהב', price: 5000, color: 0xd4af37 },
  { id: 'chain-gold', icon: '📿', name: 'שרשרת זהב עבה', desc: 'שרשרת זהב חוליות', price: 4000, color: 0xe0b84a },
  { id: 'watch-sport', icon: '⌚', name: 'שעון ספורט כסוף', desc: 'פלדה, עמיד במים', price: 3000, color: 0xc8ccd2 },
  { id: 'chain-silver', icon: '📿', name: 'שרשרת כסף עם תליון', desc: 'כסף 925', price: 2000, color: 0xd8dde2 },
  { id: 'bracelet-gold', icon: '💛', name: 'צמיד זהב דק', desc: 'צמיד זהב עדין', price: 1000, color: 0xe6c35c },
  { id: 'watch-leather', icon: '⌚', name: 'שעון עור חום', desc: 'רצועת עור, פנים לבנות', price: 700, color: 0x7a4a2a },
  { id: 'bracelet-beads', icon: '📿', name: 'צמיד חרוזים', desc: 'אבנים טבעיות', price: 600, color: 0x6b8e7a },
];
const hex = (n) => '#' + n.toString(16).padStart(6, '0');
const COLOR_PICKS = [0, 1, 2, 3, 4, 6, 8, 12];

// Catalogue for a shop: [{ id, name, desc, price, swatch?, owned?, buy(ctx) -> message }]
function catalogue(kind, ctx) {
  const { econ, player, game } = ctx;
  const app = player.model.app;
  const out = [];
  const wear = (patch, label) => () => { player.model.setAppearance({ ...player.model.app, ...patch }); game.save(); return `לבשת: ${label}`; };
  switch (kind) {
    case 'jewelry': {
      // watches, necklaces, bracelets, rings - each one bought once and kept in your collection
      econ.jewelry ||= [];
      for (const J of JEWELS) {
        const own = econ.jewelry.includes(J.id);
        out.push({ id: 'jw-' + J.id, name: `${J.icon} ${J.name}`, desc: own ? 'בבעלותך' : J.desc, swatch: J.color, price: own ? 0 : J.price, label: own ? 'יש לך' : undefined, disabled: own,
          buy: () => { econ.jewelry.push(J.id); game.save(); return `קנית: ${J.name} 💎`; } });
      }
      break;
    }
    case 'clothes': {
      // real outfits: the clothes of a real person (body), your own face and hair stay; try on, then buy
      if (ctx.game?.realPeople?.clips) {
        const id = ctx.game.chars?.active || 'miguel', cur = econ.outfits?.[id];
        out.push({ id: 'of-own', name: 'הבגדים שלי (המקוריים)', desc: cur ? '' : 'לבוש עכשיו', price: 0, label: cur ? 'ללבוש' : 'לבוש', outfit: '', disabled: !cur, buy: () => { delete econ.outfits[id]; return 'חזרת לבגדים שלך'; } });
        for (const [av, nm, price] of OUTFITS) {
          const owned = (econ.outfitsOwned || []).includes(av), on = cur === av, need = outfitLevel(price), locked = !owned && (game.life?.level() || 5) < need;
          out.push({ id: 'of-' + av, name: nm, desc: on ? 'לבוש עכשיו' : owned ? 'בבעלותך — גם בארון בבית' : locked ? `🔒 נפתח ברמה ${need}` : 'הקש למדידה', price: owned ? 0 : price, label: on ? 'לבוש' : owned ? 'ללבוש' : undefined, disabled: on || locked, outfit: av,
            buy: () => { (econ.outfitsOwned ||= []).includes(av) || econ.outfitsOwned.push(av); (econ.outfits ||= {})[id] = av; return `👕 קנית ולבשת: ${nm}`; } });
        }
        break;
      }
      // --- suits (jacket + trousers in the same colour, white shirt and tie)
      const SUITS = [['חליפה שחורה קלאסית', 1, 2500], ['חליפה כחול נייבי', 17, 2450], ['חליפה אפורה פחם', 16, 2400], ['חליפה בורדו', 15, 2350], ['חליפה בז׳ קיצית', 14, 2300], ['חליפה לבנה', 18, 2200]];
      for (const [name, c, price] of SUITS) out.push({ id: `suit-${c}`, name, desc: 'ז׳קט, מכנסיים, חולצה לבנה ועניבה', swatch: CLOTH_COLORS[c], price, patch: { top: 'suit', topColor: c, bottom: 'pants', bottomColor: c, shoes: 1 } });
      // --- hoodies: black and white, the most expensive (and the nicest) in the shop
      for (const [c, nm] of [[1, 'קפוצ׳ון שחור — יוקרתי'], [0, 'קפוצ׳ון לבן — יוקרתי']]) out.push({ id: `hoodie-lux-${c}`, name: nm, desc: 'הכי יפה בחנות', swatch: CLOTH_COLORS[c], price: 1200, patch: { top: 'hoodie', topColor: c } });
      // --- short sleeves and long sleeves in many colours: black, pink, grey, green, blue, white, red
      const TEES = [[1, 'שחורה'], [12, 'ורודה'], [9, 'אפורה'], [4, 'ירוקה'], [3, 'כחולה'], [0, 'לבנה'], [2, 'אדומה']];
      for (const [c, nm] of TEES) out.push({ id: `tee-${c}`, name: `חולצה קצרה ${nm}`, swatch: CLOTH_COLORS[c], price: 120, patch: { top: 'tshirt', topColor: c } });
      for (const [c, nm] of TEES) out.push({ id: `long-${c}`, name: `חולצה ארוכה ${nm}`, desc: 'עם שרוולים ארוכים', swatch: CLOTH_COLORS[c], price: 180, patch: { top: 'longsleeve', topColor: c } });
      out.push({ id: 'bermuda-white', name: 'מכנס ברמודה לבן', desc: 'קצר עד הברך', swatch: CLOTH_COLORS[0], price: 150, patch: { bottom: 'shorts', bottomColor: 0 } });
      // --- shorts: 120 and 80
      for (const c of [14, 17, 1]) out.push({ id: `sh120-${c}`, name: 'מכנס קצר — ברמודה', swatch: CLOTH_COLORS[c], price: 120, patch: { bottom: 'shorts', bottomColor: c } });
      for (const c of [3, 8, 9]) out.push({ id: `sh80-${c}`, name: 'מכנס קצר — ספורט', swatch: CLOTH_COLORS[c], price: 80, patch: { bottom: 'shorts', bottomColor: c } });
      // --- the rest of the store
      for (const st of ['jacket', 'tank']) for (const c of COLOR_PICKS.slice(0, 3)) { const col = (c + TOP_STYLES.indexOf(st) * 2) % 14; out.push({ id: `top-${st}-${col}`, name: TOP_NAMES[st], swatch: CLOTH_COLORS[col], price: st === 'jacket' ? 450 : st === 'hoodie' ? 320 : 90, patch: { top: st, topColor: col } }); }
      for (const st of ['jeans', 'pants', 'skirt']) for (const c of COLOR_PICKS.slice(2, 5)) { const col = (c + 5) % 14; out.push({ id: `bot-${st}-${col}`, name: BOTTOM_NAMES[st], swatch: CLOTH_COLORS[col], price: st === 'jeans' ? 260 : 180, patch: { bottom: st, bottomColor: col } }); }
      // --- shoes: ₪120 (sneakers) and ₪250 (leather / boots)
      for (const c of [0, 1, 3, 2]) out.push({ id: `snk-${c}`, name: 'נעלי ספורט', desc: 'סוליה לבנה ושרוכים', swatch: SHOE_COLORS[c], price: 120, patch: { shoes: c, shoeStyle: 'sneaker' } });
      for (const c of [1, 4]) out.push({ id: `frm-${c}`, name: 'נעלי עור מבריקות', desc: 'מתאימות לחליפה', swatch: SHOE_COLORS[c], price: 250, patch: { shoes: c, shoeStyle: 'formal' } });
      for (const c of [4, 1, 5]) out.push({ id: `bot-${c}`, name: 'מגפונים', desc: 'עור, עד הקרסול', swatch: SHOE_COLORS[c], price: 250, patch: { shoes: c, shoeStyle: 'boot' } });
      // --- hats: ₪60 and ₪100
      for (const c of [1, 2, 3, 0]) out.push({ id: `cap-${c}`, name: 'כובע מצחייה', swatch: CLOTH_COLORS[c], price: 60, patch: { hat: 'cap', hatColor: c } });
      for (const c of [8, 14]) out.push({ id: `bkt-${c}`, name: 'כובע טמבל', swatch: CLOTH_COLORS[c], price: 60, patch: { hat: 'bucket', hatColor: c } });
      for (const c of [2, 9, 5]) out.push({ id: `bea-${c}`, name: 'כובע גרב', swatch: CLOTH_COLORS[c], price: 100, patch: { hat: 'beanie', hatColor: c } });
      for (const c of [1, 16, 14]) out.push({ id: `fed-${c}`, name: 'כובע לבד אלגנטי', swatch: CLOTH_COLORS[c], price: 100, patch: { hat: 'fedora', hatColor: c } });
      for (const c of [1, 16, 4]) out.push({ id: `bala-${c}`, name: 'כובע גרב עם חורים לעיניים', desc: 'מכסה את כל הפנים', swatch: CLOTH_COLORS[c], price: 150, patch: { hat: 'balaclava', hatColor: c } });
      out.push({ id: 'nohat', name: 'בלי כובע', price: 0, label: 'להוריד', patch: { hat: 'none' } });
      for (const it of out) {
        const wearIt = wear(it.patch, it.name);
        if (it.id === 'nohat') { it.buy = wearIt; continue; }
        if (econ.ownsCloth(it.id)) { it.label = 'ללבוש'; it.price = 0; it.buy = wearIt; it.desc = (it.desc ? it.desc + ' · ' : '') + 'בבעלותך — גם בארון בבית'; }
        else it.buy = () => { econ.startOutfit ||= { top: app.top, topColor: app.topColor, bottom: app.bottom, bottomColor: app.bottomColor, shoes: app.shoes, shoeStyle: app.shoeStyle || 'sneaker', hat: app.hat || 'none', hatColor: app.hatColor }; econ.addCloth(it); return wearIt() + ' · נשמר בארון הבגדים בבית'; };
      }
      break;
    }
    case 'wardrobe': {
      if (ctx.game?.realPeople?.clips) {
        const id = ctx.game.chars?.active || 'miguel', cur = econ.outfits?.[id];
        out.push({ id: 'of-own', name: 'הבגדים שלי (המקוריים)', price: 0, label: cur ? 'ללבוש' : 'לבוש', outfit: '', disabled: !cur, buy: () => { delete econ.outfits[id]; return 'חזרת לבגדים שלך'; } });
        for (const [av, nm] of OUTFITS) if ((econ.outfitsOwned || []).includes(av)) out.push({ id: 'of-' + av, name: nm, price: 0, label: cur === av ? 'לבוש' : 'ללבוש', disabled: cur === av, outfit: av, buy: () => { (econ.outfits ||= {})[id] = av; return `לבשת: ${nm}`; } });
        if (!(econ.outfitsOwned || []).length) out.push({ id: 'empty', name: 'הארון עוד ריק', desc: 'תלבושות שתקנה בחנות הבגדים יחכו לך כאן', price: 0, disabled: true });
        break;
      }
      // the closet at home: everything you bought, free to change into
      const start = econ.startOutfit || (econ.startOutfit = { top: app.top, topColor: app.topColor, bottom: app.bottom, bottomColor: app.bottomColor, shoes: app.shoes, shoeStyle: app.shoeStyle || 'sneaker', hat: app.hat || 'none', hatColor: app.hatColor });
      out.push({ id: 'start', name: 'הבגדים מההתחלה', swatch: CLOTH_COLORS[start.topColor], price: 0, label: 'ללבוש', patch: start, buy: wear(start, 'הבגדים מההתחלה') });
      for (const w of econ.wardrobe) out.push({ id: w.id, name: w.name, swatch: w.swatch, price: 0, label: 'ללבוש', patch: w.patch, buy: wear(w.patch, w.name) });
      if (econ.wardrobe.some((w) => w.patch.hat)) out.push({ id: 'nohat', name: 'בלי כובע', price: 0, label: 'להוריד', patch: { hat: 'none' }, buy: wear({ hat: 'none' }, 'בלי כובע') });
      if (!econ.wardrobe.length) out.push({ id: 'empty', name: 'הארון עוד ריק', desc: 'בגדים שתקנה בחנות הבגדים (חנות בגדים) יחכו לך כאן', price: 0, disabled: true });
      break;
    }
    case 'barber':
      for (const st of HAIR_STYLES) out.push({ id: `hair-${st}`, name: `תספורת: ${HAIR_NAMES[st]}`, price: 90, patch: { hairStyle: st }, buy: wear({ hairStyle: st }, HAIR_NAMES[st]) });
      HAIR_COLORS.forEach((c, i) => out.push({ id: `hairc-${i}`, name: 'צביעת שיער', swatch: c, price: 140, patch: { hairColor: i }, buy: wear({ hairColor: i }, 'צבע שיער חדש') }));
      break;
    case 'food': {
      // every place sells its own food; it goes into the bag and you eat it from there
      const n = ctx.name || '';
      const menu = /גלידת/.test(n) ? [['icecream', 18], ['icebox', 32], ['shake', 24]]
        : /פלאפל/.test(n) ? [['falafel', 25], ['falafelhalf', 16], ['fries', 12], ['drink', 8]]
        : /פיצה/.test(n) ? [['pizza', 14], ['pizzabox', 60], ['drink', 8]]
        : /בורגר/.test(n) ? [['burger', 45], ['fries', 12], ['shake', 24]]
        : /סושי/.test(n) ? [['sushi', 55], ['drink', 8]]
        : /בולנז׳רי|פטיסרי/.test(n) ? [['croissant', 12], ['baguette', 10], ['cake', 22], ['coffee', 14]]
        : /ביסטרו/.test(n) ? [['meal', 70], ['crepe', 24], ['drink', 8]]
        : /קפה|מאפיית/.test(n) ? [['coffee', 14], ['croissant', 12], ['crepe', 24], ['cake', 22]]
        : [['sandwich', 22], ['meal', 65], ['drink', 8], ['snack', 18]];
      for (const [id, price] of menu) {
        const F = FOODS[id];
        out.push({ id: `food-${id}`, name: `${F.icon} ${F.name}`, desc: `+${F.heal} בריאות · נכנס לציוד (יש לך ${econ.items.food[id] || 0})`, price,
          buy: () => { econ.addFood(id); return `${F.icon} ${F.name} נוסף לציוד — לוחצים "ציוד" ואז "לאכול"`; } });
      }
      break;
    }
    case 'equipment':
      out.push({ id: 'parachute', name: 'מצנח', desc: 'בציוד. קפיצה מגובה / ממסוק: "פתח מצנח"', price: 900, buy: () => { econ.items.parachute++; return 'מצנח נוסף לתיק'; } });
      out.push({ id: 'repair', name: 'ערכת תיקון לרכב', desc: 'מתקנת את הרכב שאתה נוהג בו (מהציוד)', price: 600, buy: () => { econ.items.repairKit++; return 'ערכת תיקון נוספה לתיק'; } });
      out.push({ id: 'snack2', name: '🍫 חטיף ובקבוק מים', desc: 'נכנס לציוד', price: 20, buy: () => { econ.addFood('snack'); econ.addFood('drink'); return 'נוסף לציוד'; } });
      break;
    case 'dealer': {
      // buy a vehicle: it is delivered next to the dealership and stays yours (saved; in the phone's "my cars")
      const LIST = [['pitz', 14000], ['volta', 95000], ['sela', 52000], ['atlas', 160000], ['retro', 75000], ['pulsar', 650000], ['cruiser', 24000], ['dirt', 11000], ['hatch', 12000], ['sedan', 18000], ['taxi', 22000], ['van', 30000], ['pickup', 36000], ['coupe', 38000], ['suv', 45000], ['convertible', 60000], ['muscle', 70000], ['luxury', 85000], ['sports', 140000], ['moto', 15000], ['bicycle', 600], ['hyper', 900000], ['heli', 400000], ['limo', 450000]];
      for (const [type, price] of LIST) {
        const T = game.vehicleTypes[type], have = econ.ownedCars.filter((c) => c.type === type).length;
        const need = carLevel(price), lv = game.life?.level() || 5;
        out.push({ id: `car-${type}`, name: T.name, desc: lv < need ? `🔒 נפתח ברמה ${need}` : have ? `יש לך ${have}` : `מהירות עד ${Math.round(T.maxSpeed * 3.6)} קמ״ש`, swatch: T.colors[0], price, disabled: lv < need, buy: () => game.buyVehicle(type) });
      }
      break;
    }
    case 'mechanic': {
      const v = game.myVehicleNear(45);
      if (!v) { out.push({ id: 'none', name: 'אין רכב שלך ליד המוסך', desc: 'הגע ברכב והחנה אותו קרוב למוסך', price: 0, disabled: true }); break; }
      out.push({ id: 'tip', name: '🔧 התאמה אישית מלאה', desc: 'סע עם הרכב פנימה אל הבמה המסתובבת ולחץ E — חישוקים, ספוילרים, ניאון, גובה ועוד', price: 0, disabled: true });
      out.push({ id: 'repair', name: `תיקון מלא — ${v.T.name}`, desc: `נזק כרגע: ${Math.round(v.damage)}%`, price: 250 + Math.round(v.damage * 6), disabled: v.damage < 1 && !v.wrecked, buy: () => { v.repair(); return 'הרכב תוקן ונראה כמו חדש'; } });
      [0xc0392b, 0x2e86c1, 0x111111, 0xf5f5f5, 0xf1c40f, 0x27ae60, 0x8e44ad, 0xe67e22].forEach((c) => out.push({ id: `paint-${c}`, name: 'צביעה מחדש', swatch: c, price: 500, buy: () => { game.tuning.setMods(v, { color: c }); return 'הרכב נצבע מחדש'; } }));
      out.push({ id: 'engine', name: 'שדרוג מנוע', desc: `+15% תאוצה ומהירות (רמה ${v.tune || 0}/3)`, price: 2500 * ((v.tune || 0) + 1), disabled: (v.tune || 0) >= 3, buy: () => { game.tuning.setMods(v, { engine: Math.min(3, (v.tune || 0) + 1) }); return 'המנוע שודרג'; } });
      break;
    }
    case 'weapons':
      for (const id of WEAPON_ORDER) {
        const W = WEAPONS[id], have = econ.weapons[id];
        if (!have) out.push({ id: `w-${id}`, name: W.name, desc: `${W.ammoPack} יחידות תחמושת`, swatch: W.color, price: W.price, buy: () => { econ.weapons[id] = { ammo: W.ammoPack }; econ.equipped = id; game.equip(id); return `${W.name} — בידיים שלך (G להחלפה)`; } });
        else out.push({ id: `a-${id}`, name: W.ammoPack === 1 ? `עוד ${W.name}` : `תחמושת: ${W.name}`, desc: `+${W.ammoPack} (יש ${have.ammo})`, swatch: W.color, price: W.ammoPrice, buy: () => { have.ammo += W.ammoPack; return W.ammoPack === 1 ? `נוסף ${W.name}` : 'נוספה תחמושת'; } });
      }
      // protective vests: black (basic) -> grey -> green -> pink (best)
      for (const [k, V] of Object.entries(VESTS)) {
        const cur = econ.vest?.type === k;
        out.push({ id: `v-${k}`, name: V.name, desc: cur ? `לבוש עליך (${Math.round(econ.vest.armor)}%)` : V.desc, swatch: V.color, price: V.price,
          disabled: cur && econ.vest.armor >= 99, buy: () => { econ.vest = { type: k, armor: 100 }; game.player.model.setVest(V.color); return `${V.name} — לבוש עליך`; } });
      }
      break;
  }
  return out;
}

export class ShopUI {
  constructor(game) {
    this.game = game;
    this.el = document.getElementById('shopPanel');
    this.list = this.el.querySelector('.items');
    this.title = this.el.querySelector('.stitle');
    this.money = this.el.querySelector('.smoney');
    this.msg = this.el.querySelector('.smsg');
    this.el.querySelector('.sclose').onclick = () => this.close();
  }
  get open() { return this.el.classList.contains('show'); }
  get tryOn() { return this.kind === 'clothes' || this.kind === 'wardrobe' || this.kind === 'barber'; }
  show(kind, name) {
    this.kind = kind; this.name = name;
    this.el.classList.add('show');
    this.el.classList.toggle('side', !!this.tryOn);
    this.committed = { ...this.game.player.model.app };   // what you wear now (restored if you only try things on)
    this.trying = null;
    this.msg.textContent = kind === 'weapons' ? 'בחר נשק — אחרי הקנייה הוא בידיים שלך (G להחלפה)' : this.tryOn ? 'הקש על פריט כדי למדוד אותו עליך לפני הקנייה' : '';
    this.render();
  }
  close() {
    if (this.game.realPeople) this.game.realPeople.tryOutfit = null;
    if (this.tryOn && this.committed) this.game.player.model.setAppearance(this.committed);
    this.trying = null;
    this.el.classList.remove('show'); this.game.closeShop();
  }
  // try an item on (nothing is bought or saved)
  preview(it) {
    if (!it.patch && it.outfit === undefined) return;
    this.trying = it.id;
    if (it.outfit !== undefined) { const RP = this.game.realPeople; RP.tryOutfit = it.outfit || this.game.chars?.active && RP.avatarOf(this.game.chars.active); RP._load(it.outfit); }
    else this.game.player.model.setAppearance({ ...this.committed, ...it.patch });
    this.msg.textContent = `מודד: ${it.name}${it.price && it.label !== 'ללבוש' ? ` · ${fmt(it.price)}` : ''}`;
    this.list.querySelectorAll('.srow').forEach((r) => r.classList.toggle('trying', r.dataset.id === it.id));
  }
  render() {
    const g = this.game, econ = g.econ;
    this.title.textContent = `${this.name} · ${KIND_NAMES[this.kind]}`;
    this.money.textContent = `ביתרה: ${fmt(econ.money)}`;
    const items = catalogue(this.kind, { econ, player: g.player, game: g, name: this.name });
    this.list.innerHTML = '';
    for (const it of items) {
      const tri = (it.patch || it.outfit !== undefined) && this.tryOn;
      const row = document.createElement('div'); row.className = 'srow' + (this.trying === it.id ? ' trying' : '') + (tri ? ' can-try' : '');
      row.dataset.id = it.id;
      if (tri) row.onclick = (e) => { if (e.target.closest('.sbuy')) return; this.preview(it); };
      const sw = it.swatch !== undefined ? `<span class="sw2" style="background:${hex(it.swatch)}"></span>` : '';
      row.innerHTML = `${sw}<div class="sname"><b>${it.name}</b>${it.desc ? `<small>${it.desc}</small>` : ''}</div>`;
      const btn = document.createElement('button');
      btn.className = 'sbuy'; btn.type = 'button';
      btn.textContent = it.label || (it.owned ? 'בבעלותך' : it.price ? fmt(it.price) : '—');
      btn.disabled = !!(it.disabled || it.owned || !econ.canAfford(it.price) || !it.buy);
      btn.onclick = () => {
        if (!econ.pay(it.price, it.name)) { this.msg.textContent = 'אין מספיק כסף'; return; }
        if (this.tryOn && this.committed) g.player.model.setAppearance(this.committed);   // drop the preview, then wear what was bought
        this.msg.textContent = it.buy();
        if (g.realPeople) g.realPeople.tryOutfit = null;
        if (this.tryOn) { this.committed = { ...g.player.model.app }; this.trying = null; }
        g.save();
        this.render();
      };
      row.appendChild(btn);
      this.list.appendChild(row);
    }
  }
}
