// The story of Chapter One, "The Call of the Four" - an original world, characters and script.
// World: Elyndra, a land fed by four Wellsprings of the elements. The Wellsprings are fading ("the Quieting") and
// Hollows - spirits emptied of their element - crawl out of the cracks. The hero was found sixteen years ago on the
// shore of Lake Mirrowmere after a night the sky burned in four colours, holding a cracked amulet: the Fourfold Seal.
import * as THREE from 'three';
import { PLACES } from '../world/layout.js';
import { ELEMENTS, ORDER } from '../elements/defs.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const P = PLACES;

// ---------------- the cast ----------------
export const CAST = [
  { id: 'ivo', name: 'השומר איבו מארן', nameEn: 'Keeper Ivo Marren', head: 'Male_Adult_03', body: 'Male_Adult_03', height: 1.78, cape: 0x24324a, capeLen: 1.3,
    voice: { g: 'm', pitch: 0.75, rate: 0.88, idx: 0 }, x: P.village.x - 4, z: P.village.z - 19.5, yaw: 0, stay: true, calm: true,
    greet: [["The Circle awaits, child.", 'המעגל מחכה, ילד/ה.']] },
  { id: 'rhea', name: 'ריאה סולוויין', nameEn: 'Rhea Solvane', head: 'Female_Adult_08', body: 'Female_Adult_08', height: 1.7, cape: 0x8a2a1c, capeLen: 1.0, el: 'fire', companion: true,
    voice: { g: 'f', pitch: 1.12, rate: 1.05, idx: 0 }, x: P.circle.x + 6, z: P.circle.z + 9, yaw: Math.PI, stay: true, calm: true,
    barks: {
      combat: [['Hollows! Stay close, I\'ll burn a path!', 'חלולים! תישאר/י קרוב, אני אשרוף לנו שביל!'], ['Here they come — light them up!', 'הנה הם באים — תאיר/י אותם!']],
      levelup: [['You\'re getting stronger. I felt that one!', 'את/ה מתחזק/ת. הרגשתי את זה!'], ['Ha! The Keeper would be proud.', 'הא! השומר היה גאה.']],
      lowhp: [['I\'m hurt… a little help?', 'נפגעתי… קצת עזרה?']],
      rain: [['Rain. My least favourite element.', 'גשם. היסוד הכי פחות אהוב עליי.']],
      night: [['The stars are out. Back home on the Ember Coast you can see the volcano glow at night.', 'הכוכבים יצאו. בבית, בחוף הגחלים, רואים את הר הגעש זוהר בלילה.']],
      lake: [['Mirrowmere… they say it remembers everything it reflects.', 'מירומיר… אומרים שהוא זוכר כל מה שהוא משקף.']],
      falls: [['Silverfall! I could stand here for hours.', 'מפל הכסף! הייתי יכולה לעמוד פה שעות.']],
      combo: [['Did you just combine two elements?! Teach me that!', 'שילבת עכשיו שני יסודות?! תלמד/י אותי!']],
    } },
  { id: 'mira', name: 'אלונה המרפאה', nameEn: 'Alona the Herbalist', head: 'Female_Adult_10', body: 'Female_Adult_10', height: 1.64,
    voice: { g: 'f', pitch: 0.95, rate: 0.95, idx: 1 }, x: P.village.x + 6.5, z: P.village.z + 4, yaw: -Math.PI / 2, stay: true,
    greet: [['Fresh herbs! Remedies for every ache!', 'עשבים טריים! תרופות לכל כאב!']] },
  { id: 'bram', name: 'בראם המאמן', nameEn: 'Bram the Drillmaster', head: 'Male_Adult_07', body: 'Male_Adult_07', height: 1.86,
    voice: { g: 'm', pitch: 0.85, rate: 1.0, idx: 1 }, x: P.circle.x - 6, z: P.circle.z + 12, yaw: Math.PI * 0.8, stay: true, calm: true,
    greet: [['Discipline before power!', 'משמעת לפני כוח!']] },
  { id: 'tobin', name: 'טובין הדייג', nameEn: 'Old Tobin', head: 'Male_Adult_13', body: 'Male_Adult_13', height: 1.72,
    voice: { g: 'm', pitch: 0.7, rate: 0.85, idx: 2 }, x: P.dock.x - 2, z: P.dock.z - 2, yaw: 0.9, stay: true, idleClip: 'look',
    greet: [['The lake\'s been whispering again…', 'האגם שוב לוחש…']] },
  // villagers with daily routines
  ...[['Female_Adult_03', 'אלנה', 'f'], ['Male_Adult_01', 'קורין', 'm'], ['Female_Adult_05', 'סאשה', 'f'], ['Male_Adult_08', 'דוראן', 'm'], ['Female_Adult_12', 'ליה', 'f'], ['Female_Adult_14', 'נאווה', 'f']].map(([av, name, gd], i) => ({
    id: 'v' + i, name, head: av, body: av, villager: true, chatty: true, voice: { g: gd, pitch: 0.9 + (i % 3) * 0.1, rate: 0.95 + (i % 2) * 0.1, idx: i + 2 },
    x: P.village.x + Math.cos(i * 1.1) * 10, z: P.village.z + Math.sin(i * 1.1) * 10, yaw: i,
    greet: [['Good day, {name}!', 'יום טוב, {name}!'], ['Did you see the lights over the lake last night?', 'ראית את האורות מעל האגם אתמול בלילה?'], ['Blessings of the Four.', 'ברכת הארבעה.'], ['Stay safe out there.', 'תשמור/י על עצמך שם בחוץ.']],
  })),
];
// where villagers go during the day
export function routineFor(game) {
  const V0 = PLACES.village, sp = game.village.spots;
  return [
    { type: 'go', x: sp.well.x + 3, z: sp.well.z + 2 }, { type: 'go', x: sp.stall.x + 2, z: sp.stall.z }, { type: 'go', x: V0.x - 20, z: V0.z + 10 },
    { type: 'go', x: V0.x + 15, z: V0.z - 6 }, { type: 'sit' }, { type: 'chat' }, { type: 'chat' }, { type: 'go', x: PLACES.dock.x - 10, z: PLACES.dock.z - 6 }, { type: 'idle' },
  ];
}

