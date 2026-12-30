// Chapter Four, "Iskarra": the Avatar learns water in the capital of the Northern Water Tribe.
// After the Hermitage the friends fly north to the polar city. Arin has to win the trust of Chief Tarvos first, then
// Master Nala Galecorn takes him into the canals: the flow (ice targets on the training plaza), then ice and healing.
// One night Prince Kaelan slips into the harbour in a black skiff. He fails to take Arin and runs, shouting that the iron
// fleet of Admiral Kaydrin arrives at dawn. It does: three warships in the fog, soldiers on the quays, and the admiral
// himself. When he falls, Arin lifts the harbour into one great wave and drives the fleet back out to sea.
import * as THREE from 'three';
import { WaterRibbon } from '../elements/waterjet.js';
import { OUTER } from '../world/layout.js';
import { Soldier, fireBolt } from '../actors/soldier.js';
import { dress } from '../actors/attire.js';
import { rand, pick } from '../core/util.js';
import { SCENES } from './saga.js';   // (used only at run time, so the circular import is safe)
import { siegeScene, siegeOpenScene, siegeEndScene, SiegePlay, SIEGE_ON } from './siege.js';

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const O = OUTER.ncity;
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const at = (x, z) => V(O.x + x, 0, O.z + z);
export const C4 = {
  gate: at(0, 150), chief: at(24, -140), nala: at(30, 34), train: at(30, 24), quay: at(-60, -215), harbor: at(55, -212),
  fleet: [at(-85, -420), at(80, -430), at(0, -470)],
};
const ground = (g, p, dy = 0) => p.clone().setY(g.terrain.heightAt(p.x, p.z) + dy);

export const CHIEF = { id: 'chief', era: 'present', name: 'הצ׳יף טַרְווֹס', nameEn: 'Chief Tarvos', head: 'Male_Adult_06', body: 'Male_Adult_06', height: 1.84,
  attire: ['north', 'leader'], cape: 0x1e3a5a, capeLen: 1.3, voice: { g: 'm', pitch: 0.82, rate: 0.92, idx: 4 } };
export const NALA = { id: 'nala', era: 'present', name: 'המורה נאלה גלקורן', nameEn: 'Master Nala Galecorn', head: 'Female_Adult_05', body: 'Female_Adult_05', height: 1.66,
  attire: ['north', 'teacher'], grey: 0.7, voice: { g: 'f', pitch: 0.86, rate: 0.9, idx: 1 } };
const KAELAN = { name: 'הנסיך קאלן', nameEn: 'Prince Kaelan' };
const ADMIRAL = { name: 'האדמירל קיידרין', nameEn: 'Admiral Kaydrin', voice: { g: 'm', pitch: 0.7, rate: 0.9, idx: 5 } };

const line = (who, en, he, next, x = {}) => ({ who, en, he, next, ...x });
export const CH4_DIALOGUES = {
  chief_meet: { start: 'a', focus: 'chief', nodes: {
    a: line('chief', 'Strangers on a flying bison, landing in my city without a word. Give me one reason not to have you thrown into the canal.', 'זרים על ביזון מעופף, נוחתים בעיר שלי בלי מילה. תן לי סיבה אחת לא לזרוק אתכם לתעלה.', 'b'),
    b: line('miraw', 'Chief Tarvos. I am Mira of Corran Bay, of the Southern Water Tribe. Our village has had no water teacher for twenty years.', 'הצ׳יף טרווס. אני מירה ממפרץ קורן, משבט המים הדרומי. לכפר שלנו לא היה מורה מים כבר עשרים שנה.', 'c'),
    c: line('chief', 'The south… We thought the south was gone. And the boy with the arrows on his arms?', 'הדרום… חשבנו שהדרום אבד. והילד עם החצים על הזרועות?', 'd'),
    d: { choices: [
      { en: 'I am Arin. The Avatar. I need a water master.', he: 'אני ארין. האווטאר. אני צריך מאסטר מים.', next: 'e' },
      { en: 'Just a monk who is very cold right now.', he: 'סתם נזיר שקר לו מאוד עכשיו.', next: 'e2' },
    ] },
    e: line('chief', 'The Avatar. A hundred years late, and asking for lessons. The whole world burned while you slept, boy.', 'האווטאר. מאה שנה באיחור, ומבקש שיעורים. כל העולם בער בזמן שישנת, ילד.', 'f'),
    e2: line('chief', 'A monk. With the marks of the Air Temples, and a bison. You are the Avatar, and you are a hundred years late.', 'נזיר. עם הסימנים של מקדשי האוויר, וביזון. אתה האווטאר, ואתה מאחר במאה שנה.', 'f'),
    f: line('hero', 'I know. I can not give the hundred years back. But I can learn, and I can stand with you when they come.', 'אני יודע. אני לא יכול להחזיר את מאה השנים. אבל אני יכול ללמוד, ולעמוד לצדכם כשהם יבואו.', 'g'),
    g: line('chief', 'Honest. That is rare in this palace. Go to the training plaza by the great canal. If Nala Galecorn will teach you, you may stay.', 'כן. זה נדיר בארמון הזה. לך לרחבת האימונים ליד התעלה הגדולה. אם נאלה גלקורן תסכים ללמד אותך, תוכל להישאר.', 'end'),
  } },
  nala_meet: { start: 'a', focus: 'nala', nodes: {
    a: line('nala', 'So you are the one who woke up in an iceberg. You look less frozen than I expected.', 'אז אתה זה שהתעורר בתוך קרחון. אתה נראה פחות קפוא ממה שציפיתי.', 'b'),
    b: line('hero', 'Master Galecorn. The Chief said that if you agree to teach me…', 'המורה גלקורן. הצ׳יף אמר שאם תסכימי ללמד אותי…', 'c'),
    c: line('nala', 'I agree to nothing yet. Water is the element of change. Some people flow. Some only splash.', 'אני עוד לא מסכימה לכלום. מים הם היסוד של השינוי. יש אנשים שזורמים. יש כאלה שרק משפריצים.', 'd'),
    d: line('miraw', 'Master… I taught myself, from a scroll my grandmother kept. Could I learn too?', 'מורה… לימדתי את עצמי, ממגילה שסבתא שלי שמרה. גם אני יכולה ללמוד?', 'e'),
    e: line('nala', 'A girl who taught herself from one scroll and crossed the world to find a teacher. Of course you can. You will both start at dawn. Well, now. Dawn is a state of mind.', 'ילדה שלימדה את עצמה ממגילה אחת וחצתה את העולם כדי למצוא מורה. ברור שאת יכולה. שניכם מתחילים עם שחר. טוב, עכשיו. שחר זה מצב של הראש.', 'end', { face: 'smile' }),
  } },
  nala_l1: { start: 'a', focus: 'nala', nodes: {
    a: line('nala', 'Not bad. You hit the ice like an air monk: fast and from everywhere. Water does not hurry. It just never stops.', 'לא רע. אתה מכה בקרח כמו נזיר אוויר: מהר ומכל הכיוונים. מים לא ממהרים. הם פשוט אף פעם לא עוצרים.', 'b'),
    b: line('hero', 'Push and pull. Like the tide.', 'לדחוף ולמשוך. כמו הגאות.', 'c'),
    c: line('nala', 'Like the moon pulling the tide. Remember that. Tomorrow: ice. And something every water master must know before learning to fight.', 'כמו הירח שמושך את הגאות. תזכור את זה. מחר: קרח. ומשהו שכל מאסטר מים חייב לדעת לפני שהוא לומד להילחם.', 'end'),
  } },
  nala_l2a: { start: 'a', focus: 'nala', nodes: {
    a: line('nala', 'Ice is only water that has decided to stay. Freeze it, break it, throw it. Show me your full strength: your strongest water moves, four times.', 'קרח הוא רק מים שהחליטו להישאר. תקפיא אותו, תשבור אותו, תזרוק אותו. תראה לי את כל הכוח שלך: מכות המים החזקות ביותר, ארבע פעמים.', 'end'),
  } },
  nala_l2: { start: 'a', focus: 'nala', nodes: {
    a: line('nala', 'Strong. But anyone can break things. Come here. Naor, your arm.', 'חזק. אבל כל אחד יכול לשבור דברים. בוא הנה. נאור, היד שלך.', 'b'),
    b: line('tam', 'My arm? It is fine. I only fell off the bison twice today. Three times. It does not count if nobody saw.', 'היד שלי? היא בסדר. רק נפלתי מהביזון פעמיים היום. שלוש. זה לא נחשב אם אף אחד לא ראה.', 'c'),
    c: line('nala', 'Water carries life. Hold it gently, and it can carry life back into a wound. This is healing, Arin. It is the oldest thing water knows.', 'מים נושאים חיים. תחזיק אותם בעדינות, והם יכולים להחזיר חיים לתוך פצע. זה ריפוי, ארין. זה הדבר הכי עתיק שמים יודעים.', 'd'),
    d: line('hero', 'It is warm… and his bruise is fading. Mira, look!', 'זה חם… והחבורה שלו נעלמת. מירה, תראי!', 'e'),
    e: line('nala', 'Rest now. All of you. The harbour is quiet tonight, and the sea… the sea is too quiet.', 'עכשיו לנוח. כולכם. הנמל שקט הלילה, והים… הים שקט מדי.', 'end', { face: 'concern' }),
  } },
  chief_warn: { start: 'a', focus: 'chief', nodes: {
    a: line('hero', 'Chief! The prince of the Fire Nation was in the harbour. He says the iron fleet of Admiral Kaydrin comes at dawn!', 'צ׳יף! הנסיך של אומת האש היה בנמל. הוא אומר שצי הברזל של האדמירל קיידרין מגיע עם שחר!', 'b'),
    b: line('chief', 'Kaydrin. He burned the south when I was a boy. So the Avatar brought the war to our door…', 'קיידרין. הוא שרף את הדרום כשהייתי ילד. אז האווטאר הביא את המלחמה לדלת שלנו…', 'c'),
    c: line('miraw', 'The war was already coming, Chief. Arin is the only reason anyone warned you.', 'המלחמה כבר הייתה בדרך, צ׳יף. ארין הוא הסיבה היחידה שמישהו הזהיר אתכם.', 'd'),
    d: line('chief', 'Yes. Forgive me. Ring the gongs! Every wielder to the walls of the harbour. Avatar… stand with us, as you promised.', 'כן. סלחי לי. להכות בגונגים! כל כשף אל חומות הנמל. אווטאר… עמוד איתנו, כמו שהבטחת.', 'end'),
  } },
  c4_after: { start: 'a', focus: 'chief', nodes: {
    a: line('chief', 'Thank you, Avatar. Thank you. Iskarra owes you everything.', 'תודה לך, אווטאר. תודה רבה. איסקרה חייבת לך הכול.', 'a2', { face: 'smile' }),
    a2: line('chief', 'Iskarra stands. For the first time in a hundred years, the iron ships turned and ran.', 'איסקרה עומדת. בפעם הראשונה מזה מאה שנה, ספינות הברזל הסתובבו וברחו.', 'b'),
    b: line('nala', 'You did not fight the sea, Arin. You asked it. That is the whole of water. Everything else is detail.', 'לא נלחמת בים, ארין. ביקשת ממנו. זה כל סוד המים. כל השאר זה פרטים.', 'c', { face: 'smile' }),
    c: line('miraw', 'And I froze a soldier to the quay by his boots! Did you see? Did anyone see?', 'ואני הקפאתי חייל לרציף מהמגפיים! ראיתם? מישהו ראה?', 'd', { face: 'smile' }),
    d: line('tam', 'I saw! I drew it! It is a bit blurry because I was running away at the time.', 'אני ראיתי! ציירתי את זה! זה קצת מטושטש כי ברחתי באותו רגע.', 'e'),
    e: line('chief', 'Water is yours now, Avatar. Earth is next, and the Earth Kingdom is far. Go with the tide.', 'המים שלך עכשיו, אווטאר. האדמה היא הבאה, וממלכת האדמה רחוקה. לך עם הגאות.', 'end'),
  } },
};

