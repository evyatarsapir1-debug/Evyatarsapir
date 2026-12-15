// The four peoples of Elyndra, each a different country, not a recoloured village:
//  - Ilvaris (north): the Tide-Clan's town in the snowfield. Packed-ice walls, vaulted snow longhouses with bone-arch
//    doors, a palace of ice with crystal spires, a frozen pond, fishing racks and sleds. Beyond it, the Hushed Glacier.
//  - Corran Bay (south shore of the lake): the southern Tide-Clan. Timber stilt houses with sea-blue sailcloth roofs,
//    a long pier, canoes and a sailing ship, fish racks — and two houses still black from the war.
//  - Varo-Dun (west): the stone city of the Stonehold. A crenellated wall with towers and a gatehouse, green-tiled
//    houses along one long street, a market, a training yard and a three-tiered palace; a quarry outside the walls.
//  - Cinderhold (east): a fortress of the Cinder Throne. Basalt walls with spiked battlements, a keep with sharp red
//    roofs, forges with smoking chimneys, braziers, a war dock with an iron ship on the lake, and Mount Ashfall behind.
// Each has its own people (dressed by culture and role, see attire.js), its own music, a market or teacher, and a
// side quest. The people appear when you come near (their bodies are loaded only then).
import * as THREE from 'three';
import { floatingRock } from './floatrock.js';
import { PLACES } from './layout.js';
import { boxGeo, cylGeo as cylRaw, mergeStatic } from './village.js';
import { mulberry32, rand, pick } from '../core/util.js';
import { NPC } from '../actors/npc.js';
import { Soldier } from '../actors/soldier.js';
import { dress, ATTIRE } from '../actors/attire.js';
import { ITEMS } from '../game/quests.js';
import { cloudBank, updateClouds } from './clouds.js';
import { hullGeometry, deckGeometry, railGeometry, shipTexture } from './shipkit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

function cylGeo(rt, rb, h, seg, tile = 2, open = false) {
  const g = cylRaw(rt, rb, h, seg, tile, open), uv = g.attributes.uv, n = g.attributes.normal, p = g.attributes.position;
  for (let i = 0; i < uv.count; i++) if (Math.abs(n.getY(i)) > 0.99) uv.setXY(i, p.getX(i) / tile, p.getZ(i) / tile);
  return g;
}
// a vault (half cylinder lying along z), world-tiled
function vaultGeo(r, len, seg = 14, tile = 2) {
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, false, -Math.PI / 2, Math.PI); g.rotateX(Math.PI / 2);
  const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * Math.PI * r / tile, uv.getY(i) * len / tile);
  return g;
}
const V = (x, y, z) => new THREE.Vector3(x, y, z);
const loc = (cx, cz, yaw, lx, lz) => [cx + lx * Math.cos(yaw) + lz * Math.sin(yaw), cz - lx * Math.sin(yaw) + lz * Math.cos(yaw)];

Object.assign(ITEMS, {
  coin: { he: 'מטבעות כסף', en: 'Silver Marks', icon: '🪙', desc: 'המטבע שעובר מיד ליד בכל ארבע הארצות. אפשר לקנות בהם בשווקים.' },
  ice_charm: { he: 'קמע קרח מאילווריס', en: 'Ilvaris Ice Charm', icon: '❄️', desc: 'מזכרת מהשוק של אילווריס: פתית קרח שלא נמס לעולם.' },
  shell_horn: { he: 'קרן צדף ממפרץ קורן', en: 'Corran Shell Horn', icon: '🐚', desc: 'קרן צדף של דייגי הדרום. נשמעת למרחקים מעל המים.' },
  jade_token: { he: 'אסימון ירקן מוארו־דון', en: 'Varo-Dun Jade Token', icon: '🟩', desc: 'אסימון סוחרים מירקן, חרוט בסמל עיר האבן.' },
});

