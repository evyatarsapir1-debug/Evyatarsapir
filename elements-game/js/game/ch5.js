// Chapter Five, "The Torrem River": south along the great river, through the villages of the Earth Kingdom.
// The friends fly south from Iskarra to look for an earth teacher. In Oakhollow they find soldiers of the Cinder Throne
// raiding the village and drive them off. In snowy Dewstone a girl named Talia, who hides that she is an earthbender,
// asks them to free the people the soldiers took to a camp on the road. Talia goes ahead through the earth, and in
// Millbrook Prince Kaelan is waiting for them: their first real fight. He escapes in a cloud of smoke. At sunset the
// friends cross Lake Veyl in a fishing boat, and Talia sends them on to Master Borga in Bar Torrem.
import * as THREE from 'three';
import { OUTER } from '../world/layout.js';
import { Soldier } from '../actors/soldier.js';
import { dress } from '../actors/attire.js';
import { rand, pick } from '../core/util.js';
import { SCENES } from './saga.js';   // (used only at run time, so the circular import is safe)

const V = (x, y, z) => new THREE.Vector3(x, y, z);
const LITE = typeof matchMedia !== 'undefined' && matchMedia('(pointer: coarse)').matches;
const ground = (g, p, dy = 0) => p.clone().setY(g.terrain.heightAt(p.x, p.z) + dy);
const O1 = OUTER.v1, O2 = OUTER.v2, O3 = OUTER.v3, L = OUTER.lakeV;
export const C5 = {
  oak: V(O1.x, 0, O1.z), elder: V(O1.x - 6, 0, O1.z + 7), orchard: V(O1.x + 70, 0, O1.z - 95),
  dew: V(OUTER.ecap.x + 300, 0, OUTER.ecap.z + 250), talia: V(OUTER.ecap.x + 296, 0, OUTER.ecap.z + 256),   // (the little earthbender lives in Bar Torrem now, the great capital)
  camp: V(-1965, 0, -1350),
  mill: V(O3.x, 0, O3.z), taliaMill: V(O3.x - 7, 0, O3.z - 5), kaelan: V(O3.x + 5, 0, O3.z + 9),
};
// the shore of Lake Veyl in one direction: the first dry ground going out from the middle
const _shore = {};
function shore(g, a) {
  if (_shore[a]) return _shore[a];
  const dx = Math.cos(a), dz = Math.sin(a); let d = 120;
  while (d < L.r * 1.7 && g.terrain.heightAt(L.x + dx * d, L.z + dz * d) < 0.5) d += 3;
  const P = (k) => V(L.x + dx * k, 0, L.z + dz * k);
  return (_shore[a] = { land: P(d + 6), boat: P(d - 14), dir: V(-dx, 0, -dz) });
}
const EAST = -0.5, WEST = Math.PI + 0.25;

export const ELDER = { id: 'oakelder', era: 'present', name: 'הזקן גרווין', nameEn: 'Elder Garvin', head: 'Male_Adult_13', body: 'Male_Adult_13', height: 1.72,
  attire: ['earth', 'teacher'], grey: 0.85, voice: { g: 'm', pitch: 0.7, rate: 0.86, idx: 3 } };
// a little girl of the earth kingdom: black hair, green clothes, a green band round her forehead
export const TALIA = { id: 'talia', era: 'present', name: 'טליה', nameEn: 'Talia', head: 'Female_Adult_08', body: 'Female_Adult_08', height: 1.3, young: 1.25, blackHair: true,
  attire: ['earth', 'citizen', { acc: ['belt', 'headband', 'tail'], shirt: 0x3f6e2a, pants: 0x2c4a1e, belt: 0x8a7a3a, band: 0x4a8a30, hair: 0x0c0a09 }], voice: { g: 'f', pitch: 1.18, rate: 1.04, idx: 2 } };
const ORA = { name: 'האווטארית אוֹרָה', nameEn: 'Avatar Ora', voice: { g: 'f', pitch: 0.9, rate: 0.92, idx: 1 } };
const KAELAN = { name: 'הנסיך קאלן', nameEn: 'Prince Kaelan', voice: { g: 'm', pitch: 0.92, rate: 1.05, idx: 1 } };

const line = (who, en, he, next, x = {}) => ({ who, en, he, next, ...x });
export const CH5_DIALOGUES = {
  oak_thanks: { start: 'a', focus: 'oakelder', nodes: {
    a: line('oakelder', 'They are running… they are really running. Three times this season they came for our grain. Nobody ever stood up to them.', 'הם בורחים… הם באמת בורחים. שלוש פעמים העונה הם באו לקחת לנו את התבואה. אף אחד אף פעם לא עמד מולם.', 'b'),
    b: line('hero', 'Is anyone hurt? Mira can heal, and I am learning.', 'מישהו נפגע? מירה יודעת לרפא, ואני לומד.', 'c'),
    c: line('oakelder', 'A few burns. Nothing that will not heal. You fly a sky bison and bend the wind… the old stories were true, then. The Avatar.', 'כמה כוויות. שום דבר שלא יחלים. אתה עף על ביזון שמיים ומכופף את הרוח… אז הסיפורים הישנים היו נכונים. האווטאר.', 'd'),
    d: { choices: [
      { en: 'I need an earth teacher. Do you know one?', he: 'אני צריך מורה אדמה. אתה מכיר מישהו?', next: 'e' },
      { en: 'Where did the soldiers come from?', he: 'מאיפה החיילים האלה באו?', next: 'e2' },
    ] },
    e: line('oakelder', 'Every earthbender in these villages hides now. The soldiers take them away. But in Bar Torrem, the great city in the west, people whisper about a little girl who moves stones when nobody is looking.', 'כל כשף אדמה בכפרים האלה מתחבא עכשיו. החיילים לוקחים אותם. אבל בבר־טורם, העיר הגדולה במערב, לוחשים על ילדה קטנה שמזיזה אבנים כשאף אחד לא מסתכל.', 'f'),
    e2: line('oakelder', 'From a camp on the road to the northwest. They take earthbenders there in cages. And in Bar Torrem, people whisper about a little girl who moves stones when nobody is looking.', 'ממחנה על הדרך, בצפון־מערב. הם לוקחים לשם כשפי אדמה בכלובים. ובבר־טורם לוחשים על ילדה קטנה שמזיזה אבנים כשאף אחד לא מסתכל.', 'f'),
    f: line('tam', 'A secret earthbender in the biggest city in the world. I am putting it on the map. With a little star. A very secret star.', 'כשפית אדמה סודית בעיר הכי גדולה בעולם. אני מסמן את זה על המפה. עם כוכב קטן. כוכב סודי מאוד.', 'end', { face: 'smile' }),
  } },
  talia_meet: { start: 'a', focus: 'talia', nodes: {
    a: line('talia', 'You are not from here. Nobody from outside comes to the lower ring of Bar Torrem unless they are lost, or soldiers. You do not look like soldiers.', 'אתם לא מפה. אף אחד מבחוץ לא מגיע לטבעת התחתונה של בר־טורם, חוץ ממי שהלך לאיבוד, או חיילים. אתם לא נראים כמו חיילים.', 'b'),
    b: line('hero', 'I am Arin. We are looking for someone who can teach me earth. People say there is a girl here who can move stones.', 'אני ארין. אנחנו מחפשים מישהו שילמד אותי אדמה. אומרים שיש פה ילדה שיודעת להזיז אבנים.', 'c'),
    c: line('talia', 'Shh! Do you want them to come back? Last week they took my father, and everyone else who could bend, to their camp on the road.', 'שש! אתה רוצה שהם יחזרו? בשבוע שעבר הם לקחו את אבא שלי, ואת כל מי שיודע לכשף, למחנה שלהם על הדרך.', 'd', { face: 'concern' }),
    d: line('miraw', 'Then we get them out. Today.', 'אז נוציא אותם משם. היום.', 'e'),
    e: line('talia', 'Four soldiers guard it, and the cages have iron locks. You would really do that? For people you do not even know?', 'ארבעה חיילים שומרים עליו, ולכלובים יש מנעולי ברזל. באמת תעשו את זה? בשביל אנשים שאתם בכלל לא מכירים?', 'f'),
    f: { choices: [
      { en: 'That is what the Avatar is for.', he: 'בשביל זה יש אווטאר.', next: 'g' },
      { en: 'Nobody should be locked in a cage for what they are.', he: 'אף אחד לא צריך להיות בכלוב בגלל מי שהוא.', next: 'g' },
    ] },
    g: line('talia', 'The camp is on the road north-east, toward the river. Free them, and I will tell you everything I know about earth.', 'המחנה על הדרך לצפון־מזרח, לכיוון הנהר. תשחררו אותם, ואני אספר לכם כל מה שאני יודעת על אדמה.', 'end'),
  } },
  talia_free: { start: 'a', focus: 'talia', nodes: {
    a: line('talia', 'Father! He is safe… they are all safe. I followed you here under the ground. I could not just wait.', 'אבא! הוא בטוח… כולם בטוחים. עקבתי אחריכם לפה מתחת לאדמה. לא יכולתי סתם לחכות.', 'b', { face: 'smile' }),
    b: line('hero', 'Under the ground? You tunnelled all the way here?', 'מתחת לאדמה? חפרת מנהרה כל הדרך לפה?', 'c', { face: 'surprised' }),
    c: line('talia', 'Earth listens if you are patient with it. But I am not a teacher, Arin. I only know a little. You need a master.', 'האדמה מקשיבה אם אתה סבלני איתה. אבל אני לא מורה, ארין. אני יודעת רק קצת. אתה צריך מאסטר.', 'd'),
    d: line('talia', 'One of the guards said a prince is waiting for the Avatar in Millbrook, by the river. Go carefully. I know the way under the ground, so I will be there before you.', 'אחד השומרים אמר שנסיך מחכה לאווטאר בכפר הטחנות, ליד הנהר. לכו בזהירות. אני מכירה את הדרך מתחת לאדמה, אז אגיע לשם לפניכם.', 'end'),
  } },
  talia_mill: { start: 'a', focus: 'talia', nodes: {
    a: line('talia', 'You fought a prince of the Fire Nation and won! The whole village saw it from the windows.', 'נלחמת בנסיך של אומת האש וניצחת! כל הכפר ראה את זה מהחלונות.', 'b', { face: 'smile' }),
    b: line('hero', 'He got away. He always gets away. And he will come back.', 'הוא ברח. הוא תמיד בורח. והוא יחזור.', 'c', { face: 'concern' }),
    c: line('tam', 'Then let us not be here when he does. Where does a person find an earth master around here?', 'אז בוא לא נהיה פה כשהוא יחזור. איפה מוצאים פה מאסטר אדמה?', 'd'),
    d: line('talia', 'In Bar Torrem, the capital. But the road along the river is full of soldiers now. The fishermen of Lake Veyl can take you across the water instead. Meet me on the eastern shore.', 'בבר־טורם, הבירה. אבל הדרך לאורך הנהר מלאה עכשיו בחיילים. הדייגים של אגם ויל יכולים להעביר אתכם במים במקום. פגשו אותי בחוף המזרחי.', 'end'),
  } },
  talia_bye: { start: 'a', focus: 'talia', nodes: {
    a: line('talia', 'From here the road goes west to Bar Torrem. Ask for Master Borga. They say he can split a mountain and does not like anyone.', 'מכאן הדרך הולכת מערבה לבר־טורם. תשאלו על המורה בורגה. אומרים שהוא יכול לבקע הר, ושהוא לא אוהב אף אחד.', 'b'),
    b: line('miraw', 'He sounds lovely.', 'נשמע נחמד.', 'c', { face: 'smile' }),
    c: line('hero', 'Come with us, Talia. You could learn with me.', 'בואי איתנו, טליה. את יכולה ללמוד איתי.', 'd'),
    d: line('talia', 'My village needs me now, more than ever. But one day, Arin, when you are an earth master, come back and teach me. Promise?', 'הכפר שלי צריך אותי עכשיו, יותר מתמיד. אבל יום אחד, ארין, כשתהיה מאסטר אדמה, תחזור ותלמד אותי. מבטיח?', 'e'),
    e: line('hero', 'I promise.', 'מבטיח.', 'end', { face: 'smile' }),
  } },
};