const nalaM = (g) => g.npcById.nala?.pos;
const chiefM = (g) => g.npcById.chief?.pos;
export const CH4_QUESTS = {
  c4_north: { main: true, chapter: 3, title: 'צפונה, אל הקרח', titleEn: 'North, to the Ice', reward: { xp: 60 }, stages: [
    { type: 'reach', r: 150, text: 'עוף/עופי עם הביזון (B) צפונה, אל איסקרה — בירת שבט המים הצפוני', marker: (g) => ground(g, C4.gate, 3), journal: 'מירה צריכה מורה מים, ואני צריך ללמוד מים. אומרים שבאיסקרה, בירת שבט המים הצפוני, עוד חיים מאסטרים.' },
  ], onComplete: (g) => g.saga.scene('iskarra').then(() => g.quests.start('c4_chief')) },
  c4_chief: { main: true, chapter: 3, title: 'האמון של איסקרה', titleEn: 'The Trust of Iskarra', reward: { xp: 60 }, stages: [
    { type: 'talk', npc: 'chief', dlg: 'chief_meet', text: 'דבר/י עם הצ׳יף טרווס מול הארמון', marker: chiefM, journal: 'בעיר של קרח ותעלות, הצ׳יף טרווס לא סומך על זרים. אני צריך לזכות באמון שלו.' },
    { type: 'talk', npc: 'nala', dlg: 'nala_meet', text: 'מצא/י את המורה נאלה גלקורן ברחבת האימונים', marker: nalaM },
  ], onComplete: (g) => g.quests.start('c4_l1') },
  c4_l1: { main: true, chapter: 3, title: 'השיעור הראשון: הזרם', titleEn: 'First Lesson: the Flow', reward: { xp: 80 }, stages: [
    { type: 'reach', r: 5, text: 'עמוד/עמדי על סימן הגאות ברחבת האימונים', marker: (g) => ground(g, C4.train, 0.4), onDone: (g) => g.saga.scene('waterAwake') },
    { type: 'hits', el: 'water', count: 6, text: 'פגע/י בעמודי הקרח במים', marker: (g) => g.saga.ch4.iceMarker(), onStart: (g) => g.saga.ch4.ice(), onLoad: (g) => g.saga.ch4.ice(), journal: 'המים התעוררו בי! המורה נאלה: "מים לא ממהרים. הם פשוט אף פעם לא עוצרים."' },
    { type: 'talk', npc: 'nala', dlg: 'nala_l1', text: 'דבר/י עם המורה נאלה', marker: nalaM },
  ], onComplete: (g) => g.saga.scene('nextDay').then(() => g.quests.start('c4_l2')) },
  c4_l2: { main: true, chapter: 3, title: 'השיעור השני: קרח וריפוי', titleEn: 'Second Lesson: Ice and Healing', reward: { xp: 90, items: { draught: 2 } }, stages: [
    { type: 'talk', npc: 'nala', dlg: 'nala_l2a', text: 'דבר/י עם המורה נאלה', marker: nalaM },
    { type: 'cast', el: 'water', count: 4, text: 'הפעל/י את כוחות המים החזקים (רצף מכות מלא או כפתור הכוח)', marker: nalaM, journal: 'קרח הוא רק מים שהחליטו להישאר.' },
    { type: 'talk', npc: 'nala', dlg: 'nala_l2', text: 'דבר/י עם המורה נאלה', marker: nalaM, onDone: (g) => g.player.heal(999) },
  ], onComplete: (g) => g.saga.scene('kaelanSneak').then(() => g.quests.start('c4_spy')) },
  c4_spy: { main: true, chapter: 3, title: 'צל בתעלות', titleEn: 'A Shadow in the Canals', reward: { xp: 90 }, stages: [
    { type: 'reach', r: 10, text: 'מישהו נחת ברציף המערבי בחושך. לך/לכי לבדוק', marker: (g) => ground(g, C4.quay, 1.5), onLoad: (g) => g.saga.ch4.night(), onDone: (g) => g.saga.scene('kaelanFace'), journal: 'בלילה ראיתי סירה שחורה בלי פנסים נכנסת לנמל.' },
    { type: 'talk', npc: 'chief', dlg: 'chief_warn', text: 'רוץ/רוצי להזהיר את הצ׳יף טרווס!', marker: chiefM },
  ], onComplete: (g) => g.saga.scene('fleet').then(() => g.quests.start('c4_harbor')) },
  c4_harbor: { main: true, chapter: 3, title: 'קרב הנמל', titleEn: 'The Battle of the Harbour', reward: { xp: 300, items: { draught: 3, coin: 40 } }, stages: [
    { type: 'kill', tag: 'fleet', count: 8, text: 'הדוף/הדפי את חיילי אומת האש מהרציפים', marker: (g) => g.saga.nearestFoe('fleet') || ground(g, C4.harbor, 1), onStart: (g) => g.saga.ch4.battle(), onLoad: (g) => g.saga.ch4.battle(), journal: 'צי הברזל של האדמירל קיידרין הגיע עם הערפל.' },
    // (first the fight in the burning streets by the canal and the scene there - siege.js - then the admiral comes ashore)
    { type: 'kill', tag: 'admiral', count: 1, get text() { return SIEGE_ON.giant ? (SIEGE_ON.phase >= 2 ? 'ענק המים: לך/לכי למרכז הצי ולחץ/י כוח — צונאמי על כל הספינות!' : `ענק המים: לך/לכי לצי וטבע/י שתי ספינות (${Math.min(2, SIEGE_ON.sunk)}/2)`) : SIEGE_ON.v ? 'העיר בוערת! עצור/עצרי את החיילים ששורפים אותה ליד התעלה הגדולה' : 'הבס/הביסי את האדמירל קיידרין'; },
      marker: (g) => (SIEGE_ON.giant ? (SIEGE_ON.phase >= 2 && SIEGE_ON.center ? SIEGE_ON.center.clone().setY(6) : (() => { const P = g.saga.ch4.siegePlay.gs?.pos; let b = null, bd = 1e9; for (const q of g.saga.ch4.siegePlay.gs?.made.ships || []) { if (q.sinkT >= 0 || q.fly) continue; const d = P ? q.o.position.distanceTo(P) : 0; if (d < bd) { bd = d; b = q; } } return b?.o.position.clone().setY(6); })()) : null) || (SIEGE_ON.v ? g.saga.nearestFoe('siege') : null) || g.saga.nearestFoe('admiral') || ground(g, C4.harbor, 1),
      onStart: (g) => (g.flag('c4Siege') ? g.saga.scene('admiral') : g.saga.ch4.siegePlay.begin()), onLoad: (g) => (g.flag('c4Siege') ? g.saga.ch4.battle(true) : g.saga.ch4.siegePlay.begin()) },
    { type: 'talk', npc: 'chief', dlg: 'c4_after', text: 'דבר/י עם הצ׳יף, נאלה והחברים', marker: chiefM, onStart: (g) => g.saga.scene('wave') },
  ], onComplete: (g) => g.saga.ch4.finale() },
};

