// The saga: the main story told in chapters. This file holds the people who appear in it (the monks of the Windmere
// Sanctum a hundred years ago, the Marshal of the Ashen Host, and the two young travellers of today, Naor and Mira),
// every conversation (English voice, Hebrew subtitles), the quests of Chapter One "The Awakening" (life at the Sanctum,
// the attack and the escape, the ice, a hundred years, the discovery in the north) and Chapter Two, the cinematic
// scenes between them, and the director that sets the world up for each part (which era, who stands where, the time of
// day, the music).
import * as THREE from 'three';
import { PLACES } from '../world/layout.js';
import { NPC, Companion } from '../actors/npc.js';
import { Soldier, fireBolt } from '../actors/soldier.js';
import { CHAPTERS } from './chapters.js';
import { dress } from '../actors/attire.js';
import { hullGeometry, deckGeometry, railGeometry, shipTexture, sailGeometry, wakeFoam } from '../world/shipkit.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { ITEMS } from './quests.js';
import { rand, pick, clamp } from '../core/util.js';
import { Spar } from './spar.js';
import { SAGE, AP_DIALOGUES, AP_QUESTS, AP_SCENES, AvatarPath } from './avatarpath.js';
import { CHIEF, NALA, CH4_DIALOGUES, CH4_QUESTS, CH4_SCENES, Ch4 } from './ch4.js';
import { ELDER, TALIA, CH5_DIALOGUES, CH5_QUESTS, CH5_SCENES, Ch5 } from './ch5.js';
import { BORGA, SERA, JOURNEY_DIALOGUES, JOURNEY_QUESTS, JOURNEY_SCENES, Journey } from './journey.js';

const P = PLACES, S0 = PLACES.sanctum;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
Object.assign(ITEMS, {
  old_map: { he: 'המפה הישנה של המקדש', en: 'The Old Sanctum Map', icon: '🗺️', desc: 'המפה שארין לקח איתו בלילה שבו ברח. ארבע הארצות, כפי שהיו לפני מאה שנה.' },
  sefa_chime: { he: 'פעמון הרוח של ספה', en: "Sefa's Wind Chime", icon: '🎐', desc: 'פעמון הרוח של הזקנה ספה, שנמצא בהריסות המקדש. הוא עדיין מצלצל כשהרוח נוגעת בו.' },
});

// ---------------- the people ----------------
const ROBE = { shirt: 0xe08a1e, pants: 0xf0c040, boots: 0x6e4428 };
export const SAGA_CAST = [
  { id: 'sefa', era: 'past', name: 'הזקנה ספה', nameEn: 'Elder Sefa Windholm', head: 'Female_Adult_06', body: 'Female_Adult_06', height: 1.64, cape: 0xd8701a, capeLen: 1.35, outfit: ROBE,
    voice: { g: 'f', pitch: 0.8, rate: 0.85, idx: 1 } },
  { id: 'oren', era: 'past', name: 'האח אורן', nameEn: 'Brother Oren', head: 'Male_Adult_05', body: 'Male_Adult_05', height: 1.74, bald: true, broaden: 1.3, outfit: { shirt: 0xd4741a, pants: 0xe8b838, boots: 0x6e4428 },
    voice: { g: 'm', pitch: 1.05, rate: 1.12, idx: 4 } },
  { id: 'lio', era: 'past', name: 'האחות ליאו', nameEn: 'Sister Lio', head: 'Female_Adult_02', body: 'Female_Adult_02', height: 1.7, cape: 0xe8901c, capeLen: 0.9, outfit: ROBE,
    voice: { g: 'f', pitch: 1.08, rate: 1.0, idx: 2 } },
  { id: 'pim', era: 'past', name: 'הטירון פים', nameEn: 'Novice Pim', head: 'Male_Adult_04', body: 'Male_Adult_04', height: 1.3, bald: true, young: 1.18, outfit: ROBE,
    voice: { g: 'm', pitch: 1.5, rate: 1.15, idx: 5 } },
  { id: 'monk1', era: 'past', name: 'האח תאל', nameEn: 'Brother Tal', head: 'Male_Adult_14', body: 'Male_Adult_14', height: 1.78, bald: true, outfit: ROBE, idleClip: 'look',
    voice: { g: 'm', pitch: 0.9, rate: 0.95, idx: 6 } },
  { id: 'monk2', era: 'past', name: 'האחות מיי', nameEn: 'Sister Mei', head: 'Female_Adult_09', body: 'Female_Adult_09', height: 1.62, outfit: ROBE,
    voice: { g: 'f', pitch: 0.95, rate: 1.0, idx: 3 } },
  { id: 'varn', era: 'past', name: 'המרשלית איזולדה וארן', nameEn: 'Marshal Ysolde Varn', head: 'Female_Adult_11', body: 'Female_Adult_11', height: 1.76, fair: 0xdcb090, cape: 0x1a0c0a, capeLen: 1.45, outfit: { shirt: 0x5a0e0a, pants: 0x141010, boots: 0x0c0a09 },
    attire: ['fire', 'officer', { shirt: 0x5a0e0a, acc: ['helmFire', 'spikePauldrons', 'belt', 'flameEmblem', 'tag'], tagText: 'אומת האש' }],
    voice: { g: 'f', pitch: 0.7, rate: 0.9, idx: 4 }, offstart: true },
  // novices training in the courtyard (the Sanctum's mornings)
  ...[['Male_Adult_04', 'הטירון בן', 'Novice Ben', 1.42], ['Female_Adult_02', 'הטירונה איה', 'Novice Aya', 1.5], ['Male_Adult_14', 'הטירון סול', 'Novice Sol', 1.55], ['Female_Adult_09', 'הטירונה נוי', 'Novice Noy', 1.48]].map(([av, name, nameEn, height], i) => ({
    id: 'nov' + i, era: 'past', name, nameEn, head: av, body: av, height, bald: i % 2 === 0, young: 1.14, attire: ['air', 'novice'], trainee: true,
    voice: { g: i % 2 ? 'f' : 'm', pitch: 1.35, rate: 1.1, idx: i + 2 } })),
  // Naor (the save keeps his old id): Mira's younger brother, of Corran Bay. Brave, curious, funny; no magic, a sling and a spear, and maps
  { id: 'tam', era: 'present', name: 'נָאוֹר', nameEn: 'Naor of Corran Bay', head: 'Male_Adult_12', body: 'Male_Adult_12', height: 1.68, young: 1.08, attire: ['south', 'hunter', { acc: ['furCollar', 'belt', 'tail', 'bracers'], hair: 0x1a120c, bracer: 0x6a5236 }], fair: 0xc89a74,   // tanned by the sea, but lighter
   
    companion: true, el: 'sling', side: 1.6, voice: { g: 'm', pitch: 1.2, rate: 1.12, idx: 2 },
    barks: {
      combat: [["Sling ready! Point me at something!", 'קלע מוכן! תכוונו אותי למשהו!'], ["I'm not a wielder, but I have excellent aim! …Usually.", 'אני לא כשף, אבל יש לי כיוון מעולה! …בדרך כלל.']],
      lowhp: [["Ow! Ow ow ow. I'm fine. Mostly.", 'איי! איי איי. אני בסדר. בערך.']],
      levelup: [["Whoa! Do that again, I want to draw it!", 'וואו! תעשה את זה שוב, אני רוצה לצייר את זה!']],
      rain: [['Rain! My maps! Everybody protect the maps!', 'גשם! המפות שלי! כולם להגן על המפות!']],
      night: [['Fun fact: I can navigate by the stars. Less fun fact: I always pick the wrong star.', 'עובדה מעניינת: אני יודע לנווט לפי הכוכבים. עובדה פחות מעניינת: אני תמיד בוחר בכוכב הלא נכון.']],
      lake: [['I mapped this whole lake once. Took me a week.', 'מיפיתי פעם את כל האגם הזה. לקח לי שבוע.']],
      falls: [['Silverfall. Height: very. Drop: also very.', 'מפל הכסף. גובה: מאוד. נפילה: גם מאוד.']],
      combo: [['Two elements at once?! My notebook is not ready for this.', 'שני יסודות בבת אחת?! המחברת שלי לא מוכנה לזה.']],
      snow: [['Snow in my boots. Snow in my maps. Snow in places I did not know I had.', 'שלג במגפיים. שלג במפות. שלג במקומות שלא ידעתי שיש לי.']],
    } },
  // Mira: Naor's older sister, the last young water wielder of Corran Bay (the southern Tide-Clan) — wise, brave, stubborn
  { id: 'miraw', era: 'present', name: 'מִירָה', nameEn: 'Mira of Corran Bay', head: 'Female_Adult_07', body: 'Female_Adult_07', height: 1.64, attire: ['south', 'mage', { acc: ['sash', 'braid', 'pendant'], hair: 0x2a1a12 }],
    companion: true, el: 'water', side: -1.6, voice: { g: 'f', pitch: 1.1, rate: 1.02, idx: 2 },
    barks: {
      combat: [["Stay behind me. The water knows what to do.", 'תישארו מאחוריי. המים יודעים מה לעשות.'], ['Here they come. Breathe, then strike.', 'הנה הם באים. קודם לנשום, אחר כך להכות.']],
      lowhp: [["I'm hurt… I can still fight.", 'נפגעתי… אני עדיין יכולה להילחם.']],
      levelup: [['You felt that too, right? The element answered you.', 'גם אתה הרגשת את זה, נכון? היסוד ענה לך.']],
      rain: [['Rain! Finally, something on my side.', 'גשם! סוף סוף משהו בצד שלי.']],
      night: [['In Corran Bay we say the stars are lanterns of the fishers who never came home. Naor says that is sad. I think it is beautiful.', 'במפרץ קורן אומרים שהכוכבים הם הפנסים של הדייגים שלא חזרו הביתה. נאור אומר שזה עצוב. אני חושבת שזה יפה.']],
      lake: [['Home water. I could find the bay from anywhere on this lake.', 'מים של הבית. הייתי מוצאת את המפרץ מכל מקום באגם הזה.']],
      falls: [['Listen to it. Water that has never been still for a moment.', 'תקשיב לזה. מים שלא עמדו במקום אף רגע.']],
      combo: [['Two elements! The legends were true…', 'שני יסודות! האגדות היו נכונות…']],
      snow: [['So this is the north… Mother told me about the snow.', 'אז זה הצפון… אמא סיפרה לי על השלג.']],
    } },
];
SAGA_CAST.push(SAGE);   // Sage Elun of the Cloud Hermitage (Chapter Three)
SAGA_CAST.push(CHIEF, NALA);   // Chief Tarvos and Master Nala of Iskarra (Chapter Four)
SAGA_CAST.push(ELDER, TALIA, BORGA, SERA);   // Elder Garvin of Oakhollow and Talia of Dewstone (Chapter Five)

// ---------------- conversations ----------------
const line = (who, en, he, next, x = {}) => ({ who, en, he, next, ...x });
export const SAGA_DIALOGUES = {
  // ===== Prologue =====
  p_wake: { start: 'a', focus: 'sefa', nodes: {
    a: line('sefa', 'Up already, Arin? The wind told me you would be first in the courtyard again.', 'כבר ער, ארין? הרוח סיפרה לי שתהיה שוב הראשון בחצר.', 'b', { face: 'smile' }),
    b: { choices: [
      { en: 'The bison woke me. He wanted breakfast.', he: 'הביזון העיר אותי. הוא רצה ארוחת בוקר.', next: 'c1' },
      { en: 'I had the dream again. Four lights, falling from the sky.', he: 'חלמתי שוב את החלום. ארבעה אורות שנופלים מהשמיים.', next: 'c2', do: (g) => g.flag('dream', 1) },
    ] },
    c1: line('sefa', 'Ha! That bison eats more than the whole Order. Go and see Brother Oren in the kitchen, before the bison finds the melon garden.', 'הא! הביזון הזה אוכל יותר מכל המסדר. לך אל האח אורן במטבח, לפני שהביזון ימצא את גינת המלונים.', 'd', { face: 'smile' }),
    c2: line('sefa', 'Four lights… Keep that dream close, child. We will speak of it tonight. For now, Brother Oren is waiting in the kitchen.', 'ארבעה אורות… שמור את החלום הזה קרוב, ילד. נדבר עליו הלילה. בינתיים, האח אורן מחכה לך במטבח.', 'd', { face: 'concern' }),
    d: line('sefa', 'After breakfast, Sister Lio has your wind drills. Make the chimes sing for me.', 'אחרי ארוחת הבוקר, האחות ליאו מחכה לך לאימוני הרוח. תגרום לפעמונים לשיר בשבילי.', 'end'),
  } },
  oren_morning: { start: 'a', focus: 'oren', nodes: {
    a: line('oren', 'Arin! Perfect timing. Taste this. Sky-melon porridge with a pinch of cloud-pepper. My finest work.', 'ארין! תזמון מושלם. תטעם. דייסת מלון־שמיים עם קורט פלפל־ענן. היצירה הכי טובה שלי.', 'b', { face: 'smile' }),
    b: { choices: [
      { en: "It's… really good!", he: 'זה… ממש טעים!', next: 'b1' },
      { en: "Brother Oren, it's purple.", he: 'האח אורן, זה סגול.', next: 'b2' },
    ] },
    b1: line('oren', 'I knew it! The Elder says I cook like a hurricane. I choose to take that as praise.', 'ידעתי! הזקנה אומרת שאני מבשל כמו הוריקן. אני בוחר לקחת את זה כמחמאה.', 'c', { face: 'smile' }),
    b2: line('oren', 'Purple is the colour of courage! …And of slightly too much cloud-pepper. Eat it anyway.', 'סגול הוא צבע האומץ! …וגם של קצת יותר מדי פלפל־ענן. תאכל בכל זאת.', 'c', { face: 'surprised' }),
    c: line('oren', 'Now off to Sister Lio on the middle terrace. And if you see the bison near my melons, tell him I know where he sleeps.', 'ועכשיו לאחות ליאו במרפסת האמצעית. ואם תראה את הביזון ליד המלונים שלי, תגיד לו שאני יודע איפה הוא ישן.', 'end'),
  } },
  lio_drills: { start: 'a', focus: 'lio', nodes: {
    a: line('lio', 'There you are. Eight wind chimes stand around this terrace. Each one sings a different note.', 'הנה אתה. שמונה פעמוני רוח עומדים סביב המרפסת הזאת. כל אחד שר צליל אחר.', 'b'),
    b: line('lio', 'Strike every one with air. A push, a gust, anything. Wind should flow, not fight.', 'תכה בכל אחד מהם באוויר. דחיפה, משב, מה שתרצה. הרוח צריכה לזרום, לא להילחם.', 'c'),
    c: { choices: [
      { en: "Watch me. I'll do it in one breath!", he: 'תסתכלי עליי. אעשה את זה בנשימה אחת!', next: 'c1' },
      { en: 'And if I miss?', he: 'ואם אפספס?', next: 'c2' },
    ] },
    c1: line('lio', 'Confidence is good. Precision is better. Go.', 'ביטחון זה טוב. דיוק זה יותר טוב. קדימה.', 'end', { face: 'smile' }),
    c2: line('lio', 'Then the wind will forgive you. It always does. Go on.', 'אז הרוח תסלח לך. היא תמיד סולחת. קדימה.', 'end', { face: 'smile' }),
  } },
  lio_done: { start: 'a', focus: 'lio', nodes: {
    a: line('lio', "All eight! Listen. They're still ringing. The Sanctum hasn't sounded like this in years.", 'כל השמונה! תקשיב. הם עדיין מצלצלים. המקדש לא נשמע ככה כבר שנים.', 'b', { face: 'smile' }),
    b: line('lio', 'You have earned a reward. The bison is restless. Take him up for a real flight, through the five wind rings around the heights.', 'הרווחת פרס. הביזון חסר מנוחה. קח אותו לטיסה אמיתית, דרך חמש טבעות הרוח שסביב הרמה.', 'c'),
    c: line('lio', 'Call him with B, climb on, and jump to rise. Hold on tight. He likes to show off.', 'קרא לו עם B, עלה עליו, וקפוץ כדי להמריא. תחזיק חזק. הוא אוהב להשוויץ.', 'end'),
  } },
  // the council of the masters, at night by the fire bowls: all of Windmere tells Arin what he is
  sefa_seal: { start: 'a', focus: 'sefa', nodes: {
    a: line('sefa', 'Come, Arin. Sit with us. All the masters of Windmere are here tonight. For you.', 'בוא, ארין. שב איתנו. כל המאסטרים של וינדמיר כאן הלילה. בשבילך.', 'b', { face: 'smile' }),
    b: line('oren', "Don't look so scared, kid. Nobody's in trouble. …Well. Not that kind of trouble.", 'אל תיראה כל כך מפוחד, ילד. אף אחד לא בצרות. …טוב. לא מהסוג הזה של צרות.', 'c', { face: 'smile' }),
    c: line('hero', 'All of you? In the middle of the night? What happened?', 'כולכם? באמצע הלילה? מה קרה?', 'd'),
    d: line('sefa', 'Once in every generation, a child is born who can hear all four elements. Air, water, earth and fire. The old texts call that child the Master of the Four Elements.', 'פעם בכל דור נולד ילד שיכול לשמוע את כל ארבעת היסודות. אוויר, מים, אדמה ואש. הכתבים העתיקים קוראים לו "מאסטר ארבעת היסודות".', 'e'),
    e: line('lio', 'The night you were born, the four Wellsprings flared at once. Water, earth, fire and air. All four, in the same night.', 'בלילה שבו נולדת, ארבעת המעיינות התלקחו בבת אחת. מים, אדמה, אש ואוויר. כל הארבעה, באותו לילה.', 'f'),
    f: line('monk1', 'We have watched you for twelve years. The wind answers you before you even ask it. That is not normal, not even here.', 'שתים־עשרה שנה אנחנו מסתכלים עליך. הרוח עונה לך עוד לפני שאתה מבקש. זה לא רגיל, אפילו לא כאן.', 'g'),
    g: line('monk2', 'The kitchen fire leans toward you when you pass. The stones are warm under your feet. The elements know you, Arin.', 'האש במטבח נוטה אליך כשאתה עובר. האבנים חמות מתחת לרגליים שלך. היסודות מכירים אותך, ארין.', 'h'),
    h: line('sefa', 'You are the Master of the Four Elements. The one who keeps the balance between water, earth, fire and air.', 'אתה מאסטר ארבעת היסודות. זה ששומר על האיזון בין מים, אדמה, אש ואוויר.', 'i', { face: 'concern' }),
    i: { choices: [
      { en: "Me? But I'm just… me.", he: 'אני? אבל אני סתם… אני.', next: 'i1' },
      { en: "Why didn't anyone tell me?", he: 'למה אף אחד לא סיפר לי?', next: 'i2' },
    ] },
    i1: line('sefa', 'You are just you. That is exactly why it is you.', 'אתה סתם אתה. וזו בדיוק הסיבה שזה אתה.', 'j', { face: 'smile' }),
    i2: line('oren', 'Because a kid should get to be a kid. Melons, chimes, bison rides. For as long as the world allowed it.', 'כי ילד צריך לזכות להיות ילד. מלונים, פעמונים, טיסות על ביזון. כל עוד העולם הרשה.', 'j', { face: 'concern' }),
    j: line('sefa', 'This is the Fourfold Seal. It was made for the one who carries the balance. Keep it close.', 'זה קמע החותם הרביעי. הוא נוצר בשביל מי שנושא את האיזון. שמור אותו קרוב.', 'k', { do: (g) => { if (!g.inv.count('amulet')) g.inv.add('amulet'); } }),
    k: line('monk1', 'And there are rumours from the south. The Ember Coast has a new Sovereign, and his armies march under a banner of ash.', 'ויש שמועות מהדרום. לאומת האש יש ריבון חדש, וצבאותיו צועדים תחת דגל של אפר.', 'l', { face: 'concern' }),
    l: line('hero', 'Will they come here?', 'הם יבואו לכאן?', 'm'),
    m: line('monk2', 'That is why we cannot wait. At first light, the masters of the other Sanctums arrive. They will take you north, to the high temple.', 'בגלל זה אנחנו לא יכולים לחכות. עם אור ראשון מגיעים המאסטרים של המקדשים האחרים. הם ייקחו אותך צפונה, למקדש הגבוה.', 'n'),
    n: line('lio', 'Tomorrow your real training begins. All four elements. Years of it.', 'מחר מתחילים האימונים האמיתיים שלך. כל ארבעת היסודות. שנים של אימונים.', 'o'),
    o: line('hero', 'North? Without the bison? Without… all of you?', 'צפונה? בלי הביזון? בלי… כולכם?', 'p', { face: 'concern' }),
    p: line('oren', 'We argued about that all evening, kid. The masters have decided.', 'התווכחנו על זה כל הערב, ילד. המאסטרים החליטו.', 'q', { face: 'concern' }),
    q: line('sefa', 'Some roads a Master of the Four Elements must walk alone. Go to sleep, Arin. Tomorrow, everything changes.', 'יש דרכים שמאסטר ארבעת היסודות צריך ללכת בהן לבד. לך לישון, ארין. מחר הכל משתנה.', 'end', { face: 'concern' }),
  } },
  oren_melons: { start: 'a', focus: 'oren', nodes: {
    a: line('oren', "Arin! A small favour. The Autumn Wind festival is coming, and my sky-melon pie won't bake itself.", 'ארין! טובה קטנה. חג רוח הסתיו מתקרב, ופאי מלון־השמיים שלי לא יאפה את עצמו.', 'b', { face: 'smile' }),
    b: line('oren', 'Pick four melons from the garden by the east halls. Gently! They bruise like a bad poet.', 'תקטוף ארבעה מלונים מהגינה ליד האולמות המזרחיים. בעדינות! הם נחבלים כמו משורר גרוע.', 'c'),
    c: { choices: [
      { en: "I'm on it.", he: 'אני על זה.', next: 'end', do: (g) => g.quests.start('p_melons') },
      { en: 'Later, Brother Oren.', he: 'אחר כך, האח אורן.', next: 'end' },
    ] },
  } },
  oren_pie: { start: 'a', focus: 'oren', nodes: {
    a: line('oren', 'Four perfect melons! The pie will be legendary. Songs will be written!', 'ארבעה מלונים מושלמים! הפאי יהיה אגדי. ייכתבו עליו שירים!', 'b', { face: 'smile' }),
    b: line('oren', "Here, the first slice is yours. Don't tell the bison. He has the nose of a hunting hawk and the manners of a landslide.", 'הנה, הפרוסה הראשונה שלך. אל תספר לביזון. יש לו אף של נץ צייד ונימוסים של מפולת.', 'end'),
  } },
  pim_chat: { start: 'a', focus: 'pim', nodes: {
    a: line('pim', 'Arin! Is it true you can stand on a gust of wind? Brother Oren says you fell off the tower roof last week.', 'ארין! זה נכון שאתה יכול לעמוד על משב רוח? האח אורן אומר שנפלת מגג המגדל בשבוע שעבר.', 'b', { face: 'surprised' }),
    b: { choices: [
      { en: 'I meant to do that.', he: 'עשיתי את זה בכוונה.', next: 'b1' },
      { en: "Don't tell the Elder.", he: 'אל תספר לזקנה.', next: 'b2' },
    ] },
    b1: line('pim', 'Whoa… Can you teach me? Please please please?', 'וואו… אתה יכול ללמד אותי? בבקשה בבקשה בבקשה?', 'end', { face: 'smile' }),
    b2: line('pim', 'Your secret is safe with me! …For one sky-melon.', 'הסוד שלך שמור אצלי! …תמורת מלון־שמיים אחד.', 'end', { face: 'smile' }),
  } },

  // the mentor: a quiet moment with Elder Sefa (once, during the morning)
  sefa_bond: { start: 'a', focus: 'sefa', nodes: {
    a: line('sefa', 'Come, sit a moment. The chimes can wait for the wind, and the wind can wait for you.', 'בוא, שב רגע. הפעמונים יכולים לחכות לרוח, והרוח יכולה לחכות לך.', 'b', { face: 'smile' }),
    b: line('sefa', 'Do you remember the day you came to us? You were four. You climbed onto the bison before anyone could stop you.', 'אתה זוכר את היום שבו הגעת אלינו? היית בן ארבע. טיפסת על הביזון לפני שמישהו הספיק לעצור אותך.', 'c'),
    c: { choices: [
      { en: 'And he flew straight into the laundry.', he: 'והוא עף ישר לתוך הכביסה.', next: 'c1' },
      { en: 'You caught me when I fell.', he: 'את תפסת אותי כשנפלתי.', next: 'c2' },
    ] },
    c1: line('sefa', 'Three monks wore pink robes for a month. The whole Order still blames you.', 'שלושה נזירים לבשו גלימות ורודות במשך חודש. כל המסדר עדיין מאשים אותך.', 'd', { face: 'smile' }),
    c2: line('sefa', 'With a cushion of air, yes. My first student in forty years who fell upwards before he fell down.', 'עם כרית של אוויר, כן. התלמיד הראשון שלי בארבעים שנה שנפל למעלה לפני שנפל למטה.', 'd', { face: 'smile' }),
    d: line('sefa', 'Whatever the world asks of you one day, Arin, remember this courtyard. Remember that you were loved here.', 'מה שהעולם יבקש ממך יום אחד, ארין, תזכור את החצר הזאת. תזכור שאהבו אותך כאן.', 'e', { face: 'concern' }),
    e: { choices: [
      { en: 'I will, Elder. Always.', he: 'אזכור, זקנה. תמיד.', next: 'f' },
      { en: 'Why does that sound like goodbye?', he: 'למה זה נשמע כמו פרידה?', next: 'e2' },
    ] },
    e2: line('sefa', 'Old women say strange things in the morning. Go on. Lio is waiting, and so is your bison.', 'נשים זקנות אומרות דברים מוזרים בבוקר. לך. ליאו מחכה, וגם הביזון שלך.', 'end', { face: 'smile', do: (g) => g.affinity?.(1) }),
    f: line('sefa', 'Good. Now go and make an old woman proud.', 'טוב. עכשיו לך ותעשה זקנה אחת גאה.', 'end', { face: 'smile' }),
  } },

  // ===== Chapter One, part two: the north, a hundred years later =====
  n_meet: { start: 'a', focus: 'miraw', nodes: {
    a: line('hero', '…Where… where am I? Bison? Elder Sefa?', '…איפה… איפה אני? ביזון? הזקנה ספה?', 'b'),
    b: line('miraw', "Easy. You're safe. You were frozen inside the ice. The sea threw it up on our beach in the storm. I'm Mira, of Corran Bay. The one hiding behind the boat is my brother, Naor.", 'לאט. אתה בטוח. היית קפוא בתוך הקרח. הים זרק אותו לחוף שלנו בסערה. אני מירה, ממפרץ קורן. זה שמתחבא מאחורי הסירה הוא אח שלי, נאור.', 'c', { face: 'concern' }),
    c: line('tam', "I'm not hiding. I'm… observing. Hi! Naor. Hunter, map-maker, best spear in the bay, and as of today, professional opener of mysterious ice balls. Well, she opened it. I supervised.", 'אני לא מתחבא. אני… צופה. היי! נאור. צייד, שרטט מפות, החנית הכי טובה במפרץ, ומהיום גם פותח מקצועי של כדורי קרח מסתוריים. טוב, היא פתחה. אני פיקחתי.', 'd', { face: 'smile' }),
    d: { choices: [
      { en: "I'm Arin. Of the Windmere Sanctum.", he: 'אני ארין. ממקדש וינדמיר.', next: 'e' },
      { en: 'Where is my bison? Is he alright?', he: 'איפה הביזון שלי? הוא בסדר?', next: 'd2' },
    ] },
    d2: line('miraw', "The big furry one? He's right there, still asleep. Breathing slow and deep, like a bear in winter.", 'הפרוותי הגדול? הוא ממש שם, עדיין ישן. נושם לאט ועמוק, כמו דוב בחורף.', 'd3', { face: 'smile' }),
    d3: line('hero', "Thank the winds… I'm Arin. Of the Windmere Sanctum.", 'תודה לרוחות… אני ארין. ממקדש וינדמיר.', 'e'),
    e: line('tam', "Windmere? The Sky Monks? Wait. When you fell out, you blew the sand off my whole face. With your hands. You're… an air wielder?!", 'וינדמיר? נזירי השמיים? רגע. כשנפלת החוצה, העפת לי את החול מכל הפנים. עם הידיים. אתה… כשף אוויר?!', 'f', { face: 'surprised' }),
    f: line('miraw', "That's impossible. There haven't been any air wielders for a hundred years. Not since the Ashen Host burned the Sky Orders.", 'זה בלתי אפשרי. כבר מאה שנה אין כשפי אוויר. מאז שצבא אומת האש שרף את מקדשי האוויר.', 'g', { face: 'surprised' }),
    g: line('hero', 'A hundred… no. No, that was last night. I ran away from the Sanctum on the bison. There was a storm, we fell into the water, and then…', 'מאה… לא. לא, זה היה אתמול בלילה. ברחתי מהמקדש על הביזון. הייתה סערה, נפלנו למים, ואז…', 'h'),
    h: line('miraw', 'Arin… the Ashen Host burned the Sanctum a hundred years ago. That same night, they say. Every child in the bay learns that story.', 'ארין… צבא אומת האש שרף את המקדש לפני מאה שנה. באותו לילה, כך אומרים. כל ילד במפרץ לומד את הסיפור הזה.', 'i', { face: 'concern' }),
    i: { choices: [
      { en: 'A hundred years… Everyone I knew…', he: 'מאה שנה… כל מי שהכרתי…', next: 'i1' },
      { en: 'Then I have to go back. They need me.', he: 'אז אני חייב לחזור. הם צריכים אותי.', next: 'i2' },
    ] },
    i1: line('miraw', "Hey. Look at me. If you had stayed, you would be gone too. The ice kept you safe. And now you're not alone.", 'היי. תסתכל עליי. אם היית נשאר, גם אתה היית איננו. הקרח שמר עליך. ועכשיו אתה לא לבד.', 'j', { face: 'concern', do: (g) => g.affinity?.(2) }),
    i2: line('tam', "Go back where? There's nothing up there now but stones and moss. I've drawn the map. I'm… really sorry.", 'לחזור לאן? אין שם עכשיו כלום חוץ מאבנים ואזוב. ציירתי את המפה. אני… ממש מצטער.', 'j', { face: 'concern' }),
    j: line('tam', 'So. A boy from a hundred years ago, with an extinct flying bison, washed up inside a glowing ice ball. Nobody is ever going to believe my notebook.', 'אז. ילד מלפני מאה שנה, עם ביזון מעופף שנכחד, שנסחף לחוף בתוך כדור קרח זוהר. אף אחד לא יאמין אף פעם למחברת שלי.', 'k'),
    k: line('miraw', "Then we'd better show them. The village is just up the beach. Aunt Wenna will want to see you, and you need a fire and something hot to drink.", 'אז כדאי שנראה להם. הכפר ממש במעלה החוף. הדודה ונה תרצה לראות אותך, ואתה צריך אש ומשהו חם לשתות.', 'end', { face: 'smile' }),
  } },
  n_chief: { start: 'a', focus: 'wenna', nodes: {
    a: line('wenna', "Mira! Naor! You were out on the beach in the middle of a storm. Again. …And you brought back a stranger. And a — by the tides. Is that a sky bison?", 'מירה! נאור! הייתם על החוף באמצע סערה. שוב. …והבאתם זר. ו— בשם הגאות. זה ביזון שמיים?', 'b', { face: 'surprised' }),
    b: line('miraw', 'He was inside the ice, Aunt Wenna. For a hundred years. His name is Arin, and he is an air wielder.', 'הוא היה בתוך הקרח, דודה ונה. מאה שנה. קוראים לו ארין, והוא כשף אוויר.', 'c'),
    c: line('wenna', 'An air wielder… Then you have woken into a hard world, boy. Sit by the fire. Let me tell you what the hundred years have done.', 'כשף אוויר… אז התעוררת לעולם קשה, ילד. שב ליד האש. תן לי לספר לך מה עשו מאה השנים.', 'd'),
    d: line('wenna', 'The Cinder Throne rules from the Ember Coast. Its fortress Cinderhold stands on our own lake, under the smoke of Mount Ashfall. Its iron ship takes a tax on every net we cast.', 'כס אומת האש שולט מאומת האש. המצודה שלו, מצודת אומת האש, עומדת על האגם שלנו, מתחת לעשן של הר האפר. ספינת הברזל שלו גובה מס על כל רשת שאנחנו זורקים.', 'e', { face: 'concern' }),
    e: line('wenna', "The stone city of Varo-Dun flies the Throne's banners. Twelve winters ago the Host came here and took every water wielder of the bay. Mira and Naor's mother went with them, so they would spare the village.", 'עיר האבן וארו־דון מניפה את דגלי הכס. לפני שתים־עשרה שנה הצבא בא לכאן ולקח את כל כשפי המים של המפרץ. אמא של מירה ונאור הלכה איתם, כדי שיחוסו על הכפר.', 'f', { face: 'concern' }),
    f: line('wenna', 'Since then, Mira is the only water wielder left in Corran Bay. And she taught herself. And the elements grow quiet everywhere. We call it the Quieting.', 'מאז, מירה היא כשפית המים היחידה שנשארה במפרץ קורן. והיא לימדה את עצמה. והיסודות משתתקים בכל מקום. אנחנו קוראים לזה "ההשתקה".', 'g'),
    g: { choices: [
      { en: 'Elder Sefa told me I am the Master of the Four Elements. That I can hear all four elements.', he: 'הזקנה ספה אמרה לי שאני מאסטר ארבעת היסודות. שאני יכול לשמוע את כל ארבעת היסודות.', next: 'g1', do: (g) => g.flag('fourfoldKnown', 1) },
      { en: 'Why would the Throne silence the elements?', he: 'למה שהכס ישתיק את היסודות?', next: 'g2' },
    ] },
    g1: line('wenna', '…The Master of the Four Elements. My grandmother sang of the Master of the Four Elements. I thought it was a lullaby.', '…מאסטר ארבעת היסודות. סבתא שלי שרה על מאסטר ארבעת היסודות. חשבתי שזה שיר ערש.', 'h', { face: 'surprised' }),
    g2: line('wenna', "A world where only the Throne's fire still burns is a world that kneels. That is my guess. I pray I am wrong.", 'עולם שבו רק האש של הכס עדיין בוערת הוא עולם שכורע ברך. זה הניחוש שלי. אני מתפללת שאני טועה.', 'h', { face: 'concern' }),
    h: line('miraw', "Then he has to learn. All four. And I need a real teacher too. In the north, in Ilvaris, lives Master Nala, the greatest water master alive. She taught our mother.", 'אז הוא צריך ללמוד. את כל הארבעה. וגם אני צריכה מורה אמיתית. בצפון, באילווריס, גרה המורה נאלה, מאסטרית המים הגדולה ביותר שחיה. היא לימדה את אמא שלנו.', 'i', { face: 'concern' }),
    i: line('wenna', '…I knew this day would come. Go, both of you. The world is bigger than our pier. But first, south of here in Lumenreach, the Keeper Ivo holds the oldest books of the Sanctums. Start there.', '…ידעתי שהיום הזה יגיע. לכו, שניכם. העולם גדול יותר מהמזח שלנו. אבל קודם, בלומנריץ׳, השומר איבו מחזיק את הספרים העתיקים ביותר של המקדשים. תתחילו שם.', 'end', { face: 'smile', do: (g) => g.flag('fourfoldKnown', 1) }),
  } },
  n_decide: { start: 'a', focus: 'miraw', nodes: {
    a: line('miraw', 'So. Are we really doing this?', 'אז. אנחנו באמת עושים את זה?', 'b'),
    b: line('tam', "A cartographer can't say no to a world that needs new maps. Also, I want to ride the bison. Mostly the bison.", 'קרטוגרף לא יכול לסרב לעולם שצריך מפות חדשות. וגם, אני רוצה לרכוב על הביזון. בעיקר הביזון.', 'c', { face: 'smile' }),
    c: { choices: [
      { en: 'Together, then. We restore the balance.', he: 'אז ביחד. נחזיר את האיזון.', next: 'd' },
      { en: "I can't ask you to come with me. It's dangerous.", he: 'אני לא יכול לבקש מכם לבוא איתי. זה מסוכן.', next: 'c2' },
    ] },
    c2: line('miraw', "You're not asking, Arin. We're choosing.", 'אתה לא מבקש, ארין. אנחנו בוחרים.', 'c3', { face: 'smile', do: (g) => g.affinity?.(2) }),
    c3: line('hero', 'Then… together. We restore the balance.', 'אז… ביחד. נחזיר את האיזון.', 'd'),
    d: line('miraw', 'For Corran Bay. For Mother.', 'בשביל מפרץ קורן. בשביל אמא.', 'e', { face: 'smile' }),
    e: line('tam', 'For Mother. …And for the maps!', 'בשביל אמא. …ובשביל המפות!', 'f', { face: 'smile' }),
    f: line('hero', 'For Elder Sefa. …Bison! Time to fly!', 'בשביל הזקנה ספה. …ביזון! הגיע הזמן לעוף!', 'end'),
  } },
  mira_chat: { start: 'a', focus: 'miraw', nodes: {
    a: line('miraw', 'Something on your mind, Arin?', 'משהו מטריד אותך, ארין?', 'b'),
    b: { choices: [
      { en: 'Tell me about Corran Bay.', he: 'ספרי לי על מפרץ קורן.', next: 'c' },
      { en: 'How did you learn water?', he: 'איך למדת מים?', next: 'd' },
      { en: 'Wait for me here.', he: 'חכי לי כאן.', next: 'w', if: () => false },   // (they always come along now)
      { en: 'Come with me.', he: 'בואי איתי.', next: 'j', if: (g) => !g.companion?.inParty },
      { en: 'Nothing. Let us go.', he: 'כלום. בואי נלך.', next: 'end' },
    ] },
    c: line('miraw', 'Stilt houses, smoked eel, and a hundred aunties who all think they are your mother. Since Mother was taken, I have been Naor\'s mother too. I love it. I also needed to leave it.', 'בתים על כלונסאות, צלופח מעושן, ומאה דודות שכולן חושבות שהן אמא שלך. מאז שאמא נלקחה, אני גם האמא של נאור. אני אוהבת את זה. וגם הייתי צריכה לעזוב.', 'end', { face: 'smile' }),
    d: line('miraw', 'Alone, on the pier, at night. I copied the waves until they copied me back. Mostly I fell in.', 'לבד, על המזח, בלילה. חיקיתי את הגלים עד שהם התחילו לחקות אותי. בעיקר נפלתי למים.', 'end', { face: 'smile' }),
    w: line('miraw', "I'll be here. Don't do anything heroic without me.", 'אני אהיה כאן. אל תעשה שום דבר גיבורי בלעדיי.', 'end', { do: (g) => g.companion.leave() }),
    j: line('miraw', 'Lead the way, Master of the Four Elements.', 'תוביל, מאסטר ארבעת היסודות.', 'end', { face: 'smile', do: (g) => g.companion.join() }),
  } },

  // ===== Chapter Two =====
  c1_meet: { start: 'a', focus: 'miraw', nodes: { a: line('miraw', "Lumenreach is close. Let's go.", 'לומנריץ׳ קרובה. בוא נלך.', 'end') } },   // (old saves)
  c1_ivo: { start: 'a', focus: 'ivo', nodes: {
    a: line('ivo', 'Mira and Naor of Corran Bay… and who is — by the Four. That tattoo. Those colours. Child, where did you find the robes of a Sky Monk?', 'מירה ונאור ממפרץ קורן… ומי זה — בשם הארבעה. הקעקוע הזה. הצבעים האלה. ילד, איפה מצאת גלימות של נזיר שמיים?', 'b', { face: 'surprised' }),
    b: line('hero', 'I am a Sky Monk. Arin, of Windmere. Elder Sefa raised me.', 'אני נזיר שמיים. ארין, מווינדמיר. הזקנה ספה גידלה אותי.', 'c'),
    c: line('ivo', 'Sefa Windholm… That name is in the oldest book I own. She fell defending the Sanctum, a hundred years ago this autumn.', 'ספה וינדהולם… השם הזה מופיע בספר הכי עתיק שיש לי. היא נפלה בהגנה על המקדש, לפני מאה שנה, בסתיו הזה.', 'd', { face: 'concern' }),
    d: line('ivo', 'The Tide-Clans told you of the Throne, I am sure. But they could not tell you this: the Sanctums left a path. Four Wellsprings, four teachers.', 'שבטי המים סיפרו לך על הכס, אני בטוח. אבל את זה הם לא יכלו לספר לך: המקדשים השאירו דרך. ארבעה מעיינות, ארבעה מורים.', 'e'),
    e: line('ivo', 'And the Wellsprings grow quiet. The Quieting. Some whisper that the Throne itself is behind it.', 'והמעיינות משתתקים. ההשתקה. יש שלוחשים שהכס עצמו עומד מאחורי זה.', 'f', { face: 'concern' }),
    f: { choices: [
      { en: 'Then the Master of the Four Elements has to restore the balance.', he: 'אז מאסטר ארבעת היסודות חייב להחזיר את האיזון.', next: 'f1' },
      { en: "What can I do? I'm only one boy.", he: 'מה אני יכול לעשות? אני רק ילד אחד.', next: 'f2' },
    ] },
    f1: line('ivo', 'The Master of the Four Elements… The legends said the Master of the Four Elements would return when the world needed it most. Perhaps the legends were simply patient.', 'מאסטר ארבעת היסודות… האגדות אמרו שמאסטר ארבעת היסודות יחזור כשהעולם יצטרך אותו יותר מכול. אולי האגדות פשוט היו סבלניות.', 'g'),
    f2: line('ivo', 'One boy who slept a hundred years at the bottom of a lake and woke on a beach. I stopped believing in coincidences long ago.', 'ילד אחד שישן מאה שנה בקרקעית אגם והתעורר על חוף. הפסקתי להאמין בצירופי מקרים מזמן.', 'g', { face: 'smile' }),
    g: line('ivo', 'Rest here, Arin. Lumenreach is a quiet place. The Host rarely comes this deep into the valley.', 'תנוח כאן, ארין. לומנריץ׳ היא מקום שקט. הצבא כמעט אף פעם לא מגיע כל כך עמוק לתוך העמק.', 'end'),
  } },
  c1_after: { start: 'a', focus: 'tam', nodes: {
    a: line('tam', 'Did you see that?! Stone, sling, BONK! Right on the helmet!', 'ראיתם את זה?! אבן, קלע, בום! בדיוק על הקסדה!', 'b', { face: 'smile' }),
    b: line('miraw', 'You missed four times.', 'פספסת ארבע פעמים.', 'c'),
    c: line('tam', 'Strategic misses. To lull them into a false sense of security.', 'פספוסים אסטרטגיים. כדי להרדים אותם לתחושת ביטחון מזויפת.', 'd'),
    d: line('hero', 'Mira… during the fight. You held back. Your water could have swept them all away.', 'מירה… בזמן הקרב. התאפקת. המים שלך יכלו לסחוף את כולם.', 'e'),
    e: line('miraw', "…Because the last time the Host saw water magic in the bay, they took our mother. She was a healer. She went with them so they would leave the village alone. She never came back.", '…כי בפעם האחרונה שהצבא ראה כישוף מים במפרץ, הם לקחו את אמא שלנו. היא הייתה מרפאה. היא הלכה איתם כדי שישאירו את הכפר בשקט. היא לא חזרה.', 'e2', { face: 'concern' }),
    e2: line('tam', "I was four. I don't remember her face. Mira does. That's why she remembers for both of us.", 'הייתי בן ארבע. אני לא זוכר את הפנים שלה. מירה זוכרת. בגלל זה היא זוכרת בשביל שנינו.', 'f', { face: 'concern' }),
    f: { choices: [
      { en: "I'm sorry, Mira. We'll find out what happened to her.", he: 'אני מצטער, מירה. נגלה מה קרה לה.', next: 'f1' },
      { en: "You don't have to hold back. Not with us.", he: 'את לא צריכה להתאפק. לא איתנו.', next: 'f2' },
    ] },
    f1: line('miraw', '…You barely know me.', '…אתה בקושי מכיר אותי.', 'f1b'),
    f1b: line('hero', 'I know you pulled me out of the ice.', 'אני יודע שהוצאת אותי מהקרח.', 'f1c'),
    f1c: line('miraw', "…Fine. We'll find out. Together.", '…בסדר. נגלה. ביחד.', 'g', { face: 'smile', do: (g) => g.affinity?.(3) }),
    f2: line('miraw', 'Thank you, Arin. Really.', 'תודה, ארין. באמת.', 'g', { face: 'smile', do: (g) => g.affinity?.(2) }),
    g: line('tam', "So, new plan. Arin needs to see the Sanctum. I know it's hard. But you should see it with your own eyes.", 'אז, תוכנית חדשה. ארין צריך לראות את המקדש. אני יודע שזה קשה. אבל אתה צריך לראות את זה במו עיניך.', 'h'),
    h: line('hero', 'The bison can fly us there.', 'הביזון יכול להטיס אותנו לשם.', 'i'),
    i: line('tam', "We're flying AGAIN? …I'm still not used to this.", 'אנחנו עפים שוב?! …אני עדיין לא רגיל לזה.', 'end', { face: 'surprised' }),
  } },
  c1_resolve: { start: 'a', focus: 'miraw', nodes: {
    a: line('miraw', 'So. What now, Master of the Four Elements?', 'אז. מה עכשיו, מאסטר ארבעת היסודות?', 'b', { face: 'smile' }),
    b: line('hero', 'The Elder said the Master of the Four Elements must learn all four. Air, water, earth, fire. I only know air.', 'הזקנה אמרה שמאסטר ארבעת היסודות חייב ללמוד את כל הארבעה. אוויר, מים, אדמה, אש. אני יודע רק אוויר.', 'c'),
    c: line('tam', "Water first. Master Nala, in Ilvaris, in the frozen north. My maps say three weeks on foot—", 'קודם מים. המורה נאלה, באילווריס, בצפון הקפוא. לפי המפות שלי זה שלושה שבועות ברגל—', 'd'),
    d: line('miraw', '—or two days on a bison. She will teach us both. She has to.', '—או יומיים על ביזון. היא תלמד את שנינו. היא חייבת.', 'e', { face: 'smile' }),
    e: line('tam', '…I really need to stop making plans that involve walking.', '…אני באמת צריך להפסיק לתכנן תוכניות שכוללות הליכה.', 'f'),
    f: line('hero', "Then we go north. Elder Sefa… I won't let you down.", 'אז נוסעים צפונה. הזקנה ספה… אני לא אאכזב אותך.', 'end'),
  } },
  tam_chat: { start: 'a', focus: 'tam', nodes: {
    a: line('tam', "What's up, Arin? Need directions? I have seven maps of this valley. Three of them are even correct.", 'מה קורה, ארין? צריך הכוונה? יש לי שבע מפות של העמק הזה. שלוש מהן אפילו נכונות.', 'b', { face: 'smile' }),
    b: { choices: [
      { en: 'Where are you from, Naor?', he: 'מאיפה אתה, נאור?', next: 'c' },
      { en: 'Why do you draw maps?', he: 'למה אתה מצייר מפות?', next: 'd' },
      { en: 'Wait for me here.', he: 'חכה לי כאן.', next: 'w', if: () => false },   // (they always come along now)
      { en: 'Come with me.', he: 'בוא איתי.', next: 'j', if: (g) => !g.companion2?.inParty },
      { en: 'Nothing. Let us go.', he: 'כלום. בוא נלך.', next: 'end' },
    ] },
    c: line('tam', "Corran Bay, same as Mira. She's my big sister. One year older, and she has never once let me forget it.", 'מפרץ קורן, כמו מירה. היא אחותי הגדולה. מבוגרת ממני בשנה, והיא אף פעם לא נתנה לי לשכוח את זה.', 'end', { face: 'smile' }),
    d: line('tam', "Every map in the Host's libraries has holes. Places they burned and never drew again. Someone should remember them.", 'לכל מפה בספריות של הצבא יש חורים. מקומות שהם שרפו ולא ציירו שוב אף פעם. מישהו צריך לזכור אותם.', 'end', { face: 'concern' }),
    w: line('tam', "Sure. I'll guard this very important patch of ground.", 'בטח. אשמור על חלקת האדמה החשובה מאוד הזאת.', 'end', { do: (g) => g.companion2.leave() }),
    j: line('tam', 'Adventure! Lead the way.', 'הרפתקה! תוביל.', 'end', { face: 'smile', do: (g) => g.companion2.join() }),
  } },
  tam_maps_offer: { start: 'a', focus: 'tam', nodes: {
    a: line('tam', 'Arin, small problem. When we landed, the wind from your bison blew three of my map pages across the valley.', 'ארין, בעיה קטנה. כשנחתנו, הרוח של הביזון שלך העיפה שלושה דפים מהמפות שלי לכל העמק.', 'b', { face: 'concern' }),
    b: line('tam', 'One near the old pier, one west of the village, one up the road to the heights. Help me find them?', 'אחד ליד המזח הישן, אחד מערבית לכפר, ואחד בדרך העולה לרמה. תעזור לי למצוא אותם?', 'c'),
    c: { choices: [
      { en: "Of course. I'll find them.", he: 'ברור. אמצא אותם.', next: 'd', do: (g) => g.quests.start('c1_maps') },
      { en: 'Maybe later.', he: 'אולי אחר כך.', next: 'end' },
    ] },
    d: line('tam', "You're the best. They glow a little. I use firefly ink. Don't ask.", 'אתה הכי טוב. הם זוהרים קצת. אני משתמש בדיו של גחליליות. אל תשאל.', 'end', { face: 'smile' }),
  } },
  tam_maps_done: { start: 'a', focus: 'tam', nodes: {
    a: line('tam', 'My maps! All three! Arin, you are a hero. Literally, I guess.', 'המפות שלי! כל השלוש! ארין, אתה גיבור. מילולית, אני מניח.', 'b', { face: 'smile' }),
    b: line('tam', "Here. I marked every healing spring in the valley for you. And a potion I definitely didn't make myself.", 'הנה. סימנתי לך כל מעיין מרפא בעמק. וגם שיקוי שבהחלט לא הכנתי בעצמי.', 'end'),
  } },
};
Object.assign(SAGA_DIALOGUES, AP_DIALOGUES, CH4_DIALOGUES, CH5_DIALOGUES, JOURNEY_DIALOGUES);