const elderM = (g) => g.npcById.oakelder?.pos;
const taliaM = (g) => g.npcById.talia?.pos;
export const CH5_QUESTS = {
  c5_south: { main: true, chapter: 4, title: 'דרומה, לאורך הנהר', titleEn: 'South, along the River', reward: { xp: 60 }, stages: [
    { type: 'reach', r: 45, text: 'עוף/עופי עם הביזון (B) דרומה, אל כפר אלונים שעל נהר הטורם', marker: (g) => ground(g, C5.oak, 3), journal: 'מים כבר יש לי. עכשיו אדמה. ממלכת האדמה נמצאת דרומה, לאורך נהר הטורם.' },
  ], onComplete: (g) => g.saga.scene('oakArrive').then(() => { if (!g.quests.started('c5_raid')) g.quests.start('c5_raid'); }) },
  c5_raid: { main: true, chapter: 4, title: 'פשיטה על כפר אלונים', titleEn: 'The Raid on Oakhollow', reward: { xp: 150, items: { draught: 2 } }, stages: [
    { type: 'reach', r: 7, text: 'לך/לכי ברגל לחפש משהו לאכול בפרדס שמעל הכפר', marker: (g) => ground(g, C5.orchard, 1.5), journal: 'אין פה מורה אדמה. כשפי האדמה מתחבאים. בינתיים — משהו לאכול.', onStart: (g) => { g.saga.ch5.oraChar(); g.saga.ch5._raidPrep(); for (const n of [g.companion, g.companion2]) if (n) n.held = true; g.hud?.toast('מירה ונאור נשארים בכפר'); }, onLoad: (g) => { g.saga.ch5.oraChar(); g.saga.ch5._raidPrep(); for (const n of [g.companion, g.companion2]) if (n) n.held = true; }, onDone: (g) => g.saga.scene('oraVision') },
    { type: 'kill', tag: 'raid', count: 10, text: 'בגוף של האווטארית אוֹרָה: הבס/הביסי את עשרת חיילי אומת האש', marker: (g) => g.saga.nearestFoe('raid') || ground(g, C5.oak, 1), onStart: (g) => g.saga.ch5.raid(), onLoad: (g) => g.saga.ch5.raid(), journal: 'חיילי אומת האש פושטים על כפר אלונים ושורפים את הבתים.' },
    { type: 'talk', npc: 'oakelder', dlg: 'oak_thanks', text: 'דבר/י עם הזקן גרווין, ראש הכפר', marker: elderM },
  ], onComplete: (g) => g.quests.start('c5_dew') },
  c5_dew: { main: true, chapter: 4, title: 'הילדה מבר־טורם', titleEn: 'The Girl of Bar Torrem', reward: { xp: 200, items: { coin: 30 } }, stages: [
    { type: 'reach', r: 40, text: 'עוף/עופי לבר־טורם, העיר הגדולה במערב, ומצא/י את הטבעת התחתונה', marker: (g) => g.saga.ch5._capSpot(), journal: 'בבר־טורם לוחשים על ילדה קטנה שמזיזה אבנים כשאף אחד לא מסתכל.' },
    { type: 'talk', npc: 'talia', dlg: 'talia_meet', text: 'מצא/י את הילדה שמזיזה אבנים', marker: taliaM },
    { type: 'kill', tag: 'camp', count: 4, text: 'הבס/הביסי את שומרי המחנה שעל הדרך', marker: (g) => g.saga.nearestFoe('camp') || ground(g, C5.camp, 1.5), onStart: (g) => g.saga.ch5.camp(true), onLoad: (g) => g.saga.ch5.camp(true), journal: 'החיילים לקחו את אבא של טליה ואת כל כשפי האדמה של הכפר למחנה על הדרך.' },
    { type: 'interact', id: 'cage', count: 3, text: 'שבור/שברי את שלושת הכלובים (פגע/י בהם ביסוד, או לחץ/י E)', marker: (g) => g.saga.ch5.cageMarker(), onStart: (g) => g.saga.ch5.camp(false), onLoad: (g) => g.saga.ch5.camp(false) },
    { type: 'talk', npc: 'talia', dlg: 'talia_free', text: 'דבר/י עם טליה', marker: taliaM, onStart: (g) => g.saga.ch5.place(), onLoad: (g) => g.saga.ch5.place() },
  ], onComplete: (g) => { g.saga.ch5.clearCamp(); g.quests.start('c5_kaelan'); } },
  c5_kaelan: { main: true, chapter: 4, title: 'הנסיך קאלן', titleEn: 'Prince Kaelan', reward: { xp: 300, items: { draught: 2, coin: 40 } }, stages: [
    { type: 'reach', r: 40, text: 'לך/לכי לכפר הטחנות שליד הנהר. בזהירות', marker: (g) => ground(g, C5.mill, 3), onDone: (g) => g.saga.scene('kaelanAmbush'), journal: 'טליה שמעה שנסיך מחכה לאווטאר בכפר הטחנות.' },
    { type: 'kill', tag: 'kaelanmen', count: 3, text: 'הבס/הביסי את חיילי הנסיך', marker: (g) => g.saga.nearestFoe('kaelanmen') || ground(g, C5.mill, 1), onStart: (g) => g.saga.ch5.duel(false), onLoad: (g) => g.saga.ch5.duel(false) },
    { type: 'kill', tag: 'kaelan', count: 1, text: 'הבס/הביסי את הנסיך קאלן', marker: (g) => g.saga.nearestFoe('kaelan') || ground(g, C5.mill, 1), onStart: (g) => g.saga.ch5.duel(true), onLoad: (g) => g.saga.ch5.duel(true), onDone: (g) => g.saga.scene('kaelanEscape') },
    { type: 'talk', npc: 'talia', dlg: 'talia_mill', text: 'דבר/י עם טליה', marker: taliaM },
  ], onComplete: (g) => { g.saga.ch5.place(); g.quests.start('c5_lake'); } },
  c5_lake: { main: true, chapter: 4, title: 'השיט באגם ויל', titleEn: 'Crossing Lake Veyl', reward: { xp: 200 }, stages: [
    { type: 'reach', r: 14, text: 'פגוש/פגשי את טליה בחוף המזרחי של אגם ויל, בדרום', marker: (g) => ground(g, shore(g, EAST).land, 2), journal: 'הדרך לבר־טורם מלאה בחיילים. הדייגים של אגם ויל יעבירו אותנו במים.', onDone: (g) => g.saga.scene('veylCrossing') },
    { type: 'talk', npc: 'talia', dlg: 'talia_bye', text: 'דבר/י עם טליה', marker: taliaM, onStart: (g) => g.saga.ch5.place(), onLoad: (g) => g.saga.ch5.place() },
  ], onComplete: (g) => g.saga.ch5.finale() },
};