// ---------------- scenes ----------------
const wait = (c, s) => c.wait(s);
export const CH4_SCENES = {
  // Chapter Four opens: the friends decide to go north
  async northCall(c, g) {
    const hero = g.player, M = g.companion, N = g.companion2;
    await c.fade(1, 1); c.mood('hope');
    await g.chapters.titleCard(c, 3);
    await c.fade(0, 1);
    c.closeUp(M || hero);
    if (M) await c.say(M, 'Arin… the Sage taught you the light. But who teaches you water? You can not keep learning it from me. I only know one scroll.', 'ארין… החכם לימד אותך את האור. אבל מי ילמד אותך מים? אתה לא יכול להמשיך ללמוד את זה ממני. אני מכירה רק מגילה אחת.', { face: 'concern' });
    c.closeUp(hero);
    await c.say(hero, 'Then we find a real master. For both of us.', 'אז נמצא מאסטר אמיתי. בשביל שנינו.');
    if (N) { c.closeUp(N); await c.say(N, 'Iskarra! The capital of the Northern Water Tribe. It is on all my maps. Mostly as a big white blob that says "very cold".', 'איסקרה! הבירה של שבט המים הצפוני. היא על כל המפות שלי. בעיקר בתור כתם לבן גדול שכתוב עליו "קר מאוד".'); }
    c.after(() => g.hud.banner('פרק 4 — איסקרה', 'עוף/עופי צפונה עם הביזון (B)', 5));
  },
  // the arrival: the polar city of ice and canals
  async iskarra(c, g) {
    const ctr = ground(g, at(0, 0)), hero = g.player;
    c.mood('north'); g.sky.time = Math.min(Math.max(g.sky.time, 9), 15); g.sky.envTimer = 0;
    c.shot(ctr.clone().add(V(-260, 120, 330)), ctr.clone().setY(ctr.y + 10), { to: ctr.clone().add(V(-120, 60, 230)), lookTo: ground(g, at(0, -180), 20), dur: 16, fov: 50 });
    await c.wait(1.4);
    await c.card('איסקרה', 'בירת שבט המים הצפוני', '', 3.4);
    await c.narrate('Iskarra: walls of blue ice, bridges over frozen canals, and a palace that glows like the moon. The last great city of water in the world.', 'איסקרה: חומות של קרח כחול, גשרים מעל תעלות קפואות, וארמון שזוהר כמו הירח. העיר הגדולה האחרונה של המים בעולם.');
    const M = g.companion;
    if (M) { c.closeUp(M); await c.say(M, 'It is real… Grandmother told me about it every winter. I never believed I would see it.', 'זה אמיתי… סבתא סיפרה לי עליה כל חורף. אף פעם לא האמנתי שאראה אותה.', { face: 'smile' }); }
    c.closeUp(hero);
    await c.say(hero, 'Come on. Let us find the Chief before somebody throws a spear at the bison.', 'בואו. נמצא את הצ׳יף לפני שמישהו יזרוק חנית על הביזון.');
  },
  // the first lesson: the water answers
  async waterAwake(c, g) {
    const hero = g.player, Na = g.npcById.nala, p = ground(g, C4.train);
    c.mood('north');
    if (hero.mount) hero.mount.dismount(true);
    hero.place(p.x, p.z, Math.PI * 0.5);
    if (Na) Na.placeAt(ground(g, C4.train).add(V(3.2, 0, 0.4)), -Math.PI * 0.5);
    c.orbit(p.clone().setY(p.y + 1.1), 5, 0.9, -0.3, 0.7, { dur: 16, fov: 46 });
    if (Na) await c.say(Na, 'Feet in the snow. Knees soft. Feel the canal behind you. It is breathing, like you.', 'רגליים בשלג. ברכיים רכות. תרגיש את התעלה מאחוריך. היא נושמת, כמוך.');
    // she shows it first: the water climbs out of the canal, comes to her hands and goes round her, and he watches
    const M2 = g.companion, N2 = g.companion2; [[M2, V(1.3, 0, -2.9)], [N2, V(-2.0, 0, -1.3)]].forEach(([n, o]) => { if (!n || n.offstage) return; n.leave?.(); n.placeAt(ground(g, p.clone().add(o)), Math.atan2(-o.x, -o.z)); n.held = true; });
    c.after(() => { for (const n of [M2, N2]) if (n) { n.held = false; n.join?.(); } });
    const R1 = new WaterRibbon(g.magic, { w: 0.075, n: 46 }), R2 = new WaterRibbon(g.magic, { w: 0.06, n: 38 }), T = { a: -1, b: -1, mode: '' };
    // round(who, t): out of the snow behind, up to the hands, then round and round the body, rising and sinking
    const round = (who, t, r = 0.8) => { const k = Math.min(1, t / 1.5), e = k * k * (3 - 2 * k), an = who.yaw + Math.PI + t * 2.5, rr = r + (1 - e) * 2.2; return V(who.pos.x + Math.sin(an) * rr, who.pos.y + 0.1 + e * (1.0 + 0.28 * Math.sin(t * 2.1)), who.pos.z + Math.cos(an) * rr); };
    const hands = (who, t) => { if (!who.char.pose || who.char.pose.kind !== 'sweep') who.char.pose = { kind: 'sweep', k: 0, dur: 2.5, hold: true, turns: 1 }; who.char.pose.k = (t * 2.5 / (Math.PI * 2)) % 1 * 0.8 + 0.17; };
    c.onUpdate = (dt) => {
      if (Na && T.a >= 0) { T.a += dt; hands(Na, T.a); R1.lead(round(Na, T.a), dt); }
      if (T.b >= 0) { T.b += dt;
        if (T.mode === 'try') { hero.char.pose = { kind: 'lift', k: Math.min(0.9, T.b / 1.6), dur: 9, hold: true }; const f = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw)), k = Math.min(1, T.b / 1.6), j = 0.1 + 0.16 * k; R2.lead(hero.pos.clone().addScaledVector(f, 0.75).add(V(Math.sin(T.b * 9) * j, 0.1 + 1.25 * k + Math.sin(T.b * 13) * j * 0.6, Math.cos(T.b * 11) * j)), dt); }
        else if (T.mode === 'round') { hands(hero, T.b); R2.lead(round(hero, T.b, 0.72), dt); } }
    };
    const mid = Na ? p.clone().lerp(Na.pos, 0.5) : p.clone(), wide = () => c.shot(mid.clone().add(V(-1.2, 1.9, 5.2)), mid.clone().setY(mid.y + 0.95), { to: mid.clone().add(V(0.6, 1.5, 4.4)), dur: 8, fov: 46 });
    if (Na) { wide(); T.a = 0; g.audio.play('waterStream', Na.pos); await c.wait(2.6); c.shot(c.rel(Na, 0.5, 1.5, 2.5), Na.pos.clone().setY(Na.pos.y + 1.15), { dur: 6, fov: 40 }); await c.wait(2.6); }
    // now he tries: it comes up trembling - and falls apart all over his friend
    c.shot(c.rel(hero, 0.9, 1.15, 2.6), hero.pos.clone().setY(hero.pos.y + 0.95), { to: c.rel(hero, 0.6, 1.1, 2.1), dur: 5, fov: 42 });
    hero.char.eyesClosed = 1; await c.wait(1.1); hero.char.eyesClosed = 0; T.mode = 'try'; T.b = 0; g.audio.play('waterSoft', p); await c.wait(2.1);
    T.b = -1; const wet = N2 && !N2.offstage ? N2 : null; R2.letGo(wet ? wet.pos.clone().sub(hero.pos).setY(0).multiplyScalar(1.6).setY(3) : null); hero.char.pose = null; hero.char.browUp = 1; g.audio.play('splash', p);
    if (wet) { await c.wait(0.45); c.shot(c.rel(wet, 0.3, 1.45, 1.9), c.head(wet), { dur: 3, fov: 38 }); const h = wet.char.headPos.clone(); g.magic.splash?.(h, 0.7); wet.char.flinch?.(h.clone().sub(hero.pos).setY(0).normalize(), 0.4); wet.char.browUp = 1; g.audio.play('splash', wet.pos, 0.6); await c.wait(1.5); wet.char.browUp = 0; } else await c.wait(0.8);
    // again, softer this time - and the water follows his hands
    hero.char.browUp = 0; c.orbit(p.clone().setY(p.y + 0.95), 2.9, 0.35, hero.yaw - 0.75, 0.8, { dur: 8, fov: 46 }); T.mode = 'round'; T.b = 0; g.audio.play('waterStream', p); await c.wait(3.6);
    c.shot(c.rel(hero, 0.3, 1.0, 1.5), c.head(hero), { fov: 34, to: c.rel(hero, 0.2, 0.95, 1.1), dur: 6 });
    hero.char.eyesClosed = 0; g.audio.play('waterStream', p); c.flash(0.25);
    g.learnFrom?.('water');
    hero.char.setTattooGlow?.(0.3);
    await c.say(hero, 'It moved… the water moved with me. Like it was waiting.', 'זה זז… המים זזו איתי. כאילו הם חיכו.', { face: 'surprised' });
    hero.char.setTattooGlow?.(0);
    // side by side, the same movement, two ribbons of water
    if (Na) { wide(); await c.wait(3); T.a = -1; const d = V(0, 1.5, -6); R1.letGo(d); R2.letGo(d); T.b = -1; for (const n of [Na, hero]) n.char.pose = { kind: 'push', k: 0, dur: 0.6 }; g.audio.play('splash', p); await c.wait(0.7); } else R2.letGo();
    c.onUpdate = null; hero.char.pose = null; R1.remove(); R2.remove();
    if (Na) { Na.char.pose = null; c.closeUp(Na); await c.say(Na, 'It was. Now, the ice pillars. Strike them with water, and only with water. Six good hits.', 'הם חיכו. עכשיו, עמודי הקרח. תכה בהם במים, ורק במים. שש פגיעות טובות.'); }
    c.after(() => g.hud.banner('המים התעוררו!', 'ארין יכול עכשיו להשתמש במים — החלף/י יסוד והכה/י בעמודי הקרח', 5));
  },
  async nextDay(c, g) {
    await c.fade(1, 1.2);
    g.sky.time = 8.2; g.sky.envTimer = 0; g.sky.setWeather('clear'); g.sky.weatherTimer = 400;
    g.saga.ch4.clearIce();
    await c.card('', pick(['למחרת, ברחבת האימונים', 'יום חדש באיסקרה']), '', 2.4);
  },
  // night: a black skiff with no lanterns slides into the harbour
  async kaelanSneak(c, g, saga) {
    await c.fade(1, 1.2);
    saga.ch4.night();
    c.mood('mystery');
    const kp = await saga.ch4.prince();
    await c.card('', 'באותו לילה', '', 2.2);
    const q = ground(g, C4.quay);
    c.shot(q.clone().add(V(-30, 12, -40)), q.clone().setY(q.y + 1), { to: q.clone().add(V(-16, 6, -22)), dur: 9, fov: 44 });
    await c.fade(0, 1.4);
    await c.wait(1.4);
    if (kp) { c.shot(c.rel(kp, 0.7, 1.75, 2.6), c.head(kp), { dur: 5, fov: 38, to: c.rel(kp, 0.5, 1.7, 2.0) }); await c.say(kp, 'The Avatar sleeps in the Chief\'s palace, and the guards are watching the sea. Nobody watches the canals.', 'האווטאר ישן בארמון של הצ׳יף, והשומרים מסתכלים על הים. אף אחד לא שומר על התעלות.'); }
    await c.fade(1, 0.8);
    const hero = g.player, P = ground(g, C4.chief).add(V(-6, 0, 10));
    if (hero.mount) hero.mount.dismount(true);
    hero.place(P.x, P.z, Math.PI);
    await c.fade(0, 0.8);
    c.closeUp(hero);
    await c.say(hero, 'Did you see that? A boat with no lanterns, by the western quay…', 'ראיתם את זה? סירה בלי פנסים, ליד הרציף המערבי…', { face: 'concern' });
  },
  // the prince on the quay: he tries, he fails, he runs, and he leaves a warning
  async kaelanFace(c, g, saga) {
    const hero = g.player, M = g.companion, kp = await saga.ch4.prince(), q = ground(g, C4.quay);
    c.mood('tension');
    if (!kp) return;
    const toH = hero.pos.clone().sub(kp.pos).setY(0).normalize(); kp.yaw = Math.atan2(toH.x, toH.z);
    hero.yaw = kp.yaw + Math.PI;
    { const sd = V(toH.z, 0, -toH.x); [[g.companion, 1.4], [g.companion2, -1.4]].forEach(([n, k]) => { if (!n) return; n.leave?.(); n.placeAt(hero.pos.clone().addScaledVector(toH, 2.6).addScaledVector(sd, k), kp.yaw + Math.PI); }); }
    c.after(() => { g.companion?.join?.(); g.companion2?.join?.(); });
    c.closeUp(kp, hero);
    await c.say(kp, 'Avatar. You saved me the trouble of climbing into the palace.', 'אווטאר. חסכת לי את הטיפוס לתוך הארמון.');
    c.closeUp(hero, kp);
    await c.say(hero, 'You are the prince from the ship. Why are you chasing me? I have never done anything to you!', 'אתה הנסיך מהספינה. למה אתה רודף אחריי? מעולם לא עשיתי לך כלום!');
    c.closeUp(kp, hero);
    await c.say(kp, 'You exist. That is enough. Without you, I can never go home.', 'אתה קיים. זה מספיק. בלעדייך, אני לא יכול לחזור הביתה אף פעם.', { face: 'concern' });
    kp.char.pose = { kind: 'point', k: 0, dur: 0.4, aim: toH.clone() };
    const from = kp.pos.clone().setY(kp.pos.y + 1.3);
    c.shot(kp.pos.clone().addScaledVector(toH, -3).add(V(2.4, 1.6, 0)), hero.pos.clone().setY(hero.pos.y + 1), { dur: 3, fov: 44 });
    g.audio.play('fireCast', from);
    fireBolt(g, from, hero.pos.clone().setY(hero.pos.y + 1).sub(from).normalize(), 0, null, 26, { life: 1, big: true });
    await c.wait(0.4);
    g.particles.emit({ pos: hero.pos.clone().setY(hero.pos.y + 1).addScaledVector(toH, 1.4), count: 80, radius: 1.2, radial: 4, life: [0.5, 1.1], size: [0.1, 0.5], color: 0xbfe6ff, alpha: [0.9, 0], sprite: 'glow', add: true, drag: 1 });
    g.audio.play('ice', hero.pos); c.shake(0.3);
    if (M) { c.closeUp(M); await c.say(M, 'Not tonight, fire boy!', 'לא הלילה, ילד אש!', { anim: null }); }
    g.audio.play('waterCast', kp.pos); g.particles.emit({ pos: kp.pos.clone().setY(kp.pos.y + 1), count: 90, radius: 1, radial: 6, life: [0.5, 1.2], size: [0.2, 0.9], color: 0x7fc4ff, alpha: [0.8, 0], sprite: 'dust', drag: 1 });
    c.shot(q.clone().add(V(-12, 4, 8)), kp.pos.clone().setY(kp.pos.y + 1), { dur: 4, fov: 46 });
    kp.char.pose = null; await c.wait(0.6);
    await c.say(kp, 'Enjoy your lessons, Avatar. Admiral Kaydrin\'s iron fleet arrives at dawn. And the admiral will not ask nicely, like me.', 'תהנה מהשיעורים, אווטאר. צי הברזל של האדמירל קיידרין מגיע עם שחר. והאדמירל לא יבקש יפה, כמוני.');
    // he leaps into the skiff and is gone into the dark
    const sk = saga.ch4.skiff; let t = 0; const k0 = kp.pos.clone();
    c.onUpdate = (dt) => { t += dt; if (t < 0.7) { const k = t / 0.7; kp.pos.lerpVectors(k0, sk.position.clone().setY(sk.position.y + 0.4), k); kp.pos.y += Math.sin(k * Math.PI) * 1.6; } else { sk.position.z -= dt * 7; kp.pos.copy(sk.position).setY(sk.position.y + 0.4); } };
    await c.wait(3.4);
    c.onUpdate = null; saga.ch4.dropPrince();
    c.closeUp(hero);
    await c.say(hero, 'A whole fleet… I have to warn the Chief. Now!', 'צי שלם… אני חייב להזהיר את הצ׳יף. עכשיו!', { face: 'concern' });
  },
  // dawn: three iron ships in the fog
  async fleet(c, g, saga) {
    await c.fade(1, 1);
    g.sky.time = 6.3; g.sky.envTimer = 0; g.sky.setWeather('fog'); g.sky.weatherTimer = 99999;
    c.mood('battle');
    const ships = saga.ch4.ships(), h = ground(g, C4.harbor);
    await c.card('', 'עם שחר', '', 2);
    c.shot(h.clone().add(V(-40, 8, 30)), ships[2].position.clone().setY(8), { to: h.clone().add(V(-30, 14, 10)), dur: 10, fov: 40 });
    await c.fade(0, 1.4);
    g.audio.play('gong', h); await c.wait(1.6); g.audio.play('gong', h);
    await c.narrate('Out of the fog came the iron ships of the Fire Nation, black smoke in the white air, and the sea itself seemed to hold its breath.', 'מתוך הערפל הגיחו ספינות הברזל של אומת האש, עשן שחור באוויר הלבן, ונדמה היה שהים עצמו עוצר את נשימתו.');
    for (let i = 0; i < 3; i++) { const s = ships[i], from = s.position.clone().add(V(0, 9, 14)); fireBolt(g, from, h.clone().setY(h.y + 2).add(V(rand(-14, 14), 0, rand(-6, 6))).sub(from).normalize(), 0, null, 40, { life: 6, big: true }); await c.wait(0.5); }
    c.shake(0.5);
    const Ch = g.npcById.chief;
    // the Avatar and his friends on the harbour wall, facing the sea
    { const hero = g.player, P = ground(g, C4.harbor).add(V(0, 0, 16)); if (hero.mount) hero.mount.dismount(true); hero.place(P.x, P.z, Math.PI);
      for (const [n, k] of [[g.companion, 1.6], [g.companion2, -1.6]]) n?.placeAt(P.clone().add(V(k, 0, 1.8)), Math.PI);
      const Ch0 = g.npcById.chief; Ch0?.placeAt(P.clone().add(V(-4, 0, 4)), Math.PI); }
    if (Ch) { c.closeUp(Ch); await c.say(Ch, 'Wielders of Iskarra! Hold the quays! Not one of them sets foot in our city!', 'כשפי איסקרה! להחזיק את הרציפים! אף אחד מהם לא דורך בעיר שלנו!', { anim: null }); }
  },
  // the admiral comes ashore himself
  async admiral(c, g, saga) {
    const ad = await saga.ch4.spawnAdmiral(true);
    if (!ad) return;
    c.mood('battle');
    c.shot(ad.pos.clone().add(V(-5, 2.6, 6)), ad.pos.clone().setY(ad.pos.y + 1.6), { to: ad.pos.clone().add(V(-3.4, 1.9, 4)), dur: 5, fov: 40 });
    await c.wait(0.8);
    if (g.flag('c4Siege')) { c.closeUp(g.player); await c.say(g.player, 'You killed the Tide Fish. With your own hands.', 'אתה הרגת את דג הגאות. בידיים שלך.', { anim: null, face: 'angry' }); c.shot(ad.pos.clone().add(V(-5, 2.6, 6)), ad.pos.clone().setY(ad.pos.y + 1.6), { to: ad.pos.clone().add(V(-3.4, 1.9, 4)), dur: 5, fov: 40 });
      await c.say(ADMIRAL, 'And you sank my fleet. Small, for a boy who does that. I expected something taller.', 'ואתה הטבעת לי את הצי. קטן, בשביל ילד שעושה דבר כזה. ציפיתי למשהו יותר גבוה.'); }
    else await c.say(ADMIRAL, 'So this is the boy who sank a mountain of my soldiers. Small. I expected something taller.', 'אז זה הילד שהעיף הר של חיילים שלי. קטן. ציפיתי למשהו יותר גבוה.');

    await c.say(ADMIRAL, 'Iskarra will burn by noon, Avatar. And you will watch it in chains.', 'איסקרה תבער עד הצהריים, אווטאר. ואתה תצפה בזה באזיקים.');
    c.after(() => { ad.passive = false; ad.aggro = true; });
  },
  // beaten: the admiral's fire throws Arin down and he cannot get up. The world goes quiet - and the power wakes in him,
  // slowly, by itself: the eyes, the arrows, the light running through his body, the wind; then he stands in the Avatar
  // State and the fight is his to play
  async defeatAwaken(c, g, saga) {
    const hero = g.player, A = g.avatar, ad = g.enemies.find((e) => e.alive && e.tag === 'admiral'), R = g.companion?.inParty ? g.companion : null, T = g.companion2?.inParty ? g.companion2 : null;
    const foes = g.enemies.filter((e) => e.alive); for (const e of foes) { e.passive = true; e.aggro = false; e.state = 'idle'; e.vel?.set(0, 0, 0); }
    for (const b of g.enemyProj) b.alive = false;
    if (hero.mount) hero.mount.dismount(true);
    hero.hp = hero.maxHp * 0.4; hero.scripted = true; hero.vel.set(0, 0, 0); hero.lastHurt = 99;   // (no red blood haze over the whole scene)
    const HR = hero.char.root; HR.rotation.order = 'YXZ';
    if (ad) hero.yaw = Math.atan2(ad.pos.x - hero.pos.x, ad.pos.z - hero.pos.z);
    const fw = V(Math.sin(hero.yaw), 0, Math.cos(hero.yaw)), sd = V(fw.z, 0, -fw.x);
    // down: he falls to his knees, head bowed, eyes shut
    c.mood('sad'); hero.char.play('crouch', 0.25); hero.char.eyesClosed = 1; hero.char.browUp = 1;
    let bow = 0, rise = 0, lev = 0; const gy = hero.pos.y;
    c.onUpdate = (dt) => { bow = Math.min(1, bow + dt * 2.5); hero.pos.y = gy + lev; if (hero.hp < hero.maxHp * 0.4) hero.hp = hero.maxHp * 0.4; };
    g.particles.emit({ pos: hero.pos.clone().setY(gy + 0.2), count: 30, radius: 0.6, radial: 3, life: [0.6, 1.2], size: [0.5, 1.4], color: 0x8a8a8a, alpha: [0.4, 0], sprite: 'dust', drag: 2 });
    c.shot(hero.pos.clone().addScaledVector(fw, 6).addScaledVector(sd, 4).setY(gy + 2.6), hero.pos.clone().setY(gy + 0.8), { to: hero.pos.clone().addScaledVector(fw, 4.2).addScaledVector(sd, 2.6).setY(gy + 1.8), dur: 7, fov: 46 });
    c.shake(0.4); g.audio.play('stomp', hero.pos);
    await c.wait(1.4);
    if (ad) { c.shot(c.rel(ad, -0.6, 1.7, 2.6), c.head(ad), { fov: 38, dur: 5, to: c.rel(ad, -0.4, 1.6, 2.0) });
      await c.say(ADMIRAL, 'On your knees. That is where an Avatar belongs.', 'על הברכיים. שם המקום של אווטאר.', { anim: null }); }
    if (R) { c.shot(c.rel(R, 0.6, 1.55, 2.6), c.head(R), { fov: 38, dur: 4 }); await c.say(R, 'Arin! Get up! Please, get up!', 'ארין! קום! בבקשה, קום!', { face: 'concern', anim: null }); }
    // the quiet: the sound falls away, the camera comes slowly in to him
    g.audio._tone?.({ type: 'sine', f: 55, dur: 9, vol: 0.14, attack: 2 });
    c.shot(hero.pos.clone().addScaledVector(fw, 3.2).addScaledVector(sd, 1.4).setY(gy + 1.3), hero.char.headPos.clone(), { to: hero.pos.clone().addScaledVector(fw, 1.5).addScaledVector(sd, 0.5).setY(gy + 1.05), lookTo: hero.char.headPos.clone().setY(hero.char.headPos.y - 0.05), dur: 9, fov: 38 });
    await c.narrate('Everything went quiet. And deep inside him, something very old opened its eyes.', 'הכול נעשה שקט. ועמוק בתוכו, משהו עתיק מאוד פקח את עיניו.');
    // the energy gathers: motes of blue light drifting in to him from all around
    let mk = 0; const base = c.onUpdate;
    c.onUpdate = (dt) => { base(dt); mk = Math.min(1, mk + dt * 0.25);
      if (Math.random() < 0.8 * mk) { const a = Math.random() * 6.28, r = 3 + Math.random() * 3; g.particles.emit({ pos: hero.pos.clone().add(V(Math.cos(a) * r, 0.3 + Math.random() * 2, Math.sin(a) * r)), count: 1, vel: V(-Math.cos(a) * r * 0.5, 0.4, -Math.sin(a) * r * 0.5), life: [1.6, 2.2], size: [0.06, 0.02], color: 0x9fdcff, intensity: 2.5, alpha: [0, 1], sprite: 'glow', add: true, drag: 0.2 }); } };
    await c.wait(2.2);
    // it wakes: the arrows on his head and arms light up, the light spreads through him, the wind rises - his eyes still shut
    hero.char.browUp = 0; hero.char.browDown = 1;
    { const f = fw.clone(); c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: f.clone().multiplyScalar(1.05).setY(1.05 + lev), dur: 30, fov: 34 }); c.shotK.look = V(0, -0.05, 0); }
    if (A) A.wake(6, true); else g.audio.play('avatarOn', hero.pos);
    { const b2 = c.onUpdate; c.onUpdate = (dt) => { b2(dt); hero.char.eyesClosed = 1;
        if (Math.random() < 0.6) g.particles.emit({ pos: hero.pos.clone().setY(gy + 0.2), count: 2, radius: 1.2 + 1.8 * mk, vel: V(0, 2.5, 0), life: [0.6, 1.1], size: [0.05, 0.6], color: 0xeef6ff, alpha: [0.5, 0], sprite: 'streak', swirl: 8, swirlC: hero.pos.clone(), drag: 0.3 }); }; }
    await c.wait(2.6);
    // he lifts his head; the camera on his face
    { const b3 = c.onUpdate; let rk = 0; c.onUpdate = (dt) => { b3(dt); rk = Math.min(1, rk + dt * 0.8); rise = rk; }; }
    { const hy = hero.char.headPos.y - hero.pos.y; c.shot(hero.pos.clone(), hero.pos.clone(), { follow: hero, off: fw.clone().multiplyScalar(1.0).setY(hy + 0.02), dur: 30, fov: 32 }); c.shotK.look = V(0, hy - 0.02, 0); c.shotK.look = V(0, 0, 0); }
    await c.wait(2.6);
    // the eyes open - and they are the Avatar's
    { const b4 = c.onUpdate; c.onUpdate = (dt) => { b4(dt); hero.char.eyesClosed = 0; }; } hero.char.eyesClosed = 0; c.flash(0.3); g.audio.play('airBlast', hero.pos);
    await c.wait(1.6);
    // he rises to his feet, lifted a little off the ground by the wind - and the power breaks out of him
    hero.char.play(null, 0.4); hero.char.pose = { kind: 'spread', k: 0, dur: 0.8, hold: true };
    { const b5 = c.onUpdate; c.onUpdate = (dt) => { b5(dt); lev = Math.min(0.6, lev + dt * 0.5); if (A && !A.active && !A.waking && !A._closing) A.begin(); if (A) A.charge = 100; }; }
    c.shot(hero.pos.clone().addScaledVector(fw, 6.5).addScaledVector(sd, -3).setY(gy + 1.2), hero.pos.clone().setY(gy + 1.6), { to: hero.pos.clone().addScaledVector(fw, 8).addScaledVector(sd, -4).setY(gy + 2), dur: 4, fov: 50 });
    await c.wait(1.4);
    c.flash(0.8); c.shake(0.9); g.audio.play('avatarOn', hero.pos); g.audio.play('thunder');
    const at = hero.pos.clone().setY(gy + 1);
    g.particles.emit({ pos: at, count: 140, radius: 0.5, radial: 16, life: [0.5, 1.1], size: [0.4, 0.05], color: 0xbfe8ff, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, drag: 1.5 });
    g.particles.emit({ pos: hero.pos.clone().setY(gy + 0.2), count: 40, radius: 1, radial: 12, life: [0.8, 1.6], size: [1, 3.5], color: 0xdfe8f0, alpha: [0.5, 0], sprite: 'smoke', drag: 1.6 });
    for (const e of foes) if (e.alive && e.pos.distanceTo(hero.pos) < 18) { const d = e.pos.clone().sub(hero.pos).setY(0).normalize(); e.hit?.(e.tag === 'admiral' ? 0 : 40, 'air', d, 12, null, { quiet: true }); }
    await c.wait(1.6);
    if (ad) { c.closeUp(ad, null, 1); await c.say(ADMIRAL, 'What… what is this?!', 'מה… מה זה?!', { face: 'surprised', anim: null }); }
    if (T) { c.closeUp(T); await c.say(T, 'Oh, he is UP. He is very, very up!', 'אוי, הוא קם. הוא מאוד, מאוד קם!', { face: 'surprised', anim: null }); }
    c.after(() => {
      c.onUpdate = null; HR.rotation.x = 0; hero.pos.y = gy; hero.scripted = false; hero.char.pose = null; hero.char.browDown = 0; hero.char.eyesClosed = 0;
      hero.hp = hero.maxHp; hero.energy = hero.maxEnergy; hero.dead = false;
      if (A) { if (!A.active) A.begin(); A.charge = 100; A.cool = 0; }
      g.flag('c4Awoke', 1); saga.ch4.duelT = 0;
      for (const e of g.enemies) if (e.alive) { e.passive = false; if (e.tag === 'admiral') { e.armor = 1.7; if (e.o) e.o.dmg = 13; e.aggro = true; e.state = 'hunt'; } }
      g.hud?.banner('מצב האווטאר', 'עכשיו — הבס/י את האדמירל!'); g.save?.auto();
    });
  },
  // the admiral falls: Arin lifts the harbour into one great wave and the fleet runs
  async wave(c, g, saga) {
    const hero = g.player, h = ground(g, C4.harbor), ships = saga.ch4.ships();
    saga.ch4.clearFoes();
    c.mood('epic');
    if (hero.mount) hero.mount.dismount(true);
    const stand = ground(g, at(55, -222)); hero.place(stand.x, stand.z, Math.PI);
    if (g.flag('c4Siege')) {   // (the giant's wave already broke the fleet: no second wave, no glow - the admiral down, the rest of them run)
      if (g.avatar?.active) g.avatar.end?.(); saga.avatarQuiet?.();
      const sh = ships[0]?.position || V(O.x + 40, 0, O.z - 330);
      c.shot(h.clone().add(V(-7, 9, 13)), sh.clone().setY(6), { to: h.clone().add(V(-9, 11, 16)), dur: 6, fov: 55 });
      await c.wait(3.5); saga.ch4.dropShips();
      g.sky.setWeather('clear'); g.sky.weatherTimer = 400; g.sky.time = 8; g.sky.envTimer = 0;
      await c.fade(1, 1);
      const P = ground(g, C4.chief); hero.place(P.x - 3, P.z + 6, Math.PI); g.npcById.chief?.placeAt(P, 0); g.npcById.nala?.placeAt(P.clone().add(V(3, 0, 2)), -0.6);
      c.shot(c.rel(hero, -2.5, 2.2, 5.5), c.head(hero), { fov: 50, to: c.rel(hero, -2, 2.0, 4.6), dur: 7 });
      await c.fade(0, 1);
      // the people of Iskarra on the quays: they cheer him
      g.audio.cheer?.(5); g.hud?.subtitle?.('People of Iskarra', 'Avatar! Avatar!', 'אווטאר! אווטאר!', 2.6); await c.wait(2.8);
      await c.narrate('The last iron ships fled into the fog. In Iskarra, for the first time in a hundred years, the people sang on the walls.', 'ספינות הברזל האחרונות ברחו אל הערפל. באיסקרה, בפעם הראשונה מזה מאה שנה, האנשים שרו על החומות.');
      c.mood('hope'); return;
    }
    c.shot(c.rel(hero, 0.6, 1.2, 2.4), c.head(hero), { fov: 36, to: c.rel(hero, 0.4, 1.1, 1.7), dur: 5 });
    await c.say(hero, 'You came to burn a city of water. Then let the water answer.', 'באתם לשרוף עיר של מים. אז שהמים יענו.', { anim: null });
    hero.char.pose = { kind: 'raise', k: 0, dur: 1.2, hold: true };
    hero.char.setTattooGlow?.(0.5);
    // the wall of water
    const W = new THREE.Mesh(new THREE.BoxGeometry(420, 1, 10, 1, 1, 1), new THREE.MeshStandardMaterial({ color: 0x2f86c8, roughness: 0.1, metalness: 0.1, transparent: true, opacity: 0.88, emissive: 0x16486e }));
    const z0 = O.z - 300; W.position.set(O.x + 40, 0, z0); W.scale.y = 0.1; g.scene.add(W);
    const foam = new THREE.Mesh(new THREE.BoxGeometry(424, 1.6, 12), new THREE.MeshStandardMaterial({ color: 0xf4fbff, emissive: 0x8fb8d8, roughness: 0.9, transparent: true, opacity: 0.95 })); g.scene.add(foam);
    const sp0 = ships.map((s) => s.position.clone());
    const t0 = performance.now(); let t = 0;
    c.shot(h.clone().add(V(-7, 9, 13)), V(O.x + 40, 10, O.z - 330), { to: h.clone().add(V(-9, 13, 17)), lookTo: V(O.x + 30, 16, O.z - 420), dur: 12, fov: 60 });
    c.onUpdate = (dt) => {
      t = (performance.now() - t0) / 1000; const up = Math.min(1, t / 2.5), go = Math.max(0, t - 2.2);   // (real time: the wave keeps step with the scene)
      W.scale.y = 1 + up * 26; W.position.y = W.scale.y / 2 - 4; W.position.z = z0 - go * go * 4.5; foam.position.set(W.position.x, W.position.y + W.scale.y / 2 + 0.3, W.position.z + 0.5); foam.scale.y = 0.4 + 0.6 * up;
      if (Math.random() < 0.9) g.particles.emit({ pos: V(O.x + 40 + rand(-200, 200), W.scale.y - 3, W.position.z + rand(-4, 4)), count: 6, radius: 3, vel: V(0, 4, -6), life: [0.8, 1.6], size: [1, 3], color: 0xf2f8ff, alpha: [0.8, 0], sprite: 'dust', drag: 0.6 });
      ships.forEach((s, i) => { const front = W.position.z - 14; if (front < sp0[i].z) { s.position.z = front; s.rotation.x = Math.min(0.3, (sp0[i].z - front) * 0.01); s.position.y = sp0[i].y + Math.min(8, (sp0[i].z - front) * 0.1); } });
      if (t > 1 && t < 4) c.shake(0.25);
    };
    g.audio.play('waterStream', h); await c.wait(1.2); g.audio.play('splash', h); await c.wait(2.4); g.audio.play('splash', h);
    await c.wait(4.4);
    c.onUpdate = null; W.removeFromParent(); W.geometry.dispose(); foam.removeFromParent(); foam.geometry.dispose();
    hero.char.pose = null; hero.char.setTattooGlow?.(0);
    saga.ch4.dropShips();
    g.sky.setWeather('clear'); g.sky.weatherTimer = 400; g.sky.time = 8; g.sky.envTimer = 0;
    await c.fade(1, 1);
    const P = ground(g, C4.chief); hero.place(P.x - 3, P.z + 6, Math.PI); g.npcById.chief?.placeAt(P, 0); g.npcById.nala?.placeAt(P.clone().add(V(3, 0, 2)), -0.6);
    await c.fade(0, 1);
    await c.narrate('The wave carried the iron ships far beyond the fog. In Iskarra, for the first time in a hundred years, the people sang on the walls.', 'הגל נשא את ספינות הברזל הרחק אל מעבר לערפל. באיסקרה, בפעם הראשונה מזה מאה שנה, האנשים שרו על החומות.');
    c.mood('hope');
  },
};