// ---------------- conversations ----------------
export const DIALOGUES = {
  ivo_intro: { start: 'a', focus: 'ivo', nodes: {
    a: { who: 'ivo', en: '{name}. You\'re awake at last. The lake was restless all night — did you hear it?', he: '{name}. סוף סוף התעוררת. האגם לא שקט כל הלילה — שמעת אותו?', face: 'concern', next: 'b' },
    b: { who: 'hero', choices: [
      { en: 'I dreamed of four lights over the water again.', he: 'שוב חלמתי על ארבעה אורות מעל המים.', next: 'c1', do: (g) => g.flag('dream', 1) },
      { en: 'Restless? What do you mean?', he: 'לא שקט? למה את/ה מתכוון?', next: 'c2' },
    ] },
    c1: { who: 'ivo', en: 'The same dream as the night we found you on the shore… Sixteen years, and your amulet never glowed. Until last night.', he: 'אותו חלום כמו בלילה שמצאנו אותך על החוף… שש־עשרה שנים, והקמע שלך מעולם לא זהר. עד אתמול בלילה.', next: 'd' },
    c2: { who: 'ivo', en: 'The Wellsprings are fading. Rivers slow, embers die, winds stall. And last night the heartstone at the Broken Shrine went dark.', he: 'מעיינות היסוד דועכים. נהרות מאטים, גחלים כבות, רוחות נעצרות. ואתמול בלילה אבן־הלב במקדש השבור החשיכה.', face: 'concern', next: 'd' },
    d: { who: 'ivo', en: 'You were born with {element} in your blood. It is time you learned to call it. Go to the Circle of Four, west of the village. Rhea will be waiting for you.', he: 'נולדת עם {elementHe} בדם. הגיע הזמן שתלמד/י לקרוא לו. לך/י למעגל הארבעה, מערבית לכפר. ריאה תחכה לך שם.', next: 'e' },
    e: { who: 'hero', choices: [
      { en: 'I\'m ready.', he: 'אני מוכן/ה.', next: 'f', do: (g) => g.flag('brave', 1) },
      { en: 'Why me?', he: 'למה דווקא אני?', next: 'e2' },
    ] },
    e2: { who: 'ivo', en: 'Because the amulet chose you. And because I have no one else to send.', he: 'כי הקמע בחר בך. וכי אין לי אף אחד אחר לשלוח.', next: 'f' },
    f: { who: 'ivo', en: 'Go. I will meet you at the Circle.', he: 'לך/י. אפגוש אותך במעגל.', face: 'smile', next: 'end' },
  } },
  rhea_meet: { start: 'a', focus: 'rhea', nodes: {
    a: { who: 'rhea', en: 'So you\'re the Keeper\'s foundling! I\'m Rhea Solvane — fire-sworn, from the Ember Coast. Well, originally.', he: 'אז את/ה האסופי/ת של השומר! אני ריאה סולוויין — מושבעת האש, מחוף הגחלים. במקור, לפחות.', face: 'smile', anim: 'wave', next: 'b' },
    b: { who: 'hero', choices: [
      { en: 'Nice to meet you, Rhea.', he: 'נעים להכיר, ריאה.', next: 'c', do: (g) => g.affinity(1) },
      { en: 'Foundling? I have a name, you know.', he: 'אסופי/ת? יש לי שם, את יודעת.', next: 'b2' },
    ] },
    b2: { who: 'rhea', en: 'Ha! Fair enough. {name}, then. I like you already.', he: 'הא! הוגן. {name}, אז. את/ה כבר מוצא/ת חן בעיניי.', face: 'smile', next: 'c', do: (g) => g.affinity(2) },
    c: { who: 'rhea', en: 'The Keeper asked me to warm up your hands. See those straw targets around the plaza? Show them your {element}.', he: 'השומר ביקש שאחמם לך את הידיים. רואה את מטרות הקש סביב הרחבה? תראה/י להן את ה{elementHe} שלך.', next: 'd' },
    d: { who: 'rhea', en: 'Click to cast, hold the right button to aim. And try not to hit me — I\'m coming with you from here on.', he: 'לחיצה כדי להטיל, להחזיק את הכפתור הימני כדי לכוון. ונסה/י לא לפגוע בי — מעכשיו אני מצטרפת אלייך.', face: 'smile', next: 'end' },
  } },
  ivo_circle: { start: 'a', focus: 'ivo', nodes: {
    a: { who: 'ivo', en: 'Well done. The monolith answers you — I have not seen it burn this bright in years.', he: 'כל הכבוד. המונולית עונה לך — לא ראיתי אותו בוער כך כבר שנים.', face: 'smile', next: 'b' },
    b: { who: 'ivo', en: 'But there is no time to celebrate. Hollows were seen at the Broken Shrine, south of the village. Spirits emptied of their element… drawn to the dark heartstone.', he: 'אבל אין זמן לחגוג. חלולים נראו ליד המקדש השבור, דרומית לכפר. רוחות שהתרוקנו מהיסוד שלהן… נמשכות אל אבן־הלב החשוכה.', face: 'concern', next: 'c' },
    c: { who: 'rhea', en: 'Hollows? Real ones? Then I\'m definitely coming.', he: 'חלולים? אמיתיים? אז אני בטוח באה.', next: 'd' },
    d: { who: 'ivo', en: 'Take the south road past the village. And {name} — whatever you see at the shrine, trust the amulet.', he: 'קחו את הדרך הדרומית מעבר לכפר. ו{name} — מה שלא תראה/י במקדש, תסמוך/י על הקמע.', next: 'end' },
  } },
  vision: { start: 'a', focus: 'rhea', nodes: {
    a: { who: null, name: '???', voice: { g: 'f', pitch: 0.6, rate: 0.8 }, en: 'So… the Fourfold Seal wakes at last.', he: 'אז… החותם הרביעי מתעורר סוף סוף.', next: 'b', anim: null },
    b: { who: null, name: 'סרן ואֵל', voice: { g: 'f', pitch: 0.6, rate: 0.8 }, en: 'The elements are a wound in this world, little one. Every war, every fire, every flood. I will close that wound — with or without you.', he: 'היסודות הם פצע בעולם הזה, קטנטן/ה. כל מלחמה, כל שריפה, כל שיטפון. אני אסגור את הפצע הזה — איתך או בלעדייך.', next: 'c' },
    c: { who: 'rhea', en: '{name}! What was that?! Your amulet — it\'s glowing!', he: '{name}! מה זה היה?! הקמע שלך — הוא זוהר!', face: 'surprised', next: 'end' },
  } },
  ivo_return: { start: 'a', focus: 'ivo', nodes: {
    a: { who: 'ivo', en: 'The heartstone burns again — I felt it from here. And you… two elements answer you now.', he: 'אבן־הלב בוערת שוב — הרגשתי את זה מכאן. ואת/ה… שני יסודות עונים לך עכשיו.', face: 'surprised', next: 'b' },
    b: { who: 'hero', choices: [
      { en: 'A woman spoke to me in a vision. Seren Vael.', he: 'אישה דיברה אליי בחזיון. סרן ואל.', next: 'c' },
      { en: 'Something at the shrine knew my name.', he: 'משהו במקדש הכיר אותי.', next: 'c' },
    ] },
    c: { who: 'ivo', en: 'Seren Vael… I had hoped never to hear that name again. She was a Keeper once, like me. She believes the elements cause every war — and that draining them will bring peace.', he: 'סרן ואל… קיוויתי שלא אשמע את השם הזה שוב. היא הייתה שומרת פעם, כמוני. היא מאמינה שהיסודות הם הסיבה לכל מלחמה — ושריקון שלהם יביא שלום.', face: 'concern', next: 'd' },
    d: { who: 'hero', choices: [
      { en: 'Then we stop her.', he: 'אז נעצור אותה.', next: 'e', do: (g) => g.flag('resolve', 'fight') },
      { en: 'Is she wrong?', he: 'והיא טועה?', next: 'd2', do: (g) => g.flag('resolve', 'doubt') },
    ] },
    d2: { who: 'ivo', en: 'Peace in a dead world is not peace, child. It is only silence.', he: 'שלום בעולם מת אינו שלום, ילד/ה. זה רק שקט.', next: 'e' },
    e: { who: 'ivo', en: 'Train at the Circle. Master what you have. When you are ready, climb Windmere Heights above Silverfall. The warden of the Air Sanctum will know more about the Wellsprings.', he: 'התאמן/י במעגל. שלוט/שלטי במה שיש לך. כשתהיה/י מוכן/ה, טפס/י לרמת הרוחות מעל מפל הכסף. שומר מקדש האוויר יודע יותר על המעיינות.', next: 'end' },
  } },
  mira_offer: { start: 'a', focus: 'mira', nodes: {
    a: { who: 'mira', en: 'Ah, {name}. My shelves are nearly empty — the Quieting has wilted half the herbs in the valley.', he: 'אה, {name}. המדפים שלי כמעט ריקים — השתיקה הקמילה חצי מהעשבים בעמק.', face: 'concern', next: 'b' },
    b: { who: 'mira', en: 'Moonpetals still grow in the grove to the north-west. They glow silver — you can\'t miss them, especially at night. Bring me five and I\'ll brew you something useful.', he: 'עלי ירח עדיין צומחים בחורשה בצפון־מערב. הם זוהרים בכסף — אי אפשר לפספס אותם, במיוחד בלילה. תביא/י לי חמישה ואכין לך משהו שימושי.', next: 'c' },
    c: { who: 'hero', choices: [
      { en: 'I\'ll find them.', he: 'אמצא אותם.', next: 'end', do: (g) => g.quests.start('mira_herbs') },
      { en: 'Maybe later.', he: 'אולי אחר כך.', next: 'end' },
    ] },
  } },
  mira_done: { start: 'a', focus: 'mira', nodes: {
    a: { who: 'mira', en: 'Five perfect moonpetals! Here — two healing draughts. Drink one when the fighting gets rough.', he: 'חמישה עלי ירח מושלמים! הנה — שני שיקויי ריפוי. תשתה/י אחד כשהקרב נהיה קשה.', face: 'smile', next: 'end' },
  } },
  mira_idle: { start: 'a', focus: 'mira', nodes: { a: { who: 'mira', en: 'Stay out of the rain, and keep a draught in your pocket.', he: 'תתרחק/י מהגשם, ותשמור/י שיקוי בכיס.', face: 'smile', next: 'end' } } },
  bram_offer: { start: 'a', focus: 'bram', nodes: {
    a: { who: 'bram', en: 'You want to be a real adept? Speed and precision. Strike all eight targets in forty seconds.', he: 'רוצה להיות כשף/ית אמיתי/ת? מהירות ודיוק. פגע/י בכל שמונה המטרות בארבעים שניות.', next: 'b' },
    b: { who: 'hero', choices: [
      { en: 'Start the clock.', he: 'תפעיל את השעון.', next: 'go', do: (g) => g.startTrial() },
      { en: 'Not now.', he: 'לא עכשיו.', next: 'end' },
    ] },
    go: { who: 'bram', en: 'Go!', he: 'צא/י!', next: 'end' },
  } },
  bram_idle: { start: 'a', focus: 'bram', nodes: { a: { who: 'bram', en: 'Power without control is just noise. Come back when you want another trial.', he: 'כוח בלי שליטה זה רק רעש. תחזור/י כשתרצה/י עוד מבחן.', next: 'b' }, b: { who: 'hero', choices: [{ en: 'Another trial!', he: 'עוד מבחן!', next: 'end', do: (g) => g.startTrial() }, { en: 'Later.', he: 'אחר כך.', next: 'end' }] } } },
  tobin_talk: { start: 'a', focus: 'tobin', nodes: {
    a: { who: 'tobin', en: 'Forty years I\'ve fished this lake. Never seen it so quiet. Fish won\'t bite, and the water glows faint violet at night.', he: 'ארבעים שנה אני דג באגם הזה. אף פעם לא ראיתי אותו כל כך שקט. הדגים לא נושכים, והמים זוהרים בסגול חלש בלילה.', face: 'concern', next: 'b' },
    b: { who: 'hero', choices: [
      { en: 'Did you see anything the night I was found?', he: 'ראית משהו בלילה שבו מצאו אותי?', next: 'c' },
      { en: 'I\'ll keep an eye on the lake.', he: 'אשים עין על האגם.', next: 'end' },
    ] },
    c: { who: 'tobin', en: 'Aye. Four lights, falling into the water like stars. Then a baby crying on the shore. That was you, I suppose. Funny old world.', he: 'כן. ארבעה אורות, נופלים למים כמו כוכבים. ואז תינוק בוכה על החוף. זה היית את/ה, אני מניח. עולם מוזר.', next: 'end', do: (g) => g.flag('tobinLore', 1) },
  } },
  rhea_chat: { start: 'a', focus: 'rhea', nodes: {
    a: { who: 'rhea', en: 'Need something, {name}?', he: 'צריך/ה משהו, {name}?', face: 'smile', next: 'b' },
    b: { who: 'hero', choices: [
      { en: 'Tell me about the Ember Coast.', he: 'ספרי לי על חוף הגחלים.', next: 'c' },
      { en: 'Why did you leave home?', he: 'למה עזבת את הבית?', next: 'd', if: (g) => g.state.affinity >= 1 },
      { en: 'Wait here for a while.', he: 'חכי כאן קצת.', next: 'w', if: (g) => g.companion.inParty },
      { en: 'Come with me.', he: 'בואי איתי.', next: 'j', if: (g) => !g.companion.inParty && g.flag('rheaMet') },
      { en: 'Nothing, let\'s go.', he: 'כלום, בואי נזוז.', next: 'end' },
    ] },
    c: { who: 'rhea', en: 'Black sand, red cliffs, and a volcano that hums in your bones. The fire temples there are older than any kingdom. You\'d love it.', he: 'חול שחור, צוקים אדומים, והר געש שמזמזם לך בעצמות. מקדשי האש שם עתיקים מכל ממלכה. היית מתאהב/ת.', face: 'smile', next: 'end', do: (g) => g.affinity(1) },
    d: { who: 'rhea', en: 'My brother Kaen went into the volcano temple a year ago and never came out. Everyone says he\'s gone. I don\'t believe them. Someday I\'ll find him.', he: 'אחי קאן נכנס למקדש הר הגעש לפני שנה ולא יצא. כולם אומרים שהוא איננו. אני לא מאמינה להם. יום אחד אמצא אותו.', face: 'concern', next: 'd2', do: (g) => g.affinity(2) },
    d2: { who: 'hero', choices: [{ en: 'Then we\'ll find him together.', he: 'אז נמצא אותו ביחד.', next: 'd3', do: (g) => { g.affinity(3); g.flag('promiseKaen', 1); } }, { en: 'I\'m sorry, Rhea.', he: 'אני מצטער/ת, ריאה.', next: 'end' }] },
    d3: { who: 'rhea', en: '…Thank you. Really.', he: '…תודה. באמת.', face: 'smile', next: 'end' },
    w: { who: 'rhea', en: 'Fine, I\'ll keep the targets company. Don\'t be long!', he: 'בסדר, אשמור למטרות חברה. אל תתעכב/י!', next: 'end', do: (g) => g.companion.leave() },
    j: { who: 'rhea', en: 'Finally! Lead the way.', he: 'סוף סוף! תוביל/י.', face: 'smile', next: 'end', do: (g) => g.companion.join() },
  } },
};