// ---------------- scenes ----------------
export const CH5_SCENES = {
  // Chapter Five opens in Iskarra: water learned, now earth
  async riverCall(c, g) {
    const hero = g.player, M = g.companion, N = g.companion2;
    await c.fade(1, 1); c.mood('hope');
    await g.chapters.titleCard(c, 4);
    await c.fade(0, 1);
    c.closeUp(hero);
    await c.say(hero, 'Air, and now water. Earth is next. The Chief said the Earth Kingdom is far.', 'אוויר, ועכשיו מים. האדמה היא הבאה. הצ׳יף אמר שממלכת האדמה רחוקה.');
    if (N) { c.closeUp(N); await c.say(N, 'Far, but easy to find. You fly south until you hit the Torrem, the biggest river in the world, and then you follow it. Even I can not get lost on that.', 'רחוקה, אבל קל למצוא אותה. עפים דרומה עד שפוגשים את הטורם, הנהר הכי גדול בעולם, ואז הולכים אחריו. אפילו אני לא יכול ללכת שם לאיבוד.'); }
    if (M) { c.closeUp(M); await c.say(M, 'And this time, Arin, we do not fly over the villages pretending we do not see the smoke.', 'והפעם, ארין, אנחנו לא עפים מעל הכפרים ומעמידים פנים שאנחנו לא רואים את העשן.', { face: 'concern' }); }
    c.after(() => g.hud.banner('פרק 5 — נהר הטורם', 'עוף/עופי דרומה עם הביזון (B), אל כפר אלונים', 5));
  },
  // Oakhollow: a quiet village by the river - and nobody here can teach earth
  async oakArrive(c, g, saga) {
    const hero = g.player, M = g.companion, E = g.npcById.oakelder, ctr = ground(g, C5.oak);
    c.mood('hope'); if (hero.mount) hero.mount.dismount(true);
    saga.ch5.place(); saga.ch5.oraChar();   // (her model loads now, while he walks to the orchard: no wait in the vision)
    const P = ground(g, C5.elder.clone().add(V(0, 0, -5))); hero.place(P.x, P.z, 0);
    for (const [n, k] of [[g.companion, 1.6], [g.companion2, -1.6]]) n?.placeAt(P.clone().add(V(k, 0, -1.8)), 0);
    c.shot(ctr.clone().add(V(-70, 34, 80)), ctr.clone().setY(ctr.y + 6), { to: ctr.clone().add(V(-40, 22, 56)), dur: 8, fov: 48 });
    await c.card('כפר אלונים', 'על גדת נהר הטורם', '', 3);
    await c.narrate('Oakhollow had stood by the river for two hundred years. Its founder, the old people said, had been an Avatar.', 'כפר אלונים עמד על גדת הנהר מאתיים שנה. המייסדת שלו, כך אמרו הזקנים, הייתה אווטארית.');
    if (E) { c.closeUp(hero, E); await c.say(hero, 'We are looking for an earth teacher. Is there anyone here who can teach me?', 'אנחנו מחפשים מורה אדמה. יש פה מישהו שיכול ללמד אותי?');
      c.closeUp(E, hero); await c.say(E, 'Here? No, boy. Every earthbender in these villages is hiding, or in a cage. There is nobody here.', 'פה? לא, ילד. כל כשף אדמה בכפרים האלה מתחבא, או בכלוב. אין פה אף אחד.', { face: 'concern' }); }
    c.closeUp(hero); await c.say(hero, 'Then… I will go and find us something to eat. There is an orchard up the hill.', 'אז… אני אלך למצוא לנו משהו לאכול. יש פרדס למעלה על הגבעה.');
    if (M) { c.closeUp(M); await c.say(M, 'Do not go far, Arin.', 'אל תתרחק, ארין.', { anim: null }); }
    c.after(() => g.hud.banner('כפר אלונים', 'לך/לכי ברגל לפרדס שעל הגבעה', 4));
  },
  // in the orchard: soldiers on the road, a pain in his head - and the world goes white
  async oraVision(c, g, saga) {
    const hero = g.player, ctr = ground(g, C5.oak), S = saga.ch5, A = g.avatar; c.lock = true;   // (never skipped)
    const oraReady = S.oraChar(); S._raidPrep();   // (both made while he walks up to the orchard: nothing is built in the middle of this)
    if (hero.mount) hero.mount.dismount(true);
    for (const n of [g.companion, g.companion2]) if (n) n.held = true;   // (Mira and Naor stayed down in the village: he came up here alone)
    const op = hero.pos.clone();
    c.mood('tension'); S.smokeOn = true;
    c.shot(op.clone().add(V(-4, 2.5, 6)), ctr.clone().setY(ctr.y + 3), { to: op.clone().add(V(-3, 2.2, 4)), dur: 6, fov: 40 });
    await c.narrate('From the orchard Arin saw them: ten soldiers of the Fire Nation, marching down the road toward the village. And then the pain came.', 'מהפרדס ארין ראה אותם: עשרה חיילים של אומת האש, צועדים בדרך לכיוון הכפר. ואז הגיע הכאב.');
    // the headache: down on one knee, a hand to his head
    hero.char.play('crouch', 0.5); hero.char.browDown = 1; hero.char.eyesClosed = 1; c.shake(0.25);
    g.audio._tone?.({ type: 'sine', f: 70, dur: 4, vol: 0.12, attack: 0.5 });
    c.closeUp(hero); await c.say(hero, 'Ah… my head… what is…', 'אה… הראש שלי… מה זה…', { anim: null, look: false });
    await c.wait(0.6); hero.char.eyesClosed = 0;
    await c.say(hero, 'Okay… I will meditate.', 'טוב… אני אעשה מדיטציה.', { anim: null, look: false, face: 'concern' });
    // he sits down cross-legged under the trees, eyes closed; the camera goes slowly round him
    hero.char.play(null, 0.5); hero.char.pose = { kind: 'lotus', k: 0, dur: 1.4, hold: true }; hero.char.eyesClosed = 1; hero.char.browDown = 0;
    const ang0 = hero.yaw; let orb = 0;
    { const R0 = 3.6; c.onUpdate = (dt) => { orb += dt * 0.16; }; c.shot(op.clone().add(V(Math.sin(ang0 + 0.6) * R0, 1.4, Math.cos(ang0 + 0.6) * R0)), op.clone().setY(op.y + 0.7), { to: op.clone().add(V(Math.sin(ang0 + 1.4) * R0, 1.1, Math.cos(ang0 + 1.4) * R0)), dur: 6.5, fov: 40, glide: 1.4 }); }
    g.audio._tone?.({ type: 'sine', f: 196, dur: 6, vol: 0.05, attack: 2 }); g.audio._tone?.({ type: 'sine', f: 294, dur: 6, vol: 0.035, attack: 2.5 });
    await c.wait(4.2);
    // ---- into the spirit world: the world turns over, a white flash, and everything is pale gold ----
    const sky0 = g.sky.time; let flip = 0;
    c.shot(op.clone().add(V(-2.2, 1.6, 2.6)), op.clone().setY(op.y + 0.8), { dur: 2.2, fov: 46 });
    c.onUpdate = (dt) => { flip = Math.min(1, flip + dt / 1.6); const e = flip * flip * (3 - 2 * flip); g.camera.rotateZ(e * Math.PI * 2); g.camera.fov = 46 + Math.sin(Math.PI * e) * 22; g.camera.updateProjectionMatrix(); };
    g.audio.play('airBlast', op, 0.5); g.audio._tone?.({ type: 'sine', f: 440, f2: 880, dur: 1.6, vol: 0.06, attack: 0.3 });
    await c.wait(1.25); c.flash(1); await c.wait(0.35);
    g.sky.time = 17.6; g.sky.setWeather?.('fog'); g.sky.weatherTimer = 99999;   // (no new reflections built for it: the light alone changes)
    const GU = g.post?.grade?.uniforms; if (GU?.uSpirit) GU.uSpirit.value = 1;   // the spirit world: pale, golden, the edges glowing
    // Ora is there already, waiting among the trees - calm, not yet in the Avatar State
    const ora = await oraReady; const oraP = ground(g, op.clone().add(V(0, 0, 3.2)));
    ora.root.position.copy(oraP); ora.root.rotation.y = Math.atan2(op.x - oraP.x, op.z - oraP.z); ora.root.visible = true;
    const O = { char: ora, pos: oraP, yaw: ora.root.rotation.y, name: ORA.name, nameEn: ORA.nameEn, voice: ORA.voice };
    let glow = true; c.onUpdate = (dt) => { ora.update?.(dt, g.camera); if (glow && Math.random() < 0.5) g.particles.emit({ pos: oraP.clone().setY(oraP.y + 1 + Math.random()), count: 1, radius: 1.4, vel: V(0, 0.5, 0), life: [0.8, 1.5], size: [0.06, 0.02], color: 0xffe9a0, intensity: 2, alpha: [0.9, 0], sprite: 'glow', add: true, exact: true }); };
    // his spirit stands up (the body is still sitting in the orchard: in the spirit world he is on his feet)
    hero.char.pose = null; hero.char.eyesClosed = 0; hero.char.play(null, 0.01); hero.yaw = Math.atan2(oraP.x - op.x, oraP.z - op.z);
    c.mood('mystery');
    c.shot(c.rel(O, -1.6, 1.7, 4.2), oraP.clone().setY(oraP.y + 1.3), { to: c.rel(O, -1.0, 1.65, 3.4), dur: 4, fov: 42 });
    await c.wait(1.2);
    c.shot(c.rel(O, -0.6, 1.6, 2.4), c.head(O), { to: c.rel(O, -0.4, 1.6, 1.9), dur: 6, fov: 38 });
    await c.say(O, 'Arin. The village is in danger. You must help them. You must go back to them.', 'ארין. הכפר בצרה. אתה חייב לעזור להם. אתה חייב לחזור אליהם.', { anim: null });
    c.shot(c.rel(hero, 0.9, 1.55, 1.3), c.head(hero), { dur: 4, fov: 36 }); await c.say(hero, 'I do not know what to do. I am just a kid. Just a little kid.', 'אני לא יודע מה לעשות. אני רק ילד. רק ילד קטן.', { face: 'concern', anim: null });
    c.shot(c.rel(O, 0.5, 1.6, 1.8), c.head(O), { dur: 5, fov: 34 });
    await c.say(O, 'You are not a little kid. You are the Avatar.', 'אתה לא ילד קטן. אתה האווטאר.', { anim: null });
    c.shot(c.rel(hero, -0.9, 1.55, 1.3), c.head(hero), { dur: 4, fov: 36 }); await c.say(hero, 'All right… but what can I do against ten of them?', 'בסדר… אבל מה אני יכול לעשות מול עשרה מהם?', { anim: null });
    // now the Avatar State in her: the eyes light, and a ball of soul-light gathers in her hand
    c.shot(c.rel(O, -0.5, 1.6, 1.6), c.head(O), { dur: 5, fov: 32 });
    S.oraGlow(ora, true); c.flash(0.25); g.audio.play('avatarOn', oraP);
    await c.say(O, 'I will give you a power that nobody has seen yet.', 'אני אתן לך כוח שאף אחד עוד לא ראה.', { anim: null });
    const hand = () => { const h = ora.arm?.R?.c; return h ? h.getWorldPosition(V()) : oraP.clone().setY(oraP.y + 1.2); };
    ora.pose = { kind: 'push', k: 0, dur: 0.8, hold: true, hand: 'R', aim: V(op.x - oraP.x, 0, op.z - oraP.z).normalize() };
    const ball = { p: V(), k: 0, fly: -1 };
    { const b0 = c.onUpdate; c.onUpdate = (dt) => { b0(dt); ball.k = Math.min(1, ball.k + dt * 0.7);
        if (ball.fly < 0) ball.p.copy(hand()); else { ball.fly = Math.min(1, ball.fly + dt / 0.55); ball.p.lerpVectors(hand(), op.clone().setY(op.y + 1.2), ball.fly * ball.fly); }
        if (ball.fly < 1) { g.particles.emit({ pos: ball.p, count: 1, life: [0.12, 0.2], size: [0.35 + ball.k * 0.4, 0.2], color: 0xfff2c0, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, exact: true });
          if (Math.random() < 0.7) g.particles.emit({ pos: ball.p, count: 1, radius: 0.15, vel: V(0, 0.4, 0), life: [0.3, 0.6], size: [0.12, 0.02], color: 0xb8ffb0, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true }); } }; }
    c.shot(c.rel(O, 1.4, 1.4, 2.2), hand(), { to: c.rel(O, 1.1, 1.35, 1.8), lookTo: hand(), dur: 3, fov: 40 });
    g.audio._tone?.({ type: 'sine', f: 330, f2: 660, dur: 2.2, vol: 0.06, attack: 0.6 });
    await c.wait(2.4);
    // she throws it; it strikes his chest and the Avatar State opens in him too
    c.shot(op.clone().add(V(Math.sin(hero.yaw + 1.9) * 3.2, 1.5, Math.cos(hero.yaw + 1.9) * 3.2)), op.clone().lerp(oraP, 0.5).setY(op.y + 1.3), { dur: 2.5, fov: 48 });
    g.audio.play('airBlast', oraP, 0.6); ball.fly = 0; await c.wait(0.55);
    c.flash(0.7); c.shake(0.4); g.audio.play('avatarOn', op); ora.pose = null;
    g.particles.emit({ pos: op.clone().setY(op.y + 1.2), count: LITE ? 30 : 50, radius: 0.3, radial: 5, life: [0.4, 0.9], size: [0.1, 0.02], color: 0xfff2c0, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true });
    if (A) { if (!A.active) A.begin(); A.charge = 100; } hero.char.browDown = 1;
    c.shot(c.rel(hero, 0.5, 1.6, 1.4), c.head(hero), { dur: 3.5, fov: 34, to: c.rel(hero, 0.4, 1.6, 1.15) });
    await c.wait(2.2);
    c.shot(c.rel(O, -0.5, 1.6, 1.7), c.head(O), { dur: 4, fov: 34 });
    await c.say(O, 'Come. Let me take you for a ride.', 'בוא. אני אקח אותך לסיבוב.', { anim: null, face: 'smile' });
    // she walks into him: a flash, and a soul of light shoots up out of the orchard
    { const from = oraP.clone(), t0 = performance.now(); await new Promise((res) => { const step = () => { const k = Math.min(1, (performance.now() - t0) / 1100); ora.root.position.lerpVectors(from, op, k); ora.speed = 1.2; if (k < 1) requestAnimationFrame(step); else res(); }; step(); }); }
    glow = false; ora.root.visible = false; S.oraGlow(null, false); c.flash(0.9); g.audio.play('avatarOn', op); c.shake(0.5);
    hero.char.root.visible = false;
    const top = op.clone().setY(op.y + 38), land = ground(g, C5.elder.clone().add(V(1, 0, -6))); let ft = 0;   // (the open ground by the elder's door, not under a market roof)
    const soul = V(); c.onUpdate = (dt) => { ft = Math.min(1, ft + dt / 2.6); const e = ft * ft * (3 - 2 * ft);
      soul.copy(op).lerp(land, e); soul.y = (op.y + 1) * (1 - e) + (land.y + 1) * e + Math.sin(Math.PI * e) * 38;
      for (let i = 0; i < 3; i++) g.particles.emit({ pos: soul, count: 1, radius: 0.4, life: [0.5, 0.9], size: [0.9, 0.2], color: i ? 0xb8ffb0 : 0xfff2b0, intensity: 3, alpha: [1, 0], sprite: 'glow', add: true, exact: true }); };
    c.shot(op.clone().add(V(-30, 18, 30)), top, { to: land.clone().add(V(-40, 24, 40)), lookTo: land.clone().setY(land.y + 2), dur: 2.8, fov: 56 });
    await c.wait(2.7);
    // the landing - and it is not Arin who stands up
    c.onUpdate = null; g.audio.play('stomp', land); g.audio.play('earthHit', land); c.shake(1); c.flash(0.4);
    g.particles.emit({ pos: land.clone().setY(land.y + 0.3), count: LITE ? 50 : 90, radius: 1.5, radial: 12, vel: V(0, 2, 0), life: [0.8, 1.8], size: [0.8, 2.6], color: 0xb8a888, alpha: [0.7, 0], sprite: 'dust', drag: 1.6 });
    g.sky.time = sky0; g.sky.setWeather?.('clear'); g.sky.weatherTimer = 600;
    if (GU?.uSpirit) GU.uSpirit.value = 0;
    saga.avatarQuiet?.(); hero.char.browDown = 0; hero.place(land.x, land.z, 0); await S.ora(true);
    c.mood('epic');
    c.shot(hero.pos.clone().add(V(2.4, 1.0, 3.4)), hero.pos.clone().setY(hero.pos.y + 1.5), { to: hero.pos.clone().add(V(1.6, 1.4, 2.6)), dur: 6, fov: 40 });
    await c.narrate('Two hundred years ago, Avatar Ora of the Earth Kingdom founded this village. Now, for a little while, she stood in it again.', 'לפני מאתיים שנה, האווטארית אוֹרָה מממלכת האדמה ייסדה את הכפר הזה. עכשיו, לזמן קצר, היא עמדה בו שוב.');
    await c.say(hero, 'Leave my village.', 'עזבו את הכפר שלי.', { boom: true, anim: null, face: 'angry' });
    c.after(() => { g.hud.banner('האווטארית אוֹרָה', 'הבס/הביסי את עשרת החיילים — באדמה ובאש שלה', 4); });
  },
  // the fight is won: Ora steps out of him, and is gone
  async oraLeave(c, g, saga) {
    const hero = g.player, S = saga.ch5; c.lock = true; c.mood('hope');
    if (!S.oraOn) return;
    c.flash(0.7); g.audio.play('avatarOff', hero.pos);
    const p = hero.pos.clone(); await S.ora(false);
    const ora = await S.oraChar(); const oraP = ground(g, p.clone().add(V(1.4, 0, 1.4)));
    ora.root.position.copy(oraP); ora.root.rotation.y = Math.atan2(p.x - oraP.x, p.z - oraP.z); ora.root.visible = true;
    const O = { char: ora, pos: oraP, yaw: ora.root.rotation.y, name: ORA.name, nameEn: ORA.nameEn, voice: ORA.voice }; S.oraGlow(ora, true);
    c.onUpdate = (dt) => { ora.update?.(dt, g.camera); if (Math.random() < 0.6) g.particles.emit({ pos: oraP.clone().setY(oraP.y + 1 + Math.random()), count: 1, radius: 0.8, vel: V(0, 0.8, 0), life: [0.8, 1.4], size: [0.06, 0.02], color: 0xffe9a0, intensity: 2, alpha: [0.9, 0], sprite: 'glow', add: true, exact: true }); };
    c.shot(c.rel(O, -0.6, 1.6, 2.4), c.head(O), { dur: 6, fov: 38 });
    await c.say(O, 'You see? You were never just a kid. Find your earth teacher, Arin. Earth will wait for you.', 'אתה רואה? אף פעם לא היית רק ילד. תמצא את מורה האדמה שלך, ארין. האדמה תחכה לך.', { anim: null, face: 'smile' });
    c.shot(c.rel(hero, 0.9, 1.55, 1.3), c.head(hero), { dur: 4, fov: 36 }); await c.say(hero, 'Thank you… Avatar Ora.', 'תודה… האווטארית אורה.', { anim: null });
    c.flash(0.4); ora.root.visible = false; S.oraGlow(null, false); c.onUpdate = null;
    for (const n of [g.companion, g.companion2]) if (n) { n.held = false; n.teleportNear?.(); }
    c.after(() => g.hud.banner('כפר אלונים ניצל', 'דבר/י עם הזקן גרווין', 4));
  },
  // smoke over Oakhollow: the soldiers are already there
  async oakRaid(c, g, saga) {
    const hero = g.player, M = g.companion, ctr = ground(g, C5.oak);
    saga.ch5.smokeOn = true;
    c.mood('battle');
    if (hero.mount) hero.mount.dismount(true);
    const P = ground(g, C5.oak.clone().add(V(0, 0, 34))); hero.place(P.x, P.z, Math.PI);
    for (const [n, k] of [[g.companion, 1.6], [g.companion2, -1.6]]) n?.placeAt(P.clone().add(V(k, 0, 1.8)), Math.PI);
    c.shot(ctr.clone().add(V(-70, 34, 80)), ctr.clone().setY(ctr.y + 6), { to: ctr.clone().add(V(-40, 22, 56)), dur: 9, fov: 48 });
    await c.wait(1.2);
    await c.card('כפר אלונים', 'על גדת נהר הטורם', '', 3);
    await c.narrate('Oakhollow had stood by the river for three hundred years. That morning, black smoke rose over its roofs.', 'כפר אלונים עמד על גדת הנהר שלוש מאות שנה. באותו בוקר, עשן שחור עלה מעל הגגות שלו.');
    c.closeUp(hero);
    await c.say(hero, 'Soldiers of the Fire Nation. They are burning the houses!', 'חיילים של אומת האש. הם שורפים את הבתים!', { face: 'concern' });
    if (M) { c.closeUp(M); await c.say(M, 'Then we do not fly over. We land.', 'אז אנחנו לא עפים מעל. אנחנו נוחתים.', { anim: null }); }
    c.after(() => g.hud.banner('פשיטה!', 'הדוף/הדפי את החיילים מהכפר', 4));
  },
  // the prince waits in Millbrook
  async kaelanAmbush(c, g, saga) {
    const hero = g.player, kp = await saga.ch5.kaelan(true);
    c.mood('tension');
    if (hero.mount) hero.mount.dismount(true);
    if (!kp) return;
    const P = kp.pos.clone().add(V(0, 0, 9)); hero.place(P.x, P.z, Math.PI);
    kp.yaw = 0;
    for (const [n, k] of [[g.companion, 1.6], [g.companion2, -1.6]]) n?.placeAt(P.clone().add(V(k, 0, 2)), Math.PI);
    c.shot(c.rel(kp, -2.5, 2.2, 6), c.head(kp), { to: c.rel(kp, -1.5, 1.9, 4.2), dur: 6, fov: 42 });
    await c.wait(0.8);
    await c.say(kp, 'You took your time, Avatar. I have been waiting in this village of windmills for two days.', 'לקח לך זמן, אווטאר. אני מחכה בכפר הטחנות הזה כבר יומיים.');
    c.closeUp(hero, kp);
    await c.say(hero, 'You again. How did you know I would come here?', 'שוב אתה. איך ידעת שאגיע לפה?');
    c.closeUp(kp, hero);
    await c.say(kp, 'Because you can not fly past a village in trouble. It is your weakness. And today, there is no fleet to save you, and no sea to hide in.', 'כי אתה לא מסוגל לעוף מעל כפר בצרה. זאת החולשה שלך. והיום אין צי שיציל אותך, ואין ים להתחבא בו.');
    if (g.companion2) { c.closeUp(g.companion2); await c.say(g.companion2, 'Technically there is a river. Right there. Just saying.', 'טכנית יש נהר. ממש שם. סתם אומר.'); }
    c.closeUp(kp, hero);
    await c.say(kp, 'Take him.', 'תפסו אותו.', { face: 'angry' });
    c.after(() => g.hud.banner('הנסיך קאלן', 'קודם החיילים שלו, ואז הוא', 4));
  },
  // beaten, the prince throws fire into the ground and is gone in the smoke; Talia comes up out of the earth
  async kaelanEscape(c, g, saga) {
    const hero = g.player, kp = saga.ch5.prince, T = g.npcById.talia;
    c.mood('tension');
    if (hero.mount) hero.mount.dismount(true);
    if (kp && kp.alive) {
      kp.passive = true; kp.aggro = false; kp.state = 'idle'; kp.vel?.set(0, 0, 0); kp.char.play('crouch', 0.3);
      c.shot(c.rel(kp, 1.6, 1.4, 3.4), c.head(kp, -0.3), { dur: 5, fov: 40 });
      await c.say(kp, 'This is not over, Avatar. I will follow you to the end of the world if I have to.', 'זה לא נגמר, אווטאר. אני אלך אחריך עד סוף העולם אם אצטרך.', { face: 'angry', anim: null });
      const p = kp.pos.clone();
      g.audio.play('fireBoom', p); c.shake(0.4); c.flash(0.4);
      g.particles.emit({ pos: p.clone().setY(p.y + 0.6), count: 120, radius: 1.6, radial: 5, life: [1, 2.2], size: [1, 3], color: 0x3a3430, alpha: [0.85, 0], sprite: 'smoke', drag: 1.4 });
      g.particles.emit({ pos: p.clone().setY(p.y + 0.6), count: 50, radius: 1, radial: 6, life: [0.4, 0.9], size: [0.3, 1], color: 0xff7a30, intensity: 2.5, alpha: [1, 0], sprite: 'glow', add: true });
      await c.wait(0.5);
      saga.ch5.dropPrince();
      await c.wait(1.6);
    }
    c.closeUp(hero);
    await c.say(hero, 'Gone. Again.', 'נעלם. שוב.', { face: 'concern' });
    if (T) {
      const q = ground(g, hero.pos.clone().add(V(2.4, 0, -2)));
      T.setOffstage(false); T.placeAt(q, Math.atan2(hero.pos.x - q.x, hero.pos.z - q.z));
      g.particles.emit({ pos: q.clone().setY(q.y + 0.2), count: 60, radius: 1, radial: 4, vel: V(0, 3, 0), life: [0.6, 1.3], size: [0.3, 1.2], color: 0x8a7458, alpha: [0.8, 0], sprite: 'dust', drag: 1.5 });
      g.audio.play('stomp', q); c.shake(0.25);
      c.shot(c.rel(T, 1.2, 1.4, 3), c.head(T), { dur: 4, fov: 40 });
      await c.say(T, 'Is he gone? I came up under the mill. I saw everything!', 'הוא הלך? יצאתי מתחת לטחנה. ראיתי הכול!', { face: 'smile' });
    }
    saga.ch5.place();
  },
  // sunset on Lake Veyl: Mira bends the water and the boat flies across the lake
  async veylCrossing(c, g, saga) {
    const hero = g.player, M = g.companion, N = g.companion2, T = g.npcById.talia, b = g.bison;
    const E = shore(g, EAST), W = shore(g, WEST);
    await c.fade(1, 1);
    g.sky.time = 18.3; g.sky.envTimer = 0; g.sky.setWeather('clear'); g.sky.weatherTimer = 600;
    c.mood('hope');
    if (hero.mount) hero.mount.dismount(true);
    const from = E.boat.clone(), stop = W.boat.clone(), bdir = stop.clone().sub(from).setY(0).normalize(), byaw = Math.atan2(bdir.x, bdir.z);
    const boat = SCENES.makeBoat.call(saga);
    const crew = [[hero, 1.25], [M, 0.4], [T, -0.45], [N, -1.3]].filter(([n]) => n && !n.offstage);
    for (const [n] of crew) if (n !== hero) { n.leave?.(); n.held = true; n.char.pose = null; }
    hero.scripted = true;
    let k = 0, t = 0; const dur = 22;
    const put = () => { const tt = performance.now() / 1000, e = k * k * (3 - 2 * k), p = from.clone().lerp(stop, e); p.y = (g.terrain.waterAt?.(p.x, p.z) ?? 0) + 0.17 + Math.sin(tt * 1.3) * 0.03;
      boat.position.copy(p); boat.rotation.set(Math.sin(tt * 1.1) * 0.015, byaw, Math.sin(tt * 0.9) * 0.02);
      for (const [n, o] of crew) { n.pos.copy(p).addScaledVector(bdir, o).setY(p.y - 0.1); n.yaw = byaw; } };
    put();
    if (M) M.char.pose = { kind: 'sweep', k: 0.3, dur: 3, hold: true, turns: 1 };
    c.onUpdate = (dt) => { t += dt; k = Math.min(1, t / dur); put();
      if (Math.random() < dt * 30) { const s = boat.position.clone().addScaledVector(bdir, -2.4); g.particles.emit({ pos: s.setY(s.y + 0.05), count: 4, radius: 0.6, vel: bdir.clone().multiplyScalar(-2).setY(1.2), life: [0.5, 1], size: [0.2, 0.6], color: 0xf2f8ff, alpha: [0.7, 0], sprite: 'dust', drag: 1.2 }); } };
    await c.fade(0, 1.2);
    c.shot(from.clone().addScaledVector(bdir, -14).add(V(10, 6, 0)), from.clone().setY(1.5), { to: from.clone().addScaledVector(bdir, 30).add(V(18, 9, 0)), lookTo: from.clone().addScaledVector(bdir, 60).setY(1.5), dur: 8, fov: 46 });
    await c.narrate('That evening a fishing boat crossed Lake Veyl. It had no sail and nobody rowed, and still it flew over the water like a bird.', 'באותו ערב חצתה סירת דייגים את אגם ויל. לא היה לה מפרש ואף אחד לא חתר, ובכל זאת היא טסה על המים כמו ציפור.');
    if (M) { c.shot(c.rel(M, 1.2, 1.3, 2.4), c.head(M), { dur: 5, fov: 40 }); await c.say(M, 'Push and pull, like the tide. Master Nala would be proud of me. Probably. A little.', 'לדחוף ולמשוך, כמו הגאות. המורה נאלה הייתה גאה בי. כנראה. קצת.', { face: 'smile', anim: null }); }
    if (T) { c.shot(c.rel(T, -1.2, 1.3, 2.4), c.head(T), { dur: 5, fov: 40 }); await c.say(T, 'I have lived by this lake all my life, and I have never seen it from the middle. It is so big.', 'גרתי ליד האגם הזה כל החיים, ואף פעם לא ראיתי אותו מהאמצע. הוא כל כך גדול.', { anim: null }); }
    c.shot(boat.position.clone().add(V(0, 26, 0)).addScaledVector(bdir, -30), boat.position.clone(), { to: boat.position.clone().add(V(0, 40, 0)).addScaledVector(bdir, -10), dur: 7, fov: 50 });
    await c.say(hero, 'Kelo will meet us on the other side. He always finds me. Usually when there is food.', 'קלו יפגוש אותנו בצד השני. הוא תמיד מוצא אותי. בדרך כלל כשיש אוכל.', { face: 'smile', anim: null });
    for (let i = 0; i < 90 && k < 1 && !c.skipping; i++) await c.wait(0.3);
    await c.fade(1, 1);
    c.onUpdate = null;
    boat.removeFromParent();
    const land = ground(g, W.land), side = V(W.dir.z, 0, -W.dir.x), yawIn = Math.atan2(-W.dir.x, -W.dir.z);
    hero.scripted = false; hero.place(land.x, land.z, yawIn);
    for (const [n] of crew) if (n !== hero) { n.held = false; n.char.pose = null; }
    M?.placeAt(land.clone().addScaledVector(side, 1.6).addScaledVector(W.dir, 1.5), yawIn);
    N?.placeAt(land.clone().addScaledVector(side, -1.6).addScaledVector(W.dir, 1.5), yawIn);
    if (b) saga.placeBison(ground(g, land.clone().addScaledVector(side, -9).addScaledVector(W.dir, -6)), yawIn);
    saga.ch5.place();
    await c.fade(0, 1);
    c.after(() => { for (const n of [M, N]) n?.join?.(); });
  },
};