// ---------------- quests ----------------
const sp = (g, k) => g.sanctum?.spots[k];
const npcAt = (id) => (g) => g.npcById[id]?.pos;
export const SAGA_QUESTS = {
  // ===== Chapter One, part one: the Sanctum, a hundred years ago =====
  p_morning: { main: true, chapter: 0, title: 'בוקר במקדש', titleEn: 'Morning at the Sanctum', reward: { xp: 20 }, stages: [
    { type: 'talk', npc: 'oren', dlg: 'oren_morning', text: 'אכול/י ארוחת בוקר אצל האח אורן במטבח', marker: npcAt('oren'), journal: 'בוקר רגיל במקדש וינדמיר. הטירונים מתאמנים, האח אורן מחכה במטבח.' },
    { type: 'talk', npc: 'lio', dlg: 'lio_drills', text: 'מצא/י את האחות ליאו במרפסת האמצעית', marker: npcAt('lio') },
  ], onComplete: (g) => g.quests.start('p_chimes') },
  p_chimes: { main: true, chapter: 0, title: 'שירת הפעמונים', titleEn: 'Song of the Chimes', reward: { xp: 40 }, stages: [
    { type: 'interact', id: 'chime', count: 8, text: 'הַשְׁמַע/י את שמונת פעמוני הרוח בכוח האוויר', marker: (g) => g.sanctum.chimes.find((c) => !c.lit)?.tgt.center, onStart: (g) => g.sanctum.resetChimes(), onLoad: (g) => g.sanctum.resetChimes(),
      journal: 'אימון הבוקר של האחות ליאו: לגרום לכל פעמוני הרוח לשיר. (הזקנה ספה רוצה לדבר איתי כשיהיה לי רגע.)' },
    { type: 'talk', npc: 'lio', dlg: 'lio_done', text: 'חזור/י אל האחות ליאו', marker: npcAt('lio') },
  ], onComplete: (g) => g.quests.start('p_flight') },
  p_flight: { main: true, chapter: 0, title: 'מעוף עם הביזון', titleEn: 'Flight with the bison', reward: { xp: 40 }, stages: [
    { type: 'custom', check: (g) => !!g.player.mount, text: 'קרא/י לביזון (B) ועלה/י עליו', marker: (g) => (g.bison.present ? g.bison.pos : null), onStart: (g) => g.saga.bisonHome(), onLoad: (g) => g.saga.bisonHome() },
    { type: 'interact', id: 'ring', count: 5, text: 'עוף/עופי עם הביזון דרך חמש טבעות הרוח', marker: (g) => g.sanctum.rings.find((r) => !r.done)?.pos, onStart: (g) => g.sanctum.showRings(true), onLoad: (g) => g.sanctum.showRings(true), onDone: (g) => g.sanctum.showRings(false),
      journal: 'האחות ליאו נתנה לי לטוס עם הביזון דרך טבעות הרוח.' },
  ], onComplete: (g) => g.saga.toDusk() },
  p_seal: { main: true, chapter: 0, title: 'הסוד של הזקנה', titleEn: "The Elder's Secret", reward: { xp: 30 }, stages: [
    { type: 'reach', r: 4.5, text: 'כל המאסטרים מחכים לך ליד המגדל — לך/לכי אליהם', marker: (g) => g.sanctum.spots.door.clone().add(V(0, 0, 3.2)), journal: 'לילה. כל המאסטרים של וינדמיר קראו לי למועצה ליד המגדל.', onStart: (g) => g.saga.council(), onLoad: (g) => g.saga.council() },
    { type: 'talk', npc: 'sefa', dlg: 'sefa_seal', text: 'דבר/י עם הזקנה ספה ועם המאסטרים', marker: npcAt('sefa'), onLoad: (g) => g.saga.council() },
  ], onComplete: (g) => { g.saga.bowlsOn = false; g.saga.scene('nightfall'); } },
  // the night Arin runs away
  p_night: { main: true, chapter: 0, title: 'בריחה בלילה', titleEn: 'Flight in the Night', reward: { xp: 60 }, stages: [
    { type: 'interact', id: 'pack', text: 'כולם ישנים… קח/י את המפה והתיק שלך מהמעונות (הבית בצד המזרחי)', marker: (g) => g.sanctum.spots.dorm, onStart: (g) => g.saga.setupNight(), onLoad: (g) => g.saga.setupNight(),
      journal: 'הם רוצים לקחת אותי רחוק, בלי הביזון ובלי הזקנה ספה. אני לא מוכן להיות מאסטר ארבעת היסודות. הלילה אני בורח.' },
    { type: 'reach', r: 7, text: 'התגנב/י בשקט אל האורווה, אל הביזון', marker: (g) => g.sanctum.stableSpot },
    { type: 'custom', check: (g) => !!g.player.mount, text: 'עלה/י על הביזון (E)', marker: (g) => g.bison.pos },
    { type: 'custom', check: (g) => g.saga.inStorm(), text: 'עוף/עופי דרומה, מעל הים הגדול — הרחק מכולם', marker: (g) => g.saga.stormPoint(), onStart: (g) => g.saga.storm(), onLoad: (g) => g.saga.storm() },
  ], onComplete: (g) => g.saga.scene('sea') },
  p_attack: { main: true, chapter: 0, title: 'הלילה שבו נפל המקדש', titleEn: 'The Night the Sanctum Fell', reward: { xp: 80 }, stages: [
    { type: 'kill', tag: 'ash', count: 5, text: 'הגן/י על המקדש עם הנזירים — הבס/י את חיילי אומת האש', marker: (g) => g.saga.nearestFoe('ash'), onLoad: (g) => g.saga.attackSetup(true), journal: 'צבא אומת האש תוקף את המקדש. הנזירים נלחמים. הזקנה ספה אמרה לי לברוח עם הביזון.' },
    { type: 'reach', r: 9, text: 'האורווה בוערת! רוץ/רוצי אל הביזון', marker: (g) => sp(g, 'stable'), onStart: (g) => { g.saga.stableSetup(); g.saga.scene('stableCall'); }, onLoad: (g) => { g.saga.attackSetup(false); g.saga.stableSetup(); } },
    { type: 'kill', tag: 'stableguard', count: 2, text: 'הבס/י את החיילים שלוכדים את הביזון', marker: (g) => g.saga.nearestFoe('stableguard'), onLoad: (g) => { g.saga.attackSetup(false); g.saga.stableSetup(); } },
    { type: 'interact', id: 'debris', text: 'העף/העיפי באוויר את הקורות הבוערות שנפלו על הביזון', marker: (g) => g.saga.debris?.center, onLoad: (g) => { g.saga.attackSetup(false); g.saga.stableSetup(true); } },
    { type: 'custom', check: (g) => !!g.player.mount, text: 'עלה/י על הביזון (E)', marker: (g) => g.bison.pos, onLoad: (g) => { g.saga.attackSetup(false); g.saga.freeKelo(true); } },
    { type: 'custom', check: (g) => g.saga.inStorm(), text: 'ברח/י אל ענני הסערה מעל האגם! (העף/העיפי כדורי אש באוויר)', marker: (g) => g.saga.stormPoint(), onStart: (g) => g.saga.storm(), onLoad: (g) => { g.saga.attackSetup(false); g.saga.freeKelo(true); g.saga.storm(); } },
  ], onComplete: (g) => g.saga.scene('stillwind') },   // (saves from before the night escape: the attack version)
  p_melons: { chapter: 0, title: 'פאי המלונים של אורן', titleEn: "Oren's Sky-Melon Pie", reward: { xp: 25, items: { draught: 2 } }, stages: [
    { type: 'interact', id: 'melon', count: 4, text: 'קטוף/קטפי ארבעה מלוני־שמיים בגינה המזרחית', marker: (g) => g.sanctum.melons.find((m) => !m.taken)?.pos },
    { type: 'talk', npc: 'oren', dlg: 'oren_pie', text: 'הבא/י את המלונים לאח אורן', marker: npcAt('oren') },
  ] },
  // ===== Chapter One, part two: the north, a hundred years later =====
  n_awake: { main: true, chapter: 0, title: 'הכדור שעל החוף', titleEn: 'The Sphere on the Shore', reward: { xp: 30 }, stages: [
    { type: 'talk', npc: 'miraw', dlg: 'n_meet', text: 'דבר/י עם שני האחים שמצאו אותך', marker: npcAt('miraw'), journal: 'התעוררתי בתוך כדור קרח, על החוף של מפרץ קורן. שני אחים, מירה ונאור, פתחו אותו.' },
  ], onComplete: (g) => g.saga.scene('keloWakes') },
  n_village: { main: true, chapter: 0, title: 'מפרץ קורן', titleEn: 'Corran Bay', reward: { xp: 50 }, stages: [
    { type: 'reach', r: 16, text: 'לך/י עם מירה ונאור לכפר שלהם, מפרץ קורן', marker: (g) => V(P.south.x, P.south.h, P.south.z), journal: 'מאה שנה עברו. מירה ונאור לוקחים אותי ואת הביזון לכפר שלהם, מפרץ קורן, שבט המים הדרומי.' },
    { type: 'talk', npc: 'wenna', dlg: 'n_chief', text: 'דבר/י עם הדודה ונה, מנהלת הנמל', marker: npcAt('wenna') },
  ], onComplete: (g) => g.quests.start('n_journey') },
  n_journey: { main: true, chapter: 0, title: 'המסע מתחיל', titleEn: 'The Journey Begins', reward: { xp: 60, items: { draught: 2, coin: 10 } }, stages: [
    { type: 'talk', npc: 'miraw', dlg: 'n_decide', text: 'דבר/י עם מירה ונאור — הגיע הזמן להחליט', marker: npcAt('miraw'), journal: 'הדודה ונה שולחת אותנו אל השומר איבו בלומנריץ׳. ואחר כך צפונה, אל המורה נאלה.' },
    { type: 'custom', check: (g) => !!g.player.mount, text: 'קרא/י לביזון (כפתור הביזון 🦬 או B) ועלה/י עליו — מירה ונאור יעלו איתך', marker: (g) => (g.bison.present ? g.bison.pos : null) },
  ], onComplete: (g) => g.saga.scene('journeyBegins') },
  // ===== Chapter Two =====
  c1_shore: { main: true, chapter: 1, title: 'זרים על החוף', titleEn: 'Strangers on the Shore', reward: { xp: 20 }, stages: [   // (saves from before the north)
    { type: 'talk', npc: 'miraw', dlg: 'c1_meet', text: 'דבר/י עם מירה', marker: npcAt('miraw') },
  ], onComplete: (g) => { g.saga.joinParty(); g.quests.start('c1_world'); } },
  c1_world: { main: true, chapter: 1, title: 'עולם שהשתנה', titleEn: 'A World Changed', reward: { xp: 40 }, stages: [
    { type: 'reach', r: 26, text: 'טוס/טוסי עם הביזון, מירה ונאור — לכפר לומנריץ׳', marker: () => V(P.village.x, P.village.h, P.village.z), journal: 'הדודה ונה שלחה אותנו אל השומר איבו. הוא מחזיק את הספרים העתיקים של המקדשים.' },
    { type: 'talk', npc: 'ivo', dlg: 'c1_ivo', text: 'דבר/י עם השומר איבו', marker: npcAt('ivo') },
  ], onComplete: (g) => g.saga.scene('patrol') },
  c1_patrol: { main: true, chapter: 1, title: 'סיור אומת האש', titleEn: 'The Ash Patrol', reward: { xp: 70, items: { draught: 1, coin: 8 } }, stages: [
    { type: 'kill', tag: 'patrol', count: 5, text: 'הגן/י על לומנריץ׳ — הבס/י את סיור אומת האש', marker: (g) => g.saga.nearestFoe('patrol'), onLoad: (g) => g.saga.patrolSetup(), journal: 'סיור של צבא אומת האש הגיע לכפר. הפעם אני לא בורח.' },
    { type: 'talk', npc: 'tam', dlg: 'c1_after', text: 'דבר/י עם נאור ומירה אחרי הקרב', marker: npcAt('tam') },
  ], onComplete: (g) => g.quests.start('c1_ruins') },
  c1_ruins: { main: true, chapter: 1, title: 'הריסות המקדש', titleEn: 'The Sanctum Ruins', reward: { xp: 90 }, stages: [
    { type: 'reach', r: 24, text: 'עוף/עופי עם הביזון (B) למקדש וינדמיר — מזרחה, על הצוק הגבוה מעל רמת האוויר', marker: (g) => V(S0.x, g.sanctum.base + 2, S0.z), journal: 'אני חוזר למקדש. לראות במו עיניי.' },
    { type: 'interact', id: 'memorial', text: 'מצא/י מה נשאר מהזקנה ספה, למרגלות המגדל השבור', marker: (g) => g.sanctum.memorialPos, onDone: (g) => g.saga.scene('memory') },
    { type: 'talk', npc: 'miraw', dlg: 'c1_resolve', text: 'דבר/י עם מירה', marker: npcAt('miraw') },
  ], onComplete: (g) => g.saga.scene('ch2End') },
  c1_maps: { chapter: 1, title: 'המפות האבודות של נאור', titleEn: "Naor's Lost Maps", reward: { xp: 35, items: { draught: 2, coin: 6 } }, stages: [
    { type: 'interact', id: 'mappage', count: 3, text: 'מצא/י את שלושת דפי המפה של נאור (הם זוהרים)', marker: (g) => g.saga.nextPage(), onStart: (g) => g.saga.pages(true), onLoad: (g) => g.saga.pages(true) },
    { type: 'talk', npc: 'tam', dlg: 'tam_maps_done', text: 'החזר/י לנאור את המפות', marker: npcAt('tam'), onStart: (g) => g.saga.pages(false), onLoad: (g) => g.saga.pages(false) },
  ] },
};
Object.assign(SAGA_QUESTS, AP_QUESTS, CH4_QUESTS, CH5_QUESTS, JOURNEY_QUESTS);

// shouts of the monks defending the Sanctum
const SHOUTS = [['Protect the novices!', 'הגנו על הטירונים!'], ['Hold the terrace!', 'תחזיקו את המרפסת!'], ['Arin, behind you!', 'ארין, מאחוריך!'], ['For the Sanctum!', 'למען המקדש!'], ['Push them back down the mountain!', 'תדחפו אותם בחזרה במורד ההר!'], ['Breathe! Then strike!', 'לנשום! ואז להכות!']];
const KATA = [['Again! From the breath, not from the arms!', 'שוב! מהנשימה, לא מהזרועות!'], ['Feel it turn… and release.', 'תרגישו אותה מסתובבת… ושחררו.'], ['Ha! Did you see that gust?', 'הא! ראית את המשב הזה?']];