// the city burns: the sacred fish, "there is no hope" - "there is hope", and the giant of water (siege.js)
CH4_SCENES.siege = (c, g, saga) => siegeScene(c, g, saga);
CH4_SCENES.siegeOpen = (c, g, saga) => siegeOpenScene(c, g, saga);
CH4_SCENES.siegeEnd = (c, g, saga) => siegeEndScene(c, g, saga);

CH4_SCENES.ch4End = async (c, g) => {
  c.mood('hope');
  const ctr = ground(g, at(0, -100));
  c.shot(ctr.clone().add(V(-120, 50, 140)), ctr.clone().setY(ctr.y + 12), { to: ctr.clone().add(V(-200, 90, 220)), dur: 12, fov: 50 });
  await c.narrate('Far out at sea, on a black skiff, a prince watched the iron ships limp home, and understood that the boy he hunted was no longer a boy.', 'רחוק בלב הים, על סירה שחורה, נסיך צפה בספינות הברזל צולעות הביתה, והבין שהילד שהוא צד כבר לא ילד.');
  await c.fade(1, 1.2);
  await c.card('סוף פרק 4', 'המים נשמעו לאווטאר', 'עכשיו ארין יודע אוויר ומים', 5);
  c.after(() => g.save.auto());
};

// ---------------- the chapter's helper ----------------
export class Ch4 {
  constructor(game, saga) { this.game = game; this.saga = saga; this.iceT = []; this.actors = []; this.fleetShips = null; this.boltT = 3; this.spawning = false; this.kaelan = null; this.skiff = null; this.siegePlay = new SiegePlay(game); }
  // the Chief before his palace, Nala on the training plaza
  place() {
    const g = this.game, put = (id, p, yaw) => { const n = g.npcById[id]; if (!n) return; n.placeAt(p, yaw); n.home = n.pos.clone(); n.o.x = p.x; n.o.z = p.z; n.o.yaw = yaw; n.o.stay = true; };
    put('chief', C4.chief, 0); put('nala', C4.nala, Math.PI);
  }
  // the end of Chapter Three leads here (also for saves that finished it before this chapter existed)
  toCh4() {
    const g = this.game; if (g.chapters.index !== 2) return;
    g.chapters.complete(2); g.chapters.set(3); this.place();
    g.saga.scene('northCall').then(() => { if (!g.quests.started('c4_north')) g.quests.start('c4_north'); });
  }
  resume() {
    const g = this.game, Q = g.quests;
    if (!Q.started('c4_north')) Q.start('c4_north');
    else if (Q.done('c4_north') && !Q.started('c4_chief')) Q.start('c4_chief');
    else if (Q.done('c4_chief') && !Q.started('c4_l1')) Q.start('c4_l1');
    else if (Q.done('c4_l1') && !Q.started('c4_l2')) Q.start('c4_l2');
    else if (Q.done('c4_l2') && !Q.started('c4_spy')) g.saga.scene('kaelanSneak').then(() => { if (!Q.started('c4_spy')) Q.start('c4_spy'); });
    else if (Q.done('c4_spy') && !Q.started('c4_harbor')) g.saga.scene('fleet').then(() => { if (!Q.started('c4_harbor')) Q.start('c4_harbor'); });
    else if (Q.done('c4_harbor') && !g.flag('ch4Done')) this.finale();
  }
  respawn() { return ground(this.game, C4.chief).add(V(-4, 1, 10)); }
  night() { const g = this.game; g.sky.time = 22.5; g.sky.envTimer = 0; g.sky.setWeather('clear'); g.sky.weatherTimer = 99999; }