CH5_SCENES.ch5End = async (c, g) => {
  c.mood('hope');
  const W = shore(g, WEST), p = ground(g, W.land);
  c.shot(p.clone().add(V(30, 20, 40)), p.clone().setY(p.y + 4), { to: p.clone().add(V(60, 40, 80)), dur: 12, fov: 50 });
  await c.narrate('Far behind them, on the road along the river, a prince in a torn red coat walked on alone, toward the west.', 'הרחק מאחוריהם, על הדרך שלאורך הנהר, נסיך במעיל אדום קרוע המשיך ללכת לבד, מערבה.');
  await c.fade(1, 1.2);
  await c.card('סוף פרק 5', 'הכפרים של נהר הטורם', 'בדרך לבר־טורם, אל המורה בורגה', 5);
  c.after(() => { g.save.auto(); g.saga.journey.toCh(5); });   // (and the story goes on: Chapter Six)
};

// ---------------- the chapter's helper ----------------
export class Ch5 {
  constructor(game, saga) { this.game = game; this.saga = saga; this.actors = []; this.cages = []; this.camp3d = null; this.prince = null; this.smokeOn = false; this._spawnT = 0; this._chk = 0; this._spot = ''; }

  // where Elder Garvin and Talia stand: they come on stage in this chapter, and Talia moves on with the story
  // the little girl's corner of Bar Torrem: a small square of the lower ring, off the market avenue
  _capSpot() { const g = this.game, o = OUTER.ecap; const G0 = g.cities?.gatesOf?.(o)?.[0] ?? Math.PI / 2, R = o.r * 0.92;
    return ground(g, V(o.x + Math.cos(G0 - 0.5) * R * 0.44 + 6, 0, o.z + Math.sin(G0 - 0.5) * R * 0.44 + 6)); }
  _taliaSpot() {
    const Q = this.game.quests;
    if (Q.is('c5_dew', 4)) return ['camp', C5.camp.clone().add(V(-3, 0, 9)), 0];
    if (!Q.done('c5_dew')) return ['dew', this._capSpot(), Math.PI * 0.75];
    if (!Q.done('c5_kaelan')) return Q.is('c5_kaelan', 3) ? ['millNear', null, 0] : ['mill', C5.taliaMill, 0.6];
    if (Q.is('c5_lake', 0) || !Q.started('c5_lake')) { const E = shore(this.game, EAST); return ['east', E.land.clone().addScaledVector(E.dir, -2), Math.atan2(E.dir.x, E.dir.z)]; }
    const W = shore(this.game, WEST); return ['west', W.land.clone().addScaledVector(W.dir, -3), Math.atan2(W.dir.x, W.dir.z) + Math.PI];
  }
  place() {
    const g = this.game, on = this.saga.ch >= 4 && !this.saga.isPast();
    const put = (id, p, yaw) => { const n = g.npcById[id]; if (!n) return; n.setOffstage(!on); if (!on || !p) return; n.placeAt(ground(g, p), yaw); n.home = n.pos.clone(); n.o.x = p.x; n.o.z = p.z; n.o.yaw = yaw; n.o.stay = true; };
    put('oakelder', C5.elder, Math.PI);
    const [key, p, yaw] = this._taliaSpot(); this._spot = key;
    if (key === 'millNear') { const n = g.npcById.talia; if (n) { n.setOffstage(!on); if (on && n.pos.distanceTo(C5.mill) > 60) put('talia', C5.taliaMill, 0.6); } } else put('talia', p, yaw);
  }
  // the end of Chapter Four leads here (also for saves that finished it before this chapter existed)
  toCh5() {
    const g = this.game; if (g.chapters.index !== 3) return;
    g.chapters.complete(3); g.chapters.set(4); this.place();
    g.saga.scene('riverCall').then(() => { if (!g.quests.started('c5_south')) g.quests.start('c5_south'); });
  }
  resume() {
    const g = this.game, Q = g.quests; this.place();
    if (!Q.started('c5_south')) Q.start('c5_south');
    else if (Q.done('c5_south') && !Q.started('c5_raid')) Q.start('c5_raid');
    else if (Q.done('c5_raid') && !Q.started('c5_dew')) Q.start('c5_dew');
    else if (Q.done('c5_dew') && !Q.started('c5_kaelan')) Q.start('c5_kaelan');
    else if (Q.done('c5_kaelan') && !Q.started('c5_lake')) Q.start('c5_lake');
    else if (Q.done('c5_lake') && !g.flag('ch5Done')) this.finale();
  }
  respawn() {
    const Q = this.game.quests, at = !Q.done('c5_raid') ? C5.oak : !Q.done('c5_dew') ? (Q.is('c5_dew', 2) || Q.is('c5_dew', 3) ? C5.camp.clone().add(V(-20, 0, 25)) : C5.dew) : !Q.done('c5_kaelan') ? C5.mill : shore(this.game, Q.is('c5_lake', 1) ? WEST : EAST).land;
    return ground(this.game, at.clone().add(V(4, 0, 8)), 1);
  }