// ---------------- quests ----------------
// ---------------- the teachers of the journey ----------------
Object.assign(DIALOGUES, {
  tobin_teach1: { start: 'a', focus: 'tobin', nodes: {
    a: { who: 'tobin', en: 'So the Keeper finally sent you. I wasn\'t always a fisherman, {name}. Forty years I taught the water to listen.', he: 'אז השומר שלח אותך סוף סוף. לא תמיד הייתי דייג, {name}. ארבעים שנה לימדתי את המים להקשיב.', face: 'smile', next: 'b' },
    b: { who: 'tobin', en: 'Water does not obey force. Breathe out, and let it follow your hands.', he: 'מים לא מצייתים לכוח. תנשוף/תנשפי, ותן/תני להם ללכת אחרי הידיים שלך.', next: 'c' },
    c: { who: 'tobin', en: 'There. Feel it? Now show me — eight times, from the lake.', he: 'הנה. מרגיש/ה? עכשיו תראה/י לי — שמונה פעמים, מהאגם.', face: 'surprised', next: 'end' },
  } },
  tobin_teach2: { start: 'a', focus: 'tobin', nodes: {
    a: { who: 'tobin', en: 'Ha! The lake hasn\'t moved like that in years. You have the gift.', he: 'הא! האגם לא זז ככה כבר שנים. יש לך את המתנה.', face: 'smile', next: 'b' },
    b: { who: 'tobin', en: 'And one more thing — the deepest water is inside every living body. Use that power only when you must.', he: 'ועוד דבר — המים העמוקים ביותר נמצאים בתוך כל גוף חי. השתמש/י בכוח הזה רק כשאין ברירה.', next: 'c' },
    c: { who: 'tobin', en: 'Now go to Bram at the Circle. Stone needs a stubborn teacher.', he: 'עכשיו לך/לכי לבראם במעגל. אבן צריכה מורה עקשן.', next: 'end' },
  } },
  bram_teach1: { start: 'a', focus: 'bram', nodes: {
    a: { who: 'bram', en: 'Tobin sent you? Then you can already bend. Good. Earth is different — it does not flow. It waits.', he: 'טובין שלח אותך? אז את/ה כבר יודע/ת לכשף. טוב. אדמה זה אחרת — היא לא זורמת. היא מחכה.', next: 'b' },
    b: { who: 'bram', en: 'Plant your feet. Feel the weight under you. Then lift it — all of it.', he: 'תעמוד/י יציב. תרגיש/י את המשקל מתחתיך. ואז תרים/י אותו — את כולו.', next: 'c' },
    c: { who: 'bram', en: 'Ten stones. Throw them like you mean it.', he: 'עשרה סלעים. תזרוק/י אותם כאילו את/ה מתכוון/ת.', next: 'end' },
  } },
  bram_teach2: { start: 'a', focus: 'bram', nodes: {
    a: { who: 'bram', en: 'Not bad. Not bad at all. Even metal will answer you now — it is only earth that forgot itself.', he: 'לא רע. בכלל לא רע. עכשיו גם מתכת תענה לך — היא רק אדמה ששכחה מי היא.', face: 'smile', next: 'b' },
    b: { who: 'bram', en: 'Last is fire. Rhea has been waiting to teach you since the day you met.', he: 'האחרון הוא אש. ריאה מחכה ללמד אותך מאז היום שנפגשתם.', next: 'end' },
  } },
  rhea_teach1: { start: 'a', focus: 'rhea', nodes: {
    a: { who: 'rhea', en: 'Finally! My turn! Fire isn\'t anger, {name}. It\'s breath. Life. Drive.', he: 'סוף סוף! התור שלי! אש היא לא כעס, {name}. היא נשימה. חיים. דחף.', face: 'smile', next: 'b' },
    b: { who: 'rhea', en: 'Breathe in — hold it in your belly — and push it out through your fists. Like this!', he: 'תשאף/י — תחזיק/י בבטן — ותדחוף/י החוצה דרך האגרופים. ככה!', face: 'surprised', next: 'c' },
    c: { who: 'rhea', en: 'Ten fireballs. Don\'t burn the village.', he: 'עשרה כדורי אש. אל תשרוף/י את הכפר.', next: 'end' },
  } },
  rhea_teach2: { start: 'a', focus: 'rhea', nodes: {
    a: { who: 'rhea', en: 'You did it! And if you cut the fire in two — yin and yang — it becomes lightning. Try it.', he: 'הצלחת! ואם חוצים את האש לשניים — הופכים אותה לברק. תנסה/י.', face: 'smile', next: 'b' },
    b: { who: 'rhea', en: 'All four answer you now. The Keeper said that at the top of Silverfall, the four become one. Let\'s go!', he: 'כל הארבעה עונים לך עכשיו. השומר אמר שבראש מפל הכסף, הארבעה נהיים אחד. בוא/י!', next: 'end' },
  } },
});

