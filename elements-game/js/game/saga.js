// The saga: the main story told in chapters. This file holds the people who appear in it (the monks of the Windmere
// Sanctum a hundred years ago, the Marshal of the Ashen Host, Tam the cartographer), every conversation (English voice,
// Hebrew subtitles), the quests of the Prologue and Chapter One, the cinematic scenes between them, and the director
// that sets the world up for each chapter (which era, who stands where, the time of day, the music).
import * as THREE from 'three';
import { PLACES } from '../world/layout.js';
import { NPC, Companion } from '../actors/npc.js';
import { Soldier, fireBolt } from '../actors/soldier.js';
import { CHAPTERS } from './chapters.js';
import { ITEMS } from './quests.js';
import { rand, pick, clamp } from '../core/util.js';

const P = PLACES, S0 = PLACES.sanctum;
const V = (x, y, z) => new THREE.Vector3(x, y, z);
Object.assign(ITEMS, {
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
  { id: 'varn', era: 'past', name: 'המרשלית איזולדה וארן', nameEn: 'Marshal Ysolde Varn', head: 'Female_Adult_11', body: 'Female_Adult_11', height: 1.76, cape: 0x1a0c0a, capeLen: 1.45, outfit: { shirt: 0x5a0e0a, pants: 0x141010, boots: 0x0c0a09 },
    voice: { g: 'f', pitch: 0.7, rate: 0.9, idx: 4 }, offstart: true },
  { id: 'tam', era: 'present', name: 'טאם רידוויק', nameEn: 'Tam Reedwick', head: 'Male_Adult_12', body: 'Male_Adult_12', height: 1.68, young: 1.08, outfit: { shirt: 0x5f6b3a, pants: 0x5a4632, boots: 0x3a2a1c },
    companion: true, el: 'sling', side: 1.6, voice: { g: 'm', pitch: 1.2, rate: 1.12, idx: 2 },
    barks: {
      combat: [["Sling ready! Point me at something!", 'קלע מוכן! תכוונו אותי למשהו!'], ["I'm not a mage, but I have excellent aim! …Usually.", 'אני לא מאג, אבל יש לי כיוון מעולה! …בדרך כלל.']],
      lowhp: [["Ow! Ow ow ow. I'm fine. Mostly.", 'איי! איי איי. אני בסדר. בערך.']],
      levelup: [["Whoa! Do that again, I want to draw it!", 'וואו! תעשה את זה שוב, אני רוצה לצייר את זה!']],
      rain: [['Rain! My maps! Everybody protect the maps!', 'גשם! המפות שלי! כולם להגן על המפות!']],
      night: [['Fun fact: I can navigate by the stars. Less fun fact: I always pick the wrong star.', 'עובדה מעניינת: אני יודע לנווט לפי הכוכבים. עובדה פחות מעניינת: אני תמיד בוחר בכוכב הלא נכון.']],
      lake: [['I mapped this whole lake once. Took me a week.', 'מיפיתי פעם את כל האגם הזה. לקח לי שבוע.']],
      falls: [['Silverfall. Height: very. Drop: also very.', 'מפל הכסף. גובה: מאוד. נפילה: גם מאוד.']],
      combo: [['Two elements at once?! My notebook is not ready for this.', 'שני יסודות בבת אחת?! המחברת שלי לא מוכנה לזה.']],
    } },
];

// ---------------- conversations ----------------
const line = (who, en, he, next, x = {}) => ({ who, en, he, next, ...x });
export const SAGA_DIALOGUES = {
  // ===== Prologue =====
  p_wake: { start: 'a', focus: 'sefa', nodes: {
    a: line('sefa', 'Up already, Arin? The wind told me you would be first in the courtyard again.', 'כבר ער, ארין? הרוח סיפרה לי שתהיה שוב הראשון בחצר.', 'b', { face: 'smile' }),
    b: { choices: [
      { en: 'Kelo woke me. He wanted breakfast.', he: 'קלו העיר אותי. הוא רצה ארוחת בוקר.', next: 'c1' },
      { en: 'I had the dream again. Four lights, falling from the sky.', he: 'חלמתי שוב את החלום. ארבעה אורות שנופלים מהשמיים.', next: 'c2', do: (g) => g.flag('dream', 1) },
    ] },
    c1: line('sefa', 'Ha! That bison eats more than the whole Order. Go and see Brother Oren in the kitchen, before Kelo finds the melon garden.', 'הא! הביזון הזה אוכל יותר מכל המסדר. לך אל האח אורן במטבח, לפני שקלו ימצא את גינת המלונים.', 'd', { face: 'smile' }),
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
    c: line('oren', 'Now off to Sister Lio on the middle terrace. And if you see Kelo near my melons, tell him I know where he sleeps.', 'ועכשיו לאחות ליאו במרפסת האמצעית. ואם תראה את קלו ליד המלונים שלי, תגיד לו שאני יודע איפה הוא ישן.', 'end'),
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
    b: line('lio', 'You have earned a reward. Kelo is restless. Take him up for a real flight, through the five wind rings around the heights.', 'הרווחת פרס. קלו חסר מנוחה. קח אותו לטיסה אמיתית, דרך חמש טבעות הרוח שסביב הרמה.', 'c'),
    c: line('lio', 'Call him with B, climb on, and jump to rise. Hold on tight. He likes to show off.', 'קרא לו עם B, עלה עליו, וקפוץ כדי להמריא. תחזיק חזק. הוא אוהב להשוויץ.', 'end'),
  } },
  sefa_seal: { start: 'a', focus: 'sefa', nodes: {
    a: line('sefa', 'You flew well. Half the Sanctum came out to watch you.', 'טסת יפה. חצי מהמקדש יצא לראות אותך.', 'b', { face: 'smile' }),
    b: line('sefa', 'Sit with me, Arin. There is something I have kept from you since the day you came to us.', 'שב איתי, ארין. יש משהו שהסתרתי ממך מהיום שבו הגעת אלינו.', 'c', { face: 'concern' }),
    c: line('hero', 'Is it about the dream?', 'זה קשור לחלום?', 'd'),
    d: line('sefa', 'Once in every generation, a child is born who can hear all four elements. Air, water, earth and fire. The old texts call that child the Fourfold.', 'פעם בכל דור נולד ילד שיכול לשמוע את כל ארבעת היסודות. אוויר, מים, אדמה ואש. הכתבים העתיקים קוראים לו "הארבע־פעמי".', 'e'),
    e: line('sefa', 'When you were born, the four Wellsprings flared at once. We knew then. You are the Fourfold, Arin.', 'כשנולדת, ארבעת המעיינות התלקחו בבת אחת. ידענו כבר אז. אתה הארבע־פעמי, ארין.', 'f'),
    f: { choices: [
      { en: "Me? But I'm just… me.", he: 'אני? אבל אני סתם… אני.', next: 'f1' },
      { en: "Why didn't you tell me?", he: 'למה לא סיפרת לי?', next: 'f2' },
    ] },
    f1: line('sefa', 'You are just you. That is exactly why it is you.', 'אתה סתם אתה. וזו בדיוק הסיבה שזה אתה.', 'g', { face: 'smile' }),
    f2: line('sefa', 'Because a child should get to be a child. Your mornings, your chimes, your bison. For as long as the world allowed.', 'כי ילד צריך להיות ילד. הבקרים שלך, הפעמונים שלך, הביזון שלך. כל עוד העולם הרשה.', 'g', { face: 'concern' }),
    g: line('sefa', 'This is the Fourfold Seal. It was made for the one who carries the balance. Keep it close.', 'זה קמע החותם הרביעי. הוא נוצר בשביל מי שנושא את האיזון. שמור אותו קרוב.', 'h', { do: (g) => { if (!g.inv.count('amulet')) g.inv.add('amulet'); } }),
    h: line('sefa', 'There are rumours from the south. The Ember Coast has a new Sovereign, and his armies march under a banner of ash.', 'יש שמועות מהדרום. לחוף הגחלים יש ריבון חדש, וצבאותיו צועדים תחת דגל של אפר.', 'i', { face: 'concern' }),
    i: line('hero', 'Will they come here?', 'הם יבואו לכאן?', 'j'),
    j: line('sefa', 'The Sanctum has stood for a thousand years. Rest now. Tomorrow your real training begins.', 'המקדש עומד כבר אלף שנה. לך לנוח. מחר מתחילים האימונים האמיתיים שלך.', 'end', { face: 'smile' }),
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
    b: line('oren', "Here, the first slice is yours. Don't tell Kelo. He has the nose of a hunting hawk and the manners of a landslide.", 'הנה, הפרוסה הראשונה שלך. אל תספר לקלו. יש לו אף של נץ צייד ונימוסים של מפולת.', 'end'),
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

  // ===== Chapter One =====
  c1_meet: { start: 'a', focus: 'rhea', nodes: {
    a: line('rhea', "Easy, easy. You were half drowned. I'm Rhea. The loud one is Tam.", 'לאט, לאט. כמעט טבעת. אני ריאה. הרעשן הוא טאם.', 'b', { face: 'concern' }),
    b: line('tam', "Hi! Tam Reedwick. Cartographer, inventor, and as of today, professional rescuer of mysterious kids. What's your name?", 'היי! טאם רידוויק. קרטוגרף, ממציא, ומהיום גם מציל מקצועי של ילדים מסתוריים. איך קוראים לך?', 'c', { face: 'smile' }),
    c: { choices: [
      { en: 'Arin. Of the Windmere Sanctum.', he: 'ארין. ממקדש וינדמיר.', next: 'd' },
      { en: 'Where is Kelo? Is he alright?', he: 'איפה קלו? הוא בסדר?', next: 'c2' },
    ] },
    c2: line('rhea', "Your bison's fine. Snoring like a rockslide. He wouldn't let Tam anywhere near you.", 'הביזון שלך בסדר. נוחר כמו מפולת סלעים. הוא לא נתן לטאם להתקרב אליך.', 'c3', { face: 'smile' }),
    c3: line('tam', 'He sneezed on me. Twice. On purpose.', 'הוא התעטש עליי. פעמיים. בכוונה.', 'c4'),
    c4: line('hero', "I'm Arin. Of the Windmere Sanctum.", 'אני ארין. ממקדש וינדמיר.', 'd'),
    d: line('tam', 'The Windmere Sanctum? The ruins up on the heights? Nobody lives there. Nobody has for, like… a hundred years.', 'מקדש וינדמיר? ההריסות למעלה על הרמה? אף אחד לא גר שם. אף אחד לא גר שם כבר, נגיד… מאה שנה.', 'e', { face: 'surprised' }),
    e: line('hero', 'That is impossible. I was there last night. The Elder… the soldiers… the fire.', 'זה בלתי אפשרי. הייתי שם אתמול בלילה. הזקנה… החיילים… האש.', 'f'),
    f: line('rhea', 'Soldiers in crimson and black? With ash-grey masks?', 'חיילים באדום ושחור? עם מסכות בצבע אפר?', 'g', { face: 'concern' }),
    g: line('rhea', 'The Ashen Host. They burned the Sky Orders a hundred years ago. Every child in Elyndra learns that story.', 'צבא האפר. הם שרפו את מסדרי השמיים לפני מאה שנה. כל ילד באלינדרה לומד את הסיפור הזה.', 'h'),
    h: line('tam', "Wait. Wait wait wait. Air mage. Sky bison. Hundred-year-old clothes. Rhea… he's not lying. He's from back then.", 'רגע. רגע רגע רגע. מאג אוויר. ביזון שמיים. בגדים בני מאה. ריאה… הוא לא משקר. הוא משם. מאז.', 'i', { face: 'surprised' }),
    i: { choices: [
      { en: 'A hundred years… Everyone I knew…', he: 'מאה שנה… כל מי שהכרתי…', next: 'i1' },
      { en: 'Then I have to go back. Now.', he: 'אז אני חייב לחזור. עכשיו.', next: 'i2' },
    ] },
    i1: line('rhea', "Hey. Look at me. You're not alone. Whatever happened, we found you for a reason.", 'היי. תסתכל עליי. אתה לא לבד. מה שזה לא יהיה, מצאנו אותך מסיבה.', 'j', { face: 'concern', do: (g) => g.affinity(2) }),
    i2: line('rhea', "Go back where? Arin… there's nothing left up there. I'm sorry.", 'לחזור לאן? ארין… לא נשאר שם כלום. אני מצטערת.', 'j', { face: 'concern' }),
    j: line('tam', 'Lumenreach is close. The Keeper there, Ivo, knows every old story there is. If anyone can explain this, he can.', 'לומנריץ׳ קרובה. השומר שם, איבו, מכיר כל סיפור עתיק שיש. אם מישהו יכול להסביר את זה, זה הוא.', 'k'),
    k: line('rhea', "We'll take you. Both of us. …And your bison.", 'ניקח אותך. שנינו. …וגם את הביזון שלך.', 'end', { face: 'smile' }),
  } },
  c1_ivo: { start: 'a', focus: 'ivo', nodes: {
    a: line('ivo', 'Rhea, Tam… and who is — by the Four. That tattoo. Those colours. Child, where did you find the robes of a Sky Monk?', 'ריאה, טאם… ומי זה — בשם הארבעה. הקעקוע הזה. הצבעים האלה. ילד, איפה מצאת גלימות של נזיר שמיים?', 'b', { face: 'surprised' }),
    b: line('hero', 'I am a Sky Monk. Arin, of Windmere. Elder Sefa raised me.', 'אני נזיר שמיים. ארין, מווינדמיר. הזקנה ספה גידלה אותי.', 'c'),
    c: line('ivo', 'Sefa Windholm… That name is in the oldest book I own. She fell defending the Sanctum, a hundred years ago this autumn.', 'ספה וינדהולם… השם הזה מופיע בספר הכי עתיק שיש לי. היא נפלה בהגנה על המקדש, לפני מאה שנה, בסתיו הזה.', 'd', { face: 'concern' }),
    d: line('ivo', 'Since that night there have been no air mages. The Cinder Throne conquered the Stonehold kingdoms. The Tide-Clans hide in the northern ice.', 'מאז אותו לילה אין יותר מאגי אוויר. כס הגחלת כבש את ממלכות האבן. שבטי הגאות מסתתרים בקרח הצפוני.', 'e'),
    e: line('ivo', 'And the Wellsprings grow quiet. The elements fade. We call it the Quieting. Some whisper that the Throne itself is behind it.', 'והמעיינות משתתקים. היסודות דועכים. אנחנו קוראים לזה "ההשתקה". יש שלוחשים שהכס עצמו עומד מאחורי זה.', 'f', { face: 'concern' }),
    f: { choices: [
      { en: 'Then the Fourfold has to restore the balance.', he: 'אז הארבע־פעמי חייב להחזיר את האיזון.', next: 'f1' },
      { en: "What can I do? I'm only one boy.", he: 'מה אני יכול לעשות? אני רק ילד אחד.', next: 'f2' },
    ] },
    f1: line('ivo', 'The Fourfold… The legends said the Fourfold would return when the world needed it most. Perhaps the legends were simply patient.', 'הארבע־פעמי… האגדות אמרו שהארבע־פעמי יחזור כשהעולם יצטרך אותו יותר מכול. אולי האגדות פשוט היו סבלניות.', 'g'),
    f2: line('ivo', 'One boy who slept a hundred years and woke on our shore. I stopped believing in coincidences long ago.', 'ילד אחד שישן מאה שנה והתעורר על החוף שלנו. הפסקתי להאמין בצירופי מקרים מזמן.', 'g', { face: 'smile' }),
    g: line('ivo', 'Rest here, Arin. Lumenreach is a quiet place. The Host rarely comes this deep into the valley.', 'תנוח כאן, ארין. לומנריץ׳ היא מקום שקט. הצבא כמעט אף פעם לא מגיע כל כך עמוק לתוך העמק.', 'end'),
  } },
  c1_after: { start: 'a', focus: 'tam', nodes: {
    a: line('tam', 'Did you see that?! Stone, sling, BONK! Right on the helmet!', 'ראיתם את זה?! אבן, קלע, בום! בדיוק על הקסדה!', 'b', { face: 'smile' }),
    b: line('rhea', 'You missed four times.', 'פספסת ארבע פעמים.', 'c'),
    c: line('tam', 'Strategic misses. To lull them into a false sense of security.', 'פספוסים אסטרטגיים. כדי להרדים אותם לתחושת ביטחון מזויפת.', 'd'),
    d: line('hero', 'Rhea… during the fight. You threw fire. You are a fire mage.', 'ריאה… בזמן הקרב. זרקת אש. את מאגית אש.', 'e'),
    e: line('rhea', "…Keep your voice down. On the Ember Coast, fire mages who won't serve the Throne disappear. My brother Kaen did. One night he was there. In the morning, he wasn't.", '…תדבר בשקט. בחוף הגחלים, מאגי אש שלא משרתים את הכס נעלמים. אחי קאן נעלם. לילה אחד הוא היה שם. בבוקר הוא כבר לא היה.', 'f', { face: 'concern' }),
    f: { choices: [
      { en: "I'm sorry, Rhea. We'll find him.", he: 'אני מצטער, ריאה. נמצא אותו.', next: 'f1' },
      { en: 'Your secret is safe with me.', he: 'הסוד שלך שמור אצלי.', next: 'f2' },
    ] },
    f1: line('rhea', '…You barely know me.', '…אתה בקושי מכיר אותי.', 'f1b'),
    f1b: line('hero', 'I know you pulled me out of a lake.', 'אני יודע שמשכת אותי מתוך אגם.', 'f1c'),
    f1c: line('rhea', "…Fine. We'll find him. Together.", '…בסדר. נמצא אותו. ביחד.', 'g', { face: 'smile', do: (g) => g.affinity(3) }),
    f2: line('rhea', 'Thank you, Arin. Really.', 'תודה, ארין. באמת.', 'g', { face: 'smile', do: (g) => g.affinity(2) }),
    g: line('tam', "So, new plan. Arin needs to see the Sanctum. I know it's hard. But you should see it with your own eyes.", 'אז, תוכנית חדשה. ארין צריך לראות את המקדש. אני יודע שזה קשה. אבל אתה צריך לראות את זה במו עיניך.', 'h'),
    h: line('hero', 'Kelo can fly us there.', 'קלו יכול להטיס אותנו לשם.', 'i'),
    i: line('tam', "We're going to FLY? On the BISON? …I'm going to need a minute.", 'אנחנו הולכים לעוף?! על הביזון?! …אני אצטרך רגע.', 'end', { face: 'surprised' }),
  } },
  c1_resolve: { start: 'a', focus: 'rhea', nodes: {
    a: line('rhea', 'So. What now, Fourfold?', 'אז. מה עכשיו, ארבע־פעמי?', 'b', { face: 'smile' }),
    b: line('hero', 'The Elder said the Fourfold must learn all four. Air, water, earth, fire. I only know air.', 'הזקנה אמרה שהארבע־פעמי חייב ללמוד את כל הארבעה. אוויר, מים, אדמה, אש. אני יודע רק אוויר.', 'c'),
    c: line('tam', "Water's the easiest to find. North, with the Tide-Clans. My maps say three weeks on foot—", 'הכי קל למצוא מים. בצפון, אצל שבטי הגאות. לפי המפות שלי זה שלושה שבועות ברגל—', 'd'),
    d: line('rhea', '—or two days on a bison.', '—או יומיים על ביזון.', 'e', { face: 'smile' }),
    e: line('tam', '…I really need to get used to this.', '…אני באמת צריך להתרגל לזה.', 'f'),
    f: line('hero', "Then we go north. Elder Sefa… I won't let you down.", 'אז נוסעים צפונה. הזקנה ספה… אני לא אאכזב אותך.', 'end'),
  } },
  tam_chat: { start: 'a', focus: 'tam', nodes: {
    a: line('tam', "What's up, Arin? Need directions? I have seven maps of this valley. Three of them are even correct.", 'מה קורה, ארין? צריך הכוונה? יש לי שבע מפות של העמק הזה. שלוש מהן אפילו נכונות.', 'b', { face: 'smile' }),
    b: { choices: [
      { en: 'Where are you from, Tam?', he: 'מאיפה אתה, טאם?', next: 'c' },
      { en: 'Why do you draw maps?', he: 'למה אתה מצייר מפות?', next: 'd' },
      { en: 'Wait for me here.', he: 'חכה לי כאן.', next: 'w', if: (g) => g.companion2?.inParty },
      { en: 'Come with me.', he: 'בוא איתי.', next: 'j', if: (g) => !g.companion2?.inParty },
      { en: 'Nothing. Let us go.', he: 'כלום. בוא נלך.', next: 'end' },
    ] },
    c: line('tam', "Reedwick, a river town. My mum's a ferry captain, my dad builds water wheels. I got the brains of both and the patience of neither.", 'רידוויק, עיירת נהר. אמא שלי קברניטית מעבורת, אבא שלי בונה גלגלי מים. קיבלתי את השכל של שניהם ואת הסבלנות של אף אחד מהם.', 'end', { face: 'smile' }),
    d: line('tam', "Every map in the Host's libraries has holes. Places they burned and never drew again. Someone should remember them.", 'לכל מפה בספריות של הצבא יש חורים. מקומות שהם שרפו ולא ציירו שוב אף פעם. מישהו צריך לזכור אותם.', 'end', { face: 'concern' }),
    w: line('tam', "Sure. I'll guard this very important patch of grass.", 'בטח. אשמור על חלקת הדשא החשובה מאוד הזאת.', 'end', { do: (g) => g.companion2.leave() }),
    j: line('tam', 'Adventure! Lead the way.', 'הרפתקה! תוביל.', 'end', { face: 'smile', do: (g) => g.companion2.join() }),
  } },
  tam_maps_offer: { start: 'a', focus: 'tam', nodes: {
    a: line('tam', 'Arin, small problem. When your bison landed, the wind blew three of my map pages across the valley.', 'ארין, בעיה קטנה. כשהביזון שלך נחת, הרוח העיפה שלושה דפים מהמפות שלי לכל העמק.', 'b', { face: 'concern' }),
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

// ---------------- quests ----------------
const sp = (g, k) => g.sanctum?.spots[k];
const npcAt = (id) => (g) => g.npcById[id]?.pos;
export const SAGA_QUESTS = {
  // ===== Prologue =====
  p_morning: { main: true, chapter: 0, title: 'בוקר במקדש', titleEn: 'Morning at the Sanctum', reward: { xp: 20 }, stages: [
    { type: 'talk', npc: 'oren', dlg: 'oren_morning', text: 'אכול/י ארוחת בוקר אצל האח אורן במטבח', marker: npcAt('oren'), journal: 'בוקר רגיל במקדש וינדמיר. האח אורן מחכה במטבח.' },
    { type: 'talk', npc: 'lio', dlg: 'lio_drills', text: 'מצא/י את האחות ליאו במרפסת האמצעית', marker: npcAt('lio') },
  ], onComplete: (g) => g.quests.start('p_chimes') },
  p_chimes: { main: true, chapter: 0, title: 'שירת הפעמונים', titleEn: 'Song of the Chimes', reward: { xp: 40 }, stages: [
    { type: 'interact', id: 'chime', count: 8, text: 'הַשְׁמַע/י את שמונת פעמוני הרוח בכוח האוויר', marker: (g) => g.sanctum.chimes.find((c) => !c.lit)?.tgt.center, onStart: (g) => g.sanctum.resetChimes(), onLoad: (g) => g.sanctum.resetChimes(),
      journal: 'אימון הבוקר של האחות ליאו: לגרום לכל פעמוני הרוח לשיר.' },
    { type: 'talk', npc: 'lio', dlg: 'lio_done', text: 'חזור/י אל האחות ליאו', marker: npcAt('lio') },
  ], onComplete: (g) => g.quests.start('p_flight') },
  p_flight: { main: true, chapter: 0, title: 'מעוף עם קלו', titleEn: 'Flight with Kelo', reward: { xp: 40 }, stages: [
    { type: 'custom', check: (g) => !!g.player.mount, text: 'קרא/י לקלו (B) ועלה/י עליו', marker: (g) => (g.bison.present ? g.bison.pos : null), onStart: (g) => g.saga.bisonHome(), onLoad: (g) => g.saga.bisonHome() },
    { type: 'interact', id: 'ring', count: 5, text: 'עוף/עופי עם קלו דרך חמש טבעות הרוח', marker: (g) => g.sanctum.rings.find((r) => !r.done)?.pos, onStart: (g) => g.sanctum.showRings(true), onLoad: (g) => g.sanctum.showRings(true), onDone: (g) => g.sanctum.showRings(false),
      journal: 'האחות ליאו נתנה לי לטוס עם קלו דרך טבעות הרוח.' },
  ], onComplete: (g) => g.saga.toDusk() },
  p_seal: { main: true, chapter: 0, title: 'הסוד של הזקנה', titleEn: "The Elder's Secret", reward: { xp: 30 }, stages: [
    { type: 'talk', npc: 'sefa', dlg: 'sefa_seal', text: 'נחת/י וחזור/י אל הזקנה ספה, ליד דלת המגדל', marker: npcAt('sefa'), journal: 'השמש שוקעת. הזקנה ספה רוצה לדבר איתי.' },
  ], onComplete: (g) => g.saga.scene('attack') },
  p_attack: { main: true, chapter: 0, title: 'הלילה שבו נפל המקדש', titleEn: 'The Night the Sanctum Fell', reward: { xp: 80 }, stages: [
    { type: 'kill', tag: 'ash', count: 5, text: 'הגן/י על הטירונים — הבס/י את חיילי האפר', marker: (g) => g.saga.nearestFoe('ash'), onLoad: (g) => g.saga.attackSetup(true), journal: 'צבא האפר תוקף את המקדש. הזקנה ספה אמרה לי לברוח עם קלו.' },
    { type: 'reach', r: 7, text: 'רוץ/רוצי אל קלו באורווה המערבית', marker: (g) => sp(g, 'stable'), onStart: (g) => g.saga.bisonHome(), onLoad: (g) => { g.saga.attackSetup(false); g.saga.bisonHome(); } },
    { type: 'custom', check: (g) => !!g.player.mount, text: 'עלה/י על קלו (E)', marker: (g) => g.bison.pos, onLoad: (g) => { g.saga.attackSetup(false); g.saga.bisonHome(); } },
    { type: 'custom', check: (g) => g.saga.inStorm(), text: 'ברח/י אל ענני הסערה מעל האגם!', marker: (g) => g.saga.stormPoint(), onStart: (g) => g.saga.storm(), onLoad: (g) => { g.saga.attackSetup(false); g.saga.storm(); } },
  ], onComplete: (g) => g.saga.scene('stillwind') },
  p_melons: { chapter: 0, title: 'פאי המלונים של אורן', titleEn: "Oren's Sky-Melon Pie", reward: { xp: 25, items: { draught: 2 } }, stages: [
    { type: 'interact', id: 'melon', count: 4, text: 'קטוף/קטפי ארבעה מלוני־שמיים בגינה המזרחית', marker: (g) => g.sanctum.melons.find((m) => !m.taken)?.pos },
    { type: 'talk', npc: 'oren', dlg: 'oren_pie', text: 'הבא/י את המלונים לאח אורן', marker: npcAt('oren') },
  ] },
  // ===== Chapter One =====
  c1_shore: { main: true, chapter: 1, title: 'זרים על החוף', titleEn: 'Strangers on the Shore', reward: { xp: 20 }, stages: [
    { type: 'talk', npc: 'rhea', dlg: 'c1_meet', text: 'דבר/י עם הזרים שמצאו אותך', marker: npcAt('rhea'), journal: 'התעוררתי על חוף אגם מירומיר. שני זרים מצאו אותי ואת קלו.' },
  ], onComplete: (g) => { g.saga.joinParty(); g.quests.start('c1_world'); } },
  c1_world: { main: true, chapter: 1, title: 'עולם שהשתנה', titleEn: 'A World Changed', reward: { xp: 40 }, stages: [
    { type: 'reach', r: 26, text: 'לך/י עם ריאה וטאם לכפר לומנריץ׳ (מערבה)', marker: () => V(P.village.x, P.village.h, P.village.z), journal: 'מאה שנה עברו. ריאה וטאם לוקחים אותי לשומר של לומנריץ׳.' },
    { type: 'talk', npc: 'ivo', dlg: 'c1_ivo', text: 'דבר/י עם השומר איבו', marker: npcAt('ivo') },
  ], onComplete: (g) => g.saga.scene('patrol') },
  c1_patrol: { main: true, chapter: 1, title: 'סיור האפר', titleEn: 'The Ash Patrol', reward: { xp: 70, items: { draught: 1 } }, stages: [
    { type: 'kill', tag: 'patrol', count: 5, text: 'הגן/י על לומנריץ׳ — הבס/י את סיור האפר', marker: (g) => g.saga.nearestFoe('patrol'), onLoad: (g) => g.saga.patrolSetup(), journal: 'סיור של צבא האפר הגיע לכפר. הפעם אני לא בורח.' },
    { type: 'talk', npc: 'tam', dlg: 'c1_after', text: 'דבר/י עם טאם וריאה אחרי הקרב', marker: npcAt('tam') },
  ], onComplete: (g) => g.quests.start('c1_ruins') },
  c1_ruins: { main: true, chapter: 1, title: 'הריסות המקדש', titleEn: 'The Sanctum Ruins', reward: { xp: 90 }, stages: [
    { type: 'reach', r: 24, text: 'עוף/עופי עם קלו (B) למקדש וינדמיר — מזרחה, על רמת הרוחות', marker: () => V(S0.x, P.highland.h + 2, S0.z), journal: 'אני חוזר למקדש. לראות במו עיניי.' },
    { type: 'interact', id: 'memorial', text: 'מצא/י מה נשאר מהזקנה ספה, למרגלות המגדל השבור', marker: (g) => g.sanctum.memorialPos, onDone: (g) => g.saga.scene('memory') },
    { type: 'talk', npc: 'rhea', dlg: 'c1_resolve', text: 'דבר/י עם ריאה', marker: npcAt('rhea') },
  ], onComplete: (g) => g.saga.scene('ch1End') },
  c1_maps: { chapter: 1, title: 'המפות האבודות של טאם', titleEn: "Tam's Lost Maps", reward: { xp: 35, items: { draught: 2 } }, stages: [
    { type: 'interact', id: 'mappage', count: 3, text: 'מצא/י את שלושת דפי המפה של טאם (הם זוהרים)', marker: (g) => g.saga.nextPage(), onStart: (g) => g.saga.pages(true), onLoad: (g) => g.saga.pages(true) },
    { type: 'talk', npc: 'tam', dlg: 'tam_maps_done', text: 'החזר/י לטאם את המפות', marker: npcAt('tam'), onStart: (g) => g.saga.pages(false), onLoad: (g) => g.saga.pages(false) },
  ] },
};

// ---------------- the director ----------------
export class Saga {
  constructor(game) { this.game = game; this.soldiers = []; this.past = []; }
  get on() { return this.game.chapters.on; }
  get ch() { return this.game.chapters.index; }
  // ---- people ----
  async spawn() {
    const g = this.game, ch = this.ch;
    // soldier bodies are loaded now (loading during play stalls the game)
    await Promise.all(['Military_Male_01', 'Police_Male_01', 'Police_Male_02', 'Police_Male_03', 'Security_Male_01'].map((b) => g.humans.load(b).catch(() => {})));
    for (const o of SAGA_CAST) {
      if (o.era === 'past' && ch > 0) continue;
      try {
        const c = await g.humans.make(o.head, o.body, { cape: o.cape, capeLen: o.capeLen, height: o.height });
        if (o.outfit) c.recolorOutfit(o.outfit); if (o.bald) c.makeBald(); if (o.young) c.youthful(o.young); if (o.broaden) c.broaden(o.broaden);
        c.addTo(g.scene);
        const oo = { ...o, x: S0.x, z: S0.z + 8, stay: true, calm: 'story' };
        const npc = o.companion ? new Companion(g, c, oo) : new NPC(g, c, oo);
        g.npcs.push(npc); g.npcById[o.id] = npc; if (o.companion) g.companion2 = npc;
        if (o.era === 'past') this.past.push(npc);
      } catch (e) { console.warn('saga cast', o.id, e); }
    }
  }
  // the present-day people are off stage during the prologue (and the past ones after it)
  _era(past) {
    const g = this.game;
    for (const n of g.npcs) { const isPast = this.past.includes(n); n.setOffstage?.(past ? !isPast : isPast); }
    if (past) { for (const n of this.past) if (n.o.offstart) n.setOffstage(true); }
    if (!past) { g.companion2?.setOffstage(true); }
  }
  _dropPast() { const g = this.game; for (const n of this.past) { n.char.removeFrom(g.scene); const i = g.npcs.indexOf(n); if (i >= 0) g.npcs.splice(i, 1); delete g.npcById[n.id]; } this.past = []; }
  // ---- the world for each chapter ----
  setupPast() {
    const g = this.game, s = g.sanctum.spots; g.sanctum.setState('intact'); g.sanctum.burn(0);
    this._era(true);
    const put = (id, p, yaw, clip) => { const n = g.npcById[id]; if (!n) return; n.placeAt(p, yaw); n.home = n.pos.clone(); n.o.x = p.x; n.o.z = p.z; n.o.yaw = yaw; if (clip) n.o.idleClip = clip; };
    const at = (x, z) => V(S0.x + x, 0, S0.z + z);
    put('sefa', s.door, 0); put('oren', s.kitchen, Math.atan2(-(s.kitchen.x - S0.x), -(s.kitchen.z - S0.z)));
    put('lio', s.ring, Math.PI); put('pim', at(3, 19), 2.6); put('monk1', s.library, Math.atan2(-(s.library.x - S0.x), -(s.library.z - S0.z)), 'look'); put('monk2', at(-6, 11), 0.8);
    g.sky.weatherTimer = 99999;
  }
  // a new game: the opening, then the first quest
  async startPrologue() {
    const g = this.game, s = g.sanctum.spots;
    this.setupPast();
    g.player.place(S0.x + 0.6, S0.z + 11, Math.PI); g.cam.yaw = 0; g.cam.pitch = 0.12;
    g.sky.time = 6.6; g.sky.setWeather('clear'); g.sky.cur = { ...g.sky.cur, cover: 0.25, rain: 0, fog: 0.0005 };
    await this.scene('opening');
  }
  // loading a save made with chapters
  onLoad(S) {
    const g = this.game;
    if (this.ch === 0) { this.setupPast(); if (S.time != null) g.sky.time = S.time; }
    else this.setupPresent(false);
    g.audio.setMood(this.ch === 0 && !g.quests.started('p_attack') ? 'sanctum' : null);
    setTimeout(() => this._resume(), 600);
  }
  // a save can land between the end of one quest and the scene that starts the next: pick the story up again
  _resume() {
    const g = this.game, Q = g.quests;
    if (this.ch === 0) {
      if (!Q.started('p_morning')) Q.start('p_morning');
      else if (Q.done('p_flight') && !Q.started('p_seal')) this.toDusk();
      else if (Q.done('p_seal') && !Q.started('p_attack')) { Q.start('p_attack'); this.attackSetup(true); }
      else if (Q.done('p_attack')) this.toChapter1();
    } else if (this.ch === 1) {
      if (!Q.started('c1_shore')) Q.start('c1_shore');
      else if (Q.done('c1_world') && !Q.started('c1_patrol')) this.scene('patrol');
      else if (Q.done('c1_ruins') && !g.chapters.isDone(1)) g.chapters.complete(1);
    }
  }
  setupPresent(fresh) {
    const g = this.game; this._dropPast(); for (const s of this.soldiers) s.remove(); this.soldiers = [];
    g.enemies = g.enemies.filter((e) => !(e instanceof Soldier));
    g.sanctum.setState('ruined'); g.sanctum.burn(0); g.sanctum.showRings(false);
    for (const n of g.npcs) n.setOffstage?.(false);
    const R = g.companion, T = g.companion2;
    if (fresh) { R?.leave(); T?.leave(); }
    else {
      const met = g.quests.done('c1_shore');
      if (met && T) T.placeAt(V(P.village.x + 3, 0, P.village.z - 16), 0);   // waits in Lumenreach unless he was with you
      if (g.quests.started('c1_maps') && !g.quests.done('c1_maps')) this.pages(g.quests.is('c1_maps', 0));
    }
    g.sky.weatherTimer = rand(200, 400);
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
  }
  toDusk() {
    const g = this.game, c = g.cinema;
    g.quests.start('p_seal');
    c.play(async (c) => {
      await c.fade(1, 0.8); g.sky.time = 18.1; g.sky.envTimer = 0;
      const sefa = g.npcById.sefa; sefa.placeAt(g.sanctum.spots.door, 0);
      if (g.player.mount) g.bison.dismount();
      g.player.place(S0.x + 0.4, S0.z + 9.6, Math.PI); this.placeBison(g.sanctum.stableSpot.clone().setX(g.sanctum.stableSpot.x + 1), Math.PI / 2);
      c.shot(V(S0.x + 30, g.sanctum.base + 14, S0.z + 40), V(S0.x, g.sanctum.base + 8, S0.z), { to: V(S0.x + 18, g.sanctum.base + 9, S0.z + 30), dur: 6 });
      c.mood('hope'); await c.fade(0, 1.4);
      await c.card('', 'השמש שוקעת על רמת הרוחות', 'Sunset over Windmere Heights', 2.6);
      await c.wait(1.5);
    });
  }
  nearestFoe(tag) { const p = this.game.player.pos; let best = null, bd = 1e9; for (const e of this.game.enemies) if (e.alive && e.tag === tag) { const d = e.pos.distanceTo(p); if (d < bd) { bd = d; best = e; } } return best ? best.center : null; }
  async _soldiers(n, tag, at, o = {}) {
    const g = this.game, out = [];
    for (let i = 0; i < n; i++) {
      const a = (i / n) * Math.PI * 2 + rand(-0.3, 0.3), r = o.spread ?? 4, p = V(at.x + Math.cos(a) * r, 0, at.z + Math.sin(a) * r);
      const s = await Soldier.create(g, p, { tag, passive: o.passive, yaw: o.yaw, hp: i === 0 && o.officer ? 140 : 70, dmg: o.dmg, cape: i === 0 && o.officer ? 0x1a0c0a : undefined, capeLen: 1.1 });
      g.enemies.push(s); this.soldiers.push(s); out.push(s);
    }
    return out;
  }
  // the attack: night, fire on the roofs, soldiers in the courtyard (also rebuilt when a save is loaded mid-fight)
  async attackSetup(withFoes) {
    const g = this.game; g.sky.time = Math.max(g.sky.time, 21) % 24 < 5 ? g.sky.time : 21.6; g.sanctum.burn(1); g.audio.setMood('battle');
    for (const id of ['oren', 'lio', 'pim', 'monk1', 'monk2']) g.npcById[id]?.setOffstage(true);
    const sefa = g.npcById.sefa; if (sefa) { sefa.placeAt(g.sanctum.spots.door, 0); sefa.char.play('nervous'); }
    const varn = g.npcById.varn; if (varn) { varn.setOffstage(false); varn.placeAt(g.sanctum.spots.gate, Math.PI); }
    if (withFoes) { const left = 5 - (g.quests.state.p_attack?.n || 0); if (left > 0 && !g.enemies.some((e) => e.alive && e.tag === 'ash')) await this._soldiers(left, 'ash', g.sanctum.spots.ring, { spread: 6 }); }
  }
  storm() { const g = this.game; g.sky.setWeather('storm'); g.sky.weatherTimer = 99999; this.stormT = 0; }
  stormPoint() { return V(P.lake.x + 30, 70, P.lake.z - 40); }
  inStorm() { const p = this.game.player.pos, s = this.stormPoint(); return Math.hypot(p.x - s.x, p.z - s.z) < 45 && p.y > 35; }
  joinParty() { const g = this.game; g.flag('rheaMet', 1); g.companion?.join(); g.companion2?.join(); g.state.flags.tamParty = 1; }
  patrolSetup() { const g = this.game; const left = 5 - (g.quests.state.c1_patrol?.n || 0); if (left > 0 && !g.enemies.some((e) => e.alive && e.tag === 'patrol')) return this._soldiers(left, 'patrol', V(P.village.x + 38, 0, P.village.z - 8), { spread: 5, officer: true, dmg: 9 }); }
  // Tam's map pages (glowing, on the ground)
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
    if (Q.is('p_melons', 0)) for (const m of g.sanctum.melons) if (!m.taken && m.pos.distanceTo(p) < 2.3) return { label: 'קטוף/קטפי מלון־שמיים', act: () => { m.taken = true; m.m.visible = false; g.audio.play('pickup'); Q.event('interact', { id: 'melon' }); } };
    if (Q.is('c1_ruins', 1) && g.sanctum.memorialPos.distanceTo(p) < 3.4) return { label: 'גע/י בפעמון הרוח', act: () => Q.event('interact', { id: 'memorial' }) };
    if (Q.is('c1_maps', 0)) for (const q of this._pages || []) if (q.m.visible && q.pos.distanceTo(p) < 2.4) return { label: 'אסוף/אספי דף מפה', act: () => { g.flag('map' + q.i, 1); q.m.visible = false; g.audio.play('pickup'); Q.event('interact', { id: 'mappage' }); } };
    return null;
  }
  // who says what when you talk to them outside a quest
  talk(npc) {
    const g = this.game, Q = g.quests, id = npc.id;
    const say = (en, he) => g.dialogue.run({ start: 'a', focus: id, nodes: { a: { who: id, en, he, next: 'end' } } }, { [id]: npc });
    if (id === 'oren') { if (Q.done('p_morning') && !Q.started('p_melons') && !Q.started('p_attack')) { g.talkTo('oren', 'oren_melons'); return true; } say(...pick([['Taste everything. Regret nothing. That is my whole philosophy.', 'לטעום הכול. לא להתחרט על כלום. זו כל הפילוסופיה שלי.'], ['If you see Kelo near my melons, shout!', 'אם תראה את קלו ליד המלונים שלי, תצעק!']])); return true; }
    if (id === 'pim') { g.talkTo('pim', 'pim_chat'); return true; }
    if (id === 'sefa') { say(...pick([['Listen to the wind, Arin. It always knows the way home.', 'תקשיב לרוח, ארין. היא תמיד יודעת את הדרך הביתה.'], ['Breathe first. Then move. Then fly.', 'קודם לנשום. אחר כך לזוז. אחר כך לעוף.']])); return true; }
    if (id === 'lio') { say(...pick([['Feet light, shoulders soft. The wind does the rest.', 'רגליים קלות, כתפיים רכות. הרוח עושה את השאר.'], ['Kelo flew straight through the laundry again this morning.', 'קלו עף שוב ישר דרך הכביסה הבוקר.']])); return true; }
    if (id === 'monk1') { say('The library has eleven thousand scrolls. Nine thousand of them are about wind. The rest are about soup.', 'בספרייה יש אחד־עשר אלף מגילות. תשעת אלפים מהן על רוח. השאר על מרק.'); return true; }
    if (id === 'monk2') { say('Good morning, little brother. The air is clear today. A good day to fly.', 'בוקר טוב, אח קטן. האוויר צלול היום. יום טוב לעוף.'); return true; }
    if (id === 'varn') { say('Run while you can, child. The Throne is patient.', 'רוץ כל עוד אתה יכול, ילד. הכס סבלני.'); return true; }
    if (id === 'tam') { if (Q.done('c1_shore') && !Q.started('c1_maps')) g.talkTo('tam', 'tam_maps_offer'); else g.talkTo('tam', 'tam_chat'); return true; }
    if (id === 'rhea' && this.ch >= 1 && !Q.done('c1_shore')) { say("Easy. Talk to me when you're ready.", 'לאט. תדבר איתי כשתהיה מוכן.'); return true; }
    if (id === 'ivo' && this.ch >= 1) { say(...pick([['The old books speak of you, Arin. I never thought I would read them aloud again.', 'הספרים העתיקים מדברים עלייך, ארין. לא חשבתי שאקרא אותם שוב בקול.'], ['The Quieting grows. Be careful out there.', 'ההשתקה מתפשטת. תיזהר שם בחוץ.']])); return true; }
    return false;
  }
  respawnPoint() { return this.ch === 0 ? this.game.sanctum.spots.court : null; }
  // ---- every frame ----
  update(dt) {
    const g = this.game, Q = g.quests, pl = g.player; if (!this.on || !pl) return;
    const b = g.bison;
    if (b.mode === 'script' && !b.script?.goal && !b.air && !g.cinema.active) b.mode = 'wait';
    // the flight rings
    if (Q.is('p_flight', 1)) for (const r of g.sanctum.rings) if (r.m.visible && !r.done && pl.pos.distanceTo(r.pos) < 6.5) {
      r.done = true; r.m.visible = false; g.audio.play('level', r.pos); g.audio._tone?.({ type: 'sine', f: 660 + r.i * 110, dur: 1.2, vol: 0.12 });
      g.particles.emit({ pos: r.pos, count: 50, radius: 4.5, spread: 0.2, radial: 3, life: [0.6, 1.2], size: [0.4, 0.05], color: 0xcfeaff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, drag: 2 });
      Q.event('interact', { id: 'ring' });
    }
    // the escape: fire from the ground follows the bison into the storm
    if (Q.is('p_attack', 3) && pl.mount) {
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
    // the prologue happens at the Sanctum: a gentle word if you wander far
    if (this.ch === 0 && !Q.is('p_attack', 3) && !g.cinema.active) {
      const d = Math.hypot(pl.pos.x - S0.x, pl.pos.z - S0.z); this.farT = (this.farT || 0) - dt;
      if (d > 170 && this.farT < 0) { this.farT = 10; g.hud.toast('🌬️ הרוח קוראת לך לחזור למקדש וינדמיר'); }
    }
    if (this._pages) for (const q of this._pages) if (q.m.visible) q.m.position.y = g.terrain.heightAt(q.pos.x, q.pos.z) + 0.06 + Math.sin(performance.now() * 0.003 + q.i) * 0.03;
  }
  // ---- scenes ----
  scene(name) { const f = SCENES[name]; if (!f) return Promise.resolve(); return this.game.cinema.play((c) => f(c, this.game, this)); }
}

// ---------------- the cinematic scenes ----------------
const SCENES = {
  // the world before: the valley, the Sky Orders, the boy and his bison
  async opening(c, g, saga) {
    const L = P.lake, F = P.falls, B = g.sanctum.base, T3 = g.sanctum.top[2], b = g.bison, hero = g.player;
    c.black(); c.mood('mystery');
    saga.placeBison(V(S0.x + 40, 0, S0.z), 0, 'script'); b.takeOff(9); b.pos.y = B + 28;
    let ang = 0; c.onUpdate = (dt) => { ang += dt * 0.28; b.script = { goal: V(S0.x + Math.sin(ang) * 34, B + 24, S0.z + Math.cos(ang) * 34), speed: 12 }; };
    await c.wait(0.8);
    await c.card('ELYNDRA', 'לפני מאה שנה', 'A hundred years ago', 3.6);
    c.shot(V(L.x - 110, 34, L.z + 70), V(L.x, 2, L.z), { to: V(L.x - 30, 24, L.z + 10), lookTo: V(L.x + 40, 6, L.z - 30), dur: 13 });
    await c.fade(0, 2.2);
    await c.narrate('Long ago, the four peoples of Elyndra lived in balance.', 'לפני זמן רב, ארבעת העמים של אלינדרה חיו באיזון.');
    await c.narrate('The Tide-Clans of the frozen north. The Stonehold kingdoms of the mountains. The proud people of the Ember Coast.', 'שבטי הגאות של הצפון הקפוא. ממלכות האבן שבהרים. בני חוף הגחלים הגאים.');
    c.shot(V(F.x - 60, 20, F.z + 60), V(F.x, 12, F.z), { to: V(F.x - 25, 40, F.z + 25), lookTo: V(S0.x, B + 8, S0.z), dur: 11 });
    await c.narrate('And high above the clouds, on the Windmere Heights, the Sky Orders kept the winds.', 'ובגובה, מעל העננים, על רמת הרוחות, מסדרי השמיים שמרו על הרוחות.');
    c.mood('sanctum');
    c.orbit(V(S0.x, T3 + 7, S0.z), 58, 16, 2.4, 0.9, { dur: 14, fov: 46 });
    await c.wait(1.2);
    await c.narrate('Once in every generation, a child is born who can hear all four elements. The Sanctums called that child the Fourfold.', 'פעם בכל דור נולד ילד שיכול לשמוע את כל ארבעת היסודות. המקדשים קראו לו "הארבע־פעמי".');
    // down into the courtyard: the monks' morning, the boy
    const lio = g.npcById.lio, pim = g.npcById.pim;
    c.shot(V(S0.x - 14, T3 + 5, S0.z + 26), V(S0.x, T3 + 1.5, S0.z + 11), { to: V(S0.x - 5, T3 + 2.2, S0.z + 17), dur: 9 });
    await c.wait(1.5);
    await c.narrate('This is the story of the last one.', 'זה הסיפור של האחרון שבהם.');
    c.shot(c.rel(hero, 0.5, 1.45, 1.5), c.head(hero, -0.05), { to: c.rel(hero, 0.3, 1.4, 1.1), dur: 5, fov: 38 });
    await c.wait(1.6);
    if (pim) { c.closeUp(pim); await c.say(pim, 'Arin! Arin! Kelo is doing loops over the tower again!', 'ארין! ארין! קלו שוב עושה סלטות מעל המגדל!', { face: 'smile' }); }
    // Kelo comes in to land by the stable
    c.onUpdate = null; b.script = { goal: g.sanctum.stableSpot.clone().setX(g.sanctum.stableSpot.x + 1), fly: true, land: true, speed: 14 };
    c.shot(V(S0.x - 4, T3 + 2, S0.z + 14), b.pos.clone(), { follow: b, dur: 6 });
    c.shotK.look = V(0, 1, 0);
    g.audio.play('bisonCall', b.pos);
    await c.wait(3.2);
    await c.fade(1, 0.8);
    await saga.game.chapters.titleCard(c, 0);
    // after the scene: place Kelo, start the day
    saga.placeBison(g.sanctum.stableSpot.clone().setX(g.sanctum.stableSpot.x + 1), Math.PI / 2);
    c.after(() => {
      g.talkTo('sefa', 'p_wake', () => { g.quests.start('p_morning'); g.save.auto(); });
      if (!g.input.isTouch) setTimeout(() => g.hud.toast('WASD תנועה · לחיצה = כוח · רווח קפיצה · Shift ריצה · E דיבור', 7), 6000);
    });
  },
  // the Ashen Host comes for the Sanctum
  async attack(c, g, saga) {
    const B = g.sanctum.base, T1 = g.sanctum.top[0], s = g.sanctum.spots, hero = g.player, sefa = g.npcById.sefa, varn = g.npcById.varn, oren = g.npcById.oren, pim = g.npcById.pim;
    await c.fade(1, 1); c.mood('tension');
    g.sky.time = 21.6; g.sky.setWeather('cloudy'); g.sky.weatherTimer = 99999;
    if (hero.mount) g.bison.dismount();
    hero.place(S0.x + 0.5, S0.z + 9, Math.PI);
    sefa.placeAt(s.door, 0); pim.placeAt(s.gate.clone().setZ(s.gate.z - 2), 0); oren?.placeAt(s.court.clone().setX(s.court.x - 4), 0.4);
    for (const id of ['lio', 'monk1', 'monk2']) g.npcById[id]?.placeAt(s.court.clone().setX(s.court.x + (id === 'lio' ? 4 : id === 'monk1' ? 6 : -6)).setZ(s.court.z + 2), 0);
    // the Host on the mountain path
    const foes = await saga._soldiers(5, 'ash', s.slope.clone().setZ(s.slope.z + 6), { passive: true, spread: 4, yaw: Math.PI });
    varn.setOffstage(false); varn.placeAt(s.slope, Math.PI);
    c.shot(V(S0.x + 34, B + 12, S0.z - 18), V(S0.x, B + 6, S0.z + 4), { to: V(S0.x + 26, B + 9, S0.z - 6), dur: 8 });
    await c.fade(0, 1.6);
    await c.wait(1);
    c.shot(c.rel(pim, 0.4, 1.3, 1.3), c.head(pim), { fov: 40 });
    pim.faceYaw = pim.yaw = 0; await c.say(pim, 'Elder! Elder Sefa! Lights on the mountain path! Hundreds of them!', 'זקנה! הזקנה ספה! אורות בשביל ההר! מאות!', { face: 'surprised', anim: 'nervous' });
    // they march up to the gate
    varn.goTo(s.gate.clone().setZ(s.gate.z + 3)); foes.forEach((f, i) => { f.goTo(V(s.gate.x - 6 + i * 3, 0, s.gate.z + 6 + (i % 2) * 2)); f.goalYaw = Math.PI; });
    c.shot(V(S0.x - 10, B + 3, S0.z + 44), varn.pos.clone(), { follow: varn, dur: 7 }); c.shotK.look = V(0, 0.2, 0);
    await c.wait(2.5);
    await c.say(varn, 'Monks of Windmere! By decree of Sovereign Azkar Vorrath, the Sky Orders are dissolved.', 'נזירי וינדמיר! בצו הריבון אזקר וורת׳, מסדרי השמיים מפורקים.', { anim: null });
    c.closeUp(varn);
    await c.say(varn, 'Hand over the child the winds whisper about, and your Sanctum may yet stand.', 'מסרו לי את הילד שהרוחות לוחשות עליו, ואולי המקדש שלכם עוד יעמוד.', { anim: null });
    sefa.goTo(s.court.clone().setZ(s.court.z + 3)); await c.wait(0.4);
    c.closeUp(sefa, null, -1);
    await c.say(sefa, 'The winds whisper about many things, Marshal. They never whisper to tyrants.', 'הרוחות לוחשות על הרבה דברים, מרשלית. הן אף פעם לא לוחשות לעריצים.');
    c.closeUp(varn, null, 1);
    await c.say(varn, 'Then burn it.', 'אז תשרפו אותו.', { anim: null });
    // fire on the roofs
    c.mood('battle');
    c.shot(V(S0.x + 22, B + 7, S0.z + 30), V(S0.x, B + 9, S0.z), { to: V(S0.x + 16, B + 10, S0.z + 22), dur: 6, fov: 50 });
    for (let k = 0; k < 6; k++) {
      const f = foes[k % foes.length], tgt = g.sanctum.fires[k % g.sanctum.fires.length];
      const from = f.pos.clone().setY(f.pos.y + 1.5); fireBolt(g, from, tgt.clone().sub(from).normalize(), 0, null, 30, { big: true, scene: true, target: tgt });
      await c.wait(0.45);
      if (k === 2) { g.sanctum.burn(0.6); c.shake(0.4); }
    }
    g.sanctum.burn(1); c.flash(0.4); c.shake(0.6);
    await c.wait(1.4);
    oren && (await c.say(oren, 'Pim! Novices! To the caves, now! Go, go, go!', 'פים! טירונים! למערות, עכשיו! קדימה, קדימה!', { anim: 'nervous' }));
    for (const id of ['oren', 'pim', 'lio', 'monk1', 'monk2']) g.npcById[id]?.goTo(s.stable.clone().setZ(s.stable.z - 20), true);
    // the Elder and the boy
    sefa.placeAt(sefa.pos, Math.atan2(hero.pos.x - sefa.pos.x, hero.pos.z - sefa.pos.z));
    c.closeUp(sefa, hero);
    await c.say(sefa, 'Arin! Take Kelo and fly. Whatever happens, do not look back.', 'ארין! קח את קלו ועוף. לא משנה מה יקרה, אל תסתכל אחורה.', { face: 'concern' });
    c.closeUp(hero, sefa, -1);
    await c.say(hero, "I won't leave you!", 'אני לא אעזוב אותך!');
    c.closeUp(sefa, hero);
    await c.say(sefa, 'The world will need you more than it needs me. Go!', 'העולם יצטרך אותך יותר משהוא צריך אותי. לך!', { face: 'concern' });
    // she turns to face the Host and throws them back with a great wind
    sefa.placeAt(sefa.pos, Math.PI * 0); c.shot(c.rel(sefa, -2.5, 1.6, -3.5), sefa.pos.clone().setZ(sefa.pos.z + 12).setY(sefa.pos.y + 1.4), { dur: 3, fov: 48 });
    sefa.char.pose = { kind: 'push', k: 0, dur: 0.8, aim: V(0, 0, 1) }; g.audio.play('airBlast', sefa.pos);
    g.particles.emit({ pos: sefa.pos.clone().setY(sefa.pos.y + 1.2), count: 120, radius: 1, spread: 0.5, vel: V(0, 0.5, 14), life: [0.5, 1.2], size: [0.1, 1.4], color: 0xf2f8ff, alpha: [0.6, 0], sprite: 'streak', drag: 1 });
    for (const f of foes) f.hit(0, 'air', V(0, 0, 1), 9, null, { quiet: true });
    c.shake(0.4); await c.wait(2);
    // after the scene: the fight begins
    for (const id of ['oren', 'pim', 'lio', 'monk1', 'monk2']) g.npcById[id]?.setOffstage(true);
    for (const f of foes) { f.passive = false; f.aggro = true; f.goal = null; }
    if (varn) { varn.placeAt(s.gate, Math.PI); }
    sefa.placeAt(s.door, 0);
    c.after(() => { g.quests.start('p_attack'); g.audio.setMood('battle'); });
  },
  // into the storm: the Seal awakens and folds them out of time
  async stillwind(c, g, saga) {
    const b = g.bison, hero = g.player;
    c.mood('epic');
    const dir = V(P.lake.x - b.pos.x, 0, P.lake.z - b.pos.z).normalize();
    b.autoCtl = { mag: 1, wish: dir, sprint: true, jumpHeld: false, down: false, camPitch: 0.22 };
    const off = dir.clone().multiplyScalar(-12).add(V(dir.z * 6, 3, -dir.x * 6));
    c.shot(b.pos.clone().add(off), b.pos.clone(), { follow: b, off, dur: 10 }); c.shotK.look = V(0, 1.5, 0);
    await c.wait(1.2);
    g.sky.flash = 1; g.audio.play('thunder');
    await c.say(hero, 'Hold on, Kelo! Higher! Get above the storm!', 'תחזיק מעמד, קלו! יותר גבוה! מעל הסערה!');
    g.sky.flash = 1.5; g.audio.play('lightning'); c.shake(0.8); c.flash(0.6);
    c.shotK.off = dir.clone().multiplyScalar(5).add(V(-dir.z * 3, 1.2, dir.x * 3)); c.shotK.look = V(0, 2.0, 0);
    await c.say(hero, 'Kelo!', 'קלו!');
    b.autoCtl.down = true;
    // the Seal: four colours wind around the boy, then white
    c.onUpdate = () => { for (const col of [0x4fc3ff, 0xff7a2a, 0x8bc34a, 0xe8f4ff]) g.particles.emit({ pos: hero.pos.clone().setY(hero.pos.y + 1.2), count: 3, radius: 1.6, spread: 0.2, life: [0.4, 0.9], size: [0.35, 0.05], color: col, intensity: 3.5, alpha: [1, 0], sprite: 'glow', add: true, swirl: 9, swirlC: hero.pos.clone().setY(hero.pos.y + 1.2) }); };
    g.audio.play('avatarOn'); g.audio.avatarDrone?.(1);
    await c.wait(1.2);
    await c.narrate('In the heart of the storm, the Fourfold Seal awoke, and folded the boy and his bison into the Still Between, where time does not pass.', 'בלב הסערה התעורר קמע החותם הרביעי, וקיפל את הילד ואת הביזון שלו אל "הדממה שבין" — מקום שבו הזמן לא עובר.');
    c.flash(2.5); g.audio.play('lightning'); await c.wait(0.5);
    await c.fade(1, 0.6);
    g.audio.avatarDrone?.(0); c.onUpdate = null; b.autoCtl = null;
    c.keepBlack = true;
    await c.wait(1.5);
    await c.card('', 'מאה שנים מאוחר יותר', 'A HUNDRED YEARS LATER', 4.5);
    c.after(() => saga.toChapter1());
  },
  // the present: two travellers find the boy on the shore
  async awaken(c, g, saga) {
    const hero = g.player, R = g.companion, T = g.companion2, b = g.bison;
    c.black(); c.mood('mystery');
    await saga.game.chapters.titleCard(c, 1);
    hero.char.play('crouch', 0.1);
    c.shot(c.rel(hero, -6, 1.2, 9), c.head(hero, -0.5), { to: c.rel(hero, -2, 0.8, 3.2), dur: 9, fov: 44 });
    await c.fade(0, 3);
    await c.say(T, "Rhea! Rhea, over here! There's a kid on the shore! And a… a giant fluffy cow?!", 'ריאה! ריאה, לכאן! יש ילד על החוף! ו… פרה ענקית ופרוותית?!', { anim: null });
    R.goTo(c.rel(hero, 1.6, 0, 1.8)); T.goTo(c.rel(hero, -1.6, 0, 2.2), true);
    c.shot(c.rel(b, 6, 2, 8), b.pos.clone().setY(b.pos.y + 2), { to: c.rel(b, 4, 1.6, 6), dur: 6, fov: 44 });
    await c.say(R, "That's not a cow, Tam. That's a sky bison. They've been gone for a hundred years…", 'זו לא פרה, טאם. זה ביזון שמיים. הם נעלמו לפני מאה שנה…', { anim: null, face: 'surprised' });
    await c.wait(1.5);
    c.closeUp(hero);
    await c.say(hero, 'Kelo…? Elder Sefa…?', 'קלו…? הזקנה ספה…?');
    hero.char.play(null, 0.6);
    c.shot(c.rel(hero, 2.2, 1.5, 2.6), c.head(T), { fov: 42 });
    await c.say(T, "He's awake! Hi! You're alive! That's great. We were really hoping for alive.", 'הוא ער! היי! אתה חי! זה מעולה. ממש קיווינו ל"חי".', { face: 'smile' });
    c.after(() => { R.talking = false; g.talkTo('rhea', 'c1_meet', () => g.quests.advance('c1_shore')); });
  },
  // the Ash Patrol arrives just after the Keeper said it never does
  async patrol(c, g, saga) {
    const ivo = g.npcById.ivo, T = g.companion2, hero = g.player;
    const foes = await saga.patrolSetup() || [];
    for (const f of foes) f.passive = true;
    const v0 = g.npcById.v0;
    c.shot(c.rel(hero, 2.4, 1.6, -2.2), c.head(ivo), { fov: 44 });
    await c.say(v0 || ivo, 'Soldiers! Soldiers on the east road! The Ashen Host!', 'חיילים! חיילים בדרך המזרחית! צבא האפר!', { anim: 'nervous' });
    c.closeUp(ivo);
    await c.say(ivo, '…Rarely.', '…כמעט אף פעם.', { face: 'concern' });
    c.closeUp(T);
    await c.say(T, 'You just had to say it.', 'היית חייב להגיד את זה.', { face: 'concern' });
    if (foes[0]) { c.shot(foes[0].pos.clone().add(V(-12, 4, 10)), foes[0].center.clone(), { dur: 4 }); await c.wait(2.2); }
    c.mood('battle');
    for (const f of foes) { f.passive = false; f.aggro = true; }
    c.after(() => g.quests.start('c1_patrol'));
  },
  // the memorial at the foot of the broken tower
  async memory(c, g, saga) {
    const hero = g.player, R = g.companion, T = g.companion2, M = g.sanctum.memorialPos;
    c.mood('sad');
    for (const n of [R, T]) if (n) { n.leave(); n.setOffstage(false); }
    R?.placeAt(M.clone().add(V(2.2, 0, 2.6)), Math.PI * 1.2); T?.placeAt(M.clone().add(V(-2.4, 0, 2.8)), Math.PI * 0.8);
    hero.place(M.x, M.z + 1.6, Math.PI);
    c.orbit(M.clone().setY(M.y + 2), 14, 6, 0.3, 0.7, { dur: 10, fov: 46 });
    await c.wait(2);
    hero.char.play('crouch', 0.4);
    c.shot(c.rel(hero, 1.0, 0.9, 1.6), M.clone().setY(M.y + 0.9), { fov: 40, to: c.rel(hero, 0.7, 0.8, 1.2), dur: 7 });
    await c.say(hero, 'Elder Sefa… You told me to go. And I left you.', 'הזקנה ספה… אמרת לי ללכת. ועזבתי אותך.');
    c.shot(c.rel(hero, -1.2, 2.2, -1.5), M.clone().setY(M.y + 1), { to: c.rel(hero, -0.8, 2.6, -1.0), dur: 8, fov: 50 });
    c.flash(0.25); g.audio.play('level');
    await c.say({ name: 'ספה (זיכרון)', voice: { g: 'f', pitch: 0.8, rate: 0.8, idx: 1 } }, 'The world will need you more than it needs me.', 'העולם יצטרך אותך יותר משהוא צריך אותי.');
    c.closeUp(R);
    await c.say(R, "She wanted you to live, Arin. She'd want you to keep going.", 'היא רצתה שתחיה, ארין. היא הייתה רוצה שתמשיך.', { face: 'concern' });
    c.closeUp(T);
    await c.say(T, "And you won't do it alone. Not anymore.", 'ואתה לא תעשה את זה לבד. לא יותר.', { face: 'concern' });
    c.mood('hope');
    c.closeUp(hero);
    g.sanctum.memorial.visible = false; if (!g.inv.count('sefa_chime')) g.inv.add('sefa_chime');
    await c.say(hero, 'Her wind chime… It still sings.', 'פעמון הרוח שלה… הוא עדיין שר.');
    hero.char.play(null, 0.5);
    c.after(() => { R?.join(); T?.join(); });
  },
  // the end of the chapter: north, to water
  async ch1End(c, g, saga) {
    const hero = g.player, M = g.sanctum.memorialPos;
    c.mood('hope');
    c.shot(V(S0.x - 40, g.sanctum.base + 10, S0.z + 30), V(S0.x, g.sanctum.base + 6, S0.z - 40), { to: V(S0.x - 20, g.sanctum.base + 22, S0.z + 10), lookTo: V(S0.x - 40, g.sanctum.base + 30, S0.z - 200), dur: 12, fov: 50 });
    await c.narrate("And so the Fourfold's journey began. Not as the last of the Sky Monks, but as the first of something new.", 'וכך החל המסע של הארבע־פעמי. לא כאחרון נזירי השמיים, אלא כראשון של משהו חדש.');
    await c.wait(1);
    await c.fade(1, 1.2);
    g.chapters.complete(1);
    await c.card('סוף פרק 1', 'המשך יבוא: פרק 2 · שבטי הגאות', 'To be continued — Chapter 2: The Tide-Clans', 5);
    c.after(() => { g.hud.banner('פרק 2 — בקרוב', 'בינתיים: חקור/י את העמק, השלם/י משימות צד והתאמן/י', 6); g.save.auto(); });
  },
};
// the move from the prologue to the present (called after the hundred-years card)
Saga.prototype.toChapter1 = async function () {
  const g = this.game; g.chapters.complete(0); g.chapters.set(1);
  if (g.player.mount) g.bison.dismount(true);
  g.cinema.black();
  this.setupPresent(true);
  g.sky.time = 7.4; g.sky.setWeather('clear'); g.sky.cur = { ...g.sky.cur, cover: 0.3, rain: 0, fog: 0.0006 }; g.sky.envTimer = 0; g.audio.setMood(null);
  // the shore where they fall: the first dry ground south-west of the lake's middle
  const L = P.lake, d0 = V(-0.55, 0, 0.83).normalize(); let shore = null;
  for (let r = 50; r < 140; r += 1) { const x = L.x + d0.x * r, z = L.z + d0.z * r; if (g.terrain.waterAt(x, z) === null) { shore = V(L.x + d0.x * (r + 3), 0, L.z + d0.z * (r + 3)); break; } }
  shore ||= V(P.dock.x - 6, 0, P.dock.z + 8);
  const yaw = Math.atan2(-d0.x, -d0.z);   // facing the water
  g.player.place(shore.x, shore.z, yaw); g.player.hp = g.player.maxHp; g.cam.yaw = yaw + Math.PI;
  const side = V(Math.cos(yaw), 0, -Math.sin(yaw));
  this.placeBison(shore.clone().addScaledVector(side, -7).addScaledVector(d0, 1), yaw + 0.8);
  const R = g.companion, T = g.companion2;
  R.setOffstage(false); T.setOffstage(false); R.leave(); T.leave();
  R.placeAt(shore.clone().addScaledVector(side, 16).addScaledVector(d0, 6), yaw + Math.PI); T.placeAt(shore.clone().addScaledVector(side, 14).addScaledVector(d0, 8), yaw + Math.PI);
  g.bringIvo('village');
  g.quests.start('c1_shore'); g.save.write();
  await this.scene('awaken');
};
export const CHAPTER_LIST = CHAPTERS;