  // ---- the raid on Oakhollow: soldiers come in twos and threes, smoke over the roofs ----
  raid() { const g = this.game; this.smokeOn = true; if (g.quests.is('c5_raid', 1)) { g.audio.setMood('battle'); if (!g.cinema.active) this.ora(true); } this._raidWave(); }
  _alive(tag) { return this.game.enemies.filter((e) => e.alive && e.tag === tag).length; }
  // the ten raiders, made beforehand while he walks up to the orchard (hidden, out of the fight): each wave of the raid
  // only shows the next few - no model is loaded or drawn for the first time in the middle of the fight
  _raidPrep() {
    const g = this.game; if (this._poolP) return this._poolP;
    return this._poolP = (async () => { const out = this.pool = [];
      for (let i = 0; i < 10; i++) { const off = i === 0 || i === 5;
        try { const s = await Soldier.create(g, C5.oak.clone().add(V(0, 0, -30)), { tag: 'raid', hp: off ? 140 : 70, dmg: 8, cape: off ? 0x1a0c0a : undefined, capeLen: 1.1, prep: (ch) => dress(ch, 'fire', off ? 'officer' : 'soldier') });
          s.char.root.visible = false; out.push(s); } catch (e) { console.warn('raid pool', e); } await new Promise((r) => setTimeout(r, 700)); }
      this._poolDone = true; return out; })();
  }
  _raidWave() {
    const g = this.game, Q = g.quests; if (!Q.is('c5_raid', 1)) return;
    const left = 10 - (Q.state.c5_raid?.n || 0) - this._alive('raid'); if (left <= 0) return;
    const n = Math.min(left, LITE ? 2 : 3), a = rand(0, Math.PI * 2);
    // from the soldiers made beforehand, when there are any left (else made now, as before)
    if (this.pool?.length) { const at = V(C5.oak.x + Math.cos(a) * 12, 0, C5.oak.z + Math.sin(a) * 12); let k = 0;
      for (let i = 0; i < n && this.pool.length; i++) { const s = this.pool.shift(), b = (i / n) * Math.PI * 2;
        s.pos.set(at.x + Math.cos(b) * 5, 0, at.z + Math.sin(b) * 5); s.pos.y = g.collision.groundAt(s.pos.x, s.pos.z, 1e9); s.char.root.position.copy(s.pos); s.char.root.visible = true;
        s.alive = true; s.aggro = true; g.enemies.push(s); this.saga.soldiers.push(s); k++; }
      if (k) return Promise.resolve(); }
    // (still being made: the next ones come as soon as they are ready, rather than loading new ones mid-fight)
    if (this._poolP && !this._poolDone) return this._poolP.then(() => this._raidWave());
    return this.saga._soldiers(n, 'raid', V(C5.oak.x + Math.cos(a) * 12, 0, C5.oak.z + Math.sin(a) * 12), { spread: 5, officer: left >= 5, dmg: 8 }).then((L) => { for (const s of L || []) s.aggro = true; });
  }
  _smoke(dt) {
    const g = this.game; if (g.player.pos.distanceTo(C5.oak) > 320) return;
    for (let i = 0; i < 3; i++) {
      if (Math.random() > dt * (LITE ? 6 : 12)) continue;
      const a = 0.5 + i * 2.05, r = O1.r * 0.48, p = ground(g, V(C5.oak.x + Math.cos(a) * r, 0, C5.oak.z + Math.sin(a) * r), 4);
      g.particles.emit({ pos: p, count: 2, radius: 1.5, vel: V(0.6, 3.2, 0.3), velSpread: 0.6, life: [3, 5.5], size: [2.5, 7], color: 0x2c2826, alpha: [0.55, 0], sprite: 'smoke', drag: 0.25 });
      if (Math.random() < 0.6) g.particles.emit({ pos: p.clone().setY(p.y - 1), count: 2, radius: 1.2, spread: 0.3, vel: V(0, 2, 0), life: [0.4, 0.9], size: [0.9, 0.2], color: 0xffb060, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -1.5 });
    }
  }