// ---------------- the people of the regions ----------------
const sell = (item, price, he, en) => ({ en: `Buy ${en} (${price} marks)`, he: `לקנות ${he} (${price} מטבעות)`, next: 'buy', if: (g) => g.inv.count('coin') >= price, do: (g) => { g.inv.take('coin', price); g.inv.add(item, 1); } });
export const REGION_CAST = [
  // Ilvaris
  { id: 'tovan', region: 'north', name: 'הצ׳יף טוֹבָן הָאל', nameEn: 'Chief Tovan Hale', head: 'Male_Adult_10', body: 'Male_Adult_10', height: 1.84, attire: ['north', 'leader'], lx: 0, lz: -12, yaw: 0, voice: { g: 'm', pitch: 0.75, rate: 0.9, idx: 3 } },
  { id: 'nala', region: 'north', name: 'המורה נָאלָה גְּלָקוֹרְן', nameEn: 'Master Nala Glacorn', head: 'Female_Adult_13', body: 'Female_Adult_13', height: 1.66, attire: ['north', 'teacher'], lx: -10, lz: 4, yaw: 1.2, voice: { g: 'f', pitch: 0.82, rate: 0.9, idx: 1 } },
  { id: 'kesh', region: 'north', name: 'קֶש, שומר החומה', nameEn: 'Kesh the Wall-Warden', head: 'Security_Male_01', body: 'Security_Male_01', height: 1.86, attire: ['north', 'warrior'], lx: 2.5, lz: 33, yaw: 0, voice: { g: 'm', pitch: 0.85, rate: 1.0, idx: 2 } },
  { id: 'ulla', region: 'north', name: 'אוּלָה הסוחרת', nameEn: 'Ulla the Trader', head: 'Female_Adult_03', body: 'Female_Adult_03', height: 1.62, attire: ['north', 'citizen'], lx: 9, lz: 9, yaw: -1.6, voice: { g: 'f', pitch: 1.05, rate: 1.05, idx: 3 } },
  { id: 'piko', region: 'north', name: 'פִּיקוֹ', nameEn: 'Piko', head: 'Male_Adult_04', body: 'Male_Adult_04', height: 1.28, young: 1.2, attire: ['north', 'child'], lx: 5, lz: 0, yaw: 2.4, voice: { g: 'm', pitch: 1.55, rate: 1.15, idx: 5 }, wander: 6 },
  // Corran Bay
  { id: 'wenna', region: 'south', name: 'וֶנָּה, מנהלת הנמל', nameEn: 'Harbourmistress Wenna', head: 'Female_Adult_12', body: 'Female_Adult_12', height: 1.7, attire: ['south', 'leader'], lx: 0, lz: -16, yaw: Math.PI, voice: { g: 'f', pitch: 0.92, rate: 1.0, idx: 2 } },
  { id: 'dov', region: 'south', name: 'דוֹב הדייג', nameEn: 'Dov the Fisher', head: 'Male_Adult_08', body: 'Male_Adult_08', height: 1.76, attire: ['south', 'citizen'], lx: -8, lz: -6, yaw: 2.6, voice: { g: 'm', pitch: 0.95, rate: 1.0, idx: 3 } },
  { id: 'kai', region: 'south', name: 'קאי, בונה הסירות', nameEn: 'Kai the Shipwright', head: 'Male_Adult_01', body: 'Male_Adult_01', height: 1.72, attire: ['south', 'warrior'], lx: 10, lz: -9, yaw: -2.4, voice: { g: 'm', pitch: 0.8, rate: 0.92, idx: 4 } },
  { id: 'sguard1', region: 'south', name: 'טָרוֹ, שומר השער', nameEn: 'Taro the Gate-Guard', head: 'Security_Male_01', body: 'Security_Male_01', height: 1.84, attire: ['south', 'hunter'], lx: 4.4, lz: 33.5, yaw: Math.PI, voice: { g: 'm', pitch: 0.88, rate: 1.0, idx: 2 }, guard: true },
  { id: 'sguard2', region: 'south', name: 'אִילָה, שומרת השער', nameEn: 'Ila the Gate-Guard', head: 'Female_Adult_09', body: 'Female_Adult_09', height: 1.72, attire: ['south', 'warrior'], lx: -4.4, lz: 33.5, yaw: Math.PI, voice: { g: 'f', pitch: 0.95, rate: 1.0, idx: 1 }, guard: true },
  { id: 'nesa', region: 'south', name: 'סבתא נֶסָה', nameEn: 'Granny Nesa', head: 'Female_Adult_03', body: 'Female_Adult_03', height: 1.58, attire: ['south', 'teacher'], lx: 6, lz: 2, yaw: 2.2, voice: { g: 'f', pitch: 0.8, rate: 0.85, idx: 3 }, wander: 4 },
  { id: 'tiko', region: 'south', name: 'טִיקוֹ', nameEn: 'Tiko', head: 'Male_Adult_04', body: 'Male_Adult_04', height: 1.25, young: 1.2, attire: ['south', 'child'], lx: -4, lz: 4, yaw: 0.6, voice: { g: 'm', pitch: 1.55, rate: 1.15, idx: 5 }, wander: 7 },
  { id: 'arno', region: 'south', name: 'אַרְנוֹ הצייד', nameEn: 'Arno the Hunter', head: 'Male_Adult_10', body: 'Male_Adult_10', height: 1.8, attire: ['south', 'hunter'], lx: -14, lz: -2, yaw: -1.2, voice: { g: 'm', pitch: 0.8, rate: 0.95, idx: 4 }, wander: 5 },
  // Varo-Dun
  { id: 'haldren', region: 'earth', name: 'הלורד הַלְדְּרֶן אוֹסְטְרֵל', nameEn: 'Lord Haldren Ostrel', head: 'Male_Adult_14', body: 'Male_Adult_14', height: 1.8, attire: ['earth', 'leader'], lx: -22, lz: 0, yaw: Math.PI / 2, voice: { g: 'm', pitch: 0.78, rate: 0.88, idx: 6 } },
  { id: 'borga', region: 'earth', name: 'בּוֹרְגָה, לוחם האבן', nameEn: 'Borga the Stonefist', head: 'Military_Male_01', body: 'Military_Male_01', height: 1.9, broaden: 1.25, attire: ['earth', 'teacher'], lx: 10, lz: -22, yaw: 0.4, voice: { g: 'm', pitch: 0.7, rate: 0.95, idx: 1 } },
  { id: 'hesk', region: 'earth', name: 'הֶסְק הסוחר', nameEn: 'Hesk the Merchant', head: 'Female_Adult_09', body: 'Female_Adult_09', height: 1.66, attire: ['earth', 'merchant'], lx: 2, lz: 7, yaw: Math.PI, voice: { g: 'f', pitch: 1.0, rate: 1.1, idx: 3 } },
  { id: 'eguard1', region: 'earth', name: 'שומר וארו', nameEn: 'Varo Guard', head: 'Police_Male_01', body: 'Police_Male_01', height: 1.85, attire: ['earth', 'soldier'], lx: 38, lz: -5, yaw: Math.PI / 2, voice: { g: 'm', pitch: 0.9, rate: 1.0, idx: 2 }, guard: true },
  { id: 'eguard2', region: 'earth', name: 'שומרת וארו', nameEn: 'Varo Guard', head: 'Police_Male_02', body: 'Police_Male_02', height: 1.83, attire: ['earth', 'soldier'], lx: 38, lz: 5, yaw: Math.PI / 2, voice: { g: 'm', pitch: 0.95, rate: 1.0, idx: 4 }, guard: true },
  // Cinderhold (outside the walls: a dock worker; inside: the garrison, see _garrison)
  { id: 'sera', region: 'fire', name: 'סֵרָה, פועלת המזח', nameEn: 'Sera the Dockhand', head: 'Female_Adult_11', body: 'Female_Adult_11', height: 1.7, attire: ['fire', 'citizen'], dock: true, voice: { g: 'f', pitch: 0.9, rate: 1.0, idx: 4 } },
];
const L = (who, en, he, next, x = {}) => ({ who, en, he, next, ...x });
export const REGION_DIALOGUES = {
  tovan_hello: { start: 'a', focus: 'tovan', nodes: {
    a: L('tovan', 'Welcome to Ilvaris, travellers. The ice is hard here, but our fires are warm.', 'ברוכים הבאים לאילווריס, מטיילים. הקרח קשה כאן, אבל האש שלנו חמה.', 'end'),
  } },
  nala_hello: { start: 'a', focus: 'nala', nodes: {
    a: L('nala', 'Water is patient. It waits a hundred years if it must, and then it moves mountains.', 'המים סבלניים. הם מחכים מאה שנה אם צריך, ואז הם מזיזים הרים.', 'b'),
    b: L('nala', 'When your path brings you back to the north, I will teach you, Master of the Four Elements. Not before.', 'כשהדרך שלך תחזיר אותך לצפון, אלמד אותך, מאסטר ארבעת היסודות. לא לפני כן.', 'end', { if: (g) => g.flag('fourfoldKnown') }),
  } },
  kesh_hello: { start: 'a', focus: 'kesh', nodes: {
    a: L('kesh', 'Ash-ships were seen off the ice shelf last moon. If you see crimson sails, you run and you warn us.', 'ספינות של אומת האש נראו מול מדף הקרח בירח הקודם. אם תראו מפרשים אדומים, תרוצו ותזהירו אותנו.', 'end'),
  } },
  ulla_shop: { start: 'a', focus: 'ulla', nodes: {
    a: L('ulla', 'Furs, fish, and charms that never melt! What will it be?', 'פרוות, דגים וקמעות שלא נמסים לעולם! מה יהיה?', 'b', { face: 'smile' }),
    b: { choices: [
      { en: 'You look worried. Is something wrong?', he: 'את נראית מודאגת. משהו לא בסדר?', next: 'q', if: (g) => !g.quests.started('n_drifts') },
      sell('draught', 6, 'שיקוי ריפוי', 'a healing draught'), sell('ice_charm', 10, 'קמע קרח', 'an ice charm'),
      { en: 'Just looking.', he: 'רק מסתכל.', next: 'end' },
    ] },
    q: L('ulla', 'The night wind piled snow against three doors on the east side. Old folk live there. Could your wind blow it away?', 'רוח הלילה ערמה שלג מול שלוש דלתות בצד המזרחי. אנשים זקנים גרים שם. הרוח שלך יכולה להעיף את זה?', 'q2'),
    q2: { choices: [{ en: 'Leave it to me.', he: 'תשאירי את זה לי.', next: 'end', do: (g) => g.quests.start('n_drifts') }, { en: 'Later.', he: 'אחר כך.', next: 'end' }] },
    buy: L('ulla', 'A fine choice. Stay warm!', 'בחירה מצוינת. תישארו חמים!', 'end', { face: 'smile' }),
  } },
  ulla_drifts_done: { start: 'a', focus: 'ulla', nodes: {
    a: L('ulla', 'All three doors open! Old Brann laughed so hard he dropped his soup. Here, take this, with our thanks.', 'שלוש הדלתות פתוחות! בראן הזקן צחק כל כך חזק שהמרק נפל לו. הנה, קח, עם התודה שלנו.', 'end', { face: 'smile' }),
  } },
  piko_hello: { start: 'a', focus: 'piko', nodes: {
    a: L('piko', 'Are you really from the sky? Can you make it snow upwards?', 'אתה באמת מהשמיים? אתה יכול לגרום לשלג לרדת למעלה?', 'end', { face: 'surprised' }),
  } },
  wenna_hello: { start: 'a', focus: 'wenna', nodes: {
    a: L('wenna', 'Corran Bay. We fish, we mend, we rebuild. The Host burned half the pier twelve winters ago.', 'מפרץ קורן. אנחנו דגים, מתקנים ובונים מחדש. הצבא שרף חצי מהמזח לפני שתים־עשרה שנה.', 'b'),
    b: { choices: [
      { en: 'Can I help with anything?', he: 'אפשר לעזור במשהו?', next: 'q', if: (g) => !g.quests.started('s_crates') },
      { en: 'Who rules the lake now?', he: 'מי שולט באגם היום?', next: 'r' },
      { en: 'Farewell.', he: 'שלום.', next: 'end' },
    ] },
    q: L('wenna', 'A storm broke our supply raft. Three crates are floating in the shallows by the reeds. Bring them back?', 'סערה שברה את רפסודת האספקה שלנו. שלושה ארגזים צפים במים הרדודים ליד הקנים. תחזיר אותם?', 'q2'),
    q2: { choices: [{ en: 'I will.', he: 'אחזיר.', next: 'end', do: (g) => g.quests.start('s_crates') }, { en: 'Not now.', he: 'לא עכשיו.', next: 'end' }] },
    r: L('wenna', 'On paper, nobody. In truth, the iron ship at the east dock. Cinderhold taxes every net we cast.', 'על הנייר, אף אחד. באמת? ספינת הברזל במזח המזרחי. מצודת אומת האש גובה מס על כל רשת שאנחנו זורקים.', 'end', { face: 'concern' }),
  } },
  wenna_crates_done: { start: 'a', focus: 'wenna', nodes: {
    a: L('wenna', 'All three, and dry inside! The bay owes you. Take these marks, and a horn. Blow it if you ever need a boat.', 'שלושתם, ויבשים מבפנים! המפרץ חייב לך. קח את המטבעות, וגם קרן. תתקע בה אם תצטרך סירה.', 'end', { face: 'smile' }),
  } },
  dov_shop: { start: 'a', focus: 'dov', nodes: {
    a: L('dov', 'Smoked lake-eel! Best in the four lands. Or a shell horn, if you prefer music to food.', 'צלופח אגם מעושן! הכי טוב בארבע הארצות. או קרן צדף, אם אתה מעדיף מוזיקה על אוכל.', 'b', { face: 'smile' }),
    b: { choices: [sell('draught', 6, 'שיקוי ריפוי', 'a healing draught'), sell('shell_horn', 9, 'קרן צדף', 'a shell horn'), { en: 'No, thank you.', he: 'לא, תודה.', next: 'end' }] },
    buy: L('dov', 'Pleasure doing business!', 'תענוג לעשות איתך עסקים!', 'end'),
  } },
  kai_hello: { start: 'a', focus: 'kai', nodes: {
    a: L('kai', 'I build boats that outrun ash-ships. Well. Boats that will outrun them. Someday.', 'אני בונה סירות שבורחות מספינות של אומת האש. טוב. סירות שיברחו מהן. מתישהו.', 'end'),
  } },
  sguard_hello: { start: 'a', focus: 'sguard1', nodes: {
    a: L('sguard1', 'The gate stays shut at night and whenever the ash-sails show on the sea. Inside the wall you are among friends.', 'השער נסגר בלילה ובכל פעם שמפרשי האפר נראים בים. בתוך החומה אתה בין חברים.', 'end'),
  } },
  nesa_hello: { start: 'a', focus: 'nesa', nodes: {
    a: L('nesa', 'I was a girl when the last airbender came through our bay. You have his kind of eyes, child.', 'הייתי ילדה כשכשפן האוויר האחרון עבר במפרץ שלנו. יש לך את העיניים שלו, ילד.', 'end', { face: 'smile' }),
  } },
  tiko_hello: { start: 'a', focus: 'tiko', nodes: {
    a: L('tiko', 'Is that a real sky bison? Can I touch it? Just once? Please?', 'זה ביזון שמיים אמיתי? אפשר לגעת בו? רק פעם אחת? בבקשה?', 'end', { face: 'surprised' }),
  } },
  arno_hello: { start: 'a', focus: 'arno', nodes: {
    a: L('arno', 'Seal tracks out on the ice this morning, and ash on the wind. Something is coming from the east.', 'עקבות כלבי ים על הקרח הבוקר, ואפר ברוח. משהו מגיע מהמזרח.', 'end'),
  } },
  haldren_hello: { start: 'a', focus: 'haldren', nodes: {
    a: L('haldren', 'Varo-Dun has stood for nine hundred years. Its walls have never fallen. Its lords, however…', 'וארו־דון עומדת כבר תשע מאות שנה. החומות שלה מעולם לא נפלו. האדונים שלה, לעומת זאת…', 'b'),
    b: L('haldren', 'We fly the Throne\'s banners on our gate so that our children may sleep. Do not mistake that for loyalty.', 'אנחנו מניפים את דגלי הכס על השער שלנו כדי שהילדים שלנו יוכלו לישון. אל תטעו לחשוב שזו נאמנות.', 'end', { face: 'concern' }),
  } },
  borga_hello: { start: 'a', focus: 'borga', nodes: {
    a: L('borga', 'You want to learn stone? Stone does not want to be learned. It wants to be listened to.', 'אתה רוצה ללמוד אבן? אבן לא רוצה שילמדו אותה. היא רוצה שיקשיבו לה.', 'b'),
    b: L('borga', 'Come back when your feet are heavier than your head. Then we will talk.', 'תחזור כשהרגליים שלך יהיו כבדות יותר מהראש. אז נדבר.', 'end'),
  } },
  hesk_shop: { start: 'a', focus: 'hesk', nodes: {
    a: L('hesk', 'Jade, iron, bread, rumours. Hesk sells everything except the city itself.', 'ירקן, ברזל, לחם, שמועות. הסק מוכרת הכול חוץ מהעיר עצמה.', 'b', { face: 'smile' }),
    b: { choices: [
      { en: 'Do you need anything delivered?', he: 'את צריכה שמישהו יעביר משהו?', next: 'q', if: (g) => !g.quests.started('e_letter') },
      sell('draught', 6, 'שיקוי ריפוי', 'a healing draught'), sell('jade_token', 12, 'אסימון ירקן', 'a jade token'),
      { en: 'Goodbye.', he: 'להתראות.', next: 'end' },
    ] },
    q: L('hesk', 'A letter for Keeper Ivo of Lumenreach. The roads are watched; a traveller with a bison is not.', 'מכתב לשומר איבו מלומנריץ׳. הדרכים תחת השגחה; מטייל עם ביזון — לא.', 'q2'),
    q2: { choices: [{ en: 'I will take it.', he: 'אקח אותו.', next: 'end', do: (g) => g.quests.start('e_letter') }, { en: 'Not today.', he: 'לא היום.', next: 'end' }] },
    buy: L('hesk', 'Sold! Tell your friends. Quietly.', 'נמכר! ספר לחברים שלך. בשקט.', 'end'),
  } },
  ivo_letter: { start: 'a', focus: 'ivo', nodes: {
    a: L('ivo', 'A letter from Hesk of Varo-Dun? …So the stone city still remembers its friends. Thank you. This is worth more than you know.', 'מכתב מהסק מוארו־דון? …אז עיר האבן עוד זוכרת את חבריה. תודה. זה שווה יותר ממה שאתה יודע.', 'end'),
  } },
  guard_hello: { start: 'a', focus: 'eguard1', nodes: {
    a: L('eguard1', 'State your business in Varo-Dun. …Fine. Keep your element to yourself inside the walls.', 'מה העניין שלך בוארו־דון? …בסדר. תשאיר את היסוד שלך לעצמך בתוך החומות.', 'end'),
  } },
  sera_hello: { start: 'a', focus: 'sera', nodes: {
    a: L('sera', 'Keep walking, stranger. The garrison shoots at anything that comes close to the walls.', 'תמשיך ללכת, זר. חיל המצב יורה על כל מי שמתקרב לחומות.', 'b', { face: 'concern' }),
    b: L('sera', '…Not everyone born under a red sky loves the Throne. Remember that, when the time comes.', '…לא כל מי שנולד תחת שמיים אדומים אוהב את הכס. תזכור את זה, כשיגיע הזמן.', 'end'),
  } },
};
const npcAt = (id) => (g) => g.npcById[id]?.pos;
export const REGION_QUESTS = {
  n_drifts: { title: 'שלג מול הדלתות', titleEn: 'Snow at the Doors', reward: { xp: 40, items: { coin: 12 } }, stages: [
    { type: 'interact', id: 'drift', count: 3, text: 'העף/העיפי באוויר את שלוש ערמות השלג שחוסמות דלתות באילווריס', marker: (g) => g.regions.nextDrift(), onStart: (g) => g.regions.drifts(true), onLoad: (g) => g.regions.drifts(true), journal: 'אולה ביקשה שאעיף את השלג מהדלתות של הזקנים באילווריס.' },
    { type: 'talk', npc: 'ulla', dlg: 'ulla_drifts_done', text: 'חזור/י אל אולה הסוחרת', marker: npcAt('ulla') },
  ] },
  s_crates: { title: 'הארגזים של המפרץ', titleEn: 'Crates of the Bay', reward: { xp: 40, items: { coin: 12, shell_horn: 1 } }, stages: [
    { type: 'interact', id: 'crate', count: 3, text: 'אסוף/י שלושה ארגזים שצפים במים הרדודים של מפרץ קורן', marker: (g) => g.regions.nextCrate(), onStart: (g) => g.regions.crates(true), onLoad: (g) => g.regions.crates(true), journal: 'ונה, מנהלת הנמל, איבדה שלושה ארגזי אספקה בסערה.' },
    { type: 'talk', npc: 'wenna', dlg: 'wenna_crates_done', text: 'החזר/י את הארגזים לוֶנה', marker: npcAt('wenna') },
  ] },
  e_letter: { title: 'מכתב מעיר האבן', titleEn: 'A Letter from the Stone City', reward: { xp: 45, items: { coin: 15 } }, stages: [
    { type: 'talk', npc: 'ivo', dlg: 'ivo_letter', text: 'הבא/י את המכתב של הסק לשומר איבו בלומנריץ׳', marker: npcAt('ivo'), journal: 'הסק מוארו־דון ביקשה שאביא מכתב לשומר איבו.' },
  ] },
};

// ---------------- music of the regions (see audio MOODS) ----------------
const MOOD = { north: 'north', south: 'south', earth: 'earth', fire: 'fire' };