// ---------------- the ice ----------------
const ICE_OPA = 0.94, ICE_IN = 0.55;
// textures for the ice block, painted once: milky clouds, frozen bubbles, white veins and frost (colour), the same
// for the surface relief, rougher frost / smoother clear patches (roughness), and where the inner light shows through
function iceTextures() {
  const W = 1024, H = 512, mk = () => { const c = document.createElement('canvas'); c.width = W; c.height = H; return [c, c.getContext('2d')]; };
  const rnd = mulberryIce(7), R = (a, b) => a + rnd() * (b - a);
  const [cm, x] = mk(), [cb, xb] = mk(), [cr, xr] = mk(), [cg, xg] = mk();
  x.fillStyle = '#bfe0f0'; x.fillRect(0, 0, W, H); xb.fillStyle = '#808080'; xb.fillRect(0, 0, W, H); xr.fillStyle = '#909090'; xr.fillRect(0, 0, W, H); xg.fillStyle = '#000'; xg.fillRect(0, 0, W, H);
  const blob = (ctx, cx, cy, rad, col) => { for (const dx of [-W, 0, W]) { const gr = ctx.createRadialGradient(cx + dx, cy, 0, cx + dx, cy, rad); gr.addColorStop(0, col); gr.addColorStop(1, 'rgba(0,0,0,0)'); ctx.fillStyle = gr; ctx.fillRect(cx + dx - rad, cy - rad, rad * 2, rad * 2); } };
  // deep blue-green cores and milky white clouds
  for (let i = 0; i < 40; i++) blob(x, R(0, W), R(0, H), R(60, 180), `rgba(${R(60, 110) | 0},${R(140, 180) | 0},${R(190, 220) | 0},${R(0.25, 0.5)})`);
  for (let i = 0; i < 220; i++) { const cx = R(0, W), cy = R(0, H), rr = R(14, 90); blob(x, cx, cy, rr, `rgba(245,252,255,${R(0.15, 0.5)})`); blob(xr, cx, cy, rr, `rgba(230,230,230,${R(0.2, 0.5)})`); }
  // clear, glassy patches (smooth, and the light shows through)
  for (let i = 0; i < 26; i++) { const cx = R(0, W), cy = R(0, H), rr = R(30, 90); blob(xr, cx, cy, rr, 'rgba(20,20,20,0.6)'); blob(xg, cx, cy, rr, `rgba(120,190,255,${R(0.2, 0.45)})`); }
  // frozen bubbles
  for (let i = 0; i < 900; i++) { const cx = R(0, W), cy = R(0, H), rr = R(0.6, 3.2); x.fillStyle = `rgba(255,255,255,${R(0.35, 0.85)})`; x.beginPath(); x.arc(cx, cy, rr, 0, 7); x.fill(); xb.fillStyle = 'rgba(200,200,200,0.6)'; xb.beginPath(); xb.arc(cx, cy, rr, 0, 7); xb.fill(); }
  // veins and fractures inside the ice
  for (let i = 0; i < 70; i++) { let px = R(0, W), py = R(0, H), a = R(0, 6.28); const len = R(20, 70) | 0, wdt = R(0.6, 2.2);
    x.strokeStyle = `rgba(255,255,255,${R(0.25, 0.7)})`; xb.strokeStyle = `rgba(40,40,40,${R(0.3, 0.7)})`; x.lineWidth = wdt; xb.lineWidth = wdt + 0.8;
    x.beginPath(); xb.beginPath(); x.moveTo(px, py); xb.moveTo(px, py);
    for (let k = 0; k < len; k++) { a += R(-0.5, 0.5); px += Math.cos(a) * 4; py += Math.sin(a) * 4; x.lineTo(px, py); xb.lineTo(px, py); }
    x.stroke(); xb.stroke(); }
  // frost: fine grain on the surface
  const id = xb.getImageData(0, 0, W, H), d = id.data; for (let i = 0; i < d.length; i += 4) { const n = (rnd() - 0.5) * 34; d[i] += n; d[i + 1] += n; d[i + 2] += n; } xb.putImageData(id, 0, 0);
  const T = (c, srgb) => { const t = new THREE.CanvasTexture(c); t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.ClampToEdgeWrapping; t.anisotropy = 4; if (srgb) t.colorSpace = THREE.SRGBColorSpace; return t; };
  return { map: T(cm, true), bump: T(cb), rough: T(cr), glow: T(cg, true) };
}
function mulberryIce(a) { return () => { a |= 0; a = (a + 0x6d2b79f5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }

// ---------------- the director ----------------
export class Saga {
  constructor(game) { this.game = game; this.soldiers = []; this.past = []; this.trainees = []; this.debris = null; this.path = new AvatarPath(game, this); this.ch4 = new Ch4(game, this); this.ch5 = new Ch5(game, this); this.journey = new Journey(game, this); }
  get on() { return this.game.chapters.on; }
  get ch() { return this.game.chapters.index; }
  // the part of Chapter One that happens a hundred years ago
  isPast() { const Q = this.game.quests; return this.on && this.ch === 0 && !Q.done('p_attack') && !Q.done('p_night'); }
  met() { const g = this.game; return g.quests.done('n_awake') || g.quests.started('c1_world') || g.flag('partyMet') || g.flag('rheaMet'); }
  // ---- people ----
  async spawn() {
    const g = this.game, ch = this.ch;
    // soldier bodies are loaded now (loading during play stalls the game)
    await Promise.all(['Military_Male_01', 'Police_Male_01', 'Police_Male_02', 'Police_Male_03', 'Security_Male_01'].map((b) => g.humans.load(b).catch(() => {})));
    // and one soldier, dressed, stands hidden under the ground until the loading screen's full draw (_warmAll) has built
    // his shaders - the first soldiers of a fight used to freeze the frame while theirs were compiled
    // (one of each body the soldiers are made from: each has its own materials)
    if (!this._warmSoldier) { this._warmSoldier = []; for (const [i, body] of ['Military_Male_01', 'Police_Male_01', 'Police_Male_02', 'Police_Male_03', 'Security_Male_01'].entries()) try { const p = g.player.pos.clone(); p.y -= 60; p.x += i * 1.5; const w = await Soldier.create(g, p, { tag: 'warm', passive: true, body, cape: i ? undefined : 0x1a0c0a, capeLen: 1.1 }); dress(w.char, 'fire', i ? 'soldier' : 'officer'); w.char.root.position.copy(p); this._warmSoldier.push(w); } catch (e) { /* */ } }
    for (const o of SAGA_CAST) {
      if (o.era === 'past' && ch > 0) continue;
      try {
        const c = await g.humans.make(o.head, o.body, { cape: o.cape, capeLen: o.capeLen, height: o.height });
        if (o.outfit) c.recolorOutfit(o.outfit); if (o.bald) c.makeBald(!o.trainee && o.id !== 'pim'); if (o.young) c.youthful(o.young); if (o.grey) c.greyHair?.(o.grey); if (o.blackHair) c.blackHair?.(); if (o.broaden) c.broaden(o.broaden);
        if (o.attire) dress(c, ...o.attire); else if (o.acc) dress(c, null, null, o.acc);
        if (o.fair) c.fairSkin?.(o.fair);   // (face and hands brought to a natural beige)
        c.addTo(g.scene);
        const oo = { ...o, x: S0.x, z: S0.z + 8, stay: true, calm: 'story' };
        const npc = o.companion ? new Companion(g, c, oo) : new NPC(g, c, oo);
        g.npcs.push(npc); g.npcById[o.id] = npc;
        if (o.id === 'tam') g.companion2 = npc;
        if (o.id === 'miraw') { this.rhea = g.companion; g.companion = npc; }   // Mira walks with you; Rhea stays in Lumenreach
        if (o.era === 'past') this.past.push(npc); if (o.trainee) this.trainees.push(npc);
      } catch (e) { console.warn('saga cast', o.id, e); }
    }
    if (this.rhea) { this.rhea.leave?.(); this.rhea.o.calm = 'story'; }
    this.path.place(); this.ch4.place(); this.ch5.place(); this.journey.place();
  }
  // the present-day people are off stage in the past (and the past ones in the present)
  _era(past) {
    const g = this.game;
    for (const n of g.npcs) { const isPast = this.past.includes(n); n.setOffstage?.(past ? !isPast : isPast); }
    if (past) { for (const n of this.past) if (n.o.offstart) n.setOffstage(true); }
    if (!past && !this.met()) { g.companion?.setOffstage(true); g.companion2?.setOffstage(true); }
    g.regions?.setEra(past);
  }
  _dropPast() { const g = this.game; for (const n of this.past) { n.char.removeFrom(g.scene); try { n.char.dispose(); } catch (e) { /* */ } const i = g.npcs.indexOf(n); if (i >= 0) g.npcs.splice(i, 1); delete g.npcById[n.id]; } this.past = []; this.trainees = []; }
  // ---- the world for each part ----
  setupPast() {
    const g = this.game, s = g.sanctum.spots; g.sanctum.setState('intact'); g.sanctum.burn(0);
    this._era(true);
    const put = (id, p, yaw, clip) => { const n = g.npcById[id]; if (!n) return; n.placeAt(p, yaw); n.home = n.pos.clone(); n.o.x = p.x; n.o.z = p.z; n.o.yaw = yaw; if (clip) n.o.idleClip = clip; };
    const at = (x, z) => V(S0.x + x, 0, S0.z + z);
    put('sefa', s.door, 0); put('oren', s.kitchen, Math.atan2(-(s.kitchen.x - S0.x), -(s.kitchen.z - S0.z)));
    put('lio', s.ring, Math.PI); put('pim', at(3, 19), 2.6); put('monk1', s.library, Math.atan2(-(s.library.x - S0.x), -(s.library.z - S0.z)), 'look'); put('monk2', at(-6, 11), 0.8);
    // the novices train in a row on the middle terrace, facing Sister Lio
    this.trainees.forEach((n, i) => put(n.id, at(-4.5 + i * 3, 17.5 + (i % 2) * 1.2), Math.PI));
    g.sky.weatherTimer = 99999;
  }
  // a new game: the opening, then the first quest
  async startPrologue() {
    const g = this.game;
    this.setupPast();
    g.player.place(S0.x + 0.6, S0.z + 11, Math.PI); g.cam.yaw = 0; g.cam.pitch = 0.12;
    g.sky.time = 6.6; g.sky.setWeather('clear'); g.sky.cur = { ...g.sky.cur, cover: 0.25, rain: 0, fog: 0.0005 };
    await this.scene('opening');
  }
  // loading a save made with chapters
  onLoad(S) {
    const g = this.game, Q = g.quests;
    if (this.isPast()) { this.setupPast(); if (S.time != null) g.sky.time = S.time; g.audio.setMood(!Q.started('p_attack') && !Q.started('p_night') ? 'sanctum' : null); }
    else {
      this.setupPresent(false); g.audio.setMood(null);
      if (this.met()) for (const [n, s] of [[g.companion, S.companion], [g.companion2, S.companion2]]) if (n) { n.setOffstage(false); if (s?.inParty !== false) { n.join(); n.teleportNear(); } }
    }
    setTimeout(() => this._resume(), 600);
  }
  // a save can land between the end of one quest and the scene that starts the next: pick the story up again
  _resume() {
    const g = this.game, Q = g.quests;
    if (g.cinema.active || g.dialogue.active) return;
    if (this.ch === 0) {
      if (!Q.started('p_morning')) Q.start('p_morning');
      else if (Q.done('p_flight') && !Q.started('p_seal')) this.toDusk();
      else if (Q.done('p_seal') && !Q.started('p_night') && !Q.started('p_attack')) this.scene('nightfall');
      else if (Q.started('p_attack') && !Q.done('p_attack') && !Q.active.includes('p_attack')) Q.start('p_attack');
      else if ((Q.done('p_night') || Q.done('p_attack')) && !Q.done('n_awake') && !Q.active.includes('n_awake')) this.toSouth();
      else if (Q.done('n_awake') && !Q.started('n_village')) { this.joinParty(); Q.start('n_village'); }
      else if (Q.done('n_village') && !Q.started('n_journey')) Q.start('n_journey');
      else if (Q.done('n_journey') && !g.chapters.isDone(0)) this.finishCh1();
    } else if (this.ch === 1) {
      if (Q.started('c1_shore') && !Q.done('c1_shore')) Q.state.c1_shore.done = true;
      if (!Q.started('c1_world')) { this.joinParty(); Q.start('c1_world'); }
      else if (Q.done('c1_world') && !Q.started('c1_patrol')) this.scene('patrol');
      else if (Q.done('c1_patrol') && !Q.started('c1_ruins')) Q.start('c1_ruins');
      else if (Q.done('c1_ruins')) this.path.toCh3();
    } else if (this.ch === 2) { if (this.game.flag('avatarMaster')) this.ch4.toCh4(); else this.path.resume(); }
    else if (this.ch === 3) { if (this.game.flag('ch4Done')) this.ch5.toCh5(); else this.ch4.resume(); }
    else if (this.ch === 4) { if (this.game.flag('ch5Done')) this.journey.toCh(5); else this.ch5.resume(); }
    else if (this.ch >= 5) this.journey.resume();
  }
  // the elders gather at the tower for the evening council
  council() {
    const g = this.game, s = g.sanctum.spots, d = s.door, seat = d.clone().add(V(0, 0, 3.2));
    g.sky.time = Math.max(g.sky.time, 20.6); g.sky.envTimer = 0;
    // the masters of Windmere, in a half-circle before the tower door, all turned toward the place where Arin will stand
    const put = (id, a, r) => { const n = g.npcById[id]; if (!n) return; n.setOffstage(false); n.trainee = false; n.char.pose = null; const p = seat.clone().add(V(Math.sin(a) * r, 0, -Math.cos(a) * r)); const yaw = Math.atan2(seat.x - p.x, seat.z - p.z); n.placeAt(p, yaw); n.home = p.clone(); n.o.x = p.x; n.o.z = p.z; n.o.yaw = yaw; };
    put('sefa', 0, 2.6); put('lio', -0.75, 2.8); put('oren', 0.75, 2.8); put('monk1', -1.45, 2.9); put('monk2', 1.45, 2.9);
    for (const id of ['pim', 'nov0', 'nov1', 'nov2', 'nov3', 'nov4', 'nov5']) g.npcById[id]?.setOffstage(true);
    // two fire bowls light the circle
    if (!this._bowls) {
      const m = new THREE.MeshStandardMaterial({ color: 0x3a3430, roughness: 0.6, metalness: 0.4 });
      this._bowls = [-1, 1].map((sd) => { const p = seat.clone().add(V(sd * 3.3, 0, -1.6)), o = new THREE.Mesh(new THREE.CylinderGeometry(0.55, 0.25, 0.9, 12), m); o.position.set(p.x, d.y + 0.45, p.z); o.castShadow = true; g.scene.add(o); return o.position.clone().setY(d.y + 1.0); });
    }
    this.bowlsOn = true;
  }
  // the night: everyone asleep, lights low, the wind rising; the bison in his stable
  setupNight() {
    const g = this.game; g.sky.time = 23.4; g.sky.envTimer = 0; g.sky.setWeather('cloudy'); g.sky.weatherTimer = 99999;
    for (const n of this.past) n.setOffstage(true);   // the monks are in their beds
    if (!g.player.mount) this.bisonHome();
    g.audio.setMood(null);
  }
  setupPresent(fresh) {
    const g = this.game; this._dropPast(); this._sgen = (this._sgen || 0) + 1; for (const s of this.soldiers) s.remove(); this.soldiers = [];
    g.enemies = g.enemies.filter((e) => !(e instanceof Soldier) || e.tag === 'garrison');
    g.sanctum.setState('ruined'); g.sanctum.burn(0); g.sanctum.showRings(false); this._clearDebris();
    for (const n of g.npcs) n.setOffstage?.(false);
    g.regions?.setEra(false); g.bison.noMount = false;
    if (this.rhea) { this.rhea.leave?.(); this.rhea.placeAt(V(P.village.x - 9, 0, P.village.z + 8), 0.6); }
    const M = g.companion, N = g.companion2;
    if (fresh || !this.met()) { for (const n of [M, N]) if (n) { n.leave(); n.setOffstage(true); } }
    else if (g.quests.started('c1_maps') && !g.quests.done('c1_maps')) this.pages(g.quests.is('c1_maps', 0));
    g.sky.weatherTimer = rand(200, 400);
    this.path.place(); this.ch4.place(); this.ch5.place(); this.journey.place();
  }
  // ---- helpers the quests use ----
  bisonHome() {
    const g = this.game, b = g.bison, p = g.sanctum.stableSpot; if (b.rider) return;
    if (b.present && b.pos.distanceTo(p) < 40) return;
    this.placeBison(p.clone().setX(p.x + 1), Math.PI / 2);
  }
  placeBison(p, yaw, mode = 'wait') {
    const b = this.game.bison; if (b.rider) b.dismount(true);
    b.pos.set(p.x, this.game.collision.groundAt(p.x, p.z, (p.y || 0) + 3), p.z); b.yaw = b.lastYaw = yaw; b.vel.set(0, 0, 0); b.vy = 0; b.gSpeed = 0;
    b.air = false; b.airK = 0; b.root.visible = true; b.mode = mode; b.spot = null; b.script = {};
    b._hid = null; b._hidSpot = null;   // a scene that puts it somewhere wants it seen there: no longer stepping out of the picture for a talk (it stayed undrawn whenever the camera looked at it)
  }
  toDusk() {
    const g = this.game, c = g.cinema;
    g.quests.start('p_seal');
    c.play(async (c) => {
      await c.fade(1, 0.8); g.sky.time = 20.6; g.sky.envTimer = 0; g.sky.setWeather('clear');
      const sefa = g.npcById.sefa; sefa.placeAt(g.sanctum.spots.door, 0);
      if (g.player.mount) g.bison.dismount();
      g.player.place(S0.x + 0.4, S0.z + 9.6, Math.PI); this.placeBison(g.sanctum.stableSpot.clone().setX(g.sanctum.stableSpot.x + 1), Math.PI / 2);
      for (const n of this.trainees) n.char.pose = null;
      c.shot(V(S0.x + 30, g.sanctum.base + 14, S0.z + 40), V(S0.x, g.sanctum.base + 8, S0.z), { to: V(S0.x + 18, g.sanctum.base + 9, S0.z + 30), dur: 6 });
      c.mood('hope'); await c.fade(0, 1.4);
      await c.card('', 'הלילה יורד על מקדש האוויר', '', 2.6);
      await c.wait(1.5);
    });
  }
  nearestFoe(tag) { const p = this.game.player.pos; let best = null, bd = 1e9; for (const e of this.game.enemies) if (e.alive && e.tag === tag) { const d = e.pos.distanceTo(p); if (d < bd) { bd = d; best = e; } } return best ? best.center : null; }
  // (they come one by one, a frame or more apart; asked twice for the same squad meanwhile: the same squad)
  _soldiers(n, tag, at, o = {}) { const M = this._making ||= {};
    if (M[tag] && performance.now() - M[tag].t0 > 20000) delete M[tag];   // (a squad that never finished loading does not block the next one forever)
    if (!M[tag]) { const p = this._squad(n, tag, at, o).finally(() => { if (M[tag] === p) delete M[tag]; }); p.t0 = performance.now(); M[tag] = p; }
    return M[tag]; }
  async _squad(n, tag, at, o) {
    const g = this.game, out = [], gen = this._sgen || 0;
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), r = o.spread ?? 4, p = V(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
      const s = await Soldier.create(g, p, { tag, passive: o.passive, yaw: o.yaw, hp: i === 0 && o.officer ? 140 : 70, dmg: o.dmg, cape: i === 0 && o.officer ? 0x1a0c0a : undefined, capeLen: 1.1, prep: (ch) => dress(ch, 'fire', i === 0 && o.officer ? 'officer' : 'soldier') });
      if (gen !== (this._sgen || 0)) { s.remove(); break; }   // the story moved on meanwhile
      g.enemies.push(s); this.soldiers.push(s); out.push(s);
    }
    return out;
  }
  // the attack: night, fire on the roofs, soldiers in the courtyard, the monks fighting beside you (also rebuilt when a save is loaded mid-fight)
  async attackSetup(withFoes) {
    const g = this.game, s = g.sanctum.spots; g.sky.time = Math.max(g.sky.time, 21) % 24 < 5 ? g.sky.time : 21.6; g.sanctum.burn(1); g.audio.setMood('battle');
    for (const id of ['pim', ...this.trainees.map((n) => n.id)]) g.npcById[id]?.setOffstage(true);
    const def = { lio: s.ring.clone().setX(s.ring.x - 5), oren: s.court.clone().setX(s.court.x + 4), monk1: s.ring.clone().setX(s.ring.x + 6), monk2: s.gate.clone().setZ(s.gate.z - 5).setX(s.gate.x - 4) };
    for (const [id, p] of Object.entries(def)) { const n = g.npcById[id]; if (n) { n.setOffstage(false); n.placeAt(p, 0); n.o.idleClip = null; } }
    const sefa = g.npcById.sefa; if (sefa) { sefa.placeAt(s.door, 0); sefa.char.play('nervous'); }
    const varn = g.npcById.varn; if (varn) { varn.setOffstage(false); varn.placeAt(s.gate, Math.PI); }
    if (withFoes) { const left = 5 - (g.quests.state.p_attack?.n || 0); if (left > 0 && !g.enemies.some((e) => e.alive && e.tag === 'ash')) await this._soldiers(left, 'ash', s.ring, { spread: 6 }); }
  }
  // the stable: the roof has fallen in on the bison, burning; two soldiers guard it
  async stableSetup(noFoes) {
    const g = this.game, st = g.sanctum.stableSpot, b = g.bison;
    this.placeBison(st.clone().setX(st.x + 1), Math.PI / 2); b.noMount = true;
    if (!this.debris) {
      const grp = new THREE.Group(), mat = new THREE.MeshStandardMaterial({ color: 0x2a1a10, roughness: 1, emissive: 0xff5a10, emissiveIntensity: 0.35 });
      const parts = [];
      for (let k = 0; k < 7; k++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 4.2 + (k % 3), 7), mat); m.rotation.set(Math.PI / 2 + rand(-0.4, 0.4), rand(0, 3.14), rand(-0.3, 0.3)); m.position.set(rand(-1.6, 1.6), 1.8 + rand(0, 1.4), rand(-1.6, 1.6)); m.castShadow = true; grp.add(m); parts.push(m); }
      grp.position.copy(b.pos); g.scene.add(grp);
      const t = { grp, parts, pos: b.pos.clone(), center: b.pos.clone().setY(b.pos.y + 2.4), radius: 2.4, hit: (d, el, dir, k, src) => { if (!g.quests.is('p_attack', 3) || !src?.isPlayer) return; if (el === 'air' || el === 'water' || k >= 6) this._blowDebris(dir); } };
      this.debris = t;
    }
    this.debris.grp.visible = true;
    if (!noFoes && !g.quests.done('p_attack') && g.quests.stageOf('p_attack') && g.quests.state.p_attack.stage <= 2) {
      const left = 2 - (g.quests.is('p_attack', 2) ? (g.quests.state.p_attack?.n || 0) : 0);
      if (left > 0 && !g.enemies.some((e) => e.alive && e.tag === 'stableguard')) await this._soldiers(left, 'stableguard', st.clone().setX(st.x + 8), { spread: 2.5, officer: true, dmg: 8 });
    }
  }
  _blowDebris(dir) {
    const g = this.game, t = this.debris; if (!t?.grp.visible) return;
    g.audio.play('airBlast', t.pos); g.audio.play('bisonCall', t.pos);
    const d = (dir?.clone() || V(1, 0, 0)).setY(0).normalize();
    for (const m of t.parts) { const v = d.clone().multiplyScalar(rand(8, 14)).add(V(rand(-3, 3), rand(5, 9), rand(-3, 3))); const w = V(rand(-6, 6), rand(-6, 6), rand(-6, 6)); const p0 = m.position.clone().add(t.grp.position); const mm = m.clone(); mm.position.copy(p0); g.scene.add(mm); let life = 2.2;
      g.magic.add({ update: (dt) => { life -= dt; v.y -= 18 * dt; mm.position.addScaledVector(v, dt); mm.rotation.x += w.x * dt; mm.rotation.y += w.y * dt; const gy = g.terrain.heightAt(mm.position.x, mm.position.z); if (mm.position.y < gy + 0.2) { mm.position.y = gy + 0.2; v.multiplyScalar(0.4); v.y = Math.abs(v.y) * 0.3; } if (life <= 0) { g.scene.remove(mm); return false; } return true; } }); }
    g.particles.emit({ pos: t.center, count: 90, radius: 2, spread: 0.6, vel: d.clone().multiplyScalar(8).setY(3), life: [0.6, 1.4], size: [0.3, 1.4], color: 0xf2f8ff, alpha: [0.6, 0], sprite: 'streak', drag: 1.2 });
    g.particles.emit({ pos: t.center, count: 40, radius: 2, vel: V(0, 4, 0), life: [0.5, 1.2], size: [0.15, 0.03], color: 0xffa040, intensity: 3, alpha: [1, 0], sprite: 'spark', add: true });
    t.grp.visible = false;
    g.quests.event('interact', { id: 'debris' });
    this.freeKelo(); this.scene('keloFreed');
  }
  freeKelo(place) { const g = this.game; g.bison.noMount = false; if (this.debris) this.debris.grp.visible = false; if (place) this.bisonHome(); }
  _clearDebris() { if (this.debris) { this.debris.grp.removeFromParent(); this.debris = null; } }
  targets() { return [...(this.debris?.grp.visible ? [this.debris] : []), ...this.ch4.targets(), ...this.ch5.targets()]; }
  storm() { const g = this.game; g.sky.setWeather('storm'); g.sky.weatherTimer = 99999; this.stormT = 0; g.water?.setSea(0.7); }
  stormPoint() { return V(60, 16, 336); }   // out over the great southern sea
  inStorm() { const p = this.game.player.pos, s = this.stormPoint(); return Math.hypot(p.x - s.x, p.z - s.z) < 60; }
  joinParty() { const g = this.game; g.flag('partyMet', 1); for (const n of [g.companion, g.companion2]) if (n) { n.setOffstage(false); n.join(); } g.state.flags.tamParty = 1; }
  patrolSetup() { const g = this.game; const left = 5 - (g.quests.state.c1_patrol?.n || 0); if (left > 0 && !g.enemies.some((e) => e.alive && e.tag === 'patrol')) return this._soldiers(left, 'patrol', V(P.village.x + 38, 0, P.village.z - 8), { spread: 5, officer: true, dmg: 9 }); }
  // ---- the ice sphere ----
  makeSphere(center, r = 7) {
    const g = this.game; this.clearSphere();
    const grp = new THREE.Group(); grp.position.copy(center); g.scene.add(grp);
    // a lumpy, uneven block of ice (not a perfect ball): a few layers of bumps, a flatter underside
    const og = new THREE.IcosahedronGeometry(r, 5), p = og.attributes.position, v = new THREE.Vector3();
    for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i); const u = v.clone().normalize();
      let n = 1 + Math.sin(u.x * 3.1 + u.y * 4.3) * Math.cos(u.z * 3.7 - u.x * 2) * 0.06 + Math.sin(u.x * 9.7 - u.z * 8.3 + u.y * 5) * 0.022 + Math.sin(u.y * 17 + u.x * 13) * Math.cos(u.z * 15) * 0.009;
      if (u.y < -0.45) n *= 1 - (-0.45 - u.y) * 0.35;
      p.setXYZ(i, v.x * n, v.y * n, v.z * n); }
    og.computeVertexNormals();
    const tex = this._iceTex || (this._iceTex = iceTextures());
    const outer = new THREE.Mesh(og, new THREE.MeshStandardMaterial({ color: 0xdff2fb, map: tex.map, bumpMap: tex.bump, bumpScale: 2.2, roughnessMap: tex.rough, roughness: 0.55, metalness: 0.05,
      transparent: true, opacity: ICE_OPA, emissive: 0x3d86b8, emissiveMap: tex.glow, emissiveIntensity: 0.35, depthWrite: true, side: THREE.FrontSide }));
    outer.renderOrder = 3; grp.add(outer);
    // inside: thick milky ice, frozen bubbles and white veins (seen faintly through the surface)
    const inner = new THREE.Mesh(new THREE.IcosahedronGeometry(r * 0.93, 2), new THREE.MeshStandardMaterial({ color: 0xeaf7ff, map: tex.map, roughness: 0.8, metalness: 0, transparent: true, opacity: ICE_IN, flatShading: true, depthWrite: false, emissive: 0x6ab8e8, emissiveIntensity: 0.25, side: THREE.BackSide }));
    inner.renderOrder = 2; grp.add(inner);
    // cracks: random walks over the surface, drawn bit by bit as the ice breaks
    const pts = [], rr = (a, b) => a + Math.random() * (b - a);
    for (let k = 0; k < 46; k++) { let a = rr(0, 6.28), e = rr(-0.9, 1.2); for (let s = 0; s < 7; s++) { const a2 = a + rr(-0.25, 0.25), e2 = e + rr(-0.22, 0.22); const P1 = V(Math.cos(e) * Math.cos(a), Math.sin(e), Math.cos(e) * Math.sin(a)).multiplyScalar(r * 1.005), P2 = V(Math.cos(e2) * Math.cos(a2), Math.sin(e2), Math.cos(e2) * Math.sin(a2)).multiplyScalar(r * 1.005); pts.push(P1, P2); a = a2; e = e2; } }
    const cg = new THREE.BufferGeometry().setFromPoints(pts); cg.setDrawRange(0, 0);
    const cracks = new THREE.LineSegments(cg, new THREE.LineBasicMaterial({ color: 0xe8fbff, transparent: true, opacity: 0.9, toneMapped: false })); cracks.renderOrder = 5; grp.add(cracks);
    // its light is one of the world's ready lights: adding a new one to the world makes the browser build every shader of the
    // game again at that very moment (the long freeze as he fell into the sea, and the flicker when the ship appeared)
    const light = g.magic.light(0x8fd8ff, 8, center, 34) || { intensity: 0, position: new THREE.Vector3() };
    this.sphere = { grp, outer, inner, cracks, light, r, center: center.clone(), n: pts.length, k: 0 };
    return this.sphere;
  }
  crackSphere(k) { const S = this.sphere; if (!S) return; S.k = k; S.cracks.geometry.setDrawRange(0, Math.floor(S.n * Math.min(1, k)) & ~1); S.light.intensity = 8 + k * 40; S.outer.material.emissiveIntensity = 0.35 + k * 1.6; S.outer.material.opacity = ICE_OPA - k * 0.14; }
  shatter() {
    const S = this.sphere, g = this.game; if (!S) return;
    const tex = this._iceTex || (this._iceTex = iceTextures());
    const mat = this._shardMat(tex);
    const geo = new THREE.DodecahedronGeometry(0.6, 0);
    for (let i = 0; i < 46; i++) {
      const n = V(rand(-1, 1), rand(-0.2, 1), rand(-1, 1)).normalize(), m = new THREE.Mesh(geo, mat); m.scale.setScalar(rand(0.5, 1.8)); m.position.copy(S.center).addScaledVector(n, S.r * 0.95); g.scene.add(m);
      const v = n.clone().multiplyScalar(rand(6, 15)).add(V(0, rand(2, 6), 0)), w = V(rand(-8, 8), rand(-8, 8), rand(-8, 8)); let life = rand(2.5, 4);
      g.magic.add({ update: (dt) => { life -= dt; v.y -= 16 * dt; m.position.addScaledVector(v, dt); m.rotation.x += w.x * dt; m.rotation.z += w.z * dt; const gy = g.terrain.heightAt(m.position.x, m.position.z); if (m.position.y < gy + 0.15) { m.position.y = gy + 0.15; v.set(v.x * 0.3, 0, v.z * 0.3); w.multiplyScalar(0.5); } if (life < 1) m.scale.multiplyScalar(1 - dt * 1.5); if (life <= 0) { g.scene.remove(m); return false; } return true; } });
    }
    g.particles.emit({ pos: S.center, count: 140, radius: S.r, spread: 0.5, radial: 6, life: [0.8, 2], size: [0.2, 0.9], color: 0xffffff, alpha: [0.9, 0], sprite: 'smoke', drag: 1.2 });
    g.particles.emit({ pos: S.center, count: 80, radius: S.r * 0.8, radial: 9, life: [0.5, 1.4], size: [0.3, 0.05], color: 0xbfe8ff, intensity: 3, alpha: [1, 0], sprite: 'crystal', add: true, drag: 1 });
    this.clearSphere();
  }
  clearSphere() { if (this.sphere) { const S = this.sphere; if (S.light.isLight) this.game.magic.freeLight(S.light); S.grp.removeFromParent(); S.outer.geometry.dispose(); S.inner.geometry.dispose(); S.cracks.geometry.dispose(); this.sphere = null; } }
  warmLook(c) { SCENES.warm(c, 0.14); }
  // behind the loading screen: one of everything the coming sea scenes will put into the world, so their shaders and
  // pictures are ready before the fall (returns the clean-up, called once they have been drawn)
  warmProps() {
    const g = this.game; if (!this.on || this._warmedProps || this.sphere || this._uw || g.quests?.done?.('n_village')) return null; this._warmedProps = true;
    const at = g.player.pos.clone(); at.y -= 40; const L = [];
    this.makeSphere(at, 7); const S = this.sphere, tex = this._iceTex;
    const sh = new THREE.Mesh(new THREE.DodecahedronGeometry(0.6, 0), this._shardMat(tex)); sh.position.copy(at); g.scene.add(sh); L.push(sh);
    const U = this.underwater(true); this.underwater(false); g.scene.add(U.grp); L.push(U.grp);
    for (const k of ['makeBoat', 'makeWarship']) { const m = SCENES[k].call(this); m.position.copy(at); if (!m.parent) g.scene.add(m); L.push(m); }
    const b = SCENES._beam.call(this, at); L.push(b.grp);
    return () => { if (this.sphere === S) this.clearSphere(); for (const o of L) { o.removeFromParent(); o.traverse((m) => m.geometry?.dispose()); } };
  }
  _shardMat(tex) { return this._shardM ||= new THREE.MeshStandardMaterial({ color: 0xe4f4fc, map: tex.map, bumpMap: tex.bump, bumpScale: 1.5, roughness: 0.45, metalness: 0.05, transparent: true, opacity: 0.93, emissive: 0x3a8ac0, emissiveIntensity: 0.3, flatShading: true }); }
  // Naor's map pages (glowing, on the ground)
  pages(on) {
    const g = this.game;
    if (!this._pages) {
      const mat = new THREE.MeshStandardMaterial({ color: 0xf2e6c4, emissive: 0xffd890, emissiveIntensity: 0.6, roughness: 0.9, side: THREE.DoubleSide });
      this._pages = [[46, 60], [-96, 22], [118, -58]].map(([x, z], i) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(0.45, 0.6), mat); m.rotation.set(-Math.PI / 2 + 0.15, 0, i); m.position.set(x, g.terrain.heightAt(x, z) + 0.06, z); g.scene.add(m); return { m, pos: m.position, i }; });
    }
    for (const p of this._pages) p.m.visible = on && !g.flag('map' + p.i);
  }
  nextPage() { const g = this.game, p = g.player.pos; let best = null, bd = 1e9; for (const q of this._pages || []) if (!g.flag('map' + q.i)) { const d = q.pos.distanceTo(p); if (d < bd) { bd = d; best = q.pos; } } return best; }
  // things to use in the world (shown as the E prompt)
  interact(p) {
    const g = this.game, Q = g.quests;
    { const i5 = this.ch5.interact(p); if (i5) return i5; }
    if (Q.is('p_melons', 0)) for (const m of g.sanctum.melons) if (!m.taken && m.pos.distanceTo(p) < 2.3) return { label: 'קטוף/קטפי מלון־שמיים', act: () => { m.taken = true; m.m.visible = false; g.audio.play('pickup'); Q.event('interact', { id: 'melon' }); } };
    if (Q.is('p_night', 0) && g.sanctum.spots.dorm.distanceTo(p) < 3.2) return { label: 'קח/י את המפה והתיק', act: () => { g.audio.play('pickup'); if (!g.inv.count('old_map')) g.inv.add('old_map'); Q.event('interact', { id: 'pack' }); g.hud.toast('🗺️ לקחת את המפה הישנה של המקדש. עכשיו — בשקט, אל הביזון.'); } };
    if (Q.is('c1_ruins', 1) && g.sanctum.memorialPos.distanceTo(p) < 3.4) return { label: 'גע/י בפעמון הרוח', act: () => Q.event('interact', { id: 'memorial' }) };
    if (Q.is('c1_maps', 0)) for (const q of this._pages || []) if (q.m.visible && q.pos.distanceTo(p) < 2.4) return { label: 'אסוף/אספי דף מפה', act: () => { g.flag('map' + q.i, 1); q.m.visible = false; g.audio.play('pickup'); Q.event('interact', { id: 'mappage' }); } };
    return null;
  }
  interceptDefeat() { return !!this.ch4?.interceptDefeat?.(); }
  // who says what when you talk to them outside a quest
  talk(npc) {
    const g = this.game, Q = g.quests, id = npc.id;
    if (this.ch5.talk(npc)) return true;
    const say = (en, he) => g.dialogue.run({ start: 'a', focus: id, nodes: { a: { who: id, en, he, next: 'end' } } }, { [id]: npc });
    if (id === 'oren') { if (Q.done('p_morning') && !Q.started('p_melons') && !Q.started('p_attack')) { g.talkTo('oren', 'oren_melons'); return true; } say(...pick([['Taste everything. Regret nothing. That is my whole philosophy.', 'לטעום הכול. לא להתחרט על כלום. זו כל הפילוסופיה שלי.'], ['If you see the bison near my melons, shout!', 'אם תראה את הביזון ליד המלונים שלי, תצעק!']])); return true; }
    if (id === 'pim') { g.talkTo('pim', 'pim_chat'); return true; }
    if (id === 'sefa') {
      if (!g.flag('sefaBond') && Q.done('p_morning') && !Q.started('p_seal')) { g.talkTo('sefa', 'sefa_bond', () => g.flag('sefaBond', 1)); return true; }
      say(...pick([['Listen to the wind, Arin. It always knows the way home.', 'תקשיב לרוח, ארין. היא תמיד יודעת את הדרך הביתה.'], ['Breathe first. Then move. Then fly.', 'קודם לנשום. אחר כך לזוז. אחר כך לעוף.']])); return true;
    }
    if (id === 'lio') { say(...pick([['Feet light, shoulders soft. The wind does the rest.', 'רגליים קלות, כתפיים רכות. הרוח עושה את השאר.'], ['The bison flew straight through the laundry again this morning.', 'הביזון עף שוב ישר דרך הכביסה הבוקר.']])); return true; }
    if (id === 'monk1') { say('The library has eleven thousand scrolls. Nine thousand of them are about wind. The rest are about soup.', 'בספרייה יש אחד־עשר אלף מגילות. תשעת אלפים מהן על רוח. השאר על מרק.'); return true; }
    if (id === 'monk2') { say('Good morning, little brother. The air is clear today. A good day to fly.', 'בוקר טוב, אח קטן. האוויר צלול היום. יום טוב לעוף.'); return true; }
    if (npc.o.trainee) { say(...pick([['Sister Lio says my gusts are "enthusiastic". I think that is good?', 'האחות ליאו אומרת שהמשבים שלי "נלהבים". אני חושב שזה טוב?'], ['Will you show us the double spin later, Arin?', 'תראה לנו אחר כך את הסיבוב הכפול, ארין?'], ['My arms are tired. My wind is not. That is the secret.', 'הידיים שלי עייפות. הרוח שלי לא. זה הסוד.']])); return true; }
    if (id === 'varn') { say('Run while you can, child. The Throne is patient.', 'רוץ כל עוד אתה יכול, ילד. הכס סבלני.'); return true; }
    if (id === 'tam') { if (this.ch >= 1 && !Q.started('c1_maps')) g.talkTo('tam', 'tam_maps_offer'); else g.talkTo('tam', 'tam_chat'); return true; }
    if (id === 'miraw') { g.talkTo('miraw', 'mira_chat'); return true; }
    if (id === 'rhea' && this.rhea) { say(...pick([['Travellers with a sky bison? Now I have seen everything.', 'מטיילים עם ביזון שמיים? עכשיו ראיתי הכול.'], ['If you ever cross the Ember Coast, keep your head down. Trust me.', 'אם תחצו פעם את אומת האש, תורידו את הראש. תסמכו עליי.']])); return true; }
    if (id === 'ivo' && this.ch >= 1) { say(...pick([['The old books speak of you, Arin. I never thought I would read them aloud again.', 'הספרים העתיקים מדברים עלייך, ארין. לא חשבתי שאקרא אותם שוב בקול.'], ['The Quieting grows. Be careful out there.', 'ההשתקה מתפשטת. תיזהר שם בחוץ.']])); return true; }
    return false;
  }
  respawnPoint() { if (this.on && this.ch === 2) return this.path.respawn(); if (this.on && this.ch === 3) return this.ch4.respawn(); if (this.on && this.ch === 4) return this.ch5.respawn(); if (this.isPast()) return this.game.sanctum.spots.court; if (this.on && this.ch === 0) { const S = P.south; return V(S.x, S.h, S.z); } return null; }
  // ---- every frame ----
  update(dt) {
    const g = this.game, Q = g.quests, pl = g.player; if (!this.on || !pl) return;
    this.path.update(dt); this.ch4.update(dt); this.ch5.update(dt); this.journey.update(dt);
    if (this.sphere) this.sphere.light.position.copy(this.sphere.grp.position);
    // Mira and Naor always come along once you have met them: whatever a scene, a save or an old 'wait here' left them
    // doing, out of scenes and talks they are back at your side (and catch up if you got far ahead)
    if ((this._palT = (this._palT || 0) - dt) <= 0) { this._palT = 1;
      if (this.met() && !this.isPast() && !g.cinema.active && !g.dialogue.active && !pl.dead) for (const n of [g.companion, g.companion2]) {
        if (!n || n.inParty || n.held || n.offstage || n.seat || n.bent || n.downed) continue;
        n.join(); if (n.pos.distanceTo(pl.pos) > 25 && !pl.mount && !pl.gliding && !pl.flying) n.teleportNear(); } }
    const b = g.bison;
    if (b.mode === 'script' && !b.script?.goal && !b.air && !g.cinema.active) b.mode = 'wait';
    // the ice floating in the sea: it rocks on the swell, and the boy and his bison inside with it
    if (this.float && this.sphere && !this.sphere.k) { const F = this.float, S = this.sphere, t = performance.now() / 1000, y = F.y0 + Math.sin(t * 0.7) * 0.22;
      S.grp.position.y = y; S.center.y = y; S.grp.rotation.z = Math.sin(t * 0.5) * 0.04; if (pl.scripted) pl.pos.copy(S.grp.position).add(F.ho); if (b.scripted) { b.still = true; b.pos.copy(S.grp.position).add(F.bo); } }
    // the council's fire bowls
    if (this.bowlsOn && this._bowls) for (const f of this._bowls) if (Math.random() < dt * 54) g.particles.emit({ pos: f, count: 2, radius: 0.3, spread: 0.2, vel: V(0, 1.6, 0), life: [0.4, 0.8], size: [0.55, 0.12], color: 0xffc070, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -1.5 });
    // the flight rings
    if (Q.is('p_flight', 1)) for (const r of g.sanctum.rings) if (r.m.visible && !r.done && pl.pos.distanceTo(r.pos) < 6.5) {
      r.done = true; r.m.visible = false; g.audio.play('level', r.pos); g.audio._tone?.({ type: 'sine', f: 660 + r.i * 110, dur: 1.2, vol: 0.12 });
      g.particles.emit({ pos: r.pos, count: 50, radius: 4.5, spread: 0.2, radial: 3, life: [0.6, 1.2], size: [0.4, 0.05], color: 0xcfeaff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, drag: 2 });
      Q.event('interact', { id: 'ring' });
    }
    // the novices' morning forms: a breath, a turn, a gust
    if (this.isPast() && !Q.started('p_attack') && this.trainees.length) {
      this.kataT = (this.kataT ?? 1) - dt;
      if (this.kataT < 0) {
        this.kataT = rand(0.7, 1.4); const n = pick(this.trainees);
        if (!n.offstage && !n.talking && n.pos.distanceTo(pl.pos) < 60) {
          const dir = V(Math.sin(n.yaw), 0.1, Math.cos(n.yaw)); n.char.pose = { kind: 'push', k: 0, dur: 0.7, aim: dir };
          g.particles.emit({ pos: n.pos.clone().setY(n.pos.y + 1.25).addScaledVector(dir, 0.6), count: 14, radius: 0.3, spread: 0.4, vel: dir.clone().multiplyScalar(7), life: [0.4, 0.8], size: [0.08, 0.7], color: 0xf2f8ff, alpha: [0.45, 0], sprite: 'streak', drag: 1.5 });
          if (Math.random() < 0.3) g.audio.play('airJump', n.pos, 0.4);
          const lio = g.npcById.lio; if (lio && Math.random() < 0.08 && lio.barkCD <= 0) { lio.barkCD = 12; lio.say(pick(KATA)); }
        }
      }
    }
    // the attack: the alarm gong, and the monks fighting beside you
    if (Q.started('p_attack') && !Q.done('p_attack') && (Q.state.p_attack.stage ?? 0) <= 3) {
      this.gongT = (this.gongT ?? 0) - dt; if (this.gongT < 0) { this.gongT = 5.5; g.audio.play('gong', V(S0.x, g.sanctum.top[2] + 6, S0.z)); }
      // they run, strike, circle and dodge on their own (see spar.js)
      const foes = g.enemies.filter((e) => e.alive && e instanceof Soldier && e.tag !== 'garrison' && !e.passive);
      const monks = ['lio', 'oren', 'monk1', 'monk2'].map((id) => g.npcById[id]).filter((n) => n && !n.offstage);
      if (foes.length && !g.cinema.active) {
        if (!g.spar) { g.spar = new Spar(g, { dmg: 3, down: 5, area: { x: S0.x, z: S0.z + 8, r: 24 } }); for (const n of monks) { n.o.idleClip = null; n.char.play(null); g.spar.monk(n); } }
        g.spar.update(dt, foes);
        this.defT = (this.defT ?? 3) - dt; if (this.defT < 0) { this.defT = rand(4, 8); const n = pick(monks); if (n && n.barkCD <= 0) { n.barkCD = 9; n.say(pick(SHOUTS)); } }
      } else if (!foes.length) g.spar = null;
    } else if (g.spar) g.spar = null;
    // the escape: fire from the ground follows the bison into the storm
    if (Q.is('p_attack', 5) && pl.mount) {
      this.stormT = (this.stormT || 0) - dt;
      const d = Math.hypot(pl.pos.x - S0.x, pl.pos.z - S0.z);
      if (this.stormT < 0 && d < 140) {
        this.stormT = rand(0.9, 1.6);
        const a = rand(0, 6.28), from = V(S0.x + Math.cos(a) * 12, g.sanctum.base + 2, S0.z + Math.sin(a) * 12);
        const aim = pl.pos.clone().addScaledVector(pl.mount.vel, 0.6).add(V(rand(-3, 3), rand(-2, 2), rand(-3, 3)));
        fireBolt(g, from, aim.sub(from).normalize(), 8, null, 26, { life: 6 });
      }
      if (Math.random() < dt * 0.25) { g.sky.flash = 1; g.audio.play('thunder'); }
    }
    // the first part happens at the Sanctum: a gentle word if you wander far
    if (this.isPast() && !Q.is('p_attack', 5) && !Q.is('p_night', 3) && !Q.is('p_night', 2) && !g.cinema.active) {
      const d = Math.hypot(pl.pos.x - S0.x, pl.pos.z - S0.z); this.farT = (this.farT || 0) - dt;
      if (d > 170 && this.farT < 0) { this.farT = 10; g.hud.toast('🌬️ הרוח קוראת לך לחזור למקדש וינדמיר'); }
    }
    if (this._uw) this._uwTick(dt);
    // the story never stalls: no main quest running and nothing on screen for a few seconds -> pick it up again
    if (!g.cinema.active && !g.dialogue.active && !Q.active.some((id) => Q.defs[id]?.main)) { this.idleT = (this.idleT || 0) + dt; if (this.idleT > 4) { this.idleT = 0; this._resume(); } } else this.idleT = 0;
    // a word from the friends in the snow
    if (!this.isPast() && g.regions?.cur === 'north' && this.met()) { this.snowT = (this.snowT ?? 20) - dt; if (this.snowT < 0) { this.snowT = 90; pick([g.companion, g.companion2])?.bark?.('snow'); } }
    if (this._pages) for (const q of this._pages) if (q.m.visible) q.m.position.y = g.terrain.heightAt(q.pos.x, q.pos.z) + 0.06 + Math.sin(performance.now() * 0.003 + q.i) * 0.03;
    if (this.debris?.grp.visible && Math.random() < 0.6) g.particles.emit({ pos: this.debris.center, count: 2, radius: 1.8, spread: 0.3, vel: V(0, 2.5, 0), life: [0.4, 0.9], size: [0.7, 0.15], color: 0xff7a26, intensity: 2.5, alpha: [1, 0], sprite: 'flame', add: true });
    if (this.sphere) { const t = performance.now() / 1000; this.sphere.inner.rotation.y = t * 0.05; if (!this.sphere.k) this.sphere.light.intensity = 7 + Math.sin(t * 1.3) * 2; }
  }
  // ---- scenes ----
  scene(name) { const f = SCENES[name]; if (!f) return Promise.resolve(); return this.game.cinema.play((c) => f(c, this.game, this)); }
  // from the storm to the north, a hundred years later (after the "100 YEARS LATER" card)
  toNorth() { return this.toSouth(); }   // (old saves: the escape of the first version)
  // where the lake gives the sphere back, a hundred years later: the sand of Corran Bay, by the water
  beachSpot() {
    const g = this.game, Sh = g.regions.southShore; if (!Sh) return g.regions.glacierSpot.clone();
    const p = Sh.shore.clone().addScaledVector(Sh.side, 16);
    for (let i = 0; i < 40 && g.terrain.heightAt(p.x, p.z) > 0.55; i++) p.addScaledVector(Sh.toLake, 1);
    p.addScaledVector(Sh.toLake, -4.5); p.y = g.terrain.heightAt(p.x, p.z); return p;
  }
  // from the bottom of the lake to the shore, a hundred years later (after the "100 YEARS LATER" card)
  // where the sphere floats, a hundred years later: in the sea off the snowy shore of Corran Bay
  seaSpot() {
    const g = this.game, Sh = g.regions.southShore; if (!Sh) return V(100, 0, 300);
    const p = Sh.shore.clone().addScaledVector(Sh.side, 44).addScaledVector(Sh.toLake, 30);   // well clear of the pier and the ship
    for (let i = 0; i < 30 && g.terrain.heightAt(p.x, p.z) > -3.5; i++) p.addScaledVector(Sh.toLake, 1);
    return p.setY(0);
  }
  async toSouth() {
    const g = this.game, Q = g.quests; g.state.flags.avatarAwake = true;   // (it woke in the storm)
    if (g.player.mount) g.bison.dismount(true);
    this.underwater(false); g.avatar?.active && this.avatarQuiet();
    g.cinema.black();
    this.setupPresent(true);
    g.water?.setSea(0); if (g.water) g.water.storm = 0;
    g.sky.time = 7.2; g.sky.setWeather('clear'); g.sky.cur = { ...g.sky.cur, cover: 0.35, rain: 0, fog: 0.0007 }; g.sky.envTimer = 0; g.sky.weatherTimer = rand(300, 500); g.audio.setMood(null);
    if (Q.started('n_awake') && !Q.done('n_awake')) delete Q.state.n_awake;
    this.beach = this.beachSpot();
    const G = this.berg = this.seaSpot(), r = 8, Sh = g.regions.southShore, f = Sh ? Sh.toLake : V(0, 0, 1), sd = V(f.z, 0, -f.x);
    // inside the floating ice: the boy curled up, the bison asleep beside him
    const c0 = V(G.x, r * 0.38, G.z), yaw = Math.atan2(-f.x, -f.z);
    g.player.scripted = true; g.bison.scripted = true;
    g.player.pos.copy(c0).addScaledVector(sd, -1.8).add(V(0, -1.1, 0)); g.player.yaw = yaw; g.player.hp = g.player.maxHp; g.cam.yaw = yaw + Math.PI;
    g.player.char.play(null, 0.1); g.player.char.pose = { kind: 'lotus', k: 1, dur: 0.5, hold: true, fist: 1 }; g.player.char.eyesClosed = 1;   // sitting upright in the ice, back straight, fists pressed together, eyes shut
    g.bison.root.visible = true; g.bison.pos.copy(c0).addScaledVector(sd, 1.9).add(V(0, -2.2, 0)); g.bison.yaw = yaw;   // lying along the ice, head to tail inside it
    this.makeSphere(c0, r);
    this.float = { y0: c0.y, ho: g.player.pos.clone().sub(c0), bo: g.bison.pos.clone().sub(c0) };
    g.save.write();
    await this.scene('century');
    await this.scene('discovery');
  }
  // the colours of the power around him: white-blue air, and those of the elements he has already learned
  powerColors() { const E = this.game.progress.el, C = [0xe8f4ff, 0x9fd8ff]; if (E.water?.learned) C.push(0x4fc3ff); if (E.fire?.learned) C.push(0xff7a2a); if (E.earth?.learned) C.push(0x8bc34a); return C; }
  // the Avatar State, ended without the usual banner (after the scene under the lake)
  avatarQuiet() { const A = this.game.avatar; if (!A) return; A.active = false; A.cool = 0; A._closing = 0; A.waking = null; A.k = 0; A._hide?.(); this.game.audio.avatarDrone?.(0); this.game.player.char.eyesClosed = 0; }
  // under the lake: blue-green murk, the surface glittering above, shafts of light, a dark backdrop past the fog
  underwater(on) {
    const g = this.game;
    g.audio.muffle = !!on;
    if (!on) {
      g.underwater = null; this._uw?.grp.removeFromParent(); this._uw?.el.remove(); this._uw = null; return;
    }
    if (this._uw) return this._uw;
    g.underwater = { r: 0.04, g: 0.2, b: 0.27, density: 0.05, exposure: 1.05 };
    const grp = new THREE.Group(); g.scene.add(grp);
    // the surface seen from below: a bright rippled sheet
    const c = document.createElement('canvas'); c.width = c.height = 256; const x = c.getContext('2d');
    x.fillStyle = '#5fb8cc'; x.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 160; i++) { x.strokeStyle = `rgba(230,255,255,${0.06 + Math.random() * 0.14})`; x.lineWidth = 0.8 + Math.random() * 1.4; x.beginPath(); const cx = Math.random() * 256, cy = Math.random() * 256, rr = 6 + Math.random() * 26; x.ellipse(cx, cy, rr, rr * 0.6, Math.random() * 3, 0, Math.PI * (0.6 + Math.random())); x.stroke(); }
    const tx = new THREE.CanvasTexture(c); tx.wrapS = tx.wrapT = THREE.RepeatWrapping; tx.repeat.set(10, 10); tx.colorSpace = THREE.SRGBColorSpace;
    const surf = new THREE.Mesh(new THREE.PlaneGeometry(260, 260), new THREE.MeshBasicMaterial({ map: tx, transparent: true, opacity: 0.85, side: THREE.DoubleSide, fog: false, depthWrite: false }));
    surf.rotation.x = Math.PI / 2; surf.position.y = -0.05; grp.add(surf);
    // the murk past the fog (so the sky never shows through the water)
    const bgGeo = new THREE.SphereGeometry(60, 32, 16), cols = [];
    const top = new THREE.Color(0.12, 0.42, 0.5), bot = new THREE.Color(0.0, 0.03, 0.06);
    for (let i = 0; i < bgGeo.attributes.position.count; i++) { const y = bgGeo.attributes.position.getY(i) / 60; const cc = bot.clone().lerp(top, Math.pow((y + 1) / 2, 1.6)); cols.push(cc.r, cc.g, cc.b); }
    bgGeo.setAttribute('color', new THREE.Float32BufferAttribute(cols, 3));
    const bg = new THREE.Mesh(bgGeo, new THREE.MeshBasicMaterial({ vertexColors: true, side: THREE.BackSide, fog: false, depthWrite: false })); bg.renderOrder = -5; grp.add(bg);
    // shafts of light slanting down from the surface
    const shafts = [];
    const sm = new THREE.MeshBasicMaterial({ color: 0x9fe8ff, transparent: true, opacity: 0.08, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false });
    for (let i = 0; i < 9; i++) { const m = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 2.6, 22, 10, 1, true), sm.clone()); m.position.set(rand(-14, 14), -11, rand(-14, 14)); m.rotation.set(rand(-0.25, 0.25), 0, rand(-0.3, 0.3)); m.renderOrder = 6; grp.add(m); shafts.push({ m, ph: rand(0, 6) }); }
    // the screen: a deep-water vignette
    const el = document.createElement('div'); el.id = 'uwOverlay';
    el.style.cssText = 'position:fixed;inset:0;pointer-events:none;z-index:14;background:radial-gradient(ellipse at 50% 10%, rgba(140,230,240,0.10), rgba(0,40,60,0.25) 55%, rgba(0,8,16,0.72) 100%);mix-blend-mode:normal;transition:opacity 1s';
    document.body.appendChild(el);
    this._uw = { grp, surf, tx, bg, shafts, el, t: 0 };
    return this._uw;
  }
  _uwTick(dt) {
    const U = this._uw; if (!U) return; const g = this.game, cam = g.camera; U.t += dt;
    U.tx.offset.set(U.t * 0.012, U.t * 0.008); U.surf.position.x = cam.position.x; U.surf.position.z = cam.position.z;
    U.bg.position.copy(cam.position);
    for (const s of U.shafts) { s.m.material.opacity = 0.05 + 0.05 * (0.5 + 0.5 * Math.sin(U.t * 0.7 + s.ph)); }
    U.grp.children.forEach((m) => { if (U.shafts.some((s) => s.m === m)) { /* shafts follow the camera loosely */ } });
    for (const s of U.shafts) { s.m.userData.base ||= s.m.position.clone(); s.m.position.x = cam.position.x + s.m.userData.base.x; s.m.position.z = cam.position.z + s.m.userData.base.z; }
    // drifting motes and rising bubbles around the camera
    const P = g.particles;
    if (Math.random() < 0.7) P.emit({ pos: cam.position.clone().add(V(rand(-8, 8), rand(-5, 3), rand(-8, 8))), count: 1, vel: V(rand(-0.1, 0.1), rand(-0.05, 0.05), rand(-0.1, 0.1)), life: [3, 5], size: [0.05, 0.05], color: 0xbfe8e0, alpha: [0.5, 0], sprite: 'glow', add: true, exact: true });
  }
  // the end of Chapter One: autosave, Chapter Two opens
  finishCh1() {
    const g = this.game, b = g.bison; b.autoCtl = null;
    g.chapters.complete(0); g.chapters.set(1);
    if (!g.quests.started('c1_world')) g.quests.start('c1_world');
    g.save.write();
    g.hud.banner('פרק 2 נפתח: מאה שנות שתיקה', 'Chapter 2 — A Hundred Years of Silence', 6);
  }
}