export const QUESTS = {
  main1: { main: true, title: 'קול ארבעת היסודות', titleEn: 'The Call of the Four', reward: { xp: 120 },
    stages: [
      { type: 'talk', npc: 'ivo', text: 'דבר/י עם השומר איבו ליד בית השומרים', marker: (g) => g.npcById.ivo.pos, journal: 'השומר איבו מחכה לי ליד בית השומרים בכפר.' },
      { type: 'reach', text: 'לך/י למעגל הארבעה (מערבית לכפר)', r: 20, marker: () => V(P.circle.x, P.circle.h, P.circle.z), journal: 'השומר שלח אותי למעגל הארבעה כדי ללמוד לקרוא ליסוד שלי.', onDone: (g) => g.talkTo('rhea', 'rhea_meet', () => { g.companion.join(); g.flag('rheaMet', 1); }) },
      { type: 'hits', count: 5, text: 'פגע/י במטרות האימון ביסוד שלך', marker: (g) => g.village.targets[0].pos, journal: 'ריאה מאמנת אותי. עליי לפגוע במטרות הקש.' },
      { type: 'light', text: 'העיר/י את המונולית של היסוד שלך (הטל/י עליו כשף)', el: (g) => g.progress.start, marker: (g) => g.village.monoliths[g.progress.start].pos, journal: 'כל אחד מארבעת המונוליתים מגיב ליסוד אחר. עליי להעיר את שלי.',
        onDone: (g) => { g.ritual(); setTimeout(() => { g.bringIvo('circle'); g.talkTo('ivo', 'ivo_circle'); }, 2600); } },
      { type: 'reach', text: 'לך/י למקדש השבור (בדרך הדרומית)', r: 22, marker: () => V(P.shrine.x, P.shrine.h, P.shrine.z), journal: 'חלולים נראו ליד המקדש השבור. ריאה מצטרפת אליי.', onDone: (g) => g.spawnShrineHollows() },
      { type: 'kill', tag: 'shrine', count: 4, text: 'הבס/י את החלולים', marker: () => V(P.shrine.x, P.shrine.h + 2, P.shrine.z), onLoad: (g) => g.spawnShrineHollows() },
      { type: 'interact', id: 'heartstone', text: 'גע/י באבן־הלב שעל המזבח (E)', marker: (g) => g.village.heart.position, journal: 'החלולים הובסו. אבן־הלב על המזבח עדיין חשוכה.', onDone: (g) => g.heartVision() },
      { type: 'talk', npc: 'ivo', text: 'חזור/י אל השומר איבו בכפר', marker: (g) => g.npcById.ivo.pos, journal: 'קול של אישה — סרן ואל — דיבר אליי מתוך אבן־הלב. הקמע התעורר, ועכשיו שני יסודות עונים לי.', onStart: (g) => g.bringIvo('village') },
    ],
    onComplete: (g) => setTimeout(() => g.quests.start('path_water'), 4000),
  },
  main2: { main: true, title: 'אל רמת הרוחות', titleEn: 'To Windmere Heights', reward: { xp: 60 },
    stages: [
      { type: 'reach', text: 'טפס/י לראש מפל הכסף, ברמת הרוחות', r: 14, marker: (g) => g.water.fallTop, journal: 'השומר אמר שמקדש האוויר נמצא מעל מפל הכסף. אולי השומר שם יודע מה קורה למעיינות.' },
      { type: 'custom', text: 'פרק 2 — בבנייה. המשך/י להתאמן ולחקור את העמק', marker: () => null, check: () => false, onStart: (g) => g.hud.banner('סוף הפרק הראשון', 'Chapter Two — Windmere Heights — is next in development') },
    ] },
  // ---- the journey of the four: a teacher for each element, then the Avatar trial ----
  path_water: { main: true, title: 'מורה המים', titleEn: 'The Water Teacher', reward: { xp: 80 },
    stages: [
      { type: 'talk', npc: 'tobin', dlg: 'tobin_teach1', text: 'לך/י אל טובין במזח — הוא מורה המים', marker: (g) => g.npcById.tobin.pos, journal: 'טובין הדייג הזקן היה פעם מורה המים.', onDone: (g) => g.learnFrom('water') },
      { type: 'cast', el: 'water', count: 8, text: 'התאמן/י: הטל/י 8 כשפי מים', marker: (g) => g.npcById.tobin.pos, journal: 'טובין לימד אותי לנשום עם המים.' },
      { type: 'talk', npc: 'tobin', dlg: 'tobin_teach2', text: 'חזור/י אל טובין', marker: (g) => g.npcById.tobin.pos, onDone: (g) => g.masterGift('water', 3) },
    ],
    onComplete: (g) => setTimeout(() => g.quests.start('path_earth'), 3000) },
  path_earth: { main: true, title: 'מורה האדמה', titleEn: 'The Earth Teacher', reward: { xp: 100 },
    stages: [
      { type: 'talk', npc: 'bram', dlg: 'bram_teach1', text: 'לך/י אל בראם במעגל הארבעה — מורה האדמה', marker: (g) => g.npcById.bram.pos, onDone: (g) => g.learnFrom('earth') },
      { type: 'cast', el: 'earth', count: 10, text: 'התאמן/י: הטל/י 10 כשפי אדמה', marker: (g) => g.npcById.bram.pos },
      { type: 'talk', npc: 'bram', dlg: 'bram_teach2', text: 'חזור/י אל בראם', marker: (g) => g.npcById.bram.pos, onDone: (g) => g.masterGift('earth', 3) },
    ],
    onComplete: (g) => setTimeout(() => g.quests.start('path_fire'), 3000) },
  path_fire: { main: true, title: 'מורת האש', titleEn: 'The Fire Teacher', reward: { xp: 120 },
    stages: [
      { type: 'talk', npc: 'rhea', dlg: 'rhea_teach1', text: 'דבר/י עם ריאה — מורת האש', marker: (g) => g.companion.pos, onDone: (g) => g.learnFrom('fire') },
      { type: 'cast', el: 'fire', count: 10, text: 'התאמן/י: הטל/י 10 כשפי אש', marker: (g) => g.companion.pos },
      { type: 'talk', npc: 'rhea', dlg: 'rhea_teach2', text: 'חזור/י אל ריאה', marker: (g) => g.companion.pos, onDone: (g) => { g.masterGift('fire', 3); g.masterGift('air', 3); } },
    ],
    onComplete: (g) => setTimeout(() => g.quests.start('path_avatar'), 3000) },
  path_avatar: { main: true, title: 'הארבעה נהיים אחד', titleEn: 'The Four Become One', reward: { xp: 200 },
    stages: [
      { type: 'reach', text: 'טוס/י או טפס/י לראש מפל הכסף (לחיצה ארוכה על קפיצה = תעופה)', r: 14, marker: (g) => g.water.fallTop },
      { type: 'avatar', text: 'היכנס/י למצב האווטאר בראש המפל', marker: (g) => g.water.fallTop, onStart: (g) => { g.avatar.charge = 100; g.avatar.cool = 0; } },
    ],
    onComplete: (g) => { for (const e of ['air', 'water', 'earth', 'fire']) g.masterGift(e, 5); g.hud.banner('המסע הושלם', 'שולט/ת בכל ארבעת היסודות · Master of the Four', 5); } },
  mira_herbs: { title: 'עלי ירח למרפאה', titleEn: 'Moonpetals for Mira', reward: { xp: 50, items: { draught: 2 } },
    stages: [
      { type: 'collect', item: 'moonpetal', count: 5, text: 'אסוף/י עלי ירח בחורשת אור־הירח', marker: () => V(P.grove.x, 6, P.grove.z), journal: 'אלונה צריכה חמישה עלי ירח מהחורשה בצפון־מערב.', onStart: (g) => { const have = g.inv.count('moonpetal'); if (have) g.quests.state.mira_herbs.n = Math.min(4, have); } },
      { type: 'talk', npc: 'mira', text: 'החזר/י את עלי הירח לאלונה', marker: (g) => g.npcById.mira.pos, onDone: (g) => { g.inv.take('moonpetal', 5); } },
    ] },
  bram_trial: { title: 'מבחן המהירות של בראם', titleEn: "Bram's Trial", reward: { xp: 80 },
    stages: [
      { type: 'trial', text: 'פגע/י בכל 8 המטרות לפני שהזמן נגמר', marker: (g) => V(P.circle.x, P.circle.h + 1, P.circle.z),
        tick: (g, dt, s) => { s.time = (s.time ?? 40) - dt; g.hud.trial(s.time, s.n); if (s.time <= 0) { g.hud.trial(null); g.hud.toast('הזמן נגמר! דבר/י עם בראם כדי לנסות שוב'); delete g.quests.state.bram_trial; g.trialOn = false; } } },
    ],
    onComplete: (g) => { g.hud.trial(null); g.trialOn = false; g.state.trialBest = Math.max(g.state.trialBest || 0, 1); },
  },
};