export class Regions {
  constructor(game) {
    this.game = game; this.T = game.terrain; this.col = game.collision; this.scene = game.scene;
    const M0 = game.village.M, tx = game.textures, S = tx.get('stone'), R = tx.get('roof'), P = tx.get('plaster'), W = tx.get('wood');
    const std = (o) => new THREE.MeshStandardMaterial(o);
    this.M = {
      ...M0,
      snow: std({ map: tx.grey('plaster', 232), normalMap: P.normal, color: 0xf2f6fc, roughness: 0.62 }),
      iceBlock: std({ map: tx.grey('stone', 222), normalMap: S.normal, color: 0xcfe8fa, roughness: 0.28, metalness: 0.05, emissive: 0x0c2638, emissiveIntensity: 0.35 }),
      ice: std({ color: 0x9fd2ee, roughness: 0.06, metalness: 0.1, transparent: true, opacity: 0.78, emissive: 0x15415e, emissiveIntensity: 0.35 }),
      crystal: std({ color: 0xbfe8ff, roughness: 0.05, metalness: 0.2, emissive: 0x2a6a9a, emissiveIntensity: 0.45, flatShading: true }),
      pond: std({ color: 0x8fb8d4, roughness: 0.05, metalness: 0.25 }),
      bone: std({ color: 0xe6dcc6, roughness: 0.7 }),
      blueCloth: std({ color: 0x24578a, roughness: 0.9, side: THREE.DoubleSide }),
      seaCloth: std({ color: 0x3f86b4, roughness: 0.9, side: THREE.DoubleSide }),
      sail: std({ color: 0xe8e4d6, roughness: 0.9, side: THREE.DoubleSide }),
      fur: std({ color: 0xcfc3ae, roughness: 1 }),
      charred: std({ map: W.map, normalMap: W.normal, color: 0x5a4a40, roughness: 1 }),
      sandstone: std({ map: S.map, normalMap: S.normal, color: 0xd8c4a0, roughness: 0.9 }),
      sandPlaster: std({ map: P.map, normalMap: P.normal, color: 0xe8d8b4, roughness: 0.95 }),
      greenRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0x4f8f58, roughness: 0.6 }),
      darkGreen: std({ color: 0x24461e, roughness: 0.9, side: THREE.DoubleSide }),
      gold: std({ color: 0xd8a640, metalness: 0.85, roughness: 0.32 }),
      quarry: std({ map: S.map, normalMap: S.normal, color: 0xa89a86, roughness: 0.95 }),
      basalt: std({ map: S.map, normalMap: S.normal, color: 0x4a4240, roughness: 0.88 }),
      redRoof: std({ map: tx.grey('roof'), normalMap: R.normal, color: 0xb23a2e, roughness: 0.6 }),
      blackIron: std({ color: 0x1c1a1a, metalness: 0.8, roughness: 0.45 }),
      redCloth: std({ color: 0x8e1a12, roughness: 0.9, side: THREE.DoubleSide }),
      ochre: std({ map: P.map, normalMap: P.normal, color: 0x8e4a38, roughness: 0.92 }),
      ember: new THREE.MeshBasicMaterial({ color: 0xff7a26, toneMapped: false }),
      lava: new THREE.MeshBasicMaterial({ color: 0xff5a10, toneMapped: false }),
      glowWin: std({ color: 0x331a10, emissive: 0xff7a30, emissiveIntensity: 1.4 }),
      iceLamp: std({ color: 0xdff2ff, emissive: 0x7fc8ff, emissiveIntensity: 0.9, roughness: 0.2 }),
    };
    this.list = {}; this.banners = []; this.smokes = []; this.fires = []; this.boats = []; this.eraSwap = { present: [], past: [] };
    this.people = {}; this.spawned = {}; this.spawning = {}; this.garrison = []; this.past = false; this.seen = {};
    this._north(); this._glacier(); this._south(); this._earth(); this._fire(); this._volcano();
    // (the floating temples over the northern and western peaks are gone: only places you can really visit remain)
  }
  gy(x, z) { return this.T.heightAt(x, z); }
  // ---- building helpers (y = bottom) ----
  mesh(grp, geo, mat, x, y, z, ry = 0, rx = 0, rz = 0, shadow = true) { const m = new THREE.Mesh(geo, mat); m.position.set(x, y, z); m.rotation.set(rx, ry, rz); m.castShadow = shadow; m.receiveShadow = true; grp.add(m); return m; }
  box(grp, w, h, d, mat, x, y, z, ry = 0, o = {}) { const m = this.mesh(grp, boxGeo(w, h, d, o.tile || 2), mat, x, y + h / 2, z, ry, o.rx || 0, o.rz || 0, o.shadow !== false); if (o.solid) this.col.addBox(x, z, w / 2, d / 2, ry, y - 1, y + h, o.tag || 'region'); return m; }
  cyl(grp, rt, rb, h, mat, x, y, z, seg = 12, o = {}) { const m = this.mesh(grp, cylGeo(rt, rb, h, seg, o.tile || 2), mat, x, y + h / 2, z, o.ry || 0, 0, 0, o.shadow !== false); if (o.solid) this.col.addCircle(x, z, Math.max(rt, rb), y - 1, y + h, o.tag || 'region'); return m; }
  group() { const g = new THREE.Group(); this.scene.add(g); return g; }
  done(g) { mergeStatic(g); g.traverse((o) => { if (o.isMesh) { o.matrixAutoUpdate = false; o.updateMatrix(); } }); }
  banner(x, z, y, mat, h = 6, w = 1.1, len = 2.6, pole = this.M.beam) {
    const g = new THREE.Group(); g.position.set(x, y, z); this.scene.add(g);
    const p = new THREE.Mesh(cylGeo(0.06, 0.08, h, 6, 1), pole); p.position.y = h / 2; p.castShadow = true; g.add(p);
    const geo = new THREE.PlaneGeometry(w, len, 1, 8); geo.translate(w / 2 + 0.06, -len / 2, 0);
    const c = new THREE.Mesh(geo, mat); c.position.y = h - 0.2; c.castShadow = true; g.add(c);
    const rest = Float32Array.from(geo.attributes.position.array);
    this.banners.push({ c, geo, rest, ph: Math.random() * 6 }); return g;
  }
  lamp(grp, x, z, mat, h = 2.4) { const y = this.gy(x, z); this.cyl(grp, 0.08, 0.1, h, this.M.iron, x, y, z, 6); this.mesh(grp, new THREE.OctahedronGeometry(0.22), mat, x, y + h + 0.2, z, 0, 0, 0, false); }

  // ================= Ilvaris, the northern Tide-Clan =================
  _north() {
    const C = PLACES.north, M = this.M, g = this.group(), cx = C.x, cz = C.z, base = this.gy(cx, cz), rr = mulberry32(17);
    this.list.north = { c: V(cx, base, cz), r: C.r };
    // the outer wall of packed ice blocks, with a gate to the south (toward the valley) and round towers
    const WR = 36, segs = 44;
    for (let i = 0; i < segs; i++) {
      const a = (i + 0.5) / segs * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a - Math.PI / 2), Math.cos(a - Math.PI / 2))) < 0.13) continue;   // the gate
      const x = cx + Math.cos(a) * WR, z = cz + Math.sin(a) * WR, y = this.gy(x, z) - 0.6, L2 = WR * Math.PI * 2 / segs + 0.25, yaw = -a + Math.PI / 2;
      const h = 3.4 + (i % 2) * 0.35;
      this.box(g, L2, h, 1.5, M.iceBlock, x, y, z, yaw, { solid: true, tag: 'icewall', tile: 1.6 });
      this.box(g, L2 + 0.1, 0.35, 1.8, M.snow, x, y + h, z, yaw, { tile: 2 });
      if (i % 11 === 5) { this.cyl(g, 2.2, 2.5, 6.5, M.iceBlock, x, y, z, 14, { solid: true, tile: 1.6 }); this.mesh(g, new THREE.ConeGeometry(2.6, 2.4, 14), M.snow, x, y + 7.6, z); }
    }
    for (const s of [-1, 1]) { const x = cx + s * 4.6, z = cz + WR, y = this.gy(x, z) - 0.6; this.cyl(g, 1.6, 1.9, 7.5, M.iceBlock, x, y, z, 12, { solid: true, tile: 1.6 }); this.mesh(g, new THREE.OctahedronGeometry(1.1, 0), M.crystal, x, y + 8.6, z, 0.4, 0, 0).scale.set(1, 2.2, 1); this.banner(x + s * 1.9, z + 0.6, y + 1, M.blueCloth, 6.5, 1.2, 3); }
    { const t = this.mesh(g, new THREE.TorusGeometry(4.6, 0.45, 8, 28, Math.PI), M.iceBlock, cx, base + 6.2, cz + WR); }
    // the ice palace (north side): a terrace, a long hall, a crystal spire and two towers
    { const px = cx, pz = cz - 20, y0 = this.gy(px, pz);
      this.box(g, 22, 1.2, 15, M.iceBlock, px, y0 - 0.5, pz, 0, { solid: true, tile: 1.8 });
      for (let s = 0; s < 3; s++) this.box(g, 8, 0.4, 0.8, M.iceBlock, px, y0 - 0.5 + s * 0.4 - 0.4, pz + 7.9 + (2 - s) * 0.8, 0, { tile: 1.5 });
      const T0 = y0 + 0.7;
      this.box(g, 14, 6.5, 9, M.iceBlock, px, T0, pz - 1, 0, { solid: true, tile: 1.8 });
      this.mesh(g, vaultGeo(4.7, 14.4, 16, 2), M.snow, px, T0 + 6.5, pz - 1, Math.PI / 2);
      this.cyl(g, 2.7, 3.1, 13, M.iceBlock, px, T0, pz - 1, 18, { solid: true, tile: 1.8 });
      this.mesh(g, new THREE.ConeGeometry(3.2, 9, 18), M.ice, px, T0 + 13 + 4.5, pz - 1);
      for (let k = 0; k < 6; k++) { const a = k / 6 * Math.PI * 2; this.mesh(g, new THREE.OctahedronGeometry(0.7, 0), M.crystal, px + Math.cos(a) * 3, T0 + 13.3, pz - 1 + Math.sin(a) * 3, a, 0, 0).scale.set(0.7, 2.4, 0.7); }
      this.mesh(g, new THREE.OctahedronGeometry(1.2, 0), M.crystal, px, T0 + 23.5, pz - 1).scale.set(0.8, 2.6, 0.8);
      for (const s of [-1, 1]) { const tx = px + s * 8.5; this.cyl(g, 1.7, 2, 9, M.iceBlock, tx, T0, pz - 1, 14, { solid: true, tile: 1.6 }); this.mesh(g, new THREE.ConeGeometry(2.1, 5.5, 14), M.ice, tx, T0 + 9 + 2.75, pz - 1); }
      // the arched entrance and blue hangings
      this.mesh(g, new THREE.TorusGeometry(2.1, 0.35, 8, 24, Math.PI), M.iceBlock, px, T0 + 3.2, pz + 3.6);
      this.box(g, 3.2, 3.6, 0.2, M.blueCloth, px, T0, pz + 3.55);
      for (const s of [-1, 1]) this.box(g, 1.2, 4.6, 0.08, M.blueCloth, px + s * 4.5, T0 + 1.2, pz + 3.56);
      this.palace = V(px, T0, pz + 5.5); }
    // vaulted snow longhouses with bone-arch doors, around the plaza
    this.northDoors = [];
    const houses = [[-20, -4, 1.25], [-24, 9, 1.75], [-15, 20, 2.4], [17, 18, -2.4], [24, 6, -1.6], [21, -7, -1.2], [-9, -28, 0.4], [10, -29, -0.4]];
    for (const [lx, lz, yaw0] of houses) {
      const [x, z] = [cx + lx, cz + lz], y = this.gy(x, z) - 0.25, yaw = yaw0, w = 5.2, d = 7;
      this.box(g, w, 1.6, d, M.iceBlock, x, y, z, yaw, { solid: true, tile: 1.4 });
      const v = this.mesh(g, vaultGeo(w / 2 + 0.15, d + 0.3, 14, 2), M.snow, x, y + 1.6, z, yaw);
      const fx = Math.sin(yaw), fz = Math.cos(yaw), dx = x + fx * (d / 2 + 0.2), dz = z + fz * (d / 2 + 0.2);
      for (const s of [-1, 1]) { const t = this.mesh(g, new THREE.TorusGeometry(1.25, 0.11, 6, 14, Math.PI * 0.55), M.bone, dx + Math.cos(yaw) * s * 0.0, y + 0.2, dz - Math.sin(yaw) * s * 0.0, yaw, 0, s > 0 ? 0 : Math.PI * 0.45); }
      this.box(g, 1.3, 2.1, 0.12, M.blueCloth, dx, y, dz, yaw);
      this.cyl(g, 0.25, 0.3, 1.1, M.iceBlock, x - fx * 1.5, y + 1.6 + w / 2 - 0.3, z - fz * 1.5, 8);
      this.col.addBox(x, z, w / 2 + 0.1, d / 2 + 0.1, yaw, y, y + 1.6 + w / 2, 'house');
      this.northDoors.push(V(dx + fx * 1.4, 0, dz + fz * 1.4)); this.smokes.push(V(x - fx * 1.5, y + 2.8 + w / 2, z - fz * 1.5));
    }
    // the frozen pond in the plaza, with fishing holes and an ice sculpture of a leaping fish
    { const y = this.gy(cx, cz + 6) + 0.05; const p = this.mesh(g, new THREE.CircleGeometry(7.5, 40), M.pond, cx, y, cz + 6, 0, -Math.PI / 2, 0, false);
      for (let k = 0; k < 4; k++) { const a = k * 1.7; this.mesh(g, new THREE.CircleGeometry(0.45, 14), M.blackIron, cx + Math.cos(a) * 4.2, y + 0.01, cz + 6 + Math.sin(a) * 4.2, 0, -Math.PI / 2, 0, false); this.box(g, 0.08, 0.9, 0.08, M.beam, cx + Math.cos(a) * 4.8, y, cz + 6 + Math.sin(a) * 4.8, 0, { rz: 0.4 }); }
      this.cyl(g, 0.9, 1.1, 1.0, M.iceBlock, cx, y, cz + 6, 12, { solid: true });
      const fish = this.mesh(g, new THREE.SphereGeometry(0.7, 12, 8), M.ice, cx, y + 2.2, cz + 6, 0.5, 0, 0.8); fish.scale.set(1, 0.45, 2.1);
      this.mesh(g, new THREE.ConeGeometry(0.55, 0.9, 4), M.ice, cx + 0.9, y + 1.4, cz + 7.2, 0, 0.9, 0.6); }
    // fish racks, sleds, kayaks on stands, fur stalls, ice lamps
    for (const [lx, lz, yaw] of [[-6, 24, 0.2], [8, 27, -0.3], [27, -3, 1.5]]) { const [x, z] = [cx + lx, cz + lz], y = this.gy(x, z);
      for (const s of [-1, 1]) this.box(g, 0.14, 2.2, 0.14, M.beam, x + Math.cos(yaw) * s * 1.6, y, z - Math.sin(yaw) * s * 1.6, yaw);
      this.box(g, 3.5, 0.1, 0.1, M.beam, x, y + 2.1, z, yaw); for (let k = 0; k < 6; k++) { const o = -1.3 + k * 0.52; const f = this.mesh(g, new THREE.SphereGeometry(0.12, 6, 5), M.iron, x + Math.cos(yaw) * o, y + 1.75, z - Math.sin(yaw) * o); f.scale.set(0.6, 2.4, 0.4); } }
    for (const [lx, lz, yaw] of [[13, 31, 0.3], [-14, -14, 2]]) { const [x, z] = [cx + lx, cz + lz], y = this.gy(x, z); this.box(g, 1.1, 0.25, 2.6, M.wood, x, y + 0.2, z, yaw); for (const s of [-1, 1]) this.box(g, 0.08, 0.12, 2.9, M.iron, x + Math.cos(yaw) * s * 0.5, y, z - Math.sin(yaw) * s * 0.5, yaw); this.box(g, 0.9, 0.4, 0.9, M.fur, x, y + 0.45, z, yaw); }
    for (const [lx, lz] of [[28, 14], [-28, 2]]) { const [x, z] = [cx + lx, cz + lz], y = this.gy(x, z); for (const s of [-1, 1]) this.box(g, 0.12, 1.2, 0.12, M.beam, x, y, z + s * 1.4); const k = this.mesh(g, new THREE.SphereGeometry(0.5, 10, 6), M.seaCloth, x, y + 1.35, z); k.scale.set(0.55, 0.45, 4.2); }
    { const [x, z] = [cx + 9, cz + 9], y = this.gy(x, z); for (const [sx, sz] of [[-1.3, -0.9], [1.3, -0.9], [-1.3, 0.9], [1.3, 0.9]]) this.box(g, 0.12, 2.3, 0.12, M.beam, x + sx, y, z + sz); this.box(g, 3.2, 0.12, 2.4, M.blueCloth, x, y + 2.3, z, 0, { rx: 0.12 }); this.box(g, 2.6, 0.9, 1, M.wood, x, y, z - 0.3, 0, { solid: true }); this.box(g, 2.4, 0.3, 0.8, M.fur, x, y + 0.9, z - 0.3); }
    for (let k = 0; k < 8; k++) { const a = k / 8 * Math.PI * 2 + 0.2; this.lamp(g, cx + Math.cos(a) * 28, cz + Math.sin(a) * 28, M.iceLamp, 2.2); }
    // ice spikes in the snowfield around the town
    for (let k = 0; k < 26; k++) { const a = rr() * 6.28, d = 44 + rr() * 30, x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d; if (Math.hypot(x - PLACES.glacier.x, z - PLACES.glacier.z) < 18) continue; const y = this.gy(x, z), s = 0.6 + rr() * 1.6; const m = this.mesh(g, new THREE.OctahedronGeometry(1, 0), M.crystal, x, y + s * 0.8, z, rr() * 6, rr() * 0.4, rr() * 0.4); m.scale.set(s * 0.7, s * 2.2, s * 0.7); }
    this.done(g);
    this.northSpots = { plaza: V(cx, base, cz + 10), gate: V(cx, base, cz + WR + 6), palace: this.palace, market: V(cx + 9, base, cz + 7) };
  }
  // the Hushed Glacier: walls of old blue ice around a hollow where something sleeps
  _glacier() {
    const G = PLACES.glacier, M = this.M, g = this.group(), rr = mulberry32(99), y0 = this.gy(G.x, G.z);
    for (let k = 0; k < 22; k++) {
      const a = Math.PI * 0.95 + (k / 21) * Math.PI * 1.1 + (rr() - 0.5) * 0.15, d = 15 + rr() * 9, x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d;
      const s = 2.5 + rr() * 4, m = this.mesh(g, new THREE.IcosahedronGeometry(1, 0), M.crystal, x, this.gy(x, z) + s * 0.6, z, rr() * 6, rr() * 0.5, rr() * 0.5);
      m.scale.set(s * 1.2, s * (1.4 + rr()), s); this.col.addCircle(x, z, s * 0.9, this.gy(x, z) - 1, this.gy(x, z) + s * 2, 'glacier');
    }
    for (let k = 0; k < 10; k++) { const a = rr() * 6.28, d = 8 + rr() * 12, x = G.x + Math.cos(a) * d, z = G.z + Math.sin(a) * d; const m = this.mesh(g, new THREE.SphereGeometry(1, 10, 6), M.snow, x, this.gy(x, z) - 0.4, z); m.scale.set(2 + rr() * 2, 0.8 + rr() * 0.6, 2 + rr() * 2); }
    this.done(g);
    this.glacierSpot = V(G.x, y0, G.z);
  }

  // ================= Corran Bay, the southern Tide-Clan =================
  _south() {
    const C = PLACES.south, M = this.M, g = this.group(), cx = C.x, cz = C.z, rr = mulberry32(23);
    const Lk = PLACES.lake, toLake = C.faceSea ? V(0, 0, 1) : V(Lk.x - cx, 0, Lk.z - cz).normalize(), faceLake = Math.atan2(toLake.x, toLake.z);   // (the houses face the sea)
    this.list.south = { c: V(cx, this.gy(cx, cz), cz), r: C.r };
    // stilt houses with sailcloth roofs in an arc facing the water
    const spots = [[-22, 4], [-14, 10], [-5, 12], [5, 12], [14, 10], [22, 4], [-18, -10], [18, -10]];
    spots.forEach(([lx, lz], i) => {
      const [x, z] = loc(cx, cz, faceLake + Math.PI, lx, lz), yaw = faceLake + (lx * -0.02), y = this.gy(x, z), w = 5.5, d = 4.6, burnt = i === 6 || i === 2;
      const wood = burnt ? M.charred : M.wood, beam = burnt ? M.charred : M.beam;
      for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const [px, pz] = loc(x, z, yaw, sx * (w / 2 - 0.2), sz * (d / 2 - 0.2)); this.cyl(g, 0.14, 0.16, 1.2, beam, px, this.gy(px, pz) - 0.3, pz, 6); }
      if (!burnt) { this._snowHouse(g, x, z, yaw, i); return; }
      const fy = y + 0.9;
      this.box(g, w + 0.8, 0.18, d + 1.6, wood, x, fy, z, yaw, { tile: 1.2 });
      if (burnt) {   // the war: a wall still standing, the roof fallen in, black beams
        this.box(g, w, 2.2, 0.15, M.charred, ...loc(x, z, yaw, 0, -d / 2), fy, yaw); this.box(g, 0.15, 1.4, d, M.charred, ...loc(x, z, yaw, -w / 2, 0), fy, yaw);
        this.box(g, w * 0.9, 0.12, 3.2, M.charred, ...loc(x, z, yaw, 0.4, -0.2), fy + 0.9, yaw, { rx: 0.45, rz: 0.1 });
        for (let k = 0; k < 4; k++) this.box(g, 0.16, 0.16, 2 + rr() * 2, M.charred, ...loc(x, z, yaw, -2 + k * 1.3, 0.5), fy + 0.15, yaw + rr() - 0.5, { rx: 0.1 });
        for (let k = 0; k < 5; k++) { const [sx, sz] = loc(x, z, yaw, (rr() - 0.5) * w, (rr() - 0.5) * d); this.mesh(g, new THREE.SphereGeometry(0.7 + rr() * 0.8, 9, 5), M.snow, sx, fy + 0.15, sz, rr() * 3).scale.y = 0.3; }   // snow has blown over the ruin
        this.col.addBox(x, z, w / 2, d / 2 + 0.6, yaw, y - 1, fy + 0.2, 'house');
        return;
      }
      this.box(g, w, 3.0, d, M.wood, x, fy + 0.18, z, yaw, { solid: true, tile: 1.3 });
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) this.box(g, 0.18, 3.0, 0.18, M.beam, ...loc(x, z, yaw, sx * w / 2, sz * d / 2), fy + 0.18, yaw);
      this.box(g, w + 0.3, 0.2, d + 0.3, M.beam, x, fy + 3.1, z, yaw);
      const roof = this.mesh(g, vaultGeo(d / 2 + 0.8, w + 1.4, 12, 1.5), M.seaCloth, x, fy + 3.2, z, yaw + Math.PI / 2); roof.scale.y = 0.85;
      this.box(g, w + 1.6, 0.16, 0.16, M.beam, x, fy + 3.2 + (d / 2 + 0.8) * 0.85, z, yaw);
      for (const sx of [-1, 1]) { const [rx, rz] = loc(x, z, yaw, sx * (w / 2 + 0.75), 0); this.mesh(g, new THREE.TorusGeometry(0.28, 0.07, 6, 12, Math.PI * 1.3), M.beam, rx, fy + 3.25 + (d / 2 + 0.8) * 0.85, rz, yaw + Math.PI / 2); }
      this.box(g, 1.1, 2.2, 0.08, M.blueCloth, ...loc(x, z, yaw, 0, d / 2 + 0.02), fy + 0.2, yaw);
      for (const sx of [-1, 1]) this.box(g, 0.9, 0.8, 0.08, M.glass, ...loc(x, z, yaw, sx * 1.8, d / 2 + 0.03), fy + 1.4, yaw, { shadow: false });
      this.box(g, 1.6, 0.18, 0.5, M.wood, ...loc(x, z, yaw, 0, d / 2 + 1.05), fy - 0.45, yaw);
      this.col.addBox(x, z, w / 2 + 0.4, d / 2 + 0.8, yaw, y - 1, fy + 0.18, 'deck');
    });
    // the pier out into the lake, canoes, and a sailing ship at its end
    let shore = null; for (let r = 0; r < 70; r++) { const x = cx + toLake.x * r, z = cz + toLake.z * r; if (this.gy(x, z) < 0.3) { shore = V(x, 0, z); break; } }
    shore ||= V(cx + toLake.x * 30, 0, cz + toLake.z * 30);
    const PL = 28; for (let k = -6; k < PL; k += 2) {
      const x = shore.x + toLake.x * k, z = shore.z + toLake.z * k; this.box(g, 2.6, 0.2, 2.1, M.wood, x, 0.85, z, faceLake, { tile: 1 });
      if (k % 4 === 0) for (const s of [-1, 1]) { const px = x + Math.cos(faceLake) * s * 1.2, pz = z - Math.sin(faceLake) * s * 1.2; this.cyl(g, 0.12, 0.14, 4, M.beam, px, -2.6, pz, 6); }
    }
    this.col.addBox(shore.x + toLake.x * (PL / 2 - 4), shore.z + toLake.z * (PL / 2 - 4), 1.3, PL / 2 + 2, faceLake, -3, 1.05, 'pier');
    this.southPier = shore.clone().addScaledVector(toLake, PL - 2).setY(1.05);
    const side = V(Math.cos(faceLake), 0, -Math.sin(faceLake));
    // boats (floating, animated)
    const canoe = (len, w, mat, trim, pointed = true) => { const b = new THREE.Group();   // a lofted plank hull, gunwale at y = 0
      const hg = hullGeometry({ L: len * 2, B: w * 2, D: 0.62, draft: 0.62, sheer: 0.22, canoe: pointed, stern: 0.65, flare: 0.12, round: 0.6, bilge: 2.4, ring: 8, stations: 22 });
      const h = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ map: shipTexture(pointed ? 'canoe' : 'planks'), roughness: 0.85, side: THREE.DoubleSide })); h.castShadow = true; h.receiveShadow = true; b.add(h);
      const U = hg.userData; for (const sd of [-1, 1]) { const pts = []; for (let q = 0; q <= 20; q++) { const t = 0.02 + 0.96 * q / 20; pts.push(new THREE.Vector3(sd * U.half(t) * 1.05, U.top(t) - 0.62 * 0 , -U.L / 2 + t * U.L)); }
        b.add(new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 30, 0.035 * Math.max(1, w), 5), trim)); }
      for (const t of [0.32, 0.55, 0.75]) { const sb = new THREE.Mesh(new THREE.BoxGeometry(U.half(t) * 2, 0.05, 0.18 * Math.max(1, w)), mat); sb.position.set(0, -0.08, -U.L / 2 + t * U.L); b.add(sb); }
      return b; };
    for (const [k, s] of [[6, 1], [12, -1], [18, 1]]) { const b = canoe(2.4, 0.55, M.wood, M.blueCloth); b.position.copy(shore).addScaledVector(toLake, k).addScaledVector(side, s * 2.6); b.rotation.y = faceLake + 0.2 * s; this.scene.add(b); this.boats.push({ o: b, y: 0.12, ph: k }); }
    { const ship = new THREE.Group(), hull = canoe(7.5, 2.2, M.wood, M.beam, false); hull.scale.y = 1.4; ship.add(hull);
      const deck = new THREE.Mesh(boxGeo(3.6, 0.15, 11, 1), M.wood); deck.position.y = 0.1; ship.add(deck);
      const mast = new THREE.Mesh(cylGeo(0.13, 0.16, 9, 8, 1), M.beam); mast.position.set(0, 4.6, 0.6); ship.add(mast);
      const yard = new THREE.Mesh(cylGeo(0.07, 0.07, 5, 6, 1), M.beam); yard.rotation.z = Math.PI / 2; yard.position.set(0, 8.3, 0.6); ship.add(yard);
      const sg = new THREE.PlaneGeometry(4.6, 5.6, 6, 6), sp = sg.attributes.position; for (let i = 0; i < sp.count; i++) sp.setZ(i, Math.sin((sp.getX(i) / 4.6 + 0.5) * Math.PI) * 0.6); sg.computeVertexNormals();
      const sail = new THREE.Mesh(sg, M.sail); sail.position.set(0, 5.4, 0.9); ship.add(sail);
      const stripe = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 0.6), M.blueCloth); stripe.position.set(0, 6.4, 1.52); ship.add(stripe);
      ship.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      ship.position.copy(shore).addScaledVector(toLake, PL + 6).addScaledVector(side, 4.2); ship.rotation.y = faceLake + Math.PI / 2 - 0.15; this.scene.add(ship); this.boats.push({ o: ship, y: 0.35, ph: 2, big: true }); }
    // the fire in the middle of the village: stones, logs to sit on, a pot over it; sleds, skins and baskets by the houses
    { const [x, z] = loc(cx, cz, faceLake + Math.PI, 0, 1), y = this.gy(x, z); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; this.mesh(g, new THREE.DodecahedronGeometry(0.28), M.quarry, x + Math.cos(a) * 1.05, y + 0.08, z + Math.sin(a) * 1.05, k); }
      for (let k = 0; k < 4; k++) this.mesh(g, new THREE.CylinderGeometry(0.09, 0.11, 1.5, 6), M.charred, x, y + 0.3, z, k * 0.8, 1.15, 0); for (const [r, h, o] of [[0.42, 1.2, 0], [0.26, 0.8, 0.28], [0.22, 0.65, -0.26]]) this.mesh(g, new THREE.ConeGeometry(r, h, 6), M.ember, x + o, y + 0.2 + h / 2, z + o * 0.6, 0, 0, 0, false);
      for (const a of [0.3, 1.9, 3.4, 5.0]) { const lx = x + Math.cos(a) * 2.7, lz = z + Math.sin(a) * 2.7; this.mesh(g, new THREE.CylinderGeometry(0.24, 0.26, 1.9, 8), M.beam, lx, y + 0.22, lz, -a, Math.PI / 2, 0); const f = this.mesh(g, new THREE.SphereGeometry(0.42, 8, 5), M.fur, lx, y + 0.42, lz); f.scale.y = 0.35; } this.col.addCircle(x, z, 1.1, y - 1, y + 0.5, 'region'); }
    for (const [lx, lz, ry] of [[-10.5, 6, 0.6], [9.6, 6.4, -0.9], [12, -7, 1.6]]) { const [x, z] = loc(cx, cz, faceLake + Math.PI, lx, lz), y = this.gy(x, z), c = Math.cos(ry), s = Math.sin(ry); for (const q of [-1, 1]) this.box(g, 0.08, 0.12, 2.8, M.beam, x + c * q * 0.42, y + 0.02, z - s * q * 0.42, ry); for (let k = 0; k < 6; k++) this.box(g, 0.95, 0.06, 0.2, M.wood, x + s * (k * 0.42 - 1.05), y + 0.3, z + c * (k * 0.42 - 1.05), ry); const f = this.mesh(g, new THREE.SphereGeometry(0.5, 8, 5), M.fur, x, y + 0.5, z, ry); f.scale.set(0.8, 0.45, 1.3); }
    // fish racks, nets, barrels, a watchtower with the bay's banner
    for (const [lx, lz] of [[-9, -2], [9, -3]]) { const [x, z] = loc(cx, cz, faceLake + Math.PI, lx, lz), y = this.gy(x, z); for (const s of [-1, 1]) this.box(g, 0.12, 2, 0.12, M.beam, x + side.x * s * 1.5, y, z + side.z * s * 1.5); this.box(g, 3.2, 0.08, 0.08, M.beam, x, y + 1.95, z, faceLake + Math.PI / 2); for (let k = 0; k < 5; k++) { const o = -1.2 + k * 0.6; const f = this.mesh(g, new THREE.SphereGeometry(0.12, 6, 5), M.iron, x + side.x * o, y + 1.6, z + side.z * o); f.scale.set(0.5, 2.2, 0.4); } }
    { const [x, z] = loc(cx, cz, faceLake + Math.PI, 0, -4), y = this.gy(x, z); const net = this.mesh(g, new THREE.PlaneGeometry(3, 2, 6, 4), M.sail, x, y + 1.1, z, faceLake, -0.3, 0); net.material = M.sail; }
    { const [x, z] = loc(cx, cz, faceLake + Math.PI, 26, -6), y = this.gy(x, z); for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) this.box(g, 0.2, 7, 0.2, M.beam, x + sx * 1.2, y, z + sz * 1.2); this.box(g, 3.2, 0.2, 3.2, M.wood, x, y + 7, z, 0, { solid: false }); this.mesh(g, new THREE.ConeGeometry(2.4, 1.8, 4), M.seaCloth, x, y + 8.3, z, Math.PI / 4); this.col.addBox(x, z, 1.3, 1.3, 0, y - 1, y + 7.2, 'tower'); this.banner(x + 1.4, z, y + 7.2, M.seaCloth, 3.5, 0.9, 1.8); }
    // the wall: packed snow-and-ice blocks in a great arc around the landward side, round towers, and a timber gate
    // facing inland (toward the beach and the glacier) whose two heavy doors swing open as people come near
    { const inl = toLake.clone().negate(), RW = 38, GA = 3.4 / RW, segs = 46, A0 = 1.85, H = 3.9, HW = 2.1;   // (the village is small and poor: its wall is low, only the gate stands tall)
      for (let i = 0; i < segs; i++) {
        const a0 = -A0 + (i / segs) * 2 * A0, a1 = -A0 + ((i + 1) / segs) * 2 * A0, am = (a0 + a1) / 2;
        if (Math.abs(am) < GA + 0.005) continue;   // the gateway
        const dir = (a) => V(inl.x * Math.cos(a) - inl.z * Math.sin(a), 0, inl.z * Math.cos(a) + inl.x * Math.sin(a));
        const d0 = dir(Math.max(a0, am < 0 ? a0 : GA)), d1 = dir(Math.min(a1, am < 0 ? -GA : a1)), m = d0.clone().add(d1).multiplyScalar(0.5);
        const x = cx + m.x * RW, z = cz + m.z * RW, y = this.gy(x, z); if (y < 0.45) continue;   // not out into the water
        const len = d0.distanceTo(d1) * RW + 0.25, yaw = Math.atan2(d1.x - d0.x, d1.z - d0.z) + Math.PI / 2;
        this.box(g, len, HW + 1.5, 1.7, M.iceBlock, x, y - 1.5, z, yaw, { solid: true, tag: 'southwall', tile: 1.6 });
        { const cap = this.mesh(g, new THREE.CylinderGeometry(1.05, 1.15, len + 0.3, 9, 1).rotateZ(Math.PI / 2), M.snow, x, y + HW - 0.1 + rr() * 0.15, z, yaw); cap.scale.y = 0.55; const dr = this.mesh(g, new THREE.SphereGeometry(1.2 + rr() * 0.6, 9, 5), M.snow, x - m.x * 1.2, y, z - m.z * 1.2); dr.scale.y = 0.45; }
        for (const k of [-0.25, 0.25]) { const [bx, bz] = [x + Math.cos(yaw) * k * len, z - Math.sin(yaw) * k * len]; this.box(g, 0.9, 0.7, 2.0, M.iceBlock, bx, y + HW + 0.1, bz, yaw, { tile: 1.6 }).scale.y = 0.6; }
        if (i % 9 === 4) { this.cyl(g, 1.7, 2.1, HW + 1.9, M.iceBlock, x, y - 1, z, 12, { solid: true, tile: 1.6 }); this.mesh(g, new THREE.SphereGeometry(1.75, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.snow, x, y + HW + 0.9, z).scale.y = 0.6; }
      }
      // the gatehouse: two ice towers, a timber frame, the clan's blue banner over the way in
      const gx = cx + inl.x * RW, gz = cz + inl.z * RW, gy = this.gy(gx, gz), gyaw = Math.atan2(inl.x, inl.z), sd = V(Math.cos(gyaw), 0, -Math.sin(gyaw));
      for (const s of [-1, 1]) { const tx = gx + sd.x * s * 4.6, tz = gz + sd.z * s * 4.6; this.cyl(g, 2.0, 2.3, H + 3.4, M.iceBlock, tx, gy - 1, tz, 14, { solid: true, tile: 1.6 }); this.mesh(g, new THREE.ConeGeometry(2.5, 2.6, 14), M.snow, tx, gy + H + 3.7, tz);
        this.box(g, 0.5, H + 0.4, 0.6, M.beam, gx + sd.x * s * 3.35, gy - 0.4, gz + sd.z * s * 3.35, gyaw); }
      this.box(g, 7.6, 0.6, 0.8, M.beam, gx, gy + H - 0.2, gz, gyaw); this.box(g, 7.2, 0.25, 1.0, M.snow, gx, gy + H + 0.4, gz, gyaw);
      this.box(g, 2.2, 2.0, 0.08, M.blueCloth, gx + inl.x * 0.45, gy + H - 2.2, gz + inl.z * 0.45, gyaw);
      // the doors: each a leaf of planks on iron straps, hinged at the posts (not merged: they move)
      const doorMat = M.wood, strap = new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.5, metalness: 0.6 });
      const leaves = [-1, 1].map((s) => {
        const piv = new THREE.Group(); piv.position.set(gx + sd.x * s * 3.15, gy, gz + sd.z * s * 3.15); piv.rotation.y = gyaw; this.scene.add(piv);
        const leaf = new THREE.Mesh(boxGeo(3.1, H - 0.4, 0.28, 1.2), doorMat); leaf.position.set(-s * 1.55, (H - 0.4) / 2, 0); leaf.castShadow = leaf.receiveShadow = true; piv.add(leaf);
        for (const hy of [0.8, (H - 0.4) / 2, H - 1.3]) { const st = new THREE.Mesh(boxGeo(3.0, 0.16, 0.34, 1), strap); st.position.set(-s * 1.55, hy, 0); piv.add(st); }
        const solid = { type: 'b', x: gx + sd.x * s * 1.6, z: gz + sd.z * s * 1.6, hx: 1.6, hz: 0.3, yaw: gyaw, y0: gy - 1, y1: gy + H, tag: 'southgate' };
        return { piv, s, solid };
      });
      this.southGate = { leaves, pos: V(gx, gy, gz), out: inl.clone(), yaw: gyaw, k: 0, want: 0, solidOn: false };
      this._gateSolid(true);
    }
    this.done(g);
    this.southSpots = { square: V(cx, this.gy(cx, cz), cz), shore: shore.clone(), gate: this.southGate ? this.southGate.pos.clone() : null };
    this.southShore = { shore, toLake, side };
  }

  // a house of the far south: a dome of cut snow blocks with an arched way in, or (every third) a tent of hides
  _snowHouse(g, x, z, yaw, i) {
    const M = this.M, y = this.gy(x, z) - 0.2, at = (lx, lz) => loc(x, z, yaw, lx, lz), r = i % 3 === 1 ? 2.9 : 3.3 + (i % 2) * 0.35;
    if (i % 3 === 2 || i === 4) {
      const hide = M.hide ||= new THREE.MeshStandardMaterial({ map: this.game.textures.grey('plaster', 215), normalMap: M.snow.normalMap, color: 0xb08d62, roughness: 1, side: THREE.DoubleSide }), h = 5;
      this.mesh(g, new THREE.ConeGeometry(2.9, h, 10, 1, true), hide, x, y + h / 2, z, yaw); this.mesh(g, new THREE.CylinderGeometry(1.75, 2.05, 0.5, 10, 1, true), M.blueCloth, x, y + 1.7, z, yaw, 0, 0, false); this.cyl(g, 3.0, 3.25, 0.35, M.snow, x, y, z, 12);
      for (let k = 0; k < 6; k++) { const a = k / 6 * 6.283; this.mesh(g, new THREE.CylinderGeometry(0.05, 0.06, 1.5, 5), M.beam, x + Math.sin(a) * 0.25, y + h + 0.25, z + Math.cos(a) * 0.25, 0, Math.cos(a) * 0.4, -Math.sin(a) * 0.4); }
      const [dx, dz] = at(0, 2.3); this.box(g, 1.2, 2.0, 0.08, M.blueCloth, dx, y + 0.1, dz, yaw, { rx: -0.5 }); this.col.addCircle(x, z, 2.5, y - 1, y + h, 'house'); return;
    }
    this.cyl(g, r, r + 0.2, 0.9, M.iceBlock, x, y - 0.1, z, 18, { tile: 1.2 }); this.mesh(g, new THREE.SphereGeometry(r, 20, 9, 0, Math.PI * 2, 0, Math.PI / 2), M.snow, x, y + 0.75, z, yaw).scale.y = 0.84; this.col.addCircle(x, z, r, y - 1, y + r * 0.8, 'house');
    for (const e of [0.3, 0.62, 0.93]) this.mesh(g, new THREE.TorusGeometry(r * Math.cos(e) + 0.025, 0.035, 4, 26).rotateX(Math.PI / 2), M.pond, x, y + 0.75 + r * 0.84 * Math.sin(e), z, 0, 0, 0, false);
    for (let k = 0; k < 16; k++) { const a = k / 16 * 6.283 + (k % 2) * 0.1, e = k % 2 ? 0.46 : 0.15, q = r + 0.02; this.box(g, 0.05, r * 0.26, 0.05, M.pond, x + Math.sin(a) * q * Math.cos(e), y + 0.75 + r * 0.84 * Math.sin(e) - r * 0.13, z + Math.cos(a) * q * Math.cos(e), a, { rx: -e, shadow: false }); }
    { const [tx, tz] = at(0, r + 0.55); const t = this.mesh(g, new THREE.CylinderGeometry(1.2, 1.2, 2.2, 12, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2), M.snow, tx, y + 0.35, tz, yaw); void t; this.col.addBox(tx, tz, 1.1, 1.1, yaw, y - 1, y + 1.4, 'house'); }
    { const [ax, az] = at(0, r + 1.68); this.mesh(g, new THREE.TorusGeometry(1.15, 0.14, 6, 14, Math.PI), M.iceBlock, ax, y + 0.35, az, yaw); this.box(g, 1.5, 1.35, 0.07, M.blueCloth, ax, y + 0.1, az, yaw); }
    { const [lx, lz] = at(1.9, r + 1.2); this.box(g, 0.1, 1.8, 0.1, M.beam, lx, y, lz, yaw); this.mesh(g, new THREE.OctahedronGeometry(0.22), M.iceLamp, lx, y + 1.95, lz); const [bx, bz] = at(-2.1, r + 0.6); this.cyl(g, 0.36, 0.28, 0.6, M.wood, bx, y + 0.1, bz, 9); this.mesh(g, new THREE.SphereGeometry(0.3, 7, 4), M.fur, bx, y + 0.72, bz).scale.y = 0.5; }
  }

  // ================= Varo-Dun, the stone city =================
  _earth() {
    const C = PLACES.earth, M = this.M, g = this.group(), cx = C.x, cz = C.z, base = this.gy(cx, cz), vil = this.game.village, rr = mulberry32(31);
    this.list.earth = { c: V(cx, base, cz), r: C.r };
    // the wall: a square with corner towers, crenellations, a gatehouse to the east (toward the valley)
    const H = 8, half = 36, th = 2.2;
    const wall = (x0, z0, x1, z1) => {
      const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, n = Math.ceil(len / 8);
      for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, x = cx + x0 + (x1 - x0) * (t0 + t1) / 2, z = cz + z0 + (z1 - z0) * (t0 + t1) / 2, y = this.gy(x, z) - 1.2, l = len / n + 0.3;
        this.box(g, l, H + 1.2, th, M.sandstone, x, y, z, yaw, { solid: true, tag: 'citywall', tile: 2.4 });
        for (let k = 0; k < 4; k++) { const o = -l / 2 + (k + 0.5) * l / 4; this.box(g, l / 8, 1.0, th + 0.2, M.sandstone, x + Math.cos(yaw) * o, y + H + 1.2, z - Math.sin(yaw) * o, yaw, { tile: 1.5 }); } }
    };
    wall(-half, -half, half, -half); wall(-half, half, half, half); wall(-half, -half, -half, half);
    wall(half, -half, half, -5); wall(half, 5, half, half);
    for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = cx + sx * half, z = cz + sz * half, y = this.gy(x, z) - 1.5; this.box(g, 7, H + 6, 7, M.sandstone, x, y, z, 0, { solid: true, tile: 2.4 }); const r = this.mesh(g, new THREE.ConeGeometry(6, 4.2, 4), M.greenRoof, x, y + H + 6 + 2.1, z, Math.PI / 4); this.mesh(g, new THREE.SphereGeometry(0.35, 10, 8), M.gold, x, y + H + 10.6, z); }
    // gatehouse
    { const x = cx + half, z = cz, y = this.gy(x, z) - 1.2;
      for (const s of [-1, 1]) { this.box(g, 6, H + 5, 5, M.sandstone, x, y, z + s * 6, 0, { solid: true, tile: 2.4 }); this.mesh(g, new THREE.ConeGeometry(4.6, 3.6, 4), M.greenRoof, x, y + H + 5 + 1.8, z + s * 6, Math.PI / 4); }
      this.box(g, 6, 2.5, 7, M.sandstone, x, y + H + 0.5, z, 0, { tile: 2.4 }); this.mesh(g, new THREE.TorusGeometry(3.5, 0.5, 6, 20, Math.PI), M.sandstone, x + 3.05, y + H - 2.5 + 1.2, z, Math.PI / 2);
      for (const s of [-1, 1]) this.box(g, 0.3, 6.5, 3.4, M.beam, x + 3.3, y + 1.2, z + s * 3.6, s * 0.9, { tile: 1 });
      // the Throne's banners hang on the gate now (present only)
      const loose = this.group();   // (not merged: they are swapped between the eras)
      for (const s of [-1, 1]) { const b = this.box(loose, 0.08, 6, 2, M.redCloth, x + 3.1, y + H - 3, z + s * 6, 0); this.eraSwap.present.push(b); const e = this.box(loose, 0.08, 6, 2, M.darkGreen, x + 3.1, y + H - 3, z + s * 6, 0); e.visible = false; this.eraSwap.past.push(e); } }
    // the long street from the gate to the palace: houses with green tiled roofs (two storeys near the market)
    const mats = { plaster: M.sandPlaster, stone: M.sandstone };
    for (const [lx, lz, yaw, w, d, f] of [[24, -12, 0, 7, 6, 1], [24, 12, Math.PI, 7, 6, 1], [12, -13, 0, 8, 6.5, 2], [12, 13, Math.PI, 8, 6.5, 2], [-1, -14, 0, 7, 6, 1], [-1, 14, Math.PI, 7, 6, 2], [22, -27, 0, 9, 6, 1], [6, 27, Math.PI, 8, 6, 1], [-12, 27, Math.PI, 7, 6, 1], [-12, -28, 0, 7, 6, 1]]) {
      const h = vil.house(cx + lx, cz + lz, yaw, w, d, { floors: f, roofMat: M.greenRoof, mats, chimney: rr() < 0.6 });
    }
    // the market (stalls with green and brown awnings)
    for (const [lx, lz, yaw] of [[6, 5, Math.PI], [0, 5, Math.PI], [-6, 5, Math.PI], [3, -5, 0], [-3, -5, 0]]) { const [x, z] = [cx + lx, cz + lz], y = this.gy(x, z);
      for (const [sx, sz] of [[-1.2, -0.8], [1.2, -0.8], [-1.2, 0.8], [1.2, 0.8]]) this.box(g, 0.1, 2.3, 0.1, M.beam, x + sx, y, z + sz);
      this.box(g, 2.8, 0.08, 2, rr() < 0.5 ? M.darkGreen : M.cloth[2], x, y + 2.3, z, yaw, { rx: 0.15 }); this.box(g, 2.2, 0.85, 0.8, M.wood, x, y, z + (yaw ? -0.4 : 0.4), 0, { solid: true });
      for (let k = 0; k < 4; k++) this.mesh(g, new THREE.SphereGeometry(0.13, 8, 6), [M.gold, M.cloth[2], M.cloth[0], M.wood][k], x - 0.7 + k * 0.45, y + 0.98, z + (yaw ? -0.4 : 0.4)); }
    // the training yard (north-east inside the walls): sand, stone pillars to break, boulders
    { const [x, z] = [cx + 14, cz - 24], y = this.gy(x, z); this.box(g, 14, 0.12, 10, M.sandstone, x, y - 0.05, z, 0, { tile: 3 });
      for (let k = 0; k < 4; k++) this.cyl(g, 0.45, 0.55, 1.4 + k * 0.4, M.quarry, x - 5 + k * 3.2, y, z - 3, 8, { solid: true });
      for (let k = 0; k < 3; k++) { const s = 0.7 + rr() * 0.6, m = this.mesh(g, new THREE.DodecahedronGeometry(s, 0), M.quarry, x - 3 + k * 3, y + s * 0.7, z + 2.5, rr() * 6); this.col.addCircle(x - 3 + k * 3, z + 2.5, s, y, y + s * 1.6, 'rock'); } }
    // the palace (west): three tiers of green roofs, gold ridges, columns, a broad stair
    { const px = cx - 24, pz = cz, y0 = this.gy(px, pz) - 0.4;
      this.box(g, 18, 2.2, 22, M.sandstone, px, y0, pz, 0, { solid: true, tile: 2.4 });
      for (let s = 0; s < 6; s++) this.box(g, 1.2 + 0.0, 0.37, 9, M.sandstone, px + 9.6 + (5 - s) * 0.5, y0 + s * 0.37, pz, 0, { tile: 1.5 });
      const T = y0 + 2.2;
      this.box(g, 13, 6.5, 16, M.sandPlaster, px - 1, T, pz, 0, { solid: true, tile: 2.4 });
      const r1 = this.mesh(g, new THREE.ConeGeometry(12.5, 4.5, 4), M.greenRoof, px - 1, T + 6.5 + 2.25, pz, Math.PI / 4); r1.scale.set(0.82, 1, 1.05);
      this.box(g, 8, 4, 10, M.sandPlaster, px - 1, T + 8.2, pz, 0, { tile: 2.4 });
      const r2 = this.mesh(g, new THREE.ConeGeometry(8, 3.5, 4), M.greenRoof, px - 1, T + 12.2 + 1.75, pz, Math.PI / 4); r2.scale.set(0.82, 1, 1.05);
      this.box(g, 4, 2.8, 5, M.sandPlaster, px - 1, T + 13.3, pz, 0, { tile: 2 });
      this.mesh(g, new THREE.ConeGeometry(4.2, 3.2, 4), M.greenRoof, px - 1, T + 16.1 + 1.6, pz, Math.PI / 4);
      this.mesh(g, new THREE.SphereGeometry(0.45, 12, 8), M.gold, px - 1, T + 19.5, pz);
      for (let k = 0; k < 6; k++) this.cyl(g, 0.45, 0.5, 6.5, M.sandstone, px + 6.2, T, pz - 7 + k * 2.8, 12, { solid: true });
      this.box(g, 0.6, 0.5, 16.5, M.gold, px + 6.2, T + 6.5, pz, 0);
      this.box(g, 0.2, 3.2, 2.4, M.beam, px + 5.45, T, pz, 0);
      for (const s of [-1, 1]) this.banner(px + 8.5, pz + s * 5.5, T, M.darkGreen, 7, 1.3, 3.6); }
    this.done(g);
    // the quarry outside the walls (north-west): terraces cut into stone, blocks, a wooden crane
    { const g2 = this.group(), qx = cx - 30, qz = cz - 62, y0 = this.gy(qx, qz);
      for (let s = 0; s < 4; s++) this.box(g2, 22 - s * 4, 2.5, 4, M.quarry, qx, y0 - 1 + s * 2.5, qz - s * 4, 0, { solid: true, tile: 3 });
      for (let k = 0; k < 8; k++) { const x = qx - 9 + rr() * 18, z = qz + 4 + rr() * 6, s = 0.6 + rr() * 0.6; this.box(g2, s * 1.6, s, s, M.quarry, x, this.gy(x, z), z, rr() * 3, { solid: true, tile: 1 }); }
      this.box(g2, 0.35, 9, 0.35, M.beam, qx + 6, y0, qz + 5); this.box(g2, 7, 0.3, 0.3, M.beam, qx + 3.5, y0 + 8.6, qz + 5); this.cyl(g2, 0.02, 0.02, 4, M.iron, qx + 0.5, y0 + 4.6, qz + 5, 4);
      this.done(g2); }
    this.earthSpots = { gate: V(cx + half + 6, base, cz), market: V(cx, base, cz), palace: V(cx - 12, base, cz) };
  }

  // ================= Cinderhold, the fortress of the Cinder Throne =================
  _fire() {
    const C = PLACES.fire, M = this.M, g = this.group(), cx = C.x, cz = C.z, base = this.gy(cx, cz), rr = mulberry32(41);
    this.list.fire = { c: V(cx, base, cz), r: C.r };
    // Cinderhold is a great walled city of the Cinder Throne: an octagonal curtain of basalt 26 m high with spiked
    // battlements and red-roofed towers, gates to the west (the lake road) and the east (the pass to the Fire lands),
    // an avenue of braziers to the palace, forges, barracks, and a whole city of red-roofed houses inside
    const R = C.r * 0.9, H = 26, TH = 4.5;
    const gateA = [Math.PI, 0];   // west and east
    const isGateSide = (a) => gateA.some((ga) => Math.abs(Math.atan2(Math.sin(a - ga), Math.cos(a - ga))) < 0.3);
    for (let i = 0; i < 8; i++) {
      const a0 = (i / 8) * Math.PI * 2 + Math.PI / 8, a1 = ((i + 1) / 8) * Math.PI * 2 + Math.PI / 8;
      const x0 = cx + Math.cos(a0) * R, z0 = cz + Math.sin(a0) * R, x1 = cx + Math.cos(a1) * R, z1 = cz + Math.sin(a1) * R;
      const midA = (a0 + a1) / 2, gate = isGateSide(midA);
      const len = Math.hypot(x1 - x0, z1 - z0), yaw = Math.atan2(x1 - x0, z1 - z0) + Math.PI / 2, n = 9;
      for (let k = 0; k < n; k++) {
        if (gate && k === 4) continue;
        const t = (k + 0.5) / n, x = x0 + (x1 - x0) * t, z = z0 + (z1 - z0) * t, y = this.gy(x, z) - 2, l = len / n + 0.4;
        this.box(g, l, H + 2, TH, M.basalt, x, y, z, yaw, { solid: true, tag: 'firewall', tile: 3 });
        this.box(g, l, 1.2, TH + 1.2, M.basalt, x, y + H + 2, z, yaw, { tile: 2 });   // the parapet lip
        for (let s2 = 0; s2 < 4; s2++) { const o = -l / 2 + (s2 + 0.5) * l / 4; this.mesh(g, new THREE.ConeGeometry(0.9, 3, 4), M.basalt, x + Math.cos(yaw) * o, y + H + 4.6, z - Math.sin(yaw) * o, yaw + Math.PI / 4); }
        if (k % 3 === 1) { const ox = x - Math.sin(yaw) * (TH / 2 + 0.06), oz = z - Math.cos(yaw) * (TH / 2 + 0.06); this.box(g, 3.2, 9, 0.12, M.redCloth, ox, y + H - 9.5, oz, yaw, { shadow: false }); }   // long red banners hung down the outer face
      }
      // the corner towers
      const tx = x0, tz = z0, ty = this.gy(tx, tz) - 2; this.cyl(g, 8.5, 9.5, H + 14, M.basalt, tx, ty, tz, 10, { solid: true, tile: 3 });
      this.cyl(g, 9.6, 9.6, 1.4, M.blackIron, tx, ty + H + 14, tz, 10);
      this.mesh(g, new THREE.ConeGeometry(11, 12, 8), M.redRoof, tx, ty + H + 15.4 + 6, tz); this.mesh(g, new THREE.ConeGeometry(0.6, 5, 6), M.gold, tx, ty + H + 30, tz);
      this.banner(tx, tz, ty + H + 15.4, M.redCloth, 9, 2.2, 5, M.blackIron);
      // a tower in the middle of every side without a gate
      if (!gate) { const mx = (x0 + x1) / 2, mz = (z0 + z1) / 2, my = this.gy(mx, mz) - 2; this.cyl(g, 6, 6.8, H + 8, M.basalt, mx, my, mz, 8, { solid: true, tile: 3 }); this.mesh(g, new THREE.ConeGeometry(7.8, 8, 8), M.redRoof, mx, my + H + 12, mz); }
    }
    // the gatehouses: two great towers, a bridge of stone over the way, iron doors flung open, braziers
    for (const ga of gateA) {
      const dx = Math.cos(ga), dz = Math.sin(ga), gx = cx + dx * R * Math.cos(Math.PI / 8), gz = cz + dz * R * Math.cos(Math.PI / 8), y = this.gy(gx, gz) - 2, yaw = Math.atan2(dx, dz) + Math.PI / 2;
      for (const sd of [-1, 1]) { const px = gx - dz * sd * 9.5, pz = gz + dx * sd * 9.5;
        this.box(g, 9, H + 12, 9, M.basalt, px, y, pz, yaw, { solid: true, tile: 3 }); this.mesh(g, new THREE.ConeGeometry(8, 9, 4), M.redRoof, px, y + H + 16.5, pz, yaw + Math.PI / 4);
        this.box(g, 0.5, 13, 5, M.blackIron, gx + dx * 3 - dz * sd * 4.2, y + 2, gz + dz * 3 + dx * sd * 4.2, yaw + sd * 1.0, { tile: 1 });
        this._brazier(g, gx + dx * 9 - dz * sd * 7, gz + dz * 9 + dx * sd * 7); }
      this.box(g, 10, 7, 28, M.basalt, gx, y + H - 3, gz, yaw + Math.PI / 2, { tile: 3 });
      this.box(g, 6, 0.3, 4, M.gold, gx + dx * 5.2, y + H - 1, gz + dz * 5.2, yaw + Math.PI / 2, { shadow: false });
    }
    // the palace of the Throne: stepped basalt terraces, red roofs with sharp upswept corners, a gold flame on top
    const S2 = 2.2, kx = cx + 34, kz = cz;
    { const y0 = this.gy(kx, kz) - 0.4;
      this.box(g, 22 * S2, 3 * S2, 22 * S2, M.basalt, kx, y0, kz, 0, { solid: true, tile: 3 });
      for (let s2 = 0; s2 < 14; s2++) this.box(g, 0.9, 0.47, 16, M.basalt, kx - 11 * S2 - 0.45 - (13 - s2) * 0.9, y0 + s2 * 0.47, kz, 0, { tile: 1.5 });
      const T = y0 + 3 * S2;
      this.box(g, 13 * S2, 8 * S2, 13 * S2, M.basalt, kx, T, kz, 0, { solid: true, tile: 3 });
      for (let k = 0; k < 4; k++) for (let j = 0; j < 5; j++) { const a = k * Math.PI / 2, o = (-2 + j) * 5; this.box(g, 1.6, 3.4, 0.1, M.glowWin, kx + Math.sin(a) * (6.5 * S2 + 0.06) + Math.cos(a) * o, T + 9, kz + Math.cos(a) * (6.5 * S2 + 0.06) - Math.sin(a) * o, a, { shadow: false }); }
      const tier = (w, y, h) => { this.mesh(g, new THREE.ConeGeometry(w * 0.78, h, 4), M.redRoof, kx, y + h / 2, kz, Math.PI / 4); for (let k = 0; k < 4; k++) { const a = Math.PI / 4 + k * Math.PI / 2; this.mesh(g, new THREE.ConeGeometry(0.7, 4.5, 4), M.redRoof, kx + Math.sin(a) * w * 0.55, y + 1.2, kz + Math.cos(a) * w * 0.55, 0, Math.cos(a) * 0.9, -Math.sin(a) * 0.9); } };
      tier(15 * S2, T + 8 * S2, 3.6 * S2); this.box(g, 8 * S2, 5 * S2, 8 * S2, M.basalt, kx, T + 10 * S2, kz, 0, { tile: 3 }); tier(10.5 * S2, T + 15 * S2, 3.2 * S2);
      this.box(g, 4 * S2, 3 * S2, 4 * S2, M.basalt, kx, T + 17.5 * S2, kz, 0, { tile: 2 }); tier(6 * S2, T + 20.5 * S2, 3.8 * S2);
      this.mesh(g, new THREE.ConeGeometry(1.1, 6.5, 6), M.gold, kx, T + 25.5 * S2, kz);
      this.box(g, 0.4, 8, 6, M.blackIron, kx - 6.5 * S2 - 0.2, T, kz, 0);
      for (const sd of [-1, 1]) this.banner(kx - 6.5 * S2 - 4, kz + sd * 7, T, M.redCloth, 12, 2.4, 7, M.blackIron);
      this.keepDoor = V(kx - 6.5 * S2 - 3, T, kz); }
    // the avenue from the west gate to the palace: braziers and red banners on both sides
    for (let x = cx - R + 16; x < kx - 11 * S2 - 16; x += 16) for (const sd of [-1, 1]) { this._brazier(g, x, cz + sd * 9); if ((x | 0) % 32 < 16) this.banner(x, cz + sd * 11, this.gy(x, cz + sd * 11), M.redCloth, 8, 1.6, 4, M.blackIron); }
    for (let x = kx + 11 * S2 + 14; x < cx + R - 14; x += 16) for (const sd of [-1, 1]) this._brazier(g, x, cz + sd * 9);
    // forges with tall chimneys (smoke, glowing doors), barracks
    for (const [lx, lz, yaw] of [[-30, -55, 0], [-30, 55, Math.PI], [70, -70, 0.3], [-80, -40, 0], [-80, 40, Math.PI]]) { const [x, z] = [cx + lx, cz + lz], y = this.gy(x, z) - 0.3;
      this.box(g, 13, 7, 10, M.basalt, x, y, z, yaw, { solid: true, tile: 2.5 }); const r = this.mesh(g, new THREE.ConeGeometry(9.5, 3.6, 4), M.redRoof, x, y + 8.8, z, yaw + Math.PI / 4); r.scale.set(1, 1, 0.8);
      const [chx, chz] = loc(x, z, yaw, 4.5, -3); this.cyl(g, 1.2, 1.5, 22, M.basalt, chx, y, chz, 10, { solid: true, tile: 2 }); this.smokes.push(V(chx, y + 22.5, chz)); this.fires.push({ p: V(chx, y + 22.3, chz), small: true, chimney: true });
      const [dx, dz] = loc(x, z, yaw, 0, 5.02); this.box(g, 3, 3.6, 0.1, M.glowWin, dx, y, dz, yaw, { shadow: false }); }
    const occupied = [[kx, kz, 11 * S2 + 22], [cx - 30, cz - 55, 14], [cx - 30, cz + 55, 14], [cx + 70, cz - 70, 14], [cx - 80, cz - 40, 14], [cx - 80, cz + 40, 14]];
    // the city: streets of red-roofed houses, some of two storeys with a second roof (pagoda style)
    { let n = 0; const step = 15;
      for (let gx = -R + 10; gx <= R - 10; gx += step) for (let gz = -R + 10; gz <= R - 10; gz += step) {
        const x = cx + gx + (rr() - 0.5) * 3, z = cz + gz + (rr() - 0.5) * 3, d = Math.hypot(x - cx, z - cz);
        if (d > R - 14 || Math.abs(z - cz) < 15 || rr() < 0.14) continue;                     // inside the walls, off the avenue
        if (occupied.some(([ox, oz, rad]) => Math.hypot(x - ox, z - oz) < rad)) continue;
        const yaw = (Math.abs(gx) > Math.abs(gz) ? 0 : Math.PI / 2) + (rr() < 0.5 ? 0 : Math.PI), w = 7 + rr() * 3, dd = 6 + rr() * 2.5, h = 4.5 + rr() * 2.5, y = this.gy(x, z) - 0.3;
        this.box(g, w, h, dd, rr() < 0.55 ? M.ochre : M.basalt, x, y, z, yaw, { solid: true, tile: 2.5 });
        const roof = this.mesh(g, new THREE.ConeGeometry(Math.max(w, dd) * 0.8, 2.6, 4), M.redRoof, x, y + h + 1.3, z, yaw + Math.PI / 4); roof.scale.set(w / Math.max(w, dd), 1, dd / Math.max(w, dd));
        if (rr() < 0.3) { this.box(g, w * 0.6, 3, dd * 0.6, M.ochre, x, y + h + 1.2, z, yaw, { tile: 2 }); const r2 = this.mesh(g, new THREE.ConeGeometry(Math.max(w, dd) * 0.55, 2.2, 4), M.redRoof, x, y + h + 5.3, z, yaw + Math.PI / 4); r2.scale.copy(roof.scale); }
        const [wx, wz] = loc(x, z, yaw, 0, dd / 2 + 0.06); this.box(g, 1.2, 1.4, 0.1, M.glowWin, wx, y + 1.6, wz, yaw, { shadow: false });
        n++;
      }
      this.fireHouses = n; }
    for (const [lx, lz] of [[-2, -8], [-2, 8], [-20, 0]]) this._brazier(g, cx + lx, cz + lz);
    this.done(g);
    // the war dock on the lake's east shore and the iron ship of the Throne
    { const Lk = PLACES.lake, dir = V(cx - Lk.x, 0, cz - Lk.z).normalize(); let shore = null;
      for (let r = 40; r < 160; r++) { const x = Lk.x + dir.x * r, z = Lk.z + dir.z * r; if (this.gy(x, z) > 0.4) { shore = V(x, 0, z); break; } }
      shore ||= V(Lk.x + dir.x * 95, 0, Lk.z + dir.z * 95);
      const g2 = this.group(), yaw = Math.atan2(-dir.x, -dir.z);
      for (let k = -4; k < 22; k += 2) { const x = shore.x - dir.x * k, z = shore.z - dir.z * k; this.box(g2, 3.4, 0.4, 2.1, M.basalt, x, 0.7, z, yaw, { tile: 1.5 }); if (k % 4 === 0) for (const s of [-1, 1]) this.cyl(g2, 0.2, 0.22, 4, M.blackIron, x + Math.cos(yaw) * s * 1.6, -2.9, z - Math.sin(yaw) * s * 1.6, 6); }
      this.col.addBox(shore.x - dir.x * 9, shore.z - dir.z * 9, 1.7, 14, yaw, -3, 1.1, 'pier');
      this.done(g2);
      const ship = new THREE.Group(), side = V(Math.cos(yaw), 0, -Math.sin(yaw));
      const hg = hullGeometry({ L: 33, B: 5.4, D: 3.1, draft: 1.4, sheer: 0.7, stern: 0.72, flare: 0.1, round: 0.5, bilge: 2.6, ring: 12, stations: 30, boot: new THREE.Color(0x7a1a12), above: new THREE.Color(0xffffff), below: new THREE.Color(0x5a3a2a), bootY: 0.1, bootH: 0.3 });
      hg.translate(0, 0, 2.5);
      const hull = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ map: shipTexture('iron'), roughness: 0.6, metalness: 0.45, vertexColors: true, side: THREE.DoubleSide })); ship.add(hull);
      const deck = new THREE.Mesh(deckGeometry(hg, 0, 0.01, 0.975, 1.55), new THREE.MeshStandardMaterial({ map: shipTexture('iDeck'), roughness: 0.85, metalness: 0.3 })); deck.position.z = 2.5; ship.add(deck);
      { const rl = new THREE.Mesh(mergeGeometries(railGeometry(hg, 0.9, 0.04, 0.8, 18, 0.05)), M.blackIron); rl.position.set(0, 0, 2.5); ship.add(rl); }
      const house = new THREE.Mesh(boxGeo(3, 2.4, 4, 1), M.blackIron); house.position.set(0, 2.8, -3); ship.add(house);
      const stack = new THREE.Mesh(cylGeo(0.55, 0.65, 4.5, 10, 1), M.blackIron); stack.position.set(0, 5.2, -3.6); ship.add(stack);
      const band = new THREE.Mesh(new THREE.TorusGeometry(0.62, 0.1, 6, 16), M.redCloth); band.rotation.x = Math.PI / 2; band.position.set(0, 6.4, -3.6); ship.add(band);
      ship.traverse((o) => { if (o.isMesh) { o.castShadow = true; o.receiveShadow = true; } });
      ship.position.copy(shore).addScaledVector(dir, -14).addScaledVector(side, 6); ship.rotation.y = yaw; this.scene.add(ship);
      this.boats.push({ o: ship, y: 0.2, ph: 4, big: true }); this.smokes.push(ship.position.clone().add(V(0, 7.6, 0)).addScaledVector(dir, 3.6)); this.fireDock = shore.clone().addScaledVector(dir, 4); }
    this.fireSpots = { gate: V(cx - R + 10, base, cz), court: V(kx - 11 * S2 - 22, base, cz), keep: this.keepDoor };
  }
  _brazier(g, x, z) { const y = this.gy(x, z), M = this.M; this.cyl(g, 0.12, 0.2, 1.2, M.blackIron, x, y, z, 6, { solid: true }); this.mesh(g, new THREE.CylinderGeometry(0.55, 0.3, 0.45, 10), M.blackIron, x, y + 1.4, z); this.mesh(g, new THREE.SphereGeometry(0.4, 10, 6, 0, Math.PI * 2, 0, Math.PI / 2), M.ember, x, y + 1.55, z, 0, 0, 0, false); this.fires.push({ p: V(x, y + 1.7, z) }); }
  // Mount Ashfall: the glow in the crater, a column of smoke
  _volcano() {
    const Vo = PLACES.volcano, y = this.T.heightAt(Vo.x, Vo.z), M = this.M;
    const lava = new THREE.Mesh(new THREE.CircleGeometry(14, 28), M.lava); lava.rotation.x = -Math.PI / 2; lava.position.set(Vo.x, y + 1.2, Vo.z); this.scene.add(lava);
    this.volcanoTop = V(Vo.x, y + 8, Vo.z);
    const l = new THREE.PointLight(0xff5a20, 0, 120, 1.6); l.position.set(Vo.x, y + 18, Vo.z); this.scene.add(l); this.volcanoLight = l;
  }

  // ---------------- eras: the regions as they were a hundred years ago ----------------
  // a small Sky Sanctum on a mountain peak: a round stone platform, a white tower with a slate-blue roof, two prayer
  // halls, a gate arch, saffron banners and wind chimes; long empty (the Sky Orders are gone), clouds all around it
  _skyTemple(key, face) {
    const A = PLACES[key], M = this.M, g = this.group(), cx = A.x, cz = A.z, T = A.top, K = A.r / 15;
    const plaster = M.plaster, stone = M.stone, roof = M.roofBlue || M.roof;
    const saffron = new THREE.MeshStandardMaterial({ color: 0xe8901c, roughness: 0.9, side: THREE.DoubleSide });
    // it floats: a stone rim on an island of rock hanging in the air, nothing under it
    this.cyl(g, A.r + 0.6, A.r - 0.6, 3, stone, cx, T - 2.6, cz, 36, { tile: 3 });
    this.col.addCircle(cx, cz, A.r + 0.4, T - 22, T + 0.4, 'sanctum');
    floatingRock(this.scene, this.T.tx, cx, cz, T - 2.5, A.r, 30, key.length + face * 3);
    this.cyl(g, A.r - 4, A.r - 3.6, 0.5, stone, cx, T, cz, 32, { tile: 3, solid: true });
    // a raised inner terrace and the great tower of the winds
    this.cyl(g, 8.5 * K * 0.8, 9 * K * 0.8, 0.5, stone, cx, T + 0.5, cz, 28, { tile: 3, solid: true });
    const TH = 22, TR = 3.6;
    this.cyl(g, TR, TR + 0.5, TH, plaster, cx, T + 1, cz, 20, { solid: true });
    for (const h of [6, 12, 17]) this.cyl(g, TR + 0.35, TR + 0.35, 0.35, stone, cx, T + 1 + h, cz, 20);
    this.cyl(g, TR + 1.6, TR + 1.6, 0.6, stone, cx, T + 1 + TH, cz, 20);
    this.mesh(g, new THREE.ConeGeometry(TR + 2.4, 8, 20), roof, cx, T + 1 + TH + 4.6, cz);
    this.cyl(g, 0.1, 0.14, 3.5, M.gold, cx, T + 1 + TH + 8.4, cz, 6);
    this.mesh(g, new THREE.SphereGeometry(0.6, 12, 8), M.gold, cx, T + 1 + TH + 10.4, cz);
    this.box(g, 1.8, 3.2, 0.3, M.dark || M.beam, cx + Math.sin(face) * (TR + 0.45), T + 1, cz + Math.cos(face) * (TR + 0.45), face);
    // four prayer halls around the tower, and four slender towers between them
    for (let i = 0; i < 4; i++) {
      const a = face + Math.PI / 4 + i * Math.PI / 2, hx = cx + Math.sin(a) * 12 * K * 0.85, hz = cz + Math.cos(a) * 12 * K * 0.85;
      this.box(g, 7, 4.6, 5.5, plaster, hx, T + 0.5, hz, a, { solid: true });
      this.box(g, 7.4, 0.4, 5.9, stone, hx, T + 5.1, hz, a);
      this.mesh(g, new THREE.ConeGeometry(5.6, 3.4, 4), roof, hx, T + 7.2, hz, a + Math.PI / 4);
      const b2 = a + Math.PI / 4, tx = cx + Math.sin(b2) * (A.r - 6), tz = cz + Math.cos(b2) * (A.r - 6);
      if (Math.abs(Math.atan2(Math.sin(b2 - face), Math.cos(b2 - face))) < 0.4) continue;
      this.cyl(g, 1.3, 1.5, 12, plaster, tx, T + 0.5, tz, 12, { solid: true });
      this.mesh(g, new THREE.ConeGeometry(2.2, 4, 12), roof, tx, T + 14.5, tz);
      this.banner(tx + 1.8 * Math.sin(b2), tz + 1.8 * Math.cos(b2), T + 0.5, saffron, 9, 1.0, 3.6);
    }
    // the gate arch at the edge, and the banners
    { const gx = cx + Math.sin(face) * (A.r - 2), gz = cz + Math.cos(face) * (A.r - 2), sx = Math.cos(face), sz = -Math.sin(face);
      for (const s of [-1, 1]) this.box(g, 1, 7, 1, stone, gx + sx * s * 3, T + 0.5, gz + sz * s * 3, face);
      this.box(g, 8, 1, 1.4, roof, gx, T + 7.5, gz, face);
      for (const s of [-1, 1]) this.banner(gx + sx * s * 4.8, gz + sz * s * 4.8, T + 0.5, saffron, 8, 1.1, 3.4); }
    // a low wall of posts around the rim
    const NP = Math.round(28 * K);
    for (let i = 0; i < NP; i++) { const a = (i / NP) * Math.PI * 2; if (Math.abs(Math.atan2(Math.sin(a - face), Math.cos(a - face))) < 0.25) continue; this.box(g, 0.3, 0.9, 0.3, stone, cx + Math.sin(a) * (A.r - 3.8), T + 0.5, cz + Math.cos(a) * (A.r - 3.8)); }
    this.done(g);
    cloudBank(this.scene, cx, cz, 30 * K, 85 * K, T - 40, T - 10, 26, key.length * 7 + face * 10);
  }
  setEra(past) {
    this.past = past;
    for (const m of this.eraSwap.present) m.visible = !past; for (const m of this.eraSwap.past) m.visible = past;
    for (const id in this.people) this.people[id].setOffstage?.(past);
    for (const s of this.garrison) if (s.char) s.char.root.visible = !past;
  }
  // ---------------- people ----------------
  async _spawnRegion(key) {
    if (this.spawned[key] || this.spawning[key]) return; this.spawning[key] = true;
    const g = this.game;
    for (const o of REGION_CAST.filter((c) => c.region === key)) {
      try {
        const A0 = ATTIRE[o.attire[0]][o.attire[1]];
        const c = await g.humans.make(o.head, o.body, { height: o.height, cape: A0.cape, capeLen: A0.capeLen });
        dress(c, ...o.attire);
        if (o.young) c.youthful(o.young); if (o.broaden) c.broaden(o.broaden);
        if (g.state.phase === 'playing') await g.presend(c, g.player.pos);   // (his pictures and parts a few a frame, not all in one)
        c.addTo(g.scene);
        let x, z, yaw = o.yaw || 0;
        if (o.dock && this.fireDock) { x = this.fireDock.x + 2; z = this.fireDock.z + 2; yaw = 1.2; }
        else { const R = PLACES[key]; x = R.x + o.lx; z = R.z + o.lz; if (key === 'south') { const Lk = PLACES.lake, f = (R.faceSea ? 0 : Math.atan2(Lk.x - R.x, Lk.z - R.z)) + Math.PI; [x, z] = loc(R.x, R.z, f, o.lx, o.lz); } }
        const npc = new NPC(g, c, { ...o, x, z, yaw, stay: !o.wander, calm: o.guard ? 'story' : true, greet: o.greet });
        g.npcs.push(npc); g.npcById[o.id] = npc; this.people[o.id] = npc;
        if (this.past) npc.setOffstage(true);
      } catch (e) { console.warn('region cast', o.id, e); }
      await new Promise((r) => setTimeout(r, 30));
    }
    this.spawned[key] = true; this.spawning[key] = false;
    if (key === 'fire') this._garrison();
  }
  // the garrison of Cinderhold: soldiers by rank, an officer, and the commander at the keep
  async _garrison() {
    const g = this.game, S = this.fireSpots; if (this.past || this.garrison.some((s) => s.alive)) return;
    const ranks = [['soldier', S.gate.clone().add(V(4, 0, -5))], ['soldier', S.gate.clone().add(V(4, 0, 5))], ['soldier', S.gate.clone().add(V(40, 0, -6))], ['soldier', S.gate.clone().add(V(40, 0, 6))], ['officer', S.court.clone().add(V(-4, 0, 0))], ['soldier', S.court.clone().add(V(0, 0, 8))], ['soldier', S.court.clone().add(V(0, 0, -8))], ['leader', S.keep.clone().add(V(-2, 0, 0))]];
    for (const [role, p] of ranks) {
      try {
        const s = await Soldier.create(g, p, { tag: 'garrison', hp: role === 'leader' ? 320 : role === 'officer' ? 150 : 80, dmg: role === 'leader' ? 14 : 9, yaw: -Math.PI / 2, cape: role === 'soldier' ? undefined : 0x140806, capeLen: 1.3 });
        dress(s.char, 'fire', role); s.rank = role; s.home = p.clone(); s.coins = role === 'leader' ? 30 : role === 'officer' ? 12 : 5;
        g.enemies.push(s); this.garrison.push(s);
      } catch (e) { console.warn('garrison', e); }
    }
  }
  talk(npc) {
    const g = this.game, id = npc.id, Q = g.quests;
    if (!this.people[id]) return false;
    if (id === 'ulla') { if (Q.is('n_drifts', 1)) return g.talkTo('ulla', 'ulla_drifts_done', () => Q.advance('n_drifts')), true; return g.talkTo('ulla', 'ulla_shop'), true; }
    if (id === 'wenna') { if (Q.is('s_crates', 1)) return g.talkTo('wenna', 'wenna_crates_done', () => Q.advance('s_crates')), true; return g.talkTo('wenna', 'wenna_hello'), true; }
    if (id === 'hesk') return g.talkTo('hesk', 'hesk_shop'), true;
    const map = { tovan: 'tovan_hello', nala: 'nala_hello', kesh: 'kesh_hello', piko: 'piko_hello', dov: 'dov_shop', kai: 'kai_hello', haldren: 'haldren_hello', borga: 'borga_hello', sera: 'sera_hello', sguard1: 'guard_hello_s', sguard2: 'guard_hello_s', nesa: 'nesa_hello', tiko: 'tiko_hello', arno: 'arno_hello', eguard1: 'guard_hello', eguard2: 'guard_hello' };
    if (map[id] === 'guard_hello_s') { g.talkTo(id, { ...REGION_DIALOGUES.sguard_hello, focus: id, nodes: { a: { ...REGION_DIALOGUES.sguard_hello.nodes.a, who: id } } }); return true; }
    if (map[id]) { const d = map[id] === 'guard_hello' ? { ...REGION_DIALOGUES.guard_hello, focus: id, nodes: { a: { ...REGION_DIALOGUES.guard_hello.nodes.a, who: id } } } : map[id]; g.talkTo(id, d); return true; }
    return false;
  }
  // ---- side-quest props: snowdrifts (blown away with air) and floating crates ----
  drifts(on) {
    const g = this.game;
    if (!this._drifts) {
      this._drifts = [0, 3, 5].map((i) => { const d = this.northDoors[i], y = this.gy(d.x, d.z); const m = new THREE.Mesh(new THREE.SphereGeometry(1, 14, 8), this.M.snow); m.scale.set(1.6, 1.1, 1.3); m.position.set(d.x, y + 0.3, d.z); m.castShadow = true; m.receiveShadow = true; g.scene.add(m);
        const t = { m, i, pos: m.position, center: m.position.clone().setY(y + 0.8), radius: 1.6, alive: true, team: 'prop', hit: (dmg, el) => { if (!t.m.visible || !g.quests.is('n_drifts', 0)) return; if (el === 'air' || el === 'fire') this._blowDrift(t); } }; return t; });
    }
    for (const t of this._drifts) { t.m.visible = on && !g.flag('drift' + t.i); t.alive = t.m.visible; }
  }
  _blowDrift(t) {
    const g = this.game; g.flag('drift' + t.i, 1); t.m.visible = false; t.alive = false; g.audio.play('airBlast', t.pos);
    g.particles.emit({ pos: t.pos.clone(), count: 70, radius: 1.4, spread: 0.6, vel: V(0, 2.5, 0), radial: 5, life: [0.6, 1.6], size: [0.3, 1.1], color: 0xffffff, alpha: [0.85, 0], sprite: 'smoke', drag: 1.5 });
    g.quests.event('interact', { id: 'drift' });
  }
  nextDrift() { const p = this.game.player.pos; let best = null, bd = 1e9; for (const t of this._drifts || []) if (t.m.visible) { const d = t.pos.distanceTo(p); if (d < bd) { bd = d; best = t.pos; } } return best; }
  crates(on) {
    const g = this.game;
    if (!this._crates) {
      const { shore, toLake, side } = this.southShore;
      this._crates = [[8, -14], [14, 12], [4, 22]].map(([a, b], i) => { const p = shore.clone().addScaledVector(toLake, a).addScaledVector(side, b); const m = new THREE.Mesh(boxGeo(0.8, 0.8, 0.8, 0.8), this.M.wood); m.position.set(p.x, 0.15, p.z); m.castShadow = true; g.scene.add(m); return { m, i, pos: m.position }; });
    }
    for (const c of this._crates) c.m.visible = on && !g.flag('crate' + c.i);
  }
  nextCrate() { const p = this.game.player.pos; let best = null, bd = 1e9; for (const c of this._crates || []) if (c.m.visible) { const d = c.pos.distanceTo(p); if (d < bd) { bd = d; best = c.pos; } } return best; }
  interact(p) {
    const g = this.game, Q = g.quests;
    if (Q.is('s_crates', 0)) for (const c of this._crates || []) if (c.m.visible && Math.hypot(c.pos.x - p.x, c.pos.z - p.z) < 2.6) return { label: 'אסוף/אספי ארגז אספקה', act: () => { g.flag('crate' + c.i, 1); c.m.visible = false; g.audio.play('splash', c.pos); Q.event('interact', { id: 'crate' }); } };
    return null;
  }
  targets() { return (this._drifts || []).filter((t) => t.m.visible); }
  // which region the player is in (for the music and the "you enter…" banner)
  regionAt(p) { for (const k of ['north', 'south', 'earth', 'fire']) { const R = PLACES[k]; if (Math.hypot(p.x - R.x, p.z - R.z) < R.r + 22) return k; } return null; }
  // ---------------- every frame ----------------
  _gateSolid(on) { const G = this.southGate; if (!G || G.solidOn === on) return; G.solidOn = on; for (const L of G.leaves) on ? this.col.addDynamic(L.solid) : this.col.removeDynamic(L.solid); }
  // the south gate: opens when the hero (or the siblings, or a scene) comes near, closes again behind them
  _gate(dt) {
    const G = this.southGate, g = this.game; if (!G) return;
    const near = (q) => q && Math.hypot(q.x - G.pos.x, q.z - G.pos.z) < 15;
    const want = near(g.player?.pos) || near(g.companion?.pos) || near(g.companion2?.pos) || !!g.cinema?.active && near(g.camera.position) || this.gateHeld ? 1 : 0;
    if (want !== G.want) { G.want = want; G.hold = want ? 0 : 1.2; if (Math.hypot(g.player.pos.x - G.pos.x, g.player.pos.z - G.pos.z) < 80) g.audio.play(want ? 'gateOpen' : 'gateClose', G.pos); }
    if (!want && (G.hold -= dt) > 0) return;
    const sp = want ? 0.45 : 0.55, prev = G.k; G.k = Math.max(0, Math.min(1, G.k + (want ? dt : -dt) * sp));
    if (G.k === prev) return;
    const e = G.k * G.k * (3 - 2 * G.k);
    for (const L of G.leaves) L.piv.rotation.y = G.yaw - L.s * e * 1.75;   // swinging inward
    this._gateSolid(G.k < 0.25);
    if (!want && G.k === 0 && prev > 0) { g.audio.play('gateThud', G.pos); g.cam && Math.hypot(g.player.pos.x - G.pos.x, g.player.pos.z - G.pos.z) < 20 && (g.cam.shake = Math.max(g.cam.shake, 0.12)); }
  }
  update(dt, t) {
    const g = this.game, pl = g.player; if (!pl) return;
    this._gate(dt);
    updateClouds(dt, g.sky);
    for (const k of []) { const A = PLACES[k]; if (!g.flag('seen_' + k) && !g.cinema?.active && Math.hypot(pl.pos.x - A.x, pl.pos.z - A.z) < A.r + 20) { g.flag('seen_' + k, 1); g.hud.banner(A.short, A.en, 4); g.audio.play('gong', pl.pos, 0.4); } }
    const p = pl.pos;
    // people appear as you approach (bodies load only then)
    if (!this.past) for (const k of ['north', 'south', 'earth', 'fire']) { const R = PLACES[k]; if (!this.spawned[k] && Math.hypot(p.x - R.x, p.z - R.z) < R.r + 150) this._spawnRegion(k); }
    // entering a region: its name, its music
    const reg = g.cinema?.active ? null : this.regionAt(p);
    if (reg !== this.cur) {
      this.cur = reg;
      if (reg && !this.past) { const R = PLACES[reg]; if (!g.flag('seen_' + reg)) { g.flag('seen_' + reg, 1); g.hud.banner(R.short, R.en, 4); } }
      const A = g.audio, story = A.moodName && !['north', 'south', 'earth', 'fire'].includes(A.moodName);
      if (!story) A.setMood(reg && !this.past ? MOOD[reg] : null);
    }
    // the garrison: back to post when you leave, a new watch after a while
    if (this.spawned.fire && !this.past) {
      const d = Math.hypot(p.x - PLACES.fire.x, p.z - PLACES.fire.z);
      for (const s of this.garrison) {
        if (!s.alive && !s.paid) { s.paid = true; if (s.coins && s.hp <= 0) g.inv.add('coin', s.coins); }
        if (s.alive && d > PLACES.fire.r + 60 && s.state === 'hunt') { s.state = 'idle'; s.aggro = false; s.goTo(s.home); }
      }
      if (d > PLACES.fire.r + 200 && this.garrison.length && this.garrison.every((s) => !s.alive)) { for (const s of this.garrison) s.remove?.(); g.enemies = g.enemies.filter((e) => !this.garrison.includes(e)); this.garrison = []; this._garrison(); }
    }
    // banners, boats, fire, smoke, the volcano
    const wind = g.sky?.cur?.wind ?? 0.4;
    for (const b of this.banners) { if (b.c.parent?.position && Math.abs(b.c.parent.position.x - p.x) + Math.abs(b.c.parent.position.z - p.z) > 160) continue; const a = b.geo.attributes.position; for (let i = 0; i < a.count; i++) { const x = b.rest[i * 3], y = b.rest[i * 3 + 1]; a.setZ(i, Math.sin(t * 3.2 + b.ph - y * 1.4 + x * 0.8) * (0.08 + x * 0.12) * (0.6 + wind)); } a.needsUpdate = true; }
    for (const B of this.boats) { B.o.position.y = B.y + Math.sin(t * (B.big ? 0.7 : 1.3) + B.ph) * (B.big ? 0.08 : 0.06); B.o.rotation.z = Math.sin(t * 0.9 + B.ph) * (B.big ? 0.015 : 0.04); }
    this.fxT = (this.fxT || 0) - dt;
    if (this.fxT < 0) {
      this.fxT = 0.12;
      for (const f of this.fires) { if (f.p.distanceTo(p) > 90 || f.chimney) continue; g.particles.emit({ pos: f.p, count: 3, radius: 0.25, spread: 0.2, vel: V(0, 2.2, 0), life: [0.3, 0.7], size: [0.5, 0.1], color: 0xff7a26, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true }); }
      for (const s of this.smokes) { if (s.distanceTo(p) > 260 || Math.random() < 0.5) continue; g.particles.emit({ pos: s, count: 1, radius: 0.3, spread: 0.3, vel: V(wind * 0.8, 1.6, wind * 0.4), life: [3, 5], size: [0.8, 3.2], color: 0x6a625c, alpha: [0.45, 0], sprite: 'smoke', drag: 0.2 }); }
      if (this.volcanoTop && Math.random() < 0.5) g.particles.emit({ pos: this.volcanoTop, count: 1, radius: 6, spread: 0.3, vel: V(wind * 2, 5, wind), life: [8, 12], size: [8, 26], color: 0x4a403a, alpha: [0.5, 0], sprite: 'smoke', drag: 0.05 });
    }
    if (this.volcanoLight) this.volcanoLight.intensity = (1 - (g.sky?.dayFactor ?? 0.5) * 0.7) * (80 + Math.sin(t * 2.3) * 15);
  }
}