  // ---- the prison camp on the Dewstone road: tents, a fire and three cages ----
  async camp(guards) {
    const g = this.game, Q = g.quests;
    this._build();
    if (guards && Q.is('c5_dew', 2)) { const left = 4 - (Q.state.c5_dew?.n || 0) - this._alive('camp'); if (left > 0) await this.saga._soldiers(left, 'camp', C5.camp.clone().add(V(0, 0, 4)), { spread: 7, officer: true, dmg: 8 }); }
  }
  _build() {
    const g = this.game; if (this.camp3d) return;
    const grp = new THREE.Group(); g.scene.add(grp); this.camp3d = grp;
    const cloth = new THREE.MeshStandardMaterial({ color: 0x5a1a12, roughness: 0.95 }), wood = new THREE.MeshStandardMaterial({ color: 0x4a3626, roughness: 0.9 }), iron = new THREE.MeshStandardMaterial({ color: 0x2e2c2a, roughness: 0.5, metalness: 0.7 });
    const at = (x, z) => ground(g, C5.camp.clone().add(V(x, 0, z)));
    for (const [x, z, s] of [[-9, -6, 1], [8, -8, 1.2], [-2, -12, 0.9]]) { const p = at(x, z), t = new THREE.Mesh(new THREE.ConeGeometry(2.4 * s, 3 * s, 4), cloth); t.position.copy(p).setY(p.y + 1.5 * s); t.rotation.y = Math.PI / 4; t.castShadow = true; grp.add(t); }
    { const p = at(0, -2); this.fire = p.clone().setY(p.y + 0.3); for (let i = 0; i < 4; i++) { const l = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.1, 1.2, 6), wood); l.position.copy(p).setY(p.y + 0.12); l.rotation.set(Math.PI / 2, i * Math.PI / 4, 0); grp.add(l); } }
    // a flag of the Cinder Throne
    { const p = at(4, -4), pole = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.07, 6, 6), wood); pole.position.copy(p).setY(p.y + 3); grp.add(pole);
      const fl = new THREE.Mesh(new THREE.PlaneGeometry(1.8, 1.1), new THREE.MeshStandardMaterial({ color: 0x8a120c, roughness: 0.9, side: THREE.DoubleSide })); fl.position.copy(p).add(V(0.9, 5.3, 0)); grp.add(fl); this.flag = fl; }
    const barG = new THREE.CylinderGeometry(0.04, 0.04, 2, 5), beamG = new THREE.BoxGeometry(1.9, 0.14, 0.14);
    [[-6, 6], [0, 8], [6, 6]].forEach(([x, z], i) => {
      const p = at(x, z), cg = new THREE.Group(); cg.position.copy(p); grp.add(cg);
      const base = new THREE.Mesh(new THREE.BoxGeometry(2, 0.16, 2), wood); base.position.y = 0.08; cg.add(base);
      const roof = new THREE.Mesh(new THREE.BoxGeometry(2, 0.16, 2), wood); roof.position.y = 2.1; cg.add(roof);
      const bars = new THREE.Group(); cg.add(bars);
      for (let s = 0; s < 4; s++) for (let j = 0; j < 6; j++) { const b = new THREE.Mesh(barG, iron), u = -0.9 + j * 0.36, a = s * Math.PI / 2; b.position.set(Math.cos(a) * 0.95 - Math.sin(a) * u, 1.08, Math.sin(a) * 0.95 + Math.cos(a) * u); b.castShadow = true; bars.add(b); }
      for (let s = 0; s < 4; s++) { const m = new THREE.Mesh(beamG, iron), a = s * Math.PI / 2; m.position.set(Math.cos(a) * 0.95, 1.1, Math.sin(a) * 0.95); m.rotation.y = -a + Math.PI / 2; bars.add(m); }
      const cage = { i, cg, bars, pos: p.clone().setY(p.y + 1.1), center: p.clone().setY(p.y + 1.1), radius: 1.1, broken: !!g.flag('c5cage' + i), cd: 0, captive: null,
        hit: (d, el, dir, k, src) => { if (!src?.isPlayer || cage.broken || cage.cd > 0) return; cage.cd = 0.3; if (!g.quests.is('c5_dew', 3)) { if (g.quests.is('c5_dew', 2)) g.hud.toast('קודם השומרים!'); return; } this._break(cage, el, dir); } };
      if (cage.broken) { bars.visible = false; cage.radius = 0.01; }
      this.cages.push(cage);
    });
    this._captives();
  }
  // one prisoner in every cage that is still shut (the heads are already loaded for the story's people)
  async _captives() {
    const g = this.game, looks = [['Male_Adult_07', 1.78], ['Female_Adult_10', 1.64], ['Male_Adult_03', 1.74]];
    for (const cage of this.cages) {
      if (cage.broken || cage.captive) continue;
      try {
        const [head, h] = looks[cage.i], c = await g.humans.make(head, head, { height: h });
        dress(c, 'earth', 'citizen'); if (cage.i === 0) c.greyHair?.(0.5);
        const p = cage.cg.position.clone();
        if (g.presend) await g.presend(c, p);
        if (!this.camp3d || cage.broken) { try { c.dispose?.(); } catch (e) { /* */ } continue; }
        c.addTo(g.scene);
        const a = { char: c, pos: p.clone(), yaw: rand(-0.6, 0.6) + Math.PI, run: null, t: 0 };
        c.play('crouch', 0.2); cage.captive = a; this.actors.push(a);
      } catch (e) { console.warn('captive', e); }
    }
  }
  _break(cage, el, dir) {
    const g = this.game; if (cage.broken) return;
    cage.broken = true; cage.radius = 0.01; g.flag('c5cage' + cage.i, 1);
    cage.bars.visible = false;
    const c = cage.center, D = (dir?.clone?.() || c.clone().sub(g.player.pos)).setY(0).normalize();
    g.particles.emit({ pos: c, count: 40, radius: 0.9, vel: D.clone().multiplyScalar(4).setY(3), velSpread: 3, life: [0.6, 1.2], size: [0.1, 0.04], color: 0x6a625a, alpha: [1, 0.3], sprite: 'drop', gravity: 12, exact: true });
    g.particles.emit({ pos: c, count: 30, radius: 1, radial: 3, life: [0.6, 1.3], size: [0.6, 1.8], color: 0x9a8a78, alpha: [0.6, 0], sprite: 'dust', drag: 1.5 });
    g.audio.play(el === 'fire' ? 'fireBoom' : 'shatter', c); g.magic.shake?.(0.2, c);
    const a = cage.captive;
    if (a) { a.char.play(null, 0.3); a.run = C5.dew.clone().sub(a.pos).setY(0).normalize(); a.yaw = Math.atan2(a.run.x, a.run.z); a.t = 0; }
    g.hud.toast(pick(['תודה! תודה לכם!', 'אנחנו חופשיים!', 'הביתה, לבר־טורם!']));
    g.quests.event('interact', { id: 'cage' });
  }
  cageMarker() { const c = this.cages.find((q) => !q.broken); return c ? c.center : ground(this.game, C5.camp, 1); }
  clearCamp() {
    const g = this.game;
    if (this.camp3d) { this.camp3d.removeFromParent(); this.camp3d = null; }
    for (const q of this.cages) if (q.captive) this._dropActor(q.captive);
    this.cages = [];
  }
  _dropActor(a) { const g = this.game; a.char.removeFrom(g.scene); try { a.char.dispose(); } catch (e) { /* */ } this.actors = this.actors.filter((x) => x !== a); }
  targets() { const Q = this.game.quests; return Q.is('c5_dew', 2) || Q.is('c5_dew', 3) ? this.cages.filter((q) => !q.broken) : []; }
  interact(p) {
    const g = this.game; if (!g.quests.is('c5_dew', 3)) return null;
    for (const q of this.cages) if (!q.broken && q.cg.position.distanceTo(p) < 2.6) return { label: 'שבור/שברי את המנעול', act: () => { if (g.quests.is('c5_dew', 3)) this._break(q, 'air', null); } };
    return null;
  }

  // ---- Prince Kaelan and his men in Millbrook ----
  kaelan(passive) {   // (asked twice at once - by the scene and by the quest - it is still one prince)
    if (this.prince && this.prince.alive) return Promise.resolve(this.prince);
    return this._kp ||= this._makeKaelan(passive).finally(() => { this._kp = null; });
  }
  async _makeKaelan(passive) {
    const g = this.game;
    try {
      const s = await Soldier.create(g, C5.kaelan.clone(), { tag: 'kaelan', hp: LITE ? 300 : 380, dmg: 12, yaw: 0, head: 'Male_Adult_08', body: 'Male_Adult_09', height: 1.76, cape: 0x1a0c0a, capeLen: 1.1, passive,
        prep: (c) => { c.fairSkin?.(); c.makeBald(false); dress(c, null, null, { shirt: 0x6a1210, pants: 0x141010, boots: 0x0c0a09, acc: ['pauldrons', 'belt', 'topknot', 'scar', 'collar'], collar: 0x3a0c0a, metal: 0xc89a3a, armor: 0x2a1c18, belt: 0xc89a3a, hair: 0x120e0c }); } });
      s.name = KAELAN.name; s.nameEn = KAELAN.nameEn; s.voice = KAELAN.voice; s.boss = true; s.armor = 0.8;
      if (!passive) s.aggro = true;
      // he is never killed: beaten, he stays on his feet just long enough to escape
      s.die = () => { s.hp = 1; if (s._beaten || !g.quests.is('c5_kaelan', 2)) return; s._beaten = true; s.passive = true; s.aggro = false; s.state = 'idle'; g.quests.event('kill', { tag: 'kaelan' }); };
      g.enemies.push(s); this.saga.soldiers.push(s); this.prince = s;
      return s;
    } catch (e) { console.warn('kaelan', e); return null; }
  }
  // Avatar Ora: tall, in the green and gold of the Earth Kingdom, black hair under a band of gold (made once)
  oraChar() {
    const g = this.game;
    // her own short hair turned black, under the bob;
    // green robes, no crown; a light, pale face with a little blush on the cheeks (lightening the face also bleaches the hair painted on her head too - the black bob covers it)
    return this._oraP ||= (async () => { const B = this.oraBody || 'Female_Adult_05', c = await g.humans.make(B, B, { height: 1.9, cape: 0x2e5a1e, capeLen: 1.3 });
      try { c.blackHair?.(); dress(c, 'earth', 'leader', { acc: ['drape', 'sashTails', 'bob', 'blush'], blushK: 0.5, blush: 0xd8384a, shirt: 0x3c7a2e, pants: 0x2a5a22, boots: 0x3a2a18, robe: 0x2f6a26, drape: 0x2f6a26, sash: 0xc8a040, hair: 0x0c0a09 }); c.fairSkin?.(0xdcc0b0); } catch (e) { /* plain */ }
      await g.presend?.(c, g.player.pos); c.addTo(g.scene); c.root.visible = false; return c; })();
  }
  // Oakhollow remembers its founder: a great grey stone statue of Ora on a pedestal, in an open place of the village
  // (built once, when you first come near; the same figure as the spirit, turned to stone)
  async statue() {
    const g = this.game; if (this._statueP) return this._statueP;
    return this._statueP = (async () => {
      const C = g.collision, ctr = C5.oak, free = (x, z, r) => { if (g.terrain.waterAt(x, z) !== null) return false;
        for (const q of C.near(x, z)) { if (q.type === 'b') { const [lx, lz] = C._local(q, x, z); if (Math.abs(lx) < q.hx + r && Math.abs(lz) < q.hz + r) return false; } else if (q.r != null && Math.hypot(x - q.x, z - q.z) < q.r + r) return false; }
        for (const [dx, dz] of [[r, 0], [-r, 0], [0, r], [0, -r]]) for (const q of C.near(x + dx, z + dz)) if (q.type === 'b') { const [lx, lz] = C._local(q, x + dx, z + dz); if (Math.abs(lx) < q.hx + 0.5 && Math.abs(lz) < q.hz + 0.5) return false; }
        return true; };
      let at = null;
      for (const r of [9, 13, 17, 22, 27, 33]) { for (let i = 0; i < 16 && !at; i++) { const a = i / 16 * Math.PI * 2 + r, x = ctr.x + Math.cos(a) * r, z = ctr.z + Math.sin(a) * r; if (free(x, z, 3.2)) at = V(x, 0, z); } if (at) break; }
      at ||= ctr.clone().add(V(0, 0, -14)); const y = g.terrain.heightAt(at.x, at.z), yaw = Math.atan2(ctr.x - at.x, ctr.z - at.z);
      const stoneMap = g.vegetation?.rockMat?.map || null;
      const stoneN = g.vegetation?.rockMat?.normalMap || null, stone = new THREE.MeshStandardMaterial({ color: 0xd2d0ca, roughness: 0.93, metalness: 0, map: stoneMap, normalMap: stoneN });
      const stoneDark = new THREE.MeshStandardMaterial({ color: 0xa8a6a0, roughness: 0.95, metalness: 0, map: stoneMap });
      const grp = new THREE.Group(); grp.position.set(at.x, y, at.z); grp.rotation.y = yaw;
      // the pedestal: a wide step, the block, a cornice - and a plaque with her name
      const box = (w, h, d, yy, m) => { const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); b.position.y = yy; b.castShadow = b.receiveShadow = true; grp.add(b); return b; };
      box(4.2, 1.6, 4.2, -0.4, stoneDark);   // (the lowest step goes a metre into the ground: on a slope it never floats)
      box(3.0, 1.7, 3.0, 1.25, stone); box(3.4, 0.25, 3.4, 2.2, stoneDark);
      const cv = document.createElement('canvas'); cv.width = 512; cv.height = 160; const x = cv.getContext('2d');
      x.fillStyle = '#6e6c66'; x.fillRect(0, 0, 512, 160); x.strokeStyle = '#4a4844'; x.lineWidth = 8; x.strokeRect(6, 6, 500, 148);
      x.fillStyle = '#2c2a27'; x.textAlign = 'center'; x.direction = 'rtl'; x.font = 'bold 50px sans-serif'; x.fillText('האווטארית אוֹרָה', 256, 70); x.font = '30px sans-serif'; x.fillText('מייסדת כפר אלונים', 256, 120);
      const pl = new THREE.Mesh(new THREE.PlaneGeometry(1.9, 0.6), new THREE.MeshStandardMaterial({ map: new THREE.CanvasTexture(cv), roughness: 0.9 })); pl.position.set(0, 1.3, 1.505); grp.add(pl);
      g.scene.add(grp);
      C.addBox(at.x, at.z, 2.1, 2.1, yaw, y - 1, y + 2.35, 'statue');
      // the figure: Ora standing calm and tall, more than twice a person's height
      const B = this.oraBody || 'Female_Adult_05', c = await g.humans.make(B, B, { height: 1.9 });
      try { dress(c, 'earth', 'leader', { acc: ['drape', 'sashTails', 'bob'], drape: 0x2f6a26, sash: 0xc8a040 }); } catch (e) { /* plain */ }
      c.model.traverse((o) => { if (o.isMesh && [o.material].flat().some((m) => /_opacity/.test(m?.name || ''))) o.visible = false; });
      c.root.updateMatrixWorld(true);
      c.play(null, 0); for (let i = 0; i < 6; i++) c.update(0.05, g.camera);
      c.root.traverse((o) => { if (!o.isMesh) return; o.material = Array.isArray(o.material) ? o.material.map(() => stone) : stone; o.castShadow = o.receiveShadow = true; o.frustumCulled = false; });
      c.root.position.set(0, 2.32, 0); c.root.rotation.set(0, 0, 0); c.root.scale.setScalar(2.6);
      grp.add(c.root); grp.updateMatrixWorld(true);
      // her feet stand right on the stone: measured from the posed figure itself, not guessed
      try { let lo = Infinity; const w = V(); c.root.traverse((o) => { if (o.isBone && /foot|toe/i.test(o.name)) { o.getWorldPosition(w); lo = Math.min(lo, w.y); } });
        if (isFinite(lo)) { const sole = lo - 0.035 * 2.6, top = grp.position.y + 2.325; if (Math.abs(sole - top) < 3) { c.root.position.y -= sole - top; grp.updateMatrixWorld(true); } } } catch (e) { /* keep */ }
      // and the whole statue stands on the ground: the lowest corner of the base, not the middle
      { let lo = y; for (const [dx, dz] of [[-2.1, -2.1], [2.1, -2.1], [-2.1, 2.1], [2.1, 2.1]]) { const v = V(dx, 0, dz).applyAxisAngle(V(0, 1, 0), yaw); lo = Math.min(lo, g.terrain.heightAt(at.x + v.x, at.z + v.z)); } grp.position.y = lo + 0.02; }
      this.statueGrp = grp; this.statueChar = c;
      return grp;
    })();
  }
  // Ora in the Avatar State: her eyes fill with white light (drawn over the face, as Arin's are), a green-gold glow around her
  oraGlow(c, on) {
    const g = this.game, B = c?.bones; if (on && (!B?.eyeL || !B?.eyeR)) return;
    // the very same light as Arin's Avatar-State eyes (the same textures, sizes and flare - see avatar.js), only white-blue
    if (!this._oraEyes) {
      const c1 = document.createElement('canvas'); c1.width = c1.height = 64; const x1 = c1.getContext('2d'), g1 = x1.createRadialGradient(32, 32, 0, 32, 32, 32);
      g1.addColorStop(0, 'rgba(255,255,255,1)'); g1.addColorStop(0.25, 'rgba(160,220,255,0.9)'); g1.addColorStop(1, 'rgba(40,120,255,0)'); x1.fillStyle = g1; x1.fillRect(0, 0, 64, 64);
      const c2 = document.createElement('canvas'); c2.width = c2.height = 64; const x2 = c2.getContext('2d'), g2 = x2.createRadialGradient(32, 32, 0, 32, 32, 32);
      g2.addColorStop(0, 'rgba(240,250,255,1)'); g2.addColorStop(0.55, 'rgba(205,236,255,1)'); g2.addColorStop(0.8, 'rgba(150,210,255,1)'); g2.addColorStop(1, 'rgba(90,160,255,0)'); x2.fillStyle = g2; x2.fillRect(0, 0, 64, 64);
      const tex = new THREE.CanvasTexture(c1), eyeTex = new THREE.CanvasTexture(c2);
      this._oraEyes = [0, 1].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: eyeTex, color: new THREE.Color(0.92, 1.0, 1.08), depthWrite: false, depthTest: false, transparent: true })); sp.renderOrder = 10; sp.visible = false; g.scene.add(sp); return sp; });
      this._oraFlares = [0, 1].map(() => { const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, color: new THREE.Color(0.25, 0.7, 1.6), blending: THREE.AdditiveBlending, depthWrite: false, depthTest: false, transparent: true, opacity: 0.18 })); sp.renderOrder = 10; sp.visible = false; g.scene.add(sp); return sp; });
      // (no new light is added to the scene for her: a new light makes the phone rebuild every material in the game at once - a
      // long freeze. One of the lights made at the start is borrowed while her eyes are lit)
      this._oraLight = { position: new THREE.Vector3(), intensity: 0 };
    }
    this._oraGlowC = on ? c : null; this._oraT = 0; if (!on) { for (const e of [...this._oraEyes, ...this._oraFlares]) e.visible = false; this._oraLight.intensity = 0; if (this._oraPL) { g.magic.freeLight(this._oraPL); this._oraPL = null; } }
    else if (!this._oraPL) this._oraPL = g.magic.light(0x5ab8ff, 0, c.root.position, 2.2);
  }
  _oraGlowTick(dt) {
    const c = this._oraGlowC; if (!c || !this._oraEyes) return; const g = this.game, B = c.bones, cam = g.camera.position, cl = (v, a, b) => Math.min(b, Math.max(a, v));
    this._oraT = (this._oraT || 0) + dt; const pulse = Math.sin(this._oraT * 6) * 0.5 + 0.5;
    const eL = B.eyeL.getWorldPosition(V()), eR = B.eyeR.getWorldPosition(V()), hd = B.head.getWorldPosition(V()), nk = (B.neck || B.head).getWorldPosition(V());
    const up = hd.clone().sub(nk); if (up.lengthSq() < 1e-6) up.set(0, 1, 0); up.normalize();
    const em = eL.clone().add(eR).multiplyScalar(0.5), fwd = em.clone().sub(hd); fwd.addScaledVector(up, -fwd.dot(up)).normalize();
    const face = cl((cam.clone().sub(em).normalize().dot(fwd) + 0.25) / 0.45, 0, 1), on = c.root.visible;
    [eL, eR].forEach((e, i) => {
      const pe = e.clone().addScaledVector(fwd, 0.03).addScaledVector(up, 0.003), sp = this._oraEyes[i], fl = this._oraFlares[i];
      // the eye on the far side of a turned face is behind the nose: its light is not drawn over the cheek
      const sideV = cl(cam.clone().sub(e).normalize().dot(e.clone().sub(em).normalize()) * 2.2 + 1.35, 0, 1), dm = cl(cam.distanceTo(pe) / 3.2, 1, 3.4);
      sp.position.copy(pe); sp.scale.set(0.06 * dm, 0.042 * dm, 1); sp.material.opacity = Math.min(1, face * 2) * sideV; sp.visible = on && face > 0.01 && sideV > 0.02;
      fl.position.copy(pe); fl.scale.set(0.11 * dm * (0.9 + 0.1 * pulse), 0.03 * dm, 1); fl.material.opacity = 0.5 * face * sideV; fl.visible = sp.visible;
    });
    this._oraLight.position.copy(em).addScaledVector(fwd, 0.25); this._oraLight.intensity = on ? 0.25 + 0.05 * pulse : 0;
    if (this._oraPL) { this._oraPL.position.copy(this._oraLight.position); this._oraPL.intensity = this._oraLight.intensity; this._oraPL.distance = 2.2; }
    if (on && Math.random() < dt * 14) g.particles.emit({ pos: c.root.position.clone().setY(c.root.position.y + 0.2 + Math.random() * 1.6), count: 1, radius: 0.5, vel: V(0, 0.7, 0), life: [0.6, 1.1], size: [0.05, 0.015], color: Math.random() < 0.5 ? 0x9fe8a0 : 0xffe9a0, intensity: 2, alpha: [0.9, 0], sprite: 'glow', add: true, exact: true });
  }
  // for the fight, he IS Ora: her body and her earth (lent for a little while: put back exactly as it was after)
  async ora(on) {
    const g = this.game, hero = g.player, P = g.progress, F = g.state.flags;
    if (on) {
      const c = await this.oraChar(); if (this.oraOn) { c.root.visible = true; c.root.position.copy(hero.pos); return; }
      if (!F.oraSnap) F.oraSnap = { learned: !!P.el.earth?.learned, fire: !!P.el.fire?.learned, known: Object.keys(P.known), active: P.active };
      this._arin = hero.char; this._arin.root.visible = false; this._arin.removeFrom(g.scene);
      c.root.visible = true; c.root.position.copy(hero.pos); hero.char = c; this.oraOn = true; this.oraGlow(c, true);
      if (!P.el.earth.learned) { P.el.earth.learned = true; P._grantFree('earth'); }
      if (P.el.fire && !P.el.fire.learned) { P.el.fire.learned = true; P._grantFree('fire'); }   // (a full Avatar of the past: she had learned fire too)
      P.setActive('earth'); hero.combo = 0; g.hud.elementChanged?.(); g.hud.spellsChanged?.();
    } else {
      if (!this.oraOn) { if (F.oraSnap) this._unlend(); return; } this.oraOn = false; this.oraGlow(null, false);
      const c = hero.char; c.root.visible = false; if (this._arin) { this._arin.addTo(g.scene); this._arin.root.visible = true; this._arin.root.position.copy(hero.pos); hero.char = this._arin; }
      this._unlend();
    }
  }
  // her earth goes back with her (also after a reload in the middle of the fight)
  _unlend() {
    const g = this.game, P = g.progress, F = g.state.flags, sn = F.oraSnap;
    if (sn) { P.el.earth.learned = sn.learned; if (P.el.fire && sn.fire !== undefined) P.el.fire.learned = sn.fire; const keep = new Set(sn.known); for (const id of Object.keys(P.known)) if (!keep.has(id)) delete P.known[id]; if (!P.setActive((sn.active !== 'earth' || sn.learned) && (sn.active !== 'fire' || sn.fire !== false) ? sn.active : 'water')) P.setActive('water') || P.setActive('air'); delete F.oraSnap; }
    g.player.combo = 0; g.hud.elementChanged?.(); g.hud.spellsChanged?.(); g.save?.auto();
  }
  dropPrince() { const s = this.prince; if (s) { s.remove(); this.game.enemies = this.game.enemies.filter((e) => e !== s); } this.prince = null; }
  async duel(him) {
    const g = this.game, Q = g.quests;
    for (let i = 0; i < 400 && g.cinema.active; i++) await new Promise((r) => setTimeout(r, 300));   // (the fight starts when the scene is over)
    g.audio.setMood('battle');
    if (Q.is('c5_kaelan', 1)) {
      const kp = await this.kaelan(true); if (kp) { kp.passive = true; kp.aggro = false; kp.armor = 0; }   // he watches his men fight, out of reach
      const left = 3 - (Q.state.c5_kaelan?.n || 0) - this._alive('kaelanmen');
      if (left > 0) { const L = await this.saga._soldiers(left, 'kaelanmen', C5.kaelan.clone().add(V(0, 0, 4)), { spread: 4, officer: false, dmg: 9 }); for (const s of L || []) s.aggro = true; }
    }
    if (him && Q.is('c5_kaelan', 2)) {
      const kp = await this.kaelan(false);
      if (kp) { kp.passive = false; kp.aggro = true; kp.state = 'hunt'; kp.armor = 0.8; g.hud.banner('הנסיך קאלן', 'עכשיו הוא נלחם בעצמו', 3); }
    }
  }

  update(dt) {
    const g = this.game, Q = g.quests;
    try { this._oraGlowTick(dt); } catch (e) { /* */ }
    { const GU = g.post?.grade?.uniforms; if (GU?.uSpirit?.value > 0 && !g.cinema.active) GU.uSpirit.value = 0; }   // (never left golden after a scene)
    if (!this._statueP && g.player && g.player.pos.distanceTo(C5.oak) < 450 && g.state.phase === 'playing') this.statue().catch((e) => console.warn('statue', e));
    for (const a of [...this.actors]) {
      if (a.run) { a.t += dt; a.pos.addScaledVector(a.run, dt * 3.4); a.pos.y = g.terrain.heightAt(a.pos.x, a.pos.z); a.char.speed = 3.4; a.char.grounded = true; if (a.t > 6) { this._dropActor(a); continue; } }
      a.char.root.position.copy(a.pos); a.char.root.rotation.y = a.yaw; a.char.update(dt, g.camera);
    }
    for (const q of this.cages) q.cd -= dt;
    if (this.smokeOn && !Q.done('c5_raid')) this._smoke(dt); else this.smokeOn = false;
    if (this.camp3d && this.fire && g.player.pos.distanceTo(this.fire) < 120 && Math.random() < dt * 20) g.particles.emit({ pos: this.fire, count: 2, radius: 0.3, spread: 0.2, vel: V(0, 1.6, 0), life: [0.4, 0.8], size: [0.55, 0.12], color: 0xffc070, color1: 0xc0300a, intensity: 3, alpha: [1, 0], sprite: 'flame', add: true, gravity: -1.5 });
    if (this.flag) this.flag.rotation.y = Math.sin(performance.now() / 600) * 0.25;
    if (g.cinema.active) return;
    // the raid comes in waves
    if (Q.is('c5_raid', 1) && (this._spawnT -= dt) < 0) { this._spawnT = 1.5; if (this._alive('raid') < 3) this._raidWave(); }
    if (!this.oraOn && this.game.state.flags.oraSnap && !Q.is('c5_raid', 1) && !this.game.cinema.active) this._unlend();
    if (this.oraOn && !Q.is('c5_raid', 1) && !this._leaving) { this._leaving = true; this.saga.scene('oraLeave').finally(() => { this._leaving = false; }); }
    // the story's people keep to where the story wants them (Talia moves on through the earth)
    if ((this._chk -= dt) < 0) { this._chk = 2; const want = this.saga.ch >= 4 && !this.saga.isPast(), T = g.npcById.talia, E = g.npcById.oakelder;
      if (T && E && (T.offstage === want || E.offstage === want || this._taliaSpot()[0] !== this._spot) && !T.talking) this.place();
      // (all three cages open but the count fell short, as after an old save: the quest still moves on)
      if (Q.is('c5_dew', 3) && this.cages.length === 3 && this.cages.every((q) => q.broken) && (Q.state.c5_dew?.n || 0) < 3) Q.event('interact', { id: 'cage' }); }
  }
  // outside the quests
  talk(npc) {
    const g = this.game, id = npc.id; if (id !== 'talia' && id !== 'oakelder') return false;
    const say = (en, he) => g.dialogue.run({ start: 'a', focus: id, nodes: { a: { who: id, en, he, next: 'end' } } }, { [id]: npc });
    if (id === 'oakelder') say(...pick([['Oakhollow will not forget what you did, Avatar.', 'כפר אלונים לא ישכח מה עשית, אווטאר.'], ['The river gives us everything: fish, water, and the road south.', 'הנהר נותן לנו הכול: דגים, מים, ואת הדרך דרומה.']]));
    else say(...pick([['Earth is not stubborn. It is patient. There is a difference.', 'אדמה היא לא עקשנית. היא סבלנית. יש הבדל.'], ['When you are a master, you promised to come back and teach me.', 'כשתהיה מאסטר, הבטחת לחזור וללמד אותי.']]));
    return true;
  }
  finale() {
    const g = this.game; g.flag('ch5Done', 1); this.clearCamp();
    g.chapters.complete(4);
    g.saga.scene('ch5End');
  }
}