// ---------------- the cinematic scenes ----------------
const hp = (g, x, z, dy) => V(x, g.terrain.heightAt(x, z) + dy, z);
export const SCENES = {
  // the world before: the valley, the Sky Orders, the boy and his bison
  async opening(c, g, saga) {
    const L = P.lake, F = P.falls, B = g.sanctum.base, T3 = g.sanctum.top[2], b = g.bison, hero = g.player;
    c.black(); c.mood('mystery'); c.lock = true;   // the first three texts of the game cannot be skipped
    saga.placeBison(V(S0.x + 40, 0, S0.z), 0, 'script'); b.takeOff(9); b.pos.y = B + 28;
    let ang = 0; c.onUpdate = (dt) => { ang += dt * 0.28; b.script = { goal: V(S0.x + Math.sin(ang) * 34, B + 24, S0.z + Math.cos(ang) * 34), speed: 12 }; };
    await c.wait(0.8);
    await c.card('ELYNDRA', 'לפני מאה שנה', '', 3.6);
    c.shot(V(L.x - 110, 34, L.z + 70), V(L.x, 2, L.z), { to: V(L.x - 30, 24, L.z + 10), lookTo: V(L.x + 40, 6, L.z - 30), dur: 13 });
    await c.fade(0, 2.2);
    await c.narrate('Long ago, the four peoples of Elyndra lived in balance.', 'לפני זמן רב, ארבעת העמים של אלינדרה חיו באיזון.');
    await c.narrate('The Tide-Clans of the frozen north. The Stonehold kingdoms of the mountains. The proud people of the Ember Coast.', 'שבטי המים של הצפון הקפוא. ממלכת האדמה שבהרים. בני אומת האש הגאים.');
    c.shot(V(F.x - 60, 20, F.z + 60), V(F.x, 12, F.z), { to: V(F.x - 40, B - 6, F.z + 40), lookTo: V(S0.x, B + 10, S0.z), dur: 11 });
    await c.narrate('And high above the clouds, in the Air Temple, the Sky Orders kept the winds.', 'ובגובה, מעל העננים, במקדש האוויר, מקדשי האוויר שמרו על הרוחות.'); c.lock = false;
    c.mood('sanctum');
    c.orbit(V(S0.x, T3 + 7, S0.z), 58, 16, 2.4, 0.9, { dur: 14, fov: 46 });
    await c.wait(1.2);
    await c.narrate('Once in every generation, a child is born who can hear all four elements. The Sanctums called that child the Master of the Four Elements.', 'פעם בכל דור נולד ילד שיכול לשמוע את כל ארבעת היסודות. המקדשים קראו לו "מאסטר ארבעת היסודות".');
    // the novices at their morning forms
    c.shot(V(S0.x + 9, T3 + 2.4, S0.z + 23), V(S0.x - 1, T3 + 0.8, S0.z + 17.5), { to: V(S0.x + 5, T3 + 1.8, S0.z + 22), dur: 7, fov: 42 });
    saga.kataT = 0;
    await c.narrate('Every morning, the monks of Windmere trained with the wind.', 'בכל בוקר, נזירי וינדמיר התאמנו עם הרוח.');
    const lio = g.npcById.lio, pim = g.npcById.pim;
    if (lio) { c.closeUp(lio); await c.say(lio, 'From the breath, not from the arms. Again!', 'מהנשימה, לא מהזרועות. שוב!'); }
    c.shot(V(S0.x - 14, T3 + 5, S0.z + 26), V(S0.x, T3 + 1.5, S0.z + 11), { to: V(S0.x - 5, T3 + 2.2, S0.z + 17), dur: 9 });
    await c.wait(1.2);
    await c.narrate('This is the story of the last one.', 'זה הסיפור של האחרון שבהם.');
    c.shot(c.rel(hero, 0.5, 1.45, 1.5), c.head(hero, -0.05), { to: c.rel(hero, 0.3, 1.4, 1.1), dur: 5, fov: 38 });
    await c.wait(1.6);
    if (pim) { c.closeUp(pim); await c.say(pim, 'Arin! Arin! The bison is doing loops over the tower again!', 'ארין! ארין! הביזון שוב עושה סלטות מעל המגדל!', { face: 'smile' }); }
    // the bison comes in to land by the stable
    c.onUpdate = null; b.script = { goal: g.sanctum.stableSpot.clone().setX(g.sanctum.stableSpot.x + 1), fly: true, land: true, speed: 14 };
    c.shot(V(S0.x - 4, T3 + 2, S0.z + 14), b.pos.clone(), { follow: b, dur: 6 });
    c.shotK.look = V(0, 1, 0);
    g.audio.play('bisonCall', b.pos);
    await c.wait(3.2);
    await c.fade(1, 0.8);
    await saga.game.chapters.titleCard(c, 0);
    saga.placeBison(g.sanctum.stableSpot.clone().setX(g.sanctum.stableSpot.x + 1), Math.PI / 2);
    c.after(() => {
      g.talkTo('sefa', 'p_wake', () => { g.quests.start('p_morning'); g.save.auto(); });
      if (!g.input.isTouch) setTimeout(() => g.hud.toast('WASD תנועה · לחיצה = כוח · רווח קפיצה · Shift ריצה · E דיבור', 7), 6000);
    });
  },
  // the Ashen Host comes for the Sanctum
  async attack(c, g, saga) {
    const B = g.sanctum.base, s = g.sanctum.spots, hero = g.player, sefa = g.npcById.sefa, varn = g.npcById.varn, oren = g.npcById.oren, pim = g.npcById.pim, lio = g.npcById.lio;
    await c.fade(1, 1); c.mood('tension');
    g.sky.time = 21.6; g.sky.setWeather('cloudy'); g.sky.weatherTimer = 99999;
    if (hero.mount) g.bison.dismount();
    hero.place(S0.x + 0.5, S0.z + 9, Math.PI);
    sefa.placeAt(s.door, 0); pim.placeAt(s.gate.clone().setZ(s.gate.z - 2), 0); oren?.placeAt(s.court.clone().setX(s.court.x - 4), 0.4);
    for (const id of ['lio', 'monk1', 'monk2']) g.npcById[id]?.placeAt(s.court.clone().setX(s.court.x + (id === 'lio' ? 4 : id === 'monk1' ? 6 : -6)).setZ(s.court.z + 2), 0);
    saga.trainees.forEach((n, i) => n.placeAt(s.court.clone().setX(s.court.x - 3 + i * 2).setZ(s.court.z - 2), 0));
    const foes = await saga._soldiers(5, 'ash', s.slope.clone().setZ(s.slope.z + 6), { passive: true, spread: 4, yaw: Math.PI });
    varn.setOffstage(false); varn.placeAt(s.slope, Math.PI);
    c.shot(V(S0.x + 34, B + 12, S0.z - 18), V(S0.x, B + 6, S0.z + 4), { to: V(S0.x + 26, B + 9, S0.z - 6), dur: 8 });
    await c.fade(0, 1.6);
    await c.wait(1);
    c.shot(c.rel(pim, 0.4, 1.3, 1.3), c.head(pim), { fov: 40 });
    pim.faceYaw = pim.yaw = 0; await c.say(pim, 'Elder! Elder Sefa! Ropes and hooks on the outer terrace! Hundreds of them, climbing up!', 'זקנה! הזקנה ספה! חבלים ווים על הטרסה החיצונית! מאות מהם מטפסים!', { face: 'surprised', anim: 'nervous' });
    g.audio.play('gong', V(S0.x, g.sanctum.top[2] + 6, S0.z)); c.shake(0.15);
    varn.goTo(s.gate.clone().setZ(s.gate.z + 3)); foes.forEach((f, i) => { f.goTo(V(s.gate.x - 6 + i * 3, 0, s.gate.z + 6 + (i % 2) * 2)); f.goalYaw = Math.PI; });
    c.shot(V(S0.x - 10, B + 3, S0.z + 44), varn.pos.clone(), { follow: varn, dur: 7 }); c.shotK.look = V(0, 0.2, 0);
    await c.wait(2.5);
    await c.say(varn, 'Monks of Windmere! By decree of Sovereign Azkar Vorrath, the Sky Orders are dissolved.', 'נזירי וינדמיר! בצו הריבון אזקר וורת׳, מקדשי האוויר מפורקים.', { anim: null });
    c.closeUp(varn);
    await c.say(varn, 'Hand over the child the winds whisper about, and your Sanctum may yet stand.', 'מסרו לי את הילד שהרוחות לוחשות עליו, ואולי המקדש שלכם עוד יעמוד.', { anim: null });
    sefa.goTo(s.court.clone().setZ(s.court.z + 3)); await c.wait(0.4);
    c.closeUp(sefa, null, -1);
    await c.say(sefa, 'The winds whisper about many things, Marshal. They never whisper to tyrants.', 'הרוחות לוחשות על הרבה דברים, מרשלית. הן אף פעם לא לוחשות לעריצים.');
    c.closeUp(varn, null, 1);
    await c.say(varn, 'Then burn it.', 'אז תשרפו אותו.', { anim: null });
    c.mood('battle');
    c.shot(V(S0.x + 22, B + 7, S0.z + 30), V(S0.x, B + 9, S0.z), { to: V(S0.x + 16, B + 10, S0.z + 22), dur: 6, fov: 50 });
    for (let k = 0; k < 6; k++) {
      const f = foes[k % foes.length], tgt = g.sanctum.fires[k % g.sanctum.fires.length];
      const from = f.pos.clone().setY(f.pos.y + 1.5); fireBolt(g, from, tgt.clone().sub(from).normalize(), 0, null, 30, { big: true, scene: true, target: tgt });
      await c.wait(0.45);
      if (k === 2) { g.sanctum.burn(0.6); c.shake(0.4); }
    }
    g.sanctum.burn(1); c.flash(0.4); c.shake(0.6);
    await c.wait(1.0);
    // in the smoke and the fire, the Elder looks for the boy
    c.closeUp(sefa, null, 1);
    await c.say(sefa, 'Arin! Where is Arin?! Arin, we need you!', 'ארין! איפה ארין?! ארין, אנחנו צריכים אותך!', { face: 'concern', anim: null });
    c.closeUp(hero, null, -1);
    await c.say(hero, 'I am here, Elder Sefa! I am here!', 'אני כאן, הזקנה ספה! אני כאן!');
    // alarm, voices: the monks take their places, the novices run
    g.audio.play('gong', V(S0.x, g.sanctum.top[2] + 6, S0.z));
    oren && (await c.say(oren, 'Pim! Novices! To the caves, now! Go, go, go!', 'פים! טירונים! למערות, עכשיו! קדימה, קדימה!', { anim: 'nervous' }));
    for (const n of [pim, ...saga.trainees]) n?.goTo(s.stable.clone().setZ(s.stable.z - 20), true);
    if (lio) { c.closeUp(lio); await c.say(lio, 'Brothers, sisters! To the terraces! Not one step further!', 'אחים, אחיות! אל המרפסות! אף צעד נוסף!', { anim: null }); }
    sefa.placeAt(sefa.pos, Math.atan2(hero.pos.x - sefa.pos.x, hero.pos.z - sefa.pos.z));
    c.closeUp(sefa, hero);
    await c.say(sefa, 'Arin! When the way is clear, take the bison and fly. Whatever happens, do not look back.', 'ארין! כשהדרך תתפנה, קח את הביזון ועוף. לא משנה מה יקרה, אל תסתכל אחורה.', { face: 'concern' });
    c.closeUp(hero, sefa, -1);
    await c.say(hero, "I won't leave you!", 'אני לא אעזוב אותך!');
    c.closeUp(sefa, hero);
    await c.say(sefa, 'The world will need you more than it needs me. Go!', 'העולם יצטרך אותך יותר משהוא צריך אותי. לך!', { face: 'concern' });
    sefa.placeAt(sefa.pos, 0); c.shot(c.rel(sefa, -2.5, 1.6, -3.5), sefa.pos.clone().setZ(sefa.pos.z + 12).setY(sefa.pos.y + 1.4), { dur: 3, fov: 48 });
    sefa.char.pose = { kind: 'push', k: 0, dur: 0.8, aim: V(0, 0, 1) }; g.audio.play('airBlast', sefa.pos);
    g.particles.emit({ pos: sefa.pos.clone().setY(sefa.pos.y + 1.2), count: 120, radius: 1, spread: 0.5, vel: V(0, 0.5, 14), life: [0.5, 1.2], size: [0.1, 1.4], color: 0xf2f8ff, alpha: [0.6, 0], sprite: 'streak', drag: 1 });
    for (const f of foes) f.hit(0, 'air', V(0, 0, 1), 9, null, { quiet: true });
    c.shake(0.4); await c.wait(2);
    for (const n of [pim, ...saga.trainees]) n?.setOffstage(true);
    for (const f of foes) { f.passive = false; f.aggro = true; f.goal = null; }
    if (varn) varn.placeAt(s.gate, Math.PI);
    sefa.placeAt(s.door, 0);
    c.after(() => { g.quests.start('p_attack'); saga.attackSetup(false); g.audio.setMood('battle'); });
  },
  // the stable is burning: the Elder sends Arin to save the bison
  async stableCall(c, g, saga) {
    const sefa = g.npcById.sefa, st = g.sanctum.stableSpot, hero = g.player;
    c.shot(st.clone().add(V(14, 6, 10)), st.clone().add(V(0, 2, 0)), { to: st.clone().add(V(10, 4, 7)), dur: 5, fov: 46 });
    g.audio.play('bisonCall', st); g.sanctum.burn(1); c.shake(0.25);
    await c.wait(1.2);
    if (sefa) { c.closeUp(sefa, hero); await c.say(sefa, 'Arin! The stable roof has fallen! The bison is trapped under the fire! Save him, and fly!', 'ארין! גג האורווה קרס! הביזון לכוד מתחת לאש! תציל אותו, ותעוף!', { face: 'concern' }); }
    c.closeUp(hero, sefa, -1);
    await c.say(hero, "Bison! Hold on, I'm coming!", 'ביזון! תחזיק מעמד, אני בא!');
  },
  // the beams fly away: the bison is free
  async keloFreed(c, g, saga) {
    const b = g.bison, hero = g.player;
    c.shot(c.rel(b, 5, 2, 6), b.pos.clone().setY(b.pos.y + 2), { to: c.rel(b, 4, 2.4, 4.5), dur: 4, fov: 44 });
    g.audio.play('bisonCall', b.pos); c.shake(0.2);
    await c.wait(1);
    c.closeUp(hero);
    await c.say(hero, "Bison! I'm here, buddy. We're leaving. Now!", 'ביזון! אני כאן, חבר. אנחנו עוזבים. עכשיו!');
  },
  // into the storm: the Seal awakens, and the ice takes them
  async stillwind(c, g, saga) {
    const b = g.bison, hero = g.player;
    c.mood('epic');
    const dir = V(P.lake.x - b.pos.x, 0, P.lake.z - b.pos.z).normalize();
    b.autoCtl = { mag: 1, wish: dir, sprint: true, jumpHeld: false, down: false, camPitch: 0.22 };
    const off = dir.clone().multiplyScalar(-12).add(V(dir.z * 6, 3, -dir.x * 6));
    c.shot(b.pos.clone().add(off), b.pos.clone(), { follow: b, off, dur: 10 }); c.shotK.look = V(0, 1.5, 0);
    await c.wait(1.2);
    g.sky.flash = 1; g.audio.play('thunder');
    await c.say(hero, 'Hold on, Bison! Higher! Get above the storm!', 'תחזיק מעמד, ביזון! יותר גבוה! מעל הסערה!');
    g.sky.flash = 1.5; g.audio.play('lightning'); c.shake(0.8); c.flash(0.6);
    c.shotK.off = dir.clone().multiplyScalar(5).add(V(-dir.z * 3, 1.2, dir.x * 3)); c.shotK.look = V(0, 2.0, 0);
    await c.say(hero, 'Bison!', 'ביזון!');
    b.autoCtl.down = true;
    // the Seal: four colours wind around the boy…
    c.onUpdate = () => { for (const col of saga.powerColors()) g.particles.emit({ pos: hero.pos.clone().setY(hero.pos.y + 1.2), count: 3, radius: 1.6, spread: 0.2, life: [0.4, 0.9], size: [0.35, 0.05], color: col, intensity: 3.5, alpha: [1, 0], sprite: 'glow', add: true, swirl: 9, swirlC: hero.pos.clone().setY(hero.pos.y + 1.2) }); };
    g.audio.play('avatarOn'); g.audio.avatarDrone?.(1);
    await c.wait(1.2);
    await c.narrate('In the heart of the storm, the Fourfold Seal awoke.', 'בלב הסערה, קמע החותם הרביעי התעורר.');
    // …and the ice closes around them
    b.autoCtl = { mag: 0, wish: dir, sprint: false, jumpHeld: false, down: false, camPitch: 0.1 };
    const S = saga.makeSphere(b.pos.clone().setY(b.pos.y + 1.5), 7); S.outer.material.opacity = 0; S.inner.material.opacity = 0;
    c.orbit(b.pos.clone().setY(b.pos.y + 1.5), 22, 4, 0, 1.3, { dur: 9, fov: 50 });
    g.audio.play('ice'); let k = 0;
    c.onUpdate = (dt) => { k = Math.min(1, k + dt * 0.35); if (saga.sphere) { saga.sphere.grp.position.copy(b.pos).setY(b.pos.y + 1.5); S.outer.material.opacity = ICE_OPA * k; S.inner.material.opacity = ICE_IN * k; } g.particles.emit({ pos: b.pos.clone().setY(b.pos.y + 1.5), count: 4, radius: 7.5, spread: 0.1, life: [0.6, 1.4], size: [0.25, 0.04], color: 0xcfefff, intensity: 2.5, alpha: [1, 0], sprite: 'crystal', add: true, swirl: -4, swirlC: b.pos.clone().setY(b.pos.y + 1.5) }); };
    await c.wait(1.5); g.audio.play('ice');
    await c.narrate('Ice from the heart of the storm closed around the boy and his bison, and carried them far to the north, into a long sleep without dreams.', 'קרח מלב הסערה נסגר סביב הילד והביזון שלו, ונשא אותם הרחק צפונה, אל שינה ארוכה בלי חלומות.');
    c.flash(1.2); g.audio.play('lightning');
    await c.fade(1, 2.5);
    g.audio.avatarDrone?.(0); c.onUpdate = null; b.autoCtl = null; saga.clearSphere();
    c.keepBlack = true; c.mood('mystery');
    await c.wait(2);
    await c.card('', '100 שנים לאחר מכן', '', 5);
    c.after(() => saga.toNorth());
  },
  // that night: Arin overhears the elders, and decides to run
  async nightfall(c, g, saga) {
    const s = g.sanctum.spots, hero = g.player, b = g.bison;
    await c.fade(1, 1); c.mood('sad');
    g.sky.time = 23.2; g.sky.envTimer = 0; g.sky.setWeather('cloudy'); g.sky.weatherTimer = 99999;
    if (hero.mount) b.dismount(true);
    for (const n of saga.past) n.setOffstage(true);   // everyone has gone to bed
    const toC = V(S0.x - s.dorm.x, 0, S0.z - s.dorm.z).normalize(), hp0 = s.dorm.clone().addScaledVector(toC, 1.6);
    hero.place(hp0.x, hp0.z, Math.atan2(toC.x, toC.z));
    saga.bisonHome();
    // the Sanctum asleep under the clouds
    c.orbit(V(S0.x, g.sanctum.base + 6, S0.z), 40, 12, 0.6, 0.35, { dur: 9, fov: 46 });
    await c.fade(0, 1.6);
    await c.card('', 'מאוחר יותר באותו לילה', '', 2.2);
    // in the dark doorway of the dormitory, Arin cannot sleep
    c.shot(c.rel(hero, 0.6, 1.5, 1.4), c.head(hero, -0.05), { to: c.rel(hero, 0.4, 1.45, 1.05), dur: 9, fov: 36 });
    await c.say(hero, '(The Master of the Four Elements… Me.)', '(מאסטר ארבעת היסודות… אני.)', { face: 'concern' });
    await c.say(hero, '(Away from the bison… away from Elder Sefa… away from everyone. Years of training, alone.)', '(רחוק מהביזון… רחוק מהזקנה ספה… רחוק מכולם. שנים של אימונים, לבד.)', { face: 'concern' });
    await c.say(hero, "(I'm not ready. I don't want to be.)", '(אני לא מוכן. אני לא רוצה להיות.)', { face: 'concern' });
    // the bison, in his stable, lifts his head
    c.shot(c.rel(b, 5, 2, 6), b.pos.clone().setY(b.pos.y + 2), { to: c.rel(b, 4, 2.2, 4.5), dur: 6, fov: 44 });
    g.audio.play('bisonSnort', b.pos);
    await c.narrate('That night, while the whole Sanctum slept, Arin made a decision.', 'באותו לילה, כשכל המקדש ישן, ארין קיבל החלטה.');
    await c.fade(1, 1.2);
    g.sky.time = 23.4; g.sky.envTimer = 0;
    hero.place(hp0.x, hp0.z, Math.atan2(-toC.x, -toC.z) + Math.PI);
    c.after(() => { g.quests.start('p_night'); g.save.auto(); g.hud.toast('🌙 כולם ישנים. קח/י את המפה מהמעונות והתגנב/י אל הביזון…', 6); });
  },
  // the storm over the great sea: the bison flies low, the wind will not let them turn back, the waves catch them and they
  // go under; in the deep, Arin makes the salute, sits in meditation, the Master of the Four Elements wakes and the
  // water turns to ice around the boy and his bison; the flashback; the ice sinks; a hundred years
  async sea(c, g, saga) {
    const b = g.bison, hero = g.player, W = g.water;
    c.lock = true;   // the storm, the fall into the sea and the sinking: too good to hurry - no skip button here
    await c.fade(1, 0.8);
    b.scripted = true;
    b.pos.copy(saga.stormPoint());
    c.mood('tension'); g.sky.setWeather('storm'); g.sky.weatherTimer = 99999; g.sky.time = 23.6;
    W?.setSea(1); if (W) W.storm = Math.max(W.storm, 0.85);
    if (!hero.mount) b.mount(hero);
    const A = b.pos.clone(), E = V(150, 0, 490), dir = E.clone().sub(A).setY(0).normalize(), sd = V(dir.z, 0, -dir.x), yaw0 = Math.atan2(dir.x, dir.z);
    b.autoCtl = null; b.scripted = true; b.air = true; b.airK = 1; b.mode = 'ride';
    let t = 0, along = 0, y = Math.max(A.y, 10), yT = 10, yawOff = 0, wantYawOff = 0, speed = 9, spray = 0;
    const wave = (x, z) => W ? W.waveH(x, z) : 0;
    c.onUpdate = (dt) => {
      t += dt; along += speed * dt; yawOff += (wantYawOff - yawOff) * Math.min(1, dt * 1.2);
      const x = A.x + dir.x * along + sd.x * Math.sin(t * 0.6) * 4, z = A.z + dir.z * along + sd.z * Math.sin(t * 0.6) * 4, wv = wave(x, z);
      y += (yT + wv * 0.45 + Math.sin(t * 2.1) * 0.5 - y) * Math.min(1, dt * 1.4);
      b.pos.set(x, y, z); b.yaw = yaw0 + yawOff + Math.sin(t * 1.3) * 0.18; b.roll = Math.sin(t * 1.7) * 0.25;
      if (hero.mount === b) { b.root.position.copy(b.pos); b.root.rotation.y = b.yaw; b.root.updateMatrixWorld(true); b.seatWorld(0, hero.pos); hero.yaw = b.yaw; hero.char.root.position.copy(hero.pos); hero.char.root.rotation.y = hero.yaw; }   // the rider stays in the saddle
      { const K = c.shotK; if (K?.relB) { const fy = yaw0 + yawOff, fw = V(Math.sin(fy), 0, Math.cos(fy)), sv = V(fw.z, 0, -fw.x); K.off = sv.multiplyScalar(K.relB[0]).addScaledVector(fw, K.relB[1]).add(V(0, K.relB[2], 0)); } }
      // touching the waves: spray and the slap of the water
      spray -= dt;
      if (y - 0.6 < wv && spray <= 0) { spray = 0.6; const at = V(x, wv + 0.3, z); g.audio.play('splash', at, 0.22);
        g.particles.emit({ pos: at, count: 50, radius: 2.5, spread: 0.4, vel: V(0, 5, 0), velSpread: 4, life: [0.6, 1.2], size: [0.15, 0.4], color: 0xdff4ff, alpha: [0.85, 0], sprite: 'drop', gravity: 12 });
        g.particles.emit({ pos: at, count: 14, radius: 3, radial: 4, life: [0.8, 1.5], size: [1, 3], color: 0xffffff, alpha: [0.6, 0], sprite: 'smoke', drag: 1.5 }); }
      if (Math.random() < 0.6) g.particles.emit({ pos: V(x + rand(-12, 12), y + rand(2, 8), z + rand(-12, 12)), count: 1, vel: V(rand(-3, 3), -2, rand(-3, 3)), life: [0.6, 1], size: [0.6, 1.6], color: 0xc8d4e0, alpha: [0.25, 0], sprite: 'smoke', drag: 0.5 });
    };
    // ---- the flight ----
    // shots that ride along with the bison: the offset turns with him, so whoever speaks stays in the picture
    const fshot = (who, sk, fk, uk, fov, look) => { c.shot(who.pos.clone(), who.pos.clone(), { follow: who, off: V(0, uk, 0), dur: 30, fov }); c.shotK.look = who.char?.headPos ? V(0, look.y - 1.5, 0) : look; c.shotK.relB = [sk, fk, uk]; };   // (for a person the look point is the head itself)
    fshot(b, 6, -12, 3, 50, V(0, 1.4, 0));
    await c.fade(0, 1.2);
    await c.wait(0.8); g.sky.flash = 0.6; g.audio.play('thunder', null, 0.4);
    await c.narrate('The storm found them over the great southern sea.', 'הסערה מצאה אותם מעל הים הגדול של הדרום.');
    fshot(hero, -1.9, 1.7, 1.7, 40, V(0, 1.45, 0));
    await c.say(hero, 'The wind is so strong… Hold on, Bison!', 'הרוח כל כך חזקה… תחזיק מעמד, ביזון!', { anim: null });
    await c.say(hero, 'What am I doing? Elder Sefa will wake up and find my bed empty…', 'מה אני עושה? הזקנה ספה תתעורר ותמצא את המיטה שלי ריקה…', { face: 'concern', anim: null });
    // ---- meanwhile, at the Sanctum: that same night the Ashen Host comes (Arin, out over the sea, knows nothing of it) ----
    { const fly0 = c.onUpdate; await c.fade(1, 0.8);
      g._remoteScene = true;   // the people at the Sanctum move at full rate although the player is far away
      try { await SCENES.flashback(c, g, saga); } catch (e) { console.warn('flashback', e); }
      g._remoteScene = false;
      // back over the sea: the storm as it was, the flight goes on
      g.sky.setWeather('storm'); g.sky.weatherTimer = 99999; g.sky.time = 23.6; g.sky.envTimer = 0; c.mood('tension');
      c.onUpdate = fly0; fshot(hero, -1.9, 1.7, 1.7, 40, V(0, 1.45, 0)); await c.fade(0, 1); }
    await c.say(hero, 'We have to go back. Turn around, buddy! Back to the Sanctum!', 'אנחנו חייבים לחזור. תסתובב, חבר! בחזרה למקדש!', { anim: null });
    // the bison tries to turn… the wind throws him back, lower and lower
    wantYawOff = Math.PI * 0.75; speed = 4; yT = 6;
    fshot(b, 14, 0, 2, 50, V(0, 1.5, 0));
    await c.wait(1.6);
    g.sky.flash = 0.7; g.audio.play('lightning', null, 0.35); c.flash(0.3); c.shake(0.4); wantYawOff = 0.15; speed = 10; yT = 3.2;
    await c.say(hero, "Bison, up! Fly up! …The wind won't let us!", 'ביזון, למעלה! תעוף למעלה! …הרוח לא נותנת לנו!', { anim: null });
    // skimming the waves: the camera low over the water
    fshot(b, -5, 16, 1.4, 54, V(0, 0.6, 0));
    yT = 1.6;
    await c.say(hero, "We're too low… Higher, Bison! Come on, you can do it!", 'אנחנו נמוכים מדי… יותר גבוה, ביזון! קדימה, אתה יכול!', { face: 'concern', anim: null });
    await c.wait(1.2);
    fshot(hero, -1.6, 1.9, 1.5, 42, V(0, 1.4, 0));
    await c.say(hero, 'Bison… I… I can’t hold on…', 'ביזון… אני… אני לא מצליח להחזיק…', { face: 'concern', anim: null });
    // the great wave
    fshot(b, 7, -15, 0.8, 54, V(0, 1, 0));
    yT = 2.2; speed = 6; await c.wait(1.2); g.sky.flash = 0.8; g.audio.play('thunder', null, 0.45);
    // the bison bellows once, long and afraid, before the sea takes them
    yT = 4.2; fshot(b, 2.6, 9.6, 1.5, 44, V(0, 2.9, 0)); await c.wait(0.35); b.roar(3.2, 3); c.shake(0.55); g.sky.flash = 1;   // seen from in front: the head goes up, the jaw opens wide
    for (const [w, f] of [[0.45, 0.8], [0.4, 0.9], [0.65, 0.9], [0.4, 0.75], [0.6, 0.8]]) { await c.wait(w); g.sky.flash = f; if (w === 0.65) { g.audio.play('thunder', null, 0.3); c.shake(0.4); } } await c.wait(0.6);   // lightning after lightning, so his open mouth is seen
    fshot(b, 7, -15, 0.8, 54, V(0, 1, 0));
    await c.say(hero, 'No— NO!', 'לא— לא!', { anim: null });
    // ---- the great wave breaks over them: the bison is driven down into the sea - and Arin with him, still in the saddle ----
    const fly = c.onUpdate; yT = -7; speed = 7;
    const fy0 = yaw0 + yawOff, fw = V(Math.sin(fy0), 0, Math.cos(fy0)), sv = V(fw.z, 0, -fw.x);
    const HR = hero.char.root; HR.rotation.order = 'YXZ'; hero.char.bodyFrame = true;   // limbs placed along the tilted body in the water
    let pt = 0, camP = null, camL = null, under = false, bub = 0, sinkV = 0.6, phase = 'plunge', fall = null, hoff = null;
    const camTo = (want, look, dt, kp = 2.6, kl = 5) => { camP = camP ? camP.lerp(want, 1 - Math.exp(-dt * kp)) : want.clone(); camL = camL ? camL.lerp(look, 1 - Math.exp(-dt * kl)) : look.clone(); c.shotK.from.copy(camP); c.shotK.look.copy(camL); };
    const bubbles = (n, sz = 1) => g.particles.emit({ pos: hero.char.headPos.clone().add(V(rand(-0.08, 0.08), 0.02, rand(-0.08, 0.08))), count: n, radius: 0.08, vel: V(0, 1.6, 0), velSpread: 0.5, life: [1.2, 2.2], size: [0.03 * sz, 0.09 * sz], color: 0xe8fbff, alpha: [0.85, 0], sprite: 'glow', add: true, swirl: 1.5, swirlC: hero.pos.clone() });
    const seat = () => { b.root.position.copy(b.pos); b.root.rotation.y = b.yaw; b.root.updateMatrixWorld(true); b.seatWorld(0, hero.pos); hero.yaw = b.yaw; HR.position.copy(hero.pos); HR.rotation.y = hero.yaw; };
    c.shot(b.pos.clone().addScaledVector(fw, 10.5).addScaledVector(sv, -6).add(V(0, 3.4, 0)), b.pos.clone().add(V(0, 2, 0)), { dur: 999, fov: 50 });
    b.roar(3.6, 3); g.sky.flash = 1;   // he bellows as he falls: seen from in front, the mouth wide open, until the sea closes over him
    c.onUpdate = (dt) => {
      pt += dt;
      if (!under && Math.random() < dt * 2.2) g.sky.flash = Math.max(g.sky.flash, 0.85);
      if (!under) {   // the wave crashes down on them: it tears Arin out of the saddle - he slips off the bison's side and falls
        fly(dt); b.pitch = -0.25;
        const wv = wave(b.pos.x, b.pos.z);
        if (!fall && pt > 0.6) { b.dismount(true); hero.mount = null; b.rider = null; hero.scripted = true; hero.char.play(null, 0.3); fall = { v: sv.clone().multiplyScalar(-4.2).addScaledVector(fw, speed * 0.4).setY(1.2), rx: 0 };
          hero.char.pose = { kind: 'drown', k: 0, dur: 0.7, hold: true, current: 0.5 }; g.audio.play('dash', hero.pos, 0.5); }
        if (fall) { fall.v.y -= 9.8 * dt; hero.pos.addScaledVector(fall.v, dt); fall.rx = Math.min(1, fall.rx + dt * 1.4);
          HR.position.copy(hero.pos); HR.rotation.y = hero.yaw; HR.rotation.x = -0.7 * fall.rx; HR.rotation.z = 0.25 * fall.rx; }
        camTo(b.pos.clone().addScaledVector(fw, 10).addScaledVector(sv, -5.5).setY(Math.max(wv + 1.7, b.pos.y + 3)), b.pos.clone().addScaledVector(fw, 2.2).add(V(0, 2, 0)), dt, 3.4, 6);
        if ((fall && hero.char.headPos.y < wave(hero.pos.x, hero.pos.z) - 0.2) || pt > 3.5) {
          under = true; pt = 0; const at = V(b.pos.x, wv + 0.2, b.pos.z);
          g.audio.play('splash', at, 0.3); c.shake(0.3);
          g.particles.emit({ pos: at, count: 120, radius: 2.2, spread: 0.3, vel: V(0, 7, 0), velSpread: 4, life: [0.8, 1.5], size: [0.12, 0.36], color: 0xe6f6ff, alpha: [0.9, 0], sprite: 'drop', gravity: 13 });
          g.particles.emit({ pos: at, count: 18, radius: 2.6, radial: 3, life: [1.0, 2.0], size: [1.2, 3.4], color: 0xf2f8ff, alpha: [0.5, 0], sprite: 'smoke', drag: 1.6 });
          saga.underwater(true); hero.char.eyesClosed = 1;   /* the eyes shut as the sea closes over him, and stay shut */
          { const ov = document.getElementById('uwOverlay'); if (ov) { ov.style.opacity = '0'; requestAnimationFrame(() => { ov.style.opacity = '1'; }); } }
          b.pos.y -= wv; camP && (camP.y -= wv); camL && (camL.y -= wv); if (!fall) seat(); else { hero.pos.y -= wv; hoff = hero.pos.clone().sub(b.pos); HR.position.copy(hero.pos); }
          g.audio.play('bubbles', null, 0.35); bubbles(30, 1.4);
        }
        return;
      }
      // under the water: still on his bison's back, limp, eyes shut - the two of them sink together into the dark
      sinkV += (0.32 - sinkV) * Math.min(1, dt * 0.8);
      b.pos.y -= dt * sinkV; b.pos.addScaledVector(fw, dt * Math.max(0, 2.2 - pt * 0.9)); b.pitch += (0.08 - (b.pitch || 0)) * Math.min(1, dt); b.roll = (b.roll || 0) * Math.exp(-dt) + Math.sin(pt * 0.4) * 0.04 * dt;
      b.yaw += dt * 0.03; if (!hoff) seat(); else { hoff.lerp(sv.clone().multiplyScalar(-4.6).addScaledVector(fw, 0.8).setY(0.9), Math.min(1, dt * 1.1)); hero.pos.copy(b.pos).add(hoff); HR.position.copy(hero.pos); HR.rotation.x += (-1.15 - HR.rotation.x) * Math.min(1, dt * 1.2); HR.rotation.z += (0.3 - HR.rotation.z) * Math.min(1, dt); }   // limp beside his bison, drifting down on his back hero.char.eyesClosed = 1;
      bub -= dt; if (bub <= 0) { bub = rand(1.0, 2.0); bubbles(Math.round(rand(2, 5)), 0.9); }
      if (Math.random() < 0.4) g.particles.emit({ pos: b.pos.clone().add(V(rand(-1.5, 1.5), 1.8, rand(-1, 1))), count: 1, vel: V(rand(-0.2, 0.2), rand(1, 2), rand(-0.2, 0.2)), life: [1.5, 2.6], size: [0.08, 0.2], color: 0xe8fbff, alpha: [0.5, 0], sprite: 'glow' });
      const k = clamp(pt / 4, 0, 1);
      camTo(b.pos.clone().addScaledVector(sv, -(7 + 3 * k)).addScaledVector(fw, 2 - 3 * k).setY(b.pos.y + 1.6 - 1.2 * k), b.pos.clone().add(V(0, 1.0, 0)).addScaledVector(sv, hoff ? -1.8 : 0), dt, 1.4, 3);
      if (pt > 1.2) phase = 'sink';
    };
    await c.wait(1.0);
    for (let i = 0; i < 80 && !under; i++) await c.wait(0.1);
    await c.wait(4.2);
    // ---- under the sea ----
    c.onUpdate = null; g.sky.flash = 0;
    // his hands slip from the saddle: he floats up off his bison's back, and the bison sinks on just below him
    if (hero.mount) { b.dismount(true); b.seatWorld(0, hero.pos); hero.yaw = b.yaw; } hero.scripted = true; b.scripted = true; hero.char.play(null, 0.6);
    hero.char.pose = { kind: 'drown', k: 0, dur: 1.6, hold: true, current: 0.5 }; hero.char.eyesClosed = 1;
    HR.position.copy(hero.pos); const rx0 = HR.rotation.x, rz0 = HR.rotation.z;   // he rights himself slowly in the water, no snap
    const U = hero.pos.clone().setY(0), floor = g.terrain.heightAt(U.x, U.z), deep = Math.max(floor + 4, -16);
    if (!under) saga.underwater(true);
    // (the ice is made now, invisible, so nothing has to be built in the middle of the moment)
    const mid0 = U.clone().setY(deep + 3.5), S = saga.makeSphere(mid0, 8); S.outer.material.opacity = 0; S.inner.material.opacity = 0; S.light.intensity = 0; S.grp.scale.setScalar(0.05);
    { const aw = b.pos.clone().sub(hero.pos).setY(0); if (aw.lengthSq() < 0.01) aw.set(1, 0, 0); aw.normalize(); b.pos.set(hero.pos.x + aw.x * 3.2, hero.pos.y - 6.2, hero.pos.z + aw.z * 3.2); b.pitch = 0; }   // the bison beside him and a little below, not under him - they go down together, apart   // the bison right there with him, just below - they go down together
    const Av = g.avatar; if (Av) Av.bodyLight.distance = 16;   // under water the awakening light reaches out into the sea
    let sinkK = 0.5, spin = 1;
    let st = 0;
    c.onUpdate = (dt) => {
      st += dt; { const e = Math.exp(-st * 0.3); HR.rotation.x = rx0 * e; HR.rotation.z = rz0 * e; }
      if (g.underwater) { const dk = clamp(-hero.pos.y / 14, 0, 1); g.underwater.density = 0.05 + 0.025 * dk; g.underwater.exposure = 1.05 - 0.28 * dk + 0.04 * Math.sin(st * 1.9); }
      if (Math.random() < 0.25) g.particles.emit({ pos: hero.pos.clone().add(V(rand(-5, 5), rand(-1, 4), rand(-5, 5))), count: 1, vel: V(0.5, rand(-0.05, 0.1), 0.25), life: [2.5, 4], size: [0.02, 0.05], color: 0xbfe8f0, alpha: [0, 0.5], sprite: 'glow', add: true, exact: true });   // motes drifting in the current
      hero.pos.y = Math.max(deep + 1.2, hero.pos.y - dt * sinkK); b.pos.y = Math.max(deep - 3, b.pos.y - dt * sinkK * 1.08); hero.yaw += dt * 0.12 * spin; b.yaw -= dt * 0.06;
      if (Math.random() < 0.5) g.particles.emit({ pos: hero.pos.clone().add(V(rand(-0.2, 0.2), 1.5, rand(-0.2, 0.2))), count: 1, vel: V(rand(-0.2, 0.2), rand(1.2, 2.2), rand(-0.2, 0.2)), life: [1.5, 2.6], size: [0.05, 0.12], color: 0xe8fbff, alpha: [0.8, 0], sprite: 'glow', add: true, exact: true });
      if (Math.random() < 0.4) g.particles.emit({ pos: b.pos.clone().add(V(rand(-1.5, 1.5), 2.2, rand(-1, 1))), count: 1, vel: V(rand(-0.2, 0.2), rand(1, 2), rand(-0.2, 0.2)), life: [1.5, 2.6], size: [0.08, 0.2], color: 0xe8fbff, alpha: [0.8, 0], sprite: 'glow', add: true, exact: true });
    };
    c.mood('mystery');
    { const aw = hero.pos.clone().sub(b.pos).setY(0).normalize(), sideOff = (d, y) => V(aw.x * d, y, aw.z * d);   // from the far side of him: the bison sinks in the gloom beyond
      c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: sideOff(3.2, 0.4), dur: 30, fov: 48 }); c.shotK.look = V(0, -0.5, 0);
      const sh = c.shotK; let pk = 0, base = c.onUpdate; c.onUpdate = (dt) => { base(dt); pk = Math.min(1, pk + dt * 0.1); if (c.shotK === sh) sh.off = sideOff(3.2 + 3.6 * pk, 0.4 + 1.6 * pk); }; }   // drawing slowly back and up as he sinks away from the light   // drawing slowly back as he sinks away
    g.audio._tone?.({ type: 'sine', f: 70, dur: 6, vol: 0.12, attack: 1.5 });
    await c.narrate('Down… down into the cold, dark water. Further and further from the light.', 'למטה… למטה אל המים הקרים והחשוכים. רחוק יותר ויותר מהאור.');
    { const tb = b.pos.clone().sub(U).setY(0).normalize(); c.shot(V(U.x - tb.x * 3 + tb.z * 1.5, deep + 0.5, U.z - tb.z * 3 - tb.x * 1.5), V(U.x, 0, U.z), { dur: 5, fov: 62 }); }   // looking up from the deep at him against the light (the bison off to the side)
    await c.wait(3.4);
    // his eyes open
    sinkK = 0.12;
    c.shot(c.rel(hero, 0.35, 1.4, 1.25), c.head(hero), { follow: hero, off: V(Math.cos(hero.yaw) * 0.35 + Math.sin(hero.yaw) * 1.25, 1.4, -Math.sin(hero.yaw) * 0.35 + Math.cos(hero.yaw) * 1.25), dur: 30, fov: 34 }); c.shotK.look = V(0, -0.02, 0);
    await c.wait(1.2); hero.char.play(null, 0.6); await c.wait(1.2);   // (the eyes stay shut - they open only when the power has woken)
    // he sits in the water, legs crossed, facing us; eyes closed, the open hands resting on his knees
    spin = 0; sinkK = 0.04; hero.char.eyesClosed = 1; { const away = b.pos.clone().sub(hero.pos).setY(0).normalize(); b.pos.addScaledVector(away, 2.5); b.pos.y -= 1.2; hero.yaw = Math.atan2(-away.x, -away.z); }   // turned away from the bison, who floats a little further back
    hero.char.pose = { kind: 'lotus', k: 0, dur: 1.2, hold: true, fist: 0 };
    const front = (d, h) => V(Math.sin(hero.yaw) * d, h, Math.cos(hero.yaw) * d);
    c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: front(3.6, 1.0), dur: 30, fov: 40 }); c.shotK.look = V(0, -0.45, 0);
    { let pk = 0; const sh = c.shotK, base = c.onUpdate; c.onUpdate = (dt) => { base(dt); pk = Math.min(1, pk + dt * 0.18); if (c.shotK === sh) sh.off = front(3.6 - 1.4 * pk, 1.0 + 0.25 * pk); }; }
    await c.wait(3.2);
    // the hands close into fists, slowly, then hard: close on the hands, so we see them clench
    { const hy = hero.char.headPos.y - hero.pos.y; c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: front(1.55, hy - 0.42), dur: 30, fov: 40 }); c.shotK.look = V(0, -0.62, 0); }
    g.audio._tone?.({ type: 'sine', f: 98, dur: 3, vol: 0.12, attack: 0.4 });
    for (let i = 1; i <= 34; i++) { hero.char.pose.fist = Math.pow(i / 34, 2.2); await c.wait(0.07); }
    // the fists slam together in front of his chest: a crack of light, and the sea shudders
    { const hands = hero.pos.clone().setY(hero.char.headPos.y - 0.42);
      hero.char.pose.fist = 1; g.audio.play('stomp', hero.pos); g.audio.play('airBlast', hero.pos); c.flash(0.35); c.shake(0.6);
      g.particles.emit({ pos: hands, count: 60, radius: 0.05, radial: 6, life: [0.3, 0.7], size: [0.07, 0.01], color: 0xffffff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true });
      g.particles.emit({ pos: hero.pos.clone().setY(hero.pos.y + 0.3), count: 70, radius: 0.6, radial: 7, life: [0.6, 1.3], size: [0.12, 0.03], color: 0xbfefff, intensity: 2, alpha: [0.9, 0], sprite: 'glow', add: true }); }
    await c.wait(0.8);
    // his face: the eyes open, and they shine
    { const hy = hero.char.headPos.y - hero.pos.y; c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: front(1.25, hy + 0.04), dur: 30, fov: 34 }); c.shotK.look = V(0, 0, 0); }
    await c.wait(1.0);
    // the power wakes slowly: the eyes, the arrows, the blue light spreading through him and out into the water
    g.state.flags.avatarAwake = true; hero.char.eyesClosed = 1; hero.char.browDown = 1;   // angry: the brows come down hard
    if (g.avatar) { g.avatar.wake(5.5, true); } else g.audio.play('avatarOn', hero.pos);
    { const hy = hero.char.headPos.y - hero.pos.y, sh = c.shotK; let pk = 0; const base = c.onUpdate;
      c.onUpdate = (dt) => { base?.(dt); pk = Math.min(1, pk + dt / 5.5); hero.char.eyesClosed = 1; if (c.shotK === sh) { sh.off = front(1.25 + 0.25 * pk, hy + 0.04); sh.look = V(0, 0, 0); }
        if (Math.random() < 0.5 * pk) g.particles.emit({ pos: hero.pos.clone().add(V(rand(-0.6, 0.6), rand(0.3, 1.6), rand(-0.6, 0.6))), count: 1, vel: V(0, rand(0.6, 1.4), 0), life: [1, 1.8], size: [0.03, 0.08], color: 0xbfe8ff, intensity: 1.5, alpha: [0.8 * pk, 0], sprite: 'glow', add: true }); }; }
    await c.wait(1.0);
    // the eyes open - and they are already the Avatar's: white-blue light
    { const base = c.onUpdate; c.onUpdate = (dt) => { base?.(dt); hero.char.eyesClosed = 0; }; } hero.char.eyesClosed = 0; c.flash(0.25);
    await c.wait(5.2);
    c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: front(3.4, 1.1), dur: 30, fov: 42 }); c.shotK.look = V(0, -0.35, 0);
    await c.narrate('And there, in the dark of the deep, the Master of the Four Elements awoke for the first time.', 'ושם, בחושך של המעמקים, מאסטר ארבעת היסודות התעורר בפעם הראשונה.');
    // the water obeys him: it turns to ice, closing around the boy and his bison
    b.still = true; const mid = hero.pos.clone().lerp(b.pos, 0.62).add(V(0, 1.0, 0)); S.grp.position.copy(mid); S.center.copy(mid);
    c.orbit(mid, 18, 1.5, 0, 0.9, { dur: 12, fov: 50 });
    let k = 0; g.audio.play('ice');
    c.onUpdate = (dt) => {
      k = Math.min(1, k + dt * 0.24); const e = 1 - Math.pow(1 - k, 3);
      S.grp.scale.setScalar(0.05 + 0.95 * e); S.outer.material.opacity = ICE_OPA * Math.min(1, k * 1.6); S.inner.material.opacity = ICE_IN * Math.min(1, k * 1.6); S.light.intensity = 9 * k;
      g.particles.emit({ pos: mid, count: 4, radius: 7 * e + 0.5, spread: 0.1, life: [0.6, 1.4], size: [0.25, 0.04], color: 0xcfefff, intensity: 2.5, alpha: [1, 0], sprite: 'crystal', add: true, swirl: -4, swirlC: mid });
      for (const col of saga.powerColors()) if (Math.random() < 0.5) g.particles.emit({ pos: hero.pos.clone().setY(hero.pos.y + 1.2), count: 1, radius: 1.4, life: [0.4, 0.9], size: [0.3, 0.05], color: col, intensity: 3.5, alpha: [1, 0], sprite: 'glow', add: true, swirl: 9, swirlC: hero.pos.clone().setY(hero.pos.y + 1.2) });
    };
    await c.wait(2.4); g.audio.play('crack', mid); await c.wait(1.4); g.audio.play('ice'); await c.wait(1.8);
    c.flash(1.6); g.audio.play('shatter', mid);
    await c.fade(1, 0.8);
    // ---- the ice sinks into the dark; inside it the Avatar State keeps burning ----
    c.onUpdate = null;
    hero.char.pose = { kind: 'lotus', k: 1, dur: 1, hold: true, fist: 1 }; hero.char.eyesClosed = 0; hero.char.browDown = 0;
    S.grp.scale.setScalar(1); S.outer.material.opacity = ICE_OPA; S.inner.material.opacity = ICE_IN;
    const rest = Math.max(floor + 8 * 0.55, mid.y - 4), ho = hero.pos.clone().sub(mid), bo = b.pos.clone().sub(mid);
    const keepAv = () => { const A = g.avatar; if (!A) return; if (!A.active && !A._closing && !A.waking) A.begin(); A.charge = 100; hero.char.eyesClosed = 0; };
    c.onUpdate = (dt) => { keepAv(); const y = Math.max(rest, S.grp.position.y - dt * 0.6); S.grp.position.y = y; hero.pos.copy(S.grp.position).add(ho); b.pos.copy(S.grp.position).add(bo); S.light.intensity = Math.max(2, S.light.intensity - dt * 1.2); };
    c.shot(S.grp.position.clone().add(V(10, 3, 12)), S.grp.position.clone(), { follow: { pos: S.grp.position }, off: V(10, 3, 12), dur: 10, fov: 48 }); c.shotK.look = V(0, 0, 0);
    await c.fade(0, 1.4);
    await c.narrate('The ice sank into the deep. And there it kept the boy and his bison, for a hundred years.', 'הקרח שקע אל המעמקים. ושם הוא שמר על הילד והביזון שלו, במשך מאה שנה.');
    // the years go by: he sits in the ice, still, while the light of a hundred summers and winters flickers over him
    { const yearEl = document.createElement('div'); yearEl.id = 'yearCount'; document.body.appendChild(yearEl);
      const face = () => V(Math.sin(hero.yaw) * 2.6, 1.2, Math.cos(hero.yaw) * 2.6);
      c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: face(), dur: 30, fov: 40 }); c.shotK.look = V(0, -0.3, 0);
      let yt = 0; const sink = c.onUpdate;
      c.onUpdate = (dt) => { sink(dt); yt += dt; const day = 0.5 + 0.5 * Math.sin(yt * 9); S.light.intensity = 1.5 + 5 * day * day; if (g.underwater) g.underwater.exposure = 0.75 + 0.5 * day;
        if (Math.random() < 0.5) g.particles.emit({ pos: hero.pos.clone().add(V(rand(-4, 4), rand(0, 4), rand(-4, 4))), count: 1, vel: V(rand(-1.5, 1.5), rand(-0.3, 0.3), rand(-1.5, 1.5)), life: [0.4, 0.9], size: [0.05, 0.1], color: 0xcfefff, alpha: [0.7, 0], sprite: 'glow', add: true }); };
      for (let y = 1; y <= 100; y = y < 10 ? y + 1 : y + 3) {
        if (c.skipping) break;
        yearEl.textContent = 'שנה ' + Math.min(100, y); yearEl.classList.add('show');
        if (y === 40) { c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: V(Math.sin(hero.yaw + 0.9) * 7, 2.4, Math.cos(hero.yaw + 0.9) * 7), dur: 30, fov: 44 }); c.shotK.look = V(0, -0.2, 0); }
        if (y === 79) { const hy = hero.char.headPos.y - hero.pos.y; c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: V(Math.sin(hero.yaw) * 1.4, hy + 0.04, Math.cos(hero.yaw) * 1.4), dur: 30, fov: 34 }); c.shotK.look = V(0, 0, 0); }
        await c.wait(y < 10 ? 0.32 : 0.16);
      }
      yearEl.textContent = 'שנה 100'; await c.wait(1.6);
      yearEl.classList.remove('show'); setTimeout(() => yearEl.remove(), 1500); if (g.underwater) g.underwater.exposure = 1.05; }
    await c.fade(1, 2.5);
    saga.avatarQuiet();

    c.onUpdate = null; saga.underwater(false); saga.clearSphere(); hero.char.pose = null; hero.char.play(null); if (g.avatar) g.avatar.bodyLight.distance = 7; hero.char.root.rotation.x = 0; hero.char.root.rotation.z = 0; hero.char.bodyFrame = false;
    c.keepBlack = true; c.mood('mystery');
    await c.wait(1.5);
    await c.card('', '100 שנים לאחר מכן', '', 5);
    c.after(() => saga.toSouth());
  },
  // the flashback: the same night, the Ashen Host comes to the Sanctum and finds the boy gone
  async flashback(c, g, saga) {
    const s = g.sanctum.spots, B = g.sanctum.base, sefa = g.npcById.sefa, varn = g.npcById.varn, lio = g.npcById.lio, oren = g.npcById.oren, tal = g.npcById.monk1, mei = g.npcById.monk2;
    const vis = !!c.vision;   // played inside the Seal's vision window while Arin is over the sea (the sky is the sea's)
    if (!vis) { g.sky.time = 1.6; g.sky.envTimer = 0; g.sky.setWeather('cloudy'); }
    for (const n of saga.past) n.setOffstage(true);
    if (sefa) { sefa.setOffstage(false); sefa.placeAt(s.court, 0); }
    if (lio) { lio.setOffstage(false); lio.placeAt(s.court.clone().add(V(-3.8, 0, -0.4)), 0.3); }
    if (oren) { oren.setOffstage(false); oren.placeAt(s.court.clone().add(V(3.8, 0, -0.4)), -0.3); }
    if (tal) { tal.setOffstage(false); tal.placeAt(s.court.clone().add(V(-7.6, 0, 1.4)), 0.4); }
    if (mei) { mei.setOffstage(false); mei.placeAt(s.court.clone().add(V(7.6, 0, 1.4)), -0.4); }
    const gp = s.gate.clone().setZ(s.gate.z - 5);
    if (varn) { varn.setOffstage(false); varn.placeAt(gp, Math.PI); }
    let foes = [];
    const lite = g.input.isTouch || /iPhone|iPad|Android/i.test(navigator.userAgent);   // phones: a smaller crowd (memory)
    try { foes = await Promise.race([saga._soldiers(lite ? 8 : 14, 'flash', gp.clone().setZ(gp.z + 4), { passive: true, spread: 9, yaw: Math.PI }), new Promise((r) => setTimeout(() => r([]), 14000))]) || []; } catch (e) { foes = []; }
    for (const f of foes) if (f.pos.z < gp.z + 2.6) { f.pos.z = gp.z + 2.6 + Math.random() * 3; f.home?.setZ?.(f.pos.z); }   // behind their lord, never between him and the camera
    // more of the Sky Orders: monks and nuns from every hall come to stand in the courtyard
    const extra = [];
    try { await Promise.race([(async () => {
      let looks = [['Male_Adult_01', 1.76, true], ['Female_Adult_03', 1.66, false], ['Male_Adult_07', 1.8, true], ['Female_Adult_05', 1.64, false], ['Male_Adult_13', 1.74, true], ['Female_Adult_08', 1.68, false], ['Male_Adult_08', 1.72, true], ['Female_Adult_12', 1.62, false]];
      // people already loaded come first (no new models to keep in memory); phones get only four
      const have = (n) => g.humans.tpl.has(n); looks = looks.filter((l) => have(l[0])).concat(looks.filter((l) => !have(l[0])));
      if (lite) { const ld = [...g.humans.tpl.keys()].filter((n) => /^(Male|Female)_Adult_\d+$/.test(n)); looks = ld.length >= 4 ? ld.slice(0, 4).map((n, i) => [n, n.startsWith('F') ? 1.65 : 1.76, n.startsWith('M')]) : looks.slice(0, 4); }
      for (let i = 0; i < looks.length; i++) { const [av, h, bald] = looks[i]; const ch = await g.humans.make(av, av, { height: h, cape: 0xe8901c, capeLen: 0.9 }); if (bald) ch.makeBald(false); try { dress(ch, 'air', i % 3 ? 'monk' : 'teacher'); } catch (e) { /* robe */ } ch.addTo(g.scene);
        const row = i < 4 ? 0 : 1, col = (i % 4) - 1.5 + (row ? 0.5 : 0), pos = s.court.clone().add(V(col * 4.8, 0, 4.6 + row * 4.2));   // spread out, never packed together pos.y = g.collision.groundAt(pos.x, pos.z, pos.y + 2);
        extra.push({ char: ch, pos, yaw: 0, vel: V(0, 0, 0) }); } })(), new Promise((r) => setTimeout(r, 12000))]); } catch (e) { /* fewer monks */ }
    // the old lord who leads the attack: a long white beard, red, black and gold - he has come for the Avatar
    let elder = null; try { elder = await Promise.race([SCENES.makeElder.call(saga), new Promise((r) => setTimeout(() => r(null), 12000))]); } catch (e) { elder = null; }
    if (elder) { const ep = gp.clone().add(V(-1.9, 0, 1.2)); ep.y = g.collision.groundAt(ep.x, ep.z, ep.y + 3); elder.pos.copy(ep); elder.yaw = Math.PI; elder.walk = null; }
    // the firelight: a few flickering orange lights over the courtyard (they light faces, robes and walls)
    const fl = []; const flick = (t) => fl.forEach((L, i) => { if (L) L.intensity = L.userData.k * g.sanctum.burning * (0.75 + 0.25 * Math.sin(t * 13 + i * 2.1) * Math.sin(t * 7.3 + i)); });
    for (const [k, q] of [[70, s.court.clone().lerp(gp, 0.3).add(V(-6, 5, 0))], [70, s.court.clone().lerp(gp, 0.7).add(V(6, 5, 0))], [50, gp.clone().add(V(0, 4, 2))]]) { const L = g.magic.light(0xff7a30, 0, q, 40); if (L) { L.userData.k = k; fl.push(L); } }
    let ft = 0;
    const tickExtra = (dt) => { ft += dt; flick(ft);
      for (const n of extra) { n.char.root.position.copy(n.pos); n.char.root.rotation.y = n.yaw; n.char.update(dt, g.camera); }
      if (elder) { const E = elder; if (E.walk) { const d = E.walk.clone().sub(E.pos).setY(0), L = d.length(); if (L > 0.15) { d.normalize(); E.pos.addScaledVector(d, Math.min(L, 1.05 * dt)); E.yaw = Math.atan2(d.x, d.z); E.char.speed = 1.05; } else { E.walk = null; E.char.speed = 0; } } else E.char.speed = 0;
        E.pos.y = g.collision.groundAt(E.pos.x, E.pos.z, E.pos.y + 1); E.char.root.position.copy(E.pos); E.char.root.rotation.y = E.yaw; E.char.grounded = true; E.char.update(dt, g.camera); } };
    c.onUpdate = tickExtra;
    g.sanctum.burn(0.3); g._visionFire = 0.6;
    await c.card('', 'באותו לילה, במקדש וינדמיר…', '', 3);
    c.mood('tension');
    c.shot(V(S0.x + 34, B + 16, S0.z + 34), V(S0.x, B + 5, S0.z), { to: V(S0.x + 22, B + 10, S0.z + 24), dur: 8, fov: 48 });
    await c.fade(0, 1.4);
    // the old lord walks into the courtyard, slowly, and asks one thing
    if (elder) {
      elder.walk = elder.pos.clone().add(V(0, 0, -3.2)); if (sefa) elder.char.lookTarget = sefa.char.headPos;
      c.shot(elder.pos.clone().add(V(-2.6, 1.6, -3.4)), V(0, -0.1, 0), { follow: elder, off: V(-2.6, 1.6, -3.4), dur: 4, fov: 40 });
      await c.wait(2.6);
      for (let i = 0; i < 20 && elder.walk; i++) await c.wait(0.1); elder.walk = null; elder.char.speed = 0;   // he stops first: the close-up was taken while he still walked on, right into the lens (the screen went dark red and black)
      c.closeUp(elder); elder.char.play('talk', 0.3);
      await c.say(elder, 'Where is the Avatar?', 'איפה האווטאר?', { anim: 'talk' });
      if (sefa) { c.closeUp(sefa); await c.wait(1.2); }
      c.closeUp(elder, null, -1); elder.char.play('talk', 0.3);
      await c.say(elder, 'The child who carries all four elements. I know he sleeps under this roof. Bring him to me.', 'הילד שנושא את כל ארבעת היסודות. אני יודע שהוא ישן תחת הגג הזה. הביאו אותו אליי.', { anim: 'talk' });
    } else if (varn) { c.closeUp(varn); await c.say(varn, 'Where is the one who commands all four elements? We know he is here. You will not hide him from us.', 'איפה ההוא ששולט בארבעת היסודות? אנחנו יודעים שהוא כאן. אתם לא תסתירו אותו מאיתנו.', { anim: null }); }
    if (sefa) {
      c.closeUp(sefa); await c.say(sefa, 'Gone. His bed was empty tonight, and his bison with him. The wind carried him far from your reach.', 'איננו. המיטה שלו הייתה ריקה הלילה, וגם הביזון שלו איננו. הרוח נשאה אותו הרחק מהיד שלך.', { face: 'concern' });
      await c.say(sefa, 'Wherever he is, Marshal, you will never find him.', 'איפה שהוא לא יהיה, לעולם לא תמצאו אותו.');
    }
    if (elder) { c.closeUp(elder, null, -1); await c.say(elder, 'Then let the whole sky see this fire.', 'אז שכל השמיים יראו את האש הזאת.', { anim: 'talk' }); }
    if (varn) { c.closeUp(varn); await c.say(varn, 'Then this place is of no use to anyone. Burn it.', 'אז המקום הזה לא שווה כלום. תשרפו אותו.', { anim: null }); }
    c.mood('battle');
    const monks = [lio, oren, tal, mei, sefa, ...extra].filter(Boolean), shooters = foes.length ? foes : (varn ? [varn] : []);
    c.onUpdate = tickExtra;
    const bolt = (f, tgt) => { const from = f.pos.clone().setY(f.pos.y + 1.5); f.char && (f.char.pose = { kind: 'push', k: 0, dur: 0.6, aim: tgt.clone().sub(from).normalize() }); fireBolt(g, from, tgt.clone().sub(from).normalize(), 0, null, 30, { big: true, scene: true, target: tgt }); };
    const blast = (n, knock = true) => { const fwd = V(Math.sin(n.yaw), 0, Math.cos(n.yaw)); n.char.pose = { kind: 'push', k: 0, dur: 0.7, aim: fwd.clone().setY(0.05) };
      g.particles.emit({ pos: n.pos.clone().setY(n.pos.y + 1.2).addScaledVector(fwd, 0.6), count: 50, radius: 0.5, spread: 0.35, vel: fwd.clone().multiplyScalar(15).setY(0.4), life: [0.4, 0.9], size: [0.1, 1.3], color: 0xf2f8ff, alpha: [0.65, 0], sprite: 'streak', drag: 1 });
      g.particles.emit({ pos: n.pos.clone().setY(n.pos.y + 1.1).addScaledVector(fwd, 0.8), count: 12, radius: 0.4, spread: 0.3, vel: fwd.clone().multiplyScalar(11).setY(0.3), life: [0.5, 1], size: [0.5, 2.8], color: 0xe4eef8, alpha: [0.3, 0], sprite: 'smoke', drag: 1 });   // the body of the gust
      g.audio.play('airBlast', n.pos, 0.7);
      if (knock) for (const f of foes) if (f.pos.distanceTo(n.pos) < 16 && Math.random() < 0.6) f.hit?.(0, 'air', f.pos.clone().sub(n.pos).setY(0).normalize(), 9, null, { quiet: true }); };
    const shield = (n) => { const c0 = n.pos.clone().setY(n.pos.y + 1.1); n.char.pose = { kind: 'orb', k: 0, dur: 0.8 };
      g.particles.emit({ pos: c0, count: 70, radius: 1.4, life: [0.4, 0.8], size: [0.15, 0.9], color: 0xeaf4ff, alpha: [0.55, 0], sprite: 'streak', swirl: 10, swirlC: c0 }); g.audio.play('airBlast', n.pos, 0.4); };
    for (const n of monks) n.faceYaw = 0;
    // the soldiers set the roofs alight
    c.shot(V(S0.x + 22, B + 7, S0.z + 30), V(S0.x, B + 9, S0.z), { to: V(S0.x + 16, B + 10, S0.z + 22), dur: 6, fov: 50 });
    for (let k = 0; k < 4 && shooters.length; k++) { bolt(shooters[k % shooters.length], g.sanctum.fires[k % g.sanctum.fires.length]); await c.wait(0.35); if (k === 2) { g.sanctum.burn(0.7); c.shake(0.4); } }
    // the Sky Orders stand up to them
    if (lio) { c.closeUp(lio); await c.say(lio, 'Sky Orders! Defend the Sanctum!', 'מקדשי האוויר! להגן על המקדש!', { anim: null, face: 'concern' }); }
    const side = (k) => { const mz = (s.court.z + gp.z) / 2; if (k > 0) c.shot(V(S0.x - 2.6, s.court.y + 3.6, gp.z + 4), V(S0.x, s.court.y + 1, s.court.z), { to: V(S0.x + 1, s.court.y + 2.8, gp.z + 1.5), dur: 5, fov: 56 }); /* over the soldiers' heads, at the line of monks */ else c.shot(V(S0.x - 7.2, s.court.y + 3.2, mz + 2.5), V(S0.x + 0.5, s.court.y + 1.1, mz - 1), { to: V(S0.x - 5.6, s.court.y + 2.5, mz + 1), dur: 6, fov: 60 }); };
    side(1);
    for (const n of monks) { blast(n); await c.wait(0.12); }
    c.shake(0.35); await c.wait(0.4);
    // and then the lines break: every monk runs at an enemy of his own - blows of wind, fire dodged and turned aside,
    // soldiers thrown down and getting up again, all over the courtyard
    const fz = (s.court.z + gp.z) / 2, spar = new Spar(g, { scene: true, down: 2.6, area: { x: S0.x, z: fz, r: 7.5 } });
    for (const n of [lio, oren, tal, mei, ...extra]) if (n) { if (n.o) n.o.idleClip = null; n.faceYaw = n.goTo ? n.yaw : undefined; n.char.play?.(null); spar.monk(n); }
    // the heart of the fight: a point that drifts with the fighters, so the lens is always on the thick of it
    const heart = { pos: V(S0.x, s.court.y, fz) }, core = [lio, oren, tal, mei].filter(Boolean);
    c.onUpdate = (dt) => { spar.update(dt, foes); tickExtra(dt); if (core.length) { const m = V(0, 0, 0); for (const n of core) m.add(n.pos); heart.pos.lerp(m.divideScalar(core.length), 1 - Math.exp(-2 * dt)); } };
    const ring = async (x, y, z, sec, fov = 56) => { const off = V(x, y, z); c.shot(heart.pos.clone().add(off), V(0, 0.9, 0), { follow: heart, off, dur: 30, fov }); await c.wait(sec); };
    await c.wait(0.9);
    await ring(-5.5, 2.3, -5.5, 3.6);
    // in among them: at the height of the fighters, following Sister Lio, then Brother Oren
    const chase = async (n, sd, sec) => { if (!n) return; const off = V(2.8 * sd, 1.8, -3.8); c.shot(n.pos.clone().add(off), V(0, -0.35, 0), { follow: n, off, dur: 30, fov: 56 }); await c.wait(sec); };
    await chase(lio, 1, 3.4); c.shake(0.25);
    await ring(6, 2.1, -4.5, 3.4);
    await chase(tal, -1, 3);
    await ring(-3, 4.4, -7.5, 3, 58);
    if (oren) { c.closeUp(oren); await c.say(oren, 'There are too many of them! They keep coming!', 'הם יותר מדי! הם לא מפסיקים לבוא!', { anim: null, face: 'concern' }); }
    // the Marshal and the Elder: a river of fire against a wall of wind
    const lord = elder || varn; spar.lane = 3.6;   // the two of them have the middle to themselves
    if (lord && sefa) {
      const vf = lord.pos.clone().setY(lord.pos.y + 1.4), sp = sefa.pos.clone().setY(sefa.pos.y + 1.3), dv = sp.clone().sub(vf).normalize();
      c.shot(vf.clone().lerp(sp, 0.5).add(V(9, 1.5, 0)), vf.clone().lerp(sp, 0.5), { to: vf.clone().lerp(sp, 0.5).add(V(7.5, 2, 1.5)), dur: 5, fov: 52 });
      lord.char.pose = { kind: 'push', k: 0, dur: 2.4, aim: dv, hold: false }; sefa.char.pose = { kind: 'wall', k: 0, dur: 2.4 }; g.audio.play('fireCast', lord.pos); g.audio.play('fireWave', lord.pos);
      for (let i = 0; i < 26; i++) {
        g.particles.emit({ pos: vf.clone().addScaledVector(dv, 0.6), count: 10, radius: 0.25, spread: 0.12, vel: dv.clone().multiplyScalar(16), life: [0.5, 0.75], size: [0.6, 2.2], color: 0xffc060, color1: 0xc8280a, intensity: 2.6, alpha: [0.95, 0], sprite: 'flame', add: true });
        if (i % 2 === 0) g.particles.emit({ pos: sp.clone().addScaledVector(dv, -2.2), count: 5, radius: 0.7, vel: V(dv.z * (i % 4 ? 5 : -5), 3.5, -dv.x * (i % 4 ? 5 : -5)), velSpread: 1.5, life: [0.4, 0.8], size: [1.4, 0.3], color: 0xffb050, color1: 0xb0200a, intensity: 2.2, alpha: [0.9, 0], sprite: 'flame', add: true, drag: 1 });   // the flames break on the wind and are thrown aside
        const wallC = sp.clone().addScaledVector(dv, -1.6);
        g.particles.emit({ pos: wallC, count: 8, radius: 1.6, life: [0.3, 0.6], size: [0.2, 1.2], color: 0xeaf4ff, alpha: [0.5, 0], sprite: 'streak', swirl: 12, swirlC: wallC });
        await c.wait(0.08);
      }
      c.shake(0.5); g.audio.play('airBlast', sefa.pos);
      c.closeUp(sefa); await c.say(sefa, 'Brothers, sisters — save the young ones! Go! I will hold the door!', 'אחים, אחיות — הצילו את הצעירים! לכו! אני אחזיק את השער!', { face: 'concern', anim: null });
    }
    // the monks fall back to the steps, the soldiers draw up in a line again
    spar.rally((i) => s.court.clone().add(V((i % 4 - 1.5) * 3, 0, i < 4 ? 0.8 : 3.2))); foes.forEach((f, i) => { f.goalYaw = Math.PI; f.goTo(V(S0.x + (i - (foes.length - 1) / 2) * 1.9, 0, gp.z + 2.4 + (i % 2) * 1.2), true); });
    g.sanctum.burn(1); c.flash(0.4); c.shake(0.5);
    c.shot(V(S0.x - 24, B + 14, S0.z + 26), V(S0.x, B + 8, S0.z), { to: V(S0.x - 18, B + 12, S0.z + 20), dur: 6, fov: 50 });
    for (let k = 0; k < 4 && shooters.length; k++) { bolt(shooters[k % shooters.length], g.sanctum.fires[(k + 2) % g.sanctum.fires.length]); await c.wait(0.3); }
    await c.wait(1.2);
    if (sefa) {
      c.closeUp(sefa); await c.say(sefa, 'Fly, Arin. Fly far… and live.', 'עוף, ארין. עוף רחוק… ותחיה.', { face: 'concern' });
      // her last stand: she spins the air into a tornado and rises on it, between the fire and the young ones
      const base = sefa.pos.clone(), y0 = base.y, T = { on: true, h: 0, t: 0, fall: null, burn: 0 }, prevU = c.onUpdate;
      sefa.held = true; sefa.heldSpeed = 0; sefa.char.lookTarget = null; sefa.char.pose = { kind: 'raise', k: 0, dur: 1.4, hold: true };
      g.audio.play('airBlast', base); g.audio.play('glide', base);
      c.onUpdate = (dt) => { prevU?.(dt); T.t += dt;
        if (T.on) { T.h = Math.min(3.4, T.h + dt * 1.9);
          for (let i = 0; i < 4; i++) { const hh = Math.random() * (T.h + 4.5), r = 0.5 + hh * 0.5, a = Math.random() * Math.PI * 2, q = V(base.x + Math.cos(a) * r, y0 + hh, base.z + Math.sin(a) * r);
            g.particles.emit({ pos: q, count: 2, radius: 0.15, vel: V(0, 2.2, 0), life: [0.45, 0.85], size: [0.08, 1.2], color: 0xeef4ff, alpha: [0.5, 0], sprite: 'streak', swirl: 11, swirlC: V(base.x, q.y, base.z) }); }
          if (Math.random() < 0.5) g.particles.emit({ pos: base.clone().add(V(0, 0.1, 0)), count: 3, radius: 1.2, radial: 3, life: [0.5, 1], size: [0.5, 1.6], color: 0xcfc8bc, alpha: [0.3, 0], sprite: 'smoke', swirl: 6, swirlC: base, drag: 1.5 }); }
        if (T.fall) { const F = T.fall; F.v -= 9.8 * dt; sefa.pos.y = Math.max(y0, sefa.pos.y + F.v * dt); F.k = Math.min(1, F.k + dt * 1.5);
          sefa.char.root.rotation.order = 'YXZ'; sefa.char.root.rotation.x = -F.k * F.k * Math.PI / 2 * 0.97;   // falling backwards, onto the stones
          if (sefa.pos.y <= y0 + 0.01 && !F.thud) { F.thud = true; g.magic.dust?.(sefa.pos.clone(), 1); g.audio.play('land', sefa.pos, 1); c.shake(0.25); } }
        else sefa.pos.y = y0 + T.h * 0.85;
        if (T.burn > 0) { T.burn -= dt; const bp = sefa.pos.clone().add(V(0, T.fall?.thud ? 0.25 : 1.0, 0)); g.particles.emit({ pos: bp, count: 3, radius: T.fall?.thud ? 0.7 : 0.4, spread: 0.3, vel: V(0, 1.8, 0), life: [0.35, 0.7], size: [0.4, 1.2], color: 0xffb050, color1: 0xc0300a, intensity: 3, alpha: [0.9 * Math.min(1, T.burn), 0], sprite: 'flame', add: true, gravity: -2 });
          if (Math.random() < 0.3) g.particles.emit({ pos: bp, count: 1, radius: 0.4, vel: V(0, 1.5, 0), life: [1.5, 2.5], size: [0.8, 2.6], color: 0x1c1410, alpha: [0.45, 0], sprite: 'smoke', gravity: -0.3 }); } };
      // the tornado rises, and she with it
      c.shot(base.clone().add(V(9, 2.2, 7)), base.clone().add(V(0, 2.6, 0)), { to: base.clone().add(V(8, 3.4, 6)), dur: 4, fov: 50 });
      await c.wait(1.8);
      // it throws the soldiers back across the courtyard
      for (const f of foes) if (Math.random() < 0.7) f.hit?.(0, 'air', f.pos.clone().sub(base).setY(0).normalize(), 10, null, { quiet: true });
      g.audio.play('airBlast', base, 1.2); c.shake(0.4);
      if (varn) { c.closeUp(varn); await c.say(varn, 'Bring her down! All of you — fire!', 'תורידו אותה! כולכם — אש!', { anim: null, face: 'angry' }); }
      // every flame in the courtyard at once
      { const tgt = sefa.pos.clone().setY(sefa.pos.y + 1.2); c.shot(base.clone().add(V(-8, 2.5, 9)), tgt, { to: base.clone().add(V(-6.5, 3, 7.5)), dur: 4, fov: 48 });
        const all = [varn, ...foes].filter(Boolean);
        for (let k = 0; k < Math.min(7, all.length); k++) { bolt(all[k], sefa.pos.clone().setY(sefa.pos.y + 1.1)); await c.wait(0.12); } }
      await c.wait(0.45);
      // the fire takes her: the tornado breaks apart and she falls
      T.on = false; T.burn = 2.6; T.fall = { v: 0, k: 0 }; sefa.char.pose = null; c.flash(0.5); c.shake(0.6); g.audio.play('fireWave', sefa.pos); g.audio.play('hurt', sefa.pos);
      await c.wait(1.6);
      c.mood(null);
      c.shot(sefa.pos.clone().add(V(3.2, 1.6, 2.6)), sefa.pos.clone().add(V(0, 0.3, 0)), { to: sefa.pos.clone().add(V(2.8, 1.3, 2.2)), dur: 5, fov: 40 });
      await c.wait(2.6);
      c.mood('battle');
    }
    // the whole army at once: a storm of fire rolls over the courtyard, and the Sky Orders are gone
    { const mid = s.court.clone().lerp(gp, 0.45); c.shot(s.court.clone().add(V(10, 9, 17)), s.court.clone().add(V(0, 1, 1.5)), { to: s.court.clone().add(V(7, 7.5, 14)), dur: 6, fov: 58 });
      for (const f of foes) { f.faceYaw = Math.PI; f.char && (f.char.pose = { kind: 'push', k: 0, dur: 1.6, aim: V(0, 0.05, -1) }); }
      if (varn) varn.char.pose = { kind: 'push', k: 0, dur: 1.6, aim: V(0, 0.05, -1) };
      g.audio.play('fireCast', mid); g.audio.play('fireWave', mid);
      // every monk still in the courtyard is struck by the fire, falls back onto the stones and burns
      const victims = [lio, oren, tal, mei, ...extra].filter((n) => n?.char && n.char.root.visible !== false && !n.offstage), falls = [], prevU2 = c.onUpdate;
      const strike = (n) => { if (n._struck) return; n._struck = true; n.downed = true; n.held = true; n.heldSpeed = 0; n.char.pose = null; n.char.play?.(null); n.char.lookTarget = null; falls.push({ n, k: 0, burn: 2.2, yaw: n.yaw, at: n.pos.clone() }); g.audio.play('hurt', n.pos, 0.6); };
      c.onUpdate = (dt) => { prevU2?.(dt); for (const F of falls) { const n = F.n; F.k = Math.min(1, F.k + dt * 1.6); n.pos.copy(F.at); n.yaw = F.yaw; n.char.root.rotation.order = 'YXZ'; n.char.root.rotation.x = -F.k * F.k * Math.PI / 2 * 0.95;
        if (F.k >= 1 && !F.thud) { F.thud = true; g.magic.dust?.(n.pos.clone(), 0.7); }
        if (F.burn > 0) { F.burn -= dt; if (Math.random() < 0.7) g.particles.emit({ pos: n.pos.clone().add(V(0, F.thud ? 0.25 : 1, 0)), count: 2, radius: 0.5, spread: 0.3, vel: V(0, 1.6, 0), life: [0.35, 0.7], size: [0.4, 1.1], color: 0xffb050, color1: 0xc0300a, intensity: 3, alpha: [0.9 * Math.min(1, F.burn), 0], sprite: 'flame', add: true }); } } };
      for (let i = 0; i < 30; i++) {
        for (const f of foes.length ? foes : [varn].filter(Boolean)) if (Math.random() < 0.45) { const fp = f.pos.clone().setY(f.pos.y + 1.3); g.particles.emit({ pos: fp, count: 6, radius: 0.3, spread: 0.2, vel: V(rand(-1, 1), 0.5, -18), life: [0.5, 0.9], size: [0.6, 2.2], color: 0xffa040, color1: 0xc0300a, intensity: 2.4, alpha: [0.95, 0], sprite: 'flame', add: true }); }
        g.particles.emit({ pos: s.court.clone().add(V(rand(-10, 10), rand(0.3, 2.5), rand(-2, 9))), count: 12, radius: 1.8, spread: 0.4, vel: V(0, 4, 0), life: [0.7, 1.4], size: [2, 5], color: 0xffc060, color1: 0xc0300a, intensity: 4, alpha: [0.95, 0], sprite: 'flame', add: true, gravity: -3 });
        if (i % 3 === 0) g.particles.emit({ pos: s.court.clone().add(V(rand(-10, 10), 2, rand(-2, 9))), count: 2, radius: 2, vel: V(0, 2.5, 0), life: [2.5, 4], size: [3, 8], color: 0x1c1410, color1: 0x403630, alpha: [0.6, 0], sprite: 'smoke', drag: 0.5, gravity: -0.4 });
        if (i === 14) { c.flash(0.6); c.shake(0.7); }
        { const k = i - 6; if (k >= 0 && k < victims.length) strike(victims[k]); if (k + 8 >= 0 && k + 8 < victims.length && i > 6) strike(victims[k + 8]); }
        await c.wait(0.08);
      } }
    await c.wait(0.6);
    c.orbit(V(S0.x, B + 8, S0.z), 75, 26, 0.4, 0.4, { dur: 10, fov: 46 });
    if (vis) await c.narrate('Far away over the dark sea, Arin saw it all in the light of the Seal - and could do nothing.', 'רחוק מעל הים החשוך, ארין ראה הכול באור החותם — ולא יכול היה לעשות דבר.');
    else await c.narrate('The Sanctum burned that night. Arin never knew. He was already far away, over the dark sea.', 'המקדש נשרף באותו לילה. ארין אף פעם לא ידע. הוא כבר היה רחוק, מעל הים החשוך.');
    await c.fade(1, 1.2);
    g.sanctum.burn(0); for (const f of foes) { f.remove?.(); const i = g.enemies.indexOf(f); if (i >= 0) g.enemies.splice(i, 1); }
    if (sefa) { sefa.held = false; sefa.char.root.rotation.x = 0; sefa.char.root.rotation.order = 'XYZ'; }
    for (const n of [lio, oren, sefa, varn, tal, mei, ...extra]) { if (n?._struck) { n._struck = false; n.downed = false; n.held = false; n.char.root.rotation.x = 0; n.char.root.rotation.order = 'XYZ'; } }
    for (const n of [lio, oren, sefa, varn, tal, mei]) { if (n) { n.faceYaw = undefined; n.setOffstage(true); } }
    for (const L of fl) g.magic.freeLight(L); g._visionFire = 0;
    if (elder) { elder.char.root.removeFromParent(); elder.char.cape?.mesh.removeFromParent(); try { elder.char.dispose(); } catch (e) { /* */ } }
    c.onUpdate = null; for (const n of extra) { n.char.root.removeFromParent(); n.char.cape?.mesh.removeFromParent(); n.char.mantle?.mesh.removeFromParent(); try { n.char.dispose(); } catch (e) { /* */ } }
  },
  // a hundred years: the world that came after
  async century(c, g, saga) {
    c.black(); c.mood('mystery'); g.sky.time = 8.6; g.sky.envTimer = 0;
    const F = P.fire, E = P.earth, So = P.south, Vi = P.village, Vo = P.volcano, G = saga.beach || g.regions.glacierSpot, Lk = P.lake;
    // Cinderhold, under the smoke of Mount Ashfall
    c.shot(V(F.x - 250, 60, F.z - 90), hp(g, F.x, F.z, 20), { to: V(F.x - 215, 66, F.z - 50), lookTo: V(Vo.x - 60, 110, Vo.z - 40), dur: 13, fov: 52 });
    await c.fade(0, 2.2);
    await c.narrate('A hundred years passed. The Cinder Throne raised its fortresses on the shores of the great lake, under the smoke of Mount Ashfall.', 'מאה שנים חלפו. כס אומת האש הקים את מצודותיו על חופי האגם הגדול, מתחת לעשן של הר האפר.');
    // Varo-Dun, red banners on the gate
    c.shot(hp(g, E.x + 78, E.z + 22, 7), hp(g, E.x + 37, E.z, 7), { to: hp(g, E.x + 60, E.z + 10, 6), dur: 11, fov: 44 });
    await c.narrate("The stone city of Varo-Dun closed its gates, and hung the Throne's banners on its walls to survive.", 'עיר האבן וארו־דון סגרה את שעריה, ותלתה את דגלי הכס על חומותיה כדי לשרוד.');
    // Corran Bay: burnt houses by the water
    { const dir = V(0, 0, 1); const cam = V(So.x + dir.x * 44 + dir.z * 14, 8, So.z + dir.z * 44 - dir.x * 14);
      c.shot(cam, hp(g, So.x, So.z, 2), { to: cam.clone().addScaledVector(dir, -8).setY(5), dur: 10, fov: 46 }); }
    await c.narrate('Villages burned, were rebuilt, and burned again.', 'כפרים נשרפו, נבנו מחדש, ונשרפו שוב.');
    // Lumenreach: people living quietly
    c.shot(hp(g, Vi.x + 30, Vi.z + 40, 12), hp(g, Vi.x, Vi.z, 3), { to: hp(g, Vi.x + 18, Vi.z + 28, 8), dur: 10, fov: 46 });
    await c.narrate('People forgot the Sky Orders. Air wielders became a story told to children at bedtime.', 'אנשים שכחו את מקדשי האוויר. כשפי אוויר הפכו לסיפור שמספרים לילדים לפני השינה.');
    // the Sanctum, in ruins
    c.mood('sad');
    c.orbit(V(S0.x, g.sanctum.base + 6, S0.z), 46, 14, 1.2, 0.5, { dur: 10, fov: 46 });
    await c.narrate('The Windmere Sanctum fell silent.', 'מקדש וינדמיר השתתק.');
    await c.wait(1.2);
    // the sea keeps its secret… until the currents bring it to the cold shore of Corran Bay
    c.mood('mystery');
    { const B0 = saga.berg || G, f = g.regions.southShore?.toLake || V(0, 0, 1), sd = V(f.z, 0, -f.x);
      c.shot(B0.clone().addScaledVector(f, 30).addScaledVector(sd, 16).setY(6), B0.clone().setY(2.5), { to: B0.clone().addScaledVector(f, 16).addScaledVector(sd, 9).setY(3.5), dur: 13, fov: 46 }); }
    await c.narrate('And deep in the great sea, the ice kept its secret. A hundred years it drifted in the cold currents of the south… until it came to the snowy shore of Corran Bay.', 'ועמוק בים הגדול, הקרח שמר על הסוד שלו. מאה שנה הוא נסחף בזרמים הקרים של הדרום… עד שהגיע אל החוף המושלג של מפרץ קורן.');
    await c.wait(2);
    await c.fade(1, 1.6); c.keepBlack = true;
  },
  // a little canoe (the bay's own kind) for the siblings
  makeBoat() {   // a Tide-Clan canoe: a real lofted hull, painted plank strakes, thwarts and paddles
    const g = this.game, b = new THREE.Group();
    const hg = hullGeometry({ L: 5.4, B: 1.3, D: 0.62, draft: 0.32, sheer: 0.32, canoe: true, flare: 0.12, round: 0.6, bilge: 2.4, ring: 9, stations: 30 });
    hg.translate(0, -(0.62 - 0.32), 0);   // gunwale at the group's y=0 (as before)
    const tex = shipTexture('canoe').clone(); tex.needsUpdate = true; tex.repeat.set(1, 1.6);
    const hull = new THREE.Mesh(hg, new THREE.MeshStandardMaterial({ map: tex, roughness: 0.82, side: THREE.DoubleSide })); hull.castShadow = true; hull.receiveShadow = true; b.add(hull);
    const wood = new THREE.MeshStandardMaterial({ map: shipTexture('deck'), roughness: 0.85 }), dark = new THREE.MeshStandardMaterial({ color: 0x3a2818, roughness: 0.8 });
    const U = hg.userData, at = (t) => -U.L / 2 + t * U.L;
    // gunwale caps (a dark rail along the top edge)
    for (const sd of [-1, 1]) { const pts = []; for (let i = 0; i <= 24; i++) { const t = 0.02 + 0.96 * i / 24; pts.push(new THREE.Vector3(sd * U.half(t) * 1.06, U.top(t) - 0.3, at(t))); }
      const m = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.035, 5), dark); m.castShadow = true; b.add(m); }
    // floor boards and thwarts (seats)
    { const f = new THREE.Mesh(deckGeometry(hg, 0, 0.18, 0.82, -0.12 - 0.0), wood); b.add(f); }
    for (const t of [0.3, 0.52, 0.72]) { const w = U.half(t) * 2.05; const s2 = new THREE.Mesh(new THREE.BoxGeometry(w, 0.05, 0.22), wood); s2.position.set(0, -0.06, at(t)); s2.castShadow = true; b.add(s2); }
    // carved bow and stern posts, a little curl at each end
    for (const [t, d] of [[0.995, 1], [0.005, -1]]) { const c = new THREE.Mesh(new THREE.TorusGeometry(0.14, 0.03, 5, 10, Math.PI * 1.2), dark); c.position.set(0, U.top(t) - 0.24, at(t) - d * 0.06); c.rotation.set(0, Math.PI / 2, d > 0 ? -0.6 : Math.PI + 0.6); b.add(c); }
    // two paddles: one laid along the side, one in the water
    const paddle = () => { const p = new THREE.Group(); const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.022, 0.022, 1.5, 6), dark); p.add(sh);
      const bl = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), wood); bl.scale.set(0.09, 0.26, 0.02); bl.position.y = -0.85; p.add(bl); return p; };
    const p1 = paddle(); p1.position.set(0.45, -0.02, at(0.4)); p1.rotation.set(Math.PI / 2, 0, 0.08); b.add(p1);
    const p2 = paddle(); p2.position.set(-0.75, -0.25, at(0.25)); p2.rotation.set(0.5, 0, -0.55); b.add(p2);
    // furs and a net bundle in the bottom
    { const fur = new THREE.Mesh(new THREE.SphereGeometry(1, 10, 6), new THREE.MeshStandardMaterial({ color: 0xd8d0c0, roughness: 1 })); fur.scale.set(0.38, 0.1, 0.5); fur.position.set(0, -0.08, at(0.15)); b.add(fur);
      const net = new THREE.Mesh(new THREE.TorusKnotGeometry(0.12, 0.05, 30, 5), new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1 })); net.position.set(0.2, -0.05, at(0.86)); net.scale.y = 0.5; b.add(net); }
    g.scene.add(b); return b;
  },
  // a war-ship of the Cinder Throne: a long riveted iron hull with a raked bow, red boot-top, iron deck, a stepped
  // bridge with lit ports, a tall banded stack, rails, anchors and red banners
  makeWarship() {
    const g = this.game, ship = new THREE.Group(), C = (h) => new THREE.Color(h);
    const L = 42, B = 9.6, D = 6.6, draft = 2.8;
    const hg = hullGeometry({ L, B, D, draft, sheer: 1.0, stern: 0.72, flare: 0.1, round: 0.5, bilge: 2.6, ring: 14, stations: 36, boot: C(0x7a1a12), above: C(0xffffff), below: C(0x5a3a2a), bootY: 0.1, bootH: 0.4 });
    const ironTex = shipTexture('iron').clone(); ironTex.needsUpdate = true; ironTex.repeat.set(1.2, 1.2);
    const iron = new THREE.MeshStandardMaterial({ map: ironTex, roughness: 0.6, metalness: 0.45, vertexColors: true, side: THREE.DoubleSide });
    const plate = new THREE.MeshStandardMaterial({ map: shipTexture('iron'), roughness: 0.6, metalness: 0.45 });
    const win = new THREE.MeshStandardMaterial({ map: shipTexture('windows'), roughness: 0.5, metalness: 0.4, emissive: 0xffffff, emissiveMap: shipTexture('windows'), emissiveIntensity: 0.25 });
    const deckM = new THREE.MeshStandardMaterial({ map: shipTexture('iDeck'), roughness: 0.85, metalness: 0.3 });
    const red = new THREE.MeshStandardMaterial({ color: 0x8a1410, roughness: 0.85, side: THREE.DoubleSide }), gold = new THREE.MeshStandardMaterial({ color: 0xc89a3a, roughness: 0.4, metalness: 0.8 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c1918, roughness: 0.6, metalness: 0.6 });
    const add = (geo, m, x, y, z, rx = 0, ry = 0, rz = 0) => { const o = new THREE.Mesh(geo, m); o.position.set(x, y, z); o.rotation.set(rx, ry, rz); o.castShadow = true; o.receiveShadow = true; ship.add(o); return o; };
    add(hg, iron, 0, 0, 0);
    const U = hg.userData, deckY = D - draft - 0.35;
    add(deckGeometry(hg, 0, 0.01, 0.975, deckY), deckM, 0, 0, 0);
    { const rails = railGeometry(hg, 1.0, 0.04, 0.8, 22, 0.06); add(mergeGeometries(rails), dark, 0, 0, 0); }
    // the bridge: a stepped iron castle aft, ports lit from within
    const bx = (w, h, d, x, y, z, m = win) => { const bg = new THREE.BoxGeometry(w, h, d); return add(bg, m, x, y + h / 2, z); };
    bx(7.2, 3.4, 11, 0, deckY, -8.5); bx(5.6, 2.6, 7.5, 0, deckY + 3.4, -9.5); bx(4.4, 2.0, 4.2, 0, deckY + 6.0, -10.2);
    bx(7.8, 0.25, 11.6, 0, deckY + 3.4, -8.5, plate); bx(6.2, 0.22, 8.1, 0, deckY + 6.0, -9.5, plate); bx(5.0, 0.3, 4.8, 0, deckY + 8.0, -10.2, plate);
    // the stack: tall, slightly raked, banded in red and gold, black at the lip
    const st = add(new THREE.CylinderGeometry(1.15, 1.35, 9, 16), plate, 0, deckY + 9.5, -13.5, -0.08);
    add(new THREE.CylinderGeometry(1.2, 1.2, 0.9, 16), red, 0, deckY + 11.2, -13.66, -0.08); add(new THREE.TorusGeometry(1.2, 0.1, 6, 20), gold, 0, deckY + 11.7, -13.7, Math.PI / 2 - 0.08);
    add(new THREE.CylinderGeometry(1.18, 1.16, 0.6, 16), dark, 0, deckY + 13.8, -13.85, -0.08); st.userData.stack = true;
    // mast with yard and banner
    add(new THREE.CylinderGeometry(0.12, 0.16, 12, 8), dark, 0, deckY + 14, -9.6); add(new THREE.CylinderGeometry(0.07, 0.07, 5, 6), dark, 0, deckY + 17, -9.6, 0, 0, Math.PI / 2);
    const flag = add(sailGeometry(2.6, 1.5, 0.05), red, 1.35, deckY + 19, -9.6); flag.userData.flag = true;
    // red banners hanging on the bridge sides with a gold flame mark
    for (const s of [-1, 1]) { const bn = add(new THREE.PlaneGeometry(2.2, 3.0), red, s * 3.62, deckY + 1.8, -6.5, 0, s * Math.PI / 2, 0);
      add(new THREE.CircleGeometry(0.45, 3), gold, s * 3.64, deckY + 2.2, -6.5, 0, s * Math.PI / 2, 0); }
    // forward: a low armoured deckhouse, bollards, anchor chain to the hawse pipes, anchors on the bow
    bx(4.2, 1.4, 5, 0, deckY, 4, plate);
    for (const z of [8, 11, 14]) for (const s of [-1, 1]) add(new THREE.CylinderGeometry(0.22, 0.26, 0.5, 8), dark, s * U.half((z + L / 2) / L) * 0.7, deckY + 0.25, z);
    for (const s of [-1, 1]) { const t = 0.86, z = -L / 2 + t * L, x = s * U.half(t) * 1.02;
      const an = new THREE.Group(); an.position.set(x, deckY - 0.8, z); an.rotation.y = s * 0.25; ship.add(an);
      const sh = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 1.8, 6), dark); an.add(sh); const fl = new THREE.Mesh(new THREE.TorusGeometry(0.55, 0.1, 5, 10, Math.PI), dark); fl.rotation.z = Math.PI; fl.position.y = -0.7; an.add(fl); }
    // the stern: a gold flame plate on the transom
    add(new THREE.CircleGeometry(0.9, 3), gold, 0, deckY - 1.0, -L / 2 - 0.05, 0, Math.PI, Math.PI / 2);
    // deck lanterns and a soft key light, so the faces on the prow read clearly at dawn
    const lampM = new THREE.MeshBasicMaterial({ color: 0xffc070 }), prowZ = 13.2;
    for (const [x, z] of [[2.6, prowZ - 1.5], [-2.6, prowZ - 5], [2.8, prowZ - 9]]) { add(new THREE.SphereGeometry(0.16, 8, 6), lampM, x, deckY + 1.1, z); }
    // the bow wave and wake foam where the hull meets the sea
    const foam = wakeFoam(L, B); foam.position.y = 0.05; ship.add(foam);
    ship.userData = { deckY: deckY + 0.02, prowZ, stack: new THREE.Vector3(0, deckY + 14.2, -13.9), flag };
    g.scene.add(ship); return ship;
  },
  // the exiled prince of the Cinder Throne and his uncle (made while the screen is still dark)
  // the old lord of the Cinder Throne who leads the attack on the Sanctum: very old, a long white beard and brows, a
  // white top-knot, robes of deep red and black with gold - grave and unhurried
  // a natural complexion: the head's own picture and the skin painted on neck, scalp and arms take the same sun-browned
  // tone (done before the hair is shaved and the clothes are painted, which sample it)
  tan(c, r, gr, b) {
    const seen = new Map(), T = new THREE.Color(r, gr, b);
    c.model.traverse((o) => { if (!o.isMesh) return; const L = [o.material].flat().map((m) => { if (!/_head/.test(m?.name || '')) return m; let n = seen.get(m); if (!n) { n = m.clone(); n.color.multiply(T); seen.set(m, n); } return n; }); o.material = Array.isArray(o.material) ? L : L[0]; });
    c._tan = T; },
  // a little warm light from within, as if a fire stood near: faces read in the dark but keep their colour and their shadows
  // (this light used to be white and strong: the faces came out pale as chalk)
  warm(c, k, W = new THREE.Color(1.0, 0.62, 0.4)) {
    c.root.traverse((m) => { if (!m.isMesh || !m.material || m.material.isShaderMaterial) return; const L = [m.material].flat().map((x) => { const y = x.clone(); if (y.emissive) { y.emissive.copy(y.color || new THREE.Color(1, 1, 1)).multiply(W).multiplyScalar(k); if (y.map) y.emissiveMap = y.map; y.emissiveIntensity = 1; } return y; }); m.material = Array.isArray(m.material) ? L : L[0]; }); },
  // the face alone lit softly from within (skin tone, the features kept): for a face no lamp can reach - on a phone there
  // are only two ready lights, and when they are taken the face went black against a bright sky or a dark courtyard
  faceGlow(c, k = 0.4, W = new THREE.Color(1, 0.86, 0.72)) {
    c.root.traverse((m) => { if (!m.isMesh || !m.material) return; const L = [m.material].flat().map((x) => { if (!/_head$/.test(x.name || '') || !x.emissive) return x; const y = x.clone(); y.emissive.copy(W).multiplyScalar(k); if (y.map) y.emissiveMap = y.map; y.emissiveIntensity = 1; return y; }); m.material = Array.isArray(m.material) ? L : L[0]; }); },
  // a plain light complexion whatever the head's own picture looks like: its skin is measured and brought to this tone
  fair(c, hex) {
    const want = new THREE.Color(hex), have = c._lidSkin() || new THREE.Color(0xd9a27e), q = (a, b) => Math.max(0.6, Math.min(3, a / Math.max(0.02, b)));
    SCENES.tan(c, q(want.r, have.r), q(want.g, have.g), q(want.b, have.b)); c.skinColor = want; },
  async makeElder() {
    const g = this.game, c = await g.humans.make('Male_Adult_07', 'Male_Adult_09', { height: 1.74, cape: 0x6a0e0c, capeLen: 1.25 });
    c.fairSkin?.(0xdcb090); c.makeBald?.(false); c.greyHair?.(1);   // the same beige skin as everyone else in the game (face, hands and scalp)
    dress(c, null, null, { shirt: 0x8a1410, pants: 0x100a08, boots: 0x0c0908, acc: ['longBeard', 'collar', 'pauldrons', 'belt', 'sash', 'topknot'], beard: 0xe6e2da, beardF: 0.022, hair: 0xe0dcd4, collar: 0x120606, metal: 0xd4a640, armor: 0x161010, sash: 0xd4a640, belt: 0x1a0e08 });
    // a little light from within, so the face reads in the dark courtyard (the fire does the rest)
    SCENES.warm(c, 0.07, new THREE.Color(1, 0.82, 0.68)); if (g.magic.lights.length < 4) SCENES.faceGlow(c, 0.3);   // (a phone: fewer fire lights in the courtyard to reach his face)
    await g.presend(c, g.player.pos); c.addTo(g.scene);
    return { char: c, pos: new THREE.Vector3(), yaw: 0, vel: new THREE.Vector3(), name: 'הלורד סוראת', nameEn: 'Lord Sorath', voice: { g: 'm', pitch: 0.58, rate: 0.8, idx: 3 } };
  },
  async makeShipCast() {
    const g = this.game, mk = async (head, body, o, look) => { const c = await g.humans.make(head, body, { height: o.height, cape: o.cape, capeLen: o.capeLen }); look(c); SCENES.warm(c, o.glow); await g.presend(c, g.player.pos); c.addTo(g.scene);
      return { char: c, pos: new THREE.Vector3(), yaw: 0, vel: new THREE.Vector3(), name: o.name, nameEn: o.nameEn, voice: o.voice }; };
    // the exiled prince: head shaved but for one long ponytail, an old burn scar around his left eye
    const prince = await mk('Male_Adult_08', 'Male_Adult_09', { height: 1.76, glow: 0.13, cape: 0x1a0c0a, capeLen: 1.1, name: 'הנסיך קאלן', nameEn: 'Prince Kaelan', voice: { g: 'm', pitch: 0.92, rate: 1.05, idx: 1 } },
      (c) => { c.fairSkin?.();   /* fair: the face and the hands */ c.makeBald(false); dress(c, null, null, { shirt: 0x6a1210, pants: 0x141010, boots: 0x0c0a09, acc: ['pauldrons', 'belt', 'topknot', 'scar', 'collar'], collar: 0x3a0c0a, metal: 0xc89a3a, armor: 0x2a1c18, belt: 0xc89a3a, hair: 0x120e0c }); });
    // his uncle: an old man, grey-bearded and broad, in no hurry at all
    const uncle = await mk('Male_Adult_05', 'Male_Adult_05', { height: 1.7, glow: 0.16, name: 'הדוד בראם', nameEn: 'Uncle Bram', voice: { g: 'm', pitch: 0.62, rate: 0.84, idx: 3 } },
      (c) => { c.fairSkin?.(); c.broaden?.(1.22); c.greyHair?.(0.8); dress(c, null, null, { shirt: 0x7a2a18, pants: 0x2a1e18, boots: 0x1e1610, acc: ['belt', 'longBeard'], beardF: 0.02, beardLen: 0.62, beard: 0x9c9890, sash: 0xc89a3a, belt: 0x5a3a1a }); });
    // (glow: their faces are lit a little from within, so they never sink into the shadow of the deck)
    return [prince, uncle];
  },
  // the beam of light between the sky and the sea when the ice opens
  _beam(at) {
    const g = this.game, grp = new THREE.Group(); grp.position.copy(at); g.scene.add(grp);
    const mk = (r, c, o) => { const m = new THREE.Mesh(new THREE.CylinderGeometry(r, r * 1.15, 700, 24, 1, true), new THREE.MeshBasicMaterial({ color: c, transparent: true, opacity: o, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false })); m.position.y = 345; grp.add(m); return m; };
    const outer = mk(4.2, new THREE.Color(0.25, 0.7, 1.6), 0), core = mk(1.3, new THREE.Color(1.6, 2.4, 3.6), 0);
    return { grp, outer, core, set(k) { outer.material.opacity = 0.32 * k; core.material.opacity = 0.9 * k; outer.scale.set(0.6 + k * 0.5, 1, 0.6 + k * 0.5); }, remove() { grp.removeFromParent(); } };
  },
  // the discovery: Mira and Naor, in their canoe off the snowy shore, quarrel; Mira's angry water strikes the ice by
  // mistake and cracks it; inside, a boy and a bison; she opens it, and a beam of blue light joins the sky and the sea
  async discovery(c, g, saga) {
    const B0 = saga.berg || saga.seaSpot(), M = g.companion, N = g.companion2, hero = g.player, b = g.bison, S = saga.sphere;
    const f = g.regions.southShore?.toLake || V(0, 0, 1), sd = V(f.z, 0, -f.x);
    c.black(); c.mood('hope'); g.sky.time = 7.4; g.sky.envTimer = 0;
    const castP = SCENES.makeShipCast.call(saga).catch((e) => { console.warn('ship cast', e); return null; });
    // the canoe comes along the shore toward the ice
    const boat = SCENES.makeBoat.call(saga), from = B0.clone().addScaledVector(sd, -36).addScaledVector(f, -6), stop = B0.clone().addScaledVector(sd, -15.5).addScaledVector(f, -2.5);
    const bdir = stop.clone().sub(from).setY(0).normalize(), byaw = Math.atan2(bdir.x, bdir.z), bside = V(bdir.z, 0, -bdir.x);
    for (const n of [M, N]) { n.setOffstage(false); n.leave?.(); n.held = true; n.char.pose = null; }
    let bk = 0, sail = 0.12, rock = 0;
    // (a gentle swell: a big bob made every close-up look as if the heads were nodding; turns are eased, never snapped)
    const turn = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
    const put = (dt = 0.016) => { const t = performance.now() / 1000, p = from.clone().lerp(stop, 1 - Math.pow(1 - bk, 2)); p.y = 0.42 + Math.sin(t * 1.3) * 0.035;   // the hull rides on the water
      boat.position.copy(p); boat.rotation.set(Math.sin(t * 1.1) * 0.015 + rock, byaw, Math.sin(t * 0.9) * 0.02);
      const e = Math.min(1, dt * 3.5);
      M.pos.copy(p).addScaledVector(bdir, 1.1).setY(p.y - 0.1); M.yaw = turn(M.yaw ?? byaw, M.faceYaw ?? byaw, e); N.pos.copy(p).addScaledVector(bdir, -1.2).setY(p.y - 0.1); N.yaw = turn(N.yaw ?? byaw, N.faceYaw ?? byaw, e);
      rodTick(dt); };
    // Naor's fishing rod: a pole in both hands over the side, a line down into the sea - and, once, a fish on it
    const rodG = new THREE.Group(), rodM = new THREE.Mesh(new THREE.CylinderGeometry(0.008, 0.018, 2.1, 6), new THREE.MeshStandardMaterial({ color: 0x6b4a2a, roughness: 0.8 }));
    rodM.geometry.translate(0, 1.05, 0); rodG.add(rodM);
    const lineGeo = new THREE.BufferGeometry().setFromPoints([V(), V()]), line = new THREE.Line(lineGeo, new THREE.LineBasicMaterial({ color: 0xdedede, transparent: true, opacity: 0.7 })); line.frustumCulled = false;
    const fish = new THREE.Group(); { const fm = new THREE.MeshStandardMaterial({ color: 0x9fb4c4, roughness: 0.3, metalness: 0.55 });
      const body = new THREE.Mesh(new THREE.SphereGeometry(1, 12, 8), fm); body.scale.set(0.045, 0.06, 0.15); fish.add(body);
      const tail = new THREE.Mesh(new THREE.ConeGeometry(0.06, 0.09, 4), fm); tail.rotation.x = -Math.PI / 2; tail.position.z = -0.17; tail.scale.set(0.3, 1, 1); fish.add(tail);
      fish.rotation.order = 'YXZ'; fish.visible = false; }
    g.scene.add(rodG, line, fish);
    const R = { on: true, lift: 0, liftT: 0, fish: 0, drop: null, bite: 0, t: 0 };   // fish: 0 none, 1 hanging on the line
    const rodTick = (dt) => { R.t += dt; if (!R.on) { rodG.visible = line.visible = fish.visible = false; return; }
      R.lift += ((R.liftT) - R.lift) * Math.min(1, dt * 6); if (N.char.pose?.kind === 'rod') N.char.pose.lift = R.lift;
      const hand = N.char.handPos('R', V()), out = bside.clone().negate(), dir = bdir.clone().multiplyScalar(0.55).addScaledVector(out, 0.6).add(V(0, 0.35 + 0.75 * R.lift, 0)).normalize();
      rodG.position.copy(hand); rodG.quaternion.setFromUnitVectors(V(0, 1, 0), dir); rodG.visible = true;
      const tip = hand.clone().addScaledVector(dir, 2.1), wy = g.terrain.waterAt(tip.x, tip.z) ?? 0.25, bob = R.bite > 0 ? Math.sin(R.t * 30) * 0.06 : 0;
      let end; if (R.fish === 1) { end = tip.clone().add(V(0, -0.55 - 0.05 * Math.sin(R.t * 9), 0)); fish.visible = true; fish.position.copy(end).add(V(0, -0.16, 0)); fish.rotation.set(Math.PI / 2 - 0.1, R.t * 2.5, Math.sin(R.t * 22) * 0.6); }   // hanging by the mouth, wriggling
      else end = V(tip.x, wy + bob, tip.z);
      if (R.drop) { R.drop.v.y -= 9.8 * dt; R.drop.p.addScaledVector(R.drop.v, dt); fish.position.copy(R.drop.p); fish.rotation.x += dt * 9; if (R.drop.p.y < wy) { g.magic.splash(R.drop.p.clone().setY(wy), 0.35); g.audio.play('splash', R.drop.p, 0.5); R.drop = null; fish.visible = false; } }
      const P = lineGeo.attributes.position; P.setXYZ(0, tip.x, tip.y, tip.z); P.setXYZ(1, end.x, end.y, end.z); P.needsUpdate = true; line.visible = true; };
    N.char.play(null, 0.2); N.char.pose = { kind: 'rod', k: 0, dur: 0.6, hold: true, lift: 0 };
    M.faceYaw = byaw; N.faceYaw = byaw;
    c.onUpdate = (dt) => { bk = Math.min(1, bk + dt * sail); rock *= 0.95; put(dt); };
    put();
    c.shot(B0.clone().addScaledVector(f, -16).addScaledVector(sd, -26).setY(4), stop.clone().setY(1), { to: B0.clone().addScaledVector(f, -12).addScaledVector(sd, -22).setY(3.2), dur: 12, fov: 46 });
    await c.wait(0.6);   // everything new is drawn once behind the black
    await c.fade(0, 2);
    await c.card('', 'מפרץ קורן · שבט המים הדרומי', '', 3);
    // a close-up that rides with the boat (camera and face rise and fall together, so the head looks steady)
    const cu = (a, to, side = 1) => { c.closeUp(a, to, side); const S = c.shotK, from0 = S.from.clone(), look0 = S.look.clone(); c.shot(from0, look0, { follow: a, off: from0.clone().sub(a.pos), dur: 30, fov: S.fov }); c.shotK.look = look0.clone().sub(a.char?.headPos || a.pos); a.char.lookTarget = to?.char?.headPos ? to.char.headPos.clone() : null; };
    // on the way, the two of them talk (and tease) — the camera rides ahead of the canoe, on their faces
    c.shot(M.pos.clone(), M.pos.clone(), { follow: M, off: bdir.clone().multiplyScalar(3.6).addScaledVector(bside, 1.1).add(V(0, 1.45, 0)), dur: 40, fov: 50 }); c.shotK.look = V(0, -0.35, 0);
    M.faceYaw = byaw + 0.35; N.faceYaw = byaw - 0.15;
    await c.say(M, "Naor, we've been out here all morning. Gran said to be home before the tide turns.", 'נאור, אנחנו בחוץ כל הבוקר. סבתא אמרה לחזור הביתה לפני שהגאות מתחלפת.', { anim: null });
    await c.say(N, "Shh! Quiet! You're scaring the fish away.", 'ששש! שקט! את מבריחה את הדגים.', { anim: null });
    await c.say(M, "The fish aren't scared of me. They're scared of your singing.", 'הדגים לא מפחדים ממני. הם מפחדים מהשירה שלך.', { anim: null, face: 'smile' });
    await c.say(N, "That's a hunting song! A family tradition!", 'זה שיר ציד! מסורת משפחתית!', { anim: null, face: 'concern' });
    await c.say(M, 'Dad sings it to put babies to sleep, Naor.', 'אבא שר אותו כדי להרדים תינוקות, נאור.', { anim: null, face: 'smile' });
    M.faceYaw = byaw; N.faceYaw = byaw;
    c.shot(N.pos.clone(), N.pos.clone(), { follow: N, off: bside.clone().multiplyScalar(3.4).addScaledVector(bdir, 1.5).add(V(0, 1.6, 0)), dur: 30, fov: 42 }); c.shotK.look = V(0, -0.1, 0);
    await c.say(N, 'Watch and learn, sister. Today, Naor the Great catches the biggest fish in the southern sea.', 'תסתכלי ותלמדי, אחותי. היום, נאור הגדול תופס את הדג הכי גדול בים הדרומי.', { anim: null });
    cu(M, N, 1);
    await c.say(M, "With what? You've been staring at the water since sunrise.", 'עם מה? אתה בוהה במים מאז הזריחה.', { anim: null, face: 'smile' });
    cu(N, M, -1);
    await c.say(N, "Patience is a hunter's greatest weapon.", 'סבלנות היא הנשק הכי גדול של צייד.', { anim: null });
    // a bite! the line twitches, he jerks the rod up - and a small silver fish swings out of the sea
    c.shot(N.pos.clone().addScaledVector(bside, 3.2).addScaledVector(bdir, 2.2).add(V(0, 1.7, 0)), N.pos.clone().addScaledVector(bside, -1.6).add(V(0, 1.2, 0)), { follow: N, off: bside.clone().multiplyScalar(3.2).addScaledVector(bdir, 2.2).add(V(0, 1.7, 0)), dur: 8, fov: 50 }); c.shotK.look = bside.clone().multiplyScalar(-1.4).add(V(0, -0.35, 0));
    R.bite = 1; g.audio.play('waterSoft', N.pos, 0.5); await c.wait(1.1);
    R.bite = 0; R.liftT = 1; g.audio.play('splash', N.pos, 0.6); N.char.browUp = 1;
    { const tip = N.char.handPos('R', V()).addScaledVector(bside, -1.3); g.magic.splash(V(tip.x, g.terrain.waterAt(tip.x, tip.z) ?? 0.25, tip.z), 0.4); }
    R.fish = 1; await c.wait(0.9);
    await c.say(N, 'There! A bite! Ha — the first fish of the day!', 'הנה! נשך! הא — הדג הראשון של היום!', { anim: null, face: 'smile' });
    R.liftT = 0.55;
    cu(M, N, 1);
    await c.say(M, "It's smaller than your finger, Naor.", 'הוא קטן מהאצבע שלך, נאור.', { anim: null, face: 'smile' });
    // Mira's way: a ball of water with a fish in it… that bursts over Naor
    c.shot(M.pos.clone().addScaledVector(bside, 4.5).add(V(0, 1.8, 0)), M.pos.clone().setY(M.pos.y + 1.4), { dur: 6, fov: 46 });
    await c.say(M, 'Fine. My way, then.', 'בסדר. אז בדרך שלי.', { anim: null, face: 'smile' });
    // she draws the sea up with both hands: a rope of real water rises beside the boat, arcs over - and comes down on him
    M.char.pose = { kind: 'lift', k: 0, dur: 1.4 }; g.audio.play('waterCast', M.pos); g.audio.play('waterStream', M.pos, 0.8);
    { const sea = M.pos.clone().addScaledVector(bside, 1.8); sea.y = (g.terrain.waterAt(sea.x, sea.z) ?? 0.25) + 0.05;
      g.magic.jet({ owner: M, dur: 0.9, rate: 55, speed: 7.2, w0: 0.09, w1: 0.16, h0: 0.09, h1: 0.15, grow: 0.5, gravity: 6, spread: 0.12, life: 1.7, maxPts: 60, splashK: 0.6, mist: 3, froth: 2,
        src: () => { const hN = N.pos.clone().setY(N.pos.y + 1.7); return { pos: sea.clone(), dir: hN.sub(sea).setY(0).normalize().multiplyScalar(0.45).add(V(0, 0.9, 0)).normalize() }; } });
      c.shot(M.pos.clone().addScaledVector(bside, 5.2).addScaledVector(bdir, -1).add(V(0, 2.2, 0)), M.pos.clone().lerp(N.pos, 0.5).setY(M.pos.y + 1.6), { dur: 4, fov: 52 }); }
    await c.wait(1.25);
    g.audio.play('splash', N.pos, 1.4);
    // the fish is knocked off the line and drops back into the sea
    if (R.fish === 1) { R.fish = 0; R.drop = { p: fish.position.clone(), v: bside.clone().multiplyScalar(-1.2).add(V(0, 2.2, 0)) }; } R.liftT = 0;
    g.particles.emit({ pos: N.pos.clone().setY(N.pos.y + 1.6), count: 120, radius: 0.6, spread: 0.5, vel: V(0, 2, 0), velSpread: 4, life: [0.6, 1.2], size: [0.12, 0.3], color: 0xdff4ff, alpha: [0.9, 0], sprite: 'drop', gravity: 12 });
    cu(N, null, -1);
    N.char.browUp = 0;
    await c.say(N, "Hey! Mira! Every single time! I'm soaked! And the fish got away! Why do you always have to do your weird magic-water thing?!", 'היי! מירה! כל פעם מחדש! אני רטוב לגמרי! והדג ברח! למה את תמיד חייבת לעשות את קסם־המים המוזר שלך?!', { anim: 'nervous', face: 'concern' });
    cu(M, null, 1);
    await c.say(M, "Weird?! It's not weird, it's water magic! You know what, Naor? You are the most immature… annoying… stubborn brother in the whole world!", 'מוזר?! זה לא מוזר, זה קסם מים! אתה יודע מה, נאור? אתה האח הכי ילדותי… מעצבן… עקשן… בכל העולם!', { anim: 'talk', face: 'angry' });
    // the angry water flies wide, behind her, and slams into the ice
    M.char.pose = { kind: 'push', k: 0, dur: 1.0, aim: bside.clone().negate().addScaledVector(bdir, 0.6).normalize() }; g.audio.play('waterCast', M.pos);
    const to = B0.clone().setY((S?.center.y || 2.4) + 0.5), fromW = M.pos.clone().setY(M.pos.y + 1.3);
    c.shot(M.pos.clone().addScaledVector(bside, 7).addScaledVector(bdir, -3).add(V(0, 3.2, 0)), fromW.clone().lerp(to, 0.5), { to: M.pos.clone().addScaledVector(bside, 6).addScaledVector(bdir, 2).add(V(0, 3.6, 0)), dur: 4, fov: 54 });
    c.shake(0.3);
    { const sea = M.pos.clone().addScaledVector(bside, -1.6).addScaledVector(bdir, 0.4); sea.y = (g.terrain.waterAt(sea.x, sea.z) ?? 0.25) + 0.05; g.audio.play('waterStream', M.pos, 1.2);
      g.magic.jet({ owner: M, dur: 0.6, rate: 70, speed: 25, w0: 0.16, w1: 0.34, h0: 0.15, h1: 0.3, grow: 0.35, gravity: 4, spread: 0.25, life: 1.0, maxPts: 70, splashK: 1.2, mist: 8, froth: 4,
        src: () => ({ pos: sea.clone(), dir: to.clone().add(V(0, 0.9, 0)).sub(sea).normalize() }) }); }
    await c.wait(0.7);
    saga.crackSphere(0.35); g.audio.play('crack', to); g.audio.play('splash', to, 1.6); c.shake(0.5); c.flash(0.4);
    g.particles.emit({ pos: to, count: 60, radius: 1.5, radial: 6, life: [0.5, 1.1], size: [0.25, 0.06], color: 0xe8fbff, intensity: 2.2, alpha: [1, 0], sprite: 'crystal', add: true });
    await c.wait(1);
    cu(N, M, -1);
    await c.say(N, '…Uh. Mira? You just… broke an iceberg.', '…אה. מירה? הרגע… שברת קרחון.', { anim: null, face: 'surprised' });
    M.faceYaw = Math.atan2(B0.x - M.pos.x, B0.z - M.pos.z); N.faceYaw = M.faceYaw;
    // the reveal: light inside the ice, a boy, a bison
    c.shot(stop.clone().addScaledVector(bdir, -2).add(V(0, 2.4, 0)), S ? S.center.clone() : B0.clone(), { to: stop.clone().addScaledVector(bdir, 0.5).add(V(0, 2.2, 0)), dur: 6, fov: 48 });
    g.audio._tone?.({ type: 'sine', f: 880, dur: 3, vol: 0.06, attack: 0.8 }); g.audio._tone?.({ type: 'sine', f: 1320, dur: 3, vol: 0.04, attack: 1.2, delay: 0.4 });
    await c.wait(1.6);
    await c.say(M, "Naor… there's someone inside. A boy! And — is that a bison?!", 'נאור… יש מישהו בפנים. ילד! ו… זה ביזון?!', { face: 'surprised', anim: null });
    { const cc = S ? S.center.clone() : B0.clone().setY(2.4), dv = hero.pos.clone().sub(cc).setY(0).normalize(); c.shot(cc.clone().addScaledVector(dv, 9.5).setY(cc.y + 1.2), hero.pos.clone().setY(hero.pos.y + 0.9), { to: cc.clone().addScaledVector(dv, 8.2).setY(cc.y + 1.0), dur: 6, fov: 38 }); }
    await c.say(N, "A sky bison? They're extinct! Like, storybook extinct!", 'ביזון שמיים? הם נכחדו! נכחדו כמו בספרי סיפורים!', { anim: null });
    cu(M, null, 1);
    await c.say(M, "He's alive. I can feel his heartbeat in the water. We have to get him out.", 'הוא חי. אני מרגישה את הדופק שלו במים. אנחנו חייבים להוציא אותו.', { face: 'concern', anim: null });
    cu(N, null, -1);
    await c.say(N, 'Get him out?! What if he is a monster? What if he is a very polite monster?', 'להוציא אותו?! מה אם הוא מפלצת? מה אם הוא מפלצת מאוד מנומסת?', { face: 'surprised', anim: null });
    // the two of them in the canoe, from behind, both looking at the ice — and bickering
    { const toI = B0.clone().sub(stop).setY(0).normalize(), sideI = V(toI.z, 0, -toI.x);
      c.shot(stop.clone().addScaledVector(toI, -5.5).addScaledVector(sideI, 2.2).add(V(0, 2.3, 0)), B0.clone().setY(2.8), { to: stop.clone().addScaledVector(toI, -4.6).addScaledVector(sideI, 1.6).add(V(0, 2.2, 0)), dur: 14, fov: 54 }); }
    M.faceYaw = Math.atan2(B0.x - M.pos.x, B0.z - M.pos.z); N.faceYaw = M.faceYaw;
    await c.say(M, "Monsters don't sit like that, Naor. Look at him. He looks… peaceful.", 'מפלצות לא יושבות ככה, נאור. תסתכל עליו. הוא נראה… שליו.', { anim: null });
    await c.say(N, "Oh, so now you're an expert on monsters? Last week you ran away from a crab.", 'אה, אז עכשיו את מומחית למפלצות? בשבוע שעבר ברחת מסרטן.', { anim: null });
    await c.say(M, 'That crab was huge! And you screamed louder than me!', 'הסרטן הזה היה ענק! ואתה צרחת יותר חזק ממני!', { anim: null, face: 'concern' });
    await c.say(N, "I was screaming to warn you! It's called being brave!", 'צרחתי כדי להזהיר אותך! זה נקרא אומץ!', { anim: null });
    cu(M, N, 1);
    await c.say(M, "Ugh! You're impossible!", 'אוף! אי אפשר איתך!', { anim: null, face: 'concern' });
    // she flicks a splash of water at him… he ducks… and it flies on, into the ice
    c.mood('epic');
    { const hand = M.pos.clone().setY(M.pos.y + 1.3), headN = N.pos.clone().setY(N.pos.y + 1.55), ice = S ? S.center.clone() : B0.clone().setY(3);
      const toN = headN.clone().sub(hand).setY(0).normalize();
      M.faceYaw = Math.atan2(toN.x, toN.z); M.char.pose = { kind: 'push', k: 0, dur: 0.8, aim: toN.clone().setY(0.05) }; g.audio.play('waterCast', M.pos);
      { const mid = hand.clone().lerp(ice, 0.4), side = V(toN.z, 0, -toN.x); c.shot(mid.clone().addScaledVector(bdir, -13).addScaledVector(side, 3).add(V(0, 3.5, 0)), mid, { to: mid.clone().addScaledVector(bdir, -11.5).addScaledVector(side, 2).add(V(0, 3.8, 0)), dur: 4, fov: 60 }); }
      N.char.play('crouch', 0.15);
      g.audio.play('waterStream', M.pos, 1);
      g.magic.jet({ owner: M, dur: 0.45, rate: 70, speed: 22, w0: 0.1, w1: 0.26, h0: 0.1, h1: 0.24, grow: 0.35, gravity: 3, spread: 0.3, life: 1.1, maxPts: 70, splashK: 1, mist: 6, froth: 3,
        src: () => { const h = M.char.handPos('R', V()); return { pos: h, dir: ice.clone().add(V(0, 0.7, 0)).sub(h).normalize() }; } });
      await c.wait(0.85);
      g.audio.play('splash', ice, 1.6); c.shake(0.6); c.flash(0.4);
      g.particles.emit({ pos: ice, count: 70, radius: 1.8, radial: 7, life: [0.5, 1.1], size: [0.25, 0.06], color: 0xe8fbff, intensity: 2.2, alpha: [1, 0], sprite: 'crystal', add: true }); }
    // the cracks run all through it
    c.shot(stop.clone().addScaledVector(bdir, -2).add(V(0, 2.4, 0)), S ? S.center.clone() : B0.clone(), { to: stop.clone().addScaledVector(bdir, 0.5).add(V(0, 2.2, 0)), dur: 5, fov: 48 });
    for (let k = 2; k <= 6; k++) { saga.crackSphere(0.35 + (k - 1) * 0.13); g.audio.play('crack', S?.center); c.shake(0.08 * k); await c.wait(0.45); }
    N.char.play(null, 0.4);
    await c.say(N, '…That one was not my fault.', '…את זה אני לא עשיתי.', { anim: null, face: 'surprised' });
    g.audio.play('ice');
    await c.wait(0.5);
    // the burst of power: the ice flies apart and a pillar of blue light joins the sky and the sea
    const beam = SCENES._beam.call(saga, B0.clone().setY(-2)); saga.float = null;
    saga.shatter(); c.flash(0.45); c.shake(1.2); g.audio.play('shatter', B0); g.audio.play('avatarOn', B0); g.audio.play('airBlast', B0);
    g.avatar?.begin(); hero.char.play(null, 0.2); hero.char.eyesClosed = 0; hero.char.pose = { kind: 'lotus', k: 1, dur: 1, hold: true, fist: 1 };
    rock = 0.12;
    let bt = 0, beamOut = 0;
    c.onUpdate = (dt) => {
      bt += dt; put(); beam.set(Math.min(1, bt * 2) * (beamOut > 0 ? Math.max(0, 1 - beamOut / 1.6) : 1) * (0.97 + 0.03 * Math.sin(bt * 1.6)));   // (it breathes slowly: a quick pulse made the whole picture flicker)
      if (beamOut > 0) beamOut += dt;
      hero.pos.y += (2.6 - hero.pos.y) * Math.min(1, dt * 0.8);   // the boy rises, glowing, out of the broken ice
      if (Math.random() < 0.9) g.particles.emit({ pos: B0.clone().setY(rand(0, 30)), count: 2, radius: 3, vel: V(0, rand(8, 18), 0), life: [0.8, 1.5], size: [0.3, 0.06], color: 0x9fdcff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true });
      if (bt < 0.6) g.particles.emit({ pos: B0.clone().setY(0.4), count: 30, radius: 2, radial: 22, life: [0.6, 1.2], size: [1, 3.5], color: 0xffffff, alpha: [0.7, 0], sprite: 'smoke', drag: 1.2 });
    };
    c.shot(B0.clone().addScaledVector(f, -40).addScaledVector(sd, -30).setY(6), B0.clone().setY(30), { to: B0.clone().addScaledVector(f, -46).addScaledVector(sd, -36).setY(5), dur: 4, fov: 58 });
    await c.wait(2.4);
    // seen from the village on the shore: a blue light from the sky to the sea
    { const So = P.south, cp = V(So.x - 18, 0, So.z - 4); cp.y = g.terrain.heightAt(cp.x, cp.z) + 9; c.shot(cp, B0.clone().setY(30), { to: cp.clone().add(V(2, 1, 0)), dur: 4, fov: 56 }); }
    await c.wait(2.6);   // the light holds the screen five seconds in all - then straight to the ship
    // far out at sea, on a black iron ship, someone else sees the light
    const cast = await castP;
    if (cast && !c.skipping) {
      const [kp, ub] = cast, ship = SCENES.makeWarship.call(saga), U = ship.userData;
      const SP = B0.clone().addScaledVector(f, 230).addScaledVector(sd, 140), toB = B0.clone().sub(SP).setY(0).normalize(), syaw = Math.atan2(toB.x, toB.z), sside = V(toB.z, 0, -toB.x);
      ship.position.copy(SP); ship.rotation.y = syaw;
      const deck = (fw, sdw) => SP.clone().addScaledVector(toB, fw).addScaledVector(sside, sdw);
      kp.pos.copy(deck(U.prowZ - 1.2, 0.3)); kp.yaw = syaw; ub.pos.copy(deck(U.prowZ - 4.6, -1.6)); ub.yaw = syaw + 0.5;
      // a warm lantern glow on each face (at dawn, against the bright sky, the faces would otherwise go black)
      const faceL = cast.map((a) => g.magic.light(0xffe2c0, 1.7, a.pos, 5));   // (ready lights, never new ones: see makeSphere)
      cast.forEach((a, i) => { if (!faceL[i]) SCENES.faceGlow(a.char, 0.42); });   // no lamp left for this face (a phone has only two): it is lit from within instead of going black against the dawn
      const prevU = c.onUpdate; let st = 0;
      c.onUpdate = (dt) => { prevU(dt); st += dt; const by = 0.2 + Math.sin(st * 0.8) * 0.18; ship.position.y = by; ship.rotation.z = Math.sin(st * 0.6) * 0.025;
        for (const a of cast) { a.pos.y = by + U.deckY; const ch = a.char; ch.root.position.copy(a.pos); ch.root.rotation.y = a.yaw; ch.speed = 0; ch.grounded = true; ch.vy = 0; ch.vel = a.vel; ch.update(dt, g.camera); }
        cast.forEach((a, i) => { const hp = a.char.headPos || a.pos.clone().setY(a.pos.y + 1.6); faceL[i]?.position.set(hp.x + Math.sin(a.yaw) * 0.7, hp.y + 0.15, hp.z + Math.cos(a.yaw) * 0.7); });
        U.flag.rotation.y = Math.sin(st * 3) * 0.25;
        if (Math.random() < 0.5) { const sp = U.stack.clone().applyMatrix4(ship.matrixWorld); g.particles.emit({ pos: sp, count: 1, vel: V(rand(-0.5, 0.5), 3, rand(-0.5, 0.5)).addScaledVector(toB, -1.5), life: [2, 3.5], size: [1.2, 4], color: 0x2a2624, alpha: [0.55, 0], sprite: 'smoke', drag: 0.3 }); } };
      c.onUpdate(0);
      c.mood('tension');
      // the ship on the sea, the light far beyond it
      c.shot(SP.clone().addScaledVector(toB, -55).addScaledVector(sside, 26).setY(9), B0.clone().setY(40), { to: SP.clone().addScaledVector(toB, -44).addScaledVector(sside, 20).setY(8), dur: 7, fov: 46 });
      await c.fade(0, 0.6);
      await c.wait(2.6);
      // at the prow, a young man with a tied knot of black hair
      c.shot(kp.pos.clone(), kp.pos.clone(), { follow: kp, off: toB.clone().multiplyScalar(2.2).addScaledVector(sside, 0.9).add(V(0, 1.55, 0)), dur: 30, fov: 38 }); c.shotK.look = V(0, -0.05, 0);
      kp.char.browUp = 1; await c.wait(1.2);
      await c.say(kp, 'Uncle! Uncle, wake up! Look — the light!', 'דוד! דוד, תתעורר! תסתכל — האור!', { face: 'surprised', anim: null });
      kp.yaw = syaw + Math.PI * 0.8;
      cu(ub, null, 1);
      await c.say(ub, 'Hmm? Kaelan, it is very early… and my tea is still too hot.', 'הממ? קאלן, מוקדם מאוד… והתה שלי עדיין חם מדי.', { anim: null });
      c.shot(kp.pos.clone().addScaledVector(toB, -6).addScaledVector(sside, -2.5).setY(kp.pos.y + 2.2), B0.clone().setY(35), { dur: 6, fov: 44 });
      kp.yaw = syaw;
      await c.say(kp, 'A pillar of light, from the sky to the sea. Only one in all the world has such power. It is him — the Master of the Four Elements!', 'עמוד של אור, מהשמיים עד הים. רק לאחד בכל העולם יש כוח כזה. זה הוא — מאסטר ארבעת היסודות!', { anim: null });
      cu(ub, null, -1);
      await c.say(ub, 'Or a very beautiful sunrise.', 'או זריחה מאוד יפה.', { anim: null, face: 'smile' });
      cu(kp, null, 1);
      await c.say(kp, 'Finally. A hundred years, and nobody found him. Three years I have searched every ice floe of the south. My father said I could never come home without him.', 'סוף סוף. מאה שנה, ואף אחד לא מצא אותו. שלוש שנים אני מחפש בכל גוש קרח בדרום. אבא שלי אמר שלעולם לא אוכל לחזור הביתה בלעדיו.', { anim: null, face: 'concern' });
      cu(ub, null, -1);
      await c.say(ub, 'Then before you capture the last hope of the world, my nephew… at least drink your tea.', 'אז לפני שאתה לוכד את התקווה האחרונה של העולם, אחייני… לפחות תשתה את התה שלך.', { anim: null, face: 'smile' });
      c.shot(kp.pos.clone().addScaledVector(toB, 3).addScaledVector(sside, -1.2).setY(kp.pos.y + 1.3), kp.pos.clone().setY(kp.pos.y + 1.6), { to: kp.pos.clone().addScaledVector(toB, 2.4).addScaledVector(sside, -0.9).setY(kp.pos.y + 1.2), dur: 4, fov: 36 });
      kp.char.pose = { kind: 'point', k: 0, dur: 0.6, aim: toB.clone() };
      await c.say(kp, 'Helmsman! Turn the ship to the light! Full speed!', 'הגאי! הפנה את הספינה אל האור! במלוא המהירות!', { anim: null });
      g.audio.play('bell', SP);
      c.shot(SP.clone().addScaledVector(toB, -38).addScaledVector(sside, -22).setY(6), SP.clone().setY(5), { dur: 5, fov: 44 });
      await c.say(ub, '…And I was hoping for a quiet morning.', '…ואני קיוויתי לבוקר שקט.', { anim: null });
      await c.wait(0.6);
      await c.fade(1, 0.8);
      c.onUpdate = prevU; ship.removeFromParent(); for (const a of cast) a.char.removeFrom(g.scene); for (const l of faceL) g.magic.freeLight(l);
      c.mood('epic'); beamOut = 2;   // (from the ship we go straight on to the beach: the light is not seen again)
    } else {
      if (cast) for (const a of cast) a.char.removeFrom(g.scene);
      c.shot(c.rel(hero, 0.3, 1.45, 5), c.head(hero), { follow: hero, off: V(Math.sin(hero.yaw) * 5.5, 1.6, Math.cos(hero.yaw) * 5.5), dur: 30, fov: 30 }); c.shotK.look = V(0, -0.05, 0);
    }
    if (!beamOut) { await c.wait(2.2); beamOut = 0.01; await c.wait(1.6); }
    saga.avatarQuiet(); hero.char.eyesClosed = 1;
    if (!c.black?.on) await c.fade(1, beamOut > 1.9 ? 0.01 : 1.4);
    // on the beach: the siblings pulled him ashore
    c.onUpdate = null; beam.remove(); boat.removeFromParent(); R.on = false; rodG.removeFromParent(); line.removeFromParent(); fish.removeFromParent(); for (const n of [M, N]) n.char.lookTarget = null; if (N.char.pose?.kind === 'rod') N.char.pose = null;
    for (const n of [M, N]) { n.held = false; n.faceYaw = undefined; }
    hero.char.pose = null; hero.scripted = false; b.scripted = b.still = false;
    const G = saga.beach || saga.beachSpot(), inland = f.clone().negate(), yawIn = Math.atan2(f.x, f.z);
    // everyone on dry sand, above the reach of the waves: walk each spot inland until the ground is clear of the sea
    const open = (q) => { const t = g.terrain.heightAt(q.x, q.z); return Math.abs(g.collision.groundAt(q.x, q.z, t + 6) - t) < 0.35; };   // bare sand: no pier, deck or roof here
    const dry = (p, min = 1.0) => { const q = p.clone(); for (let i = 0; i < 80 && g.terrain.heightAt(q.x, q.z) < min; i++) q.addScaledVector(inland, 0.5);
      for (let i = 0; i < 24 && !open(q); i++) q.addScaledVector(i % 2 ? sd : inland, i % 2 ? (i % 4 === 1 ? 1.5 * i : -1.5 * i) : 0.6);   // step off any structure onto open ground
      q.y = g.terrain.heightAt(q.x, q.z); return q; };
    const Gd = dry(G, 1.2);
    hero.place(Gd.x, Gd.z, yawIn); hero.char.play('crouch', 0.1); hero.char.eyesClosed = 0;
    saga.placeBison(dry(Gd.clone().addScaledVector(sd, 6).addScaledVector(inland, 1.5), 1.2), yawIn + 1.2);
    // the siblings kneel beside him on the land side, looking down at him (not out in the surf)
    { const at = (q) => Math.atan2(Gd.x - q.x, Gd.z - q.z), pm = dry(Gd.clone().addScaledVector(inland, 1.6).addScaledVector(sd, -1.4)), pn = dry(Gd.clone().addScaledVector(inland, 2.4).addScaledVector(sd, 1.5));
      M.placeAt(pm, at(pm)); N.placeAt(pn, at(pn));
      for (const n of [M, N]) { n.setOffstage?.(false); n.join(); n.faceYaw = n.yaw; }   // from here on they stay with him (a loose leash): they never wander back to the boat or the village
      hero.yaw = Math.atan2(inland.x, inland.z); hero.char.root.rotation.y = hero.yaw; }   // he comes to facing them, the sea at his back
    c.shot(c.rel(hero, -1.6, 0.8, 2.8), c.head(hero, -0.4), { to: c.rel(hero, -1.0, 0.9, 2.0), dur: 5, fov: 40 });
    await c.wait(0.3); try { g._warmAll?.(); } catch (e) { /* */ }   // behind the black: every shader and texture of the shore and the village made ready now, so walking on afterwards never freezes
    await c.fade(0, 1.4);
    await c.wait(1.2);
    c.after(() => { hero.char.play(null, 0.8); g.quests.start('n_awake'); g.talkTo('miraw', 'n_meet', () => g.quests.advance('n_awake')); });
  },
  // the bison wakes up
  async keloWakes(c, g, saga) {
    const b = g.bison, hero = g.player, M = g.companion, N = g.companion2;
    // everyone in their place before the first picture: the bison a good way along the open shore, Naor before it, Arin
    // and Mira beside him - so each shot sees them all (the bison used to stand on top of Naor, outside the picture)
    const sea = (g.regions.southShore?.toLake || V(0, 0, 1)).clone().setY(0).normalize(), land = sea.clone().negate(), hp = hero.pos.clone();
    const clear = (x, z) => { const t = g.terrain.heightAt(x, z); return t > 0.7 && Math.abs(g.collision.groundAt(x, z, t + 6) - t) < 0.35; }; // (walked into the surf meanwhile: the meeting is on the dry shore)
    // the nearest stretch of open shore with room for all of them: no pier, no roof, no water under anyone or between them
    let along = V(sea.z, 0, -sea.x); const side = V(sea.z, 0, -sea.x);
    const room = (o, d) => { const a = o.x + land.x * 2, b = o.z + land.z * 2; for (let q = -3; q <= 14; q += 1) for (const w of [0, 2.2, -2.2]) if (!clear(a + d.x * q + d.z * w, b + d.z * q - d.x * w)) return false; return true; };
    { const spots = []; for (let u = -60; u <= 60; u += 4) for (let w = 0; w <= 24; w += 3) spots.push([u, w, Math.abs(u) + w * 1.2]); spots.sort((a, b) => a[2] - b[2]);
      out: for (const [u, w] of spots) { const o = hp.clone().addScaledVector(side, u).addScaledVector(land, w); if (!clear(o.x, o.z)) continue;
        for (const s of [1, -1]) for (const tilt of [0, 0.3, -0.3, 0.6]) { const d = side.clone().multiplyScalar(s).addScaledVector(land, tilt).normalize(); if (room(o, d)) { along = d; if (u || w) { hero.place(o.x, o.z, hero.yaw); hp.copy(hero.pos); } break out; } } } }
    const onG = (p) => p.setY(g.collision.groundAt(p.x, p.z, p.y + 4)), nP = onG(hp.clone().addScaledVector(land, 2)), faceB = Math.atan2(along.x, along.z);
    N.placeAt(nP, faceB); N.faceYaw = faceB; { const mP = onG(hp.clone().addScaledVector(along, -2).addScaledVector(land, 0.7)); M.placeAt(mP, faceB); M.faceYaw = faceB; } M.held = N.held = true; hero.yaw = faceB; hero.char.root.rotation.y = faceB;
    saga.placeBison(nP.clone().addScaledVector(along, 13), faceB + Math.PI);
    c.shot(nP.clone().addScaledVector(along, 6).addScaledVector(sea, 4.5).setY(nP.y + 1.6), b.pos.clone().setY(b.pos.y + 2.4), { dur: 4, fov: 44 });
    g.audio.play('bisonSnort', b.pos); await c.wait(1.2);
    c.closeUp(N);
    await c.say(N, "It's moving. It's MOVING. Mira, it's looking at me!", 'הוא זז. הוא זז! מירה, הוא מסתכל עליי!', { face: 'surprised', to: M });
    b.mode = 'script'; b.script = { goal: nP.clone().addScaledVector(along, 7), speed: 2.2 };
    g.audio.play('bisonCall', b.pos);
    // seen from the side, the two of them coming together (a lens in the bison's way flipped back and forth: the picture flickered)
    { const mid = nP.clone().addScaledVector(along, 4.5), at = mid.clone().addScaledVector(land, 8.5).setY(nP.y + 2);
      for (let i = 0; i < 8 && !clear(at.x, at.z); i++) at.addScaledVector(sea, 0.6);
      at.setY(nP.y + 2); c.shot(at, mid.clone().setY(nP.y + 1.7), { to: at.clone().addScaledVector(sea, 1), dur: 4, fov: 48 }); }
    await c.wait(3.2);
    c.closeUp(hero);
    await c.say(hero, "Bison! You're alright! I've got you, buddy. I've got you.", 'ביזון! אתה בסדר! אני כאן, חבר. אני כאן.', { face: 'smile' });
    g.audio.play('bisonCall', b.pos); c.shake(0.15);
    // the bison walks up to Naor, nose to face, and sneezes on him - twice. A side shot sees both: the big head and
    // the boy, the spray flying from the nostrils onto him (the bison's body stays out of the way)
    { const away = b.pos.clone().sub(N.pos).setY(0).normalize();
      // (he is put exactly there while the picture is on Arin's face: wherever the ice opened - a rock, a slope, a slow phone -
      // he used to get stuck on the way, and the sneeze came from outside the picture)
      { const nY = Math.atan2(along.x, along.z); away.copy(along); onG(N.pos.copy(nP)); N.yaw = N.faceYaw = nY; N.char.root.position.copy(N.pos); N.char.root.rotation.y = nY;
        saga.placeBison(N.pos.clone().addScaledVector(along, 5.1), nY + Math.PI); b.pos.y = Math.max(b.pos.y, N.pos.y - 0.4); b.root.position.copy(b.pos); b.root.rotation.y = b.yaw; b.root.updateMatrixWorld(true); b.sneezeT = undefined; b.mode = 'script'; b.script = { goal: b.pos.clone(), speed: 0 }; }
      const nh = c.head(N), bh = b.head.localToWorld(V(0, 0, 0.6)), ax = nh.clone().sub(bh).setY(0).normalize(), perp = V(ax.z, 0, -ax.x), mid = bh.clone().lerp(nh, 0.45);
      const c1 = mid.clone().addScaledVector(perp, 6.6), c2 = mid.clone().addScaledVector(perp, -6.6), open = (p) => { let k = 0; for (let q = 0.2; q <= 1; q += 0.2) { const x = mid.x + (p.x - mid.x) * q, z = mid.z + (p.z - mid.z) * q; k += Math.max(0, g.collision.groundAt(x, z, N.pos.y + 5) - N.pos.y - 0.9); } return k * 4 - Math.min(6, p.distanceTo(hero.pos)) * 0.3; }, cp = open(c1) <= open(c2) ? c1 : c2;   // the open side (no ice or rock in the way), and away from Arin: nobody stands in front
      cp.addScaledVector(ax, 1.4); mid.y = N.pos.y + 1.75; cp.y = Math.max(N.pos.y + 1.7, g.terrain.heightAt(cp.x, cp.z) + 1.2);
      c.shot(cp, mid, { to: cp.clone().addScaledVector(perp.clone().multiplyScalar(cp === c1 ? -1 : 1), 0.9), dur: 5, fov: 46 });
      // each blast hits him: he is thrown a step back, leaning away with his arms up, then stands there dripping
      let hit = 0, wet = 0; const back = away.clone().negate();
      c.onUpdate = (dt) => {
        if (hit > 0) { hit = Math.max(0, hit - dt); const k = hit / 0.7; N.pos.addScaledVector(back, dt * 2.4 * k * k); N.char.leanK = -0.42 * Math.sin(Math.min(1, k * 1.15) * Math.PI); } else N.char.leanK *= Math.max(0, 1 - dt * 6);
        if (wet > 0 && Math.random() < dt * 34 * wet) { const h = c.head(N), y = Math.random(); g.particles.emit({ pos: h.add(V(rand(-0.16, 0.16), 0.1 - y * 0.75, rand(-0.16, 0.16))), count: 1, vel: V(0, -0.25, 0), life: [0.45, 0.8], size: [0.085, 0.05], color: 0xa9c877, alpha: [0.95, 0.3], sprite: 'drop', gravity: 5, exact: true }); }
      };
      const splat = (k) => { hit = 0.7; wet = k; const h = c.head(N); c.shake(0.22); g.audio.play('splash', N.pos);
        N.char.play('nervous', 0.1); N.char.face?.('surprised'); N.char.eyesClosed = 1;
        g.particles.emit({ pos: h.clone().addScaledVector(away, 0.2), count: 46, radius: 0.18, vel: back.clone().multiplyScalar(2.2).setY(1.6), velSpread: 2.6, life: [0.5, 1], size: [0.14, 0.06], color: 0xb4cf86, alpha: [1, 0.2], sprite: 'drop', gravity: 9, exact: true });
        g.particles.emit({ pos: h, count: 14, radius: 0.3, vel: back.clone().multiplyScalar(1.6), life: [0.5, 1], size: [0.3, 1.3], color: 0xf2f9ff, alpha: [0.5, 0], sprite: 'smoke', drag: 2, exact: true }); };
      b.sneeze(nh); await c.wait(0.92); splat(0.7); await c.wait(1.5);
      N.char.eyesClosed = 0; await c.wait(0.25);
      // the second one from behind Naor's shoulder: the whole great face, drawing breath… and then straight at him
      { const sh = c.head(N).addScaledVector(away, -3.1).addScaledVector(perp, cp === c1 ? 2.1 : -2.1); sh.y = Math.max(N.pos.y + 1.9, g.terrain.heightAt(sh.x, sh.z) + 1.2); c.shot(sh, b.head.localToWorld(V(0, -0.2, 0.4)).lerp(c.head(N), 0.55), { dur: 4, fov: 56 }); }
      await c.wait(0.35); b.sneeze(c.head(N)); await c.wait(0.92); splat(1); await c.wait(1.5);
      c.closeUp(N); await c.wait(1.3); N.char.eyesClosed = 0; await c.wait(0.5);
      b.script = { goal: b.pos.clone().addScaledVector(away, 2.2), speed: 1.2 };   // a step back: the close-ups that follow are not blocked by him
      N.char.play(null, 0.4); }
    await c.say(N, '…It sneezed on me. Twice. On purpose.', '…הוא התעטש עליי. פעמיים. בכוונה.', { face: 'concern' });
    c.closeUp(M);
    await c.say(M, 'I think that means he likes you.', 'אני חושבת שזה אומר שהוא אוהב אותך.', { face: 'smile' });
    c.onUpdate = null; N.char.leanK = 0; N.char.eyesClosed = 0;
    c.closeUp(hero);
    await c.say(hero, "He does. That's his happy sneeze.", 'הוא אוהב. זה העיטוש השמח שלו.', { face: 'smile' });
    c.after(() => { c.onUpdate = null; M.held = N.held = false; N.char.leanK = 0; N.char.eyesClosed = 0; b.mode = 'wait'; b.script = {}; saga.joinParty(); g.quests.start('n_village'); g.save.auto(); });
  },
  // the three of them on the bison: north to south, and the journey begins
  async journeyBegins(c, g, saga) {
    const b = g.bison, hero = g.player, M = g.companion, N = g.companion2;
    if (!hero.mount && b.present) { b.mount(hero); }
    [M, N].forEach((n, i) => { if (n && n.inParty && !n.seat) { n.teleportNear(); n.board?.(b, i + 1); } });
    c.mood('epic');
    c.shot(c.rel(b, 7, 2.2, 9), b.pos.clone().setY(b.pos.y + 2), { follow: b, dur: 6 }); c.shotK.look = V(0, 2, 0);
    await c.wait(1.2);
    await c.say(hero, 'Bison! Fly!', 'ביזון! עוף!');
    b.autoCtl = { mag: 0.2, wish: V(0, 0, 1), sprint: false, jumpHeld: true, down: false, camPitch: 0.15 };
    await c.wait(2.4);
    const dir = V(P.village.x - b.pos.x, 0, P.village.z - b.pos.z).normalize();
    b.autoCtl = { mag: 1, wish: dir, sprint: true, jumpHeld: true, down: false, camPitch: 0.05 };
    const off = dir.clone().multiplyScalar(-10).add(V(dir.z * 7, 3, -dir.x * 7));
    c.shot(b.pos.clone().add(off), b.pos.clone(), { follow: b, off, dur: 12 }); c.shotK.look = V(0, 2, 0);
    if (N) await c.say(N, 'I am holding on! I am holding on SO tight!', 'אני מחזיק! אני מחזיק כל כך חזק!', { face: 'surprised', anim: null });
    b.autoCtl.jumpHeld = false;
    if (M) await c.say(M, 'Look, Naor. The whole north, from above.', 'תסתכל, נאור. כל הצפון, מלמעלה.', { face: 'smile', anim: null });
    c.orbit(b.pos.clone().setY(b.pos.y + 4), 40, 12, 0, 0.6, { dur: 14, fov: 50, follow: b });
    await c.narrate('And so three travellers who had not known each other that morning set out together: to learn the four elements, to find what the hundred years had stolen, and to restore the balance of the world.', 'וכך שלושה מטיילים, שבבוקר עוד לא הכירו זה את זה, יצאו לדרך יחד: ללמוד את ארבעת היסודות, למצוא את מה שמאה השנים גנבו, ולהחזיר לעולם את האיזון.');
    await c.wait(1);
    await c.fade(1, 1.4);
    await c.card('', 'המסע מתחיל', 'סוף פרק 1 · ההתעוררות', 5);
    saga.finishCh1();
    await g.chapters.titleCard(c, 1);
    b.autoCtl = { mag: 0.6, wish: dir, sprint: false, jumpHeld: false, down: false, camPitch: 0.05 };
    c.after(() => { b.autoCtl = null; });
  },
  // the Ash Patrol arrives just after the Keeper said it never does
  async patrol(c, g, saga) {
    const ivo = g.npcById.ivo, T = g.companion2, hero = g.player;
    const foes = await saga.patrolSetup() || [];
    for (const f of foes) f.passive = true;
    const v0 = g.npcById.v0;
    c.shot(c.rel(hero, 2.4, 1.6, -2.2), c.head(ivo), { fov: 44 });
    await c.say(v0 || ivo, 'Soldiers! Soldiers on the east road! The Ashen Host!', 'חיילים! חיילים בדרך המזרחית! צבא אומת האש!', { anim: 'nervous' });
    c.closeUp(ivo);
    await c.say(ivo, '…Rarely.', '…כמעט אף פעם.', { face: 'concern' });
    c.closeUp(T);
    await c.say(T, 'You just had to say it.', 'היית חייב להגיד את זה.', { face: 'concern' });
    if (foes[0]) { c.shot(foes[0].pos.clone().add(V(-12, 4, 10)), foes[0].center.clone(), { dur: 4 }); await c.wait(2.2); }
    c.mood('battle');
    for (const f of foes) { f.passive = false; f.aggro = true; }
    c.after(() => g.quests.start('c1_patrol'));
  },
  // Elder Sefa's grave at the foot of the broken tower: grief turns to anger, and the Avatar State takes him by itself.
  // He rises into the air in a storm of wind and light; Mira and Naor do not know what is happening to him; Mira talks
  // him down; he sinks back to the ground, and he cannot tell them what it was
  async memory(c, g, saga) {
    const hero = g.player, R = g.companion, T = g.companion2, M = g.sanctum.memorialPos, A = g.avatar;
    c.lock = true;   // (the whole grave scene, from the first line to the end, is never skipped)
    c.mood('sad');
    if (hero.mount) hero.mount.dismount(true);
    for (const n of [R, T]) if (n) { n.leave(); n.setOffstage(false); n.held = true; }
    R?.placeAt(M.clone().add(V(2.6, 0, 4.6)), Math.PI * 1.15); T?.placeAt(M.clone().add(V(-2.8, 0, 4.8)), Math.PI * 0.85);
    hero.place(M.x, M.z + 2.7, Math.PI);
    const gy = hero.pos.y;
    c.orbit(M.clone().setY(M.y + 2), 14, 6, 0.3, 0.7, { dur: 10, fov: 46 });
    await c.wait(2);
    hero.char.play('crouch', 0.9);   // he kneels down slowly by the stone
    c.shot(c.rel(hero, 1.0, 0.9, 1.6), M.clone().setY(M.y + 0.9), { fov: 40, to: c.rel(hero, 0.7, 0.8, 1.2), dur: 7 });
    await c.say(hero, 'A grave… "Elder Sefa, who gave the wind a home." Someone buried her here.', 'קבר… "הזקנה ספה, שנתנה לרוח בית." מישהו קבר אותה כאן.');
    await c.say(hero, 'She told me to go. She stayed and held the door, so I could fly away. And I left her.', 'היא אמרה לי ללכת. היא נשארה והחזיקה את הדלת, כדי שאוכל לעוף. ואני עזבתי אותה.');
    c.closeUp(hero, null, -1); hero.char.browUp = 1;
    await c.say(hero, 'They did this. The Fire Nation. They burned my home, they killed my people, they took her…', 'הם עשו את זה. אומת האש. הם שרפו לי את הבית, הם הרגו את האנשים שלי, הם לקחו אותה…', { anim: null });
    // the voice changes first: deep and loud, many voices at once - every master before him speaking through him -
    // thunder overhead, the wind rising round the courtyard; then the state takes him
    c.mood('tension'); hero.char.play(null, 1.6);   // he gets up slowly as the anger takes him (no jump from kneeling to standing)
    g.audio.play('thunder', null, 0.55); g.sky.flash = 0.5; c.shake(0.35);
    { const f = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw)); c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: f.clone().multiplyScalar(1.5).setY(1.2), dur: 6, fov: 38, fov2: 29, glide: 1.4 }); c.shotK.look = V(0, -0.02, 0); }
    // it begins in him while he speaks: the arrows and then the eyes fill with light, the frown, the arms opening, the wind
    if (A) { A.wake(2.6, true); if (A.waking) A.waking.cap = 0.42; } hero.char.browUp = 0; hero.char.browDown = 1; hero.char.pose = { kind: 'gather', k: 0, dur: 1.6, hold: true, amt: 0.7 };
    let rage = 0.35; const rageF = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw));
    const glare = () => { hero.talkLook = g.camera.position; };   // straight at us, not aside at his friends
    c.after(() => { hero.talkLook = null; hero.char.browDown = 0; });
    c.onUpdate = (dt) => { glare(); c.shake(0.05 * rage); if (Math.random() < 0.9 * rage) gust(3);
      if (Math.random() < rage * 0.5) g.particles.emit({ pos: hero.pos.clone().addScaledVector(rageF, -0.4).setY(gy + 0.2), count: 1, radius: 1.4, vel: V(0, 2.2, 0), life: [0.9, 1.6], size: [0.1, 0.07], color: Math.random() < 0.5 ? 0x8a9a4a : 0xb08a50, alpha: [0.95, 0], sprite: 'leaf', swirl: 6, swirlC: hero.pos.clone(), drag: 0.2, rotV: 7 });
      if (Math.random() < rage * 0.6) g.particles.emit({ pos: hero.pos.clone().setY(gy + 0.1), count: 2, radius: 2, radial: 2.5, life: [0.7, 1.3], size: [0.6, 1.9], color: 0xd2d6da, alpha: [0.2, 0], sprite: 'smoke', swirl: 4, swirlC: hero.pos.clone(), drag: 1.2 }); };
    const gust = (n) => g.particles.emit({ pos: hero.pos.clone().setY(hero.pos.y + 0.3), count: n, radius: 3.5, spread: 0.1, vel: V(0, 2.5, 0), life: [0.6, 1.2], size: [0.06, 0.8], color: 0xeef6ff, alpha: [0.45, 0], sprite: 'streak', swirl: 9, swirlC: hero.pos.clone(), drag: 0.4 });
    gust(40);
    await c.say(hero, 'Fire Nation… You took our home. You took our people.', 'אומת האש… לקחתם לנו את הבית. לקחתם לנו את האנשים.', { anim: null, boom: true, look: false });
    g.audio.play('thunder', null, 0.7); g.sky.flash = 0.8; c.shake(0.55); gust(70); rage = 0.8; if (A?.waking) A.waking.cap = 0.7; if (hero.char.pose) hero.char.pose.amt = 1;
    // from low in front, looking up at him: small boy, enormous voice, the sky dark and flashing behind
    { const f = rageF, sd = V(f.z, 0, -f.x); c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: f.clone().multiplyScalar(1.15).addScaledVector(sd, 0.25).setY(0.72), dur: 5, fov: 52, fov2: 42, glide: 1.0 }); c.shotK.look = V(0, -0.06, 0); }
    await c.say(hero, 'WE WILL NOT FORGIVE THIS!', 'אנחנו לא נסלח על זה!', { anim: null, boom: true, look: false });
    // it wakes by itself: no button, nobody asked it
    c.mood('epic');
    let lift = 0, top = 7, down = false, rising = false, gale = 0; const ctr = V(M.x, gy, M.z + 2.7);
    // a sphere of spinning air round him, lit from within
    const orbM = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.75, 0.9, 1.25), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide });
    const orb = new THREE.Object3D(); g.scene.add(orb);   // (no bubble round him: only the storm and the light)
    const orbL = g.magic.light(0xbfe6ff, 0, ctr, 18) || { intensity: 0, position: new THREE.Vector3() };
    // and the column of wind he rises in, like a tornado: two layers of streaked air turning opposite ways, narrow at
    // his feet and wide above him, with leaves and dust whirling up through it
    const tw = (() => { const cv = document.createElement('canvas'); cv.width = 256; cv.height = 128; const x = cv.getContext('2d'); x.clearRect(0, 0, 256, 128);
      for (let i = 0; i < 70; i++) { const y = Math.random() * 128, w = 30 + Math.random() * 120, x0 = Math.random() * 256, a = 0.15 + Math.random() * 0.5; x.strokeStyle = `rgba(235,245,255,${a})`; x.lineWidth = 1 + Math.random() * 3; x.beginPath(); x.moveTo(x0, y); x.quadraticCurveTo(x0 + w / 2, y - 8 - Math.random() * 10, x0 + w, y - 4); x.stroke(); }
      const t = new THREE.CanvasTexture(cv); t.wrapS = t.wrapT = THREE.RepeatWrapping; return t; })();
    const funnel = [0, 1].map((i) => { const tex = tw.clone(); tex.needsUpdate = true; tex.repeat.set(3 + i, 2);
      const m = new THREE.Mesh(new THREE.CylinderGeometry(4.6 - i * 1.2, 1.4 - i * 0.4, top + 5, 40, 1, true), new THREE.MeshBasicMaterial({ map: tex, color: new THREE.Color(0.85, 0.95, 1.2), transparent: true, opacity: 0, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }));
      m.position.set(ctr.x, gy + (top + 5) / 2 - 0.2, ctr.z); m.visible = false; g.scene.add(m); return m; });   // (the drawn funnel looked like a glass egg round him: not shown, the wind is made of air, leaves and dust)
    // Mira and Naor caught in the gale: leaning hard into it, a forearm up before the face, the other arm back for
    // balance, buffeted and shoved back a step at a time (they can hardly stand, let alone walk)
    const pals = [R, T].filter(Boolean);
    for (const n of pals) { n.char.pose = { kind: 'brace', k: 0, dur: 0.5, hold: true, amt: 0 }; n.char.footIK = true; n._gust = 0; }
    const struggle = (dt) => {
      const want = down ? Math.max(0, (lift - 0.15) / 0.85) : rising ? 1 : 0.75;
      gale += (want - gale) * Math.min(1, dt * (want > gale ? 2.5 : 1.2));
      for (const n of pals) { const ch = n.char, away = n.pos.clone().sub(ctr).setY(0), d = away.length() || 1; away.multiplyScalar(1 / d);
        if (!n._walk) n.yaw = Math.atan2(-away.x, -away.z);   // face the storm
        n._gust = Math.max(0, n._gust - dt); if (gale > 0.4 && n._gust <= 0 && Math.random() < dt * 0.8) n._gust = 0.5;   // a blast: shoved back
        const shove = n._gust > 0 ? Math.sin((n._gust / 0.5) * Math.PI) : 0, tb = performance.now() * 0.009 + (n === R ? 0 : 2);
        ch.leanK = gale * (0.3 + Math.sin(tb) * 0.03) - shove * 0.12 * gale;   // into the wind; a blast straightens them up
        if (ch.pose?.kind === 'brace') ch.pose.amt = Math.min(1, gale * 1.4) * (n._talk ? 0.55 : 1);
        const back = (shove * 1.1 * gale + (n._walk ? 0 : 0.05 * gale)) * dt; if (d < 9) { n.pos.addScaledVector(away, back); n.pos.y = g.collision.groundAt(n.pos.x, n.pos.z, n.pos.y + 1); }
        if (n._walk) { const to = n._walk.clone().sub(n.pos).setY(0), L = to.length(); if (L < 0.1) { n._walk = null; n.heldSpeed = 0; }
          else { to.multiplyScalar(1 / L); n.yaw = Math.atan2(to.x, to.z); const sp = (0.55 + 0.25 * Math.sin(tb * 0.7)) * (1 - shove * 0.9); n.pos.addScaledVector(to, Math.min(L, sp * dt)); n.pos.y = g.collision.groundAt(n.pos.x, n.pos.z, n.pos.y + 1); n.heldSpeed = sp * 1.4; } }
        if (gale > 0.3 && Math.random() < dt * 6 * gale) g.particles.emit({ pos: n.pos.clone().setY(n.pos.y + 0.05), count: 1, radius: 0.3, vel: away.clone().multiplyScalar(3).setY(0.3), life: [0.5, 0.9], size: [0.4, 1.0], color: 0xd8dde4, alpha: [0.3, 0], sprite: 'dust', drag: 1.5 });
      }
    };
    c.onUpdate = (dt) => {
      { const ee = lift * lift * (3 - 2 * lift); funnel.forEach((m, i) => { m.rotation.y += dt * (i ? -5.5 : 3.6); m.material.map.offset.y += dt * (0.5 + i * 0.4); m.material.opacity = (i ? 0.32 : 0.42) * ee; m.scale.set(0.7 + 0.3 * ee, Math.max(0.05, ee), 0.7 + 0.3 * ee); m.position.y = gy + (top + 5) / 2 * Math.max(0.05, ee) - 0.2; });
        if (ee > 0.02) { const h = hero.pos.y - gy, a = Math.random() * 6.283, r = 1 + Math.random() * 2.2; g.particles.emit({ pos: V(ctr.x + Math.cos(a) * r, gy + Math.random() * (h + 2), ctr.z + Math.sin(a) * r), count: 2, spread: 0.3, vel: V(-Math.sin(a) * 9, 2.5, Math.cos(a) * 9), velSpread: 0.6, life: [0.5, 0.9], size: [0.25, 1.3], color: 0xf2f7fc, alpha: [0.38 * ee, 0], sprite: 'smoke', swirl: 7, swirlC: ctr.clone(), drag: 0.3, exact: true }); }
        if (Math.random() < 0.7 * ee) g.particles.emit({ pos: ctr.clone().setY(gy + 0.4), count: 2, radius: 1.6, vel: V(0, 4 + 3 * ee, 0), velSpread: 0.6, life: [1.2, 2.2], size: [0.12, 0.08], color: Math.random() < 0.5 ? 0x8a9a4a : 0xb08a50, alpha: [0.95, 0], sprite: 'leaf', swirl: 7, swirlC: ctr.clone(), drag: 0.2, rotV: 6 }); }
      if (hero.char.browDown) glare();
      const A2 = g.avatar; if (A2 && !down) { if (!A2.active && !A2.waking && !A2._closing) A2.begin(); A2.charge = 100; }
      lift = down ? Math.max(0, lift - dt * 0.55) : rising ? Math.min(1, lift + dt * 0.32) : 0;
      struggle(dt);
      const e = lift * lift * (3 - 2 * lift); if (rising) hero.pos.set(ctr.x, gy + top * e + Math.sin(performance.now() / 600) * 0.08 * e, ctr.z); hero.vel?.set(0, 0, 0);
      orb.position.copy(hero.pos).setY(hero.pos.y + 0.9); orb.rotation.y += dt * 4; orbM.opacity = 0 * e * (0.85 + 0.15 * Math.sin(performance.now() / 90)); orb.scale.setScalar(0.8 + 0.4 * e); orbL.position.copy(orb.position); orbL.intensity = 6 * e;
      if (Math.random() < 0.9 * e) g.particles.emit({ pos: orb.position, count: 3, radius: 1.7 * orb.scale.x, spread: 0.02, life: [0.3, 0.6], size: [0.05, 0.5], color: 0xffffff, alpha: [0.6, 0], sprite: 'streak', swirl: 14, swirlC: orb.position.clone(), drag: 0.2 });
      if (!down || lift > 0.2) {
        g.particles.emit({ pos: ctr.clone().setY(gy + 0.3), count: 4, radius: 3 + 3 * e, spread: 0.1, vel: V(0, 3 + 5 * e, 0), life: [0.6, 1.2], size: [0.06, 0.9], color: 0xeef6ff, alpha: [0.5, 0], sprite: 'streak', swirl: 9, swirlC: ctr.clone(), drag: 0.4 });
        if (Math.random() < 0.5) g.particles.emit({ pos: ctr.clone().setY(gy + 0.1), count: 3, radius: 2 + 4 * e, radial: 4, life: [0.6, 1.2], size: [0.6, 1.8], color: 0xcfd8e0, alpha: [0.3, 0], sprite: 'dust', drag: 2 });
        if (Math.random() < 0.2) g.vegetation?.push?.(ctr.x, ctr.z, 10, 0.6);
        c.shake(0.08 * e);
      }
    };
    if (A?.waking) A.waking.cap = 1; else if (A) A.wake(2.6, true); else g.audio.play('avatarOn', hero.pos);
    // the state takes him on the ground first: seen whole, from a step back, so the light and the wind are round him
    // (not across his face); a few seconds like this - and then he rises
    { const f = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw)), sd = V(f.z, 0, -f.x); c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: f.clone().multiplyScalar(1.9).addScaledVector(sd, 1.5).setY(1.0), dur: 30, fov: 46, glide: 1.6 }); c.shotK.look = V(0, -0.3, 0); }
    await c.wait(2.7); hero.char.eyesClosed = 0;
    await c.say(hero, 'They took everything!', 'הם לקחו הכול!', { anim: null, hold: 0.1, boom: true, look: false }); hero.char.browDown = 0; hero.talkLook = null;
    // the two of them in it: the courtyard a storm, Mira and Naor bent double into the wind behind their arms
    if (R) { const toH = ctr.clone().sub(R.pos).setY(0).normalize(), sd = V(toH.z, 0, -toH.x);
      c.shot(R.pos.clone().addScaledVector(sd, -2.3).addScaledVector(toH, 0.9).setY(R.pos.y + 1.15), R.pos.clone().addScaledVector(toH, 0.4).setY(R.pos.y + 1.05), { to: R.pos.clone().addScaledVector(sd, -2.0).addScaledVector(toH, 1.1).setY(R.pos.y + 1.1), dur: 4, fov: 44 }); }
    await c.wait(2.2);
    // he rises: a storm of wind round him, the light in his eyes and on his arrows
    hero.scripted = true; hero.char.pose = { kind: 'stomp', k: 0, dur: 1.2, hold: true }; hero.char.eyesClosed = 0; rising = true;
    c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: V(-2.3, 0.35, 4.2), dur: 30, fov: 50, glide: 1.4 }); c.shotK.look = V(0, -0.35, 0);   // the lens goes up with him
    g.audio.play('airBlast', ctr); await c.wait(1.2); g.audio.play('thunder');
    await c.wait(2.2);
    const ots = (n, d = 2.0) => { const toH = ctr.clone().sub(n.pos).setY(0).normalize(); n.yaw = Math.atan2(toH.x, toH.z); const side = V(toH.z, 0, -toH.x);
      c.shot(n.pos.clone().addScaledVector(toH, -d).addScaledVector(side, 0.7).setY(n.pos.y + 1.2), hero.pos.clone().setY(hero.pos.y + 0.6), { fov: 50, dur: 5, to: n.pos.clone().addScaledVector(toH, -d * 0.85).addScaledVector(side, 0.6).setY(n.pos.y + 1.0) }); };
    if (R) { ots(R); await c.wait(1.2); c.shot(c.rel(R, 0.4, 1.6, 1.6), c.head(R), { fov: 40, dur: 4 }); await c.say(R, 'Arin?! What is happening to him?!', 'ארין?! מה קורה לו?!', { face: 'surprised', anim: null }); }
    if (T) { const toH = ctr.clone().sub(T.pos).setY(0).normalize(); T.yaw = Math.atan2(toH.x, toH.z); c.shot(c.rel(T, -0.4, 1.6, 1.6), c.head(T), { fov: 40, dur: 4 }); await c.say(T, 'His eyes… and the arrows… they are glowing! Is that a monk thing? Tell me that is a normal monk thing!', 'העיניים שלו… והחצים… הם זוהרים! זה משהו של נזירים? תגידי לי שזה משהו רגיל של נזירים!', { face: 'surprised', anim: null }); }
    if (R) { c.closeUp(R); await c.say(R, "I don't know! It's the Avatar… It must be the Avatar State. When the Avatar is in danger, or in pain…", 'אני לא יודעת! זה האווטאר… זה בטח מצב האווטאר. כשהאווטאר בסכנה, או כואב לו…', { face: 'concern', anim: null }); }
    // from below: the boy in the sky, in a storm of light
    c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: V(1.8, -1.5, 3.6), dur: 30, fov: 48, glide: 1.2 }); c.shotK.look = V(0, -0.3, 0);
    await c.wait(2.4);
    // Mira walks into the wind
    if (R) { R._walk = ctr.clone().add(V(1.6, 0, 2.4)); R._walk.y = R.pos.y;
      { const toH = ctr.clone().sub(R.pos).setY(0).normalize(), sd = V(toH.z, 0, -toH.x), mid = R.pos.clone().lerp(R._walk, 0.5);
        c.shot(mid.clone().addScaledVector(sd, 3.6).addScaledVector(toH, -1.2).setY(R.pos.y + 1.2), R.pos.clone().setY(R.pos.y + 1.0), { follow: R, off: sd.clone().multiplyScalar(3.4).addScaledVector(toH, -1.6).setY(1.2), dur: 9, fov: 44 }); c.shotK.look = V(0, -0.45, 0); }
      for (let i = 0; i < 70 && R._walk; i++) await c.wait(0.1);
      if (R._walk) { R.placeAt(R._walk, R.yaw); R._walk = null; R.heldSpeed = 0; }
      R._talk = true; ots(R, 1.6);
      await c.say(R, 'Arin! Listen to me! I know you are hurting. Sefa was your family. She loved you.', 'ארין! תקשיב לי! אני יודעת שכואב לך. ספה הייתה המשפחה שלך. היא אהבה אותך.', { anim: null });
      await c.say(R, 'But you are not alone. You still have a family. Naor and me… we are your family now.', 'אבל אתה לא לבד. עדיין יש לך משפחה. נאור ואני… אנחנו המשפחה שלך עכשיו.', { anim: null }); }
    if (T) await c.say(T, 'Yeah! Even if I am the annoying part of the family. Every family has one!', 'כן! גם אם אני החלק המעצבן של המשפחה. בכל משפחה יש אחד!', { anim: null });
    // he hears them: the wind drops, the light fades, he sinks slowly back to the ground
    c.mood('sad'); down = true;
    { const f = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw)); c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: f.clone().multiplyScalar(1.5).setY(1.45), dur: 9, fov: 36, glide: 1.6 }); c.shotK.look = V(0, -0.05, 0); }
    if (A) { A.charge = 100; }
    await c.wait(1.8);
    if (A?.active) { A.active = false; A.cool = 0; g.audio.play('avatarOff', hero.pos); }
    await c.wait(1.4);
    c.shot(ctr.clone().add(V(-4, 1.6, 6)), ctr.clone().setY(gy + 1.4), { to: ctr.clone().add(V(-3, 1.3, 4.5)), dur: 6, fov: 44, glide: 1.8 });
    await c.wait(2.6);
    c.onUpdate = null; hero.pos.y = gy; hero.scripted = false; hero.char.pose = null; hero.char.browUp = 0; for (const n of pals) { n.char.leanK = 0; n.char.pose = null; n.heldSpeed = 0; n._walk = null; n._talk = false; } orb.removeFromParent();  orbL.removeFromParent(); for (const m of funnel) { m.removeFromParent(); m.geometry.dispose(); m.material.map.dispose(); m.material.dispose(); }
    hero.char.play('crouch', 0.9);   // back on the ground he sinks to his knees, spent (slowly, not a jump)
    if (T) { T.placeAt(ctr.clone().add(V(-1.6, 0, 2.2)), Math.PI * 0.85); }
    if (T) { c.closeUp(T, hero); await c.say(T, 'Arin… What was that?', 'ארין… מה זה היה?', { face: 'concern' }); }
    c.closeUp(hero, null, 1);
    await c.say(hero, "I don't know. It doesn't usually happen to me. I… I don't know what it is.", 'אני לא יודע. זה לא קורה לי בדרך כלל. אני… אני לא יודע מה זה.');
    await c.say(hero, 'It was like the whole world was screaming inside me. And then I heard your voices.', 'זה היה כאילו כל העולם צועק בתוכי. ואז שמעתי את הקולות שלכם.');
    if (R) { c.closeUp(R, hero); await c.say(R, 'We are here. We are not going anywhere.', 'אנחנו כאן. אנחנו לא הולכים לשום מקום.', { face: 'concern' }); }
    hero.char.play(null, 1.4);   // he gets up slowly, hearing her
    // her voice, in the wind; and her chime, still singing
    c.shot(c.rel(hero, -1.2, 2.2, -1.5), M.clone().setY(M.y + 1), { to: c.rel(hero, -0.8, 2.6, -1.0), dur: 8, fov: 50, glide: 1.5 });
    c.flash(0.25); g.audio.play('level'); c.mood('hope');
    await c.say({ name: 'ספה (זיכרון)', voice: { g: 'f', pitch: 0.8, rate: 0.8, idx: 1 } }, 'Remember this courtyard. Remember that you were loved here.', 'תזכור את החצר הזאת. תזכור שאהבו אותך כאן.');
    c.closeUp(hero);
    g.sanctum.memorial.visible = false; if (!g.inv.count('sefa_chime')) g.inv.add('sefa_chime');
    await c.say(hero, 'Her wind chime… It still sings.', 'פעמון הרוח שלה… הוא עדיין שר.');
    c.after(() => { for (const n of [R, T]) if (n) { n.held = false; n.join(); } });
  },
  // the end of Chapter Two: north, to water
  async ch2End(c, g, saga) {
    c.mood('hope');
    c.shot(V(S0.x - 40, g.sanctum.base + 10, S0.z + 30), V(S0.x, g.sanctum.base + 6, S0.z - 40), { to: V(S0.x - 20, g.sanctum.base + 22, S0.z + 10), lookTo: V(S0.x - 40, g.sanctum.base + 30, S0.z - 200), dur: 12, fov: 50 });
    await c.narrate('The Master of the Four Elements had seen what was lost. Now it was time to learn what could still be saved.', 'מאסטר ארבעת היסודות ראה את מה שאבד. עכשיו הגיע הזמן ללמוד מה עוד אפשר להציל.');
    await c.wait(1);
    await c.fade(1, 1.2);
    g.chapters.complete(1);
    await c.card('סוף פרק 2', '', '', 3.5);
    await g.chapters.titleCard(c, 2);
    c.after(() => saga.path.toCh3());
  },
};
SCENES.ch1End = SCENES.ch2End;   // (old saves)
Object.assign(SCENES, AP_SCENES, CH4_SCENES, CH5_SCENES, JOURNEY_SCENES);
export const CHAPTER_LIST = CHAPTERS;
Saga.SCENES = SCENES;   // (the warm-up of main.js builds the story's props from here)