  // ---- the ice pillars of the first lesson ----
  ice() {
    const g = this.game; if (this.iceT.length) return;
    const mat = new THREE.MeshStandardMaterial({ color: 0xbfe6ff, roughness: 0.08, metalness: 0.05, transparent: true, opacity: 0.85, emissive: 0x16384e });
    for (let i = 0; i < 4; i++) {
      const p = ground(g, at(21 + i * 6, 17 - (i % 2) * 2)), grp = new THREE.Group();
      const m = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.6, 2.2, 7), mat); m.position.y = 1.1; m.castShadow = true; grp.add(m);
      const tip = new THREE.Mesh(new THREE.ConeGeometry(0.45, 0.7, 7), mat); tip.position.y = 2.55; grp.add(tip);
      // the pieces it breaks into: they stand inside the pillar from the start (nothing new is made in the middle of the play)
      const bits = []; for (let b = 0; b < 9; b++) { const sz = 0.2 + Math.random() * 0.24, q = new THREE.Mesh(this._bitG ||= new THREE.IcosahedronGeometry(1, 0), mat); q.scale.set(sz, sz * (0.8 + Math.random() * 0.8), sz * 0.8); q.position.set((Math.random() - 0.5) * 0.5, 0.3 + b * 0.27, (Math.random() - 0.5) * 0.5); q.visible = false; q.castShadow = true; grp.add(q); bits.push({ m: q, v: new THREE.Vector3(), w: new THREE.Vector3(), on: false, rest: false }); }
      grp.position.copy(p); g.scene.add(grp);
      const t = { grp, pos: p.clone().setY(p.y + 1.4), center: p.clone().setY(p.y + 1.4), radius: 0.9, cd: 0, wob: 0, n: 0, bits,
        hit: (d, el, dir, k, src) => {
          if (!src?.isPlayer || t.cd > 0) return; t.cd = 0.25; t.wob = 1;
          g.particles.emit({ pos: t.center, count: 24, radius: 0.6, radial: 3, life: [0.4, 0.9], size: [0.06, 0.2], color: 0xe8f6ff, alpha: [1, 0], sprite: 'spark', add: true });
          g.audio.play(el === 'water' ? 'ice' : 'nope', t.pos);
          if (el === 'water') { g.quests.event('hits', { el }); g.progress.addXP?.('water', 3);
            // the first blow knocks its point off, the second breaks it to pieces that fly away from the blow
            const D = (dir?.clone?.() || t.pos.clone().sub(g.player.pos)).setY(0).normalize(), fly = (b, k2) => { b.on = true; b.m.visible = true; b.v.copy(D).multiplyScalar((2.2 + Math.random() * 3.2) * k2).add(V((Math.random() - 0.5) * 2.4, 2 + Math.random() * 3.2, (Math.random() - 0.5) * 2.4)); b.w.set(Math.random() * 9 - 4.5, Math.random() * 9 - 4.5, Math.random() * 9 - 4.5); };
            t.n++; g.particles.emit({ pos: t.center, count: 26, radius: 0.4, vel: D.clone().multiplyScalar(2.5).setY(2), velSpread: 2.6, life: [0.5, 0.9], size: [0.12, 0.05], color: 0xd8f0ff, alpha: [0.95, 0.2], sprite: 'drop', gravity: 10, exact: true });
            if (t.n === 1) { tip.visible = false; for (const b of bits.slice(6)) { b.m.position.y = 2.2 + Math.random() * 0.4; fly(b, 0.8); } }
            else if (t.n === 2) { m.visible = false; tip.visible = false; for (const b of bits.slice(0, 6)) fly(b, 1); t.radius = 0.01; t.broken = true; g.magic.shake?.(0.25, t.pos); g.audio.play('shatter', t.pos);
              g.particles.emit({ pos: t.pos.clone().setY(p.y + 0.8), count: 14, radius: 0.5, radial: 2.4, life: [0.7, 1.3], size: [0.5, 2], color: 0xf2f9ff, alpha: [0.4, 0], sprite: 'smoke', drag: 1.6 }); } }
          else if (!this._hint) { this._hint = true; g.hud.toast('רק מים! החלף/י ליסוד המים'); }
        } };
      this.iceT.push(t);
    }
  }
  iceMarker() { return (this.iceT.find((t) => !t.broken) || this.iceT[0])?.center || ground(this.game, C4.train, 1); }
  clearIce() { for (const t of this.iceT) t.grp.removeFromParent(); this.iceT = []; }
  targets() { return this.iceT.filter((t) => !t.broken); }

  // ---- the prince and his skiff ----
  async prince() {
    if (this.kaelan) return this.kaelan;
    const g = this.game, q = ground(g, C4.quay);
    try {
      const cast = await SCENES.makeShipCast.call(g.saga);
      const [kp, ub] = cast; ub.char.removeFrom(g.scene); try { ub.char.dispose(); } catch (e) { /* */ }
      kp.pos.copy(q).add(V(-2, 0, -1)); kp.yaw = Math.PI * 0.2; this.kaelan = kp; this.actors.push(kp);
      kp.name = KAELAN.name; kp.nameEn = KAELAN.nameEn;
    } catch (e) { console.warn('kaelan', e); return null; }
    // the black skiff tied below the quay
    const sk = SCENES.makeBoat.call(g.saga);
    sk.traverse((m) => { if (m.isMesh && m.material) { m.material = m.material.clone(); m.material.color?.multiplyScalar(0.25); } });
    sk.position.set(q.x - 4, 0.15, q.z - 14); sk.rotation.y = Math.PI; this.skiff = sk;
    return this.kaelan;
  }
  dropPrince() {
    const g = this.game;
    if (this.kaelan) { this.kaelan.char.removeFrom(g.scene); try { this.kaelan.char.dispose(); } catch (e) { /* */ } this.actors = this.actors.filter((a) => a !== this.kaelan); this.kaelan = null; }
    if (this.skiff) { this.skiff.removeFromParent(); this.skiff = null; }
  }

  // ---- the iron fleet ----
  ships() {
    if (this.fleetShips) return this.fleetShips;
    const g = this.game, S = SCENES;
    this.fleetShips = C4.fleet.map((p, i) => { const s = S.makeWarship.call(g.saga); s.position.set(p.x, 0, p.z); s.rotation.y = (i - 1) * 0.12; return s; });
    return this.fleetShips;
  }
  dropShips() { if (this.fleetShips) for (const s of this.fleetShips) s.removeFromParent(); this.fleetShips = null; }
  // the soldiers come ashore in waves (rebuilt when a save is loaded mid-battle)
  async battle(admiralToo) {
    const g = this.game, Q = g.quests; if (Q.done('c4_harbor')) return;
    this.ships(); g.sky.setWeather('fog'); g.sky.weatherTimer = 99999; g.audio.setMood('battle');
    if (Q.is('c4_harbor', 0)) await this._wave();
    if (admiralToo && Q.is('c4_harbor', 1)) await this.spawnAdmiral(false);
  }
  _alive(tag) { return this.game.enemies.filter((e) => e.alive && e.tag === tag).length; }
  async _wave() {
    const g = this.game, Q = g.quests; if (this.spawning || !Q.is('c4_harbor', 0)) return;
    const left = 8 - (Q.state.c4_harbor?.n || 0) - this._alive('fleet'); if (left <= 0) return;
    this.spawning = true;
    const n = Math.min(left, LITE ? 3 : 4), h = C4.harbor;
    for (let i = 0; i < n; i++) {
      const p = V(h.x + rand(-14, 14), 0, h.z + rand(-6, 3));
      try {
        const off = i === 0 && left >= 6;
        const s = await Soldier.create(g, p, { tag: 'fleet', hp: off ? 140 : 75, dmg: 9, yaw: 0, cape: off ? 0x1a0c0a : undefined, capeLen: 1.1 });
        try { dress(s.char, 'fire', off ? 'officer' : 'soldier'); } catch (e) { /* plain uniform */ }
        s.aggro = true; g.enemies.push(s); this.saga.soldiers.push(s);
        g.particles.emit({ pos: p.clone().setY(g.terrain.heightAt(p.x, p.z) + 0.5), count: 30, radius: 1, radial: 3, life: [0.5, 1], size: [0.4, 1.2], color: 0xd8e8f0, alpha: [0.7, 0], sprite: 'dust', drag: 1 });
      } catch (e) { console.warn('fleet soldier', e); }
    }
    this.spawning = false;
  }
  async spawnAdmiral(passive) {
    const g = this.game; const ex = g.enemies.find((e) => e.alive && e.tag === 'admiral'); if (ex) return ex;
    const p = C4.harbor.clone().add(V(0, 0, -4));
    try {
      const s = await Soldier.create(g, p, { tag: 'admiral', hp: LITE ? 320 : 420, dmg: g.flag('c4Awoke') || g.flag('c4Siege') ? 13 : 19, yaw: 0, cape: 0x120806, capeLen: 1.5, height: 1.9, passive });
      try { dress(s.char, 'fire', 'officer'); } catch (e) { /* */ }
      s.name = ADMIRAL.name; s.nameEn = ADMIRAL.nameEn; s.boss = true; if (!passive) s.aggro = true;
      s.armor = g.flag('c4Awoke') ? 1.7 : g.flag('c4Siege') ? 1.0 : 0.15;   // (after the giant: an ordinary fight - the Avatar State comes once in Iskarra, as the giant)   // before the Avatar wakes, nothing Arin has can truly hurt him
      g.enemies.push(s); this.saga.soldiers.push(s);
      g.particles.emit({ pos: p.clone().setY(g.terrain.heightAt(p.x, p.z) + 1), count: 60, radius: 1.2, radial: 5, life: [0.5, 1.2], size: [0.3, 1.2], color: 0xff7a30, intensity: 2, alpha: [1, 0], sprite: 'glow', add: true });
      g.audio.play('fireBoom', p);
      return s;
    } catch (e) { console.warn('admiral', e); return null; }
  }
  clearFoes() { const g = this.game; for (const e of g.enemies) if (e.alive && (e.tag === 'fleet' || e.tag === 'admiral')) { e.alive = false; e.char?.removeFrom?.(g.scene); } g.enemies = g.enemies.filter((e) => e.alive || (e.tag !== 'fleet' && e.tag !== 'admiral')); }

  update(dt) {
    const g = this.game, Q = g.quests, pl = g.player;
    this.siegePlay.update(dt);
    for (const a of this.actors) { a.char.root.position.copy(a.pos); a.char.root.rotation.y = a.yaw; a.char.update(dt, g.camera); }
    for (const t of this.iceT) { t.cd -= dt; if (t.wob > 0) { t.wob = Math.max(0, t.wob - dt * 3); t.grp.rotation.z = Math.sin(t.wob * 20) * 0.06 * t.wob; }
      for (const b of t.bits) if (b.on && !b.rest) { b.v.y -= 13 * dt; b.m.position.addScaledVector(b.v, dt); b.m.rotation.x += b.w.x * dt; b.m.rotation.y += b.w.y * dt; b.m.rotation.z += b.w.z * dt; if (b.m.position.y < b.m.scale.y * 0.55 && b.v.y < 0) { b.m.position.y = b.m.scale.y * 0.55; b.v.y *= -0.28; b.v.x *= 0.5; b.v.z *= 0.5; b.w.multiplyScalar(0.45); if (b.v.lengthSq() < 0.25) b.rest = true; } } }
    if (this.fleetShips) { const tt = performance.now() / 1000; this.fleetShips.forEach((s, i) => { if (!g.cinema.active || !Q.done('c4_harbor')) { s.rotation.z = Math.sin(tt * 0.6 + i) * 0.02; } }); }
    const fighting = (Q.is('c4_harbor', 0) || Q.is('c4_harbor', 1)) && !g.cinema.active;
    if (Q.is('c4_harbor', 1) && !g.flag('c4Awoke') && !g.cinema.active && !pl.dead) {
      this.duelT = (this.duelT || 0) + dt;
      const ad = g.enemies.find((e) => e.alive && e.tag === 'admiral');
      if (ad && this.duelT > 60 && !g.flag('c4Siege') && pl.pos.distanceTo(ad.pos) < 30) { this.duelT = 45; fireBolt(g, ad.pos.clone().setY(ad.pos.y + 1.4), pl.center ? pl.center.clone().sub(ad.pos).setY(0).normalize() : V(0, 0, 1), 0, null, 24, { scene: true, big: true, target: pl.pos.clone().setY(pl.pos.y + 1), life: 3 }); setTimeout(() => { if (!g.flag('c4Awoke')) pl.hurt(9999, 'fire', null); }, 700); }
    }
    // in the Avatar State against the admiral, the power holds while he stands
    if (Q.is('c4_harbor', 1) && g.flag('c4Awoke') && g.avatar?.active && g.enemies.some((e) => e.alive && e.tag === 'admiral')) g.avatar.charge = Math.max(g.avatar.charge, 35);
    if (fighting) {
      if (Q.is('c4_harbor', 0) && this._alive('fleet') < 2) this._wave();
      // the ships shell the quays while the Avatar is near
      this.boltT -= dt;
      if (this.boltT < 0 && this.fleetShips && pl.pos.distanceTo(C4.harbor) < 160) {
        this.boltT = rand(2.6, 4.2); const s = pick(this.fleetShips), from = s.position.clone().add(V(rand(-2, 2), 10, 14));
        fireBolt(g, from, pl.pos.clone().add(V(rand(-4, 4), 1, rand(-4, 4))).sub(from).normalize(), 6, null, 30, { life: 8, big: true });
      }
    }
  }
  // the duel with the admiral: falling to him does not end the game - it wakes the Avatar State
  interceptDefeat() {
    const g = this.game; if (!g.quests.is('c4_harbor', 1) || g.flag('c4Awoke') || this._awaking || g.cinema.active) return false;
    if (!g.flag('c4Siege') || this.siegePlay.on || this.siegePlay.ending || this.siegePlay.giantOn) return false;
    return false;   // the Avatar State came once already, as the giant of water: falling to the admiral is an ordinary fall   // (falling in the streets is an ordinary fall: the admiral is not even here yet)
    this._awaking = true; g.player.hp = g.player.maxHp * 0.4; g.player.dead = false;
    g.saga.scene('defeatAwaken').finally?.(() => { this._awaking = false; });
    setTimeout(() => { this._awaking = false; }, 60000);
    return true;
  }
  finale() {
    const g = this.game; g.flag('ch4Done', 1); this.dropShips(); this.clearIce();
    g.sky.weatherTimer = 300;
    g.chapters.complete(3);
    g.saga.scene('ch4End').then(() => g.saga.ch5?.toCh5());   // and on to Chapter Five
  }
}
